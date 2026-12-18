/**
 * Maya patch P1-5: host side of the latency measurement.
 *
 * - `timedRemoteRun` times each remote ASR request (passive; the result is returned unchanged).
 * - `LatencyRecorder` keeps the rolling window of reported turns and attaches the host-measured remote ASR
 *   duration of the same session.
 * - `createLatencyRoute` is the `/voice-mode/latency` handler: GET returns the JSON summary (p50/p95 per stage,
 *   split by language), POST records one turn from the browser. Guards run in the same order as the other
 *   `/voice-mode/*` routes: loopback (allowLan) -> origin -> rate limit, then the method/body check.
 *
 * The browser only POSTs when the developer telemetry flag is on, so with the flag off and remoteAsr.baseUrl
 * empty nothing new happens on the wire.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { RemoteAsrGate, RemoteAsrOptions, RemoteAsrResult } from './remote-asr.ts'
import {
  LATENCY_TARGETS,
  LATENCY_WINDOW,
  LatencyWindow,
  percentile,
  sanitizeLatencyTurn,
  type LatencySummary,
  type LatencyTurn,
} from './latency-stats.ts'

export type RemoteAsrTimingFn = (sessionId: string, ms: number, status: RemoteAsrResult['status']) => void

/** Runs one remote ASR request through the gate and reports its wall time. Timing errors never surface. */
export async function timedRemoteRun(
  gate: RemoteAsrGate,
  sessionId: string,
  chunks: Float32Array[],
  o: RemoteAsrOptions,
  onTiming?: RemoteAsrTimingFn,
  now: () => number = Date.now,
): Promise<RemoteAsrResult> {
  const t0 = now()
  const r = await gate.run(sessionId, chunks, o)
  try {
    onTiming?.(sessionId, now() - t0, r.status)
  } catch {
    // measurement must never break finalization
  }
  return r
}

/** A host-measured remote ASR duration is attached to a turn only if the turn arrives within this time. */
const REMOTE_MATCH_MS = 60_000
const SESSION_ID_MAX = 128

export interface LatencySnapshot {
  generatedAt: string
  targets: typeof LATENCY_TARGETS
  summary: LatencySummary
  /** All successful remote ASR requests the host timed (even when the browser does not report turns). */
  remoteAsrCalls: { n: number; p50: number | null; p95: number | null }
  /** Last 20 turns, newest last (durations and language only; never transcript text). */
  recent: readonly LatencyTurn[]
}

export class LatencyRecorder {
  readonly window: LatencyWindow
  private readonly remoteCalls: number[] = []
  private readonly lastRemote = new Map<string, { ms: number; at: number }>()

  constructor(capacity: number = LATENCY_WINDOW) {
    this.window = new LatencyWindow(capacity)
  }

  noteRemoteAsr(sessionId: string, ms: number, status: RemoteAsrResult['status'], now: number): void {
    if (status !== 'ok' || !Number.isFinite(ms) || ms < 0) return
    this.remoteCalls.push(Math.round(ms))
    if (this.remoteCalls.length > this.window.capacity) this.remoteCalls.splice(0, this.remoteCalls.length - this.window.capacity)
    this.lastRemote.set(sessionId, { ms: Math.round(ms), at: now })
    if (this.lastRemote.size > 64) this.lastRemote.delete(this.lastRemote.keys().next().value as string)
  }

  /** Records one browser-reported turn. Returns the stored turn, or null if the report is invalid. */
  report(sessionId: string, body: unknown, now: number): LatencyTurn | null {
    const turn = sanitizeLatencyTurn(body, now)
    if (!turn) return null
    const remote = this.lastRemote.get(sessionId)
    if (remote && turn.stages.remoteAsr === undefined && now - remote.at <= REMOTE_MATCH_MS) turn.stages.remoteAsr = remote.ms
    this.lastRemote.delete(sessionId)
    this.window.push(turn)
    return turn
  }

  snapshot(now: number): LatencySnapshot {
    const p50 = percentile(this.remoteCalls, 50)
    const p95 = percentile(this.remoteCalls, 95)
    const all = this.window.turns()
    return {
      generatedAt: new Date(now).toISOString(),
      targets: LATENCY_TARGETS,
      summary: this.window.summary(),
      remoteAsrCalls: { n: this.remoteCalls.length, p50: p50 === null ? null : Math.round(p50), p95: p95 === null ? null : Math.round(p95) },
      recent: all.slice(-20),
    }
  }
}

/** One log line per turn (durations and language only). */
export function formatTurnLog(turn: LatencyTurn): string {
  const s = turn.stages
  const f = (v: number | undefined): string => (v === undefined ? '-' : `${v}ms`)
  return (
    `[dsh-voice-mode] latency lang=${turn.lang} speechEnd->final=${f(s.speechEndToFinal)}` +
    ` (vad->asrRequest=${f(s.vadToAsrRequest)} remoteAsr=${f(s.remoteAsr)})` +
    ` final->firstToken=${f(s.finalToFirstToken)} firstToken->firstAudio=${f(s.firstTokenToFirstAudio)}` +
    ` total=${f(s.speechEndToFirstAudio)}`
  )
}

export interface LatencyRouteDeps {
  recorder: LatencyRecorder
  denyNonLoopback: (req: IncomingMessage, res: ServerResponse) => boolean
  denyCrossOrigin: (req: IncomingMessage, res: ServerResponse) => boolean
  /** Rate limit check (true = allowed); key is chosen by the host (per client). */
  rateOk: (req: IncomingMessage, kind: 'read' | 'write') => boolean
  respondJson: (res: ServerResponse, status: number, payload: unknown) => void
  collectBody: (req: IncomingMessage, res: ServerResponse, onBody: (body: string) => void) => void
  log?: (line: string) => void
  now?: () => number
}

export function createLatencyRoute(d: LatencyRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  const now = d.now ?? Date.now
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (d.denyCrossOrigin(req, res)) return
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.setHeader('allow', 'GET, POST')
      d.respondJson(res, 405, { code: 'method_not_allowed', error: 'GET or POST required' })
      return
    }
    const write = req.method === 'POST'
    if (!d.rateOk(req, write ? 'write' : 'read')) {
      d.respondJson(res, 429, { code: 'rate_limited', error: 'rate limited' })
      return
    }
    if (!write) {
      d.respondJson(res, 200, d.recorder.snapshot(now()))
      return
    }
    d.collectBody(req, res, (body) => {
      let parsed: { sessionId?: unknown } | null = null
      try {
        parsed = JSON.parse(body || '{}') as { sessionId?: unknown }
      } catch {
        parsed = null
      }
      const sid = parsed && typeof parsed.sessionId === 'string' ? parsed.sessionId : ''
      const turn = sid && sid.length <= SESSION_ID_MAX ? d.recorder.report(sid, parsed, now()) : null
      if (!turn) {
        d.respondJson(res, 400, { code: 'bad_request', error: 'invalid latency turn' })
        return
      }
      d.log?.(formatTurnLog(turn))
      d.respondJson(res, 200, { ok: true })
    })
  }
}

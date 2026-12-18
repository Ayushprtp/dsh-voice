/**
 * Maya patch: remote OpenAI-compatible ASR for segment finalization (e.g. Maya Transcribe for Hindi/Hinglish).
 *
 * zipformer2 + Silero VAD (asr-host.ts) still segment and endpoint speech; each finalized segment is POSTed as a
 * 16 kHz mono WAV to `{baseUrl}/audio/transcriptions`. Only used when `remoteAsr.baseUrl` is non-empty, so with an
 * empty baseUrl the plugin behaves exactly like upstream (no new network calls).
 *
 * Failure policy (P0-1): zipformer only knows zh/en, so falling back to it turns a Hindi sentence into a nonsense
 * prompt when auto-send is on. Default `onFailure: 'drop'` discards the segment and lets the host show/speak a
 * notice once per failure streak; `'local'` keeps the old zipformer fallback. An empty/whitespace result is
 * "no speech", never an error. Barge-in/reset aborts in-flight requests (no failure counted).
 */

import { guardedFetch, OutboundBlockedError, type LookupAllFn } from './host-allowlist.ts'

export type RemoteAsrFailurePolicy = 'drop' | 'local'

export interface RemoteAsrOptions {
  baseUrl: string
  model: string
  language: string
  apiKey: string
  /** Hide zipformer2 partial text (zh/en only; Hindi partials are noise). Finals come from the remote ASR. */
  hidePartials: boolean
  timeoutMs: number
  /** What to do when the remote ASR fails or times out (default 'drop'). */
  onFailure: RemoteAsrFailurePolicy
  /** P1-7: preview caption interval while speaking (ms; 0/absent = off). See remote-asr-preview.ts. */
  partialIntervalMs?: number
  /** A1: host allowlist (bundle Config `allowedHosts`; absent/empty = loopback only). See host-allowlist.ts. */
  allowedHosts?: readonly string[]
  /** A1 test seam: DNS lookup used by the allowlist check. */
  lookup?: LookupAllFn
}

/** 16 kHz mono float32 chunks → 16-bit PCM WAV bytes. */
export function encodeWav16k(chunks: Float32Array[], sampleRate = 16000): Buffer {
  const total = chunks.reduce((acc, c) => acc + c.length, 0)
  const buf = Buffer.alloc(44 + total * 2)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + total * 2, 4); buf.write('WAVE', 8)
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34)
  buf.write('data', 36); buf.writeUInt32LE(total * 2, 40)
  let off = 44
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++) {
      const v = Math.max(-1, Math.min(1, Number.isFinite(c[i]) ? c[i] : 0))
      buf.writeInt16LE(Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), off)
      off += 2
    }
  }
  return buf
}

/** AbortSignal.any with a fallback for Node < 20.3 (package engines allow Node >= 18). */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  const native = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any
  if (typeof native === 'function') return native.call(AbortSignal, signals)
  const ac = new AbortController()
  for (const s of signals) {
    if (s.aborted) {
      ac.abort(s.reason)
      break
    }
    s.addEventListener('abort', () => ac.abort(s.reason), { once: true })
  }
  return ac.signal
}

/** `{base}/audio/transcriptions`: http(s) only, no credentials in the URL, idempotent suffix. */
export function transcriptionsUrl(baseUrl: string): URL {
  const url = new URL(baseUrl.trim())
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('remote ASR baseUrl must be http(s)')
  if (url.username || url.password) throw new Error('remote ASR baseUrl must not contain credentials')
  const noSlash = url.pathname.replace(/\/+$/, '')
  const base = noSlash.endsWith('/audio/transcriptions') ? noSlash.slice(0, -'/audio/transcriptions'.length) : noSlash
  url.pathname = `${base}/audio/transcriptions`
  url.search = ''
  url.hash = ''
  return url
}

/**
 * POST one finalized segment. Returns the trimmed text ('' = no speech). Throws on HTTP/network/timeout errors.
 * Redirects are refused (`redirect: 'error'`) so a LAN endpoint cannot bounce audio elsewhere.
 * A1: the host must pass `allowedHosts` (host-allowlist.ts); a refused host throws `OutboundBlockedError` before
 * any request is made, and the connection is pinned to the checked address.
 */
export async function remoteTranscribe(chunks: Float32Array[], o: RemoteAsrOptions, signal?: AbortSignal): Promise<string> {
  const total = chunks.reduce((acc, c) => acc + c.length, 0)
  if (total < 1600) return '' // <100 ms: nothing worth sending
  const wav = encodeWav16k(chunks)
  const bytes = new Uint8Array(new ArrayBuffer(wav.length))
  bytes.set(wav)
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'segment.wav')
  if (o.model) form.append('model', o.model)
  if (o.language) form.append('language', o.language)
  form.append('response_format', 'json')
  const timeout = AbortSignal.timeout(o.timeoutMs)
  const res = await guardedFetch(transcriptionsUrl(o.baseUrl), {
    method: 'POST',
    body: form,
    redirect: 'error',
    headers: o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : undefined,
    signal: signal ? anySignal([signal, timeout]) : timeout,
  }, o.allowedHosts ?? [], { lookup: o.lookup })
  if (!res.ok) throw new Error(`remote ASR HTTP ${res.status}`)
  const j = (await res.json()) as { text?: unknown }
  return typeof j.text === 'string' ? j.text.trim() : ''
}

export type RemoteAsrResult =
  | { status: 'ok'; text: string }
  | { status: 'aborted' }
  | { status: 'failed'; error: unknown; streakStart: boolean; skipped?: true }

/**
 * Per-session in-flight tracking (abort on barge-in/reset) and failure streaks (notice once per streak).
 */
export class RemoteAsrGate {
  private readonly inflight = new Map<string, Set<AbortController>>()
  private readonly failing = new Set<string>()
  private readonly transcribe: typeof remoteTranscribe
  private readonly isDown?: () => boolean

  /** `isDown` (Maya patch B4): circuit breaker open → fail at once without a request (`skipped`, no new streak). */
  constructor(transcribe: typeof remoteTranscribe = remoteTranscribe, isDown?: () => boolean) {
    this.transcribe = transcribe
    this.isDown = isDown
  }

  async run(sessionId: string, chunks: Float32Array[], o: RemoteAsrOptions): Promise<RemoteAsrResult> {
    if (this.isDown?.()) return { status: 'failed', error: new Error('remote ASR down (circuit breaker)'), streakStart: false, skipped: true }
    const ac = new AbortController()
    let set = this.inflight.get(sessionId)
    if (!set) {
      set = new Set()
      this.inflight.set(sessionId, set)
    }
    set.add(ac)
    try {
      const text = await this.transcribe(chunks, o, ac.signal)
      this.failing.delete(sessionId) // a success (even "no speech") ends the failure streak
      return { status: 'ok', text }
    } catch (error) {
      if (ac.signal.aborted) return { status: 'aborted' } // barge-in/reset: not a failure
      const streakStart = !this.failing.has(sessionId)
      this.failing.add(sessionId)
      return { status: 'failed', error, streakStart }
    } finally {
      set.delete(ac)
      if (set.size === 0) this.inflight.delete(sessionId)
    }
  }

  /** Barge-in / session reset: abort every in-flight request of the session. */
  abort(sessionId: string): void {
    const set = this.inflight.get(sessionId)
    if (!set) return
    for (const ac of set) ac.abort(new Error('remote ASR aborted (session reset)'))
  }

  dispose(): void {
    for (const sessionId of [...this.inflight.keys()]) this.abort(sessionId)
    this.failing.clear()
  }
}

/** P0-3 "Test connection" result. Never contains the key; `detail` is a short error code (e.g. ENOTFOUND). */
export interface RemoteAsrProbeResult {
  ok: boolean
  ms: number
  /** HTTP status, 0 when no HTTP response was received. */
  status: number
  error?: 'not_configured' | 'invalid_url' | 'http_error' | 'timeout' | 'refused' | 'redirect' | 'network' | 'bad_response' | 'host_not_allowed'
  detail?: string
}

/** 0.5 s of 16 kHz silence as WAV (the probe payload; ~16 KB). */
export function probeWav(ms = 500): Buffer {
  return encodeWav16k([new Float32Array(Math.round((16000 * ms) / 1000))])
}

/**
 * P0-3: send ~0.5 s of silence to the configured endpoint once and report `{ ok, ms, status, error? }`.
 * Same request shape and rules as `remoteTranscribe`: http(s) only, no credentials in the URL, no redirects,
 * host must pass `allowedHosts` (error `host_not_allowed`, no request made).
 */
export async function probeRemoteAsr(o: RemoteAsrOptions | null, now: () => number = Date.now): Promise<RemoteAsrProbeResult> {
  const t0 = now()
  const done = (r: Omit<RemoteAsrProbeResult, 'ms'>): RemoteAsrProbeResult => ({ ...r, ms: Math.max(0, now() - t0) })
  if (!o || !o.baseUrl.trim()) return done({ ok: false, status: 0, error: 'not_configured' })
  let url: URL
  try {
    url = transcriptionsUrl(o.baseUrl)
  } catch {
    return done({ ok: false, status: 0, error: 'invalid_url' })
  }
  const wav = probeWav()
  const bytes = new Uint8Array(new ArrayBuffer(wav.length))
  bytes.set(wav)
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'probe.wav')
  if (o.model) form.append('model', o.model)
  if (o.language) form.append('language', o.language)
  form.append('response_format', 'json')
  try {
    const res = await guardedFetch(url, {
      method: 'POST',
      body: form,
      redirect: 'error',
      headers: o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : undefined,
      signal: AbortSignal.timeout(o.timeoutMs),
    }, o.allowedHosts ?? [], { lookup: o.lookup })
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined)
      return done({ ok: false, status: res.status, error: 'http_error' })
    }
    try {
      const j = (await res.json()) as unknown
      if (j === null || typeof j !== 'object') return done({ ok: false, status: res.status, error: 'bad_response' })
    } catch {
      return done({ ok: false, status: res.status, error: 'bad_response' })
    }
    return done({ ok: true, status: res.status })
  } catch (e) {
    // A1: refused by allowedHosts before any request (detail = not_allowed | blocked_address).
    if (e instanceof OutboundBlockedError) {
      if (e.code === 'host_not_allowed') return done({ ok: false, status: 0, error: 'host_not_allowed', detail: e.reason })
      if (e.code === 'invalid_url') return done({ ok: false, status: 0, error: 'invalid_url' })
      return done({ ok: false, status: 0, error: 'network', detail: 'ENOTFOUND' })
    }
    const err = e as { name?: string; cause?: { code?: unknown; message?: unknown } }
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return done({ ok: false, status: 0, error: 'timeout' })
    const code = typeof err?.cause?.code === 'string' ? err.cause.code : ''
    const msg = typeof err?.cause?.message === 'string' ? err.cause.message : ''
    if (/redirect/i.test(msg)) return done({ ok: false, status: 0, error: 'redirect' })
    if (code === 'ECONNREFUSED') return done({ ok: false, status: 0, error: 'refused', detail: code })
    return done({ ok: false, status: 0, error: 'network', ...(/^[A-Z0-9_]{2,40}$/.test(code) ? { detail: code } : {}) })
  }
}

/**
 * Maya patch P1-7: live preview captions while a Hindi segment is still being spoken.
 *
 * zipformer2 partials only know zh/en, so with remoteAsr they are hidden. When `remoteAsr.partialIntervalMs > 0`
 * the host POSTs the segment-so-far to the remote ASR about every interval and returns the latest result as a
 * separate `preview` field of the partial response. A preview is a CAPTION ONLY: it never becomes the partial
 * `text`, never enters the draft, never reaches auto-send, and is never cached as a final.
 *
 * Rules (per session):
 *  - off unless remoteAsr is active and partialIntervalMs > 0 (clamped to >= MIN_INTERVAL_MS);
 *  - at most 1 preview request in flight;
 *  - no preview for a segment under MIN_PREVIEW_SAMPLES (~0.8 s) or with no new audio since the last one;
 *  - a newer epoch makes older previews stale (aborted, result dropped);
 *  - a final for the epoch (close), a reset/barge-in (reset) or dispose aborts the in-flight preview, and a closed
 *    epoch never gets a preview again, so a preview can never overwrite a final;
 *  - failures are silent: no failure-streak notice, no effect on the final path.
 */
import { remoteTranscribe, type RemoteAsrOptions } from './remote-asr.ts'

/** ~0.8 s at 16 kHz: shorter segments never trigger a preview request. */
export const MIN_PREVIEW_SAMPLES = 12800
/** Floor for partialIntervalMs (load guard for a shared ASR service). */
export const MIN_INTERVAL_MS = 500
/** How many closed epochs to remember per session (epochs are monotonic within a reset generation). */
const CLOSED_KEEP = 64

interface PreviewSession {
  /** Epoch the state below belongs to (newest seen). */
  epoch: number
  /** Latest preview text for `epoch` ('' = none yet). */
  text: string
  /** Wall clock of the last preview request start for `epoch` (0 = none yet). */
  lastStartAt: number
  /** Sample count sent with the last preview request for `epoch`. */
  lastSamples: number
  /** In-flight preview request (at most one per session). */
  inflight: { epoch: number; ac: AbortController } | null
  /** Epochs whose final started (or finished): never previewed again. */
  closed: Set<number>
}

export function previewIntervalMs(o: RemoteAsrOptions | null): number {
  const v = o?.partialIntervalMs
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return 0
  return Math.max(MIN_INTERVAL_MS, Math.floor(v))
}

export class RemoteAsrPreview {
  private readonly sessions = new Map<string, PreviewSession>()
  private readonly transcribe: typeof remoteTranscribe
  private readonly now: () => number

  constructor(transcribe: typeof remoteTranscribe = remoteTranscribe, now: () => number = Date.now) {
    this.transcribe = transcribe
    this.now = now
  }

  /**
   * Called on every non-final feed of (sessionId, epoch). May start one preview request (fire-and-forget) and
   * returns the latest preview text for this epoch, or undefined when off / nothing to show.
   */
  tick(sessionId: string, epoch: number, allSamples: Float32Array[], o: RemoteAsrOptions | null): string | undefined {
    const interval = previewIntervalMs(o)
    if (!o || interval === 0) return undefined
    let s = this.sessions.get(sessionId)
    if (!s) {
      s = { epoch, text: '', lastStartAt: 0, lastSamples: 0, inflight: null, closed: new Set() }
      this.sessions.set(sessionId, s)
    }
    if (s.closed.has(epoch) || epoch < s.epoch) return undefined // finalized or stale segment
    if (epoch > s.epoch) {
      // New segment: everything about the older epoch is stale.
      if (s.inflight && s.inflight.epoch < epoch) this.abortInflight(s)
      s.epoch = epoch
      s.text = ''
      s.lastStartAt = 0
      s.lastSamples = 0
    }
    const total = allSamples.reduce((n, c) => n + c.length, 0)
    const now = this.now()
    if (
      !s.inflight &&
      total >= MIN_PREVIEW_SAMPLES &&
      total > s.lastSamples &&
      (s.lastStartAt === 0 || now - s.lastStartAt >= interval)
    ) {
      this.start(sessionId, s, epoch, allSamples.slice(), total, o, now)
    }
    return s.text ? s.text : undefined
  }

  /** Final for (sessionId, epoch) starts: abort its (and older) in-flight preview; never preview it again. */
  close(sessionId: string, epoch: number): void {
    const s = this.sessions.get(sessionId)
    if (!s) return
    if (s.inflight && s.inflight.epoch <= epoch) this.abortInflight(s)
    s.closed.add(epoch)
    if (s.closed.size > CLOSED_KEEP) {
      const oldest = s.closed.values().next().value
      if (oldest !== undefined) s.closed.delete(oldest)
    }
    if (s.epoch === epoch) s.text = ''
  }

  /** Reset / barge-in: abort and forget everything of the session (epochs restart after a reset). */
  reset(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (!s) return
    this.abortInflight(s)
    this.sessions.delete(sessionId)
  }

  dispose(): void {
    for (const sid of [...this.sessions.keys()]) this.reset(sid)
  }

  /** Test/diagnostic view: is a preview request in flight for the session? */
  inflight(sessionId: string): boolean {
    return Boolean(this.sessions.get(sessionId)?.inflight)
  }

  private abortInflight(s: PreviewSession): void {
    const f = s.inflight
    if (!f) return
    s.inflight = null
    f.ac.abort(new Error('remote ASR preview aborted'))
  }

  private start(
    sessionId: string,
    s: PreviewSession,
    epoch: number,
    chunks: Float32Array[],
    total: number,
    o: RemoteAsrOptions,
    now: number,
  ): void {
    const ac = new AbortController()
    const mine = { epoch, ac }
    s.inflight = mine
    s.lastStartAt = now
    s.lastSamples = total
    void this.transcribe(chunks, o, ac.signal).then(
      (text) => {
        // Drop if aborted/superseded, the session was reset (new state object), the epoch moved on or was finalized.
        if (ac.signal.aborted || this.sessions.get(sessionId) !== s || s.inflight !== mine) return
        s.inflight = null
        if (s.epoch !== epoch || s.closed.has(epoch)) return
        if (text) s.text = text
      },
      () => {
        // Preview failure is silent (no notice, no streak); the final path is unaffected.
        if (s.inflight === mine) s.inflight = null
      },
    )
  }
}

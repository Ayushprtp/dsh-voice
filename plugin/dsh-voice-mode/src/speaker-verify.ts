/**
 * Maya patch A4: speaker verification (host only).
 *
 * The owner enrols 3 short samples in Settings; the host keeps ONLY the averaged embedding (+ the per-sample
 * embeddings, for re-enrol checks) in a 0600 file. On every final segment the host computes the segment's
 * embedding and its cosine similarity to the owner. Below `threshold` the segment is dropped (never sent, never
 * transcribed remotely), a visible notice is shown and a short spoken notice is said once per streak.
 *
 * Off by default. `enabled: 'auto'` never turns it on: it only shows a suggestion in Settings when `allowLan` is
 * on (ground rule 2: with nothing configured there is no new work, network call or spoken line).
 * Disabled (or not enrolled) = zero work: the model is never loaded and no embedding is computed.
 */

export interface SpeakerVerifyConfig {
  /** true = verify every final segment (needs an enrolment); 'auto' = only suggest it (allowLan on); false = off. */
  enabled: boolean | 'auto'
  /** Cosine similarity needed to accept a segment (0..1). */
  threshold: number
  /** Segments shorter than this are dropped (too short to verify) while verification is on. */
  minSegmentMs: number
}

/** Default threshold chosen on the TTS-voice proxy set (test/fixtures/speaker); tune it on real voices. */
export const SPEAKER_VERIFY_DEFAULTS: SpeakerVerifyConfig = { enabled: false, threshold: 0.66, minSegmentMs: 700 }

/** Embedding input cap: the first 8 s of a segment are enough to verify and bound the CPU cost. */
export const SPEAKER_MAX_VERIFY_SAMPLES = 16000 * 8
export const SPEAKER_SAMPLE_RATE = 16000

/** Local copy of the A5 audit contract (structural typing; see brief). */
export interface VoiceAuditEntry {
  t: number
  sessionId: string
  heard: string
  sent: string | null
  action: 'sent' | 'held' | 'dropped' | 'status-answered' | 'chat-answered' | 'control' | 'confirmed' | 'edited'
  route?: string
  policy?: string
  reason?: string
}
export interface VoiceAuditSink {
  record(e: VoiceAuditEntry): void
}

/** Verification is on only with an explicit `enabled: true` ('auto' never enables it). */
export function speakerVerifyOn(cfg: Partial<SpeakerVerifyConfig> | undefined): boolean {
  return cfg?.enabled === true
}

/** 'auto' + allowLan → Settings shows a suggestion (and nothing else changes). */
export function speakerVerifySuggested(cfg: Partial<SpeakerVerifyConfig> | undefined, allowLan: boolean): boolean {
  return cfg?.enabled === 'auto' && allowLan
}

/** Settings section visible? Only when the user opted in, was offered the suggestion, or already enrolled. */
export function speakerSectionVisible(cfg: Partial<SpeakerVerifyConfig> | undefined, allowLan: boolean, enrolled: boolean): boolean {
  return speakerVerifyOn(cfg) || speakerVerifySuggested(cfg, allowLan) || enrolled
}

export function l2normalize(v: ArrayLike<number>): Float32Array {
  let s = 0
  for (let i = 0; i < v.length; i++) s += v[i] * v[i]
  const n = Math.sqrt(s)
  const out = new Float32Array(v.length)
  if (!(n > 0) || !Number.isFinite(n)) return out
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n
  return out
}

/** Cosine similarity; NaN when the lengths differ or a vector is zero/non-finite (callers treat NaN as reject). */
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return NaN
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  const d = Math.sqrt(na) * Math.sqrt(nb)
  if (!(d > 0) || !Number.isFinite(d)) return NaN
  return dot / d
}

/** Mean of L2-normalised embeddings, normalised again (the stored owner vector). */
export function averageEmbedding(list: readonly ArrayLike<number>[]): Float32Array {
  if (list.length === 0) throw new Error('no embeddings')
  const dim = list[0].length
  const acc = new Float32Array(dim)
  for (const v of list) {
    if (v.length !== dim) throw new Error('embedding dimension mismatch')
    const n = l2normalize(v)
    for (let i = 0; i < dim; i++) acc[i] += n[i]
  }
  return l2normalize(acc)
}

/** Accept iff similarity >= threshold. NaN / non-finite never passes. */
export function decideSpeaker(similarity: number, threshold: number): boolean {
  return Number.isFinite(similarity) && similarity >= threshold
}

/** Lowest pairwise similarity between enrolment samples (low = probably not one person / bad recording). */
export function minPairwiseSimilarity(list: readonly ArrayLike<number>[]): number {
  let min = 1
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) min = Math.min(min, cosineSimilarity(list[i], list[j]))
  return min
}

/** Concatenate segment chunks, capped to `max` samples (the first `max`). */
export function concatSamples(chunks: readonly Float32Array[], max = SPEAKER_MAX_VERIFY_SAMPLES): Float32Array {
  let n = 0
  for (const c of chunks) n += c.length
  const out = new Float32Array(Math.min(n, max))
  let off = 0
  for (const c of chunks) {
    if (off >= out.length) break
    const take = Math.min(c.length, out.length - off)
    out.set(take === c.length ? c : c.subarray(0, take), off)
    off += take
  }
  return out
}

export function totalSamples(chunks: readonly Float32Array[]): number {
  let n = 0
  for (const c of chunks) n += c.length
  return n
}

/** What the gate needs from the model (16 kHz mono float in, embedding out). */
export interface SpeakerEmbedder {
  readonly dim: number
  embed(samples: Float32Array): Float32Array
}

/** Stored owner profile (embeddings only — never audio). */
export interface SpeakerProfile {
  v: 1
  model: string
  dim: number
  owner: number[]
  samples: number[][]
  enrolledAt: number
}

export type SpeakerDropReason = 'speaker_mismatch' | 'too_short' | 'speaker_unavailable'
export type SpeakerVerdict =
  | { ok: true; similarity: number; ms: number }
  | { ok: false; reason: SpeakerDropReason; similarity?: number; ms: number; streakStart: boolean }

/** Spoken notice (once per streak). */
export const SPEAKER_NOTICE_TEMPLATES: Readonly<Record<'hinglish' | 'en', string>> = {
  hinglish: 'Yeh aawaz pehchaani nahi gayi, isliye message nahi bheja.',
  en: "I didn't recognise that voice, so nothing was sent.",
}

export interface SpeakerGateOptions {
  config: () => Partial<SpeakerVerifyConfig> | undefined
  profile: () => SpeakerProfile | null
  /** Lazily loads the model (only called while verification is active). */
  embedder: () => Promise<SpeakerEmbedder>
  audit?: VoiceAuditSink
  now?: () => number
}

/** Rolling stats for diagnostics (B3 may read snapshot()). */
const TIMING_WINDOW = 200

export class SpeakerGate {
  private readonly opts: SpeakerGateOptions
  private readonly now: () => number
  private readonly streak = new Map<string, boolean>()
  private timings: number[] = []
  private checks = 0
  private rejects = 0
  private lastSimilarity: number | null = null

  constructor(opts: SpeakerGateOptions) {
    this.opts = opts
    this.now = opts.now ?? (() => performance.now())
  }

  cfg(): SpeakerVerifyConfig {
    return { ...SPEAKER_VERIFY_DEFAULTS, ...(this.opts.config() ?? {}) }
  }

  /** On = enabled:true AND an owner is enrolled. Off = no work at all. */
  active(): boolean {
    return speakerVerifyOn(this.opts.config()) && this.opts.profile() !== null
  }

  /** Check one final segment. Returns null when inactive (caller proceeds exactly as before). */
  async check(sessionId: string, chunks: readonly Float32Array[]): Promise<SpeakerVerdict | null> {
    if (!this.active()) return null
    const profile = this.opts.profile()
    if (!profile) return null
    const cfg = this.cfg()
    const t0 = this.now()
    const n = totalSamples(chunks)
    if ((n / SPEAKER_SAMPLE_RATE) * 1000 < cfg.minSegmentMs) return this.reject(sessionId, 'too_short', 0)
    let sim: number
    try {
      const emb = await this.opts.embedder()
      const v = emb.embed(concatSamples(chunks))
      sim = cosineSimilarity(v, profile.owner)
    } catch {
      return this.reject(sessionId, 'speaker_unavailable', this.now() - t0)
    }
    const ms = this.now() - t0
    this.noteTiming(ms)
    this.checks++
    this.lastSimilarity = Number.isFinite(sim) ? Math.round(sim * 1000) / 1000 : null
    if (!decideSpeaker(sim, cfg.threshold)) return this.reject(sessionId, 'speaker_mismatch', ms, sim)
    this.streak.delete(sessionId)
    return { ok: true, similarity: sim, ms }
  }

  private reject(sessionId: string, reason: SpeakerDropReason, ms: number, similarity?: number): SpeakerVerdict {
    if (reason !== 'speaker_mismatch') this.checks++
    this.rejects++
    const streakStart = !this.streak.get(sessionId)
    this.streak.set(sessionId, true)
    this.opts.audit?.record({
      t: Date.now(),
      sessionId,
      heard: '', // the segment is dropped before any transcription
      sent: null,
      action: 'dropped',
      reason,
      ...(similarity !== undefined && Number.isFinite(similarity) ? { policy: `speaker similarity ${similarity.toFixed(3)} < ${this.cfg().threshold}` } : {}),
    })
    return { ok: false, reason, ms, streakStart, ...(similarity !== undefined && Number.isFinite(similarity) ? { similarity } : {}) }
  }

  /** Forget a session's notice streak (session ended / voice mode left). */
  reset(sessionId: string): void {
    this.streak.delete(sessionId)
  }

  private noteTiming(ms: number): void {
    this.timings.push(ms)
    if (this.timings.length > TIMING_WINDOW) this.timings.shift()
  }

  snapshot(): { checks: number; rejects: number; p50Ms: number | null; p95Ms: number | null; lastSimilarity: number | null } {
    const s = [...this.timings].sort((a, b) => a - b)
    const q = (p: number): number | null => (s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))] * 10) / 10 : null)
    return { checks: this.checks, rejects: this.rejects, p50Ms: q(0.5), p95Ms: q(0.95), lastSimilarity: this.lastSimilarity }
  }
}

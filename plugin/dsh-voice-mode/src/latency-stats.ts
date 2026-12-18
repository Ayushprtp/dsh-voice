/**
 * Maya patch P1-5: per-turn voice latency, rolling window, p50/p95 per stage and per language.
 *
 * Pure module (no Node or DOM APIs): the host (`/voice-mode/latency` route), the browser (status bar and
 * "Copy diagnostics") and `scripts/bench-maya-latency.mjs` all use the same maths.
 *
 * Stages of one voice turn (milliseconds):
 *   speechEndToFinal     end of speech -> final transcript ready (client: utterance-end -> final-ready)
 *     vadToAsrRequest    end of speech -> final upload sent (VAD hangover + endpoint confirm; client: -> submitted)
 *     remoteAsr          remote ASR request duration (host-measured; only when remoteAsr.baseUrl is set)
 *   finalToFirstToken    final transcript -> first agent token (client: final-ready -> first-llm-token)
 *   firstTokenToFirstAudio  first agent token -> first audio actually played (client: -> first-audio-played)
 *   speechEndToFirstAudio   end of speech -> first audio played (the whole turn)
 *
 * Measurement is passive: nothing here changes behaviour. The browser only reports turns when the existing
 * developer telemetry flag (localStorage 'dsh-voice-mode.telemetry' = '1') is on.
 */

export type LatencyLang = 'hi' | 'en'

export const LATENCY_STAGES = [
  'speechEndToFinal',
  'vadToAsrRequest',
  'remoteAsr',
  'finalToFirstToken',
  'firstTokenToFirstAudio',
  'speechEndToFirstAudio',
] as const

export type LatencyStage = (typeof LATENCY_STAGES)[number]

/** Targets from the Maya spec: final transcript under 0.6 s, first audio under 1.5 s (from end of speech). */
export const LATENCY_TARGETS: Partial<Record<LatencyStage, number>> = {
  speechEndToFinal: 600,
  speechEndToFirstAudio: 1500,
}

/** Default rolling window size (last N turns). */
export const LATENCY_WINDOW = 200

/** One measured voice turn. Missing stages stay undefined (e.g. remoteAsr when remote ASR is off). */
export interface LatencyTurn {
  at: number
  lang: LatencyLang
  stages: Partial<Record<LatencyStage, number>>
}

export interface LatencyPercentiles {
  n: number
  p50: number | null
  p95: number | null
}

export interface LatencyStageSummary {
  target: number | null
  all: LatencyPercentiles
  hi: LatencyPercentiles
  en: LatencyPercentiles
}

export interface LatencySummary {
  turns: number
  window: number
  byLang: Record<LatencyLang, number>
  stages: Record<LatencyStage, LatencyStageSummary>
}

/** Upper bound for one stage value; anything larger is a stale or broken measurement and is dropped. */
const MAX_STAGE_MS = 120_000

/**
 * Percentile with linear interpolation between closest ranks (same as numpy's default "linear").
 * Returns null for an empty list. `p` is 0..100.
 */
export function percentile(values: readonly number[], p: number): number | null {
  const xs = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (xs.length === 0) return null
  const q = Math.min(100, Math.max(0, p)) / 100
  const pos = (xs.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  if (lo === hi) return xs[lo]
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo)
}

function pct(values: readonly number[]): LatencyPercentiles {
  const p50 = percentile(values, 50)
  const p95 = percentile(values, 95)
  return { n: values.length, p50: p50 === null ? null : Math.round(p50), p95: p95 === null ? null : Math.round(p95) }
}

/**
 * Romanized Hindi function words (Hinglish). Common enough to tag a sentence, rare in English.
 * Words that are also English ("main", "to", "do", "me", "the") are left out on purpose.
 */
const HINGLISH_WORDS = new Set([
  'hai', 'hain', 'ho', 'hoga', 'hogi', 'tha', 'thi', 'kya', 'kyaa', 'kyun', 'kyon', 'kaise', 'kaisa', 'kahan', 'kab',
  'kitna', 'kitne', 'kitni', 'kaun', 'nahi', 'nahin', 'nai', 'mujhe', 'mujhko', 'mera', 'meri', 'mere', 'tum', 'tumhara',
  'aap', 'aapka', 'aapki', 'apna', 'apni', 'yeh', 'ye', 'woh', 'wo', 'vo', 'isko', 'usko', 'iska', 'uska', 'karo', 'karna',
  'karke', 'kar', 'kariye', 'karein', 'batao', 'bataiye', 'bata', 'dikhao', 'chahiye', 'chahie', 'bhi', 'aur', 'lekin',
  'abhi', 'kal', 'aaj', 'accha', 'acha', 'achha', 'theek', 'thik', 'haan', 'bahut', 'zyada', 'kuch', 'sab', 'mein',
  'mai', 'hum', 'humko', 'hamara', 'kijiye', 'dijiye', 'dekho', 'samjhao', 'chalo', 'jaldi', 'wala', 'wali', 'waale', 'ka',
  'ki', 'ke', 'ko', 'se', 'par', 'pe', 'liye', 'raha', 'rahi', 'rahe', 'gaya', 'gayi', 'diya', 'kiya', 'hua', 'hui', 'agar',
  'toh', 'phir', 'fir', 'matlab', 'yaar', 'bhai', 'ji',
])

const DEVANAGARI = /[\u0900-\u097F]/

/**
 * Language tag for a turn -> 'hi' or 'en'.
 * - Devanagari words make up at least 30% of the words -> 'hi' (a lone "आई" for "I" in an English sentence,
 *   which Maya STT sometimes outputs, stays 'en').
 * - Hinglish: Devanagari words plus known romanized Hindi function words are at least 2 AND at least 25% of
 *   the words -> 'hi' (short English sentences with one borrowed word stay 'en').
 * - Else 'en'.
 */
export function detectLatencyLang(text: string): LatencyLang {
  if (!text) return 'en'
  const words = text.toLowerCase().match(/[\u0900-\u097F]+|[a-z]+/g) ?? []
  if (words.length === 0) return 'en'
  let dev = 0
  let hits = 0
  for (const w of words) {
    if (DEVANAGARI.test(w)) dev++
    else if (HINGLISH_WORDS.has(w)) hits++
  }
  if (dev / words.length >= 0.3) return 'hi'
  const hindi = dev + hits
  return hindi >= 2 && hindi / words.length >= 0.25 ? 'hi' : 'en'
}

function cleanMs(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined
  if (v < 0 || v > MAX_STAGE_MS) return undefined
  return Math.round(v)
}

/**
 * Validates an untrusted turn report (route body). Unknown keys are ignored, out-of-range values are
 * dropped, and a turn without any valid stage is rejected (null).
 */
export function sanitizeLatencyTurn(input: unknown, now: number): LatencyTurn | null {
  if (!input || typeof input !== 'object') return null
  const o = input as { lang?: unknown; stages?: unknown }
  const lang: LatencyLang = o.lang === 'hi' ? 'hi' : 'en'
  const raw = (o.stages && typeof o.stages === 'object' ? o.stages : {}) as Record<string, unknown>
  const stages: Partial<Record<LatencyStage, number>> = {}
  let any = false
  for (const s of LATENCY_STAGES) {
    const v = cleanMs(raw[s])
    if (v !== undefined) {
      stages[s] = v
      any = true
    }
  }
  return any ? { at: now, lang, stages } : null
}

/** Client stage timestamps (absolute ms, same clock) -> per-turn stage durations. */
export interface TurnMarks {
  'utterance-end'?: number
  submitted?: number
  'final-ready'?: number
  'first-llm-token'?: number
  'first-audio-played'?: number
}

export function turnFromMarks(m: TurnMarks, lang: LatencyLang, now: number, remoteAsrMs?: number): LatencyTurn | null {
  const d = (a?: number, b?: number): number | undefined => (a === undefined || b === undefined ? undefined : cleanMs(b - a))
  return sanitizeLatencyTurn(
    {
      lang,
      stages: {
        speechEndToFinal: d(m['utterance-end'], m['final-ready']),
        vadToAsrRequest: d(m['utterance-end'], m.submitted),
        remoteAsr: remoteAsrMs,
        finalToFirstToken: d(m['final-ready'], m['first-llm-token']),
        firstTokenToFirstAudio: d(m['first-llm-token'], m['first-audio-played']),
        speechEndToFirstAudio: d(m['utterance-end'], m['first-audio-played']),
      },
    },
    now,
  )
}

/** Fixed-size ring of the last `capacity` turns (oldest dropped first). */
export class LatencyWindow {
  readonly capacity: number
  private buf: LatencyTurn[] = []

  constructor(capacity: number = LATENCY_WINDOW) {
    this.capacity = Math.max(1, Math.floor(capacity))
  }

  push(turn: LatencyTurn): void {
    this.buf.push(turn)
    if (this.buf.length > this.capacity) this.buf.splice(0, this.buf.length - this.capacity)
  }

  get size(): number {
    return this.buf.length
  }

  turns(): readonly LatencyTurn[] {
    return this.buf
  }

  clear(): void {
    this.buf = []
  }

  summary(): LatencySummary {
    return summarizeLatency(this.buf, this.capacity)
  }
}

export function summarizeLatency(turns: readonly LatencyTurn[], window: number = LATENCY_WINDOW): LatencySummary {
  const byLang: Record<LatencyLang, number> = { hi: 0, en: 0 }
  for (const t of turns) byLang[t.lang]++
  const stages = {} as Record<LatencyStage, LatencyStageSummary>
  for (const s of LATENCY_STAGES) {
    const all: number[] = []
    const hi: number[] = []
    const en: number[] = []
    for (const t of turns) {
      const v = t.stages[s]
      if (v === undefined) continue
      all.push(v)
      ;(t.lang === 'hi' ? hi : en).push(v)
    }
    stages[s] = { target: LATENCY_TARGETS[s] ?? null, all: pct(all), hi: pct(hi), en: pct(en) }
  }
  return { turns: turns.length, window, byLang, stages }
}

/** Compact one-line text for the status bar / diagnostics: "final p50 0.42s p95 0.71s (<0.6s)". */
export function formatLatencyLine(summary: LatencySummary, stage: LatencyStage, label: string): string | null {
  const s = summary.stages[stage]
  if (s.all.n === 0 || s.all.p50 === null || s.all.p95 === null) return null
  const f = (ms: number): string => `${(ms / 1000).toFixed(2)}s`
  const tgt = s.target === null ? '' : ` (<${s.target / 1000}s${s.all.p95 <= s.target ? ' ok' : ' over'})`
  return `${label} p50 ${f(s.all.p50)} p95 ${f(s.all.p95)}${tgt}`
}

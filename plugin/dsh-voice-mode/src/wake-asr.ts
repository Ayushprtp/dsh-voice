/**
 * Maya patch E3: "Hey Maya" / "Maya suno" wake word for Hindi + English (asr-prefix fallback).
 *
 * The built-in wake word (wakeword.ts) matches the local zipformer partials, which only know Chinese/English, so
 * "Maya suno" never matches. No sherpa-onnx keyword-spotting model covers Hindi (evaluation in
 * docs/maya-integration.md §8.4), so this fallback sends short windows to the configured remote ASR (Maya) while
 * voice mode is in wake standby and checks whether the text starts with one of the configured phrases.
 *
 * Limits (all enforced on the host, see WakeAsrGate):
 *   - opt-in: `mayaWake.enabled` defaults to false; only runs when remote ASR is configured
 *   - only in wake standby (the client sends nothing else to this route)
 *   - at most `windowMs` (≤ 2000 ms) of audio per request, one request in flight per session
 *   - at most `maxPerMinute` requests per session per minute
 *   - audio is never stored; only the matched phrase (not the text) is returned
 */
import { matchWakeWord, normalizeWake } from './wakeword.ts'

export interface MayaWakeConfig {
  enabled: boolean
  engine: 'asr-prefix' | 'kws'
  phrases: string[]
  windowMs: number
  maxPerMinute: number
}

export const MAYA_WAKE_DEFAULTS: MayaWakeConfig = {
  enabled: false,
  engine: 'asr-prefix',
  phrases: ['hey maya', 'hi maya', 'hello maya', 'ok maya', 'maya suno', 'हे माया', 'माया सुनो'],
  windowMs: 2000,
  maxPerMinute: 12,
}

export const WAKE_WINDOW_MAX_MS = 2000
/** A phrase needs at least this many letters ("maya" alone would wake on every "Maya ji"). */
export const MIN_PHRASE_LETTERS = 6

const DEV_VOWELS: Record<string, string> = { अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऋ: 'ri' }
const DEV_MATRAS: Record<string, string> = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri', 'ं': 'n', 'ँ': 'n', 'ः': 'h' }
const DEV_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h',
}
const VIRAMA = '्'
const NUKTA = '़'

/** Devanagari → rough Latin (Hindi schwa rules simplified: a consonant gets "a" unless a matra, virama or word end follows). */
export function devanagariToLatin(text: string): string {
  const chars = [...String(text ?? '').normalize('NFC')]
  let out = ''
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]
    if (c === NUKTA) continue
    if (DEV_VOWELS[c] !== undefined) out += DEV_VOWELS[c]
    else if (DEV_MATRAS[c] !== undefined) out += DEV_MATRAS[c]
    else if (DEV_CONSONANTS[c] !== undefined) {
      out += DEV_CONSONANTS[c]
      let j = i + 1
      while (chars[j] === NUKTA) j++
      const next = chars[j]
      const wordEnd = next === undefined || !(DEV_CONSONANTS[next] !== undefined || DEV_MATRAS[next] !== undefined || next === VIRAMA)
      if (next !== VIRAMA && DEV_MATRAS[next ?? ''] === undefined && !wordEnd) out += 'a'
    } else if (c === VIRAMA) continue
    else out += c
  }
  return out
}

/**
 * Script- and spelling-tolerant key: Devanagari transliterated, lower case, letters only, doubled letters collapsed
 * ("maaya सुनो" and "Maya suno" both → "mayasuno"; "हे माया" → "hemaya").
 */
export function wakeKey(text: string): string {
  return devanagariToLatin(text)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The phrase the text starts with (fuzzy: up to 3 leading letters, one edit; any script), or null. */
export function matchWakePhrase(text: string, phrases: readonly string[]): string | null {
  const t = wakeKey(text)
  if (!normalizeWake(t)) return null
  for (const p of phrases) {
    const phrase = String(p ?? '').trim()
    const key = wakeKey(phrase)
    if (normalizeWake(key).length < MIN_PHRASE_LETTERS) continue // too short to be safe ("maya" alone wakes on names)
    if (matchWakeWord(t, key)) return phrase
  }
  return null
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/**
 * Remove the wake phrase from the start of a final transcript in any script ("माया सुनो, रिपोर्ट" with phrase
 * "maya suno" → "रिपोर्ट"). Not found → text unchanged (never lose the command).
 */
export function stripWakePhrase(text: string, phrase: string): string {
  const raw = String(text ?? '')
  const w = normalizeWake(wakeKey(phrase))
  if (w.length < MIN_PHRASE_LETTERS) return raw
  const chars = [...raw]
  for (let i = 1; i <= Math.min(chars.length, 60); i++) {
    const head = chars.slice(0, i).join('')
    const k = normalizeWake(wakeKey(head))
    if (k.length < w.length - 1) continue
    if (k.length > w.length + 4) break
    // the head must end on a word boundary of the original text
    const next = chars[i]
    if (next !== undefined && !/[\s,.!?।;:\-]/.test(next)) continue
    if (levenshtein(k, w) <= 1) {
      return chars.slice(i).join('').replace(/^[\s,.!?।;:\-]+/, '')
    }
  }
  return raw
}

/** Effective config (`auto` engine choices collapse to the only implemented engine). */
export function resolveMayaWake(cfg: Partial<MayaWakeConfig> | undefined, remoteAsrOn: boolean): MayaWakeConfig | null {
  if (!cfg || cfg.enabled !== true || !remoteAsrOn) return null
  const phrases = (Array.isArray(cfg.phrases) ? cfg.phrases : MAYA_WAKE_DEFAULTS.phrases).map((p) => String(p).trim()).filter((p) => normalizeWake(wakeKey(p)).length >= MIN_PHRASE_LETTERS)
  if (phrases.length === 0) return null
  return {
    enabled: true,
    engine: 'asr-prefix', // 'kws' has no Hindi model; it falls back to asr-prefix (see docs)
    phrases,
    windowMs: Math.min(WAKE_WINDOW_MAX_MS, Math.max(500, Number(cfg.windowMs) || MAYA_WAKE_DEFAULTS.windowMs)),
    maxPerMinute: Math.min(60, Math.max(1, Number(cfg.maxPerMinute) || MAYA_WAKE_DEFAULTS.maxPerMinute)),
  }
}

/** Per-session rate limit + single-flight for wake windows. */
export class WakeAsrGate {
  private readonly hits = new Map<string, number[]>()
  private readonly busy = new Set<string>()

  /** true = this session may send a window now (and the slot is taken until `done`). */
  take(sessionId: string, maxPerMinute: number, now: number): boolean {
    if (this.busy.has(sessionId)) return false
    const list = (this.hits.get(sessionId) ?? []).filter((t) => now - t < 60_000)
    if (list.length >= maxPerMinute) {
      this.hits.set(sessionId, list)
      return false
    }
    list.push(now)
    this.hits.set(sessionId, list)
    this.busy.add(sessionId)
    return true
  }

  done(sessionId: string): void {
    this.busy.delete(sessionId)
  }

  clear(sessionId: string): void {
    this.busy.delete(sessionId)
    this.hits.delete(sessionId)
  }
}

/* ------------------------------------------------------------------------------------------------
 * Browser side
 * ---------------------------------------------------------------------------------------------- */

/** What /config carries when the feature is on. */
export interface MayaWakeBoot {
  windowMs: number
  /** first phrase, for the "say …" status line */
  label: string
}

export function mayaWakeBootPayload(cfg: MayaWakeConfig | null): MayaWakeBoot | null {
  return cfg ? { windowMs: cfg.windowMs, label: cfg.phrases[0] ?? '' } : null
}

export function parseMayaWakeBoot(raw: unknown): MayaWakeBoot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const ms = Number(r.windowMs)
  if (!Number.isFinite(ms) || ms < 500 || ms > WAKE_WINDOW_MAX_MS) return undefined
  return { windowMs: ms, label: typeof r.label === 'string' ? r.label.slice(0, 40) : '' }
}

/** float32 → PCM16 LE bytes (the wire format of /wake-check). */
export function floatToPcm16(pcm: Float32Array): Uint8Array {
  const out = new Uint8Array(pcm.length * 2)
  const view = new DataView(out.buffer)
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]))
    view.setInt16(i * 2, v < 0 ? v * 32768 : v * 32767, true)
  }
  return out
}

/** POST one window; any failure = no wake (null). */
export function wakeCheckClient(basePath: string, sessionId: string, fetchFn: typeof fetch = (...a) => fetch(...a)): (pcm: Float32Array) => Promise<string | null> {
  return async (pcm) => {
    try {
      const res = await fetchFn(`${globalThis.location?.origin ?? ''}${basePath}/wake-check?sessionId=${encodeURIComponent(sessionId)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/octet-stream' },
        body: floatToPcm16(pcm) as unknown as BodyInit,
        signal: AbortSignal.timeout(6000),
      })
      if (!res.ok) return null
      const j = (await res.json()) as { match?: unknown }
      return typeof j.match === 'string' && j.match ? j.match : null
    } catch {
      return null
    }
  }
}

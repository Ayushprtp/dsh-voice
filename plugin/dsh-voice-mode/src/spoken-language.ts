/**
 * Maya patch P0-4: progress and attention lines in the user's language.
 *
 * `progressSpeech.language` ('auto' | 'hinglish' | 'en', default 'auto') picks the template set for the
 * spoken progress lines AND the on-screen-attention lines:
 *   - 'hinglish' / 'en' = always that set;
 *   - 'auto' = the language of the user's last FINAL transcript in that session (Devanagari or common
 *     Hinglish words → hinglish, otherwise en). Before the first final, hinglish (the shipped default).
 * Explicit user templates (anything that is not one of the shipped defaults) always win.
 * 'auto' never sends Hinglish text to an Edge/Kokoro Chinese voice (it cannot pronounce it): English is used.
 *
 * Browser-safe (no node imports): the settings panel uses `hinglishVoiceWarning` for its warning.
 */
import { KOKORO_SPEAKERS_103, findKokoroVoice } from '@voice-mode/core'

export type SpeechLanguageSetting = 'auto' | 'hinglish' | 'en'
export type SpokenLang = 'hinglish' | 'en'

export const SPEECH_LANGUAGE_DEFAULT: SpeechLanguageSetting = 'auto'

/** Shipped template sets. The hinglish strings are the pre-P0-4 defaults (unchanged). */
export const PROGRESS_TEMPLATES: Readonly<Record<SpokenLang, { start: string; still: string }>> = {
  hinglish: { start: 'Ek second, {tool} kar raha hoon.', still: 'Abhi bhi {tool} chal raha hai, thoda ruko.' },
  en: { start: 'One moment, running {tool}.', still: 'Still working on {tool}.' },
}

export const ATTENTION_TEMPLATES: Readonly<Record<SpokenLang, { approval: string; question: string; anyTool: string }>> = {
  hinglish: {
    approval: 'Screen pe approval chahiye: {tool}.',
    question: 'Screen pe ek sawaal hai, jawab wahin dijiye.',
    anyTool: 'ek kaam',
  },
  en: {
    approval: 'Approval needed on screen: {tool}.',
    question: 'There is a question on screen, please answer it there.',
    anyTool: 'a tool',
  },
}

/** Romanised Hindi words that are not normal English words (kept conservative to avoid false hits). */
const HINGLISH_WORDS = new Set([
  'hai', 'hain', 'haan', 'nahi', 'nahin', 'nai', 'kya', 'kyun', 'kyon', 'kaise', 'kaisa', 'kitna', 'kitne', 'kitni',
  'kahan', 'kab', 'kaun', 'mujhe', 'mera', 'meri', 'mere', 'tum', 'tumhara', 'aap', 'aapka', 'apna', 'humko', 'hamara',
  'karo', 'karna', 'karde', 'kardo', 'kar', 'raha', 'rahi', 'rahe', 'hoon', 'hun', 'tha', 'thi', 'gaya', 'gayi',
  'chahiye', 'batao', 'bata', 'bolo', 'dekho', 'dekh', 'suno', 'abhi', 'jaldi', 'thoda', 'bahut', 'bohot', 'accha',
  'acha', 'achha', 'theek', 'thik', 'bhai', 'yaar', 'matlab', 'kuch', 'sab', 'wala', 'wali', 'aur', 'lekin', 'phir',
  'bhi', 'kal', 'aaj', 'kaam', 'paisa', 'paise', 'chalo', 'chal', 'ruko', 'haanji', 'ji', 'woh', 'kijiye', 'dijiye',
])

/** Language of one final transcript, or null when there is nothing to judge (empty text). */
export function detectSpokenLang(text: string): SpokenLang | null {
  if (typeof text !== 'string' || !text.trim()) return null
  if (/[\u0900-\u097F]/.test(text)) return 'hinglish'
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  if (words.length === 0) return null
  let hits = 0
  for (const w of words) if (HINGLISH_WORDS.has(w)) hits++
  // One hit decides a short utterance ("haan karo"); longer ones need two (avoids "ji" in an English sentence).
  return hits >= 2 || (hits === 1 && words.length <= 4) ? 'hinglish' : 'en'
}

/** Per-session language of the last final transcript (host side; bounded). */
export class SessionLanguageTracker {
  private readonly last = new Map<string, SpokenLang>()
  private readonly max: number

  constructor(max = 64) {
    this.max = max
  }

  /** Feed a FINAL transcript; empty / undecidable text keeps the previous value. */
  observeFinal(sessionId: string, text: string): void {
    const lang = detectSpokenLang(text)
    if (!sessionId || !lang) return
    this.last.delete(sessionId)
    this.last.set(sessionId, lang)
    if (this.last.size > this.max) {
      const oldest = this.last.keys().next().value
      if (oldest !== undefined) this.last.delete(oldest)
    }
  }

  get(sessionId: string): SpokenLang | undefined {
    return this.last.get(sessionId)
  }
}

/** True when the TTS voice is a Chinese Edge or Kokoro voice (empty voice = the engine's Chinese default). */
export function isChineseEdgeOrKokoroVoice(engine: string, voice: string): boolean {
  const v = (voice ?? '').trim()
  if (engine === 'edge') return /^zh-/i.test(v || 'zh-CN-XiaoxiaoNeural')
  if (engine === 'kokoro') {
    const hit = findKokoroVoice(v || 'zf_xiaobei')
    if (!hit) return false
    const id = KOKORO_SPEAKERS_103[hit.sid] ?? hit.name
    return /^z[fm]_/i.test(id)
  }
  return false
}

/** Resolve the template language for one line. */
export function resolveSpokenLang(
  setting: SpeechLanguageSetting | undefined,
  detected: SpokenLang | undefined,
  chineseVoice = false,
): SpokenLang {
  if (setting === 'en' || setting === 'hinglish') return setting
  const lang = detected ?? 'hinglish'
  // 'auto' never routes Hinglish to a voice that cannot pronounce it.
  return lang === 'hinglish' && chineseVoice ? 'en' : lang
}

/** A configured template wins unless it is empty or one of the shipped defaults (= not set by the user). */
export function pickTemplate(configured: string | undefined, shipped: readonly string[], chosen: string): string {
  if (typeof configured === 'string' && configured.trim() && !shipped.includes(configured)) return configured
  return chosen
}

/**
 * Settings warning: Hinglish lines would go to a Chinese Edge/Kokoro voice.
 * `maya` is the optional block of GET /settings (present only when spoken lines are active).
 */
export function hinglishVoiceWarning(
  engine: string,
  voice: string,
  maya: { speechLanguage?: unknown; spokenLinesActive?: unknown } | null | undefined,
): boolean {
  if (!maya || maya.spokenLinesActive !== true) return false
  const lang = maya.speechLanguage
  if (lang !== 'hinglish' && lang !== 'auto') return false
  return isChineseEdgeOrKokoroVoice(engine, voice)
}

/** Optional `maya` block for GET /settings: only when spoken lines are active, so upstream responses are unchanged. */
export function mayaSettingsView(
  progress: { enabled?: boolean | 'auto'; language?: SpeechLanguageSetting } | undefined,
  attention: { enabled?: boolean | 'auto' } | undefined,
  remoteAsrOn: boolean,
): { maya?: { speechLanguage: SpeechLanguageSetting; spokenLinesActive: true } } {
  const on = (e: boolean | 'auto' | undefined): boolean => e === true || ((e ?? 'auto') === 'auto' && remoteAsrOn)
  if (!on(progress?.enabled) && !on(attention?.enabled)) return {}
  return { maya: { speechLanguage: progress?.language ?? SPEECH_LANGUAGE_DEFAULT, spokenLinesActive: true } }
}

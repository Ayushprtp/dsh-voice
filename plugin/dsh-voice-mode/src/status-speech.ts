/**
 * Maya patch P2-9: answer short status questions ("status?", "kya hua", "kitna hua", "how long")
 * from the running turn's progress state, WITHOUT sending them to the agent.
 *
 * Flow: the client asks the host (POST /status-query) before it would steer a final transcript into a
 * running turn. If this module says "handled", the answer is spoken through the TTS queue and the
 * client does not steer or queue the text. Anything else (feature off, no running turn tracked,
 * read-aloud muted, not a status question) → "not handled" → the normal steer path, unchanged.
 *
 * The matcher is strict: the utterance must be short (maxWords) AND every word that is not part of a
 * status phrase must be a filler word ("hai", "bhai", "abhi", "so far", ...). So "fix the status bar"
 * or "update the status page" never match. Approvals and on-screen questions are never touched (rule 2).
 */
import { spokenToolLabel } from './progress-speech.ts'
import type { TurnSnapshot, TurnTracker } from './turn-tracker.ts'
import { talkOrFallback, type TalkFn } from './talker.ts'

export type SpokenLang = 'hinglish' | 'english'

export interface StatusTemplates {
  /** A tool is running now. Placeholders: {tool} {elapsed} {done} {steps}. */
  busy: string
  /** No tool is running (the model is thinking or writing). */
  thinking: string
}

export interface StatusSpeechConfig {
  /** true / false, or 'auto' = on only when remote ASR is configured (rule 1). */
  enabled: boolean | 'auto'
  /** Status phrases (case-insensitive, whole words). Latin, Hinglish and Devanagari. */
  phrases: string[]
  /** Words allowed around a phrase ("status kya hai bhai"). Any other word → not a status question. */
  fillers: string[]
  /** Longer utterances are never status questions. */
  maxWords: number
  /** 'auto' = Hinglish when the question has Devanagari or Hinglish words, else English. */
  language: 'auto' | SpokenLang
  hinglish: StatusTemplates
  english: StatusTemplates
  /** Optional: summarise the last tool results with the talker (off by default). */
  useTalker: boolean
}

export const STATUS_DEFAULTS: StatusSpeechConfig = {
  // Off by default: status questions go to the agent like every other utterance.
  enabled: false,
  phrases: [
    'status', 'progress', 'kya hua', 'kya huwa', 'kitna hua', 'kitna huwa', 'kitna hogaya', 'kitna ho gaya',
    'kahan tak', 'kaha tak', 'kahan pahuncha', 'kya chal raha', 'kya kar rahe', 'kya kar raha',
    'kitni der', 'kitna time', 'kitna samay', 'ho gaya kya', 'hua kya',
    'what are you doing', "what's happening", 'whats happening', 'what is happening', 'how long',
    'how much longer', 'are you done', 'done yet', 'where are you', 'how far', "how's it going", 'hows it going', 'how is it going',
    'क्या हुआ', 'कितना हुआ', 'कहां तक', 'कहाँ तक', 'क्या चल रहा', 'कितनी देर', 'स्टेटस',
  ],
  fillers: [
    'hai', 'he', 'hain', 'h', 'kya', 'bhai', 'yaar', 'abhi', 'ab', 'tak', 'ka', 'ki', 'ke', 'ko', 'batao', 'bata', 'bolo',
    'pahuncha', 'pahunche', 'pahunchi', 'pohcha', 'pohche', 'aur', 'lagega', 'lagegi', 'hua', 'raha', 'rahe', 'ho', 'gaya',
    'the', 'so', 'far', 'is', 'it', 'what', 'whats', 'now', 'right', 'current', 'please', 'ok', 'okay', 'hey', 'and', 'still',
    'with', 'that', 'this', 'will', 'take', 'going', 'on', 'there', 'check', 'any', 'yet', 'maya',
    'है', 'भाई', 'अभी', 'तक', 'का', 'की', 'बताओ', 'पहुंचा', 'पहुँचा', 'रहा', 'हुआ',
  ],
  maxWords: 7,
  language: 'auto',
  hinglish: {
    busy: 'Abhi {tool} chal raha hai. {elapsed} ho gaye, {done} tool ho chuke.',
    thinking: 'Abhi soch raha hoon. {elapsed} ho gaye, {done} tool ho chuke.',
  },
  english: {
    busy: 'Running {tool} now. {elapsed} so far, {done} tools done.',
    thinking: 'Still thinking. {elapsed} so far, {done} tools done.',
  },
  useTalker: false,
}

const HINGLISH_MARKERS = new Set([
  'hai', 'hain', 'kya', 'karo', 'kar', 'kardo', 'hoon', 'hu', 'nahi', 'nahin', 'mein', 'mujhe', 'bhai', 'yaar', 'abhi',
  'kitna', 'kitni', 'kaise', 'kahan', 'kaha', 'batao', 'chahiye', 'hua', 'huwa', 'raha', 'rahe', 'gaya', 'karna', 'dekho',
  'aur', 'bhi', 'tum', 'aap', 'ko', 'se', 'ka', 'ki', 'ke', 'wala', 'wali', 'theek', 'thik', 'haan', 'acha', 'accha',
])

/** Lower-case, punctuation removed (Devanagari kept), single spaces. */
export function normalizeUtterance(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ')
    .replace(/'(?![a-z])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 'hinglish' when the text has Devanagari or common Hinglish words, else 'english'. */
export function detectSpokenLang(text: string): SpokenLang {
  const s = String(text ?? '')
  if (/[\u0900-\u097F]/.test(s)) return 'hinglish'
  const words = normalizeUtterance(s).split(' ').filter(Boolean)
  return words.some((w) => HINGLISH_MARKERS.has(w)) ? 'hinglish' : 'english'
}

export function resolveLang(setting: 'auto' | SpokenLang | undefined, text: string): SpokenLang {
  return setting === 'hinglish' || setting === 'english' ? setting : detectSpokenLang(text)
}

/**
 * True when `text` is a short status question: at most `maxWords` words, contains a status phrase
 * (whole words), and every other word is a filler. Long or instruction-like utterances never match.
 */
export function isStatusQuestion(text: string, cfg: Pick<StatusSpeechConfig, 'phrases' | 'fillers' | 'maxWords'> = STATUS_DEFAULTS): boolean {
  const words = normalizeUtterance(text).split(' ').filter(Boolean)
  if (!words.length || words.length > Math.max(1, cfg.maxWords)) return false
  const used = new Array<boolean>(words.length).fill(false)
  let found = false
  const phrases = cfg.phrases
    .map((p) => normalizeUtterance(p).split(' ').filter(Boolean))
    .filter((p) => p.length)
    .sort((a, b) => b.length - a.length)
  for (const p of phrases) {
    for (let i = 0; i + p.length <= words.length; i++) {
      if (used.slice(i, i + p.length).some(Boolean)) continue
      if (p.every((w, k) => words[i + k] === w)) {
        for (let k = 0; k < p.length; k++) used[i + k] = true
        found = true
      }
    }
  }
  if (!found) return false
  const fillers = new Set(cfg.fillers.map((f) => normalizeUtterance(f)).filter(Boolean))
  return words.every((w, i) => used[i] || fillers.has(w))
}

/** "42 second" / "2 minute 5 second" (Hinglish) or "42 seconds" / "1 minute 5 seconds" (English). */
export function formatElapsed(ms: number, lang: SpokenLang): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  if (lang === 'hinglish') {
    if (m === 0) return `${s} second`
    return s ? `${m} minute ${s} second` : `${m} minute`
  }
  const unit = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`
  if (m === 0) return unit(s, 'second')
  return s ? `${unit(m, 'minute')} ${unit(s, 'second')}` : unit(m, 'minute')
}

export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all))
}

/** The spoken status line built from the turn state (pure). */
export function buildStatusAnswer(
  snap: TurnSnapshot,
  now: number,
  lang: SpokenLang,
  cfg: Pick<StatusSpeechConfig, 'hinglish' | 'english'> = STATUS_DEFAULTS,
  labels: Record<string, string> = {},
): string {
  const t = lang === 'hinglish' ? { ...STATUS_DEFAULTS.hinglish, ...cfg.hinglish } : { ...STATUS_DEFAULTS.english, ...cfg.english }
  const done = snap.tools.filter((r) => r.endedAt !== null).length
  const vars = {
    tool: snap.current ? spokenToolLabel(snap.current.name || 'tool', labels) : '',
    elapsed: formatElapsed(now - snap.startedAt, lang),
    done,
    steps: snap.steps,
  }
  return fillTemplate(snap.current ? t.busy : t.thinking, vars)
}

export function talkerStatusPrompt(lang: SpokenLang): string {
  return lang === 'hinglish'
    ? 'You are a voice assistant giving a progress update. Reply with ONE short spoken sentence in Hinglish (Roman script), max 25 words, no markdown, no lists. Say what has been found so far and what is running now.'
    : 'You are a voice assistant giving a progress update. Reply with ONE short spoken sentence in English, max 25 words, no markdown, no lists. Say what has been found so far and what is running now.'
}

export interface StatusSink {
  enqueue(sessionId: string, text: string): void
}

export class StatusResponder {
  private readonly tracker: TurnTracker
  private readonly config: () => Partial<StatusSpeechConfig> | undefined
  private readonly autoOn: () => boolean
  private readonly labels: () => Record<string, string>
  private readonly sink: StatusSink
  private readonly talk: TalkFn | undefined
  private readonly talkTimeoutMs: () => number
  private readonly now: () => number

  constructor(opts: {
    tracker: TurnTracker
    config: () => Partial<StatusSpeechConfig> | undefined
    autoOn: () => boolean
    labels?: () => Record<string, string>
    sink: StatusSink
    talk?: TalkFn
    talkTimeoutMs?: () => number
    now?: () => number
  }) {
    this.tracker = opts.tracker
    this.config = opts.config
    this.autoOn = opts.autoOn
    this.labels = opts.labels ?? (() => ({}))
    this.sink = opts.sink
    this.talk = opts.talk
    this.talkTimeoutMs = opts.talkTimeoutMs ?? (() => 2500)
    this.now = opts.now ?? Date.now
  }

  cfg(): StatusSpeechConfig {
    return { ...STATUS_DEFAULTS, ...(this.config() ?? {}) }
  }

  /** Effective on/off (resolves 'auto'). The client is told this flag via /config. */
  enabled(): boolean {
    const e = this.cfg().enabled
    return e === true || (e === 'auto' && this.autoOn())
  }

  /**
   * Answer `text` if it is a status question about a running turn of `sessionId`.
   * Returns true when handled (the answer is spoken; the caller must NOT send the text to the agent).
   * The answer is enqueued synchronously, or (talker on) within the talker deadline.
   */
  handle(sessionId: string, text: string, canSpeak: () => boolean): boolean {
    if (!this.enabled() || !sessionId || !canSpeak()) return false
    const c = this.cfg()
    if (!isStatusQuestion(text, c)) return false
    const snap = this.tracker.snapshot(sessionId)
    if (!snap) return false
    const lang = resolveLang(c.language, text)
    const answer = buildStatusAnswer(snap, this.now(), lang, c, this.labels())
    if (!c.useTalker || !this.talk || !snap.lastToolResults.length) {
      this.sink.enqueue(sessionId, answer)
      return true
    }
    const facts = `State: ${answer}\nLatest tool results:\n${snap.lastToolResults.join('\n---\n').slice(0, 3000)}`
    void talkOrFallback(this.talk, talkerStatusPrompt(lang), facts, answer, this.talkTimeoutMs()).then((line) => {
      if (canSpeak()) this.sink.enqueue(sessionId, line)
    })
    return true
  }
}

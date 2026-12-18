/**
 * Maya patch C1/C2/C4/E4: voice router + talker for small talk.
 *
 * Every FINAL voice transcript (client `submitDraftNow`, host route POST /route) passes through:
 *   1. guards: command drafts ('/...'), a pending on-screen approval or question → `task` (the normal
 *      path; the UI keeps the approval on screen). The router never answers, approves or denies anything.
 *   2. rules (no LLM): `control` words in English / Hindi / Hinglish
 *        stop · repeat · slower · faster · louder · quieter · new session · switch session · tell session
 *      and `status` (the existing P2-9 StatusResponder).
 *   3. risky guard: delete / deploy / push / send / pay / rm / drop / transfer ... (en + hi + Hinglish, plus an
 *      optional `classify` callback from the voice policy) → always `task`, never `chat`.
 *   4. the talker LLM with a strict JSON answer {route: chat|task|detail, confidence}; reasoning off,
 *      ≤ routeTimeoutMs. Parse error / timeout / low confidence / LLM unavailable → `task`.
 *   5. `chat` → the talker answers in one short sentence from read-only context (recent turns + redacted
 *      tool results); the agent is NOT woken. Talker failure → a template line.
 * `task` / `detail` = "not handled": the client takes its normal path (prompt when idle, steer when running).
 *
 * Off (`voiceRouter.enabled` false, or 'auto' without remote ASR) = the client never calls the route:
 * upstream behaviour, no network call, no spoken line.
 */
import { redactSecrets } from '@voice-mode/core'
import { detectSpokenLang, normalizeUtterance, type SpokenLang } from './status-speech.ts'
import type { TalkFn } from './talker.ts'
import { percentile } from './latency-stats.ts'

export type VoiceRoute = 'control' | 'status' | 'chat' | 'task' | 'detail'
export type ControlAction =
  | 'stop'
  | 'repeat'
  | 'slower'
  | 'faster'
  | 'louder'
  | 'quieter'
  | 'new-session'
  | 'switch-session'
  | 'tell-session'
/** Actions found by the word lists (session switch/tell are found by patterns). */
export type ControlWordAction = 'stop' | 'repeat' | 'slower' | 'faster' | 'louder' | 'quieter' | 'new-session'

export interface VoiceRouterConfig {
  /** true / false, or 'auto' = on only when remote ASR is configured (rule 2). */
  enabled: boolean | 'auto'
  /** Ask the talker LLM (needs `talker.baseUrl`) when no rule matches. Off = rules only, rest → task. */
  llm: boolean
  /** LLM answers below this confidence → task. */
  minConfidence: number
  /** Routing deadline for the LLM (ms, ≤ 800 recommended). */
  routeTimeoutMs: number
  /** Utterances longer than this never go to the LLM (long = task). */
  llmMaxWords: number
  /** Extra control phrases per action (added to the shipped lists). */
  controlWords: Partial<Record<ControlWordAction, string[]>>
  /** Recent conversation lines given to the chat talker. */
  contextTurns: number
  /** Extra risky words (added to the shipped list). */
  riskyWords: string[]
}

export const VOICE_ROUTER_DEFAULTS: VoiceRouterConfig = {
  // Off by default: every utterance goes to the agent and shows in the chat (no silent side answers).
  enabled: false,
  llm: true,
  minConfidence: 0.7,
  routeTimeoutMs: 800,
  llmMaxWords: 30,
  controlWords: {},
  contextTurns: 6,
  riskyWords: [],
}

export const CONTROL_WORDS: Readonly<Record<ControlWordAction, readonly string[]>> = {
  stop: [
    'stop', 'stop it', 'stop talking', 'ruko', 'ruk jao', 'ruk', 'bas', 'bas karo', 'chup', 'chup karo', 'chup ho jao',
    'shut up', 'be quiet', 'enough', 'thamo', 'रुको', 'रुक जाओ', 'बस', 'बस करो', 'चुप', 'चुप करो',
  ],
  repeat: [
    'repeat', 'repeat that', 'dobara', 'dobara bolo', 'phir se', 'phir se bolo', 'fir se', 'fir se bolo', 'firse bolo',
    'say that again', 'say again', 'come again', 'kya bola', 'kya kaha', 'दोबारा', 'दोबारा बोलो', 'फिर से', 'फिर से बोलो',
  ],
  slower: ['slower', 'slow down', 'speak slowly', 'speak slower', 'dheere', 'dheere dheere', 'aaram se', 'aaram se bolo', 'slowly', 'धीरे', 'धीरे धीरे'],
  faster: ['faster', 'speed up', 'speak faster', 'tez', 'tez bolo', 'jaldi bolo', 'jaldi jaldi', 'तेज़', 'तेज', 'जल्दी बोलो'],
  louder: ['louder', 'speak up', 'volume up', 'zor se', 'zor se bolo', 'awaaz badhao', 'awaz badhao', 'awaaz tez karo', 'ज़ोर से', 'जोर से', 'आवाज़ बढ़ाओ'],
  quieter: ['quieter', 'softer', 'volume down', 'lower the volume', 'dheere bolo', 'awaaz kam karo', 'awaz kam karo', 'halke bolo', 'dheemi awaaz', 'धीरे बोलो', 'आवाज़ कम करो'],
  'new-session': [
    'new session', 'naya session', 'naya session kholo', 'naya session banao', 'naya session shuru karo', 'start new session',
    'start a new session', 'open new session', 'open a new session', 'नया सेशन', 'नया सेशन खोलो',
  ],
}

/** Words allowed around a control phrase ("please stop", "thoda dheere"). Anything else → not a control. */
export const CONTROL_FILLERS: readonly string[] = [
  'please', 'plz', 'maya', 'hey', 'ok', 'okay', 'thoda', 'zara', 'jara', 'aur', 'more', 'a', 'bit', 'little', 'bhai', 'yaar',
  'karo', 'na', 'now', 'abhi', 'just', 'ji', 'the', 'bolo', 'boliye', 'please', 'sir', 'can', 'you', 'could', 'speak', 'talk',
  'थोड़ा', 'ज़रा', 'जी', 'प्लीज़',
]

const EXTRA_HINGLISH = new Set([
  'bolo', 'boliye', 'dobara', 'phir', 'fir', 'firse', 'dheere', 'ruko', 'ruk', 'bas', 'chup', 'zor', 'awaaz', 'awaz', 'tez', 'jaldi',
  'naya', 'thoda', 'zara', 'kaise', 'kaisa', 'kaisi', 'theek', 'shukriya', 'dhanyavaad', 'namaste', 'suno', 'samjha', 'samjhao',
])

/** Language of a reply: status-speech detection plus short Hinglish control words ("dobara bolo"). */
export function replyLang(text: string): SpokenLang {
  if (detectSpokenLang(text) === 'hinglish') return 'hinglish'
  return normalizeUtterance(text).split(' ').some((w) => EXTRA_HINGLISH.has(w)) ? 'hinglish' : 'english'
}

/** Risky word stems (word-start match). Anything matching is never answered by the chat talker. */
export const RISKY_WORDS: readonly string[] = [
  'delete', 'remove', 'rm', 'rmdir', 'drop', 'truncate', 'wipe', 'erase', 'destroy', 'purge', 'deploy', 'release', 'publish',
  'push', 'merge', 'force', 'send', 'email', 'mail', 'post', 'pay', 'payment', 'transfer', 'refund', 'charge', 'purchase', 'buy',
  'invoice', 'kill', 'shutdown', 'restart', 'reboot', 'revoke', 'reset', 'format', 'overwrite', 'rollback', 'migrate', 'approve',
  'grant', 'sudo', 'chmod', 'install', 'uninstall', 'commit', 'execute', 'run',
  // Hinglish
  'hata', 'hatao', 'mita', 'mitao', 'bhej', 'bhejo', 'bhejna', 'bhejdo', 'paise', 'paisa', 'bhugtan', 'uda', 'udao', 'khatam',
  'chala', 'chalao',
  // Devanagari
  'हटा', 'मिटा', 'भेज', 'डिलीट', 'भुगतान', 'पैसे', 'ट्रांसफर', 'डिप्लॉय', 'पुश', 'उड़ा', 'खत्म', 'चला',
]

/** Local risky guard (word-start match on the normalised text). */
export function isRiskyText(text: string, extra: readonly string[] = []): boolean {
  const words = normalizeUtterance(text).split(' ').filter(Boolean)
  const stems = [...RISKY_WORDS, ...extra].map((w) => normalizeUtterance(w)).filter(Boolean)
  return words.some((w) =>
    stems.some((s) => w === s || (w.startsWith(s) && (s.length >= 5 || /^(?:s|es|ed|d|ing|ning|ping|ment|o|ao|do|na)$/.test(w.slice(s.length))))),
  )
}

export interface ControlMatch {
  action: ControlAction
  /** Session name for switch/tell. */
  target?: string
  /** Message for tell-session. */
  message?: string
}

const TELL_PATTERNS: RegExp[] = [
  // "<name> session ko bolo (ki) <msg>"
  /^(?:(?:please|maya|hey|ok)\s+)*(.{1,48}?)\s+(?:session|सेशन)\s+(?:ko|se|को|से)\s+(?:bolo|bol do|bata do|batao|kaho|keh do|kah do|message karo|बोलो|बोल दो|बताओ|बता दो|कहो|कह दो)\s*(?:ki|ke|कि|that|:|,)?\s+(.+)$/iu,
  // "tell (the) <name> session (to|that) <msg>"
  /^(?:(?:please|maya|hey|ok)\s+)*(?:tell|ask|message)\s+(?:the\s+)?(.{1,48}?)\s+session\s+(?:to\s+|that\s+|:\s*)?(.+)$/iu,
]

const SWITCH_PATTERNS: RegExp[] = [
  /^(?:(?:please|maya|hey|ok)\s+)*(?:switch|go|move|jump)\s+(?:back\s+)?to\s+(?:the\s+)?(.{1,48}?)\s+session$/iu,
  /^(?:(?:please|maya|hey|ok)\s+)*open\s+(?:the\s+)?(.{1,48}?)\s+session$/iu,
  /^(?:(?:please|maya|hey|ok)\s+)*(.{1,48}?)\s+(?:session|सेशन)\s+(?:pe|par|mein|me|पे|पर|में)\s+(?:jao|chalo|le chalo|switch karo|जाओ|चलो)$/iu,
  /^(?:(?:please|maya|hey|ok)\s+)*(.{1,48}?)\s+(?:session|सेशन)\s+(?:kholo|खोलो)$/iu,
]

/** Light cleanup that keeps case (the message is delivered as said). */
function lightClean(text: string): string {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’.,!?।]+|[\s"'“”‘’.,!?।]+$/g, '')
    .trim()
}

/**
 * Rules-only control match. Word lists need the whole utterance to be one control phrase plus fillers
 * ("thoda dheere bolo" yes, "stop the server" no); two different actions in one utterance → no match.
 */
export function matchControl(text: string, extra: Partial<Record<ControlWordAction, string[]>> = {}, maxWords = 6): ControlMatch | null {
  const clean = lightClean(text)
  const words = normalizeUtterance(clean).split(' ').filter(Boolean)
  if (!words.length) return null
  // new session first ("open a new session" is not "open <name> session")
  const lists = Object.keys(CONTROL_WORDS) as ControlWordAction[]
  if (words.length <= maxWords) {
    const used = new Array<boolean>(words.length).fill(false)
    const found = new Set<ControlWordAction>()
    const phrases: { action: ControlWordAction; words: string[] }[] = []
    for (const a of lists) {
      for (const p of [...CONTROL_WORDS[a], ...(extra[a] ?? [])]) {
        const w = normalizeUtterance(p).split(' ').filter(Boolean)
        if (w.length) phrases.push({ action: a, words: w })
      }
    }
    phrases.sort((x, y) => y.words.length - x.words.length)
    for (const p of phrases) {
      for (let i = 0; i + p.words.length <= words.length; i++) {
        if (used.slice(i, i + p.words.length).some(Boolean)) continue
        if (p.words.every((w, k) => words[i + k] === w)) {
          for (let k = 0; k < p.words.length; k++) used[i + k] = true
          found.add(p.action)
        }
      }
    }
    const fillers = new Set(CONTROL_FILLERS.map((f) => normalizeUtterance(f)))
    if (found.size === 1 && words.every((w, i) => used[i] || fillers.has(w))) return { action: [...found][0] }
  }
  for (const re of TELL_PATTERNS) {
    const m = re.exec(clean)
    if (m) {
      const target = lightClean(m[1])
      const message = lightClean(m[2])
      if (target && message && !/^(new|naya|नया)$/i.test(target)) return { action: 'tell-session', target, message }
    }
  }
  for (const re of SWITCH_PATTERNS) {
    const m = re.exec(clean)
    if (m) {
      const target = lightClean(m[1])
      if (target && !/^(?:a\s+)?(new|naya|नया)$/i.test(target)) return { action: 'switch-session', target }
    }
  }
  return null
}

export interface RouteDecision {
  route: 'chat' | 'task' | 'detail'
  confidence: number
}

/** Strict parse of the router LLM answer. Anything else → null (caller routes to task). */
export function parseRouteJson(raw: string | null | undefined): RouteDecision | null {
  if (!raw) return null
  let s = String(raw).trim()
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(s)
  if (fence) s = fence[1]
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  let j: unknown
  try {
    j = JSON.parse(s.slice(start, end + 1))
  } catch {
    return null
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null
  const o = j as Record<string, unknown>
  const keys = Object.keys(o)
  if (keys.some((k) => k !== 'route' && k !== 'confidence')) return null
  if (o.route !== 'chat' && o.route !== 'task' && o.route !== 'detail') return null
  const c = typeof o.confidence === 'number' ? o.confidence : Number.NaN
  if (!Number.isFinite(c) || c < 0 || c > 1) return null
  return { route: o.route, confidence: c }
}

export const ROUTER_SYSTEM_PROMPT = [
  'You route ONE spoken utterance for a voice assistant that sits in front of a work agent (code, files, campaigns, data).',
  'Reply with JSON only, exactly: {"route":"chat"|"task"|"detail","confidence":<0..1>}',
  'chat = greeting, thanks, small talk, how are you, a simple question about what was ALREADY said in this conversation, or a general-knowledge one-liner that needs no files, tools, data or actions.',
  'task = any request to do, check, find, open, run, change, create, fix, send, look up or analyse something; anything about files, code, data, campaigns, reports, accounts, sessions, the computer or the internet; anything that needs current or private data; any yes/no that could be an answer to the agent.',
  'detail = asks the agent to explain or expand its own work or answer in more depth.',
  'If unsure, choose task. The utterance may be English, Hindi or Hinglish.',
].join('\n')

export function chatSystemPrompt(lang: SpokenLang): string {
  const l = lang === 'hinglish' ? 'Hinglish (Roman script)' : 'English'
  return [
    `You are Maya, a friendly voice assistant for a small team. Reply with ONE short spoken sentence in ${l}, max 25 words, no markdown, no lists.`,
    'Use only the conversation below. Never claim you did, checked, sent or changed anything. Never answer, approve or deny anything shown on screen.',
    'If the question needs work, files, data or tools, say briefly that the agent can do it if they ask for it.',
  ].join(' ')
}

export const CHAT_FALLBACK: Readonly<Record<SpokenLang, string>> = {
  hinglish: 'Maaf kijiye, abhi jawab nahi mila. Kaam ho to dobara boliye.',
  english: "Sorry, I couldn't answer that just now. Say it again as a task if you need the agent.",
}

/** Spoken confirmations of control actions (language of the utterance). */
export const CONTROL_LINES: Readonly<Record<SpokenLang, Record<string, string>>> = {
  hinglish: {
    slower: 'Theek hai, thoda dheere bolti hoon.',
    faster: 'Theek hai, thoda tez bolti hoon.',
    rateUnsupported: 'Maaf kijiye, is awaaz ki speed badal nahi sakti.',
    rateLimit: 'Speed pehle se hi aakhri had par hai.',
    nothingToRepeat: 'Abhi dohraane ke liye kuch nahi hai.',
  },
  english: {
    slower: 'Okay, I will speak a little slower.',
    faster: 'Okay, I will speak a little faster.',
    rateUnsupported: "Sorry, this voice can't change its speed.",
    rateLimit: 'The speed is already at its limit.',
    nothingToRepeat: 'There is nothing to repeat yet.',
  },
}

/** Local copy of the A5 audit contract (structural typing; see the brief). */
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

export interface RouterSink {
  enqueue(sessionId: string, text: string): void
}

/** Result of one routing call (the host route returns it to the client). */
export interface RouteResult {
  /** true = answered or acted on here / by the client action; the text must NOT be sent to the agent. */
  handled: boolean
  route: VoiceRoute
  action?: ControlAction
  target?: string
  message?: string
  /** For tell-session: the message looked risky → the client must confirm on screen. */
  confirm?: boolean
  reason?: string
}

export interface RouteRequest {
  sessionId: string
  text: string
  /** Read-aloud allowed for this session now (status answers; respects "stop reading" of the running turn). */
  canSpeak: () => boolean
  /** A reply the user just asked for (chat / control lines). Default: canSpeak. */
  canReply?: () => boolean
}

export type RateResult = 'ok' | 'unsupported' | 'limit'

export interface VoiceRouterStats {
  total: number
  byRoute: Record<VoiceRoute, number>
  /** Utterances answered without waking the agent (control + status + chat). */
  answeredLocally: number
  answeredLocallyPct: number
  llmCalls: number
  llmFallbacks: { timeoutOrError: number; parse: number; lowConfidence: number; unavailable: number }
  riskyForcedTask: number
  pendingForcedTask: number
  chatFallbacks: number
  routerLatencyMs: { p50: number | null; p95: number | null; n: number }
  talkerLatencyMs: { p50: number | null; p95: number | null; n: number }
}

const WINDOW = 200

interface Line {
  role: 'user' | 'assistant'
  text: string
}

export interface VoiceRouterOptions {
  config: () => Partial<VoiceRouterConfig> | undefined
  autoOn: () => boolean
  /** The talker; the router only uses it with `requireBaseUrl` (no dsh llm fallback: rule 4). */
  talk?: TalkFn
  /** Effective talker timeout (chat answer deadline, ≤ 2500 ms). */
  talkTimeoutMs?: () => number
  /** true when `talker.baseUrl` is set (router LLM / chat possible). */
  llmAvailable?: () => boolean
  /** P2-9 status answer; returns true when it answered. */
  status?: (sessionId: string, text: string, canSpeak: () => boolean) => boolean
  sink: RouterSink
  /** Adjust the TTS rate (slower/faster) within bounds. */
  adjustRate?: (direction: 1 | -1) => RateResult
  /** Optional voice-policy classifier (A2); risky → task. */
  classify?: (text: string) => { risky: boolean }
  /** True while an on-screen approval or question waits for this session (in addition to the router's own tracking). */
  pending?: (sessionId: string) => boolean
  /** Redacted recent tool results for chat context. */
  toolResults?: (sessionId: string) => string[]
  audit?: VoiceAuditSink
  now?: () => number
}

export class VoiceRouter {
  private readonly o: VoiceRouterOptions
  private readonly now: () => number
  private readonly approvals = new Map<string, Set<string>>()
  private readonly lines = new Map<string, Line[]>()
  private readonly lastSpoken = new Map<string, string>()
  private readonly inflight = new Map<string, Set<AbortController>>()
  private readonly gen = new Map<string, number>()
  private readonly routerLat: number[] = []
  private readonly talkerLat: number[] = []
  private stats = VoiceRouter.emptyStats()

  constructor(opts: VoiceRouterOptions) {
    this.o = opts
    this.now = opts.now ?? Date.now
  }

  static emptyStats(): VoiceRouterStats {
    return {
      total: 0,
      byRoute: { control: 0, status: 0, chat: 0, task: 0, detail: 0 },
      answeredLocally: 0,
      answeredLocallyPct: 0,
      llmCalls: 0,
      llmFallbacks: { timeoutOrError: 0, parse: 0, lowConfidence: 0, unavailable: 0 },
      riskyForcedTask: 0,
      pendingForcedTask: 0,
      chatFallbacks: 0,
      routerLatencyMs: { p50: null, p95: null, n: 0 },
      talkerLatencyMs: { p50: null, p95: null, n: 0 },
    }
  }

  cfg(): VoiceRouterConfig {
    return { ...VOICE_ROUTER_DEFAULTS, ...(this.o.config() ?? {}) }
  }

  /** Effective on/off (resolves 'auto'). The client is told this flag via /config. */
  enabled(): boolean {
    const e = this.cfg().enabled
    return e === true || (e === 'auto' && this.o.autoOn())
  }

  // ---- observation hooks (read-only) ----

  /** Durable session events: track pending approvals (asked → decided). Never answers them. */
  onSessionEvent(sessionId: string, event: { type: string; data?: unknown }): void {
    const id = (event.data as { id?: unknown } | undefined)?.id
    if (typeof id !== 'string' || !id) return
    if (event.type === 'approval/asked') {
      let s = this.approvals.get(sessionId)
      if (!s) this.approvals.set(sessionId, (s = new Set()))
      s.add(id)
    } else if (event.type === 'approval/decided') {
      this.approvals.get(sessionId)?.delete(id)
    }
  }

  isPending(sessionId: string): boolean {
    return (this.approvals.get(sessionId)?.size ?? 0) > 0 || this.o.pending?.(sessionId) === true
  }

  /** Every line that goes to the TTS queue (answer sentences, progress, status, chat). */
  noteSpoken(sessionId: string, text: string): void {
    const t = String(text ?? '').trim()
    if (!t) return
    this.lastSpoken.set(sessionId, t)
    this.push(sessionId, 'assistant', t)
  }

  private push(sessionId: string, role: Line['role'], text: string): void {
    let l = this.lines.get(sessionId)
    if (!l) this.lines.set(sessionId, (l = []))
    const last = l[l.length - 1]
    if (last && last.role === role && role === 'assistant' && last.text.length < 600) last.text = `${last.text} ${text}`
    else l.push({ role, text: text.slice(0, 600) })
    if (l.length > 24) l.splice(0, l.length - 24)
  }

  onTurnEnd(sessionId: string): void {
    this.approvals.delete(sessionId)
  }

  /** Barge-in / stop: abort talker calls of this session; late answers are dropped. */
  cancel(sessionId: string): void {
    this.gen.set(sessionId, (this.gen.get(sessionId) ?? 0) + 1)
    const set = this.inflight.get(sessionId)
    if (set) {
      for (const ac of set) ac.abort()
      set.clear()
    }
  }

  /** Session left voice mode: forget everything about it. */
  forget(sessionId: string): void {
    this.cancel(sessionId)
    this.approvals.delete(sessionId)
    this.lines.delete(sessionId)
    this.lastSpoken.delete(sessionId)
    this.inflight.delete(sessionId)
    this.gen.delete(sessionId)
  }

  dispose(): void {
    for (const sid of [...this.inflight.keys()]) this.cancel(sid)
    this.approvals.clear()
    this.lines.clear()
    this.lastSpoken.clear()
    this.inflight.clear()
  }

  snapshot(): VoiceRouterStats {
    const s = this.stats
    const r = (v: number | null): number | null => (v === null ? null : Math.round(v))
    const lat = (a: number[]) => ({ p50: r(percentile(a, 50)), p95: r(percentile(a, 95)), n: a.length })
    return {
      ...s,
      byRoute: { ...s.byRoute },
      llmFallbacks: { ...s.llmFallbacks },
      answeredLocallyPct: s.total ? Math.round((s.answeredLocally / s.total) * 1000) / 10 : 0,
      routerLatencyMs: lat(this.routerLat),
      talkerLatencyMs: lat(this.talkerLat),
    }
  }

  resetStats(): void {
    this.stats = VoiceRouter.emptyStats()
    this.routerLat.length = 0
    this.talkerLat.length = 0
  }

  private warmedAt = Number.NEGATIVE_INFINITY

  /**
   * Prime the router prompt on the talker server (one 1-token call, at most once a minute) so the first
   * utterance does not pay the cold prefill (measured: cold calls miss the 800 ms deadline → task).
   * Only when the router is on, `llm` is on and `talker.baseUrl` is set. Never throws, not counted in stats.
   */
  warm(): void {
    const c = this.cfg()
    if (!this.enabled() || !c.llm || !this.o.talk || !(this.o.llmAvailable?.() ?? false)) return
    const t = this.now()
    if (t - this.warmedAt < 60000) return
    this.warmedAt = t
    void this.o.talk(ROUTER_SYSTEM_PROMPT, 'Utterance: "hello"', { maxTokens: 1, timeoutMs: 2500, raw: true, requireBaseUrl: true, temperature: 0 }).catch(() => null)
  }

  // ---- routing ----

  private track(sessionId: string): AbortController {
    const ac = new AbortController()
    let set = this.inflight.get(sessionId)
    if (!set) this.inflight.set(sessionId, (set = new Set()))
    set.add(ac)
    return ac
  }

  private untrack(sessionId: string, ac: AbortController): void {
    this.inflight.get(sessionId)?.delete(ac)
  }

  private finish(req: RouteRequest, r: RouteResult, sent: string | null, action: VoiceAuditEntry['action']): RouteResult {
    this.stats.total += 1
    this.stats.byRoute[r.route] += 1
    if (r.handled && (r.route === 'control' || r.route === 'status' || r.route === 'chat')) this.stats.answeredLocally += 1
    try {
      this.o.audit?.record({
        t: this.now(),
        sessionId: req.sessionId,
        heard: redactSecrets(req.text),
        sent: sent === null ? null : redactSecrets(sent),
        action,
        route: r.action ? `${r.route}:${r.action}` : r.route,
        reason: r.reason,
      })
    } catch {
      // the audit sink never breaks routing
    }
    return r
  }

  private task(req: RouteRequest, reason: string, route: 'task' | 'detail' = 'task'): RouteResult {
    // Not handled: the client sends the text through its normal path (later policy may still hold it).
    return this.finish(req, { handled: false, route, reason }, req.text, 'sent')
  }

  /**
   * Route one final transcript. Resolves after the routing decision (≤ routeTimeoutMs for the LLM);
   * a chat answer is spoken asynchronously after that. Never throws.
   */
  async route(req: RouteRequest): Promise<RouteResult> {
    const text = String(req.text ?? '').trim()
    const c = this.cfg()
    if (!this.enabled() || !req.sessionId || !text) return { handled: false, route: 'task', reason: 'off' }
    if (text.startsWith('/')) return this.task(req, 'command')
    // Rule 1: a pending on-screen approval/question is never answered by voice → normal (on-screen) path.
    if (this.isPending(req.sessionId)) {
      this.stats.pendingForcedTask += 1
      return this.task(req, 'pending-on-screen')
    }
    this.push(req.sessionId, 'user', text)
    const lang = replyLang(text)
    const ctl = matchControl(text, c.controlWords)
    if (ctl) return this.control(req, ctl, lang)
    if (this.o.status?.(req.sessionId, text, req.canSpeak)) {
      return this.finish(req, { handled: true, route: 'status' }, null, 'status-answered')
    }
    const risky = isRiskyText(text, c.riskyWords) || this.safeClassify(text)
    if (risky) {
      this.stats.riskyForcedTask += 1
      return this.task(req, 'risky')
    }
    if (!c.llm || !this.o.talk || !(this.o.llmAvailable?.() ?? false)) {
      this.stats.llmFallbacks.unavailable += 1
      return this.task(req, 'no-llm')
    }
    if (normalizeUtterance(text).split(' ').length > Math.max(1, c.llmMaxWords)) return this.task(req, 'long')
    const decision = await this.askRouter(req.sessionId, text, c)
    if (!decision.ok) return this.task(req, decision.reason)
    const d = decision.value
    if (d.confidence < c.minConfidence) {
      this.stats.llmFallbacks.lowConfidence += 1
      return this.task(req, 'low-confidence')
    }
    if (d.route !== 'chat') return this.task(req, 'llm', d.route)
    // Re-check after the await: an approval may have arrived meanwhile.
    if (this.isPending(req.sessionId)) {
      this.stats.pendingForcedTask += 1
      return this.task(req, 'pending-on-screen')
    }
    this.answerChat(req, text, lang)
    return this.finish(req, { handled: true, route: 'chat' }, null, 'chat-answered')
  }

  private safeClassify(text: string): boolean {
    try {
      return this.o.classify?.(text)?.risky === true
    } catch {
      return true // a failing classifier is treated as risky (safe side)
    }
  }

  private async askRouter(
    sessionId: string,
    text: string,
    c: VoiceRouterConfig,
  ): Promise<{ ok: true; value: RouteDecision } | { ok: false; reason: string }> {
    const ac = this.track(sessionId)
    const t0 = this.now()
    this.stats.llmCalls += 1
    const deadline = Math.max(100, Math.min(c.routeTimeoutMs, 2500))
    const last = [...(this.lines.get(sessionId) ?? [])].reverse().find((l) => l.role === 'assistant')?.text ?? ''
    const user = `${last ? `Last assistant line: "${last.slice(-300)}"\n` : ''}Utterance: "${text}"`
    try {
      const raw = await new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => {
          ac.abort()
          resolve(null)
        }, deadline)
        ;(timer as { unref?: () => void }).unref?.()
        this.o.talk!(ROUTER_SYSTEM_PROMPT, user, {
          signal: ac.signal,
          maxTokens: 24,
          timeoutMs: deadline,
          json: true,
          raw: true,
          requireBaseUrl: true,
          temperature: 0,
        }).then(
          (r) => {
            clearTimeout(timer)
            resolve(r)
          },
          () => {
            clearTimeout(timer)
            resolve(null)
          },
        )
      })
      this.pushLat(this.routerLat, this.now() - t0)
      if (raw === null) {
        this.stats.llmFallbacks.timeoutOrError += 1
        return { ok: false, reason: ac.signal.aborted ? 'llm-timeout' : 'llm-error' }
      }
      const parsed = parseRouteJson(raw)
      if (!parsed) {
        this.stats.llmFallbacks.parse += 1
        return { ok: false, reason: 'llm-parse' }
      }
      return { ok: true, value: parsed }
    } finally {
      this.untrack(sessionId, ac)
    }
  }

  private pushLat(arr: number[], ms: number): void {
    arr.push(ms)
    if (arr.length > WINDOW) arr.splice(0, arr.length - WINDOW)
  }

  /** Context for the chat talker: recent lines + redacted recent tool results. */
  chatContext(sessionId: string, text: string): string {
    const c = this.cfg()
    const lines = (this.lines.get(sessionId) ?? []).slice(0, -1).slice(-Math.max(0, c.contextTurns))
    const convo = lines.map((l) => `${l.role === 'user' ? 'User' : 'Assistant'}: ${l.text}`).join('\n')
    const tools = (this.o.toolResults?.(sessionId) ?? []).map((t) => redactSecrets(t).slice(0, 600)).join('\n---\n').slice(0, 1500)
    return `${convo ? `Conversation so far:\n${convo}\n` : ''}${tools ? `Recent tool results (read-only):\n${tools}\n` : ''}User now says: ${text}`
  }

  private answerChat(req: RouteRequest, text: string, lang: SpokenLang): void {
    const sid = req.sessionId
    const myGen = this.gen.get(sid) ?? 0
    const ac = this.track(sid)
    const t0 = this.now()
    const deadline = Math.max(100, Math.min(this.o.talkTimeoutMs?.() ?? 2500, 2500))
    const speak = (line: string): void => {
      if ((this.gen.get(sid) ?? 0) !== myGen || ac.signal.aborted || !(req.canReply ?? req.canSpeak)()) return
      this.o.sink.enqueue(sid, line)
    }
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      ac.abort()
      this.untrack(sid, ac)
      this.stats.chatFallbacks += 1
      if ((this.gen.get(sid) ?? 0) === myGen && (req.canReply ?? req.canSpeak)()) this.o.sink.enqueue(sid, CHAT_FALLBACK[lang])
    }, deadline + 50)
    ;(timer as { unref?: () => void }).unref?.()
    void this.o.talk!(chatSystemPrompt(lang), this.chatContext(sid, text), {
      signal: ac.signal,
      maxTokens: 60,
      timeoutMs: deadline,
      requireBaseUrl: true,
    })
      .catch(() => null)
      .then((line) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        this.untrack(sid, ac)
        if ((this.gen.get(sid) ?? 0) !== myGen || ac.signal.aborted) return // barge-in: drop silently
        this.pushLat(this.talkerLat, this.now() - t0)
        if (!line) {
          this.stats.chatFallbacks += 1
          speak(CHAT_FALLBACK[lang])
          return
        }
        speak(line)
      })
  }

  private control(req: RouteRequest, m: ControlMatch, lang: SpokenLang): RouteResult {
    const sid = req.sessionId
    const lines = CONTROL_LINES[lang]
    const canReply = req.canReply ?? req.canSpeak
    const say = (t: string): void => {
      if (canReply()) this.o.sink.enqueue(sid, t)
    }
    const done = (extra: Partial<RouteResult> = {}): RouteResult =>
      this.finish(req, { handled: true, route: 'control', action: m.action, ...extra }, null, 'control')
    switch (m.action) {
      case 'stop':
        this.cancel(sid) // the client stops the audio (stopReading)
        return done()
      case 'repeat': {
        const last = this.lastSpoken.get(sid)
        if (last) {
          if (canReply()) this.o.sink.enqueue(sid, last)
        } else say(lines.nothingToRepeat)
        return done()
      }
      case 'slower':
      case 'faster': {
        const r = this.o.adjustRate?.(m.action === 'slower' ? -1 : 1) ?? 'unsupported'
        say(r === 'ok' ? lines[m.action] : r === 'limit' ? lines.rateLimit : lines.rateUnsupported)
        return done({ reason: r })
      }
      case 'louder':
      case 'quieter':
        return done() // client gain
      case 'new-session':
        return done()
      case 'switch-session':
        return done({ target: m.target })
      case 'tell-session': {
        const msg = m.message ?? ''
        const risky = isRiskyText(msg, this.cfg().riskyWords) || this.safeClassify(msg)
        return done({ target: m.target, message: msg, confirm: risky || undefined, reason: risky ? 'risky' : undefined })
      }
    }
  }
}

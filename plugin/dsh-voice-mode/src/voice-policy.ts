/**
 * Maya patch A2 + A3: voice permission policy and read-back (host side, pure functions).
 *
 * A voice prompt is checked on the host right before the browser would auto-send it. The host only
 * DECIDES; it never sends, approves or answers anything. When the decision is "hold", the browser shows
 * an on-screen card (Send / Edit / Cancel) and only a mouse or keyboard click on that card can send the
 * text. Speech never decides (spec rule 1).
 *
 * A2 classification (`classifyVoicePrompt`): whole-word / stem matching of risky verbs in English, Hindi
 * (Devanagari) and romanised Hinglish. When unsure, the prompt is risky.
 *   pattern syntax: `word` = whole word, `stem*` = word prefix, `two words` = phrase (each word may end in *).
 *   `safeTools` = phrases removed BEFORE matching (e.g. "drop-down", "push notification"), so a known-safe
 *   compound does not count as its risky word. (Named safeTools for spec compatibility: tool or command
 *   names that are safe to say, such as "git status".)
 * A3 read-back: prompts over `readBack.minWords` words, or risky prompts, get one spoken line
 *   ("Aap keh rahe ho: …" / "You said: …") and the same on-screen card.
 *
 * Effective switches (spec rule 2: all Maya fields empty = upstream):
 *   voicePolicy.mode 'auto' = 'strict' when remote ASR is effectively on, otherwise off.
 *   readBack.enabled 'auto' = on when remote ASR is effectively on.
 *
 * Browser-safe module (no node imports).
 */
import type { SpokenLang } from './spoken-language.ts'

export type VoicePolicyMode = 'strict' | 'standard' | 'auto' | 'off'

export interface VoicePolicyConfig {
  /** strict = hold risky prompts for an on-screen confirm; standard = never hold (audit only); auto = strict with remote ASR, else off. */
  mode: VoicePolicyMode
  /** Extra risky patterns (added to the built-in list). */
  riskyPatterns: string[]
  /** Safe phrases / tool or command names removed before matching (added to the built-in list). */
  safeTools: string[]
}

export interface ReadBackConfig {
  enabled: boolean | 'auto'
  /** Prompts with MORE than this many words are read back. */
  minWords: number
  /** At most this many words of the prompt are spoken. */
  maxSpokenWords: number
}

export interface VoiceClassification {
  risky: boolean
  matched: string[]
  reason?: string
}

export const VOICE_POLICY_DEFAULTS: VoicePolicyConfig = {
  mode: 'auto',
  riskyPatterns: [],
  safeTools: [],
}

export const READ_BACK_DEFAULTS: ReadBackConfig = {
  // Off by default: long safe prompts send hands-free; risky ones are still held by the voice policy.
  enabled: false,
  minWords: 25,
  maxSpokenWords: 12,
}

/**
 * Built-in risky patterns. Kept as stems where English inflections are regular; exact words where a stem
 * would catch common safe words (`pay` must not match "payload", `rm` must not match "rmse").
 */
export const BUILTIN_RISKY_PATTERNS: readonly string[] = [
  // English: destroy / remove
  'delet*', 'remov*', 'rm', 'rmdir', 'unlink', 'wipe*', 'eras*', 'destroy*', 'purg*', 'truncat*', 'drop', 'drops',
  'dropped', 'dropping', 'overwrit*', 'uninstall*', 'kill', 'kills', 'killed', 'pkill', 'shutdown', 'reboot*',
  // English: ship / change shared state
  'deploy*', 'push', 'pushes', 'pushed', 'pushing', 'merg*', 'publish*', 'releas*', 'rollback*', 'roll back',
  'revert*', 'reset*', 'force*', 'revok*', 'rebase*', 'approv*', 'sudo', 'chmod', 'chown',
  // English: send / pay / share
  'send', 'sends', 'sending', 'sent', 'email*', 'e-mail*', 'mail', 'mails', 'post', 'posted', 'posting', 'share',
  'shared', 'sharing', 'upload*', 'transfer*', 'pay', 'pays', 'paid', 'paying', 'payment*', 'payout*', 'refund*',
  'invoice*', 'wire', 'withdraw*', 'charge', 'charged', 'charging', 'cancel subscription', 'unsubscribe*',
  // Hinglish (romanised)
  'hata*', 'mita*', 'mitta*', 'bhej*', 'bhugtan*', 'uda do', 'udao', 'udaa do', 'nikal do', 'khatam kar*',
  'live kar*', 'live karo', 'paise bhej*', 'paisa bhej*', 'saaf kar do',
  // Hindi (Devanagari)
  'मिटा*', 'मिटाओ', 'हटा*', 'भेज*', 'भुगतान*', 'डिलीट*', 'डिलिट*', 'डिप्लॉय*', 'डिप्लोय*', 'पुश*', 'ट्रांसफर*',
  'मर्ज*', 'रीसेट*', 'रिसेट*', 'पब्लिश*', 'ईमेल*', 'रिफंड*', 'पेमेंट*', 'उड़ा दो', 'उड़ाओ', 'निकाल दो',
  'खत्म कर*', 'साफ़ कर दो', 'साफ कर दो',
]

/** Built-in safe compounds: removed before matching so they do not count as their risky word. */
export const BUILTIN_SAFE_PHRASES: readonly string[] = [
  'drop-down', 'drop down menu', 'drop-down menu', 'dropdown', 'drop down list', 'drop-down list',
  'push notification', 'push notifications', 'push-to-talk', 'push to talk',
  'post request', 'post requests', 'post method', 'http post', 'blog post draft',
  'git status', 'git diff', 'git log', 'release notes padho', 'read the release notes',
]

/** Words of a text, lower-cased; Devanagari vowel signs (\p{M}) stay inside their word. Hyphens join words. */
export function voiceWords(text: string): string[] {
  if (typeof text !== 'string') return []
  return text.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}_]+(?:[-'][\p{L}\p{M}\p{N}_]+)*/gu) ?? []
}

interface CompiledPattern {
  source: string
  parts: { stem: string; prefix: boolean }[]
}

function compile(pattern: string): CompiledPattern | null {
  const words = String(pattern ?? '').toLowerCase().normalize('NFC').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return null
  const parts = words.map((w) => (w.endsWith('*') && w.length > 1 ? { stem: w.slice(0, -1), prefix: true } : { stem: w, prefix: false }))
  return { source: pattern.trim(), parts }
}

/** Token of a compound ("rm-rf", "force-push") checked whole and by its hyphen parts. */
function tokenMatches(token: string, part: { stem: string; prefix: boolean }): boolean {
  const pieces = token.includes('-') ? [token, ...token.split('-')] : [token]
  return pieces.some((p) => (part.prefix ? p.startsWith(part.stem) : p === part.stem))
}

function removePhrases(tokens: string[], phrases: readonly string[]): string[] {
  const out = tokens.slice()
  for (const phrase of phrases) {
    const p = voiceWords(phrase)
    if (p.length === 0) continue
    for (let i = 0; i + p.length <= out.length; i++) {
      let ok = true
      for (let k = 0; k < p.length; k++) if (out[i + k] !== p[k]) { ok = false; break }
      if (ok) out.splice(i, p.length, '')
    }
  }
  return out.filter(Boolean)
}

/** A2: is this voice prompt risky? Pure; the host passes its config. */
export function classifyVoicePrompt(text: string, cfg: Partial<VoicePolicyConfig> | undefined): VoiceClassification {
  const safe = [...BUILTIN_SAFE_PHRASES, ...(Array.isArray(cfg?.safeTools) ? cfg!.safeTools : [])]
  const tokens = removePhrases(voiceWords(text), safe)
  if (tokens.length === 0) return { risky: false, matched: [] }
  const patterns = [...BUILTIN_RISKY_PATTERNS, ...(Array.isArray(cfg?.riskyPatterns) ? cfg!.riskyPatterns : [])]
  const matched: string[] = []
  for (const raw of patterns) {
    const c = compile(raw)
    if (!c || matched.includes(c.source)) continue
    for (let i = 0; i + c.parts.length <= tokens.length; i++) {
      let ok = true
      for (let k = 0; k < c.parts.length; k++) if (!tokenMatches(tokens[i + k]!, c.parts[k]!)) { ok = false; break }
      if (ok) {
        matched.push(c.source)
        break
      }
    }
  }
  return matched.length > 0 ? { risky: true, matched, reason: 'risky-pattern' } : { risky: false, matched: [] }
}

/** Effective policy mode: 'auto' = strict with remote ASR, else off. Unknown values fail safe to strict. */
export function effectivePolicyMode(cfg: Partial<VoicePolicyConfig> | undefined, remoteAsrOn: boolean): 'strict' | 'standard' | 'off' {
  const m = cfg?.mode ?? VOICE_POLICY_DEFAULTS.mode
  if (m === 'off') return 'off'
  if (m === 'standard') return 'standard'
  if (m === 'auto') return remoteAsrOn ? 'strict' : 'off'
  return 'strict'
}

export function readBackOn(cfg: Partial<ReadBackConfig> | undefined, remoteAsrOn: boolean): boolean {
  const e = cfg?.enabled ?? READ_BACK_DEFAULTS.enabled
  return e === true || (e === 'auto' && remoteAsrOn)
}

export type HoldReason = 'risky' | 'long'

export interface VoiceDecision {
  hold: boolean
  reason?: HoldReason
  matched: string[]
  /** Policy label for the audit log, e.g. "strict:risky", "readback:long", "standard:risky", "pass". */
  policy: string
  /** One line to speak (null = nothing). */
  line: string | null
}

export const VOICE_GUARD_LINES: Readonly<Record<SpokenLang, { confirm: string; readBack: string; pressSend: string }>> = {
  hinglish: { confirm: 'Screen pe confirm karo.', readBack: 'Aap keh rahe ho: {text}', pressSend: 'Screen pe Send dabao.' },
  en: { confirm: 'Please confirm on screen.', readBack: 'You said: {text}', pressSend: 'Press Send on screen.' },
}

/** First `max` words of the prompt, with an ellipsis when cut. */
export function readBackExcerpt(text: string, max: number): string {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean)
  const n = Math.max(1, Math.floor(max) || READ_BACK_DEFAULTS.maxSpokenWords)
  return words.length > n ? words.slice(0, n).join(' ') + '…' : words.join(' ')
}

export function countWords(text: string): number {
  return String(text ?? '').trim().split(/\s+/).filter(Boolean).length
}

export interface DecideOptions {
  policy: Partial<VoicePolicyConfig> | undefined
  readBack: Partial<ReadBackConfig> | undefined
  remoteAsrOn: boolean
  lang: SpokenLang
  /** false = do not quote the user's words in the spoken line (e.g. the TTS engine is a public cloud voice). */
  quote: boolean
}

/** A2 + A3: full decision for one voice prompt. */
export function decideVoicePrompt(text: string, o: DecideOptions): VoiceDecision {
  const mode = effectivePolicyMode(o.policy, o.remoteAsrOn)
  const rb = readBackOn(o.readBack, o.remoteAsrOn)
  const cls = mode === 'off' && !rb ? { risky: false, matched: [] as string[] } : classifyVoicePrompt(text, o.policy)
  const minWords = typeof o.readBack?.minWords === 'number' ? o.readBack.minWords : READ_BACK_DEFAULTS.minWords
  const maxSpoken = typeof o.readBack?.maxSpokenWords === 'number' ? o.readBack.maxSpokenWords : READ_BACK_DEFAULTS.maxSpokenWords
  const lines = VOICE_GUARD_LINES[o.lang] ?? VOICE_GUARD_LINES.hinglish
  const echo = (suffix: string): string =>
    rb && o.quote ? `${lines.readBack.replace('{text}', readBackExcerpt(text, maxSpoken))} ${suffix}` : suffix
  // A2: strict holds risky prompts. A3: read-back also holds risky prompts (any mode) and long ones.
  if (cls.risky && (mode === 'strict' || rb)) {
    return { hold: true, reason: 'risky', matched: cls.matched, policy: mode === 'strict' ? 'strict:risky' : `${mode}:risky+readback`, line: echo(lines.confirm) }
  }
  if (rb && countWords(text) > minWords) {
    return { hold: true, reason: 'long', matched: [], policy: 'readback:long', line: echo(lines.pressSend) }
  }
  return { hold: false, matched: cls.matched, policy: cls.risky ? `${mode}:risky` : 'pass', line: null }
}

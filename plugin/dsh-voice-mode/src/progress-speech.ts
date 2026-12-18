/**
 * Maya patch: spoken progress while the agent runs tools (Claude/Gemini-style "report back").
 *
 * Before this, a voice session went silent between the user's request and the final answer
 * (only an optional beep on tool calls). This module turns tool calls seen on the active
 * session's `llm/stream` into short spoken lines through the existing TTS queue:
 *   - on a tool call start:       "Ek second, splitwise groups stats kar raha hoon."
 *   - if the tool is still busy:  "Abhi bhi splitwise groups stats chal raha hai."  (once, after stillAfterMs)
 * Rules (Gemini WHEN_IDLE-like, kept deterministic: no extra LLM call, no added latency):
 *   - only for the active voice session and only when read-aloud is allowed (canSpeak);
 *   - noisy/trivial tools are silent (silentTools substring match);
 *   - the same tool is announced at most once per step; at least minGapMs between lines;
 *     at most maxPerTurn lines per turn;
 *   - "still working" timers are cancelled as soon as the next model step starts
 *     (= the tool returned) or the turn ends, so they never speak over the answer.
 * P0-4: `language` picks the English or Hinglish template set (see spoken-language.ts).
 */
import { PROGRESS_TEMPLATES, pickTemplate, type SpeechLanguageSetting, type SpokenLang } from './spoken-language.ts'

export interface ProgressSpeechConfig {
  /** true / false, or 'auto' = on only when remote ASR is configured (keeps upstream behaviour unchanged, rule 1). */
  enabled: boolean | 'auto'
  /** P0-4: template language; 'auto' = language of the user's last final transcript. Also used by attentionSpeech. */
  language: SpeechLanguageSetting
  /** `{tool}` is replaced by the spoken tool label. A shipped default is replaced by the chosen language's line. */
  startTemplate: string
  stillTemplate: string
  /** Speak the "still working" line once if the next step has not started after this long (0 = off). */
  stillAfterMs: number
  minGapMs: number
  maxPerTurn: number
  /** Case-insensitive substrings; matching tools are never announced. */
  silentTools: string[]
  /** Case-insensitive substring of the tool name → spoken label (first match wins). */
  labels: Record<string, string>
  /** Maya patch C3: also speak a one-line talker summary of fresh tool results (same budget; off by default). */
  useTalker?: boolean
}

export const PROGRESS_DEFAULTS: ProgressSpeechConfig = {
  enabled: 'auto',
  language: 'auto',
  startTemplate: PROGRESS_TEMPLATES.hinglish.start,
  stillTemplate: PROGRESS_TEMPLATES.hinglish.still,
  stillAfterMs: 20000,
  minGapMs: 6000,
  maxPerTurn: 6,
  silentTools: ['read', 'grep', 'glob', 'list_dir', 'ls', 'todo', 'think', 'memory', 'view'],
  labels: {},
  useTalker: false,
}

/** Tool id → short spoken label: strips MCP prefixes and joins words ("mcp__splitwise__groups_stats" → "splitwise groups stats"). */
export function spokenToolLabel(name: string, labels: Record<string, string> = {}): string {
  const lower = name.toLowerCase()
  for (const [needle, label] of Object.entries(labels)) {
    if (needle && lower.includes(needle.toLowerCase())) return label
  }
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .map((w) => w.toLowerCase())
    .filter((w) => w && !['mcp', 'tool', 'tools', 'api', 'v1', 'v2'].includes(w))
  return (words.slice(0, 4).join(' ') || 'kaam').trim()
}

/** The narrator hook used by the stream tap (implemented by ProgressSpeaker and combined narrators). */
export interface ToolNarrator {
  onStepStart(sessionId: string): void
  onToolCall(sessionId: string, toolName: string, canSpeak: () => boolean): void
  /** Optional: the model produced spoken text in the current step. */
  onText?(sessionId: string): void
}

export interface ProgressSink {
  /** `isStale` lets the queue drop the line if it would be spoken after the tool already returned. */
  enqueue(sessionId: string, text: string, isStale?: () => boolean): void
}

interface SessionState {
  lastAt: number
  count: number
  stepTools: Set<string>
  still: ReturnType<typeof setTimeout> | null
  /** Incremented at every model step; a line queued in an older step is stale. */
  stepGen: number
  /** The model already said something in this step (it usually narrates the tool itself). */
  stepSpoke: boolean
}

export class ProgressSpeaker implements ToolNarrator {
  private readonly sessions = new Map<string, SessionState>()
  private readonly sink: ProgressSink
  private readonly config: () => Partial<ProgressSpeechConfig> | undefined
  private readonly now: () => number

  // Plain fields (no TS parameter properties): some tests load src/ through Node's strip-only TypeScript mode.
  private readonly autoOn: () => boolean
  private readonly language: ((sessionId: string) => SpokenLang) | undefined

  constructor(
    sink: ProgressSink,
    config: () => Partial<ProgressSpeechConfig> | undefined,
    now: () => number = Date.now,
    /** Resolves `enabled: 'auto'` (true when remote ASR is configured). Default: off. */
    autoOn: () => boolean = () => false,
    /** P0-4: template language for a session (host wiring resolves 'auto'). Default: from config.language. */
    language?: (sessionId: string) => SpokenLang,
  ) {
    this.sink = sink
    this.config = config
    this.now = now
    this.autoOn = autoOn
    this.language = language
  }

  /** P0-4: start/still lines in the session's language; explicit user templates win. */
  private templates(sessionId: string, c: ProgressSpeechConfig): { start: string; still: string } {
    const lang: SpokenLang = this.language ? this.language(sessionId) : c.language === 'en' ? 'en' : 'hinglish'
    const set = PROGRESS_TEMPLATES[lang]
    return {
      start: pickTemplate(c.startTemplate, Object.values(PROGRESS_TEMPLATES).map((x) => x.start), set.start),
      still: pickTemplate(c.stillTemplate, Object.values(PROGRESS_TEMPLATES).map((x) => x.still), set.still),
    }
  }

  private cfg(): ProgressSpeechConfig {
    return { ...PROGRESS_DEFAULTS, ...(this.config() ?? {}) }
  }

  private state(sessionId: string): SessionState {
    let s = this.sessions.get(sessionId)
    if (!s) {
      s = { lastAt: Number.NEGATIVE_INFINITY, count: 0, stepTools: new Set(), still: null, stepGen: 0, stepSpoke: false }
      this.sessions.set(sessionId, s)
    }
    return s
  }

  private clearStill(s: SessionState): void {
    if (s.still) {
      clearTimeout(s.still)
      s.still = null
    }
  }

  /** A new model step started for this session (the previous tool, if any, has returned). */
  onStepStart(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (!s) return
    this.clearStill(s)
    s.stepTools.clear()
    s.stepGen += 1
    s.stepSpoke = false
  }

  /** The model produced spoken text in the current step. */
  onText(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (s) s.stepSpoke = true
    else this.state(sessionId).stepSpoke = true
  }

  /** A line queued now is stale once the next step starts (the tool returned) or the turn ended. */
  private staleCheck(sessionId: string, s: SessionState): () => boolean {
    const gen = s.stepGen
    return () => this.sessions.get(sessionId) !== s || s.stepGen !== gen
  }

  /** The model emitted a tool call (may be called repeatedly for the same call's deltas). */
  onToolCall(sessionId: string, toolName: string, canSpeak: () => boolean): void {
    const c = this.cfg()
    const on = c.enabled === true || (c.enabled === 'auto' && this.autoOn())
    if (!on || !toolName) return
    const s = this.state(sessionId)
    if (s.stepTools.has(toolName)) return // argument deltas of the same call
    s.stepTools.add(toolName)
    const lower = toolName.toLowerCase()
    if (c.silentTools.some((t) => t && lower.includes(t.toLowerCase()))) return
    const label = spokenToolLabel(toolName, c.labels)
    const tpl = this.templates(sessionId, c)
    const t = this.now()
    // Skip the start line when the model already narrated this step ("main bash chala raha hoon").
    if (!s.stepSpoke && s.count < c.maxPerTurn && t - s.lastAt >= c.minGapMs && canSpeak()) {
      s.lastAt = t
      s.count += 1
      this.sink.enqueue(sessionId, tpl.start.replaceAll('{tool}', label), this.staleCheck(sessionId, s))
    }
    this.clearStill(s)
    if (c.stillAfterMs > 0) {
      s.still = setTimeout(() => {
        s.still = null
        if (s.count < c.maxPerTurn && canSpeak()) {
          s.lastAt = this.now()
          s.count += 1
          this.sink.enqueue(sessionId, tpl.still.replaceAll('{tool}', label), this.staleCheck(sessionId, s))
        }
      }, c.stillAfterMs)
      ;(s.still as { unref?: () => void }).unref?.()
    }
  }

  /** C3: take one line from this turn's budget (minGapMs / maxPerTurn) for a talker progress line. */
  reserve(sessionId: string): boolean {
    const c = this.cfg()
    const s = this.state(sessionId)
    const t = this.now()
    if (s.count >= c.maxPerTurn || t - s.lastAt < c.minGapMs) return false
    s.lastAt = t
    s.count += 1
    return true
  }

  /** P0-2: the agent is waiting on the user (approval/question on screen): drop the pending "still working" line. */
  pauseStill(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (s) this.clearStill(s)
  }

  /** The turn finished (or errored): stop timers and reset the per-turn budget. */
  onTurnEnd(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (!s) return
    this.clearStill(s)
    this.sessions.delete(sessionId)
  }

  /** Barge-in / reset: same as turn end. */
  cancel(sessionId: string): void {
    this.onTurnEnd(sessionId)
  }

  dispose(): void {
    for (const s of this.sessions.values()) this.clearStill(s)
    this.sessions.clear()
  }
}

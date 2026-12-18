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
 */

export interface ProgressSpeechConfig {
  enabled: boolean
  /** `{tool}` is replaced by the spoken tool label. */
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
}

export const PROGRESS_DEFAULTS: ProgressSpeechConfig = {
  enabled: true,
  startTemplate: 'Ek second, {tool} kar raha hoon.',
  stillTemplate: 'Abhi bhi {tool} chal raha hai, thoda ruko.',
  stillAfterMs: 20000,
  minGapMs: 6000,
  maxPerTurn: 6,
  silentTools: ['read', 'grep', 'glob', 'list_dir', 'ls', 'todo', 'think', 'memory', 'view'],
  labels: {},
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

export interface ProgressSink {
  enqueue(sessionId: string, text: string): void
}

interface SessionState {
  lastAt: number
  count: number
  stepTools: Set<string>
  still: ReturnType<typeof setTimeout> | null
}

export class ProgressSpeaker {
  private readonly sessions = new Map<string, SessionState>()
  private readonly sink: ProgressSink
  private readonly config: () => ProgressSpeechConfig | undefined
  private readonly now: () => number

  // Plain fields (no TS parameter properties): some tests load src/ through Node's strip-only TypeScript mode.
  constructor(sink: ProgressSink, config: () => ProgressSpeechConfig | undefined, now: () => number = Date.now) {
    this.sink = sink
    this.config = config
    this.now = now
  }

  private cfg(): ProgressSpeechConfig {
    return { ...PROGRESS_DEFAULTS, ...(this.config() ?? {}) }
  }

  private state(sessionId: string): SessionState {
    let s = this.sessions.get(sessionId)
    if (!s) {
      s = { lastAt: Number.NEGATIVE_INFINITY, count: 0, stepTools: new Set(), still: null }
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
  }

  /** The model emitted a tool call (may be called repeatedly for the same call's deltas). */
  onToolCall(sessionId: string, toolName: string, canSpeak: () => boolean): void {
    const c = this.cfg()
    if (!c.enabled || !toolName) return
    const s = this.state(sessionId)
    if (s.stepTools.has(toolName)) return // argument deltas of the same call
    s.stepTools.add(toolName)
    const lower = toolName.toLowerCase()
    if (c.silentTools.some((t) => t && lower.includes(t.toLowerCase()))) return
    const label = spokenToolLabel(toolName, c.labels)
    const t = this.now()
    if (s.count < c.maxPerTurn && t - s.lastAt >= c.minGapMs && canSpeak()) {
      s.lastAt = t
      s.count += 1
      this.sink.enqueue(sessionId, c.startTemplate.replaceAll('{tool}', label))
    }
    this.clearStill(s)
    if (c.stillAfterMs > 0) {
      s.still = setTimeout(() => {
        s.still = null
        if (s.count < c.maxPerTurn && canSpeak()) {
          s.lastAt = this.now()
          s.count += 1
          this.sink.enqueue(sessionId, c.stillTemplate.replaceAll('{tool}', label))
        }
      }, c.stillAfterMs)
      ;(s.still as { unref?: () => void }).unref?.()
    }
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

/**
 * Maya patch P2-9 / P2-10: per-session state of the running turn (read-only observer).
 *
 * Fed by the active session's `llm/stream` tap: every new stream is a model step, every
 * `tool-call-delta` is a tool call. The turn ends on `agent/turn-stopping` / `agent/error`.
 * The status answer (P2-9) and the end-of-turn summary (P2-10) read this state; nothing here
 * speaks, sends or decides anything.
 */

export interface ToolRun {
  id: string
  name: string
  startedAt: number
  /** Set when the next model step starts (= the tool returned) or the turn ends. */
  endedAt: number | null
}

export interface TurnSnapshot {
  startedAt: number
  /** Model steps (llm/stream calls) seen in this turn. */
  steps: number
  /** Tool calls in this turn, oldest first. */
  tools: ToolRun[]
  /** Tool of the current step that has not returned yet (last one), or null. */
  current: ToolRun | null
  /** Text of the most recent tool results (only captured when `captureResults` is on). */
  lastToolResults: string[]
  /** Text of the last user message of the request (used for 'auto' language). */
  lastUserText: string
}

/** Observer of one tapped model stream (llm/stream). Optional parts are used by P2-10. */
export interface StreamObserver {
  /** Every chunk, before it is forwarded. */
  chunk(chunk: { type: string; id?: unknown; name?: unknown; reason?: unknown }): void
  /** P2-10: a sentence that would be enqueued now (passed speak/mute); the observer enqueues it. */
  sentence?(text: string): void
  /** P2-10: the stream ended (after the tail flush). */
  end?(aborted: boolean): void
}

interface TurnState {
  startedAt: number
  steps: number
  tools: ToolRun[]
  stepIds: Set<string>
  lastToolResults: string[]
  lastUserText: string
}

/** Minimal message shape read from `GenerateOptions.messages` (unknown blocks are skipped). */
interface LooseMessage {
  role?: unknown
  content?: unknown
}

const MAX_RESULT_CHARS = 1500

function textOfBlocks(blocks: unknown): string {
  if (typeof blocks === 'string') return blocks
  if (!Array.isArray(blocks)) return ''
  const parts: string[] = []
  for (const b of blocks as Array<{ type?: unknown; text?: unknown; content?: unknown }>) {
    if (!b || typeof b !== 'object') continue
    if (b.type === 'text' && typeof b.text === 'string') parts.push(b.text)
  }
  return parts.join(' ')
}

/** Last user text + the newest tool results from a request's message list. Pure; tolerant of unknown shapes. */
export function readRequestContext(messages: unknown, captureResults: boolean): { lastUserText: string; toolResults: string[] } {
  let lastUserText = ''
  const toolResults: string[] = []
  if (!Array.isArray(messages)) return { lastUserText, toolResults }
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as LooseMessage
    if (!m || typeof m !== 'object' || !Array.isArray(m.content)) {
      if (m && m.role === 'user' && typeof m.content === 'string' && !lastUserText) lastUserText = m.content
      continue
    }
    const blocks = m.content as Array<{ type?: unknown; content?: unknown }>
    const results = blocks.filter((b) => b && b.type === 'tool-result')
    if (captureResults && results.length && !toolResults.length) {
      for (const r of results) {
        const t = textOfBlocks(r.content).trim()
        if (t) toolResults.push(t.slice(0, MAX_RESULT_CHARS))
      }
    }
    if (m.role === 'user' && !results.length && !lastUserText) {
      lastUserText = textOfBlocks(m.content)
    }
    if (lastUserText && (toolResults.length || !captureResults)) break
  }
  return { lastUserText, toolResults }
}

export class TurnTracker {
  private readonly turns = new Map<string, TurnState>()
  private readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  /** A model step started for this session (first one opens the turn). */
  onStreamStart(sessionId: string, messages?: unknown, captureResults = false): void {
    const t = this.now()
    let s = this.turns.get(sessionId)
    if (!s) {
      s = { startedAt: t, steps: 0, tools: [], stepIds: new Set(), lastToolResults: [], lastUserText: '' }
      this.turns.set(sessionId, s)
    }
    s.steps += 1
    s.stepIds.clear()
    for (const tool of s.tools) if (tool.endedAt === null) tool.endedAt = t
    if (messages !== undefined) {
      const ctx = readRequestContext(messages, captureResults)
      if (ctx.lastUserText) s.lastUserText = ctx.lastUserText
      if (ctx.toolResults.length) s.lastToolResults = ctx.toolResults
    }
  }

  /** A tool-call chunk (argument deltas repeat; deduplicated by call id, or by name when no id). */
  onToolCall(sessionId: string, id: string | undefined, name: string | undefined): void {
    const s = this.turns.get(sessionId)
    if (!s) return
    const key = id || (name ? `name:${name}` : '')
    if (!key) return
    const existing = s.tools.find((r) => r.id === key && r.endedAt === null)
    if (existing) {
      if (name && !existing.name) existing.name = name
      return
    }
    if (s.stepIds.has(key)) return
    s.stepIds.add(key)
    s.tools.push({ id: key, name: name ?? '', startedAt: this.now(), endedAt: null })
  }

  snapshot(sessionId: string): TurnSnapshot | undefined {
    const s = this.turns.get(sessionId)
    if (!s) return undefined
    const open = s.tools.filter((r) => r.endedAt === null)
    return {
      startedAt: s.startedAt,
      steps: s.steps,
      tools: s.tools.map((r) => ({ ...r })),
      current: open.length ? { ...open[open.length - 1] } : null,
      lastToolResults: [...s.lastToolResults],
      lastUserText: s.lastUserText,
    }
  }

  /** The turn finished (or errored / was cancelled): forget it. */
  onTurnEnd(sessionId: string): void {
    this.turns.delete(sessionId)
  }

  dispose(): void {
    this.turns.clear()
  }
}

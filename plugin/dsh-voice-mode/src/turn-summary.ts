/**
 * Maya patch P2-10: one spoken outcome line at the end of a LONG turn, BEFORE the answer is read.
 *   "Ho gaya: 3 tools chale, 42 second laga."  /  "Done: 3 tools ran in 42 seconds."
 *
 * Ordering. The answer is spoken sentence by sentence while it streams, and the host only learns that a
 * step was the last one when the stream ends (`agent/turn-stopping` comes after the last tap's finally).
 * So, once a turn is already long (threshold met) when a step's first sentence is ready, that step's
 * sentences are HELD (not enqueued) until one of:
 *   - a tool call / finish 'tool-calls' in the same step → not the final answer: release the held
 *     sentences unchanged, no summary (upstream order kept);
 *   - the stream ends normally → enqueue the summary, then the held sentences, then the tail;
 *   - the hold lasts `holdMs` (long answers) → enqueue the summary, then the held sentences, then keep
 *     streaming (bounded extra latency; a later tool call in that step is the only mis-ordering case);
 *   - the stream is aborted (barge-in) → drop the held sentences (upstream would not speak them either).
 * Sentences are only re-ordered relative to the new summary line; their own order never changes.
 * With the optional talker, the summary waits for the talker (deadline `talker.timeoutMs`, template
 * fallback) and `agent/turn-stopping`'s `queue.noteTurnEnd` is deferred until the held lines are enqueued,
 * so the "turn is idle" signal never fires before them.
 */
import { detectSpokenLang, fillTemplate, formatElapsed, type SpokenLang } from './status-speech.ts'
import type { TurnSnapshot, TurnTracker } from './turn-tracker.ts'
import { talkOrFallback, type TalkFn } from './talker.ts'

export interface SummaryTemplates {
  /** Placeholders: {tools} ("3 tools" / "1 tool"), {count}, {elapsed}, {steps}. */
  tools: string
  /** Used when no tool ran. */
  noTools: string
}

export interface TurnSummaryConfig {
  /** true / false, or 'auto' = on only when remote ASR is configured (rule 1). */
  enabled: boolean | 'auto'
  /** A turn is long when it has run at least this long (0 = ignore duration) ... */
  minDurationMs: number
  /** ... or used at least this many tools (0 = ignore tool count). */
  minTools: number
  /** Max time the answer's first sentences are held waiting to know whether the step is the last one. */
  holdMs: number
  /** 'auto' = Hinglish when the user's last message has Devanagari or Hinglish words, else English. */
  language: 'auto' | SpokenLang
  hinglish: SummaryTemplates
  english: SummaryTemplates
  /** Optional one-sentence talker summary (off by default; template on timeout/error). */
  useTalker: boolean
}

export const TURN_SUMMARY_DEFAULTS: TurnSummaryConfig = {
  enabled: 'auto',
  minDurationMs: 20000,
  minTools: 3,
  holdMs: 2000,
  language: 'auto',
  hinglish: { tools: 'Ho gaya: {tools} chale, {elapsed} laga.', noTools: 'Ho gaya, {elapsed} laga.' },
  english: { tools: 'Done: {tools} ran in {elapsed}.', noTools: 'Done after {elapsed}.' },
  useTalker: false,
}

/** True when the turn counts as long (either criterion; a criterion set to 0 is ignored). */
export function isLongTurn(snap: TurnSnapshot, now: number, cfg: Pick<TurnSummaryConfig, 'minDurationMs' | 'minTools'>): boolean {
  const byTime = cfg.minDurationMs > 0 && now - snap.startedAt >= cfg.minDurationMs
  const byTools = cfg.minTools > 0 && snap.tools.length >= cfg.minTools
  return byTime || byTools
}

export function buildTurnSummary(snap: TurnSnapshot, now: number, lang: SpokenLang, cfg: Pick<TurnSummaryConfig, 'hinglish' | 'english'> = TURN_SUMMARY_DEFAULTS): string {
  const base = lang === 'hinglish' ? TURN_SUMMARY_DEFAULTS.hinglish : TURN_SUMMARY_DEFAULTS.english
  const t = { ...base, ...(lang === 'hinglish' ? cfg.hinglish : cfg.english) }
  const n = snap.tools.length
  return fillTemplate(n ? t.tools : t.noTools, {
    tools: `${n} ${n === 1 ? 'tool' : 'tools'}`,
    count: n,
    elapsed: formatElapsed(now - snap.startedAt, lang),
    steps: snap.steps,
  })
}

export function talkerSummaryPrompt(lang: SpokenLang): string {
  return lang === 'hinglish'
    ? 'You are a voice assistant. In ONE short spoken sentence in Hinglish (Roman script), max 20 words, no markdown, say that the task is done and the main outcome. The full answer is read right after you.'
    : 'You are a voice assistant. In ONE short spoken sentence in English, max 20 words, no markdown, say that the task is done and the main outcome. The full answer is read right after you.'
}

/** Per-step hooks used by the stream tap. */
export interface StepGate {
  /** A finished sentence that upstream would enqueue now (already passed the speak/mute check). */
  sentence(text: string): void
  /** Every stream chunk (tool calls end the hold; time is checked here). */
  chunk(chunk: { type: string; reason?: unknown }): void
  /** The stream ended (after the tail flush). */
  end(aborted: boolean): void
}

type GateState = 'pass' | 'hold' | 'pending' | 'done'

export class TurnSummarizer {
  private readonly tracker: TurnTracker
  private readonly config: () => Partial<TurnSummaryConfig> | undefined
  private readonly autoOn: () => boolean
  private readonly talk: TalkFn | undefined
  private readonly talkTimeoutMs: () => number
  private readonly now: () => number
  /** Sessions whose summary was already spoken (or decided) in the current turn. */
  private readonly spoken = new Set<string>()
  /** Sessions with a talker summary in flight → callbacks to run once it is enqueued. */
  private readonly pending = new Map<string, Array<() => void>>()

  constructor(opts: {
    tracker: TurnTracker
    config: () => Partial<TurnSummaryConfig> | undefined
    autoOn: () => boolean
    talk?: TalkFn
    talkTimeoutMs?: () => number
    now?: () => number
  }) {
    this.tracker = opts.tracker
    this.config = opts.config
    this.autoOn = opts.autoOn
    this.talk = opts.talk
    this.talkTimeoutMs = opts.talkTimeoutMs ?? (() => 2500)
    this.now = opts.now ?? Date.now
  }

  cfg(): TurnSummaryConfig {
    return { ...TURN_SUMMARY_DEFAULTS, ...(this.config() ?? {}) }
  }

  enabled(): boolean {
    const e = this.cfg().enabled
    return e === true || (e === 'auto' && this.autoOn())
  }

  /** Gate for one model step of `sessionId`. `enqueue` must re-check speak/mute at call time. */
  beginStep(sessionId: string, enqueue: (text: string) => void): StepGate {
    let state: GateState = 'pass'
    let held: string[] = []
    let holdStart = 0
    let ended = false
    let abortedDuringPending = false
    const release = (): void => {
      const out = held
      held = []
      for (const s of out) enqueue(s)
    }
    const commit = (): void => {
      const c = this.cfg()
      const snap = this.tracker.snapshot(sessionId)
      this.spoken.add(sessionId)
      if (!snap) {
        state = 'done'
        release()
        return
      }
      const now = this.now()
      const lang: SpokenLang = c.language === 'hinglish' || c.language === 'english' ? c.language : detectSpokenLang(snap.lastUserText)
      const line = buildTurnSummary(snap, now, lang, c)
      if (!c.useTalker || !this.talk) {
        enqueue(line)
        state = 'done'
        release()
        return
      }
      state = 'pending'
      const waiters: Array<() => void> = []
      this.pending.set(sessionId, waiters)
      const facts = `Outcome: ${line}\nLatest tool results:\n${snap.lastToolResults.join('\n---\n').slice(0, 3000) || '(none)'}`
      void talkOrFallback(this.talk, talkerSummaryPrompt(lang), facts, line, this.talkTimeoutMs()).then((spokenLine) => {
        if (this.pending.get(sessionId) === waiters) this.pending.delete(sessionId)
        if (!abortedDuringPending) {
          enqueue(spokenLine)
          release()
        }
        held = []
        state = 'done'
        for (const w of waiters) w()
      })
    }
    const checkHold = (): void => {
      if (state === 'hold' && this.now() - holdStart >= Math.max(0, this.cfg().holdMs)) commit()
    }
    return {
      sentence: (text: string): void => {
        if (state === 'pass') {
          const snap = !ended && this.enabled() && !this.spoken.has(sessionId) ? this.tracker.snapshot(sessionId) : undefined
          if (snap && isLongTurn(snap, this.now(), this.cfg())) {
            state = 'hold'
            holdStart = this.now()
            held = [text]
            checkHold()
            return
          }
          enqueue(text)
          return
        }
        if (state === 'hold' || state === 'pending') {
          held.push(text)
          if (state === 'hold') checkHold()
          return
        }
        enqueue(text)
      },
      chunk: (chunk): void => {
        const toolCall =
          chunk.type === 'tool-call-delta' ||
          (chunk.type === 'finish' && (chunk.reason as { kind?: unknown } | undefined)?.kind === 'tool-calls')
        if (toolCall && (state === 'hold' || state === 'pass')) {
          // Not the final answer: speak what was held, in order, and stop gating this step.
          state = 'done'
          release()
          return
        }
        checkHold()
      },
      end: (aborted: boolean): void => {
        ended = true
        if (state === 'hold') {
          if (aborted) {
            held = []
            state = 'done'
            return
          }
          commit()
          return
        }
        if (state === 'pending' && aborted) abortedDuringPending = true
      },
    }
  }

  /** Run `done` (the turn-end signal) after any talker summary of this session has been enqueued. */
  settle(sessionId: string, done: () => void): void {
    const waiters = this.pending.get(sessionId)
    if (waiters) waiters.push(done)
    else done()
  }

  /** The turn ended: the next turn may speak its own summary. */
  onTurnEnd(sessionId: string): void {
    this.spoken.delete(sessionId)
  }
}

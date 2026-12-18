/**
 * Maya patch C3: natural progress lines — a one-line talker summary of what the agent just found.
 *
 * Opt-in (`progressSpeech.useTalker`, default false) on top of the spoken progress lines (progress-speech.ts).
 * When a new model step starts with fresh tool results (= a tool just returned), the talker is asked for ONE
 * short sentence about the finding. Rules:
 *   - shares the progress budget (minGapMs / maxPerTurn) through `reserve()` — never more lines than before;
 *   - never spoken over or after the answer: as soon as the new step streams answer text, the pending
 *     summary is aborted and a late reply is dropped; turn end and barge-in abort it too;
 *   - tool results pass `redactSecrets` (inside the talker) and are capped; no tools, no approvals.
 */
import type { TalkFn } from './talker.ts'
import type { SpokenLang } from './spoken-language.ts'

export interface ProgressTalkerSink {
  enqueue(sessionId: string, text: string): void
}

interface StepState {
  lastKey: string
  answerStarted: boolean
  ac: AbortController | null
  gen: number
}

export function progressTalkerPrompt(lang: SpokenLang): string {
  const l = lang === 'hinglish' ? 'Hinglish (Roman script)' : 'English'
  return `You narrate an agent's work to a listener. In ONE short spoken sentence in ${l} (max 20 words, no markdown, no numbers lists, no file paths), say what the agent just found in the tool result below. Do not say what it will do next. Never mention approvals.`
}

export class ProgressTalker {
  private readonly talk: TalkFn | undefined
  private readonly enabledFn: () => boolean
  private readonly sink: ProgressTalkerSink
  private readonly reserve: (sessionId: string) => boolean
  private readonly language: (sessionId: string) => SpokenLang
  private readonly timeoutMs: () => number
  private readonly sessions = new Map<string, StepState>()

  constructor(opts: {
    talk?: TalkFn
    /** progressSpeech effectively on AND progressSpeech.useTalker. */
    enabled: () => boolean
    sink: ProgressTalkerSink
    /** Take one line from the progress budget (minGapMs / maxPerTurn); false = budget used up. */
    reserve: (sessionId: string) => boolean
    language: (sessionId: string) => SpokenLang
    timeoutMs?: () => number
  }) {
    this.talk = opts.talk
    this.enabledFn = opts.enabled
    this.sink = opts.sink
    this.reserve = opts.reserve
    this.language = opts.language
    this.timeoutMs = opts.timeoutMs ?? (() => 2500)
  }

  enabled(): boolean {
    return Boolean(this.talk) && this.enabledFn()
  }

  private state(sessionId: string): StepState {
    let s = this.sessions.get(sessionId)
    if (!s) this.sessions.set(sessionId, (s = { lastKey: '', answerStarted: false, ac: null, gen: 0 }))
    return s
  }

  private abort(s: StepState): void {
    s.gen += 1
    s.ac?.abort()
    s.ac = null
  }

  /** A model step started; `toolResults` = the newest tool results of its request. */
  onStep(sessionId: string, toolResults: readonly string[], canSpeak: () => boolean): void {
    if (!this.enabled()) return
    const s = this.state(sessionId)
    this.abort(s)
    s.answerStarted = false
    const key = toolResults.join('\u0000')
    if (!toolResults.length || key === s.lastKey) return
    s.lastKey = key
    const ac = new AbortController()
    s.ac = ac
    const gen = s.gen
    const lang = this.language(sessionId)
    const facts = `Tool result:\n${toolResults.join('\n---\n').slice(0, 2000)}`
    void this.talk!(progressTalkerPrompt(lang), facts, { signal: ac.signal, maxTokens: 50, timeoutMs: Math.min(2500, this.timeoutMs()) })
      .catch(() => null)
      .then((line) => {
        if (s.gen !== gen || ac.signal.aborted || s.answerStarted) return
        s.ac = null
        if (!line || !canSpeak()) return
        if (this.sessions.get(sessionId) !== s) return
        if (!this.reserve(sessionId)) return
        this.sink.enqueue(sessionId, line)
      })
  }

  /** The current step streamed answer text: a pending summary would now speak after/over it → drop. */
  onText(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (!s || s.answerStarted) return
    s.answerStarted = true
    this.abort(s)
  }

  onTurnEnd(sessionId: string): void {
    const s = this.sessions.get(sessionId)
    if (!s) return
    this.abort(s)
    this.sessions.delete(sessionId)
  }

  cancel(sessionId: string): void {
    this.onTurnEnd(sessionId)
  }

  dispose(): void {
    for (const s of this.sessions.values()) this.abort(s)
    this.sessions.clear()
  }
}

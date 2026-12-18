/**
 * Maya patch P0-2: tell a voice user when the agent is waiting on them ON SCREEN.
 *
 * Without this, a voice user hears silence while the agent waits on an on-screen approval or question.
 * This module only ANNOUNCES; it can never approve, deny or answer anything:
 *   - approvals are observed through the durable, emit-only `session/event` stream (`approval/asked`),
 *     never through the `approval/request` answerer waterfall (a listener there could claim or fail it);
 *   - user questions are observed as the `ask_user_question` tool call on the already-tapped llm/stream,
 *     never through the `user-questions/request` waterfall.
 * Spoken "yes"/"haan" stays an ordinary chat message; approvals stay on screen (rule 2).
 * When an announcement is made, the progress narrator's "still working" timer is paused for that session.
 */
import { spokenToolLabel, type ToolNarrator } from './progress-speech.ts'
import { ATTENTION_TEMPLATES, pickTemplate, type SpokenLang } from './spoken-language.ts'

export interface AttentionSpeechConfig {
  /** true / false, or 'auto' = on only when remote ASR is configured (keeps upstream behaviour unchanged). */
  enabled: boolean | 'auto'
  /** `{tool}` = spoken tool label. */
  approvalTemplate: string
  questionTemplate: string
  /** Tool-name substrings that mean "the agent is asking the user a question". */
  questionTools: string[]
}

export const ATTENTION_DEFAULTS: AttentionSpeechConfig = {
  enabled: 'auto',
  approvalTemplate: ATTENTION_TEMPLATES.hinglish.approval,
  questionTemplate: ATTENTION_TEMPLATES.hinglish.question,
  questionTools: ['ask_user_question', 'ask_user'],
}

export interface AttentionSink {
  enqueue(sessionId: string, text: string): void
}

/** Minimal shape of a durable session event (dsh `SessionEvent`); only `type` and `data` are read. */
export interface ObservedSessionEvent {
  type: string
  data?: unknown
}

export class AttentionAnnouncer {
  private readonly sink: AttentionSink
  private readonly progress: { pauseStill(sessionId: string): void }
  private readonly config: () => Partial<AttentionSpeechConfig> | undefined
  private readonly active: () => boolean
  /** P0-4: template language for a session (progressSpeech.language, resolved by the host). */
  private readonly language: (sessionId: string) => SpokenLang
  /** approval ids already announced, per session (an `approval/asked` is announced exactly once). */
  private readonly announced = new Map<string, Set<string>>()
  /** question tool already announced in the current step, per session (tool-call deltas repeat). */
  private readonly askedThisStep = new Set<string>()

  constructor(
    sink: AttentionSink,
    progress: { pauseStill(sessionId: string): void },
    config: () => Partial<AttentionSpeechConfig> | undefined,
    /** Resolves `enabled: 'auto'` (true when remote ASR is configured). */
    autoOn: () => boolean,
    language: (sessionId: string) => SpokenLang = () => 'hinglish',
  ) {
    this.language = language
    this.sink = sink
    this.progress = progress
    this.config = config
    this.active = () => {
      const e = this.cfg().enabled
      return e === true || (e === 'auto' && autoOn())
    }
  }

  private cfg(): AttentionSpeechConfig {
    return { ...ATTENTION_DEFAULTS, ...(this.config() ?? {}) }
  }

  /** P0-4: lines in the session's language; explicit user templates win over the shipped ones. */
  private lines(sessionId: string): { approval: string; question: string; anyTool: string } {
    const c = this.cfg()
    const set = ATTENTION_TEMPLATES[this.language(sessionId)]
    const all = Object.values(ATTENTION_TEMPLATES)
    return {
      approval: pickTemplate(c.approvalTemplate, all.map((x) => x.approval), set.approval),
      question: pickTemplate(c.questionTemplate, all.map((x) => x.question), set.question),
      anyTool: set.anyTool,
    }
  }

  /** Durable session event of the active voice session. Announces `approval/asked`; never decides. */
  onSessionEvent(sessionId: string, event: ObservedSessionEvent, canSpeak: () => boolean): void {
    if (event.type !== 'approval/asked' || !this.active()) return
    const d = (event.data ?? {}) as { id?: unknown; toolName?: unknown }
    const id = typeof d.id === 'string' ? d.id : ''
    let seen = this.announced.get(sessionId)
    if (!seen) {
      seen = new Set()
      this.announced.set(sessionId, seen)
    }
    if (id && seen.has(id)) return
    if (id) seen.add(id)
    this.progress.pauseStill(sessionId)
    if (!canSpeak()) return
    const l = this.lines(sessionId)
    const tool = typeof d.toolName === 'string' && d.toolName ? spokenToolLabel(d.toolName) : l.anyTool
    this.sink.enqueue(sessionId, l.approval.replaceAll('{tool}', tool))
  }

  /** Tool call seen on the tapped stream. Returns true when it was a question tool (caller skips progress). */
  onToolCall(sessionId: string, toolName: string, canSpeak: () => boolean): boolean {
    if (!this.active() || !toolName) return false
    const lower = toolName.toLowerCase()
    if (!this.cfg().questionTools.some((q) => q && lower.includes(q.toLowerCase()))) return false
    if (this.askedThisStep.has(sessionId)) return true
    this.askedThisStep.add(sessionId)
    this.progress.pauseStill(sessionId)
    if (canSpeak()) this.sink.enqueue(sessionId, this.lines(sessionId).question)
    return true
  }

  onStepStart(sessionId: string): void {
    this.askedThisStep.delete(sessionId)
  }

  onTurnEnd(sessionId: string): void {
    this.askedThisStep.delete(sessionId)
    this.announced.delete(sessionId)
  }
}

/** Combine the attention announcer and the progress narrator behind the single narrator hook of the tap. */
export function combineNarrators(attention: AttentionAnnouncer, progress: ToolNarrator): ToolNarrator {
  return {
    onStepStart(sessionId) {
      attention.onStepStart(sessionId)
      progress.onStepStart(sessionId)
    },
    onToolCall(sessionId, toolName, canSpeak) {
      if (attention.onToolCall(sessionId, toolName, canSpeak)) return
      progress.onToolCall(sessionId, toolName, canSpeak)
    },
  }
}

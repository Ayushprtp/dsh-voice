/**
 * Maya patch D3 (ADR-0007): emotion tags → Maya voice.
 *
 * What Maya TTS supports (probed 2026-12-18, `maya3` model, sequential requests):
 *   - per-request `voice` (21 voices from GET /v1/voices, e.g. Vaidehi "calm, gentle", Charvi "energetic");
 *   - sampling fields `temperature`, `top_p`, `top_k`, `seed`, `repetition_penalty` (validated);
 *   - NO style control: `instructions`, `style`, `emotion`, `description` are accepted and ignored;
 *   - NO inline tags: `<laugh>` / `<sigh>` are read out literally ("greater than"), which is why every
 *     remote engine strips them today (stripEmotionTags).
 *
 * So the safe subset implemented here, per sentence:
 *   - `voice`: the sentence is spoken with this Maya voice (first mapped tag in the sentence wins);
 *   - `say`: the tag is replaced by this text (e.g. laugh → "haha,", break → ","), instead of being dropped;
 *   - `instructions`: sent as the request's `instructions` field on the HTTP path (OpenAI gpt-4o-mini-tts
 *     honours it; Maya ignores it). Not sent on the WebSocket path.
 *   - `style`: kept in the map for a future server; not sent anywhere today.
 * Tags without a map entry are left in the text, so every engine keeps today's behaviour (strip, or the
 * local engines' own handling). Default map = {} → no change at all ("neutral").
 *
 * Active only for the Maya-like engine: `enabled: true`, or `'auto'` (default) with `mayaTts.stream` on.
 */
import type { TtsEngine, TtsEngineStatus, TtsStreamChunk } from './tts-queue.ts'

export type EmotionTagName = 'laugh' | 'sigh' | 'emphasis' | 'whisper' | 'break'

export interface MayaEmotionEntry {
  voice?: string
  style?: string
  instructions?: string
  say?: string
}

export interface MayaEmotionConfig {
  enabled: boolean | 'auto'
  map: Record<string, MayaEmotionEntry>
}

export const MAYA_EMOTION_DEFAULTS: Readonly<MayaEmotionConfig> = Object.freeze({ enabled: 'auto', map: {} })

export const EMOTION_TAG_NAMES: readonly EmotionTagName[] = ['laugh', 'sigh', 'emphasis', 'whisper', 'break']

/** Same tag grammar as the core parser (`<break N ms>`, `<whisper>…</whisper>`, `<laugh>`, `<sigh>`, `<emphasis>`). */
const TAG_RE = /<\s*(\/?)\s*(break\s+\d+\s*ms|whisper|laugh|sigh|emphasis)\s*>/gi

export interface EmotionPlan {
  /** Text for the engine: mapped tags replaced by `say` (or removed); unmapped tags untouched. */
  text: string
  voice?: string
  style?: string
  instructions?: string
  /** Tag whose entry chose voice/style/instructions (diagnostics/tests). */
  tag?: EmotionTagName
}

function clean(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

/** Plan one sentence. Pure; never throws. */
export function planEmotion(text: string, map: Readonly<Record<string, MayaEmotionEntry>> | undefined): EmotionPlan {
  if (typeof text !== 'string' || !map || Object.keys(map).length === 0 || !text.includes('<')) return { text }
  const plan: EmotionPlan = { text }
  let changed = false
  const out = text.replace(TAG_RE, (whole: string, slash: string, raw: string) => {
    const name = (raw.toLowerCase().startsWith('break') ? 'break' : raw.toLowerCase()) as EmotionTagName
    const entry = Object.hasOwn(map, name) ? map[name] : undefined
    if (!entry || typeof entry !== 'object') return whole
    changed = true
    if (!slash && plan.tag === undefined && (clean(entry.voice) || clean(entry.style) || clean(entry.instructions))) {
      plan.tag = name
      plan.voice = clean(entry.voice)
      plan.style = clean(entry.style)
      plan.instructions = clean(entry.instructions)
    }
    if (slash) return ' ' // closing </whisper>
    const say = typeof entry.say === 'string' ? entry.say : ''
    return say ? ` ${say} ` : ' '
  })
  if (changed) plan.text = out.replace(/\s+([,.!?…])/g, '$1').replace(/\s{2,}/g, ' ').trim()
  return plan
}

/** Active: explicit true, or 'auto' with Maya streaming configured. */
export function mayaEmotionActive(cfg: Partial<MayaEmotionConfig> | undefined, mayaStream: boolean): boolean {
  const e = cfg?.enabled ?? MAYA_EMOTION_DEFAULTS.enabled
  if (!(e === true || (e === 'auto' && mayaStream))) return false
  return !!cfg?.map && Object.keys(cfg.map).length > 0
}

type SynthOptions = { voice?: string; rate?: number }

/**
 * Wraps the openai / Maya-stream engine: plans each sentence and passes the mapped voice (and HTTP
 * `instructions`) as per-call options. Everything else is delegated unchanged.
 */
export class MayaEmotionEngine implements TtsEngine {
  private readonly inner: TtsEngine
  private readonly cfg: () => Partial<MayaEmotionConfig> | undefined
  private readonly active: () => boolean

  constructor(inner: TtsEngine, cfg: () => Partial<MayaEmotionConfig> | undefined, active: () => boolean) {
    this.inner = inner
    this.cfg = cfg
    this.active = active
    // Optional members are mirrored only when the inner engine has them (the queue feature-detects them).
    if (!inner.synthesizeStreaming) (this as { synthesizeStreaming?: unknown }).synthesizeStreaming = undefined
    if (!inner.synthesizeWithMime) (this as { synthesizeWithMime?: unknown }).synthesizeWithMime = undefined
    if (!inner.interrupt) (this as { interrupt?: unknown }).interrupt = undefined
    if (!inner.status) (this as { status?: unknown }).status = undefined
    if (!inner.prepare) (this as { prepare?: unknown }).prepare = undefined
  }

  get mime(): string {
    return this.inner.mime
  }

  /** Per-sentence text and options; identity when inactive or nothing is mapped. */
  plan(text: string, options: SynthOptions = {}): { text: string; options: SynthOptions } {
    if (!this.active()) return { text, options }
    let p: EmotionPlan
    try {
      p = planEmotion(text, this.cfg()?.map)
    } catch {
      return { text, options }
    }
    const opts: SynthOptions & { instructions?: string } = { ...options }
    if (p.voice && !options.voice) opts.voice = p.voice
    if (p.instructions) opts.instructions = p.instructions
    return { text: p.text, options: opts }
  }

  updateVoice(voice: string, rate?: number): void {
    this.inner.updateVoice(voice, rate)
  }

  synthesize(text: string, options?: SynthOptions): Promise<Buffer> {
    const p = this.plan(text, options)
    return this.inner.synthesize(p.text, p.options)
  }

  synthesizeWithMime(text: string, options?: SynthOptions): Promise<{ buf: Buffer; mime: string }> {
    const p = this.plan(text, options)
    return this.inner.synthesizeWithMime!(p.text, p.options)
  }

  synthesizeStreaming(text: string, onChunk: (chunk: TtsStreamChunk) => boolean, options?: SynthOptions): Promise<{ buf: Buffer; mime: string } | null> {
    const p = this.plan(text, options)
    return this.inner.synthesizeStreaming!(p.text, onChunk, p.options)
  }

  interrupt(): void {
    this.inner.interrupt?.()
  }

  close(): Promise<void> {
    return this.inner.close()
  }

  status(): TtsEngineStatus {
    return this.inner.status!()
  }

  prepare(): Promise<void> {
    return this.inner.prepare!()
  }
}

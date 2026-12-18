/**
 * Maya patch P2-9 / P2-10: optional "talker" — one short spoken sentence from a small LLM call.
 *
 * Off by default (each feature has its own `useTalker: false`). When used:
 *   - empty `talker.baseUrl` → dsh's own `llm` service with the agent's default model (no new endpoint);
 *   - non-empty `talker.baseUrl` → an OpenAI-compatible `/chat/completions` call
 *     (e.g. Qwen on the LAN, with `reasoning_effort: "off"` for a fast short reply).
 * Strict `maxTokens` and `timeoutMs`; any failure, timeout or empty reply returns null and the caller
 * speaks its template instead. Text sent to the model passes `redactSecrets` first; the key stays on the host.
 * A1: the host passes an allowlisted `fetchImpl` (host-allowlist.ts `createAllowlistedFetch`), so a talker
 * `baseUrl` whose host is not in `allowedHosts` is refused before any request (→ null → template). Redirects are
 * refused.
 */
import { redactSecrets } from '@voice-mode/core'

export interface TalkerConfig {
  /** Empty = use dsh's own llm service (agent default model). */
  baseUrl: string
  /** Model for the OpenAI-compatible endpoint (empty = the endpoint default). */
  model: string
  apiKey: string
  maxTokens: number
  timeoutMs: number
  /** Send `reasoning_effort: "off"` to the OpenAI-compatible endpoint (fast short replies on Qwen). */
  reasoningOff: boolean
}

export const TALKER_DEFAULTS: TalkerConfig = {
  baseUrl: '',
  model: '',
  apiKey: '',
  maxTokens: 60,
  timeoutMs: 2500,
  reasoningOff: true,
}

/** C1/C2 (Maya patch): optional per-call overrides. All optional; omitted = the configured values. */
export interface TalkOptions {
  /** Aborts the request (barge-in). */
  signal?: AbortSignal
  maxTokens?: number
  /** Lower of this and the configured timeout. */
  timeoutMs?: number
  /** Ask the OpenAI-compatible endpoint for a JSON object (`response_format: json_object`). */
  json?: boolean
  /** Return the reply trimmed, not reduced to one spoken sentence. */
  raw?: boolean
  /** Only use the OpenAI-compatible endpoint; empty `baseUrl` → null (no dsh llm call). */
  requireBaseUrl?: boolean
  temperature?: number
}

/** One sentence from the talker, or null (failure / timeout / empty). Never throws. */
export type TalkFn = (system: string, user: string, opts?: TalkOptions) => Promise<string | null>

interface LlmLike {
  stream(options: {
    provider: string
    model: string
    system?: string
    maxTokens?: number
    signal?: AbortSignal
    messages: { role: 'user'; content: { type: 'text'; text: string }[] }[]
  }): AsyncIterable<{ type: string; text?: string }>
}

interface CtxLike {
  get?: (name: string) => unknown
}

/** First sentence/line of a model reply, quotes and markdown stripped, capped for speech. */
export function cleanSpoken(text: string): string {
  let t = String(text ?? '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/[*_`#>]/g, '')
    .trim()
  t = t.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? ''
  t = t.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim()
  if (t.length > 240) t = t.slice(0, 240).replace(/\s+\S*$/, '') + '.'
  return t
}

export function createTalker(config: () => Partial<TalkerConfig> | undefined, ctx?: CtxLike, fetchImpl: typeof fetch = fetch): TalkFn {
  return async (system: string, user: string, opts: TalkOptions = {}): Promise<string | null> => {
    const c: TalkerConfig = { ...TALKER_DEFAULTS, ...(config() ?? {}) }
    if (opts.signal?.aborted) return null
    const base = c.baseUrl.trim().replace(/\/+$/, '')
    if (opts.requireBaseUrl && !base) return null
    const maxTokens = opts.maxTokens ?? c.maxTokens
    const timeoutMs = Math.min(c.timeoutMs, opts.timeoutMs ?? c.timeoutMs)
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(new Error('talker timeout')), Math.max(100, timeoutMs))
    ;(timer as { unref?: () => void }).unref?.()
    const onAbort = (): void => ac.abort(new Error('talker aborted'))
    opts.signal?.addEventListener('abort', onAbort, { once: true })
    const safeUser = redactSecrets(user)
    try {
      let out = ''
      if (base) {
        const headers: Record<string, string> = { 'content-type': 'application/json' }
        if (c.apiKey) headers.authorization = `Bearer ${c.apiKey}`
        const body: Record<string, unknown> = {
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: safeUser },
          ],
          max_tokens: maxTokens,
          temperature: opts.temperature ?? 0.3,
          stream: false,
        }
        if (c.model) body.model = c.model
        if (c.reasoningOff) body.reasoning_effort = 'off'
        if (opts.json) body.response_format = { type: 'json_object' }
        const r = await fetchImpl(`${base}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal: ac.signal, redirect: 'error' })
        if (!r.ok) return null
        const j = (await r.json()) as { choices?: { message?: { content?: unknown } }[] }
        const content = j?.choices?.[0]?.message?.content
        out = typeof content === 'string' ? content : ''
      } else {
        const llm = ctx?.get?.('llm') as LlmLike | undefined
        const sel = (ctx?.get?.('agentDefaultModel') as { currentSelection?: () => { provider: string; model: string } | undefined } | undefined)?.currentSelection?.()
        if (!llm || typeof llm.stream !== 'function' || !sel?.provider || !sel?.model) return null
        for await (const chunk of llm.stream({
          provider: sel.provider,
          model: sel.model,
          system,
          maxTokens,
          signal: ac.signal,
          messages: [{ role: 'user', content: [{ type: 'text', text: safeUser }] }],
        })) {
          if (chunk && chunk.type === 'text-delta' && typeof chunk.text === 'string') out += chunk.text
          if (out.length > 1000) break
        }
      }
      if (opts.raw) return out.replace(/<think>[\s\S]*?<\/think>/gi, '').trim() || null
      const spoken = cleanSpoken(out)
      return spoken || null
    } catch (e) {
      if (!opts.signal?.aborted) console.warn(`[dsh-voice-mode] talker failed: ${redactSecrets(e)}`)
      return null
    } finally {
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onAbort)
    }
  }
}

/**
 * Ask the talker with a hard deadline; resolve to the talker sentence or the template fallback.
 * The deadline also guards a talker implementation that ignores its own abort signal.
 */
export function talkOrFallback(talk: TalkFn | undefined, system: string, user: string, fallback: string, timeoutMs: number): Promise<string> {
  if (!talk) return Promise.resolve(fallback)
  return new Promise<string>((resolve) => {
    let done = false
    const finish = (text: string | null): void => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(text && text.trim() ? text.trim() : fallback)
    }
    const timer = setTimeout(() => finish(null), Math.max(100, timeoutMs))
    ;(timer as { unref?: () => void }).unref?.()
    talk(system, user).then(finish, () => finish(null))
  })
}

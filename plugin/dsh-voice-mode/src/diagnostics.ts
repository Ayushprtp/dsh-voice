/**
 * Maya patch B3: Diagnostics payload shape + redaction (browser-safe; shared by the host route and the
 * Settings → Advanced → Diagnostics section).
 *
 * Redaction (applied on the host before the JSON leaves, and again in the browser before "Copy diagnostics"):
 *   - every string goes through `redactSecrets` (keys, bearer tokens, URL credentials/query, vendor prefixes);
 *   - URLs additionally lose credentials, query strings and fragments;
 *   - values under secret-like keys (key, token, secret, password, authorization, cookie) become "[redacted]";
 *   - string/object values under transcript-like keys (…text, …transcript, …heard, …sent, …caption, …prompt,
 *     …partial, …utterance, …message, …content, …draft, …preview, …question, …answer) become "[redacted]" —
 *     diagnostics never carry what the user said (numbers and booleans, e.g. counts, are kept);
 *   - the home directory is shortened to "~".
 */
import { redactSecrets } from '@voice-mode/core'

/** Optional stats provider (policy / audit / router agents plug in here; read-only). */
export interface DiagnosticsProvider {
  name: string
  snapshot(): Record<string, unknown>
}

export interface DiagnosticsPayload {
  generatedAt: string
  plugin: { name: string; version: string | null; buildTag: string }
  runtime: { node: string; dsh: string | null; platform: string }
  /** ServiceHealth.snapshot() (B4). */
  services: unknown
  /** P1-5 latency summary: p50/p95 per stage (durations only). */
  latency: unknown
  /** Local model cache: which models are downloaded. */
  models: unknown
  /** Optional providers' snapshots (e.g. policy decision counts). */
  providers: Record<string, unknown>
}

const SECRET_KEY = /(^|_|-)?(api[-_]?key|apikey|key|token|secret|password|passwd|authorization|auth|cookie|bearer)s?$/i
/** Key name ends with a transcript-like word (camelCase too: lastHeard, sentText, finalTranscript). */
const TEXT_KEY = /(text|texts|transcript|transcripts|heard|sent|caption|captions|prompt|prompts|partial|partials|utterance|utterances|message|messages|content|draft|drafts|preview|said|question|questions|answer|answers)$/i
export const REDACTED = '[redacted]'

/** Strip credentials, query and fragment from every URL inside a string. */
export function stripUrlParts(s: string): string {
  return s.replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^\s"'<>]*)/gi, (_m, scheme: string, rest: string) => {
    let r = rest.replace(/^[^/@\s]*@/, '')
    const cut = r.search(/[?#]/)
    if (cut >= 0) r = r.slice(0, cut)
    return scheme + r
  })
}

export function redactDiagnosticString(s: string, home?: string): string {
  let out = redactSecrets(stripUrlParts(s))
  if (home && home.length > 1) out = out.split(home).join('~')
  return out
}

/** Deep copy with redaction (see file header). Depth/size bounded so a provider cannot blow it up. */
export function redactDiagnostics<T>(value: T, home?: string): T {
  const walk = (v: unknown, depth: number): unknown => {
    if (depth > 8) return '[depth]'
    if (typeof v === 'string') return redactDiagnosticString(v, home)
    if (typeof v === 'number' || typeof v === 'boolean' || v === null || v === undefined) return v
    if (typeof v === 'bigint') return String(v)
    if (Array.isArray(v)) return v.slice(0, 200).map((x) => walk(x, depth + 1))
    if (typeof v === 'object') {
      const out: Record<string, unknown> = {}
      let n = 0
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        if (++n > 200) break
        if (SECRET_KEY.test(k) && typeof x !== 'boolean' && typeof x !== 'number') out[k] = x === '' || x === null || x === undefined ? x : REDACTED
        else if (TEXT_KEY.test(k) && typeof x !== 'boolean' && typeof x !== 'number' && x !== null && x !== undefined) out[k] = REDACTED
        else out[k] = walk(x, depth + 1)
      }
      return out
    }
    return undefined
  }
  return walk(value, 0) as T
}

type Pct = { n?: number; p50?: number | null; p95?: number | null }

function ms(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v)} ms` : '-'
}

/** Markdown summary + the redacted JSON (what "Copy diagnostics" puts on the clipboard). */
export function diagnosticsMarkdown(raw: DiagnosticsPayload, home?: string): string {
  const d = redactDiagnostics(raw, home)
  const lines: string[] = []
  lines.push('## dsh-voice-mode diagnostics')
  lines.push('')
  lines.push(`- generated: ${d.generatedAt}`)
  lines.push(`- plugin: ${d.plugin?.name ?? 'dsh-voice-mode'} ${d.plugin?.version ?? '?'} (build ${d.plugin?.buildTag ?? '?'})`)
  lines.push(`- node: ${d.runtime?.node ?? '?'} · dsh: ${d.runtime?.dsh ?? 'unknown'} · ${d.runtime?.platform ?? ''}`)
  const svc = d.services as { active?: boolean; services?: Record<string, { state?: string; consecutiveFailures?: number; trips?: number; lastError?: string | null }> } | null
  if (svc && svc.services) {
    lines.push('')
    lines.push(`### Services (breaker ${svc.active ? 'on' : 'off'})`)
    lines.push('')
    lines.push('| service | state | fails in a row | trips | last error |')
    lines.push('|---|---|---|---|---|')
    for (const [name, s] of Object.entries(svc.services)) {
      lines.push(`| ${name} | ${s.state ?? '?'} | ${s.consecutiveFailures ?? 0} | ${s.trips ?? 0} | ${(s.lastError ?? '').replace(/\|/g, '/')} |`)
    }
  }
  const lat = d.latency as { summary?: { turns?: number; stages?: Record<string, { all?: Pct }> }; remoteAsrCalls?: Pct } | null
  if (lat && lat.summary) {
    lines.push('')
    lines.push(`### Latency (${lat.summary.turns ?? 0} turns)`)
    lines.push('')
    lines.push('| stage | n | p50 | p95 |')
    lines.push('|---|---|---|---|')
    for (const [stage, s] of Object.entries(lat.summary.stages ?? {})) {
      lines.push(`| ${stage} | ${s.all?.n ?? 0} | ${ms(s.all?.p50)} | ${ms(s.all?.p95)} |`)
    }
    if (lat.remoteAsrCalls) lines.push(`| remote ASR calls | ${lat.remoteAsrCalls.n ?? 0} | ${ms(lat.remoteAsrCalls.p50)} | ${ms(lat.remoteAsrCalls.p95)} |`)
  }
  lines.push('')
  lines.push('```json')
  lines.push(JSON.stringify(d, null, 2))
  lines.push('```')
  return lines.join('\n')
}

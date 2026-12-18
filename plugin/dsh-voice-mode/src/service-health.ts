/**
 * Maya patch B4: circuit breaker + health checks for the remote voice services.
 *
 * Services: 'maya-stt' (remote ASR), 'maya-tts-http' (openai-engine `/audio/speech`), 'maya-tts-ws'
 * (Maya WebSocket stream), 'talker' (optional OpenAI-compatible talker LLM).
 *
 * - Every call site reports each real request with `report(service, ok, error?)`.
 * - `failuresToTrip` consecutive failures (default 3) mark the service DOWN for `downForMs` (default 30 s).
 *   While down, `isDown(service)` is true and the call sites skip the remote call at once: ASR follows
 *   `remoteAsr.onFailure` (drop / local) without waiting for a timeout, TTS uses the configured local fallback
 *   (openai-engine fallback chain) or the HTTP path (WebSocket down).
 * - ONE spoken notice per outage per notice group ('maya' = STT + both TTS paths; the talker is silent: its
 *   callers already speak a template on failure). The P0-1 failure-streak notice of the remote ASR path claims
 *   the same slot (`claimNotice`), so a Maya outage is announced once, not once per path.
 * - Background probe (cheap: the 0.5 s silence probe for STT, GET /voices for TTS, GET /models for the talker)
 *   with jitter, only while a voice session is active and only when the breaker is active. A probe success
 *   recovers the service (optional short recovery notice). Without a probe (or without an active session) the
 *   service becomes half-open after `downForMs`: the next real request is let through, a failure trips it again
 *   (no second notice), a success recovers it.
 * - Rule 2: `active()` false (no remote service configured) = every method is a no-op: `isDown` is false,
 *   reports are ignored, no timers, no probes, no notices.
 *
 * No Node-only imports: the type is shared with the Diagnostics view.
 */
import { HEALTH_NOTICES, type NoticeLang } from './health-lines.ts'

export type ServiceName = 'maya-stt' | 'maya-tts-http' | 'maya-tts-ws' | 'talker'
export const SERVICE_NAMES: readonly ServiceName[] = ['maya-stt', 'maya-tts-http', 'maya-tts-ws', 'talker']

export type NoticeGroup = 'maya' | 'talker'
const GROUP_OF: Readonly<Record<ServiceName, NoticeGroup>> = {
  'maya-stt': 'maya',
  'maya-tts-http': 'maya',
  'maya-tts-ws': 'maya',
  talker: 'talker',
}
/** Groups that speak (the talker's callers already fall back to a template silently). */
const SPOKEN_GROUPS: ReadonlySet<NoticeGroup> = new Set<NoticeGroup>(['maya'])

export interface ServiceHealthConfig {
  /** 'auto' = on only when remote ASR is effectively configured (Rule 2). */
  enabled: boolean | 'auto'
  failuresToTrip: number
  downForMs: number
  /** Background probe while down (only while a voice session is active). */
  probe: boolean
  /** Speak a short line when Maya is back (only after a spoken outage notice). */
  recoveryNotice: boolean
}

export const SERVICE_HEALTH_DEFAULTS: ServiceHealthConfig = {
  enabled: 'auto',
  failuresToTrip: 3,
  downForMs: 30000,
  probe: true,
  recoveryNotice: true,
}

export type ServiceState = 'up' | 'down' | 'half-open'

export interface ServiceSnapshot {
  state: ServiceState
  consecutiveFailures: number
  /** Total reports since start (ok / failed). */
  ok: number
  failed: number
  trips: number
  /** ms left while down (0 otherwise). */
  downForMs: number
  lastOkAt: string | null
  lastErrorAt: string | null
  /** Short, redacted error text (no URLs with credentials, no keys). */
  lastError: string | null
  probes: { ok: number; failed: number }
}

export interface ServiceHealthSnapshot {
  active: boolean
  config: { failuresToTrip: number; downForMs: number; probe: boolean; recoveryNotice: boolean }
  services: Record<ServiceName, ServiceSnapshot>
}

/** A probe: resolves true when the service answers. Gets an abort signal (probe timeout / dispose). */
export type ServiceProbe = (signal: AbortSignal) => Promise<boolean>

export interface ServiceHealthOptions {
  config: () => Partial<ServiceHealthConfig> | undefined
  /** Remote services configured (the `enabled: 'auto'` input). */
  remoteConfigured: () => boolean
  /** A voice session is active (probes run only then). */
  sessionActive?: () => boolean
  /** Probe for a service, or null when it has no cheap probe / is not configured. */
  probeFor?: (service: ServiceName) => ServiceProbe | null
  /** Outage notice (once per outage per spoken group). `kind` = what tripped first. */
  onOutage?: (group: NoticeGroup, kind: 'stt' | 'tts') => void
  /** Recovery notice (only after a spoken outage notice, and only with `recoveryNotice`). */
  onRecovered?: (group: NoticeGroup) => void
  /** Error text cleaner (host passes redactSecrets); always followed by `scrubErrorText`. */
  redact?: (text: string) => string
  now?: () => number
  random?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (t: unknown) => void
  probeTimeoutMs?: number
}

interface ServiceEntry {
  state: ServiceState
  consecutive: number
  ok: number
  failed: number
  trips: number
  downUntil: number
  lastOkAt: number
  lastErrorAt: number
  lastError: string | null
  probeOk: number
  probeFailed: number
  probeTimer: unknown
  probeAbort: AbortController | null
}

interface Episode {
  open: boolean
  noticeSpoken: boolean
  tripped: boolean
}

/** Error → short text without URL credentials, query strings or bearer tokens (diagnostics + logs). */
export function scrubErrorText(text: string): string {
  return String(text ?? '')
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]*@/gi, '$1')
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s?#]*)[?#][^\s]*/gi, '$1')
    .replace(/\b(bearer)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)
}

function errorText(e: unknown): string {
  if (e === undefined || e === null) return 'failed'
  if (typeof e === 'string') return e
  const err = e as { code?: unknown; message?: unknown; name?: unknown }
  const code = typeof err.code === 'string' ? err.code : ''
  const msg = typeof err.message === 'string' ? err.message : String(e)
  return code && !msg.includes(code) ? `${code}: ${msg}` : msg
}

function clampInt(v: unknown, min: number, max: number, dflt: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : dflt
  return Math.min(max, Math.max(min, n))
}

export function resolveServiceHealthConfig(raw: Partial<ServiceHealthConfig> | undefined): ServiceHealthConfig {
  const c = raw ?? {}
  return {
    enabled: c.enabled === true || c.enabled === false ? c.enabled : 'auto',
    failuresToTrip: clampInt(c.failuresToTrip, 1, 20, SERVICE_HEALTH_DEFAULTS.failuresToTrip),
    downForMs: clampInt(c.downForMs, 1000, 600000, SERVICE_HEALTH_DEFAULTS.downForMs),
    probe: c.probe !== false,
    recoveryNotice: c.recoveryNotice !== false,
  }
}

export class ServiceHealth {
  private readonly o: ServiceHealthOptions
  private readonly now: () => number
  private readonly random: () => number
  private readonly setTimer: (fn: () => void, ms: number) => unknown
  private readonly clearTimer: (t: unknown) => void
  private readonly entries = new Map<ServiceName, ServiceEntry>()
  private readonly episodes = new Map<NoticeGroup, Episode>()
  private disposed = false

  constructor(options: ServiceHealthOptions) {
    this.o = options
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
    this.setTimer =
      options.setTimer ??
      ((fn, ms) => {
        const t = setTimeout(fn, ms)
        ;(t as { unref?: () => void }).unref?.()
        return t
      })
    this.clearTimer = options.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>))
    for (const s of SERVICE_NAMES) this.entries.set(s, ServiceHealth.freshEntry())
  }

  private static freshEntry(): ServiceEntry {
    return {
      state: 'up',
      consecutive: 0,
      ok: 0,
      failed: 0,
      trips: 0,
      downUntil: 0,
      lastOkAt: 0,
      lastErrorAt: 0,
      lastError: null,
      probeOk: 0,
      probeFailed: 0,
      probeTimer: null,
      probeAbort: null,
    }
  }

  cfg(): ServiceHealthConfig {
    return resolveServiceHealthConfig(this.o.config())
  }

  /** Breaker on? `enabled: true`, or 'auto' with remote services configured. Never on after dispose. */
  active(): boolean {
    if (this.disposed) return false
    const e = this.cfg().enabled
    if (e === false) return false
    try {
      return e === true || this.o.remoteConfigured()
    } catch {
      return false
    }
  }

  private entry(service: ServiceName): ServiceEntry | undefined {
    return this.entries.get(service)
  }

  private episode(group: NoticeGroup): Episode {
    let ep = this.episodes.get(group)
    if (!ep) {
      ep = { open: false, noticeSpoken: false, tripped: false }
      this.episodes.set(group, ep)
    }
    return ep
  }

  /** Report one real request. `ok` false = failure (callers must NOT report aborts / barge-ins). */
  report(service: ServiceName, ok: boolean, error?: unknown): void {
    if (!this.active()) return
    const e = this.entry(service)
    if (!e) return
    const now = this.now()
    if (ok) {
      e.ok++
      e.lastOkAt = now
      e.consecutive = 0
      if (e.state !== 'up') this.recover(service, e)
      else this.maybeCloseEpisode(GROUP_OF[service])
      return
    }
    e.failed++
    e.consecutive++
    e.lastErrorAt = now
    e.lastError = this.cleanError(error)
    const ep = this.episode(GROUP_OF[service])
    ep.open = true
    const cfg = this.cfg()
    if (e.state === 'up' && e.consecutive >= cfg.failuresToTrip) {
      this.trip(service, e, cfg)
    } else if (e.state !== 'up' && now >= e.downUntil) {
      // half-open trial failed: down again, same outage (no new notice)
      e.state = 'down'
      e.downUntil = now + cfg.downForMs
      this.scheduleProbe(service, e, cfg)
    }
  }

  private cleanError(error: unknown): string {
    let t = errorText(error)
    try {
      if (this.o.redact) t = this.o.redact(t)
    } catch {
      // keep the unredacted-by-host text; scrubErrorText still strips URL credentials / bearer tokens
    }
    return scrubErrorText(t)
  }

  private trip(service: ServiceName, e: ServiceEntry, cfg: ServiceHealthConfig): void {
    e.state = 'down'
    e.trips++
    e.downUntil = this.now() + cfg.downForMs
    const group = GROUP_OF[service]
    const ep = this.episode(group)
    ep.open = true
    ep.tripped = true
    if (SPOKEN_GROUPS.has(group) && !ep.noticeSpoken) {
      ep.noticeSpoken = true
      try {
        this.o.onOutage?.(group, service === 'maya-stt' ? 'stt' : 'tts')
      } catch {
        // a notice must never break the caller
      }
    }
    this.scheduleProbe(service, e, cfg)
  }

  private recover(service: ServiceName, e: ServiceEntry): void {
    e.state = 'up'
    e.consecutive = 0
    e.downUntil = 0
    this.cancelProbe(e)
    this.maybeCloseEpisode(GROUP_OF[service])
  }

  /** An episode ends when no service of the group is failing; recovery notice if an outage was announced. */
  private maybeCloseEpisode(group: NoticeGroup): void {
    const ep = this.episodes.get(group)
    if (!ep || !ep.open) return
    for (const s of SERVICE_NAMES) {
      if (GROUP_OF[s] !== group) continue
      const e = this.entries.get(s)
      if (e && (e.state !== 'up' || e.consecutive > 0)) return
    }
    const announce = ep.tripped && ep.noticeSpoken && this.cfg().recoveryNotice && SPOKEN_GROUPS.has(group)
    ep.open = false
    ep.noticeSpoken = false
    ep.tripped = false
    if (announce) {
      try {
        this.o.onRecovered?.(group)
      } catch {
        // ignore
      }
    }
  }

  /**
   * Claim the one spoken notice of the current outage of the service's group (the P0-1 remote ASR streak
   * notice calls this). Returns true once per outage; when the breaker is inactive it always returns true
   * (upstream/P0-1 behaviour unchanged).
   */
  claimNotice(service: ServiceName): boolean {
    if (!this.active()) return true
    const ep = this.episode(GROUP_OF[service])
    ep.open = true
    if (ep.noticeSpoken) return false
    ep.noticeSpoken = true
    return true
  }

  /** Down now (skip the remote call)? Half-open (down time over) = false: the next request is a trial. */
  isDown(service: ServiceName): boolean {
    if (!this.active()) return false
    const e = this.entry(service)
    if (!e || e.state === 'up') return false
    if (this.now() < e.downUntil) return true
    e.state = 'half-open'
    return false
  }

  /** Port for one service (what engines take: no service names inside them). */
  port(service: ServiceName): HealthPort {
    return {
      isDown: () => this.isDown(service),
      report: (ok, error) => this.report(service, ok, error),
    }
  }

  private scheduleProbe(service: ServiceName, e: ServiceEntry, cfg: ServiceHealthConfig): void {
    this.cancelProbe(e)
    if (!cfg.probe || !this.o.probeFor) return
    // Probe before the down time ends (50–90 % of it, jittered) so a recovered service is back without a trial.
    const delay = Math.max(250, Math.round(cfg.downForMs * (0.5 + 0.4 * this.random())))
    e.probeTimer = this.setTimer(() => {
      e.probeTimer = null
      void this.runProbe(service, e)
    }, delay)
  }

  private cancelProbe(e: ServiceEntry): void {
    if (e.probeTimer !== null) this.clearTimer(e.probeTimer)
    e.probeTimer = null
    if (e.probeAbort) e.probeAbort.abort()
    e.probeAbort = null
  }

  private async runProbe(service: ServiceName, e: ServiceEntry): Promise<void> {
    if (!this.active() || e.state === 'up') return
    // Only while a voice session is active; otherwise the down time lapses into half-open.
    let session = false
    try {
      session = this.o.sessionActive ? this.o.sessionActive() : true
    } catch {
      session = false
    }
    if (!session) return
    let probe: ServiceProbe | null = null
    try {
      probe = this.o.probeFor?.(service) ?? null
    } catch {
      probe = null
    }
    if (!probe) return
    const ac = new AbortController()
    e.probeAbort = ac
    const timer = this.setTimer(() => ac.abort(new Error('probe timeout')), this.o.probeTimeoutMs ?? 5000)
    let ok = false
    try {
      ok = (await probe(ac.signal)) === true && !ac.signal.aborted
    } catch {
      ok = false
    } finally {
      this.clearTimer(timer)
      if (e.probeAbort === ac) e.probeAbort = null
    }
    if (this.disposed || !this.active() || (e.state as ServiceState) === 'up') return
    if (ok) {
      e.probeOk++
      e.lastOkAt = this.now()
      this.recover(service, e)
      return
    }
    e.probeFailed++
    const cfg = this.cfg()
    e.state = 'down'
    e.downUntil = this.now() + cfg.downForMs
    this.scheduleProbe(service, e, cfg)
  }

  snapshot(): ServiceHealthSnapshot {
    const cfg = this.cfg()
    const now = this.now()
    const iso = (t: number): string | null => (t > 0 ? new Date(t).toISOString() : null)
    const services = {} as Record<ServiceName, ServiceSnapshot>
    for (const s of SERVICE_NAMES) {
      const e = this.entries.get(s)!
      const down = e.state !== 'up' && now < e.downUntil
      services[s] = {
        state: e.state === 'up' ? 'up' : down ? 'down' : 'half-open',
        consecutiveFailures: e.consecutive,
        ok: e.ok,
        failed: e.failed,
        trips: e.trips,
        downForMs: down ? e.downUntil - now : 0,
        lastOkAt: iso(e.lastOkAt),
        lastErrorAt: iso(e.lastErrorAt),
        lastError: e.lastError,
        probes: { ok: e.probeOk, failed: e.probeFailed },
      }
    }
    return {
      active: this.active(),
      config: { failuresToTrip: cfg.failuresToTrip, downForMs: cfg.downForMs, probe: cfg.probe, recoveryNotice: cfg.recoveryNotice },
      services,
    }
  }

  /** Clears probes/timers (plugin unload). */
  dispose(): void {
    this.disposed = true
    for (const e of this.entries.values()) this.cancelProbe(e)
  }
}

/** What an engine needs (no service names inside the engine). */
export interface HealthPort {
  isDown(): boolean
  report(ok: boolean, error?: unknown): void
}

/** Talker wrapper: skip the call while down (null = the caller speaks its template), report the outcome. */
export function healthTalker<A extends unknown[]>(
  talk: (...args: A) => Promise<string | null>,
  health: ServiceHealth,
  remoteTalker: () => boolean,
): (...args: A) => Promise<string | null> {
  return async (...args: A) => {
    const tracked = remoteTalker()
    if (tracked && health.isDown('talker')) return null
    const out = await talk(...args)
    if (tracked) health.report('talker', out !== null, out === null ? 'talker failed or timed out' : undefined)
    return out
  }
}

// --- spoken lines (P0-4 language logic; zh only for Chinese voices) ---

export { HEALTH_NOTICES, type NoticeLang }

/** Chinese voice + no Latin-script final seen (Chinese speaker) → zh; otherwise the P0-4 language. */
export function healthNoticeLang(spoken: 'hinglish' | 'en', chineseVoice: boolean, noLatinFinal: boolean): NoticeLang {
  if (chineseVoice && noLatinFinal) return 'zh'
  return spoken
}

// --- probes (cheap; http(s) only, no redirects, never logged with the key) ---

function joinUrl(base: string, suffix: string): URL {
  const url = new URL(base.trim())
  if (url.protocol === 'ws:') url.protocol = 'http:'
  else if (url.protocol === 'wss:') url.protocol = 'https:'
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('probe URL must be http(s)')
  if (url.username || url.password) throw new Error('probe URL must not include credentials')
  let path = url.pathname.replace(/\/+$/, '')
  for (const tail of ['/tts/stream', '/audio/speech', '/audio/transcriptions', '/chat/completions']) {
    if (path.endsWith(tail)) path = path.slice(0, -tail.length)
  }
  url.pathname = `${path}${suffix}`
  url.search = ''
  url.hash = ''
  return url
}

/**
 * GET `{base}{suffix}` (e.g. `/voices`, `/models`). Up = any HTTP answer below 500 (the server is there; a
 * wrong key shows up again on the next real request). Body is discarded.
 */
export function httpGetProbe(base: string, suffix: string, apiKey?: string, fetchImpl: typeof fetch = fetch): ServiceProbe {
  return async (signal) => {
    const url = joinUrl(base, suffix)
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'error',
      headers: apiKey ? { authorization: `Bearer ${apiKey}` } : undefined,
      signal,
    })
    await res.body?.cancel().catch(() => undefined)
    return res.status < 500
  }
}

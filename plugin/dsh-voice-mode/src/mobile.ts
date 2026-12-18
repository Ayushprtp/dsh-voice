/**
 * Maya patch E1 + E2: browser-side helpers for phones (no React here; DOM objects are injected so tests can fake them).
 *
 * - `micContextProblem`: the page cannot open the microphone because it is not a secure context (plain HTTP on a
 *   LAN / Tailscale address). Browsers allow getUserMedia only on HTTPS or localhost. Returns null on a working
 *   page, so upstream UI never changes there.
 * - `resolveMobile`: effective push-to-talk / wake-lock from the host boot payload (`mobile` key, present only
 *   when the Maya patch is active or the user set a value explicitly) and the device kind.
 * - `createWakeLockKeeper`: Screen Wake Lock while voice mode is on; re-acquired when the tab becomes visible
 *   again (the browser releases it on hide), released on exit, silent no-op when unsupported or refused.
 *
 * Rule 2: with no `mobile` key in /config (Maya fields empty and defaults untouched) nothing here runs.
 */

/** What the host sends in /config. `'touch'` = on for touch / phone devices only (resolved `auto`). */
export type MobileFlag = boolean | 'touch'
export interface MobileBoot {
  pushToTalk: MobileFlag
  wakeLock: MobileFlag
}

/** Config shape (`mobile` block of the plugin config). */
export type MobileSetting = boolean | 'auto'
export interface MobileConfig {
  pushToTalk: MobileSetting
  wakeLock: MobileSetting
}

export const MOBILE_DEFAULTS: MobileConfig = { pushToTalk: 'auto', wakeLock: 'auto' }

/**
 * Host side: what to put into /config. `auto` means "touch devices only, and only with the Maya patch active".
 * Returns null when every flag resolves to off, so the /config payload stays byte-identical to upstream.
 */
export function mobileBootPayload(cfg: Partial<MobileConfig> | undefined, mayaActive: boolean): MobileBoot | null {
  const one = (v: unknown): MobileFlag => (v === true ? true : v === false ? false : mayaActive ? 'touch' : false)
  const out: MobileBoot = { pushToTalk: one(cfg?.pushToTalk ?? 'auto'), wakeLock: one(cfg?.wakeLock ?? 'auto') }
  return out.pushToTalk === false && out.wakeLock === false ? null : out
}

/** Client side: strict parse of the /config `mobile` value (anything unknown = off). */
export function parseMobileBoot(raw: unknown): MobileBoot | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const flag = (v: unknown): MobileFlag => (v === true ? true : v === 'touch' ? 'touch' : false)
  const out = { pushToTalk: flag(r.pushToTalk), wakeLock: flag(r.wakeLock) }
  return out.pushToTalk === false && out.wakeLock === false ? undefined : out
}

export interface DeviceEnv {
  /** `matchMedia('(pointer: coarse)').matches` */
  coarsePointer?: boolean
  /** `navigator.maxTouchPoints` */
  maxTouchPoints?: number
  /** `navigator.userAgent` */
  userAgent?: string
}

/** Touch-first device (phone / tablet). A laptop with a touch screen but a fine pointer does not count. */
export function isTouchDevice(env: DeviceEnv): boolean {
  if (env.coarsePointer === true && (env.maxTouchPoints ?? 0) > 0) return true
  return /Android|iPhone|iPad|iPod|Mobile/i.test(env.userAgent ?? '') && (env.maxTouchPoints ?? 0) > 0
}

export function readDeviceEnv(): DeviceEnv {
  const g = globalThis as { navigator?: Navigator; matchMedia?: (q: string) => { matches: boolean } }
  let coarse = false
  try {
    coarse = g.matchMedia?.('(pointer: coarse)').matches === true
  } catch {
    coarse = false
  }
  return { coarsePointer: coarse, maxTouchPoints: g.navigator?.maxTouchPoints ?? 0, userAgent: g.navigator?.userAgent ?? '' }
}

let touchCache: boolean | undefined
/** Device kind read once per page (it does not change while the page is open). */
export function touchDeviceOnce(): boolean {
  if (touchCache === undefined) touchCache = isTouchDevice(readDeviceEnv())
  return touchCache
}

export function resolveMobile(boot: MobileBoot | undefined, touch: boolean): { pushToTalk: boolean; wakeLock: boolean } {
  const on = (f: MobileFlag | undefined): boolean => f === true || (f === 'touch' && touch)
  return { pushToTalk: on(boot?.pushToTalk), wakeLock: on(boot?.wakeLock) }
}

/* ------------------------------------------------------------------------------------------------
 * E1: secure-context check
 * ---------------------------------------------------------------------------------------------- */

export interface PageEnv {
  isSecureContext?: boolean
  hostname?: string
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

/**
 * 'insecure' = plain HTTP on a non-local address (the browser hides getUserMedia there).
 * null = fine, or cannot tell (never warn on a guess).
 */
export function micContextProblem(env: PageEnv): 'insecure' | null {
  const host = String(env.hostname ?? '').toLowerCase()
  if (LOCAL_HOSTS.has(host) || host.endsWith('.localhost')) return null
  if (env.isSecureContext === false) return 'insecure'
  return null
}

export function readPageEnv(): PageEnv {
  const g = globalThis as { isSecureContext?: boolean; location?: { hostname?: string } }
  return {
    isSecureContext: typeof g.isSecureContext === 'boolean' ? g.isSecureContext : undefined,
    hostname: g.location?.hostname ?? '',
  }
}

/* ------------------------------------------------------------------------------------------------
 * E2: Screen Wake Lock
 * ---------------------------------------------------------------------------------------------- */

interface SentinelLike {
  released?: boolean
  release(): Promise<void>
  addEventListener?(type: 'release', fn: () => void): void
}
interface WakeLockApi {
  request(type: 'screen'): Promise<SentinelLike>
}
export interface WakeLockEnv {
  wakeLock?: WakeLockApi
  document?: {
    visibilityState?: string
    addEventListener(type: 'visibilitychange', fn: () => void): void
    removeEventListener(type: 'visibilitychange', fn: () => void): void
  }
}

export interface WakeLockKeeper {
  start(): void
  stop(): void
  /** true while a lock is held (for tests / diagnostics). */
  held(): boolean
  supported: boolean
}

export function createWakeLockKeeper(env: WakeLockEnv, onError?: (e: unknown) => void): WakeLockKeeper {
  const api = env.wakeLock
  const doc = env.document
  let wanted = false
  let sentinel: SentinelLike | null = null
  let pending = false

  const acquire = (): void => {
    if (!api || !wanted || pending || (sentinel && !sentinel.released)) return
    if (doc && doc.visibilityState && doc.visibilityState !== 'visible') return
    pending = true
    api.request('screen').then(
      (s) => {
        pending = false
        if (!wanted) {
          void s.release().catch(() => {})
          return
        }
        sentinel = s
        s.addEventListener?.('release', () => {
          if (sentinel === s) sentinel = null
        })
      },
      (e: unknown) => {
        pending = false
        onError?.(e) // NotAllowedError (battery saver, no user activation, policy): keep going without it
      },
    )
  }
  const onVisibility = (): void => {
    if (doc?.visibilityState === 'visible') acquire()
  }

  return {
    supported: !!api,
    start() {
      if (wanted) return
      wanted = true
      doc?.addEventListener('visibilitychange', onVisibility)
      acquire()
    },
    stop() {
      if (!wanted) return
      wanted = false
      doc?.removeEventListener('visibilitychange', onVisibility)
      const s = sentinel
      sentinel = null
      if (s && !s.released) void s.release().catch(() => {})
    },
    held: () => !!sentinel && !sentinel.released,
  }
}

export function readWakeLockEnv(): WakeLockEnv {
  const g = globalThis as { navigator?: { wakeLock?: WakeLockApi }; document?: WakeLockEnv['document'] }
  return { wakeLock: g.navigator?.wakeLock, document: g.document }
}

/* ------------------------------------------------------------------------------------------------
 * E2: push-to-talk pad gesture (pure state machine; the component wires pointer events to it)
 * ---------------------------------------------------------------------------------------------- */

/** Slide up this far while holding = cancel this utterance (same as the mic button). */
export const PTT_CANCEL_SLIDE_PX = 60
/** A press shorter than this sends nothing (accidental tap). */
export const PTT_MIN_HOLD_MS = 250

export type PttAction = 'none' | 'begin' | 'send' | 'cancel'

export interface PttState {
  pointerId: number | null
  startY: number
  startAt: number
}

export function pttInitial(): PttState {
  return { pointerId: null, startY: 0, startAt: 0 }
}

export function pttDown(s: PttState, ev: { pointerId: number; clientY: number; button: number; isPrimary?: boolean }, now: number): PttAction {
  if (s.pointerId !== null) return 'none' // second finger: ignore
  if (ev.button !== 0 || ev.isPrimary === false) return 'none'
  s.pointerId = ev.pointerId
  s.startY = ev.clientY
  s.startAt = now
  return 'begin'
}

export function pttMove(s: PttState, ev: { pointerId: number; clientY: number }): PttAction {
  if (s.pointerId === null || ev.pointerId !== s.pointerId) return 'none'
  if (s.startY - ev.clientY >= PTT_CANCEL_SLIDE_PX) {
    s.pointerId = null
    return 'cancel'
  }
  return 'none'
}

export function pttUp(s: PttState, ev: { pointerId: number }, now: number): PttAction {
  if (s.pointerId === null || ev.pointerId !== s.pointerId) return 'none'
  s.pointerId = null
  return now - s.startAt >= PTT_MIN_HOLD_MS ? 'send' : 'cancel'
}

export function pttCancel(s: PttState): PttAction {
  if (s.pointerId === null) return 'none'
  s.pointerId = null
  return 'cancel'
}

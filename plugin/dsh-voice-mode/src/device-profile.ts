/**
 * Maya patch D2: audio device classification and per-device barge-in floors (browser-safe, no node imports).
 *
 * Why: in an open office, on a laptop speaker or a phone on speaker, the AI's own voice leaks into the mic.
 * Native AEC (`echoCancellation: true`, already requested by asr.ts with NS/AGC off for a linear echo path)
 * removes most of it, but the barge-in detector still sees residual echo. A headset has almost none.
 * So when the device looks like a speaker or a phone, barge-in gets stricter FLOORS:
 *   - echo gate at least 8 dB (speaker) / 9 dB (phone) above the echo floor (default 6 dB);
 *   - at least 3 (speaker) / 4 (phone) consecutive 100 ms speech frames before a barge-in (default 2–3).
 * Floors never lower a stricter user setting. Headset or unknown desktop = no change.
 *
 * The classification is a heuristic on device labels and the user agent: labels are empty before the
 * mic permission is granted, and Android Chrome does not list output devices. Real echo-cancellation
 * behaviour per browser/device is a HUMAN check: docs/maya-aec-checklist.md.
 *
 * Gated on the host side (`deviceTuning.enabled`, 'auto' = only with remoteAsr configured): when off the client
 * receives no flag and nothing here runs (rule 2).
 */

export type DeviceForm = 'mobile' | 'desktop'
export type AudioRoute = 'headset' | 'speaker' | 'unknown'

export interface DeviceProfile {
  form: DeviceForm
  route: AudioRoute
  /** Label the route was decided from ('' when unknown). Diagnostics only; never sent to the host. */
  basis: string
}

export interface DeviceInfoInput {
  userAgent?: string
  /** navigator.userAgentData?.mobile when available. */
  uaMobile?: boolean
  /** Label of the default (or only) audio input. */
  inputLabel?: string
  /** Label of the default audio output (Chrome desktop lists outputs; Android Chrome does not). */
  outputLabel?: string
}

const HEADSET_RE =
  /\b(head ?set|head ?phones?|ear ?phones?|ear ?buds?|airpods|buds\d*|hands-?free|bluetooth|bt|jabra|plantronics|poly|sennheiser|bose|beats|sony wh|wh-\d|wf-\d|hyperx|steelseries|corsair|logitech h\d+|usb headset)\b/i
const SPEAKER_RE = /\b(speakers?|speakerphone|loudspeaker|built-?in|internal|realtek|macbook|laptop|monitor|hdmi|displayport|display audio|tv)\b/i
const MOBILE_UA_RE = /\b(Android|iPhone|iPad|iPod|Mobile|Mobi)\b/

/** Pure classification from labels and the user agent. */
export function classifyDevice(input: DeviceInfoInput): DeviceProfile {
  const ua = input.userAgent ?? ''
  const form: DeviceForm = input.uaMobile === true || (MOBILE_UA_RE.test(ua) && !/\bElectron\//.test(ua)) ? 'mobile' : 'desktop'
  const out = (input.outputLabel ?? '').trim()
  const inp = (input.inputLabel ?? '').trim()
  // The output decides first (what plays is what echoes); then the mic label.
  if (out && HEADSET_RE.test(out)) return { form, route: 'headset', basis: out }
  if (out && SPEAKER_RE.test(out)) return { form, route: 'speaker', basis: out }
  if (inp && HEADSET_RE.test(inp)) return { form, route: 'headset', basis: inp }
  if (inp && SPEAKER_RE.test(inp)) return { form, route: 'speaker', basis: inp }
  return { form, route: 'unknown', basis: '' }
}

export interface BargeInFloors {
  /** Minimum echo gate in dB (asr echoGateDb, 3–12). 0 = no floor. */
  echoGateDb: number
  /** Minimum consecutive 100 ms speech frames before barge-in. 0 = no floor. */
  confirmFrames: number
}

export const BARGE_IN_FLOORS: Readonly<Record<'speaker' | 'mobile', BargeInFloors>> = {
  speaker: { echoGateDb: 8, confirmFrames: 3 },
  mobile: { echoGateDb: 9, confirmFrames: 4 },
}

/** Floors for a profile: headset → none; phone (not headset) → mobile; desktop speaker → speaker; else none. */
export function bargeInFloors(p: DeviceProfile): BargeInFloors {
  if (p.route === 'headset') return { echoGateDb: 0, confirmFrames: 0 }
  if (p.form === 'mobile') return { ...BARGE_IN_FLOORS.mobile }
  if (p.route === 'speaker') return { ...BARGE_IN_FLOORS.speaker }
  return { echoGateDb: 0, confirmFrames: 0 }
}

/** Effective barge-in values: the stricter of the user's setting and the device floor (echo gate capped at 12 dB). */
export function applyBargeInFloors(user: { echoGateDb: number; confirmFrames: number }, floors: BargeInFloors): { echoGateDb: number; confirmFrames: number } {
  return {
    echoGateDb: Math.min(12, Math.max(user.echoGateDb, floors.echoGateDb)),
    confirmFrames: Math.max(user.confirmFrames, floors.confirmFrames),
  }
}

/** Settings / status hint key for a profile (null = nothing to say). */
export function deviceHintKey(p: DeviceProfile): 'deviceHintMobile' | 'deviceHintSpeaker' | 'deviceHintHeadset' | null {
  if (p.route === 'headset') return 'deviceHintHeadset'
  if (p.form === 'mobile') return 'deviceHintMobile'
  if (p.route === 'speaker') return 'deviceHintSpeaker'
  return null
}

interface MediaDeviceLike {
  kind: string
  label: string
  deviceId: string
}
interface NavigatorLike {
  userAgent?: string
  userAgentData?: { mobile?: boolean }
  mediaDevices?: { enumerateDevices?: () => Promise<MediaDeviceLike[]> }
}

/** Default device of a kind: deviceId 'default' (Chrome), else the first with a label. */
function pickDefault(devices: readonly MediaDeviceLike[], kind: string): string {
  const of = devices.filter((d) => d.kind === kind)
  const def = of.find((d) => d.deviceId === 'default') ?? of.find((d) => d.label)
  return def?.label ?? ''
}

/**
 * Read the current device profile from the browser. Never throws and never asks for permission
 * (enumerateDevices only; labels are empty until the mic was granted once). Bounded by `timeoutMs`.
 */
export async function detectDeviceProfile(nav: NavigatorLike | undefined, timeoutMs = 300): Promise<DeviceProfile> {
  const base: DeviceInfoInput = { userAgent: nav?.userAgent ?? '', uaMobile: nav?.userAgentData?.mobile }
  const enumerate = nav?.mediaDevices?.enumerateDevices
  if (typeof enumerate !== 'function') return classifyDevice(base)
  try {
    const devices = await Promise.race([
      enumerate.call(nav!.mediaDevices),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ])
    if (!Array.isArray(devices)) return classifyDevice(base)
    return classifyDevice({ ...base, inputLabel: pickDefault(devices, 'audioinput'), outputLabel: pickDefault(devices, 'audiooutput') })
  } catch {
    return classifyDevice(base)
  }
}

/** Host side: tuning on? Explicit true, or 'auto' (default) with remote ASR configured. */
export function deviceTuningActive(cfg: { enabled?: boolean | 'auto' } | undefined, remoteAsrOn: boolean): boolean {
  const e = cfg?.enabled ?? 'auto'
  return e === true || (e === 'auto' && remoteAsrOn)
}

export interface DeviceTuningConfig {
  enabled: boolean | 'auto'
}

export const DEVICE_TUNING_DEFAULTS: Readonly<DeviceTuningConfig> = Object.freeze({ enabled: 'auto' })

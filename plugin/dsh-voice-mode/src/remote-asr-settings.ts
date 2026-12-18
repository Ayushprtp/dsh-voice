/**
 * Maya patch P0-3: remote ASR in Settings → Voice Mode.
 *
 * Pure helpers shared by the host (index.ts) and the settings card (settings-form.tsx). No Node APIs here.
 *
 * Layering (same model as every other setting): effective value = bundle Config `remoteAsr` (baseline)
 * ⊕ settings overlay (what the user changed in the panel). The panel therefore shows the effective value and
 * a panel change wins over the bundle config. The key is the exception (it is never sent to the browser):
 * an empty `remoteAsrApiKey` falls back to `remoteAsr.apiKey`, like `openaiApiKey` → `openaiTts.apiKey`.
 *
 * Rule 1 (upstream behaviour): with no bundle `remoteAsr.baseUrl` and no panel URL, `effectiveRemoteAsr`
 * returns null and asr-host keeps the original zipformer/SenseVoice path. No new network calls.
 */
import type { RemoteAsrFailurePolicy, RemoteAsrOptions } from './remote-asr.ts'

/** Flat settings keys (VoiceSettingsValue extends this). */
export interface RemoteAsrSettings {
  remoteAsrBaseUrl: string
  remoteAsrModel: string
  remoteAsrLanguage: string
  /** Host-only secret: blanked in GET /settings, never in /config, cleared with `clearSecrets`. */
  remoteAsrApiKey: string
  remoteAsrTimeoutMs: number
  remoteAsrOnFailure: RemoteAsrFailurePolicy
  remoteAsrHidePartials: boolean
  remoteAsrFailureNotice: string
}

/** Platform defaults; identical to the bundle `RemoteAsrConfig` schema defaults (index.ts). */
export const REMOTE_ASR_SETTING_DEFAULTS: RemoteAsrSettings = {
  remoteAsrBaseUrl: '',
  remoteAsrModel: 'maya-transcribe',
  remoteAsrLanguage: '',
  remoteAsrApiKey: '',
  remoteAsrTimeoutMs: 15000,
  remoteAsrOnFailure: 'drop',
  remoteAsrHidePartials: true,
  remoteAsrFailureNotice: 'Speech recognition is unavailable right now.',
}

export const REMOTE_ASR_TIMEOUT_MIN = 1000
export const REMOTE_ASR_TIMEOUT_MAX = 60000

/**
 * Settings-layer URL rule (schema `.pattern`): empty, or http(s)://host[:port][/path][?…] without credentials.
 * Surrounding whitespace is tolerated (the URL is trimmed before use).
 */
export const REMOTE_ASR_URL_PATTERN = /^\s*(?:https?:\/\/[^\s/?#@]+(?:[/?#]\S*)?)?\s*$/i

export type RemoteAsrUrlProblem = 'invalid' | 'scheme' | 'credentials'

/** null = OK (empty counts as OK: it turns remote ASR off). Same rules as `transcriptionsUrl` in remote-asr.ts. */
export function remoteAsrUrlProblem(raw: unknown): RemoteAsrUrlProblem | null {
  if (typeof raw !== 'string') return 'invalid'
  const s = raw.trim()
  if (!s) return null
  let url: URL
  try {
    url = new URL(s)
  } catch {
    return 'invalid'
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'scheme'
  if (url.username || url.password) return 'credentials'
  if (!url.hostname || !REMOTE_ASR_URL_PATTERN.test(s)) return 'invalid'
  return null
}

/** Minimal shape of the bundle `remoteAsr` block (avoids importing index.ts). */
export interface RemoteAsrConfigLike {
  baseUrl?: string
  model?: string
  language?: string
  apiKey?: string
  hidePartials?: boolean
  timeoutMs?: number
  onFailure?: RemoteAsrFailurePolicy
  failureNotice?: string
}

/** Baseline for the settings layer: the bundle config values, except the key (never mirrored into settings). */
export function remoteAsrSettingsFromConfig(cfg: RemoteAsrConfigLike | null | undefined): RemoteAsrSettings {
  const d = REMOTE_ASR_SETTING_DEFAULTS
  const c = cfg ?? {}
  return {
    remoteAsrBaseUrl: typeof c.baseUrl === 'string' ? c.baseUrl : d.remoteAsrBaseUrl,
    remoteAsrModel: typeof c.model === 'string' ? c.model : d.remoteAsrModel,
    remoteAsrLanguage: typeof c.language === 'string' ? c.language : d.remoteAsrLanguage,
    remoteAsrApiKey: '',
    remoteAsrTimeoutMs: typeof c.timeoutMs === 'number' ? c.timeoutMs : d.remoteAsrTimeoutMs,
    remoteAsrOnFailure: c.onFailure === 'local' || c.onFailure === 'drop' ? c.onFailure : d.remoteAsrOnFailure,
    remoteAsrHidePartials: typeof c.hidePartials === 'boolean' ? c.hidePartials : d.remoteAsrHidePartials,
    remoteAsrFailureNotice: typeof c.failureNotice === 'string' ? c.failureNotice : d.remoteAsrFailureNotice,
  }
}

export type EffectiveRemoteAsr = RemoteAsrOptions & { failureNotice: string }

/**
 * Effective remote ASR options: settings value (already config baseline ⊕ overlay) > bundle config > default.
 * Returns null when the effective baseUrl is empty (upstream behaviour). The key: settings key, else config key.
 */
export function effectiveRemoteAsr(
  s: Partial<RemoteAsrSettings> | null | undefined,
  cfg: RemoteAsrConfigLike | null | undefined,
): EffectiveRemoteAsr | null {
  const base = remoteAsrSettingsFromConfig(cfg)
  const v = s ?? {}
  const str = (x: unknown, fb: string): string => (typeof x === 'string' ? x : fb)
  const baseUrl = str(v.remoteAsrBaseUrl, base.remoteAsrBaseUrl).trim()
  if (!baseUrl) return null
  const timeout = typeof v.remoteAsrTimeoutMs === 'number' && Number.isFinite(v.remoteAsrTimeoutMs) ? v.remoteAsrTimeoutMs : base.remoteAsrTimeoutMs
  const key = str(v.remoteAsrApiKey, '').trim() || str(cfg?.apiKey, '').trim()
  return {
    baseUrl,
    model: str(v.remoteAsrModel, base.remoteAsrModel).trim(),
    language: str(v.remoteAsrLanguage, base.remoteAsrLanguage).trim(),
    apiKey: key,
    hidePartials: typeof v.remoteAsrHidePartials === 'boolean' ? v.remoteAsrHidePartials : base.remoteAsrHidePartials,
    timeoutMs: Math.min(REMOTE_ASR_TIMEOUT_MAX, Math.max(REMOTE_ASR_TIMEOUT_MIN, timeout)),
    onFailure: v.remoteAsrOnFailure === 'local' || v.remoteAsrOnFailure === 'drop' ? v.remoteAsrOnFailure : base.remoteAsrOnFailure,
    failureNotice: str(v.remoteAsrFailureNotice, base.remoteAsrFailureNotice),
  }
}

/**
 * Maya patch E5: one-click presets for Settings → Voice Mode (pure; shared by the settings card and tests).
 *
 * A preset only writes settings the panel already owns (`PANEL_PRESET_KEYS`). Host-only keys (YAML: talker,
 * mayaTts, mobile, allowLan, allowedHosts, voicePolicy, …) are never written from the browser: they come back as a
 * checklist with a copyable YAML snippet. Secret keys are never part of a patch.
 *
 *   default       restores upstream behaviour: clears every Maya field the panel owns, Edge TTS, local recogniser
 *   office        Maya STT + Maya TTS on <maya-host>; YAML checklist: Qwen talker, strict voice policy, streaming
 *   offline       office + nothing leaves the LAN: no Edge / cloud TTS, no LLM correction; warns about dsh
 *                 session-log upload and Hugging Face model downloads
 *   remote-phone  office + phone checklist: HTTPS (E1), push-to-talk (E2), allowLan, speaker verification
 */

export type PresetId = 'default' | 'office' | 'offline' | 'remote-phone'
export const PRESET_IDS: readonly PresetId[] = ['default', 'office', 'offline', 'remote-phone']

/** Settings keys a preset may write (all are existing panel fields). */
export const PANEL_PRESET_KEYS = [
  'remoteAsrBaseUrl',
  'remoteAsrModel',
  'remoteAsrLanguage',
  'remoteAsrTimeoutMs',
  'remoteAsrOnFailure',
  'remoteAsrHidePartials',
  'remoteAsrFailureNotice',
  // engine fields before the engine switch, so the engine is rebuilt once with the final URL
  'openaiPreset',
  'openaiBaseUrl',
  'openaiModel',
  'voice',
  'ttsEngine',
  'senseVoice',
  'llmCorrect',
] as const
export type PanelPresetKey = (typeof PANEL_PRESET_KEYS)[number]

/** Never written by a preset (host-only secrets). */
export const SECRET_KEYS = ['remoteAsrApiKey', 'openaiApiKey', 'openaiApiKeys', 'mimoApiKey'] as const

/** Upstream values of the keys a preset touches (index.ts VOICE_SETTINGS_DEFAULTS + REMOTE_ASR_SETTING_DEFAULTS). */
export const UPSTREAM_VALUES: Record<PanelPresetKey, unknown> = {
  remoteAsrBaseUrl: '',
  remoteAsrModel: 'maya-transcribe',
  remoteAsrLanguage: '',
  remoteAsrTimeoutMs: 15000,
  remoteAsrOnFailure: 'drop',
  remoteAsrHidePartials: true,
  remoteAsrFailureNotice: 'Speech recognition is unavailable right now.',
  ttsEngine: 'edge',
  openaiPreset: '',
  openaiBaseUrl: '',
  openaiModel: '',
  voice: 'zh-CN-XiaoxiaoNeural',
  senseVoice: true,
  llmCorrect: false,
}

export const MAYA_PORTS = { stt: 8201, tts: 8202, llm: 8091 } as const
export const MAYA_DEFAULT_VOICE = 'Nivedita'
export const QWEN_MODEL = 'qwen4-35b-a3b'

/** What the browser learns from GET /voice-mode/presets/env (all optional: old hosts answer 404). */
export interface PresetEnv {
  /** dsh web server protocol for this page's host ('unknown' = old dsh without `webServer.protocol`). */
  protocol?: 'http:' | 'https:' | 'unknown'
  /** dsh `session-log-deepseek` plugin: mounted (its upload switch is not visible to plugins), absent, unknown. */
  sessionLog?: 'mounted' | 'absent' | 'unknown'
  allowLan?: boolean
}

export type PresetWarning =
  | 'sessionLogMounted'
  | 'sessionLogUnknown'
  | 'modelDownloads'
  | 'agentModel'
  | 'notHttps'
  | 'protocolUnknown'
  | 'allowLanOff'

export interface ChecklistItem {
  /** strings.ts key of the label */
  label: string
  /** YAML lines for the dsh profile (copyable); empty = an action, not a YAML change */
  yaml: string
}

export interface PresetPlan {
  id: PresetId
  patch: Partial<Record<PanelPresetKey, unknown>>
  checklist: ChecklistItem[]
  warnings: PresetWarning[]
}

/** Host part the user types once: name or IP, optional port-less; no scheme, path or credentials. */
export function normalizeMayaHost(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let s = raw.trim()
  if (!s) return null
  // tolerate a pasted URL: keep only its host
  if (/^[a-z]+:\/\//i.test(s)) {
    try {
      const u = new URL(s)
      if (u.username || u.password) return null
      s = u.hostname
    } catch {
      return null
    }
  }
  s = s.replace(/^\[|\]$/g, '')
  if (/^[0-9a-f:]+$/i.test(s) && s.includes(':')) return `[${s.toLowerCase()}]` // IPv6 literal
  if (!/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i.test(s)) return null
  return s.toLowerCase()
}

/** Host of an existing URL setting (prefill the host field from `remoteAsrBaseUrl`). */
export function hostFromUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return ''
  try {
    const h = new URL(raw.trim()).hostname
    return h
  } catch {
    return ''
  }
}

export function mayaUrls(host: string): { stt: string; tts: string; llm: string } {
  return {
    stt: `http://${host}:${MAYA_PORTS.stt}/v1`,
    tts: `http://${host}:${MAYA_PORTS.tts}/v1`,
    llm: `http://${host}:${MAYA_PORTS.llm}/v1`,
  }
}

function mayaPatch(host: string, current: Record<string, unknown>): Partial<Record<PanelPresetKey, unknown>> {
  const u = mayaUrls(host)
  const voice = typeof current.voice === 'string' && current.ttsEngine === 'openai' && current.voice.trim() ? current.voice : MAYA_DEFAULT_VOICE
  return {
    remoteAsrBaseUrl: u.stt,
    remoteAsrModel: 'maya-transcribe',
    remoteAsrLanguage: '',
    remoteAsrOnFailure: 'drop',
    remoteAsrHidePartials: true,
    ttsEngine: 'openai',
    openaiPreset: '',
    openaiBaseUrl: u.tts,
    openaiModel: 'maya',
    voice,
    senseVoice: false, // Maya does the final transcript; skips the 228 MB SenseVoice download
  }
}

function yamlBlock(lines: string[]): string {
  return lines.join('\n')
}

/**
 * Build the plan for a preset. `host` is required for every preset but `default` (returns null when missing or
 * invalid). `current` = the panel's effective values (to keep a Maya voice the user already picked).
 */
export function planPreset(id: PresetId, rawHost: unknown, current: Record<string, unknown>, env: PresetEnv = {}): PresetPlan | null {
  if (id === 'default') {
    const patch: Partial<Record<PanelPresetKey, unknown>> = {}
    for (const k of PANEL_PRESET_KEYS) patch[k] = UPSTREAM_VALUES[k]
    return {
      id,
      patch,
      checklist: [
        {
          label: 'presetCheckRemoveMayaYaml',
          yaml: yamlBlock([
            '# remove (or empty) these keys in the voice-mode entry, then restart dsh:',
            "remoteAsr: { baseUrl: '' }",
            'mayaTts: { stream: false }',
            "talker: { baseUrl: '', model: '' }",
            'mobile: { pushToTalk: auto, wakeLock: auto }',
          ]),
        },
      ],
      warnings: [],
    }
  }
  const host = normalizeMayaHost(rawHost)
  if (host === null) return null
  const u = mayaUrls(host)
  const patch = mayaPatch(host, current)
  const checklist: ChecklistItem[] = [
    {
      label: 'presetCheckTalker',
      yaml: yamlBlock(['talker:', `  baseUrl: ${u.llm}`, `  model: ${QWEN_MODEL}`, '  reasoningOff: true']),
    },
    { label: 'presetCheckStreaming', yaml: yamlBlock(['mayaTts:', '  stream: true', 'openaiTts:', '  responseFormat: wav']) },
    { label: 'presetCheckVocabulary', yaml: yamlBlock(['asrReplacementPresets: [team-zappian]']) },
    { label: 'presetCheckPolicy', yaml: yamlBlock(['voicePolicy:', '  mode: strict']) },
    { label: 'presetCheckAllowedHosts', yaml: yamlBlock(['allowedHosts:', `  - ${host.replace(/^\[|\]$/g, '')}`]) },
  ]
  const warnings: PresetWarning[] = []
  if (id === 'offline') {
    patch.llmCorrect = false // LLM correction uses the dsh model, which may be a cloud API
    checklist.push({
      label: 'presetCheckOfflineFallback',
      yaml: yamlBlock(['openaiTts:', '  fallback: kokoro      # local fallback, never Edge', 'progressSpeech: { useTalker: false }']),
    })
    checklist.push({
      label: 'presetCheckAgentModel',
      yaml: yamlBlock([`# point the dsh agent model at Qwen on the LAN (OpenAI-compatible): ${u.llm}`, `# model: ${QWEN_MODEL}`]),
    })
    checklist.push({ label: 'presetCheckSessionLog', yaml: '' })
    warnings.push('agentModel', 'modelDownloads')
    if (env.sessionLog === 'mounted') warnings.push('sessionLogMounted')
    else if (env.sessionLog !== 'absent') warnings.push('sessionLogUnknown')
  }
  if (id === 'remote-phone') {
    checklist.push({ label: 'presetCheckHttps', yaml: yamlBlock(['# webserver entry, see docs/maya-https-phones.md', 'tls:', '  certFile: <dir>/server.crt', '  keyFile: <dir>/server.key']) })
    checklist.push({ label: 'presetCheckLan', yaml: yamlBlock(['allowLan: true', 'mobile:', '  pushToTalk: true', '  wakeLock: true']) })
    checklist.push({ label: 'presetCheckSpeaker', yaml: '' })
    if (env.protocol === 'http:') warnings.push('notHttps')
    else if (env.protocol !== 'https:') warnings.push('protocolUnknown')
    if (env.allowLan === false) warnings.push('allowLanOff')
  }
  return { id, patch, checklist, warnings }
}

export interface DiffRow {
  key: PanelPresetKey
  from: unknown
  to: unknown
}

/** Rows that would change (only panel-owned, never secret keys). */
export function diffPlan(plan: PresetPlan, current: Record<string, unknown>): DiffRow[] {
  const rows: DiffRow[] = []
  for (const k of PANEL_PRESET_KEYS) {
    if (!Object.hasOwn(plan.patch, k)) continue
    const to = plan.patch[k]
    const from = current[k]
    if (JSON.stringify(from) !== JSON.stringify(to)) rows.push({ key: k, from, to })
  }
  return rows
}

/** The values to write back for "Undo" (exactly the keys the apply changed). */
export function undoPatch(rows: readonly DiffRow[]): Partial<Record<PanelPresetKey, unknown>> {
  const out: Partial<Record<PanelPresetKey, unknown>> = {}
  for (const r of rows) out[r.key] = r.from === undefined ? UPSTREAM_VALUES[r.key] : r.from
  return out
}

/** Apply rows one by one through the settings scope; stops at the first refused write. */
export async function applyRows(
  set: (field: string, value: unknown) => Promise<unknown> | unknown,
  values: Partial<Record<PanelPresetKey, unknown>>,
): Promise<{ ok: boolean; written: PanelPresetKey[] }> {
  const written: PanelPresetKey[] = []
  for (const k of PANEL_PRESET_KEYS) {
    if (!Object.hasOwn(values, k)) continue
    if ((SECRET_KEYS as readonly string[]).includes(k)) continue
    const r = await Promise.resolve(set(k, values[k]))
    if (r === false) return { ok: false, written }
    written.push(k)
  }
  return { ok: true, written }
}

/** Render a value for the diff table (short, no secrets ever reach here). */
export function showValue(v: unknown): string {
  if (v === undefined) return '—'
  if (typeof v === 'string') return v === '' ? '""' : v
  return JSON.stringify(v)
}

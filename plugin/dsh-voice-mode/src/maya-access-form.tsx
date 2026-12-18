/**
 * Maya patch E1 / E5: settings-card widgets for access from phones.
 *
 * - SecureContextBanner (E1): shown only when the page is plain HTTP on a non-local address, i.e. when the
 *   browser has already blocked the microphone. On localhost / HTTPS it renders nothing (upstream UI unchanged).
 * - VoicePresetsSection (E5): one-click presets (default / office / offline / remote-phone), see voice-presets.ts.
 */
import * as React from 'react'
import { useState } from 'react'
import { t as tr } from './i18n.ts'
import { micContextProblem, readPageEnv } from './mobile.ts'
import {
  PRESET_IDS,
  applyRows,
  diffPlan,
  hostFromUrl,
  normalizeMayaHost,
  planPreset,
  showValue,
  undoPatch,
  type DiffRow,
  type PresetEnv,
  type PresetId,
  type PresetPlan,
  type PresetWarning,
} from './voice-presets.ts'

const warnColor = 'var(--dsw-alias-state-warning-primary, #b26a00)'

export function SecureContextBanner({ env }: { env?: ReturnType<typeof readPageEnv> } = {}): React.ReactElement | null {
  const problem = micContextProblem(env ?? readPageEnv())
  if (problem === null) return null
  return (
    <div
      role="alert"
      data-dshvm="https-warning"
      style={{
        border: `1px solid ${warnColor}`,
        borderRadius: 8,
        padding: '8px 10px',
        margin: '4px 0 8px',
        fontSize: 12,
        lineHeight: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <strong style={{ color: warnColor }}>{tr('httpsWarnTitle')}</strong>
      <span>{tr('httpsWarnBody')}</span>
    </div>
  )
}

/* ------------------------------------------------------------------------------------------------
 * E5: one-click presets (Settings → Voice Mode → Advanced → Presets)
 * ---------------------------------------------------------------------------------------------- */

const HOST_STORAGE_KEY = 'dsh-voice-mode.mayaHost'
const termColor = 'var(--dsw-alias-label-tertiary)'
const errorColor = 'var(--dsw-alias-state-error-primary)'
const okColor = 'var(--dsw-alias-state-success-primary)'

interface ScoreLike {
  set(field: string, value: unknown): Promise<unknown> | unknown
}

function presetName(id: PresetId): string {
  switch (id) {
    case 'default':
      return tr('presetDefault')
    case 'office':
      return tr('presetOffice')
    case 'offline':
      return tr('presetOffline')
    default:
      return tr('presetRemotePhone')
  }
}

function presetDesc(id: PresetId): string {
  switch (id) {
    case 'default':
      return tr('presetDefaultDesc')
    case 'office':
      return tr('presetOfficeDesc')
    case 'offline':
      return tr('presetOfflineDesc')
    default:
      return tr('presetRemotePhoneDesc')
  }
}

function checkLabel(key: string): string {
  switch (key) {
    case 'presetCheckRemoveMayaYaml':
      return tr('presetCheckRemoveMayaYaml')
    case 'presetCheckTalker':
      return tr('presetCheckTalker')
    case 'presetCheckStreaming':
      return tr('presetCheckStreaming')
    case 'presetCheckVocabulary':
      return tr('presetCheckVocabulary')
    case 'presetCheckPolicy':
      return tr('presetCheckPolicy')
    case 'presetCheckAllowedHosts':
      return tr('presetCheckAllowedHosts')
    case 'presetCheckOfflineFallback':
      return tr('presetCheckOfflineFallback')
    case 'presetCheckAgentModel':
      return tr('presetCheckAgentModel')
    case 'presetCheckSessionLog':
      return tr('presetCheckSessionLog')
    case 'presetCheckHttps':
      return tr('presetCheckHttps')
    case 'presetCheckLan':
      return tr('presetCheckLan')
    default:
      return tr('presetCheckSpeaker')
  }
}

function warningText(w: PresetWarning): string {
  switch (w) {
    case 'sessionLogMounted':
      return tr('presetWarnSessionLogMounted')
    case 'sessionLogUnknown':
      return tr('presetWarnSessionLogUnknown')
    case 'modelDownloads':
      return tr('presetWarnModelDownloads')
    case 'agentModel':
      return tr('presetWarnAgentModel')
    case 'notHttps':
      return tr('presetWarnNotHttps')
    case 'protocolUnknown':
      return tr('presetWarnProtocolUnknown')
    default:
      return tr('presetWarnAllowLanOff')
  }
}

function readStoredHost(): string {
  try {
    return globalThis.localStorage?.getItem(HOST_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

function storeHost(host: string): void {
  try {
    globalThis.localStorage?.setItem(HOST_STORAGE_KEY, host)
  } catch {
    // private mode: the host field just starts empty next time
  }
}

async function fetchPresetEnv(): Promise<PresetEnv> {
  try {
    const res = await fetch(`${location.origin}/voice-mode/presets/env`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return {}
    const j = (await res.json()) as PresetEnv
    return j && typeof j === 'object' ? j : {}
  } catch {
    return {}
  }
}

/**
 * Preset picker: choose → preview (diff of panel settings + host checklist + warnings) → apply → one Undo.
 * Only panel-owned keys are written (voice-presets.ts PANEL_PRESET_KEYS); secrets are never touched.
 */
export function VoicePresetsSection({
  score,
  value,
  inputStyle,
}: {
  score: ScoreLike
  value: Record<string, unknown>
  inputStyle: React.CSSProperties
}): React.ReactElement {
  const [host, setHost] = useState<string>(() => readStoredHost() || hostFromUrl(value.remoteAsrBaseUrl))
  const [plan, setPlan] = useState<PresetPlan | null>(null)
  const [rows, setRows] = useState<DiffRow[]>([])
  const [hostInvalid, setHostInvalid] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [undo, setUndo] = useState<DiffRow[] | null>(null)
  const [copied, setCopied] = useState<number | null>(null)

  const preview = async (id: PresetId): Promise<void> => {
    setMsg(null)
    const env = await fetchPresetEnv()
    const p = planPreset(id, host, value, env)
    if (!p) {
      setHostInvalid(true)
      setPlan(null)
      return
    }
    setHostInvalid(false)
    if (id !== 'default') {
      const h = normalizeMayaHost(host)
      if (h) storeHost(h)
    }
    setPlan(p)
    setRows(diffPlan(p, value))
  }

  const apply = async (): Promise<void> => {
    if (!plan || busy) return
    setBusy(true)
    const applied = rows
    const r = await applyRows((f, v) => score.set(f, v), Object.fromEntries(applied.map((x) => [x.key, x.to])))
    setBusy(false)
    const done = applied.filter((x) => r.written.includes(x.key))
    setUndo(done.length > 0 ? done : null)
    setMsg(r.ok ? { ok: true, text: tr('presetApplied').replace('{n}', String(done.length)) } : { ok: false, text: tr('presetFailed') })
    setPlan(null)
    notifyChanged()
  }

  const revert = async (): Promise<void> => {
    if (!undo || busy) return
    setBusy(true)
    const r = await applyRows((f, v) => score.set(f, v), undoPatch(undo))
    setBusy(false)
    setUndo(null)
    setMsg(r.ok ? { ok: true, text: tr('presetUndone') } : { ok: false, text: tr('presetFailed') })
    notifyChanged()
  }

  const copy = (i: number, text: string): void => {
    void globalThis.navigator?.clipboard?.writeText(text).then(
      () => setCopied(i),
      () => setCopied(null),
    )
  }

  const btn: React.CSSProperties = {
    height: 26,
    padding: '0 10px',
    borderRadius: 6,
    border: '1px solid var(--dsw-alias-border-l3)',
    background: 'transparent',
    color: 'var(--dsw-alias-label-secondary)',
    fontSize: 12,
    cursor: 'pointer',
  }

  return (
    <div data-dshvm="presets" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 0 8px', fontSize: 12, lineHeight: '18px' }}>
      <span style={{ color: termColor }}>{tr('presetsIntro')}</span>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span>{tr('presetHostLabel')}</span>
        <input
          style={hostInvalid ? { ...inputStyle, border: `1px solid ${errorColor}` } : inputStyle}
          aria-label={tr('presetHostLabel')}
          aria-invalid={hostInvalid}
          value={host}
          placeholder="<maya-host>"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHost(e.target.value)}
        />
        {hostInvalid && <span style={{ color: errorColor }}>{tr('presetHostInvalid')}</span>}
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {PRESET_IDS.map((id) => (
          <button key={id} type="button" style={btn} title={presetDesc(id)} aria-pressed={plan?.id === id} onClick={() => void preview(id)} data-preset={id}>
            {presetName(id)}
          </button>
        ))}
        {undo && (
          <button type="button" style={btn} onClick={() => void revert()} data-dshvm="preset-undo" disabled={busy}>
            {tr('presetUndo')}
          </button>
        )}
      </div>
      {msg && <span role="status" style={{ color: msg.ok ? okColor : errorColor }}>{msg.text}</span>}
      {plan && (
        <div data-dshvm="preset-preview" style={{ border: '1px solid var(--dsw-alias-border-l3)', borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong>{presetName(plan.id)}</strong>
          <span style={{ color: termColor }}>{presetDesc(plan.id)}</span>
          {plan.warnings.map((w) => (
            <span key={w} role="alert" style={{ color: errorColor }} data-warning={w}>
              {warningText(w)}
            </span>
          ))}
          {rows.length === 0 ? (
            <span>{tr('presetNoChanges')}</span>
          ) : (
            <table style={{ borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', paddingRight: 8 }}>{tr('presetColSetting')}</th>
                  <th style={{ textAlign: 'left', paddingRight: 8 }}>{tr('presetColNow')}</th>
                  <th style={{ textAlign: 'left' }}>{tr('presetColAfter')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} data-key={r.key}>
                    <td style={{ paddingRight: 8 }}>{r.key}</td>
                    <td style={{ paddingRight: 8, color: termColor }}>{showValue(r.from)}</td>
                    <td>{showValue(r.to)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <strong>{tr('presetChecklistTitle')}</strong>
          {plan.checklist.map((c, i) => (
            <div key={c.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>☐ {checkLabel(c.label)}</span>
              {c.yaml && (
                <span style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                  <pre style={{ margin: 0, padding: 6, borderRadius: 6, background: 'var(--dsw-alias-bg-l2, rgba(0,0,0,0.05))', fontSize: 11, flex: 1, whiteSpace: 'pre-wrap' }}>{c.yaml}</pre>
                  <button type="button" style={btn} onClick={() => copy(i, c.yaml)}>
                    {copied === i ? tr('presetCopied') : tr('presetCopy')}
                  </button>
                </span>
              )}
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" style={btn} onClick={() => void apply()} disabled={busy || rows.length === 0} data-dshvm="preset-apply">
              {tr('presetApply')}
            </button>
            <button type="button" style={btn} onClick={() => setPlan(null)}>
              {tr('presetCancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function notifyChanged(): void {
  try {
    window.dispatchEvent(new Event('dshvm-settings-changed'))
  } catch {
    // no window (tests)
  }
}

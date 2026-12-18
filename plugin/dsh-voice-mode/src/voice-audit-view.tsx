/**
 * Maya patch A5: read-only "Voice log" in Settings (shown only when GET /settings carries voiceAudit:true).
 * Reads GET /voice-mode/voice-audit?days=N. A fuller Diagnostics page can reuse the same route.
 */
import * as React from 'react'
import { useState } from 'react'
import { t } from './i18n.ts'

const BASE_PATH = '/voice-mode'

interface Entry {
  t: number
  sessionId: string
  heard: string
  sent: string | null
  action: string
  route?: string
  policy?: string
  reason?: string
}

export function VoiceAuditView(): React.ReactElement {
  const s = {
    open: t('voiceLogOpen'),
    close: t('voiceLogClose'),
    days: t('voiceLogDays'),
    empty: t('voiceLogEmpty'),
    failed: t('voiceLogFailed'),
  }
  const [open, setOpen] = useState(false)
  const [days, setDays] = useState(1)
  const [state, setState] = useState<{ entries: Entry[]; retentionDays: number } | 'loading' | 'error' | null>(null)
  const load = (d: number): void => {
    setState('loading')
    void fetch(`${location.origin}${BASE_PATH}/voice-audit?days=${d}`, { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ entries?: unknown; retentionDays?: unknown }>) : null))
      .then((j) => {
        if (!j || !Array.isArray(j.entries)) return setState('error')
        setState({ entries: j.entries as Entry[], retentionDays: typeof j.retentionDays === 'number' ? j.retentionDays : 14 })
      })
      .catch(() => setState('error'))
  }
  const cell: React.CSSProperties = { padding: '2px 6px', verticalAlign: 'top', borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(0,0,0,0.1))' }
  return (
    <div data-dshvm="voice-audit" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 0 8px' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => {
            const next = !open
            setOpen(next)
            if (next) load(days)
          }}
        >
          {open ? s.close : s.open}
        </button>
        {open && (
          <label style={{ fontSize: 12 }}>
            {s.days}{' '}
            <select
              value={days}
              onChange={(e) => {
                const d = Number(e.target.value) || 1
                setDays(d)
                load(d)
              }}
            >
              {[1, 3, 7, 14].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {open && state === 'error' && <div style={{ fontSize: 12 }}>{s.failed}</div>}
      {open && state !== null && typeof state === 'object' && (
        <>
          <div style={{ fontSize: 11, color: 'var(--dsw-alias-label-tertiary, #57606a)' }}>{t('voiceLogNote', { n: String(state.retentionDays) })}</div>
          {state.entries.length === 0 ? (
            <div style={{ fontSize: 12 }}>{s.empty}</div>
          ) : (
            <div style={{ maxHeight: 320, overflow: 'auto' }}>
              <table style={{ fontSize: 11.5, borderCollapse: 'collapse', width: '100%' }}>
                <tbody>
                  {state.entries.map((e, i) => (
                    <tr key={`${e.t}-${i}`}>
                      <td style={{ ...cell, whiteSpace: 'nowrap' }}>{new Date(e.t).toLocaleString()}</td>
                      <td style={{ ...cell, whiteSpace: 'nowrap', fontWeight: 600 }}>{e.action}</td>
                      <td style={cell}>
                        {e.heard}
                        {e.sent !== null && e.sent !== e.heard ? ` → ${e.sent}` : ''}
                      </td>
                      <td style={{ ...cell, color: 'var(--dsw-alias-label-tertiary, #57606a)' }}>{[e.policy, e.reason].filter(Boolean).join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}

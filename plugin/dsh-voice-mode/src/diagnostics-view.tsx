/**
 * Maya patch B3: Settings → Advanced → Diagnostics (zh + en).
 *
 * Shown only when remote ASR is configured (Rule 2: with every Maya field empty there is no new UI and no
 * request to the route). Reads GET /voice-mode/diagnostics (already redacted by the host) and shows per-service
 * health (B4), latency p50/p95 per stage (P1-5), the local model cache, optional providers' stats and versions.
 * "Copy diagnostics" puts a markdown summary + JSON on the clipboard after a second redaction pass in the
 * browser (secrets, URL credentials / query strings, transcript text).
 */
import * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import { t as tr } from './i18n.ts'
import { diagnosticsMarkdown, type DiagnosticsPayload } from './diagnostics.ts'

const BASE_PATH = '/voice-mode'
const termColor = 'var(--dsw-alias-label-tertiary)'
const errorColor = 'var(--dsw-alias-state-error-primary)'
const okColor = 'var(--dsw-alias-state-success-primary)'

type ServiceRow = { state?: string; consecutiveFailures?: number; trips?: number; lastError?: string | null; downForMs?: number }
type Pct = { n?: number; p50?: number | null; p95?: number | null }
type Loaded = DiagnosticsPayload & { active?: boolean }

const fmtMs = (v: unknown): string => (typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v)} ms` : '-')

function stateText(s: string | undefined): string {
  if (s === 'up') return tr('diagStateUp')
  if (s === 'down') return tr('diagStateDown')
  if (s === 'half-open') return tr('diagStateHalfOpen')
  return s ?? '-'
}

const cell: React.CSSProperties = { padding: '2px 8px 2px 0', fontSize: 12, verticalAlign: 'top' }
const head: React.CSSProperties = { ...cell, color: termColor, fontWeight: 600, textAlign: 'left' }

function SubTitle({ children }: { children: React.ReactNode }): React.ReactElement {
  return <div style={{ fontSize: 12, fontWeight: 600, padding: '8px 0 2px' }}>{children}</div>
}

/** Pure render of a loaded payload (exported for tests). */
export function DiagnosticsBody({ d }: { d: Loaded }): React.ReactElement {
  const svc = d.services as { active?: boolean; services?: Record<string, ServiceRow> } | null
  const lat = d.latency as { summary?: { turns?: number; stages?: Record<string, { all?: Pct }> }; remoteAsrCalls?: Pct } | null
  const models = d.models as {
    asr?: { ready?: boolean }
    vad?: { ready?: boolean }
    sense?: { ready?: boolean; enabled?: boolean }
    tts?: { engine?: string; vits?: boolean; kokoroInt8?: boolean; kokoroFp32?: boolean }
  } | null
  const have = (v: boolean | undefined): React.ReactElement => (
    <span style={{ color: v ? okColor : termColor }}>{v ? tr('diagDownloaded') : tr('diagMissing')}</span>
  )
  return (
    <div data-dshvm-diagnostics="body">
      <SubTitle>{tr('diagServices')}{svc && svc.active === false ? ` · ${tr('diagBreakerOff')}` : ''}</SubTitle>
      <table style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={head}>{tr('diagColService')}</th>
            <th style={head}>{tr('diagColState')}</th>
            <th style={head}>{tr('diagColFails')}</th>
            <th style={head}>{tr('diagColTrips')}</th>
            <th style={head}>{tr('diagColLastError')}</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(svc?.services ?? {}).map(([name, s]) => (
            <tr key={name} data-dshvm-diag-service={name}>
              <td style={cell}>{name}</td>
              <td style={{ ...cell, color: s.state === 'up' ? okColor : errorColor }}>{stateText(s.state)}</td>
              <td style={cell}>{s.consecutiveFailures ?? 0}</td>
              <td style={cell}>{s.trips ?? 0}</td>
              <td style={{ ...cell, color: termColor, wordBreak: 'break-word' }}>{s.lastError ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <SubTitle>{tr('diagLatency').replace('{turns}', String(lat?.summary?.turns ?? 0))}</SubTitle>
      <table style={{ borderCollapse: 'collapse' }}>
        <tbody>
          {Object.entries(lat?.summary?.stages ?? {}).map(([stage, s]) => (
            <tr key={stage}>
              <td style={cell}>{stage}</td>
              <td style={cell}>{fmtMs(s.all?.p50)}</td>
              <td style={cell}>{fmtMs(s.all?.p95)}</td>
              <td style={{ ...cell, color: termColor }}>n={s.all?.n ?? 0}</td>
            </tr>
          ))}
          {lat?.remoteAsrCalls ? (
            <tr>
              <td style={cell}>remoteAsrCalls</td>
              <td style={cell}>{fmtMs(lat.remoteAsrCalls.p50)}</td>
              <td style={cell}>{fmtMs(lat.remoteAsrCalls.p95)}</td>
              <td style={{ ...cell, color: termColor }}>n={lat.remoteAsrCalls.n ?? 0}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <SubTitle>{tr('diagModels')}</SubTitle>
      <table style={{ borderCollapse: 'collapse' }}>
        <tbody>
          <tr><td style={cell}>zipformer2</td><td style={cell}>{have(models?.asr?.ready)}</td></tr>
          <tr><td style={cell}>silero-vad</td><td style={cell}>{have(models?.vad?.ready)}</td></tr>
          <tr><td style={cell}>SenseVoice</td><td style={cell}>{have(models?.sense?.ready)}</td></tr>
          <tr><td style={cell}>VITS</td><td style={cell}>{have(models?.tts?.vits)}</td></tr>
          <tr><td style={cell}>Kokoro int8</td><td style={cell}>{have(models?.tts?.kokoroInt8)}</td></tr>
          <tr><td style={cell}>Kokoro fp32</td><td style={cell}>{have(models?.tts?.kokoroFp32)}</td></tr>
        </tbody>
      </table>
      {Object.keys(d.providers ?? {}).length > 0 ? (
        <>
          <SubTitle>{tr('diagProviders')}</SubTitle>
          {Object.entries(d.providers).map(([name, snap]) => (
            <div key={name} style={{ fontSize: 12 }}>
              <span style={{ fontWeight: 600 }}>{name}</span>
              <span style={{ color: termColor }}> {JSON.stringify(snap)}</span>
            </div>
          ))}
        </>
      ) : null}
      <SubTitle>{tr('diagVersions')}</SubTitle>
      <div style={{ fontSize: 12, color: termColor }}>
        dsh-voice-mode {d.plugin?.version ?? '?'} ({d.plugin?.buildTag ?? '?'}) · Node {d.runtime?.node ?? '?'} · dsh {d.runtime?.dsh ?? '?'} · {d.runtime?.platform ?? ''}
      </div>
    </div>
  )
}

export function DiagnosticsSection({ enabled }: { enabled: boolean }): React.ReactElement | null {
  const [data, setData] = useState<Loaded | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [copy, setCopy] = useState<'' | 'ok' | 'fail'>('')
  const mounted = useRef(true)
  useEffect(
    () => () => {
      mounted.current = false
    },
    [],
  )
  const load = (): void => {
    setState('loading')
    void (async () => {
      try {
        const res = await fetch(location.origin + BASE_PATH + '/diagnostics', { signal: AbortSignal.timeout(10000) })
        const j = (await res.json().catch(() => null)) as Loaded | null
        if (!mounted.current) return
        if (!res.ok || !j) throw new Error('bad response')
        setData(j)
        setState('idle')
      } catch {
        if (mounted.current) setState('error')
      }
    })()
  }
  useEffect(() => {
    if (enabled) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled])
  if (!enabled) return null
  if (data && data.active === false) return null
  const doCopy = (): void => {
    if (!data) return
    const text = diagnosticsMarkdown(data)
    void (async () => {
      try {
        await navigator.clipboard.writeText(text)
        if (mounted.current) setCopy('ok')
      } catch {
        if (mounted.current) setCopy('fail')
      }
    })()
  }
  const btn: React.CSSProperties = {
    font: 'inherit',
    cursor: 'pointer',
    color: 'var(--dsw-alias-label-primary)',
    background: 'var(--dsw-alias-bg-layer-2)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 6,
    padding: '4px 10px',
    fontSize: 12,
    lineHeight: '16px',
  }
  return (
    <div data-dshvm-diagnostics="section" style={{ padding: '4px 0 8px' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" style={btn} onClick={load} disabled={state === 'loading'} data-dshvm-diag-refresh="1">
          {state === 'loading' ? tr('diagLoading') : tr('diagRefresh')}
        </button>
        <button type="button" style={btn} onClick={doCopy} disabled={!data} data-dshvm-diag-copy="1">
          {tr('diagCopy')}
        </button>
        <span role="status" aria-live="polite" style={{ fontSize: 11.5, color: copy === 'fail' || state === 'error' ? errorColor : termColor }}>
          {state === 'error' ? tr('diagUnavailable') : copy === 'ok' ? tr('diagCopied') : copy === 'fail' ? tr('diagCopyFailed') : ''}
        </span>
      </div>
      {data ? <DiagnosticsBody d={data} /> : null}
    </div>
  )
}

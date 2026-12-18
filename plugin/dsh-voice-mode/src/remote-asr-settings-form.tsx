/**
 * Maya patch P0-3: settings-card widgets for remote ASR (the rows themselves live in settings-form.tsx,
 * where the string guards look for `<Row name=…>` / `field=…`).
 *
 * - RemoteAsrUrlField: text input that validates the URL before saving (same rules as the host schema).
 * - RemoteAsrTestButton: POST /voice-mode/remote-asr/test → `{ ok, ms, status, error? }`. The host probes the
 *   SAVED config; this widget sends no URL or key.
 */
import * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import { t as tr, type TKey } from './i18n.ts'
import { remoteAsrUrlProblem } from './remote-asr-settings.ts'

const BASE_PATH = '/voice-mode'

interface ScoreLike {
  set(field: string, value: unknown): Promise<unknown> | unknown
}

const errorColor = 'var(--dsw-alias-state-error-primary)'
const okColor = 'var(--dsw-alias-state-success-primary)'
const termColor = 'var(--dsw-alias-label-tertiary)'

export function RemoteAsrUrlField({
  score,
  field,
  value,
  inputStyle,
  placeholder,
}: {
  score: ScoreLike
  field: string
  value: unknown
  inputStyle: React.CSSProperties
  placeholder?: string
}): React.ReactElement {
  const [draft, setDraft] = useState<string>(String(value ?? ''))
  const [invalid, setInvalid] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setDraft((d) => (d === String(value ?? '') ? d : String(value ?? '')))
    setInvalid(false)
    setFailed(false)
  }, [value])
  const commit = (): void => {
    const next = draft.trim()
    if (remoteAsrUrlProblem(next) !== null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    if (next === String(value ?? '').trim()) return
    void Promise.resolve(score.set(field, next)).then((ok) => setFailed(ok === false))
  }
  const hintId = `${field}-url-hint`
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 3, width: '100%', maxWidth: 420 }}>
      <input
        style={invalid ? { ...inputStyle, border: `1px solid ${errorColor}` } : inputStyle}
        aria-label={tr(`${field}Label` as TKey)}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid || failed ? hintId : undefined}
        type="url"
        inputMode="url"
        spellCheck={false}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => {
          setDraft(e.target.value)
          if (invalid) setInvalid(false)
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
      />
      {invalid || failed ? (
        <span id={hintId} role="status" aria-live="polite" style={{ color: errorColor, fontSize: 11, lineHeight: '14px' }}>
          {invalid ? tr('remoteAsrUrlInvalid') : tr('secretSaveFailed')}
        </span>
      ) : null}
    </span>
  )
}

type ProbeResponse = { ok?: boolean; ms?: number; status?: number; error?: string }

const REASON: Record<string, (r: ProbeResponse) => string> = {
  not_configured: () => tr('remoteAsrTestNotConfigured'),
  invalid_url: () => tr('remoteAsrTestInvalidUrl'),
  http_error: (r) => tr('remoteAsrTestHttp').replace('{status}', String(r.status ?? 0)),
  timeout: () => tr('remoteAsrTestTimeout'),
  refused: () => tr('remoteAsrTestRefused'),
  redirect: () => tr('remoteAsrTestRedirect'),
  bad_response: () => tr('remoteAsrTestBadResponse'),
  rate_limited: () => tr('remoteAsrTestRateLimited'),
  host_not_allowed: () => tr('remoteAsrTestHostNotAllowed'),
}

/** Human text for a probe response (exported for tests). */
export function remoteAsrProbeText(r: ProbeResponse): string {
  if (r.ok) return tr('remoteAsrTestOk').replace('{ms}', String(Math.round(r.ms ?? 0)))
  const reason = (r.error && Object.hasOwn(REASON, r.error) ? REASON[r.error] : () => tr('remoteAsrTestNetwork'))(r)
  return tr('remoteAsrTestFailed').replace('{reason}', reason)
}

export function RemoteAsrTestButton({ disabled = false }: { disabled?: boolean }): React.ReactElement {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ProbeResponse | null>(null)
  const mounted = useRef(true)
  useEffect(
    () => () => {
      mounted.current = false
    },
    [],
  )
  const run = (): void => {
    if (busy) return
    setBusy(true)
    setResult(null)
    void (async () => {
      let r: ProbeResponse
      try {
        const res = await fetch(location.origin + BASE_PATH + '/remote-asr/test', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
          signal: AbortSignal.timeout(70000),
        })
        if (res.status === 429) r = { ok: false, error: 'rate_limited' }
        else r = ((await res.json().catch(() => null)) as ProbeResponse | null) ?? { ok: false, error: 'network' }
      } catch {
        r = { ok: false, error: 'network' }
      }
      if (!mounted.current) return
      setResult(r)
      setBusy(false)
    })()
  }
  return (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={run}
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        data-dshvm-remote-asr-test="1"
        style={{
          font: 'inherit',
          cursor: busy || disabled ? 'default' : 'pointer',
          opacity: busy || disabled ? 0.6 : 1,
          color: 'var(--dsw-alias-label-primary)',
          background: 'var(--dsw-alias-bg-layer-2)',
          border: '1px solid var(--dsw-alias-border-l2)',
          borderRadius: 6,
          padding: '4px 10px',
          fontSize: 12,
          lineHeight: '16px',
        }}
      >
        {busy ? tr('remoteAsrTesting') : tr('remoteAsrTest')}
      </button>
      <span role="status" aria-live="polite" style={{ fontSize: 11.5, color: result ? (result.ok ? okColor : errorColor) : termColor }}>
        {result ? remoteAsrProbeText(result) : ''}
      </span>
    </span>
  )
}

/**
 * Maya patch A1: shows `host_not_allowed` when the SAVED remote ASR host is not in the host-only `allowedHosts`.
 * GET /voice-mode/remote-asr/host-check (no input). Renders nothing for an empty URL (upstream UI unchanged),
 * while checking, or for any other result (Test connection reports those).
 */
export function RemoteAsrHostNotice({ url }: { url: string }): React.ReactElement | null {
  const [notAllowed, setNotAllowed] = useState(false)
  const target = url.trim()
  useEffect(() => {
    setNotAllowed(false)
    if (!target) return
    let live = true
    const timer = setTimeout(() => {
      void fetch(location.origin + BASE_PATH + '/remote-asr/host-check', { signal: AbortSignal.timeout(10000) })
        .then((res) => (res.ok ? res.json() : null))
        .then((j: unknown) => {
          if (live) setNotAllowed((j as { error?: unknown } | null)?.error === 'host_not_allowed')
        })
        .catch(() => undefined)
    }, 300)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [target])
  if (!target || !notAllowed) return null
  return (
    <span role="alert" data-dshvm-remote-asr-host="host_not_allowed" style={{ color: errorColor, fontSize: 11.5, lineHeight: '15px', maxWidth: 420 }}>
      {tr('remoteAsrHostNotAllowed')}
    </span>
  )
}

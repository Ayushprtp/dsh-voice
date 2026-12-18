/**
 * Maya patch A4: Settings → Voice Mode → "Speaker verification".
 *
 * Shown only when the user opted in (speakerVerify.enabled: true), when 'auto' + allowLan suggests it, or when a
 * voiceprint already exists (ground rule 2: nothing new appears for a default install).
 * Enrolment records 3 × 5 s in the browser with the same mic constraints and the same 16 kHz capture worklet as
 * voice mode, sends Int16 PCM to the host once, and keeps nothing: the host stores only the embeddings.
 */
import * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import { t as tr } from './i18n.ts'
import { resampleLinear } from './resample.ts'

declare const __AUDIO_WORKLET__: string

const BASE_PATH = '/voice-mode'
export const ENROLL_SAMPLE_MS = 5000
const RATE = 16000

const errorColor = 'var(--dsw-alias-state-error-primary)'
const okColor = 'var(--dsw-alias-state-success-primary)'
const termColor = 'var(--dsw-alias-label-tertiary)'

export interface SpeakerStatus {
  enabled?: boolean | 'auto'
  active?: boolean
  suggested?: boolean
  visible?: boolean
  enrolled?: boolean
  enrolledAt?: number | null
  threshold?: number
  stats?: { checks?: number; rejects?: number; p95Ms?: number | null }
}

/** Float [-1,1] → Int16-LE → base64 (exported for tests). */
export function floatToPcm16Base64(x: Float32Array): string {
  const bytes = new Uint8Array(x.length * 2)
  const dv = new DataView(bytes.buffer)
  for (let i = 0; i < x.length; i++) {
    const v = Math.max(-1, Math.min(1, Number.isFinite(x[i]) ? x[i] : 0))
    dv.setInt16(i * 2, Math.round(v * 32767), true)
  }
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** Host error code → user text (exported for tests). */
export function enrollErrorText(reason: string | undefined, status: number): string {
  if (status === 403) return tr('speakerErrForbidden')
  switch (reason) {
    case 'too_short':
      return tr('speakerErrTooShort')
    case 'too_quiet':
      return tr('speakerErrTooQuiet')
    case 'inconsistent':
      return tr('speakerErrInconsistent')
    case 'model_unavailable':
      return tr('speakerErrModel')
    default:
      return tr('speakerErrGeneric')
  }
}

/** Sentence to read for sample n (1..3). */
export function enrollPhrase(n: number): string {
  return n === 1 ? tr('speakerPhrase1') : n === 2 ? tr('speakerPhrase2') : tr('speakerPhrase3')
}

/** Record `ms` of 16 kHz mono float from the mic (voice-mode constraints; worklet first, ScriptProcessor fallback). */
async function recordPcm16k(ms: number, signal: AbortSignal, onTick: (leftMs: number) => void): Promise<Float32Array> {
  const need = Math.round((ms / 1000) * RATE)
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false } })
  const ctx = new AudioContext()
  const chunks: Float32Array[] = []
  let have = 0
  let node: AudioNode | null = null
  try {
    await ctx.resume().catch(() => undefined)
    const source = ctx.createMediaStreamSource(stream)
    const done = new Promise<void>((resolve, reject) => {
      const push = (c: Float32Array): void => {
        if (have >= need) return
        chunks.push(c)
        have += c.length
        onTick(Math.max(0, ms - (have / RATE) * 1000))
        if (have >= need) resolve()
      }
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true })
      void (async () => {
        if (ctx.audioWorklet && typeof __AUDIO_WORKLET__ === 'string') {
          try {
            const url = URL.createObjectURL(new Blob([__AUDIO_WORKLET__], { type: 'text/javascript' }))
            await ctx.audioWorklet.addModule(url)
            URL.revokeObjectURL(url)
            const w = new AudioWorkletNode(ctx, 'voice-capture', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] })
            w.port.onmessage = (e: MessageEvent<Float32Array>) => push(e.data)
            source.connect(w)
            w.connect(ctx.destination)
            node = w
            return
          } catch {
            // fall back to ScriptProcessor below
          }
        }
        const p = ctx.createScriptProcessor(4096, 1, 1)
        p.onaudioprocess = (e) => push(resampleLinear(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate, RATE))
        source.connect(p)
        p.connect(ctx.destination)
        node = p
      })().catch(reject)
    })
    await done
  } finally {
    try {
      ;(node as AudioNode | null)?.disconnect()
    } catch {
      // ignore
    }
    stream.getTracks().forEach((t) => t.stop())
    void ctx.close().catch(() => undefined)
  }
  const out = new Float32Array(need)
  let off = 0
  for (const c of chunks) {
    if (off >= need) break
    const take = Math.min(c.length, need - off)
    out.set(c.subarray(0, take), off)
    off += take
  }
  chunks.length = 0
  return out
}

type Phase =
  | { k: 'idle' }
  | { k: 'recording'; n: number; leftMs: number }
  | { k: 'processing' }
  | { k: 'msg'; ok: boolean; text: string }

const btn = (disabled: boolean): React.CSSProperties => ({
  font: 'inherit',
  cursor: disabled ? 'default' : 'pointer',
  opacity: disabled ? 0.6 : 1,
  color: 'var(--dsw-alias-label-primary)',
  background: 'var(--dsw-alias-bg-layer-2)',
  border: '1px solid var(--dsw-alias-border-l2)',
  borderRadius: 6,
  padding: '4px 10px',
  fontSize: 12,
  lineHeight: '16px',
})

export function SpeakerSection({ GroupTitle }: { GroupTitle: (p: { children: React.ReactNode }) => React.ReactElement }): React.ReactElement | null {
  const [st, setSt] = useState<SpeakerStatus | null>(null)
  const [phase, setPhase] = useState<Phase>({ k: 'idle' })
  const abortRef = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const refresh = (): void => {
    void fetch(location.origin + BASE_PATH + '/speaker/status', { signal: AbortSignal.timeout(10000) })
      .then((r) => (r.ok ? (r.json() as Promise<SpeakerStatus>) : null))
      .then((s) => {
        if (mounted.current) setSt(s)
      })
      .catch(() => undefined)
  }
  useEffect(() => {
    mounted.current = true
    refresh()
    return () => {
      mounted.current = false
      abortRef.current?.abort()
    }
  }, [])
  if (!st?.visible) return null

  const busy = phase.k === 'recording' || phase.k === 'processing'
  const enroll = (): void => {
    if (busy) return
    const ac = new AbortController()
    abortRef.current = ac
    void (async () => {
      const samples: string[] = []
      try {
        for (let n = 1; n <= 3; n++) {
          setPhase({ k: 'recording', n, leftMs: ENROLL_SAMPLE_MS })
          const pcm = await recordPcm16k(ENROLL_SAMPLE_MS, ac.signal, (leftMs) => {
            if (mounted.current) setPhase({ k: 'recording', n, leftMs })
          })
          samples.push(floatToPcm16Base64(pcm))
        }
      } catch (e) {
        if (!mounted.current) return
        setPhase((e as { name?: string })?.name === 'AbortError' ? { k: 'idle' } : { k: 'msg', ok: false, text: tr('speakerErrMic') })
        return
      }
      if (!mounted.current) return
      setPhase({ k: 'processing' })
      let text = tr('speakerErrGeneric')
      let ok = false
      try {
        const res = await fetch(location.origin + BASE_PATH + '/speaker/enroll', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ samples }),
          signal: AbortSignal.timeout(180000), // first use may download the ~28 MB model
        })
        samples.length = 0
        const body = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string } | null
        ok = res.ok && body?.ok === true
        text = ok ? tr('speakerSaved') : enrollErrorText(body?.reason, res.status)
      } catch {
        text = tr('speakerErrGeneric')
      }
      if (!mounted.current) return
      setPhase({ k: 'msg', ok, text })
      refresh()
    })()
  }
  const remove = (): void => {
    if (busy) return
    void fetch(location.origin + BASE_PATH + '/speaker/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then((r) => {
        if (mounted.current) setPhase(r.ok ? { k: 'msg', ok: true, text: tr('speakerDeleted') } : { k: 'msg', ok: false, text: enrollErrorText(undefined, r.status) })
        refresh()
      })
      .catch(() => {
        if (mounted.current) setPhase({ k: 'msg', ok: false, text: tr('speakerErrGeneric') })
      })
  }
  const state = st.enabled === true ? (st.enrolled ? tr('speakerStateOn') : tr('speakerStateNotEnrolled')) : tr('speakerStateOff')
  return (
    <div data-dshvm-speaker="1">
      <GroupTitle>{tr('secSpeaker')}</GroupTitle>
      <div style={{ fontSize: 12, color: termColor, lineHeight: '18px', padding: '2px 0 6px' }}>{tr('speakerDesc')}</div>
      {st.suggested ? (
        <div role="note" style={{ fontSize: 12, lineHeight: '18px', padding: '4px 0 6px' }}>
          {tr('speakerSuggest')}
        </div>
      ) : null}
      <div style={{ fontSize: 12.5, padding: '2px 0' }}>{state}</div>
      <div style={{ fontSize: 12.5, padding: '2px 0 6px' }}>
        {st.enrolled && st.enrolledAt ? tr('speakerEnrolledAt').replace('{date}', new Date(st.enrolledAt).toLocaleString()) : tr('speakerNotEnrolled')}
      </div>
      {st.active && st.stats ? (
        <div style={{ fontSize: 11.5, color: termColor, padding: '0 0 6px' }}>
          {tr('speakerStats')
            .replace('{th}', String(st.threshold ?? ''))
            .replace('{checks}', String(st.stats.checks ?? 0))
            .replace('{rejects}', String(st.stats.rejects ?? 0))
            .replace('{p95}', st.stats.p95Ms == null ? '–' : String(st.stats.p95Ms))}
        </div>
      ) : null}
      <span style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" data-dshvm-speaker-enroll="1" disabled={busy} aria-busy={busy || undefined} style={btn(busy)} onClick={enroll}>
          {st.enrolled ? tr('speakerReenroll') : tr('speakerEnroll')}
        </button>
        {busy && phase.k === 'recording' ? (
          <button type="button" style={btn(false)} onClick={() => abortRef.current?.abort()}>
            {tr('speakerCancel')}
          </button>
        ) : null}
        {st.enrolled && !busy ? (
          <button type="button" data-dshvm-speaker-delete="1" style={btn(false)} onClick={remove}>
            {tr('speakerDelete')}
          </button>
        ) : null}
      </span>
      <div role="status" aria-live="polite" style={{ fontSize: 12, lineHeight: '18px', padding: '6px 0', color: phase.k === 'msg' ? (phase.ok ? okColor : errorColor) : undefined }}>
        {phase.k === 'recording' ? (
          <>
            <div>{tr('speakerRecording').replace('{n}', String(phase.n)).replace('{s}', String(Math.ceil(phase.leftMs / 1000)))}</div>
            <div>
              {tr('speakerReadThis')} <q>{enrollPhrase(phase.n)}</q>
            </div>
          </>
        ) : phase.k === 'processing' ? (
          tr('speakerProcessing')
        ) : phase.k === 'msg' ? (
          phase.text
        ) : null}
      </div>
    </div>
  )
}

/**
 * Maya patch E2: large push-to-talk pad for phones (shown only while voice mode is on and `mobile.pushToTalk`
 * is effective, see mobile.ts `resolveMobile`).
 *
 * Hold to talk, release to send, slide up (or a press shorter than 250 ms) to cancel. Pointer Events cover touch,
 * pen and mouse; `touch-action: none` removes the browser's tap delay and stops the page from scrolling while
 * holding, and the touchstart default is cancelled so Android/iOS do not open the long-press text menu.
 * Space / Enter held on a focused pad work the same way (keyboard / switch access).
 */
import * as React from 'react'
import { useEffect, useRef } from 'react'
import { t as tr } from './i18n.ts'
import { pttCancel, pttDown, pttInitial, pttMove, pttUp, type PttAction } from './mobile.ts'

export interface PushToTalkPadProps {
  holding: boolean
  onBegin(): void
  onSend(): void
  onCancel(): void
}

const SIZE = 56

export function PushToTalkPad({ holding, onBegin, onSend, onCancel }: PushToTalkPadProps): React.ReactElement {
  const stateRef = useRef(pttInitial())
  const keyRef = useRef(false)
  const elRef = useRef<HTMLButtonElement | null>(null)
  const cbRef = useRef({ onBegin, onSend, onCancel })
  cbRef.current = { onBegin, onSend, onCancel }
  const act = (a: PttAction): void => {
    if (a === 'begin') cbRef.current.onBegin()
    else if (a === 'send') cbRef.current.onSend()
    else if (a === 'cancel') cbRef.current.onCancel()
  }
  // Cancel a hold that is still running when the pad unmounts (voice mode exited mid-press).
  useEffect(
    () => () => {
      if (stateRef.current.pointerId !== null || keyRef.current) {
        stateRef.current.pointerId = null
        keyRef.current = false
        cbRef.current.onCancel()
      }
    },
    [],
  )
  useEffect(() => {
    const el = elRef.current
    if (!el) return
    const onTouchStart = (ev: TouchEvent): void => {
      if (ev.cancelable) ev.preventDefault()
    }
    el.addEventListener('touchstart', onTouchStart, { passive: false })
    return () => el.removeEventListener('touchstart', onTouchStart)
  }, [])

  return (
    <button
      ref={elRef}
      type="button"
      data-dshvm="ptt"
      data-holding={holding ? 'true' : 'false'}
      aria-label={tr('pttAria')}
      aria-pressed={holding}
      title={tr('pttAria')}
      onPointerDown={(e: React.PointerEvent) => {
        const a = pttDown(stateRef.current, { pointerId: e.pointerId, clientY: e.clientY, button: e.button, isPrimary: e.isPrimary }, Date.now())
        if (a === 'begin') {
          ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
          e.preventDefault()
        }
        act(a)
      }}
      onPointerMove={(e: React.PointerEvent) => act(pttMove(stateRef.current, { pointerId: e.pointerId, clientY: e.clientY }))}
      onPointerUp={(e: React.PointerEvent) => act(pttUp(stateRef.current, { pointerId: e.pointerId }, Date.now()))}
      onPointerCancel={() => act(pttCancel(stateRef.current))}
      onLostPointerCapture={() => act(pttCancel(stateRef.current))}
      onContextMenu={(e: React.MouseEvent) => e.preventDefault()}
      onKeyDown={(e: React.KeyboardEvent) => {
        if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat) return
        e.preventDefault()
        if (keyRef.current || stateRef.current.pointerId !== null) return
        keyRef.current = true
        stateRef.current.startAt = Date.now()
        cbRef.current.onBegin()
      }}
      onKeyUp={(e: React.KeyboardEvent) => {
        if ((e.key !== ' ' && e.key !== 'Enter') || !keyRef.current) return
        e.preventDefault()
        keyRef.current = false
        if (Date.now() - stateRef.current.startAt >= 250) cbRef.current.onSend()
        else cbRef.current.onCancel()
      }}
      onBlur={() => {
        if (!keyRef.current) return
        keyRef.current = false
        cbRef.current.onCancel()
      }}
      style={{
        position: 'fixed',
        right: 'max(16px, env(safe-area-inset-right))',
        bottom: 'calc(120px + env(safe-area-inset-bottom))',
        width: SIZE,
        height: SIZE,
        borderRadius: '50%',
        border: 'none',
        zIndex: 2147483000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0,
        fontSize: 11,
        fontWeight: 600,
        color: '#fff',
        background: holding ? 'var(--dsw-alias-state-error-primary, #d93025)' : 'var(--dsw-alias-brand-primary, #1a73e8)',
        boxShadow: holding ? '0 0 0 4px rgba(217,48,37,0.22)' : '0 3px 10px rgba(0,0,0,0.22)',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent',
        cursor: 'pointer',
      } as React.CSSProperties}
    >
      <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
        <path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z" />
        <path
          fill="currentColor"
          d="M17.3 11a.9.9 0 0 0-1.8 0 3.5 3.5 0 0 1-7 0 .9.9 0 0 0-1.8 0 5.3 5.3 0 0 0 4.4 5.2v1.9h-1.7a.9.9 0 0 0 0 1.8h5.2a.9.9 0 0 0 0-1.8h-1.7v-1.9A5.3 5.3 0 0 0 17.3 11Z"
        />
      </svg>
      {holding && (
        // Slim hint above the button, only while holding.
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            right: 0,
            whiteSpace: 'nowrap',
            padding: '3px 10px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 500,
            color: '#fff',
            background: 'rgba(22, 27, 34, 0.9)',
            pointerEvents: 'none',
          }}
        >
          {tr('releaseToSend')} · {tr('pttCancelHint')}
        </span>
      )}
    </button>
  )
}

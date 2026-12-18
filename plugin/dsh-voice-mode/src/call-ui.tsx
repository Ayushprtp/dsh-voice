/**
 * Call UI for voice mode: an audio-reactive orb, a pill of call controls (speaker mute, mic mute, end call,
 * more) and a full-screen conversation view. Presentation only: every action is a callback from the status
 * bar, which owns the voice bus. Icons are drawn here (no third-party artwork).
 */
import * as React from 'react'
import { useEffect, useRef, useState } from 'react'
import { t } from './i18n.ts'

/** What the orb shows; derived by the status bar from the voice UI state. */
export type OrbState = 'listening' | 'hearing' | 'thinking' | 'speaking' | 'loading' | 'muted' | 'error'

const PALETTE: Record<OrbState, readonly [string, string, string]> = {
  listening: ['#4f7cff', '#8fb6ff', '#b9a4ff'],
  hearing: ['#1f8fff', '#5fe0d0', '#8fd3ff'],
  thinking: ['#7a5cff', '#c27dff', '#5f8cff'],
  speaking: ['#ff7a2f', '#ffb36b', '#ff5f8f'],
  loading: ['#8b949e', '#b1bac4', '#6e7681'],
  muted: ['#6e7681', '#8b949e', '#57606a'],
  error: ['#f0483e', '#ff9b8f', '#d1242f'],
}

const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  } catch {
    return false
  }
}

const STYLE_ID = 'dshvm-call-ui-style'
const CALL_CSS = `
@keyframes dshvm-call-in { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
@keyframes dshvm-call-fade { from { opacity: 0 } to { opacity: 1 } }
.dshvm-call-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex-shrink: 0;
  border: none; border-radius: 999px; background: transparent; color: inherit; cursor: pointer; padding: 0;
  transition: background-color .15s ease, transform .15s ease; }
.dshvm-call-btn:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
.dshvm-call-btn:active { transform: scale(.94); }
.dshvm-call-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-focus-primary, #4f7cff); outline-offset: 1px; }
.dshvm-call-btn[aria-pressed="true"] { background: color-mix(in srgb, currentColor 20%, transparent); }
.dshvm-call-btn.dshvm-call-end { color: #ff5a4e; }
.dshvm-call-btn.dshvm-call-end:hover { background: color-mix(in srgb, #ff5a4e 18%, transparent); }
.dshvm-call-menu-item { display: block; width: 100%; text-align: left; border: none; background: transparent; color: inherit;
  padding: 7px 12px; border-radius: 8px; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
.dshvm-call-menu-item:hover, .dshvm-call-menu-item:focus-visible { background: color-mix(in srgb, currentColor 12%, transparent); outline: none; }
@media (prefers-reduced-motion: reduce) { .dshvm-call-btn { transition: none } }
`

function useCallStyles(): void {
  useEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
    const el = document.createElement('style')
    el.id = STYLE_ID
    el.textContent = CALL_CSS
    document.head.appendChild(el)
  }, [])
}

interface OrbProps {
  state: OrbState
  /** Microphone level 0..1. */
  mic: number
  /** Playback (reply) level 0..1. */
  bot: number
  /** CSS pixel size of the square canvas. */
  size: number
  onClick?: () => void
  label?: string
}

/** Audio-reactive orb on a canvas; a static frame when the user prefers reduced motion. */
export function VoiceOrb({ state, mic, bot, size, onClick, label }: OrbProps): React.ReactElement {
  useCallStyles()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const live = useRef({ state, mic, bot })
  live.current = { state, mic, bot }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1))
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const reduced = prefersReducedMotion()
    let level = 0
    let raf = 0
    const start = performance.now()

    const draw = (now: number): void => {
      const { state: st, mic: m, bot: b } = live.current
      const target = st === 'speaking' ? b : st === 'hearing' || st === 'listening' ? m : st === 'thinking' ? 0.18 : 0.05
      level += (Math.min(1, Math.max(0, target)) - level) * 0.18
      const time = reduced ? 0 : (now - start) / 1000
      const [c1, c2, c3] = PALETTE[st]
      const cx = size / 2
      const cy = size / 2
      const base = size * 0.3
      const breath = st === 'muted' || st === 'loading' ? 0.02 : 0.035
      const r = base * (1 + 0.32 * level + breath * Math.sin(time * 1.6))
      ctx.clearRect(0, 0, size, size)

      // Soft glow behind the orb.
      const glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.65)
      glow.addColorStop(0, `${c1}55`)
      glow.addColorStop(1, `${c1}00`)
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2)
      ctx.fill()

      // Wobbling blob: radius modulated by a few sine waves whose amplitude follows the level.
      const spin = st === 'thinking' ? 1.4 : 0.45
      const amp = r * (0.035 + 0.16 * level)
      const steps = 72
      ctx.beginPath()
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2
        const wob =
          Math.sin(a * 3 + time * 2.1) * 0.55 + Math.sin(a * 5 - time * 1.7) * 0.3 + Math.sin(a * 2 + time * 0.9) * 0.15
        const rr = r + amp * wob
        const x = cx + Math.cos(a) * rr
        const y = cy + Math.sin(a) * rr
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      const ang = time * spin
      const fill = ctx.createLinearGradient(
        cx + Math.cos(ang) * r,
        cy + Math.sin(ang) * r,
        cx - Math.cos(ang) * r,
        cy - Math.sin(ang) * r,
      )
      fill.addColorStop(0, c1)
      fill.addColorStop(0.55, c2)
      fill.addColorStop(1, c3)
      ctx.fillStyle = fill
      ctx.fill()

      // Highlight for depth.
      const hl = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 0, cx - r * 0.35, cy - r * 0.4, r * 0.9)
      hl.addColorStop(0, 'rgba(255,255,255,0.55)')
      hl.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = hl
      ctx.fill()

      if (st === 'muted') {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'
        ctx.lineWidth = Math.max(1.5, size * 0.035)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(cx - r * 0.45, cy + r * 0.45)
        ctx.lineTo(cx + r * 0.45, cy - r * 0.45)
        ctx.stroke()
      }
      if (!reduced) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [size])

  return (
    <span style={{ position: 'relative', display: 'inline-flex', width: size, height: size, flexShrink: 0 }}>
      <canvas aria-hidden="true" ref={canvasRef} style={{ width: size, height: size, pointerEvents: 'none' }} />
      {onClick && (
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={onClick}
          className="dshvm-call-btn"
          style={{ position: 'absolute', inset: 0, width: size, height: size, background: 'transparent' }}
        />
      )}
    </span>
  )
}

const ICON = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function SpeakerIcon({ muted }: { muted: boolean }): React.ReactElement {
  return (
    <svg aria-hidden="true" {...ICON}>
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
      {muted ? (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      ) : (
        <>
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18.2 6.5a8 8 0 0 1 0 11" />
        </>
      )}
    </svg>
  )
}

function MicIcon({ muted }: { muted: boolean }): React.ReactElement {
  return (
    <svg aria-hidden="true" {...ICON}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" />
      {muted && <path d="M4 4l16 16" />}
    </svg>
  )
}

function EndIcon(): React.ReactElement {
  return (
    <svg aria-hidden="true" {...ICON} strokeWidth={2}>
      <path d="M3 13.2c5-4.3 13-4.3 18 0l-1.8 2.6-3.4-1.1-.4-2.4a11 11 0 0 0-6.8 0l-.4 2.4-3.4 1.1z" fill="currentColor" stroke="none" />
    </svg>
  )
}

function MoreIcon(): React.ReactElement {
  return (
    <svg aria-hidden="true" {...ICON}>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" />
    </svg>
  )
}

function CollapseIcon(): React.ReactElement {
  return (
    <svg aria-hidden="true" {...ICON}>
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    </svg>
  )
}

/** One extra action in the "More" menu. */
export interface CallMenuItem {
  label: string
  onSelect: () => void
}

interface ControlsProps {
  speakerMuted: boolean
  micMuted: boolean
  onToggleSpeaker: () => void
  onToggleMic: () => void
  onEnd: () => void
  menu: CallMenuItem[]
  /** Larger buttons for the full-screen view. */
  large?: boolean
}

/** Pill of call controls: speaker mute, mic mute, end call and a "More" menu. */
export function CallControls({ speakerMuted, micMuted, onToggleSpeaker, onToggleMic, onEnd, menu, large }: ControlsProps): React.ReactElement {
  useCallStyles()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const btnStyle: React.CSSProperties | undefined = large ? { width: 44, height: 44 } : undefined
  return (
    <div
      ref={wrapRef}
      role="group"
      aria-label={t('callActions')}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 2,
        padding: 4,
        borderRadius: 999,
        flexShrink: 0,
        color: '#e6edf3',
        background: 'rgba(22, 27, 34, 0.92)',
        boxShadow: '0 6px 20px rgba(0,0,0,0.22), inset 0 0 0 1px rgba(255,255,255,0.08)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      }}
    >
      <button
        type="button"
        className="dshvm-call-btn"
        style={btnStyle}
        aria-pressed={speakerMuted}
        aria-label={speakerMuted ? t('callUnmuteSpeaker') : t('callMuteSpeaker')}
        title={speakerMuted ? t('callUnmuteSpeaker') : t('callMuteSpeaker')}
        onClick={onToggleSpeaker}
      >
        <SpeakerIcon muted={speakerMuted} />
      </button>
      <button
        type="button"
        className="dshvm-call-btn"
        style={btnStyle}
        aria-pressed={micMuted}
        aria-label={micMuted ? t('callUnmuteMic') : t('callMuteMic')}
        title={micMuted ? t('callUnmuteMic') : t('callMuteMic')}
        onClick={onToggleMic}
      >
        <MicIcon muted={micMuted} />
      </button>
      <button
        type="button"
        className="dshvm-call-btn dshvm-call-end"
        style={btnStyle}
        aria-label={t('callEnd')}
        title={t('callEnd')}
        onClick={onEnd}
      >
        <EndIcon />
      </button>
      {menu.length > 0 && (
        <button
          type="button"
          className="dshvm-call-btn"
          style={btnStyle}
          aria-label={t('callMore')}
          title={t('callMore')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <MoreIcon />
        </button>
      )}
      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 'calc(100% + 8px)',
            minWidth: 180,
            padding: 4,
            borderRadius: 12,
            color: '#e6edf3',
            background: 'rgba(22, 27, 34, 0.97)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.3), inset 0 0 0 1px rgba(255,255,255,0.08)',
            zIndex: 20,
            animation: 'dshvm-call-in .14s ease',
          }}
        >
          {menu.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className="dshvm-call-menu-item"
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface ExpandedProps {
  orb: Omit<OrbProps, 'size' | 'onClick' | 'label'>
  /** What the assistant is saying now (large). */
  caption: string
  /** What the user is saying / a short status (small). */
  subcaption: string
  /** Elapsed call time, already formatted (mm:ss). */
  elapsed: string
  /** Server label shown at the top, e.g. "DGX". */
  serverLabel: string
  controls: ControlsProps
  onCollapse: () => void
}

/** Full-screen conversation view: large orb, live captions and the call controls. Esc returns to the chat. */
export function CallExpanded({ orb, caption, subcaption, elapsed, serverLabel, controls, onCollapse }: ExpandedProps): React.ReactElement {
  useCallStyles()
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCollapse()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCollapse])
  const size = typeof window !== 'undefined' ? Math.round(Math.min(280, window.innerWidth * 0.6, window.innerHeight * 0.38)) : 240

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('callExpand')}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'max(20px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom))',
        color: '#e6edf3',
        background: 'radial-gradient(120% 90% at 50% 38%, #1b2233 0%, #0d1117 62%, #070a0f 100%)',
        animation: 'dshvm-call-fade .2s ease',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 12.5, opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>
          {serverLabel} · {elapsed}
        </span>
        <button type="button" className="dshvm-call-btn" aria-label={t('callCollapse')} title={t('callCollapse')} onClick={onCollapse}>
          <CollapseIcon />
        </button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22, maxWidth: 720, width: '100%' }}>
        <VoiceOrb {...orb} size={size} />
        <div
          aria-live="polite"
          style={{ minHeight: 56, fontSize: 'clamp(17px, 2.4vw, 22px)', lineHeight: 1.45, textAlign: 'center', fontWeight: 450 }}
        >
          {caption}
        </div>
        {subcaption && (
          <div style={{ fontSize: 14, lineHeight: 1.4, opacity: 0.62, textAlign: 'center', maxWidth: 640 }}>{subcaption}</div>
        )}
      </div>
      <CallControls {...controls} large />
    </div>
  )
}

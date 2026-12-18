/**
 * Maya patch A2/A3: on-screen confirm card for a held voice prompt (Send / Edit / Cancel).
 *
 * Rule 1: the decision comes ONLY from a mouse or keyboard click on these buttons. Nothing here listens to
 * speech, transcripts or the TTS queue; `decide` is only called from a trusted DOM click event. Speech that
 * arrives while the card is open is appended to the draft and held again by the client (it never sends).
 */
import * as React from 'react'
import { t } from './i18n.ts'

export type VoiceHoldDecision = 'send' | 'edit' | 'cancel'

export interface VoiceHold {
  /** The held text (the newest voice draft). */
  text: string
  /** risky = matched a risky pattern; long = read-back of a long prompt; unchecked = the host could not be asked. */
  reason: 'risky' | 'long' | 'unchecked'
  matched: string[]
}

/** Call `decide` only for a real (trusted) click; synthetic / scripted events are ignored. */
export function decideOnTrustedClick(
  e: { nativeEvent?: { isTrusted?: boolean } } | null | undefined,
  decide: ((d: VoiceHoldDecision) => void) | undefined,
  d: VoiceHoldDecision,
): boolean {
  if (!decide || e?.nativeEvent?.isTrusted !== true) return false
  decide(d)
  return true
}

export function VoiceConfirmCard({
  hold,
  decide,
}: {
  hold: VoiceHold
  decide: ((d: VoiceHoldDecision) => void) | undefined
}): React.ReactElement {
  const s = {
    risky: t('voiceHoldRisky'),
    long: t('voiceHoldLong'),
    unchecked: t('voiceHoldUnchecked'),
    matched: t('voiceHoldMatched'),
    send: t('voiceHoldSend'),
    edit: t('voiceHoldEdit'),
    cancel: t('voiceHoldCancel'),
    note: t('voiceHoldNote'),
  }
  const warn = 'var(--dsw-alias-state-warn-primary, #9a6700)'
  const btn: React.CSSProperties = {
    padding: '4px 12px',
    borderRadius: 999,
    fontSize: 12,
    cursor: 'pointer',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3))',
    background: 'transparent',
    color: 'var(--dsw-alias-label-primary, #1f2328)',
    flexShrink: 0,
  }
  // Compact card: one line of context, the prompt (2 lines max, full text on hover) and three buttons.
  return (
    <div
      data-dshvm="voice-confirm"
      role="alertdialog"
      aria-label={s[hold.reason]}
      title={s.note}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 10px',
        borderRadius: 14,
        border: `1px solid color-mix(in srgb, ${warn} 35%, transparent)`,
        background: `color-mix(in srgb, ${warn} 8%, var(--dsw-alias-bg-layer-2, transparent))`,
        animation: 'dshvm-fadein 0.15s ease',
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: warn }}>
          {s[hold.reason]}
          {hold.matched.length > 0 ? ` · ${hold.matched.join(', ')}` : ''}
        </span>
        <span
          title={hold.text}
          style={{
            fontSize: 12.5,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            wordBreak: 'break-word',
          }}
        >
          {hold.text}
        </span>
      </div>
      <button
        type="button"
        data-dshvm="voice-confirm-send"
        style={{ ...btn, fontWeight: 600, border: 'none', color: '#fff', background: 'var(--dsw-alias-state-focus-primary, #2f6feb)' }}
        onClick={(e) => decideOnTrustedClick(e, decide, 'send')}
      >
        {s.send}
      </button>
      <button type="button" data-dshvm="voice-confirm-edit" style={btn} onClick={(e) => decideOnTrustedClick(e, decide, 'edit')}>
        {s.edit}
      </button>
      <button type="button" data-dshvm="voice-confirm-cancel" style={btn} onClick={(e) => decideOnTrustedClick(e, decide, 'cancel')}>
        {s.cancel}
      </button>
    </div>
  )
}

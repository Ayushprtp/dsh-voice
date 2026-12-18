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
    padding: '2px 10px',
    borderRadius: 6,
    fontSize: 12,
    cursor: 'pointer',
    border: '1px solid var(--dsw-alias-border-l2, rgba(0,0,0,0.2))',
    background: 'var(--dsw-alias-bg-layer-2, transparent)',
    color: 'var(--dsw-alias-label-primary, #1f2328)',
  }
  return (
    <div
      data-dshvm="voice-confirm"
      role="alertdialog"
      aria-label={s[hold.reason]}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '6px 8px',
        borderRadius: 8,
        border: `1px solid color-mix(in srgb, ${warn} 45%, transparent)`,
        background: `color-mix(in srgb, ${warn} 10%, transparent)`,
      }}
    >
      <div style={{ fontWeight: 600, color: warn }}>{s[hold.reason]}</div>
      <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 96, overflowY: 'auto' }}>{hold.text}</div>
      {hold.matched.length > 0 && (
        <div style={{ fontSize: 11, color: 'var(--dsw-alias-label-tertiary, #57606a)' }}>
          {s.matched}: {hold.matched.join(', ')}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" data-dshvm="voice-confirm-send" style={{ ...btn, fontWeight: 600 }} onClick={(e) => decideOnTrustedClick(e, decide, 'send')}>
          {s.send}
        </button>
        <button type="button" data-dshvm="voice-confirm-edit" style={btn} onClick={(e) => decideOnTrustedClick(e, decide, 'edit')}>
          {s.edit}
        </button>
        <button type="button" data-dshvm="voice-confirm-cancel" style={btn} onClick={(e) => decideOnTrustedClick(e, decide, 'cancel')}>
          {s.cancel}
        </button>
        <span style={{ fontSize: 11, color: 'var(--dsw-alias-label-tertiary, #57606a)' }}>{s.note}</span>
      </div>
    </div>
  )
}

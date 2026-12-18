/**
 * Maya patch A2/A3/A5 routes (registered only from index.ts; same guards as /status-query).
 *
 *   POST /voice-mode/voice-policy           { sessionId, text } → { hold, reason?, matched, line? }
 *     The browser asks right before it would auto-send a voice prompt (only when /config carries
 *     voiceGuard:true). The host classifies, speaks the one line, and records the decision. The host never
 *     sends anything. Rate limited → hold (fail closed).
 *   POST /voice-mode/voice-policy/decision  { sessionId, text, decision: 'send'|'edit'|'cancel'|'held' }
 *     Audit record of an ON-SCREEN click (or of speech arriving while a card is open = 'held').
 *     It changes nothing else: the browser itself sends after a Send click.
 *   GET  /voice-mode/voice-audit?days=N     → { enabled, retentionDays, entries } (newest first)
 *
 * Guards (all three): loopback unless allowLan → method → same origin → rate limit.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { VoiceAuditEntry, VoiceAuditSink } from './voice-audit.ts'
import type { VoiceDecision } from './voice-policy.ts'

export const VOICE_POLICY_PATH = '/voice-policy'
export const VOICE_POLICY_DECISION_PATH = '/voice-policy/decision'
export const VOICE_AUDIT_PATH = '/voice-audit'

export interface VoiceGuardRouteDeps {
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  denyCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean
  /** Rate limiter hit for a key; false = over the limit. */
  allow(key: string, max: number, windowMs: number): boolean
  respond(res: ServerResponse, status: number, payload: unknown): void
  readBody(req: IncomingMessage, res: ServerResponse, onBody: (body: string) => void): void
  /** Plugin enabled and the feature effectively on. */
  enabled(): boolean
  decide(sessionId: string, text: string): VoiceDecision
  /** Speak a line for the session (the host checks active session / readAloud / mute). */
  speak(sessionId: string, line: string): void
  audit?: VoiceAuditSink
}

const DECISIONS: Readonly<Record<string, { action: VoiceAuditEntry['action']; reason: string }>> = {
  send: { action: 'confirmed', reason: 'send clicked on screen' },
  edit: { action: 'edited', reason: 'edit clicked on screen' },
  cancel: { action: 'dropped', reason: 'cancel clicked on screen' },
  held: { action: 'held', reason: 'speech while a confirm card was open' },
}

function postGuard(d: VoiceGuardRouteDeps, req: IncomingMessage, res: ServerResponse): boolean {
  if (d.denyNonLoopback(req, res)) return true
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST')
    d.respond(res, 405, { code: 'method_not_allowed', error: 'POST required' })
    return true
  }
  return d.denyCrossOrigin(req, res)
}

function parse(body: string): { sid: string; text: string; decision: string } {
  try {
    const p = JSON.parse(body || '{}') as { sessionId?: unknown; text?: unknown; decision?: unknown }
    return {
      sid: typeof p.sessionId === 'string' ? p.sessionId.slice(0, 200) : '',
      text: typeof p.text === 'string' ? p.text : '',
      decision: typeof p.decision === 'string' ? p.decision : '',
    }
  } catch {
    return { sid: '', text: '', decision: '' }
  }
}

export function voicePolicyHandler(d: VoiceGuardRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (postGuard(d, req, res)) return
    d.readBody(req, res, (body) => {
      const { sid, text } = parse(body)
      if (!d.enabled()) {
        d.respond(res, 200, { hold: false, matched: [], off: true })
        return
      }
      if (!sid || !text.trim()) {
        d.respond(res, 400, { code: 'bad_request', error: 'sessionId and text required' })
        return
      }
      if (!d.allow(`policy:${sid}`, 20, 10000)) {
        // fail closed: too many checks → the card asks for an on-screen decision
        d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: null, action: 'held', policy: 'rate-limited', reason: 'policy check rate limited' })
        d.respond(res, 200, { hold: true, reason: 'unchecked', matched: [] })
        return
      }
      const r = d.decide(sid, text)
      if (r.hold) {
        d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: null, action: 'held', policy: r.policy, reason: r.matched.length ? `matched: ${r.matched.join(', ')}` : r.reason })
        if (r.line) d.speak(sid, r.line)
      } else {
        d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: text, action: 'sent', policy: r.policy, ...(r.matched.length ? { reason: `matched: ${r.matched.join(', ')}` } : {}) })
      }
      d.respond(res, 200, { hold: r.hold, matched: r.matched, ...(r.reason ? { reason: r.reason } : {}), ...(r.line ? { line: r.line } : {}) })
    })
  }
}

export function voicePolicyDecisionHandler(d: VoiceGuardRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (postGuard(d, req, res)) return
    d.readBody(req, res, (body) => {
      const { sid, text, decision } = parse(body)
      const known = DECISIONS[decision]
      if (!d.enabled() || !sid || !known) {
        d.respond(res, 200, { ok: false })
        return
      }
      if (!d.allow(`policy-decision:${sid}`, 30, 10000)) {
        d.respond(res, 429, { code: 'rate_limited', error: 'too many decisions' })
        return
      }
      d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: decision === 'send' ? text : null, action: known.action, policy: 'on-screen', reason: known.reason })
      d.respond(res, 200, { ok: true })
    })
  }
}

export interface VoiceAuditRouteDeps {
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  denyCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean
  allow(key: string, max: number, windowMs: number): boolean
  respond(res: ServerResponse, status: number, payload: unknown): void
  enabled(): boolean
  retentionDays(): number
  read(days: number): Promise<VoiceAuditEntry[]>
}

export function voiceAuditHandler(d: VoiceAuditRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET')
      d.respond(res, 405, { code: 'method_not_allowed', error: 'GET required' })
      return
    }
    if (d.denyCrossOrigin(req, res)) return
    if (!d.allow('voice-audit', 30, 60000)) {
      d.respond(res, 429, { code: 'rate_limited', error: 'too many requests' })
      return
    }
    let days = 1
    try {
      days = Number(new URL(req.url ?? '', 'http://x').searchParams.get('days') ?? '1') || 1
    } catch {
      days = 1
    }
    if (!d.enabled()) {
      d.respond(res, 200, { enabled: false, retentionDays: d.retentionDays(), entries: [] })
      return
    }
    void d.read(days).then(
      (entries) => d.respond(res, 200, { enabled: true, retentionDays: d.retentionDays(), entries }),
      () => d.respond(res, 500, { code: 'internal', error: 'voice log unavailable' }),
    )
  }
}

/**
 * Maya patch E3: POST /voice-mode/wake-check?sessionId=… — one wake-standby window (16 kHz mono 16-bit PCM, at most
 * `windowMs`) → remote ASR → `{ match: phrase | null }`. The recognised text is never returned or logged and the
 * audio is never stored. Off (404) unless `mayaWake.enabled` and remote ASR is configured.
 * Guards: loopback unless allowLan, same origin, POST, per-session single flight + rate limit, body size.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { RemoteAsrOptions } from './remote-asr.ts'
import { matchWakePhrase, type MayaWakeConfig, type WakeAsrGate } from './wake-asr.ts'

export const WAKE_CHECK_PATH = '/wake-check'

export interface WakeCheckRouteDeps {
  config: () => MayaWakeConfig | null
  remote: () => RemoteAsrOptions | null
  gate: WakeAsrGate
  transcribe: (chunks: Float32Array[], o: RemoteAsrOptions, signal?: AbortSignal) => Promise<string>
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  denyCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean
  respondJson(res: ServerResponse, status: number, body: unknown): void
  now?: () => number
}

/** PCM16 LE bytes → float32 samples. */
export function pcm16ToFloat(buf: Buffer): Float32Array {
  const n = Math.floor(buf.length / 2)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(i * 2) / 32768
  return out
}

export function createWakeCheckRoute(d: WakeCheckRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  const now = d.now ?? Date.now
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (d.denyCrossOrigin(req, res)) return
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST')
      d.respondJson(res, 405, { code: 'method_not_allowed', error: 'POST required' })
      return
    }
    const cfg = d.config()
    const remote = d.remote()
    if (!cfg || !remote) {
      d.respondJson(res, 404, { code: 'voice_disabled', error: 'wake check is off' })
      return
    }
    const sid = new URL(req.url ?? '', 'http://x').searchParams.get('sessionId') ?? ''
    if (!sid || sid.length > 128) {
      d.respondJson(res, 400, { code: 'bad_request', error: 'sessionId required' })
      return
    }
    if (!d.gate.take(sid, cfg.maxPerMinute, now())) {
      d.respondJson(res, 429, { code: 'rate_limited', error: 'rate limited' })
      return
    }
    const maxBytes = Math.ceil((cfg.windowMs / 1000) * 16000) * 2 + 64
    const chunks: Buffer[] = []
    let size = 0
    let done = false
    const finish = (status: number, body: unknown): void => {
      if (done) return
      done = true
      d.gate.done(sid)
      d.respondJson(res, status, body)
    }
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > maxBytes) {
        finish(413, { code: 'payload_too_large', error: 'window too long' })
        req.destroy?.()
        return
      }
      chunks.push(c)
    })
    req.on('error', () => finish(400, { code: 'bad_request', error: 'read error' }))
    req.on('end', () => {
      if (done) return
      const pcm = pcm16ToFloat(Buffer.concat(chunks))
      if (pcm.length < 1600) {
        finish(200, { match: null })
        return
      }
      const o: RemoteAsrOptions = { ...remote, timeoutMs: Math.min(remote.timeoutMs, 5000) }
      d.transcribe([pcm], o).then(
        (text) => finish(200, { match: matchWakePhrase(text, cfg.phrases) }),
        () => finish(502, { code: 'remote_asr_unavailable', error: 'remote ASR failed', match: null }),
      )
    })
  }
}

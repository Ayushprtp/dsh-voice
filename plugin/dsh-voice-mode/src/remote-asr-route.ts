/**
 * Maya patch P0-3: `POST /voice-mode/remote-asr/test` ("Test connection" in Settings → Voice Mode).
 *
 * Guards run in the same order as `/preview`: loopback (allowLan) → POST only → same origin → rate limit.
 * The route takes no input: it probes the SAVED effective config (settings ⊕ bundle config), so a browser
 * cannot use it to make the host call an arbitrary URL. The response never contains the key.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { probeRemoteAsr, type RemoteAsrOptions, type RemoteAsrProbeResult } from './remote-asr.ts'

export const REMOTE_ASR_TEST_PATH = '/remote-asr/test'

export interface RemoteAsrTestRouteDeps {
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  denyCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean
  /** Rate limiter hit; false = 429. */
  allow(req: IncomingMessage): boolean
  /** Effective remote ASR options (null = not configured). */
  options(): RemoteAsrOptions | null
  respond(res: ServerResponse, status: number, payload: unknown): void
  probe?: (o: RemoteAsrOptions | null) => Promise<RemoteAsrProbeResult>
}

export function remoteAsrTestHandler(d: RemoteAsrTestRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  const probe = d.probe ?? ((o: RemoteAsrOptions | null) => probeRemoteAsr(o))
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST')
      d.respond(res, 405, { code: 'method_not_allowed', error: 'POST required' })
      return
    }
    if (d.denyCrossOrigin(req, res)) return
    if (!d.allow(req)) {
      d.respond(res, 429, { code: 'rate_limited', error: 'too many connection tests, retry in a minute' })
      return
    }
    req.resume() // no request body is read; drain whatever was sent
    void probe(d.options()).then(
      (r) => d.respond(res, 200, { ok: r.ok, ms: r.ms, status: r.status, ...(r.error ? { error: r.error } : {}), ...(r.detail ? { detail: r.detail } : {}) }),
      () => d.respond(res, 500, { ok: false, ms: 0, status: 0, error: 'internal' }),
    )
  }
}

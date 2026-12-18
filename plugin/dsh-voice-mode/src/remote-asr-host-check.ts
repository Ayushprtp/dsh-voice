/**
 * Maya patch A1: `GET /voice-mode/remote-asr/host-check` — is the SAVED remote ASR host allowed by the
 * host-only `allowedHosts` list? The Settings card calls it when the remote ASR URL is non-empty and shows
 * `host_not_allowed` next to the field.
 *
 * Takes no input (checks the saved effective config, like Test connection), so a browser cannot use it to resolve
 * arbitrary names. Makes no request to the remote host: only the allowlist check (and one DNS lookup for a
 * hostname). Never returns the list itself or the resolved address.
 *
 * Response: `{ ok: true }` | `{ ok: false, error: 'not_configured' | 'host_not_allowed' | 'invalid_url' | 'dns_failed', reason? }`.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { checkOutboundUrl, type LookupAllFn } from './host-allowlist.ts'
import { transcriptionsUrl, type RemoteAsrOptions } from './remote-asr.ts'

export const REMOTE_ASR_HOST_CHECK_PATH = '/remote-asr/host-check'

export type RemoteAsrHostCheck =
  | { ok: true }
  | { ok: false; error: 'not_configured' | 'host_not_allowed' | 'invalid_url' | 'dns_failed'; reason?: 'not_allowed' | 'blocked_address' }

/** Pure check of the effective options (exported for tests). */
export async function remoteAsrHostCheck(o: RemoteAsrOptions | null, lookup?: LookupAllFn): Promise<RemoteAsrHostCheck> {
  if (!o || !o.baseUrl.trim()) return { ok: false, error: 'not_configured' }
  let url: URL
  try {
    url = transcriptionsUrl(o.baseUrl)
  } catch {
    return { ok: false, error: 'invalid_url' }
  }
  const c = await checkOutboundUrl(url.toString(), o.allowedHosts ?? [], { lookup: lookup ?? o.lookup })
  if (c.ok) return { ok: true }
  if (c.reason === 'not_allowed' || c.reason === 'blocked_address') return { ok: false, error: 'host_not_allowed', reason: c.reason }
  return { ok: false, error: c.reason }
}

export interface RemoteAsrHostCheckRouteDeps {
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  /** Rate limiter hit; false = 429. */
  allow(req: IncomingMessage): boolean
  options(): RemoteAsrOptions | null
  respond(res: ServerResponse, status: number, payload: unknown): void
  check?: (o: RemoteAsrOptions | null) => Promise<RemoteAsrHostCheck>
}

export function remoteAsrHostCheckHandler(d: RemoteAsrHostCheckRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  const check = d.check ?? ((o: RemoteAsrOptions | null) => remoteAsrHostCheck(o))
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET')
      d.respond(res, 405, { code: 'method_not_allowed', error: 'GET required' })
      return
    }
    if (!d.allow(req)) {
      d.respond(res, 429, { code: 'rate_limited', error: 'too many host checks, retry in a minute' })
      return
    }
    void check(d.options()).then(
      (r) => d.respond(res, 200, r),
      () => d.respond(res, 500, { ok: false, error: 'internal' }),
    )
  }
}

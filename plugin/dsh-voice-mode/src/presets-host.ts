/**
 * Maya patch E5: host facts the preset panel needs (GET /voice-mode/presets/env). Read-only, no network.
 *
 * - protocol: `ctx.webServer.protocol` ('http:' / 'https:'; dsh 0.2.1+), 'unknown' on older dsh.
 * - sessionLog: whether dsh's `session-log-deepseek` plugin is mounted (service `sessionLogDeepSeek`). Its
 *   `enabled` switch is private to that plugin, so 'mounted' means "check Settings → General → Data management";
 *   'absent' = the service is not in this profile; 'unknown' = this dsh has no service lookup.
 * - allowLan: plugin config.
 * Guards: same as the other read routes (loopback unless allowLan, same origin, GET only).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PresetEnv } from './voice-presets.ts'

export interface PresetEnvSource {
  get?: (name: string) => unknown
  webServer?: { protocol?: unknown }
}

export function readPresetEnv(ctx: PresetEnvSource, allowLan: boolean): PresetEnv {
  let protocol: PresetEnv['protocol'] = 'unknown'
  try {
    const p = ctx.webServer?.protocol
    if (p === 'http:' || p === 'https:') protocol = p
  } catch {
    protocol = 'unknown'
  }
  let sessionLog: PresetEnv['sessionLog'] = 'unknown'
  if (typeof ctx.get === 'function') {
    try {
      sessionLog = ctx.get('sessionLogDeepSeek') ? 'mounted' : 'absent'
    } catch {
      sessionLog = 'unknown'
    }
  }
  return { protocol, sessionLog, allowLan }
}

export interface PresetEnvRouteDeps {
  env: () => PresetEnv
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  denyCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean
  respondJson(res: ServerResponse, status: number, body: unknown): void
}

export function createPresetEnvRoute(d: PresetEnvRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (d.denyCrossOrigin(req, res)) return
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET')
      d.respondJson(res, 405, { code: 'method_not_allowed', error: 'GET required' })
      return
    }
    d.respondJson(res, 200, d.env())
  }
}

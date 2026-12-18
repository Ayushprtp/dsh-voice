/**
 * Maya patch B3: GET /voice-mode/diagnostics — one redacted JSON with service health (B4), the P1-5 latency
 * summary, the local model cache, optional providers' stats (policy / audit / router), plugin build, Node and
 * dsh versions. Guards in the same order as the other `/voice-mode/*` routes: loopback (allowLan) → origin →
 * rate limit → method. Read-only: it never probes a service or makes a network call itself.
 *
 * Rule 2: with no remote service configured the route answers `{ active: false }` only (the Settings section
 * is not shown then).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readdir, readFile } from 'node:fs/promises'
import { homedir, platform } from 'node:os'
import { dirname, join } from 'node:path'
import { redactDiagnostics, type DiagnosticsPayload, type DiagnosticsProvider } from './diagnostics.ts'

export const DIAGNOSTICS_PATH = '/diagnostics'

export interface DiagnosticsDeps {
  /** Remote services configured (Rule 2 gate). */
  active: () => boolean
  buildTag: string
  services: () => unknown
  latency: () => unknown
  models: () => unknown | Promise<unknown>
  providers?: () => readonly DiagnosticsProvider[]
  now?: () => number
}

let pluginVersionCache: string | null | undefined
/** package.json next to lib/ (or src/ in tests). */
export async function pluginVersion(): Promise<string | null> {
  if (pluginVersionCache !== undefined) return pluginVersionCache
  try {
    const j = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { version?: unknown }
    pluginVersionCache = typeof j.version === 'string' ? j.version : null
  } catch {
    pluginVersionCache = null
  }
  return pluginVersionCache
}

let dshVersionCache: string | null | undefined
/** Best effort: DSH_VERSION env, else the dsh-host-webserver package next to the running dsh entry. */
export async function dshVersion(): Promise<string | null> {
  if (dshVersionCache !== undefined) return dshVersionCache
  dshVersionCache = null
  const env = process.env.DSH_VERSION
  if (env && /^[0-9A-Za-z.+-]{1,40}$/.test(env)) return (dshVersionCache = env)
  // Walk up from the running entry (the dsh CLI) and the working directory to a node_modules that has it.
  for (const start of [process.argv[1], process.cwd()]) {
    let dir = start ? dirname(start) : ''
    for (let i = 0; dir && i < 12; i++) {
      for (const pkg of ['@deepseek-ai/dsh-host-webserver', '@deepseek-ai/dsh']) {
        try {
          const j = JSON.parse(await readFile(join(dir, 'node_modules', pkg, 'package.json'), 'utf8')) as { version?: unknown }
          if (typeof j.version === 'string') return (dshVersionCache = j.version)
        } catch {
          // not here
        }
      }
      const up = dirname(dir)
      if (up === dir) break
      dir = up
    }
  }
  return dshVersionCache
}

/** A model directory counts as downloaded when it exists and is not empty (not a checksum check). */
export async function modelDirPresent(cacheDir: string, repo: string): Promise<boolean> {
  try {
    return (await readdir(join(cacheDir, repo))).length > 0
  } catch {
    return false
  }
}

export async function buildDiagnostics(d: DiagnosticsDeps): Promise<DiagnosticsPayload> {
  const now = (d.now ?? Date.now)()
  const safe = async (fn: () => unknown): Promise<unknown> => {
    try {
      return await fn()
    } catch (e) {
      return { error: String((e as Error)?.message ?? e) }
    }
  }
  const providers: Record<string, unknown> = {}
  const list = await safe(() => d.providers?.() ?? [])
  for (const p of Array.isArray(list) ? (list as readonly DiagnosticsProvider[]) : []) {
    if (!p || typeof p.name !== 'string' || typeof p.snapshot !== 'function') continue
    providers[p.name.slice(0, 64)] = await safe(() => p.snapshot())
  }
  const payload: DiagnosticsPayload = {
    generatedAt: new Date(now).toISOString(),
    plugin: { name: 'dsh-voice-mode', version: await pluginVersion(), buildTag: d.buildTag },
    runtime: { node: process.version, dsh: await dshVersion(), platform: `${platform()}-${process.arch}` },
    services: await safe(d.services),
    latency: await safe(d.latency),
    models: await safe(d.models),
    providers,
  }
  return redactDiagnostics(payload, homedir())
}

export interface DiagnosticsRouteDeps extends DiagnosticsDeps {
  denyNonLoopback: (req: IncomingMessage, res: ServerResponse) => boolean
  denyCrossOrigin: (req: IncomingMessage, res: ServerResponse) => boolean
  rateOk: (req: IncomingMessage) => boolean
  respondJson: (res: ServerResponse, status: number, payload: unknown) => void
}

export function createDiagnosticsRoute(d: DiagnosticsRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (d.denyCrossOrigin(req, res)) return
    if (!d.rateOk(req)) {
      d.respondJson(res, 429, { code: 'rate_limited', error: 'rate limited' })
      return
    }
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET')
      d.respondJson(res, 405, { code: 'method_not_allowed', error: 'GET required' })
      return
    }
    res.setHeader('cache-control', 'no-store')
    if (!d.active()) {
      d.respondJson(res, 200, { active: false })
      return
    }
    void buildDiagnostics(d).then(
      (payload) => d.respondJson(res, 200, { active: true, ...payload }),
      () => d.respondJson(res, 500, { code: 'internal', error: 'diagnostics failed' }),
    )
  }
}

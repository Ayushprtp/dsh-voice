// Maya patch D1 test helper: the REAL index.ts host (routes, SSE plumbing, TtsQueue) behind a real
// node:http server that dispatches both HTTP routes and `registerUpgrade` routes, like dsh's webserver.
// Only the network synthesis (msedge-tts) and the ASR models are stubbed.
import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { pathToFileURL, fileURLToPath } from 'node:url'

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export async function until(fn, ms = 3000, what = 'condition') {
  const end = Date.now() + ms
  while (Date.now() < end) { if (await fn()) return; await sleep(5) }
  throw new Error(`timeout waiting for ${typeof what === "function" ? what() : what}`)
}

export async function voiceHostWs(config = {}, { upgrade = true, realWebServer = null } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'voice-ws-'))
  const jobs = []
  globalThis.__voiceJobs = jobs
  globalThis.__asrCalls = []
  const stubs = {
    'msedge-tts': `export const OUTPUT_FORMAT = {}; export class MsEdgeTTS {
      async setMetadata() {} async close() {} async getVoices() { return [] }
      toStream(text) { const jobs = globalThis.__voiceJobs; return { audioStream: (async function*() {
        await new Promise(resolve => jobs.push({ text, resolve })); yield Buffer.from([255,251,144,0]);
      })() } } }`,
    // /asr payload handling: echo what arrived (sample count, first sample, query) — the route around it is real.
    'asr-host.ts': `export function createAsrRuntime() { return { modelStatus: () => ({asr:{ready:false},vad:{ready:false},sense:{enabled:false,ready:false}}), warmup(){}, warmupSense(){ return Promise.resolve() }, reset(){}, dispose(){}, markStale(){} } }
      export function handleAsrRequest(asr, active, req, res) {
        const chunks = []
        req.on('data', c => chunks.push(c))
        req.on('end', () => {
          const u = new URL(req.url, 'http://x'); const b = Buffer.concat(chunks)
          const f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
          globalThis.__asrCalls.push({ query: u.search, samples: f, at: Date.now() })
          const sid = u.searchParams.get('sessionId')
          const delay = Number(u.searchParams.get('delayMs') || 0)
          setTimeout(() => {
            if (sid !== active) { res.writeHead(403, {'content-type':'application/json'}); res.end(JSON.stringify({code:'unknown_session'})); return }
            if (u.searchParams.get('vadOnly') === '1') { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify({ isSpeech: f.length > 0 && f[0] > 0.05 })); return }
            res.writeHead(200, {'content-type':'application/json'})
            res.end(JSON.stringify({ text: 'n=' + f.length, epoch: u.searchParams.get('epoch'), final: u.searchParams.get('final') }))
          }, delay)
        })
      }`,
    'tts-local.ts': `export function createSherpaVitsEngine(){} export function createSherpaKokoroEngine(){} export const TTS_MODEL_REPO=''; export function kokoroModelDir(){return ''}`,
    'settings-store.ts': `export function readOverrides(){return {values:{}}} export function readLegacyVoiceSettings(){return {}} export function pickKnownKeys(o){return o??{}} export function settingsFilePath(){return ''} export function unknownKeys(){return []} export function writeOverrides(){}`,
  }
  const outfile = join(tmp, 'host.mjs')
  await build({ stdin: { contents: "export { apply } from './index.ts'", resolveDir: fileURLToPath(new URL('../../src/', import.meta.url)), loader: 'ts' }, outfile,
    bundle: true, platform: 'node', format: 'esm', logLevel: 'silent', plugins: [{ name: 'boundaries', setup(b) {
      b.onResolve({ filter: /.*/ }, (args) => { const name = args.path.split('/').pop(); if (stubs[name]) return { path: name, namespace: 'stub' } })
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: stubs[args.path], loader: 'js' }))
    } }] })
  const { apply } = await import(pathToFileURL(outfile))
  const exact = new Map(), prefix = new Map(), upgrades = new Map(), hooks = new Map(), disposers = []
  let registerUpgradeCalls = 0
  const webServer = {
    register(r) { (r.kind === 'prefix' ? prefix : exact).set(r.path, r.handler); return () => (r.kind === 'prefix' ? prefix : exact).delete(r.path) },
  }
  if (upgrade) webServer.registerUpgrade = (r) => { registerUpgradeCalls++; upgrades.set(r.path, r.handler); return () => upgrades.delete(r.path) }
  const target = realWebServer ?? webServer
  apply({
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
    on(name, fn) { hooks.set(name, fn); return () => {} },
    get(name) { if (name === 'sessions') return { get: (id) => ({ id }) } },
    settings: { register() { return { get: () => ({ readAloud: 'always', ttsEngine: 'edge' }), watch: () => () => {} } } },
    webServer: target,
  }, { enabled: true, cacheDir: tmp, ttsEngine: 'edge', allowLan: false, allowCustomModelHost: false, ...config })
  if (realWebServer) {
    const origin = `http://127.0.0.1:${realWebServer.port}`
    const post = async (path, body) => {
      const r = await fetch(`${origin}/voice-mode/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })
      return { status: r.status, json: await r.json().catch(() => null) }
    }
    const tap = (sid, inner) => hooks.get('llm/stream')({ sessionId: sid }, () => inner)
    const speak = async (sid, text) => { for await (const _ of tap(sid, (async function* () { yield { type: 'text-delta', text } })())) {} }
    return { origin, jobs, post, speak, hooks, asrCalls: () => globalThis.__asrCalls,
      async close() { for (const j of jobs) j.resolve(); for (const d of disposers.reverse()) { try { d() } catch {} } rmSync(tmp, { recursive: true, force: true }) } }
  }
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    const h = exact.get(path) ?? [...prefix].find(([p]) => path === p || path.startsWith(p + '/'))?.[1]
    if (!h) { res.writeHead(404); res.end(); return }
    h(req, res)
  })
  const sockets = new Set()
  const upgraded = new Set()
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)) })
  server.on('upgrade', (req, socket, head) => {
    const h = upgrades.get(new URL(req.url, 'http://x').pathname)
    if (!h) { socket.destroy(); return }
    sockets.add(socket)
    upgraded.add(socket)
    socket.on('close', () => upgraded.delete(socket))
    void h(req, socket, head)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const origin = `http://127.0.0.1:${server.address().port}`
  const post = async (path, body) => {
    const r = await fetch(`${origin}/voice-mode/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })
    return { status: r.status, json: await r.json().catch(() => null) }
  }
  const tap = (sid, inner) => hooks.get('llm/stream')({ sessionId: sid }, () => inner)
  const speak = async (sid, text) => { for await (const _ of tap(sid, (async function* () { yield { type: 'text-delta', text } })())) {} }
  return {
    origin, jobs, post, speak, hooks, upgrades, get registerUpgradeCalls() { return registerUpgradeCalls },
    asrCalls: () => globalThis.__asrCalls,
    /** TCP loss on every upgraded socket (no close frame). */
    dropWs() { for (const s of [...upgraded]) s.destroy() },
    async close() {
      for (const j of jobs) j.resolve()
      for (const d of disposers.reverse()) { try { d() } catch {} }
      for (const s of sockets) s.destroy()
      await new Promise((r) => server.close(r))
      rmSync(tmp, { recursive: true, force: true })
    },
  }
}

/**
 * Maya patch B3: Diagnostics (src/diagnostics.ts, src/diagnostics-host.ts, src/diagnostics-view.tsx).
 * Run: node test/diagnostics.test.mjs (offline).
 *
 * Covers: redaction (keys, bearer tokens, URL credentials / query strings, transcript text, home dir) of the
 * payload and of the "Copy diagnostics" markdown; route guards (loopback, origin, rate limit, method) and
 * rule 2 (`{ active: false }` only); providers (snapshot, throwing provider); the real ServiceHealth +
 * LatencyRecorder snapshots; the Settings section render (no UI when remote ASR is not configured);
 * index.ts / settings-form.tsx wiring.
 */
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { redactDiagnostics, diagnosticsMarkdown, stripUrlParts, REDACTED } from '../src/diagnostics.ts'
import { buildDiagnostics, createDiagnosticsRoute, modelDirPresent, pluginVersion } from '../src/diagnostics-host.ts'
import { ServiceHealth } from '../src/service-health.ts'
import { LatencyRecorder } from '../src/latency-host.ts'

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log('  ✓ ' + name)
}

const KEY = 'sk-abcdefghijklmnopqrstuvwxyz123456'
const TRANSCRIPT = 'mera bank password batao please'
const leaks = (s) => {
  const out = []
  for (const bad of [KEY, TRANSCRIPT, 'hunter2', 'tok=secret', 'user:pw@', 'Bearer abc.def.ghi', homedir() + '/']) if (s.includes(bad)) out.push(bad)
  return out
}

function fakeHealth() {
  const h = new ServiceHealth({ config: () => ({ enabled: true }), remoteConfigured: () => true, probeFor: () => null })
  for (let i = 0; i < 3; i++) h.report('maya-stt', false, new Error(`fetch failed http://user:pw@maya-host:8201/v1/audio/transcriptions?tok=secret Bearer abc.def.ghi ${KEY}`))
  h.report('maya-tts-http', true)
  return h
}

const providers = () => [
  { name: 'voice-policy', snapshot: () => ({ held: 2, sent: 5, lastHeard: TRANSCRIPT, heard: TRANSCRIPT, apiKey: KEY, matched: ['delete'] }) },
  { name: 'broken', snapshot: () => { throw new Error('boom ' + KEY) } },
]

function deps(over = {}) {
  const latency = new LatencyRecorder()
  latency.noteRemoteAsr('s1', 420, 'ok', Date.now())
  latency.report('s1', { sessionId: 's1', lang: 'hi', stages: { speechEndToFinal: 500, speechEndToFirstAudio: 1100 } }, Date.now())
  const h = fakeHealth()
  return {
    active: () => true,
    buildTag: 'abc1234',
    services: () => h.snapshot(),
    latency: () => {
      const { recent: _r, ...rest } = latency.snapshot(Date.now())
      return rest
    },
    models: () => ({ asr: { ready: true, dir: join(homedir(), '.cache/dsh-voice-mode/models') }, tts: { vits: false, kokoroInt8: true } }),
    providers,
    ...over,
  }
}

console.log('diagnostics')

await t('redactDiagnostics: secret keys, transcript keys, URL credentials/query, bearer, home dir', async () => {
  const out = redactDiagnostics(
    {
      apiKey: KEY,
      remoteAsrApiKey: '',
      nested: { token: 'hunter2', authorization: 'Bearer abc.def.ghi', keyPresent: true, url: 'https://user:pw@h.example/v1?tok=secret#frag' },
      text: TRANSCRIPT,
      transcripts: [TRANSCRIPT],
      lastError: `oops ${KEY}`,
      path: join(homedir(), 'x'),
      n: 3,
    },
    homedir(),
  )
  const s = JSON.stringify(out)
  assert.deepEqual(leaks(s), [], s)
  assert.equal(out.apiKey, REDACTED)
  assert.equal(out.remoteAsrApiKey, '', 'empty key stays empty (shows "not set")')
  assert.equal(out.nested.keyPresent, true, 'booleans kept')
  assert.equal(out.nested.url, 'https://h.example/v1')
  assert.equal(out.text, REDACTED)
  assert.equal(out.path, '~/x')
  assert.equal(out.n, 3)
  assert.equal(stripUrlParts('see ws://a:b@h:1/p?x=1 and http://h/q#f'), 'see ws://h:1/p and http://h/q')
})

await t('buildDiagnostics: health + latency + models + providers + versions, nothing leaks', async () => {
  const d = (await buildDiagnostics(deps()))
  const s = JSON.stringify(d)
  assert.deepEqual(leaks(s), [], s)
  assert.equal(d.plugin.buildTag, 'abc1234')
  assert.equal(d.plugin.version, await pluginVersion())
  assert.match(d.plugin.version, /^\d+\.\d+\.\d+/)
  assert.equal(d.runtime.node, process.version)
  assert.ok('dsh' in d.runtime)
  assert.equal(d.services.services['maya-stt'].state, 'down')
  assert.match(d.services.services['maya-stt'].lastError, /maya-host:8201\/v1\/audio\/transcriptions/)
  assert.equal(d.latency.summary.turns, 1)
  assert.equal(d.latency.remoteAsrCalls.n, 1)
  assert.equal(d.providers['voice-policy'].held, 2)
  assert.equal(d.providers['voice-policy'].heard, REDACTED)
  assert.equal(d.providers['voice-policy'].lastHeard !== TRANSCRIPT, true)
  assert.match(d.providers.broken.error, /boom/)
})

await t('Copy diagnostics markdown: tables + JSON, no key, no transcript, no URL credentials', async () => {
  const md = diagnosticsMarkdown((await buildDiagnostics(deps())))
  assert.deepEqual(leaks(md), [], md)
  assert.match(md, /\| maya-stt \| down \| 3 \| 1 \|/)
  assert.match(md, /\| speechEndToFirstAudio \| 1 \| 1100 ms \| 1100 ms \|/)
  assert.match(md, /```json/)
  // a raw (unredacted) payload is redacted again in the browser path
  const raw = { ...(await buildDiagnostics(deps())), providers: { x: { text: TRANSCRIPT, apiKey: KEY } } }
  assert.deepEqual(leaks(diagnosticsMarkdown(raw)), [])
})

function fakeRes() {
  let done
  const p = new Promise((r) => (done = r))
  return {
    p,
    done,
    headers: {},
    status: 0,
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v
    },
  }
}
function routeWith(over = {}) {
  const calls = []
  const route = createDiagnosticsRoute({
    ...deps(),
    denyNonLoopback: () => (calls.push('loopback'), over.denyLoop === true),
    denyCrossOrigin: () => (calls.push('origin'), over.denyOrigin === true),
    rateOk: () => (calls.push('rate'), over.rate !== false),
    respondJson: (res, status, payload) => {
      res.status = status
      res.body = payload
      res.done?.()
    },
    ...over.deps,
  })
  return { route, calls }
}

await t('route: guards in order (loopback → origin → rate → method), no-store', async () => {
  let r = routeWith({ denyLoop: true })
  r.route({ method: 'GET' }, fakeRes())
  assert.deepEqual(r.calls, ['loopback'])
  r = routeWith({ denyOrigin: true })
  r.route({ method: 'GET' }, fakeRes())
  assert.deepEqual(r.calls, ['loopback', 'origin'])
  r = routeWith({ rate: false })
  let res = fakeRes()
  r.route({ method: 'GET' }, res)
  assert.equal(res.status, 429)
  r = routeWith()
  res = fakeRes()
  r.route({ method: 'POST' }, res)
  assert.equal(res.status, 405)
  assert.equal(res.headers.allow, 'GET')
  res = fakeRes()
  r.route({ method: 'GET' }, res)
  await res.p
  assert.equal(res.status, 200)
  assert.equal(res.body.active, true)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(leaks(JSON.stringify(res.body)), [])
})

await t('route rule 2: no remote service configured → { active: false } only (no snapshot calls)', async () => {
  let touched = 0
  const r = routeWith({ deps: { active: () => false, services: () => (touched++, {}), latency: () => (touched++, {}), models: () => (touched++, {}), providers: () => (touched++, []) } })
  const res = fakeRes()
  r.route({ method: 'GET' }, res)
  assert.deepEqual(res.body, { active: false })
  assert.equal(touched, 0)
})

await t('modelDirPresent: missing / empty / non-empty directory', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dshvm-diag-'))
  assert.equal(await modelDirPresent(dir, 'a/b'), false)
  mkdirSync(join(dir, 'a/b'), { recursive: true })
  assert.equal(await modelDirPresent(dir, 'a/b'), false)
  writeFileSync(join(dir, 'a/b/model.onnx'), 'x')
  assert.equal(await modelDirPresent(dir, 'a/b'), true)
  rmSync(dir, { recursive: true, force: true })
})

// --- Settings section render (no react-dom here: walk the element tree) ---
const outDir = mkdtempSync(join(tmpdir(), 'dshvm-diag-view-'))
const outfile = join(outDir, 'view.mjs')
await build({
  entryPoints: [fileURLToPath(new URL('../src/diagnostics-view.tsx', import.meta.url))],
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  outfile,
  logLevel: 'error',
  nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
})
const V = await import(pathToFileURL(outfile).href)

function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node.type === 'function') return textOf(node.type(node.props))
  if (node.type && typeof node.type === 'symbol') return textOf(node.props?.children) // Fragment
  return textOf(node.props?.children)
}

await t('DiagnosticsBody renders services, latency, models, providers, versions — no leaks', async () => {
  const d = { active: true, ...(await buildDiagnostics(deps())) }
  const text = textOf(V.DiagnosticsBody({ d }))
  assert.deepEqual(leaks(text), [])
  for (const s of ['maya-stt', 'maya-tts-http', 'maya-tts-ws', 'talker', 'speechEndToFirstAudio', '1100 ms', 'Kokoro int8', 'voice-policy', 'abc1234', process.version]) {
    assert.ok(text.includes(s), `missing ${s}`)
  }
})

await t('DiagnosticsSection: enabled=false renders nothing (rule 2: no new UI, no request)', async () => {
  const src = readFileSync(new URL('../src/diagnostics-view.tsx', import.meta.url), 'utf8')
  assert.match(src, /if \(!enabled\) return null/)
  assert.match(src, /if \(enabled\) load\(\)/)
  assert.match(src, /data\.active === false\) return null/)
})

await t('wiring: index.ts route + providers, settings-form section gated on remote ASR', async () => {
  const idx = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(idx, /path: `\$\{base\}\$\{DIAGNOSTICS_PATH\}`/)
  assert.match(idx, /active: remoteAsrOn,/)
  assert.match(idx, /services: \(\) => health\.snapshot\(\)/)
  assert.match(idx, /providers: \(\) => diagnosticsProviders/)
  assert.match(idx, /limiter\.hit\(`diagnostics:\$\{clientKey\(req\)\}`/)
  const sf = readFileSync(new URL('../src/settings-form.tsx', import.meta.url), 'utf8')
  assert.match(sf, /<DiagnosticsSection enabled=\{Boolean\(String\(value\.remoteAsrBaseUrl \?\? ''\)\.trim\(\)\)\} \/>/)
})

rmSync(outDir, { recursive: true, force: true })
console.log(`diagnostics: ${passed} passed`)

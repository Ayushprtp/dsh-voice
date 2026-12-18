/**
 * Maya patch P0-3: remote ASR in Settings → Voice Mode.
 * Covers: settings > bundle-config precedence, URL validation (form helper + host schema), the key stays on the
 * host (GET /settings, /config, POST echo, 0600 file, clearSecrets), live effect on createAsrRuntime, the
 * "Test connection" probe against a local stub (ok, 500, timeout, refused, redirect refused), the route guards,
 * and source-lock wiring.
 * Run: node test/remote-asr-settings.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, statSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-remote-asr-settings-'))
const srcDir = fileURLToPath(new URL('../src/', import.meta.url))
const bundle = async (entry, name, plugins = []) => {
  const outfile = join(dir, name)
  await build({ entryPoints: [join(srcDir, entry)], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error', plugins })
  return import(pathToFileURL(outfile).href)
}
const S = await bundle('remote-asr-settings.ts', 'ras.mjs')
const R = await bundle('remote-asr.ts', 'ra.mjs')

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

// --- stub ASR server ---
const seen = []
const server = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    seen.push({ url: req.url, auth: req.headers.authorization ?? null, size: body.length, wav: body.includes(Buffer.from('WAVE')) })
    const mode = req.url.split('/')[1]
    if (mode === 'ok') return res.end(JSON.stringify({ text: '' }))
    if (mode === 'err500') { res.statusCode = 500; return res.end('boom') }
    if (mode === 'notjson') return res.end('<html>')
    if (mode === 'redirect') { res.statusCode = 302; res.setHeader('location', 'http://example.com/'); return res.end() }
    if (mode === 'slow') return setTimeout(() => { try { res.end('{}') } catch {} }, 3000)
    res.statusCode = 404; res.end()
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const base = (mode) => `http://127.0.0.1:${port}/${mode}/v1`
// a port that is surely closed: bind, read, close
const closedPort = await new Promise((r) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)) }) })
const opts = (url, extra = {}) => ({ baseUrl: url, model: 'maya-transcribe', language: '', apiKey: '', hidePartials: true, timeoutMs: 1500, onFailure: 'drop', ...extra })

// ---------------- pure helpers ----------------
await t('precedence: settings value > bundle config > default; empty URL = null (upstream)', () => {
  const cfg = { baseUrl: 'http://cfg:8201/v1', model: 'cfg-model', language: 'hi', apiKey: 'cfg-key', hidePartials: true, timeoutMs: 9000, onFailure: 'drop', failureNotice: 'cfg notice' }
  // no settings: config is used as-is
  const a = S.effectiveRemoteAsr({}, cfg)
  assert.deepEqual(a, { baseUrl: 'http://cfg:8201/v1', model: 'cfg-model', language: 'hi', apiKey: 'cfg-key', hidePartials: true, timeoutMs: 9000, onFailure: 'drop', failureNotice: 'cfg notice' })
  // baseline from config, then a panel override wins
  const vset = { ...S.remoteAsrSettingsFromConfig(cfg), remoteAsrBaseUrl: ' http://panel:8201/v1 ', remoteAsrOnFailure: 'local', remoteAsrHidePartials: false, remoteAsrTimeoutMs: 2000 }
  assert.equal(S.remoteAsrSettingsFromConfig(cfg).remoteAsrApiKey, '', 'config key is never mirrored into settings')
  const b = S.effectiveRemoteAsr(vset, cfg)
  assert.equal(b.baseUrl, 'http://panel:8201/v1'); assert.equal(b.onFailure, 'local'); assert.equal(b.hidePartials, false); assert.equal(b.timeoutMs, 2000)
  assert.equal(b.model, 'cfg-model'); assert.equal(b.apiKey, 'cfg-key', 'empty panel key falls back to config key')
  assert.equal(S.effectiveRemoteAsr({ ...vset, remoteAsrApiKey: ' panel-key ' }, cfg).apiKey, 'panel-key')
  // panel clears the URL → off even if config has one
  assert.equal(S.effectiveRemoteAsr({ ...vset, remoteAsrBaseUrl: '' }, cfg), null)
  // nothing configured anywhere → null (rule 1)
  assert.equal(S.effectiveRemoteAsr(S.remoteAsrSettingsFromConfig(undefined), undefined), null)
  assert.equal(S.effectiveRemoteAsr(null, null), null)
  assert.deepEqual(S.remoteAsrSettingsFromConfig(undefined), S.REMOTE_ASR_SETTING_DEFAULTS)
})

await t('URL validation: http(s) only, no credentials, empty allowed (= off)', () => {
  for (const ok of ['', '  ', 'http://192.168.0.10:8201/v1', 'https://asr.example.com/v1/', 'http://h:1/v1/audio/transcriptions']) {
    assert.equal(S.remoteAsrUrlProblem(ok), null, ok)
    assert.ok(S.REMOTE_ASR_URL_PATTERN.test(ok), ok)
  }
  assert.equal(S.remoteAsrUrlProblem('ftp://h/v1'), 'scheme')
  assert.equal(S.remoteAsrUrlProblem('file:///etc/passwd'), 'scheme')
  assert.equal(S.remoteAsrUrlProblem('http://user:pw@h/v1'), 'credentials')
  assert.equal(S.remoteAsrUrlProblem('not a url'), 'invalid')
  assert.equal(S.remoteAsrUrlProblem(42), 'invalid')
  for (const bad of ['ftp://h/v1', 'http://user:pw@h/v1', 'javascript:alert(1)', 'h:8201/v1']) assert.ok(!S.REMOTE_ASR_URL_PATTERN.test(bad), bad)
})

// ---------------- probe ----------------
await t('probe ok: silence WAV posted to {base}/audio/transcriptions with Bearer; result has no key', async () => {
  seen.length = 0
  const r = await R.probeRemoteAsr(opts(base('ok'), { apiKey: 'sk-secret-123' }))
  assert.equal(r.ok, true); assert.equal(r.status, 200); assert.equal(typeof r.ms, 'number'); assert.equal(r.error, undefined)
  assert.equal(seen[0].url, '/ok/v1/audio/transcriptions'); assert.equal(seen[0].auth, 'Bearer sk-secret-123'); assert.ok(seen[0].wav)
  assert.ok(!JSON.stringify(r).includes('sk-secret'))
  const w = R.probeWav(); assert.equal(w.length, 44 + 8000 * 2)
})
await t('probe HTTP 500 → { ok:false, status:500, error:http_error }', async () => {
  const r = await R.probeRemoteAsr(opts(base('err500')))
  assert.deepEqual({ ok: r.ok, status: r.status, error: r.error }, { ok: false, status: 500, error: 'http_error' })
  assert.equal((await R.probeRemoteAsr(opts(base('notjson')))).error, 'bad_response')
})
await t('probe timeout → error:timeout, bounded by timeoutMs', async () => {
  const t0 = Date.now()
  const r = await R.probeRemoteAsr(opts(base('slow'), { timeoutMs: 1000 }))
  assert.equal(r.error, 'timeout'); assert.equal(r.status, 0); assert.ok(Date.now() - t0 < 2500)
})
await t('probe connection refused → error:refused', async () => {
  const r = await R.probeRemoteAsr(opts(`http://127.0.0.1:${closedPort}/v1`))
  assert.equal(r.ok, false); assert.equal(r.error, 'refused')
})
await t('probe redirect refused → error:redirect (audio never follows)', async () => {
  const r = await R.probeRemoteAsr(opts(base('redirect')))
  assert.equal(r.ok, false); assert.equal(r.error, 'redirect'); assert.equal(r.status, 0)
})
await t('probe not configured / invalid URL: no network call', async () => {
  seen.length = 0
  assert.equal((await R.probeRemoteAsr(null)).error, 'not_configured')
  assert.equal((await R.probeRemoteAsr(opts('  '))).error, 'not_configured')
  assert.equal((await R.probeRemoteAsr(opts('file:///etc/passwd'))).error, 'invalid_url')
  assert.equal((await R.probeRemoteAsr(opts('http://u:p@127.0.0.1/v1'))).error, 'invalid_url')
  assert.equal(seen.length, 0)
})

// ---------------- real host (path B settings file) ----------------
const home = mkdtempSync(join(dir, 'home-'))
globalThis.__asrOpts = null
const stubs = {
  'msedge-tts': 'export const OUTPUT_FORMAT = {}; export class MsEdgeTTS { async setMetadata() {} async close() {} async getVoices() { return [] } toStream() { return { audioStream: (async function*(){})() } } }',
  'asr-host.ts': 'export function createAsrRuntime(o) { globalThis.__asrOpts = o; return { modelStatus: () => ({asr:{ready:false},vad:{ready:false},sense:{enabled:false,ready:false}}), warmup(){}, warmupSense(){}, reset(){}, dispose(){}, markStale(){} } } export function handleAsrRequest(){}',
  'tts-local.ts': "export function createSherpaVitsEngine(){} export function createSherpaKokoroEngine(){} export const TTS_MODEL_REPO=''; export function kokoroModelDir(){return ''}",
}
const H = await bundle('index.ts', 'host.mjs', [{ name: 'stubs', setup(b) {
  b.onResolve({ filter: /.*/ }, (a) => { const n = a.path.split('/').pop(); if (stubs[n]) return { path: n, namespace: 'stub' } })
  b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }))
} }])
const routes = new Map(); const disposers = []
const cfgKey = 'cfg-key-777'
H.apply({
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return d },
  on() { return () => {} },
  get(name) { if (name === 'sessions') return { get: (id) => ({ id }) }; if (name === 'profileContext') return { home } },
  webServer: { register(r) { routes.set(r.path, r.handler); return () => routes.delete(r.path) } },
}, { enabled: true, cacheDir: dir, ttsEngine: 'edge', allowLan: false, allowCustomModelHost: false,
  remoteAsr: { baseUrl: base('ok'), model: 'cfg-model', language: '', apiKey: cfgKey, hidePartials: true, timeoutMs: 5000, onFailure: 'drop', failureNotice: 'cfg notice' } })

const call = (path, { method = 'GET', body, ip = '127.0.0.1', headers = {} } = {}) => new Promise((resolve) => {
  const req = new EventEmitter(); const res = new EventEmitter()
  Object.assign(req, { socket: { remoteAddress: ip }, headers: { host: 'localhost', ...headers }, url: path, method, pause() {}, resume() {}, destroy() {} })
  Object.assign(res, { statusCode: 200, writeHead(c) { this.statusCode = c }, setHeader() {}, write() { return true },
    end(b) { this.body = b; resolve({ status: this.statusCode, text: String(b ?? ''), json: (() => { try { return JSON.parse(String(b)) } catch { return null } })() }) } })
  routes.get(path)(req, res)
  if (method === 'POST') { if (body !== undefined) req.emit('data', Buffer.from(JSON.stringify(body))); req.emit('end') }
})
const settingsFile = join(home, 'voice-mode.settings.json')

await t('host baseline: GET /settings shows bundle remoteAsr values, never the key; keys.* booleans only', async () => {
  const r = await call('/voice-mode/settings')
  assert.equal(r.status, 200)
  assert.equal(r.json.value.remoteAsrBaseUrl, base('ok')); assert.equal(r.json.value.remoteAsrModel, 'cfg-model')
  assert.equal(r.json.value.remoteAsrApiKey, '')
  assert.equal(r.json.keys.remoteAsrApiKey, true); assert.equal(r.json.keysFromConfig.remoteAsrApiKey, true)
  assert.ok(!r.text.includes(cfgKey))
  assert.equal(globalThis.__asrOpts.remoteAsr().baseUrl, base('ok'))
  assert.equal(globalThis.__asrOpts.remoteAsr().apiKey, cfgKey)
})

await t('POST settings: panel override wins live (createAsrRuntime getter), key saved 0600 but never echoed', async () => {
  const r = await call('/voice-mode/settings', { method: 'POST', body: { remoteAsrBaseUrl: base('ok') + '/', remoteAsrModel: 'panel-model', remoteAsrApiKey: 'sk-panel-999', remoteAsrOnFailure: 'local', remoteAsrTimeoutMs: 2500 } })
  assert.equal(r.status, 200, r.text)
  assert.equal(r.json.value.remoteAsrApiKey, ''); assert.ok(!r.text.includes('sk-panel-999'))
  const eff = globalThis.__asrOpts.remoteAsr()
  assert.equal(eff.model, 'panel-model'); assert.equal(eff.apiKey, 'sk-panel-999'); assert.equal(eff.onFailure, 'local'); assert.equal(eff.timeoutMs, 2500)
  assert.ok(readFileSync(settingsFile, 'utf8').includes('sk-panel-999'))
  if (process.platform !== 'win32') assert.equal(statSync(settingsFile).mode & 0o777, 0o600)
  const g = await call('/voice-mode/settings')
  assert.ok(!g.text.includes('sk-panel-999')); assert.equal(g.json.keys.remoteAsrApiKey, true); assert.equal(g.json.value.remoteAsrModel, 'panel-model')
  const c = await call('/voice-mode/config')
  assert.equal(c.status, 200); assert.ok(!c.text.includes('sk-panel-999')); assert.ok(!c.text.includes(cfgKey)); assert.ok(!/remoteAsrApiKey|apiKey/.test(c.text))
})

await t('host URL validation: invalid / credential URLs → 400, nothing saved', async () => {
  for (const bad of ['ftp://h/v1', 'http://user:pw@h/v1', 'javascript:alert(1)']) {
    const r = await call('/voice-mode/settings', { method: 'POST', body: { remoteAsrBaseUrl: bad } })
    assert.equal(r.status, 400, bad)
  }
  assert.ok(!readFileSync(settingsFile, 'utf8').includes('ftp://'))
  assert.equal(globalThis.__asrOpts.remoteAsr().model, 'panel-model')
})

await t('Test connection route: probes the saved config, returns { ok, ms, status }, never the key', async () => {
  seen.length = 0
  const r = await call('/voice-mode/remote-asr/test', { method: 'POST', body: { baseUrl: 'http://evil.example/v1', apiKey: 'x' } })
  assert.equal(r.status, 200); assert.equal(r.json.ok, true); assert.equal(r.json.status, 200); assert.equal(typeof r.json.ms, 'number')
  assert.equal(seen.length, 1); assert.equal(seen[0].url, '/ok/v1/audio/transcriptions'); assert.equal(seen[0].auth, 'Bearer sk-panel-999')
  assert.ok(!r.text.includes('sk-panel')); assert.ok(!r.text.includes('evil'))
  await call('/voice-mode/settings', { method: 'POST', body: { remoteAsrBaseUrl: base('err500') } })
  const e = await call('/voice-mode/remote-asr/test', { method: 'POST' })
  assert.deepEqual([e.json.ok, e.json.status, e.json.error], [false, 500, 'http_error'])
  await call('/voice-mode/settings', { method: 'POST', body: { remoteAsrBaseUrl: base('redirect') } })
  assert.equal((await call('/voice-mode/remote-asr/test', { method: 'POST' })).json.error, 'redirect')
})

await t('Test connection route guards: GET 405, LAN 403 (allowLan=false), cross-origin 403, 10/min → 429', async () => {
  assert.equal((await call('/voice-mode/remote-asr/test')).status, 405)
  assert.equal((await call('/voice-mode/remote-asr/test', { method: 'POST', ip: '192.168.1.50' })).status, 403)
  assert.equal((await call('/voice-mode/remote-asr/test', { method: 'POST', headers: { origin: 'http://evil.example' } })).status, 403)
  let last = 0
  for (let i = 0; i < 12; i++) last = (await call('/voice-mode/remote-asr/test', { method: 'POST' })).status
  assert.equal(last, 429)
})

await t('clearSecrets: panel key cleared → falls back to bundle key; empty panel URL → remote ASR off (null)', async () => {
  const r = await call('/voice-mode/settings', { method: 'POST', body: { clearSecrets: ['remoteAsrApiKey'] } })
  assert.equal(r.status, 200)
  assert.ok(!readFileSync(settingsFile, 'utf8').includes('sk-panel-999'))
  assert.equal(globalThis.__asrOpts.remoteAsr().apiKey, cfgKey)
  const g = await call('/voice-mode/settings')
  assert.equal(g.json.keys.remoteAsrApiKey, true); assert.equal(g.json.keysFromConfig.remoteAsrApiKey, true)
  await call('/voice-mode/settings', { method: 'POST', body: { remoteAsrBaseUrl: '' } })
  assert.equal(globalThis.__asrOpts.remoteAsr(), null)
  seen.length = 0
  const p = await call('/voice-mode/remote-asr/test', { method: 'POST', headers: { 'x-forwarded-for': '10.9.9.9' } }) // fresh limiter bucket
  assert.equal(p.status, 200); assert.equal(p.json.error, 'not_configured'); assert.equal(seen.length, 0)
})

for (const d of disposers.reverse()) try { d() } catch {}

await t('wiring (source lock): index uses effective settings, route uses guards + limiter, form + strings present', () => {
  const idx = readFileSync(join(srcDir, 'index.ts'), 'utf8')
  // A1: the getter adds the host-only allowedHosts to the same effective options.
  assert.match(idx, /remoteAsr: \(\) => remoteAsrWithAllowlist\(\)/)
  assert.match(idx, /const remoteAsrWithAllowlist = \(\) => \{\n\s+const o = effectiveRemoteAsr\(vset, config\.remoteAsr\)/)
  assert.match(idx, /const remoteAsrOn = \(\): boolean => effectiveRemoteAsr\(vset, config\.remoteAsr\) !== null/)
  assert.match(idx, /\.\.\.remoteAsrSettingsFromConfig\(config\.remoteAsr\)/)
  assert.match(idx, /remoteAsrBaseUrl: z\.string\(\)\.max\(2048\)\.pattern\(REMOTE_ASR_URL_PATTERN\)/)
  assert.match(idx, /remoteAsrApiKey: z\.string\(\)\.role\('secret'\)/)
  assert.match(idx, /path: `\$\{base\}\$\{REMOTE_ASR_TEST_PATH\}`,\n\s*handler: remoteAsrTestHandler\(\{\n\s*denyNonLoopback,\n\s*denyCrossOrigin,\n\s*allow: \(req\) => limiter\.hit\(`remote-asr-test:\$\{clientKey\(req\)\}`, 10, 60000\)/)
  assert.match(idx, /openaiApiKeys: \{\} as Record<string, string>, remoteAsrApiKey: '' \}/)
  const view = readFileSync(join(srcDir, 'settings-view.ts'), 'utf8')
  assert.match(view, /SECRET_SETTING_KEYS = \[[^\]]*'remoteAsrApiKey'/)
  const route = readFileSync(join(srcDir, 'remote-asr-route.ts'), 'utf8')
  const h = route.slice(route.indexOf('return (req, res) =>'))
  const order = ['d.denyNonLoopback(', "req.method !== 'POST'", 'd.denyCrossOrigin(', 'd.allow(', 'probe(d.options())'].map((x) => h.indexOf(x))
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), `guard order: ${order}`)
  assert.ok(!/req\.on\('data'/.test(route), 'route must not read a URL/key from the request')
  const ra = readFileSync(join(srcDir, 'remote-asr.ts'), 'utf8')
  assert.match(ra.slice(ra.indexOf('export async function probeRemoteAsr')), /guardedFetch\(url, \{[\s\S]{0,80}redirect: 'error'/) // A1: through the allowlist
  const sf = readFileSync(join(srcDir, 'settings-form.tsx'), 'utf8')
  for (const f of ['remoteAsrBaseUrl', 'remoteAsrModel', 'remoteAsrLanguage', 'remoteAsrApiKey', 'remoteAsrTimeoutMs', 'remoteAsrOnFailure', 'remoteAsrHidePartials', 'remoteAsrFailureNotice']) {
    assert.ok(sf.includes(`<Row name="${f}"`), f)
  }
  assert.match(sf, /<RemoteAsrTestButton /)
  const form = readFileSync(join(srcDir, 'remote-asr-settings-form.tsx'), 'utf8')
  assert.match(form, /remoteAsrUrlProblem\(next\) !== null/)
  assert.ok(!/apiKey|remoteAsrApiKey/.test(form.replace(/\/\*[\s\S]*?\*\//g, '')), 'test widget must not send a key')
  const cli = readFileSync(join(srcDir, 'client.tsx'), 'utf8')
  assert.ok(!cli.includes('remoteAsrApiKey'))
  assert.ok(existsSync(new URL('../../../docs/adr/0013-remote-tts-trust-boundary.md', import.meta.url)))
  assert.match(readFileSync(new URL('../../../docs/adr/0013-remote-tts-trust-boundary.md', import.meta.url), 'utf8'), /remote ASR follows the same trust boundary/)
})

server.close()
rmSync(dir, { recursive: true, force: true })
console.log(`\nremote-asr-settings：${passed} 项通过`)

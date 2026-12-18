/**
 * Maya patch A1: host allowlist for every outbound URL (src/host-allowlist.ts) and its call sites.
 * Run: node test/host-allowlist.test.mjs (offline; DNS is stubbed, servers listen on 127.0.0.1).
 *
 * Covers: blocked / allowed host, IP vs hostname, IPv6 (bracketed, bare, CIDR), wildcard, empty list = loopback
 * only, metadata / link-local always blocked (literal, listed, IPv4-mapped, DNS answer), DNS name resolving to a
 * blocked IP, DNS failure, invalid URLs; pinning (fetch and WebSocket connect to the CHECKED address with the
 * original Host header); redirect refused; every wired call site (remote ASR, probe, preview, host-check, Maya
 * WebSocket, OpenAI TTS, talker) refuses a blocked host without any network request; the OpenAI TTS rule-2 switch;
 * index/settings wiring (host-only key, not a browser setting); Settings strings.
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import tls from 'node:tls'
import { readFileSync } from 'node:fs'
import {
  checkOutboundUrl,
  closePinnedAgents,
  createAllowlistedFetch,
  guardedFetch,
  guardOutbound,
  isHostNotAllowed,
  openAiTtsGuardActive,
  OutboundBlockedError,
  parseAllowedHosts,
} from '../src/host-allowlist.ts'
import { remoteTranscribe, probeRemoteAsr } from '../src/remote-asr.ts'
import { RemoteAsrPreview } from '../src/remote-asr-preview.ts'
import { remoteAsrHostCheck, remoteAsrHostCheckHandler } from '../src/remote-asr-host-check.ts'
import { MayaStreamTtsEngine } from '../src/tts-maya-stream.ts'
import { OpenAiTtsEngine } from '../src/tts-openai.ts'
import { createTalker } from '../src/talker.ts'
import { zh, en } from '../src/strings.ts'
import { startWsStub } from './helpers/ws-stub.mjs'

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log('  ✓ ' + name)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Stub DNS: name → addresses; unknown name → ENOTFOUND. Records every lookup. */
function stubDns(table) {
  const asked = []
  const lookup = async (host) => {
    asked.push(host)
    const a = table[host]
    if (!a) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' })
    return a.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
  }
  return { lookup, asked }
}

/** Replace global fetch with a counter (restored by the returned function). */
function countFetch(impl) {
  const real = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    calls.push(String(input instanceof Request ? input.url : input))
    if (impl) return impl(input, init)
    throw new Error('network must not be used')
  }
  return { calls, restore: () => (globalThis.fetch = real) }
}

const SECOND = [new Float32Array(16000)]

// ---------- checkOutboundUrl: pure rules ----------

await t('empty list = loopback only (127/8, ::1, localhost); everything else not_allowed', async () => {
  const dns = stubDns({ localhost: ['127.0.0.1', '::1'], 'maya.lan': ['10.0.0.5'] })
  for (const u of ['http://127.0.0.1:8201/v1', 'http://127.9.9.9/', 'http://[::1]:8202/v1', 'ws://localhost:8202/v1/tts/stream']) {
    const r = await checkOutboundUrl(u, [], { lookup: dns.lookup })
    assert.equal(r.ok, true, u)
  }
  const ok = await checkOutboundUrl('http://localhost:8201/v1', [], { lookup: dns.lookup })
  assert.equal(ok.address, '127.0.0.1', 'chosen address returned')
  assert.deepEqual(await checkOutboundUrl('http://10.0.0.5:8201/v1', [], { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' })
  assert.deepEqual(await checkOutboundUrl('http://maya.lan:8201/v1', [], { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' })
  assert.deepEqual(await checkOutboundUrl('https://api.openai.com/v1', [], { lookup: stubDns({ 'api.openai.com': ['104.18.0.1'] }).lookup }), { ok: false, reason: 'not_allowed' })
})

await t('allowed host: exact hostname (case-insensitive, trailing dot), IP literal and CIDR', async () => {
  const dns = stubDns({ 'maya.lan': ['10.0.0.5'], 'other.lan': ['10.0.0.6'] })
  const list = ['  MAYA.lan. ', '100.64.1.5', '192.168.50.0/24']
  assert.equal((await checkOutboundUrl('http://Maya.LAN:8201/v1', list, { lookup: dns.lookup })).ok, true)
  assert.equal((await checkOutboundUrl('http://100.64.1.5:8201/v1', list, { lookup: dns.lookup })).ok, true)
  assert.equal((await checkOutboundUrl('http://192.168.50.77:8202/v1', list, { lookup: dns.lookup })).ok, true)
  assert.deepEqual(await checkOutboundUrl('http://192.168.51.1/', list, { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' })
  assert.deepEqual(await checkOutboundUrl('http://other.lan/', list, { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' })
})

await t('IP vs hostname: a listed IP does not allow an unrelated name, but a name resolving only to listed IPs is allowed', async () => {
  const dns = stubDns({ 'maya.lan': ['100.64.1.5'], 'mixed.lan': ['100.64.1.5', '8.8.8.8'] })
  const r = await checkOutboundUrl('http://maya.lan:8201/v1', ['100.64.1.5'], { lookup: dns.lookup })
  assert.equal(r.ok, true)
  assert.equal(r.address, '100.64.1.5')
  assert.deepEqual(await checkOutboundUrl('http://mixed.lan/', ['100.64.1.5'], { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' }, 'every address must be allowed')
  // A listed hostname does not allow its IP literal.
  assert.deepEqual(await checkOutboundUrl('http://100.64.1.5/', ['maya.lan'], { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' })
  // IP literals never trigger a DNS lookup.
  assert.equal(dns.asked.includes('100.64.1.5'), false)
})

await t('IPv6: bracketed and bare entries, CIDR, URL with brackets', async () => {
  const list = ['[fd7a:115c:a1e0::5]', 'fd7a:115c:a1e0::6', 'fd00:1234::/32']
  for (const u of ['http://[fd7a:115c:a1e0::5]:8201/v1', 'ws://[FD7A:115C:A1E0::6]:8202/v1/tts/stream', 'http://[fd00:1234:9::1]/']) {
    const r = await checkOutboundUrl(u, list)
    assert.equal(r.ok, true, u)
  }
  const r = await checkOutboundUrl('http://[fd7a:115c:a1e0::5]/', list)
  assert.equal(r.address, 'fd7a:115c:a1e0::5', 'address without brackets')
  assert.deepEqual(await checkOutboundUrl('http://[fd7a:115c:a1e0::7]/', list), { ok: false, reason: 'not_allowed' })
  assert.deepEqual(await checkOutboundUrl('http://[2001:db8::1]/', []), { ok: false, reason: 'not_allowed' })
})

await t('wildcard *.suffix matches subdomains only, and the resolved address is still checked', async () => {
  const dns = stubDns({ 'maya.office.lan': ['10.1.0.5'], 'office.lan': ['10.1.0.1'], 'evil.office.lan': ['169.254.169.254'], 'xoffice.lan': ['10.1.0.9'] })
  const list = ['*.office.lan']
  assert.equal((await checkOutboundUrl('http://maya.office.lan/', list, { lookup: dns.lookup })).ok, true)
  assert.deepEqual(await checkOutboundUrl('http://office.lan/', list, { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' }, 'apex not included')
  assert.deepEqual(await checkOutboundUrl('http://xoffice.lan/', list, { lookup: dns.lookup }), { ok: false, reason: 'not_allowed' }, 'suffix needs a dot boundary')
  assert.deepEqual(await checkOutboundUrl('http://evil.office.lan/', list, { lookup: dns.lookup }), { ok: false, reason: 'blocked_address' })
  const p = parseAllowedHosts(['*', '*.', 'a b', '10.0.0.0/99', 'ok.lan', '*.ok.lan', '::1/129'])
  assert.deepEqual(p.invalid, ['*', '*.', 'a b', '10.0.0.0/99', '::1/129'], 'invalid entries reported and ignored')
})

await t('metadata / link-local always blocked: literal, listed, IPv4-mapped IPv6, decimal form, fe80::/10', async () => {
  const meta = ['http://169.254.169.254/latest/meta-data', 'http://[::ffff:169.254.169.254]/', 'http://2852039166/', 'http://[fe80::1]/', 'http://[fd00:ec2::254]/', 'http://0.0.0.0:8201/', 'http://100.100.100.200/']
  for (const u of meta) {
    assert.deepEqual(await checkOutboundUrl(u, ['169.254.169.254', '169.254.0.0/16', 'fe80::/10', '0.0.0.0/0', '::/0']), { ok: false, reason: 'blocked_address' }, u)
  }
  // ...while a listed CIDR still works for normal addresses
  assert.equal((await checkOutboundUrl('http://100.100.100.100/', ['100.64.0.0/10'])).ok, true)
})

await t('DNS: a listed name resolving to a blocked IP is refused (resolved once); lookup failure = dns_failed', async () => {
  const dns = stubDns({ 'maya.lan': ['10.0.0.5', '169.254.169.254'], 'v6meta.lan': ['fe80::abcd'], 'mapped.lan': ['::ffff:169.254.169.254'] })
  assert.deepEqual(await checkOutboundUrl('http://maya.lan:8201/v1', ['maya.lan'], { lookup: dns.lookup }), { ok: false, reason: 'blocked_address' })
  assert.deepEqual(await checkOutboundUrl('http://v6meta.lan/', ['v6meta.lan'], { lookup: dns.lookup }), { ok: false, reason: 'blocked_address' })
  assert.deepEqual(await checkOutboundUrl('http://mapped.lan/', ['mapped.lan'], { lookup: dns.lookup }), { ok: false, reason: 'blocked_address' })
  assert.equal(dns.asked.filter((h) => h === 'maya.lan').length, 1, 'one lookup per check')
  assert.deepEqual(await checkOutboundUrl('http://nowhere.lan/', ['nowhere.lan'], { lookup: dns.lookup }), { ok: false, reason: 'dns_failed' })
  assert.deepEqual(await checkOutboundUrl('http://empty.lan/', ['empty.lan'], { lookup: async () => [] }), { ok: false, reason: 'dns_failed' })
})

await t('invalid URLs: bad scheme, credentials, garbage', async () => {
  for (const u of ['ftp://127.0.0.1/', 'file:///etc/passwd', 'http://user:pw@127.0.0.1/', 'not a url', 'javascript:alert(1)', '']) {
    assert.deepEqual(await checkOutboundUrl(u, ['127.0.0.1']), { ok: false, reason: 'invalid_url' }, u)
  }
})

// ---------- pinning + redirects (real local servers) ----------

const seen = []
const server = http.createServer((req, res) => {
  seen.push({ url: req.url, host: req.headers.host })
  if (req.url.startsWith('/redirect')) {
    res.statusCode = 302
    res.setHeader('location', 'http://127.0.0.1:1/elsewhere')
    return res.end()
  }
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ text: 'ok', host: req.headers.host }))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port

await t('fetch is pinned to the checked address; Host header keeps the hostname', async () => {
  // `maya.test.invalid` cannot resolve for real: the request only works if it connects to the checked IP.
  const dns = stubDns({ 'maya.test.invalid': ['127.0.0.1'] })
  const res = await guardedFetch(`http://maya.test.invalid:${port}/v1/x`, { method: 'GET' }, ['maya.test.invalid'], { lookup: dns.lookup })
  const j = await res.json()
  assert.equal(j.host, `maya.test.invalid:${port}`)
  assert.equal(dns.asked.length, 1, 'resolved once, by the check')
})

await t('https: TLS SNI carries the hostname while the socket goes to the checked IP', async () => {
  const sni = []
  const tlsServer = tls.createServer({ SNICallback: (name, cb) => { sni.push(name); cb(new Error('test: stop after ClientHello')) } })
  await new Promise((r) => tlsServer.listen(0, '127.0.0.1', r))
  const tport = tlsServer.address().port
  try {
    await assert.rejects(guardedFetch(`https://secure.test.invalid:${tport}/v1`, {}, ['secure.test.invalid'], { lookup: stubDns({ 'secure.test.invalid': ['127.0.0.1'] }).lookup }))
    assert.deepEqual(sni, ['secure.test.invalid'], 'SNI = hostname, connection reached the pinned 127.0.0.1')
  } finally {
    await new Promise((r) => tlsServer.close(r))
  }
})

await t('rebinding: the HTTP client never re-resolves (second answer would be blocked)', async () => {
  let n = 0
  const lookup = async () => (n++ === 0 ? [{ address: '127.0.0.1', family: 4 }] : [{ address: '169.254.169.254', family: 4 }])
  const res = await guardedFetch(`http://rebind.test.invalid:${port}/v1/y`, {}, ['rebind.test.invalid'], { lookup })
  assert.equal(res.status, 200)
  await res.text()
  assert.equal(n, 1, 'only the allowlist check looked the name up')
})

await t('redirect refused even when the target is allowed', async () => {
  await assert.rejects(guardedFetch(`http://127.0.0.1:${port}/redirect`, { redirect: 'follow' }, []), (e) => /redirect/i.test(String(e?.cause?.message ?? e?.message)))
  assert.equal(seen.filter((s) => s.url === '/elsewhere').length, 0)
})

await t('remote ASR over a pinned hostname works end to end (real server)', async () => {
  const dns = stubDns({ 'asr.test.invalid': ['127.0.0.1'] })
  const text = await remoteTranscribe(SECOND, { baseUrl: `http://asr.test.invalid:${port}/v1`, model: 'm', language: '', apiKey: '', hidePartials: true, timeoutMs: 3000, onFailure: 'drop', allowedHosts: ['asr.test.invalid'], lookup: dns.lookup })
  assert.equal(text, 'ok')
  assert.equal(seen.at(-1).url, '/v1/audio/transcriptions')
  assert.equal(seen.at(-1).host, `asr.test.invalid:${port}`)
})

await t('Maya WebSocket is pinned to the checked address (global WebSocket + dispatcher)', async () => {
  const s = await startWsStub((conn, msg) => {
    if (msg.type !== 'speak') return
    const cid = Buffer.from(msg.context_id)
    const head = Buffer.alloc(4)
    head.writeUInt32LE(cid.length)
    conn.binary(Buffer.concat([head, cid, Buffer.alloc(3840, 1)]))
    conn.json({ type: 'end', context_id: msg.context_id })
  })
  const url = s.url.replace('127.0.0.1', 'tts.test.invalid')
  const dns = stubDns({ 'tts.test.invalid': ['127.0.0.1'] })
  const httpCalls = []
  const fakeHttp = { mime: 'audio/wav', updateVoice() {}, async synthesize() { httpCalls.push(1); return Buffer.alloc(0) }, async synthesizeWithMime() { httpCalls.push(1); return { buf: Buffer.alloc(0), mime: 'audio/wav' } }, async close() {} }
  const e = new MayaStreamTtsEngine({ wsUrl: url, voice: 'v', http: fakeHttp, leadMs: 0, guard: (u) => guardOutbound(u, ['tts.test.invalid'], { lookup: dns.lookup }) })
  try {
    const chunks = []
    const r = await e.synthesizeStreaming('Namaste.', (c) => (chunks.push(c), true))
    assert.equal(r, null, 'streamed')
    assert.ok(chunks.length >= 1)
    assert.equal(httpCalls.length, 0)
    assert.equal(s.handshakes[0].headers.host, url.replace(/^ws:\/\//, '').replace(/\/.*$/, ''), 'Host header keeps the hostname')
  } finally {
    await e.close()
    await s.close()
  }
})

// ---------- every call site refuses a blocked host without a network request ----------

const BLOCKED = 'http://10.255.0.1:8201/v1'

await t('remote ASR remoteTranscribe: OutboundBlockedError, no fetch', async () => {
  const f = countFetch()
  try {
    await assert.rejects(remoteTranscribe(SECOND, { baseUrl: BLOCKED, model: 'm', language: '', apiKey: 'sk-secret', hidePartials: true, timeoutMs: 3000, onFailure: 'drop' }), (e) => e instanceof OutboundBlockedError && isHostNotAllowed(e) && e.reason === 'not_allowed')
    await assert.rejects(remoteTranscribe(SECOND, { baseUrl: 'http://169.254.169.254/v1', model: 'm', language: '', apiKey: '', hidePartials: true, timeoutMs: 3000, onFailure: 'drop', allowedHosts: ['169.254.169.254'] }), (e) => e.reason === 'blocked_address')
    assert.equal(f.calls.length, 0)
  } finally {
    f.restore()
  }
})

await t('Test connection (probeRemoteAsr): error host_not_allowed, no fetch', async () => {
  const f = countFetch()
  try {
    const r = await probeRemoteAsr({ baseUrl: BLOCKED, model: 'm', language: '', apiKey: '', hidePartials: true, timeoutMs: 3000, onFailure: 'drop', allowedHosts: ['127.0.0.1'] })
    assert.equal(r.ok, false)
    assert.equal(r.error, 'host_not_allowed')
    assert.equal(r.detail, 'not_allowed')
    const d = await probeRemoteAsr({ baseUrl: 'http://gone.lan/v1', model: 'm', language: '', apiKey: '', hidePartials: true, timeoutMs: 3000, onFailure: 'drop', allowedHosts: ['gone.lan'], lookup: stubDns({}).lookup })
    assert.equal(d.error, 'network')
    assert.equal(d.detail, 'ENOTFOUND')
    assert.equal(f.calls.length, 0)
  } finally {
    f.restore()
  }
})

await t('remote preview: blocked host fails silently, no fetch', async () => {
  const f = countFetch()
  try {
    const p = new RemoteAsrPreview()
    const o = { baseUrl: BLOCKED, model: 'm', language: '', apiKey: '', hidePartials: true, timeoutMs: 3000, onFailure: 'drop', partialIntervalMs: 500 }
    assert.equal(p.tick('s1', 1, SECOND, o), undefined)
    await sleep(20)
    assert.equal(p.inflight('s1'), false, 'failure cleared the in-flight slot')
    assert.equal(f.calls.length, 0)
    p.dispose()
  } finally {
    f.restore()
  }
})

await t('host-check route: host_not_allowed for the saved URL; ok for loopback; no input taken', async () => {
  assert.deepEqual(await remoteAsrHostCheck({ baseUrl: BLOCKED, allowedHosts: [] }), { ok: false, error: 'host_not_allowed', reason: 'not_allowed' })
  assert.deepEqual(await remoteAsrHostCheck({ baseUrl: 'http://127.0.0.1:8201/v1', allowedHosts: [] }), { ok: true })
  assert.deepEqual(await remoteAsrHostCheck(null), { ok: false, error: 'not_configured' })
  assert.deepEqual(await remoteAsrHostCheck({ baseUrl: 'http://169.254.169.254/v1', allowedHosts: ['169.254.169.254'] }), { ok: false, error: 'host_not_allowed', reason: 'blocked_address' })
  const out = []
  const h = remoteAsrHostCheckHandler({ denyNonLoopback: () => false, allow: () => true, options: () => ({ baseUrl: BLOCKED, allowedHosts: [] }), respond: (_r, status, body) => out.push({ status, body }) })
  h({ method: 'GET' }, { setHeader() {} })
  await sleep(10)
  assert.deepEqual(out[0], { status: 200, body: { ok: false, error: 'host_not_allowed', reason: 'not_allowed' } })
  h({ method: 'POST' }, { setHeader() {} })
  assert.equal(out[1].status, 405)
})

await t('Maya stream WebSocket: blocked host → no socket opened, HTTP fallback, error host_not_allowed', async () => {
  let sockets = 0
  const httpCalls = []
  const fakeHttp = { mime: 'audio/wav', updateVoice() {}, async synthesize() { httpCalls.push(1); return Buffer.alloc(0) }, async synthesizeWithMime() { httpCalls.push(1); return { buf: Buffer.alloc(4), mime: 'audio/wav' } }, async close() {} }
  const e = new MayaStreamTtsEngine({ wsUrl: 'ws://10.255.0.1:8202/v1/tts/stream', voice: 'v', http: fakeHttp, createSocket: () => { sockets++; throw new Error('must not open') }, guard: (u) => guardOutbound(u, []), prewarm: true })
  await sleep(10)
  const r = await e.synthesizeStreaming('Hello.', () => true)
  assert.ok(r && r.buf.length === 4, 'HTTP fallback result')
  assert.equal(sockets, 0)
  assert.equal(httpCalls.length, 1)
  assert.equal(e.lastStreamError?.code, 'host_not_allowed')
  await e.close()
})

await t('OpenAI TTS engine: guarded fetch refuses a blocked host (no fetch); rule 2 switch off = upstream fetch', async () => {
  const f = countFetch(async () => new Response(Buffer.from([0xff, 0xfb, 0x90, 0x44]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }))
  try {
    let active = true
    const e = new OpenAiTtsEngine({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts', voice: 'alloy', apiKey: 'sk-x', fetchImpl: createAllowlistedFetch(() => [], () => active, { lookup: stubDns({ 'api.openai.com': ['104.18.0.1'] }).lookup }) })
    await assert.rejects(e.synthesize('hello'), /host refused \(not_allowed\)/)
    assert.equal(f.calls.length, 0, 'blocked before any request')
    await e.close()
    active = false
    // fresh engine (the first one is in its failure cooldown)
    const e2 = new OpenAiTtsEngine({ baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts', voice: 'alloy', apiKey: 'sk-x', fetchImpl: createAllowlistedFetch(() => [], () => active) })
    const buf = await e2.synthesize('hello')
    await e2.close()
    assert.ok(buf.length > 0)
    assert.deepEqual(f.calls, ['https://api.openai.com/v1/audio/speech'], 'inactive guard = plain fetch, unchanged URL')
  } finally {
    f.restore()
  }
  assert.equal(openAiTtsGuardActive(false, []), false, 'no Maya patch, no list: upstream behaviour')
  assert.equal(openAiTtsGuardActive(false, ['  ']), false)
  assert.equal(openAiTtsGuardActive(true, []), true, 'remote ASR on')
  assert.equal(openAiTtsGuardActive(false, ['maya.lan']), true, 'list set')
})

await t('talker: blocked baseUrl → null (template), no fetch; allowed loopback works and refuses redirects', async () => {
  const f = countFetch()
  try {
    const talk = createTalker(() => ({ baseUrl: 'http://10.255.0.1:8091/v1', timeoutMs: 1000 }), undefined, createAllowlistedFetch(() => []))
    assert.equal(await talk('sys', 'user'), null)
    assert.equal(f.calls.length, 0)
  } finally {
    f.restore()
  }
  const inits = []
  const talk2 = createTalker(() => ({ baseUrl: 'http://127.0.0.1:9/v1', timeoutMs: 1000 }), undefined, async (url, init) => {
    inits.push(init)
    return new Response(JSON.stringify({ choices: [{ message: { content: 'All good.' } }] }))
  })
  assert.equal(await talk2('sys', 'user'), 'All good.')
  assert.equal(inits[0].redirect, 'error')
})

// ---------- wiring (source locks) ----------

await t('wiring: host-only Config key, not a browser setting; every call site guarded', async () => {
  const idx = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(idx, /allowedHosts: z\.array\(z\.string\(\)\)\.default\(\[\]\)/)
  const settingsBlock = idx.slice(idx.indexOf('remoteAsrBaseUrl: z.string()'), idx.indexOf('remoteAsrFailureNotice: z.string()'))
  assert.doesNotMatch(settingsBlock, /allowedHosts/)
  const view = readFileSync(new URL('../src/settings-view.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(view, /allowedHosts/, 'never in the GET /settings view')
  assert.match(idx, /remoteAsr: \(\) => remoteAsrWithAllowlist\(\)/)
  assert.match(idx, /return o \? \{ \.\.\.o, allowedHosts: config\.allowedHosts \?\? \[\] \} : null/)
  assert.match(idx, /options: \(\) => remoteAsrWithAllowlist\(\),\n\s*respond: respondJson/)
  assert.match(idx, /guard: \(url\) => guardOutbound\(url, config\.allowedHosts \?\? \[\]\)/)
  assert.match(idx, /fetchImpl: createAllowlistedFetch\(\n\s*\(\) => config\.allowedHosts,\n\s*\(\) => openAiTtsGuardActive\(effectiveRemoteAsr\(vset, config\.remoteAsr\) !== null, config\.allowedHosts\),/)
  assert.match(idx, /createTalker\(\(\) => config\.talker, ctx, createAllowlistedFetch\(\(\) => config\.allowedHosts\)\)/)
  assert.match(idx, /path: `\$\{base\}\$\{REMOTE_ASR_HOST_CHECK_PATH\}`/)
  const dts = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8')
  assert.match(dts, /export interface Config \{\n  allowedHosts: string\[\]\n\}\n`/)
  const ra = readFileSync(new URL('../src/remote-asr.ts', import.meta.url), 'utf8')
  assert.equal((ra.match(/await fetch\(/g) ?? []).length, 0, 'remote ASR has no unguarded fetch')
})

await t('Settings: host_not_allowed strings (zh + en), probe reason and host notice wired', async () => {
  for (const k of ['remoteAsrTestHostNotAllowed', 'remoteAsrHostNotAllowed']) {
    assert.ok(zh[k] && en[k], k)
    assert.match(zh[k] + en[k], /host_not_allowed|allowedHosts/)
  }
  const form = readFileSync(new URL('../src/remote-asr-settings-form.tsx', import.meta.url), 'utf8')
  assert.match(form, /host_not_allowed: \(\) => tr\('remoteAsrTestHostNotAllowed'\)/)
  assert.match(form, /'\/remote-asr\/host-check'/)
  assert.match(form, /if \(!target \|\| !notAllowed\) return null/, 'nothing rendered for an empty URL (rule 2)')
  const sf = readFileSync(new URL('../src/settings-form.tsx', import.meta.url), 'utf8')
  assert.match(sf, /<RemoteAsrHostNotice url=\{String\(value\.remoteAsrBaseUrl \?\? ''\)\} \/>/)
})

await closePinnedAgents()
await new Promise((r) => server.close(r))
console.log(`host-allowlist：${passed} 项通过`)

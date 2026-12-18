// Maya patch D1 (ADR-0004): voice WebSocket transport — protocol, host guards, heartbeat, resume,
// fallback, and the real index.ts routes carried over a real TCP WebSocket.
import assert from 'node:assert/strict'
import { loadWsModules, inMemoryWebSocketFactory } from './helpers/ws-inmem.mjs'
import { voiceHostWs, sleep, until } from './helpers/voice-host-ws.mjs'

const m = await loadWsModules()
let passed = 0
const t = async (name, fn) => {
  try {
    await fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (e) {
    console.log(`  ✗ ${name}`)
    throw e
  }
}

// ------------------------------------------------------------------ A) protocol
console.log('A) protocol')
await t('uplink encode/decode round trip (odd query length pads, int16 LE, reqId/epoch)', () => {
  for (const query of ['sessionId=s&final=0&offset=0&epoch=7', 'sessionId=s&final=1&offset=16000&epoch=12345&manual=1']) {
    const pcm = new Int16Array([0, 1, -1, 32767, -32768, 1234])
    const buf = m.encodeUplink({ reqId: 99, epoch: m.epochOfQuery(query), query, pcm })
    const back = m.decodeUplink(new Uint8Array(buf))
    assert.equal(back.reqId, 99)
    assert.equal(back.query, query)
    assert.equal(back.epoch, m.epochOfQuery(query))
    assert.deepEqual([...back.pcm], [...pcm])
  }
  assert.equal(m.epochOfQuery('a=1&epoch=42&b=2'), 42)
  assert.equal(m.epochOfQuery('a=1'), 0)
})
await t('decodeUplink rejects wrong version/kind, truncation, odd PCM bytes, oversize query', () => {
  const ok = new Uint8Array(m.encodeUplink({ reqId: 1, epoch: 0, query: 'ab', pcm: new Int16Array([1, 2]) }))
  const bad = (mut) => { const b = ok.slice(); mut(b); return m.decodeUplink(b) }
  assert.equal(bad((b) => { b[0] = 2 }), null)
  assert.equal(bad((b) => { b[1] = 9 }), null)
  assert.equal(m.decodeUplink(ok.subarray(0, 5)), null)
  assert.equal(m.decodeUplink(ok.subarray(0, ok.length - 1)), null)
  const big = ok.slice(); new DataView(big.buffer).setUint16(10, 600, true)
  assert.equal(m.decodeUplink(big), null)
  assert.throws(() => m.encodeUplink({ reqId: 1, epoch: 0, query: 'x'.repeat(600), pcm: new Int16Array(0) }))
})
await t('f32 ↔ int16: clamps, NaN → 0, error ≤ 1/32767', () => {
  const f = new Float32Array([0, 0.5, -0.5, 1, -1, 2, -2, NaN, 0.123456])
  const back = m.int16ToF32(m.f32ToInt16(f))
  const want = [0, 0.5, -0.5, 1, -1, 1, -1, 0, 0.123456]
  for (let i = 0; i < want.length; i++) assert.ok(Math.abs(back[i] - want[i]) <= 1 / 32767 + 1e-7, `i=${i} ${back[i]}`)
})
await t('downlink frames: event data may contain newlines; reply/hello/pong/refused parse; junk → null', () => {
  const ev = m.decodeDownlink(m.encodeEvent(5, 'audio', '{"a":"x\\ny"}\nline2'))
  assert.deepEqual(ev, { kind: 'event', seq: 5, event: 'audio', data: '{"a":"x\\ny"}\nline2' })
  assert.deepEqual(m.decodeDownlink(m.encodeReply(3, 202, '{"loading":true}')), { kind: 'reply', reqId: 3, status: 202, body: '{"loading":true}' })
  assert.equal(m.decodeDownlink(m.encodeHello({ connId: 'c', resumed: true, replayed: 2, lastSeq: 9 })).resumed, true)
  assert.equal(m.decodeDownlink(m.encodePong('123')).kind, 'pong')
  assert.deepEqual(m.decodeDownlink(m.encodeRefused(429, '{}')), { kind: 'refused', status: 429, body: '{}' })
  for (const junk of ['', 'z\n1', 'e\nx\na\n{}', 'r\n1\nabc\n', 'h\nnot-json']) assert.equal(m.decodeDownlink(junk), null)
})
await t('parseSseWrites: the exact blocks the /stream handler writes (retry, hb comments, events, split writes)', () => {
  let r = m.parseSseWrites('retry: 3000\n\n')
  assert.deepEqual(r, { events: [], rest: '' })
  r = m.parseSseWrites(': hb\n')
  assert.deepEqual(r, { events: [], rest: '' })
  r = m.parseSseWrites('event: mode\ndata: {"active":null}\n\nevent: audio\ndata: {"x":1}')
  assert.deepEqual(r.events, [{ event: 'mode', data: '{"active":null}' }])
  r = m.parseSseWrites(r.rest + '\n\n: hb\n')
  assert.deepEqual(r.events, [{ event: 'audio', data: '{"x":1}' }])
  assert.equal(r.rest, '')
})
await t('wsTransportOn: http never, ws whenever upgrade exists, auto only with Maya; no upgrade → never', () => {
  assert.equal(m.wsTransportOn('auto', false, true), false)
  assert.equal(m.wsTransportOn(undefined, false, true), false)
  assert.equal(m.wsTransportOn('auto', true, true), true)
  assert.equal(m.wsTransportOn('http', true, true), false)
  assert.equal(m.wsTransportOn('ws', false, true), true)
  assert.equal(m.wsTransportOn('ws', true, false), false)
  assert.equal(m.hostSupportsUpgrade({ registerUpgrade() {} }), true)
  assert.equal(m.hostSupportsUpgrade({ register() {} }), false)
  assert.equal(m.hostSupportsUpgrade(undefined), false)
})

// ------------------------------------------------------------------ B) host guards + stream semantics (in-memory sockets)
console.log('B) host')
/** A /stream stand-in with the same contract as the real one: headers, retry line, events via res.write, close cleanup. */
function fakeStreamRoute(log) {
  const clients = new Set()
  const handler = (req, res) => {
    const tab = new URL(req.url, 'http://x').searchParams.get('tabId')
    for (const old of clients) if (old.tab === tab) { clients.delete(old); old.send('replaced', {}); old.res.end() }
    if (clients.size >= 8) { res.writeHead(429, {}); res.end('{"code":"too_many_streams"}'); return }
    res.writeHead(200, {})
    res.write('retry: 3000\n\n')
    const c = { tab, res, send: (e, p) => res.write(`event: ${e}\ndata: ${JSON.stringify(p)}\n\n`) }
    clients.add(c)
    c.send('mode', { active: null })
    let closed = false
    const cleanup = () => { if (closed) return; closed = true; clients.delete(c); log.push(`cleanup:${tab}`) }
    req.on('close', cleanup); res.on('close', cleanup)
  }
  return { handler, broadcast: (e, p) => { for (const c of clients) c.send(e, p) }, clients }
}
function makeHost(over = {}) {
  const log = []
  const route = fakeStreamRoute(log)
  let connects = 0
  const host = new m.WsVoiceTransportHost({
    basePath: '/voice-mode', enabled: () => true, allowLan: () => false, clientKey: () => 'k',
    allowConnect: () => ++connects <= (over.maxConnects ?? 1000),
    streamHandler: () => route.handler,
    asrHandler: () => (req, res) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => { res.writeHead(200, {}); res.end(JSON.stringify({ n: Buffer.concat(c).length / 4, url: req.url })) }) },
    graceMs: 300, deadMs: 300,
    ...over,
  })
  return { host, route, log }
}
const collect = (stream) => {
  const got = []
  for (const type of ['open', 'error', 'mode', 'tick', 'replaced']) stream.addEventListener(type, (e) => got.push(type === 'tick' ? `tick:${JSON.parse(e.data).n}` : type))
  stream.addEventListener('replaced', () => stream.close()) // what client.tsx does
  return got
}
const newStream = (factory, over = {}) => new m.WsVoiceStream({
  base: 'http://localhost/voice-mode', tabId: 'tab1', state: m.newWsTransportState(), makeWebSocket: factory.make,
  makeEventSource: () => { throw new Error('unexpected fallback') },
  timing: { pingMs: 100, deadMs: 400, openTimeoutMs: 300, errorDelayMs: 600, reconnectStepsMs: [0, 20, 40] },
  ...over,
})

await t('off (enabled() false) → socket destroyed without a handshake, like dsh for an unknown path', async () => {
  const { host } = makeHost({ enabled: () => false })
  const f = inMemoryWebSocketFactory(host)
  f.make('ws://localhost/voice-mode/ws?tabId=a')
  await sleep(5)
  assert.equal(f.sockets[0].server.destroyed, true)
  assert.equal(host.snapshot().refused, 0, 'not even a refusal answer: plain destroy')
})
await t('guards: cross-origin Origin / Sec-Fetch-Site cross-site / non-loopback without allowLan → 403; bad handshake → 400; rate limit → 429', async () => {
  const cases = [
    [{ origin: 'http://evil.example' }, 'HTTP/1.1 403'],
    [{ extraHeaders: { 'sec-fetch-site': 'cross-site' } }, 'HTTP/1.1 403'],
    [{ remoteAddress: '10.1.2.3' }, 'HTTP/1.1 403'],
    [{ extraHeaders: { 'sec-websocket-version': '8' } }, 'HTTP/1.1 400'],
  ]
  for (const [opt, want] of cases) {
    const { host } = makeHost()
    const f = inMemoryWebSocketFactory(host, opt)
    const ws = f.make('ws://localhost/voice-mode/ws?tabId=a')
    await sleep(5)
    const writes = f.sockets[0].head
    assert.ok(writes[0]?.startsWith(want), `${JSON.stringify(opt)} → ${writes[0]}`)
    assert.notEqual(ws.readyState, 1)
  }
  const { host } = makeHost({ allowLan: () => true })
  const f = inMemoryWebSocketFactory(host, { remoteAddress: '10.1.2.3' })
  const ws = f.make('ws://localhost/voice-mode/ws?tabId=a')
  await sleep(5)
  assert.equal(ws.readyState, 1, 'allowLan admits LAN peers (dsh auth still applies before us)')
  const r = makeHost({ maxConnects: 2 })
  const g = inMemoryWebSocketFactory(r.host)
  const socks = [g.make('ws://localhost/voice-mode/ws?tabId=a'), g.make('ws://localhost/voice-mode/ws?tabId=b'), g.make('ws://localhost/voice-mode/ws?tabId=c')]
  await sleep(5)
  assert.deepEqual(socks.map((s) => s.readyState), [1, 1, 3])
  assert.equal(r.host.snapshot().refused, 1)
})
await t('message size cap → close 1009; unmasked client frame → close 1002', async () => {
  const { host } = makeHost({ maxMessage: 1000 })
  const f = inMemoryWebSocketFactory(host)
  const ws = f.make('ws://localhost/voice-mode/ws?tabId=a')
  let code = null
  ws.onclose = (e) => { code = e.code }
  await sleep(5)
  ws.send(new ArrayBuffer(4000))
  await sleep(5)
  assert.equal(code, 1009)
  const g = inMemoryWebSocketFactory(makeHost().host)
  const ws2 = g.make('ws://localhost/voice-mode/ws?tabId=a')
  let code2 = null
  ws2.onclose = (e) => { code2 = e.code }
  await sleep(5)
  g.sockets[0].server.emit('data', Buffer.from([0x81, 0x01, 0x41]))
  await sleep(5)
  assert.equal(code2, 1002)
})
await t('stream events arrive in order with seq; same-tab reconnect → old stream gets "replaced"', async () => {
  const { host, route } = makeHost()
  const f = inMemoryWebSocketFactory(host)
  const s1 = newStream(f)
  const got1 = collect(s1)
  await until(() => s1.readyState === 1)
  for (let n = 1; n <= 5; n++) route.broadcast('tick', { n })
  await until(() => got1.length >= 7, 1000, `events ${JSON.stringify(got1)}`)
  assert.deepEqual(got1, ['open', 'mode', 'tick:1', 'tick:2', 'tick:3', 'tick:4', 'tick:5'])
  const s2 = newStream(f)
  const got2 = collect(s2)
  await until(() => got1.includes('replaced') && got2.includes('mode'), 1000, () => JSON.stringify([got1, got2]))
  s1.close(); s2.close()
})
await t('heartbeat: a silent socket is dropped by the host within deadMs', async () => {
  const { host } = makeHost({ deadMs: 200 })
  const f = inMemoryWebSocketFactory(host)
  const ws = f.make('ws://localhost/voice-mode/ws?tabId=a')
  let closedAt = 0
  ws.onclose = () => { closedAt = Date.now() }
  const start = Date.now()
  await until(() => closedAt > 0, 2000, 'host dead-socket drop')
  assert.ok(closedAt - start <= 200 + 200, `dropped after ${closedAt - start} ms`)
  assert.equal(host.snapshot().deadDropped, 1)
})
await t('heartbeat: client detects a dead host (no pong) and reconnects; pings keep a healthy socket alive', async () => {
  const { host } = makeHost({ deadMs: 300 })
  const f = inMemoryWebSocketFactory(host)
  const s = newStream(f, { timing: { pingMs: 60, deadMs: 250, openTimeoutMs: 300, errorDelayMs: 5000, reconnectStepsMs: [0, 20] } })
  await until(() => s.readyState === 1)
  await sleep(700)
  assert.equal(s.stats.connects, 1, 'pings kept the socket alive past the host deadMs')
  // Black-hole the host → client: frames from the server are no longer delivered.
  f.sockets[0].server.onWrite = () => {}
  await until(() => s.stats.connects >= 2, 2000, 'client reconnect after dead socket')
  await until(() => s.readyState === 1)
  assert.equal(s.stats.resumes, 1, 'the reconnect resumed the same stream')
  s.close()
})
await t('reconnect + resume: missed events replayed in order, no open/error seen by the page, no cleanup', async () => {
  const { host, route, log } = makeHost({ graceMs: 2000 })
  const f = inMemoryWebSocketFactory(host)
  const s = newStream(f, { timing: { pingMs: 100, deadMs: 5000, openTimeoutMs: 300, errorDelayMs: 1500, reconnectStepsMs: [50, 50] } })
  const got = collect(s)
  await until(() => s.readyState === 1)
  route.broadcast('tick', { n: 1 })
  await until(() => got.includes('tick:1'))
  f.sockets[0].kill() // TCP loss, no close frame
  route.broadcast('tick', { n: 2 }) // emitted while the socket is gone → ring
  route.broadcast('tick', { n: 3 })
  await until(() => got.includes('tick:3'), 2000, 'replay')
  route.broadcast('tick', { n: 4 })
  await until(() => got.includes('tick:4'))
  assert.deepEqual(got, ['open', 'mode', 'tick:1', 'tick:2', 'tick:3', 'tick:4'])
  assert.equal(s.stats.resumes, 1)
  assert.equal(s.stats.replayed, 2)
  assert.deepEqual(log, [], 'the /stream close cleanup never ran (no focus clear, no owner-yield timer)')
  s.close()
  await until(() => log.length === 1, 1000, 'clean close ends the stream')
})
await t('resume impossible (ring lost events) → resync: fresh stream, page gets "open" like an EventSource reconnect', async () => {
  const { host, route, log } = makeHost({ graceMs: 2000, ringMaxEvents: 2 })
  const f = inMemoryWebSocketFactory(host)
  const s = newStream(f, { timing: { pingMs: 100, deadMs: 5000, openTimeoutMs: 300, errorDelayMs: 1500, reconnectStepsMs: [50] } })
  const got = collect(s)
  await until(() => s.readyState === 1)
  f.sockets[0].kill()
  for (let n = 1; n <= 5; n++) route.broadcast('tick', { n })
  await until(() => got.filter((x) => x === 'open').length === 2, 2000, 'fresh open')
  assert.equal(host.snapshot().resyncs, 1)
  assert.equal(s.stats.fresh, 2)
  await until(() => log.length === 1, 1000, 'old stream cleaned up')
  s.close()
})
await t('grace expiry: a socket that never comes back ends the stream (normal SSE-disconnect cleanup)', async () => {
  const { host, log } = makeHost({ graceMs: 100 })
  const f = inMemoryWebSocketFactory(host)
  const ws = f.make('ws://localhost/voice-mode/ws?tabId=g')
  await sleep(5)
  assert.equal(ws.readyState, 1)
  f.sockets[0].kill()
  await sleep(20)
  assert.equal(host.snapshot().inGrace, 1)
  await until(() => log.includes('cleanup:g'), 1000)
  assert.equal(host.snapshot().streams, 0)
})
await t('stream route refusal (429 too_many_streams) reaches the client as an EventSource-like error, no reconnect loop', async () => {
  const { host } = makeHost()
  const f = inMemoryWebSocketFactory(host)
  const streams = []
  for (let i = 0; i < 9; i++) streams.push(new m.WsVoiceStream({ base: 'http://localhost/voice-mode', tabId: `t${i}`, state: m.newWsTransportState(), makeWebSocket: f.make, makeEventSource: () => { throw new Error('no') } }))
  const errs = []
  streams[8].addEventListener('error', () => errs.push(1))
  await until(() => errs.length === 1)
  assert.equal(streams[8].readyState, 2)
  for (const s of streams) s.close()
})

// ------------------------------------------------------------------ C) uplink + fallback (in-memory)
console.log('C) uplink + fallback')
await t('request(): int16 over the socket, same query, reply status/body as a Response; abort rejects', async () => {
  const { host } = makeHost()
  const f = inMemoryWebSocketFactory(host)
  const s = newStream(f)
  await until(() => s.readyState === 1)
  const body = new Float32Array([0.1, -0.2, 0.3]).buffer
  const r = await s.request('http://localhost/voice-mode/asr?sessionId=s1&final=0&offset=0&epoch=3', { method: 'POST', body })
  assert.equal(r.status, 200)
  const j = await r.json()
  assert.equal(j.n, 3)
  assert.equal(j.url, '/voice-mode/asr?sessionId=s1&final=0&offset=0&epoch=3')
  assert.equal(s.stats.wsRequests, 1)
  const ac = new AbortController()
  const p = s.request('http://localhost/voice-mode/asr?sessionId=s1&final=0', { method: 'POST', body, signal: ac.signal })
  ac.abort(new DOMException('t', 'TimeoutError'))
  await assert.rejects(p, (e) => e.name === 'TimeoutError')
  s.close()
})
await t('request() while the socket is down goes over HTTP (never blocked on the socket); pending requests fail like a network error on drop', async () => {
  let release
  const gate = new Promise((r) => { release = r })
  const { host } = makeHost({ asrHandler: () => (req, res) => { req.on('end', async () => { await gate; res.writeHead(200, {}); res.end('{}') }) } })
  const f = inMemoryWebSocketFactory(host)
  const httpCalls = []
  const s = newStream(f, { fetchImpl: async (u) => { httpCalls.push(String(u)); return new Response('{"via":"http"}', { status: 200 }) }, timing: { pingMs: 100, deadMs: 5000, openTimeoutMs: 300, errorDelayMs: 1500, reconnectStepsMs: [200] } })
  await until(() => s.readyState === 1)
  const pending = s.request('http://localhost/voice-mode/asr?sessionId=s&final=1', { method: 'POST', body: new ArrayBuffer(8) })
  await sleep(5)
  f.sockets[0].kill()
  await assert.rejects(pending, TypeError)
  const r = await s.request('http://localhost/voice-mode/asr?sessionId=s&final=0', { method: 'POST', body: new ArrayBuffer(8) })
  assert.equal((await r.json()).via, 'http')
  assert.equal(httpCalls.length, 1)
  release()
  s.close()
})
await t('fallback: first socket never opens (host off / proxy without upgrade) → HTTP+SSE for the page session', async () => {
  const { host } = makeHost({ enabled: () => false })
  const f = inMemoryWebSocketFactory(host)
  const sources = []
  const state = m.newWsTransportState()
  const fallbacks = []
  const mk = () => new m.WsVoiceStream({
    base: 'http://localhost/voice-mode', tabId: 'tab1', state, makeWebSocket: f.make, onFallback: (r) => fallbacks.push(r),
    makeEventSource: (url) => { const es = { url, readyState: 0, l: [], addEventListener(type, fn) { this.l.push(type) }, removeEventListener() {}, close() {} }; sources.push(es); return es },
    timing: { openTimeoutMs: 300 },
  })
  const s = mk()
  s.addEventListener('mode', () => {})
  await until(() => sources.length === 1, 2500, 'fallback within the open timeout')
  assert.equal(s.mode, 'http')
  assert.equal(sources[0].url, 'http://localhost/voice-mode/stream?tabId=tab1')
  assert.deepEqual(sources[0].l, ['mode'], 'listeners moved to the EventSource')
  assert.equal(state.httpOnly, true)
  assert.equal(fallbacks.length, 1)
  const before = f.sockets.length
  const s2 = mk()
  assert.equal(f.sockets.length, before, 'sticky: no further socket attempts this page session')
  assert.equal(s2.mode, 'http')
  s.close(); s2.close()
})
await t('fallback: socket drops WS_FLAP_LIMIT times within the window → HTTP+SSE', async () => {
  const { host } = makeHost()
  const f = inMemoryWebSocketFactory(host)
  const sources = []
  const s = newStream(f, { makeEventSource: (url) => { const es = { url, addEventListener() {}, removeEventListener() {}, close() {} }; sources.push(es); return es } })
  await until(() => s.readyState === 1)
  for (let i = 0; i < m.WS_FLAP_LIMIT; i++) {
    await until(() => s.readyState === 1 || s.mode === 'http', 2000)
    if (s.mode === 'http') break
    f.sockets.at(-1).kill()
    await sleep(60)
  }
  await until(() => sources.length === 1, 2000, 'flap fallback')
  assert.equal(s.mode, 'http')
  s.close()
})

// ------------------------------------------------------------------ D) real index.ts routes over a real TCP WebSocket
console.log('D) real host routes (index.ts) over TCP')
const NodeWS = globalThis.WebSocket
await t('rule 2: transport auto + no remote ASR → /config has no transport key, upgrade destroyed, registerUpgrade still feature-detected', async () => {
  const h = await voiceHostWs({})
  try {
    const cfg = await (await fetch(`${h.origin}/voice-mode/config`)).json()
    assert.equal('transport' in cfg, false)
    const ws = new NodeWS(`${h.origin.replace('http', 'ws')}/voice-mode/ws?tabId=a`)
    const outcome = await new Promise((r) => { ws.onopen = () => r('open'); ws.onclose = () => r('closed'); ws.onerror = () => r('closed') }) // node's WebSocket fires only error here
    assert.equal(outcome, 'closed')
  } finally { await h.close() }
})
await t('transport http → registerUpgrade never called; host without registerUpgrade → no crash, no transport key even with ws', async () => {
  const h1 = await voiceHostWs({ transport: 'http', remoteAsr: { baseUrl: 'http://127.0.0.1:9/v1' } })
  try {
    assert.equal(h1.registerUpgradeCalls, 0)
    assert.equal('transport' in (await (await fetch(`${h1.origin}/voice-mode/config`)).json()), false)
  } finally { await h1.close() }
  const h2 = await voiceHostWs({ transport: 'ws' }, { upgrade: false })
  try {
    assert.equal('transport' in (await (await fetch(`${h2.origin}/voice-mode/config`)).json()), false)
  } finally { await h2.close() }
})
await t('transport auto + remote ASR set (Maya patch active) → /config says ws', async () => {
  const h = await voiceHostWs({ remoteAsr: { baseUrl: 'http://127.0.0.1:9/v1' } })
  try {
    const cfg = await (await fetch(`${h.origin}/voice-mode/config`)).json()
    assert.equal(cfg.transport, 'ws')
    assert.equal(h.registerUpgradeCalls, 1)
  } finally { await h.close() }
})

const realStream = (h, tabId, over = {}) => new m.WsVoiceStream({
  base: `${h.origin}/voice-mode`, tabId, state: m.newWsTransportState(),
  makeEventSource: () => { throw new Error('unexpected fallback') }, ...over,
})
await t('real routes over WS: mode/focus/display on connect, /asr (int16) with real route checks, audio frames, barge-in via /cancel', async () => {
  const h = await voiceHostWs({ transport: 'ws' })
  try {
    const s = realStream(h, 'tabA')
    const events = []
    for (const type of ['open', 'mode', 'focus', 'display', 'audio', 'turn', 'tts-idle', 'replaced']) s.addEventListener(type, (e) => events.push({ type, data: e.data ? JSON.parse(e.data) : null }))
    await until(() => events.some((e) => e.type === 'display'), 3000, 'initial events')
    assert.deepEqual(events.slice(0, 4).map((e) => e.type), ['open', 'mode', 'focus', 'display'])
    // Not the active session → the REAL /asr route answers 403 through the socket.
    let r = await s.request(`${h.origin}/voice-mode/asr?sessionId=s1&final=0&offset=0&epoch=1`, { method: 'POST', body: new Float32Array([0.25, 0.5]).buffer })
    assert.equal(r.status, 403)
    assert.equal((await r.json()).code, 'unknown_session')
    const on = await h.post('toggle', { sessionId: 's1', on: true, tabId: 'tabA' })
    assert.equal(on.status, 200)
    await until(() => events.some((e) => e.type === 'mode' && e.data.active === 's1'), 2000, 'mode broadcast over ws')
    r = await s.request(`${h.origin}/voice-mode/asr?sessionId=s1&final=0&offset=0&epoch=1`, { method: 'POST', body: new Float32Array([0.25, 0.5, -1]).buffer })
    assert.equal(r.status, 200)
    assert.deepEqual(await r.json(), { text: 'n=3', epoch: '1', final: '0' })
    const call = h.asrCalls().at(-1)
    assert.ok(Math.abs(call.samples[0] - 0.25) < 1e-4 && Math.abs(call.samples[2] + 1) < 1e-6, 'f32 restored from int16')
    r = await s.request(`${h.origin}/voice-mode/asr?sessionId=s1&final=0&offset=0&epoch=1&vadOnly=1`, { method: 'POST', body: new Float32Array([0.5]).buffer })
    assert.deepEqual(await r.json(), { isSpeech: true }, 'barge-in detect channel over ws')
    // Speech out: frames over the socket.
    const speaking = h.speak('s1', 'Pehla vakya hai. Doosra vakya hai. Teesra vakya hai.')
    await until(() => h.jobs.length >= 1, 3000, 'synthesis started')
    h.jobs.shift().resolve()
    await until(() => events.some((e) => e.type === 'audio'), 3000, 'audio frame over ws')
    const firstSentence = events.find((e) => e.type === 'audio').data.sentenceId
    // Barge-in: control plane stays HTTP; the queue epoch guard stops the old sentences.
    const c = await h.post('cancel', { sessionId: 's1' })
    assert.equal(c.status, 200)
    for (const j of h.jobs.splice(0)) j.resolve()
    await speaking
    await sleep(100)
    const later = events.filter((e) => e.type === 'audio' && e.data.sentenceId > firstSentence)
    assert.deepEqual(later, [], 'no frame of a cancelled sentence after barge-in')
    s.close()
  } finally { await h.close() }
})
await t('real routes: TCP drop → resume replays the mode event emitted during the gap (no second open, no error)', async () => {
  const h = await voiceHostWs({ transport: 'ws' })
  try {
    const s = realStream(h, 'tabB', { timing: { reconnectStepsMs: [150] } })
    const events = []
    for (const type of ['open', 'mode', 'focus', 'error']) s.addEventListener(type, (e) => events.push({ type, data: e.data ? JSON.parse(e.data) : null }))
    await until(() => events.some((e) => e.type === 'focus'), 3000)
    const before = s.stats.connects
    h.dropWs() // TCP loss, no close frame
    const t0 = Date.now()
    await h.post('toggle', { sessionId: 's2', on: true, tabId: 'tabB' }) // broadcast during the gap
    await until(() => events.some((e) => e.type === 'mode' && e.data.active === 's2'), 3000, 'mode event after resume')
    assert.ok(s.stats.connects > before)
    assert.equal(s.stats.resumes, 1)
    assert.ok(s.stats.replayed >= 1, 'the mode broadcast was sent while the socket was down and came from the ring')
    assert.equal(events.filter((e) => e.type === 'open').length, 1, 'resume → no second open')
    assert.equal(events.filter((e) => e.type === 'error').length, 0)
    console.log(`    resume took ${Date.now() - t0} ms (resumes=${s.stats.resumes}, fresh=${s.stats.fresh})`)
    s.close()
  } finally { await h.close() }
})

console.log(`\nws-transport：${passed} 项通过`)

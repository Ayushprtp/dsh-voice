// Maya patch D1 test helper: the real WS transport modules (host + browser client), bundled for node,
// plus an in-memory WebSocket pair (no TCP) so race tests keep their microtask timing.
import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { randomBytes } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'

export async function loadWsModules() {
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-ws-'))
  const outfile = join(tmp, 'ws.mjs')
  await build({
    stdin: {
      contents:
        "export * from './ws-protocol.ts'; export * from './ws-transport-host.ts'; export * from './ws-transport-client.ts'; export * from './ws-socket.ts'",
      resolveDir: fileURLToPath(new URL('../../src/', import.meta.url)),
      loader: 'ts',
    },
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
  })
  const mod = await import(pathToFileURL(outfile).href)
  rmSync(tmp, { recursive: true, force: true })
  return mod
}

function serverFrames(buf) {
  // unmasked server → client frames
  const out = []
  let b = buf
  while (b.length >= 2) {
    const op = b[0] & 0x0f
    let len = b[1] & 0x7f
    let at = 2
    if (len === 126) { len = b.readUInt16BE(2); at = 4 } else if (len === 127) { len = Number(b.readBigUInt64BE(2)); at = 10 }
    if (b.length < at + len) break
    out.push({ op, payload: b.subarray(at, at + len) })
    b = b.subarray(at + len)
  }
  return { frames: out, rest: b }
}

function maskedFrame(op, payload) {
  const len = payload.length
  const head = len < 126 ? Buffer.from([0x80 | op, 0x80 | len]) : len < 65536 ? Buffer.from([0x80 | op, 0x80 | 126, len >> 8, len & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 0x80 | 127; h.writeBigUInt64BE(BigInt(len), 2); return h })()
  const mask = randomBytes(4)
  const body = Buffer.from(payload)
  for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3]
  return Buffer.concat([head, mask, body])
}

/** Server-side socket double: what node:http hands to an upgrade handler. */
class FakeDuplex extends EventEmitter {
  constructor(onWrite) {
    super()
    this.destroyed = false
    this.writableLength = 0
    this.onWrite = onWrite
  }
  write(chunk) { if (!this.destroyed) this.onWrite(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))); return true }
  end(chunk) { if (chunk) this.write(chunk); this.destroy() }
  destroy() { if (this.destroyed) return; this.destroyed = true; queueMicrotask(() => this.emit('close')) }
  setNoDelay() {}
}

/**
 * makeWebSocket(url) for WsVoiceStream: a browser-like WebSocket wired straight into host.handleUpgrade.
 * `sockets` exposes the live pairs so tests can drop them (kill = TCP loss, no close frame).
 */
export function inMemoryWebSocketFactory(host, { origin = 'http://localhost', remoteAddress = '127.0.0.1', extraHeaders = {} } = {}) {
  const sockets = []
  const make = (url) => {
    const u = new URL(url)
    const ws = { readyState: 0, binaryType: 'blob', onopen: null, onmessage: null, onclose: null, onerror: null, url }
    let rx = Buffer.alloc(0)
    let handshake = true
    const fire = (fn, ev) => { try { fn?.(ev) } catch {} }
    let closing = false
    const closeClient = (code) => {
      // Like a browser: messages already received are delivered before the close event.
      if (closing) return
      closing = true
      queueMicrotask(() => { ws.readyState = 3; fire(ws.onclose, { code }) })
    }
    const head = []
    const server = new FakeDuplex((bytes) => {
      if (handshake) {
        const text = bytes.toString('latin1')
        head.push(text)
        handshake = false
        if (!text.startsWith('HTTP/1.1 101')) { fire(ws.onerror, {}); closeClient(1006); return }
        ws.readyState = 1
        queueMicrotask(() => fire(ws.onopen, {}))
        return
      }
      rx = Buffer.concat([rx, bytes])
      const { frames, rest } = serverFrames(rx)
      rx = rest
      for (const f of frames) {
        if (f.op === 1) { const data = f.payload.toString('utf8'); queueMicrotask(() => { if (ws.readyState === 1 || ws.readyState === 2) fire(ws.onmessage, { data }) }) }
        else if (f.op === 2) { const data = f.payload.buffer.slice(f.payload.byteOffset, f.payload.byteOffset + f.payload.length); queueMicrotask(() => { if (ws.readyState === 1 || ws.readyState === 2) fire(ws.onmessage, { data }) }) }
        else if (f.op === 8) { const code = f.payload.length >= 2 ? f.payload.readUInt16BE(0) : 1005; closeClient(code) }
      }
    })
    server.on('close', () => closeClient(1006))
    ws.send = (data) => {
      if (ws.readyState !== 1) throw new Error('not open')
      const bin = typeof data !== 'string'
      const payload = bin ? Buffer.from(data instanceof ArrayBuffer ? data : data.buffer) : Buffer.from(data, 'utf8')
      const fr = maskedFrame(bin ? 2 : 1, payload)
      queueMicrotask(() => { if (!server.destroyed) server.emit('data', fr) })
    }
    ws.close = (code = 1000) => {
      if (ws.readyState >= 2) return
      const p = Buffer.alloc(2); p.writeUInt16BE(code, 0)
      const fr = maskedFrame(8, p)
      ws.readyState = 2
      queueMicrotask(() => { if (!server.destroyed) server.emit('data', fr) })
      closeClient(code)
    }
    const req = {
      url: u.pathname + u.search,
      method: 'GET',
      headers: { host: 'localhost', origin, upgrade: 'websocket', connection: 'Upgrade', 'sec-websocket-version': '13', 'sec-websocket-key': randomBytes(16).toString('base64'), ...extraHeaders },
      socket: { remoteAddress },
    }
    const pair = { ws, server, head, kill: () => { server.destroyed = true; server.emit('close') } }
    sockets.push(pair)
    void host.handleUpgrade(req, server, Buffer.alloc(0))
    return ws
  }
  return { make, sockets }
}

/**
 * Re-run an existing asr.ts race test with every /asr request carried by the real WS client + host
 * (int16 uplink, reply frames). The test's own `globalThis.fetch = fakeHost` assignment is captured
 * and becomes the host-side /asr handler, so the test's assertions run unchanged against WS.
 */
export async function installAsrOverWs() {
  const m = await loadWsModules()
  let hostFake = async () => new Response('{}', { status: 200 })
  const stats = { viaWs: 0, viaHttp: 0 }
  const host = new m.WsVoiceTransportHost({
    basePath: '/voice-mode',
    enabled: () => true,
    allowLan: () => false,
    clientKey: () => 'k',
    allowConnect: () => true,
    streamHandler: () => (req, res) => { res.writeHead(200, {}); res.write('retry: 3000\n\n') },
    asrHandler: () => (req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', async () => {
        const buf = Buffer.concat(chunks)
        const body = buf.length ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) : undefined
        try {
          const r = await hostFake(`${globalThis.location?.origin ?? 'http://localhost'}${req.url}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body })
          const text = typeof r.text === 'function' ? await r.text() : typeof r.json === 'function' ? JSON.stringify(await r.json()) : ''
          res.writeHead(r.status ?? 200, {})
          res.end(text)
        } catch {
          res.destroy()
        }
      })
    },
  })
  const { make } = inMemoryWebSocketFactory(host)
  const stream = new m.WsVoiceStream({
    base: 'http://localhost/voice-mode',
    tabId: 'race',
    state: m.newWsTransportState(),
    makeWebSocket: make,
    fetchImpl: (u, i) => { stats.viaHttp++; return hostFake(u, i) },
    makeEventSource: () => { throw new Error('race harness: the socket must not fall back') },
    timing: { pingMs: 3_600_000, deadMs: 3_600_000 },
  })
  for (let i = 0; i < 200 && stream.readyState !== 1; i++) await new Promise((r) => setImmediate(r))
  if (stream.readyState !== 1) throw new Error('in-memory voice websocket did not open')
  const viaWs = (url, init) => {
    if (String(url).includes('/asr?')) { stats.viaWs++; return stream.request(url, init) }
    return hostFake(url, init)
  }
  Object.defineProperty(globalThis, 'fetch', { configurable: true, get: () => viaWs, set: (v) => { hostFake = v } })
  process.on('exit', () => {
    if (stats.viaWs === 0) { console.error('asr-over-ws: no /asr request went over the socket'); process.exitCode = 1 }
    else console.log(`asr-over-ws: ${stats.viaWs} /asr requests over the socket, ${stats.viaHttp} over HTTP`)
  })
  const done = () => { stream.close(); host.dispose() }
  return { stream, host, stats, done }
}

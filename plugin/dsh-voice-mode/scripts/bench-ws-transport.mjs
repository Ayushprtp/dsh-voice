#!/usr/bin/env node
// Maya patch D1: in-process latency comparison, voice WebSocket vs HTTP+SSE, through the REAL index.ts
// routes on a real loopback TCP server (models and synthesis stubbed, so this isolates the transport).
//   node scripts/bench-ws-transport.mjs [rounds=200] [--real-dsh]
// --real-dsh mounts the plugin on the installed @deepseek-ai/dsh-host-webserver (cordis-booted) instead
// of a plain node:http dispatcher.
// Reports p50/p95 (ms) for: uplink request → reply (partial 300 ms chunk, final empty body), and
// TTS frame delivery (synthesis done → audio event in the page).
import { voiceHostWs, until, sleep } from '../test/helpers/voice-host-ws.mjs'
import { loadWsModules } from '../test/helpers/ws-inmem.mjs'

const rounds = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 200)
const realDsh = process.argv.includes('--real-dsh')
const m = await loadWsModules()
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] }
const fmt = (xs) => `p50 ${pct(xs, 50).toFixed(2)} ms · p95 ${pct(xs, 95).toFixed(2)} ms · n=${xs.length}`

let dshCtx = null
let label = 'node:http dispatcher'
if (realDsh) {
  const { createRequire } = await import('node:module')
  const { pathToFileURL } = await import('node:url')
  const require = createRequire(import.meta.url)
  const dir = (n) => require.resolve(`${n}/package.json`).replace(/package\.json$/, '')
  const { Context } = await import(pathToFileURL(dir('@deepseek-ai/cordis') + 'lib/index.js').href)
  const { WebServer } = await import(pathToFileURL(dir('@deepseek-ai/dsh-host-webserver') + 'lib/index.js').href)
  dshCtx = new Context()
  dshCtx.plugin(WebServer, { host: '127.0.0.1', port: 0 })
  await until(() => dshCtx.webServer?.port, 3000, 'dsh webserver')
  label = `dsh-host-webserver ${require(dir('@deepseek-ai/dsh-host-webserver') + 'package.json').version}`
}
const h = await voiceHostWs({ transport: 'ws' }, dshCtx ? { realWebServer: dshCtx.webServer } : {})
const ws = new m.WsVoiceStream({ base: `${h.origin}/voice-mode`, tabId: 'bench-ws', state: m.newWsTransportState(), makeEventSource: () => { throw new Error('fallback') } })
await until(() => ws.readyState === 1, 3000, 'ws open')
await h.post('toggle', { sessionId: 'b1', on: true, tabId: 'bench-ws' })

const chunk = new Float32Array(4800).map((_, i) => Math.sin(i / 10) * 0.3) // 300 ms @ 16 kHz
const url = (final) => `${h.origin}/voice-mode/asr?sessionId=b1&final=${final ? 1 : 0}&offset=0&epoch=1`
const results = { httpPartial: [], wsPartial: [], httpFinal: [], wsFinal: [], sseFrame: [], wsFrame: [] }
for (let i = 0; i < rounds; i++) {
  await sleep(90) // stay under the real /asr limit (60 req/s per session), close to the client's 100 ms cadence
  for (const [key, fn] of [
    ['httpPartial', () => fetch(url(false), { method: 'POST', headers: { origin: h.origin }, body: chunk.slice().buffer })],
    ['wsPartial', () => ws.request(url(false), { method: 'POST', body: chunk.slice().buffer })],
    ['httpFinal', () => fetch(url(true), { method: 'POST', headers: { origin: h.origin }, body: new ArrayBuffer(0) })],
    ['wsFinal', () => ws.request(url(true), { method: 'POST', body: new ArrayBuffer(0) })],
  ]) {
    const t0 = performance.now()
    const r = await fn()
    await r.text()
    if (r.status !== 200) throw new Error(`${key} status ${r.status}`)
    results[key].push(performance.now() - t0)
  }
}

// Downlink: an SSE reader (fetch stream) and the WS stream both subscribed; each synthesis completion
// broadcasts one audio frame to both. Rate: one sentence at a time.
const sseSeen = []
const ac = new AbortController()
const sse = await fetch(`${h.origin}/voice-mode/stream?tabId=bench-sse`, { headers: { origin: h.origin }, signal: ac.signal })
;(async () => {
  const reader = sse.body.getReader(); const dec = new TextDecoder(); let buf = ''
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break
      buf += dec.decode(value, { stream: true })
      let i
      while ((i = buf.indexOf('\n\n')) >= 0) { const block = buf.slice(0, i); buf = buf.slice(i + 2); if (block.includes('event: audio')) sseSeen.push(performance.now()) }
    }
  } catch {}
})()
const wsSeen = []
ws.addEventListener('audio', () => wsSeen.push(performance.now()))
await sleep(100)
const frameRounds = Math.min(rounds, 100)
for (let i = 0; i < frameRounds; i++) {
  const s0 = sseSeen.length, w0 = wsSeen.length
  const speaking = h.speak('b1', `Vakya number ${i} hai.`)
  await until(() => h.jobs.length > 0, 3000, 'job')
  const t0 = performance.now()
  h.jobs.shift().resolve()
  await until(() => sseSeen.length > s0 && wsSeen.length > w0, 3000, 'frames')
  results.sseFrame.push(sseSeen[s0] - t0)
  results.wsFrame.push(wsSeen[w0] - t0)
  await speaking
  await until(() => sseSeen.length >= s0 + 2 && wsSeen.length >= w0 + 2, 1000, 'final frames').catch(() => {})
}
ac.abort()
ws.close()
await h.close()

console.log(`Node ${process.version}, loopback TCP, ${label}, real index.ts routes, ${rounds} rounds`)
console.log(`uplink partial (300 ms f32 19.2 KB vs int16 9.6 KB)  HTTP POST: ${fmt(results.httpPartial)}`)
console.log(`                                                       WS      : ${fmt(results.wsPartial)}`)
console.log(`uplink final (empty body)                             HTTP POST: ${fmt(results.httpFinal)}`)
console.log(`                                                       WS      : ${fmt(results.wsFinal)}`)
console.log(`TTS frame delivery (synthesis done → page event)      SSE     : ${fmt(results.sseFrame)}`)
console.log(`                                                       WS      : ${fmt(results.wsFrame)}`)
process.exit(0)

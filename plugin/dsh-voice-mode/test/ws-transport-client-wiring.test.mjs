// Maya patch D1: client.tsx wiring of the voice WebSocket (real bus via the voice-client helper).
import assert from 'node:assert/strict'
import { voiceClient } from './helpers/voice-client.mjs'
import { readFileSync } from 'node:fs'

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`) }
const sockets = []
globalThis.WebSocket = class { constructor(url) { this.url = url; this.readyState = 0; sockets.push(this) } send() {} close() { this.readyState = 3 } }

const c = await voiceClient()
await t('rule 2: without the host announcing ws the bus uses EventSource only, never a WebSocket', async () => {
  assert.equal(c.sources.length, 1)
  assert.equal(sockets.length, 0)
  c.bus.setWsTransport(false) // what fetchConfig does when /config has no transport key: no-op
  assert.equal(c.sources.length, 1)
  assert.equal(sockets.length, 0)
})
await t('asrFetch without a live socket is plain fetch (same URL / init)', async () => {
  const before = c.requests.length
  await c.bus.asrFetch('http://localhost/voice-mode/asr?sessionId=s&final=0', { method: 'POST' })
  assert.equal(c.requests.length, before + 1)
  assert.equal(c.requests.at(-1).url, 'http://localhost/voice-mode/asr?sessionId=s&final=0')
})
await t('host announces ws → the stream switches to the voice WebSocket at /voice-mode/ws with the tab id', async () => {
  c.bus.setWsTransport(true)
  assert.equal(sockets.length, 1)
  assert.match(sockets[0].url, /^ws:\/\/localhost\/voice-mode\/ws\?tabId=tab$/)
})
await t('socket never says hello → HTTP+SSE fallback within the open timeout (sticky for the page)', async () => {
  const before = c.sources.length
  await new Promise((r) => setTimeout(r, 2300))
  assert.equal(c.sources.length, before + 1, 'a new EventSource after the fallback')
  c.bus.setWsTransport(false)
  c.bus.setWsTransport(true) // sticky: no new socket attempt this page session
  assert.equal(sockets.length, 1)
})
await t('source wiring: engine gets fetchAsr only when /config says ws; asr.ts reads it per call', () => {
  const client = readFileSync(new URL('../src/client.tsx', import.meta.url), 'utf8')
  assert.ok(client.includes("...(cfg.transport === 'ws' && bus.asrFetch ? { fetchAsr: bus.asrFetch } : {})"))
  assert.ok(client.includes("...(c.transport === 'ws' ? { transport: 'ws' as const } : {})"))
  const asr = readFileSync(new URL('../src/asr.ts', import.meta.url), 'utf8')
  assert.ok(asr.includes('const asrFetch: typeof fetch = (input, init) => (config.fetchAsr ?? fetch)(input, init)'))
  assert.equal((asr.match(/await fetch\(/g) ?? []).length, 0, 'every /asr request goes through asrFetch')
})
c.close()
console.log(`\nws-transport-client-wiring：${passed} 项通过`)
process.exit(0)

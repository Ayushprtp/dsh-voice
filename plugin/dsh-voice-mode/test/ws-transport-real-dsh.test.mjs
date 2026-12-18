// Maya patch D1: the plugin's voice WebSocket mounted on the REAL dsh webserver (the installed
// @deepseek-ai/dsh-host-webserver, booted with cordis) — registerUpgrade dispatch, handshake, stream
// events, /asr over the socket, and the HTTP routes side by side.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { loadWsModules } from './helpers/ws-inmem.mjs'
import { voiceHostWs, until } from './helpers/voice-host-ws.mjs'

const require = createRequire(import.meta.url)
const pkgDir = (name) => require.resolve(`${name}/package.json`).replace(/package\.json$/, '')
const { Context } = await import(pathToFileURL(pkgDir('@deepseek-ai/cordis') + 'lib/index.js').href)
const webserverPkg = require(`${pkgDir('@deepseek-ai/dsh-host-webserver')}package.json`)
const { WebServer } = await import(pathToFileURL(pkgDir('@deepseek-ai/dsh-host-webserver') + 'lib/index.js').href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`) }
const m = await loadWsModules()
const ctx = new Context()
ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 })
await until(() => ctx.webServer?.port, 3000, 'dsh webserver listening')
console.log(`dsh-host-webserver ${webserverPkg.version} on :${ctx.webServer.port}`)
const h = await voiceHostWs({ transport: 'ws' }, { realWebServer: ctx.webServer })

await t('real dsh: /config announces ws; the upgrade route is registered and answers a handshake', async () => {
  const cfg = await (await fetch(`${h.origin}/voice-mode/config`)).json()
  assert.equal(cfg.transport, 'ws')
  const ws = new WebSocket(`${h.origin.replace('http', 'ws')}/voice-mode/ws?tabId=probe`)
  const first = await new Promise((r, j) => { ws.onmessage = (e) => r(String(e.data)); ws.onerror = () => j(new Error('ws error')) })
  assert.match(first, /^h\n\{"connId":/)
  ws.close()
})
await t('real dsh: stream events + /asr over the socket; HTTP control routes unchanged', async () => {
  const s = new m.WsVoiceStream({ base: `${h.origin}/voice-mode`, tabId: 'real1', state: m.newWsTransportState(), makeEventSource: () => { throw new Error('unexpected fallback') } })
  const seen = []
  for (const type of ['open', 'mode', 'focus', 'display']) s.addEventListener(type, (e) => seen.push({ type, data: e.data ? JSON.parse(e.data) : null }))
  await until(() => seen.some((e) => e.type === 'display'), 3000, 'initial events')
  const on = await h.post('toggle', { sessionId: 'r1', on: true, tabId: 'real1' })
  assert.equal(on.status, 200)
  await until(() => seen.some((e) => e.type === 'mode' && e.data.active === 'r1'), 3000, 'mode over ws')
  const r = await s.request(`${h.origin}/voice-mode/asr?sessionId=r1&final=0&offset=0&epoch=2`, { method: 'POST', body: new Float32Array(1600).fill(0.1).buffer })
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { text: 'n=1600', epoch: '2', final: '0' })
  assert.equal(s.mode, 'ws')
  s.close()
})
await t('real dsh: unknown upgrade path is still destroyed by dsh (we only own /voice-mode/ws)', async () => {
  const ws = new WebSocket(`${h.origin.replace('http', 'ws')}/voice-mode/other`)
  const out = await new Promise((r) => { ws.onopen = () => r('open'); ws.onerror = () => r('refused'); ws.onclose = () => r('refused') })
  assert.equal(out, 'refused')
})
await h.close()
await ctx.dispose?.()
console.log(`\nws-transport-real-dsh：${passed} 项通过`)
process.exit(0)

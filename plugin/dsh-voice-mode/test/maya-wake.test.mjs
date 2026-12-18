/**
 * Maya patch E3: "Hey Maya" / "Maya suno" wake phrases through remote ASR windows (asr-prefix fallback).
 * - wakeKey / matchWakePhrase on real Maya STT window transcripts (mixed Latin/Devanagari) and near misses.
 * - resolveMayaWake (opt-in, needs remote ASR), WakeAsrGate (single flight + per-minute limit).
 * - /wake-check route: guards, 404 when off, size limit, match only (never the text), ASR failure.
 * - Real src/asr.ts engine (fake audio + fake host): one window per standby utterance (≤ windowMs), a match wakes
 *   and the phrase is stripped from the final; no match stays in standby and sends nothing; no wakeCheck = upstream.
 * Run: node test/maya-wake.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'dshvm-maya-wake-'))
let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

const W = await (async () => {
  const out = join(tmp, 'wake.mjs')
  await build({ stdin: { contents: "export * from './wake-asr.ts'; export * from './wake-asr-route.ts'", resolveDir: join(here, '..', 'src'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
})()

const PHRASES = W.MAYA_WAKE_DEFAULTS.phrases

await t('wakeKey: Devanagari and spelling variants share one key', () => {
  assert.equal(W.wakeKey('माया सुनो'), 'maya suno')
  assert.equal(W.wakeKey('maaya सुनो'), 'maya suno')
  assert.equal(W.wakeKey('Maya suno!'), 'maya suno')
  assert.equal(W.wakeKey('हे माया'), 'he maya')
  assert.equal(W.wakeKey('रिपोर्ट'), 'riport')
})

await t('matchWakePhrase: real Maya STT window transcripts wake', () => {
  // transcripts returned by Maya STT for 2 s TTS windows during the evaluation (docs/maya-integration.md §8.4)
  for (const text of ['maaya सुनो', 'hey माया what is the state', 'hi माया what is the status', 'hello mya', 'hello maya', 'माया सुनो, आज की', 'Hey Maya, aaj ka report', 'um hey maya'])
    assert.ok(W.matchWakePhrase(text, PHRASES), text)
})

await t('matchWakePhrase: office speech and near misses do not wake', () => {
  for (const text of ['Mayank, lunch ke baad meeting hai', 'Maaya ji ka phone aaya tha', 'Hey man, kya scene hai', 'Suno, payout kab tak aayega', 'My order has not arrived', 'Hema ne ClickGo pe campaign banaya', 'Hey, can you send me the postback logs', 'मैं आज ऑफिस देर से आऊंगा', 'the report mentions maya suno later', ''])
    assert.equal(W.matchWakePhrase(text, PHRASES), null, text)
  assert.equal(W.matchWakePhrase('maya', ['maya']), null, 'phrases shorter than 6 letters are ignored')
})

await t('stripWakePhrase: any script, word boundary, command kept when not found', () => {
  assert.equal(W.stripWakePhrase('माया सुनो, आज की रिपोर्ट दिखाओ', 'maya suno'), 'आज की रिपोर्ट दिखाओ')
  assert.equal(W.stripWakePhrase('Maaya suno campaign pause karo', 'maya suno'), 'campaign pause karo')
  assert.equal(W.stripWakePhrase('Hey Maya, what is the status?', 'hey maya'), 'what is the status?')
  assert.equal(W.stripWakePhrase('hey माया what is the status', 'hey maya'), 'what is the status')
  assert.equal(W.stripWakePhrase('report dikhao', 'hey maya'), 'report dikhao')
  assert.equal(W.stripWakePhrase('Hey Mayank, kya hua', 'hey maya'), 'Hey Mayank, kya hua', 'no cut inside a word')
})

await t('resolveMayaWake: off by default, needs remote ASR, clamps, kws → asr-prefix', () => {
  assert.equal(W.resolveMayaWake(undefined, true), null)
  assert.equal(W.resolveMayaWake(W.MAYA_WAKE_DEFAULTS, true), null, 'default enabled: false')
  assert.equal(W.resolveMayaWake({ ...W.MAYA_WAKE_DEFAULTS, enabled: true }, false), null, 'rule 2: no remote ASR')
  const r = W.resolveMayaWake({ enabled: true, engine: 'kws', phrases: ['hey maya', 'ab'], windowMs: 9000, maxPerMinute: 0 }, true)
  assert.deepEqual(r, { enabled: true, engine: 'asr-prefix', phrases: ['hey maya'], windowMs: 2000, maxPerMinute: 12 })
  assert.equal(W.resolveMayaWake({ enabled: true, phrases: ['ab'] }, true), null)
  assert.deepEqual(W.mayaWakeBootPayload(r), { windowMs: 2000, label: 'hey maya' })
  assert.equal(W.mayaWakeBootPayload(null), null)
  assert.equal(W.parseMayaWakeBoot({ windowMs: 5000 }), undefined)
  assert.deepEqual(W.parseMayaWakeBoot({ windowMs: 1500, label: 'hey maya' }), { windowMs: 1500, label: 'hey maya' })
})

await t('WakeAsrGate: one in flight per session, per-minute limit', () => {
  const g = new W.WakeAsrGate()
  assert.equal(g.take('s', 2, 0), true)
  assert.equal(g.take('s', 2, 10), false, 'in flight')
  assert.equal(g.take('other', 2, 10), true)
  g.done('s')
  assert.equal(g.take('s', 2, 20), true)
  g.done('s')
  assert.equal(g.take('s', 2, 30), false, 'limit')
  assert.equal(g.take('s', 2, 60_001), true, 'window slides')
})

// ---------------------------------------------------------------- route
function routeReq({ method = 'POST', url = '/voice-mode/wake-check?sessionId=s1', body = Buffer.alloc(0) } = {}) {
  const req = new EventEmitter()
  Object.assign(req, { method, url, headers: {}, destroy() {} })
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v } }
  const out = new Promise((resolve) => { res.done = resolve })
  return { req, res, out, send() { if (body.length) req.emit('data', body); req.emit('end') } }
}
const pcm16 = (seconds, amp = 0.1) => { const b = Buffer.alloc(Math.round(seconds * 16000) * 2); for (let i = 0; i < b.length / 2; i++) b.writeInt16LE(Math.round(amp * 32767), i * 2); return b }

function makeRoute({ cfg = W.resolveMayaWake({ enabled: true }, true), remote = { baseUrl: 'http://maya:8201/v1', model: 'm', language: '', apiKey: 'k', hidePartials: true, timeoutMs: 15000, onFailure: 'drop' }, text = 'maaya सुनो campaign', fail = false, deny = false } = {}) {
  const calls = []
  const gate = new W.WakeAsrGate()
  const handler = W.createWakeCheckRoute({
    config: () => cfg, remote: () => remote, gate,
    transcribe: async (chunks, o) => { calls.push({ samples: chunks.reduce((n, c) => n + c.length, 0), timeoutMs: o.timeoutMs }); if (fail) throw new Error('down'); return text },
    denyNonLoopback: () => deny, denyCrossOrigin: () => false,
    respondJson: (res, status, body) => res.done({ status, body }),
    now: () => 1000,
  })
  return { handler, calls, gate }
}

await t('/wake-check: match returns the phrase only, never the transcript', async () => {
  const r = makeRoute()
  const x = routeReq({ body: pcm16(1.5) })
  r.handler(x.req, x.res); x.send()
  const { status, body } = await x.out
  assert.equal(status, 200)
  assert.deepEqual(body, { match: 'maya suno' })
  assert.equal(r.calls[0].samples, 24000)
  assert.equal(r.calls[0].timeoutMs, 5000, 'wake checks never wait the full ASR timeout')
  assert.ok(!JSON.stringify(body).includes('campaign'))
})

await t('/wake-check: off (404), guards, method, session, size, rate, ASR failure', async () => {
  const run = async (opts, reqOpts) => { const r = makeRoute(opts); const x = routeReq(reqOpts); r.handler(x.req, x.res); x.send(); return Promise.race([x.out, new Promise((res) => setTimeout(() => res('no-response'), 50))]) }
  assert.equal((await run({ cfg: null })).status, 404)
  assert.equal((await run({ remote: null })).status, 404)
  assert.equal(await run({ deny: true }), 'no-response', 'non-loopback denied by guard')
  assert.equal((await run({}, { method: 'GET' })).status, 405)
  assert.equal((await run({}, { url: '/voice-mode/wake-check' })).status, 400)
  assert.equal((await run({}, { body: pcm16(2.5) })).status, 413)
  assert.deepEqual((await run({ fail: true }, { body: pcm16(1) })).body.match, null)
  assert.equal((await run({ fail: true }, { body: pcm16(1) })).status, 502)
  assert.deepEqual((await run({ text: 'Mayank lunch' }, { body: pcm16(1) })).body, { match: null })
  assert.deepEqual((await run({}, { body: pcm16(0.05) })).body, { match: null }, 'tiny window is not sent')
  const r = makeRoute()
  r.gate.take('s1', 12, 1000) // a check is already in flight
  const x = routeReq({ body: pcm16(1) })
  r.handler(x.req, x.res); x.send()
  assert.equal((await x.out).status, 429)
  assert.equal(r.calls.length, 0)
})

await t('floatToPcm16 ↔ pcm16ToFloat round trip', () => {
  const f = new Float32Array([0, 0.5, -0.5, 1, -1])
  const back = W.pcm16ToFloat(Buffer.from(W.floatToPcm16(f)))
  for (let i = 0; i < f.length; i++) assert.ok(Math.abs(back[i] - f[i]) < 1e-3)
})

// ---------------------------------------------------------------- real asr.ts engine
let NOW = 1_000_000
const realNow = Date.now
Date.now = () => NOW
const savedPerf = globalThis.performance
globalThis.performance = { now: () => NOW }
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.location = { origin: 'http://127.0.0.1:3018' }
const SR = 16000
const FRAME = 1024
let capturedNode = null
class FakeAudioWorkletNode { constructor() { this.port = { onmessage: null }; capturedNode = this } connect() {} disconnect() {} }
class FakeAudioContext {
  constructor() { this.sampleRate = SR; this.destination = {}; this.audioWorklet = { addModule: async () => {} } }
  createMediaStreamSource() { return { connect() {} } }
  createScriptProcessor() { return { connect() {}, disconnect() {}, onaudioprocess: null } }
  async resume() {}
  async close() {}
}
const fakeTrack = { getSettings: () => ({ echoCancellation: true }), stop() {} }
const fakeStream = { getAudioTracks: () => [fakeTrack], getTracks: () => [fakeTrack] }
globalThis.AudioContext = FakeAudioContext
globalThis.window = { AudioContext: FakeAudioContext }
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: async () => fakeStream } }, configurable: true, writable: true })
globalThis.AudioWorkletNode = FakeAudioWorkletNode

// fake host: partials say nothing useful (Hindi is not understood locally); the final returns FINAL_TEXT
let FINAL_TEXT = ''
const host = { finals: 0, partials: 0 }
globalThis.fetch = async (url) => {
  const p = new URL(String(url)).searchParams
  if (p.get('reset') === '1') return new Response('{"ok":true}', { status: 200 })
  if (p.get('vadOnly') === '1') return new Response('{"isSpeech":false}', { status: 200 })
  if (p.get('final') === '1') { host.finals++; return new Response(JSON.stringify({ text: FINAL_TEXT }), { status: 200 }) }
  host.partials++
  return new Response(JSON.stringify({ text: 'मा', endpoint: false }), { status: 200 })
}

const sherpaStub = join(tmp, 'sherpa-stub.mjs')
writeFileSync(sherpaStub, 'export function createOnlineRecognizer(){return {}}\nexport function createVad(){return {}}\nexport default {}\n')
const modelsStub = join(tmp, 'models-stub.mjs')
writeFileSync(modelsStub, "export const HOST_PRIMARY='https://huggingface.co'\nexport function validateModelHost(h){return h||HOST_PRIMARY}\nexport async function ensureModelFile(){return true}\nexport async function ensureModelTree(){return true}\n")
const asrBundle = join(tmp, 'asr.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr.ts')], outfile: asrBundle, bundle: true, format: 'esm', platform: 'neutral', external: ['sherpa-onnx'],
  define: { __AUDIO_WORKLET__: JSON.stringify('/* noop */') }, logLevel: 'silent',
  plugins: [{ name: 'stub-models', setup(b) { b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub })) } }],
})
const { createAsrEngine } = await import(pathToFileURL(asrBundle).href)

const tick = () => new Promise((r) => setImmediate(r))
async function say(amp, ms) {
  for (let i = 0; i < Math.max(1, Math.round(ms / 64)); i++) {
    NOW += 64
    capturedNode.port.onmessage({ data: new Float32Array(FRAME).fill(amp) })
    await tick()
  }
}
function makeEngine(wakeCheck, windowMs = 2000) {
  let state = 'idle'
  const segments = []
  const checks = []
  const engine = createAsrEngine({
    silenceMs: 900, basePath: '/voice-mode', mode: 'toggle', bargeInMode: 'auto', wakeWord: '', isPlaying: () => false,
    ...(wakeCheck ? { wakeCheck: async (pcm) => { checks.push(pcm.length); return wakeCheck(pcm) }, wakeWindowMs: windowMs } : {}),
  }, 'sess-wake')
  engine.onState((s) => { state = s })
  engine.onSegment((txt) => segments.push(txt))
  return { engine, segments, checks, get state() { return state } }
}
const SPEECH = 0.06
const SIL = 0.0005

await t('engine: "Maya suno, …" → one check, wakes, phrase stripped from the final', async () => {
  FINAL_TEXT = 'Maya suno, campaign ka payout check karo'
  const h = makeEngine(async () => 'maya suno')
  await h.engine.start()
  assert.equal(h.state, 'wake', 'wakeCheck alone enables wake standby')
  await say(SPEECH, 1200)
  await say(SIL, 400) // pause → check fires
  await say(SIL, 64)
  assert.equal(h.checks.length, 1)
  assert.ok(h.checks[0] > 0 && h.checks[0] <= 2 * SR)
  assert.equal(h.state, 'listening')
  await say(SIL, 1500) // endpoint → final
  for (let i = 0; i < 20; i++) await tick()
  assert.deepEqual(h.segments, ['campaign ka payout check karo'])
  await h.engine.stop()
})

await t('engine: long standby speech → the window is capped at windowMs and sent once', async () => {
  FINAL_TEXT = ''
  const h = makeEngine(async () => null, 1500)
  await h.engine.start()
  await say(SPEECH, 4000)
  await say(SIL, 1200)
  assert.equal(h.checks.length, 1)
  assert.ok(h.checks[0] <= 1.5 * SR + FRAME, `window ${h.checks[0]} samples`)
  assert.equal(h.state, 'wake', 'no match → still standby')
  assert.equal(h.segments.length, 0, 'nothing sent')
  // next utterance is checked again
  await say(SPEECH, 600)
  await say(SIL, 400)
  assert.equal(h.checks.length, 2)
  await h.engine.stop()
})

await t('engine: wake check failure keeps standby; very short noise is not checked', async () => {
  const h = makeEngine(async () => { throw new Error('network') })
  await h.engine.start()
  await say(SPEECH, 128) // < 300 ms
  await say(SIL, 1000)
  assert.equal(h.checks.length, 0)
  await say(SPEECH, 700)
  await say(SIL, 400)
  assert.equal(h.checks.length, 1)
  assert.equal(h.state, 'wake')
  await h.engine.stop()
})

await t('engine: no wakeCheck and no wake word = upstream (listening, no checks)', async () => {
  FINAL_TEXT = 'hello'
  const h = makeEngine(null)
  await h.engine.start()
  assert.equal(h.state, 'listening')
  await h.engine.stop()
})

Date.now = realNow
globalThis.performance = savedPerf
rmSync(tmp, { recursive: true, force: true })
console.log(`maya-wake: ${passed} cases ok`)

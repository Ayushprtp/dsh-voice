/**
 * Maya patch P1-7: live preview captions while speaking (remoteAsr.partialIntervalMs).
 * A real local HTTP server plays the remote ASR endpoint.
 * Covers:
 *  A) RemoteAsrPreview unit: off by default, <0.8 s never sent, interval timing, in-flight cap of 1,
 *     no resend without new audio, stale epoch aborted/dropped, abort on final (close) and reset, silent failure.
 *  B) asr-host runtime (sherpa/models stubbed): `preview` is a separate field (text stays ''), never the final,
 *     preview failures never call onRemoteAsrFailure / asr-notice, final aborts an in-flight preview,
 *     no preview requests and an unchanged response shape when off.
 *  C) client asr.ts engine (fake mic + fetch): previews go only to onPreview, never onPartial/onSegment.
 *  D) wiring (source locks): host/index/client/build.mjs.
 * Run: node test/remote-asr-preview.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'dshvm-remote-asr-preview-'))

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (cond, ms = 2000) => {
  const t0 = Date.now()
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('waitFor timeout')
    await sleep(5)
  }
}

// --- stub ASR server: behaviour per request from `script` (default: ok with `nextText`) ---
const reqs = [] // { size, aborted, done }
let mode = 'ok' // 'ok' | 'slow' | 'err500'
let nextText = 'नमस्ते preview'
let slowMs = 3000
const server = http.createServer((req, res) => {
  const chunks = []
  const rec = { size: 0, aborted: false, done: false, mode }
  reqs.push(rec)
  req.on('data', (c) => chunks.push(c))
  res.on('close', () => { if (!res.writableEnded) rec.aborted = true })
  req.on('end', () => {
    rec.size = Buffer.concat(chunks).length
    const m = rec.mode
    const text = nextText
    const finish = () => { if (rec.aborted) return; rec.done = true; res.end(JSON.stringify({ text })) }
    if (m === 'err500') { rec.done = true; res.statusCode = 500; return res.end('boom') }
    if (m === 'slow') return setTimeout(finish, slowMs)
    finish()
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const baseUrl = `http://127.0.0.1:${server.address().port}/v1`
const opts = (extra = {}) => ({ baseUrl, model: 'maya-transcribe', language: '', apiKey: '', hidePartials: true, timeoutMs: 5000, onFailure: 'drop', partialIntervalMs: 1500, ...extra })
const secs = (s) => [new Float32Array(Math.round(16000 * s)).map((_, i) => Math.sin(i / 10) * 0.3)]

// ---------------- A) unit ----------------
const unitOut = join(dir, 'preview.mjs')
await build({ entryPoints: [join(here, '..', 'src', 'remote-asr-preview.ts')], bundle: true, format: 'esm', platform: 'node', outfile: unitOut, logLevel: 'error' })
const { RemoteAsrPreview, previewIntervalMs, MIN_PREVIEW_SAMPLES } = await import(pathToFileURL(unitOut).href)

console.log('A) RemoteAsrPreview')

await t('off by default: no option / 0 / remote off → no request, undefined', async () => {
  const p = new RemoteAsrPreview()
  reqs.length = 0
  assert.equal(p.tick('s', 0, secs(2), opts({ partialIntervalMs: 0 })), undefined)
  assert.equal(p.tick('s', 0, secs(2), opts({ partialIntervalMs: undefined })), undefined)
  assert.equal(p.tick('s', 0, secs(2), null), undefined)
  await sleep(30)
  assert.equal(reqs.length, 0)
  assert.equal(previewIntervalMs(opts({ partialIntervalMs: 100 })), 500) // load floor
  assert.equal(previewIntervalMs(opts({ partialIntervalMs: 1500 })), 1500)
  assert.equal(MIN_PREVIEW_SAMPLES, 12800)
})

await t('timing: <0.8 s never sent; first at >=0.8 s; in-flight cap 1; next only after interval and new audio', async () => {
  let now = 1_000_000
  const p = new RemoteAsrPreview(undefined, () => now)
  reqs.length = 0
  mode = 'slow'; slowMs = 200; nextText = 'पहला'
  assert.equal(p.tick('s', 0, secs(0.7), opts()), undefined)
  await sleep(20)
  assert.equal(reqs.length, 0, 'under 0.8 s: no request')
  p.tick('s', 0, secs(0.9), opts())
  for (let i = 0; i < 5; i++) { now += 2000; p.tick('s', 0, secs(1 + i * 0.1), opts()) } // in flight → no more
  await sleep(30)
  assert.equal(reqs.length, 1, 'at most 1 in flight')
  assert.ok(p.inflight('s'))
  await waitFor(() => !p.inflight('s'))
  assert.equal(p.tick('s', 0, secs(1.5), opts()), 'पहला') // result shown; interval already elapsed → 2nd starts
  await sleep(20)
  assert.equal(reqs.length, 2)
  await waitFor(() => !p.inflight('s'))
  now += 500 // < interval
  nextText = 'दूसरा'
  p.tick('s', 0, secs(2), opts())
  await sleep(30)
  assert.equal(reqs.length, 2, 'not before the interval')
  now += 1000 // interval elapsed, but no new audio
  p.tick('s', 0, secs(1.5), opts())
  await sleep(30)
  assert.equal(reqs.length, 2, 'no resend without new audio')
  mode = 'ok'
  p.tick('s', 0, secs(2.5), opts())
  await waitFor(() => !p.inflight('s'))
  assert.equal(p.tick('s', 0, secs(2.5), opts()), 'दूसरा')
  p.dispose()
})

await t('stale epoch: a newer segment aborts the older preview and its result is never shown', async () => {
  let now = 2_000_000
  const p = new RemoteAsrPreview(undefined, () => now)
  reqs.length = 0
  mode = 'slow'; slowMs = 400; nextText = 'old'
  p.tick('s', 3, secs(1), opts())
  await sleep(20)
  mode = 'ok'; nextText = 'new'
  assert.equal(p.tick('s', 4, secs(0.5), opts()), undefined) // epoch 4 starts: epoch 3 preview aborted
  await waitFor(() => reqs[0].aborted)
  assert.equal(p.inflight('s'), false)
  await sleep(450)
  assert.equal(p.tick('s', 3, secs(2), opts()), undefined, 'older epoch is stale: nothing shown, nothing sent')
  await sleep(20)
  assert.equal(reqs.length, 1)
  p.dispose()
})

await t('final (close) aborts the in-flight preview promptly; the epoch is never previewed again', async () => {
  let now = 3_000_000
  const p = new RemoteAsrPreview(undefined, () => now)
  reqs.length = 0
  mode = 'slow'; slowMs = 3000; nextText = 'late'
  p.tick('s', 0, secs(1), opts())
  await sleep(20)
  const t0 = Date.now()
  p.close('s', 0)
  await waitFor(() => reqs[0].aborted, 1000)
  assert.ok(Date.now() - t0 < 1000)
  now += 5000
  assert.equal(p.tick('s', 0, secs(3), opts()), undefined)
  await sleep(20)
  assert.equal(reqs.length, 1, 'no preview after the final started')
  // next segment works normally
  mode = 'ok'; nextText = 'next'
  p.tick('s', 1, secs(1), opts())
  await waitFor(() => !p.inflight('s'))
  assert.equal(p.tick('s', 1, secs(1), opts()), 'next')
  p.dispose()
})

await t('a result that lands after the final never overwrites it (close wins)', async () => {
  // transcribe stub resolves only after close(): the late text must be dropped.
  let release
  const fake = () => new Promise((r) => { release = r })
  const p = new RemoteAsrPreview(fake, () => 1)
  p.tick('s', 0, secs(1), opts())
  p.close('s', 0)
  release('LATE PREVIEW')
  await sleep(5)
  assert.equal(p.tick('s', 0, secs(1), opts()), undefined)
})

await t('reset / barge-in aborts the in-flight preview and forgets the session', async () => {
  const p = new RemoteAsrPreview()
  reqs.length = 0
  mode = 'slow'; slowMs = 3000
  p.tick('s', 0, secs(1), opts())
  p.tick('other', 0, secs(1), opts())
  await sleep(20)
  p.reset('s')
  await waitFor(() => reqs.filter((r) => r.aborted).length === 1, 1000)
  assert.equal(p.inflight('s'), false)
  assert.equal(p.inflight('other'), true, 'reset is per session')
  p.dispose()
  await waitFor(() => reqs.filter((r) => r.aborted).length === 2, 1000)
})

await t('failure is silent: no throw, nothing shown, the next interval retries', async () => {
  let now = 4_000_000
  const p = new RemoteAsrPreview(undefined, () => now)
  reqs.length = 0
  mode = 'err500'
  p.tick('s', 0, secs(1), opts())
  await waitFor(() => !p.inflight('s'))
  now += 1500
  assert.equal(p.tick('s', 0, secs(1.6), opts()), undefined)
  await waitFor(() => !p.inflight('s'))
  assert.equal(reqs.length, 2)
  p.tick('s', 0, secs(1.7), opts({ baseUrl: 'http://127.0.0.1:9/v1' })) // connection refused, same
  now += 1500
  await waitFor(() => !p.inflight('s'))
  p.dispose()
})

// ---------------- B) asr-host runtime ----------------
console.log('B) asr-host runtime')
const sherpaStub = join(dir, 'sherpa-stub.mjs')
writeFileSync(sherpaStub, `
export function createOnlineRecognizer() {
  return {
    createStream: () => ({ acceptWaveform: () => {}, clear: () => {}, free: () => {} }),
    isReady: () => false, decode: () => {}, getResult: () => ({ text: 'zipformer junk' }), free: () => {},
    config: { featConfig: { sampleRate: 16000 } },
  }
}
export function createVad() {
  return { acceptWaveform: () => {}, isDetected: () => true, isEmpty: () => true, front: () => ({ samples: new Float32Array(0), start: 0 }), pop: () => {}, clear: () => {}, free: () => {} }
}
export default { createOnlineRecognizer, createVad }
`)
const modelsStub = join(dir, 'models-stub.mjs')
writeFileSync(modelsStub, `
export const HOST_PRIMARY = 'https://huggingface.co'
export function validateModelHost(h) { return h || HOST_PRIMARY }
export async function ensureModelFile() { return true }
export async function ensureModelTree() { return true }
`)
const hostOut = join(dir, 'asr-host.bundle.mjs')
await build({
  entryPoints: [join(here, '..', 'src', 'asr-host.ts')], outfile: hostOut, bundle: true, format: 'esm', platform: 'node',
  alias: { 'sherpa-onnx': sherpaStub },
  plugins: [{ name: 'stub-models', setup(b) { b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub })) } }],
  logLevel: 'silent',
})
const { createAsrRuntime } = await import(pathToFileURL(hostOut).href)
const runtime = (remote) => {
  const notices = []
  const failures = []
  const asr = createAsrRuntime({
    cacheDir: dir, modelHost: () => 'huggingface.co', senseVoice: () => false, silenceMs: () => 1500, senseITN: () => true,
    allowCustomHost: false, broadcast: (ev, p) => { if (ev === 'asr-notice') notices.push(p) }, bargeInMode: () => 'auto',
    remoteAsr: () => remote, onRemoteAsrFailure: (...a) => failures.push(a),
  })
  return { asr, notices, failures }
}
const chunk = (s) => secs(s)[0]

await t('preview is a separate field (text stays hidden) and is never the final text', async () => {
  const { asr } = runtime(opts())
  try {
    reqs.length = 0
    mode = 'ok'; nextText = 'PREVIEW हिंदी'
    const a = await asr.feed('s', chunk(1), false, 0, 0)
    assert.equal(a.text, '')
    assert.equal(a.preview, undefined) // request just started
    await waitFor(() => reqs.length === 1 && reqs[0].done)
    await sleep(10)
    const b = await asr.feed('s', chunk(0.1), false, 16000, 0)
    assert.equal(b.text, '', 'hidePartials: text never carries the preview')
    assert.equal(b.preview, 'PREVIEW हिंदी')
    nextText = 'FINAL हिंदी'
    const f = await asr.feed('s', new Float32Array(0), true, 17600, 0)
    assert.equal(f.text, 'FINAL हिंदी')
    assert.equal(f.preview, undefined)
    // late partial for the finalized epoch: cached final, no preview
    const late = await asr.feed('s', chunk(0.1), false, 17600, 0)
    assert.deepEqual(late, { text: 'FINAL हिंदी' })
  } finally { asr.dispose() }
})

await t('final failure with a preview on screen: dropped (""), never the preview text', async () => {
  const { asr, failures, notices } = runtime(opts())
  try {
    reqs.length = 0
    mode = 'ok'; nextText = 'PREVIEW ONLY'
    await asr.feed('s', chunk(1), false, 0, 0)
    await waitFor(() => reqs.length === 1 && reqs[0].done)
    await sleep(10)
    assert.equal((await asr.feed('s', chunk(0.1), false, 16000, 0)).preview, 'PREVIEW ONLY')
    mode = 'err500'
    const f = await asr.feed('s', new Float32Array(0), true, 17600, 0)
    assert.equal(f.text, '')
    assert.equal(failures.length, 1, 'only the final failure counts')
    assert.equal(notices.length, 1)
  } finally { asr.dispose() }
})

await t('preview failures are silent: no onRemoteAsrFailure, no asr-notice, final still ok', async () => {
  const { asr, failures, notices } = runtime(opts({ partialIntervalMs: 500 }))
  try {
    reqs.length = 0
    mode = 'err500'
    await asr.feed('s', chunk(1), false, 0, 0)
    await waitFor(() => reqs.length === 1 && reqs[0].done)
    await sleep(550)
    await asr.feed('s', chunk(0.2), false, 16000, 0)
    await waitFor(() => reqs.length === 2 && reqs[1].done)
    await sleep(10)
    assert.equal(failures.length, 0)
    assert.equal(notices.length, 0)
    mode = 'ok'; nextText = 'FINAL OK'
    assert.equal((await asr.feed('s', new Float32Array(0), true, 19200, 0)).text, 'FINAL OK')
  } finally { asr.dispose() }
})

await t('final aborts an in-flight preview; reset aborts too', async () => {
  const { asr } = runtime(opts())
  try {
    reqs.length = 0
    mode = 'slow'; slowMs = 3000
    await asr.feed('s', chunk(1), false, 0, 0)
    await sleep(30)
    mode = 'ok'; nextText = 'FINAL'
    const f = await asr.feed('s', new Float32Array(0), true, 16000, 0)
    assert.equal(f.text, 'FINAL')
    await waitFor(() => reqs[0].aborted, 1000)
    mode = 'slow'
    await asr.feed('s', chunk(1), false, 0, 1)
    await sleep(30)
    asr.reset('s')
    await waitFor(() => reqs[2].aborted, 1000)
  } finally { asr.dispose() }
})

await t('off (partialIntervalMs 0) or baseUrl empty: no preview requests, response shape unchanged', async () => {
  for (const remote of [opts({ partialIntervalMs: 0 }), null, opts({ baseUrl: '' })]) {
    const { asr } = runtime(remote)
    try {
      reqs.length = 0
      const a = await asr.feed('s', chunk(1.5), false, 0, 0)
      await sleep(30)
      assert.equal(reqs.length, 0)
      assert.ok(!('preview' in a))
      assert.deepEqual(Object.keys(a).sort(), ['endpoint', 'isSpeech', 'text'])
    } finally { asr.dispose() }
  }
})

// ---------------- C) client engine ----------------
console.log('C) client asr.ts engine')
await t('client: preview goes only to onPreview; onPartial/onSegment never see it; final is what is sent', async () => {
  const saved = {
    AudioContext: globalThis.AudioContext, AudioWorkletNode: globalThis.AudioWorkletNode, window: globalThis.window,
    navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), fetch: globalThis.fetch, location: globalThis.location,
    localStorage: globalThis.localStorage, dateNow: Date.now, perf: globalThis.performance, cou: globalThis.URL.createObjectURL,
  }
  let now = 5_000_000
  Date.now = () => now
  globalThis.performance = { now: () => now }
  let port = null
  class FakeWorkletNode { constructor() { this.port = { onmessage: null }; port = this.port } connect() {} disconnect() {} }
  class FakeAudioContext {
    sampleRate = 16000; destination = {}; audioWorklet = { addModule: async () => {} }
    createMediaStreamSource() { return { connect() {} } }
    async resume() {} async close() {}
  }
  const fakeTrack = { getSettings: () => ({ echoCancellation: true }), stop() {} }
  const fakeStream = { getAudioTracks: () => [fakeTrack], getTracks: () => [fakeTrack] }
  globalThis.AudioContext = FakeAudioContext
  globalThis.AudioWorkletNode = FakeWorkletNode
  globalThis.window = { AudioContext: FakeAudioContext }
  globalThis.location = { origin: 'http://127.0.0.1:3018' }
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: async () => fakeStream } }, configurable: true, writable: true })
  globalThis.URL.createObjectURL = () => 'blob:mock-worklet'
  let finalText = 'FINAL टेक्स्ट'
  globalThis.fetch = async (url) => {
    const u = String(url)
    if (u.includes('final=1')) return new Response(JSON.stringify({ text: finalText }), { status: 200 })
    return new Response(JSON.stringify({ text: '', endpoint: false, isSpeech: true, preview: 'PREVIEW टेक्स्ट' }), { status: 200 })
  }
  try {
    const clientOut = join(dir, 'asr-client.bundle.mjs')
    await build({ entryPoints: [join(here, '..', 'src', 'asr.ts')], outfile: clientOut, bundle: true, format: 'esm', platform: 'browser', define: { __AUDIO_WORKLET__: '"// noop"' }, logLevel: 'silent' })
    const { createAsrEngine } = await import(pathToFileURL(clientOut).href)
    const eng = createAsrEngine({ silenceMs: 300, basePath: '/voice-mode', mode: 'toggle', bargeInMode: 'auto' }, 's-preview')
    const segments = [], partials = [], previews = []
    eng.onSegment((x) => segments.push(x))
    eng.onPartial((x) => partials.push(x))
    eng.onPreview((x) => previews.push(x))
    await eng.start()
    const speech = new Float32Array(1024).fill(0.09)
    const sil = new Float32Array(1024).fill(0.0005)
    const run = async (frame, n) => { for (let i = 0; i < n; i++) { now += 64; port.onmessage({ data: frame }); await new Promise((r) => setImmediate(r)) } }
    await run(speech, 16)
    assert.ok(previews.includes('PREVIEW टेक्स्ट'), 'preview delivered to onPreview')
    await run(sil, 8)
    await new Promise((r) => setImmediate(r))
    assert.deepEqual(segments, ['FINAL टेक्स्ट'], 'only the final is a segment')
    assert.ok(!partials.some((p) => p.includes('PREVIEW')), 'preview never on the partial (draft) channel')
    // dropped final (remote failure → ''): the preview must not become a segment either
    finalText = ''
    await run(speech, 16)
    await run(sil, 8)
    await new Promise((r) => setImmediate(r))
    assert.ok(!segments.some((s) => s.includes('PREVIEW')), 'preview never sent')
    await eng.stop()
  } finally {
    Date.now = saved.dateNow
    globalThis.performance = saved.perf
    globalThis.AudioContext = saved.AudioContext
    globalThis.AudioWorkletNode = saved.AudioWorkletNode
    globalThis.window = saved.window
    globalThis.fetch = saved.fetch
    globalThis.location = saved.location
    globalThis.localStorage = saved.localStorage
    globalThis.URL.createObjectURL = saved.cou
    if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator)
  }
})

// ---------------- D) wiring ----------------
console.log('D) wiring')
await t('wiring: host hooks, schema default 0, client caption-only, d.ts', () => {
  const host = readFileSync(join(here, '..', 'src', 'asr-host.ts'), 'utf8')
  assert.match(host, /const preview = final \? undefined : remotePreview\.tick\(sessionId, epoch, seg\.allSamples, activeRemoteAsr\(\)\)/)
  assert.match(host, /if \(!final && preview !== undefined\) return \{ text: activeRemoteAsr\(\)\?\.hidePartials \? '' : text, endpoint, isSpeech, preview \}/)
  assert.match(host, /if \(!final\) return \{ text: activeRemoteAsr\(\)\?\.hidePartials \? '' : text, endpoint, isSpeech \}/) // original path kept
  assert.match(host, /remotePreview\.close\(sessionId, epoch\)[^\n]*\n\s*sessSegs\.delete\(epoch\)/)
  assert.match(host, /remoteGate\.abort\(sessionId\)[^\n]*\n\s*remotePreview\.reset\(sessionId\)/)
  assert.match(host, /remotePreview\.dispose\(\)/)
  assert.match(host, /if \(out\.preview !== undefined\) body\.preview = out\.preview/)
  assert.equal((host.match(/preview/g) || []).length < 20, true) // hooks stay small
  const idx = readFileSync(join(here, '..', 'src', 'index.ts'), 'utf8')
  assert.match(idx, /partialIntervalMs: z\.number\(\)\.min\(0\)\.max\(10000\)\.default\(0\)/)
  const asrSrc = readFileSync(join(here, '..', 'src', 'asr.ts'), 'utf8')
  const previewLines = asrSrc.split('\n').filter((l) => /out\.preview/.test(l))
  assert.equal(previewLines.length, 1, 'out.preview is read on exactly one line (the onPreview emit)')
  assert.match(asrSrc, /if \(typeof out\.preview === 'string' && out\.preview\) emit\(previewListeners, out\.preview\)/)
  const cli = readFileSync(join(here, '..', 'src', 'client.tsx'), 'utf8')
  const m = cli.match(/engine\.onPreview\?\.\(\(text\) => \{([\s\S]*?)\n      \}\)/)
  assert.ok(m, 'onPreview handler present')
  assert.doesNotMatch(m[1], /setDraft|AutoSend|submit|lastPartialRef|actionsRef|composeDraft/, 'preview handler must never touch draft/auto-send')
  assert.match(m[1], /bus\.setUi\(\{ preview: text \}\)/)
  assert.match(cli, /if \(ui\.preview && 'partial' in patch && !\('preview' in patch\)\) ui\.preview = ''/)
  const bld = readFileSync(join(here, '..', 'build.mjs'), 'utf8')
  const mayaTail = bld.slice(bld.indexOf('// --- Maya patch types'))
  assert.match(mayaTail, /failureNotice: string\n  partialIntervalMs: number\n\}/)
})

server.close()
rmSync(dir, { recursive: true, force: true })
console.log(`\nremote-asr-preview：${passed} 项通过`)

/**
 * Maya patch P1-6: streaming Maya TTS (src/tts-maya-stream.ts) + queue stream frames + client playback.
 * Run: node test/tts-maya-stream.test.mjs (offline; a local WebSocket stub plays the Maya server).
 *
 * Covers: URL derivation; frames streamed in order before the sentence ends; one socket reused across
 * sentences; HTTP fallback on server error / no first audio / unreachable / no WebSocket, with cooldown;
 * close mid-stream ends the sentence (no repeat) and the next sentence reconnects; barge-in mid-stream
 * (queue.cancel and stale epoch) drops the rest and cancels the context; queue frame protocol; client
 * plays WAV and raw PCM chunks on arrival, gapless order, drops chunks after a skip; wiring + rule 1.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MayaStreamTtsEngine, mayaStreamUrl } from '../src/tts-maya-stream.ts'
import { TtsQueue } from '../src/tts-queue.ts'
import { concatPcm16Wavs, pcm16ToWav, rawPcmRate, readPcm16Wav } from '../src/pcm-wav.ts'
import { startWsStub } from './helpers/ws-stub.mjs'

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log('  ✓ ' + name)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (pred, what, timeoutMs = 3000) => {
  const t0 = Date.now()
  while (!pred()) {
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout waiting for ${what}`)
    await sleep(5)
  }
}

/** 80 ms PCM frame (1920 samples) filled with one sample value, so order is checkable. */
const pcmFrame = (value, samples = 1920) => {
  const b = Buffer.alloc(samples * 2)
  for (let i = 0; i < samples; i++) b.writeInt16LE(value, i * 2)
  return b
}

function fakeHttp() {
  const calls = []
  return {
    calls,
    mime: 'audio/wav',
    interrupted: 0,
    closed: false,
    updateVoice() {},
    async synthesize(text) {
      calls.push(text)
      return Buffer.from(pcm16ToWav(pcmFrame(7)))
    },
    async synthesizeWithMime(text) {
      calls.push(text)
      return { buf: Buffer.from(pcm16ToWav(pcmFrame(7))), mime: 'audio/wav' }
    },
    interrupt() {
      this.interrupted++
    },
    status() {
      return { engine: 'openai', ready: true, loading: false }
    },
    async close() {
      this.closed = true
    },
  }
}

/** Stub that streams `n` frames per speak, `gapMs` apart, then `end` (values 1..n). */
function streamingHandler({ n = 5, gapMs = 10, firstDelayMs = 0 } = {}) {
  return (conn, msg) => {
    if (msg.type !== 'speak') return
    void (async () => {
      await sleep(firstDelayMs)
      for (let i = 1; i <= n; i++) {
        if (conn.closed || conn.cancelled?.has(msg.context_id)) return
        conn.audio(msg.context_id, pcmFrame(i))
        await sleep(gapMs)
      }
      conn.json({ type: 'end', context_id: msg.context_id, reason: 'aeos' })
    })()
  }
}
const withCancel = (handler) => (conn, msg) => {
  conn.cancelled ??= new Set()
  if (msg.type === 'cancel') {
    conn.cancelled.add(msg.context_id)
    conn.json({ type: 'end', context_id: msg.context_id, reason: 'cancelled' })
    return
  }
  handler(conn, msg)
}

const pcmOf = (wavBuf) => {
  const p = readPcm16Wav(new Uint8Array(wavBuf))
  assert.ok(p, 'chunk must be a PCM16 WAV')
  assert.equal(p.sampleRate, 24000)
  assert.equal(p.channels, 1)
  return Buffer.from(p.data)
}
const valuesOf = (pcm) => {
  const out = []
  for (let i = 0; i < pcm.length; i += 3840) out.push(pcm.readInt16LE(i))
  return out
}

console.log('P1-6 Maya streaming TTS')

await t('mayaStreamUrl: http→ws, https→wss, appends /tts/stream, strips /audio/speech, refuses credentials', () => {
  assert.equal(mayaStreamUrl('http://192.168.0.10:8202/v1'), 'ws://192.168.0.10:8202/v1/tts/stream')
  assert.equal(mayaStreamUrl('https://maya.example/v1/'), 'wss://maya.example/v1/tts/stream')
  assert.equal(mayaStreamUrl('http://h:1/v1/audio/speech'), 'ws://h:1/v1/tts/stream')
  assert.equal(mayaStreamUrl('ws://h:1/v1/tts/stream'), 'ws://h:1/v1/tts/stream')
  assert.throws(() => mayaStreamUrl('http://u:p@h/v1'))
  assert.throws(() => mayaStreamUrl('ftp://h/v1'))
})

await t('pcm-wav: WAV header 24 kHz mono s16le, merge keeps order, raw PCM MIME rate', () => {
  const w = pcm16ToWav(new Uint8Array(pcmFrame(3)))
  assert.equal(w.length, 44 + 3840)
  const merged = concatPcm16Wavs([w, pcm16ToWav(new Uint8Array(pcmFrame(4)))])
  assert.deepEqual(valuesOf(pcmOf(merged)), [3, 4])
  assert.equal(concatPcm16Wavs([w, new Uint8Array([0xff, 0xfb, 0, 0])]), null, 'mp3 piece → no merged copy')
  assert.equal(rawPcmRate('audio/pcm'), 24000)
  assert.equal(rawPcmRate('audio/pcm;rate=16000'), 16000)
  assert.equal(rawPcmRate('audio/L16;rate=24000'), null, 'L16 is big-endian: not treated as s16le')
  assert.equal(rawPcmRate('audio/wav'), null)
  assert.equal(pcm16ToWav(new Uint8Array(3)).length, 46, 'odd byte dropped')
})

await t('streams frames in order; the first chunk arrives before the sentence ends', async () => {
  const s = await startWsStub(withCancel(streamingHandler({ n: 6, gapMs: 15 })))
  const http = fakeHttp()
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'Nivedita', http, leadMs: 0, segmentMs: 160 })
  try {
    const chunks = []
    let firstAt = 0
    const t0 = Date.now()
    const r = await e.synthesizeStreaming('Namaste <laugh> duniya.', (c) => {
      if (!firstAt) firstAt = Date.now()
      assert.equal(c.mime, 'audio/wav')
      chunks.push(pcmOf(c.buf))
      return true
    })
    const doneAt = Date.now()
    assert.equal(r, null, 'streamed → null')
    assert.equal(http.calls.length, 0, 'no HTTP call')
    assert.deepEqual(valuesOf(Buffer.concat(chunks)), [1, 2, 3, 4, 5, 6], 'all frames, in order, none lost')
    assert.ok(chunks.length >= 2 && chunks.length < 6, `frames grouped into segments (got ${chunks.length})`)
    assert.ok(firstAt - t0 < doneAt - t0 - 40, 'first audio well before the end of the sentence')
    const speak = s.received.find((m) => m.type === 'speak')
    assert.equal(speak.voice, 'Nivedita')
    assert.equal(speak.binary, true)
    assert.equal(speak.text, 'Namaste duniya.', 'emotion tags stripped')
  } finally {
    await e.close()
    await s.close()
  }
})

await t('one socket reused across sentences (prewarm opens it once)', async () => {
  const s = await startWsStub(withCancel(streamingHandler({ n: 2, gapMs: 1 })))
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'Nivedita', http: fakeHttp(), prewarm: true })
  try {
    await waitFor(() => s.connections.length === 1, 'prewarm connection')
    for (let i = 0; i < 3; i++) assert.equal(await e.synthesizeStreaming(`s${i}`, () => true), null)
    assert.equal(s.handshakes.length, 1, 'one handshake for three sentences')
    assert.equal(e.socketsOpened, 1)
    const cids = s.received.filter((m) => m.type === 'speak').map((m) => m.context_id)
    assert.equal(new Set(cids).size, 3, 'a fresh context_id per sentence')
  } finally {
    await e.close()
    await s.close()
  }
})

await t('server error before audio → HTTP fallback, then cooldown skips the socket', async () => {
  const s = await startWsStub((conn, msg) => {
    if (msg.type === 'speak') conn.json({ type: 'error', context_id: msg.context_id, code: 'overloaded', error: 'queue full' })
  })
  const http = fakeHttp()
  let now = 1000
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'v', http, cooldownMs: 30000, now: () => now })
  const warn = console.warn
  console.warn = () => {}
  try {
    const r = await e.synthesizeStreaming('one', () => assert.fail('no chunk expected'))
    assert.ok(r && r.buf.length > 0, 'whole-sentence result from HTTP')
    assert.deepEqual(http.calls, ['one'])
    assert.equal(e.lastStreamError.code, 'maya_overloaded')
    await e.synthesizeStreaming('two', () => true)
    assert.equal(s.received.filter((m) => m.type === 'speak').length, 1, 'cooldown: no second speak')
    assert.deepEqual(http.calls, ['one', 'two'])
    now += 30001
    await e.synthesizeStreaming('three', () => true)
    assert.equal(s.received.filter((m) => m.type === 'speak').length, 2, 'socket retried after cooldown')
  } finally {
    console.warn = warn
    await e.close()
    await s.close()
  }
})

await t('slow server (no first audio in time) → cancel sent, HTTP fallback', async () => {
  const s = await startWsStub(withCancel(streamingHandler({ n: 2, firstDelayMs: 400 })))
  const http = fakeHttp()
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'v', http, firstAudioTimeoutMs: 120 })
  const warn = console.warn
  console.warn = () => {}
  try {
    const got = []
    const r = await e.synthesizeStreaming('slow', (c) => got.push(c))
    assert.ok(r, 'fell back to HTTP')
    assert.deepEqual(http.calls, ['slow'])
    assert.equal(e.lastStreamError.code, 'maya_ws_timeout')
    await waitFor(() => s.received.some((m) => m.type === 'cancel'), 'cancel message')
    await sleep(450)
    assert.equal(got.length, 0, 'late audio of the timed-out context is never delivered')
  } finally {
    console.warn = warn
    await e.close()
    await s.close()
  }
})

await t('unreachable server / no WebSocket runtime → HTTP', async () => {
  const s = await startWsStub(() => {})
  const url = s.url
  await s.close()
  const warn = console.warn
  console.warn = () => {}
  try {
    const http = fakeHttp()
    const e = new MayaStreamTtsEngine({ wsUrl: url, voice: 'v', http })
    assert.ok(await e.synthesizeStreaming('x', () => true))
    assert.deepEqual(http.calls, ['x'])
    await e.close()
    const http2 = fakeHttp()
    const e2 = new MayaStreamTtsEngine({ wsUrl: url, voice: 'v', http: http2, createSocket: null })
    assert.ok(await e2.synthesizeStreaming('y', () => true))
    assert.deepEqual(http2.calls, ['y'])
    await e2.close()
  } finally {
    console.warn = warn
  }
})

await t('socket closes mid-stream → sentence ends with what arrived (no repeat via HTTP); next sentence reconnects', async () => {
  let speaks = 0
  const s = await startWsStub((conn, msg) => {
    if (msg.type !== 'speak') return
    speaks++
    if (speaks === 1) {
      conn.audio(msg.context_id, pcmFrame(1))
      conn.audio(msg.context_id, pcmFrame(2))
      setTimeout(() => conn.destroy(), 20)
    } else {
      conn.audio(msg.context_id, pcmFrame(9))
      conn.json({ type: 'end', context_id: msg.context_id, reason: 'aeos' })
    }
  })
  const http = fakeHttp()
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'v', http, leadMs: 10000 })
  const warn = console.warn
  console.warn = () => {}
  try {
    const got = []
    assert.equal(await e.synthesizeStreaming('a', (c) => got.push(pcmOf(c.buf)) > 0), null)
    assert.deepEqual(valuesOf(Buffer.concat(got)), [1, 2])
    assert.equal(http.calls.length, 0, 'no HTTP re-synthesis of a half-played sentence')
    assert.equal(e.lastStreamError.code, 'maya_ws_closed')
    const got2 = []
    assert.equal(await e.synthesizeStreaming('b', (c) => got2.push(pcmOf(c.buf)) > 0), null)
    assert.deepEqual(valuesOf(Buffer.concat(got2)), [9])
    assert.equal(s.handshakes.length, 2, 'reconnected once')
  } finally {
    console.warn = warn
    await e.close()
    await s.close()
  }
})

await t('stale chunk (onChunk false) → context cancelled, AbortError, nothing more delivered', async () => {
  const s = await startWsStub(withCancel(streamingHandler({ n: 8, gapMs: 15 })))
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'v', http: fakeHttp(), leadMs: 10000 })
  try {
    let calls = 0
    await assert.rejects(
      e.synthesizeStreaming('x', () => ++calls < 2),
      (err) => err.name === 'AbortError',
    )
    await waitFor(() => s.received.some((m) => m.type === 'cancel'), 'cancel')
    await sleep(80)
    assert.equal(calls, 2, 'no chunk offered after the refusal')
  } finally {
    await e.close()
    await s.close()
  }
})

console.log('P1-6 queue: stream frame protocol, ordering, barge-in')

await t('queue: chunks broadcast as stream frames (chunkId 0..n-1), then final chunkId=n; sentences ordered', async () => {
  const s = await startWsStub(withCancel(streamingHandler({ n: 4, gapMs: 5 })))
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'v', http: fakeHttp(), leadMs: 10000, segmentMs: 1 })
  const q = new TtsQueue({ engine: e })
  const frames = []
  q.subscribe((f) => frames.push(f))
  try {
    q.enqueue('s1', 'Pehla vaakya.')
    q.enqueue('s1', 'Doosra vaakya.')
    await waitFor(() => frames.filter((f) => f.final).length === 2, 'two finals')
    const ids = [...new Set(frames.map((f) => f.sentenceId))]
    assert.equal(ids.length, 2)
    assert.ok(ids[0] < ids[1], 'sentence ids increase')
    for (const id of ids) {
      const fs = frames.filter((f) => f.sentenceId === id)
      const data = fs.filter((f) => !f.final)
      assert.ok(data.length >= 1)
      data.forEach((f, i) => {
        assert.equal(f.chunkId, i)
        assert.equal(f.stream, true)
        assert.equal(f.mime, 'audio/wav')
        assert.ok(f.text, 'caption text on every streamed chunk')
      })
      const fin = fs.at(-1)
      assert.equal(fin.final, true)
      assert.equal(fin.chunkId, data.length)
      assert.equal(fin.stream, true)
      assert.deepEqual(valuesOf(Buffer.concat(data.map((f) => pcmOf(Buffer.from(f.audio, 'base64'))))), [1, 2, 3, 4])
    }
    // whole first sentence strictly before any of the second
    const lastOfFirst = frames.findLastIndex((f) => f.sentenceId === ids[0])
    const firstOfSecond = frames.findIndex((f) => f.sentenceId === ids[1])
    assert.ok(lastOfFirst < firstOfSecond)
  } finally {
    await q.close()
    await s.close()
  }
})

await t('queue barge-in mid-stream: cancel → no further frames, no final, server context cancelled; next sentence plays', async () => {
  const s = await startWsStub(withCancel(streamingHandler({ n: 30, gapMs: 15 })))
  const e = new MayaStreamTtsEngine({ wsUrl: s.url, voice: 'v', http: fakeHttp(), leadMs: 10000, segmentMs: 1 })
  const q = new TtsQueue({ engine: e })
  const frames = []
  q.subscribe((f) => frames.push(f))
  const warn = console.warn
  console.warn = () => {}
  try {
    q.enqueue('s1', 'Lamba vaakya jo beech mein kaata jaayega.')
    q.enqueue('s1', 'Backlog vaakya.')
    await waitFor(() => frames.length >= 2, 'two chunks')
    const cut = frames[0].sentenceId
    q.cancel('s1')
    const n = frames.length
    await waitFor(() => s.received.some((m) => m.type === 'cancel'), 'cancel sent')
    await sleep(120)
    assert.equal(frames.length, n, 'no frame after barge-in')
    assert.ok(!frames.some((f) => f.final), 'no final for the cut sentence; backlog dropped')
    q.enqueue('s1', 'Naya jawab.')
    await waitFor(() => frames.some((f) => f.final), 'new sentence final', 4000)
    const after = frames.slice(n)
    assert.ok(after.every((f) => f.sentenceId > cut), 'new sentence id above the client reject line')
  } finally {
    console.warn = warn
    await q.close()
    await s.close()
  }
})

await t('queue: engines without synthesizeStreaming keep the original 2-frame protocol (no stream flag)', async () => {
  const q = new TtsQueue({ engine: { mime: 'audio/wav', updateVoice() {}, synthesize: async () => Buffer.from(pcm16ToWav(pcmFrame(1))), close: async () => {} } })
  const frames = []
  q.subscribe((f) => frames.push(f))
  q.enqueue('s1', 'x')
  await waitFor(() => frames.length === 2, 'two frames')
  assert.deepEqual(frames.map((f) => [f.chunkId, f.final, 'stream' in f]), [[0, false, false], [1, true, false]])
  await q.close()
})

console.log('P1-6 client: plays streamed chunks on arrival (WAV + raw PCM)')

const { voiceClient } = await import('./helpers/voice-client.mjs')
const { tick } = await import('./helpers/voice-host.mjs')
const { asrStub } = await import('./helpers/mic-renderer.mjs')

function fakeAudioContext() {
  const srcs = []
  const decoded = []
  class FakeAudioContext {
    currentTime = 0
    destination = {}
    outputLatency = 0
    createGain() { return { gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {} } }
    createAnalyser() { return { fftSize: 256, connect() {}, getFloatTimeDomainData() {} } }
    createBufferSource() {
      const s = { buffer: null, onended: null, startAt: null, connect() {}, start(at) { this.startAt = at }, stop() { this.stopped = true } }
      srcs.push(s)
      return s
    }
    async decodeAudioData(ab) {
      const bytes = new Uint8Array(ab)
      decoded.push(bytes)
      const p = readPcm16Wav(bytes)
      const duration = p ? p.data.length / 2 / p.sampleRate : 0.5
      return { duration, sampleRate: 24000, getChannelData: () => new Float32Array(16), tag: p ? new DataView(p.data.buffer, p.data.byteOffset).getInt16(0, true) : -1 }
    }
    resume() { return Promise.resolve() }
  }
  return { FakeAudioContext, srcs, decoded }
}

async function clientSetup() {
  const { FakeAudioContext, srcs, decoded } = fakeAudioContext()
  const c = await voiceClient({ 'asr.ts': asrStub })
  globalThis.window.AudioContext = FakeAudioContext
  await c.bus.enter('s1')
  await tick()
  return { c, srcs, decoded }
}
const b64 = (u8) => Buffer.from(u8).toString('base64')

await t('client: WAV stream chunks play before the final frame, gapless and in order; final adds no replay of audio', async () => {
  const { c, srcs } = await clientSetup()
  try {
    for (let i = 0; i < 3; i++) {
      c.emit('audio', { sessionId: 's1', sentenceId: 5, chunkId: i, final: false, stream: true, text: 'Vaakya.', audio: b64(pcm16ToWav(new Uint8Array(pcmFrame(i + 1)))), mime: 'audio/wav' })
      await tick()
      assert.equal(srcs.length, i + 1, `chunk ${i} started on arrival`)
    }
    assert.deepEqual(srcs.map((s) => s.buffer.tag), [1, 2, 3], 'played in arrival order')
    for (let i = 1; i < srcs.length; i++) {
      assert.ok(Math.abs(srcs[i].startAt - (srcs[i - 1].startAt + srcs[i - 1].buffer.duration)) < 1e-9, 'each chunk starts where the previous ends')
    }
    assert.equal(c.bus.ui.playingCaption, 'Vaakya.')
    c.emit('audio', { sessionId: 's1', sentenceId: 5, chunkId: 3, final: true, stream: true, text: 'Vaakya.', audio: '', mime: 'audio/wav' })
    await tick()
    assert.equal(srcs.length, 3, 'final frame does not play the sentence again')
    assert.equal(c.bus.replayLast(), true, 'merged sentence is in the replay cache')
    await tick()
    assert.equal(srcs.length, 4)
    assert.equal(srcs[3].buffer.duration, (3 * 1920) / 24000, 'replay = the whole merged sentence')
  } finally { c.close() }
})

await t('client: raw audio/pcm chunks are wrapped as 24 kHz mono WAV before decoding', async () => {
  const { c, srcs, decoded } = await clientSetup()
  try {
    c.emit('audio', { sessionId: 's1', sentenceId: 6, chunkId: 0, final: false, stream: true, text: 'P', audio: b64(pcmFrame(4)), mime: 'audio/pcm;rate=24000' })
    await tick()
    assert.equal(srcs.length, 1)
    const w = readPcm16Wav(decoded.at(-1))
    assert.ok(w, 'decoder got a WAV')
    assert.equal(w.sampleRate, 24000)
    assert.equal(w.channels, 1)
    assert.equal(srcs[0].buffer.tag, 4)
  } finally { c.close() }
})

await t('client: after skip (barge-in) the rest of the streamed sentence is dropped', async () => {
  const { c, srcs } = await clientSetup()
  try {
    c.emit('audio', { sessionId: 's1', sentenceId: 7, chunkId: 0, final: false, stream: true, text: 'K', audio: b64(pcm16ToWav(new Uint8Array(pcmFrame(1)))), mime: 'audio/wav' })
    await tick()
    assert.equal(srcs.length, 1)
    c.bus.skipAudio()
    await tick()
    assert.ok(srcs[0].stopped, 'playing chunk stopped')
    c.emit('audio', { sessionId: 's1', sentenceId: 7, chunkId: 1, final: false, stream: true, text: 'K', audio: b64(pcm16ToWav(new Uint8Array(pcmFrame(2)))), mime: 'audio/wav' })
    c.emit('audio', { sessionId: 's1', sentenceId: 7, chunkId: 2, final: true, stream: true, text: 'K', audio: '', mime: 'audio/wav' })
    await tick()
    assert.equal(srcs.length, 1, 'no stale chunk plays after barge-in')
  } finally { c.close() }
})

console.log('P1-6 wiring')

await t('wiring: opt-in only (stream default false), wraps the openai engine, d.ts + rule 1', () => {
  const idx = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(idx, /stream: z\.boolean\(\)\.default\(false\)/)
  assert.match(idx, /mayaTts: MayaTtsSchema/)
  assert.match(idx, /if \(!m\?\.stream\) return http/, 'stream off → the plain openai engine (no socket, no new calls)')
  assert.match(idx, /return withMayaStream\(http, resolved\)/)
  // D3 adds the same call inside its emotion wrapper (still the openai branch only).
  assert.equal((idx.match(/withMayaStream\(/g) ?? []).length, 2, 'only the openai engine branch is wrapped')
  assert.match(idx, /if \(emoOn\(\)\) return new MayaEmotionEngine\(withMayaStream\(http, resolved\), emo, emoOn\)\n\s*return withMayaStream\(http, resolved\)/)
  const build = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8')
  assert.ok(build.indexOf('export interface MayaTtsConfig') > build.indexOf('export declare function apply('), 'Maya type appended after apply()')
  const q = readFileSync(new URL('../src/tts-queue.ts', import.meta.url), 'utf8')
  assert.match(q, /const streaming = this\.engine\.synthesizeStreaming/)
  const client = readFileSync(new URL('../src/client.tsx', import.meta.url), 'utf8')
  assert.match(client, /if \(curStreamed \|\| frame\.stream === true\)/, 'client streaming branch only for stream frames')
  const eng = readFileSync(new URL('../src/tts-maya-stream.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(eng, /console\.\w+\([^)]*apiKey/, 'key never logged')
})

console.log(`\ntts-maya-stream: ${passed} passed`)

#!/usr/bin/env node
/**
 * Maya patch B5: soak test — a simulated voice session, in-process, against local stub servers.
 *
 *   node --expose-gc scripts/soak.mjs --minutes 120     # full run (≥ 200 turns)
 *   node --expose-gc scripts/soak.mjs --minutes 0.75    # CI short run (< 60 s; test/soak-short.test.mjs)
 *   options: --turns N (override the turn count), --seed N, --json (summary only), --quiet
 *
 * What runs for real: the plugin host `apply()` (index.ts) with its TtsQueue, the OpenAI-compatible TTS engine
 * (HTTP stub) wrapped in the Maya WebSocket stream engine (ws stub), the local-fallback chain, progress /
 * attention / status / turn-summary speech, the talker (LLM stub), the B4 circuit breaker with probes, the
 * latency recorder and the HTTP routes (/toggle, /cancel, /status-query, /diagnostics, /latency, /stream).
 * Remote ASR uses the real RemoteAsrGate + timedRemoteRun + remoteTranscribe against the STT stub, wired with
 * the same option hooks asr-host passes (remoteAsr, remoteAsrDown, onRemoteAsrOutcome, onRemoteAsrFailure,
 * onRemoteAsrTiming, onFinalText). Only the zipformer/VAD part of asr-host is replaced (it needs ~390 MB of
 * native models); the glue that replaces it mirrors the asr-host remote final branch.
 *
 * Stimuli: random barge-ins (/cancel mid-speech), WebSocket drops mid-sentence, STT and TTS outages (HTTP 503,
 * refused connections) long enough to trip the breaker, status questions, on-screen approval events, tool calls.
 *
 * Pass: no crash / uncaught exception / unhandled rejection; heap growth (after forced GC, warm-up → end)
 * < 50 MB; no stuck turn (every turn's queue drains: `tts-idle` after turn end); after dispose no pending
 * plugin timers (setTimeout/setInterval instrumented) and no open sockets/servers
 * (process.getActiveResourcesInfo()).
 */
import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { EventEmitter } from 'node:events'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { startWsStub } from '../test/helpers/ws-stub.mjs'

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2)
const arg = (name, dflt) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : dflt
}
const MINUTES = Number(arg('minutes', '2'))
const DURATION_MS = Math.max(10_000, MINUTES * 60_000)
const TURNS = Number(arg('turns', String(Math.max(40, Math.ceil(MINUTES * 2.2)))))
let seed = Number(arg('seed', '12345')) >>> 0
const QUIET = argv.includes('--quiet') || argv.includes('--json')
const log = (...a) => {
  if (!QUIET) console.log('[soak]', ...a)
}
const rand = () => {
  // mulberry32: reproducible runs
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (xs) => xs[Math.floor(rand() * xs.length)]
const sleep = (ms) => new Promise((r) => realSetTimeout(r, ms))

// ---------------------------------------------------------------- instrumentation (before the plugin loads)
const realSetTimeout = globalThis.setTimeout
const realClearTimeout = globalThis.clearTimeout
const realSetInterval = globalThis.setInterval
const realClearInterval = globalThis.clearInterval
/** Timers created by code other than this harness (the plugin + its deps): handle → origin. */
const liveTimers = new Map()
let timersCreated = 0
const origin = () => {
  const stack = new Error().stack?.split('\n').slice(3, 6).map((l) => l.trim()).join(' | ') ?? ''
  return stack
}
const fromHarness = (o) => o.includes('/scripts/soak.mjs') || o.includes('/test/helpers/ws-stub.mjs')
globalThis.setTimeout = function (fn, ms, ...rest) {
  const o = origin()
  let h
  const wrapped = typeof fn === 'function' ? (...a) => { liveTimers.delete(h); return fn(...a) } : fn
  h = realSetTimeout(wrapped, ms, ...rest)
  if (!fromHarness(o)) {
    timersCreated++
    liveTimers.set(h, { kind: 'timeout', ms, o })
  }
  return h
}
globalThis.clearTimeout = function (h) {
  liveTimers.delete(h)
  return realClearTimeout(h)
}
globalThis.setInterval = function (fn, ms, ...rest) {
  const o = origin()
  const h = realSetInterval(fn, ms, ...rest)
  if (!fromHarness(o)) {
    timersCreated++
    liveTimers.set(h, { kind: 'interval', ms, o })
  }
  return h
}
globalThis.clearInterval = function (h) {
  liveTimers.delete(h)
  return realClearInterval(h)
}

/** Handles that exist before the run (stdio pipes/TTYs) are not leaks. */
const baselineResources = process.getActiveResourcesInfo()
const failures = []
let unhandled = 0
process.on('unhandledRejection', (e) => {
  unhandled++
  failures.push(`unhandledRejection: ${String(e?.stack ?? e).slice(0, 300)}`)
})
process.on('uncaughtException', (e) => {
  failures.push(`uncaughtException: ${String(e?.stack ?? e).slice(0, 300)}`)
})
// keep plugin logs quiet (they are expected during outages); count them
let warnCount = 0
const realWarn = console.warn
console.warn = (...a) => {
  warnCount++
  if (argv.includes('--verbose')) realWarn(...a)
}
const realLog = console.log
console.log = (...a) => {
  if (typeof a[0] === 'string' && a[0].startsWith('[soak]')) realLog(...a)
  else if (argv.includes('--verbose')) realLog(...a)
}

// ---------------------------------------------------------------- stub servers
const PCM_FRAME = Buffer.alloc(1920 * 2, 1) // 80 ms @ 24 kHz
function wav(ms = 200) {
  const n = Math.round((24000 * ms) / 1000)
  const data = Buffer.alloc(n * 2)
  const b = Buffer.alloc(44)
  b.write('RIFF', 0); b.writeUInt32LE(36 + data.length, 4); b.write('WAVE', 8)
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(data.length, 40)
  return Buffer.concat([b, data])
}

const outage = { stt: false, tts: false, ws: false, llm: false }
const counts = { stt: 0, sttFail: 0, tts: 0, ttsFail: 0, wsSpeak: 0, wsDrops: 0, llm: 0, probes: 0 }
const UTTERANCES = [
  'kya hua bhai, report bana do',
  'yesterday ke leads ka summary batao',
  'what is the status of the campaign',
  'ClickGo pe postback check karo',
  'please summarise the last email',
  'aaj kitne calls aaye',
]

function listen(server) {
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port)))
}
function drain(req) {
  return new Promise((r) => {
    req.on('data', () => {})
    req.on('end', r)
    req.on('error', r)
  })
}

const sttServer = createServer(async (req, res) => {
  await drain(req)
  if (req.url.endsWith('/audio/transcriptions')) {
    counts.stt++
    if (outage.stt) {
      counts.sttFail++
      if (rand() < 0.5) return req.socket.destroy()
      res.writeHead(503)
      return res.end('down')
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ text: pick(UTTERANCES) }))
  }
  res.writeHead(404)
  res.end()
})
const ttsServer = createServer(async (req, res) => {
  await drain(req)
  if (req.url.endsWith('/voices')) {
    counts.probes++
    res.writeHead(outage.tts ? 503 : 200, { 'content-type': 'application/json' })
    return res.end('[]')
  }
  if (req.url.endsWith('/audio/speech')) {
    counts.tts++
    if (outage.tts) {
      counts.ttsFail++
      res.writeHead(503)
      return res.end('down')
    }
    res.writeHead(200, { 'content-type': 'audio/wav' })
    return res.end(wav(120))
  }
  res.writeHead(404)
  res.end()
})
const llmServer = createServer(async (req, res) => {
  await drain(req)
  counts.llm++
  if (req.url.endsWith('/models')) {
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end('{"data":[]}')
  }
  if (outage.llm) {
    res.writeHead(503)
    return res.end()
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ choices: [{ message: { content: 'Ho gaya, sab theek hai.' } }] }))
})

// ---------------------------------------------------------------- main
const started = Date.now()
const tmp = mkdtempSync(join(tmpdir(), 'dshvm-soak-'))
const sttPort = await listen(sttServer)
const ttsPort = await listen(ttsServer)
const llmPort = await listen(llmServer)
const ws = await startWsStub((conn, msg) => {
  if (msg.type === 'cancel') {
    conn.cancelled ??= new Set()
    conn.cancelled.add(msg.context_id)
    conn.json({ type: 'end', context_id: msg.context_id, reason: 'cancelled' })
    return
  }
  if (msg.type !== 'speak') return
  counts.wsSpeak++
  if (outage.ws || outage.tts) {
    conn.json({ type: 'error', context_id: msg.context_id, code: 'overloaded', error: 'busy' })
    return
  }
  const frames = 2 + Math.floor(rand() * 4)
  const drop = rand() < 0.04
  void (async () => {
    for (let i = 0; i < frames; i++) {
      if (conn.closed || conn.cancelled?.has(msg.context_id)) return
      if (drop && i === 1) {
        counts.wsDrops++
        conn.destroy() // socket drop mid-sentence: engine must end the sentence and reconnect later
        return
      }
      conn.audio(msg.context_id, PCM_FRAME)
      await sleep(5)
    }
    conn.json({ type: 'end', context_id: msg.context_id, reason: 'aeos' })
  })()
})

// --- build the host bundle with the model/storage/native boundaries replaced ---
const srcDir = fileURLToPath(new URL('../src/', import.meta.url))
const stubs = {
  'msedge-tts': `export const OUTPUT_FORMAT = {}; export class MsEdgeTTS { async setMetadata() {} async close() {} async getVoices() { return [] } toStream() { return { audioStream: (async function*(){ yield Buffer.from([255,251,144,0]) })() } } }`,
  'asr-host.ts': `
    export function createAsrRuntime(options) {
      globalThis.__soakAsrOptions = options
      return {
        modelStatus: () => ({ asr: { ready: false, files: [] }, vad: { ready: false }, sense: { enabled: false, ready: false } }),
        warmup() {}, warmupSense() { return Promise.resolve() }, reset() {}, dispose() { globalThis.__soakAsrDisposed = true }, markStale() {},
      }
    }
    export function handleAsrRequest() {}`,
  'tts-local.ts': `
    function fakeLocal() {
      return { mime: 'audio/wav', updateVoice() {}, async synthesize() { globalThis.__soakLocalSynth = (globalThis.__soakLocalSynth ?? 0) + 1; await new Promise((r) => setTimeout(r, 2)); return globalThis.__soakWav() },
        async synthesizeWithMime() { return { buf: await this.synthesize(), mime: 'audio/wav' } }, interrupt() {}, status() { return { engine: 'kokoro', ready: true, loading: false } }, async close() {} }
    }
    export function createSherpaVitsEngine() { return fakeLocal() }
    export function createSherpaKokoroEngine() { globalThis.__soakLocalEngines = (globalThis.__soakLocalEngines ?? 0) + 1; return fakeLocal() }
    export const TTS_MODEL_REPO = 'vits'; export function kokoroModelDir(m) { return 'kokoro-' + m }`,
  'settings-store.ts': `export function readOverrides(){return {values:{}, exists:true}} export function readLegacyVoiceSettings(){return {}} export function pickKnownKeys(o){return o??{}} export function settingsFilePath(){return ''} export function unknownKeys(){return []} export function writeOverrides(){}`,
}
globalThis.__soakWav = () => wav(80)
const outfile = join(tmp, 'host.mjs')
await build({
  stdin: {
    contents: "export { apply, Config } from './index.ts'; export { RemoteAsrGate } from './remote-asr.ts'; export { timedRemoteRun } from './latency-host.ts'",
    resolveDir: srcDir,
    loader: 'ts',
  },
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
  external: ['sherpa-onnx', 'sherpa-onnx-node'],
  plugins: [
    {
      name: 'boundaries',
      setup(b) {
        b.onResolve({ filter: /.*/ }, (args) => {
          const name = args.path.split('/').pop()
          if (stubs[name]) return { path: name, namespace: 'stub' }
        })
        b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: stubs[args.path], loader: 'js' }))
      },
    },
  ],
})
const { apply, Config, RemoteAsrGate, timedRemoteRun } = await import(pathToFileURL(outfile).href)

const config = Config({
  enabled: true,
  cacheDir: tmp,
  ttsEngine: 'openai',
  allowLan: false,
  openaiTts: { baseUrl: `http://127.0.0.1:${ttsPort}/v1`, model: 'maya', voice: 'Nivedita', responseFormat: 'wav', timeoutMs: 2000, fallback: 'kokoro' },
  mayaTts: { stream: true, wsUrl: ws.url, firstAudioTimeoutMs: 1500, idleTimeoutMs: 1500 },
  remoteAsr: { baseUrl: `http://127.0.0.1:${sttPort}/v1`, timeoutMs: 2000, onFailure: 'drop' },
  progressSpeech: { enabled: 'auto', minGapMs: 0, stillWorkingMs: 400 },
  statusSpeech: { enabled: 'auto', useTalker: true },
  turnSummary: { enabled: 'auto', minDurationMs: 300, minTools: 1, holdMs: 300, useTalker: true },
  talker: { baseUrl: `http://127.0.0.1:${llmPort}/v1`, model: 'qwen', timeoutMs: 800 },
  serviceHealth: { enabled: 'auto', failuresToTrip: 3, downForMs: 2000, probe: true, recoveryNotice: true },
})

const routes = new Map()
const hooks = new Map()
const disposers = []
apply(
  {
    effect(fn) {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
      return d
    },
    on(name, fn) {
      hooks.set(name, fn)
      return () => {}
    },
    get(name) {
      if (name === 'sessions') return { get: (id) => ({ id }) }
    },
    webServer: {
      register(r) {
        routes.set(r.path, r.handler)
        return () => routes.delete(r.path)
      },
    },
  },
  config,
)
const asrOpts = globalThis.__soakAsrOptions

// --- in-process HTTP calls to the plugin routes ---
const events = []
function request(path, body, method = 'POST') {
  const req = new EventEmitter()
  const res = new EventEmitter()
  let resolve
  const done = new Promise((r) => (resolve = r))
  Object.assign(req, { socket: { remoteAddress: '127.0.0.1' }, headers: { host: 'localhost' }, url: path, method, pause() {}, resume() {}, destroy() {} })
  Object.assign(res, {
    statusCode: 200,
    writableLength: 0,
    writeHead(code) {
      this.statusCode = code
    },
    setHeader() {},
    flushHeaders() {},
    write(block) {
      const m = /event: ([^\n]+)\ndata: (.*)/.exec(String(block))
      if (m) {
        events.push({ type: m[1], ...JSON.parse(m[2]) })
        if (events.length > 2000) events.splice(0, events.length - 1000) // bounded (harness, not plugin)
      }
      return true
    },
    end(b) {
      this.body = b
      resolve()
      this.emit('finish')
      queueMicrotask(() => this.emit('close'))
    },
  })
  const handler = routes.get(path.split('?')[0])
  if (!handler) throw new Error(`no route ${path}`)
  handler(req, res)
  if (body !== undefined) {
    req.emit('data', Buffer.from(JSON.stringify(body)))
    req.emit('end')
  }
  return { req, res, done }
}
const post = async (path, body) => {
  const r = request('/voice-mode/' + path, body)
  await r.done
  return r.res
}
const observer = request('/voice-mode/stream?tabId=soak', undefined, 'GET')

// --- the asr-host remote final branch (see file header) ---
const gate = new RemoteAsrGate(undefined, () => asrOpts.remoteAsrDown?.() === true)
async function finalize(sid) {
  const remote = asrOpts.remoteAsr()
  if (!remote) throw new Error('remote ASR not configured')
  const chunks = [new Float32Array(16000 * (0.6 + rand()))]
  const r = await timedRemoteRun(gate, sid, chunks, remote, asrOpts.onRemoteAsrTiming)
  if (r.status === 'ok' || (r.status === 'failed' && !r.skipped)) asrOpts.onRemoteAsrOutcome?.(r.status === 'ok', r.status === 'failed' ? r.error : undefined)
  if (r.status === 'failed') {
    asrOpts.broadcast?.('asr-notice', { code: 'remote_asr_unavailable', sessionId: sid })
    asrOpts.onRemoteAsrFailure?.(sid, r.streakStart, remote.onFailure)
    return ''
  }
  const text = r.status === 'ok' ? r.text : ''
  if (text) asrOpts.onFinalText?.(sid, text)
  return text
}

// --- LLM stream (stub generator: text deltas, tool calls, multi-step) ---
async function* llmStream(text, { tool, barge }) {
  const words = `Theek hai. ${text}. Main abhi dekh raha hoon. Yeh raha jawab, sab kuch theek chal raha hai. Aur kuch chahiye toh batana.`.split(' ')
  if (tool) yield { type: 'tool-call-delta', name: tool, id: `call-${Math.floor(rand() * 1e9)}` }
  for (const w of words) {
    if (barge.stop) return
    yield { type: 'text-delta', text: w + ' ' }
    if (rand() < 0.3) await sleep(1)
  }
  yield { type: 'finish', reason: 'stop' }
}

const stats = { turns: 0, dropped: 0, bargeIns: 0, statusQs: 0, approvals: 0, stuck: 0, stuckSessions: [], heap: [], outagesStt: 0, outagesTts: 0 }
const SID = 'soak-session'
const toggle = await post('toggle', { sessionId: SID, on: true, tabId: 'soak' })
if (toggle.statusCode !== 200) throw new Error(`toggle failed: ${toggle.statusCode} ${toggle.body}`)

const gc = globalThis.gc
const heapMb = () => {
  gc?.()
  gc?.()
  return process.memoryUsage().heapUsed / 1048576
}
const turnSlot = DURATION_MS / TURNS
log(`start: ${MINUTES} min, ${TURNS} turns (slot ${Math.round(turnSlot)} ms), gc=${typeof gc === 'function'}`)

/**
 * Outage plan.
 * - STT: 6 turns out of every 25 (the remote ASR has no own cooldown: trips after 3 turns).
 * - TTS (HTTP + WebSocket, the whole Maya TTS server): time-based, because both engines rest 30 s after a
 *   failure before they try Maya again, so 3 consecutive real failures take about a minute. Runs ≥ 3 min:
 *   one 100 s outage per cycle (cycle = min(20 min, run / 3)); shorter runs: one outage over 35–90 % of the run
 *   (local fallback exercised, no trip expected).
 * - WebSocket-only errors: 2 turns out of 25; talker LLM down: 1 turn out of 25.
 */
const TTS_TRIP_MS = 100_000
let ttsOutageStart = 0
let ttsOutageLongest = 0
function planOutages(i) {
  const k = i % 25
  const prevStt = outage.stt
  const prevTts = outage.tts
  outage.stt = k >= 5 && k < 11
  const el = Date.now() - started
  if (MINUTES >= 3) {
    const cycle = Math.max(250_000, Math.min(20 * 60_000, DURATION_MS / 3))
    const pos = el % cycle
    outage.tts = pos >= cycle * 0.4 && pos < cycle * 0.4 + TTS_TRIP_MS
  } else {
    outage.tts = el >= DURATION_MS * 0.35 && el < DURATION_MS * 0.9
  }
  outage.ws = k >= 21 && k < 23
  outage.llm = k === 3
  if (outage.stt && !prevStt) stats.outagesStt++
  if (outage.tts && !prevTts) {
    stats.outagesTts++
    ttsOutageStart = Date.now()
  }
  if (!outage.tts && prevTts) ttsOutageLongest = Math.max(ttsOutageLongest, Date.now() - ttsOutageStart)
}

let warmHeap = null
for (let i = 0; i < TURNS; i++) {
  const slotEnd = started + (i + 1) * turnSlot
  planOutages(i)
  const turn = i + 1
  hooks.get('agent/pre-step')({ agent: { id: SID }, turn, step: 1 }, () => {})
  const text = await finalize(SID)
  if (!text) {
    stats.dropped++
  } else {
    const barge = { stop: false }
    const tool = rand() < 0.5 ? pick(['bash', 'read_file', 'web_search', 'gmail_send']) : null
    const doBarge = rand() < 0.15
    const doStatus = rand() < 0.15
    const doApproval = rand() < 0.08
    const tap = hooks.get('llm/stream')({ sessionId: SID }, () => llmStream(text, { tool, barge }))
    let n = 0
    for await (const _ of tap) {
      n++
      if (n === 8 && doStatus) {
        stats.statusQs++
        await post('status-query', { sessionId: SID, text: pick(['status?', 'kya hua', 'kitna hua']) })
      }
      if (n === 10 && doApproval) {
        stats.approvals++
        hooks.get('session/event')?.({ id: SID }, { type: 'approval/asked', data: { id: `ap${turn}`, toolName: 'gmail_send' } })
      }
      if (n === 12 && doBarge) {
        stats.bargeIns++
        await sleep(5)
        await post('cancel', { sessionId: SID, reason: 'interrupt' })
        barge.stop = true
      }
    }
    if (tool && rand() < 0.5) {
      hooks.get('agent/pre-step')({ agent: { id: SID }, turn, step: 2 }, () => {})
      for await (const _ of hooks.get('llm/stream')({ sessionId: SID }, () => llmStream('step two', { tool: null, barge }))) {
        // drain
      }
    }
  }
  const mark = events.length
  hooks.get('agent/turn-stopping')({ agent: { id: SID } })
  // stuck check: the queue must drain (tts-idle for this session after the turn ended)
  const t0 = Date.now()
  let idle = false
  while (Date.now() - t0 < 20_000) {
    if (events.slice(Math.max(0, mark - 5)).some((e) => e.type === 'tts-idle' && e.sessionId === SID)) {
      idle = true
      break
    }
    await sleep(10)
  }
  if (!idle) {
    stats.stuck++
    if (stats.stuckSessions.length < 5) stats.stuckSessions.push(turn)
  }
  events.length = 0
  stats.turns++
  if (i === Math.max(4, Math.floor(TURNS * 0.05))) {
    warmHeap = heapMb()
    stats.heap.push({ turn, mb: +warmHeap.toFixed(1) })
  }
  if (turn % Math.max(10, Math.floor(TURNS / 10)) === 0) {
    const mb = heapMb()
    stats.heap.push({ turn, mb: +mb.toFixed(1) })
    log(`turn ${turn}/${TURNS} heap ${mb.toFixed(1)} MB stuck=${stats.stuck} dropped=${stats.dropped} barge=${stats.bargeIns} stt=${counts.stt}/${counts.sttFail} tts=${counts.tts}/${counts.ttsFail} ws=${counts.wsSpeak} drops=${counts.wsDrops}`)
  }
  const wait = slotEnd - Date.now()
  if (wait > 0) await sleep(wait)
}

// --- final snapshot before teardown ---
if (outage.tts) ttsOutageLongest = Math.max(ttsOutageLongest, Date.now() - ttsOutageStart)
outage.stt = outage.tts = outage.ws = outage.llm = false
const diagReq = request('/voice-mode/diagnostics', undefined, 'GET')
await diagReq.done
const diagnostics = JSON.parse(diagReq.res.body ?? '{}')
const endHeap = heapMb()

// --- teardown: exit voice mode, dispose the plugin, close the stubs ---
await post('toggle', { sessionId: SID, on: false, tabId: 'soak' })
observer.req.emit('close')
observer.res.emit('close')
for (const d of disposers.reverse()) {
  try {
    d()
  } catch (e) {
    failures.push(`dispose threw: ${e}`)
  }
}
await sleep(300)
await ws.close()
await new Promise((r) => sttServer.close(r))
await new Promise((r) => ttsServer.close(r))
await new Promise((r) => llmServer.close(r))
sttServer.closeAllConnections?.()
ttsServer.closeAllConnections?.()
llmServer.closeAllConnections?.()
await sleep(500)

const pendingTimers = [...liveTimers.values()]
const resources = process.getActiveResourcesInfo()
const leftover = [...resources]
for (const r of baselineResources) {
  const i = leftover.indexOf(r)
  if (i >= 0) leftover.splice(i, 1)
}
const sockets = leftover.filter((r) => /TCP|Pipe|TLS|UDP|Socket|Server/i.test(r))
const heapGrowth = warmHeap === null ? 0 : endHeap - warmHeap

const breaker = diagnostics.services?.services ?? {}
const summary = {
  minutes: MINUTES,
  elapsedS: Math.round((Date.now() - started) / 1000),
  node: process.version,
  turns: stats.turns,
  dropped: stats.dropped,
  bargeIns: stats.bargeIns,
  statusQuestions: stats.statusQs,
  approvals: stats.approvals,
  outages: { stt: stats.outagesStt, tts: stats.outagesTts, ttsLongestS: Math.round(ttsOutageLongest / 1000) },
  localFallbackSentences: globalThis.__soakLocalSynth ?? 0,
  servers: counts,
  breakerTrips: Object.fromEntries(Object.entries(breaker).map(([k, v]) => [k, v.trips])),
  stuckTurns: stats.stuck,
  stuckAt: stats.stuckSessions,
  heapMb: { warm: warmHeap === null ? null : +warmHeap.toFixed(1), end: +endHeap.toFixed(1), growth: +heapGrowth.toFixed(1), samples: stats.heap },
  pluginTimers: { created: timersCreated, pendingAfterDispose: pendingTimers.length, pending: pendingTimers.slice(0, 5) },
  activeResources: resources,
  openSockets: sockets.length,
  unhandledRejections: unhandled,
  pluginWarnings: warnCount,
  gc: typeof gc === 'function',
}
if (typeof gc !== 'function') failures.push('run with --expose-gc (heap growth cannot be measured without forced GC)')
if (stats.stuck > 0) failures.push(`${stats.stuck} stuck turn(s): queue did not drain`)
if (heapGrowth >= 50) failures.push(`heap growth ${heapGrowth.toFixed(1)} MB >= 50 MB`)
if (pendingTimers.length > 0) failures.push(`${pendingTimers.length} plugin timer(s) still pending after dispose`)
if (sockets.length > 0) failures.push(`open sockets/handles after teardown: ${sockets.join(', ')}`)
if (stats.outagesStt > 0 && !(breaker['maya-stt']?.trips > 0)) failures.push('STT outage did not trip the breaker')
if (ttsOutageLongest >= TTS_TRIP_MS - 5000 && !(breaker['maya-tts-http']?.trips > 0 || breaker['maya-tts-ws']?.trips > 0)) failures.push('a 100 s TTS outage did not trip the breaker')
if (stats.outagesTts > 0 && !(globalThis.__soakLocalSynth > 0)) failures.push('TTS outage: the local fallback was never used')
if (stats.turns < TURNS) failures.push(`only ${stats.turns}/${TURNS} turns`)
summary.pass = failures.length === 0
summary.failures = failures
rmSync(tmp, { recursive: true, force: true })
realLog(JSON.stringify(summary, null, argv.includes('--json') ? 0 : 2))
process.exitCode = summary.pass ? 0 : 1

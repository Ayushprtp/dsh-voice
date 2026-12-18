/**
 * Maya patch P1-5: latency measurement. Covers the percentile maths, the rolling window, the language tag,
 * turn validation, the host recorder (remote ASR attach), the /voice-mode/latency route guards (stubbed),
 * passive remote ASR timing, and the host/client wiring (source locks).
 * Run: node test/latency-stats.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-latency-'))
const bundle = async (name) => {
  const out = join(dir, name + '.mjs')
  await build({ entryPoints: [new URL(`../src/${name}.ts`, import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}
const S = await bundle('latency-stats')
const H = await bundle('latency-host')
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

console.log('latency-stats')

await t('percentile: linear interpolation, empty = null, unsorted input, clamps p', () => {
  assert.equal(S.percentile([], 50), null)
  assert.equal(S.percentile([7], 95), 7)
  assert.equal(S.percentile([1, 2, 3, 4], 50), 2.5)
  assert.equal(S.percentile([4, 1, 3, 2], 50), 2.5)
  const xs = Array.from({ length: 100 }, (_, i) => i + 1) // 1..100
  assert.equal(S.percentile(xs, 50), 50.5)
  assert.ok(Math.abs(S.percentile(xs, 95) - 95.05) < 1e-9)
  assert.equal(S.percentile(xs, 0), 1)
  assert.equal(S.percentile(xs, 100), 100)
  assert.equal(S.percentile(xs, 150), 100)
  assert.equal(S.percentile([1, NaN, 3], 50), 2) // non-finite values ignored
})

await t('rolling window keeps the last N turns and summarizes per stage and language', () => {
  const w = new S.LatencyWindow(3)
  for (let i = 1; i <= 5; i++) w.push({ at: i, lang: i % 2 ? 'hi' : 'en', stages: { speechEndToFinal: i * 100 } })
  assert.equal(w.size, 3)
  assert.deepEqual(w.turns().map((x) => x.at), [3, 4, 5])
  const s = w.summary()
  assert.equal(s.turns, 3)
  assert.equal(s.window, 3)
  assert.deepEqual(s.byLang, { hi: 2, en: 1 })
  assert.deepEqual(s.stages.speechEndToFinal.all, { n: 3, p50: 400, p95: 490 })
  assert.deepEqual(s.stages.speechEndToFinal.hi, { n: 2, p50: 400, p95: 490 })
  assert.deepEqual(s.stages.speechEndToFinal.en, { n: 1, p50: 400, p95: 400 })
  assert.deepEqual(s.stages.remoteAsr.all, { n: 0, p50: null, p95: null })
  assert.equal(s.stages.speechEndToFinal.target, 600)
  assert.equal(s.stages.speechEndToFirstAudio.target, 1500)
  assert.equal(s.stages.finalToFirstToken.target, null)
  assert.equal(new S.LatencyWindow().capacity, 200)
  w.clear()
  assert.equal(w.size, 0)
})

await t('language tag: Devanagari / Hinglish -> hi, English (even with a stray Devanagari "I") -> en', () => {
  const hi = ['आज मौसम कैसा रहेगा', 'Splitwise में मेरा balance check करो', 'नमस्ते', 'mujhe aaj ka schedule batao', 'yeh file kahan save hui hai', 'kya tum mera email check kar sakti ho']
  const en = ['what is the weather like today', 'how do आई make good cup of tea', 'Check my balance on Splitwise', 'Hi', '', 'I like chai', 'Set an alarm for seven in the morning']
  for (const x of hi) assert.equal(S.detectLatencyLang(x), 'hi', x)
  for (const x of en) assert.equal(S.detectLatencyLang(x), 'en', x)
})

await t('sanitize: drops out-of-range/non-number stages, unknown keys, rejects empty turns, lang defaults to en', () => {
  const r = S.sanitizeLatencyTurn({ lang: 'xx', stages: { speechEndToFinal: 412.6, remoteAsr: -1, finalToFirstToken: 'x', bogus: 5, speechEndToFirstAudio: 999999 } }, 42)
  assert.deepEqual(r, { at: 42, lang: 'en', stages: { speechEndToFinal: 413 } })
  assert.equal(S.sanitizeLatencyTurn({ lang: 'hi', stages: {} }, 1), null)
  assert.equal(S.sanitizeLatencyTurn(null, 1), null)
  assert.equal(S.sanitizeLatencyTurn('x', 1), null)
})

await t('turnFromMarks: client stage timestamps -> the three intervals and the splits', () => {
  const m = { 'utterance-end': 1000, submitted: 1350, 'final-ready': 1700, 'first-llm-token': 2100, 'first-audio-played': 2600 }
  const turn = S.turnFromMarks(m, 'hi', 5000, 280)
  assert.deepEqual(turn.stages, { speechEndToFinal: 700, vadToAsrRequest: 350, remoteAsr: 280, finalToFirstToken: 400, firstTokenToFirstAudio: 500, speechEndToFirstAudio: 1600 })
  assert.equal(turn.lang, 'hi')
  const partial = S.turnFromMarks({ 'first-audio-played': 10 }, 'en', 1)
  assert.equal(partial, null) // read-aloud without a voice turn: nothing to record
})

await t('formatLatencyLine: p50/p95 seconds with the target verdict', () => {
  const w = new S.LatencyWindow()
  w.push({ at: 1, lang: 'en', stages: { speechEndToFinal: 400, speechEndToFirstAudio: 1800 } })
  assert.equal(S.formatLatencyLine(w.summary(), 'speechEndToFinal', 'final'), 'final p50 0.40s p95 0.40s (<0.6s ok)')
  assert.equal(S.formatLatencyLine(w.summary(), 'speechEndToFirstAudio', 'first audio'), 'first audio p50 1.80s p95 1.80s (<1.5s over)')
  assert.equal(S.formatLatencyLine(w.summary(), 'remoteAsr', 'asr'), null)
})

console.log('latency-host')

await t('timedRemoteRun: reports wall time + status, returns the gate result unchanged, timing errors swallowed', async () => {
  let clock = 100
  const gate = { run: async () => { clock += 250; return { status: 'ok', text: 'नमस्ते' } } }
  const seen = []
  const r = await H.timedRemoteRun(gate, 's1', [], {}, (sid, ms, st) => seen.push([sid, ms, st]), () => clock)
  assert.deepEqual(r, { status: 'ok', text: 'नमस्ते' })
  assert.deepEqual(seen, [['s1', 250, 'ok']])
  const r2 = await H.timedRemoteRun(gate, 's1', [], {}, () => { throw new Error('boom') }, () => clock)
  assert.equal(r2.status, 'ok')
  const r3 = await H.timedRemoteRun(gate, 's1', [], {}, undefined, () => clock)
  assert.equal(r3.text, 'नमस्ते')
})

await t('recorder: attaches the session remote ASR time once, only ok calls, only within 60 s', () => {
  const rec = new H.LatencyRecorder(200)
  rec.noteRemoteAsr('a', 321.4, 'ok', 1000)
  rec.noteRemoteAsr('a', 999, 'failed', 1001) // failures are not latency samples
  rec.noteRemoteAsr('b', 500, 'ok', 1000)
  const t1 = rec.report('a', { lang: 'hi', stages: { speechEndToFinal: 700 } }, 2000)
  assert.equal(t1.stages.remoteAsr, 321)
  const t2 = rec.report('a', { lang: 'hi', stages: { speechEndToFinal: 700 } }, 2100)
  assert.equal(t2.stages.remoteAsr, undefined) // consumed
  const t3 = rec.report('b', { lang: 'en', stages: { speechEndToFinal: 300 } }, 1000 + 61_000)
  assert.equal(t3.stages.remoteAsr, undefined) // stale
  assert.equal(rec.report('a', { stages: {} }, 1), null)
  const snap = rec.snapshot(5000)
  assert.equal(snap.summary.turns, 3)
  assert.deepEqual(snap.remoteAsrCalls, { n: 2, p50: 411, p95: 491 })
  assert.equal(snap.generatedAt, new Date(5000).toISOString())
  assert.ok(!JSON.stringify(snap).includes('text'), 'snapshot never carries transcript text')
  assert.match(H.formatTurnLog(t1), /latency lang=hi speechEnd->final=700ms \(vad->asrRequest=- remoteAsr=321ms\)/)
})

// --- route stub ---
function harness(over = {}) {
  const calls = []
  const responses = []
  const rec = new H.LatencyRecorder()
  const deps = {
    recorder: rec,
    denyNonLoopback: () => { calls.push('loopback'); return over.loopback === false },
    denyCrossOrigin: () => { calls.push('origin'); return over.origin === false },
    rateOk: (_req, kind) => { calls.push('rate:' + kind); return over.rate !== false },
    respondJson: (_res, status, payload) => responses.push({ status, payload }),
    collectBody: (_req, _res, onBody) => { calls.push('body'); onBody(over.body ?? '') },
    log: (line) => calls.push('log:' + line.slice(0, 24)),
    now: () => 1234,
  }
  const headers = {}
  const route = H.createLatencyRoute(deps)
  const run = (method) => route({ method }, { setHeader: (k, v) => { headers[k] = v } })
  return { calls, responses, rec, run, headers }
}

await t('route: guard order loopback -> origin -> method -> rate limit; a denied guard stops the request', () => {
  let h = harness({ loopback: false })
  h.run('GET')
  assert.deepEqual(h.calls, ['loopback'])
  assert.equal(h.responses.length, 0) // the guard itself answered 403
  h = harness({ origin: false })
  h.run('POST')
  assert.deepEqual(h.calls, ['loopback', 'origin'])
  h = harness()
  h.run('DELETE')
  assert.deepEqual(h.calls, ['loopback', 'origin'])
  assert.equal(h.responses[0].status, 405)
  assert.equal(h.headers.allow, 'GET, POST')
  h = harness({ rate: false })
  h.run('GET')
  assert.deepEqual(h.calls, ['loopback', 'origin', 'rate:read'])
  assert.equal(h.responses[0].status, 429)
})

await t('route: GET returns the JSON snapshot; POST records a valid turn and logs it; bad bodies -> 400', () => {
  let h = harness({ body: JSON.stringify({ sessionId: 's', lang: 'hi', stages: { speechEndToFinal: 450, speechEndToFirstAudio: 1200 } }) })
  h.run('POST')
  assert.deepEqual(h.calls.slice(0, 4), ['loopback', 'origin', 'rate:write', 'body'])
  assert.equal(h.responses[0].status, 200)
  assert.ok(h.calls.some((c) => c.startsWith('log:[dsh-voice-mode] latency')))
  h.run('GET')
  const snap = h.responses[1].payload
  assert.equal(h.responses[1].status, 200)
  assert.equal(snap.summary.turns, 1)
  assert.equal(snap.summary.stages.speechEndToFinal.hi.p50, 450)
  for (const body of ['{', JSON.stringify({ lang: 'hi', stages: { speechEndToFinal: 1 } }), JSON.stringify({ sessionId: 'x'.repeat(129), stages: { speechEndToFinal: 1 } }), JSON.stringify({ sessionId: 's', stages: {} })]) {
    h = harness({ body })
    h.run('POST')
    assert.equal(h.responses[0].status, 400, body)
    assert.equal(h.rec.window.size, 0)
  }
})

console.log('wiring (source locks)')

await t('host: /voice-mode/latency uses the shared guards + limiter; remote ASR timing is passive', () => {
  const idx = src('index.ts')
  const i = idx.indexOf('path: `${base}/latency`')
  assert.ok(i > 0, 'route registered')
  const block = idx.slice(i, i + 700)
  assert.match(block, /createLatencyRoute\(\{/)
  assert.match(block, /denyNonLoopback,/)
  assert.match(block, /denyCrossOrigin,/)
  assert.match(block, /limiter\.hit\(`latency-\$\{kind\}:\$\{clientKey\(req\)\}`/)
  assert.match(block, /collectBody\(req, res, MAX_JSON_BODY, onBody\)/)
  assert.match(idx, /onRemoteAsrTiming: \(sid, ms, status\) => latency\.noteRemoteAsr\(sid, ms, status, Date\.now\(\)\)/)
  const host = src('asr-host.ts')
  // only inside the "remote configured" branch: with an empty baseUrl nothing new runs
  assert.match(host, /const senseP = all\.length > 0 && remote\n\s*\? timedRemoteRun\(remoteGate, sessionId, all, remote, options\.onRemoteAsrTiming /)
  assert.ok(!/fetch\(/.test(src('latency-host.ts')) && !/fetch\(/.test(src('latency-stats.ts')), 'no network calls in the latency modules')
})

await t('client: records and reports only with the telemetry flag; POST goes to the host route only', () => {
  const c = src('client.tsx')
  const st = c.indexOf('const stampTelemetry = (stage: TelemetryStage, at?: number): void => {')
  assert.ok(st > 0)
  assert.match(c.slice(st, st + 200), /if \(!telemetryEnabled\) return/)
  assert.match(c.slice(st, st + 900), /if \(stage === 'first-audio-played'\) recordLatencyTurn\(\)/)
  const r = c.indexOf('const recordLatencyTurn = (): void => {')
  const body = c.slice(r, r + 900)
  assert.match(body, /fetch\(`\$\{location\.origin\}\$\{basePath\}\/latency`/)
  assert.match(body, /body: JSON\.stringify\(\{ sessionId: sid, lang: turn\.lang, stages: turn\.stages \}\)/)
  assert.match(c, /if \(telemetryEnabled && text\) turnLang = detectLatencyLang\(text\)/)
  assert.match(c, /lastPartialRef\.current = ''\n\s*bus\.noteTurnText\(trimmed\)/)
  assert.match(c, /if \(telemetryEnabled && b\.ui\.latencySummary\)/)
  assert.match(c, /\.\.\.\(b\.ui\.latencySummary \? latencyLines\(b\.ui\.latencySummary, true\) : \[\]\)/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nlatency-stats：${passed} 项通过`)

/**
 * Maya patch B4: circuit breaker + health checks (src/service-health.ts, src/service-health-host.ts).
 * Run: node test/service-health.test.mjs (offline; fake clock/timers, local HTTP stubs).
 *
 * Covers: rule 2 (inactive = no-op), trip after K failures, one notice per outage across paths (shared with
 * the P0-1 streak notice), half-open trial, recovery notice, background probe only while a session is active
 * (jittered, rescheduled on failure, cancelled on dispose), talker wrapper, error scrubbing, engine hooks
 * (openai engine → local fallback at once; Maya stream → HTTP at once), probes against a local server,
 * notice language, and the host wiring in index.ts / asr-host.ts.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import {
  ServiceHealth,
  SERVICE_HEALTH_DEFAULTS,
  HEALTH_NOTICES,
  healthNoticeLang,
  healthTalker,
  httpGetProbe,
  resolveServiceHealthConfig,
  scrubErrorText,
} from '../src/service-health.ts'
import { createHealthWiring } from '../src/service-health-host.ts'
import { OpenAiTtsEngine } from '../src/tts-openai.ts'
import { MayaStreamTtsEngine } from '../src/tts-maya-stream.ts'

let passed = 0
const t = async (name, fn) => {
  await fn()
  passed++
  console.log('  ✓ ' + name)
}
const flush = () => new Promise((r) => setImmediate(r))

/** Fake clock + timers: `advance(ms)` fires due timers in order. */
function fakeTime(start = 1_000_000) {
  let now = start
  let id = 0
  const timers = new Map()
  return {
    now: () => now,
    setTimer: (fn, ms) => {
      const h = ++id
      timers.set(h, { at: now + ms, fn })
      return h
    },
    clearTimer: (h) => timers.delete(h),
    pending: () => timers.size,
    async advance(ms) {
      const end = now + ms
      for (;;) {
        let next = null
        for (const [h, tm] of timers) if (tm.at <= end && (!next || tm.at < next[1].at)) next = [h, tm]
        if (!next) break
        timers.delete(next[0])
        now = next[1].at
        next[1].fn()
        await flush()
        await flush()
      }
      now = end
    },
  }
}

function makeHealth(over = {}) {
  const clock = fakeTime()
  const events = []
  let configured = over.configured ?? true
  let session = over.session ?? true
  const probes = []
  const probeResult = { value: over.probeOk ?? false }
  const h = new ServiceHealth({
    config: () => ({ ...SERVICE_HEALTH_DEFAULTS, ...(over.cfg ?? {}) }),
    remoteConfigured: () => configured,
    sessionActive: () => session,
    probeFor: over.noProbe
      ? () => null
      : (s) => async () => {
          probes.push(s)
          return probeResult.value
        },
    onOutage: (g, kind) => events.push(`outage:${g}:${kind}`),
    onRecovered: (g) => events.push(`recovered:${g}`),
    now: clock.now,
    random: () => 0.5,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  })
  return {
    h,
    clock,
    events,
    probes,
    probeResult,
    setConfigured: (v) => (configured = v),
    setSession: (v) => (session = v),
  }
}

console.log('service-health')

await t('rule 2: no remote service configured = no-op (never down, no notice, no timers)', async () => {
  const { h, clock, events } = makeHealth({ configured: false })
  for (let i = 0; i < 10; i++) h.report('maya-stt', false, new Error('x'))
  assert.equal(h.isDown('maya-stt'), false)
  assert.equal(h.claimNotice('maya-stt'), true, 'P0-1 streak notice unchanged when the breaker is off')
  assert.deepEqual(events, [])
  assert.equal(clock.pending(), 0)
  const snap = h.snapshot()
  assert.equal(snap.active, false)
  assert.equal(snap.services['maya-stt'].failed, 0)
})

await t("enabled:false stays off even with remote configured; enabled:true is on without it", async () => {
  const off = makeHealth({ cfg: { enabled: false } })
  for (let i = 0; i < 5; i++) off.h.report('maya-stt', false)
  assert.equal(off.h.isDown('maya-stt'), false)
  const on = makeHealth({ configured: false, cfg: { enabled: true } })
  for (let i = 0; i < 3; i++) on.h.report('maya-stt', false)
  assert.equal(on.h.isDown('maya-stt'), true)
})

await t('config is clamped and defaulted', async () => {
  assert.deepEqual(resolveServiceHealthConfig(undefined), SERVICE_HEALTH_DEFAULTS)
  const c = resolveServiceHealthConfig({ failuresToTrip: 0, downForMs: 5, probe: false, recoveryNotice: false })
  assert.equal(c.failuresToTrip, 1)
  assert.equal(c.downForMs, 1000)
  assert.equal(c.probe, false)
  assert.equal(c.recoveryNotice, false)
})

await t('K consecutive failures trip the service; a success in between resets the count', async () => {
  const { h, events } = makeHealth()
  h.report('maya-stt', false)
  h.report('maya-stt', false)
  h.report('maya-stt', true)
  h.report('maya-stt', false)
  h.report('maya-stt', false)
  assert.equal(h.isDown('maya-stt'), false)
  h.report('maya-stt', false)
  assert.equal(h.isDown('maya-stt'), true)
  assert.deepEqual(events, ['outage:maya:stt'])
  assert.equal(h.snapshot().services['maya-stt'].trips, 1)
  assert.equal(h.snapshot().services['maya-stt'].state, 'down')
})

await t('one notice per outage across STT + TTS paths; recovery notice once all are back', async () => {
  const { h, events } = makeHealth({ noProbe: true })
  for (let i = 0; i < 3; i++) h.report('maya-tts-ws', false)
  for (let i = 0; i < 3; i++) h.report('maya-tts-http', false)
  for (let i = 0; i < 3; i++) h.report('maya-stt', false)
  assert.deepEqual(events, ['outage:maya:tts'])
  h.report('maya-stt', true)
  h.report('maya-tts-http', true)
  assert.deepEqual(events, ['outage:maya:tts'], 'ws still down: no recovery yet')
  h.report('maya-tts-ws', true)
  assert.deepEqual(events, ['outage:maya:tts', 'recovered:maya'])
  // a new outage after recovery is announced again
  for (let i = 0; i < 3; i++) h.report('maya-stt', false)
  assert.deepEqual(events.slice(-1), ['outage:maya:stt'])
})

await t('P0-1 streak notice claims the slot: the trip does not speak a second notice', async () => {
  const { h, events } = makeHealth({ noProbe: true })
  h.report('maya-stt', false)
  assert.equal(h.claimNotice('maya-stt'), true, 'first failure: streak notice spoken')
  h.report('maya-stt', false)
  assert.equal(h.claimNotice('maya-stt'), false, 'same outage: no second streak notice (other session)')
  h.report('maya-stt', false)
  assert.deepEqual(events, [], 'trip: notice already spoken this outage')
  h.report('maya-stt', true)
  assert.deepEqual(events, ['recovered:maya'])
})

await t('a transient failure then success closes the episode without a recovery notice', async () => {
  const { h, events } = makeHealth()
  h.report('maya-stt', false)
  assert.equal(h.claimNotice('maya-stt'), true)
  h.report('maya-stt', true)
  h.report('maya-stt', false)
  assert.equal(h.claimNotice('maya-stt'), true, 'new streak = new notice (upstream P0-1 semantics)')
  assert.deepEqual(events, [])
})

await t('half-open after downForMs: trial failure re-trips silently, trial success recovers', async () => {
  const { h, clock, events } = makeHealth({ noProbe: true })
  for (let i = 0; i < 3; i++) h.report('maya-tts-http', false)
  assert.equal(h.isDown('maya-tts-http'), true)
  await clock.advance(29_999)
  assert.equal(h.isDown('maya-tts-http'), true)
  await clock.advance(1)
  assert.equal(h.isDown('maya-tts-http'), false, 'half-open: the next request is a trial')
  assert.equal(h.snapshot().services['maya-tts-http'].state, 'half-open')
  h.report('maya-tts-http', false)
  assert.equal(h.isDown('maya-tts-http'), true, 'trial failed: down again')
  assert.deepEqual(events, ['outage:maya:tts'], 'no second notice')
  await clock.advance(30_000)
  assert.equal(h.isDown('maya-tts-http'), false)
  h.report('maya-tts-http', true)
  assert.equal(h.snapshot().services['maya-tts-http'].state, 'up')
  assert.deepEqual(events, ['outage:maya:tts', 'recovered:maya'])
})

await t('recoveryNotice:false = silent recovery', async () => {
  const { h, events } = makeHealth({ cfg: { recoveryNotice: false } })
  for (let i = 0; i < 3; i++) h.report('maya-stt', false)
  h.report('maya-stt', true)
  assert.deepEqual(events, ['outage:maya:stt'])
})

await t('talker outages are silent (callers already speak a template)', async () => {
  const { h, events } = makeHealth()
  for (let i = 0; i < 3; i++) h.report('talker', false)
  assert.equal(h.isDown('talker'), true)
  h.report('talker', true)
  assert.deepEqual(events, [])
})

await t('probe: jittered before the down time ends; success recovers with a notice', async () => {
  const { h, clock, events, probes, probeResult } = makeHealth()
  for (let i = 0; i < 3; i++) h.report('maya-stt', false)
  assert.equal(clock.pending(), 1)
  await clock.advance(20_999) // random 0.5 → 0.7 × 30 s = 21 s
  assert.deepEqual(probes, [])
  probeResult.value = true
  await clock.advance(1)
  assert.deepEqual(probes, ['maya-stt'])
  assert.equal(h.isDown('maya-stt'), false)
  assert.equal(h.snapshot().services['maya-stt'].probes.ok, 1)
  assert.deepEqual(events, ['outage:maya:stt', 'recovered:maya'])
  assert.equal(clock.pending(), 0, 'no timer left after recovery')
})

await t('probe failure keeps it down and reschedules; dispose clears the timer', async () => {
  const { h, clock, probes } = makeHealth({ probeOk: false })
  for (let i = 0; i < 3; i++) h.report('maya-tts-ws', false)
  await clock.advance(21_000)
  assert.deepEqual(probes, ['maya-tts-ws'])
  assert.equal(h.isDown('maya-tts-ws'), true, 'down extended after a failed probe')
  assert.equal(h.snapshot().services['maya-tts-ws'].probes.failed, 1)
  assert.equal(clock.pending(), 1, 'next probe scheduled')
  await clock.advance(21_000)
  assert.equal(probes.length, 2)
  h.dispose()
  assert.equal(clock.pending(), 0)
  assert.equal(h.isDown('maya-tts-ws'), false, 'disposed = inactive')
})

await t('no probe without an active voice session (down time lapses into half-open)', async () => {
  const { h, clock, probes } = makeHealth({ session: false })
  for (let i = 0; i < 3; i++) h.report('maya-stt', false)
  await clock.advance(60_000)
  assert.deepEqual(probes, [])
  assert.equal(h.isDown('maya-stt'), false)
})

await t('probe:false = no probe timers at all', async () => {
  const { h, clock } = makeHealth({ cfg: { probe: false } })
  for (let i = 0; i < 3; i++) h.report('maya-stt', false)
  assert.equal(clock.pending(), 0)
})

await t('remote config removed while down: inactive at once (rule 2), probe does nothing', async () => {
  const m = makeHealth()
  for (let i = 0; i < 3; i++) m.h.report('maya-stt', false)
  m.setConfigured(false)
  assert.equal(m.h.isDown('maya-stt'), false)
  await m.clock.advance(30_000)
  assert.deepEqual(m.probes, [])
})

await t('snapshot: last error is redacted (URL credentials, query string, bearer token)', async () => {
  const { h } = makeHealth()
  h.report('maya-stt', false, new Error('fetch failed http://user:pw@maya-host:8201/v1/x?key=abc Bearer sk-12345678'))
  const e = h.snapshot().services['maya-stt'].lastError
  assert.ok(!/pw@|key=abc|sk-12345678/.test(e), e)
  assert.match(e, /maya-host:8201\/v1\/x/)
  assert.equal(scrubErrorText('a?b'), 'a?b', 'plain text untouched')
})

await t('healthTalker: skips while down (null = template), reports only for a remote talker', async () => {
  const { h } = makeHealth()
  let calls = 0
  let reply = null
  const talk = healthTalker(async () => (calls++, reply), h, () => true)
  for (let i = 0; i < 3; i++) await talk('s', 'u')
  assert.equal(h.isDown('talker'), true)
  assert.equal(await talk('s', 'u'), null)
  assert.equal(calls, 3, 'no call while down')
  const local = healthTalker(async () => 'ok', h, () => false)
  assert.equal(await local('s', 'u'), 'ok', 'dsh llm talker (no baseUrl) is not gated')
  reply = 'fine'
})

await t('openai engine: health down → local fallback at once (no HTTP request); failures reported', async () => {
  const requests = []
  const server = createServer((req, res) => {
    requests.push(req.url)
    res.writeHead(503)
    res.end('down')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const origin = `http://127.0.0.1:${server.address().port}`
  const { h } = makeHealth({ noProbe: true, cfg: { failuresToTrip: 1 } })
  const local = { mime: 'audio/wav', calls: 0, updateVoice() {}, async synthesize() { this.calls++; return Buffer.from('RIFF') }, async close() {} }
  const engine = new OpenAiTtsEngine({ baseUrl: `${origin}/v1`, model: 'm', voice: 'v', cooldownMs: 0, fallback: () => local, health: h.port('maya-tts-http') })
  await engine.synthesizeWithMime('one')
  assert.equal(requests.length, 1)
  assert.equal(h.isDown('maya-tts-http'), true)
  await engine.synthesizeWithMime('two')
  assert.equal(requests.length, 1, 'down: straight to the local fallback')
  assert.equal(local.calls, 2)
  await engine.close()
  await new Promise((r) => server.close(r))
})

await t('Maya stream: health down → HTTP path at once (no socket); no socket opened', async () => {
  const { h } = makeHealth({ noProbe: true })
  const httpCalls = []
  const http = { mime: 'audio/wav', updateVoice() {}, async synthesize(t) { httpCalls.push(t); return Buffer.alloc(4) }, async synthesizeWithMime(t) { httpCalls.push(t); return { buf: Buffer.alloc(4), mime: 'audio/wav' } }, async close() {} }
  let sockets = 0
  const engine = new MayaStreamTtsEngine({ wsUrl: 'ws://127.0.0.1:9/v1/tts/stream', voice: 'v', http, createSocket: () => { sockets++; throw new Error('no') }, health: h.port('maya-tts-ws') })
  for (let i = 0; i < 3; i++) h.report('maya-tts-ws', false)
  const r = await engine.synthesizeStreaming('hello', () => true)
  assert.deepEqual(httpCalls, ['hello'])
  assert.equal(sockets, 0)
  assert.ok(r && r.buf)
  await engine.close()
})

await t('httpGetProbe: /voices < 500 = up, 5xx/unreachable = down; ws URL mapped to http; key header sent', async () => {
  const seen = []
  let status = 200
  const server = createServer((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization })
    res.writeHead(status)
    res.end('[]')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  const ac = new AbortController()
  assert.equal(await httpGetProbe(`ws://127.0.0.1:${port}/v1/tts/stream`, '/voices', 'k1')(ac.signal), true)
  assert.deepEqual(seen[0], { url: '/v1/voices', auth: 'Bearer k1' })
  assert.equal(await httpGetProbe(`http://127.0.0.1:${port}/v1/audio/speech?x=1`, '/voices')(ac.signal), true)
  assert.equal(seen[1].url, '/v1/voices')
  status = 503
  assert.equal(await httpGetProbe(`http://127.0.0.1:${port}/v1`, '/models')(ac.signal), false)
  await new Promise((r) => server.close(r))
  await assert.rejects(httpGetProbe(`http://127.0.0.1:${port}/v1`, '/models')(ac.signal))
  await assert.rejects(httpGetProbe('http://u:p@h/v1', '/models')(ac.signal), /credentials/)
})

await t('host wiring: notice language (hinglish / en / zh) and only to the active, unmuted session', async () => {
  const said = []
  let active = 's1'
  let lang = 'hinglish'
  let chinese = false
  let detected = 'hinglish'
  const w = createHealthWiring({
    stt: () => null,
    ttsHttp: () => null,
    ttsWs: () => null,
    talker: () => null,
    activeSession: () => active,
    canSpeak: (sid) => sid !== 'muted',
    enqueue: (sid, text) => said.push([sid, text]),
    spokenLang: () => lang,
    detectedLang: () => detected,
    chineseVoice: () => chinese,
  })
  w.speak('stt')
  lang = 'en'
  w.speak('recovered')
  chinese = true
  detected = undefined // only Chinese finals so far (no Latin words)
  w.speak('tts')
  active = 'muted'
  w.speak('tts')
  active = null
  w.speak('tts')
  assert.deepEqual(said, [
    ['s1', HEALTH_NOTICES.hinglish.stt],
    ['s1', HEALTH_NOTICES.en.recovered],
    ['s1', HEALTH_NOTICES.zh.tts],
  ])
  assert.equal(healthNoticeLang('hinglish', true, false), 'hinglish')
  assert.match(HEALTH_NOTICES.hinglish.recovered, /wapas aa gaya/)
  assert.equal(w.probeFor('maya-stt'), null, 'nothing configured = no probe')
  assert.equal(w.probeFor('talker'), null)
})

await t('index.ts / asr-host.ts wiring', async () => {
  const idx = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(idx, /remoteConfigured: \(\) => effectiveRemoteAsr\(vset, config\.remoteAsr\) !== null/)
  assert.match(idx, /remoteAsrDown: \(\) => health\.isDown\('maya-stt'\)/)
  assert.match(idx, /if \(streakStart && !health\.claimNotice\('maya-stt'\)\) return/)
  assert.match(idx, /onRemoteAsrOutcome: \(ok, error\) => health\.report\('maya-stt', ok, error\)/)
  assert.match(idx, /health: health\.port\('maya-tts-http'\)/)
  assert.match(idx, /health: health\.port\('maya-tts-ws'\)/)
  assert.match(idx, /healthTalker\(createTalker/)
  assert.match(idx, /serviceHealth: ServiceHealthSchema/)
  assert.match(idx, /health\.dispose\(\)/)
  const host = readFileSync(new URL('../src/asr-host.ts', import.meta.url), 'utf8')
  assert.match(host, /if \(r\.status === 'ok' \|\| \(r\.status === 'failed' && !r\.skipped\)\) options\.onRemoteAsrOutcome\?\.\(r\.status === 'ok'/)
  assert.match(host, /new RemoteAsrGate\(undefined, \(\) => options\.remoteAsrDown\?\.\(\) === true\)/)
})

await t('RemoteAsrGate: breaker open → failed at once (skipped, no request, no new streak)', async () => {
  const { RemoteAsrGate } = await import('../src/remote-asr.ts')
  let down = true
  let calls = 0
  const gate = new RemoteAsrGate(async () => (calls++, 'hi'), () => down)
  const r = await gate.run('s', [new Float32Array(4000)], {})
  assert.equal(r.status, 'failed')
  assert.equal(r.skipped, true)
  assert.equal(r.streakStart, false)
  assert.equal(calls, 0)
  down = false
  assert.deepEqual(await gate.run('s', [new Float32Array(4000)], {}), { status: 'ok', text: 'hi' })
})

console.log(`service-health: ${passed} passed`)

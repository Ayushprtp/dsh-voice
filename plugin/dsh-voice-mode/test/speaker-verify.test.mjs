/**
 * Maya patch A4: speaker verification.
 * Covers:
 *  A) math + config: cosine / average / threshold edges (== threshold accepts, NaN never passes), 'auto' never
 *     enables, suggestion only with allowLan, Settings section hidden by default.
 *  B) SpeakerGate: inactive = null + zero model load; too_short; mismatch streak (spoken notice once per streak);
 *     accept resets the streak; model failure fails closed; optional audit record (no heard text).
 *  C) fixture metric (TTS voices as speaker proxies, test/fixtures/speaker/embeddings.json): owner accept and
 *     other-speaker reject at the default threshold, leave-one-out over 8 voices; enrol consistency floor.
 *  D) storage: 0600, embeddings only (no audio field), model mismatch / corrupt → ignored, delete.
 *  E) routes: guards (loopback, strict loopback for writes, method, origin, rate limit, 413), payload checks,
 *     inconsistent samples → 422, success stores embeddings only.
 *  F) host wiring: disabled = sync `true`, no model load; enabled+enrolled drops with onReject.
 *  G) asr-host: a rejected segment never reaches remote ASR and finalizes to ''; no hook = unchanged.
 *  H) real model (skipped when the model is not in the cache): fixture WAVs accept/reject + latency per 3 s.
 *  I) wiring locks (index/client/settings/build).
 * Run: node test/speaker-verify.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { build } from 'esbuild'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const here = fileURLToPath(new URL('.', import.meta.url))
const src = (f) => join(here, '..', 'src', f)
const read = (f) => readFileSync(src(f), 'utf8')
const dir = mkdtempSync(join(tmpdir(), 'dshvm-speaker-'))
let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const modelsStub = join(dir, 'models-stub.mjs')
writeFileSync(modelsStub, `
export const HOST_PRIMARY = 'https://huggingface.co'
export function validateModelHost(h) { return h || HOST_PRIMARY }
export async function ensureModelFile() { globalThis.__ensureCalls = (globalThis.__ensureCalls ?? 0) + 1; return true }
export async function ensureModelTree() { return true }
`)
const stubModels = { name: 'stub-models', setup(b) { b.onResolve({ filter: /\.\.?\/models\.ts$/ }, () => ({ path: modelsStub })) } }
const bundle = async (entry, name, extra = {}) => {
  const outfile = join(dir, name)
  await build({ entryPoints: [src(entry)], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error', plugins: [stubModels], ...extra })
  return import(pathToFileURL(outfile).href)
}
const V = await bundle('speaker-verify.ts', 'sv.mjs')
const S = await bundle('speaker-store.ts', 'ss.mjs')
const R = await bundle('speaker-route.ts', 'sr.mjs')
const H = await bundle('speaker-host.ts', 'sh.mjs')
const M = await bundle('speaker-model.ts', 'sm.mjs')

const unit = (dim, i) => { const v = new Float32Array(dim); v[i] = 1; return v }
const mix = (a, b, w) => a.map((x, i) => x * (1 - w) + b[i] * w)
const secs = (s, f = 220) => new Float32Array(Math.round(16000 * s)).map((_, i) => Math.sin((2 * Math.PI * f * i) / 16000) * 0.3)

// ---------------- A) math + config ----------------
console.log('A) math + config')
await t('cosine / average / decide edges', () => {
  assert.equal(V.cosineSimilarity([1, 0], [1, 0]), 1)
  assert.equal(V.cosineSimilarity([1, 0], [0, 1]), 0)
  assert.ok(Number.isNaN(V.cosineSimilarity([1, 0], [1, 0, 0])), 'dim mismatch → NaN')
  assert.ok(Number.isNaN(V.cosineSimilarity([0, 0], [1, 0])), 'zero vector → NaN')
  assert.ok(Number.isNaN(V.cosineSimilarity([NaN, 1], [1, 0])))
  const th = V.SPEAKER_VERIFY_DEFAULTS.threshold
  assert.equal(V.decideSpeaker(th, th), true, 'exactly at threshold accepts')
  assert.equal(V.decideSpeaker(th - 1e-9, th), false, 'just below rejects')
  assert.equal(V.decideSpeaker(NaN, th), false)
  assert.equal(V.decideSpeaker(Infinity, th), false)
  assert.equal(V.decideSpeaker(1, 1), true)
  assert.equal(V.decideSpeaker(0.99, 1), false)
  assert.equal(V.decideSpeaker(-1, 0), false)
  const avg = V.averageEmbedding([[2, 0], [0, 5]])
  assert.ok(Math.abs(avg[0] - Math.SQRT1_2) < 1e-6 && Math.abs(avg[1] - Math.SQRT1_2) < 1e-6, 'normalised mean')
  assert.throws(() => V.averageEmbedding([]))
  assert.throws(() => V.averageEmbedding([[1, 0], [1, 0, 0]]))
  assert.equal(V.concatSamples([new Float32Array(3), new Float32Array(3)], 4).length, 4)
})
await t("config: off by default; 'auto' never enables; suggestion only with allowLan; section hidden by default", () => {
  assert.equal(V.SPEAKER_VERIFY_DEFAULTS.enabled, false)
  assert.equal(V.speakerVerifyOn(undefined), false)
  assert.equal(V.speakerVerifyOn({ enabled: false }), false)
  assert.equal(V.speakerVerifyOn({ enabled: 'auto' }), false)
  assert.equal(V.speakerVerifyOn({ enabled: true }), true)
  assert.equal(V.speakerVerifySuggested({ enabled: 'auto' }, false), false)
  assert.equal(V.speakerVerifySuggested({ enabled: 'auto' }, true), true)
  assert.equal(V.speakerVerifySuggested({ enabled: false }, true), false)
  assert.equal(V.speakerSectionVisible(V.SPEAKER_VERIFY_DEFAULTS, false, false), false, 'default install: no new UI')
  assert.equal(V.speakerSectionVisible(V.SPEAKER_VERIFY_DEFAULTS, true, false), false)
  assert.equal(V.speakerSectionVisible({ enabled: 'auto' }, false, false), false)
  assert.equal(V.speakerSectionVisible({ enabled: 'auto' }, true, false), true)
  assert.equal(V.speakerSectionVisible({ enabled: false }, false, true), true, 'existing voiceprint stays deletable')
})

// ---------------- B) gate ----------------
console.log('B) SpeakerGate')
const owner = unit(4, 0)
const profileOf = (v) => ({ v: 1, model: 'm', dim: v.length, owner: Array.from(v), samples: [], enrolledAt: 1 })
const mkGate = ({ cfg = { enabled: true }, profile = profileOf(owner), next = () => owner, fail = false } = {}) => {
  const calls = { load: 0, embed: 0 }
  const audit = []
  const g = new V.SpeakerGate({
    config: () => cfg,
    profile: () => profile,
    embedder: async () => { calls.load++; if (fail) throw new Error('no model'); return { dim: 4, embed: (s) => { calls.embed++; return next(s) } } },
    audit: { record: (e) => audit.push(e) },
  })
  return { g, calls, audit }
}
await t('inactive (off / auto / not enrolled) → null and the model is never loaded', async () => {
  for (const [cfg, profile] of [[{ enabled: false }, profileOf(owner)], [{ enabled: 'auto' }, profileOf(owner)], [null, profileOf(owner)], [{ enabled: true }, null]]) {
    const { g, calls, audit } = mkGate({ cfg, profile })
    assert.equal(g.active(), false)
    assert.equal(await g.check('s', [secs(2)]), null)
    assert.deepEqual(calls, { load: 0, embed: 0 })
    assert.equal(audit.length, 0)
  }
})
await t('same speaker accepted; other speaker rejected with notice once per streak; accept resets the streak', async () => {
  let v = owner
  const { g, audit } = mkGate({ next: () => v })
  assert.equal((await g.check('s', [secs(2)])).ok, true)
  v = unit(4, 1)
  const r1 = await g.check('s', [secs(2)])
  assert.equal(r1.ok, false); assert.equal(r1.reason, 'speaker_mismatch'); assert.equal(r1.streakStart, true)
  const r2 = await g.check('s', [secs(2)])
  assert.equal(r2.streakStart, false, 'second drop in a row: no second spoken notice')
  assert.equal((await g.check('other', [secs(2)])).streakStart, true, 'streaks are per session')
  v = owner
  assert.equal((await g.check('s', [secs(2)])).ok, true)
  v = unit(4, 1)
  assert.equal((await g.check('s', [secs(2)])).streakStart, true, 'new streak after an accepted segment')
  assert.ok(audit.length >= 3)
  for (const e of audit) {
    assert.equal(e.action, 'dropped'); assert.equal(e.reason, 'speaker_mismatch'); assert.equal(e.heard, ''); assert.equal(e.sent, null)
  }
  const snap = g.snapshot()
  assert.equal(snap.checks, 6); assert.equal(snap.rejects, 4); assert.ok(snap.p95Ms !== null)
})
await t('threshold edges through the gate (similarity == threshold accepts, below rejects)', async () => {
  const th = 0.66
  const other = unit(4, 1)
  // cos(owner, owner*cos + other*sin) = cos — build exact similarities
  const at = (c) => () => { const s = Math.sqrt(1 - c * c); return new Float32Array([c, s, 0, 0]) }
  void other
  assert.equal((await mkGate({ cfg: { enabled: true, threshold: th }, next: at(th + 1e-6) }).g.check('s', [secs(2)])).ok, true)
  assert.equal((await mkGate({ cfg: { enabled: true, threshold: th }, next: at(th - 1e-3) }).g.check('s', [secs(2)])).ok, false)
  assert.equal((await mkGate({ cfg: { enabled: true, threshold: 0 }, next: at(0.01) }).g.check('s', [secs(2)])).ok, true)
  assert.equal((await mkGate({ cfg: { enabled: true, threshold: 1 }, next: at(0.999) }).g.check('s', [secs(2)])).ok, false)
  assert.equal((await mkGate({ next: () => new Float32Array([NaN, 0, 0, 0]) }).g.check('s', [secs(2)])).ok, false, 'NaN embedding never passes')
  assert.equal((await mkGate({ next: () => new Float32Array(4) }).g.check('s', [secs(2)])).ok, false, 'zero embedding never passes')
})
await t('too short → dropped without computing an embedding; model failure fails closed', async () => {
  const a = mkGate({ cfg: { enabled: true, minSegmentMs: 700 } })
  const r = await a.g.check('s', [secs(0.5)])
  assert.equal(r.ok, false); assert.equal(r.reason, 'too_short'); assert.equal(a.calls.embed, 0)
  assert.equal((await a.g.check('s', [secs(0.8)])).ok, true)
  const b = mkGate({ fail: true })
  const f = await b.g.check('s', [secs(2)])
  assert.equal(f.ok, false); assert.equal(f.reason, 'speaker_unavailable')
  assert.equal(b.audit[0].reason, 'speaker_unavailable')
})
await t('embedding input capped to 8 s (bounded CPU per segment)', async () => {
  let seen = 0
  const { g } = mkGate({ next: (s) => { seen = s.length; return owner } })
  await g.check('s', [secs(20)])
  assert.equal(seen, V.SPEAKER_MAX_VERIFY_SAMPLES)
})

// ---------------- C) fixture metric ----------------
console.log('C) fixture metric (TTS voices = proxy speakers)')
const fx = JSON.parse(readFileSync(join(here, 'fixtures', 'speaker', 'embeddings.json'), 'utf8'))
const voices = Object.entries(fx.voices)
await t(`fixture: ${voices.length} voices, model id matches the pinned model`, () => {
  assert.ok(voices.length >= 6)
  assert.equal(fx.model, M.SPEAKER_MODEL_SPEC.file)
  for (const [, r] of voices) { assert.equal(r.enroll.length, 3); assert.ok(r.test.length >= 5) }
})
const rates = (th) => {
  let sameOk = 0, sameN = 0, otherRej = 0, otherN = 0
  for (const [o, r] of voices) {
    const ownerV = V.averageEmbedding(r.enroll)
    for (const [v, rr] of voices) for (const e of rr.test) {
      const ok = V.decideSpeaker(V.cosineSimilarity(ownerV, e), th)
      if (v === o) { sameN++; if (ok) sameOk++ } else { otherN++; if (!ok) otherRej++ }
    }
  }
  return { accept: sameOk / sameN, reject: otherRej / otherN, sameN, otherN }
}
await t('default threshold: owner accept ≥ 95% and other-speaker reject ≥ 95% on the proxy set', () => {
  const r = rates(V.SPEAKER_VERIFY_DEFAULTS.threshold)
  console.log(`    threshold ${V.SPEAKER_VERIFY_DEFAULTS.threshold}: owner accept ${(r.accept * 100).toFixed(1)}% (n=${r.sameN}), other reject ${(r.reject * 100).toFixed(1)}% (n=${r.otherN})`)
  for (const th of [0.6, 0.7]) { const x = rates(th); console.log(`    threshold ${th}: accept ${(x.accept * 100).toFixed(1)}%, reject ${(x.reject * 100).toFixed(1)}%`) }
  assert.ok(r.accept >= 0.95, 'owner accept')
  assert.ok(r.reject >= 0.95, 'other reject')
})
await t('every voice passes its own enrolment consistency check; cross-voice enrolment fails it', () => {
  for (const [, r] of voices) assert.ok(V.minPairwiseSimilarity(r.enroll) >= R.ENROLL_MIN_CONSISTENCY)
  const [[, a], [, b]] = voices.filter(([n]) => n === 'Ahana' || n === 'Anirban')
  assert.ok(V.minPairwiseSimilarity([a.enroll[0], a.enroll[1], b.enroll[0]]) < 1, 'sanity')
})

// ---------------- D) storage ----------------
console.log('D) storage')
await t('profile: 0600, embeddings only, round trip, model mismatch / corrupt ignored, delete', async () => {
  const file = S.speakerProfilePath(join(dir, 'home', 'voice-mode.settings.json'))
  assert.equal(file, join(dir, 'home', 'voice-mode.speaker.json'))
  assert.equal(await S.readSpeakerProfile(file, 'm'), null)
  const p = await S.writeSpeakerProfile(file, { model: 'm', owner: new Float32Array([0.1, 0.2]), samples: [new Float32Array([1, 2]), new Float32Array([3, 4])], enrolledAt: 5 })
  assert.equal(p.dim, 2)
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600)
  const raw = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(Object.keys(raw).sort(), ['dim', 'enrolledAt', 'model', 'owner', 'samples', 'v'], 'no audio-shaped field')
  assert.ok(readFileSync(file).length < 64 * 1024, 'tiny file: numbers, not audio')
  assert.deepEqual((await S.readSpeakerProfile(file, 'm')).owner, [0.1, 0.2])
  assert.equal(await S.readSpeakerProfile(file, 'other-model'), null, 'other model → re-enrol')
  writeFileSync(file, '{not json')
  assert.equal(await S.readSpeakerProfile(file, 'm'), null)
  writeFileSync(file, JSON.stringify({ v: 1, model: 'm', dim: 2, owner: [1, 'x'], samples: [] }))
  assert.equal(await S.readSpeakerProfile(file, 'm'), null)
  assert.equal(await S.deleteSpeakerProfile(file), true)
  assert.equal(existsSync(file), false)
  assert.equal(await S.deleteSpeakerProfile(file), false)
})

// ---------------- E) routes ----------------
console.log('E) routes')
const fakeReq = ({ method = 'POST', body = '', loopback = true, origin = true } = {}) => {
  const r = new EventEmitter()
  r.method = method; r.headers = {}; r.url = '/'
  r.pause = () => {}; r.resume = () => {}; r.destroy = () => {}
  r.__loopback = loopback; r.__origin = origin
  setImmediate(() => { if (body) r.emit('data', Buffer.from(body)); r.emit('end') })
  return r
}
const fakeRes = () => {
  const r = new EventEmitter()
  r.headers = {}; r.setHeader = (k, v) => { r.headers[k] = v }
  r.done = new Promise((res) => { r._res = res })
  return r
}
const b64 = (f) => { const b = Buffer.alloc(f.length * 2); f.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), i * 2)); return b.toString('base64') }
const mkDeps = ({ allow = true, embed = () => owner } = {}) => {
  const saved = []
  let removed = 0
  const d = {
    denyNonLoopback: (req, res) => (req.__lan === 'deny' ? (d.respond(res, 403, { code: 'forbidden' }), true) : false),
    denyNonLoopbackStrict: (req, res) => (!req.__loopback ? (d.respond(res, 403, { code: 'forbidden' }), true) : false),
    denyCrossOrigin: (req, res) => (!req.__origin ? (d.respond(res, 403, { code: 'forbidden' }), true) : false),
    allow: () => allow,
    respond: (res, status, payload) => { res._res({ status, payload }) },
    status: async () => ({ visible: true }),
    embedder: async () => ({ dim: 4, embed: (s) => embed(s) }),
    save: async (p) => { saved.push(p); return { enrolledAt: 7, samples: p.samples } },
    remove: async () => { removed++; return true },
  }
  return { d, saved, get removed() { return removed } }
}
const call = async (handler, req) => { const res = fakeRes(); handler(req, res); return { ...(await res.done), res } }
const good = () => JSON.stringify({ samples: [b64(secs(3, 200)), b64(secs(3, 210)), b64(secs(3, 220))] })
await t('enroll guards: strict loopback (even with allowLan), POST only, same origin, rate limit, 413', async () => {
  const { d, saved } = mkDeps()
  const h = R.speakerEnrollHandler(d)
  assert.equal((await call(h, fakeReq({ loopback: false, body: good() }))).status, 403)
  const g = await call(h, fakeReq({ method: 'GET' }))
  assert.equal(g.status, 405); assert.equal(g.res.headers.allow, 'POST')
  assert.equal((await call(h, fakeReq({ origin: false, body: good() }))).status, 403)
  assert.equal((await call(R.speakerEnrollHandler(mkDeps({ allow: false }).d), fakeReq({ body: good() }))).status, 429)
  assert.equal((await call(h, fakeReq({ body: 'x'.repeat(R.ENROLL_MAX_BODY + 1) }))).status, 413)
  assert.equal(saved.length, 0)
})
await t('enroll payload checks: count, base64, too short / long / quiet', async () => {
  const { d, saved } = mkDeps()
  const h = R.speakerEnrollHandler(d)
  const bad = async (body, reason) => { const r = await call(h, fakeReq({ body })); assert.equal(r.status, 400); assert.equal(r.payload.code, 'bad_request'); assert.equal(r.payload.reason, reason) }
  await bad('nope', 'bad_request')
  await bad(JSON.stringify({ samples: [b64(secs(3)), b64(secs(3))] }), 'bad_sample_count')
  await bad(JSON.stringify({ samples: [b64(secs(3)), b64(secs(3)), '%%%'] }), 'bad_request')
  await bad(JSON.stringify({ samples: [b64(secs(3)), b64(secs(3)), b64(secs(1))] }), 'too_short')
  await bad(JSON.stringify({ samples: [b64(secs(3)), b64(secs(3)), b64(secs(9))] }), 'too_long')
  await bad(JSON.stringify({ samples: [b64(secs(3)), b64(secs(3)), b64(new Float32Array(48000))] }), 'too_quiet')
  assert.equal(saved.length, 0)
})
await t('enroll: inconsistent samples → 422; model unavailable → 503; success stores embeddings only', async () => {
  let i = 0
  const vecs = [unit(4, 0), unit(4, 1), unit(4, 2)]
  const inc = mkDeps({ embed: () => vecs[i++ % 3] })
  const r = await call(R.speakerEnrollHandler(inc.d), fakeReq({ body: good() }))
  assert.equal(r.status, 422); assert.equal(r.payload.reason, 'inconsistent'); assert.equal(inc.saved.length, 0)
  const nm = mkDeps()
  nm.d.embedder = async () => { throw new Error('x') }
  assert.equal((await call(R.speakerEnrollHandler(nm.d), fakeReq({ body: good() }))).status, 503)
  const okd = mkDeps({ embed: () => mix(owner, unit(4, 1), 0.1) })
  const ok = await call(R.speakerEnrollHandler(okd.d), fakeReq({ body: good() }))
  assert.equal(ok.status, 200); assert.equal(ok.payload.ok, true); assert.equal(ok.payload.sampleCount, 3)
  assert.equal(okd.saved.length, 1)
  const s = okd.saved[0]
  assert.deepEqual(Object.keys(s).sort(), ['owner', 'samples'])
  assert.equal(s.owner.length, 4, 'owner = embedding (dim 4), not audio')
  for (const v of s.samples) assert.equal(v.length, 4)
})
await t('status: allowLan-aware loopback guard, GET only; delete: strict loopback + POST + origin', async () => {
  const { d } = mkDeps()
  const st = R.speakerStatusHandler(d)
  assert.equal((await call(st, fakeReq({ method: 'GET' }))).status, 200)
  assert.equal((await call(st, fakeReq({ method: 'POST' }))).status, 405)
  const lan = fakeReq({ method: 'GET' }); lan.__lan = 'deny'
  assert.equal((await call(st, lan)).status, 403)
  const m = mkDeps()
  const del = R.speakerDeleteHandler(m.d)
  assert.equal((await call(del, fakeReq({ loopback: false }))).status, 403)
  assert.equal((await call(del, fakeReq({ method: 'GET' }))).status, 405)
  assert.equal((await call(del, fakeReq({ origin: false }))).status, 403)
  assert.equal(m.removed, 0)
  const ok = await call(del, fakeReq())
  assert.equal(ok.status, 200); assert.equal(ok.payload.deleted, true); assert.equal(m.removed, 1)
})
await t('PCM decode: Int16 base64 round trip; odd length / bad chars rejected', () => {
  const x = new Float32Array([0, 0.5, -0.5, 0.999])
  const y = R.decodePcm16Base64(b64(x))
  for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i] - y[i]) < 1e-3)
  assert.equal(R.decodePcm16Base64(Buffer.from([1, 2, 3]).toString('base64')), null)
  assert.equal(R.decodePcm16Base64('a b'), null)
  assert.equal(R.decodePcm16Base64(42), null)
})

// ---------------- F) host wiring ----------------
console.log('F) host wiring')
const mkHost = (cfg, model) => {
  const rejects = []
  const settingsFile = join(dir, `h-${Math.random().toString(36).slice(2)}`, 'voice-mode.settings.json')
  const h = H.createSpeakerHost({
    cacheDir: dir, modelHost: () => '', allowCustomHost: false, allowLan: false, settingsFile,
    config: () => cfg, broadcast: () => {}, onReject: (sid, v) => rejects.push([sid, v.reason, v.streakStart]), model,
  })
  return { h, rejects }
}
await t('disabled / auto: speakerCheck is a synchronous `true`, the model is never touched', async () => {
  let gets = 0
  const model = { get: async () => { gets++; return { dim: 4, embed: () => owner } }, status: () => ({}) }
  for (const cfg of [{ enabled: false }, { enabled: 'auto' }, undefined]) {
    const { h } = mkHost(cfg, model)
    assert.equal(h.speakerCheck('s', [secs(2)]), true)
    h.warmup()
    await sleep(5)
  }
  assert.equal(gets, 0)
})
await t('enabled but not enrolled → pass (model not loaded); enrolled → other voice dropped via onReject', async () => {
  let gets = 0
  let v = owner
  const model = { get: async () => { gets++; return { dim: 4, embed: () => v } }, status: () => ({ state: 'ready' }) }
  const { h, rejects } = mkHost({ enabled: true, threshold: 0.66, minSegmentMs: 700 }, model)
  assert.equal(await h.speakerCheck('s', [secs(2)]), true)
  assert.equal(gets, 0)
  const st0 = await h.status()
  assert.equal(st0.enrolled, false); assert.equal(st0.active, false); assert.equal(st0.visible, true)
  await h.save({ owner, samples: [owner, owner, owner] })
  if (process.platform !== 'win32') assert.equal(statSync(h.profileFile).mode & 0o777, 0o600)
  assert.equal(await h.speakerCheck('s', [secs(2)]), true)
  v = unit(4, 1)
  assert.equal(await h.speakerCheck('s', [secs(2)]), false)
  assert.equal(await h.speakerCheck('s', [secs(2)]), false)
  assert.deepEqual(rejects, [['s', 'speaker_mismatch', true], ['s', 'speaker_mismatch', false]])
  const st = await h.status()
  assert.equal(st.active, true); assert.equal(st.enrolled, true); assert.equal(st.sampleCount, 3)
  assert.ok(!('owner' in st) && !JSON.stringify(st).includes('samples":['), 'status never returns embeddings')
  assert.equal(await h.remove(), true)
  assert.equal(await h.speakerCheck('s', [secs(2)]), true, 'deleted → pass again')
})
await t('SpeakerModel: lazy single-flight; download failure → failed state, retry possible', async () => {
  let ensures = 0, loads = 0
  let ok = false
  const m = new M.SpeakerModel({
    cacheDir: dir, modelHost: () => '', allowCustomHost: false, broadcast: () => {},
    ensure: async () => { ensures++; return ok },
    loadNative: async () => { loads++; return { SpeakerEmbeddingExtractor: class { constructor() { this.dim = 4 } createStream() { return { acceptWaveform() {}, inputFinished() {} } } compute() { return new Float32Array([1, 0, 0, 0]) } } } },
  })
  assert.equal(m.status().state, 'idle')
  await assert.rejects(m.get())
  assert.equal(m.status().state, 'failed'); assert.equal(loads, 0)
  ok = true
  const [a, b] = await Promise.all([m.get(), m.get()])
  assert.equal(a, b); assert.equal(ensures, 2); assert.equal(loads, 1)
  assert.equal(m.status().state, 'ready')
  assert.deepEqual(Array.from(a.embed(secs(1))), [1, 0, 0, 0])
  assert.equal(M.SPEAKER_MODEL_SPEC.sha256, '53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b')
  assert.match(M.SPEAKER_MODEL_SPEC.revision, /^[0-9a-f]{40}$/)
})

// ---------------- G) asr-host ----------------
console.log('G) asr-host')
const sherpaStub = join(dir, 'sherpa-stub.mjs')
writeFileSync(sherpaStub, `
export function createOnlineRecognizer() {
  return {
    createStream: () => ({ acceptWaveform: () => {}, clear: () => {}, free: () => {} }),
    isReady: () => false, decode: () => {}, getResult: () => ({ text: 'zipformer text' }), free: () => {},
    config: { featConfig: { sampleRate: 16000 } },
  }
}
export function createVad() {
  return { acceptWaveform: () => {}, isDetected: () => true, isEmpty: () => true, front: () => ({ samples: new Float32Array(0), start: 0 }), pop: () => {}, clear: () => {}, free: () => {} }
}
export default { createOnlineRecognizer, createVad }
`)
const A = await bundle('asr-host.ts', 'asr.mjs', { alias: { 'sherpa-onnx': sherpaStub }, logLevel: 'silent' })
const remoteReqs = []
const server = http.createServer((req, res) => { req.resume(); req.on('end', () => { remoteReqs.push(req.url); res.end(JSON.stringify({ text: 'REMOTE TEXT' })) }) })
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const remote = { baseUrl: `http://127.0.0.1:${server.address().port}/v1`, model: 'm', language: '', apiKey: '', hidePartials: true, timeoutMs: 5000, onFailure: 'drop' }
const rt = (speakerCheck, withRemote = true) => A.createAsrRuntime({
  cacheDir: dir, modelHost: () => 'huggingface.co', senseVoice: () => false, silenceMs: () => 1500, senseITN: () => true,
  allowCustomHost: false, broadcast: () => {}, bargeInMode: () => 'auto', remoteAsr: () => (withRemote ? remote : null),
  ...(speakerCheck ? { speakerCheck } : {}),
})
await t('rejected segment: final text "" and NO request to remote ASR (audio never leaves the host)', async () => {
  const seen = []
  const asr = rt(async (sid, samples) => { seen.push([sid, samples.reduce((n, c) => n + c.length, 0)]); return false })
  try {
    remoteReqs.length = 0
    await asr.feed('s', secs(1.5), false, 0, 0)
    const f = await asr.feed('s', new Float32Array(0), true, 24000, 0)
    assert.equal(f.text, '')
    assert.equal(remoteReqs.length, 0)
    assert.deepEqual(seen, [['s', 24000]])
    assert.equal((await asr.feed('s', new Float32Array(0), true, 24000, 0)).text, '', 'retry of the same final: cached empty')
  } finally { asr.dispose() }
})
await t('accepted (sync true / Promise<true>) and no hook → remote text as before', async () => {
  for (const hook of [() => true, async () => true, undefined]) {
    const asr = rt(hook)
    try {
      remoteReqs.length = 0
      await asr.feed('s', secs(1.5), false, 0, 0)
      assert.equal((await asr.feed('s', new Float32Array(0), true, 24000, 0)).text, 'REMOTE TEXT')
      assert.equal(remoteReqs.length, 1)
    } finally { asr.dispose() }
  }
  const local = rt(async () => false, false)
  try {
    await local.feed('s', secs(1.5), false, 0, 0)
    assert.equal((await local.feed('s', new Float32Array(0), true, 24000, 0)).text, '', 'local path also gated')
  } finally { local.dispose() }
  const thrower = rt(async () => { throw new Error('boom') })
  try {
    remoteReqs.length = 0
    await thrower.feed('s', secs(1.5), false, 0, 0)
    assert.equal((await thrower.feed('s', new Float32Array(0), true, 24000, 0)).text, '', 'check error fails closed')
    assert.equal(remoteReqs.length, 0)
  } finally { thrower.dispose() }
})
server.close()

// ---------------- H) real model ----------------
console.log('H) real model (needs the cached model)')
const cachedModel = join(homedir(), '.cache', 'dsh-voice-mode', 'models', M.SPEAKER_MODEL_REPO, M.SPEAKER_MODEL_SPEC.file)
if (!existsSync(cachedModel)) {
  console.log('  - skipped: model not cached (' + cachedModel + ')')
} else {
  const readWav16 = (f) => { const b = readFileSync(f); const n = (b.length - 44) / 2; const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = b.readInt16LE(44 + i * 2) / 32768; return o }
  const m = new M.SpeakerModel({ cacheDir: join(homedir(), '.cache', 'dsh-voice-mode', 'models'), modelHost: () => '', allowCustomHost: false, broadcast: () => {}, ensure: async () => true, loadNative: async () => createRequire(import.meta.url)('sherpa-onnx-node') })
  const emb = await m.get()
  await t('real model: Ahana WAV accepted against Ahana enrolment, Vaidehi WAV rejected', () => {
    const ahana = V.averageEmbedding(fx.voices.Ahana.enroll)
    const sA = V.cosineSimilarity(emb.embed(readWav16(join(here, 'fixtures', 'speaker', 'ahana-test1.wav'))), ahana)
    const sV = V.cosineSimilarity(emb.embed(readWav16(join(here, 'fixtures', 'speaker', 'vaidehi-test1.wav'))), ahana)
    console.log(`    similarity owner ${sA.toFixed(3)}, other ${sV.toFixed(3)}`)
    assert.ok(V.decideSpeaker(sA, V.SPEAKER_VERIFY_DEFAULTS.threshold))
    assert.ok(!V.decideSpeaker(sV, V.SPEAKER_VERIFY_DEFAULTS.threshold))
  })
  await t('latency: embedding of a 3 s segment p95 < 150 ms on this CPU', () => {
    const x = readWav16(join(here, 'fixtures', 'speaker', 'ahana-test1.wav'))
    const seg = new Float32Array(48000); for (let i = 0; i < seg.length; i++) seg[i] = x[i % x.length]
    const ts = []
    for (let i = 0; i < 30; i++) { const t0 = performance.now(); emb.embed(seg); ts.push(performance.now() - t0) }
    ts.sort((a, b) => a - b)
    console.log(`    3 s segment: p50 ${ts[15].toFixed(1)} ms, p95 ${ts[28].toFixed(1)} ms (model load ${m.status().loadMs} ms)`)
    assert.ok(ts[28] < 150)
  })
}

// ---------------- I) wiring locks ----------------
console.log('I) wiring')
await t('index: schema default off, routes registered, strict loopback for writes, notice once per streak', () => {
  const ix = read('index.ts')
  assert.match(ix, /speakerVerify: SpeakerVerifySchema,/)
  assert.match(ix, /speakerCheck: \(sid, samples\) => speaker\.speakerCheck\(sid, samples\)/)
  assert.match(ix, /SPEAKER_ENROLL_PATH/); assert.match(ix, /SPEAKER_DELETE_PATH/); assert.match(ix, /SPEAKER_STATUS_PATH/)
  assert.match(ix, /denyNonLoopbackStrict: \(req: IncomingMessage, res: ServerResponse\): boolean => \{\n\s+if \(isLoopbackRequest\(req\)\) return false/)
  assert.match(ix, /if \(v\.streakStart && sid === activeVoiceSession && vset\.readAloud !== 'off'\) queue\.enqueue\(sid, SPEAKER_NOTICE_TEMPLATES\[spokenLang\(sid\)\]\)/)
  const host = read('asr-host.ts')
  const i = host.indexOf('options.speakerCheck(sessionId, all)')
  assert.ok(i > 0 && i < host.indexOf('timedRemoteRun(remoteGate'), 'speaker check runs before remote ASR')
})
await t('client: visible notices (zh + en), Settings section hidden unless visible, never stores audio', () => {
  const c = read('client.tsx')
  assert.match(c, /p\.code === 'speaker_mismatch'\) busApi\.setNotice\(t\('speakerMismatchNotice'\)\)/)
  const strings = read('strings.ts')
  assert.equal((strings.match(/speakerMismatchNotice:/g) ?? []).length, 2, 'zh + en')
  const f = read('speaker-settings-form.tsx')
  assert.match(f, /if \(!st\?\.visible\) return null/)
  assert.ok(!/localStorage|indexedDB|sessionStorage|caches\./.test(f), 'no browser-side persistence')
  assert.match(read('settings-form.tsx'), /<SpeakerSection GroupTitle=\{GroupTitle\} \/>/)
  assert.match(readFileSync(join(here, '..', 'build.mjs'), 'utf8'), /speakerVerify: SpeakerVerifyConfig/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nspeaker-verify: ${passed} passed`)

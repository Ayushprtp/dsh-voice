/**
 * Maya patch P0-1: remote ASR failure policy. A real local HTTP server plays the ASR endpoint.
 * Covers: success, 500, timeout, connection refused, empty text, slow response cancelled by barge-in,
 * failure streaks (notice once), redirect refusal, URL rules, and the asr-host/index/client wiring.
 * Run: node test/remote-asr.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-remote-asr-'))
const out = join(dir, 'remote-asr.mjs')
await build({ entryPoints: [new URL('../src/remote-asr.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { remoteTranscribe, RemoteAsrGate, transcriptionsUrl, encodeWav16k } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

// --- mock ASR server: behaviour chosen by path prefix ---
const seen = []
const server = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    const body = Buffer.concat(chunks)
    seen.push({ url: req.url, auth: req.headers.authorization ?? null, ctype: req.headers['content-type'] ?? '', size: body.length, hasWav: body.includes(Buffer.from('RIFF')) && body.includes(Buffer.from('WAVE')) })
    const mode = req.url.split('/')[1]
    if (mode === 'ok') return res.end(JSON.stringify({ text: '  नमस्ते, Splitwise check करो  ' }))
    if (mode === 'empty') return res.end(JSON.stringify({ text: '   ' }))
    if (mode === 'err500') { res.statusCode = 500; return res.end('boom') }
    if (mode === 'redirect') { res.statusCode = 302; res.setHeader('location', 'http://example.com/'); return res.end() }
    if (mode === 'slow') return setTimeout(() => { try { res.end(JSON.stringify({ text: 'late' })) } catch {} }, 3000)
    res.statusCode = 404; res.end()
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port
const base = (mode) => `http://127.0.0.1:${port}/${mode}/v1`
const opts = (mode, extra = {}) => ({ baseUrl: base(mode), model: 'maya-transcribe', language: '', apiKey: '', hidePartials: true, timeoutMs: 1500, onFailure: 'drop', ...extra })
const speech = [new Float32Array(16000).map((_, i) => Math.sin(i / 10) * 0.3)] // 1 s of audio

await t('success: WAV multipart posted to {base}/audio/transcriptions, text trimmed, Bearer only when set', async () => {
  seen.length = 0
  assert.equal(await remoteTranscribe(speech, opts('ok')), 'नमस्ते, Splitwise check करो')
  assert.equal(seen[0].url, '/ok/v1/audio/transcriptions')
  assert.ok(seen[0].ctype.startsWith('multipart/form-data') && seen[0].hasWav)
  assert.equal(seen[0].auth, null)
  await remoteTranscribe(speech, opts('ok', { apiKey: 'sk-test' }))
  assert.equal(seen[1].auth, 'Bearer sk-test')
})

await t('empty / whitespace result = no speech ("" , not an error)', async () => {
  assert.equal(await remoteTranscribe(speech, opts('empty')), '')
  assert.equal(await remoteTranscribe([new Float32Array(800)], opts('ok')), '') // <100 ms: not even sent
})

await t('HTTP 500 throws', async () => {
  await assert.rejects(remoteTranscribe(speech, opts('err500')), /HTTP 500/)
})

await t('timeout throws', async () => {
  const t0 = Date.now()
  await assert.rejects(remoteTranscribe(speech, opts('slow', { timeoutMs: 1000 })))
  assert.ok(Date.now() - t0 < 2500)
})

await t('connection refused throws', async () => {
  await assert.rejects(remoteTranscribe(speech, opts('ok', { baseUrl: 'http://127.0.0.1:9/v1' })))
})

await t('redirects are refused (audio never bounces to another host)', async () => {
  await assert.rejects(remoteTranscribe(speech, opts('redirect')))
})

await t('URL rules: http(s) only, no credentials, idempotent suffix', () => {
  assert.equal(transcriptionsUrl('http://h:8201/v1/').href, 'http://h:8201/v1/audio/transcriptions')
  assert.equal(transcriptionsUrl('http://h:8201/v1/audio/transcriptions').href, 'http://h:8201/v1/audio/transcriptions')
  assert.throws(() => transcriptionsUrl('file:///etc/passwd'))
  assert.throws(() => transcriptionsUrl('http://user:pw@h/v1'))
})

await t('gate: failure streak → streakStart only on the first failure; a success resets it', async () => {
  const g = new RemoteAsrGate()
  const a = await g.run('s', speech, opts('err500'))
  const b = await g.run('s', speech, opts('err500'))
  assert.equal(a.status, 'failed'); assert.equal(a.streakStart, true)
  assert.equal(b.status, 'failed'); assert.equal(b.streakStart, false)
  assert.deepEqual(await g.run('s', speech, opts('empty')), { status: 'ok', text: '' })
  const c = await g.run('s', speech, opts('err500'))
  assert.equal(c.streakStart, true)
  const other = await g.run('other', speech, opts('err500'))
  assert.equal(other.streakStart, true) // streaks are per session
})

await t('gate: slow response cancelled by barge-in → aborted (not a failure), promptly', async () => {
  const g = new RemoteAsrGate()
  const t0 = Date.now()
  const p = g.run('s', speech, opts('slow', { timeoutMs: 10000 }))
  setTimeout(() => g.abort('s'), 100)
  assert.deepEqual(await p, { status: 'aborted' })
  assert.ok(Date.now() - t0 < 1500)
  const next = await g.run('s', speech, opts('err500'))
  assert.equal(next.streakStart, true) // the abort did not start a streak
})

await t('WAV encoder: 16-bit mono header + clamping', () => {
  const w = encodeWav16k([new Float32Array([2, -2, 0])])
  assert.equal(w.toString('ascii', 0, 4), 'RIFF'); assert.equal(w.readUInt16LE(22), 1); assert.equal(w.readUInt32LE(24), 16000)
  assert.equal(w.readInt16LE(44), 32767); assert.equal(w.readInt16LE(46), -32768); assert.equal(w.readInt16LE(48), 0)
})

await t('wiring: asr-host drops on failure (never zipformer text), aborts on reset/dispose; unchanged when baseUrl empty', () => {
  const src = readFileSync(new URL('../src/asr-host.ts', import.meta.url), 'utf8')
  assert.match(src, /timedRemoteRun\(remoteGate, sessionId, all, remote, /) // P1-5: same gate call, passively timed
  assert.match(src, /return remote\.onFailure === 'local' \? null : REMOTE_EMPTY/)
  assert.match(src, /if \(sense === REMOTE_EMPTY\) return ''/)
  assert.match(src, /reset: \(sessionId\) => \{\n\s*remoteGate\.abort\(sessionId\)/)
  assert.match(src, /remoteGate\.dispose\(\)/)
  assert.match(src, /return r && r\.baseUrl\.trim\(\) \? r : null/) // empty baseUrl → original path
  const idx = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(idx, /onFailure: z\.union\(\[z\.const\('drop'\), z\.const\('local'\)\]\)\.default\('drop'\)/)
  assert.match(idx, /if \(streakStart && notice && sid === activeVoiceSession && vset\.readAloud !== 'off'\) queue\.enqueue\(sid, notice\)/)
  const cli = readFileSync(new URL('../src/client.tsx', import.meta.url), 'utf8')
  assert.match(cli, /p\.code === 'remote_asr_unavailable'[\s\S]{0,80}setNotice\(t\('remoteAsrUnavailableNotice'\)\)/)
})

server.close()
rmSync(dir, { recursive: true, force: true })
console.log(`\nremote-asr：${passed} 项通过`)

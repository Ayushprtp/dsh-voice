/**
 * Maya patch A5: voice audit log — JSONL format, permissions, retention, redaction, rule 2, read route.
 * esbuild compiles the real src/voice-audit.ts and src/voice-guard-route.ts (with the real redactSecrets).
 * Run: node test/voice-audit.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const tmp = mkdtempSync(join(tmpdir(), 'dshvm-audit-'))
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
const entry = join(tmp, 'entry.ts')
writeFileSync(entry, `export * from ${JSON.stringify(src('voice-audit.ts'))}\nexport * from ${JSON.stringify(src('voice-guard-route.ts'))}\n`)
const out = join(tmp, 'audit.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { VoiceAuditLog, voiceAuditOn, auditDay, sanitizeAuditEntry, VOICE_AUDIT_DEFAULTS, VOICE_AUDIT_DIR, voiceAuditHandler } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 18, 10, 0, 0)
const mk = (sub, over = {}) =>
  new VoiceAuditLog({ dir: join(tmp, sub, VOICE_AUDIT_DIR), config: () => ({ enabled: true, retentionDays: 14 }), remoteAsrOn: () => false, now: () => NOW, ...over })
const mode = (p) => statSync(p).mode & 0o777

await t('defaults: auto, 14 days; auto = on only with remote ASR (rule 2)', () => {
  assert.deepEqual(VOICE_AUDIT_DEFAULTS, { enabled: 'auto', retentionDays: 14 })
  assert.equal(voiceAuditOn(VOICE_AUDIT_DEFAULTS, false), false)
  assert.equal(voiceAuditOn(VOICE_AUDIT_DEFAULTS, true), true)
  assert.equal(voiceAuditOn({ enabled: false }, true), false)
  assert.equal(voiceAuditOn({ enabled: true }, false), true)
  assert.equal(voiceAuditOn(undefined, false), false)
})

await t('rule 2: off → record() writes nothing and creates no directory', async () => {
  const log = mk('off', { config: () => VOICE_AUDIT_DEFAULTS, remoteAsrOn: () => false })
  log.record({ t: NOW, sessionId: 's', heard: 'delete x', sent: null, action: 'held' })
  await log.flush()
  assert.equal(existsSync(log.dir), false)
  assert.deepEqual(await log.read(14), [])
})

await t('JSONL format: one file per UTC day, one JSON object per line, exact entry shape', async () => {
  const log = mk('fmt')
  log.record({ t: NOW, sessionId: 'sess-1', heard: 'database mita do', sent: null, action: 'held', policy: 'strict:risky', reason: 'matched: mita*' })
  log.record({ t: NOW + 1000, sessionId: 'sess-1', heard: 'database mita do', sent: 'database mita do', action: 'confirmed', policy: 'on-screen', reason: 'send clicked on screen' })
  log.record({ t: NOW + 2000, sessionId: 'sess-1', heard: 'kya hua', sent: null, action: 'status-answered' })
  log.record({ t: NOW + 3000, sessionId: 'sess-1', heard: '', sent: null, action: 'dropped', reason: 'remote ASR failed (P0-1 drop)' })
  await log.flush()
  assert.deepEqual(readdirSync(log.dir), ['2026-12-18.jsonl'])
  const lines = readFileSync(join(log.dir, '2026-12-18.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(lines.length, 4)
  assert.deepEqual(lines[0], { t: NOW, sessionId: 'sess-1', heard: 'database mita do', sent: null, action: 'held', policy: 'strict:risky', reason: 'matched: mita*' })
  assert.deepEqual(lines.map((l) => l.action), ['held', 'confirmed', 'status-answered', 'dropped'])
  assert.equal(auditDay(NOW), '2026-12-18')
})

await t('permissions: directory 0700, files 0600 (even with a permissive umask)', async () => {
  const old = process.umask(0)
  try {
    const log = mk('perm')
    log.record({ t: NOW, sessionId: 's', heard: 'x', sent: 'x', action: 'sent' })
    await log.flush()
    if (process.platform !== 'win32') {
      assert.equal(mode(log.dir), 0o700)
      assert.equal(mode(join(log.dir, '2026-12-18.jsonl')), 0o600)
    }
  } finally {
    process.umask(old)
  }
})

await t('redaction + no audio: secrets masked, unknown fields (audio, pcm) dropped, long text cut', async () => {
  const log = mk('redact')
  log.record({
    t: NOW, sessionId: 's', heard: 'use key sk-proj-ABCDEFGHIJKLMNOP and Bearer abcdefghijklmnop', sent: 'api_key=SECRET12345', action: 'sent',
    audio: 'UklGRgAAAABXQVZF', pcm: [1, 2, 3],
  })
  log.record({ t: NOW, sessionId: 's', heard: 'a'.repeat(5000), sent: null, action: 'held' })
  await log.flush()
  const text = readFileSync(join(log.dir, '2026-12-18.jsonl'), 'utf8')
  assert.doesNotMatch(text, /ABCDEFGHIJKLMNOP|abcdefghijklmnop|SECRET12345/)
  assert.match(text, /<redacted>/)
  assert.doesNotMatch(text, /audio|pcm|UklGR/)
  const [a, b] = text.trim().split('\n').map((l) => JSON.parse(l))
  assert.deepEqual(Object.keys(a).sort(), ['action', 'heard', 'sent', 'sessionId', 't'])
  assert.ok(b.heard.length <= 2001)
  // unknown action is normalised, never written verbatim
  assert.equal(sanitizeAuditEntry({ t: 1, sessionId: 's', heard: '', sent: null, action: 'approve' }).action, 'control')
})

await t('retention: prune deletes day files older than retentionDays on start and daily; other files kept', async () => {
  let now = NOW
  const log = mk('ret', { now: () => now, config: () => ({ enabled: true, retentionDays: 3 }) })
  mkdirSync(log.dir, { recursive: true })
  for (const d of [0, 1, 2, 3, 10]) writeFileSync(join(log.dir, `${auditDay(NOW - d * DAY)}.jsonl`), '{}\n')
  writeFileSync(join(log.dir, 'notes.txt'), 'keep')
  log.maybePrune() // start
  await log.flush()
  assert.deepEqual(readdirSync(log.dir).sort(), ['2026-12-16.jsonl', '2026-12-17.jsonl', '2026-12-18.jsonl', 'notes.txt'])
  log.maybePrune() // same day: no second scan needed
  now = NOW + DAY // next day: the oldest kept file ages out
  log.maybePrune()
  await log.flush()
  assert.deepEqual(readdirSync(log.dir).sort(), ['2026-12-17.jsonl', '2026-12-18.jsonl', 'notes.txt'])
  assert.equal(mk('r2', { config: () => ({ enabled: true, retentionDays: 0 }) }).retentionDays(), 14) // invalid → default
})

await t('read(days): newest first, bounded by days and retention, broken lines skipped', async () => {
  const log = mk('read')
  mkdirSync(log.dir, { recursive: true })
  writeFileSync(join(log.dir, `${auditDay(NOW - DAY)}.jsonl`), JSON.stringify({ t: NOW - DAY, sessionId: 's', heard: 'old', sent: 'old', action: 'sent' }) + '\nnot json\n')
  log.record({ t: NOW, sessionId: 's', heard: 'new', sent: null, action: 'held' })
  await log.flush()
  assert.deepEqual((await log.read(1)).map((e) => e.heard), ['new'])
  assert.deepEqual((await log.read(2)).map((e) => e.heard), ['new', 'old'])
  assert.deepEqual((await log.read(999)).map((e) => e.heard), ['new', 'old'])
})

await t('route GET /voice-audit: GET only, guards, off → empty list, on → entries', async () => {
  const log = mk('route')
  log.record({ t: NOW, sessionId: 's', heard: 'x', sent: 'x', action: 'sent' })
  await log.flush()
  const respond = (res, status, payload) => { res.status = status; res.payload = payload; res.done?.() }
  const deps = (over = {}) => ({ denyNonLoopback: () => false, denyCrossOrigin: () => false, allow: () => true, respond, enabled: () => true, retentionDays: () => 14, read: (d) => log.read(d), ...over })
  const call = (h, method = 'GET', url = '/voice-mode/voice-audit?days=3') =>
    new Promise((resolve) => {
      const res = { headers: {}, setHeader(k, v) { this.headers[k] = v }, done: () => resolve(res) }
      h({ method, url, headers: {} }, res)
    })
  assert.equal((await call(voiceAuditHandler(deps()), 'POST')).status, 405)
  let denied = 0
  const h2 = voiceAuditHandler(deps({ denyNonLoopback: (_q, res) => { denied++; respond(res, 403, {}); return true } }))
  assert.equal((await call(h2)).status, 403)
  assert.equal(denied, 1)
  assert.equal((await call(voiceAuditHandler(deps({ allow: () => false })))).status, 429)
  const off = await call(voiceAuditHandler(deps({ enabled: () => false })))
  assert.deepEqual(off.payload, { enabled: false, retentionDays: 14, entries: [] })
  const on = await call(voiceAuditHandler(deps()))
  assert.equal(on.payload.enabled, true)
  assert.deepEqual(on.payload.entries.map((e) => e.action), ['sent'])
})

await t('wiring: decisions from policy, P0-1 drop and P2-9 status answers are recorded; settings flag gated', () => {
  const host = readFileSync(src('index.ts'), 'utf8')
  assert.match(host, /dir: join\(dirname\(settingsFile\), VOICE_AUDIT_DIR\)/)
  assert.match(host, /voiceAudit\.record\(\{ t: Date\.now\(\), sessionId: sid, heard: '', sent: null, action: 'dropped', reason: 'remote ASR failed \(P0-1 drop\)' \}\)/)
  assert.match(host, /if \(handled\) voiceAudit\.record\(\{ t: Date\.now\(\), sessionId: sid, heard: text, sent: null, action: 'status-answered' \}\)/)
  assert.match(host, /audit: voiceAudit,/)
  assert.match(host, /\.\.\.\(voiceAudit\.enabled\(\) \? \{ voiceAudit: true \} : \{\}\)/)
  assert.match(host, /voiceAudit\.maybePrune\(\)\n\s*const voiceAuditPrune = setInterval/)
  assert.equal(VOICE_AUDIT_DIR, 'voice-audit')
})

rmSync(tmp, { recursive: true, force: true })
console.log(`\nvoice-audit：${passed} 项通过`)

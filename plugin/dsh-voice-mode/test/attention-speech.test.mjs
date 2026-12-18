/**
 * Maya patch P0-2: approvals/questions are ANNOUNCED by voice, never decided.
 * esbuild compiles the real src/attention-speech.ts; wiring checks read src/index.ts.
 * Run: node test/attention-speech.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-attention-'))
const out = join(dir, 'attention.mjs')
await build({ entryPoints: [new URL('../src/attention-speech.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { AttentionAnnouncer, combineNarrators, ATTENTION_DEFAULTS } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const mk = (cfg = { enabled: true }, autoOn = () => false) => {
  const lines = []; const paused = []
  const sink = { enqueue: (sid, text) => lines.push([sid, text]) }
  const progress = { pauseStill: (sid) => paused.push(sid) }
  return { lines, paused, a: new AttentionAnnouncer(sink, progress, () => cfg, autoOn) }
}
const asked = (id, toolName) => ({ type: 'approval/asked', data: { id, toolName } })

await t('approval request → exactly one spoken line, still-working timer paused, no decision API', () => {
  const { lines, paused, a } = mk()
  a.onSessionEvent('s', asked('ap1', 'mcp__gmail__send_email'), () => true)
  a.onSessionEvent('s', asked('ap1', 'mcp__gmail__send_email'), () => true) // same request replayed
  assert.deepEqual(lines, [['s', 'Screen pe approval chahiye: gmail send email.']])
  assert.deepEqual(paused, ['s']) // the replay is ignored entirely
  // the announcer has no way to answer: no method returns an outcome and nothing outside sink/progress is called
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(a))
  for (const m of methods) assert.ok(!/approve|deny|decide|answer|outcome|respond/i.test(m), m)
})

await t('approval/decided and other events are ignored (voice never acts on decisions)', () => {
  const { lines, a } = mk()
  a.onSessionEvent('s', { type: 'approval/decided', data: { id: 'ap1', outcome: 'allowed-once' } }, () => true)
  a.onSessionEvent('s', { type: 'user/message', data: { text: 'haan' } }, () => true)
  assert.equal(lines.length, 0)
})

await t('muted / read-aloud off → no speech but timer still paused; new approval id speaks again', () => {
  const { lines, paused, a } = mk()
  a.onSessionEvent('s', asked('ap1', 'shell'), () => false)
  assert.equal(lines.length, 0); assert.deepEqual(paused, ['s'])
  a.onSessionEvent('s', asked('ap2', 'shell'), () => true)
  assert.equal(lines.length, 1)
})

await t("rule 1: enabled 'auto' is silent unless remote ASR is configured; false is always silent", () => {
  const off = mk({ enabled: 'auto' }, () => false)
  off.a.onSessionEvent('s', asked('x', 'shell'), () => true)
  assert.equal(off.lines.length, 0)
  const on = mk({ enabled: 'auto' }, () => true)
  on.a.onSessionEvent('s', asked('x', 'shell'), () => true)
  assert.equal(on.lines.length, 1)
  const never = mk({ enabled: false }, () => true)
  never.a.onSessionEvent('s', asked('x', 'shell'), () => true)
  assert.equal(never.lines.length, 0)
  assert.equal(ATTENTION_DEFAULTS.enabled, 'auto')
})

await t('ask_user_question tool → one question notice per step, progress line suppressed', () => {
  const { lines, a } = mk()
  const progressCalls = []
  const narrator = combineNarrators(a, { onStepStart: () => {}, onToolCall: (sid, name) => progressCalls.push(name) })
  narrator.onToolCall('s', 'ask_user_question', () => true)
  narrator.onToolCall('s', 'ask_user_question', () => true) // argument deltas
  narrator.onToolCall('s', 'web_search', () => true)
  assert.deepEqual(lines.map((l) => l[1]), ['Screen pe ek sawaal hai, jawab wahin dijiye.'])
  assert.deepEqual(progressCalls, ['web_search'])
  narrator.onStepStart('s')
  narrator.onToolCall('s', 'ask_user_question', () => true)
  assert.equal(lines.length, 2)
})

await t('wiring: observes only session/event + the tapped stream; never registers approval/question answerers', () => {
  const src = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(src, /ctx\.on\('session\/event', \(session, event\) => \{/)
  assert.match(src, /attention\.onSessionEvent\(sid, event,/)
  assert.match(src, /const narrator = combineNarrators\(attention, progress\)/)
  assert.doesNotMatch(src, /ctx\.on\(\s*'approval\/request'/)
  assert.doesNotMatch(src, /ctx\.on\(\s*'user-questions\/request'/)
  assert.equal((src.match(/attention\.onTurnEnd\(agent\.id\)/g) || []).length, 2)
  const mod = readFileSync(new URL('../src/attention-speech.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(mod, /ctx\.on\(|waterfall\(/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nattention-speech：${passed} 项通过`)

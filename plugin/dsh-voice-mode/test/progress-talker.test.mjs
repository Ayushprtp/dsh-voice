/**
 * Maya patch C3: talker one-liners about fresh tool results — rate-limited through the progress budget,
 * never spoken over or after the answer, aborted at turn end / barge-in, off by default.
 * Run: node test/progress-talker.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-ptalker-'))
const entry = join(dir, 'entry.ts')
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
writeFileSync(entry, `export * from ${JSON.stringify(src('progress-talker.ts'))}\nexport * from ${JSON.stringify(src('progress-speech.ts'))}\n`)
const out = join(dir, 'pt.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { ProgressTalker, ProgressSpeaker, PROGRESS_DEFAULTS } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function make({ enabled = true, reply = async () => 'Teen campaigns mein leads kam hain.', budget = () => true } = {}) {
  const spoken = []
  const calls = []
  const pt = new ProgressTalker({
    talk: async (system, user, opts) => {
      calls.push({ system, user, opts })
      return reply(system, user, opts)
    },
    enabled: () => enabled,
    sink: { enqueue: (sid, text) => spoken.push(text) },
    reserve: budget,
    language: () => 'hinglish',
  })
  return { pt, spoken, calls }
}

await t('fresh tool results → one talker line; same results again → no second call', async () => {
  const { pt, spoken, calls } = make()
  pt.onStep('s', ['rows: 3 campaigns low'], () => true)
  await sleep(5)
  assert.deepEqual(spoken, ['Teen campaigns mein leads kam hain.'])
  pt.onStep('s', ['rows: 3 campaigns low'], () => true)
  await sleep(5)
  assert.equal(calls.length, 1)
  assert.match(calls[0].system, /Hinglish/)
  assert.ok(calls[0].opts.maxTokens <= 60 && calls[0].opts.timeoutMs <= 2500)
})

await t('never over or after the answer: text of the step aborts the pending summary; late reply dropped', async () => {
  let resolve
  const { pt, spoken, calls } = make({ reply: () => new Promise((r) => { resolve = r }) })
  pt.onStep('s', ['result A'], () => true)
  pt.onText('s')
  assert.equal(calls[0].opts.signal.aborted, true)
  resolve('late line')
  await sleep(5)
  assert.deepEqual(spoken, [])
})

await t('turn end and barge-in (cancel) abort; disabled = no call at all', async () => {
  const a = make({ reply: () => new Promise((r) => setTimeout(() => r('x'), 20)) })
  a.pt.onStep('s', ['r1'], () => true)
  a.pt.onTurnEnd('s')
  const b = make({ reply: () => new Promise((r) => setTimeout(() => r('x'), 20)) })
  b.pt.onStep('s', ['r1'], () => true)
  b.pt.cancel('s')
  await sleep(40)
  assert.deepEqual([a.spoken, b.spoken], [[], []])
  const c = make({ enabled: false })
  c.pt.onStep('s', ['r1'], () => true)
  assert.equal(c.calls.length, 0)
})

await t('budget: shares minGapMs / maxPerTurn with ProgressSpeaker.reserve; canSpeak false = silent', async () => {
  let now = 0
  const speaker = new ProgressSpeaker({ enqueue() {} }, () => ({ enabled: true, minGapMs: 1000, maxPerTurn: 2 }), () => now, () => true)
  assert.equal(speaker.reserve('s'), true)
  assert.equal(speaker.reserve('s'), false, 'minGapMs')
  now = 2000
  assert.equal(speaker.reserve('s'), true)
  now = 5000
  assert.equal(speaker.reserve('s'), false, 'maxPerTurn')
  speaker.onTurnEnd('s')
  assert.equal(speaker.reserve('s'), true, 'new turn, new budget')
  const { pt, spoken } = make({ budget: () => false })
  pt.onStep('s', ['r'], () => true)
  await sleep(5)
  assert.deepEqual(spoken, [])
  const m = make()
  m.pt.onStep('s', ['r'], () => false)
  await sleep(5)
  assert.deepEqual(m.spoken, [])
  assert.equal(PROGRESS_DEFAULTS.useTalker, false, 'off by default')
})

await t('wiring: host feeds onStep at stream start, onText on text-delta, turn end, gated by useTalker', () => {
  const host = readFileSync(src('index.ts'), 'utf8')
  assert.match(host, /if \(progressTalker\.enabled\(\)\) \{\s*\/\/ Maya patch C3/)
  assert.match(host, /if \(c\.type === 'text-delta'\) progressTalker\.onText\(sessionId\)/)
  assert.equal((host.match(/progressTalker\.onTurnEnd\(agent\.id\)/g) || []).length, 2)
  assert.match(host, /return on && p\?\.useTalker === true/)
  assert.match(host, /reserve: \(sid\) => progress\.reserve\(sid\)/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nprogress-talker：${passed} 项通过`)

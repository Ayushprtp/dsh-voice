/**
 * Maya patch P2-10: one spoken outcome line at the end of a long turn, before the answer.
 * esbuild compiles the real src/turn-summary.ts + src/turn-tracker.ts; wiring checks read src/index.ts.
 * Run: node test/turn-summary.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-summary-'))
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
const entry = join(dir, 'entry.ts')
writeFileSync(entry, `export * from ${JSON.stringify(src('turn-summary.ts'))}\nexport * from ${JSON.stringify(src('turn-tracker.ts'))}\n`)
const out = join(dir, 'summary.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { TurnSummarizer, TurnTracker, isLongTurn, buildTurnSummary, TURN_SUMMARY_DEFAULTS } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

/** A session with a clock, tracker, summarizer and a spoken-line log. */
const mk = (cfg = { enabled: true }, { autoOn = () => false, talk, talkTimeoutMs } = {}) => {
  const clock = { now: 0 }
  const tracker = new TurnTracker(() => clock.now)
  const s = new TurnSummarizer({ tracker, config: () => cfg, autoOn, talk, talkTimeoutMs: talkTimeoutMs && (() => talkTimeoutMs), now: () => clock.now })
  const spoken = []
  const enqueue = (text) => spoken.push(text)
  const step = (userText) => {
    tracker.onStreamStart('s', userText ? [{ role: 'user', content: [{ type: 'text', text: userText }] }] : undefined)
    return s.beginStep('s', enqueue)
  }
  const tool = (gate, id, name = 'web_search') => {
    const c = { type: 'tool-call-delta', id, name }
    tracker.onToolCall('s', id, name)
    gate.chunk(c)
  }
  return { clock, tracker, s, spoken, step, tool }
}
const snap = (startedAt, nTools, steps = 2) => ({ startedAt, steps, tools: Array.from({ length: nTools }, (_, i) => ({ id: `c${i}`, name: 'x', startedAt, endedAt: startedAt })), current: null, lastToolResults: [], lastUserText: '' })

await t('threshold: long by duration OR by tool count; 0 disables a criterion', () => {
  const cfg = { minDurationMs: 20000, minTools: 3 }
  assert.equal(isLongTurn(snap(0, 0), 20000, cfg), true)
  assert.equal(isLongTurn(snap(0, 3), 1000, cfg), true)
  assert.equal(isLongTurn(snap(0, 2), 19999, cfg), false)
  assert.equal(isLongTurn(snap(0, 5), 1000, { minDurationMs: 20000, minTools: 0 }), false)
  assert.equal(isLongTurn(snap(0, 0), 99999, { minDurationMs: 0, minTools: 3 }), false)
  assert.equal(TURN_SUMMARY_DEFAULTS.minDurationMs, 20000)
  assert.equal(TURN_SUMMARY_DEFAULTS.minTools, 3)
})

await t('template: Hinglish and English, singular tool, no tools', () => {
  assert.equal(buildTurnSummary(snap(0, 3), 42000, 'hinglish'), 'Ho gaya: 3 tools chale, 42 second laga.')
  assert.equal(buildTurnSummary(snap(0, 3), 42000, 'english'), 'Done: 3 tools ran in 42 seconds.')
  assert.equal(buildTurnSummary(snap(0, 1), 65000, 'english'), 'Done: 1 tool ran in 1 minute 5 seconds.')
  assert.equal(buildTurnSummary(snap(0, 0), 25000, 'hinglish'), 'Ho gaya, 25 second laga.')
  assert.equal(buildTurnSummary(snap(0, 2), 3000, 'english', { english: { tools: '{count} done, {elapsed}.' } }), '2 done, 3 seconds.')
})

await t('ordering: on a long turn the summary is enqueued before the answer sentences (language auto from the user)', () => {
  const { clock, spoken, step, tool } = mk()
  const g1 = step('splitwise aur gmail check karo')
  tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c')
  g1.end(false)
  clock.now = 42000
  const g2 = step() // final answer step
  g2.sentence('Aapke 3 groups hain.')
  g2.sentence('Sabse bada balance 420 hai.')
  assert.deepEqual(spoken, []) // held while the step might still call a tool
  g2.chunk({ type: 'finish', reason: { kind: 'stop' } })
  g2.sentence('Bas itna hi.') // tail flush
  g2.end(false)
  assert.deepEqual(spoken, ['Ho gaya: 3 tools chale, 42 second laga.', 'Aapke 3 groups hain.', 'Sabse bada balance 420 hai.', 'Bas itna hi.'])
})

await t('a step that calls a tool releases its held text unchanged (no summary); the final step gets it once', () => {
  const { clock, spoken, step, tool } = mk({ enabled: true, language: 'english' })
  const g1 = step('check things'); tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c'); g1.end(false)
  clock.now = 30000
  const g2 = step()
  g2.sentence('Now let me look at the inbox.')
  tool(g2, 'd', 'gmail_search')
  g2.sentence('(after tool text)')
  g2.end(false)
  assert.deepEqual(spoken, ['Now let me look at the inbox.', '(after tool text)'])
  clock.now = 40000
  const g3 = step()
  g3.sentence('Here is the answer.')
  g3.end(false)
  assert.deepEqual(spoken.slice(2), ['Done: 4 tools ran in 40 seconds.', 'Here is the answer.'])
  const g4 = step() // a later step in the same turn: no second summary
  g4.sentence('PS.')
  g4.end(false)
  assert.equal(spoken.at(-1), 'PS.')
  assert.equal(spoken.filter((l) => l.startsWith('Done')).length, 1)
})

await t('hold is bounded by holdMs: long answers start with the summary without waiting for the end', () => {
  const { clock, spoken, step, tool } = mk({ enabled: true, language: 'english', holdMs: 2000 })
  const g1 = step('x'); tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c'); g1.end(false)
  clock.now = 10000
  const g2 = step()
  g2.sentence('One.')
  clock.now = 11000
  g2.chunk({ type: 'text-delta', text: '...' })
  assert.deepEqual(spoken, [])
  clock.now = 12000
  g2.chunk({ type: 'text-delta', text: '...' })
  assert.deepEqual(spoken, ['Done: 3 tools ran in 12 seconds.', 'One.'])
  g2.sentence('Two.')
  assert.deepEqual(spoken.at(-1), 'Two.') // streamed directly from now on
})

await t('short turn: no summary and sentences pass straight through in order', () => {
  const { clock, spoken, step, tool } = mk({ enabled: true, language: 'english' })
  const g1 = step('hi'); tool(g1, 'a'); g1.end(false)
  clock.now = 5000
  const g2 = step()
  g2.sentence('A.'); g2.sentence('B.')
  assert.deepEqual(spoken, ['A.', 'B.']) // enqueued immediately, nothing held
  g2.end(false)
  assert.deepEqual(spoken, ['A.', 'B.'])
})

await t('barge-in (aborted stream) drops the held sentences and says no summary', () => {
  const { clock, spoken, step, tool } = mk()
  const g1 = step('x'); tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c'); g1.end(false)
  clock.now = 30000
  const g2 = step()
  g2.sentence('Half an answer')
  g2.end(true)
  assert.deepEqual(spoken, [])
})

await t("rule 1: 'auto' without remote ASR and false are pure pass-through; onTurnEnd re-arms the next turn", () => {
  for (const [cfg, autoOn] of [[{ enabled: 'auto' }, () => false], [{ enabled: false }, () => true]]) {
    const { clock, spoken, step, tool } = mk(cfg, { autoOn })
    const g1 = step('x'); tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c'); g1.end(false)
    clock.now = 60000
    const g2 = step(); g2.sentence('A.'); g2.end(false)
    assert.deepEqual(spoken, ['A.'])
  }
  assert.equal(TURN_SUMMARY_DEFAULTS.enabled, 'auto')
  assert.equal(TURN_SUMMARY_DEFAULTS.useTalker, false)
  const { clock, spoken, step, tool, s, tracker } = mk({ enabled: 'auto', language: 'english' }, { autoOn: () => true })
  const g1 = step('x'); tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c'); g1.end(false)
  clock.now = 21000
  const g2 = step(); g2.sentence('A.'); g2.end(false)
  s.onTurnEnd('s'); tracker.onTurnEnd('s')
  const g3 = step('y'); tool(g3, 'a'); tool(g3, 'b'); tool(g3, 'c'); g3.end(false)
  clock.now = 50000
  const g4 = step(); g4.sentence('B.'); g4.end(false)
  assert.deepEqual(spoken, ['Done: 3 tools ran in 21 seconds.', 'A.', 'Done: 3 tools ran in 29 seconds.', 'B.'])
})

await t('talker: summary waits for it, turn-end signal is deferred until the lines are enqueued; timeout → template', async () => {
  let resolveTalk
  const { clock, spoken, step, tool, s } = mk({ enabled: true, language: 'english', useTalker: true }, { talk: () => new Promise((r) => { resolveTalk = r }), talkTimeoutMs: 2000 })
  const g1 = step('x'); tool(g1, 'a'); tool(g1, 'b'); tool(g1, 'c'); g1.end(false)
  clock.now = 30000
  const g2 = step(); g2.sentence('Answer.'); g2.end(false)
  const signals = []
  s.settle('s', () => signals.push('turn-end'))
  assert.deepEqual(spoken, []); assert.deepEqual(signals, [])
  resolveTalk('All three checks passed.')
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(spoken, ['All three checks passed.', 'Answer.'])
  assert.deepEqual(signals, ['turn-end'])
  // no pending summary → settle runs immediately
  const now = []; s.settle('other', () => now.push(1)); assert.deepEqual(now, [1])

  const hang = mk({ enabled: true, language: 'hinglish', useTalker: true }, { talk: () => new Promise(() => {}), talkTimeoutMs: 120 })
  const h1 = hang.step('x'); hang.tool(h1, 'a'); hang.tool(h1, 'b'); hang.tool(h1, 'c'); h1.end(false)
  hang.clock.now = 42000
  const h2 = hang.step(); h2.sentence('Jawab.'); h2.end(false)
  await new Promise((r) => setTimeout(r, 250))
  assert.deepEqual(hang.spoken, ['Ho gaya: 3 tools chale, 42 second laga.', 'Jawab.'])
})

await t('wiring: tap routes sentences through the gate only when on; turn end waits for a pending summary', () => {
  const host = readFileSync(src('index.ts'), 'utf8')
  assert.match(host, /if \(turnSummary\.enabled\(\)\) \{\s*\/\/ P2-10[^\n]*\n\s*const speakNow = vset\.readAloud !== 'off'\s*const gate = turnSummary\.beginStep\(sessionId,/)
  assert.match(host, /if \(speakNow && !readMuted\.has\(sessionId\) && turnGen\.get\(sessionId\) === gen\) queue\.enqueue\(sessionId, text\)/)
  assert.match(host, /const say = \(s: string\): void => \{\s*if \(observer\?\.sentence\) observer\.sentence\(s\)\s*else queue\.enqueue\(sessionId, s\)/)
  assert.equal((host.match(/if \(speak && !muted\(\)\) say\(s\)/g) || []).length, 2)
  assert.doesNotMatch(host, /if \(speak && !muted\(\)\) queue\.enqueue\(sessionId, s\)/)
  assert.match(host, /if \(!aborted\) flushOnce\(\)\s*observer\?\.end\?\.\(aborted\)[^\n]*\n\s*onTurn\('listening'\)/)
  assert.equal((host.match(/turnSummary\.settle\(agent\.id, \(\) => queue\.noteTurnEnd\(agent\.id\)\)/g) || []).length, 2)
  assert.equal((host.match(/queue\.noteTurnEnd\(agent\.id\)/g) || []).length, 2) // never called twice
  assert.equal((host.match(/turnSummary\.onTurnEnd\(agent\.id\)/g) || []).length, 2)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nturn-summary：${passed} 项通过`)

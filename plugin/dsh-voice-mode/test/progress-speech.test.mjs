/**
 * Maya patch: behaviour tests for spoken tool progress (src/progress-speech.ts) and its wiring in index.ts.
 * Run: node test/progress-speech.test.mjs (also listed in scripts/test-files.txt)
 * esbuild compiles the real src/progress-speech.ts (no hand-rebuilt copy); the wiring checks read src/index.ts.
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-progress-'))
const out = join(dir, 'progress.mjs')
await build({ entryPoints: [new URL('../src/progress-speech.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { ProgressSpeaker, spokenToolLabel, PROGRESS_DEFAULTS } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const mkSink = () => { const lines = []; return { lines, enqueue: (sid, text) => lines.push([sid, text]) } }

await t('label: MCP prefixes and separators become spoken words', () => {
  assert.equal(spokenToolLabel('mcp__splitwise__groups_stats'), 'splitwise groups stats')
  assert.equal(spokenToolLabel('webSearch'), 'web search')
  assert.equal(spokenToolLabel('splitwise_api_expenses_record_payment'), 'splitwise expenses record payment')
  assert.equal(spokenToolLabel('mcp__splitwise__x', { splitwise: 'Splitwise check' }), 'Splitwise check')
})

await t('start line spoken once per tool per step (argument deltas deduped)', () => {
  const sink = mkSink(); let now = 100000
  const p = new ProgressSpeaker(sink, () => ({ ...PROGRESS_DEFAULTS, enabled: true, stillAfterMs: 0 }), () => now)
  p.onStepStart('s1')
  p.onToolCall('s1', 'web_search', () => true)
  p.onToolCall('s1', 'web_search', () => true)
  assert.deepEqual(sink.lines, [['s1', 'Ek second, web search kar raha hoon.']])
  p.dispose()
})

await t('silent tools, canSpeak=false, disabled and maxPerTurn are respected', () => {
  const sink = mkSink(); let now = 0
  let cfg = { ...PROGRESS_DEFAULTS, enabled: true, stillAfterMs: 0, minGapMs: 0, maxPerTurn: 2 }
  const p = new ProgressSpeaker(sink, () => cfg, () => now)
  p.onToolCall('s', 'read_file', () => true) // silent
  p.onToolCall('s', 'grep_code', () => true) // silent
  p.onToolCall('s', 'send_email', () => false) // muted / read-aloud off
  p.onToolCall('s', 'a_tool', () => true)
  p.onToolCall('s', 'b_tool', () => true)
  p.onToolCall('s', 'c_tool', () => true) // over maxPerTurn
  assert.deepEqual(sink.lines.map((l) => l[1]), ['Ek second, a kar raha hoon.', 'Ek second, b kar raha hoon.'])
  cfg = { ...cfg, enabled: false }
  p.onTurnEnd('s')
  p.onToolCall('s', 'd_tool', () => true)
  assert.equal(sink.lines.length, 2)
  p.dispose()
})

await t('minGapMs spaces lines; a new turn resets the budget', () => {
  const sink = mkSink(); let now = 1000
  const p = new ProgressSpeaker(sink, () => ({ ...PROGRESS_DEFAULTS, enabled: true, stillAfterMs: 0, minGapMs: 5000 }), () => now)
  p.onToolCall('s', 'alpha', () => true)
  now += 1000; p.onStepStart('s'); p.onToolCall('s', 'beta', () => true) // too soon
  now += 6000; p.onStepStart('s'); p.onToolCall('s', 'gamma', () => true)
  assert.deepEqual(sink.lines.map((l) => l[1]), ['Ek second, alpha kar raha hoon.', 'Ek second, gamma kar raha hoon.'])
  p.dispose()
})

await t("rule 1: default 'auto' stays silent unless remote ASR is configured", () => {
  const sink = mkSink(); let remote = false
  const p = new ProgressSpeaker(sink, () => undefined, () => 1e9, () => remote)
  p.onToolCall('s', 'web_search', () => true)
  assert.equal(sink.lines.length, 0)
  remote = true; p.onStepStart('s')
  p.onToolCall('s', 'web_search', () => true)
  assert.equal(sink.lines.length, 1)
  p.dispose()
})

await t('pauseStill drops the pending still-working line (agent waits on the user)', async () => {
  const sink = mkSink()
  const p = new ProgressSpeaker(sink, () => ({ ...PROGRESS_DEFAULTS, enabled: true, stillAfterMs: 40, minGapMs: 0 }))
  p.onToolCall('s', 'deploy_app', () => true); p.pauseStill('s')
  await sleep(90)
  assert.equal(sink.lines.length, 1)
  p.dispose()
})

await t('still-working line fires once if the tool is slow', async () => {
  const sink = mkSink()
  const p = new ProgressSpeaker(sink, () => ({ ...PROGRESS_DEFAULTS, enabled: true, stillAfterMs: 40, minGapMs: 0 }))
  p.onToolCall('s', 'build_report', () => true)
  await sleep(90)
  assert.deepEqual(sink.lines.map((l) => l[1]), ['Ek second, build report kar raha hoon.', 'Abhi bhi build report chal raha hai, thoda ruko.'])
  p.dispose()
})

await t('still-working timer is cancelled by next step, turn end and barge-in', async () => {
  const sink = mkSink()
  const p = new ProgressSpeaker(sink, () => ({ ...PROGRESS_DEFAULTS, enabled: true, stillAfterMs: 40, minGapMs: 0 }))
  p.onToolCall('a', 'x_tool', () => true); p.onStepStart('a')
  p.onToolCall('b', 'y_tool', () => true); p.onTurnEnd('b')
  p.onToolCall('c', 'z_tool', () => true); p.cancel('c')
  await sleep(90)
  assert.equal(sink.lines.filter((l) => l[1].startsWith('Abhi bhi')).length, 0)
  p.dispose()
})

await t('wiring: index.ts hooks the speaker into stream tap, turn end, error and every queue.cancel', () => {
  const src = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.match(src, /new ProgressSpeaker\(queue, \(\) => config\.progressSpeech, Date\.now, remoteAsrOn, spokenLang\)/)
  assert.match(src, /progress\?\.onStepStart\(sessionId\)/)
  assert.match(src, /progress\?\.onToolCall\(sessionId, chunk\.name, \(\) => speak && !muted\(\)\)/)
  assert.match(src, /progress\?: ToolNarrator/)
  assert.match(src, /'agent\/turn-stopping', \(\{ agent \}\) => \{\n\s*progress\.onTurnEnd\(agent\.id\)/)
  assert.match(src, /'agent\/error', \(\{ agent \}\) => \{\n\s*progress\.onTurnEnd\(agent\.id\)/)
  const cancels = (src.match(/queue\.cancel\(sessionId\)\n\s*progress\.cancel\(sessionId\)/g) || []).length
  assert.equal(cancels, (src.match(/queue\.cancel\(sessionId\)/g) || []).length)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nprogress-speech：${passed} 项通过`)

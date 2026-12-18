/**
 * Maya patch P2-9: status questions are answered from progress state, never sent to the agent.
 * esbuild compiles the real src/status-speech.ts, src/turn-tracker.ts and src/talker.ts;
 * wiring checks read src/index.ts and src/client.tsx.
 * Run: node test/status-speech.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build, transform } from 'esbuild'
import vm from 'node:vm'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-status-'))
const entry = join(dir, 'entry.ts')
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
writeFileSync(entry, `export * from ${JSON.stringify(src('status-speech.ts'))}\nexport * from ${JSON.stringify(src('turn-tracker.ts'))}\nexport * from ${JSON.stringify(src('talker.ts'))}\n`)
const out = join(dir, 'status.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const M = await import(pathToFileURL(out).href)
const { isStatusQuestion, buildStatusAnswer, StatusResponder, TurnTracker, STATUS_DEFAULTS, createTalker, talkOrFallback, detectSpokenLang, formatElapsed, readRequestContext } = M

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

await t('matcher: short status questions match (English, Hinglish, Devanagari)', () => {
  for (const q of ['status?', 'Status', 'kya hua', 'Kya hua bhai?', 'kitna hua', 'kahan tak pahuncha', 'abhi kya chal raha hai', 'what are you doing', 'What are you doing?', 'how long', 'how long will it take', 'status kya hai', "what's happening", 'क्या हुआ', 'कहाँ तक पहुंचा', 'progress?', 'are you done yet']) {
    assert.equal(isStatusQuestion(q), true, q)
  }
})

await t('matcher: instructions and long utterances never match', () => {
  for (const q of [
    'fix the status bar',
    'update the status page',
    'status bar ka color change karo',
    'check the status of PR 42 and merge it',
    'kya hua tha kal meeting mein uska summary bana do please',
    'how long is the README file',
    'what are you doing with the database migration and why is it so slow today',
    'show progress',
    'deploy karo',
    '',
    'hello',
  ]) {
    assert.equal(isStatusQuestion(q), false, q)
  }
  // configurable phrase list and word cap
  assert.equal(isStatusQuestion('scene kya hai', { ...STATUS_DEFAULTS, phrases: ['scene'] }), true)
  assert.equal(isStatusQuestion('status kya hai bhai', { ...STATUS_DEFAULTS, maxWords: 2 }), false)
})

await t('language detection and elapsed formatting', () => {
  assert.equal(detectSpokenLang('kya hua'), 'hinglish')
  assert.equal(detectSpokenLang('क्या हुआ'), 'hinglish')
  assert.equal(detectSpokenLang('status?'), 'english')
  assert.equal(formatElapsed(42000, 'hinglish'), '42 second')
  assert.equal(formatElapsed(125000, 'hinglish'), '2 minute 5 second')
  assert.equal(formatElapsed(1000, 'english'), '1 second')
  assert.equal(formatElapsed(65000, 'english'), '1 minute 5 seconds')
})

await t('tracker: tool calls dedupe by id, end at the next step, current tool, request context', () => {
  let now = 1000
  const tr = new TurnTracker(() => now)
  tr.onStreamStart('s', [{ role: 'user', content: [{ type: 'text', text: 'splitwise check karo' }] }])
  tr.onToolCall('s', 'c1', 'mcp__splitwise__groups_stats')
  tr.onToolCall('s', 'c1', undefined) // argument deltas
  tr.onToolCall('s', 'c2', 'web_search')
  let snap = tr.snapshot('s')
  assert.equal(snap.tools.length, 2)
  assert.equal(snap.current.name, 'web_search')
  assert.equal(snap.lastUserText, 'splitwise check karo')
  now = 5000
  tr.onStreamStart('s', [{ role: 'user', content: [{ type: 'tool-result', toolCallId: 'c1', content: [{ type: 'text', text: 'balance 420' }] }] }], true)
  snap = tr.snapshot('s')
  assert.equal(snap.steps, 2)
  assert.equal(snap.current, null)
  assert.ok(snap.tools.every((r) => r.endedAt === 5000))
  assert.deepEqual(snap.lastToolResults, ['balance 420'])
  assert.equal(snap.lastUserText, 'splitwise check karo') // tool-result-only message does not replace it
  tr.onTurnEnd('s')
  assert.equal(tr.snapshot('s'), undefined)
  assert.deepEqual(readRequestContext('nope', true), { lastUserText: '', toolResults: [] })
})

await t('answer text is built from the state (busy / thinking, Hinglish / English, labels)', () => {
  const snap = { startedAt: 0, steps: 3, tools: [{ id: 'a', name: 'web_search', startedAt: 0, endedAt: 5 }, { id: 'b', name: 'mcp__splitwise__groups_stats', startedAt: 6, endedAt: null }], current: { id: 'b', name: 'mcp__splitwise__groups_stats', startedAt: 6, endedAt: null }, lastToolResults: [], lastUserText: '' }
  assert.equal(buildStatusAnswer(snap, 42000, 'hinglish'), 'Abhi splitwise groups stats chal raha hai. 42 second ho gaye, 1 tool ho chuke.')
  assert.equal(buildStatusAnswer(snap, 65000, 'english'), 'Running splitwise groups stats now. 1 minute 5 seconds so far, 1 tools done.')
  assert.equal(buildStatusAnswer(snap, 1000, 'english', STATUS_DEFAULTS, { splitwise: 'the Splitwise check' }), 'Running the Splitwise check now. 1 second so far, 1 tools done.')
  const thinking = { ...snap, current: null, tools: snap.tools.map((r) => ({ ...r, endedAt: 9 })) }
  assert.equal(buildStatusAnswer(thinking, 30000, 'hinglish'), 'Abhi soch raha hoon. 30 second ho gaye, 2 tool ho chuke.')
})

const mkResponder = (cfg = { enabled: true }, { autoOn = () => false, talk, talkTimeoutMs } = {}) => {
  let now = 0
  const tracker = new TurnTracker(() => now)
  const lines = []
  const r = new StatusResponder({ tracker, config: () => cfg, autoOn, sink: { enqueue: (sid, text) => lines.push([sid, text]) }, talk, talkTimeoutMs: talkTimeoutMs && (() => talkTimeoutMs), now: () => now })
  return { tracker, lines, r, setNow: (v) => { now = v } }
}

await t('responder: answers a running turn by voice; non-status / no turn / muted → not handled', () => {
  const { tracker, lines, r, setNow } = mkResponder()
  assert.equal(r.handle('s', 'status?', () => true), false) // no running turn tracked → normal steer
  tracker.onStreamStart('s')
  tracker.onToolCall('s', 'c1', 'shell')
  setNow(12000)
  assert.equal(r.handle('s', 'fix the status bar', () => true), false)
  assert.equal(r.handle('s', 'kya hua', () => false), false) // read-aloud off/muted → let the agent see it
  assert.equal(r.handle('s', 'kya hua', () => true), true)
  assert.deepEqual(lines, [['s', 'Abhi shell chal raha hai. 12 second ho gaye, 0 tool ho chuke.']])
})

await t("rule 1: enabled 'auto' is off unless remote ASR is configured; false is always off", () => {
  const off = mkResponder({ enabled: 'auto' })
  off.tracker.onStreamStart('s')
  assert.equal(off.r.enabled(), false)
  assert.equal(off.r.handle('s', 'status?', () => true), false)
  const on = mkResponder({ enabled: 'auto' }, { autoOn: () => true })
  on.tracker.onStreamStart('s')
  assert.equal(on.r.handle('s', 'status?', () => true), true)
  const never = mkResponder({ enabled: false }, { autoOn: () => true })
  never.tracker.onStreamStart('s')
  assert.equal(never.r.handle('s', 'status?', () => true), false)
  assert.equal(STATUS_DEFAULTS.enabled, 'auto')
  assert.equal(STATUS_DEFAULTS.useTalker, false)
})

await t('talker: timeout falls back to the template; a reply replaces it; talker off by default', async () => {
  const hang = () => new Promise(() => {})
  const { tracker, lines, r } = mkResponder({ enabled: true, useTalker: true }, { talk: hang, talkTimeoutMs: 120 })
  tracker.onStreamStart('s', [{ role: 'user', content: [{ type: 'tool-result', toolCallId: 'c', content: [{ type: 'text', text: 'found 3 files' }] }] }], true)
  const t0 = Date.now()
  assert.equal(r.handle('s', 'status?', () => true), true)
  await new Promise((res) => setTimeout(res, 250))
  assert.equal(lines.length, 1)
  assert.equal(lines[0][1], 'Still thinking. 0 seconds so far, 0 tools done.')
  assert.ok(Date.now() - t0 < 1000)
  assert.equal(await talkOrFallback(async () => 'Teen files mil gayi.', 'sys', 'u', 'fallback', 500), 'Teen files mil gayi.')
  assert.equal(await talkOrFallback(async () => null, 'sys', 'u', 'fallback', 500), 'fallback')
  assert.equal(await talkOrFallback(async () => { throw new Error('x') }, 'sys', 'u', 'fallback', 500), 'fallback')
  // useTalker false (default) → template, talker never called
  let called = 0
  const d = mkResponder({ enabled: true }, { talk: async () => { called++; return 'x' } })
  d.tracker.onStreamStart('s', [{ role: 'user', content: [{ type: 'tool-result', toolCallId: 'c', content: [{ type: 'text', text: 'r' }] }] }], true)
  d.r.handle('s', 'status?', () => true)
  assert.equal(called, 0)
  assert.equal(d.lines.length, 1)
})

await t('talker endpoint: strict max_tokens, reasoning off, key in header only, secrets redacted, failure → null', async () => {
  const calls = []
  const fakeFetch = async (url, init) => { calls.push([url, init]); return { ok: true, json: async () => ({ choices: [{ message: { content: '"Abhi teen files padh li hain.\nExtra line"' } }] }) } }
  const talk = createTalker(() => ({ baseUrl: 'http://192.168.1.239:8091/v1/', model: 'qwen4-35b-a3b', apiKey: 'k-secret', maxTokens: 60, timeoutMs: 2500, reasoningOff: true }), undefined, fakeFetch)
  const line = await talk('sys', 'token sk-abcdefghijklmnopqrstuvwxyz123456 found')
  assert.equal(line, 'Abhi teen files padh li hain.')
  const [url, init] = calls[0]
  assert.equal(url, 'http://192.168.1.239:8091/v1/chat/completions')
  const body = JSON.parse(init.body)
  assert.equal(body.max_tokens, 60)
  assert.equal(body.reasoning_effort, 'off')
  assert.equal(body.model, 'qwen4-35b-a3b')
  assert.equal(init.headers.authorization, 'Bearer k-secret')
  assert.ok(!init.body.includes('sk-abcdefghijklmnopqrstuvwxyz123456'), 'secret must be redacted')
  assert.ok(!init.body.includes('k-secret'))
  const failing = createTalker(() => ({ baseUrl: 'http://x/v1' }), undefined, async () => { throw new Error('down') })
  const warn = console.warn; console.warn = () => {}
  try { assert.equal(await failing('s', 'u'), null) } finally { console.warn = warn }
  // no baseUrl and no dsh llm service → null (template is spoken)
  assert.equal(await createTalker(() => ({}), { get: () => undefined }, fakeFetch)('s', 'u'), null)
  assert.equal(calls.length, 1)
})

await t('wiring: the question is answered on the host and never submitted to the agent', () => {
  const host = readFileSync(src('index.ts'), 'utf8')
  const client = readFileSync(src('client.tsx'), 'utf8')
  const mod = readFileSync(src('status-speech.ts'), 'utf8')
  // host: route + gated /config flag + tracker feed + tracker reset at turn end / new turn
  assert.match(host, /path: `\$\{base\}\/status-query`/)
  assert.match(host, /const handled = status\.handle\(sid, text, \(\) => vset\.readAloud !== 'off' && !readMuted\.has\(sid\)\)/)
  assert.match(host, /sid !== activeVoiceSession/)
  assert.match(host, /\.\.\.\(status\.enabled\(\) \? \{ statusSpeech: true \} : \{\}\)/)
  assert.match(host, /tracker\.onStreamStart\(sessionId, options\.messages, wantToolResults\(\)\)/)
  assert.equal((host.match(/tracker\.onTurnEnd\(agent\.id\)/g) || []).length, 2)
  assert.match(host, /if \(step === 1\) tracker\.onTurnEnd\(sid\)/)
  // status module cannot submit, steer, approve or answer anything
  const code = mod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(code, /\.prompt\(|steer|submit|approv|ctx\.on\(/i)
  // client: the check sits before llmCorrect/runSubmit; answered → return without steer/queue
  const i = client.indexOf('const statusSid = sidRef.current')
  const j = client.indexOf('// Issue #15 批 4：LLM 纠错预步', i)
  const k = client.indexOf("if (bootNow().llmCorrect === true && !draftSnapshot.startsWith('/'))")
  assert.ok(i > 0 && j > i && k > j, 'status check must precede correction and runSubmit')
  const branch = client.slice(i, j)
  // gate: statusSpeech flag is read first, so the upstream path (flag absent) never touches the new code
  assert.match(branch, /if \(bootNow\(\)\.statusSpeech === true && typeof bus\.statusQuery === 'function' && statusSid && shouldSteerSubmit\(runningRef\.current, draftSnapshot\)\)/)
  assert.match(branch, /if \(!answered\) \{\s*statusPassRef\.current = draftSnapshot[^\n]*\n\s*submitDraftNow\(draftSnapshot\)/)
  assert.match(branch, /actions\?\.setDraft\?\.\(''\)/)
  assert.doesNotMatch(branch, /steerSubmit|submitFn\(|runSubmit\(/)
  assert.match(branch, /\}\)\s*return\s*\}\s*\}\s*$/)
  assert.match(client, /const submitDraftNow = \(expectedText\?: string\): void => \{/)
  // upstream steer leg is untouched
  assert.match(client, /void bus\.steerSubmit\(sid, snapshot\)\.then\(\(delivered\) => \{/)
})


await t('client branch (real source, sandboxed): answered → no steer/queue + draft cleared; not answered → normal path once; flag off → no request', async () => {
  const client = readFileSync(src('client.tsx'), 'utf8')
  const i = client.indexOf('const statusSid = sidRef.current')
  const j = client.indexOf('// Issue #15 批 4：LLM 纠错预步', i)
  const { code } = await transform(`function branch(){\n${client.slice(i, j)}\nreturn 'continued'\n}`, { loader: 'ts' })
  const P = ['sidRef', 'bootNow', 'bus', 'shouldSteerSubmit', 'runningRef', 'draftSnapshot', 'statusPassRef', 'draftRef', 'submitDraftNow', 'actions']
  const make = (deps) => vm.runInNewContext(`(function(${P.join(',')}){\n${code}\nreturn branch\n})`, {})(...P.map((k) => deps[k]))
  const run = async ({ flag = true, answered = true, running = true }) => {
    const c = { query: 0, steer: 0, resubmit: [], setDraft: [] }
    const deps = {
      sidRef: { current: 'sess-1' },
      bootNow: () => (flag ? { statusSpeech: true } : {}),
      bus: { statusQuery: async () => { c.query++; return answered }, steerSubmit: async () => { c.steer++; return true } },
      shouldSteerSubmit: (r, d) => r === true && !d.startsWith('/'),
      runningRef: { current: running },
      draftSnapshot: 'kya hua',
      statusPassRef: { current: null },
      draftRef: { current: 'kya hua' },
      submitDraftNow: (text) => c.resubmit.push(text),
      actions: { setDraft: (v) => c.setDraft.push(v) },
    }
    const result = make(deps)()
    await new Promise((r) => setTimeout(r, 10))
    // re-entry (what submitDraftNow would do) must fall through to the normal path without a second query
    const second = c.resubmit.length ? make(deps)() : null
    return { c, result, second, deps }
  }
  const a = await run({ answered: true })
  assert.equal(a.result, undefined) // returned early: nothing below (correction, runSubmit/steer/queue) runs
  assert.deepEqual(a.c, { query: 1, steer: 0, resubmit: [], setDraft: [''] })
  const n = await run({ answered: false })
  assert.equal(n.result, undefined)
  assert.deepEqual(n.c.resubmit, ['kya hua'])
  assert.equal(n.second, 'continued') // the re-entry takes the normal (steer) path
  assert.equal(n.c.query, 1)
  assert.equal(n.deps.statusPassRef.current, null)
  const off = await run({ flag: false })
  assert.equal(off.result, 'continued')
  assert.equal(off.c.query, 0) // flag off = upstream path, no request
  const idle = await run({ running: false })
  assert.equal(idle.result, 'continued')
  assert.equal(idle.c.query, 0) // no running turn = normal send
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nstatus-speech：${passed} 项通过`)

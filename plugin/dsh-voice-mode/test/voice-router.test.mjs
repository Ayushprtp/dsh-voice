/**
 * Maya patch C1/C2/C4: voice router — every route, timeouts, risky never chat, barge-in abort,
 * pending approvals never answered, upstream unchanged when off.
 * esbuild compiles the real src/voice-router.ts (+ status-speech, talker); wiring checks read src/index.ts and src/client.tsx.
 * Run: node test/voice-router.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-router-'))
const entry = join(dir, 'entry.ts')
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
writeFileSync(entry, `export * from ${JSON.stringify(src('voice-router.ts'))}\nexport * from ${JSON.stringify(src('talker.ts'))}\n`)
const out = join(dir, 'router.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const M = await import(pathToFileURL(out).href)
const { matchControl, isRiskyText, parseRouteJson, VoiceRouter, CHAT_FALLBACK, CONTROL_LINES, createTalker, ROUTER_SYSTEM_PROMPT } = M

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** A router with fakes. `llm(system, user, opts)` answers routing and chat calls. */
function make({ enabled = true, autoOn = true, llm, llmAvailable = true, status = () => false, rate = 'ok', classify, cfg = {}, pending } = {}) {
  const spoken = []
  const audit = []
  const calls = []
  const talk = llm
    ? async (system, user, opts) => {
        calls.push({ system, user, opts })
        return llm(system, user, opts)
      }
    : undefined
  const router = new VoiceRouter({
    config: () => ({ enabled, ...cfg }),
    autoOn: () => autoOn,
    talk,
    talkTimeoutMs: () => 300,
    llmAvailable: () => llmAvailable,
    status,
    sink: { enqueue: (sid, text) => spoken.push([sid, text]) },
    adjustRate: () => rate,
    classify,
    pending,
    toolResults: () => ['secret result sk-abcdefghijklmnopqrstuvwx123456 found 3 rows'],
    audit: { record: (e) => audit.push(e) },
  })
  return { router, spoken, audit, calls }
}
const req = (text, extra = {}) => ({ sessionId: 's1', text, canSpeak: () => true, ...extra })
const isRouterCall = (c) => c.system === ROUTER_SYSTEM_PROMPT

await t('control words: stop / repeat / slower / faster / louder / quieter / new session (en, Hinglish, Devanagari)', () => {
  const cases = {
    stop: ['stop', 'ruko', 'Bas!', 'chup karo', 'please stop', 'रुको', 'bas karo yaar'],
    repeat: ['repeat', 'dobara bolo', 'phir se bolo', 'say that again', 'दोबारा', 'kya bola'],
    slower: ['slower', 'dheere', 'thoda dheere', 'slow down please', 'धीरे'],
    faster: ['faster', 'tez bolo', 'thoda tez', 'speed up'],
    louder: ['louder', 'zor se bolo', 'awaaz badhao', 'speak up'],
    quieter: ['quieter', 'dheere bolo', 'awaaz kam karo', 'volume down', 'धीरे बोलो'],
    'new-session': ['new session', 'naya session kholo', 'open a new session', 'नया सेशन'],
  }
  for (const [action, list] of Object.entries(cases)) for (const q of list) assert.equal(matchControl(q)?.action, action, q)
})

await t('control words never match instructions or mixed sentences', () => {
  for (const q of ['stop the server', 'delete the stop words', 'repeat the last migration', 'bas itna batao kal kya hua', 'faster build kaise karein', 'stop and repeat', 'louder alerts on postback failure']) {
    assert.equal(matchControl(q), null, q)
  }
})

await t('session commands: tell / switch with target + message (Hinglish and English)', () => {
  assert.deepEqual(matchControl('Marketing session ko bolo ki report bana do'), { action: 'tell-session', target: 'Marketing', message: 'report bana do' })
  assert.deepEqual(matchControl('tell the billing session to check payouts'), { action: 'tell-session', target: 'billing', message: 'check payouts' })
  assert.deepEqual(matchControl('switch to ClickGo session'), { action: 'switch-session', target: 'ClickGo' })
  assert.deepEqual(matchControl('postback session pe jao'), { action: 'switch-session', target: 'postback' })
  assert.equal(matchControl('open a new session')?.action, 'new-session')
})

await t('risky guard: en / Hindi / Hinglish risky words; plain questions are not risky', () => {
  for (const q of ['delete the old campaign', 'rm -rf build', 'drop table leads', 'deploy kar do', 'push to main', 'report bhej do', 'payment kar do', 'paise transfer karo', 'file hata do', 'sab mita do', 'फाइल हटा दो', 'पैसे भेजो', 'sending the invoice']) {
    assert.equal(isRiskyText(q), true, q)
  }
  for (const q of ['how are you', 'postback kya hota hai', 'thanks yaar', 'what did you say about clickgo']) assert.equal(isRiskyText(q), false, q)
  assert.equal(isRiskyText('archive the leads', ['archive']), true)
})

await t('parseRouteJson is strict: exact keys, enum route, confidence 0..1; fences tolerated', () => {
  assert.deepEqual(parseRouteJson('{"route":"chat","confidence":0.9}'), { route: 'chat', confidence: 0.9 })
  assert.deepEqual(parseRouteJson('```json\n{"route":"detail","confidence":1}\n```'), { route: 'detail', confidence: 1 })
  for (const bad of ['', 'chat', '{"route":"chat"}', '{"route":"approve","confidence":0.9}', '{"route":"chat","confidence":2}', '{"route":"chat","confidence":"0.9"}', '{"route":"chat","confidence":0.9,"answer":"yes"}', '[1]', '{bad json']) {
    assert.equal(parseRouteJson(bad), null, bad)
  }
})

await t('route control: handled locally, no LLM call; stop aborts talker; louder/quieter/session actions go to the client', async () => {
  const { router, calls, audit } = make({ llm: async () => '{"route":"chat","confidence":1}' })
  for (const [text, action] of [['ruko', 'stop'], ['zor se bolo', 'louder'], ['dheere bolo', 'quieter'], ['naya session', 'new-session']]) {
    const r = await router.route(req(text))
    assert.equal(r.handled, true)
    assert.equal(r.route, 'control')
    assert.equal(r.action, action)
  }
  const sw = await router.route(req('switch to billing session'))
  assert.deepEqual([sw.action, sw.target], ['switch-session', 'billing'])
  assert.equal(calls.length, 0)
  assert.ok(audit.every((e) => e.action === 'control' && e.sent === null))
})

await t('route control: repeat replays the last spoken line; slower/faster speak ok / unsupported (Maya) / limit', async () => {
  const a = make({ rate: 'unsupported' })
  await a.router.route(req('dobara bolo'))
  assert.deepEqual(a.spoken.at(-1), ['s1', CONTROL_LINES.hinglish.nothingToRepeat])
  a.router.noteSpoken('s1', 'Report ready hai.')
  await a.router.route(req('repeat'))
  assert.deepEqual(a.spoken.at(-1), ['s1', 'Report ready hai.'])
  const r = await a.router.route(req('dheere'))
  assert.equal(r.reason, 'unsupported')
  assert.deepEqual(a.spoken.at(-1), ['s1', CONTROL_LINES.hinglish.rateUnsupported])
  const b = make({ rate: 'ok' })
  await b.router.route(req('slower'))
  assert.deepEqual(b.spoken.at(-1), ['s1', CONTROL_LINES.english.slower])
  const c = make({ rate: 'limit' })
  await c.router.route(req('faster'))
  assert.deepEqual(c.spoken.at(-1), ['s1', CONTROL_LINES.english.rateLimit])
})

await t('route status: the StatusResponder answers; no LLM', async () => {
  const { router, calls, audit } = make({ status: (sid, text) => text === 'kya hua', llm: async () => '{"route":"chat","confidence":1}' })
  const r = await router.route(req('kya hua'))
  assert.deepEqual([r.handled, r.route], [true, 'status'])
  assert.equal(calls.length, 0)
  assert.equal(audit[0].action, 'status-answered')
})

await t('route chat: talker answers from context (redacted), agent not woken, ≤60 tokens, reasoning-free JSON route', async () => {
  const { router, spoken, calls, audit } = make({
    llm: async (system) => (system === ROUTER_SYSTEM_PROMPT ? '{"route":"chat","confidence":0.95}' : 'Main theek hoon, shukriya!'),
  })
  router.noteSpoken('s1', 'Campaign report ban gaya.')
  const r = await router.route(req('aap kaise ho'))
  assert.deepEqual([r.handled, r.route], [true, 'chat'])
  await sleep(20)
  assert.deepEqual(spoken.at(-1), ['s1', 'Main theek hoon, shukriya!'])
  const routeCall = calls.find(isRouterCall)
  assert.equal(routeCall.opts.json, true)
  assert.equal(routeCall.opts.requireBaseUrl, true)
  assert.ok(routeCall.opts.timeoutMs <= 800)
  const chatCall = calls.find((c) => !isRouterCall(c))
  assert.ok(chatCall.opts.maxTokens <= 60)
  assert.ok(chatCall.opts.timeoutMs <= 2500)
  assert.match(chatCall.user, /Campaign report ban gaya/)
  assert.doesNotMatch(chatCall.user, /sk-abcdefghijklmnopqrstuvwx123456/)
  assert.equal(audit[0].action, 'chat-answered')
  const s = router.snapshot()
  assert.equal(s.byRoute.chat, 1)
  assert.equal(s.answeredLocally, 1)
  assert.equal(s.answeredLocallyPct, 100)
  assert.equal(s.talkerLatencyMs.n, 1)
})

await t('route task/detail: not handled (normal prompt/steer path); audit records sent text', async () => {
  const { router, audit } = make({ llm: async () => '{"route":"detail","confidence":0.9}' })
  const r = await router.route(req('iske baare mein detail mein batao'))
  assert.deepEqual([r.handled, r.route], [false, 'detail'])
  assert.equal(audit[0].action, 'sent')
  assert.equal(audit[0].sent, 'iske baare mein detail mein batao')
  const r2 = await make({ llm: async () => '{"route":"task","confidence":0.99}' }).router.route(req('check clickgo leads'))
  assert.deepEqual([r2.handled, r2.route], [false, 'task'])
})

await t('unsure → task: timeout, error, parse error, low confidence, LLM unavailable, long utterance', async () => {
  const slow = make({ llm: () => new Promise((r) => setTimeout(() => r('{"route":"chat","confidence":1}'), 2000)), cfg: { routeTimeoutMs: 120 } })
  const t0 = Date.now()
  let r = await slow.router.route(req('hello there'))
  assert.equal(r.route, 'task')
  assert.equal(r.reason, 'llm-timeout')
  assert.ok(Date.now() - t0 < 600, 'routing deadline respected')
  assert.equal(slow.calls[0].opts.signal.aborted, true, 'timed-out request is aborted')
  r = await make({ llm: async () => { throw new Error('boom') } }).router.route(req('hello'))
  assert.equal(r.route, 'task')
  r = await make({ llm: async () => 'sure! chat' }).router.route(req('hello'))
  assert.deepEqual([r.route, r.reason], ['task', 'llm-parse'])
  r = await make({ llm: async () => '{"route":"chat","confidence":0.4}' }).router.route(req('hello'))
  assert.deepEqual([r.route, r.reason], ['task', 'low-confidence'])
  r = await make({ llm: async () => '{"route":"chat","confidence":1}', llmAvailable: false }).router.route(req('hello'))
  assert.deepEqual([r.route, r.reason], ['task', 'no-llm'])
  r = await make({ llm: async () => '{"route":"chat","confidence":1}', cfg: { llm: false } }).router.route(req('hello'))
  assert.deepEqual([r.route, r.reason], ['task', 'no-llm'])
  r = await make({ llm: async () => '{"route":"chat","confidence":1}', cfg: { llmMaxWords: 3 } }).router.route(req('one two three four five'))
  assert.deepEqual([r.route, r.reason], ['task', 'long'])
})

await t('risky is NEVER chat: local guard and classify callback win over a confident LLM "chat"', async () => {
  const { router, calls } = make({ llm: async () => '{"route":"chat","confidence":1}' })
  for (const q of ['delete kar do purana campaign', 'push kar do', 'paise transfer karo', 'deploy it now', 'rm the logs', 'drop the table', 'send the report', 'pay the invoice']) {
    const r = await router.route(req(q))
    assert.deepEqual([r.handled, r.route, r.reason], [false, 'task', 'risky'], q)
  }
  assert.equal(calls.length, 0, 'risky text never reaches the chat talker')
  const c = make({ llm: async () => '{"route":"chat","confidence":1}', classify: (x) => ({ risky: x.includes('archive') }) })
  assert.equal((await c.router.route(req('archive everything'))).route, 'task')
  const thrower = make({ llm: async () => '{"route":"chat","confidence":1}', classify: () => { throw new Error('x') } })
  assert.equal((await thrower.router.route(req('hello'))).route, 'task', 'failing classifier = risky')
  assert.equal(router.snapshot().riskyForcedTask, 8)
})

await t('pending approval / on-screen question: never answered — every utterance (even "haan", "approve", control words) → task', async () => {
  const { router, calls, spoken } = make({ llm: async () => '{"route":"chat","confidence":1}' })
  router.onSessionEvent('s1', { type: 'approval/asked', data: { id: 'a1', toolName: 'bash' } })
  for (const q of ['haan', 'yes approve it', 'ruko', 'kya hua', 'ok kar do']) {
    const r = await router.route(req(q))
    assert.deepEqual([r.handled, r.route, r.reason], [false, 'task', 'pending-on-screen'], q)
  }
  assert.equal(calls.length, 0)
  assert.equal(spoken.length, 0)
  router.onSessionEvent('s1', { type: 'approval/decided', data: { id: 'a1', outcome: 'allowed-once' } })
  assert.equal((await router.route(req('ruko'))).route, 'control')
  const q = make({ llm: async () => '{"route":"chat","confidence":1}', pending: () => true })
  assert.equal((await q.router.route(req('hello'))).reason, 'pending-on-screen')
  // the module has no way to answer: no prompt/approve/steer calls in its code
  const code = readFileSync(src('voice-router.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(code, /\.prompt\(|steer\(|submit\(|approval\/request|user-questions\/request|ctx\.on\(/)
})

await t('approval arriving while the router LLM runs: chat is not spoken, routed to task', async () => {
  let release
  const { router, spoken } = make({ llm: (system) => (system === ROUTER_SYSTEM_PROMPT ? new Promise((r) => { release = r }) : Promise.resolve('hi')) })
  const p = router.route(req('hello maya'))
  await sleep(5)
  router.onSessionEvent('s1', { type: 'approval/asked', data: { id: 'a2' } })
  release('{"route":"chat","confidence":1}')
  const r = await p
  assert.deepEqual([r.route, r.reason], ['task', 'pending-on-screen'])
  await sleep(10)
  assert.equal(spoken.length, 0)
})

await t('barge-in: cancel() aborts the chat talker request and its answer is never spoken', async () => {
  let chatSignal
  const { router, spoken } = make({
    llm: (system, user, opts) => {
      if (system === ROUTER_SYSTEM_PROMPT) return Promise.resolve('{"route":"chat","confidence":1}')
      chatSignal = opts.signal
      return new Promise((r) => setTimeout(() => r('late answer'), 80))
    },
  })
  await router.route(req('how are you'))
  router.cancel('s1')
  assert.equal(chatSignal.aborted, true)
  await sleep(450)
  assert.equal(spoken.length, 0, 'no answer and no fallback after barge-in')
})

await t('chat talker failure / timeout → template fallback line (language of the question)', async () => {
  const a = make({ llm: (s) => Promise.resolve(s === ROUTER_SYSTEM_PROMPT ? '{"route":"chat","confidence":1}' : null) })
  await a.router.route(req('kaise ho bhai'))
  await sleep(10)
  assert.deepEqual(a.spoken.at(-1), ['s1', CHAT_FALLBACK.hinglish])
  const b = make({ llm: (s) => (s === ROUTER_SYSTEM_PROMPT ? Promise.resolve('{"route":"chat","confidence":1}') : new Promise(() => {})) })
  await b.router.route(req('how are you'))
  await sleep(450)
  assert.deepEqual(b.spoken.at(-1), ['s1', CHAT_FALLBACK.english])
  assert.equal(b.router.snapshot().chatFallbacks, 1)
})

await t('readAloud off: chat and control lines are not spoken (canReply false)', async () => {
  const { router, spoken } = make({ llm: (s) => Promise.resolve(s === ROUTER_SYSTEM_PROMPT ? '{"route":"chat","confidence":1}' : 'hi') })
  await router.route(req('hello', { canSpeak: () => false }))
  await router.route(req('repeat', { canSpeak: () => false }))
  await sleep(10)
  assert.equal(spoken.length, 0)
})

await t('tell-session with a risky message asks for on-screen confirm', async () => {
  const { router } = make()
  const r = await router.route(req('billing session ko bolo ki invoice delete kar do'))
  assert.deepEqual([r.action, r.target, r.confirm], ['tell-session', 'billing', true])
  const ok = await router.route(req('billing session ko bolo ki summary bana do'))
  assert.equal(ok.confirm, undefined)
})

await t('rule 2: enabled "auto" without remote ASR / false → not handled, no LLM call, nothing spoken, no audit', async () => {
  for (const opt of [{ enabled: 'auto', autoOn: false }, { enabled: false, autoOn: true }]) {
    const { router, calls, spoken, audit } = make({ ...opt, llm: async () => '{"route":"chat","confidence":1}' })
    assert.equal(router.enabled(), false)
    const r = await router.route(req('ruko'))
    assert.equal(r.handled, false)
    assert.deepEqual([calls.length, spoken.length, audit.length], [0, 0, 0])
  }
  assert.equal(make({ enabled: 'auto', autoOn: true }).router.enabled(), true)
})

await t('commands ("/...") are never routed; metrics snapshot counts routes and fallbacks', async () => {
  const { router } = make({ llm: async () => 'garbage' })
  assert.equal((await router.route(req('/compact'))).reason, 'command')
  await router.route(req('hello'))
  await router.route(req('ruko'))
  const s = router.snapshot()
  assert.equal(s.total, 3)
  assert.equal(s.byRoute.task, 2)
  assert.equal(s.byRoute.control, 1)
  assert.equal(s.llmFallbacks.parse, 1)
  assert.equal(s.routerLatencyMs.n, 1)
  router.resetStats()
  assert.equal(router.snapshot().total, 0)
})

await t('warm(): one 1-token priming call per minute, only with router + llm + talker.baseUrl', async () => {
  const a = make({ llm: async () => 'x' })
  a.router.warm()
  a.router.warm()
  assert.equal(a.calls.length, 1)
  assert.equal(a.calls[0].system, ROUTER_SYSTEM_PROMPT)
  assert.equal(a.calls[0].opts.maxTokens, 1)
  assert.equal(a.calls[0].opts.requireBaseUrl, true)
  assert.equal(a.router.snapshot().llmCalls, 0, 'not counted')
  for (const o of [{ llmAvailable: false }, { enabled: 'auto', autoOn: false }, { cfg: { llm: false } }]) {
    const b = make({ llm: async () => 'x', ...o })
    b.router.warm()
    assert.equal(b.calls.length, 0)
  }
  assert.match(readFileSync(src('index.ts'), 'utf8'), /activeVoiceSession = sessionId\n\s*router\.warm\(\)/)
})

await t('talker options: json response_format, requireBaseUrl, external abort, maxTokens override', async () => {
  const bodies = []
  const fetchImpl = async (url, init) => {
    bodies.push(JSON.parse(init.body))
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"route":"task","confidence":0.8}' } }] }) }
  }
  const talk = createTalker(() => ({ baseUrl: 'http://maya-host:8091/v1', model: 'qwen4-35b-a3b' }), undefined, fetchImpl)
  assert.equal(await talk('s', 'u', { json: true, raw: true, maxTokens: 24 }), '{"route":"task","confidence":0.8}')
  assert.deepEqual(bodies[0].response_format, { type: 'json_object' })
  assert.equal(bodies[0].max_tokens, 24)
  assert.equal(bodies[0].reasoning_effort, 'off')
  const noBase = createTalker(() => ({}), { get: () => ({ stream: () => { throw new Error('must not be called') } }) }, fetchImpl)
  assert.equal(await noBase('s', 'u', { requireBaseUrl: true }), null)
  const ac = new AbortController()
  ac.abort()
  assert.equal(await talk('s', 'u', { signal: ac.signal }), null)
  assert.equal(bodies.length, 1)
})

await t('wiring: /route host endpoint gated, /config flag only when on, client asks only with the flag, barge-in aborts', () => {
  const host = readFileSync(src('index.ts'), 'utf8')
  const client = readFileSync(src('client.tsx'), 'utf8')
  assert.match(host, /path: `\$\{base\}\/route`/)
  assert.match(host, /path: `\$\{base\}\/status-query`/, 'old status route kept for compatibility')
  assert.match(host, /\.\.\.\(router\.enabled\(\) \? \{ voiceRouter: true \} : \{\}\)/)
  assert.match(host, /sid !== activeVoiceSession \|\| !router\.enabled\(\)/)
  assert.match(host, /router\.onSessionEvent\(sid, event\)/)
  assert.match(host, /queue\.enqueue\(sid, text\)\s*if \(!tracker\.snapshot\(sid\)\) queue\.noteTurnEnd\(sid\)/, 'idle-time replies still end with tts-idle')
  assert.equal((host.match(/voiceCancel\(sessionId\)/g) || []).length, 4, 'every progress.cancel also aborts talker calls')
  assert.match(host, /llmAvailable: \(\) => Boolean\(\(config\.talker\?\.baseUrl \?\? ''\)\.trim\(\)\)/, 'router LLM only with an explicit talker.baseUrl')
  assert.match(client, /if \(bootNow\(\)\.voiceRouter === true && typeof bus\.routeQuery === 'function' && routeSid && !draftSnapshot\.startsWith\('\/'\)\)/)
  assert.match(client, /\.\.\.\(c\.voiceRouter === true \? \{ voiceRouter: true \} : \{\}\)/)
  // the router branch sits before correction/runSubmit; failure → normal path once
  const i = client.indexOf('const routeSid = sidRef.current')
  const k = client.indexOf("if (bootNow().llmCorrect === true && !draftSnapshot.startsWith('/'))")
  assert.ok(i > 0 && k > i)
  const branch = client.slice(i, client.indexOf('const statusSid = sidRef.current'))
  assert.match(branch, /if \(!reply \|\| !reply\.handled\) \{\s*routePassRef\.current = draftSnapshot\s*submitDraftNow\(draftSnapshot\)/)
  assert.doesNotMatch(branch, /steerSubmit|submitFn\(|runSubmit\(|approv/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nvoice-router：${passed} 项通过`)

/**
 * Maya patch A2 + A3: voice permission policy and read-back.
 * esbuild compiles the real src/voice-policy.ts, src/voice-guard-route.ts and src/voice-confirm-card.tsx;
 * the client branch is extracted from the real src/client.tsx and run in a sandbox.
 * Run: node test/voice-policy.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build, transform } from 'esbuild'
import vm from 'node:vm'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-policy-'))
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
const entry = join(dir, 'entry.ts')
writeFileSync(entry, `export * from ${JSON.stringify(src('voice-policy.ts'))}\nexport * from ${JSON.stringify(src('voice-guard-route.ts'))}\n`)
const out = join(dir, 'policy.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', external: ['@voice-mode/core'] })
const M = await import(pathToFileURL(out).href)
const { classifyVoicePrompt, decideVoicePrompt, effectivePolicyMode, readBackOn, readBackExcerpt, VOICE_POLICY_DEFAULTS, READ_BACK_DEFAULTS, voicePolicyHandler, voicePolicyDecisionHandler } = M

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }
const D = VOICE_POLICY_DEFAULTS

export const RISKY = [
  // English
  'delete the old branches', 'please remove the test folder', 'rm -rf build', 'deploy to production', 'push the changes',
  'git push --force', 'force push it', 'send the report to the client', 'email the invoice to Rahul', 'pay the vendor',
  'make the payment now', 'drop the users table', 'transfer 500 dollars to the ads account', 'merge the PR into main',
  'reset the database', 'revoke the API token', 'publish the landing page', 'refund the last order', 'wipe the logs',
  'truncate the leads table', 'roll back the release', 'approve the pull request', 'upload the csv to the server',
  'share the sheet with the client', 'kill the worker process',
  // Hinglish (romanised)
  'purani files hatao', 'ye folder hata do', 'database mita do', 'report client ko bhej do', 'mail bhejo Rahul ko',
  'vendor ka bhugtan kar do', 'production pe deploy karo', 'main branch me merge kar do', 'saare logs uda do',
  'paise bhej do', 'site live kar do',
  // Hindi (Devanagari)
  'पुरानी फाइलें मिटा दो', 'यह फोल्डर हटाओ', 'रिपोर्ट क्लाइंट को भेज दो', 'वेंडर का भुगतान करो', 'सारी फाइलें डिलीट करो',
  'प्रोडक्शन पर डिप्लॉय करो', 'ब्रांच मर्ज करो', 'ईमेल भेजो', 'रिफंड कर दो',
]
export const SAFE = [
  // English
  'status update dikhao', 'what is the status', 'read the readme', 'list all files in src', 'explain this function',
  'fix the drop-down on the settings page', 'the dropdown is broken', 'add a push notification banner',
  'write tests for the parser', 'summarize the last commit', 'show me git status', 'run the unit tests',
  'open the config file', 'how many leads came in today', 'rename the variable to count', 'add logging to the api',
  'check the payload size', 'what does this error mean', 'make the button blue', 'format the json nicely',
  // Hinglish
  'drop-down fix karo', 'status kya hai', 'readme padho', 'is function ko samjhao', 'tests likho parser ke liye',
  'aaj kitne leads aaye', 'button ka color badlo', 'error ka matlab batao', 'code review karo', 'naya component banao',
  // Hindi (Devanagari)
  'स्टेटस बताओ', 'यह फंक्शन समझाओ', 'टेस्ट लिखो', 'आज कितने लीड आए',
]

await t(`A2: ${RISKY.length} risky phrases (en / Hinglish / Devanagari) are classified risky`, () => {
  assert.ok(RISKY.length >= 30)
  for (const p of RISKY) {
    const r = classifyVoicePrompt(p, D)
    assert.equal(r.risky, true, `should be risky: ${p}`)
    assert.ok(r.matched.length > 0, p)
  }
})

await t(`A2: ${SAFE.length} safe phrases pass (incl. "status update dikhao", "drop-down fix karo")`, () => {
  assert.ok(SAFE.length >= 30)
  for (const p of SAFE) assert.equal(classifyVoicePrompt(p, D).risky, false, `should be safe: ${p} (${classifyVoicePrompt(p, D).matched})`)
})

await t('A2: whole-word / stem matching — no hits inside other words', () => {
  for (const p of ['check the payload', 'dropbox link kholo', 'the sender field', 'rmse metric dekho', 'merger article padho']) {
    const r = classifyVoicePrompt(p, D)
    if (p === 'the sender field') continue // "send*" is not a stem: "sender" must not match
    if (p === 'merger article padho') { assert.equal(r.risky, true); continue } // merg* stem: unsure → risky (documented)
    assert.equal(r.risky, false, p)
  }
  assert.equal(classifyVoicePrompt('the sender field', D).risky, false)
  assert.equal(classifyVoicePrompt('drop the table', D).risky, true)
  assert.equal(classifyVoicePrompt('drop down the table', D).risky, true) // "drop down" alone is not a safe phrase
})

await t('A2: config — extra riskyPatterns (word, stem*, phrase) and safeTools', () => {
  assert.equal(classifyVoicePrompt('archive the campaign', D).risky, false)
  assert.equal(classifyVoicePrompt('archive the campaign', { ...D, riskyPatterns: ['archiv*'] }).risky, true)
  assert.equal(classifyVoicePrompt('pause all ads', { ...D, riskyPatterns: ['pause all'] }).risky, true)
  assert.equal(classifyVoicePrompt('send test event', D).risky, true)
  assert.equal(classifyVoicePrompt('send test event', { ...D, safeTools: ['send test event'] }).risky, false)
  // garbage config never throws
  assert.equal(classifyVoicePrompt('delete it', { mode: 'strict', riskyPatterns: null, safeTools: 'x' }).risky, true)
  assert.equal(classifyVoicePrompt('', D).risky, false)
})

await t('A2: effective mode — auto = strict only with remote ASR (rule 2), explicit values win', () => {
  assert.equal(effectivePolicyMode(D, false), 'off')
  assert.equal(effectivePolicyMode(D, true), 'strict')
  assert.equal(effectivePolicyMode(undefined, false), 'off')
  assert.equal(effectivePolicyMode({ mode: 'strict' }, false), 'strict')
  assert.equal(effectivePolicyMode({ mode: 'standard' }, true), 'standard')
  assert.equal(effectivePolicyMode({ mode: 'off' }, true), 'off')
  assert.equal(effectivePolicyMode({ mode: 'bogus' }, false), 'strict') // unknown fails safe
  assert.equal(readBackOn(READ_BACK_DEFAULTS, false), false)
  assert.equal(readBackOn(READ_BACK_DEFAULTS, true), true)
})

const opts = (o = {}) => ({ policy: D, readBack: READ_BACK_DEFAULTS, remoteAsrOn: true, lang: 'hinglish', quote: true, ...o })

await t('A2: strict holds risky prompts and speaks "Screen pe confirm karo" (English variant for English speech)', () => {
  const r = decideVoicePrompt('production pe deploy karo', opts({ readBack: { ...READ_BACK_DEFAULTS, enabled: false } }))
  assert.equal(r.hold, true)
  assert.equal(r.reason, 'risky')
  assert.equal(r.policy, 'strict:risky')
  assert.equal(r.line, 'Screen pe confirm karo.')
  const e = decideVoicePrompt('deploy to production', opts({ lang: 'en', readBack: { ...READ_BACK_DEFAULTS, enabled: false } }))
  assert.equal(e.line, 'Please confirm on screen.')
  // standard: never held (audit only) when read-back is off
  const s = decideVoicePrompt('deploy to production', opts({ policy: { ...D, mode: 'standard' }, readBack: { ...READ_BACK_DEFAULTS, enabled: false } }))
  assert.equal(s.hold, false)
  assert.equal(s.policy, 'standard:risky')
  // everything off (remote ASR off, defaults) → nothing held, nothing classified
  const off = decideVoicePrompt('delete everything', opts({ remoteAsrOn: false }))
  assert.deepEqual(off, { hold: false, matched: [], policy: 'pass', line: null })
})

await t('A3: read-back thresholds — >minWords held as long, risky read back, short safe untouched', () => {
  const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ')
  assert.equal(decideVoicePrompt(words(25), opts()).hold, false) // exactly minWords: not over
  const long = decideVoicePrompt(words(26), opts())
  assert.equal(long.hold, true)
  assert.equal(long.reason, 'long')
  assert.equal(long.line, `Aap keh rahe ho: ${words(12)}… Screen pe Send dabao.`)
  const en = decideVoicePrompt(words(30), opts({ lang: 'en', readBack: { ...READ_BACK_DEFAULTS, maxSpokenWords: 3 } }))
  assert.equal(en.line, 'You said: word0 word1 word2… Press Send on screen.')
  const risky = decideVoicePrompt('database mita do', opts())
  assert.equal(risky.line, 'Aap keh rahe ho: database mita do Screen pe confirm karo.')
  // read-back alone (policy standard) still holds a risky prompt — A3 "or risky"
  assert.equal(decideVoicePrompt('database mita do', opts({ policy: { ...D, mode: 'standard' } })).hold, true)
  // short safe prompt → no hold, no line
  assert.deepEqual(decideVoicePrompt('readme padho', opts()), { hold: false, matched: [], policy: 'pass', line: null })
  // custom minWords, and read-back off
  assert.equal(decideVoicePrompt(words(6), opts({ readBack: { enabled: true, minWords: 5, maxSpokenWords: 12 } })).hold, true)
  assert.equal(decideVoicePrompt(words(60), opts({ readBack: { ...READ_BACK_DEFAULTS, enabled: false } })).hold, false)
  // public cloud voice: the user's words are not quoted, only the instruction
  assert.equal(decideVoicePrompt('database mita do', opts({ quote: false })).line, 'Screen pe confirm karo.')
  assert.equal(readBackExcerpt('a b c', 12), 'a b c')
})

// --- routes ---------------------------------------------------------------------------------------
function fakeReqRes({ method = 'POST', body = '', url = '/voice-mode/voice-policy' } = {}) {
  const req = { method, url, headers: {}, resume() {} }
  const res = { status: 0, payload: null, headers: {}, setHeader(k, v) { this.headers[k] = v } }
  return { req, res, body }
}
function routeDeps(over = {}) {
  const calls = { spoken: [], audit: [] }
  const deps = {
    denyNonLoopback: () => false,
    denyCrossOrigin: () => false,
    allow: () => true,
    respond: (res, status, payload) => { res.status = status; res.payload = payload },
    readBody: (_req, _res, cb) => cb(_req.__body ?? ''),
    enabled: () => true,
    decide: (_sid, text) => decideVoicePrompt(text, opts()),
    speak: (sid, line) => calls.spoken.push([sid, line]),
    audit: { record: (e) => calls.audit.push(e) },
    ...over,
  }
  return { deps, calls }
}
const call = (handler, { method = 'POST', body = {} } = {}) => {
  const { req, res } = fakeReqRes({ method })
  req.__body = JSON.stringify(body)
  handler(req, res)
  return res
}

await t('route /voice-policy: POST only, guards first, held → line spoken + audit "held"; pass → audit "sent"', () => {
  const { deps, calls } = routeDeps()
  const h = voicePolicyHandler(deps)
  assert.equal(call(h, { method: 'GET' }).status, 405)
  let denied = 0
  const g = voicePolicyHandler({ ...deps, denyNonLoopback: () => (denied++, true) })
  call(g, { body: { sessionId: 's', text: 'delete x' } })
  assert.equal(denied, 1)
  assert.equal(calls.audit.length, 0)
  const held = call(h, { body: { sessionId: 's1', text: 'database mita do' } })
  assert.equal(held.status, 200)
  assert.equal(held.payload.hold, true)
  assert.equal(held.payload.reason, 'risky')
  assert.deepEqual(calls.spoken, [['s1', 'Aap keh rahe ho: database mita do Screen pe confirm karo.']])
  assert.equal(calls.audit.at(-1).action, 'held')
  assert.equal(calls.audit.at(-1).sent, null)
  assert.equal(calls.audit.at(-1).policy, 'strict:risky')
  const pass = call(h, { body: { sessionId: 's1', text: 'readme padho' } })
  assert.equal(pass.payload.hold, false)
  assert.equal(calls.audit.at(-1).action, 'sent')
  assert.equal(calls.audit.at(-1).sent, 'readme padho')
  assert.equal(calls.spoken.length, 1)
  assert.equal(call(h, { body: { sessionId: '', text: 'x' } }).status, 400)
})

await t('route /voice-policy: feature off → hold:false, no speech, no audit; rate limited → fail closed (hold)', () => {
  const { deps, calls } = routeDeps({ enabled: () => false })
  const off = call(voicePolicyHandler(deps), { body: { sessionId: 's', text: 'delete everything' } })
  assert.equal(off.payload.hold, false)
  assert.equal(calls.spoken.length + calls.audit.length, 0)
  const r2 = routeDeps({ allow: () => false })
  const limited = call(voicePolicyHandler(r2.deps), { body: { sessionId: 's', text: 'readme padho' } })
  assert.equal(limited.payload.hold, true)
  assert.equal(limited.payload.reason, 'unchecked')
})

await t('route /voice-policy/decision: only records (confirmed / edited / dropped / held); unknown decision ignored', () => {
  const { deps, calls } = routeDeps()
  const h = voicePolicyDecisionHandler(deps)
  for (const [d, action] of [['send', 'confirmed'], ['edit', 'edited'], ['cancel', 'dropped'], ['held', 'held']]) {
    assert.equal(call(h, { body: { sessionId: 's', text: 'x y', decision: d } }).payload.ok, true)
    assert.equal(calls.audit.at(-1).action, action)
  }
  assert.equal(calls.audit.find((e) => e.action === 'confirmed').sent, 'x y')
  assert.equal(call(h, { body: { sessionId: 's', text: 'x', decision: 'approve' } }).payload.ok, false)
  assert.equal(calls.audit.length, 4)
  assert.equal(calls.spoken.length, 0)
  // the route module cannot send, steer, approve or answer anything
  const code = readFileSync(src('voice-guard-route.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(code, /\.prompt\(|steer|submit\(|ctx\.on\(|permission/i)
})

// --- client (real source, sandboxed) ---------------------------------------------------------------
const client = readFileSync(src('client.tsx'), 'utf8')
const gi = client.indexOf('const guardSid = sidRef.current')
const gj = client.indexOf('// Issue #15 批 4：LLM 纠错预步', gi)
const si = client.indexOf('const statusSid = sidRef.current')

await t('client wiring: guard sits after the status check and before correction / runSubmit; gated by /config flag', () => {
  assert.ok(si > 0 && gi > si && gj > gi, 'order: status check → voice guard → llmCorrect → runSubmit')
  const branch = client.slice(gi, gj)
  assert.match(branch, /if \(bootNow\(\)\.voiceGuard === true && typeof bus\.voicePolicy === 'function' && guardSid\)/)
  assert.doesNotMatch(branch, /steerSubmit|submitFn\(|runSubmit\(/)
  assert.match(client, /\.\.\.\(c\.voiceGuard === true \? \{ voiceGuard: true \} : \{\}\)/)
  const host = readFileSync(src('index.ts'), 'utf8')
  assert.match(host, /\.\.\.\(voiceGuardOn\(\) \? \{ voiceGuard: true \} : \{\}\)/)
  // upstream steer leg untouched
  assert.match(client, /void bus\.steerSubmit\(sid, snapshot\)\.then\(\(delivered\) => \{/)
})

const { code: branchCode } = await transform(`function branch(){\n${client.slice(gi, gj)}\nreturn 'continued'\n}`, { loader: 'ts' })
const BP = ['sidRef', 'bootNow', 'bus', 'policyPassRef', 'statusPassRef', 'draftSnapshot', 'draftRef', 'submitDraftNow']
const runBranch = async ({ flag = true, verdict = { hold: false, matched: [] }, text = 'readme padho', hold = null, statusSpeech = false } = {}) => {
  const c = { policy: 0, resubmit: [], decisions: [] }
  const ui = { voiceHold: hold }
  const deps = {
    sidRef: { current: 'sess-1' },
    bootNow: () => ({ ...(flag ? { voiceGuard: true } : {}), ...(statusSpeech ? { statusSpeech: true } : {}) }),
    bus: {
      ui,
      setUi: (p) => Object.assign(ui, p),
      voicePolicy: async () => { c.policy++; return verdict },
      voicePolicyDecision: (sid, t2, d) => c.decisions.push([d, t2]),
    },
    policyPassRef: { current: null },
    statusPassRef: { current: null },
    draftSnapshot: text,
    draftRef: { current: text },
    submitDraftNow: (x) => c.resubmit.push(x),
  }
  const fn = vm.runInNewContext(`(function(${BP.join(',')}){\n${branchCode}\nreturn branch\n})`, {})(...BP.map((k) => deps[k]))
  const result = fn()
  await new Promise((r) => setTimeout(r, 10))
  const second = c.resubmit.length ? vm.runInNewContext(`(function(${BP.join(',')}){\n${branchCode}\nreturn branch\n})`, {})(...BP.map((k) => deps[k]))() : null
  return { c, result, second, ui, deps }
}

await t('client branch: flag off → upstream path, no request (rule 2)', async () => {
  const off = await runBranch({ flag: false, text: 'delete everything' })
  assert.equal(off.result, 'continued')
  assert.equal(off.c.policy, 0)
})

await t('client branch: cleared → normal path once (no second check); held → card, nothing sent', async () => {
  const ok = await runBranch({ verdict: { hold: false, matched: [] }, statusSpeech: true })
  assert.equal(ok.result, undefined)
  assert.deepEqual(ok.c.resubmit, ['readme padho'])
  assert.equal(ok.second, 'continued')
  assert.equal(ok.c.policy, 1)
  assert.equal(ok.deps.statusPassRef.current, 'readme padho') // status already checked once
  const held = await runBranch({ text: 'database mita do', verdict: { hold: true, reason: 'risky', matched: ['mita*'] } })
  assert.equal(held.result, undefined)
  assert.deepEqual(held.c.resubmit, [])
  assert.deepEqual(JSON.parse(JSON.stringify(held.ui.voiceHold)), { text: 'database mita do', reason: 'risky', matched: ['mita*'] })
  // host unreachable: bus.voicePolicy resolves to unchecked (fail closed) → card
  const unchecked = await runBranch({ verdict: { hold: true, reason: 'unchecked', matched: [] } })
  assert.equal(unchecked.ui.voiceHold.reason, 'unchecked')
  assert.deepEqual(unchecked.c.resubmit, [])
})

await t('rule 1: spoken "haan" / "yes" / "send" / "bhej do" / "confirm" while a card is open never sends', async () => {
  for (const said of ['haan', 'yes', 'send', 'haan bhej do', 'confirm karo', 'ok send it', 'हाँ भेजो']) {
    const draft = `database mita do ${said}`
    const r = await runBranch({ text: draft, hold: { text: 'database mita do', reason: 'risky', matched: ['mita*'] }, verdict: { hold: false, matched: [] } })
    assert.equal(r.result, undefined, said)
    assert.equal(r.c.policy, 0, 'no host check: the open card holds everything')
    assert.deepEqual(r.c.resubmit, [], said)
    assert.equal(r.ui.voiceHold.text, draft) // the card shows the newest text, still held
    assert.deepEqual(r.c.decisions, [['held', draft]])
  }
  // even a safe-looking appended draft is held while the card is open
  const r = await runBranch({ text: 'readme padho', hold: { text: 'x', reason: 'long', matched: [] } })
  assert.deepEqual(r.c.resubmit, [])
})

await t('rule 1: only a trusted on-screen click decides; the card and decide handler have no speech path', async () => {
  const card = readFileSync(src('voice-confirm-card.tsx'), 'utf8')
  const { code } = await transform(card.slice(card.indexOf('export function decideOnTrustedClick') + 'export '.length, card.indexOf('export function VoiceConfirmCard')), { loader: 'ts' })
  const decideOnTrustedClick = vm.runInNewContext(`${code}\ndecideOnTrustedClick`, {})
  const got = []
  const decide = (d) => got.push(d)
  assert.equal(decideOnTrustedClick({ nativeEvent: { isTrusted: false } }, decide, 'send'), false) // scripted click
  assert.equal(decideOnTrustedClick({}, decide, 'send'), false)
  assert.equal(decideOnTrustedClick(null, decide, 'send'), false)
  assert.equal(decideOnTrustedClick({ nativeEvent: { isTrusted: true } }, decide, 'send'), true)
  assert.deepEqual(got, ['send'])
  // decide is only reachable from onClick handlers
  const calls = card.match(/decideOnTrustedClick\(e, decide, '(send|edit|cancel)'\)/g) ?? []
  assert.equal(calls.length, 3)
  for (const line of card.split('\n').filter((l) => l.includes('decideOnTrustedClick(e'))) assert.match(line, /onClick=\{\(e\) => decideOnTrustedClick/)
  const cardCode = card.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(cardCode, /onSegment|onPartial|speech|transcript|statusQuery|voicePolicy\(/i)
  // client: policyDecide is assigned by the mic owner and only called by the card
  const uses = client.match(/policyDecide/g) ?? []
  assert.equal(uses.length, 3) // interface field, assignment, card prop
  assert.match(client, /bus\.policyDecide = decideVoiceHold/)
  assert.match(client, /<VoiceConfirmCard hold=\{b\.ui\.voiceHold\} decide=\{bus\.policyDecide\} \/>/)
  // the decide handler is the only place that sends a held prompt, and it never runs for speech
  const di = client.indexOf('const decideVoiceHold = (d: VoiceHoldDecision): void => {')
  const dj = client.indexOf('useEffect(() => {', di)
  const decideSrc = client.slice(di, dj)
  assert.match(decideSrc, /submitDraftNow\(text\)/)
  assert.equal((client.match(/decideVoiceHold/g) ?? []).length, 2) // definition + assignment to bus.policyDecide
})

await t('client decide handler (sandboxed): send → logged + sent once; edit → kept in draft; cancel → cleared, nothing sent', async () => {
  const di = client.indexOf('const decideVoiceHold = (d: VoiceHoldDecision): void => {')
  const dj = client.indexOf('useEffect(() => {', di)
  const { code } = await transform(client.slice(di, dj), { loader: 'ts' })
  const P = ['bus', 'sidRef', 'actionsRef', 'draftRef', 'policyPassRef', 'statusPassRef', 'bootNow', 'submitDraftNow']
  const run = (d) => {
    const c = { sent: [], drafts: [], log: [] }
    const ui = { voiceHold: { text: 'database mita do', reason: 'risky', matched: [] } }
    const deps = {
      bus: { ui, setUi: (p) => Object.assign(ui, p), voicePolicyDecision: (s, x, k) => c.log.push([k, x]) },
      sidRef: { current: 's' },
      actionsRef: { current: { setDraft: (v) => c.drafts.push(v) } },
      draftRef: { current: 'database mita do' },
      policyPassRef: { current: null },
      statusPassRef: { current: null },
      bootNow: () => ({}),
      submitDraftNow: (x) => c.sent.push(x),
    }
    const fn = vm.runInNewContext(`(function(${P.join(',')}){\n${code}\nreturn decideVoiceHold\n})`, {})(...P.map((k) => deps[k]))
    fn(d)
    fn(d) // a second click after the card closed does nothing
    return { c, ui, deps }
  }
  const s = run('send')
  assert.deepEqual(s.c.sent, ['database mita do'])
  assert.deepEqual(s.c.log, [['send', 'database mita do']])
  assert.equal(s.deps.policyPassRef.current, 'database mita do')
  assert.equal(s.ui.voiceHold, null)
  const e = run('edit')
  assert.deepEqual(e.c.sent, [])
  assert.deepEqual(e.c.drafts, [])
  assert.deepEqual(e.c.log, [['edit', 'database mita do']])
  const x = run('cancel')
  assert.deepEqual(x.c.sent, [])
  assert.deepEqual(x.c.drafts, [''])
  assert.deepEqual(x.c.log, [['cancel', 'database mita do']])
})

await t('rule 2 wiring: host flag, routes and settings view are gated; defaults are auto', () => {
  const host = readFileSync(src('index.ts'), 'utf8')
  assert.match(host, /effectivePolicyMode\(config\.voicePolicy, remoteAsrOn\(\)\) !== 'off' \|\| readBackOn\(config\.readBack, remoteAsrOn\(\)\) \|\| voiceAudit\.enabled\(\)/)
  assert.match(host, /enabled: \(\) => config\.enabled && voiceGuardOn\(\)/)
  assert.match(host, /quote: vset\.ttsEngine !== 'edge'/)
  assert.equal(D.mode, 'auto')
  assert.equal(READ_BACK_DEFAULTS.enabled, 'auto')
  assert.equal(READ_BACK_DEFAULTS.minWords, 25)
  const form = readFileSync(src('settings-form.tsx'), 'utf8')
  assert.match(form, /\{voiceAuditOn && <VoiceAuditView \/>\}/)
  assert.match(form, /setVoiceAuditOn\(data\?\.voiceAudit === true\)/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nvoice-policy：${passed} 项通过`)

/**
 * Maya patch E4: session voice commands — resolve by title without guessing, refuse archived/subagent
 * sessions, picker/confirm when unsure or risky, deliver via the public sessions service (prompt/steer),
 * feature-detected across dsh versions.
 * Run: node test/voice-sessions.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-vsess-'))
const entry = join(dir, 'entry.ts')
const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
writeFileSync(entry, `export * from ${JSON.stringify(src('voice-sessions.ts'))}\n`)
const out = join(dir, 'vs.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { resolveSessionByTitle, normTitle, readSessionCandidates, runSessionAction, deliverToSession, startNewSession, openSessionInUi } = await import(pathToFileURL(out).href)

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

const S = [
  { id: 'a', title: 'Marketing Report' },
  { id: 'b', title: 'Billing' },
  { id: 'c', title: 'Billing payouts' },
  { id: 'd', title: 'ClickGo postbacks', archived: true },
  { id: 'e', title: 'Research helper', origin: 'subagent', parentId: 'a' },
  { id: 'f', title: 'Campaign A' },
  { id: 'g', title: 'Campaign B' },
]

await t('resolve: exact title wins, partial unique match, ambiguous, none, refused (archived / subagent), current excluded', () => {
  assert.equal(normTitle('Marketing Session!'), 'marketing')
  assert.deepEqual(resolveSessionByTitle('marketing', S), { kind: 'one', id: 'a' })
  assert.deepEqual(resolveSessionByTitle('billing', S), { kind: 'one', id: 'b' }, 'exact beats partial')
  assert.deepEqual(resolveSessionByTitle('payouts', S), { kind: 'one', id: 'c' })
  assert.deepEqual(resolveSessionByTitle('campaign', S), { kind: 'ambiguous', ids: ['f', 'g'] })
  assert.deepEqual(resolveSessionByTitle('splitwise', S), { kind: 'none' })
  assert.deepEqual(resolveSessionByTitle('clickgo', S), { kind: 'refused', id: 'd', why: 'archived' })
  assert.deepEqual(resolveSessionByTitle('research', S), { kind: 'refused', id: 'e', why: 'subagent' })
  assert.deepEqual(resolveSessionByTitle('marketing', S, 'a'), { kind: 'none' })
})

/** Fake client ctx in the 0.2+/0.3 shape. */
function ctx02({ running = false, bound = false } = {}) {
  const prompts = []
  const opened = []
  let started = 0
  const face = { prompt: async (content, mode) => { prompts.push({ content, mode }); return { ok: true, value: { accepted: true } } }, getSnapshot: () => ({ running }) }
  const byId = Object.fromEntries(S.map((s) => [s.id, { id: s.id, displayTitle: s.title, origin: s.origin, parentId: s.parentId }]))
  return {
    prompts, opened, started: () => started,
    ctx: {
      sessions: {
        list: { getSnapshot: () => ({ ids: S.map((s) => s.id), byId }) },
        binding: (id) => (bound ? { session: face } : undefined),
        using: async (id, opts, op) => { assert.equal(opts.source, 'dshVoiceMode'); return op({ ready: Promise.resolve({ session: face }) }) },
      },
      get: (name) => {
        if (name === 'workspaces') return { list: { getSnapshot: () => ({ archivedSessionIds: ['d'] }) } }
        if (name === 'uiWorkspace') return { openSession: (id) => opened.push(id), startSession: () => { started++ } }
        return undefined
      },
    },
  }
}

const TXT = {
  pickTarget: 'pick', confirmSend: 'confirm?', send: 'Send', cancel: 'Cancel', notSent: 'not sent', noApi: 'no api',
  sent: (x) => `sent:${x}`, refused: (x) => `refused:${x}`, opened: (x) => `opened:${x}`,
}

await t('candidates: titles, archived from workspaces, subagent origin', () => {
  const c = readSessionCandidates(ctx02().ctx)
  assert.equal(c.length, S.length)
  assert.equal(c.find((x) => x.id === 'd').archived, true)
  assert.equal(c.find((x) => x.id === 'e').origin, 'subagent')
})

await t('tell: one match → delivered without picker (queue when idle, steer when running); retained via using() when not open', async () => {
  const f = ctx02()
  const pick = async () => { throw new Error('picker must not open') }
  assert.equal(await runSessionAction(f.ctx, { action: 'tell-session', target: 'marketing', message: 'report bana do' }, 'x', TXT, pick), 'sent:Marketing Report')
  assert.deepEqual(f.prompts, [{ content: [{ type: 'text', text: 'report bana do' }], mode: 'queue' }])
  const r = ctx02({ running: true, bound: true })
  await runSessionAction(r.ctx, { action: 'tell-session', target: 'billing', message: 'x' }, 'z', TXT, pick)
  assert.equal(r.prompts[0].mode, 'steer')
})

await t('tell: ambiguous / not found → picker; cancel → nothing sent; risky → confirm even for one match', async () => {
  const f = ctx02()
  let shown
  const cancel = async (o) => { shown = o; return null }
  assert.equal(await runSessionAction(f.ctx, { action: 'tell-session', target: 'campaign', message: 'pause' }, 'x', TXT, cancel), 'not sent')
  assert.deepEqual(shown.options.map((o) => o.id), ['f', 'g'])
  assert.equal(f.prompts.length, 0)
  await runSessionAction(f.ctx, { action: 'tell-session', target: 'nonexistent', message: 'hi' }, 'x', TXT, cancel)
  assert.ok(!shown.options.some((o) => o.id === 'd' || o.id === 'e'), 'picker never offers archived/subagent sessions')
  const choose = async (o) => o.options[1].id
  assert.equal(await runSessionAction(f.ctx, { action: 'tell-session', target: 'campaign', message: 'pause' }, 'x', TXT, choose), 'sent:Campaign B')
  let confirmShown = false
  const confirm = async (o) => { confirmShown = true; assert.equal(o.title, 'confirm?'); assert.match(o.detail, /delete/); return null }
  assert.equal(await runSessionAction(f.ctx, { action: 'tell-session', target: 'billing', message: 'delete invoices', confirm: true }, 'x', TXT, confirm), 'not sent')
  assert.equal(confirmShown, true)
  assert.equal(f.prompts.length, 1)
})

await t('archived / subagent targets are refused; switch opens the session; new session starts one', async () => {
  const f = ctx02()
  assert.equal(await runSessionAction(f.ctx, { action: 'tell-session', target: 'clickgo', message: 'x' }, 'x', TXT), 'refused:ClickGo postbacks')
  assert.equal(await runSessionAction(f.ctx, { action: 'switch-session', target: 'research' }, 'x', TXT), 'refused:Research helper')
  assert.equal(f.prompts.length, 0)
  assert.equal(await runSessionAction(f.ctx, { action: 'switch-session', target: 'marketing' }, 'x', TXT), 'opened:Marketing Report')
  assert.deepEqual(f.opened, ['a'])
  assert.equal(await runSessionAction(f.ctx, { action: 'new-session' }, 'x', TXT), '')
  assert.equal(f.started(), 1)
})

await t('older dsh (0.1.x): sessions.open / create fallback; no API → notice, nothing sent', async () => {
  const opened = []
  const old = { sessions: { open: (id) => opened.push(id), create: async () => 'new1' } }
  assert.equal(openSessionInUi(old, 'a'), true)
  assert.equal(await startNewSession(old), true)
  assert.deepEqual(opened, ['a', 'new1'])
  assert.equal(await deliverToSession({ sessions: {} }, 'a', 'x'), false)
  assert.equal(await runSessionAction({}, { action: 'switch-session', target: 'x' }, 'y', TXT), 'no api')
  assert.equal(await runSessionAction({}, { action: 'new-session' }, 'y', TXT), 'no api')
  // explicit ok:false = not delivered
  const bad = { sessions: { binding: () => ({ session: { prompt: async () => ({ ok: false }) } }) } }
  assert.equal(await deliverToSession(bad, 'a', 'x'), false)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nvoice-sessions：${passed} 项通过`)

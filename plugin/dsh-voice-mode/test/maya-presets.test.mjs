/**
 * Maya patch E5: one-click presets (default / office / offline / remote-phone).
 * - planPreset: each preset's panel patch; `default` = upstream values (checked against the host's real defaults);
 *   host-only keys only in the checklist; secrets never in a patch; host validation.
 * - warnings from the host env (session-log plugin, protocol, allowLan).
 * - diff / apply / undo round trip; a refused write stops the apply.
 * - readPresetEnv + route guards.
 * - The real VoicePresetsSection (hook harness): preview → apply → undo writes exactly the previewed keys.
 * Run: node test/maya-presets.test.mjs (listed in scripts/test-files.txt)
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { micRenderer } from './helpers/mic-renderer.mjs'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-presets-'))
const srcDir = fileURLToPath(new URL('../src/', import.meta.url))
const bundle = async (entry, name, stubs = {}) => {
  const outfile = join(dir, name)
  await build({
    entryPoints: [join(srcDir, entry)], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error',
    plugins: [{ name: 'stubs', setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => (stubs[a.path] ? { path: a.path, namespace: 'stub' } : undefined))
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }))
    } }],
  })
  return import(pathToFileURL(outfile).href)
}
const P = await bundle('voice-presets.ts', 'presets.mjs')
const H = await bundle('presets-host.ts', 'presets-host.mjs')
const RAS = await bundle('remote-asr-settings.ts', 'ras.mjs')
const lazyReact = ['useState', 'useRef', 'useEffect', 'useCallback', 'useSyncExternalStore', 'createElement']
  .map((k) => `export const ${k} = (...a) => globalThis.__micHooks.${k}(...a);`).join('\n') + "\nexport const Fragment = 'fragment';"
const F = await bundle('maya-access-form.tsx', 'form.mjs', { react: lazyReact })
test.after(() => rmSync(dir, { recursive: true, force: true }))

const indexSrc = readFileSync(join(srcDir, 'index.ts'), 'utf8')
const defaultsBlock = indexSrc.slice(indexSrc.indexOf('const VOICE_SETTINGS_DEFAULTS'), indexSrc.indexOf('...REMOTE_ASR_SETTING_DEFAULTS'))
const hostDefault = (k) => {
  const m = new RegExp(`\\n  ${k}: ([^,\\n]+),`).exec(defaultsBlock)
  assert.ok(m, `default for ${k} in index.ts`)
  return JSON.parse(m[1].replace(/'/g, '"'))
}

test('default preset = upstream values (host defaults), every Maya panel field cleared', () => {
  const plan = P.planPreset('default', '', {})
  for (const k of P.PANEL_PRESET_KEYS) {
    const expected = k.startsWith('remoteAsr') ? RAS.REMOTE_ASR_SETTING_DEFAULTS[k] : hostDefault(k)
    assert.deepEqual(plan.patch[k], expected, k)
  }
  assert.equal(plan.patch.remoteAsrBaseUrl, '')
  assert.equal(plan.patch.openaiBaseUrl, '')
  assert.equal(plan.warnings.length, 0)
})

const current = { ttsEngine: 'edge', voice: 'zh-CN-XiaoxiaoNeural', senseVoice: true, remoteAsrBaseUrl: '', remoteAsrLanguage: '', remoteAsrApiKey: '', openaiApiKey: '' }

test('office preset: Maya STT/TTS URLs from <maya-host>, YAML-only keys in the checklist', () => {
  const plan = P.planPreset('office', 'maya.lan', current)
  assert.equal(plan.patch.remoteAsrBaseUrl, 'http://maya.lan:8201/v1')
  assert.equal(plan.patch.openaiBaseUrl, 'http://maya.lan:8202/v1')
  assert.equal(plan.patch.ttsEngine, 'openai')
  assert.equal(plan.patch.openaiModel, 'maya')
  assert.equal(plan.patch.voice, 'Nivedita')
  assert.equal(plan.patch.senseVoice, false)
  assert.equal(plan.patch.remoteAsrOnFailure, 'drop')
  const yaml = plan.checklist.map((c) => c.yaml).join('\n')
  assert.match(yaml, /talker:\n {2}baseUrl: http:\/\/maya\.lan:8091\/v1\n {2}model: qwen4-35b-a3b/)
  assert.match(yaml, /voicePolicy:\n {2}mode: strict/)
  assert.match(yaml, /mayaTts:\n {2}stream: true/)
  assert.match(yaml, /allowedHosts:\n {2}- maya\.lan/)
  assert.doesNotMatch(yaml, /allowLan/, 'office keeps allowLan as is')
  for (const k of Object.keys(plan.patch)) assert.ok(P.PANEL_PRESET_KEYS.includes(k), `${k} is a panel key`)
  // a Maya voice the user already picked is kept
  assert.equal(P.planPreset('office', 'maya.lan', { ttsEngine: 'openai', voice: 'Aarav' }).patch.voice, 'Aarav')
})

test('offline preset: office + LLM correction off, warnings for session log / downloads / agent model', () => {
  const mounted = P.planPreset('offline', 'maya.lan', current, { sessionLog: 'mounted' })
  assert.equal(mounted.patch.llmCorrect, false)
  assert.equal(mounted.patch.ttsEngine, 'openai', 'no Edge')
  assert.ok(mounted.warnings.includes('sessionLogMounted'))
  assert.ok(mounted.warnings.includes('modelDownloads'))
  assert.ok(mounted.warnings.includes('agentModel'))
  assert.match(mounted.checklist.map((c) => c.yaml).join('\n'), /fallback: kokoro/)
  assert.ok(P.planPreset('offline', 'maya.lan', current, {}).warnings.includes('sessionLogUnknown'))
  const absent = P.planPreset('offline', 'maya.lan', current, { sessionLog: 'absent' })
  assert.ok(!absent.warnings.some((w) => w.startsWith('sessionLog')))
})

test('remote-phone preset: HTTPS / allowLan warnings, phone checklist', () => {
  const http = P.planPreset('remote-phone', '10.0.0.5', current, { protocol: 'http:', allowLan: false })
  assert.deepEqual(http.warnings, ['notHttps', 'allowLanOff'])
  assert.match(http.checklist.map((c) => c.yaml).join('\n'), /pushToTalk: true/)
  assert.ok(http.checklist.some((c) => c.label === 'presetCheckSpeaker'))
  assert.deepEqual(P.planPreset('remote-phone', '10.0.0.5', current, { protocol: 'https:', allowLan: true }).warnings, [])
  assert.deepEqual(P.planPreset('remote-phone', '10.0.0.5', current, {}).warnings, ['protocolUnknown'])
})

test('host input: name, IP, IPv6, pasted URL; rejects scheme junk, ports, credentials', () => {
  assert.equal(P.normalizeMayaHost(' Maya.LAN '), 'maya.lan')
  assert.equal(P.normalizeMayaHost('192.168.1.9'), '192.168.1.9')
  assert.equal(P.normalizeMayaHost('fd7a::5'), '[fd7a::5]')
  assert.equal(P.normalizeMayaHost('http://maya.lan:8201/v1'), 'maya.lan')
  assert.equal(P.normalizeMayaHost('http://u:p@maya.lan/'), null)
  assert.equal(P.normalizeMayaHost('maya.lan:8201'), null)
  assert.equal(P.normalizeMayaHost('maya lan'), null)
  assert.equal(P.normalizeMayaHost(''), null)
  assert.equal(P.planPreset('office', 'bad host', current), null)
  assert.equal(P.planPreset('office', '[fd7a::5]', current).patch.remoteAsrBaseUrl, 'http://[fd7a::5]:8201/v1')
  assert.equal(P.hostFromUrl('http://maya.lan:8201/v1'), 'maya.lan')
  assert.equal(P.hostFromUrl(''), '')
})

test('no preset ever writes a secret', async () => {
  for (const id of P.PRESET_IDS) {
    const plan = P.planPreset(id, 'maya.lan', current, { sessionLog: 'mounted', protocol: 'http:', allowLan: false })
    for (const s of P.SECRET_KEYS) assert.ok(!Object.hasOwn(plan.patch, s), `${id} writes ${s}`)
    const writes = []
    await P.applyRows((f, v) => { writes.push(f); return true }, { ...plan.patch, remoteAsrApiKey: 'x', openaiApiKey: 'y' })
    for (const s of P.SECRET_KEYS) assert.ok(!writes.includes(s))
  }
})

test('diff → apply → undo restores exactly the previous values; engine switched after its URL', async () => {
  const store = { ...current }
  const plan = P.planPreset('office', 'maya.lan', store)
  const rows = P.diffPlan(plan, store)
  assert.ok(rows.length >= 8)
  assert.ok(!rows.some((r) => r.key === 'remoteAsrLanguage'), 'unchanged keys are not in the diff')
  const order = []
  const set = (f, v) => { order.push(f); store[f] = v; return true }
  const r = await P.applyRows(set, Object.fromEntries(rows.map((x) => [x.key, x.to])))
  assert.equal(r.ok, true)
  assert.ok(order.indexOf('openaiBaseUrl') < order.indexOf('ttsEngine'))
  assert.equal(store.remoteAsrBaseUrl, 'http://maya.lan:8201/v1')
  await P.applyRows(set, P.undoPatch(rows))
  assert.deepEqual({ ...store }, { ...current, ...Object.fromEntries(rows.filter((x) => x.from === undefined).map((x) => [x.key, P.UPSTREAM_VALUES[x.key]])) })
  assert.equal(store.ttsEngine, 'edge')
  assert.equal(store.remoteAsrBaseUrl, '')
})

test('a refused write stops the apply', async () => {
  const writes = []
  const r = await P.applyRows((f) => { writes.push(f); return f === 'remoteAsrModel' ? false : true }, { remoteAsrBaseUrl: 'a', remoteAsrModel: 'b', ttsEngine: 'openai' })
  assert.equal(r.ok, false)
  assert.deepEqual(r.written, ['remoteAsrBaseUrl'])
  assert.ok(!writes.includes('ttsEngine'))
})

test('readPresetEnv: protocol, session-log service lookup, unknown on old dsh', () => {
  assert.deepEqual(H.readPresetEnv({ get: (n) => (n === 'sessionLogDeepSeek' ? {} : undefined), webServer: { protocol: 'https:' } }, true), { protocol: 'https:', sessionLog: 'mounted', allowLan: true })
  assert.deepEqual(H.readPresetEnv({ get: () => undefined, webServer: { protocol: 'http:' } }, false), { protocol: 'http:', sessionLog: 'absent', allowLan: false })
  assert.deepEqual(H.readPresetEnv({ webServer: {} }, false), { protocol: 'unknown', sessionLog: 'unknown', allowLan: false })
  assert.equal(H.readPresetEnv({ get: () => { throw new Error('x') } }, false).sessionLog, 'unknown')
})

test('presets/env route: guards first, GET only', () => {
  const out = []
  const mk = (deny) => H.createPresetEnvRoute({ env: () => ({ protocol: 'http:' }), denyNonLoopback: () => deny, denyCrossOrigin: () => false, respondJson: (_res, status, body) => out.push({ status, body }) })
  const res = { setHeader() {} }
  mk(true)({ method: 'GET' }, res)
  assert.equal(out.length, 0, 'non-loopback denied before anything')
  mk(false)({ method: 'POST' }, res)
  assert.equal(out.at(-1).status, 405)
  mk(false)({ method: 'GET' }, res)
  assert.deepEqual(out.at(-1), { status: 200, body: { protocol: 'http:' } })
})

// ------------------------------------------------------------------------------------------------
// Real component through the hook harness
// ------------------------------------------------------------------------------------------------
const textOf = (n) => (n == null || typeof n === 'boolean' ? '' : typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(textOf).join('') : textOf(n.props?.children))
const find = (n, pred) => {
  if (!n || typeof n !== 'object') return null
  if (Array.isArray(n)) { for (const c of n) { const f = find(c, pred); if (f) return f } return null }
  if (pred(n)) return n
  return find(n.props?.children, pred)
}
const findAll = (n, pred, acc = []) => {
  if (!n || typeof n !== 'object') return acc
  if (Array.isArray(n)) { for (const c of n) findAll(c, pred, acc); return acc }
  if (pred(n)) acc.push(n)
  findAll(n.props?.children, pred, acc)
  return acc
}

test('VoicePresetsSection: preview shows the diff + warnings, apply writes them, undo reverts', async () => {
  const r = micRenderer()
  const store = { ...current }
  const writes = []
  const score = { set(f, v) { writes.push([f, v]); store[f] = v; return Promise.resolve(true) } }
  const saved = { fetch: globalThis.fetch, location: globalThis.location, localStorage: globalThis.localStorage }
  const ls = new Map()
  globalThis.localStorage = { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v) }
  globalThis.location = { origin: 'http://localhost' }
  globalThis.fetch = async (url) => {
    assert.match(String(url), /\/voice-mode\/presets\/env$/)
    return { ok: true, json: async () => ({ protocol: 'http:', sessionLog: 'mounted', allowLan: false }) }
  }
  try {
    await r.mount(() => F.VoicePresetsSection({ score, value: { ...store }, inputStyle: {} }))
    const input = find(r.tree, (n) => n.type === 'input')
    input.props.onChange({ target: { value: 'maya.lan' } })
    await r.flush()
    find(r.tree, (n) => n.props?.['data-preset'] === 'offline').props.onClick()
    await r.flush()
    const preview = find(r.tree, (n) => n.props?.['data-dshvm'] === 'preset-preview')
    assert.ok(preview, 'preview shown')
    assert.equal(writes.length, 0, 'nothing written before Apply')
    const keys = findAll(preview, (n) => n.type === 'tr' && n.props?.['data-key']).map((n) => n.props['data-key'])
    assert.ok(keys.includes('remoteAsrBaseUrl') && keys.includes('ttsEngine'))
    const warnings = findAll(preview, (n) => n.props?.['data-warning']).map((n) => n.props['data-warning'])
    assert.ok(warnings.includes('sessionLogMounted'))
    assert.match(textOf(preview), /qwen4-35b-a3b/)
    assert.equal(ls.get('dsh-voice-mode.mayaHost'), 'maya.lan', 'host remembered for next time')
    find(r.tree, (n) => n.props?.['data-dshvm'] === 'preset-apply').props.onClick()
    await r.flush()
    assert.deepEqual(writes.map((w) => w[0]).sort(), [...keys].sort(), 'apply writes exactly the previewed keys')
    assert.equal(store.remoteAsrBaseUrl, 'http://maya.lan:8201/v1')
    assert.ok(!writes.some(([f]) => /ApiKey/.test(f)))
    writes.length = 0
    find(r.tree, (n) => n.props?.['data-dshvm'] === 'preset-undo').props.onClick()
    await r.flush()
    assert.deepEqual(writes.map((w) => w[0]).sort(), [...keys].sort())
    assert.equal(store.remoteAsrBaseUrl, '')
    assert.equal(store.ttsEngine, 'edge')
    assert.equal(find(r.tree, (n) => n.props?.['data-dshvm'] === 'preset-undo'), null, 'one undo only')
  } finally {
    r.close()
    Object.assign(globalThis, saved)
  }
})

test('VoicePresetsSection: invalid host shows an error and writes nothing', async () => {
  const r = micRenderer()
  const writes = []
  const saved = { fetch: globalThis.fetch, location: globalThis.location }
  globalThis.location = { origin: 'http://localhost' }
  globalThis.fetch = async () => ({ ok: false, json: async () => ({}) })
  try {
    await r.mount(() => F.VoicePresetsSection({ score: { set: (f) => writes.push(f) }, value: {}, inputStyle: {} }))
    find(r.tree, (n) => n.props?.['data-preset'] === 'office').props.onClick()
    await r.flush()
    assert.equal(find(r.tree, (n) => n.type === 'input').props['aria-invalid'], true)
    assert.equal(find(r.tree, (n) => n.props?.['data-dshvm'] === 'preset-preview'), null)
    assert.equal(writes.length, 0)
  } finally {
    r.close()
    Object.assign(globalThis, saved)
  }
})

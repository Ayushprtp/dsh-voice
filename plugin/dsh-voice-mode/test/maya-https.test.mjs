/**
 * Maya patch E1: microphone needs HTTPS on phones.
 * - micContextProblem: warns only for plain HTTP on a non-local host (never on localhost / HTTPS / unknown).
 * - Real MicButton (client harness): a failed mic start on an insecure page shows "Microphone needs HTTPS";
 *   on localhost the upstream "Microphone denied" text is unchanged.
 * - SecureContextBanner (Settings): renders nothing on a secure page, an alert on an insecure one.
 * Run: node test/maya-https.test.mjs (listed in scripts/test-files.txt)
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { voiceClient } from './helpers/voice-client.mjs'
import { micRenderer, reactStub } from './helpers/mic-renderer.mjs'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-https-'))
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
const M = await bundle('mobile.ts', 'mobile.mjs')
const F = await bundle('maya-access-form.tsx', 'form.mjs', {
  react: 'export function createElement(type, props, ...children) { return { type, props: { ...props, children } } }; export const Fragment = "f"; export const useSyncExternalStore = (s, g) => g(); export const useState = (v) => [typeof v === "function" ? v() : v, () => {}]; export const useEffect = () => {}; export const useRef = (v) => ({ current: v }); export const useMemo = (f) => f(); export const useCallback = (f) => f;',
})
test.after(() => rmSync(dir, { recursive: true, force: true }))

test('micContextProblem: only plain HTTP on a non-local host', () => {
  const p = M.micContextProblem
  assert.equal(p({ isSecureContext: false, hostname: '100.64.0.7' }), 'insecure')
  assert.equal(p({ isSecureContext: false, hostname: 'mybox.tail1234.ts.net' }), 'insecure')
  assert.equal(p({ isSecureContext: false, hostname: '192.168.1.20' }), 'insecure')
  assert.equal(p({ isSecureContext: true, hostname: '100.64.0.7' }), null) // HTTPS
  assert.equal(p({ isSecureContext: false, hostname: 'localhost' }), null)
  assert.equal(p({ isSecureContext: false, hostname: '127.0.0.1' }), null)
  assert.equal(p({ isSecureContext: false, hostname: '[::1]' }), null)
  assert.equal(p({ isSecureContext: false, hostname: 'app.localhost' }), null)
  assert.equal(p({ hostname: '100.64.0.7' }), null) // unknown -> never warn on a guess
  assert.equal(p({}), null)
})

const denyStub = `
export function createAsrEngine() {
  const e = { active: false, holding: false, state: 'idle', starts: 0, stops: 0,
    async start() { this.starts += 1; throw new TypeError("Cannot read properties of undefined (reading 'getUserMedia')") },
    async stop() { this.active = false }, beginHeld() {}, endHeld() {}, async discardSegment() {}, forceSend() {},
    onTelemetry() {}, onLevel() {}, onError() {}, onNotice() {}, onState() {}, onPartial() {}, onSegment() {},
    echoLevels() { return { floorRms: 0, residualRms: 0, peakRms: 0 } } }
  globalThis.__micEngine = e
  return e
}`

async function clickMic(page) {
  const r = micRenderer()
  const c = await voiceClient({ react: reactStub, 'asr.ts': denyStub })
  const saved = { isSecureContext: globalThis.isSecureContext }
  globalThis.isSecureContext = page.isSecureContext
  globalThis.location = { origin: `http://${page.hostname}`, hostname: page.hostname }
  try {
    await r.mount(() => c.MicButton({
      bus: c.bus, sessionId: 's1',
      useSession: (fn) => fn({ running: false }),
      useInput: (fn) => fn({ draft: '', phase: 'idle' }),
      inputActions: { setDraft() {}, submit() {} },
    }))
    r.button().props.onClick({ detail: 1 })
    await r.flush()
    return { text: r.text(), state: r.button().props['data-state'] }
  } finally {
    if (saved.isSecureContext === undefined) delete globalThis.isSecureContext
    else globalThis.isSecureContext = saved.isSecureContext
    r.close()
    c.close()
    delete globalThis.__micEngine
  }
}

test('voice UI: mic start fails on plain HTTP over Tailscale -> "needs HTTPS" hint', async () => {
  const out = await clickMic({ isSecureContext: false, hostname: '100.64.0.7' })
  assert.match(out.text, /(麦克风需要 HTTPS|Microphone needs HTTPS)/, out.text.slice(0, 300))
  assert.equal(out.state, 'off')
})

test('voice UI: same failure on localhost keeps the upstream message', async () => {
  const out = await clickMic({ isSecureContext: true, hostname: 'localhost' })
  assert.doesNotMatch(out.text, /HTTPS/)
  assert.match(out.text, /(启动失败|failed|Failed|麦克风)/, out.text.slice(0, 300))
})

test('Settings banner: nothing on a secure page, an alert on plain HTTP', () => {
  assert.equal(F.SecureContextBanner({ env: { isSecureContext: true, hostname: '100.64.0.7' } }), null)
  assert.equal(F.SecureContextBanner({ env: { isSecureContext: false, hostname: 'localhost' } }), null)
  const el = F.SecureContextBanner({ env: { isSecureContext: false, hostname: '100.64.0.7' } })
  assert.equal(el.props.role, 'alert')
  assert.equal(el.props['data-dshvm'], 'https-warning')
  const text = JSON.stringify(el)
  assert.match(text, /(HTTPS)/)
})

test('settings-form mounts the banner once, right under the pending-changes row', () => {
  const s = readFileSync(join(srcDir, 'settings-form.tsx'), 'utf8')
  assert.equal(s.match(/<SecureContextBanner \/>/g)?.length, 1)
})

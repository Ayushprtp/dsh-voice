/**
 * Maya patch E2: mobile UX — push-to-talk pad, screen wake lock, `mobile` config.
 * - mobileBootPayload / parseMobileBoot / resolveMobile / isTouchDevice: 'auto' = touch devices AND Maya active;
 *   Maya off + defaults → no `mobile` key (upstream /config payload unchanged).
 * - createWakeLockKeeper with a fake navigator.wakeLock: acquire, re-acquire on visibilitychange, release on stop,
 *   graceful when unsupported or refused, stop while the request is pending.
 * - PTT gesture state machine (hold / release / slide-up cancel / short tap / second finger).
 * - Real MicButton + bus (client harness): pad appears only on touch devices with the `mobile` key, drives
 *   beginHeld/endHeld, engine runs in hold mode, wake lock held while on and released on exit; nothing new on
 *   desktop or without the key.
 * Run: node test/maya-mobile.test.mjs (listed in scripts/test-files.txt)
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { voiceClient } from './helpers/voice-client.mjs'
import { micRenderer, reactStub } from './helpers/mic-renderer.mjs'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-mobile-'))
const outfile = join(dir, 'mobile.mjs')
await build({ entryPoints: [fileURLToPath(new URL('../src/mobile.ts', import.meta.url))], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error' })
const M = await import(pathToFileURL(outfile).href)
test.after(() => rmSync(dir, { recursive: true, force: true }))

test('mobileBootPayload: rule 2 (Maya off + defaults = no key), auto, explicit', () => {
  assert.equal(M.mobileBootPayload(undefined, false), null)
  assert.equal(M.mobileBootPayload({ pushToTalk: 'auto', wakeLock: 'auto' }, false), null)
  assert.deepEqual(M.mobileBootPayload({ pushToTalk: 'auto', wakeLock: 'auto' }, true), { pushToTalk: 'touch', wakeLock: 'touch' })
  assert.deepEqual(M.mobileBootPayload({ pushToTalk: true, wakeLock: 'auto' }, false), { pushToTalk: true, wakeLock: false })
  assert.equal(M.mobileBootPayload({ pushToTalk: false, wakeLock: false }, true), null)
  assert.deepEqual(M.mobileBootPayload({ pushToTalk: false, wakeLock: true }, true), { pushToTalk: false, wakeLock: true })
})

test('parseMobileBoot: strict, unknown = off', () => {
  assert.equal(M.parseMobileBoot(undefined), undefined)
  assert.equal(M.parseMobileBoot('x'), undefined)
  assert.equal(M.parseMobileBoot({ pushToTalk: 'yes', wakeLock: 1 }), undefined)
  assert.deepEqual(M.parseMobileBoot({ pushToTalk: 'touch', wakeLock: true }), { pushToTalk: 'touch', wakeLock: true })
})

test('isTouchDevice / resolveMobile', () => {
  assert.equal(M.isTouchDevice({ coarsePointer: true, maxTouchPoints: 5 }), true)
  assert.equal(M.isTouchDevice({ coarsePointer: false, maxTouchPoints: 10, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome' }), false) // touch laptop
  assert.equal(M.isTouchDevice({ coarsePointer: false, maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile' }), true)
  assert.equal(M.isTouchDevice({}), false)
  assert.deepEqual(M.resolveMobile(undefined, true), { pushToTalk: false, wakeLock: false })
  assert.deepEqual(M.resolveMobile({ pushToTalk: 'touch', wakeLock: 'touch' }, false), { pushToTalk: false, wakeLock: false })
  assert.deepEqual(M.resolveMobile({ pushToTalk: 'touch', wakeLock: 'touch' }, true), { pushToTalk: true, wakeLock: true })
  assert.deepEqual(M.resolveMobile({ pushToTalk: true, wakeLock: false }, false), { pushToTalk: true, wakeLock: false })
})

function fakeWakeLock({ reject = false, defer = false } = {}) {
  const log = { requests: 0, releases: 0 }
  const listeners = new Set()
  const doc = {
    visibilityState: 'visible',
    addEventListener(_t, fn) { listeners.add(fn) },
    removeEventListener(_t, fn) { listeners.delete(fn) },
    setVisible(v) { this.visibilityState = v ? 'visible' : 'hidden'; for (const fn of listeners) fn() },
    listeners,
  }
  const sentinels = []
  let pendingResolve = null
  const api = {
    request() {
      log.requests++
      if (reject) return Promise.reject(new DOMException('battery saver', 'NotAllowedError'))
      const s = {
        released: false, onRelease: [],
        addEventListener(_t, fn) { this.onRelease.push(fn) },
        async release() { if (this.released) return; this.released = true; log.releases++; for (const fn of this.onRelease) fn() },
        browserRelease() { this.released = true; for (const fn of this.onRelease) fn() },
      }
      sentinels.push(s)
      if (defer) return new Promise((r) => { pendingResolve = () => r(s) })
      return Promise.resolve(s)
    },
  }
  return { api, doc, log, sentinels, resolvePending: () => pendingResolve?.() }
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }

test('wake lock: acquire, re-acquire after the tab is hidden and shown, release on stop', async () => {
  const f = fakeWakeLock()
  const k = M.createWakeLockKeeper({ wakeLock: f.api, document: f.doc })
  assert.equal(k.supported, true)
  k.start(); await tick()
  assert.equal(f.log.requests, 1)
  assert.equal(k.held(), true)
  k.start(); await tick()
  assert.equal(f.log.requests, 1, 'start twice = one lock')
  // browser drops the lock when the page is hidden
  f.sentinels[0].browserRelease(); f.doc.setVisible(false); await tick()
  assert.equal(k.held(), false)
  assert.equal(f.log.requests, 1, 'no request while hidden')
  f.doc.setVisible(true); await tick()
  assert.equal(f.log.requests, 2)
  assert.equal(k.held(), true)
  k.stop(); await tick()
  assert.equal(f.log.releases, 1)
  assert.equal(k.held(), false)
  assert.equal(f.doc.listeners.size, 0, 'visibility listener removed')
  f.doc.setVisible(true); await tick()
  assert.equal(f.log.requests, 2, 'no re-acquire after stop')
})

test('wake lock: unsupported browser and refused request are silent', async () => {
  const k = M.createWakeLockKeeper({ document: fakeWakeLock().doc })
  assert.equal(k.supported, false)
  k.start(); k.stop()
  const f = fakeWakeLock({ reject: true })
  const errors = []
  const k2 = M.createWakeLockKeeper({ wakeLock: f.api, document: f.doc }, (e) => errors.push(e.name))
  k2.start(); await tick()
  assert.deepEqual(errors, ['NotAllowedError'])
  assert.equal(k2.held(), false)
  k2.stop()
})

test('wake lock: stop while the request is pending releases the late lock', async () => {
  const f = fakeWakeLock({ defer: true })
  const k = M.createWakeLockKeeper({ wakeLock: f.api, document: f.doc })
  k.start(); await tick()
  k.stop()
  f.resolvePending(); await tick()
  assert.equal(f.log.releases, 1)
  assert.equal(k.held(), false)
})

test('PTT gesture: hold-release sends, short tap and slide-up cancel, second finger ignored', () => {
  const s = M.pttInitial()
  assert.equal(M.pttDown(s, { pointerId: 1, clientY: 500, button: 0 }, 1000), 'begin')
  assert.equal(M.pttDown(s, { pointerId: 2, clientY: 500, button: 0 }, 1010), 'none')
  assert.equal(M.pttUp(s, { pointerId: 2 }, 1100), 'none')
  assert.equal(M.pttMove(s, { pointerId: 1, clientY: 470 }), 'none')
  assert.equal(M.pttUp(s, { pointerId: 1 }, 1000 + M.PTT_MIN_HOLD_MS), 'send')
  assert.equal(M.pttDown(s, { pointerId: 3, clientY: 500, button: 0 }, 2000), 'begin')
  assert.equal(M.pttUp(s, { pointerId: 3 }, 2100), 'cancel', 'short tap sends nothing')
  assert.equal(M.pttDown(s, { pointerId: 4, clientY: 500, button: 0 }, 3000), 'begin')
  assert.equal(M.pttMove(s, { pointerId: 4, clientY: 500 - M.PTT_CANCEL_SLIDE_PX }), 'cancel')
  assert.equal(M.pttUp(s, { pointerId: 4 }, 4000), 'none')
  assert.equal(M.pttDown(s, { pointerId: 5, clientY: 0, button: 2 }, 5000), 'none', 'right button')
  assert.equal(M.pttDown(s, { pointerId: 6, clientY: 0, button: 0, isPrimary: false }, 5000), 'none')
  assert.equal(M.pttDown(s, { pointerId: 7, clientY: 0, button: 0 }, 6000), 'begin')
  assert.equal(M.pttCancel(s), 'cancel')
  assert.equal(M.pttCancel(s), 'none')
})

// ---------------------------------------------------------------------------------------------------------------
// Real MicButton + bus
// ---------------------------------------------------------------------------------------------------------------
const engineStub = `export function createAsrEngine(options) {
  const e={options,active:false,holding:false,state:'idle',starts:0,stops:0,held:[],
    async start(){this.active=true;this.starts++;this.state='listening'},async stop(){this.active=false;this.stops++;this.holding=false},
    beginHeld(){if(this.active){this.holding=true;this.held.push('begin')}},endHeld(c=false){this.holding=false;this.held.push(c?'cancel':'send')},async discardSegment(){},forceSend(){},
    onTelemetry(){},onLevel(){},onError(){},onNotice(){},onState(fn){this.stateFn=fn},onPartial(fn){this.partialFn=fn},onSegment(fn){this.segmentFn=fn},
    echoLevels(){return {floorRms:0,residualRms:0,peakRms:0}},
  };globalThis.__micEngine=e;return e
}`

const findPad = (n) => {
  if (!n || typeof n !== 'object') return null
  if (Array.isArray(n)) { for (const c of n) { const f = findPad(c); if (f) return f } return null }
  if (n.props?.['data-dshvm'] === 'ptt') return n
  // function components are left unrendered by the harness: render them here
  if (typeof n.type === 'function') return findPad(n.type(n.props))
  return findPad(n.props?.children)
}

async function scenario({ touch, mobile }) {
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const savedMM = globalThis.matchMedia
  const f = fakeWakeLock()
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { maxTouchPoints: touch ? 5 : 0, userAgent: touch ? 'Android Mobile' : 'X11 Linux', wakeLock: f.api } })
  globalThis.matchMedia = (q) => ({ matches: touch && q === '(pointer: coarse)' })
  const r = micRenderer()
  const c = await voiceClient({ react: reactStub, 'asr.ts': engineStub })
  const baseFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/voice-mode/config')) {
      return { ok: true, status: 200, json: async () => ({ mode: 'toggle', ...(mobile ? { mobile } : {}) }) }
    }
    return baseFetch(url, init)
  }
  globalThis.document.addEventListener = f.doc.addEventListener.bind(f.doc)
  globalThis.document.removeEventListener = f.doc.removeEventListener.bind(f.doc)
  globalThis.document.visibilityState = 'visible'
  await r.mount(() => c.MicButton({
    bus: c.bus, sessionId: 's1',
    useSession: (fn) => fn({ running: false }),
    useInput: (fn) => fn({ draft: '', phase: 'idle' }),
    inputActions: { setDraft() {}, submit() {} },
  }))
  r.button().props.onClick({ detail: 1 })
  await r.flush()
  return {
    r, c, f,
    pad: () => findPad(r.tree),
    async exit() { r.button().props.onClick({ detail: 1 }); await r.advance(3000) },
    close() {
      globalThis.fetch = baseFetch
      r.close(); c.close()
      delete globalThis.__micEngine
      if (savedNav) Object.defineProperty(globalThis, 'navigator', savedNav)
      else delete globalThis.navigator
      if (savedMM === undefined) delete globalThis.matchMedia
      else globalThis.matchMedia = savedMM
    },
  }
}

test('phone + Maya active: pad drives held segments, engine in hold mode, wake lock held then released', async () => {
  const s = await scenario({ touch: true, mobile: { pushToTalk: 'touch', wakeLock: 'touch' } })
  try {
    const eng = globalThis.__micEngine
    assert.equal(eng.starts, 1)
    assert.equal(eng.options.mode, 'hold', 'mic records only while the pad is held')
    assert.equal(s.r.button().props['data-state'] !== 'off', true)
    let pad = s.pad()
    assert.ok(pad, 'pad rendered')
    assert.match(pad.props['aria-label'], /(Push to talk|按住说话)/)
    assert.equal(pad.props.style.touchAction, 'none')
    const ev = (o) => ({ pointerId: 1, clientY: 600, button: 0, isPrimary: true, currentTarget: {}, preventDefault() {}, ...o })
    // (the harness does not mount function components: one rendered pad element = one gesture state)
    pad.props.onPointerDown(ev())
    await s.r.flush()
    assert.deepEqual(eng.held, ['begin'])
    assert.equal(s.pad().props['aria-pressed'], true)
    await s.r.advance(400)
    pad.props.onPointerUp(ev())
    await s.r.flush()
    assert.deepEqual(eng.held, ['begin', 'send'])
    assert.equal(s.pad().props['aria-pressed'], false)
    // slide up cancels
    pad = s.pad()
    pad.props.onPointerDown(ev({ pointerId: 2 }))
    pad.props.onPointerMove(ev({ pointerId: 2, clientY: 500 }))
    await s.r.flush()
    assert.deepEqual(eng.held.slice(2), ['begin', 'cancel'])
    assert.equal(s.f.log.requests, 1, 'wake lock requested while voice mode is on')
    await s.exit()
    assert.equal(s.f.log.releases, 1, 'wake lock released on exit')
    assert.equal(s.pad(), null, 'pad gone after exit')
  } finally {
    s.close()
  }
})

test('desktop with the same config: no pad, no wake lock, toggle engine (upstream)', async () => {
  const s = await scenario({ touch: false, mobile: { pushToTalk: 'touch', wakeLock: 'touch' } })
  try {
    assert.equal(globalThis.__micEngine.options.mode, 'toggle')
    assert.equal(s.pad(), null)
    assert.equal(s.f.log.requests, 0)
  } finally {
    s.close()
  }
})

test('rule 2: phone but no `mobile` key in /config (Maya off): nothing new', async () => {
  const s = await scenario({ touch: true, mobile: null })
  try {
    assert.equal(globalThis.__micEngine.options.mode, 'toggle')
    assert.equal(s.pad(), null)
    assert.equal(s.f.log.requests, 0)
  } finally {
    s.close()
  }
})

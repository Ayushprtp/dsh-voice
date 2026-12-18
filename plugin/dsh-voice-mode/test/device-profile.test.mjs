/**
 * Maya patch D2: device classification (headset / speaker, phone / desktop) and per-device barge-in floors.
 * Imports the real src/device-profile.ts (type stripping); wiring checks read src/index.ts, src/client.tsx,
 * src/settings-form.tsx and src/asr.ts. Real echo-cancellation behaviour is a human check
 * (docs/maya-aec-checklist.md); nothing here can prove it.
 * Run: node test/device-profile.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  classifyDevice, bargeInFloors, applyBargeInFloors, deviceHintKey, detectDeviceProfile, deviceTuningActive,
  BARGE_IN_FLOORS, DEVICE_TUNING_DEFAULTS,
} from '../src/device-profile.ts'

const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

const UA = {
  chromeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  electron: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) dsh/0.3.0 Chrome/130.0.0.0 Electron/33.0.0 Safari/537.36',
}

await t('table: device classification from labels and user agent', () => {
  const cases = [
    [{ userAgent: UA.chromeWin, outputLabel: 'Default - Speakers (Realtek(R) Audio)', inputLabel: 'Default - Microphone Array (Realtek(R) Audio)' }, 'desktop', 'speaker'],
    [{ userAgent: UA.chromeWin, outputLabel: 'Default - Headphones (Jabra Evolve 20 MS)', inputLabel: 'Default - Headset Microphone (Jabra Evolve 20 MS)' }, 'desktop', 'headset'],
    [{ userAgent: UA.edgeWin, outputLabel: 'Default - Headset Earphone (Plantronics C320)', inputLabel: '' }, 'desktop', 'headset'],
    [{ userAgent: UA.chromeMac, outputLabel: 'Default - MacBook Pro Speakers (Built-in)', inputLabel: 'Default - MacBook Pro Microphone (Built-in)' }, 'desktop', 'speaker'],
    [{ userAgent: UA.chromeMac, outputLabel: 'Default - AirPods Pro', inputLabel: 'Default - MacBook Pro Microphone (Built-in)' }, 'desktop', 'headset'],
    [{ userAgent: UA.chromeWin, outputLabel: 'Default - DELL U2720Q (HDMI)', inputLabel: '' }, 'desktop', 'speaker'],
    [{ userAgent: UA.chromeWin, outputLabel: '', inputLabel: 'Bluetooth Hands-Free (WH-1000XM4)' }, 'desktop', 'headset'],
    [{ userAgent: UA.chromeWin, outputLabel: '', inputLabel: '' }, 'desktop', 'unknown'],
    [{ userAgent: UA.android, outputLabel: '', inputLabel: 'Speakerphone' }, 'mobile', 'speaker'],
    [{ userAgent: UA.android, outputLabel: '', inputLabel: 'Bluetooth headset' }, 'mobile', 'headset'],
    [{ userAgent: UA.android, outputLabel: '', inputLabel: 'Default' }, 'mobile', 'unknown'],
    [{ userAgent: UA.iphone, outputLabel: '', inputLabel: 'iPhone Microphone' }, 'mobile', 'unknown'],
    [{ userAgent: UA.electron, outputLabel: 'Default - Speakers (USB Audio)', inputLabel: '' }, 'desktop', 'speaker'],
    [{ userAgent: UA.chromeWin, uaMobile: true, inputLabel: '' }, 'mobile', 'unknown'],
  ]
  for (const [input, form, route] of cases) {
    const p = classifyDevice(input)
    assert.equal(`${p.form}/${p.route}`, `${form}/${route}`, JSON.stringify(input))
  }
})
await t('floors: headset none, desktop speaker 8 dB / 3 frames, phone 9 dB / 4 frames, unknown desktop none', () => {
  assert.deepEqual(bargeInFloors({ form: 'desktop', route: 'headset', basis: '' }), { echoGateDb: 0, confirmFrames: 0 })
  assert.deepEqual(bargeInFloors({ form: 'mobile', route: 'headset', basis: '' }), { echoGateDb: 0, confirmFrames: 0 })
  assert.deepEqual(bargeInFloors({ form: 'desktop', route: 'speaker', basis: '' }), BARGE_IN_FLOORS.speaker)
  assert.deepEqual(bargeInFloors({ form: 'mobile', route: 'speaker', basis: '' }), BARGE_IN_FLOORS.mobile)
  assert.deepEqual(bargeInFloors({ form: 'mobile', route: 'unknown', basis: '' }), BARGE_IN_FLOORS.mobile)
  assert.deepEqual(bargeInFloors({ form: 'desktop', route: 'unknown', basis: '' }), { echoGateDb: 0, confirmFrames: 0 })
  assert.deepEqual(BARGE_IN_FLOORS, { speaker: { echoGateDb: 8, confirmFrames: 3 }, mobile: { echoGateDb: 9, confirmFrames: 4 } })
})
await t('applyBargeInFloors: floors only raise, never lower; echo gate capped at 12 dB; no floor = identity', () => {
  assert.deepEqual(applyBargeInFloors({ echoGateDb: 6, confirmFrames: 3 }, { echoGateDb: 8, confirmFrames: 3 }), { echoGateDb: 8, confirmFrames: 3 })
  assert.deepEqual(applyBargeInFloors({ echoGateDb: 11, confirmFrames: 1 }, { echoGateDb: 9, confirmFrames: 4 }), { echoGateDb: 11, confirmFrames: 4 })
  assert.deepEqual(applyBargeInFloors({ echoGateDb: 12, confirmFrames: 5 }, { echoGateDb: 20, confirmFrames: 0 }), { echoGateDb: 12, confirmFrames: 5 })
  for (const g of [3, 6, 12]) for (const f of [1, 2, 3]) assert.deepEqual(applyBargeInFloors({ echoGateDb: g, confirmFrames: f }, { echoGateDb: 0, confirmFrames: 0 }), { echoGateDb: g, confirmFrames: f })
})
await t('hint keys', () => {
  assert.equal(deviceHintKey({ form: 'mobile', route: 'unknown', basis: '' }), 'deviceHintMobile')
  assert.equal(deviceHintKey({ form: 'desktop', route: 'speaker', basis: '' }), 'deviceHintSpeaker')
  assert.equal(deviceHintKey({ form: 'mobile', route: 'headset', basis: '' }), 'deviceHintHeadset')
  assert.equal(deviceHintKey({ form: 'desktop', route: 'unknown', basis: '' }), null)
})
await t('detectDeviceProfile: default devices, no mediaDevices, throws, hangs (bounded), never asks permission', async () => {
  const devices = [
    { kind: 'audioinput', deviceId: 'default', label: 'Default - Microphone (Realtek)' },
    { kind: 'audioinput', deviceId: 'abc', label: 'Headset Microphone (Jabra)' },
    { kind: 'audiooutput', deviceId: 'default', label: 'Default - Headphones (Jabra)' },
    { kind: 'videoinput', deviceId: 'cam', label: 'HD Camera' },
  ]
  let calls = 0
  const nav = { userAgent: UA.chromeWin, mediaDevices: { enumerateDevices: async () => { calls++; return devices }, getUserMedia: () => { throw new Error('must not be called') } } }
  assert.deepEqual(await detectDeviceProfile(nav), { form: 'desktop', route: 'headset', basis: 'Default - Headphones (Jabra)' })
  assert.equal(calls, 1)
  assert.deepEqual(await detectDeviceProfile({ userAgent: UA.android }), { form: 'mobile', route: 'unknown', basis: '' })
  assert.deepEqual(await detectDeviceProfile(undefined), { form: 'desktop', route: 'unknown', basis: '' })
  assert.deepEqual(await detectDeviceProfile({ userAgent: UA.android, mediaDevices: { enumerateDevices: async () => { throw new Error('x') } } }), { form: 'mobile', route: 'unknown', basis: '' })
  const t0 = Date.now()
  const hung = await detectDeviceProfile({ userAgent: UA.chromeWin, mediaDevices: { enumerateDevices: () => new Promise(() => {}) } }, 50)
  assert.equal(hung.route, 'unknown')
  assert.ok(Date.now() - t0 < 1000)
  // Labels empty before permission (Chrome) → unknown, no floors on desktop.
  const noLabels = await detectDeviceProfile({ userAgent: UA.chromeWin, mediaDevices: { enumerateDevices: async () => devices.map((d) => ({ ...d, label: '' })) } })
  assert.equal(noLabels.route, 'unknown')
})
await t('rule 2: deviceTuning auto = only with remote ASR', () => {
  assert.deepEqual({ ...DEVICE_TUNING_DEFAULTS }, { enabled: 'auto' })
  assert.equal(deviceTuningActive(undefined, false), false)
  assert.equal(deviceTuningActive(undefined, true), true)
  assert.equal(deviceTuningActive({ enabled: false }, true), false)
  assert.equal(deviceTuningActive({ enabled: true }, false), true)
})
await t('wiring: host flag only when on; client floors only with the flag; settings hint; asr constraints unchanged', () => {
  const index = readFileSync(src('index.ts'), 'utf8')
  assert.match(index, /\.\.\.\(deviceTuningActive\(config\.deviceTuning, remoteAsrOn\(\)\) \? \{ deviceTuning: true \} : \{\}\),/)
  assert.match(index, /deviceTuning: DeviceTuningSchema,/)
  const client = readFileSync(src('client.tsx'), 'utf8')
  assert.match(client, /\.\.\.\(c\.deviceTuning === true \? \{ deviceTuning: true \} : \{\}\),/)
  assert.match(client, /cfg\.deviceTuning === true \? await detectDeviceProfile\(navigator\) : null/)
  assert.match(client, /deviceProfile \? bargeInFloors\(deviceProfile\) : \{ echoGateDb: 0, confirmFrames: 0 \}/)
  assert.equal((client.match(/echoGateDb: cfg\.echoGateDb,\n/g) ?? []).length, 0, 'the ASR engine, debug log and fixture get the effective value')
  assert.equal((client.match(/echoGateDb: tuned\.echoGateDb/g) ?? []).length, 3)
  const form = readFileSync(src('settings-form.tsx'), 'utf8')
  assert.match(form, /if \(data\?\.deviceTuning === true\) void detectDeviceProfile\(navigator\)/)
  // Audit (D2): the capture constraints stay as upstream chose them — AEC on, NS/AGC off for a linear echo path.
  const asr = readFileSync(src('asr.ts'), 'utf8')
  assert.match(asr, /echoCancellation: true,[\s\S]{0,600}noiseSuppression: false,\s*autoGainControl: false,/)
  const buildJs = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8')
  assert.match(buildJs, /export interface DeviceTuningConfig/)
})

console.log(`device-profile: ${passed} passed`)

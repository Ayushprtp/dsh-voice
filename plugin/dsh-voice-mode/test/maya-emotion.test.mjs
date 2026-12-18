/**
 * Maya patch D3 (ADR-0007): emotion tags → Maya voice / spoken text; default map = no change.
 * Imports the real src/maya-emotion.ts and src/tts-openai.ts (type stripping); wiring checks read src/index.ts.
 * Run: node test/maya-emotion.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { planEmotion, mayaEmotionActive, MayaEmotionEngine, MAYA_EMOTION_DEFAULTS, EMOTION_TAG_NAMES } from '../src/maya-emotion.ts'
import { OpenAiTtsEngine } from '../src/tts-openai.ts'

const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

const MAP = {
  whisper: { voice: 'Vaidehi' },
  laugh: { say: 'haha,', instructions: 'light laugh' },
  sigh: { say: '...' },
  break: { say: ',' },
}

await t('default is neutral: empty map / no tags → text unchanged, no options', () => {
  assert.deepEqual({ ...MAYA_EMOTION_DEFAULTS, map: { ...MAYA_EMOTION_DEFAULTS.map } }, { enabled: 'auto', map: {} })
  assert.deepEqual(planEmotion('Hello <laugh> there.', {}), { text: 'Hello <laugh> there.' })
  assert.deepEqual(planEmotion('Hello <laugh> there.', undefined), { text: 'Hello <laugh> there.' })
  assert.deepEqual(planEmotion('No tags here.', MAP), { text: 'No tags here.' })
  assert.deepEqual([...EMOTION_TAG_NAMES], ['laugh', 'sigh', 'emphasis', 'whisper', 'break'])
})
await t('table: tag → spoken text and voice', () => {
  const cases = [
    ['That is funny <laugh> really.', { text: 'That is funny haha, really.', instructions: 'light laugh', tag: 'laugh' }],
    ['Okay <sigh> let me retry.', { text: 'Okay... let me retry.' }],
    ['Wait <break 300ms> now.', { text: 'Wait, now.' }],
    ['<whisper>yeh secret hai</whisper> sab ko mat batana.', { text: 'yeh secret hai sab ko mat batana.', voice: 'Vaidehi', tag: 'whisper' }],
    ['Unmapped <emphasis> stays for the engine.', { text: 'Unmapped <emphasis> stays for the engine.' }],
    ['<LAUGH> case insensitive.', { text: 'haha, case insensitive.', instructions: 'light laugh', tag: 'laugh' }],
    ['First wins <whisper>a</whisper> then <laugh>.', { text: 'First wins a then haha,.', voice: 'Vaidehi', tag: 'whisper' }],
    ['Not a tag <b>bold</b> or a < b.', { text: 'Not a tag <b>bold</b> or a < b.' }],
  ]
  for (const [input, want] of cases) {
    const got = planEmotion(input, MAP)
    const norm = Object.fromEntries(Object.entries(got).filter(([, v]) => v !== undefined))
    assert.deepEqual(norm, want, input)
  }
})
await t('prototype keys are never used as map entries; bad entries ignored', () => {
  assert.deepEqual(planEmotion('Hi <laugh>.', Object.create({ laugh: { voice: 'X' } })), { text: 'Hi <laugh>.' })
  assert.deepEqual(planEmotion('Hi <laugh>.', { laugh: 'oops' }), { text: 'Hi <laugh>.' })
  assert.equal(planEmotion('Hi <laugh> there.', { laugh: {} }).text, 'Hi there.')
})
await t('active: explicit true, or auto with mayaTts.stream; empty map never active', () => {
  assert.equal(mayaEmotionActive(undefined, true), false)
  assert.equal(mayaEmotionActive({ enabled: 'auto', map: MAP }, false), false)
  assert.equal(mayaEmotionActive({ enabled: 'auto', map: MAP }, true), true)
  assert.equal(mayaEmotionActive({ enabled: true, map: MAP }, false), true)
  assert.equal(mayaEmotionActive({ enabled: false, map: MAP }, true), false)
  assert.equal(mayaEmotionActive({ enabled: true, map: {} }, true), false)
})

/** Fake inner engine that records calls. */
const fakeInner = ({ streaming = true } = {}) => {
  const calls = []
  const e = {
    mime: 'audio/wav',
    updateVoice(v, r) { calls.push(['updateVoice', v, r]) },
    async synthesize(text, options) { calls.push(['synthesize', text, options]); return Buffer.from([1]) },
    async synthesizeWithMime(text, options) { calls.push(['withMime', text, options]); return { buf: Buffer.from([1]), mime: 'audio/wav' } },
    async close() { calls.push(['close']) },
  }
  if (streaming) e.synthesizeStreaming = async (text, onChunk, options) => { calls.push(['stream', text, options]); onChunk({ buf: Buffer.from([2]), mime: 'audio/wav' }); return null }
  return { e, calls }
}

await t('style is reserved: kept in the plan, never sent as a request field', async () => {
  const p = planEmotion('Hi <sigh> there.', { sigh: { style: 'sad' } })
  assert.equal(p.style, 'sad')
  const { e, calls } = fakeInner()
  const w = new MayaEmotionEngine(e, () => ({ enabled: true, map: { sigh: { style: 'sad' } } }), () => true)
  await w.synthesizeWithMime('Hi <sigh> there.')
  assert.deepEqual(calls, [['withMime', 'Hi there.', {}]])
})
await t('wrapper: HTTP and stream paths get the planned text, voice and instructions', async () => {
  const { e, calls } = fakeInner()
  let on = true
  const w = new MayaEmotionEngine(e, () => ({ enabled: true, map: MAP }), () => on)
  await w.synthesizeWithMime('<whisper>chupke se</whisper> bolo.')
  await w.synthesizeStreaming('Funny <laugh> one.', () => true)
  await w.synthesizeWithMime('Funny <laugh> one.', { voice: 'Nakul' }) // caller voice wins
  on = false
  await w.synthesizeWithMime('Funny <laugh> one.')
  assert.deepEqual(calls, [
    ['withMime', 'chupke se bolo.', { voice: 'Vaidehi' }],
    ['stream', 'Funny haha, one.', { instructions: 'light laugh' }],
    ['withMime', 'Funny haha, one.', { voice: 'Nakul', instructions: 'light laugh' }],
    ['withMime', 'Funny <laugh> one.', {}],
  ])
})
await t('wrapper: optional members mirror the inner engine (queue feature detection unchanged)', () => {
  const { e } = fakeInner({ streaming: false })
  const w = new MayaEmotionEngine(e, () => ({ enabled: true, map: MAP }), () => true)
  assert.equal(w.synthesizeStreaming, undefined)
  assert.equal(w.interrupt, undefined)
  assert.equal(typeof w.synthesizeWithMime, 'function')
  assert.equal(w.mime, 'audio/wav')
  const s = new MayaEmotionEngine(fakeInner().e, () => undefined, () => true)
  assert.equal(typeof s.synthesizeStreaming, 'function')
})
await t('OpenAiTtsEngine: per-sentence voice/instructions reach the request body; tags never sent', async () => {
  const bodies = []
  const fetchImpl = async (_url, init) => {
    bodies.push(JSON.parse(init.body))
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt '), Buffer.alloc(40)])
    return new Response(wav, { status: 200, headers: { 'content-type': 'audio/wav' } })
  }
  const http = new OpenAiTtsEngine({ baseUrl: 'http://maya.test:8202/v1', model: 'maya3', voice: 'Abhay', responseFormat: 'wav', fetchImpl })
  const w = new MayaEmotionEngine(http, () => ({ enabled: true, map: MAP }), () => true)
  await w.synthesizeWithMime('Haan <laugh> theek hai.')
  await w.synthesizeWithMime('<whisper>dheere</whisper> bolo.')
  await http.synthesizeWithMime('Plain <sigh> line.') // unwrapped: upstream behaviour (tag stripped, no instructions)
  assert.deepEqual(bodies.map((b) => [b.input, b.voice, b.instructions]), [
    ['Haan haha, theek hai.', 'Abhay', 'light laugh'],
    ['dheere bolo.', 'Vaidehi', undefined],
    ['Plain line.', 'Abhay', undefined],
  ])
})
await t('wiring: wrapped only when active; schema key; d.ts', () => {
  const index = readFileSync(src('index.ts'), 'utf8')
  assert.match(index, /if \(emoOn\(\)\) return new MayaEmotionEngine\(withMayaStream\(http, resolved\), emo, emoOn\)/)
  assert.match(index, /mayaEmotion: MayaEmotionSchema,/)
  const openai = readFileSync(src('tts-openai.ts'), 'utf8')
  assert.match(openai, /const instructions = options\.instructions \|\| this\.options\.instructions/)
  const buildJs = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8')
  assert.match(buildJs, /export interface MayaEmotionConfig/)
})

console.log(`maya-emotion: ${passed} passed`)

/**
 * Maya patch P1-8: Hinglish spoken style (prompt) and team-vocabulary replacement presets.
 * esbuild compiles the real src/prompts.ts, src/spoken-style.ts and src/asr-presets.ts (+ the core replacer);
 * wiring checks read src/index.ts.
 * Run: node test/spoken-style.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-spoken-style-'))
const entry = join(dir, 'entry.ts')
const srcDir = new URL('../src/', import.meta.url).pathname
writeFileSync(
  entry,
  `export { spokenPrompt } from '${srcDir}prompts.ts'\n` +
    `export * from '${srcDir}spoken-style.ts'\n` +
    `export * from '${srcDir}asr-presets.ts'\n` +
    `export { createAsrReplacer, REPLACEMENTS_MAX_PAYLOAD_BYTES, replacementsPayloadBytes } from '@voice-mode/core'\n`,
)
const out = join(dir, 'out.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', nodePaths: [new URL('../node_modules', import.meta.url).pathname] })
const m = await import(pathToFileURL(out).href)
const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

console.log('spoken style prompt')
await t('rule 1: remoteAsr unset → prompt byte-for-byte identical to upstream (zh and en, defaults and explicit auto)', () => {
  for (const lang of ['zh', 'en']) {
    const base = m.spokenPrompt(lang)
    assert.equal(m.withSpokenStyle(base, undefined, false), base)
    assert.equal(m.withSpokenStyle(base, m.SPOKEN_STYLE_DEFAULTS, false), base)
    assert.equal(m.withSpokenStyle(base, { enabled: 'auto', hindiScript: 'devanagari' }, false), base)
    assert.equal(m.withSpokenStyle(base, { enabled: false }, true), base) // explicit off even with Maya
    assert.equal(Buffer.compare(Buffer.from(m.withSpokenStyle(base, m.SPOKEN_STYLE_DEFAULTS, false)), Buffer.from(base)), 0)
  }
  assert.deepEqual(m.SPOKEN_STYLE_DEFAULTS, { enabled: 'auto', hindiScript: 'roman' })
})
await t('Maya mode on (remoteAsr configured): upstream prompt kept as prefix + language, script, numbers, no code/tables', () => {
  const base = m.spokenPrompt('en')
  const p = m.withSpokenStyle(base, m.SPOKEN_STYLE_DEFAULTS, true)
  assert.ok(p.startsWith(base + '\n\n'))
  const extra = p.slice(base.length)
  assert.match(extra, /Reply in the language the user speaks/)
  assert.match(extra, /Roman \(Latin\) script, never in Devanagari/)
  assert.match(extra, /Say numbers the way people speak them/)
  assert.match(extra, /Never read out code, commands, file paths, URLs, JSON or tables/)
})
await t('opt-in flag without remoteAsr; hindiScript devanagari', () => {
  const base = m.spokenPrompt('zh')
  const p = m.withSpokenStyle(base, { enabled: true, hindiScript: 'devanagari' }, false)
  assert.ok(p.startsWith(base))
  assert.match(p, /Write Hindi words in Devanagari script/)
  assert.doesNotMatch(p, /never in Devanagari/)
})

console.log('team vocabulary presets')
const preset = () => m.mergeAsrReplacementPresets([], ['team-zappian']).rules
await t('team-zappian fixes team names and the observed Maya mishearings', () => {
  const r = m.createAsrReplacer(preset())
  assert.equal(r('open zapian dashboard on click go'), 'open Zappian dashboard on ClickGo')
  assert.equal(r('check zp to track postback'), 'check zp2trk postback')
  assert.equal(r('split wise balance and live kit room'), 'Splitwise balance and LiveKit room')
  assert.equal(r('kwen model se maaya ko poochho'), 'Qwen model se Maya ko poochho')
  assert.equal(r('we are paper lead and paper call'), 'we are pay per lead and pay per call')
  assert.equal(r('paper leads today'), 'pay per leads today')
  assert.equal(r('a paper leader'), 'a paper leader') // whole-word boundary
})
await t('no presets → the user table is returned as is (same array): behaviour unchanged', () => {
  const user = [{ from: ['sina'], to: 'Sakina' }]
  for (const names of [undefined, [], ['  ']]) {
    const res = m.mergeAsrReplacementPresets(user, names)
    assert.equal(res.rules, user)
    assert.equal(res.userCount, 1)
  }
})
await t('merge order: user rules first (indexes kept), user wins on the same spelling', () => {
  const user = [{ from: ['paper lead'], to: 'Paper Lead Inc' }, { from: ['sina'], to: 'Sakina' }]
  const res = m.mergeAsrReplacementPresets(user, ['team-zappian'])
  assert.deepEqual(res.rules.slice(0, 2), user)
  assert.equal(res.userCount, 2)
  const hits = []
  const r = m.createAsrReplacer(res.rules, (i) => hits.push(i))
  assert.equal(r('paper lead for sina, pe per lead too'), 'Paper Lead Inc for Sakina, pay per lead too')
  assert.deepEqual(hits.slice(0, 2), [0, 1])
  assert.ok(hits[2] >= 2) // preset hit has an index after the user rules
  // the preset rule still exists without the user's spelling
  const ppl = res.rules.find((x) => x.to === 'pay per lead')
  assert.ok(ppl && !ppl.from.includes('paper lead'))
})
await t('unknown and duplicate preset names', () => {
  const res = m.mergeAsrReplacementPresets([], ['team-zappian', 'team-zappian', 'nope', 'constructor'])
  assert.deepEqual(res.unknown, ['nope', 'constructor'])
  assert.equal(res.rules.length, m.ASR_REPLACEMENT_PRESETS['team-zappian'].length)
})
await t('limits: the preset alone is within the payload limit; preset rules that do not fit are dropped, user rules never', () => {
  assert.ok(m.replacementsPayloadBytes(preset()) < m.REPLACEMENTS_MAX_PAYLOAD_BYTES)
  const big = [{ from: ['x'.repeat(m.REPLACEMENTS_MAX_PAYLOAD_BYTES - 200)], to: 'y' }]
  const res = m.mergeAsrReplacementPresets(big, ['team-zappian'])
  assert.equal(res.rules[0], big[0])
  assert.ok(res.dropped > 0)
  assert.ok(m.replacementsPayloadBytes(res.rules) <= m.REPLACEMENTS_MAX_PAYLOAD_BYTES)
  // preset rules follow the AsrReplacement format: non-empty from list and to
  for (const rule of preset()) assert.ok(rule.from.length > 0 && rule.from.every((f) => f.trim()) && rule.to.trim())
})

console.log('wiring')
await t('index.ts: prompt hook, presets merged after user rules, hit counts only for user rules, config keys', () => {
  const idx = read('index.ts')
  assert.match(idx, /text: withSpokenStyle\(spokenPrompt\(activeVoiceLang\), config\.spokenStyle, remoteAsrOn\(\)\),/)
  assert.match(idx, /const remoteAsrOn = \(\): boolean => effectiveRemoteAsr\(vset, config\.remoteAsr\) !== null/)
  assert.match(idx, /const merged = mergeAsrReplacementPresets\(rules, config\.asrReplacementPresets\)/)
  assert.match(idx, /replacerBox\.fn = createAsrReplacer\(merged\.rules, \(i\) => \{\n\s+if \(i < rules\.length\) replacementHits\[i\]/)
  assert.match(idx, /spokenStyle: SpokenStyleSchema,/)
  assert.match(idx, /asrReplacementPresets: z\.array\(z\.string\(\)\)\.default\(\[\]\)/)
  assert.match(idx, /hindiScript: z\.union\(\[z\.const\('roman'\), z\.const\('devanagari'\)\]\)\.default\(SPOKEN_STYLE_DEFAULTS\.hindiScript\)/)
  // upstream prompt text itself is untouched
  assert.doesNotMatch(read('prompts.ts'), /Hinglish|Devanagari/)
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nspoken-style：${passed} 项通过`)

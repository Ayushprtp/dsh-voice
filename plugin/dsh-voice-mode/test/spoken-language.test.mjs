/**
 * Maya patch P0-4: progress and attention lines in the user's language.
 * esbuild compiles the real src/spoken-language.ts, progress-speech.ts and attention-speech.ts;
 * wiring checks read src/index.ts, src/asr-host.ts and src/settings-form.tsx.
 * Run: node test/spoken-language.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'dshvm-spoken-lang-'))
const entry = join(dir, 'entry.ts')
const srcDir = new URL('../src/', import.meta.url).pathname
writeFileSync(
  entry,
  `export * from '${srcDir}spoken-language.ts'\n` +
    `export { ProgressSpeaker, PROGRESS_DEFAULTS } from '${srcDir}progress-speech.ts'\n` +
    `export { AttentionAnnouncer, ATTENTION_DEFAULTS } from '${srcDir}attention-speech.ts'\n`,
)
const out = join(dir, 'out.mjs')
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', nodePaths: [new URL('../node_modules', import.meta.url).pathname] })
const m = await import(pathToFileURL(out).href)
const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

console.log('language detection')
await t('Devanagari → hinglish; common Hinglish words → hinglish', () => {
  assert.equal(m.detectSpokenLang('मेरा splitwise balance बताओ'), 'hinglish')
  assert.equal(m.detectSpokenLang('haan karo'), 'hinglish')
  assert.equal(m.detectSpokenLang('mujhe splitwise ka balance batao'), 'hinglish')
  assert.equal(m.detectSpokenLang('kya scene hai aaj ka'), 'hinglish')
})
await t('plain English → en; one stray Hindi word in a long English sentence stays en', () => {
  assert.equal(m.detectSpokenLang('Please check the Splitwise balance for this month'), 'en')
  assert.equal(m.detectSpokenLang('Send the report to Rahul ji before the meeting today please'), 'en')
  assert.equal(m.detectSpokenLang('What is the weather'), 'en')
})
await t('empty / symbol-only text is undecidable (keeps the previous language)', () => {
  assert.equal(m.detectSpokenLang(''), null)
  assert.equal(m.detectSpokenLang('  '), null)
  assert.equal(m.detectSpokenLang('123 ?!'), null)
  const tr = new m.SessionLanguageTracker()
  tr.observeFinal('s', 'mujhe batao kya hua')
  tr.observeFinal('s', '...')
  assert.equal(tr.get('s'), 'hinglish')
  tr.observeFinal('s', 'Show me the invoices')
  assert.equal(tr.get('s'), 'en')
  assert.equal(tr.get('other'), undefined)
})
await t('tracker is per session and bounded', () => {
  const tr = new m.SessionLanguageTracker(2)
  tr.observeFinal('a', 'haan karo'); tr.observeFinal('b', 'Show me'); tr.observeFinal('c', 'Open it')
  assert.equal(tr.get('a'), undefined)
  assert.equal(tr.get('b'), 'en'); assert.equal(tr.get('c'), 'en')
})

console.log('template language')
await t('resolveSpokenLang: explicit setting wins; auto follows the last final, hinglish before any final', () => {
  assert.equal(m.resolveSpokenLang('en', 'hinglish'), 'en')
  assert.equal(m.resolveSpokenLang('hinglish', 'en'), 'hinglish')
  assert.equal(m.resolveSpokenLang('auto', 'en'), 'en')
  assert.equal(m.resolveSpokenLang('auto', 'hinglish'), 'hinglish')
  assert.equal(m.resolveSpokenLang('auto', undefined), 'hinglish')
  assert.equal(m.resolveSpokenLang(undefined, 'en'), 'en')
})
await t("auto never sends Hinglish to a Chinese Edge/Kokoro voice; explicit 'hinglish' is respected", () => {
  assert.equal(m.resolveSpokenLang('auto', 'hinglish', true), 'en')
  assert.equal(m.resolveSpokenLang('auto', undefined, true), 'en')
  assert.equal(m.resolveSpokenLang('hinglish', 'hinglish', true), 'hinglish')
})

const mkProgress = (cfg, lang) => {
  const lines = []
  const p = new m.ProgressSpeaker({ enqueue: (sid, text) => lines.push(text) }, () => ({ enabled: true, stillAfterMs: 0, minGapMs: 0, ...cfg }), Date.now, () => false, lang)
  return { lines, p }
}
await t('progress lines per language (English and the unchanged Hinglish set)', () => {
  const en = mkProgress({}, () => 'en')
  en.p.onToolCall('s', 'mcp__splitwise__groups_stats', () => true)
  assert.deepEqual(en.lines, ['One moment, running splitwise groups stats.'])
  const hi = mkProgress({}, () => 'hinglish')
  hi.p.onToolCall('s', 'mcp__splitwise__groups_stats', () => true)
  assert.deepEqual(hi.lines, ['Ek second, splitwise groups stats kar raha hoon.'])
  assert.equal(m.PROGRESS_DEFAULTS.startTemplate, 'Ek second, {tool} kar raha hoon.')
  assert.equal(m.PROGRESS_DEFAULTS.language, 'auto')
})
await t('progress still-working line in English', async () => {
  const lines = []
  const p = new m.ProgressSpeaker({ enqueue: (sid, text) => lines.push(text) }, () => ({ enabled: true, stillAfterMs: 5, minGapMs: 0 }), Date.now, () => false, () => 'en')
  p.onToolCall('s', 'web_search', () => true)
  await new Promise((r) => setTimeout(r, 30))
  assert.deepEqual(lines, ['One moment, running web search.', 'Still working on web search.'])
  p.dispose()
})
await t('without a language hook the speaker uses config.language (en) or Hinglish', () => {
  const lines = []
  const p = new m.ProgressSpeaker({ enqueue: (sid, text) => lines.push(text) }, () => ({ enabled: true, stillAfterMs: 0, minGapMs: 0, language: 'en' }))
  p.onToolCall('s', 'web_search', () => true)
  assert.deepEqual(lines, ['One moment, running web search.'])
})
await t('explicit user templates override the language choice', () => {
  const { lines, p } = mkProgress({ startTemplate: 'Ruko, {tool} chala raha hoon.' }, () => 'en')
  p.onToolCall('s', 'web_search', () => true)
  assert.deepEqual(lines, ['Ruko, web search chala raha hoon.'])
  // a shipped default (what the schema fills in) is NOT an override
  const d = mkProgress({ startTemplate: m.PROGRESS_TEMPLATES.hinglish.start }, () => 'en')
  d.p.onToolCall('s', 'web_search', () => true)
  assert.deepEqual(d.lines, ['One moment, running web search.'])
})

const mkAttention = (cfg, lang) => {
  const lines = []
  const a = new m.AttentionAnnouncer({ enqueue: (sid, text) => lines.push(text) }, { pauseStill() {} }, () => ({ enabled: true, ...cfg }), () => false, lang)
  return { lines, a }
}
await t('attention lines per language, including the no-tool fallback', () => {
  const en = mkAttention({}, () => 'en')
  en.a.onSessionEvent('s', { type: 'approval/asked', data: { id: '1', toolName: 'mcp__gmail__send_email' } }, () => true)
  en.a.onSessionEvent('s', { type: 'approval/asked', data: { id: '2' } }, () => true)
  en.a.onToolCall('s', 'ask_user_question', () => true)
  assert.deepEqual(en.lines, ['Approval needed on screen: gmail send email.', 'Approval needed on screen: a tool.', 'There is a question on screen, please answer it there.'])
  const hi = mkAttention({}, () => 'hinglish')
  hi.a.onSessionEvent('s', { type: 'approval/asked', data: { id: '1' } }, () => true)
  hi.a.onToolCall('s', 'ask_user_question', () => true)
  assert.deepEqual(hi.lines, ['Screen pe approval chahiye: ek kaam.', 'Screen pe ek sawaal hai, jawab wahin dijiye.'])
  // default language hook keeps the previous behaviour (Hinglish)
  const lines = []
  new m.AttentionAnnouncer({ enqueue: (s, x) => lines.push(x) }, { pauseStill() {} }, () => ({ enabled: true }), () => false).onToolCall('s', 'ask_user', () => true)
  assert.deepEqual(lines, ['Screen pe ek sawaal hai, jawab wahin dijiye.'])
})
await t('attention: explicit user templates override the language choice', () => {
  const { lines, a } = mkAttention({ approvalTemplate: 'Check the screen for {tool}.', questionTemplate: 'Look at the screen.' }, () => 'hinglish')
  a.onSessionEvent('s', { type: 'approval/asked', data: { id: '1', toolName: 'shell' } }, () => true)
  a.onToolCall('s', 'ask_user_question', () => true)
  assert.deepEqual(lines, ['Check the screen for shell.', 'Look at the screen.'])
})

console.log('settings warning')
await t('Chinese Edge/Kokoro voice detection (empty voice = Chinese default)', () => {
  assert.equal(m.isChineseEdgeOrKokoroVoice('edge', 'zh-CN-XiaoxiaoNeural'), true)
  assert.equal(m.isChineseEdgeOrKokoroVoice('edge', ''), true)
  assert.equal(m.isChineseEdgeOrKokoroVoice('edge', 'en-IN-NeerjaNeural'), false)
  assert.equal(m.isChineseEdgeOrKokoroVoice('edge', 'hi-IN-SwaraNeural'), false)
  assert.equal(m.isChineseEdgeOrKokoroVoice('kokoro', ''), true)
  assert.equal(m.isChineseEdgeOrKokoroVoice('kokoro', 'zf_xiaobei'), true)
  assert.equal(m.isChineseEdgeOrKokoroVoice('kokoro', '62'), true)
  assert.equal(m.isChineseEdgeOrKokoroVoice('kokoro', '0'), false) // af_maple
  assert.equal(m.isChineseEdgeOrKokoroVoice('kokoro', 'af_sol'), false)
  assert.equal(m.isChineseEdgeOrKokoroVoice('vits', 'suyingxue'), false)
  assert.equal(m.isChineseEdgeOrKokoroVoice('openai', 'zh-CN-XiaoxiaoNeural'), false)
})
await t('warning only when spoken lines are active, language is hinglish/auto, engine Edge/Kokoro with a Chinese voice', () => {
  const on = (lang) => ({ speechLanguage: lang, spokenLinesActive: true })
  assert.equal(m.hinglishVoiceWarning('edge', 'zh-CN-XiaoxiaoNeural', on('auto')), true)
  assert.equal(m.hinglishVoiceWarning('kokoro', 'zf_xiaobei', on('hinglish')), true)
  assert.equal(m.hinglishVoiceWarning('edge', 'zh-CN-XiaoxiaoNeural', on('en')), false)
  assert.equal(m.hinglishVoiceWarning('edge', 'en-IN-NeerjaNeural', on('auto')), false)
  assert.equal(m.hinglishVoiceWarning('vits', 'suyingxue', on('auto')), false)
  assert.equal(m.hinglishVoiceWarning('edge', 'zh-CN-XiaoxiaoNeural', null), false) // upstream: no maya block
  assert.equal(m.hinglishVoiceWarning('edge', 'zh-CN-XiaoxiaoNeural', { speechLanguage: 'auto' }), false)
})
await t('GET /settings maya block: absent for upstream defaults (rule 1), present when spoken lines are active', () => {
  assert.deepEqual(m.mayaSettingsView({ enabled: 'auto', language: 'auto' }, { enabled: 'auto' }, false), {})
  assert.deepEqual(m.mayaSettingsView(undefined, undefined, false), {})
  assert.deepEqual(m.mayaSettingsView({ enabled: 'auto', language: 'en' }, { enabled: 'auto' }, true), { maya: { speechLanguage: 'en', spokenLinesActive: true } })
  assert.deepEqual(m.mayaSettingsView({ enabled: false }, { enabled: true }, false), { maya: { speechLanguage: 'auto', spokenLinesActive: true } })
  assert.deepEqual(m.mayaSettingsView({ enabled: false }, { enabled: false }, true), {})
})

console.log('wiring')
await t('finals feed the tracker; both narrators get the same language resolver; schema has the key', () => {
  const host = read('asr-host.ts')
  assert.match(host, /onFinalText\?: \(sessionId: string, text: string\) => void/)
  assert.match(host, /if \(isFinal && res\.text && options\.onFinalText\) options\.onFinalText\(args\[0\], res\.text\)/)
  const idx = read('index.ts')
  assert.match(idx, /onFinalText: \(sid, text\) => spokenLangs\.observeFinal\(sid, text\)/)
  assert.match(idx, /resolveSpokenLang\(config\.progressSpeech\?\.language, spokenLangs\.get\(sid\), isChineseEdgeOrKokoroVoice\(vset\.ttsEngine, vset\.voice\)\)/)
  assert.match(idx, /new ProgressSpeaker\(queue, \(\) => config\.progressSpeech, Date\.now, remoteAsrOn, spokenLang\)/)
  assert.match(idx, /new AttentionAnnouncer\(queue, progress, \(\) => config\.attentionSpeech, remoteAsrOn, spokenLang\)/)
  assert.match(idx, /language: z\.union\(\[z\.const\('auto'\), z\.const\('hinglish'\), z\.const\('en'\)\]\)\.default\(PROGRESS_DEFAULTS\.language\)/)
  assert.match(idx, /\.\.\.view, \.\.\.mayaSettingsView\(config\.progressSpeech, config\.attentionSpeech, !!config\.remoteAsr\?\.baseUrl\?\.trim\(\)\)/)
})
await t('settings panel appends the warning to the voice row and reads the maya block', () => {
  const form = read('settings-form.tsx')
  assert.match(form, /setMayaView\(data\?\.maya && typeof data\.maya === 'object' \? data\.maya : null\)/)
  assert.match(form, /hinglishVoiceWarning\(engine, String\(value\.voice \?\? ''\), mayaView\) \? ' ' \+ tr\('voiceHintHinglishChineseVoice'\)/)
  const strings = read('strings.ts')
  assert.equal((strings.match(/voiceHintHinglishChineseVoice:/g) || []).length, 2) // zh + en
  const mod = read('spoken-language.ts')
  assert.doesNotMatch(mod, /from 'node:/) // browser-safe
})

rmSync(dir, { recursive: true, force: true })
console.log(`\nspoken-language：${passed} 项通过`)

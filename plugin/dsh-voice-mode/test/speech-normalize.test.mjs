/**
 * Maya patch D4: speech normalisation (numbers, money, dates, times, URLs, code identifiers) before TTS.
 * Imports the real src/speech-normalize.ts and src/tts-queue.ts (type stripping); wiring checks read src/index.ts.
 * Run: node test/speech-normalize.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as m from '../src/speech-normalize.ts'
import { TtsQueue } from '../src/tts-queue.ts'

const src = (f) => new URL(`../src/${f}`, import.meta.url).pathname
const { normalizeForSpeech, integerToWords, numberToWords, ordinalWords, yearWords, timeWords, readDigits, splitIdentifier, resolveNormalizeLang, CodeBlockWatcher, CodeNoticeTracker, SpeechNormalizer, speechNormalizeActive, SPEECH_NORMALIZE_DEFAULTS, CODE_ON_SCREEN } = m

let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

// ---------------------------------------------------------------------------------------------
// Table-driven sentence cases: [language, input, expected]
// ---------------------------------------------------------------------------------------------
const EN = [
  // integers and decimals
  ['en', 'We got 42 leads.', 'We got forty-two leads.'],
  ['en', 'We got 1500 leads.', 'We got one thousand five hundred leads.'],
  ['en', 'Total is 1,50,000.', 'Total is one lakh fifty thousand.'],
  ['en', 'Total is 150,000.', 'Total is one hundred fifty thousand.'],
  ['en', 'Total is 1,500,000.', 'Total is one million five hundred thousand.'],
  ['en', 'Total is 2,50,00,000.', 'Total is two crore fifty lakh.'],
  ['en', 'Pi is 3.14 roughly.', 'Pi is three point one four roughly.'],
  ['en', 'Zero is 0.', 'Zero is zero.'],
  ['en', 'It dropped to -5 today.', 'It dropped to minus five today.'],
  ['en', 'Only 100 left.', 'Only one hundred left.'],
  ['en', 'We have 101 rows.', 'We have one hundred one rows.'],
  ['en', 'Count is 1000000 exactly.', 'Count is ten lakh exactly.'],
  // currency
  ['en', 'Budget is ₹1,50,000 for this month.', 'Budget is one lakh fifty thousand rupees for this month.'],
  ['en', 'It costs Rs. 499.50 only.', 'It costs four hundred ninety-nine rupees and fifty paise only.'],
  ['en', 'It costs Rs 500.', 'It costs five hundred rupees.'],
  ['en', 'Pay INR 2000 now.', 'Pay two thousand rupees now.'],
  ['en', 'Just ₹1 more.', 'Just one rupee more.'],
  ['en', 'Revenue was $1,200,000 last year.', 'Revenue was one million two hundred thousand dollars last year.'],
  ['en', 'It is $3.99 per lead.', 'It is three dollars and ninety-nine cents per lead.'],
  ['en', 'We raised $5M.', 'We raised five million dollars.'],
  ['en', 'Spend ₹2.5 lakh on ads.', 'Spend two point five lakh rupees on ads.'],
  ['en', 'Spend ₹3 cr on ads.', 'Spend three crore rupees on ads.'],
  ['en', 'It is 500 rupees.', 'It is five hundred rupees.'],
  ['en', 'We need 2 crore budget.', 'We need two crore budget.'],
  ['en', 'We need 5k leads.', 'We need five thousand leads.'],
  // percentages
  ['en', 'CTR went up to 12.5%.', 'CTR went up to twelve point five percent.'],
  ['en', 'Conversion is 3% now.', 'Conversion is three percent now.'],
  ['en', 'Growth was 100%.', 'Growth was one hundred percent.'],
  // dates
  ['en', 'Deadline is 2026-12-18.', 'Deadline is eighteenth December twenty twenty-six.'],
  ['en', 'Meeting on 18/12/2026.', 'Meeting on eighteenth December twenty twenty-six.'],
  ['en', 'On 18 Dec we launch.', 'On eighteenth December we launch.'],
  ['en', 'On 1st Jan 2027 we start.', 'On first January twenty twenty-seven we start.'],
  ['en', 'Due Dec 25, 2026.', 'Due twenty-fifth December twenty twenty-six.'],
  ['en', 'Since 2005 we grew.', 'Since two thousand five we grew.'],
  ['en', 'We got 1500 leads in 2025.', 'We got one thousand five hundred leads in twenty twenty-five.'],
  // times
  ['en', 'Meeting at 14:30 today.', 'Meeting at two thirty PM today.'],
  ['en', 'Call me at 2:30 PM.', 'Call me at two thirty PM.'],
  ['en', 'Start at 9:05.', 'Start at nine oh five.'],
  ['en', 'Start at 9:00.', "Start at nine o'clock."],
  ['en', 'Lunch at 12:00 PM.', 'Lunch at twelve PM.'],
  ['en', 'Wake at 6 am.', 'Wake at six AM.'],
  ['en', 'Server restarts at 00:15.', 'Server restarts at twelve fifteen AM.'],
  // phone-like, OTP, IDs
  ['en', 'Call +91 98765 43210 now.', 'Call plus nine one, nine eight seven six five, four three two one zero now.'],
  ['en', 'Dial 1800-123-4567 today.', 'Dial one eight zero zero, one two three, four five six seven today.'],
  ['en', 'Your OTP is 482913.', 'Your OTP is four eight two nine one three.'],
  ['en', 'Order ID: 99812 shipped.', 'Order ID: nine nine eight one two shipped.'],
  ['en', 'Number 9876543210 is down.', 'Number nine eight seven six five four three two one zero is down.'],
  ['en', 'Landline 07554001234 works.', 'Landline zero seven five five four zero zero one two three four works.'],
  // ordinals and ranges
  ['en', 'This is the 21st time.', 'This is the twenty-first time.'],
  ['en', 'She came 2nd and he came 3rd.', 'She came second and he came third.'],
  ['en', 'It is the 12th run.', 'It is the twelfth run.'],
  ['en', 'Expect 10-20 leads per day.', 'Expect ten to twenty leads per day.'],
  ['en', 'Expect 10–20% growth.', 'Expect ten to twenty percent growth.'],
  // URLs and e-mails
  ['en', 'Visit https://zappian.com/pricing for details.', 'Visit zappian dot com for details.'],
  ['en', 'Visit www.zappian.com today.', 'Visit zappian dot com today.'],
  ['en', 'Email atharva@zappian.com today.', 'Email zappian dot com today.'],
  ['en', 'Open zp2trk.com in ClickGo.', 'Open Z P two T R K dot com in Click Go.'],
  ['en', 'The server is 127.0.0.1:8202.', 'The server is one hundred twenty-seven dot zero dot zero dot one port eight thousand two hundred two.'],
  // code identifiers and paths
  ['en', 'Check remoteAsrOn in src/index.ts and speech_normalize.', 'Check remote asr on in index dot ts and speech normalize.'],
  ['en', 'Read the docs/maya-integration.md file.', 'Read the maya integration dot md file.'],
  ['en', 'Edit /etc/nginx/nginx.conf now.', 'Edit nginx dot conf now.'],
  ['en', 'Call parseHTTPResponse() first.', 'Call parse HTTP response first.'],
  ['en', 'Set MAX_BREAK_MS higher.', 'Set max break ms higher.'],
  ['en', 'Run dsh-voice-mode build.', 'Run D S H voice mode build.'],
  ['en', 'Use config.remoteAsr here.', 'Use config dot remote asr here.'],
  ['en', 'Open package.json please.', 'Open package dot json please.'],
  ['en', 'The SessionLanguageTracker class.', 'The session language tracker class.'],
  ['en', 'Keep user_id2 as is.', 'Keep user id2 as is.'],
  // units
  ['en', 'Latency is 500ms and RAM is 16GB.', 'Latency is five hundred milliseconds and RAM is sixteen gigabytes.'],
  ['en', 'It took 1 s.', 'It took one second.'],
  ['en', 'Gen speed is 63 tok/s.', 'Gen speed is sixty-three tokens per second.'],
  ['en', 'It is 3x faster.', 'It is three times faster.'],
  ['en', 'Wait 5 mins.', 'Wait five minutes.'],
  ['en', 'Link is 100 Mbps.', 'Link is one hundred megabits per second.'],
  // abbreviations, symbols, versions, things left alone
  ['en', 'Version 1.2.3 is out, e.g. the v2 build.', 'Version one point two point three is out, for example the v2 build.'],
  ['en', 'Leads, clicks etc. are fine.', 'Leads, clicks et cetera. are fine.'],
  ['en', 'Use and/or 24/7 support.', 'Use and/or twenty-four by seven support.'],
  ['en', 'Sales & marketing.', 'Sales and marketing.'],
  ['en', 'Use mp3 and H264 files.', 'Use mp3 and H264 files.'],
  ['en', 'Hello <laugh> that is 5 dollars.', 'Hello <laugh> that is five dollars.'],
  ['en', 'Pause <break 300ms> then 2 more.', 'Pause <break 300ms> then two more.'],
  ['en', 'Plain words only here.', 'Plain words only here.'],
]

const HI = [
  ['hinglish', 'Budget ₹1,50,000 hai.', 'Budget ek lakh pachaas hazaar rupaye hai.'],
  ['hinglish', 'Total 1,50,000 hai.', 'Total ek lakh pachaas hazaar hai.'],
  ['hinglish', 'Total 2,50,00,000 hai.', 'Total do crore pachaas lakh hai.'],
  ['hinglish', '1500 leads aaye.', 'ek hazaar paanch sau leads aaye.'],
  ['hinglish', '42 leads aaye.', 'bayaalees leads aaye.'],
  ['hinglish', '99 leads aaye.', 'ninyaanve leads aaye.'],
  ['hinglish', '75 log aaye.', 'pachhattar log aaye.'],
  ['hinglish', '0 leads aaye.', 'zero leads aaye.'],
  ['hinglish', '3.14 hai value.', 'teen point ek chaar hai value.'],
  ['hinglish', 'Sirf ₹2.5 lakh lagega.', 'Sirf dhaai lakh rupaye lagega.'],
  ['hinglish', 'Sirf ₹1.5 crore lagega.', 'Sirf dedh crore rupaye lagega.'],
  ['hinglish', 'Sirf ₹3.5 lakh lagega.', 'Sirf saadhe teen lakh rupaye lagega.'],
  ['hinglish', 'Bas ₹1 do.', 'Bas ek rupaya do.'],
  ['hinglish', 'Rs. 10.50 ka hai.', 'das rupaye pachaas paise ka hai.'],
  ['hinglish', '$1,200 ka bill hai.', 'ek hazaar do sau dollar ka bill hai.'],
  ['hinglish', 'CTR 12.5% ho gaya.', 'CTR saadhe baarah percent ho gaya.'],
  ['hinglish', 'CTR 3% hai.', 'CTR teen percent hai.'],
  ['hinglish', 'Meeting 14:30 pe hai.', 'Meeting dopahar dhaai baje pe hai.'],
  ['hinglish', '2:30 PM pe call karo.', 'dopahar dhaai baje pe call karo.'],
  ['hinglish', 'Mujhe 9:15 baje yaad dilana.', 'Mujhe sava nau baje yaad dilana.'],
  ['hinglish', 'Kal 9:45 AM pe aana.', 'Kal subah paune das baje pe aana.'],
  ['hinglish', 'Raat 21:00 ko deploy hai.', 'Raat nau baje ko deploy hai.'],
  ['hinglish', 'Shaam 6:10 PM tak.', 'Shaam chhah baj ke das minute tak.'],
  ['hinglish', '1:30 pe lunch hai.', 'dedh baje pe lunch hai.'],
  ['hinglish', '18 Dec ko launch hai.', 'athaarah December ko launch hai.'],
  ['hinglish', '18/12/2026 ko launch hai.', 'athaarah December do hazaar chhabbees ko launch hai.'],
  ['hinglish', '2026-12-18 ko launch hai.', 'athaarah December do hazaar chhabbees ko launch hai.'],
  ['hinglish', 'Yeh 3rd baar hai.', 'Yeh teesra baar hai.'],
  ['hinglish', 'Yeh 7th run hai.', 'Yeh saatvaan run hai.'],
  ['hinglish', '10-20 leads aayenge.', 'das se bees leads aayenge.'],
  ['hinglish', 'Latency 500ms hai aur RAM 16GB.', 'Latency paanch sau millisecond hai aur RAM solah GB.'],
  ['hinglish', '2 hrs lagenge.', 'do ghante lagenge.'],
  ['hinglish', 'Yeh 3x fast hai.', 'Yeh teen guna fast hai.'],
  ['hinglish', 'Mera OTP 482913 hai.', 'Mera OTP four eight two nine one three hai.'],
  ['hinglish', '+91 98765 43210 pe call karo.', 'plus nine one, nine eight seven six five, four three two one zero pe call karo.'],
  ['hinglish', 'zappian.com pe dekho.', 'zappian dot com pe dekho.'],
  ['hinglish', 'Code src/index.ts mein hai.', 'Code index dot ts mein hai.'],
  ['hinglish', 'remoteAsrOn ko check karo.', 'remote asr on ko check karo.'],
  ['hinglish', 'Sales & marketing dono.', 'Sales aur marketing dono.'],
  ['hinglish', 'Leads, clicks etc. sab theek.', 'Leads, clicks vagairah. sab theek.'],
  ['hinglish', '5k leads chahiye.', 'paanch hazaar leads chahiye.'],
  ['hinglish', '24/7 support hai.', 'chaubees ghante support hai.'],
]

await t(`table: ${EN.length} English cases`, () => {
  const bad = EN.filter(([l, i, w]) => normalizeForSpeech(i, l) !== w).map(([l, i, w]) => `${i}\n   got  ${normalizeForSpeech(i, l)}\n   want ${w}`)
  assert.equal(bad.length, 0, bad.join("\n"))
})
await t(`table: ${HI.length} Hinglish cases`, () => {
  const bad = HI.filter(([l, i, w]) => normalizeForSpeech(i, l) !== w).map(([l, i, w]) => `${i}\n   got  ${normalizeForSpeech(i, l)}\n   want ${w}`)
  assert.equal(bad.length, 0, bad.join("\n"))
})
assert.ok(EN.length + HI.length >= 80, 'at least 80 table cases')

// ---------------------------------------------------------------------------------------------
// Unit helpers
// ---------------------------------------------------------------------------------------------
await t('integerToWords: Indian / Western systems, Hindi words', () => {
  assert.equal(integerToWords(150000, 'en'), 'one lakh fifty thousand')
  assert.equal(integerToWords(150000, 'en', 'western'), 'one hundred fifty thousand')
  assert.equal(integerToWords(1_00_00_00_000, 'en'), 'one hundred crore')
  assert.equal(integerToWords(2_000_000_000, 'en', 'western'), 'two billion')
  assert.equal(integerToWords(150000, 'hinglish'), 'ek lakh pachaas hazaar')
  assert.equal(integerToWords(12_34_56_789, 'hinglish'), 'baarah crore chauntees lakh chhappan hazaar saat sau navaasi')
  assert.equal(integerToWords(-7, 'hinglish'), 'minus saat')
  assert.equal(integerToWords(1e16, 'en'), 'one zero zero zero zero zero zero zero zero zero zero zero zero zero zero zero zero')
})
await t('numberToWords: amount fractions only in Hinglish amount context', () => {
  assert.equal(numberToWords('2.5', 'hinglish', { amount: true }), 'dhaai')
  assert.equal(numberToWords('2.5', 'hinglish'), 'do point paanch')
  assert.equal(numberToWords('2.5', 'en', { amount: true }), 'two point five')
  assert.equal(numberToWords('abc', 'en'), 'abc')
})
await t('ordinalWords / yearWords / timeWords / readDigits / splitIdentifier', () => {
  assert.equal(ordinalWords(1, 'en'), 'first')
  assert.equal(ordinalWords(40, 'en'), 'fortieth')
  assert.equal(ordinalWords(103, 'en'), 'one hundred third')
  assert.equal(ordinalWords(2, 'hinglish'), 'doosra')
  assert.equal(yearWords(1999, 'en'), 'nineteen ninety-nine')
  assert.equal(yearWords(2000, 'en'), 'two thousand')
  assert.equal(yearWords(1905, 'en'), 'nineteen oh five')
  assert.equal(yearWords(2026, 'hinglish'), 'do hazaar chhabbees')
  assert.equal(timeWords(12, 45, null, 'hinglish'), 'paune ek baje')
  assert.equal(timeWords(25, 0, null, 'en'), null)
  assert.equal(timeWords(13, 0, 'pm', 'en'), null)
  assert.equal(readDigits('0-91'), 'zero nine one')
  assert.equal(splitIdentifier('getHTTPStatus'), 'get HTTP status')
})

// ---------------------------------------------------------------------------------------------
// Safety: emotion tags, CJK, never throws, speed
// ---------------------------------------------------------------------------------------------
await t('CJK text is returned unchanged (Chinese voices keep upstream reading)', () => {
  assert.equal(normalizeForSpeech('共 3 个文件，耗时 500ms。', 'en'), '共 3 个文件，耗时 500ms。')
})
await t('emotion tags are never touched; odd input does not throw', () => {
  assert.equal(normalizeForSpeech('<whisper>2 baje</whisper> milna.', 'hinglish'), '<whisper>do baje</whisper> milna.')
  assert.equal(normalizeForSpeech('', 'en'), '')
  assert.equal(normalizeForSpeech(undefined, 'en'), undefined)
  for (const s of ['$', '₹', '1,', ',5', '1..2', '::', '--', '1-', '12:', '99999999999999999999', 'a@b', 'x.y.z.', '///']) {
    assert.equal(typeof normalizeForSpeech(s, 'en'), 'string')
    assert.equal(typeof normalizeForSpeech(s, 'hinglish'), 'string')
  }
})
await t('fast: typical sentence well under 1 ms', () => {
  const s = 'Budget ₹1,50,000 hai, CTR 12.5% aur meeting 14:30 pe, details zappian.com pe, remoteAsrOn check karo.'
  for (let i = 0; i < 200; i++) normalizeForSpeech(s, 'hinglish') // warm up
  const n = 2000
  const t0 = performance.now()
  for (let i = 0; i < n; i++) normalizeForSpeech(s, i % 2 ? 'hinglish' : 'en')
  const per = (performance.now() - t0) / n
  assert.ok(per < 1, `per sentence ${per.toFixed(3)} ms`)
  console.log(`    (${(per * 1000).toFixed(0)} µs per sentence)`)
})

// ---------------------------------------------------------------------------------------------
// Language choice and config
// ---------------------------------------------------------------------------------------------
await t('resolveNormalizeLang: explicit, Devanagari, Hinglish words, English, session fallback', () => {
  assert.equal(resolveNormalizeLang('en', 'Budget kya hai', 'hinglish'), 'en')
  assert.equal(resolveNormalizeLang('hinglish', 'The budget is fine', 'en'), 'hinglish')
  assert.equal(resolveNormalizeLang('auto', 'बजट ₹500 है', 'en'), 'hinglish')
  assert.equal(resolveNormalizeLang('auto', 'Budget ₹500 hai.', 'en'), 'hinglish')
  assert.equal(resolveNormalizeLang('auto', 'The budget is ₹500 this month.', 'hinglish'), 'en')
  assert.equal(resolveNormalizeLang('auto', '₹500.', 'hinglish'), 'hinglish')
  assert.equal(resolveNormalizeLang('auto', '₹500.', undefined), 'en')
})
await t('rule 2: default is auto → inactive without remote ASR', () => {
  assert.deepEqual({ ...SPEECH_NORMALIZE_DEFAULTS }, { enabled: 'auto', language: 'auto' })
  assert.equal(speechNormalizeActive(undefined, false), false)
  assert.equal(speechNormalizeActive(undefined, true), true)
  assert.equal(speechNormalizeActive({ enabled: false }, true), false)
  assert.equal(speechNormalizeActive({ enabled: true }, false), true)
})
await t('SpeechNormalizer: identity and no watcher when inactive', () => {
  let on = false
  const n = new SpeechNormalizer({ config: () => undefined, remoteAsrOn: () => on, sessionLang: () => 'hinglish' })
  assert.equal(n.speechText('s', 'Budget ₹1,50,000 hai.'), 'Budget ₹1,50,000 hai.')
  assert.equal(n.beginStream('s', 1), undefined)
  on = true
  assert.equal(n.speechText('s', 'Budget ₹1,50,000 hai.'), 'Budget ek lakh pachaas hazaar rupaye hai.')
  assert.ok(n.beginStream('s', 1))
})

// ---------------------------------------------------------------------------------------------
// Code blocks / tables
// ---------------------------------------------------------------------------------------------
await t('CodeBlockWatcher: fences across deltas, tilde fences, tables, once only', () => {
  let w = new CodeBlockWatcher()
  assert.equal(w.feed('Here is the fix:\n`'), null)
  assert.equal(w.feed('``ts\nconst a = 1\n'), 'code')
  assert.equal(w.feed('```\nMore ```'), null) // once
  w = new CodeBlockWatcher()
  assert.equal(w.feed('~~~\nx\n~~~'), 'code')
  w = new CodeBlockWatcher()
  assert.equal(w.feed('| a | b |\n|---|'), null)
  assert.equal(w.feed('---|\n| 1 | 2 |\n'), 'table')
  w = new CodeBlockWatcher()
  assert.equal(w.feed('| a | b |\n| :--- | ---: |'), null)
  assert.equal(w.end(), 'table')
  w = new CodeBlockWatcher()
  assert.equal(w.feed('Use `inline` code and a - b - c list.\n---\n'), null)
  assert.equal(w.end(), null)
})
await t('notice: once per answer (turn), language from setting or session', () => {
  const n = new SpeechNormalizer({ config: () => ({ enabled: true, language: 'auto' }), remoteAsrOn: () => false, sessionLang: () => 'hinglish' })
  const a = n.beginStream('s1', 7)
  assert.equal(a.feed('Code:\n```js\nx\n```\n'), CODE_ON_SCREEN.hinglish.codeLine)
  const b = n.beginStream('s1', 7) // next step of the same turn
  assert.equal(b.feed('```\ny\n```'), null)
  const c = n.beginStream('s1', 8) // next turn
  assert.equal(c.feed('| a |\n|---|\n'), CODE_ON_SCREEN.hinglish.tableLine)
  const en = new SpeechNormalizer({ config: () => ({ enabled: true, language: 'en' }), remoteAsrOn: () => false, sessionLang: () => 'hinglish' })
  assert.equal(en.beginStream('x', undefined).feed('```'), 'The code is on screen.')
  const tracker = new CodeNoticeTracker()
  assert.equal(tracker.begin('z', undefined).feed('```'), 'code')
  assert.equal(tracker.begin('z', undefined).feed('```'), 'code') // unknown turn → per stream
})

// ---------------------------------------------------------------------------------------------
// TtsQueue hook: engine gets normalised text, captions keep the original
// ---------------------------------------------------------------------------------------------
await t('TtsQueue speechText hook: engine text normalised, frame text original; hook errors fall back', async () => {
  const seen = []
  const engine = { mime: 'audio/wav', synthesize: async (text) => { seen.push(text); return Buffer.from([1, 2, 3]) }, updateVoice() {}, close() {} }
  let throwIt = false
  const q = new TtsQueue({ engine, speechText: (sid, text) => { if (throwIt) throw new Error('x'); return normalizeForSpeech(text, 'en') } })
  const frames = []
  q.subscribe((f) => frames.push(f))
  q.enqueue('s', 'It costs ₹500.')
  await new Promise((r) => setTimeout(r, 30))
  throwIt = true
  q.enqueue('s', 'Now 42.')
  await new Promise((r) => setTimeout(r, 30))
  assert.deepEqual(seen, ['It costs five hundred rupees.', 'Now 42.'])
  assert.deepEqual(frames.filter((f) => f.final).map((f) => f.text), ['It costs ₹500.', 'Now 42.'])
  const plain = []
  const q2 = new TtsQueue({ engine: { ...engine, synthesize: async (text) => { plain.push(text); return Buffer.from([1]) } } })
  q2.enqueue('s', 'It costs ₹500.')
  await new Promise((r) => setTimeout(r, 30))
  assert.deepEqual(plain, ['It costs ₹500.'])
  q.close?.(); q2.close?.()
})

// ---------------------------------------------------------------------------------------------
// Wiring (index.ts / tts-queue.ts / build.mjs)
// ---------------------------------------------------------------------------------------------
await t('wiring: queue hook, schema key, stream notice, d.ts', () => {
  const index = readFileSync(src('index.ts'), 'utf8')
  assert.match(index, /speechText: \(sid, text\) => speechNorm\.speechText\(sid, text\)/)
  assert.match(index, /speechNormalize: SpeechNormalizeSchema,/)
  assert.match(index, /speechNorm\.beginStream\(sessionId, turnOfSession\.get\(sessionId\)\?\.turn\)/)
  assert.match(index, /const notice = codeNotice\?\.feed\(chunk\.text\)/)
  assert.match(index, /remoteAsrOn, sessionLang:/)
  const queue = readFileSync(src('tts-queue.ts'), 'utf8')
  assert.equal((queue.match(/synthText/g) ?? []).length, 4, 'synthText used for streaming, withMime and plain synthesis')
  const buildJs = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8')
  assert.match(buildJs, /export interface SpeechNormalizeConfig/)
})

console.log(`speech-normalize: ${passed} passed`)

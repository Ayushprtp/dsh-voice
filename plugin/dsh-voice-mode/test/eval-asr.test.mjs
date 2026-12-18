/**
 * Maya patch B1: Hinglish ASR evaluation — WER maths on hand-computed cases, the normalisation rules, the fixture
 * set's integrity, and scripts/eval-asr.mjs end to end against its local stub (offline; no Maya needed).
 * Run: node test/eval-asr.test.mjs
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodeWav16k } from '../src/remote-asr.ts'
import {
  charEdits, corruptReference, editCounts, looseKey, normalizeTokens, rate, readWav, resample, transliterateDevanagari,
  trimSilence, wordEdits,
} from '../scripts/asr-eval-core.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const script = join(root, 'scripts', 'eval-asr.mjs')
const fixtures = join(root, 'test', 'fixtures', 'hinglish')
let passed = 0
const t = (name, fn) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}

// ---------------------------------------------------------------------------------------------------------------
t('editCounts: hand-computed substitutions / deletions / insertions', () => {
  assert.deepEqual(editCounts(['a', 'b', 'c', 'd'], ['a', 'x', 'c']), { s: 1, d: 1, i: 0, n: 4 })
  assert.deepEqual(editCounts(['a', 'b'], ['a', 'b', 'c', 'd']), { s: 0, d: 0, i: 2, n: 2 })
  assert.deepEqual(editCounts([], []), { s: 0, d: 0, i: 0, n: 0 })
  assert.deepEqual(editCounts(['a'], []), { s: 0, d: 1, i: 0, n: 1 })
  assert.deepEqual(editCounts(['x', 'y', 'z'], ['z', 'y', 'x']), { s: 2, d: 0, i: 0, n: 3 })
})

t('WER is corpus level (sum of edits / sum of reference words), not a mean of per-clip rates', () => {
  const a = wordEdits('check the payout', 'check payout') // 1 deletion / 3
  const b = wordEdits('ok', 'okay ok') // 1 insertion / 1
  assert.equal(rate([a, b]), 2 / 4)
  assert.equal(rate([]), 0)
  assert.equal(rate([editCounts([], ['x'])]), 1)
})

t('normalisation: case, punctuation, danda, apostrophes, NFC, nukta, chandrabindu, Devanagari digits', () => {
  assert.deepEqual(normalizeTokens('Check the PAYOUT, now!'), ['check', 'the', 'payout', 'now'])
  assert.deepEqual(normalizeTokens('काम हो गया।'), ['काम', 'हो', 'गया'])
  assert.deepEqual(normalizeTokens("don't"), ['dont'])
  assert.deepEqual(normalizeTokens('ज़रूरी'), normalizeTokens('जरूरी')) // nukta
  assert.deepEqual(normalizeTokens('ज\u093Cरूरी'), normalizeTokens('ज़रूरी')) // decomposed vs precomposed
  assert.deepEqual(normalizeTokens('हैँ'), normalizeTokens('हैं')) // chandrabindu -> anusvara
  assert.deepEqual(normalizeTokens('१५ दिसंबर'), ['15', 'दिसंबर'])
  assert.deepEqual(normalizeTokens('a\u200Db'), ['ab'])
})

t('normalisation: numbers, currency, Indian units, time, ordinals', () => {
  assert.deepEqual(normalizeTokens('Set the payout to ₹450 per lead.'), ['set', 'the', 'payout', 'to', '450', 'rupees', 'per', 'lead'])
  assert.deepEqual(normalizeTokens('fifty thousand rupees'), ['50000', 'rupees'])
  assert.deepEqual(normalizeTokens('50,000 रुपये'), ['50000', 'rupees'])
  assert.deepEqual(normalizeTokens('पचास हज़ार रुपये'), ['50000', 'rupees'])
  assert.deepEqual(normalizeTokens('two hundred and five'), ['205'])
  assert.deepEqual(normalizeTokens('twenty five percent'), normalizeTokens('25%'))
  assert.deepEqual(normalizeTokens('2 lakh'), ['200000'])
  assert.deepEqual(normalizeTokens('दो लाख'), ['200000'])
  assert.deepEqual(normalizeTokens('1.5 crore'), ['15000000'])
  assert.deepEqual(normalizeTokens('ek crore'), normalizeTokens('one crore'))
  assert.deepEqual(normalizeTokens('lakh'), ['lakh'])
  assert.deepEqual(normalizeTokens('10:30 A.M.'), ['10', '30', 'am'])
  assert.deepEqual(normalizeTokens('15th December'), ['15', 'december'])
  assert.deepEqual(normalizeTokens('Rs. 500'), ['500', 'rupees'])
  // Documented non-conversions: "do" = give, a bare digit stays, sub IDs stay one token.
  assert.deepEqual(normalizeTokens('de do'), ['de', 'do'])
  assert.deepEqual(normalizeTokens('zp2trk s1 s2'), ['zp2trk', 's1', 's2'])
})

t('transliteration-insensitive key: romanised Hindi == Devanagari, English loanwords across scripts', () => {
  for (const [a, b] of [['karo', 'करो'], ['payout', 'पेआउट'], ['check', 'चेक'], ['leads', 'लीड्स'], ['kitne', 'कितने'],
    ['mein', 'में'], ['theek', 'ठीक'], ['accha', 'अच्छा'], ['postback', 'पोस्टबैक'], ['hai', 'है'], ['haan', 'हाँ']]) {
    assert.equal(looseKey(a), looseKey(b), `${a} vs ${b}`)
  }
  assert.notEqual(looseKey('payout'), looseKey('campaign'))
  assert.equal(looseKey('15'), '15')
  assert.equal(transliterateDevanagari('करो'), 'karo')
  const strict = wordEdits('Kal report bhej dena', 'कल report भेज देना', 'strict')
  const loose = wordEdits('Kal report bhej dena', 'कल report भेज देना', 'translit')
  assert.deepEqual([strict.s, loose.s], [3, 0])
})

t('CER: code points of the normalised text without spaces', () => {
  assert.deepEqual(charEdits('ab cd', 'abed'), { s: 1, d: 0, i: 0, n: 4 })
  assert.equal(rate([charEdits('कल', 'कल')]), 0)
})

t('WAV helpers: PCM16 round trip, resample length, trim', () => {
  const tone = new Float32Array(16000).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / 16000))
  const { samples, sampleRate } = readWav(encodeWav16k([tone]))
  assert.equal(sampleRate, 16000)
  assert.equal(samples.length, 16000)
  assert.ok(Math.abs(samples[100] - tone[100]) < 1e-3)
  assert.equal(resample(new Float32Array(24000), 24000, 16000).length, 16000)
  const padded = new Float32Array(32000)
  padded.set(tone.subarray(0, 8000), 12000)
  const trimmed = trimSilence(padded, 16000, { padMs: 0 })
  assert.ok(trimmed.length >= 7800 && trimmed.length <= 8200, String(trimmed.length))
})

t('corruptReference: one substitution + one deletion (n >= 2), one deletion (n = 1)', () => {
  assert.equal(corruptReference('a b c'), 'zzz9 b')
  assert.equal(corruptReference('haan'), '')
  assert.deepEqual(wordEdits('check the payout for campaign 15', corruptReference('check the payout for campaign 15')), { s: 1, d: 1, i: 0, n: 6 })
})

// ---------------------------------------------------------------------------------------------------------------
const manifest = JSON.parse(readFileSync(join(fixtures, 'manifest.json'), 'utf8'))
t('fixture set: >= 60 clips, >= 20 per language, >= 3 voices, 16 kHz mono, hashes match, < 15 MB, labelled TTS', () => {
  const u = manifest.utterances
  assert.equal(manifest.source, 'tts-generated')
  assert.match(manifest.note, /TTS-generated/)
  assert.ok(u.length >= 60, String(u.length))
  for (const lang of ['hi', 'hinglish', 'en']) assert.ok(u.filter((x) => x.language === lang).length >= 20, lang)
  assert.ok(new Set(u.map((x) => x.voice)).size >= 3)
  assert.equal(new Set(u.map((x) => x.id)).size, u.length)
  let bytes = 0
  for (const x of u) {
    const buf = readFileSync(join(fixtures, x.file))
    bytes += buf.length
    assert.equal(createHash('sha256').update(buf).digest('hex'), x.sha256, x.id)
    assert.equal(buf.readUInt16LE(22), 1, `${x.id} mono`)
    assert.equal(buf.readUInt32LE(24), 16000, `${x.id} 16 kHz`)
    assert.ok(x.text.trim(), x.id)
  }
  assert.ok(bytes < 15 * 1024 * 1024, `${bytes} bytes`)
  const all = u.map((x) => x.text).join(' ')
  for (const term of ['ClickGo', 'zp2trk', 'postback', 'payout', 'PENDING', 'PAYABLE', 'REVOKED', 's1', 's7', 'campaign 15', 'EBC', '₹', 'lakh', 'crore', 'December']) {
    assert.ok(all.includes(term), term)
  }
  assert.ok(u.filter((x) => x.language === 'hi').every((x) => /[\u0900-\u097F]/.test(x.text)))
})

t('baseline.json: real Maya run, labelled "TTS-generated audio; real-voice WER still required"', () => {
  const b = JSON.parse(readFileSync(join(fixtures, 'baseline.json'), 'utf8'))
  assert.match(b.note, /TTS-generated audio; real-voice WER still required/)
  assert.ok(b.variants.raw.overall.utterances >= 60)
  for (const s of ['overall', 'hi', 'hinglish', 'en']) assert.equal(typeof b.variants.raw[s].wer, 'number', s)
  assert.ok(!JSON.stringify(b).match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/), 'no IP address in the baseline')
})

{
  const { mergeAsrReplacementPresets } = await import('../src/asr-presets.ts')
  const { createAsrReplacer } = await import('../src/asr-replacements.ts')
  const fix = createAsrReplacer(mergeAsrReplacementPresets([], ['team-zappian']).rules)
  t('team-zappian preset (B1 additions): fixes the Maya misses seen in the baseline, leaves look-alikes alone', () => {
    for (const [heard, want] of [
      ['cligo पे आज कितने post back आए', 'ClickGo पे आज कितने postback आए'],
      ['नया offer clickto पर live कर दो', 'नया offer ClickGo पर live कर दो'],
      ['the zp to tracking link is returning an error', 'the zp2trk tracking link is returning an error'],
      ['how many post bags did click go receive today', 'how many postbacks did ClickGo receive today'],
      ['send s one and s 2 in the post back यू rl', 'send s one and s2 in the postback URL'], // no 's one': it would hit 'sone'
      ['postback यूआर l में s एक और s दो दोनों भेजो', 'postback URL में s1 और s2 दोनों भेजो'],
      ['और फिर एस 3 का data भेजो', 'और फिर s3 का data भेजो'],
    ]) assert.equal(fix(heard, false), want)
    for (const keep of ['its 2 s', 's 8', 'postbacks', 'sone', 'main sone ja raha hoon', 'zp', 'zp tour']) assert.equal(fix(keep, false), keep)
  })
  const b = JSON.parse(readFileSync(join(fixtures, 'baseline.json'), 'utf8'))
  t('baseline: with the preset, WER (translit) drops vs raw in every language (measured on the same clips)', () => {
    for (const s of ['overall', 'hi', 'hinglish', 'en']) assert.ok(b.variants.replaced[s].werTranslit < b.variants.raw[s].werTranslit, s)
    // before the B1 additions the preset gave 40.1% strict / 15.1% translit overall (docs/maya-asr-baseline.md)
    assert.ok(b.variants.replaced.overall.wer < 0.40 && b.variants.replaced.overall.werTranslit < 0.10, JSON.stringify(b.variants.replaced.overall))
  })
}

// ---------------------------------------------------------------------------------------------------------------
// End to end through the stub server (same request shape as the plugin: remoteTranscribe from src/remote-asr.ts).
const tmp = mkdtempSync(join(tmpdir(), 'dsh-eval-asr-'))
try {
  const mk = (freq, ms) => encodeWav16k([new Float32Array(Math.round(16 * ms)).map((_, i) => 0.3 * Math.sin((2 * Math.PI * freq * i) / 16000))])
  const small = {
    source: 'tts-generated',
    note: 'unit-test clips',
    utterances: [
      { id: 'e1', language: 'en', voice: 'x', text: 'check the payout for campaign 15', file: 'e1.wav' },
      { id: 'g1', language: 'hinglish', voice: 'x', text: 'ClickGo pe aaj kitne postback aaye', file: 'g1.wav' },
      { id: 'g2', language: 'hinglish', voice: 'x', text: 'haan', file: 'g2.wav' },
    ],
  }
  writeFileSync(join(tmp, 'e1.wav'), mk(300, 400))
  writeFileSync(join(tmp, 'g1.wav'), mk(500, 400))
  writeFileSync(join(tmp, 'g2.wav'), mk(700, 300))
  writeFileSync(join(tmp, 'manifest.json'), JSON.stringify(small))
  const run = (...a) => {
    const r = spawnSync(process.execPath, [script, '--manifest', join(tmp, 'manifest.json'), '--json', ...a], { encoding: 'utf8' })
    return { code: r.status, json: r.stdout.trim() ? JSON.parse(r.stdout) : null, err: r.stderr }
  }

  const id = run('--stub', 'identity', '--out-json', join(tmp, 'identity.json'))
  t('stub identity: exit 0, WER/CER 0 everywhere, request shape accepted (multipart, response_format=json)', () => {
    assert.equal(id.code, 0, id.err)
    assert.equal(id.json.failures, 0)
    for (const m of Object.values(id.json.variants.raw)) assert.deepEqual([m.wer, m.werTranslit, m.cer], [0, 0, 0])
    assert.equal(id.json.endpoint, 'stub')
  })

  const bad = run('--stub', 'corrupt', '--out-json', join(tmp, 'corrupt.json'))
  t('stub corrupt: hand-computed WER (en 2/6, hinglish 3/7, overall 5/13)', () => {
    assert.equal(bad.code, 0, bad.err)
    const v = bad.json.variants.raw
    assert.equal(v.en.wer, Math.round((2 / 6) * 1e4) / 1e4)
    assert.equal(v.hinglish.wer, Math.round((3 / 7) * 1e4) / 1e4)
    assert.equal(v.overall.wer, Math.round((5 / 13) * 1e4) / 1e4)
    assert.deepEqual([v.overall.substitutions, v.overall.deletions, v.overall.insertions], [2, 3, 0])
    assert.equal(v.overall.exact, 0)
  })

  t('gate: worse than baseline -> exit 1; better or within tolerance -> exit 0', () => {
    const worse = run('--stub', 'corrupt', '--baseline', join(tmp, 'identity.json'))
    assert.equal(worse.code, 1)
    assert.match(worse.err, /WER gate FAILED/)
    assert.equal(run('--stub', 'identity', '--baseline', join(tmp, 'corrupt.json')).code, 0)
    assert.equal(run('--stub', 'corrupt', '--baseline', join(tmp, 'identity.json'), '--tolerance', '0.6').code, 0)
  })

  t('presets variant: --presets team-zappian adds a "replaced" variant; unknown preset -> exit 2', () => {
    const r = run('--stub', 'identity', '--presets', 'team-zappian')
    assert.equal(r.code, 0, r.err)
    assert.ok(r.json.variants.replaced)
    assert.equal(run('--stub', 'identity', '--presets', 'nope').code, 2)
  })

  t('--rescore re-scores stored hypotheses without network', () => {
    const r = run('--rescore', join(tmp, 'corrupt.json'))
    assert.equal(r.code, 0, r.err)
    assert.equal(r.json.variants.raw.overall.wer, bad.json.variants.raw.overall.wer)
  })

  t('stub identity over the full fixture set: WER 0 (normalisation idempotent on every reference)', () => {
    const r = spawnSync(process.execPath, [script, '--stub', 'identity', '--json', '--baseline', join(fixtures, 'baseline.json')], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    const j = JSON.parse(r.stdout)
    assert.equal(j.variants.raw.overall.utterances, manifest.utterances.length)
    assert.equal(j.variants.raw.overall.wer, 0)
  })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

assert.ok(statSync(script).isFile())
console.log(`\neval-asr: ${passed} passed`)

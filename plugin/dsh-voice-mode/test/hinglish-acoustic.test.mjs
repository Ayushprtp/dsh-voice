/**
 * Maya patch B2: Hinglish cases for the ADR-0005 acoustic regression harness — endpointing (pause mid-sentence),
 * barge-in and backchannel while the assistant speaks.
 *
 * What this test can and cannot claim:
 *   - The clips are TTS-generated user-side audio without a TTS reference track. ADR-0005 §0.5: VAD-layer fixtures
 *     must be real recordings, so these clips are NOT replayed through Silero VAD / the echo gate. The pause check
 *     below is an energy proxy (frame RMS), not the VAD.
 *   - Endpointing and backchannel are checked where the product has a pure decision function: `endpointConfirmMs`
 *     (asr-host.ts) and `matchBackchannel` (asr.ts), against the reference text AND what Maya Transcribe returned
 *     for the clip (`observed`, recorded once by scripts/observe-acoustic-fixtures.mjs).
 *   - Current product results are LOCKED (known gaps are asserted, like test/endpoint-hesitation.test.mjs), and the
 *     candidate rules in src/hinglish-turn-cues.ts are evaluated next to them. The candidates are not wired in.
 * Run: node test/hinglish-acoustic.test.mjs (no network, no models).
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { endpointConfirmMs } from '../src/asr-host.ts'
import { matchBackchannel } from '../src/asr.ts'
import { hinglishContinuationTail, matchBackchannelHinglish, normalizeCueText } from '../src/hinglish-turn-cues.ts'
import { readWav } from '../scripts/asr-eval-core.mjs'

const dir = fileURLToPath(new URL('./fixtures/hinglish-acoustic/', import.meta.url))
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
const { samples: textSamples } = JSON.parse(readFileSync(new URL('./fixtures/endpoint-hesitation-hinglish.json', import.meta.url), 'utf8'))
const clips = manifest.clips
const by = (scenario) => clips.filter((c) => c.scenario === scenario)
const SILENCE_MS = manifest.assumptions.silenceMs
const CANDIDATE_TAIL_MS = 800 // same as the upstream conjunction window (CONFIRM_CONJUNCTION_MS)

let passed = 0
const t = (name, fn) => {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}

/** Longest run of 20 ms frames below -50 dBFS inside the clip (energy proxy for a pause). */
function longestPauseMs(samples) {
  const f = 320
  let run = 0
  let best = 0
  for (let i = 0; i + f <= samples.length; i += f) {
    let s = 0
    for (let k = i; k < i + f; k++) s += samples[k] * samples[k]
    if (10 * Math.log10(s / f + 1e-12) < -50) best = Math.max(best, (run += 20))
    else run = 0
  }
  return best
}

/**
 * Turn count for one pause, following the host's endpoint chain: the VAD ends the segment after `silenceMs` of
 * silence, then the endpoint waits `confirmMs`; speech that resumes inside that window cancels the endpoint.
 */
const turnsFor = (pauseMs, confirmMs) => (pauseMs >= SILENCE_MS && pauseMs > SILENCE_MS + confirmMs ? 2 : 1)
const baselineConfirm = (text, spokenMs) => endpointConfirmMs(text, spokenMs)
const candidateConfirm = (text, spokenMs) => (hinglishContinuationTail(text) ? CANDIDATE_TAIL_MS : endpointConfirmMs(text, spokenMs))

// ---------------------------------------------------------------------------------------------------------------
t('fixture set: 5 endpoint / 5 barge-in / 8 backchannel, 16 kHz mono, hashes match, small, labelled TTS + no VAD replay', () => {
  assert.deepEqual([by('endpoint').length, by('barge-in').length, by('backchannel').length], [5, 5, 8])
  assert.equal(manifest.source, 'tts-generated')
  assert.match(manifest.note, /NOT valid input for the VAD/)
  let bytes = 0
  for (const c of clips) {
    const buf = readFileSync(join(dir, c.file))
    bytes += buf.length
    assert.equal(createHash('sha256').update(buf).digest('hex'), c.sha256, c.id)
    assert.equal(buf.readUInt16LE(22), 1, c.id)
    assert.equal(buf.readUInt32LE(24), 16000, c.id)
    assert.equal(typeof c.observed?.whole, 'string', `${c.id} observed`)
    if (c.scenario !== 'endpoint') assert.equal(c.expect.backchannel, c.scenario === 'backchannel', c.id)
    if (c.scenario !== 'endpoint') assert.equal(c.expect.interrupt, c.scenario === 'barge-in', c.id)
  }
  assert.ok(bytes < 2 * 1024 * 1024, String(bytes))
  for (const w of ['haan', 'accha', 'hmm', 'ok', 'theek hai']) assert.ok(by('backchannel').some((c) => c.text.toLowerCase().startsWith(w)), w)
})

t('endpoint clips: the measured pause matches the label (energy proxy) and sits where segmentsMs says', () => {
  for (const c of by('endpoint')) {
    const { samples } = readWav(readFileSync(join(dir, c.file)))
    const sil = c.segmentsMs.find((s) => s.kind === 'silence')
    const pause = longestPauseMs(samples)
    const labelled = sil.endMs - sil.startMs
    assert.ok(pause >= labelled && pause <= labelled + 300, `${c.id}: pause ${pause} vs label ${labelled}`)
    // silence really is silent, speech before and after really is speech
    const rms = (a, b) => Math.sqrt(samples.subarray(a * 16, b * 16).reduce((x, v) => x + v * v, 0) / ((b - a) * 16))
    assert.equal(rms(sil.startMs, sil.endMs), 0, c.id)
    const first = c.segmentsMs[0]
    const last = c.segmentsMs.at(-1)
    assert.ok(rms(first.startMs, first.endMs) > 0.01 && rms(last.startMs, last.endMs) > 0.01, c.id)
  }
})

const endpointRows = by('endpoint').map((c) => {
  const { samples } = readWav(readFileSync(join(dir, c.file)))
  const pause = longestPauseMs(samples)
  const first = c.segmentsMs[0]
  const spoken = first.endMs - first.startMs
  return {
    id: c.id,
    pause,
    baselineRef: turnsFor(pause, baselineConfirm(c.expect.firstPart, spoken)),
    candidateRef: turnsFor(pause, candidateConfirm(c.expect.firstPart, spoken)),
    candidateObserved: turnsFor(pause, candidateConfirm(c.observed.firstSegment, spoken)),
    observed: c.observed.firstSegment,
  }
})

t('endpointing, current product (LOCKED): a 2 s "matlab…" pause splits the request into two turns', () => {
  // ep01 (0.7 s pause) stays one turn: the VAD never ends the segment. ep02-05 (2 s) end after silenceMs and the
  // 200 ms confirm window: the product does not know Hindi/Hinglish hesitation words (CONJUNCTION_TAIL is Chinese).
  assert.deepEqual(endpointRows.map((r) => [r.id, r.baselineRef]), [['ep01', 1], ['ep02', 2], ['ep03', 2], ['ep04', 2], ['ep05', 2]])
  for (const c of by('endpoint')) assert.equal(c.expect.turns, 1, c.id) // expected label: one turn
})

t('endpointing, candidate tail rule: keeps every clip one turn on the reference text', () => {
  assert.deepEqual(endpointRows.map((r) => r.candidateRef), [1, 1, 1, 1, 1])
})

t('endpointing, candidate on what Maya actually heard for the first part (LOCKED): ep04 "तो" -> "2", ep05 "So" -> "सौ"', () => {
  assert.deepEqual(endpointRows.map((r) => [r.id, r.observed, r.candidateObserved]), [
    ['ep01', 'मतलब', 1], ['ep02', 'मतलब', 1], ['ep03', 'और फिर', 1], ['ep04', '2', 2], ['ep05', 'सौ', 2],
  ])
})

// ---------------------------------------------------------------------------------------------------------------
function evaluateText(confirm) {
  const early = []
  const delayed = []
  for (const s of textSamples) {
    const ms = confirm(s.text, s.spokenMs)
    if (s.group === 'A' && ms < CANDIDATE_TAIL_MS) early.push(s.id)
    if (s.group === 'B' && ms >= CANDIDATE_TAIL_MS) delayed.push(s.id)
  }
  return { early, delayed }
}

t('endpoint text samples: 20 incomplete (A) / 16 complete (B, 4 tricky), unique, labelled', () => {
  assert.deepEqual(['A', 'B'].map((g) => textSamples.filter((s) => s.group === g).length), [20, 16])
  assert.equal(new Set(textSamples.map((s) => s.id)).size, textSamples.length)
  for (const s of textSamples) assert.ok(s.group === 'A' ? s.continuation : s.reason, s.id)
  assert.equal(textSamples.filter((s) => s.tricky).length, 4)
})

t('endpoint text, current product (LOCKED): all 20 incomplete Hinglish/Hindi/English samples get the short window', () => {
  const r = evaluateText(baselineConfirm)
  assert.equal(r.early.length, 20)
  assert.deepEqual(r.delayed, [])
})

t('endpoint text, candidate: 0 early cuts; waits too long only on the 4 tricky complete sentences', () => {
  const r = evaluateText(candidateConfirm)
  assert.deepEqual(r.early, [])
  assert.deepEqual(r.delayed, textSamples.filter((s) => s.tricky).map((s) => s.id))
})

// ---------------------------------------------------------------------------------------------------------------
const texts = (c) => [c.text, c.observed.whole]

t('backchannel, current product (LOCKED): only the reference "Ok." is a backchannel; Maya\'s "okay" and every Hindi/Hinglish one would count as barge-in', () => {
  const hits = by('backchannel').flatMap((c) => texts(c).filter((x) => matchBackchannel(x)).map((x) => `${c.id}:${x}`))
  assert.deepEqual(hits, ['bc04:Ok.'])
  for (const c of by('barge-in')) for (const x of texts(c)) assert.equal(matchBackchannel(x), false, `${c.id}: ${x}`)
})

t('backchannel, candidate: every backchannel clip (reference and Maya text, incl. the stray " l") is a backchannel, never barge-in', () => {
  for (const c of by('backchannel')) for (const x of texts(c)) assert.equal(matchBackchannelHinglish(x), true, `${c.id}: ${x}`)
})

t('backchannel, candidate: no barge-in clip is a backchannel ("Haan lekin pehle postback check karo" interrupts)', () => {
  for (const c of by('barge-in')) for (const x of texts(c)) assert.equal(matchBackchannelHinglish(x), false, `${c.id}: ${x}`)
  for (const x of ['nahi', 'ruko', 'stop', 'haan lekin ruko', 'accha suno', 'ok stop', 'हम लोग', '']) assert.equal(matchBackchannelHinglish(x), false, x)
})

t('cue normalisation: nukta, chandrabindu, danda, Maya trailing " l" only after Devanagari', () => {
  assert.equal(normalizeCueText('हाँ जी।'), 'हां जी')
  assert.equal(normalizeCueText('ठीक है l'), 'ठीक है')
  assert.equal(normalizeCueText('hmm l'), 'hmm l')
  assert.equal(normalizeCueText('Theek hai!'), 'theek hai')
  assert.equal(hinglishContinuationTail('campaign 15 ka'), true)
  assert.equal(hinglishContinuationTail('campaign 15 ka payout kitna hai'), false)
  assert.equal(hinglishContinuationTail('Matlab...'), true)
})

console.log('\nclip | pause ms | product turns | candidate turns (reference) | candidate turns (Maya first part)')
for (const r of endpointRows) console.log(`${r.id} | ${r.pause} | ${r.baselineRef} | ${r.candidateRef} | ${r.candidateObserved} (${r.observed})`)
console.log(`\nhinglish-acoustic: ${passed} passed`)

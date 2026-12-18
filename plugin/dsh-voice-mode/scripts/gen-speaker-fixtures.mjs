#!/usr/bin/env node
/**
 * Maya patch A4: build the speaker-verification fixtures from TTS voices (MANUAL, needs a Maya TTS server).
 *
 * TTS voices are a PROXY for real people: they show the pipeline separates distinct voices, they do NOT prove
 * the ≥95% accept/reject target on real humans. Real enrolment results must be measured by a human.
 *
 * Usage (sequential, small: 8 voices × 13 requests):
 *   node scripts/gen-speaker-fixtures.mjs --tts http://<maya-host>:8202/v1 [--model <path to speaker .onnx>]
 * Writes test/fixtures/speaker/embeddings.json (+ two short 16 kHz WAVs). Audio stays local; nothing is uploaded.
 */
import { writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const tts = arg('--tts', '')
if (!tts) { console.error('need --tts http://<maya-host>:8202/v1'); process.exit(2) }
const MODEL_FILE = '3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx'
const model = arg('--model', join(homedir(), '.cache', 'dsh-voice-mode', 'models', 'csukuangfj', 'speaker-embedding-models', MODEL_FILE))
if (!existsSync(model)) { console.error('model not found: ' + model + ' (enable speakerVerify once, or download it)'); process.exit(2) }
const outDir = fileURLToPath(new URL('../test/fixtures/speaker/', import.meta.url))
mkdirSync(outDir, { recursive: true })

const VOICES = ['Ahana', 'Vaidehi', 'Jahnavi', 'Charvi', 'Anirban', 'Siddhant', 'Nakul', 'Satvik']
const ENROLL = [
  'Namaste, main aaj ke campaign ki report dekh raha hoon, please pichhle hafte ke leads ka summary bhej do.',
  'Hello team, today we need to check the postback logs and confirm that every payout is tracked correctly.',
  'कृपया आज की रिपोर्ट तैयार करो और कल सुबह तक सभी क्लाइंट्स को ईमेल भेज दो।',
]
const TEST = [
  'ClickGo ka dashboard khol do.',
  'Check the conversion rate for yesterday.',
  'आज कितने लीड्स आए हैं?',
  'Payout report ko CSV mein export karo.',
  'Stop the email campaign for now, please.',
  'Kal ki meeting ka agenda bana do.',
  'Send the invoice to the client today.',
  'zp2trk wale links check karo.',
  'मुझे पिछले महीने का डेटा दिखाओ।',
  'Haan theek hai, ise publish kar do.',
]

function readWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error('not wav')
  let p = 12, rate = 0, ch = 1, bits = 16, data = null
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4), size = buf.readUInt32LE(p + 4)
    if (id === 'fmt ') { ch = buf.readUInt16LE(p + 10); rate = buf.readUInt32LE(p + 12); bits = buf.readUInt16LE(p + 22) }
    if (id === 'data') { data = buf.subarray(p + 8, p + 8 + Math.min(size, buf.length - p - 8)); break }
    p += 8 + size + (size & 1)
  }
  if (!data || bits !== 16) throw new Error('unsupported wav')
  const n = Math.floor(data.length / 2 / ch), out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = data.readInt16LE(i * 2 * ch) / 32768
  return { rate, samples: out }
}
/** Windowed-sinc low-pass (cutoff just under the new Nyquist) + linear resample. */
function to16k(x, rate) {
  if (rate === 16000) return x
  const fc = 7600 / rate, taps = 63, h = new Float32Array(taps); let sum = 0
  for (let i = 0; i < taps; i++) { const m = i - (taps - 1) / 2; const w = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1)); h[i] = (m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m)) * w; sum += h[i] }
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) { let a = 0; for (let k = 0; k < taps; k++) { const j = i + k - (taps - 1) / 2; if (j >= 0 && j < x.length) a += x[j] * h[k] } y[i] = a / sum }
  const n = Math.floor((x.length * 16000) / rate), out = new Float32Array(n)
  for (let i = 0; i < n; i++) { const s = (i * rate) / 16000, i0 = Math.floor(s), f = s - i0; out[i] = (y[i0] ?? 0) * (1 - f) + (y[i0 + 1] ?? y[i0] ?? 0) * f }
  return out
}
function wav16(samples) {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2)
  return b
}
async function speak(voice, text) {
  const res = await fetch(tts.replace(/\/+$/, '') + '/audio/speech', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'maya', input: text, voice, response_format: 'wav' }), signal: AbortSignal.timeout(60000),
  })
  if (!res.ok) throw new Error(`TTS ${res.status} for ${voice}`)
  const w = readWav(Buffer.from(await res.arrayBuffer()))
  return to16k(w.samples, w.rate)
}

const require = createRequire(import.meta.url)
const sherpa = require('sherpa-onnx-node')
const ex = new sherpa.SpeakerEmbeddingExtractor({ model, numThreads: 2, debug: 0 })
const embed = (s) => { const st = ex.createStream(); st.acceptWaveform({ sampleRate: 16000, samples: s }); st.inputFinished(); return Array.from(ex.compute(st), (v) => Number(v.toFixed(5))) }

const out = { model: MODEL_FILE, note: 'TTS voices (Maya) as speaker proxies; not real people.', voices: {} }
for (const v of VOICES) {
  const rec = { enroll: [], test: [], testMs: [] }
  for (const t of ENROLL) rec.enroll.push(embed(await speak(v, t)))
  for (const [i, t] of TEST.entries()) {
    const s = await speak(v, t)
    rec.test.push(embed(s)); rec.testMs.push(Math.round((s.length / 16000) * 1000))
    if (i === 0 && (v === 'Ahana' || v === 'Vaidehi')) writeFileSync(join(outDir, `${v.toLowerCase()}-test1.wav`), wav16(s))
  }
  out.voices[v] = rec
  console.log(`${v}: ${rec.enroll.length} enrol + ${rec.test.length} test (ms ${rec.testMs.join(',')})`)
}
writeFileSync(join(outDir, 'embeddings.json'), JSON.stringify(out) + '\n')
console.log('wrote ' + join(outDir, 'embeddings.json'))

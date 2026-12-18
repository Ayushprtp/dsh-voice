#!/usr/bin/env node
/**
 * Maya patch E3: wake-word evaluation ("Hey Maya" / "Maya suno").
 *
 *   node scripts/eval-wake.mjs --gen <dir>                       # make TTS samples (sequential, Maya TTS)
 *   node scripts/eval-wake.mjs --dir <dir> --kws <model-dir>     # sherpa-onnx keyword spotter
 *   node scripts/eval-wake.mjs --dir <dir> --asr                 # asr-prefix fallback through Maya STT
 *   add --json <file> to save the report
 *
 * Samples are synthetic (Maya TTS voices), not office audio: the numbers are a first filter, not the
 * false-wake rate of a real office. The 1-hour office test is a human task (docs/maya-integration.md §8.4).
 * Env: MAYA_TTS_URL (default http://127.0.0.1:8202/v1/audio/speech), MAYA_STT_URL (default
 * http://127.0.0.1:8201/v1/audio/transcriptions). Generated audio stays in <dir>; nothing is committed.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { tmpdir } from 'node:os'
import { pathToFileURL, fileURLToPath } from 'node:url'

const TTS_URL = process.env.MAYA_TTS_URL || 'http://127.0.0.1:8202/v1/audio/speech'
const STT_URL = process.env.MAYA_STT_URL || 'http://127.0.0.1:8201/v1/audio/transcriptions'
const args = process.argv.slice(2)
const arg = (name, def = '') => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : def
}
const has = (name) => args.includes(name)

const VOICES = ['Nivedita', 'Ahana', 'Malini', 'Nakul', 'Vasant', 'Siddhant']
const POSITIVE = [
  'Hey Maya, aaj ka report dikhao.',
  'Hey Maya.',
  'Hey Maya, what is the status?',
  'Maya suno, campaign ka payout check karo.',
  'Maya suno.',
  'माया सुनो, आज की रिपोर्ट दिखाओ।',
]
const NEGATIVE = [
  'Hey, can you send me the postback logs?',
  'Mayank, lunch ke baad meeting hai.',
  'My order has not arrived yet.',
  'Hema ne ClickGo pe naya campaign banaya.',
  'Hey man, kya scene hai aaj?',
  'Maaya ji ka phone aaya tha, unko call back karna.',
  'Suno, payout kab tak aayega?',
  'मैं आज ऑफिस देर से आऊंगा।',
  'Kal ki report mein leads kam aaye hain.',
  'Please share the zp2trk tracking link with the publisher.',
  'Hey there, are we on track for the launch?',
  'Ye wala campaign pause kar do abhi ke liye.',
]
const DEFAULT_PHRASES = ['hey maya', 'hi maya', 'hello maya', 'ok maya', 'maya suno', 'हे माया', 'माया सुनो']

// gigaspeech BPE tokens for the default keywords (sentencepiece bpe.model of the 3.3M KWS model)
const GIGASPEECH_KEYWORDS = ['▁HE Y ▁MA Y A @HEY_MAYA', '▁HI ▁MA Y A @HI_MAYA', '▁O K ▁MA Y A @OK_MAYA', '▁MA Y A ▁SU N O @MAYA_SUNO']

function parseWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV')
  let off = 12
  let rate = 16000
  let channels = 1
  let bits = 16
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4)
    let size = buf.readUInt32LE(off + 4)
    const body = off + 8
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(body + 2)
      rate = buf.readUInt32LE(body + 4)
      bits = buf.readUInt16LE(body + 14)
    } else if (id === 'data') {
      if (size === 0xffffffff || body + size > buf.length) size = buf.length - body
      const n = Math.floor(size / (bits / 8) / channels)
      const out = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const p = body + i * channels * (bits / 8)
        out[i] = bits === 16 ? buf.readInt16LE(p) / 32768 : bits === 32 ? buf.readFloatLE(p) : 0
      }
      return { rate, samples: out }
    }
    off = body + size + (size % 2)
  }
  throw new Error('no data chunk')
}

function resample(samples, from, to) {
  if (from === to) return samples
  const n = Math.floor((samples.length * to) / from)
  const out = new Float32Array(n)
  const r = from / to
  for (let i = 0; i < n; i++) {
    const x = i * r
    const a = Math.floor(x)
    const f = x - a
    out[i] = (samples[a] ?? 0) * (1 - f) + (samples[a + 1] ?? 0) * f
  }
  return out
}

function wav16(samples) {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8)
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2)
  return b
}

async function generate(dir) {
  mkdirSync(dir, { recursive: true })
  const manifest = []
  for (const voice of VOICES) {
    for (const [label, list] of [['pos', POSITIVE], ['neg', NEGATIVE]]) {
      for (const [i, text] of list.entries()) {
        const file = `${label}-${voice}-${i}.wav`
        if (!existsSync(join(dir, file))) {
          const res = await fetch(TTS_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model: 'maya', input: text, voice, response_format: 'wav' }),
            signal: AbortSignal.timeout(60000),
          })
          if (!res.ok) throw new Error(`TTS ${res.status} for ${file}`)
          const w = parseWav(Buffer.from(await res.arrayBuffer()))
          writeFileSync(join(dir, file), wav16(resample(w.samples, w.rate, 16000)))
        }
        manifest.push({ file, text, label, voice })
        process.stdout.write('.')
      }
    }
  }
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
  console.log(`\n${manifest.length} samples in ${dir}`)
}

function load(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
  return manifest.map((m) => ({ ...m, samples: parseWav(readFileSync(join(dir, m.file))).samples }))
}

function summarize(name, rows) {
  const pos = rows.filter((r) => r.label === 'pos')
  const neg = rows.filter((r) => r.label === 'neg')
  const negSeconds = neg.reduce((s, r) => s + r.seconds, 0)
  const falseWakes = neg.filter((r) => r.hit).length
  const out = {
    engine: name,
    positives: pos.length,
    hits: pos.filter((r) => r.hit).length,
    hitRate: pos.length ? +(pos.filter((r) => r.hit).length / pos.length).toFixed(3) : null,
    hitRateEnglish: rate(pos.filter((r) => /hey maya/i.test(r.text))),
    hitRateMayaSuno: rate(pos.filter((r) => /maya suno|माया सुनो/i.test(r.text))),
    negatives: neg.length,
    negativeSeconds: +negSeconds.toFixed(1),
    falseWakes,
    falseWakesPerSyntheticHour: negSeconds > 0 ? +((falseWakes / negSeconds) * 3600).toFixed(1) : null,
    falseWakeTexts: neg.filter((r) => r.hit).map((r) => `${r.voice}: ${r.text} -> ${r.detail}`),
    misses: pos.filter((r) => !r.hit).map((r) => `${r.voice}: ${r.text} -> ${r.detail}`),
  }
  return out
}
function rate(list) {
  return list.length ? +(list.filter((r) => r.hit).length / list.length).toFixed(3) : null
}

async function runKws(samples, modelDir, keywordsFile) {
  const require = createRequire(import.meta.url)
  const sherpa = require('sherpa-onnx-node')
  const kwFile = keywordsFile || join(tmpdir(), `dshvm-kws-${process.pid}.txt`)
  if (!keywordsFile) writeFileSync(kwFile, GIGASPEECH_KEYWORDS.join('\n') + '\n')
  const pick = (re) => {
    const all = readdirSafe(modelDir).filter((f) => re.test(f))
    return join(modelDir, all.find((f) => f.includes('int8')) ?? all[0])
  }
  const kws = new sherpa.KeywordSpotter({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: pick(/^encoder.*\.onnx$/), decoder: pick(/^decoder.*\.onnx$/), joiner: pick(/^joiner.*\.onnx$/) },
      tokens: join(modelDir, 'tokens.txt'),
      numThreads: 1,
      provider: 'cpu',
    },
    keywordsScore: Number(arg('--score', '1.0')),
    keywordsThreshold: Number(arg('--threshold', '0.25')),
    numTrailingBlanks: 1,
    keywordsFile: kwFile,
  })
  const rows = []
  for (const s of samples) {
    const stream = kws.createStream()
    const pad = new Float32Array(8000)
    stream.acceptWaveform({ samples: s.samples, sampleRate: 16000 })
    stream.acceptWaveform({ samples: pad, sampleRate: 16000 })
    stream.inputFinished()
    const found = []
    while (kws.isReady(stream)) {
      kws.decode(stream)
      const r = kws.getResult(stream)
      if (r.keyword) {
        found.push(r.keyword)
        kws.reset(stream)
      }
    }
    rows.push({ ...s, seconds: s.samples.length / 16000, hit: found.length > 0, detail: found.join(',') || '-' })
  }
  return rows
}

function readdirSafe(d) {
  try {
    return require('node:fs').readdirSync(d)
  } catch {
    return []
  }
}

async function wakeMatcher() {
  const out = join(tmpdir(), `dshvm-wake-match-${process.pid}.mjs`)
  await build({ entryPoints: [fileURLToPath(new URL('../src/wake-asr.ts', import.meta.url))], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

const transcriptCache = new Map()
function loadTranscriptCache(dir) {
  try {
    for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(dir, 'asr-window-transcripts.json'), 'utf8')))) transcriptCache.set(k, v)
  } catch {
    // no cache yet
  }
}

async function runAsrPrefix(samples, phrases, dir) {
  loadTranscriptCache(dir)
  const W = await wakeMatcher()
  const rows = []
  for (const s of samples) {
    const win = s.samples.subarray(0, Math.min(s.samples.length, 2 * 16000)) // the fallback sends at most 2 s
    const fd = new FormData()
    fd.append('file', new Blob([wav16(win)], { type: 'audio/wav' }), 'window.wav')
    fd.append('model', 'maya-transcribe')
    let text = ''
    const cached = transcriptCache.get(s.file)
    if (cached !== undefined) text = cached
    else try {
      const res = await fetch(STT_URL, { method: 'POST', body: fd, signal: AbortSignal.timeout(15000) })
      text = res.ok ? String((await res.json()).text ?? '') : `HTTP ${res.status}`
    } catch (e) {
      text = `error ${e instanceof Error ? e.message : e}`
    }
    transcriptCache.set(s.file, text)
    rows.push({ ...s, seconds: s.samples.length / 16000, hit: W.matchWakePhrase(text, phrases) !== null, detail: text.slice(0, 60) })
    process.stdout.write('.')
  }
  process.stdout.write('\n')
  writeFileSync(join(dir, 'asr-window-transcripts.json'), JSON.stringify(Object.fromEntries(transcriptCache), null, 1))
  return rows
}

const require = createRequire(import.meta.url)

async function main() {
  const gen = arg('--gen')
  if (gen) return generate(gen)
  const dir = arg('--dir')
  if (!dir) {
    console.error('usage: --gen <dir> | --dir <dir> (--kws <model-dir> | --asr) [--json out.json]')
    process.exit(2)
  }
  const samples = load(dir)
  const reports = []
  const kwsDir = arg('--kws')
  if (kwsDir) reports.push(summarize(`kws:${kwsDir.split('/').filter(Boolean).pop()}`, await runKws(samples, kwsDir, arg('--keywords'))))
  if (has('--asr')) reports.push(summarize('asr-prefix', await runAsrPrefix(samples, (arg('--phrases') || DEFAULT_PHRASES.join('|')).split('|'), dir)))
  console.log(JSON.stringify(reports, null, 2))
  const json = arg('--json')
  if (json) writeFileSync(json, JSON.stringify({ generatedAt: new Date().toISOString(), synthetic: true, reports }, null, 2))
}

await main()

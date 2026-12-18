#!/usr/bin/env node
/**
 * Maya patch B1/B2: generate TTS fixtures for the Hinglish ASR evaluation and the acoustic harness.
 *
 *   node scripts/gen-hinglish-fixtures.mjs --tts-url http://<maya-host>:8202/v1 [--manifest test/fixtures/hinglish/manifest.json]
 *        [--model maya] [--only id1,id2] [--force] [--delay-ms 300]
 *
 * For every utterance of the manifest (fields: id, voice, text, optional `tts` = text sent to TTS when it differs from
 * the reference, optional `parts` = [{ text, voice? } | { silenceMs }] to build one clip from several pieces), it POSTs
 * `{ model, voice, input, response_format: 'wav' }` to `{tts-url}/audio/speech`, resamples to 16 kHz mono, trims
 * leading/trailing silence (per part), writes `<id>.wav` (PCM16, encoder shared with src/remote-asr.ts) next to the manifest and
 * records `file`, `durationMs`, `sha256` (and `segmentsMs` = speech/silence spans for multi-part clips) in the manifest. Requests are sequential (shared office service; be gentle).
 * Existing files are kept unless --force. An API key, if needed, is read from $TTS_API_KEY (never printed).
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { encodeWav16k } from '../src/remote-asr.ts'
import { readWav, resample, trimSilence } from './asr-eval-core.mjs'

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def
}
const flag = (name) => args.includes(`--${name}`)

const manifestPath = resolve(opt('manifest', new URL('../test/fixtures/hinglish/manifest.json', import.meta.url).pathname))
const ttsUrl = opt('tts-url', process.env.TTS_BASE_URL ?? '')
const model = opt('model', 'maya')
const only = new Set((opt('only', '') || '').split(',').filter(Boolean))
const delayMs = Number(opt('delay-ms', '300'))
if (!ttsUrl) {
  console.error('usage: gen-hinglish-fixtures.mjs --tts-url http://<maya-host>:8202/v1 [--manifest file] [--force]')
  process.exit(2)
}
const apiKey = process.env.TTS_API_KEY ?? ''
const speechUrl = new URL(ttsUrl.replace(/\/+$/, '') + '/audio/speech')

async function synth(text, voice) {
  const res = await fetch(speechUrl, {
    method: 'POST',
    redirect: 'error',
    headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
    body: JSON.stringify({ model, voice, input: text, response_format: 'wav' }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)
  const { samples, sampleRate } = readWav(Buffer.from(await res.arrayBuffer()))
  return trimSilence(resample(samples, sampleRate, 16000), 16000)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const dir = dirname(manifestPath)
const list = manifest.utterances ?? manifest.clips ?? []
let made = 0
for (const u of list) {
  if (only.size && !only.has(u.id)) continue
  const file = `${u.id}.wav`
  const out = join(dir, file)
  if (existsSync(out) && !flag('force')) {
    continue
  }
  const parts = u.parts ?? [{ text: u.tts ?? u.text }]
  const chunks = []
  const segments = []
  let at = 0
  for (const p of parts) {
    const chunk = p.silenceMs ? new Float32Array(Math.round((16000 * p.silenceMs) / 1000)) : await synth(p.text, p.voice ?? u.voice)
    chunks.push(chunk)
    const len = Math.round((chunk.length / 16000) * 1000)
    segments.push({ kind: p.silenceMs ? 'silence' : 'speech', startMs: at, endMs: at + len, ...(p.text ? { text: p.text } : {}) })
    at += len
    if (!p.silenceMs) await sleep(delayMs)
  }
  if (u.parts) u.segmentsMs = segments
  const wav = encodeWav16k(chunks)
  writeFileSync(out, wav)
  const total = chunks.reduce((a, c) => a + c.length, 0)
  u.file = file
  u.durationMs = Math.round((total / 16000) * 1000)
  u.sha256 = createHash('sha256').update(wav).digest('hex')
  made++
  console.log(`${u.id}  ${u.voice}  ${u.durationMs} ms`)
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(`generated ${made} clip(s); manifest updated: ${manifestPath}`)

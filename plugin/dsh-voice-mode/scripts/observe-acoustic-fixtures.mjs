#!/usr/bin/env node
/**
 * Maya patch B2: record what the remote ASR actually returns for the Hinglish acoustic fixtures, so the text-level
 * harness (test/hinglish-acoustic.test.mjs) checks the backchannel / endpoint rules against real ASR output, not only
 * against the reference text.
 *
 *   node scripts/observe-acoustic-fixtures.mjs --base-url http://<maya-host>:8201/v1 [--model maya-transcribe]
 *        [--manifest test/fixtures/hinglish-acoustic/manifest.json]
 *
 * For each clip it transcribes the whole clip and, for clips with `segmentsMs`, the first speech segment alone (what
 * the ASR would return if the endpoint fired during the pause). Results go to `observed` in the manifest. Sequential,
 * one request at a time, through `remoteTranscribe` (src/remote-asr.ts). Key from $EVAL_ASR_API_KEY, never printed.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { remoteTranscribe } from '../src/remote-asr.ts'
import { readWav } from './asr-eval-core.mjs'

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def
}
const baseUrl = opt('base-url', '')
if (!baseUrl) {
  console.error('usage: observe-acoustic-fixtures.mjs --base-url http://<maya-host>:8201/v1 [--model m]')
  process.exit(2)
}
const manifestPath = resolve(opt('manifest', new URL('../test/fixtures/hinglish-acoustic/manifest.json', import.meta.url).pathname))
const model = opt('model', 'maya-transcribe')
const o = { baseUrl, model, language: '', apiKey: process.env.EVAL_ASR_API_KEY ?? '', hidePartials: false, timeoutMs: 30000, onFailure: 'drop' }

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const dir = dirname(manifestPath)
for (const c of manifest.clips) {
  const { samples } = readWav(readFileSync(join(dir, c.file)))
  const whole = await remoteTranscribe([samples], o)
  await sleep(150)
  const obs = { whole }
  const first = c.segmentsMs?.find((s) => s.kind === 'speech')
  if (first) {
    obs.firstSegment = await remoteTranscribe([samples.subarray(Math.round(first.startMs * 16), Math.round(first.endMs * 16))], o)
    await sleep(150)
  }
  c.observed = obs
  console.log(`${c.id}  ${JSON.stringify(obs)}`)
}
manifest.observedWith = { model, endpoint: 'http://<maya-host>:8201/v1', date: new Date().toISOString().slice(0, 10) }
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')

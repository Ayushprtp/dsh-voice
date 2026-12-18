#!/usr/bin/env node
/**
 * Maya patch B1: word error rate of the configured remote ASR on the Hinglish/Hindi/English fixture set.
 *
 * Real service (manual; sequential, one request at a time):
 *   node scripts/eval-asr.mjs --base-url http://<maya-host>:8201/v1 --model maya-transcribe \
 *        --presets team-zappian --out-json /tmp/asr.json --out-md /tmp/asr.md [--baseline test/fixtures/hinglish/baseline.json]
 * Offline / CI (local stub server that echoes the reference, or a known corruption of it):
 *   node scripts/eval-asr.mjs --stub identity|corrupt [--baseline file]
 *
 * Every clip is decoded and sent through `remoteTranscribe` from src/remote-asr.ts, so the request shape (16 kHz PCM16
 * WAV, multipart `file`/`model`/`language`/`response_format=json`, no redirects, optional bearer key) is exactly the
 * plugin's. The key, if any, comes from $EVAL_ASR_API_KEY and is never printed or written.
 *
 * Scores (normalisation rules: scripts/asr-eval-core.mjs header and docs/maya-integration.md):
 *   wer         strict word error rate after normalisation (corpus level: sum of edits / reference words)
 *   werTranslit transliteration-insensitive WER (Devanagari vs romanised spellings of the same word count as equal)
 *   cer         character error rate on normalised text without spaces (most useful for Devanagari)
 * Variant `raw` scores the ASR text as returned; variant `replaced` (only with --presets / --replacements) scores it
 * after the plugin's asrReplacements + presets (src/asr-presets.ts), i.e. what the user would see.
 *
 * --rescore <result.json> re-scores the hypotheses stored in an earlier result (current normalisation, references and
 * replacements; no network): use it to measure a preset change without calling the ASR again.
 *
 * Gate: --baseline <json> compares every (variant, scope, metric) present in both runs; if any WER/CER rises by more
 * than --tolerance (absolute, default 0.02) the script exits 1. Exit 3 when requests failed (unless --allow-failures).
 */
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { encodeWav16k, remoteTranscribe } from '../src/remote-asr.ts'
import { mergeAsrReplacementPresets } from '../src/asr-presets.ts'
import { createAsrReplacer } from '../src/asr-replacements.ts'
import { charEdits, corruptReference, normalizeTokens, rate, readWav, resample, wordEdits } from './asr-eval-core.mjs'

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && i + 1 < args.length && !args[i + 1].startsWith('--') ? args[i + 1] : def
}
const flag = (name) => args.includes(`--${name}`)

const manifestPath = resolve(opt('manifest', new URL('../test/fixtures/hinglish/manifest.json', import.meta.url).pathname))
const stubMode = flag('stub') ? opt('stub', 'identity') : ''
let baseUrl = opt('base-url', process.env.EVAL_ASR_BASE_URL ?? '')
const model = opt('model', process.env.EVAL_ASR_MODEL ?? '')
const language = opt('language', '')
const timeoutMs = Number(opt('timeout-ms', '30000'))
const delayMs = Number(opt('delay-ms', stubMode ? '0' : '150'))
const tolerance = Number(opt('tolerance', '0.02'))
const limit = Number(opt('limit', '0'))
const presets = (opt('presets', '') || '').split(',').map((s) => s.trim()).filter(Boolean)
const replacementsFile = opt('replacements', '')
const rescorePath = opt('rescore', '')
const rescored = rescorePath ? JSON.parse(readFileSync(resolve(rescorePath), 'utf8')) : null
const label = opt('label', stubMode ? `stub-${stubMode}` : rescored ? `${rescored.label}+rescore` : 'manual')

if (stubMode && !['identity', 'corrupt'].includes(stubMode)) {
  console.error('--stub must be identity or corrupt')
  process.exit(2)
}
if (!stubMode && !baseUrl && !rescored) {
  console.error('usage: eval-asr.mjs --base-url http://<maya-host>:8201/v1 [--model m] | --stub identity|corrupt | --rescore result.json')
  process.exit(2)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const dir = dirname(manifestPath)
let utterances = (manifest.utterances ?? []).filter((u) => u.file)
if (limit > 0) utterances = utterances.slice(0, limit)
if (utterances.length === 0) {
  console.error(`no utterances with audio in ${manifestPath}`)
  process.exit(2)
}

// Decode every clip once: the WAV that goes on the wire is encodeWav16k(chunks), same as the plugin.
const clips = rescored ? [] : utterances.map((u) => {
  const { samples, sampleRate } = readWav(readFileSync(join(dir, u.file)))
  const pcm = sampleRate === 16000 ? samples : resample(samples, sampleRate, 16000)
  const chunks = [pcm]
  const wireHash = createHash('sha256').update(encodeWav16k(chunks)).digest('hex')
  return { u, chunks, wireHash }
})

// ----- optional stub server -----------------------------------------------------------------------------------
let server = null
if (stubMode) {
  const byHash = new Map(clips.map((c) => [c.wireHash, c.u.text]))
  server = createServer(async (req, res) => {
    try {
      const body = Buffer.concat(await Array.fromAsync(req))
      const form = await new Request('http://stub/', { method: 'POST', headers: { 'content-type': req.headers['content-type'] ?? '' }, body }).formData()
      const file = form.get('file')
      const hash = createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex')
      const ref = byHash.get(hash)
      if (req.url !== '/v1/audio/transcriptions' || ref === undefined || form.get('response_format') !== 'json') {
        res.writeHead(400).end('{"error":"unknown clip"}')
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ text: stubMode === 'identity' ? ref : corruptReference(ref) }))
    } catch {
      res.writeHead(500).end()
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  baseUrl = `http://127.0.0.1:${server.address().port}/v1`
}

// ----- replacements (what the plugin applies after the ASR) ----------------------------------------------------
let replacer = null
if (presets.length || replacementsFile) {
  const user = replacementsFile ? JSON.parse(readFileSync(resolve(replacementsFile), 'utf8')) : []
  const merged = mergeAsrReplacementPresets(user, presets)
  if (merged.unknown.length) {
    console.error(`unknown preset(s): ${merged.unknown.join(', ')}`)
    process.exit(2)
  }
  replacer = createAsrReplacer(merged.rules)
}

// ----- run ------------------------------------------------------------------------------------------------------
const opts = { baseUrl, model, language, apiKey: process.env.EVAL_ASR_API_KEY ?? '', hidePartials: false, timeoutMs, onFailure: 'drop' }
const rows = []
let failures = 0
if (rescored) {
  // --rescore: score the hypotheses of an earlier run again (current normalisation / replacements), no network.
  const refs = new Map(utterances.map((u) => [u.id, u]))
  for (const r of rescored.utterances) {
    const u = refs.get(r.id)
    if (!u) continue
    if (r.error) failures++
    rows.push({ id: r.id, language: u.language, voice: u.voice, ref: u.text, hyp: r.hyp, ...(replacer ? { hypReplaced: replacer(r.hyp, false) } : {}), ms: r.ms, ...(r.error ? { error: r.error } : {}) })
  }
}
for (const [k, c] of clips.entries()) {
  const t0 = performance.now()
  let hyp = ''
  let error
  try {
    hyp = await remoteTranscribe(c.chunks, opts)
  } catch (e) {
    failures++
    error = String(e?.message ?? e).slice(0, 120)
  }
  const ms = Math.round(performance.now() - t0)
  const hypReplaced = replacer ? replacer(hyp, false) : undefined
  rows.push({ id: c.u.id, language: c.u.language, voice: c.u.voice, ref: c.u.text, hyp, ...(replacer ? { hypReplaced } : {}), ms, ...(error ? { error } : {}) })
  if (!stubMode) process.stderr.write(`\r${k + 1}/${clips.length}`)
  if (delayMs && k + 1 < clips.length) await sleep(delayMs)
}
if (!stubMode && clips.length) process.stderr.write('\n')
server?.close()

// ----- score ----------------------------------------------------------------------------------------------------
function score(rowsIn, field) {
  const scopes = { overall: rowsIn }
  for (const r of rowsIn) (scopes[r.language] ??= []).push(r)
  const out = {}
  for (const [scope, rs] of Object.entries(scopes)) {
    const strict = rs.map((r) => wordEdits(r.ref, r[field], 'strict'))
    const translit = rs.map((r) => wordEdits(r.ref, r[field], 'translit'))
    const chars = rs.map((r) => charEdits(r.ref, r[field]))
    const sum = (k) => strict.reduce((a, c) => a + c[k], 0)
    out[scope] = {
      utterances: rs.length,
      refWords: sum('n'),
      substitutions: sum('s'),
      deletions: sum('d'),
      insertions: sum('i'),
      wer: round(rate(strict)),
      werTranslit: round(rate(translit)),
      cer: round(rate(chars)),
      exact: rs.filter((r, i) => strict[i].s + strict[i].d + strict[i].i === 0).length,
    }
  }
  return out
}
const round = (x) => Math.round(x * 10000) / 10000
for (const r of rows) {
  const e = wordEdits(r.ref, r.hyp, 'strict')
  r.wer = round(e.n ? (e.s + e.d + e.i) / e.n : 0)
  if (replacer) {
    const e2 = wordEdits(r.ref, r.hypReplaced, 'strict')
    r.werReplaced = round(e2.n ? (e2.s + e2.d + e2.i) / e2.n : 0)
  }
}
const variants = { raw: score(rows, 'hyp') }
if (replacer) variants.replaced = score(rows, 'hypReplaced')

/** Vocabulary terms: how often the term (normalised) is in the reference AND in the hypothesis. */
const VOCAB = ['clickgo', 'zp2trk', 'postback', 'postbacks', 'payout', 'pending', 'payable', 'revoked', 'ebc', 'lakh', 'crore',
  's1', 's2', 's3', 's4', 's5', 's7', 'campaign', 'publisher', 'leads']
function vocab(field) {
  const out = {}
  for (const term of VOCAB) {
    let inRef = 0
    let heard = 0
    for (const r of rows) {
      if (!normalizeTokens(r.ref).includes(term)) continue
      inRef++
      if (normalizeTokens(r[field] ?? '').includes(term)) heard++
    }
    if (inRef) out[term] = { inRef, heard }
  }
  return out
}

const ms = rows.map((r) => r.ms ?? 0).sort((a, b) => a - b)
const pct = (p) => ms[Math.min(ms.length - 1, Math.floor((p / 100) * ms.length))]
const result = {
  schema: 'dsh-voice-mode/asr-eval-result@1',
  label,
  generatedAt: new Date().toISOString(),
  source: manifest.source ?? 'unknown',
  note: manifest.source === 'tts-generated' ? 'TTS-generated audio; real-voice WER still required.' : (manifest.note ?? ''),
  endpoint: stubMode ? 'stub' : rescored ? rescored.endpoint : redactHost(baseUrl),
  model: rescored ? rescored.model : model,
  language: rescored ? rescored.language : language,
  ...(rescored ? { rescoredFrom: { label: rescored.label, generatedAt: rescored.generatedAt } } : {}),
  presets,
  replacementsFile: replacementsFile ? 'custom' : '',
  tolerance,
  failures,
  latencyMs: { p50: pct(50), p95: pct(95) },
  variants,
  vocabulary: { raw: vocab('hyp'), ...(replacer ? { replaced: vocab('hypReplaced') } : {}) },
  utterances: rows,
}

function redactHost(u) {
  try {
    const url = new URL(u)
    url.hostname = 'maya-host'
    url.username = ''
    url.password = ''
    return url.toString().replace('maya-host', '<maya-host>')
  } catch {
    return '<invalid>'
  }
}

// ----- report ---------------------------------------------------------------------------------------------------
const pc = (x) => `${(x * 100).toFixed(1)}%`
function markdown(r) {
  const lines = []
  lines.push(`ASR evaluation \`${r.label}\` — ${r.source === 'tts-generated' ? '**TTS-generated audio; real-voice WER still required**' : r.source}`)
  lines.push('')
  lines.push(`Endpoint ${r.endpoint}, model \`${r.model || '(none)'}\`, language \`${r.language || '(auto)'}\`, ${r.utterances.length} clips, failures ${r.failures}, latency p50/p95 ${r.latencyMs.p50}/${r.latencyMs.p95} ms.`)
  lines.push('')
  lines.push('| Variant | Scope | Clips | Ref words | WER | WER (translit) | CER | S/D/I | Exact |')
  lines.push('|---|---|---:|---:|---:|---:|---:|---|---:|')
  for (const [v, scopes] of Object.entries(r.variants)) {
    for (const [s, m] of Object.entries(scopes)) {
      lines.push(`| ${v} | ${s} | ${m.utterances} | ${m.refWords} | ${pc(m.wer)} | ${pc(m.werTranslit)} | ${pc(m.cer)} | ${m.substitutions}/${m.deletions}/${m.insertions} | ${m.exact} |`)
    }
  }
  lines.push('')
  lines.push('| Term | In reference | Heard (raw) |' + (r.vocabulary.replaced ? ' Heard (with replacements) |' : ''))
  lines.push('|---|---:|---:|' + (r.vocabulary.replaced ? '---:|' : ''))
  for (const [term, v] of Object.entries(r.vocabulary.raw)) {
    lines.push(`| ${term} | ${v.inRef} | ${v.heard} |` + (r.vocabulary.replaced ? ` ${r.vocabulary.replaced[term].heard} |` : ''))
  }
  return lines.join('\n') + '\n'
}

// ----- gate -----------------------------------------------------------------------------------------------------
function gate(current, baseline, tol) {
  const regressions = []
  for (const [v, scopes] of Object.entries(current.variants)) {
    const bScopes = baseline.variants?.[v]
    if (!bScopes) continue
    for (const [s, m] of Object.entries(scopes)) {
      const b = bScopes[s]
      if (!b) continue
      for (const metric of ['wer', 'werTranslit', 'cer']) {
        if (typeof b[metric] === 'number' && m[metric] > b[metric] + tol + 1e-9) regressions.push({ variant: v, scope: s, metric, baseline: b[metric], current: m[metric] })
      }
    }
  }
  return regressions
}

const md = markdown(result)
const outJson = opt('out-json', '')
const outMd = opt('out-md', '')
if (outJson) writeFileSync(resolve(outJson), JSON.stringify(result, null, 2) + '\n')
if (outMd) writeFileSync(resolve(outMd), md)
if (flag('json')) console.log(JSON.stringify(result))
else console.log(md)

let code = 0
const baselinePath = opt('baseline', '')
if (baselinePath) {
  const baseline = JSON.parse(readFileSync(resolve(baselinePath), 'utf8'))
  const regs = gate(result, baseline, tolerance)
  if (regs.length) {
    console.error(`WER gate FAILED (tolerance ${tolerance}):`)
    for (const g of regs) console.error(`  ${g.variant}/${g.scope}/${g.metric}: ${pc(g.baseline)} -> ${pc(g.current)}`)
    code = 1
  } else console.error(`WER gate passed against ${baselinePath} (tolerance ${tolerance})`)
}
if (failures && !flag('allow-failures')) {
  console.error(`${failures} request(s) failed`)
  code = code || 3
}
process.exitCode = code

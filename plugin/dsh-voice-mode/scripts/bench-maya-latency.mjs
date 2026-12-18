#!/usr/bin/env node
/**
 * Maya patch P1-5: synthetic latency baseline against the real Maya services.
 *
 * For each prompt (20 Hindi/Hinglish + 20 English), sequentially (light load, no parallel requests):
 *   1. Maya TTS generates the spoken question (WAV). Its time-to-first-byte is measured ("ttsFirstByte").
 *   2. Maya STT transcribes that WAV ("stt" = full request duration; this is the remote-ASR stage).
 *   3. The LLM streams an answer to the transcript; time to first content token is measured ("llmFirstToken").
 *   4. Maya TTS synthesizes the first answer sentence; time to first byte is measured ("answerTtsFirstByte").
 * Derived: "firstAudioEstimate" = stt + llmFirstToken + answerTtsFirstByte (end of speech -> first audio,
 * without VAD hangover, endpoint confirm or browser playback start).
 *
 * The audio is TTS-generated, not a real voice: this is a SYNTHETIC baseline. Real-voice sessions are still
 * required (enable localStorage 'dsh-voice-mode.telemetry' = '1' and read GET /voice-mode/latency).
 *
 * Usage:
 *   node scripts/bench-maya-latency.mjs [--out report.md] [--json out.json] [--limit N] [--pause-ms 300]
 * Endpoints (override with env): MAYA_TTS_URL, MAYA_STT_URL, MAYA_LLM_URL, MAYA_LLM_MODEL, MAYA_API_KEY (optional bearer).
 */
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const TTS_URL = process.env.MAYA_TTS_URL || 'http://192.168.1.239:8202/v1/audio/speech'
const STT_URL = process.env.MAYA_STT_URL || 'http://192.168.1.239:8201/v1/audio/transcriptions'
const LLM_URL = process.env.MAYA_LLM_URL || 'http://192.168.1.239:8091/v1/chat/completions'
const LLM_MODEL = process.env.MAYA_LLM_MODEL || 'qwen4-35b-a3b'
const API_KEY = process.env.MAYA_API_KEY || ''

const args = process.argv.slice(2)
const arg = (name, def) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : def
}
const OUT = arg('--out', '')
const JSON_OUT = arg('--json', '')
const LIMIT = Number(arg('--limit', '20'))
const PAUSE_MS = Number(arg('--pause-ms', '300'))

// Same percentile maths and language tag as the plugin (src/latency-stats.ts).
const tmp = mkdtempSync(join(tmpdir(), 'dshvm-bench-lat-'))
const outFile = join(tmp, 'latency-stats.mjs')
await build({ entryPoints: [new URL('../src/latency-stats.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'error' })
const { percentile, detectLatencyLang } = await import(pathToFileURL(outFile).href)
rmSync(tmp, { recursive: true, force: true })

const HI_PROMPTS = [
  'आज मौसम कैसा रहेगा?',
  'मुझे एक छोटी सी कहानी सुनाओ।',
  'भारत की राजधानी क्या है?',
  'दो और दो कितने होते हैं?',
  'मेरे लिए कल की मीटिंग का reminder लगा दो।',
  'Splitwise में मेरा balance check करो।',
  'अगले हफ्ते की छुट्टियों के बारे में बताओ।',
  'एक अच्छी चाय कैसे बनाते हैं?',
  'मुझे पाँच फलों के नाम बताओ।',
  'कल सुबह सात बजे का alarm लगा दो।',
  'yeh file kahan save hui hai?',
  'mujhe aaj ka schedule batao',
  'kya tum mera email check kar sakti ho?',
  'is code mein kya galti hai?',
  'thoda jaldi jawab do please',
  'आज की ताज़ा खबरें क्या हैं?',
  'गुरुत्वाकर्षण को आसान शब्दों में समझाओ।',
  'मेरे फ़ोन की बैटरी कैसे बचाऊँ?',
  'दिल्ली से मुंबई कितनी दूर है?',
  'एक अच्छी किताब का नाम बताओ।',
]

const EN_PROMPTS = [
  'What is the weather like today?',
  'Tell me a short story.',
  'What is the capital of France?',
  'How much is two plus two?',
  'Set a reminder for my meeting tomorrow.',
  'Check my balance on Splitwise.',
  'What should I pack for a weekend trip?',
  'How do I make a good cup of tea?',
  'Name five fruits.',
  'Set an alarm for seven in the morning.',
  'Where was this file saved?',
  'Read me my schedule for today.',
  'Can you check my email?',
  'What is wrong with this code?',
  'Please answer a little faster.',
  'What are the top news stories today?',
  'Explain gravity in simple words.',
  'How can I save battery on my phone?',
  'How far is Delhi from Mumbai?',
  'Recommend a good book.',
]

const auth = API_KEY ? { authorization: `Bearer ${API_KEY}` } : {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** POST JSON, read the whole body; returns { ttfbMs, totalMs, bytes, status }. */
// language is always "hi" (the Maya spec request shape; Nivedita speaks Hindi, Hinglish and Indian English).
async function tts(input, language) {
  const t0 = performance.now()
  const res = await fetch(TTS_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth },
    body: JSON.stringify({ input, voice: 'Nivedita', response_format: 'wav', language }),
    signal: AbortSignal.timeout(60000),
  })
  if (!res.ok || !res.body) throw new Error(`TTS HTTP ${res.status}`)
  const reader = res.body.getReader()
  const parts = []
  let ttfb = null
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (ttfb === null && value && value.length > 0) ttfb = performance.now() - t0
    parts.push(value)
  }
  return { ttfbMs: ttfb ?? performance.now() - t0, totalMs: performance.now() - t0, bytes: Buffer.concat(parts) }
}

async function stt(wav) {
  const form = new FormData()
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'q.wav')
  form.append('model', 'maya-transcribe')
  form.append('response_format', 'json')
  const t0 = performance.now()
  const res = await fetch(STT_URL, { method: 'POST', body: form, headers: auth, signal: AbortSignal.timeout(60000) })
  if (!res.ok) throw new Error(`STT HTTP ${res.status}`)
  const j = await res.json()
  return { ms: performance.now() - t0, text: typeof j.text === 'string' ? j.text.trim() : '' }
}

/** Streams a chat completion; returns time to first content token and the first sentence of the answer. */
async function llm(question) {
  const t0 = performance.now()
  const res = await fetch(LLM_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...auth },
    body: JSON.stringify({
      model: LLM_MODEL,
      stream: true,
      reasoning_effort: 'off',
      max_tokens: 80,
      messages: [
        { role: 'system', content: 'You are a voice assistant. Answer in one or two short sentences, in the language of the question.' },
        { role: 'user', content: question },
      ],
    }),
    signal: AbortSignal.timeout(120000),
  })
  if (!res.ok || !res.body) throw new Error(`LLM HTTP ${res.status}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let first = null
  let text = ''
  outer: for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') break outer
      try {
        const delta = JSON.parse(data).choices?.[0]?.delta?.content
        if (typeof delta === 'string' && delta.length > 0) {
          if (first === null) first = performance.now() - t0
          text += delta
          if (/[.!?।]\s*$/.test(text) && text.length > 8) break outer // first sentence is enough
        }
      } catch {
        // ignore keep-alive / malformed lines
      }
    }
  }
  try { await reader.cancel() } catch {}
  return { firstTokenMs: first, firstSentence: text.trim() }
}

const rows = []
async function runSet(lang, prompts) {
  for (const prompt of prompts.slice(0, LIMIT)) {
    const row = { lang, prompt }
    try {
      const q = await tts(prompt, 'hi')
      row.questionTtsFirstByte = q.ttfbMs
      const s = await stt(q.bytes)
      row.stt = s.ms
      row.transcript = s.text
      row.detectedLang = detectLatencyLang(s.text)
      const l = await llm(s.text || prompt)
      row.llmFirstToken = l.firstTokenMs
      if (l.firstSentence) {
        const a = await tts(l.firstSentence.slice(0, 200), 'hi')
        row.answerTtsFirstByte = a.ttfbMs
      }
      if (row.stt != null && row.llmFirstToken != null && row.answerTtsFirstByte != null) {
        row.firstAudioEstimate = row.stt + row.llmFirstToken + row.answerTtsFirstByte
      }
    } catch (e) {
      row.error = String(e?.message ?? e)
    }
    rows.push(row)
    console.error(`[${lang}] ${JSON.stringify({ stt: r0(row.stt), llm: r0(row.llmFirstToken), tts: r0(row.answerTtsFirstByte), tag: row.detectedLang, err: row.error })}`)
    await sleep(PAUSE_MS)
  }
}
const r0 = (v) => (typeof v === 'number' ? Math.round(v) : v)

const STAGES = [
  ['stt', 'Remote STT (end of speech -> final transcript, request only)', 600],
  ['llmFirstToken', 'Final transcript -> first LLM token', null],
  ['answerTtsFirstByte', 'First sentence -> first TTS byte', null],
  ['firstAudioEstimate', 'End of speech -> first audio (sum, estimate)', 1500],
  ['questionTtsFirstByte', 'Question TTS first byte (generator, not in the turn)', null],
]

function table(groupRows) {
  const lines = ['| Stage | n | p50 (ms) | p95 (ms) | Target |', '|---|---|---|---|---|']
  for (const [key, label, target] of STAGES) {
    const vs = groupRows.map((r) => r[key]).filter((v) => typeof v === 'number')
    const p50 = percentile(vs, 50)
    const p95 = percentile(vs, 95)
    const tgt = target === null ? '-' : `< ${target} ms (${p95 !== null && p95 <= target ? 'p95 met' : 'p95 not met'})`
    lines.push(`| ${label} | ${vs.length} | ${p50 === null ? '-' : Math.round(p50)} | ${p95 === null ? '-' : Math.round(p95)} | ${tgt} |`)
  }
  return lines.join('\n')
}

const started = new Date().toISOString()
await runSet('hi', HI_PROMPTS)
await runSet('en', EN_PROMPTS)

const errors = rows.filter((r) => r.error)
const tagOk = rows.filter((r) => !r.error && r.detectedLang === r.lang).length
const report = [
  `Run: ${started} · sequential, ${PAUSE_MS} ms pause · TTS ${TTS_URL} · STT ${STT_URL} · LLM ${LLM_URL} (${LLM_MODEL})`,
  `Turns: ${rows.length} (${errors.length} errors) · language tag matched the prompt set on ${tagOk}/${rows.length - errors.length} transcripts`,
  '',
  '### Hindi / Hinglish',
  '',
  table(rows.filter((r) => r.lang === 'hi' && !r.error)),
  '',
  '### English',
  '',
  table(rows.filter((r) => r.lang === 'en' && !r.error)),
  '',
  '### All',
  '',
  table(rows.filter((r) => !r.error)),
  '',
].join('\n')

console.log(report)
if (OUT) writeFileSync(OUT, report)
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ started, rows }, null, 2))

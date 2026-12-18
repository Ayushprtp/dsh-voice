# Maya integration (dsh-voice-mode Maya patch)

This page describes how the Maya patch connects dsh-voice-mode to self-hosted Maya speech services
(Maya Transcribe for speech-to-text, Maya 2 TTS for text-to-speech) and to an optional LAN LLM.
The plugin README (`plugin/dsh-voice-mode/README.en.md`, Chinese: `README.md`) has the full key tables;
this page is the operator view: setup, endpoints, failure modes, privacy and measured latency.

## 1. The one rule

With `remoteAsr.baseUrl` empty (in the profile **and** in the Settings panel) and `mayaTts.stream` false,
the plugin behaves byte-for-byte like upstream: no new network calls, no new defaults. Every Maya feature
with `enabled: 'auto'` is on **only** when remote ASR is configured.

## 2. Setup

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    senseVoice: false                         # remote ASR does the final transcript
    remoteAsr:
      baseUrl: http://<maya-host>:8201/v1     # Maya Transcribe (OpenAI-compatible /audio/transcriptions)
      model: maya-transcribe
      language: ''                            # empty = server detects (Hindi, English, Hinglish)
      timeoutMs: 15000
      onFailure: drop                         # drop (default) | local (SenseVoice fallback)
      hidePartials: true                      # do not show zipformer (Chinese/English) partials
      partialIntervalMs: 0                    # P1-7 live captions; 1000+ recommended on a shared server
    ttsEngine: openai
    openaiTts:
      baseUrl: http://<maya-host>:8202/v1     # Maya 2 TTS (OpenAI-compatible /audio/speech)
      model: maya
      voice: Nivedita
      responseFormat: wav
    mayaTts:
      stream: true                            # P1-6: WebSocket /v1/tts/stream, HTTP fallback
    progressSpeech:   { enabled: auto, language: auto }
    attentionSpeech:  { enabled: auto }
    spokenStyle:      { enabled: auto, hindiScript: roman }
    asrReplacementPresets: [team-zappian]
    statusSpeech:     { enabled: auto }
    turnSummary:      { enabled: auto }
    talker:           { baseUrl: '', model: '' }   # empty = dsh's own llm service
```

The remote ASR fields can also be set in **Settings → Voice Mode → Advanced → Remote speech recognition
(Maya)**. A panel value wins over the profile and applies live. Clearing the URL in the panel turns remote
ASR **off**, even if the profile sets one, so the panel always shows what is in effect.
**Test connection** sends 0.5 s of silence to the saved endpoint and reports `ok`, time and status.

## 3. Endpoints used

| Feature | Called by | Endpoint | When |
|---|---|---|---|
| Final transcript (P0-1) | host | `POST {remoteAsr.baseUrl}/audio/transcriptions` | each finished utterance |
| Live caption (P1-7) | host | same | every `partialIntervalMs` while speaking, at most 1 in flight |
| Test connection (P0-3) | host | same | button press (10/min limit) |
| Sentence audio | host | `POST {openaiTts.baseUrl}/audio/speech` | each sentence (or stream fallback) |
| Streaming audio (P1-6) | host | `WS {openaiTts.baseUrl → ws}/tts/stream` | each sentence, one shared socket |
| Talker (P2-9/10, optional) | host | dsh llm service, or `POST {talker.baseUrl}/chat/completions` | only with `useTalker: true` |
| Latency report (P1-5) | browser → own host | `POST/GET /voice-mode/latency` | only with the telemetry flag |
| Status question (P2-9) | browser → own host | `POST /voice-mode/status-query` | only when the feature is on and a turn runs |

All outbound requests are made by the **host** process with `redirect: 'error'`, so the browser never talks
to Maya directly and keys never reach the browser.

## 4. Failure modes

| Failure | What the user sees and hears | What is sent to the agent |
|---|---|---|
| Maya STT down, timeout or HTTP error | notice "Maya ASR unavailable"; spoken notice once per failure streak | **nothing** (`onFailure: drop`) or the local SenseVoice text (`local`) |
| Maya STT returns empty text | nothing | nothing (treated as no speech) |
| Live caption request fails | caption stops updating | nothing (captions are never sent) |
| Stream socket fails / no audio in 3 s | sentence plays via HTTP; streaming rests 30 s | n/a |
| Stream breaks mid-sentence | sentence ends early (no repeat) | n/a |
| Maya rejects `speed` (default rate 1.1) | engine retries without `speed` once, then never sends it | n/a |
| Talker slow or down | template line is spoken instead | n/a |
| Any Maya service fails 3× in a row (B4) | one spoken outage notice; then no per-request timeouts: ASR drops (or local), TTS local fallback / HTTP; "Maya wapas aa gaya" on recovery | nothing while STT is down (`drop`) |
| Approval or question on screen | spoken announcement | **voice never approves or denies** |

### 4.1 Circuit breaker (B4, `serviceHealth`)

`ServiceHealth` (`src/service-health.ts`) tracks `maya-stt`, `maya-tts-http`, `maya-tts-ws` and `talker`.
Each real request is reported (aborts and barge-ins are not failures). `failuresToTrip` consecutive
failures (default 3) mark the service down for `downForMs` (default 30 s):

- **STT down**: `asr-host` skips the request (`remoteAsrDown` hook) and applies `remoteAsr.onFailure` at
  once (drop, or local text). No timeout per utterance.
- **TTS HTTP down**: `OpenAiTtsEngine` goes straight to its local `fallback` (Kokoro/VITS).
  With `fallback: none` the sentence fails at once and is skipped, as before.
- **TTS WebSocket down**: `MayaStreamTtsEngine` uses `/audio/speech` at once.
- **Talker down**: the template is spoken (no LLM call).

Notices: one spoken line per outage for the whole Maya group (STT + TTS). The P0-1 remote ASR failure
notice claims the same slot (`claimNotice`), so the user hears one line, not one per path. Recovery line
("Maya wapas aa gaya." / "Maya is back." / Chinese) only after an announced outage, and only with
`recoveryNotice: true`. Lines go through the TTS queue to the active voice session only.

Probes: only while a voice session is active and the breaker is active; first probe at 50–90 % of
`downForMs` (jitter), then again after each failed probe. STT = the P0-3 0.5 s silence probe;
TTS = `GET {base}/voices` (the stream URL is mapped back to http(s)); talker = `GET {talker.baseUrl}/models`
(no probe when the talker is dsh's own llm service). A probe is "up" on any HTTP status below 500.
Without a probe the service is half-open after `downForMs`: the next real request is a trial.

Rule 2: `enabled: 'auto'` (default) = on only when remote ASR is configured. With every remote field
empty, `ServiceHealth` is a no-op: no probes, no timers, no new spoken lines.

### 4.2 Diagnostics (B3)

Settings → Voice Mode → Advanced → **Diagnostics** appears only when remote ASR is configured. It reads
`GET /voice-mode/diagnostics` (loopback unless `allowLan`, same origin, 30/min; `{ active: false }` when no
remote service is configured) and shows: `ServiceHealth.snapshot()` per service (state, failures in a row,
trips, last error), latency p50/p95 per stage (P1-5 summary, durations only), local model cache
(zipformer2, VAD, SenseVoice, VITS, Kokoro int8/fp32 downloaded or not), optional providers' snapshots and
plugin/Node/dsh versions. Other features add stats by pushing `{ name, snapshot() }` into
`diagnosticsProviders` in `index.ts` (integration point for policy / audit / router counts).

"Copy diagnostics" = markdown summary + JSON. Redaction runs on the host and again in the browser:
`redactSecrets`, URL credentials / query strings / fragments stripped, secret-like keys and transcript-like
keys (`…text`, `…heard`, `…sent`, `…transcript`, `…prompt`, …) replaced by `[redacted]`, home dir → `~`.

### 4.3 Soak test (B5)

`node --expose-gc plugin/dsh-voice-mode/scripts/soak.mjs --minutes 120` (CI: `test/soak-short.test.mjs`,
45 s). In-process, local stubs only (never the shared Maya services). Real pieces: `apply()`, `TtsQueue`,
`OpenAiTtsEngine` wrapped in `MayaStreamTtsEngine`, the local fallback chain, progress / attention / status /
turn-summary speech, the talker, `ServiceHealth` with probes, `/toggle`, `/cancel`, `/status-query`,
`/diagnostics`. Remote ASR uses the real `RemoteAsrGate` + `timedRemoteRun` with the asr-host option hooks;
zipformer/VAD is not run (native models). Outages: STT 6 of every 25 turns; the whole TTS server for 100 s per
cycle (runs ≥ 3 min; the engines rest 30 s after a failure, so 3 real failures take about a minute);
WebSocket-only errors and talker errors now and then; 4 % of streamed sentences lose the socket mid-sentence.
Pass: no crash or unhandled rejection, heap growth (forced GC) < 50 MB, no stuck turn (`tts-idle` after every
turn end), no plugin timer and no socket left after dispose. Result of the full run: Full 2-hour run (Node 24): see docs/maya-progress/b345-health.md.

## 5. Privacy and trust boundary

- Audio and transcripts go only to the URLs you configure. Nothing is sent off-machine by default.
- Keys (`remoteAsrApiKey`, `openaiTts.apiKey`, `talker.apiKey`) live in the host's 0600 settings file or
  the profile. GET responses blank them; logs pass through `redactSecrets`.
- The talker receives redacted text (`redactSecrets`) and only when a feature sets `useTalker: true`.
- Latency telemetry stores durations and a language tag only, never transcript text.
- Any default that would send data off-machine is a human decision (see ADR-0013 addendum).

## 6. Measured latency

Synthetic baseline, 2026-12-18 (TTS-generated questions, not real voice; see `maya-latency-baseline.md`):

| Stage (p50 / p95, ms) | Hindi / Hinglish | English | Target |
|---|---|---|---|
| Remote STT | 344 / 503 | 153 / 373 | final < 600 |
| Transcript → first LLM token | 174 / 233 | 167 / 221 | |
| First sentence → first TTS byte (HTTP) | 91 / 96 | 84 / 100 | |
| End of speech → first audio (sum) | 607 / 789 | 420 / 617 | < 1500 |

Streaming TTS (P1-6), 5 Hinglish sentences, voice Nivedita, two runs: first audio 47–51 ms average over
the WebSocket, against 1850–1858 ms for the whole sentence over HTTP.

**Not yet measured:** real-voice sessions (20 Hindi + 20 English turns) through the browser and dsh.
Real turns include VAD silence, the endpoint wait and the auto-send wait, so they will be slower than the
baseline. Turn on the telemetry flag (`localStorage.setItem('dsh-voice-mode.telemetry','1')`) and read
`GET /voice-mode/latency` after the session.

## 7. Human checkpoints

| Step | Owner |
|---|---|
| Build, tests, typecheck, measurements | agent |
| Review each feature commit | human |
| 10-minute real voice session (Hindi + English) with telemetry on | human |
| Approve the merge and push | human |
| Any default that sends data off-machine | human |

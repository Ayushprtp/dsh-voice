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
| Approval or question on screen | spoken announcement | **voice never approves or denies** |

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

## 8. Speaker verification (A4)

Off by default. Turn it on with `speakerVerify.enabled: true`, then enrol in **Settings → Voice Mode →
Advanced → Speaker verification** (3 × 5 s, from the computer that runs dsh). `'auto'` never turns it on:
it only shows a suggestion in Settings when `allowLan` is on.

| Item | Value |
|---|---|
| Where it runs | host only, sherpa-onnx-node, CPU, 2 threads; no Maya service involved |
| Model | `csukuangfj/speaker-embedding-models` · `3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx` · revision `7829dca2f727a909e19d85983779c16db91a8f98` · SHA-256 `53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b` (~28 MB, 192-dim) |
| Stored | `voice-mode.speaker.json` next to the settings file, `0600`: model id, averaged embedding, 3 per-sample embeddings, time. **No audio.** |
| When checked | each final segment, **before** remote ASR / SenseVoice, so an unrecognised voice is never sent to Maya |
| Drop rules | similarity < `threshold` (0.66), segment < `minSegmentMs` (700 ms), or model unavailable (fail-closed) |
| User sees | status bar "Voice not recognised"; one spoken line per streak ("Yeh aawaz pehchaani nahi gayi…" / English) |
| Cost | 3 s segment: p50 24 ms, p95 25 ms on this host (ARM CPU); model load ~240 ms incl. SHA check |
| Routes | `GET /voice-mode/speaker/status` (loopback unless `allowLan`), `POST /voice-mode/speaker/enroll` and `/speaker/delete` (always loopback, same origin, 10/min) |
| Audit | optional `audit.record({ action: 'dropped', reason: 'speaker_mismatch' \| 'too_short' \| 'speaker_unavailable' })`, heard text empty |

Because the check costs ~25 ms, it runs **in series before** remote ASR instead of in parallel: this adds
about 25 ms to the final-transcript path and means no audio of another speaker leaves the host.

**Proxy accuracy (TTS voices, not people).** 8 Maya voices (Ahana, Vaidehi, Jahnavi, Charvi, Anirban,
Siddhant, Nakul, Satvik), 3 enrolment + 10 test sentences each (Hindi, Hinglish, English), leave-one-out
(80 owner trials, 560 other-speaker trials):

| Threshold | Owner accept | Other reject |
|---|---|---|
| 0.60 | 100.0 % | 87.3 % |
| 0.65 | 98.8 % | 94.3 % |
| **0.66 (default)** | **98.8 %** | **95.4 %** |
| 0.68 | 96.3 % | 96.6 % |
| 0.70 | 91.3 % | 97.7 % |

The hardest pairs are voices of the same gender and age band from the same TTS model (Charvi → Ahana 0.75).
Real people are usually further apart than voices of one TTS model, but the browser microphone, distance
and room add noise, so **real enrolment results must be measured by a human** (spec target ≥ 95 % owner
accept and ≥ 95 % other-speaker reject, 20+ turns each).

**Human checkpoints for A4:** enrol real owners; run 20+ owner turns and 20+ turns from colleagues; tune
`threshold`; decide whether `remote-phone` / `office` presets turn it on. Enrolment from a phone over a
direct LAN connection is refused by design (loopback only); a phone behind the HTTPS reverse proxy on the
same host counts as loopback, but its microphone differs from the desktop one, so enrol on the device you
will use.


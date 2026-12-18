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
    transport: auto                           # D1: one voice WebSocket per session (auto = with remoteAsr), HTTP+SSE fallback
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
| Voice WebSocket (D1) | browser → own host | `GET /voice-mode/ws` (upgrade) | one socket per voice page when `transport` is effectively on |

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
| Voice WebSocket cannot open in 2 s / drops 3× in 60 s | nothing visible; the page uses HTTP+SSE until reload | unchanged (same routes) |
| Short network drop (≤ 5 s) | nothing: missed events (audio frames) are replayed after the reconnect | unchanged |
| Longer drop | status bar "disconnected", then a fresh stream (like an EventSource reconnect) | unchanged |

## 5. Privacy and trust boundary

- Audio and transcripts go only to the URLs you configure. Nothing is sent off-machine by default.
- Keys (`remoteAsrApiKey`, `openaiTts.apiKey`, `talker.apiKey`) live in the host's 0600 settings file or
  the profile. GET responses blank them; logs pass through `redactSecrets`.
- The talker receives redacted text (`redactSecrets`) and only when a feature sets `useTalker: true`.
- Latency telemetry stores durations and a language tag only, never transcript text.
- Any default that would send data off-machine is a human decision (see ADR-0013 addendum).

## 6. Voice WebSocket transport (D1)

`transport: auto` (default) opens **one WebSocket per voice page** at `/voice-mode/ws` when remote ASR is
configured; `http` keeps upstream HTTP+SSE; `ws` uses the socket also without Maya. The socket is mounted with
dsh's `ctx.webServer.registerUpgrade` (present in every supported dsh line, `0.1.1-rc.2` … `0.3.x`, still
feature-detected at runtime). It **carries** the existing routes, it does not replace them:

- Up: each binary message is one `/asr` request — same query string (`sessionId`, `final`, `offset`, `epoch`,
  `manual`, `vadOnly`, `reset`), 16-bit PCM (half of the 32-bit float bytes), header with request id and epoch.
  The host converts it back to float and calls the real `/asr` route handler, so the rate limit, the
  active-session check and the JSON reply are unchanged.
- Down: the socket is attached to the real `/stream` route through an in-memory response; each SSE event
  becomes one frame with a sequence number. Owner tab, focus, same-tab replacement, the 8-stream cap and the
  slow-consumer guard are the upstream code.
- Heartbeat 3 s, dead after 9 s (both ends). Resume after a drop within 5 s replays missed events from a
  bounded ring (512 events / 4 MiB); if the ring lost some, the page gets a fresh stream.
- Fallback to HTTP+SSE is automatic and sticky for the page (first open > 2 s, or 3 drops in 60 s); while
  the socket reconnects, `/asr` requests use HTTP.
- Same guards as the HTTP routes: same origin, loopback unless `allowLan`, 30 connects/min per client,
  2 MiB per message, dsh authentication as for every voice-mode route.
- Every request/response race guard (`segmentEpoch`, `detectGeneration`, `resetGen`, `turnGen`, TTS `q.epoch`,
  reject lines, byte watermarks) is **kept** on both transports: the socket orders bytes, but async
  completion, cancel and reconnect races remain (ADR-0004, 2026-10-28 correction). 15 existing race test
  files are re-run with the uplink over the socket (`test/ws-race-*.test.mjs`).

Measured in-process (loopback TCP, real routes on dsh-host-webserver 0.1.5-rc.3, Node 22, 200 rounds;
`node scripts/bench-ws-transport.mjs 200 --real-dsh`):

| Path (p50 / p95, ms) | HTTP+SSE | WebSocket |
|---|---|---|
| `/asr` partial, 300 ms chunk → reply | 3.12 / 3.69 | 1.38 / 1.87 |
| `/asr` final (empty body) → reply | 2.53 / 3.00 | 1.20 / 1.49 |
| TTS frame: synthesis done → event in page | 0.32 / 0.42 | 0.24 / 0.33 |

These are 1–2 ms on loopback, small against the 1.5 s first-audio target; the page still uploads every
100 ms. Not measured yet: a phone over Tailscale (real RTT), where one socket instead of a request per chunk
and half the uplink bytes should matter more.

## 7. Measured latency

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

## 8. Human checkpoints

| Step | Owner |
|---|---|
| Build, tests, typecheck, measurements | agent |
| Review each feature commit | human |
| 10-minute real voice session (Hindi + English) with telemetry on | human |
| Approve the merge and push | human |
| Any default that sends data off-machine | human |

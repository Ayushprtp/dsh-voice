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
| Voice router (C1) | browser → own host | `POST /voice-mode/route` | each final transcript, only when `voiceRouter` is on |
| Router / chat talker (C1/C2) | host | `POST {talker.baseUrl}/chat/completions` | only with `voiceRouter.llm` and a set `talker.baseUrl`; one 1-token warm-up per voice-mode start |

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
| Router LLM slow, busy or down | nothing extra | the utterance (routed as `task`, the normal path) |
| Chat talker slow or down | a fixed "sorry" line | nothing (the user can repeat it as a task) |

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

## 8. Voice router and talker (C1–C4, E4)

Every final voice transcript passes the router before it is sent (`src/voice-router.ts`, host route
`POST /voice-mode/route`; the client asks only when `/config` reports `voiceRouter: true`).

| Step | Decides | LLM | Result |
|---|---|---|---|
| 1. Guards | command draft (`/…`), approval or question on screen | no | `task` (normal path; the approval stays on screen) |
| 2. Control words | stop, repeat, slower/faster, louder/quieter, new / switch / tell session (en, hi, Hinglish) | no | handled locally |
| 3. Status | `statusSpeech` matcher while a turn runs | no | spoken status answer |
| 4. Risky guard | delete, deploy, push, send, pay, transfer, rm, drop … + `riskyWords` + optional policy classifier | no | always `task`, never `chat` |
| 5. Talker routing | strict JSON `{route, confidence}`, `routeTimeoutMs` 800 ms | yes (`talker.baseUrl` only) | `chat` / `task` / `detail`; unsure → `task` |
| 6. Chat answer | one sentence, ≤ 60 tokens, ≤ 2.5 s, context = recent lines + redacted tool results | yes | spoken; the agent is not woken |

- Rule 1: the router has no code path that prompts, approves or answers. A pending approval (`approval/asked`
  until `approval/decided`) or an unanswered question tool routes everything to `task`.
- Rule 2: `enabled: auto` = on only with remote ASR. Off: the client never calls `/route`, nothing is spoken.
- Rule 4: the router LLM and chat use only an explicit `talker.baseUrl` (LAN Qwen), never dsh's own llm service.
- Speed: Maya TTS has no speed control (`speedUnsupported` in the engine status), so "dheere" gets a polite
  "this voice can't change its speed" line. Volume is a browser gain node (0.2–2×).
- E4 sessions: `sessions.list` + `workspaces.archivedSessionIds` (client services); delivery by
  `binding(id).session.prompt(content, running ? 'steer' : 'queue')` or `sessions.using(id, …)` for a session
  not open on screen; `uiWorkspace.openSession/startSession` (0.2+) or `sessions.open/create` (0.1.x). One clear
  title match acts; several / none → on-screen picker; risky message → on-screen confirm; archived and subagent
  sessions refused. Delivered text arrives as an ordinary user message in the other session (dsh has no sender label).
- C3: `progressSpeech.useTalker` speaks one talker line about fresh tool results, inside the progress budget, and
  drops it once the step streams answer text.
- C4: `router.snapshot()` gives counts by route, % answered without the agent, router and talker p50/p95 and
  fallbacks (for the Diagnostics page). `node scripts/eval-router.mjs [--live]` runs the 62-item labelled set
  `test/fixtures/router/labelled.json` (en / hi / Hinglish, 9 risky items).

Live results against Qwen (`qwen4-35b-a3b`, 2026-12-18, sequential, 31 LLM calls per run):

| Run | Qwen state | Wrong route | Risky as chat | Router p50 / p95 |
|---|---|---|---|---|
| 1 | cold prompt cache | 4/62 = 6.5 % (4 timeouts → task) | 0 | 335 / 802 ms |
| 2 | warm | 0/62 = 0 % | 0 | 318 / 328 ms |
| 3 | busy with another user's job | 14/62 = 22.6 % (all 31 calls timed out → task) | 0 | 801 / 802 ms |
| 4 | with the voice-mode warm-up, idle | 0/62 = 0 % | 0 | 316 / 341 ms |

Every wrong route was a chat utterance sent to the agent (the safe direction). The router needs a responsive
talker: on a shared, busy Qwen it degrades to "everything goes to the agent". See `docs/maya-progress/c-talker.md`.


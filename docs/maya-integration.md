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

## 6a. Speech normalisation (D4, `speechNormalize`)

Where: `TtsQueue` option `speechText` (called in the pump right before synthesis, after the segmenter's
Markdown cleaning). The frame text (captions) stays the original sentence. Code / table notice: the raw
stream deltas in `tapActiveStream` go through `CodeBlockWatcher` (the segmenter drops fences and tables
before sentences exist, so the raw stream is the only place to see them). Logic: `src/speech-normalize.ts`.

On when: `enabled: true`, or `auto` (default) with remote ASR effectively configured. Off = identity hook,
no watcher, no new spoken line (rule 2).

Decisions:

| Topic | Decision |
|---|---|
| Number system | Hinglish: always Indian (lakh, crore) with Hindi number words. English: Indian (en-IN) unless written with Western grouping (`150,000`, `1,500,000`) or in dollars. |
| x.5 amounts | Hinglish "dedh / dhaai / saadhe x" only in amount context (money, lakh/crore, percent, unit); otherwise "point". |
| Phone / OTP / IDs | Digit by digit in English digits in both languages (how numbers are dictated in Indian offices). Triggers: `+cc …`, 3+ digit groups, 10+ digits in groups, 11+ digits or a leading 0, or after OTP / PIN / ID / order / account / ticket / number. |
| Dates | Day-month order (Indian): `18/12/2026` = 18 December. English uses ordinals and spoken years ("twenty twenty-six"); Hinglish uses cardinals ("athaarah December do hazaar chhabbees"). |
| Times | English 12 h with AM/PM when known ("two thirty PM"), "nine oh five" when not. Hinglish part of day + "sava / saadhe / paune / baje". |
| URLs / e-mail | Domain only ("zappian dot com"). Scheme-URLs inside Markdown are already removed by the upstream segmenter. |
| Code | camelCase, PascalCase (3+ humps), snake_case, kebab-case (3+ parts) split into words; paths → file name; `()` dropped. Code blocks and tables never read; one notice per answer (per session + host turn number). |
| Units | English words; in Hinglish singular words or letters ("do ghante", "solah GB"). |
| Vocabulary | `zp2trk` → "Z P two T R K", `ClickGo` → "Click Go", `LiveKit` → "Live Kit", `dsh` → "D S H". Picked by a Maya TTS → Maya STT round trip (2026-12-18): "Z P 2 T R K" came back as "zee p 2 trk", "zee pee two track" as "zp 2 track". `Qwen`, `Zappian`, `CPA` were left as written (no spelling transcribed better). |
| Safety | CJK text untouched; emotion tags untouched; any internal error returns the input; ~30 µs per sentence. |

Maya's own server also normalises text (`normalize` is a request field, on by default per `/health`), and it
already reads `₹1,50,000` and `18/12/2026` correctly in English. The plugin's pass still matters for
Hinglish number words, other TTS engines, URLs, code names and the code-block notice. Round trip of the
Hinglish output through Maya STT (2026-12-18): "do crore pachaas lakh", "chhabbees", "pachhattar",
"ninyaanve", "dopahar dhaai baje", "sava nau baje" all transcribed back as the intended Hindi words.

Known gaps: currency ranges (`₹10-20 lakh` → "ten rupees to twenty lakh"); `hh:mm:ss` read as numbers;
Hinglish ordinal gender ("teesra baar"); a date without a year in `dd/mm` form is not converted.

## 6b. Emotion tags → Maya voice (D3, `mayaEmotion`, ADR-0007)

Probe of `POST <maya-host>:8202/v1/audio/speech` (model `maya3`, 2026-12-18, sequential requests, unknown
fields given an object value to force a validation error):

| Field | Server reaction |
|---|---|
| `voice` | validated against the 21 registered voices (`unknown voice …` on a bad name) |
| `language` | validated: as, bn, en, gu, hi, kn, ml, mr, or, pa, ta, te |
| `speed` | only 1.0 (`speed control is not supported`) |
| `temperature`, `top_p`, `top_k`, `seed`, `repetition_penalty`, `normalize` | validated (sampling / text normalisation) |
| `instructions`, `style`, `emotion`, `description`, `voice_description`, `prompt`, `tags`, `pitch`, `volume` | accepted and ignored |

Inline tags through Maya TTS → Maya STT: `<laugh>` came back as "ok greater then", `<sigh>` as "see greater
than" (read literally), `[laugh]` and `(laughs)` were also read as words. So Maya has **no style control
and no inline tags**; only the voice can change per request.

Implemented safe subset (`src/maya-emotion.ts`, wrapper `MayaEmotionEngine` around the openai / stream
engine, built only when the map is non-empty and the feature is active): per-sentence `voice`, `say` text in
place of a tag, `instructions` on the HTTP path only (Maya ignores it; OpenAI `gpt-4o-mini-tts` follows it),
`style` reserved. Real check: `laugh → "haha,"` came back as "हाँ हाँ"; `whisper → Vaidehi` and
`break → ","` synthesised and transcribed correctly. Default map empty → engine not wrapped → no change.

## 6c. Echo and noise per device (D2, `deviceTuning`)

Audit of the capture path: `getUserMedia` asks for `echoCancellation: true`, `noiseSuppression: false`,
`autoGainControl: false`, mono (upstream choice, kept: NS/AGC are non-linear and break the linear echo path
for both the browser AEC and the plugin's NLMS canceller). After the mic opens, `echoCancellation` from
`track.getSettings()` decides `detect` barge-in (false → manual).

D2 adds device classification (`src/device-profile.ts`, browser-side, no permission prompt:
`enumerateDevices` only, 300 ms cap) and barge-in floors: speakers 8 dB / 3 frames (0.3 s), phones
9 dB / 4 frames (0.4 s), headsets and unknown desktops unchanged. The host only sends `deviceTuning: true` in
`/config` and `GET /settings` when on (absent = upstream path). Classification is a heuristic on device names
(empty before the first mic permission; Android Chrome lists no outputs). The device form ("phone") is
always known from the user agent, so phones get the floor even without names.

**Not verified here:** native AEC quality on real devices. That is the human checklist
`docs/maya-aec-checklist.md` (11 rows: Chrome/Edge/macOS Chrome desktop, Android Chrome over Tailscale,
dsh Desktop; headset vs speaker). The floor values are first guesses to be tuned from that checklist.

## 7. Human checkpoints

| Step | Owner |
|---|---|
| Build, tests, typecheck, measurements | agent |
| Review each feature commit | human |
| 10-minute real voice session (Hindi + English) with telemetry on | human |
| Approve the merge and push | human |
| Any default that sends data off-machine | human |
| Fill in the AEC device checklist (`docs/maya-aec-checklist.md`) | human |

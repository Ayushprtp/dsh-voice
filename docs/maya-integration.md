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

## 8. Phones (Stage E)

### 8.1 HTTPS for phones (E1)

Browsers block the microphone on plain HTTP except on localhost. dsh-host-webserver serves HTTPS from the
0.2.1 line on (`tls: { certFile, keyFile }`; not in 0.1.x / 0.2.0). `scripts/make-local-cert.sh
<tailscale-ip> <magicdns-name>` makes a local, name-constrained CA and a server certificate; full steps,
phone CA install and troubleshooting are in `maya-https-phones.md`.

| Item | Behaviour |
|---|---|
| Warning in Settings → Voice Mode | only when `isSecureContext` is false and the host is not localhost |
| Error after a failed mic start | "Microphone needs HTTPS on phones" instead of the generic text, same condition |
| Network | none (the check is local to the browser) |
| Secrets | `ca.key` and `server.key` are `0600` on the host; only `ca.crt` goes to phones |

### 8.2 Mobile UX: push-to-talk pad and wake lock (E2)

```yaml
    mobile:
      pushToTalk: auto    # auto | true | false — auto = touch devices, only with remote ASR on
      wakeLock: auto      # auto | true | false
```

| Item | Behaviour |
|---|---|
| `/config` | carries `mobile` only when a flag can be on (`auto` + remote ASR on, or `true`); otherwise unchanged |
| Pad | large button while voice mode is on; hold = record, release = send, slide up / short tap = cancel; 250 ms press stops a reply being read |
| Microphone | engine runs in hold mode on that device: no open-mic endpointing, so office noise is not transcribed |
| Wake lock | `navigator.wakeLock.request('screen')` while on; re-acquired on `visibilitychange`; released on exit; silent if unsupported or refused |
| Lock screen / background | Android Chrome (and iOS Safari) stop the microphone and audio when the screen locks or the tab is in the background. Keep the screen on and dsh in front. |
| Network | none new |

Human check (not done by the agent): Android Chrome over Tailscale HTTPS, 10 push-to-talk turns, screen stays on
for 5 minutes in voice mode, lock + unlock resumes after returning to the tab.

### 8.3 One-click presets (E5)

Settings → Voice Mode → Advanced → Presets (Maya). Flow: enter `<maya-host>` once → pick a preset → preview (diff
of panel settings, host checklist with YAML, warnings) → Apply → optional single Undo.

| Rule | How |
|---|---|
| Only panel-owned keys are written | fixed key list in the preset module; everything else is a YAML checklist |
| Secrets never overwritten | key fields are excluded from every patch and from the write loop |
| `default` = upstream | the written values equal the host's built-in defaults (checked by a test against the host source) |
| Engine rebuilt once | engine URL / model / voice are written before `ttsEngine` |
| Writes from phones | refused by the host (settings writes are loopback-only); apply presets on the host |
| Session-log check (`offline`) | `ctx.get('sessionLogDeepSeek')`: loaded → warning (its `enabled` switch is private to that plugin); not available → "unknown" warning |
| Network | `GET /voice-mode/presets/env` on the own host only; no outbound call |

### 8.4 Wake phrase "Hey Maya" / "Maya suno" (E3)

```yaml
    mayaWake:
      enabled: false        # opt-in; needs remoteAsr
      engine: asr-prefix    # 'kws' is accepted and uses asr-prefix (no Hindi KWS model)
      phrases: [hey maya, hi maya, hello maya, ok maya, maya suno, हे माया, माया सुनो]
      windowMs: 2000        # 500..2000
      maxPerMinute: 12
```

**Evaluation (2026-12-19, synthetic).** Samples: Maya TTS, 6 voices (Nivedita, Ahana, Malini, Nakul, Vasant, Siddhant),
36 positives (Hey Maya / Maya suno, alone and with a command, Latin and Devanagari) and 72 office-like negatives
(193 s: Hinglish and Hindi sentences, near misses "Mayank", "Maaya ji", "Hey man", "Suno …"). Script:
`node scripts/eval-wake.mjs --gen <dir>` then `--dir <dir> --kws <model-dir>` or `--asr`.

| Engine | Hit rate (all) | "Hey Maya" | "Maya suno" | False wakes in 193 s |
|---|---|---|---|---|
| sherpa-onnx KWS `kws-zipformer-gigaspeech-3.3M-2024-01-01` (English BPE), boost 2, threshold 0.10 | 21/36 (58%) | 16/18 (89%) | 5/18 (28%) | 0 |
| asr-prefix (Maya STT, first ≤ 2 s, any-script prefix match) | 36/36 (100%) | 18/18 | 18/18 | 0 |

Honest reading:

- No sherpa-onnx KWS model covers Hindi (the published ones are English gigaspeech, Chinese wenetspeech and
  zh-en); "Maya suno" fails with the English model, so `asr-prefix` is the implemented engine.
- The asr-prefix phrase list and the any-script matching were adjusted after looking at the first run's
  transcripts (the first run scored 19/36: Maya STT writes "maaya सुनो", "hey माया", "hello maya"). The 36/36 is
  therefore measured on the tuning set, not on unseen data.
- 0 false wakes in 193 s of synthetic negatives does **not** show the target (< 1 false wake per hour): with
  0 events in 0.054 h the 95 % upper bound is about 56 per hour. Only the real office test can show it.
- Cost: one Maya STT request (≤ 2 s audio) per standby utterance, capped at 12 per minute per session.

**1-hour office test (human).**

1. Host: `mayaWake.enabled: true`, remote ASR on, telemetry flag on; a laptop with dsh Web in an open office,
   normal work noise, voice mode on and left in wake standby. Nobody says the phrases for 60 minutes.
2. Count every unwanted wake: the status bar leaves "say hey maya" and the mic button turns to listening (the
   plugin does not log wake results or text). Target: < 1 per hour.
3. Then 20 intended wakes per person (Hindi, Hinglish, English speakers, normal distance): target ≥ 18/20.
4. Record results in the progress log. If false wakes ≥ 1/hour: remove the short phrases (`hi maya`, `ok maya`),
   keep `maya suno` / `hey maya`, and repeat.

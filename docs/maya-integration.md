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
    allowedHosts:     [<maya-host>]               # A1: hosts the plugin may call (empty = loopback only)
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
| Voice router (C1) | browser → own host | `POST /voice-mode/route` | each final transcript, only when `voiceRouter` is on |
| Router / chat talker (C1/C2) | host | `POST {talker.baseUrl}/chat/completions` | only with `voiceRouter.llm` and a set `talker.baseUrl`; one 1-token warm-up per voice-mode start |
| Voice WebSocket (D1) | browser → own host | `GET /voice-mode/ws` (upgrade) | one socket per voice page when `transport` is effectively on |

All outbound requests are made by the **host** process with `redirect: 'error'`, so the browser never talks
to Maya directly and keys never reach the browser. Every host-made request in this table passes the
`allowedHosts` check first (see "Outbound host allowlist" below).

### Outbound host allowlist (A1)

`allowedHosts` (bundle config only; never in the Settings panel, never returned to the browser) lists the
hosts the plugin may call. Default `[]` = this machine only. Entries: hostname (exact), `*.suffix`
(subdomains only), IPv4/IPv6 address, or CIDR (e.g. a Tailscale subnet route `100.64.0.0/10`).

| Call | Checked |
|---|---|
| Remote ASR final, live caption, Test connection | always |
| Maya streaming TTS WebSocket | always (when `mayaTts.stream` is on) |
| Talker `POST /chat/completions` | always (when `talker.baseUrl` is set) |
| OpenAI-compatible `POST /audio/speech` | only when remote ASR is configured **or** `allowedHosts` is non-empty |

The last row keeps rule 1: an upstream user of a cloud TTS preset with no Maya config sees no change.

How a check works (`checkOutboundUrl` in `src/host-allowlist.ts`): scheme http/https/ws/wss, no
credentials; IP literals must be loopback or listed; a hostname is resolved once, and a listed name may
resolve anywhere except the always-blocked ranges (169.254.0.0/16, fe80::/10, 0.0.0.0/8, `::`,
fd00:ec2::254, 100.100.100.200), while an unlisted name is allowed only if all its addresses are loopback or
listed. The request then connects to the checked IP through an undici `Agent` whose `connect.lookup` returns
that IP (`pinnedDispatcher`), so a second DNS answer cannot redirect it, and the Host header and TLS SNI keep
the hostname. Tested on Node 22 and 24 with global `fetch` and global `WebSocket`.

A refused host fails closed before any request: remote ASR counts it as a failure (`onFailure: drop` sends
nothing to the agent), the stream falls back to HTTP (also refused), the talker returns its template.
Settings shows `host_not_allowed` under the remote ASR URL (`GET /voice-mode/remote-asr/host-check`, no input,
checks the saved URL) and **Test connection** reports `host_not_allowed` without sending audio.

**Upgrade:** a remote ASR / Maya TTS URL that is not on this machine needs its host in `allowedHosts`.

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
| Host not in `allowedHosts` | `host_not_allowed` in Settings / Test connection; remote ASR notice | **nothing** (no request is made) |
| Router LLM slow, busy or down | nothing extra | the utterance (routed as `task`, the normal path) |
| Chat talker slow or down | a fixed "sorry" line | nothing (the user can repeat it as a task) |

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

## 8. Speech normalisation (D4, `speechNormalize`)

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

## 9. Emotion tags → Maya voice (D3, `mayaEmotion`, ADR-0007)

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

## 10. Echo and noise per device (D2, `deviceTuning`)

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

## 11. Voice prompt policy, read-back and voice log (A2, A3, A5)

Config keys, defaults and user-facing behaviour: README → "Voice prompt confirm, read-back and voice log".

**Flow.** Browser `submitDraftNow` (in `src/client.tsx`): P2-9 status check → **voice guard** → optional LLM
correction → steer / queue / send. The guard runs only when `/config` carries `voiceGuard: true`
(`voicePolicy`, `readBack` or `voiceAudit` effectively on; all default `auto` = remote ASR configured).

1. Browser → `POST /voice-mode/voice-policy {sessionId, text}` (loopback unless `allowLan`, same origin,
   POST only, 20 per 10 s per session).
2. Host → `decideVoicePrompt` in `src/voice-policy.ts`: classify (built-in en / Devanagari / Hinglish
   patterns + `riskyPatterns`, after removing `safeTools` phrases), then hold for `risky` (strict, or
   read-back on) or `long` (read-back on, more than `minWords` words). Held → one spoken line through the
   TTS queue (active voice session, read-aloud on, not muted) and an audit `held` entry; passed → audit `sent`.
3. Held → the browser shows `VoiceConfirmCard` (`src/voice-confirm-card.tsx`) in the voice status bar.
   Send / Edit / Cancel run only from a trusted DOM click (`event.isTrusted`). Send re-enters
   `submitDraftNow` with a one-shot pass, so the normal path (correction, steer, queue) runs unchanged.
4. While a card is open, every new voice draft only replaces the card text (audit `held`); no host call,
   no send. Host error, timeout or rate limit → card with reason `unchecked` (fail closed).

**Spoken lines.** Language = the prompt's own language (`detectSpokenLang`), else the session's last final,
through `resolveSpokenLang` (Hinglish is never sent to a Chinese Edge / Kokoro voice). Risky: "Screen pe
confirm karo." / "Please confirm on screen."; read-back prefix "Aap keh rahe ho: <first 12 words>…" /
"You said: …"; long: "Screen pe Send dabao." / "Press Send on screen.". The user's words are not quoted
when the TTS engine is `edge` (public cloud voice): rule 4.

**Voice log.** `src/voice-audit.ts`, `<profile home>/voice-audit/YYYY-MM-DD.jsonl` (UTC day), directory
0700, files 0600, fields `t, sessionId, heard, sent, action, route?, policy?, reason?`, every string through
`redactSecrets`, 2000 characters max, unknown fields dropped, never audio. Sources: the policy route
(`held`, `sent`), the card (`confirmed`, `edited`, `dropped`, `held`), the P0-1 remote ASR drop (`dropped`),
P2-9 status answers (`status-answered`). Retention `voiceAudit.retentionDays` (14): prune on start and on
the first write / hourly check of each new day. Read: `GET /voice-mode/voice-audit?days=N` (GET only, same
guards, 30 per minute) and Settings → Voice → "Voice log" (shown only when GET /settings carries
`voiceAudit: true`). Other modules record through the optional `VoiceAuditSink` interface.

**Host API gap (dsh permission presets / plan mode).** Checked 2026-12-18 against the dsh source and the
npm tarballs. `@deepseek-ai/dsh-permission-presets` and `@deepseek-ai/dsh-plan-mode` are published for
every version in `>=0.1.1-rc.2 <0.4.0-0` (`ctx.permissionPresets.set(session, name)`,
`ctx.planMode.set(agent, active)`), but the plugin does not use them:
- the API differs across the range (`current(events)` in 0.1.1-rc.2, `current(session)` from 0.2.x);
- both are optional services a deployment may not load, and preset names are deployment config, so a
  "stricter" preset is not guaranteed to exist;
- a preset switch is persistent for the whole session and silently overrides the user's own choice;
- plan mode is guidance only ("every tool remains available"), not enforcement.
Tool approvals already happen on screen under the session's own approval policy (voice only announces
them, P0-2). The voice guard adds the missing step: a risky **prompt** is never sent without a click.

**Known limits.** Keyword matching is not intent detection: "don't delete anything" is held (false
positive by design), and a risky request phrased without any listed word passes (add it to
`riskyPatterns`). Optional LLM correction (`llmCorrect`, off by default) runs after the check, so a
correction that adds a risky word is not re-checked. Hold-to-talk release still goes through the check.

| Record the real-voice ASR set (consent, `test/fixtures/hinglish/real/`) and run `eval-asr.mjs` on it | human |

## 12. Hinglish ASR evaluation (B1)

Fixture set `plugin/dsh-voice-mode/test/fixtures/hinglish/`: 66 short clips (22 Hindi, 22 Hinglish, 22 English)
with Zappian vocabulary, made with Maya 2 TTS (6 voices, 16 kHz mono, 5.5 MB). The manifest file lists id,
language, voice, reference text, file, duration and SHA-256 per clip, and marks the source as TTS-generated. Real voices go
in `real/` (format and consent rules in its README; `*.wav` is git-ignored there).

`scripts/eval-asr.mjs` sends every clip through `remoteTranscribe` (`src/remote-asr.ts`), so the request is the
plugin's own (16 kHz PCM16 WAV, multipart, no redirects, optional key from `$EVAL_ASR_API_KEY`, never printed).
It reports, per language and overall: strict WER, transliteration-insensitive WER, CER, S/D/I counts, exact
matches, request latency p50/p95, and how often each vocabulary term (ClickGo, zp2trk, s1–s7 …) was heard.
With `--presets team-zappian` (and/or `--replacements rules.json`) it also scores the text after the plugin's
replacement rules ("replaced" variant).

| Mode | Command | Network |
|---|---|---|
| Real ASR (manual) | `node scripts/eval-asr.mjs --base-url http://<maya-host>:8201/v1 --model maya-transcribe --presets team-zappian --out-json r.json --out-md r.md` | Maya STT, sequential |
| Stub (CI) | `node scripts/eval-asr.mjs --stub identity` or `--stub corrupt` | local 127.0.0.1 stub only |
| Re-score | `node scripts/eval-asr.mjs --rescore r.json --presets team-zappian` | none |
| Gate | add `--baseline test/fixtures/hinglish/baseline.json [--tolerance 0.02]` | — |

The gate compares every variant × scope × metric (WER, WER translit, CER) present in both runs and exits 1 when
one rose by more than the tolerance (absolute, default 2 points). Exit 3 = some requests failed
(`--allow-failures` to score them as empty).

**Normalisation** (same for reference and hypothesis; code and full list in `scripts/asr-eval-core.mjs`):
NFC, zero-width characters removed; Devanagari nukta removed, chandrabindu → anusvara, Devanagari digits → ASCII;
lowercase; `₹N`/`Rs N` → `N rupees`, rupee words → `rupees`, `%` → `percent`, `a.m.` → `am`; thousands separators
removed; ordinals `15th` → `15`; `10:30` → `10 30`; English number words → digits (`fifty thousand` → `50000`);
`hazaar/हज़ार` → thousand; unambiguous Hindi number words → digits (`do/दो` only before lakh/crore/thousand,
because it also means "give"); `N lakh` / `N crore` → digits; punctuation (incl. `।`) and symbols removed.
**Translit mode** maps each Devanagari word to Latin and both sides to a loose consonant key (`karo` = `करो`,
`payout` = `पेआउट`). It is lenient on purpose (it can merge `hai` and `ho`), so it is reported next to strict
WER, never instead of it. **CER** is over code points of the normalised text without spaces.

**Baseline** (2026-12-19, TTS audio, real-voice WER still required): `docs/maya-asr-baseline.md`,
`test/fixtures/hinglish/baseline.json`. Headline: WER translit 16.0% Hindi / 15.2% Hinglish / 16.7% English;
strict WER on Hinglish is 72.8% because Maya writes Hindi words in Devanagari. Main misses: ClickGo, zp2trk,
sub IDs (`s one`, `s 2`), `post back`.

CI: `test/eval-asr.test.mjs` checks the WER maths on hand-computed cases, the normalisation rules, the fixture
set (count, languages, voices, format, hashes, size), and runs the script end to end against the stub
(identity = 0, corrupt = 5/13 by hand, gate exit codes, re-score).

### Preset proposal (B1)

The baseline showed Zappian words that Maya splits or mishears. Added to the `team-zappian` preset (`src/asr-presets.ts`,
separate commit): `cligo`/`cliggo`/`clickto` → ClickGo, `zp to` → zp2trk, `post back`/`post bag` → postback,
`post backs`/`post bags` → postbacks, sub IDs `s 2` / `s एक` / `एस 3` / `s two` … → s1–s7, `यूआर l` / `यू rl` → URL.
Left out on purpose: `s one` (the replacer ignores spaces inside a spelling, so it would turn the Hinglish word
"sone" into "s1"); `ई bc` for EBC and `ज़ेपी डोटर के` for zp2trk (seen once, too specific).

Re-scored on the same Maya output (66 TTS clips, "replaced" variant, before → after):

| Scope | WER | WER (translit) |
|---|---|---|
| overall | 40.1% → 33.5% | 15.1% → 8.8% |
| hi | 31.4% → 26.0% | 16.0% → 10.7% |
| hinglish | 72.8% → 67.1% | 15.2% → 9.5% |
| en | 17.3% → 8.6% | 14.2% → 6.2% |

Vocabulary heard correctly after replacement: ClickGo 2/5 → 4/5, postback 2/5 → 5/5, sub IDs 0/11 → 8/11,
zp2trk 0/3 → 1/3. **Caveat:** the rules come from the same clips they are scored on, so this is an upper bound;
the real-voice set must confirm it. `baseline.json` now stores the after-numbers, so the gate locks them in.

## 13. Hinglish acoustic fixtures (B2)

ADR-0005 asks for fixed audio, expected labels and a deterministic replay. What exists today: the echo-gate bench
(synthetic, `scripts/bench-echo-gate.mjs`), the endpoint text corpus (`test/endpoint-hesitation.test.mjs`,
Chinese) and the backchannel matcher tests. B2 adds the Hinglish side:

| Part | Content |
|---|---|
| `test/fixtures/hinglish-acoustic/` | 18 Maya-TTS clips (1.3 MB): 5 endpoint clips ("Matlab…", "Aur phir…", "तो…", "So…" + 0.7 s or 2 s pause + the rest), 5 barge-in clips ("Ruko ruko…", "Nahi nahi…", "Haan lekin pehle postback check karo"), 8 backchannels ("Haan", "Accha", "Hmm", "Ok", "Theek hai", "हाँ जी", "अच्छा अच्छा", "Haan haan"). Each clip has expected labels, speech/silence spans, and what Maya Transcribe returned (recorded once with `scripts/observe-acoustic-fixtures.mjs`). |
| endpoint text corpus | 20 incomplete Hinglish/Hindi/English samples (end on matlab, aur, toh, ka, par, so, um …) and 16 complete ones, 4 of them tricky ("Check karo phir", "Theek hai to"). |
| `src/hinglish-turn-cues.ts` | Candidate rules, **not wired in**: whole-utterance Hinglish backchannel match (tolerates Maya's stray trailing " l"), and a continuation-tail check. |
| `test/hinglish-acoustic.test.mjs` | Locks today's results and evaluates the candidates (no network, no models). |

**Findings (locked in the test):**

- Endpointing: with the default `silenceMs` 1500, a 0.7 s pause is safe; a 2 s pause after "matlab" / "aur phir" /
  "तो" / "so" splits the request into two turns, because the confirm window after the VAD is 200 ms and the
  continuation list (`CONJUNCTION_TAIL`) is Chinese only. The candidate tail rule (800 ms after a tail word) keeps all
  five as one turn on the reference text and causes 0 early cuts on the 20 incomplete text samples, at the cost of
  waiting on the 4 tricky complete ones.
- On Maya's own text for the first part, the candidate still fails twice: Maya heard the isolated "तो" as "2" and
  "So" as "सौ".
- Backchannel: upstream `matchBackchannel` knows only "ok"/"yeah"/"um" and Chinese words, so "haan", "accha", "hmm",
  "theek hai" — and even Maya's "okay" — would count as barge-in. The candidate matcher hits 8/8 backchannels
  (reference and Maya text) and 0/5 barge-in clips.
- Maya appends a stray Latin " l" to short Hindi answers ("हाँ l", "ठीक है l"); it looks like a mis-rendered danda.

**Gaps (need a decision, not done here):**

1. The upstream decisions see the built-in zipformer text (Chinese/English only). For Hindi speech that text is
   noise, so wiring the candidate rules into `endpointConfirmMs` / `matchBackchannel` alone would not help. Options:
   feed the P1-7 preview text into the endpoint and barge-in decisions, or add a Hindi-capable streaming recognizer.
2. No VAD / echo-gate replay for these clips: they are TTS audio without a TTS reference track, and ADR-0005 §0.5
   says VAD-layer fixtures must be real recordings. Real office recordings (with consent, `record: full`) are needed.
3. The stray " l" could be stripped in `remote-asr.ts` after Devanagari text; not done (runtime change).

## 14. Voice router and talker (C1–C4, E4)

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

## 15. Speaker verification (A4)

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

| Fill in the AEC device checklist (`docs/maya-aec-checklist.md`) | human |

## 16. Phones (Stage E)

### 16.1 HTTPS for phones (E1)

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

### 16.2 Mobile UX: push-to-talk pad and wake lock (E2)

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

### 16.3 One-click presets (E5)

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

### 16.4 Wake phrase "Hey Maya" / "Maya suno" (E3)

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

## 17. Human checkpoints

| Step | Owner |
|---|---|
| Build, tests, typecheck, measurements | agent |
| Review each feature commit | human |
| 10-minute real voice session (Hindi + English) with telemetry on | human |
| Approve the merge and push | human |
| Any default that sends data off-machine | human |

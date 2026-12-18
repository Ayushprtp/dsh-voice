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
| Approval or question on screen | spoken announcement | **voice never approves or denies** |
| Host not in `allowedHosts` | `host_not_allowed` in Settings / Test connection; remote ASR notice | **nothing** (no request is made) |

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

## 8. Voice prompt policy, read-back and voice log (A2, A3, A5)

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

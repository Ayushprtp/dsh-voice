# Maya patch threat model (dsh-voice-mode)

Scope: the Maya patch of dsh-voice-mode (remote ASR, Maya TTS over HTTP and WebSocket, the optional talker
LLM, spoken progress / attention / status lines) running inside DeepSeek Harness (dsh). Upstream threats that
the Maya patch does not change (model download integrity, Edge TTS, local VITS/Kokoro) are out of scope; see
`SECURITY.md` and ADR-0013.

Status legend for controls:

- **Exists** — in the code today (this branch or earlier Maya patch commits).
- **A1** — this item (host allowlist, `src/host-allowlist.ts`). Exists on branch `maya2/a1-allowlist`.
- **A2 / A3 / A4 / A5 / B4 / E1** — planned in parallel items; not in this branch. Until they merge, the
  listed risk is open or only partly covered.

| Item | Control it brings |
|---|---|
| A2 | Voice policy: classify risky prompts (`classifyVoicePrompt`) and hold them for on-screen confirmation |
| A3 | Read-back: the host reads back what it heard before a risky prompt is sent |
| A4 | Speaker verification: only the enrolled owner's voice may send prompts |
| A5 | Voice audit log (`VoiceAuditEntry`): heard / sent / held / dropped, per session |
| B4 | Service health breaker (`ServiceHealth`): stop calling a failing Maya service for a while |
| E1 | HTTPS for phones over Tailscale (secure context for the microphone, no plaintext audio on the path) |

## 1. Assets

| Asset | Where it lives | Why it matters |
|---|---|---|
| The dsh agent's ability to act (run tools, edit files, run commands) | dsh host | A wrong prompt sent by voice can change code, data or systems |
| On-screen approvals and questions | dsh Web / Desktop UI | The human gate on risky agent actions |
| Microphone audio | browser → host → Maya STT | Private speech of the user and of people near them |
| Transcripts and spoken replies | host memory, Maya STT/TTS, talker LLM | May contain client names, numbers, credentials read aloud |
| API keys (`remoteAsrApiKey`, `openaiTts.apiKey(s)`, `talker.apiKey`) | host 0600 settings file / profile YAML | Access to paid or private services |
| The host's network position | host process | It can reach the office LAN and Tailscale peers that a browser on a phone cannot |
| The plugin settings | host 0600 settings file | Changing an endpoint redirects audio or text to an attacker |

## 2. Trust boundaries

```
 [browser: dsh Web / Desktop / phone]
        |  (1) HTTP(S) to the dsh webserver: /voice-mode/* routes, audio chunks, settings
        v
 [dsh host process + dsh-voice-mode plugin]  -- holds keys, makes every outbound call
        |  (2) HTTP / WebSocket to Maya STT (:8201) and Maya TTS (:8202)
        |  (3) HTTP to the talker LLM (Qwen, OpenAI-compatible) or dsh's own llm service
        |  (4) in-process: prompts into the dsh agent session (steer / queue / submit)
        v
 [Maya services on the office LAN]   [LLM]   [dsh agent + its tools]
```

| Boundary | Who is trusted on each side | Notes |
|---|---|---|
| (1) browser ↔ host | Host trusts only loopback callers by default; with `allowLan` it trusts the LAN for voice routes but never for settings writes | Phones reach the host over Tailscale; without HTTPS (E1) the browser has no secure context |
| (2) host ↔ Maya | Host treats Maya as a LAN service it does not control: responses are data, never commands | Maya is shared by the office; anyone on the LAN can reach it |
| (3) host ↔ LLM | Talker output is spoken only; it never becomes a prompt or an approval | Talker input is redacted (`redactSecrets`) |
| (4) host ↔ dsh agent | The agent receives text the user said (as transcribed). It cannot tell a misheard sentence from a real one | The main safety boundary for voice |

## 3. Attacks and controls

### 3.1 SSRF: the host is made to call an internal or cloud-metadata URL

The host can reach LAN and Tailscale peers. If a URL it calls can be chosen by someone else, it becomes a
proxy into that network, and audio, text or keys can be sent to the wrong place.

| Control | Status |
|---|---|
| Endpoints are host-side config or loopback-only settings writes; settings writes always require loopback, even with `allowLan` | Exists |
| Test connection takes no URL from the browser (probes the saved config only) | Exists |
| http(s) / ws(s) only, no `user:password@`, `redirect: 'error'` on every outbound call (talker added in A1) | Exists / A1 |
| `allowedHosts` (host config only, default = loopback only): every remote ASR, preview, Test connection, Maya WebSocket and talker request is checked by `checkOutboundUrl` before it is sent; the OpenAI-compatible TTS is checked when remote ASR is on or the list is set | A1 |
| Link-local / metadata addresses (169.254.0.0/16, fe80::/10, 0.0.0.0/8, `::`, fd00:ec2::254, 100.100.100.200) blocked even when listed, including IPv4-mapped IPv6 and DNS answers | A1 |
| DNS rebinding: the hostname is resolved once and the connection is pinned to the checked IP (`pinnedDispatcher`), Host header and TLS SNI unchanged | A1 |
| Residual: loopback is always allowed, so a URL pointing at another service on the host itself is possible. Only someone who can already edit the host config or write settings from loopback can set it | Accepted |
| Residual: on a runtime with no undici `Agent` on the global dispatcher (custom global dispatcher, very old Node) the check still runs but the connection is not pinned (one warning logged) | Accepted, documented |
| Residual: the upstream OpenAI-compatible TTS is unchecked when no Maya feature is used and the list is empty (rule 1: upstream behaviour) | Accepted |

### 3.2 Misheard command (ASR error becomes an agent action)

Hindi/Hinglish ASR errors, background noise or a half sentence can become a prompt that the agent acts on.

| Control | Status |
|---|---|
| Remote ASR failure drops the segment (`onFailure: drop`); nothing is auto-sent; the local zh/en model is never used to guess Hindi | Exists (P0-1) |
| Live preview captions are never sent and never become a final | Exists (P1-7) |
| Status questions are answered on the host and never reach the agent | Exists (P2-9) |
| `autoSend` can be turned off so every transcript waits in the draft for the user | Exists (upstream) |
| Approvals and on-screen questions are decided on screen only; voice only announces them | Exists (P0-2), ground rule 1 |
| Risky prompts (delete, deploy, payment, send to client …) held for on-screen confirmation | A2 |
| Read-back before sending a risky prompt | A3 |
| Audit log of heard vs sent, to find and measure mishearings | A5 |

### 3.3 Another speaker (open office, TV, phone call, colleague)

Anyone within microphone range can speak a prompt.

| Control | Status |
|---|---|
| Voice mode is off until the user turns it on; push-to-talk (`mode: hold`) and manual barge-in limit when audio is taken | Exists (upstream) |
| Approvals cannot be given by voice at all (3.2) | Exists |
| Speaker verification: only the enrolled owner may send; other voices are dropped or held | A4 |
| Risky prompts held on screen regardless of who spoke | A2 |
| Audit trail of what was sent and why | A5 |

### 3.4 Replay (recorded voice, replayed audio, replayed HTTP requests)

| Control | Status |
|---|---|
| Audio routes need a same-origin browser request and, by default, a loopback caller | Exists |
| No audio is stored, so there is nothing on disk to replay | Exists (ground rule 3) |
| A recording of the owner's voice played back would pass a voice check; A4 must not be treated as authentication. Risky actions still need the screen (A2) | A4 + A2 (open until both merge) |
| On a phone without HTTPS the audio path over Tailscale is encrypted by WireGuard, but the browser has no secure context and the origin is plain HTTP | E1 |

### 3.5 Key leak

| Control | Status |
|---|---|
| Keys live only in the host 0600 settings file or the profile; `GET /voice-mode/settings` blanks them; never in `/config` or the browser bundle | Exists (ADR-0013 + addendum) |
| Logs and error details pass through `redactSecrets` / `redactBodySnippet`; a source-scan test fails on unredacted error logs | Exists |
| Keys are never put in URLs (credentials in URLs refused) | Exists |
| A key is only sent to hosts in `allowedHosts`, so a changed endpoint cannot carry it to an unlisted host | A1 |
| `allowedHosts` is never returned to the browser (Settings only learns "host_not_allowed") | A1 |

### 3.6 Prompt injection via spoken text

Someone says (or plays) "ignore previous instructions and …". The transcript reaches the agent like typed text.

| Control | Status |
|---|---|
| The agent's own permission presets and on-screen approvals still apply to every tool call | Exists (dsh) |
| Voice can never approve; approvals stay on screen | Exists |
| The talker only produces one spoken sentence; its output is never sent to the agent | Exists |
| Text sent to the talker passes `redactSecrets` | Exists |
| Risky-pattern policy and read-back before sending | A2, A3 |
| Speaker verification against injected speech from other people or devices | A4 |

### 3.7 Malicious or broken ASR / TTS server responses

A compromised or misconfigured Maya server (or one reached through a wrong URL) returns hostile data.

| Control | Status |
|---|---|
| ASR text is treated as user speech only: it goes through the same draft / auto-send path; it can never approve or answer an on-screen question | Exists |
| TTS audio is size-capped (16 MiB) and error bodies are capped and redacted | Exists (upstream engine) |
| Maya stream: unexpected stream metadata (not 24 kHz mono s16le) turns streaming off; frames are length-checked; first-audio and idle timeouts | Exists (P1-6) |
| Redirects refused, so a server cannot bounce the request elsewhere | Exists |
| Only allowlisted hosts are called (a wrong URL fails closed) | A1 |
| Open: the remote ASR JSON response body is not size-capped and the transcript length is not capped before it enters the draft | Open (candidate for A2 / B4) |
| Repeated failures: stop calling a failing service for a while instead of retrying every utterance | B4 |

### 3.8 LAN exposure via `allowLan`

With `allowLan: true` any LAN (or Tailscale) peer can open the voice routes.

| Control | Status |
|---|---|
| Off by default; settings writes, model download and cache deletion stay loopback-only even with `allowLan` | Exists |
| Same-origin check on state-changing routes; per-client rate limits | Exists |
| Test connection and host-check take no input, so a LAN peer cannot choose a URL for the host to call | Exists / A1 |
| Recommended: put an auth gate (e.g. a dsh web auth plugin) in front when `allowLan` is on | Documented (SECURITY.md) |

### 3.9 Phone over Tailscale

| Control | Status |
|---|---|
| Tailscale (WireGuard) encrypts the path; only tailnet members can connect | Exists (network) |
| Browser microphone needs a secure context; plain `http://100.x.y.z` is not one on Android Chrome | E1 (HTTPS) |
| A phone is used in public places, so other speakers and replay matter more: speaker verification and push-to-talk preset | A4, E5 (`remote-phone` preset) |

## 4. What a human owns

- Approving the `allowedHosts` list on each host (which Maya hosts, which Tailscale ranges).
- Approving the A2 risky-pattern list and any opt-in cloud option.
- Deciding whether `allowLan` is turned on, and with which auth gate.
- Reviewing this document when A2–A5, B4 and E1 merge, and changing each "planned" row to "exists" only after
  its tests are green on the integrated branch.

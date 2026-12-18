<div align="center">

# 🎙️ dsh-voice

**Talk to your DeepSeek Harness agent like a call: speak, hear the answer, and let it work, with all speech on your own GPU server.**

![status](https://img.shields.io/badge/status-beta%20·%20real--voice%20checks%20pending-orange)
![language](https://img.shields.io/badge/TypeScript-strict-3178c6)
![runtime](https://img.shields.io/badge/Node.js-24-339933)
![host](https://img.shields.io/badge/DeepSeek%20Harness-0.1.1--rc.2%20→%200.3.x-4d6bfe)
![speech](https://img.shields.io/badge/speech-self--hosted%20(DGX%20·%20Maya)-6f42c1)
![licence](https://img.shields.io/badge/licence-MIT-blue)

*Live call · Hindi + Hinglish + English · Self-hosted · Approvals stay on screen*

Last verified: 2026-12-19 at `4f0edcd`

</div>

---

## ✨ What it is

dsh-voice is a voice plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`). It turns a normal dsh session into a two-way call: you speak, the words go to the agent as a normal chat message, the agent works with all its tools, and the reply is read out sentence by sentence. It is a fork of [qishuilalala/dsh-voice-mode](https://github.com/qishuilalala/dsh-voice-mode) (MIT) with a "Maya patch" that moves speech recognition and speech synthesis to a self-hosted GPU server.

> "Workspace me kaunsi files hain, batao."
> "Pehle locally run karke dekh le, uske baad deploy karna."
> "Kaam kahan tak hua?"

| | |
|---|---|
| **Every word reaches the agent** | Each spoken message is sent to the agent and shows in the chat. Nothing is answered on the side by default. |
| **Approvals stay on screen** | Risky commands (delete, push, pay, transfer…) wait for a click. Voice can announce an approval; it can never give one. |
| **Speech stays on your network** | Recognition and voice run on your own server (Maya STT/TTS). Outbound calls are limited to an allowlist of hosts. |
| **Hindi and Hinglish** | Remote recognition handles Hindi, Hinglish and English; replies are spoken in the user's language. |
| **Call controls** | Live orb, speaker mute, mic mute, end call, full-screen view, captions with a hide button. |
| **Interruptible** | Talk over the reply to stop it; short "haan / hmm" only pauses it. |

---

## 🧱 Related services

| Service | Role | How this plugin talks to it |
|---|---|---|
| DeepSeek Harness (`dsh` web profile) | Hosts the plugin, runs the agent, owns approvals | Plugin API (slots, LLM stream tap, web server routes) |
| Maya speech-to-text | Turns each spoken phrase into text | `POST <stt-host>/v1/audio/transcriptions` (OpenAI-compatible) |
| Maya text-to-speech | Reads replies aloud | `POST <tts-host>/v1/audio/speech`, streaming over WebSocket `/v1/tts/stream` |
| Any OpenAI-compatible LLM (optional) | Agent model for dsh, and the optional "talker" | `<llm-host>/v1/chat/completions` |

---

## 📚 Documentation

| Document | What it answers |
|---|---|
| [Maya integration](docs/maya-integration.md) | Every config key, setup YAML, failure modes, privacy. Start here. |
| [Operations](docs/maya-operations.md) | Install, upgrade, rollback, fixing a broken pnpm store, troubleshooting by symptom. |
| [Threat model](docs/maya-threat-model.md) | Assets, trust boundaries and the control for each attack. |
| [HTTPS for phones](docs/maya-https-phones.md) | Local CA and certificate so phones can use the microphone over Tailscale or LAN. |
| [Latency baseline](docs/maya-latency-baseline.md) · [ASR baseline](docs/maya-asr-baseline.md) | Measured speed and Hinglish word error rate. |
| [Progress log](docs/maya-progress.md) | What is done, tested, or waiting for a human check. |
| [Upstream sync](docs/maya-upstream-sync.md) | How to merge updates from the original plugin. |
| Plugin reference: [English](plugin/dsh-voice-mode/README.en.md) · [中文](plugin/dsh-voice-mode/README.md) | Full settings table, gestures, voices, engines. |
| [Previous README](docs/DEVELOPMENT.md) | The upstream project README (Chinese), kept word for word. |

---

## 🗺️ Architecture

```mermaid
flowchart LR
  subgraph B["Browser (dsh web UI)"]
    MIC["Microphone<br/>+ echo cancellation"]
    UI["Call UI<br/>orb · mute · end call · captions"]
    PLAY["Audio player"]
  end

  subgraph H["dsh host"]
    VAD["Voice detection<br/>end of phrase (local, small)"]
    POL["Voice policy<br/>hold risky commands"]
    AG["dsh agent loop<br/>tools · MCP · approvals"]
    Q["Speech queue<br/>sentences · progress lines"]
    AUD[("Voice audit log<br/>text only · 14 days")]
  end

  subgraph G["GPU server (DGX)"]
    STT["Maya STT"]
    TTS["Maya TTS<br/>streaming"]
    LLM["LLM<br/>(optional, OpenAI-compatible)"]
  end

  MIC -- "PCM over WebSocket" --> VAD
  VAD -- "finished phrase (WAV)" --> STT
  STT -- "text" --> POL
  POL -- "safe → chat message" --> AG
  POL -. "risky → on-screen confirm" .-> UI
  POL --> AUD
  AG <--> LLM
  AG -- "reply text" --> Q
  Q <--> TTS
  Q -- "audio frames" --> PLAY
  PLAY --> UI
```

The host only detects where a phrase ends; recognition, voice and (optionally) the model run on the GPU server. Every outbound host must be listed in `allowedHosts`.

---

## 🔁 One voice turn

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant B as Browser
  participant H as dsh host + plugin
  participant S as Maya STT
  participant A as Agent
  participant T as Maya TTS

  U->>B: "Workspace me kaunsi files hain?"
  B->>H: microphone audio (stream)
  H->>H: phrase ends after 2.2 s of quiet
  H->>S: phrase as WAV
  S-->>H: text
  H->>H: voice policy: safe → send
  H->>A: chat message (shown in the chat)
  A->>A: runs tools ("Ek second, … kar raha hoon")
  A-->>H: reply text, sentence by sentence
  H->>T: each sentence
  T-->>B: audio frames, played as they arrive
  B-->>U: spoken answer + caption
```

If speech recognition fails, the phrase is dropped with a notice; nothing half-heard is sent.

---

## 🚀 Quick start

Requires DeepSeek Harness `0.3.x` on **Node.js 24** (`dsh` `0.3.0-rc.4` was used), `pnpm` for plugin installs, and reachable Maya STT/TTS servers.

1. Install the plugin into the `web` profile, pinned to a commit:

```bash
dsh plugin --profile web add 'github:Ayushprtp/dsh-voice#<commit>&path:/plugin/dsh-voice-mode'
```

2. Add the plugin config to `$DSH_HOME/profiles/web/cordis.patch.yml` (defaults to `~/.dsh`). Replace `<gpu-host>` with your server:

```yaml
- id: voice-mode
  config:
    allowedHosts: [<gpu-host>]
    senseVoice: false
    silenceMs: 2200
    remoteAsr:
      baseUrl: http://<gpu-host>:8201/v1
      onFailure: drop
    ttsEngine: openai
    openaiTts:
      baseUrl: http://<gpu-host>:8202/v1
      voice: Nivedita
      responseFormat: wav
    mayaTts: { stream: true }
```

3. Start dsh (`dsh --profile web`), open the printed login link, choose a workspace and press `Ctrl+Shift+V` (or the voice icon next to the text box).

For phones or another machine, serve dsh over HTTPS first: browsers block the microphone on plain HTTP. See [HTTPS for phones](docs/maya-https-phones.md). Full settings: [Maya integration](docs/maya-integration.md).

---

## 📦 Main scripts

Run inside `plugin/dsh-voice-mode` after `pnpm install --frozen-lockfile`.

| Script | What it does |
|---|---|
| `npm run build` | Builds `lib/` (host, client, workers) from `src/`. `lib/` is committed and is what dsh loads. |
| `npm test` | Runs the full test suite (`scripts/run-tests.mjs`). |
| `npm run typecheck` | Type-checks host and browser code. |
| `npm run typecheck:dual` | Type-checks against 12 dsh versions. |
| `npm run check:lib-drift` | Fails if committed `lib/` does not match a fresh build. |
| `npm run check:doc-anchors` | Fails if code references in the docs drifted. |
| `npm run check:release-sync` | Checks version, CHANGELOG and README agree before a release. |
| `npm run prefetch` | Downloads the local speech models ahead of time. |

---

## 🚦 Quality gate

Two GitHub workflows run on pushes and pull requests:

| Workflow | What must pass |
|---|---|
| `Maya CI` | Frozen install, committed `lib/` matches a build, full test suite on Node 22 and 24, Hinglish ASR gate (offline stub), short soak test, doc anchors, production dependency audit. |
| `CI` (upstream) | Type checks, unit tests, build drift and fresh-install loading across the supported dsh versions. |

Before merging: build, commit the rebuilt `lib/`, and run `npm test` and `npm run typecheck`. A commit message with `[skip ci]` skips the workflows; only the owner decides that.

Upstream compatibility (checked by CI): dsh `0.1.1-rc.2` 至 `0.3.0-rc.4` · 矩阵 12/35/32 · 已发布版本 `v0.7.55` (upstream npm release; this fork is installed from GitHub).

---

## 🔐 Security and data

- **What leaves the browser:** microphone audio goes to the dsh host, and each finished phrase goes to the configured STT server. Reply text goes to the TTS server. Nothing is sent to a host that is not in `allowedHosts`.
- **What is stored:** transcripts become normal chat messages in the dsh session log. The voice audit log keeps text only (heard, sent, held, dropped) for 14 days, file mode 0600. Speaker verification, if enabled, stores voice embeddings only, never audio.
- **Secrets:** API keys for remote speech (`remoteAsrApiKey`, `openaiApiKey`, `openaiApiKeys`, `mimoApiKey`) live in the host's settings file (0600) and are never returned to the browser. Do not commit them.
- **Cloud default:** with no Maya config, the upstream default voice is Microsoft Edge online TTS. Set `ttsEngine` to keep everything local.
- **dsh itself:** `dsh` uploads session logs with requests to the official DeepSeek API unless `session-log-deepseek` is set to `enabled: false`. Turn it off for client data.
- **Access:** the dsh login link gives full agent access to the host machine. Share it like a password.

Report a security problem privately to the owner; see [SECURITY.md](SECURITY.md).

---

## 📁 Project layout

```text
dsh-voice/
├── plugin/dsh-voice-mode/   the plugin package
│   ├── src/                 TypeScript source (host, browser client, call UI)
│   ├── lib/                 built files that dsh loads (committed)
│   ├── test/                unit, behaviour and acoustic fixture tests
│   ├── scripts/             build, checks, benchmarks, cert script, soak test
│   ├── locale/              plugin metadata (en, zh)
│   └── vendor/              vendored voice-mode core package
├── docs/                    Maya docs, ADRs, compat contract, QA
├── assets/ · screenshots/   images
├── .github/workflows/       Maya CI, upstream CI, releases
└── CHANGELOG.md             every change, newest first
```

---

## 🧪 Testing

| Suite | Command | Needs |
|---|---|---|
| Full suite | `npm test` | `pnpm install --frozen-lockfile` |
| Types | `npm run typecheck` | same |
| Hinglish ASR gate | `node test/eval-asr.test.mjs` | nothing (offline stub) |
| Real Hinglish ASR | `node scripts/eval-asr.mjs` | a reachable Maya STT |
| Soak (short / 2 h) | `node --expose-gc scripts/soak.mjs --minutes 0.75` | nothing |
| Real voice | the checklist in [QA](docs/qa/README.md) | a person, a microphone, the GPU server |

Automated tests cannot judge real microphones, echo or accents; the real-voice checklist is required before calling a release final.

---

## 🤖 For AI agents

There is no `AGENTS.md` yet. Until there is, these rules apply:

1. **Never merge and never force-push.** Open or update a branch; the owner merges.
2. **Run the gate first:** build, commit the rebuilt `lib/`, run `npm test` and `npm run typecheck`.
3. **Approvals stay on screen.** Do not add any path that approves, denies or answers an on-screen prompt from speech.
4. **No new outbound host by default.** Remote calls go through the `allowedHosts` check.
5. **No secrets, customer data or internal addresses** in code, docs, tests or commits.

---

## 🛣️ Status and roadmap

| Area | Status |
|---|---|
| Upstream voice mode (streaming dictation, read-aloud, barge-in) | done (upstream) |
| Maya patch stages A–F (allowlist, voice policy, audit log, router, streaming TTS, presets, HTTPS for phones) | built; several items wait for a human check, see the [progress log](docs/maya-progress.md) |
| DGX call UI (orb, call controls, mute, centred dock, captions, every utterance to the agent) | done, used on a live install |
| Real-voice validation (speaker enrolment, phone test, 1-hour wake-word test) | in progress |
| Voice tab in the session panel, merging cut sentences, approval-mode warning | planned |
| Voice detection on the GPU server instead of the dsh host | planned |
| Upstream pull requests for the generic parts | planned |

---

## 👥 Ownership

| | |
|---|---|
| Owner | [@Ayushprtp](https://github.com/Ayushprtp) |
| Upstream | [qishuilalala/dsh-voice-mode](https://github.com/qishuilalala/dsh-voice-mode) |
| Reviewer / Slack | not set yet; ask the owner |
| CODEOWNERS | none yet |

---

## 📄 Licence

MIT, see [LICENSE](LICENSE). Upstream copyright: dsh-voice-mode contributors. Third-party components: [THIRD_PARTY_NOTICES.md](plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md) and [NOTICE](NOTICE).

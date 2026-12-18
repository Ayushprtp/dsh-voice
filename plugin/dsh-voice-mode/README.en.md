# dsh-voice-mode

[![npm version](https://img.shields.io/npm/v/dsh-voice-mode?style=flat-square&color=cb3837)](https://www.npmjs.com/package/dsh-voice-mode)
[![npm downloads](https://img.shields.io/npm/dm/dsh-voice-mode?style=flat-square&color=blue)](https://www.npmjs.com/package/dsh-voice-mode)
[![Plugin Security Scan](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml)
[![CI](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/qishuilalala/dsh-voice-mode?style=flat-square)](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE)

Full-duplex voice conversation plugin for **DeepSeek Harness (DSH)** across Web and official Desktop: local host-side streaming speech recognition (ASR / STT) into an editable draft, sentence-by-sentence TTS read-aloud with live captions, and instant voice or keyboard barge-in. No extra speech-service API key is required on the default path; the host LLM uses its own configured model and billing.

[简体中文](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/README.md) · **English** · [Changelog](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CHANGELOG.md) · [Compatibility Contract](https://github.com/qishuilalala/dsh-voice-mode/blob/main/docs/compat-contract.md)

![dsh-voice-mode full-duplex voice conversation](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/assets/hero-banner.png)

---

## Key Capabilities

- **Host-side streaming speech recognition (ASR / STT)**: runs `zipformer2` streaming recognition and optional `SenseVoice` finalization (punctuation + inverse text normalization) locally via `sherpa-onnx`. Words stream into the composer draft as you speak, split after ~1.5 s of silence, and auto-send after ~1.2 s more quiet (or stay in the draft as dictation when auto-send is off).
- **Three interaction modes**: **Continuous listening (`toggle`)**, **Push-to-talk (`hold`, via pointer/touch on the mic button or holding `Ctrl` / macOS `⌃ Control`)**, and **One-shot (`once`)** — switchable live from Settings, right-click menu, or touch `⋯` menu.
- **Five read-aloud TTS engines**: Microsoft Edge online TTS by default; fully offline local Chinese `vits` and bilingual zh+en `kokoro` (103 voices); 7 built-in OpenAI-compatible online presets (with independent per-preset API keys) plus custom endpoints; and Xiaomi MiMo TTS — with automatic 30-second local fallback on remote timeout or failure.
- **Live caption overlay & compact button UI**: bottom-right caption overlay with 4 font-size tiers, 3 width tiers, mobile safe-area inset handling, and recent 8-sentence history; turning off both the status bar and captions folds all voice indicators, timers, and error badges onto the single mic button.
- **True barge-in & backchannel yielding**: speaking during playback cancels queued audio and the running turn while salvaging the 250 ms pre-onset speech buffer so initial syllables are not swallowed; short backchannels (`right`, `嗯`, `对`) pause playback for 1.5 s instead of aborting the reply; loudspeaker setups without native echo cancellation automatically degrade to hold-to-interrupt.
- **Editable post-ASR replacements & wake word**: maintain custom post-recognition replacement rules with hit counters right inside the Settings panel, with optional pre-send LLM typo correction and standby wake-word activation.

![Real recording: streaming transcription → pause auto-send → sentence read-aloud with live captions](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-voice-flow.gif)

![Compact UI: all voice states folded into the mic button](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-compact-ui.gif)

---

## Installation & Quick Start

**Requirements**: DeepSeek Harness `>=0.1.1-rc.2 <0.4.0-0` (verified across client injection anchors, dual host/client typechecks, and isolated runtime smoke tests from `0.1.1-rc.2` through `0.3.0-rc.4`; dsh 0.3.x itself requires Node 24+), Node.js `>=18.0.0`, and a modern browser supporting `getUserMedia` + Web Audio (Chrome / Edge / Firefox / Safari 16+) or the official DSH Desktop app.

```sh
# Option 1: Install from npm (recommended; replace "web" with your target profile if needed)
dsh plugin --profile web add dsh-voice-mode

# Equivalent via npx when the dsh CLI is not installed globally:
npx -y @deepseek-ai/dsh plugin --profile web add dsh-voice-mode

# Option 2: Build and install from source (Node.js 22.18+ on the 22.x line and pnpm 11)
git clone https://github.com/qishuilalala/dsh-voice-mode.git
cd dsh-voice-mode/plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run build
dsh plugin --profile web add .
```

Restart the DSH host process after installing or updating the bundle. On first entry into voice mode, the plugin lazily downloads the local recognition models (~160 MB streaming model + optional ~228 MB SenseVoice model, with `.part` resume and live progress in the status bar; users in mainland China can set `modelHost` to `https://hf-mirror.com`, or pre-download via `npm run prefetch` inside the package directory).

---

## Gestures & Shortcuts (Windows / Linux vs macOS)

| Action | Windows / Linux | macOS | Behaviour |
| --- | --- | --- | --- |
| Enter / exit voice mode | `Ctrl+Shift+V` | `⌃ Control + ⇧ Shift + V` | App-wide toggle (uses `Control` on macOS by default, not `⌘ Command`; customizable or clearable in Settings → Shortcuts) |
| Toggle from composer | `Alt+Enter` | `⌥ Option + Return` | Toggles voice mode while focused in the chat composer without inserting a newline; leaves `Ctrl/⌘ + Enter` intact for sending |
| Continuous listening (`toggle`) | Speak directly; hold `Ctrl` to send now | Speak directly; hold `⌃ Control` to send now | Splits into draft after ~1500 ms silence and auto-sends after ~1.2 s more quiet; hold `Ctrl` / `⌃ Control` ≥250 ms while speaking to send immediately on release |
| Push-to-talk (`hold`) — pointer/touch | Hold the mic button, release to send | Hold the mic button, release to send | From idle, **hold the mic button directly to start recording**, release to send, and voice mode auto-exits once the reply finishes; swipe up or press `Esc` to cancel |
| Push-to-talk (`hold`) — keyboard | Hold `Ctrl` (≥220 ms) | Hold `⌃ Control` (≥220 ms) | While voice mode is active, hold `Ctrl` / `⌃ Control` to record continuously and release to send; `Esc`, window blur, or pressing another key combo cancels the segment |
| One-shot (`once`) | Speak one turn; auto-exits after reply | Speak one turn; auto-exits after reply | Turns off the mic after sending and exits once read-aloud finishes; holding mic or `Ctrl` / `⌃ Control` during playback interrupts and resumes listening |
| Interrupt / stop reading | Speak / hold `Ctrl` / `Esc` | Speak / hold `⌃ Control` / `Esc` | Under `auto`, speaking interrupts immediately; under `manual` (or `detect` without native AEC), hold mic or `Ctrl` / `⌃ Control` during playback; `Esc` stops reading, double-`Esc` exits |
| Quick settings menu | Right-click mic button (or Menu key) | Right-click / two-finger click mic | On touch devices, tap `⋯` next to the mic (or 450 ms idle long-press outside `hold` mode) to switch modes, read-aloud scope, captions, status bar, and auto-send |

---

## Settings Panel & Full 36-Key Reference

**Universal entry on every DSH version: Settings → Voice Mode**. Secondary entry points by host version:

- `dsh <= 0.1.5`: Settings → Plugins → Plugin config → Voice Mode
- `dsh >= 0.1.6-alpha`: Left sidebar **Plugins** → installed `dsh-voice-mode` → "Voice Mode" card on its detail page (on `0.1.7+`, values persist in `$DSH_HOME/voice-mode.settings.json` with `0600` permissions; to reset to defaults, replace its content with `{}` rather than deleting the file)

![Redesigned 4-tab Settings Panel](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/settings-panel.png)

### Settings Reference (36 Keys)

| Key | Default | Description |
| --- | --- | --- |
| `ttsEngine` | `edge` | Read-aloud engine: `edge` Microsoft online (default) / `vits` local Chinese / `kokoro` local zh+en / `openai` OpenAI-compatible server / `mimo` Xiaomi MiMo; **applies live** |
| `kokoroModel` | `int8` | Kokoro model precision: `int8` (default, ~109 MB, CPU-friendly) / `fp32` (~311 MB, higher fidelity); shares 103 voices; **applies live** |
| `voice` | per engine | Voice id: 5 VITS speakers; 103 Kokoro voices (dropdown + ◀▶ stepper, popular male voices `62/68/75/76` pinned); 322 Edge voices; inline "Preview" button synthesizes a sample live; **applies live** |
| `rate` | `1.1` | Playback speed multiplier (`0.5` slow – `2.0` fast); **applies live** |
| `interruptLevel` | `0` | Barge-in sensitivity (host VAD frame count + echo gate): `0` high threshold (3 frames) / `1` medium (2 frames) / `2` low (1 frame) |
| `bargeInMode` | `detect` | Barge-in mode: `detect` probes native browser echo cancellation (falls back to hold-to-interrupt during playback when inactive) / `auto` speak-to-interrupt (headphones) / `manual` hold mic or `Ctrl` to interrupt (loudspeakers) |
| `echoGateDb` | `6` | Fallback echo-gate threshold (`3`–`12` dB) used only when native AEC is unavailable |
| `silenceMs` | `1500` | Silence duration in milliseconds (`500`–`30000`) that ends a spoken sentence |
| `idleTimeoutMinutes` | `5` | Minutes of inactivity before auto-exiting voice mode (`1`–`120`; playback and running turns renew activity, capped at 2 hours) |
| `modelHost` | empty (official) | Model download mirror override (e.g. `https://hf-mirror.com` for mainland China); applies on the next download attempt |
| `autoSend` | `true` | Auto-send after silence (consecutive segments join into one message); when off, transcripts stay in the draft (holding `Ctrl` or releasing in `hold` still sends); **applies live** |
| `autoResume` | `false` | Automatically re-enter voice mode when switching back to your last active voice session (off by default) |
| `mode` | `toggle` | Interaction mode: `toggle` continuous listening / `hold` push-to-talk / `once` single turn then auto-exit; **applies live** |
| `readAloud` | `voice` | Read-aloud scope: `voice` only in voice mode / `always` all replies in the visible session (including typed prompts) / `off` never; **applies live** |
| `showStatusBar` | `true` | Show the voice status bar above the composer; when off, indicators fold onto the mic button; **applies live** |
| `showCaptions` | `true` | Show the floating live caption overlay during playback; **applies live** |
| `shortcut` | `Ctrl+Shift+V` | App-wide shortcut to enter/exit voice mode (modifier + letter/digit/Enter/Space/Tab; supports live recording in Settings, empty = disabled); **applies live** |
| `composerShortcut` | `Alt+Enter` | Shortcut to toggle voice mode while focused in the composer (`Option+Return` on macOS, no newline inserted, empty = disabled); **applies live** |
| `wakeWord` | empty (off) | Standby wake word (e.g. `你好小D`, 3–4 chars recommended): active in `toggle` standby only, can be spoken continuously with the command (prefix stripped), resets to standby after each utterance or barge-in |
| `toolBeep` | `false` | Play a short subtle beep when the agent invokes a tool (off by default) |
| `spokenFormat` | `true` | Inject a spoken-style prompt ("short natural sentences, no Markdown formatting") into active voice-mode replies only; **applies live** |
| `senseVoice` | `true` | Re-transcribe finalized segments with SenseVoice for punctuation and ITN (disabling saves ~228 MB of model downloads and uses streaming zipformer only) |
| `senseITN` | `true` | SenseVoice inverse text normalization (normalizes spoken numbers, dates, and currencies) |
| `openaiPreset` | empty (manual) | Built-in online TTS preset: `siliconflow-cosyvoice2` / `siliconflow-fish` / `openrouter-openai` / `openai-official` / `groq-playai` / `selfhosted-kokoro` / `selfhosted-vllm` (or `custom`); **applies live** |
| `openaiBaseUrl` | empty (preset/config) | Online TTS base URL override (priority: settings panel > preset > bundle config); **applies live** |
| `openaiModel` | empty (preset/config) | Online TTS model override (same priority as `openaiBaseUrl`); **applies live** |
| `openaiApiKey` | empty (config fallback) | Global fallback API key for OpenAI-compatible TTS (`0600` host-only storage, never returned to the browser); **applies live** |
| `openaiApiKeys` | `{}` | Per-preset API key map (`{presetId: key}` stored host-side; switching presets automatically switches keys without 401 mismatches; API exposes booleans only); **applies live** |
| `mimoApiKey` | empty (config fallback) | Dedicated Xiaomi MiMo API key (`api-key` header, isolated from OpenAI keys, host-only `0600` storage); **applies live** |
| `asrReplacements` | `[]` | Post-ASR replacement rules `[{from:[misheard], to:target}]` (up to 200 rules / 12 KB, rewrites partials and finals with hit counters); **applies live** |
| `captionFontSize` | `0` | Caption font-size tier: `0`=12px / `1`=14px / `2`=18px / `3`=24px |
| `captionMaxWidth` | `1` | Caption max-width tier: `0`=50vw / `1`=70vw / `2`=90vw |
| `backchannelYield` | `true` | Backchannel yielding: short acknowledgements during playback pause TTS briefly instead of triggering a hard barge-in |
| `yieldMs` | `1500` | Backchannel yield window in milliseconds (`500`–`3000`) before playback resumes automatically |
| `bargeInSalvage` | `true` | Barge-in speech salvage: merges 250 ms pre-onset audio from the playback ring buffer into the new ASR segment so initial words are preserved |
| `llmCorrect` | `false` | Optional pre-send LLM pass to fix homophones/typos/punctuation using the host's configured model (falls back to raw transcript on error or timeout) |
| `remoteAsrBaseUrl` | follows `remoteAsr.baseUrl` | Maya: remote ASR endpoint (http(s) only, no user:password); empty = remote ASR off; check it with "Test connection"; **applies live** |
| `remoteAsrModel` | follows `remoteAsr.model` | Maya: model name sent to the ASR server; **applies live** |
| `remoteAsrLanguage` | follows `remoteAsr.language` | Maya: language hint (e.g. `hi`), empty = server default; **applies live** |
| `remoteAsrApiKey` | empty (config fallback) | Maya: remote ASR Bearer key (`0600` host-only storage, never returned to the browser); **applies live** |
| `remoteAsrTimeoutMs` | follows `remoteAsr.timeoutMs` | Maya: per-segment timeout (`1000`–`60000` ms); **applies live** |
| `remoteAsrOnFailure` | follows `remoteAsr.onFailure` | Maya: on failure `drop` the sentence / `local` use the built-in recogniser text; **applies live** |
| `remoteAsrHidePartials` | follows `remoteAsr.hidePartials` | Maya: hide the built-in live partials; **applies live** |
| `remoteAsrFailureNotice` | follows `remoteAsr.failureNotice` | Maya: spoken once per failure streak (empty = status bar only); **applies live** |

**Four effect-timing tiers**: ① **Immediate** (shortcuts, interaction mode, read-aloud scope, auto-send, caption/status-bar toggles, TTS engine/preset/keys/voice/rate, replacement rules, spoken-format prompt, model mirror) ② **Next recognition** (SenseVoice finalization, ITN) ③ **Next utterance** (silence threshold) ④ **Next voice-mode entry** (barge-in sensitivity/mode, echo gate, auto-resume, wake word, tool beep, caption dimensions, yielding/salvage, LLM correction, idle timeout). Pending changes display a banner at the top of the settings card showing their **current effective values**.

### Local Voices & Common Edge Voices

> **Official Desktop (Electron) note**: Electron's V8 sandbox disallows external native buffers used by Kokoro's addon, so the plugin automatically spawns a system Node.js (`>=18` on `PATH`, or pointed to by `DSHVM_NODE`) for local `kokoro`. If standalone Node.js is not installed, use `edge` or pure-WASM local `vits`.

- **Local VITS (Chinese, 5 speakers)**: `suyingxue`, `gunian`, `fushiyu`, `bingjiao`, `bazong`
- **Local Kokoro (zh+en bilingual, 103 voices)**: pinned male voices `62`, `68`, `75`, `76`; common Mandarin female voices `48` (`zf_xiaobei`), `49` (`zf_xiaoni`), `50` (`zf_xiaoxiao`), `51` (`zf_xiaoyi`)
- **Common Edge ShortNames** (run `node scripts/list-voices.mjs` in the package directory to list all 322 voices):

| Edge ShortName | Description |
| --- | --- |
| `zh-CN-XiaoxiaoNeural` | Xiaoxiao · Mandarin Female (default) |
| `zh-CN-XiaoyiNeural` | Xiaoyi · Mandarin Female |
| `zh-CN-YunxiNeural` | Yunxi · Mandarin Male |
| `zh-CN-YunjianNeural` | Yunjian · Mandarin Male |
| `zh-CN-YunyangNeural` | Yunyang · Mandarin Male |
| `zh-CN-liaoning-XiaobeiNeural` | Xiaobei · Northeastern Mandarin Female |
| `zh-HK-HiuMaanNeural` | HiuMaan · Cantonese Female |
| `zh-TW-HsiaoYuNeural` | HsiaoYu · Taiwanese Mandarin Female |
| `en-US-AriaNeural` | Aria · English Female |
| `en-US-GuyNeural` | Guy · English Male |

---

## Advanced YAML Configuration (`settings.yaml` / `cordis.patch.yml`)

In addition to configuring everything in the GUI Settings panel, you can seed defaults in your host configuration (`enabled`, `cacheDir`, and `allowLan` are host-config-only; runtime settings prioritize the GUI Settings file):

### OpenAI-Compatible TTS (`ttsEngine: openai`)

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    enabled: true
    ttsEngine: openai
    voice: vivian
    openaiTts:
      baseUrl: http://127.0.0.1:8091/v1
      apiKey: ''
      apiKeys:
        siliconflow-cosyvoice2: ''
        openrouter-openai: ''
        openai-official: ''
      model: Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice
      voice: vivian
      responseFormat: mp3
      timeoutMs: 8000
      fallback: kokoro
      fallbackVoice: zf_xiaobei
      instructions: ''
```

### Xiaomi MiMo TTS (`ttsEngine: mimo`)

Xiaomi MiMo uses `POST /v1/chat/completions` audio output with an `api-key` header and keeps its credential strictly isolated from `openaiTts` (official docs: <https://mimo.mi.com>):

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    ttsEngine: mimo
    voice: 冰糖
    mimoTts:
      apiKey: ''
      baseUrl: https://api.xiaomimimo.com/v1
      model: mimo-v2.5-tts
      voice: mimo_default
      instructions: ''
      responseFormat: wav
      timeoutMs: 8000
      fallback: kokoro
      fallbackVoice: zf_xiaobei
```

### Remote ASR (Maya) & Spoken Progress (`remoteAsr`, `progressSpeech`)

Maya patch. Use an OpenAI-compatible speech-to-text server (e.g. Maya Transcribe, which handles Hindi, Hinglish and English) for the final transcript, and hear short progress lines while the agent runs tools. With `remoteAsr.baseUrl` empty, the plugin behaves exactly like upstream.

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    senseVoice: false            # the remote ASR does the final transcript
    remoteAsr:
      baseUrl: http://<your-asr-host>:8201/v1
      model: maya-transcribe
      language: ''               # optional hint, e.g. hi
      hidePartials: true         # the built-in live preview only knows zh/en
      timeoutMs: 15000
      onFailure: drop            # drop | local
      failureNotice: 'Speech recognition is unavailable right now.'
      partialIntervalMs: 0       # e.g. 1500 = live Hindi preview caption while speaking (0 = off)
    progressSpeech:
      enabled: auto              # auto = on when remoteAsr is set
      language: auto             # auto | hinglish | en (also used by attentionSpeech)
      stillAfterMs: 20000
      minGapMs: 6000
      maxPerTurn: 6
      labels: { splitwise: Splitwise check }
    attentionSpeech:
      enabled: auto
    spokenStyle:
      enabled: auto              # auto = on when remoteAsr is set
      hindiScript: roman         # roman | devanagari
    asrReplacementPresets: [team-zappian]
```

| Key | Default | Meaning |
|---|---|---|
| `remoteAsr.baseUrl` | `''` | Server base URL. Each finished sentence is POSTed as 16 kHz WAV to `{baseUrl}/audio/transcriptions`. Empty = built-in SenseVoice (no change). http(s) only; redirects are refused. |
| `remoteAsr.onFailure` | `drop` | When the server fails or times out: `drop` discards the sentence (nothing is sent to the agent), shows "Maya ASR unavailable" in the status bar and speaks `failureNotice` once per failure streak. `local` uses the built-in recogniser text, which only knows Chinese/English. |
| `remoteAsr.hidePartials` | `true` | Hide the built-in zh/en live preview; only the remote final text is shown and sent. |
| `remoteAsr.partialIntervalMs` | `0` (off) | Live text while speaking: about every N ms (minimum 500) the sentence-so-far is sent to the server and the result is shown as a **preview caption** in the status bar. Only the final text goes to the draft or the agent; a preview is never sent. No preview for speech under ~0.8 s, at most one preview request at a time, none while the final is in flight. A final, barge-in or reset cancels it; preview errors are silent (no notice, no effect on the final). Each preview is one more request to the server, so keep the interval at 1000 ms or more on a shared server. |
| `attentionSpeech.*` | `auto` | When the agent waits on an **on-screen** approval (`approvalTemplate`, `{tool}` = tool) or asks a question (`questionTemplate`), speak one line and pause the still-working timer. Voice **never** approves or denies: say "yes" on screen. |
| `progressSpeech.*` | `auto` | Speak a short line when a tool starts and once more after `stillAfterMs` if it is still running. Trivial tools (`silentTools`) stay quiet. Cleared on the next step, turn end, error and barge-in. |

An empty or whitespace-only result counts as "no speech", not an error. Barge-in cancels an in-flight request without counting a failure. **Privacy:** with `remoteAsr` set, your audio leaves the machine and goes to `baseUrl`. Use a server you control (LAN), and keep `allowLan` in mind for the plugin's own HTTP routes.

**Settings panel (P0-3).** Settings → Voice Mode → Advanced → "Remote speech recognition (Maya)" exposes the same fields (`remoteAsrBaseUrl`, `remoteAsrModel`, `remoteAsrLanguage`, `remoteAsrApiKey`, `remoteAsrTimeoutMs`, `remoteAsrOnFailure`, `remoteAsrHidePartials`, `remoteAsrFailureNotice`). The panel shows the effective value: the YAML `remoteAsr` block is the baseline and a panel change wins and applies live (no restart). Clearing the URL in the panel turns remote ASR off even if the YAML sets one. The key is stored like `openaiApiKey`: host-only `0600` settings file, never returned by `GET /voice-mode/settings` or `/config` (only `keys.remoteAsrApiKey: true/false`), clear it with the "Clear" button (`clearSecrets: ["remoteAsrApiKey"]`); an empty panel key falls back to `remoteAsr.apiKey`. The URL is checked in the form and again on the host (http(s) only, no user:password; invalid values get HTTP 400).

**Test connection.** The button calls `POST /voice-mode/remote-asr/test`. The host sends 0.5 s of silence as WAV to the **saved** endpoint and answers `{ ok, ms, status, error? }` (`error` is one of `not_configured`, `invalid_url`, `http_error`, `timeout`, `refused`, `redirect`, `network`, `bad_response`). The route takes no URL or key from the browser, never returns the key, refuses redirects, and has the same guards as the other `/voice-mode/*` routes (loopback unless `allowLan`, same-origin, 10 tests per minute).

**LAN use and `allowLan`.** The ASR request is made by the host process, so a LAN endpoint such as `http://192.168.0.10:8201/v1` works with the default `allowLan: false`. `allowLan` only controls which machines may open the plugin's own HTTP routes (the voice UI); it does not limit where the host sends audio. Settings writes stay loopback-only even with `allowLan: true`.

**Latency measurement (P1-5).** Turn on the developer telemetry flag (browser console: `localStorage.setItem('dsh-voice-mode.telemetry', '1')`, then reload). For every voice turn the plugin then measures: end of speech → final transcript (split into end of speech → final upload, and the remote ASR request time measured on the host), final transcript → first agent token, and first token → first audio actually played. Each turn is tagged `hi` (Devanagari or Hinglish) or `en`. The status bar shows the rolling p50/p95 of the last 200 turns against the targets (final transcript under 0.6 s, first audio under 1.5 s); "Copy diagnostics" adds every stage split by language. `GET /voice-mode/latency` returns the same summary as JSON (same guards as the other routes: loopback unless `allowLan`, same origin, rate limit); the host also logs one line per turn. Only durations and the language tag are stored, never the transcript. With the flag off the browser sends nothing new. Synthetic baseline against the Maya services: `docs/maya-latency-baseline.md` (script `scripts/bench-maya-latency.mjs`).

**Status questions (`statusSpeech`, P2-9).** While the agent is working, ask a short status question such as "status?", "kya hua", "kitna hua", "kahan tak pahuncha", "abhi kya chal raha hai", "what are you doing" or "how long". The plugin answers from the progress state (current tool, time so far, tools done), for example "Abhi splitwise groups stats chal raha hai. 42 second ho gaye, 1 tool ho chuke.", and does **not** send the question to the agent, so the turn is not interrupted. Only short utterances match: every word must be a status phrase (`phrases`) or a filler (`fillers`), and at most `maxWords` words. "fix the status bar" or "update the status page" go to the agent as usual. The browser asks the host (`POST /status-query`) only when the host reports the feature as on; if no turn is running, read-aloud is off or the check fails, the text is sent normally. On-screen approvals and questions are never answered.

```yaml
    statusSpeech:
      enabled: auto              # auto = on when remoteAsr is set
      maxWords: 7
      language: auto             # auto | hinglish | english (auto = from the question)
      useTalker: false           # optional one-sentence LLM summary of the latest tool results
    talker:                      # used only by features with useTalker: true
      baseUrl: ''                # empty = dsh llm service (agent default model)
      # baseUrl: http://<lan-llm-host>:8091/v1
      model: ''                  # e.g. qwen4-35b-a3b
      maxTokens: 60
      timeoutMs: 2500            # slower = the template is spoken instead
      reasoningOff: true         # sends reasoning_effort "off"
```

| Key | Default | Meaning |
|---|---|---|
| `statusSpeech.enabled` | `auto` | `auto` = on only when `remoteAsr.baseUrl` is set. Off = no extra request, upstream behaviour. |
| `statusSpeech.phrases` / `fillers` / `maxWords` | built-in lists, `7` | The matcher. English, Hinglish and Devanagari phrases are included. |
| `statusSpeech.hinglish` / `english` | templates | `busy` (a tool is running) and `thinking`; placeholders `{tool}` `{elapsed}` `{done}` `{steps}`. |
| `statusSpeech.useTalker` | `false` | Ask the talker for one spoken sentence about the latest tool results; on timeout or error the template is spoken. |
| `talker.*` | off | Empty `baseUrl` uses dsh's own llm service. A set `baseUrl` calls an OpenAI-compatible `/chat/completions` (key stays on the host; text is passed through secret redaction first). |

**Outcome line for long turns (`turnSummary`, P2-10).** When a long turn ends (at least `minDurationMs`, default 20 s, or at least `minTools` tools, default 3), one short line is spoken **before** the answer is read, for example "Ho gaya: 3 tools chale, 42 second laga." or "Done: 3 tools ran in 42 seconds." The full answer is read normally right after it. Short turns get no line. Language `auto` follows your last message (Devanagari or Hinglish words → Hinglish). How the order is kept: once a turn is long, the first answer sentences of a step are held for up to `holdMs` (default 2 s). If that step then calls a tool, the held sentences are spoken unchanged and no line is added; if the step ends, or the hold time runs out, the line is spoken first and then the sentences in their original order. Barge-in drops the held sentences. With `useTalker: true` the line comes from the talker (template on timeout), and the turn-end signal waits until the line and the held sentences are queued.

```yaml
    turnSummary:
      enabled: auto              # auto = on when remoteAsr is set
      minDurationMs: 20000       # long turn = this long (0 = ignore) ...
      minTools: 3                # ... or this many tools (0 = ignore)
      holdMs: 2000
      language: auto             # auto | hinglish | english
      hinglish: { tools: 'Ho gaya: {tools} chale, {elapsed} laga.', noTools: 'Ho gaya, {elapsed} laga.' }
      english:  { tools: 'Done: {tools} ran in {elapsed}.', noTools: 'Done after {elapsed}.' }
      useTalker: false
```

**Voice router and talker (`voiceRouter`, Maya C1–C4, E4).** Every final voice transcript is routed before it is sent. Rules come first and need no LLM: **control** words in English, Hindi and Hinglish (`stop` / `ruko` / `bas` / `chup` → stop reading; `repeat` / `dobara bolo` / `phir se bolo` → repeat the last spoken line; `slower` / `dheere` and `faster` / `tez` → change the speaking rate where the voice supports it — Maya voices cannot, and the plugin says so; `louder` / `zor se` and `quieter` / `dheere bolo` → playback volume in the browser; `new session` / `naya session`; `switch to <name> session` / `<name> session pe jao`; `tell <name> session …` / `<name> session ko bolo …`), then **status** questions (`statusSpeech`). A control phrase only matches when the whole utterance is that phrase plus filler words, so "stop the server" is a normal task. Anything else that is **risky** (delete, deploy, push, send, pay, transfer, rm, drop … in English, Hindi and Hinglish, plus `riskyWords`) always goes to the agent. Only then, if `talker.baseUrl` is set, the talker LLM picks `chat`, `task` or `detail` as strict JSON within `routeTimeoutMs` (default 800 ms). A timeout, a parse error, confidence below `minConfidence` or no talker → **task** (the normal path: prompt when idle, steer when running). `chat` (small talk, thanks, a simple question about what was already said) is answered by the talker in one short sentence (≤ 60 tokens, ≤ 2.5 s, read-only context: the last `contextTurns` lines and redacted recent tool results; no tools) and the agent is **not** woken; barge-in aborts it; on failure a fixed line is spoken. While an approval or question is on screen, nothing is answered by voice: every utterance takes the normal path and the approval stays on screen. Session commands use dsh's public session services and never guess: one clear title match acts at once; several or none show an on-screen picker; a risky message for another session asks for an on-screen confirm; archived and subagent sessions are refused. The router LLM is only called with an explicit `talker.baseUrl` (never through dsh's own llm service), and one 1-token call primes its prompt when voice mode starts. `progressSpeech.useTalker: true` (off by default) adds a talker one-liner about what a tool just found, within the same `minGapMs`/`maxPerTurn` budget and never once the answer has started. The `eval-router` script measures the wrong-route rate on the 62-item labelled router set (stub by default, `--live` against the talker); see docs/maya-integration.md section 8.

```yaml
    voiceRouter:
      enabled: auto              # auto = on when remoteAsr is set; false = upstream path, no request
      llm: true                  # needs talker.baseUrl; false = rules only
      minConfidence: 0.7
      routeTimeoutMs: 800
      llmMaxWords: 30            # longer utterances go straight to the agent
      contextTurns: 6
      controlWords: {}           # extra phrases, e.g. { stop: ['thehro'] }
      riskyWords: []             # extra risky words
    talker: { baseUrl: http://<maya-host>:8091/v1, model: qwen4-35b-a3b }
    progressSpeech: { useTalker: false }
```

#### Language of spoken lines, spoken style and team vocabulary (Maya P0-4, P1-8)

| Key | Default | Meaning |
|---|---|---|
| `progressSpeech.language` | `auto` | Language of the progress **and** attention lines. `hinglish` and `en` are fixed. `auto` follows the user's last **final** transcript in that session: Devanagari or common Hinglish words (`haan`, `karo`, `batao`, `kya` …) give Hinglish, anything else English; before the first final it is Hinglish. English lines: "One moment, running {tool}.", "Still working on {tool}.", "Approval needed on screen: {tool}.", "There is a question on screen, please answer it there." |
| `progressSpeech.*Template`, `attentionSpeech.*Template` | shipped Hinglish | Set your own text to override the language choice. A value equal to a shipped template counts as "not set". |
| `spokenStyle.enabled` | `auto` | Adds spoken-style rules to the voice prompt: reply in the user's language, say numbers the way people speak them, never read out code, commands, URLs or tables. `auto` = only when `remoteAsr` is set; `true` = always. When off, the prompt is identical to upstream. |
| `spokenStyle.hindiScript` | `roman` | Script for Hindi words in replies: `roman` (for voices that read Roman text) or `devanagari`. |
| `asrReplacementPresets` (config) | `[]` | Named replacement presets merged **after** `asrReplacements`. `team-zappian` fixes Zappian, ClickGo, zp2trk, Splitwise, LiveKit, Qwen, Maya, and the observed mishearings "paper lead" → "pay per lead" and "paper call" → "pay per call". Since B1 it also fixes what Maya Transcribe returned in the Hinglish evaluation: "cligo"/"clickto" → ClickGo, "zp to" → zp2trk, "post back"/"post bag(s)" → postback(s), split sub IDs ("s 2", "s एक", "एस 3", "s two" → s1–s7; "s one" is left out because it would also hit the word "sone") and "यूआर l" → URL. Note that a preset spelling also matches without its spaces ("post back" hits "postback"). Your own rules win: a preset spelling that is also in your table is dropped, and preset rules that would exceed the 12,000-byte table limit are skipped. Config only (not in the Settings panel). |

Hinglish cannot be pronounced by a Chinese voice. With `auto`, lines that would be Hinglish are spoken in English when the engine is Edge or Kokoro with a Chinese voice. **Settings → Voice** shows a warning under the voice when spoken lines are active, the language is `hinglish` or `auto`, and the voice is a Chinese Edge/Kokoro voice: pick an English or Hindi voice (e.g. `en-IN-…`, `hi-IN-…`) or set `language: en`.

#### Voice prompt confirm, read-back and voice log (Maya A2, A3, A5)

Rule: **voice never approves, sends a risky command or answers an on-screen question by itself.** Before a voice prompt is auto-sent, the browser asks the host (`POST /voice-mode/voice-policy`). The host decides; only a click sends.

- **Risky prompt (A2).** Delete, remove, deploy, push, send, email, pay, payment, transfer, refund, rm, drop, truncate, merge, force, reset, revert, revoke, publish, release, approve, upload, share, kill, and the Hinglish / Hindi forms (hatao, mita do, bhej do, bhugtan, uda do, मिटा दो, हटाओ, भेज दो, भुगतान…). Matching is whole word or word stem; when unsure, the prompt counts as risky. In `strict` mode the prompt is **not sent**: the voice status bar shows a card with **Send / Edit / Cancel**, and the plugin says "Screen pe confirm karo" ("Please confirm on screen" if you spoke English). Saying "haan", "yes" or "send" while the card is open does not send: the words are added to the draft and stay held.
- **Read-back (A3).** A prompt longer than `readBack.minWords` words (or a risky one) gets one spoken line, "Aap keh rahe ho: <first 12 words>…" / "You said: …", and the same card. Short safe prompts are sent as before. With the public Edge voice the plugin does not quote your words, it only asks you to check the screen.
- **Voice log (A5).** One JSONL file per day in `<profile home>/voice-audit/` (directory 0700, files 0600). Each line: time, session, heard text, sent text, action (`sent`, `held`, `confirmed`, `edited`, `dropped`, `status-answered`), policy decision. Text passes through `redactSecrets`. **No audio is stored.** Files older than `retentionDays` are deleted on start and daily. Read it in **Settings → Voice → Voice log** or `GET /voice-mode/voice-audit?days=N`.
- If the host check fails or is rate-limited, the card is shown (fail closed).

| Key | Default | Meaning |
|---|---|---|
| `voicePolicy.mode` | `auto` | `strict` = hold risky prompts for an on-screen Send; `standard` = never hold (logged only); `off`; `auto` = `strict` when remote ASR is configured, otherwise off. |
| `voicePolicy.riskyPatterns` | `[]` | Extra patterns: `word`, `stem*` or a phrase (`pause all`). Added to the built-in list. |
| `voicePolicy.safeTools` | `[]` | Phrases or tool / command names never counted as risky (for example `send test event`). Built in: `drop-down`, `dropdown`, `push notification`, `push to talk`, `post request`, `git status`, `git diff`, `git log`. |
| `readBack.enabled` | `auto` | `true` / `false` / `auto` (= with remote ASR). |
| `readBack.minWords` | `25` | Prompts with more words than this are read back. |
| `readBack.maxSpokenWords` | `12` | Words of the prompt spoken back. |
| `voiceAudit.enabled` | `auto` | `true` / `false` / `auto` (= with remote ASR). |
| `voiceAudit.retentionDays` | `14` | Days of log files kept. |

With remote ASR not configured and these keys at their defaults, nothing changes: no request, no card, no spoken line, no file. dsh permission presets and plan mode are not switched by the plugin (see `docs/maya-integration.md`).

### Streaming Maya TTS (`mayaTts`)

Maya patch P1-6. With `ttsEngine: openai` pointed at a Maya TTS server, set `mayaTts.stream: true` to stream every spoken sentence over Maya's `WS /v1/tts/stream`. The server sends 80 ms PCM frames while it synthesizes, and the client plays them as they arrive, so a sentence starts after ~50 ms instead of after the whole sentence (~1.85 s on `/audio/speech`, measured over 5 sentences on our server). With `stream: false` (the default) nothing changes: no socket, no new requests.

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    ttsEngine: openai
    openaiTts:
      baseUrl: http://<your-maya-host>:8202/v1
      model: maya
      voice: Nivedita
      responseFormat: wav
    mayaTts:
      stream: true
      wsUrl: ''                  # empty = derived from openaiTts.baseUrl (ws://<host>:8202/v1/tts/stream)
      language: ''               # optional hint, e.g. hi
      firstAudioTimeoutMs: 3000
      idleTimeoutMs: 3000
```

| Key | Default | Meaning |
|---|---|---|
| `mayaTts.stream` | `false` | Stream sentences over the WebSocket. Only used with `ttsEngine: openai`. |
| `mayaTts.wsUrl` | `''` | WebSocket URL. Empty = `openaiTts.baseUrl` (or the preset URL) with `http→ws`, `https→wss` and `/tts/stream` appended. |
| `mayaTts.language` | `''` | Language hint sent with each sentence. Empty = the server guesses from the script. |
| `mayaTts.firstAudioTimeoutMs` | `3000` | No audio within this time (connection included) = this sentence uses `/audio/speech`. |
| `mayaTts.idleTimeoutMs` | `3000` | Longest gap between frames once a sentence started. |

**Speed on Maya.** Maya's `/audio/speech` only accepts `speed` 1.0. When the server rejects `speed` with HTTP 400, the engine retries that sentence without it and stops sending `speed`, so the voice plays at normal speed instead of failing. The rate setting has no effect on Maya.

**Why this shape:** streaming is an option of the existing OpenAI-compatible engine, not a new engine kind. The URL, voice, key (`openaiTts.apiKey` / `apiKeys`, sent as a handshake header, host-only), presets, settings card and the local `fallback` chain are reused as they are, and the fallback for a failed stream is simply that engine's `/audio/speech` path.

Behaviour: one socket is opened when the engine starts and reused by all sessions (a new connection per sentence costs ~300 ms more). If the socket cannot open, the server sends an error, or no audio arrives in time, the sentence is synthesized through `/audio/speech` and the stream rests for 30 s. If the stream breaks after audio started, that sentence ends early (it is not read twice). Barge-in cancels the server context at once and drops every remaining frame (queue epoch + client reject line). Each segment is sent to the browser as a 24 kHz mono 16-bit WAV and scheduled back to back; the client also accepts raw `audio/pcm` chunks. The settings-card preview still uses `/audio/speech`. Needs Node 22+ (global `WebSocket`); older runtimes use `/audio/speech`.

### Outbound host allowlist (`allowedHosts`)

Maya patch A1. Every outbound request of the Maya patch is checked against `allowedHosts` before it is sent: remote ASR (final transcripts, live captions, **Test connection**), the Maya streaming TTS WebSocket and the talker. The OpenAI-compatible TTS engine is checked too, but **only** when remote ASR is configured or `allowedHosts` is non-empty, so upstream users of the cloud presets (OpenAI, OpenRouter, SiliconFlow, Groq, MiMo-style endpoints) see no change.

### Voice WebSocket transport (`transport`)

Maya patch D1 ([ADR-0004](../../docs/adr/0004-realtime-transport-deferred.md)). Instead of an HTTP `POST /voice-mode/asr` every 100 ms plus an SSE stream, the page can use **one WebSocket per voice session** at `/voice-mode/ws`. The socket only carries the existing routes: every uplink message is one `/asr` request (same query string, 16-bit PCM instead of 32-bit float, so half the bytes), and every downlink frame is one event of the `/stream` SSE route with a sequence number. Rate limits, session checks, owner tab, focus, barge-in and every race guard are the same code as on HTTP. Control requests (`/toggle`, `/cancel`, `/config`, settings) stay on HTTP.

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    allowedHosts:
      - <maya-host>              # hostname, exact match (case-insensitive)
      - '*.office.lan'           # any subdomain of office.lan (not office.lan itself)
      - 100.64.0.0/10            # IPv4 / IPv6 address or CIDR, e.g. a Tailscale subnet route
```

| Key | Default | Meaning |
|---|---|---|
| `allowedHosts` (config only) | `[]` | Hosts the plugin may call. Empty = this machine only (127.0.0.0/8, `::1`, names that resolve only to loopback such as `localhost`). Not in the Settings panel and never returned to the browser. |

Rules: http/https/ws/wss only, no `user:password@` in the URL, redirects refused. A hostname is resolved **once**; a listed name may resolve to any address except the always-blocked ranges, and an unlisted name is allowed only if every address it resolves to is loopback or inside a listed IP/CIDR. Link-local and cloud metadata addresses (169.254.0.0/16, fe80::/10, 0.0.0.0/8, `::`, fd00:ec2::254, 100.100.100.200) are always blocked, even when listed. The connection is pinned to the checked IP (DNS-rebinding guard) while the Host header and TLS SNI keep the hostname.

**Upgrade note:** a remote ASR or Maya URL that is not on this machine now needs its host in `allowedHosts`. Until it is added, **Settings → Voice Mode → Remote speech recognition** shows `host_not_allowed` under the URL, **Test connection** reports it, and remote ASR fails closed (with `onFailure: drop` nothing is sent to the agent).

### Hinglish ASR evaluation (Maya B1/B2)

Developer tooling only; the plugin's runtime behaviour does not change. `test/fixtures/hinglish/` holds 66 short Maya-TTS clips (22 Hindi, 22 Hinglish, 22 English) with Zappian vocabulary and reference text. `node scripts/eval-asr.mjs --base-url http://<maya-host>:8201/v1 --model maya-transcribe --presets team-zappian` sends them through the same request the plugin makes and prints strict WER, transliteration-insensitive WER and CER per language, plus which team words were heard. `--baseline test/fixtures/hinglish/baseline.json` fails (exit 1) when WER gets worse by more than 2 points; `--stub identity|corrupt` runs offline for CI; `--rescore result.json` re-scores after a preset change without calling the server. The clips are TTS-generated: a real-voice set still has to be recorded (format in `test/fixtures/hinglish/real/README.md`). Baseline and normalisation rules: `docs/maya-asr-baseline.md` and `docs/maya-integration.md` in the repository. B2 adds `test/fixtures/hinglish-acoustic/` (18 small clips: a "matlab… campaign 15 ka payout" pause, barge-in, and backchannels "haan", "accha", "hmm", "ok", "theek hai") and `test/hinglish-acoustic.test.mjs`, which records today's gaps: a 2 s Hinglish hesitation pause ends the turn early, and a Hindi/Hinglish backchannel during speech counts as barge-in. Candidate rules (`src/hinglish-turn-cues.ts`) are tested but not wired in.

### Speaker verification (`speakerVerify`)

Maya patch A4. Only the enrolled owner's voice is sent. Useful in an open office, or when `allowLan` lets other devices reach the plugin.

```yaml
speakerVerify:
  enabled: true        # false (default) | true | 'auto' (only shows a suggestion in Settings when allowLan is on)
  threshold: 0.66      # cosine similarity needed to accept a segment (higher = stricter)
  minSegmentMs: 700    # shorter segments are dropped while verification is on
```

**Enrol.** Settings → Voice Mode → Advanced → "Speaker verification" → **Enrol my voice (3 × 5 s)**. Read the three sentences shown, at your normal distance from the microphone, in a quiet moment. The browser records with the same microphone settings as voice mode, sends the 16 kHz audio to the host once, and keeps nothing. The host computes three speaker embeddings, checks that they sound like one person, and stores only the averaged embedding and the three per-sample embeddings in `voice-mode.speaker.json` (mode `0600`, next to the settings file). Audio is never written to disk. **Re-enrol** replaces the voiceprint; **Delete voiceprint** removes the file. Enrol and delete only work from the computer that runs dsh (loopback, also when `allowLan` is on), so a device on the LAN cannot replace your voiceprint. The section is hidden unless `enabled` is `true`, `'auto'` with `allowLan` on, or a voiceprint already exists.

**What happens to each sentence.** When a segment ends, the host computes its embedding and compares it with yours **before** remote ASR or SenseVoice. Below `threshold`, or shorter than `minSegmentMs`, the segment is dropped: it is not transcribed and nothing is sent. The status bar shows "Voice not recognised" and one short spoken notice plays once per streak of dropped segments. If the model cannot load, segments are dropped too (fail-closed). While `enabled: true` but nobody is enrolled, segments pass as before and Settings says so.

**Model.** 3D-Speaker CAM++ (Chinese + English, 16 kHz, 192-dim, ~28 MB) from `csukuangfj/speaker-embedding-models`, pinned revision and SHA-256, fetched by the same downloader as the other models (Hugging Face allow-list, resumable, verified) into the model cache. It runs on the host CPU with sherpa-onnx-node: about 25 ms for a 3 s segment (p95, 2 threads, ARM). With `enabled` not `true` nothing is read or loaded.

**Accuracy.** On a proxy set of 8 Maya TTS voices (3 enrolment + 10 test sentences each, leave-one-out), threshold 0.66 gives owner accept 98.8 % and other-speaker reject 95.4 %. TTS voices are only a proxy: measure real people (target ≥ 95 % each) before you rely on it. If your own voice gets rejected, lower `threshold` a little (0.60); if colleagues get through, raise it (0.70). Fixtures: `test/fixtures/speaker/` (generator: `scripts/gen-speaker-fixtures.mjs`).

**Routes.** `GET /voice-mode/speaker/status` (state only, never embeddings; loopback unless `allowLan`), `POST /voice-mode/speaker/enroll` (`{ samples: [base64 Int16 PCM 16 kHz] × 3 }`, 2–8 s each) and `POST /voice-mode/speaker/delete` (both always loopback, same origin, 10 per minute, bounded body).

### Spoken numbers, dates and code (`speechNormalize`)

Maya patch D4. Just before a sentence is synthesized, numbers, money, dates, times, URLs and code names are rewritten the way people say them. The caption still shows the original text. Code blocks and tables are never read: the first one in an answer adds one line, "Code screen pe hai." / "The code is on screen." (or "Table …").

```yaml
    speechNormalize:
      enabled: auto      # auto = only when remoteAsr is set; true = always; false = off
      language: auto     # auto = language of each sentence (fallback: your last message); or hinglish / en
```

| Written | English | Hinglish |
|---|---|---|
| `₹1,50,000` | one lakh fifty thousand rupees | ek lakh pachaas hazaar rupaye |
| `$1,200,000` | one million two hundred thousand dollars | baarah lakh dollar |
| `₹2.5 lakh` · `12.5%` | two point five lakh rupees · twelve point five percent | dhaai lakh rupaye · saadhe baarah percent |
| `18/12/2026` · `2026-12-18` · `18 Dec` | eighteenth December twenty twenty-six | athaarah December do hazaar chhabbees |
| `14:30` · `2:30 PM` · `9:15` | two thirty PM · nine fifteen | dopahar dhaai baje · sava nau baje |
| `+91 98765 43210` · `OTP 482913` | plus nine one, nine eight seven six five, … (digit by digit) | same (English digits) |
| `10-20` · `21st` | ten to twenty · twenty-first | das se bees · ikkeesvaan |
| `https://zappian.com/pricing` · `a@zappian.com` | zappian dot com (domain only) | same |
| `src/index.ts` · `remoteAsrOn` · `MAX_BREAK_MS` | index dot ts · remote asr on · max break ms | same |
| `500ms` · `16GB` · `63 tok/s` | five hundred milliseconds · sixteen gigabytes · sixty-three tokens per second | paanch sau millisecond · solah GB · … |
| `zp2trk` · `ClickGo` | Z P two T R K · Click Go | same |

Rules: English uses the Indian system (lakh, crore) unless the number is written the Western way (`150,000`, `1,500,000`) or is in dollars. Sentences with Chinese characters are left alone. Emotion tags (`<laugh>`, `<break 300ms>`) pass through. With `remoteAsr` empty and `enabled: auto`, nothing changes (no rewrite, no extra line). Each sentence takes about 30 µs.

### Emotion tags on Maya (`mayaEmotion`)

Maya patch D3 (ADR-0007). Maya TTS has no style or emotion control: it ignores `instructions` / `style` / `emotion`, and reads inline tags such as `<laugh>` out loud, so remote engines strip them. What Maya does support is a different **voice** per request. `mayaEmotion.map` maps a tag (`laugh`, `sigh`, `emphasis`, `whisper`, `break`) to:

| Field | Effect |
|---|---|
| `mayaEmotion.map.<tag>.voice` | The whole sentence is spoken with this Maya voice (first mapped tag in the sentence wins). HTTP and WebSocket paths. |
| `mayaEmotion.map.<tag>.say` | Spoken in place of the tag, e.g. `haha,` for laugh, `,` for a short pause. Without `say` the tag is dropped. |
| `mayaEmotion.map.<tag>.instructions` | Sent as `instructions` on the HTTP path (OpenAI `gpt-4o-mini-tts` follows it; Maya ignores it). |
| `mayaEmotion.map.<tag>.style` | Reserved for a server with style control; not sent today. |

```yaml
    mayaEmotion:
      enabled: auto              # auto = only when mayaTts.stream is on; true = any openai engine
      map:
        whisper: { voice: Vaidehi }   # calm, gentle
        laugh: { say: 'haha,' }
        sigh: { say: '...' }
        break: { say: ',' }
```

The default map is empty: nothing changes (neutral). Tags without an entry keep today's behaviour. A `voice` that the server does not know fails that sentence with HTTP 400 (then the engine's normal fallback applies), so take names from `GET /v1/voices`.

### Barge-in per device: headset vs speaker, phone vs desktop (`deviceTuning`)

Maya patch D2. On a laptop speaker or a phone on speaker, the AI's own voice leaks into the mic and can interrupt it. When `deviceTuning` is on (default `auto` = only with `remoteAsr`), the browser classifies the device from the default input/output device names and the user agent, and barge-in gets stricter **floors** (never lower than your own setting):

| Device | Echo gate (`echoGateDb`) at least | Speech before barge-in at least |
|---|---|---|
| Headset | your setting | your setting |
| Desktop / laptop speakers | 8 dB | 0.3 s |
| Phone (not on a headset) | 9 dB | 0.4 s |
| Unknown (no device names yet) | your setting | your setting |

```yaml
    deviceTuning:
      enabled: auto    # auto = only with remoteAsr; true = always; false = off
```

Settings → Voice shows the detected device under the barge-in option. The microphone request is unchanged: echo cancellation on, noise suppression and auto gain off (they would break the linear echo path the echo canceller needs). Device names are empty until the mic was allowed once, and Android Chrome does not list output devices, so the classification is a best guess. **Whether echo cancellation really works on a device is a human check:** see `docs/maya-aec-checklist.md` (Chrome, Edge, Android Chrome over Tailscale, dsh Desktop; headset and speaker).

### Circuit breaker for Maya services (`serviceHealth`)

Maya patch B4. When a remote voice service fails `failuresToTrip` times in a row (default 3), it is marked **down** for `downForMs` (default 30 s). While it is down, the plugin does not wait for a timeout on every request: remote ASR follows `remoteAsr.onFailure` at once (`drop` = the segment is dropped, `local` = SenseVoice/zipformer text), the openai TTS engine uses its local `fallback` (Kokoro/VITS) at once, and the Maya stream uses `/audio/speech`. One short notice is spoken per outage (Hinglish, English, or Chinese for a Chinese voice and speaker); the P0-1 failure notice of the remote ASR shares the same slot, so a Maya outage is announced once. A cheap background probe (0.5 s of silence for STT, `GET /voices` for TTS, `GET /models` for the talker; with jitter) runs only while a voice session is active; when it succeeds, the service is back and "Maya wapas aa gaya." / "Maya is back." is spoken. Without a probe, the next real request after `downForMs` is a trial.

```yaml
    serviceHealth:
      enabled: auto          # auto = only when remoteAsr is configured; true / false
      failuresToTrip: 3
      downForMs: 30000
      probe: true
      recoveryNotice: true
```

| Key | Default | Meaning |
|---|---|---|
| `serviceHealth.enabled` | `auto` | `auto` = on only when `remoteAsr` is configured. With no remote service configured nothing changes: no probes, no new spoken lines. |
| `serviceHealth.failuresToTrip` | `3` | Consecutive failures that mark a service down (1–20). |
| `serviceHealth.downForMs` | `30000` | How long a service stays down before it is tried again (1 s – 10 min). |
| `serviceHealth.probe` | `true` | Probe a down service in the background, only while a voice session is active. |
| `serviceHealth.recoveryNotice` | `true` | Speak a short line when the service is back (only after an outage was announced). |

Services tracked: `maya-stt`, `maya-tts-http`, `maya-tts-ws`, `talker` (the talker is silent: its callers already speak a template). Aborts and barge-ins never count as failures.

### Diagnostics page (Maya B3)

**Settings → Voice Mode → Advanced → Diagnostics** (shown only when remote ASR is configured) lists the health of each service (`maya-stt`, `maya-tts-http`, `maya-tts-ws`, `talker`: state, failures in a row, trips, last error), latency p50/p95 per stage (P1-5), which local models are downloaded (zipformer2, Silero VAD, SenseVoice, VITS, Kokoro), stats from optional providers (e.g. policy decision counts, when such a feature is installed), and the plugin version/build, Node and dsh versions. **Copy diagnostics** puts a markdown summary and the JSON on the clipboard for bug reports. Everything is redacted twice (host and browser): keys and tokens, URL credentials and query strings, and any transcript text (what the user said is never included). The data comes from `GET /voice-mode/diagnostics` (loopback unless `allowLan`, same origin, 30 requests/min); the route makes no network call of its own.

### Soak test (Maya B5)

`node --expose-gc scripts/soak.mjs --minutes 120` runs a simulated 2-hour voice session in one process against local stub servers (STT, TTS HTTP, TTS WebSocket, talker LLM): ≥ 200 turns with tool calls, status questions, approval announcements, random barge-ins, WebSocket drops mid-sentence and STT/TTS outages that trip the circuit breaker. It passes when nothing crashes, no promise rejection is unhandled, heap growth after forced GC stays under 50 MB, every turn's speech queue drains, and after dispose no plugin timer or socket is left. `test/soak-short.test.mjs` runs a 45-second version in the test suite. The real host pieces run (`apply()`, TTS queue, OpenAI-compatible + Maya stream engines, local fallback, progress/attention/status/summary speech, breaker, routes); only zipformer/VAD is replaced (native models), by the same remote-ASR final path asr-host uses.

    transport: auto   # auto | http | ws
```

| Value | Behaviour |
|---|---|
| `transport: auto` (default) | WebSocket only when the Maya patch is active (`remoteAsr` URL set) and dsh supports upgrade routes. With the Maya fields empty nothing changes: no `/config` field, an upgrade request is closed like an unknown path, the page uses EventSource. |
| `transport: http` | Always HTTP+SSE (upstream). The upgrade route is not registered. |
| `transport: ws` | WebSocket whenever dsh supports it, also without Maya. |

Behaviour:
- **Fallback is automatic.** If the first socket does not open within 2 s (proxy without WebSocket support, route off, blocked), or the socket drops 3 times within 60 s, the page uses HTTP+SSE until it is reloaded. While the socket is reconnecting, `/asr` requests go over HTTP, so speech is never held back by the socket.
- **Heartbeat.** The page pings every 3 s; both ends drop a socket that is silent for 9 s.
- **Resume.** After a network drop the page reconnects at once with its connection id and the last event number it saw. Within 5 s the host replays the missed events (for example TTS audio frames) and the page sees no gap. If the host no longer has them, the page gets a fresh stream, like an EventSource reconnect.
- **Security** is the same as the other routes: same origin (`Origin`, `Sec-Fetch-Site`), loopback only unless `allowLan`, 30 connects per minute per client, 2 MiB per message, dsh authentication as for every voice-mode route.
- **Reverse proxies** must pass WebSocket upgrades for `/voice-mode/ws` (nginx: `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`). If they do not, the fallback keeps everything working over HTTP.

Measured in-process (loopback, real routes on dsh-host-webserver 0.1.5-rc.3, Node 22, 200 rounds): `/asr` partial round trip p50 3.1 → 1.4 ms (p95 3.7 → 1.9 ms), TTS frame delivery p50 0.32 → 0.24 ms. These gains are small next to the 1.5 s end-of-speech → first-audio target; the page still sends audio every 100 ms. The main benefits are half the uplink bytes, one connection instead of a request per chunk (phones over Tailscale), and no lost TTS frames on a short network drop. `node scripts/bench-ws-transport.mjs [rounds] [--real-dsh]` repeats the measurement.

### Phones over Tailscale (Maya E1–E5)

**HTTPS (E1).** Browsers open the microphone only on HTTPS or localhost. dsh-host-webserver 0.2.1 and later serves HTTPS with `tls: { certFile, keyFile }`. `scripts/make-local-cert.sh <tailscale-ip> <magicdns-name>` (openssl only) makes a name-constrained local CA (kept `0600` on the host) and a server certificate, and prints the dsh snippet and the `ca.crt` to install on the phone. Steps for Android and iOS, Tailscale and troubleshooting: `docs/maya-https-phones.md`. When the page is plain HTTP on a non-local address, Settings → Voice Mode shows a warning and a failed mic start says "Microphone needs HTTPS on phones"; on localhost or HTTPS nothing changes.

**Push-to-talk pad and screen wake lock (E2).** Config `mobile: { pushToTalk: 'auto' | true | false, wakeLock: 'auto' | true | false }` (default `auto` for both). `auto` = on for phones and tablets (coarse pointer with touch) **and** only when remote ASR is configured; with remote ASR off and the defaults, `/config` carries no `mobile` key and nothing changes. With push-to-talk on, voice mode shows a large round button (bottom right): hold to talk, release to send, slide up or tap shortly to cancel; holding it while the answer is read out stops the answer after 250 ms. The microphone records only while the pad is held (no open-mic endpointing in a noisy office). Touch handling: Pointer Events, `touch-action: none` (no tap delay, no scrolling while holding), the long-press text menu is suppressed; Space/Enter on the focused pad works too. The wake lock keeps the screen on while voice mode is on (Screen Wake Lock API), is taken again when you come back to the tab, and is released on exit; browsers without the API or in battery saver simply skip it. **Lock screen / background:** on Android Chrome the microphone stops when the screen locks or Chrome goes to the background, and audio replies stop too; voice mode resumes only when you return to the tab. This is a browser rule, not a plugin setting: keep the screen on (the wake lock does this) and keep dsh in front. iOS Safari behaves the same.

**One-click presets (E5).** Settings → Voice Mode → Advanced → "Presets (Maya)". Enter the Maya server once (host name or IP; remembered in the browser), pick a preset, check the preview, then Apply; "Undo last preset" writes the previous values back once. A preset writes only settings the panel already owns (remote ASR fields, `ttsEngine`, `openaiPreset`/`openaiBaseUrl`/`openaiModel`, `voice`, `senseVoice`, `llmCorrect`); secrets are never touched. Host-only keys (`talker`, `mayaTts`, `mobile`, `allowLan`, `allowedHosts`, `voicePolicy`, webserver `tls`) come as a checklist with copyable YAML: edit the profile on the host and restart dsh. Settings writes are loopback-only, so apply presets on the host. `GET /voice-mode/presets/env` (read-only, same guards as other routes) tells the panel the web server protocol, whether dsh's `session-log-deepseek` plugin is loaded and `allowLan`.

| Preset | Writes | Checklist / warnings |
|---|---|---|
| Default | upstream values: remote ASR off, Edge TTS, upstream voice, SenseVoice on | remove the Maya keys from the profile |
| Office | Maya STT `http://<maya-host>:8201/v1`, Maya TTS `:8202/v1` (`openai` engine, model `maya`, voice Nivedita unless a Maya voice is set), SenseVoice off | Qwen talker `:8091/v1`, `mayaTts.stream`, `team-zappian`, `voicePolicy: strict`, `allowedHosts` |
| Offline | Office + LLM correction off | local TTS fallback; point the agent model at Qwen; warns when `session-log-deepseek` is loaded (its upload switch is not visible to plugins) or unknown, and about Hugging Face model downloads |
| Remote phone | same as Office | HTTPS (`make-local-cert.sh`), `allowLan: true`, `mobile.pushToTalk/wakeLock: true`, speaker verification; warns when dsh is on HTTP or `allowLan` is off |

**Wake phrase "Hey Maya" / "Maya suno" (E3, opt-in).** The built-in `wakeWord` matches the local recogniser, which knows only Chinese and English. With `mayaWake: { enabled: true }` (default `false`) and remote ASR configured, voice mode starts in wake standby and sends the first ≤ `windowMs` (default 2000) of each standby utterance to the remote ASR; if the text starts with one of `phrases` (default `hey maya`, `hi maya`, `hello maya`, `ok maya`, `maya suno`, `हे माया`, `माया सुनो`; any script, small spelling slips allowed, at least 6 letters each) voice mode wakes, and the phrase is removed from the message. Limits: one request in flight and at most `maxPerMinute` (default 12) per session, nothing while a reply is read out, no audio stored, the route returns only the matched phrase. `engine: 'kws'` is accepted but uses the same path: no sherpa-onnx keyword model understands Hindi (evaluation in `docs/maya-integration.md` §16.4). Every standby utterance costs one short Maya STT request.

### Post-ASR Replacement Rules (`asrReplacements`)

Editable live in **Settings → Voice Mode → Advanced → Recognition replacements** (applies immediately), or seeded in YAML:

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    asrReplacements:
      - from: [ski男, ski 男]
        to: Sakina
```

Rules starting or ending with ASCII letters/digits match whole words only (`sina` will not alter `Sinatra`), while CJK rules match longest-first substrings in a single pass across partial captions, composer drafts, and wake-word checks.

---

## Architecture & Host HTTP Routes

![dsh-voice-mode architecture diagram](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/architecture.svg)

- **Single-active session isolation**: only the session referenced by `activeVoiceSession` engages ASR/TTS; all other sessions pass through `llm/stream` with zero overhead.
- **Lossless stream tap**: observes final answer `text-delta` chunks without blocking chat rendering, skipping reasoning blocks, tool calls, and fenced code blocks.
- **Epoch invalidation**: every barge-in increments the per-session queue epoch and aborts in-flight synthesis so stale audio frames never play.

| Host HTTP Route | Description |
| --- | --- |
| `GET /voice-mode` | Health check returning `{ok, name, enabled, active}` |
| `GET /voice-mode/stream` | SSE stream for audio chunks, session mode sync, model download progress, and error codes |
| `POST /voice-mode/toggle` | Enter or exit voice mode (validates session existence and tab ownership) |
| `POST /voice-mode/asr` | Accepts `16kHz` mono `Float32` PCM deltas and returns streaming transcripts, finals, or VAD speech flags |
| `POST /voice-mode/cancel` | Invalidates the TTS queue and optionally cancels the running agent turn |
| `POST /voice-mode/preview` | Isolated one-shot voice synthesis preview |
| `POST /voice-mode/correct` | Pre-send LLM transcript correction (falls back to original text on failure/timeout) |
| `GET /voice-mode/config` | Client bootstrap configuration snapshot |
| `GET /voice-mode/voices` | Available voice catalog |
| `POST /voice-mode/voice-policy` | Maya A2/A3: check a voice prompt before auto-send (hold or pass; never sends) |
| `POST /voice-mode/voice-policy/decision` | Maya A5: audit record of an on-screen Send / Edit / Cancel click |
| `GET /voice-mode/voice-audit` | Maya A5: voice log entries of the last `days` days |
| `GET /voice-mode/diagnostics` | Maya patch B3: redacted diagnostics (service health, latency p50/p95, model cache, versions); `{active:false}` when remote ASR is not configured |

---

## Install, Enable & Uninstall

| Stage | Operation |
| --- | --- |
| Install | `dsh plugin --profile web add dsh-voice-mode` (`web` = your profile name; the profile is initialised on first use) |
| Enable | Restart or reload the host, then configure under Settings → Voice Mode. Voice mode is off by default and never changes host behaviour silently |
| Upgrade | Re-run `add` with the target version; browser-side changes apply on page reload, host-side changes need a host restart |
| Uninstall | `dsh plugin --profile web remove dsh-voice-mode`, then restart the host. To remove all traces also delete `$DSH_HOME/voice-mode.settings.json` and the model cache (`~/.cache/dsh-voice-mode/`, or `%LOCALAPPDATA%\dsh-voice-mode\` on Windows) |
| Rollback | Reinstall the previous version (`add dsh-voice-mode@<previous>`) and restart; the settings overlay is plain JSON and reads back directly |

The plugin declares only a `prepack` script (used when packaging from source); installing or removing it runs no lifecycle scripts.

## Permissions, Privacy & Security

| Capability | Plugin Behaviour | Data Destination |
| --- | --- | --- |
| **network** | `edge` sends spoken reply text to Microsoft's Read Aloud service; `openai` / `mimo` send spoken text to your selected preset or custom endpoint; local `vits` / `kokoro` synthesize completely offline after downloading SHA256-pinned models from Hugging Face (or your configured mirror); `/voice-mode/*` binds to host loopback by default | Microphone audio goes only to your connected DSH host for local ASR (no cloud ASR). Chat prompts follow your host LLM setup |
| **fs-read / fs-write** | Reads/writes the model cache (`~/.cache/dsh-voice-mode/models/` on macOS/Linux, `%LOCALAPPDATA%\dsh-voice-mode\models\` on Windows) and `$DSH_HOME/voice-mode.settings.json` (`0600`); **never accesses workspace files** | Local machine |
| **shell (child process)** | Runs local TTS in a dedicated `child_process.fork` worker; under Electron desktop, probes system Node.js for Kokoro; **never interpolates shell strings or user input** | Local machine |
| **env** | Reads path/runtime environment variables (`DSH_HOME`, `LOCALAPPDATA`, `PATH`, optional `DSHVM_NODE`) | Local machine |

- In Voice Mode, select **Copy diagnostics** in the status bar above the chat input. To show the bar, use **Settings → Voice Mode → Display & interaction**. The snapshot includes a build hash, runtime state, selected settings, and any available stage timings. It contains no audio or transcript text. The plugin sends no telemetry.
- API keys are stored host-only (`0600`) and never returned to browsers; third-party notices for bundled code are listed in [THIRD_PARTY_NOTICES.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md), and vulnerability reporting is documented in [SECURITY.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/SECURITY.md).
- Downloaded speech models from the [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) ecosystem remain under their upstream model licenses (not covered by this package's MIT license).

---

## Troubleshooting

| Symptom | Resolution |
| --- | --- |
| Clicking mic shows permission denied | Allow microphone access in the browser address bar (or iOS Settings → Safari → Microphone); non-loopback origins require `HTTPS` |
| Model download is slow or stalls | Downloads resume automatically via `.part` files; in mainland China set `modelHost` to `https://hf-mirror.com` in Settings → Advanced |
| Unsure how to trigger push-to-talk | From idle, **hold the mic button directly**; for keyboard push-to-talk, enter voice mode first and hold **`Ctrl` (bottom-left `⌃ Control` on macOS, not `⌘ Command`)** for ≥220 ms until the status bar shows recording |
| Default Edge TTS has no audio | Edge relies on Microsoft's online service; switch to offline local `vits` / `kokoro` or a configured online preset in Settings → Read-aloud (`0.7.23` and earlier are deprecated due to an upstream handshake change — upgrade to latest) |
| Desktop Kokoro asks for Node.js | Install Node.js `>=18` on system `PATH` (or set `DSHVM_NODE`) and restart the desktop app, or switch to `vits` / `edge` |
| Loudspeaker echo interrupts playback | Default `detect` switches to hold-to-interrupt when native AEC is absent; you can also set `bargeInMode` to `manual` or `interruptLevel` to `0` |
| Wake word does not trigger | Ensure interaction mode is `toggle` (`hold` disables wake word); after each utterance or barge-in the session returns to standby — check the live standby transcript in the status bar |

---

## Development & License

Use Node.js 22.18+ on the 22.x line and pnpm 11 for local development. See the [contribution guide](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CONTRIBUTING.md#本地开发) for the full workflow.

```sh
cd plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run check:lib-drift  # check committed bundles before build overwrites lib
pnpm run build            # builds lib/index.js, lib/index.d.ts, lib/client.js, and workers
pnpm run typecheck        # dual host + browser TypeScript checks
pnpm test                 # unit tests, structure guards, and doc-consistency gates
```

Released under the [MIT License](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE), with early foundations derived from [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice) (MIT).

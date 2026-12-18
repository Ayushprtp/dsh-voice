# Progress: d34-speech (D4, D3, D2)

## D4 — Hinglish speech normalisation (`speechNormalize`)

**What changed**
- New `src/speech-normalize.ts`: pure normaliser (numbers, money, %, dates, times, phone/OTP, ordinals,
  ranges, URLs/e-mails, paths, identifiers, units, abbreviations, team vocabulary), language choice,
  `CodeBlockWatcher` / `CodeNoticeTracker`, `SpeechNormalizer` host glue.
- TtsQueue (in `src/tts-queue.ts`) has an optional `speechText` constructor hook, applied once per sentence
  before synthesis (all three engine paths); frame text unchanged; hook errors fall back to the original text.
- The host (`src/index.ts`) gets config key `speechNormalize` (+ schema), the queue hook, and one extra
  optional `tapActiveStream` argument for the code/table notice. The d.ts types are appended in the build script.

**Tests**: `test/speech-normalize.test.mjs` — 124 table cases (82 en, 42 Hinglish) + helpers, CJK/emotion
safety, speed (~26 µs/sentence), rule 2, watcher, notice once per turn, queue hook, wiring.

**Real-service checks** (sequential, a handful of requests): Maya TTS → Maya STT round trips to choose
vocabulary spellings and to confirm the Hinglish number words come back as intended Hindi words.

**Open risks / human**
- Listen to a few answers with money, dates and code on the office speakers (round trip ≠ listening).
- The table of decisions in `docs/maya-integration.md` §6a needs a human OK (especially English digits
  for phone numbers in Hinglish, en-IN lakh/crore in English).

## D3 — Emotion tags → Maya voice (`mayaEmotion`)

**What changed**
- New `src/maya-emotion.ts`: `planEmotion` (pure), `mayaEmotionActive`, `MayaEmotionEngine` wrapper.
- The openai engine factory wraps the engine only when a non-empty map is active (`enabled: true`, or `auto`
  with `mayaTts.stream`). The OpenAI-compatible engine accepts a per-call `instructions` override.
- Config key `mayaEmotion` (+ schema, d.ts).

**Finding**: Maya has no style control and no inline emotion tags (see `docs/maya-integration.md` §6b). Only
the per-request voice is real; `say` replacements are the "punctuation / pause" subset.

**Tests**: `test/maya-emotion.test.mjs` — 9 groups (neutral default, tag table, prototype safety, style reserved, activation,
wrapper on HTTP + stream paths, optional-member mirroring, real request body via a fake fetch, wiring).

**Real-service checks**: 3 sentences through the wrapper against Maya TTS, transcribed by Maya STT.

**Open risks / human**
- Choose the map (which voice for whisper, whether "haha," sounds right) by listening; nothing is on by default.
- Switching voice mid-answer may sound like a different speaker; keep it to rare tags.

## D2 — Echo and noise (everything possible without real devices)

**What changed**
- Audit: mic constraints kept (AEC on, NS/AGC off, mono); documented why in `docs/maya-integration.md` §6c.
- New `src/device-profile.ts`: `classifyDevice`, `bargeInFloors`, `applyBargeInFloors`, `detectDeviceProfile`
  (enumerateDevices only, bounded, never throws), `deviceTuningActive`.
- Client: enter flow applies the floors to the echo gate and the barge-in confirm frames only when the host
  sends `deviceTuning: true`; the effective values go to the ASR engine, the debug log and the fixture
  recorder. Settings: device hint under the barge-in option (zh + en strings).
- Host: config key `deviceTuning` (default `auto`), flag in `/config` and `GET /settings` only when on.
- New `docs/maya-aec-checklist.md` for the human device checks.

**Tests**: `test/device-profile.test.mjs` — 14 classification cases (Chrome/Edge Windows, Chrome macOS,
Android, iPhone, Electron, Bluetooth, HDMI, no labels), floors, raise-only application, detection with
default devices / no mediaDevices / throwing / hanging enumerateDevices, rule 2, wiring and the capture
constraints.

**NOT done (needs a human):** real-device AEC verification on Chrome, Edge, Android Chrome over Tailscale
HTTPS and dsh Desktop with headset and speaker — fill in the checklist. The floor values (8/9 dB,
0.3/0.4 s) are first guesses until then.

## Check results (after D4 + D3 + D2, 2026-12-19)

| Check | Result |
|---|---|
| Host typecheck / client typecheck | pass / pass |
| Full suite, Node 22.23.2 | 138/138 files pass |
| Full suite, Node 24.24.0 | 138/138 files pass |
| lib drift | 6 artifacts match the rebuild |
| Doc anchors | exact baseline (DRIFT 0/0, undecidable 110/110) |
| Dual typecheck (12 dsh versions) | 12/12 host + 12/12 client; no package.json / lockfile change |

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

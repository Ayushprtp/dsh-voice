# Progress — b12-eval (B1 Hinglish ASR evaluation, B2 Hinglish acoustic fixtures)

## B1 — Hinglish test set and WER evaluation

**Changed**
- `test/fixtures/hinglish/`: 66 Maya-TTS clips (22 hi / 22 hinglish / 22 en, 6 voices, 16 kHz mono, 5.5 MB) with
  Zappian vocabulary; manifest with id, language, voice, reference, file, duration, SHA-256, `source: tts-generated`.
  `real/` = documented folder and format for the human real-voice set (`*.wav` git-ignored; consent rule).
- `scripts/eval-asr.mjs`: plugin request shape via `remoteTranscribe`; strict WER, translit WER, CER, S/D/I,
  vocabulary hits, latency; "replaced" variant with presets; baseline gate (exit 1); stub mode; re-score mode.
- Scoring helpers (`normalizeTokens`, `wordEdits`, `looseKey`) live in `scripts/asr-eval-core.mjs`.
- The clips are regenerated with `scripts/gen-hinglish-fixtures.mjs` (function `synth`).
- One real run against Maya STT (66 sequential requests): `docs/maya-asr-baseline.md`,
  `test/fixtures/hinglish/baseline.json` (labelled "TTS-generated audio; real-voice WER still required").
- No runtime change (no `src/` edit; lib/ rebuilt only for the build tag).

**Tests**: `test/eval-asr.test.mjs` 16/16 (WER maths hand-computed, normalisation, fixture integrity, stub
identity/corrupt = 5/13, gate exit codes, re-score). Full suite Node 22: 136/136 files after rebuilding lib/.

**Open risks**
- TTS audio is cleaner than office speech; the baseline is a regression signal, not a quality number.
- Translit WER is lenient by design (can merge `hai`/`ho`); strict WER stays in the gate.
- The baseline was derived on the same clips later used to tune the preset (see the preset entry): over-fit risk.

**Needs a human**: record the real-voice set (20+ per language, consent), run `eval-asr.mjs` on it, report it.

## B1 (follow-up) — `team-zappian` preset additions

**Changed**: `src/asr-presets.ts` gains ClickGo (`cligo`, `cliggo`, `clickto`), `zp to` → zp2trk, `post back(s)` /
`post bag(s)` → postback(s), sub IDs (`s 2`, `s एक`, `एस 3`, `s two` … → s1–s7) and `यूआर l` → URL. `s one` left out
(would hit "sone"). Only active when `asrReplacementPresets: [team-zappian]` is configured (default `[]`).

**Result** (same 66 TTS clips, replaced variant): overall WER 40.1% → 33.5%, translit 15.1% → 8.8%; English
17.3% → 8.6%. `baseline.json` refreshed with the after-numbers. Tests: `eval-asr` 18/18, `spoken-style` 9/9.

**Open risks**: rules come from the scored data (upper bound). The replacer ignores spaces inside a spelling, so
every new spelling also matches its joined form (checked: `sone`, `zp tour`, `its 2 s` untouched).

**Needs a human**: approve the preset spellings (vocabulary is a team decision); re-check on real voices.

## B2 — Hinglish fixtures for the ADR-0005 acoustic harness

**Changed**: `test/fixtures/hinglish-acoustic/` (18 Maya-TTS clips, 1.3 MB: 5 endpoint pauses, 5 barge-in, 8
backchannels, each with labels, speech/silence spans and Maya's transcript), the Hinglish endpoint text corpus
(36 samples), `scripts/observe-acoustic-fixtures.mjs`, candidate rules in `src/hinglish-turn-cues.ts` (not
imported by the runtime; lib/ unchanged apart from the build tag), `test/hinglish-acoustic.test.mjs`.

**Harness gap found**: the harness has a backchannel concept (`matchBackchannel`) and an endpoint confirm window
(`endpointConfirmMs`), but both only know Chinese/English, and they run on zipformer text, which is noise for
Hindi. The test locks today's behaviour: a 2 s "matlab…" pause splits the turn; "haan/accha/hmm/theek hai" (and
Maya's "okay") during speech count as barge-in. Candidates: 0 early cuts, 8/8 backchannels, 0/5 false backchannels,
4 tricky complete sentences delayed; on Maya's text for the isolated first word, 2/5 still fail ("तो" → "2",
"So" → "सौ").

**Tests**: hinglish-acoustic 12/12.

**Open risks**: TTS clips are not valid VAD/echo fixtures (no reference track; ADR-0005 §0.5); the energy pause check
is a proxy. The candidate tail list will delay some complete sentences ending in "phir"/"to"/"so".

**Needs a human**: decide how to wire Hindi-aware endpoint/backchannel decisions (preview text vs a Hindi streaming
recognizer); record real office clips (`record: full`, consent) for the VAD/echo-gate replay.

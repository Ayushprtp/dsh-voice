# Progress — b12-eval (B1 Hinglish ASR evaluation, B2 Hinglish acoustic fixtures)

## B1 — Hinglish test set and WER evaluation

**Changed**
- `test/fixtures/hinglish/`: 66 Maya-TTS clips (22 hi / 22 hinglish / 22 en, 6 voices, 16 kHz mono, 5.5 MB) with
  Zappian vocabulary; manifest with id, language, voice, reference, file, duration, SHA-256, `source: tts-generated`.
  `real/` = documented folder and format for the human real-voice set (`*.wav` git-ignored; consent rule).
- `scripts/eval-asr.mjs` (+ `scripts/asr-eval-core.mjs`): plugin request shape via `remoteTranscribe`; strict WER,
  translit WER, CER, S/D/I, vocabulary hits, latency; `replaced` variant with presets; `--baseline` gate (exit 1);
  `--stub identity|corrupt`; `--rescore`. `scripts/gen-hinglish-fixtures.mjs` regenerates the clips.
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

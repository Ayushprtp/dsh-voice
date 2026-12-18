# A4 speaker verification — progress (agent a4-speaker, branch maya2/a4-speaker)

## What changed

- New config `speakerVerify: { enabled: false | true | 'auto', threshold: 0.66, minSegmentMs: 700 }`.
  Off by default. `'auto'` never turns it on: it only shows a suggestion in Settings when `allowLan` is on.
- Model: `csukuangfj/speaker-embedding-models` / `3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx`,
  revision `7829dca2f727a909e19d85983779c16db91a8f98`, SHA-256
  `53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b` (28.3 MB, 192-dim, zh + en).
  Fetched through the existing `ensureModelFile` in `models.ts` (HF allow-list, pinned revision, SHA check, resume)
  into `<cacheDir>/csukuangfj/speaker-embedding-models/`. Loaded with the native `sherpa-onnx-node` addon
  (`SpeakerEmbeddingExtractor`, available in the installed 2.0.4) in the host process.
- Enrolment: Settings → Voice Mode → Advanced → "Speaker verification" records 3 × 5 s (same mic constraints and
  16 kHz capture worklet as voice mode), POSTs Int16 PCM once; the host computes embeddings, checks the 3 samples
  sound like one person (min pairwise cosine ≥ 0.35), and writes only embeddings to `voice-mode.speaker.json`
  (0600, next to the settings file). Audio is never stored. Re-enrol and delete buttons.
- Verification: `asr-host.ts` gets an optional `speakerCheck` hook that runs on each final segment **before**
  remote ASR / SenseVoice. Drop → final text `''` (nothing sent, no request to Maya), `asr-notice`
  `speaker_mismatch` / `speaker_unavailable` (zh + en status-bar text), one spoken line per streak
  (Hinglish / English, P0-1 pattern), optional `audit?.record({ action: 'dropped', reason })`.
- Routes: `GET /voice-mode/speaker/status`, `POST /voice-mode/speaker/enroll`, `POST /voice-mode/speaker/delete`.
  Enrol / delete are always loopback (like settings writes), same origin, 10/min, bounded body (~1 MB).
- Files: `src/speaker-verify.ts` (gate, math, config), `src/speaker-model.ts` (pinned model + lazy loader),
  `src/speaker-store.ts` (0600 profile), `src/speaker-route.ts`, `src/speaker-host.ts` (wiring),
  `src/speaker-settings-form.tsx` (Settings section). Hooks: `asr-host.ts` (1 option + 6 lines), `index.ts`
  (schema, host creation, routes), `client.tsx` (2 notice lines), `settings-form.tsx` (1 line), `errors.ts`,
  `strings.ts` (zh + en keys), `build.mjs` (d.ts appended at the end).
- Fixtures: `test/fixtures/speaker/embeddings.json` (8 Maya TTS voices × 13 embeddings) + 2 short WAVs (~130 KB);
  generator `scripts/gen-speaker-fixtures.mjs` (manual, sequential, 104 TTS requests).

## Measurements (this host, ARM CPU)

| Item | Result |
|---|---|
| Embedding, 3 s segment, 2 threads | p50 24.2 ms, p95 24.6 ms (Node 22); p50 21.4, p95 21.9 ms (Node 24) |
| Model load incl. SHA-256 check | ~210–240 ms (first use only) |
| 1 thread / 4 threads (bench) | p95 61 ms / 27 ms |

The check is far under the 150 ms budget, so it runs **in series before** remote ASR (not in parallel): about
+25 ms on the final-transcript path, and audio of an unrecognised speaker never leaves the host.

Proxy accuracy (TTS voices = speakers, leave-one-out over 8 voices: 80 owner trials, 560 other trials):

| Threshold | Owner accept | Other reject |
|---|---|---|
| 0.60 | 100.0 % | 87.3 % |
| 0.65 | 98.8 % | 94.3 % |
| **0.66 (default)** | **98.8 %** | **95.4 %** |
| 0.68 | 96.3 % | 96.6 % |
| 0.70 | 91.3 % | 97.7 % |

Worst pairs: same-gender voices of the same TTS model (Charvi → Ahana max 0.75, Anirban → Nakul 0.72).
**These are TTS voices, not people.** Real enrolment numbers must be measured by a human.

## Tests

`test/speaker-verify.test.mjs` — 25 cases: math and threshold edges (== threshold accepts, NaN/zero never
pass), config (`'auto'` never enables, section hidden by default), gate (inactive = no model load, too short,
streak notices, fail-closed, 8 s cap, audit entries), fixture metric at the default threshold (≥ 95 % both),
storage (0600, embeddings-only keys, model mismatch / corrupt ignored), route guards (strict loopback, method,
origin, rate limit, 413, payload checks, 422 inconsistent, 503 model), host wiring (disabled = synchronous
`true`, zero model load), asr-host gating (rejected segment → `''` and zero requests to a stub remote ASR,
check errors fail closed, no hook = unchanged), real model on fixture WAVs + latency (skipped when the model
is not cached), wiring locks.

| Check | Result |
|---|---|
| host / client typecheck | pass |
| full suite Node 22.23.2 | 136/136 files pass |
| full suite Node 24.24.0 | 136/136 files pass |
| check-lib-drift | consistent |
| check-doc-anchors | DRIFT 0/0, undecidable 110/110 (anchors remapped) |
| typecheck-dual (12 dsh versions) | pass; no package.json / lockfile change |

## Open risks

- TTS voices are a weak proxy. Real voices through a laptop / phone microphone in an open office may need a
  different threshold. Same-gender colleagues are the hardest case.
- Short commands ("haan", "stop") under `minSegmentMs` are dropped while verification is on. Barge-in itself
  is VAD-based and unaffected, but very short spoken replies will not be sent. Tune `minSegmentMs` (0 = verify
  everything, less reliable below ~1 s).
- A voiceprint enrolled on one microphone may score lower on another (desktop vs. phone). Enrol on the device
  you use.
- Replay attack (a recording of the owner) is not detected; no liveness check.
- Enrolment needs the host to reach Hugging Face once (28 MB) unless the model is pre-cached; until it loads,
  segments are dropped (fail-closed) with the "speaker check unavailable" notice.
- The Settings UI and browser recording were type-checked and unit-checked, but not clicked through in a real
  browser in this run.

## Needs a human

- Enrol real owners and run 20+ owner turns and 20+ turns from other people (Hindi, Hinglish, English);
  report owner accept / other reject (target ≥ 95 % each) and tune `threshold`.
- Click through Settings → Speaker verification in dsh Web (Chrome/Edge) and on Android over Tailscale HTTPS.
- Decide whether the `office` / `remote-phone` presets (E5) set `speakerVerify.enabled: true`.

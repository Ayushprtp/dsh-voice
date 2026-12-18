# Real-voice ASR set (to be recorded by a human)

The clips one folder up are **TTS-generated** (Maya 2 TTS). They catch regressions, but they do not tell you how
Maya Transcribe hears real people in the office. The Definition of done needs real-voice WER for Hindi, Hinglish and
English (20+ utterances each). This folder is where that set goes.

## Format

- One WAV per utterance: 16 kHz, mono, 16-bit PCM, 1–8 s, no leading/trailing silence over ~0.3 s.
- `manifest.json` in this folder, same schema as `../manifest.json`, with `"source": "real-voice"`:

```json
{
  "schema": "dsh-voice-mode/asr-eval-manifest@1",
  "source": "real-voice",
  "note": "Recorded by <team>, <date>, <device / room>. Consent on file.",
  "audio": { "format": "wav", "sampleRate": 16000, "channels": 1, "bits": 16 },
  "utterances": [
    { "id": "r-hg01", "language": "hinglish", "voice": "speaker-a", "text": "Matlab campaign 15 ka payout kitna hai?", "file": "r-hg01.wav" }
  ]
}
```

- `language` is one of `hi` (Devanagari reference; English brand words may stay in Latin script), `hinglish`
  (romanised reference) or `en`.
- `voice` is a pseudonym (`speaker-a`), never a real name.
- Read the reference sentences from `../manifest.json` so the TTS and real-voice numbers compare one to one;
  add your own sentences too.

## Privacy

- Voice recordings are personal data. `*.wav` is ignored by git here; add a file with `git add -f` only when the
  speaker agreed in writing that it may be stored in the repository. Otherwise keep the set on the office share and
  point `--manifest` at it.

## Run

```bash
node scripts/eval-asr.mjs --manifest test/fixtures/hinglish/real/manifest.json \
  --base-url http://<maya-host>:8201/v1 --model maya-transcribe --presets team-zappian \
  --out-json /tmp/real.json --out-md /tmp/real.md
```

Store the result as `real/baseline.json` and report it in `docs/maya-asr-baseline.md`.

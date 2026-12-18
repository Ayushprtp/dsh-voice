# Maya Transcribe — Hinglish ASR baseline (B1)

> **TTS-generated audio; real-voice WER still required.** Every clip in this run was synthesised by Maya 2 TTS.
> The numbers show how Maya Transcribe hears Maya TTS, not how it hears people in the office. They are a
> regression baseline for the release gate, not a quality claim. The real-voice set goes in
> `plugin/dsh-voice-mode/test/fixtures/hinglish/real/` (format in its README).

- Date: 2026-12-19. Endpoint `http://<maya-host>:8201/v1`, model `maya-transcribe`, language empty (server detects).
- Set: `test/fixtures/hinglish/manifest.json` — 66 clips (22 Hindi with Devanagari reference, 22 Hinglish with
  romanised reference, 22 English), Zappian vocabulary (ClickGo, zp2trk, postback, payout, PENDING / PAYABLE /
  REVOKED, sub IDs s1–s7, campaign names, ₹, lakh, crore, dates, times). 6 Maya voices (3 female, 3 male),
  16 kHz mono, 174 s of audio, 5.5 MB.
- One sequential pass (66 requests, 150 ms apart). Request latency p50 / p95: 257 / 464 ms.
- Raw result: `test/fixtures/hinglish/baseline.json` (every reference and hypothesis is in it).

## Result

"raw" = the text as Maya returns it. "replaced" = after the plugin's `asrReplacements` + `team-zappian` preset,
i.e. what the user sees. WER (translit) counts a Devanagari word and its romanised spelling as the same word.

| Variant | Scope | Clips | Ref words | WER | WER (translit) | CER | S/D/I | Exact |
|---|---|---:|---:|---:|---:|---:|---|---:|
| raw | overall | 66 | 489 | 40.9% | 16.0% | 29.1% | 167/4/29 | 11 |
| raw | hi | 22 | 169 | 31.4% | 16.0% | 34.2% | 44/1/8 | 2 |
| raw | hinglish | 22 | 158 | 72.8% | 15.2% | 51.4% | 104/2/9 | 0 |
| raw | en | 22 | 162 | 19.8% | 16.7% | 3.5% | 19/1/12 | 9 |
| replaced (preset as of 0945050) | overall | 66 | 489 | 40.1% | 15.1% | 29.1% | 165/4/27 | 11 |
| replaced (preset as of 0945050) | hi | 22 | 169 | 31.4% | 16.0% | 34.2% | 44/1/8 | 2 |
| replaced (preset as of 0945050) | hinglish | 22 | 158 | 72.8% | 15.2% | 51.4% | 104/2/9 | 0 |
| replaced (preset as of 0945050) | en | 22 | 162 | 17.3% | 14.2% | 3.5% | 17/1/10 | 9 |

## What the numbers mean

1. **Strict WER on Hinglish (72.8%) is mostly script, not errors.** Maya writes Hindi words in Devanagari even when
   the speaker "means" romanised Hinglish (`kitna hai` → `कितना है`) and keeps English words in Latin
   (`लीड्स` → `leads`). For an LLM prompt both are fine. Use **WER (translit) ≈ 15–16%** as the headline for
   Hindi and Hinglish; keep strict WER in the gate so a change of script is still visible.
2. **Team vocabulary is the real problem.** ClickGo was heard 0/5 times as written (`cligo`, `clickto`, `click go`,
   `लिक्कू`); the existing preset fixes 2/5. zp2trk 0/3 (`zp to tracking`, `zpt auto`, `ज़ेपी डोटर के`). Sub IDs
   0/11: Maya splits them (`s one`, `s 2`, `s एक`). `postback` 2/5 (`post back`, `post bags`).
3. **Numbers.** `2 lakh` came back once as `200000` (correct, normalised as equal) and once as `2000000` (wrong
   by 10×). `December 15` came back as `15 december` (word order, counted as an error).
4. **Artifacts.** Three clips end with a stray ` l`; `EBC` once became `ई bc`; `10 AM` → `10 ए m`.
5. **The `team-zappian` preset** (as of 0945050, before the additions below) lowers English WER from 19.8% to 17.3% and changes nothing on
   Hindi/Hinglish. See "Preset proposal" below for the additions measured on this run.

## Preset proposal (separate commit)

Added to `team-zappian` from these misses: `cligo`/`cliggo`/`clickto` → ClickGo, `zp to` → zp2trk,
`post back`/`post bag(s)` → postback(s), split sub IDs (`s 2`, `s एक`, `एस 3`, `s two` … → s1–s7; `s one` left out
because it would also hit the word "sone"), `यूआर l` → URL. Same Maya output re-scored ("replaced", before → after):

| Scope | WER | WER (translit) |
|---|---|---|
| overall | 40.1% → 33.5% | 15.1% → 8.8% |
| hi | 31.4% → 26.0% | 16.0% → 10.7% |
| hinglish | 72.8% → 67.1% | 15.2% → 9.5% |
| en | 17.3% → 8.6% | 14.2% → 6.2% |

The rules were derived from these clips, so the gain is an upper bound until the real-voice set confirms it.
`baseline.json` holds the after-numbers (raw numbers unchanged), so the gate keeps them.

## Rerun

```bash
cd plugin/dsh-voice-mode
node scripts/eval-asr.mjs --base-url http://<maya-host>:8201/v1 --model maya-transcribe --presets team-zappian \
  --baseline test/fixtures/hinglish/baseline.json --out-json /tmp/asr.json --out-md /tmp/asr.md
```

Exit 1 = some WER / CER rose by more than 2 points (absolute) against the baseline. Re-score an earlier run after a
preset change without calling Maya: `--rescore /tmp/asr.json --presets team-zappian`.

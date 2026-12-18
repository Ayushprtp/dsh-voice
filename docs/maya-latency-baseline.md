# Maya latency baseline (P1-5)

> **Synthetic baseline (TTS-generated audio); real-voice sessions still required.**
> The questions were spoken by Maya TTS (voice Nivedita), not by a person. There is no microphone, no
> VAD hangover, no endpoint confirm wait, no browser playback start and no agent harness in these numbers.
> Real-voice numbers come from the plugin itself (see "Real sessions" below).

- Script: `plugin/dsh-voice-mode/scripts/bench-maya-latency.mjs` (same percentile maths and language tag as
  `src/latency-stats.ts`; p50/p95 use linear interpolation).
- Load: sequential, one request at a time, 300 ms pause between turns (shared production services).
- Prompts: 20 Hindi/Hinglish (Devanagari, mixed and romanized) and 20 English.
- Per turn: Maya TTS makes the question WAV → Maya STT (`maya-transcribe`) transcribes it → LLM
  (`qwen4-35b-a3b`, `stream: true`, `reasoning_effort: "off"`) streams the answer → Maya TTS speaks the first
  answer sentence.
- "End of speech → first audio (sum, estimate)" = STT + LLM first token + answer TTS first byte.
- Language tag: after the run, the tag rule was tightened (a lone Devanagari "आई" that Maya STT writes for
  the English word "I" no longer tags an English turn as Hindi). Re-applied to the saved transcripts: 40/40
  turns tagged as their prompt set (the run itself printed 38/40 with the first rule).
- Before/after P1: this is the **before** run (base commit b5e2ca2 + instrumentation only). Run the same script
  again after the other P1 items land and append the result below.

## Result (2026-12-18)

Run: 2026-12-18T17:31:24.388Z · sequential, 300 ms pause · TTS http://192.168.1.239:8202/v1/audio/speech · STT http://192.168.1.239:8201/v1/audio/transcriptions · LLM http://192.168.1.239:8091/v1/chat/completions (qwen4-35b-a3b)
Turns: 40 (0 errors) · language tag matched the prompt set on 38/40 transcripts

### Hindi / Hinglish

| Stage | n | p50 (ms) | p95 (ms) | Target |
|---|---|---|---|---|
| Remote STT (end of speech -> final transcript, request only) | 20 | 344 | 503 | < 600 ms (p95 met) |
| Final transcript -> first LLM token | 20 | 174 | 233 | - |
| First sentence -> first TTS byte | 20 | 91 | 96 | - |
| End of speech -> first audio (sum, estimate) | 20 | 607 | 789 | < 1500 ms (p95 met) |
| Question TTS first byte (generator, not in the turn) | 20 | 51 | 57 | - |

### English

| Stage | n | p50 (ms) | p95 (ms) | Target |
|---|---|---|---|---|
| Remote STT (end of speech -> final transcript, request only) | 20 | 153 | 373 | < 600 ms (p95 met) |
| Final transcript -> first LLM token | 20 | 167 | 221 | - |
| First sentence -> first TTS byte | 20 | 84 | 100 | - |
| End of speech -> first audio (sum, estimate) | 20 | 420 | 617 | < 1500 ms (p95 met) |
| Question TTS first byte (generator, not in the turn) | 20 | 49 | 56 | - |

### All

| Stage | n | p50 (ms) | p95 (ms) | Target |
|---|---|---|---|---|
| Remote STT (end of speech -> final transcript, request only) | 40 | 235 | 441 | < 600 ms (p95 met) |
| Final transcript -> first LLM token | 40 | 170 | 226 | - |
| First sentence -> first TTS byte | 40 | 91 | 99 | - |
| End of speech -> first audio (sum, estimate) | 40 | 501 | 743 | < 1500 ms (p95 met) |
| Question TTS first byte (generator, not in the turn) | 40 | 49 | 57 | - |
## How to read it

- Both targets are met by the services alone: final transcript p95 0.50 s (hi) and 0.37 s (en) against
  0.6 s; first audio estimate p95 0.79 s (hi) and 0.62 s (en) against 1.5 s.
- Hindi STT is about 2x slower than English at p50 (344 ms vs 153 ms).
- The services are not the whole turn. In the plugin, end of speech → final transcript also includes the VAD
  silence (`silenceMs`) and endpoint confirm, and final transcript → first token also includes the
  auto-send wait (the draft is sent `silenceMs` + 1200 ms after the last segment) and the agent harness.
  Only real sessions show those parts.

## Real sessions

1. In the browser console: `localStorage.setItem('dsh-voice-mode.telemetry', '1')`, then reload.
2. Speak 20 Hindi and 20 English turns.
3. The status bar shows the rolling p50/p95 (final, first audio) against the targets; "Copy diagnostics"
   adds every stage split by language.
4. `GET /voice-mode/latency` (same guards as the other routes: loopback unless `allowLan`, same origin,
   rate limit) returns the JSON summary of the last 200 turns, including the host-measured remote ASR time.

# Maya integration (dsh-voice-mode Maya patch)

This page describes how the Maya patch connects dsh-voice-mode to self-hosted Maya speech services
(Maya Transcribe for speech-to-text, Maya 2 TTS for text-to-speech) and to an optional LAN LLM.
The plugin README (`plugin/dsh-voice-mode/README.en.md`, Chinese: `README.md`) has the full key tables;
this page is the operator view: setup, endpoints, failure modes, privacy and measured latency.

## 1. The one rule

With `remoteAsr.baseUrl` empty (in the profile **and** in the Settings panel) and `mayaTts.stream` false,
the plugin behaves byte-for-byte like upstream: no new network calls, no new defaults. Every Maya feature
with `enabled: 'auto'` is on **only** when remote ASR is configured.

## 2. Setup

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    senseVoice: false                         # remote ASR does the final transcript
    remoteAsr:
      baseUrl: http://<maya-host>:8201/v1     # Maya Transcribe (OpenAI-compatible /audio/transcriptions)
      model: maya-transcribe
      language: ''                            # empty = server detects (Hindi, English, Hinglish)
      timeoutMs: 15000
      onFailure: drop                         # drop (default) | local (SenseVoice fallback)
      hidePartials: true                      # do not show zipformer (Chinese/English) partials
      partialIntervalMs: 0                    # P1-7 live captions; 1000+ recommended on a shared server
    ttsEngine: openai
    openaiTts:
      baseUrl: http://<maya-host>:8202/v1     # Maya 2 TTS (OpenAI-compatible /audio/speech)
      model: maya
      voice: Nivedita
      responseFormat: wav
    mayaTts:
      stream: true                            # P1-6: WebSocket /v1/tts/stream, HTTP fallback
    progressSpeech:   { enabled: auto, language: auto }
    attentionSpeech:  { enabled: auto }
    spokenStyle:      { enabled: auto, hindiScript: roman }
    asrReplacementPresets: [team-zappian]
    statusSpeech:     { enabled: auto }
    turnSummary:      { enabled: auto }
    talker:           { baseUrl: '', model: '' }   # empty = dsh's own llm service
```

The remote ASR fields can also be set in **Settings → Voice Mode → Advanced → Remote speech recognition
(Maya)**. A panel value wins over the profile and applies live. Clearing the URL in the panel turns remote
ASR **off**, even if the profile sets one, so the panel always shows what is in effect.
**Test connection** sends 0.5 s of silence to the saved endpoint and reports `ok`, time and status.

## 3. Endpoints used

| Feature | Called by | Endpoint | When |
|---|---|---|---|
| Final transcript (P0-1) | host | `POST {remoteAsr.baseUrl}/audio/transcriptions` | each finished utterance |
| Live caption (P1-7) | host | same | every `partialIntervalMs` while speaking, at most 1 in flight |
| Test connection (P0-3) | host | same | button press (10/min limit) |
| Sentence audio | host | `POST {openaiTts.baseUrl}/audio/speech` | each sentence (or stream fallback) |
| Streaming audio (P1-6) | host | `WS {openaiTts.baseUrl → ws}/tts/stream` | each sentence, one shared socket |
| Talker (P2-9/10, optional) | host | dsh llm service, or `POST {talker.baseUrl}/chat/completions` | only with `useTalker: true` |
| Latency report (P1-5) | browser → own host | `POST/GET /voice-mode/latency` | only with the telemetry flag |
| Status question (P2-9) | browser → own host | `POST /voice-mode/status-query` | only when the feature is on and a turn runs |

All outbound requests are made by the **host** process with `redirect: 'error'`, so the browser never talks
to Maya directly and keys never reach the browser.

## 4. Failure modes

| Failure | What the user sees and hears | What is sent to the agent |
|---|---|---|
| Maya STT down, timeout or HTTP error | notice "Maya ASR unavailable"; spoken notice once per failure streak | **nothing** (`onFailure: drop`) or the local SenseVoice text (`local`) |
| Maya STT returns empty text | nothing | nothing (treated as no speech) |
| Live caption request fails | caption stops updating | nothing (captions are never sent) |
| Stream socket fails / no audio in 3 s | sentence plays via HTTP; streaming rests 30 s | n/a |
| Stream breaks mid-sentence | sentence ends early (no repeat) | n/a |
| Maya rejects `speed` (default rate 1.1) | engine retries without `speed` once, then never sends it | n/a |
| Talker slow or down | template line is spoken instead | n/a |
| Approval or question on screen | spoken announcement | **voice never approves or denies** |

## 5. Privacy and trust boundary

- Audio and transcripts go only to the URLs you configure. Nothing is sent off-machine by default.
- Keys (`remoteAsrApiKey`, `openaiTts.apiKey`, `talker.apiKey`) live in the host's 0600 settings file or
  the profile. GET responses blank them; logs pass through `redactSecrets`.
- The talker receives redacted text (`redactSecrets`) and only when a feature sets `useTalker: true`.
- Latency telemetry stores durations and a language tag only, never transcript text.
- Any default that would send data off-machine is a human decision (see ADR-0013 addendum).

## 6. Measured latency

Synthetic baseline, 2026-12-18 (TTS-generated questions, not real voice; see `maya-latency-baseline.md`):

| Stage (p50 / p95, ms) | Hindi / Hinglish | English | Target |
|---|---|---|---|
| Remote STT | 344 / 503 | 153 / 373 | final < 600 |
| Transcript → first LLM token | 174 / 233 | 167 / 221 | |
| First sentence → first TTS byte (HTTP) | 91 / 96 | 84 / 100 | |
| End of speech → first audio (sum) | 607 / 789 | 420 / 617 | < 1500 |

Streaming TTS (P1-6), 5 Hinglish sentences, voice Nivedita, two runs: first audio 47–51 ms average over
the WebSocket, against 1850–1858 ms for the whole sentence over HTTP.

**Not yet measured:** real-voice sessions (20 Hindi + 20 English turns) through the browser and dsh.
Real turns include VAD silence, the endpoint wait and the auto-send wait, so they will be slower than the
baseline. Turn on the telemetry flag (`localStorage.setItem('dsh-voice-mode.telemetry','1')`) and read
`GET /voice-mode/latency` after the session.

## 7. Human checkpoints

| Step | Owner |
|---|---|
| Build, tests, typecheck, measurements | agent |
| Review each feature commit | human |
| 10-minute real voice session (Hindi + English) with telemetry on | human |
| Approve the merge and push | human |
| Any default that sends data off-machine | human |
| Record the real-voice ASR set (consent, `test/fixtures/hinglish/real/`) and run `eval-asr.mjs` on it | human |

## 8. Hinglish ASR evaluation (B1)

Fixture set `plugin/dsh-voice-mode/test/fixtures/hinglish/`: 66 short clips (22 Hindi, 22 Hinglish, 22 English)
with Zappian vocabulary, made with Maya 2 TTS (6 voices, 16 kHz mono, 5.5 MB). The manifest file lists id,
language, voice, reference text, file, duration and SHA-256 per clip, and marks the source as TTS-generated. Real voices go
in `real/` (format and consent rules in its README; `*.wav` is git-ignored there).

`scripts/eval-asr.mjs` sends every clip through `remoteTranscribe` (`src/remote-asr.ts`), so the request is the
plugin's own (16 kHz PCM16 WAV, multipart, no redirects, optional key from `$EVAL_ASR_API_KEY`, never printed).
It reports, per language and overall: strict WER, transliteration-insensitive WER, CER, S/D/I counts, exact
matches, request latency p50/p95, and how often each vocabulary term (ClickGo, zp2trk, s1–s7 …) was heard.
With `--presets team-zappian` (and/or `--replacements rules.json`) it also scores the text after the plugin's
replacement rules ("replaced" variant).

| Mode | Command | Network |
|---|---|---|
| Real ASR (manual) | `node scripts/eval-asr.mjs --base-url http://<maya-host>:8201/v1 --model maya-transcribe --presets team-zappian --out-json r.json --out-md r.md` | Maya STT, sequential |
| Stub (CI) | `node scripts/eval-asr.mjs --stub identity` or `--stub corrupt` | local 127.0.0.1 stub only |
| Re-score | `node scripts/eval-asr.mjs --rescore r.json --presets team-zappian` | none |
| Gate | add `--baseline test/fixtures/hinglish/baseline.json [--tolerance 0.02]` | — |

The gate compares every variant × scope × metric (WER, WER translit, CER) present in both runs and exits 1 when
one rose by more than the tolerance (absolute, default 2 points). Exit 3 = some requests failed
(`--allow-failures` to score them as empty).

**Normalisation** (same for reference and hypothesis; code and full list in `scripts/asr-eval-core.mjs`):
NFC, zero-width characters removed; Devanagari nukta removed, chandrabindu → anusvara, Devanagari digits → ASCII;
lowercase; `₹N`/`Rs N` → `N rupees`, rupee words → `rupees`, `%` → `percent`, `a.m.` → `am`; thousands separators
removed; ordinals `15th` → `15`; `10:30` → `10 30`; English number words → digits (`fifty thousand` → `50000`);
`hazaar/हज़ार` → thousand; unambiguous Hindi number words → digits (`do/दो` only before lakh/crore/thousand,
because it also means "give"); `N lakh` / `N crore` → digits; punctuation (incl. `।`) and symbols removed.
**Translit mode** maps each Devanagari word to Latin and both sides to a loose consonant key (`karo` = `करो`,
`payout` = `पेआउट`). It is lenient on purpose (it can merge `hai` and `ho`), so it is reported next to strict
WER, never instead of it. **CER** is over code points of the normalised text without spaces.

**Baseline** (2026-12-19, TTS audio, real-voice WER still required): `docs/maya-asr-baseline.md`,
`test/fixtures/hinglish/baseline.json`. Headline: WER translit 16.0% Hindi / 15.2% Hinglish / 16.7% English;
strict WER on Hinglish is 72.8% because Maya writes Hindi words in Devanagari. Main misses: ClickGo, zp2trk,
sub IDs (`s one`, `s 2`), `post back`.

CI: `test/eval-asr.test.mjs` checks the WER maths on hand-computed cases, the normalisation rules, the fixture
set (count, languages, voices, format, hashes, size), and runs the script end to end against the stub
(identity = 0, corrupt = 5/13 by hand, gate exit codes, re-score).

### Preset proposal (B1)

The baseline showed Zappian words that Maya splits or mishears. Added to the `team-zappian` preset (`src/asr-presets.ts`,
separate commit): `cligo`/`cliggo`/`clickto` → ClickGo, `zp to` → zp2trk, `post back`/`post bag` → postback,
`post backs`/`post bags` → postbacks, sub IDs `s 2` / `s एक` / `एस 3` / `s two` … → s1–s7, `यूआर l` / `यू rl` → URL.
Left out on purpose: `s one` (the replacer ignores spaces inside a spelling, so it would turn the Hinglish word
"sone" into "s1"); `ई bc` for EBC and `ज़ेपी डोटर के` for zp2trk (seen once, too specific).

Re-scored on the same Maya output (66 TTS clips, "replaced" variant, before → after):

| Scope | WER | WER (translit) |
|---|---|---|
| overall | 40.1% → 33.5% | 15.1% → 8.8% |
| hi | 31.4% → 26.0% | 16.0% → 10.7% |
| hinglish | 72.8% → 67.1% | 15.2% → 9.5% |
| en | 17.3% → 8.6% | 14.2% → 6.2% |

Vocabulary heard correctly after replacement: ClickGo 2/5 → 4/5, postback 2/5 → 5/5, sub IDs 0/11 → 8/11,
zp2trk 0/3 → 1/3. **Caveat:** the rules come from the same clips they are scored on, so this is an upper bound;
the real-voice set must confirm it. `baseline.json` now stores the after-numbers, so the gate locks them in.

## 9. Hinglish acoustic fixtures (B2)

ADR-0005 asks for fixed audio, expected labels and a deterministic replay. What exists today: the echo-gate bench
(synthetic, `scripts/bench-echo-gate.mjs`), the endpoint text corpus (`test/endpoint-hesitation.test.mjs`,
Chinese) and the backchannel matcher tests. B2 adds the Hinglish side:

| Part | Content |
|---|---|
| `test/fixtures/hinglish-acoustic/` | 18 Maya-TTS clips (1.3 MB): 5 endpoint clips ("Matlab…", "Aur phir…", "तो…", "So…" + 0.7 s or 2 s pause + the rest), 5 barge-in clips ("Ruko ruko…", "Nahi nahi…", "Haan lekin pehle postback check karo"), 8 backchannels ("Haan", "Accha", "Hmm", "Ok", "Theek hai", "हाँ जी", "अच्छा अच्छा", "Haan haan"). Each clip has expected labels, speech/silence spans, and what Maya Transcribe returned (recorded once with `scripts/observe-acoustic-fixtures.mjs`). |
| endpoint text corpus | 20 incomplete Hinglish/Hindi/English samples (end on matlab, aur, toh, ka, par, so, um …) and 16 complete ones, 4 of them tricky ("Check karo phir", "Theek hai to"). |
| `src/hinglish-turn-cues.ts` | Candidate rules, **not wired in**: whole-utterance Hinglish backchannel match (tolerates Maya's stray trailing " l"), and a continuation-tail check. |
| `test/hinglish-acoustic.test.mjs` | Locks today's results and evaluates the candidates (no network, no models). |

**Findings (locked in the test):**

- Endpointing: with the default `silenceMs` 1500, a 0.7 s pause is safe; a 2 s pause after "matlab" / "aur phir" /
  "तो" / "so" splits the request into two turns, because the confirm window after the VAD is 200 ms and the
  continuation list (`CONJUNCTION_TAIL`) is Chinese only. The candidate tail rule (800 ms after a tail word) keeps all
  five as one turn on the reference text and causes 0 early cuts on the 20 incomplete text samples, at the cost of
  waiting on the 4 tricky complete ones.
- On Maya's own text for the first part, the candidate still fails twice: Maya heard the isolated "तो" as "2" and
  "So" as "सौ".
- Backchannel: upstream `matchBackchannel` knows only "ok"/"yeah"/"um" and Chinese words, so "haan", "accha", "hmm",
  "theek hai" — and even Maya's "okay" — would count as barge-in. The candidate matcher hits 8/8 backchannels
  (reference and Maya text) and 0/5 barge-in clips.
- Maya appends a stray Latin " l" to short Hindi answers ("हाँ l", "ठीक है l"); it looks like a mis-rendered danda.

**Gaps (need a decision, not done here):**

1. The upstream decisions see the built-in zipformer text (Chinese/English only). For Hindi speech that text is
   noise, so wiring the candidate rules into `endpointConfirmMs` / `matchBackchannel` alone would not help. Options:
   feed the P1-7 preview text into the endpoint and barge-in decisions, or add a Hindi-capable streaming recognizer.
2. No VAD / echo-gate replay for these clips: they are TTS audio without a TTS reference track, and ADR-0005 §0.5
   says VAD-layer fixtures must be real recordings. Real office recordings (with consent, `record: full`) are needed.
3. The stray " l" could be stripped in `remote-asr.ts` after Devanagari text; not done (runtime change).


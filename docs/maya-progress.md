# Maya patch: progress log ("final, production-ready" spec)

Spec: `dsh-voice-final-spec` (stages A–F). Base commit 0945050. Built by 9 parallel agents (one git branch each,
`maya2/*`), reviewed and merged into `maya-patch` one by one, each merge re-checked (typecheck, lib drift, doc
anchors, full suite). Per-agent detail logs are in `docs/maya-progress/`.

## Status by item

Legend: ✅ done and tested · 🟡 done, needs a human check/decision · ⛔ gap (host API missing)

| Item | Status | Evidence | Needs a human |
|---|---|---|---|
| A1 host allowlist | ✅ | 23 tests; every remote call path (ASR final/preview/test/wake-check, Maya TTS HTTP+WS, talker) checked; DNS pinned | approve `allowedHosts` list; **upgrade note: LAN Maya is refused until listed** |
| A2 voice policy | 🟡 | 46 risky / 34 safe phrases (en/hi/Hinglish); only an on-screen trusted click sends | approve risky/safe word lists; real-browser card check |
| A3 read-back | 🟡 | >25 words or risky → spoken read-back + on-screen Send/Edit | confirm "standard mode still holds when read-back on" |
| A4 speaker verification | 🟡 | TTS-voice proxy: owner accept 98.8 %, other reject 95.4 % at 0.66; +25 ms | enrol real voices, measure ≥95 % both ways, tune threshold |
| A5 voice audit log | ✅ | JSONL 0600, 14-day retention, no audio; policy, drops, status, router, speaker drops recorded | — |
| A6 threat model | 🟡 | `docs/maya-threat-model.md` | review; flip "planned" rows to "exists" (all now merged) |
| B1 Hinglish WER set | 🟡 | 66 TTS clips; baseline strict WER hi 31 % / Hinglish 73 % (script) / en 20 %; translit WER ~16 %; CI stub gate | record real-voice set; approve preset spellings |
| B2 acoustic fixtures | 🟡 | 18 clips + 36 text samples; candidate Hindi turn-cue rules (not wired) | decide how to wire Hindi endpoint/backchannel |
| B3 diagnostics page | ✅ | Settings → Advanced → Diagnostics, redacted copy | — |
| B4 circuit breaker | ✅ | 3 failures → down 30 s, one notice, probes, auto-recovery | — |
| B5 soak test | 🟡 | 45 s CI run passes; full 2-hour result: see below | — |
| C1 router | 🟡 | 0 % wrong route with Qwen idle, 22.6 % when Qwen busy (timeouts → agent); 0 risky→chat ever | choose: reserved talker slot / small router model / longer timeout |
| C2 talker | ✅ | ≤60 tokens, ≤2.5 s, read-only context, barge-in abort, template fallback | — |
| C3 natural progress | ✅ | opt-in `progressSpeech.useTalker` | listen and decide |
| C4 metrics | ✅ | 62-utterance labelled set + `eval-router.mjs`; counters on Diagnostics | real-voice wrong-route rate |
| D1 WebSocket transport | 🟡 | works on all 12 dsh versions; all race guards kept; 15 race suites re-run over WS | browser + phone-over-Tailscale check; keep `auto`? |
| D2 echo / noise | 🟡 | device classification + barge-in floors; `docs/maya-aec-checklist.md` | fill in the checklist on real devices |
| D3 emotion → Maya | ✅ | Maya has no style control (probed); per-tag voice/text map, default off | choose a map by listening |
| D4 speech normalisation | 🟡 | 124 table cases; ₹/lakh/crore/dates/times/code | listen; approve reading rules |
| E1 HTTPS for phones | 🟡 | cert script + guide; dsh `tls` from 0.2.1 (proxy before) | run script, install CA on phones |
| E2 mobile UX | 🟡 | push-to-talk pad, wake lock | Android Chrome over Tailscale test |
| E3 wake word | 🟡 | asr-prefix fallback 36/36 on tuning set; KWS has no Hindi | 1-hour office false-wake test |
| E4 talk to other sessions | 🟡 | works via dsh session APIs (feature-detected); 0.1.x: only open sessions | real dsh check |
| E5 presets | 🟡 | default/office/offline/remote-phone, preview + undo | approve preset contents; ⛔ partial: `session-log-deepseek` upload switch is private, so `offline` can only say "loaded" |
| F1 versions/releases | ✅ | `<upstream>-maya.<n>`, `maya-release.yml` (GitHub Release + SHA-256, never npm) | bump version + tag (human) |
| F2 CI | ✅ | `maya-ci.yml`: Node 22/24 suite, ASR stub gate, short soak, anchors, audit | — |
| F3 upstream | 🟡 | `docs/maya-upstream-sync.md` with a 5-PR plan | open the PRs (human) |
| F4 operations doc | ✅ | `docs/maya-operations.md` | — |

## Integration fixes made while merging (not in any single branch)

- Voice router uses the same risky-word classifier as the voice policy (A2) and writes to the audit log (A5).
- Speaker-verification drops are written to the audit log.
- Router counters are shown on the Diagnostics page.
- Talker = circuit breaker → talker → allowlisted fetch (B4 + A1 together).
- Wake-phrase checks go through the allowlist like every other remote ASR call (was: loopback only).
- Maya TTS stream: allowlist guard and breaker both applied.
- Upstream `release.yml` no longer publishes `-maya` tags to npm.

## Final gate (integrated branch)

| Check | Result |
|---|---|
| Host + client typecheck (after the last merge) | pass |
| Full suite, Node 22.23.2 (after the last merge) | 173/173 files pass |
| lib drift | pass |
| Doc anchors | exactly at baseline (DRIFT 0/0, undecidable 110/110) |
| Full suite, Node 24.24.0 on the integrated branch | **not run** (stopped on request); each branch passed on Node 24 before merging |
| typecheck-dual (12 dsh versions) on the integrated branch | **not run** (stopped on request); each branch passed before merging |
| B5 full 2-hour soak | still running in the b345 worktree at the time of writing |

Run before a release: `node scripts/run-tests.mjs` on Node 24 and `bash scripts/typecheck-dual.sh` (Maya CI does both).

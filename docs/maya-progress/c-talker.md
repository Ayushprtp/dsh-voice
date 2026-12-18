# Maya progress — agent c-talker (C1, C2, C3, C4, E4)

Branch `maya2/c-talker`, based on 0945050. Date 2026-12-18.

## C1 Router (`src/voice-router.ts`, `POST /voice-mode/route`)

- **What changed.** Every final voice transcript goes to the host router when `/config` says `voiceRouter: true`.
  Order: guards (command draft, pending approval/question → `task`) → control words (en / hi / Hinglish) →
  status (existing `StatusResponder`) → risky guard (local list + optional `classify` callback) → talker LLM
  (strict JSON `{route, confidence}`, `response_format: json_object`, reasoning off, `routeTimeoutMs` 800) →
  `chat` answered by the talker, `task` / `detail` = not handled (normal prompt / steer path; the A2 policy
  hooks after this). `/status-query` is kept for compatibility; with the router on, the client asks `/route` only.
  Each decision calls the optional `audit?.record(...)` (local `VoiceAuditSink` copy of the A5 contract).
  Config `voiceRouter: { enabled: 'auto', llm: true, minConfidence: 0.7, routeTimeoutMs: 800, llmMaxWords: 30,
  controlWords: {}, contextTurns: 6, riskyWords: [] }`.
- Control actions: stop → client `stopReading` + abort talker calls; repeat → re-enqueue the last spoken line;
  slower/faster → runtime rate ±0.15 within 0.7–1.6, or a polite "this voice can't change its speed" when the
  engine reports `speedUnsupported` (Maya stream always; Maya HTTP after its first `speed` 400); louder/quieter →
  client gain node (0.2–2×); new / switch / tell session → E4 in the browser.
- Router LLM and chat call only an explicit `talker.baseUrl` (`requireBaseUrl`) — never dsh's own llm service
  (rule 4). One 1-token warm-up call when voice mode starts (at most once a minute) primes the prompt cache.
- Idle-time replies (chat / control lines with no agent turn) call `queue.noteTurnEnd` so `tts-idle` still fires.
- **Tests.** `test/voice-router.test.mjs` 23 cases: every route, all control words in 3 scripts, instructions
  never match, strict JSON parse, timeout/error/parse/low-confidence/unavailable/long → task, risky never chat
  (local guard, classifier, failing classifier), pending approval and approval-arriving-mid-call → task with
  nothing spoken, barge-in abort, chat fallback, readAloud off, tell-session risky confirm, rule 2 off paths,
  metrics, warm-up, talker options, host/client wiring.

## C2 Talker for `chat`

- `TalkFn` gained optional per-call options (`signal`, `maxTokens`, `timeoutMs`, `json`, `raw`, `requireBaseUrl`,
  `temperature`); existing callers are unchanged. Chat: ≤ 60 tokens, ≤ 2.5 s, context = the last `contextTurns`
  lines (user utterances + spoken lines) and redacted recent tool results from the turn tracker; no tools.
  Barge-in (`/cancel`, focus change, session switch) aborts the request and drops a late answer. Failure /
  timeout → a fixed line (`CHAT_FALLBACK`, Hinglish or English).

## C3 Natural progress (`src/progress-talker.ts`)

- `progressSpeech.useTalker` (default false). On a new model step with fresh tool results, the talker gives one
  sentence about the finding. It takes a line from the same budget as the template lines
  (`ProgressSpeaker.reserve`, `minGapMs` / `maxPerTurn`); the step's first answer text aborts it and a late reply is
  dropped; turn end and barge-in abort it. Tests: `test/progress-talker.test.mjs` (5).

## C4 Metrics and evaluation

- `VoiceRouter.snapshot()`: total, counts by route, answered without the agent (count and %), LLM calls,
  fallbacks (timeout/error, parse, low confidence, unavailable), risky forced to task, pending forced to task,
  chat fallbacks, router and talker latency p50/p95 (window 200). B3 Diagnostics can read it (not wired into a
  page here — that is B3's item).
- `test/fixtures/router/labelled.json`: 62 utterances (en 29, Hinglish 28, Devanagari 5): control 15, status 6,
  chat 14, task 23 (9 risky), detail 4.
- `scripts/eval-router.mjs`: stub mode (oracle LLM stub, measures the rule stage; CI-safe) and `--live`.
  Wrong route = local vs agent mismatch or wrong local route (task ≈ detail). `--gate` exits 1 at ≥ 5 %;
  risky-as-chat > 0 always exits 1.

Results (sequential; 31 LLM calls per live run; Qwen `qwen4-35b-a3b` at `<maya-host>:8091`):

| Run | Conditions | Wrong route | Exact route | Risky as chat | Router p50 / p95 | Answered without agent |
|---|---|---|---|---|---|---|
| stub | rules + oracle | 0/62 (0 %) | 100 % | 0 | – | 56.5 % |
| live 1 | cold prompt cache, no warm-up yet | 4/62 (6.5 %) | 93.5 % | 0 | 335 / 802 ms | 50 % |
| live 2 | warm | 0/62 (0 %) | 100 % | 0 | 318 / 328 ms | 56.5 % |
| live 3 | with warm-up; Qwen busy (1 slot processing another job; a 1-token request took > 15 s) | 14/62 (22.6 %) | 71 % | 0 | 801 / 802 ms | 33.9 % |
| live 4 | with warm-up; Qwen idle again (the warm-up call itself timed out at 2.5 s but primed the cache) | 0/62 (0 %) | 100 % | 0 | 316 / 341 ms | 56.5 % |

All wrong routes in every run were chat utterances that timed out and went to the agent (safe direction).
Target "< 5 % wrong" is met when Qwen answers within 800 ms (runs 2 and 4); the warm-up removes the cold-cache misses of run 1. **Risky-as-chat was 0 in every run.**

## E4 Talk to other sessions (`src/voice-sessions.ts`)

- Host API investigation: the client `sessions` service (session-controller) gives `list.getSnapshot()` (ids,
  titles, `origin`, `parentId`), `binding(id).session.prompt(content, 'queue' | 'steer')`, and from 0.2
  `using(id, { source }, op)` for a session not open on screen. Archived ids come from the optional `workspaces`
  service (`archivedSessionIds`). UI navigation: `uiWorkspace.openSession` / `startSession` (0.2+), or
  `sessions.open` / `create` (0.1.x). All are feature-detected with `ctx.get` / `typeof` (no new hard inject).
- Behaviour: one clear title match → deliver (queue when idle, steer when running) or open; several / none →
  on-screen picker (plain DOM modal, nothing chosen without a click); risky message → on-screen confirm;
  archived / subagent → refused with a notice. Tests: `test/voice-sessions.test.mjs` (6) with 0.3-shape and
  0.1-shape fakes.
- **Gaps (documented, not blocking):** no title search API (we match titles ourselves); no sender attribution —
  the message appears as an ordinary user message in the target session; `using`/`retain` do not exist before
  0.2, so on 0.1.x only a session already open (bound) can receive a message (else "not sent" notice);
  `SessionReferenceSource` is a closed type union — we pass `'dshVoiceMode'` at runtime (not type-checked; the
  client is untyped `ctx`). The 0.1.1-rc.2 session controller package is not published, so its runtime shape is
  unverified; everything degrades to a notice.

## Check results

See the final report of this agent (typecheck host/client, suite on Node 22 and 24, lib drift, doc anchors,
dual typecheck).

## Open risks / needs a human

- **Shared Qwen contention.** Under load every routing call times out and all small talk goes to the agent.
  Options for a human: a reserved Qwen slot for the talker, a small dedicated router model, or a longer
  `routeTimeoutMs` (adds latency to every task utterance). Decision needed.
- **Real-voice wrong-route rate not measured** (Definition of done needs a human-run session with 20+ turns per
  language). The labelled set is typed text, not ASR output.
- Control words are heuristics: "bas" alone = stop; "dheere" = slower but "dheere bolo" = quieter (as specified).
  A human should review the control and risky word lists (risky list is broad on purpose: "run", "send", "post").
- `mode: once`: a router-handled utterance does not start the once-wait, so the mic stays open; acceptable for
  now, review with the mobile UX work (E2).
- Not tested in a real browser / dsh build: the picker modal, volume gain node and session services were tested
  with fakes only. Needs a manual check on dsh Web, Android Chrome and dsh Desktop.
- The picker strings are in the zh/en UI dictionary; spoken lines are Hinglish/English only.

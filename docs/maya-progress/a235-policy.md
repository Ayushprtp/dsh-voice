# Progress: a235-policy (A2 voice policy, A3 read-back, A5 voice audit log)

Branch `maya2/a235-policy`, base 0945050. Date 2026-12-18/19.

## Investigation: dsh permission presets / plan mode

- `@deepseek-ai/dsh-permission-presets` and `@deepseek-ai/dsh-plan-mode` are on npm for every version in
  `>=0.1.1-rc.2 <0.4.0-0` (checked with `npm view … versions`, tarballs of 0.1.1-rc.2 and 0.2.0-rc.2, and the
  0.3.0-rc.4 source).
- Not used: API shape differs (`current(events)` → `current(session)`), both are optional services, preset
  names are deployment config, a switch persists for the whole session and overrides the user's choice, and
  plan mode is guidance only. Implemented the on-screen confirm path instead. Details:
  `docs/maya-integration.md` §11 "Host API gap".

## A2 voice permission policy + A3 read-back

What changed:
- `src/voice-policy.ts` (new): `classifyVoicePrompt(text, cfg)` (signature per brief), `decideVoicePrompt`,
  built-in risky patterns (English, Devanagari, romanised Hinglish; word / `stem*` / phrase), built-in safe
  phrases (`drop-down`, `push notification`, `git status`…), spoken lines (Hinglish / English).
- `src/voice-guard-route.ts` (new): `POST /voice-policy`, `POST /voice-policy/decision`, `GET /voice-audit`
  handlers; guards = loopback unless allowLan → method → same origin → rate limit. Rate limit on the policy
  route = hold (fail closed).
- `src/voice-confirm-card.tsx` (new): Send / Edit / Cancel card; decides only on `event.isTrusted` clicks.
- `src/client.tsx` (hooks): guard branch in `submitDraftNow` right after the P2-9 status check; bus methods
  `voicePolicy` (fail closed → `unchecked`) and `voicePolicyDecision`; `decideVoiceHold` in MicButton;
  card rendered in `VoiceStatusBar`. `/config` flag `voiceGuard` passed through only when true.
- `src/index.ts` (hooks): schemas `voicePolicy`, `readBack`, `voiceAudit`; route registration; `voiceGuard`
  flag in `/config` only when on.
- Config: `voicePolicy { mode: 'auto', riskyPatterns: [], safeTools: [] }`,
  `readBack { enabled: 'auto', minWords: 25, maxSpokenWords: 12 }`.
- Decisions taken: `standard` mode = never hold on risk (audit only); read-back on also holds risky prompts
  (spec A3 "or risky"); with the Edge TTS engine the user's words are not quoted (rule 4); commands starting
  with `/` are also checked; spoken words while a card is open are appended to the draft and held (no host
  call).

Tests: `test/voice-policy.test.mjs` — 17 cases: 46 risky phrases (en / Hinglish / Devanagari), 34 safe phrases
(incl. "status update dikhao", "drop-down fix karo"), stem/whole-word edges, config extras, effective mode,
strict/standard lines in both languages, read-back thresholds (25 → pass, 26 → hold), routes (guards,
fail-closed, decision only records), client branch in a sandbox (flag off → no request; hold → card; pass →
normal path once), rule 1 ("haan", "yes", "send", "haan bhej do", "हाँ भेजो"… with a card open never send),
trusted-click only, decide handler (send / edit / cancel).

## A5 voice audit log

What changed:
- `src/voice-audit.ts` (new): `VoiceAuditEntry`, `VoiceAuditSink` exactly as in the brief; `VoiceAuditLog`
  (node:fs/promises, serialised write chain, dir 0700, files 0600, `redactSecrets`, 2000-char cap, unknown
  fields dropped), retention prune on start and daily.
- Location: `<profile home>/voice-audit/YYYY-MM-DD.jsonl` (sibling of `voice-mode.settings.json`), UTC day.
- Records: policy route (`held`, `sent`), card clicks (`confirmed`, `edited`, `dropped`, `held`), P0-1 drop
  (`dropped`), P2-9 (`status-answered`).
- `src/voice-audit-view.tsx` (new): read-only "Voice log" in Settings (Remote ASR group), shown only when
  GET /settings carries `voiceAudit: true`. UI text uses the zh + en dictionary keys `voiceHold*` and `voiceLog*`.
- Config: `voiceAudit { enabled: 'auto', retentionDays: 14 }`.

Tests: `test/voice-audit.test.mjs` — 9 cases: defaults/rule 2 (no dir created when off), JSONL shape,
permissions 0700/0600 under umask 0, redaction + no audio fields, retention across a day change, read order,
GET route guards, wiring of the three record sources.

## Check results

| Check | Result |
|---|---|
| host typecheck (`tsconfig.json`) | pass |
| client typecheck (`tsconfig.client.json`) | pass |
| full suite, Node 22.23.2 | 137/137 files pass |
| full suite, Node 24.24.0 | 137/137 files pass |
| `check-lib-drift` | consistent |
| `check-doc-anchors` | DRIFT 0/0, undecidable 110/110 |
| `typecheck-dual.sh` (all dsh lines) | pass; no package.json / lockfile change |

Real-service check: Maya TTS `/v1/audio/speech` synthesised "Aap keh rahe ho: database mita do Screen pe confirm
karo." (200, 2.1 s) and "Please confirm on screen." (200, 1.3 s), voice Nivedita. One request each.

## Open risks

- Keyword matching, not intent: negations ("don't delete") are held; risky requests without a listed word
  pass. Tune `riskyPatterns` / `safeTools` from the voice log.
- `llmCorrect` (off by default) runs after the check; a correction that adds a risky word is not re-checked.
- The card is in the voice status bar; on a narrow phone screen it was not tested in a real browser.
- Code for A2, A3 and A5 is in one feature commit: they share the route module and the same `submitDraftNow`
  hook, so a split would not build on its own.

## Needs a human

- Review and approve the built-in risky / safe pattern lists (spec §4: human approves voice policy patterns).
- Real-browser check on desktop Chrome and Android Chrome: card shows, Send / Edit / Cancel work, spoken
  "haan" does not send.
- Decide whether `standard` should still read back risky prompts when read-back is on (current: yes).

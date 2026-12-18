# Progress: b345-health (B4 circuit breaker, B3 diagnostics, B5 soak)

## B4 — Circuit breaker + health checks

**What changed**
- New `src/service-health.ts` (`ServiceHealth`: `report` / `isDown` / `snapshot` / `claimNotice` / `port`,
  `healthTalker`, `httpGetProbe`), `src/service-health-host.ts` (probes + spoken lines), `src/health-lines.ts` (`HEALTH_NOTICES`)
  (Hinglish / English / Chinese lines).
- Hooks (small): `asr-host.ts` (`remoteAsrDown`, `onRemoteAsrOutcome`; the gate gets an `isDown` check),
  `remote-asr.ts` (`RemoteAsrGate` optional `isDown` → `failed` + `skipped`), `tts-openai.ts` and
  `tts-maya-stream.ts` (optional `health` port), `index.ts` (wiring + `serviceHealth` config schema),
  `build.mjs` (d.ts appended at the end).
- Config `serviceHealth: { enabled: 'auto', failuresToTrip: 3, downForMs: 30000, probe: true, recoveryNotice: true }`.
- One notice per outage across STT + TTS: the P0-1 streak notice and the breaker notice share one slot.

**Tests**: `test/service-health.test.mjs` (23). Full suite 136/136 on Node 22; lib-drift OK; doc anchors exact.

**Open risks**
- The openai engine keeps its own 30 s cooldown after a single failure, so with Maya TTS down the breaker
  needs ~3 cooldown cycles (about a minute) before it trips and speaks; audio already comes from the local
  fallback during that time. Not changed, to keep upstream behaviour.
- A probe counts any HTTP status below 500 as "up" (e.g. a wrong key = up; the next real request fails again
  and re-trips without a second notice).
- Chinese notice is chosen only for a Chinese Edge/Kokoro voice when no Latin-script final was seen.

**Needs a human**: listen to the three spoken lines on the real Maya voice; confirm `recoveryNotice: true`
as default is wanted in the open office.

## B3 — Diagnostics page

**What changed**
- New `src/diagnostics.ts` (payload type, `redactDiagnostics`, `diagnosticsMarkdown`, `DiagnosticsProvider`),
  `src/diagnostics-host.ts` (`GET /voice-mode/diagnostics`, plugin/dsh version lookup, model-dir check),
  `src/diagnostics-view.tsx` (`DiagnosticsSection`, in Settings → Advanced). Hooks: route + `diagnosticsProviders` array in
  `index.ts`; one section line in `settings-form.tsx`; zh/en strings.
- Shown only when remote ASR is configured (rule 2). The route itself makes no network call.

**Tests**: `test/diagnostics.test.mjs` (9): redaction (keys, bearer, URL credentials/query, transcript keys,
home dir), markdown, route guards + rule 2, providers (incl. a throwing one), rendered section text, wiring.

**Open risks**
- dsh version is best effort (`DSH_VERSION` env, else `node_modules/@deepseek-ai/dsh-host-webserver` above the
  dsh entry); may show `null` on some installs.
- "Downloaded" for VITS/Kokoro = directory present and non-empty (not a checksum check).
- No provider is registered yet: the integrator pushes A2/A5/C `snapshot()` providers into `diagnosticsProviders`.

**Needs a human**: look at the section in dsh Web once (layout on narrow screens / phone).

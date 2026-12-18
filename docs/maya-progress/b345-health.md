# Progress: b345-health (B4 circuit breaker, B3 diagnostics, B5 soak)

## B4 — Circuit breaker + health checks

**What changed**
- New `src/service-health.ts` (`ServiceHealth`: `report` / `isDown` / `snapshot` / `claimNotice` / `port`,
  `healthTalker`, `httpGetProbe`), `src/service-health-host.ts` (probes + spoken lines), `src/health-lines.ts`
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

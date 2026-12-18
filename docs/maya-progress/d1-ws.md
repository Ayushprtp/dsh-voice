# D1 — Voice WebSocket transport (ADR-0004) — progress (agent d1-ws)

## Investigation: host API

- `WebServer.registerUpgrade(route: WebUpgradeRoute): () => void` exists in **every** dsh line of the
  support range. Checked in the published `lib/types/index.d.ts` of 0.1.1-rc.2, 0.1.2-rc.1, 0.1.5-rc.3
  (installed), 0.2.0-rc.2 and 0.3.0-rc.4; the other versions of `scripts/typecheck-dual.sh` are covered by the
  dual typecheck (12/12 pass with the new code).
- A plugin reaches it as `ctx.webServer.registerUpgrade({ path, handler })` (same service as `register`).
  dsh dispatches by exact pathname; an unknown path is `socket.destroy()`ed.
- Differences: 0.3 adds an optional `auth` (default `required`, same default as every HTTP route the plugin
  registers — the plugin sets `auth` nowhere) and a 4th handler argument `peer`; the plugin ignores both, so
  one handler fits all versions. The harness source (`packages/host/webserver/src/index.ts`) shows 0.3 runs the
  same authorization (`webserver/authorize`) for upgrades as for HTTP requests.
- Runtime feature detection is kept anyway (`hostSupportsUpgrade`): without `registerUpgrade` the plugin stays
  on HTTP+SSE (tested with a host double that has only `register`).
- No gap: implementation went ahead.

## What changed

- New files: `src/ws-protocol.ts` (wire format), `src/ws-socket.ts` (RFC 6455 server endpoint, no dependency,
  no node built-in imports), `src/ws-transport-host.ts` (upgrade handler, stream/asr carrier, heartbeat,
  resume ring, guards), `src/ws-transport-client.ts` (EventSource drop-in + fetch-compatible `/asr` uplink,
  reconnect/resume, automatic HTTP+SSE fallback).
- Hooks in existing files (small): `index.ts` (`transport` config key + schema, `wsCapture` around the two
  route registrations, `registerUpgrade` effect, `/config` adds `transport: 'ws'` only when on);
  `client.tsx` (`openStreamSource`, `setWsTransport`, `asrFetch`, `fetchAsr` passed to the engine only when
  `/config` says ws); `asr.ts` (`fetchAsr` option, every `/asr` call goes through `asrFetch`, which is
  `fetch` when the option is absent); `build.mjs` d.ts (`VoiceTransport`, `Config.transport`).
- New config key: `transport: 'auto' | 'http' | 'ws'`, default `'auto'` (WS only when remote ASR is set and
  dsh has `registerUpgrade`).
- Design choice: the socket **carries** the existing `/stream` and `/asr` handlers (in-memory req/res), it
  does not re-implement them, so rate limits, session checks, owner/focus/replacement logic and every race
  guard run the upstream code on both transports. No guard was removed (table in the ADR-0004 addendum).
- Not done on purpose: binary TTS downlink (base64 JSON frames kept so the client handlers stay identical);
  the client still uploads every 100 ms (cadence unchanged).

## Tests

- `test/ws-transport.test.mjs` (25): protocol encode/decode, int16 conversion, SSE-write parsing,
  `wsTransportOn`; host off → destroy; origin / Sec-Fetch-Site / LAN / bad handshake / rate-limit guards;
  1009 size cap, 1002 unmasked; ordered events + same-tab replacement; heartbeat both ends; resume with
  replay; resync when the ring lost events; grace expiry cleanup; 429 refusal; uplink request/abort;
  HTTP during reconnect; fallback on open failure (sticky) and on flapping; rule 2 on the real index.ts
  (no `/config` key, upgrade destroyed); `transport: http` / no `registerUpgrade`; auto + remote ASR;
  real routes over TCP: events, `/asr` 403/200, int16 → f32, vadOnly, audio frames, barge-in via `/cancel`;
  TCP drop → resume with replay.
- `test/ws-transport-client-wiring.test.mjs` (5): the real bus (client.tsx) stays on EventSource without
  the host flag, switches to `/voice-mode/ws`, falls back after 2 s, sticky; source wiring of `fetchAsr`.
- `test/ws-transport-real-dsh.test.mjs` (3): plugin mounted on the real `@deepseek-ai/dsh-host-webserver`
  0.1.5-rc.3 booted with cordis — handshake, stream + `/asr` over the socket, unknown upgrade path still
  destroyed by dsh.
- WS race equivalents: 15 existing asr.ts race files re-run with the uplink over the real WS client+host
  (in-memory socket): `test/ws-race-*.test.mjs` (asr-lifecycle-races, finalize-concurrency,
  hold-cancel-watermark, partial-202-retry, barge-in-detect-behavior, barge-in-manual, wake-flow, …). Each
  prints how many `/asr` requests went over the socket and fails if none did. The original files still run
  on HTTP unchanged.
- Results: full suite 153/153 files on Node 22.23.2 and on Node 24.24.0; host + client typecheck; dual
  typecheck 12/12; `check-lib-drift` 一致; doc anchors DRIFT 0/0, 无法判定 110/110.

## Measurements (in-process, honest)

`node scripts/bench-ws-transport.mjs 200 --real-dsh` (loopback TCP, real routes on dsh-host-webserver
0.1.5-rc.3, models/synthesis stubbed):

| p50 / p95 ms | HTTP+SSE | WebSocket |
|---|---|---|
| `/asr` partial 300 ms chunk → reply | 3.12 / 3.69 | 1.38 / 1.87 |
| `/asr` final → reply | 2.53 / 3.00 | 1.20 / 1.49 |
| TTS frame → page event | 0.32 / 0.42 | 0.24 / 0.33 |

Node 24 (node:http dispatcher): partial 3.09 → 1.69 ms, final 1.86 → 1.37 ms, frame 0.36 → 0.26 ms.
These are 1–2 ms: irrelevant against the 1.5 s first-audio target on loopback. The real-world case
(phone over Tailscale, real RTT, browser connection limits) is **not measured**.

## Open risks

- Browser behaviour is tested with Node's WebSocket and an in-memory double, not in Chrome/Edge/Android.
  Node's WebSocket fires only `error` (no `close`) when an upgrade is refused; the client covers that with
  the 2 s open timeout, browsers fire `close`.
- 0.3.x: upgrade requests go through dsh authentication like HTTP routes; checked from source, not run
  against a 0.3 webserver.
- Reverse proxies must pass upgrades for `/voice-mode/ws`; otherwise the fallback keeps HTTP+SSE.
- Resume window is 5 s; the owner-yield grace (8 s) starts only after it, so a dead owner tab yields after
  ~13 s instead of 8 s on the WS path.

## Needs a human

- Try it in Chrome/Edge (desktop) and Android Chrome over Tailscale HTTPS (`wss://`), and on dsh Desktop.
- Decide whether `transport: auto` should stay tied to remote ASR or become `http` until the phone test.
- Real-network latency comparison (phone over Tailscale) with the telemetry flag.

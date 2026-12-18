# Progress: a1-allowlist (A1 host allowlist, A6 threat model)

## A1 — host allowlist for every outbound URL

**What changed**
- New `src/host-allowlist.ts`: `checkOutboundUrl(url, allowedHosts, opts?)` (brief signature; optional 3rd arg is a
  DNS test seam), `parseAllowedHosts`, `guardOutbound`, `guardedFetch`, `createAllowlistedFetch`,
  `pinnedDispatcher`, `closePinnedAgents`, `openAiTtsGuardActive`, `OutboundBlockedError` (code `host_not_allowed`).
- Entries: hostname (exact), `*.suffix` (subdomains only), IPv4/IPv6 (bare or bracketed), IPv4/IPv6 CIDR.
  Loopback always allowed; empty list = loopback only. Always blocked: 169.254.0.0/16, fe80::/10, 0.0.0.0/8, `::`,
  fd00:ec2::254, 100.100.100.200 (IPv4-mapped IPv6 matched as IPv4). Hostname resolved once; listed name may
  resolve anywhere except blocked ranges; unlisted name allowed only if every address is loopback/listed.
- DNS pinning: undici `Agent` taken from the global dispatcher, `connect.lookup` returns the checked IP. Works with
  global `fetch` and global `WebSocket` on Node 22.23 and 24.24 (tested: Host header, TLS SNI, rebinding).
- New host-only Config key `allowedHosts: string[]` (default `[]`); d.ts appended at the end of INDEX_DTS.
  Not in the settings schema, not in GET /settings, not in /config.
- Wired: remote ASR finals + preview (`remoteTranscribe` via `remoteAsrWithAllowlist()` in index.ts), Test
  connection (`probeRemoteAsr` → `error: 'host_not_allowed'`), Maya stream WebSocket (`MayaStreamOptions.guard`),
  OpenAI TTS (`fetchImpl: createAllowlistedFetch(..., openAiTtsGuardActive(...))`), talker (allowlisted
  `fetchImpl`, plus `redirect: 'error'` which it lacked).
- OpenAI TTS rule-2 decision: guarded only when remote ASR is effectively configured OR `allowedHosts` is
  non-empty; otherwise plain global fetch exactly as upstream (cloud presets unchanged).
- Settings: new `GET /voice-mode/remote-asr/host-check` (no input, saved URL, rate-limited 30/min, loopback unless
  allowLan) and `RemoteAsrHostNotice` under the remote ASR URL; Test connection reason `host_not_allowed`;
  zh + en strings. Nothing renders when the URL is empty (rule 2).
- Tests: new `test/host-allowlist.test.mjs` (23 cases). Edited source-lock tests: `remote-asr-settings` (2 regexes
  follow the new wiring) and the esbuild `external` lists of `host-security-behavior`, `settings-load`,
  `preview-error`, `barge-in-detect` (add `node:net`, `node:dns/promises`).

**Test results**: host + client typecheck OK; full suite all files pass on Node 22.23.2 (136/136) and Node 24.24.0 (137/137, the runner lists one more file on 24);
lib-drift OK; doc anchors exact (DRIFT 0/0, undecidable 110/110); typecheck-dual 12/12 dsh versions (host + client), no package.json/lockfile change.
Real services (sequential, 1 request each): Maya STT probe via 127.0.0.1 and via a pinned fake hostname OK
(~220 ms); unlisted host refused with no request; Maya TTS WebSocket via a pinned fake hostname streamed
(first audio ~75 ms), Node 22 and 24.

**Open risks**
- Upgrade: an existing remote ASR / Maya URL on another machine stops working until its host is added to
  `allowedHosts` (fails closed; Settings shows `host_not_allowed`). Office hosts need this config change.
- If the global dispatcher is not an undici `Agent` (custom proxy dispatcher installed by dsh or another plugin),
  requests are checked but not pinned (one warning). A pinned request bypasses a globally installed proxy.
- Loopback is always allowed (SSRF to other services on the same host remains possible for whoever controls the
  config).
- The OpenAI TTS engine wraps a refusal as `openai_unreachable` (upstream file untouched); the status card does not
  say `host_not_allowed` for TTS.
- Remote ASR response body size is not capped (noted in the threat model).

**Needs a human**: approve the `allowedHosts` list per host (Maya host or Tailscale range) and add it to the
profile YAML before deploying this branch.

## A6 — threat model

`docs/maya-threat-model.md`: assets, trust boundaries (browser ↔ host ↔ Maya ↔ LLM ↔ dsh agent), attacks (SSRF,
misheard command, other speaker, replay, key leak, prompt injection, malicious ASR/TTS responses, allowLan, phone
over Tailscale), each control marked Exists / A1 / planned (A2, A3, A4, A5, B4, E1). No `path:line` anchors.
Needs a human: review, and flip "planned" rows only after the parallel items merge green.

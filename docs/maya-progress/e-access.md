# Progress: agent e-access (Stage E: E1, E2, E5, E3)

## E1 — HTTPS for phones

- **Changed:**
  - new script `scripts/make-local-cert.sh`
  - `src/mobile.ts` (new): the secure-context check
  - `src/maya-access-form.tsx` (new): the Settings banner
  - one-line hooks in the settings form (banner) and in the client (error text); strings zh/en
  - docs: `docs/maya-https-phones.md`, README en/zh, CHANGELOG, integration doc §16.1
- **Host API:** dsh-host-webserver `tls: { certFile, keyFile }` exists in 0.2.1-rc.5 and later (checked the
  installed 0.2.1-rc.5, 0.2.2-rc.1/rc.5, 0.2.3-alpha.4, 0.3.0-rc.3/rc.4); not in 0.1.x / 0.2.0 (gap documented:
  use a reverse proxy there). `host` must be a concrete address (no `0.0.0.0`).
- **Tests:**
  - `test/make-local-cert.test.mjs`: SANs, chain, name constraints, file modes, a real HTTPS handshake that trusts only
    the CA file, CA reuse, refusal of a public IP (9 cases)
  - `test/maya-https.test.mjs`: warning condition, real MicButton error text, Settings banner (5 cases)
- **Open risks:** the CA name constraints are honoured by Chrome/Android/iOS per RFC 5280, but not yet checked on a
  real phone. A user-installed CA can be blocked by MDM work profiles.
- **Needs a human:** run the script on the host, edit the dsh profile, install `ca.crt` on each phone, try Android
  Chrome over Tailscale; decide local CA vs `tailscale serve` for the office.

## E2 — Mobile UX

- **Changed:**
  - `src/mobile.ts`: config resolution, touch detection, wake-lock keeper, push-to-talk gesture state machine
  - `src/mobile-ptt.tsx` (new): the pad component
  - small hooks in the client (boot parse, engine mode, pad render, wake-lock effect) and the host (schema, `/config` key)
  - d.ts: `MobileConfig`, `MobileSchema` appended
- **Config:** `mobile.pushToTalk` and `mobile.wakeLock`, both default `auto` (touch devices with remote ASR on).
- **Tests:** `test/maya-mobile.test.mjs`, 10 cases: config resolution and rule 2, fake wake-lock API (acquire,
  re-acquire on visibility, release, unsupported, refused, stop while pending), gesture state machine, and the real
  MicButton with fake pointer events (phone + Maya, desktop, no key).
- **Open risks:** the pad position (bottom right, above the composer) is a guess without a real phone; it can cover
  page content. Barge-in by pad press while a reply plays is wired but not covered by a test.
- **Needs a human:** Android Chrome over Tailscale HTTPS: 10 push-to-talk turns, screen stays on, lock/unlock.

## E5 — One-click presets

- **Changed:**
  - `src/voice-presets.ts` (new): preset plans, diff, apply, undo
  - `src/presets-host.ts` (new): read-only host facts and the route
  - the presets widget appended to `src/maya-access-form.tsx`; one group in the Advanced tab of the settings form;
    one route registration in the host; strings zh/en
- **Tests:** `test/maya-presets.test.mjs`, 12 cases: each preset's patch, `default` equal to the host's real defaults,
  checklist YAML, warnings, host input validation, no secret ever written, apply/undo round trip, refused write stops,
  env reading and route guards, and the real widget through the hook harness (preview, apply, undo, invalid host).
- **Host-API gap:** the `session-log-deepseek` upload switch (`enabled`) is private to that plugin; the voice plugin
  can only see whether its service is loaded. So `offline` warns "loaded: check the switch" rather than "on".
- **Open risks:** `voicePolicy` and `allowedHosts` YAML in the checklist refer to A1/A2 keys from other branches
  (labelled "once merged"). The presets group is new UI in the Advanced tab even with Maya off (it is the way to
  turn Maya on); it writes nothing until the user applies.
- **Needs a human:** approve the preset contents (voice Nivedita, SenseVoice off for Maya presets), try each preset
  on the host once.

## E3 — Wake phrase "Hey Maya" / "Maya suno"

- **Evaluated:** sherpa-onnx KWS (native addon in the installed sherpa-onnx-node 2.0.4, English gigaspeech model):
  "Hey Maya" 16/18, "Maya suno" 5/18, 0 false wakes in 193 s. No Hindi KWS model exists, so the fallback was built.
- **Changed:**
  - `src/wake-asr.ts` (new): config, any-script phrase matching (Devanagari transliteration), phrase stripping,
    per-session gate, browser client
  - `src/wake-asr-route.ts` (new): the wake-check route
  - small hooks: the ASR engine (one window per standby utterance; a match wakes like a local wake-word hit), the
    client (wake check only when `/config` carries `mayaWake`), the host (schema, payload, route), d.ts
  - `scripts/eval-wake.mjs` (new): sample generation through Maya TTS and both evaluations
- **Config:** `mayaWake` (enabled false, engine asr-prefix, phrases, windowMs 2000, maxPerMinute 12). Named
  `mayaWake` because `wakeWord` is already an upstream string setting.
- **Tests:** `test/maya-wake.test.mjs`, 13 cases, including the real ASR engine with fake audio.
- **Results:** asr-prefix 36/36 on the (tuning) synthetic set, 0 false wakes in 193 s; see integration doc §16.4.
  The < 1 per hour target is **not** shown.
- **Real-service use:** 108 sequential Maya TTS requests (samples), 2 × 108 sequential Maya STT requests of at most
  2 s. No load test.
- **Needs a human:** the 1-hour office test and 20 intended wakes per speaker (procedure in §16.4).

## Checks at the end of the branch

| Check | Result |
|---|---|
| Host typecheck, client typecheck | pass |
| Full suite, Node 22.23.2 | 140/140 files pass |
| Full suite, Node 24.24.0 | 140/140 files pass |
| `check-lib-drift` | pass |
| `check-doc-anchors` | exactly at baseline (drift 0/0, undecidable 110/110) |
| `typecheck-dual.sh` (12 dsh versions) | pass; no package.json / lockfile change |

# Maya patch: operations (install, upgrade, rollback, troubleshooting)

Audience: whoever installs and runs dsh-voice-mode with the Maya patch for the team. For what each
feature does, see `maya-integration.md`; for the security view, `maya-threat-model.md`.

## 1. Requirements

| Item | Requirement |
|---|---|
| Node | **24 LTS** (target). Node 22.18+ also tested. The test suite imports `.ts` directly (type stripping). |
| dsh | `>=0.1.1-rc.2 <0.4.0-0` (checked by `scripts/typecheck-dual.sh` on 12 versions). |
| pnpm | 11 or newer for `dsh plugin add` (dsh installs plugins with pnpm). |
| Maya services | Maya Transcribe (`:8201/v1`), Maya 2 TTS (`:8202/v1`, WebSocket `/v1/tts/stream`), optional Qwen talker (`:8091/v1`) on `<maya-host>`. |

## 2. Install (always pin a release)

Never install from a moving branch. Use a release tag or the release tarball.

```bash
# from a tag (subfolder install: the runtime deps live in the plugin's own package.json)
dsh plugin --profile web add "github:<owner>/dsh-voice#v<upstream>-maya.<n>&path:/plugin/dsh-voice-mode"

# or from the release tarball (download dsh-voice-mode-<version>.tgz + SHA256SUMS.txt from the GitHub Release)
sha256sum -c SHA256SUMS.txt
dsh plugin --profile web add ./dsh-voice-mode-<version>.tgz
```

Then add the Maya block to the profile YAML (see `maya-integration.md` §2), **including `allowedHosts`**:

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    allowedHosts: ['<maya-host>']      # A1: hosts the plugin may call; empty = this machine only
    remoteAsr: { baseUrl: http://<maya-host>:8201/v1, model: maya-transcribe }
    ttsEngine: openai
    openaiTts: { baseUrl: http://<maya-host>:8202/v1, model: maya, voice: Nivedita, responseFormat: wav }
```

`allowedHosts` is a human decision (spec §4): list only the Maya/Qwen hosts you run.

## 3. Upgrade

1. Read the CHANGELOG `### Maya patch` block for the new release (upgrade notes are marked there).
2. Install the new tag/tarball as in §2 (same command, new version).
3. Restart dsh (`dsh` web host) so the host part reloads.
4. Open Settings → Voice Mode → Advanced → **Diagnostics**: all services green, then a 1-minute voice check
   (one Hindi and one English sentence).

**Upgrade note for the A1 allowlist release:** from that release on, any remote ASR / Maya / talker URL that is
not on this machine is refused until its host is in `allowedHosts`. Symptom: Settings shows `host_not_allowed`
and, with `onFailure: drop`, nothing you say is sent. Fix: add the host to `allowedHosts` and restart dsh.

## 4. Rollback

1. Install the previous release tag/tarball (§2) — keep the last two tarballs locally.
2. Restart dsh.
3. Settings files are forward-compatible: unknown keys from the newer release are ignored by the older one.
   Speaker voiceprints (`voice-mode.speaker.json`) and the voice log (`voice-audit/`) are left in place.
4. To return to plain upstream behaviour without reinstalling: remove the Maya keys from the profile YAML
   (all Maya fields empty = upstream behaviour) or apply the `default` preset in Settings.

## 5. Fixing a corrupted pnpm store

Symptom: `dsh plugin add` fails with `ENOENT` / "Cannot find module" for packages that are installed, or
the package manifest files inside `node_modules` are **empty** (0 bytes).

```bash
ls -la ~/.local/share/pnpm/store/                 # find the store version folder (e.g. v11)
mv ~/.local/share/pnpm/store/v11 ~/.local/share/pnpm/store/v11.broken-$(date +%Y%m%d)
dsh plugin --profile web add "<same pinned source as before>"   # pnpm re-downloads into a fresh store
```

Delete the `.broken-*` folder after the plugin works again. Do not delete it before: it is your rollback.

## 6. Troubleshooting by symptom

| Symptom | Likely cause | Check / fix |
|---|---|---|
| Nothing happens after I speak; notice "Maya ASR unavailable" | Maya STT down, wrong URL, or host not allowed | Diagnostics → `maya-stt`; Settings → Test connection; `allowedHosts` |
| Settings shows `host_not_allowed` | Host missing from `allowedHosts` | Add it in the profile YAML, restart dsh |
| "Voice not recognised" on every sentence | Speaker verification on, voiceprint from another mic, or threshold too high | Re-enrol on this device; lower `speakerVerify.threshold` a little (default 0.66) |
| A spoken command waits with a Send/Edit/Cancel card | Voice policy held a risky or long prompt (by design) | Click Send on screen; voice never sends it |
| Voice is robotic/silent for one sentence, then normal | Maya stream timed out, HTTP fallback used | Diagnostics → `maya-tts-ws`; normal unless it repeats |
| Spoken "Maya abhi sun nahi pa raha" or "Maya ki awaaz abhi band hai" notice, then a local voice | Circuit breaker tripped (Maya failed 3×) | Fix Maya; the plugin probes and recovers automatically |
| Small talk goes to the agent instead of being answered | Router LLM timed out (shared Qwen busy) | `voiceRouter.routeTimeoutMs`; reserve a Qwen slot for the talker |
| Mic does not start on a phone | Page is not HTTPS (browsers block the mic on plain HTTP) | `maya-https-phones.md`; Settings shows a warning |
| Agent hears its own voice / barge-in by itself | Speakerphone echo | Use a headset; `deviceTuning`; fill in `maya-aec-checklist.md` |
| Numbers / ₹ read oddly | Speech normalisation rules | `speechNormalize.enabled: false` to compare; report the sentence |
| Plugin fails to import after upgrade | Node too old or corrupted pnpm store | `node -v` (24 LTS); §5 |

Always attach **Settings → Diagnostics → Copy diagnostics** (redacted: no keys, no transcripts) to a bug report.

## 7. Routine checks (repeatable)

| When | What | Owner |
|---|---|---|
| Each release | CI green (Maya CI on Node 22 + 24), `eval-asr` gate vs `test/fixtures/hinglish/baseline.json` | agent |
| Each release | 10-minute real voice session (Hindi, Hinglish, English) with telemetry on; compare p95 with `maya-latency-baseline.md` | human |
| Monthly | Review the voice log (Settings → Voice log) for held/dropped patterns; adjust `voicePolicy.riskyPatterns` | human |
| After a Maya model update | Re-run `node scripts/eval-asr.mjs` against real Maya and the speaker-verification fixtures | agent, human approves |

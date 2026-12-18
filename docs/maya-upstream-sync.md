# Maya patch: syncing with upstream and sending generic parts upstream

Upstream: `qishuilalala/dsh-voice-mode` (MIT). Fork: `dsh-voice` with the Maya patch on branch `maya-patch`.
Git remotes in the working copy: `origin` = the fork, `upstream` = qishuilalala.

## 1. Rules that keep merges easy

These rules are why upstream merges stay small. Keep them for every new Maya change:

1. New logic goes in **new files** under `plugin/dsh-voice-mode/src/`. Upstream files get small hooks only.
2. New config keys: add the schema field in `src/index.ts`, and add the d.ts type by **interface merging**
   (`export interface Config { newKey: ... }`) appended at the **end** of the `INDEX_DTS` template in `build.mjs`.
   Never edit upstream lines of the template.
3. Every Maya feature is off or `'auto'` (on only with remote ASR). With all Maya fields empty, behaviour equals
   upstream — that is what lets upstream's own test suite stay green.
4. CHANGELOG: Maya entries go only in the `### Maya patch` block under `[Unreleased]`.
5. README: Maya sections stay together under the Maya heading (en + zh).

## 2. Pulling a new upstream release

```bash
git fetch upstream
git switch maya-patch
git switch -c sync/upstream-<version>
git merge upstream/main            # or the release tag
```

Conflict patterns seen so far and how to resolve them:

| File | Pattern | Resolution |
|---|---|---|
| `CHANGELOG.md`, `scripts/test-files.txt` | both sides appended | keep both |
| `build.mjs` `INDEX_DTS` | both sides appended interfaces | keep both; check every `interface { ... }` is closed |
| `src/index.ts` schemas / Config | both added fields or schema objects | keep both; a conflict can split an object literal — add the missing `})` |
| `src/client.tsx` method objects | both added methods, sharing common lines | rebuild each side's methods in full (do not interleave) |
| `lib/*` | generated | take either side, then `node build.mjs` and `check-lib-drift` |
| `docs/**` `file:line` anchors | line numbers moved | take either side, then the anchor fixer (below) and `check-doc-anchors` |
| source-lock tests (`assert.match(src, /.../)`) | they pin exact source text | update the regex to the merged code; never weaken what it protects |

After resolving:

```bash
cd plugin/dsh-voice-mode
node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
node node_modules/typescript/bin/tsc -p tsconfig.client.json --noEmit
node build.mjs && node scripts/check-lib-drift.mjs
python3 <tools>/fix_anchor_drift.py <repo-root> HEAD     # remaps drifted file:line anchors in docs
node scripts/check-doc-anchors.mjs                       # must be exactly at baseline
node scripts/run-tests.mjs                               # Node 22 and Node 24
bash scripts/typecheck-dual.sh                           # 12 dsh versions; package.json/lockfile must be unchanged after
```

Then: rebuild, open a PR from `sync/upstream-<version>` to `maya-patch` on the fork, human review, merge.
Release as `v<new-upstream>-maya.1` (see `maya-operations.md` and `.github/workflows/maya-release.yml`).

## 3. Version scheme

`<upstream version>-maya.<n>`, e.g. `0.7.55-maya.1`, `0.7.55-maya.2`, then `0.7.56-maya.1` after a sync.
`n` restarts at 1 for each new upstream version. Tags are `v<version>`. `release.yml` (upstream, npm) ignores
`-maya` tags; `maya-release.yml` publishes a GitHub Release with the tarball and `SHA256SUMS.txt`.
Bumping the version and creating the tag is a human step (spec §4).

Note: upstream CI has a release-declaration sync check (`check:release-sync`) that expects the README/STATE
"released version" to match the CHANGELOG. When cutting a Maya release, update those declarations in the
same commit as the version bump.

## 4. Sending generic parts upstream (plan)

Open small, independent PRs to `qishuilalala/dsh-voice-mode`; each one must keep upstream's behaviour unchanged
when unconfigured and carry its own tests. Order by value and independence:

| # | PR | Files (fork) | Why upstream wants it | Depends on |
|---|---|---|---|---|
| 1 | OpenAI-compatible TTS: retry without `speed` when the server rejects it | `src/tts-openai.ts`, `test/maya-tts-speed.test.mjs` | any server that refuses `speed` (Maya, several self-hosted) fails today at the default rate 1.1 | — |
| 2 | Remote ASR (OpenAI-compatible `/audio/transcriptions`) with drop-on-failure | `src/remote-asr.ts`, `asr-host.ts` hooks, Settings fields, Test connection | lets any Whisper-compatible server do the final transcript | — |
| 3 | Outbound host allowlist (`allowedHosts`) | `src/host-allowlist.ts` + call-site hooks | SSRF / DNS-rebinding defence for every remote URL | 2 |
| 4 | Spoken progress + attention notices (announce only) | `src/progress-speech.ts`, `src/attention-speech.ts` | hands-free use; never approves by voice | — |
| 5 | WebSocket transport via `registerUpgrade` with HTTP+SSE fallback | D1 files | implements ADR-0004 | — |

Each PR: rebase the files onto upstream `main`, strip Maya-specific defaults (voices, Hinglish templates become
configurable examples), translate the README/CHANGELOG parts into upstream's style (zh first), run upstream's CI
locally. Who: the agent prepares the branch and PR text; a human opens the PR and talks to the maintainer.

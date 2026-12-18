/**
 * Maya patch B5: short soak run (CI). Spawns `node --expose-gc scripts/soak.mjs --minutes 0.75` (40 turns,
 * < 60 s) and checks its pass criteria: no crash / unhandled rejection, heap growth < 50 MB, no stuck turn,
 * no plugin timer or socket left after dispose, the STT outage tripped the breaker, the TTS outage used the
 * local fallback (a TTS trip needs ~1 min of outage because of the engines' own 30 s rest; the full run checks it).
 * The full 2-hour run: `node --expose-gc scripts/soak.mjs --minutes 120` (see docs/maya-integration.md).
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/soak.mjs', import.meta.url))
const t0 = Date.now()
const r = spawnSync(process.execPath, ['--expose-gc', script, '--minutes', '0.75', '--json'], { encoding: 'utf8', timeout: 110_000 })
const ms = Date.now() - t0
const line = (r.stdout ?? '').trim().split('\n').filter(Boolean).pop() ?? '{}'
let summary
try {
  summary = JSON.parse(line)
} catch {
  throw new Error(`soak output is not JSON (exit ${r.status}):\n${r.stdout}\n${r.stderr}`)
}
console.log(`soak-short: ${summary.turns} turns in ${Math.round(ms / 1000)} s, heap +${summary.heapMb?.growth} MB, stuck ${summary.stuckTurns}, ` +
  `barge-ins ${summary.bargeIns}, ws drops ${summary.servers?.wsDrops}, trips ${JSON.stringify(summary.breakerTrips)}`)
assert.deepEqual(summary.failures, [], 'soak failures')
assert.equal(summary.pass, true)
assert.equal(r.status, 0)
assert.ok(summary.turns >= 40)
assert.equal(summary.unhandledRejections, 0)
assert.equal(summary.stuckTurns, 0)
assert.ok(summary.heapMb.growth < 50)
assert.equal(summary.pluginTimers.pendingAfterDispose, 0)
assert.equal(summary.openSockets, 0)
assert.ok(summary.breakerTrips['maya-stt'] > 0, 'STT outage tripped the breaker')
assert.ok(summary.localFallbackSentences > 0, 'TTS outage: sentences spoken by the local fallback')
assert.ok(ms < 100_000, `short soak took ${ms} ms`)
console.log('soak-short: passed')

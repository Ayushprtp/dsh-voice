/**
 * Maya patch P1-8: named `asrReplacements` presets for team vocabulary.
 *
 * Enable with `asrReplacementPresets: ['team-zappian']`. Presets merge AFTER the user's rules and the user wins:
 *   - a preset spelling that is also one of the user's spellings is dropped (the user's rule applies);
 *   - user rules keep their indexes 0..n-1, so the settings panel's hit counters stay correct;
 *   - the merged table stays within REPLACEMENTS_MAX_PAYLOAD_BYTES: preset rules that do not fit are dropped.
 * With no presets enabled the user's table is returned as is (same array), so behaviour is unchanged (rule 1).
 */
import { REPLACEMENTS_MAX_PAYLOAD_BYTES, replacementsPayloadBytes, type AsrReplacement } from '@voice-mode/core'

export const ASR_REPLACEMENT_PRESETS: Readonly<Record<string, readonly AsrReplacement[]>> = {
  'team-zappian': [
    { from: ['zapian', 'zappion', 'zapien', 'zappien', 'zap ian', 'zappy an', 'sapian', 'jappian'], to: 'Zappian' },
    { from: ['click go', 'clik go', 'klick go', 'click ko', 'clicko'], to: 'ClickGo' },
    { from: ['zp to trk', 'zp 2 trk', 'zp to track', 'zp2 track', 'zp two track', 'zed p to track', 'zee p to track'], to: 'zp2trk' },
    { from: ['split wise', 'splitvise', 'split vise', 'split rise'], to: 'Splitwise' },
    { from: ['live kit', 'live kid', 'lifekit', 'life kit'], to: 'LiveKit' },
    { from: ['kwen', 'quen', 'qwin', 'kuen', 'q wen'], to: 'Qwen' },
    { from: ['maaya', 'mayaa', 'maia'], to: 'Maya' },
    // Observed Maya mishearings.
    { from: ['paper lead', 'pay per leed', 'pe per lead'], to: 'pay per lead' },
    { from: ['paper leads'], to: 'pay per leads' },
    { from: ['paper call', 'pe per call'], to: 'pay per call' },
    { from: ['paper calls'], to: 'pay per calls' },
  ],
}

export interface MergedReplacements {
  rules: AsrReplacement[]
  /** Number of user rules (they come first). */
  userCount: number
  /** Requested preset names that do not exist. */
  unknown: string[]
  /** Preset rules dropped to stay within the payload limit. */
  dropped: number
}

const key = (s: string): string => s.replace(/\s+/g, '').toLowerCase()

export function mergeAsrReplacementPresets(
  user: readonly AsrReplacement[],
  presetNames: readonly string[] | undefined,
): MergedReplacements {
  const names = [...new Set((presetNames ?? []).map((n) => String(n).trim()).filter(Boolean))]
  if (names.length === 0) return { rules: user as AsrReplacement[], userCount: user.length, unknown: [], dropped: 0 }
  const userKeys = new Set(user.flatMap((r) => r.from.map(key)))
  const merged: AsrReplacement[] = [...user]
  const unknown: string[] = []
  let dropped = 0
  for (const name of names) {
    const preset = Object.hasOwn(ASR_REPLACEMENT_PRESETS, name) ? ASR_REPLACEMENT_PRESETS[name] : undefined
    if (!preset) {
      unknown.push(name)
      continue
    }
    for (const rule of preset) {
      const from = rule.from.filter((f) => !userKeys.has(key(f)))
      if (from.length === 0) continue
      const candidate = [...merged, { from, to: rule.to }]
      if (replacementsPayloadBytes(candidate) > REPLACEMENTS_MAX_PAYLOAD_BYTES) {
        dropped++
        continue
      }
      merged.push({ from, to: rule.to })
      for (const f of from) userKeys.add(key(f))
    }
  }
  return { rules: merged, userCount: user.length, unknown, dropped }
}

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

/**
 * Sub IDs s1-s7: Maya splits them ("s 2", "s एक", "एस 3", "s two"). The replacer ignores spaces inside a spelling,
 * so "s one" would also turn the Hinglish word "sone" (to sleep) into "s1": that spelling is left out on purpose.
 */
const SUB_ID_WORDS: readonly (readonly [string | null, string])[] = [
  [null, 'एक'], ['two', 'दो'], ['three', 'तीन'], ['four', 'चार'], ['five', 'पांच'], ['six', 'छह'], ['seven', 'सात'],
]
const SUB_ID_RULES: AsrReplacement[] = SUB_ID_WORDS.map(([en, hi], i) => ({
  from: [`s ${i + 1}`, ...(en ? [`s ${en}`] : []), `s ${hi}`, `एस ${i + 1}`],
  to: `s${i + 1}`,
}))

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
    // B1 (scripts/eval-asr.mjs on test/fixtures/hinglish, 2026-12-19): misses seen in Maya Transcribe output.
    { from: ['cligo', 'cliggo', 'clickto'], to: 'ClickGo' },
    { from: ['zp to'], to: 'zp2trk' },
    { from: ['post back', 'post bag'], to: 'postback' },
    { from: ['post backs', 'post bags'], to: 'postbacks' },
    { from: ['यूआर l', 'यू rl'], to: 'URL' },
    ...SUB_ID_RULES,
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

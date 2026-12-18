/**
 * Maya patch P1-8: spoken style for Hinglish users, appended to the `spokenFormat` prompt.
 *
 * Active only when remote ASR is configured (`enabled: 'auto'`, the default) or when `enabled: true`.
 * Otherwise `withSpokenStyle` returns the upstream prompt unchanged, byte for byte (rule 1).
 * The added text: reply in the user's language; Hindi in Roman (default) or Devanagari script;
 * numbers said the way people speak them; never read out code, commands, URLs or tables.
 */

export interface SpokenStyleConfig {
  /** true / false, or 'auto' = on only when remoteAsr is configured. */
  enabled: boolean | 'auto'
  /** Script for Hindi words in replies: 'roman' (default; what Roman-reading TTS voices expect) or 'devanagari'. */
  hindiScript: 'roman' | 'devanagari'
}

export const SPOKEN_STYLE_DEFAULTS: SpokenStyleConfig = { enabled: 'auto', hindiScript: 'roman' }

const SCRIPT_LINE: Record<SpokenStyleConfig['hindiScript'], string> = {
  roman:
    'Write Hindi words in Roman (Latin) script, never in Devanagari, because the voice reads Roman text: write "theek hai, main check karta hoon", not "ठीक है". ',
  devanagari:
    'Write Hindi words in Devanagari script (for example "ठीक है") and keep English words and names in Latin script. ',
}

/** The extra spoken-style instructions (English; the model follows them for any UI language). */
export function spokenStyleText(hindiScript: SpokenStyleConfig['hindiScript'] = 'roman'): string {
  return (
    '[Spoken style] Reply in the language the user speaks: English for English, Hinglish for Hindi or Hinglish; do not switch language on your own. ' +
    (SCRIPT_LINE[hindiScript] ?? SCRIPT_LINE.roman) +
    'Keep numbers, percentages, dates, times and amounts as digits in your text (for example "51%", "19 December 2026", "1:22 AM", "₹2,50,000"): ' +
    'the voice turns them into spoken words, so never spell them out yourself and never mix digits with number words. ' +
    'Never read out code, commands, file paths, URLs, JSON or tables: say in one or two sentences what they mean and that the details are on screen.'
  )
}

export function spokenStyleActive(cfg: Partial<SpokenStyleConfig> | undefined, remoteAsrOn: boolean): boolean {
  const e = cfg?.enabled ?? SPOKEN_STYLE_DEFAULTS.enabled
  return e === true || (e === 'auto' && remoteAsrOn)
}

/** Upstream prompt unchanged unless the Maya spoken style is active. */
export function withSpokenStyle(base: string, cfg: Partial<SpokenStyleConfig> | undefined, remoteAsrOn: boolean): string {
  if (!spokenStyleActive(cfg, remoteAsrOn)) return base
  return `${base}\n\n${spokenStyleText(cfg?.hindiScript ?? SPOKEN_STYLE_DEFAULTS.hindiScript)}`
}

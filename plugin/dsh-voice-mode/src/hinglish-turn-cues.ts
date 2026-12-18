/**
 * Maya patch B2: Hindi / Hinglish turn cues — backchannel words and "I am not done yet" sentence tails.
 *
 * Status: candidate rules for the acoustic regression harness (ADR-0005, test/hinglish-acoustic.test.mjs). Nothing in
 * the runtime imports this file yet, so behaviour is unchanged (upstream rule 2). Why it is not wired:
 *   - upstream `matchBackchannel` (asr.ts) and `endpointConfirmMs` (asr-host.ts) see the built-in zipformer text,
 *     which only knows Chinese/English; for Hindi speech that text is noise, so these rules would never fire there;
 *   - the Hindi text exists only after the remote ASR (final) or in the P1-7 preview captions, i.e. too late for the
 *     endpoint decision and on a different code path for barge-in. Wiring needs a design decision (see
 *     docs/maya-integration.md, "Hinglish acoustic fixtures (B2)").
 *
 * Text is normalised like the ASR evaluation: NFC, nukta removed, chandrabindu -> anusvara, lowercase, punctuation and
 * the danda removed, and Maya's stray trailing Latin " l" after Devanagari (observed: "हाँ l", "ठीक है l") dropped.
 */

const BACKCHANNEL_WORDS: ReadonlySet<string> = new Set([
  // romanised
  'haan', 'han', 'haa', 'ha', 'haanji', 'haan ji', 'ha ji', 'ji', 'ji haan', 'accha', 'acha', 'achha', 'achcha', 'accha ji',
  'hmm', 'hm', 'hmmm', 'mm', 'mhm', 'hunh', 'hun', 'ok', 'okay', 'okk', 'theek hai', 'thik hai', 'theek', 'thik', 'sahi',
  'sahi hai', 'bilkul', 'right', 'yeah', 'yes', 'ok ji', 'achha ji',
  // Devanagari (after normalisation: no nukta, chandrabindu -> anusvara)
  'हां', 'हा', 'हां जी', 'जी', 'जी हां', 'अच्छा', 'अच्छा जी', 'हम्म', 'हम', 'हूं', 'हुं', 'हं', 'ठीक है', 'ठीक', 'सही',
  'सही है', 'बिलकुल', 'बिल्कुल', 'ओके', 'ओके जी',
])

/** Longest backchannel we accept, in words (after collapsing repeats like "haan haan"). */
const BACKCHANNEL_MAX_WORDS = 3

/** Shared normalisation for the cue matchers. */
export function normalizeCueText(text: string): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\u093C/g, '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u0901/g, '\u0902')
    .toLowerCase()
    .replace(/([\u0900-\u097F][\s\p{P}]*)\sl\s*[\p{P}]*\s*$/u, '$1') // Maya: "हाँ l" -> "हाँ"
    .replace(/['’`]/g, '')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Whole-utterance backchannel match ("haan", "accha", "hmm", "ok", "theek hai", "हाँ जी", "अच्छा अच्छा").
 * Immediate repeats collapse ("haan haan" -> "haan"). Anything with content ("haan lekin pehle postback check karo")
 * is NOT a backchannel.
 */
export function matchBackchannelHinglish(text: string): boolean {
  const n = normalizeCueText(text)
  if (!n) return false
  const words = n.split(' ')
  const collapsed = words.filter((w, i) => i === 0 || w !== words[i - 1])
  if (collapsed.length > BACKCHANNEL_MAX_WORDS) return false
  return BACKCHANNEL_WORDS.has(collapsed.join(' '))
}

/**
 * Sentence tails that mean "more is coming" in Hindi / Hinglish / English speech: hesitation fillers, conjunctions
 * and postpositions (a sentence does not end on "ka"/"ki"/"ke"/"par"). Matched on whole words at the end.
 */
export const HINGLISH_CONTINUATION_TAIL =
  /(?:^|\s)(?:matlab|matlab ki|yaani|yani|aur|aur phir|phir|toh|to|ki|ka|ke|ya|jaise|jaise ki|lekin|par|kyunki|kyonki|ki agar|agar|मतलब|मतलब कि|यानी|और|और फिर|फिर|तो|कि|का|के|की|या|जैसे|जैसे कि|लेकिन|पर|क्योंकि|अगर|so|and|but|because|or|like|um|uh|umm|basically)$/

/** True when the (final or partial) text ends on a continuation tail. */
export function hinglishContinuationTail(text: string): boolean {
  const n = normalizeCueText(text)
  return n !== '' && HINGLISH_CONTINUATION_TAIL.test(n)
}

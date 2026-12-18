/**
 * Maya patch D4: speech normalisation for Hinglish / English TTS.
 *
 * Applied to every sentence right before synthesis (TtsQueue `speechText` hook, after the segmenter's
 * Markdown cleaning). Captions keep the original text; only the audio text changes.
 *
 * Pure and fast (a fixed list of regex passes, no allocation-heavy parsing): well under 1 ms per sentence.
 *
 * Reading decisions (documented in docs/maya-integration.md, "Speech normalisation"):
 *   - Hinglish numbers use Hindi number words and the Indian system: 1,50,000 → "ek lakh pachaas hazaar".
 *   - English numbers use the Indian system (en-IN) unless the writer grouped them the Western way
 *     (150,000 / 1,500,000) or the amount is in dollars: then thousand / million / billion.
 *   - x.5 in an amount (currency, lakh/crore, percent, unit) is "dedh / dhaai / saadhe x" in Hinglish.
 *   - Phone numbers, OTPs and IDs are read digit by digit in English digits in both languages
 *     (that is how numbers are dictated in Indian offices).
 *   - Units stay English words in Hinglish, without the English plural ("do second", "paanch GB").
 *   - URLs and e-mails: only the domain is read ("zappian dot com"); file paths: only the file name.
 *   - Code identifiers: camelCase / snake_case / kebab-case are split into words.
 *   - Emotion tags (<laugh>, <break 300ms>, …) pass through untouched.
 *   - Text with CJK characters is returned unchanged (Chinese voices have their own normaliser).
 */

export type NormalizeLang = 'hinglish' | 'en'
export type SpeechNormalizeLanguage = 'auto' | NormalizeLang

export interface SpeechNormalizeConfig {
  /** 'auto' = on only when remote ASR is configured (rule 2: upstream behaviour otherwise). */
  enabled: boolean | 'auto'
  /** 'auto' = language of the sentence itself, else the language of the session's last final transcript. */
  language: SpeechNormalizeLanguage
}

export const SPEECH_NORMALIZE_DEFAULTS: Readonly<SpeechNormalizeConfig> = Object.freeze({ enabled: 'auto', language: 'auto' })

/** True when normalisation runs: explicit true, or 'auto' (default) with remote ASR configured. */
export function speechNormalizeActive(cfg: Partial<SpeechNormalizeConfig> | undefined, remoteAsrOn: boolean): boolean {
  const e = cfg?.enabled ?? SPEECH_NORMALIZE_DEFAULTS.enabled
  return e === true || (e === 'auto' && remoteAsrOn)
}

/** Spoken once per answer when a code block or a table was dropped from the spoken text. */
export const CODE_ON_SCREEN: Readonly<Record<NormalizeLang, { codeLine: string; tableLine: string }>> = {
  hinglish: { codeLine: 'Code screen pe hai.', tableLine: 'Table screen pe hai.' },
  en: { codeLine: 'The code is on screen.', tableLine: 'The table is on screen.' },
}

// ---------------------------------------------------------------------------------------------
// Number words
// ---------------------------------------------------------------------------------------------

const EN_ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
]
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

/** Hindi number words 0..99 (romanised; spellings checked by a Maya TTS → STT round trip). */
const HI_0_99 = [
  'zero', 'ek', 'do', 'teen', 'chaar', 'paanch', 'chhah', 'saat', 'aath', 'nau',
  'das', 'gyaarah', 'baarah', 'terah', 'chaudah', 'pandrah', 'solah', 'satrah', 'athaarah', 'unnees',
  'bees', 'ikkees', 'baaees', 'teyees', 'chaubees', 'pachchees', 'chhabbees', 'sattaaees', 'atthaaees', 'untees',
  'tees', 'ikattees', 'battees', 'taintees', 'chauntees', 'paintees', 'chhattees', 'saintees', 'adtees', 'untaalees',
  'chaalees', 'iktaalees', 'bayaalees', 'taintaalees', 'chavaalees', 'paintaalees', 'chhiyaalees', 'saintaalees', 'adtaalees', 'unchaas',
  'pachaas', 'ikyaavan', 'baavan', 'tirpan', 'chauvan', 'pachpan', 'chhappan', 'sattaavan', 'atthaavan', 'unsath',
  'saath', 'iksath', 'baasath', 'tirsath', 'chausath', 'painsath', 'chhiyaasath', 'sadsath', 'adsath', 'unhattar',
  'sattar', 'ikhattar', 'bahattar', 'tihattar', 'chauhattar', 'pachhattar', 'chhihattar', 'satattar', 'athhattar', 'unyaasi',
  'assi', 'ikyaasi', 'bayaasi', 'tiraasi', 'chauraasi', 'pachaasi', 'chhiyaasi', 'sattaasi', 'atthaasi', 'navaasi',
  'nabbe', 'ikyaanve', 'baanve', 'tiraanve', 'chauraanve', 'pachaanve', 'chhiyaanve', 'sattaanve', 'atthaanve', 'ninyaanve',
]

/** Largest integer read as words; longer numbers are read digit by digit. */
const MAX_WORD_NUMBER = 999_999_999_999_999

export type NumberSystem = 'indian' | 'western'

function en99(n: number): string {
  if (n < 20) return EN_ONES[n]
  const t = EN_TENS[Math.floor(n / 10)]
  return n % 10 ? `${t}-${EN_ONES[n % 10]}` : t
}

function en999(n: number): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  const parts: string[] = []
  if (h) parts.push(`${EN_ONES[h]} hundred`)
  if (r) parts.push(en99(r))
  return parts.join(' ')
}

function enIndian(n: number): string {
  if (n < 1000) return en999(n)
  const parts: string[] = []
  const crore = Math.floor(n / 10_000_000)
  const lakh = Math.floor((n % 10_000_000) / 100_000)
  const thousand = Math.floor((n % 100_000) / 1000)
  const rest = n % 1000
  if (crore) parts.push(`${enIndian(crore)} crore`)
  if (lakh) parts.push(`${en99(lakh)} lakh`)
  if (thousand) parts.push(`${en99(thousand)} thousand`)
  if (rest) parts.push(en999(rest))
  return parts.join(' ')
}

function enWestern(n: number): string {
  if (n < 1000) return en999(n)
  const scales: Array<[number, string]> = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]
  const parts: string[] = []
  let rest = n
  for (const [v, w] of scales) {
    const q = Math.floor(rest / v)
    if (q) parts.push(`${en999(q)} ${w}`)
    rest -= q * v
  }
  if (rest) parts.push(en999(rest))
  return parts.join(' ')
}

function hi999(n: number): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  const parts: string[] = []
  if (h) parts.push(`${HI_0_99[h]} sau`)
  if (r) parts.push(HI_0_99[r])
  return parts.join(' ')
}

function hiIndian(n: number): string {
  if (n < 1000) return n === 0 ? 'zero' : hi999(n)
  const parts: string[] = []
  const crore = Math.floor(n / 10_000_000)
  const lakh = Math.floor((n % 10_000_000) / 100_000)
  const thousand = Math.floor((n % 100_000) / 1000)
  const rest = n % 1000
  if (crore) parts.push(`${hiIndian(crore)} crore`)
  if (lakh) parts.push(`${HI_0_99[lakh]} lakh`)
  if (thousand) parts.push(`${HI_0_99[thousand]} hazaar`)
  if (rest) parts.push(hi999(rest))
  return parts.join(' ')
}

const EN_DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const HI_DIGITS = ['zero', 'ek', 'do', 'teen', 'chaar', 'paanch', 'chhah', 'saat', 'aath', 'nau']

/** Read a digit string digit by digit (phone numbers, OTPs, long IDs). English digits in both languages. */
export function readDigits(digits: string): string {
  const out: string[] = []
  for (const ch of digits) if (ch >= '0' && ch <= '9') out.push(EN_DIGITS[ch.charCodeAt(0) - 48])
  return out.join(' ')
}

/** Integer → words. Non-integers / out-of-range values fall back to digit by digit. */
export function integerToWords(n: number, lang: NormalizeLang, system: NumberSystem = 'indian'): string {
  if (!Number.isInteger(n) || Math.abs(n) > MAX_WORD_NUMBER) return readDigits(String(n))
  if (n < 0) return `minus ${integerToWords(-n, lang, system)}`
  if (lang === 'hinglish') return hiIndian(n)
  if (n === 0) return 'zero'
  return system === 'western' ? enWestern(n) : enIndian(n)
}

/** Fraction digits after the point, one by one ("point one four"). */
function fractionDigits(frac: string, lang: NormalizeLang): string {
  const names = lang === 'hinglish' ? HI_DIGITS : EN_DIGITS
  return [...frac].map((d) => names[d.charCodeAt(0) - 48] ?? '').filter(Boolean).join(' ')
}

/**
 * A plain number as written ("1,50,000", "150,000", "3.14", "12.5").
 * `amount` = currency / lakh / percent / unit context (enables "dedh / dhaai / saadhe" in Hinglish).
 */
export function numberToWords(raw: string, lang: NormalizeLang, opts: { amount?: boolean; system?: NumberSystem } = {}): string {
  const s = raw.trim()
  const neg = s.startsWith('-') || s.startsWith('−')
  const body = neg ? s.slice(1) : s
  const [intRaw, frac = ''] = body.split('.')
  const digits = intRaw.replace(/,/g, '')
  if (!/^\d+$/.test(digits) || (frac && !/^\d+$/.test(frac))) return raw
  if (digits.length > 15) return readDigits(digits + frac)
  const system = opts.system ?? groupingSystem(intRaw)
  const n = Number(digits)
  let words: string
  if (lang === 'hinglish' && opts.amount && frac === '5' && n >= 1 && n <= 99) {
    words = n === 1 ? 'dedh' : n === 2 ? 'dhaai' : `saadhe ${HI_0_99[n]}`
  } else {
    words = integerToWords(n, lang, system)
    if (frac) words += ` point ${fractionDigits(frac, lang)}`
  }
  return neg ? `minus ${words}` : words
}

/** Western grouping (only 3-digit groups, and at least 1,000,000 or 100,000) → western; anything else → indian. */
function groupingSystem(intRaw: string): NumberSystem {
  if (!intRaw.includes(',')) return 'indian'
  const groups = intRaw.split(',')
  const allThree = groups.slice(1).every((g) => g.length === 3)
  // 150,000 and 1,500,000 are Western; 1,50,000 is Indian. 15,000 reads the same in both.
  return allThree && intRaw.replace(/,/g, '').length >= 6 ? 'western' : 'indian'
}

const EN_ORDINAL_IRREGULAR: Record<string, string> = {
  one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth',
}

/** 21 → "twenty-first" (en) / "ikkeesvaan" (hinglish). */
export function ordinalWords(n: number, lang: NormalizeLang): string {
  if (lang === 'hinglish') {
    const special: Record<number, string> = { 1: 'pehla', 2: 'doosra', 3: 'teesra', 4: 'chautha', 6: 'chhatha' }
    return special[n] ?? `${integerToWords(n, 'hinglish')}vaan`
  }
  const words = integerToWords(n, 'en')
  const m = /^(.*?)([a-z]+)$/.exec(words)
  if (!m) return words
  const [, head, last] = m
  if (EN_ORDINAL_IRREGULAR[last]) return head + EN_ORDINAL_IRREGULAR[last]
  if (last.endsWith('y')) return `${head}${last.slice(0, -1)}ieth`
  return `${head}${last}th`
}

/** Year as spoken: en 2026 → "twenty twenty-six", 2005 → "two thousand five"; hinglish = cardinal. */
export function yearWords(y: number, lang: NormalizeLang): string {
  if (lang === 'hinglish' || y < 1100 || y > 2099) return integerToWords(y, lang)
  if (y >= 2000 && y < 2010) return integerToWords(y, 'en', 'western')
  const hi = Math.floor(y / 100)
  const lo = y % 100
  if (lo === 0) return `${en99(hi)} hundred`
  return `${en99(hi)} ${lo < 10 ? `oh ${EN_ONES[lo]}` : en99(lo)}`
}

// ---------------------------------------------------------------------------------------------
// Pattern passes
// ---------------------------------------------------------------------------------------------

/** No letter, digit or underscore right before / after (so v2, mp3, H264, user_id2 stay as written). */
const L = '(?<![\\p{L}\\p{N}_])'
const R = '(?![\\p{L}\\p{N}_])'
/** A number as written: 1,50,000 · 150,000 · 3.14 · 42. */
const NUM = '\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTH_RE = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?'
function monthIndex(name: string): number {
  const k = name.slice(0, 3).toLowerCase()
  return ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(k)
}

function dateWords(d: number, m: number, y: number | null, lang: NormalizeLang): string | null {
  if (m < 0 || m > 11 || d < 1 || d > 31) return null
  const day = lang === 'hinglish' ? integerToWords(d, 'hinglish') : ordinalWords(d, 'en')
  const parts = [day, MONTHS[m]]
  if (y !== null) parts.push(yearWords(y, lang))
  return parts.join(' ')
}

const HI_HOURS = ['baarah', 'ek', 'do', 'teen', 'chaar', 'paanch', 'chhah', 'saat', 'aath', 'nau', 'das', 'gyaarah', 'baarah']

/** Hinglish part of day for a 24 h hour. */
function hiDayPart(h24: number): string {
  if (h24 >= 4 && h24 < 12) return 'subah'
  if (h24 >= 12 && h24 < 16) return 'dopahar'
  if (h24 >= 16 && h24 < 20) return 'shaam'
  return 'raat'
}

/**
 * h:mm (+ optional am/pm) as spoken.
 * en: "two thirty PM", "nine oh five", "two PM"; hinglish: "dopahar dhaai baje", "sava nau baje", "nau baj ke paanch minute".
 * Without am/pm and with h ≤ 12 no part of day is added (it is not known).
 */
export function timeWords(h: number, min: number, ampm: string | null, lang: NormalizeLang): string | null {
  if (h > 23 || min > 59 || (ampm && (h < 1 || h > 12))) return null
  let h24: number | null = null
  if (ampm) h24 = (h % 12) + (/^p/i.test(ampm) ? 12 : 0)
  else if (h >= 13 || h === 0) h24 = h
  const h12 = h24 !== null ? (h24 % 12 === 0 ? 12 : h24 % 12) : h
  if (lang === 'en') {
    const hw = EN_ONES[h12] ?? en99(h12)
    const mw = min === 0 ? '' : min < 10 ? ` oh ${EN_ONES[min]}` : ` ${en99(min)}`
    const suffix = h24 !== null ? (h24 >= 12 ? ' PM' : ' AM') : min === 0 ? " o'clock" : ''
    return `${hw}${mw}${suffix}`
  }
  const part = h24 !== null ? `${hiDayPart(h24)} ` : ''
  const hw = HI_HOURS[h12]
  const next = HI_HOURS[(h12 % 12) + 1]
  let core: string
  if (min === 0) core = `${hw} baje`
  else if (min === 30) core = h12 === 1 ? 'dedh baje' : h12 === 2 ? 'dhaai baje' : `saadhe ${hw} baje`
  else if (min === 15) core = `sava ${hw} baje`
  else if (min === 45) core = `paune ${next} baje`
  else core = `${hw} baj ke ${integerToWords(min, 'hinglish')} minute`
  return part + core
}

interface UnitWords { en: [string, string]; hi: string }
/** Unit → [en singular, en plural] and the Hinglish word (no English plural in Hinglish). */
const UNITS: Record<string, UnitWords> = {
  ms: { en: ['millisecond', 'milliseconds'], hi: 'millisecond' },
  s: { en: ['second', 'seconds'], hi: 'second' },
  sec: { en: ['second', 'seconds'], hi: 'second' },
  secs: { en: ['second', 'seconds'], hi: 'second' },
  min: { en: ['minute', 'minutes'], hi: 'minute' },
  mins: { en: ['minute', 'minutes'], hi: 'minute' },
  hr: { en: ['hour', 'hours'], hi: 'ghante' },
  hrs: { en: ['hour', 'hours'], hi: 'ghante' },
  kb: { en: ['kilobyte', 'kilobytes'], hi: 'KB' },
  mb: { en: ['megabyte', 'megabytes'], hi: 'MB' },
  gb: { en: ['gigabyte', 'gigabytes'], hi: 'GB' },
  tb: { en: ['terabyte', 'terabytes'], hi: 'TB' },
  gib: { en: ['gigabyte', 'gigabytes'], hi: 'GB' },
  mib: { en: ['megabyte', 'megabytes'], hi: 'MB' },
  kbps: { en: ['kilobit per second', 'kilobits per second'], hi: 'kbps' },
  mbps: { en: ['megabit per second', 'megabits per second'], hi: 'Mbps' },
  gbps: { en: ['gigabit per second', 'gigabits per second'], hi: 'Gbps' },
  hz: { en: ['hertz', 'hertz'], hi: 'hertz' },
  khz: { en: ['kilohertz', 'kilohertz'], hi: 'kilohertz' },
  mhz: { en: ['megahertz', 'megahertz'], hi: 'megahertz' },
  ghz: { en: ['gigahertz', 'gigahertz'], hi: 'gigahertz' },
  km: { en: ['kilometre', 'kilometres'], hi: 'kilometre' },
  kg: { en: ['kilogram', 'kilograms'], hi: 'kilo' },
  cm: { en: ['centimetre', 'centimetres'], hi: 'centimetre' },
  mm: { en: ['millimetre', 'millimetres'], hi: 'millimetre' },
  px: { en: ['pixel', 'pixels'], hi: 'pixel' },
  fps: { en: ['frame per second', 'frames per second'], hi: 'frames per second' },
  'tok/s': { en: ['token per second', 'tokens per second'], hi: 'tokens per second' },
  'tokens/s': { en: ['token per second', 'tokens per second'], hi: 'tokens per second' },
  'km/h': { en: ['kilometre per hour', 'kilometres per hour'], hi: 'kilometre per ghanta' },
  '°c': { en: ['degree Celsius', 'degrees Celsius'], hi: 'degree' },
  x: { en: ['times', 'times'], hi: 'guna' },
}
const UNIT_RE = '(tok/s|tokens/s|km/h|°C|ms|secs?|s|mins?|hrs?|KB|MB|GB|TB|GiB|MiB|kbps|Mbps|Gbps|kHz|MHz|GHz|Hz|km|kg|cm|mm|px|fps|x)'

const SCALE_WORDS: Record<string, { en: string; hi: string; mult: string }> = {
  k: { en: 'thousand', hi: 'hazaar', mult: 'k' },
  thousand: { en: 'thousand', hi: 'hazaar', mult: 'k' },
  hazaar: { en: 'thousand', hi: 'hazaar', mult: 'k' },
  l: { en: 'lakh', hi: 'lakh', mult: 'l' },
  lakh: { en: 'lakh', hi: 'lakh', mult: 'l' },
  lakhs: { en: 'lakh', hi: 'lakh', mult: 'l' },
  lac: { en: 'lakh', hi: 'lakh', mult: 'l' },
  lacs: { en: 'lakh', hi: 'lakh', mult: 'l' },
  cr: { en: 'crore', hi: 'crore', mult: 'c' },
  crore: { en: 'crore', hi: 'crore', mult: 'c' },
  crores: { en: 'crore', hi: 'crore', mult: 'c' },
  m: { en: 'million', hi: 'million', mult: 'm' },
  mn: { en: 'million', hi: 'million', mult: 'm' },
  million: { en: 'million', hi: 'million', mult: 'm' },
  b: { en: 'billion', hi: 'billion', mult: 'b' },
  bn: { en: 'billion', hi: 'billion', mult: 'b' },
  billion: { en: 'billion', hi: 'billion', mult: 'b' },
}
const SCALE_RE = '(k|K|L|lakhs?|lacs?|Cr|cr|crores?|M|mn|million|B|bn|billion|thousand|hazaar)'

type Currency = 'inr' | 'usd'
function currencyOf(sym: string): Currency {
  return /^(\$|usd|us\$)/i.test(sym) ? 'usd' : 'inr'
}

/** Money: "₹1,50,000" → "one lakh fifty thousand rupees" / "ek lakh pachaas hazaar rupaye". */
function moneyWords(num: string, scale: string | undefined, cur: Currency, lang: NormalizeLang): string {
  const system: NumberSystem | undefined = cur === 'usd' && lang === 'en' && !scale ? 'western' : undefined
  const [intRaw, frac = ''] = num.split('.')
  const sc = scale ? SCALE_WORDS[scale.toLowerCase()] ?? SCALE_WORDS[scale] : undefined
  if (sc) {
    const amount = numberToWords(num, lang, { amount: true, system })
    const unit = cur === 'usd' ? (lang === 'en' ? 'dollars' : 'dollar') : lang === 'en' ? 'rupees' : 'rupaye'
    return `${amount} ${lang === 'en' ? sc.en : sc.hi} ${unit}`
  }
  const n = Number(intRaw.replace(/,/g, ''))
  const fracOk = /^\d{1,2}$/.test(frac)
  const sub = fracOk ? Number(frac.length === 1 ? `${frac}0` : frac) : 0
  if (frac && !fracOk) {
    // 3+ decimals (rates like ₹0.125): read as a number.
    const unit = cur === 'usd' ? (lang === 'en' ? 'dollars' : 'dollar') : lang === 'en' ? 'rupees' : 'rupaye'
    return `${numberToWords(num, lang, { system })} ${unit}`
  }
  const main = integerToWords(n, lang, system ?? groupingSystem(intRaw))
  let unit: string
  if (cur === 'usd') unit = lang === 'en' ? (n === 1 ? 'dollar' : 'dollars') : 'dollar'
  else unit = lang === 'en' ? (n === 1 ? 'rupee' : 'rupees') : n === 1 ? 'rupaya' : 'rupaye'
  let out = n === 0 && sub > 0 ? '' : `${main} ${unit}`
  if (sub > 0) {
    const subWords = integerToWords(sub, lang)
    const subUnit = cur === 'usd' ? (lang === 'en' && sub === 1 ? 'cent' : 'cents') : sub === 1 && lang === 'en' ? 'paisa' : 'paise'
    const joiner = out ? (lang === 'en' ? ' and ' : ' ') : ''
    out = `${out}${joiner}${subWords} ${lang === 'hinglish' && cur === 'usd' ? 'cent' : subUnit}`
  }
  return out
}

const TLDS = 'com|in|org|net|io|ai|co|dev|app|xyz|me|us|uk|info|biz|tech|cloud|gov|edu|tv|online|site|store|live|so'
const FILE_EXTS =
  'ts|tsx|js|jsx|mjs|cjs|json|md|mdx|py|rb|go|rs|java|kt|cpp|hpp|cs|php|sh|bash|yml|yaml|toml|ini|cfg|conf|txt|csv|log|html|css|scss|sql|lock|xml|svg|png|jpe?g|gif|pdf|wav|mp3|mp4|onnx|gguf|env|d\\.ts'

/** Small team vocabulary (pronunciations picked by a Maya TTS → STT round trip, 2026-12-18). */
const VOCAB: Array<[RegExp, string]> = [
  [/(?<![\p{L}\p{N}_])zp2trk(?![\p{L}\p{N}_])/giu, 'Z P two T R K'],
  [/(?<![\p{L}\p{N}_])ClickGo(?![\p{L}\p{N}_])/gu, 'Click Go'],
  [/(?<![\p{L}\p{N}_])LiveKit(?![\p{L}\p{N}_])/gu, 'Live Kit'],
  [/(?<![\p{L}\p{N}_])dsh(?![\p{L}\p{N}_])/gu, 'D S H'],
]

function applyVocab(s: string): string {
  for (const [re, to] of VOCAB) s = s.replace(re, to)
  return s
}

/** "zappian.com" → "zappian dot com" (www. dropped, vocabulary applied to labels). */
function speakDomain(host: string): string {
  const labels = host.toLowerCase().replace(/^www\./, '').split('.').filter(Boolean)
  return applyVocab(labels.join(' dot '))
}

/** Identifier → words: camelCase / PascalCase humps, snake_case, kebab-case. */
export function splitIdentifier(id: string): string {
  let s = id.replace(/\(\)$/, '')
  s = s.replace(/[_]+/g, ' ').replace(/-+/g, ' ')
  s = s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
  // Lower-case the humps, keep real acronyms (HTTP, ASR) as written.
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/^[A-Z][a-z0-9]*$/.test(w) ? w.toLowerCase() : /^[A-Z0-9]+$/.test(w) && /_/.test(id) ? w.toLowerCase() : w))
    .join(' ')
}

function speakFileName(name: string): string {
  const m = new RegExp(`^(.*?)\\.(${FILE_EXTS})$`, 'i').exec(name)
  if (!m) return splitIdentifier(name)
  const base = m[1].replace(/\./g, ' dot ')
  const ext = m[2].toLowerCase().replace('.', ' dot ')
  return `${splitIdentifier(base)} dot ${ext}`
}

const ABBREV: Array<[RegExp, Record<NormalizeLang, string>]> = [
  [/(?<![\p{L}])e\.g\.(?=\s|,|$)/giu, { en: 'for example', hinglish: 'jaise' }],
  [/(?<![\p{L}])i\.e\.(?=\s|,|$)/giu, { en: 'that is', hinglish: 'yaani' }],
  [/(?<![\p{L}])etc\./giu, { en: 'et cetera.', hinglish: 'vagairah.' }],
  [/(?<![\p{L}])vs\.?(?=\s)/giu, { en: 'versus', hinglish: 'versus' }],
  [/(?<![\p{L}])approx\.(?=\s)/giu, { en: 'approximately', hinglish: 'lagbhag' }],
  [/(?<![\p{L}])w\.r\.t\.?(?=\s)/giu, { en: 'with respect to', hinglish: 'ke hisaab se' }],
]

const HINT_DIGIT_WORDS = '(OTP|PIN|pin|code|Code|ID|id|Id|no\\.|No\\.|number|Number|account|Account|a/c|A/C|ticket|Ticket|order|Order|ref|Ref)'

/** Compiled once. */
const RX = {
  cjk: /[\u3400-\u9fff\u3040-\u30ff]/,
  emotionTag: /(<\s*\/?\s*[a-z]+(?:\s+\d+\s*ms)?\s*>)/gi,
  email: /(?<![\w.+-])[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})(?![\w-])/g,
  url: new RegExp(`(?<![\\w@.-])(?:https?://)?((?:www\\.)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${TLDS}))(?::\\d+)?(?:/[^\\s<>()"']*[^\\s<>()"'.,;:!?])?(?![\\w-])`, 'gi'),
  ip: /(?<![\w.])(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?(?![\w.]\d)/g,
  path: new RegExp(`(?<![\\w/~.])(?:~|\\.{1,2})?/?(?:[\\w@.-]+/)+([\\w@-]+(?:\\.[\\w-]+)*)(?![\\w/])`, 'g'),
  fileName: new RegExp(`(?<![\\w/.-])([A-Za-z_][\\w-]*(?:\\.[A-Za-z_][\\w-]*)*\\.(?:${FILE_EXTS}))(?![\\w-])`, 'g'),
  isoDate: new RegExp(`${L}(\\d{4})-(\\d{2})-(\\d{2})${R}`, 'gu'),
  dmyDate: new RegExp(`${L}(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4}|\\d{2})${R}`, 'gu'),
  dMonY: new RegExp(`${L}(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}(?:,?\\s+(\\d{4}))?(?![\\p{L}\\p{N}])`, 'giu'),
  monDY: new RegExp(`(?<![\\p{L}])${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${R}`, 'giu'),
  time: new RegExp(`${L}(\\d{1,2}):(\\d{2})(?!:\\d)(?:\\s?(?:([AaPp])[Mm]|([AaPp])\\.[Mm]\\.)(?![\\p{L}]))?${R}`, 'gu'),
  hourAmPm: new RegExp(`${L}(\\d{1,2})\\s?(?:([AaPp])[Mm]|([AaPp])\\.[Mm]\\.)(?![\\p{L}\\p{N}])`, 'gu'),
  bajeTwice: /\bbaje(\s+)baje\b/g,
  dayPartTwice: /\b(subah|dopahar|shaam|raat)\s+(?:subah|dopahar|shaam|raat)\b/gi,
  version: new RegExp(`${L}v?(\\d+(?:\\.\\d+){2,})${R}`, 'gu'),
  twentyFourSeven: new RegExp(`${L}24\\s?[/x×]\\s?7${R}`, 'gu'),
  hintedDigits: new RegExp(`${HINT_DIGIT_WORDS}(\\s*(?:[:#]|is|hai)?\\s*)(\\d{4,})${R}`, 'gu'),
  phonePlus: /(?<![\w+])\+(\d{1,3})[\s-]?(\d{2,5}(?:[\s-]?\d{2,5}){1,3})(?![\w])/g,
  phoneGroups: new RegExp(`${L}(\\d{3,5}(?:[\\s-]\\d{3,5}){1,3})${R}`, 'gu'),
  longDigits: new RegExp(`${L}(0\\d{5,}|\\d{11,})${R}`, 'gu'),
  money: new RegExp(`(₹|Rs\\.?|INR|US\\$|\\$|USD)\\s?(${NUM})(?:\\s?${SCALE_RE}(?![\\p{L}]))?${R}`, 'gu'),
  moneyAfter: new RegExp(`${L}(${NUM})(?:\\s?${SCALE_RE})?\\s?(rupees?|rs\\.?|INR|USD|dollars?)(?![\\p{L}])`, 'giu'),
  scaled: new RegExp(`${L}(${NUM})\\s?(k|K|lakhs?|lacs?|Cr|cr|crores?|mn|million|bn|billion)(?![\\p{L}\\p{N}])`, 'gu'),
  range: new RegExp(`${L}(${NUM})\\s?[-–—]\\s?(${NUM})(?=\\s?(?:%|${UNIT_RE}(?![\\p{L}])|${SCALE_RE}(?![\\p{L}])|[^\\p{L}\\p{N}_]|$))`, 'gu'),
  percent: new RegExp(`${L}(-?(?:${NUM}))\\s?%`, 'gu'),
  unit: new RegExp(`${L}(${NUM})\\s?${UNIT_RE}(?![\\p{L}\\p{N}])`, 'gu'),
  ordinal: new RegExp(`${L}(\\d{1,4})(st|nd|rd|th)${R}`, 'gu'),
  year: new RegExp(`(?<![\\p{L}])(in|In|since|Since|year|Year|from|From|till|until|by|of)\\s+((?:19|20)\\d{2})${R}`, 'gu'),
  negative: new RegExp(`(^|[\\s(])[-−](${NUM})${R}`, 'gu'),
  number: new RegExp(`${L}(${NUM})${R}`, 'gu'),
  camel: /(?<![\p{L}\p{N}_.])([a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+|[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*){2,})(?:\(\))?(?![\p{L}\p{N}_])/gu,
  snake: /(?<![\p{L}\p{N}_])([A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+)(?:\(\))?(?![\p{L}\p{N}_])/gu,
  kebab: /(?<![\p{L}\p{N}_-])([a-z][a-z0-9]*(?:-[a-z0-9]+){2,})(?![\p{L}\p{N}_-])/gu,
  member: /(?<![\p{L}\p{N}_.])([a-z_][\w]*)\.([a-z_][\w]*(?:\.[a-z_][\w]*)*)(?:\(\))?(?![\p{L}\p{N}_.])/gu,
  callParens: /(?<=[\p{L}\p{N}_])\(\)/gu,
  amp: /\s&\s/g,
  arrow: /\s(?:->|→|=>)\s/g,
  spaces: /\s{2,}/g,
}

function hasSixLong(s: string): boolean {
  return s.replace(/\D/g, '').length >= 10
}

/** Normalise one stretch of text without emotion tags. */
function normalizeChunk(input: string, lang: NormalizeLang): string {
  let s = input
  // 1. E-mails and URLs: domain only.
  s = s.replace(RX.email, (_m, host: string) => speakDomain(host))
  s = s.replace(RX.url, (m, host: string) => {
    // "index.ts" etc. are files, not domains (the TLD list does not overlap the extension list).
    if (/^[\d.]+$/.test(host)) return m
    return speakDomain(host)
  })
  // 2. IP addresses (before dates / numbers eat the parts).
  s = s.replace(RX.ip, (_m, ip: string, port: string | undefined) => {
    const parts = ip.split('.').map((p) => integerToWords(Number(p), 'en'))
    return parts.join(' dot ') + (port ? ` port ${integerToWords(Number(port), lang, 'western')}` : '')
  })
  // 2b. Version numbers (1.2.3) and 24/7.
  s = s.replace(RX.version, (_m, v: string) => v.split('.').map((p) => integerToWords(Number(p), lang)).join(' point '))
  s = s.replace(RX.twentyFourSeven, lang === 'en' ? 'twenty-four by seven' : 'chaubees ghante')
  // 3. Dates (before paths and ranges: 18/12/2026, 2026-12-18).
  s = s.replace(RX.isoDate, (m, y: string, mo: string, d: string) => dateWords(Number(d), Number(mo) - 1, Number(y), lang) ?? m)
  s = s.replace(RX.dmyDate, (m, d: string, mo: string, y: string) => {
    const yy = y.length === 2 ? 2000 + Number(y) : Number(y)
    return dateWords(Number(d), Number(mo) - 1, yy, lang) ?? m
  })
  s = s.replace(RX.dMonY, (m, d: string, mon: string, y?: string) => dateWords(Number(d), monthIndex(mon), y ? Number(y) : null, lang) ?? m)
  s = s.replace(RX.monDY, (m, mon: string, d: string, y?: string) => dateWords(Number(d), monthIndex(mon), y ? Number(y) : null, lang) ?? m)
  // 4. File paths → file name; bare file names → "name dot ext".
  s = s.replace(RX.path, (m, last: string) => {
    const slashes = (m.match(/\//g) ?? []).length
    const hasExt = new RegExp(`\\.(${FILE_EXTS})$`, 'i').test(last)
    // and/or, km/h, tok/s, 24/7 stay; real paths have an extension, a leading slash or 2+ slashes.
    if (!/[A-Za-z]/.test(m) || (!hasExt && slashes < 2 && !/^[~./]/.test(m))) return m
    return speakFileName(last)
  })
  s = s.replace(RX.fileName, (_m, name: string) => speakFileName(name))
  // 5. Times.
  // "p.m." at the very end also ends the sentence: keep that full stop.
  const stop = (m: string, off: number, all: string): string => (m.endsWith('.') && off + m.length === all.length ? '.' : '')
  s = s.replace(RX.time, (m, h: string, mi: string, a1: string | undefined, a2: string | undefined, off: number, all: string) => {
    const ap = a1 ?? a2
    const w = timeWords(Number(h), Number(mi), ap ? `${ap}m` : null, lang)
    return w === null ? m : w + stop(m, off, all)
  })
  s = s.replace(RX.hourAmPm, (m, h: string, a1: string | undefined, a2: string | undefined, off: number, all: string) => {
    const w = timeWords(Number(h), 0, `${a1 ?? a2}m`, lang)
    return w === null ? m : w + stop(m, off, all)
  })
  s = s.replace(RX.bajeTwice, 'baje')
  s = s.replace(RX.dayPartTwice, '$1')
  // 6. Digits read one by one: OTP / IDs, phone numbers, long digit strings.
  s = s.replace(RX.hintedDigits, (_m, word: string, sep: string, digits: string) => `${word}${sep}${readDigits(digits)}`)
  s = s.replace(RX.phonePlus, (_m, cc: string, rest: string) => `plus ${readDigits(cc)}, ${rest.split(/[\s-]+/).map(readDigits).join(', ')}`)
  s = s.replace(RX.phoneGroups, (m, g: string) => {
    const groups = g.split(/[\s-]+/)
    if (groups.length < 3 && !hasSixLong(g)) return m
    return groups.map(readDigits).join(', ')
  })
  s = s.replace(RX.longDigits, (_m, d: string) => readDigits(d))
  // 7. Money (symbol before, or word after).
  s = s.replace(RX.money, (_m, sym: string, num: string, scale?: string) => moneyWords(num, scale, currencyOf(sym), lang))
  s = s.replace(RX.moneyAfter, (_m, num: string, scale: string | undefined, cur: string) =>
    moneyWords(num, scale, /^(usd|dollar)/i.test(cur) ? 'usd' : 'inr', lang),
  )
  // 8. Ranges "10-20" → "10 to 20" (numbers are read by the passes below).
  s = s.replace(RX.range, (_m, a: string, b: string) => `${a} ${lang === 'en' ? 'to' : 'se'} ${b}`)
  // 9. Scaled numbers, percentages, units.
  s = s.replace(RX.scaled, (_m, num: string, scale: string) => {
    const sc = SCALE_WORDS[scale.toLowerCase()] ?? SCALE_WORDS[scale]
    return `${numberToWords(num, lang, { amount: true })} ${lang === 'en' ? sc.en : sc.hi}`
  })
  s = s.replace(RX.percent, (_m, num: string) => `${numberToWords(num, lang, { amount: true })} percent`)
  s = s.replace(RX.unit, (_m, num: string, unit: string) => {
    const u = UNITS[unit.toLowerCase()]
    if (!u) return _m
    const one = num === '1' || num === '1.0'
    return `${numberToWords(num, lang, { amount: true })} ${lang === 'en' ? u.en[one ? 0 : 1] : u.hi}`
  })
  // 10. Ordinals and years.
  s = s.replace(RX.ordinal, (_m, n: string) => ordinalWords(Number(n), lang))
  s = s.replace(RX.year, (_m, w: string, y: string) => `${w} ${yearWords(Number(y), lang)}`)
  // 11. Code identifiers (before the generic number pass: user_id2 keeps its digit glued).
  s = s.replace(RX.snake, (_m, id: string) => splitIdentifier(id))
  s = s.replace(RX.camel, (_m, id: string) => splitIdentifier(id))
  s = s.replace(RX.kebab, (_m, id: string) => splitIdentifier(id))
  s = s.replace(RX.member, (m, a: string, b: string) => {
    // Only code-looking member access (config.remoteAsr, os.path): two+ lowercase-led identifiers.
    if (!/[A-Z_]/.test(a + b) && !m.endsWith('()') && !b.includes('.')) return m
    return `${splitIdentifier(a)} dot ${b.split('.').map(splitIdentifier).join(' dot ')}`
  })
  s = s.replace(RX.callParens, '')
  // 12. Remaining numbers.
  s = s.replace(RX.negative, (_m, pre: string, num: string) => `${pre}minus ${numberToWords(num, lang)}`)
  s = s.replace(RX.number, (_m, num: string) => numberToWords(num, lang))
  // 13. Abbreviations, symbols, vocabulary.
  for (const [re, words] of ABBREV) s = s.replace(re, words[lang])
  s = s.replace(RX.amp, lang === 'en' ? ' and ' : ' aur ')
  s = s.replace(RX.arrow, lang === 'en' ? ' to ' : ' se ')
  s = applyVocab(s)
  return s
}

/**
 * Normalise one sentence for speech. Emotion tags are kept as written; CJK text is returned unchanged.
 * Never throws (any internal error returns the input).
 */
export function normalizeForSpeech(text: string, lang: NormalizeLang): string {
  if (typeof text !== 'string' || !text) return text
  if (RX.cjk.test(text)) return text
  if (!/[\d@/_.%₹$&:A-Z>-]/.test(text)) return text // fast path: plain words only
  try {
    const parts = text.split(RX.emotionTag)
    for (let i = 0; i < parts.length; i += 2) parts[i] = normalizeChunk(parts[i], lang)
    return parts.join('').replace(RX.spaces, ' ').trim()
  } catch {
    return text
  }
}

// ---------------------------------------------------------------------------------------------
// Language choice
// ---------------------------------------------------------------------------------------------

const HINGLISH_HINT = new Set([
  'hai', 'hain', 'haan', 'nahi', 'nahin', 'kya', 'kyun', 'kaise', 'kitna', 'kitne', 'kitni', 'kahan', 'mujhe', 'mera', 'meri',
  'aap', 'aapka', 'karo', 'karna', 'kar', 'raha', 'rahi', 'rahe', 'hoon', 'tha', 'thi', 'gaya', 'gayi', 'chahiye', 'abhi',
  'thoda', 'bahut', 'accha', 'acha', 'theek', 'yaar', 'matlab', 'kuch', 'sab', 'wala', 'wali', 'aur', 'lekin', 'phir',
  'bhi', 'kal', 'aaj', 'kaam', 'ko', 'ka', 'ki', 'ke', 'mein', 'pe', 'par', 'se', 'ho', 'hua', 'hui', 'diya', 'liya', 'dekho',
])

/**
 * Language for one sentence.
 * Explicit setting wins. 'auto': Devanagari or any Hinglish function word → hinglish; 4+ Latin words with none → en;
 * otherwise (short / numeric sentences) the session language, else en.
 */
export function resolveNormalizeLang(setting: SpeechNormalizeLanguage | undefined, sentence: string, sessionLang?: NormalizeLang): NormalizeLang {
  if (setting === 'hinglish' || setting === 'en') return setting
  if (/[\u0900-\u097F]/.test(sentence)) return 'hinglish'
  const words = sentence.toLowerCase().match(/[a-z]+/g) ?? []
  let hits = 0
  for (const w of words) if (HINGLISH_HINT.has(w)) hits++
  if (hits >= 1 && (hits >= 2 || words.length <= 8)) return 'hinglish'
  if (words.length >= 4 && hits === 0) return 'en'
  return sessionLang ?? 'en'
}

// ---------------------------------------------------------------------------------------------
// Code blocks / tables in the raw stream
// ---------------------------------------------------------------------------------------------

/** |---| or ---|--- (a bare --- is a rule, not a table). */
const TABLE_DELIM = /^\s*\|\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$|^\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/

/**
 * Watches the raw text deltas of one answer (before the segmenter drops fences and tables) and reports
 * the first code fence (``` or ~~~) or Markdown table. Cross-delta safe; O(delta) per call.
 */
export class CodeBlockWatcher {
  private hang = ''
  private line = ''
  private seen: 'code' | 'table' | null = null

  /** Returns 'code' / 'table' the FIRST time one appears in the stream, else null. */
  feed(delta: string): 'code' | 'table' | null {
    if (this.seen || typeof delta !== 'string' || !delta) return null
    const s = this.hang + delta
    if (/`{3,}|~{3,}/.test(s)) return (this.seen = 'code')
    const tail = /[`~]{1,2}$/.exec(s)
    this.hang = tail ? tail[0] : ''
    const lines = (this.line + delta).split('\n')
    this.line = (lines.pop() ?? '').slice(-400)
    for (const l of lines) if (TABLE_DELIM.test(l)) return (this.seen = 'table')
    return null
  }

  /** End of stream: a table delimiter on the last (unterminated) line also counts. */
  end(): 'code' | 'table' | null {
    if (this.seen) return null
    if (TABLE_DELIM.test(this.line)) return (this.seen = 'table')
    return null
  }
}

/**
 * Host glue: one "code is on screen" line per answer (per session and turn). `turn` is the host's turn
 * number when known; without it each stream counts as its own answer.
 */
export class CodeNoticeTracker {
  private readonly said = new Map<string, number | 'stream'>()

  /** Watcher for one stream. `say(kind)` must enqueue the notice; it is called at most once per answer. */
  begin(sessionId: string, turn: number | undefined): { feed(delta: string): 'code' | 'table' | null; end(): 'code' | 'table' | null } {
    const watcher = new CodeBlockWatcher()
    const already = (): boolean => turn !== undefined && this.said.get(sessionId) === turn
    const mark = (kind: 'code' | 'table' | null): 'code' | 'table' | null => {
      if (!kind || already()) return null
      this.said.set(sessionId, turn ?? 'stream')
      if (this.said.size > 256) {
        const oldest = this.said.keys().next().value
        if (oldest !== undefined) this.said.delete(oldest)
      }
      return kind
    }
    return { feed: (d) => mark(watcher.feed(d)), end: () => mark(watcher.end()) }
  }

  forget(sessionId: string): void {
    this.said.delete(sessionId)
  }
}

/**
 * Host wiring in one object (keeps index.ts edits to a few lines).
 *   - `speechText` is the TtsQueue hook: identity unless normalisation is active.
 *   - `beginStream` returns the per-stream code/table watcher (undefined when inactive → upstream path).
 */
export class SpeechNormalizer {
  private readonly cfg: () => Partial<SpeechNormalizeConfig> | undefined
  private readonly remoteAsrOn: () => boolean
  private readonly sessionLang: (sessionId: string) => NormalizeLang | undefined
  private readonly notices = new CodeNoticeTracker()

  constructor(deps: {
    config: () => Partial<SpeechNormalizeConfig> | undefined
    remoteAsrOn: () => boolean
    sessionLang: (sessionId: string) => NormalizeLang | undefined
  }) {
    this.cfg = deps.config
    this.remoteAsrOn = deps.remoteAsrOn
    this.sessionLang = deps.sessionLang
  }

  active(): boolean {
    return speechNormalizeActive(this.cfg(), this.remoteAsrOn())
  }

  speechText(sessionId: string, text: string): string {
    if (!this.active()) return text
    const lang = resolveNormalizeLang(this.cfg()?.language, text, this.sessionLang(sessionId))
    return normalizeForSpeech(text, lang)
  }

  /** Notice language: the explicit setting, else the session language (en when unknown). */
  private noticeLang(sessionId: string): NormalizeLang {
    const l = this.cfg()?.language
    return l === 'hinglish' || l === 'en' ? l : (this.sessionLang(sessionId) ?? 'en')
  }

  /** Per-stream watcher: feed/end return the notice line to speak (once per answer), else null. */
  beginStream(sessionId: string, turn: number | undefined): { feed(delta: string): string | null; end(): string | null } | undefined {
    if (!this.active()) return undefined
    const w = this.notices.begin(sessionId, turn)
    const line = (kind: 'code' | 'table' | null): string | null => (kind ? CODE_ON_SCREEN[this.noticeLang(sessionId)][kind === 'code' ? 'codeLine' : 'tableLine'] : null)
    return { feed: (d) => line(w.feed(d)), end: () => line(w.end()) }
  }
}

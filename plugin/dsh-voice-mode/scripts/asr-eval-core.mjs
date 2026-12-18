/**
 * Maya patch B1: pure helpers for the Hinglish ASR evaluation (scripts/eval-asr.mjs) and the fixture generator
 * (scripts/gen-hinglish-fixtures.mjs). No network, no globals: everything here is unit-tested in
 * test/eval-asr.test.mjs.
 *
 * Normalisation (documented in docs/maya-integration.md, section "Hinglish ASR evaluation"), applied to the
 * reference AND the hypothesis before scoring:
 *   1. Unicode NFC; zero-width joiners/non-joiners removed.
 *   2. Devanagari: nukta (U+093C) removed (क़ -> क, ज़ -> ज); chandrabindu (U+0901) -> anusvara (U+0902);
 *      Devanagari digits -> ASCII digits.
 *   3. Lowercase.
 *   4. Symbols: "₹N" / "Rs N" -> "N rupees"; rupee words (rs, rupee, rupees, rupaye, rupaiye, रुपये, रुपए, रुपया,
 *      रुपयों) -> "rupees"; "%" -> " percent"; "a.m./p.m." -> "am/pm".
 *   5. Numbers: thousands separators removed ("50,000" -> "50000"); ordinals "15th" -> "15"; time "10:30" -> "10 30";
 *      English number words (zero..ninety-nine, hundred, thousand) and runs like "fifty thousand" -> digits;
 *      Hindi multiplier words hazaar/hazar/हज़ार/हजार -> "thousand" before that step, so "50 हज़ार" -> "50000".
 *      Indian unit words are canonicalised (लाख/lac/lakhs -> "lakh", करोड़/karod/crores -> "crore") and expanded only
 *      after a number: "2 lakh" / "दो लाख" / "200000" all become "200000"; "1.5 crore" -> "15000000".
 *      Hindi number words are NOT converted ("do" / "दो" also means "give"), except unambiguous ones listed in
 *      HINDI_NUMBER_WORDS, and "do/दो" only directly before lakh/crore/thousand/sau/सौ.
 *   6. Punctuation and other symbols (Unicode P and S classes, including the danda "।") -> space; apostrophes removed
 *      without a space ("don't" -> "dont"). Whitespace collapsed.
 *
 * Transliteration-insensitive mode ("translit"): after the normalisation above, each token that contains Devanagari
 * is transliterated to Latin (rough ITRANS-like table), then every token is reduced to a loose phonetic key
 * (consonant skeleton): ph->f, cch/chch->ch, kh/gh/jh/th/dh/bh/sh lose the h, c/q/ck -> k, x -> ks, z -> j, w -> v, all vowels
 * (a e i o u y) and remaining h removed, doubled letters collapsed; if nothing is left, the first letter is kept.
 * So "karo" == "करो", "payout" == "पेआउट", "check" == "चेक". This is deliberately lenient (it can merge different
 * words, e.g. "hai" and "ho") and is reported next to the strict score, never instead of it.
 */

// ---------------------------------------------------------------------------------------------------------------
// WAV helpers
// ---------------------------------------------------------------------------------------------------------------

/** Parse a PCM16 / float32 WAV (any channel count; channels are averaged) into Float32 samples. */
export function readWav(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf)
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a RIFF/WAVE file')
  let off = 12
  let fmt = null
  let data = null
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4)
    let size = b.readUInt32LE(off + 4)
    const body = off + 8
    // Streaming servers write 0 / 0xFFFFFFFF as the data size: take the rest of the buffer.
    if (id === 'data' && (size === 0 || size === 0xffffffff || body + size > b.length)) size = b.length - body
    if (id === 'fmt ') {
      fmt = { format: b.readUInt16LE(body), channels: b.readUInt16LE(body + 2), sampleRate: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) }
    } else if (id === 'data') {
      data = b.subarray(body, body + size)
      break
    }
    off = body + size + (size & 1)
  }
  if (!fmt || !data) throw new Error('WAV without fmt/data chunk')
  const { channels, bits, format } = fmt
  const frameBytes = (bits / 8) * channels
  const n = Math.floor(data.length / frameBytes)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let acc = 0
    for (let c = 0; c < channels; c++) {
      const p = i * frameBytes + c * (bits / 8)
      if (format === 3 && bits === 32) acc += data.readFloatLE(p)
      else if (bits === 16) acc += data.readInt16LE(p) / 0x8000
      else if (bits === 8) acc += (data[p] - 128) / 128
      else if (bits === 32) acc += data.readInt32LE(p) / 0x80000000
      else throw new Error(`unsupported WAV sample format ${format}/${bits}`)
    }
    out[i] = acc / channels
  }
  return { samples: out, sampleRate: fmt.sampleRate }
}

/** Resample with a windowed-sinc low-pass (cut-off 0.45 * min(rate)). Deterministic, good enough for speech. */
export function resample(src, srcRate, dstRate) {
  if (srcRate === dstRate || src.length === 0) return src
  const ratio = srcRate / dstRate
  const outLen = Math.max(1, Math.floor(src.length / ratio))
  const out = new Float32Array(outLen)
  const fc = (0.45 * Math.min(srcRate, dstRate)) / srcRate // normalised to the source rate
  const half = 16
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio
    const c = Math.floor(pos)
    let acc = 0
    let wsum = 0
    for (let k = c - half + 1; k <= c + half; k++) {
      if (k < 0 || k >= src.length) continue
      const x = pos - k
      const sinc = x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x)
      const w = 0.5 + 0.5 * Math.cos((Math.PI * x) / half) // Hann
      acc += src[k] * sinc * w
      wsum += sinc * w
    }
    out[i] = wsum ? acc / wsum : 0
  }
  return out
}

/** Trim leading/trailing silence (frame RMS below `thresholdDb` re full scale), keeping `padMs` of margin. */
export function trimSilence(samples, sampleRate, { thresholdDb = -45, padMs = 120, frameMs = 10 } = {}) {
  const frame = Math.max(1, Math.round((sampleRate * frameMs) / 1000))
  const thr = 10 ** (thresholdDb / 20)
  const loud = (f) => {
    let s = 0
    const end = Math.min(samples.length, f + frame)
    for (let i = f; i < end; i++) s += samples[i] * samples[i]
    return Math.sqrt(s / Math.max(1, end - f)) >= thr
  }
  let start = 0
  while (start < samples.length && !loud(start)) start += frame
  let end = samples.length
  while (end > start && !loud(Math.max(start, end - frame))) end -= frame
  if (start >= end) return samples.subarray(0, 0)
  const pad = Math.round((sampleRate * padMs) / 1000)
  return samples.subarray(Math.max(0, start - pad), Math.min(samples.length, end + pad))
}

// ---------------------------------------------------------------------------------------------------------------
// Text normalisation
// ---------------------------------------------------------------------------------------------------------------

const DEVANAGARI = /[\u0900-\u097F]/
const EN_UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }

/**
 * Hindi number words converted to digits. Only words that are not also common non-number words.
 * Deliberately absent: "do"/"दो" (also "give"), "sau"/"सौ" (handled as multiplier only), "char" (also "char" = tea in
 * some romanisations? no, but "chaar" is safer), "nau" (also "nau" = boat).
 */
export const HINDI_NUMBER_WORDS = {
  'एक': 1, ek: 1, 'तीन': 3, teen: 3, 'चार': 4, chaar: 4, 'पांच': 5, 'पाँच': 5, paanch: 5, panch: 5,
  'छह': 6, 'छः': 6, chhe: 6, 'सात': 7, saat: 7, 'आठ': 8, aath: 8, 'दस': 10, das: 10,
  'पंद्रह': 15, 'पन्द्रह': 15, pandrah: 15, pandra: 15, 'बीस': 20, bees: 20, 'पच्चीस': 25, pachchees: 25, pachis: 25,
  'तीस': 30, tees: 30, 'चालीस': 40, chalis: 40, chaalis: 40, 'पचास': 50, pachas: 50, pachaas: 50,
}
const HINDI_MULTIPLIER_AFTER_DO = /^(lakh|crore|thousand|sau|सौ)$/

const UNIT_WORDS = new Map([
  ['लाख', 'lakh'], ['lac', 'lakh'], ['lacs', 'lakh'], ['lakhs', 'lakh'], ['laakh', 'lakh'],
  ['करोड़', 'crore'], ['करोड', 'crore'], ['crores', 'crore'], ['karod', 'crore'], ['karor', 'crore'], ['caror', 'crore'],
  ['हज़ार', 'thousand'], ['हजार', 'thousand'], ['hazaar', 'thousand'], ['hazar', 'thousand'], ['hajar', 'thousand'],
  ['rs', 'rupees'], ['rupee', 'rupees'], ['rupaye', 'rupees'], ['rupaiye', 'rupees'], ['rupay', 'rupees'],
  ['रुपये', 'rupees'], ['रुपए', 'rupees'], ['रुपया', 'rupees'], ['रुपयों', 'rupees'], ['inr', 'rupees'],
  ['percentage', 'percent'], ['प्रतिशत', 'percent'], ['परसेंट', 'percent'],
])

/** Steps 1-2 of the normalisation (script-level). */
export function normalizeScript(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\u093C/g, '') // nukta
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u0901/g, '\u0902') // chandrabindu -> anusvara
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
}

/** English number-word runs -> digits. Accepts digits inside a run ("50 thousand"). Returns new token list. */
function wordsToNumbers(tokens) {
  const out = []
  let i = 0
  const unit = (w) => {
    if (/^\d+$/.test(w)) return Number(w)
    const u = EN_UNITS.indexOf(w)
    return u >= 0 ? u : undefined
  }
  while (i < tokens.length) {
    const w = tokens[i]
    const startsRun = unit(w) !== undefined || w in EN_TENS
    if (!startsRun) {
      out.push(w)
      i++
      continue
    }
    // Parse: [tens] [unit] (hundred [tens] [unit])? (thousand ...)? — small grammar, good for 0..999999.
    let total = 0
    let current = 0
    let consumed = 0
    let sawWord = false
    let j = i
    let lastKind = ''
    while (j < tokens.length) {
      const t = tokens[j]
      if (t in EN_TENS && (lastKind === '' || lastKind === 'hundred' || lastKind === 'thousand')) {
        current += EN_TENS[t]
        lastKind = 'tens'
        sawWord = true
      } else if (unit(t) !== undefined && (lastKind === '' || lastKind === 'tens' || lastKind === 'hundred' || lastKind === 'thousand')) {
        const v = unit(t)
        if (lastKind === 'tens' && (v >= 10 || /^\d+$/.test(t))) break
        if (/^\d+$/.test(t) && lastKind !== '') break
        current += v
        lastKind = /^\d+$/.test(t) ? 'digits' : 'unit'
        if (!/^\d+$/.test(t)) sawWord = true
      } else if (t === 'hundred' && (lastKind === 'unit' || lastKind === 'digits' || lastKind === 'tens')) {
        current *= 100
        lastKind = 'hundred'
        sawWord = true
      } else if (t === 'thousand' && lastKind !== '' && lastKind !== 'thousand') {
        total += current * 1000
        current = 0
        lastKind = 'thousand'
        sawWord = true
      } else if (t === 'and' && lastKind === 'hundred' && j + 1 < tokens.length && (tokens[j + 1] in EN_TENS || EN_UNITS.includes(tokens[j + 1]))) {
        // "one hundred and five"
      } else break
      j++
      consumed++
    }
    if (!sawWord) {
      out.push(w) // a bare digit string stays as is
      i++
      continue
    }
    out.push(String(total + current))
    i += consumed
  }
  return out
}

/**
 * Full normalisation -> token array (see the header for the rules).
 * @param {string} text
 * @returns {string[]}
 */
export function normalizeTokens(text) {
  let s = normalizeScript(text).toLowerCase()
  s = s.replace(/(\d),(?=\d{2,3}\b)/g, '$1') // 50,000 / 1,50,000 (Indian grouping) -> digits
  s = s.replace(/(\d),(?=\d{2,3}\b)/g, '$1')
  s = s.replace(/₹\s*([\d.]+)/g, ' $1 rupees ')
  s = s.replace(/\brs\.?\s*([\d.]+)/g, ' $1 rupees ')
  s = s.replace(/₹/g, ' rupees ')
  s = s.replace(/%/g, ' percent ')
  s = s.replace(/\b(\d+)\s*(st|nd|rd|th)\b/g, '$1')
  s = s.replace(/\b([ap])\.\s?m\.?(?=\s|$|[^\p{L}])/gu, '$1m')
  s = s.replace(/(\d)\.(\d)/g, '$1\u0002$2') // keep decimals ("1.5 lakh") together through punctuation stripping
  s = s.replace(/['’`]/g, '')
  s = s.replace(/[\p{P}\p{S}]+/gu, ' ')
  s = s.replace(/\u0002/g, '.')
  let tokens = s.split(/\s+/).filter(Boolean)
  tokens = tokens.map((t) => UNIT_WORDS.get(t) ?? t)
  // "do/दो" + multiplier -> 2; unambiguous Hindi number words -> digits.
  tokens = tokens.map((t, i) => {
    if ((t === 'do' || t === 'दो') && i + 1 < tokens.length && HINDI_MULTIPLIER_AFTER_DO.test(tokens[i + 1])) return '2'
    return Object.hasOwn(HINDI_NUMBER_WORDS, t) ? String(HINDI_NUMBER_WORDS[t]) : t
  })
  tokens = tokens.map((t) => (t === 'सौ' || t === 'sau' ? 'hundred' : t))
  tokens = wordsToNumbers(tokens)
  // "2 lakh" -> 200000, "1.5 crore" -> 15000000 (a number directly before the unit word only).
  const out = []
  for (const t of tokens) {
    const prev = out[out.length - 1]
    if ((t === 'lakh' || t === 'crore') && prev !== undefined && /^\d+(\.\d+)?$/.test(prev)) {
      out[out.length - 1] = String(Math.round(Number(prev) * (t === 'lakh' ? 1e5 : 1e7)))
    } else out.push(t)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Transliteration-insensitive key
// ---------------------------------------------------------------------------------------------------------------

const DEV_CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', 'ऱ': 'r', 'ऩ': 'n',
}
const DEV_VOWELS = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e' }
const DEV_MATRAS = { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' }
const VIRAMA = '्'

/** Rough Devanagari -> Latin transliteration (inherent "a", virama, matras, anusvara -> n, visarga -> h). */
export function transliterateDevanagari(word) {
  const chars = [...normalizeScript(word)]
  let out = ''
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]
    if (c in DEV_CONSONANTS) {
      out += DEV_CONSONANTS[c]
      const next = chars[i + 1]
      if (next === VIRAMA) i++
      else if (next in DEV_MATRAS) {
        out += DEV_MATRAS[next]
        i++
      } else out += 'a'
    } else if (c in DEV_VOWELS) out += DEV_VOWELS[c]
    else if (c in DEV_MATRAS) out += DEV_MATRAS[c]
    else if (c === 'ं') out += 'n'
    else if (c === 'ः') out += 'h'
    else if (c === VIRAMA) continue
    else out += c
  }
  return out
}

/** Loose phonetic key used by the transliteration-insensitive mode. */
export function looseKey(token) {
  let w = DEVANAGARI.test(token) ? transliterateDevanagari(token) : token
  w = w.toLowerCase()
  if (/^\d+(\.\d+)?$/.test(w)) return w
  const first = w[0] ?? ''
  w = w
    .replace(/ph/g, 'f')
    .replace(/c?ch/g, '\u0001')
    .replace(/sh/g, 's')
    .replace(/([kgjtdb])h/g, '$1')
    .replace(/ck/g, 'k')
    .replace(/[cq]/g, 'k')
    .replace(/\u0001/g, 'c')
    .replace(/x/g, 'ks')
    .replace(/z/g, 'j')
    .replace(/w/g, 'v')
    .replace(/[aeiouyh]/g, '')
    .replace(/(.)\1+/g, '$1')
  return w || first
}

// ---------------------------------------------------------------------------------------------------------------
// Error rates
// ---------------------------------------------------------------------------------------------------------------

/** Levenshtein alignment over arrays: { s, d, i, n } with n = reference length. */
export function editCounts(ref, hyp) {
  const n = ref.length
  const m = hyp.length
  // dp[j] = [cost, s, d, i]
  let prev = Array.from({ length: m + 1 }, (_, j) => [j, 0, 0, j])
  for (let r = 1; r <= n; r++) {
    const cur = [[r, 0, r, 0]]
    for (let j = 1; j <= m; j++) {
      const sub = prev[j - 1]
      const del = prev[j]
      const ins = cur[j - 1]
      const same = ref[r - 1] === hyp[j - 1]
      const cands = [
        [sub[0] + (same ? 0 : 1), sub[1] + (same ? 0 : 1), sub[2], sub[3]],
        [del[0] + 1, del[1], del[2] + 1, del[3]],
        [ins[0] + 1, ins[1], ins[2], ins[3] + 1],
      ]
      // Lowest cost; ties prefer substitution, then deletion (stable, documented).
      cands.sort((a, b) => a[0] - b[0])
      cur.push(cands[0])
    }
    prev = cur
  }
  const [, s, d, i] = prev[m]
  return { s, d, i, n }
}

/** Word-level edit counts on normalised text. `mode`: 'strict' | 'translit'. */
export function wordEdits(reference, hypothesis, mode = 'strict') {
  let r = normalizeTokens(reference)
  let h = normalizeTokens(hypothesis)
  if (mode === 'translit') {
    r = r.map(looseKey)
    h = h.map(looseKey)
  }
  return editCounts(r, h)
}

/** Character-level edit counts on normalised text with whitespace removed (code points). */
export function charEdits(reference, hypothesis) {
  const r = [...normalizeTokens(reference).join('')]
  const h = [...normalizeTokens(hypothesis).join('')]
  return editCounts(r, h)
}

/** Corpus-level rate: sum(edits) / sum(reference length). Empty reference with insertions -> rate 1 per insertion. */
export function rate(counts) {
  const e = counts.reduce((a, c) => a + c.s + c.d + c.i, 0)
  const n = counts.reduce((a, c) => a + c.n, 0)
  return n === 0 ? (e === 0 ? 0 : 1) : e / n
}

export const hasDevanagari = (s) => DEVANAGARI.test(String(s ?? ''))

/**
 * Deterministic corruption used by `--stub corrupt` (and by the unit test's hand-computed expectations):
 * whitespace words w1..wn (n >= 2) -> "zzz9 w2 .. w(n-1)", i.e. one substitution + one deletion ("zzz9" never matches a reference word, even in translit mode). n = 1 -> "" (one deletion).
 */
export function corruptReference(text) {
  const w = String(text).trim().split(/\s+/).filter(Boolean)
  if (w.length <= 1) return ''
  return ['zzz9', ...w.slice(1, -1)].join(' ')
}

/**
 * Maya patch P1-6: raw PCM s16le <-> WAV helpers for streamed TTS.
 *
 * Browser-safe (Uint8Array / DataView only, no Buffer): the host wraps each streamed PCM segment in a WAV
 * header so the client decodes it like any other sentence, and the client wraps raw `audio/pcm` frames the same way before decoding. Every WAV made here is a 44-byte RIFF header plus the
 * PCM data, so merging segments back into one WAV (the replay cache) is a plain header rewrite.
 */

/** Maya streams 24 kHz mono 16-bit PCM. */
export const MAYA_SAMPLE_RATE = 24000

const HEADER_BYTES = 44

/** Wrap PCM s16le samples in a 44-byte WAV header. An odd trailing byte is dropped (no half samples). */
export function pcm16ToWav(pcm: Uint8Array, sampleRate = MAYA_SAMPLE_RATE, channels = 1): Uint8Array<ArrayBuffer> {
  const dataLen = pcm.length - (pcm.length % 2)
  const out = new Uint8Array(HEADER_BYTES + dataLen)
  const v = new DataView(out.buffer)
  const ascii = (off: number, s: string): void => {
    for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i)
  }
  ascii(0, 'RIFF')
  v.setUint32(4, 36 + dataLen, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, channels, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * channels * 2, true)
  v.setUint16(32, channels * 2, true)
  v.setUint16(34, 16, true)
  ascii(36, 'data')
  v.setUint32(40, dataLen, true)
  out.set(pcm.subarray(0, dataLen), HEADER_BYTES)
  return out
}

/** Header fields of a canonical 44-byte PCM16 WAV, or null when the bytes are not one. */
export function readPcm16Wav(wav: Uint8Array): { sampleRate: number; channels: number; data: Uint8Array } | null {
  if (wav.length < HEADER_BYTES) return null
  const tag = (off: number): string => String.fromCharCode(wav[off]!, wav[off + 1]!, wav[off + 2]!, wav[off + 3]!)
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') return null
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  if (v.getUint16(20, true) !== 1 || v.getUint16(34, true) !== 16) return null
  const dataLen = Math.min(v.getUint32(40, true), wav.length - HEADER_BYTES)
  return { sampleRate: v.getUint32(24, true), channels: v.getUint16(22, true), data: wav.subarray(HEADER_BYTES, HEADER_BYTES + dataLen) }
}

/**
 * Merge PCM16 WAV segments (same rate and channel count) into one WAV. Returns null when any segment is not
 * such a WAV or the formats differ (the caller then keeps no merged copy).
 */
export function concatPcm16Wavs(parts: Uint8Array[]): Uint8Array<ArrayBuffer> | null {
  if (parts.length === 0) return null
  const parsed = parts.map(readPcm16Wav)
  const first = parsed[0]
  if (!first) return null
  let total = 0
  for (const p of parsed) {
    if (!p || p.sampleRate !== first.sampleRate || p.channels !== first.channels) return null
    total += p.data.length
  }
  const pcm = new Uint8Array(total)
  let off = 0
  for (const p of parsed) {
    pcm.set(p!.data, off)
    off += p!.data.length
  }
  return pcm16ToWav(pcm, first.sampleRate, first.channels)
}

/**
 * Raw little-endian PCM MIME (`audio/pcm`, optional `;rate=`): returns the sample rate, or null for any
 * other MIME. Missing rate = Maya's 24 kHz. `audio/L16` is not accepted: RFC 2586 makes it big-endian.
 */
export function rawPcmRate(mime: string | undefined): number | null {
  if (typeof mime !== 'string') return null
  const [base, ...params] = mime.toLowerCase().split(';').map((s) => s.trim())
  if (base !== 'audio/pcm') return null
  for (const p of params) {
    const m = /^rate=(\d{4,6})$/.exec(p)
    if (m) return Number(m[1])
  }
  return MAYA_SAMPLE_RATE
}

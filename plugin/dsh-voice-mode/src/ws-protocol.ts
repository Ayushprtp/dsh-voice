/**
 * Maya patch D1 (ADR-0004): wire format of the single per-session voice WebSocket.
 * Pure helpers shared by host (ws-transport-host.ts) and browser (ws-transport-client.ts).
 *
 * The socket is only a carrier: every uplink message is exactly one `/voice-mode/asr` request and
 * every downlink event is exactly one `/voice-mode/stream` SSE event, with the same query strings,
 * status codes and JSON bodies. So every request/response guard of the HTTP path (segmentEpoch,
 * detectGeneration, resetGen, turnGen, TTS q.epoch, reject lines, byte watermarks) keeps working
 * unchanged on both transports.
 *
 * Uplink binary frame (client → host), little-endian:
 *   u8  version (= 1)
 *   u8  kind    (= 1: asr request)
 *   u32 reqId   (client request id; echoed in the reply)
 *   u32 epoch   (segmentEpoch of the request, 0 if none; diagnostics only — the host uses the query)
 *   u16 qsLen   + qsLen bytes UTF-8 query string of the HTTP URL (without '?'); padded with one zero
 *               byte when needed so the PCM starts at an even offset
 *   int16 PCM   mono, the client capture rate (16 kHz), little-endian; host converts back to f32
 *
 * Uplink text frames: `p <clientTimeMs>` (heartbeat).
 *
 * Downlink text frames (host → client), first line is the kind:
 *   `e\n<seq>\n<event>\n<data>`    one SSE event (data = the exact JSON the SSE `data:` line carries)
 *   `r\n<reqId>\n<status>\n<body>` reply to an uplink request (status 0 = host dropped the request)
 *   `h\n<json>`                     hello after (re)connect: { connId, resumed, replayed, lastSeq }
 *   `p\n<echo>`                     heartbeat answer
 *   `x\n<status>\n<body>`           the stream route refused (e.g. 429 too_many_streams); socket closes
 */

export const WS_PROTOCOL_VERSION = 1
export const WS_KIND_ASR = 1
/** Fixed header bytes before the query string. */
export const WS_UP_HEADER = 12
/** Query strings longer than this are rejected (the real ones are < 120 bytes). */
export const WS_MAX_QUERY = 512
/** One uplink message: 2 MiB of int16 (= 64 s at 16 kHz, same bound as the HTTP 4 MiB f32 limit) + header. */
export const WS_MAX_MESSAGE = 2 * 1024 * 1024 + WS_UP_HEADER + WS_MAX_QUERY + 2
/** Client heartbeat interval. */
export const WS_PING_MS = 3000
/** A socket with no inbound frame for this long is dead (both ends; spec: ≤ 10 s). */
export const WS_DEAD_MS = 9000
/** The first connect must open within this time or the session falls back to HTTP+SSE. */
export const WS_OPEN_TIMEOUT_MS = 2000
/** Host keeps a dropped connection's stream (and buffers its events) this long for a resume. */
export const WS_RESUME_GRACE_MS = 5000
/** Unexpected closes within WS_FLAP_WINDOW_MS that switch the page to HTTP for the rest of the session. */
export const WS_FLAP_LIMIT = 3
export const WS_FLAP_WINDOW_MS = 60000
/** Replay ring per connection. */
export const WS_RING_MAX_EVENTS = 512
export const WS_RING_MAX_BYTES = 4 * 1024 * 1024

export interface UplinkRequest {
  reqId: number
  epoch: number
  query: string
  pcm: Int16Array
}

const enc = new TextEncoder()
const dec = new TextDecoder()

/** f32 [-1, 1] → int16 (clamped, NaN → 0). */
export function f32ToInt16(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length)
  for (let i = 0; i < f.length; i++) {
    const v = f[i]
    if (!(v === v)) continue // NaN
    const c = v >= 1 ? 1 : v <= -1 ? -1 : v
    out[i] = c < 0 ? Math.round(c * 32768) : Math.round(c * 32767)
  }
  return out
}

/** int16 → f32 (the inverse of f32ToInt16 up to quantisation, |err| ≤ 1/32767). */
export function int16ToF32(s: Int16Array): Float32Array {
  const out = new Float32Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s[i] < 0 ? s[i] / 32768 : s[i] / 32767
  return out
}

/** Read `epoch=` from an /asr query string (0 when absent or malformed). */
export function epochOfQuery(query: string): number {
  const m = /(?:^|&)epoch=(\d{1,10})(?:&|$)/.exec(query)
  const n = m ? Number(m[1]) : 0
  return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : 0
}

export function encodeUplink(r: UplinkRequest): ArrayBuffer {
  const q = enc.encode(r.query)
  if (q.length > WS_MAX_QUERY) throw new Error('query too long')
  let pcmAt = WS_UP_HEADER + q.length
  if (pcmAt % 2 !== 0) pcmAt++
  const buf = new ArrayBuffer(pcmAt + r.pcm.length * 2)
  const dv = new DataView(buf)
  dv.setUint8(0, WS_PROTOCOL_VERSION)
  dv.setUint8(1, WS_KIND_ASR)
  dv.setUint32(2, r.reqId >>> 0, true)
  dv.setUint32(6, r.epoch >>> 0, true)
  dv.setUint16(10, q.length, true)
  new Uint8Array(buf, WS_UP_HEADER, q.length).set(q)
  for (let i = 0; i < r.pcm.length; i++) dv.setInt16(pcmAt + i * 2, r.pcm[i], true)
  return buf
}

/** Parse one uplink binary message; null when malformed (wrong version/kind, truncated, odd PCM bytes). */
export function decodeUplink(bytes: Uint8Array): UplinkRequest | null {
  if (bytes.length < WS_UP_HEADER) return null
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (dv.getUint8(0) !== WS_PROTOCOL_VERSION || dv.getUint8(1) !== WS_KIND_ASR) return null
  const reqId = dv.getUint32(2, true)
  const epoch = dv.getUint32(6, true)
  const qLen = dv.getUint16(10, true)
  if (qLen > WS_MAX_QUERY || WS_UP_HEADER + qLen > bytes.length) return null
  const query = dec.decode(bytes.subarray(WS_UP_HEADER, WS_UP_HEADER + qLen))
  let pcmAt = WS_UP_HEADER + qLen
  if (pcmAt % 2 !== 0) pcmAt++
  const pcmBytes = bytes.length - pcmAt
  if (pcmBytes < 0 || pcmBytes % 2 !== 0) return null
  const pcm = new Int16Array(pcmBytes / 2)
  for (let i = 0; i < pcm.length; i++) pcm[i] = dv.getInt16(pcmAt + i * 2, true)
  return { reqId, epoch, query, pcm }
}

export type Downlink =
  | { kind: 'event'; seq: number; event: string; data: string }
  | { kind: 'reply'; reqId: number; status: number; body: string }
  | { kind: 'hello'; connId: string; resumed: boolean; replayed: number; lastSeq: number }
  | { kind: 'pong'; echo: string }
  | { kind: 'refused'; status: number; body: string }

export const encodeEvent = (seq: number, event: string, data: string): string => `e\n${seq}\n${event}\n${data}`
export const encodeReply = (reqId: number, status: number, body: string): string => `r\n${reqId}\n${status}\n${body}`
export const encodeHello = (h: { connId: string; resumed: boolean; replayed: number; lastSeq: number }): string =>
  `h\n${JSON.stringify(h)}`
export const encodePong = (echo: string): string => `p\n${echo}`
export const encodeRefused = (status: number, body: string): string => `x\n${status}\n${body}`

/** Split off `n` newline-terminated header fields; the rest (may contain newlines) is the last field. */
function fields(text: string, n: number): string[] | null {
  const out: string[] = []
  let at = 0
  for (let i = 0; i < n; i++) {
    const nl = text.indexOf('\n', at)
    if (nl < 0) return null
    out.push(text.slice(at, nl))
    at = nl + 1
  }
  out.push(text.slice(at))
  return out
}

const isUint = (s: string): boolean => /^\d{1,15}$/.test(s)

export function decodeDownlink(text: string): Downlink | null {
  const kind = text.slice(0, 2)
  if (kind === 'e\n') {
    const f = fields(text.slice(2), 2)
    if (!f || !isUint(f[0]) || !f[1]) return null
    return { kind: 'event', seq: Number(f[0]), event: f[1], data: f[2] }
  }
  if (kind === 'r\n') {
    const f = fields(text.slice(2), 2)
    if (!f || !isUint(f[0]) || !isUint(f[1])) return null
    return { kind: 'reply', reqId: Number(f[0]), status: Number(f[1]), body: f[2] }
  }
  if (kind === 'h\n') {
    try {
      const h = JSON.parse(text.slice(2)) as { connId?: unknown; resumed?: unknown; replayed?: unknown; lastSeq?: unknown }
      if (typeof h.connId !== 'string') return null
      return {
        kind: 'hello',
        connId: h.connId,
        resumed: h.resumed === true,
        replayed: typeof h.replayed === 'number' ? h.replayed : 0,
        lastSeq: typeof h.lastSeq === 'number' ? h.lastSeq : 0,
      }
    } catch {
      return null
    }
  }
  if (kind === 'p\n') return { kind: 'pong', echo: text.slice(2) }
  if (kind === 'x\n') {
    const f = fields(text.slice(2), 1)
    if (!f || !isUint(f[0])) return null
    return { kind: 'refused', status: Number(f[0]), body: f[1] }
  }
  return null
}

/**
 * Parse what the existing /stream handler writes into SSE text blocks. The handler only ever writes
 * `retry: N\n\n`, `: hb\n` and `event: <name>\ndata: <json>\n\n` (one data line; JSON has no raw newline).
 * Returns the events found; partial blocks are kept in `rest` for the next write.
 */
export function parseSseWrites(buffer: string): { events: Array<{ event: string; data: string }>; rest: string } {
  const events: Array<{ event: string; data: string }> = []
  let rest = buffer
  for (;;) {
    const end = rest.indexOf('\n\n')
    // Comment-only heartbeat lines (": hb\n") are never followed by a blank line: drop them eagerly.
    if (end < 0) {
      rest = rest.replace(/^(?::[^\n]*\n)+/, '')
      break
    }
    const block = rest.slice(0, end)
    rest = rest.slice(end + 2)
    let event = 'message'
    const data: string[] = []
    for (const line of block.split('\n')) {
      if (line.startsWith(':') || line === '') continue
      if (line.startsWith('event: ')) event = line.slice(7)
      else if (line.startsWith('data: ')) data.push(line.slice(6))
    }
    if (data.length > 0) events.push({ event, data: data.join('\n') })
  }
  return { events, rest }
}

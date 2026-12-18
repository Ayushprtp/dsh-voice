/**
 * Maya patch P1-6: streaming Maya TTS over `WS {baseUrl}/tts/stream`.
 *
 * Why: the OpenAI-compatible `/audio/speech` path returns a sentence only when it is fully synthesized
 * (~1 s per sentence on Maya). The WebSocket sends 80 ms PCM frames as they are made, so the first audio of
 * a sentence can play after ~0.1 s.
 *
 * Shape: this engine wraps the existing OpenAI-compatible engine (`http`). The stream path is used for
 * spoken sentences (`synthesizeStreaming`); everything else (settings-card preview, status, the local
 * fallback chain) is the HTTP engine, unchanged. When the socket cannot open, sends an error, or no audio
 * arrives within `firstAudioTimeoutMs`, the sentence is synthesized through the HTTP engine instead and the
 * stream path rests for `cooldownMs`.
 *
 * One socket per engine (all sessions share it; the protocol multiplexes contexts by `context_id`), opened
 * once and reused: a new connection per sentence costs ~300 ms more before the first audio.
 *
 * Protocol (maya3/server.py, read-only): server `metadata` → client `speak {context_id, text, voice,
 * binary:true}` → binary frames `uint32-LE len(cid) | cid | PCM s16le 24 kHz mono` → `end` (or `error`);
 * `cancel {context_id}` stops a context. Each streamed segment is handed on as a self-contained WAV.
 *
 * Barge-in: `interrupt()` cancels every open context and settles it at once; `onChunk` returning false
 * (stale epoch in the queue) cancels that context. No chunk is delivered after either.
 */
import type { TtsEngine, TtsEngineStatus, TtsStreamChunk } from './tts-queue.ts'
import { stripEmotionTags } from './emotion.ts'
import { redactSecrets } from './redact.ts'
import { MAYA_SAMPLE_RATE, pcm16ToWav } from './pcm-wav.ts'

/** The subset of the WHATWG WebSocket the engine uses (Node 22+ global, or a test double). */
export interface MayaSocket {
  readonly readyState: number
  binaryType: string
  onopen: ((ev: unknown) => void) | null
  onmessage: ((ev: { data: unknown }) => void) | null
  onerror: ((ev: unknown) => void) | null
  onclose: ((ev: unknown) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

/** `dispatcher` (A1): undici dispatcher pinned to the allowlist-checked address; absent = default connection. */
export type MayaSocketFactory = (url: string, headers: Record<string, string>, dispatcher?: object) => MayaSocket

export interface MayaStreamOptions {
  /** `ws(s)://…/tts/stream`; see mayaStreamUrl. */
  wsUrl: string
  /** Optional Bearer key (host-only; sent as a handshake header, never logged). */
  apiKey?: string
  voice: string
  /** Optional language hint (`hi`, `en`, …); empty = the server guesses from the script. */
  language?: string
  /** The OpenAI-compatible engine: fallback for failed streams, and preview/status. */
  http: TtsEngine
  /** No audio within this time (socket open included) = stream failed, use HTTP. */
  firstAudioTimeoutMs?: number
  /** Longest gap between frames once audio started; longer = the sentence ends with what arrived. */
  idleTimeoutMs?: number
  /** After a stream failure, use HTTP for this long before trying the socket again. */
  cooldownMs?: number
  /** Audio lead (ms of queued playback) below which every frame is forwarded at once. */
  leadMs?: number
  /** Once the lead is reached, frames are grouped into segments of at least this many ms. */
  segmentMs?: number
  /** Open the socket at construction so the first sentence does not pay the handshake. */
  prewarm?: boolean
  /** Test injection; default = global WebSocket (Node 22+). null = no WebSocket available. */
  createSocket?: MayaSocketFactory | null
  now?: () => number
  /**
   * A1 host allowlist: checked before every socket open; rejects (e.g. `OutboundBlockedError`) = no socket is
   * opened and the sentence falls back to the HTTP engine. Returns the pinned dispatcher. Absent = no check.
   */
  guard?: (url: string) => Promise<{ dispatcher?: object }>
  /** Maya patch B4: circuit breaker port for the WebSocket path (down = HTTP at once). */
  health?: { isDown(): boolean; report(ok: boolean, error?: unknown): void }
}

export class MayaStreamError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'MayaStreamError'
    this.code = code
  }
}

const WS_OPEN = 1
const BYTES_PER_MS = (MAYA_SAMPLE_RATE * 2) / 1000

/** `{baseUrl}/tts/stream` with http→ws / https→wss; tolerates a trailing `/audio/speech`. Credentials refused. */
export function mayaStreamUrl(baseUrl: string): string {
  const url = new URL(baseUrl.trim())
  if (url.protocol === 'http:') url.protocol = 'ws:'
  else if (url.protocol === 'https:') url.protocol = 'wss:'
  else if (url.protocol !== 'ws:' && url.protocol !== 'wss:') throw new MayaStreamError('maya_bad_url', 'baseUrl must be http(s) or ws(s)')
  if (url.username || url.password) throw new MayaStreamError('maya_bad_url', 'baseUrl must not include credentials')
  let path = url.pathname.replace(/\/+$/, '')
  if (path.endsWith('/tts/stream')) path = path.slice(0, -'/tts/stream'.length)
  if (path.endsWith('/audio/speech')) path = path.slice(0, -'/audio/speech'.length)
  url.pathname = `${path}/tts/stream`
  url.search = ''
  url.hash = ''
  return url.toString()
}

function defaultSocketFactory(): MayaSocketFactory | null {
  const WS = (globalThis as { WebSocket?: new (url: string, init?: unknown) => MayaSocket }).WebSocket
  if (typeof WS !== 'function') return null
  // undici's WebSocket (Node 22+) accepts `{ headers, dispatcher }`; only pass an init object when needed.
  return (url, headers, dispatcher) => {
    const init: Record<string, unknown> = {}
    if (Object.keys(headers).length > 0) init.headers = headers
    if (dispatcher) init.dispatcher = dispatcher
    return Object.keys(init).length > 0 ? new WS(url, init) : new WS(url)
  }
}

interface StreamContext {
  audio(pcm: Uint8Array): void
  end(reason: string): void
  fail(err: Error): void
}

export class MayaStreamTtsEngine implements TtsEngine {
  private voice: string
  private readonly options: MayaStreamOptions
  private readonly http: TtsEngine
  private readonly factory: MayaSocketFactory | null
  private readonly firstAudioTimeoutMs: number
  private readonly idleTimeoutMs: number
  private readonly cooldownMs: number
  private readonly leadMs: number
  private readonly segmentMs: number
  private readonly now: () => number
  private sock: MayaSocket | null = null
  private opening: Promise<MayaSocket> | null = null
  private readonly contexts = new Map<string, StreamContext>()
  private nextId = 0
  private downUntil = 0
  private closed = false
  private warnedNoSocket = false
  /** Last stream failure (diagnostics / tests; the status card shows the HTTP engine's state). */
  lastStreamError?: MayaStreamError
  /** Sockets opened so far (tests assert reuse). */
  socketsOpened = 0

  constructor(options: MayaStreamOptions) {
    this.options = options
    this.http = options.http
    this.voice = options.voice
    this.factory = options.createSocket === undefined ? defaultSocketFactory() : options.createSocket
    this.firstAudioTimeoutMs = options.firstAudioTimeoutMs ?? 3000
    this.idleTimeoutMs = options.idleTimeoutMs ?? 3000
    this.cooldownMs = options.cooldownMs ?? 30000
    this.leadMs = options.leadMs ?? 400
    this.segmentMs = options.segmentMs ?? 320
    this.now = options.now ?? Date.now
    if (options.prewarm && this.factory) void this.ensureSocket().catch(() => undefined)
  }

  get mime(): string {
    return this.http.mime
  }

  updateVoice(voice: string, rate?: number): void {
    this.voice = voice.trim() || this.options.voice
    this.http.updateVoice(voice, rate)
  }

  synthesize(text: string, options?: { voice?: string; rate?: number }): Promise<Buffer> {
    return this.http.synthesize(text, options)
  }

  /** Whole-sentence synthesis (settings preview): the HTTP engine. */
  async synthesizeWithMime(text: string, options: { voice?: string; rate?: number } = {}): Promise<{ buf: Buffer; mime: string }> {
    if (this.http.synthesizeWithMime) return this.http.synthesizeWithMime(text, options)
    return { buf: await this.http.synthesize(text, options), mime: this.http.mime }
  }

  /**
   * Stream one sentence. Returns null when its audio went out through `onChunk` (at least one chunk), or a
   * whole-sentence result (HTTP fallback, or empty audio). Throws an AbortError when interrupted.
   */
  async synthesizeStreaming(
    text: string,
    onChunk: (chunk: TtsStreamChunk) => boolean,
    options: { voice?: string; rate?: number } = {},
  ): Promise<{ buf: Buffer; mime: string } | null> {
    if (this.closed) throw new MayaStreamError('maya_closed', 'stream TTS engine closed')
    const input = stripEmotionTags(text).replace(/\s+/g, ' ').trim()
    if (input === '') return { buf: Buffer.alloc(0), mime: 'audio/wav' }
    if (!this.factory) {
      if (!this.warnedNoSocket) {
        this.warnedNoSocket = true
        console.warn('[dsh-voice-mode] no WebSocket in this Node runtime (needs Node 22+): Maya streaming off, using /audio/speech')
      }
      return this.viaHttp(text, options)
    }
    if (this.now() < this.downUntil || this.options.health?.isDown()) return this.viaHttp(text, options)
    const voice = (options.voice || this.voice || '').trim()
    let emitted = 0
    try {
      await this.stream(input, voice, (wav) => {
        const ok = onChunk({ buf: wav, mime: 'audio/wav' })
        if (ok) emitted++
        return ok
      })
      this.options.health?.report(true) // Maya patch B4
      return emitted > 0 ? null : { buf: Buffer.alloc(0), mime: 'audio/wav' }
    } catch (e) {
      if (this.closed) throw new MayaStreamError('maya_closed', 'stream TTS engine closed')
      if ((e as Error).name === 'AbortError') throw e
      const err = e instanceof MayaStreamError ? e : new MayaStreamError('maya_ws_failed', String(e))
      this.lastStreamError = err
      this.options.health?.report(false, err) // Maya patch B4
      if (emitted > 0) {
        // Audio already played: re-synthesizing would repeat it. The sentence ends with what arrived.
        console.warn(`[dsh-voice-mode] Maya stream broke mid-sentence; the sentence ends early: ${redactSecrets(err)}`)
        return null
      }
      this.downUntil = this.now() + this.cooldownMs
      console.warn(`[dsh-voice-mode] Maya stream failed, using /audio/speech for ${this.cooldownMs} ms: ${redactSecrets(err)}`)
      return this.viaHttp(text, options)
    }
  }

  private async viaHttp(text: string, options: { voice?: string; rate?: number }): Promise<{ buf: Buffer; mime: string }> {
    if (this.closed) throw new MayaStreamError('maya_closed', 'stream TTS engine closed')
    return this.synthesizeWithMime(text, options)
  }

  private ensureSocket(): Promise<MayaSocket> {
    if (this.sock && this.sock.readyState === WS_OPEN) return Promise.resolve(this.sock)
    if (this.opening) return this.opening
    if (!this.factory) return Promise.reject(new MayaStreamError('maya_no_websocket', 'no WebSocket available'))
    const guard = this.options.guard
    if (!guard) return this.openSocket(this.factory)
    // A1: allowlist check (and DNS pin) before the socket exists.
    const factory = this.factory
    const checked = guard(this.options.wsUrl).then(
      (g) => {
        if (this.closed) throw new MayaStreamError('maya_closed', 'stream TTS engine closed')
        return this.openSocket(factory, g.dispatcher)
      },
      (e: unknown) => {
        const code = (e as { code?: unknown })?.code
        throw new MayaStreamError(code === 'host_not_allowed' ? 'host_not_allowed' : 'maya_ws_failed', String(e))
      },
    )
    this.opening = checked
    const clear = (): void => {
      if (this.opening === checked) this.opening = null
    }
    checked.then(clear, clear)
    return checked
  }

  private openSocket(factory: MayaSocketFactory, dispatcher?: object): Promise<MayaSocket> {
    const headers: Record<string, string> = {}
    if (this.options.apiKey) headers.authorization = `Bearer ${this.options.apiKey}`
    let sock: MayaSocket
    try {
      sock = dispatcher ? factory(this.options.wsUrl, headers, dispatcher) : factory(this.options.wsUrl, headers)
    } catch (e) {
      return Promise.reject(new MayaStreamError('maya_ws_failed', String(e)))
    }
    this.socketsOpened++
    sock.binaryType = 'arraybuffer'
    const opening = new Promise<MayaSocket>((resolve, reject) => {
      let opened = false
      sock.onopen = () => {
        opened = true
        if (this.closed) {
          sock.close()
          reject(new MayaStreamError('maya_closed', 'stream TTS engine closed'))
          return
        }
        this.sock = sock
        resolve(sock)
      }
      sock.onmessage = (ev) => this.onMessage(ev.data)
      const lost = (why: string): void => {
        if (this.sock === sock) this.sock = null
        if (!opened) reject(new MayaStreamError('maya_ws_failed', why))
        opened = true // reject once
        for (const ctx of [...this.contexts.values()]) ctx.fail(new MayaStreamError('maya_ws_closed', why))
      }
      sock.onerror = () => lost('WebSocket error')
      sock.onclose = () => lost('WebSocket closed')
    })
    this.opening = opening
    const clear = (): void => {
      if (this.opening === opening) this.opening = null
    }
    opening.then(clear, clear)
    return opening
  }

  private onMessage(data: unknown): void {
    if (typeof data === 'string') {
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(data) as Record<string, unknown>
      } catch {
        return
      }
      const cid = typeof msg.context_id === 'string' ? msg.context_id : null
      const ctx = cid === null ? undefined : this.contexts.get(cid)
      if (msg.type === 'metadata') {
        if (msg.sample_rate !== MAYA_SAMPLE_RATE || msg.encoding !== 'pcm_s16le' || (msg.channels ?? 1) !== 1) {
          console.warn(`[dsh-voice-mode] Maya stream metadata is not 24 kHz mono pcm_s16le; streaming off for ${this.cooldownMs} ms`)
          this.downUntil = this.now() + this.cooldownMs
          for (const c of [...this.contexts.values()]) c.fail(new MayaStreamError('maya_bad_format', 'unexpected stream format'))
          this.sock?.close()
        }
        return
      }
      if (!ctx) return
      if (msg.type === 'audio' && typeof msg.audio === 'string') ctx.audio(new Uint8Array(Buffer.from(msg.audio, 'base64')))
      else if (msg.type === 'end') ctx.end(typeof msg.reason === 'string' ? msg.reason : '')
      else if (msg.type === 'error') ctx.fail(new MayaStreamError(`maya_${typeof msg.code === 'string' ? msg.code : 'error'}`, typeof msg.error === 'string' ? msg.error : 'stream error'))
      return
    }
    let bytes: Uint8Array | null = null
    if (data instanceof ArrayBuffer) bytes = new Uint8Array(data)
    else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    if (!bytes || bytes.length < 4) return
    const n = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true)
    if (4 + n > bytes.length) return
    const cid = Buffer.from(bytes.subarray(4, 4 + n)).toString('utf8')
    this.contexts.get(cid)?.audio(bytes.subarray(4 + n))
  }

  /** Run one speak context; `deliver` gets ordered WAV segments and returns false to stop. */
  private stream(text: string, voice: string, deliver: (wav: Buffer) => boolean): Promise<void> {
    const cid = `dsh${++this.nextId}`
    return new Promise<void>((resolve, reject) => {
      let done = false
      let pending: Uint8Array[] = []
      let pendingBytes = 0
      let carry: Uint8Array | null = null
      let emittedBytes = 0
      let firstEmitAt = 0
      let timer: ReturnType<typeof setTimeout> | null = null
      const arm = (ms: number, code: string, why: string): void => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          this.sendCancel(cid)
          settle(new MayaStreamError(code, why))
        }, ms)
      }
      const settle = (err?: Error): void => {
        if (done) return
        done = true
        if (timer) clearTimeout(timer)
        this.contexts.delete(cid)
        if (err) reject(err)
        else resolve()
      }
      const flush = (): boolean => {
        if (pendingBytes === 0) return true
        const pcm = new Uint8Array(pendingBytes)
        let off = 0
        for (const p of pending) {
          pcm.set(p, off)
          off += p.length
        }
        pending = []
        pendingBytes = 0
        if (firstEmitAt === 0) firstEmitAt = this.now()
        emittedBytes += pcm.length
        const wav = pcm16ToWav(pcm)
        if (deliver(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength))) return true
        // The queue dropped it (barge-in / stale epoch): stop the server work and settle as aborted.
        this.sendCancel(cid)
        settle(abortError())
        return false
      }
      const ctx: StreamContext = {
        audio: (raw) => {
          if (done || raw.length === 0) return
          let pcm = raw
          if (carry) {
            const joined = new Uint8Array(carry.length + raw.length)
            joined.set(carry)
            joined.set(raw, carry.length)
            pcm = joined
            carry = null
          }
          if (pcm.length % 2 === 1) {
            carry = pcm.slice(pcm.length - 1)
            pcm = pcm.subarray(0, pcm.length - 1)
          }
          if (pcm.length === 0) return
          pending.push(pcm.slice())
          pendingBytes += pcm.length
          arm(this.idleTimeoutMs, 'maya_ws_stalled', `no audio for ${this.idleTimeoutMs} ms`)
          // Forward at once while the client has little queued; then group frames into segments.
          const leadMs = emittedBytes / BYTES_PER_MS - (this.now() - firstEmitAt)
          if (emittedBytes === 0 || leadMs < this.leadMs || pendingBytes / BYTES_PER_MS >= this.segmentMs) flush()
        },
        end: (reason) => {
          if (done) return
          if (reason === 'cancelled') {
            settle(abortError())
            return
          }
          if (flush()) settle()
        },
        fail: (err) => settle(err),
      }
      this.contexts.set(cid, ctx)
      arm(this.firstAudioTimeoutMs, 'maya_ws_timeout', `no audio within ${this.firstAudioTimeoutMs} ms`)
      this.ensureSocket().then(
        (sock) => {
          if (done) return
          const msg: Record<string, unknown> = { type: 'speak', context_id: cid, text, binary: true }
          if (voice) msg.voice = voice
          if (this.options.language) msg.language = this.options.language
          try {
            sock.send(JSON.stringify(msg))
          } catch (e) {
            settle(new MayaStreamError('maya_ws_failed', String(e)))
          }
        },
        (err) => settle(err instanceof MayaStreamError ? err : new MayaStreamError('maya_ws_failed', String(err))),
      )
    })
  }

  private sendCancel(cid: string): void {
    const sock = this.sock
    if (!sock || sock.readyState !== WS_OPEN) return
    try {
      sock.send(JSON.stringify({ type: 'cancel', context_id: cid }))
    } catch {
      // socket going away: the server cancels its contexts on close
    }
  }

  /** Barge-in: cancel every open context now (no chunk is delivered after this). The socket stays open. */
  interrupt(): void {
    for (const [cid, ctx] of [...this.contexts]) {
      this.sendCancel(cid)
      ctx.fail(abortError())
    }
    this.http.interrupt?.()
  }

  status(): TtsEngineStatus {
    // Maya patch C1: the Maya stream has no speed control.
    return { ...(this.http.status?.() ?? { engine: 'openai', ready: true, loading: false }), speedUnsupported: true }
  }

  async close(): Promise<void> {
    this.closed = true
    this.interrupt()
    const sock = this.sock
    this.sock = null
    try {
      sock?.close()
    } catch {
      // ignore
    }
    await this.http.close()
  }
}

function abortError(): Error {
  const e = new Error('Maya stream interrupted')
  e.name = 'AbortError'
  return e
}

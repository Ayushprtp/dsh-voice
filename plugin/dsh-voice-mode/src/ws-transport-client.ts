/**
 * Maya patch D1 (ADR-0004): browser side of the per-session voice WebSocket.
 *
 * `WsVoiceStream` is a drop-in for the `EventSource` the voice bus already uses (addEventListener /
 * close / readyState), so every existing stream handler in client.tsx stays the same. It also offers
 * `request(url, init)`, a fetch-compatible function for the `/asr` uplink (asr.ts `fetchAsr` hook):
 * same URL, same status codes, same JSON — only the carrier changes, so the epoch / generation guards
 * of asr.ts keep working unchanged.
 *
 * Fallback to HTTP+SSE is automatic and sticky for the page session (`WsTransportState.httpOnly`):
 *  - the first socket does not say hello within WS_OPEN_TIMEOUT_MS (upgrade refused, proxy without
 *    upgrade support, route off), or
 *  - the socket drops WS_FLAP_LIMIT times within WS_FLAP_WINDOW_MS.
 * While the socket is down, `request()` uses plain fetch, so no uplink is ever blocked on the socket.
 *
 * Resume: a drop without a close frame reconnects with `resume=<connId>&last=<seq>` (attempts at
 * 0 / 250 / 750 / 1500 ms). If the host still holds the stream it replays the missed events and the
 * page sees nothing. If that does not work within WS_ERROR_DELAY_MS the page gets the same 'error'
 * an EventSource drop gives (status bar "disconnected"), and later connects are fresh ('open' clears
 * reject lines and chunk buffers, exactly like an EventSource reconnect).
 */
import {
  WS_DEAD_MS,
  WS_FLAP_LIMIT,
  WS_FLAP_WINDOW_MS,
  WS_OPEN_TIMEOUT_MS,
  WS_PING_MS,
  decodeDownlink,
  encodeUplink,
  epochOfQuery,
  f32ToInt16,
} from './ws-protocol.ts'

/** After this long without a successful resume the page is told the stream is down (EventSource 'error'). */
export const WS_ERROR_DELAY_MS = 2000

/** Node-hosted use (tests, dsh Desktop preload) must not be kept alive by the heartbeat; no-op in browsers. */
const unrefTimer = (t: unknown): void => {
  ;(t as { unref?: () => void } | null)?.unref?.()
}
const RECONNECT_STEPS_MS = [0, 250, 750, 1500, 3000]

type Listener = (e: { type: string; data: string }) => void

/** Per page session; survives stream re-creation (e.g. after 'replaced' with a new tab id). */
export interface WsTransportState {
  httpOnly: boolean
  flaps: number[]
  reason?: string
}

export const newWsTransportState = (): WsTransportState => ({ httpOnly: false, flaps: [] })

export interface WsVoiceStreamOptions {
  /** e.g. `${location.origin}/voice-mode` */
  base: string
  tabId: string
  state: WsTransportState
  makeWebSocket?: (url: string) => WebSocket
  makeEventSource?: (url: string) => EventSource
  fetchImpl?: typeof fetch
  /** Called once when the page switches to HTTP+SSE. */
  onFallback?: (reason: string) => void
  /** Diagnostics only. */
  onStats?: (s: WsClientStats) => void
  /** Test hooks: override the protocol timings. */
  timing?: Partial<WsClientTiming>
}

export interface WsClientTiming {
  pingMs: number
  deadMs: number
  openTimeoutMs: number
  errorDelayMs: number
  reconnectStepsMs: number[]
}

export interface WsClientStats {
  mode: 'ws' | 'http'
  connects: number
  resumes: number
  fresh: number
  drops: number
  replayed: number
  wsRequests: number
  httpRequests: number
}

interface Pending {
  resolve: (r: Response) => void
  reject: (e: unknown) => void
  cleanup: () => void
}

export function wsUrlFromHttp(base: string): string {
  return base.replace(/^http(s?):/i, (_m, s: string) => `ws${s}:`).replace(/\/+$/, '') + '/ws'
}

export class WsVoiceStream {
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSED = 2
  private readonly opts: WsVoiceStreamOptions
  private readonly listeners = new Map<string, Set<Listener>>()
  private ws: WebSocket | null = null
  private es: EventSource | null = null
  private closed = false
  private hello = false
  private everConnected = false
  private connId: string | null = null
  private lastSeq = 0
  private lastRx = 0
  private lastPingAt = 0
  private errorFired = false
  private attempt = 0
  private reqId = 0
  private readonly pending = new Map<number, Pending>()
  private openTimer: ReturnType<typeof setTimeout> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private errorTimer: ReturnType<typeof setTimeout> | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  readonly stats: WsClientStats = { mode: 'ws', connects: 0, resumes: 0, fresh: 0, drops: 0, replayed: 0, wsRequests: 0, httpRequests: 0 }

  private readonly t: WsClientTiming

  constructor(opts: WsVoiceStreamOptions) {
    this.opts = opts
    this.t = {
      pingMs: WS_PING_MS,
      deadMs: WS_DEAD_MS,
      openTimeoutMs: WS_OPEN_TIMEOUT_MS,
      errorDelayMs: WS_ERROR_DELAY_MS,
      reconnectStepsMs: RECONNECT_STEPS_MS,
      ...opts.timing,
    }
    if (opts.state.httpOnly) this.startHttp()
    else this.openSocket(false)
  }

  get readyState(): number {
    if (this.closed) return this.CLOSED
    if (this.es) return this.es.readyState
    return this.hello ? this.OPEN : this.CONNECTING
  }

  /** 'ws' while the socket carries the stream; 'http' after the fallback. */
  get mode(): 'ws' | 'http' {
    return this.es ? 'http' : 'ws'
  }

  addEventListener(type: string, fn: Listener): void {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(fn)
    this.es?.addEventListener(type, fn as unknown as EventListener)
  }

  removeEventListener(type: string, fn: Listener): void {
    this.listeners.get(type)?.delete(fn)
    this.es?.removeEventListener(type, fn as unknown as EventListener)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.clearTimers()
    this.failPending('stream closed')
    const ws = this.ws
    this.ws = null
    if (ws) {
      ws.onclose = null
      try {
        ws.close(1000, 'bye')
      } catch {
        // ignore
      }
    }
    this.es?.close()
  }

  /** fetch-compatible /asr uplink: over the socket when it is up, else plain HTTP. */
  request = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const ws = this.ws
    const doFetch = this.opts.fetchImpl ?? fetch
    if (this.closed || this.es || !ws || !this.hello || ws.readyState !== 1) {
      this.stats.httpRequests++
      return doFetch(input, init)
    }
    const url = String(input instanceof Request ? input.url : input)
    const qAt = url.indexOf('?')
    const query = qAt >= 0 ? url.slice(qAt + 1) : ''
    const signal = init?.signal ?? undefined
    if (signal?.aborted) return Promise.reject(signal.reason)
    let pcm: Int16Array
    const body = init?.body
    if (body === undefined || body === null) pcm = new Int16Array(0)
    else if (body instanceof ArrayBuffer) pcm = f32ToInt16(new Float32Array(body))
    else if (ArrayBuffer.isView(body)) pcm = f32ToInt16(new Float32Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)))
    else {
      this.stats.httpRequests++
      return doFetch(input, init) // not a PCM body: keep it on HTTP
    }
    let msg: ArrayBuffer
    const id = (this.reqId = (this.reqId + 1) >>> 0 || 1)
    try {
      msg = encodeUplink({ reqId: id, epoch: epochOfQuery(query), query, pcm })
    } catch {
      this.stats.httpRequests++
      return doFetch(input, init)
    }
    this.stats.wsRequests++
    return new Promise<Response>((resolve, reject) => {
      const onAbort = (): void => {
        this.pending.delete(id)
        reject(signal?.reason)
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      this.pending.set(id, { resolve, reject, cleanup: () => signal?.removeEventListener('abort', onAbort) })
      try {
        ws.send(msg)
      } catch (e) {
        this.pending.get(id)?.cleanup()
        this.pending.delete(id)
        reject(new TypeError(`websocket send failed: ${String(e)}`))
      }
    })
  }

  // ------------------------------------------------------------------ internals

  private dispatch(type: string, data = ''): void {
    const set = this.listeners.get(type)
    if (!set) return
    for (const fn of [...set]) {
      try {
        fn({ type, data })
      } catch {
        // a listener must not break the stream
      }
    }
  }

  private emitStats(): void {
    this.stats.mode = this.mode
    try {
      this.opts.onStats?.({ ...this.stats })
    } catch {
      // ignore
    }
  }

  private clearTimers(): void {
    for (const t of [this.openTimer, this.retryTimer, this.errorTimer]) if (t) clearTimeout(t)
    if (this.pingTimer) clearInterval(this.pingTimer)
    this.openTimer = this.retryTimer = this.errorTimer = null
    this.pingTimer = null
  }

  private failPending(why: string): void {
    for (const [id, p] of this.pending) {
      p.cleanup()
      p.reject(new TypeError(`voice websocket: ${why}`))
      this.pending.delete(id)
    }
  }

  private openSocket(resume: boolean): void {
    if (this.closed || this.es) return
    const params = new URLSearchParams({ tabId: this.opts.tabId })
    if (resume && this.connId) {
      params.set('resume', this.connId)
      params.set('last', String(this.lastSeq))
    }
    const url = `${wsUrlFromHttp(this.opts.base)}?${params.toString()}`
    let ws: WebSocket
    try {
      ws = (this.opts.makeWebSocket ?? ((u: string) => new WebSocket(u)))(url)
    } catch {
      this.onSocketGone(null, 'construct')
      return
    }
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    this.hello = false
    this.stats.connects++
    this.openTimer = setTimeout(() => {
      this.openTimer = null
      if (this.ws === ws && !this.hello) {
        ws.onclose = null
        try {
          ws.close(4002, 'open timeout')
        } catch {
          // ignore
        }
        this.onSocketGone(ws, 'open-timeout')
      }
    }, this.t.openTimeoutMs)
    ws.onmessage = (ev: MessageEvent) => {
      if (this.ws !== ws) return
      this.lastRx = Date.now()
      if (typeof ev.data !== 'string') return
      this.onFrame(ws, ev.data)
    }
    ws.onclose = () => {
      if (this.ws === ws) this.onSocketGone(ws, 'close')
    }
    ws.onerror = () => {
      // onclose follows
    }
  }

  private onFrame(ws: WebSocket, text: string): void {
    const m = decodeDownlink(text)
    if (!m) return
    if (m.kind === 'hello') {
      if (this.openTimer) clearTimeout(this.openTimer)
      this.openTimer = null
      this.hello = true
      this.attempt = 0
      if (this.errorTimer) clearTimeout(this.errorTimer)
      this.errorTimer = null
      this.lastRx = Date.now()
      if (this.pingTimer) clearInterval(this.pingTimer)
      this.pingTimer = setInterval(() => this.heartbeat(ws), Math.min(this.t.pingMs, Math.max(50, Math.floor(this.t.deadMs / 3))))
      unrefTimer(this.pingTimer)
      if (m.resumed && m.connId === this.connId) {
        this.stats.resumes++
        this.stats.replayed += m.replayed
      } else {
        this.connId = m.connId
        this.lastSeq = 0
        this.stats.fresh++
        this.errorFired = false
        // A fresh stream = what an EventSource (re)connect is: the page resets its per-connection state.
        this.dispatch('open')
      }
      this.everConnected = true
      this.emitStats()
      return
    }
    if (m.kind === 'event') {
      if (m.seq <= this.lastSeq) return // duplicate from a replay
      this.lastSeq = m.seq
      this.dispatch(m.event, m.data)
      return
    }
    if (m.kind === 'reply') {
      const p = this.pending.get(m.reqId)
      if (!p) return // aborted / timed out already
      this.pending.delete(m.reqId)
      p.cleanup()
      if (m.status < 200 || m.status > 599) {
        p.reject(new TypeError('voice websocket: request dropped by host'))
        return
      }
      p.resolve(new Response(m.body.length > 0 ? m.body : null, { status: m.status, headers: { 'content-type': 'application/json' } }))
      return
    }
    if (m.kind === 'refused') {
      // Same as an EventSource that got a non-200 answer: error, no reconnect.
      this.closed = true
      this.clearTimers()
      this.failPending('refused')
      this.dispatch('error')
      return
    }
    // pong: liveness only (lastRx already updated)
  }

  private heartbeat(ws: WebSocket): void {
    if (this.ws !== ws) return
    if (Date.now() - this.lastRx > this.t.deadMs) {
      ws.onclose = null
      try {
        ws.close(4001, 'dead') // not 1000: the host keeps the stream for a resume
      } catch {
        // ignore
      }
      this.onSocketGone(ws, 'dead')
      return
    }
    if (Date.now() - this.lastPingAt >= this.t.pingMs - 50) {
      this.lastPingAt = Date.now()
      try {
        ws.send(`p ${this.lastPingAt}`)
      } catch {
        // close follows
      }
    }
  }

  private onSocketGone(ws: WebSocket | null, why: string): void {
    if (ws && this.ws !== ws) return
    this.ws = null
    const hadHello = this.hello
    this.hello = false
    if (this.openTimer) clearTimeout(this.openTimer)
    this.openTimer = null
    if (this.pingTimer) clearInterval(this.pingTimer)
    this.pingTimer = null
    this.failPending(why)
    if (this.closed) return
    // Never connected at all → HTTP+SSE for this page session.
    if (!this.everConnected) {
      this.fallback(`ws-${why}`)
      return
    }
    const now = Date.now()
    if (hadHello) {
      this.stats.drops++
      this.opts.state.flaps = this.opts.state.flaps.filter((t) => now - t < WS_FLAP_WINDOW_MS)
      this.opts.state.flaps.push(now)
      if (this.opts.state.flaps.length >= WS_FLAP_LIMIT) {
        this.fallback('ws-flapping')
        return
      }
    }
    if (!this.errorFired && !this.errorTimer) {
      this.errorTimer = setTimeout(() => {
        this.errorTimer = null
        if (this.closed || this.hello) return
        this.errorFired = true
        this.connId = null // from now on: fresh connects, like an EventSource reconnect
        this.dispatch('error')
      }, this.t.errorDelayMs)
    }
    const steps = this.t.reconnectStepsMs
    const delay = steps[Math.min(this.attempt, steps.length - 1)]
    this.attempt++
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.openSocket(!this.errorFired && this.connId !== null)
    }, delay)
    this.emitStats()
  }

  private fallback(reason: string): void {
    this.opts.state.httpOnly = true
    this.opts.state.reason = reason
    this.clearTimers()
    this.failPending('fallback')
    try {
      this.opts.onFallback?.(reason)
    } catch {
      // ignore
    }
    this.startHttp()
  }

  private startHttp(): void {
    if (this.closed || this.es) return
    const url = `${this.opts.base.replace(/\/+$/, '')}/stream?tabId=${encodeURIComponent(this.opts.tabId)}`
    const es = (this.opts.makeEventSource ?? ((u: string) => new EventSource(u)))(url)
    this.es = es
    for (const [type, set] of this.listeners) for (const fn of set) es.addEventListener(type, fn as unknown as EventListener)
    this.emitStats()
  }
}

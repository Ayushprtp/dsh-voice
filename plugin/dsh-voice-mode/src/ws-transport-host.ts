/**
 * Maya patch D1 (ADR-0004): one WebSocket per voice page/session, mounted with dsh's
 * `ctx.webServer.registerUpgrade` (present in every supported dsh line, 0.1.1-rc.2 … 0.3.x).
 *
 * The socket CARRIES the existing HTTP routes, it does not re-implement them:
 *  - downlink: a connection attaches to the real `/voice-mode/stream` handler through an in-memory
 *    response object; every SSE event the handler writes becomes one WS text frame with a sequence
 *    number. So owner-tab, focus, same-tab replacement, the 8-stream cap, the slow-consumer guard and
 *    the owner-yield grace all run the upstream code unchanged.
 *  - uplink: each binary message is one `/voice-mode/asr` request (same query string, int16 PCM that
 *    is converted back to the f32 body the route expects) handed to the real `/asr` handler. Rate
 *    limit, session check, setTurn, epoch/offset validation and the reply JSON are the upstream ones.
 *  - resume: when a socket drops without a close frame, the stream stays attached for
 *    WS_RESUME_GRACE_MS and its events are kept in a bounded ring. A reconnect with
 *    `resume=<connId>&last=<seq>` gets the missed events replayed in order; if the ring no longer
 *    covers them the old stream is ended (normal SSE-disconnect cleanup) and a fresh one starts
 *    (`hello.resumed=false`, which the client treats like an EventSource reconnect).
 *  - heartbeat: the client pings every WS_PING_MS; a socket silent for WS_DEAD_MS is dropped.
 * Security on the upgrade request mirrors the HTTP routes: route disabled → socket destroyed exactly
 * like dsh does for an unknown upgrade path; loopback unless allowLan; same-origin (Origin /
 * Sec-Fetch-Site); per-client connect rate limit; message size cap; dsh auth = the route default
 * (no `auth` field, like every existing voice-mode route).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { isLoopbackRequest, sameOriginRequest } from './security.ts'
import { WsServerSocket, isWsUpgrade, rejectUpgrade } from './ws-socket.ts'
import {
  WS_DEAD_MS,
  WS_MAX_MESSAGE,
  WS_MAX_QUERY,
  WS_RESUME_GRACE_MS,
  WS_RING_MAX_BYTES,
  WS_RING_MAX_EVENTS,
  decodeUplink,
  encodeEvent,
  encodeHello,
  encodePong,
  encodeRefused,
  encodeReply,
  int16ToF32,
  parseSseWrites,
} from './ws-protocol.ts'

export type RouteHandler = (req: IncomingMessage, res: ServerResponse) => void

export type VoiceTransport = 'auto' | 'http' | 'ws'

/** Effective transport: 'auto' = WS only when the Maya patch is active (remote ASR configured). */
export function wsTransportOn(transport: VoiceTransport | undefined, mayaOn: boolean, hostSupportsUpgrade: boolean): boolean {
  if (!hostSupportsUpgrade) return false
  if (transport === 'ws') return true
  if (transport === 'http') return false
  return mayaOn
}

/** Feature detection: dsh exposes registerUpgrade on ctx.webServer (all supported lines; checked at runtime anyway). */
export function hostSupportsUpgrade(webServer: unknown): boolean {
  return typeof (webServer as { registerUpgrade?: unknown } | undefined)?.registerUpgrade === 'function'
}

export interface WsTransportHostOptions {
  /** e.g. '/voice-mode' */
  basePath: string
  /** Effective on/off, read per upgrade request (off → socket destroyed, as for an unknown path). */
  enabled: () => boolean
  allowLan: () => boolean
  clientKey: (req: IncomingMessage) => string
  /** Connect rate limit (true = allowed). */
  allowConnect: (key: string) => boolean
  streamHandler: () => RouteHandler | undefined
  asrHandler: () => RouteHandler | undefined
  graceMs?: number
  deadMs?: number
  maxSockets?: number
  maxInflight?: number
  ringMaxEvents?: number
  ringMaxBytes?: number
  maxMessage?: number
}

export interface WsTransportSnapshot {
  sockets: number
  streams: number
  inGrace: number
  connects: number
  resumes: number
  resyncs: number
  replayedEvents: number
  refused: number
  deadDropped: number
  asrRequests: number
}

interface RingEntry {
  seq: number
  frame: string
}

interface Conn {
  id: string
  tabId: string | null
  ws: WsServerSocket | null
  seq: number
  ring: RingEntry[]
  ringBytes: number
  ended: boolean
  graceTimer: ReturnType<typeof setTimeout> | null
  req: Emitter
  res: Emitter
  inflight: number
}

const later = (fn: () => void): void => {
  setImmediate(fn)
}

/** Tiny emitter for the in-memory req/res objects (no node:events import, see ws-socket.ts). */
class Emitter {
  private readonly fns = new Map<string, Array<(...a: unknown[]) => void>>()
  on(ev: string, fn: (...a: unknown[]) => void): this {
    const list = this.fns.get(ev) ?? []
    list.push(fn)
    this.fns.set(ev, list)
    return this
  }
  once(ev: string, fn: (...a: unknown[]) => void): this {
    const wrap = (...a: unknown[]): void => {
      this.off(ev, wrap)
      fn(...a)
    }
    return this.on(ev, wrap)
  }
  off(ev: string, fn: (...a: unknown[]) => void): this {
    const list = this.fns.get(ev)
    if (list) this.fns.set(ev, list.filter((f) => f !== fn))
    return this
  }
  removeListener(ev: string, fn: (...a: unknown[]) => void): this {
    return this.off(ev, fn)
  }
  emit(ev: string, ...a: unknown[]): boolean {
    const list = this.fns.get(ev)
    if (!list || list.length === 0) return false
    for (const fn of [...list]) fn(...a)
    return true
  }
}

export class WsVoiceTransportHost {
  readonly path: string
  private readonly opts: WsTransportHostOptions
  private readonly conns = new Map<string, Conn>()
  private readonly sockets = new Set<WsServerSocket>()
  private readonly stats = { connects: 0, resumes: 0, resyncs: 0, replayedEvents: 0, refused: 0, deadDropped: 0, asrRequests: 0 }
  private disposed = false

  constructor(opts: WsTransportHostOptions) {
    this.opts = opts
    this.path = `${opts.basePath.replace(/\/+$/, '')}/ws`
  }

  snapshot(): WsTransportSnapshot {
    let inGrace = 0
    for (const c of this.conns.values()) if (!c.ws) inGrace++
    return { sockets: this.sockets.size, streams: this.conns.size, inGrace, ...this.stats }
  }

  /** The `registerUpgrade` handler (never rejects; errors close the socket). */
  async handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    try {
      await this.upgrade(req, socket, head)
    } catch {
      socket.destroy()
    }
  }

  private async upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    if (this.disposed || !this.opts.enabled()) {
      socket.destroy() // same as dsh for an unregistered upgrade path: upstream behaviour when off
      return
    }
    if (!this.opts.allowLan() && !isLoopbackRequest(req)) return this.refuse(socket, 403, 'forbidden')
    if (!sameOriginRequest(req)) return this.refuse(socket, 403, 'forbidden')
    if (!isWsUpgrade(req)) return this.refuse(socket, 400, 'bad_request')
    if (!this.opts.allowConnect(this.opts.clientKey(req))) return this.refuse(socket, 429, 'rate_limited')
    if (this.sockets.size >= (this.opts.maxSockets ?? 16)) return this.refuse(socket, 429, 'too_many_sockets')
    let url: URL
    try {
      url = new URL(req.url ?? '/', 'http://localhost')
    } catch {
      return this.refuse(socket, 400, 'bad_request')
    }
    let tabId = url.searchParams.get('tabId')
    if (tabId !== null && tabId.length > 64) tabId = null
    const resumeId = url.searchParams.get('resume')
    const lastRaw = url.searchParams.get('last')
    const last = lastRaw !== null && /^\d{1,15}$/.test(lastRaw) ? Number(lastRaw) : -1

    let ws: WsServerSocket | null = null
    let conn: Conn | null = null
    let lastRx = Date.now()
    const deadMs = this.opts.deadMs ?? WS_DEAD_MS
    const deadTimer = setInterval(() => {
      if (Date.now() - lastRx > deadMs && ws?.isOpen) {
        this.stats.deadDropped++
        ws.terminate()
      }
    }, Math.max(50, Math.floor(deadMs / 3)))
    deadTimer.unref?.()
    ws = await WsServerSocket.accept(
      req,
      socket,
      head,
      {
        onText: (text) => {
          lastRx = Date.now()
          if (text.startsWith('p ') && ws) ws.sendText(encodePong(text.slice(2, 40)))
        },
        onBinary: (data) => {
          lastRx = Date.now()
          if (conn && ws) this.onAsr(conn, ws, req, data)
        },
        onClose: (code) => {
          clearInterval(deadTimer)
          if (ws) this.sockets.delete(ws)
          if (conn && ws && conn.ws === ws) this.detach(conn, code)
        },
      },
      this.opts.maxMessage ?? WS_MAX_MESSAGE,
    )
    if (!ws) {
      clearInterval(deadTimer)
      return this.refuse(socket, 400, 'bad_request')
    }
    this.sockets.add(ws)
    this.stats.connects++

    // Resume an existing stream (same tab, still alive).
    if (resumeId) {
      const old = this.conns.get(resumeId)
      if (old && !old.ended && old.tabId === tabId && last >= 0) {
        if (old.ws && old.ws !== ws) {
          const prev = old.ws
          old.ws = null
          prev.terminate()
        }
        const covered = last >= old.seq || (old.ring.length > 0 && old.ring[0].seq <= last + 1)
        if (covered) {
          if (old.graceTimer) clearTimeout(old.graceTimer)
          old.graceTimer = null
          old.ws = ws
          conn = old
          const missed = old.ring.filter((e) => e.seq > last)
          ws.sendText(encodeHello({ connId: old.id, resumed: true, replayed: missed.length, lastSeq: old.seq }))
          for (const e of missed) ws.sendText(e.frame)
          this.stats.resumes++
          this.stats.replayedEvents += missed.length
          return
        }
        // The ring lost events: end the old stream (normal disconnect cleanup), start fresh.
        this.stats.resyncs++
        this.endConn(old)
      }
    }
    conn = this.openStream(ws, req, tabId)
  }

  /** Close everything (plugin unload). Streams end, which runs the normal /stream cleanup. */
  dispose(): void {
    this.disposed = true
    for (const c of [...this.conns.values()]) this.endConn(c)
    for (const s of [...this.sockets]) s.close(1001, 'unload')
  }

  private refuse(socket: Duplex, status: number, code: string): void {
    this.stats.refused++
    rejectUpgrade(socket, status, JSON.stringify({ code, error: code }))
  }

  private openStream(ws: WsServerSocket, upgradeReq: IncomingMessage, tabId: string | null): Conn | null {
    const handler = this.opts.streamHandler()
    if (!handler) {
      ws.close(1011, 'stream unavailable')
      return null
    }
    const conn: Conn = {
      id: globalThis.crypto.randomUUID(),
      tabId,
      ws,
      seq: 0,
      ring: [],
      ringBytes: 0,
      ended: false,
      graceTimer: null,
      req: new Emitter(),
      res: new Emitter(),
      inflight: 0,
    }
    const fakeReq = Object.assign(conn.req, {
      method: 'GET',
      url: `${this.opts.basePath}/stream${tabId !== null ? `?tabId=${encodeURIComponent(tabId)}` : ''}`,
      headers: upgradeReq.headers,
      socket: { remoteAddress: upgradeReq.socket?.remoteAddress },
    })
    let status = 200
    let sseBuf = ''
    let refusedBody = ''
    const self = this
    const fakeRes = Object.assign(conn.res, {
      statusCode: 200,
      writableEnded: false,
      destroyed: false,
      get writableLength(): number {
        return conn.ws?.bufferedAmount ?? 0
      },
      setHeader(): void {},
      writeHead(code: number): unknown {
        status = code
        fakeRes.statusCode = code
        return fakeRes
      },
      write(chunk: unknown): boolean {
        if (conn.ended) return false
        if (status !== 200) {
          refusedBody += String(chunk)
          return true
        }
        const parsed = parseSseWrites(sseBuf + String(chunk))
        sseBuf = parsed.rest
        for (const e of parsed.events) self.emitEvent(conn, e.event, e.data)
        return true
      },
      end(chunk?: unknown): void {
        if (fakeRes.writableEnded) return
        if (chunk !== undefined && chunk !== null) fakeRes.write(chunk)
        fakeRes.writableEnded = true
        if (status !== 200) {
          // The stream route refused (429 too_many_streams, 403 …): tell the client, close the socket.
          conn.ws?.sendText(encodeRefused(status, refusedBody))
          conn.ws?.close(1008, 'refused')
          self.stats.refused++
        } else {
          conn.ws?.close(4000, 'ended') // replaced by a newer stream of the same tab, or unload
        }
        self.endConn(conn)
      },
      destroy(): void {
        if (fakeRes.destroyed) return
        fakeRes.destroyed = true
        fakeRes.writableEnded = true
        conn.ws?.terminate() // slow consumer guard of the /stream handler
        self.endConn(conn)
      },
    })
    this.conns.set(conn.id, conn)
    ws.sendText(encodeHello({ connId: conn.id, resumed: false, replayed: 0, lastSeq: 0 }))
    try {
      handler(fakeReq as unknown as IncomingMessage, fakeRes as unknown as ServerResponse)
    } catch {
      this.endConn(conn)
      ws.close(1011, 'stream error')
      return null
    }
    return conn
  }

  private emitEvent(conn: Conn, event: string, data: string): void {
    conn.seq++
    const frame = encodeEvent(conn.seq, event, data)
    conn.ring.push({ seq: conn.seq, frame })
    conn.ringBytes += frame.length
    const maxEvents = this.opts.ringMaxEvents ?? WS_RING_MAX_EVENTS
    const maxBytes = this.opts.ringMaxBytes ?? WS_RING_MAX_BYTES
    while (conn.ring.length > maxEvents || (conn.ringBytes > maxBytes && conn.ring.length > 1)) {
      conn.ringBytes -= conn.ring.shift()!.frame.length
    }
    conn.ws?.sendText(frame)
  }

  /** Socket gone: clean close by the client ends the stream; an abnormal drop keeps it for a resume. */
  private detach(conn: Conn, code: number): void {
    conn.ws = null
    if (conn.ended) return
    if (code === 1000 || code === 1001) {
      this.endConn(conn)
      return
    }
    if (conn.graceTimer) clearTimeout(conn.graceTimer)
    conn.graceTimer = setTimeout(() => {
      conn.graceTimer = null
      if (!conn.ws) this.endConn(conn)
    }, this.opts.graceMs ?? WS_RESUME_GRACE_MS)
    conn.graceTimer.unref?.()
  }

  /** End the attached stream: the /stream handler's req/res 'close' cleanup runs (async, like node:http). */
  private endConn(conn: Conn): void {
    if (conn.ended) return
    conn.ended = true
    if (conn.graceTimer) clearTimeout(conn.graceTimer)
    conn.graceTimer = null
    this.conns.delete(conn.id)
    conn.ring = []
    conn.ringBytes = 0
    const res = conn.res as Emitter & { writableEnded?: boolean }
    res.writableEnded = true
    later(() => {
      conn.req.emit('close')
      conn.res.emit('close')
    })
  }

  private onAsr(conn: Conn, ws: WsServerSocket, upgradeReq: IncomingMessage, data: Uint8Array): void {
    const up = decodeUplink(data)
    if (!up) return // malformed: ignore (a well-formed client never sends this)
    if (up.query.length > WS_MAX_QUERY || /[\s#]/.test(up.query)) {
      ws.sendText(encodeReply(up.reqId, 400, JSON.stringify({ code: 'bad_request', error: 'invalid query' })))
      return
    }
    if (conn.inflight >= (this.opts.maxInflight ?? 32)) {
      ws.sendText(encodeReply(up.reqId, 429, JSON.stringify({ code: 'rate_limited', error: 'too many in-flight requests' })))
      return
    }
    const handler = this.opts.asrHandler()
    if (!handler) {
      ws.sendText(encodeReply(up.reqId, 0, ''))
      return
    }
    this.stats.asrRequests++
    conn.inflight++
    let replied = false
    let status = 200
    let body = ''
    const reply = (st: number): void => {
      if (replied) return
      replied = true
      conn.inflight--
      // Reply on the socket the conn has NOW (a resumed socket still gets late replies).
      const target = conn.ws ?? (ws.isOpen ? ws : null)
      target?.sendText(encodeReply(up.reqId, st, body))
    }
    const req = Object.assign(new Emitter(), {
      method: 'POST',
      url: `${this.opts.basePath}/asr?${up.query}`,
      headers: upgradeReq.headers,
      socket: { remoteAddress: upgradeReq.socket?.remoteAddress },
      pause(): void {},
      resume(): void {},
      destroy(): void {},
    })
    const res = Object.assign(new Emitter(), {
      statusCode: 200,
      writableEnded: false,
      destroyed: false,
      setHeader(): void {},
      writeHead(code: number): unknown {
        status = code
        res.statusCode = code
        return res
      },
      write(chunk: unknown): boolean {
        body += String(chunk)
        return true
      },
      end(chunk?: unknown): void {
        if (res.writableEnded) return
        if (chunk !== undefined && chunk !== null) body += String(chunk)
        res.writableEnded = true
        reply(status)
        later(() => res.emit('close'))
      },
      destroy(): void {
        if (res.destroyed) return
        res.destroyed = true
        res.writableEnded = true
        body = ''
        reply(0)
      },
    })
    try {
      handler(req as unknown as IncomingMessage, res as unknown as ServerResponse)
    } catch {
      body = ''
      reply(0)
      return
    }
    if (res.writableEnded) return
    if (up.pcm.length > 0) {
      const f = int16ToF32(up.pcm)
      req.emit('data', Buffer.from(f.buffer, f.byteOffset, f.byteLength))
    }
    req.emit('end')
  }
}

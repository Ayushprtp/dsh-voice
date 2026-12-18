/**
 * Maya patch D1: minimal RFC 6455 server endpoint on top of a raw upgraded socket (no dependency).
 * Supports text/binary messages (with fragmentation), ping/pong, close; no extensions.
 * Client frames must be masked (RFC 6455 §5.1); a message larger than maxMessage closes with 1009.
 */
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

export interface WsSocketHandlers {
  onText(text: string): void
  onBinary(data: Uint8Array): void
  onClose(code: number, reason: string): void
}

/** The upgrade headers form a valid RFC 6455 client handshake. */
export function isWsUpgrade(req: IncomingMessage): boolean {
  const upgrade = String(req.headers.upgrade ?? '').toLowerCase()
  const key = req.headers['sec-websocket-key']
  const version = req.headers['sec-websocket-version']
  return upgrade === 'websocket' && typeof key === 'string' && /^[A-Za-z0-9+/]{22}==$/.test(key.trim()) && version === '13'
}

/** Sec-WebSocket-Accept for a valid handshake, else null. WebCrypto (global) keeps this file free of
 *  node built-in imports, so the existing index.ts bundling tests need no new externals. */
export async function wsAcceptKey(req: IncomingMessage): Promise<string | null> {
  if (!isWsUpgrade(req)) return null
  const key = String(req.headers['sec-websocket-key']).trim()
  const digest = await globalThis.crypto.subtle.digest('SHA-1', new TextEncoder().encode(key + GUID))
  return Buffer.from(digest).toString('base64')
}

/** Write a plain HTTP error on a not-yet-upgraded socket and close it. */
export function rejectUpgrade(socket: Duplex, status: number, body: string): void {
  const reason: Record<number, string> = { 400: 'Bad Request', 403: 'Forbidden', 429: 'Too Many Requests', 503: 'Service Unavailable' }
  try {
    socket.end(
      `HTTP/1.1 ${status} ${reason[status] ?? 'Error'}\r\nConnection: close\r\nCache-Control: no-store\r\n` +
        `Content-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`,
    )
  } catch {
    // socket already gone
  }
  setTimeout(() => socket.destroy(), 1000).unref?.()
}

function frame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length
  let head: Buffer
  if (len < 126) {
    head = Buffer.from([0x80 | opcode, len])
  } else if (len < 65536) {
    head = Buffer.alloc(4)
    head[0] = 0x80 | opcode
    head[1] = 126
    head.writeUInt16BE(len, 2)
  } else {
    head = Buffer.alloc(10)
    head[0] = 0x80 | opcode
    head[1] = 127
    head.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([head, payload])
}

export class WsServerSocket {
  private buf: Buffer = Buffer.alloc(0)
  private fragments: Buffer[] = []
  private fragOpcode = 0
  private fragBytes = 0
  private closed = false
  private readonly socket: Duplex
  private readonly handlers: WsSocketHandlers
  private readonly maxMessage: number

  constructor(socket: Duplex, handlers: WsSocketHandlers, maxMessage: number) {
    this.socket = socket
    this.handlers = handlers
    this.maxMessage = maxMessage
    socket.on('data', (c: Buffer) => this.onData(c))
    socket.on('close', () => this.finish(1006, ''))
    socket.on('error', () => this.finish(1006, ''))
  }

  /** Complete the handshake (call once, after all checks passed). `head` = bytes already read past the request. */
  static async accept(req: IncomingMessage, socket: Duplex, head: Buffer, handlers: WsSocketHandlers, maxMessage: number): Promise<WsServerSocket | null> {
    const accept = await wsAcceptKey(req)
    if (!accept || socket.destroyed) return null
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    )
    const ws = new WsServerSocket(socket, handlers, maxMessage)
    ;(socket as { setNoDelay?: (v: boolean) => void }).setNoDelay?.(true)
    if (head && head.length > 0) ws.onData(head)
    return ws
  }

  get isOpen(): boolean {
    return !this.closed && !this.socket.destroyed
  }

  /** Bytes queued in the socket but not yet flushed (backpressure signal). */
  get bufferedAmount(): number {
    return (this.socket as { writableLength?: number }).writableLength ?? 0
  }

  sendText(text: string): void {
    if (!this.isOpen) return
    this.socket.write(frame(0x1, Buffer.from(text, 'utf8')))
  }

  sendBinary(data: Uint8Array): void {
    if (!this.isOpen) return
    this.socket.write(frame(0x2, Buffer.from(data.buffer, data.byteOffset, data.byteLength)))
  }

  close(code = 1000, reason = ''): void {
    if (!this.isOpen) {
      this.finish(code, reason)
      return
    }
    const r = Buffer.from(reason.slice(0, 120), 'utf8')
    const p = Buffer.alloc(2 + r.length)
    p.writeUInt16BE(code, 0)
    r.copy(p, 2)
    try {
      this.socket.write(frame(0x8, p))
      this.socket.end()
    } catch {
      // ignore
    }
    const s = this.socket
    setTimeout(() => s.destroy(), 1000).unref?.()
    this.finish(code, reason)
  }

  /** Drop the TCP connection without a close frame (dead peer). */
  terminate(): void {
    this.socket.destroy()
    this.finish(1006, 'terminated')
  }

  private finish(code: number, reason: string): void {
    if (this.closed) return
    this.closed = true
    this.buf = Buffer.alloc(0)
    this.fragments = []
    try {
      this.handlers.onClose(code, reason)
    } catch {
      // handler errors must not escape socket events
    }
  }

  private fail(code: number): void {
    this.close(code, code === 1009 ? 'message too big' : 'protocol error')
  }

  private onData(chunk: Buffer): void {
    if (this.closed) return
    this.buf = this.buf.length === 0 ? chunk : Buffer.concat([this.buf, chunk])
    while (!this.closed) {
      if (this.buf.length < 2) return
      const b0 = this.buf[0]
      const b1 = this.buf[1]
      const fin = (b0 & 0x80) !== 0
      const opcode = b0 & 0x0f
      if ((b0 & 0x70) !== 0) return this.fail(1002) // no extensions negotiated
      const masked = (b1 & 0x80) !== 0
      if (!masked) return this.fail(1002)
      let len = b1 & 0x7f
      let at = 2
      if (len === 126) {
        if (this.buf.length < 4) return
        len = this.buf.readUInt16BE(2)
        at = 4
      } else if (len === 127) {
        if (this.buf.length < 10) return
        const big = this.buf.readBigUInt64BE(2)
        if (big > BigInt(this.maxMessage)) return this.fail(1009)
        len = Number(big)
        at = 10
      }
      const isControl = opcode >= 0x8
      if (isControl && (len > 125 || !fin)) return this.fail(1002)
      if (!isControl && this.fragBytes + len > this.maxMessage) return this.fail(1009)
      if (this.buf.length < at + 4 + len) return
      const mask = this.buf.subarray(at, at + 4)
      const payload = Buffer.from(this.buf.subarray(at + 4, at + 4 + len))
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]
      this.buf = this.buf.subarray(at + 4 + len)
      if (opcode === 0x8) {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005
        this.close(code === 1005 ? 1000 : code, '')
        return
      }
      if (opcode === 0x9) {
        if (this.isOpen) this.socket.write(frame(0xa, payload))
        continue
      }
      if (opcode === 0xa) {
        this.handlers.onText('\u0000pong') // liveness only
        continue
      }
      if (opcode === 0x0) {
        if (this.fragOpcode === 0) return this.fail(1002)
        this.fragments.push(payload)
        this.fragBytes += payload.length
      } else if (opcode === 0x1 || opcode === 0x2) {
        if (this.fragOpcode !== 0) return this.fail(1002)
        this.fragOpcode = opcode
        this.fragments = [payload]
        this.fragBytes = payload.length
      } else {
        return this.fail(1002)
      }
      if (!fin) continue
      const msg = this.fragments.length === 1 ? this.fragments[0] : Buffer.concat(this.fragments)
      const op = this.fragOpcode
      this.fragments = []
      this.fragOpcode = 0
      this.fragBytes = 0
      try {
        if (op === 0x1) this.handlers.onText(msg.toString('utf8'))
        else this.handlers.onBinary(msg)
      } catch {
        // handler errors must not kill the parser
      }
    }
  }
}

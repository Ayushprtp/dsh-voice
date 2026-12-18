/**
 * Maya patch P1-6: minimal WebSocket server stub (RFC 6455 subset) for the Maya stream tests.
 * No dependency: node:http upgrade + hand-written framing (text / binary / close / ping, unfragmented).
 *
 *   const s = await startWsStub((conn, msg) => { ... })   // msg = parsed JSON text from the client
 *   conn.json({...}); conn.binary(buf); conn.close(); conn.destroy()
 *   s.url (ws://127.0.0.1:port/v1/tts/stream), s.connections, s.received, await s.close()
 */
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

function frame(opcode, payload) {
  const len = payload.length
  let head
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

export function startWsStub(onMessage, { onConnect, path = '/v1/tts/stream', metadata = true } = {}) {
  const connections = []
  const received = []
  const handshakes = []
  const server = createServer((req, res) => {
    res.writeHead(404)
    res.end()
  })
  server.on('upgrade', (req, socket) => {
    handshakes.push({ url: req.url, headers: req.headers })
    if (req.url !== path) {
      socket.end('HTTP/1.1 404 Not Found\r\n\r\n')
      return
    }
    const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    let buf = Buffer.alloc(0)
    const conn = {
      socket,
      closed: false,
      json(obj) {
        if (!conn.closed) socket.write(frame(1, Buffer.from(JSON.stringify(obj))))
      },
      binary(b) {
        if (!conn.closed) socket.write(frame(2, Buffer.from(b)))
      },
      /** Maya binary audio frame: uint32-LE len(cid) | cid | pcm. */
      audio(cid, pcm) {
        const id = Buffer.from(cid, 'utf8')
        const head = Buffer.alloc(4)
        head.writeUInt32LE(id.length, 0)
        conn.binary(Buffer.concat([head, id, Buffer.from(pcm)]))
      },
      close() {
        if (conn.closed) return
        conn.closed = true
        socket.end(frame(8, Buffer.from([0x03, 0xe8])))
      },
      destroy() {
        conn.closed = true
        socket.destroy()
      },
    }
    connections.push(conn)
    socket.on('error', () => {})
    socket.on('close', () => {
      conn.closed = true
    })
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      for (;;) {
        if (buf.length < 2) return
        const opcode = buf[0] & 0x0f
        const masked = (buf[1] & 0x80) !== 0
        let len = buf[1] & 0x7f
        let off = 2
        if (len === 126) {
          if (buf.length < 4) return
          len = buf.readUInt16BE(2)
          off = 4
        } else if (len === 127) {
          if (buf.length < 10) return
          len = Number(buf.readBigUInt64BE(2))
          off = 10
        }
        const maskLen = masked ? 4 : 0
        if (buf.length < off + maskLen + len) return
        const mask = masked ? buf.subarray(off, off + 4) : null
        const payload = Buffer.from(buf.subarray(off + maskLen, off + maskLen + len))
        if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]
        buf = buf.subarray(off + maskLen + len)
        if (opcode === 8) {
          if (!conn.closed) {
            conn.closed = true
            socket.end(frame(8, Buffer.alloc(0)))
          }
          return
        }
        if (opcode === 9) {
          socket.write(frame(10, payload))
          continue
        }
        if (opcode === 1) {
          const msg = JSON.parse(payload.toString('utf8'))
          received.push(msg)
          onMessage?.(conn, msg)
        }
      }
    })
    if (metadata) conn.json({ type: 'metadata', sample_rate: 24000, encoding: 'pcm_s16le', channels: 1, max_contexts: 8, languages: ['hi', 'en'] })
    onConnect?.(conn)
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve({
        server,
        connections,
        received,
        handshakes,
        port,
        url: `ws://127.0.0.1:${port}${path}`,
        httpBase: `http://127.0.0.1:${port}/v1`,
        close() {
          for (const c of connections) c.destroy()
          server.closeAllConnections?.()
          return new Promise((r) => server.close(r))
        },
      })
    })
  })
}

// Maya patch: Maya TTS answers HTTP 400 "speed must be 1.0" when `speed` is sent, and the plugin's default rate is 1.1.
// The openai engine retries once without `speed` and then stops sending it; servers that accept speed see no change.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { OpenAiTtsEngine } from '../src/tts-openai.ts'

const WAV = (() => {
  const data = Buffer.alloc(480)
  const b = Buffer.alloc(44 + data.length)
  b.write('RIFF', 0); b.writeUInt32LE(36 + data.length, 4); b.write('WAVE', 8)
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(data.length, 40)
  return b
})()

function startServer(handler) {
  return new Promise((resolve) => {
    const requests = []
    const server = createServer((req, res) => {
      let body = ''
      req.on('data', (c) => (body += c))
      req.on('end', () => {
        const r = { body: body ? JSON.parse(body) : null }
        requests.push(r)
        handler(r, res)
      })
    })
    server.listen(0, '127.0.0.1', () => resolve({ server, requests, origin: `http://127.0.0.1:${server.address().port}` }))
  })
}
const close = (server) => { server.closeAllConnections?.(); return new Promise((r) => server.close(r)) }

const mayaLike = (r, res) => {
  if (r.body && r.body.speed !== undefined && r.body.speed !== 1) {
    res.writeHead(400, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: { message: 'speed must be 1.0 (speed control is not supported)', param: 'speed' } }))
    return
  }
  res.writeHead(200, { 'content-type': 'audio/wav' })
  res.end(WAV)
}

const warn = console.warn
const warnings = []
console.warn = (...a) => warnings.push(a.join(' '))
try {
  // 1. Maya-like server: first sentence retried without speed, later sentences never send it.
  {
    const { server, requests, origin } = await startServer(mayaLike)
    const engine = new OpenAiTtsEngine({ baseUrl: `${origin}/v1`, model: 'maya', voice: 'Nivedita', responseFormat: 'wav' })
    engine.updateVoice('Nivedita', 1.1)
    assert.deepEqual(await engine.synthesize('Ek second.'), WAV)
    assert.equal(requests.length, 2)
    assert.equal(requests[0].body.speed, 1.1)
    assert.equal('speed' in requests[1].body, false)
    assert.deepEqual(await engine.synthesize('Ho gaya.'), WAV)
    assert.equal(requests.length, 3)
    assert.equal('speed' in requests[2].body, false)
    assert.equal(warnings.filter((w) => w.includes('rejected `speed`')).length, 1)
    await engine.close()
    await close(server)
  }
  // 2. Server that accepts speed: unchanged upstream behaviour (one request, speed sent every time).
  {
    const { server, requests, origin } = await startServer((r, res) => { res.writeHead(200, { 'content-type': 'audio/wav' }); res.end(WAV) })
    const engine = new OpenAiTtsEngine({ baseUrl: `${origin}/v1`, model: 'm', voice: 'v', responseFormat: 'wav' })
    engine.updateVoice('v', 1.1)
    await engine.synthesize('a')
    await engine.synthesize('b')
    assert.deepEqual(requests.map((r) => r.body.speed), [1.1, 1.1])
    await engine.close()
    await close(server)
  }
  // 3. A 400 that is not about speed is still an error (no retry).
  {
    const { server, requests, origin } = await startServer((r, res) => { res.writeHead(400, { 'content-type': 'application/json' }); res.end('{"error":{"message":"bad voice"}}') })
    const engine = new OpenAiTtsEngine({ baseUrl: `${origin}/v1`, model: 'm', voice: 'v', responseFormat: 'wav' })
    engine.updateVoice('v', 1.1)
    await assert.rejects(engine.synthesize('a'), /HTTP 400/)
    assert.equal(requests.length, 1)
    await engine.close()
    await close(server)
  }
  // 4. Rate 1 never sends speed, so nothing to retry.
  {
    const { server, requests, origin } = await startServer(mayaLike)
    const engine = new OpenAiTtsEngine({ baseUrl: `${origin}/v1`, model: 'maya', voice: 'Nivedita', responseFormat: 'wav' })
    engine.updateVoice('Nivedita', 1)
    await engine.synthesize('a')
    assert.equal(requests.length, 1)
    await engine.close()
    await close(server)
  }
} finally {
  console.warn = warn
}
console.log('maya-tts-speed: 4 cases ok')

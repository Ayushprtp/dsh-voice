// Maya patch D1: the salvage-seed-cross-sentence tests, with the /asr uplink carried by the voice WebSocket.
import { after } from 'node:test'
import { installAsrOverWs } from './helpers/ws-inmem.mjs'
const ws = await installAsrOverWs()
after(() => ws.done())
await import('./salvage-seed-cross-sentence.test.mjs')

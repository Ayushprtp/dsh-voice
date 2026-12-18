// Maya patch D1: the asr-deep-audit tests, with the /asr uplink carried by the voice WebSocket.
import { after } from 'node:test'
import { installAsrOverWs } from './helpers/ws-inmem.mjs'
const ws = await installAsrOverWs()
after(() => ws.done())
await import('./asr-deep-audit.test.mjs')

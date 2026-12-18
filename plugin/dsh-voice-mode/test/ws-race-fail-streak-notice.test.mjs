// Maya patch D1: the fail-streak-notice tests, with the /asr uplink carried by the voice WebSocket.
import { after } from 'node:test'
import { installAsrOverWs } from './helpers/ws-inmem.mjs'
const ws = await installAsrOverWs()
after(() => ws.done())
await import('./fail-streak-notice.test.mjs')

/**
 * Maya patch A4: HTTP routes for speaker verification (Settings → Voice Mode → "Speaker verification").
 *
 *   GET  /voice-mode/speaker/status  → state for the Settings section (no embeddings, no audio)
 *   POST /voice-mode/speaker/enroll  → { samples: [base64 Int16-LE PCM, 16 kHz mono] × 3 } → owner profile
 *   POST /voice-mode/speaker/delete  → remove the profile
 *
 * Guards: status = loopback unless allowLan; enroll/delete = ALWAYS loopback (like settings writes), POST only,
 * same origin, rate limited, bounded body. Enrol audio lives only in memory for the request: embeddings are
 * computed and the PCM buffers are dropped; only embeddings are written (0600).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  averageEmbedding,
  minPairwiseSimilarity,
  SPEAKER_SAMPLE_RATE,
  type SpeakerEmbedder,
  type SpeakerProfile,
} from './speaker-verify.ts'

export const SPEAKER_STATUS_PATH = '/speaker/status'
export const SPEAKER_ENROLL_PATH = '/speaker/enroll'
export const SPEAKER_DELETE_PATH = '/speaker/delete'

export const ENROLL_SAMPLE_COUNT = 3
export const ENROLL_MIN_MS = 2000
export const ENROLL_MAX_MS = 8000
/** RMS below this = silence / mic muted. */
export const ENROLL_MIN_RMS = 0.003
/** Lowest pairwise similarity between the 3 samples (lower = different people or a broken recording). */
export const ENROLL_MIN_CONSISTENCY = 0.35
/** 3 × 8 s × 2 bytes → base64 (+ JSON slack). */
export const ENROLL_MAX_BODY = Math.ceil((ENROLL_SAMPLE_COUNT * (ENROLL_MAX_MS / 1000) * SPEAKER_SAMPLE_RATE * 2 * 4) / 3) + 4096

export interface SpeakerRouteDeps {
  /** allowLan-aware loopback check (status only). */
  denyNonLoopback(req: IncomingMessage, res: ServerResponse): boolean
  /** Strict loopback check (enroll/delete), independent of allowLan. */
  denyNonLoopbackStrict(req: IncomingMessage, res: ServerResponse): boolean
  denyCrossOrigin(req: IncomingMessage, res: ServerResponse): boolean
  allow(req: IncomingMessage, bucket: 'status' | 'enroll' | 'delete'): boolean
  respond(res: ServerResponse, status: number, payload: unknown): void
  status(): Promise<Record<string, unknown>>
  embedder(): Promise<SpeakerEmbedder>
  save(p: { owner: Float32Array; samples: Float32Array[] }): Promise<SpeakerProfile>
  remove(): Promise<boolean>
}

/** Decode one base64 Int16-LE PCM sample to float; null when malformed. */
export function decodePcm16Base64(b64: unknown): Float32Array | null {
  if (typeof b64 !== 'string' || b64.length === 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return null
  const buf = Buffer.from(b64, 'base64')
  if (buf.length % 2 !== 0) return null
  const out = new Float32Array(buf.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2) / 32768
  return out
}

export function rms(x: Float32Array): number {
  if (x.length === 0) return 0
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i] * x[i]
  return Math.sqrt(s / x.length)
}

/** Validate the enrol payload. Returns the decoded samples or an error code. */
export type EnrollProblem = 'bad_request' | 'bad_sample_count' | 'too_short' | 'too_long' | 'too_quiet'

export function parseEnrollBody(body: string): { ok: true; samples: Float32Array[] } | { ok: false; reason: EnrollProblem } {
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return { ok: false, reason: 'bad_request' }
  }
  const list = (parsed as { samples?: unknown } | null)?.samples
  if (!Array.isArray(list) || list.length !== ENROLL_SAMPLE_COUNT) return { ok: false, reason: 'bad_sample_count' }
  const samples: Float32Array[] = []
  for (const s of list) {
    const f = decodePcm16Base64(s)
    if (!f) return { ok: false, reason: 'bad_request' }
    const ms = (f.length / SPEAKER_SAMPLE_RATE) * 1000
    if (ms < ENROLL_MIN_MS) return { ok: false, reason: 'too_short' }
    if (ms > ENROLL_MAX_MS) return { ok: false, reason: 'too_long' }
    if (rms(f) < ENROLL_MIN_RMS) return { ok: false, reason: 'too_quiet' }
    samples.push(f)
  }
  return { ok: true, samples }
}

function readBounded(req: IncomingMessage, max: number, cb: (body: string | null) => void): void {
  const chunks: Buffer[] = []
  let n = 0
  let over = false
  req.on('data', (c: Buffer) => {
    if (over) return
    n += c.length
    if (n > max) {
      over = true
      req.pause()
      cb(null)
      return
    }
    chunks.push(c)
  })
  req.on('end', () => {
    if (!over) cb(Buffer.concat(chunks).toString('utf8'))
  })
  req.on('error', () => undefined)
}

const postOnly = (req: IncomingMessage, res: ServerResponse, d: SpeakerRouteDeps): boolean => {
  if (req.method === 'POST') return true
  res.setHeader('allow', 'POST')
  d.respond(res, 405, { code: 'method_not_allowed', error: 'POST required' })
  return false
}

export function speakerStatusHandler(d: SpeakerRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return
    if (req.method !== 'GET') {
      res.setHeader('allow', 'GET')
      d.respond(res, 405, { code: 'method_not_allowed', error: 'GET required' })
      return
    }
    if (!d.allow(req, 'status')) {
      d.respond(res, 429, { code: 'rate_limited', error: 'rate limited' })
      return
    }
    void d.status().then(
      (s) => d.respond(res, 200, s),
      () => d.respond(res, 500, { code: 'internal', error: 'internal' }),
    )
  }
}

export function speakerEnrollHandler(d: SpeakerRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (d.denyNonLoopbackStrict(req, res)) return
    if (!postOnly(req, res, d)) return
    if (d.denyCrossOrigin(req, res)) return
    if (!d.allow(req, 'enroll')) {
      d.respond(res, 429, { code: 'rate_limited', error: 'too many enrolments, retry in a minute' })
      return
    }
    readBounded(req, ENROLL_MAX_BODY, (body) => {
      if (body === null) {
        d.respond(res, 413, { code: 'payload_too_large', error: 'request body too large' })
        res.once('finish', () => req.destroy())
        return
      }
      const parsed = parseEnrollBody(body)
      if (!parsed.ok) {
        d.respond(res, 400, { code: 'bad_request', reason: parsed.reason, error: 'invalid enrolment samples' })
        return
      }
      void (async () => {
        let emb: SpeakerEmbedder
        try {
          emb = await d.embedder()
        } catch {
          d.respond(res, 503, { code: 'model_download_failed', reason: 'model_unavailable', error: 'speaker model not available' })
          return
        }
        const vecs = parsed.samples.map((s) => emb.embed(s))
        parsed.samples.length = 0 // drop the audio; only embeddings go further
        const consistency = minPairwiseSimilarity(vecs)
        if (!(consistency >= ENROLL_MIN_CONSISTENCY)) {
          d.respond(res, 422, { code: 'bad_request', reason: 'inconsistent', consistency: Math.round(consistency * 1000) / 1000, error: 'samples do not sound like one speaker' })
          return
        }
        try {
          const p = await d.save({ owner: averageEmbedding(vecs), samples: vecs })
          d.respond(res, 200, { ok: true, enrolledAt: p.enrolledAt, sampleCount: p.samples.length, consistency: Math.round(consistency * 1000) / 1000 })
        } catch {
          d.respond(res, 500, { code: 'internal', error: 'could not save the profile' })
        }
      })().catch(() => d.respond(res, 500, { code: 'internal', error: 'internal' }))
    })
  }
}

export function speakerDeleteHandler(d: SpeakerRouteDeps): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (d.denyNonLoopbackStrict(req, res)) return
    if (!postOnly(req, res, d)) return
    if (d.denyCrossOrigin(req, res)) return
    if (!d.allow(req, 'delete')) {
      d.respond(res, 429, { code: 'rate_limited', error: 'rate limited' })
      return
    }
    req.resume()
    void d.remove().then(
      (deleted) => d.respond(res, 200, { ok: true, deleted }),
      () => d.respond(res, 500, { code: 'internal', error: 'internal' }),
    )
  }
}

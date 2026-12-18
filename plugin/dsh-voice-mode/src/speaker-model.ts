/**
 * Maya patch A4: speaker-embedding model (3D-Speaker CAM++ zh+en "advanced", 16 kHz, 192-dim, ~28 MB).
 *
 * Fetched with the same safe downloader as the ASR/TTS models (models.ts: HF host allow-list, pinned revision,
 * SHA-256 check, .part resume) into its own directory under cacheDir. Loaded with the native sherpa-onnx-node
 * addon (already a dependency) in the host process: ~25 ms per 3 s segment on a 2-thread ARM CPU.
 * Nothing here runs unless speaker verification is enabled+enrolled, or the user starts an enrolment.
 */
import { join } from 'node:path'
// Namespace import: tests that stub models.ts with fewer exports still bundle index.ts.
import * as models from './models.ts'
import type { ModelFileSpec } from './models.ts'
import type { SpeakerEmbedder } from './speaker-verify.ts'

export const SPEAKER_MODEL_REPO = 'csukuangfj/speaker-embedding-models'
/** Pinned: revision + SHA-256 (HF LFS oid) of the file. */
export const SPEAKER_MODEL_SPEC: ModelFileSpec = {
  file: '3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx',
  revision: '7829dca2f727a909e19d85983779c16db91a8f98',
  sha256: '53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b',
}
/** Id stored in the profile: a profile made with another model is ignored. */
export const SPEAKER_MODEL_ID = SPEAKER_MODEL_SPEC.file.replace(/\.onnx$/, '')

export function speakerModelPath(cacheDir: string): string {
  return join(cacheDir, SPEAKER_MODEL_REPO, SPEAKER_MODEL_SPEC.file)
}

interface NativeStream {
  acceptWaveform(o: { sampleRate: number; samples: Float32Array }): void
  inputFinished(): void
}
interface NativeExtractor {
  dim: number
  createStream(): NativeStream
  compute(s: NativeStream, enableExternalBuffer?: boolean): Float32Array
}
type NativeModule = { SpeakerEmbeddingExtractor: new (cfg: { model: string; numThreads: number; debug: number; provider?: string }) => NativeExtractor }

export interface SpeakerModelOptions {
  cacheDir: string
  modelHost: () => string
  allowCustomHost: boolean
  broadcast: (event: string, payload: unknown) => void
  signal?: AbortSignal
  /** Test seam: replaces the download step. */
  ensure?: () => Promise<boolean>
  /** Test seam: replaces `import('sherpa-onnx-node')`. */
  loadNative?: () => Promise<NativeModule>
}

export interface SpeakerModelStatus {
  state: 'idle' | 'loading' | 'ready' | 'failed'
  percent: number | null
  loadMs: number | null
}

/** Lazy, single-flight loader; a failed load can be retried on the next call. */
export class SpeakerModel {
  private readonly o: SpeakerModelOptions
  private pending: Promise<SpeakerEmbedder> | null = null
  private st: SpeakerModelStatus = { state: 'idle', percent: null, loadMs: null }

  constructor(o: SpeakerModelOptions) {
    this.o = o
  }

  status(): SpeakerModelStatus {
    return { ...this.st }
  }

  get(): Promise<SpeakerEmbedder> {
    if (!this.pending) {
      this.pending = this.load()
      this.pending.catch(() => {
        this.pending = null
      })
    }
    return this.pending
  }

  private async load(): Promise<SpeakerEmbedder> {
    const t0 = performance.now()
    this.st = { state: 'loading', percent: null, loadMs: null }
    try {
      const repoDir = join(this.o.cacheDir, SPEAKER_MODEL_REPO)
      const ok = this.o.ensure
        ? await this.o.ensure()
        : await models.ensureModelFile({
            repo: SPEAKER_MODEL_REPO,
            repoDir,
            spec: SPEAKER_MODEL_SPEC,
            primaryHost: models.validateModelHost(this.o.modelHost(), this.o.allowCustomHost) ?? models.HOST_PRIMARY,
            allowCustomHost: this.o.allowCustomHost,
            // Progress goes to our own status (not the ASR progress bar); download errors stay visible.
            broadcast: (event, payload) => {
              if (event === 'asr-progress') {
                const p = (payload as { percent?: number } | null)?.percent
                this.st = { ...this.st, percent: typeof p === 'number' ? p : null }
                return
              }
              this.o.broadcast(event, payload)
            },
            signal: this.o.signal,
          })
      if (!ok) throw new Error('speaker model download failed')
      const native = this.o.loadNative ? await this.o.loadNative() : await loadNativeModule()
      const ex = new native.SpeakerEmbeddingExtractor({ model: speakerModelPath(this.o.cacheDir), numThreads: 2, debug: 0, provider: 'cpu' })
      const embedder: SpeakerEmbedder = {
        dim: ex.dim,
        embed(samples: Float32Array): Float32Array {
          const s = ex.createStream()
          s.acceptWaveform({ sampleRate: 16000, samples })
          s.inputFinished()
          // Copy: the native result may point into an addon-owned buffer.
          return Float32Array.from(ex.compute(s, false))
        },
      }
      this.st = { state: 'ready', percent: 100, loadMs: Math.round(performance.now() - t0) }
      return embedder
    } catch (e) {
      this.st = { state: 'failed', percent: null, loadMs: null }
      throw e
    }
  }
}

async function loadNativeModule(): Promise<NativeModule> {
  // Non-literal specifier: bundlers leave it alone (the addon is an external runtime dependency).
  const id = ['sherpa-onnx', 'node'].join('-')
  const mod = (await import(id)) as { default?: NativeModule } & NativeModule
  const m = mod.default ?? mod
  if (typeof m.SpeakerEmbeddingExtractor !== 'function') throw new Error('sherpa-onnx-node has no SpeakerEmbeddingExtractor')
  return m
}

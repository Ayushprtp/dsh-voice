/**
 * Maya patch A4: host wiring for speaker verification (keeps index.ts edits to a few hook lines).
 * Off (enabled !== true) → `speakerCheck` returns `true` synchronously: no file read, no model load, no embedding.
 */
import { SpeakerModel, SPEAKER_MODEL_ID } from './speaker-model.ts'
import { deleteSpeakerProfile, readSpeakerProfile, speakerProfilePath, writeSpeakerProfile } from './speaker-store.ts'
import {
  SpeakerGate,
  speakerSectionVisible,
  speakerVerifyOn,
  speakerVerifySuggested,
  SPEAKER_VERIFY_DEFAULTS,
  type SpeakerEmbedder,
  type SpeakerProfile,
  type SpeakerVerdict,
  type SpeakerVerifyConfig,
  type VoiceAuditSink,
} from './speaker-verify.ts'

export interface SpeakerHostOptions {
  cacheDir: string
  modelHost: () => string
  allowCustomHost: boolean
  allowLan: boolean
  settingsFile: string
  config: () => Partial<SpeakerVerifyConfig> | undefined
  broadcast: (event: string, payload: unknown) => void
  /** A segment was dropped (notice + spoken line are the caller's job). */
  onReject: (sessionId: string, verdict: Extract<SpeakerVerdict, { ok: false }>) => void
  audit?: VoiceAuditSink
  /** Test seam. */
  model?: { get(): Promise<SpeakerEmbedder>; status(): unknown }
  now?: () => number
}

export interface SpeakerHost {
  gate: SpeakerGate
  speakerCheck(sessionId: string, samples: readonly Float32Array[]): boolean | Promise<boolean>
  status(): Promise<Record<string, unknown>>
  embedder(): Promise<SpeakerEmbedder>
  save(p: { owner: Float32Array; samples: Float32Array[] }): Promise<SpeakerProfile>
  remove(): Promise<boolean>
  warmup(): void
  dispose(): void
  readonly profileFile: string
}

export function createSpeakerHost(o: SpeakerHostOptions): SpeakerHost {
  const profileFile = speakerProfilePath(o.settingsFile)
  const ac = new AbortController()
  const model =
    o.model ??
    new SpeakerModel({ cacheDir: o.cacheDir, modelHost: o.modelHost, allowCustomHost: o.allowCustomHost, broadcast: o.broadcast, signal: ac.signal })
  let profile: SpeakerProfile | null = null
  let loading: Promise<SpeakerProfile | null> | null = null // lazy: first read only when needed
  const loadProfile = (): Promise<SpeakerProfile | null> => {
    loading ??= readSpeakerProfile(profileFile, SPEAKER_MODEL_ID).then((p) => {
      profile = p
      return p
    })
    return loading
  }
  const gate = new SpeakerGate({ config: o.config, profile: () => profile, embedder: () => model.get(), audit: o.audit, now: o.now })
  const verify = (sessionId: string, samples: readonly Float32Array[]): Promise<boolean> =>
    gate.check(sessionId, samples).then((v) => {
      if (!v || v.ok) return true
      o.onReject(sessionId, v)
      return false
    })
  return {
    gate,
    profileFile,
    speakerCheck(sessionId, samples) {
      if (!speakerVerifyOn(o.config())) return true
      // Enabled but nobody enrolled: Settings says so; segments pass.
      if (!loading) return loadProfile().then((p) => (p ? verify(sessionId, samples) : true))
      if (!gate.active()) return true
      return verify(sessionId, samples)
    },
    async status() {
      const cfg = { ...SPEAKER_VERIFY_DEFAULTS, ...(o.config() ?? {}) }
      const p = await loadProfile()
      return {
        enabled: cfg.enabled,
        active: gate.active(),
        suggested: speakerVerifySuggested(cfg, o.allowLan) && p === null,
        visible: speakerSectionVisible(cfg, o.allowLan, p !== null),
        enrolled: p !== null,
        enrolledAt: p?.enrolledAt ?? null,
        sampleCount: p?.samples.length ?? 0,
        threshold: cfg.threshold,
        minSegmentMs: cfg.minSegmentMs,
        model: model.status(),
        stats: gate.snapshot(),
      }
    },
    embedder: () => model.get(),
    async save(p) {
      const saved = await writeSpeakerProfile(profileFile, { model: SPEAKER_MODEL_ID, owner: p.owner, samples: p.samples, enrolledAt: Date.now() })
      profile = saved
      loading = Promise.resolve(saved)
      return saved
    },
    async remove() {
      profile = null
      loading = Promise.resolve(null)
      return deleteSpeakerProfile(profileFile)
    },
    warmup() {
      if (!speakerVerifyOn(o.config())) return // off: no file read, no model load
      void loadProfile().then((p) => (p ? model.get() : null)).catch(() => undefined)
    },
    dispose() {
      ac.abort()
    },
  }
}

import type { Context } from '@deepseek-ai/cordis'
import type z from '@deepseek-ai/schemastery'

export declare const name = 'voice-mode'
export declare const inject: string[]

export type TtsEngineKind = 'edge' | 'vits' | 'kokoro' | 'openai' | 'mimo'
export type KokoroModel = 'int8' | 'fp32'

export interface AsrReplacement {
  from: string[]
  to: string
}

export interface OpenAiTtsConfig {
  baseUrl: string
  apiKey: string
  apiKeys: Record<string, string>
  model: string
  voice: string
  instructions: string
  responseFormat: 'mp3' | 'wav'
  timeoutMs: number
  fallback: 'none' | 'vits' | 'kokoro'
  fallbackVoice: string
}

export declare const OpenAiTtsConfig: z<OpenAiTtsConfig>

export interface MimoTtsConfig {
  apiKey: string
  baseUrl: string
  model: string
  voice: string
  instructions: string
  responseFormat: 'wav' | 'mp3'
  timeoutMs: number
  fallback: 'none' | 'vits' | 'kokoro'
  fallbackVoice: string
}

export declare const MimoTtsConfig: z<MimoTtsConfig>

export interface VoiceSettingsValue {
  ttsEngine: TtsEngineKind
  kokoroModel: KokoroModel
  voice: string
  rate: number
  interruptLevel: 0 | 1 | 2
  silenceMs: number
  idleTimeoutMinutes: number
  modelHost: string
  autoSend: boolean
  autoResume: boolean
  mode: 'toggle' | 'hold' | 'once'
  readAloud: 'voice' | 'always' | 'off'
  showCaptions: boolean
  showStatusBar: boolean
  bargeInMode: 'auto' | 'manual' | 'detect'
  echoGateDb: number
  shortcut: string
  composerShortcut: string
  spokenFormat: boolean
  senseVoice: boolean
  wakeWord: string
  toolBeep: boolean
  senseITN: boolean
  captionFontSize: 0 | 1 | 2 | 3
  captionMaxWidth: 0 | 1 | 2
  backchannelYield: boolean
  bargeInSalvage: boolean
  asrReplacements: AsrReplacement[]
  llmCorrect: boolean
  openaiPreset: string
  openaiBaseUrl: string
  openaiModel: string
  openaiApiKey: string
  openaiApiKeys: Record<string, string>
  mimoApiKey: string
  yieldMs: number
}

export declare function createVoiceSettingsSchema(defs?: Partial<VoiceSettingsValue>): z<VoiceSettingsValue>
export declare const VoiceSettingsSchema: z<VoiceSettingsValue>

export interface Config {
  enabled: boolean
  cacheDir: string
  modelHost: string
  ttsEngine: TtsEngineKind
  kokoroModel: KokoroModel
  openaiTts: OpenAiTtsConfig
  mimoTts: MimoTtsConfig
  remoteAsr: RemoteAsrConfig
  progressSpeech: ProgressSpeechConfig
  attentionSpeech: AttentionSpeechConfig
  spokenStyle: SpokenStyleConfig
  asrReplacementPresets: string[]
  mayaTts: MayaTtsConfig
  allowLan: boolean
  asrReplacements: AsrReplacement[]
  allowCustomModelHost: boolean
  voice: string
  rate: number
  interruptLevel: 0 | 1 | 2
  silenceMs: number
  idleTimeoutMinutes: number
  autoSend: boolean
  autoResume: boolean
  mode: 'toggle' | 'hold' | 'once'
  readAloud: 'voice' | 'always' | 'off'
  showCaptions: boolean
  showStatusBar: boolean
  bargeInMode: 'auto' | 'manual' | 'detect'
  echoGateDb: number
  shortcut: string
  composerShortcut: string
  spokenFormat: boolean
  senseVoice: boolean
  wakeWord: string
  toolBeep: boolean
  senseITN: boolean
  captionFontSize: 0 | 1 | 2 | 3
  captionMaxWidth: 0 | 1 | 2
  backchannelYield: boolean
  bargeInSalvage: boolean
  llmCorrect: boolean
  yieldMs: number
}

export declare const Config: z<Config>

export declare function apply(ctx: Context, config: Config): void

// --- Maya patch types (appended at the end so upstream line positions stay stable) ---
/** Maya patch: remote OpenAI-compatible ASR for segment finalization (empty baseUrl = built-in SenseVoice). */
export interface RemoteAsrConfig {
  baseUrl: string
  model: string
  language: string
  apiKey: string
  hidePartials: boolean
  timeoutMs: number
  onFailure: 'drop' | 'local'
  failureNotice: string
  partialIntervalMs: number
}

export declare const RemoteAsrConfig: z<RemoteAsrConfig>

/** Maya patch: spoken progress while tools run. */
export interface ProgressSpeechConfig {
  enabled: boolean | 'auto'
  /** P0-4: language of progress + attention lines; 'auto' = the user's last final transcript. */
  language: 'auto' | 'hinglish' | 'en'
  startTemplate: string
  stillTemplate: string
  stillAfterMs: number
  minGapMs: number
  maxPerTurn: number
  silentTools: string[]
  labels: Record<string, string>
}

export declare const ProgressSpeechSchema: z<ProgressSpeechConfig>

/** Maya patch P0-2: announce on-screen approvals/questions by voice (never decides). */
export interface AttentionSpeechConfig {
  enabled: boolean | 'auto'
  approvalTemplate: string
  questionTemplate: string
  questionTools: string[]
}

export declare const AttentionSpeechSchema: z<AttentionSpeechConfig>

/** Maya patch P1-8: Hinglish spoken style added to the spokenFormat prompt ('auto' = only with remoteAsr). */
export interface SpokenStyleConfig {
  enabled: boolean | 'auto'
  hindiScript: 'roman' | 'devanagari'
}

export declare const SpokenStyleSchema: z<SpokenStyleConfig>

/** Maya patch P0-3: remote ASR fields of Settings → Voice Mode (settings > bundle remoteAsr; key is host-only). */
export interface RemoteAsrSettings {
  remoteAsrBaseUrl: string
  remoteAsrModel: string
  remoteAsrLanguage: string
  remoteAsrApiKey: string
  remoteAsrTimeoutMs: number
  remoteAsrOnFailure: 'drop' | 'local'
  remoteAsrHidePartials: boolean
  remoteAsrFailureNotice: string
}

export interface VoiceSettingsValue extends RemoteAsrSettings {}

/** Maya patch P1-6: stream ttsEngine=openai sentences over Maya's WebSocket (falls back to /audio/speech). */
export interface MayaTtsConfig {
  stream: boolean
  wsUrl: string
  language: string
  firstAudioTimeoutMs: number
  idleTimeoutMs: number
}

export declare const MayaTtsSchema: z<MayaTtsConfig>

/** Maya patch P2-9: answer short status questions from progress state (never sent to the agent). */
export interface StatusSpeechConfig {
  enabled: boolean | 'auto'
  phrases: string[]
  fillers: string[]
  maxWords: number
  language: 'auto' | 'hinglish' | 'english'
  hinglish: { busy: string; thinking: string }
  english: { busy: string; thinking: string }
  useTalker: boolean
}

export declare const StatusSpeechSchema: z<StatusSpeechConfig>

/** Maya patch P2-9/P2-10: optional one-sentence LLM talker (empty baseUrl = dsh llm service). */
export interface TalkerConfig {
  baseUrl: string
  model: string
  apiKey: string
  maxTokens: number
  timeoutMs: number
  reasoningOff: boolean
}

export declare const TalkerSchema: z<TalkerConfig>

/** Maya patch P2-10: one spoken outcome line before the answer of a long turn. */
export interface TurnSummaryConfig {
  enabled: boolean | 'auto'
  minDurationMs: number
  minTools: number
  holdMs: number
  language: 'auto' | 'hinglish' | 'english'
  hinglish: { tools: string; noTools: string }
  english: { tools: string; noTools: string }
  useTalker: boolean
}

export declare const TurnSummarySchema: z<TurnSummaryConfig>

/** Maya patch P2-9/P2-10 keys (interface merging keeps upstream Config lines unchanged). */
export interface Config {
  statusSpeech: StatusSpeechConfig
  talker: TalkerConfig
  turnSummary: TurnSummaryConfig
}

/** Maya patch A1: host-only allowlist for outbound Maya/remote URLs (empty = loopback only). */
export interface Config {
  allowedHosts: string[]
}

/** Maya patch A2: voice permission policy (risky voice prompts wait for an on-screen Send). */
export interface VoicePolicyConfig {
  mode: 'strict' | 'standard' | 'auto' | 'off'
  riskyPatterns: string[]
  safeTools: string[]
}

export declare const VoicePolicySchema: z<VoicePolicyConfig>

/** Maya patch A3: read-back of long or risky voice prompts. */
export interface ReadBackConfig {
  enabled: boolean | 'auto'
  minWords: number
  maxSpokenWords: number
}

export declare const ReadBackSchema: z<ReadBackConfig>

/** Maya patch A5: host-side JSONL voice audit log (text only). */
export interface VoiceAuditConfig {
  enabled: boolean | 'auto'
  retentionDays: number
}

export declare const VoiceAuditSchema: z<VoiceAuditConfig>

/** Maya patch A2/A3/A5 keys (interface merging keeps upstream Config lines unchanged). */
export interface Config {
  voicePolicy: VoicePolicyConfig
  readBack: ReadBackConfig
  voiceAudit: VoiceAuditConfig
/** Maya patch C1: voice router (control / status / chat / task); unsure → task. */
export interface VoiceRouterConfig {
  enabled: boolean | 'auto'
  llm: boolean
  minConfidence: number
  routeTimeoutMs: number
  llmMaxWords: number
  controlWords: Partial<Record<'stop' | 'repeat' | 'slower' | 'faster' | 'louder' | 'quieter' | 'new-session', string[]>>
  contextTurns: number
  riskyWords: string[]
}

export declare const VoiceRouterSchema: z<VoiceRouterConfig>

/** Maya patch C1/C3 keys (interface merging keeps upstream Config lines unchanged). */
export interface Config {
  voiceRouter: VoiceRouterConfig
}

/** Maya patch C3: optional talker summary of fresh tool results. */
export interface ProgressSpeechConfig {
  useTalker?: boolean
}

/** Maya patch A4: speaker verification (off by default; 'auto' only suggests it when allowLan is on). */
export interface SpeakerVerifyConfig {
  enabled: boolean | 'auto'
  threshold: number
  minSegmentMs: number
}

export declare const SpeakerVerifySchema: z<SpeakerVerifyConfig>

export interface Config {
  speakerVerify: SpeakerVerifyConfig
}

/** Maya patch D4: speech normalisation before TTS (auto = only with remoteAsr). */
export interface SpeechNormalizeConfig {
  enabled: boolean | 'auto'
  language: 'auto' | 'hinglish' | 'en'
}

export declare const SpeechNormalizeSchema: z<SpeechNormalizeConfig>

export interface Config {
  speechNormalize: SpeechNormalizeConfig
}

/** Maya patch D3: emotion tags → Maya voice / spoken text (ADR-0007). */
export interface MayaEmotionEntry {
  voice?: string
  style?: string
  instructions?: string
  say?: string
}

export interface MayaEmotionConfig {
  enabled: boolean | 'auto'
  map: Record<string, MayaEmotionEntry>
}

export declare const MayaEmotionSchema: z<MayaEmotionConfig>

export interface Config {
  mayaEmotion: MayaEmotionConfig
}

/** Maya patch D2: per-device barge-in floors (auto = only with remoteAsr). */
export interface DeviceTuningConfig {
  enabled: boolean | 'auto'
}

export declare const DeviceTuningSchema: z<DeviceTuningConfig>

export interface Config {
  deviceTuning: DeviceTuningConfig
}

/** Maya patch B4: circuit breaker + background health probes for the remote voice services. */
export interface ServiceHealthConfig {
  enabled: boolean | 'auto'
  failuresToTrip: number
  downForMs: number
  probe: boolean
  recoveryNotice: boolean
}

export declare const ServiceHealthSchema: z<ServiceHealthConfig>

export interface Config {
  serviceHealth: ServiceHealthConfig
}

/** Maya patch D1 (ADR-0004): realtime transport; 'auto' = WebSocket only with remote ASR set. */
export type VoiceTransport = 'auto' | 'http' | 'ws'

export interface Config {
  transport: VoiceTransport
}

/** Maya patch E2: phone push-to-talk pad and screen wake lock ('auto' = touch devices, only with remote ASR on). */
export interface MobileConfig {
  pushToTalk: boolean | 'auto'
  wakeLock: boolean | 'auto'
}

export declare const MobileSchema: z<MobileConfig>

export interface Config {
  mobile: MobileConfig
}

/** Maya patch E3: wake phrases through remote ASR windows (opt-in). */
export interface MayaWakeConfig {
  enabled: boolean
  engine: 'asr-prefix' | 'kws'
  phrases: string[]
  windowMs: number
  maxPerMinute: number
}

export declare const MayaWakeSchema: z<MayaWakeConfig>

export interface Config {
  mayaWake: MayaWakeConfig
}

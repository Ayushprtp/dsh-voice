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

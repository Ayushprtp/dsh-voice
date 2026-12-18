/**
 * Maya patch B4: spoken outage / recovery lines of the circuit breaker (fixed text sent to TTS, like the
 * prompts in prompts.ts). Hinglish and English follow the P0-4 language logic; Chinese only for a Chinese
 * voice and a Chinese speaker.
 */
export type NoticeLang = 'hinglish' | 'en' | 'zh'

export const HEALTH_NOTICES: Readonly<Record<NoticeLang, { stt: string; tts: string; recovered: string }>> = {
  hinglish: {
    stt: 'Maya abhi sun nahi pa raha. Thodi der mein apne aap phir try karunga.',
    tts: 'Maya ki awaaz abhi band hai, thodi der local awaaz se bolunga.',
    recovered: 'Maya wapas aa gaya.',
  },
  en: {
    stt: 'Maya speech recognition is down. I will retry by myself in a moment.',
    tts: 'Maya voice is down; using the local voice for now.',
    recovered: 'Maya is back.',
  },
  zh: {
    stt: 'Maya 语音识别暂时不可用，稍后自动重试。',
    tts: 'Maya 语音暂时不可用，先用本地语音。',
    recovered: 'Maya 已恢复。',
  },
}

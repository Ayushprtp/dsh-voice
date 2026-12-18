/**
 * Maya patch B4: host wiring of the circuit breaker (service-health.ts) — probes per service and the spoken
 * outage / recovery lines. Kept out of index.ts so the upstream file only gains small hooks.
 *
 * Probes (cheap, only called by ServiceHealth while a service is down, a voice session is active and the
 * breaker is active):
 *   - maya-stt: the P0-3 "Test connection" probe (0.5 s of silence to /audio/transcriptions);
 *   - maya-tts-http / maya-tts-ws: GET {base}/voices (the stream URL is mapped back to http(s));
 *   - talker: GET {talker.baseUrl}/models (no probe when the talker uses dsh's own llm service).
 */
import { probeRemoteAsr, type RemoteAsrOptions } from './remote-asr.ts'
import { HEALTH_NOTICES, healthNoticeLang, httpGetProbe, type ServiceName, type ServiceProbe } from './service-health.ts'
import type { SpokenLang } from './spoken-language.ts'

export interface HealthWiringDeps {
  stt: () => RemoteAsrOptions | null
  /** openai-engine base + key, or null when the openai engine is not in use. */
  ttsHttp: () => { baseUrl: string; apiKey: string } | null
  /** Maya stream URL + key, or null when streaming is off. */
  ttsWs: () => { url: string; apiKey: string } | null
  /** OpenAI-compatible talker endpoint, or null (empty baseUrl = dsh llm service: no probe). */
  talker: () => { baseUrl: string; apiKey: string } | null
  activeSession: () => string | null
  /** Read-aloud on for this session (notices go through the TTS queue like every Maya line). */
  canSpeak: (sessionId: string) => boolean
  enqueue: (sessionId: string, text: string) => void
  spokenLang: (sessionId: string) => SpokenLang
  /** P0-4 detected language of the last final (undefined = none yet, or not Latin script, e.g. Chinese). */
  detectedLang: (sessionId: string) => SpokenLang | undefined
  chineseVoice: () => boolean
  fetchImpl?: typeof fetch
}

export interface HealthWiring {
  probeFor(service: ServiceName): ServiceProbe | null
  speak(kind: 'stt' | 'tts' | 'recovered'): void
}

export function createHealthWiring(d: HealthWiringDeps): HealthWiring {
  return {
    probeFor(service) {
      if (service === 'maya-stt') {
        const o = d.stt()
        if (!o) return null
        return async () => (await probeRemoteAsr({ ...o, timeoutMs: Math.min(o.timeoutMs, 5000) })).ok
      }
      if (service === 'maya-tts-http') {
        const t = d.ttsHttp()
        return t && t.baseUrl.trim() ? httpGetProbe(t.baseUrl, '/voices', t.apiKey || undefined, d.fetchImpl) : null
      }
      if (service === 'maya-tts-ws') {
        const t = d.ttsWs()
        return t && t.url.trim() ? httpGetProbe(t.url, '/voices', t.apiKey || undefined, d.fetchImpl) : null
      }
      const t = d.talker()
      return t && t.baseUrl.trim() ? httpGetProbe(t.baseUrl, '/models', t.apiKey || undefined, d.fetchImpl) : null
    },
    speak(kind) {
      const sid = d.activeSession()
      if (!sid || !d.canSpeak(sid)) return
      // zh only for a Chinese voice when no Hinglish/English final was seen (Chinese text has no Latin words).
      const lang = healthNoticeLang(d.spokenLang(sid), d.chineseVoice(), d.detectedLang(sid) === undefined)
      d.enqueue(sid, HEALTH_NOTICES[lang][kind])
    },
  }
}

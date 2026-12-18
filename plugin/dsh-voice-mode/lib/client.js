globalThis.__DSHVM_BUILD_TAG__ = "9d18957";
window.__ModuleLoader__.load({ id: "dsh-voice-mode", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from2, except, desc) => {
  if (from2 && typeof from2 === "object" || typeof from2 === "function") {
    for (let key of __getOwnPropNames(from2))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from2[key], enumerable: !(desc = __getOwnPropDesc(from2, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.tsx
var client_exports = {};
__export(client_exports, {
  MicButton: () => MicButton,
  VoiceOverlay: () => VoiceOverlay,
  VoiceStatusBar: () => VoiceStatusBar,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_exports);
var React2 = __toESM(require("react"), 1);
var import_react10 = require("react");

// src/resample.ts
function resampleLinear(src, srcRate, dstRate) {
  if (srcRate === dstRate) return src;
  if (src.length === 0) return src;
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.floor(src.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, src.length - 1);
    const frac = pos - i0;
    out[i] = src[i0] + (src[i1] - src[i0]) * frac;
  }
  return out;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/asr-replacements.js
var REPLACEMENTS_MAX_PAYLOAD_BYTES = 12e3;
var UTF8_ENCODER = new TextEncoder();
function replacementsPayloadBytes(rules) {
  return UTF8_ENCODER.encode(JSON.stringify(rules ?? [])).length;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/redact.js
var PREFIXED = [
  { re: /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, to: "$1<redacted>" },
  { re: /\b(Basic\s+)[A-Za-z0-9+/=-]{8,}/gi, to: "$1<redacted>" },
  { re: /\b((?:api[-_]?key|x-api-key)\s*[:=]\s*)[A-Za-z0-9._~+/=-]{8,}/gi, to: "$1<redacted>" },
  { re: /(https?:\/\/)([^:@/\s]+:[^@/\s]+)(@)/gi, to: "$1<redacted>$3" },
  { re: /([?&](?:api[_-]?key|access_token|token|key)=)([^&\s#]+)/gi, to: "$1<redacted>" },
  // Matches both complete JSON string values and values truncated before the closing quote.
  {
    re: /("(?:[a-zA-Z0-9_-]*?(?:api[_-]?key|token|secret|password))"\s*:\s*")([^"\\]{6,})("|$)/gi,
    to: "$1<redacted>$3"
  }
];
var BARE = [
  /\bsk-(?:proj|live|test|ant)-[A-Za-z0-9._-]{8,}/g,
  /\bsk[-_][A-Za-z0-9._-]{8,}/g,
  /\bgsk_[A-Za-z0-9._-]{8,}/g,
  /\brk_(?:live|test)_[A-Za-z0-9._-]{8,}/g,
  /\bAIza[A-Za-z0-9._-]{10,}/g,
  /\bgh[pousr]_[A-Za-z0-9_]{10,}/g,
  // Mixed-case + digit high-entropy token (>=20 chars); excludes 64-hex SHA256 digests and '/' paths.
  /\b(?![0-9a-fA-F]{64}\b)(?=[A-Za-z0-9+=_-]*[A-Z])(?=[A-Za-z0-9+=_-]*[a-z])(?=[A-Za-z0-9+=_-]*[0-9])[A-Za-z0-9+=_-]{20,}\b/g,
  // 32-hex keys (MD5-shaped secrets); 64-hex SHA256 digests remain intact.
  /\b[0-9a-f]{32}\b/gi
];
function coerceText(value) {
  if (typeof value === "string")
    return value;
  if (value === null || value === void 0)
    return "";
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  if (value instanceof Error)
    return value.message;
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}
function redactSecrets(text) {
  let out = coerceText(text);
  for (const { re, to } of PREFIXED)
    out = out.replace(re, to);
  for (const re of BARE)
    out = out.replace(re, "<redacted>");
  return out;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/engine-kind.js
var CLOUD_TTS_ENGINE_KINDS = ["openai-compat", "mimo"];
function isCloudTtsEngine(value) {
  return CLOUD_TTS_ENGINE_KINDS.includes(value);
}
function isThirdPartyTtsEngine(value) {
  return value === "openai-compat" || value === "mimo";
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/voice-catalog.js
var MIMO_VOICES = [
  "mimo_default",
  "\u51B0\u7CD6",
  "\u8309\u8389",
  "\u82CF\u6253",
  "\u767D\u6866",
  "Mia",
  "Chloe",
  "Milo",
  "Dean"
];
var VITS_SPEAKERS = [
  { name: "suyingxue", sid: 0, zh: "\u7D20\u6620\u96EA", en: "Su Yingxue", gender: "F" },
  { name: "gunian", sid: 1, zh: "\u987E\u5FF5", en: "Gu Nian", gender: "M" },
  { name: "fushiyu", sid: 2, zh: "\u5085\u65AF\u9047", en: "Fu Siyu", gender: "F" },
  { name: "bingjiao", sid: 3, zh: "\u51B0\u5A07", en: "Bing Jiao", gender: "M" },
  { name: "bazong", sid: 4, zh: "\u9738\u603B", en: "Ba Zong", gender: "M" }
];
var KOKORO_SPEAKERS_103 = [
  "af_maple",
  "af_sol",
  "bf_vale",
  "zf_001",
  "zf_002",
  "zf_003",
  "zf_004",
  "zf_005",
  "zf_006",
  "zf_007",
  "zf_008",
  "zf_017",
  "zf_018",
  "zf_019",
  "zf_021",
  "zf_022",
  "zf_023",
  "zf_024",
  "zf_026",
  "zf_027",
  "zf_028",
  "zf_032",
  "zf_036",
  "zf_038",
  "zf_039",
  "zf_040",
  "zf_042",
  "zf_043",
  "zf_044",
  "zf_046",
  "zf_047",
  "zf_048",
  "zf_049",
  "zf_051",
  "zf_059",
  "zf_060",
  "zf_067",
  "zf_070",
  "zf_071",
  "zf_072",
  "zf_073",
  "zf_074",
  "zf_075",
  "zf_076",
  "zf_077",
  "zf_078",
  "zf_079",
  "zf_083",
  "zf_084",
  "zf_085",
  "zf_086",
  "zf_087",
  "zf_088",
  "zf_090",
  "zf_092",
  "zf_093",
  "zf_094",
  "zf_099",
  "zm_009",
  "zm_010",
  "zm_011",
  "zm_012",
  "zm_013",
  "zm_014",
  "zm_015",
  "zm_016",
  "zm_020",
  "zm_025",
  "zm_029",
  "zm_030",
  "zm_031",
  "zm_033",
  "zm_034",
  "zm_035",
  "zm_037",
  "zm_041",
  "zm_045",
  "zm_050",
  "zm_052",
  "zm_053",
  "zm_054",
  "zm_055",
  "zm_056",
  "zm_057",
  "zm_058",
  "zm_061",
  "zm_062",
  "zm_063",
  "zm_064",
  "zm_065",
  "zm_066",
  "zm_068",
  "zm_069",
  "zm_080",
  "zm_081",
  "zm_082",
  "zm_089",
  "zm_091",
  "zm_095",
  "zm_096",
  "zm_097",
  "zm_098",
  "zm_100"
];
var KOKORO_F0 = [
  224,
  189,
  154,
  261,
  226,
  222,
  220,
  229,
  198,
  186,
  212,
  293,
  233,
  161,
  247,
  207,
  218,
  216,
  220,
  238,
  242,
  229,
  198,
  286,
  211,
  190,
  264,
  261,
  226,
  147,
  216,
  240,
  233,
  188,
  222,
  247,
  253,
  270,
  276,
  276,
  279,
  320,
  247,
  296,
  276,
  235,
  139,
  240,
  282,
  282,
  238,
  226,
  273,
  216,
  286,
  270,
  198,
  179,
  117,
  130,
  114,
  128,
  108,
  106,
  122,
  136,
  190,
  112,
  108,
  128,
  131,
  111,
  110,
  132,
  138,
  189,
  137,
  148,
  151,
  127,
  135,
  111,
  138,
  114,
  125,
  158,
  128,
  156,
  132,
  162,
  131,
  136,
  142,
  124,
  129,
  136,
  126,
  135,
  161,
  150,
  124,
  104,
  124
];
var KOKORO_NAMED = {
  48: { name: "zf_xiaobei", zh: "\u5C0F\u5317", en: "Xiaobei" },
  49: { name: "zf_xiaoni", zh: "\u5C0F\u59AE", en: "Xiaoni" },
  50: { name: "zf_xiaoxiao", zh: "\u5C0F\u5C0F", en: "Xiaoxiao" },
  51: { name: "zf_xiaoyi", zh: "\u5C0F\u827A", en: "Xiaoyi" }
};
var KOKORO_POPULAR_MALE = {
  62: "deep",
  68: "rich",
  75: "clear",
  76: "magnetic"
};
var KOKORO_PINNED = [62, 68, 75, 76];
var KOKORO_VOICES = [
  ...KOKORO_PINNED.map((sid) => ({ name: KOKORO_NAMED[sid]?.name ?? String(sid), sid })),
  ...KOKORO_F0.map((_, sid) => ({ name: KOKORO_NAMED[sid]?.name ?? String(sid), sid })).filter((v) => !KOKORO_PINNED.includes(v.sid))
];
function findKokoroVoice(voice) {
  const key = voice.trim().toLowerCase();
  const hit = KOKORO_VOICES.find((v) => v.name.toLowerCase() === key || String(v.sid) === key);
  if (hit)
    return hit;
  const modelSid = KOKORO_SPEAKERS_103.findIndex((id) => id.toLowerCase() === key);
  return modelSid >= 0 ? { name: KOKORO_SPEAKERS_103[modelSid], sid: modelSid } : void 0;
}
var SILICONFLOW_SYSTEM_VOICES = [
  "alex",
  "benjamin",
  "charles",
  "david",
  "anna",
  "bella",
  "claire",
  "diana"
];
var OPENAI_API_VOICES = [
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "fable",
  "marin",
  "cedar",
  "nova",
  "onyx",
  "sage",
  "shimmer"
];
var TTS_OPENAI_PRESETS = {
  "siliconflow-cosyvoice2": {
    id: "siliconflow-cosyvoice2",
    label: "SiliconFlow \xB7 CosyVoice2",
    region: "cn",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "FunAudioLLM/CosyVoice2-0.5B",
    voice: "FunAudioLLM/CosyVoice2-0.5B:alex",
    voices: SILICONFLOW_SYSTEM_VOICES.map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`),
    requiresKey: true
  },
  "siliconflow-fish": {
    id: "siliconflow-fish",
    label: "SiliconFlow \xB7 Fish Speech 1.5",
    region: "cn",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "fishaudio/fish-speech-1.5",
    voice: "fishaudio/fish-speech-1.5:anna",
    voices: SILICONFLOW_SYSTEM_VOICES.map((v) => `fishaudio/fish-speech-1.5:${v}`),
    requiresKey: true
  },
  "openrouter-openai": {
    id: "openrouter-openai",
    label: "OpenRouter \xB7 GPT-4o Mini TTS",
    region: "global",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini-tts-2025-12-15",
    voice: "alloy",
    voices: [...OPENAI_API_VOICES],
    requiresKey: true
  },
  "openai-official": {
    id: "openai-official",
    label: "OpenAI \xB7 GPT-4o Mini TTS",
    region: "global",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini-tts",
    voice: "marin",
    voices: [...OPENAI_API_VOICES],
    requiresKey: true
  },
  "groq-playai": {
    id: "groq-playai",
    label: "Groq \xB7 PlayAI TTS",
    region: "global",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "playai-tts",
    voice: "Fritz-PlayAI",
    voices: ["Fritz-PlayAI"],
    requiresKey: true
  },
  "selfhosted-kokoro": {
    id: "selfhosted-kokoro",
    label: "Self-hosted \xB7 Kokoro-FastAPI",
    region: "local",
    baseUrl: "http://127.0.0.1:8880/v1",
    model: "kokoro",
    voice: "zf_xiaobei",
    voices: ["zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi"],
    requiresKey: false
  },
  "selfhosted-vllm": {
    id: "selfhosted-vllm",
    label: "Self-hosted \xB7 vLLM-Omni",
    region: "local",
    baseUrl: "http://127.0.0.1:8000/v1",
    model: "tts-1",
    voice: "default",
    voices: ["default"],
    requiresKey: false
  }
};
var EDGE_COMMON_VOICES = [
  { v: "zh-CN-XiaoxiaoNeural", zh: "\u6653\u6653", en: "Xiaoxiao", gender: "F", accent: "mandarin" },
  { v: "zh-CN-XiaoyiNeural", zh: "\u6653\u4F0A", en: "Xiaoyi", gender: "F", accent: "mandarin" },
  { v: "zh-CN-YunxiNeural", zh: "\u4E91\u5E0C", en: "Yunxi", gender: "M", accent: "mandarin" },
  { v: "zh-CN-YunjianNeural", zh: "\u4E91\u5065", en: "Yunjian", gender: "M", accent: "mandarin" },
  { v: "zh-CN-YunyangNeural", zh: "\u4E91\u626C", en: "Yunyang", gender: "M", accent: "mandarin" },
  { v: "zh-CN-YunxiaNeural", zh: "\u4E91\u590F", en: "Yunxia", gender: "M", accent: "mandarin" },
  { v: "zh-CN-liaoning-XiaobeiNeural", zh: "\u5C0F\u5317", en: "Xiaobei", gender: "F", accent: "northeast" },
  { v: "zh-CN-shaanxi-XiaoniNeural", zh: "\u5C0F\u59AE", en: "Xiaoni", gender: "F", accent: "shaanxi" },
  { v: "zh-HK-HiuMaanNeural", zh: "\u6653\u66FC", en: "HiuMaan", gender: "F", accent: "cantonese" },
  { v: "zh-HK-WanLungNeural", zh: "\u4E91\u9F99", en: "WanLung", gender: "M", accent: "cantonese" },
  { v: "zh-TW-HsiaoYuNeural", zh: "\u5C0F\u96E8", en: "HsiaoYu", gender: "F", accent: "taiwan" },
  { v: "zh-TW-YunJheNeural", zh: "\u4E91\u54F2", en: "YunJhe", gender: "M", accent: "taiwan" },
  { v: "en-US-AriaNeural", zh: "Aria", en: "Aria", gender: "F", accent: "english" },
  { v: "en-US-GuyNeural", zh: "Guy", en: "Guy", gender: "M", accent: "english" }
];

// src/wakeword.ts
var WAKE_LEAD_CHARS = 3;
var WAKE_MAX_EDITS = 1;
function normalizeWake(text) {
  return String(text ?? "").toLowerCase().replace(/^[\s\u3000]*(?:so|um|uh|er|well)(?=[\s\u3000，。！？!?；;、,.]|$)/, "").replace(/[\s\u3000]+/g, "").replace(/[，。！？!?；;、,.]/g, "").replace(/^(嗯+|哎+|呃+|这个+|那个+)[，。！？!?；;、,.\s\u3000]*/, "");
}
function editDistanceWithin(a, b, max) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let prev = new Array(lb + 1);
  let cur = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return prev[lb];
}
function wakePrefixLength(text, wakeWord) {
  const w = normalizeWake(wakeWord);
  if (!w || w.length < 2) return 0;
  const raw = String(text ?? "");
  for (let i = 1; i <= raw.length; i++) {
    const p = normalizeWake(raw.slice(0, i));
    if (p.length < w.length) continue;
    if (p.length > w.length + WAKE_MAX_EDITS) break;
    if (editDistanceWithin(p, w, WAKE_MAX_EDITS) <= WAKE_MAX_EDITS) return i;
  }
  return 0;
}
function stripWakePrefix(text, wakeWord) {
  const n = wakePrefixLength(text, wakeWord);
  const raw = String(text ?? "");
  if (n <= 0) return raw;
  return raw.slice(n).replace(/^[\s\u3000，。！？!?；;、,.]+/, "");
}
function matchWakeWord(partial, wakeWord) {
  const w = normalizeWake(wakeWord);
  if (!w) return false;
  const p = normalizeWake(partial);
  if (!p) return false;
  if (p.startsWith(w)) return true;
  if (w.length < 2) return false;
  const maxStart = Math.min(WAKE_LEAD_CHARS, p.length - 1);
  for (let start = 0; start <= maxStart; start++) {
    const available = p.length - start;
    const minLen = Math.max(1, w.length - WAKE_MAX_EDITS);
    const maxLen = Math.min(w.length + WAKE_MAX_EDITS, available);
    for (let len = minLen; len <= maxLen; len++) {
      if (len < 2 && w.length >= 2) continue;
      const window2 = p.slice(start, start + len);
      if (editDistanceWithin(window2, w, WAKE_MAX_EDITS) <= WAKE_MAX_EDITS) return true;
    }
  }
  return false;
}

// src/wake-asr.ts
var WAKE_WINDOW_MAX_MS = 2e3;
var MIN_PHRASE_LETTERS = 6;
var DEV_VOWELS = { \u0905: "a", \u0906: "a", \u0907: "i", \u0908: "i", \u0909: "u", \u090A: "u", \u090F: "e", \u0910: "ai", \u0913: "o", \u0914: "au", \u090B: "ri" };
var DEV_MATRAS = { "\u093E": "a", "\u093F": "i", "\u0940": "i", "\u0941": "u", "\u0942": "u", "\u0947": "e", "\u0948": "ai", "\u094B": "o", "\u094C": "au", "\u0943": "ri", "\u0902": "n", "\u0901": "n", "\u0903": "h" };
var DEV_CONSONANTS = {
  \u0915: "k",
  \u0916: "kh",
  \u0917: "g",
  \u0918: "gh",
  \u0919: "n",
  \u091A: "ch",
  \u091B: "chh",
  \u091C: "j",
  \u091D: "jh",
  \u091E: "n",
  \u091F: "t",
  \u0920: "th",
  \u0921: "d",
  \u0922: "dh",
  \u0923: "n",
  \u0924: "t",
  \u0925: "th",
  \u0926: "d",
  \u0927: "dh",
  \u0928: "n",
  \u092A: "p",
  \u092B: "ph",
  \u092C: "b",
  \u092D: "bh",
  \u092E: "m",
  \u092F: "y",
  \u0930: "r",
  \u0932: "l",
  \u0935: "v",
  \u0936: "sh",
  \u0937: "sh",
  \u0938: "s",
  \u0939: "h"
};
var VIRAMA = "\u094D";
var NUKTA = "\u093C";
function devanagariToLatin(text) {
  const chars = [...String(text ?? "").normalize("NFC")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c === NUKTA) continue;
    if (DEV_VOWELS[c] !== void 0) out += DEV_VOWELS[c];
    else if (DEV_MATRAS[c] !== void 0) out += DEV_MATRAS[c];
    else if (DEV_CONSONANTS[c] !== void 0) {
      out += DEV_CONSONANTS[c];
      let j = i + 1;
      while (chars[j] === NUKTA) j++;
      const next = chars[j];
      const wordEnd = next === void 0 || !(DEV_CONSONANTS[next] !== void 0 || DEV_MATRAS[next] !== void 0 || next === VIRAMA);
      if (next !== VIRAMA && DEV_MATRAS[next ?? ""] === void 0 && !wordEnd) out += "a";
    } else if (c === VIRAMA) continue;
    else out += c;
  }
  return out;
}
function wakeKey(text) {
  return devanagariToLatin(text).toLowerCase().replace(/[^a-z\s]/g, " ").replace(/([a-z])\1+/g, "$1").replace(/\s+/g, " ").trim();
}
function levenshtein(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function stripWakePhrase(text, phrase) {
  const raw = String(text ?? "");
  const w = normalizeWake(wakeKey(phrase));
  if (w.length < MIN_PHRASE_LETTERS) return raw;
  const chars = [...raw];
  for (let i = 1; i <= Math.min(chars.length, 60); i++) {
    const head2 = chars.slice(0, i).join("");
    const k = normalizeWake(wakeKey(head2));
    if (k.length < w.length - 1) continue;
    if (k.length > w.length + 4) break;
    const next = chars[i];
    if (next !== void 0 && !/[\s,.!?।;:\-]/.test(next)) continue;
    if (levenshtein(k, w) <= 1) {
      return chars.slice(i).join("").replace(/^[\s,.!?।;:\-]+/, "");
    }
  }
  return raw;
}
function parseMayaWakeBoot(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const r = raw;
  const ms2 = Number(r.windowMs);
  if (!Number.isFinite(ms2) || ms2 < 500 || ms2 > WAKE_WINDOW_MAX_MS) return void 0;
  return { windowMs: ms2, label: typeof r.label === "string" ? r.label.slice(0, 40) : "" };
}
function floatToPcm16(pcm) {
  const out = new Uint8Array(pcm.length * 2);
  const view = new DataView(out.buffer);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(i * 2, v < 0 ? v * 32768 : v * 32767, true);
  }
  return out;
}
function wakeCheckClient(basePath, sessionId, fetchFn = (...a) => fetch(...a)) {
  return async (pcm) => {
    try {
      const res = await fetchFn(`${globalThis.location?.origin ?? ""}${basePath}/wake-check?sessionId=${encodeURIComponent(sessionId)}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: floatToPcm16(pcm),
        signal: AbortSignal.timeout(6e3)
      });
      if (!res.ok) return null;
      const j = await res.json();
      return typeof j.match === "string" && j.match ? j.match : null;
    } catch {
      return null;
    }
  };
}

// src/fixture-recorder.ts
var FLAG = "dsh-voice-mode.record";
var MAX_SECONDS = 180;
var SAMPLE_RATE = 16e3;
function recordMode() {
  try {
    const v = localStorage.getItem(FLAG);
    if (v === "full") return "full";
    if (v === "meta" || v === "1") return "meta";
  } catch {
  }
  return "off";
}
var Track = class {
  chunks = [];
  total = 0;
  push(f) {
    const out = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) {
      const v = Math.max(-1, Math.min(1, f[i]));
      out[i] = v < 0 ? v * 32768 : v * 32767;
    }
    this.chunks.push(out);
    this.total += out.length;
  }
  get length() {
    return this.total;
  }
  toBase64() {
    const all = new Int16Array(this.total);
    let off = 0;
    for (const c of this.chunks) {
      all.set(c, off);
      off += c.length;
    }
    const bytes = new Uint8Array(all.buffer);
    let bin = "";
    const STEP = 32768;
    for (let i = 0; i < bytes.length; i += STEP) {
      bin += String.fromCharCode(...bytes.subarray(i, i + STEP));
    }
    return btoa(bin);
  }
  /** 复制另一轨前 chunks.length - dropLast 块（中段首次分叉时回填前置帧保对齐）。 */
  copyPrefixFrom(other, dropLast = 0) {
    const end = Math.max(0, other.chunks.length - dropLast);
    for (let i = 0; i < end; i++) {
      this.chunks.push(other.chunks[i]);
      this.total += other.chunks[i].length;
    }
  }
  clear() {
    this.chunks = [];
    this.total = 0;
  }
};
var FixtureRecorder = class {
  mode = "off";
  active = false;
  startedAt = 0;
  frames = [];
  marks = [];
  detects = [];
  micTrack = new Track();
  refTrack = new Track();
  resTrack = new Track();
  /** 残差与 mic 是否出现过差异（原生 AEC 失效时自研 NLMS 生效）——决定是否落残差轨。 */
  resDiffers = false;
  env = {};
  badge = null;
  userSpeaking = false;
  keyHandler = null;
  get isActive() {
    return this.active;
  }
  /** 进入语音模式时调用。档位为 off 时什么都不做。 */
  begin(env) {
    const mode = recordMode();
    if (mode === "off") {
      this.mode = "off";
      return;
    }
    if (this.active) this.save("restart");
    this.mode = mode;
    this.active = true;
    this.startedAt = Date.now();
    this.frames = [];
    this.marks = [];
    this.detects = [];
    this.micTrack.clear();
    this.refTrack.clear();
    this.resTrack.clear();
    this.resDiffers = false;
    this.userSpeaking = false;
    this.env = env;
    this.mark("begin", mode);
    this.mountBadge();
    this.bindKeys();
    try {
      ;
      window.__dshvmRec = {
        \u8BF4\u8BDD\u5F00\u59CB: () => this.setUserSpeaking(true),
        \u8BF4\u8BDD\u7ED3\u675F: () => this.setUserSpeaking(false),
        \u4FDD\u5B58: () => this.save("console"),
        \u6807\u6CE8: (kind, note) => this.mark(kind, note),
        \u72B6\u6001: () => ({ mode: this.mode, \u5E27\u6570: this.frames.length, \u6807\u6CE8\u6570: this.marks.length, \u8BF4\u8BDD\u4E2D: this.userSpeaking })
      };
    } catch {
    }
    console.log(
      `[dsh-voice][rec] \u5F00\u59CB\u5F55\u5236\uFF08${mode}\uFF09\xB7 F8=\u6807\u6CE8\u8BF4\u8BDD \xB7 F9=\u4FDD\u5B58\u4E0B\u8F7D
[dsh-voice][rec] \u952E\u76D8\u4E0D\u7075\u65F6\u7528\u63A7\u5236\u53F0\uFF1A__dshvmRec.\u8BF4\u8BDD\u5F00\u59CB() / .\u8BF4\u8BDD\u7ED3\u675F() / .\u4FDD\u5B58() / .\u72B6\u6001()`
    );
  }
  /**
   * 逐帧写入。在 asr.ts handleAudio 里 AEC 与门控统计算完之后调用。
   * micPre = AEC 前（重采样后）；ref = 参考窗；res = AEC 后残差（判定链实际输入）。
   */
  frame(micPre, ref, res, stats) {
    if (!this.active) return;
    const t3 = Date.now() - this.startedAt;
    if (t3 > MAX_SECONDS * 1e3) {
      this.mark("auto-stop", `\u5230\u8FBE ${MAX_SECONDS}s \u4E0A\u9650`);
      this.save("maxlen");
      return;
    }
    this.frames.push({
      t: t3,
      rms: round6(stats.rms),
      mic: round6(rmsOf(micPre)),
      ref: round6(ref ? rmsOf(ref) : 0),
      fl: round6(stats.floorRms),
      pk: round6(stats.peakRms),
      dt: stats.doubleTalk ? 1 : 0,
      pt: stats.playingTail ? 1 : 0
    });
    if (this.mode === "full") {
      this.micTrack.push(micPre);
      this.refTrack.push(ref ?? new Float32Array(micPre.length));
      if (res !== micPre) {
        if (!this.resDiffers) {
          this.resDiffers = true;
          this.resTrack.copyPrefixFrom(this.micTrack, 1);
        }
        this.resTrack.push(res);
      } else if (this.resDiffers) {
        this.resTrack.push(res);
      }
    }
    this.refreshBadge();
  }
  /**
   * 检测通道一次往返（A 档埋点）：分离「请求在途慢」与「客户端没排上」。
   * 停顿归因的唯一依据——回报间隔 = 往返耗时 + 客户端等待，此处记的是前者。
   */
  noteDetect(sentAt, rttMs, ok, samples) {
    if (!this.active) return;
    this.detects.push({ t: sentAt - this.startedAt, rtt: rttMs, ok: ok ? 1 : 0, n: samples });
  }
  /** host 下行 isSpeech：盖在最近一帧上。 */
  noteIsSpeech(speech) {
    if (!this.active || speech === void 0) return;
    const last = this.frames[this.frames.length - 1];
    if (last) last.spk = speech ? 1 : 0;
  }
  /** 播放态（裸口径）变化 / 打断触发 / 句子边界等事件。 */
  mark(kind, note) {
    if (!this.active && kind !== "begin") return;
    this.marks.push({ t: Date.now() - this.startedAt, kind, note });
  }
  /** 保存并触发下载。reason 只用于文件名与日志。 */
  save(reason = "manual") {
    if (!this.active) return;
    this.active = false;
    this.unbindKeys();
    this.unmountBadge();
    const durationMs = Date.now() - this.startedAt;
    const payload = {
      schema: "dsh-voice-mode/fixture@1",
      recordedAt: new Date(this.startedAt).toISOString(),
      reason,
      mode: this.mode,
      sampleRate: SAMPLE_RATE,
      durationMs,
      env: this.env,
      frames: this.frames,
      marks: this.marks,
      detects: this.detects
    };
    if (this.mode === "full" && this.micTrack.length > 0) {
      payload.audio = {
        encoding: "int16le-base64",
        mic: this.micTrack.toBase64(),
        ref: this.refTrack.toBase64(),
        ...this.resDiffers ? { res: this.resTrack.toBase64() } : {}
      };
    }
    const name2 = `dshvm-fixture-${new Date(this.startedAt).toISOString().replace(/[:.]/g, "-")}-${reason}.json`;
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name2;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e4);
      console.log(
        `[dsh-voice][rec] \u5DF2\u4FDD\u5B58 ${name2}\uFF1A${this.frames.length} \u5E27 / ${(durationMs / 1e3).toFixed(1)}s / \u6807\u6CE8 ${this.marks.length} \u6761 / \u68C0\u6D4B\u5F80\u8FD4 ${this.detects.length} \u6B21`
      );
    } catch (e) {
      console.warn("[dsh-voice][rec] \u4FDD\u5B58\u5931\u8D25\uFF1A" + redactSecrets(e));
    }
    this.micTrack.clear();
    this.refTrack.clear();
    this.resTrack.clear();
  }
  /** 说话区间标注（键盘与控制台入口共用；重复置同一状态不产生重复标注）。 */
  setUserSpeaking(on) {
    if (!this.active || this.userSpeaking === on) return;
    this.userSpeaking = on;
    this.mark(on ? "user-speech-start" : "user-speech-end");
    console.log(`[dsh-voice][rec] \u6807\u6CE8\uFF1A${on ? "\u5F00\u59CB\u8BF4\u8BDD" : "\u8BF4\u5B8C\u4E86"}`);
    this.refreshBadge();
  }
  // ── 键盘标注 ──
  bindKeys() {
    this.keyHandler = (e) => {
      if (e.key === "F8") {
        e.preventDefault();
        this.setUserSpeaking(!this.userSpeaking);
      } else if (e.key === "F9") {
        e.preventDefault();
        this.save("hotkey");
      }
    };
    window.addEventListener("keydown", this.keyHandler, true);
  }
  unbindKeys() {
    if (this.keyHandler) window.removeEventListener("keydown", this.keyHandler, true);
    this.keyHandler = null;
  }
  // ── 徽标（自包含 DOM，不接 React）──
  mountBadge() {
    try {
      const el = document.createElement("div");
      el.style.cssText = [
        "position:fixed",
        "top:8px",
        "right:8px",
        "z-index:2147483647",
        "padding:6px 10px",
        "border-radius:6px",
        "background:rgba(180,20,20,.92)",
        "color:#fff",
        "font:12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace",
        "pointer-events:none",
        "white-space:pre"
      ].join(";");
      document.body.appendChild(el);
      this.badge = el;
      this.refreshBadge();
    } catch {
    }
  }
  refreshBadge() {
    if (!this.badge) return;
    const s = ((Date.now() - this.startedAt) / 1e3).toFixed(1);
    const last = this.frames[this.frames.length - 1];
    this.badge.textContent = `\u25CF REC ${this.mode}  ${s}s  ${this.frames.length}\u5E27` + (this.userSpeaking ? "  [\u8BF4\u8BDD\u4E2D]" : "") + (last ? `
resid ${last.rms.toFixed(4)}  floor ${last.fl.toFixed(4)}  peak ${last.pk.toFixed(4)}` : "") + "\nF8 \u6807\u6CE8\u8BF4\u8BDD \xB7 F9 \u4FDD\u5B58";
  }
  unmountBadge() {
    try {
      this.badge?.remove();
    } catch {
    }
    this.badge = null;
  }
};
function rmsOf(x) {
  if (x.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}
var round6 = (v) => Math.round(v * 1e6) / 1e6;
var fixtureRecorder = new FixtureRecorder();

// src/asr.ts
var workletBlobUrl = null;
var BACKCHANNEL_WORDS = /* @__PURE__ */ new Set([
  "\u55EF",
  "\u54CE",
  "\u5443",
  "\u54E6",
  "\u5662",
  "\u5BF9",
  "\u597D",
  "\u884C",
  "\u662F",
  "\u55EF\u55EF",
  "\u597D\u597D",
  "so",
  "um",
  "uh",
  "yeah",
  "right",
  "ok"
]);
function normalizeBackchannel(text) {
  return String(text ?? "").replace(/[\s\u3000]+/g, "").toLowerCase().replace(/[，。！？!?；;、,.]/g, "");
}
function matchBackchannel(partial) {
  const p = normalizeBackchannel(partial);
  if (!p || p.length > 4) return false;
  return BACKCHANNEL_WORDS.has(p);
}
var SAMPLE_RATE2 = 16e3;
var SPEECH_RMS = 0.015;
var LEVEL_CEILING = 0.25;
var MAX_SEGMENT_MS = 3e4;
var MIN_SPEECH_MS = 250;
var PRE_PAD_MS = 250;
var PRE_ROLL_MS = 2e3;
var PARTIAL_INTERVAL_MS = 100;
var PARTIAL_MIN_S = 0.4;
var PARTIAL_MAX_S = 30;
var HOLD_SECOND_MAX_BYTES = 3 * 1024 * 1024;
var BUFFER_SIZE = 1024;
var WAKE_CHECK_PAUSE_MS = 300;
var WAKE_CHECK_MIN_SPEECH_MS = 300;
function createAsrEngine(config, sessionId) {
  const wakeWord = (config.wakeWord ?? "").trim().toLowerCase().replace(/[\s\u3000]+/g, "");
  const wakeEnabled = (wakeWord !== "" || !!config.wakeCheck) && config.mode !== "hold";
  let runtimeBargeInMode = config.bargeInMode ?? "auto";
  let state = "idle";
  const stateListeners = /* @__PURE__ */ new Set();
  const errorListeners = /* @__PURE__ */ new Set();
  const emitError = (msg) => {
    for (const fn of errorListeners) {
      try {
        fn(msg);
      } catch {
      }
    }
  };
  const transcriptListeners = /* @__PURE__ */ new Set();
  const partialListeners = /* @__PURE__ */ new Set();
  const previewListeners = /* @__PURE__ */ new Set();
  const noticeListeners = /* @__PURE__ */ new Set();
  const levelListeners = /* @__PURE__ */ new Set();
  const telemetryListeners = /* @__PURE__ */ new Set();
  let utteranceEndAt = null;
  let telemetryRound = 0;
  const emitTelemetry = (stage) => {
    if (stage === "utterance-end") telemetryRound++;
    const ev = { stage, at: Date.now() };
    for (const fn of telemetryListeners) {
      try {
        fn(ev);
      } catch {
      }
    }
  };
  let audioCtx = null;
  let stream = null;
  let micMuted = false;
  let processor = null;
  let workletNode = null;
  let active = false;
  let stopRequested = false;
  let startSeq = 0;
  let inFlush = false;
  let ctxRate = SAMPLE_RATE2;
  let speechActive = false;
  let segment = [];
  let segmentMs = 0;
  let speechMs = 0;
  let silenceMs = 0;
  let prePad = [];
  let holdActive = false;
  let holdTrimmed = false;
  const echo = config.echo;
  let lastPollAt = 0;
  let partialInFlight = false;
  let resetGate = Promise.resolve();
  let hostResetPending = false;
  let segmentEpoch = 0;
  let discardGen = 0;
  let finalizeSeq = 0;
  let nextEmitSeq = 1;
  const pendingFinals = /* @__PURE__ */ new Map();
  let wakeSilenceMs = 0;
  let wakeConsumed = false;
  let wakeChecked = false;
  let wakeMatched = "";
  const wakeStripWord = () => wakeMatched || wakeWord;
  let forcePending = false;
  let uploadedSamples = 0;
  let detectChunks = [];
  let detectSent = 0;
  let detectInFlight = false;
  let detectGeneration = 0;
  const salvageEnabled = config.bargeInSalvage !== false;
  let preRoll = [];
  let preRollMs = 0;
  let preRollStartWall = 0;
  let preRollSeedWall = null;
  let wasPlaying = false;
  let rawPlayingSinceWall = 0;
  let gateQueryScope = false;
  let partialFailStreak = 0;
  let detectFailStreak = 0;
  let salvagedSegment = false;
  let yieldedSegment = false;
  const asrFetch = (input, init) => (config.fetchAsr ?? fetch)(input, init);
  const asrUrl = (final, offset, epoch) => `${location.origin}${config.basePath.replace(/\/+$/, "")}/asr?sessionId=${encodeURIComponent(sessionId)}&final=${final ? 1 : 0}` + (offset !== void 0 ? `&offset=${offset}` : "") + (epoch !== void 0 ? `&epoch=${epoch}` : "") + // 批 7N（ADR-0006）：manual 模式下上传带 &manual=1，host 服务端据此放行（防御性守卫）。
  // handleAudio 入口已先在 manual + !holdActive 时 early return，所以能到这儿的帧必然
  // holdActive=true；带 manual=1 仅是冗余信号（host 拿不到 holdActive 状态）。
  // 批 7O：detect 经探测落 manual 时同样带 manual=1（runtimeBargeInMode 已解析）。
  (runtimeBargeInMode === "manual" ? "&manual=1" : "");
  const setState = (s) => {
    state = s;
    for (const fn of stateListeners) {
      try {
        fn(s);
      } catch {
      }
    }
  };
  const emit = (listeners2, text, meta) => {
    const t3 = text.trim();
    if (!t3) return;
    for (const fn of listeners2) {
      try {
        fn(t3, meta);
      } catch {
      }
    }
  };
  const flushOrderedFinals = () => {
    while (pendingFinals.has(nextEmitSeq)) {
      const item = pendingFinals.get(nextEmitSeq);
      pendingFinals.delete(nextEmitSeq);
      nextEmitSeq++;
      if (item && item.discardGen === discardGen && (active || draining)) emit(transcriptListeners, item.text, item.meta);
    }
  };
  const settleFinal = (seq, item) => {
    pendingFinals.set(seq, item);
    flushOrderedFinals();
    wakeDrainWaiters();
  };
  const resetFailStreaks = () => {
    partialFailStreak = 0;
    detectFailStreak = 0;
  };
  const sliceChunks = (chunks, from2) => {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Float32Array(Math.max(0, total - from2));
    if (out.length === 0) return out;
    let off = 0;
    let acc = 0;
    for (const c of chunks) {
      if (off >= out.length) break;
      const sub = c.subarray(Math.max(0, from2 - acc));
      const n = Math.min(sub.length, out.length - off);
      out.set(sub.subarray(0, n), off);
      off += n;
      acc += c.length;
    }
    return out;
  };
  const sliceSince = (from2) => sliceChunks(segment, from2);
  const deliverIsSpeech = (speech) => {
    gateQueryScope = true;
    try {
      config.onIsSpeech?.(speech);
    } finally {
      gateQueryScope = false;
    }
  };
  const requestPartial = async () => {
    if (partialInFlight || segment.length === 0) return;
    await resetGate;
    if (partialInFlight || segment.length === 0) return;
    const total = segment.reduce((n, c) => n + c.length, 0);
    const seconds = total / SAMPLE_RATE2;
    if (seconds < PARTIAL_MIN_S || seconds > PARTIAL_MAX_S) return;
    const from2 = uploadedSamples;
    if (total - from2 <= 0) return;
    const samples = sliceSince(from2);
    const epoch = segmentEpoch;
    partialInFlight = true;
    try {
      let res = await asrFetch(asrUrl(false, from2, epoch), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: samples.buffer,
        signal: AbortSignal.timeout(5e3)
      });
      if (epoch !== segmentEpoch || !active) return;
      if (res.status === 202) {
        if (state !== "wake") setState("loading-model");
        const retry = await new Promise((resolve2) => {
          setTimeout(async () => {
            if (!active || epoch !== segmentEpoch) {
              resolve2(new Response(null, { status: 410 }));
              return;
            }
            try {
              const r2 = await asrFetch(asrUrl(false, from2, epoch), {
                method: "POST",
                headers: { "content-type": "application/octet-stream" },
                body: samples.buffer,
                signal: AbortSignal.timeout(5e3)
                // I1：重试同样要超时（否则重试挂起仍锁死 partialInFlight）
              });
              resolve2(r2);
            } catch {
              resolve2(new Response(null, { status: 503 }));
            }
          }, 5e3);
        });
        res = retry;
        if (res.status === 202) {
          if (epoch === segmentEpoch && active && state !== "wake") setState("loading-model");
          return;
        }
      }
      if (res.status === 403 && config.onSessionExpired) {
        let expireTimer = null;
        const recovered = await Promise.race([
          config.onSessionExpired(),
          new Promise((resolve2) => {
            expireTimer = setTimeout(() => resolve2(false), 5e3);
          })
        ]).finally(() => {
          if (expireTimer) clearTimeout(expireTimer);
        }).catch(() => false);
        if (recovered && active && epoch === segmentEpoch) {
          uploadedSamples = 0;
          try {
            res = await asrFetch(asrUrl(false, 0, epoch), {
              method: "POST",
              headers: { "content-type": "application/octet-stream" },
              body: sliceSince(0).buffer,
              signal: AbortSignal.timeout(5e3)
              // I1：恢复重发同样要超时（挂起不 reject 会锁死 partialInFlight）
            });
          } catch {
          }
          if (res.status === 202) {
            if (epoch === segmentEpoch && active && state !== "wake") setState("loading-model");
            return;
          }
        }
      }
      if (epoch !== segmentEpoch || !active) return;
      if (!res.ok) {
        if (res.status !== 202 && ++partialFailStreak >= 3) emit(noticeListeners, "partialFail");
        return;
      }
      const out = await res.json();
      if (epoch !== segmentEpoch || !active) return;
      if (state === "wake" && wakeEnabled) {
        uploadedSamples = Math.max(uploadedSamples, from2 + samples.length);
        partialFailStreak = 0;
        emit(partialListeners, out.text ?? "");
        if (matchWakeWord(out.text ?? "", wakeWord)) {
          wakeMatched = "";
          wakeConsumed = true;
          speechActive = true;
          silenceMs = wakeSilenceMs;
          if (active) setState("listening");
        }
        return;
      }
      uploadedSamples = Math.max(uploadedSamples, from2 + samples.length);
      partialFailStreak = 0;
      if (out.isSpeech !== void 0) deliverIsSpeech(out.isSpeech);
      if (epoch !== segmentEpoch || !active) return;
      if (state === "loading-model") setState("speech");
      emit(partialListeners, wakeConsumed ? wakeMatched ? stripWakePhrase(out.text ?? "", wakeMatched) : stripWakePrefix(out.text ?? "", wakeWord) : out.text ?? "");
      if (typeof out.preview === "string" && out.preview) emit(previewListeners, out.preview);
      if (config.backchannelYield !== false && // 默认 true（I10 豁免）；显式 false 时跳过
      speechActive && (config.isPlaying?.() ?? false) && matchBackchannel(out.text ?? "")) {
        yieldedSegment = true;
        config.onBackchannel?.();
      }
      if (out.endpoint && active && speechActive && !holdActive) finalizeSegment();
    } catch {
      if (++partialFailStreak >= 3) emit(noticeListeners, "partialFail");
    } finally {
      partialInFlight = false;
    }
  };
  const requestDetect = async () => {
    if (detectInFlight) return;
    let total = detectChunks.reduce((n, c) => n + c.length, 0);
    const MAX_DETECT_PENDING = 1 * SAMPLE_RATE2;
    if (total - detectSent > MAX_DETECT_PENDING) {
      detectSent = Math.max(0, total - MAX_DETECT_PENDING);
    }
    while (detectChunks.length > 0 && detectSent >= detectChunks[0].length) {
      detectSent -= detectChunks[0].length;
      detectChunks.shift();
    }
    total = detectChunks.reduce((n, c) => n + c.length, 0);
    if (total - detectSent <= 0) return;
    const samples = sliceChunks(detectChunks, detectSent);
    const epoch = segmentEpoch;
    const gen = detectGeneration;
    detectInFlight = true;
    const sentAt = Date.now();
    const reqBodyStartWall = sentAt - samples.length / SAMPLE_RATE2 * 1e3;
    let rttMs = -1;
    try {
      const res = await asrFetch(asrUrl(false, detectSent, epoch) + "&vadOnly=1", {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: samples.buffer,
        signal: AbortSignal.timeout(5e3)
        // 防服务端挂起长期锁死 detectInFlight（Important#2）
      });
      rttMs = Date.now() - sentAt;
      if (epoch !== segmentEpoch || gen !== detectGeneration) return;
      if (!res.ok) {
        rttMs = -1;
        if (++detectFailStreak >= 3) emit(noticeListeners, "detectFail");
        return;
      }
      const out = await res.json();
      if (epoch !== segmentEpoch || gen !== detectGeneration) return;
      const rawNow = config.isPlayingRaw ? config.isPlayingRaw() : config.isPlaying?.() ?? false;
      if (out.isSpeech === true && preRollSeedWall === null && rawNow && reqBodyStartWall >= rawPlayingSinceWall) {
        preRollSeedWall = reqBodyStartWall - 250;
      }
      detectFailStreak = 0;
      detectSent += samples.length;
      while (detectChunks.length > 0 && detectSent >= detectChunks[0].length) {
        detectSent -= detectChunks[0].length;
        detectChunks.shift();
      }
      if (out.isSpeech !== void 0) deliverIsSpeech(out.isSpeech);
    } catch {
      if (++detectFailStreak >= 3) emit(noticeListeners, "detectFail");
    } finally {
      detectInFlight = false;
      if (fixtureRecorder.isActive) {
        fixtureRecorder.noteDetect(sentAt, rttMs < 0 ? Date.now() - sentAt : rttMs, rttMs >= 0, samples.length);
      }
    }
  };
  const resetHostStream = () => {
    const prev = resetGate;
    let release;
    resetGate = new Promise((r) => {
      release = r;
    });
    return (async () => {
      await prev;
      try {
        await asrFetch(`${asrUrl(false)}&reset=1`, { method: "POST", signal: AbortSignal.timeout(5e3) });
      } catch {
      }
      release();
    })();
  };
  const trimPrePad = () => {
    let total = 0;
    let cut = 0;
    for (let i = prePad.length - 1; i >= 0; i--) {
      total += prePad[i].length / SAMPLE_RATE2 * 1e3;
      if (total > PRE_PAD_MS) {
        cut = i + 1;
        break;
      }
    }
    if (cut > 0) prePad = prePad.slice(cut);
  };
  const runWakeCheck = () => {
    if (!config.wakeCheck || wakeChecked || state !== "wake") return;
    wakeChecked = true;
    const max = Math.round((config.wakeWindowMs ?? 2e3) / 1e3 * SAMPLE_RATE2);
    const total = Math.min(max, segment.reduce((n, c) => n + c.length, 0));
    const pcm = new Float32Array(total);
    let off = 0;
    for (const c of segment) {
      if (off >= total) break;
      const part = c.subarray(0, Math.min(c.length, total - off));
      pcm.set(part, off);
      off += part.length;
    }
    const epoch = segmentEpoch;
    void config.wakeCheck(pcm).then(
      (phrase) => {
        if (!phrase || !active || state !== "wake") return;
        if (epoch === segmentEpoch) {
          wakeMatched = phrase;
          wakeConsumed = true;
          speechActive = true;
          silenceMs = wakeSilenceMs;
        }
        setState("listening");
      },
      () => {
      }
    );
  };
  const clearWakeSegment = () => {
    partialFailStreak = 0;
    detectFailStreak = 0;
    segmentEpoch++;
    discardGen++;
    segment = [];
    segmentMs = 0;
    speechMs = 0;
    speechActive = false;
    silenceMs = 0;
    wakeSilenceMs = 0;
    wakeConsumed = false;
    wakeChecked = false;
    wakeMatched = "";
    salvagedSegment = false;
    yieldedSegment = false;
    holdTrimmed = false;
    prePad = [];
    uploadedSamples = 0;
    void resetHostStream();
  };
  const finalizeSegment = (force = false, flushed = false) => {
    if (segment.length === 0) return;
    if (config.isPlaying?.() && !forcePending && !force) return;
    if (utteranceEndAt === null) {
      utteranceEndAt = Date.now();
      emitTelemetry("utterance-end");
    }
    emitTelemetry("endpoint-fired");
    const myRound = telemetryRound;
    const from2 = uploadedSamples;
    const samples = sliceSince(from2);
    const recoverySegment = segment;
    const epochSnapshot = segmentEpoch;
    segmentEpoch++;
    const discardSnapshot = discardGen;
    const mySeq = ++finalizeSeq;
    let settled = false;
    const settle = (item) => {
      if (settled) return;
      settled = true;
      settleFinal(mySeq, item ? { ...item, discardGen: discardSnapshot } : null);
    };
    const canSettle = () => (active || draining) && discardGen === discardSnapshot;
    const meta = flushed ? { force: forcePending, flushed: true } : { force: forcePending };
    const consumedWake = wakeConsumed;
    const consumedWord = wakeStripWord();
    wakeConsumed = false;
    wakeMatched = "";
    const wasSalvaged = salvagedSegment;
    salvagedSegment = false;
    const wasYielded = yieldedSegment;
    yieldedSegment = false;
    const wasHoldTrimmed = holdTrimmed;
    holdTrimmed = false;
    forcePending = false;
    speechMs = 0;
    uploadedSamples = 0;
    segment = [];
    speechActive = false;
    silenceMs = 0;
    segmentMs = 0;
    prePad = [];
    utteranceEndAt = null;
    setState("transcribing");
    void (async () => {
      if (hostResetPending) {
        hostResetPending = false;
        await resetGate;
      }
      emitTelemetry("submitted");
      const MAX_FINAL_ATTEMPTS = 3;
      const restoreState = () => setState(active ? speechActive || holdActive ? "speech" : wakeEnabled ? "wake" : "listening" : "idle");
      for (let attempt = 0; attempt < MAX_FINAL_ATTEMPTS; attempt++) {
        if (attempt > 0) {
          if (!canSettle()) {
            settle(null);
            return;
          }
          await new Promise((r) => setTimeout(r, 500 * attempt));
          if (!canSettle()) {
            settle(null);
            return;
          }
        }
        const useFull = attempt > 0;
        const off = useFull ? 0 : from2;
        const body = useFull ? sliceChunks(recoverySegment, 0).buffer : samples.buffer;
        let res;
        try {
          res = await asrFetch(asrUrl(true, off, epochSnapshot), {
            signal: AbortSignal.timeout(25e3),
            // Issue #15 批 4：对齐 host SenseVoice race 上限 20s（asr-host.ts:598-606）——原 10s 必触发一次空转重试
            method: "POST",
            headers: { "content-type": "application/octet-stream" },
            body
          });
        } catch {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize fetch failed (retries exhausted)");
          continue;
        }
        if (!canSettle()) {
          settle(null);
          return;
        }
        if (res.status === 202) {
          if (state !== "wake") setState("loading-model");
          res = await new Promise((resolve2) => {
            setTimeout(async () => {
              if (!canSettle()) {
                resolve2(new Response(null, { status: 410 }));
                return;
              }
              try {
                resolve2(
                  await asrFetch(asrUrl(true, off, epochSnapshot), {
                    signal: AbortSignal.timeout(25e3),
                    // Issue #15 批 4：对齐 host SenseVoice race 上限 20s（asr-host.ts:598-606）——原 10s 必触发一次空转重试
                    method: "POST",
                    headers: { "content-type": "application/octet-stream" },
                    body
                  })
                );
              } catch {
                resolve2(new Response(null, { status: 503 }));
              }
            }, 5e3);
          });
          if (!canSettle()) {
            settle(null);
            return;
          }
        }
        if (res.status === 413) {
          console.warn("[dsh-voice-mode] finalize payload too large (413): utterance exceeded the per-request limit");
          if (canSettle()) {
            emit(noticeListeners, "utteranceTooLong");
            restoreState();
          }
          settle(null);
          return;
        }
        if (res.status === 202) {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize model-load timeout (retries exhausted)");
          continue;
        }
        if (res.status === 403 && config.onSessionExpired) {
          let expireTimer = null;
          const recovered = await Promise.race([
            config.onSessionExpired(),
            new Promise((resolve2) => {
              expireTimer = setTimeout(() => resolve2(false), 5e3);
            })
          ]).finally(() => {
            if (expireTimer) clearTimeout(expireTimer);
          }).catch(() => false);
          if (recovered && canSettle()) {
            try {
              res = await asrFetch(asrUrl(true, 0, epochSnapshot), {
                signal: AbortSignal.timeout(25e3),
                // Issue #15 批 4：对齐 host SenseVoice race 上限 20s（asr-host.ts:598-606）——原 10s 必触发一次空转重试
                method: "POST",
                headers: { "content-type": "application/octet-stream" },
                body: sliceChunks(recoverySegment, 0).buffer
              });
            } catch {
            }
          }
          if (!canSettle()) {
            settle(null);
            return;
          }
          if (res.status === 413) {
            console.warn("[dsh-voice-mode] finalize payload too large (413): utterance exceeded the per-request limit");
            emit(noticeListeners, "utteranceTooLong");
            restoreState();
            settle(null);
            return;
          }
          if (res.status === 202) {
            if (state !== "wake") setState("loading-model");
            if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize model-load timeout (retries exhausted)");
            continue;
          }
        }
        if (!res.ok) {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize 5xx (retries exhausted)");
          continue;
        }
        let out;
        try {
          out = await res.json();
        } catch {
          if (attempt === MAX_FINAL_ATTEMPTS - 1) console.warn("[dsh-voice-mode] finalize response is not JSON (retries exhausted)");
          continue;
        }
        if (!canSettle()) {
          settle(null);
          return;
        }
        if (myRound === telemetryRound) emitTelemetry("final-ready");
        resetFailStreaks();
        restoreState();
        const rawText = out.text ?? "";
        const finalText = consumedWake ? consumedWord !== wakeWord ? stripWakePhrase(rawText, consumedWord) : stripWakePrefix(rawText, wakeWord) : rawText;
        if (finalText) {
          if ((wasSalvaged || wasYielded) && matchBackchannel(finalText)) {
            emit(noticeListeners, "backchannelDropped");
            if (active && wakeEnabled && !speechActive && !holdActive) setState("listening");
            settle(null);
            return;
          }
          if (wasHoldTrimmed) emit(noticeListeners, "holdTrimmedNotice");
          settle({ text: finalText, meta });
        } else {
          settle(null);
          if (consumedWake && active && !speechActive && !holdActive) {
            setState("listening");
          }
        }
        return;
      }
      settle(null);
      if (active && discardGen === discardSnapshot) {
        restoreState();
        emitError("recognitionFail");
      }
    })().catch((err) => {
      const detail = err instanceof Error ? err.stack ?? err.message : String(err);
      console.warn(`[dsh-voice-mode] finalize unexpected error (seq=${mySeq}, settled as no-emit): ${redactSecrets(detail)}`);
      settle(null);
    });
  };
  let latestResidualRms = 0;
  let echoFloorRms = 0;
  let echoPeak = 0;
  const handleAudio = (raw) => {
    if (!active || inFlush) return;
    if (micMuted) {
      for (const fn of levelListeners) fn(0);
      return;
    }
    const playingNow = config.isPlaying?.() ?? false;
    if (runtimeBargeInMode === "manual" && !holdActive && playingNow) {
      if (state === "wake" && segment.length > 0) clearWakeSegment();
      else if (speechActive) finalizeSegment(true);
      prePad = [];
      return;
    }
    let data = ctxRate !== SAMPLE_RATE2 ? resampleLinear(raw, ctxRate, SAMPLE_RATE2) : raw;
    if (data.length === 0) return;
    const recMicPre = data;
    let recRef = null;
    if (echo) {
      const ref = echo.windowAt(performance.now(), data.length);
      recRef = ref;
      data = echo.process(data, ref);
    }
    let sum = 0;
    let nonFinite = 0;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      if (Number.isFinite(v)) sum += v * v;
      else nonFinite++;
    }
    let rms = Math.sqrt(sum / data.length);
    if (nonFinite > 0) {
      const clean2 = new Float32Array(data);
      for (let i = 0; i < clean2.length; i++) if (!Number.isFinite(clean2[i])) clean2[i] = 0;
      data = clean2;
      if (!Number.isFinite(rms)) rms = 0;
    }
    const frameValid = nonFinite === 0;
    const durationMs = data.length / SAMPLE_RATE2 * 1e3;
    for (const fn of levelListeners) {
      try {
        fn(Math.min(1, rms / LEVEL_CEILING));
      } catch {
      }
    }
    const rawNow = config.isPlayingRaw ? config.isPlayingRaw() : playingNow;
    const gateRatio = Math.pow(10, (config.echoGateDb ?? 6) / 20);
    const peakDecay = Math.pow(0.9, durationMs / 64);
    const floorAlpha = 1 - Math.pow(0.98, durationMs / 64);
    if (!Number.isFinite(echoFloorRms)) echoFloorRms = 0;
    if (!Number.isFinite(echoPeak)) echoPeak = 0;
    if (playingNow && frameValid) {
      latestResidualRms = rms;
      echoPeak = Math.max(echoPeak * peakDecay, rms);
    }
    const doubleTalk = playingNow && echoFloorRms > 0 && rms > echoFloorRms * gateRatio;
    if (playingNow) {
      if (frameValid) {
        if (echoFloorRms === 0) echoFloorRms = rms;
        else if (!doubleTalk) echoFloorRms = echoFloorRms * (1 - floorAlpha) + rms * floorAlpha;
      }
    } else {
      echoPeak = 0;
    }
    if (echo) {
      echo.setFrozen(doubleTalk);
    }
    if (fixtureRecorder.isActive) {
      fixtureRecorder.frame(recMicPre, recRef, data, {
        rms,
        floorRms: echoFloorRms,
        peakRms: echoPeak,
        doubleTalk,
        playingTail: playingNow
      });
    }
    if (playingNow && !holdActive && config.mode !== "hold") {
      detectChunks.push(data);
      if (salvageEnabled && rawNow) {
        if (preRoll.length === 0) preRollStartWall = Date.now();
        preRoll.push(data);
        preRollMs += durationMs;
        while (preRollMs > PRE_ROLL_MS && preRoll.length > 1) {
          const dropped = preRoll.shift();
          const droppedMs = dropped.length / SAMPLE_RATE2 * 1e3;
          preRollMs -= droppedMs;
          preRollStartWall += droppedMs;
        }
      }
    }
    if (rawNow !== wasPlaying) {
      wasPlaying = rawNow;
      if (rawNow) rawPlayingSinceWall = Date.now() - durationMs;
      preRollSeedWall = null;
      preRoll = [];
      preRollMs = 0;
      preRollStartWall = 0;
    }
    if (holdActive) {
      if (!speechActive) {
        speechActive = true;
        if (state !== "speech") setState("speech");
      }
      segmentMs += durationMs;
      silenceMs = 0;
      segment.push(data);
      let bytes = segment.reduce((n, c) => n + c.byteLength, 0);
      let trimmed = false;
      while (bytes > HOLD_SECOND_MAX_BYTES && segment.length > 1) {
        bytes -= segment[0].byteLength;
        segment.shift();
        trimmed = true;
      }
      if (trimmed) {
        holdTrimmed = true;
        if (uploadedSamples > 0) {
          uploadedSamples = 0;
          segmentEpoch++;
          hostResetPending = true;
          void resetHostStream();
        }
      }
      if (segmentMs > MAX_SEGMENT_MS) finalizeSegment();
    } else if (config.mode === "hold") {
    } else if (state === "wake") {
      if (config.isPlaying?.()) {
        if (segment.length > 0) clearWakeSegment();
        prePad = [];
      } else if (rms > SPEECH_RMS) {
        if (segment.length === 0) {
          for (const p of prePad) segment.push(p);
        }
        prePad = [];
        segmentMs += durationMs;
        speechMs += durationMs;
        segment.push(data);
        wakeSilenceMs = 0;
        if (segmentMs >= (config.wakeWindowMs ?? 2e3)) runWakeCheck();
        if (segmentMs > MAX_SEGMENT_MS) clearWakeSegment();
      } else if (segment.length > 0) {
        segmentMs += durationMs;
        segment.push(data);
        wakeSilenceMs += durationMs;
        if (wakeSilenceMs >= WAKE_CHECK_PAUSE_MS && speechMs >= WAKE_CHECK_MIN_SPEECH_MS) runWakeCheck();
        if (wakeSilenceMs >= config.silenceMs) clearWakeSegment();
      } else {
        prePad.push(data);
        trimPrePad();
      }
    } else if (rms > SPEECH_RMS) {
      if (config.isPlaying?.()) {
        if (speechActive) finalizeSegment(true);
      } else {
        if (!speechActive) {
          speechActive = true;
          detectChunks = [];
          detectSent = 0;
          detectGeneration++;
          utteranceEndAt = null;
          setState("speech");
          for (const p of prePad) segment.push(p);
          prePad = [];
        }
        speechMs += durationMs;
        segmentMs += durationMs;
        silenceMs = 0;
        segment.push(data);
        if (segmentMs > MAX_SEGMENT_MS) finalizeSegment();
      }
    } else if (speechActive && config.isPlaying?.()) {
      finalizeSegment(true);
    } else if (speechActive) {
      if (utteranceEndAt === null) {
        utteranceEndAt = Date.now();
        emitTelemetry("utterance-end");
      }
      segmentMs += durationMs;
      silenceMs += durationMs;
      segment.push(data);
      if (silenceMs > config.silenceMs) {
        if (speechMs >= MIN_SPEECH_MS) {
          finalizeSegment();
        } else {
          segmentEpoch++;
          discardGen++;
          segment = [];
          speechActive = false;
          salvagedSegment = false;
          yieldedSegment = false;
          resetFailStreaks();
          speechMs = 0;
          silenceMs = 0;
          segmentMs = 0;
          prePad = [];
          utteranceEndAt = null;
          uploadedSamples = 0;
          void resetHostStream();
          setState("listening");
        }
      }
    } else {
      prePad.push(data);
      trimPrePad();
    }
    const nowMs = Date.now();
    if (nowMs - lastPollAt >= PARTIAL_INTERVAL_MS) {
      if (playingNow && !speechActive && !holdActive) {
        if (!detectInFlight) {
          lastPollAt = nowMs;
          void requestDetect();
        }
      } else if (speechActive || holdActive || state === "wake") {
        if (!partialInFlight) {
          lastPollAt = nowMs;
          void requestPartial();
        }
      }
    }
  };
  const abandonStart = async (myStream, myCtx) => {
    try {
      myStream.getTracks().forEach((t3) => {
        t3.onended = null;
        t3.stop();
      });
    } catch {
    }
    if (stream === myStream) stream = null;
    if (!myCtx) return;
    try {
      await myCtx.close();
    } catch {
    }
    if (audioCtx === myCtx) audioCtx = null;
  };
  const startRecorder = async () => {
    const owned = {};
    try {
      await startRecorderInner(owned);
    } catch (error) {
      if (owned.stream) await abandonStart(owned.stream, owned.ctx ?? null);
      throw error;
    }
  };
  const startRecorderInner = async (owned) => {
    const mySeq = startSeq;
    const myStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        // L0（研究核实）：AGC/NS 是时变非线性，放在 AEC 前破坏线性回声路径假设——
        // WebRTC GainController2 与 Speex 均把增益放 AEC 之后。禁用后原生 AEC 与
        // 自研 AEC 的输入才线性，回声消得净；AGC 放大近端语音由「残差地板门控」
        // 的归一化语义替代，不需要采集端增益。
        noiseSuppression: false,
        autoGainControl: false
      }
    });
    owned.stream = myStream;
    if (stopRequested || mySeq !== startSeq) {
      myStream.getTracks().forEach((t3) => t3.stop());
      return;
    }
    stream = myStream;
    if (micMuted) for (const t3 of stream.getAudioTracks()) t3.enabled = false;
    const primaryTrack = stream.getAudioTracks()[0];
    if (primaryTrack) {
      primaryTrack.onended = () => {
        if (stream !== myStream || !active) return;
        active = false;
        emitError("micUnavailable");
        void stopRecorder().then(() => setState("idle"));
      };
    }
    const aecOn = primaryTrack?.getSettings().echoCancellation === true;
    if (!aecOn) {
      console.warn("[dsh-voice-mode] native browser echoCancellation is not in effect (speakers may self-interrupt); use headphones or manual barge-in");
    }
    if (config.bargeInMode === "detect") {
      runtimeBargeInMode = aecOn ? "auto" : "manual";
    }
    config.onAecState?.(aecOn);
    const AC = window.AudioContext ?? window.webkitAudioContext;
    const myCtx = new AC({ sampleRate: SAMPLE_RATE2 });
    owned.ctx = myCtx;
    audioCtx = myCtx;
    try {
      const resumeP = audioCtx.resume?.();
      if (resumeP) {
        let resumeTimer = null;
        await Promise.race([
          resumeP,
          new Promise((resolve2) => {
            resumeTimer = setTimeout(resolve2, 3500);
          })
        ]).finally(() => {
          if (resumeTimer) clearTimeout(resumeTimer);
        });
      }
    } catch {
    }
    if (stopRequested || mySeq !== startSeq) {
      await abandonStart(myStream, myCtx);
      return;
    }
    ctxRate = audioCtx.sampleRate;
    const source = audioCtx.createMediaStreamSource(stream);
    if (audioCtx.audioWorklet) {
      let myWorkletNode = null;
      try {
        if (!workletBlobUrl) {
          workletBlobUrl = URL.createObjectURL(new Blob(['"use strict";\n(() => {\n  // src/resample.ts\n  function resampleLinear(src, srcRate, dstRate) {\n    if (srcRate === dstRate) return src;\n    if (src.length === 0) return src;\n    const ratio = srcRate / dstRate;\n    const outLen = Math.max(1, Math.floor(src.length / ratio));\n    const out = new Float32Array(outLen);\n    for (let i = 0; i < outLen; i++) {\n      const pos = i * ratio;\n      const i0 = Math.floor(pos);\n      const i1 = Math.min(i0 + 1, src.length - 1);\n      const frac = pos - i0;\n      out[i] = src[i0] + (src[i1] - src[i0]) * frac;\n    }\n    return out;\n  }\n\n  // src/audio-worklet.ts\n  var TARGET_RATE = 16e3;\n  var CHUNK = 1024;\n  var RATIO = sampleRate / TARGET_RATE;\n  var NEED = Math.ceil(CHUNK * RATIO);\n  var VoiceCaptureProcessor = class extends AudioWorkletProcessor {\n    acc = new Float32Array(0);\n    accLen = 0;\n    process(inputs) {\n      const ch = inputs[0]?.[0];\n      if (ch && ch.length > 0) this.push(ch);\n      this.drain();\n      return true;\n    }\n    push(ch) {\n      if (this.accLen + ch.length > this.acc.length) {\n        let cap = this.acc.length > 0 ? this.acc.length : NEED * 2;\n        while (cap < this.accLen + ch.length) cap *= 2;\n        const next = new Float32Array(cap);\n        next.set(this.acc.subarray(0, this.accLen));\n        this.acc = next;\n      }\n      this.acc.set(ch, this.accLen);\n      this.accLen += ch.length;\n    }\n    drain() {\n      while (this.accLen >= NEED) {\n        const src = sampleRate === TARGET_RATE ? this.acc.subarray(0, CHUNK) : resampleLinear(this.acc.subarray(0, NEED), sampleRate, TARGET_RATE);\n        const chunk = new Float32Array(CHUNK);\n        chunk.set(src.length >= CHUNK ? src.subarray(0, CHUNK) : src);\n        this.port.postMessage(chunk, [chunk.buffer]);\n        this.acc.copyWithin(0, NEED, this.accLen);\n        this.accLen -= NEED;\n      }\n    }\n  };\n  registerProcessor("voice-capture", VoiceCaptureProcessor);\n})();\n'], { type: "text/javascript" }));
        }
        await audioCtx.audioWorklet.addModule(workletBlobUrl);
        if (stopRequested || mySeq !== startSeq) {
          await abandonStart(myStream, myCtx);
          return;
        }
        myWorkletNode = new AudioWorkletNode(audioCtx, "voice-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
        myWorkletNode.port.onmessage = (e) => {
          handleAudio(e.data);
        };
        source.connect(myWorkletNode);
        myWorkletNode.connect(audioCtx.destination);
        workletNode = myWorkletNode;
        ctxRate = SAMPLE_RATE2;
        active = true;
        return;
      } catch {
        try {
          myWorkletNode?.disconnect();
        } catch {
        }
        if (stopRequested || mySeq !== startSeq) {
          await abandonStart(myStream, myCtx);
          return;
        }
      }
    }
    processor = audioCtx.createScriptProcessor(BUFFER_SIZE, 1, 1);
    processor.onaudioprocess = (e) => {
      handleAudio(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
    source.connect(processor);
    processor.connect(audioCtx.destination);
    active = true;
  };
  const stopRecorder = async () => {
    const myCtx = audioCtx;
    inFlush = true;
    segmentEpoch++;
    discardGen++;
    forcePending = false;
    holdActive = false;
    holdTrimmed = false;
    segment = [];
    speechActive = false;
    silenceMs = 0;
    segmentMs = 0;
    speechMs = 0;
    wakeSilenceMs = 0;
    wakeConsumed = false;
    yieldedSegment = false;
    uploadedSamples = 0;
    prePad = [];
    detectChunks = [];
    detectSent = 0;
    detectGeneration++;
    preRoll = [];
    preRollMs = 0;
    preRollStartWall = 0;
    preRollSeedWall = null;
    wasPlaying = false;
    salvagedSegment = false;
    utteranceEndAt = null;
    try {
      processor?.disconnect();
    } catch {
    }
    processor = null;
    try {
      workletNode?.disconnect();
    } catch {
    }
    workletNode = null;
    try {
      stream?.getTracks().forEach((t3) => {
        t3.onended = null;
        t3.stop();
      });
    } catch {
    }
    stream = null;
    try {
      await myCtx?.close();
    } catch {
    }
    if (audioCtx === myCtx) {
      audioCtx = null;
      ctxRate = SAMPLE_RATE2;
    }
    inFlush = false;
  };
  let draining = false;
  let drainWaiters = [];
  const wakeDrainWaiters = () => {
    if (drainWaiters.length === 0) return;
    const list = drainWaiters;
    drainWaiters = [];
    for (const fn of list) fn();
  };
  return {
    get state() {
      return state;
    },
    get holding() {
      return holdActive;
    },
    /** A2.5 回声门控：当前残差是否明显高于回声地板（marginDb 默认 6dB）——判用户人声而非回声。
     *  Issue #15 R15-5：本方法是客户端回声门控的**唯一询问点**——客户端在「本次检测达到
     *  打断确认帧数」的瞬间问本方法，答 false 即「放弃本次检测（判为回声，不打断）」。
     *  引擎据此作废抢救种子：被拒检测的窗口不得成为下次真打断的锚点（种子陈旧会被
     *  Math.max 钳到环起点 → 整环 2s AI 音频并入用户消息）。作用域限定见 gateQueryScope。 */
    aboveEchoFloor(marginDb = 6) {
      const pass = echoFloorRms > 0 && echoPeak > echoFloorRms * Math.pow(10, marginDb / 20);
      if (!pass && gateQueryScope) preRollSeedWall = null;
      return pass;
    },
    /** 作废抢救种子（客户端放弃本次检测时调用——语义见 AsrEngine.invalidateSalvageSeed）。
     *  Issue #15 R15-5：补「从未问过门控」的放弃路径（确认帧数未达门槛 / 迟滞衰减归零）：
     *  这类检测不会触发上面的门控询问点，引擎只能由客户端显式告知。 */
    invalidateSalvageSeed() {
      preRollSeedWall = null;
    },
    echoLevels() {
      return { floorRms: echoFloorRms, residualRms: latestResidualRms, peakRms: echoPeak };
    },
    async start() {
      if (active) return;
      draining = false;
      wakeDrainWaiters();
      stopRequested = false;
      startSeq++;
      const myStartSeq = startSeq;
      segmentEpoch++;
      discardGen++;
      partialFailStreak = 0;
      detectFailStreak = 0;
      lastPollAt = 0;
      holdActive = false;
      holdTrimmed = false;
      detectChunks = [];
      detectSent = 0;
      detectGeneration++;
      preRoll = [];
      preRollMs = 0;
      preRollStartWall = 0;
      preRollSeedWall = null;
      wasPlaying = false;
      salvagedSegment = false;
      yieldedSegment = false;
      latestResidualRms = 0;
      echoFloorRms = 0;
      echoPeak = 0;
      setState(wakeEnabled ? "wake" : "listening");
      try {
        await startRecorder();
      } catch (error) {
        if (startSeq === myStartSeq) setState("idle");
        throw error;
      }
    },
    async stop() {
      stopRequested = true;
      draining = false;
      wakeDrainWaiters();
      startSeq++;
      const myStopSeq = startSeq;
      const wasActive = active;
      active = false;
      if (!wasActive && !stream && !audioCtx) {
        setState("idle");
        return;
      }
      await stopRecorder();
      if (startSeq === myStopSeq) setState("idle");
    },
    async flushAndStop(timeoutMs = 3e3) {
      stopRequested = true;
      inFlush = true;
      const myFlushCtx = audioCtx;
      try {
        processor?.disconnect();
      } catch {
      }
      processor = null;
      try {
        workletNode?.disconnect();
      } catch {
      }
      workletNode = null;
      try {
        stream?.getTracks().forEach((t3) => {
          t3.onended = null;
          t3.stop();
        });
      } catch {
      }
      stream = null;
      void myFlushCtx?.close().catch(() => {
      });
      if (audioCtx === myFlushCtx) {
        audioCtx = null;
        ctxRate = SAMPLE_RATE2;
      }
      const wasActive = active;
      if (wasActive) {
        if (holdActive) {
          holdActive = false;
          if (segment.length > 0 && segmentMs >= MIN_SPEECH_MS) {
            lastPollAt = 0;
            finalizeSegment(true, true);
          }
        } else if (speechActive && state !== "wake" && speechMs >= MIN_SPEECH_MS && !config.isPlaying?.()) {
          lastPollAt = 0;
          finalizeSegment(false, true);
        }
      }
      const targetSeq = finalizeSeq;
      const hasPendingFinal = wasActive && nextEmitSeq <= targetSeq;
      startSeq++;
      const myStopSeq = startSeq;
      active = false;
      if (!wasActive && !hasPendingFinal) {
        inFlush = false;
        setState("idle");
        return false;
      }
      if (hasPendingFinal && timeoutMs > 0) {
        draining = true;
        setState("transcribing");
        await new Promise((resolve2) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve2();
          };
          const check = () => {
            if (nextEmitSeq > targetSeq || !draining || startSeq !== myStopSeq) finish();
            else drainWaiters.push(check);
          };
          const timer = setTimeout(finish, timeoutMs);
          timer?.unref?.();
          drainWaiters.push(check);
          check();
        });
        draining = false;
      }
      if (startSeq === myStopSeq) {
        await stopRecorder();
        if (startSeq === myStopSeq) setState("idle");
      }
      return hasPendingFinal;
    },
    forceSend() {
      if (speechActive && speechMs >= MIN_SPEECH_MS) {
        forcePending = true;
        lastPollAt = 0;
        finalizeSegment();
      }
    },
    beginHeld() {
      if (!active || holdActive) return;
      holdActive = true;
      holdTrimmed = false;
      segmentEpoch++;
      discardGen++;
      wakeConsumed = false;
      salvagedSegment = false;
      yieldedSegment = false;
      resetFailStreaks();
      utteranceEndAt = null;
      segment = [];
      segmentMs = 0;
      speechMs = 0;
      silenceMs = 0;
      prePad = [];
      uploadedSamples = 0;
      detectChunks = [];
      detectSent = 0;
      detectGeneration++;
      speechActive = true;
      lastPollAt = 0;
      setState("speech");
    },
    get micMuted() {
      return micMuted;
    },
    setMicMuted(muted) {
      if (micMuted === muted) return;
      micMuted = muted;
      for (const t3 of stream?.getAudioTracks() ?? []) t3.enabled = !muted;
      if (muted) void this.discardSegment();
    },
    discardSegment() {
      segmentEpoch++;
      const myEpoch = segmentEpoch;
      discardGen++;
      holdTrimmed = false;
      partialFailStreak = 0;
      detectFailStreak = 0;
      segment = [];
      segmentMs = 0;
      speechMs = 0;
      silenceMs = 0;
      wakeSilenceMs = 0;
      wakeConsumed = false;
      salvagedSegment = false;
      yieldedSegment = false;
      speechActive = false;
      prePad = [];
      uploadedSamples = 0;
      detectChunks = [];
      detectSent = 0;
      detectGeneration++;
      utteranceEndAt = null;
      forcePending = false;
      lastPollAt = 0;
      let salvaged = false;
      if (salvageEnabled && preRoll.length > 0) {
        const seedFromWall = Math.max(preRollSeedWall ?? preRollStartWall, preRollStartWall);
        let acc = 0;
        let i = 0;
        for (; i < preRoll.length; i++) {
          const frameMs = preRoll[i].length / SAMPLE_RATE2 * 1e3;
          if (preRollStartWall + acc + frameMs > seedFromWall) break;
          acc += frameMs;
        }
        const seeded = preRoll.slice(i);
        const seededMs = seeded.reduce((n, c) => n + c.length / SAMPLE_RATE2 * 1e3, 0);
        if (seeded.length > 0 && seededMs > 0) {
          for (const c of seeded) segment.push(c);
          segmentMs = seededMs;
          speechMs = seededMs;
          silenceMs = 0;
          speechActive = true;
          uploadedSamples = 0;
          salvagedSegment = true;
          salvaged = true;
          if (wakeEnabled) wakeConsumed = true;
        }
      }
      preRoll = [];
      preRollMs = 0;
      preRollStartWall = 0;
      preRollSeedWall = null;
      if (salvaged && active) setState("speech");
      return resetHostStream().then(() => {
        if (active && !salvaged && segmentEpoch === myEpoch && !speechActive && !holdActive) {
          setState(wakeEnabled ? "wake" : "listening");
        }
      });
    },
    endHeld(cancel = false) {
      if (!active || !holdActive) return;
      holdActive = false;
      if (cancel) {
        segmentEpoch++;
        discardGen++;
        holdTrimmed = false;
        segment = [];
        uploadedSamples = 0;
        salvagedSegment = false;
        yieldedSegment = false;
        resetFailStreaks();
        segmentMs = 0;
        silenceMs = 0;
        prePad = [];
        speechActive = false;
        utteranceEndAt = null;
        forcePending = false;
        setState(wakeEnabled ? "wake" : "listening");
        return;
      }
      if (segment.length > 0) {
        forcePending = true;
        lastPollAt = 0;
        finalizeSegment();
      } else {
        forcePending = false;
        speechActive = false;
        setState(wakeEnabled ? "wake" : "listening");
      }
    },
    onSegment(fn) {
      transcriptListeners.add(fn);
      return () => {
        transcriptListeners.delete(fn);
      };
    },
    onNotice(fn) {
      noticeListeners.add(fn);
      return () => {
        noticeListeners.delete(fn);
      };
    },
    onError(fn) {
      errorListeners.add(fn);
      return () => {
        errorListeners.delete(fn);
      };
    },
    onPartial(fn) {
      partialListeners.add(fn);
      return () => {
        partialListeners.delete(fn);
      };
    },
    onPreview(fn) {
      previewListeners.add(fn);
      return () => {
        previewListeners.delete(fn);
      };
    },
    onState(fn) {
      stateListeners.add(fn);
      fn(state);
      return () => {
        stateListeners.delete(fn);
      };
    },
    onLevel(fn) {
      levelListeners.add(fn);
      return () => {
        levelListeners.delete(fn);
      };
    },
    onTelemetry(fn) {
      telemetryListeners.add(fn);
      return () => {
        telemetryListeners.delete(fn);
      };
    }
  };
}

// src/device-profile.ts
var HEADSET_RE = /\b(head ?set|head ?phones?|ear ?phones?|ear ?buds?|airpods|buds\d*|hands-?free|bluetooth|bt|jabra|plantronics|poly|sennheiser|bose|beats|sony wh|wh-\d|wf-\d|hyperx|steelseries|corsair|logitech h\d+|usb headset)\b/i;
var SPEAKER_RE = /\b(speakers?|speakerphone|loudspeaker|built-?in|internal|realtek|macbook|laptop|monitor|hdmi|displayport|display audio|tv)\b/i;
var MOBILE_UA_RE = /\b(Android|iPhone|iPad|iPod|Mobile|Mobi)\b/;
function classifyDevice(input) {
  const ua = input.userAgent ?? "";
  const form = input.uaMobile === true || MOBILE_UA_RE.test(ua) && !/\bElectron\//.test(ua) ? "mobile" : "desktop";
  const out = (input.outputLabel ?? "").trim();
  const inp = (input.inputLabel ?? "").trim();
  if (out && HEADSET_RE.test(out)) return { form, route: "headset", basis: out };
  if (out && SPEAKER_RE.test(out)) return { form, route: "speaker", basis: out };
  if (inp && HEADSET_RE.test(inp)) return { form, route: "headset", basis: inp };
  if (inp && SPEAKER_RE.test(inp)) return { form, route: "speaker", basis: inp };
  return { form, route: "unknown", basis: "" };
}
var BARGE_IN_FLOORS = {
  speaker: { echoGateDb: 8, confirmFrames: 3 },
  mobile: { echoGateDb: 9, confirmFrames: 4 }
};
function bargeInFloors(p) {
  if (p.route === "headset") return { echoGateDb: 0, confirmFrames: 0 };
  if (p.form === "mobile") return { ...BARGE_IN_FLOORS.mobile };
  if (p.route === "speaker") return { ...BARGE_IN_FLOORS.speaker };
  return { echoGateDb: 0, confirmFrames: 0 };
}
function applyBargeInFloors(user, floors) {
  return {
    echoGateDb: Math.min(12, Math.max(user.echoGateDb, floors.echoGateDb)),
    confirmFrames: Math.max(user.confirmFrames, floors.confirmFrames)
  };
}
function deviceHintKey(p) {
  if (p.route === "headset") return "deviceHintHeadset";
  if (p.form === "mobile") return "deviceHintMobile";
  if (p.route === "speaker") return "deviceHintSpeaker";
  return null;
}
function pickDefault(devices, kind) {
  const of = devices.filter((d) => d.kind === kind);
  const def = of.find((d) => d.deviceId === "default") ?? of.find((d) => d.label);
  return def?.label ?? "";
}
async function detectDeviceProfile(nav, timeoutMs = 300) {
  const base = { userAgent: nav?.userAgent ?? "", uaMobile: nav?.userAgentData?.mobile };
  const enumerate = nav?.mediaDevices?.enumerateDevices;
  if (typeof enumerate !== "function") return classifyDevice(base);
  try {
    const devices = await Promise.race([
      enumerate.call(nav.mediaDevices),
      new Promise((resolve2) => setTimeout(() => resolve2(null), timeoutMs))
    ]);
    if (!Array.isArray(devices)) return classifyDevice(base);
    return classifyDevice({ ...base, inputLabel: pickDefault(devices, "audioinput"), outputLabel: pickDefault(devices, "audiooutput") });
  } catch {
    return classifyDevice(base);
  }
}
var DEVICE_TUNING_DEFAULTS = Object.freeze({ enabled: "auto" });

// src/aec.ts
var DEFAULT_FILTER_LENGTH = 256;
var DEFAULT_DELAY = 64;
var DEFAULT_STEP = 0.1;
var DEFAULT_EPSILON = 1e-6;
var MIN_REF_NORM = 1e-6;
var NlmsAec = class {
  w;
  xBuf;
  filterLength;
  delay;
  mu;
  eps;
  /** 参考历史环形游标。 */
  cursor = 0;
  /** 已缓冲参考样本数（预热期）。 */
  filled = 0;
  /** A2.5 双讲冻结：用户说话时暂停权重更新，防滤波器被用户语音带偏。 */
  frozen = false;
  constructor(options = {}) {
    this.filterLength = options.filterLength ?? DEFAULT_FILTER_LENGTH;
    this.delay = options.delay ?? DEFAULT_DELAY;
    this.mu = options.step ?? DEFAULT_STEP;
    this.eps = options.epsilon ?? DEFAULT_EPSILON;
    this.w = new Float32Array(this.filterLength);
    this.xBuf = new Float32Array(this.delay + this.filterLength);
  }
  /** A2.5 双讲冻结：true 时暂停权重更新（回声相减照常，仅停止自适应）。 */
  setFrozen(frozen) {
    this.frozen = frozen;
  }
  /**
   * 送入下一块麦克风/参考；返回去回声后的麦克风样本（与输入等长）。
   * 参考可比麦克风块短（如静音填充）——不足部分补零。
   */
  process(mic, ref) {
    const n = mic.length;
    const out = new Float32Array(n);
    if (n === 0) return out;
    const xBuf = this.xBuf;
    const bufLen = xBuf.length;
    let cursor = this.cursor;
    for (let i = 0; i < n; i++) {
      let r = i < ref.length ? ref[i] : 0;
      if (!Number.isFinite(r) && !Number.isNaN(r)) r = 0;
      xBuf[cursor] = r;
      cursor = (cursor + 1) % bufLen;
      this.filled = Math.min(this.filled + 1, bufLen);
      const d = mic[i];
      if (this.filled >= this.delay + this.filterLength) {
        let y = 0;
        let norm = 0;
        let idx = (cursor - 1 - this.delay + bufLen) % bufLen;
        for (let t3 = 0; t3 < this.filterLength; t3++) {
          const x = xBuf[idx];
          y += this.w[t3] * x;
          norm += x * x;
          idx = (idx - 1 + bufLen) % bufLen;
        }
        const e = d - y;
        const eSafe = Number.isFinite(e) ? e : 0;
        out[i] = eSafe;
        if (norm > MIN_REF_NORM && !this.frozen) {
          const denom = norm + this.eps;
          const gain = this.mu * eSafe / denom;
          idx = (cursor - 1 - this.delay + bufLen) % bufLen;
          for (let t3 = 0; t3 < this.filterLength; t3++) {
            this.w[t3] += gain * xBuf[idx];
            idx = (idx - 1 + bufLen) % bufLen;
          }
        }
      } else {
        out[i] = Number.isFinite(d) ? d : 0;
      }
    }
    this.cursor = cursor;
    for (let t3 = 0; t3 < this.filterLength; t3++) {
      if (!Number.isFinite(this.w[t3])) {
        this.w.fill(0);
        break;
      }
    }
    return out;
  }
};
function estimateBulkDelay(mic, ref, opts = {}) {
  const sr = opts.sampleRate ?? 16e3;
  const ds = Math.max(1, Math.floor(opts.downsample ?? 4));
  const minLag = Math.max(0, opts.minLag ?? 0);
  const maxLag = opts.maxLag ?? Math.floor(300 * sr / 1e3);
  const n = Math.min(mic.length, ref.length);
  if (n < ds * 64) return { lag: 0, peak: 0 };
  const N = Math.floor(n / ds);
  const maxLagD = Math.floor(maxLag / ds);
  const minLagD = Math.floor(minLag / ds);
  if (maxLagD >= N) return { lag: 0, peak: 0 };
  const m = new Float32Array(N);
  const r = new Float32Array(N);
  let mSum = 0;
  let rSum = 0;
  for (let i = 0; i < N; i++) {
    let mv = 0;
    let rv = 0;
    for (let k = 0; k < ds; k++) {
      mv += mic[i * ds + k];
      rv += ref[i * ds + k];
    }
    mv /= ds;
    rv /= ds;
    m[i] = mv;
    r[i] = rv;
    mSum += mv;
    rSum += rv;
  }
  const mMu = mSum / N;
  const rMu = rSum / N;
  let mE = 0;
  let rE = 0;
  for (let i = 0; i < N; i++) {
    m[i] -= mMu;
    r[i] -= rMu;
    mE += m[i] * m[i];
    rE += r[i] * r[i];
  }
  if (mE < 1e-9 || rE < 1e-9) return { lag: 0, peak: 0 };
  const prefM = new Float32Array(N + 1);
  const prefR = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) {
    prefM[i + 1] = prefM[i] + m[i] * m[i];
    prefR[i + 1] = prefR[i] + r[i] * r[i];
  }
  let bestLag = 0;
  let bestPeak = -Infinity;
  for (let d = minLagD; d <= maxLagD; d++) {
    let corr = 0;
    for (let i = d; i < N; i++) corr += m[i] * r[i - d];
    const em = prefM[N] - prefM[d];
    const er = prefR[N - d];
    const peak = em > 1e-12 && er > 1e-12 ? corr / Math.sqrt(em * er) : 0;
    if (peak > bestPeak) {
      bestPeak = peak;
      bestLag = d;
    }
  }
  return { lag: bestLag * ds, peak: bestPeak };
}

// src/version-guard.ts
function isVersionMismatch(clientTag, hostTag) {
  const norm = (v) => typeof v === "string" ? v.trim().toLowerCase() : "";
  const client = norm(clientTag);
  const host = norm(hostTag);
  if (!client || !host) return false;
  if (client === "unknown" || host === "unknown") return false;
  return client !== host;
}
function versionMismatchText(template, clientTag, hostTag) {
  return String(template).replace("{client}", String(clientTag || "?")).replace("{host}", String(hostTag || "?"));
}

// src/errors.ts
var ERROR_I18N_KEY = {
  voice_disabled: "disabled",
  rate_limited: "errRateLimited",
  unknown_session: "errUnknownSession",
  forbidden: "errForbidden",
  bad_request: "errBadRequest",
  method_not_allowed: "errMethodNotAllowed",
  engine_not_active: "errEngineNotActive",
  model_download_failed: "errModelDownload",
  too_many_streams: "errTooManyStreams",
  payload_too_large: "errTooLarge",
  settings_managed: "errForbidden",
  preview_network: "previewNetwork",
  preview_engine: "previewEngine",
  preview_text: "previewText",
  preview_auth: "previewAuth",
  preview_unknown: "previewCheck",
  sense_degraded: "senseDegradedNotice",
  remote_asr_unavailable: "remoteAsrUnavailableNotice",
  speaker_mismatch: "speakerMismatchNotice",
  speaker_unavailable: "speakerUnavailableNotice",
  internal: "errInternal"
};
var isHostErrorCode = (v) => typeof v === "string" && Object.prototype.hasOwnProperty.call(ERROR_I18N_KEY, v);

// src/i18n.ts
var import_react = require("react");

// src/strings.ts
var zh = {
  stateVoiceMode: "\u8BED\u97F3\u6A21\u5F0F",
  ttsNoticeFail: "\u6717\u8BFB\u8FDE\u63A5\u5931\u8D25\uFF1A\u6B63\u5728\u91CD\u8BD5\u2026",
  ttsSkipNotice: "\u6709\u4E00\u53E5\u6717\u8BFB\u5931\u8D25\uFF0C\u5DF2\u8DF3\u8FC7\uFF08\u53EF\u91CD\u53D1\u8FD9\u6761\u6D88\u606F\uFF09",
  ttsUnavailableNotice: "\u6717\u8BFB\u8FDE\u7EED\u5931\u8D25\uFF1A\u4E91\u7AEF\u6717\u8BFB\u6682\u4E0D\u53EF\u7528\u3002\u53EF\u7A0D\u540E\u518D\u8BD5\uFF0C\u6216\u5728\u8BBE\u7F6E\u91CC\u628A\u6717\u8BFB\u5F15\u64CE\u5207\u6362\u4E3A\u672C\u5730 VITS / Kokoro",
  replayLastLabel: "\u91CD\u64AD\u4E0A\u4E00\u53E5",
  replayTurnLabel: "\u91CD\u64AD\u4E0A\u4E00\u8F6E",
  versionMismatchNotice: "\u754C\u9762\u4E0E\u5BBF\u4E3B\u7248\u672C\u4E0D\u4E00\u81F4\uFF08\u754C\u9762 {client} / \u5BBF\u4E3B {host}\uFF09\uFF1A\u5BBF\u4E3B\u4FA7\u4FEE\u590D\u8981\u91CD\u542F dsh \u624D\u751F\u6548\uFF0C\u8BF7\u5148\u5237\u65B0\u9875\u9762\uFF0C\u4ECD\u63D0\u793A\u5219\u91CD\u542F\u5BBF\u4E3B\u8FDB\u7A0B",
  ttsProbeFail: "\u6717\u8BFB\u5F15\u64CE\u81EA\u68C0\u672A\u901A\u8FC7\uFF1A\u53EF\u80FD\u662F\u4E91\u7AEF\u63A5\u53E3\u53D8\u5316\u6216\u7F51\u7EDC\u95EE\u9898\u3002\u53EF\u5728\u8BBE\u7F6E\u91CC\u5207\u6362\u672C\u5730/\u5176\u5B83\u5F15\u64CE\uFF0C\u518D\u70B9\u300C\u81EA\u6D4B\u300D\u786E\u8BA4",
  enterFail: "\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u5931\u8D25",
  disabled: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u7981\u7528\uFF08\u63D2\u4EF6 enabled=false\uFF09",
  sendFailKept: "\u53D1\u9001\u5931\u8D25\uFF0C\u5DF2\u4FDD\u7559\u5728\u8349\u7A3F",
  micDenied: "\u9EA6\u514B\u98CE\u88AB\u62D2\u7EDD\uFF1A\u8BF7\u5728\u6D4F\u89C8\u5668\u5730\u5740\u680F\u5141\u8BB8\u9EA6\u514B\u98CE\u6743\u9650",
  micBusy: "\u9EA6\u514B\u98CE\u88AB\u5176\u4ED6\u7A0B\u5E8F\u5360\u7528\uFF1A\u8BF7\u5173\u95ED\u5360\u7528\u7A0B\u5E8F\u540E\u91CD\u8BD5",
  micUnavailable: "\u9EA6\u514B\u98CE\u4E0D\u53EF\u7528",
  recognizing: "\u8BC6\u522B\u4E2D\u2026",
  // UX-I1 联动态：纠错在途 / 纠错放弃回退 / 附和词忽略 / 语音按钮态文案。
  correctFixing: "\u7EA0\u9519\u4E2D\u2026",
  correctAbandoned: "\u5DF2\u4FDD\u7559\u539F\u6587\u5728\u8349\u7A3F",
  backchannelDropped: "\u5DF2\u5FFD\u7565\u9644\u548C\u8BCD\uFF0C\u4E0D\u53D1\u9001",
  buttonLoading: "\u52A0\u8F7D\u4E2D\u2026",
  buttonListening: "\u8046\u542C\u4E2D",
  holdToTalk: "\u6309\u4F4F\u8BF4\u8BDD",
  releaseToSend: "\u677E\u5F00\u53D1\u9001",
  entering: "\u8FDB\u5165\u4E2D\u2026",
  voiceBtn: "\u8BED\u97F3",
  ariaActive: "\u8BED\u97F3\u6A21\u5F0F\u8FDB\u884C\u4E2D",
  ariaEnter: "\u8FDB\u5165\u8BED\u97F3\u5BF9\u8BDD\u6A21\u5F0F",
  ariaPendingCancelHint: "\u518D\u6309\u4E00\u6B21\u53D6\u6D88",
  titleHold: "\u6309\u4F4F\u8BF4\u8BDD\u6A21\u5F0F \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216\u957F\u6309 Ctrl \u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF1BEsc \u653E\u5F03\u672C\u53E5\uFF0C\u53CC\u51FB Esc \u9000\u51FA",
  titleHoldMac: "\u6309\u4F4F\u8BF4\u8BDD\u6A21\u5F0F \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216\u957F\u6309 \u2303 Control \u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF1BEsc \u653E\u5F03\u672C\u53E5\uFF0C\u53CC\u51FB Esc \u9000\u51FA",
  titleToggle: "\u6301\u7EED\u8046\u542C\u4E2D \xB7 \u8BF4\u8BDD\u65F6\u6309\u4F4F Ctrl \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u8BFB\uFF0C\u70B9\u51FB\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleToggleMac: "\u6301\u7EED\u8046\u542C\u4E2D \xB7 \u8BF4\u8BDD\u65F6\u6309\u4F4F \u2303 Control \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u8BFB\uFF0C\u70B9\u51FB\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleOnce: "\u8BF4\u5B8C\u5C31\u5173 \xB7 \u8BF4\u5B8C\u81EA\u52A8\u53D1\u9001\uFF0C\u56DE\u590D\u6717\u8BFB\u5B8C\u6BD5\u81EA\u52A8\u9000\u51FA\uFF1B\u5355\u51FB\u9EA6\u514B\u98CE\u6216\u53CC\u51FB Esc \u9000\u51FA",
  titleEnter: "\u8FDB\u5165\u8BED\u97F3\u5BF9\u8BDD\u6A21\u5F0F",
  titleEnterHold: "\u6309\u4F4F\u8BF4\u8BDD\uFF1A\u76F4\u63A5\u6309\u4F4F\u9EA6\u514B\u98CE\u5373\u53EF\u8BF4\u8BDD\uFF08\u677E\u624B\u53D1\u9001\uFF09\uFF0C\u6216\u6309\u5FEB\u6377\u952E\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F",
  titleShortcutSuffix: "\uFF08\u5FEB\u6377\u952E\uFF1A{keys}\uFF09",
  titleShortcutComposerSuffix: "\uFF08\u5FEB\u6377\u952E\uFF1A{keys}\uFF1B\u8F93\u5165\u6846\u5185\uFF1A{composerKeys}\uFF09",
  loadingModel: "\u6B63\u5728\u52A0\u8F7D\u6A21\u578B\u2026",
  listening: "\u8046\u542C\u4E2D\u2026",
  thinking: "\u601D\u8003\u4E2D\u2026",
  barHold: "\u6309\u4F4F\u8BF4\u8BDD \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\u6216\u957F\u6309 Ctrl \u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF08Esc \u53D6\u6D88\uFF09",
  barHoldMac: "\u6309\u4F4F\u8BF4\u8BDD \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\u6216\u957F\u6309 \u2303 Control \u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF08Esc \u53D6\u6D88\uFF09",
  barHolding: "\u6B63\u5728\u6536\u97F3\uFF0C\u677E\u5F00\u53D1\u9001\uFF08\u4E0A\u6ED1\u6216\u6309 Esc \u53D6\u6D88\uFF09",
  barOnce: "\u8BF4\u5B8C\u5C31\u5173 \xB7 \u76F4\u63A5\u8BF4\u51FA\u4E00\u53E5\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF0C\u8BFB\u5B8C\u81EA\u52A8\u9000\u51FA",
  barListening: "\u8BED\u97F3\u6A21\u5F0F \xB7 \u8046\u542C\u4E2D\u2026",
  wakeWord: "\u5524\u9192\u8BCD",
  sayWake: "\u8BF4\u300C{wake}\u300D\u5F00\u59CB",
  reading: "\u6717\u8BFB\u4E2D\u2026",
  readingManual: "\u6717\u8BFB\u4E2D \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216 Ctrl \u6253\u65AD",
  readingManualMac: "\u6717\u8BFB\u4E2D \xB7 \u6309\u4F4F\u9EA6\u514B\u98CE\u6216 \u2303 Control \u6253\u65AD",
  recognitionFail: "\u8BC6\u522B\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5",
  holdTrimmedNotice: "\u6309\u4F4F\u8BF4\u8BDD\u8D85\u8FC7\u7EA6 48 \u79D2\uFF1A\u53EA\u8BC6\u522B\u4E86\u6700\u540E\u4E00\u6BB5\uFF08\u524D\u9762\u7684\u97F3\u9891\u5DF2\u4E22\u5F03\uFF09",
  utteranceTooLong: "\u8FD9\u6B21\u8BF4\u8BDD\u592A\u957F\uFF08\u8D85\u8FC7\u5355\u6B21\u4E0A\u9650\uFF0C\u7EA6 1 \u5206\u949F\uFF09\uFF1A\u5DF2\u8DF3\u8FC7\uFF0C\u8BF7\u5206\u6BB5\u518D\u8BF4\u4E00\u6B21",
  interruptedNotice: "\u5DF2\u6253\u65AD\u6717\u8BFB\uFF0C\u7B49\u4F60\u7EE7\u7EED\u8BF4",
  senseDegradedNotice: "\u5B9A\u7A3F\u6A21\u578B\u52A0\u8F7D\u5931\u8D25\uFF0C\u5DF2\u4E34\u65F6\u964D\u7EA7\u4E3A\u5907\u7528\u8BC6\u522B\uFF08\u51C6\u786E\u7387\u53EF\u80FD\u7565\u964D\uFF09",
  remoteAsrUnavailableNotice: "\u8FDC\u7A0B\u8BED\u97F3\u8BC6\u522B\uFF08Maya\uFF09\u4E0D\u53EF\u7528\uFF1A\u8FD9\u53E5\u8BDD\u5DF2\u4E22\u5F03\uFF0C\u672A\u53D1\u9001",
  routerPickTarget: "\u9009\u62E9\u8981\u53D1\u9001\u5230\u7684\u4F1A\u8BDD",
  routerConfirmSend: "\u786E\u8BA4\u53D1\u9001\u5230\u8FD9\u4E2A\u4F1A\u8BDD\uFF1F",
  routerSend: "\u53D1\u9001",
  routerCancel: "\u53D6\u6D88",
  routerSent: "\u5DF2\u53D1\u9001\u5230\u4F1A\u8BDD\uFF1A{title}",
  routerNotSent: "\u672A\u53D1\u9001\u5230\u5176\u4ED6\u4F1A\u8BDD",
  routerRefused: "\u4E0D\u80FD\u53D1\u9001\u5230\u5F52\u6863\u6216\u5B50\u4EE3\u7406\u4F1A\u8BDD\uFF1A{title}",
  routerNoApi: "\u5F53\u524D dsh \u7248\u672C\u4E0D\u652F\u6301\u8FD9\u4E2A\u4F1A\u8BDD\u64CD\u4F5C",
  routerOpened: "\u5DF2\u5207\u6362\u5230\u4F1A\u8BDD\uFF1A{title}",
  secDiagnostics: "\u8BCA\u65AD",
  diagRefresh: "\u5237\u65B0",
  diagLoading: "\u52A0\u8F7D\u4E2D\u2026",
  diagUnavailable: "\u8BCA\u65AD\u4FE1\u606F\u4E0D\u53EF\u7528",
  diagServices: "\u670D\u52A1\u72B6\u6001",
  diagBreakerOff: "\u7194\u65AD\u672A\u542F\u7528",
  diagColService: "\u670D\u52A1",
  diagColState: "\u72B6\u6001",
  diagColFails: "\u8FDE\u7EED\u5931\u8D25",
  diagColTrips: "\u7194\u65AD\u6B21\u6570",
  diagColLastError: "\u6700\u8FD1\u9519\u8BEF",
  diagStateUp: "\u6B63\u5E38",
  diagStateDown: "\u4E0D\u53EF\u7528",
  diagStateHalfOpen: "\u8BD5\u63A2\u4E2D",
  diagLatency: "\u5EF6\u8FDF p50 / p95\uFF08{turns} \u4E2A\u56DE\u5408\uFF09",
  diagModels: "\u672C\u5730\u6A21\u578B\u7F13\u5B58",
  diagDownloaded: "\u5DF2\u4E0B\u8F7D",
  diagMissing: "\u672A\u4E0B\u8F7D",
  diagProviders: "\u7B56\u7565\u4E0E\u7EDF\u8BA1",
  diagVersions: "\u7248\u672C",
  partialFail: "\u5B9E\u65F6\u5B57\u5E55\u6682\u65F6\u4E0D\u53EF\u7528\uFF08\u8BC6\u522B\u901A\u9053\u5F02\u5E38\uFF0C\u91CD\u8BD5\u4E2D\uFF09",
  detectFail: "\u6253\u65AD\u68C0\u6D4B\u6682\u65F6\u4E0D\u53EF\u7528\uFF08\u68C0\u6D4B\u901A\u9053\u5F02\u5E38\uFF0C\u91CD\u8BD5\u4E2D\uFF09",
  sseReconnect: "\u72B6\u6001\u540C\u6B65\u65AD\u8FDE\uFF0C\u91CD\u8FDE\u4E2D\u2026",
  diagCopy: "\u590D\u5236\u8BCA\u65AD",
  // Call controls (call-ui.tsx).
  callActions: "\u901A\u8BDD\u64CD\u4F5C",
  callMuteSpeaker: "\u9759\u97F3\u626C\u58F0\u5668",
  callUnmuteSpeaker: "\u53D6\u6D88\u626C\u58F0\u5668\u9759\u97F3",
  callMuteMic: "\u9759\u97F3\u9EA6\u514B\u98CE",
  callUnmuteMic: "\u53D6\u6D88\u9EA6\u514B\u98CE\u9759\u97F3",
  callEnd: "\u7ED3\u675F\u901A\u8BDD",
  callMore: "\u66F4\u591A\u9009\u9879",
  callExpand: "\u5168\u5C4F\u663E\u793A\u5BF9\u8BDD",
  callCollapse: "\u8FD4\u56DE\u804A\u5929",
  callMicMuted: "\u9EA6\u514B\u98CE\u5DF2\u9759\u97F3",
  callSpeakerMuted: "\u626C\u58F0\u5668\u5DF2\u9759\u97F3\uFF08\u56DE\u590D\u4ECD\u5728\u5C4F\u5E55\u4E0A\uFF09",
  callServerLabel: "DGX",
  callHideCaptions: "\u9690\u85CF\u5B57\u5E55",
  callShowCaptions: "\u663E\u793A\u5B57\u5E55",
  diagCopied: "\u8BCA\u65AD\u4FE1\u606F\u5DF2\u590D\u5236",
  diagCopyFailed: "\u590D\u5236\u5931\u8D25\uFF08\u6D4F\u89C8\u5668\u62D2\u7EDD\u4E86\u526A\u8D34\u677F\uFF09",
  sessionExpired: "\u8BED\u97F3\u4F1A\u8BDD\u5DF2\u65AD\u5F00\uFF0C\u6B63\u5728\u91CD\u8FDE\u2026",
  sessionExpiredFail: "\u8BED\u97F3\u4F1A\u8BDD\u91CD\u8FDE\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u5F00\u542F\u8BED\u97F3\u6A21\u5F0F",
  modelDownloadFail: "\u8BED\u97F3\u6A21\u578B\u4E0B\u8F7D\u5931\u8D25\uFF08{file}\uFF09\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u65B0\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u91CD\u8BD5",
  startFail: "\u8BED\u97F3\u6A21\u5F0F\u542F\u52A8\u5931\u8D25\uFF1A{err}",
  holdDots: "\u6309\u4F4F\u8BF4\u8BDD\u2026",
  exit: "\u9000\u51FA",
  micMoreMenu: "\u8BED\u97F3\u5FEB\u6377\u8BBE\u7F6E",
  configUnavailableNote: "\uFF08\u8BBE\u7F6E\u6587\u6863\u672A\u5C31\u7EEA\uFF0C\u6B63\u5728\u91CD\u8BD5\uFF1B\u9762\u677F\u5C31\u7EEA\u540E\u4F1A\u81EA\u52A8\u51FA\u73B0\uFF09\u3002",
  // settings-form
  previewNameFirst: "\u8BF7\u5148\u586B\u5199\u97F3\u8272\u540D\uFF08ShortName\uFF09",
  previewDisabled: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u7981\u7528\uFF08\u63D2\u4EF6 enabled=false\uFF09\uFF0C\u65E0\u6CD5\u8BD5\u542C",
  // 批 G 任务 6：本地 TTS 引擎未下载模型时禁用试听按钮 + 提示。
  previewModelMissing: "\u8BF7\u5148\u4E0B\u8F7D\u672C\u5730\u6A21\u578B\uFF08\u89C1\u4E0A\u65B9\u300C\u6717\u8BFB\u5F15\u64CE\u300D\u72B6\u6001\uFF09",
  previewModelLoading: "\u672C\u5730\u6A21\u578B\u6B63\u5728\u4E0B\u8F7D\u4E2D\uFF0C\u8BF7\u7A0D\u5019",
  previewPlayFail: "\u8BD5\u542C\u5931\u8D25\uFF1A\u65E0\u6CD5\u64AD\u653E\u8BE5\u97F3\u8272",
  previewAutoplay: "\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u81EA\u52A8\u64AD\u653E\uFF0C\u8BF7\u518D\u70B9\u4E00\u6B21\u8BD5\u542C",
  previewCheck: "\u8BD5\u542C\u5931\u8D25\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u97F3\u8272\u540D\uFF08ShortName\uFF09\u662F\u5426\u6B63\u786E",
  previewRateLimited: "\u8BD5\u542C\u592A\u9891\u7E41\u4E86\uFF0C\u7A0D\u5019\u51E0\u79D2\u518D\u70B9\uFF08\u6BCF\u5206\u949F\u9650 20 \u6B21\uFF09",
  previewTimeout: "\u5408\u6210\u8D85\u65F6\uFF1A\u6A21\u578B\u4ECD\u5728\u52A0\u8F7D\uFF0C\u8BF7\u7A0D\u5019\u51E0\u79D2\u518D\u8BD5",
  previewBtnTitle: "\u8BD5\u542C\u5F53\u524D\u97F3\u8272\uFF08\u5F53\u524D\u8BED\u901F\uFF09",
  synthesizing: "\u5408\u6210\u4E2D\u2026",
  preview: "\u8BD5\u542C",
  // E1 在线预设。
  openaiPresetLabel: "\u5728\u7EBF\u9884\u8BBE",
  descOpenaiPreset: "\u9009\u9884\u8BBE\u5373\u5E26\u51FA\u5730\u5740\u4E0E\u6A21\u578B\uFF08\u4E00\u822C\u53EA\u9700\u586B key\uFF09\uFF1B\u5217\u8868\u91CC\u6CA1\u6709\u5C31\u9009\u300C\u81EA\u5B9A\u4E49\u300D\u624B\u586B URL/\u6A21\u578B\u3002\u9009\u300C\u8DDF\u968F\u914D\u7F6E\u6587\u4EF6\u300D= \u4E09\u8005\u90FD\u6CBF\u7528 profile \u7684 openaiTts \u914D\u7F6E\u3002\u6539\u5B8C\u70B9\u300C\u6D4B\u8BD5\u6717\u8BFB\u300D\u5C31\u5730\u8BD5\u5408\u6210",
  presetCustom: "\u8DDF\u968F\u914D\u7F6E\u6587\u4EF6",
  presetCustomCustom: "\u81EA\u5B9A\u4E49\uFF08\u4E0B\u65B9\u624B\u586B\uFF09",
  presetCustomHint: "\u9009\u5B83\u540E\u7528\u4E0B\u9762\u7684\u300C\u63A5\u53E3\u5730\u5740 / \u6A21\u578B\u540D / API Key\u300D\u4E09\u4E2A\u8F93\u5165\u6846\u76F4\u63A5\u914D\u4EFB\u610F OpenAI \u517C\u5BB9\u670D\u52A1",
  openaiAdvancedShow: "\u81EA\u5B9A\u4E49\u63A5\u53E3\u5730\u5740 / \u5168\u5C40\u5907\u7528\u5BC6\u94A5",
  openaiAdvancedHide: "\u6536\u8D77\u9AD8\u7EA7\u8986\u76D6\u9879",
  voiceServerDefaultOption: "\u670D\u52A1\u7AEF\u9ED8\u8BA4\u97F3\u8272",
  presetCosy: "\u7845\u57FA\u6D41\u52A8 \xB7 CosyVoice2",
  presetFish: "\u7845\u57FA\u6D41\u52A8 \xB7 Fish Speech 1.5",
  presetCosyNote: "\u7EA6 $7.15/\u767E\u4E07 UTF-8 \u5B57\u8282\uFF0C150ms \u7EA7\uFF1B\u6587\u672C\u53D1\u5F80 api.siliconflow.cn",
  presetFishNote: "\u7EA6 $15/\u767E\u4E07 UTF-8 \u5B57\u8282\uFF08\u6309 UTF-8 \u5B57\u8282\u8BA1\u8D39\uFF09\uFF1B\u6587\u672C\u53D1\u5F80 api.siliconflow.cn",
  presetOpenrouter: "OpenRouter \xB7 OpenAI \u8BED\u97F3",
  presetOpenrouterNote: "\u6309\u6240\u7528\u6A21\u578B\u8BA1\u8D39\uFF1B\u6587\u672C\u53D1\u5F80 openrouter.ai\uFF1B\u5B98\u65B9\u8981\u6C42\u5411\u7EC8\u7AEF\u7528\u6237\u62AB\u9732\u8BE5\u8BED\u97F3\u4E3A AI \u751F\u6210",
  presetOpenaiOfficial: "OpenAI \u5B98\u65B9 \xB7 gpt-4o-mini-tts",
  presetOpenaiOfficialNote: "\u6309 OpenAI \u5B98\u65B9\u4EF7\u683C\u8BA1\u8D39\uFF1B\u6587\u672C\u53D1\u5F80 api.openai.com\uFF1B\u5B98\u65B9\u8981\u6C42\u5411\u7EC8\u7AEF\u7528\u6237\u62AB\u9732\u8BE5\u8BED\u97F3\u4E3A AI \u751F\u6210",
  presetGroq: "Groq \xB7 PlayAI \u8BED\u97F3",
  presetGroqNote: "\u6309 Groq \u4EF7\u683C\u8BA1\u8D39\uFF1B\u6587\u672C\u53D1\u5F80 api.groq.com\uFF1B\u82F1\u6587\u97F3\u8272\u7528 Fritz-PlayAI \u7B49",
  presetSelfKokoro: "\u81EA\u5EFA \xB7 Kokoro-FastAPI",
  presetSelfKokoroNote: "\u672C\u5730\u670D\u52A1\uFF08\u9ED8\u8BA4 127.0.0.1:8880\uFF09\uFF0C\u65E0\u9010\u6B21\u8D39\u7528\uFF1B\u6587\u672C\u4E0D\u51FA\u672C\u673A\u7F51\u7EDC\u3002\u9996\u6B21\u9700\u81EA\u884C\u90E8\u7F72",
  presetSelfVllm: "\u81EA\u5EFA \xB7 vLLM-Omni",
  presetSelfVllmNote: "\u672C\u5730\u670D\u52A1\uFF08\u9ED8\u8BA4 127.0.0.1:8000\uFF09\uFF0C\u65E0\u9010\u6B21\u8D39\u7528\uFF1B\u6587\u672C\u4E0D\u51FA\u672C\u673A\u7F51\u7EDC\u3002\u9996\u6B21\u9700\u81EA\u884C\u90E8\u7F72",
  presetKeyNote: "\u9009\u597D\u540E\u5728\u4E0B\u9762\u300CAPI Key\u300D\u91CC\u586B\u5373\u53EF\uFF08\u4E5F\u53EF\u4EE5\u7EE7\u7EED\u7528 profile \u7684 openaiTts.apiKey/apiKeys\uFF09\u3002key \u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\uFF0C\u4E0D\u56DE\u4F20\u6D4F\u89C8\u5668",
  presetKeySaved: "\u5DF2\u914D\uFF08\u9762\u677F\uFF09",
  presetKeyFromConfig: "\u5DF2\u914D\uFF08\u914D\u7F6E\u6587\u4EF6\uFF09",
  presetKeyMissing: "\u672A\u914D key",
  presetDataMissing: "\u9884\u8BBE\u6570\u636E\u672A\u52A0\u8F7D\uFF08\u5BBF\u4E3B /presets \u4E0D\u53EF\u7528\uFF09\uFF1A\u8BF7\u91CD\u542F\u5BBF\u4E3B\u6216\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5",
  presetReload: "\u91CD\u65B0\u52A0\u8F7D\u9884\u8BBE",
  // 2026-11-19：在线 TTS 可在设置卡片直接配置（URL/模型/key），不必改 profile YAML。
  openaiBaseUrlLabel: "\u63A5\u53E3\u5730\u5740\uFF08Base URL\uFF09",
  descOpenaiBaseUrl: "OpenAI \u517C\u5BB9\u7AEF\u70B9\uFF0C\u901A\u5E38\u4EE5 /v1 \u7ED3\u5C3E\uFF08\u63D2\u4EF6\u81EA\u52A8\u62FC /audio/speech\uFF09\u3002\u7559\u7A7A = \u7528\u9884\u8BBE\u6216 profile \u7684 openaiTts.baseUrl",
  openaiModelLabel: "\u6A21\u578B\u540D",
  descOpenaiModel: "\u8BE5\u7AEF\u70B9\u4E0A\u7684 TTS \u6A21\u578B\uFF0C\u4F8B\u5982 gpt-4o-mini-tts\u3001FunAudioLLM/CosyVoice2-0.5B\u3002\u7559\u7A7A = \u7528\u9884\u8BBE\u6216 profile",
  openaiApiKeyLabel: "\u63A5\u53E3\u5BC6\u94A5\uFF08API Key\uFF09",
  descOpenaiApiKey: "\u5BC6\u94A5\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\uFF080600 \u8BBE\u7F6E\u6587\u4EF6\uFF09\uFF0C\u4E0D\u56DE\u4F20\u6D4F\u89C8\u5668\u3001\u4E0D\u8FDB\u65E5\u5FD7\u3002\u7559\u7A7A = \u6CBF\u7528 profile \u91CC\u7684 openaiTts.apiKeys[\u9884\u8BBE]/apiKey\uFF1B\u586B\u4E86\u5219\u8986\u76D6",
  openaiApiKeysLabel: "\u5404\u9884\u8BBE\u5BC6\u94A5\uFF08\u8DDF\u9884\u8BBE\u8D70\uFF09",
  descOpenaiApiKeys: "\u7ED9\u6BCF\u4E2A\u5728\u7EBF\u9884\u8BBE\u5355\u72EC\u914D key\uFF1A\u5207\u5230\u54EA\u4E2A\u9884\u8BBE\u5C31\u7528\u54EA\u628A\uFF0C\u4E92\u4E0D\u5E72\u6270\u3002\u7559\u7A7A\u7684\u9884\u8BBE\u56DE\u843D\u5230\u4E0A\u9762\u7684\u5168\u5C40\u5BC6\u94A5\uFF0C\u518D\u56DE\u843D profile\u3002\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\u4FA7",
  mimoApiKeyLabel: "\u5C0F\u7C73 MiMo \u5BC6\u94A5",
  descMimoApiKey: "\u5C0F\u7C73 MiMo \u7684 key\uFF08\u8D70 api-key \u5934\uFF0C\u4E0D\u662F Bearer\uFF09\u3002\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\u4FA7\uFF1B\u7559\u7A7A = \u6CBF\u7528 profile \u7684 mimoTts.apiKey",
  secretSaved: "\u5DF2\u4FDD\u5B58",
  secretFromConfig: "\u5DF2\u914D\uFF08\u914D\u7F6E\u6587\u4EF6\uFF09",
  secretSaveFailed: "\u4FDD\u5B58\u5931\u8D25\uFF1A\u5BBF\u4E3B\u672A\u63A5\u53D7\uFF08\u68C0\u67E5\u662F\u5426\u88AB\u7B56\u7565\u62E6\u622A\uFF09",
  secretKeep: "\u5DF2\u4FDD\u5B58\uFF08\u7559\u7A7A\u4FDD\u6301\u4E0D\u53D8\uFF09",
  secretClear: "\u6E05\u9664",
  secretClearing: "\u6E05\u9664\u4E2D\u2026",
  secretHintBrowser: "\u586B\u5199\u540E\u4F1A\u7ACB\u5373\u53D1\u5230\u672C\u673A\u5BBF\u4E3B\u5E76\u843D\u76D8\uFF080600\uFF09\uFF0C\u4E0D\u4F1A\u5199\u8FDB\u804A\u5929\u6216\u65E5\u5FD7",
  secretPlaceholderEmpty: "\u7C98\u8D34 key\uFF08\u4FDD\u5B58\u540E\u53EA\u663E\u793A\u300C\u5DF2\u4FDD\u5B58\u300D\uFF09",
  secretCleared: "\u5DF2\u6E05\u9664",
  secretClearedConfigRemains: "\u5DF2\u6E05\u9664\u8BBE\u7F6E\u91CC\u7684 key\uFF1B\u914D\u7F6E\u6587\u4EF6\uFF08openaiTts/mimoTts\uFF09\u91CC\u4ECD\u914D\u7740 key\uFF0C\u5B9E\u9645\u4ECD\u4F1A\u4F7F\u7528\u5B83",
  // P1-4 只听写预设。
  // P1-3 用户纠错词表。
  replTitle: "\u7EA0\u9519\u8BCD\u8868",
  replFromPh: "\u542C\u9519\u5199\u6CD5\uFF0C\u9017\u53F7\u5206\u9694",
  replToPh: "\u60F3\u8981\u5199\u6CD5",
  replAdd: "\u6DFB\u52A0",
  replDelete: "\u5220",
  replEmpty: "\u6682\u65E0\u89C4\u5219",
  replHits: "\u547D\u4E2D",
  replExport: "\u5BFC\u51FA",
  replImport: "\u5BFC\u5165",
  replInvalid: "\u89C4\u5219\u65E0\u6548\uFF1Afrom \u975E\u7A7A\u3001to \u975E\u7A7A\uFF0C\u9017\u53F7\u5206\u9694\u591A\u4E2A\u5199\u6CD5",
  replBadFile: "\u6587\u4EF6\u4E0D\u662F\u6709\u6548\u8BCD\u8868 JSON\uFF08\u6570\u7EC4 [{from[], to}]\uFF0C\u6700\u591A 200 \u6761\uFF09",
  replUnreadable: "\u73B0\u6709\u8BCD\u8868\u5DF2\u635F\u574F\u6216\u8D85\u51FA\u4E0A\u9650\uFF0C\u4E3A\u907F\u514D\u8986\u76D6\u5DF2\u505C\u6B62\u7F16\u8F91\uFF1A\u8BF7\u5148\u5BFC\u51FA\u5907\u4EFD\uFF0C\u518D\u5BFC\u5165\u4E00\u4EFD\u65B0\u8BCD\u8868",
  replSaveFail: "\u4FDD\u5B58\u5931\u8D25\uFF08\u672A\u5199\u5165\uFF09\uFF0C\u89C4\u5219\u672A\u6539\u52A8\uFF1B\u8BF7\u68C0\u67E5\u63D2\u4EF6\u662F\u5426\u5DF2\u7981\u7528\u6216\u8BBE\u7F6E\u5B58\u50A8\u4E0D\u53EF\u5199",
  replTooLarge: "\u8BCD\u8868\u8FC7\u5927\uFF08\u8D85\u8FC7\u7EA6 12KB\uFF09\uFF1A\u8BF7\u51CF\u5C11\u89C4\u5219\u6570\u91CF\u6216\u7F29\u77ED\u5199\u6CD5",
  // P1-1 一键自测：合成✓/播放✓分离显示。
  selftestTitle: "\u6D4B\u8BD5\u6717\u8BFB",
  selftestHint: "\u5408\u6210 + \u64AD\u653E\u4E00\u6B21\u5B8C\u6210\uFF1A\u6210\u529F\u4F1A\u76F4\u63A5\u51FA\u58F0\uFF0C\u5931\u8D25\u4F1A\u6307\u51FA\u662F\u5F15\u64CE\u3001Key \u8FD8\u662F\u7F51\u7EDC\u95EE\u9898",
  selftestRun: "\u6D4B\u8BD5\u6717\u8BFB",
  selftestRunning: "\u81EA\u6D4B\u4E2D\u2026",
  selftestSynth: "\u5408\u6210",
  selftestPlay: "\u64AD\u653E",
  selftestOk: "\u6B63\u5E38",
  selftestFail: "\u5931\u8D25",
  selftestCheck: "\u81EA\u6D4B\u5931\u8D25\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC\u3001\u5F15\u64CE\u72B6\u6001\u6216\u97F3\u8272\u540D",
  selftestTimeout: "\u5408\u6210\u8D85\u65F6\uFF1A\u6A21\u578B\u4ECD\u5728\u52A0\u8F7D\u8BF7\u7A0D\u5019\u51E0\u79D2\u518D\u70B9\u81EA\u6D4B",
  selftestAutoplay: "\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u81EA\u52A8\u64AD\u653E\u8BF7\u518D\u70B9\u4E00\u6B21\u81EA\u6D4B",
  selftestRateLimited: "\u81EA\u6D4B\u8BD5\u542C\u592A\u9891\u7E41\uFF08\u4E0E\u300C\u8BD5\u542C\u300D\u5171\u6BCF\u5206\u949F 20 \u6B21\uFF09\uFF1A\u7A0D\u7B49\u51E0\u79D2\u518D\u70B9\u81EA\u6D4B",
  selftestDisabled: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u7981\u7528\uFF08\u63D2\u4EF6 enabled=false\uFF09\uFF0C\u65E0\u6CD5\u81EA\u6D4B",
  switchToLocalTts: "\u5207\u6362\u4E3A\u672C\u5730 Kokoro\uFF08\u9996\u6B21\u9700\u4E0B\u8F7D\u7EA6 109MB\uFF0C\u4E4B\u540E\u79BB\u7EBF\u53EF\u7528\uFF09",
  custom: "\u81EA\u5B9A\u4E49",
  // settings rows
  voicePrev: "\u4E0A\u4E00\u97F3\u8272",
  voiceNext: "\u4E0B\u4E00\u97F3\u8272",
  descVoice: "Edge \u4E91\u7AEF\u97F3\u8272\uFF08\u8FDB\u5165\u65F6\u81EA\u52A8\u52A0\u8F7D\u5FAE\u8F6F\u5168\u90E8\u97F3\u8272\uFF0C\u5E38\u7528\u4E2D\u6587\u97F3\u8272\u7F6E\u9876\uFF0C\u4E0B\u62C9\u6216 \u25C0\u25B6 \u9009\uFF1B\u4E5F\u53EF\u300C\u81EA\u5B9A\u4E49\u300D\u586B ShortName\uFF09",
  descVoiceLocal: "\u672C\u5730\u97F3\u8272\uFF08vits \u4E94\u4E2A\u8BF4\u8BDD\u4EBA\u5168\u90E8\u5217\u51FA\uFF0C\u4E0B\u62C9\u9009\u6216 \u25C0\u25B6 \u5207\u6362\uFF1B\u65E0\u9700\u81EA\u5B9A\u4E49\uFF09",
  descTtsEngine: "\u672C\u5730 VITS\uFF08\u7EAF\u4E2D\u6587\uFF09/ \u672C\u5730 Kokoro\uFF08\u4E2D\u82F1\u5747\u53EF\uFF09/ Edge \u4E91\u7AEF\uFF08\u97F3\u8D28\u6700\u81EA\u7136\uFF0C\u6587\u672C\u4E0A\u5FAE\u8F6F\uFF09/ OpenAI \u517C\u5BB9\u670D\u52A1\uFF08\u81EA\u5EFA\u6216\u6258\u7BA1\uFF0C\u6587\u672C\u53D1\u5F80\u914D\u7F6E\u7684\u5730\u5740\uFF09/ \u5C0F\u7C73 MiMo\uFF08TTS \u7CFB\u5217\u9650\u65F6\u514D\u8D39\uFF0C\u6587\u672C\u53D1\u5F80\u5C0F\u7C73\uFF09",
  engineVits: "\u672C\u5730 VITS",
  engineKokoro: "\u672C\u5730\u4E2D\u82F1",
  engineEdge: "Edge \u4E91\u7AEF",
  engineOpenai: "OpenAI \u517C\u5BB9",
  engineMimo: "\u5C0F\u7C73 MiMo",
  descVoiceOpenai: "\u5148\u9009\u4E0A\u9762\u7684\u5728\u7EBF\u9884\u8BBE\uFF0C\u4E0B\u9762\u5373\u5217\u51FA\u8BE5\u670D\u52A1\u7684\u97F3\u8272\uFF1B\u81EA\u5B9A\u4E49\u7AEF\u70B9\u7559\u7A7A = \u7528\u670D\u52A1\u7AEF\u9ED8\u8BA4\u97F3\u8272\u3002\u624B\u586B\u4F1A\u8986\u76D6\u5217\u8868\u9009\u62E9",
  descVoiceMimo: "MiMo \u9884\u7F6E\u97F3\u8272\u540D\uFF08\u7559\u7A7A = \u914D\u7F6E\u91CC\u7684 mimoTts.voice\uFF0C\u9ED8\u8BA4 mimo_default\uFF09\uFF1B\u9884\u7F6E\uFF1Amimo_default\u3001\u51B0\u7CD6\u3001\u8309\u8389\u3001\u82CF\u6253\u3001\u767D\u6866\u3001Mia\u3001Chloe\u3001Milo\u3001Dean",
  engineRemoteDown: "\u670D\u52A1\u4E0D\u53EF\u7528",
  errMimoKeyMissing: "\u672A\u914D\u7F6E\u5C0F\u7C73 MiMo \u7684 API Key\uFF1A\u8BF7\u5728\u672C\u8BBE\u7F6E\u5361\u7247\u586B\u5199\uFF0C\u6216\u5728 profile \u7684 mimoTts.apiKey \u4E2D\u914D\u7F6E",
  engineUnavailableShort: "\u4E0D\u53EF\u7528",
  errOpenaiConfigMissing: "\u8FD8\u6CA1\u914D\u597D\u7AEF\u70B9\uFF1A\u5728\u4E0B\u65B9\u300C\u5728\u7EBF\u9884\u8BBE\u300D\u9009\u4E00\u5BB6\uFF08\u901A\u5E38\u53EA\u9700\u586B key\uFF09\uFF0C\u6216\u9009\u300C\u81EA\u5B9A\u4E49\u300D\u624B\u586B\u63A5\u53E3\u5730\u5740\u4E0E\u6A21\u578B\u540D",
  engineMissingKey: "\u7F3A API Key",
  rowInfo: "\u8BF4\u660E",
  voiceDefaultOption: "\u9ED8\u8BA4\uFF08{name}\uFF09",
  voiceCurrentOption: "\u5F53\u524D\u503C\uFF08{name}\uFF09",
  segInput: "\u8BED\u97F3\u8F93\u5165",
  segReadAloud: "\u6717\u8BFB",
  segDisplay: "\u663E\u793A\u4E0E\u4EA4\u4E92",
  segAdvanced: "\u9AD8\u7EA7",
  segListLabel: "\u8BBE\u7F6E\u5206\u6BB5",
  segTuning: "\u8C03\u97F3\u4E0E\u6392\u969C",
  segReplacements: "\u7EA0\u9519\u8BCD\u8868",
  errApiKeyMissingHint: "\u6717\u8BFB\u670D\u52A1\u9700\u8981 API Key\uFF1A\u8BF7\u5728\u4E0A\u65B9\u586B\u5199\u5BC6\u94A5\u540E\u518D\u70B9\u300C\u6D4B\u8BD5\u6717\u8BFB\u300D\uFF0C\u6216\u5207\u6362\u4E3A\u672C\u5730\u5F15\u64CE",
  ttsKeyMissingNotice: "\u5728\u7EBF\u6717\u8BFB\u7F3A\u5C11 API Key\uFF1A\u8BC6\u522B\u4E0E\u5B57\u5E55\u53EF\u7528\uFF0C\u6717\u8BFB\u4F1A\u5931\u8D25\uFF1B\u8BF7\u5230\u300C\u8BBE\u7F6E \u2192 \u8BED\u97F3\u6A21\u5F0F\u300D\u586B Key\uFF0C\u6216\u5207\u6362\u4E3A Edge / \u672C\u5730 VITS / Kokoro",
  ttsProbeAuthFail: "\u6717\u8BFB\u88AB\u670D\u52A1\u7AEF\u62D2\u7EDD\uFF08\u591A\u4E3A API Key \u7F3A\u5931\u6216\u65E0\u6548\uFF09\uFF1A\u8BF7\u5230\u300C\u8BBE\u7F6E \u2192 \u8BED\u97F3\u6A21\u5F0F\u300D\u586B\u5199\u6216\u66F4\u65B0 Key\uFF0C\u6216\u5207\u6362\u4E3A\u672C\u5730\u5F15\u64CE",
  previewAuth: "\u670D\u52A1\u7AEF\u62D2\u7EDD\u9274\u6743\uFF1AAPI Key \u7F3A\u5931\u6216\u65E0\u6548",
  errRemoteTts: "\u6717\u8BFB\u670D\u52A1\u8FDE\u4E0D\u4E0A\u3001\u62A5\u9519\u6216\u592A\u6162\uFF1B\u914D\u7F6E\u4E86\u56DE\u9000\u65F6\u8FD9\u671F\u95F4\u7528\u672C\u5730\u5F15\u64CE\u6717\u8BFB",
  descVoiceKokoro: "Kokoro \u4E2D\u82F1\u97F3\u8272\uFF08103 \u4E2A\u5168\u90E8\u5217\u51FA\uFF0C\u4E0B\u62C9\u9009\u6216 \u25C0\u25B6 \u5207\u6362\uFF1B48-51 \u4E2D\u6587\u540D\uFF0C\u5176\u4F59\u6309\u7F16\u53F7+\u5B9E\u6D4B\u6027\u522B\u6807\u6CE8\uFF0C\u4E2D\u82F1\u6DF7\u8BFB\u5747\u53EF\uFF09",
  descRate: "\u6717\u8BFB\u8BED\u901F\u500D\u7387\uFF080.5 \u6162\u901F \uFF5E 2.0 \u5FEB\u901F\uFF0C1.1 \u9ED8\u8BA4\uFF1B\u8BA9\u56DE\u590D\u66F4\u7D27\u51D1\uFF09",
  descInterrupt: "\u53D1\u58F0\u6253\u65AD\u7075\u654F\u5EA6\uFF080 \u9AD8\u95E8\u69DB \u22480.3s \u786E\u8BA4 / 1 \u4E2D\u95E8\u69DB \u22480.2s / 2 \u4F4E\u95E8\u69DB \u22480.1s\uFF0C\u6700\u7075\u654F\uFF09\uFF1B\u503C\u8D8A\u4F4E\u95E8\u69DB\u8D8A\u9AD8\uFF0C\u8D8A\u96BE\u6253\u65AD",
  descBargeIn: "\u6253\u65AD\u65B9\u5F0F\uFF08detect \u81EA\u52A8\u63A2\u6D4B\u672C\u673A\u56DE\u58F0\u6D88\u9664\u72B6\u6001\u3001\u672A\u751F\u6548\u65F6\u5207\u4E3A\u6717\u8BFB\u671F\u957F\u6309\u6253\u65AD\uFF0C\u9ED8\u8BA4\uFF1Bauto \u5F3A\u5236\u81EA\u52A8\u6253\u65AD\uFF1A\u5F00\u53E3\u5373\u6253\u65AD\uFF0C\u8033\u673A/\u5B89\u9759\u73AF\u5883\u63A8\u8350\uFF1Bmanual \u624B\u52A8\u6253\u65AD\uFF1A\u5916\u653E\u63A8\u8350\u2014\u2014\u7A7A\u95F2\u65F6\u53EF\u76F4\u63A5\u8BF4\u8BDD\u6216\u8BF4\u5524\u9192\u8BCD\uFF0CAI \u6717\u8BFB\u4E2D\u4EC5\u6309\u4F4F\u9EA6\u514B\u98CE/Ctrl \u624D\u6253\u65AD\u5E76\u6536\u97F3\uFF0C\u56DE\u58F0\u4E0D\u4F1A\u8BEF\u89E6\u53D1\u81EA\u6253\u65AD\uFF09",
  bargeInDetect: "\u81EA\u52A8\u63A2\u6D4B",
  bargeInAuto: "\u81EA\u52A8",
  bargeInManual: "\u624B\u52A8",
  descEchoGate: "\u56DE\u58F0\u95E8\u63A7\u9608\u503C\uFF08dB\uFF0C\u9ED8\u8BA4 6\uFF09\uFF1A\u81EA\u52A8\u6253\u65AD\u8981\u6C42\u6B8B\u5DEE\u9AD8\u4E8E\u56DE\u58F0\u5730\u677F\u6B64\u503C\u3002\u5F53\u524D ASR \u6A21\u578B\u9ED8\u8BA4\u539F\u751F AEC \u751F\u6548\u65F6\u6B64\u95E8\u63A7\u95F2\u7F6E\uFF1BSafari / \u8033\u673A\u7B49\u65E0\u539F\u751F AEC \u73AF\u5883\u4F1A\u515C\u5E95\u751F\u6548\u3002\u5916\u653E\u4ECD\u8BEF\u6253\u65AD\u8C03\u5927\uFF088~10\uFF09\uFF0C\u592A\u96BE\u6253\u65AD\u8C03\u5C0F\uFF083~4\uFF09",
  descShortcut: "\u8FDB\u5165/\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\u7684\u5FEB\u6377\u952E\uFF08\u5F62\u5982 Ctrl+Shift+V\uFF1B\u7559\u7A7A\u7981\u7528\u5FEB\u6377\u952E\uFF0C\u53EA\u7528\u9EA6\u514B\u98CE\u6309\u94AE\uFF1B\u907F\u514D\u6D4F\u89C8\u5668\u4FDD\u7559\u7EC4\u5408\u5982 Ctrl+W/N/T\uFF09",
  vadDetected: "VAD \u68C0\u6D4B\u5230\u8BED\u97F3",
  aecOff: "\u539F\u751F\u56DE\u58F0\u6D88\u9664\u672A\u751F\u6548",
  aecOffHint: "\u6D4F\u89C8\u5668\u539F\u751F\u56DE\u58F0\u6D88\u9664\u672A\u751F\u6548\uFF08\u5916\u653E\u53EF\u80FD\u81EA\u6253\u65AD\uFF09\uFF0C\u5EFA\u8BAE\u7528\u8033\u673A\u6216\u5207\u6362\u300C\u624B\u52A8\u6253\u65AD\u300D",
  // 批 7O（ADR-0006）：detect 模式第一级探测降级提示（状态条）。
  bargeInDetectFallback: "\u672C\u673A\u56DE\u58F0\u6D88\u9664\u672A\u751F\u6548\uFF1A\u7A7A\u95F2\u53EF\u76F4\u63A5\u8BF4\uFF0C\u6717\u8BFB\u4E2D\u957F\u6309\u6253\u65AD",
  // R1 收尾（fix-client 直连 tk() 调用）：连续 3 次回声拒断的解释出口 + 快捷键非法停用提示。
  echoRejectHint: "\u56DE\u58F0\u8F83\u5F3A\uFF0C\u6253\u65AD\u53EF\u80FD\u4E0D\u7075\u654F\u2014\u2014\u8FD9\u662F\u56DE\u58F0\u9632\u62A4\u5728\u751F\u6548\uFF0C\u53EF\u6234\u8033\u673A\u6216\u6539\u7528\u300C\u624B\u52A8\u6253\u65AD\u300D",
  shortcutInvalid: "\u5FEB\u6377\u952E\u65E0\u6548\uFF0C\u5DF2\u505C\u7528\uFF08\u53EF\u5728\u8BBE\u7F6E\u91CC\u6539\u4E3A\u5982 Ctrl+Shift+V\uFF1B\u7559\u7A7A\u8868\u793A\u53EA\u7528\u9EA6\u514B\u98CE\u6309\u94AE\uFF09",
  descComposerShortcut: "\u8F93\u5165\u6846\u6709\u7126\u70B9\u65F6\u7684\u5207\u6362\u5FEB\u6377\u952E\uFF08\u9ED8\u8BA4 Alt/Option+Enter\uFF1B\u7559\u7A7A\u5219\u53EA\u5728\u8F93\u5165\u6846\u5916\u751F\u6548\uFF09",
  composerShortcutLabel: "\u8FDB\u5165 / \u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\uFF08\u8F93\u5165\u6846\u5185\uFF09",
  shortcutRecord: "\u5F55\u5236",
  shortcutRecording: "\u6309\u4E0B\u7EC4\u5408\u952E\u2026",
  shortcutCancel: "\u53D6\u6D88",
  shortcutNeedModifier: "\u9700\u8981\u81F3\u5C11\u4E00\u4E2A\u4FEE\u9970\u952E",
  shortcutUnsupportedKey: "\u53EA\u652F\u6301\u5B57\u6BCD\u3001\u6570\u5B57\u3001Enter\u3001Space\u3001Tab",
  shortcutPlaceholder: "\u70B9\u5F55\u5236\u540E\u6309\u7EC4\u5408\u952E",
  shortcutReset: "\u6062\u590D\u9ED8\u8BA4\u5FEB\u6377\u952E",
  shortcutNote: "\u8F93\u5165\u6846\u5185\u53EF\u7528 Alt/Option+Enter \u5207\u6362\uFF1B\u652F\u6301 Cmd / Ctrl / Alt / Shift \u7EC4\u5408\uFF1B\u7559\u7A7A\u8868\u793A\u53EA\u7528\u9EA6\u514B\u98CE\u6309\u94AE\u3002\u5F55\u5236\u65F6 Backspace \u6E05\u7A7A\u3001Esc \u53D6\u6D88\uFF1B\u907F\u514D\u6D4F\u89C8\u5668\u5360\u7528\u7684\u7EC4\u5408\uFF08\u5982 Cmd+W / T / N / L\uFF09\u3002\u4FEE\u6539\u540E\u7ACB\u5373\u751F\u6548\uFF0C\u65E0\u9700\u5237\u65B0\u3002",
  secShortcut: "\u5FEB\u6377\u952E",
  elapsedHint: "\u5F53\u524D\u8BED\u97F3\u4F1A\u8BDD\u5DF2\u7528\u65F6\u957F",
  botLevelsHint: "AI \u6717\u8BFB\u97F3\u91CF\uFF08\u84DD\u8272\u6761 = \u6717\u8BFB\uFF0C\u7EFF\u8272\u6761 = \u9EA6\u514B\u98CE\uFF09",
  interruptConfirm: "\u6253\u65AD\u786E\u8BA4",
  sev0: "0 \u9AD8\u95E8\u69DB",
  sev1: "1 \u4E2D",
  sev2: "2 \u4F4E",
  // 数值单位（设置卡片「当前生效值」用：中文汉字单位、英文国际缩写，避免「1500 ms」直出）
  unitMs: "\u6BEB\u79D2",
  unitMin: "\u5206\u949F",
  unitDb: "\u5206\u8D1D",
  descSilence: "\u8BF4\u5B8C\u6574\u4E00\u53E5\u7684\u9759\u97F3\u505C\u987F\u6BEB\u79D2\u6570\uFF08\u9ED8\u8BA4 1500 \u6BEB\u79D2\uFF0C\u7ED9\u601D\u8003\u505C\u987F\u7559\u7A7A\u95F4\uFF1B\u81F3\u5C11 250ms \u8BED\u97F3\u624D\u5224\u53E5\uFF0C\u9632\u77ED\u4FC3\u566A\u58F0\u8BEF\u89E6\u53D1\uFF09",
  descIdle: "\u65E0\u6D3B\u52A8\u81EA\u52A8\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\u7684\u5206\u949F\u6570\uFF08\u9ED8\u8BA4 5\uFF1B\u9000\u51FA\u524D 30 \u79D2\u4F1A\u6709\u5012\u6570\u9884\u8B66\uFF09",
  descModelHost: "ASR \u6A21\u578B\u4E0B\u8F7D\u6E90\uFF08\u5B98\u65B9\u6E90 / \u56FD\u5185\u955C\u50CF\uFF0C\u6216\u9009\u300C\u81EA\u5B9A\u4E49\u300D\u586B\u4EFB\u610F\u955C\u50CF\uFF09",
  descAutoSend: "\u9759\u97F3\u5230\u70B9\u81EA\u52A8\u53D1\u9001\uFF08\u8FDE\u7EED\u591A\u6BB5\u62FC\u6210\u4E00\u6761\uFF1B\u5173=\u53EA\u8FDB\u8349\u7A3F\uFF1B\u8BF4\u8BDD\u8FC7\u7A0B\u4E2D\u6309\u4F4F Ctrl \u53EF\u7ACB\u5373\u53D1\u9001\uFF0Chold \u6A21\u5F0F\u677E\u624B\u5373\u53D1\u9001\uFF09",
  // 批 7N 重做 5/5：明确「开启后下次进入语音会话即生效」——消除「点完为何不立即恢复」的预期差。
  descAutoResume: "\u5207\u6362\u56DE\u4E0A\u6B21\u8BED\u97F3\u4F1A\u8BDD\u65F6\u81EA\u52A8\u6062\u590D\u8BED\u97F3\u6A21\u5F0F\uFF08\u9ED8\u8BA4\u5173\uFF1B\u5F00\u542F\u540E\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u4F1A\u8BDD\u5373\u751F\u6548\u2014\u2014\u81EA\u52A8\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F + \u6062\u590D\u4E0A\u6B21\u4F1A\u8BDD\uFF1B\u5173\u95ED\u5219\u9700\u624B\u52A8\u6309 Ctrl+Shift+V \u91CD\u65B0\u8FDB\u5165\uFF09",
  descSpokenFormat: "\u8BED\u97F3\u4F1A\u8BDD\u6CE8\u5165\u53E3\u8BED\u5316\u63D0\u793A\u8BCD\uFF08\u56DE\u590D\u53E3\u8BED\u5316\u3001\u77ED\u53E5\u3001\u4E0D\u7528 Markdown \u6392\u7248\u7B26\u53F7\uFF0C\u6717\u8BFB\u66F4\u987A\u66F4\u5FEB\uFF1B\u9ED8\u8BA4\u5F00\uFF0C\u6539\u52A8\u5373\u65F6\u751F\u6548\uFF09",
  descSenseVoice: "\u8BC6\u522B\u6A21\u5F0F\uFF1A\u5F00 = \u51C6\u786E\u6A21\u5F0F\uFF08SenseVoice \u5B9A\u7A3F\uFF0C\u5E26\u6807\u70B9+\u6570\u5B57\u5F52\u4E00\u5316\uFF0C\u957F\u53E5\u5728 CPU \u4E0A\u53EF\u80FD\u7B49\u6570\u79D2\uFF09\uFF1B\u5173 = \u5FEB\u901F\u6A21\u5F0F\uFF08\u6D41\u5F0F\u7ED3\u679C\u76F4\u63A5\u5B9A\u7A3F\uFF0C\u4E0D\u7B49 228MB \u91CD\u8BD1\u6A21\u578B\uFF0C\u51C6\u786E\u5EA6\u7565\u964D\uFF09",
  recognizingSec: "\u8BC6\u522B\u4E2D\u2026 {sec}s",
  descToolBeep: '\u5DE5\u5177\u8C03\u7528\u63D0\u793A\u97F3\uFF08\u9ED8\u8BA4\u5173\uFF09\uFF1AAI \u601D\u8003/\u8C03\u7528\u5DE5\u5177\u65F6"\u6EF4"\u4E00\u58F0\uFF1B\u5ACC\u5435\u5C31\u4FDD\u6301\u5173\u95ED',
  descSenseITN: "SenseVoice \u6570\u5B57/\u65E5\u671F/\u683C\u5F0F\u89C4\u8303\u5316\uFF08\u9ED8\u8BA4\u5F00\uFF1B\u5173\u95ED\u540E\u8F93\u51FA\u66F4\u63A5\u8FD1\u53E3\u8BED\u539F\u6587\uFF09",
  descCaptionFontSize: "\u6D6E\u5C42\u5B57\u5E55\u5B57\u53F7\u6863\u4F4D\uFF08\u5C0F 12 / \u6807\u51C6 14 / \u5927 18 / \u7279\u5927 24 px\uFF1B\u9ED8\u8BA4\u5C0F\u4E0E\u73B0\u72B6\u5B57\u8282\u7B49\u4EF7\uFF09",
  descCaptionMaxWidth: "\u6D6E\u5C42\u5B57\u5E55\u5BBD\u5EA6\u6863\u4F4D\uFF0850vw / 70vw / 90vw\uFF1B\u9ED8\u8BA4 70vw\uFF1B24px \u591A\u884C\u65F6\u53D7 30vh \u9AD8\u5EA6\u7EA6\u675F\u4E0D\u76D6\u8F93\u5165\u6846\uFF09",
  captionSizeS: "\u5C0F",
  captionSizeM: "\u6807\u51C6",
  captionSizeL: "\u5927",
  captionSizeXL: "\u7279\u5927",
  captionWidth50: "\u7A84",
  captionWidth70: "\u4E2D",
  captionWidth90: "\u5BBD",
  // 跳过按钮：只跳当前 TTS 句（非整段朗读）——UX 审查歧义修正。
  skipReading: "\u8DF3\u8FC7\u672C\u53E5",
  captionHistoryOpen: "\u56DE\u770B ({count})",
  captionHistoryHide: "\u6536\u8D77",
  captionDismiss: "\u5173\u95ED\u5B57\u5E55",
  tabSwitchFlushedNotice: "\u5207\u9875\u524D\u8BED\u97F3\u5DF2\u5B9A\u7A3F\u586B\u5165\u8349\u7A3F",
  sessionSwitchFlushedNotice: "\u4E0A\u4E00\u4F1A\u8BDD\u8BED\u97F3\u5DF2\u6682\u5B58\uFF0C\u5207\u56DE\u540E\u81EA\u52A8\u586B\u5165\u8349\u7A3F",
  ttsRetryingNotice: "\u6717\u8BFB\u91CD\u8BD5\u4E2D\uFF08{attempt}/{max}\uFF09\u2026",
  tabPreemptedNotice: "\u8BED\u97F3\u6A21\u5F0F\u5DF2\u88AB\u53E6\u4E00\u6807\u7B7E\u9875\u63A5\u7BA1",
  firstUseToggle: "\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\uFF0C\u505C\u987F\u81EA\u52A8\u586B\u5165\u5E76\u53D1\u9001\uFF1BAI \u6717\u8BFB\u65F6\u5F00\u53E3\u6216\u957F\u6309\u9EA6\u514B\u98CE\u5373\u53EF\u6253\u65AD",
  firstUseHold: "\u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\u6216\u957F\u6309 Ctrl \u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF1B\u6309 Esc \u6216\u4E0A\u6ED1\u53EF\u53D6\u6D88\u672C\u53E5",
  firstUseHoldMac: "\u6309\u4F4F\u9EA6\u514B\u98CE\u6309\u94AE\uFF0C\u6216\u957F\u6309\u952E\u76D8\u5DE6\u4E0B\u89D2 \u2303 Control\uFF08Ctrl\uFF0C\u975E \u2318 Command\uFF09\u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF1BEsc \u53D6\u6D88",
  firstUseOnce: "\u76F4\u63A5\u8BF4\u51FA\u4E00\u53E5\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF0CAI \u6717\u8BFB\u5B8C\u81EA\u52A8\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F",
  firstUseWake: "\u5148\u8BF4\u5524\u9192\u8BCD\u300C{wake}\u300D\u5F00\u542F\u8BC6\u522B\uFF08\u4E5F\u53EF\u8FDE\u7740\u6307\u4EE4\u4E00\u8D77\u8BF4\uFF09",
  modeInlineToggle: "\u8FDB\u5165\u540E\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF1B\u8BF4\u8BDD\u65F6\u6309\u4F4F Ctrl \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001",
  modeInlineToggleMac: "\u8FDB\u5165\u540E\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\uFF0C\u505C\u987F\u81EA\u52A8\u53D1\u9001\uFF1B\u8BF4\u8BDD\u65F6\u6309\u4F4F \u2303 Control \u677E\u5F00\u53EF\u7ACB\u5373\u53D1\u9001",
  modeInlineHold: "\u672A\u5F00\u542F\u65F6\u53EF\u76F4\u63A5\u6309\u4F4F\u9EA6\u514B\u98CE\u8BF4\u8BDD\uFF1B\u5F00\u542F\u540E\u4E5F\u53EF\u957F\u6309\u952E\u76D8 Ctrl \u8BF4\u8BDD\u3001\u677E\u5F00\u53D1\u9001\uFF0CEsc \u53D6\u6D88",
  modeInlineHoldMac: "\u672A\u5F00\u542F\u65F6\u53EF\u76F4\u63A5\u6309\u4F4F\u9EA6\u514B\u98CE\u8BF4\u8BDD\uFF1B\u5F00\u542F\u540E\u4E5F\u53EF\u957F\u6309\u952E\u76D8\u5DE6\u4E0B\u89D2 \u2303 Control\uFF08\u975E \u2318 Command\uFF09\u8BF4\u8BDD\u3001\u677E\u5F00\u53D1\u9001\uFF0CEsc \u53D6\u6D88",
  modeInlineOnce: "\u8FDB\u5165\u540E\u8BF4\u51FA\u4E00\u53E5\u5373\u81EA\u52A8\u53D1\u9001\uFF0C\u7B49\u672C\u8F6E\u56DE\u590D\u6717\u8BFB\u5B8C\u6BD5\u540E\u81EA\u52A8\u9000\u51FA\u8BED\u97F3\u6A21\u5F0F",
  bargeInInlineDetect: "\u81EA\u52A8\u68C0\u6D4B\u672C\u673A\u6D88\u56DE\u58F0\uFF1A\u8033\u673A/\u539F\u751F\u6D88\u56DE\u58F0\u6B63\u5E38\u65F6\u5F00\u53E3\u5373\u6253\u65AD\uFF0C\u5916\u653E\u65E0\u6D88\u56DE\u58F0\u65F6\u81EA\u52A8\u5207\u4E3A\u957F\u6309\u6253\u65AD",
  bargeInInlineAuto: "\u64AD\u653E\u56DE\u590D\u65F6\u76F4\u63A5\u5F00\u53E3\u8BF4\u8BDD\u5373\u53EF\u6253\u65AD\uFF08\u63A8\u8350\u4F69\u6234\u8033\u673A\u6216\u5B89\u9759\u73AF\u5883\u4F7F\u7528\uFF09",
  bargeInInlineManual: "\u5916\u653E\u63A8\u8350\uFF1A\u5E73\u65F6\u76F4\u63A5\u8BF4\u8BDD\uFF0CAI \u6717\u8BFB\u671F\u95F4\u9700\u6309\u4F4F\u9EA6\u514B\u98CE\u6216 Ctrl \u624D\u6253\u65AD\uFF0C\u907F\u514D\u626C\u58F0\u5668\u56DE\u58F0\u81EA\u6253\u65AD",
  bargeInInlineManualMac: "\u5916\u653E\u63A8\u8350\uFF1A\u5E73\u65F6\u76F4\u63A5\u8BF4\u8BDD\uFF0CAI \u6717\u8BFB\u671F\u95F4\u9700\u6309\u4F4F\u9EA6\u514B\u98CE\u6216 \u2303 Control \u624D\u6253\u65AD\uFF0C\u907F\u514D\u626C\u58F0\u5668\u56DE\u58F0\u81EA\u6253\u65AD",
  shortcutBuiltInNote: "\u5185\u7F6E\u6309\u952E\uFF1A\u6309\u4F4F\u8BF4\u8BDD\u4E0B\u957F\u6309 Ctrl \u8BF4\u8BDD\u3001\u677E\u5F00\u53D1\u9001\uFF1B\u6301\u7EED\u8046\u542C\u4E0B\u6309\u4F4F Ctrl \u677E\u5F00\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u6B62\u6717\u8BFB/\u53D6\u6D88\u672C\u53E5\uFF0C\u53CC\u51FB Esc \u9000\u51FA\u3002",
  shortcutBuiltInNoteMac: "\u5185\u7F6E\u6309\u952E\uFF08Mac\uFF09\uFF1A\u6309\u4F4F\u8BF4\u8BDD\u4E0B\u957F\u6309\u5DE6\u4E0B\u89D2 \u2303 Control\uFF08\u975E \u2318 Command\uFF09\u8BF4\u8BDD\u3001\u677E\u5F00\u53D1\u9001\uFF1B\u6301\u7EED\u8046\u542C\u4E0B\u6309\u4F4F \u2303 Control \u677E\u5F00\u7ACB\u5373\u53D1\u9001\uFF1B\u5355\u51FB Esc \u505C\u8BFB/\u53D6\u6D88\uFF0C\u53CC\u51FB Esc \u9000\u51FA\u3002",
  descBackchannelYield: "\u6717\u8BFB\u671F\u7528\u6237\u8BF4\u300C\u55EF/\u5BF9\u300D\u7B49\u77ED\u5E94\u7B54\u65F6\u81EA\u52A8\u8BA9\u4F4D\uFF08\u8DF3\u8FC7\u5F53\u524D TTS \u53E5 + \u77ED\u6682\u4E22\u5E27 1.5s\uFF1B\u771F\u8981\u8BF4\u5219\u539F hardBreak \u63A5\u7BA1\uFF1B\u5173 = \u4E0D\u8BA9\u4F4D\uFF0C\u884C\u4E3A\u7B49\u540C\u6539\u9020\u524D\uFF09\u3002\u4EC5\u300C\u6309\u4F4F\u8BF4\u8BDD\u300D\u6A21\u5F0F\u64AD\u653E\u671F\u53EF\u89E6\u53D1\uFF1A\u300C\u6301\u7EED\u8046\u542C\u300D\u6A21\u5F0F\u64AD\u653E\u671F\u4E0D\u8BC6\u522B\u8BED\u97F3\uFF0C\u5F00\u53E3\u8BF4\u8BDD\u6309\u6253\u65AD\u5904\u7406",
  // Issue #15 批 1 / ADR-0012：打断语音抢救。
  descBargeInSalvage: "AI \u6717\u8BFB\u65F6\u4F60\u5F00\u53E3\u6253\u65AD\uFF1A\u81EA\u52A8\u4FDD\u7559\u4ECE\u5F00\u53E3\u5230\u6253\u65AD\u751F\u6548\u4E4B\u95F4\u4F60\u8BF4\u7684\u8BDD\uFF0C\u5E76\u5165\u8BC6\u522B\u7EE7\u7EED\u53D1\u9001\uFF08\u4FEE\u300C\u6253\u65AD\u5403\u53E5\u300D\uFF1B\u5173 = \u4E22\u5F03\u6253\u65AD\u524D\u8BED\u97F3\u2014\u2014\u4EC5\u5916\u653E\u4E14\u65E0\u56DE\u58F0\u6D88\u9664\u7684\u73AF\u5883\u5EFA\u8BAE\u5173\uFF09",
  descAsrReplacements: '\u7528\u6237\u7EA0\u9519\u8BCD\u8868\uFF08JSON \u6570\u7EC4 [{from:["\u542C\u9519\u5199\u6CD5"],to:"\u60F3\u8981\u5199\u6CD5"}]\uFF0C\u8F6C\u5199\u540E\u7EDF\u4E00\u6539\u5199\uFF1B\u8BBE\u7F6E\u5361\u7247\u53EF\u89C6\u5316\u589E\u5220\u4E0E\u5BFC\u5165\u5BFC\u51FA\uFF0C\u89C4\u5219\u540E\u65B9\u6570\u5B57\u4E3A\u300C\u672C\u6B21\u751F\u6548\u4EE5\u6765\u300D\u547D\u4E2D\u6B21\u6570\uFF09',
  descLlmCorrect: "\u53D1\u9001\u524D\u7528\u5927\u6A21\u578B\u5BF9\u6574\u6761\u8BED\u97F3\u6587\u672C\u505A\u4E00\u6B21\u7EA0\u9519\uFF08\u53EA\u6539\u9519\u522B\u5B57/\u540C\u97F3\u5B57/\u6807\u70B9\uFF0C\u4FDD\u6301\u539F\u610F\uFF1B\u9700\u5BBF\u4E3B\u5DF2\u914D\u7F6E\u9ED8\u8BA4\u6A21\u578B\uFF0C\u672A\u914D\u7F6E\u5219\u81EA\u52A8\u7528\u539F\u6587\uFF09\u3002\u5F00 = \u6BCF\u6761\u6D88\u606F\u591A\u4E00\u6B21\u7EA0\u9519\u7B49\u5F85\uFF1A\u901A\u5E38 1 \u79D2\u5185\uFF0C\u6700\u957F\u7EA6 10 \u79D2\uFF1B\u6BCF\u5206\u949F\u6700\u591A 10 \u6B21\uFF0C\u8BED\u97F3\u6A21\u5F0F\u5173\u95ED\u6216\u89E6\u53D1\u9650\u6D41\u65F6\u6309\u539F\u6587\u53D1\u9001\u3002\u7EA0\u9519\u5931\u8D25\u6216\u8F93\u51FA\u5F02\u5E38\u540C\u6837\u81EA\u52A8\u7528\u539F\u6587",
  descYieldMs: "\u8BA9\u4F4D\u8BED\u4E49\u89E6\u53D1\u540E\u7B49\u5F85\u65F6\u957F\uFF08\u6BEB\u79D2\uFF0C500-3000\uFF0C\u9ED8\u8BA4 1500\uFF1B\u7A97\u53E3\u5185\u7528\u6237\u771F\u8981\u8BF4\u5219\u539F hardBreak \u63A5\u7BA1\uFF0C\u7A97\u53E3\u5230\u70B9\u81EA\u52A8\u6062\u590D\u64AD\u653E\uFF09\u3002\u4EC5\u300C\u6309\u4F4F\u8BF4\u8BDD\u300D\u6A21\u5F0F\u64AD\u653E\u671F\u53EF\u89E6\u53D1",
  descMode: "\u4EA4\u4E92\u6A21\u5F0F\uFF08toggle \u6301\u7EED\u8046\u542C+\u9759\u97F3\u65AD\u53E5 / hold \u6309\u4F4F\u8BF4\u8BDD / once \u8BF4\u5B8C\u4E00\u6BB5\u3001\u7B49\u56DE\u590D\u6717\u8BFB\u5B8C\u518D\u81EA\u52A8\u9000\u51FA\uFF09",
  modeToggle: "\u6301\u7EED\u8046\u542C",
  modeHold: "\u6309\u4F4F\u8BF4\u8BDD",
  modeOnce: "\u8BF4\u5B8C\u5C31\u5173",
  stopReading: "\u505C\u6B62\u6717\u8BFB",
  readAloudLabel: "\u6717\u8BFB\u56DE\u590D",
  readAloudVoice: "\u8BED\u97F3\u6A21\u5F0F",
  readAloudAlways: "\u603B\u662F",
  readAloudOff: "\u5173\u95ED",
  descReadAloud: "\u8BED\u97F3\u6A21\u5F0F=\u53EA\u5728\u8BED\u97F3\u6A21\u5F0F\u91CC\u6717\u8BFB\uFF08\u9ED8\u8BA4\uFF09\uFF1B\u603B\u662F=\u5F53\u524D\u4F1A\u8BDD\u7684\u6BCF\u6761\u56DE\u590D\u90FD\u6717\u8BFB\uFF08\u542B\u6253\u5B57\u53D1\u9001\u7684\uFF09\uFF1B\u5173\u95ED=\u4ECE\u4E0D\u6717\u8BFB",
  showCaptionsLabel: "\u5B57\u5E55\u6D6E\u5C42",
  descShowCaptions: "\u6717\u8BFB\u65F6\u5728\u53F3\u4E0B\u89D2\u663E\u793A\u5F53\u524D\u53E5\u5B50\u7684\u5B57\u5E55\u6D6E\u5C42",
  showStatusBarLabel: "\u72B6\u6001\u6761",
  descShowStatusBar: "\u5728\u8F93\u5165\u6846\u4E0A\u65B9\u663E\u793A\u8BED\u97F3\u72B6\u6001\u6761\uFF08\u6CE2\u5F62\u3001\u8BC6\u522B\u6587\u5B57\u3001\u8BA1\u65F6\u3001\u63D0\u793A\u3001\u9000\u51FA\uFF09\uFF1B\u5173\u95ED\u540E\u72B6\u6001\u53EA\u5728\u9EA6\u514B\u98CE\u6309\u94AE\u4E0A\u663E\u793A",
  descWakeWord: "\u5524\u9192\u8BCD\uFF08\u9ED8\u8BA4\u5173\uFF1B\u5982\u300C\u4F60\u597D\u5C0FD\u300D\uFF09\uFF1A\u8BF4\u51FA\u8BCD\u5934\u624D\u8FDB\u5165\u8BC6\u522B\uFF0C\u907F\u514D\u8BEF\u89E6\u3002\u53EF\u4E0E\u547D\u4EE4\u8FDE\u8BF4\uFF08\u300C\u4F60\u597D\u5C0FD\uFF0C\u5E2E\u6211\u67E5\u5929\u6C14\u300D\u2014\u2014\u8BCD\u5934\u4F1A\u81EA\u52A8\u5265\u6389\u3001\u4E0D\u8FDB\u6D88\u606F\uFF09\uFF1B\u6BCF\u53E5\u65AD\u53E5\u6216\u6253\u65AD\u540E\u9700\u91CD\u8BF4\uFF1B\u4EC5\u6301\u7EED\u8046\u542C/\u8BF4\u5B8C\u5C31\u5173\u6A21\u5F0F\u751F\u6548\uFF08\u6309\u4F4F\u8BF4\u8BDD hold \u6A21\u5F0F\u4E0B\u4E0D\u751F\u6548\uFF1Bmanual \u624B\u52A8\u6253\u65AD\u6216 detect \u56DE\u843D manual \u65F6\uFF0C\u7A7A\u95F2\u671F\u5524\u9192\u8BCD\u7167\u5E38\u751F\u6548\uFF0C\u6717\u8BFB\u671F\u6309\u4F4F\u9EA6\u514B\u98CE/Ctrl \u6253\u65AD\uFF09\u3002\u5339\u914D\u5E26\u5BB9\u9519\uFF08\u540C\u97F3\u5B57 / \u524D\u5BFC\u8BED\u6C14\u8BCD\uFF09\uFF0C\u5EFA\u8BAE 3-4 \u5B57\uFF1B\u975E\u4E13\u7528 KWS \u5F15\u64CE\uFF0C\u5608\u6742\u73AF\u5883\u53EF\u80FD\u5EF6\u8FDF\u6216\u8BEF\u6FC0\u6D3B",
  wakePlaceholder: "\u5982\uFF1A\u4F60\u597D\u5C0FD",
  settingsCardDesc: "\u672C\u5730\u8BC6\u522B\u3001\u9010\u53E5\u6717\u8BFB\u3001\u5F00\u53E3\u5373\u53EF\u6253\u65AD\uFF1B\u56DB\u6BB5\u8BBE\u7F6E\uFF0C\u6539\u5B8C\u81EA\u52A8\u4FDD\u5B58\u3002",
  settingsEffectiveNote: "\u751F\u6548\u65F6\u673A\u5206\u56DB\u6863\uFF1A\u2460 \u5373\u65F6\u2014\u2014\u6717\u8BFB\u5F15\u64CE / \u97F3\u8272 / \u8BED\u901F / Kokoro \u6A21\u578B\u7CBE\u5EA6\uFF08\u5DF2\u7F13\u5B58\u5219\u5373\u65F6\uFF0C\u5426\u5219\u4E0B\u6B21\u4E0B\u8F7D\uFF09/ \u53E3\u8BED\u5316\u63D0\u793A\u8BCD\uFF08\u5BF9\u540E\u7EED\u56DE\u590D\u751F\u6548\uFF09/ \u6717\u8BFB\u56DE\u590D / \u72B6\u6001\u6761 / \u5B57\u5E55\u6D6E\u5C42 / \u4EA4\u4E92\u6A21\u5F0F / \u81EA\u52A8\u53D1\u9001 / \u5FEB\u6377\u952E / \u6A21\u578B\u955C\u50CF\uFF08\u4E0B\u6B21\u4E0B\u8F7D\u5C1D\u8BD5\u5373\u751F\u6548\uFF09\uFF1B\u2461 \u4E0B\u6B21\u8BC6\u522B\u65F6\u2014\u2014\u5B9A\u7A3F\u91CD\u8BD1\uFF08SenseVoice\uFF09/ \u9006\u6587\u672C\u5F52\u4E00\u5316\uFF1B\u2462 \u4E0B\u4E00\u6BB5\u8BDD\u2014\u2014\u9759\u97F3\u5224\u5B9A\u65F6\u957F\uFF08\u65AD\u53E5\u7AEF\u70B9\uFF1B\u53D1\u9001\u7B49\u5F85\u56FA\u5B9A 1.2 \u79D2\u4E0D\u53D7\u5F71\u54CD\uFF09\uFF1B\u2463 \u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u2014\u2014\u6253\u65AD\u7075\u654F\u5EA6 / \u6253\u65AD\u65B9\u5F0F / \u56DE\u58F0\u95E8\u63A7 / \u81EA\u52A8\u6062\u590D / \u5524\u9192\u8BCD / \u5DE5\u5177\u63D0\u793A\u97F3 / \u5B57\u5E55\u5B57\u53F7 / \u5B57\u5E55\u5BBD\u5EA6 / \u77ED\u5E94\u7B54\u8BA9\u4F4D / \u8BA9\u4F4D\u7A97\u53E3 / \u6253\u65AD\u8BED\u97F3\u62A2\u6551 / LLM \u7EA0\u9519 / \u7A7A\u95F2\u65F6\u957F\u3002\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u624D\u751F\u6548\u7684\u9879\u4F1A\u5217\u5728\u5361\u7247\u9876\u90E8\uFF08\u542B\u5F53\u524D\u751F\u6548\u503C\uFF09\u3002",
  effectivePending: "\u6709 {count} \u9879\u4FEE\u6539\u5C06\u5728\u4E0B\u6B21\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u65F6\u751F\u6548\uFF1A{items}",
  valueOn: "\u5F00",
  valueOff: "\u5173",
  valueQuoted: "\u300C{value}\u300D",
  effectiveItem: "{label}\uFF08\u5F53\u524D\u751F\u6548 {value}\uFF09",
  effectiveItemSep: "\u3001",
  configUnavailable: "\u914D\u7F6E\u6682\u4E0D\u53EF\u7528",
  // telemetry（P1-5 开发模式延迟埋点状态条：各段耗时标签）
  telUtteranceEnd: "\u8BF4\u5B8C",
  telEndpoint: "\u7AEF\u70B9",
  // 「提交」= 定稿上传发起；「定稿就绪」= 定稿文本可用。两者之间是宿主定稿耗时
  // （SenseVoice 整段重译），故不得都叫「定稿」——2026-11-03 补 final-ready 时改名。
  telSubmitted: "\u63D0\u4EA4",
  telFinalReady: "\u5B9A\u7A3F\u5C31\u7EEA",
  telFirstTokenLabel: "\u9996Token",
  telFirstSentence: "\u9996\u53E5",
  telFirstChunk: "\u9996chunk",
  telFirstPlayed: "\u9996\u97F3",
  // 模型管理（设置面板实时状态/重试）
  modelsTitle: "\u8BED\u97F3\u6A21\u578B",
  modelsDisabled: "\u5DF2\u5173\u95ED\uFF08\u8BBE\u7F6E\u4E2D\u5F00\u542F\uFF09",
  modelStreamingAsr: "\u6D41\u5F0F\u8BC6\u522B",
  modelVad: "\u7AEF\u70B9 VAD",
  modelSense: "\u5B9A\u7A3F\u91CD\u8BD1",
  modelsReady: "\u5C31\u7EEA",
  modelsDownloading: "{file} {percent}%",
  modelsFail: "\u4E0B\u8F7D\u5931\u8D25\uFF08{sec} \u79D2\u540E\u81EA\u52A8\u91CD\u8BD5\uFF09",
  modelsMissing: "\u672A\u4E0B\u8F7D",
  modelsRetry: "\u91CD\u8BD5\u4E0B\u8F7D",
  modelsRetrying: "\u91CD\u8BD5\u4E2D\u2026",
  modelsRetryHint: "\u955C\u50CF\u5207\u6362\u6216\u4E0B\u8F7D\u5931\u8D25\u540E\u70B9\u51FB\u7ACB\u5373\u91CD\u8BD5",
  modelsHint: "\u4E0B\u8F7D/\u8FDB\u5EA6\u5B9E\u65F6\u8DDF\u8FDB\uFF1B\u5931\u8D25\u81EA\u52A8\u9000\u907F 60s \u91CD\u8BD5\u3002\u955C\u50CF\u6E90\u5207\u6362\u540E\u70B9\u300C\u91CD\u8BD5\u4E0B\u8F7D\u300D\u7ACB\u5373\u751F\u6548\uFF1B\u4E5F\u53EF\u7528 npm run prefetch \u9884\u4E0B\u8F7D\u3002",
  modelActionFailed: "\u64CD\u4F5C\u6CA1\u6709\u751F\u6548\uFF1A\u5BBF\u4E3B\u672A\u63A5\u53D7\uFF08\u7A0D\u540E\u91CD\u8BD5\uFF0C\u6216\u67E5\u770B\u5BBF\u4E3B\u65E5\u5FD7\uFF09",
  // 朗读引擎状态（设置面板内联展示）
  engineLoading: "\u52A0\u8F7D\u4E2D\u2026",
  engineReady: "\u5C31\u7EEA",
  engineError: "\u52A0\u8F7D\u5931\u8D25",
  errKokoroNeedsNode: "\u672C\u5730 Kokoro \u65E0\u6CD5\u5728\u5B98\u65B9\u684C\u9762\u7AEF\uFF08Electron\uFF09\u5185\u76F4\u63A5\u8FD0\u884C\uFF1A\u8BF7\u5728\u7CFB\u7EDF PATH \u4E0A\u5B89\u88C5 Node.js \u226518\uFF08\u6216\u8BBE\u73AF\u5883\u53D8\u91CF DSHVM_NODE \u6307\u5411\u5B83\uFF09\uFF0C\u6216\u628A\u6717\u8BFB\u5F15\u64CE\u5207\u6362\u4E3A Edge / \u672C\u5730 VITS\u3002",
  ttsModelsMissing: "\u672C\u5730\u6A21\u578B\u672A\u5C31\u7EEA",
  ttsDownload: "\u4E0B\u8F7D",
  ttsDelete: "\u5220\u9664",
  ttsDownloading: "\u4E0B\u8F7D\u4E2D\u2026",
  ttsDeleting: "\u5220\u9664\u4E2D\u2026",
  ttsDownloadHint: "\u4E0B\u8F7D\u8BE5\u5F15\u64CE\u7684\u672C\u5730\u6A21\u578B\uFF1B\u4E0B\u8F7D\u5B8C\u6210\u540E\u7ACB\u5373\u5C31\u7EEA\uFF0C\u53EF\u8BD5\u542C/\u6717\u8BFB",
  ttsDeleteHint: "\u5220\u9664\u672C\u5730\u6A21\u578B\uFF08\u91CA\u653E\u7A7A\u95F4\uFF1B\u4E0B\u6B21\u4F7F\u7528\u4F1A\u81EA\u52A8\u91CD\u65B0\u4E0B\u8F7D\uFF09",
  dataFlowHint: "\u6570\u636E\u6D41\u5411\uFF1AASR \u8BC6\u522B\uFF08zipformer2+SenseVoice\uFF09\u59CB\u7EC8\u672C\u5730\uFF1BTTS \u6717\u8BFB\u53D6\u51B3\u4E8E\u5F15\u64CE\uFF08edge=\u5FAE\u8F6F\u4E91\u7AEF\uFF0Copenai/mimo=\u7B2C\u4E09\u65B9\u4E91\u7AEF\uFF0Cvits/kokoro=\u672C\u5730\uFF09",
  kokoroModelInt8: "int8\uFF08\u9ED8\u8BA4\uFF09",
  kokoroModelFp32: "fp32\uFF08\u97F3\u8D28\u66F4\u597D\uFF09",
  descKokoroModel: "Kokoro \u6A21\u578B\u7CBE\u5EA6\uFF1Aint8 \u4F53\u79EF\u5C0F/\u52A0\u8F7D\u5FEB\uFF08\u7EAF CPU \u670D\u52A1\u5668\u6216\u4F4E\u5E26\u5BBD\u63A8\u8350\uFF0C\u9ED8\u8BA4\uFF09\uFF1Bfp32 \u97F3\u8D28\u66F4\u597D\u4F46\u7EA6 311MB\u3001\u66F4\u6162\uFF08\u6709\u72EC\u7ACB\u663E\u5361\u6216\u5927\u5185\u5B58\u673A\u5668\u63A8\u8350\uFF09\u3002\u4E24\u6863\u5171\u7528\u540C\u4E00\u5957 103 \u97F3\u8272\uFF0C\u5207\u6362\u5373\u65F6\u751F\u6548\u3002",
  // 设置分组标题
  secRead: "\u6717\u8BFB\u4E0E\u97F3\u8272",
  secInterrupt: "\u6253\u65AD\u4E0E\u9759\u97F3",
  secInteraction: "\u4EA4\u4E92\u4E0E\u8F93\u5165",
  secRecognition: "\u8BC6\u522B\u4E0E\u53E3\u8BED",
  secModel: "\u6A21\u578B\u4E0E\u955C\u50CF",
  telTotal: "\u5408\u8BA1",
  // Maya patch P1-5: rolling p50/p95 labels (status bar, telemetry flag only).
  telLatFinal: "\u5B9A\u7A3F",
  telLatFirstAudio: "\u9996\u97F3",
  // 字段标题镜像键（*Label 后缀）：设置行标题经 settings-form 的 tr(`${name}Label`) 取值。
  // 批 C 曾与 settings-form 的 FIELD_LABELS 中文双轨并行；整合批已删 FIELD_LABELS，
  // *Label 键现在是行标题唯一真源（R1 M-2：孪生 base 键已删，防双轨漂移复发）。
  senseITNLabel: "\u9006\u6587\u672C\u5F52\u4E00\u5316",
  captionFontSizeLabel: "\u5B57\u5E55\u5B57\u53F7",
  captionMaxWidthLabel: "\u5B57\u5E55\u5BBD\u5EA6",
  backchannelYieldLabel: "\u77ED\u5E94\u7B54\u8BA9\u4F4D",
  // Issue #15 批 1 / ADR-0012：打断语音抢救（行标题键）。
  bargeInSalvageLabel: "\u6253\u65AD\u8BED\u97F3\u62A2\u6551",
  llmCorrectLabel: "LLM \u7EA0\u9519",
  // 让位窗口（行标题键）。
  yieldMsLabel: "\u8BA9\u4F4D\u7A97\u53E3",
  // 批 G 任务 2：空闲预警 + 退出提示文案。
  idleWarn30s: "30 \u79D2\u540E\u81EA\u52A8\u9000\u51FA\uFF08\u8BBE\u7F6E\u91CC\u53EF\u8C03\u7A7A\u95F2\u65F6\u957F\uFF09",
  idleTimeoutQuit: "\u7A7A\u95F2\u8D85\u65F6\u5DF2\u81EA\u52A8\u9000\u51FA\uFF08\u8BBE\u7F6E\u91CC\u53EF\u8C03\u65F6\u957F\uFF09",
  // 批 G 任务 1：Number 校验红框 + clamp 提示。
  numberInvalid: "\u6570\u503C\u975E\u6CD5",
  numberClamped: "\u5DF2\u81EA\u52A8\u8C03\u6574\u4E3A {value}",
  // 批 H 任务 4：autoResume 关 + 切回上次语音会话时的引导提示（5s 后自动清）。
  // 批 7N 重做 2/5：明确「自动恢复」=「自动进入语音模式 + 恢复上次会话」。
  autoResumeHint: "\u300C\u81EA\u52A8\u6062\u590D\u300D= \u5F00\u542F\u540E\u5207\u6362\u56DE\u4E0A\u6B21\u8BED\u97F3\u4F1A\u8BDD\u4F1A\u81EA\u52A8\u8FDB\u5165\u8BED\u97F3\u6A21\u5F0F\u5E76\u6062\u590D\u4E0A\u6B21\u4F1A\u8BDD\uFF1B\u5173\u95ED\u5219\u9700\u624B\u52A8\u6309 Ctrl+Shift+V",
  // —— 国际化补全（字段标题/音色描述词/错误码文案/试听分类）——
  ttsEngineLabel: "\u6717\u8BFB\u5F15\u64CE",
  kokoroModelLabel: "Kokoro \u6A21\u578B\u7CBE\u5EA6",
  voiceLabel: "\u97F3\u8272",
  rateLabel: "\u8BED\u901F",
  interruptLevelLabel: "\u6253\u65AD\u7075\u654F\u5EA6",
  bargeInModeLabel: "\u6253\u65AD\u65B9\u5F0F",
  echoGateDbLabel: "\u56DE\u58F0\u95E8\u63A7",
  modeLabel: "\u4EA4\u4E92\u6A21\u5F0F",
  shortcutLabel: "\u8FDB\u5165 / \u9000\u51FA\u8BED\u97F3\u6A21\u5F0F\uFF08\u5E94\u7528\u5185\uFF09",
  wakeWordLabel: "\u5524\u9192\u8BCD",
  toolBeepLabel: "\u5DE5\u5177\u63D0\u793A\u97F3",
  autoSendLabel: "\u81EA\u52A8\u53D1\u9001",
  autoResumeLabel: "\u81EA\u52A8\u6062\u590D",
  senseVoiceLabel: "\u5B9A\u7A3F\u91CD\u8BD1",
  spokenFormatLabel: "\u53E3\u8BED\u5316\u63D0\u793A\u8BCD",
  silenceMsLabel: "\u9759\u97F3\u505C\u987F",
  idleTimeoutMinutesLabel: "\u7A7A\u95F2\u8D85\u65F6",
  modelHostLabel: "\u6A21\u578B\u955C\u50CF",
  genderFemale: "\u5973",
  genderMale: "\u7537",
  genderNeutral: "\u4E2D\u6027",
  accentMandarin: "\u7B80\u4F53\u4E2D\u6587",
  accentNortheast: "\u4E1C\u5317\u8BDD",
  accentShaanxi: "\u9655\u897F\u8BDD",
  accentCantonese: "\u7CA4\u8BED",
  accentTaiwan: "\u53F0\u6E7E\u8154",
  accentEnglish: "English",
  styleDeep: "\u6DF1\u6C89",
  styleRich: "\u6D51\u539A",
  styleClear: "\u6E05\u4EAE",
  styleMagnetic: "\u78C1\u6027",
  voiceKokoroPopularMale: "\u5E38\u7528\u7537\u58F0",
  voiceKokoroChineseFemale: "\u4E2D\u6587\u5973",
  voiceKokoroMale: "\u7537\u58F0",
  voiceKokoroFemale: "\u5973\u58F0",
  voiceKokoroGeneric: "\u97F3\u8272",
  hostOfficial: "\u5B98\u65B9\u6E90",
  hostMirror: "\u56FD\u5185\u955C\u50CF",
  engineBadgeCloud: "\u8BC6\u522B\u672C\u5730 \xB7 \u6717\u8BFB\u4E91\u7AEF",
  engineBadgeRemote: "\u8BC6\u522B\u672C\u5730 \xB7 \u6717\u8BFB\u8D70\u914D\u7F6E\u7684\u670D\u52A1",
  engineBadgeLocal: "\u8BC6\u522B\u672C\u5730 \xB7 \u6717\u8BFB\u672C\u5730",
  errRateLimited: "\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5",
  errUnknownSession: "\u8BED\u97F3\u4F1A\u8BDD\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u5F00\u542F\u8BED\u97F3\u6A21\u5F0F",
  errForbidden: "\u8BF7\u6C42\u88AB\u62D2\u7EDD\uFF08\u4EC5\u9650\u672C\u673A\u8BBF\u95EE\uFF0C\u6216\u6765\u6E90\u4E0D\u7B26\uFF09",
  errBadRequest: "\u8BF7\u6C42\u65E0\u6548",
  errMethodNotAllowed: "\u8BF7\u6C42\u65B9\u6CD5\u4E0D\u88AB\u652F\u6301",
  errEngineNotActive: "\u8BE5\u6717\u8BFB\u5F15\u64CE\u5F53\u524D\u672A\u542F\u7528",
  errModelDownload: "\u6A21\u578B\u4E0B\u8F7D\u5931\u8D25\uFF1A\u8BF7\u68C0\u67E5\u7F51\u7EDC",
  errTooManyStreams: "\u8BED\u97F3\u8FDE\u63A5\u8FC7\u591A\uFF0C\u8BF7\u5173\u95ED\u5176\u5B83\u8BED\u97F3\u9875\u9762\u540E\u91CD\u8BD5",
  errTooLarge: "\u8BF7\u6C42\u5185\u5BB9\u8FC7\u5927",
  errInternal: "\u670D\u52A1\u51FA\u9519\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
  previewNetwork: "\u8BD5\u542C\u5931\u8D25\uFF1A\u7F51\u7EDC\u4E0D\u53EF\u8FBE\uFF08Edge \u4E91\u7AEF\u9700\u8BBF\u95EE\u5FAE\u8F6F\u8BED\u97F3\u670D\u52A1\uFF09\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u4EE3\u7406",
  previewEngine: "\u8BD5\u542C\u5931\u8D25\uFF1A\u5F15\u64CE\u672A\u5C31\u7EEA\uFF08\u672C\u5730\u6A21\u578B\u4E0B\u8F7D\u4E2D\u3001\u521D\u59CB\u5316\u5931\u8D25\u6216\u5B50\u8FDB\u7A0B\u5F02\u5E38\uFF09\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u6216\u5728\u8BBE\u7F6E\u9762\u677F\u67E5\u770B TTS \u72B6\u6001",
  previewText: "\u8BD5\u542C\u5931\u8D25\uFF1A\u5408\u6210\u5F15\u64CE\u4EA7\u51FA\u7A7A\u97F3\u9891\uFF08\u97F3\u8272\u4E0E\u8BED\u79CD\u53EF\u80FD\u4E0D\u5339\u914D\uFF09\uFF0C\u8BF7\u66F4\u6362\u97F3\u8272\u6216\u68C0\u67E5\u8BED\u8A00\u8BBE\u7F6E",
  voiceHintChineseVoice: "\u63D0\u793A\uFF1A\u5F53\u524D\u662F\u4E2D\u6587\u97F3\u8272\uFF1B\u82E5\u4E3B\u8981\u7528\u82F1\u6587\u5BF9\u8BDD\uFF0C\u5EFA\u8BAE\u5728\u5217\u8868\u4E2D\u9009\u62E9\u82F1\u6587\u97F3\u8272\uFF08en-\u2026\uFF09\u3002",
  // Maya patch P0-4
  voiceHintHinglishChineseVoice: "\u8B66\u544A\uFF1A\u8BED\u97F3\u8FDB\u5EA6/\u63D0\u9192\u64AD\u62A5\u4E3A Hinglish\uFF08progressSpeech.language \u4E3A hinglish \u6216 auto\uFF09\uFF0C\u4E2D\u6587\u97F3\u8272\u8BFB\u4E0D\u51C6 Hinglish\u3002\u8BF7\u9009\u62E9\u82F1\u6587\u6216\u5370\u5730\u8BED\u97F3\u8272\uFF08\u5982 en-IN-\u2026\u3001hi-IN-\u2026\uFF09\uFF0C\u6216\u628A language \u8BBE\u4E3A en\u3002",
  deviceHintMobile: "\u672C\u8BBE\u5907\uFF1A\u624B\u673A\u3002\u6253\u65AD\u66F4\u4E25\u683C\uFF08\u56DE\u58F0\u95E8\u9650\u81F3\u5C11 9 dB\u3001\u81F3\u5C11 0.4 s \u4EBA\u58F0\uFF09\uFF0C\u4EE5\u514D\u5916\u653E\u56DE\u58F0\u81EA\u6253\u65AD\u3002\u6234\u8033\u673A\u6548\u679C\u6700\u597D\u3002",
  deviceHintSpeaker: "\u672C\u8BBE\u5907\uFF1A\u5916\u653E\u626C\u58F0\u5668\u3002\u6253\u65AD\u66F4\u4E25\u683C\uFF08\u56DE\u58F0\u95E8\u9650\u81F3\u5C11 8 dB\u3001\u81F3\u5C11 0.3 s \u4EBA\u58F0\uFF09\u3002\u6234\u8033\u673A\u6548\u679C\u6700\u597D\uFF0C\u6216\u6539\u7528\u624B\u52A8\u6253\u65AD\u3002",
  deviceHintHeadset: "\u672C\u8BBE\u5907\uFF1A\u8033\u673A\u3002\u4F7F\u7528\u4F60\u7684\u6253\u65AD\u8BBE\u7F6E\uFF0C\u4E0D\u989D\u5916\u6536\u7D27\u3002",
  voiceHintEnglishVoice: "\u63D0\u793A\uFF1A\u5F53\u524D\u662F\u82F1\u6587\u97F3\u8272\uFF0C\u6717\u8BFB\u4E2D\u6587\u56DE\u590D\u6548\u679C\u4E0D\u4F73\uFF1B\u4E2D\u6587\u5BF9\u8BDD\u5EFA\u8BAE\u9009\u62E9\u4E2D\u6587\u97F3\u8272\uFF08zh-\u2026\uFF09\u3002",
  // Maya patch P0-3: remote ASR in Settings → Voice Mode.
  secRemoteAsr: "\u8FDC\u7A0B\u8BED\u97F3\u8BC6\u522B\uFF08Maya\uFF09",
  remoteAsrBaseUrlLabel: "\u8FDC\u7A0B\u8BC6\u522B\u5730\u5740\uFF08Base URL\uFF09",
  descRemoteAsrBaseUrl: "OpenAI \u517C\u5BB9\u7684\u8BED\u97F3\u8BC6\u522B\u7AEF\u70B9\uFF0C\u901A\u5E38\u4EE5 /v1 \u7ED3\u5C3E\uFF08\u63D2\u4EF6\u81EA\u52A8\u62FC /audio/transcriptions\uFF09\uFF0C\u5982 http://192.168.0.10:8201/v1\u3002\u4EC5 http(s)\uFF0C\u5730\u5740\u91CC\u4E0D\u80FD\u5E26\u7528\u6237\u540D\u5BC6\u7801\uFF0C\u4E0D\u8DDF\u968F\u91CD\u5B9A\u5411\u3002\u7531\u5BBF\u4E3B\u8FDB\u7A0B\u53D1\u8D77\u8BF7\u6C42\uFF0C\u5C40\u57DF\u7F51\u5730\u5740\u65E0\u9700\u6253\u5F00 allowLan\uFF0C\u4F46\u4E3B\u673A\u5FC5\u987B\u5728\u5BBF\u4E3B\u914D\u7F6E allowedHosts \u4E2D\uFF08\u7A7A = \u4EC5\u672C\u673A\uFF09\u3002\u7559\u7A7A = \u5173\u95ED\u8FDC\u7A0B\u8BC6\u522B\uFF0C\u4F7F\u7528\u5185\u7F6E\u8BC6\u522B",
  remoteAsrModelLabel: "\u8FDC\u7A0B\u8BC6\u522B\u6A21\u578B",
  descRemoteAsrModel: "\u53D1\u7ED9\u8BC6\u522B\u670D\u52A1\u7684\u6A21\u578B\u540D\uFF08\u9ED8\u8BA4 maya-transcribe\uFF09",
  remoteAsrLanguageLabel: "\u8FDC\u7A0B\u8BC6\u522B\u8BED\u8A00",
  descRemoteAsrLanguage: "\u53EF\u9009\u7684\u8BED\u8A00\u63D0\u793A\uFF08\u5982 hi\uFF09\u3002\u7559\u7A7A = \u670D\u52A1\u7AEF\u9ED8\u8BA4",
  remoteAsrApiKeyLabel: "\u8FDC\u7A0B\u8BC6\u522B\u5BC6\u94A5\uFF08API Key\uFF09",
  descRemoteAsrApiKey: "Bearer \u5BC6\u94A5\uFF1B\u670D\u52A1\u7AEF\u65E0\u9274\u6743\u65F6\u7559\u7A7A\u3002\u53EA\u4FDD\u5B58\u5728\u5BBF\u4E3B\uFF080600 \u8BBE\u7F6E\u6587\u4EF6\uFF09\uFF0C\u4E0D\u4F1A\u56DE\u4F20\u6D4F\u89C8\u5668\u3002\u7559\u7A7A = \u4F7F\u7528 profile \u91CC\u7684 remoteAsr.apiKey",
  remoteAsrTimeoutMsLabel: "\u8FDC\u7A0B\u8BC6\u522B\u8D85\u65F6\uFF08\u6BEB\u79D2\uFF09",
  descRemoteAsrTimeoutMs: "\u6BCF\u6BB5\u8BED\u97F3\u7684\u8BC6\u522B\u8D85\u65F6\uFF081000\u201360000 \u6BEB\u79D2\uFF0C\u9ED8\u8BA4 15000\uFF09",
  remoteAsrOnFailureLabel: "\u8FDC\u7A0B\u8BC6\u522B\u5931\u8D25\u65F6",
  descRemoteAsrOnFailure: "\u4E22\u5F03 = \u8FD9\u53E5\u8BDD\u4E0D\u53D1\u9001\u5E76\u63D0\u793A\u4E00\u6B21\uFF08\u9ED8\u8BA4\uFF0C\u63A8\u8350\uFF09\uFF1B\u5185\u7F6E\u8BC6\u522B = \u6539\u7528\u5185\u7F6E\u4E2D\u82F1\u8BC6\u522B\u7684\u6587\u5B57\uFF08\u5370\u5730\u8BED\u4F1A\u53D8\u6210\u4E71\u7801\uFF09",
  remoteAsrOnFailureDrop: "\u4E22\u5F03",
  remoteAsrOnFailureLocal: "\u5185\u7F6E\u8BC6\u522B",
  remoteAsrHidePartialsLabel: "\u9690\u85CF\u5B9E\u65F6\u5B57\u5E55",
  descRemoteAsrHidePartials: "\u53EA\u663E\u793A\u8FDC\u7A0B\u8BC6\u522B\u7684\u5B9A\u7A3F\u6587\u5B57\uFF0C\u9690\u85CF\u5185\u7F6E\u8BC6\u522B\u7684\u5B9E\u65F6\u4E2D\u95F4\u7ED3\u679C\uFF08\u5185\u7F6E\u8BC6\u522B\u53EA\u61C2\u4E2D\u82F1\uFF0C\u5370\u5730\u8BED\u4E2D\u95F4\u7ED3\u679C\u662F\u566A\u58F0\uFF09",
  remoteAsrFailureNoticeLabel: "\u8BC6\u522B\u5931\u8D25\u63D0\u793A\u8BED",
  descRemoteAsrFailureNotice: "\u6BCF\u6B21\u8FDE\u7EED\u5931\u8D25\u65F6\u6717\u8BFB\u4E00\u6B21\u7684\u63D0\u793A\uFF08\u7559\u7A7A = \u53EA\u5728\u72B6\u6001\u6761\u63D0\u793A\uFF09",
  remoteAsrUrlInvalid: "\u5730\u5740\u65E0\u6548\uFF1A\u9700\u8981 http(s)://\u4E3B\u673A[:\u7AEF\u53E3]/\u8DEF\u5F84\uFF0C\u4E14\u4E0D\u80FD\u5E26\u7528\u6237\u540D\u5BC6\u7801",
  remoteAsrTest: "\u6D4B\u8BD5\u8FDE\u63A5",
  remoteAsrTesting: "\u6D4B\u8BD5\u4E2D\u2026",
  remoteAsrTestOk: "\u8FDE\u63A5\u6210\u529F \xB7 {ms} \u6BEB\u79D2",
  remoteAsrTestFailed: "\u8FDE\u63A5\u5931\u8D25\uFF1A{reason}",
  remoteAsrTestNotConfigured: "\u5C1A\u672A\u586B\u5199\u8FDC\u7A0B\u8BC6\u522B\u5730\u5740",
  remoteAsrTestInvalidUrl: "\u5730\u5740\u65E0\u6548",
  remoteAsrTestHttp: "\u670D\u52A1\u8FD4\u56DE HTTP {status}",
  remoteAsrTestTimeout: "\u8D85\u65F6\u65E0\u54CD\u5E94",
  remoteAsrTestRefused: "\u8FDE\u63A5\u88AB\u62D2\u7EDD\uFF08\u670D\u52A1\u672A\u542F\u52A8\u6216\u7AEF\u53E3\u4E0D\u5BF9\uFF09",
  remoteAsrTestRedirect: "\u670D\u52A1\u8981\u6C42\u91CD\u5B9A\u5411\uFF08\u51FA\u4E8E\u5B89\u5168\u5DF2\u62D2\u7EDD\uFF09",
  remoteAsrTestNetwork: "\u7F51\u7EDC\u9519\u8BEF",
  remoteAsrTestBadResponse: "\u54CD\u5E94\u4E0D\u662F\u6709\u6548\u7684 JSON",
  remoteAsrTestRateLimited: "\u6D4B\u8BD5\u592A\u9891\u7E41\uFF0C\u8BF7\u4E00\u5206\u949F\u540E\u518D\u8BD5",
  remoteAsrTestHostNotAllowed: "\u4E3B\u673A\u4E0D\u5728 allowedHosts \u5141\u8BB8\u5217\u8868\u4E2D\uFF08host_not_allowed\uFF09\uFF0C\u672A\u53D1\u51FA\u8BF7\u6C42",
  remoteAsrHostNotAllowed: "host_not_allowed\uFF1A\u8BE5\u5730\u5740\u7684\u4E3B\u673A\u4E0D\u5728\u63D2\u4EF6\u914D\u7F6E allowedHosts \u4E2D\uFF0C\u8FDC\u7A0B\u8BC6\u522B\u4F1A\u88AB\u62D2\u7EDD\u3002\u8BF7\u7BA1\u7406\u5458\u5728\u5BBF\u4E3B\u914D\u7F6E\u6587\u4EF6\u4E2D\u52A0\u5165\u8BE5\u4E3B\u673A\uFF08\u6D4F\u89C8\u5668\u91CC\u4E0D\u80FD\u4FEE\u6539\uFF09\u3002",
  // Maya patch A2/A3/A5: confirm card + voice log.
  voiceHoldRisky: "\u8BED\u97F3\u6307\u4EE4\u5DF2\u6682\u505C\uFF1A\u53EF\u80FD\u4FEE\u6539\u6216\u53D1\u9001\u5185\u5BB9\u3002\u8BF7\u68C0\u67E5\u540E\u70B9\u300C\u53D1\u9001\u300D\u3002",
  voiceHoldLong: "\u8BED\u97F3\u6307\u4EE4\u8F83\u957F\uFF1A\u8BF7\u68C0\u67E5\u540E\u70B9\u300C\u53D1\u9001\u300D\u3002",
  voiceHoldUnchecked: "\u8BED\u97F3\u68C0\u67E5\u672A\u54CD\u5E94\u3002\u8BF7\u68C0\u67E5\u6307\u4EE4\u540E\u70B9\u300C\u53D1\u9001\u300D\u3002",
  voiceHoldMatched: "\u547D\u4E2D",
  voiceHoldSend: "\u53D1\u9001",
  voiceHoldEdit: "\u7F16\u8F91",
  voiceHoldCancel: "\u53D6\u6D88",
  voiceHoldNote: "\u8BED\u97F3\u65E0\u6CD5\u53D1\u9001\u6B64\u5185\u5BB9\uFF0C\u8BF7\u70B9\u51FB\u6309\u94AE\u3002",
  voiceLogOpen: "\u8BED\u97F3\u65E5\u5FD7",
  voiceLogClose: "\u6536\u8D77\u8BED\u97F3\u65E5\u5FD7",
  voiceLogDays: "\u5929\u6570",
  voiceLogEmpty: "\u6682\u65E0\u8BB0\u5F55\u3002",
  voiceLogFailed: "\u8BED\u97F3\u65E5\u5FD7\u52A0\u8F7D\u5931\u8D25\u3002",
  voiceLogNote: "\u4EC5\u6587\u672C\uFF08\u65E0\u97F3\u9891\uFF09\uFF0C\u4FDD\u5B58\u5728\u672C\u673A {n} \u5929\u3002",
  // Maya patch A4: speaker verification.
  speakerMismatchNotice: "\u672A\u8BC6\u522B\u51FA\u4E3B\u4EBA\u7684\u58F0\u97F3\uFF1A\u8FD9\u53E5\u8BDD\u5DF2\u4E22\u5F03\uFF0C\u672A\u53D1\u9001",
  speakerUnavailableNotice: "\u58F0\u7EB9\u6821\u9A8C\u6682\u4E0D\u53EF\u7528\uFF1A\u8FD9\u53E5\u8BDD\u5DF2\u4E22\u5F03\uFF0C\u672A\u53D1\u9001",
  secSpeaker: "\u58F0\u7EB9\u9A8C\u8BC1\uFF08\u53EA\u63A5\u53D7\u4F60\u7684\u58F0\u97F3\uFF09",
  speakerDesc: "\u5F55\u5165 3 \u6BB5\u5404 5 \u79D2\u7684\u58F0\u97F3\u540E\uFF0C\u6BCF\u53E5\u8BDD\u53D1\u9001\u524D\u90FD\u4F1A\u5728\u672C\u673A\u6BD4\u5BF9\u58F0\u7EB9\uFF0C\u4E0D\u50CF\u4F60\u7684\u58F0\u97F3\u5C31\u4E22\u5F03\u5E76\u63D0\u793A\u3002\u53EA\u4FDD\u5B58\u58F0\u7EB9\u6570\u503C\uFF080600 \u6587\u4EF6\uFF09\uFF0C\u4ECE\u4E0D\u4FDD\u5B58\u5F55\u97F3\u3002\u6A21\u578B\u5728\u672C\u673A\u8FD0\u884C\u3002",
  speakerSuggest: "\u5DF2\u5F00\u542F allowLan\uFF08\u5C40\u57DF\u7F51\u53EF\u8BBF\u95EE\uFF09\uFF1A\u5EFA\u8BAE\u5F00\u542F\u58F0\u7EB9\u9A8C\u8BC1\u2014\u2014\u5728\u63D2\u4EF6\u914D\u7F6E\u4E2D\u8BBE\u7F6E speakerVerify.enabled: true\uFF0C\u5E76\u5728\u6B64\u5F55\u5165\u4F60\u7684\u58F0\u97F3\u3002",
  speakerStateOn: "\u72B6\u6001\uFF1A\u5DF2\u5F00\u542F",
  speakerStateOff: "\u72B6\u6001\uFF1A\u672A\u5F00\u542F\uFF08\u914D\u7F6E speakerVerify.enabled\uFF09",
  speakerStateNotEnrolled: "\u72B6\u6001\uFF1A\u5DF2\u5F00\u542F\uFF0C\u4F46\u8FD8\u6CA1\u6709\u5F55\u5165\u58F0\u97F3\u2014\u2014\u5728\u5F55\u5165\u524D\u6240\u6709\u8BED\u97F3\u7167\u5E38\u53D1\u9001",
  speakerEnrolledAt: "\u5DF2\u5F55\u5165 \xB7 {date}",
  speakerNotEnrolled: "\u5C1A\u672A\u5F55\u5165",
  speakerEnroll: "\u5F55\u5165\u6211\u7684\u58F0\u97F3\uFF083 \xD7 5 \u79D2\uFF09",
  speakerReenroll: "\u91CD\u65B0\u5F55\u5165",
  speakerDelete: "\u5220\u9664\u58F0\u7EB9",
  speakerCancel: "\u53D6\u6D88",
  speakerReadThis: "\u8BF7\u81EA\u7136\u5730\u8BFB\u51FA\uFF1A",
  speakerPhrase1: "\u4F60\u597D\uFF0C\u6211\u60F3\u770B\u4E00\u4E0B\u4ECA\u5929\u7684\u6D3B\u52A8\u6570\u636E\u548C\u7EBF\u7D22\u6570\u91CF\uFF0C\u8BF7\u5E2E\u6211\u6574\u7406\u4E00\u4EFD\u62A5\u544A\u3002",
  speakerPhrase2: "\u8BF7\u68C0\u67E5\u6628\u5929\u7684\u56DE\u4F20\u65E5\u5FD7\uFF0C\u7136\u540E\u544A\u8BC9\u6211\u6BCF\u4E2A\u6E20\u9053\u7684\u7ED3\u7B97\u91D1\u989D\u3002",
  speakerPhrase3: "\u660E\u5929\u4E0A\u5348\u4E4B\u524D\uFF0C\u628A\u6700\u7EC8\u62A5\u544A\u7528\u90AE\u4EF6\u53D1\u7ED9\u6240\u6709\u5BA2\u6237\uFF0C\u53EF\u4EE5\u5417\uFF1F",
  speakerRecording: "\u5F55\u97F3 {n}/3 \xB7 \u8FD8\u5269 {s} \u79D2",
  speakerProcessing: "\u6B63\u5728\u672C\u673A\u8BA1\u7B97\u58F0\u7EB9\u2026",
  speakerSaved: "\u5DF2\u4FDD\u5B58\uFF1A\u53EA\u4FDD\u5B58\u58F0\u7EB9\u6570\u503C\uFF0C\u4E0D\u4FDD\u5B58\u5F55\u97F3",
  speakerDeleted: "\u58F0\u7EB9\u5DF2\u5220\u9664",
  speakerStats: "\u9608\u503C {th} \xB7 \u5DF2\u68C0\u67E5 {checks} \u53E5 \xB7 \u4E22\u5F03 {rejects} \u53E5 \xB7 \u8017\u65F6 p95 {p95} \u6BEB\u79D2",
  speakerErrMic: "\u65E0\u6CD5\u4F7F\u7528\u9EA6\u514B\u98CE\uFF08\u8BF7\u5141\u8BB8\u9EA6\u514B\u98CE\u6743\u9650\uFF09",
  speakerErrTooShort: "\u5F55\u97F3\u592A\u77ED\uFF0C\u8BF7\u91CD\u8BD5",
  speakerErrTooQuiet: "\u51E0\u4E4E\u6CA1\u6709\u58F0\u97F3\uFF0C\u8BF7\u9760\u8FD1\u9EA6\u514B\u98CE\u518D\u8BD5",
  speakerErrInconsistent: "\u4E09\u6BB5\u5F55\u97F3\u542C\u8D77\u6765\u4E0D\u50CF\u540C\u4E00\u4E2A\u4EBA\uFF0C\u8BF7\u5728\u5B89\u9759\u5904\u91CD\u65B0\u5F55\u5165",
  speakerErrModel: "\u58F0\u7EB9\u6A21\u578B\u4E0D\u53EF\u7528\uFF08\u4E0B\u8F7D\u6216\u52A0\u8F7D\u5931\u8D25\uFF09\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5",
  speakerErrForbidden: "\u53EA\u80FD\u5728\u8FD0\u884C dsh \u7684\u7535\u8111\u672C\u673A\u4E0A\u5F55\u5165/\u5220\u9664\u58F0\u7EB9",
  speakerErrGeneric: "\u5F55\u5165\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5",
  // Maya patch E1: microphone blocked on plain HTTP (phones over Tailscale / LAN).
  micNeedsHttps: "\u9EA6\u514B\u98CE\u9700\u8981 HTTPS\uFF1A\u624B\u673A\u4E0A\u8BF7\u7528 https:// \u6253\u5F00 dsh\uFF08\u89C1 docs/maya-https-phones.md\uFF09",
  httpsWarnTitle: "\u5F53\u524D\u9875\u9762\u4E0D\u662F\u5B89\u5168\u8FDE\u63A5\uFF08HTTP\uFF09",
  httpsWarnBody: "\u6D4F\u89C8\u5668\u53EA\u5728 HTTPS \u6216 localhost \u4E0A\u5141\u8BB8\u4F7F\u7528\u9EA6\u514B\u98CE\u3002\u624B\u673A\u7ECF Tailscale / \u5C40\u57DF\u7F51\u8BBF\u95EE\u65F6\uFF0C\u8BF7\u6309 docs/maya-https-phones.md \u4E3A dsh \u914D\u7F6E HTTPS\u3002",
  // Maya patch E2: large push-to-talk pad on phones.
  pttAria: "\u6309\u4F4F\u8BF4\u8BDD\uFF1A\u6309\u4F4F\u8BF4\u8BDD\uFF0C\u677E\u5F00\u53D1\u9001\uFF0C\u4E0A\u6ED1\u53D6\u6D88",
  pttCancelHint: "\u4E0A\u6ED1\u53D6\u6D88",
  // Maya patch E5: one-click presets.
  secPresets: "\u4E00\u952E\u9884\u8BBE\uFF08Maya\uFF09",
  presetsIntro: "\u5148\u586B\u4E00\u6B21 Maya \u670D\u52A1\u5668\u5730\u5740\uFF0C\u518D\u9009\u9884\u8BBE\uFF1A\u9884\u89C8\u4F1A\u5217\u51FA\u5C06\u8981\u4FEE\u6539\u7684\u8BBE\u7F6E\uFF0C\u786E\u8BA4\u540E\u624D\u5199\u5165\uFF1B\u5199\u5165\u540E\u53EF\u64A4\u9500\u4E00\u6B21\u3002\u53EA\u80FD\u5728\u5BBF\u4E3B\u914D\u7F6E\u6587\u4EF6\u91CC\u6539\u7684\u9879\u4EE5\u6E05\u5355 + YAML \u7ED9\u51FA\uFF0C\u6D4F\u89C8\u5668\u4E0D\u4F1A\u5199\u5165\u3002\u5BC6\u94A5\u4ECE\u4E0D\u6539\u52A8\u3002",
  presetHostLabel: "Maya \u670D\u52A1\u5668\uFF08\u4E3B\u673A\u540D\u6216 IP\uFF0C\u4E0D\u5E26\u7AEF\u53E3\uFF09",
  presetHostInvalid: "\u8BF7\u586B\u5199\u4E3B\u673A\u540D\u6216 IP\uFF08\u4F8B\u5982 maya.lan\uFF09\uFF0C\u4E0D\u8981\u5E26\u7AEF\u53E3\u3001\u8DEF\u5F84\u6216\u7528\u6237\u540D\u5BC6\u7801",
  presetDefault: "\u9ED8\u8BA4\uFF08\u4E0A\u6E38\uFF09",
  presetOffice: "DGX",
  presetOffline: "\u79BB\u7EBF",
  presetRemotePhone: "\u624B\u673A\u8FDC\u7A0B",
  presetDefaultDesc: "\u6062\u590D\u4E0A\u6E38\u884C\u4E3A\uFF1A\u6E05\u7A7A\u672C\u9762\u677F\u91CC\u6240\u6709 Maya \u5B57\u6BB5\uFF0C\u6717\u8BFB\u5F15\u64CE\u56DE\u5230 Edge\uFF0C\u6062\u590D SenseVoice\u3002",
  presetOfficeDesc: "Maya \u8BC6\u522B + Maya \u6717\u8BFB\uFF1B\u6E05\u5355\uFF1AQwen \u5BF9\u8BDD\u5C42\u3001\u4E25\u683C\u8BED\u97F3\u7B56\u7565\u3001\u6D41\u5F0F\u6717\u8BFB\u3001\u56E2\u961F\u8BCD\u8868\u3001\u51FA\u7AD9\u767D\u540D\u5355\u3002",
  presetOfflineDesc: "\u529E\u516C\u5BA4\u9884\u8BBE + \u4E0D\u51FA\u5C40\u57DF\u7F51\uFF1A\u4E0D\u7528 Edge / \u4E91\u7AEF\u6717\u8BFB\uFF0C\u5173\u95ED LLM \u7EA0\u9519\uFF1B\u68C0\u67E5\u4F1A\u8BDD\u65E5\u5FD7\u4E0A\u4F20\u4E0E\u6A21\u578B\u4E0B\u8F7D\u3002",
  presetRemotePhoneDesc: "\u529E\u516C\u5BA4\u9884\u8BBE + \u624B\u673A\u6E05\u5355\uFF1AHTTPS\u3001\u6309\u4F4F\u8BF4\u8BDD\u3001allowLan\u3001\u5EFA\u8BAE\u5F00\u542F\u58F0\u7EB9\u9A8C\u8BC1\u3002",
  presetColSetting: "\u8BBE\u7F6E",
  presetColNow: "\u5F53\u524D",
  presetColAfter: "\u5E94\u7528\u540E",
  presetNoChanges: "\u9762\u677F\u8BBE\u7F6E\u5DF2\u4E0E\u8BE5\u9884\u8BBE\u4E00\u81F4\uFF0C\u65E0\u9700\u5199\u5165\u3002",
  presetChecklistTitle: "\u5BBF\u4E3B\u914D\u7F6E\u6E05\u5355\uFF08\u5728\u5BBF\u4E3B\u4E0A\u7F16\u8F91 profile \u540E\u91CD\u542F dsh\uFF09",
  presetCopy: "\u590D\u5236 YAML",
  presetCopied: "\u5DF2\u590D\u5236",
  presetApply: "\u5E94\u7528",
  presetCancel: "\u53D6\u6D88",
  presetUndo: "\u64A4\u9500\u4E0A\u6B21\u9884\u8BBE",
  presetApplied: "\u5DF2\u5199\u5165 {n} \u9879\u8BBE\u7F6E",
  presetUndone: "\u5DF2\u64A4\u9500",
  presetFailed: "\u6709\u4E00\u9879\u8BBE\u7F6E\u88AB\u62D2\u7EDD\uFF0C\u5DF2\u505C\u6B62\u5199\u5165\uFF08\u8BBE\u7F6E\u5199\u5165\u53EA\u5141\u8BB8\u5728\u5BBF\u4E3B\u672C\u673A\u8FDB\u884C\uFF09",
  presetCheckRemoveMayaYaml: "\u5220\u9664\u6216\u6E05\u7A7A profile \u4E2D\u7684 Maya \u914D\u7F6E",
  presetCheckTalker: "Qwen \u5BF9\u8BDD\u5C42\uFF08talker\uFF09",
  presetCheckStreaming: "Maya \u6D41\u5F0F\u6717\u8BFB",
  presetCheckVocabulary: "\u56E2\u961F\u8BCD\u8868 team-zappian",
  presetCheckPolicy: "\u4E25\u683C\u8BED\u97F3\u7B56\u7565\uFF08\u8BE5\u529F\u80FD\u5408\u5165\u540E\u751F\u6548\uFF09",
  presetCheckAllowedHosts: "\u51FA\u7AD9\u767D\u540D\u5355\uFF08\u8BE5\u529F\u80FD\u5408\u5165\u540E\u751F\u6548\uFF09",
  presetCheckOfflineFallback: "\u6717\u8BFB\u5931\u8D25\u65F6\u56DE\u9000\u672C\u5730\u5F15\u64CE\uFF0C\u4E0D\u7528\u4E91\u7AEF",
  presetCheckAgentModel: "\u628A dsh \u667A\u80FD\u4F53\u6A21\u578B\u6307\u5411\u5C40\u57DF\u7F51 Qwen",
  presetCheckSessionLog: "\u5173\u95ED \u8BBE\u7F6E \u2192 \u901A\u7528 \u2192 \u6570\u636E\u7BA1\u7406 \u2192\u300C\u4F7F\u7528\u5B98\u65B9\u6A21\u578B API \u65F6\u4E0A\u4F20\u4F1A\u8BDD\u65E5\u5FD7\u300D",
  presetCheckHttps: "\u4E3A dsh \u914D\u7F6E HTTPS\uFF08scripts/make-local-cert.sh\uFF09",
  presetCheckLan: "\u5141\u8BB8\u5C40\u57DF\u7F51\u8BBF\u95EE + \u624B\u673A\u6309\u4F4F\u8BF4\u8BDD\u4E0E\u5C4F\u5E55\u5E38\u4EAE",
  presetCheckSpeaker: "\u5EFA\u8BAE\u5F00\u542F\u58F0\u7EB9\u9A8C\u8BC1\uFF08\u8BE5\u529F\u80FD\u5408\u5165\u540E\uFF09",
  presetWarnSessionLogMounted: "\u5DF2\u52A0\u8F7D dsh \u4F1A\u8BDD\u65E5\u5FD7\u4E0A\u4F20\u63D2\u4EF6\uFF08session-log-deepseek\uFF09\uFF1A\u63D2\u4EF6\u770B\u4E0D\u5230\u5B83\u7684\u5F00\u5173\uFF0C\u8BF7\u786E\u8BA4 \u8BBE\u7F6E \u2192 \u901A\u7528 \u2192 \u6570\u636E\u7BA1\u7406 \u4E2D\u5DF2\u5173\u95ED\u4E0A\u4F20\u3002",
  presetWarnSessionLogUnknown: "\u65E0\u6CD5\u5224\u65AD dsh \u4F1A\u8BDD\u65E5\u5FD7\u4E0A\u4F20\u63D2\u4EF6\u662F\u5426\u52A0\u8F7D\uFF1A\u8BF7\u5728 \u8BBE\u7F6E \u2192 \u901A\u7528 \u2192 \u6570\u636E\u7BA1\u7406 \u4E2D\u786E\u8BA4\u5DF2\u5173\u95ED\u4E0A\u4F20\u3002",
  presetWarnModelDownloads: "\u672C\u5730\u6A21\u578B\uFF08VAD\u3001\u8BC6\u522B\uFF09\u9996\u6B21\u4F7F\u7528\u65F6\u4ECE Hugging Face \u4E0B\u8F7D\uFF1A\u8BF7\u5728\u8054\u7F51\u65F6\u5148\u4E0B\u8F7D\u597D\u3002",
  presetWarnAgentModel: "\u667A\u80FD\u4F53\u672C\u8EAB\u7684\u6A21\u578B\u5728 dsh \u4E2D\u914D\u7F6E\uFF1A\u82E5\u4ECD\u6307\u5411\u4E91\u7AEF API\uFF0C\u5BF9\u8BDD\u6587\u672C\u4ECD\u4F1A\u51FA\u672C\u673A\u3002",
  presetWarnNotHttps: "dsh \u5F53\u524D\u662F HTTP\uFF1A\u624B\u673A\u4E0A\u9EA6\u514B\u98CE\u4F1A\u88AB\u6D4F\u89C8\u5668\u62E6\u622A\uFF0C\u8BF7\u5148\u914D\u7F6E HTTPS\u3002",
  presetWarnProtocolUnknown: "\u65E0\u6CD5\u5224\u65AD dsh \u662F\u5426\u4E3A HTTPS\uFF08\u65E7\u7248 dsh\uFF09\uFF1A\u624B\u673A\u4E0A\u9700\u8981 HTTPS \u624D\u80FD\u7528\u9EA6\u514B\u98CE\u3002",
  presetWarnAllowLanOff: "allowLan \u4E3A\u5173\uFF1A\u624B\u673A\u65E0\u6CD5\u8BBF\u95EE\u8BED\u97F3\u63A5\u53E3\uFF08\u9700\u5728 profile \u4E2D\u5F00\u542F\uFF09\u3002"
};
var en = {
  stateVoiceMode: "Voice Mode",
  ttsNoticeFail: "Read-aloud connection failed: retrying\u2026",
  ttsSkipNotice: "One sentence failed to read and was skipped (resend the message to retry)",
  ttsUnavailableNotice: "Read-aloud keeps failing: cloud TTS is unavailable. Try again later, or switch the read-aloud engine to local VITS / Kokoro in settings",
  replayLastLabel: "Replay last sentence",
  replayTurnLabel: "Replay last reply",
  versionMismatchNotice: "UI and host builds differ (UI {client} / host {host}): host-side fixes only apply after restarting dsh. Refresh the page first; if this persists, restart the host process",
  ttsProbeFail: "Read-aloud self-check failed: the cloud endpoint may have changed, or the network is down. Switch to local/another engine in settings, then run Self-test",
  enterFail: "Failed to enter voice mode",
  disabled: "Voice mode disabled (plugin enabled=false)",
  sendFailKept: "Send failed; text kept in draft",
  micDenied: "Microphone denied: allow mic access for this site",
  micBusy: "Microphone is in use by another program \u2014 close it and retry",
  micUnavailable: "Microphone unavailable",
  recognizing: "Recognizing\u2026",
  // UX-I1 联动态：纠错在途 / 纠错放弃回退 / 附和词忽略 / 语音按钮态文案。
  correctFixing: "Correcting\u2026",
  correctAbandoned: "Original text kept in draft",
  backchannelDropped: "Backchannel ignored, not sent",
  buttonLoading: "Loading\u2026",
  buttonListening: "Listening",
  holdToTalk: "Hold to talk",
  releaseToSend: "Release to send",
  entering: "Entering\u2026",
  voiceBtn: "Voice",
  ariaActive: "Voice mode active",
  ariaEnter: "Enter voice mode",
  ariaPendingCancelHint: "activate again to cancel",
  titleHold: "Hold-to-talk mode \xB7 hold mic or Ctrl to speak, release to send; Esc cancels, double-Esc exits",
  titleHoldMac: "Hold-to-talk mode \xB7 hold mic or \u2303 Control to speak, release to send; Esc cancels, double-Esc exits",
  titleToggle: "Continuous listening \xB7 hold and release Ctrl while speaking to send now; Esc stops playback, click or double-Esc exits",
  titleToggleMac: "Continuous listening \xB7 hold and release \u2303 Control while speaking to send now; Esc stops playback, click or double-Esc exits",
  titleOnce: "One-shot mode \xB7 speak once to auto-send, exits after the reply finishes reading; click or double-Esc to exit",
  titleEnter: "Enter voice mode",
  titleEnterHold: "Hold to talk: press and hold the mic directly to speak (release to send), or use the shortcut to enter",
  titleShortcutSuffix: " (shortcut: {keys})",
  titleShortcutComposerSuffix: " (shortcut: {keys}; in composer: {composerKeys})",
  loadingModel: "Loading model\u2026",
  listening: "Listening\u2026",
  thinking: "Thinking\u2026",
  barHold: "Hold to talk \xB7 hold the mic button or Ctrl to speak, release to send (Esc cancels)",
  barHoldMac: "Hold to talk \xB7 hold the mic button or \u2303 Control to speak, release to send (Esc cancels)",
  barHolding: "Recording \u2014 release to send (slide up or press Esc to cancel)",
  barOnce: "One-shot \xB7 speak your request; sends on pause and exits after reading",
  barListening: "Voice mode \xB7 listening\u2026",
  wakeWord: "Wake word",
  sayWake: 'Say "{wake}" to start',
  reading: "Reading aloud\u2026",
  readingManual: "Reading aloud \xB7 hold mic or Ctrl to interrupt",
  readingManualMac: "Reading aloud \xB7 hold mic or \u2303 Control to interrupt",
  recognitionFail: "Recognition failed, try again",
  holdTrimmedNotice: "Hold-to-talk exceeded about 48 s: only the last part was recognised (earlier audio was dropped)",
  utteranceTooLong: "That utterance was too long (over the per-utterance limit, about a minute): skipped \u2014 please speak it again in shorter parts",
  interruptedNotice: "Playback interrupted \u2014 go ahead",
  senseDegradedNotice: "Final-pass model failed to load; temporarily using the backup recogniser (accuracy may drop slightly)",
  remoteAsrUnavailableNotice: "DGX speech recognition unavailable: that sentence was dropped and not sent",
  routerPickTarget: "Pick the session to use",
  routerConfirmSend: "Send this to that session?",
  routerSend: "Send",
  routerCancel: "Cancel",
  routerSent: "Sent to session: {title}",
  routerNotSent: "Not sent to another session",
  routerRefused: "Cannot use an archived or subagent session: {title}",
  routerNoApi: "This dsh version does not support that session action",
  routerOpened: "Switched to session: {title}",
  secDiagnostics: "Diagnostics",
  diagRefresh: "Refresh",
  diagLoading: "Loading\u2026",
  diagUnavailable: "Diagnostics unavailable",
  diagServices: "Services",
  diagBreakerOff: "circuit breaker off",
  diagColService: "Service",
  diagColState: "State",
  diagColFails: "Fails in a row",
  diagColTrips: "Trips",
  diagColLastError: "Last error",
  diagStateUp: "up",
  diagStateDown: "down",
  diagStateHalfOpen: "trial",
  diagLatency: "Latency p50 / p95 ({turns} turns)",
  diagModels: "Local model cache",
  diagDownloaded: "downloaded",
  diagMissing: "not downloaded",
  diagProviders: "Policy and stats",
  diagVersions: "Versions",
  partialFail: "Live captions temporarily unavailable (recognition channel error, retrying)",
  detectFail: "Break-in detection temporarily unavailable (detect channel error, retrying)",
  sseReconnect: "State sync disconnected, reconnecting\u2026",
  diagCopy: "Copy diagnostics",
  // Call controls (call-ui.tsx).
  callActions: "Call actions",
  callMuteSpeaker: "Mute speaker",
  callUnmuteSpeaker: "Unmute speaker",
  callMuteMic: "Mute mic",
  callUnmuteMic: "Unmute mic",
  callEnd: "End call",
  callMore: "More options",
  callExpand: "Show conversation full screen",
  callCollapse: "Back to chat",
  callMicMuted: "Mic muted",
  callSpeakerMuted: "Speaker muted (replies stay on screen)",
  callServerLabel: "DGX",
  callHideCaptions: "Hide captions",
  callShowCaptions: "Show captions",
  diagCopied: "Diagnostics copied",
  diagCopyFailed: "Copy failed (clipboard rejected by browser)",
  sessionExpired: "Voice session expired, reconnecting\u2026",
  sessionExpiredFail: "Voice session reconnect failed; please re-enter voice mode",
  modelDownloadFail: "Model download failed ({file}): check network and re-enter voice mode",
  startFail: "Voice mode failed to start: {err}",
  holdDots: "Hold to talk\u2026",
  exit: "Exit",
  micMoreMenu: "Voice quick settings",
  configUnavailableNote: " (settings document not ready; retrying \u2014 the panel will appear when it is).",
  previewNameFirst: "Enter a voice ShortName first",
  previewDisabled: "Voice mode disabled (plugin enabled=false); preview unavailable",
  // 批 G 任务 6：本地 TTS 引擎未下载模型时禁用试听按钮 + 提示。
  previewModelMissing: "Download the local model first (see the engine status above)",
  previewModelLoading: "Local model is downloading \u2014 please wait",
  previewPlayFail: "Preview failed: cannot play this voice",
  previewAutoplay: "Autoplay blocked \u2014 click preview again",
  previewCheck: "Preview failed: check network or ShortName",
  previewRateLimited: "Preview too frequent \u2014 wait a few seconds (20/min limit)",
  previewTimeout: "Synthesis timed out: model still loading, retry in a few seconds",
  previewBtnTitle: "Preview voice (current rate)",
  synthesizing: "Synthesizing\u2026",
  preview: "Preview",
  // E1 online presets.
  openaiPresetLabel: "Online preset",
  descOpenaiPreset: "Pick a preset to auto-fill base URL and model (usually just enter the API key); choose Custom to enter your own URL/model, or Follow config file to use profile openaiTts values. Click Test read-aloud to test inline",
  presetCustom: "Follow the config file",
  presetCustomCustom: "Custom (fill below)",
  presetCustomHint: "With this selected, configure any OpenAI-compatible service in the Endpoint / Model / API key fields below",
  openaiAdvancedShow: "Custom endpoint / fallback API key",
  openaiAdvancedHide: "Hide advanced overrides",
  voiceServerDefaultOption: "Server default voice",
  presetCosy: "SiliconFlow \xB7 CosyVoice2",
  presetFish: "SiliconFlow \xB7 Fish Speech 1.5",
  presetCosyNote: "About $7.15 per million UTF-8 bytes, ~150ms; text goes to api.siliconflow.cn",
  presetFishNote: "About $15 per million UTF-8 bytes (billed per UTF-8 byte); text goes to api.siliconflow.cn",
  presetOpenrouter: "OpenRouter \xB7 OpenAI TTS",
  presetOpenrouterNote: "Billed through the selected model; text goes to openrouter.ai; OpenAI terms require disclosing that the voice is AI-generated",
  presetOpenaiOfficial: "OpenAI official \xB7 gpt-4o-mini-tts",
  presetOpenaiOfficialNote: "Billed at OpenAI list prices; text goes to api.openai.com; OpenAI terms require disclosing that the voice is AI-generated",
  presetGroq: "Groq \xB7 PlayAI TTS",
  presetGroqNote: "Billed at Groq prices; text goes to api.groq.com; English voices such as Fritz-PlayAI",
  presetSelfKokoro: "Self-hosted \xB7 Kokoro-FastAPI",
  presetSelfKokoroNote: "Local server (default 127.0.0.1:8880); no per-call fee; text stays on your network. You must deploy it first",
  presetSelfVllm: "Self-hosted \xB7 vLLM-Omni",
  presetSelfVllmNote: "Local server (default 127.0.0.1:8000); no per-call fee; text stays on your network. You must deploy it first",
  presetKeyNote: "After picking one, fill the API Key field below (the profile openaiTts.apiKey/apiKeys still work). The key stays on the host and is never sent back to the browser",
  presetKeySaved: "Saved (panel)",
  presetKeyFromConfig: "Configured (profile)",
  presetKeyMissing: "No key",
  presetDataMissing: "Preset data not loaded (host /presets unavailable): restart the host or reload the page",
  presetReload: "Reload presets",
  // 2026-11-19: online TTS is configurable from the settings card (URL/model/key), no profile YAML edit needed.
  openaiBaseUrlLabel: "Endpoint (base URL)",
  descOpenaiBaseUrl: "OpenAI-compatible endpoint, usually ending in /v1 (the plugin appends /audio/speech). Empty = use the preset or the profile openaiTts.baseUrl",
  openaiModelLabel: "Model",
  descOpenaiModel: "TTS model on that endpoint, e.g. gpt-4o-mini-tts or FunAudioLLM/CosyVoice2-0.5B. Empty = use the preset or the profile",
  openaiApiKeyLabel: "API key",
  descOpenaiApiKey: "The key stays on the host (0600 settings file); it is never sent back to the browser and never logged. Empty = use the profile openaiTts.apiKeys[preset]/apiKey; a value here overrides it",
  openaiApiKeysLabel: "Per-preset keys (follow the preset)",
  descOpenaiApiKeys: "One key per online preset: whichever preset is selected uses its own key. Empty entries fall back to the global key above, then the profile. Host-side only",
  mimoApiKeyLabel: "MiMo API key",
  descMimoApiKey: "Xiaomi MiMo key (sent as the api-key header, not Bearer). Host-side only; empty = use the profile mimoTts.apiKey",
  secretSaved: "Saved",
  secretFromConfig: "Configured (config file)",
  secretSaveFailed: "Save failed: the host did not accept it (check for policy restrictions)",
  secretKeep: "Saved (leave empty to keep)",
  secretClear: "Clear",
  secretClearing: "Clearing\u2026",
  secretHintBrowser: "Typed values go straight to the local host and are stored with 0600; never written to chat or logs",
  secretPlaceholderEmpty: "Paste the key (after saving only Saved is shown)",
  secretCleared: "Cleared",
  secretClearedConfigRemains: "Removed the key from settings; the config file (openaiTts/mimoTts) still has one and will keep using it",
  // P1-4 dictation-only preset.
  // P1-3 correction wordlist.
  replTitle: "Correction wordlist",
  replFromPh: "Misheard spellings, comma-separated",
  replToPh: "Wanted spelling",
  replAdd: "Add",
  replDelete: "Del",
  replEmpty: "No rules yet",
  replHits: "hits",
  replExport: "Export",
  replImport: "Import",
  replInvalid: "Invalid rule: non-empty from and to, comma-separate multiple spellings",
  replBadFile: "File is not a valid wordlist JSON (array [{from[], to}], max 200 rules)",
  replUnreadable: "The stored wordlist is unreadable or over the limit; editing is disabled to avoid overwriting it. Export a backup first, then import a new wordlist",
  replSaveFail: "Save failed (nothing was written); rules unchanged. Check whether the plugin is disabled or the settings store is read-only",
  replTooLarge: "Wordlist is too large (over ~12KB): reduce the number of rules or shorten the spellings",
  // P1-1 self-test: separate synthesis / playback verdicts.
  selftestTitle: "Test read-aloud",
  selftestHint: "Synthesize and play once: it speaks on success, and points to the engine, key or network on failure",
  selftestRun: "Test read-aloud",
  selftestRunning: "Testing\u2026",
  selftestSynth: "Synthesis",
  selftestPlay: "Playback",
  selftestOk: "OK",
  selftestFail: "Failed",
  selftestCheck: "Self-test failed: check network, engine status, or voice name",
  selftestTimeout: "Synthesis timed out: model still loading, retry self-test in a few seconds",
  selftestAutoplay: "Browser blocked autoplay \u2014 run self-test again",
  selftestRateLimited: "Preview requests are rate limited (20/min shared with Preview): wait a few seconds and run self-test again",
  selftestDisabled: "Voice mode is disabled (plugin enabled=false), so the self-test cannot run",
  switchToLocalTts: "Switch to local Kokoro (first use downloads ~109MB, then works offline)",
  custom: "Custom",
  voicePrev: "Previous voice",
  voiceNext: "Next voice",
  descVoice: "Edge cloud voices (auto-loads all Microsoft voices; common Chinese voices pinned on top; \u25C0\u25B6 or dropdown; custom ShortName allowed)",
  descVoiceLocal: "Local voice (vits, all 5 speakers listed; dropdown or \u25C0\u25B6; no custom needed)",
  descTtsEngine: "Local VITS (Chinese only) / Local Kokoro (Chinese + English) / Edge cloud (most natural, text sent to Microsoft) / OpenAI-compatible server (self-hosted or hosted, text sent to the configured URL) / Xiaomi MiMo (TTS series free for a limited time, text sent to Xiaomi)",
  engineVits: "Local VITS",
  engineKokoro: "Local Kokoro",
  engineEdge: "Edge cloud",
  engineOpenai: "OpenAI-compatible",
  engineMimo: "Xiaomi MiMo",
  descVoiceOpenai: "Pick the online preset above first, then pick a voice from that service list below; for a custom endpoint, empty means the server default voice. A typed value overrides the list",
  descVoiceMimo: "MiMo preset voice id (empty = mimoTts.voice from the config, default mimo_default). Presets: mimo_default, Mia, Chloe, Milo, Dean, plus four Chinese-named voices (Bingtang/Moli/Suda/Baihua) \u2014 enter them by their native Chinese names as listed on the MiMo docs",
  engineRemoteDown: "server unavailable",
  errMimoKeyMissing: "MiMo API key is not configured: enter it in this settings card or set mimoTts.apiKey in the profile",
  engineUnavailableShort: "Unavailable",
  errOpenaiConfigMissing: "Endpoint is not configured yet: pick a provider under Online preset (usually only the key is needed), or choose Custom and fill the endpoint and model",
  engineMissingKey: "API key missing",
  rowInfo: "Details",
  voiceDefaultOption: "Default ({name})",
  voiceCurrentOption: "Current ({name})",
  segInput: "Voice input",
  segReadAloud: "Read aloud",
  segDisplay: "Display & interaction",
  segAdvanced: "Advanced",
  segListLabel: "Settings sections",
  segTuning: "Tuning & troubleshooting",
  segReplacements: "Corrections",
  errApiKeyMissingHint: "Read-aloud requires an API key: fill the key above and click Test read-aloud, or switch to a local engine",
  ttsKeyMissingNotice: "Online read-aloud has no API key: recognition and captions work, but speech will fail. Fill the key under Settings \u2192 Voice mode, or switch to Edge / local VITS / Kokoro",
  ttsProbeAuthFail: "The service rejected read-aloud (usually a missing or invalid API key): fill or update the key under Settings \u2192 Voice mode, or switch to a local engine",
  previewAuth: "The server rejected authentication: API key missing or invalid",
  errRemoteTts: "The TTS server is unreachable, failing or too slow; the local fallback reads aloud meanwhile if one is configured",
  descVoiceKokoro: "Kokoro zh-en voices (103; \u25C0\u25B6 to cycle; 48-51 named Chinese, others numbered with measured gender; mixed zh-en supported)",
  descRate: "Speech rate (0.5 slow \u2013 2.0 fast, 1.1 default; more compact replies)",
  descInterrupt: "Interrupt sensitivity (0 high \u22480.3 s confirm / 1 medium \u22480.2 s / 2 low \u22480.1 s, most responsive); lower = higher barrier = harder to interrupt",
  descBargeIn: "Barge-in mode (detect: auto-probe native echo cancellation and switch playback to hold-to-interrupt when inactive \u2014 default; auto: force interrupt by speaking \u2014 headphones/quiet; manual: recommended for speakers \u2014 speak directly or say the wake word when idle, and hold mic/Ctrl to interrupt while the agent is playing so speaker echo never self-interrupts)",
  bargeInDetect: "Auto-detect",
  bargeInAuto: "Auto",
  bargeInManual: "Manual",
  descEchoGate: "Echo gate threshold (dB, default 6): auto barge-in requires the residual to exceed the echo floor by this value. With the native browser AEC active, this gate is idle; it kicks in as a fallback in Safari or environments without native AEC (e.g. some headphones). Raise (8-10) if speaker echo still interrupts, lower (3-4) if hard to interrupt",
  descShortcut: "Shortcut to enter/exit voice mode (e.g. Ctrl+Shift+V; empty disables it, mic button only; avoid browser-reserved combos like Ctrl+W/N/T)",
  vadDetected: "VAD speech",
  aecOff: "Native AEC off",
  aecOffHint: "Native echo cancellation is not active (speaker echo may self-interrupt); use headphones or Manual barge-in",
  // 批 7O（ADR-0006）：detect 模式第一级探测降级提示（英文）。
  bargeInDetectFallback: "Native echo cancellation is off: speak directly when idle, hold to interrupt playback",
  // R1 收尾（fix-client 直连 tk() 调用）：连续 3 次回声拒断的解释出口 + 快捷键非法停用提示。
  echoRejectHint: "Strong echo detected \u2014 barge-in is limited by echo protection. Use headphones or switch to manual barge-in",
  shortcutInvalid: "Invalid shortcut, disabled. Fix it in settings (e.g. Ctrl+Shift+V); leave empty to use the mic button only",
  descComposerShortcut: "Shortcut to toggle voice mode while the composer has focus (default Alt/Option+Enter)",
  composerShortcutLabel: "Enter / exit voice mode (in composer)",
  shortcutRecord: "Record",
  shortcutRecording: "Press a key combo\u2026",
  shortcutCancel: "Cancel",
  shortcutNeedModifier: "At least one modifier is required",
  shortcutUnsupportedKey: "Only letters, digits, Enter, Space and Tab are supported",
  shortcutPlaceholder: "Click Record, then press a combo",
  shortcutReset: "Reset shortcuts",
  shortcutNote: "Alt/Option+Enter toggles inside the composer; Cmd / Ctrl / Alt / Shift combos are supported; leaving it empty means mic button only. While recording, Backspace clears and Esc cancels; avoid browser-reserved combos (Cmd+W / T / N / L). Changes apply immediately.",
  secShortcut: "Shortcut",
  elapsedHint: "Current voice session duration",
  botLevelsHint: "AI playback level (blue bar = TTS playback, green bar = microphone)",
  interruptConfirm: "interrupt confirm",
  sev0: "0 high",
  sev1: "1 medium",
  sev2: "2 low",
  // 数值单位（设置卡片「当前生效值」用：中文汉字单位、英文国际缩写，避免「1500 ms」直出）
  unitMs: "ms",
  unitMin: "min",
  unitDb: "dB",
  descSilence: "Silence pause before a sentence is committed (default 1500 ms; at least 250 ms of speech required, guards against noise triggers)",
  descIdle: "Auto-exit voice mode after idle minutes (default 5; a 30-second countdown warning appears before exit)",
  descModelHost: "ASR model download source (official source / mirror, or any custom URL)",
  descAutoSend: "Auto-send once quiet (consecutive segments join into one message; off = draft only; holding Ctrl while speaking sends immediately; in hold mode, releasing sends)",
  // 批 7N 重做 5/5：clarify that toggling takes effect on next session entry (not the current one).
  descAutoResume: "Auto-resume voice mode when switching back to the last voice session (default off; takes effect on next session entry \u2014 auto-enters voice mode and restores the last session; when disabled, you must press Ctrl+Shift+V to re-enter)",
  descSpokenFormat: "Inject spoken-format prompt into voice replies (colloquial, short sentences, no Markdown; default on, live)",
  descSenseVoice: "Recognition mode: on = accurate mode (SenseVoice finalization with punctuation + ITN; long utterances may take seconds on CPU); off = fast mode (streaming result finalized directly, skips the 228 MB re-transcription model, slightly less accurate)",
  recognizingSec: "Recognizing\u2026 {sec}s",
  descToolBeep: "Tool-call beep (default off): beep when the agent is thinking/calling tools; keep off if it annoys you",
  descSenseITN: "SenseVoice number/date/format normalization (default on; turn off to keep raw spoken form)",
  descCaptionFontSize: "Caption font size (Small 12 / Standard 14 / Large 18 / X-Large 24 px; default Small matches current behavior)",
  descCaptionMaxWidth: "Caption width (50vw / 70vw / 90vw; default 70vw; capped at 30vh height so multi-line 24px never overlaps the input box)",
  captionSizeS: "S",
  captionSizeM: "M",
  captionSizeL: "L",
  captionSizeXL: "XL",
  captionWidth50: "Narrow",
  captionWidth70: "Medium",
  captionWidth90: "Wide",
  skipReading: "Skip this sentence",
  captionHistoryOpen: "History ({count})",
  captionHistoryHide: "Collapse",
  captionDismiss: "Close captions",
  tabSwitchFlushedNotice: "Speech before tab switch was finalized into draft",
  sessionSwitchFlushedNotice: "Speech from previous session saved; restores to draft on return",
  ttsRetryingNotice: "Retrying read-aloud ({attempt}/{max})\u2026",
  tabPreemptedNotice: "Voice mode was taken over by another tab",
  firstUseToggle: "Speak directly \u2014 pauses commit and send; speak or hold the mic to interrupt replies",
  firstUseHold: "Hold the mic button or Ctrl to speak, release to send; press Esc or slide up to cancel",
  firstUseHoldMac: "Hold the mic button or \u2303 Control (Ctrl, not \u2318 Command) to speak, release to send; Esc cancels",
  firstUseOnce: "Speak one request \u2014 it sends after a pause and exits once the reply finishes reading",
  firstUseWake: 'Say the wake word "{wake}" to start speaking (or say it together with your request)',
  modeInlineToggle: "Speak directly after entering \u2014 pauses auto-send; hold and release Ctrl while speaking to send now",
  modeInlineToggleMac: "Speak directly after entering \u2014 pauses auto-send; hold and release \u2303 Control while speaking to send now",
  modeInlineHold: "Hold the mic directly from idle, or enter voice mode and hold Ctrl to speak, release to send, Esc to cancel",
  modeInlineHoldMac: "Hold the mic directly from idle, or enter voice mode and hold \u2303 Control (not \u2318 Command) to speak, release to send, Esc to cancel",
  modeInlineOnce: "Speak one request to auto-send; exits voice mode automatically once the reply finishes reading",
  bargeInInlineDetect: "Probes native echo cancellation: speak to interrupt when active; switches to hold-to-interrupt on open speakers",
  bargeInInlineAuto: "Speak directly to interrupt playback (recommended with headphones or in quiet rooms)",
  bargeInInlineManual: "Best for speakers: speak normally when idle; hold mic or Ctrl during playback to interrupt without echo false triggers",
  bargeInInlineManualMac: "Best for speakers: speak normally when idle; hold mic or \u2303 Control during playback to interrupt without echo false triggers",
  shortcutBuiltInNote: "Built-in keys: hold Ctrl to speak in Hold-to-talk (release sends); hold and release Ctrl in Continuous mode to send now; Esc stops playback/cancels, double-Esc exits.",
  shortcutBuiltInNoteMac: "Built-in keys (Mac): hold \u2303 Control (not \u2318 Command) to speak in Hold-to-talk; hold and release \u2303 Control in Continuous mode to send now; Esc stops/cancels, double-Esc exits.",
  descBackchannelYield: 'When the user says a short answer like "mm-hmm/right" while the agent is reading aloud, yield automatically (skip the current TTS sentence + drop frames for 1.5s; if the user really wants to speak, the existing hardBreak takes over; off = no yielding, behavior matches before this change). Only triggers in hold-to-talk mode: in continuous-listening mode speech is not recognized during playback (speaking is treated as an interrupt)',
  // Issue #15 batch 1 / ADR-0012: barge-in speech salvage.
  descBargeInSalvage: "When you speak to interrupt while the agent is reading aloud, keep what you said from speech onset to break confirmation and merge it into recognition (fixes swallowed break-in speech; off = discard pre-break audio; recommended off only on speakers without echo cancellation)",
  descAsrReplacements: 'User correction wordlist (JSON array [{from:["misheard"],to:"wanted"}], rewritten after transcription; add/remove and import/export in the settings card. The number after each rule is its hit count since the last apply)',
  descLlmCorrect: "Before sending, run one LLM pass over the whole transcribed text (typos/homophones/punctuation only, meaning preserved; requires a default model configured in the host \u2014 otherwise the original text is sent as-is). On = one extra correction round trip per message: usually under 1 second, at most ~10 seconds; at most 10 times per minute \u2014 when voice mode is off or the limit is hit, the original text is sent. Failed or abnormal output also falls back to the original text",
  descYieldMs: "How long (ms) to drop frames after a yield trigger (500-3000, default 1500; within the window the existing hardBreak takes over if the user really wants to speak; auto-resume after the window expires). Hold-to-talk mode only, during playback",
  descMode: "Interaction mode (toggle: continuous listen + auto-send / hold: press to talk / once: one utterance, then exit after the reply is read aloud)",
  modeToggle: "Continuous listening",
  modeHold: "Hold to talk",
  modeOnce: "One-shot",
  stopReading: "Stop reading",
  readAloudLabel: "Read replies",
  readAloudVoice: "Voice mode",
  readAloudAlways: "Always",
  readAloudOff: "Off",
  descReadAloud: "Voice mode = read replies only in voice mode (default); Always = read every reply in the current session, typed ones included; Off = never read aloud",
  showCaptionsLabel: "Caption overlay",
  descShowCaptions: "Show a floating caption of the current sentence while reading aloud",
  showStatusBarLabel: "Status bar",
  descShowStatusBar: "Show the voice status bar above the composer (waveform, transcript, timer, notices, exit); when off, state shows only on the mic button",
  descWakeWord: 'Wake word (default off; e.g. "Hey D"): recognition starts only after you say it, to avoid accidental triggers. You may say it together with your command ("Hey D, check the weather" \u2014 the wake word is stripped and never sent); it must be repeated after each utterance split or barge-in; inactive in hold-to-talk mode (in manual barge-in or when detect falls back to manual, the wake word still works when idle while playback requires holding mic/Ctrl to interrupt). Fault-tolerant matching (homophones / leading fillers); 3-4 characters recommended; not a dedicated KWS engine \u2014 noisy environments may delay or falsely trigger',
  wakePlaceholder: "e.g. Hey D",
  settingsCardDesc: "Local recognition, sentence-by-sentence read-aloud, and barge-in; four settings sections, saved automatically.",
  settingsEffectiveNote: "When settings apply, in four tiers: \u2460 immediately \u2014 engine / voice / rate / Kokoro model precision (immediate when cached, else next download) / spoken format (applies to later replies) / read replies / status bar / caption overlay / interaction mode / auto-send / shortcuts / model mirror (next download attempt); \u2461 next recognition \u2014 finalization re-transcription (SenseVoice) / ITN; \u2462 next utterance \u2014 silence threshold (endpoint; the send wait stays a fixed 1.2s); \u2463 next time you enter voice mode \u2014 interrupt sensitivity / barge-in mode / echo gate / auto-resume / wake word / tool beep / caption font / caption width / backchannel yielding / yield window / barge-in salvage / LLM correction / idle timeout. Items that take effect next time you enter voice mode are listed at the top of this card with their current effective values.",
  effectivePending: "{count} change(s) will apply next time you enter voice mode: {items}",
  valueOn: "On",
  valueOff: "Off",
  valueQuoted: '"{value}"',
  effectiveItem: "{label} (currently effective: {value})",
  effectiveItemSep: ", ",
  configUnavailable: "Configuration unavailable",
  telUtteranceEnd: "end",
  telEndpoint: "endpoint",
  telSubmitted: "submit",
  telFinalReady: "final ready",
  telFirstTokenLabel: "1st token",
  telFirstSentence: "1st sentence",
  telFirstChunk: "1st chunk",
  telFirstPlayed: "1st audio",
  modelsTitle: "Voice models",
  modelsDisabled: "off (enable in settings)",
  modelStreamingAsr: "Streaming ASR",
  modelVad: "Endpoint VAD",
  modelSense: "Finalize",
  modelsReady: "Ready",
  modelsDownloading: "{file} {percent}%",
  modelsFail: "Download failed (auto-retry in {sec}s)",
  modelsMissing: "not downloaded",
  modelsRetry: "Retry",
  modelsRetrying: "Retrying\u2026",
  modelsRetryHint: "Click to retry now after switching mirror or a failure",
  modelsHint: "Live download state; failures auto-backoff 60s. After switching the mirror, click Retry to take effect immediately; npm run prefetch pre-downloads.",
  modelActionFailed: "Action did not take effect: the host rejected it (retry later or check host logs)",
  engineLoading: "loading\u2026",
  engineReady: "ready",
  engineError: "failed",
  errKokoroNeedsNode: "Local Kokoro cannot run directly inside the official desktop app (Electron): install Node.js >= 18 on PATH (or set DSHVM_NODE to its path), or switch the read-aloud engine to Edge / local VITS.",
  ttsModelsMissing: "local models missing",
  ttsDownload: "Download",
  ttsDelete: "Delete",
  ttsDownloading: "Downloading\u2026",
  ttsDeleting: "Deleting\u2026",
  ttsDownloadHint: "Download this engine's local model; becomes ready immediately after",
  dataFlowHint: "Data flow: ASR recognition (zipformer2+SenseVoice) is always local; TTS playback depends on engine (edge=Microsoft cloud, openai/mimo=third-party cloud, vits/kokoro=local)",
  ttsDeleteHint: "Delete local models (frees space; auto re-downloads on next use)",
  kokoroModelInt8: "int8 (default)",
  kokoroModelFp32: "fp32 (better quality)",
  descKokoroModel: "Kokoro model precision: int8 is smaller/faster (CPU server or low bandwidth; default); fp32 sounds better but ~311MB and slower (GPU or large memory). Both share the same 103 voices; switches live.",
  secRead: "Reading & voice",
  secInterrupt: "Interrupt & silence",
  secInteraction: "Interaction",
  secRecognition: "Recognition & speech",
  secModel: "Model & mirror",
  telTotal: "total",
  // Maya patch P1-5: rolling p50/p95 labels (status bar, telemetry flag only).
  telLatFinal: "final",
  telLatFirstAudio: "first audio",
  // 字段标题（Row 标题）：settings-form 经 tr(`${name}Label`) 取值，zh/en 均为正式文案。
  senseITNLabel: "Inverse text normalization",
  captionFontSizeLabel: "Caption size",
  captionMaxWidthLabel: "Caption width",
  backchannelYieldLabel: "Short-reply yielding",
  // Issue #15 batch 1 / ADR-0012: barge-in speech salvage (row title key).
  bargeInSalvageLabel: "Barge-in speech salvage",
  llmCorrectLabel: "LLM correction",
  // Yield window (row title key).
  yieldMsLabel: "Yield window",
  // 批 G 任务 2：空闲预警 + 退出提示文案。
  idleWarn30s: "Auto-exit in 30 seconds (adjustable in settings)",
  idleTimeoutQuit: "Idle timeout \u2014 voice mode auto-exited (adjustable in settings)",
  // 批 G 任务 1：Number 校验红框 + clamp 提示。
  numberInvalid: "Invalid number",
  numberClamped: "Auto-clamped to {value}",
  // 批 H 任务 4：autoResume 关 + 切回上次语音会话时的引导提示（5s 后自动清）。
  // 批 7N 重做 2/5：明确「自动恢复」=「自动进入语音模式 + 恢复上次会话」。
  autoResumeHint: '"Auto-resume" = when enabled, switching back to your last voice session auto-enters voice mode and restores the session; when disabled, press Ctrl+Shift+V to re-enter',
  // —— i18n completion (field labels / voice descriptors / error-code copy / preview categories) ——
  ttsEngineLabel: "Read-aloud engine",
  kokoroModelLabel: "Kokoro model precision",
  voiceLabel: "Voice",
  rateLabel: "Speed",
  interruptLevelLabel: "Interrupt sensitivity",
  bargeInModeLabel: "Interrupt mode",
  echoGateDbLabel: "Echo gate",
  modeLabel: "Interaction mode",
  shortcutLabel: "Enter / exit voice mode (app-wide)",
  wakeWordLabel: "Wake word",
  toolBeepLabel: "Tool-call beep",
  autoSendLabel: "Auto-send",
  autoResumeLabel: "Auto-resume",
  senseVoiceLabel: "Re-transcribe on finalize",
  spokenFormatLabel: "Spoken-style prompt",
  silenceMsLabel: "Silence pause",
  idleTimeoutMinutesLabel: "Idle timeout",
  modelHostLabel: "Model mirror",
  genderFemale: "Female",
  genderMale: "Male",
  genderNeutral: "Neutral",
  accentMandarin: "Mandarin",
  accentNortheast: "Northeastern",
  accentShaanxi: "Shaanxi",
  accentCantonese: "Cantonese",
  accentTaiwan: "Taiwanese Mandarin",
  accentEnglish: "English",
  styleDeep: "Deep",
  styleRich: "Rich",
  styleClear: "Clear",
  styleMagnetic: "Magnetic",
  voiceKokoroPopularMale: "Popular male",
  voiceKokoroChineseFemale: "Chinese female",
  voiceKokoroMale: "Male",
  voiceKokoroFemale: "Female",
  voiceKokoroGeneric: "Voice",
  hostOfficial: "Official",
  hostMirror: "Mirror (CN)",
  engineBadgeCloud: "ASR local \xB7 TTS cloud",
  engineBadgeRemote: "ASR local \xB7 TTS on your configured server",
  engineBadgeLocal: "ASR local \xB7 TTS local",
  errRateLimited: "Too many requests \u2014 try again shortly",
  errUnknownSession: "Voice session expired \u2014 re-enter voice mode",
  errForbidden: "Request denied (local access only, or origin mismatch)",
  errBadRequest: "Invalid request",
  errMethodNotAllowed: "Request method not allowed",
  errEngineNotActive: "That read-aloud engine is not active",
  errModelDownload: "Model download failed \u2014 check your network",
  errTooManyStreams: "Too many voice connections \u2014 close other voice tabs and retry",
  errTooLarge: "Request too large",
  errInternal: "Server error \u2014 please retry shortly",
  previewNetwork: "Preview failed: network unreachable (Edge cloud needs the Microsoft speech service) \u2014 check your network or proxy",
  previewEngine: "Preview failed: engine not ready (local model downloading, init failed, or worker crashed) \u2014 retry later or check TTS status in settings",
  previewText: "Preview failed: the engine produced empty audio (voice and language may not match) \u2014 pick another voice",
  voiceHintChineseVoice: "Note: this is a Chinese voice. For English replies, pick an English voice (en-\u2026) from the list.",
  // Maya patch P0-4
  voiceHintHinglishChineseVoice: "Warning: spoken progress/attention lines are in Hinglish (progressSpeech.language is hinglish or auto) and a Chinese voice cannot pronounce Hinglish. Pick an English or Hindi voice (e.g. en-IN-\u2026, hi-IN-\u2026) or set language to en.",
  deviceHintMobile: "This device: phone. Barge-in is stricter (echo gate at least 9 dB, at least 0.4 s of speech) so the speaker does not interrupt itself. A headset works best.",
  deviceHintSpeaker: "This device: speakers. Barge-in is stricter (echo gate at least 8 dB, at least 0.3 s of speech). A headset works best, or use manual barge-in.",
  deviceHintHeadset: "This device: headset. Your barge-in settings are used as they are.",
  voiceHintEnglishVoice: "Note: this is an English voice and reads Chinese replies poorly. For Chinese conversations, pick a Chinese voice (zh-\u2026).",
  // Maya patch P0-3: remote ASR in Settings → Voice Mode.
  secRemoteAsr: "Remote speech recognition (DGX \xB7 Maya)",
  remoteAsrBaseUrlLabel: "Remote ASR endpoint (base URL)",
  descRemoteAsrBaseUrl: "OpenAI-compatible speech-to-text endpoint, usually ending in /v1 (the plugin appends /audio/transcriptions), e.g. http://192.168.0.10:8201/v1. http(s) only, no user:password in the URL, redirects are refused. The host process makes the request, so a LAN address works without allowLan, but its host must be in the host config allowedHosts (empty = this machine only). Empty = remote ASR off, built-in recognition is used",
  remoteAsrModelLabel: "Remote ASR model",
  descRemoteAsrModel: "Model name sent to the ASR server (default maya-transcribe)",
  remoteAsrLanguageLabel: "Remote ASR language",
  descRemoteAsrLanguage: "Optional language hint (e.g. hi). Empty = server default",
  remoteAsrApiKeyLabel: "Remote ASR API key",
  descRemoteAsrApiKey: "Bearer key; leave empty for servers without auth. Stored on the host only (0600 settings file) and never sent back to the browser. Empty = use remoteAsr.apiKey from the profile",
  remoteAsrTimeoutMsLabel: "Remote ASR timeout (ms)",
  descRemoteAsrTimeoutMs: "Per-segment recognition timeout (1000\u201360000 ms, default 15000)",
  remoteAsrOnFailureLabel: "When remote ASR fails",
  descRemoteAsrOnFailure: "Drop = the sentence is not sent and you are told once (default, recommended); Built-in = use the built-in zh/en recogniser text instead (Hindi becomes gibberish)",
  remoteAsrOnFailureDrop: "Drop",
  remoteAsrOnFailureLocal: "Built-in",
  remoteAsrHidePartialsLabel: "Hide live captions",
  descRemoteAsrHidePartials: "Show only the remote final text and hide the live partials of the built-in recogniser (it only knows zh/en; Hindi partials are noise)",
  remoteAsrFailureNoticeLabel: "Failure notice",
  descRemoteAsrFailureNotice: "Spoken once per failure streak (empty = status bar only)",
  remoteAsrUrlInvalid: "Invalid URL: use http(s)://host[:port]/path without user:password",
  remoteAsrTest: "Test connection",
  remoteAsrTesting: "Testing\u2026",
  remoteAsrTestOk: "Connected \xB7 {ms} ms",
  remoteAsrTestFailed: "Connection failed: {reason}",
  remoteAsrTestNotConfigured: "no remote ASR endpoint is set",
  remoteAsrTestInvalidUrl: "invalid URL",
  remoteAsrTestHttp: "the server answered HTTP {status}",
  remoteAsrTestTimeout: "timed out",
  remoteAsrTestRefused: "connection refused (server not running or wrong port)",
  remoteAsrTestRedirect: "the server asked for a redirect (refused for safety)",
  remoteAsrTestNetwork: "network error",
  remoteAsrTestBadResponse: "the response is not valid JSON",
  remoteAsrTestRateLimited: "too many tests, retry in a minute",
  remoteAsrTestHostNotAllowed: "host is not in allowedHosts (host_not_allowed); no request was sent",
  remoteAsrHostNotAllowed: "host_not_allowed: this host is not in the plugin config allowedHosts, so remote ASR requests are refused. Ask the admin to add it in the host config file (it cannot be changed from the browser).",
  // Maya patch A2/A3/A5: confirm card + voice log.
  voiceHoldRisky: "Voice prompt held: it may change or send something. Check it, then Send.",
  voiceHoldLong: "Long voice prompt: check it, then Send.",
  voiceHoldUnchecked: "The voice check did not answer. Check the prompt, then Send.",
  voiceHoldMatched: "Matched",
  voiceHoldSend: "Send",
  voiceHoldEdit: "Edit",
  voiceHoldCancel: "Cancel",
  voiceHoldNote: "Speech cannot send this. Click a button.",
  voiceLogOpen: "Voice log",
  voiceLogClose: "Hide voice log",
  voiceLogDays: "Days",
  voiceLogEmpty: "No entries.",
  voiceLogFailed: "Could not load the voice log.",
  voiceLogNote: "Text only (no audio), kept on this machine for {n} days.",
  // Maya patch A4: speaker verification.
  speakerMismatchNotice: "Voice not recognised: that sentence was dropped and not sent",
  speakerUnavailableNotice: "Speaker check unavailable: that sentence was dropped and not sent",
  secSpeaker: "Speaker verification (only your voice)",
  speakerDesc: "Record 3 samples of 5 s. Before each sentence is sent, the host compares the voice locally and drops it with a notice if it does not sound like you. Only the voiceprint numbers are stored (0600 file), never the audio. The model runs on this machine.",
  speakerSuggest: "allowLan is on (reachable from the LAN): consider speaker verification \u2014 set speakerVerify.enabled: true in the plugin config and enrol your voice here.",
  speakerStateOn: "Status: on",
  speakerStateOff: "Status: off (set speakerVerify.enabled in the plugin config)",
  speakerStateNotEnrolled: "Status: on, but no voice is enrolled yet \u2014 until you enrol, every sentence is sent as before",
  speakerEnrolledAt: "Enrolled \xB7 {date}",
  speakerNotEnrolled: "Not enrolled",
  speakerEnroll: "Enrol my voice (3 \xD7 5 s)",
  speakerReenroll: "Re-enrol",
  speakerDelete: "Delete voiceprint",
  speakerCancel: "Cancel",
  speakerReadThis: "Read aloud naturally:",
  speakerPhrase1: "Namaste, aaj ke campaign aur leads ka update chahiye, please report bana do.",
  speakerPhrase2: "Hello, please check the postback logs and tell me the payout for yesterday.",
  speakerPhrase3: "Kal subah tak saare clients ko final report email kar dena, theek hai?",
  speakerRecording: "Recording {n}/3 \xB7 {s} s left",
  speakerProcessing: "Computing the voiceprint on this machine\u2026",
  speakerSaved: "Saved: only the voiceprint numbers are stored, never the audio",
  speakerDeleted: "Voiceprint deleted",
  speakerStats: "Threshold {th} \xB7 checked {checks} \xB7 dropped {rejects} \xB7 p95 {p95} ms",
  speakerErrMic: "Cannot use the microphone (allow microphone access)",
  speakerErrTooShort: "Recording too short, try again",
  speakerErrTooQuiet: "Almost no sound \u2014 move closer to the mic and try again",
  speakerErrInconsistent: "The three samples do not sound like one person \u2014 re-enrol in a quiet place",
  speakerErrModel: "Speaker model unavailable (download or load failed) \u2014 check the network and retry",
  speakerErrForbidden: "Enrol / delete only works on the computer that runs dsh",
  speakerErrGeneric: "Enrolment failed, try again",
  // Maya patch E1: microphone blocked on plain HTTP (phones over Tailscale / LAN).
  micNeedsHttps: "Microphone needs HTTPS on phones: open dsh with https:// (see docs/maya-https-phones.md)",
  httpsWarnTitle: "This page is not a secure connection (plain HTTP)",
  httpsWarnBody: "Browsers allow the microphone only on HTTPS or localhost. For phones over Tailscale or the LAN, set up HTTPS for dsh as described in docs/maya-https-phones.md.",
  // Maya patch E2: large push-to-talk pad on phones.
  pttAria: "Push to talk: hold to speak, release to send, slide up to cancel",
  pttCancelHint: "Slide up to cancel",
  // Maya patch E5: one-click presets.
  secPresets: "Presets (DGX)",
  presetsIntro: "Enter the DGX server once, then pick a preset. The preview lists the settings that will change; nothing is written until you apply, and you can undo once. Host-only keys are shown as a checklist with YAML; the browser never writes them. Keys and secrets are never changed.",
  presetHostLabel: "DGX server (host name or IP, no port)",
  presetHostInvalid: "Enter a host name or IP (for example maya.lan), without port, path or user:password",
  presetDefault: "Default (upstream)",
  presetOffice: "DGX",
  presetOffline: "Offline",
  presetRemotePhone: "Remote phone",
  presetDefaultDesc: "Restore upstream behaviour: clear every Maya field in this panel, Edge TTS, SenseVoice back on.",
  presetOfficeDesc: "Maya recognition + Maya TTS. Checklist: Qwen talker, strict voice policy, streaming TTS, team vocabulary, outbound allowlist.",
  presetOfflineDesc: "DGX + nothing leaves the LAN: no Edge or cloud TTS, LLM correction off; checks session-log upload and model downloads.",
  presetRemotePhoneDesc: "DGX + phone checklist: HTTPS, push-to-talk, allowLan, speaker verification suggested.",
  presetColSetting: "Setting",
  presetColNow: "Now",
  presetColAfter: "After",
  presetNoChanges: "The panel already matches this preset; nothing to write.",
  presetChecklistTitle: "Host config checklist (edit the profile on the host, then restart dsh)",
  presetCopy: "Copy YAML",
  presetCopied: "Copied",
  presetApply: "Apply",
  presetCancel: "Cancel",
  presetUndo: "Undo last preset",
  presetApplied: "{n} settings written",
  presetUndone: "Undone",
  presetFailed: "A setting was refused; writing stopped (settings can only be written on the host machine)",
  presetCheckRemoveMayaYaml: "Remove or empty the Maya keys in the profile",
  presetCheckTalker: "Qwen talker",
  presetCheckStreaming: "Maya streaming TTS",
  presetCheckVocabulary: "Team vocabulary team-zappian",
  presetCheckPolicy: "Strict voice policy (once that feature is merged)",
  presetCheckAllowedHosts: "Outbound allowlist (once that feature is merged)",
  presetCheckOfflineFallback: "Local fallback TTS, never cloud",
  presetCheckAgentModel: "Point the dsh agent model at Qwen on the LAN",
  presetCheckSessionLog: 'Turn off Settings \u2192 General \u2192 Data management \u2192 "Upload session log when using the official model API"',
  presetCheckHttps: "HTTPS for dsh (scripts/make-local-cert.sh)",
  presetCheckLan: "Allow LAN access + phone push-to-talk and wake lock",
  presetCheckSpeaker: "Speaker verification suggested (once merged)",
  presetWarnSessionLogMounted: "The dsh session-log upload plugin (session-log-deepseek) is loaded. Plugins cannot see its switch: make sure upload is off in Settings \u2192 General \u2192 Data management.",
  presetWarnSessionLogUnknown: "Cannot tell whether the dsh session-log upload plugin is loaded: make sure upload is off in Settings \u2192 General \u2192 Data management.",
  presetWarnModelDownloads: "Local models (VAD, recognition) download from Hugging Face on first use: download them while online.",
  presetWarnAgentModel: "The agent model itself is set in dsh: if it still points at a cloud API, conversation text still leaves the machine.",
  presetWarnNotHttps: "dsh is on plain HTTP: phones will block the microphone. Set up HTTPS first.",
  presetWarnProtocolUnknown: "Cannot tell whether dsh uses HTTPS (older dsh): phones need HTTPS for the microphone.",
  presetWarnAllowLanOff: "allowLan is off: phones cannot reach the voice routes (turn it on in the profile)."
};
var htmlLangIsZh = () => /^zh\b/i.test(
  typeof document !== "undefined" && document.documentElement.lang || (typeof navigator !== "undefined" ? navigator.language : "") || ""
);
var translateLocal = (key, isZh) => {
  const dict = isZh ? zh : en;
  const enDict = en;
  return (Object.hasOwn(dict, key) ? dict[key] : void 0) ?? (Object.hasOwn(enDict, key) ? enDict[key] : void 0) ?? key;
};

// src/i18n.ts
var LOCALE_NAMESPACE = "voice-mode";
var service = null;
var translate = null;
function bindLocale(locale) {
  service = null;
  translate = null;
  const l = locale;
  if (!l || typeof l.register !== "function" || typeof l.bind !== "function") return () => void 0;
  const disposers = [];
  try {
    disposers.push(l.register(LOCALE_NAMESPACE, "zh", zh));
    disposers.push(l.register(LOCALE_NAMESPACE, "en", en));
    translate = l.bind(LOCALE_NAMESPACE);
    service = l;
  } catch {
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
    service = null;
    translate = null;
    return () => void 0;
  }
  return () => {
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
    if (service === l) {
      service = null;
      translate = null;
    }
  };
}
function activeLocale() {
  try {
    const a = service?.getSnapshot?.().active ?? service?.getLocale?.().active;
    if (a) return a;
  } catch {
  }
  return htmlLangIsZh() ? "zh" : "en";
}
function lang() {
  return /^zh\b/i.test(activeLocale()) ? "zh" : "en";
}
var interpolate = (template, params) => params ? template.replace(/\{(\w+)\}/g, (m, name2) => Object.hasOwn(params, name2) ? String(params[name2]) : m) : template;
function t(key, params) {
  if (translate) {
    try {
      const v = translate(key, params);
      if (v && v !== key) return v;
    } catch {
    }
  }
  return interpolate(translateLocal(key, lang() === "zh"), params);
}
var noop = () => void 0;
var subscribe = (cb) => {
  try {
    return service?.subscribe?.(cb) ?? noop;
  } catch {
    return noop;
  }
};
function useLang() {
  return (0, import_react.useSyncExternalStore)(subscribe, activeLocale, activeLocale);
}

// src/error-text.ts
function errorText(body, fallback) {
  const code = body && typeof body === "object" ? body.code : void 0;
  return t(isHostErrorCode(code) ? ERROR_I18N_KEY[code] : fallback);
}

// src/steer-submit.ts
function shouldSteerSubmit(running, draft) {
  return running === true && !draft.trim().startsWith("/");
}
async function trySteerSubmit(session, text) {
  if (typeof session?.prompt !== "function") return false;
  try {
    const r = await session.prompt([{ type: "text", text }], "steer");
    return !(r && r.ok === false);
  } catch {
    return false;
  }
}

// src/voice-sessions.ts
function normTitle(s) {
  return String(s ?? "").toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]+/gu, " ").replace(/(^|\s)(session|सेशन)(?=\s|$)/gu, " ").replace(/\s+/g, " ").trim();
}
function usable(s) {
  return !s.archived && s.origin !== "subagent" && !s.parentId;
}
function resolveSessionByTitle(spoken, sessions, currentId) {
  const q = normTitle(spoken);
  if (!q) return { kind: "none" };
  const words = q.split(" ");
  const score = (s) => {
    const t3 = normTitle(s.title);
    if (!t3) return 0;
    if (t3 === q) return 2;
    const tw = t3.split(" ");
    return words.every((w) => tw.some((x) => x === w || w.length >= 4 && x.startsWith(w))) ? 1 : 0;
  };
  const pool = sessions.filter((s) => s.id !== currentId);
  const exact = pool.filter((s) => score(s) === 2);
  const pick2 = exact.length ? exact : pool.filter((s) => score(s) === 1);
  if (pick2.length === 1) {
    const s = pick2[0];
    if (s.archived) return { kind: "refused", id: s.id, why: "archived" };
    if (s.origin === "subagent" || s.parentId) return { kind: "refused", id: s.id, why: "subagent" };
    return { kind: "one", id: s.id };
  }
  if (pick2.length > 1) {
    const ok = pick2.filter(usable);
    return ok.length === 1 ? { kind: "ambiguous", ids: [ok[0].id] } : ok.length ? { kind: "ambiguous", ids: ok.map((s) => s.id) } : { kind: "none" };
  }
  return { kind: "none" };
}
var SOURCE = "dshVoiceMode";
function readSessionCandidates(ctx) {
  const snap = ctx.sessions?.list?.getSnapshot?.();
  const ids = Array.isArray(snap?.ids) ? snap.ids : [];
  const byId = snap?.byId ?? {};
  let archived = [];
  try {
    const ws = ctx.get?.("workspaces");
    const a = ws?.list?.getSnapshot?.()?.archivedSessionIds;
    if (Array.isArray(a)) archived = a;
  } catch {
  }
  return ids.map((id) => {
    const s = byId[id] ?? {};
    return {
      id,
      title: String(s.displayTitle ?? s.title ?? ""),
      origin: typeof s.origin === "string" ? s.origin : void 0,
      parentId: typeof s.parentId === "string" ? s.parentId : void 0,
      archived: archived.includes(id)
    };
  }).filter((s) => s.title);
}
function openSessionInUi(ctx, id) {
  try {
    const ui = ctx.get?.("uiWorkspace");
    if (typeof ui?.openSession === "function") {
      ui.openSession(id);
      return true;
    }
    if (typeof ctx.sessions?.open === "function") {
      void ctx.sessions.open(id);
      return true;
    }
  } catch {
  }
  return false;
}
async function startNewSession(ctx) {
  try {
    const ui = ctx.get?.("uiWorkspace");
    if (typeof ui?.startSession === "function") {
      ui.startSession();
      return true;
    }
    if (typeof ctx.sessions?.create === "function" && typeof ctx.sessions.open === "function") {
      const id = await ctx.sessions.create();
      if (typeof id === "string" && id) {
        void ctx.sessions.open(id);
        return true;
      }
    }
  } catch {
  }
  return false;
}
async function promptFace(face, text) {
  if (typeof face?.prompt !== "function") return false;
  const running = face.getSnapshot?.()?.running === true;
  const r = await face.prompt([{ type: "text", text }], running ? "steer" : "queue");
  return !(r && r.ok === false);
}
async function deliverToSession(ctx, id, text) {
  try {
    const bound = ctx.sessions?.binding?.(id)?.session;
    if (bound) return await promptFace(bound, text);
    if (typeof ctx.sessions?.using === "function") {
      return await ctx.sessions.using(id, { source: SOURCE }, async (ref) => promptFace((await ref.ready)?.session, text));
    }
  } catch {
  }
  return false;
}
function showPicker(opts) {
  const doc = opts.doc ?? (typeof document !== "undefined" ? document : void 0);
  if (!doc?.body) return Promise.resolve(null);
  return new Promise((resolve2) => {
    const wrap = doc.createElement("div");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.dataset.dshVoicePicker = "1";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35)";
    const box = doc.createElement("div");
    box.style.cssText = "max-width:min(92vw,420px);background:var(--background,#fff);color:var(--foreground,#111);border-radius:12px;padding:16px;box-shadow:0 8px 32px rgba(0,0,0,.3);font:14px system-ui,sans-serif";
    const h = doc.createElement("div");
    h.textContent = opts.title;
    h.style.cssText = "font-weight:600;margin-bottom:8px";
    box.appendChild(h);
    if (opts.detail) {
      const d = doc.createElement("div");
      d.textContent = opts.detail;
      d.style.cssText = "opacity:.8;margin-bottom:12px;word-break:break-word";
      box.appendChild(d);
    }
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      doc.removeEventListener("keydown", onKey, true);
      wrap.remove();
      resolve2(v);
    };
    const onKey = (e) => {
      if (e.key === "Escape") finish(null);
    };
    const button = (label, v, primary) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = `display:block;width:100%;margin:6px 0;padding:12px;border-radius:8px;border:1px solid rgba(127,127,127,.4);font:inherit;cursor:pointer;${primary ? "font-weight:600" : "opacity:.85"}`;
      b.addEventListener("click", () => finish(v));
      return b;
    };
    for (const o of opts.options) box.appendChild(button(o.label, o.id, true));
    box.appendChild(button(opts.cancelLabel, null, false));
    wrap.addEventListener("click", (e) => {
      if (e.target === wrap) finish(null);
    });
    doc.addEventListener("keydown", onKey, true);
    wrap.appendChild(box);
    doc.body.appendChild(wrap);
  });
}
async function runSessionAction(ctx, r, currentId, text, picker = showPicker) {
  try {
    if (r.action === "new-session") return await startNewSession(ctx) ? "" : text.noApi;
    if (r.action !== "switch-session" && r.action !== "tell-session") return "";
    const all = readSessionCandidates(ctx);
    if (!all.length && !ctx.sessions?.list) return text.noApi;
    const res = resolveSessionByTitle(r.target ?? "", all, currentId);
    const titleOf = (id2) => all.find((s) => s.id === id2)?.title ?? id2;
    if (res.kind === "refused") return text.refused(titleOf(res.id));
    let id = res.kind === "one" ? res.id : null;
    const isTell = r.action === "tell-session";
    if (!id || isTell && r.confirm) {
      const ids = res.kind === "one" ? [res.id] : res.kind === "ambiguous" ? res.ids : all.filter(usable).filter((s) => s.id !== currentId).slice(0, 8).map((s) => s.id);
      if (!ids.length) return text.notSent;
      id = await picker({
        title: isTell ? res.kind === "one" ? text.confirmSend : text.pickTarget : text.pickTarget,
        detail: isTell ? `"${r.message ?? ""}"` : r.target,
        options: ids.map((x) => ({ id: x, label: isTell && res.kind === "one" ? `${text.send}: ${titleOf(x)}` : titleOf(x) })),
        cancelLabel: text.cancel
      });
      if (!id) return text.notSent;
    }
    if (!isTell) return openSessionInUi(ctx, id) ? text.opened(titleOf(id)) : text.noApi;
    const ok = await deliverToSession(ctx, id, r.message ?? "");
    return ok ? text.sent(titleOf(id)) : text.notSent;
  } catch {
    return text.notSent;
  }
}

// src/draft-compose.ts
function composeDraft(current, tail, addition) {
  const cur = String(current ?? "");
  const t3 = String(tail ?? "");
  const base = t3 && cur.endsWith(t3) ? cur.slice(0, cur.length - t3.length).replace(/\s+$/, "") : cur.trim();
  const add = String(addition ?? "").trim();
  if (!add) return base;
  return base ? `${base} ${add}` : add;
}
function shouldWritePartial(state) {
  return state !== "wake";
}

// src/mic-gesture.ts
function isEditingShortcut(combo, mac) {
  const primary = mac ? combo.meta && !combo.ctrl : combo.ctrl && !combo.meta;
  return primary && !combo.alt && combo.key.length === 1 && "acvxzy".includes(combo.key);
}
function takeToggleSlot(history, now) {
  while (history.length > 0 && now - history[0] >= 2e3) history.shift();
  if (history.length >= 2) return false;
  if (history.length > 0 && now - history[history.length - 1] < 250) return false;
  history.push(now);
  return true;
}
function onceFinished(o, running, ttsDrained, playing) {
  return o.sawRun && !running && ttsDrained && !playing;
}
function isPrimaryPress(button, opts) {
  if (button !== 0) return false;
  if (opts.mac && opts.ctrlKey) return false;
  return true;
}
function eqPaintMode(reducedMotion) {
  return reducedMotion ? "static-full" : "animated";
}
function menuFocusIndex(i, len, dir) {
  if (len <= 0) return -1;
  if (i < 0) return dir === 1 ? 0 : len - 1;
  return (i + dir + len) % len;
}
function handleReplaced(o) {
  if (o.staleBus) {
    o.retire();
    return;
  }
  o.reconnect(o.renewTabId());
}
function decayConfirmCount(count, abandon) {
  const next = Math.max(0, count - 1);
  if (next === 0) abandon();
  return next;
}
function shouldReleaseStopLine(o) {
  if (!o.hasStopLine) return false;
  if (o.untilNextRun) return false;
  if (o.turn !== void 0 && o.lastTurn !== void 0) return o.turn !== o.lastTurn;
  if (o.sameRoundContinuation) return false;
  return true;
}
function applyTurnEvent(o) {
  const release = shouldReleaseStopLine({
    hasStopLine: o.hasStopLine,
    untilNextRun: o.untilNextRun,
    turn: o.turn,
    lastTurn: o.identity.lastTurn,
    sameRoundContinuation: o.sameRoundContinuation
  });
  return {
    identity: o.turn !== void 0 ? { lastTurn: o.turn } : o.identity,
    release
  };
}
function cancelPayload(o) {
  return JSON.stringify({ sessionId: o.sessionId, keepAsr: o.keepAsr, reason: o.reason });
}
function auxClickPending(button, opts) {
  return button === 0 && opts.mac && opts.ctrlKey;
}
function isAuxClickToIgnore(pending, clickDetail) {
  return pending && clickDetail !== 0;
}
function isGestureEnd(armed, up) {
  if (!armed) return false;
  return armed.id === up.id && armed.button === up.button;
}
function pointerUpAction(armed, up) {
  if (!armed) return "unarmed";
  if (!isGestureEnd(armed, up)) return "ignore";
  return "finish";
}
function focusFailureAction(status, attempt) {
  if (status !== 403) return "silent";
  return attempt === 1 ? "retry-later" : "report-once";
}
async function reportFocus(o) {
  const wait = o.wait ?? ((ms2) => new Promise((r) => setTimeout(r, ms2)));
  const warn = o.warn ?? (() => {
  });
  const retryMs = o.retryMs ?? 800;
  let attempts = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    attempts++;
    let status;
    try {
      status = (await o.fetchImpl()).status;
    } catch {
      return { ok: false, reported: false, attempts, skipped: false };
    }
    const action = focusFailureAction(status, attempt);
    if (action === "silent") return { ok: status >= 200 && status < 300, reported: false, attempts, skipped: false };
    if (action === "retry-later") {
      if (o.sessionId === null) return { ok: false, reported: false, attempts, skipped: false };
      await wait(retryMs);
      if (o.stillRelevant && !o.stillRelevant()) {
        return { ok: false, reported: false, attempts, skipped: true };
      }
      continue;
    }
    warn({ sessionId: o.sessionId, status });
    return { ok: false, reported: true, attempts, skipped: false };
  }
  return { ok: false, reported: false, attempts, skipped: false };
}
var FOCUS_OWNER_DEFAULT = "default";
function focusSession(owners) {
  let last = null;
  for (const sessionId of owners.values()) last = sessionId;
  return last;
}
function focusClaim(owners, owner, sessionId) {
  owners.delete(owner);
  owners.set(owner, sessionId);
}
function focusRelease(owners, owner) {
  const before = focusSession(owners);
  owners.delete(owner);
  const focused = focusSession(owners);
  return { changed: before !== focused, focused };
}
function registerScopeDispose(host, raw) {
  host.effect(() => raw.dispose);
}
function createScopeBridge(raw) {
  const listeners2 = [];
  let off = null;
  function resubscribe() {
    off?.();
    off = raw.subscribe(forward);
  }
  function forward() {
    for (const entry of [...listeners2]) entry.fn();
  }
  const scope = {
    getSnapshot: () => raw.getSnapshot(),
    subscribe(fn) {
      const entry = { fn };
      listeners2.push(entry);
      if (listeners2.length === 1) off = raw.subscribe(forward);
      return () => {
        const i = listeners2.indexOf(entry);
        if (i >= 0) listeners2.splice(i, 1);
        if (listeners2.length === 0 && off !== null) {
          off();
          off = null;
        }
      };
    },
    set: (field, value) => raw.set(field, value)
  };
  return {
    scope,
    invalidate() {
      if (typeof raw.invalidate === "function") {
        raw.invalidate();
        return;
      }
      if (listeners2.length === 0) return;
      resubscribe();
    }
  };
}
var RENEW_WHILE_HIDDEN = true;
var IDLE_USER_ACTIVITY_CAP_MS = 2 * 60 * 60 * 1e3;
function idleBusy(input) {
  if (input.hidden && !RENEW_WHILE_HIDDEN) return false;
  return input.playing || input.turn === "agent-speaking" || input.running;
}
function idleAction(input) {
  if (input.busy && input.sinceUserActivityMs <= IDLE_USER_ACTIVITY_CAP_MS) return "renew";
  return input.warn ? "warn" : "exit";
}
function clampMenuRect(input) {
  const { menuW, menuH, left, top, right, bottom, vw, vh } = input;
  if (!(menuW > 0)) return { dx: 0, dy: 0, w: 0 };
  let dx = 0;
  let dy = 0;
  let w = 0;
  if (right > vw - 8) dx = vw - 8 - right;
  if (left + dx < 8) dx = 8 - left;
  if (vw < menuW + 16) w = Math.max(120, vw - 16);
  if (menuH > 0) {
    if (bottom > vh - 8) dy = vh - 8 - bottom;
    if (top + dy < 8) dy = 8 - top;
  }
  return { dx, dy, w };
}
var TOUCH_MENU_HOLD_MS = 450;
function canTouchLongPressMenu(input) {
  if (input.pointerType !== "touch" && input.pointerType !== "pen") return false;
  if (!input.hasScope || input.local !== "off") return false;
  if (input.mode === "hold" || input.playing || input.readingOutside) return false;
  return true;
}
var CAPTION_HISTORY_MAX = 8;
var CAPTION_LINGER_MS = 3500;
function pushCaptionHistory(history, text, max = CAPTION_HISTORY_MAX) {
  const clean2 = text.trim();
  if (!clean2) return [...history];
  if (history.length > 0 && history[history.length - 1] === clean2) return [...history];
  const next = [...history, clean2];
  return next.length > max ? next.slice(next.length - max) : next;
}
function shouldSkipDraftWriteback(quoteCount, attachCount) {
  return quoteCount > 0 || attachCount > 0;
}
var FIRST_USE_HINT_BASE = "dshvm-first-use-hint-seen";
function firstUseHintKey(mode, base = FIRST_USE_HINT_BASE) {
  if (mode === "hold") return `${base}:hold`;
  if (mode === "once") return `${base}:once`;
  return base;
}
function formatShortcutForDisplay(raw, isMac) {
  const clean2 = String(raw ?? "").trim();
  if (!clean2) return "";
  const parts = clean2.split("+").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return "";
  const mapped = parts.map((p) => {
    const low = p.toLowerCase();
    if (isMac) {
      if (low === "ctrl" || low === "control") return "\u2303 Control";
      if (low === "alt" || low === "option") return "\u2325 Option";
      if (low === "shift") return "\u21E7 Shift";
      if (low === "cmd" || low === "meta" || low === "command") return "\u2318 Command";
      if (low === "enter" || low === "return") return "Return";
      if (low === "space") return "Space";
      if (low === "tab") return "Tab";
      return p.length === 1 ? p.toUpperCase() : p;
    }
    if (low === "ctrl" || low === "control") return "Ctrl";
    if (low === "alt" || low === "option") return "Alt";
    if (low === "shift") return "Shift";
    if (low === "cmd" || low === "meta" || low === "command") return "Win/Super";
    if (low === "enter" || low === "return") return "Enter";
    if (low === "space") return "Space";
    if (low === "tab") return "Tab";
    return p.length === 1 ? p.toUpperCase() : p;
  });
  return mapped.join(isMac ? " + " : "+");
}

// src/engine-kind.ts
var TTS_ENGINE_KINDS2 = ["vits", "kokoro", "edge", "openai", "mimo"];
var DSH_TO_CORE_TTS = {
  vits: "vits-wasm",
  kokoro: "kokoro-daemon",
  openai: "openai-compat",
  mimo: "mimo"
};
function toCoreTtsKind(value) {
  return typeof value === "string" && Object.hasOwn(DSH_TO_CORE_TTS, value) ? DSH_TO_CORE_TTS[value] : void 0;
}
function asTtsEngineKind2(value) {
  return TTS_ENGINE_KINDS2.includes(value) ? value : "vits";
}
function isCloudEngine(value) {
  return value === "edge" || isCloudTtsEngine(toCoreTtsKind(value));
}
function isThirdPartyEngine(value) {
  return isThirdPartyTtsEngine(toCoreTtsKind(value));
}

// src/voice-resolution.ts
function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}
function resolvePresetVoice(settingVoice, presetVoice) {
  return clean(settingVoice) || clean(presetVoice);
}

// src/runtime-boot.ts
var runtimeBoot = null;
var listeners = /* @__PURE__ */ new Set();
function setRuntimeBoot(boot) {
  if (runtimeBoot === boot) return;
  runtimeBoot = boot;
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
    }
  }
}
function getRuntimeBoot() {
  return runtimeBoot;
}
function subscribeRuntimeBoot(fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// src/settings-form.tsx
var React = __toESM(require("react"), 1);
var import_react7 = require("react");

// src/spoken-language.ts
function isChineseEdgeOrKokoroVoice(engine, voice) {
  const v = (voice ?? "").trim();
  if (engine === "edge") return /^zh-/i.test(v || "zh-CN-XiaoxiaoNeural");
  if (engine === "kokoro") {
    const hit = findKokoroVoice(v || "zf_xiaobei");
    if (!hit) return false;
    const id = KOKORO_SPEAKERS_103[hit.sid] ?? hit.name;
    return /^z[fm]_/i.test(id);
  }
  return false;
}
function hinglishVoiceWarning(engine, voice, maya) {
  if (!maya || maya.spokenLinesActive !== true) return false;
  const lang2 = maya.speechLanguage;
  if (lang2 !== "hinglish" && lang2 !== "auto") return false;
  return isChineseEdgeOrKokoroVoice(engine, voice);
}

// src/voice-labels.ts
var SEP = " \xB7 ";
var name = (n) => lang() === "zh" ? n.zh : n.en;
var genderWord = (g) => t(g === "F" ? "genderFemale" : "genderMale");
var ACCENT_KEY = {
  mandarin: "accentMandarin",
  northeast: "accentNortheast",
  shaanxi: "accentShaanxi",
  cantonese: "accentCantonese",
  taiwan: "accentTaiwan",
  english: "accentEnglish"
};
var STYLE_KEY = {
  deep: "styleDeep",
  rich: "styleRich",
  clear: "styleClear",
  magnetic: "styleMagnetic"
};
function edgeCommonOptions() {
  return EDGE_COMMON_VOICES.map((o) => ({
    v: o.v,
    label: [name(o), genderWord(o.gender), t(ACCENT_KEY[o.accent])].join(SEP)
  }));
}
function vitsOptions() {
  return VITS_SPEAKERS.map((s) => ({ v: s.name, label: [name(s), genderWord(s.gender)].join(SEP) }));
}
function kokoroOption(sid) {
  const style = KOKORO_POPULAR_MALE[sid];
  if (style) return { v: String(sid), label: [String(sid), t(STYLE_KEY[style]), t("voiceKokoroPopularMale")].join(SEP) };
  const named = KOKORO_NAMED[sid];
  if (named) return { v: named.name, label: [name(named), t("voiceKokoroChineseFemale")].join(SEP) };
  const hz = KOKORO_F0[sid] ?? null;
  if (hz === null) return { v: String(sid), label: [String(sid), t("voiceKokoroGeneric")].join(SEP) };
  return { v: String(sid), label: [String(sid), t(hz < 180 ? "voiceKokoroMale" : "voiceKokoroFemale"), `${hz}Hz`].join(SEP) };
}
function kokoroOptions() {
  return [
    ...KOKORO_PINNED.map((sid) => kokoroOption(sid)),
    ...KOKORO_F0.map((_, sid) => kokoroOption(sid)).filter((o) => !KOKORO_PINNED.includes(Number(o.v)))
  ];
}
function genderFromEdge(g) {
  return g === "Female" ? t("genderFemale") : g === "Male" ? t("genderMale") : g === "Neutral" ? t("genderNeutral") : g;
}
function hostOptions() {
  return [
    { v: "https://huggingface.co", label: `${t("hostOfficial")} huggingface.co` },
    { v: "https://hf-mirror.com", label: `${t("hostMirror")} hf-mirror.com` }
  ];
}
var edgeCleanName = (fn) => fn.replace(/^Microsoft\s+/, "").replace(/\s+Online\s+\(Natural\)/, "").split(/\s*-\s*/)[0].trim();
function edgeAllOptions(raw, locale) {
  const all = raw.map((r) => ({ v: r.ShortName, label: `${edgeCleanName(r.FriendlyName) || r.ShortName}${SEP}${genderFromEdge(r.Gender)}` })).sort((a, b) => a.label.localeCompare(b.label, locale || void 0));
  const common = edgeCommonOptions();
  const commonKeys = new Set(common.map((o) => o.v));
  const pinned = common.filter((o) => all.some((a) => a.v === o.v));
  return [...pinned, ...all.filter((a) => !commonKeys.has(a.v))];
}
function voiceLangHint(engine, voice) {
  if (engine !== "edge") return "";
  const v = voice || "zh-CN-XiaoxiaoNeural";
  if (lang() === "en" && /^zh-/i.test(v)) return " " + t("voiceHintChineseVoice");
  if (lang() === "zh" && /^en-/i.test(v)) return " " + t("voiceHintEnglishVoice");
  return "";
}

// src/effective-pending.ts
var NEXT_ENTRY_FIELD_SPECS = [
  { key: "interruptLevel", label: "interruptLevelLabel" },
  { key: "bargeInMode", label: "bargeInModeLabel" },
  { key: "echoGateDb", label: "echoGateDbLabel" },
  { key: "autoResume", label: "autoResumeLabel" },
  { key: "wakeWord", label: "wakeWordLabel" },
  { key: "toolBeep", label: "toolBeepLabel" },
  { key: "captionFontSize", label: "captionFontSizeLabel" },
  { key: "captionMaxWidth", label: "captionMaxWidthLabel" },
  { key: "backchannelYield", label: "backchannelYieldLabel" },
  { key: "yieldMs", label: "yieldMsLabel" },
  { key: "bargeInSalvage", label: "bargeInSalvageLabel" },
  { key: "llmCorrect", label: "llmCorrectLabel" },
  { key: "idleTimeoutMinutes", label: "idleTimeoutMinutesLabel" }
];
function computePendingFields(effective, value, ready, specs = NEXT_ENTRY_FIELD_SPECS) {
  if (!ready || !effective) return [];
  return specs.filter((f) => effective[f.key] !== void 0 && effective[f.key] !== value[f.key]);
}

// node_modules/.pnpm/@deepseek-ai+cosmokit@1.10.0/node_modules/@deepseek-ai/cosmokit/lib/index.js
function isNullable(value) {
  return value === null || value === void 0;
}
function isPlainObject(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}
function filterKeys(object, filter) {
  return Object.fromEntries(Object.entries(object).filter(([key, value]) => filter(key, value)));
}
function mapValues(object, transform) {
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value, key)]));
}
function pick(source, keys, forced) {
  if (!keys) return { ...source };
  const result = {};
  for (const key of keys) if (forced || source[key] !== void 0) result[key] = source[key];
  return result;
}
var write = /* @__PURE__ */ Symbol.for("cosmokit.volatile.write");
function snapshot(value, ancestors = /* @__PURE__ */ new Set()) {
  if (typeof value === "function") throw new TypeError("volatile config cannot contain functions");
  if (value === null || typeof value !== "object") return value;
  if (ancestors.has(value)) throw new TypeError("volatile config cannot contain cycles");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return Object.freeze(value.map((item) => snapshot(item, ancestors)));
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError("volatile config objects must be plain objects or arrays");
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item, ancestors)])));
  } finally {
    ancestors.delete(value);
  }
}
function createVolatile(value) {
  let current = snapshot(value);
  return Object.freeze({
    get: () => current,
    [write]: (value2) => {
      current = value2;
    }
  });
}
function isVolatile(value) {
  return typeof value === "object" && value !== null && write in value;
}
function is(type, value) {
  if (arguments.length === 1) return (value2) => is(type, value2);
  return type in globalThis && value instanceof globalThis[type] || Object.prototype.toString.call(value).slice(8, -1) === type;
}
function isArrayBufferLike(value) {
  return is("ArrayBuffer", value) || is("SharedArrayBuffer", value);
}
function isArrayBufferSource(value) {
  return isArrayBufferLike(value) || ArrayBuffer.isView(value);
}
var Binary;
(function(Binary2) {
  Binary2.is = isArrayBufferLike;
  Binary2.isSource = isArrayBufferSource;
  function fromSource(source) {
    if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    else return source;
  }
  Binary2.fromSource = fromSource;
  function toBase64(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("base64");
    let binary = "";
    const bytes = new Uint8Array(source);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  Binary2.toBase64 = toBase64;
  function fromBase64(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "base64"));
    return Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  }
  Binary2.fromBase64 = fromBase64;
  function toHex(source) {
    source = fromSource(source);
    if (typeof Buffer !== "undefined") return Buffer.from(source).toString("hex");
    return Array.from(new Uint8Array(source), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  Binary2.toHex = toHex;
  function fromHex(source) {
    if (typeof Buffer !== "undefined") return fromSource(Buffer.from(source, "hex"));
    const hex = source.length % 2 === 0 ? source : source.slice(0, source.length - 1);
    const buffer = [];
    for (let i = 0; i < hex.length; i += 2) buffer.push(parseInt(`${hex[i]}${hex[i + 1]}`, 16));
    return Uint8Array.from(buffer).buffer;
  }
  Binary2.fromHex = fromHex;
})(Binary || (Binary = {}));
var base64ToArrayBuffer = Binary.fromBase64;
var arrayBufferToBase64 = Binary.toBase64;
var hexToArrayBuffer = Binary.fromHex;
var arrayBufferToHex = Binary.toHex;
function clone(source, refs = /* @__PURE__ */ new Map()) {
  if (!source || typeof source !== "object") return source;
  if (is("Date", source)) return new Date(source.valueOf());
  if (is("RegExp", source)) return new RegExp(source.source, source.flags);
  if (isArrayBufferLike(source)) return source.slice(0);
  if (ArrayBuffer.isView(source)) return source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
  const cached = refs.get(source);
  if (cached) return cached;
  if (Array.isArray(source)) {
    const result2 = [];
    refs.set(source, result2);
    source.forEach((value, index) => {
      result2[index] = Reflect.apply(clone, null, [value, refs]);
    });
    return result2;
  }
  const result = Object.create(Object.getPrototypeOf(source));
  refs.set(source, result);
  for (const key of Reflect.ownKeys(source)) {
    const descriptor = { ...Reflect.getOwnPropertyDescriptor(source, key) };
    if ("value" in descriptor) descriptor.value = Reflect.apply(clone, null, [descriptor.value, refs]);
    Reflect.defineProperty(result, key, descriptor);
  }
  return result;
}
function deepEqual(a, b, strict) {
  const ancestors = /* @__PURE__ */ new Set();
  function compare(a2, b2) {
    if (a2 === b2) return true;
    if (isVolatile(a2) || isVolatile(b2)) return isVolatile(a2) && isVolatile(b2);
    if (!strict && isNullable(a2) && isNullable(b2)) return true;
    if (typeof a2 !== typeof b2 || typeof a2 !== "object" || !a2 || !b2) return false;
    if (ancestors.has(a2)) return false;
    function check(test, then) {
      return test(a2) ? test(b2) ? then(a2, b2) : false : test(b2) ? false : void 0;
    }
    ancestors.add(a2);
    try {
      return check(Array.isArray, (a3, b3) => {
        if (a3.length !== b3.length) return false;
        for (let index = 0; index < a3.length; index++) if (!compare(a3[index], b3[index])) return false;
        return true;
      }) ?? check(is("Date"), (a3, b3) => a3.valueOf() === b3.valueOf()) ?? check(is("URL"), (a3, b3) => a3.href === b3.href) ?? check(is("RegExp"), (a3, b3) => a3.source === b3.source && a3.flags === b3.flags) ?? check(isArrayBufferLike, (a3, b3) => {
        if (a3.byteLength !== b3.byteLength) return false;
        const viewA = new Uint8Array(a3);
        const viewB = new Uint8Array(b3);
        for (let i = 0; i < viewA.length; i++) if (viewA[i] !== viewB[i]) return false;
        return true;
      }) ?? ((!strict || [a2, b2].every((value) => Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) && Object.keys({
        ...a2,
        ...b2
      }).every((key) => compare(a2[key], b2[key])));
    } finally {
      ancestors.delete(a2);
    }
  }
  return compare(a, b);
}
var Time;
(function(Time2) {
  Time2.millisecond = 1;
  Time2.second = 1e3;
  Time2.minute = Time2.second * 60;
  Time2.hour = Time2.minute * 60;
  Time2.day = Time2.hour * 24;
  Time2.week = Time2.day * 7;
  let timezoneOffset = (/* @__PURE__ */ new Date()).getTimezoneOffset();
  function setTimezoneOffset(offset) {
    timezoneOffset = offset;
  }
  Time2.setTimezoneOffset = setTimezoneOffset;
  function getTimezoneOffset() {
    return timezoneOffset;
  }
  Time2.getTimezoneOffset = getTimezoneOffset;
  function getDateNumber(date2 = /* @__PURE__ */ new Date(), offset) {
    if (typeof date2 === "number") date2 = new Date(date2);
    if (offset === void 0) offset = timezoneOffset;
    return Math.floor((date2.valueOf() / Time2.minute - offset) / 1440);
  }
  Time2.getDateNumber = getDateNumber;
  function fromDateNumber(value, offset) {
    const date2 = new Date(value * Time2.day);
    if (offset === void 0) offset = timezoneOffset;
    return new Date(+date2 + offset * Time2.minute);
  }
  Time2.fromDateNumber = fromDateNumber;
  const numeric = /\d+(?:\.\d+)?/.source;
  const timeRegExp = new RegExp(`^${[
    "w(?:eek(?:s)?)?",
    "d(?:ay(?:s)?)?",
    "h(?:our(?:s)?)?",
    "m(?:in(?:ute)?(?:s)?)?",
    "s(?:ec(?:ond)?(?:s)?)?"
  ].map((unit) => `(${numeric}${unit})?`).join("")}$`);
  function parseTime(source) {
    const capture = timeRegExp.exec(source);
    if (!capture) return 0;
    return (parseFloat(capture[1]) * Time2.week || 0) + (parseFloat(capture[2]) * Time2.day || 0) + (parseFloat(capture[3]) * Time2.hour || 0) + (parseFloat(capture[4]) * Time2.minute || 0) + (parseFloat(capture[5]) * Time2.second || 0);
  }
  Time2.parseTime = parseTime;
  function parseDate(date2) {
    const parsed = parseTime(date2);
    if (parsed) date2 = Date.now() + parsed;
    else if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).toLocaleDateString()}-${date2}`;
    else if (/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/.test(date2)) date2 = `${(/* @__PURE__ */ new Date()).getFullYear()}-${date2}`;
    return date2 ? new Date(date2) : /* @__PURE__ */ new Date();
  }
  Time2.parseDate = parseDate;
  function format(ms2) {
    const abs = Math.abs(ms2);
    if (abs >= Time2.day - Time2.hour / 2) return Math.round(ms2 / Time2.day) + "d";
    else if (abs >= Time2.hour - Time2.minute / 2) return Math.round(ms2 / Time2.hour) + "h";
    else if (abs >= Time2.minute - Time2.second / 2) return Math.round(ms2 / Time2.minute) + "m";
    else if (abs >= Time2.second) return Math.round(ms2 / Time2.second) + "s";
    return ms2 + "ms";
  }
  Time2.format = format;
  function toDigits(source, length = 2) {
    return source.toString().padStart(length, "0");
  }
  Time2.toDigits = toDigits;
  function template(template2, time = /* @__PURE__ */ new Date()) {
    return template2.replace("yyyy", time.getFullYear().toString()).replace("yy", time.getFullYear().toString().slice(2)).replace("MM", toDigits(time.getMonth() + 1)).replace("dd", toDigits(time.getDate())).replace("hh", toDigits(time.getHours())).replace("mm", toDigits(time.getMinutes())).replace("ss", toDigits(time.getSeconds())).replace("SSS", toDigits(time.getMilliseconds(), 3));
  }
  Time2.template = template;
})(Time || (Time = {}));

// node_modules/.pnpm/@deepseek-ai+schemastery@3.20.0/node_modules/@deepseek-ai/schemastery/lib/index.mjs
var kSchema = /* @__PURE__ */ Symbol.for("schemastery");
var kValidationError = /* @__PURE__ */ Symbol.for("ValidationError");
globalThis.__schemastery_index__ ??= 0;
globalThis.__schemastery_refs__ = void 0;
var ValidationError = class extends TypeError {
  options;
  name = "ValidationError";
  constructor(message, options) {
    let prefix = "$";
    for (const segment of options.path || []) if (typeof segment === "string") prefix += "." + segment;
    else if (typeof segment === "number") prefix += "[" + segment + "]";
    else if (typeof segment === "symbol") prefix += `[Symbol(${segment.toString()})]`;
    if (prefix.startsWith(".")) prefix = prefix.slice(1);
    super((prefix === "$" ? "" : `${prefix} `) + message);
    this.options = options;
  }
  static is(error) {
    return !!error?.[kValidationError];
  }
};
Object.defineProperty(ValidationError.prototype, kValidationError, { value: true });
var Schema = function(options) {
  const schema = function(data, options2 = {}) {
    return Schema.resolve(data, schema, options2)[0];
  };
  if (options.refs) {
    const refs = mapValues(options.refs, (options2) => new Schema(options2));
    const getRef = (uid) => refs[uid];
    for (const key in refs) {
      const options2 = refs[key];
      options2.sKey = getRef(options2.sKey);
      options2.inner = getRef(options2.inner);
      options2.list = options2.list && options2.list.map(getRef);
      options2.dict = options2.dict && mapValues(options2.dict, getRef);
    }
    return refs[options.uid];
  }
  Object.assign(schema, options);
  if (typeof schema.callback === "string") try {
    schema.callback = new Function("return " + schema.callback)();
  } catch {
  }
  Object.defineProperty(schema, "uid", { value: globalThis.__schemastery_index__++ });
  Object.setPrototypeOf(schema, Schema.prototype);
  schema.meta ||= {};
  schema.toString = schema.toString.bind(schema);
  return schema;
};
Schema.prototype = Object.create(Function.prototype);
Schema.prototype[kSchema] = true;
Object.defineProperty(Schema.prototype, "~standard", { get() {
  return {
    version: 1,
    vendor: "schemastery",
    validate: (value) => {
      try {
        return { value: Schema.resolve(value, this, {})[0] };
      } catch (error) {
        if (ValidationError.is(error)) return { issues: [{
          message: error.message,
          path: error.options.path
        }] };
        throw error;
      }
    }
  };
} });
Schema.ValidationError = ValidationError;
Schema.prototype.toJSON = function toJSON() {
  if (globalThis.__schemastery_refs__) {
    globalThis.__schemastery_refs__[this.uid] ??= JSON.parse(JSON.stringify({ ...this }));
    return this.uid;
  }
  globalThis.__schemastery_refs__ = { [this.uid]: { ...this } };
  globalThis.__schemastery_refs__[this.uid] = JSON.parse(JSON.stringify({ ...this }));
  const result = {
    uid: this.uid,
    refs: globalThis.__schemastery_refs__
  };
  globalThis.__schemastery_refs__ = void 0;
  return result;
};
Schema.prototype.set = function set(key, value) {
  this.dict[key] = value;
  return this;
};
Schema.prototype.push = function push(value) {
  this.list.push(value);
  return this;
};
function mergeDesc(original, messages) {
  const result = typeof original === "string" ? { "": original } : { ...original };
  for (const locale in messages) {
    const value = messages[locale];
    if (value?.$description || value?.$desc) result[locale] = value.$description || value.$desc;
    else if (typeof value === "string") result[locale] = value;
  }
  return result;
}
function getInner(value) {
  return value?.$value ?? value?.$inner;
}
function extractKeys(data) {
  return filterKeys(data ?? {}, (key) => !key.startsWith("$"));
}
Schema.prototype.i18n = function i18n(messages) {
  const schema = Schema(this);
  const desc = mergeDesc(schema.meta.description, messages);
  if (Object.keys(desc).length) schema.meta.description = desc;
  if (schema.dict) schema.dict = mapValues(schema.dict, (inner, key) => {
    return inner.i18n(mapValues(messages, (data) => getInner(data)?.[key] ?? data?.[key]));
  });
  if (schema.list) schema.list = schema.list.map((inner, index) => {
    return inner.i18n(mapValues(messages, (data = {}) => {
      if (Array.isArray(getInner(data))) return getInner(data)[index];
      if (Array.isArray(data)) return data[index];
      return extractKeys(data);
    }));
  });
  if (schema.inner) schema.inner = schema.inner.i18n(mapValues(messages, (data) => {
    if (getInner(data)) return getInner(data);
    return extractKeys(data);
  }));
  if (schema.sKey) schema.sKey = schema.sKey.i18n(mapValues(messages, (data) => data?.$key));
  return schema;
};
Schema.prototype.extra = function extra(key, value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
};
for (const key of [
  "required",
  "disabled",
  "collapse",
  "hidden",
  "loose"
]) Object.assign(Schema.prototype, { [key](value = true) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.deprecated = function deprecated() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "deprecated",
    type: "danger"
  });
  return schema;
};
Schema.prototype.experimental = function experimental() {
  const schema = Schema(this);
  schema.meta.badges ||= [];
  schema.meta.badges.push({
    text: "experimental",
    type: "warning"
  });
  return schema;
};
Schema.prototype.pattern = function pattern(regexp) {
  const schema = Schema(this);
  const pattern2 = pick(regexp, ["source", "flags"]);
  schema.meta = {
    ...schema.meta,
    pattern: pattern2
  };
  return schema;
};
Schema.prototype.simplify = function simplify(value) {
  if (isVolatile(value)) value = value.get();
  if (deepEqual(value, this.meta.default, this.type === "dict")) return null;
  if (isNullable(value)) return value;
  if (this.type === "object" || this.type === "dict") {
    const result = {};
    for (const key in value) {
      const item = (this.type === "object" ? this.dict[key] : this.inner)?.simplify(value[key]);
      if (this.type === "dict" || !isNullable(item)) result[key] = item;
    }
    if (deepEqual(result, this.meta.default, this.type === "dict")) return null;
    return result;
  } else if (this.type === "array" || this.type === "tuple") {
    const result = [];
    value.forEach((value2, index) => {
      const schema = this.type === "array" ? this.inner : this.list[index];
      const item = schema ? schema.simplify(value2) : value2;
      result.push(item);
    });
    return result;
  } else if (this.type === "intersect") {
    const result = {};
    for (const item of this.list) Object.assign(result, item.simplify(value));
    return result;
  } else if (this.type === "union") for (const schema of this.list) try {
    Schema.resolve(value, schema, {});
    return schema.simplify(value);
  } catch {
  }
  return value;
};
Schema.prototype.toString = function toString(inline) {
  return formatters[this.type]?.(this, inline) ?? `Schema<${this.type}>`;
};
Schema.prototype.role = function role(role, extra2) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    role,
    extra: extra2
  };
  return schema;
};
for (const key of [
  "default",
  "link",
  "comment",
  "description",
  "max",
  "min",
  "step"
]) Object.assign(Schema.prototype, { [key](value) {
  const schema = Schema(this);
  schema.meta = {
    ...schema.meta,
    [key]: value
  };
  return schema;
} });
Schema.prototype.volatile = function volatile() {
  if (this.meta.volatile) throw new TypeError("volatile schema is already wrapped");
  return this.extra("volatile", true);
};
var resolvers = {};
var checkedVolatile = /* @__PURE__ */ Symbol("checked-volatile-schema");
function validateVolatileSchema(schema, path = [], blocked = false, seen = /* @__PURE__ */ new Map()) {
  const states = seen.get(schema) ?? /* @__PURE__ */ new Set();
  if (states.has(blocked)) return;
  states.add(blocked);
  seen.set(schema, states);
  if (schema.meta?.volatile && blocked) throw new ValidationError("volatile fields require a fixed object path without an enclosing volatile field", { path });
  const nested = blocked || !!schema.meta?.volatile;
  if (schema.dict) for (const [key, child] of Object.entries(schema.dict)) validateVolatileSchema(child, [...path, key], nested, seen);
  if (schema.sKey) validateVolatileSchema(schema.sKey, [...path, "<key>"], true, seen);
  if (schema.inner && (schema.type !== "lazy" || schema.inner[kSchema])) validateVolatileSchema(schema.inner, [...path, "*"], true, seen);
  if (schema.list) for (let index = 0; index < schema.list.length; index++) validateVolatileSchema(schema.list[index], [...path, String(index)], true, seen);
}
Schema.extend = function extend(type, resolve2) {
  resolvers[type] = resolve2;
};
Schema.resolve = function resolve(data, schema, options = {}, strict = false) {
  if (!schema) return [data];
  if (!options[checkedVolatile]) {
    validateVolatileSchema(schema, options.path);
    options = {
      ...options,
      [checkedVolatile]: true
    };
  }
  if (schema.meta?.volatile) {
    const inner = Schema(schema);
    inner.meta = {
      ...schema.meta,
      volatile: false
    };
    const [value, adapted] = Schema.resolve(data, inner, options, strict);
    try {
      return [createVolatile(value), adapted];
    } catch (error) {
      throw new ValidationError(error instanceof Error ? error.message : String(error), options);
    }
  }
  if (options.ignore?.(data, schema)) return [data];
  if (isNullable(data) && schema.type !== "lazy") {
    if (schema.meta.required) throw new ValidationError(`missing required value`, options);
    let current = schema;
    let fallback = schema.meta.default;
    while (current?.type === "intersect" && isNullable(fallback)) {
      current = current.list[0];
      fallback = current?.meta.default;
    }
    if (isNullable(fallback)) return [data];
    data = clone(fallback);
  }
  const callback = resolvers[schema.type];
  if (!callback) throw new ValidationError(`unsupported type "${schema.type}"`, options);
  try {
    return callback(data, schema, options, strict);
  } catch (error) {
    if (!schema.meta.loose) throw error;
    return [schema.meta.default];
  }
};
Schema.from = function from(source) {
  if (isNullable(source)) return Schema.any();
  else if ([
    "string",
    "number",
    "boolean"
  ].includes(typeof source)) return Schema.const(source).required();
  else if (source[kSchema]) return source;
  else if (typeof source === "function") switch (source) {
    case String:
      return Schema.string().required();
    case Number:
      return Schema.number().required();
    case Boolean:
      return Schema.boolean().required();
    case Function:
      return Schema.function().required();
    default:
      return Schema.is(source).required();
  }
  else throw new TypeError(`cannot infer schema from ${source}`);
};
Schema.lazy = function lazy(builder) {
  const toJSON2 = () => {
    if (!schema.inner[kSchema]) {
      schema.inner = schema.builder();
      schema.inner.meta = {
        ...schema.meta,
        ...schema.inner.meta
      };
    }
    return schema.inner.toJSON();
  };
  const schema = new Schema({
    type: "lazy",
    builder,
    inner: { toJSON: toJSON2 }
  });
  return schema;
};
Schema.natural = function natural() {
  return Schema.number().step(1).min(0);
};
Schema.percent = function percent() {
  return Schema.number().step(0.01).min(0).max(1).role("slider");
};
Schema.date = function date() {
  return Schema.union([Schema.is(Date), Schema.transform(Schema.string().role("datetime"), (value, options) => {
    const date2 = new Date(value);
    if (isNaN(+date2)) throw new ValidationError(`invalid date "${value}"`, options);
    return date2;
  }, true)]);
};
Schema.regExp = function regExp(flag = "") {
  return Schema.union([Schema.is(RegExp), Schema.transform(Schema.string().role("regexp", { flag }), (value, options) => {
    try {
      return new RegExp(value, flag);
    } catch (e) {
      throw new ValidationError(e.message, options);
    }
  }, true)]);
};
Schema.arrayBuffer = function arrayBuffer(encoding) {
  return Schema.union([
    Schema.is(ArrayBuffer),
    Schema.is(SharedArrayBuffer),
    Schema.transform(Schema.any(), (value, options) => {
      if (Binary.isSource(value)) return Binary.fromSource(value);
      throw new ValidationError(`expected ArrayBufferSource but got ${value}`, options);
    }, true),
    ...encoding ? [Schema.transform(Schema.string(), (value, options) => {
      try {
        return encoding === "base64" ? Binary.fromBase64(value) : Binary.fromHex(value);
      } catch (e) {
        throw new ValidationError(e.message, options);
      }
    }, true)] : []
  ]);
};
Schema.extend("lazy", (data, schema, options, strict) => {
  if (!schema.inner[kSchema]) {
    schema.inner = schema.builder();
    schema.inner.meta = {
      ...schema.meta,
      ...schema.inner.meta
    };
    validateVolatileSchema(schema.inner, options.path, true);
  }
  return Schema.resolve(data, schema.inner, options, strict);
});
Schema.extend("any", (data) => {
  return [data];
});
Schema.extend("never", (data, _, options) => {
  throw new ValidationError(`expected nullable but got ${data}`, options);
});
Schema.extend("const", (data, { value }, options) => {
  if (deepEqual(data, value)) return [value];
  throw new ValidationError(`expected ${value} but got ${data}`, options);
});
function checkWithinRange(data, meta, description, options, skipMin = false) {
  const { max = Infinity, min = -Infinity } = meta;
  if (data > max) throw new ValidationError(`expected ${description} <= ${max} but got ${data}`, options);
  if (data < min && !skipMin) throw new ValidationError(`expected ${description} >= ${min} but got ${data}`, options);
}
Schema.extend("string", (data, { meta }, options) => {
  if (typeof data !== "string") throw new ValidationError(`expected string but got ${data}`, options);
  if (meta.pattern) {
    const regexp = new RegExp(meta.pattern.source, meta.pattern.flags);
    if (!regexp.test(data)) throw new ValidationError(`expect string to match regexp ${regexp}`, options);
  }
  checkWithinRange(data.length, meta, "string length", options);
  return [data];
});
function decimalShift(data, digits) {
  const str = data.toString();
  if (str.includes("e")) return data * Math.pow(10, digits);
  const index = str.indexOf(".");
  if (index === -1) return data * Math.pow(10, digits);
  const frac = str.slice(index + 1);
  const integer = str.slice(0, index);
  if (frac.length <= digits) return +(integer + frac.padEnd(digits, "0"));
  return +(integer + frac.slice(0, digits) + "." + frac.slice(digits));
}
function isMultipleOf(data, min, step) {
  step = Math.abs(step);
  if (!/^\d+\.\d+$/.test(step.toString())) return (data - min) % step === 0;
  const index = step.toString().indexOf(".");
  const digits = step.toString().slice(index + 1).length;
  return Math.abs(decimalShift(data, digits) - decimalShift(min, digits)) % decimalShift(step, digits) === 0;
}
Schema.extend("number", (data, { meta }, options) => {
  if (typeof data !== "number") throw new ValidationError(`expected number but got ${data}`, options);
  checkWithinRange(data, meta, "number", options);
  const { step } = meta;
  if (step && !isMultipleOf(data, meta.min ?? 0, step)) throw new ValidationError(`expected number multiple of ${step} but got ${data}`, options);
  return [data];
});
Schema.extend("boolean", (data, _, options) => {
  if (typeof data === "boolean") return [data];
  throw new ValidationError(`expected boolean but got ${data}`, options);
});
Schema.extend("bitset", (data, { bits, meta }, options) => {
  let value = 0, keys = [];
  if (typeof data === "number") {
    value = data;
    for (const key in bits) if (data & bits[key]) keys.push(key);
  } else if (Array.isArray(data)) {
    keys = data;
    for (const key of keys) {
      if (typeof key !== "string") throw new ValidationError(`expected string but got ${key}`, options);
      if (key in bits) value |= bits[key];
    }
  } else throw new ValidationError(`expected number or array but got ${data}`, options);
  if (value === meta.default) return [value];
  return [value, keys];
});
Schema.extend("function", (data, _, options) => {
  if (typeof data === "function") return [data];
  throw new ValidationError(`expected function but got ${data}`, options);
});
Schema.extend("is", (data, { constructor }, options) => {
  if (typeof constructor === "function") {
    if (data instanceof constructor) return [data];
    throw new ValidationError(`expected ${constructor.name} but got ${data}`, options);
  } else {
    if (isNullable(data)) throw new ValidationError(`expected ${constructor} but got ${data}`, options);
    let prototype = Object.getPrototypeOf(data);
    while (prototype) {
      if (prototype.constructor?.name === constructor) return [data];
      prototype = Object.getPrototypeOf(prototype);
    }
    throw new ValidationError(`expected ${constructor} but got ${data}`, options);
  }
});
function property(data, key, schema, options) {
  try {
    const [value, adapted] = Schema.resolve(data[key], schema, {
      ...options,
      path: [...options.path || [], key]
    });
    if (adapted !== void 0) data[key] = adapted;
    return value;
  } catch (e) {
    if (!options?.autofix) throw e;
    delete data[key];
    return schema.meta.volatile ? createVolatile(schema.meta.default) : schema.meta.default;
  }
}
Schema.extend("array", (data, { inner, meta }, options) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  checkWithinRange(data.length, meta, "array length", options, !isNullable(inner.meta.default));
  return [data.map((_, index) => property(data, index, inner, options))];
});
Schema.extend("dict", (data, { inner, sKey }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in data) {
    let rKey;
    try {
      rKey = Schema.resolve(key, sKey, options)[0];
    } catch (error) {
      if (strict) continue;
      throw error;
    }
    result[rKey] = property(data, key, inner, options);
    data[rKey] = data[key];
    if (key !== rKey) delete data[key];
  }
  return [result];
});
Schema.extend("tuple", (data, { list }, options, strict) => {
  if (!Array.isArray(data)) throw new ValidationError(`expected array but got ${data}`, options);
  const result = list.map((inner, index) => property(data, index, inner, options));
  if (strict) return [result];
  result.push(...data.slice(list.length));
  return [result];
});
function merge(result, data) {
  for (const key in data) {
    if (key in result) continue;
    result[key] = data[key];
  }
}
Schema.extend("object", (data, { dict }, options, strict) => {
  if (!isPlainObject(data)) throw new ValidationError(`expected object but got ${data}`, options);
  const result = {};
  for (const key in dict) {
    const value = property(data, key, dict[key], options);
    if (!isNullable(value) || key in data) result[key] = value;
  }
  if (!strict) merge(result, data);
  return [result];
});
Schema.extend("union", (data, { list, toString: toString2 }, options, strict) => {
  const messages = [];
  for (const inner of list) try {
    return Schema.resolve(data, inner, options, strict);
  } catch (error) {
    messages.push(error);
  }
  throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
});
Schema.extend("intersect", (data, { list, toString: toString2 }, options, strict) => {
  if (!list.length) return [data];
  let result;
  for (const inner of list) {
    const value = Schema.resolve(data, inner, options, true)[0];
    if (isNullable(value)) continue;
    if (isNullable(result)) result = value;
    else if (typeof result !== typeof value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
    else if (typeof value === "object") merge(result ??= {}, value);
    else if (result !== value) throw new ValidationError(`expected ${toString2()} but got ${JSON.stringify(data)}`, options);
  }
  if (!strict && isPlainObject(data)) merge(result, data);
  return [result];
});
Schema.extend("transform", (data, { inner, callback, preserve }, options) => {
  const [result, adapted = data] = Schema.resolve(data, inner, options, true);
  if (preserve) return [callback(result)];
  else return [callback(result), callback(adapted)];
});
var formatters = {};
function defineMethod(name2, keys, format) {
  formatters[name2] = format;
  Object.assign(Schema, { [name2](...args) {
    const schema = new Schema({ type: name2 });
    keys.forEach((key, index) => {
      switch (key) {
        case "sKey":
          schema.sKey = args[index] ?? Schema.string();
          break;
        case "inner":
          schema.inner = Schema.from(args[index]);
          break;
        case "list":
          schema.list = args[index].map(Schema.from);
          break;
        case "dict":
          schema.dict = mapValues(args[index], Schema.from);
          break;
        case "bits":
          schema.bits = {};
          for (const key2 in args[index]) {
            if (typeof args[index][key2] !== "number") continue;
            schema.bits[key2] = args[index][key2];
          }
          break;
        case "callback": {
          const callback = schema.callback = args[index];
          callback["toJSON"] ||= () => callback.toString();
          break;
        }
        case "constructor": {
          const constructor = schema.constructor = args[index];
          if (typeof constructor === "function") constructor["toJSON"] ||= () => constructor["name"];
          break;
        }
        default:
          schema[key] = args[index];
      }
    });
    if (name2 === "object" || name2 === "dict") schema.meta.default = {};
    else if (name2 === "array" || name2 === "tuple") schema.meta.default = [];
    else if (name2 === "bitset") schema.meta.default = 0;
    return schema;
  } });
}
defineMethod("is", ["constructor"], ({ constructor }) => {
  if (typeof constructor === "function") return constructor.name;
  else return constructor;
});
defineMethod("any", [], () => "any");
defineMethod("never", [], () => "never");
defineMethod("const", ["value"], ({ value }) => typeof value === "string" ? JSON.stringify(value) : value);
defineMethod("string", [], () => "string");
defineMethod("number", [], () => "number");
defineMethod("boolean", [], () => "boolean");
defineMethod("bitset", ["bits"], () => "bitset");
defineMethod("function", [], () => "function");
defineMethod("array", ["inner"], ({ inner }) => `${inner.toString(true)}[]`);
defineMethod("dict", ["inner", "sKey"], ({ inner, sKey }) => `{ [key: ${sKey.toString()}]: ${inner.toString()} }`);
defineMethod("tuple", ["list"], ({ list }) => `[${list.map((inner) => inner.toString()).join(", ")}]`);
defineMethod("object", ["dict"], ({ dict }) => {
  if (Object.keys(dict).length === 0) return "{}";
  return `{ ${Object.entries(dict).map(([key, inner]) => {
    return `${key}${inner.meta.required ? "" : "?"}: ${inner.toString()}`;
  }).join(", ")} }`;
});
defineMethod("union", ["list"], ({ list }, inline) => {
  const result = list.map(({ toString: format }) => format()).join(" | ");
  return inline ? `(${result})` : result;
});
defineMethod("intersect", ["list"], ({ list }) => {
  return `${list.map((inner) => inner.toString(true)).join(" & ")}`;
});
defineMethod("transform", [
  "inner",
  "callback",
  "preserve"
], ({ inner }, isInner) => inner.toString(isInner));

// src/asr-replacements.ts
var AsrReplacementSchema = Schema.object({
  from: Schema.array(Schema.string()).description('Spellings the recognizer produces, e.g. ["sakeena"]; case-insensitive, whitespace between Latin and CJK text ignored.'),
  to: Schema.string().description('The spelling you want, e.g. "Sakina".')
});

// src/remote-asr-settings-form.tsx
var import_react2 = require("react");

// src/remote-asr-settings.ts
var REMOTE_ASR_URL_PATTERN = /^\s*(?:https?:\/\/[^\s/?#@]+(?:[/?#]\S*)?)?\s*$/i;
function remoteAsrUrlProblem(raw) {
  if (typeof raw !== "string") return "invalid";
  const s = raw.trim();
  if (!s) return null;
  let url;
  try {
    url = new URL(s);
  } catch {
    return "invalid";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "scheme";
  if (url.username || url.password) return "credentials";
  if (!url.hostname || !REMOTE_ASR_URL_PATTERN.test(s)) return "invalid";
  return null;
}

// src/remote-asr-settings-form.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var BASE_PATH = "/voice-mode";
var errorColor = "var(--dsw-alias-state-error-primary)";
var okColor = "var(--dsw-alias-state-success-primary)";
var termColor = "var(--dsw-alias-label-tertiary)";
function RemoteAsrUrlField({
  score,
  field,
  value,
  inputStyle: inputStyle2,
  placeholder
}) {
  const [draft, setDraft] = (0, import_react2.useState)(String(value ?? ""));
  const [invalid, setInvalid] = (0, import_react2.useState)(false);
  const [failed, setFailed] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    setDraft((d) => d === String(value ?? "") ? d : String(value ?? ""));
    setInvalid(false);
    setFailed(false);
  }, [value]);
  const commit = () => {
    const next = draft.trim();
    if (remoteAsrUrlProblem(next) !== null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (next === String(value ?? "").trim()) return;
    void Promise.resolve(score.set(field, next)).then((ok) => setFailed(ok === false));
  };
  const hintId = `${field}-url-hint`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", flexDirection: "column", gap: 3, width: "100%", maxWidth: 420 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "input",
      {
        style: invalid ? { ...inputStyle2, border: `1px solid ${errorColor}` } : inputStyle2,
        "aria-label": t(`${field}Label`),
        "aria-invalid": invalid ? true : void 0,
        "aria-describedby": invalid || failed ? hintId : void 0,
        type: "url",
        inputMode: "url",
        spellCheck: false,
        value: draft,
        placeholder,
        onChange: (e) => {
          setDraft(e.target.value);
          if (invalid) setInvalid(false);
        },
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    invalid || failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { id: hintId, role: "status", "aria-live": "polite", style: { color: errorColor, fontSize: 11, lineHeight: "14px" }, children: invalid ? t("remoteAsrUrlInvalid") : t("secretSaveFailed") }) : null
  ] });
}
var REASON = {
  not_configured: () => t("remoteAsrTestNotConfigured"),
  invalid_url: () => t("remoteAsrTestInvalidUrl"),
  http_error: (r) => t("remoteAsrTestHttp").replace("{status}", String(r.status ?? 0)),
  timeout: () => t("remoteAsrTestTimeout"),
  refused: () => t("remoteAsrTestRefused"),
  redirect: () => t("remoteAsrTestRedirect"),
  bad_response: () => t("remoteAsrTestBadResponse"),
  rate_limited: () => t("remoteAsrTestRateLimited"),
  host_not_allowed: () => t("remoteAsrTestHostNotAllowed")
};
function remoteAsrProbeText(r) {
  if (r.ok) return t("remoteAsrTestOk").replace("{ms}", String(Math.round(r.ms ?? 0)));
  const reason = (r.error && Object.hasOwn(REASON, r.error) ? REASON[r.error] : () => t("remoteAsrTestNetwork"))(r);
  return t("remoteAsrTestFailed").replace("{reason}", reason);
}
function RemoteAsrTestButton({ disabled = false }) {
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [result, setResult] = (0, import_react2.useState)(null);
  const mounted = (0, import_react2.useRef)(true);
  (0, import_react2.useEffect)(
    () => () => {
      mounted.current = false;
    },
    []
  );
  const run = () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    void (async () => {
      let r;
      try {
        const res = await fetch(location.origin + BASE_PATH + "/remote-asr/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
          signal: AbortSignal.timeout(7e4)
        });
        if (res.status === 429) r = { ok: false, error: "rate_limited" };
        else r = await res.json().catch(() => null) ?? { ok: false, error: "network" };
      } catch {
        r = { ok: false, error: "network" };
      }
      if (!mounted.current) return;
      setResult(r);
      setBusy(false);
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        onClick: run,
        disabled: busy || disabled,
        "aria-busy": busy || void 0,
        "data-dshvm-remote-asr-test": "1",
        style: {
          font: "inherit",
          cursor: busy || disabled ? "default" : "pointer",
          opacity: busy || disabled ? 0.6 : 1,
          color: "var(--dsw-alias-label-primary)",
          background: "var(--dsw-alias-bg-layer-2)",
          border: "1px solid var(--dsw-alias-border-l2)",
          borderRadius: 6,
          padding: "4px 10px",
          fontSize: 12,
          lineHeight: "16px"
        },
        children: busy ? t("remoteAsrTesting") : t("remoteAsrTest")
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "status", "aria-live": "polite", style: { fontSize: 11.5, color: result ? result.ok ? okColor : errorColor : termColor }, children: result ? remoteAsrProbeText(result) : "" })
  ] });
}
function RemoteAsrHostNotice({ url }) {
  const [notAllowed, setNotAllowed] = (0, import_react2.useState)(false);
  const target = url.trim();
  (0, import_react2.useEffect)(() => {
    setNotAllowed(false);
    if (!target) return;
    let live = true;
    const timer = setTimeout(() => {
      void fetch(location.origin + BASE_PATH + "/remote-asr/host-check", { signal: AbortSignal.timeout(1e4) }).then((res) => res.ok ? res.json() : null).then((j) => {
        if (live) setNotAllowed(j?.error === "host_not_allowed");
      }).catch(() => void 0);
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [target]);
  if (!target || !notAllowed) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { role: "alert", "data-dshvm-remote-asr-host": "host_not_allowed", style: { color: errorColor, fontSize: 11.5, lineHeight: "15px", maxWidth: 420 }, children: t("remoteAsrHostNotAllowed") });
}

// src/voice-audit-view.tsx
var import_react3 = require("react");
var import_jsx_runtime2 = require("react/jsx-runtime");
var BASE_PATH2 = "/voice-mode";
function VoiceAuditView() {
  const s = {
    open: t("voiceLogOpen"),
    close: t("voiceLogClose"),
    days: t("voiceLogDays"),
    empty: t("voiceLogEmpty"),
    failed: t("voiceLogFailed")
  };
  const [open, setOpen] = (0, import_react3.useState)(false);
  const [days, setDays] = (0, import_react3.useState)(1);
  const [state, setState] = (0, import_react3.useState)(null);
  const load = (d) => {
    setState("loading");
    void fetch(`${location.origin}${BASE_PATH2}/voice-audit?days=${d}`, { signal: AbortSignal.timeout(8e3) }).then((r) => r.ok ? r.json() : null).then((j) => {
      if (!j || !Array.isArray(j.entries)) return setState("error");
      setState({ entries: j.entries, retentionDays: typeof j.retentionDays === "number" ? j.retentionDays : 14 });
    }).catch(() => setState("error"));
  };
  const cell2 = { padding: "2px 6px", verticalAlign: "top", borderBottom: "1px solid var(--dsw-alias-border-l2, rgba(0,0,0,0.1))" };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { "data-dshvm": "voice-audit", style: { display: "flex", flexDirection: "column", gap: 6, padding: "4px 0 8px" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { display: "flex", gap: 8, alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          onClick: () => {
            const next = !open;
            setOpen(next);
            if (next) load(days);
          },
          children: open ? s.close : s.open
        }
      ),
      open && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { style: { fontSize: 12 }, children: [
        s.days,
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "select",
          {
            value: days,
            onChange: (e) => {
              const d = Number(e.target.value) || 1;
              setDays(d);
              load(d);
            },
            children: [1, 3, 7, 14].map((d) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: d, children: d }, d))
          }
        )
      ] })
    ] }),
    open && state === "error" && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 12 }, children: s.failed }),
    open && state !== null && typeof state === "object" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 11, color: "var(--dsw-alias-label-tertiary, #57606a)" }, children: t("voiceLogNote", { n: String(state.retentionDays) }) }),
      state.entries.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { fontSize: 12 }, children: s.empty }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { style: { maxHeight: 320, overflow: "auto" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("table", { style: { fontSize: 11.5, borderCollapse: "collapse", width: "100%" }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("tbody", { children: state.entries.map((e, i) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { style: { ...cell2, whiteSpace: "nowrap" }, children: new Date(e.t).toLocaleString() }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { style: { ...cell2, whiteSpace: "nowrap", fontWeight: 600 }, children: e.action }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("td", { style: cell2, children: [
          e.heard,
          e.sent !== null && e.sent !== e.heard ? ` \u2192 ${e.sent}` : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("td", { style: { ...cell2, color: "var(--dsw-alias-label-tertiary, #57606a)" }, children: [e.policy, e.reason].filter(Boolean).join(" \xB7 ") })
      ] }, `${e.t}-${i}`)) }) }) })
    ] })
  ] });
}

// src/speaker-settings-form.tsx
var import_react4 = require("react");
var import_jsx_runtime3 = require("react/jsx-runtime");
var BASE_PATH3 = "/voice-mode";
var ENROLL_SAMPLE_MS = 5e3;
var RATE = 16e3;
var errorColor2 = "var(--dsw-alias-state-error-primary)";
var okColor2 = "var(--dsw-alias-state-success-primary)";
var termColor2 = "var(--dsw-alias-label-tertiary)";
function floatToPcm16Base64(x) {
  const bytes = new Uint8Array(x.length * 2);
  const dv = new DataView(bytes.buffer);
  for (let i = 0; i < x.length; i++) {
    const v = Math.max(-1, Math.min(1, Number.isFinite(x[i]) ? x[i] : 0));
    dv.setInt16(i * 2, Math.round(v * 32767), true);
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
}
function enrollErrorText(reason, status) {
  if (status === 403) return t("speakerErrForbidden");
  switch (reason) {
    case "too_short":
      return t("speakerErrTooShort");
    case "too_quiet":
      return t("speakerErrTooQuiet");
    case "inconsistent":
      return t("speakerErrInconsistent");
    case "model_unavailable":
      return t("speakerErrModel");
    default:
      return t("speakerErrGeneric");
  }
}
function enrollPhrase(n) {
  return n === 1 ? t("speakerPhrase1") : n === 2 ? t("speakerPhrase2") : t("speakerPhrase3");
}
async function recordPcm16k(ms2, signal, onTick) {
  const need = Math.round(ms2 / 1e3 * RATE);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
  const ctx = new AudioContext();
  const chunks = [];
  let have = 0;
  let node = null;
  try {
    await ctx.resume().catch(() => void 0);
    const source = ctx.createMediaStreamSource(stream);
    const done = new Promise((resolve2, reject) => {
      const push2 = (c) => {
        if (have >= need) return;
        chunks.push(c);
        have += c.length;
        onTick(Math.max(0, ms2 - have / RATE * 1e3));
        if (have >= need) resolve2();
      };
      signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
      void (async () => {
        if (ctx.audioWorklet && true) {
          try {
            const url = URL.createObjectURL(new Blob(['"use strict";\n(() => {\n  // src/resample.ts\n  function resampleLinear(src, srcRate, dstRate) {\n    if (srcRate === dstRate) return src;\n    if (src.length === 0) return src;\n    const ratio = srcRate / dstRate;\n    const outLen = Math.max(1, Math.floor(src.length / ratio));\n    const out = new Float32Array(outLen);\n    for (let i = 0; i < outLen; i++) {\n      const pos = i * ratio;\n      const i0 = Math.floor(pos);\n      const i1 = Math.min(i0 + 1, src.length - 1);\n      const frac = pos - i0;\n      out[i] = src[i0] + (src[i1] - src[i0]) * frac;\n    }\n    return out;\n  }\n\n  // src/audio-worklet.ts\n  var TARGET_RATE = 16e3;\n  var CHUNK = 1024;\n  var RATIO = sampleRate / TARGET_RATE;\n  var NEED = Math.ceil(CHUNK * RATIO);\n  var VoiceCaptureProcessor = class extends AudioWorkletProcessor {\n    acc = new Float32Array(0);\n    accLen = 0;\n    process(inputs) {\n      const ch = inputs[0]?.[0];\n      if (ch && ch.length > 0) this.push(ch);\n      this.drain();\n      return true;\n    }\n    push(ch) {\n      if (this.accLen + ch.length > this.acc.length) {\n        let cap = this.acc.length > 0 ? this.acc.length : NEED * 2;\n        while (cap < this.accLen + ch.length) cap *= 2;\n        const next = new Float32Array(cap);\n        next.set(this.acc.subarray(0, this.accLen));\n        this.acc = next;\n      }\n      this.acc.set(ch, this.accLen);\n      this.accLen += ch.length;\n    }\n    drain() {\n      while (this.accLen >= NEED) {\n        const src = sampleRate === TARGET_RATE ? this.acc.subarray(0, CHUNK) : resampleLinear(this.acc.subarray(0, NEED), sampleRate, TARGET_RATE);\n        const chunk = new Float32Array(CHUNK);\n        chunk.set(src.length >= CHUNK ? src.subarray(0, CHUNK) : src);\n        this.port.postMessage(chunk, [chunk.buffer]);\n        this.acc.copyWithin(0, NEED, this.accLen);\n        this.accLen -= NEED;\n      }\n    }\n  };\n  registerProcessor("voice-capture", VoiceCaptureProcessor);\n})();\n'], { type: "text/javascript" }));
            await ctx.audioWorklet.addModule(url);
            URL.revokeObjectURL(url);
            const w = new AudioWorkletNode(ctx, "voice-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
            w.port.onmessage = (e) => push2(e.data);
            source.connect(w);
            w.connect(ctx.destination);
            node = w;
            return;
          } catch {
          }
        }
        const p = ctx.createScriptProcessor(4096, 1, 1);
        p.onaudioprocess = (e) => push2(resampleLinear(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate, RATE));
        source.connect(p);
        p.connect(ctx.destination);
        node = p;
      })().catch(reject);
    });
    await done;
  } finally {
    try {
      ;
      node?.disconnect();
    } catch {
    }
    stream.getTracks().forEach((t3) => t3.stop());
    void ctx.close().catch(() => void 0);
  }
  const out = new Float32Array(need);
  let off = 0;
  for (const c of chunks) {
    if (off >= need) break;
    const take = Math.min(c.length, need - off);
    out.set(c.subarray(0, take), off);
    off += take;
  }
  chunks.length = 0;
  return out;
}
var btn = (disabled) => ({
  font: "inherit",
  cursor: disabled ? "default" : "pointer",
  opacity: disabled ? 0.6 : 1,
  color: "var(--dsw-alias-label-primary)",
  background: "var(--dsw-alias-bg-layer-2)",
  border: "1px solid var(--dsw-alias-border-l2)",
  borderRadius: 6,
  padding: "4px 10px",
  fontSize: 12,
  lineHeight: "16px"
});
function SpeakerSection({ GroupTitle: GroupTitle2 }) {
  const [st, setSt] = (0, import_react4.useState)(null);
  const [phase, setPhase] = (0, import_react4.useState)({ k: "idle" });
  const abortRef = (0, import_react4.useRef)(null);
  const mounted = (0, import_react4.useRef)(true);
  const refresh = () => {
    void fetch(location.origin + BASE_PATH3 + "/speaker/status", { signal: AbortSignal.timeout(1e4) }).then((r) => r.ok ? r.json() : null).then((s) => {
      if (mounted.current) setSt(s);
    }).catch(() => void 0);
  };
  (0, import_react4.useEffect)(() => {
    mounted.current = true;
    refresh();
    return () => {
      mounted.current = false;
      abortRef.current?.abort();
    };
  }, []);
  if (!st?.visible) return null;
  const busy = phase.k === "recording" || phase.k === "processing";
  const enroll = () => {
    if (busy) return;
    const ac = new AbortController();
    abortRef.current = ac;
    void (async () => {
      const samples = [];
      try {
        for (let n = 1; n <= 3; n++) {
          setPhase({ k: "recording", n, leftMs: ENROLL_SAMPLE_MS });
          const pcm = await recordPcm16k(ENROLL_SAMPLE_MS, ac.signal, (leftMs) => {
            if (mounted.current) setPhase({ k: "recording", n, leftMs });
          });
          samples.push(floatToPcm16Base64(pcm));
        }
      } catch (e) {
        if (!mounted.current) return;
        setPhase(e?.name === "AbortError" ? { k: "idle" } : { k: "msg", ok: false, text: t("speakerErrMic") });
        return;
      }
      if (!mounted.current) return;
      setPhase({ k: "processing" });
      let text = t("speakerErrGeneric");
      let ok = false;
      try {
        const res = await fetch(location.origin + BASE_PATH3 + "/speaker/enroll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ samples }),
          signal: AbortSignal.timeout(18e4)
          // first use may download the ~28 MB model
        });
        samples.length = 0;
        const body = await res.json().catch(() => null);
        ok = res.ok && body?.ok === true;
        text = ok ? t("speakerSaved") : enrollErrorText(body?.reason, res.status);
      } catch {
        text = t("speakerErrGeneric");
      }
      if (!mounted.current) return;
      setPhase({ k: "msg", ok, text });
      refresh();
    })();
  };
  const remove = () => {
    if (busy) return;
    void fetch(location.origin + BASE_PATH3 + "/speaker/delete", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((r) => {
      if (mounted.current) setPhase(r.ok ? { k: "msg", ok: true, text: t("speakerDeleted") } : { k: "msg", ok: false, text: enrollErrorText(void 0, r.status) });
      refresh();
    }).catch(() => {
      if (mounted.current) setPhase({ k: "msg", ok: false, text: t("speakerErrGeneric") });
    });
  };
  const state = st.enabled === true ? st.enrolled ? t("speakerStateOn") : t("speakerStateNotEnrolled") : t("speakerStateOff");
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { "data-dshvm-speaker": "1", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(GroupTitle2, { children: t("secSpeaker") }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 12, color: termColor2, lineHeight: "18px", padding: "2px 0 6px" }, children: t("speakerDesc") }),
    st.suggested ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { role: "note", style: { fontSize: 12, lineHeight: "18px", padding: "4px 0 6px" }, children: t("speakerSuggest") }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 12.5, padding: "2px 0" }, children: state }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 12.5, padding: "2px 0 6px" }, children: st.enrolled && st.enrolledAt ? t("speakerEnrolledAt").replace("{date}", new Date(st.enrolledAt).toLocaleString()) : t("speakerNotEnrolled") }),
    st.active && st.stats ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { fontSize: 11.5, color: termColor2, padding: "0 0 6px" }, children: t("speakerStats").replace("{th}", String(st.threshold ?? "")).replace("{checks}", String(st.stats.checks ?? 0)).replace("{rejects}", String(st.stats.rejects ?? 0)).replace("{p95}", st.stats.p95Ms == null ? "\u2013" : String(st.stats.p95Ms)) }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { style: { display: "inline-flex", gap: 8, flexWrap: "wrap", alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", "data-dshvm-speaker-enroll": "1", disabled: busy, "aria-busy": busy || void 0, style: btn(busy), onClick: enroll, children: st.enrolled ? t("speakerReenroll") : t("speakerEnroll") }),
      busy && phase.k === "recording" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", style: btn(false), onClick: () => abortRef.current?.abort(), children: t("speakerCancel") }) : null,
      st.enrolled && !busy ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", "data-dshvm-speaker-delete": "1", style: btn(false), onClick: remove, children: t("speakerDelete") }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { role: "status", "aria-live": "polite", style: { fontSize: 12, lineHeight: "18px", padding: "6px 0", color: phase.k === "msg" ? phase.ok ? okColor2 : errorColor2 : void 0 }, children: phase.k === "recording" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: t("speakerRecording").replace("{n}", String(phase.n)).replace("{s}", String(Math.ceil(phase.leftMs / 1e3))) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
        t("speakerReadThis"),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("q", { children: enrollPhrase(phase.n) })
      ] })
    ] }) : phase.k === "processing" ? t("speakerProcessing") : phase.k === "msg" ? phase.text : null })
  ] });
}

// src/diagnostics-view.tsx
var import_react5 = require("react");

// src/diagnostics.ts
var SECRET_KEY = /(^|_|-)?(api[-_]?key|apikey|key|token|secret|password|passwd|authorization|auth|cookie|bearer)s?$/i;
var TEXT_KEY = /(text|texts|transcript|transcripts|heard|sent|caption|captions|prompt|prompts|partial|partials|utterance|utterances|message|messages|content|draft|drafts|preview|said|question|questions|answer|answers)$/i;
var REDACTED = "[redacted]";
function stripUrlParts(s) {
  return s.replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^\s"'<>]*)/gi, (_m, scheme, rest) => {
    let r = rest.replace(/^[^/@\s]*@/, "");
    const cut = r.search(/[?#]/);
    if (cut >= 0) r = r.slice(0, cut);
    return scheme + r;
  });
}
function redactDiagnosticString(s, home) {
  let out = redactSecrets(stripUrlParts(s));
  if (home && home.length > 1) out = out.split(home).join("~");
  return out;
}
function redactDiagnostics(value, home) {
  const walk = (v, depth) => {
    if (depth > 8) return "[depth]";
    if (typeof v === "string") return redactDiagnosticString(v, home);
    if (typeof v === "number" || typeof v === "boolean" || v === null || v === void 0) return v;
    if (typeof v === "bigint") return String(v);
    if (Array.isArray(v)) return v.slice(0, 200).map((x) => walk(x, depth + 1));
    if (typeof v === "object") {
      const out = {};
      let n = 0;
      for (const [k, x] of Object.entries(v)) {
        if (++n > 200) break;
        if (SECRET_KEY.test(k) && typeof x !== "boolean" && typeof x !== "number") out[k] = x === "" || x === null || x === void 0 ? x : REDACTED;
        else if (TEXT_KEY.test(k) && typeof x !== "boolean" && typeof x !== "number" && x !== null && x !== void 0) out[k] = REDACTED;
        else out[k] = walk(x, depth + 1);
      }
      return out;
    }
    return void 0;
  };
  return walk(value, 0);
}
function ms(v) {
  return typeof v === "number" && Number.isFinite(v) ? `${Math.round(v)} ms` : "-";
}
function diagnosticsMarkdown(raw, home) {
  const d = redactDiagnostics(raw, home);
  const lines = [];
  lines.push("## dsh-voice-mode diagnostics");
  lines.push("");
  lines.push(`- generated: ${d.generatedAt}`);
  lines.push(`- plugin: ${d.plugin?.name ?? "dsh-voice-mode"} ${d.plugin?.version ?? "?"} (build ${d.plugin?.buildTag ?? "?"})`);
  lines.push(`- node: ${d.runtime?.node ?? "?"} \xB7 dsh: ${d.runtime?.dsh ?? "unknown"} \xB7 ${d.runtime?.platform ?? ""}`);
  const svc = d.services;
  if (svc && svc.services) {
    lines.push("");
    lines.push(`### Services (breaker ${svc.active ? "on" : "off"})`);
    lines.push("");
    lines.push("| service | state | fails in a row | trips | last error |");
    lines.push("|---|---|---|---|---|");
    for (const [name2, s] of Object.entries(svc.services)) {
      lines.push(`| ${name2} | ${s.state ?? "?"} | ${s.consecutiveFailures ?? 0} | ${s.trips ?? 0} | ${(s.lastError ?? "").replace(/\|/g, "/")} |`);
    }
  }
  const lat = d.latency;
  if (lat && lat.summary) {
    lines.push("");
    lines.push(`### Latency (${lat.summary.turns ?? 0} turns)`);
    lines.push("");
    lines.push("| stage | n | p50 | p95 |");
    lines.push("|---|---|---|---|");
    for (const [stage, s] of Object.entries(lat.summary.stages ?? {})) {
      lines.push(`| ${stage} | ${s.all?.n ?? 0} | ${ms(s.all?.p50)} | ${ms(s.all?.p95)} |`);
    }
    if (lat.remoteAsrCalls) lines.push(`| remote ASR calls | ${lat.remoteAsrCalls.n ?? 0} | ${ms(lat.remoteAsrCalls.p50)} | ${ms(lat.remoteAsrCalls.p95)} |`);
  }
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(d, null, 2));
  lines.push("```");
  return lines.join("\n");
}

// src/diagnostics-view.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
var BASE_PATH4 = "/voice-mode";
var termColor3 = "var(--dsw-alias-label-tertiary)";
var errorColor3 = "var(--dsw-alias-state-error-primary)";
var okColor3 = "var(--dsw-alias-state-success-primary)";
var fmtMs = (v) => typeof v === "number" && Number.isFinite(v) ? `${Math.round(v)} ms` : "-";
function stateText(s) {
  if (s === "up") return t("diagStateUp");
  if (s === "down") return t("diagStateDown");
  if (s === "half-open") return t("diagStateHalfOpen");
  return s ?? "-";
}
var cell = { padding: "2px 8px 2px 0", fontSize: 12, verticalAlign: "top" };
var head = { ...cell, color: termColor3, fontWeight: 600, textAlign: "left" };
function SubTitle({ children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { style: { fontSize: 12, fontWeight: 600, padding: "8px 0 2px" }, children });
}
function DiagnosticsBody({ d }) {
  const svc = d.services;
  const lat = d.latency;
  const models = d.models;
  const have = (v) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: { color: v ? okColor3 : termColor3 }, children: v ? t("diagDownloaded") : t("diagMissing") });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { "data-dshvm-diagnostics": "body", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(SubTitle, { children: [
      t("diagServices"),
      svc && svc.active === false ? ` \xB7 ${t("diagBreakerOff")}` : ""
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("table", { style: { borderCollapse: "collapse" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { style: head, children: t("diagColService") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { style: head, children: t("diagColState") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { style: head, children: t("diagColFails") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { style: head, children: t("diagColTrips") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("th", { style: head, children: t("diagColLastError") })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("tbody", { children: Object.entries(svc?.services ?? {}).map(([name2, s]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { "data-dshvm-diag-service": name2, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: name2 }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: { ...cell, color: s.state === "up" ? okColor3 : errorColor3 }, children: stateText(s.state) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: s.consecutiveFailures ?? 0 }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: s.trips ?? 0 }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: { ...cell, color: termColor3, wordBreak: "break-word" }, children: s.lastError ?? "" })
      ] }, name2)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SubTitle, { children: t("diagLatency").replace("{turns}", String(lat?.summary?.turns ?? 0)) }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("table", { style: { borderCollapse: "collapse" }, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tbody", { children: [
      Object.entries(lat?.summary?.stages ?? {}).map(([stage, s]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: stage }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: fmtMs(s.all?.p50) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: fmtMs(s.all?.p95) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("td", { style: { ...cell, color: termColor3 }, children: [
          "n=",
          s.all?.n ?? 0
        ] })
      ] }, stage)),
      lat?.remoteAsrCalls ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "remoteAsrCalls" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: fmtMs(lat.remoteAsrCalls.p50) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: fmtMs(lat.remoteAsrCalls.p95) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("td", { style: { ...cell, color: termColor3 }, children: [
          "n=",
          lat.remoteAsrCalls.n ?? 0
        ] })
      ] }) : null
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SubTitle, { children: t("diagModels") }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("table", { style: { borderCollapse: "collapse" }, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tbody", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "zipformer2" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: have(models?.asr?.ready) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "silero-vad" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: have(models?.vad?.ready) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "SenseVoice" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: have(models?.sense?.ready) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "VITS" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: have(models?.tts?.vits) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "Kokoro int8" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: have(models?.tts?.kokoroInt8) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("tr", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: "Kokoro fp32" }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("td", { style: cell, children: have(models?.tts?.kokoroFp32) })
      ] })
    ] }) }),
    Object.keys(d.providers ?? {}).length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SubTitle, { children: t("diagProviders") }),
      Object.entries(d.providers).map(([name2, snap]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { fontSize: 12 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { style: { fontWeight: 600 }, children: name2 }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { style: { color: termColor3 }, children: [
          " ",
          JSON.stringify(snap)
        ] })
      ] }, name2))
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(SubTitle, { children: t("diagVersions") }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { fontSize: 12, color: termColor3 }, children: [
      "dsh-voice-mode ",
      d.plugin?.version ?? "?",
      " (",
      d.plugin?.buildTag ?? "?",
      ") \xB7 Node ",
      d.runtime?.node ?? "?",
      " \xB7 dsh ",
      d.runtime?.dsh ?? "?",
      " \xB7 ",
      d.runtime?.platform ?? ""
    ] })
  ] });
}
function DiagnosticsSection({ enabled }) {
  const [data, setData] = (0, import_react5.useState)(null);
  const [state, setState] = (0, import_react5.useState)("idle");
  const [copy, setCopy] = (0, import_react5.useState)("");
  const mounted = (0, import_react5.useRef)(true);
  (0, import_react5.useEffect)(
    () => () => {
      mounted.current = false;
    },
    []
  );
  const load = () => {
    setState("loading");
    void (async () => {
      try {
        const res = await fetch(location.origin + BASE_PATH4 + "/diagnostics", { signal: AbortSignal.timeout(1e4) });
        const j = await res.json().catch(() => null);
        if (!mounted.current) return;
        if (!res.ok || !j) throw new Error("bad response");
        setData(j);
        setState("idle");
      } catch {
        if (mounted.current) setState("error");
      }
    })();
  };
  (0, import_react5.useEffect)(() => {
    if (enabled) load();
  }, [enabled]);
  if (!enabled) return null;
  if (data && data.active === false) return null;
  const doCopy = () => {
    if (!data) return;
    const text = diagnosticsMarkdown(data);
    void (async () => {
      try {
        await navigator.clipboard.writeText(text);
        if (mounted.current) setCopy("ok");
      } catch {
        if (mounted.current) setCopy("fail");
      }
    })();
  };
  const btn2 = {
    font: "inherit",
    cursor: "pointer",
    color: "var(--dsw-alias-label-primary)",
    background: "var(--dsw-alias-bg-layer-2)",
    border: "1px solid var(--dsw-alias-border-l2)",
    borderRadius: 6,
    padding: "4px 10px",
    fontSize: 12,
    lineHeight: "16px"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { "data-dshvm-diagnostics": "section", style: { padding: "4px 0 8px" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: btn2, onClick: load, disabled: state === "loading", "data-dshvm-diag-refresh": "1", children: state === "loading" ? t("diagLoading") : t("diagRefresh") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("button", { type: "button", style: btn2, onClick: doCopy, disabled: !data, "data-dshvm-diag-copy": "1", children: t("diagCopy") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { role: "status", "aria-live": "polite", style: { fontSize: 11.5, color: copy === "fail" || state === "error" ? errorColor3 : termColor3 }, children: state === "error" ? t("diagUnavailable") : copy === "ok" ? t("diagCopied") : copy === "fail" ? t("diagCopyFailed") : "" })
    ] }),
    data ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DiagnosticsBody, { d: data }) : null
  ] });
}

// src/maya-access-form.tsx
var import_react6 = require("react");

// src/mobile.ts
function parseMobileBoot(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const r = raw;
  const flag = (v) => v === true ? true : v === "touch" ? "touch" : false;
  const out = { pushToTalk: flag(r.pushToTalk), wakeLock: flag(r.wakeLock) };
  return out.pushToTalk === false && out.wakeLock === false ? void 0 : out;
}
function isTouchDevice(env) {
  if (env.coarsePointer === true && (env.maxTouchPoints ?? 0) > 0) return true;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(env.userAgent ?? "") && (env.maxTouchPoints ?? 0) > 0;
}
function readDeviceEnv() {
  const g = globalThis;
  let coarse = false;
  try {
    coarse = g.matchMedia?.("(pointer: coarse)").matches === true;
  } catch {
    coarse = false;
  }
  return { coarsePointer: coarse, maxTouchPoints: g.navigator?.maxTouchPoints ?? 0, userAgent: g.navigator?.userAgent ?? "" };
}
var touchCache;
function touchDeviceOnce() {
  if (touchCache === void 0) touchCache = isTouchDevice(readDeviceEnv());
  return touchCache;
}
function resolveMobile(boot, touch) {
  const on = (f) => f === true || f === "touch" && touch;
  return { pushToTalk: on(boot?.pushToTalk), wakeLock: on(boot?.wakeLock) };
}
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
function micContextProblem(env) {
  const host = String(env.hostname ?? "").toLowerCase();
  if (LOCAL_HOSTS.has(host) || host.endsWith(".localhost")) return null;
  if (env.isSecureContext === false) return "insecure";
  return null;
}
function readPageEnv() {
  const g = globalThis;
  return {
    isSecureContext: typeof g.isSecureContext === "boolean" ? g.isSecureContext : void 0,
    hostname: g.location?.hostname ?? ""
  };
}
function createWakeLockKeeper(env, onError) {
  const api = env.wakeLock;
  const doc = env.document;
  let wanted = false;
  let sentinel = null;
  let pending = false;
  const acquire = () => {
    if (!api || !wanted || pending || sentinel && !sentinel.released) return;
    if (doc && doc.visibilityState && doc.visibilityState !== "visible") return;
    pending = true;
    api.request("screen").then(
      (s) => {
        pending = false;
        if (!wanted) {
          void s.release().catch(() => {
          });
          return;
        }
        sentinel = s;
        s.addEventListener?.("release", () => {
          if (sentinel === s) sentinel = null;
        });
      },
      (e) => {
        pending = false;
        onError?.(e);
      }
    );
  };
  const onVisibility = () => {
    if (doc?.visibilityState === "visible") acquire();
  };
  return {
    supported: !!api,
    start() {
      if (wanted) return;
      wanted = true;
      doc?.addEventListener("visibilitychange", onVisibility);
      acquire();
    },
    stop() {
      if (!wanted) return;
      wanted = false;
      doc?.removeEventListener("visibilitychange", onVisibility);
      const s = sentinel;
      sentinel = null;
      if (s && !s.released) void s.release().catch(() => {
      });
    },
    held: () => !!sentinel && !sentinel.released
  };
}
function readWakeLockEnv() {
  const g = globalThis;
  return { wakeLock: g.navigator?.wakeLock, document: g.document };
}
var PTT_CANCEL_SLIDE_PX = 60;
var PTT_MIN_HOLD_MS = 250;
function pttInitial() {
  return { pointerId: null, startY: 0, startAt: 0 };
}
function pttDown(s, ev, now) {
  if (s.pointerId !== null) return "none";
  if (ev.button !== 0 || ev.isPrimary === false) return "none";
  s.pointerId = ev.pointerId;
  s.startY = ev.clientY;
  s.startAt = now;
  return "begin";
}
function pttMove(s, ev) {
  if (s.pointerId === null || ev.pointerId !== s.pointerId) return "none";
  if (s.startY - ev.clientY >= PTT_CANCEL_SLIDE_PX) {
    s.pointerId = null;
    return "cancel";
  }
  return "none";
}
function pttUp(s, ev, now) {
  if (s.pointerId === null || ev.pointerId !== s.pointerId) return "none";
  s.pointerId = null;
  return now - s.startAt >= PTT_MIN_HOLD_MS ? "send" : "cancel";
}
function pttCancel(s) {
  if (s.pointerId === null) return "none";
  s.pointerId = null;
  return "cancel";
}

// src/voice-presets.ts
var PRESET_IDS = ["default", "office", "offline", "remote-phone"];
var PANEL_PRESET_KEYS = [
  "remoteAsrBaseUrl",
  "remoteAsrModel",
  "remoteAsrLanguage",
  "remoteAsrTimeoutMs",
  "remoteAsrOnFailure",
  "remoteAsrHidePartials",
  "remoteAsrFailureNotice",
  // engine fields before the engine switch, so the engine is rebuilt once with the final URL
  "openaiPreset",
  "openaiBaseUrl",
  "openaiModel",
  "voice",
  "ttsEngine",
  "senseVoice",
  "llmCorrect"
];
var SECRET_KEYS = ["remoteAsrApiKey", "openaiApiKey", "openaiApiKeys", "mimoApiKey"];
var UPSTREAM_VALUES = {
  remoteAsrBaseUrl: "",
  remoteAsrModel: "maya-transcribe",
  remoteAsrLanguage: "",
  remoteAsrTimeoutMs: 15e3,
  remoteAsrOnFailure: "drop",
  remoteAsrHidePartials: true,
  remoteAsrFailureNotice: "Speech recognition is unavailable right now.",
  ttsEngine: "edge",
  openaiPreset: "",
  openaiBaseUrl: "",
  openaiModel: "",
  voice: "zh-CN-XiaoxiaoNeural",
  senseVoice: true,
  llmCorrect: false
};
var MAYA_PORTS = { stt: 8201, tts: 8202, llm: 8091 };
var MAYA_DEFAULT_VOICE = "Nivedita";
var QWEN_MODEL = "qwen4-35b-a3b";
function normalizeMayaHost(raw) {
  if (typeof raw !== "string") return null;
  let s = raw.trim();
  if (!s) return null;
  if (/^[a-z]+:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.username || u.password) return null;
      s = u.hostname;
    } catch {
      return null;
    }
  }
  s = s.replace(/^\[|\]$/g, "");
  if (/^[0-9a-f:]+$/i.test(s) && s.includes(":")) return `[${s.toLowerCase()}]`;
  if (!/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i.test(s)) return null;
  return s.toLowerCase();
}
function hostFromUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "";
  try {
    const h = new URL(raw.trim()).hostname;
    return h;
  } catch {
    return "";
  }
}
function mayaUrls(host) {
  return {
    stt: `http://${host}:${MAYA_PORTS.stt}/v1`,
    tts: `http://${host}:${MAYA_PORTS.tts}/v1`,
    llm: `http://${host}:${MAYA_PORTS.llm}/v1`
  };
}
function mayaPatch(host, current) {
  const u = mayaUrls(host);
  const voice = typeof current.voice === "string" && current.ttsEngine === "openai" && current.voice.trim() ? current.voice : MAYA_DEFAULT_VOICE;
  return {
    remoteAsrBaseUrl: u.stt,
    remoteAsrModel: "maya-transcribe",
    remoteAsrLanguage: "",
    remoteAsrOnFailure: "drop",
    remoteAsrHidePartials: true,
    ttsEngine: "openai",
    openaiPreset: "",
    openaiBaseUrl: u.tts,
    openaiModel: "maya",
    voice,
    senseVoice: false
    // Maya does the final transcript; skips the 228 MB SenseVoice download
  };
}
function yamlBlock(lines) {
  return lines.join("\n");
}
function planPreset(id, rawHost, current, env = {}) {
  if (id === "default") {
    const patch2 = {};
    for (const k of PANEL_PRESET_KEYS) patch2[k] = UPSTREAM_VALUES[k];
    return {
      id,
      patch: patch2,
      checklist: [
        {
          label: "presetCheckRemoveMayaYaml",
          yaml: yamlBlock([
            "# remove (or empty) these keys in the voice-mode entry, then restart dsh:",
            "remoteAsr: { baseUrl: '' }",
            "mayaTts: { stream: false }",
            "talker: { baseUrl: '', model: '' }",
            "mobile: { pushToTalk: auto, wakeLock: auto }"
          ])
        }
      ],
      warnings: []
    };
  }
  const host = normalizeMayaHost(rawHost);
  if (host === null) return null;
  const u = mayaUrls(host);
  const patch = mayaPatch(host, current);
  const checklist = [
    {
      label: "presetCheckTalker",
      yaml: yamlBlock(["talker:", `  baseUrl: ${u.llm}`, `  model: ${QWEN_MODEL}`, "  reasoningOff: true"])
    },
    { label: "presetCheckStreaming", yaml: yamlBlock(["mayaTts:", "  stream: true", "openaiTts:", "  responseFormat: wav"]) },
    { label: "presetCheckVocabulary", yaml: yamlBlock(["asrReplacementPresets: [team-zappian]"]) },
    { label: "presetCheckPolicy", yaml: yamlBlock(["voicePolicy:", "  mode: strict"]) },
    { label: "presetCheckAllowedHosts", yaml: yamlBlock(["allowedHosts:", `  - ${host.replace(/^\[|\]$/g, "")}`]) }
  ];
  const warnings = [];
  if (id === "offline") {
    patch.llmCorrect = false;
    checklist.push({
      label: "presetCheckOfflineFallback",
      yaml: yamlBlock(["openaiTts:", "  fallback: kokoro      # local fallback, never Edge", "progressSpeech: { useTalker: false }"])
    });
    checklist.push({
      label: "presetCheckAgentModel",
      yaml: yamlBlock([`# point the dsh agent model at Qwen on the LAN (OpenAI-compatible): ${u.llm}`, `# model: ${QWEN_MODEL}`])
    });
    checklist.push({ label: "presetCheckSessionLog", yaml: "" });
    warnings.push("agentModel", "modelDownloads");
    if (env.sessionLog === "mounted") warnings.push("sessionLogMounted");
    else if (env.sessionLog !== "absent") warnings.push("sessionLogUnknown");
  }
  if (id === "remote-phone") {
    checklist.push({ label: "presetCheckHttps", yaml: yamlBlock(["# webserver entry, see docs/maya-https-phones.md", "tls:", "  certFile: <dir>/server.crt", "  keyFile: <dir>/server.key"]) });
    checklist.push({ label: "presetCheckLan", yaml: yamlBlock(["allowLan: true", "mobile:", "  pushToTalk: true", "  wakeLock: true"]) });
    checklist.push({ label: "presetCheckSpeaker", yaml: "" });
    if (env.protocol === "http:") warnings.push("notHttps");
    else if (env.protocol !== "https:") warnings.push("protocolUnknown");
    if (env.allowLan === false) warnings.push("allowLanOff");
  }
  return { id, patch, checklist, warnings };
}
function diffPlan(plan, current) {
  const rows = [];
  for (const k of PANEL_PRESET_KEYS) {
    if (!Object.hasOwn(plan.patch, k)) continue;
    const to = plan.patch[k];
    const from2 = current[k];
    if (JSON.stringify(from2) !== JSON.stringify(to)) rows.push({ key: k, from: from2, to });
  }
  return rows;
}
function undoPatch(rows) {
  const out = {};
  for (const r of rows) out[r.key] = r.from === void 0 ? UPSTREAM_VALUES[r.key] : r.from;
  return out;
}
async function applyRows(set2, values) {
  const written = [];
  for (const k of PANEL_PRESET_KEYS) {
    if (!Object.hasOwn(values, k)) continue;
    if (SECRET_KEYS.includes(k)) continue;
    const r = await Promise.resolve(set2(k, values[k]));
    if (r === false) return { ok: false, written };
    written.push(k);
  }
  return { ok: true, written };
}
function showValue(v) {
  if (v === void 0) return "\u2014";
  if (typeof v === "string") return v === "" ? '""' : v;
  return JSON.stringify(v);
}

// src/maya-access-form.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var warnColor = "var(--dsw-alias-state-warning-primary, #b26a00)";
function SecureContextBanner({ env } = {}) {
  const problem = micContextProblem(env ?? readPageEnv());
  if (problem === null) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "div",
    {
      role: "alert",
      "data-dshvm": "https-warning",
      style: {
        border: `1px solid ${warnColor}`,
        borderRadius: 8,
        padding: "8px 10px",
        margin: "4px 0 8px",
        fontSize: 12,
        lineHeight: "18px",
        display: "flex",
        flexDirection: "column",
        gap: 2
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { style: { color: warnColor }, children: t("httpsWarnTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("httpsWarnBody") })
      ]
    }
  );
}
var HOST_STORAGE_KEY = "dsh-voice-mode.mayaHost";
var termColor4 = "var(--dsw-alias-label-tertiary)";
var errorColor4 = "var(--dsw-alias-state-error-primary)";
var okColor4 = "var(--dsw-alias-state-success-primary)";
function presetName(id) {
  switch (id) {
    case "default":
      return t("presetDefault");
    case "office":
      return t("presetOffice");
    case "offline":
      return t("presetOffline");
    default:
      return t("presetRemotePhone");
  }
}
function presetDesc(id) {
  switch (id) {
    case "default":
      return t("presetDefaultDesc");
    case "office":
      return t("presetOfficeDesc");
    case "offline":
      return t("presetOfflineDesc");
    default:
      return t("presetRemotePhoneDesc");
  }
}
function checkLabel(key) {
  switch (key) {
    case "presetCheckRemoveMayaYaml":
      return t("presetCheckRemoveMayaYaml");
    case "presetCheckTalker":
      return t("presetCheckTalker");
    case "presetCheckStreaming":
      return t("presetCheckStreaming");
    case "presetCheckVocabulary":
      return t("presetCheckVocabulary");
    case "presetCheckPolicy":
      return t("presetCheckPolicy");
    case "presetCheckAllowedHosts":
      return t("presetCheckAllowedHosts");
    case "presetCheckOfflineFallback":
      return t("presetCheckOfflineFallback");
    case "presetCheckAgentModel":
      return t("presetCheckAgentModel");
    case "presetCheckSessionLog":
      return t("presetCheckSessionLog");
    case "presetCheckHttps":
      return t("presetCheckHttps");
    case "presetCheckLan":
      return t("presetCheckLan");
    default:
      return t("presetCheckSpeaker");
  }
}
function warningText(w) {
  switch (w) {
    case "sessionLogMounted":
      return t("presetWarnSessionLogMounted");
    case "sessionLogUnknown":
      return t("presetWarnSessionLogUnknown");
    case "modelDownloads":
      return t("presetWarnModelDownloads");
    case "agentModel":
      return t("presetWarnAgentModel");
    case "notHttps":
      return t("presetWarnNotHttps");
    case "protocolUnknown":
      return t("presetWarnProtocolUnknown");
    default:
      return t("presetWarnAllowLanOff");
  }
}
function readStoredHost() {
  try {
    return globalThis.localStorage?.getItem(HOST_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}
function storeHost(host) {
  try {
    globalThis.localStorage?.setItem(HOST_STORAGE_KEY, host);
  } catch {
  }
}
async function fetchPresetEnv() {
  try {
    const res = await fetch(`${location.origin}/voice-mode/presets/env`, { signal: AbortSignal.timeout(5e3) });
    if (!res.ok) return {};
    const j = await res.json();
    return j && typeof j === "object" ? j : {};
  } catch {
    return {};
  }
}
function VoicePresetsSection({
  score,
  value,
  inputStyle: inputStyle2
}) {
  const [host, setHost] = (0, import_react6.useState)(() => readStoredHost() || hostFromUrl(value.remoteAsrBaseUrl));
  const [plan, setPlan] = (0, import_react6.useState)(null);
  const [rows, setRows] = (0, import_react6.useState)([]);
  const [hostInvalid, setHostInvalid] = (0, import_react6.useState)(false);
  const [busy, setBusy] = (0, import_react6.useState)(false);
  const [msg, setMsg] = (0, import_react6.useState)(null);
  const [undo, setUndo] = (0, import_react6.useState)(null);
  const [copied, setCopied] = (0, import_react6.useState)(null);
  const preview = async (id) => {
    setMsg(null);
    const env = await fetchPresetEnv();
    const p = planPreset(id, host, value, env);
    if (!p) {
      setHostInvalid(true);
      setPlan(null);
      return;
    }
    setHostInvalid(false);
    if (id !== "default") {
      const h = normalizeMayaHost(host);
      if (h) storeHost(h);
    }
    setPlan(p);
    setRows(diffPlan(p, value));
  };
  const apply2 = async () => {
    if (!plan || busy) return;
    setBusy(true);
    const applied = rows;
    const r = await applyRows((f, v) => score.set(f, v), Object.fromEntries(applied.map((x) => [x.key, x.to])));
    setBusy(false);
    const done = applied.filter((x) => r.written.includes(x.key));
    setUndo(done.length > 0 ? done : null);
    setMsg(r.ok ? { ok: true, text: t("presetApplied").replace("{n}", String(done.length)) } : { ok: false, text: t("presetFailed") });
    setPlan(null);
    notifyChanged();
  };
  const revert = async () => {
    if (!undo || busy) return;
    setBusy(true);
    const r = await applyRows((f, v) => score.set(f, v), undoPatch(undo));
    setBusy(false);
    setUndo(null);
    setMsg(r.ok ? { ok: true, text: t("presetUndone") } : { ok: false, text: t("presetFailed") });
    notifyChanged();
  };
  const copy = (i, text) => {
    void globalThis.navigator?.clipboard?.writeText(text).then(
      () => setCopied(i),
      () => setCopied(null)
    );
  };
  const btn2 = {
    height: 26,
    padding: "0 10px",
    borderRadius: 6,
    border: "1px solid var(--dsw-alias-border-l3)",
    background: "transparent",
    color: "var(--dsw-alias-label-secondary)",
    fontSize: 12,
    cursor: "pointer"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { "data-dshvm": "presets", style: { display: "flex", flexDirection: "column", gap: 8, padding: "4px 0 8px", fontSize: 12, lineHeight: "18px" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: { color: termColor4 }, children: t("presetsIntro") }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { style: { display: "flex", flexDirection: "column", gap: 3 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("presetHostLabel") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "input",
        {
          style: hostInvalid ? { ...inputStyle2, border: `1px solid ${errorColor4}` } : inputStyle2,
          "aria-label": t("presetHostLabel"),
          "aria-invalid": hostInvalid,
          value: host,
          placeholder: "<maya-host>",
          onChange: (e) => setHost(e.target.value)
        }
      ),
      hostInvalid && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: { color: errorColor4 }, children: t("presetHostInvalid") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: [
      PRESET_IDS.map((id) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: btn2, title: presetDesc(id), "aria-pressed": plan?.id === id, onClick: () => void preview(id), "data-preset": id, children: presetName(id) }, id)),
      undo && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: btn2, onClick: () => void revert(), "data-dshvm": "preset-undo", disabled: busy, children: t("presetUndo") })
    ] }),
    msg && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "status", style: { color: msg.ok ? okColor4 : errorColor4 }, children: msg.text }),
    plan && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { "data-dshvm": "preset-preview", style: { border: "1px solid var(--dsw-alias-border-l3)", borderRadius: 8, padding: 8, display: "flex", flexDirection: "column", gap: 6 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: presetName(plan.id) }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { style: { color: termColor4 }, children: presetDesc(plan.id) }),
      plan.warnings.map((w) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "alert", style: { color: errorColor4 }, "data-warning": w, children: warningText(w) }, w)),
      rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: t("presetNoChanges") }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("table", { style: { borderCollapse: "collapse", fontSize: 11.5 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("tr", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("th", { style: { textAlign: "left", paddingRight: 8 }, children: t("presetColSetting") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("th", { style: { textAlign: "left", paddingRight: 8 }, children: t("presetColNow") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("th", { style: { textAlign: "left" }, children: t("presetColAfter") })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("tbody", { children: rows.map((r) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("tr", { "data-key": r.key, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("td", { style: { paddingRight: 8 }, children: r.key }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("td", { style: { paddingRight: 8, color: termColor4 }, children: showValue(r.from) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("td", { children: showValue(r.to) })
        ] }, r.key)) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: t("presetChecklistTitle") }),
      plan.checklist.map((c, i) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 2 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
          "\u2610 ",
          checkLabel(c.label)
        ] }),
        c.yaml && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { style: { display: "flex", gap: 6, alignItems: "flex-start" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("pre", { style: { margin: 0, padding: 6, borderRadius: 6, background: "var(--dsw-alias-bg-l2, rgba(0,0,0,0.05))", fontSize: 11, flex: 1, whiteSpace: "pre-wrap" }, children: c.yaml }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: btn2, onClick: () => copy(i, c.yaml), children: copied === i ? t("presetCopied") : t("presetCopy") })
        ] })
      ] }, c.label)),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { style: { display: "flex", gap: 6 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: btn2, onClick: () => void apply2(), disabled: busy || rows.length === 0, "data-dshvm": "preset-apply", children: t("presetApply") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", style: btn2, onClick: () => setPlan(null), children: t("presetCancel") })
      ] })
    ] })
  ] });
}
function notifyChanged() {
  try {
    window.dispatchEvent(new Event("dshvm-settings-changed"));
  } catch {
  }
}

// src/settings-form.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function presetVoiceLabel(full) {
  const i = full.lastIndexOf(":");
  return i >= 0 ? full.slice(i + 1) || full : full;
}
var IS_MAC_UI = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
var t2 = {
  bg: "var(--dsw-alias-bg-layer-3)",
  bgOpen: "var(--dsw-alias-bg-layer-2)",
  border: "var(--dsw-alias-border-l2)",
  label: "var(--dsw-alias-label-primary)",
  term: "var(--dsw-alias-label-tertiary)",
  brand: "var(--dsw-alias-brand-primary)"
};
var BASE_PATH5 = "/voice-mode";
var LIVE_CLIENT_FIELDS = /* @__PURE__ */ new Set(["mode", "autoSend"]);
function notifySettingsChanged(field, ok) {
  if (ok === false || !LIVE_CLIENT_FIELDS.has(field)) return;
  try {
    window.dispatchEvent(new Event("dshvm-settings-changed"));
  } catch {
  }
}
var cardStyle = {
  border: `1px solid ${t2.border}`,
  background: t2.bg,
  borderRadius: 12,
  overflow: "hidden",
  // 2026-11-20：卡片必须适配所在容器（设置弹窗内容区实测只有 ~800px，旧实现被内容撑到 904px
  // 直接溢出弹窗 192px、右侧文字被裁）。minWidth:0 是 flex/grid 子项能收缩的前提。
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "100%",
  minWidth: 0
};
var setHeader = {
  appearance: "none",
  width: "100%",
  font: "inherit",
  color: "inherit",
  textAlign: "left",
  cursor: "pointer",
  background: "transparent",
  border: 0,
  borderRadius: 0,
  alignItems: "center",
  gap: 12,
  padding: "14px 18px",
  display: "flex",
  transition: "background .15s ease"
};
var setHeadText = { flexDirection: "column", flex: 1, gap: 3, minWidth: 0, display: "flex" };
var setName = { color: t2.label, fontSize: 15, fontWeight: 600, lineHeight: 1.35, display: "inline-flex", alignItems: "center", gap: 8 };
var setDesc = { color: t2.term, fontSize: 12.5, lineHeight: 1.45 };
var setChevron = { color: t2.term, flex: "none", transition: "transform .18s ease", display: "inline-flex", padding: 4, borderRadius: 6 };
var setBody = { borderTop: `1px solid ${t2.border}`, padding: "4px 18px 16px", display: "flex", flexDirection: "column", minWidth: 0 };
var setRow = {
  display: "grid",
  gridTemplateColumns: "minmax(116px, 160px) minmax(0, 1fr)",
  columnGap: 14,
  rowGap: 6,
  alignItems: "center",
  padding: "10px 0",
  borderTop: "1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 65%, transparent)",
  minWidth: 0
};
var setLabel = { fontSize: 13, fontWeight: 500, color: t2.label, lineHeight: "20px", display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 5 };
var setHint = {
  color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
  fontSize: 12,
  lineHeight: "18px",
  padding: "7px 11px",
  borderRadius: "0 8px 8px 0",
  background: "color-mix(in srgb, var(--dsw-alias-label-tertiary) 9%, transparent)",
  borderLeft: "2.5px solid #2563eb",
  marginTop: 2
};
var setSeg = {
  border: `1px solid ${t2.border}`,
  background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.07))",
  borderRadius: 9,
  gap: 2,
  padding: 3,
  display: "inline-flex",
  flexWrap: "wrap",
  maxWidth: "100%",
  minWidth: 0
};
var setSegBtn = (on) => ({
  flex: "0 0 auto",
  font: "inherit",
  color: on ? t2.label : "var(--dsw-alias-label-secondary)",
  cursor: "pointer",
  background: on ? "var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2))" : "transparent",
  boxShadow: on ? "0 1px 2px rgba(0, 0, 0, 0.12)" : "none",
  border: on ? "1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent)" : "1px solid transparent",
  borderRadius: 6,
  padding: "5px 12px",
  fontSize: 12,
  lineHeight: "18px",
  fontWeight: on ? 600 : 400,
  transition: "background .14s ease, color .14s ease, box-shadow .14s ease"
});
var inputStyle = {
  boxSizing: "border-box",
  width: "100%",
  maxWidth: 420,
  minHeight: 34,
  padding: "6px 11px",
  borderRadius: 8,
  border: `1px solid ${t2.border}`,
  background: "var(--dsw-alias-bg-layer-2)",
  color: t2.label,
  fontSize: 13,
  lineHeight: "20px",
  fontFamily: "inherit",
  outline: "none",
  transition: "border-color .14s ease, box-shadow .14s ease"
};
var selectChevronBg = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;
var selectBaseStyle = {
  ...inputStyle,
  appearance: "none",
  cursor: "pointer",
  backgroundImage: selectChevronBg,
  backgroundPosition: "right 11px center",
  backgroundRepeat: "no-repeat",
  backgroundSize: "12px 12px",
  paddingRight: 32
};
var focusVisibleCss = `
[data-dshvm-settings="card"] { container-type: inline-size; }
[data-dshvm-settings="card"] [data-dshvm-row]:first-of-type { border-top: none; }
[data-dshvm-settings="card"] .dshvm-tab-bar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  margin: 8px 0 6px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent);
}
@container (max-width: 420px) {
  [data-dshvm-row] { grid-template-columns: minmax(0, 1fr) !important; align-items: start !important; row-gap: 6px !important; }
  [data-dshvm-row]:has(.dshvm-switch) { grid-template-columns: minmax(0, 1fr) auto !important; align-items: center !important; }
}
@container (max-width: 400px) {
  [data-dshvm-settings="card"] .dshvm-tab-bar { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
[data-dshvm-settings="card"] input:not([type="checkbox"]):hover,
[data-dshvm-settings="card"] select:hover {
  border-color: var(--dsw-alias-border-l3, var(--dsw-alias-label-tertiary));
}
[data-dshvm-settings="card"] input:not([type="checkbox"]):focus-visible,
[data-dshvm-settings="card"] select:focus-visible,
[data-dshvm-settings="card"] button:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 1px;
}
[data-dshvm-settings="card"] .dshvm-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 38px;
  height: 22px;
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
  align-self: flex-start;
  justify-self: start;
}
[data-dshvm-settings="card"] .dshvm-switch-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
  z-index: 1;
}
[data-dshvm-settings="card"] .dshvm-switch-track {
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 32%, var(--dsw-alias-bg-layer-1, transparent));
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 90%, transparent);
  box-sizing: border-box;
  transition: background .16s ease, border-color .16s ease;
}
[data-dshvm-settings="card"] .dshvm-switch[data-checked="1"] .dshvm-switch-track {
  background: #2563eb;
  border-color: #2563eb;
}
[data-dshvm-settings="card"] .dshvm-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24);
  transition: transform .16s ease;
}
[data-dshvm-settings="card"] .dshvm-switch[data-checked="1"] .dshvm-switch-thumb {
  transform: translateX(16px);
}
[data-dshvm-settings="card"] .dshvm-switch:has(.dshvm-switch-input:focus-visible) .dshvm-switch-track {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
@media (pointer: coarse) {
  [data-dshvm-settings="card"] input:not([type="checkbox"]),
  [data-dshvm-settings="card"] select {
    font-size: 16px !important;
    min-height: 38px !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-dshvm-settings="card"], [data-dshvm-settings="card"] * { transition: none !important; }
}`;
function CheckRow({
  field,
  checked,
  score
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("label", { className: "dshvm-switch", "data-checked": checked ? "1" : "0", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "input",
      {
        className: "dshvm-switch-input",
        type: "checkbox",
        "aria-label": t(`${field}Label`),
        checked,
        onChange: (e) => {
          const next = e.target.checked;
          void Promise.resolve(score.set(field, next)).then((ok) => notifySettingsChanged(field, ok));
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dshvm-switch-track", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dshvm-switch-thumb" }) })
  ] });
}
var ENGINE_DEFAULT_VOICE = {
  // 与 host 侧引擎 defaultVoice 对齐（VITS suyingxue / Kokoro zf_xiaobei），
  // 避免「config 直连」与「面板切引擎」落到不同默认音色。
  vits: "suyingxue",
  kokoro: "zf_xiaobei",
  edge: "zh-CN-XiaoxiaoNeural",
  // 空 = 用配置里的 openaiTts.voice（服务端音色名各家不同，没有通用默认）。
  openai: "",
  mimo: "mimo_default"
};
var PRESET_NOTE = {
  "siliconflow-cosyvoice2": () => t("presetCosyNote"),
  "siliconflow-fish": () => t("presetFishNote"),
  "openrouter-openai": () => t("presetOpenrouterNote"),
  "openai-official": () => t("presetOpenaiOfficialNote"),
  "groq-playai": () => t("presetGroqNote"),
  "selfhosted-kokoro": () => t("presetSelfKokoroNote"),
  "selfhosted-vllm": () => t("presetSelfVllmNote")
};
function NumberField({
  score,
  field,
  value,
  min,
  max,
  step
}) {
  const [draft, setDraft] = (0, import_react7.useState)(String(value ?? ""));
  const [hint, setHint2] = (0, import_react7.useState)(null);
  const [invalid, setInvalid] = (0, import_react7.useState)(false);
  const selfClampedRef = (0, import_react7.useRef)(null);
  (0, import_react7.useEffect)(() => {
    const nextStr = String(value ?? "");
    setDraft((d) => d === nextStr ? d : nextStr);
    if (selfClampedRef.current !== null && selfClampedRef.current === nextStr) {
      selfClampedRef.current = null;
    } else {
      setInvalid(false);
      setHint2(null);
    }
  }, [value]);
  const commit = () => {
    const raw = draft.trim();
    if (raw === "") {
      setInvalid(true);
      setHint2(t("numberInvalid"));
      return;
    }
    if (raw.endsWith(".") || raw.split(".").length > 2) {
      setInvalid(true);
      setHint2(t("numberInvalid"));
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setInvalid(true);
      setHint2(t("numberInvalid"));
      return;
    }
    if (n < min || n > max) {
      const clamped = Math.min(max, Math.max(min, n));
      selfClampedRef.current = String(clamped);
      setInvalid(false);
      setHint2(t("numberClamped").replace("{value}", String(clamped)));
      setDraft(String(clamped));
      void score.set(field, clamped);
      return;
    }
    selfClampedRef.current = null;
    setInvalid(false);
    setHint2(null);
    void score.set(field, n);
  };
  const invalidStyle = invalid ? {
    ...inputStyle,
    border: "1px solid var(--dsw-alias-state-error-primary)",
    background: "color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent)"
  } : inputStyle;
  const hintId = `${field}-number-hint`;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", flexDirection: "column", gap: 3, flexShrink: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "input",
      {
        style: invalidStyle,
        "aria-label": t(`${field}Label`),
        "aria-invalid": invalid ? true : void 0,
        "aria-describedby": hint ? hintId : void 0,
        type: "number",
        step,
        min,
        max,
        value: draft,
        onChange: (e) => {
          setDraft(e.target.value);
          if (hint) setHint2(null);
          if (invalid) setInvalid(false);
        },
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    hint && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "span",
      {
        id: hintId,
        role: "status",
        "aria-live": "polite",
        style: {
          color: invalid ? "var(--dsw-alias-state-error-primary)" : t2.term,
          fontSize: 11,
          lineHeight: "14px"
        },
        children: hint
      }
    )
  ] });
}
function TextField({
  score,
  field,
  value,
  placeholder,
  type = "text"
}) {
  const [draft, setDraft] = (0, import_react7.useState)(String(value ?? ""));
  (0, import_react7.useEffect)(() => {
    setDraft((d) => d === String(value ?? "") ? d : String(value ?? ""));
  }, [value]);
  const commit = () => {
    void score.set(field, draft);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "input",
    {
      style: inputStyle,
      "aria-label": t(`${field}Label`),
      type,
      autoComplete: type === "password" ? "new-password" : void 0,
      value: draft,
      placeholder,
      onChange: (e) => setDraft(e.target.value),
      onBlur: commit,
      onKeyDown: (e) => {
        if (e.key === "Enter") commit();
      }
    }
  );
}
function SecretField({
  score,
  field,
  saved,
  configOnly = false,
  onChanged
}) {
  const [draft, setDraft] = (0, import_react7.useState)("");
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const [note, setNote] = (0, import_react7.useState)(null);
  const [failed, setFailed] = (0, import_react7.useState)(false);
  const commit = () => {
    const value = draft.trim();
    if (!value || busy) return;
    setBusy(true);
    void Promise.resolve(score.set(field, value)).then((ok) => {
      if (ok === false) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setDraft("");
      setNote("saved");
      onChanged();
    }).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const clear = () => {
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const res = await fetch(location.origin + BASE_PATH5 + "/settings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ clearSecrets: [field] }),
          signal: AbortSignal.timeout(8e3)
        });
        if (res.ok) {
          setFailed(false);
          setNote("cleared");
          onChanged();
          return;
        }
        if (res.status === 409) {
          const ok = await Promise.resolve(score.set(field, ""));
          if (ok === false) {
            setFailed(true);
            return;
          }
          setFailed(false);
          setNote("cleared");
          onChanged();
          return;
        }
        setFailed(true);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    })();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "input",
      {
        style: inputStyle,
        type: "password",
        autoComplete: "new-password",
        value: draft,
        placeholder: saved ? t("secretKeep") : t("secretPlaceholderEmpty"),
        "aria-label": t(`${field}Label`),
        onChange: (e) => setDraft(e.target.value),
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    saved && (!configOnly || note === "saved") ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "button",
      {
        type: "button",
        onClick: clear,
        "aria-busy": busy || void 0,
        style: {
          font: "inherit",
          cursor: busy ? "default" : "pointer",
          opacity: busy ? 0.6 : 1,
          color: t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 6,
          padding: "4px 8px",
          fontSize: 12,
          lineHeight: "16px"
        },
        children: busy ? t("secretClearing") : t("secretClear")
      }
    ) : null,
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "span",
      {
        role: "status",
        "aria-live": "polite",
        style: { fontSize: 11, color: failed ? "var(--dsw-alias-state-error-primary)" : note === "cleared" ? t2.term : "var(--dsw-alias-state-success-primary)" },
        children: failed ? t("secretSaveFailed") : note === "saved" ? t("secretSaved") : note === "cleared" ? t(configOnly ? "secretClearedConfigRemains" : "secretCleared") : saved ? t(configOnly ? "secretFromConfig" : "secretSaved") : t("secretHintBrowser")
      }
    )
  ] });
}
function PresetKeyField({
  score,
  presetId,
  map,
  saved,
  fromConfig,
  requiresKey,
  onChanged
}) {
  const [draft, setDraft] = (0, import_react7.useState)("");
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const [note, setNote] = (0, import_react7.useState)(null);
  const [failed, setFailed] = (0, import_react7.useState)(false);
  (0, import_react7.useEffect)(() => {
    setDraft("");
    setNote(null);
    setFailed(false);
  }, [presetId]);
  const commit = () => {
    const value = draft.trim();
    if (!value || busy) return;
    setBusy(true);
    const next = { ...map, [presetId]: value };
    void Promise.resolve(score.set("openaiApiKeys", next)).then((ok) => {
      if (ok === false) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setDraft("");
      setNote("saved");
      onChanged();
    }).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const clear = () => {
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const res = await fetch(location.origin + BASE_PATH5 + "/settings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ openaiApiKeys: { [presetId]: "" } }),
          signal: AbortSignal.timeout(8e3)
        });
        if (res.ok) {
          setFailed(false);
          setDraft("");
          setNote("cleared");
          onChanged();
          return;
        }
        if (res.status === 409) {
          const next = { ...map };
          delete next[presetId];
          const ok = await Promise.resolve(score.set("openaiApiKeys", next));
          if (ok === false) {
            setFailed(true);
            return;
          }
          setFailed(false);
          setDraft("");
          setNote("cleared");
          onChanged();
          return;
        }
        setFailed(true);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    })();
  };
  const canClearPanelKey = saved && (!fromConfig || note === "saved");
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap", width: "100%" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "input",
      {
        style: { ...inputStyle, maxWidth: 320 },
        type: "password",
        autoComplete: "new-password",
        value: draft,
        placeholder: saved ? t("secretKeep") : t("secretPlaceholderEmpty"),
        "aria-label": `${t("openaiApiKeysLabel")} (${presetId})`,
        onChange: (e) => {
          setDraft(e.target.value);
          if (failed) setFailed(false);
        },
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") commit();
        }
      }
    ),
    canClearPanelKey ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "button",
      {
        type: "button",
        onClick: clear,
        "aria-busy": busy || void 0,
        style: {
          font: "inherit",
          cursor: busy ? "default" : "pointer",
          opacity: busy ? 0.6 : 1,
          color: t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 7,
          padding: "5px 10px",
          fontSize: 12,
          lineHeight: "18px"
        },
        children: busy ? t("secretClearing") : t("secretClear")
      }
    ) : null,
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "span",
      {
        role: "status",
        "aria-live": "polite",
        style: {
          fontSize: 11.5,
          fontWeight: saved || requiresKey && !fromConfig ? 500 : 400,
          color: failed ? "var(--dsw-alias-state-error-primary)" : note === "saved" || note === null && saved ? "var(--dsw-alias-state-success-primary)" : note === "cleared" || fromConfig || !requiresKey ? t2.term : "var(--dsw-alias-state-warn-primary, #d29922)"
        },
        children: failed ? t("secretSaveFailed") : note === "saved" ? t("secretSaved") : note === "cleared" ? t(fromConfig ? "secretClearedConfigRemains" : "secretCleared") : saved ? t(fromConfig ? "presetKeyFromConfig" : "presetKeySaved") : fromConfig ? t("presetKeyFromConfig") : requiresKey ? t("presetKeyMissing") : t("secretHintBrowser")
      }
    )
  ] });
}
function ShortcutField({
  score,
  field,
  value
}) {
  const [draft, setDraft] = (0, import_react7.useState)(String(value ?? ""));
  const [recording, setRecording] = (0, import_react7.useState)(false);
  const [err, setErr] = (0, import_react7.useState)("");
  (0, import_react7.useEffect)(() => {
    setDraft((d) => d === String(value ?? "") ? d : String(value ?? ""));
  }, [value]);
  const notify = () => {
    try {
      window.dispatchEvent(new Event("dshvm-settings-changed"));
    } catch {
    }
  };
  const saveAndNotify = (nextVal) => {
    void Promise.resolve(score.set(field, nextVal)).finally(() => notify());
  };
  const commit = () => {
    saveAndNotify(draft.trim());
  };
  (0, import_react7.useEffect)(() => {
    if (!recording) return;
    const onBlur = () => {
      setRecording(false);
      setErr("");
    };
    const onKey = (e) => {
      if (e.key === "Tab") {
        setRecording(false);
        setErr("");
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(false);
        setErr("");
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        setDraft("");
        saveAndNotify("");
        setRecording(false);
        setErr("");
        return;
      }
      if (e.key === "Control" || e.key === "Alt" || e.key === "Shift" || e.key === "Meta") return;
      const mods = [];
      if (e.metaKey) mods.push("Cmd");
      else if (e.ctrlKey) mods.push("Ctrl");
      if (e.altKey) mods.push("Alt");
      if (e.shiftKey) mods.push("Shift");
      if (mods.length === 0) {
        setErr(t("shortcutNeedModifier"));
        return;
      }
      const named = e.key === "Enter" ? "Enter" : e.key === " " ? "Space" : e.key === "Tab" ? "Tab" : "";
      const codeKey = (e.code || "").replace(/^Key/, "").replace(/^Digit/, "");
      const k = named || (/^[A-Za-z0-9]$/.test(codeKey) ? codeKey.toUpperCase() : /^[A-Za-z0-9]$/.test(e.key) ? e.key.toUpperCase() : "");
      if (!k) {
        setErr(t("shortcutUnsupportedKey"));
        return;
      }
      const combo = [...mods, k].join("+");
      setDraft(combo);
      saveAndNotify(combo);
      setRecording(false);
      setErr("");
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [recording, score, field]);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "input",
        {
          style: {
            ...inputStyle,
            width: 176,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12.5,
            borderColor: recording ? "var(--dsw-alias-brand-primary)" : t2.border
          },
          "aria-label": t(`${field}Label`),
          value: draft,
          placeholder: t("shortcutPlaceholder"),
          onChange: (e) => {
            setDraft(e.target.value);
            if (err) setErr("");
          },
          onBlur: commit,
          onKeyDown: (e) => {
            if (e.key === "Enter") commit();
          }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          onClick: () => {
            setRecording((r) => !r);
            setErr("");
          },
          style: {
            height: 34,
            padding: "0 12px",
            borderRadius: 8,
            border: `1px solid ${recording ? "var(--dsw-alias-brand-primary)" : t2.border}`,
            background: recording ? "color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent)" : "var(--dsw-alias-bg-layer-2)",
            color: recording ? "var(--dsw-alias-brand-primary)" : t2.label,
            fontSize: 12,
            fontWeight: recording ? 600 : 400,
            cursor: "pointer"
          },
          children: recording ? t("shortcutCancel") : t("shortcutRecord")
        }
      ),
      IS_MAC_UI && draft.trim() ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "kbd",
        {
          style: {
            fontSize: 11,
            lineHeight: "20px",
            padding: "2px 7px",
            borderRadius: 6,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
            background: "color-mix(in srgb, var(--dsw-alias-label-tertiary) 10%, transparent)",
            border: `1px solid ${t2.border}`
          },
          children: formatShortcutForDisplay(draft, true)
        }
      ) : null
    ] }),
    err || recording ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "span",
      {
        role: "status",
        "aria-live": "polite",
        style: { fontSize: 11.5, lineHeight: "16px", color: err ? "var(--dsw-alias-state-error-primary)" : "var(--dsw-alias-brand-primary)" },
        children: err || (recording ? t("shortcutRecording") : "")
      }
    ) : null
  ] });
}
function SelectField({
  score,
  field,
  value,
  options,
  placeholder,
  footer
}) {
  const cur = String(value ?? "");
  const inOptions = options.some((o) => o.v === cur);
  const [forceCustom, setForceCustom] = (0, import_react7.useState)(false);
  const [custom, setCustom] = (0, import_react7.useState)(inOptions ? "" : cur);
  (0, import_react7.useEffect)(() => {
    if (inOptions) setForceCustom(false);
    else setCustom(cur);
  }, [cur]);
  const commitCustom = () => {
    const next = custom.trim();
    if (next.length === 0 || next === cur) return;
    void score.set(field, next);
  };
  const showCustomInput = !inOptions || forceCustom;
  const selectStyle = {
    ...inputStyle,
    appearance: "none",
    cursor: "pointer",
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
    backgroundPosition: "right 12px center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "12px 12px",
    paddingRight: 32
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 6, width: "100%", maxWidth: 420, alignItems: "stretch" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "select",
      {
        style: selectStyle,
        "aria-label": t(`${field}Label`),
        value: showCustomInput ? "__custom__" : cur,
        onChange: (e) => {
          const v = e.target.value;
          if (v === "__custom__") {
            setForceCustom(true);
            setCustom(inOptions ? cur : custom);
          } else {
            setForceCustom(false);
            void score.set(field, v);
          }
        },
        children: [
          options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("option", { value: o.v, children: o.label }, o.v)),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("option", { value: "__custom__", children: [
            t("custom"),
            "\u2026"
          ] })
        ]
      }
    ),
    showCustomInput && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "input",
      {
        style: inputStyle,
        "aria-label": t(`${field}Label`),
        value: custom,
        placeholder,
        onChange: (e) => setCustom(e.target.value),
        onBlur: () => commitCustom(),
        onKeyDown: (e) => {
          if (e.key === "Enter") commitCustom();
        }
      }
    ),
    footer?.(showCustomInput ? custom : cur)
  ] });
}
var stepBtn = {
  boxSizing: "border-box",
  width: 36,
  flex: "0 0 auto",
  cursor: "pointer",
  border: `1px solid ${t2.border}`,
  borderRadius: 8,
  background: "var(--dsw-alias-bg-layer-2)",
  color: t2.label,
  fontSize: 16,
  lineHeight: "28px",
  textAlign: "center",
  padding: 0,
  fontFamily: "inherit"
};
function VoiceSelect({
  score,
  field,
  value,
  options,
  placeholder,
  emptyDefaultLabel,
  footer,
  showCustom = true
}) {
  const cur = String(value ?? "");
  const defaultOptLabel = placeholder ? t("voiceDefaultOption").replace("{name}", presetVoiceLabel(placeholder)) : emptyDefaultLabel ?? "";
  const baseOpts = defaultOptLabel && showCustom && !options.some((o) => o.v === "") ? [{ v: "", label: defaultOptLabel }, ...options] : options;
  const withDefault = showCustom && cur.trim() !== "" && !baseOpts.some((o) => o.v === cur) ? [{ v: cur, label: t("voiceCurrentOption").replace("{name}", cur) }, ...baseOpts] : baseOpts;
  const inOptions = withDefault.some((o) => o.v === cur);
  const idx = withDefault.findIndex((o) => o.v === cur);
  const [forceCustom, setForceCustom] = (0, import_react7.useState)(false);
  const [custom, setCustom] = (0, import_react7.useState)(inOptions ? "" : cur);
  (0, import_react7.useEffect)(() => {
    if (inOptions) setForceCustom(false);
    else setCustom(cur);
  }, [cur]);
  const commitCustom = () => {
    const next = custom.trim();
    if (next.length === 0 || next === cur) return;
    void score.set(field, next);
  };
  const move = (delta) => {
    if (withDefault.length === 0) return;
    setForceCustom(false);
    if (inOptions) {
      const n = withDefault.length;
      const next = withDefault[((idx + delta) % n + n) % n];
      void score.set(field, next.v);
    } else {
      void score.set(field, withDefault[0].v);
    }
  };
  const selectStyle = {
    ...inputStyle,
    // 下拉主控件占满剩余宽度（覆盖 inputStyle 固定 280，避免与 ‹› 并排时被压窄导致长名截断）。
    width: "auto",
    minWidth: 0,
    flex: "1 1 auto",
    appearance: "none",
    cursor: "pointer",
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
    backgroundPosition: "right 12px center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "12px 12px",
    paddingRight: 32
  };
  const currentValueLabel = inOptions && !forceCustom ? withDefault[idx].label : custom || placeholder || "";
  const showCustomInput = showCustom && (!inOptions || forceCustom);
  const selectValue = showCustomInput ? "__custom__" : inOptions ? cur : withDefault[0]?.v ?? "";
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 6, width: "100%", maxWidth: "100%", alignItems: "stretch" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", gap: 6, alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", "aria-label": t("voicePrev"), onClick: () => move(-1), style: stepBtn, children: "\u2039" }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
        "select",
        {
          style: selectStyle,
          value: selectValue,
          "aria-label": t(`${field}Label`),
          onChange: (e) => {
            const v = e.target.value;
            if (v === "__custom__") {
              setForceCustom(true);
              setCustom(inOptions ? cur : custom);
            } else {
              setForceCustom(false);
              void score.set(field, v);
            }
          },
          children: [
            withDefault.map((o) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("option", { value: o.v, children: o.label }, o.v)),
            showCustom && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("option", { value: "__custom__", children: [
              t("custom"),
              "\u2026"
            ] })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", "aria-label": t("voiceNext"), onClick: () => move(1), style: stepBtn, children: "\u203A" })
    ] }),
    showCustomInput && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "input",
      {
        style: inputStyle,
        value: custom,
        placeholder: placeholder || emptyDefaultLabel,
        "aria-label": currentValueLabel || t(`${field}Label`),
        onChange: (e) => setCustom(e.target.value),
        onBlur: () => commitCustom(),
        onKeyDown: (e) => {
          if (e.key === "Enter") commitCustom();
        }
      }
    ),
    footer?.(showCustomInput ? custom : cur)
  ] });
}
function VoicePreviewButton({ voice, rate, allowEmptyVoice = false }) {
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const [note, setNote] = (0, import_react7.useState)(null);
  const audioRef = (0, import_react7.useRef)(null);
  const abortRef = (0, import_react7.useRef)(null);
  const mountedRef = (0, import_react7.useRef)(true);
  const status = useModelsStatus();
  const stTts = status?.tts;
  const localReady = stTts ? isCloudEngine(stTts.engine) ? true : !!stTts.local?.ready : null;
  const ttsLoading = !!stTts?.loading;
  const disabledByModel = localReady === false;
  const play = () => {
    if (busy) return;
    if (disabledByModel) {
      setNote(t("previewModelMissing"));
      return;
    }
    if (ttsLoading) {
      setNote(t("previewModelLoading"));
      return;
    }
    const v = voice.trim();
    if (!v && !allowEmptyVoice) {
      setNote(t("previewNameFirst"));
      return;
    }
    setBusy(true);
    setNote(null);
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const timeoutId = setTimeout(() => ac.abort(new DOMException("timeout", "TimeoutError")), 9e4);
    const audio = new Audio();
    const prev = audioRef.current;
    if (prev) {
      prev.pause();
      if (prev.src.startsWith("blob:")) URL.revokeObjectURL(prev.src);
    }
    audioRef.current = audio;
    void (async () => {
      try {
        const res = await fetch(`${BASE_PATH5}/preview`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ voice: v, rate }),
          signal: ac.signal
        });
        if (ac.signal.aborted || !mountedRef.current) return;
        if (!res.ok) {
          let body = null;
          try {
            body = await res.json();
          } catch {
          }
          if (ac.signal.aborted || !mountedRef.current) return;
          const code = body?.code;
          setNote(
            code === "voice_disabled" || res.status === 403 ? t("previewDisabled") : code === "rate_limited" || res.status === 429 ? t("previewRateLimited") : errorText(body, "previewCheck")
          );
          return;
        }
        const blob = await res.blob();
        if (ac.signal.aborted || !mountedRef.current) return;
        const url = URL.createObjectURL(blob);
        audio.src = url;
        audio.onended = () => URL.revokeObjectURL(url);
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (mountedRef.current) setNote(t("previewPlayFail"));
        };
        try {
          await audio.play();
        } catch (e) {
          URL.revokeObjectURL(url);
          if (ac.signal.aborted || !mountedRef.current) return;
          setNote(
            e instanceof DOMException && e.name === "NotAllowedError" ? t("previewAutoplay") : t("previewPlayFail")
          );
        }
      } catch (e) {
        if (!mountedRef.current) return;
        const isTimeout = e instanceof DOMException && e.name === "TimeoutError" || ac.signal.reason instanceof DOMException && ac.signal.reason.name === "TimeoutError";
        if (ac.signal.aborted && !isTimeout) return;
        setNote(isTimeout ? t("previewTimeout") : t("previewCheck"));
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === ac) abortRef.current = null;
        if (mountedRef.current) setBusy(false);
      }
    })();
  };
  (0, import_react7.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      const a = audioRef.current;
      if (a) {
        a.pause();
        if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
      }
    };
  }, []);
  const btnStyle = {
    font: "inherit",
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    cursor: busy ? "default" : "pointer",
    color: t2.label,
    background: "var(--dsw-alias-bg-layer-2)",
    border: `1px solid ${t2.border}`,
    borderRadius: 6,
    padding: "4px 10px",
    fontSize: 12,
    lineHeight: "18px"
  };
  const btnDisabledStyle = disabledByModel ? { ...btnStyle, opacity: 0.5, cursor: "default" } : btnStyle;
  const btnTitle = disabledByModel ? t("previewModelMissing") : t("previewBtnTitle");
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "button",
      {
        type: "button",
        onClick: play,
        disabled: busy || disabledByModel,
        style: btnDisabledStyle,
        title: btnTitle,
        "aria-describedby": disabledByModel ? "dshvm-preview-hint" : void 0,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("svg", { viewBox: "0 0 16 16", width: 11, height: 11, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { fill: "currentColor", d: "M4 3l9 5-9 5z" }) }),
          busy ? t("synthesizing") : t("preview")
        ]
      }
    ),
    disabledByModel ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { id: "dshvm-preview-hint", style: { fontSize: 11, color: t2.term }, children: t("previewModelMissing") }) : null,
    note && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { color: "var(--dsw-alias-state-error-primary)", fontSize: 12, lineHeight: "18px" }, children: note })
  ] });
}
function SelfTestSection({
  voice,
  rate,
  engine,
  onSwitchLocal
}) {
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const [synth, setSynth] = (0, import_react7.useState)(null);
  const [synthMs, setSynthMs] = (0, import_react7.useState)(0);
  const [play, setPlay] = (0, import_react7.useState)(null);
  const [note, setNote] = (0, import_react7.useState)(null);
  const audioRef = (0, import_react7.useRef)(null);
  const abortRef = (0, import_react7.useRef)(null);
  const mountedRef = (0, import_react7.useRef)(true);
  const run = () => {
    if (busy) return;
    const v = voice.trim();
    if (!v && engine !== "openai") {
      setNote(t("previewNameFirst"));
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const timeoutId = setTimeout(() => ac.abort(new DOMException("timeout", "TimeoutError")), 9e4);
    const prev = audioRef.current;
    if (prev) {
      prev.pause();
      if (prev.src.startsWith("blob:")) URL.revokeObjectURL(prev.src);
    }
    audioRef.current = null;
    setBusy(true);
    setSynth(null);
    setPlay(null);
    setNote(null);
    const t0 = Date.now();
    const audio = new Audio();
    audioRef.current = audio;
    void (async () => {
      try {
        const res = await fetch(`${BASE_PATH5}/preview`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ voice: v, rate }),
          signal: ac.signal
        });
        if (ac.signal.aborted || !mountedRef.current) return;
        if (!res.ok) {
          let body = null;
          try {
            body = await res.json();
          } catch {
          }
          if (ac.signal.aborted || !mountedRef.current) return;
          const code = body?.code;
          if (code === "rate_limited" || res.status === 429) {
            setNote(t("selftestRateLimited"));
            return;
          }
          if (code === "voice_disabled" || res.status === 403) {
            setNote(t("selftestDisabled"));
            return;
          }
          setSynth("fail");
          setNote(code === "preview_engine" ? t("previewModelMissing") : errorText(body, "selftestCheck"));
          return;
        }
        const blob = await res.blob();
        if (ac.signal.aborted || !mountedRef.current) return;
        if (blob.size === 0) {
          setSynth("fail");
          setNote(t("selftestCheck"));
          return;
        }
        setSynth("ok");
        setSynthMs(Date.now() - t0);
        const url = URL.createObjectURL(blob);
        audio.src = url;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (mountedRef.current) setPlay("ok");
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (mountedRef.current) {
            setPlay("fail");
            setNote(t("previewPlayFail"));
          }
        };
        try {
          await audio.play();
        } catch (e) {
          URL.revokeObjectURL(url);
          if (ac.signal.aborted || !mountedRef.current) return;
          if (e instanceof DOMException && e.name === "NotAllowedError") {
            setPlay("autoplay");
            setNote(t("selftestAutoplay"));
          } else {
            setPlay("fail");
            setNote(t("previewPlayFail"));
          }
        }
      } catch (e) {
        if (!mountedRef.current) return;
        const isTimeout = e instanceof DOMException && e.name === "TimeoutError" || ac.signal.reason instanceof DOMException && ac.signal.reason.name === "TimeoutError";
        if (ac.signal.aborted && !isTimeout) return;
        setSynth("fail");
        setNote(isTimeout ? t("selftestTimeout") : t("selftestCheck"));
      } finally {
        clearTimeout(timeoutId);
        if (abortRef.current === ac) abortRef.current = null;
        if (mountedRef.current) setBusy(false);
      }
    })();
  };
  (0, import_react7.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      const a = audioRef.current;
      if (a) {
        a.pause();
        if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
      }
    };
  }, []);
  const chip = (st) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "span",
    {
      style: {
        fontSize: 11,
        fontWeight: 600,
        color: st === "ok" ? "var(--dsw-alias-state-success-primary)" : st === null ? t2.term : "var(--dsw-alias-state-error-primary)"
      },
      children: st === "ok" ? t("selftestOk") : st === null ? "\u2013" : st === "autoplay" ? t("selftestAutoplay") : t("selftestFail")
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "span",
    {
      role: "group",
      "aria-label": t("selftestTitle"),
      title: t("selftestHint"),
      style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "2px 0 6px" },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "button",
          {
            type: "button",
            onClick: run,
            disabled: busy,
            style: {
              font: "inherit",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              cursor: busy ? "default" : "pointer",
              // 2026-11-20 Slice4（自审计实测）：主行动按钮走品牌主色；成功绿只留给「已配/正常」状态文案。
              // 原 success 绿底白字在浅色下对比约 2.5:1，且把「动作」与「状态」混成一种颜色。
              color: "var(--dsw-alias-bg-base, #fff)",
              background: "var(--dsw-alias-brand-primary)",
              border: "1px solid transparent",
              borderRadius: 6,
              padding: "4px 12px",
              fontSize: 12,
              fontWeight: 600,
              lineHeight: "18px"
            },
            children: busy ? t("selftestRunning") : t("selftestRun")
          }
        ),
        synth !== null || play !== null ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
          "span",
          {
            role: "status",
            "aria-live": "polite",
            style: { display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 11, color: t2.term },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
                t("selftestSynth"),
                " ",
                chip(synth),
                synth === "ok" ? ` ${synthMs} ${t("unitMs")}` : ""
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
                t("selftestPlay"),
                " ",
                chip(play)
              ] })
            ]
          }
        ) : null,
        synth === "fail" && isCloudEngine(engine) ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "button",
          {
            type: "button",
            onClick: onSwitchLocal,
            style: {
              font: "inherit",
              cursor: "pointer",
              color: t2.label,
              background: "transparent",
              border: `1px solid ${t2.border}`,
              borderRadius: 6,
              padding: "3px 10px",
              fontSize: 11,
              lineHeight: "18px"
            },
            children: t("switchToLocalTts")
          }
        ) : null,
        note ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "status", style: { color: "var(--dsw-alias-state-error-primary)", fontSize: 12, lineHeight: "18px", flexBasis: "100%" }, children: note }) : null
      ]
    }
  );
}
function normalizeRules(input) {
  if (!Array.isArray(input) || input.length > 200) return null;
  const out = [];
  for (const r of input) {
    if (typeof r !== "object" || r === null) return null;
    const rec = r;
    if (typeof rec.to !== "string" || !rec.to.trim()) return null;
    if (!Array.isArray(rec.from)) return null;
    const from2 = rec.from.filter((s) => typeof s === "string" && !!s.trim()).map((s) => s.trim());
    if (from2.length === 0) return null;
    out.push({ from: from2, to: rec.to.trim() });
  }
  return out;
}
function ReplacementsSection({
  rules,
  onChange
}) {
  const parsed = rules === void 0 ? [] : normalizeRules(rules);
  const unreadable = parsed === null;
  const list = parsed ?? [];
  const [fromText, setFromText] = (0, import_react7.useState)("");
  const [toText, setToText] = (0, import_react7.useState)("");
  const [note, setNote] = (0, import_react7.useState)(null);
  const fileRef = (0, import_react7.useRef)(null);
  const status = useModelsStatus();
  const rawHits = status?.replacements?.hits?.filter((n) => typeof n === "number") ?? [];
  const hits = rawHits.length === list.length ? rawHits : [];
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const commit = async (next) => {
    if (busy) return false;
    setBusy(true);
    try {
      return await commitUnlocked(next);
    } finally {
      setBusy(false);
    }
  };
  const commitUnlocked = async (next) => {
    if (replacementsPayloadBytes(next) > REPLACEMENTS_MAX_PAYLOAD_BYTES) {
      setNote(t("replTooLarge"));
      return false;
    }
    const ok = await onChange(next);
    if (ok === false) {
      setNote(t("replSaveFail"));
      return false;
    }
    setNote(null);
    return true;
  };
  const add = () => {
    if (unreadable) {
      setNote(t("replUnreadable"));
      return;
    }
    const from2 = fromText.split(/[,，、]/).map((s) => s.trim()).filter((s) => s.length > 0);
    const to = toText.trim();
    if (from2.length === 0 || !to || list.length >= 200) {
      setNote(t("replInvalid"));
      return;
    }
    void (async () => {
      if (await commit([...list, { from: from2, to }])) {
        setFromText("");
        setToText("");
      }
    })();
  };
  const exportFile = () => {
    const payload = unreadable ? rules : list;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voice-replacements.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  };
  const importFile = (f) => {
    if (!f) return;
    if (f.size > 1048576) {
      setNote(t("replBadFile"));
      return;
    }
    void (async () => {
      try {
        const parsed2 = JSON.parse(await f.text());
        const next = normalizeRules(parsed2);
        if (!next) {
          setNote(t("replBadFile"));
          return;
        }
        await commit(next);
      } catch {
        setNote(t("replBadFile"));
      }
    })();
  };
  const btnStyle = {
    font: "inherit",
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    cursor: "pointer",
    color: t2.label,
    background: "var(--dsw-alias-bg-layer-2)",
    border: `1px solid ${t2.border}`,
    borderRadius: 6,
    padding: "4px 10px",
    fontSize: 12,
    lineHeight: "18px"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 8, alignItems: "stretch", padding: "4px 0 10px", minWidth: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 2 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 13, color: t2.label, fontWeight: 600 }, children: t("replTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, color: t2.term, lineHeight: "18px" }, children: t("descAsrReplacements") })
    ] }),
    unreadable ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "alert", style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary)" }, children: t("replUnreadable") }) : list.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, color: t2.term, padding: "2px 0" }, children: t("replEmpty") }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { display: "flex", flexDirection: "column", gap: 6 }, children: list.map((r, i) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "span",
      {
        style: {
          fontSize: 12,
          color: t2.label,
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          padding: "6px 10px",
          borderRadius: 8,
          border: `1px solid ${t2.border}`,
          background: "var(--dsw-alias-bg-layer-2)"
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { flex: 1, minWidth: 0, wordBreak: "break-word" }, children: [
            r.from.join(" / "),
            " ",
            "\u2192",
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: r.to })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
            "span",
            {
              style: {
                fontSize: 11,
                color: t2.term,
                padding: "1px 6px",
                borderRadius: 999,
                background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.1))"
              },
              children: [
                t("replHits"),
                " ",
                hits[i] ?? 0
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "button",
            {
              type: "button",
              "aria-label": `${t("replDelete")}: ${r.from.join(" / ")} \u2192 ${r.to}`,
              disabled: busy,
              onClick: () => void commit(list.filter((_, j) => j !== i)),
              style: { ...btnStyle, padding: "2px 8px", alignSelf: "center" },
              children: t("replDelete")
            }
          )
        ]
      },
      i
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "input",
        {
          value: fromText,
          onChange: (e) => setFromText(e.target.value),
          placeholder: t("replFromPh"),
          "aria-label": t("replFromPh"),
          style: { ...inputStyle, width: "auto", flex: "1 1 160px", fontSize: 12.5, padding: "5px 10px", maxWidth: 240 }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "input",
        {
          value: toText,
          onChange: (e) => setToText(e.target.value),
          onKeyDown: (e) => {
            if (e.key === "Enter") add();
          },
          placeholder: t("replToPh"),
          "aria-label": t("replToPh"),
          style: { ...inputStyle, width: "auto", flex: "1 1 110px", fontSize: 12.5, padding: "5px 10px", maxWidth: 160 }
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: add, disabled: busy, style: { ...btnStyle, minHeight: 34, padding: "5px 12px" }, children: t("replAdd") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: exportFile, style: btnStyle, children: t("replExport") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: () => fileRef.current?.click(), disabled: busy, style: btnStyle, children: t("replImport") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "input",
        {
          ref: fileRef,
          type: "file",
          accept: "application/json,.json",
          style: { display: "none" },
          onChange: (e) => {
            importFile(e.target.files?.[0]);
            e.target.value = "";
          }
        }
      )
    ] }),
    note && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { color: "var(--dsw-alias-state-error-primary)", fontSize: 12, lineHeight: "18px" }, children: note })
  ] });
}
var modelsStatusSubs = /* @__PURE__ */ new Set();
var modelsStatusTimer = null;
var modelsStatusLast = null;
var modelsStatusRaw = "";
var modelsStatusInflight = false;
var MODELS_STATUS_INTERVAL_MS = 3e3;
async function pollModelsStatusOnce() {
  if (modelsStatusInflight) return;
  modelsStatusInflight = true;
  try {
    const res = await fetch(location.origin + BASE_PATH5 + "/models/status", { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) return;
    const text = await res.text();
    if (text === modelsStatusRaw && modelsStatusLast !== null) return;
    modelsStatusRaw = text;
    modelsStatusLast = JSON.parse(text);
    for (const fn of [...modelsStatusSubs]) fn(modelsStatusLast);
  } catch {
  } finally {
    modelsStatusInflight = false;
  }
}
function subscribeModelsStatus(fn) {
  modelsStatusSubs.add(fn);
  if (modelsStatusLast) fn(modelsStatusLast);
  if (!modelsStatusTimer) {
    void pollModelsStatusOnce();
    modelsStatusTimer = setInterval(() => void pollModelsStatusOnce(), MODELS_STATUS_INTERVAL_MS);
  }
  return () => {
    modelsStatusSubs.delete(fn);
    if (modelsStatusSubs.size === 0 && modelsStatusTimer) {
      clearInterval(modelsStatusTimer);
      modelsStatusTimer = null;
    }
  };
}
function useModelsStatus() {
  const [st, setSt] = (0, import_react7.useState)(modelsStatusLast);
  (0, import_react7.useEffect)(() => subscribeModelsStatus(setSt), []);
  return st;
}
var PRESET_LABEL = {
  "siliconflow-cosyvoice2": () => t("presetCosy"),
  "siliconflow-fish": () => t("presetFish"),
  "openrouter-openai": () => t("presetOpenrouter"),
  "openai-official": () => t("presetOpenaiOfficial"),
  "groq-playai": () => t("presetGroq"),
  "selfhosted-kokoro": () => t("presetSelfKokoro"),
  "selfhosted-vllm": () => t("presetSelfVllm")
};
function OpenAiPresetSection({
  score,
  value,
  presets,
  onReloadPresets,
  onSwitch
}) {
  const cur = typeof value === "string" ? value : "";
  const known = Object.keys(presets ?? {});
  const CUSTOM = "custom";
  const ids = ["", CUSTOM, ...known, ...cur && cur !== CUSTOM && !known.includes(cur) ? [cur] : []];
  const options = ids.map((id) => ({
    v: id,
    label: id === CUSTOM ? t("presetCustomCustom") : id ? PRESET_LABEL[id]?.() ?? id : t("presetCustom")
  }));
  const data = presets?.[cur];
  let hostLabel = "";
  if (data?.baseUrl) {
    try {
      hostLabel = new URL(data.baseUrl).host;
    } catch {
      hostLabel = data.baseUrl;
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch", width: "100%", maxWidth: 420 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "select",
      {
        value: cur,
        "aria-label": t("openaiPresetLabel"),
        onChange: (e) => onSwitch(e.target.value),
        style: selectBaseStyle,
        children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("option", { value: o.v, children: o.label }, o.v))
      }
    ),
    data ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { display: "inline-flex", flexWrap: "wrap", gap: 6, alignItems: "center" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "span",
        {
          style: {
            fontSize: 11,
            color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            padding: "2px 7px",
            borderRadius: 5,
            background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08))"
          },
          children: hostLabel
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "span",
        {
          style: {
            fontSize: 11,
            color: t2.term,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            padding: "2px 7px",
            borderRadius: 5,
            background: "var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08))"
          },
          children: data.model
        }
      )
    ] }) : null,
    !presets ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { fontSize: 11.5, color: t2.term }, children: [
      t("presetDataMissing"),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          onClick: onReloadPresets,
          style: { font: "inherit", cursor: "pointer", background: "none", border: "none", padding: 0, color: "var(--dsw-alias-brand-primary)", textDecoration: "underline" },
          children: t("presetReload")
        }
      )
    ] }) : null,
    PRESET_NOTE[cur] ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 11.5, color: t2.term, lineHeight: "17px" }, children: PRESET_NOTE[cur]() }) : null,
    cur === CUSTOM ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 11.5, color: t2.term, lineHeight: "17px" }, children: t("presetCustomHint") }) : null
  ] });
}
function useHostPresets() {
  const [presets, setPresets] = (0, import_react7.useState)(null);
  const [nonce, setNonce] = (0, import_react7.useState)(0);
  (0, import_react7.useEffect)(() => {
    let alive = true;
    void fetch(location.origin + BASE_PATH5 + "/presets").then((res) => res.ok ? res.json() : null).then((data) => {
      if (alive && data?.presets) setPresets(data.presets);
    }).catch(() => void 0);
    return () => {
      alive = false;
    };
  }, [nonce]);
  return { presets, reload: () => setNonce((n) => n + 1) };
}
function Row({ name: name2, desc, children }) {
  const label = t(`${name2}Label`);
  const [showDesc, setShowDesc] = (0, import_react7.useState)(false);
  const descId = `dshvm-desc-${name2}`;
  const hasDesc = desc.length > 0;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: setRow, "data-dshvm-row": name2, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: setLabel, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: label }),
      hasDesc ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          "aria-label": `${t("rowInfo")}: ${label}`,
          "aria-expanded": showDesc,
          "aria-controls": descId,
          onClick: () => setShowDesc((v) => !v),
          style: {
            appearance: "none",
            border: `1px solid ${showDesc ? "#2563eb" : "color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent)"}`,
            background: showDesc ? "rgba(37, 99, 235, 0.12)" : "transparent",
            cursor: "pointer",
            font: "inherit",
            fontSize: 10.5,
            fontWeight: 600,
            lineHeight: 1,
            width: 17,
            height: 17,
            padding: 0,
            borderRadius: 999,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: showDesc ? "#2563eb" : "var(--dsw-alias-label-tertiary)",
            flexShrink: 0
          },
          children: "?"
        }
      ) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: { minWidth: 0, display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }, children }),
    showDesc && hasDesc ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { id: descId, style: { ...setHint, gridColumn: "1 / -1", minWidth: 0 }, children: desc }) : null
  ] });
}
var NEXT_ENTRY_FMT = {
  interruptLevel: (v) => t(v === 1 ? "sev1" : v === 2 ? "sev2" : "sev0"),
  bargeInMode: (v) => t(v === "auto" ? "bargeInAuto" : v === "manual" ? "bargeInManual" : "bargeInDetect"),
  echoGateDb: (v) => `${v} ${t("unitDb")}`,
  autoResume: (v) => v ? t("valueOn") : t("valueOff"),
  wakeWord: (v) => v ? t("valueQuoted").replace("{value}", String(v)) : t("valueOff"),
  toolBeep: (v) => v ? t("valueOn") : t("valueOff"),
  captionFontSize: (v) => t(v === 1 ? "captionSizeM" : v === 2 ? "captionSizeL" : v === 3 ? "captionSizeXL" : "captionSizeS"),
  captionMaxWidth: (v) => t(v === 0 ? "captionWidth50" : v === 2 ? "captionWidth90" : "captionWidth70"),
  backchannelYield: (v) => v ? t("valueOn") : t("valueOff"),
  yieldMs: (v) => `${v} ${t("unitMs")}`,
  bargeInSalvage: (v) => v ? t("valueOn") : t("valueOff"),
  llmCorrect: (v) => v ? t("valueOn") : t("valueOff"),
  idleTimeoutMinutes: (v) => `${v} ${t("unitMin")}`
};
function EffectivePending({ effective, value, ready }) {
  const pending = computePendingFields(effective, value, ready === true);
  if (pending.length === 0) return null;
  const effMap = effective;
  const items = pending.map((f) => {
    const fmt = NEXT_ENTRY_FMT[f.key];
    const eff = fmt ? fmt(effMap[f.key]) : String(effMap[f.key]);
    return t("effectiveItem").replace("{label}", t(f.label)).replace("{value}", eff);
  }).join(t("effectiveItemSep"));
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "div",
    {
      "data-dshvm-settings": "effective-pending",
      style: {
        fontSize: 12,
        color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))",
        padding: "8px 12px",
        marginTop: 8,
        borderRadius: 8,
        background: "color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-2))",
        border: "1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent)",
        lineHeight: 1.55
      },
      children: t("effectivePending").replace("{count}", String(pending.length)).replace("{items}", items)
    }
  );
}
function SegmentTabs({ active, onChange }) {
  const tabs = [
    { k: "input", label: t("segInput") },
    { k: "read", label: t("segReadAloud") },
    { k: "display", label: t("segDisplay") },
    { k: "advanced", label: t("segAdvanced") }
  ];
  const move = (delta) => {
    const i = tabs.findIndex((tb) => tb.k === active);
    const next = tabs[((i + delta) % tabs.length + tabs.length) % tabs.length];
    onChange(next.k);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "div",
    {
      role: "tablist",
      "aria-label": t("segListLabel"),
      className: "dshvm-tab-bar",
      onKeyDown: (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      },
      children: tabs.map((tb) => {
        const on = tb.k === active;
        return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "button",
          {
            type: "button",
            role: "tab",
            "aria-selected": on,
            "data-dshvm-tab": tb.k,
            onClick: () => onChange(tb.k),
            style: {
              appearance: "none",
              font: "inherit",
              fontSize: 12.5,
              cursor: "pointer",
              padding: "6px 10px",
              borderRadius: 7,
              border: on ? "1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 85%, transparent)" : "1px solid transparent",
              background: on ? "var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2))" : "transparent",
              boxShadow: on ? "0 1px 3px rgba(0, 0, 0, 0.12)" : "none",
              color: on ? "var(--dsw-alias-label-primary)" : "var(--dsw-alias-label-secondary)",
              fontWeight: on ? 600 : 500,
              textAlign: "center",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              transition: "background .14s ease, color .14s ease, box-shadow .14s ease"
            },
            children: tb.label
          },
          tb.k
        );
      })
    }
  );
}
function GroupTitle({ children, first }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "div",
    {
      style: {
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: ".03em",
        color: "var(--dsw-alias-label-tertiary)",
        padding: first ? "8px 0 2px" : "16px 0 4px",
        borderTop: first ? "none" : `1px solid ${t2.border}`,
        marginTop: first ? 2 : 8
      },
      children
    }
  );
}
function SegGroup({
  score,
  field,
  value,
  options,
  onSelect
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "group", "aria-label": t(`${field}Label`), style: setSeg, children: options.map((o) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
    "button",
    {
      type: "button",
      style: setSegBtn(value === o.v),
      "aria-pressed": value === o.v,
      onClick: () => {
        void Promise.resolve(score.set(field, o.v)).then((ok) => {
          if (ok !== false) {
            onSelect?.(o.v);
            notifySettingsChanged(field, ok);
          }
        });
      },
      children: o.label
    },
    String(o.v)
  )) });
}
var ENGINE_NAME = {
  vits: () => t("engineVits"),
  kokoro: () => t("engineKokoro"),
  edge: () => t("engineEdge"),
  openai: () => t("engineOpenai"),
  mimo: () => t("engineMimo")
};
function engineBadge(engine) {
  if (engine === "edge") return t("engineBadgeCloud");
  if (isThirdPartyEngine(engine)) return t("engineBadgeRemote");
  return t("engineBadgeLocal");
}
function engineDownText(errorCode, engine) {
  if (errorCode === "mimo_not_configured") return t("errMimoKeyMissing");
  if (errorCode === "openai_not_configured") return t("errOpenaiConfigMissing");
  if (isThirdPartyEngine(engine)) return t("engineRemoteDown");
  return t("engineError");
}
var fmtMB = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(0)}MB` : b > 0 ? `${Math.round(b / 1024)}KB` : "\u2013";
function EngineStatusInline({ onSwitchLocal }) {
  const st = useModelsStatus();
  const [acting, setActing] = (0, import_react7.useState)(null);
  const [actError, setActError] = (0, import_react7.useState)(null);
  const tts = st?.tts;
  if (!tts) return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_jsx_runtime6.Fragment, {});
  const engineName = ENGINE_NAME[tts.engine]();
  const isLocal = !!tts.local;
  const localReady = isLocal ? !!tts.local?.ready : false;
  let statusText;
  let statusColor;
  if (tts.loading) {
    statusText = t("engineLoading");
    statusColor = t2.term;
  } else if (tts.keyRequired && tts.keyPresent === false) {
    statusText = t("engineMissingKey");
    statusColor = "var(--dsw-alias-state-warn-primary, #d29922)";
  } else if (tts.error) {
    statusText = engineDownText(tts.errorCode, tts.engine);
    statusColor = "var(--dsw-alias-state-error-primary)";
  } else if (isLocal && !localReady) {
    statusText = t("ttsModelsMissing");
    statusColor = "var(--dsw-alias-state-error-primary)";
  } else {
    statusText = t("engineReady");
    statusColor = "var(--dsw-alias-state-success-primary)";
  }
  const act = (kind) => {
    setActing(kind);
    setActError(null);
    void fetch(location.origin + BASE_PATH5 + (kind === "clean" ? "/models/clean" : "/models/download"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ engine: tts.engine }),
      signal: AbortSignal.timeout(15e3)
    }).then((res) => {
      setActError(res.ok ? null : t("modelActionFailed"));
    }).catch(() => setActError(t("modelActionFailed"))).finally(() => setTimeout(() => setActing(null), 1500));
  };
  const action = localReady ? "clean" : "download";
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "2px 0 10px" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, color: t2.term }, children: engineName }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "span",
      {
        title: t("dataFlowHint"),
        style: {
          fontSize: 11,
          color: t2.term,
          padding: "0 6px",
          borderRadius: 6,
          background: "var(--dsw-alias-bg-layer-1)"
        },
        children: engineBadge(tts.engine)
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, fontWeight: 600, color: statusColor }, children: tts.keyRequired && tts.keyPresent === false ? t("engineMissingKey") : tts.error ? t("engineUnavailableShort") : statusText }),
    tts.loading && tts.progress?.file && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
      tts.progress.file,
      " ",
      tts.progress.percent,
      "%"
    ] }),
    isLocal && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "button",
      {
        type: "button",
        onClick: () => act(action),
        disabled: !!acting || tts.loading,
        style: {
          font: "inherit",
          fontSize: 12,
          cursor: tts.loading ? "default" : "pointer",
          color: t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 8,
          padding: "3px 10px",
          flexShrink: 0
        },
        title: action === "clean" ? t("ttsDeleteHint") : t("ttsDownloadHint"),
        children: acting ? acting === "clean" ? t("ttsDeleting") : t("ttsDownloading") : action === "clean" ? t("ttsDelete") : t("ttsDownload")
      }
    ),
    actError ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { role: "status", "aria-live": "polite", style: { fontSize: 11, color: "var(--dsw-alias-state-error-primary)", flexBasis: "100%" }, children: actError }) : null,
    tts.error && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 11, color: "var(--dsw-alias-state-error-primary)", flexBasis: "100%" }, children: tts.keyRequired && tts.keyPresent === false ? t("errApiKeyMissingHint") : tts.errorCode === "kokoro_needs_node" ? t("errKokoroNeedsNode") : tts.errorCode === "mimo_not_configured" ? t("errMimoKeyMissing") : tts.errorCode === "openai_not_configured" ? t("errOpenaiConfigMissing") : isThirdPartyEngine(tts.engine) ? t("errRemoteTts") : t("engineError") }),
      !isLocal && onSwitchLocal ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          onClick: onSwitchLocal,
          style: {
            font: "inherit",
            cursor: "pointer",
            color: t2.label,
            background: "var(--dsw-alias-bg-layer-2)",
            border: `1px solid ${t2.border}`,
            borderRadius: 8,
            padding: "3px 10px",
            flexShrink: 0
          },
          children: t("switchToLocalTts")
        }
      ) : null
    ] })
  ] });
}
function ModelStatusView() {
  const st = useModelsStatus();
  const [retrying, setRetrying] = (0, import_react7.useState)(null);
  const [actionError, setActionError] = (0, import_react7.useState)(null);
  const postModelAction = (path, body) => {
    void fetch(`${location.origin}${BASE_PATH5}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15e3)
    }).then((res) => {
      setActionError(res.ok ? null : t("modelActionFailed"));
    }).catch(() => setActionError(t("modelActionFailed")));
  };
  const retry = (kind) => {
    setRetrying(kind);
    setActionError(null);
    postModelAction("/models/retry", { kind });
    setTimeout(() => setRetrying(null), 2e3);
  };
  const mkRow = (label, info, key, progressFor) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { width: 92, flexShrink: 0, fontSize: 12, color: t2.label }, children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { flex: 1, minWidth: 0 }, children: info.disabledText ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, color: t2.term }, children: info.disabledText }) : info.ready ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-state-success-primary)", fontWeight: 600 }, children: t("modelsReady") }) : progressFor && progressFor.file ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
      t("modelsDownloading").replace("{file}", progressFor.file).replace("{percent}", String(progressFor.percent)),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { display: "block", height: 4, borderRadius: 99, background: t2.border, marginTop: 4, overflow: "hidden" }, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { display: "block", height: "100%", width: `${progressFor.percent}%`, background: "var(--dsw-alias-brand-primary)", transition: "width .3s" } }) })
    ] }) : info.failLatchMs !== void 0 && info.failLatchMs > 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary)" }, children: t("modelsFail").replace("{sec}", String(Math.ceil(info.failLatchMs / 1e3))) }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
      fmtMB(info.size),
      t("modelsMissing")
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      "button",
      {
        type: "button",
        disabled: retrying === key || info.ready || !!info.disabledText,
        onClick: () => retry(key),
        style: {
          font: "inherit",
          fontSize: 12,
          cursor: info.ready ? "default" : "pointer",
          color: info.ready ? t2.term : t2.label,
          background: "var(--dsw-alias-bg-layer-2)",
          border: `1px solid ${t2.border}`,
          borderRadius: 8,
          padding: "3px 10px",
          opacity: info.ready || info.disabledText ? 0.5 : 1,
          flexShrink: 0
        },
        title: t("modelsRetryHint"),
        children: retrying === key ? t("modelsRetrying") : t("modelsRetry")
      }
    )
  ] });
  const anyDownloading = !!st?.progress;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "div",
    {
      style: {
        marginTop: 6,
        padding: "10px 14px",
        borderRadius: 10,
        border: `1px solid ${t2.border}`,
        background: "var(--dsw-alias-bg-layer-2)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 8, paddingBottom: 6 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 13, fontWeight: 600, color: t2.label }, children: t("modelsTitle") }),
          anyDownloading && st?.progress && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: { fontSize: 12, color: t2.term }, children: [
            st.progress.file,
            " ",
            st.progress.percent,
            "%"
          ] })
        ] }),
        mkRow(
          t("modelStreamingAsr"),
          { ready: !!st?.asr?.ready, size: st?.asr?.files?.reduce((a, f) => a + f.size, 0) ?? 0, failLatchMs: st?.asr?.failLatchMs ?? 0 },
          "asr",
          anyDownloading ? st.progress : null
        ),
        mkRow(t("modelVad"), { ready: !!st?.vad?.ready, size: st?.vad?.size ?? 0, failLatchMs: st?.vad?.failLatchMs ?? 0 }, "vad", anyDownloading ? st.progress : null),
        mkRow(
          t("modelSense"),
          {
            ready: !!st?.sense?.ready,
            size: st?.sense?.size ?? 0,
            failLatchMs: st?.sense?.enabled ? st?.sense?.failLatchMs ?? 0 : 0,
            disabledText: st?.sense?.enabled ? void 0 : t("modelsDisabled")
          },
          "sense",
          anyDownloading ? st.progress : null
        ),
        actionError ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { role: "status", "aria-live": "polite", style: { fontSize: 12, color: "var(--dsw-alias-state-error-primary)", lineHeight: "18px", padding: "2px 0" }, children: actionError }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: { fontSize: 11.5, color: t2.term, lineHeight: "17px", paddingTop: 6 }, children: t("modelsHint") })
      ]
    }
  );
}
function VoiceSettingsCard({
  scope,
  defaultOpen = false
}) {
  const cardBodyId = React.useId();
  useLang();
  const runtimeBoot2 = React.useSyncExternalStore(subscribeRuntimeBoot, getRuntimeBoot, getRuntimeBoot);
  const [snap, setSnap] = (0, import_react7.useState)(() => scope.getSnapshot());
  const [collapsed, setCollapsed] = (0, import_react7.useState)(!defaultOpen);
  (0, import_react7.useEffect)(
    () => scope.subscribe(() => {
      setSnap({ ...scope.getSnapshot() });
    }),
    [scope]
  );
  const value = snap?.value ?? {};
  const unavailable = snap?.status === "unavailable" || snap?.status === "error";
  const [secretKeys, setSecretKeys] = (0, import_react7.useState)({ openaiApiKey: false, mimoApiKey: false, openaiApiKeys: {}, fromConfig: { openaiApiKey: false, mimoApiKey: false, openaiApiKeys: {} } });
  const boolMap = (v) => {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
    const out = {};
    for (const k of Object.keys(v)) out[k] = Boolean(v[k]);
    return out;
  };
  const [mayaView, setMayaView] = (0, import_react7.useState)(null);
  const [voiceAuditOn, setVoiceAuditOn] = (0, import_react7.useState)(false);
  const [deviceHint, setDeviceHint] = (0, import_react7.useState)(null);
  const refreshSecretKeys = () => {
    void fetch(location.origin + BASE_PATH5 + "/settings", { signal: AbortSignal.timeout(8e3) }).then(
      (res) => res.ok ? res.json() : null
    ).then((data) => {
      setMayaView(data?.maya && typeof data.maya === "object" ? data.maya : null);
      setVoiceAuditOn(data?.voiceAudit === true);
      if (data?.deviceTuning === true) void detectDeviceProfile(navigator).then((p) => setDeviceHint(deviceHintKey(p)));
      else setDeviceHint(null);
      if (data?.keys) {
        setSecretKeys({
          openaiApiKey: Boolean(data.keys.openaiApiKey),
          mimoApiKey: Boolean(data.keys.mimoApiKey),
          openaiApiKeys: boolMap(data.keys.openaiApiKeys),
          fromConfig: {
            openaiApiKey: Boolean(data.keysFromConfig?.openaiApiKey),
            mimoApiKey: Boolean(data.keysFromConfig?.mimoApiKey),
            openaiApiKeys: boolMap(data.keysFromConfig?.openaiApiKeys)
          },
          remoteAsrApiKey: Boolean(data.keys.remoteAsrApiKey),
          remoteAsrApiKeyFromConfig: Boolean(data.keysFromConfig?.remoteAsrApiKey)
        });
      }
    }).catch(() => void 0);
  };
  const hostPresetState = useHostPresets();
  const hostPresets = hostPresetState.presets;
  const [tab, setTab] = (0, import_react7.useState)("read");
  const [openaiAdvOpen, setOpenaiAdvOpen] = (0, import_react7.useState)(false);
  const headStatus = useModelsStatus();
  const effectiveVoice = () => {
    const pid = typeof value.openaiPreset === "string" ? value.openaiPreset : "";
    return resolvePresetVoice(value.voice, pid ? hostPresets?.[pid]?.voice : "");
  };
  (0, import_react7.useEffect)(() => {
    refreshSecretKeys();
  }, [value.ttsEngine]);
  const engine = asTtsEngineKind2(value.ttsEngine);
  const [edgeRaw, setEdgeRaw] = (0, import_react7.useState)(null);
  (0, import_react7.useEffect)(() => {
    if (engine !== "edge") return;
    let alive = true;
    void fetch(location.origin + BASE_PATH5 + "/voices").then((res) => res.ok ? res.json() : null).then((data) => {
      if (alive && Array.isArray(data?.voices) && data.voices.length > 0) setEdgeRaw(data.voices);
    }).catch(() => void 0);
    return () => {
      alive = false;
    };
  }, [engine]);
  const presetVoiceList = engine === "openai" && typeof value.openaiPreset === "string" && value.openaiPreset ? hostPresets?.[value.openaiPreset]?.voices ?? [] : [];
  const voiceOptions = engine === "edge" ? edgeRaw ? edgeAllOptions(edgeRaw, activeLocale()) : edgeCommonOptions() : engine === "kokoro" ? kokoroOptions() : engine === "openai" ? presetVoiceList.map((v) => ({ v, label: presetVoiceLabel(v) })) : engine === "mimo" ? [...MIMO_VOICES].map((v) => ({ v, label: v })) : vitsOptions();
  const switchPreset = (next) => {
    const list = hostPresets?.[next]?.voices;
    const cur = String(value.voice ?? "").trim();
    void Promise.resolve(scope.set("openaiPreset", next)).then((ok) => {
      if (ok === false) return;
      if (Array.isArray(list) && cur !== "" && !list.includes(cur)) void scope.set("voice", "");
    });
  };
  const switchToLocalKokoro = () => {
    void Promise.resolve(scope.set("ttsEngine", "kokoro")).then((ok) => {
      if (ok !== false) void scope.set("voice", ENGINE_DEFAULT_VOICE["kokoro"] ?? "zf_xiaobei");
    });
  };
  const curPresetId = typeof value.openaiPreset === "string" ? value.openaiPreset : "";
  const isKnownOpenaiPreset = hostPresets !== null && curPresetId !== "" && curPresetId !== "custom" && Object.hasOwn(hostPresets, curPresetId);
  const hasOpenaiOverrides = Boolean(String(value.openaiBaseUrl ?? "").trim() || String(value.openaiModel ?? "").trim());
  const showOpenaiAdv = !isKnownOpenaiPreset || openaiAdvOpen || hasOpenaiOverrides;
  if (unavailable) {
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { "data-dshvm-settings": "card", style: { color: t2.term, fontSize: 12, padding: "14px 18px", ...cardStyle }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { color: "var(--dsw-alias-state-error-primary)" }, children: t("configUnavailable") }),
      t("configUnavailableNote")
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { "data-dshvm-settings": "card", style: cardStyle, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("style", { children: focusVisibleCss }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", "aria-expanded": !collapsed, "aria-controls": cardBodyId, onClick: () => setCollapsed((c) => !c), style: { ...setHeader, background: collapsed ? "transparent" : t2.bgOpen }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "span",
        {
          "aria-hidden": "true",
          style: {
            width: 30,
            height: 30,
            borderRadius: 8,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            background: "color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent)",
            color: "var(--dsw-alias-brand-primary)"
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("svg", { viewBox: "0 0 16 16", width: 15, height: 15, fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("rect", { x: "5.5", y: "1.8", width: "5", height: "8.2", rx: "2.5" }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M3.2 7.5a4.8 4.8 0 0 0 9.6 0M8 12.3v2" })
          ] })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { style: setHeadText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: setName, children: t("stateVoiceMode") }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "span",
          {
            style: { ...setDesc, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" },
            title: t("settingsCardDesc"),
            children: collapsed ? `${ENGINE_NAME[engine]()} \xB7 ${(String(value.voice ?? "").trim() || (engine === "openai" ? effectiveVoice() : "")).trim() || "\u2014"} \xB7 ${!headStatus?.tts ? "\u2026" : headStatus.tts.loading ? t("engineLoading") : headStatus.tts.keyRequired && headStatus.tts.keyPresent === false ? t("engineMissingKey") : headStatus.tts.error ? engineDownText(headStatus.tts.errorCode, headStatus.tts.engine) : headStatus.tts.local && !headStatus.tts.local.ready ? t("ttsModelsMissing") : t("engineReady")}` : t("settingsCardDesc")
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { ...setChevron, transform: collapsed ? "rotate(0deg)" : "rotate(180deg)" }, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("svg", { viewBox: "0 0 16 16", width: 14, height: 14, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { fill: "currentColor", d: "M4 6l4 4 4-4z" }) }) })
    ] }),
    !collapsed && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { id: cardBodyId, style: setBody, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(EffectivePending, { effective: runtimeBoot2, value, ready: snap?.status === "ready" }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SecureContextBanner, {}),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { marginTop: 4 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SegmentTabs, { active: tab, onChange: setTab }),
        tab === "input" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { role: "tabpanel", "aria-label": t("segInput"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { first: true, children: t("secInteraction") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Row, { name: "mode", desc: t("descMode"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              SegGroup,
              {
                score: scope,
                field: "mode",
                value: value.mode,
                options: [
                  { v: "toggle", label: t("modeToggle") },
                  { v: "hold", label: t("modeHold") },
                  { v: "once", label: t("modeOnce") }
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 11.5, lineHeight: "17px", color: t2.term }, children: value.mode === "hold" ? IS_MAC_UI ? t("modeInlineHoldMac") : t("modeInlineHold") : value.mode === "once" ? t("modeInlineOnce") : IS_MAC_UI ? t("modeInlineToggleMac") : t("modeInlineToggle") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "wakeWord", desc: t("descWakeWord"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TextField, { score: scope, field: "wakeWord", value: value.wakeWord ?? "", placeholder: t("wakePlaceholder") }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "autoSend", desc: t("descAutoSend"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "autoSend", checked: value.autoSend !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secInterrupt") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "interruptLevel", desc: t("descInterrupt"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "interruptLevel",
              value: value.interruptLevel,
              options: [
                { v: 0, label: t("sev0") },
                { v: 1, label: t("sev1") },
                { v: 2, label: t("sev2") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Row, { name: "bargeInMode", desc: t("descBargeIn"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              SegGroup,
              {
                score: scope,
                field: "bargeInMode",
                value: value.bargeInMode,
                options: [
                  { v: "detect", label: t("bargeInDetect") },
                  { v: "auto", label: t("bargeInAuto") },
                  { v: "manual", label: t("bargeInManual") }
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 11.5, lineHeight: "17px", color: t2.term }, children: value.bargeInMode === "auto" ? t("bargeInInlineAuto") : value.bargeInMode === "manual" ? IS_MAC_UI ? t("bargeInInlineManualMac") : t("bargeInInlineManual") : t("bargeInInlineDetect") }),
            deviceHint && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { style: { fontSize: 11.5, lineHeight: "17px", color: t2.term }, children: t(deviceHint === "deviceHintMobile" ? "deviceHintMobile" : deviceHint === "deviceHintSpeaker" ? "deviceHintSpeaker" : "deviceHintHeadset") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "silenceMs", desc: t("descSilence"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NumberField, { score: scope, field: "silenceMs", value: value.silenceMs ?? 1500, min: 500, max: 3e4, step: 100 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secShortcut") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "shortcut", desc: t("descShortcut"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ShortcutField, { score: scope, field: "shortcut", value: value.shortcut ?? "" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "composerShortcut", desc: t("descComposerShortcut"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ShortcutField, { score: scope, field: "composerShortcut", value: value.composerShortcut ?? "Alt+Enter" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0 6px" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { style: { flex: 1, fontSize: 11, lineHeight: "17px", color: "var(--dsw-alias-label-tertiary)", display: "flex", flexDirection: "column", gap: 3 }, children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: t("shortcutNote") }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: IS_MAC_UI ? t("shortcutBuiltInNoteMac") : t("shortcutBuiltInNote") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              "button",
              {
                type: "button",
                onClick: () => {
                  void Promise.all([
                    Promise.resolve(scope.set("shortcut", "Ctrl+Shift+V")),
                    Promise.resolve(scope.set("composerShortcut", "Alt+Enter"))
                  ]).finally(() => {
                    try {
                      window.dispatchEvent(new Event("dshvm-settings-changed"));
                    } catch {
                    }
                  });
                },
                style: {
                  flexShrink: 0,
                  height: 26,
                  padding: "0 10px",
                  borderRadius: 6,
                  border: "1px solid var(--dsw-alias-border-l3)",
                  background: "transparent",
                  color: "var(--dsw-alias-label-secondary)",
                  fontSize: 12,
                  cursor: "pointer"
                },
                children: t("shortcutReset")
              }
            )
          ] })
        ] }) : null,
        tab === "read" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { role: "tabpanel", "aria-label": t("segReadAloud"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "readAloud", desc: t("descReadAloud"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "readAloud",
              value: value.readAloud ?? "voice",
              options: [
                { v: "voice", label: t("readAloudVoice") },
                { v: "always", label: t("readAloudAlways") },
                { v: "off", label: t("readAloudOff") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secRead") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "ttsEngine", desc: t("descTtsEngine"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "ttsEngine",
              value: engine,
              options: TTS_ENGINE_KINDS2.map((k) => ({ v: k, label: ENGINE_NAME[k]() })),
              onSelect: (v) => {
                if (v !== engine) {
                  void scope.set("voice", ENGINE_DEFAULT_VOICE[String(v)] ?? "zh-CN-XiaoxiaoNeural");
                }
              }
            }
          ) }),
          engine === "kokoro" && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "kokoroModel", desc: t("descKokoroModel"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "kokoroModel",
              value: value.kokoroModel,
              options: [
                { v: "int8", label: t("kokoroModelInt8") },
                { v: "fp32", label: t("kokoroModelFp32") }
              ]
            }
          ) }),
          engine === "mimo" && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "mimoApiKey", desc: t("descMimoApiKey"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SecretField,
            {
              score: scope,
              field: "mimoApiKey",
              saved: secretKeys.mimoApiKey,
              configOnly: secretKeys.fromConfig.mimoApiKey,
              onChanged: refreshSecretKeys
            }
          ) }),
          engine === "openai" && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "openaiPreset", desc: `${t("descOpenaiPreset")} ${t("presetKeyNote")}`, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              OpenAiPresetSection,
              {
                score: scope,
                value: value.openaiPreset,
                presets: hostPresets,
                onReloadPresets: hostPresetState.reload,
                onSwitch: switchPreset
              }
            ) }),
            isKnownOpenaiPreset ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "openaiApiKeys", desc: t("descOpenaiApiKeys"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
              PresetKeyField,
              {
                score: scope,
                presetId: curPresetId,
                map: value.openaiApiKeys !== null && typeof value.openaiApiKeys === "object" && !Array.isArray(value.openaiApiKeys) ? value.openaiApiKeys : {},
                saved: Boolean(secretKeys.openaiApiKeys[curPresetId]),
                fromConfig: Boolean(secretKeys.fromConfig.openaiApiKeys[curPresetId]),
                requiresKey: !curPresetId.startsWith("selfhosted-"),
                onChanged: refreshSecretKeys
              }
            ) }) : null,
            isKnownOpenaiPreset ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: { padding: "4px 0 6px" }, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
              "button",
              {
                type: "button",
                "aria-expanded": showOpenaiAdv,
                onClick: () => setOpenaiAdvOpen((v) => !v),
                style: {
                  appearance: "none",
                  border: "none",
                  background: "transparent",
                  padding: "2px 0",
                  font: "inherit",
                  fontSize: 12,
                  color: "var(--dsw-alias-label-secondary)",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5
                },
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { "aria-hidden": "true", style: { fontSize: 10, display: "inline-block", transform: showOpenaiAdv ? "rotate(90deg)" : "rotate(0deg)", transition: "transform .14s ease" }, children: "\u25B6" }),
                  t(showOpenaiAdv ? "openaiAdvancedHide" : "openaiAdvancedShow")
                ]
              }
            ) }) : null,
            showOpenaiAdv ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "openaiBaseUrl", desc: t("descOpenaiBaseUrl"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                TextField,
                {
                  score: scope,
                  field: "openaiBaseUrl",
                  value: value.openaiBaseUrl,
                  placeholder: curPresetId && hostPresets?.[curPresetId]?.baseUrl || "https://api.openai.com/v1"
                }
              ) }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "openaiModel", desc: t("descOpenaiModel"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                TextField,
                {
                  score: scope,
                  field: "openaiModel",
                  value: value.openaiModel,
                  placeholder: curPresetId && hostPresets?.[curPresetId]?.model || "gpt-4o-mini-tts"
                }
              ) }),
              /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "openaiApiKey", desc: t("descOpenaiApiKey"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                SecretField,
                {
                  score: scope,
                  field: "openaiApiKey",
                  saved: secretKeys.openaiApiKey,
                  configOnly: secretKeys.fromConfig.openaiApiKey,
                  onChanged: refreshSecretKeys
                }
              ) })
            ] }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            Row,
            {
              name: "voice",
              desc: (engine === "edge" ? t("descVoice") : engine === "kokoro" ? t("descVoiceKokoro") : engine === "openai" ? t("descVoiceOpenai") : engine === "mimo" ? t("descVoiceMimo") : t("descVoiceLocal")) + voiceLangHint(engine, String(value.voice ?? "")) + (hinglishVoiceWarning(engine, String(value.voice ?? ""), mayaView) ? " " + t("voiceHintHinglishChineseVoice") : ""),
              children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                VoiceSelect,
                {
                  score: scope,
                  field: "voice",
                  value: value.voice ?? "",
                  options: voiceOptions,
                  placeholder: engine === "openai" ? effectiveVoice() : ENGINE_DEFAULT_VOICE[engine] || "zh-CN-XiaoxiaoNeural",
                  emptyDefaultLabel: engine === "openai" ? t("voiceServerDefaultOption") : void 0,
                  showCustom: isCloudEngine(engine),
                  footer: (v) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                    VoicePreviewButton,
                    {
                      voice: v || effectiveVoice() || ENGINE_DEFAULT_VOICE[engine] || "",
                      rate: Number(value.rate ?? 1.1),
                      allowEmptyVoice: engine === "openai"
                    }
                  )
                }
              )
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "rate", desc: t("descRate"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NumberField, { score: scope, field: "rate", value: value.rate ?? 1.1, min: 0.5, max: 2, step: 0.1 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
            "div",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: 8,
                margin: "8px 0 4px",
                padding: "12px 14px",
                border: `1px solid ${t2.border}`,
                borderRadius: 10,
                background: "var(--dsw-alias-bg-layer-2)",
                minWidth: 0
              },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(EngineStatusInline, { onSwitchLocal: switchToLocalKokoro }),
                /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
                  SelfTestSection,
                  {
                    voice: effectiveVoice() || ENGINE_DEFAULT_VOICE[engine] || "",
                    rate: Number(value.rate ?? 1.1),
                    engine,
                    onSwitchLocal: switchToLocalKokoro
                  }
                )
              ]
            }
          )
        ] }) : null,
        tab === "display" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { role: "tabpanel", "aria-label": t("segDisplay"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "showCaptions", desc: t("descShowCaptions"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "showCaptions", checked: value.showCaptions !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "captionFontSize", desc: t("descCaptionFontSize"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "captionFontSize",
              value: value.captionFontSize ?? 0,
              options: [
                { v: 0, label: t("captionSizeS") },
                { v: 1, label: t("captionSizeM") },
                { v: 2, label: t("captionSizeL") },
                { v: 3, label: t("captionSizeXL") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "captionMaxWidth", desc: t("descCaptionMaxWidth"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "captionMaxWidth",
              value: value.captionMaxWidth ?? 1,
              options: [
                { v: 0, label: t("captionWidth50") },
                { v: 1, label: t("captionWidth70") },
                { v: 2, label: t("captionWidth90") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "showStatusBar", desc: t("descShowStatusBar"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "showStatusBar", checked: value.showStatusBar !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "autoResume", desc: t("descAutoResume"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "autoResume", checked: Boolean(value.autoResume), score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "toolBeep", desc: t("descToolBeep"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "toolBeep", checked: Boolean(value.toolBeep), score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "idleTimeoutMinutes", desc: t("descIdle"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NumberField, { score: scope, field: "idleTimeoutMinutes", value: value.idleTimeoutMinutes ?? 5, min: 1, max: 120, step: 1 }) })
        ] }) : null,
        tab === "advanced" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { role: "tabpanel", "aria-label": t("segAdvanced"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { first: true, children: t("secRecognition") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "senseVoice", desc: t("descSenseVoice"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "senseVoice", checked: value.senseVoice !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "senseITN", desc: t("descSenseITN"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "senseITN", checked: value.senseITN !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "spokenFormat", desc: t("descSpokenFormat"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "spokenFormat", checked: value.spokenFormat !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "llmCorrect", desc: t("descLlmCorrect"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "llmCorrect", checked: value.llmCorrect === true, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secRemoteAsr") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(Row, { name: "remoteAsrBaseUrl", desc: t("descRemoteAsrBaseUrl"), children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(RemoteAsrUrlField, { score: scope, field: "remoteAsrBaseUrl", value: value.remoteAsrBaseUrl ?? "", inputStyle, placeholder: "http://192.168.0.10:8201/v1" }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(RemoteAsrTestButton, { disabled: !String(value.remoteAsrBaseUrl ?? "").trim() }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(RemoteAsrHostNotice, { url: String(value.remoteAsrBaseUrl ?? "") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrModel", desc: t("descRemoteAsrModel"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TextField, { score: scope, field: "remoteAsrModel", value: value.remoteAsrModel ?? "", placeholder: "maya-transcribe" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrLanguage", desc: t("descRemoteAsrLanguage"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TextField, { score: scope, field: "remoteAsrLanguage", value: value.remoteAsrLanguage ?? "", placeholder: "hi" }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrApiKey", desc: t("descRemoteAsrApiKey"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SecretField,
            {
              score: scope,
              field: "remoteAsrApiKey",
              saved: secretKeys.remoteAsrApiKey === true,
              configOnly: secretKeys.remoteAsrApiKeyFromConfig === true,
              onChanged: refreshSecretKeys
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrTimeoutMs", desc: t("descRemoteAsrTimeoutMs"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NumberField, { score: scope, field: "remoteAsrTimeoutMs", value: value.remoteAsrTimeoutMs ?? 15e3, min: 1e3, max: 6e4, step: 500 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrOnFailure", desc: t("descRemoteAsrOnFailure"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            SegGroup,
            {
              score: scope,
              field: "remoteAsrOnFailure",
              value: value.remoteAsrOnFailure ?? "drop",
              options: [
                { v: "drop", label: t("remoteAsrOnFailureDrop") },
                { v: "local", label: t("remoteAsrOnFailureLocal") }
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrHidePartials", desc: t("descRemoteAsrHidePartials"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "remoteAsrHidePartials", checked: value.remoteAsrHidePartials !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "remoteAsrFailureNotice", desc: t("descRemoteAsrFailureNotice"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TextField, { score: scope, field: "remoteAsrFailureNotice", value: value.remoteAsrFailureNotice ?? "" }) }),
          voiceAuditOn && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(VoiceAuditView, {}),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SpeakerSection, { GroupTitle }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secPresets") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(VoicePresetsSection, { score: scope, value, inputStyle }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("segTuning") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "echoGateDb", desc: t("descEchoGate"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NumberField, { score: scope, field: "echoGateDb", value: value.echoGateDb ?? 6, min: 3, max: 12, step: 1 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "backchannelYield", desc: t("descBackchannelYield"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "backchannelYield", checked: value.backchannelYield !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "bargeInSalvage", desc: t("descBargeInSalvage"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CheckRow, { field: "bargeInSalvage", checked: value.bargeInSalvage !== false, score: scope }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "yieldMs", desc: t("descYieldMs"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(NumberField, { score: scope, field: "yieldMs", value: value.yieldMs ?? 1500, min: 500, max: 3e3, step: 100 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("segReplacements") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            ReplacementsSection,
            {
              rules: value.asrReplacements,
              onChange: (next) => scope.set("asrReplacements", next)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secModel") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Row, { name: "modelHost", desc: t("descModelHost"), children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(SelectField, { score: scope, field: "modelHost", value: value.modelHost ?? "", options: hostOptions(), placeholder: "https://..." }) }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { style: { fontSize: 12, color: t2.term, lineHeight: "18px", padding: "4px 0 8px" }, children: t("settingsEffectiveNote") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ModelStatusView, {}),
          String(value.remoteAsrBaseUrl ?? "").trim() ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(GroupTitle, { children: t("secDiagnostics") }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DiagnosticsSection, { enabled: Boolean(String(value.remoteAsrBaseUrl ?? "").trim()) })
        ] }) : null
      ] })
    ] })
  ] });
}

// src/settings-http-scope.ts
var SETTINGS_URL = "/voice-mode/settings";
var RETRY_BASE_MS = 500;
var RETRY_MAX_MS = 1e4;
var REQUEST_TIMEOUT_MS = 8e3;
function createHttpScope(origin = location.origin, fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS) {
  let snap = { status: "loading", value: {} };
  const subs = /* @__PURE__ */ new Set();
  let inFlight = false;
  let writing = 0;
  let writeGen = 0;
  let writeSeq = 0;
  let writeChain = Promise.resolve();
  let pendingReload = false;
  let disposed = false;
  let retryTimer = null;
  let retryDelay = 0;
  const emit = (next) => {
    snap = next;
    for (const fn of [...subs]) {
      try {
        fn();
      } catch (e) {
        console.warn("[dsh-voice-mode] settings scope subscriber failed: " + redactSecrets(e));
      }
    }
  };
  const clearRetry = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };
  const load = async () => {
    if (disposed) return;
    if (inFlight) {
      pendingReload = true;
      return;
    }
    inFlight = true;
    clearRetry();
    const myGen = writeGen;
    try {
      const res = await fetchImpl(origin + SETTINGS_URL, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      retryDelay = 0;
      if (!disposed && writing === 0 && myGen === writeGen) emit({ status: "ready", value: data.value ?? {} });
    } catch {
      if (!disposed && writing === 0 && myGen === writeGen) emit({ status: "unavailable", value: snap.value });
      scheduleRetry();
    } finally {
      inFlight = false;
      if (pendingReload) {
        pendingReload = false;
        if (!disposed && subs.size > 0) void load();
      }
    }
  };
  const scheduleRetry = () => {
    if (disposed || subs.size === 0 || retryTimer !== null) return;
    retryDelay = retryDelay === 0 ? RETRY_BASE_MS : Math.min(retryDelay * 2, RETRY_MAX_MS);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void load();
    }, retryDelay);
  };
  const onFocus = () => {
    if (subs.size > 0) void load();
  };
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("focus", onFocus);
  }
  const scope = {
    getSnapshot: () => snap,
    subscribe(fn) {
      const first = subs.size === 0;
      subs.add(fn);
      if (first) {
        retryDelay = 0;
        void load();
      }
      return () => {
        subs.delete(fn);
        if (subs.size === 0) clearRetry();
      };
    },
    async set(field, value) {
      if (disposed) return false;
      const before = snap;
      const mySeq = ++writeSeq;
      writing++;
      emit({ status: "ready", value: { ...snap.value, [field]: value } });
      const runPost = async () => {
        let ok = false;
        try {
          if (disposed) return false;
          const res = await fetchImpl(origin + SETTINGS_URL, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ [field]: value }),
            signal: AbortSignal.timeout(timeoutMs)
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          if (!disposed && mySeq === writeSeq) emit({ status: "ready", value: data.value ?? before.value });
          ok = true;
        } catch {
          if (!disposed && mySeq === writeSeq) emit(before);
        } finally {
          writing--;
          writeGen++;
        }
        if (!ok && !disposed && writing === 0) await load();
        return ok;
      };
      const p = writeChain.then(runPost, runPost);
      writeChain = p.then(() => void 0, () => void 0);
      return p;
    },
    dispose: () => {
      disposed = true;
      pendingReload = false;
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("focus", onFocus);
      }
      clearRetry();
    }
  };
  return scope;
}

// src/once-hint.ts
var shownInMemory = /* @__PURE__ */ new Set();
function takeOnceHint(key, storage) {
  if (shownInMemory.has(key)) return false;
  shownInMemory.add(key);
  try {
    const store = storage ?? localStorage;
    if (store.getItem(key) === "1") return false;
    store.setItem(key, "1");
  } catch {
  }
  return true;
}

// src/latency-stats.ts
var LATENCY_STAGES = [
  "speechEndToFinal",
  "vadToAsrRequest",
  "remoteAsr",
  "finalToFirstToken",
  "firstTokenToFirstAudio",
  "speechEndToFirstAudio"
];
var LATENCY_TARGETS = {
  speechEndToFinal: 600,
  speechEndToFirstAudio: 1500
};
var LATENCY_WINDOW = 200;
var MAX_STAGE_MS = 12e4;
function percentile(values, p) {
  const xs = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (xs.length === 0) return null;
  const q = Math.min(100, Math.max(0, p)) / 100;
  const pos = (xs.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return xs[lo];
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo);
}
function pct(values) {
  const p50 = percentile(values, 50);
  const p95 = percentile(values, 95);
  return { n: values.length, p50: p50 === null ? null : Math.round(p50), p95: p95 === null ? null : Math.round(p95) };
}
var HINGLISH_WORDS = /* @__PURE__ */ new Set([
  "hai",
  "hain",
  "ho",
  "hoga",
  "hogi",
  "tha",
  "thi",
  "kya",
  "kyaa",
  "kyun",
  "kyon",
  "kaise",
  "kaisa",
  "kahan",
  "kab",
  "kitna",
  "kitne",
  "kitni",
  "kaun",
  "nahi",
  "nahin",
  "nai",
  "mujhe",
  "mujhko",
  "mera",
  "meri",
  "mere",
  "tum",
  "tumhara",
  "aap",
  "aapka",
  "aapki",
  "apna",
  "apni",
  "yeh",
  "ye",
  "woh",
  "wo",
  "vo",
  "isko",
  "usko",
  "iska",
  "uska",
  "karo",
  "karna",
  "karke",
  "kar",
  "kariye",
  "karein",
  "batao",
  "bataiye",
  "bata",
  "dikhao",
  "chahiye",
  "chahie",
  "bhi",
  "aur",
  "lekin",
  "abhi",
  "kal",
  "aaj",
  "accha",
  "acha",
  "achha",
  "theek",
  "thik",
  "haan",
  "bahut",
  "zyada",
  "kuch",
  "sab",
  "mein",
  "mai",
  "hum",
  "humko",
  "hamara",
  "kijiye",
  "dijiye",
  "dekho",
  "samjhao",
  "chalo",
  "jaldi",
  "wala",
  "wali",
  "waale",
  "ka",
  "ki",
  "ke",
  "ko",
  "se",
  "par",
  "pe",
  "liye",
  "raha",
  "rahi",
  "rahe",
  "gaya",
  "gayi",
  "diya",
  "kiya",
  "hua",
  "hui",
  "agar",
  "toh",
  "phir",
  "fir",
  "matlab",
  "yaar",
  "bhai",
  "ji"
]);
var DEVANAGARI = /[\u0900-\u097F]/;
function detectLatencyLang(text) {
  if (!text) return "en";
  const words = text.toLowerCase().match(/[\u0900-\u097F]+|[a-z]+/g) ?? [];
  if (words.length === 0) return "en";
  let dev = 0;
  let hits = 0;
  for (const w of words) {
    if (DEVANAGARI.test(w)) dev++;
    else if (HINGLISH_WORDS.has(w)) hits++;
  }
  if (dev / words.length >= 0.3) return "hi";
  const hindi = dev + hits;
  return hindi >= 2 && hindi / words.length >= 0.25 ? "hi" : "en";
}
function cleanMs(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return void 0;
  if (v < 0 || v > MAX_STAGE_MS) return void 0;
  return Math.round(v);
}
function sanitizeLatencyTurn(input, now) {
  if (!input || typeof input !== "object") return null;
  const o = input;
  const lang2 = o.lang === "hi" ? "hi" : "en";
  const raw = o.stages && typeof o.stages === "object" ? o.stages : {};
  const stages = {};
  let any = false;
  for (const s of LATENCY_STAGES) {
    const v = cleanMs(raw[s]);
    if (v !== void 0) {
      stages[s] = v;
      any = true;
    }
  }
  return any ? { at: now, lang: lang2, stages } : null;
}
function turnFromMarks(m, lang2, now, remoteAsrMs) {
  const d = (a, b) => a === void 0 || b === void 0 ? void 0 : cleanMs(b - a);
  return sanitizeLatencyTurn(
    {
      lang: lang2,
      stages: {
        speechEndToFinal: d(m["utterance-end"], m["final-ready"]),
        vadToAsrRequest: d(m["utterance-end"], m.submitted),
        remoteAsr: remoteAsrMs,
        finalToFirstToken: d(m["final-ready"], m["first-llm-token"]),
        firstTokenToFirstAudio: d(m["first-llm-token"], m["first-audio-played"]),
        speechEndToFirstAudio: d(m["utterance-end"], m["first-audio-played"])
      }
    },
    now
  );
}
var LatencyWindow = class {
  capacity;
  buf = [];
  constructor(capacity = LATENCY_WINDOW) {
    this.capacity = Math.max(1, Math.floor(capacity));
  }
  push(turn) {
    this.buf.push(turn);
    if (this.buf.length > this.capacity) this.buf.splice(0, this.buf.length - this.capacity);
  }
  get size() {
    return this.buf.length;
  }
  turns() {
    return this.buf;
  }
  clear() {
    this.buf = [];
  }
  summary() {
    return summarizeLatency(this.buf, this.capacity);
  }
};
function summarizeLatency(turns, window2 = LATENCY_WINDOW) {
  const byLang = { hi: 0, en: 0 };
  for (const t3 of turns) byLang[t3.lang]++;
  const stages = {};
  for (const s of LATENCY_STAGES) {
    const all = [];
    const hi = [];
    const en2 = [];
    for (const t3 of turns) {
      const v = t3.stages[s];
      if (v === void 0) continue;
      all.push(v);
      (t3.lang === "hi" ? hi : en2).push(v);
    }
    stages[s] = { target: LATENCY_TARGETS[s] ?? null, all: pct(all), hi: pct(hi), en: pct(en2) };
  }
  return { turns: turns.length, window: window2, byLang, stages };
}
function formatLatencyLine(summary, stage, label) {
  const s = summary.stages[stage];
  if (s.all.n === 0 || s.all.p50 === null || s.all.p95 === null) return null;
  const f = (ms2) => `${(ms2 / 1e3).toFixed(2)}s`;
  const tgt = s.target === null ? "" : ` (<${s.target / 1e3}s${s.all.p95 <= s.target ? " ok" : " over"})`;
  return `${label} p50 ${f(s.all.p50)} p95 ${f(s.all.p95)}${tgt}`;
}

// src/pcm-wav.ts
var MAYA_SAMPLE_RATE = 24e3;
var HEADER_BYTES = 44;
function pcm16ToWav(pcm, sampleRate = MAYA_SAMPLE_RATE, channels = 1) {
  const dataLen = pcm.length - pcm.length % 2;
  const out = new Uint8Array(HEADER_BYTES + dataLen);
  const v = new DataView(out.buffer);
  const ascii = (off, s) => {
    for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i);
  };
  ascii(0, "RIFF");
  v.setUint32(4, 36 + dataLen, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  ascii(36, "data");
  v.setUint32(40, dataLen, true);
  out.set(pcm.subarray(0, dataLen), HEADER_BYTES);
  return out;
}
function readPcm16Wav(wav) {
  if (wav.length < HEADER_BYTES) return null;
  const tag = (off) => String.fromCharCode(wav[off], wav[off + 1], wav[off + 2], wav[off + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE" || tag(12) !== "fmt " || tag(36) !== "data") return null;
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  if (v.getUint16(20, true) !== 1 || v.getUint16(34, true) !== 16) return null;
  const dataLen = Math.min(v.getUint32(40, true), wav.length - HEADER_BYTES);
  return { sampleRate: v.getUint32(24, true), channels: v.getUint16(22, true), data: wav.subarray(HEADER_BYTES, HEADER_BYTES + dataLen) };
}
function concatPcm16Wavs(parts) {
  if (parts.length === 0) return null;
  const parsed = parts.map(readPcm16Wav);
  const first = parsed[0];
  if (!first) return null;
  let total = 0;
  for (const p of parsed) {
    if (!p || p.sampleRate !== first.sampleRate || p.channels !== first.channels) return null;
    total += p.data.length;
  }
  const pcm = new Uint8Array(total);
  let off = 0;
  for (const p of parsed) {
    pcm.set(p.data, off);
    off += p.data.length;
  }
  return pcm16ToWav(pcm, first.sampleRate, first.channels);
}
function rawPcmRate(mime) {
  if (typeof mime !== "string") return null;
  const [base, ...params] = mime.toLowerCase().split(";").map((s) => s.trim());
  if (base !== "audio/pcm") return null;
  for (const p of params) {
    const m = /^rate=(\d{4,6})$/.exec(p);
    if (m) return Number(m[1]);
  }
  return MAYA_SAMPLE_RATE;
}

// src/voice-confirm-card.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
function decideOnTrustedClick(e, decide, d) {
  if (!decide || e?.nativeEvent?.isTrusted !== true) return false;
  decide(d);
  return true;
}
function VoiceConfirmCard({
  hold,
  decide
}) {
  const s = {
    risky: t("voiceHoldRisky"),
    long: t("voiceHoldLong"),
    unchecked: t("voiceHoldUnchecked"),
    matched: t("voiceHoldMatched"),
    send: t("voiceHoldSend"),
    edit: t("voiceHoldEdit"),
    cancel: t("voiceHoldCancel"),
    note: t("voiceHoldNote")
  };
  const warn = "var(--dsw-alias-state-warn-primary, #9a6700)";
  const btn2 = {
    padding: "4px 12px",
    borderRadius: 999,
    fontSize: 12,
    cursor: "pointer",
    border: "1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3))",
    background: "transparent",
    color: "var(--dsw-alias-label-primary, #1f2328)",
    flexShrink: 0
  };
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
    "div",
    {
      "data-dshvm": "voice-confirm",
      role: "alertdialog",
      "aria-label": s[hold.reason],
      title: s.note,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 10px",
        borderRadius: 14,
        border: `1px solid color-mix(in srgb, ${warn} 35%, transparent)`,
        background: `color-mix(in srgb, ${warn} 8%, var(--dsw-alias-bg-layer-2, transparent))`,
        animation: "dshvm-fadein 0.15s ease",
        minWidth: 0
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { style: { fontSize: 11.5, fontWeight: 600, color: warn }, children: [
            s[hold.reason],
            hold.matched.length > 0 ? ` \xB7 ${hold.matched.join(", ")}` : ""
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "span",
            {
              title: hold.text,
              style: {
                fontSize: 12.5,
                overflow: "hidden",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                wordBreak: "break-word"
              },
              children: hold.text
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
          "button",
          {
            type: "button",
            "data-dshvm": "voice-confirm-send",
            style: { ...btn2, fontWeight: 600, border: "none", color: "#fff", background: "var(--dsw-alias-state-focus-primary, #2f6feb)" },
            onClick: (e) => decideOnTrustedClick(e, decide, "send"),
            children: s.send
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", "data-dshvm": "voice-confirm-edit", style: btn2, onClick: (e) => decideOnTrustedClick(e, decide, "edit"), children: s.edit }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", "data-dshvm": "voice-confirm-cancel", style: btn2, onClick: (e) => decideOnTrustedClick(e, decide, "cancel"), children: s.cancel })
      ]
    }
  );
}

// src/call-ui.tsx
var import_react8 = require("react");
var import_jsx_runtime8 = require("react/jsx-runtime");
var PALETTE = {
  listening: ["#4f7cff", "#8fb6ff", "#b9a4ff"],
  hearing: ["#1f8fff", "#5fe0d0", "#8fd3ff"],
  thinking: ["#7a5cff", "#c27dff", "#5f8cff"],
  speaking: ["#ff7a2f", "#ffb36b", "#ff5f8f"],
  loading: ["#8b949e", "#b1bac4", "#6e7681"],
  muted: ["#6e7681", "#8b949e", "#57606a"],
  error: ["#f0483e", "#ff9b8f", "#d1242f"]
};
var prefersReducedMotion = () => {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
};
var STYLE_ID = "dshvm-call-ui-style";
var CALL_CSS = `
@keyframes dshvm-call-in { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
@keyframes dshvm-call-fade { from { opacity: 0 } to { opacity: 1 } }
.dshvm-call-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex-shrink: 0;
  border: none; border-radius: 999px; background: transparent; color: inherit; cursor: pointer; padding: 0;
  transition: background-color .15s ease, transform .15s ease; }
.dshvm-call-btn:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
.dshvm-call-btn:active { transform: scale(.94); }
.dshvm-call-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-focus-primary, #4f7cff); outline-offset: 1px; }
.dshvm-call-btn[aria-pressed="true"] { background: color-mix(in srgb, currentColor 20%, transparent); }
.dshvm-call-btn.dshvm-call-end { color: #ff5a4e; }
.dshvm-call-btn.dshvm-call-end:hover { background: color-mix(in srgb, #ff5a4e 18%, transparent); }
.dshvm-call-menu-item { display: block; width: 100%; text-align: left; border: none; background: transparent; color: inherit;
  padding: 7px 12px; border-radius: 8px; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
.dshvm-call-menu-item:hover, .dshvm-call-menu-item:focus-visible { background: color-mix(in srgb, currentColor 12%, transparent); outline: none; }
@media (prefers-reduced-motion: reduce) { .dshvm-call-btn { transition: none } }
`;
function useCallStyles() {
  (0, import_react8.useEffect)(() => {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = CALL_CSS;
    document.head.appendChild(el);
  }, []);
}
function VoiceOrb({ state, mic, bot, size, onClick, label }) {
  useCallStyles();
  const canvasRef = (0, import_react8.useRef)(null);
  const live = (0, import_react8.useRef)({ state, mic, bot });
  live.current = { state, mic, bot };
  (0, import_react8.useEffect)(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const reduced = prefersReducedMotion();
    let level = 0;
    let raf = 0;
    const start = performance.now();
    const draw = (now) => {
      const { state: st, mic: m, bot: b } = live.current;
      const target = st === "speaking" ? b : st === "hearing" || st === "listening" ? m : st === "thinking" ? 0.18 : 0.05;
      level += (Math.min(1, Math.max(0, target)) - level) * 0.18;
      const time = reduced ? 0 : (now - start) / 1e3;
      const [c1, c2, c3] = PALETTE[st];
      const cx = size / 2;
      const cy = size / 2;
      const base = size * 0.3;
      const breath = st === "muted" || st === "loading" ? 0.02 : 0.035;
      const r = base * (1 + 0.32 * level + breath * Math.sin(time * 1.6));
      ctx.clearRect(0, 0, size, size);
      const glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.65);
      glow.addColorStop(0, `${c1}55`);
      glow.addColorStop(1, `${c1}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
      ctx.fill();
      const spin = st === "thinking" ? 1.4 : 0.45;
      const amp = r * (0.035 + 0.16 * level);
      const steps = 72;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = i / steps * Math.PI * 2;
        const wob = Math.sin(a * 3 + time * 2.1) * 0.55 + Math.sin(a * 5 - time * 1.7) * 0.3 + Math.sin(a * 2 + time * 0.9) * 0.15;
        const rr = r + amp * wob;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const ang = time * spin;
      const fill = ctx.createLinearGradient(
        cx + Math.cos(ang) * r,
        cy + Math.sin(ang) * r,
        cx - Math.cos(ang) * r,
        cy - Math.sin(ang) * r
      );
      fill.addColorStop(0, c1);
      fill.addColorStop(0.55, c2);
      fill.addColorStop(1, c3);
      ctx.fillStyle = fill;
      ctx.fill();
      const hl = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 0, cx - r * 0.35, cy - r * 0.4, r * 0.9);
      hl.addColorStop(0, "rgba(255,255,255,0.55)");
      hl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = hl;
      ctx.fill();
      if (st === "muted") {
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = Math.max(1.5, size * 0.035);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.45, cy + r * 0.45);
        ctx.lineTo(cx + r * 0.45, cy - r * 0.45);
        ctx.stroke();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { style: { position: "relative", display: "inline-flex", width: size, height: size, flexShrink: 0 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("canvas", { "aria-hidden": "true", ref: canvasRef, style: { width: size, height: size, pointerEvents: "none" } }),
    onClick && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
      "button",
      {
        type: "button",
        "aria-label": label,
        title: label,
        onClick,
        className: "dshvm-call-btn",
        style: { position: "absolute", inset: 0, width: size, height: size, background: "transparent" }
      }
    )
  ] });
}
var ICON = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" };
function SpeakerIcon({ muted }) {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("svg", { "aria-hidden": "true", ...ICON, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M4 9.5h3.2L12 5.5v13l-4.8-4H4z" }),
    muted ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M16 9.5l5 5M21 9.5l-5 5" }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M15.5 9a4.2 4.2 0 0 1 0 6" }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M18.2 6.5a8 8 0 0 1 0 11" })
    ] })
  ] });
}
function MicIcon({ muted }) {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("svg", { "aria-hidden": "true", ...ICON, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("rect", { x: "9", y: "3", width: "6", height: "11", rx: "3" }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" }),
    muted && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M4 4l16 16" })
  ] });
}
function EndIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("svg", { "aria-hidden": "true", ...ICON, strokeWidth: 2, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M3 13.2c5-4.3 13-4.3 18 0l-1.8 2.6-3.4-1.1-.4-2.4a11 11 0 0 0-6.8 0l-.4 2.4-3.4 1.1z", fill: "currentColor", stroke: "none" }) });
}
function MoreIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("svg", { "aria-hidden": "true", ...ICON, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("circle", { cx: "6", cy: "12", r: "1.2", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("circle", { cx: "12", cy: "12", r: "1.2", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("circle", { cx: "18", cy: "12", r: "1.2", fill: "currentColor" })
  ] });
}
function CollapseIcon() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("svg", { "aria-hidden": "true", ...ICON, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("path", { d: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" }) });
}
function CallControls({ speakerMuted, micMuted, onToggleSpeaker, onToggleMic, onEnd, menu, large }) {
  useCallStyles();
  const [open, setOpen] = (0, import_react8.useState)(false);
  const wrapRef = (0, import_react8.useRef)(null);
  (0, import_react8.useEffect)(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const btnStyle = large ? { width: 44, height: 44 } : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
    "div",
    {
      ref: wrapRef,
      role: "group",
      "aria-label": t("callActions"),
      style: {
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: 2,
        padding: 4,
        borderRadius: 999,
        flexShrink: 0,
        color: "#e6edf3",
        background: "rgba(22, 27, 34, 0.92)",
        boxShadow: "0 6px 20px rgba(0,0,0,0.22), inset 0 0 0 1px rgba(255,255,255,0.08)",
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          "button",
          {
            type: "button",
            className: "dshvm-call-btn",
            style: btnStyle,
            "aria-pressed": speakerMuted,
            "aria-label": speakerMuted ? t("callUnmuteSpeaker") : t("callMuteSpeaker"),
            title: speakerMuted ? t("callUnmuteSpeaker") : t("callMuteSpeaker"),
            onClick: onToggleSpeaker,
            children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(SpeakerIcon, { muted: speakerMuted })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          "button",
          {
            type: "button",
            className: "dshvm-call-btn",
            style: btnStyle,
            "aria-pressed": micMuted,
            "aria-label": micMuted ? t("callUnmuteMic") : t("callMuteMic"),
            title: micMuted ? t("callUnmuteMic") : t("callMuteMic"),
            onClick: onToggleMic,
            children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(MicIcon, { muted: micMuted })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          "button",
          {
            type: "button",
            className: "dshvm-call-btn dshvm-call-end",
            style: btnStyle,
            "aria-label": t("callEnd"),
            title: t("callEnd"),
            onClick: onEnd,
            children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(EndIcon, {})
          }
        ),
        menu.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          "button",
          {
            type: "button",
            className: "dshvm-call-btn",
            style: btnStyle,
            "aria-label": t("callMore"),
            title: t("callMore"),
            "aria-haspopup": "menu",
            "aria-expanded": open,
            onClick: () => setOpen((v) => !v),
            children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(MoreIcon, {})
          }
        ),
        open && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          "div",
          {
            role: "menu",
            style: {
              position: "absolute",
              right: 0,
              bottom: "calc(100% + 8px)",
              minWidth: 180,
              padding: 4,
              borderRadius: 12,
              color: "#e6edf3",
              background: "rgba(22, 27, 34, 0.97)",
              boxShadow: "0 10px 30px rgba(0,0,0,0.3), inset 0 0 0 1px rgba(255,255,255,0.08)",
              zIndex: 20,
              animation: "dshvm-call-in .14s ease"
            },
            children: menu.map((item) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
              "button",
              {
                type: "button",
                role: "menuitem",
                className: "dshvm-call-menu-item",
                onClick: () => {
                  setOpen(false);
                  item.onSelect();
                },
                children: item.label
              },
              item.label
            ))
          }
        )
      ]
    }
  );
}
function CallExpanded({ orb, caption, subcaption, elapsed, serverLabel, controls, onCollapse }) {
  useCallStyles();
  (0, import_react8.useEffect)(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onCollapse();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCollapse]);
  const size = typeof window !== "undefined" ? Math.round(Math.min(280, window.innerWidth * 0.6, window.innerHeight * 0.38)) : 240;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
    "div",
    {
      role: "dialog",
      "aria-modal": "true",
      "aria-label": t("callExpand"),
      style: {
        position: "fixed",
        inset: 0,
        zIndex: 2147483e3,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "max(20px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom))",
        color: "#e6edf3",
        background: "radial-gradient(120% 90% at 50% 38%, #1b2233 0%, #0d1117 62%, #070a0f 100%)",
        animation: "dshvm-call-fade .2s ease",
        fontFamily: "system-ui, sans-serif"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { style: { width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { style: { fontSize: 12.5, opacity: 0.7, fontVariantNumeric: "tabular-nums" }, children: [
            serverLabel,
            " \xB7 ",
            elapsed
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: "dshvm-call-btn", "aria-label": t("callCollapse"), title: t("callCollapse"), onClick: onCollapse, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(CollapseIcon, {}) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 22, maxWidth: 720, width: "100%" }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(VoiceOrb, { ...orb, size }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
            "div",
            {
              "aria-live": "polite",
              style: { minHeight: 56, fontSize: "clamp(17px, 2.4vw, 22px)", lineHeight: 1.45, textAlign: "center", fontWeight: 450 },
              children: caption
            }
          ),
          subcaption && /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { style: { fontSize: 14, lineHeight: 1.4, opacity: 0.62, textAlign: "center", maxWidth: 640 }, children: subcaption })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(CallControls, { ...controls, large: true })
      ]
    }
  );
}

// src/ws-protocol.ts
var WS_PROTOCOL_VERSION = 1;
var WS_KIND_ASR = 1;
var WS_UP_HEADER = 12;
var WS_MAX_QUERY = 512;
var WS_MAX_MESSAGE = 2 * 1024 * 1024 + WS_UP_HEADER + WS_MAX_QUERY + 2;
var WS_PING_MS = 3e3;
var WS_DEAD_MS = 9e3;
var WS_OPEN_TIMEOUT_MS = 2e3;
var WS_FLAP_LIMIT = 3;
var WS_FLAP_WINDOW_MS = 6e4;
var WS_RING_MAX_BYTES = 4 * 1024 * 1024;
var enc = new TextEncoder();
var dec = new TextDecoder();
function f32ToInt16(f) {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const v = f[i];
    if (!(v === v)) continue;
    const c = v >= 1 ? 1 : v <= -1 ? -1 : v;
    out[i] = c < 0 ? Math.round(c * 32768) : Math.round(c * 32767);
  }
  return out;
}
function epochOfQuery(query) {
  const m = /(?:^|&)epoch=(\d{1,10})(?:&|$)/.exec(query);
  const n = m ? Number(m[1]) : 0;
  return Number.isInteger(n) && n >= 0 && n <= 4294967295 ? n : 0;
}
function encodeUplink(r) {
  const q = enc.encode(r.query);
  if (q.length > WS_MAX_QUERY) throw new Error("query too long");
  let pcmAt = WS_UP_HEADER + q.length;
  if (pcmAt % 2 !== 0) pcmAt++;
  const buf = new ArrayBuffer(pcmAt + r.pcm.length * 2);
  const dv = new DataView(buf);
  dv.setUint8(0, WS_PROTOCOL_VERSION);
  dv.setUint8(1, WS_KIND_ASR);
  dv.setUint32(2, r.reqId >>> 0, true);
  dv.setUint32(6, r.epoch >>> 0, true);
  dv.setUint16(10, q.length, true);
  new Uint8Array(buf, WS_UP_HEADER, q.length).set(q);
  for (let i = 0; i < r.pcm.length; i++) dv.setInt16(pcmAt + i * 2, r.pcm[i], true);
  return buf;
}
function fields(text, n) {
  const out = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const nl = text.indexOf("\n", at);
    if (nl < 0) return null;
    out.push(text.slice(at, nl));
    at = nl + 1;
  }
  out.push(text.slice(at));
  return out;
}
var isUint = (s) => /^\d{1,15}$/.test(s);
function decodeDownlink(text) {
  const kind = text.slice(0, 2);
  if (kind === "e\n") {
    const f = fields(text.slice(2), 2);
    if (!f || !isUint(f[0]) || !f[1]) return null;
    return { kind: "event", seq: Number(f[0]), event: f[1], data: f[2] };
  }
  if (kind === "r\n") {
    const f = fields(text.slice(2), 2);
    if (!f || !isUint(f[0]) || !isUint(f[1])) return null;
    return { kind: "reply", reqId: Number(f[0]), status: Number(f[1]), body: f[2] };
  }
  if (kind === "h\n") {
    try {
      const h = JSON.parse(text.slice(2));
      if (typeof h.connId !== "string") return null;
      return {
        kind: "hello",
        connId: h.connId,
        resumed: h.resumed === true,
        replayed: typeof h.replayed === "number" ? h.replayed : 0,
        lastSeq: typeof h.lastSeq === "number" ? h.lastSeq : 0
      };
    } catch {
      return null;
    }
  }
  if (kind === "p\n") return { kind: "pong", echo: text.slice(2) };
  if (kind === "x\n") {
    const f = fields(text.slice(2), 1);
    if (!f || !isUint(f[0])) return null;
    return { kind: "refused", status: Number(f[0]), body: f[1] };
  }
  return null;
}

// src/ws-transport-client.ts
var WS_ERROR_DELAY_MS = 2e3;
var unrefTimer = (t3) => {
  ;
  t3?.unref?.();
};
var RECONNECT_STEPS_MS = [0, 250, 750, 1500, 3e3];
var newWsTransportState = () => ({ httpOnly: false, flaps: [] });
function wsUrlFromHttp(base) {
  return base.replace(/^http(s?):/i, (_m, s) => `ws${s}:`).replace(/\/+$/, "") + "/ws";
}
var WsVoiceStream = class {
  CONNECTING = 0;
  OPEN = 1;
  CLOSED = 2;
  opts;
  listeners = /* @__PURE__ */ new Map();
  ws = null;
  es = null;
  closed = false;
  hello = false;
  everConnected = false;
  connId = null;
  lastSeq = 0;
  lastRx = 0;
  lastPingAt = 0;
  errorFired = false;
  attempt = 0;
  reqId = 0;
  pending = /* @__PURE__ */ new Map();
  openTimer = null;
  retryTimer = null;
  errorTimer = null;
  pingTimer = null;
  stats = { mode: "ws", connects: 0, resumes: 0, fresh: 0, drops: 0, replayed: 0, wsRequests: 0, httpRequests: 0 };
  t;
  constructor(opts) {
    this.opts = opts;
    this.t = {
      pingMs: WS_PING_MS,
      deadMs: WS_DEAD_MS,
      openTimeoutMs: WS_OPEN_TIMEOUT_MS,
      errorDelayMs: WS_ERROR_DELAY_MS,
      reconnectStepsMs: RECONNECT_STEPS_MS,
      ...opts.timing
    };
    if (opts.state.httpOnly) this.startHttp();
    else this.openSocket(false);
  }
  get readyState() {
    if (this.closed) return this.CLOSED;
    if (this.es) return this.es.readyState;
    return this.hello ? this.OPEN : this.CONNECTING;
  }
  /** 'ws' while the socket carries the stream; 'http' after the fallback. */
  get mode() {
    return this.es ? "http" : "ws";
  }
  addEventListener(type, fn) {
    let set2 = this.listeners.get(type);
    if (!set2) {
      set2 = /* @__PURE__ */ new Set();
      this.listeners.set(type, set2);
    }
    set2.add(fn);
    this.es?.addEventListener(type, fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
    this.es?.removeEventListener(type, fn);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();
    this.failPending("stream closed");
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      try {
        ws.close(1e3, "bye");
      } catch {
      }
    }
    this.es?.close();
  }
  /** fetch-compatible /asr uplink: over the socket when it is up, else plain HTTP. */
  request = (input, init) => {
    const ws = this.ws;
    const doFetch = this.opts.fetchImpl ?? fetch;
    if (this.closed || this.es || !ws || !this.hello || ws.readyState !== 1) {
      this.stats.httpRequests++;
      return doFetch(input, init);
    }
    const url = String(input instanceof Request ? input.url : input);
    const qAt = url.indexOf("?");
    const query = qAt >= 0 ? url.slice(qAt + 1) : "";
    const signal = init?.signal ?? void 0;
    if (signal?.aborted) return Promise.reject(signal.reason);
    let pcm;
    const body = init?.body;
    if (body === void 0 || body === null) pcm = new Int16Array(0);
    else if (body instanceof ArrayBuffer) pcm = f32ToInt16(new Float32Array(body));
    else if (ArrayBuffer.isView(body)) pcm = f32ToInt16(new Float32Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)));
    else {
      this.stats.httpRequests++;
      return doFetch(input, init);
    }
    let msg;
    const id = this.reqId = this.reqId + 1 >>> 0 || 1;
    try {
      msg = encodeUplink({ reqId: id, epoch: epochOfQuery(query), query, pcm });
    } catch {
      this.stats.httpRequests++;
      return doFetch(input, init);
    }
    this.stats.wsRequests++;
    return new Promise((resolve2, reject) => {
      const onAbort = () => {
        this.pending.delete(id);
        reject(signal?.reason);
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.pending.set(id, { resolve: resolve2, reject, cleanup: () => signal?.removeEventListener("abort", onAbort) });
      try {
        ws.send(msg);
      } catch (e) {
        this.pending.get(id)?.cleanup();
        this.pending.delete(id);
        reject(new TypeError(`websocket send failed: ${String(e)}`));
      }
    });
  };
  // ------------------------------------------------------------------ internals
  dispatch(type, data = "") {
    const set2 = this.listeners.get(type);
    if (!set2) return;
    for (const fn of [...set2]) {
      try {
        fn({ type, data });
      } catch {
      }
    }
  }
  emitStats() {
    this.stats.mode = this.mode;
    try {
      this.opts.onStats?.({ ...this.stats });
    } catch {
    }
  }
  clearTimers() {
    for (const t3 of [this.openTimer, this.retryTimer, this.errorTimer]) if (t3) clearTimeout(t3);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.openTimer = this.retryTimer = this.errorTimer = null;
    this.pingTimer = null;
  }
  failPending(why) {
    for (const [id, p] of this.pending) {
      p.cleanup();
      p.reject(new TypeError(`voice websocket: ${why}`));
      this.pending.delete(id);
    }
  }
  openSocket(resume) {
    if (this.closed || this.es) return;
    const params = new URLSearchParams({ tabId: this.opts.tabId });
    if (resume && this.connId) {
      params.set("resume", this.connId);
      params.set("last", String(this.lastSeq));
    }
    const url = `${wsUrlFromHttp(this.opts.base)}?${params.toString()}`;
    let ws;
    try {
      ws = (this.opts.makeWebSocket ?? ((u) => new WebSocket(u)))(url);
    } catch {
      this.onSocketGone(null, "construct");
      return;
    }
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    this.hello = false;
    this.stats.connects++;
    this.openTimer = setTimeout(() => {
      this.openTimer = null;
      if (this.ws === ws && !this.hello) {
        ws.onclose = null;
        try {
          ws.close(4002, "open timeout");
        } catch {
        }
        this.onSocketGone(ws, "open-timeout");
      }
    }, this.t.openTimeoutMs);
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.lastRx = Date.now();
      if (typeof ev.data !== "string") return;
      this.onFrame(ws, ev.data);
    };
    ws.onclose = () => {
      if (this.ws === ws) this.onSocketGone(ws, "close");
    };
    ws.onerror = () => {
    };
  }
  onFrame(ws, text) {
    const m = decodeDownlink(text);
    if (!m) return;
    if (m.kind === "hello") {
      if (this.openTimer) clearTimeout(this.openTimer);
      this.openTimer = null;
      this.hello = true;
      this.attempt = 0;
      if (this.errorTimer) clearTimeout(this.errorTimer);
      this.errorTimer = null;
      this.lastRx = Date.now();
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.heartbeat(ws), Math.min(this.t.pingMs, Math.max(50, Math.floor(this.t.deadMs / 3))));
      unrefTimer(this.pingTimer);
      if (m.resumed && m.connId === this.connId) {
        this.stats.resumes++;
        this.stats.replayed += m.replayed;
      } else {
        this.connId = m.connId;
        this.lastSeq = 0;
        this.stats.fresh++;
        this.errorFired = false;
        this.dispatch("open");
      }
      this.everConnected = true;
      this.emitStats();
      return;
    }
    if (m.kind === "event") {
      if (m.seq <= this.lastSeq) return;
      this.lastSeq = m.seq;
      this.dispatch(m.event, m.data);
      return;
    }
    if (m.kind === "reply") {
      const p = this.pending.get(m.reqId);
      if (!p) return;
      this.pending.delete(m.reqId);
      p.cleanup();
      if (m.status < 200 || m.status > 599) {
        p.reject(new TypeError("voice websocket: request dropped by host"));
        return;
      }
      p.resolve(new Response(m.body.length > 0 ? m.body : null, { status: m.status, headers: { "content-type": "application/json" } }));
      return;
    }
    if (m.kind === "refused") {
      this.closed = true;
      this.clearTimers();
      this.failPending("refused");
      this.dispatch("error");
      return;
    }
  }
  heartbeat(ws) {
    if (this.ws !== ws) return;
    if (Date.now() - this.lastRx > this.t.deadMs) {
      ws.onclose = null;
      try {
        ws.close(4001, "dead");
      } catch {
      }
      this.onSocketGone(ws, "dead");
      return;
    }
    if (Date.now() - this.lastPingAt >= this.t.pingMs - 50) {
      this.lastPingAt = Date.now();
      try {
        ws.send(`p ${this.lastPingAt}`);
      } catch {
      }
    }
  }
  onSocketGone(ws, why) {
    if (ws && this.ws !== ws) return;
    this.ws = null;
    const hadHello = this.hello;
    this.hello = false;
    if (this.openTimer) clearTimeout(this.openTimer);
    this.openTimer = null;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.failPending(why);
    if (this.closed) return;
    if (!this.everConnected) {
      this.fallback(`ws-${why}`);
      return;
    }
    const now = Date.now();
    if (hadHello) {
      this.stats.drops++;
      this.opts.state.flaps = this.opts.state.flaps.filter((t3) => now - t3 < WS_FLAP_WINDOW_MS);
      this.opts.state.flaps.push(now);
      if (this.opts.state.flaps.length >= WS_FLAP_LIMIT) {
        this.fallback("ws-flapping");
        return;
      }
    }
    if (!this.errorFired && !this.errorTimer) {
      this.errorTimer = setTimeout(() => {
        this.errorTimer = null;
        if (this.closed || this.hello) return;
        this.errorFired = true;
        this.connId = null;
        this.dispatch("error");
      }, this.t.errorDelayMs);
    }
    const steps = this.t.reconnectStepsMs;
    const delay = steps[Math.min(this.attempt, steps.length - 1)];
    this.attempt++;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.openSocket(!this.errorFired && this.connId !== null);
    }, delay);
    this.emitStats();
  }
  fallback(reason) {
    this.opts.state.httpOnly = true;
    this.opts.state.reason = reason;
    this.clearTimers();
    this.failPending("fallback");
    try {
      this.opts.onFallback?.(reason);
    } catch {
    }
    this.startHttp();
  }
  startHttp() {
    if (this.closed || this.es) return;
    const url = `${this.opts.base.replace(/\/+$/, "")}/stream?tabId=${encodeURIComponent(this.opts.tabId)}`;
    const es = (this.opts.makeEventSource ?? ((u) => new EventSource(u)))(url);
    this.es = es;
    for (const [type, set2] of this.listeners) for (const fn of set2) es.addEventListener(type, fn);
    this.emitStats();
  }
};

// src/mobile-ptt.tsx
var import_react9 = require("react");
var import_jsx_runtime9 = require("react/jsx-runtime");
var SIZE = 56;
function PushToTalkPad({ holding, onBegin, onSend, onCancel }) {
  const stateRef = (0, import_react9.useRef)(pttInitial());
  const keyRef = (0, import_react9.useRef)(false);
  const elRef = (0, import_react9.useRef)(null);
  const cbRef = (0, import_react9.useRef)({ onBegin, onSend, onCancel });
  cbRef.current = { onBegin, onSend, onCancel };
  const act = (a) => {
    if (a === "begin") cbRef.current.onBegin();
    else if (a === "send") cbRef.current.onSend();
    else if (a === "cancel") cbRef.current.onCancel();
  };
  (0, import_react9.useEffect)(
    () => () => {
      if (stateRef.current.pointerId !== null || keyRef.current) {
        stateRef.current.pointerId = null;
        keyRef.current = false;
        cbRef.current.onCancel();
      }
    },
    []
  );
  (0, import_react9.useEffect)(() => {
    const el = elRef.current;
    if (!el) return;
    const onTouchStart = (ev) => {
      if (ev.cancelable) ev.preventDefault();
    };
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => el.removeEventListener("touchstart", onTouchStart);
  }, []);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
    "button",
    {
      ref: elRef,
      type: "button",
      "data-dshvm": "ptt",
      "data-holding": holding ? "true" : "false",
      "aria-label": t("pttAria"),
      "aria-pressed": holding,
      title: t("pttAria"),
      onPointerDown: (e) => {
        const a = pttDown(stateRef.current, { pointerId: e.pointerId, clientY: e.clientY, button: e.button, isPrimary: e.isPrimary }, Date.now());
        if (a === "begin") {
          ;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          e.preventDefault();
        }
        act(a);
      },
      onPointerMove: (e) => act(pttMove(stateRef.current, { pointerId: e.pointerId, clientY: e.clientY })),
      onPointerUp: (e) => act(pttUp(stateRef.current, { pointerId: e.pointerId }, Date.now())),
      onPointerCancel: () => act(pttCancel(stateRef.current)),
      onLostPointerCapture: () => act(pttCancel(stateRef.current)),
      onContextMenu: (e) => e.preventDefault(),
      onKeyDown: (e) => {
        if (e.key !== " " && e.key !== "Enter" || e.repeat) return;
        e.preventDefault();
        if (keyRef.current || stateRef.current.pointerId !== null) return;
        keyRef.current = true;
        stateRef.current.startAt = Date.now();
        cbRef.current.onBegin();
      },
      onKeyUp: (e) => {
        if (e.key !== " " && e.key !== "Enter" || !keyRef.current) return;
        e.preventDefault();
        keyRef.current = false;
        if (Date.now() - stateRef.current.startAt >= 250) cbRef.current.onSend();
        else cbRef.current.onCancel();
      },
      onBlur: () => {
        if (!keyRef.current) return;
        keyRef.current = false;
        cbRef.current.onCancel();
      },
      style: {
        position: "fixed",
        right: "max(16px, env(safe-area-inset-right))",
        bottom: "calc(120px + env(safe-area-inset-bottom))",
        width: SIZE,
        height: SIZE,
        borderRadius: "50%",
        border: "none",
        zIndex: 2147483e3,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 0,
        fontSize: 11,
        fontWeight: 600,
        color: "#fff",
        background: holding ? "var(--dsw-alias-state-error-primary, #d93025)" : "var(--dsw-alias-brand-primary, #1a73e8)",
        boxShadow: holding ? "0 0 0 4px rgba(217,48,37,0.22)" : "0 3px 10px rgba(0,0,0,0.22)",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        WebkitTapHighlightColor: "transparent",
        cursor: "pointer"
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("svg", { viewBox: "0 0 24 24", width: 22, height: 22, "aria-hidden": "true", children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("path", { fill: "currentColor", d: "M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z" }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            "path",
            {
              fill: "currentColor",
              d: "M17.3 11a.9.9 0 0 0-1.8 0 3.5 3.5 0 0 1-7 0 .9.9 0 0 0-1.8 0 5.3 5.3 0 0 0 4.4 5.2v1.9h-1.7a.9.9 0 0 0 0 1.8h5.2a.9.9 0 0 0 0-1.8h-1.7v-1.9A5.3 5.3 0 0 0 17.3 11Z"
            }
          )
        ] }),
        holding && // Slim hint above the button, only while holding.
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
          "span",
          {
            "aria-hidden": "true",
            style: {
              position: "absolute",
              bottom: "calc(100% + 8px)",
              right: 0,
              whiteSpace: "nowrap",
              padding: "3px 10px",
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 500,
              color: "#fff",
              background: "rgba(22, 27, 34, 0.9)",
              pointerEvents: "none"
            },
            children: [
              t("releaseToSend"),
              " \xB7 ",
              t("pttCancelHint")
            ]
          }
        )
      ]
    }
  );
}

// src/client.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
var isSpeechTrueCount = 0;
var interruptFirstAt = 0;
var isSpeechFalseRun = 0;
var lastReenterAt = 0;
var MAX_STASHED_DRAFTS = 16;
var stashedSessionDrafts = /* @__PURE__ */ new Map();
function stashSessionDraft(sessionId, text) {
  const clean2 = text.trim();
  if (!sessionId || !clean2) return;
  const prev = stashedSessionDrafts.get(sessionId) ?? "";
  stashedSessionDrafts.delete(sessionId);
  stashedSessionDrafts.set(sessionId, composeDraft(prev, "", clean2));
  while (stashedSessionDrafts.size > MAX_STASHED_DRAFTS) {
    const oldest = stashedSessionDrafts.keys().next().value;
    if (oldest === void 0) break;
    stashedSessionDrafts.delete(oldest);
  }
}
function takeStashedSessionDraft(sessionId) {
  const saved = stashedSessionDrafts.get(sessionId);
  if (saved === void 0) return null;
  stashedSessionDrafts.delete(sessionId);
  return saved;
}
var INT_CONFIRM_FRAMES = { 0: 3, 1: 2, 2: 1 };
var presetVoiceCache = null;
async function fetchPresetVoice(presetId) {
  if (!presetVoiceCache) {
    try {
      const res = await fetch(`${BASE_PATH6}/presets`);
      if (!res.ok) return null;
      const data = await res.json();
      const next = {};
      for (const [id, p] of Object.entries(data.presets ?? {})) {
        if (typeof p?.voice === "string") next[id] = p.voice;
      }
      presetVoiceCache = next;
    } catch {
      return null;
    }
  }
  return presetVoiceCache[presetId] ?? null;
}
var inject = ["slots", "sessions"];
var TELEMETRY_VIEW = [
  { stage: "utterance-end", key: "telUtteranceEnd" },
  { stage: "endpoint-fired", key: "telEndpoint" },
  { stage: "submitted", key: "telSubmitted" },
  { stage: "final-ready", key: "telFinalReady" },
  { stage: "first-llm-token", key: "telFirstTokenLabel" },
  { stage: "first-sentence-text", key: "telFirstSentence" },
  { stage: "first-tts-chunk", key: "telFirstChunk" },
  { stage: "first-audio-played", key: "telFirstPlayed" }
];
function telemetryDeltas(tel) {
  const out = [];
  let prev;
  for (const { stage } of TELEMETRY_VIEW) {
    const at = tel[stage];
    if (typeof at !== "number") {
      prev = void 0;
      continue;
    }
    if (prev !== void 0) out.push(`${stage}=${Math.round(at - prev)}ms`);
    prev = at;
  }
  return out;
}
function latencyLines(s, full = false) {
  const out = [];
  const head2 = formatLatencyLine(s, "speechEndToFinal", t("telLatFinal"));
  const audio = formatLatencyLine(s, "speechEndToFirstAudio", t("telLatFirstAudio"));
  if (head2) out.push(head2);
  if (audio) out.push(audio);
  if (!full) return out;
  out.unshift(`latency turns=${s.turns} hi=${s.byLang.hi} en=${s.byLang.en} (last ${s.window})`);
  for (const [stage, v] of Object.entries(s.stages)) {
    if (v.all.n === 0) continue;
    const g = (p) => `${p.n}:${p.p50 ?? "-"}/${p.p95 ?? "-"}`;
    out.push(`latency ${stage} p50/p95 ms all=${g(v.all)} hi=${g(v.hi)} en=${g(v.en)}`);
  }
  return out;
}
var BUILD_TAG = (() => {
  const v = globalThis.__DSHVM_BUILD_TAG__;
  return typeof v === "string" && v ? v : "unknown";
})();
var TELEMETRY_FLAG = "dsh-voice-mode.telemetry";
var CAPTIONS_HIDDEN_KEY = "dshvm-captions-hidden";
var readCaptionsHidden = () => {
  try {
    return localStorage.getItem(CAPTIONS_HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
};
var telemetryEnabled = (() => {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(TELEMETRY_FLAG) === "1";
  } catch {
    return false;
  }
})();
console.log("[dsh-voice] build=" + BUILD_TAG);
var debugLog = (event, fields2 = {}) => {
  if (!telemetryEnabled) return;
  const out = {};
  for (const [k, v] of Object.entries(fields2)) {
    out[k] = typeof v === "number" && !Number.isInteger(v) ? Number(v.toFixed(4)) : v;
  }
  console.log("[dsh-voice]", event, JSON.stringify(out));
};
var tk = (key) => t(key);
var beepCtx = null;
function playToolBeep() {
  try {
    if (!beepCtx) beepCtx = new AudioContext();
    void beepCtx.resume?.();
    const ctx = beepCtx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1e-3, ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch {
  }
}
var exitModeExternal = null;
var SAMPLE_RATE_16K = 16e3;
var ECHO_DELAY_MS = 0;
var AUTO_SEND_EXTRA_MS = 1200;
var ECHO_TAIL_MS = 400;
var TOGGLE_TIMEOUT_MS = 8e3;
var WAVE_BARS = 14;
var BASE_PATH6 = "/voice-mode";
function displaySettings(c) {
  return {
    readAloud: c.readAloud === "always" || c.readAloud === "off" ? c.readAloud : "voice",
    showCaptions: c.showCaptions !== false,
    showStatusBar: c.showStatusBar !== false
  };
}
var STOP_READING_LINE = Number.MAX_SAFE_INTEGER;
var REPLAY_HISTORY_MAX = 12;
var REPLAY_HISTORY_BYTES_MAX = 4 * 1024 * 1024;
var REPLAY_SEQ_BASE = 1e9;
function getTabId(fresh = false) {
  const KEY = "dshvm-tabId";
  const make = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  try {
    let id = fresh ? null : sessionStorage.getItem(KEY);
    if (!id) {
      id = make();
      sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return make();
  }
}
var TAB_ID = getTabId();
var BUS_GEN_KEY = "__dshvmBusGen";
var focusOwnerSeq = 0;
var settingsScopeInvalidate = null;
function parseShortcut(s) {
  const parts = (s || "").split("+");
  const mods = { ctrl: false, shift: false, alt: false, meta: false };
  let key = "";
  for (const raw of parts) {
    const t3 = raw.trim().toLowerCase();
    if (t3 === "ctrl" || t3 === "control") mods.ctrl = true;
    else if (t3 === "shift") mods.shift = true;
    else if (t3 === "alt" || t3 === "option") mods.alt = true;
    else if (t3 === "meta" || t3 === "cmd" || t3 === "command") mods.meta = true;
    else if (t3.length === 1 && /^[a-z0-9]$/.test(t3)) {
      if (key) return null;
      key = t3;
    } else if (t3 === "enter" || t3 === "space" || t3 === "tab") {
      if (key) return null;
      key = t3;
    } else return null;
  }
  if (!key) return null;
  if (!mods.ctrl && !mods.shift && !mods.alt && !mods.meta) return null;
  return { ...mods, key };
}
var AUTO_RESUME_HINT_KEY = "dshvm-autoresume-hint-seen";
var FIRST_USE_HINT_KEY = "dshvm-first-use-hint-seen";
function getLastVoiceSession() {
  try {
    return localStorage.getItem("dshvm-last-voice");
  } catch {
    return null;
  }
}
function setLastVoiceSession(id) {
  try {
    if (id) localStorage.setItem("dshvm-last-voice", id);
    else localStorage.removeItem("dshvm-last-voice");
  } catch {
  }
}
function apply(ctx) {
  ctx.effect(() => bindLocale(ctx.get?.("locale")), "dsh-voice-mode: locale dictionaries");
  const bus = createVoiceBus(void 0, ctx);
  ctx.effect(() => () => bus.dispose(), "dsh-voice-mode: voice bus");
  if (typeof document !== "undefined") {
    ctx.effect(() => {
      const resumeAudio = () => bus.warmAudio();
      document.addEventListener("pointerdown", resumeAudio, { passive: true });
      document.addEventListener("keydown", resumeAudio, { passive: true });
      return () => {
        document.removeEventListener("pointerdown", resumeAudio);
        document.removeEventListener("keydown", resumeAudio);
      };
    }, "dsh-voice-mode: audio gesture resume");
  }
  const SLOT_ACTIVITY_PRIORITY = -10;
  const injectSlot = (key, setup) => {
    const slots = ctx.slots;
    if (!slots?.inject) return;
    try {
      slots.inject(key, () => {
        try {
          return setup();
        } catch (error) {
          console.warn(`[dsh-voice-mode] slot ${key} registration failed (isolated; other slots unaffected)`, redactSecrets(String(error)));
          return void 0;
        }
      });
    } catch (error) {
      console.warn(`[dsh-voice-mode] slot ${key} inject failed (isolated; other slots unaffected)`, redactSecrets(String(error)));
    }
  };
  const activity = { declared: false, mounted: 0, listeners: /* @__PURE__ */ new Set() };
  const activityChanged = () => activity.listeners.forEach((fn) => fn());
  const ActivityMic = (props) => {
    (0, import_react10.useEffect)(() => {
      activity.mounted++;
      activityChanged();
      return () => {
        activity.mounted--;
        activityChanged();
      };
    }, []);
    return React2.createElement(MicButton, props);
  };
  const RightMic = (props) => {
    const [show, setShow] = (0, import_react10.useState)(() => !activity.declared);
    (0, import_react10.useEffect)(() => {
      let timer;
      const evaluate = () => {
        clearTimeout(timer);
        if (!activity.declared) setShow(true);
        else if (activity.mounted > 0) setShow(false);
        else timer = setTimeout(() => setShow(!activity.declared || activity.mounted === 0), 1500);
      };
      activity.listeners.add(evaluate);
      evaluate();
      return () => {
        activity.listeners.delete(evaluate);
        clearTimeout(timer);
      };
    }, []);
    return show ? React2.createElement(MicButton, props) : null;
  };
  injectSlot("conversation.input.activity", () => {
    let dispose;
    try {
      dispose = ctx.slots.register(
        {
          name: "conversation.input.activity",
          id: "voice-mode",
          priority: SLOT_ACTIVITY_PRIORITY,
          inject: () => ({ bus, scope })
        },
        ActivityMic
      );
    } catch (error) {
      activity.declared = false;
      activityChanged();
      throw error;
    }
    activity.declared = true;
    activityChanged();
    return () => {
      activity.declared = false;
      activityChanged();
      dispose?.();
    };
  });
  injectSlot(
    "conversation.input.right",
    () => ctx.slots.register(
      {
        name: "conversation.input.right",
        id: "voice-mode",
        order: 80,
        inject: () => ({ bus, scope })
      },
      RightMic
    )
  );
  injectSlot(
    "conversation.input.dock",
    () => ctx.slots.register(
      {
        name: "conversation.input.dock",
        id: "voice-mode-status",
        order: 10,
        inject: () => ({ bus })
      },
      VoiceStatusBar
    )
  );
  injectSlot(
    "shell.overlay",
    () => ctx.slots.register(
      {
        name: "shell.overlay",
        id: "voice-mode-overlay",
        order: 100,
        inject: () => ({ bus })
      },
      VoiceOverlay
    )
  );
  const settingsScope = ctx.get?.("settingsScope");
  let scope;
  if (settingsScope) {
    scope = settingsScope.bind({ namespace: "voice-mode" });
    settingsScopeInvalidate = null;
  } else {
    const raw = createHttpScope();
    const bridge = createScopeBridge(raw);
    scope = bridge.scope;
    settingsScopeInvalidate = bridge.invalidate;
    registerScopeDispose(ctx, raw);
  }
  injectSlot(
    "settings.plugin.item",
    () => ctx.slots.register(
      {
        name: "settings.plugin.item",
        id: "voice-mode",
        key: "voice-mode",
        order: 100,
        // M13：函数形式（与下方 settings.section 注册一致）——注册时求值会把
        // 切换语言前的旧文案冻在菜单里；函数形式每次渲染读当前语言。
        label: () => t("stateVoiceMode")
      },
      () => React2.createElement(VoiceSettingsCard, { scope })
    )
  );
  injectSlot(
    "settings.section",
    () => ctx.slots.register(
      { name: "settings.section", id: "voice-mode", order: 100, label: () => t("stateVoiceMode") },
      () => React2.createElement(VoiceSettingsCard, { scope, defaultOpen: true })
    )
  );
  injectSlot(
    "plugins.bundle.config",
    () => ctx.slots.register(
      { name: "plugins.bundle.config", key: "dsh-voice-mode" },
      (props) => props?.view === "summary" ? React2.createElement("span", null, t("settingsCardDesc")) : React2.createElement(VoiceSettingsCard, { scope })
    )
  );
}
function createAudioEngine(setUi, onPlayed, onPlaybackRef, onAllPlayed) {
  const pending = [];
  const fallbackAudio = new Audio();
  let fallback = false;
  let decodeFailStreak = 0;
  let fallbackBusy = false;
  let activeFallbackUrl = null;
  let fallbackGen = 0;
  const revokeFallbackUrl = () => {
    if (activeFallbackUrl) {
      URL.revokeObjectURL(activeFallbackUrl);
      activeFallbackUrl = null;
    }
  };
  let ctx = null;
  let duckGain = null;
  let volGain = null;
  let muteGain = null;
  let muted = false;
  let volume = 1;
  let analyser = null;
  let levelBuf = null;
  let nextEndAt = 0;
  const activeSrcs = /* @__PURE__ */ new Set();
  let decoding = false;
  const captionQueue = [];
  const warm = () => {
    if (ctx) {
      void ctx.resume?.();
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AC();
      duckGain = ctx.createGain();
      duckGain.gain.value = 1;
      try {
        volGain = ctx.createGain();
        volGain.gain.value = volume;
        volGain.connect(duckGain);
      } catch {
        volGain = null;
      }
      let out = ctx.destination;
      try {
        muteGain = ctx.createGain();
        muteGain.gain.value = muted ? 0 : 1;
        muteGain.connect(ctx.destination);
        out = muteGain;
      } catch {
        muteGain = null;
      }
      try {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        duckGain.connect(analyser);
        analyser.connect(out);
      } catch {
        analyser = null;
        duckGain.connect(out);
      }
      try {
        ctx.addEventListener?.("statechange", () => {
          if (ctx && ctx.state !== "running" && (activeSrcs.size > 0 || pending.length > 0)) armResumeWatchdog();
        });
      } catch {
      }
      void ctx.resume?.();
    } catch {
      ctx = null;
    }
  };
  let resumeWatchdog = null;
  const armResumeWatchdog = () => {
    if (!ctx || ctx.state === "running" || resumeWatchdog !== null) return;
    const startedAt = Date.now();
    resumeWatchdog = setInterval(() => {
      if (!ctx || ctx.state === "running" || Date.now() - startedAt > 5e3) {
        if (resumeWatchdog !== null) clearInterval(resumeWatchdog);
        resumeWatchdog = null;
        return;
      }
      void ctx.resume?.();
    }, 200);
  };
  let fallbackGuardTimer = null;
  const clearFallbackGuard = () => {
    if (fallbackGuardTimer !== null) {
      clearTimeout(fallbackGuardTimer);
      fallbackGuardTimer = null;
    }
  };
  const armFallbackStallGuard = (myGen, advance) => {
    clearFallbackGuard();
    const dur = Number.isFinite(fallbackAudio.duration) && fallbackAudio.duration > 0 ? fallbackAudio.duration : 0;
    const waitMs = Math.min(3e4, Math.round((dur > 0 ? dur * 1e3 : 8e3) + 3e3));
    fallbackGuardTimer = setTimeout(() => {
      fallbackGuardTimer = null;
      if (myGen !== fallbackGen || !fallbackBusy) return;
      try {
        fallbackAudio.pause();
      } catch {
      }
      debugLog("tts-fallback-stall", { dur, waitMs });
      advance();
    }, waitMs);
  };
  const playFallback = () => {
    const frame = pending.shift() ?? null;
    if (!frame) {
      revokeFallbackUrl();
      fallbackBusy = false;
      setUi({ playing: false, playingCaption: null });
      onAllPlayed?.();
      return;
    }
    fallbackBusy = true;
    const myGen = ++fallbackGen;
    revokeFallbackUrl();
    const blobMime = typeof frame.mime === "string" && frame.mime.toLowerCase().startsWith("audio/") ? frame.mime : "audio/mpeg";
    const url = URL.createObjectURL(new Blob([frame.audio], { type: blobMime }));
    activeFallbackUrl = url;
    fallbackAudio.src = url;
    const next = () => {
      if (myGen !== fallbackGen) return;
      clearFallbackGuard();
      revokeFallbackUrl();
      fallbackBusy = false;
      if (!fallback && ctx) {
        if (pending.length > 0) drainPending();
        else {
          setUi({ playing: false, playingCaption: null });
          onAllPlayed?.();
        }
      } else playFallback();
    };
    fallbackAudio.onended = next;
    fallbackAudio.onerror = next;
    fallbackAudio.onplaying = () => {
      try {
        onPlayed?.();
      } catch {
      }
      try {
        if (ctx && frame.audio.length) {
          void ctx.decodeAudioData(frame.audio.buffer.slice(0)).then((buf) => {
            onPlaybackRef?.(buf.getChannelData(0), buf.sampleRate, performance.now());
          }).catch(() => {
          });
        }
      } catch {
      }
    };
    setUi({ playing: true, playingCaption: frame.text, ttsNotice: null });
    fixtureRecorder.mark("tts-sentence", frame.text);
    armFallbackStallGuard(myGen, next);
    void fallbackAudio.play().catch((err) => {
      if (myGen !== fallbackGen || err?.name === "AbortError") return;
      next();
    });
  };
  const drainPending = () => {
    if (decoding || fallbackBusy || !ctx || !duckGain || pending.length === 0) return;
    decoding = true;
    void (async () => {
      try {
        while (pending.length > 0) {
          const frame = pending[0];
          const buf = await ctx.decodeAudioData(frame.audio.buffer.slice(0));
          decodeFailStreak = 0;
          if (pending.length === 0 || pending[0] !== frame) return;
          pending.shift();
          const t0 = ctx.currentTime;
          const at = Math.max(t0 + 0.02, nextEndAt);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(volGain ?? duckGain);
          activeSrcs.add(src);
          src.onended = () => {
            activeSrcs.delete(src);
            captionQueue.shift();
            if (activeSrcs.size === 0 && pending.length === 0) {
              setUi({ playing: false, playingCaption: null });
              onAllPlayed?.();
            } else if (captionQueue.length > 0) {
              setUi({ playingCaption: captionQueue[0] });
            }
          };
          src.start(at);
          nextEndAt = at + buf.duration;
          armResumeWatchdog();
          try {
            const outLat = ctx.outputLatency ?? 0;
            const wallMs = performance.now() + (at + outLat - ctx.currentTime) * 1e3;
            onPlaybackRef?.(buf.getChannelData(0), buf.sampleRate, wallMs);
          } catch {
          }
          try {
            onPlayed?.();
          } catch {
          }
          captionQueue.push(frame.text);
          setUi({ playing: true, playingCaption: captionQueue[0], ttsNotice: null });
          fixtureRecorder.mark("tts-sentence", frame.text);
        }
      } catch {
        for (const src of activeSrcs) {
          src.onended = null;
          try {
            src.stop();
          } catch {
          }
        }
        activeSrcs.clear();
        captionQueue.length = 0;
        if (++decodeFailStreak >= 2) fallback = true;
        playFallback();
      } finally {
        decoding = false;
        if (pending.length > 0 && !fallbackBusy && !fallback && ctx) drainPending();
      }
    })();
  };
  return {
    push(frame) {
      warm();
      if (fallback || !ctx) {
        pending.push(frame);
        if (fallbackAudio.paused && !fallbackBusy) playFallback();
        return;
      }
      pending.push(frame);
      drainPending();
    },
    skip() {
      pending.length = 0;
      fallbackGen++;
      clearFallbackGuard();
      fallbackBusy = false;
      revokeFallbackUrl();
      nextEndAt = 0;
      fallbackAudio.onended = null;
      fallbackAudio.onerror = null;
      fallbackAudio.onplaying = null;
      fallbackAudio.pause();
      for (const src of activeSrcs) {
        src.onended = null;
        try {
          src.stop();
        } catch {
        }
      }
      activeSrcs.clear();
      captionQueue.length = 0;
      setUi({ playing: false, playingCaption: null });
    },
    warm,
    /** Issue #78：停掉挂起兜底重试（skip/dispose 时调用，避免卸载后仍在 resume）。 */
    stopResumeWatchdog() {
      if (resumeWatchdog !== null) {
        clearInterval(resumeWatchdog);
        resumeWatchdog = null;
      }
    },
    /** Issue #78：上下文被挂起且有在途音频时主动恢复（可见性恢复等时机调用）。 */
    recoverIfSuspended() {
      if (ctx && ctx.state !== "running" && (activeSrcs.size > 0 || pending.length > 0)) {
        void ctx.resume?.();
        armResumeWatchdog();
      }
    },
    resetFallback() {
      fallback = false;
      decodeFailStreak = 0;
    },
    setMuted(m) {
      muted = m;
      if (muteGain && ctx) muteGain.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
      try {
        fallbackAudio.muted = m;
      } catch {
      }
    },
    setVolume(v) {
      volume = Math.min(2, Math.max(0.2, Number.isFinite(v) ? v : 1));
      if (volGain) volGain.gain.value = volume;
      try {
        fallbackAudio.volume = Math.min(1, volume);
      } catch {
      }
      return volume;
    },
    unduck() {
      if (!ctx || !duckGain) return;
      const now = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(now);
      duckGain.gain.setTargetAtTime(1, now, 0.035);
    },
    level() {
      if (!analyser) return 0;
      if (!levelBuf || levelBuf.length !== analyser.fftSize) levelBuf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(levelBuf);
      let sum = 0;
      for (const v of levelBuf) sum += v * v;
      return Math.min(1, Math.sqrt(sum / levelBuf.length) / 0.2);
    }
  };
}
function createVoiceBus(basePath = BASE_PATH6, ctx, replayLimits) {
  let activeSessionId = null;
  let routerVolume = 1;
  let focusedSessionId = null;
  const focusOwners = /* @__PURE__ */ new Map();
  let focusOwnerTab = null;
  let voiceActive = null;
  let voiceOwnerTab = null;
  const busGen = globalThis[BUS_GEN_KEY] = (globalThis[BUS_GEN_KEY] ?? 0) + 1;
  const focusWarned = /* @__PURE__ */ new Set();
  const postFocus = (sessionId) => {
    void reportFocus({
      sessionId,
      fetchImpl: () => fetch(`${location.origin}${basePath}/focus`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, tabId: TAB_ID }),
        signal: AbortSignal.timeout(3e3)
      }).then((r) => ({ status: r.status })),
      // 补报前复核焦点是否已变：403 → 等 800ms 期间用户切到别的会话 → 补报会把**旧**
      // 会话重新 POST → host 的焦点归属指回旧会话（当前会话不朗读、旧会话被朗读）。
      stillRelevant: () => focusedSessionId === sessionId,
      // 留痕文案放在 client.tsx（mic-gesture.ts 不在 strings-coverage 白名单里）。
      // 日志文案用英文：本仓红线禁止 console.* 里出现中文字面量（见 strings-coverage）。
      // 含义：/focus 被 host 拒绝（host 不认识这个会话 = 会话表滞后）→ 焦点静默失败，
      // readAloud=always 可能整页不朗读而用户看不到原因。
      // 每会话只留一次痕：反复切标签页/可见性变化会反复触发 postFocus。
      warn: ({ sessionId: warnedSession, status }) => {
        if (warnedSession !== null) {
          if (focusWarned.has(warnedSession)) return;
          focusWarned.add(warnedSession);
        }
        console.warn(
          "[dsh-voice-mode] /focus rejected by host (" + status + " unknown_session): session " + String(warnedSession) + " is not in the host session table -> focus silently failed, readAloud=always may not play at all"
        );
      }
    });
  };
  const DEFAULT_BOOT = {
    basePath: BASE_PATH6,
    silenceMs: 1500,
    interruptLevel: 0,
    idleTimeoutMinutes: 5,
    autoSend: true,
    autoResume: false,
    mode: "toggle",
    readAloud: "voice",
    showCaptions: true,
    showStatusBar: true,
    // 批 7O（ADR-0006）：默认 detect（与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐）。
    bargeInMode: "detect",
    echoGateDb: 6,
    shortcut: "Ctrl+Shift+V",
    composerShortcut: "Alt+Enter",
    wakeWord: "",
    toolBeep: false,
    captionFontSize: 0,
    captionMaxWidth: 1,
    backchannelYield: true,
    // Issue #15 批 1 / ADR-0012：打断语音抢救默认 true（与 VOICE_SETTINGS_DEFAULTS 对齐）。
    bargeInSalvage: true,
    llmCorrect: false,
    yieldMs: 1500,
    // 批 B：5 ASR 字段默认值，与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐（plan §12 批 B 周全修复）。
    senseITN: true,
    senseVoice: true
  };
  let noticeTimer = null;
  let captionLingerTimer = null;
  let captionPinned = false;
  let skippingAudio = false;
  let captionSessionId = null;
  const clearCaptionLinger = () => {
    if (captionLingerTimer) {
      clearTimeout(captionLingerTimer);
      captionLingerTimer = null;
    }
  };
  const ui = {
    state: "idle",
    partial: "",
    levels: [],
    botLevels: [],
    captionsHidden: readCaptionsHidden(),
    error: null,
    playingCaption: null,
    captionHistory: [],
    captionLinger: false,
    playing: false,
    model: null,
    ttsNotice: null,
    boot: DEFAULT_BOOT,
    mode: "toggle",
    telemetry: null,
    turn: "idle",
    wakeWord: "",
    // 批 H 任务 4：autoResume 引导提示（一次会话内一次）。
    notice: null,
    sseDown: false
  };
  const listeners2 = /* @__PURE__ */ new Set();
  const audioListeners = /* @__PURE__ */ new Set();
  let source = null;
  let playingEndAt = 0;
  let backchannelHoldUntil = 0;
  const telemetryStages = {};
  const stampTelemetry = (stage, at) => {
    if (!telemetryEnabled) return;
    if (stage === "utterance-end") {
      for (const k of Object.keys(telemetryStages)) delete telemetryStages[k];
    }
    if (telemetryStages[stage] === void 0) {
      telemetryStages[stage] = at ?? Date.now();
      ui.telemetry = { ...telemetryStages };
      if (stage === "first-audio-played") recordLatencyTurn();
      notify();
    }
  };
  const latencyWindow = new LatencyWindow();
  let turnLang = "en";
  const noteTurnText = (text) => {
    if (telemetryEnabled && text) turnLang = detectLatencyLang(text);
  };
  const recordLatencyTurn = () => {
    const turn = turnFromMarks(telemetryStages, turnLang, Date.now());
    if (!turn || turn.stages.speechEndToFirstAudio === void 0) return;
    latencyWindow.push(turn);
    ui.latencySummary = latencyWindow.summary();
    const sid = activeSessionId;
    if (!sid) return;
    void fetch(`${location.origin}${basePath}/latency`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: sid, lang: turn.lang, stages: turn.stages }),
      signal: AbortSignal.timeout(3e3)
    }).catch(() => {
    });
  };
  const resetTelemetry = () => {
    for (const k of Object.keys(telemetryStages)) delete telemetryStages[k];
    ui.telemetry = null;
    ui.interruptConfirmMs = void 0;
    notify();
  };
  const refChunks = [];
  let refTotal = 0;
  let refStartWall = 0;
  let refActive = false;
  const pushBotLevels = (pcmSrc, srcRate) => {
    const pcm = srcRate === SAMPLE_RATE_16K ? pcmSrc : resampleLinear(pcmSrc, srcRate, SAMPLE_RATE_16K);
    const FRAME = 256;
    const total = Math.floor(pcm.length / FRAME);
    if (total === 0) return;
    const start = Math.max(0, WAVE_BARS - total);
    const merged = ui.botLevels.slice(0, start);
    for (let i = 0; i < total; i++) {
      let s = 0;
      for (let j = 0; j < FRAME; j++) s += pcm[i * FRAME + j] * pcm[i * FRAME + j];
      const rms = Math.sqrt(s / FRAME) / 0.25;
      merged.push(Math.max(0, Math.min(1, rms)));
    }
    Object.assign(ui, { botLevels: merged });
    notify();
  };
  const pushRef = (pcmSrc, srcRate, startWallMs) => {
    const pcm = resampleLinear(pcmSrc, srcRate, SAMPLE_RATE_16K);
    if (!refActive) {
      refActive = true;
      refStartWall = startWallMs;
      refChunks.length = 0;
      refTotal = 0;
    }
    const tailWall = refStartWall + refTotal / SAMPLE_RATE_16K * 1e3;
    const gapMs = startWallMs - tailWall;
    if (gapMs > 250) {
      refChunks.length = 0;
      refTotal = 0;
      refStartWall = startWallMs;
    } else if (gapMs > 1) {
      const padN = Math.floor(gapMs / 1e3 * SAMPLE_RATE_16K);
      refChunks.push(new Float32Array(padN));
      refTotal += padN;
    }
    refChunks.push(pcm);
    refTotal += pcm.length;
    const maxTotal = SAMPLE_RATE_16K * 60;
    while (refTotal - (refChunks[0]?.length ?? 0) > maxTotal) {
      refTotal -= refChunks.shift().length;
    }
  };
  const refWindowAt = (tWallMs, n) => {
    const out = new Float32Array(n);
    if (!refActive || refTotal === 0) return out;
    const idx = Math.floor((tWallMs - ECHO_DELAY_MS - refStartWall) / 1e3 * SAMPLE_RATE_16K);
    if (idx < 0 || idx >= refTotal) return out;
    let acc = 0;
    let outOff = 0;
    for (const c of refChunks) {
      if (outOff >= n) break;
      if (idx >= acc + c.length) {
        acc += c.length;
        continue;
      }
      const start = Math.max(0, idx - acc);
      const cnt = Math.min(c.length - start, n - outOff);
      out.set(c.subarray(start, start + cnt), outOff);
      outOff += cnt;
      acc += c.length;
    }
    return out;
  };
  const aec = new NlmsAec({ filterLength: 1024, delay: 0 });
  let refDelaySamples = 0;
  let estMic = [];
  let estRef = [];
  const EST_CAP = SAMPLE_RATE_16K;
  let lastEstimateAt = 0;
  let echoBypass = false;
  const echoSource = {
    process: (mic, ref) => {
      if (echoBypass) return mic;
      const now = performance.now();
      if (ui.playing) {
        for (let i = 0; i < mic.length; i++) estMic.push(mic[i]);
        for (let i = 0; i < ref.length; i++) estRef.push(ref[i]);
        if (estMic.length > EST_CAP) {
          const drop = estMic.length - EST_CAP;
          estMic.splice(0, drop);
          estRef.splice(0, drop);
        }
        if (now - lastEstimateAt > 2e3 && estMic.length > SAMPLE_RATE_16K * 0.5) {
          lastEstimateAt = now;
          const est = estimateBulkDelay(
            Float32Array.from(estMic),
            Float32Array.from(estRef),
            { sampleRate: SAMPLE_RATE_16K, maxLag: Math.floor(0.25 * SAMPLE_RATE_16K) }
          );
          if (est.peak > 0.5) {
            refDelaySamples = refDelaySamples === 0 ? est.lag : Math.round(refDelaySamples * 0.8 + est.lag * 0.2);
          }
          estMic.length = 0;
          estRef.length = 0;
        }
      }
      let refForAec = ref;
      if (refDelaySamples > 0 && refActive && refTotal > refDelaySamples) {
        const shiftMs = refDelaySamples / SAMPLE_RATE_16K * 1e3;
        refForAec = refWindowAt(now - shiftMs, ref.length);
      }
      return aec.process(mic, refForAec);
    },
    windowAt: refWindowAt,
    // A2.5 双讲冻结：用户说话时暂停 NLMS 自适应。
    setFrozen: (frozen) => aec.setFrozen(frozen)
  };
  const setUi = (patch) => {
    if (ui.preview && "partial" in patch && !("preview" in patch)) ui.preview = "";
    const curSid = activeSessionId ?? focusedSessionId;
    if (curSid && captionSessionId && curSid !== captionSessionId) {
      ui.captionHistory = [];
      ui.captionLinger = false;
      clearCaptionLinger();
    }
    if (curSid) captionSessionId = curSid;
    if (typeof patch.playingCaption === "string" && patch.playingCaption.trim()) {
      ui.captionHistory = pushCaptionHistory(ui.captionHistory, patch.playingCaption);
    }
    if (patch.playing === true) {
      clearCaptionLinger();
      ui.captionLinger = false;
    }
    if (patch.playing === false && ui.playing === true) {
      playingEndAt = Date.now();
      if (!skippingAudio && ui.captionHistory.length > 0) {
        ui.captionLinger = true;
        patch = { ...patch, playingCaption: ui.playingCaption ?? ui.captionHistory[ui.captionHistory.length - 1] ?? null };
        clearCaptionLinger();
        if (!captionPinned) {
          captionLingerTimer = setTimeout(() => {
            captionLingerTimer = null;
            if (!ui.playing && !captionPinned) {
              ui.captionLinger = false;
              ui.playingCaption = null;
              notify();
            }
          }, CAPTION_LINGER_MS);
          captionLingerTimer?.unref?.();
        }
      } else {
        ui.captionLinger = false;
      }
    }
    Object.assign(ui, patch);
    notify();
  };
  const engine = createAudioEngine(
    setUi,
    () => stampTelemetry("first-audio-played"),
    (pcm, sampleRate, wallMs) => {
      pushRef(pcm, sampleRate, wallMs);
      pushBotLevels(pcm, sampleRate);
    },
    // Fix：自然播完（无 TTS 在播）即清参考池——AEC 不再拿旧回合参考适配新语音。
    () => {
      refActive = false;
      refChunks.length = 0;
      refTotal = 0;
    }
  );
  const notify = () => {
    for (const fn of listeners2) {
      try {
        fn({ active: activeSessionId, ui: { ...ui, levels: [...ui.levels], botLevels: [...ui.botLevels] } });
      } catch {
      }
    }
  };
  let wsWanted = false;
  let wsStream = null;
  const wsState = newWsTransportState();
  const openStreamSource = () => {
    if (!wsWanted || wsState.httpOnly) {
      wsStream = null;
      return new EventSource(`${location.origin}${basePath}/stream?tabId=${encodeURIComponent(TAB_ID)}`);
    }
    wsStream = new WsVoiceStream({
      base: `${location.origin}${basePath}`,
      tabId: TAB_ID,
      state: wsState,
      onFallback: (reason) => debugLog("ws-fallback", { reason })
    });
    return wsStream;
  };
  const connect = () => {
    if (source) return;
    source = openStreamSource();
    source.addEventListener("open", () => {
      engine.resetFallback();
      rejectSeqUpTo.clear();
      lastFinalSeq.clear();
      curSentenceId = null;
      curChunks = [];
      curBytes = 0;
      curChunkCount = 0;
      if (ui.sseDown) {
        ui.sseDown = false;
        notify();
      }
      if (focusedSessionId && (typeof document === "undefined" || document.visibilityState === "visible")) {
        postFocus(focusedSessionId);
      }
    });
    source.addEventListener("replaced", () => {
      source?.close();
      source = null;
      handleReplaced({
        staleBus: globalThis[BUS_GEN_KEY] !== busGen,
        renewTabId: () => {
          TAB_ID = getTabId(true);
          return TAB_ID;
        },
        reconnect: () => connect(),
        retire: () => {
          ui.sseDown = true;
          notify();
        }
      });
    });
    source.addEventListener("display", (e) => {
      try {
        ui.boot = { ...ui.boot, ...displaySettings(JSON.parse(e.data)) };
        if (ui.boot.readAloud === "off" && ui.notice === t("ttsKeyMissingNotice")) ui.notice = null;
        notify();
      } catch {
      }
      settingsScopeInvalidate?.();
    });
    source.addEventListener("focus", (e) => {
      try {
        const tabId = JSON.parse(e.data).tabId ?? null;
        if (focusOwnerTab === TAB_ID && tabId !== null && tabId !== TAB_ID && focusedSessionId !== null && (activeSessionId === null || activeSessionId === focusedSessionId)) doSkipAudio(focusedSessionId);
        focusOwnerTab = tabId;
      } catch {
      }
    });
    source.addEventListener("error", () => {
      if (!ui.sseDown) {
        ui.sseDown = true;
        notify();
      }
    });
    source.addEventListener("mode", (e) => {
      try {
        const data = JSON.parse(e.data);
        const active = data.active ?? null;
        const ownerTabId = data.ownerTabId ?? null;
        voiceActive = active;
        voiceOwnerTab = ownerTabId;
        const preempted = active !== activeSessionId || ownerTabId !== null && activeSessionId !== null && ownerTabId !== TAB_ID;
        if (activeSessionId !== null && preempted) {
          const prev = activeSessionId;
          activeSessionId = null;
          if (ui.turn !== "idle") ui.turn = "idle";
          doSkipAudio(prev);
          resetTelemetry();
          if (active !== null) busApi.setNotice(t("tabPreemptedNotice"));
          else notify();
        }
      } catch {
      }
    });
    source.addEventListener("audio", (e) => {
      try {
        const frame = JSON.parse(e.data);
        frame.sessionId = frame.sessionId ?? "";
        for (const fn of audioListeners) {
          try {
            fn(frame);
          } catch {
          }
        }
      } catch {
      }
    });
    source.addEventListener("turn", (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.state === "agent-speaking" && ev.sessionId) {
          const sameRoundContinuation = toolPending.has(ev.sessionId);
          toolPending.delete(ev.sessionId);
          const turn = typeof ev.turn === "number" ? ev.turn : void 0;
          const r = applyTurnEvent({
            turn,
            identity: { lastTurn: currentTurn.get(ev.sessionId) },
            hasStopLine: rejectSeqUpTo.get(ev.sessionId) === STOP_READING_LINE,
            untilNextRun: stopUntilRun.has(ev.sessionId),
            sameRoundContinuation
          });
          if (r.identity.lastTurn !== void 0) currentTurn.set(ev.sessionId, r.identity.lastTurn);
          if (r.release) rejectSeqUpTo.delete(ev.sessionId);
        }
        if (ev.sessionId === activeSessionId && ev.state) {
          ui.turn = ev.state;
          if (ev.state === "agent-speaking") ui.ttsDrained = false;
          notify();
        }
      } catch {
      }
    });
    let ttsRetryActive = false;
    source.addEventListener("tts-idle", (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.sessionId && ev.turn !== void 0 && ev.turn < (currentTurn.get(ev.sessionId) ?? ev.turn)) return;
        if (ev.sessionId === activeSessionId) {
          let changed = false;
          if (ttsRetryActive) {
            ttsRetryActive = false;
            ui.ttsNotice = null;
            changed = true;
          }
          if (!ui.ttsDrained) {
            ui.ttsDrained = true;
            changed = true;
          }
          if (changed) notify();
        }
      } catch {
      }
    });
    source.addEventListener("latency", (e) => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.sessionId === activeSessionId && ev.stage) stampTelemetry(ev.stage);
      } catch {
      }
    });
    source.addEventListener("asr-progress", (e) => {
      try {
        const p = JSON.parse(e.data);
        ui.model = { file: p.file ?? "", percent: p.percent ?? 0 };
        notify();
      } catch {
      }
    });
    source.addEventListener("asr-ready", () => {
      if (ui.model) {
        ui.model = null;
        notify();
      }
    });
    source.addEventListener("asr-notice", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (!activeSessionId) return;
        if (p.code === "sense_degraded") {
          busApi.setNotice(t("senseDegradedNotice"));
        }
        if (p.code === "remote_asr_unavailable") {
          busApi.setNotice(t("remoteAsrUnavailableNotice"));
        }
        if (p.code === "speaker_mismatch") busApi.setNotice(t("speakerMismatchNotice"));
        if (p.code === "speaker_unavailable") busApi.setNotice(t("speakerUnavailableNotice"));
      } catch {
      }
    });
    source.addEventListener("asr-error", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (!activeSessionId) return;
        ui.error = t("modelDownloadFail").replace("{file}", p.file ?? "");
        ui.model = null;
        notify();
      } catch {
      }
    });
    source.addEventListener("tts-retry", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId !== activeSessionId) return;
        ttsRetryActive = true;
        ui.ttsNotice = t("ttsRetryingNotice", { attempt: p.attempt ?? 2, max: p.maxAttempts ?? 3 });
        notify();
      } catch {
      }
    });
    source.addEventListener("tts-skip", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId !== activeSessionId) return;
        ttsRetryActive = false;
        const down = (p.streak ?? 1) >= 2;
        const msg = down ? t("ttsUnavailableNotice") : t("ttsSkipNotice");
        ui.ttsNotice = msg;
        if (down && p.streak === 2) {
          ui.error = msg;
          setTimeout(() => {
            if (ui.error === msg) {
              ui.error = null;
              notify();
            }
          }, 8e3);
        }
        notify();
        debugLog("tts-skip", { text: (p.text ?? "").slice(0, 40), streak: p.streak });
      } catch {
      }
    });
    source.addEventListener("tts-error", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId === activeSessionId) {
          const failMsg = t("ttsNoticeFail");
          ui.ttsNotice = failMsg;
          ui.error = failMsg;
          notify();
          setTimeout(() => {
            if (ui.error === failMsg) {
              ui.error = null;
              notify();
            }
          }, 3e3);
        }
      } catch {
      }
    });
    source.addEventListener("tool", (e) => {
      try {
        const p = JSON.parse(e.data);
        if (p.sessionId) toolPending.add(p.sessionId);
        if (p.sessionId === activeSessionId && ui.boot.toolBeep === true) playToolBeep();
      } catch {
      }
    });
  };
  connect();
  const rejectSeqUpTo = /* @__PURE__ */ new Map();
  const stopUntilRun = /* @__PURE__ */ new Set();
  const toolPending = /* @__PURE__ */ new Set();
  const currentTurn = /* @__PURE__ */ new Map();
  const lastFinalSeq = /* @__PURE__ */ new Map();
  let curSentenceId = null;
  let curChunks = [];
  let curBytes = 0;
  let curChunkCount = 0;
  let curStreamed = false;
  const replayHistory = [];
  let replayBytes = 0;
  let replaySeq = 0;
  const replayMaxCount = replayLimits?.replayMax ?? REPLAY_HISTORY_MAX;
  const replayMaxBytes = replayLimits?.replayBytesMax ?? REPLAY_HISTORY_BYTES_MAX;
  const rememberSpokenLine = (sessionId, entry) => {
    replayHistory.push({ sessionId, ...entry });
    replayBytes += entry.bytes.length;
    while (replayHistory.length > replayMaxCount || replayBytes > replayMaxBytes) {
      const dropped = replayHistory.shift();
      if (!dropped) break;
      replayBytes -= dropped.bytes.length;
    }
  };
  const replayStats = () => ({
    count: replayHistory.length,
    bytes: replayBytes,
    maxCount: replayMaxCount,
    maxBytes: replayMaxBytes
  });
  const replaySession = () => {
    if (activeSessionId) return activeSessionId;
    if ((ui.boot.readAloud ?? "voice") === "always" && focusOwnerTab === TAB_ID) return focusedSessionId;
    return null;
  };
  const lastSpokenFor = (sessionId) => {
    for (let i = replayHistory.length - 1; i >= 0; i--) {
      const item = replayHistory[i];
      if (item && item.sessionId === sessionId) return item;
    }
    return null;
  };
  const replayTarget = (readAloudHint) => {
    const sid = replaySession();
    if (sid === null) return null;
    if ((readAloudHint ?? ui.boot.readAloud ?? "voice") === "off") return null;
    return lastSpokenFor(sid);
  };
  const lastTurnLines = (readAloudHint) => {
    const latest = replayTarget(readAloudHint);
    if (!latest) return [];
    if (latest.turn === void 0) return replayHistory.filter((l) => l.sessionId === latest.sessionId);
    return replayHistory.filter((l) => l.sessionId === latest.sessionId && l.turn === latest.turn);
  };
  const replayLineIntoEngine = (item) => {
    const frame = { sessionId: item.sessionId, seq: REPLAY_SEQ_BASE + ++replaySeq, text: item.text, audio: item.bytes };
    if (item.mime) frame.mime = item.mime;
    engine.push(frame);
  };
  const processAudioFrame = (frame) => {
    if (frame.sessionId === activeSessionId && ui.ttsDrained) {
      ui.ttsDrained = false;
      notify();
    }
    const readAloud = ui.boot.readAloud ?? "voice";
    if (readAloud === "off") return;
    const alwaysHere = readAloud === "always" && frame.sessionId === focusedSessionId && focusOwnerTab === TAB_ID && !(voiceActive === frame.sessionId && voiceOwnerTab !== null && voiceOwnerTab !== TAB_ID);
    if (frame.sessionId !== activeSessionId && !alwaysHere) return;
    const rejectLine = rejectSeqUpTo.get(frame.sessionId);
    if (rejectLine !== void 0 && frame.sentenceId <= rejectLine) return;
    stampTelemetry("first-tts-chunk");
    if (frame.sentenceId !== curSentenceId) {
      curSentenceId = frame.sentenceId;
      curChunks = [];
      curBytes = 0;
      curChunkCount = 0;
      curStreamed = false;
    }
    if (curStreamed || frame.stream === true) {
      if (frame.final) {
        const complete = frame.chunkId === curChunkCount;
        if (!complete) debugLog("tts-drop-sentence", { got: frame.chunkId, have: curChunkCount, sentenceId: frame.sentenceId });
        const merged = complete ? concatPcm16Wavs(curChunks) : null;
        curSentenceId = null;
        curChunks = [];
        curBytes = 0;
        curChunkCount = 0;
        curStreamed = false;
        if (!complete) return;
        lastFinalSeq.set(frame.sessionId, frame.sentenceId);
        if (merged) rememberSpokenLine(frame.sessionId, { turn: currentTurn.get(frame.sessionId), bytes: merged, mime: "audio/wav", text: frame.text ?? "" });
        return;
      }
      curStreamed = true;
      const bin2 = atob(frame.audio);
      let bytes2 = new Uint8Array(bin2.length);
      for (let i = 0; i < bin2.length; i++) bytes2[i] = bin2.charCodeAt(i);
      let mime = frame.mime;
      const pcmRate = rawPcmRate(mime);
      if (pcmRate !== null) {
        bytes2 = pcm16ToWav(bytes2, pcmRate);
        mime = "audio/wav";
      }
      curChunks.push(bytes2);
      curBytes += bytes2.length;
      curChunkCount += 1;
      if (bytes2.length > 0) engine.push({ sessionId: frame.sessionId, seq: frame.sentenceId, text: frame.text ?? "", audio: bytes2, mime });
      return;
    }
    if (frame.final) {
      if (frame.chunkId !== curChunkCount) {
        debugLog("tts-drop-sentence", { got: frame.chunkId, have: curChunkCount, sentenceId: frame.sentenceId });
        curSentenceId = null;
        curChunks = [];
        curBytes = 0;
        curChunkCount = 0;
        return;
      }
      const buf = new Uint8Array(curBytes);
      let off = 0;
      for (const c of curChunks) {
        buf.set(c, off);
        off += c.length;
      }
      curSentenceId = null;
      curChunks = [];
      curBytes = 0;
      curChunkCount = 0;
      if (buf.length === 0) return;
      const isMp3 = buf[0] === 255 || buf.length >= 3 && buf[0] === 73 && buf[1] === 68 && buf[2] === 51;
      const isWav = buf.length >= 4 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70;
      const isOgg = buf.length >= 4 && buf[0] === 79 && buf[1] === 103 && buf[2] === 103 && buf[3] === 83;
      const isFlac = buf.length >= 4 && buf[0] === 102 && buf[1] === 76 && buf[2] === 97 && buf[3] === 67;
      const isAudioMime = typeof frame.mime === "string" && frame.mime.toLowerCase().startsWith("audio/");
      if (!isMp3 && !isWav && !isOgg && !isFlac && !isAudioMime) {
        debugLog("tts-drop-container", { bytes: buf.length, head: buf[0], mime: frame.mime ?? null, sentenceId: frame.sentenceId });
        return;
      }
      engine.push({
        sessionId: frame.sessionId,
        seq: frame.sentenceId,
        text: frame.text ?? "",
        audio: buf,
        mime: frame.mime
      });
      lastFinalSeq.set(frame.sessionId, frame.sentenceId);
      rememberSpokenLine(frame.sessionId, {
        turn: currentTurn.get(frame.sessionId),
        bytes: buf,
        mime: frame.mime,
        text: frame.text ?? ""
      });
      return;
    }
    const bin = atob(frame.audio);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    curChunks.push(bytes);
    curBytes += bytes.length;
    curChunkCount += 1;
  };
  let heldFrames = [];
  let holdFlushTimer = null;
  const MAX_HELD_FRAMES = 240;
  const flushHeldFrames = (play) => {
    if (holdFlushTimer !== null) {
      clearTimeout(holdFlushTimer);
      holdFlushTimer = null;
    }
    const frames = heldFrames;
    heldFrames = [];
    if (!play) return;
    const drainedBefore = ui.ttsDrained === true;
    debugLog("backchannel-hold-flush", { frames: frames.length, play });
    for (const f of frames) processAudioFrame(f);
    if (drainedBefore && heldFrames.length === 0) {
      ui.ttsDrained = true;
      notify();
    }
  };
  audioListeners.add((frame) => {
    if (backchannelHoldUntil && Date.now() < backchannelHoldUntil) {
      heldFrames.push(frame);
      if (heldFrames.length > MAX_HELD_FRAMES) heldFrames.shift();
      if (holdFlushTimer === null) {
        holdFlushTimer = setTimeout(() => flushHeldFrames(true), Math.max(0, backchannelHoldUntil - Date.now()) + 10);
      }
      return;
    }
    if (heldFrames.length > 0) flushHeldFrames(true);
    processAudioFrame(frame);
  });
  const onVisibilityChange = () => {
    if (typeof document.hidden === "boolean" && document.hidden) return;
    if (heldFrames.length > 0 && (!backchannelHoldUntil || Date.now() >= backchannelHoldUntil)) flushHeldFrames(true);
    engine.recoverIfSuspended();
  };
  try {
    document.addEventListener?.("visibilitychange", onVisibilityChange);
  } catch {
  }
  const doSkipAudio = (sidArg) => {
    const sid = sidArg ?? activeSessionId ?? focusedSessionId;
    if (sid) {
      const prevLine = rejectSeqUpTo.get(sid) ?? -1;
      rejectSeqUpTo.set(sid, Math.max(prevLine, lastFinalSeq.get(sid) ?? -1, curSentenceId ?? -1));
    }
    curSentenceId = null;
    curChunks = [];
    curBytes = 0;
    refActive = false;
    refChunks.length = 0;
    refTotal = 0;
    clearCaptionLinger();
    captionPinned = false;
    ui.captionLinger = false;
    flushHeldFrames(false);
    engine.stopResumeWatchdog();
    skippingAudio = true;
    try {
      engine.skip();
    } finally {
      skippingAudio = false;
    }
    playingEndAt = 0;
  };
  const busApi = {
    get activeSessionId() {
      return activeSessionId;
    },
    ui,
    subscribe(fn) {
      listeners2.add(fn);
      fn({ active: activeSessionId, ui: { ...ui, levels: [...ui.levels], botLevels: [...ui.botLevels] } });
      return () => {
        listeners2.delete(fn);
      };
    },
    setNotice(hint) {
      ui.notice = hint;
      notify();
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => {
        noticeTimer = null;
        if (ui.notice === hint) {
          ui.notice = null;
          notify();
        }
      }, 5e3);
      noticeTimer?.unref?.();
    },
    setUi,
    dismissCaption() {
      clearCaptionLinger();
      captionPinned = false;
      if (ui.captionLinger || !ui.playing && ui.playingCaption !== null) {
        ui.captionLinger = false;
        ui.playingCaption = null;
        notify();
      }
    },
    holdCaptionLinger(pinned) {
      captionPinned = pinned;
      if (pinned) {
        clearCaptionLinger();
      } else if (!ui.playing && ui.captionLinger) {
        clearCaptionLinger();
        captionLingerTimer = setTimeout(() => {
          captionLingerTimer = null;
          if (!ui.playing && !captionPinned) {
            ui.captionLinger = false;
            ui.playingCaption = null;
            notify();
          }
        }, CAPTION_LINGER_MS);
        captionLingerTimer?.unref?.();
      }
    },
    /** isPlaying 尾音截止墙钟：playing 或尾音宽限期内均视为「AI 正在朗读」。 */
    playingTailUntil() {
      return playingEndAt + ECHO_TAIL_MS + refDelaySamples / SAMPLE_RATE_16K * 1e3;
    },
    isPreemptedByOther(sessionId) {
      if (voiceActive !== null && voiceActive !== sessionId) return true;
      if (voiceOwnerTab !== null && voiceOwnerTab !== TAB_ID) return true;
      return false;
    },
    async enter(sessionId) {
      engine.resetFallback();
      engine.setMuted?.(false);
      setUi({ speakerMuted: false, micMuted: false, expanded: false });
      try {
        const res = await fetch(`${location.origin}${basePath}/toggle`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, on: true, tabId: TAB_ID, lang: activeLocale() }),
          signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS)
          // I-7：宿主无响应不再让按钮永久 pending
        });
        const out = await res.json();
        const owned = out.stale ? null : out.active === sessionId ? sessionId : null;
        activeSessionId = owned;
        playingEndAt = 0;
        notify();
        if (!res.ok) return { ok: false, error: errorText(out, "enterFail") };
        if (owned === sessionId) setLastVoiceSession(sessionId);
        return {
          ok: owned === sessionId,
          preempted: !out.stale && out.active !== null && out.active !== sessionId,
          error: owned === sessionId ? void 0 : t("enterFail")
        };
      } catch {
        void fetch(`${location.origin}${basePath}/toggle`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, on: false, tabId: TAB_ID }),
          signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS)
        }).catch(() => {
        });
        return { ok: false, error: t("enterFail") };
      }
    },
    async exit(sessionId, keepAudio) {
      engine.resetFallback();
      resetTelemetry();
      ui.turn = "idle";
      if (ui.notice === t("ttsKeyMissingNotice")) {
        ui.notice = null;
        notify();
      }
      if (!keepAudio) {
        doSkipAudio();
      }
      try {
        const res = await fetch(`${location.origin}${basePath}/toggle`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId, on: false, tabId: TAB_ID }),
          signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS)
          // I-7
        });
        await res.json();
        if (activeSessionId === sessionId) {
          activeSessionId = null;
          notify();
        }
      } catch {
      }
    },
    onAudioFrame(fn) {
      audioListeners.add(fn);
      return () => {
        audioListeners.delete(fn);
      };
    },
    hasHeldAudio() {
      return heldFrames.length > 0;
    },
    setBackchannelHold(untilMs) {
      if (!untilMs || untilMs <= Date.now()) {
        backchannelHoldUntil = 0;
        flushHeldFrames(false);
        return;
      }
      backchannelHoldUntil = untilMs;
      debugLog("backchannel-hold", { untilMs, held: heldFrames.length });
      if (holdFlushTimer !== null) {
        clearTimeout(holdFlushTimer);
        holdFlushTimer = setTimeout(() => flushHeldFrames(true), Math.max(0, backchannelHoldUntil - Date.now()) + 10);
      } else if (heldFrames.length > 0) {
        holdFlushTimer = setTimeout(() => flushHeldFrames(true), Math.max(0, backchannelHoldUntil - Date.now()) + 10);
      }
    },
    skipAudio() {
      doSkipAudio();
    },
    canReplay(readAloudHint) {
      return replayTarget(readAloudHint) !== null;
    },
    replayLast(readAloudHint) {
      const item = replayTarget(readAloudHint);
      if (!item) return false;
      engine.skip();
      if (heldFrames.length > 0) flushHeldFrames(true);
      replayLineIntoEngine(item);
      debugLog("tts-replay", { scope: "sentence", bytes: item.bytes.length, textLen: item.text.length });
      return true;
    },
    canReplayTurn(readAloudHint) {
      return lastTurnLines(readAloudHint).length > 0;
    },
    replayLastTurn(readAloudHint) {
      const lines = lastTurnLines(readAloudHint);
      if (lines.length === 0) return false;
      engine.skip();
      if (heldFrames.length > 0) flushHeldFrames(true);
      for (const line of lines) replayLineIntoEngine(line);
      debugLog("tts-replay", { scope: "turn", lines: lines.length });
      return true;
    },
    replayStats() {
      return replayStats();
    },
    echoForAsr() {
      return echoSource;
    },
    setEchoBypass(on) {
      echoBypass = on;
    },
    echoDelayMs() {
      return refDelaySamples / SAMPLE_RATE_16K * 1e3;
    },
    unduckAudio() {
      engine.unduck();
    },
    cancelTurn(sessionId) {
      try {
        ctx?.sessions?.binding?.(sessionId)?.session.cancel?.();
      } catch {
      }
    },
    steerSubmit(sessionId, text) {
      try {
        const session = ctx?.sessions?.binding?.(sessionId)?.session;
        return trySteerSubmit(session, text);
      } catch {
        return Promise.resolve(false);
      }
    },
    statusQuery(sessionId, text) {
      return fetch(`${location.origin}${BASE_PATH6}/status-query`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, text }),
        signal: AbortSignal.timeout(1500)
      }).then((r) => r.ok ? r.json() : { handled: false }).then((j) => j?.handled === true).catch(() => false);
    },
    voicePolicy(sessionId, text) {
      const unchecked = { hold: true, reason: "unchecked", matched: [] };
      return fetch(`${location.origin}${BASE_PATH6}/voice-policy`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, text }),
        signal: AbortSignal.timeout(2500)
      }).then((r) => r.ok ? r.json() : null).then((j) => {
        if (!j || typeof j.hold !== "boolean") return unchecked;
        const matched = Array.isArray(j.matched) ? j.matched.filter((m) => typeof m === "string").slice(0, 10) : [];
        if (!j.hold) return { hold: false, matched };
        const reason = j.reason === "risky" || j.reason === "long" ? j.reason : "unchecked";
        return { hold: true, reason, matched };
      }).catch(() => unchecked);
    },
    voicePolicyDecision(sessionId, text, decision) {
      void fetch(`${location.origin}${BASE_PATH6}/voice-policy/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, text, decision }),
        signal: AbortSignal.timeout(2500)
      }).catch(() => void 0);
    },
    routeQuery(sessionId, text) {
      return fetch(`${location.origin}${BASE_PATH6}/route`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, text }),
        signal: AbortSignal.timeout(2500)
      }).then((r) => r.ok ? r.json() : null).then((j) => j && typeof j.handled === "boolean" ? j : null).catch(() => null);
    },
    stepVolume(direction) {
      routerVolume = engine.setVolume?.(routerVolume * (direction > 0 ? 1.3 : 1 / 1.3)) ?? routerVolume;
    },
    setSpeakerMuted(m) {
      engine.setMuted?.(m);
      setUi({ speakerMuted: m });
    },
    setMicMuted(m) {
      setUi({ micMuted: m });
    },
    setCaptionsHidden(h) {
      try {
        if (h) localStorage.setItem(CAPTIONS_HIDDEN_KEY, "1");
        else localStorage.removeItem(CAPTIONS_HIDDEN_KEY);
      } catch {
      }
      setUi({ captionsHidden: h });
    },
    sessionAction(reply, currentId) {
      return runSessionAction(ctx, reply, currentId, {
        pickTarget: t("routerPickTarget"),
        confirmSend: t("routerConfirmSend"),
        send: t("routerSend"),
        cancel: t("routerCancel"),
        sent: (title) => t("routerSent").replace("{title}", title),
        notSent: t("routerNotSent"),
        refused: (title) => t("routerRefused").replace("{title}", title),
        noApi: t("routerNoApi"),
        opened: (title) => t("routerOpened").replace("{title}", title)
      });
    },
    setWsTransport(on) {
      if (on === wsWanted) return;
      wsWanted = on;
      if (!source || on && wsState.httpOnly) return;
      source.close();
      source = null;
      wsStream = null;
      connect();
    },
    asrFetch: (input, init) => wsStream && source === wsStream ? wsStream.request(input, init) : fetch(input, init),
    stampTelemetry,
    noteTurnText,
    resetTelemetry,
    warmAudio() {
      engine.warm();
    },
    playbackLevel() {
      return engine.level();
    },
    runStarted(sessionId) {
      if (rejectSeqUpTo.get(sessionId) === STOP_READING_LINE) rejectSeqUpTo.delete(sessionId);
      stopUntilRun.delete(sessionId);
    },
    setFocusedSession(sessionId, owner = FOCUS_OWNER_DEFAULT) {
      if (sessionId === null) {
        const { changed, focused } = focusRelease(focusOwners, owner);
        if (!changed) return;
        if (focusedSessionId !== focused) doSkipAudio(focusedSessionId);
        focusedSessionId = focused;
        if (focused !== null) {
          if (typeof document === "undefined" || document.visibilityState === "visible") postFocus(focused);
          return;
        }
        if (focusOwnerTab === TAB_ID) postFocus(null);
        return;
      }
      focusClaim(focusOwners, owner, sessionId);
      if (focusedSessionId !== null && focusedSessionId !== sessionId) doSkipAudio(focusedSessionId);
      focusedSessionId = sessionId;
      if (typeof document === "undefined" || document.visibilityState === "visible") postFocus(sessionId);
    },
    stopReading(untilNextRun = false) {
      const sid = activeSessionId ?? focusedSessionId;
      doSkipAudio(sid);
      if (!sid) return;
      rejectSeqUpTo.set(sid, STOP_READING_LINE);
      if (untilNextRun) stopUntilRun.add(sid);
      else stopUntilRun.delete(sid);
      void fetch(`${location.origin}${basePath}/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // reason=stop-reading：host 据此**不**动回合闸门（否则「停止朗读」后的排空分支
        // 会补发 tts-idle → mode:once 提前退出，R15 Important-1 回归）。
        body: cancelPayload({ sessionId: sid, keepAsr: true, reason: "stop-reading" }),
        signal: AbortSignal.timeout(3e3)
      }).catch(() => {
      });
    },
    dispose() {
      if (noticeTimer) {
        clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      clearCaptionLinger();
      captionPinned = false;
      ui.captionLinger = false;
      source?.close();
      source = null;
      try {
        document.removeEventListener?.("visibilitychange", onVisibilityChange);
      } catch {
      }
      flushHeldFrames(false);
      engine.stopResumeWatchdog();
      skippingAudio = true;
      try {
        engine.skip();
      } finally {
        skippingAudio = false;
      }
      listeners2.clear();
      audioListeners.clear();
    }
  };
  return busApi;
}
var styleRefCount = 0;
var styleEl = null;
var VOICE_CSS_ATTR = "data-dshvm-css";
function useVoiceCss() {
  (0, import_react10.useEffect)(() => {
    styleRefCount++;
    if (!styleEl) {
      document.head.querySelectorAll?.(`style[${VOICE_CSS_ATTR}]`).forEach?.((n) => n.remove());
      const el = document.createElement("style");
      el.setAttribute?.(VOICE_CSS_ATTR, "");
      el.textContent = `
@keyframes dshvm-fadein { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
@keyframes dshvm-eq { 0%, 100% { transform: scaleY(0.35) } 50% { transform: scaleY(1) } }
@keyframes dshvm-spin { to { transform: rotate(360deg) } }
.dshvm-bar, .dshvm-bar-bot { width: 3px; border-radius: 99px; transition: height 0.08s linear, opacity 0.08s linear }
/* \u9EA6\u514B\u98CE\u6309\u94AE\u6240\u5728\u7684\u5BBF\u4E3B\u5BB9\u5668\u4E5F\u7981\u9009\uFF1A\u624B\u6307\u504F\u5927\u65F6\u957F\u6309\u53EF\u80FD\u547D\u4E2D\u6309\u94AE\u5916\u4FA7\u7684\u5BB9\u5668\u7559\u767D\uFF0C
   \u6D4F\u89C8\u5668\u5C31\u8FD1\u9009\u4E2D\u300C\u8BED\u97F3\u300D\u6807\u7B7E\u6587\u5B57\u3002 */
:has(> [data-dshvm="mic"]), :has(> [data-dshvm="mic-group"]) { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none }
/* \u6309\u4F4F\u8BF4\u8BDD\u671F\u95F4\u6574\u9875\u7981\u9009\uFF08!important \u538B\u8FC7\u5BBF\u4E3B\u6837\u5F0F\uFF09\uFF1A\u5B89\u5353/\u684C\u9762\u5728\u957F\u6309\u6216\u6309\u4F4F\u5FAE\u62D6\u65F6
   \u4F1A\u4ECE\u6309\u94AE\u9644\u8FD1\u5F00\u59CB\u9009\u533A\uFF0C\u51FA\u73B0\u84DD\u8272\u9AD8\u4EAE\u548C\u9009\u62E9\u624B\u67C4\uFF0C\u5BFC\u81F4\u300C\u6309\u4F4F\u8BF4\u8BDD\u300D\u4E0D\u53EF\u7528\u3002 */
html.dshvm-holding, html.dshvm-holding * {
  -webkit-user-select: none !important;
  user-select: none !important;
  -webkit-touch-callout: none !important;
}
/* \u6279 3\uFF1A\u5B57\u5E55\u4E2D\u6587\u957F\u8BCD/URL \u6362\u884C + \u5B89\u5168\u533A\u4E0E\u77EE\u5C4F\u52A8\u6001\u89C6\u53E3\u9002\u914D\u3002 */
.dshvm-caption { word-break: break-word; overflow-wrap: anywhere; }
.dshvm-caption-overlay {
  right: max(16px, calc(env(safe-area-inset-right, 0px) + 12px)) !important;
  bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important;
}
@supports (height: 100dvh) {
  .dshvm-caption-overlay { max-height: 30dvh !important; }
}
@media (max-width: 520px) {
  .dshvm-caption-overlay {
    left: max(12px, env(safe-area-inset-left, 0px)) !important;
    right: max(12px, env(safe-area-inset-right, 0px)) !important;
    bottom: calc(88px + env(safe-area-inset-bottom, 0px)) !important;
    max-width: calc(100vw - 24px) !important;
  }
}
/* \u9EA6\u514B\u98CE\u6309\u94AE\uFF08PR #16 by dyguests\uFF09\uFF1A\u72B6\u6001\u5168\u5728\u6309\u94AE\u4E0A\u2014\u2014\u989C\u8272\u533A\u5206\u6A21\u5F0F\uFF0C\u7AD6\u6761\u8DDF\u968F\u7535\u5E73\uFF0C
   \u7B49\u5F85\u8F6C\u5708\u3001\u6536\u5C3E\u5BF9\u52FE\u3001\u53F3\u4E0A\u6A59\u70B9=\u68C0\u6D4B\u5230\u8BF4\u8BDD\u3001\u5DE6\u4E0A\u7EA2\u70B9=\u51FA\u9519\u3002\u989C\u8272\u8D70 dsw \u53D8\u91CF\uFF0C\u65E7\u5BBF\u4E3B\u65E0\u53D8\u91CF\u65F6\u7528\u515C\u5E95\u8272\u3002 */
.dshvm-mic {
  position: relative; flex: none; width: 34px; height: 34px; padding: 0;
  display: grid; place-items: center; border: none; border-radius: 999px;
  background: transparent; color: var(--dsw-alias-label-secondary, #8b949e); cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
}
.dshvm-mic:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14)); }
.dshvm-mic:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #58a6ff); outline-offset: -2px; }
.dshvm-mic svg { display: block; }
.dshvm-mic[data-state="pending"] { --c: var(--dsw-alias-state-business-primary, #58a6ff); }
.dshvm-mic[data-state="on"] { --c: var(--dsw-alias-state-success-primary, #2ea043); }
.dshvm-mic[data-state="hold"] { --c: var(--dsw-alias-state-business-primary, #58a6ff); }
.dshvm-mic[data-state="holding"] { --c: var(--dsw-alias-state-error-primary, #f85149); }
.dshvm-mic[data-state="reading"] { --c: var(--dsw-alias-state-business-primary, #58a6ff); }
.dshvm-mic[data-state="waiting"], .dshvm-mic[data-state="ending"] { --c: var(--dsw-alias-label-tertiary, #8b949e); }
.dshvm-mic[data-state]:not([data-state="off"]) { color: var(--c); background: color-mix(in srgb, var(--c) 13%, transparent); }
.dshvm-mic[data-state="on"], .dshvm-mic[data-state="reading"] { box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 10%, transparent); }
.dshvm-mic[data-state]:not([data-state="off"]):hover { background: color-mix(in srgb, var(--c) 20%, transparent); }
.dshvm-eq { display: inline-flex; align-items: center; justify-content: center; gap: 2px; width: 16px; height: 16px; pointer-events: none; }
.dshvm-eq i { display: block; width: 3px; border-radius: 2px; background: currentColor; }
.dshvm-eq-out { gap: 1.5px; }
.dshvm-eq-out i { width: 2px; }
/* Call UI: small live orb inside the composer voice button. */
.dshvm-mini-orb { display: block; width: 18px; height: 18px; border-radius: 999px; pointer-events: none;
  background: conic-gradient(from 0deg, #4f7cff, #8fb6ff, #b9a4ff, #5fe0d0, #4f7cff);
  box-shadow: 0 0 8px rgba(79, 124, 255, 0.55); animation: dshvm-mini-orb 2.4s linear infinite; }
.dshvm-mini-orb[data-speaking] { background: conic-gradient(from 0deg, #ff7a2f, #ffb36b, #ff5f8f, #ff7a2f);
  box-shadow: 0 0 10px rgba(255, 122, 47, 0.6); animation-duration: 1.2s; }
@keyframes dshvm-mini-orb { 0% { transform: rotate(0deg) scale(0.88) } 50% { transform: rotate(180deg) scale(1) } 100% { transform: rotate(360deg) scale(0.88) } }
@media (prefers-reduced-motion: reduce) { .dshvm-mini-orb { animation: none } }
.dshvm-mic-dot { position: absolute; top: 0; width: 7px; height: 7px; border-radius: 999px; pointer-events: none;
  box-shadow: 0 0 0 2px var(--dsw-specific-input-major, transparent); }
.dshvm-mic-dot[data-kind="vad"] { right: 0; background: var(--dsw-alias-state-warn-primary, #d29922); }
.dshvm-mic-dot[data-kind="error"] { left: 0; background: var(--dsw-alias-state-error-primary, #f85149); }
.dshvm-mic-timer { position: absolute; left: 50%; top: calc(100% + 2px); transform: translateX(-50%); padding: 0 3px; border-radius: 4px;
  background: var(--dsw-specific-input-major, transparent); font-size: 9.5px; line-height: 12px; color: var(--dsw-alias-label-tertiary, #8b949e);
  font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
.dshvm-mic-group { display: inline-flex; align-items: center; gap: 2px; position: relative; flex: none; }
.dshvm-mic-more {
  /* Call UI: the More (\u22EF) menu is visible on every device, not only touch screens. */
  display: inline-grid; width: 26px; height: 34px; padding: 0; border: none; border-radius: 999px;
  background: transparent; color: var(--dsw-alias-label-tertiary, #8b949e); cursor: pointer;
  place-items: center; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.dshvm-mic-more:hover, .dshvm-mic-more[aria-expanded="true"] {
  background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14));
  color: var(--dsw-alias-label-primary, inherit);
}
.dshvm-mic-more:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #58a6ff); outline-offset: -2px; }
@media (pointer: coarse), (hover: none) { .dshvm-mic-more { display: inline-grid; } }
.dshvm-spin { animation: dshvm-spin 0.9s linear infinite; }
.dshvm-menu { display: flex; flex-direction: column; gap: 2px; padding: 6px; border-radius: 10px;
  max-height: calc(100vh - 16px); max-height: calc(100dvh - 16px); overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-3, #fff); border: 1px solid var(--dsw-alias-border-l2, rgba(139,148,158,.35));
  box-shadow: 0 8px 24px rgba(15, 17, 21, 0.14); color: var(--dsw-alias-label-primary, #1f2328);
  font-family: inherit; font-size: 12px; animation: dshvm-fadein 0.12s ease; }
.dshvm-menu-label { padding: 2px 8px 4px; font-size: 11px; color: var(--dsw-alias-label-tertiary, #8b949e); }
.dshvm-menu-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 5px 8px;
  border: none; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; font: inherit; font-size: 12px; text-align: left; }
.dshvm-menu-item:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14)); }
.dshvm-menu-item:focus-visible { background: var(--dsw-alias-interactive-bg-hover, rgba(139,148,158,.14)); outline: 1.5px solid var(--dsw-alias-state-business-primary, #58a6ff); outline-offset: -1.5px; }
.dshvm-menu-item:disabled { opacity: .45; cursor: default; }
.dshvm-menu-item:disabled:hover { background: transparent; }
@media (pointer: coarse) { .dshvm-menu-item { padding: 9px 10px; font-size: 13px; } }
.dshvm-menu-check { color: var(--dsw-alias-state-business-primary, #58a6ff); font-size: 11px; }
.dshvm-menu-sep { height: 1px; margin: 4px 2px; background: var(--dsw-alias-border-l1, rgba(139,148,158,.25)); }
.dshvm-statusbar-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 120px; min-width: 0; line-height: 18px; }
@media (max-width: 520px) {
  .dshvm-statusbar-text { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
}
@media (prefers-reduced-motion: reduce) { .dshvm-spin, .dshvm-menu, .dshvm-eq-bar { animation: none !important; } }
`;
      document.head.appendChild(el);
      styleEl = el;
    }
    return () => {
      styleRefCount = Math.max(0, styleRefCount - 1);
      if (styleRefCount === 0 && styleEl) {
        styleEl.remove();
        styleEl = null;
      }
    };
  }, []);
}
var noopSelectorHook = (_sel) => void 0;
var IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
var ONCE_SETTLE_MS = 1200;
var ONCE_NO_START_MS = 3e4;
var ONCE_STALL_MS = 1e4;
function MicMenu({
  scope,
  anchor,
  ignoreTarget,
  onClose,
  onReplayLast,
  onReplayTurn,
  canReplay,
  canReplayTurn
}) {
  const modeGroupId = React2.useId();
  const readGroupId = React2.useId();
  const [snap, setSnap] = (0, import_react10.useState)(() => scope.getSnapshot());
  (0, import_react10.useEffect)(() => scope.subscribe(() => setSnap({ ...scope.getSnapshot() })), [scope]);
  const menuRef = (0, import_react10.useRef)(null);
  const [adj, setAdj] = (0, import_react10.useState)(null);
  (0, import_react10.useEffect)(() => {
    const id = requestAnimationFrame(() => {
      const el = menuRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw2 = window.visualViewport?.width ?? window.innerWidth;
      const vh2 = window.visualViewport?.height ?? window.innerHeight;
      const next = clampMenuRect({
        menuW: el.offsetWidth || 208,
        menuH: el.offsetHeight || 0,
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        vw: vw2,
        vh: vh2
      });
      if (next.dx !== 0 || next.dy !== 0 || next.w !== 0) setAdj(next);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  (0, import_react10.useEffect)(() => {
    menuRef.current?.querySelector("button")?.focus();
    const onDown = (e) => {
      if (e.target instanceof Node) {
        if (menuRef.current?.contains(e.target)) return;
        if (ignoreTarget?.contains(e.target)) return;
      }
      onClose(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose(true);
        return;
      }
      if (e.key === "Tab") {
        onClose(false);
        return;
      }
      if (e.key === "Home" || e.key === "End") {
        const items2 = Array.from(menuRef.current?.querySelectorAll("button") ?? []);
        if (items2.length > 0) {
          e.preventDefault();
          items2[e.key === "Home" ? 0 : items2.length - 1]?.focus();
        }
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const items = Array.from(menuRef.current?.querySelectorAll("button") ?? []);
      const i = items.indexOf(document.activeElement);
      const next = menuFocusIndex(i, items.length, e.key === "ArrowDown" ? 1 : -1);
      if (next >= 0) items[next]?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [onClose, ignoreTarget]);
  const v = snap.value ?? {};
  const width = 208;
  const vw = typeof window !== "undefined" ? window.visualViewport?.width ?? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.visualViewport?.height ?? window.innerHeight : 768;
  const r = anchor?.getBoundingClientRect();
  const below = !r || r.top < 340;
  const pos = {
    position: "fixed",
    zIndex: 9999,
    width: adj?.w || width,
    left: r ? Math.max(8, Math.min(vw - width - 8, Math.round(r.right - width))) : 8,
    ...below ? { top: r ? Math.round(r.bottom + 8) : 96 } : { bottom: Math.round(vh - r.top + 8) },
    ...adj && (adj.dx !== 0 || adj.dy !== 0) ? { transform: `translate(${adj.dx}px, ${adj.dy}px)` } : null
  };
  const item = (role2, checked, label, onPick) => /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("button", { type: "button", role: role2, "aria-checked": checked, className: "dshvm-menu-item", onClick: onPick, children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dshvm-menu-check", "aria-hidden": "true", children: checked ? "\u2713" : "" })
  ] }, label);
  const action = (key, label, onPick, disabled = false) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", role: "menuitem", className: "dshvm-menu-item", disabled, onClick: onPick, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: label }) }, key);
  const set2 = (field, value) => {
    void Promise.resolve(scope.set(field, value)).then((ok) => {
      if (ok !== false && (field === "mode" || field === "autoSend")) {
        try {
          window.dispatchEvent(new Event("dshvm-settings-changed"));
        } catch {
        }
      }
    });
  };
  const mode = v.mode === "hold" || v.mode === "once" ? v.mode : "toggle";
  const read = v.readAloud === "always" || v.readAloud === "off" ? v.readAloud : "voice";
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { ref: menuRef, className: "dshvm-menu", role: "menu", "aria-label": t("stateVoiceMode"), style: pos, children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { role: "group", "aria-labelledby": modeGroupId, children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { id: modeGroupId, className: "dshvm-menu-label", children: t("modeLabel") }),
      ["toggle", "hold", "once"].map(
        (m) => item("menuitemradio", mode === m, t(m === "toggle" ? "modeToggle" : m === "hold" ? "modeHold" : "modeOnce"), () => set2("mode", m))
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "dshvm-menu-sep", role: "separator" }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { role: "group", "aria-labelledby": readGroupId, children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { id: readGroupId, className: "dshvm-menu-label", children: t("readAloudLabel") }),
      ["voice", "always", "off"].map(
        (m) => item("menuitemradio", read === m, t(m === "voice" ? "readAloudVoice" : m === "always" ? "readAloudAlways" : "readAloudOff"), () => set2("readAloud", m))
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "dshvm-menu-sep", role: "separator" }),
    item("menuitemcheckbox", v.showCaptions !== false, t("showCaptionsLabel"), () => set2("showCaptions", v.showCaptions === false)),
    item("menuitemcheckbox", v.showStatusBar !== false, t("showStatusBarLabel"), () => set2("showStatusBar", v.showStatusBar === false)),
    item("menuitemcheckbox", v.autoSend !== false, t("autoSendLabel"), () => set2("autoSend", v.autoSend === false)),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "dshvm-menu-sep", role: "separator" }),
    action("replay-last", t("replayLastLabel"), onReplayLast, !canReplay || read === "off"),
    action("replay-turn", t("replayTurnLabel"), onReplayTurn, !canReplayTurn || read === "off")
  ] });
}
function MicButton({
  bus,
  scope,
  sessionId,
  useSession,
  useInput,
  inputActions
}) {
  useLang();
  const [local, setLocal] = (0, import_react10.useState)("off");
  const localRef = (0, import_react10.useRef)("off");
  const sidRef = (0, import_react10.useRef)(sessionId);
  const prevSidRef = (0, import_react10.useRef)(sessionId);
  const engineRef = (0, import_react10.useRef)(null);
  (0, import_react10.useEffect)(
    () => bus.subscribe(({ ui }) => {
      const e = engineRef.current;
      const want = ui.micMuted === true;
      if (e && e.micMuted !== want) e.setMicMuted(want);
    }),
    [bus]
  );
  const micReadyRef = (0, import_react10.useRef)(false);
  const hostEnteredRef = (0, import_react10.useRef)(false);
  const enterEpochRef = (0, import_react10.useRef)(0);
  const actionsRef = (0, import_react10.useRef)(inputActions);
  const submitTimerRef = (0, import_react10.useRef)(null);
  const autoSendTimerRef = (0, import_react10.useRef)(null);
  const idleTimerRef = (0, import_react10.useRef)(null);
  const idleWarnTimerRef = (0, import_react10.useRef)(null);
  const idleWarnActiveRef = (0, import_react10.useRef)(false);
  const idleClearErrorRef = (0, import_react10.useRef)(null);
  const idleUserActivityAtRef = (0, import_react10.useRef)(Date.now());
  const runningRef = (0, import_react10.useRef)(false);
  const mountedRef = (0, import_react10.useRef)(true);
  const holdCtrlRef = (0, import_react10.useRef)(false);
  const manualHoldRef = (0, import_react10.useRef)(false);
  const breakRef = (0, import_react10.useRef)(null);
  const pausedForHiddenRef = (0, import_react10.useRef)(false);
  const hiddenFlushRef = (0, import_react10.useRef)(null);
  const focusOwnerRef = (0, import_react10.useRef)(null);
  if (focusOwnerRef.current === null) focusOwnerRef.current = `mic-${++focusOwnerSeq}`;
  const focusOwner = focusOwnerRef.current;
  const onceRef = (0, import_react10.useRef)(null);
  const [onceWaiting, setOnceWaiting] = (0, import_react10.useState)(false);
  const [onceEnding, setOnceEnding] = (0, import_react10.useState)(false);
  const toggleHistRef = (0, import_react10.useRef)([]);
  const bootNow = () => bus.ui.boot ?? {
    basePath: "/voice-mode",
    silenceMs: 1500,
    interruptLevel: 0,
    idleTimeoutMinutes: 5,
    autoSend: true,
    autoResume: false,
    mode: "toggle",
    readAloud: "voice",
    showCaptions: true,
    showStatusBar: true,
    // 批 7O（ADR-0006）：bootNow 兜底默认与 VOICE_SETTINGS_DEFAULTS 对齐为 detect。
    bargeInMode: "detect",
    echoGateDb: 6,
    shortcut: "Ctrl+Shift+V",
    composerShortcut: "Alt+Enter",
    wakeWord: "",
    toolBeep: false,
    captionFontSize: 0,
    captionMaxWidth: 1,
    backchannelYield: true,
    // Issue #15 批 1 / ADR-0012：打断语音抢救默认 true。
    bargeInSalvage: true,
    llmCorrect: false,
    yieldMs: 1500,
    // 批 B：5 ASR 字段默认值，与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐（plan §12 批 B 周全修复）。
    senseITN: true,
    senseVoice: true
  };
  useVoiceCss();
  const [, bumpUi] = (0, import_react10.useState)(0);
  const uiKeyRef = (0, import_react10.useRef)("");
  (0, import_react10.useEffect)(
    () => bus.subscribe(({ active, ui: u }) => {
      const key = `${active}|${u.state}|${u.error ?? ""}|${u.notice ?? ""}|${u.mode}|${u.wakeWord}|${u.ttsNotice ?? ""}|${u.playing}|${u.turn}|${u.sseDown}|${u.idleWarn}|${u.isSpeech}|${u.boot?.showStatusBar}`;
      if (key === uiKeyRef.current) return;
      uiKeyRef.current = key;
      bumpUi((t3) => t3 + 1);
    }),
    [bus]
  );
  const setLocalMode = (m) => {
    localRef.current = m;
    setLocal(m);
  };
  let versionNoticeShown = false;
  const fetchConfig = async () => {
    try {
      const res = await fetch(`${location.origin}${BASE_PATH6}/config`, { signal: AbortSignal.timeout(TOGGLE_TIMEOUT_MS) });
      if (!res.ok) return bootNow();
      const c = await res.json();
      try {
        const clientTag = String(BUILD_TAG);
        const hostTag = typeof c.buildTag === "string" ? c.buildTag : "";
        if (!versionNoticeShown && isVersionMismatch(clientTag, hostTag)) {
          versionNoticeShown = true;
          const msg = versionMismatchText(t("versionMismatchNotice"), clientTag, hostTag);
          bus.setNotice(msg);
          debugLog("version-mismatch", { client: clientTag, host: hostTag });
          console.warn(`[dsh-voice-mode] ${msg}`);
        }
      } catch {
      }
      const cur = bootNow();
      const next = {
        basePath: c.basePath ?? cur.basePath,
        silenceMs: c.silenceMs ?? cur.silenceMs,
        interruptLevel: c.interruptLevel ?? cur.interruptLevel,
        idleTimeoutMinutes: c.idleTimeoutMinutes ?? cur.idleTimeoutMinutes,
        autoSend: c.autoSend ?? cur.autoSend,
        autoResume: c.autoResume === true,
        mode: c.mode === "hold" || c.mode === "once" ? c.mode : "toggle",
        ...displaySettings(c),
        bargeInMode: c.bargeInMode === "manual" ? "manual" : c.bargeInMode === "detect" ? "detect" : "auto",
        echoGateDb: typeof c.echoGateDb === "number" ? Math.min(12, Math.max(3, c.echoGateDb)) : cur.echoGateDb,
        shortcut: typeof c.shortcut === "string" ? c.shortcut : cur.shortcut,
        composerShortcut: typeof c.composerShortcut === "string" ? c.composerShortcut : cur.composerShortcut,
        wakeWord: typeof c.wakeWord === "string" ? c.wakeWord : cur.wakeWord,
        toolBeep: c.toolBeep === true,
        // 批 3：fetchConfig 是白名单拼接（plan §5.2 措辞「通用透传」与此处源码不符——见 commit message）
        captionFontSize: c.captionFontSize === 1 || c.captionFontSize === 2 || c.captionFontSize === 3 ? c.captionFontSize : 0,
        captionMaxWidth: c.captionMaxWidth === 0 || c.captionMaxWidth === 2 ? c.captionMaxWidth : 1,
        // 批 5：同模式（plan §7.2 表漏列 fetchConfig 字段透传，类批 3 captionFontSize 集成层补丁）
        backchannelYield: c.backchannelYield !== false,
        // Issue #15 批 1 / ADR-0012：打断语音抢救透传（同 backchannelYield 模式）。
        bargeInSalvage: c.bargeInSalvage !== false,
        llmCorrect: c.llmCorrect === true,
        ...c.statusSpeech === true ? { statusSpeech: true } : {},
        ...c.voiceGuard === true ? { voiceGuard: true } : {},
        ...c.voiceRouter === true ? { voiceRouter: true } : {},
        ...c.deviceTuning === true ? { deviceTuning: true } : {},
        ...c.transport === "ws" ? { transport: "ws" } : {},
        .../* @__PURE__ */ ((m) => m ? { mobile: m } : {})(parseMobileBoot(c.mobile)),
        .../* @__PURE__ */ ((w) => w ? { mayaWake: w } : {})(parseMayaWakeBoot(c.mayaWake)),
        // 批 G 任务 3：让位窗口时长（500-3000ms）；类型校验严格 + 默认值兜底。
        yieldMs: typeof c.yieldMs === "number" && c.yieldMs >= 500 && c.yieldMs <= 3e3 ? c.yieldMs : 1500,
        // 批 B：5 ASR 字段透传（host /config handler 在 c2120d9 已透传 4 字段，本批补 senseVoice + 客户端白名单对齐）。
        // 类型校验严格 + 默认值兜底，与 src/index.ts VOICE_SETTINGS_DEFAULTS 对齐（plan §12 批 B 周全修复）。
        senseITN: c.senseITN === false ? false : true,
        senseVoice: c.senseVoice === false ? false : true,
        // P1-2：引擎/预设透传（探针用；不改既有行为，缺省 undefined 时探针退回设置快照）。
        ttsEngine: c.ttsEngine,
        openaiPreset: typeof c.openaiPreset === "string" ? c.openaiPreset : "",
        voice: typeof c.voice === "string" ? c.voice : cur.voice,
        rate: typeof c.rate === "number" ? c.rate : cur.rate,
        // 2026-11-20 UX：云朗读鉴权状态（缺 Key 时进模式常驻提示，不必等一轮无声）。
        ttsNeedsKey: c.ttsNeedsKey === true,
        ttsKeyPresent: c.ttsKeyPresent === true
      };
      if (next.shortcut && !parseShortcut(next.shortcut)) bus.setNotice(tk("shortcutInvalid"));
      bus.setUi({ boot: next, mode: next.mode, wakeWord: next.wakeWord || next.mayaWake?.label || "" });
      setRuntimeBoot(next);
      bus.setWsTransport?.(next.transport === "ws");
      return next;
    } catch {
      return bootNow();
    }
  };
  const idleBusyNow = () => idleBusy({
    playing: bus.ui.playing,
    turn: bus.ui.turn,
    running: runningRef.current,
    hidden: document.hidden
  });
  const clearIdle = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (idleWarnTimerRef.current) {
      clearTimeout(idleWarnTimerRef.current);
      idleWarnTimerRef.current = null;
    }
    if (idleClearErrorRef.current) {
      clearTimeout(idleClearErrorRef.current);
      idleClearErrorRef.current = null;
    }
    if (idleWarnActiveRef.current) {
      idleWarnActiveRef.current = false;
      bus.setUi({ idleWarn: false });
    }
  };
  const resetIdle = (userActivity = true) => {
    clearIdle();
    if (userActivity) idleUserActivityAtRef.current = Date.now();
    const idleMs = (bootNow().idleTimeoutMinutes > 0 ? bootNow().idleTimeoutMinutes : 10) * 60 * 1e3;
    if (idleMs > 3e4) {
      idleWarnTimerRef.current = setTimeout(() => {
        idleWarnTimerRef.current = null;
        const action = idleAction({
          busy: idleBusyNow(),
          warn: true,
          sinceUserActivityMs: Date.now() - idleUserActivityAtRef.current
        });
        if (action === "renew") {
          resetIdle(false);
          return;
        }
        idleWarnActiveRef.current = true;
        bus.setUi({ idleWarn: true });
      }, idleMs - 3e4);
    }
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      const sid = sidRef.current;
      if (localRef.current === "on" && sid) {
        const action = idleAction({
          busy: idleBusyNow(),
          warn: false,
          sinceUserActivityMs: Date.now() - idleUserActivityAtRef.current
        });
        if (action === "renew") {
          resetIdle(false);
          return;
        }
        const quitMsg = t("idleTimeoutQuit");
        void exitModeRef.current("idle").then(() => {
          bus.setUi({ error: bus.ui.error ?? quitMsg });
          const prevClearError = idleClearErrorRef.current;
          if (prevClearError) clearTimeout(prevClearError);
          idleClearErrorRef.current = setTimeout(() => {
            idleClearErrorRef.current = null;
            if (bus.ui.error === quitMsg) bus.setUi({ error: null });
          }, 3e3);
        }).catch(() => {
        });
      }
    }, idleMs);
  };
  (0, import_react10.useEffect)(() => {
    return bus.subscribe(() => {
      const sid = sidRef.current;
      if (localRef.current !== "on") return;
      if (bus.activeSessionId !== sid) {
        setLocalMode("off");
        clearIdle();
        cancelPendingSubmit();
        cancelAutoSend();
        clearBreakTimer();
        if (breakDotsTimerRef.current) {
          clearTimeout(breakDotsTimerRef.current);
          breakDotsTimerRef.current = null;
        }
        setHolding(false);
        isSpeechTrueCount = 0;
        isSpeechFalseRun = 0;
        submitInFlightRef.current = false;
        correctCycleRef.current++;
        clearOnce();
        breakRef.current = null;
        manualHoldRef.current = false;
        holdCtrlRef.current = false;
        const engine = engineRef.current;
        engineRef.current = null;
        micReadyRef.current = false;
        hostEnteredRef.current = false;
        if (engine) void engine.stop();
        bus.resetTelemetry();
        bus.setUi({ state: "idle", partial: "", levels: [], botLevels: [], error: null, model: null, ttsNotice: null, isSpeech: void 0 });
      }
    });
  }, [bus]);
  const cancelPendingSubmit = () => {
    if (submitTimerRef.current) {
      clearInterval(submitTimerRef.current);
      submitTimerRef.current = null;
    }
  };
  const cancelAutoSend = () => {
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
  };
  const correctDraft = async (text) => {
    const hint = t("correctFixing");
    bus.setUi({ notice: hint });
    try {
      const r = await fetch(`${location.origin}${BASE_PATH6}/correct`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, lang: activeLocale() === "en" ? "en" : "zh" }),
        signal: AbortSignal.timeout(12e3)
        // 上限 12s——超时按原文发，不等纠错
      });
      if (bus.ui.notice === hint) bus.setUi({ notice: null });
      if (!r.ok) return text;
      const out = await r.json();
      const corrected = typeof out.text === "string" ? out.text.trim() : "";
      return corrected || text;
    } catch (e) {
      if (bus.ui.notice === hint) bus.setUi({ notice: null });
      if (e instanceof DOMException && e.name === "TimeoutError") bus.setNotice(t("correctAbandoned"));
      return text;
    }
  };
  const submitDraftNow = (expectedText) => {
    cancelPendingSubmit();
    const actions = actionsRef.current;
    const submitFn = actions?.submit;
    if (typeof submitFn !== "function") {
      submitInFlightRef.current = false;
      return;
    }
    const draftSnapshot = (expectedText ?? draftRef.current).trim();
    if (!draftSnapshot) {
      submitInFlightRef.current = false;
      return;
    }
    const runSubmit = (submitText) => {
      submitInFlightRef.current = true;
      if (bootNow().mode === "once") beginOnceWait();
      const snapshot2 = submitText.trim() || draftSnapshot;
      let wroteBack = false;
      if (snapshot2 !== draftSnapshot && typeof actions?.setDraft === "function") {
        try {
          actions.setDraft(snapshot2);
          wroteBack = true;
        } catch {
        }
      }
      const submitViaQueue = () => {
        const doSubmit = () => {
          try {
            const r = submitFn();
            if (r && typeof r.then === "function") {
              r.catch(() => {
                bus.setUi({ error: t("sendFailKept") });
              });
            }
          } catch {
            bus.setUi({ error: t("sendFailKept") });
          }
        };
        doSubmit();
        let retryCount = 0;
        submitTimerRef.current = setInterval(() => {
          retryCount++;
          const phase = phaseRef.current;
          if (retryCount > 3 || phase === "submitting" || phase === "adjudicating" || draftRef.current.trim() !== (wroteBack ? snapshot2 : draftSnapshot)) {
            cancelPendingSubmit();
            return;
          }
          doSubmit();
        }, 500);
      };
      const sid = sidRef.current;
      if (sid && shouldSteerSubmit(runningRef.current, snapshot2)) {
        void bus.steerSubmit(sid, snapshot2).then((delivered) => {
          if (delivered) {
            if (draftRef.current.trim() === (wroteBack ? snapshot2 : draftSnapshot)) {
              try {
                actions?.setDraft?.("");
              } catch {
              }
            }
            return;
          }
          submitViaQueue();
        }).catch(() => submitViaQueue());
        return;
      }
      submitViaQueue();
    };
    const routeSid = sidRef.current;
    if (bootNow().voiceRouter === true && typeof bus.routeQuery === "function" && routeSid && !draftSnapshot.startsWith("/")) {
      if (routePassRef.current === draftSnapshot) {
        routePassRef.current = null;
        statusPassRef.current = draftSnapshot;
      } else {
        void bus.routeQuery(routeSid, draftSnapshot).then((reply) => {
          if (draftRef.current.trim() !== draftSnapshot) return;
          if (!reply || !reply.handled) {
            routePassRef.current = draftSnapshot;
            submitDraftNow(draftSnapshot);
            return;
          }
          try {
            actions?.setDraft?.("");
          } catch {
          }
          if (reply.route !== "control") return;
          if (reply.action === "stop") bus.stopReading(false);
          else if (reply.action === "louder") bus.stepVolume?.(1);
          else if (reply.action === "quieter") bus.stepVolume?.(-1);
          else if (reply.action === "new-session" || reply.action === "switch-session" || reply.action === "tell-session") {
            void bus.sessionAction?.(reply, routeSid).then((notice) => {
              if (notice) bus.setNotice(notice);
            });
          }
        });
        return;
      }
    }
    const statusSid = sidRef.current;
    if (bootNow().statusSpeech === true && typeof bus.statusQuery === "function" && statusSid && shouldSteerSubmit(runningRef.current, draftSnapshot)) {
      if (statusPassRef.current === draftSnapshot) {
        statusPassRef.current = null;
      } else {
        void bus.statusQuery(statusSid, draftSnapshot).catch(() => false).then((answered) => {
          if (draftRef.current.trim() !== draftSnapshot) return;
          if (!answered) {
            statusPassRef.current = draftSnapshot;
            submitDraftNow(draftSnapshot);
            return;
          }
          try {
            actions?.setDraft?.("");
          } catch {
          }
        });
        return;
      }
    }
    const guardSid = sidRef.current;
    if (bootNow().voiceGuard === true && typeof bus.voicePolicy === "function" && guardSid) {
      if (policyPassRef.current === draftSnapshot) {
        policyPassRef.current = null;
      } else if (bus.ui.voiceHold) {
        bus.setUi({ voiceHold: { ...bus.ui.voiceHold, text: draftSnapshot } });
        bus.voicePolicyDecision?.(guardSid, draftSnapshot, "held");
        return;
      } else {
        void bus.voicePolicy(guardSid, draftSnapshot).then((d) => {
          if (draftRef.current.trim() !== draftSnapshot) return;
          if (!d.hold) {
            policyPassRef.current = draftSnapshot;
            if (bootNow().statusSpeech === true) statusPassRef.current = draftSnapshot;
            submitDraftNow(draftSnapshot);
            return;
          }
          bus.setUi({ voiceHold: { text: draftSnapshot, reason: d.reason ?? "unchecked", matched: d.matched } });
        });
        return;
      }
    }
    if (bootNow().llmCorrect === true && !draftSnapshot.startsWith("/")) {
      const myCycle = ++correctCycleRef.current;
      void correctDraft(draftSnapshot).then((finalText) => {
        if (correctCycleRef.current !== myCycle) return;
        if (submitInFlightRef.current) return;
        if (draftRef.current.trim() !== draftSnapshot) return;
        if (engineRef.current?.state === "speech") return;
        runSubmit(finalText);
      });
      return;
    }
    runSubmit(draftSnapshot);
  };
  const scheduleAutoSend = () => {
    cancelAutoSend();
    autoSendTimerRef.current = setTimeout(() => {
      autoSendTimerRef.current = null;
      const eng = engineRef.current;
      if (eng && (eng.state === "speech" || eng.holding)) return;
      if (bus.ui.playing) return;
      if (bootNow().autoSend === false) {
        if (bootNow().mode === "once") void exitModeRef.current("manual");
        return;
      }
      submitDraftNow();
    }, AUTO_SEND_EXTRA_MS);
  };
  const clearOnce = () => {
    const o = onceRef.current;
    if (!o) return;
    onceRef.current = null;
    clearTimeout(o.noStart);
    if (o.settle) clearTimeout(o.settle);
    if (o.stall) clearTimeout(o.stall);
    setOnceWaiting(false);
    setOnceEnding(false);
  };
  const checkOnce = () => {
    const o = onceRef.current;
    if (!o) return;
    const running = useSession ? runningRef.current : bus.ui.turn === "agent-speaking";
    if (running) o.sawRun = true;
    const quiet = o.sawRun && !running && !bus.ui.playing;
    const done = onceFinished(o, running, bus.ui.ttsDrained === true && !bus.hasHeldAudio(), bus.ui.playing);
    if (done && !o.settle) {
      setOnceEnding(true);
      o.settle = setTimeout(() => {
        if (onceRef.current === o) void exitModeRef.current("manual");
      }, ONCE_SETTLE_MS);
    } else if (!done && o.settle) {
      setOnceEnding(false);
      clearTimeout(o.settle);
      o.settle = null;
    }
    if (quiet && !o.stall) {
      o.stall = setTimeout(() => {
        if (onceRef.current === o) void exitModeRef.current("manual");
      }, ONCE_STALL_MS);
    } else if (!quiet && o.stall) {
      clearTimeout(o.stall);
      o.stall = null;
    }
  };
  const beginOnceWait = () => {
    if (onceRef.current || localRef.current !== "on") return;
    cancelAutoSend();
    clearIdle();
    const o = {
      sawRun: false,
      settle: null,
      stall: null,
      noStart: setTimeout(() => {
        if (onceRef.current === o && !o.sawRun) void exitModeRef.current("manual");
      }, ONCE_NO_START_MS)
    };
    onceRef.current = o;
    setOnceWaiting(true);
    void engineRef.current?.stop();
    bus.setUi({ partial: "", levels: [], isSpeech: void 0, ttsDrained: false });
    checkOnce();
  };
  const exitMode = async (reason, overrideSid) => {
    if (localRef.current === "off") return;
    const sid = overrideSid ?? sidRef.current;
    pendingHoldRef.current = false;
    pendingHoldReleaseRef.current = false;
    clearHoldExit();
    setLocalMode("off");
    hostEnteredRef.current = false;
    clearOnce();
    clearIdle();
    cancelPendingSubmit();
    cancelAutoSend();
    submitInFlightRef.current = false;
    correctCycleRef.current++;
    isSpeechTrueCount = 0;
    isSpeechFalseRun = 0;
    if (breakDotsTimerRef.current) {
      clearTimeout(breakDotsTimerRef.current);
      breakDotsTimerRef.current = null;
    }
    fixtureRecorder.save("exit");
    breakRef.current = null;
    manualHoldRef.current = false;
    clearBreakTimer();
    setHolding(false);
    const engine = engineRef.current;
    engineRef.current = null;
    micReadyRef.current = false;
    const isSessionSwitch = Boolean(overrideSid && overrideSid !== sidRef.current);
    if (engine) {
      if (isSessionSwitch && typeof engine.flushAndStop === "function") {
        await engine.flushAndStop(2500);
      } else {
        await engine.stop();
      }
    }
    bus.resetTelemetry();
    bus.setUi({ state: "idle", partial: "", levels: [], error: null, model: null, ttsNotice: null, isSpeech: void 0 });
    if (sid) await bus.exit(sid, reason === "typing");
  };
  const cancelPending = () => {
    enterEpochRef.current++;
    void exitModeRef.current("manual");
  };
  const enterMode = async () => {
    const sid = sidRef.current;
    if (!sid || localRef.current !== "off") return;
    isSpeechTrueCount = 0;
    isSpeechFalseRun = 0;
    micReadyRef.current = false;
    hostEnteredRef.current = false;
    setLocalMode("pending");
    const myEnter = ++enterEpochRef.current;
    try {
      const entered = await bus.enter(sid);
      if (!mountedRef.current || enterEpochRef.current !== myEnter) {
        if (entered.ok && localRef.current === "off") void bus.exit(sid);
        return;
      }
      if (!entered.ok) {
        setLocalMode("off");
        if (!entered.preempted) {
          bus.setUi({
            error: entered.error ?? t("enterFail")
          });
        }
        return;
      }
      hostEnteredRef.current = true;
      const cfg = await fetchConfig();
      if (enterEpochRef.current !== myEnter) {
        if (localRef.current === "off") void bus.exit(sid);
        return;
      }
      const deviceProfile = cfg.deviceTuning === true ? await detectDeviceProfile(navigator) : null;
      if (deviceProfile && enterEpochRef.current !== myEnter) {
        if (localRef.current === "off") void bus.exit(sid);
        return;
      }
      const basePath = cfg.basePath;
      if (cfg.readAloud !== "off" && cfg.ttsNeedsKey === true && cfg.ttsKeyPresent === false) {
        bus.setUi({ notice: t("ttsKeyMissingNotice") });
      } else if (bus.ui.notice === t("ttsKeyMissingNotice")) {
        bus.setUi({ notice: null });
      }
      const silenceMs = cfg.silenceMs;
      const interruptLevel = cfg.interruptLevel;
      const tuned = applyBargeInFloors(
        { echoGateDb: cfg.echoGateDb, confirmFrames: INT_CONFIRM_FRAMES[interruptLevel] ?? 2 },
        deviceProfile ? bargeInFloors(deviceProfile) : { echoGateDb: 0, confirmFrames: 0 }
      );
      const confirmFrames = tuned.confirmFrames;
      try {
        const snap = scope?.getSnapshot?.();
        const sv = snap && snap.status === "ready" && snap.value ? snap.value : {};
        const eng = typeof cfg.ttsEngine === "string" ? cfg.ttsEngine : typeof sv.ttsEngine === "string" ? sv.ttsEngine : "";
        let pv = resolvePresetVoice(cfg.voice, null);
        if (!pv && typeof sv.voice === "string") pv = sv.voice.trim();
        const presetId = typeof cfg.openaiPreset === "string" && cfg.openaiPreset ? cfg.openaiPreset : typeof sv.openaiPreset === "string" ? sv.openaiPreset : "";
        const readAloudOff = (typeof cfg.readAloud === "string" ? cfg.readAloud : sv.readAloud) === "off";
        const probeTtlMs = 10 * 60 * 1e3;
        if (!readAloudOff && isCloudEngine(eng)) {
          if (eng === "openai") {
            pv = resolvePresetVoice(pv, presetId ? await fetchPresetVoice(presetId) : null);
          }
        }
        const probeKey = `dshvm:ttsProbeAt:${eng}:${presetId}:${pv}`;
        let recentProbe = false;
        try {
          const at = Number(sessionStorage.getItem(probeKey) ?? "0");
          recentProbe = Number.isFinite(at) && at > 0 && Date.now() - at < probeTtlMs;
        } catch {
        }
        if (!readAloudOff && !recentProbe && isCloudEngine(eng) && !pv) {
          debugLog("tts-probe-skip", { reason: "no-voice", engine: eng });
        } else if (!readAloudOff && recentProbe && isCloudEngine(eng)) {
          debugLog("tts-probe-skip", { reason: "throttled", engine: eng });
        }
        if (!readAloudOff && !recentProbe && isCloudEngine(eng) && pv) {
          const markProbe = (ok) => {
            try {
              sessionStorage.setItem(probeKey, String(ok ? Date.now() : Date.now() - probeTtlMs + 2 * 60 * 1e3));
            } catch {
            }
          };
          const rawRate = typeof cfg.rate === "number" ? cfg.rate : typeof sv.rate === "number" ? sv.rate : 1.1;
          const pr = Math.min(2, Math.max(0.5, rawRate));
          const myProbe = enterEpochRef.current;
          const markDown = (msg) => {
            if (enterEpochRef.current !== myProbe || localRef.current === "off") return;
            bus.setUi({ ttsNotice: msg });
          };
          void fetch(`${location.origin}${basePath}/preview`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ voice: pv, rate: pr }),
            signal: AbortSignal.timeout(3e4)
          }).then(async (res) => {
            const skipped = res.status === 429 || res.status === 403;
            if (!res.ok && !skipped) {
              let code = "";
              try {
                const body = await res.json();
                code = typeof body?.code === "string" ? body.code : "";
              } catch {
              }
              markDown(code === "preview_auth" ? t("ttsProbeAuthFail") : t("ttsProbeFail"));
            }
            markProbe(res.ok);
            debugLog("tts-probe", { ok: res.ok, status: res.status, skipped, engine: eng });
          }).catch((e) => {
            markProbe(false);
            debugLog("tts-probe", { ok: false, error: String(e).slice(0, 80), engine: eng });
            markDown(t("ttsProbeFail"));
          });
        }
      } catch {
      }
      let bargeInMode = cfg.bargeInMode;
      let echoRejectStreak = 0;
      debugLog("enter", {
        build: BUILD_TAG,
        mode: cfg.mode,
        bargeInMode,
        echoGateDb: tuned.echoGateDb,
        interruptLevel,
        ...deviceProfile ? { device: `${deviceProfile.form}/${deviceProfile.route}` } : {},
        silenceMs,
        sessionId: sid
      });
      const hardBreak = async () => {
        const resumeOnce = (bootNow().mode === "once" || bootNow().mode === "hold") && onceRef.current !== null;
        if (resumeOnce) {
          clearOnce();
          resetIdle();
        }
        bus.skipAudio();
        bus.unduckAudio();
        cancelAutoSend();
        submitInFlightRef.current = false;
        correctCycleRef.current++;
        bus.setBackchannelHold(0);
        if (runningRef.current && sidRef.current) {
          bus.cancelTurn(sidRef.current);
        }
        const cancelP = fetch(`${location.origin}${BASE_PATH6}/cancel`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          // hold 按压中保留 host ASR 段（松手定稿续传前半句，防吃句）。
          // reason=interrupt：host 据此可收口回合闸门（abandonTurn）——用户打断与
          // 「停止朗读」靠它区分（两者 keepAsr 都可能是 true，载荷本身区分不了）。
          body: cancelPayload({
            sessionId: sidRef.current,
            keepAsr: engineRef.current?.holding === true,
            reason: "interrupt"
          }),
          signal: AbortSignal.timeout(3e3)
        }).catch(() => {
        });
        if (resumeOnce) {
          const eng = engineRef.current;
          void eng?.start().then(() => {
            if (engineRef.current !== eng || localRef.current !== "on" || !mountedRef.current) return;
            if (manualHoldRef.current || toggleHoldRef.current || holdPtrRef.current || holdCtrlRef.current) eng.beginHeld();
          }).catch(() => bus.setUi({ error: t("micUnavailable") }));
        } else if (engineRef.current && !engineRef.current.holding) await engineRef.current.discardSegment();
        await cancelP;
        bus.setUi({ partial: "\u2026" });
        bus.setNotice(t("interruptedNotice"));
        if (breakDotsTimerRef.current) clearTimeout(breakDotsTimerRef.current);
        breakDotsTimerRef.current = setTimeout(() => {
          breakDotsTimerRef.current = null;
          if (bus.ui.partial === "\u2026") bus.setUi({ partial: "" });
        }, 3e3);
      };
      breakRef.current = hardBreak;
      const engine = createAsrEngine(
        {
          silenceMs,
          basePath,
          // once 的采音/断句/唤醒词与 toggle 完全一致，区别只在定稿后的收尾（见 onSegment）
          // Maya patch E2: with the phone push-to-talk pad the mic records only while the pad is held.
          mode: cfg.mode === "hold" || resolveMobile(cfg.mobile, touchDeviceOnce()).pushToTalk ? "hold" : "toggle",
          wakeWord: cfg.wakeWord,
          echoGateDb: tuned.echoGateDb,
          // 批 7N（ADR-0006）：打断方式透传——manual 时 handleAudio 仅在 holdActive 期间入流。
          bargeInMode: cfg.bargeInMode,
          ...cfg.transport === "ws" && bus.asrFetch ? { fetchAsr: bus.asrFetch } : {},
          // Maya patch D1
          echo: bus.echoForAsr(),
          // 回声尾音宽限：playing 或尾音窗口内均视为朗读中，防句播完瞬间的残响漏入 ASR。
          isPlaying: () => bus.ui.playing || Date.now() < bus.playingTailUntil(),
          // I-18：裸播放态（不含尾窗），预录环/抢救种子以它划句边界。
          isPlayingRaw: () => bus.ui.playing,
          // 打断根治阶段二：服务端 Silero VAD 帧级检测下行 → 驱动打断（替代 RMS 能量快
          // 路径）。连续 confirmFrames 次 true（墙钟节拍 100ms/拍，三档确认约 0.3/0.2/0.1s）
          // 判真实人声前沿；仅 AI 朗读中（bus.ui.playing）触发 hardBreak，
          // 防 TTS 回声被 VAD 误判为语音而自打断。
          onIsSpeech: (speech) => {
            fixtureRecorder.noteIsSpeech(speech);
            if (bargeInMode === "manual") return;
            if (!bus.ui.playing) {
              isSpeechTrueCount = 0;
              interruptFirstAt = 0;
              echoRejectStreak = 0;
              bus.setUi({ isSpeech: speech, echoDelayMs: bus.echoDelayMs(), echoLevels: engineRef.current?.echoLevels() });
              return;
            }
            if (speech === true && isSpeechTrueCount === 0) {
              const lv = engineRef.current?.echoLevels();
              debugLog("vad-speech-start", {
                playing: bus.ui.playing,
                delayMs: Math.round(bus.echoDelayMs()),
                floor: lv?.floorRms,
                resid: lv?.residualRms,
                peak: lv?.peakRms
              });
            }
            if (speech === true) {
              isSpeechFalseRun = 0;
              isSpeechTrueCount++;
              if (isSpeechTrueCount === 1) interruptFirstAt = Date.now();
              if (isSpeechTrueCount >= confirmFrames) {
                if (engineRef.current && !engineRef.current.aboveEchoFloor(cfg.echoGateDb ?? 6)) {
                  const lv2 = engineRef.current?.echoLevels();
                  debugLog("echo-gate-reject", {
                    gateDb: cfg.echoGateDb ?? 6,
                    floor: lv2?.floorRms,
                    resid: lv2?.residualRms,
                    peak: lv2?.peakRms,
                    confirmFrames
                  });
                  isSpeechTrueCount = 0;
                  interruptFirstAt = 0;
                  if (++echoRejectStreak === 3) bus.setNotice(tk("echoRejectHint"));
                  return;
                }
                const confirmMs = interruptFirstAt > 0 ? Date.now() - interruptFirstAt : 0;
                const lv = engineRef.current?.echoLevels();
                debugLog("interrupt-trigger", {
                  confirmMs,
                  floor: lv?.floorRms,
                  resid: lv?.residualRms,
                  peak: lv?.peakRms,
                  delayMs: Math.round(bus.echoDelayMs())
                });
                interruptFirstAt = 0;
                isSpeechTrueCount = 0;
                echoRejectStreak = 0;
                fixtureRecorder.mark("interrupt", `confirmMs=${confirmMs}`);
                resetIdle();
                bus.resetTelemetry();
                bus.setUi({ interruptConfirmMs: confirmMs });
                void hardBreak();
              }
            } else {
              isSpeechFalseRun++;
              if (isSpeechFalseRun >= 2) {
                isSpeechFalseRun = 0;
                isSpeechTrueCount = decayConfirmCount(
                  isSpeechTrueCount,
                  () => engineRef.current?.invalidateSalvageSeed()
                );
                if (isSpeechTrueCount === 0) interruptFirstAt = 0;
              }
            }
            bus.setUi({ isSpeech: speech, echoDelayMs: bus.echoDelayMs(), echoLevels: engineRef.current?.echoLevels() });
          },
          onSessionExpired: async () => {
            if (localRef.current !== "on") return false;
            if (bus.isPreemptedByOther?.(sid)) return false;
            if (Date.now() - lastReenterAt < 2e3) return false;
            lastReenterAt = Date.now();
            bus.setUi({ error: t("sessionExpired") });
            const reentered = await bus.enter(sid);
            if (!reentered.ok) {
              bus.setUi({ error: t("sessionExpiredFail") });
            } else {
              bus.setUi({ error: null });
            }
            return reentered.ok;
          },
          // A1：原生 AEC 生效状态 → 状态条提示（外放且原生 AEC 失效时引导用耳机/手动打断）。
          onAecState: (on2) => {
            debugLog("aec-state", { nativeEchoCancellation: on2 });
            bus.setEchoBypass(on2);
            bus.setUi({ aecOff: !on2 });
            fixtureRecorder.mark("native-aec", on2 ? "on\uFF08\u81EA\u7814 NLMS \u65C1\u8DEF\uFF09" : "off\uFF08\u81EA\u7814 NLMS \u751F\u6548\uFF09");
            if (cfg.bargeInMode === "detect") {
              bargeInMode = on2 ? "auto" : "manual";
              bus.setUi({ boot: { ...bus.ui.boot, bargeInMode }, bargeInDetectFallback: !on2 });
            }
          },
          // TODO（Issue #15 UX M10，产品决策待 PM 登记）：待机期（非播放期）附和词
          //   无护栏——matchBackchannel 只在朗读期让位路径消费，待机期用户说「嗯/对」
          //   会正常入段累积发送。是否加待机期短应答护栏需产品决策，此处只登记不改行为。
          // 批 5 / ADR-0008 Phase 1：backchannel 命中回调——
          //   立即 skipAudio 终止当前朗读 + 置 cfg.yieldMs hold 窗口，期间 TTS 帧丢（字幕同帧丢）。
          //   关 backchannelYield = 不挂回调，行为等同改造前（I10 豁免由 §7.0 ADR-0008 接受）。
          onBackchannel: cfg.backchannelYield ? () => {
            bus.skipAudio();
            bus.setBackchannelHold(Date.now() + (cfg.yieldMs ?? 1500));
          } : void 0,
          // 批 F：传 backchannelYield 给 ASR 引擎，让 asr.ts:379 守卫短路 matchBackchannel。
          backchannelYield: cfg.backchannelYield,
          // Issue #15 批 1 / ADR-0012：打断语音抢救透传给 ASR 引擎（预录环+hardBreak 并入）。
          bargeInSalvage: cfg.bargeInSalvage,
          // Maya patch E3: Hindi/English wake phrases through remote ASR (only when /config carries mayaWake).
          ...cfg.mayaWake ? { wakeCheck: wakeCheckClient(basePath, sid), wakeWindowMs: cfg.mayaWake.windowMs } : {}
        },
        sid
      );
      bus.setUi({ mode: cfg.mode });
      engineRef.current = engine;
      fixtureRecorder.begin({
        build: BUILD_TAG,
        mode: cfg.mode,
        bargeInMode,
        echoGateDb: tuned.echoGateDb,
        interruptLevel
      });
      engine.onTelemetry((e) => bus.stampTelemetry(e.stage, e.at));
      bus.warmAudio();
      try {
        if (!beepCtx) beepCtx = new AudioContext();
        void beepCtx.resume?.();
      } catch {
      }
      engine.onState((s) => {
        bus.setUi({ state: s });
        if (s === "speech") cancelAutoSend();
        if (s === "idle" && !onceRef.current) resetIdle();
      });
      engine.onError((key) => {
        bus.setUi({ error: t(key) });
      });
      engine.onNotice((key) => {
        if (engineRef.current !== engine) return;
        if (key === "backchannelDropped") {
          if (lastPartialRef.current) {
            const composed = composeDraft(draftRef.current, lastPartialRef.current, "");
            lastPartialRef.current = "";
            if (!shouldSkipDraftWriteback(quoteRef.current, attachRef.current)) {
              try {
                actionsRef.current?.setDraft?.(composed);
              } catch {
              }
            }
          }
          bus.setUi({ partial: "" });
        }
        bus.setNotice(t(key));
      });
      engine.onLevel((l) => {
        const cur = bus.ui.levels;
        const next = cur.length < WAVE_BARS ? [...cur, l] : [...cur.slice(1), l];
        bus.setUi({ levels: next });
      });
      engine.onPartial((text) => {
        if (engineRef.current !== engine || onceRef.current) return;
        bus.setUi({ partial: text });
        if (!text) return;
        if (submitInFlightRef.current) {
          if (draftRef.current === "") submitInFlightRef.current = false;
          else return;
        }
        if (!shouldWritePartial(engineRef.current?.state ?? "")) return;
        cancelAutoSend();
        const partialActions = actionsRef.current;
        if (typeof partialActions?.setDraft !== "function") return;
        const composed = composeDraft(draftRef.current, lastPartialRef.current, text);
        if (!composed) return;
        if (shouldSkipDraftWriteback(quoteRef.current, attachRef.current)) return;
        lastPartialRef.current = text.trim();
        try {
          partialActions.setDraft(composed);
        } catch {
        }
      });
      engine.onPreview?.((text) => {
        if (engineRef.current !== engine || onceRef.current) return;
        bus.setUi({ preview: text });
      });
      engine.onSegment((text, meta) => {
        if (onceRef.current) return;
        resetIdle();
        submitInFlightRef.current = false;
        bus.setUi({ partial: "" });
        const actions = actionsRef.current;
        const trimmed = text.trim();
        if (!mountedRef.current || sidRef.current !== sid) {
          if (trimmed) {
            stashSessionDraft(sid, trimmed);
            bus.setNotice(t("sessionSwitchFlushedNotice"));
          }
          return;
        }
        if (!trimmed) {
          if (holdReleaseExitRef.current && meta?.force) {
            clearHoldExit();
            setTimeout(() => {
              if (!holdPtrRef.current) void exitModeRef.current("manual");
            }, 300);
          }
          return;
        }
        if (holdReleaseExitRef.current && meta?.force) {
          clearHoldExit();
          if (bootNow().autoSend === false) {
            setTimeout(() => {
              if (!holdPtrRef.current) void exitModeRef.current("manual");
            }, 300);
          } else {
            beginOnceWait();
          }
        }
        let nextDraft = composeDraft(draftRef.current, lastPartialRef.current, trimmed);
        lastPartialRef.current = "";
        bus.noteTurnText(trimmed);
        if (!shouldSkipDraftWriteback(quoteRef.current, attachRef.current)) {
          try {
            if (typeof actions?.setDraft === "function") actions.setDraft(nextDraft);
          } catch {
            try {
              actions?.setDraft?.(trimmed);
            } catch {
            }
          }
        }
        if (meta?.flushed || typeof document !== "undefined" && document.hidden) {
          cancelAutoSend();
          bus.setNotice(t("tabSwitchFlushedNotice"));
          return;
        }
        if (meta?.force) {
          cancelAutoSend();
          if (bootNow().mode === "hold" && bootNow().autoSend === false) return;
          submitDraftNow(nextDraft);
          return;
        }
        if (bootNow().mode === "hold") return;
        if (bus.ui.playing) return;
        if (bootNow().autoSend === false && bootNow().mode !== "once") return;
        scheduleAutoSend();
      });
      bus.setUi({ state: "idle", partial: "", levels: [], botLevels: [], error: null, model: null, ttsNotice: null });
      if (!mountedRef.current) {
        engineRef.current = null;
        void bus.exit(sid);
        return;
      }
      await engine.start();
      if (!mountedRef.current || enterEpochRef.current !== myEnter) {
        if (engineRef.current === engine) engineRef.current = null;
        await engine.stop();
        if (!mountedRef.current || localRef.current === "off") void bus.exit(sid);
        return;
      }
      if (bus.activeSessionId !== sid) {
        engineRef.current = null;
        micReadyRef.current = false;
        await engine.stop();
        return;
      }
      micReadyRef.current = true;
      setLocalMode("on");
      resetIdle();
      if (!bus.ui.error && !bus.ui.notice && takeOnceHint(firstUseHintKey(cfg.mode, FIRST_USE_HINT_KEY))) {
        const wake = cfg.wakeWord.trim();
        const guide = cfg.mode === "hold" ? IS_MAC ? t("firstUseHoldMac") : t("firstUseHold") : wake ? t("firstUseWake", { wake }) : cfg.mode === "once" ? t("firstUseOnce") : t("firstUseToggle");
        bus.setNotice(guide);
      }
      if (pendingHoldRef.current) {
        pendingHoldRef.current = false;
        if (holdPtrRef.current) {
          setHolding(true);
          engineRef.current?.beginHeld();
        } else if (pendingHoldReleaseRef.current) {
          pendingHoldReleaseRef.current = false;
          engineRef.current?.endHeld(true);
          if (holdReleaseExitRef.current) {
            clearHoldExit();
            void exitModeRef.current("manual");
          }
        }
      }
    } catch (e) {
      if (enterEpochRef.current !== myEnter) return;
      engineRef.current = null;
      pendingHoldRef.current = false;
      pendingHoldReleaseRef.current = false;
      clearHoldExit();
      setLocalMode("off");
      const msg = micContextProblem(readPageEnv()) !== null ? t("micNeedsHttps") : e instanceof DOMException ? e.name === "NotAllowedError" ? t("micDenied") : (
        // UX：NotReadableError = 麦克风被占用（其他程序/标签页）——与「不可用」
        // 混同时用户无从下手，分原因给可行动文案。
        e.name === "NotReadableError" ? t("micBusy") : t("micUnavailable")
      ) : t("startFail").replace("{err}", String(e instanceof Error ? e.message : e));
      bus.setUi({ error: msg });
      const sid2 = sidRef.current;
      if (sid2) void bus.exit(sid2);
    }
  };
  const readingOutside = () => localRef.current === "off" && bus.ui.playing;
  const toggle = () => {
    if (readingOutside()) {
      bus.stopReading(!!useSession);
      return;
    }
    if (!takeToggleSlot(toggleHistRef.current, Date.now())) return;
    if (localRef.current === "on") void exitModeRef.current("manual");
    else if (localRef.current === "off") void enterMode();
    else if (localRef.current === "pending") cancelPending();
  };
  const toggleRef = (0, import_react10.useRef)(toggle);
  toggleRef.current = toggle;
  const exitModeRef = (0, import_react10.useRef)(exitMode);
  exitModeRef.current = exitMode;
  (0, import_react10.useEffect)(() => {
    const fn = () => {
      void exitModeRef.current("manual");
    };
    exitModeExternal = fn;
    return () => {
      if (exitModeExternal === fn) exitModeExternal = null;
    };
  }, []);
  (0, import_react10.useEffect)(() => {
    actionsRef.current = inputActions;
  }, [inputActions]);
  (0, import_react10.useEffect)(() => {
    const prevSid = prevSidRef.current;
    prevSidRef.current = sessionId;
    sidRef.current = sessionId;
    if (prevSid && prevSid !== sessionId && localRef.current !== "off") {
      lastPartialRef.current = "";
      void exitModeRef.current("manual", prevSid);
    }
    if (sessionId) {
      const stashed = takeStashedSessionDraft(sessionId);
      if (stashed && !shouldSkipDraftWriteback(quoteRef.current, attachRef.current)) {
        try {
          actionsRef.current?.setDraft?.(composeDraft(draftRef.current, "", stashed));
        } catch {
        }
      }
    }
  }, [sessionId]);
  (0, import_react10.useEffect)(() => {
    const onChanged = () => {
      void fetchConfig();
    };
    window.addEventListener("dshvm-settings-changed", onChanged);
    return () => window.removeEventListener("dshvm-settings-changed", onChanged);
  }, []);
  (0, import_react10.useEffect)(() => {
    const onComposerKey = (e) => {
      const el = e.target;
      const editable = el instanceof HTMLElement && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
      if (!editable || e.isComposing) return;
      if (el.closest("[data-dshvm-settings]")) return;
      const combo = parseShortcut(bootNow().composerShortcut);
      if (!combo) return;
      const key = e.key.toLowerCase();
      const codeKey = (e.code || "").replace(/^Key/, "").replace(/^Digit/, "").toLowerCase();
      if (key !== combo.key && codeKey !== combo.key) return;
      if (e.ctrlKey !== combo.ctrl || e.shiftKey !== combo.shift || e.altKey !== combo.alt || e.metaKey !== combo.meta) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) toggleRef.current();
    };
    window.addEventListener("keydown", onComposerKey, true);
    return () => window.removeEventListener("keydown", onComposerKey, true);
  }, []);
  const autoResumeTriedForRef = (0, import_react10.useRef)(null);
  const autoResumeHintTimerRef = (0, import_react10.useRef)(null);
  (0, import_react10.useEffect)(() => {
    const sid = sessionId;
    if (!sid || sid === autoResumeTriedForRef.current) return;
    autoResumeTriedForRef.current = sid;
    void (async () => {
      const cfg = await fetchConfig();
      if (!cfg.autoResume) {
        if (getLastVoiceSession() === sid && takeOnceHint(AUTO_RESUME_HINT_KEY)) {
          const hint = t("autoResumeHint");
          if (autoResumeHintTimerRef.current) clearTimeout(autoResumeHintTimerRef.current);
          bus.setUi({ notice: hint });
          autoResumeHintTimerRef.current = setTimeout(() => {
            autoResumeHintTimerRef.current = null;
            if (bus.ui.notice === hint) bus.setUi({ notice: null });
          }, 5e3);
        }
        return;
      }
      if (getLastVoiceSession() !== sid) return;
      if (bus.activeSessionId !== null) return;
      if (localRef.current !== "off") return;
      await enterMode().catch(() => {
        setLocalMode("off");
      });
    })();
  }, [sessionId]);
  const useSessionHook = useSession ?? noopSelectorHook;
  const useInputHook = useInput ?? noopSelectorHook;
  const runningSel = useSessionHook((s) => s === void 0 ? void 0 : s.running);
  const prevRunningRef = (0, import_react10.useRef)(false);
  (0, import_react10.useEffect)(() => {
    runningRef.current = runningSel === true;
    if (runningSel === true && !prevRunningRef.current && sessionId) bus.runStarted(sessionId);
    prevRunningRef.current = runningSel === true;
    checkOnce();
  }, [runningSel]);
  (0, import_react10.useEffect)(() => bus.subscribe(() => checkOnce()), [bus]);
  (0, import_react10.useEffect)(() => {
    if (!sessionId) return;
    bus.setFocusedSession(sessionId, focusOwner);
    const onVis = () => {
      if (document.visibilityState === "visible") bus.setFocusedSession(sessionId, focusOwner);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      bus.setFocusedSession(null, focusOwner);
    };
  }, [bus, sessionId]);
  (0, import_react10.useEffect)(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearOnce();
      clearIdle();
      cancelPendingSubmit();
      cancelAutoSend();
      submitInFlightRef.current = false;
      correctCycleRef.current++;
      micReadyRef.current = false;
      isSpeechTrueCount = 0;
      isSpeechFalseRun = 0;
      clearBreakTimer();
      breakRef.current = null;
      if (breakDotsTimerRef.current) {
        clearTimeout(breakDotsTimerRef.current);
        breakDotsTimerRef.current = null;
      }
      if (autoResumeHintTimerRef.current) {
        clearTimeout(autoResumeHintTimerRef.current);
        autoResumeHintTimerRef.current = null;
      }
      const sid = sidRef.current;
      if ((localRef.current === "on" || localRef.current === "pending") && sid) {
        const wasOn = localRef.current === "on";
        const eng = engineRef.current;
        engineRef.current = null;
        const sendToggleOff = () => {
          void fetch(`${location.origin}${BASE_PATH6}/toggle`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ sessionId: sid, on: false, tabId: TAB_ID }),
            keepalive: true
          }).catch(() => {
          });
        };
        if (wasOn && eng && typeof eng.flushAndStop === "function") {
          void eng.flushAndStop(2500).finally(sendToggleOff);
        } else {
          void eng?.stop();
          sendToggleOff();
        }
      }
    };
  }, []);
  (0, import_react10.useEffect)(() => {
    let ctrlTimer = null;
    let ctrlHoldStart = 0;
    let otherKeyDuringCtrl = false;
    const cancelCtrl = () => {
      if (ctrlTimer) {
        clearTimeout(ctrlTimer);
        ctrlTimer = null;
      }
      if (holdCtrlRef.current) {
        holdCtrlRef.current = false;
        setHolding(false);
        engineRef.current?.endHeld(false);
      }
      if (manualHoldRef.current) {
        manualHoldRef.current = false;
        setHolding(false);
        engineRef.current?.endHeld(false);
      }
    };
    const onKeyDown = (e) => {
      const combo = parseShortcut(bootNow().shortcut);
      const codeKey = e.code.replace("Key", "").replace("Digit", "").toLowerCase();
      if (combo && !e.repeat && (e.key.toLowerCase() === combo.key || codeKey === combo.key) && e.ctrlKey === combo.ctrl && e.shiftKey === combo.shift && e.altKey === combo.alt && e.metaKey === combo.meta) {
        const el = e.target;
        const editable = el instanceof HTMLElement && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
        if (!e.isComposing && !(editable && isEditingShortcut(combo, IS_MAC))) {
          e.preventDefault();
          cancelCtrl();
          toggleRef.current();
        }
        return;
      }
      const eng = engineRef.current;
      if (e.key === "Control" && !e.shiftKey && !e.altKey && !e.metaKey && !e.repeat && eng && (!onceRef.current || bootNow().mode === "once")) {
        ctrlHoldStart = Date.now();
        otherKeyDuringCtrl = false;
        if (bootNow().mode === "hold") {
          ctrlTimer = setTimeout(() => {
            ctrlTimer = null;
            holdCtrlRef.current = true;
            setHolding(true);
            eng.beginHeld();
          }, 220);
        } else if (bootNow().bargeInMode === "manual" && bus.ui.playing || bootNow().mode === "once" && onceRef.current) {
          manualHoldRef.current = true;
          setHolding(true);
          eng.beginHeld();
          void breakRef.current?.();
        }
        return;
      }
      if (ctrlHoldStart > 0 && e.key !== "Control") {
        otherKeyDuringCtrl = true;
        if (ctrlTimer) {
          clearTimeout(ctrlTimer);
          ctrlTimer = null;
        }
        if (holdCtrlRef.current) {
          holdCtrlRef.current = false;
          setHolding(false);
          engineRef.current?.endHeld(true);
          bus.setUi({ partial: "" });
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.key !== "Control") return;
      if (bootNow().mode !== "hold" && !manualHoldRef.current && !otherKeyDuringCtrl && ctrlHoldStart > 0 && Date.now() - ctrlHoldStart >= 250) {
        engineRef.current?.forceSend();
      }
      cancelCtrl();
      ctrlHoldStart = 0;
      otherKeyDuringCtrl = false;
    };
    const onBlur = () => {
      cancelCtrl();
      ctrlHoldStart = 0;
      otherKeyDuringCtrl = false;
      if (localRef.current === "on" && bootNow().mode === "hold") engineRef.current?.endHeld(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      cancelCtrl();
    };
  }, []);
  (0, import_react10.useEffect)(() => {
    const onInput = (e) => {
      const target = e.target;
      if (!target) return;
      if (!(target instanceof HTMLTextAreaElement || target.isContentEditable)) return;
      if (target.closest?.("[data-dshvm-settings]")) return;
      if (localRef.current !== "on") return;
      void exitModeRef.current("typing");
    };
    window.addEventListener("input", onInput, true);
    return () => window.removeEventListener("input", onInput, true);
  }, []);
  const escAtRef = (0, import_react10.useRef)(0);
  (0, import_react10.useEffect)(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (localRef.current !== "on") return;
      const el = e.target;
      if (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable)) return;
      e.preventDefault();
      bus.skipAudio();
      if (bootNow().mode === "hold") {
        engineRef.current?.endHeld(true);
        holdCtrlRef.current = false;
        setHolding(false);
        bus.setUi({ partial: "" });
      }
      const now = Date.now();
      if (now - escAtRef.current < 600) {
        escAtRef.current = 0;
        void exitModeRef.current("manual");
        return;
      }
      escAtRef.current = now;
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (localRef.current === "on" && engineRef.current && !onceRef.current) {
          holdCtrlRef.current = false;
          setHolding(false);
          cancelAutoSend();
          pausedForHiddenRef.current = true;
          const eng = engineRef.current;
          const flushSid = sidRef.current;
          const p = typeof eng.flushAndStop === "function" ? eng.flushAndStop(3e3) : eng.stop().then(() => false);
          hiddenFlushRef.current = p;
          void p.then((flushed) => {
            if (!flushed && lastPartialRef.current && sidRef.current === flushSid) {
              const cleaned = composeDraft(draftRef.current, lastPartialRef.current, "");
              lastPartialRef.current = "";
              if (!shouldSkipDraftWriteback(quoteRef.current, attachRef.current)) {
                try {
                  actionsRef.current?.setDraft?.(cleaned);
                } catch {
                }
              }
            }
            if (pausedForHiddenRef.current) bus.setUi({ partial: "", levels: [] });
          }).finally(() => {
            if (hiddenFlushRef.current === p) hiddenFlushRef.current = null;
          });
        }
      } else if (pausedForHiddenRef.current && localRef.current === "on") {
        const waitFlush = hiddenFlushRef.current;
        const resumeMic = () => {
          if (typeof document !== "undefined" && document.hidden || !pausedForHiddenRef.current || localRef.current !== "on") return;
          pausedForHiddenRef.current = false;
          void engineRef.current?.start().catch(() => {
            void exitModeRef.current("manual");
          });
        };
        if (waitFlush) void waitFlush.finally(resumeMic);
        else resumeMic();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [bus]);
  (0, import_react10.useEffect)(() => {
    return bus.subscribe(() => {
      const sid = sidRef.current;
      if (localRef.current === "pending" || localRef.current === "on") {
        if (bus.activeSessionId === sid) {
          if (localRef.current === "on" || micReadyRef.current) setLocalMode("on");
        } else if (localRef.current === "pending" && hostEnteredRef.current) {
          hostEnteredRef.current = false;
          setLocalMode("off");
        }
      }
    });
  }, [bus]);
  const on = local === "on";
  const busy = bus.ui.state === "transcribing" || bus.ui.state === "loading-model";
  const holdMode = bootNow().mode === "hold";
  const liveDraft = useInputHook((s) => s?.draft ?? "") ?? "";
  const draftRef = (0, import_react10.useRef)("");
  draftRef.current = liveDraft;
  const liveQuoteCount = useInputHook((s) => s?.quotes?.length ?? 0) ?? 0;
  const liveAttachCount = useInputHook((s) => s?.attachmentIds?.length ?? 0) ?? 0;
  const quoteRef = (0, import_react10.useRef)(0);
  quoteRef.current = liveQuoteCount;
  const attachRef = (0, import_react10.useRef)(0);
  attachRef.current = liveAttachCount;
  const lastPartialRef = (0, import_react10.useRef)("");
  const submitInFlightRef = (0, import_react10.useRef)(false);
  const correctCycleRef = (0, import_react10.useRef)(0);
  const statusPassRef = (0, import_react10.useRef)(null);
  const policyPassRef = (0, import_react10.useRef)(null);
  const decideVoiceHold = (d) => {
    const hold = bus.ui.voiceHold;
    const sid = sidRef.current;
    if (!hold || !sid) return;
    bus.setUi({ voiceHold: null });
    if (d === "cancel") {
      bus.voicePolicyDecision?.(sid, hold.text, "cancel");
      try {
        actionsRef.current?.setDraft?.("");
      } catch {
      }
      return;
    }
    if (d === "edit") {
      bus.voicePolicyDecision?.(sid, hold.text, "edit");
      return;
    }
    const text = draftRef.current.trim() || hold.text;
    bus.voicePolicyDecision?.(sid, text, "send");
    policyPassRef.current = text;
    if (bootNow().statusSpeech === true) statusPassRef.current = text;
    submitDraftNow(text);
  };
  (0, import_react10.useEffect)(() => {
    if (sidRef.current && bus.activeSessionId === sidRef.current) bus.policyDecide = decideVoiceHold;
    else if (!bus.activeSessionId && bus.ui.voiceHold) bus.setUi({ voiceHold: null });
  });
  const routePassRef = (0, import_react10.useRef)(null);
  const livePhase = useInputHook((s) => s?.phase ?? "") ?? "";
  const phaseRef = (0, import_react10.useRef)("");
  phaseRef.current = livePhase;
  const [holding, setHolding] = (0, import_react10.useState)(false);
  (0, import_react10.useEffect)(() => {
    bus.setUi({ holding });
    return () => {
      bus.setUi({ holding: false });
    };
  }, [bus, holding]);
  const reading = local === "off" && bus.ui.playing;
  const showTurn = onceWaiting || bootNow().showStatusBar === false && bus.ui.state !== "speech" && (bus.ui.playing || bus.ui.turn === "agent-speaking");
  const label = on && showTurn ? bus.ui.playing ? t("reading") : t("thinking") : reading ? t("stopReading") : on ? busy ? (
    // UX：loading-model 是加载/下载模型而非识别——「识别中…」与状态不符。
    bus.ui.state === "loading-model" ? t("buttonLoading") : t("recognizing")
  ) : holdMode ? holding ? t("releaseToSend") : t("holdToTalk") : bus.ui.state === "wake" ? t("sayWake").replace("{wake}", bus.ui.wakeWord || t("wakeWord")) : (
    // UX：纯聆听态「语音中」与状态不符（并未在说话）→「聆听中」。
    t("buttonListening")
  ) : local === "pending" ? t("entering") : t("voiceBtn");
  const holdPtrRef = (0, import_react10.useRef)(null);
  const auxClickRef = (0, import_react10.useRef)(false);
  const toggleHoldRef = (0, import_react10.useRef)(false);
  const suppressClickUntilRef = (0, import_react10.useRef)(0);
  const pendingHoldRef = (0, import_react10.useRef)(false);
  const pendingHoldReleaseRef = (0, import_react10.useRef)(false);
  const holdReleaseExitRef = (0, import_react10.useRef)(false);
  const pressFromOffRef = (0, import_react10.useRef)(false);
  const holdExitFallbackRef = (0, import_react10.useRef)(null);
  function clearHoldExit() {
    holdReleaseExitRef.current = false;
    if (holdExitFallbackRef.current) clearTimeout(holdExitFallbackRef.current);
    holdExitFallbackRef.current = null;
  }
  function armHoldExit() {
    clearHoldExit();
    holdReleaseExitRef.current = true;
    holdExitFallbackRef.current = setTimeout(() => {
      holdExitFallbackRef.current = null;
      if (holdReleaseExitRef.current && !holdPtrRef.current && !onceRef.current) {
        holdReleaseExitRef.current = false;
        void exitModeRef.current("manual");
      }
    }, 25e3);
  }
  const breakTimerRef = (0, import_react10.useRef)(null);
  const breakDotsTimerRef = (0, import_react10.useRef)(null);
  const clearBreakTimer = () => {
    if (breakTimerRef.current !== null) {
      clearTimeout(breakTimerRef.current);
      breakTimerRef.current = null;
    }
  };
  const selectGuardRef = (0, import_react10.useRef)(null);
  const unlockSelection = () => {
    const off = selectGuardRef.current;
    if (!off) return;
    selectGuardRef.current = null;
    off();
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
    }
  };
  const lockSelection = () => {
    if (selectGuardRef.current) return;
    const root = document.documentElement;
    root.classList.add("dshvm-holding");
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
    }
    const stopSelect = (ev) => ev.preventDefault();
    const release = () => unlockSelection();
    document.addEventListener("selectstart", stopSelect, true);
    document.addEventListener("contextmenu", stopSelect, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    selectGuardRef.current = () => {
      root.classList.remove("dshvm-holding");
      document.removeEventListener("selectstart", stopSelect, true);
      document.removeEventListener("contextmenu", stopSelect, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  };
  (0, import_react10.useEffect)(() => unlockSelection, []);
  const btnRef = (0, import_react10.useRef)(null);
  const moreBtnRef = (0, import_react10.useRef)(null);
  const menuTriggerRef = (0, import_react10.useRef)(null);
  const touchMenuTimerRef = (0, import_react10.useRef)(null);
  const touchMenuOpenedRef = (0, import_react10.useRef)(false);
  const clearTouchMenuTimer = () => {
    if (touchMenuTimerRef.current !== null) {
      clearTimeout(touchMenuTimerRef.current);
      touchMenuTimerRef.current = null;
    }
  };
  (0, import_react10.useEffect)(() => clearTouchMenuTimer, []);
  (0, import_react10.useEffect)(() => {
    const el = btnRef.current;
    if (!el) return;
    const onTouchStart = (ev) => {
      if (bootNow().mode !== "hold") return;
      if (ev.cancelable) ev.preventDefault();
    };
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => el.removeEventListener("touchstart", onTouchStart);
  }, []);
  const onPointerDown = (e) => {
    auxClickRef.current = auxClickPending(e.button, { mac: IS_MAC, ctrlKey: e.ctrlKey });
    if (!isPrimaryPress(e.button, { mac: IS_MAC, ctrlKey: e.ctrlKey })) return;
    lockSelection();
    holdPtrRef.current = { t: Date.now(), y: e.clientY, id: e.pointerId, button: e.button };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (bootNow().mode === "hold") {
      pressFromOffRef.current = localRef.current === "off";
      clearHoldExit();
      if (localRef.current === "off" && !readingOutside()) {
        pendingHoldRef.current = true;
        pendingHoldReleaseRef.current = false;
        void enterMode().finally(() => {
          pendingHoldRef.current = false;
          pendingHoldReleaseRef.current = false;
          if (localRef.current !== "on") clearHoldExit();
        });
        return;
      }
      if (localRef.current === "on") {
        setHolding(true);
        const eng = engineRef.current;
        if (onceRef.current) {
          breakTimerRef.current = setTimeout(() => {
            breakTimerRef.current = null;
            if (holdPtrRef.current && onceRef.current) void breakRef.current?.();
          }, 250);
        } else {
          eng?.beginHeld();
          if (eng && bootNow().bargeInMode === "manual" && bus.ui.playing) {
            breakTimerRef.current = setTimeout(() => {
              breakTimerRef.current = null;
              if (holdPtrRef.current && bus.ui.playing) void breakRef.current?.();
            }, 250);
          }
        }
      }
    } else if (localRef.current === "on" && (bus.ui.playing && !onceRef.current || bootNow().mode === "once" && onceRef.current)) {
      toggleHoldRef.current = true;
      setHolding(true);
      const eng = engineRef.current;
      eng?.beginHeld();
      breakTimerRef.current = setTimeout(() => {
        breakTimerRef.current = null;
        if (holdPtrRef.current && (bus.ui.playing || onceRef.current)) void breakRef.current?.();
      }, 250);
    } else if (canTouchLongPressMenu({
      pointerType: e.pointerType,
      hasScope: Boolean(scope),
      local: localRef.current,
      mode: bootNow().mode,
      playing: bus.ui.playing,
      readingOutside: readingOutside()
    })) {
      clearTouchMenuTimer();
      touchMenuTimerRef.current = setTimeout(() => {
        touchMenuTimerRef.current = null;
        if (!holdPtrRef.current || localRef.current !== "off") return;
        touchMenuOpenedRef.current = true;
        suppressClickUntilRef.current = Date.now() + 2e3;
        menuTriggerRef.current = btnRef.current;
        setMenuOpen(true);
      }, TOUCH_MENU_HOLD_MS);
    }
  };
  const onPointerMove = (e) => {
    const p = holdPtrRef.current;
    if (!p || p.id !== e.pointerId) return;
    if (touchMenuTimerRef.current !== null && Math.abs(e.clientY - p.y) >= 12) {
      clearTouchMenuTimer();
    }
    if (p.y - e.clientY >= 40) {
      holdPtrRef.current = null;
      toggleHoldRef.current = false;
      clearBreakTimer();
      setHolding(false);
      engineRef.current?.endHeld(true);
      bus.setUi({ partial: "" });
      suppressClickUntilRef.current = Date.now() + 500;
    }
  };
  const onPointerUp = (e) => {
    const p = holdPtrRef.current;
    const action = pointerUpAction(p, { id: e.pointerId, button: e.button });
    if (action === "ignore") return;
    holdPtrRef.current = null;
    clearTouchMenuTimer();
    clearBreakTimer();
    if (action === "unarmed" || !p) return;
    setHolding(false);
    const ms2 = Date.now() - p.t;
    if (pendingHoldRef.current) {
      pendingHoldReleaseRef.current = true;
      if (ms2 >= 250) {
        armHoldExit();
        suppressClickUntilRef.current = Date.now() + 500;
      }
      return;
    }
    if (bootNow().mode !== "hold") {
      if (toggleHoldRef.current) {
        toggleHoldRef.current = false;
        if (ms2 >= 250) {
          suppressClickUntilRef.current = Date.now() + 500;
          engineRef.current?.endHeld(false);
        } else {
          engineRef.current?.endHeld(true);
        }
      }
      return;
    }
    if (ms2 < 250) {
      if (readingOutside()) {
        bus.stopReading(!!useSession);
        return;
      }
      if (localRef.current === "on" && pressFromOffRef.current) {
        engineRef.current?.endHeld(true);
        return;
      }
      if (!takeToggleSlot(toggleHistRef.current, Date.now())) return;
      if (localRef.current === "on") {
        engineRef.current?.endHeld(true);
        void exitModeRef.current("manual");
      } else if (localRef.current === "pending") {
        cancelPending();
      } else {
        void enterMode();
      }
      return;
    }
    if (localRef.current === "on") {
      engineRef.current?.endHeld(false);
      armHoldExit();
      suppressClickUntilRef.current = Date.now() + 500;
    }
  };
  const onPointerCancel = () => {
    clearTouchMenuTimer();
    if (!holdPtrRef.current && !toggleHoldRef.current) return;
    holdPtrRef.current = null;
    toggleHoldRef.current = false;
    clearBreakTimer();
    setHolding(false);
    engineRef.current?.endHeld(true);
  };
  const mobileNow = resolveMobile(bootNow().mobile, touchDeviceOnce());
  const wakeLockOn = on && mobileNow.wakeLock;
  (0, import_react10.useEffect)(() => {
    if (!wakeLockOn) return;
    const keeper = createWakeLockKeeper(readWakeLockEnv(), (e) => debugLog("wake-lock", { error: String(e) }));
    keeper.start();
    return () => keeper.stop();
  }, [wakeLockOn]);
  const pttBreakRef = (0, import_react10.useRef)(null);
  const pttBegin = () => {
    if (localRef.current !== "on") return;
    setHolding(true);
    engineRef.current?.beginHeld();
    if (bus.ui.playing) {
      if (pttBreakRef.current) clearTimeout(pttBreakRef.current);
      pttBreakRef.current = setTimeout(() => {
        pttBreakRef.current = null;
        if (bus.ui.playing) void breakRef.current?.();
      }, 250);
    }
  };
  const pttEnd = (cancel) => {
    if (pttBreakRef.current) clearTimeout(pttBreakRef.current);
    pttBreakRef.current = null;
    setHolding(false);
    engineRef.current?.endHeld(cancel);
    if (cancel) bus.setUi({ partial: "" });
  };
  const statusBarShown = bootNow().showStatusBar !== false;
  const micHint = bus.activeSessionId !== sessionId ? bus.ui.error ?? bus.ui.notice ?? "" : statusBarShown ? "" : bus.ui.error ?? (bus.ui.sseDown ? t("sseReconnect") : null) ?? bus.ui.notice ?? (bus.ui.idleWarn ? t("idleWarn30s") : null) ?? bus.ui.ttsNotice ?? "";
  const micHintInfo = !bus.ui.error && micHint !== "";
  const visual = holding ? "holding" : bus.ui.playing ? "reading" : on && onceEnding ? "ending" : on && onceWaiting ? "waiting" : on ? holdMode ? "hold" : "on" : local === "pending" ? "pending" : "off";
  const eqKind = visual === "reading" ? "out" : visual === "on" || visual === "holding" ? "in" : null;
  (0, import_react10.useEffect)(() => {
    const el = btnRef.current;
    if (!el || !eqKind) return;
    const bars = Array.from(el.querySelectorAll(".dshvm-eq i"));
    const base = eqKind === "out" ? [6, 10, 14, 10, 6] : [6, 12, 8];
    const paint = (lv) => bars.forEach((b, i) => b.style.height = `${Math.max(3, base[i] * (0.35 + 0.65 * lv)).toFixed(1)}px`);
    const mq = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    let smooth = 0;
    let raf = 0;
    const tick = () => {
      const raw = eqKind === "out" ? bus.playbackLevel() : bus.ui.levels[bus.ui.levels.length - 1] ?? 0;
      smooth = Math.max(Math.min(1, Math.max(0, raw)), smooth * 0.82);
      paint(smooth);
      raf = requestAnimationFrame(tick);
    };
    const apply2 = () => {
      if (eqPaintMode(mq?.matches === true) === "static-full") {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        paint(1);
        return;
      }
      if (!raf) {
        smooth = 0;
        tick();
      }
    };
    apply2();
    let detach = null;
    if (mq && typeof mq.addEventListener === "function") {
      mq.addEventListener("change", apply2);
      detach = () => mq.removeEventListener("change", apply2);
    } else if (mq && typeof mq.addListener === "function") {
      mq.addListener(apply2);
      detach = () => mq.removeListener(apply2);
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      detach?.();
    };
  }, [eqKind, bus]);
  const showTimer = on && !statusBarShown && !onceWaiting;
  const [elapsed, setElapsed] = (0, import_react10.useState)(0);
  (0, import_react10.useEffect)(() => {
    setElapsed(0);
    if (!showTimer) return;
    const id = setInterval(() => setElapsed((n) => n + 1), 1e3);
    return () => clearInterval(id);
  }, [showTimer]);
  const [menuOpen, setMenuOpen] = (0, import_react10.useState)(false);
  const closeMenu = React2.useCallback((refocus) => {
    setMenuOpen(false);
    if (refocus) (menuTriggerRef.current ?? btnRef.current)?.focus();
  }, []);
  const shortcutDisp = formatShortcutForDisplay(bootNow().shortcut, IS_MAC);
  const composerDisp = formatShortcutForDisplay(bootNow().composerShortcut, IS_MAC);
  const shortcutSuffix = shortcutDisp && composerDisp ? t("titleShortcutComposerSuffix", { keys: shortcutDisp, composerKeys: composerDisp }) : shortcutDisp ? t("titleShortcutSuffix", { keys: shortcutDisp }) : composerDisp ? t("titleShortcutSuffix", { keys: composerDisp }) : "";
  const title = bus.ui.error ? String(bus.ui.error) : reading ? t("stopReading") : on ? `${holdMode ? IS_MAC ? t("titleHoldMac") : t("titleHold") : bootNow().mode === "once" ? t("titleOnce") : IS_MAC ? t("titleToggleMac") : t("titleToggle")}${shortcutDisp ? t("titleShortcutSuffix", { keys: shortcutDisp }) : ""}` : `${holdMode ? t("titleEnterHold") : t("titleEnter")}${shortcutSuffix}`;
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(import_jsx_runtime10.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "dshvm-mic-group", "data-dshvm": "mic-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
        "button",
        {
          type: "button",
          className: "dshvm-mic",
          "data-state": visual,
          onClick: (e) => {
            if (isAuxClickToIgnore(auxClickRef.current, e.detail)) {
              auxClickRef.current = false;
              return;
            }
            if (touchMenuOpenedRef.current) {
              touchMenuOpenedRef.current = false;
              return;
            }
            if (Date.now() < suppressClickUntilRef.current) return;
            if (localRef.current === "on" && (bus.ui.playing || onceRef.current)) {
              bus.stopReading(!!useSession);
              void exitModeRef.current("manual");
              return;
            }
            if (holdMode && !readingOutside()) {
              if (e.detail !== 0) return;
            }
            toggle();
          },
          onMouseDown: (e) => {
            e.preventDefault();
          },
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel,
          onContextMenu: (e) => {
            e.preventDefault();
            const pt = e.nativeEvent.pointerType;
            if (scope && pt !== "touch" && pt !== "pen") {
              menuTriggerRef.current = btnRef.current;
              setMenuOpen(true);
            }
          },
          ref: btnRef,
          "data-dshvm": "mic",
          "aria-label": reading ? t("stopReading") : on ? `${t("ariaActive")} \xB7 ${label}` : local === "pending" ? `${label} \xB7 ${t("ariaPendingCancelHint")}` : t("ariaEnter"),
          "aria-pressed": on,
          "aria-haspopup": scope ? "menu" : void 0,
          "aria-expanded": scope ? menuOpen : void 0,
          title,
          children: [
            visual !== "waiting" && bus.ui.isSpeech === true && on && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dshvm-mic-dot", "data-kind": "vad", title: t("vadDetected") }),
            bus.ui.error && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dshvm-mic-dot", "data-kind": "error" }),
            visual === "waiting" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", className: "dshvm-spin", children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("circle", { cx: 12, cy: 12, r: 8, fill: "none", stroke: "currentColor", strokeWidth: 2, opacity: 0.25 }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("path", { d: "M12 4a8 8 0 0 1 8 8", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" })
            ] }) : visual === "ending" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("path", { d: "M5.5 12.5l4.2 4.2 8.8-8.8", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }) }) : eqKind ? (
              // Call UI: a small live orb while the call is on (warm while the reply plays).
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "dshvm-mini-orb", "data-speaking": eqKind === "out" ? "true" : void 0, "aria-hidden": "true" })
            ) : (
              // Call UI: voice icon (five bars, tallest in the middle).
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("svg", { viewBox: "0 0 24 24", width: 17, height: 17, "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("g", { fill: "currentColor", children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("rect", { x: "2.5", y: "9.5", width: "2.2", height: "5", rx: "1.1" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("rect", { x: "7", y: "6.5", width: "2.2", height: "11", rx: "1.1" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("rect", { x: "11.4", y: "3.5", width: "2.2", height: "17", rx: "1.1" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("rect", { x: "15.8", y: "6.5", width: "2.2", height: "11", rx: "1.1" }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("rect", { x: "20.3", y: "9.5", width: "2.2", height: "5", rx: "1.1" })
              ] }) })
            ),
            showTimer && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "dshvm-mic-timer", "aria-hidden": "true", children: [
              String(Math.floor(elapsed / 60)).padStart(2, "0"),
              ":",
              String(elapsed % 60).padStart(2, "0")
            ] })
          ]
        }
      ),
      scope && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        "button",
        {
          ref: moreBtnRef,
          type: "button",
          className: "dshvm-mic-more",
          "data-dshvm": "mic-more",
          "aria-label": t("micMoreMenu"),
          "aria-haspopup": "menu",
          "aria-expanded": menuOpen,
          title: t("micMoreMenu"),
          onMouseDown: (e) => e.preventDefault(),
          onClick: () => {
            menuTriggerRef.current = moreBtnRef.current;
            setMenuOpen((o) => !o);
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("svg", { viewBox: "0 0 16 16", width: 14, height: 14, "aria-hidden": "true", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("circle", { cx: 3.5, cy: 8, r: 1.3, fill: "currentColor" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("circle", { cx: 8, cy: 8, r: 1.3, fill: "currentColor" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("circle", { cx: 12.5, cy: 8, r: 1.3, fill: "currentColor" })
          ] })
        }
      )
    ] }),
    on && mobileNow.pushToTalk && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(PushToTalkPad, { holding, onBegin: pttBegin, onSend: () => pttEnd(false), onCancel: () => pttEnd(true) }),
    menuOpen && scope && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      MicMenu,
      {
        scope,
        anchor: menuTriggerRef.current ?? btnRef.current,
        ignoreTarget: moreBtnRef.current,
        onClose: closeMenu,
        onReplayLast: () => {
          closeMenu(false);
          bus.replayLast();
        },
        onReplayTurn: () => {
          closeMenu(false);
          bus.replayLastTurn();
        },
        canReplay: bus.canReplay(),
        canReplayTurn: bus.canReplayTurn()
      }
    ),
    micHint && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      "span",
      {
        "data-dshvm": "mic-hint",
        role: "status",
        "aria-live": "polite",
        title: micHint,
        style: {
          fontSize: 11,
          color: micHintInfo ? "var(--dsw-alias-label-tertiary, #8b949e)" : "var(--dsw-alias-state-error-primary, #f85149)",
          // A4 审计 Minor：原来 nowrap+ellipsis+固定 240px，长错误被截断且挤压同排输入控件。
          maxWidth: "min(320px, 42vw)",
          overflow: "hidden",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          whiteSpace: "normal",
          overflowWrap: "anywhere"
        },
        children: micHint
      }
    )
  ] });
}
function VoiceStatusBar({ bus, sessionId }) {
  useLang();
  const [b, setB] = (0, import_react10.useState)(() => ({ active: bus.activeSessionId, ui: bus.ui }));
  const [elapsedSec, setElapsedSec] = (0, import_react10.useState)(0);
  (0, import_react10.useEffect)(() => {
    return bus.subscribe(setB);
  }, [bus]);
  (0, import_react10.useEffect)(() => {
    if (b.active !== sessionId) {
      setElapsedSec(0);
      return;
    }
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1e3);
    return () => clearInterval(id);
  }, [b.active, sessionId]);
  const copyDiagnostics = async () => {
    const tel2 = b.ui.telemetry ?? {};
    const boot = b.ui.boot;
    const lines = [
      `dsh-voice-mode build=${BUILD_TAG}`,
      `state=${b.ui.state}${b.ui.error ? " error=" + b.ui.error : ""}${b.ui.sseDown ? " sse=down" : ""}`,
      boot ? `settings silenceMs=${boot.silenceMs} senseVoice=${boot.senseVoice} llmCorrect=${boot.llmCorrect} bargeInSalvage=${boot.bargeInSalvage} mode=${boot.mode} wakeWord=${boot.wakeWord ? "set" : "none"}` : "settings=unavailable",
      // telemetry 存的是各阶段绝对时刻（Date.now()）——输出**相邻阶段差值**（与状态条同算法），
      // 不把绝对 epoch 当「ms 耗时」输出（审查 M1）。
      ...telemetryDeltas(tel2),
      ...b.ui.latencySummary ? latencyLines(b.ui.latencySummary, true) : []
    ];
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      bus.setNotice(t("diagCopied"));
    } catch {
      bus.setNotice(t("diagCopyFailed"));
    }
  };
  const [transcribingSec, setTranscribingSec] = (0, import_react10.useState)(0);
  (0, import_react10.useEffect)(() => {
    if (b.ui.state !== "transcribing") {
      setTranscribingSec(0);
      return;
    }
    const id = setInterval(() => setTranscribingSec((s) => s + 1), 1e3);
    return () => clearInterval(id);
  }, [b.ui.state]);
  const isActive = b.active === sessionId;
  if (!isActive || b.ui.boot?.showStatusBar === false) return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(import_jsx_runtime10.Fragment, {});
  const manualBargeIn = b.ui.boot?.bargeInMode === "manual" || b.ui.bargeInDetectFallback === true;
  const stateText2 = b.ui.state === "loading-model" ? t("loadingModel") : b.ui.state === "transcribing" ? transcribingSec >= 2 ? t("recognizingSec").replace("{sec}", String(transcribingSec)) : t("recognizing") : b.ui.holding ? t("barHolding") : b.ui.state === "wake" ? t("sayWake").replace("{wake}", b.ui.wakeWord || t("wakeWord")) : b.ui.state === "speech" ? b.ui.mode === "hold" ? t("holdDots") : t("listening") : b.ui.playing ? manualBargeIn ? IS_MAC ? t("readingManualMac") : t("readingManual") : t("reading") : b.ui.turn === "agent-speaking" ? b.ui.ttsNotice || t("thinking") : b.ui.mode === "hold" ? IS_MAC ? t("barHoldMac") : t("barHold") : b.ui.mode === "once" ? t("barOnce") : t("barListening");
  const bars = Array.from({ length: WAVE_BARS }, (_, i) => b.ui.levels[i] ?? 0);
  const botBars = Array.from({ length: WAVE_BARS }, (_, i) => b.ui.botLevels[i] ?? 0);
  const telParts = [];
  const fmt = (ms2) => ms2 >= 1e3 ? `${(ms2 / 1e3).toFixed(2)}s` : `${Math.round(ms2)}ms`;
  const tel = b.ui.telemetry;
  if (tel) {
    for (let i = 1; i < TELEMETRY_VIEW.length; i++) {
      const cur = tel[TELEMETRY_VIEW[i].stage];
      const prev = tel[TELEMETRY_VIEW[i - 1].stage];
      if (cur === void 0 || prev === void 0) continue;
      telParts.push(`${t(TELEMETRY_VIEW[i].key)} ${fmt(cur - prev)}`);
    }
    const begin = tel["utterance-end"];
    const end = tel["first-audio-played"];
    if (begin !== void 0 && end !== void 0) telParts.push(`${t("telTotal")} ${fmt(end - begin)}`);
  }
  if (telemetryEnabled && b.ui.latencySummary) {
    for (const line of latencyLines(b.ui.latencySummary)) telParts.push(line);
  }
  if (telemetryEnabled && b.ui.interruptConfirmMs !== void 0) {
    telParts.push(`${t("interruptConfirm")} ${fmt(b.ui.interruptConfirmMs)}`);
  }
  if (telemetryEnabled && b.ui.echoLevels) {
    const el = b.ui.echoLevels;
    telParts.push(
      `AEC delay=${Math.round(b.ui.echoDelayMs ?? 0)}ms floor=${el.floorRms.toFixed(4)} resid=${el.residualRms.toFixed(4)}`
    );
  }
  const modelLoading = (b.ui.state === "loading-model" || b.ui.model !== null && b.ui.model.percent < 100) && !b.ui.error;
  const orbState = b.ui.error || b.ui.sseDown ? "error" : b.ui.micMuted ? "muted" : modelLoading ? "loading" : b.ui.playing ? "speaking" : b.ui.state === "speech" || b.ui.holding ? "hearing" : b.ui.state === "transcribing" || b.ui.turn === "agent-speaking" || b.ui.turn === "finalizing" ? "thinking" : "listening";
  const peak = (xs) => xs.slice(-4).reduce((m, v) => Math.max(m, v), 0);
  const micLevel = peak(bars);
  const botLevel = peak(botBars);
  const captionText = b.ui.error ? b.ui.error : b.ui.sseDown ? t("sseReconnect") : b.ui.notice ? b.ui.notice : b.ui.idleWarn ? t("idleWarn30s") : b.ui.micMuted ? t("callMicMuted") : b.ui.preview || b.ui.partial || (b.ui.holding ? stateText2 : "") || b.ui.ttsNotice || (b.ui.speakerMuted && b.ui.playing ? t("callSpeakerMuted") : "");
  const showAecBadge = b.ui.aecOff === true && b.ui.boot?.bargeInMode !== "manual";
  const showVadBadge = telemetryEnabled && b.ui.isSpeech === true;
  const elapsedText = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(elapsedSec % 60).padStart(2, "0")}`;
  const endCall = () => {
    bus.setUi({ expanded: false });
    if (exitModeExternal) exitModeExternal();
    else void bus.exit(sessionId);
  };
  const callControls = {
    speakerMuted: b.ui.speakerMuted === true,
    micMuted: b.ui.micMuted === true,
    onToggleSpeaker: () => bus.setSpeakerMuted?.(b.ui.speakerMuted !== true),
    onToggleMic: () => bus.setMicMuted?.(b.ui.micMuted !== true),
    onEnd: endCall,
    menu: [
      { label: t("callExpand"), onSelect: () => bus.setUi({ expanded: true }) },
      ...b.ui.playing ? [{ label: t("skipReading"), onSelect: () => bus.skipAudio() }] : [],
      {
        label: b.ui.captionsHidden === true ? t("callShowCaptions") : t("callHideCaptions"),
        onSelect: () => bus.setCaptionsHidden?.(b.ui.captionsHidden !== true)
      },
      { label: t("diagCopy"), onSelect: () => void copyDiagnostics() }
    ]
  };
  const liveCaption = b.ui.captionsHidden === true || b.ui.boot?.showCaptions === false ? "" : b.ui.playing || b.ui.captionLinger === true ? b.ui.playingCaption ?? "" : "";
  const badgeStyle = {
    maxWidth: "100%",
    padding: "0 6px",
    borderRadius: 8,
    fontSize: 10.5,
    lineHeight: "16px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--dsw-alias-state-warn-primary, #9a6700)",
    background: "color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 15%, transparent)",
    border: "1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d29922) 35%, transparent)"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "div",
    {
      "data-dshvm": "statusbar",
      style: {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
        padding: "2px 2px 4px",
        fontSize: 12,
        fontFamily: "system-ui, sans-serif",
        color: "var(--dsw-alias-label-primary, #1f2328)",
        animation: "dshvm-fadein 0.2s ease",
        minWidth: 0
      },
      children: [
        liveCaption && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
          "div",
          {
            "data-dshvm": "dock-caption",
            "aria-hidden": "true",
            title: liveCaption,
            style: {
              position: "relative",
              maxWidth: "min(680px, 100%)",
              padding: "6px 32px 6px 14px",
              borderRadius: 14,
              background: "color-mix(in srgb, var(--dsw-alias-bg-layer-2, #f6f8fa) 90%, transparent)",
              border: "1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.22))",
              fontSize: 13,
              lineHeight: 1.45,
              textAlign: "center",
              color: "var(--dsw-alias-label-primary, #1f2328)",
              animation: "dshvm-fadein 0.2s ease"
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { style: { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }, children: liveCaption }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "button",
                {
                  type: "button",
                  className: "dshvm-call-btn",
                  "aria-label": t("callHideCaptions"),
                  title: t("callHideCaptions"),
                  onClick: () => bus.setCaptionsHidden?.(true),
                  style: { position: "absolute", top: 3, right: 3, width: 24, height: 24, fontSize: 15, lineHeight: 1, color: "var(--dsw-alias-label-tertiary, #57606a)" },
                  children: "\xD7"
                }
              )
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
          "div",
          {
            "data-dshvm": "dock",
            style: {
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "4px 4px 4px 6px",
              borderRadius: 999,
              maxWidth: "100%",
              minWidth: 0,
              background: "color-mix(in srgb, var(--dsw-alias-bg-layer-2, #f6f8fa) 92%, transparent)",
              border: "1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.22))",
              boxShadow: "0 4px 14px rgba(0, 0, 0, 0.08)",
              transition: "box-shadow 0.2s ease"
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                VoiceOrb,
                {
                  state: orbState,
                  mic: micLevel,
                  bot: botLevel,
                  size: 36,
                  onClick: () => bus.setUi({ expanded: true }),
                  label: t("callExpand")
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "span",
                {
                  "data-dshvm": "status-text",
                  role: "status",
                  "aria-live": "polite",
                  "aria-atomic": "true",
                  style: { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" },
                  children: b.ui.error || (b.ui.sseDown ? t("sseReconnect") : "") || b.ui.notice || (b.ui.idleWarn ? t("idleWarn30s") : "") || (b.ui.micMuted ? t("callMicMuted") : "") || (b.ui.state === "transcribing" ? t("recognizing") : stateText2)
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "span",
                {
                  "aria-hidden": "true",
                  className: "dshvm-statusbar-text",
                  title: captionText || stateText2,
                  style: {
                    flex: "0 1 auto",
                    maxWidth: 360,
                    color: b.ui.error ? "var(--dsw-alias-state-error-primary, #cf222e)" : "var(--dsw-alias-label-secondary, #424a53)",
                    fontWeight: b.ui.error ? 500 : 400,
                    fontSize: 12.5
                  },
                  children: captionText || stateText2
                }
              ),
              elapsedSec > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                "span",
                {
                  "aria-hidden": "true",
                  title: t("elapsedHint"),
                  style: {
                    flexShrink: 0,
                    fontSize: 11,
                    color: "var(--dsw-alias-label-tertiary, #57606a)",
                    fontVariantNumeric: "tabular-nums"
                  },
                  children: elapsedText
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(CallControls, { ...callControls })
            ]
          }
        ),
        (showAecBadge || showVadBadge) && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, minWidth: 0 }, children: [
          showVadBadge && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { "aria-hidden": "true", title: t("vadDetected"), style: badgeStyle, children: t("vadDetected") }),
          showAecBadge && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "span",
            {
              "aria-hidden": "true",
              title: b.ui.bargeInDetectFallback ? t("bargeInDetectFallback") : t("aecOffHint"),
              style: badgeStyle,
              children: b.ui.bargeInDetectFallback ? t("bargeInDetectFallback") : t("aecOff")
            }
          )
        ] }),
        b.ui.expanded && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          CallExpanded,
          {
            orb: { state: orbState, mic: micLevel, bot: botLevel },
            caption: b.ui.playingCaption || (orbState === "thinking" ? stateText2 : ""),
            subcaption: b.ui.preview || b.ui.partial || captionText,
            elapsed: elapsedText,
            serverLabel: t("callServerLabel"),
            controls: callControls,
            onCollapse: () => bus.setUi({ expanded: false })
          }
        ),
        b.ui.voiceHold && b.active === sessionId && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(VoiceConfirmCard, { hold: b.ui.voiceHold, decide: bus.policyDecide }),
        telParts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          "div",
          {
            "aria-hidden": "true",
            style: {
              fontSize: 11,
              color: "var(--dsw-alias-label-tertiary, #57606a)",
              fontVariantNumeric: "tabular-nums",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
              whiteSpace: "nowrap",
              overflowX: "auto"
            },
            children: telParts.join(" \xB7 ")
          }
        )
      ]
    }
  );
}
function VoiceOverlay({ bus }) {
  useLang();
  const [b, setB] = (0, import_react10.useState)(() => ({ active: bus.activeSessionId, ui: bus.ui }));
  const [expanded, setExpanded] = (0, import_react10.useState)(false);
  (0, import_react10.useEffect)(() => {
    return bus.subscribe(setB);
  }, [bus]);
  const visible = (b.ui.playing || b.ui.captionLinger === true) && b.ui.boot?.showCaptions !== false && b.ui.boot?.showStatusBar === false && b.ui.captionsHidden !== true;
  (0, import_react10.useEffect)(() => {
    if (!visible && expanded) {
      setExpanded(false);
      bus.holdCaptionLinger(false);
    }
  }, [visible, expanded, bus]);
  if (!visible) return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(import_jsx_runtime10.Fragment, {});
  const history = b.ui.captionHistory ?? [];
  const pastItems = history.length > 1 ? history.slice(0, -1) : [];
  const currentText = b.ui.playingCaption ?? history[history.length - 1] ?? t("reading");
  const pillBtnStyle = {
    border: "1px solid var(--dsw-alias-border-l2)",
    background: "var(--dsw-alias-bg-layer-2)",
    color: "var(--dsw-alias-label-primary)",
    borderRadius: 999,
    padding: "3px 10px",
    fontSize: 11,
    cursor: "pointer",
    flexShrink: 0,
    pointerEvents: "auto"
  };
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "div",
    {
      "data-dshvm": "caption-overlay",
      className: "dshvm-caption-overlay",
      style: {
        position: "fixed",
        right: 16,
        bottom: 96,
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: "8px 14px",
        borderRadius: 16,
        // 批 3：4 档字号（0/1/2/3 → 12/14/18/24 px）。默认 0=12px 与现状字节等价。
        fontSize: [12, 14, 18, 24][b.ui.boot?.captionFontSize ?? 0],
        fontFamily: "system-ui, sans-serif",
        pointerEvents: "auto",
        touchAction: "manipulation",
        cursor: "default",
        background: "var(--dsw-alias-bg-layer-3)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        border: "1px solid var(--dsw-alias-border-l2, rgba(139, 148, 158, 0.28))",
        boxShadow: "0 8px 24px rgba(15, 17, 21, 0.18)",
        color: "var(--dsw-alias-label-primary)",
        // 批 3：3 档宽度（0/1/2 → 50vw/70vw/90vw）。默认 1=70vw。
        maxWidth: ["50vw", "70vw", "90vw"][b.ui.boot?.captionMaxWidth ?? 1],
        // 批 3：浮层最大高度（24px 多行时不盖输入框）。maxHeight 30vh + overflow hidden。
        maxHeight: "30vh",
        overflow: "hidden",
        animation: "dshvm-fadein 0.25s ease"
      },
      children: [
        expanded && pastItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          "div",
          {
            "data-dshvm": "caption-history",
            style: {
              display: "flex",
              flexDirection: "column",
              gap: 4,
              maxHeight: "14vh",
              overflowY: "auto",
              overscrollBehavior: "contain",
              paddingBottom: 6,
              borderBottom: "1px solid var(--dsw-alias-border-l1, rgba(139, 148, 158, 0.2))",
              fontSize: "0.92em",
              color: "var(--dsw-alias-label-secondary, var(--dsw-alias-label-tertiary))"
            },
            children: pastItems.map((line, idx) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { style: { overflowWrap: "anywhere", wordBreak: "break-word", lineHeight: 1.45 }, children: line }, idx))
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 10, minWidth: 0, overflowY: "auto", overscrollBehavior: "contain" }, children: [
          b.ui.playing && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { "aria-hidden": "true", style: { display: "inline-flex", alignItems: "flex-end", gap: 2, height: 12, flexShrink: 0 }, children: [0, 1, 2].map((i) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "span",
            {
              className: "dshvm-eq-bar",
              style: {
                width: 3,
                height: "100%",
                borderRadius: 99,
                background: "#2ea043",
                transformOrigin: "bottom",
                animation: `dshvm-eq 0.85s ease-in-out ${i * 0.18}s infinite`
              }
            },
            i
          )) }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "span",
            {
              role: "status",
              "aria-live": "polite",
              className: "dshvm-caption",
              style: {
                whiteSpace: "normal",
                overflowWrap: "anywhere",
                wordBreak: "break-word",
                flex: 1,
                minWidth: 0,
                lineHeight: 1.45
              },
              children: currentText
            },
            currentText
          ),
          pastItems.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "button",
            {
              type: "button",
              "data-dshvm": "caption-history-toggle",
              "aria-expanded": expanded,
              onClick: () => {
                const next = !expanded;
                setExpanded(next);
                bus.holdCaptionLinger(next);
              },
              style: { ...pillBtnStyle, color: "var(--dsw-alias-label-secondary)" },
              children: expanded ? t("captionHistoryHide") : t("captionHistoryOpen", { count: pastItems.length })
            }
          ),
          b.ui.playing ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "button",
            {
              type: "button",
              onClick: () => bus.skipAudio(),
              "aria-label": t("skipReading"),
              style: pillBtnStyle,
              children: t("skipReading")
            }
          ) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "button",
            {
              type: "button",
              onClick: () => bus.dismissCaption(),
              "aria-label": t("captionDismiss"),
              style: pillBtnStyle,
              children: t("captionDismiss")
            }
          )
        ] })
      ]
    }
  );
}
return module.exports; } });

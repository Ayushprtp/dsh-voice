# dsh-voice-mode

[![npm version](https://img.shields.io/npm/v/dsh-voice-mode?style=flat-square&color=cb3837)](https://www.npmjs.com/package/dsh-voice-mode)
[![npm downloads](https://img.shields.io/npm/dm/dsh-voice-mode?style=flat-square&color=blue)](https://www.npmjs.com/package/dsh-voice-mode)
[![Plugin Security Scan](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/hol-scanner.yml)
[![CI](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/qishuilalala/dsh-voice-mode/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/qishuilalala/dsh-voice-mode?style=flat-square)](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE)

面向 **DeepSeek Harness（DSH）** 网页端与官方桌面端的全双工语音对话插件：在宿主端本地完成流式语音识别并写入可编辑草稿，模型回复生成时按句合成朗读并配实时字幕，朗读期间开口或按键即可随时打断。默认路径无需额外配置语音识别密钥；宿主对话大模型按原有配置计费与联网。

**简体中文** · [English](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/README.en.md) · [版本记录](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CHANGELOG.md) · [兼容契约](https://github.com/qishuilalala/dsh-voice-mode/blob/main/docs/compat-contract.md)

![dsh-voice-mode 全双工语音对话](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/assets/hero-banner.png)

---

## 核心功能

- **宿主本地流式语音输入（ASR / STT）**：基于 `sherpa-onnx` 运行 `zipformer2` 流式识别与可选 `SenseVoice` 定稿重译（自动标点与数字/日期规范化），边说边出字、实时回填会话草稿；默认停顿约 1.5 秒断句、再静音约 1.2 秒自动发送，也可关闭自动发送仅作语音听写。
- **三种收音交互模式**：支持「持续聆听（`toggle`）」「按住说话（`hold`，支持直接长按麦克风按钮或键盘 `Ctrl` / macOS `⌃ Control`）」「说完就关（`once`）」；可在设置页、桌面右键菜单或触屏 `⋯` 菜单即时切换。
- **五类逐句朗读引擎（TTS）**：默认使用微软 Edge 在线朗读；支持完全本地离线的中文 VITS 与中英混读 Kokoro（103 音色），也支持接入 7 家内置 OpenAI 兼容在线预设（可按预设独立保存 API Key）、自定义端点与小米 MiMo 语音合成；远程服务超时或异常时可自动回退本地引擎。
- **实时字幕浮层与紧凑模式**：朗读期间在右下角展示 4 档字号、3 档最大宽度的实时字幕（移动端避让底部安全区，播毕支持最近 8 句回看）；关闭状态条与字幕后，全部收音、朗读、计时与告警状态可收拢到输入框旁的单个麦克风按钮上。
- **自然打断与短词让位**：朗读期间开口即可终止当前音频与在途合成队列，并通过 2 秒预录环拼回刚开口的前半句语音（防吞字）；随口回应「嗯 / 对」等短词时自动暂停让位 1.5 秒后继续朗读；外放无回声消除环境下可自动切换或手动指定为按住打断。
- **口语纠错与可选唤醒词**：可在设置面板可视化维护识别纠错词表（修正人名、术语与中英混读听错写法），可选开启发送前大模型轻量纠错与待机唤醒词。

![语音模式实录：流式转写 → 停顿发送 → 按句朗读 + 实时字幕](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-voice-flow.gif)

![紧凑形态：语音状态收拢到右下角麦克风按钮](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/demo-compact-ui.gif)

---

## 安装与快速开始

**环境要求**：DeepSeek Harness `>=0.1.1-rc.2 <0.4.0-0`（已实测覆盖 `0.1.1-rc.2` 至 `0.3.0-rc.4` 的客户端注入锚点、双端类型检查与隔离运行态冒烟；0.3.x 宿主自身要求 Node 24+），Node.js `>=18.0.0`，支持 `getUserMedia` 与 Web Audio 的现代浏览器（Chrome / Edge / Firefox / Safari 16+）或 DSH 官方桌面客户端。

```sh
# 方式一：从 npm 安装（推荐；按实际环境替换 web 等 profile 名称）
dsh plugin --profile web add dsh-voice-mode

# 未全局安装 dsh CLI 时等价写法：
npx -y @deepseek-ai/dsh plugin --profile web add dsh-voice-mode

# 方式二：源码构建安装（使用 Node.js 22.18+ 的 22.x 版本与 pnpm 11）
git clone https://github.com/qishuilalala/dsh-voice-mode.git
cd dsh-voice-mode/plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run build
dsh plugin --profile web add .
```

组合包插件安装或升级后需**重启 DSH 宿主进程**生效。首次进入语音模式时会自动按需下载本地识别模型（约 160MB 流式模型 + 可选约 228MB SenseVoice 定稿模型，支持 `.part` 断点续传，状态条实时显示下载进度；中国大陆网络可在设置中将模型镜像填为 `https://hf-mirror.com`，也可提前在包目录执行 `npm run prefetch` 预热缓存）。

---

## 操作手势与快捷键（Windows / Linux 与 macOS 对照）

| 操作场景 | Windows / Linux | macOS | 行为说明 |
| --- | --- | --- | --- |
| 进入 / 退出语音模式 | `Ctrl+Shift+V` | `⌃ Control + ⇧ Shift + V` | 应用内全局切换（注意 macOS 默认使用 `Control` 而非 `⌘ Command`）；可在设置「快捷键」中点「录制」改键或留空停用 |
| 输入框内快速切换 | `Alt+Enter` | `⌥ Option + Return` | 光标在聊天输入框内时切换语音模式，不插入换行，不占用 `Ctrl/⌘ + Enter` 发送键 |
| 持续聆听（`toggle`，默认） | 直接说话；说话中按住 `Ctrl` 立即发 | 直接说话；说话中按住 `⌃ Control` 立即发 | 停顿约 1500ms 断句进草稿、再静音约 1.2s 自动发送；说话时按住 `Ctrl` / `⌃ Control` ≥250ms 松开可立即发送 |
| 按住说话（`hold`）指针/触屏 | 按住麦克风按钮说话，松开发送 | 按住麦克风按钮说话，松开发送 | 未进入语音模式时**直接按住麦克风按钮即可开录**，松手发送并在本轮回复结束后自动退出；按住期间上滑或按 `Esc` 取消 |
| 按住说话（`hold`）键盘 | 进入后长按 `Ctrl`（≥220ms） | 进入后长按 `⌃ Control`（≥220ms） | 已进入语音模式时按住 `Ctrl` / `⌃ Control` 持续收音、松开即发；按 `Esc`、切走窗口或组合按其他键自动放弃本段 |
| 说完就关（`once`） | 说完一句自动停麦，播完自动退出 | 说完一句自动停麦，播完自动退出 | 适合单轮提问；朗读期长按麦克风或按 `Ctrl` / `⌃ Control` 打断后会恢复收音并留在语音模式 |
| 打断或停止朗读 | 开口说话 / 按住 `Ctrl` / `Esc` | 开口说话 / 按住 `⌃ Control` / `Esc` | 自动打断下开口即停；手动打断（`manual`）下朗读期按住麦克风或 `Ctrl` / `⌃ Control` 打断；按一次 `Esc` 停播，连按两次 `Esc` 退出 |
| 快捷菜单 | 右键点击麦克风按钮（或菜单键） | 右键 / 双指点按麦克风按钮 | 触屏端点击麦克风旁 `⋯` 按钮（或空闲非按住态长按 450ms），快速切换交互模式、朗读范围、字幕、状态条与自动发送，以及**重播上一句 / 上一轮** |

---

## 设置面板与全部配置项

**所有 dsh 版本通用入口：设置（Settings）→ 语音模式（Voice Mode）**。按宿主版本另有次要入口：

- `dsh <= 0.1.5`：设置 → Plugins → 插件配置 → 语音模式
- `dsh >= 0.1.6-alpha`：左侧 **Plugins** → 已安装的 `dsh-voice-mode` → 详情页「语音模式」卡片（`0.1.7+` 起设置保存在 `$DSH_HOME/voice-mode.settings.json`，权限 `0600`；如需恢复默认，请将文件内容改为 `{}` 而不要直接删除文件）

![四分段设置面板（语音输入 / 朗读 / 显示与交互 / 高级）](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/settings-panel.png)

### 完整设置项说明表（36 项）

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `ttsEngine` | `edge` | 朗读引擎：`edge` 微软在线（默认）/ `vits` 本地中文 / `kokoro` 本地中英混读 / `openai` OpenAI 兼容服务 / `mimo` 小米 MiMo；**即时生效** |
| `kokoroModel` | `int8` | Kokoro 模型精度：`int8`（默认，约 109MB，CPU 推荐）/ `fp32`（约 311MB，高音质）；共用 103 音色；**即时生效** |
| `voice` | 按引擎 | 朗读音色：VITS 5 说话人；Kokoro 103 音色（下拉 + ◀▶ 切换，常用男声 `62/68/75/76` 置顶）；Edge 全量 322 音色；行内「试听」可即时预览；**即时生效** |
| `rate` | `1.1` | 朗读语速倍率（`0.5` 慢速 ～ `2.0` 快速）；**即时生效** |
| `interruptLevel` | `0` | 发声打断灵敏度（服务端 VAD 帧检测 + 回声门控）：`0` 高门槛（3 帧）/ `1` 中（2 帧）/ `2` 低（1 帧） |
| `bargeInMode` | `detect` | 打断方式：`detect` 自动探测原生回声消除（未生效时朗读期自动切为长按打断）/ `auto` 强制开口即打断（耳机推荐）/ `manual` 手动长按麦克风或 `Ctrl` 打断（外放推荐） |
| `echoGateDb` | `6` | 无原生回声消除时的回声门控阈值（`3`–`12` dB）；原生回声消除生效时不参与门控 |
| `silenceMs` | `1500` | 判定一句话说完的静音停顿毫秒数（`500`–`30000`） |
| `idleTimeoutMinutes` | `5` | 无活动自动退出语音模式的分钟数（`1`–`120`；朗读与回合运行计为活动，硬上限 2 小时） |
| `modelHost` | 空（官方源） | 模型下载源覆盖（中国大陆网络可填 `https://hf-mirror.com`）；下次下载即生效 |
| `autoSend` | `true` | 静音到点自动发送（连续多段拼为一条）；关闭后只写入输入框草稿（按住 `Ctrl` 或 `hold` 松手仍发送）；**即时生效** |
| `autoResume` | `false` | 切换回上次语音会话时自动恢复进入语音模式（默认关） |
| `mode` | `toggle` | 交互模式：`toggle` 持续聆听 / `hold` 按住说话、松开发送 / `once` 说完一句、回复播完自动退出；**即时生效** |
| `readAloud` | `voice` | 朗读范围：`voice` 仅语音模式下的回复 / `always` 当前可见会话的所有回复（含打字发送）/ `off` 不朗读；**即时生效** |
| `showStatusBar` | `true` | 输入框上方的语音状态条开关；关闭后状态收拢到麦克风按钮旁；**即时生效** |
| `showCaptions` | `true` | 朗读期间右下角实时字幕浮层开关；**即时生效** |
| `shortcut` | `Ctrl+Shift+V` | 进入 / 退出语音模式的全局快捷键（修饰键 + 字母/数字/Enter/Space/Tab，支持面板「录制」，留空停用）；**即时生效** |
| `composerShortcut` | `Alt+Enter` | 光标在聊天输入框内时的切换快捷键（macOS 为 `Option+Return`，不插入换行，留空停用）；**即时生效** |
| `wakeWord` | 空（关） | 待机唤醒词（如「你好小D」，建议 3–4 字）：仅在 `toggle` 模式空闲待机时生效，可与指令连说并自动剥离词头，每句断句或打断后回到待机 |
| `toolBeep` | `false` | 模型调用工具时是否播放轻提示音（默认关） |
| `spokenFormat` | `true` | 仅为当前活跃语音会话注入「口语化短句、不输出 Markdown 排版符号」提示词；**即时生效** |
| `senseVoice` | `true` | 定稿是否使用 SenseVoice 重译补标点与逆文本归一化（关闭可省约 228MB 模型下载，仅跑流式识别） |
| `senseITN` | `true` | SenseVoice 逆文本归一化开关（将口语数字、日期、金额转为规范书面格式） |
| `openaiPreset` | 空（手动） | 在线 TTS 预设：`siliconflow-cosyvoice2` / `siliconflow-fish` / `openrouter-openai` / `openai-official` / `groq-playai` / `selfhosted-kokoro` / `selfhosted-vllm`（或 `custom` 自定义）；**即时生效** |
| `openaiBaseUrl` | 空（跟随预设/配置） | 在线 TTS 接口地址覆盖（优先级：设置面板 > 内置预设 > 宿主配置文件）；**即时生效** |
| `openaiModel` | 空（跟随预设/配置） | 在线 TTS 模型名覆盖（优先级同上）；**即时生效** |
| `openaiApiKey` | 空（回落配置） | 在线 TTS 全局备用密钥（仅以 `0600` 权限存宿主侧，接口永不回传明文）；**即时生效** |
| `openaiApiKeys` | `{}` | 按预设 ID 独立保存的在线 TTS 密钥表（优先级高于全局密钥，切换预设自动切换对应密钥，接口仅返回布尔状态）；**即时生效** |
| `mimoApiKey` | 空（回落配置） | 小米 MiMo 独立 API Key（走 `api-key` 请求头，与 OpenAI 兼容密钥隔离存储、永不回传明文）；**即时生效** |
| `asrReplacements` | `[]` | 识别后替换词表 `[{from:[听错写法], to:目标写法}]`（上限 200 条 / 12KB，中间结果与定稿均改写，面板显示命中计数）；**即时生效** |
| `captionFontSize` | `0` | 字幕字号档位：`0`=12px / `1`=14px / `2`=18px / `3`=24px |
| `captionMaxWidth` | `1` | 字幕最大宽度档位：`0`=50vw / `1`=70vw / `2`=90vw |
| `backchannelYield` | `true` | 短应答让位：朗读期用户插话「嗯 / 对」自动暂停让位，继续说长句则升级为硬打断 |
| `yieldMs` | `1500` | 短应答让位等待窗口毫秒数（`500`–`3000`），窗口结束未继续说话则恢复朗读 |
| `bargeInSalvage` | `true` | 打断语音抢救：确认打断时将语音起点前 250ms 起的预录音频并入新识别段，防止起音被吞 |
| `llmCorrect` | `false` | 发送前大模型轻量纠错（复用宿主已配置模型修正同音错字与标点，失败或超时自动回退原文） |
| `remoteAsrBaseUrl` | 跟随 `remoteAsr.baseUrl` | Maya：远程语音识别地址（仅 http(s)、不带用户名密码）；留空 = 关闭远程识别；面板「测试连接」可验证；**即时生效** |
| `remoteAsrModel` | 跟随 `remoteAsr.model` | Maya：发给识别服务的模型名；**即时生效** |
| `remoteAsrLanguage` | 跟随 `remoteAsr.language` | Maya：语言提示（如 `hi`），留空 = 服务端默认；**即时生效** |
| `remoteAsrApiKey` | 空（回落配置） | Maya：远程识别 Bearer 密钥（仅以 `0600` 权限存宿主侧，接口永不回传明文）；**即时生效** |
| `remoteAsrTimeoutMs` | 跟随 `remoteAsr.timeoutMs` | Maya：每段识别超时（`1000`–`60000` 毫秒）；**即时生效** |
| `remoteAsrOnFailure` | 跟随 `remoteAsr.onFailure` | Maya：失败时 `drop` 丢弃该句 / `local` 用内置识别文字；**即时生效** |
| `remoteAsrHidePartials` | 跟随 `remoteAsr.hidePartials` | Maya：隐藏内置识别的实时中间结果；**即时生效** |
| `remoteAsrFailureNotice` | 跟随 `remoteAsr.failureNotice` | Maya：每次连续失败朗读一次的提示（留空 = 只在状态条提示）；**即时生效** |

**生效时机分四档**：① 即时生效（快捷键、交互模式、朗读范围、自动发送、字幕与状态条开关、朗读引擎/预设/密钥/音色/语速、纠错词表、口语化提示词、模型镜像）② 下次识别生效（SenseVoice 定稿重译、逆文本归一化）③ 下一段话生效（静音停顿阈值）④ 下次进入语音模式生效（打断灵敏度/方式、回声门控、自动恢复、唤醒词、工具提示音、字幕字号/宽度、让位与打断抢救、LLM 纠错、空闲超时）。未立即生效的修改会在面板顶部提示其**当前生效值**。

### 本地音色与常用 Edge 音色

> **官方桌面端（Electron）说明**：桌面端宿主的 Electron V8 沙箱限制原生外部缓冲区，插件在运行本地 `kokoro` 时会自动探测并调用系统 `PATH` 上的独立 Node.js（`>=18`，或通过环境变量 `DSHVM_NODE` 指定可执行文件路径）。若本机未安装独立 Node.js，请使用默认的 `edge` 或纯 WASM 的本地 `vits`。

- **本地 VITS（纯中文，5 说话人）**：`suyingxue`（素映雪·女）、`gunian`（顾念·男）、`fushiyu`（傅斯遇·女）、`bingjiao`（冰娇·男）、`bazong`（霸总·男）
- **本地 Kokoro（中英混读，103 音色）**：置顶常用男声 `62`（深沉）、`68`（浑厚）、`75`（清亮）、`76`（磁性）；常用中文女声 `48`（小北）、`49`（小妮）、`50`（小小）、`51`（小艺）
- **常用 Edge 音色**（可在包目录运行 `node scripts/list-voices.mjs` 查看全部 322 个音色）：

| Edge ShortName | 说明 |
| --- | --- |
| `zh-CN-XiaoxiaoNeural` | 晓晓 · 普通话女声（默认） |
| `zh-CN-XiaoyiNeural` | 晓伊 · 普通话女声 |
| `zh-CN-YunxiNeural` | 云希 · 普通话男声 |
| `zh-CN-YunjianNeural` | 云健 · 普通话男声 |
| `zh-CN-YunyangNeural` | 云扬 · 普通话男声 |
| `zh-CN-liaoning-XiaobeiNeural` | 小北 · 东北话女声 |
| `zh-HK-HiuMaanNeural` | 晓曼 · 粤语女声 |
| `zh-TW-HsiaoYuNeural` | 小雨 · 台湾国语女声 |
| `en-US-AriaNeural` | Aria · 英语女声 |

---

## 进阶配置文件示例（`settings.yaml` / `cordis.patch.yml`）

除图形设置面板外，也可在宿主配置文件中为插件播种初始默认值（运行时以设置面板保存值为最高优先级，`enabled`、`cacheDir`、`allowLan` 等宿主级开关仅由配置文件控制）：

### OpenAI 兼容在线 TTS（`ttsEngine: openai`）

可在设置面板直接选择 7 家内置预设并填写各预设独立密钥，也可在宿主配置中接入自建 [vLLM-Omni](https://github.com/vllm-project/vllm-omni)、[Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) 或 [OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/tts) 等兼容 `POST /v1/audio/speech` 的服务端：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    enabled: true
    ttsEngine: openai
    voice: vivian
    openaiTts:
      baseUrl: http://127.0.0.1:8091/v1
      apiKey: ''
      apiKeys:
        siliconflow-cosyvoice2: ''
        openrouter-openai: ''
        openai-official: ''
      model: Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice
      voice: vivian
      responseFormat: mp3
      timeoutMs: 8000
      fallback: kokoro
      fallbackVoice: zf_xiaobei
      instructions: ''
```

### 小米 MiMo 语音合成（`ttsEngine: mimo`）

小米 MiMo 使用独立的 `POST /v1/chat/completions` 音频输出接口与 `api-key` 请求头，密钥与 OpenAI 兼容引擎完全隔离（官方文档见 <https://mimo.mi.com>）：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    ttsEngine: mimo
    voice: 冰糖
    mimoTts:
      apiKey: ''
      baseUrl: https://api.xiaomimimo.com/v1
      model: mimo-v2.5-tts
      voice: mimo_default
      instructions: ''
      responseFormat: wav
      timeoutMs: 8000
      fallback: kokoro
      fallbackVoice: zf_xiaobei
```

### 远程语音识别（Maya）与工具进度朗读（`remoteAsr`、`progressSpeech`）

Maya 补丁。最终转写改用 OpenAI 兼容的语音识别服务（如 Maya Transcribe，支持印地语、Hinglish 与英语），并在智能体调用工具时朗读简短进度。`remoteAsr.baseUrl` 为空时，行为与上游完全一致。

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    senseVoice: false            # 最终转写由远程服务完成
    remoteAsr:
      baseUrl: http://<你的ASR主机>:8201/v1
      model: maya-transcribe
      language: ''               # 可选语言提示，如 hi
      hidePartials: true         # 内置实时预览只懂中/英
      timeoutMs: 15000
      onFailure: drop            # drop | local
      failureNotice: '语音识别暂时不可用。'
      partialIntervalMs: 0       # 如 1500 = 说话时显示印地语实时预览字幕（0 = 关）
    progressSpeech:
      enabled: auto              # auto = 配置 remoteAsr 时开启
      language: auto             # auto | hinglish | en（attentionSpeech 同用）
      stillAfterMs: 20000
      labels: { splitwise: Splitwise 查询 }
    attentionSpeech:
      enabled: auto
    spokenStyle:
      enabled: auto              # auto = 配置 remoteAsr 时开启
      hindiScript: roman         # roman | devanagari
    asrReplacementPresets: [team-zappian]
```

| 配置项 | 默认 | 说明 |
|---|---|---|
| `remoteAsr.baseUrl` | `''` | 服务地址。每句定稿以 16 kHz WAV POST 到 `{baseUrl}/audio/transcriptions`。为空 = 内置 SenseVoice（无变化）。仅 http(s)，拒绝重定向。 |
| `remoteAsr.onFailure` | `drop` | 服务失败或超时时：`drop` 丢弃该句（不发送给智能体），状态条显示「Maya ASR 不可用」，每个失败连段只朗读一次 `failureNotice`；`local` 使用内置识别文本（只懂中/英）。 |
| `remoteAsr.hidePartials` | `true` | 隐藏内置中/英实时预览，只显示并发送远程定稿文本。 |
| `remoteAsr.partialIntervalMs` | `0`（关） | 说话时的实时文本：约每 N 毫秒（最小 500）把当前句已说部分发给服务，结果作为**预览字幕**显示在状态条。只有定稿文本会进入草稿或发给智能体，预览从不发送。不足约 0.8 秒的语音不预览；同一时间最多一个预览请求；定稿进行中不预览。定稿、打断或重置会取消在途预览；预览失败静默（无提示，不影响定稿）。每次预览都是一次额外请求，共享服务器上建议间隔 ≥1000 ms。 |
| `attentionSpeech.*` | `auto` | 智能体等待**屏幕上**的审批（`approvalTemplate`，`{tool}` 为工具名）或提问（`questionTemplate`）时朗读一句，并暂停「仍在进行」计时。语音**绝不**批准或拒绝：请在屏幕上确认。 |
| `progressSpeech.*` | `auto` | 工具开始时朗读一句，超过 `stillAfterMs` 仍在运行再提示一次；`silentTools` 中的工具不播报；下一步/回合结束/出错/打断即清除。 |

空/空白结果视为「无语音」而非错误；打断会取消在途请求且不计失败。**隐私：** 配置 `remoteAsr` 后音频会离开本机发往 `baseUrl`，请使用自己控制的局域网服务，并留意插件自身路由的 `allowLan`。

**设置面板（P0-3）。** 设置 → 语音模式 → 高级 →「远程语音识别（Maya）」提供同样的字段（`remoteAsrBaseUrl`、`remoteAsrModel`、`remoteAsrLanguage`、`remoteAsrApiKey`、`remoteAsrTimeoutMs`、`remoteAsrOnFailure`、`remoteAsrHidePartials`、`remoteAsrFailureNotice`）。面板显示当前生效值：YAML 的 `remoteAsr` 是基线，面板修改优先且即时生效（无需重启）。在面板里清空地址会关闭远程识别，即使 YAML 里配了地址。密钥与 `openaiApiKey` 同样处理：只存宿主 `0600` 设置文件，`GET /voice-mode/settings` 与 `/config` 永不回传（只回 `keys.remoteAsrApiKey: true/false`），可用「清除」按钮清除（`clearSecrets: ["remoteAsrApiKey"]`）；面板密钥留空时回落 `remoteAsr.apiKey`。地址在表单里校验一次，宿主再校验一次（仅 http(s)、不带用户名密码；非法值返回 HTTP 400）。

**测试连接。** 按钮调用 `POST /voice-mode/remote-asr/test`。宿主把 0.5 秒静音以 WAV 发到**已保存**的地址，返回 `{ ok, ms, status, error? }`（`error` 取值：`not_configured`、`invalid_url`、`http_error`、`timeout`、`refused`、`redirect`、`network`、`bad_response`）。该路由不接受浏览器传来的地址或密钥，永不返回密钥，拒绝重定向，并与其它 `/voice-mode/*` 路由使用相同的守卫（除非 `allowLan` 否则只允许回环、同源校验、每分钟 10 次限流）。

**局域网与 `allowLan`。** 识别请求由宿主进程发出，所以在默认 `allowLan: false` 下也能使用 `http://192.168.0.10:8201/v1` 这样的局域网地址。`allowLan` 只控制哪些机器能访问插件自身的 HTTP 路由（语音界面），不限制宿主把音频发往哪里。即使 `allowLan: true`，写设置也只允许回环。

**延迟测量（P1-5）。** 打开开发者埋点开关（浏览器控制台执行 `localStorage.setItem('dsh-voice-mode.telemetry', '1')` 后刷新）。之后每个语音回合测量三段：说完 → 定稿文本（再拆为说完 → 定稿上传，以及宿主测得的远程 ASR 请求耗时）、定稿 → 智能体首 token、首 token → 真实首音播放。每个回合按语言标记 `hi`（天城文或 Hinglish）或 `en`。状态条显示最近 200 个回合的滚动 p50/p95 与目标（定稿 < 0.6 s、首音 < 1.5 s）的对比；「复制诊断」附带按语言拆分的全部阶段。`GET /voice-mode/latency` 以 JSON 返回同一汇总（与其它路由同一守卫：除非 `allowLan` 否则仅回环、同源、限流）；宿主每个回合另记一行日志。只保存耗时与语言标记，从不保存转写文本。开关关闭时浏览器不发出任何新请求。针对 Maya 服务的合成基线见 `docs/maya-latency-baseline.md`（脚本 `scripts/bench-maya-latency.mjs`）。

**状态提问（`statusSpeech`，P2-9）。** 智能体工作期间，可以说一句简短的状态提问，例如「status?」「kya hua」「kitna hua」「kahan tak pahuncha」「abhi kya chal raha hai」「what are you doing」「how long」。插件根据进度状态（当前工具、已用时间、已完成工具数）直接朗读回答，例如「Abhi splitwise groups stats chal raha hai. 42 second ho gaye, 1 tool ho chuke.」，并且**不会**把这句话发送给智能体，回合不被打断。只匹配简短语句：每个词都必须是状态短语（`phrases`）或填充词（`fillers`），且不超过 `maxWords` 个词。「fix the status bar」「update the status page」这类指令照常发送给智能体。浏览器只在宿主报告该功能开启时才询问宿主（`POST /status-query`）；没有运行中的回合、朗读关闭或检查失败时，文本照常发送。屏幕上的审批与提问绝不会被回答。

```yaml
    statusSpeech:
      enabled: auto              # auto = 配置 remoteAsr 时开启
      maxWords: 7
      language: auto             # auto | hinglish | english（auto = 按提问判断）
      useTalker: false           # 可选：用 LLM 把最新工具结果概括成一句话
    talker:                      # 仅供 useTalker: true 的功能使用
      baseUrl: ''                # 空 = dsh 自带 llm 服务（智能体默认模型）
      # baseUrl: http://<局域网LLM主机>:8091/v1
      model: ''                  # 如 qwen4-35b-a3b
      maxTokens: 60
      timeoutMs: 2500            # 超时则改为朗读模板
      reasoningOff: true         # 发送 reasoning_effort "off"
```

| 配置项 | 默认 | 说明 |
|---|---|---|
| `statusSpeech.enabled` | `auto` | `auto` = 仅在设置了 `remoteAsr.baseUrl` 时开启。关闭 = 无额外请求，与上游一致。 |
| `statusSpeech.phrases` / `fillers` / `maxWords` | 内置列表、`7` | 匹配器，内置英语、Hinglish 与天城文短语。 |
| `statusSpeech.hinglish` / `english` | 模板 | `busy`（有工具在运行）与 `thinking`；占位符 `{tool}` `{elapsed}` `{done}` `{steps}`。 |
| `statusSpeech.useTalker` | `false` | 让 talker 用一句话概括最新工具结果；超时或出错时朗读模板。 |
| `talker.*` | 关 | `baseUrl` 为空时使用 dsh 自带 llm 服务；设置后调用 OpenAI 兼容 `/chat/completions`（密钥只留在宿主，发送前先做密钥脱敏）。 |

**长回合结果播报（`turnSummary`，P2-10）。** 长回合（至少 `minDurationMs`，默认 20 秒，或至少 `minTools` 个工具，默认 3）结束时，在朗读答案**之前**先说一句简短结果，例如「Ho gaya: 3 tools chale, 42 second laga.」或「Done: 3 tools ran in 42 seconds.」，随后照常朗读完整答案。短回合不播报。语言 `auto` 跟随你最后一条消息（含天城文或 Hinglish 词 → Hinglish）。顺序如何保证：回合已经算长时，某一步答案的前几句最多暂缓 `holdMs`（默认 2 秒）。如果这一步随后调用工具，暂缓的句子原样朗读、不加结果句；如果这一步结束或暂缓到时，先朗读结果句，再按原顺序朗读这些句子。打断会丢弃暂缓的句子。`useTalker: true` 时结果句由 talker 生成（超时回退模板），回合结束信号会等结果句与暂缓句入队后再发出。

```yaml
    turnSummary:
      enabled: auto              # auto = 配置 remoteAsr 时开启
      minDurationMs: 20000       # 长回合 = 至少这么久（0 = 不看时长）……
      minTools: 3                # ……或至少这么多工具（0 = 不看工具数）
      holdMs: 2000
      language: auto             # auto | hinglish | english
      hinglish: { tools: 'Ho gaya: {tools} chale, {elapsed} laga.', noTools: 'Ho gaya, {elapsed} laga.' }
      english:  { tools: 'Done: {tools} ran in {elapsed}.', noTools: 'Done after {elapsed}.' }
      useTalker: false
```

**语音路由与 talker（`voiceRouter`，Maya C1–C4、E4）。** 每条语音定稿在发送前先路由。先走规则，不调用 LLM：英语、印地语与 Hinglish 的**控制**词（`stop` / `ruko` / `bas` / `chup` → 停止朗读；`repeat` / `dobara bolo` / `phir se bolo` → 重复上一句；`slower` / `dheere` 与 `faster` / `tez` → 在音色支持时调整语速——Maya 音色不支持，插件会如实说明；`louder` / `zor se` 与 `quieter` / `dheere bolo` → 浏览器端播放音量；`new session` / `naya session`；`switch to <名称> session` / `<名称> session pe jao`；`tell <名称> session …` / `<名称> session ko bolo …`），然后是**状态**提问（`statusSpeech`）。控制短语只有在整句话就是该短语加填充词时才匹配，因此「stop the server」仍是普通任务。其余**有风险**的语句（delete、deploy、push、send、pay、transfer、rm、drop 等英语/印地语/Hinglish 词，以及 `riskyWords`）一律发送给智能体。之后，仅当设置了 `talker.baseUrl` 时，talker LLM 在 `routeTimeoutMs`（默认 800 ms）内以严格 JSON 选择 `chat`、`task` 或 `detail`。超时、解析失败、置信度低于 `minConfidence` 或没有 talker → **task**（正常路径：空闲时发起、运行中 steer）。`chat`（寒暄、致谢、关于已说内容的简单问题）由 talker 用一句短话回答（≤ 60 token、≤ 2.5 秒，只读上下文：最近 `contextTurns` 行与脱敏后的近期工具结果；不调用工具），**不会**唤醒智能体；打断会中止它；失败时朗读固定句子。屏幕上有审批或提问时，语音不回答任何内容：每句话都走正常路径，审批留在屏幕上。会话命令使用 dsh 公开的会话服务，绝不猜测：标题唯一明确匹配时立即执行；多个或没有匹配时显示屏幕选择框；发往其他会话的风险消息需要屏幕确认；归档会话与子代理会话一律拒绝。路由 LLM 只在显式设置 `talker.baseUrl` 时调用（绝不经由 dsh 自带 llm 服务），进入语音模式时发一次 1 token 请求预热提示词。`progressSpeech.useTalker: true`（默认关）会在同一 `minGapMs`/`maxPerTurn` 预算内，用 talker 补一句工具刚发现了什么，答案开始后不再播报。`eval-router` 脚本在 62 条标注路由集上测量错误路由率（默认桩，`--live` 连接 talker），详见 docs/maya-integration.md 第 8 节。

```yaml
    voiceRouter:
      enabled: auto              # auto = 设置 remoteAsr 时开启；false = 上游路径，无请求
      llm: true                  # 需要 talker.baseUrl；false = 只用规则
      minConfidence: 0.7
      routeTimeoutMs: 800
      llmMaxWords: 30            # 更长的语句直接发给智能体
      contextTurns: 6
      controlWords: {}           # 额外短语，例如 { stop: ['thehro'] }
      riskyWords: []             # 额外风险词
    talker: { baseUrl: http://<maya-host>:8091/v1, model: qwen4-35b-a3b }
    progressSpeech: { useTalker: false }
```

#### 播报语言、口语风格与团队词表（Maya P0-4、P1-8）

| 配置项 | 默认 | 说明 |
|---|---|---|
| `progressSpeech.language` | `auto` | 进度播报**和**屏幕提醒播报的语言。`hinglish`、`en` 为固定语言；`auto` 跟随该会话用户最近一句**定稿**转写：含天城文或常见 Hinglish 词（`haan`、`karo`、`batao`、`kya` 等）→ Hinglish，否则英语；首句定稿前为 Hinglish。英文句：「One moment, running {tool}.」「Still working on {tool}.」「Approval needed on screen: {tool}.」「There is a question on screen, please answer it there.」 |
| `progressSpeech.*Template`、`attentionSpeech.*Template` | 内置 Hinglish | 填写自定义文本即覆盖语言选择；与内置模板相同的值视为「未设置」。 |
| `spokenStyle.enabled` | `auto` | 在语音提示词末尾追加口语风格规则：用用户的语言回答、数字按口语说法读、绝不朗读代码/命令/URL/表格。`auto` = 仅配置 `remoteAsr` 时；`true` = 始终。关闭时提示词与上游逐字节一致。 |
| `spokenStyle.hindiScript` | `roman` | 回答中印地语的书写方式：`roman`（适合读拉丁字母的音色）或 `devanagari`（天城文）。 |
| `asrReplacementPresets`（配置） | `[]` | 命名纠错预设，合并在 `asrReplacements` **之后**。`team-zappian` 纠正 Zappian、ClickGo、zp2trk、Splitwise、LiveKit、Qwen、Maya，以及实测误识别「paper lead」→「pay per lead」、「paper call」→「pay per call」。B1 起还纠正 Hinglish 评测中 Maya Transcribe 的实际输出：「cligo」「clickto」→ ClickGo、「zp to」→ zp2trk、「post back」「post bag(s)」→ postback(s)、被拆开的 sub ID（「s 2」「s एक」「एस 3」「s two」→ s1–s7；不收「s one」，因为它也会命中印地语词「sone」）、「यूआर l」→ URL。注意预设写法忽略内部空格匹配（「post back」也命中「postback」）。用户规则优先：与用户词表相同的预设写法被丢弃；超出 12000 字节上限的预设规则被跳过。仅配置文件（设置面板中没有此项）。 |

中文音色读不准 Hinglish。`auto` 时，若引擎为 Edge 或 Kokoro 且音色为中文，本应为 Hinglish 的播报改用英语。**设置 → 音色** 在播报已启用、语言为 `hinglish` 或 `auto`、且音色为 Edge/Kokoro 中文音色时显示警告：请改选英语或印地语音色（如 `en-IN-…`、`hi-IN-…`），或设 `language: en`。

#### 语音指令确认、复述与语音日志（Maya A2、A3、A5）

原则：**语音永远不能自己批准、发送风险指令或回答屏幕上的提问。** 语音指令自动发送前，浏览器先询问宿主（`POST /voice-mode/voice-policy`）。宿主只做判断；只有点击才会发送。

- **风险指令（A2）。** delete、remove、deploy、push、send、email、pay、payment、transfer、refund、rm、drop、truncate、merge、force、reset、revert、revoke、publish、release、approve、upload、share、kill，以及 Hinglish / 印地语形式（hatao、mita do、bhej do、bhugtan、uda do、मिटा दो、हटाओ、भेज दो、भुगतान…）。按整词或词干匹配；拿不准即算风险。`strict` 模式下该指令**不发送**：语音状态条显示「发送 / 编辑 / 取消」确认卡，并朗读「Screen pe confirm karo」（说英语时为「Please confirm on screen」）。卡片打开期间说「haan」「yes」「send」不会发送：这些话只会追加到草稿并继续等待。
- **复述（A3）。** 超过 `readBack.minWords` 个词的指令（或风险指令）朗读一句「Aap keh rahe ho: <前 12 个词>…」/「You said: …」，并显示同一张确认卡。简短且无风险的指令照常发送。使用 Edge 公共云音色时不复述原文，只提示查看屏幕。
- **语音日志（A5）。** 每天一个 JSONL 文件，位于 `<配置目录>/voice-audit/`（目录 0700、文件 0600）。每行：时间、会话、识别文本、发送文本、动作（`sent`、`held`、`confirmed`、`edited`、`dropped`、`status-answered`）、策略决定。文本经 `redactSecrets` 脱敏。**不保存任何音频。** 超过 `retentionDays` 的文件在启动时和每天清理。可在 **设置 → 语音 → 语音日志** 或 `GET /voice-mode/voice-audit?days=N` 查看。
- 宿主检查失败或被限流时，同样显示确认卡（失败即暂停）。

| 键 | 默认 | 含义 |
|---|---|---|
| `voicePolicy.mode` | `auto` | `strict` = 风险指令等待屏幕上点「发送」；`standard` = 不暂停（只记日志）；`off`；`auto` = 配置了远程 ASR 时为 `strict`，否则关闭。 |
| `voicePolicy.riskyPatterns` | `[]` | 追加的风险模式：`word`、`stem*` 或短语（`pause all`），与内置列表合并。 |
| `voicePolicy.safeTools` | `[]` | 永不算风险的短语或工具 / 命令名（例如 `send test event`）。内置：`drop-down`、`dropdown`、`push notification`、`push to talk`、`post request`、`git status`、`git diff`、`git log`。 |
| `readBack.enabled` | `auto` | `true` / `false` / `auto`（= 配置了远程 ASR 时开启）。 |
| `readBack.minWords` | `25` | 超过此词数的指令会被复述。 |
| `readBack.maxSpokenWords` | `12` | 复述时朗读的词数上限。 |
| `voiceAudit.enabled` | `auto` | `true` / `false` / `auto`（= 配置了远程 ASR 时开启）。 |
| `voiceAudit.retentionDays` | `14` | 日志文件保留天数。 |

未配置远程 ASR 且以上键保持默认时，一切不变：没有请求、没有确认卡、没有新朗读、不写文件。插件不会切换 dsh 的权限预设或计划模式（见 `docs/maya-integration.md`）。

### 流式 Maya 朗读（`mayaTts`）

Maya 补丁 P1-6。`ttsEngine: openai` 指向 Maya TTS 服务时，设 `mayaTts.stream: true`，每句朗读改走 Maya 的 `WS /v1/tts/stream`：服务端边合成边下发 80 ms PCM 帧，客户端到达即播，句子约 50 ms 后开始发声，而不必等整句合成完（`/audio/speech` 约 1.85 s，在我们的服务上实测 5 句）。`stream: false`（默认）时不变：不建连接、无新增请求。

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    ttsEngine: openai
    openaiTts:
      baseUrl: http://<your-maya-host>:8202/v1
      model: maya
      voice: Nivedita
      responseFormat: wav
    mayaTts:
      stream: true
      wsUrl: ''                  # 为空 = 由 openaiTts.baseUrl 推导（ws://<host>:8202/v1/tts/stream）
      language: ''               # 可选语言提示，如 hi
      firstAudioTimeoutMs: 3000
      idleTimeoutMs: 3000
```

| 键 | 默认 | 含义 |
|---|---|---|
| `mayaTts.stream` | `false` | 经 WebSocket 流式朗读。仅在 `ttsEngine: openai` 时生效。 |
| `mayaTts.wsUrl` | `''` | WebSocket 地址。为空 = `openaiTts.baseUrl`（或预设地址）把 `http→ws`、`https→wss` 并追加 `/tts/stream`。 |
| `mayaTts.language` | `''` | 每句附带的语言提示。为空 = 服务端按文字脚本判断。 |
| `mayaTts.firstAudioTimeoutMs` | `3000` | 超过此时间（含建连）仍无音频 = 本句改走 `/audio/speech`。 |
| `mayaTts.idleTimeoutMs` | `3000` | 一句开始后两帧之间的最长间隔。 |

**Maya 与语速。** Maya 的 `/audio/speech` 只接受 `speed` 1.0。服务端以 HTTP 400 拒绝 `speed` 时，引擎去掉该字段重试这一句，此后不再发送 `speed`，以正常语速朗读而不是失败。语速设置对 Maya 不起作用。

**为什么是这个形状：** 流式是现有 OpenAI 兼容引擎的一个选项，而不是新的引擎种类。地址、音色、key（`openaiTts.apiKey` / `apiKeys`，作为握手头发送，仅在宿主侧）、预设、设置卡片与本地 `fallback` 链全部原样复用；流式失败时的回退就是该引擎自己的 `/audio/speech` 路径。

行为：引擎启动时建立一条连接，所有会话共用（每句新建连接首音约慢 300 ms）。连接建不起来、服务端报错或首音超时，本句改走 `/audio/speech`，流式暂停 30 s。已开始出声后断流，该句就此结束（不会重读）。打断立即取消服务端上下文，并丢弃其余所有帧（队列 epoch + 客户端拒绝线）。每段以 24 kHz 单声道 16 位 WAV 下发给浏览器并首尾相接调度；客户端也接受裸 `audio/pcm` 分段。设置卡片「试听」仍走 `/audio/speech`。需要 Node 22+（全局 `WebSocket`），更老的运行时走 `/audio/speech`。

### 出站主机允许列表（`allowedHosts`）

Maya patch A1。Maya 补丁的每个出站请求在发出前都要通过 `allowedHosts` 检查：远程识别（定稿、实时字幕、**测试连接**）、Maya 流式朗读 WebSocket、talker。OpenAI 兼容朗读引擎**仅在**已配置远程识别或 `allowedHosts` 非空时才检查，因此只用云端预设（OpenAI、OpenRouter、SiliconFlow、Groq 等）的上游用户行为不变。

### 语音 WebSocket 传输（`transport`）

Maya 补丁 D1（[ADR-0004](../../docs/adr/0004-realtime-transport-deferred.md)）。页面可以不再每 100 ms 发一次 HTTP `POST /voice-mode/asr` 并另开 SSE，而是**每个语音会话一条 WebSocket**（`/voice-mode/ws`）。套接字只是现有路由的载体：上行每条消息就是一次 `/asr` 请求（同一查询串，PCM 改为 16 位整数，字节数减半），下行每帧就是 `/stream` SSE 路由的一个事件（带序号）。限流、会话校验、owner 标签页、焦点、打断与全部竞态守卫与 HTTP 路径是同一份代码。控制类请求（`/toggle`、`/cancel`、`/config`、设置）仍走 HTTP。

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    allowedHosts:
      - <maya-host>              # 主机名，精确匹配（不区分大小写）
      - '*.office.lan'           # office.lan 的任意子域名（不含 office.lan 本身）
      - 100.64.0.0/10            # IPv4 / IPv6 地址或网段，例如 Tailscale 子网路由
```

| 配置项 | 默认 | 含义 |
|---|---|---|
| `allowedHosts`（仅配置文件） | `[]` | 插件可以访问的主机。空 = 仅本机（127.0.0.0/8、`::1`、只解析到回环的名字如 `localhost`）。不在设置面板中，也不会返回给浏览器。 |

规则：仅 http/https/ws/wss，URL 中不能带 `user:password@`，拒绝重定向。主机名只解析**一次**；列表中的名字可解析到除"始终禁止"网段外的任何地址，不在列表中的名字只有在所有解析结果都是回环或落在列表中的 IP/网段时才放行。链路本地与云元数据地址（169.254.0.0/16、fe80::/10、0.0.0.0/8、`::`、fd00:ec2::254、100.100.100.200）始终禁止，即使写进列表。连接固定到检查过的 IP（防 DNS 重绑定），Host 头与 TLS SNI 仍使用主机名。

**升级提示：** 不在本机的远程识别或 Maya 地址，现在需要把主机加入 `allowedHosts`。加入之前，**设置 → 语音模式 → 远程语音识别** 会在地址下显示 `host_not_allowed`，**测试连接**也会报告，远程识别按失败处理（`onFailure: drop` 时不会向智能体发送任何内容）。

### Hinglish 识别评测（Maya B1/B2）

仅为开发工具，插件运行时行为不变。`test/fixtures/hinglish/` 收录 66 条 Maya TTS 生成的短句（印地语、Hinglish、英语各 22 条），含 Zappian 业务词与参考文本。`node scripts/eval-asr.mjs --base-url http://<maya-host>:8201/v1 --model maya-transcribe --presets team-zappian` 以插件同款请求逐条识别，按语言输出严格 WER、转写无关 WER、CER 与团队词命中情况。`--baseline test/fixtures/hinglish/baseline.json` 在 WER 变差超过 2 个百分点时失败（退出码 1）；`--stub identity|corrupt` 离线运行（CI 用）；`--rescore result.json` 改词表后不联网重算。音频为 TTS 生成，真人录音集仍待采集（格式见 `test/fixtures/hinglish/real/README.md`）。基线与归一化规则见仓库内 `docs/maya-asr-baseline.md`、`docs/maya-integration.md`。B2 新增 `test/fixtures/hinglish-acoustic/`（18 条小片段：「matlab… campaign 15 ka payout」句中停顿、打断、以及「haan」「accha」「hmm」「ok」「theek hai」等附和语）与 `test/hinglish-acoustic.test.mjs`，锁定现状缺口：Hinglish 犹豫词后停顿 2 秒会被提前切成两轮；朗读期间的印地语/Hinglish 附和语会被当作打断。候选规则（`src/hinglish-turn-cues.ts`）已有测试，但尚未接入运行时。

### 声纹验证（`speakerVerify`）

Maya patch A4。只发送已录入的主人的声音。适合开放办公室，或 `allowLan` 让其他设备能访问插件的场景。

```yaml
speakerVerify:
  enabled: true        # false（默认）| true | 'auto'（只在 allowLan 开启时在设置里给出建议，不会开启）
  threshold: 0.66      # 接受一段语音所需的余弦相似度（越高越严格）
  minSegmentMs: 700    # 开启时，短于此时长的段直接丢弃
```

**录入。** 设置 → 语音模式 → 高级 →「声纹验证」→ **录入我的声音（3 × 5 秒）**。在安静时以平常的距离读出显示的三句话。浏览器用与语音模式相同的麦克风参数录音，把 16 kHz 音频发给宿主一次，自身不保留。宿主计算三段声纹、检查它们像同一个人，然后只把平均声纹和三段各自的声纹写入 `voice-mode.speaker.json`（权限 `0600`，与设置文件同目录）。音频从不落盘。**重新录入**会替换声纹；**删除声纹**会删除该文件。录入与删除只能在运行 dsh 的电脑上进行（回环访问，`allowLan` 开启时也一样），局域网设备无法替换你的声纹。只有 `enabled` 为 `true`、`'auto'` 且 `allowLan` 开启、或已有声纹时才显示该区块。

**每句话怎么处理。** 一段语音结束时，宿主在远程 ASR 或 SenseVoice **之前**计算它的声纹并与你的比对。低于 `threshold` 或短于 `minSegmentMs` 的段被丢弃：不转写、不发送。状态条提示「未识别出主人的声音」，每个连续丢弃的连段只朗读一次简短提示。模型加载失败时同样丢弃（fail-closed）。`enabled: true` 但尚未录入时，语音照常发送，设置里会说明。

**模型。** 3D-Speaker CAM++（中英，16 kHz，192 维，约 28 MB），来自 `csukuangfj/speaker-embedding-models`，固定 revision 与 SHA-256，经与其它模型相同的下载器（Hugging Face 白名单、断点续传、校验）放入模型缓存。在宿主 CPU 上用 sherpa-onnx-node 运行：3 秒段约 25 ms（p95，2 线程，ARM）。`enabled` 不为 `true` 时不读文件、不加载模型。

**准确率。** 在 8 个 Maya TTS 声音组成的代理集上（每个声音 3 段录入 + 10 句测试，留一法），阈值 0.66 时主人接受 98.8%、他人拒绝 95.4%。TTS 声音只是代理：在依赖它之前请用真人测量（目标各 ≥ 95%）。自己的声音被拒时把 `threshold` 调低一点（0.60）；同事能通过时调高（0.70）。夹具：`test/fixtures/speaker/`（生成脚本：`scripts/gen-speaker-fixtures.mjs`）。

**路由。** `GET /voice-mode/speaker/status`（只返回状态，从不返回声纹；除非 `allowLan` 否则仅回环）、`POST /voice-mode/speaker/enroll`（`{ samples: [base64 Int16 PCM 16 kHz] × 3 }`，每段 2–8 秒）与 `POST /voice-mode/speaker/delete`（两者恒为仅回环、同源、每分钟 10 次、请求体有上限）。

### 数字、日期与代码的读法（`speechNormalize`）

Maya 补丁 D4。每句合成之前，把数字、金额、日期、时间、网址和代码名改写成人说话的读法；字幕仍显示原文。代码块和表格永远不读：一个回答里第一次出现时补一句「Code screen pe hai.」/「The code is on screen.」（表格则为「Table …」）。

```yaml
    speechNormalize:
      enabled: auto      # auto = 仅在配置了 remoteAsr 时；true = 总是；false = 关
      language: auto     # auto = 按每句自身的语言（判断不了时用你最后一条消息的语言）；或 hinglish / en
```

| 原文 | 英语 | Hinglish |
|---|---|---|
| `₹1,50,000` | one lakh fifty thousand rupees | ek lakh pachaas hazaar rupaye |
| `$1,200,000` | one million two hundred thousand dollars | baarah lakh dollar |
| `₹2.5 lakh` · `12.5%` | two point five lakh rupees · twelve point five percent | dhaai lakh rupaye · saadhe baarah percent |
| `18/12/2026` · `2026-12-18` · `18 Dec` | eighteenth December twenty twenty-six | athaarah December do hazaar chhabbees |
| `14:30` · `2:30 PM` · `9:15` | two thirty PM · nine fifteen | dopahar dhaai baje · sava nau baje |
| `+91 98765 43210` · `OTP 482913` | 逐位读（英语数字） | 同左 |
| `10-20` · `21st` | ten to twenty · twenty-first | das se bees · ikkeesvaan |
| `https://zappian.com/pricing` · `a@zappian.com` | zappian dot com（只读域名） | 同左 |
| `src/index.ts` · `remoteAsrOn` · `MAX_BREAK_MS` | index dot ts · remote asr on · max break ms | 同左 |
| `500ms` · `16GB` · `63 tok/s` | five hundred milliseconds · sixteen gigabytes · sixty-three tokens per second | paanch sau millisecond · solah GB · … |
| `zp2trk` · `ClickGo` | Z P two T R K · Click Go | 同左 |

规则：英语按印度计数法（lakh、crore），除非数字按西式分组书写（`150,000`、`1,500,000`）或以美元计。含中文字符的句子原样不动。情感标签（`<laugh>`、`<break 300ms>`）原样透传。`remoteAsr` 为空且 `enabled: auto` 时行为不变（不改写、不加句）。每句约 30 µs。

### Maya 上的情感标签（`mayaEmotion`）

Maya 补丁 D3（ADR-0007）。Maya TTS 没有风格/情感控制：`instructions` / `style` / `emotion` 会被忽略，`<laugh>` 这类内联标签会被照字面读出，所以远程引擎一直把它们剥掉。Maya 支持的是每次请求换一个**音色**。`mayaEmotion.map` 把标签（`laugh`、`sigh`、`emphasis`、`whisper`、`break`）映射为：

| 字段 | 作用 |
|---|---|
| `mayaEmotion.map.<tag>.voice` | 整句改用这个 Maya 音色（句中第一个有映射的标签生效）。HTTP 与 WebSocket 两条路径都生效。 |
| `mayaEmotion.map.<tag>.say` | 在标签位置读出的文字，例如 laugh 用 `haha,`，短停顿用 `,`。没有 `say` 则标签被去掉。 |
| `mayaEmotion.map.<tag>.instructions` | 在 HTTP 路径上作为 `instructions` 字段发送（OpenAI `gpt-4o-mini-tts` 会遵循；Maya 忽略）。 |
| `mayaEmotion.map.<tag>.style` | 为将来支持风格控制的服务保留；目前不发送。 |

```yaml
    mayaEmotion:
      enabled: auto              # auto = 仅在 mayaTts.stream 打开时；true = 任何 openai 引擎
      map:
        whisper: { voice: Vaidehi }   # 平静、温和
        laugh: { say: 'haha,' }
        sigh: { say: '...' }
        break: { say: ',' }
```

默认映射为空：什么都不变（中性）。没有映射的标签保持现在的行为。服务端不认识的 `voice` 会让这一句得到 HTTP 400（随后走引擎原有的回退），音色名请取自 `GET /v1/voices`。

### 按设备调整打断：耳机与外放、手机与桌面（`deviceTuning`）

Maya 补丁 D2。笔记本外放或手机外放时，AI 自己的声音会漏进麦克风并打断自己。`deviceTuning` 打开时（默认 `auto` = 仅在配置了 `remoteAsr` 时），浏览器根据默认输入/输出设备名与 UA 判断设备类型，并给打断设**下限**（不会低于你自己的设置）：

| 设备 | 回声门限（`echoGateDb`）至少 | 打断前人声至少 |
|---|---|---|
| 耳机 | 你的设置 | 你的设置 |
| 桌面/笔记本外放 | 8 dB | 0.3 s |
| 手机（未戴耳机） | 9 dB | 0.4 s |
| 未知（还没有设备名） | 你的设置 | 你的设置 |

```yaml
    deviceTuning:
      enabled: auto    # auto = 仅在配置了 remoteAsr 时；true = 总是；false = 关
```

「设置 → 语音」在打断选项下显示识别到的设备。麦克风请求不变：回声消除开，降噪与自动增益关（它们会破坏回声消除需要的线性回声路径）。麦克风授权一次之前设备名为空，Android Chrome 也不列出输出设备，所以分类只是尽力而为。**某台设备上回声消除是否真的有效，需要人工检查：** 见 `docs/maya-aec-checklist.md`（Chrome、Edge、经 Tailscale 的 Android Chrome、dsh Desktop；耳机与外放）。

### Maya 服务熔断（`serviceHealth`）

Maya 补丁 B4。远程语音服务连续失败 `failuresToTrip` 次（默认 3）即标记为**不可用** `downForMs`（默认 30 秒）。不可用期间不再每句等超时：远程识别立即按 `remoteAsr.onFailure` 处理（`drop` 丢弃该句、`local` 用本地识别文本），openai 朗读引擎立即改用本地 `fallback`（Kokoro/VITS），Maya 流式朗读改走 `/audio/speech`。每次故障只朗读一句提示（Hinglish、英语；中文音色且用户说中文时为中文），P0-1 的远程识别失败提示与之共用同一名额，同一次 Maya 故障只播报一次。仅在语音会话进行中于后台做低成本探测（STT 发 0.5 秒静音、TTS `GET /voices`、talker `GET /models`，带抖动），探测成功即恢复并朗读「Maya wapas aa gaya.」/「Maya is back.」；无探测时 `downForMs` 之后的下一次真实请求作为试探。

```yaml
    serviceHealth:
      enabled: auto          # auto = 仅配置 remoteAsr 时开启；true / false
      failuresToTrip: 3
      downForMs: 30000
      probe: true
      recoveryNotice: true
```

| 配置项 | 默认 | 说明 |
|---|---|---|
| `serviceHealth.enabled` | `auto` | `auto` = 仅配置 `remoteAsr` 时开启。未配置任何远程服务时行为不变：不探测、不新增播报。 |
| `serviceHealth.failuresToTrip` | `3` | 连续失败多少次判定不可用（1–20）。 |
| `serviceHealth.downForMs` | `30000` | 不可用持续多久后再试（1 秒 – 10 分钟）。 |
| `serviceHealth.probe` | `true` | 后台探测不可用的服务（仅语音会话进行中）。 |
| `serviceHealth.recoveryNotice` | `true` | 服务恢复时朗读一句（仅在已播报过故障时）。 |

跟踪的服务：`maya-stt`、`maya-tts-http`、`maya-tts-ws`、`talker`（talker 故障不播报：调用方本就会改读模板）。打断与中止从不计为失败。

### 诊断页（Maya B3）

**设置 → 语音模式 → 高级 → 诊断**（仅在配置了远程识别时显示）列出各服务健康（`maya-stt`、`maya-tts-http`、`maya-tts-ws`、`talker`：状态、连续失败、熔断次数、最近错误）、各阶段延迟 p50/p95（P1-5）、本地模型下载情况（zipformer2、Silero VAD、SenseVoice、VITS、Kokoro）、可选统计提供方（如安装了策略功能时的判定计数）以及插件版本/构建、Node 与 dsh 版本。**复制诊断**把 markdown 摘要与 JSON 复制到剪贴板，便于报告问题。宿主与浏览器各脱敏一次：密钥与令牌、URL 凭据与查询串、任何转写文本（从不包含用户说的话）。数据来自 `GET /voice-mode/diagnostics`（除非 `allowLan` 否则仅回环、同源、每分钟 30 次）；该路由自身不发起任何网络请求。

### 浸泡测试（Maya B5）

`node --expose-gc scripts/soak.mjs --minutes 120` 在单进程内对本地桩服务（STT、TTS HTTP、TTS WebSocket、talker LLM）模拟 2 小时语音会话：≥ 200 个回合，含工具调用、状态提问、审批播报、随机打断、句中 WebSocket 断开，以及触发熔断的 STT/TTS 故障。通过条件：无崩溃、无未处理的 Promise 拒绝、强制 GC 后堆增长 < 50 MB、每个回合朗读队列都排空、卸载后无遗留插件定时器与套接字。`test/soak-short.test.mjs` 在测试套件中跑 45 秒版本（`spawnSync` 子进程，`--minutes 0.75`）。运行的是真实宿主组件（`apply()`、朗读队列、OpenAI 兼容 + Maya 流式引擎、本地回退、进度/审批/状态/总结播报、熔断、路由）；仅 zipformer/VAD（原生模型）被替换为 asr-host 同款的远程识别定稿路径。

    transport: auto   # auto | http | ws
```

| 取值 | 行为 |
|---|---|
| `transport: auto`（默认） | 仅当 Maya 补丁生效（配置了 `remoteAsr` 地址）且 dsh 支持 upgrade 路由时用 WebSocket。Maya 字段为空时一切不变：`/config` 无新字段，升级请求按未知路径关闭，页面仍用 EventSource。 |
| `transport: http` | 始终 HTTP+SSE（上游行为），不注册 upgrade 路由。 |
| `transport: ws` | 只要 dsh 支持就用 WebSocket，不依赖 Maya。 |

行为：
- **自动回退。** 首次连接 2 s 内未建立（反向代理不支持 WebSocket、路由关闭、被拦截），或 60 s 内断开 3 次，本页改用 HTTP+SSE 直到刷新。重连期间 `/asr` 请求走 HTTP，语音上行不会被套接字卡住。
- **心跳。** 页面每 3 s 发一次 ping；任一端 9 s 收不到任何帧即判定连接已死。
- **断线续传。** 网络中断后页面立刻带连接 id 与最后收到的事件序号重连；5 s 内宿主补发缺失事件（如 TTS 音频帧），页面感知不到断档。宿主已无法补齐时，页面拿到一条新流，等同 EventSource 重连。
- **安全**与其它路由一致：同源校验（`Origin`、`Sec-Fetch-Site`），默认仅回环（`allowLan` 才放行局域网），每客户端每分钟 30 次连接，单消息上限 2 MiB，dsh 鉴权与其它 voice-mode 路由相同。
- **反向代理**需要透传 `/voice-mode/ws` 的 WebSocket upgrade（nginx：`proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`）。不透传时自动回退，功能照常走 HTTP。

进程内实测（回环，dsh-host-webserver 0.1.5-rc.3 上的真实路由，Node 22，200 轮）：`/asr` partial 往返 p50 3.1 → 1.4 ms（p95 3.7 → 1.9 ms），TTS 帧下发 p50 0.32 → 0.24 ms。相对「说完 → 首音 1.5 s」目标这点收益很小；页面仍每 100 ms 上传一次音频。主要收益是上行字节减半、一条连接代替每块一次请求（手机经 Tailscale），以及短暂断网不丢 TTS 帧。复测：`node scripts/bench-ws-transport.mjs [轮数] [--real-dsh]`。

### 手机经 Tailscale 使用（Maya E1–E5）

**HTTPS（E1）。** 浏览器只在 HTTPS 或 localhost 上开放麦克风。dsh-host-webserver 0.2.1 及以后可用 `tls: { certFile, keyFile }` 提供 HTTPS。`scripts/make-local-cert.sh <tailscale-ip> <magicdns-name>`（只需 openssl）生成带名称约束的本地 CA（私钥 `0600` 留在宿主）和服务器证书，并打印 dsh 配置片段与需要装到手机上的 `ca.crt`。Android / iOS 安装步骤、Tailscale 用法与排错见 `docs/maya-https-phones.md`。页面为非本机地址的纯 HTTP 时，设置 → 语音模式顶部显示警告，麦克风启动失败时提示「麦克风需要 HTTPS」；localhost 或 HTTPS 下界面不变。

**按住说话大按钮与屏幕常亮（E2）。** 配置 `mobile: { pushToTalk: 'auto' | true | false, wakeLock: 'auto' | true | false }`（两项默认 `auto`）。`auto` = 仅在手机/平板（粗指针且支持触摸）上开启，**且**仅在配置了远程识别时生效；远程识别关闭且保持默认时，`/config` 不含 `mobile` 字段，行为不变。开启按住说话后，语音模式显示一个大圆形按钮（右下角）：按住说话、松开发送，上滑或短按取消；朗读回复时按住超过 250 ms 会停止朗读。麦克风只在按住期间收音（嘈杂办公室里不做持续聆听断句）。触摸处理：Pointer Events、`touch-action: none`（无点击延迟、按住时页面不滚动），屏蔽长按文字菜单；按钮获得焦点时按住空格/回车同样可用。屏幕常亮在语音模式期间保持屏幕点亮（Screen Wake Lock API），回到标签页时重新申请，退出时释放；浏览器不支持或处于省电模式时直接跳过。**锁屏与后台：** Android Chrome 在锁屏或切到后台时会停止麦克风，朗读也会停；回到标签页后才继续。这是浏览器规则而非插件设置：请保持屏幕点亮（常亮功能即为此）并让 dsh 保持在前台。iOS Safari 同理。

**一键预设（E5）。** 设置 → 语音模式 → 高级 →「一键预设（Maya）」。先填一次 Maya 服务器（主机名或 IP，浏览器会记住），选预设，看预览后点「应用」；「撤销上次预设」可把原值写回一次。预设只写面板本来就有的设置（远程识别字段、`ttsEngine`、`openaiPreset`/`openaiBaseUrl`/`openaiModel`、`voice`、`senseVoice`、`llmCorrect`），从不改动密钥。只能在宿主配置里改的项（`talker`、`mayaTts`、`mobile`、`allowLan`、`allowedHosts`、`voicePolicy`、webserver `tls`）以清单 + 可复制 YAML 给出：在宿主上改 profile 后重启 dsh。设置写入只允许在宿主本机，所以请在宿主上应用预设。`GET /voice-mode/presets/env`（只读，与其它路由同一守卫）告诉面板 Web 服务协议、dsh 的 `session-log-deepseek` 插件是否加载以及 `allowLan`。

| 预设 | 写入 | 清单 / 警告 |
|---|---|---|
| 默认（default） | 上游值：关闭远程识别、Edge 朗读、上游音色、开启 SenseVoice | 从 profile 删除 Maya 配置 |
| 办公室（office） | Maya 识别 `http://<maya-host>:8201/v1`、Maya 朗读 `:8202/v1`（`openai` 引擎、模型 `maya`、音色 Nivedita，已选 Maya 音色则保留）、关闭 SenseVoice | Qwen 对话层 `:8091/v1`、`mayaTts.stream`、`team-zappian`、`voicePolicy: strict`、`allowedHosts` |
| 离线（offline） | 办公室预设 + 关闭 LLM 纠错 | 本地朗读回退；把智能体模型指向 Qwen；`session-log-deepseek` 已加载（插件看不到其上传开关）或无法判断时警告，并提示 Hugging Face 模型下载 |
| 手机远程（remote-phone） | 同办公室预设 | HTTPS（`make-local-cert.sh`）、`allowLan: true`、`mobile.pushToTalk/wakeLock: true`、声纹验证；dsh 为 HTTP 或 `allowLan` 关闭时警告 |

**唤醒短语「Hey Maya」/「Maya suno」（E3，需手动开启）。** 内置 `wakeWord` 匹配的是本地识别结果，只懂中文和英文。设置 `mayaWake: { enabled: true }`（默认 `false`）且配置了远程识别后，语音模式先进入唤醒待机，每段待机语音的前 ≤ `windowMs`（默认 2000）毫秒发给远程识别；文本以 `phrases` 中某个短语开头（默认 `hey maya`、`hi maya`、`hello maya`、`ok maya`、`maya suno`、`हे माया`、`माया सुनो`；不限文字、容许小的拼写偏差、每个至少 6 个字母）即唤醒，并从消息中去掉该短语。限制：每个会话同时只有一个请求、每分钟最多 `maxPerMinute`（默认 12）次，朗读期间不发送，不保存音频，接口只返回命中的短语。`engine: 'kws'` 可以填写，但走同一路径：目前没有能听懂印地语的 sherpa-onnx 关键词模型（评估见 `docs/maya-integration.md` §16.4）。每段待机语音会产生一次短的 Maya 识别请求。

### 识别纠错词表（`asrReplacements`）

可直接在「设置 → 语音模式 → 高级 → 识别纠错词表」中添加、删除并即时生效，也可在宿主配置中预置：

```yaml
- id: voice-mode
  name: dsh-voice-mode
  config:
    asrReplacements:
      - from: [ski男, ski 男]
        to: Sakina
```

英文或数字开头的规则仅按完整词边界匹配（避免误改长词子串），中文规则按最长子串优先单遍替换，替换结果同时作用于实时字幕、输入框草稿与唤醒词匹配。

---

## 数据流架构与宿主路由

![dsh-voice-mode 数据流架构](https://raw.githubusercontent.com/qishuilalala/dsh-voice-mode/HEAD/plugin/dsh-voice-mode/assets/architecture.svg)

- **单活会话隔离**：同一时刻仅 `activeVoiceSession` 指向的会话开启语音拦截与朗读，其余会话完全零开销直通。
- **无损流观察**：宿主通过 `llm/stream` 旁路观察最终文本增量并按句切分合成，不阻塞聊天流渲染，自动过滤推理思考块与代码块。
- **纪元（Epoch）打断**：每次打断立即递增队列纪元并终止在途合成，过时音频帧全部丢弃，不会出现残留尾音。

| 宿主 HTTP 路由 | 用途说明 |
| --- | --- |
| `GET /voice-mode` | 健康检查，返回 `{ok, name, enabled, active}` |
| `GET /voice-mode/stream` | SSE 事件流（下行音频分块帧、会话状态同步、模型下载进度与错误码通知） |
| `POST /voice-mode/toggle` | 进入或退出语音模式（校验会话存在性与单活所有权） |
| `POST /voice-mode/asr` | 上传 `16kHz` 单声道 `Float32` 增量 PCM 音频，返回流式识别、定稿或打断检测结果 |
| `POST /voice-mode/cancel` | 作废当前会话朗读队列并按需取消运行中回合 |
| `POST /voice-mode/preview` | 独立音色试听合成接口（不影响会话朗读队列） |
| `POST /voice-mode/correct` | 发送前轻量大模型文本纠错接口（失败或超时自动回退原文） |
| `GET /voice-mode/config` | 客户端启动运行参数快照 |
| `GET /voice-mode/voices` | 获取当前可用音色目录 |
| `POST /voice-mode/voice-policy` | Maya A2/A3：自动发送前检查语音指令（暂停或放行；从不发送） |
| `POST /voice-mode/voice-policy/decision` | Maya A5：记录屏幕上「发送 / 编辑 / 取消」点击 |
| `GET /voice-mode/voice-audit` | Maya A5：最近 `days` 天的语音日志 |
| `GET /voice-mode/diagnostics` | Maya 补丁 B3：脱敏诊断（服务健康、延迟 p50/p95、模型缓存、版本）；未配置远程识别时只回 `{active:false}` |

---

## 安装、启用与卸载

| 阶段 | 操作 |
| --- | --- |
| 安装 | `dsh plugin --profile web add dsh-voice-mode`（`web` 换成实际 profile 名；首次使用会初始化该 profile） |
| 启用 | 重启或刷新宿主后，在「设置 → 语音模式」按需配置；插件默认关闭语音模式，不会静默改动宿主行为 |
| 升级 | 同安装命令加目标版本，或直接 `add` 最新版；浏览器侧改动刷新页面生效，宿主侧改动需重启宿主进程 |
| 卸载 | `dsh plugin --profile web remove dsh-voice-mode` 后重启宿主；如需彻底清理，可删除用户设置覆盖层 `$DSH_HOME/voice-mode.settings.json` 与模型缓存目录（macOS/Linux `~/.cache/dsh-voice-mode/`，Windows `%LOCALAPPDATA%\dsh-voice-mode\`） |
| 回滚 | 重新安装上一个版本（`add dsh-voice-mode@<上一版本>`）并重启宿主；本插件不做数据迁移，设置覆盖层可直接回读 |

以上命令由 `dsh plugin` 转发给 profile 内包管理器，安装/卸载本身不执行本插件的任何生命周期脚本（本插件只声明 `prepack`，仅在从源码打包时使用）。

## 权限、隐私与安全边界

| 能力类别 | 插件实际行为 | 数据去向 |
| --- | --- | --- |
| **network** | `edge` 将待朗读文本发往微软在线朗读服务；`openai` / `mimo` 将待朗读文本发往所选预设或配置的远程接口；本地 `vits` / `kokoro` 在模型首次从 Hugging Face（或配置镜像）下载并校验 SHA256 后完全离线合成；宿主默认仅在本地回环地址监听 `/voice-mode/*` | 麦克风音频仅发往所连接的 DSH 宿主做本地识别，不上传第三方云 ASR；对话文本遵循宿主自身大模型配置 |
| **fs-read / fs-write** | 读写模型缓存目录（macOS/Linux `~/.cache/dsh-voice-mode/models/`，Windows `%LOCALAPPDATA%\dsh-voice-mode\models\`）与宿主侧 `0600` 权限设置文件 `$DSH_HOME/voice-mode.settings.json`；**不读写用户工作区文件** | 本机 |
| **shell（子进程）** | 本地 TTS 经 `child_process.fork` 运行固定子进程脚本；桌面端 Electron 下为 Kokoro 探测本机 Node.js 可执行文件；**不拼接外部命令、不执行用户输入** | 本机 |
| **env** | 读取 `DSH_HOME`、`LOCALAPPDATA`、`PATH` 与可选 `DSHVM_NODE` 等目录定位环境变量 | 本机 |

- 进入语音模式后，输入框上方状态条的「复制诊断」会复制构建哈希、运行状态、部分设置与可用的阶段耗时。若状态条已隐藏，可在「设置 → 语音模式 → 显示与交互」打开。插件没有遥测上报，诊断快照不含音频或转写。
- 远程 TTS 密钥只存宿主侧，读取接口仅返回布尔状态；内联第三方依赖版本与许可证清单见 [THIRD_PARTY_NOTICES.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/THIRD_PARTY_NOTICES.md)，安全披露政策见 [SECURITY.md](https://github.com/qishuilalala/dsh-voice-mode/blob/main/SECURITY.md)。
- 本地语音模型由各自上游作者授权（源自 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 生态），本插件的 MIT 许可证不覆盖外部模型权重；商用前请核对所选模型的上游许可证。

---

## 常见问题排查

| 现象 | 排查与处理方式 |
| --- | --- |
| 点击麦克风提示权限被拒 | 在浏览器地址栏权限图标（iOS Safari 为系统设置 → Safari → 麦克风）允许麦克风；非本机访问必须使用 `HTTPS` 或 `localhost` 安全上下文 |
| 模型下载缓慢或中断 | 模型支持断点续传；中国大陆网络在「设置 → 语音模式 → 高级 → 模型镜像」填写 `https://hf-mirror.com` 后重新进入即可续传 |
| 按住说话不知道按哪个键 | 未开语音模式可直接**长按界面麦克风按钮**说话；用键盘时先进入语音模式，再长按 **`Ctrl`（macOS 为左下角 `⌃ Control`，非 `⌘ Command`）** ≥0.22 秒，待状态条显示「正在收音，松开发送」后说话 |
| 默认 Edge 朗读无声或连续报错 | Edge 依赖微软在线服务；网络受限或服务波动时可在「设置 → 语音模式 → 朗读」一键切换为本地离线的 `vits` / `kokoro` 或已配密钥的在线预设（注：`0.7.23` 及更早历史版本因上游握手变更已失效，请升级至最新版） |
| 桌面端选本地 Kokoro 提示需安装 Node.js | 在系统安装 Node.js `>=18`（或设置环境变量 `DSHVM_NODE` 指向 `node` 可执行文件）后重启桌面端，或改用免外部运行时的 `vits` / `edge` |
| 外放扬声器回声导致误打断 | 默认 `detect` 会在未检测到原生回声消除时自动改用长按打断；也可将打断方式显式设为 `manual`（朗读期按住麦克风或 `Ctrl` 打断），或将打断灵敏度调为 `0` 高门槛 |
| 开启唤醒词后没反应 | 确认交互模式为 `toggle`（`hold` 模式下唤醒词不启用）；每次说完一句或打断后会自动回到待机态，可查看状态条实时转写确认识别字词（建议设置 3–4 字唤醒词） |

---

## 开发与许可证

本地开发使用 Node.js 22.18+ 的 22.x 版本和 pnpm 11，完整步骤见[贡献指南](https://github.com/qishuilalala/dsh-voice-mode/blob/main/CONTRIBUTING.md#本地开发)。

```sh
cd plugin/dsh-voice-mode
pnpm install --frozen-lockfile
pnpm run check:lib-drift  # 在 build 覆盖 lib 前校验已提交的产物
pnpm run build            # 生成 lib/index.js、lib/index.d.ts、lib/client.js 及 worker 产物
pnpm run typecheck        # 宿主与客户端双端 TypeScript 类型检查
pnpm test                 # 运行全部单元测试、结构守卫与文档一致性门禁
```

本项目基于 [MIT 许可证](https://github.com/qishuilalala/dsh-voice-mode/blob/main/plugin/dsh-voice-mode/LICENSE) 开源（`LICENSE` 保持标准 MIT 原文，便于许可证识别）；早期基础实现部分派生自 [haoku123/dsh-voice](https://github.com/haoku123/dsh-voice)（MIT），派生署名与范围说明见 [NOTICE](https://github.com/qishuilalala/dsh-voice-mode/blob/main/NOTICE)。

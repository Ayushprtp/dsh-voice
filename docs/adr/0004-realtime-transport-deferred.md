# ADR-0004：实时环路维持 HTTP 上行与 SSE 下行（提议改用单会话 WebSocket，deferred）

- 状态：**提议 / Deferred**（WebSocket transport 未实施，仍为 HTTP 上行与 SSE 下行）
- 日期：2026-08-30（2026-09-16 命名纠正）
- 决策人：待定

> **命名纠正（2026-09-16）**：原文件名 `0004-realtime-transport.md` 暗示 WebSocket transport 已落地，与实际不符。
> 真实运行态：上行 `POST /voice-mode/asr`（100ms 轮询）+ 下行 SSE `/voice-mode/stream`（详见背景段与「决策（提议）」段）。
> 本 ADR 的 WebSocket 改造是**未实施的提议（deferred）**，故重命名为 `0004-realtime-transport-deferred.md`，标题同步纠正；
> 正文「决策（提议）」段保留原提议内容（改造方向与代价分析）。
>
> **批 7M + 批 7N 落地（2026-09-16）**：
> - **批 7M 🔴 砍 4 项已落地**：`recognitionLanguage`（`4532b48`）/ `asrHotwords`+`asrHotwordsScore`+模块（`e3423ef`）/ `docs/qa/user-experience-flow.md`（`6bed6d4`）+ lib rebuild（`735e997`）；schema 字段 25→23 项砍除，本 ADR 依赖的传输层无改动（仍为 HTTP 上行与 SSE 下行）。
> - **批 7N 🟡 重做 5 项已落地**：`bargeInMode='manual'` 接通（`8278097`）/ echoGateDb + autoResume 描述对齐（`d667ffb`+`5b6019b`）/ 端到端补测 3 项 yieldMs + zh-60s + matchBackchannel（`58f6d77`+`b0e45fe`+`ee4312b`）/ ADR-0003 + 本 ADR 重命名（`0564a51`+`0cacd88`）/ autoResume 文案统一（`f883b35`）。
> - **不动传输层**：批 7M + 批 7N 均未触动 WebSocket 改造；ADR-0004 仍 deferred，前置条件 #1（核实宿主 `@deepseek-ai/dsh-host-webserver` 支持 WebSocket upgrade，2026-09-14 真机核对已满足）保持——本 ADR 现在可推进，但批量 go 推迟等用户决策。

## 背景

语音链路是一个有序、有状态、双向的实时环路，当前被实现为**无状态请求-响应 + 单向 SSE**：

| 方向 | 传输 | 用途 |
|---|---|---|
| 上行 | `POST /voice-mode/asr`（100ms 轮询） | 增量 PCM（partial）、检测 PCM（vadOnly）、reset、定稿 final |
| 下行 | SSE `/voice-mode/stream` | TTS 音频帧、模式广播、模型进度 |
| 旁路 | `POST /cancel`、`/toggle`、`/config` … | 控制面 |

为了在无序的请求-响应之上维持顺序语义，系统里现有 **5 套代际计数器**，每一套都对应过至少一个真实竞态 bug：

| 计数器 | 位置 | 防的是什么 |
|---|---|---|
| `segmentEpoch` | `src/asr.ts:258`（历史时点快照） | 弃段/定稿后迟到的 partial 响应 |
| `detectGeneration` | `src/asr.ts:289`（历史时点快照） | 重置后旧 vadOnly 响应推进 `detectSent` 水位 |
| `resetGen` | `src/asr-host.ts:332` | 定稿期间会话被 reset，陈旧缓存写回 |
| `turnGen` | `src/index.ts` 的 `turnGen`（声明 `const turnGen = new Map<string, number>()`）+ get/set + 迟到回合守卫；会话清理处 `turnGen.delete`（按符号定位，不钉行号） | 旧回合的 turn state 覆盖新回合 |
| TTS `q.epoch` | `src/tts-queue.ts:306`（`SessionQueue` 接口；其 `epoch` 字段声明在 :290） | 打断后积压句子与孤儿泵继续广播 |

**锚点刷新声明（2026-10-21 二次刷新，绑定代码批冻结后的工作区源码；前次声明绑定 HEAD `080da15`）**：上表 `turnGen` 一行原值 `src/index.ts:552`（声明）+ `:916-924`（get/set/守卫），两条均已漂移——`:552` 现落在 `persistSettings` 内的 `run()` 辅助函数，`:916-924` 现为 `scopeRef.watch(applyVset)` + 「0.1.7+ 路径 B 写入串行化」注释区（与 `turnGen` 无关）；**实际声明在 `:671`、get/set 在 `:1084-1085`、迟到回合守卫在 `:1129`、会话清理 delete 在 `:682`**。**〔前次声明的「未漂移」结论已作废〕**：前次称「本表其余四行（`asr.ts（原锚 251）` / `asr.ts（原锚 267）` / `asr-host.ts` resetGen / `tts-queue.ts（原锚 212）`+`:207`）经复核**未漂移**，保留原值」——**该结论为假**（`f8a3268` 的锚点刷新写入了修复前源码快照，随 R15 各批重写已整体位移）：实测原值 `asr.ts（原锚 251）`→**`:258`**（segmentEpoch 声明）、原值 `asr.ts（原锚 267）`→**`:274`**（detectGeneration 声明）、`asr-host.ts` resetGen 声明补为 **`:238`**；仅 `tts-queue.ts（原锚 212）`+`:207` 中 `:212` 已漂移（`epoch` 声明在 `:211`）、`:207`（`SessionQueue` 接口）未漂移。**注**：本 ADR 此前**从未被列入锚点漂移清单**（清单只覆盖 glossary / adr-0003 / adr-0005 / adr-0006 / backlog），本轮按同一判据全量复扫时才发现。

另有 `uploadedSamples` / `seg.fed` / `detectSent` 三个字节水位，用于在"包可能丢失、可能重复、可能乱序"的前提下做幂等增量。

## 决策（提议）

**每个语音会话建立一条 WebSocket**，承载全部实时数据面（上行 PCM、下行 VAD/partial/TTS 帧），控制面（`/config`、`/toggle`、`/models/*`）保持 HTTP 不变。

关键性质与待验证的收益（2026-10-28 纠正：传输有序不能替代异步任务生命周期守卫）：

| WebSocket 性质 | 潜在收益与保留条件 |
|---|---|
| 连接内有序 | 可减少传输层乱序；异步完成、取消、重连仍需 `segmentEpoch` / `detectGeneration` 等作废校验，不能据此删除 |
| 连接有状态（不等于应用会话生命周期） | 会话授权、owner 变化及重连仍需过期处理与恢复；既有路径（`src/asr.ts:489`（历史时点快照） 403 重试（`config.onSessionExpired`）+ `src/asr.ts:837`（历史时点快照） `recoverySegment` 全量重发；2026-10-20 实测刷新，2026-10-21 前快照的 `:416-438` 已漂移，本轮按现态行号刷新） |
| 明确连接关闭事件 | 有助于触发清理；半开连接、重连与应用缓存仍需超时/回收策略，不能直接删除 `SEGMENT_IDLE_MS` |
| 可改为推送 | 有机会减少轮询等待；`lastPollAt` / `partialInFlight` / `detectInFlight` 能否收敛须由背压、取消与行为验证决定 |
| 二进制帧原生 | base64 膨胀（TTS 下行当前 base64，+33%） |

保留的：`turnGen`（LLM 回合语义，与传输无关）、TTS `q.epoch`（打断语义，与传输无关）。其余计数器和水位也先保留；删除须逐项证明取消、重连与迟到结果的行为不回归，不能预先承诺数量。

配套建议（同一次改动内）：
- 上行 PCM 改 **int16**（当前 f32，`src/asr.ts:390`（历史时点快照） 与 `:1237` 的 Float32Array 构造 + `src/asr-host.ts:176-177`（pcmToSamples）Float32Array 解析；2026-10-21 前快照的 `src/asr.ts:232` 已漂移，本轮按现态行号刷新）——带宽减半，样本量化会变化，识别质量须实测
- 下行 TTS 改二进制帧，去掉 base64

## 预期后果

**正面**
- 可能减少轮询等待；端到端打断收益须测量，不能承诺固定平均降幅
- 上行带宽：f32→int16 减半，再叠加 detect 通道（若 ADR-0003 已落地则本就归零）
- 有机会减少部分传输状态；并发正确性与维护成本能否改善须独立验证
- `onclose` 可提供关闭信号；不能替代半开连接检测或 owner 心跳，`yieldActiveSession` 的简化需另行证明

**负面 / 成本**
- 依赖宿主 `ctx.webServer` 是否支持 WebSocket upgrade。**这是可行性的第一道门，需先核实**；不支持则本 ADR 不成立，退回备选 A
- 反向代理场景需要 upgrade 透传配置（README 需补充）
- 重连语义需验证：恢复或弃段都必须保留用户控制，不能因实现更简单而静默丢失已说内容；不得自动重复发送宿主 prompt
- 一次性重构量大，且横跨 `asr.ts` / `asr-host.ts` / `index.ts` / `client.tsx` 四个文件

## 依据

- 代际守卫对应取消、并发完成、所有权和重连等生命周期问题；部分传输状态可能随协议调整收敛，但换传输不能自动消除这些竞态
- 100ms 轮询存在等待窗口；固定平均 50ms 需要到达均匀等假设，是否构成主要瓶颈必须按真实端到端时序测量
- 现有帧协议（`TtsChunkFrame` 已有 `sentenceId` / `chunkId` / `final`）本就是流式设计，与 WebSocket 天然契合

## 前置条件

1. 核实宿主 `@deepseek-ai/dsh-host-webserver` 支持 WebSocket upgrade
   - **2026-09-14 真机核对（第三方深度复查）**：`@deepseek-ai/dsh-host-webserver@0.1.5-rc.2` 已暴露 `WebUpgradeRoute` 与 `registerUpgrade(route: WebUpgradeRoute): () => void` 接口（`lib/types/index.d.ts` 按符号定位 `WebUpgradeRoute` / `registerUpgrade`；行号 40-46/97 为 0.1.5-rc.2 时点）—— **前置条件 #1 已满足**。本仓 src/index.ts 尚未使用该 API（grep 0 命中），因此 ADR-0004 现在可推进。
2. [ADR-0005](0005-acoustic-regression-harness.md) 的基准就位（这是一次高风险重构，没有基准不应动）
3. 建议排在 [ADR-0003](0003-server-side-vad.md) **之后**——若 VAD 已下沉到客户端，实时上行需求大幅下降，本 ADR 的收益需要重新评估（可能从"必须做"降为"可以做"）

### 第三方深度复查小结（2026-09-14）

- **A**：状态保持"提议"——前置条件 #1 已满足，应进入正式决策环节
- **B**：本仓应优先复用 `ctx.webServer.registerUpgrade` 而非自建 ws server（避免双端口冲突）
- **C**：与 ADR-0007（标签 DSL）无冲突，但**协议级情绪注入**应放在 ADR-0008 让位语义之后——speaker turn 是协议维度的考虑

## 备选方案

- **A：保持 HTTP，把轮询节拍从 100ms 降到 50ms**——可能减少轮询等待，同时增加请求负载；先核对 `/asr` 限流、宿主负载及并发行为，再做有界实验，不能称为零风险
- **B：只把上行 PCM 换成 WebSocket，下行保持 SSE**——可减少上行轮询，但双通道同步、重连、背压和水位仍需验证，不能预先宣称可删除；只有测得收益才进入实验
- **C：不做**——如果 ADR-0003 落地后打断延迟已达标，且不再新增实时功能，维持现状是合理的。**代际计数器的成本是维护成本，不是用户可见成本。**

## Maya patch: implemented（2026-12-19，D1）

> 状态补记：本 ADR 的 WebSocket 改造已在 **Maya 补丁**（fork 分支）中实施为**可选传输**，上游默认仍为 HTTP 上行 + SSE 下行。
> Maya patch: the single per-session WebSocket is implemented as an opt-in transport; upstream behaviour (HTTP + SSE) is unchanged by default.

**可行性门（前置条件 #1）复核**：`registerUpgrade(route: WebUpgradeRoute)` 在双版本 typecheck 收敛集的全部 12 条版本线都存在（按各版本 npm 包类型声明中的 `registerUpgrade` / `WebUpgradeRoute` 符号核对了 0.1.1-rc.2、0.1.2-rc.1、0.1.5-rc.3、0.2.0-rc.2、0.3.0-rc.4；其余由双版本 typecheck 覆盖）。差异：0.3 线 `WebUpgradeRoute` 增加可选 `auth`（缺省 `required`，与本插件全部 HTTP 路由一致）与 handler 第 4 参 `peer`；本实现不传 `auth`、只用前三个参数，两种签名都兼容。插件经 `ctx.webServer.registerUpgrade` 挂载（不自建端口，符合复查结论 B），并在运行时做特性检测（`hostSupportsUpgrade`）。

**设计取舍：套接字是载体，不重写路由。**
- 下行：连接经内存 response 挂到真实 `/stream` 处理器上，处理器写出的每个 SSE 事件变成一帧（带序号）。owner 探活、焦点、同 tab 顶替、8 连接上限、慢消费者断开与 8 s owner 让出宽限全部沿用上游代码。
- 上行：每条二进制消息就是一次 `/asr` 请求（同一查询串；PCM 按本 ADR 建议改 **int16**，宿主还原为 f32 交给真实 `/asr` 处理器）。限流、会话校验、`setTurn`、epoch/offset 校验与回包 JSON 不变。
- 控制面（`/toggle`、`/cancel`、`/config`、设置、模型）保持 HTTP，与「决策（提议）」一致。
- 下行 TTS 仍是原 JSON 帧（base64）：为保持客户端处理器一字不改，未做二进制下行；这是后续可选优化。

**代际计数器逐项结论（全部保留，两条传输都生效）：**

| 计数器 | 结论 | 理由 |
|---|---|---|
| `segmentEpoch`（asr.ts） | 保留 | 弃段/定稿后迟到的回包仍可能出现：请求在宿主是异步完成的，一条套接字上的回复按**完成**顺序返回，不按发送顺序 |
| `detectGeneration`（asr.ts） | 保留 | 同上：reset 后旧 vadOnly 回包仍可迟到 |
| `resetGen`（asr-host.ts） | 保留 | 定稿进行中收到 reset 与传输无关（同一套接字上的 reset 与 final 并发处理） |
| `turnGen`（index.ts） | 保留 | LLM 回合语义，与传输无关 |
| TTS `q.epoch`（tts-queue.ts） | 保留 | 打断语义，与传输无关 |
| 客户端拒绝线 / 拼帧缓冲 | 保留 | 断线续传时补发的帧仍须经过拒绝线；续传成功**不**触发 `open`（不清线），续传失败走全新流才触发 `open`（等同 EventSource 重连） |
| `uploadedSamples` / `seg.fed` / `detectSent` 水位 | 保留 | 套接字掉线时请求改走 HTTP，两条载体可能交错，幂等水位仍是必要的 |

即：WebSocket 路径**没有删除任何守卫**（2026-10-28 纠正的结论成立：传输有序不能替代异步生命周期守卫）。为证明守卫在新载体上仍然有效，15 个既有 asr.ts 竞态测试文件以 `test/ws-race-*.test.mjs` 形式把上行改走真实 WS 客户端 + 宿主（内存套接字）原样重跑，全部通过。

**新增机制**：心跳（客户端 3 s ping，两端 9 s 无帧判死）；断线续传（宿主保留 5 s、有界环形缓冲 512 事件 / 4 MiB，`resume=<connId>&last=<seq>` 补发；缺口则重新同步）；自动回退（首连 2 s 未握手或 60 s 内断 3 次 → 本页 HTTP+SSE；重连期间 `/asr` 走 HTTP）。安全：同源、默认仅回环、每客户端 30 次/分钟连接、单消息 2 MiB、dsh 鉴权同路由默认。

**开关**：`transport: 'auto' | 'http' | 'ws'`，默认 `auto` = 仅当配置了远程 ASR（Maya 补丁生效）时启用；Maya 字段为空时 `/config` 无新字段、升级请求按未知路径销毁、客户端仍用 EventSource（上游行为）。

**实测（进程内，回环 TCP，dsh-host-webserver 0.1.5-rc.3 上的真实路由，Node 22，200 轮）**：`/asr` partial 往返 p50 3.12 → 1.38 ms，final 2.53 → 1.20 ms，TTS 帧下发 p50 0.32 → 0.24 ms。与「预期后果」的告诫一致：收益是毫秒级，客户端仍 100 ms 节拍上传，轮询等待并未消除；真实收益（手机经 Tailscale 的连接数与上行字节）尚未实测。

代码：新文件 ws-protocol、ws-socket、ws-transport-host、ws-transport-client（均在插件 src 目录）；入口、客户端与识别引擎三处只有小钩子（`wsCapture`、upgrade 路由注册、`/config` 字段、`openStreamSource`、`fetchAsr`）。

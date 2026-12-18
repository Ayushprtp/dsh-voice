globalThis.__DSHVM_BUILD_TAG__ = "4c2f3c0";

// src/index.ts
import z2 from "@deepseek-ai/schemastery";
import { dirname as dirname4, join as join9 } from "node:path";
import { homedir as homedir3 } from "node:os";
import { rm } from "node:fs/promises";

// src/asr-host.ts
import { statSync } from "node:fs";

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/segmenter.js
var DEFAULT_TABLE_PLACEHOLDER = "\u6B64\u5904\u7701\u7565\u4E00\u4E2A\u8868\u683C\u3002";
var SKIP_PREFIX = /^[\s.,，、:：;；!?！？)\]）"'”’〉》】]+$/;
var INLINE_SENTENCE_END_RE = /[。！？!?；;…]/;
var TABLE_DELIM_CELL_RE = /^:?-+:?$/;
var TABLE_DELIM_CHARS_RE = /^[\s|:-]*$/;
var UNESCAPED_PIPE_RE = /(?:^|[^\\])\|/;
var FENCE_LANG_PREFIX_RE = /^[ \t]*[A-Za-z0-9_+.#-]{1,32}[ \t]*\r?\n/;
var MAX_FRONTMATTER_KEY_CHARS = 120;
var YAML_CLOSE = /^(?:---|\.\.\.)[ \t]*$/;
var YAML_HEADER = /^[ \t]*(?:-[ \t]+)?(?:[\p{L}\p{N}_.-]+|"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')[ \t]*:/u;
var YAML_KEY_PREFIX = /^[ \t]*(?:-[ \t]+)?(?:[\p{L}\p{N}_.-]+[ \t]*|"(?:[^"\\]|\\.)*(?:\\|"[ \t]*)?|'(?:[^']|'')*(?:'[ \t]*)?)$/u;
function classifyFirstLine(line, complete) {
  if (/^[ \t]*#/.test(line))
    return "metadata";
  if (/^[ \t]*$/.test(line))
    return "pending";
  const header = YAML_HEADER.exec(line.slice(0, MAX_FRONTMATTER_KEY_CHARS + 1));
  if (header) {
    const next = line[header[0].length];
    if (next === void 0)
      return complete ? "metadata" : "pending";
    return next === " " || next === "	" ? "metadata" : "body";
  }
  if (!complete && YAML_CLOSE.test(line))
    return "pending";
  if (!complete && line.length <= MAX_FRONTMATTER_KEY_CHARS) {
    if (isHighSurrogate(line.charCodeAt(line.length - 1)) || YAML_KEY_PREFIX.test(line))
      return "pending";
  }
  return "body";
}
var LeadingFrontmatter = class {
  phase = "opening";
  partial = "";
  held = "";
  release(body) {
    this.phase = "body";
    this.partial = "";
    this.held = "";
    return body;
  }
  read(chunk, final = false) {
    if (this.phase === "body")
      return chunk;
    let start = 0;
    for (; ; ) {
      const nl = chunk.indexOf("\n", start);
      const complete = nl !== -1 || final;
      this.partial += nl === -1 ? chunk.slice(start) : chunk.slice(start, nl);
      if (!complete && this.phase === "metadata")
        return "";
      const line = this.partial.endsWith("\r") ? this.partial.slice(0, -1) : this.partial;
      const rest = nl === -1 ? "" : chunk.slice(nl + 1);
      if (this.phase === "opening") {
        if (!complete && /^\uFEFF?(?:-{0,2}|---[ \t]*)$/.test(line))
          return "";
        if (nl === -1 || !/^\uFEFF?---[ \t]*$/.test(line)) {
          return this.release(this.partial + (nl === -1 ? "" : "\n" + rest));
        }
        this.phase = "first";
      } else {
        if (complete && YAML_CLOSE.test(line))
          return this.release(rest);
        if (this.phase === "first") {
          const kind = classifyFirstLine(line, complete);
          if (kind === "body") {
            return this.release(this.held + this.partial + (nl === -1 ? "" : "\n" + rest));
          }
          if (kind === "metadata")
            this.phase = "metadata";
        }
        if (nl === -1)
          return final ? this.release(this.held + this.partial) : "";
        this.held += this.partial + "\n";
      }
      this.partial = "";
      start = nl + 1;
      if (start === chunk.length && !final)
        return "";
    }
  }
};
function hasNonDecimalPeriodEnd(text) {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) !== 46)
      continue;
    const prev = i > 0 ? text.charCodeAt(i - 1) : -1;
    if (prev >= 48 && prev <= 57)
      continue;
    if (i + 1 === text.length || /\s/.test(text[i + 1]))
      return true;
  }
  return false;
}
function hasOpenInlineConstruct(text, maxOpenWindow) {
  const limit = Math.max(16, Math.min(maxOpenWindow, 160));
  const openWiki = text.lastIndexOf("[[");
  if (openWiki !== -1 && text.indexOf("]]", openWiki + 2) === -1 && text.length - openWiki < limit && !/[。！？\n]/.test(text.slice(openWiki + 2))) {
    return true;
  }
  const openLinkParen = text.lastIndexOf("](");
  if (openLinkParen !== -1 && text.indexOf(")", openLinkParen + 2) === -1 && text.length - openLinkParen < limit && !/[\s\n]/.test(text.slice(openLinkParen + 2))) {
    return true;
  }
  const openBracket = text.lastIndexOf("[");
  if (openBracket !== -1 && text.indexOf("]", openBracket + 1) === -1 && text.length - openBracket < limit && !/[。！？\n]/.test(text.slice(openBracket + 1)) && !hasNonDecimalPeriodEnd(text.slice(openBracket + 1))) {
    return true;
  }
  const openAngleUrl = text.lastIndexOf("<http");
  if (openAngleUrl !== -1 && text.indexOf(">", openAngleUrl + 5) === -1 && text.length - openAngleUrl < limit && !/[\s\n]/.test(text.slice(openAngleUrl + 5))) {
    return true;
  }
  const bareUrlMatch = /https?:\/\/[^\s<>()[\]"'”’），。！？、；：]*$/.exec(text);
  if (bareUrlMatch && bareUrlMatch[0].length < limit)
    return true;
  return false;
}
function isTableDelimiterLine(line) {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes("|"))
    return false;
  const stripped = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  const cells = stripped.split("|").map((c) => c.trim());
  if (cells.length === 0)
    return false;
  return cells.every((cell) => TABLE_DELIM_CELL_RE.test(cell));
}
function isTableRowLine(line) {
  const trimmed = line.trim();
  if (!trimmed)
    return false;
  const withoutWikilinks = trimmed.replace(/\[\[[^\]]*\]\]/g, "");
  return UNESCAPED_PIPE_RE.test(withoutWikilinks);
}
function stripMarkdownTables(text, options = {}) {
  const policy = options.policy ?? "skip";
  const placeholder = options.placeholder ?? DEFAULT_TABLE_PLACEHOLDER;
  const lines = String(text).split(/\r?\n/);
  const out = [];
  let fenceChar = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (fenceChar === null)
        fenceChar = ch;
      else if (fenceChar === ch)
        fenceChar = null;
      out.push(line);
      continue;
    }
    if (fenceChar !== null) {
      out.push(line);
      continue;
    }
    if (isTableRowLine(line) && i + 1 < lines.length && isTableDelimiterLine(lines[i + 1])) {
      i += 1;
      while (i + 1 < lines.length && isTableRowLine(lines[i + 1])) {
        i += 1;
      }
      if (policy === "placeholder" && placeholder.trim()) {
        out.push(placeholder);
      } else {
        out.push("");
      }
      continue;
    }
    if (isTableDelimiterLine(line)) {
      out.push("");
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}
function cleanMarkdownBody(text, options) {
  const withoutFences = text.replace(/`{3,}[\s\S]*?`{3,}/g, " ").replace(/~{3,}[\s\S]*?~{3,}/g, " ");
  const withoutMath = withoutFences.replace(/\$\$[\s\S]*?\$\$/g, " ");
  const withoutTables = stripMarkdownTables(withoutMath, options);
  return withoutTables.replace(/`([^`]*)`/g, "$1").replace(/!\[\[[^\]]*\]\]/g, " ").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<https?:\/\/[^\s<>]+>/gi, " ").replace(/https?:\/\/[^\s<>()[\]"'”’），。！？、；：]+/gi, " ").replace(/^[ \t]*>[ \t]*\[![A-Za-z0-9_-]+\][+-]?(?:[ \t]+(.*))?$/gm, "$1").replace(/^#{1,6}\s+/gm, "").replace(/^(?:[ \t]*>[ \t]?)+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/^[-*+]\s+/gm, "").replace(/^\d+\.\s+/gm, "").replace(/^[-*_]{3,}\s*$/gm, " ").replace(/<\/?(?:b|i|u|br|p|span|div|strong|em|s|sub|sup|h[1-6]|ul|ol|li|a|img|code|pre|blockquote|hr|table|tr|td|th)\b[^>]*>/gi, " ");
}
function sanitizeForTts(text) {
  return String(text).replace(/[*_#|^=+~`]/g, " ").replace(/\s{2,}/g, " ").replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, "$1").trim();
}
function splitSentences(chunk) {
  const sentences = [];
  let start = 0;
  const re = /[。！？!?；;…\n]+|\.(?=\s|$)/g;
  let m;
  let lastEnd = 0;
  while ((m = re.exec(chunk)) !== null) {
    const end = m.index + m[0].length;
    if (m[0] === "." && end === chunk.length && /\d/.test(chunk[m.index - 1] ?? ""))
      continue;
    sentences.push(chunk.slice(start, end));
    start = end;
    lastEnd = end;
  }
  return { sentences, tail: chunk.slice(lastEnd) };
}
function isHighSurrogate(code) {
  return code >= 55296 && code <= 56319;
}
function isLowSurrogate(code) {
  return code >= 56320 && code <= 57343;
}
function cutHead(text, max) {
  if (!text || !Number.isFinite(max) || max <= 0)
    return ["", text];
  if (text.length <= max)
    return [text, ""];
  let idx = -1;
  for (let i = Math.min(Math.floor(max), text.length) - 1; i > 0; i--) {
    if (/[，,、\s]/.test(text[i])) {
      idx = i + 1;
      break;
    }
  }
  if (idx <= 0)
    idx = Math.max(1, Math.floor(max / 2));
  if (idx > 0 && idx < text.length && isHighSurrogate(text.charCodeAt(idx - 1)) && isLowSurrogate(text.charCodeAt(idx))) {
    idx = idx > 1 ? idx - 1 : Math.min(2, text.length);
  }
  return [text.slice(0, idx), text.slice(idx)];
}
var SentenceSegmenter = class {
  rawBuffer = "";
  maxChars;
  tablePolicy;
  tablePlaceholder;
  // YAML frontmatter state (document start only)
  frontmatter = new LeadingFrontmatter();
  // Cross-delta code fence state (` ``` ` and `~~~`)
  fenceChar = null;
  hangChars = "";
  fenced = "";
  // Cross-delta block math state (`$$...$$`)
  inMath = false;
  hangDollar = "";
  mathBuf = "";
  // Cross-delta Markdown pipe table state
  inTable = false;
  tableHintEmitted = false;
  pendingHeader = null;
  lineBuf = "";
  lineCommitted = false;
  constructor(options = {}) {
    const requested = options.maxSentenceChars ?? 200;
    this.maxChars = Number.isFinite(requested) ? Math.max(2, Math.floor(requested)) : 200;
    this.tablePolicy = options.tablePolicy ?? "skip";
    this.tablePlaceholder = options.tablePlaceholder ?? DEFAULT_TABLE_PLACEHOLDER;
  }
  emitTableBoundary() {
    if (this.tablePolicy === "placeholder" && !this.tableHintEmitted && this.tablePlaceholder.trim()) {
      this.tableHintEmitted = true;
      return `${this.tablePlaceholder}
`;
    }
    return "\n";
  }
  /** Cross-delta fenced code block filter supporting both ` ``` ` and `~~~`. */
  dropFences(chunk) {
    let s = this.hangChars + chunk;
    this.hangChars = "";
    const trail = /(`+|~+)$/.exec(s);
    const hang = trail ? trail[0] : "";
    if (hang.length > 0 && hang.length <= 2) {
      this.hangChars = hang;
      s = s.slice(0, -hang.length);
    }
    let out = "";
    for (; ; ) {
      const m = this.fenceChar === null ? /(`{3,}|~{3,})/.exec(s) : this.fenceChar === "`" ? /`{3,}/.exec(s) : /~{3,}/.exec(s);
      if (!m) {
        if (this.fenceChar !== null)
          this.fenced += s;
        else
          out += s;
        return out;
      }
      if (this.fenceChar !== null) {
        this.fenced += s.slice(0, m.index);
        this.fenceChar = null;
        this.fenced = "";
      } else {
        out += s.slice(0, m.index) + "\n";
        this.fenceChar = m[0][0];
      }
      s = s.slice(m.index + m[0].length);
    }
  }
  /** Cross-delta block math (`$$...$$`) filter. */
  dropBlockMath(chunk) {
    let s = this.hangDollar + chunk;
    this.hangDollar = "";
    if (s.endsWith("$") && !s.endsWith("$$")) {
      this.hangDollar = "$";
      s = s.slice(0, -1);
    }
    let out = "";
    for (; ; ) {
      const idx = s.indexOf("$$");
      if (idx === -1) {
        if (this.inMath)
          this.mathBuf += s;
        else
          out += s;
        return out;
      }
      if (this.inMath) {
        this.mathBuf = "";
        this.inMath = false;
        out += " ";
      } else {
        out += s.slice(0, idx) + " ";
        this.inMath = true;
      }
      s = s.slice(idx + 2);
    }
  }
  /** Cross-delta Markdown pipe table filter with zero latency for regular prose lines. */
  filterTables(chunk) {
    const normalized = chunk.replace(/\r\n/g, "\n");
    let out = "";
    let pos = 0;
    while (pos < normalized.length) {
      const nl = normalized.indexOf("\n", pos);
      if (nl !== -1) {
        const segment = normalized.slice(pos, nl);
        pos = nl + 1;
        if (this.lineCommitted) {
          out += segment + "\n";
          this.lineCommitted = false;
          continue;
        }
        const line = this.lineBuf + segment;
        this.lineBuf = "";
        out += this.handleCompleteLine(line);
      } else {
        const rest = normalized.slice(pos);
        pos = normalized.length;
        if (this.lineCommitted) {
          out += rest;
          continue;
        }
        this.lineBuf += rest;
        if (this.inTable) {
          continue;
        }
        if (this.pendingHeader !== null) {
          if (!TABLE_DELIM_CHARS_RE.test(this.lineBuf)) {
            const releasedHeader = this.pendingHeader;
            this.pendingHeader = null;
            out += releasedHeader + "\n";
            this.tryFlushRegularLineBuf((chunkOut) => {
              out += chunkOut;
            });
          }
          continue;
        }
        this.tryFlushRegularLineBuf((chunkOut) => {
          out += chunkOut;
        });
      }
    }
    return out;
  }
  tryFlushRegularLineBuf(emit) {
    if (hasOpenInlineConstruct(this.lineBuf, this.maxChars))
      return;
    if (isTableRowLine(this.lineBuf))
      return;
    const shouldFlush = INLINE_SENTENCE_END_RE.test(this.lineBuf) || hasNonDecimalPeriodEnd(this.lineBuf) || this.lineBuf.length >= this.maxChars;
    if (shouldFlush) {
      emit(this.lineBuf);
      this.lineBuf = "";
      this.lineCommitted = true;
    }
  }
  handleCompleteLine(line) {
    if (this.inTable) {
      if (isTableRowLine(line) || isTableDelimiterLine(line)) {
        return "";
      }
      this.inTable = false;
      this.tableHintEmitted = false;
      if (!line.trim())
        return "\n";
      return line + "\n";
    }
    if (this.pendingHeader !== null) {
      const header = this.pendingHeader;
      this.pendingHeader = null;
      if (isTableDelimiterLine(line)) {
        this.inTable = true;
        this.tableHintEmitted = false;
        return this.emitTableBoundary();
      }
      const emitted = header + "\n";
      if (isTableRowLine(line)) {
        this.pendingHeader = line;
        return emitted;
      }
      return emitted + line + "\n";
    }
    if (isTableDelimiterLine(line)) {
      return "\n";
    }
    if (isTableRowLine(line)) {
      this.pendingHeader = line;
      return "";
    }
    return line + "\n";
  }
  flushTableState() {
    let out = "";
    if (this.inTable) {
      if (this.lineBuf && !isTableRowLine(this.lineBuf) && !isTableDelimiterLine(this.lineBuf)) {
        out += this.lineBuf;
      }
    } else if (this.pendingHeader !== null) {
      if (this.lineBuf && isTableDelimiterLine(this.lineBuf)) {
        out += this.emitTableBoundary();
      } else {
        out += this.pendingHeader + "\n";
        if (this.lineBuf && !isTableDelimiterLine(this.lineBuf)) {
          out += this.lineBuf;
        }
      }
    } else if (this.lineBuf && !isTableDelimiterLine(this.lineBuf)) {
      out += this.lineBuf;
    }
    this.inTable = false;
    this.tableHintEmitted = false;
    this.pendingHeader = null;
    this.lineBuf = "";
    this.lineCommitted = false;
    return out;
  }
  cleanCompleteText(raw) {
    return cleanMarkdownBody(raw, {
      policy: this.tablePolicy,
      placeholder: this.tablePlaceholder
    });
  }
  capSentence(s, out) {
    let rest = s;
    while (rest.length > this.maxChars) {
      const [head, tail] = cutHead(rest, this.maxChars);
      if (!head)
        break;
      rest = tail;
      const t2 = sanitizeForTts(head).trim();
      if (t2 && !SKIP_PREFIX.test(t2))
        out.push(t2);
    }
    const t = sanitizeForTts(rest).trim();
    if (t && !SKIP_PREFIX.test(t))
      out.push(t);
  }
  /** Split `rawBuffer` at complete sentence boundaries, running `plainText()` per complete sentence. */
  drainRawBuffer(out, isFinal) {
    if (!this.rawBuffer)
      return;
    if (!isFinal && hasOpenInlineConstruct(this.rawBuffer, this.maxChars)) {
      const lastNl = this.rawBuffer.lastIndexOf("\n");
      if (lastNl === -1)
        return;
      const readyPrefix = this.rawBuffer.slice(0, lastNl + 1);
      this.rawBuffer = this.rawBuffer.slice(lastNl + 1);
      const cleaned = this.cleanCompleteText(readyPrefix);
      const { sentences: sentences2, tail: tail2 } = splitSentences(cleaned);
      for (const s of sentences2)
        this.capSentence(s, out);
      if (tail2.trim())
        this.capSentence(tail2, out);
      return;
    }
    const { sentences, tail } = splitSentences(this.rawBuffer);
    this.rawBuffer = tail;
    for (const rawSentence of sentences) {
      const cleaned = this.cleanCompleteText(rawSentence);
      if (!cleaned)
        continue;
      const sub = splitSentences(cleaned);
      for (const s of sub.sentences)
        this.capSentence(s, out);
      if (sub.tail.trim())
        this.capSentence(sub.tail, out);
    }
    if (!isFinal) {
      while (this.rawBuffer.length > this.maxChars && !hasOpenInlineConstruct(this.rawBuffer, this.maxChars)) {
        const cleaned = this.cleanCompleteText(this.rawBuffer);
        if (cleaned.length <= this.maxChars) {
          this.rawBuffer = cleaned;
          break;
        }
        const [head, rest] = cutHead(cleaned, this.maxChars);
        if (!head)
          break;
        this.rawBuffer = rest;
        const t = sanitizeForTts(head).trim();
        if (t && !SKIP_PREFIX.test(t))
          out.push(t);
      }
      return;
    }
    if (this.rawBuffer) {
      const cleaned = this.cleanCompleteText(this.rawBuffer);
      this.rawBuffer = "";
      if (cleaned) {
        const sub = splitSentences(cleaned);
        for (const s of sub.sentences)
          this.capSentence(s, out);
        if (sub.tail.trim())
          this.capSentence(sub.tail, out);
      }
    }
  }
  /** Feed a raw streaming delta and return all completed sentences. */
  feed(chunk) {
    if (!chunk)
      return [];
    const noFrontmatter = this.frontmatter.read(chunk);
    const noFence = noFrontmatter ? this.dropFences(noFrontmatter) : "";
    const noMath = noFence ? this.dropBlockMath(noFence) : "";
    const noTable = noMath ? this.filterTables(noMath) : "";
    if (!noTable)
      return [];
    this.rawBuffer += noTable;
    const out = [];
    this.drainRawBuffer(out, false);
    return out;
  }
  /** Flush remaining buffered text at end-of-stream and reset internal state. */
  flush() {
    let tailRaw = this.frontmatter.read("", true);
    this.frontmatter = new LeadingFrontmatter();
    if (this.hangChars) {
      if (this.fenceChar !== null)
        this.fenced += this.hangChars;
      else
        tailRaw += this.hangChars;
      this.hangChars = "";
    }
    if (this.hangDollar) {
      if (this.inMath)
        this.mathBuf += this.hangDollar;
      else
        tailRaw += this.hangDollar;
      this.hangDollar = "";
    }
    if (this.inMath) {
      tailRaw += this.mathBuf;
      this.inMath = false;
      this.mathBuf = "";
    }
    if (tailRaw) {
      const filtered = this.filterTables(tailRaw);
      if (filtered)
        this.rawBuffer += filtered;
    }
    const trailingTable = this.flushTableState();
    if (trailingTable)
      this.rawBuffer += trailingTable;
    if (this.fenceChar !== null) {
      const restored = this.fenced.replace(FENCE_LANG_PREFIX_RE, "");
      this.rawBuffer += restored;
      this.fenceChar = null;
      this.fenced = "";
    }
    const out = [];
    this.drainRawBuffer(out, true);
    this.rawBuffer = "";
    return out;
  }
};

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/asr-replacements.js
var REPLACEMENTS_MAX_PAYLOAD_BYTES = 12e3;
var UTF8_ENCODER = new TextEncoder();
var ASCII_WORD = /[A-Za-z0-9]/;
var escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function replacementsPayloadBytes(rules) {
  return UTF8_ENCODER.encode(JSON.stringify(rules ?? [])).length;
}
function compilePattern(heard) {
  const trimmedStr = heard.replace(/\s+/g, " ").trim();
  const chars = [...trimmedStr];
  if (chars.length === 0)
    return null;
  let body = "";
  let prev = "";
  let spaced = false;
  for (const ch of chars) {
    if (ch === " ") {
      spaced = true;
      continue;
    }
    if (prev && (spaced || ASCII_WORD.test(prev) !== ASCII_WORD.test(ch)))
      body += "\\s*";
    body += escapeRegExp(ch);
    prev = ch;
    spaced = false;
  }
  const first = chars[0];
  const last = chars[chars.length - 1];
  const requireLeftBound = ASCII_WORD.test(first);
  const tail = ASCII_WORD.test(last) ? "(?![A-Za-z0-9])" : "";
  return { pattern: `${body}${tail}`, requireLeftBound };
}
function createAsrReplacer(rules, onHit) {
  const entries = [];
  rules.forEach((rule, ruleIndex) => {
    if (!rule.to)
      return;
    for (const heard of rule.from) {
      const compiled = compilePattern(heard);
      if (!compiled)
        continue;
      const compact = heard.replace(/\s+/g, "");
      entries.push({
        pattern: compiled.pattern,
        key: compact.toLowerCase(),
        to: rule.to,
        length: [...compact].length,
        ruleIndex,
        requireLeftBound: compiled.requireLeftBound
      });
    }
  });
  if (entries.length === 0)
    return (text) => text;
  entries.sort((a, b) => b.length - a.length);
  const targets = /* @__PURE__ */ new Map();
  for (const e of entries) {
    if (!targets.has(e.key)) {
      targets.set(e.key, {
        to: e.to,
        ruleIndex: e.ruleIndex,
        requireLeftBound: e.requireLeftBound
      });
    }
  }
  const source = entries.map((e) => `(?:${e.pattern})`).join("|");
  return (text, countHit = true) => {
    if (!text)
      return text;
    const regex = new RegExp(source, "giu");
    let out = "";
    let cursor = 0;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const match = m[0];
      const offset = m.index;
      if (match.length === 0) {
        regex.lastIndex = offset + 1;
        continue;
      }
      const hit = targets.get(match.replace(/\s+/g, "").toLowerCase());
      if (!hit) {
        regex.lastIndex = offset + 1;
        continue;
      }
      if (hit.requireLeftBound && offset > 0 && ASCII_WORD.test(text[offset - 1])) {
        regex.lastIndex = offset + 1;
        continue;
      }
      out += text.slice(cursor, offset) + hit.to;
      if (onHit && countHit)
        onHit(hit.ruleIndex);
      cursor = offset + match.length;
      regex.lastIndex = cursor;
    }
    return cursor === 0 ? text : out + text.slice(cursor);
  };
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/emotion.js
var EMOTION_TAG_PATTERN = "<\\s*(break\\s+(?<ms>\\d+)\\s*ms|whisper|\\/whisper|laugh|sigh|emphasis)\\s*>";
var TAG_RE = new RegExp(EMOTION_TAG_PATTERN, "gi");
var STRIP_RE = new RegExp(EMOTION_TAG_PATTERN, "gi");
var MAX_BREAK_MS = 5e3;
var MAX_TOTAL_BREAK_MS = 1e4;
function stripEmotionTags(raw) {
  return String(raw).replace(STRIP_RE, " ");
}
function parseEmotionTags(raw) {
  const input = String(raw);
  const out = [];
  let buf = "";
  let whisper = false;
  let pendingBreakMs = 0;
  let totalBreakMs = 0;
  let sawInlineTag = false;
  const appendText = (chunk) => {
    if (chunk.length === 0)
      return;
    if (sawInlineTag && /[A-Za-z0-9]$/.test(buf) && /^[A-Za-z0-9]/.test(chunk)) {
      buf += " ";
    }
    sawInlineTag = false;
    buf += chunk;
  };
  const flush = () => {
    const text = buf.trim();
    buf = "";
    sawInlineTag = false;
    if (text.length === 0)
      return;
    out.push({ text, whisper });
  };
  let lastEnd = 0;
  for (const m of input.matchAll(TAG_RE)) {
    const idx = m.index ?? 0;
    appendText(input.slice(lastEnd, idx));
    lastEnd = idx + m[0].length;
    const tag = (m[1] ?? "").toLowerCase().trim();
    if (tag.startsWith("break")) {
      const rawMs = Number(m.groups?.ms ?? 0);
      if (!Number.isFinite(rawMs) || rawMs <= 0) {
        sawInlineTag = true;
        continue;
      }
      const remaining = Math.max(0, MAX_TOTAL_BREAK_MS - totalBreakMs);
      const ms = Math.min(rawMs, MAX_BREAK_MS, remaining);
      if (ms <= 0) {
        if (buf.trim().length > 0)
          flush();
        continue;
      }
      totalBreakMs += ms;
      if (buf.trim().length > 0) {
        flush();
      }
      const last = out[out.length - 1];
      if (last) {
        last.preBreakMs = (last.preBreakMs ?? 0) + ms;
      } else {
        pendingBreakMs += ms;
      }
    } else if (tag === "whisper") {
      flush();
      whisper = true;
    } else if (tag === "/whisper") {
      flush();
      whisper = false;
    } else {
      sawInlineTag = true;
    }
  }
  appendText(input.slice(lastEnd));
  flush();
  if (pendingBreakMs > 0) {
    const first = out[0];
    if (first) {
      first.preBreakMs = (first.preBreakMs ?? 0) + pendingBreakMs;
    }
    pendingBreakMs = 0;
  }
  if (whisper) {
    for (const seg of out)
      seg.whisper = false;
  }
  return out;
}
var ANY_EMOTION_CUE_RE = new RegExp(EMOTION_TAG_PATTERN, "i");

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
function redactBodySnippet(body, maxLength = 200) {
  const raw = coerceText(body);
  if (maxLength <= 0)
    return "";
  const preWindow = Math.max(maxLength * 4, 2048);
  return redactSecrets(raw.slice(0, preWindow)).slice(0, maxLength);
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/engine-kind.js
var LOCAL_TTS_ENGINE_KINDS = ["system", "vits-wasm", "kokoro-daemon"];
function isLocalTtsEngine(value) {
  return LOCAL_TTS_ENGINE_KINDS.includes(value);
}
function usesBilingualSample(value) {
  return value === "kokoro-daemon" || value === "openai-compat" || value === "mimo";
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/voice-catalog.js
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
var KOKORO_PINNED = [62, 68, 75, 76];
var KOKORO_VOICES = [
  ...KOKORO_PINNED.map((sid) => ({ name: KOKORO_NAMED[sid]?.name ?? String(sid), sid })),
  ...KOKORO_F0.map((_, sid) => ({ name: KOKORO_NAMED[sid]?.name ?? String(sid), sid })).filter((v) => !KOKORO_PINNED.includes(v.sid))
];
function findKokoroVoice(voice) {
  const key2 = voice.trim().toLowerCase();
  const hit = KOKORO_VOICES.find((v) => v.name.toLowerCase() === key2 || String(v.sid) === key2);
  if (hit)
    return hit;
  const modelSid = KOKORO_SPEAKERS_103.findIndex((id) => id.toLowerCase() === key2);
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

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/llm-router.js
var p = (id, label, protocol, defaultBaseUrl, defaultModel, requiresKey) => ({ id, label, protocol, defaultBaseUrl, defaultModel, requiresKey });
var LLM_PRESETS = {
  deepseek: p("deepseek", "DeepSeek", "openai-compat", "https://api.deepseek.com/v1", "deepseek-chat", true),
  "dashscope-qwen": p("dashscope-qwen", "DashScope (Qwen)", "openai-compat", "https://dashscope.aliyuncs.com/compatible-mode/v1", "qwen-plus", true),
  "volcengine-doubao": p("volcengine-doubao", "Volcengine Ark (Doubao)", "openai-compat", "https://ark.cn-beijing.volces.com/api/v3", "doubao-seed-1-6-250615", true),
  "moonshot-kimi": p("moonshot-kimi", "Moonshot (Kimi)", "openai-compat", "https://api.moonshot.cn/v1", "moonshot-v1-8k", true),
  siliconflow: p("siliconflow", "SiliconFlow", "openai-compat", "https://api.siliconflow.cn/v1", "Qwen/Qwen2.5-7B-Instruct", true),
  openrouter: p("openrouter", "OpenRouter", "openai-compat", "https://openrouter.ai/api/v1", "openai/gpt-4o-mini", true),
  openai: p("openai", "OpenAI", "openai-compat", "https://api.openai.com/v1", "gpt-4o-mini", true),
  anthropic: p("anthropic", "Anthropic", "anthropic-messages", "https://api.anthropic.com/v1", "claude-sonnet-4-5", true),
  ollama: p("ollama", "Ollama (Local)", "openai-compat", "http://127.0.0.1:11434/v1", "qwen2.5:7b", false),
  lmstudio: p("lmstudio", "LM Studio (Local)", "openai-compat", "http://127.0.0.1:1234/v1", "local-model", false),
  custom: p("custom", "Custom", "openai-compat", "", "", false)
};
var MAX_ERROR_BYTES = 8 * 1024;
var MAX_FALLBACK_CONTENT_LENGTH = 1024 * 1024;
var CORRECTION_PREAMBLE_RE = /^(?:以下是|这是|已|文本)?(?:修正|纠正|更正|纠错)|^(?:here(?:'s| is) (?:the |an |a )?|i have |text after )?(?:corrected|correction)\b/i;
var CORRECTION_FILLER_WORDS = "\u5F53\u7136\u53EF\u4EE5|\u5F53\u7136|\u597D\u5427|\u597D\u7684?|\u884C\u5427|\u884C|\u662F\u7684|\u55EF|\u6536\u5230|\u660E\u767D\u4E86|\u77E5\u9053\u4E86|Thank you|Of course|Got it|OK|Okay|Sure|Certainly|Alright|Understood|Hello|Hi|Yes|Thanks";
var CORRECTION_FILLER_PREFIX_RE = new RegExp(`^(?:(?:${CORRECTION_FILLER_WORDS})(?:\\s*[,\uFF0C\u3001:\uFF1A.\u3002!\uFF01?\uFF1F)\uFF09]|\\s))+`, "i");
var CORRECTION_PURE_FILLER_RE = new RegExp(`^(?:(?:${CORRECTION_FILLER_WORDS})(?:\\s*[,\uFF0C\u3001:\uFF1A.\u3002!\uFF01?\uFF1F)\uFF09]\\s*|\\s+))*(?:${CORRECTION_FILLER_WORDS})\\s*$`, "i");
var CORRECTION_MIN_SIMILARITY = 0.45;
var SIMILARITY_MAX_CHARS = 1500;
function normalizedSimilarity(a, b) {
  const norm = (s) => Array.from(s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ""));
  const x = norm(a);
  const y = norm(b);
  const n = Math.max(x.length, y.length);
  if (n === 0 || n > SIMILARITY_MAX_CHARS)
    return 1;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[y.length] / n;
}
function correctionSystem(lang) {
  return lang === "en" ? "You are a speech-recognition corrector. Make only minimal fixes: correct typos/homophones and punctuation, preserving original meaning and style. Do not rewrite, add content, or answer questions. Output only the corrected text." : "\u4F60\u662F\u4E2D\u6587\u8BED\u97F3\u8BC6\u522B\u7EA0\u9519\u5668\u3002\u8BF7\u53EA\u505A\u6700\u5C0F\u4FEE\u6B63\uFF1A\u6539\u9519\u522B\u5B57/\u540C\u97F3\u5B57\u3001\u8865\u6807\u70B9\uFF0C\u4FDD\u6301\u539F\u610F\u4E0E\u53E3\u8BED\u98CE\u683C\uFF1B\u4E0D\u8981\u6539\u5199\u3001\u8865\u5145\u6216\u56DE\u7B54\u95EE\u9898\u3002\u53EA\u8F93\u51FA\u4FEE\u6B63\u540E\u7684\u6587\u672C\uFF0C\u4E0D\u8981\u4EFB\u4F55\u89E3\u91CA\u3002";
}
function applyCorrectionGuards(original, candidate) {
  const trimmed = String(original ?? "").trim();
  if (!trimmed)
    return original;
  const corrected = String(candidate ?? "").trim();
  if (!corrected)
    return original;
  if (corrected.length > Math.max(trimmed.length * 3, trimmed.length + 24))
    return original;
  if (normalizedSimilarity(trimmed, corrected) < CORRECTION_MIN_SIMILARITY)
    return original;
  if (CORRECTION_PREAMBLE_RE.test(corrected))
    return original;
  let noFiller = corrected;
  for (; ; ) {
    const next = noFiller.replace(CORRECTION_FILLER_PREFIX_RE, "").trimStart();
    const after = CORRECTION_PURE_FILLER_RE.test(next) ? "" : next;
    if (after === noFiller)
      break;
    noFiller = after;
  }
  if (noFiller !== corrected && (noFiller === "" || CORRECTION_PREAMBLE_RE.test(noFiller)))
    return original;
  return corrected;
}

// node_modules/.pnpm/@voice-mode+core@file+vendor+voice-mode-core-0.1.0.tgz/node_modules/@voice-mode/core/dist/tts-engines.js
var MAX_AUDIO_BYTES = 16 * 1024 * 1024;
var MAX_MIMO_JSON_BYTES = 24 * 1024 * 1024;
var MAX_TTS_ERROR_BYTES = 8 * 1024;
var UTF8_DECODER = new TextDecoder("utf-8");
function sniffAudioMime(bytes, contentTypeHeader) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0)
    return null;
  if (bytes.byteLength >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 65 && bytes[10] === 86 && bytes[11] === 69) {
    return "audio/wav";
  }
  if (bytes.byteLength >= 3 && bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) {
    return "audio/mpeg";
  }
  if (bytes.byteLength >= 2 && bytes[0] === 255) {
    const b1 = bytes[1];
    if ((b1 & 224) === 224 && (b1 & 24) !== 8 && (b1 & 6) !== 0) {
      return "audio/mpeg";
    }
  }
  if (bytes.byteLength >= 4 && bytes[0] === 79 && bytes[1] === 103 && bytes[2] === 103 && bytes[3] === 83) {
    return "audio/ogg";
  }
  if (bytes.byteLength >= 4 && bytes[0] === 102 && bytes[1] === 76 && bytes[2] === 97 && bytes[3] === 67) {
    return "audio/flac";
  }
  if (bytes.byteLength >= 4 && bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163) {
    return "audio/webm";
  }
  if (bytes.byteLength >= 8 && bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112) {
    return "audio/mp4";
  }
  if (!contentTypeHeader || typeof contentTypeHeader !== "string")
    return null;
  const mediaType = (contentTypeHeader.split(";")[0] ?? "").trim().toLowerCase();
  if (!/^audio\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(mediaType))
    return null;
  const prefix = UTF8_DECODER.decode(bytes.subarray(0, 64)).trimStart();
  if (prefix.startsWith("<") || prefix.startsWith("{") || prefix.startsWith("[")) {
    return null;
  }
  return mediaType;
}
var B64_TABLE = (() => {
  const table = new Int8Array(128).fill(-1);
  const std = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < std.length; i += 1) {
    table[std.charCodeAt(i)] = i;
  }
  table[45] = 62;
  table[95] = 63;
  return table;
})();

// src/asr-host.ts
import { join as join2 } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

// src/sense-worker.ts
import { parentPort, workerData } from "node:worker_threads";
function createSenseWorkerClient(worker) {
  let counter = 0;
  const pending = /* @__PURE__ */ new Map();
  let dead = false;
  const deathFns = /* @__PURE__ */ new Set();
  const die = () => {
    if (dead) return;
    dead = true;
    for (const fn of deathFns) {
      try {
        fn();
      } catch {
      }
    }
  };
  worker.on?.("message", (msg) => {
    const p2 = pending.get(msg?.id);
    if (!p2) return;
    pending.delete(msg.id);
    if (!msg.ok) {
      if (p2.op === "create") {
        p2.reject(new Error(msg.error ?? "sense worker create failed"));
      } else {
        p2.resolve(null);
      }
      return;
    }
    p2.resolve(p2.op === "create" ? true : msg.text ?? "");
  });
  worker.on?.("error", (e) => {
    die();
    const err = new Error("sense worker error: " + String(e?.message ?? e));
    for (const [, p2] of pending) p2.reject(err);
    pending.clear();
  });
  worker.on?.("exit", () => {
    die();
    const err = new Error("sense worker exited");
    for (const [, p2] of pending) p2.reject(err);
    pending.clear();
  });
  const request = (op, samples) => {
    if (dead) return Promise.reject(new Error("sense worker dead"));
    const id = counter++;
    return new Promise((resolve, reject) => {
      pending.set(id, { op, resolve, reject });
      const msg = { id, op };
      if (samples) msg.samples = samples;
      try {
        worker.postMessage(msg);
      } catch (e) {
        pending.delete(id);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };
  return {
    request,
    onDeath(fn) {
      deathFns.add(fn);
    },
    terminate: async () => {
      dead = true;
      const err = new Error("sense worker terminated");
      for (const [, p2] of pending) p2.reject(err);
      pending.clear();
      try {
        await worker.terminate?.();
      } catch {
      }
    }
  };
}
function startSenseWorker(data) {
  const port = parentPort;
  if (!port) return;
  let recognizer = null;
  let sherpa = null;
  port.on("message", async (msg) => {
    try {
      if (msg.op === "create" || msg.op === "decode") {
        if (!sherpa) {
          sherpa = await import(data.sherpaModule);
        }
        if (!recognizer) {
          recognizer = sherpa.createOfflineRecognizer({
            featConfig: { sampleRate: 16e3, featureDim: 80 },
            modelConfig: {
              senseVoice: {
                model: data.modelDir + "/model.int8.onnx",
                language: data.language,
                useInverseTextNormalization: data.useITN
              },
              tokens: data.modelDir + "/tokens.txt",
              provider: "cpu",
              debug: 0
            }
          });
        }
        if (msg.op === "decode" && msg.samples) {
          const stream = recognizer.createStream();
          try {
            stream.acceptWaveform(16e3, msg.samples);
            recognizer.decode(stream);
            const text = recognizer.getResult(stream).text.trim();
            port.postMessage({ id: msg.id, ok: true, text });
          } finally {
            try {
              stream.free();
            } catch {
            }
          }
          return;
        }
        port.postMessage({ id: msg.id, ok: true, text: "" });
        return;
      }
      port.postMessage({ id: msg.id, ok: false, error: "unknown op: " + msg.op });
    } catch (e) {
      port.postMessage({ id: msg.id, ok: false, error: String(e) });
    }
  });
}
if (parentPort) {
  startSenseWorker(workerData);
}

// src/host-allowlist.ts
import { BlockList, isIP } from "node:net";
import { lookup as dnsLookup } from "node:dns/promises";
var ALLOWED_PROTOCOLS = /* @__PURE__ */ new Set(["http:", "https:", "ws:", "wss:"]);
var defaultLookup = async (hostname) => {
  const r = await dnsLookup(hostname, { all: true, verbatim: true });
  return r.map((a) => ({ address: a.address, family: a.family }));
};
function family(ip) {
  return isIP(ip) === 6 ? "ipv6" : "ipv4";
}
var LOOPBACK = new BlockList();
LOOPBACK.addSubnet("127.0.0.0", 8, "ipv4");
LOOPBACK.addAddress("::1", "ipv6");
var ALWAYS_BLOCKED = new BlockList();
ALWAYS_BLOCKED.addSubnet("169.254.0.0", 16, "ipv4");
ALWAYS_BLOCKED.addSubnet("0.0.0.0", 8, "ipv4");
ALWAYS_BLOCKED.addAddress("100.100.100.200", "ipv4");
ALWAYS_BLOCKED.addSubnet("fe80::", 10, "ipv6");
ALWAYS_BLOCKED.addAddress("::", "ipv6");
ALWAYS_BLOCKED.addAddress("fd00:ec2::254", "ipv6");
function normalizeHost(raw) {
  let h = raw.trim().toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (h.endsWith(".") && isIP(h) === 0) h = h.slice(0, -1);
  return unmapIpv4(h);
}
function unmapIpv4(ip) {
  if (isIP(ip) !== 6) return ip;
  const m = /^(?:::|(?:0{1,4}:){5})ffff:(.+)$/i.exec(ip);
  if (!m) return ip;
  const tail = m[1];
  if (isIP(tail) === 4) return tail;
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(tail);
  if (!hex) return ip;
  const hi = parseInt(hex[1], 16);
  const lo = parseInt(hex[2], 16);
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}
function isAlwaysBlocked(ip) {
  const a = unmapIpv4(normalizeHost(ip));
  return ALWAYS_BLOCKED.check(a, family(a));
}
var HOSTNAME_RE = /^(?=.{1,253}$)[a-z0-9_](?:[a-z0-9_-]{0,62})(?:\.[a-z0-9_](?:[a-z0-9_-]{0,62}))*$/;
function parseAllowedHosts(entries) {
  const out = { hosts: /* @__PURE__ */ new Set(), wildcards: [], ips: new BlockList(), invalid: [] };
  for (const raw of entries ?? []) {
    if (typeof raw !== "string") continue;
    const e = raw.trim().toLowerCase();
    if (!e) continue;
    const slash = e.indexOf("/");
    if (slash > 0) {
      const ip = normalizeHost(e.slice(0, slash));
      const bits = Number(e.slice(slash + 1));
      const fam = isIP(ip);
      if (fam !== 0 && Number.isInteger(bits) && bits >= 0 && bits <= (fam === 4 ? 32 : 128) && /^\d+$/.test(e.slice(slash + 1))) {
        out.ips.addSubnet(ip, bits, fam === 4 ? "ipv4" : "ipv6");
      } else out.invalid.push(raw);
      continue;
    }
    const h = normalizeHost(e);
    if (isIP(h) !== 0) {
      out.ips.addAddress(h, family(h));
      continue;
    }
    if (h.startsWith("*.")) {
      const suffix = h.slice(2);
      if (HOSTNAME_RE.test(suffix)) out.wildcards.push(suffix);
      else out.invalid.push(raw);
      continue;
    }
    if (HOSTNAME_RE.test(h)) out.hosts.add(h);
    else out.invalid.push(raw);
  }
  return out;
}
function hostListed(host, list) {
  if (list.hosts.has(host)) return true;
  return list.wildcards.some((s) => host.length > s.length + 1 && host.endsWith(`.${s}`));
}
function ipAllowed(ip, list) {
  const a = unmapIpv4(ip);
  return LOOPBACK.check(a, family(a)) || list.ips.check(a, family(a));
}
async function checkOutboundUrl(url, allowedHosts, opts = {}) {
  let u;
  try {
    u = new URL(String(url).trim());
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  if (!ALLOWED_PROTOCOLS.has(u.protocol) || u.username || u.password || !u.hostname) return { ok: false, reason: "invalid_url" };
  const list = parseAllowedHosts(allowedHosts);
  const host = normalizeHost(u.hostname);
  if (isIP(host) !== 0) {
    if (isAlwaysBlocked(host)) return { ok: false, reason: "blocked_address" };
    return ipAllowed(host, list) ? { ok: true, url: u, address: host } : { ok: false, reason: "not_allowed" };
  }
  const listed = hostListed(host, list);
  let addrs;
  try {
    addrs = await (opts.lookup ?? defaultLookup)(host);
  } catch {
    return { ok: false, reason: "dns_failed" };
  }
  const valid = (addrs ?? []).map((a) => normalizeHost(String(a?.address ?? ""))).filter((a) => isIP(a) !== 0);
  if (valid.length === 0) return { ok: false, reason: "dns_failed" };
  for (const a of valid) {
    if (isAlwaysBlocked(a)) return { ok: false, reason: "blocked_address" };
    if (!listed && !ipAllowed(a, list)) return { ok: false, reason: "not_allowed" };
  }
  return { ok: true, url: u, address: valid[0] };
}
var OutboundBlockedError = class extends Error {
  code;
  reason;
  constructor(reason, host) {
    super(`outbound host refused (${reason}): ${host}`);
    this.name = "OutboundBlockedError";
    this.reason = reason;
    this.code = reason === "not_allowed" || reason === "blocked_address" ? "host_not_allowed" : reason;
  }
};
function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid url)";
  }
}
var warnedNoPin = false;
function undiciAgentCtor() {
  const d = globalThis[/* @__PURE__ */ Symbol.for("undici.globalDispatcher.1")];
  const C = d?.constructor;
  return typeof C === "function" && C.name === "Agent" ? C : null;
}
var agents = /* @__PURE__ */ new Map();
var AGENT_CACHE_MAX = 16;
function pinnedDispatcher(hostname, address) {
  const key2 = `${normalizeHost(hostname)}
${address}`;
  const hit = agents.get(key2);
  if (hit) return hit;
  const Agent = undiciAgentCtor();
  if (!Agent) {
    if (!warnedNoPin) {
      warnedNoPin = true;
      console.warn("[dsh-voice-mode] allowedHosts: no undici Agent available, outbound connections are checked but not pinned to the checked IP");
    }
    return void 0;
  }
  const fam = isIP(address) === 6 ? 6 : 4;
  const agent = new Agent({
    connect: {
      lookup: (...args) => {
        const cb = args[args.length - 1];
        const o = args.length > 2 ? args[1] : void 0;
        if (o && typeof o === "object" && o.all) cb(null, [{ address, family: fam }]);
        else cb(null, address, fam);
      }
    }
  });
  agents.set(key2, agent);
  if (agents.size > AGENT_CACHE_MAX) {
    const oldest = agents.keys().next().value;
    if (oldest !== void 0) {
      const a = agents.get(oldest);
      agents.delete(oldest);
      void a?.close().catch(() => void 0);
    }
  }
  return agent;
}
async function closePinnedAgents() {
  const all = [...agents.values()];
  agents.clear();
  await Promise.all(all.map((a) => a.close().catch(() => void 0)));
}
async function guardOutbound(url, allowedHosts, deps = {}) {
  const c = await checkOutboundUrl(url, allowedHosts, { lookup: deps.lookup });
  if (!c.ok) throw new OutboundBlockedError(c.reason, hostOf(url));
  return { url: c.url, dispatcher: pinnedDispatcher(c.url.hostname, c.address) };
}
async function guardedFetch(url, init, allowedHosts, deps = {}) {
  const { dispatcher } = await guardOutbound(String(url), allowedHosts, deps);
  const f = deps.fetchImpl ?? globalThis.fetch;
  const next = { ...init, redirect: "error", ...dispatcher ? { dispatcher } : {} };
  return f(url, next);
}
function createAllowlistedFetch(allowedHosts, active = () => true, deps = {}) {
  const f = (input, init) => {
    const plain = deps.fetchImpl ?? globalThis.fetch;
    if (!active()) return plain(input, init);
    const url = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    return guardedFetch(url, init ?? {}, allowedHosts() ?? [], deps);
  };
  return f;
}
function openAiTtsGuardActive(remoteAsrActive, allowedHosts) {
  return remoteAsrActive || Array.isArray(allowedHosts) && allowedHosts.some((h) => typeof h === "string" && h.trim() !== "");
}

// src/remote-asr.ts
function encodeWav16k(chunks, sampleRate = 16e3) {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const buf = Buffer.alloc(44 + total * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + total * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(total * 2, 40);
  let off = 44;
  for (const c of chunks) {
    for (let i = 0; i < c.length; i++) {
      const v = Math.max(-1, Math.min(1, Number.isFinite(c[i]) ? c[i] : 0));
      buf.writeInt16LE(Math.round(v < 0 ? v * 32768 : v * 32767), off);
      off += 2;
    }
  }
  return buf;
}
function anySignal(signals) {
  const native = AbortSignal.any;
  if (typeof native === "function") return native.call(AbortSignal, signals);
  const ac = new AbortController();
  for (const s of signals) {
    if (s.aborted) {
      ac.abort(s.reason);
      break;
    }
    s.addEventListener("abort", () => ac.abort(s.reason), { once: true });
  }
  return ac.signal;
}
function transcriptionsUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("remote ASR baseUrl must be http(s)");
  if (url.username || url.password) throw new Error("remote ASR baseUrl must not contain credentials");
  const noSlash = url.pathname.replace(/\/+$/, "");
  const base = noSlash.endsWith("/audio/transcriptions") ? noSlash.slice(0, -"/audio/transcriptions".length) : noSlash;
  url.pathname = `${base}/audio/transcriptions`;
  url.search = "";
  url.hash = "";
  return url;
}
async function remoteTranscribe(chunks, o, signal) {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  if (total < 1600) return "";
  const wav = encodeWav16k(chunks);
  const bytes = new Uint8Array(new ArrayBuffer(wav.length));
  bytes.set(wav);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "audio/wav" }), "segment.wav");
  if (o.model) form.append("model", o.model);
  if (o.language) form.append("language", o.language);
  form.append("response_format", "json");
  const timeout = AbortSignal.timeout(o.timeoutMs);
  const res = await guardedFetch(transcriptionsUrl(o.baseUrl), {
    method: "POST",
    body: form,
    redirect: "error",
    headers: o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : void 0,
    signal: signal ? anySignal([signal, timeout]) : timeout
  }, o.allowedHosts ?? [], { lookup: o.lookup });
  if (!res.ok) throw new Error(`remote ASR HTTP ${res.status}`);
  const j = await res.json();
  return typeof j.text === "string" ? j.text.trim() : "";
}
var RemoteAsrGate = class {
  inflight = /* @__PURE__ */ new Map();
  failing = /* @__PURE__ */ new Set();
  transcribe;
  isDown;
  /** `isDown` (Maya patch B4): circuit breaker open → fail at once without a request (`skipped`, no new streak). */
  constructor(transcribe = remoteTranscribe, isDown) {
    this.transcribe = transcribe;
    this.isDown = isDown;
  }
  async run(sessionId, chunks, o) {
    if (this.isDown?.()) return { status: "failed", error: new Error("remote ASR down (circuit breaker)"), streakStart: false, skipped: true };
    const ac = new AbortController();
    let set = this.inflight.get(sessionId);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      this.inflight.set(sessionId, set);
    }
    set.add(ac);
    try {
      const text = await this.transcribe(chunks, o, ac.signal);
      this.failing.delete(sessionId);
      return { status: "ok", text };
    } catch (error) {
      if (ac.signal.aborted) return { status: "aborted" };
      const streakStart = !this.failing.has(sessionId);
      this.failing.add(sessionId);
      return { status: "failed", error, streakStart };
    } finally {
      set.delete(ac);
      if (set.size === 0) this.inflight.delete(sessionId);
    }
  }
  /** Barge-in / session reset: abort every in-flight request of the session. */
  abort(sessionId) {
    const set = this.inflight.get(sessionId);
    if (!set) return;
    for (const ac of set) ac.abort(new Error("remote ASR aborted (session reset)"));
  }
  dispose() {
    for (const sessionId of [...this.inflight.keys()]) this.abort(sessionId);
    this.failing.clear();
  }
};
function probeWav(ms = 500) {
  return encodeWav16k([new Float32Array(Math.round(16e3 * ms / 1e3))]);
}
async function probeRemoteAsr(o, now = Date.now) {
  const t0 = now();
  const done = (r) => ({ ...r, ms: Math.max(0, now() - t0) });
  if (!o || !o.baseUrl.trim()) return done({ ok: false, status: 0, error: "not_configured" });
  let url;
  try {
    url = transcriptionsUrl(o.baseUrl);
  } catch {
    return done({ ok: false, status: 0, error: "invalid_url" });
  }
  const wav = probeWav();
  const bytes = new Uint8Array(new ArrayBuffer(wav.length));
  bytes.set(wav);
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "audio/wav" }), "probe.wav");
  if (o.model) form.append("model", o.model);
  if (o.language) form.append("language", o.language);
  form.append("response_format", "json");
  try {
    const res = await guardedFetch(url, {
      method: "POST",
      body: form,
      redirect: "error",
      headers: o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : void 0,
      signal: AbortSignal.timeout(o.timeoutMs)
    }, o.allowedHosts ?? [], { lookup: o.lookup });
    if (!res.ok) {
      await res.body?.cancel().catch(() => void 0);
      return done({ ok: false, status: res.status, error: "http_error" });
    }
    try {
      const j = await res.json();
      if (j === null || typeof j !== "object") return done({ ok: false, status: res.status, error: "bad_response" });
    } catch {
      return done({ ok: false, status: res.status, error: "bad_response" });
    }
    return done({ ok: true, status: res.status });
  } catch (e) {
    if (e instanceof OutboundBlockedError) {
      if (e.code === "host_not_allowed") return done({ ok: false, status: 0, error: "host_not_allowed", detail: e.reason });
      if (e.code === "invalid_url") return done({ ok: false, status: 0, error: "invalid_url" });
      return done({ ok: false, status: 0, error: "network", detail: "ENOTFOUND" });
    }
    const err = e;
    if (err?.name === "TimeoutError" || err?.name === "AbortError") return done({ ok: false, status: 0, error: "timeout" });
    const code = typeof err?.cause?.code === "string" ? err.cause.code : "";
    const msg = typeof err?.cause?.message === "string" ? err.cause.message : "";
    if (/redirect/i.test(msg)) return done({ ok: false, status: 0, error: "redirect" });
    if (code === "ECONNREFUSED") return done({ ok: false, status: 0, error: "refused", detail: code });
    return done({ ok: false, status: 0, error: "network", .../^[A-Z0-9_]{2,40}$/.test(code) ? { detail: code } : {} });
  }
}

// src/remote-asr-preview.ts
var MIN_PREVIEW_SAMPLES = 12800;
var MIN_INTERVAL_MS = 500;
var CLOSED_KEEP = 64;
function previewIntervalMs(o) {
  const v = o?.partialIntervalMs;
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return 0;
  return Math.max(MIN_INTERVAL_MS, Math.floor(v));
}
var RemoteAsrPreview = class {
  sessions = /* @__PURE__ */ new Map();
  transcribe;
  now;
  constructor(transcribe = remoteTranscribe, now = Date.now) {
    this.transcribe = transcribe;
    this.now = now;
  }
  /**
   * Called on every non-final feed of (sessionId, epoch). May start one preview request (fire-and-forget) and
   * returns the latest preview text for this epoch, or undefined when off / nothing to show.
   */
  tick(sessionId, epoch, allSamples, o) {
    const interval = previewIntervalMs(o);
    if (!o || interval === 0) return void 0;
    let s = this.sessions.get(sessionId);
    if (!s) {
      s = { epoch, text: "", lastStartAt: 0, lastSamples: 0, inflight: null, closed: /* @__PURE__ */ new Set() };
      this.sessions.set(sessionId, s);
    }
    if (s.closed.has(epoch) || epoch < s.epoch) return void 0;
    if (epoch > s.epoch) {
      if (s.inflight && s.inflight.epoch < epoch) this.abortInflight(s);
      s.epoch = epoch;
      s.text = "";
      s.lastStartAt = 0;
      s.lastSamples = 0;
    }
    const total = allSamples.reduce((n, c) => n + c.length, 0);
    const now = this.now();
    if (!s.inflight && total >= MIN_PREVIEW_SAMPLES && total > s.lastSamples && (s.lastStartAt === 0 || now - s.lastStartAt >= interval)) {
      this.start(sessionId, s, epoch, allSamples.slice(), total, o, now);
    }
    return s.text ? s.text : void 0;
  }
  /** Final for (sessionId, epoch) starts: abort its (and older) in-flight preview; never preview it again. */
  close(sessionId, epoch) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    if (s.inflight && s.inflight.epoch <= epoch) this.abortInflight(s);
    s.closed.add(epoch);
    if (s.closed.size > CLOSED_KEEP) {
      const oldest = s.closed.values().next().value;
      if (oldest !== void 0) s.closed.delete(oldest);
    }
    if (s.epoch === epoch) s.text = "";
  }
  /** Reset / barge-in: abort and forget everything of the session (epochs restart after a reset). */
  reset(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    this.abortInflight(s);
    this.sessions.delete(sessionId);
  }
  dispose() {
    for (const sid of [...this.sessions.keys()]) this.reset(sid);
  }
  /** Test/diagnostic view: is a preview request in flight for the session? */
  inflight(sessionId) {
    return Boolean(this.sessions.get(sessionId)?.inflight);
  }
  abortInflight(s) {
    const f = s.inflight;
    if (!f) return;
    s.inflight = null;
    f.ac.abort(new Error("remote ASR preview aborted"));
  }
  start(sessionId, s, epoch, chunks, total, o, now) {
    const ac = new AbortController();
    const mine = { epoch, ac };
    s.inflight = mine;
    s.lastStartAt = now;
    s.lastSamples = total;
    void this.transcribe(chunks, o, ac.signal).then(
      (text) => {
        if (ac.signal.aborted || this.sessions.get(sessionId) !== s || s.inflight !== mine) return;
        s.inflight = null;
        if (s.epoch !== epoch || s.closed.has(epoch)) return;
        if (text) s.text = text;
      },
      () => {
        if (s.inflight === mine) s.inflight = null;
      }
    );
  }
};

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
function percentile(values, p2) {
  const xs = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (xs.length === 0) return null;
  const q = Math.min(100, Math.max(0, p2)) / 100;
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
function cleanMs(v) {
  if (typeof v !== "number" || !Number.isFinite(v)) return void 0;
  if (v < 0 || v > MAX_STAGE_MS) return void 0;
  return Math.round(v);
}
function sanitizeLatencyTurn(input, now) {
  if (!input || typeof input !== "object") return null;
  const o = input;
  const lang = o.lang === "hi" ? "hi" : "en";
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
  return any ? { at: now, lang, stages } : null;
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
function summarizeLatency(turns, window = LATENCY_WINDOW) {
  const byLang = { hi: 0, en: 0 };
  for (const t of turns) byLang[t.lang]++;
  const stages = {};
  for (const s of LATENCY_STAGES) {
    const all = [];
    const hi = [];
    const en2 = [];
    for (const t of turns) {
      const v = t.stages[s];
      if (v === void 0) continue;
      all.push(v);
      (t.lang === "hi" ? hi : en2).push(v);
    }
    stages[s] = { target: LATENCY_TARGETS[s] ?? null, all: pct(all), hi: pct(hi), en: pct(en2) };
  }
  return { turns: turns.length, window, byLang, stages };
}

// src/latency-host.ts
async function timedRemoteRun(gate, sessionId, chunks, o, onTiming, now = Date.now) {
  const t0 = now();
  const r = await gate.run(sessionId, chunks, o);
  try {
    onTiming?.(sessionId, now() - t0, r.status);
  } catch {
  }
  return r;
}
var REMOTE_MATCH_MS = 6e4;
var SESSION_ID_MAX = 128;
var LatencyRecorder = class {
  window;
  remoteCalls = [];
  lastRemote = /* @__PURE__ */ new Map();
  constructor(capacity = LATENCY_WINDOW) {
    this.window = new LatencyWindow(capacity);
  }
  noteRemoteAsr(sessionId, ms, status, now) {
    if (status !== "ok" || !Number.isFinite(ms) || ms < 0) return;
    this.remoteCalls.push(Math.round(ms));
    if (this.remoteCalls.length > this.window.capacity) this.remoteCalls.splice(0, this.remoteCalls.length - this.window.capacity);
    this.lastRemote.set(sessionId, { ms: Math.round(ms), at: now });
    if (this.lastRemote.size > 64) this.lastRemote.delete(this.lastRemote.keys().next().value);
  }
  /** Records one browser-reported turn. Returns the stored turn, or null if the report is invalid. */
  report(sessionId, body, now) {
    const turn = sanitizeLatencyTurn(body, now);
    if (!turn) return null;
    const remote = this.lastRemote.get(sessionId);
    if (remote && turn.stages.remoteAsr === void 0 && now - remote.at <= REMOTE_MATCH_MS) turn.stages.remoteAsr = remote.ms;
    this.lastRemote.delete(sessionId);
    this.window.push(turn);
    return turn;
  }
  snapshot(now) {
    const p50 = percentile(this.remoteCalls, 50);
    const p95 = percentile(this.remoteCalls, 95);
    const all = this.window.turns();
    return {
      generatedAt: new Date(now).toISOString(),
      targets: LATENCY_TARGETS,
      summary: this.window.summary(),
      remoteAsrCalls: { n: this.remoteCalls.length, p50: p50 === null ? null : Math.round(p50), p95: p95 === null ? null : Math.round(p95) },
      recent: all.slice(-20)
    };
  }
};
function formatTurnLog(turn) {
  const s = turn.stages;
  const f = (v) => v === void 0 ? "-" : `${v}ms`;
  return `[dsh-voice-mode] latency lang=${turn.lang} speechEnd->final=${f(s.speechEndToFinal)} (vad->asrRequest=${f(s.vadToAsrRequest)} remoteAsr=${f(s.remoteAsr)}) final->firstToken=${f(s.finalToFirstToken)} firstToken->firstAudio=${f(s.firstTokenToFirstAudio)} total=${f(s.speechEndToFirstAudio)}`;
}
function createLatencyRoute(d) {
  const now = d.now ?? Date.now;
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (d.denyCrossOrigin(req, res)) return;
    if (req.method !== "GET" && req.method !== "POST") {
      res.setHeader("allow", "GET, POST");
      d.respondJson(res, 405, { code: "method_not_allowed", error: "GET or POST required" });
      return;
    }
    const write = req.method === "POST";
    if (!d.rateOk(req, write ? "write" : "read")) {
      d.respondJson(res, 429, { code: "rate_limited", error: "rate limited" });
      return;
    }
    if (!write) {
      d.respondJson(res, 200, d.recorder.snapshot(now()));
      return;
    }
    d.collectBody(req, res, (body) => {
      let parsed = null;
      try {
        parsed = JSON.parse(body || "{}");
      } catch {
        parsed = null;
      }
      const sid = parsed && typeof parsed.sessionId === "string" ? parsed.sessionId : "";
      const turn = sid && sid.length <= SESSION_ID_MAX ? d.recorder.report(sid, parsed, now()) : null;
      if (!turn) {
        d.respondJson(res, 400, { code: "bad_request", error: "invalid latency turn" });
        return;
      }
      d.log?.(formatTurnLog(turn));
      d.respondJson(res, 200, { ok: true });
    });
  };
}

// src/asr-host.ts
import sherpa_onnx from "sherpa-onnx";

// src/models.ts
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
var HOST_PRIMARY = "https://huggingface.co";
var HOST_FALLBACK = "https://hf-mirror.com";
var ALLOWED_MODEL_HOSTNAMES = ["huggingface.co", "hf.co", "hf-mirror.com"];
function validateModelHost(raw, allowCustomHost) {
  if (!raw) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const hostname = u.hostname.toLowerCase();
  if (!ALLOWED_MODEL_HOSTNAMES.includes(hostname) && !allowCustomHost) {
    return null;
  }
  return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ""}`;
}
function redirectHostAllowed(finalUrl, allowCustomHost) {
  try {
    const u = new URL(finalUrl);
    if (u.protocol !== "https:") return false;
    const hostname = u.hostname.toLowerCase();
    if (allowCustomHost) return true;
    return hostname === "huggingface.co" || hostname.endsWith(".huggingface.co") || hostname === "hf.co" || hostname.endsWith(".hf.co") || hostname === "hf-mirror.com" || hostname.endsWith(".hf-mirror.com");
  } catch {
    return false;
  }
}
var verifiedCache = /* @__PURE__ */ new Map();
var cacheKey = (st) => `${st.size}:${st.ino}:${st.ctimeMs}`;
async function sha256OfFile(path) {
  const hash = createHash("sha256");
  const { createReadStream } = await import("node:fs");
  await new Promise((resolve, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (c) => hash.update(c));
    stream.on("error", reject);
    stream.on("end", () => resolve());
  });
  return hash.digest("hex");
}
var MODEL_FETCH_HEADERS_TIMEOUT_MS = 6e4;
var MODEL_BODY_IDLE_TIMEOUT_MS = 12e4;
function makeIdleWatch(ac, ms) {
  let t;
  let stopped = false;
  const stop = () => {
    stopped = true;
    clearTimeout(t);
    t = void 0;
  };
  const kick = () => {
    if (stopped) return;
    clearTimeout(t);
    t = setTimeout(() => ac.abort(new Error("model download idle timeout")), ms);
  };
  return { kick, stop };
}
async function fetchWithHeadersTimeout(url, init, ac = new AbortController()) {
  const timer = setTimeout(() => ac.abort(new Error("model fetch headers timeout")), MODEL_FETCH_HEADERS_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(timer);
  }
}
async function ensureModelFile(opts) {
  const { repoDir, spec, primaryHost, broadcast } = opts;
  const localPath = join(repoDir, spec.file);
  const partPath = `${localPath}.part`;
  const existing = await stat(localPath).catch(() => null);
  if (existing?.isFile()) {
    if (verifiedCache.get(localPath) === `${cacheKey(existing)}:${spec.sha256}`) return true;
    const ok = await sha256OfFile(localPath).catch(() => "") === spec.sha256;
    if (ok) {
      verifiedCache.set(localPath, `${cacheKey(existing)}:${spec.sha256}`);
      return true;
    }
    await unlink(localPath).catch(() => void 0);
  }
  await mkdir(join(repoDir, spec.file.includes("/") ? spec.file.slice(0, spec.file.lastIndexOf("/")) : ""), {
    recursive: true
  }).catch(() => void 0);
  const hosts = [...new Set([primaryHost, HOST_PRIMARY, HOST_FALLBACK].filter(Boolean))];
  let lastError = "no upstream reachable";
  for (const host of hosts) {
    if (opts.signal?.aborted) break;
    try {
      const done = await downloadVerified({ ...opts, host, partPath, localPath });
      if (done) return true;
    } catch (e) {
      lastError = String(e);
    }
  }
  if (opts.signal?.aborted) return false;
  if (lastError) console.warn(`[dsh-voice-mode] model download failed: ${spec.file}: ${lastError}`);
  broadcast("asr-error", { file: spec.file, reason: "checksum_or_download_failed" });
  return false;
}
async function downloadVerified(opts) {
  const { repo, spec, host, allowCustomHost, partPath, localPath, broadcast } = opts;
  const ac = new AbortController();
  const onAbort = () => ac.abort(opts.signal?.reason);
  if (opts.signal?.aborted) onAbort();
  else opts.signal?.addEventListener("abort", onAbort, { once: true });
  const idle = makeIdleWatch(ac, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS);
  try {
    return await downloadBody();
  } finally {
    idle.stop();
    opts.signal?.removeEventListener("abort", onAbort);
  }
  async function downloadBody() {
    const url = `${host}/${repo}/resolve/${spec.revision ?? "main"}/${spec.file}`;
    const partSt = await stat(partPath).catch(() => null);
    const resumeFrom = partSt?.isFile() ? partSt.size : 0;
    const headers = { "user-agent": "dsh-voice-mode" };
    if (resumeFrom > 0) headers.range = `bytes=${resumeFrom}-`;
    const res = await fetchWithHeadersTimeout(url, { headers, redirect: "follow" }, ac);
    idle.kick();
    if (!redirectHostAllowed(res.url, allowCustomHost)) {
      await res.body?.cancel().catch(() => void 0);
      return false;
    }
    if (res.status === 416) {
      await res.body?.cancel().catch(() => void 0);
      if (await sha256OfFile(partPath).catch(() => "") === spec.sha256) {
        await rename(partPath, localPath);
        return true;
      }
      await unlink(partPath).catch(() => void 0);
      return false;
    }
    if (res.status !== 200 && res.status !== 206) {
      await res.body?.cancel().catch(() => void 0);
      return false;
    }
    const resume = res.status === 206 ? resumeFrom : 0;
    const total = Number(res.headers.get("content-length") ?? 0) + resume;
    const src = res.body;
    if (!src) return false;
    const sink = createWriteStream(partPath, resume > 0 ? { flags: "a" } : {});
    const reader = src.getReader();
    let received = resume;
    await new Promise((resolve, reject) => {
      let failed = false;
      let wakeDrain = null;
      sink.on("error", (e) => {
        if (failed) return;
        failed = true;
        ac.abort(e);
        wakeDrain?.();
        wakeDrain = null;
        void reader.cancel(e).catch(() => void 0);
        reject(e);
      });
      sink.on("finish", () => resolve());
      void (async () => {
        try {
          for (; ; ) {
            if (failed) return;
            const { done, value } = await reader.read();
            if (done || failed) break;
            idle.kick();
            received += value.byteLength;
            if (!sink.write(value)) {
              await new Promise((r) => {
                if (failed) {
                  r();
                  return;
                }
                wakeDrain = r;
                sink.once("drain", () => {
                  wakeDrain = null;
                  r();
                });
              });
              if (failed) return;
              idle.kick();
            }
            if (total > 0) {
              broadcast("asr-progress", {
                file: spec.file,
                percent: Math.min(100, Math.round(received / total * 100))
              });
            }
          }
          if (!failed) sink.end();
        } catch (e) {
          if (!failed) {
            failed = true;
            sink.destroy(e);
            void reader.cancel(e).catch(() => void 0);
            reject(e);
          }
        }
      })();
    });
    idle.stop();
    const actual = await sha256OfFile(partPath).catch(() => "");
    if (actual !== spec.sha256) {
      await unlink(partPath).catch(() => void 0);
      return false;
    }
    await rename(partPath, localPath);
    const st = await stat(localPath).catch(() => null);
    if (st) verifiedCache.set(localPath, `${cacheKey(st)}:${spec.sha256}`);
    return true;
  }
}
function isSafeModelRel(rel, subdir) {
  if (!rel.startsWith(subdir + "/")) return false;
  if (rel.includes("\\") || rel.includes("\0")) return false;
  return !rel.split("/").some((seg) => seg === "" || seg === "." || seg === "..");
}
var TREE_MANIFEST = ".model-tree.json";
async function countTreeFiles(dir) {
  const ents = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return ents.filter((e) => e.isFile() && !e.name.endsWith(".part") && e.name !== TREE_MANIFEST).length;
}
async function treeCompleteLocally(repoDir, subdir, sentinel, minFiles) {
  const subRoot = join(repoDir, subdir);
  const raw = await readFile(join(subRoot, TREE_MANIFEST), "utf8").catch(() => null);
  if (raw !== null) {
    try {
      const m = JSON.parse(raw);
      const files = m.files ?? [];
      if (files.length > 0) {
        for (const f of files) {
          const st = await stat(join(repoDir, f.rel)).catch(() => null);
          if (!st?.isFile() || st.size !== f.size) return false;
        }
        return true;
      }
    } catch {
    }
  }
  if (!sentinel || !minFiles) return false;
  if (!(await stat(join(repoDir, sentinel)).catch(() => null))?.isFile()) return false;
  return await countTreeFiles(subRoot) >= minFiles;
}
async function ensureModelTree(opts) {
  const { repo, repoDir, subdir, primaryHost, allowCustomHost, broadcast } = opts;
  const hosts = [...new Set([primaryHost, HOST_PRIMARY, HOST_FALLBACK].filter(Boolean))];
  const subRoot = join(repoDir, subdir);
  if (await treeCompleteLocally(repoDir, subdir, opts.sentinel, opts.minFiles)) return true;
  await mkdir(subRoot, { recursive: true }).catch(() => void 0);
  let tree = [];
  for (const host of hosts) {
    if (opts.signal?.aborted) break;
    const listAc = new AbortController();
    const onListAbort = () => listAc.abort(opts.signal?.reason);
    if (opts.signal?.aborted) onListAbort();
    else opts.signal?.addEventListener("abort", onListAbort, { once: true });
    const listIdle = makeIdleWatch(listAc, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS);
    try {
      const res = await fetchWithHeadersTimeout(host + "/api/models/" + repo + "?blobs=true", {
        headers: { "user-agent": "dsh-voice-mode" }
      }, listAc);
      if (!redirectHostAllowed(res.url, allowCustomHost)) {
        await res.body?.cancel().catch(() => void 0);
        continue;
      }
      if (res.ok) {
        listIdle.kick();
        const j = await res.json();
        tree = (j.siblings ?? []).map((s) => s.rfilename ?? "").filter((f) => isSafeModelRel(f, subdir));
        if (tree.length > 0) break;
      } else {
        await res.body?.cancel().catch(() => void 0);
      }
    } catch {
      if (opts.signal?.aborted) break;
    } finally {
      listIdle.stop();
      opts.signal?.removeEventListener("abort", onListAbort);
    }
  }
  if (tree.length === 0) return false;
  let allOk = true;
  let done = 0;
  const queue = [...tree];
  const worker = async () => {
    for (; ; ) {
      const rel = queue.shift();
      if (rel === void 0) return;
      const localPath = join(repoDir, rel);
      const partPath = localPath + ".part";
      const localSt = await stat(localPath).catch(() => null);
      if (localSt?.isFile() && localSt.size > 0) {
        done++;
        continue;
      }
      await mkdir(join(repoDir, rel.slice(0, rel.lastIndexOf("/"))), { recursive: true }).catch(() => void 0);
      let ok = false;
      for (const host of hosts) {
        try {
          const encodedRel = rel.split("/").map(encodeURIComponent).join("/");
          const url = host + "/" + repo + "/resolve/main/" + encodedRel;
          const ac = new AbortController();
          const onAbort = () => ac.abort(opts.signal?.reason);
          if (opts.signal?.aborted) onAbort();
          else opts.signal?.addEventListener("abort", onAbort, { once: true });
          const idle = makeIdleWatch(ac, opts.idleTimeoutMs ?? MODEL_BODY_IDLE_TIMEOUT_MS);
          try {
            const res = await fetchWithHeadersTimeout(url, { headers: { "user-agent": "dsh-voice-mode" }, redirect: "follow" }, ac);
            if (!redirectHostAllowed(res.url, allowCustomHost)) {
              await res.body?.cancel().catch(() => void 0);
              continue;
            }
            if (res.status !== 200) {
              await res.body?.cancel().catch(() => void 0);
              continue;
            }
            idle.kick();
            const reader = res.body?.getReader();
            if (!reader) continue;
            const sink = createWriteStream(partPath);
            let size = 0;
            await new Promise((resolve, reject) => {
              let failed = false;
              let wakeDrain = null;
              sink.on("error", (e) => {
                if (failed) return;
                failed = true;
                ac.abort(e);
                wakeDrain?.();
                wakeDrain = null;
                void reader.cancel(e).catch(() => void 0);
                reject(e);
              });
              sink.on("finish", resolve);
              void (async () => {
                try {
                  for (; ; ) {
                    if (failed) return;
                    const r = await reader.read();
                    if (r.done || failed) break;
                    idle.kick();
                    size += r.value.byteLength;
                    if (!sink.write(r.value)) {
                      await new Promise((r2) => {
                        if (failed) {
                          r2();
                          return;
                        }
                        wakeDrain = r2;
                        sink.once("drain", () => {
                          wakeDrain = null;
                          r2();
                        });
                      });
                      if (failed) return;
                      idle.kick();
                    }
                  }
                  if (!failed) sink.end();
                } catch (e) {
                  if (!failed) {
                    failed = true;
                    sink.destroy(e);
                    void reader.cancel(e).catch(() => void 0);
                    reject(e);
                  }
                }
              })();
            });
            if (size > 0) {
              await rename(partPath, localPath);
              ok = true;
              break;
            }
          } finally {
            idle.stop();
            opts.signal?.removeEventListener("abort", onAbort);
          }
        } catch {
          if (opts.signal?.aborted) break;
        }
      }
      if (ok) {
        done++;
        broadcast("asr-progress", { file: rel, percent: Math.round(done / tree.length * 100) });
      } else {
        allOk = false;
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, () => worker()));
  if (allOk) {
    const files = [];
    for (const rel of tree) {
      const st = await stat(join(repoDir, rel)).catch(() => null);
      if (st?.isFile()) files.push({ rel, size: st.size });
    }
    if (files.length === tree.length) {
      await writeFile(join(subRoot, TREE_MANIFEST), JSON.stringify({ files })).catch(() => void 0);
    }
  }
  return allOk;
}

// src/asr-host.ts
var { createOnlineRecognizer, createVad } = sherpa_onnx;
var MODEL_REPO = "csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30";
var MODEL_FILES = [
  { file: "encoder.int8.onnx", sha256: "5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f" },
  { file: "decoder.onnx", sha256: "06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e" },
  { file: "joiner.int8.onnx", sha256: "b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b" },
  { file: "tokens.txt", sha256: "6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652" }
];
var VAD_REPO = "csukuangfj/vad";
var VAD_FILES = [
  { file: "silero_vad.onnx", sha256: "a35ebf52fd3ce5f1469b2a36158dba761bc47b973ea3382b3186ca15b1f5af28" }
];
var SENSE_REPO = "csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17";
var SENSE_FILES = [
  { file: "model.int8.onnx", sha256: "c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51" },
  { file: "tokens.txt", sha256: "f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc" }
];
var DECODE_YIELD_EVERY = 8;
var yieldToLoop = () => new Promise((resolve) => setImmediate(resolve));
function pcmToSamples(buf) {
  if (buf.length % 4 !== 0) return null;
  const len = buf.length / 4;
  const out = new Float32Array(len);
  if (buf.byteOffset % 4 === 0) {
    out.set(new Float32Array(buf.buffer, buf.byteOffset, len));
  } else {
    const aligned = Buffer.from(buf);
    out.set(new Float32Array(aligned.buffer, aligned.byteOffset, len));
  }
  let bad = 0;
  for (let i = 0; i < out.length; i++) {
    if (!Number.isFinite(out[i])) {
      out[i] = 0;
      bad++;
    }
  }
  if (bad > 0) console.warn(`[dsh-voice-mode] pcm contained ${bad} non-finite sample(s); coerced to 0`);
  return out;
}
var MAX_ASR_BYTES = 4 * 1024 * 1024;
var SEGMENT_IDLE_MS = 9e4;
var VAD_CONTINUE_RMS = 0.02;
var CONFIRM_CONJUNCTION_MS = 800;
var CONFIRM_LONG_SENTENCE_MS = 350;
var CONFIRM_LONG_SENTENCE_S = 8;
var CONFIRM_MIN_MS = 200;
var CONJUNCTION_TAIL = /(然后|还有|以及|并且|而且|此外|再说|接着|然后呢|比方说|比如说|比如|例如|等等|或者|或是|还有呢)$/;
function endpointConfirmMs(text, spokenMs) {
  const tail = text.trimEnd();
  if (CONJUNCTION_TAIL.test(tail)) return CONFIRM_CONJUNCTION_MS;
  if (spokenMs > CONFIRM_LONG_SENTENCE_S * 1e3) return CONFIRM_LONG_SENTENCE_MS;
  return CONFIRM_MIN_MS;
}
function rmsOf(samples) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}
var REMOTE_EMPTY = "\0remote-empty";
function createAsrRuntime(options) {
  const { cacheDir, modelHost, broadcast, senseVoice, silenceMs, senseITN, allowCustomHost, bargeInMode } = options;
  const activeRemoteAsr = () => {
    const r = options.remoteAsr?.();
    return r && r.baseUrl.trim() ? r : null;
  };
  const remoteGate = new RemoteAsrGate(void 0, () => options.remoteAsrDown?.() === true);
  const remotePreview = new RemoteAsrPreview();
  let lastProgress = null;
  const localBroadcast = (event, payload) => {
    if (event === "asr-progress") lastProgress = payload;
    broadcast(event, payload);
  };
  const repoDir = join2(cacheDir, MODEL_REPO);
  const vadDir = join2(cacheDir, VAD_REPO);
  const senseDir = join2(cacheDir, SENSE_REPO);
  const normalizedModelHost = () => validateModelHost(modelHost(), allowCustomHost) ?? HOST_PRIMARY;
  const freeSegment = (s) => {
    if (s.freed) return;
    s.freed = true;
    try {
      s.vad?.free?.();
    } catch {
    }
    try {
      s.stream.free();
    } catch {
    }
  };
  const dlAbort = new AbortController();
  const segChains = /* @__PURE__ */ new Map();
  const withSegLock = async (key2, fn) => {
    const prev = segChains.get(key2) ?? Promise.resolve();
    let release;
    const next = new Promise((r) => {
      release = r;
    });
    const tail = prev.then(() => next);
    segChains.set(key2, tail);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (segChains.get(key2) === tail) segChains.delete(key2);
    }
  };
  const segments = /* @__PURE__ */ new Map();
  const finalized = /* @__PURE__ */ new Map();
  const finalizing = /* @__PURE__ */ new Map();
  const resetGen = /* @__PURE__ */ new Map();
  let recognizer = null;
  let recognizerDisposed = false;
  let modelsReady = false;
  let modelsLoading = null;
  let asrFailAt = 0;
  const ensureModels = async () => {
    if (modelsReady) return true;
    if (Date.now() < asrFailAt) return false;
    if (!modelsLoading) {
      modelsLoading = (async () => {
        for (const f of MODEL_FILES) {
          if (!await ensureModelFile({ repo: MODEL_REPO, repoDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal })) {
            asrFailAt = Date.now() + 6e4;
            broadcast("asr-error", { file: f.file });
            return false;
          }
        }
        modelsReady = true;
        broadcast("asr-ready", {});
        return true;
      })().finally(() => {
        modelsLoading = null;
        lastProgress = null;
      });
    }
    return modelsLoading;
  };
  const getRecognizer = async () => {
    if (recognizerDisposed) return null;
    if (!await ensureModels()) return null;
    if (recognizerDisposed) return null;
    if (recognizer) return recognizer;
    const t = (f) => join2(repoDir, f);
    recognizer = createOnlineRecognizer({
      modelConfig: {
        transducer: {
          encoder: t("encoder.int8.onnx"),
          decoder: t("decoder.onnx"),
          joiner: t("joiner.int8.onnx")
        },
        tokens: t("tokens.txt"),
        numThreads: 4,
        provider: "cpu",
        debug: 0
      }
    });
    return recognizer;
  };
  let vadModelReady = false;
  let vadLoading = null;
  let vadFailAt = 0;
  const ensureVadModel = async () => {
    if (vadModelReady) return join2(vadDir, VAD_FILES[0].file);
    if (Date.now() < vadFailAt) return null;
    if (!vadLoading) {
      vadLoading = (async () => {
        for (const f of VAD_FILES) {
          if (!await ensureModelFile({ repo: VAD_REPO, repoDir: vadDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal })) {
            vadFailAt = Date.now() + 6e4;
            return null;
          }
        }
        vadModelReady = true;
        return join2(vadDir, VAD_FILES[0].file);
      })().finally(() => {
        vadLoading = null;
        lastProgress = null;
      });
    }
    return vadLoading;
  };
  const newVad = (vadPath, threshold = 0.5, minSilenceDuration = 0.5) => createVad({
    sileroVad: {
      model: vadPath,
      threshold,
      minSilenceDuration,
      minSpeechDuration: 0.25,
      maxSpeechDuration: 20,
      windowSize: 512
    },
    sampleRate: 16e3,
    numThreads: 1,
    provider: "cpu",
    debug: 0,
    bufferSizeInSeconds: 30
  });
  const ensureSessionVad = async (seg) => {
    if (seg.freed || recognizerDisposed) return null;
    if (seg.vad) return seg.vad;
    const vadPath = await ensureVadModel();
    if (!vadPath || seg.freed || recognizerDisposed) return null;
    if (seg.vad) return seg.vad;
    seg.vad = newVad(vadPath, 0.5, silenceMs() / 1e3);
    return seg.vad;
  };
  const detectVads = /* @__PURE__ */ new Map();
  const detectVadLastUse = /* @__PURE__ */ new Map();
  const ensureDetectVad = async (sessionId) => {
    if (recognizerDisposed) return null;
    const existing = detectVads.get(sessionId);
    if (existing) return existing;
    const vadPath = await ensureVadModel();
    if (!vadPath || recognizerDisposed) return null;
    const existingAfter = detectVads.get(sessionId);
    if (existingAfter) return existingAfter;
    const vad = newVad(vadPath, 0.35);
    detectVads.set(sessionId, vad);
    return vad;
  };
  let senseModelReady = false;
  let senseLoading = null;
  let senseFailAt = 0;
  let senseWorkerFailAt = 0;
  const ensureSenseModel = async () => {
    if (senseModelReady) return join2(senseDir, SENSE_FILES[0].file);
    if (Date.now() < senseFailAt) return null;
    if (!senseLoading) {
      senseLoading = (async () => {
        for (const f of SENSE_FILES) {
          if (!await ensureModelFile({ repo: SENSE_REPO, repoDir: senseDir, spec: f, primaryHost: normalizedModelHost(), allowCustomHost, broadcast: localBroadcast, signal: dlAbort.signal })) {
            senseFailAt = Date.now() + 6e4;
            return null;
          }
        }
        senseModelReady = true;
        return join2(senseDir, SENSE_FILES[0].file);
      })().finally(() => {
        senseLoading = null;
        lastProgress = null;
      });
    }
    return senseLoading;
  };
  let senseWorker = null;
  let senseWorkerSyncing = null;
  let senseWorkerLangKey = "";
  let senseDisposed = false;
  const getSenseWorker = async () => {
    if (!senseVoice()) return null;
    if (senseDisposed) return null;
    const langKey = `auto\0${senseITN() ? "1" : "0"}`;
    if (senseWorker && langKey !== senseWorkerLangKey) {
      void senseWorker.terminate();
      senseWorker = null;
      senseWorkerSyncing = null;
    }
    if (senseWorker) return senseWorker;
    if (Date.now() < senseWorkerFailAt) return null;
    if (senseWorkerSyncing && langKey === senseWorkerLangKey) return senseWorkerSyncing;
    const myLangKey = langKey;
    senseWorkerLangKey = myLangKey;
    const syncP = (async () => {
      if (senseDisposed) return null;
      const sensePath = await ensureSenseModel();
      if (!sensePath || senseDisposed || senseWorkerLangKey !== myLangKey) return null;
      try {
        const workerPath = fileURLToPath(new URL("./sense-worker.mjs", import.meta.url));
        const w = new Worker(workerPath, {
          workerData: {
            sherpaModule: "sherpa-onnx",
            modelDir: senseDir,
            language: "auto",
            useITN: myLangKey.endsWith("1") ? 1 : 0
          }
        });
        const client = createSenseWorkerClient(w);
        client.onDeath(() => {
          if (senseWorker === client) {
            senseWorker = null;
            senseWorkerSyncing = null;
            senseWorkerLangKey = "";
          }
        });
        if (!await client.request("create")) {
          await client.terminate();
          throw new Error("sense worker create returned false");
        }
        if (senseDisposed || senseWorkerLangKey !== myLangKey) {
          await client.terminate();
          return null;
        }
        senseWorker = client;
        return client;
      } catch (e) {
        senseWorkerFailAt = Date.now() + 6e4;
        console.warn("[dsh-voice-mode] SenseVoice worker init failed: " + redactSecrets(e));
        broadcast?.("asr-notice", { code: "sense_degraded" });
        return null;
      }
    })().finally(() => {
      if (senseWorkerSyncing === syncP && (!senseWorker || senseDisposed)) senseWorkerSyncing = null;
    });
    senseWorkerSyncing = syncP;
    return syncP;
  };
  const senseTranscribe = async (allSamples) => {
    try {
      const worker = await getSenseWorker();
      if (!worker) return null;
      const total = allSamples.reduce((acc, c) => acc + c.length, 0);
      if (total === 0) return null;
      const buf = new Float32Array(total);
      let off = 0;
      for (const c of allSamples) {
        buf.set(c, off);
        off += c.length;
      }
      return await worker.request("decode", buf);
    } catch (e) {
      console.warn("[dsh-voice-mode] SenseVoice re-transcribe failed: " + redactSecrets(e));
      return null;
    }
  };
  const feedRaw = async (sessionId, samples, final, offset = 0, epoch = 0, manualPressed = false) => {
    if (bargeInMode() === "manual" && !manualPressed) {
      return { text: "" };
    }
    const rec = await getRecognizer();
    if (!rec) return { text: "", loading: true };
    if (recognizerDisposed) return { text: "" };
    if (!final && senseVoice()) {
      void getSenseWorker().catch(() => {
      });
    }
    return withSegLock(`${sessionId}\0${epoch}`, async () => {
      if (recognizerDisposed) return { text: "" };
      const finMap = finalized.get(sessionId);
      const myGen = resetGen.get(sessionId) ?? 0;
      const cached2 = finMap?.get(epoch);
      if (cached2 !== void 0) return { text: cached2 };
      const existingInflight = finalizing.get(sessionId)?.get(epoch);
      if (final && existingInflight) return { text: await existingInflight };
      let sessSegs = segments.get(sessionId);
      if (!sessSegs) {
        sessSegs = /* @__PURE__ */ new Map();
        segments.set(sessionId, sessSegs);
      }
      let seg = sessSegs.get(epoch);
      if (!seg) {
        if (samples.length === 0 && final) return { text: "" };
        seg = { stream: rec.createStream(), fed: 0, vad: null, pendingEndpoint: null, lastText: "", allSamples: [], lastActivity: Date.now(), freed: false };
        sessSegs.set(epoch, seg);
      }
      seg.lastActivity = Date.now();
      let endpoint = false;
      let text = "";
      let isSpeech;
      if (offset + samples.length > seg.fed) {
        const skip = Math.max(seg.fed - offset, 0);
        const inc = samples.subarray(skip);
        if (seg.freed || recognizerDisposed) return { text: "" };
        seg.stream.acceptWaveform(rec.config.featConfig.sampleRate, inc);
        seg.fed = offset + samples.length;
        if (seg.fed <= rec.config.featConfig.sampleRate * 60) seg.allSamples.push(inc);
        {
          let n = 0;
          while (!seg.freed && !recognizerDisposed && rec.isReady(seg.stream)) {
            rec.decode(seg.stream);
            if (++n % DECODE_YIELD_EVERY === 0) await yieldToLoop();
          }
        }
        if (seg.freed || recognizerDisposed) return { text: "" };
        text = rec.getResult(seg.stream).text;
        seg.lastText = text;
        if (!final) {
          const vad = await ensureSessionVad(seg);
          if (seg.freed || recognizerDisposed) return { text: "" };
          if (vad) {
            if (seg.pendingEndpoint) {
              const now = Date.now();
              const rms2 = rmsOf(inc);
              if (rms2 > VAD_CONTINUE_RMS) {
                seg.pendingEndpoint = null;
              } else if (now - seg.pendingEndpoint.at >= seg.pendingEndpoint.confirmMs) {
                seg.pendingEndpoint = null;
                endpoint = true;
              }
            }
            vad.acceptWaveform(inc);
            isSpeech = vad.isDetected();
            if (!vad.isEmpty()) {
              let spokenMs = 0;
              while (!vad.isEmpty()) {
                const sp = vad.front();
                spokenMs = sp.samples.length / 16e3 * 1e3;
                vad.pop();
              }
              const confirmMs = endpointConfirmMs(seg.lastText, spokenMs);
              if (confirmMs <= 0) {
                endpoint = true;
              } else {
                seg.pendingEndpoint = { at: Date.now(), confirmMs, textAtPending: seg.lastText };
              }
            }
          }
        }
      }
      const preview = final ? void 0 : remotePreview.tick(sessionId, epoch, seg.allSamples, activeRemoteAsr());
      if (!final && preview !== void 0) return { text: activeRemoteAsr()?.hidePartials ? "" : text, endpoint, isSpeech, preview };
      if (!final) return { text: activeRemoteAsr()?.hidePartials ? "" : text, endpoint, isSpeech };
      if (seg.freed || recognizerDisposed) return { text: "" };
      const inflightMap = finalizing.get(sessionId);
      const inflightP = inflightMap?.get(epoch);
      if (inflightP) return { text: await inflightP };
      remotePreview.close(sessionId, epoch);
      sessSegs.delete(epoch);
      if (sessSegs.size === 0) segments.delete(sessionId);
      const evictWedgedSenseWorker = () => {
        const wedged = senseWorker;
        if (wedged) {
          senseWorker = null;
          senseWorkerSyncing = null;
          void wedged.terminate().catch(() => void 0);
        }
      };
      const finalizeP = (async () => {
        const all = seg.allSamples;
        const speakerOk = all.length > 0 && options.speakerCheck ? options.speakerCheck(sessionId, all) : true;
        if (speakerOk !== true && !await speakerOk) {
          freeSegment(seg);
          return "";
        }
        let senseTimer = null;
        const remote = activeRemoteAsr();
        const senseP = all.length > 0 && remote ? timedRemoteRun(
          remoteGate,
          sessionId,
          all,
          remote,
          options.onRemoteAsrTiming
          /* P1-5 passive timing */
        ).then((r) => {
          if (r.status === "ok" || r.status === "failed" && !r.skipped) options.onRemoteAsrOutcome?.(r.status === "ok", r.status === "failed" ? r.error : void 0);
          if (r.status === "ok") return r.text === "" ? REMOTE_EMPTY : r.text;
          if (r.status === "aborted") return REMOTE_EMPTY;
          if (!r.skipped) console.warn("[dsh-voice-mode] remote ASR (Maya patch) failed (" + remote.onFailure + "): " + redactSecrets(r.error));
          broadcast?.("asr-notice", { code: "remote_asr_unavailable", sessionId });
          options.onRemoteAsrFailure?.(sessionId, r.streakStart, remote.onFailure);
          return remote.onFailure === "local" ? null : REMOTE_EMPTY;
        }) : all.length > 0 ? Promise.race([
          senseTranscribe(all),
          new Promise((resolve) => {
            senseTimer = setTimeout(() => {
              evictWedgedSenseWorker();
              resolve(null);
            }, 2e4);
          })
        ]).finally(() => {
          if (senseTimer) clearTimeout(senseTimer);
        }) : Promise.resolve(null);
        let settled = seg.lastText;
        try {
          if (!seg.freed && !recognizerDisposed) {
            const pad = new Float32Array(rec.config.featConfig.sampleRate / 2);
            seg.stream.acceptWaveform(rec.config.featConfig.sampleRate, pad);
            let n = 0;
            while (!seg.freed && !recognizerDisposed && rec.isReady(seg.stream)) {
              rec.decode(seg.stream);
              if (++n % DECODE_YIELD_EVERY === 0) await yieldToLoop();
            }
            if (!seg.freed && !recognizerDisposed) {
              settled = rec.getResult(seg.stream).text;
            }
          }
        } finally {
          freeSegment(seg);
        }
        const sense = await senseP;
        if (sense === REMOTE_EMPTY) return "";
        return (sense && sense.trim() ? sense : settled) || "";
      })().then((finalText) => {
        if ((resetGen.get(sessionId) ?? 0) !== myGen) return finalText;
        let fm = finalized.get(sessionId);
        if (!fm) {
          fm = /* @__PURE__ */ new Map();
          finalized.set(sessionId, fm);
        }
        fm.set(epoch, finalText);
        if (fm.size > 32) {
          const busy = finalizing.get(sessionId);
          for (const [k] of fm) {
            if (busy?.has(k)) continue;
            fm.delete(k);
            break;
          }
        }
        const ff = finalizing.get(sessionId);
        ff?.delete(epoch);
        if (ff && ff.size === 0) finalizing.delete(sessionId);
        return finalText;
      }).catch((e) => {
        if ((resetGen.get(sessionId) ?? 0) !== myGen) return "";
        const ff = finalizing.get(sessionId);
        ff?.delete(epoch);
        if (ff && ff.size === 0) finalizing.delete(sessionId);
        console.warn("[dsh-voice-mode] finalize failed: " + redactSecrets(e));
        return "";
      });
      if (!inflightMap) {
        finalizing.set(sessionId, /* @__PURE__ */ new Map());
      }
      finalizing.get(sessionId).set(epoch, finalizeP);
      return { text: await finalizeP };
    });
  };
  const sweep = () => {
    const now = Date.now();
    for (const [sid, sessSegs] of segments) {
      for (const [epoch, s] of sessSegs) {
        if (now - s.lastActivity > SEGMENT_IDLE_MS) {
          freeSegment(s);
          sessSegs.delete(epoch);
        }
      }
      if (sessSegs.size === 0) {
        segments.delete(sid);
        finalized.delete(sid);
      }
    }
    for (const sid of finalized.keys()) {
      if (segments.has(sid) || finalizing.has(sid)) continue;
      finalized.delete(sid);
    }
    for (const [sid, at] of detectVadLastUse) {
      if (now - at > SEGMENT_IDLE_MS) {
        try {
          detectVads.get(sid)?.free?.();
        } catch {
        }
        detectVads.delete(sid);
        detectVadLastUse.delete(sid);
      }
    }
  };
  const sweepTimer = setInterval(sweep, 3e4);
  const feed = async (...args) => {
    const out = await feedRaw(...args);
    const isFinal = Boolean(args[2]);
    const res = options.replaceText && out.text ? { ...out, text: options.replaceText(out.text, isFinal) } : out;
    if (isFinal && res.text && options.onFinalText) options.onFinalText(args[0], res.text);
    return res;
  };
  return {
    feed,
    detect: async (sessionId, samples) => {
      const vad = await ensureDetectVad(sessionId);
      if (!vad) return { isSpeech: false };
      detectVadLastUse.set(sessionId, Date.now());
      if (samples.length > 0) vad.acceptWaveform(samples);
      const speech = vad.isDetected();
      while (!vad.isEmpty()) vad.pop();
      return { isSpeech: speech };
    },
    reset: (sessionId) => {
      remoteGate.abort(sessionId);
      remotePreview.reset(sessionId);
      const sessSegs = segments.get(sessionId);
      if (sessSegs) {
        for (const [, s] of sessSegs) {
          freeSegment(s);
        }
        segments.delete(sessionId);
      }
      finalized.delete(sessionId);
      resetGen.set(sessionId, (resetGen.get(sessionId) ?? 0) + 1);
      finalizing.delete(sessionId);
      const dv = detectVads.get(sessionId);
      if (dv) {
        try {
          dv.free?.();
        } catch {
        }
        detectVads.delete(sessionId);
      }
      detectVadLastUse.delete(sessionId);
    },
    dispose: () => {
      clearInterval(sweepTimer);
      remoteGate.dispose();
      remotePreview.dispose();
      dlAbort.abort(new Error("asr runtime disposed"));
      senseDisposed = true;
      recognizerDisposed = true;
      let w = senseWorker;
      senseWorker = null;
      senseWorkerSyncing = null;
      if (w) void w.terminate();
      for (const [, sessSegs] of segments) {
        for (const [, s] of sessSegs) {
          freeSegment(s);
        }
      }
      segments.clear();
      finalized.clear();
      finalizing.clear();
      resetGen.clear();
      try {
        recognizer?.free?.();
      } catch {
      }
      recognizer = null;
      for (const [, dv] of detectVads) {
        try {
          dv.free?.();
        } catch {
        }
      }
      detectVads.clear();
      detectVadLastUse.clear();
    },
    warmup: () => {
      void getRecognizer().catch(() => void 0);
      void ensureVadModel().catch(() => void 0);
      if (senseVoice()) void getSenseWorker().catch(() => void 0);
    },
    // 批 E：SenseVoice 预热前置 enterMode——返回 Promise 让 /toggle on=true await，
    // 内部 5s 上限防止慢模型下载 hang 住 enterMode（失败/超时静默降级走 finalize 时 race）。
    warmupSense: async () => {
      if (!senseVoice()) return;
      let warmupTimer = null;
      await Promise.race([
        getSenseWorker().then(() => void 0).catch(() => void 0),
        new Promise((resolve) => {
          warmupTimer = setTimeout(resolve, 5e3);
        })
      ]).finally(() => {
        if (warmupTimer) clearTimeout(warmupTimer);
      });
    },
    // 批 A：仅清缓存键——不 dispose recognizer/senseWorker，避免破坏 I1（in-flight
    // finalize 拿到的旧 recognizer 引用被 free 会丢句）。让现有 fingerprint-gated 路径
    // （getSenseWorker:396-401）下次自然触发重建。
    markStale: () => {
      senseWorkerLangKey = "";
      senseWorkerFailAt = 0;
    },
    modelStatus: () => {
      const asrFiles = MODEL_FILES.map((n) => ({
        name: n.file,
        exists: (() => {
          try {
            return statSync(join2(repoDir, n.file)).isFile();
          } catch {
            return false;
          }
        })(),
        size: (() => {
          try {
            return statSync(join2(repoDir, n.file)).size;
          } catch {
            return 0;
          }
        })()
      }));
      const vadSize = (() => {
        try {
          return statSync(join2(vadDir, VAD_FILES[0].file)).size;
        } catch {
          return 0;
        }
      })();
      const senseSize = (() => {
        try {
          return statSync(join2(senseDir, SENSE_FILES[0].file)).size;
        } catch {
          return 0;
        }
      })();
      const senseAllExist = SENSE_FILES.every((f) => {
        try {
          const st = statSync(join2(senseDir, f.file));
          return st.isFile() && st.size > 0;
        } catch {
          return false;
        }
      });
      return {
        // ready 语义 = 文件可用（exists），而非进程内是否已实例化——
        // 重启后文件齐全却显示「未下载」会误导用户（体验修复）。
        asr: {
          repo: MODEL_REPO,
          ready: asrFiles.every((f) => f.exists),
          files: asrFiles,
          failLatchMs: Math.max(0, asrFailAt - Date.now())
        },
        vad: {
          repo: VAD_REPO,
          ready: vadSize > 0,
          size: vadSize,
          failLatchMs: Math.max(0, vadFailAt - Date.now())
        },
        sense: {
          repo: SENSE_REPO,
          ready: senseAllExist,
          size: senseSize,
          failLatchMs: Math.max(0, Math.max(senseFailAt, senseWorkerFailAt) - Date.now()),
          enabled: senseVoice()
        },
        progress: lastProgress
      };
    },
    retryModel: async (kind) => {
      if (kind === "vad") {
        vadFailAt = 0;
        return !!await ensureVadModel();
      }
      if (kind === "sense") {
        if (!senseVoice()) return false;
        senseFailAt = 0;
        senseWorkerFailAt = 0;
        return !!await ensureSenseModel();
      }
      if (modelsReady) return true;
      asrFailAt = 0;
      return await ensureModels();
    }
  };
}
var respondJson = (res, status, payload) => {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
};
function handleAsrRequest(asr, activeSessionId, req, res) {
  const chunks = [];
  let received = 0;
  let tooLarge = false;
  req.on("error", () => {
    if (!res.writableEnded && !res.destroyed) res.destroy();
  });
  req.on("data", (c) => {
    if (tooLarge) return;
    received += c.length;
    if (received > MAX_ASR_BYTES) {
      tooLarge = true;
      req.pause?.();
      respondJson(res, 413, { code: "payload_too_large", error: "pcm payload too large" });
      req.resume?.();
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (tooLarge) return;
    let url;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      respondJson(res, 400, { code: "bad_request", error: "invalid url" });
      return;
    }
    const sessionId = url.searchParams.get("sessionId") ?? "";
    const final = url.searchParams.get("final") === "1";
    const reset = url.searchParams.get("reset") === "1";
    const epochParam = url.searchParams.get("epoch");
    const epochN = Number(epochParam);
    const epochOK = epochParam === null || Number.isFinite(epochN) && epochN >= 0 && Number.isInteger(epochN);
    const offsetParam = url.searchParams.get("offset");
    const offsetOK = offsetParam === null || Number.isFinite(Number(offsetParam)) && Number(offsetParam) >= 0 && Number(offsetParam) <= MAX_ASR_BYTES / 4;
    if (!offsetOK) {
      respondJson(res, 400, { code: "bad_request", error: "invalid offset" });
      return;
    }
    if (!epochOK) {
      respondJson(res, 400, { code: "bad_request", error: "invalid epoch" });
      return;
    }
    const epoch = epochParam === null ? 0 : Math.floor(epochN);
    const offset = offsetParam === null ? 0 : Math.floor(Number(offsetParam));
    if (!sessionId || sessionId !== activeSessionId) {
      respondJson(res, 403, { code: "unknown_session", error: "not the active voice session" });
      return;
    }
    if (reset) {
      asr.reset(sessionId);
      respondJson(res, 200, { ok: true });
      return;
    }
    const raw = Buffer.concat(chunks);
    const samples = raw.length === 0 ? final ? new Float32Array(0) : null : pcmToSamples(raw);
    if (!samples) {
      respondJson(res, 400, { code: "bad_request", error: "invalid pcm payload" });
      return;
    }
    if (url.searchParams.get("vadOnly") === "1") {
      void asr.detect(sessionId, samples).then((out) => {
        respondJson(res, 200, { isSpeech: out.isSpeech });
      }).catch((e) => {
        console.warn(`[dsh-voice-mode] asr detect failed: ${redactSecrets(e)}`);
        respondJson(res, 500, { code: "internal", error: "internal error" });
      });
      return;
    }
    void asr.feed(sessionId, samples, final, offset, epoch, url.searchParams.get("manual") === "1").then((out) => {
      if (out.loading) {
        respondJson(res, 202, { loading: true });
        return;
      }
      const body = { text: out.text };
      if (out.endpoint) body.endpoint = true;
      if (out.isSpeech !== void 0) body.isSpeech = out.isSpeech;
      if (out.preview !== void 0) body.preview = out.preview;
      respondJson(res, 200, body);
    }).catch((e) => {
      console.warn(`[dsh-voice-mode] asr decode failed: ${redactSecrets(e)}`);
      respondJson(res, 500, { code: "internal", error: "internal error" });
    });
  });
}

// src/spoken-language.ts
var SPEECH_LANGUAGE_DEFAULT = "auto";
var PROGRESS_TEMPLATES = {
  hinglish: { start: "Ek second, {tool} kar raha hoon.", still: "Abhi bhi {tool} chal raha hai, thoda ruko." },
  en: { start: "One moment, running {tool}.", still: "Still working on {tool}." }
};
var ATTENTION_TEMPLATES = {
  hinglish: {
    approval: "Screen pe approval chahiye: {tool}.",
    question: "Screen pe ek sawaal hai, jawab wahin dijiye.",
    anyTool: "ek kaam"
  },
  en: {
    approval: "Approval needed on screen: {tool}.",
    question: "There is a question on screen, please answer it there.",
    anyTool: "a tool"
  }
};
var HINGLISH_WORDS = /* @__PURE__ */ new Set([
  "hai",
  "hain",
  "haan",
  "nahi",
  "nahin",
  "nai",
  "kya",
  "kyun",
  "kyon",
  "kaise",
  "kaisa",
  "kitna",
  "kitne",
  "kitni",
  "kahan",
  "kab",
  "kaun",
  "mujhe",
  "mera",
  "meri",
  "mere",
  "tum",
  "tumhara",
  "aap",
  "aapka",
  "apna",
  "humko",
  "hamara",
  "karo",
  "karna",
  "karde",
  "kardo",
  "kar",
  "raha",
  "rahi",
  "rahe",
  "hoon",
  "hun",
  "tha",
  "thi",
  "gaya",
  "gayi",
  "chahiye",
  "batao",
  "bata",
  "bolo",
  "dekho",
  "dekh",
  "suno",
  "abhi",
  "jaldi",
  "thoda",
  "bahut",
  "bohot",
  "accha",
  "acha",
  "achha",
  "theek",
  "thik",
  "bhai",
  "yaar",
  "matlab",
  "kuch",
  "sab",
  "wala",
  "wali",
  "aur",
  "lekin",
  "phir",
  "bhi",
  "kal",
  "aaj",
  "kaam",
  "paisa",
  "paise",
  "chalo",
  "chal",
  "ruko",
  "haanji",
  "ji",
  "woh",
  "kijiye",
  "dijiye"
]);
function detectSpokenLang(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  if (/[\u0900-\u097F]/.test(text)) return "hinglish";
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length === 0) return null;
  let hits = 0;
  for (const w of words) if (HINGLISH_WORDS.has(w)) hits++;
  return hits >= 2 || hits === 1 && words.length <= 4 ? "hinglish" : "en";
}
var SessionLanguageTracker = class {
  last = /* @__PURE__ */ new Map();
  max;
  constructor(max = 64) {
    this.max = max;
  }
  /** Feed a FINAL transcript; empty / undecidable text keeps the previous value. */
  observeFinal(sessionId, text) {
    const lang = detectSpokenLang(text);
    if (!sessionId || !lang) return;
    this.last.delete(sessionId);
    this.last.set(sessionId, lang);
    if (this.last.size > this.max) {
      const oldest = this.last.keys().next().value;
      if (oldest !== void 0) this.last.delete(oldest);
    }
  }
  get(sessionId) {
    return this.last.get(sessionId);
  }
};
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
function resolveSpokenLang(setting, detected, chineseVoice = false) {
  if (setting === "en" || setting === "hinglish") return setting;
  const lang = detected ?? "hinglish";
  return lang === "hinglish" && chineseVoice ? "en" : lang;
}
function pickTemplate(configured, shipped, chosen) {
  if (typeof configured === "string" && configured.trim() && !shipped.includes(configured)) return configured;
  return chosen;
}
function mayaSettingsView(progress, attention, remoteAsrOn) {
  const on = (e) => e === true || (e ?? "auto") === "auto" && remoteAsrOn;
  if (!on(progress?.enabled) && !on(attention?.enabled)) return {};
  return { maya: { speechLanguage: progress?.language ?? SPEECH_LANGUAGE_DEFAULT, spokenLinesActive: true } };
}

// src/progress-speech.ts
var PROGRESS_DEFAULTS = {
  enabled: "auto",
  language: "auto",
  startTemplate: PROGRESS_TEMPLATES.hinglish.start,
  stillTemplate: PROGRESS_TEMPLATES.hinglish.still,
  stillAfterMs: 2e4,
  minGapMs: 6e3,
  maxPerTurn: 6,
  silentTools: ["read", "grep", "glob", "list_dir", "ls", "todo", "think", "memory", "view"],
  labels: {},
  useTalker: false
};
function spokenToolLabel(name2, labels = {}) {
  const lower = name2.toLowerCase();
  for (const [needle, label] of Object.entries(labels)) {
    if (needle && lower.includes(needle.toLowerCase())) return label;
  }
  const words = name2.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).map((w) => w.toLowerCase()).filter((w) => w && !["mcp", "tool", "tools", "api", "v1", "v2"].includes(w));
  return (words.slice(0, 4).join(" ") || "kaam").trim();
}
var ProgressSpeaker = class {
  sessions = /* @__PURE__ */ new Map();
  sink;
  config;
  now;
  // Plain fields (no TS parameter properties): some tests load src/ through Node's strip-only TypeScript mode.
  autoOn;
  language;
  constructor(sink, config, now = Date.now, autoOn = () => false, language) {
    this.sink = sink;
    this.config = config;
    this.now = now;
    this.autoOn = autoOn;
    this.language = language;
  }
  /** P0-4: start/still lines in the session's language; explicit user templates win. */
  templates(sessionId, c) {
    const lang = this.language ? this.language(sessionId) : c.language === "en" ? "en" : "hinglish";
    const set = PROGRESS_TEMPLATES[lang];
    return {
      start: pickTemplate(c.startTemplate, Object.values(PROGRESS_TEMPLATES).map((x) => x.start), set.start),
      still: pickTemplate(c.stillTemplate, Object.values(PROGRESS_TEMPLATES).map((x) => x.still), set.still)
    };
  }
  cfg() {
    return { ...PROGRESS_DEFAULTS, ...this.config() ?? {} };
  }
  state(sessionId) {
    let s = this.sessions.get(sessionId);
    if (!s) {
      s = { lastAt: Number.NEGATIVE_INFINITY, count: 0, stepTools: /* @__PURE__ */ new Set(), still: null, stepGen: 0, stepSpoke: false };
      this.sessions.set(sessionId, s);
    }
    return s;
  }
  clearStill(s) {
    if (s.still) {
      clearTimeout(s.still);
      s.still = null;
    }
  }
  /** A new model step started for this session (the previous tool, if any, has returned). */
  onStepStart(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    this.clearStill(s);
    s.stepTools.clear();
    s.stepGen += 1;
    s.stepSpoke = false;
  }
  /** The model produced spoken text in the current step. */
  onText(sessionId) {
    const s = this.sessions.get(sessionId);
    if (s) s.stepSpoke = true;
    else this.state(sessionId).stepSpoke = true;
  }
  /** A line queued now is stale once the next step starts (the tool returned) or the turn ended. */
  staleCheck(sessionId, s) {
    const gen = s.stepGen;
    return () => this.sessions.get(sessionId) !== s || s.stepGen !== gen;
  }
  /** The model emitted a tool call (may be called repeatedly for the same call's deltas). */
  onToolCall(sessionId, toolName, canSpeak) {
    const c = this.cfg();
    const on = c.enabled === true || c.enabled === "auto" && this.autoOn();
    if (!on || !toolName) return;
    const s = this.state(sessionId);
    if (s.stepTools.has(toolName)) return;
    s.stepTools.add(toolName);
    const lower = toolName.toLowerCase();
    if (c.silentTools.some((t2) => t2 && lower.includes(t2.toLowerCase()))) return;
    const label = spokenToolLabel(toolName, c.labels);
    const tpl = this.templates(sessionId, c);
    const t = this.now();
    if (!s.stepSpoke && s.count < c.maxPerTurn && t - s.lastAt >= c.minGapMs && canSpeak()) {
      s.lastAt = t;
      s.count += 1;
      this.sink.enqueue(sessionId, tpl.start.replaceAll("{tool}", label), this.staleCheck(sessionId, s));
    }
    this.clearStill(s);
    if (c.stillAfterMs > 0) {
      s.still = setTimeout(() => {
        s.still = null;
        if (s.count < c.maxPerTurn && canSpeak()) {
          s.lastAt = this.now();
          s.count += 1;
          this.sink.enqueue(sessionId, tpl.still.replaceAll("{tool}", label), this.staleCheck(sessionId, s));
        }
      }, c.stillAfterMs);
      s.still.unref?.();
    }
  }
  /** C3: take one line from this turn's budget (minGapMs / maxPerTurn) for a talker progress line. */
  reserve(sessionId) {
    const c = this.cfg();
    const s = this.state(sessionId);
    const t = this.now();
    if (s.count >= c.maxPerTurn || t - s.lastAt < c.minGapMs) return false;
    s.lastAt = t;
    s.count += 1;
    return true;
  }
  /** P0-2: the agent is waiting on the user (approval/question on screen): drop the pending "still working" line. */
  pauseStill(sessionId) {
    const s = this.sessions.get(sessionId);
    if (s) this.clearStill(s);
  }
  /** The turn finished (or errored): stop timers and reset the per-turn budget. */
  onTurnEnd(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    this.clearStill(s);
    this.sessions.delete(sessionId);
  }
  /** Barge-in / reset: same as turn end. */
  cancel(sessionId) {
    this.onTurnEnd(sessionId);
  }
  dispose() {
    for (const s of this.sessions.values()) this.clearStill(s);
    this.sessions.clear();
  }
};

// src/attention-speech.ts
var ATTENTION_DEFAULTS = {
  enabled: "auto",
  approvalTemplate: ATTENTION_TEMPLATES.hinglish.approval,
  questionTemplate: ATTENTION_TEMPLATES.hinglish.question,
  questionTools: ["ask_user_question", "ask_user"]
};
var AttentionAnnouncer = class {
  sink;
  progress;
  config;
  active;
  /** P0-4: template language for a session (progressSpeech.language, resolved by the host). */
  language;
  /** approval ids already announced, per session (an `approval/asked` is announced exactly once). */
  announced = /* @__PURE__ */ new Map();
  /** question tool already announced in the current step, per session (tool-call deltas repeat). */
  askedThisStep = /* @__PURE__ */ new Set();
  constructor(sink, progress, config, autoOn, language = () => "hinglish") {
    this.language = language;
    this.sink = sink;
    this.progress = progress;
    this.config = config;
    this.active = () => {
      const e = this.cfg().enabled;
      return e === true || e === "auto" && autoOn();
    };
  }
  cfg() {
    return { ...ATTENTION_DEFAULTS, ...this.config() ?? {} };
  }
  /** P0-4: lines in the session's language; explicit user templates win over the shipped ones. */
  lines(sessionId) {
    const c = this.cfg();
    const set = ATTENTION_TEMPLATES[this.language(sessionId)];
    const all = Object.values(ATTENTION_TEMPLATES);
    return {
      approval: pickTemplate(c.approvalTemplate, all.map((x) => x.approval), set.approval),
      question: pickTemplate(c.questionTemplate, all.map((x) => x.question), set.question),
      anyTool: set.anyTool
    };
  }
  /** Durable session event of the active voice session. Announces `approval/asked`; never decides. */
  onSessionEvent(sessionId, event, canSpeak) {
    if (event.type !== "approval/asked" || !this.active()) return;
    const d = event.data ?? {};
    const id = typeof d.id === "string" ? d.id : "";
    let seen = this.announced.get(sessionId);
    if (!seen) {
      seen = /* @__PURE__ */ new Set();
      this.announced.set(sessionId, seen);
    }
    if (id && seen.has(id)) return;
    if (id) seen.add(id);
    this.progress.pauseStill(sessionId);
    if (!canSpeak()) return;
    const l = this.lines(sessionId);
    const tool = typeof d.toolName === "string" && d.toolName ? spokenToolLabel(d.toolName) : l.anyTool;
    this.sink.enqueue(sessionId, l.approval.replaceAll("{tool}", tool));
  }
  /** Tool call seen on the tapped stream. Returns true when it was a question tool (caller skips progress). */
  onToolCall(sessionId, toolName, canSpeak) {
    if (!this.active() || !toolName) return false;
    const lower = toolName.toLowerCase();
    if (!this.cfg().questionTools.some((q) => q && lower.includes(q.toLowerCase()))) return false;
    if (this.askedThisStep.has(sessionId)) return true;
    this.askedThisStep.add(sessionId);
    this.progress.pauseStill(sessionId);
    if (canSpeak()) this.sink.enqueue(sessionId, this.lines(sessionId).question);
    return true;
  }
  onStepStart(sessionId) {
    this.askedThisStep.delete(sessionId);
  }
  onTurnEnd(sessionId) {
    this.askedThisStep.delete(sessionId);
    this.announced.delete(sessionId);
  }
};
function combineNarrators(attention, progress) {
  return {
    onStepStart(sessionId) {
      attention.onStepStart(sessionId);
      progress.onStepStart(sessionId);
    },
    onToolCall(sessionId, toolName, canSpeak) {
      if (attention.onToolCall(sessionId, toolName, canSpeak)) return;
      progress.onToolCall(sessionId, toolName, canSpeak);
    }
  };
}

// src/spoken-style.ts
var SPOKEN_STYLE_DEFAULTS = { enabled: "auto", hindiScript: "roman" };
var SCRIPT_LINE = {
  roman: 'Write Hindi words in Roman (Latin) script, never in Devanagari, because the voice reads Roman text: write "theek hai, main check karta hoon", not "\u0920\u0940\u0915 \u0939\u0948". ',
  devanagari: 'Write Hindi words in Devanagari script (for example "\u0920\u0940\u0915 \u0939\u0948") and keep English words and names in Latin script. '
};
function spokenStyleText(hindiScript = "roman") {
  return "[Spoken style] Reply in the language the user speaks: English for English, Hinglish for Hindi or Hinglish; do not switch language on your own. " + (SCRIPT_LINE[hindiScript] ?? SCRIPT_LINE.roman) + 'Keep numbers, percentages, dates, times and amounts as digits in your text (for example "51%", "19 December 2026", "1:22 AM", "\u20B92,50,000"): the voice turns them into spoken words, so never spell them out yourself and never mix digits with number words. Never read out code, commands, file paths, URLs, JSON or tables: say in one or two sentences what they mean and that the details are on screen.';
}
function spokenStyleActive(cfg, remoteAsrOn) {
  const e = cfg?.enabled ?? SPOKEN_STYLE_DEFAULTS.enabled;
  return e === true || e === "auto" && remoteAsrOn;
}
function withSpokenStyle(base, cfg, remoteAsrOn) {
  if (!spokenStyleActive(cfg, remoteAsrOn)) return base;
  return `${base}

${spokenStyleText(cfg?.hindiScript ?? SPOKEN_STYLE_DEFAULTS.hindiScript)}`;
}

// src/asr-presets.ts
var SUB_ID_WORDS = [
  [null, "\u090F\u0915"],
  ["two", "\u0926\u094B"],
  ["three", "\u0924\u0940\u0928"],
  ["four", "\u091A\u093E\u0930"],
  ["five", "\u092A\u093E\u0902\u091A"],
  ["six", "\u091B\u0939"],
  ["seven", "\u0938\u093E\u0924"]
];
var SUB_ID_RULES = SUB_ID_WORDS.map(([en2, hi], i) => ({
  from: [`s ${i + 1}`, ...en2 ? [`s ${en2}`] : [], `s ${hi}`, `\u090F\u0938 ${i + 1}`],
  to: `s${i + 1}`
}));
var ASR_REPLACEMENT_PRESETS = {
  "team-zappian": [
    { from: ["zapian", "zappion", "zapien", "zappien", "zap ian", "zappy an", "sapian", "jappian"], to: "Zappian" },
    { from: ["click go", "clik go", "klick go", "click ko", "clicko"], to: "ClickGo" },
    { from: ["zp to trk", "zp 2 trk", "zp to track", "zp2 track", "zp two track", "zed p to track", "zee p to track"], to: "zp2trk" },
    { from: ["split wise", "splitvise", "split vise", "split rise"], to: "Splitwise" },
    { from: ["live kit", "live kid", "lifekit", "life kit"], to: "LiveKit" },
    { from: ["kwen", "quen", "qwin", "kuen", "q wen"], to: "Qwen" },
    { from: ["maaya", "mayaa", "maia"], to: "Maya" },
    // Observed Maya mishearings.
    { from: ["paper lead", "pay per leed", "pe per lead"], to: "pay per lead" },
    { from: ["paper leads"], to: "pay per leads" },
    { from: ["paper call", "pe per call"], to: "pay per call" },
    { from: ["paper calls"], to: "pay per calls" },
    // B1 (scripts/eval-asr.mjs on test/fixtures/hinglish, 2026-12-19): misses seen in Maya Transcribe output.
    { from: ["cligo", "cliggo", "clickto"], to: "ClickGo" },
    { from: ["zp to"], to: "zp2trk" },
    { from: ["post back", "post bag"], to: "postback" },
    { from: ["post backs", "post bags"], to: "postbacks" },
    { from: ["\u092F\u0942\u0906\u0930 l", "\u092F\u0942 rl"], to: "URL" },
    ...SUB_ID_RULES
  ]
};
var key = (s) => s.replace(/\s+/g, "").toLowerCase();
function mergeAsrReplacementPresets(user, presetNames) {
  const names = [...new Set((presetNames ?? []).map((n) => String(n).trim()).filter(Boolean))];
  if (names.length === 0) return { rules: user, userCount: user.length, unknown: [], dropped: 0 };
  const userKeys = new Set(user.flatMap((r) => r.from.map(key)));
  const merged = [...user];
  const unknown = [];
  let dropped = 0;
  for (const name2 of names) {
    const preset = Object.hasOwn(ASR_REPLACEMENT_PRESETS, name2) ? ASR_REPLACEMENT_PRESETS[name2] : void 0;
    if (!preset) {
      unknown.push(name2);
      continue;
    }
    for (const rule of preset) {
      const from = rule.from.filter((f) => !userKeys.has(key(f)));
      if (from.length === 0) continue;
      const candidate = [...merged, { from, to: rule.to }];
      if (replacementsPayloadBytes(candidate) > REPLACEMENTS_MAX_PAYLOAD_BYTES) {
        dropped++;
        continue;
      }
      merged.push({ from, to: rule.to });
      for (const f of from) userKeys.add(key(f));
    }
  }
  return { rules: merged, userCount: user.length, unknown, dropped };
}

// src/talker.ts
var TALKER_DEFAULTS = {
  baseUrl: "",
  model: "",
  apiKey: "",
  maxTokens: 60,
  timeoutMs: 2500,
  reasoningOff: true
};
function cleanSpoken(text) {
  let t = String(text ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/[*_`#>]/g, "").trim();
  t = t.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? "";
  t = t.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (t.length > 240) t = t.slice(0, 240).replace(/\s+\S*$/, "") + ".";
  return t;
}
function createTalker(config, ctx, fetchImpl = fetch) {
  return async (system, user, opts = {}) => {
    const c = { ...TALKER_DEFAULTS, ...config() ?? {} };
    if (opts.signal?.aborted) return null;
    const base = c.baseUrl.trim().replace(/\/+$/, "");
    if (opts.requireBaseUrl && !base) return null;
    const maxTokens = opts.maxTokens ?? c.maxTokens;
    const timeoutMs = Math.min(c.timeoutMs, opts.timeoutMs ?? c.timeoutMs);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error("talker timeout")), Math.max(100, timeoutMs));
    timer.unref?.();
    const onAbort = () => ac.abort(new Error("talker aborted"));
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    const safeUser = redactSecrets(user);
    try {
      let out = "";
      if (base) {
        const headers = { "content-type": "application/json" };
        if (c.apiKey) headers.authorization = `Bearer ${c.apiKey}`;
        const body = {
          messages: [
            { role: "system", content: system },
            { role: "user", content: safeUser }
          ],
          max_tokens: maxTokens,
          temperature: opts.temperature ?? 0.3,
          stream: false
        };
        if (c.model) body.model = c.model;
        if (c.reasoningOff) body.reasoning_effort = "off";
        if (opts.json) body.response_format = { type: "json_object" };
        const r = await fetchImpl(`${base}/chat/completions`, { method: "POST", headers, body: JSON.stringify(body), signal: ac.signal, redirect: "error" });
        if (!r.ok) return null;
        const j = await r.json();
        const content = j?.choices?.[0]?.message?.content;
        out = typeof content === "string" ? content : "";
      } else {
        const llm = ctx?.get?.("llm");
        const sel = ctx?.get?.("agentDefaultModel")?.currentSelection?.();
        if (!llm || typeof llm.stream !== "function" || !sel?.provider || !sel?.model) return null;
        for await (const chunk of llm.stream({
          provider: sel.provider,
          model: sel.model,
          system,
          maxTokens,
          signal: ac.signal,
          messages: [{ role: "user", content: [{ type: "text", text: safeUser }] }]
        })) {
          if (chunk && chunk.type === "text-delta" && typeof chunk.text === "string") out += chunk.text;
          if (out.length > 1e3) break;
        }
      }
      if (opts.raw) return out.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() || null;
      const spoken = cleanSpoken(out);
      return spoken || null;
    } catch (e) {
      if (!opts.signal?.aborted) console.warn(`[dsh-voice-mode] talker failed: ${redactSecrets(e)}`);
      return null;
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
    }
  };
}
function talkOrFallback(talk, system, user, fallback, timeoutMs) {
  if (!talk) return Promise.resolve(fallback);
  return new Promise((resolve) => {
    let done = false;
    const finish = (text) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(text && text.trim() ? text.trim() : fallback);
    };
    const timer = setTimeout(() => finish(null), Math.max(100, timeoutMs));
    timer.unref?.();
    talk(system, user).then(finish, () => finish(null));
  });
}

// src/status-speech.ts
var STATUS_DEFAULTS = {
  // Off by default: status questions go to the agent like every other utterance.
  enabled: false,
  phrases: [
    "status",
    "progress",
    "kya hua",
    "kya huwa",
    "kitna hua",
    "kitna huwa",
    "kitna hogaya",
    "kitna ho gaya",
    "kahan tak",
    "kaha tak",
    "kahan pahuncha",
    "kya chal raha",
    "kya kar rahe",
    "kya kar raha",
    "kitni der",
    "kitna time",
    "kitna samay",
    "ho gaya kya",
    "hua kya",
    "what are you doing",
    "what's happening",
    "whats happening",
    "what is happening",
    "how long",
    "how much longer",
    "are you done",
    "done yet",
    "where are you",
    "how far",
    "how's it going",
    "hows it going",
    "how is it going",
    "\u0915\u094D\u092F\u093E \u0939\u0941\u0906",
    "\u0915\u093F\u0924\u0928\u093E \u0939\u0941\u0906",
    "\u0915\u0939\u093E\u0902 \u0924\u0915",
    "\u0915\u0939\u093E\u0901 \u0924\u0915",
    "\u0915\u094D\u092F\u093E \u091A\u0932 \u0930\u0939\u093E",
    "\u0915\u093F\u0924\u0928\u0940 \u0926\u0947\u0930",
    "\u0938\u094D\u091F\u0947\u091F\u0938"
  ],
  fillers: [
    "hai",
    "he",
    "hain",
    "h",
    "kya",
    "bhai",
    "yaar",
    "abhi",
    "ab",
    "tak",
    "ka",
    "ki",
    "ke",
    "ko",
    "batao",
    "bata",
    "bolo",
    "pahuncha",
    "pahunche",
    "pahunchi",
    "pohcha",
    "pohche",
    "aur",
    "lagega",
    "lagegi",
    "hua",
    "raha",
    "rahe",
    "ho",
    "gaya",
    "the",
    "so",
    "far",
    "is",
    "it",
    "what",
    "whats",
    "now",
    "right",
    "current",
    "please",
    "ok",
    "okay",
    "hey",
    "and",
    "still",
    "with",
    "that",
    "this",
    "will",
    "take",
    "going",
    "on",
    "there",
    "check",
    "any",
    "yet",
    "maya",
    "\u0939\u0948",
    "\u092D\u093E\u0908",
    "\u0905\u092D\u0940",
    "\u0924\u0915",
    "\u0915\u093E",
    "\u0915\u0940",
    "\u092C\u0924\u093E\u0913",
    "\u092A\u0939\u0941\u0902\u091A\u093E",
    "\u092A\u0939\u0941\u0901\u091A\u093E",
    "\u0930\u0939\u093E",
    "\u0939\u0941\u0906"
  ],
  maxWords: 7,
  language: "auto",
  hinglish: {
    busy: "Abhi {tool} chal raha hai. {elapsed} ho gaye, {done} tool ho chuke.",
    thinking: "Abhi soch raha hoon. {elapsed} ho gaye, {done} tool ho chuke."
  },
  english: {
    busy: "Running {tool} now. {elapsed} so far, {done} tools done.",
    thinking: "Still thinking. {elapsed} so far, {done} tools done."
  },
  useTalker: false
};
var HINGLISH_MARKERS = /* @__PURE__ */ new Set([
  "hai",
  "hain",
  "kya",
  "karo",
  "kar",
  "kardo",
  "hoon",
  "hu",
  "nahi",
  "nahin",
  "mein",
  "mujhe",
  "bhai",
  "yaar",
  "abhi",
  "kitna",
  "kitni",
  "kaise",
  "kahan",
  "kaha",
  "batao",
  "chahiye",
  "hua",
  "huwa",
  "raha",
  "rahe",
  "gaya",
  "karna",
  "dekho",
  "aur",
  "bhi",
  "tum",
  "aap",
  "ko",
  "se",
  "ka",
  "ki",
  "ke",
  "wala",
  "wali",
  "theek",
  "thik",
  "haan",
  "acha",
  "accha"
]);
function normalizeUtterance(text) {
  return String(text ?? "").toLowerCase().replace(/[’`]/g, "'").replace(/[^\p{L}\p{M}\p{N}' ]+/gu, " ").replace(/'(?![a-z])/g, " ").replace(/\s+/g, " ").trim();
}
function detectSpokenLang2(text) {
  const s = String(text ?? "");
  if (/[\u0900-\u097F]/.test(s)) return "hinglish";
  const words = normalizeUtterance(s).split(" ").filter(Boolean);
  return words.some((w) => HINGLISH_MARKERS.has(w)) ? "hinglish" : "english";
}
function resolveLang(setting, text) {
  return setting === "hinglish" || setting === "english" ? setting : detectSpokenLang2(text);
}
function isStatusQuestion(text, cfg = STATUS_DEFAULTS) {
  const words = normalizeUtterance(text).split(" ").filter(Boolean);
  if (!words.length || words.length > Math.max(1, cfg.maxWords)) return false;
  const used = new Array(words.length).fill(false);
  let found = false;
  const phrases = cfg.phrases.map((p2) => normalizeUtterance(p2).split(" ").filter(Boolean)).filter((p2) => p2.length).sort((a, b) => b.length - a.length);
  for (const p2 of phrases) {
    for (let i = 0; i + p2.length <= words.length; i++) {
      if (used.slice(i, i + p2.length).some(Boolean)) continue;
      if (p2.every((w, k) => words[i + k] === w)) {
        for (let k = 0; k < p2.length; k++) used[i + k] = true;
        found = true;
      }
    }
  }
  if (!found) return false;
  const fillers = new Set(cfg.fillers.map((f) => normalizeUtterance(f)).filter(Boolean));
  return words.every((w, i) => used[i] || fillers.has(w));
}
function formatElapsed(ms, lang) {
  const total = Math.max(0, Math.round(ms / 1e3));
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (lang === "hinglish") {
    if (m === 0) return `${s} second`;
    return s ? `${m} minute ${s} second` : `${m} minute`;
  }
  const unit = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (m === 0) return unit(s, "second");
  return s ? `${unit(m, "minute")} ${unit(s, "second")}` : unit(m, "minute");
}
function fillTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (all, k) => k in vars ? String(vars[k]) : all);
}
function buildStatusAnswer(snap, now, lang, cfg = STATUS_DEFAULTS, labels = {}) {
  const t = lang === "hinglish" ? { ...STATUS_DEFAULTS.hinglish, ...cfg.hinglish } : { ...STATUS_DEFAULTS.english, ...cfg.english };
  const done = snap.tools.filter((r) => r.endedAt !== null).length;
  const vars = {
    tool: snap.current ? spokenToolLabel(snap.current.name || "tool", labels) : "",
    elapsed: formatElapsed(now - snap.startedAt, lang),
    done,
    steps: snap.steps
  };
  return fillTemplate(snap.current ? t.busy : t.thinking, vars);
}
function talkerStatusPrompt(lang) {
  return lang === "hinglish" ? "You are a voice assistant giving a progress update. Reply with ONE short spoken sentence in Hinglish (Roman script), max 25 words, no markdown, no lists. Say what has been found so far and what is running now." : "You are a voice assistant giving a progress update. Reply with ONE short spoken sentence in English, max 25 words, no markdown, no lists. Say what has been found so far and what is running now.";
}
var StatusResponder = class {
  tracker;
  config;
  autoOn;
  labels;
  sink;
  talk;
  talkTimeoutMs;
  now;
  constructor(opts) {
    this.tracker = opts.tracker;
    this.config = opts.config;
    this.autoOn = opts.autoOn;
    this.labels = opts.labels ?? (() => ({}));
    this.sink = opts.sink;
    this.talk = opts.talk;
    this.talkTimeoutMs = opts.talkTimeoutMs ?? (() => 2500);
    this.now = opts.now ?? Date.now;
  }
  cfg() {
    return { ...STATUS_DEFAULTS, ...this.config() ?? {} };
  }
  /** Effective on/off (resolves 'auto'). The client is told this flag via /config. */
  enabled() {
    const e = this.cfg().enabled;
    return e === true || e === "auto" && this.autoOn();
  }
  /**
   * Answer `text` if it is a status question about a running turn of `sessionId`.
   * Returns true when handled (the answer is spoken; the caller must NOT send the text to the agent).
   * The answer is enqueued synchronously, or (talker on) within the talker deadline.
   */
  handle(sessionId, text, canSpeak) {
    if (!this.enabled() || !sessionId || !canSpeak()) return false;
    const c = this.cfg();
    if (!isStatusQuestion(text, c)) return false;
    const snap = this.tracker.snapshot(sessionId);
    if (!snap) return false;
    const lang = resolveLang(c.language, text);
    const answer = buildStatusAnswer(snap, this.now(), lang, c, this.labels());
    if (!c.useTalker || !this.talk || !snap.lastToolResults.length) {
      this.sink.enqueue(sessionId, answer);
      return true;
    }
    const facts = `State: ${answer}
Latest tool results:
${snap.lastToolResults.join("\n---\n").slice(0, 3e3)}`;
    void talkOrFallback(this.talk, talkerStatusPrompt(lang), facts, answer, this.talkTimeoutMs()).then((line) => {
      if (canSpeak()) this.sink.enqueue(sessionId, line);
    });
    return true;
  }
};

// src/turn-tracker.ts
var MAX_RESULT_CHARS = 1500;
function textOfBlocks(blocks) {
  if (typeof blocks === "string") return blocks;
  if (!Array.isArray(blocks)) return "";
  const parts = [];
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
  }
  return parts.join(" ");
}
function readRequestContext(messages, captureResults) {
  let lastUserText = "";
  const toolResults = [];
  if (!Array.isArray(messages)) return { lastUserText, toolResults };
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || typeof m !== "object" || !Array.isArray(m.content)) {
      if (m && m.role === "user" && typeof m.content === "string" && !lastUserText) lastUserText = m.content;
      continue;
    }
    const blocks = m.content;
    const results = blocks.filter((b) => b && b.type === "tool-result");
    if (captureResults && results.length && !toolResults.length) {
      for (const r of results) {
        const t = textOfBlocks(r.content).trim();
        if (t) toolResults.push(t.slice(0, MAX_RESULT_CHARS));
      }
    }
    if (m.role === "user" && !results.length && !lastUserText) {
      lastUserText = textOfBlocks(m.content);
    }
    if (lastUserText && (toolResults.length || !captureResults)) break;
  }
  return { lastUserText, toolResults };
}
var TurnTracker = class {
  turns = /* @__PURE__ */ new Map();
  now;
  constructor(now = Date.now) {
    this.now = now;
  }
  /** A model step started for this session (first one opens the turn). */
  onStreamStart(sessionId, messages, captureResults = false) {
    const t = this.now();
    let s = this.turns.get(sessionId);
    if (!s) {
      s = { startedAt: t, steps: 0, tools: [], stepIds: /* @__PURE__ */ new Set(), lastToolResults: [], lastUserText: "" };
      this.turns.set(sessionId, s);
    }
    s.steps += 1;
    s.stepIds.clear();
    for (const tool of s.tools) if (tool.endedAt === null) tool.endedAt = t;
    if (messages !== void 0) {
      const ctx = readRequestContext(messages, captureResults);
      if (ctx.lastUserText) s.lastUserText = ctx.lastUserText;
      if (ctx.toolResults.length) s.lastToolResults = ctx.toolResults;
    }
  }
  /** A tool-call chunk (argument deltas repeat; deduplicated by call id, or by name when no id). */
  onToolCall(sessionId, id, name2) {
    const s = this.turns.get(sessionId);
    if (!s) return;
    const key2 = id || (name2 ? `name:${name2}` : "");
    if (!key2) return;
    const existing = s.tools.find((r) => r.id === key2 && r.endedAt === null);
    if (existing) {
      if (name2 && !existing.name) existing.name = name2;
      return;
    }
    if (s.stepIds.has(key2)) return;
    s.stepIds.add(key2);
    s.tools.push({ id: key2, name: name2 ?? "", startedAt: this.now(), endedAt: null });
  }
  snapshot(sessionId) {
    const s = this.turns.get(sessionId);
    if (!s) return void 0;
    const open = s.tools.filter((r) => r.endedAt === null);
    return {
      startedAt: s.startedAt,
      steps: s.steps,
      tools: s.tools.map((r) => ({ ...r })),
      current: open.length ? { ...open[open.length - 1] } : null,
      lastToolResults: [...s.lastToolResults],
      lastUserText: s.lastUserText
    };
  }
  /** The turn finished (or errored / was cancelled): forget it. */
  onTurnEnd(sessionId) {
    this.turns.delete(sessionId);
  }
  dispose() {
    this.turns.clear();
  }
};

// src/turn-summary.ts
var TURN_SUMMARY_DEFAULTS = {
  enabled: "auto",
  minDurationMs: 2e4,
  minTools: 3,
  holdMs: 2e3,
  language: "auto",
  hinglish: { tools: "Ho gaya: {tools} chale, {elapsed} laga.", noTools: "Ho gaya, {elapsed} laga." },
  english: { tools: "Done: {tools} ran in {elapsed}.", noTools: "Done after {elapsed}." },
  useTalker: false
};
function isLongTurn(snap, now, cfg) {
  const byTime = cfg.minDurationMs > 0 && now - snap.startedAt >= cfg.minDurationMs;
  const byTools = cfg.minTools > 0 && snap.tools.length >= cfg.minTools;
  return byTime || byTools;
}
function buildTurnSummary(snap, now, lang, cfg = TURN_SUMMARY_DEFAULTS) {
  const base = lang === "hinglish" ? TURN_SUMMARY_DEFAULTS.hinglish : TURN_SUMMARY_DEFAULTS.english;
  const t = { ...base, ...lang === "hinglish" ? cfg.hinglish : cfg.english };
  const n = snap.tools.length;
  return fillTemplate(n ? t.tools : t.noTools, {
    tools: `${n} ${n === 1 ? "tool" : "tools"}`,
    count: n,
    elapsed: formatElapsed(now - snap.startedAt, lang),
    steps: snap.steps
  });
}
function talkerSummaryPrompt(lang) {
  return lang === "hinglish" ? "You are a voice assistant. In ONE short spoken sentence in Hinglish (Roman script), max 20 words, no markdown, say that the task is done and the main outcome. The full answer is read right after you." : "You are a voice assistant. In ONE short spoken sentence in English, max 20 words, no markdown, say that the task is done and the main outcome. The full answer is read right after you.";
}
var TurnSummarizer = class {
  tracker;
  config;
  autoOn;
  talk;
  talkTimeoutMs;
  now;
  /** Sessions whose summary was already spoken (or decided) in the current turn. */
  spoken = /* @__PURE__ */ new Set();
  /** Sessions with a talker summary in flight → callbacks to run once it is enqueued. */
  pending = /* @__PURE__ */ new Map();
  constructor(opts) {
    this.tracker = opts.tracker;
    this.config = opts.config;
    this.autoOn = opts.autoOn;
    this.talk = opts.talk;
    this.talkTimeoutMs = opts.talkTimeoutMs ?? (() => 2500);
    this.now = opts.now ?? Date.now;
  }
  cfg() {
    return { ...TURN_SUMMARY_DEFAULTS, ...this.config() ?? {} };
  }
  enabled() {
    const e = this.cfg().enabled;
    return e === true || e === "auto" && this.autoOn();
  }
  /** Gate for one model step of `sessionId`. `enqueue` must re-check speak/mute at call time. */
  beginStep(sessionId, enqueue) {
    let state = "pass";
    let held = [];
    let holdStart = 0;
    let ended = false;
    let abortedDuringPending = false;
    const release = () => {
      const out = held;
      held = [];
      for (const s of out) enqueue(s);
    };
    const commit = () => {
      const c = this.cfg();
      const snap = this.tracker.snapshot(sessionId);
      this.spoken.add(sessionId);
      if (!snap) {
        state = "done";
        release();
        return;
      }
      const now = this.now();
      const lang = c.language === "hinglish" || c.language === "english" ? c.language : detectSpokenLang2(snap.lastUserText);
      const line = buildTurnSummary(snap, now, lang, c);
      if (!c.useTalker || !this.talk) {
        enqueue(line);
        state = "done";
        release();
        return;
      }
      state = "pending";
      const waiters = [];
      this.pending.set(sessionId, waiters);
      const facts = `Outcome: ${line}
Latest tool results:
${snap.lastToolResults.join("\n---\n").slice(0, 3e3) || "(none)"}`;
      void talkOrFallback(this.talk, talkerSummaryPrompt(lang), facts, line, this.talkTimeoutMs()).then((spokenLine) => {
        if (this.pending.get(sessionId) === waiters) this.pending.delete(sessionId);
        if (!abortedDuringPending) {
          enqueue(spokenLine);
          release();
        }
        held = [];
        state = "done";
        for (const w of waiters) w();
      });
    };
    const checkHold = () => {
      if (state === "hold" && this.now() - holdStart >= Math.max(0, this.cfg().holdMs)) commit();
    };
    return {
      sentence: (text) => {
        if (state === "pass") {
          const snap = !ended && this.enabled() && !this.spoken.has(sessionId) ? this.tracker.snapshot(sessionId) : void 0;
          if (snap && isLongTurn(snap, this.now(), this.cfg())) {
            state = "hold";
            holdStart = this.now();
            held = [text];
            checkHold();
            return;
          }
          enqueue(text);
          return;
        }
        if (state === "hold" || state === "pending") {
          held.push(text);
          if (state === "hold") checkHold();
          return;
        }
        enqueue(text);
      },
      chunk: (chunk) => {
        const toolCall = chunk.type === "tool-call-delta" || chunk.type === "finish" && chunk.reason?.kind === "tool-calls";
        if (toolCall && (state === "hold" || state === "pass")) {
          state = "done";
          release();
          return;
        }
        checkHold();
      },
      end: (aborted) => {
        ended = true;
        if (state === "hold") {
          if (aborted) {
            held = [];
            state = "done";
            return;
          }
          commit();
          return;
        }
        if (state === "pending" && aborted) abortedDuringPending = true;
      }
    };
  }
  /** Run `done` (the turn-end signal) after any talker summary of this session has been enqueued. */
  settle(sessionId, done) {
    const waiters = this.pending.get(sessionId);
    if (waiters) waiters.push(done);
    else done();
  }
  /** The turn ended: the next turn may speak its own summary. */
  onTurnEnd(sessionId) {
    this.spoken.delete(sessionId);
  }
};

// src/voice-router.ts
var VOICE_ROUTER_DEFAULTS = {
  // Off by default: every utterance goes to the agent and shows in the chat (no silent side answers).
  enabled: false,
  llm: true,
  minConfidence: 0.7,
  routeTimeoutMs: 800,
  llmMaxWords: 30,
  controlWords: {},
  contextTurns: 6,
  riskyWords: []
};
var CONTROL_WORDS = {
  stop: [
    "stop",
    "stop it",
    "stop talking",
    "ruko",
    "ruk jao",
    "ruk",
    "bas",
    "bas karo",
    "chup",
    "chup karo",
    "chup ho jao",
    "shut up",
    "be quiet",
    "enough",
    "thamo",
    "\u0930\u0941\u0915\u094B",
    "\u0930\u0941\u0915 \u091C\u093E\u0913",
    "\u092C\u0938",
    "\u092C\u0938 \u0915\u0930\u094B",
    "\u091A\u0941\u092A",
    "\u091A\u0941\u092A \u0915\u0930\u094B"
  ],
  repeat: [
    "repeat",
    "repeat that",
    "dobara",
    "dobara bolo",
    "phir se",
    "phir se bolo",
    "fir se",
    "fir se bolo",
    "firse bolo",
    "say that again",
    "say again",
    "come again",
    "kya bola",
    "kya kaha",
    "\u0926\u094B\u092C\u093E\u0930\u093E",
    "\u0926\u094B\u092C\u093E\u0930\u093E \u092C\u094B\u0932\u094B",
    "\u092B\u093F\u0930 \u0938\u0947",
    "\u092B\u093F\u0930 \u0938\u0947 \u092C\u094B\u0932\u094B"
  ],
  slower: ["slower", "slow down", "speak slowly", "speak slower", "dheere", "dheere dheere", "aaram se", "aaram se bolo", "slowly", "\u0927\u0940\u0930\u0947", "\u0927\u0940\u0930\u0947 \u0927\u0940\u0930\u0947"],
  faster: ["faster", "speed up", "speak faster", "tez", "tez bolo", "jaldi bolo", "jaldi jaldi", "\u0924\u0947\u091C\u093C", "\u0924\u0947\u091C", "\u091C\u0932\u094D\u0926\u0940 \u092C\u094B\u0932\u094B"],
  louder: ["louder", "speak up", "volume up", "zor se", "zor se bolo", "awaaz badhao", "awaz badhao", "awaaz tez karo", "\u091C\u093C\u094B\u0930 \u0938\u0947", "\u091C\u094B\u0930 \u0938\u0947", "\u0906\u0935\u093E\u091C\u093C \u092C\u0922\u093C\u093E\u0913"],
  quieter: ["quieter", "softer", "volume down", "lower the volume", "dheere bolo", "awaaz kam karo", "awaz kam karo", "halke bolo", "dheemi awaaz", "\u0927\u0940\u0930\u0947 \u092C\u094B\u0932\u094B", "\u0906\u0935\u093E\u091C\u093C \u0915\u092E \u0915\u0930\u094B"],
  "new-session": [
    "new session",
    "naya session",
    "naya session kholo",
    "naya session banao",
    "naya session shuru karo",
    "start new session",
    "start a new session",
    "open new session",
    "open a new session",
    "\u0928\u092F\u093E \u0938\u0947\u0936\u0928",
    "\u0928\u092F\u093E \u0938\u0947\u0936\u0928 \u0916\u094B\u0932\u094B"
  ]
};
var CONTROL_FILLERS = [
  "please",
  "plz",
  "maya",
  "hey",
  "ok",
  "okay",
  "thoda",
  "zara",
  "jara",
  "aur",
  "more",
  "a",
  "bit",
  "little",
  "bhai",
  "yaar",
  "karo",
  "na",
  "now",
  "abhi",
  "just",
  "ji",
  "the",
  "bolo",
  "boliye",
  "please",
  "sir",
  "can",
  "you",
  "could",
  "speak",
  "talk",
  "\u0925\u094B\u0921\u093C\u093E",
  "\u091C\u093C\u0930\u093E",
  "\u091C\u0940",
  "\u092A\u094D\u0932\u0940\u091C\u093C"
];
var EXTRA_HINGLISH = /* @__PURE__ */ new Set([
  "bolo",
  "boliye",
  "dobara",
  "phir",
  "fir",
  "firse",
  "dheere",
  "ruko",
  "ruk",
  "bas",
  "chup",
  "zor",
  "awaaz",
  "awaz",
  "tez",
  "jaldi",
  "naya",
  "thoda",
  "zara",
  "kaise",
  "kaisa",
  "kaisi",
  "theek",
  "shukriya",
  "dhanyavaad",
  "namaste",
  "suno",
  "samjha",
  "samjhao"
]);
function replyLang(text) {
  if (detectSpokenLang2(text) === "hinglish") return "hinglish";
  return normalizeUtterance(text).split(" ").some((w) => EXTRA_HINGLISH.has(w)) ? "hinglish" : "english";
}
var RISKY_WORDS = [
  "delete",
  "remove",
  "rm",
  "rmdir",
  "drop",
  "truncate",
  "wipe",
  "erase",
  "destroy",
  "purge",
  "deploy",
  "release",
  "publish",
  "push",
  "merge",
  "force",
  "send",
  "email",
  "mail",
  "post",
  "pay",
  "payment",
  "transfer",
  "refund",
  "charge",
  "purchase",
  "buy",
  "invoice",
  "kill",
  "shutdown",
  "restart",
  "reboot",
  "revoke",
  "reset",
  "format",
  "overwrite",
  "rollback",
  "migrate",
  "approve",
  "grant",
  "sudo",
  "chmod",
  "install",
  "uninstall",
  "commit",
  "execute",
  "run",
  // Hinglish
  "hata",
  "hatao",
  "mita",
  "mitao",
  "bhej",
  "bhejo",
  "bhejna",
  "bhejdo",
  "paise",
  "paisa",
  "bhugtan",
  "uda",
  "udao",
  "khatam",
  "chala",
  "chalao",
  // Devanagari
  "\u0939\u091F\u093E",
  "\u092E\u093F\u091F\u093E",
  "\u092D\u0947\u091C",
  "\u0921\u093F\u0932\u0940\u091F",
  "\u092D\u0941\u0917\u0924\u093E\u0928",
  "\u092A\u0948\u0938\u0947",
  "\u091F\u094D\u0930\u093E\u0902\u0938\u092B\u0930",
  "\u0921\u093F\u092A\u094D\u0932\u0949\u092F",
  "\u092A\u0941\u0936",
  "\u0909\u0921\u093C\u093E",
  "\u0916\u0924\u094D\u092E",
  "\u091A\u0932\u093E"
];
function isRiskyText(text, extra = []) {
  const words = normalizeUtterance(text).split(" ").filter(Boolean);
  const stems = [...RISKY_WORDS, ...extra].map((w) => normalizeUtterance(w)).filter(Boolean);
  return words.some(
    (w) => stems.some((s) => w === s || w.startsWith(s) && (s.length >= 5 || /^(?:s|es|ed|d|ing|ning|ping|ment|o|ao|do|na)$/.test(w.slice(s.length))))
  );
}
var TELL_PATTERNS = [
  // "<name> session ko bolo (ki) <msg>"
  /^(?:(?:please|maya|hey|ok)\s+)*(.{1,48}?)\s+(?:session|सेशन)\s+(?:ko|se|को|से)\s+(?:bolo|bol do|bata do|batao|kaho|keh do|kah do|message karo|बोलो|बोल दो|बताओ|बता दो|कहो|कह दो)\s*(?:ki|ke|कि|that|:|,)?\s+(.+)$/iu,
  // "tell (the) <name> session (to|that) <msg>"
  /^(?:(?:please|maya|hey|ok)\s+)*(?:tell|ask|message)\s+(?:the\s+)?(.{1,48}?)\s+session\s+(?:to\s+|that\s+|:\s*)?(.+)$/iu
];
var SWITCH_PATTERNS = [
  /^(?:(?:please|maya|hey|ok)\s+)*(?:switch|go|move|jump)\s+(?:back\s+)?to\s+(?:the\s+)?(.{1,48}?)\s+session$/iu,
  /^(?:(?:please|maya|hey|ok)\s+)*open\s+(?:the\s+)?(.{1,48}?)\s+session$/iu,
  /^(?:(?:please|maya|hey|ok)\s+)*(.{1,48}?)\s+(?:session|सेशन)\s+(?:pe|par|mein|me|पे|पर|में)\s+(?:jao|chalo|le chalo|switch karo|जाओ|चलो)$/iu,
  /^(?:(?:please|maya|hey|ok)\s+)*(.{1,48}?)\s+(?:session|सेशन)\s+(?:kholo|खोलो)$/iu
];
function lightClean(text) {
  return String(text ?? "").replace(/\s+/g, " ").replace(/^[\s"'“”‘’.,!?।]+|[\s"'“”‘’.,!?।]+$/g, "").trim();
}
function matchControl(text, extra = {}, maxWords = 6) {
  const clean3 = lightClean(text);
  const words = normalizeUtterance(clean3).split(" ").filter(Boolean);
  if (!words.length) return null;
  const lists = Object.keys(CONTROL_WORDS);
  if (words.length <= maxWords) {
    const used = new Array(words.length).fill(false);
    const found = /* @__PURE__ */ new Set();
    const phrases = [];
    for (const a of lists) {
      for (const p2 of [...CONTROL_WORDS[a], ...extra[a] ?? []]) {
        const w = normalizeUtterance(p2).split(" ").filter(Boolean);
        if (w.length) phrases.push({ action: a, words: w });
      }
    }
    phrases.sort((x, y) => y.words.length - x.words.length);
    for (const p2 of phrases) {
      for (let i = 0; i + p2.words.length <= words.length; i++) {
        if (used.slice(i, i + p2.words.length).some(Boolean)) continue;
        if (p2.words.every((w, k) => words[i + k] === w)) {
          for (let k = 0; k < p2.words.length; k++) used[i + k] = true;
          found.add(p2.action);
        }
      }
    }
    const fillers = new Set(CONTROL_FILLERS.map((f) => normalizeUtterance(f)));
    if (found.size === 1 && words.every((w, i) => used[i] || fillers.has(w))) return { action: [...found][0] };
  }
  for (const re of TELL_PATTERNS) {
    const m = re.exec(clean3);
    if (m) {
      const target = lightClean(m[1]);
      const message = lightClean(m[2]);
      if (target && message && !/^(new|naya|नया)$/i.test(target)) return { action: "tell-session", target, message };
    }
  }
  for (const re of SWITCH_PATTERNS) {
    const m = re.exec(clean3);
    if (m) {
      const target = lightClean(m[1]);
      if (target && !/^(?:a\s+)?(new|naya|नया)$/i.test(target)) return { action: "switch-session", target };
    }
  }
  return null;
}
function parseRouteJson(raw) {
  if (!raw) return null;
  let s = String(raw).trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(s);
  if (fence) s = fence[1];
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let j;
  try {
    j = JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  const o = j;
  const keys = Object.keys(o);
  if (keys.some((k) => k !== "route" && k !== "confidence")) return null;
  if (o.route !== "chat" && o.route !== "task" && o.route !== "detail") return null;
  const c = typeof o.confidence === "number" ? o.confidence : Number.NaN;
  if (!Number.isFinite(c) || c < 0 || c > 1) return null;
  return { route: o.route, confidence: c };
}
var ROUTER_SYSTEM_PROMPT = [
  "You route ONE spoken utterance for a voice assistant that sits in front of a work agent (code, files, campaigns, data).",
  'Reply with JSON only, exactly: {"route":"chat"|"task"|"detail","confidence":<0..1>}',
  "chat = greeting, thanks, small talk, how are you, a simple question about what was ALREADY said in this conversation, or a general-knowledge one-liner that needs no files, tools, data or actions.",
  "task = any request to do, check, find, open, run, change, create, fix, send, look up or analyse something; anything about files, code, data, campaigns, reports, accounts, sessions, the computer or the internet; anything that needs current or private data; any yes/no that could be an answer to the agent.",
  "detail = asks the agent to explain or expand its own work or answer in more depth.",
  "If unsure, choose task. The utterance may be English, Hindi or Hinglish."
].join("\n");
function chatSystemPrompt(lang) {
  const l = lang === "hinglish" ? "Hinglish (Roman script)" : "English";
  return [
    `You are Maya, a friendly voice assistant for a small team. Reply with ONE short spoken sentence in ${l}, max 25 words, no markdown, no lists.`,
    "Use only the conversation below. Never claim you did, checked, sent or changed anything. Never answer, approve or deny anything shown on screen.",
    "If the question needs work, files, data or tools, say briefly that the agent can do it if they ask for it."
  ].join(" ");
}
var CHAT_FALLBACK = {
  hinglish: "Maaf kijiye, abhi jawab nahi mila. Kaam ho to dobara boliye.",
  english: "Sorry, I couldn't answer that just now. Say it again as a task if you need the agent."
};
var CONTROL_LINES = {
  hinglish: {
    slower: "Theek hai, thoda dheere bolti hoon.",
    faster: "Theek hai, thoda tez bolti hoon.",
    rateUnsupported: "Maaf kijiye, is awaaz ki speed badal nahi sakti.",
    rateLimit: "Speed pehle se hi aakhri had par hai.",
    nothingToRepeat: "Abhi dohraane ke liye kuch nahi hai."
  },
  english: {
    slower: "Okay, I will speak a little slower.",
    faster: "Okay, I will speak a little faster.",
    rateUnsupported: "Sorry, this voice can't change its speed.",
    rateLimit: "The speed is already at its limit.",
    nothingToRepeat: "There is nothing to repeat yet."
  }
};
var WINDOW = 200;
var VoiceRouter = class _VoiceRouter {
  o;
  now;
  approvals = /* @__PURE__ */ new Map();
  lines = /* @__PURE__ */ new Map();
  lastSpoken = /* @__PURE__ */ new Map();
  inflight = /* @__PURE__ */ new Map();
  gen = /* @__PURE__ */ new Map();
  routerLat = [];
  talkerLat = [];
  stats = _VoiceRouter.emptyStats();
  constructor(opts) {
    this.o = opts;
    this.now = opts.now ?? Date.now;
  }
  static emptyStats() {
    return {
      total: 0,
      byRoute: { control: 0, status: 0, chat: 0, task: 0, detail: 0 },
      answeredLocally: 0,
      answeredLocallyPct: 0,
      llmCalls: 0,
      llmFallbacks: { timeoutOrError: 0, parse: 0, lowConfidence: 0, unavailable: 0 },
      riskyForcedTask: 0,
      pendingForcedTask: 0,
      chatFallbacks: 0,
      routerLatencyMs: { p50: null, p95: null, n: 0 },
      talkerLatencyMs: { p50: null, p95: null, n: 0 }
    };
  }
  cfg() {
    return { ...VOICE_ROUTER_DEFAULTS, ...this.o.config() ?? {} };
  }
  /** Effective on/off (resolves 'auto'). The client is told this flag via /config. */
  enabled() {
    const e = this.cfg().enabled;
    return e === true || e === "auto" && this.o.autoOn();
  }
  // ---- observation hooks (read-only) ----
  /** Durable session events: track pending approvals (asked → decided). Never answers them. */
  onSessionEvent(sessionId, event) {
    const id = event.data?.id;
    if (typeof id !== "string" || !id) return;
    if (event.type === "approval/asked") {
      let s = this.approvals.get(sessionId);
      if (!s) this.approvals.set(sessionId, s = /* @__PURE__ */ new Set());
      s.add(id);
    } else if (event.type === "approval/decided") {
      this.approvals.get(sessionId)?.delete(id);
    }
  }
  isPending(sessionId) {
    return (this.approvals.get(sessionId)?.size ?? 0) > 0 || this.o.pending?.(sessionId) === true;
  }
  /** Every line that goes to the TTS queue (answer sentences, progress, status, chat). */
  noteSpoken(sessionId, text) {
    const t = String(text ?? "").trim();
    if (!t) return;
    this.lastSpoken.set(sessionId, t);
    this.push(sessionId, "assistant", t);
  }
  push(sessionId, role, text) {
    let l = this.lines.get(sessionId);
    if (!l) this.lines.set(sessionId, l = []);
    const last = l[l.length - 1];
    if (last && last.role === role && role === "assistant" && last.text.length < 600) last.text = `${last.text} ${text}`;
    else l.push({ role, text: text.slice(0, 600) });
    if (l.length > 24) l.splice(0, l.length - 24);
  }
  onTurnEnd(sessionId) {
    this.approvals.delete(sessionId);
  }
  /** Barge-in / stop: abort talker calls of this session; late answers are dropped. */
  cancel(sessionId) {
    this.gen.set(sessionId, (this.gen.get(sessionId) ?? 0) + 1);
    const set = this.inflight.get(sessionId);
    if (set) {
      for (const ac of set) ac.abort();
      set.clear();
    }
  }
  /** Session left voice mode: forget everything about it. */
  forget(sessionId) {
    this.cancel(sessionId);
    this.approvals.delete(sessionId);
    this.lines.delete(sessionId);
    this.lastSpoken.delete(sessionId);
    this.inflight.delete(sessionId);
    this.gen.delete(sessionId);
  }
  dispose() {
    for (const sid of [...this.inflight.keys()]) this.cancel(sid);
    this.approvals.clear();
    this.lines.clear();
    this.lastSpoken.clear();
    this.inflight.clear();
  }
  snapshot() {
    const s = this.stats;
    const r = (v) => v === null ? null : Math.round(v);
    const lat = (a) => ({ p50: r(percentile(a, 50)), p95: r(percentile(a, 95)), n: a.length });
    return {
      ...s,
      byRoute: { ...s.byRoute },
      llmFallbacks: { ...s.llmFallbacks },
      answeredLocallyPct: s.total ? Math.round(s.answeredLocally / s.total * 1e3) / 10 : 0,
      routerLatencyMs: lat(this.routerLat),
      talkerLatencyMs: lat(this.talkerLat)
    };
  }
  resetStats() {
    this.stats = _VoiceRouter.emptyStats();
    this.routerLat.length = 0;
    this.talkerLat.length = 0;
  }
  warmedAt = Number.NEGATIVE_INFINITY;
  /**
   * Prime the router prompt on the talker server (one 1-token call, at most once a minute) so the first
   * utterance does not pay the cold prefill (measured: cold calls miss the 800 ms deadline → task).
   * Only when the router is on, `llm` is on and `talker.baseUrl` is set. Never throws, not counted in stats.
   */
  warm() {
    const c = this.cfg();
    if (!this.enabled() || !c.llm || !this.o.talk || !(this.o.llmAvailable?.() ?? false)) return;
    const t = this.now();
    if (t - this.warmedAt < 6e4) return;
    this.warmedAt = t;
    void this.o.talk(ROUTER_SYSTEM_PROMPT, 'Utterance: "hello"', { maxTokens: 1, timeoutMs: 2500, raw: true, requireBaseUrl: true, temperature: 0 }).catch(() => null);
  }
  // ---- routing ----
  track(sessionId) {
    const ac = new AbortController();
    let set = this.inflight.get(sessionId);
    if (!set) this.inflight.set(sessionId, set = /* @__PURE__ */ new Set());
    set.add(ac);
    return ac;
  }
  untrack(sessionId, ac) {
    this.inflight.get(sessionId)?.delete(ac);
  }
  finish(req, r, sent, action) {
    this.stats.total += 1;
    this.stats.byRoute[r.route] += 1;
    if (r.handled && (r.route === "control" || r.route === "status" || r.route === "chat")) this.stats.answeredLocally += 1;
    try {
      this.o.audit?.record({
        t: this.now(),
        sessionId: req.sessionId,
        heard: redactSecrets(req.text),
        sent: sent === null ? null : redactSecrets(sent),
        action,
        route: r.action ? `${r.route}:${r.action}` : r.route,
        reason: r.reason
      });
    } catch {
    }
    return r;
  }
  task(req, reason, route = "task") {
    return this.finish(req, { handled: false, route, reason }, req.text, "sent");
  }
  /**
   * Route one final transcript. Resolves after the routing decision (≤ routeTimeoutMs for the LLM);
   * a chat answer is spoken asynchronously after that. Never throws.
   */
  async route(req) {
    const text = String(req.text ?? "").trim();
    const c = this.cfg();
    if (!this.enabled() || !req.sessionId || !text) return { handled: false, route: "task", reason: "off" };
    if (text.startsWith("/")) return this.task(req, "command");
    if (this.isPending(req.sessionId)) {
      this.stats.pendingForcedTask += 1;
      return this.task(req, "pending-on-screen");
    }
    this.push(req.sessionId, "user", text);
    const lang = replyLang(text);
    const ctl = matchControl(text, c.controlWords);
    if (ctl) return this.control(req, ctl, lang);
    if (this.o.status?.(req.sessionId, text, req.canSpeak)) {
      return this.finish(req, { handled: true, route: "status" }, null, "status-answered");
    }
    const risky = isRiskyText(text, c.riskyWords) || this.safeClassify(text);
    if (risky) {
      this.stats.riskyForcedTask += 1;
      return this.task(req, "risky");
    }
    if (!c.llm || !this.o.talk || !(this.o.llmAvailable?.() ?? false)) {
      this.stats.llmFallbacks.unavailable += 1;
      return this.task(req, "no-llm");
    }
    if (normalizeUtterance(text).split(" ").length > Math.max(1, c.llmMaxWords)) return this.task(req, "long");
    const decision = await this.askRouter(req.sessionId, text, c);
    if (!decision.ok) return this.task(req, decision.reason);
    const d = decision.value;
    if (d.confidence < c.minConfidence) {
      this.stats.llmFallbacks.lowConfidence += 1;
      return this.task(req, "low-confidence");
    }
    if (d.route !== "chat") return this.task(req, "llm", d.route);
    if (this.isPending(req.sessionId)) {
      this.stats.pendingForcedTask += 1;
      return this.task(req, "pending-on-screen");
    }
    this.answerChat(req, text, lang);
    return this.finish(req, { handled: true, route: "chat" }, null, "chat-answered");
  }
  safeClassify(text) {
    try {
      return this.o.classify?.(text)?.risky === true;
    } catch {
      return true;
    }
  }
  async askRouter(sessionId, text, c) {
    const ac = this.track(sessionId);
    const t0 = this.now();
    this.stats.llmCalls += 1;
    const deadline = Math.max(100, Math.min(c.routeTimeoutMs, 2500));
    const last = [...this.lines.get(sessionId) ?? []].reverse().find((l) => l.role === "assistant")?.text ?? "";
    const user = `${last ? `Last assistant line: "${last.slice(-300)}"
` : ""}Utterance: "${text}"`;
    try {
      const raw = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          ac.abort();
          resolve(null);
        }, deadline);
        timer.unref?.();
        this.o.talk(ROUTER_SYSTEM_PROMPT, user, {
          signal: ac.signal,
          maxTokens: 24,
          timeoutMs: deadline,
          json: true,
          raw: true,
          requireBaseUrl: true,
          temperature: 0
        }).then(
          (r) => {
            clearTimeout(timer);
            resolve(r);
          },
          () => {
            clearTimeout(timer);
            resolve(null);
          }
        );
      });
      this.pushLat(this.routerLat, this.now() - t0);
      if (raw === null) {
        this.stats.llmFallbacks.timeoutOrError += 1;
        return { ok: false, reason: ac.signal.aborted ? "llm-timeout" : "llm-error" };
      }
      const parsed = parseRouteJson(raw);
      if (!parsed) {
        this.stats.llmFallbacks.parse += 1;
        return { ok: false, reason: "llm-parse" };
      }
      return { ok: true, value: parsed };
    } finally {
      this.untrack(sessionId, ac);
    }
  }
  pushLat(arr, ms) {
    arr.push(ms);
    if (arr.length > WINDOW) arr.splice(0, arr.length - WINDOW);
  }
  /** Context for the chat talker: recent lines + redacted recent tool results. */
  chatContext(sessionId, text) {
    const c = this.cfg();
    const lines = (this.lines.get(sessionId) ?? []).slice(0, -1).slice(-Math.max(0, c.contextTurns));
    const convo = lines.map((l) => `${l.role === "user" ? "User" : "Assistant"}: ${l.text}`).join("\n");
    const tools = (this.o.toolResults?.(sessionId) ?? []).map((t) => redactSecrets(t).slice(0, 600)).join("\n---\n").slice(0, 1500);
    return `${convo ? `Conversation so far:
${convo}
` : ""}${tools ? `Recent tool results (read-only):
${tools}
` : ""}User now says: ${text}`;
  }
  answerChat(req, text, lang) {
    const sid = req.sessionId;
    const myGen = this.gen.get(sid) ?? 0;
    const ac = this.track(sid);
    const t0 = this.now();
    const deadline = Math.max(100, Math.min(this.o.talkTimeoutMs?.() ?? 2500, 2500));
    const speak = (line) => {
      if ((this.gen.get(sid) ?? 0) !== myGen || ac.signal.aborted || !(req.canReply ?? req.canSpeak)()) return;
      this.o.sink.enqueue(sid, line);
    };
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      ac.abort();
      this.untrack(sid, ac);
      this.stats.chatFallbacks += 1;
      if ((this.gen.get(sid) ?? 0) === myGen && (req.canReply ?? req.canSpeak)()) this.o.sink.enqueue(sid, CHAT_FALLBACK[lang]);
    }, deadline + 50);
    timer.unref?.();
    void this.o.talk(chatSystemPrompt(lang), this.chatContext(sid, text), {
      signal: ac.signal,
      maxTokens: 60,
      timeoutMs: deadline,
      requireBaseUrl: true
    }).catch(() => null).then((line) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      this.untrack(sid, ac);
      if ((this.gen.get(sid) ?? 0) !== myGen || ac.signal.aborted) return;
      this.pushLat(this.talkerLat, this.now() - t0);
      if (!line) {
        this.stats.chatFallbacks += 1;
        speak(CHAT_FALLBACK[lang]);
        return;
      }
      speak(line);
    });
  }
  control(req, m, lang) {
    const sid = req.sessionId;
    const lines = CONTROL_LINES[lang];
    const canReply = req.canReply ?? req.canSpeak;
    const say = (t) => {
      if (canReply()) this.o.sink.enqueue(sid, t);
    };
    const done = (extra = {}) => this.finish(req, { handled: true, route: "control", action: m.action, ...extra }, null, "control");
    switch (m.action) {
      case "stop":
        this.cancel(sid);
        return done();
      case "repeat": {
        const last = this.lastSpoken.get(sid);
        if (last) {
          if (canReply()) this.o.sink.enqueue(sid, last);
        } else say(lines.nothingToRepeat);
        return done();
      }
      case "slower":
      case "faster": {
        const r = this.o.adjustRate?.(m.action === "slower" ? -1 : 1) ?? "unsupported";
        say(r === "ok" ? lines[m.action] : r === "limit" ? lines.rateLimit : lines.rateUnsupported);
        return done({ reason: r });
      }
      case "louder":
      case "quieter":
        return done();
      // client gain
      case "new-session":
        return done();
      case "switch-session":
        return done({ target: m.target });
      case "tell-session": {
        const msg = m.message ?? "";
        const risky = isRiskyText(msg, this.cfg().riskyWords) || this.safeClassify(msg);
        return done({ target: m.target, message: msg, confirm: risky || void 0, reason: risky ? "risky" : void 0 });
      }
    }
  }
};

// src/progress-talker.ts
function progressTalkerPrompt(lang) {
  const l = lang === "hinglish" ? "Hinglish (Roman script)" : "English";
  return `You narrate an agent's work to a listener. In ONE short spoken sentence in ${l} (max 20 words, no markdown, no numbers lists, no file paths), say what the agent just found in the tool result below. Do not say what it will do next. Never mention approvals.`;
}
var ProgressTalker = class {
  talk;
  enabledFn;
  sink;
  reserve;
  language;
  timeoutMs;
  sessions = /* @__PURE__ */ new Map();
  constructor(opts) {
    this.talk = opts.talk;
    this.enabledFn = opts.enabled;
    this.sink = opts.sink;
    this.reserve = opts.reserve;
    this.language = opts.language;
    this.timeoutMs = opts.timeoutMs ?? (() => 2500);
  }
  enabled() {
    return Boolean(this.talk) && this.enabledFn();
  }
  state(sessionId) {
    let s = this.sessions.get(sessionId);
    if (!s) this.sessions.set(sessionId, s = { lastKey: "", answerStarted: false, ac: null, gen: 0 });
    return s;
  }
  abort(s) {
    s.gen += 1;
    s.ac?.abort();
    s.ac = null;
  }
  /** A model step started; `toolResults` = the newest tool results of its request. */
  onStep(sessionId, toolResults, canSpeak) {
    if (!this.enabled()) return;
    const s = this.state(sessionId);
    this.abort(s);
    s.answerStarted = false;
    const key2 = toolResults.join("\0");
    if (!toolResults.length || key2 === s.lastKey) return;
    s.lastKey = key2;
    const ac = new AbortController();
    s.ac = ac;
    const gen = s.gen;
    const lang = this.language(sessionId);
    const facts = `Tool result:
${toolResults.join("\n---\n").slice(0, 2e3)}`;
    void this.talk(progressTalkerPrompt(lang), facts, { signal: ac.signal, maxTokens: 50, timeoutMs: Math.min(2500, this.timeoutMs()) }).catch(() => null).then((line) => {
      if (s.gen !== gen || ac.signal.aborted || s.answerStarted) return;
      s.ac = null;
      if (!line || !canSpeak()) return;
      if (this.sessions.get(sessionId) !== s) return;
      if (!this.reserve(sessionId)) return;
      this.sink.enqueue(sessionId, line);
    });
  }
  /** The current step streamed answer text: a pending summary would now speak after/over it → drop. */
  onText(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s || s.answerStarted) return;
    s.answerStarted = true;
    this.abort(s);
  }
  onTurnEnd(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) return;
    this.abort(s);
    this.sessions.delete(sessionId);
  }
  cancel(sessionId) {
    this.onTurnEnd(sessionId);
  }
  dispose() {
    for (const s of this.sessions.values()) this.abort(s);
    this.sessions.clear();
  }
};

// src/security.ts
var LOOPBACK_ADDRESSES = /* @__PURE__ */ new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
function isLoopbackRequest(req) {
  const addr = req.socket.remoteAddress ?? "";
  return LOOPBACK_ADDRESSES.has(addr);
}
function sameOriginRequest(req) {
  const sfs = req.headers["sec-fetch-site"];
  if (typeof sfs === "string" && sfs.toLowerCase() === "cross-site") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const xfh = req.headers["x-forwarded-host"];
    const host = (typeof xfh === "string" && xfh ? xfh.split(",")[0].trim() : "") || req.headers.host;
    if (!host) return false;
    return originHost === host;
  } catch {
    return false;
  }
}
var RateLimiter = class {
  buckets = /* @__PURE__ */ new Map();
  /** 每个 key 的窗口（回收到期键时按桶自身窗口判断；修复短窗请求误清长窗桶，2026-11-20 复核）。 */
  windows = /* @__PURE__ */ new Map();
  maxKeys;
  constructor(maxKeys = 1e4) {
    this.maxKeys = maxKeys;
  }
  /** 命中一次；返回是否允许。maxHits 次 / windowMs 毫秒。 */
  hit(key2, maxHits, windowMs) {
    const now = Date.now();
    const cutoff = now - windowMs;
    let bucket = this.buckets.get(key2);
    if (!bucket) {
      if (this.buckets.size >= this.maxKeys) this.prune(now);
      if (this.buckets.size >= this.maxKeys) return false;
      bucket = [];
      this.buckets.set(key2, bucket);
    }
    const prevWindow = this.windows.get(key2) ?? 0;
    if (windowMs > prevWindow) this.windows.set(key2, windowMs);
    while (bucket.length > 0 && bucket[0] <= cutoff) bucket.shift();
    if (bucket.length >= maxHits) return false;
    bucket.push(now);
    return true;
  }
  /** 定期清理（由调用方在低频路径触发即可）：每个桶按自身窗口判断是否全过期。 */
  prune(now = Date.now(), fallbackWindowMs = 6e4) {
    for (const [key2, bucket] of this.buckets) {
      const cutoff = now - (this.windows.get(key2) ?? fallbackWindowMs);
      while (bucket.length > 0 && bucket[0] <= cutoff) bucket.shift();
      if (bucket.length === 0) {
        this.buckets.delete(key2);
        this.windows.delete(key2);
      }
    }
  }
};

// src/ws-socket.ts
var GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
function isWsUpgrade(req) {
  const upgrade = String(req.headers.upgrade ?? "").toLowerCase();
  const key2 = req.headers["sec-websocket-key"];
  const version = req.headers["sec-websocket-version"];
  return upgrade === "websocket" && typeof key2 === "string" && /^[A-Za-z0-9+/]{22}==$/.test(key2.trim()) && version === "13";
}
async function wsAcceptKey(req) {
  if (!isWsUpgrade(req)) return null;
  const key2 = String(req.headers["sec-websocket-key"]).trim();
  const digest = await globalThis.crypto.subtle.digest("SHA-1", new TextEncoder().encode(key2 + GUID));
  return Buffer.from(digest).toString("base64");
}
function rejectUpgrade(socket, status, body) {
  const reason = { 400: "Bad Request", 403: "Forbidden", 429: "Too Many Requests", 503: "Service Unavailable" };
  try {
    socket.end(
      `HTTP/1.1 ${status} ${reason[status] ?? "Error"}\r
Connection: close\r
Cache-Control: no-store\r
Content-Type: application/json\r
Content-Length: ${Buffer.byteLength(body)}\r
\r
${body}`
    );
  } catch {
  }
  setTimeout(() => socket.destroy(), 1e3).unref?.();
}
function frame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) {
    head = Buffer.from([128 | opcode, len]);
  } else if (len < 65536) {
    head = Buffer.alloc(4);
    head[0] = 128 | opcode;
    head[1] = 126;
    head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 128 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, payload]);
}
var WsServerSocket = class _WsServerSocket {
  buf = Buffer.alloc(0);
  fragments = [];
  fragOpcode = 0;
  fragBytes = 0;
  closed = false;
  socket;
  handlers;
  maxMessage;
  constructor(socket, handlers, maxMessage) {
    this.socket = socket;
    this.handlers = handlers;
    this.maxMessage = maxMessage;
    socket.on("data", (c) => this.onData(c));
    socket.on("close", () => this.finish(1006, ""));
    socket.on("error", () => this.finish(1006, ""));
  }
  /** Complete the handshake (call once, after all checks passed). `head` = bytes already read past the request. */
  static async accept(req, socket, head, handlers, maxMessage) {
    const accept = await wsAcceptKey(req);
    if (!accept || socket.destroyed) return null;
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r
Upgrade: websocket\r
Connection: Upgrade\r
Sec-WebSocket-Accept: ${accept}\r
\r
`
    );
    const ws = new _WsServerSocket(socket, handlers, maxMessage);
    socket.setNoDelay?.(true);
    if (head && head.length > 0) ws.onData(head);
    return ws;
  }
  get isOpen() {
    return !this.closed && !this.socket.destroyed;
  }
  /** Bytes queued in the socket but not yet flushed (backpressure signal). */
  get bufferedAmount() {
    return this.socket.writableLength ?? 0;
  }
  sendText(text) {
    if (!this.isOpen) return;
    this.socket.write(frame(1, Buffer.from(text, "utf8")));
  }
  sendBinary(data) {
    if (!this.isOpen) return;
    this.socket.write(frame(2, Buffer.from(data.buffer, data.byteOffset, data.byteLength)));
  }
  close(code = 1e3, reason = "") {
    if (!this.isOpen) {
      this.finish(code, reason);
      return;
    }
    const r = Buffer.from(reason.slice(0, 120), "utf8");
    const p2 = Buffer.alloc(2 + r.length);
    p2.writeUInt16BE(code, 0);
    r.copy(p2, 2);
    try {
      this.socket.write(frame(8, p2));
      this.socket.end();
    } catch {
    }
    const s = this.socket;
    setTimeout(() => s.destroy(), 1e3).unref?.();
    this.finish(code, reason);
  }
  /** Drop the TCP connection without a close frame (dead peer). */
  terminate() {
    this.socket.destroy();
    this.finish(1006, "terminated");
  }
  finish(code, reason) {
    if (this.closed) return;
    this.closed = true;
    this.buf = Buffer.alloc(0);
    this.fragments = [];
    try {
      this.handlers.onClose(code, reason);
    } catch {
    }
  }
  fail(code) {
    this.close(code, code === 1009 ? "message too big" : "protocol error");
  }
  onData(chunk) {
    if (this.closed) return;
    this.buf = this.buf.length === 0 ? chunk : Buffer.concat([this.buf, chunk]);
    while (!this.closed) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 128) !== 0;
      const opcode = b0 & 15;
      if ((b0 & 112) !== 0) return this.fail(1002);
      const masked = (b1 & 128) !== 0;
      if (!masked) return this.fail(1002);
      let len = b1 & 127;
      let at = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        at = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.maxMessage)) return this.fail(1009);
        len = Number(big);
        at = 10;
      }
      const isControl = opcode >= 8;
      if (isControl && (len > 125 || !fin)) return this.fail(1002);
      if (!isControl && this.fragBytes + len > this.maxMessage) return this.fail(1009);
      if (this.buf.length < at + 4 + len) return;
      const mask = this.buf.subarray(at, at + 4);
      const payload = Buffer.from(this.buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(at + 4 + len);
      if (opcode === 8) {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
        this.close(code === 1005 ? 1e3 : code, "");
        return;
      }
      if (opcode === 9) {
        if (this.isOpen) this.socket.write(frame(10, payload));
        continue;
      }
      if (opcode === 10) {
        this.handlers.onText("\0pong");
        continue;
      }
      if (opcode === 0) {
        if (this.fragOpcode === 0) return this.fail(1002);
        this.fragments.push(payload);
        this.fragBytes += payload.length;
      } else if (opcode === 1 || opcode === 2) {
        if (this.fragOpcode !== 0) return this.fail(1002);
        this.fragOpcode = opcode;
        this.fragments = [payload];
        this.fragBytes = payload.length;
      } else {
        return this.fail(1002);
      }
      if (!fin) continue;
      const msg = this.fragments.length === 1 ? this.fragments[0] : Buffer.concat(this.fragments);
      const op = this.fragOpcode;
      this.fragments = [];
      this.fragOpcode = 0;
      this.fragBytes = 0;
      try {
        if (op === 1) this.handlers.onText(msg.toString("utf8"));
        else this.handlers.onBinary(msg);
      } catch {
      }
    }
  }
};

// src/ws-protocol.ts
var WS_PROTOCOL_VERSION = 1;
var WS_KIND_ASR = 1;
var WS_UP_HEADER = 12;
var WS_MAX_QUERY = 512;
var WS_MAX_MESSAGE = 2 * 1024 * 1024 + WS_UP_HEADER + WS_MAX_QUERY + 2;
var WS_DEAD_MS = 9e3;
var WS_RESUME_GRACE_MS = 5e3;
var WS_RING_MAX_EVENTS = 512;
var WS_RING_MAX_BYTES = 4 * 1024 * 1024;
var enc = new TextEncoder();
var dec = new TextDecoder();
function int16ToF32(s) {
  const out = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s[i] < 0 ? s[i] / 32768 : s[i] / 32767;
  return out;
}
function decodeUplink(bytes) {
  if (bytes.length < WS_UP_HEADER) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint8(0) !== WS_PROTOCOL_VERSION || dv.getUint8(1) !== WS_KIND_ASR) return null;
  const reqId = dv.getUint32(2, true);
  const epoch = dv.getUint32(6, true);
  const qLen = dv.getUint16(10, true);
  if (qLen > WS_MAX_QUERY || WS_UP_HEADER + qLen > bytes.length) return null;
  const query = dec.decode(bytes.subarray(WS_UP_HEADER, WS_UP_HEADER + qLen));
  let pcmAt = WS_UP_HEADER + qLen;
  if (pcmAt % 2 !== 0) pcmAt++;
  const pcmBytes = bytes.length - pcmAt;
  if (pcmBytes < 0 || pcmBytes % 2 !== 0) return null;
  const pcm = new Int16Array(pcmBytes / 2);
  for (let i = 0; i < pcm.length; i++) pcm[i] = dv.getInt16(pcmAt + i * 2, true);
  return { reqId, epoch, query, pcm };
}
var encodeEvent = (seq, event, data) => `e
${seq}
${event}
${data}`;
var encodeReply = (reqId, status, body) => `r
${reqId}
${status}
${body}`;
var encodeHello = (h) => `h
${JSON.stringify(h)}`;
var encodePong = (echo) => `p
${echo}`;
var encodeRefused = (status, body) => `x
${status}
${body}`;
function parseSseWrites(buffer) {
  const events = [];
  let rest = buffer;
  for (; ; ) {
    const end = rest.indexOf("\n\n");
    if (end < 0) {
      rest = rest.replace(/^(?::[^\n]*\n)+/, "");
      break;
    }
    const block = rest.slice(0, end);
    rest = rest.slice(end + 2);
    let event = "message";
    const data = [];
    for (const line of block.split("\n")) {
      if (line.startsWith(":") || line === "") continue;
      if (line.startsWith("event: ")) event = line.slice(7);
      else if (line.startsWith("data: ")) data.push(line.slice(6));
    }
    if (data.length > 0) events.push({ event, data: data.join("\n") });
  }
  return { events, rest };
}

// src/ws-transport-host.ts
function wsTransportOn(transport, mayaOn, hostSupportsUpgrade2) {
  if (!hostSupportsUpgrade2) return false;
  if (transport === "ws") return true;
  if (transport === "http") return false;
  return mayaOn;
}
function hostSupportsUpgrade(webServer) {
  return typeof webServer?.registerUpgrade === "function";
}
var later = (fn) => {
  setImmediate(fn);
};
var Emitter = class {
  fns = /* @__PURE__ */ new Map();
  on(ev, fn) {
    const list = this.fns.get(ev) ?? [];
    list.push(fn);
    this.fns.set(ev, list);
    return this;
  }
  once(ev, fn) {
    const wrap = (...a) => {
      this.off(ev, wrap);
      fn(...a);
    };
    return this.on(ev, wrap);
  }
  off(ev, fn) {
    const list = this.fns.get(ev);
    if (list) this.fns.set(ev, list.filter((f) => f !== fn));
    return this;
  }
  removeListener(ev, fn) {
    return this.off(ev, fn);
  }
  emit(ev, ...a) {
    const list = this.fns.get(ev);
    if (!list || list.length === 0) return false;
    for (const fn of [...list]) fn(...a);
    return true;
  }
};
var WsVoiceTransportHost = class {
  path;
  opts;
  conns = /* @__PURE__ */ new Map();
  sockets = /* @__PURE__ */ new Set();
  stats = { connects: 0, resumes: 0, resyncs: 0, replayedEvents: 0, refused: 0, deadDropped: 0, asrRequests: 0 };
  disposed = false;
  constructor(opts) {
    this.opts = opts;
    this.path = `${opts.basePath.replace(/\/+$/, "")}/ws`;
  }
  snapshot() {
    let inGrace = 0;
    for (const c of this.conns.values()) if (!c.ws) inGrace++;
    return { sockets: this.sockets.size, streams: this.conns.size, inGrace, ...this.stats };
  }
  /** The `registerUpgrade` handler (never rejects; errors close the socket). */
  async handleUpgrade(req, socket, head) {
    try {
      await this.upgrade(req, socket, head);
    } catch {
      socket.destroy();
    }
  }
  async upgrade(req, socket, head) {
    if (this.disposed || !this.opts.enabled()) {
      socket.destroy();
      return;
    }
    if (!this.opts.allowLan() && !isLoopbackRequest(req)) return this.refuse(socket, 403, "forbidden");
    if (!sameOriginRequest(req)) return this.refuse(socket, 403, "forbidden");
    if (!isWsUpgrade(req)) return this.refuse(socket, 400, "bad_request");
    if (!this.opts.allowConnect(this.opts.clientKey(req))) return this.refuse(socket, 429, "rate_limited");
    if (this.sockets.size >= (this.opts.maxSockets ?? 16)) return this.refuse(socket, 429, "too_many_sockets");
    let url;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      return this.refuse(socket, 400, "bad_request");
    }
    let tabId = url.searchParams.get("tabId");
    if (tabId !== null && tabId.length > 64) tabId = null;
    const resumeId = url.searchParams.get("resume");
    const lastRaw = url.searchParams.get("last");
    const last = lastRaw !== null && /^\d{1,15}$/.test(lastRaw) ? Number(lastRaw) : -1;
    let ws = null;
    let conn = null;
    let lastRx = Date.now();
    const deadMs = this.opts.deadMs ?? WS_DEAD_MS;
    const deadTimer = setInterval(() => {
      if (Date.now() - lastRx > deadMs && ws?.isOpen) {
        this.stats.deadDropped++;
        ws.terminate();
      }
    }, Math.max(50, Math.floor(deadMs / 3)));
    deadTimer.unref?.();
    ws = await WsServerSocket.accept(
      req,
      socket,
      head,
      {
        onText: (text) => {
          lastRx = Date.now();
          if (text.startsWith("p ") && ws) ws.sendText(encodePong(text.slice(2, 40)));
        },
        onBinary: (data) => {
          lastRx = Date.now();
          if (conn && ws) this.onAsr(conn, ws, req, data);
        },
        onClose: (code) => {
          clearInterval(deadTimer);
          if (ws) this.sockets.delete(ws);
          if (conn && ws && conn.ws === ws) this.detach(conn, code);
        }
      },
      this.opts.maxMessage ?? WS_MAX_MESSAGE
    );
    if (!ws) {
      clearInterval(deadTimer);
      return this.refuse(socket, 400, "bad_request");
    }
    this.sockets.add(ws);
    this.stats.connects++;
    if (resumeId) {
      const old = this.conns.get(resumeId);
      if (old && !old.ended && old.tabId === tabId && last >= 0) {
        if (old.ws && old.ws !== ws) {
          const prev = old.ws;
          old.ws = null;
          prev.terminate();
        }
        const covered = last >= old.seq || old.ring.length > 0 && old.ring[0].seq <= last + 1;
        if (covered) {
          if (old.graceTimer) clearTimeout(old.graceTimer);
          old.graceTimer = null;
          old.ws = ws;
          conn = old;
          const missed = old.ring.filter((e) => e.seq > last);
          ws.sendText(encodeHello({ connId: old.id, resumed: true, replayed: missed.length, lastSeq: old.seq }));
          for (const e of missed) ws.sendText(e.frame);
          this.stats.resumes++;
          this.stats.replayedEvents += missed.length;
          return;
        }
        this.stats.resyncs++;
        this.endConn(old);
      }
    }
    conn = this.openStream(ws, req, tabId);
  }
  /** Close everything (plugin unload). Streams end, which runs the normal /stream cleanup. */
  dispose() {
    this.disposed = true;
    for (const c of [...this.conns.values()]) this.endConn(c);
    for (const s of [...this.sockets]) s.close(1001, "unload");
  }
  refuse(socket, status, code) {
    this.stats.refused++;
    rejectUpgrade(socket, status, JSON.stringify({ code, error: code }));
  }
  openStream(ws, upgradeReq, tabId) {
    const handler = this.opts.streamHandler();
    if (!handler) {
      ws.close(1011, "stream unavailable");
      return null;
    }
    const conn = {
      id: globalThis.crypto.randomUUID(),
      tabId,
      ws,
      seq: 0,
      ring: [],
      ringBytes: 0,
      ended: false,
      graceTimer: null,
      req: new Emitter(),
      res: new Emitter(),
      inflight: 0
    };
    const fakeReq = Object.assign(conn.req, {
      method: "GET",
      url: `${this.opts.basePath}/stream${tabId !== null ? `?tabId=${encodeURIComponent(tabId)}` : ""}`,
      headers: upgradeReq.headers,
      socket: { remoteAddress: upgradeReq.socket?.remoteAddress }
    });
    let status = 200;
    let sseBuf = "";
    let refusedBody = "";
    const self = this;
    const fakeRes = Object.assign(conn.res, {
      statusCode: 200,
      writableEnded: false,
      destroyed: false,
      get writableLength() {
        return conn.ws?.bufferedAmount ?? 0;
      },
      setHeader() {
      },
      writeHead(code) {
        status = code;
        fakeRes.statusCode = code;
        return fakeRes;
      },
      write(chunk) {
        if (conn.ended) return false;
        if (status !== 200) {
          refusedBody += String(chunk);
          return true;
        }
        const parsed = parseSseWrites(sseBuf + String(chunk));
        sseBuf = parsed.rest;
        for (const e of parsed.events) self.emitEvent(conn, e.event, e.data);
        return true;
      },
      end(chunk) {
        if (fakeRes.writableEnded) return;
        if (chunk !== void 0 && chunk !== null) fakeRes.write(chunk);
        fakeRes.writableEnded = true;
        if (status !== 200) {
          conn.ws?.sendText(encodeRefused(status, refusedBody));
          conn.ws?.close(1008, "refused");
          self.stats.refused++;
        } else {
          conn.ws?.close(4e3, "ended");
        }
        self.endConn(conn);
      },
      destroy() {
        if (fakeRes.destroyed) return;
        fakeRes.destroyed = true;
        fakeRes.writableEnded = true;
        conn.ws?.terminate();
        self.endConn(conn);
      }
    });
    this.conns.set(conn.id, conn);
    ws.sendText(encodeHello({ connId: conn.id, resumed: false, replayed: 0, lastSeq: 0 }));
    try {
      handler(fakeReq, fakeRes);
    } catch {
      this.endConn(conn);
      ws.close(1011, "stream error");
      return null;
    }
    return conn;
  }
  emitEvent(conn, event, data) {
    conn.seq++;
    const frame2 = encodeEvent(conn.seq, event, data);
    conn.ring.push({ seq: conn.seq, frame: frame2 });
    conn.ringBytes += frame2.length;
    const maxEvents = this.opts.ringMaxEvents ?? WS_RING_MAX_EVENTS;
    const maxBytes = this.opts.ringMaxBytes ?? WS_RING_MAX_BYTES;
    while (conn.ring.length > maxEvents || conn.ringBytes > maxBytes && conn.ring.length > 1) {
      conn.ringBytes -= conn.ring.shift().frame.length;
    }
    conn.ws?.sendText(frame2);
  }
  /** Socket gone: clean close by the client ends the stream; an abnormal drop keeps it for a resume. */
  detach(conn, code) {
    conn.ws = null;
    if (conn.ended) return;
    if (code === 1e3 || code === 1001) {
      this.endConn(conn);
      return;
    }
    if (conn.graceTimer) clearTimeout(conn.graceTimer);
    conn.graceTimer = setTimeout(() => {
      conn.graceTimer = null;
      if (!conn.ws) this.endConn(conn);
    }, this.opts.graceMs ?? WS_RESUME_GRACE_MS);
    conn.graceTimer.unref?.();
  }
  /** End the attached stream: the /stream handler's req/res 'close' cleanup runs (async, like node:http). */
  endConn(conn) {
    if (conn.ended) return;
    conn.ended = true;
    if (conn.graceTimer) clearTimeout(conn.graceTimer);
    conn.graceTimer = null;
    this.conns.delete(conn.id);
    conn.ring = [];
    conn.ringBytes = 0;
    const res = conn.res;
    res.writableEnded = true;
    later(() => {
      conn.req.emit("close");
      conn.res.emit("close");
    });
  }
  onAsr(conn, ws, upgradeReq, data) {
    const up = decodeUplink(data);
    if (!up) return;
    if (up.query.length > WS_MAX_QUERY || /[\s#]/.test(up.query)) {
      ws.sendText(encodeReply(up.reqId, 400, JSON.stringify({ code: "bad_request", error: "invalid query" })));
      return;
    }
    if (conn.inflight >= (this.opts.maxInflight ?? 32)) {
      ws.sendText(encodeReply(up.reqId, 429, JSON.stringify({ code: "rate_limited", error: "too many in-flight requests" })));
      return;
    }
    const handler = this.opts.asrHandler();
    if (!handler) {
      ws.sendText(encodeReply(up.reqId, 0, ""));
      return;
    }
    this.stats.asrRequests++;
    conn.inflight++;
    let replied = false;
    let status = 200;
    let body = "";
    const reply = (st) => {
      if (replied) return;
      replied = true;
      conn.inflight--;
      const target = conn.ws ?? (ws.isOpen ? ws : null);
      target?.sendText(encodeReply(up.reqId, st, body));
    };
    const req = Object.assign(new Emitter(), {
      method: "POST",
      url: `${this.opts.basePath}/asr?${up.query}`,
      headers: upgradeReq.headers,
      socket: { remoteAddress: upgradeReq.socket?.remoteAddress },
      pause() {
      },
      resume() {
      },
      destroy() {
      }
    });
    const res = Object.assign(new Emitter(), {
      statusCode: 200,
      writableEnded: false,
      destroyed: false,
      setHeader() {
      },
      writeHead(code) {
        status = code;
        res.statusCode = code;
        return res;
      },
      write(chunk) {
        body += String(chunk);
        return true;
      },
      end(chunk) {
        if (res.writableEnded) return;
        if (chunk !== void 0 && chunk !== null) body += String(chunk);
        res.writableEnded = true;
        reply(status);
        later(() => res.emit("close"));
      },
      destroy() {
        if (res.destroyed) return;
        res.destroyed = true;
        res.writableEnded = true;
        body = "";
        reply(0);
      }
    });
    try {
      handler(req, res);
    } catch {
      body = "";
      reply(0);
      return;
    }
    if (res.writableEnded) return;
    if (up.pcm.length > 0) {
      const f = int16ToF32(up.pcm);
      req.emit("data", Buffer.from(f.buffer, f.byteOffset, f.byteLength));
    }
    req.emit("end");
  }
};

// src/mobile.ts
var MOBILE_DEFAULTS = { pushToTalk: "auto", wakeLock: "auto" };
function mobileBootPayload(cfg, mayaActive) {
  const one = (v) => v === true ? true : v === false ? false : mayaActive ? "touch" : false;
  const out = { pushToTalk: one(cfg?.pushToTalk ?? "auto"), wakeLock: one(cfg?.wakeLock ?? "auto") };
  return out.pushToTalk === false && out.wakeLock === false ? null : out;
}

// src/presets-host.ts
function readPresetEnv(ctx, allowLan) {
  let protocol = "unknown";
  try {
    const p2 = ctx.webServer?.protocol;
    if (p2 === "http:" || p2 === "https:") protocol = p2;
  } catch {
    protocol = "unknown";
  }
  let sessionLog = "unknown";
  if (typeof ctx.get === "function") {
    try {
      sessionLog = ctx.get("sessionLogDeepSeek") ? "mounted" : "absent";
    } catch {
      sessionLog = "unknown";
    }
  }
  return { protocol, sessionLog, allowLan };
}
function createPresetEnvRoute(d) {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (d.denyCrossOrigin(req, res)) return;
    if (req.method !== "GET") {
      res.setHeader("allow", "GET");
      d.respondJson(res, 405, { code: "method_not_allowed", error: "GET required" });
      return;
    }
    d.respondJson(res, 200, d.env());
  };
}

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
function matchWakeWord(partial, wakeWord) {
  const w = normalizeWake(wakeWord);
  if (!w) return false;
  const p2 = normalizeWake(partial);
  if (!p2) return false;
  if (p2.startsWith(w)) return true;
  if (w.length < 2) return false;
  const maxStart = Math.min(WAKE_LEAD_CHARS, p2.length - 1);
  for (let start = 0; start <= maxStart; start++) {
    const available = p2.length - start;
    const minLen = Math.max(1, w.length - WAKE_MAX_EDITS);
    const maxLen = Math.min(w.length + WAKE_MAX_EDITS, available);
    for (let len = minLen; len <= maxLen; len++) {
      if (len < 2 && w.length >= 2) continue;
      const window = p2.slice(start, start + len);
      if (editDistanceWithin(window, w, WAKE_MAX_EDITS) <= WAKE_MAX_EDITS) return true;
    }
  }
  return false;
}

// src/wake-asr.ts
var MAYA_WAKE_DEFAULTS = {
  enabled: false,
  engine: "asr-prefix",
  phrases: ["hey maya", "hi maya", "hello maya", "ok maya", "maya suno", "\u0939\u0947 \u092E\u093E\u092F\u093E", "\u092E\u093E\u092F\u093E \u0938\u0941\u0928\u094B"],
  windowMs: 2e3,
  maxPerMinute: 12
};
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
function matchWakePhrase(text, phrases) {
  const t = wakeKey(text);
  if (!normalizeWake(t)) return null;
  for (const p2 of phrases) {
    const phrase = String(p2 ?? "").trim();
    const key2 = wakeKey(phrase);
    if (normalizeWake(key2).length < MIN_PHRASE_LETTERS) continue;
    if (matchWakeWord(t, key2)) return phrase;
  }
  return null;
}
function resolveMayaWake(cfg, remoteAsrOn) {
  if (!cfg || cfg.enabled !== true || !remoteAsrOn) return null;
  const phrases = (Array.isArray(cfg.phrases) ? cfg.phrases : MAYA_WAKE_DEFAULTS.phrases).map((p2) => String(p2).trim()).filter((p2) => normalizeWake(wakeKey(p2)).length >= MIN_PHRASE_LETTERS);
  if (phrases.length === 0) return null;
  return {
    enabled: true,
    engine: "asr-prefix",
    // 'kws' has no Hindi model; it falls back to asr-prefix (see docs)
    phrases,
    windowMs: Math.min(WAKE_WINDOW_MAX_MS, Math.max(500, Number(cfg.windowMs) || MAYA_WAKE_DEFAULTS.windowMs)),
    maxPerMinute: Math.min(60, Math.max(1, Number(cfg.maxPerMinute) || MAYA_WAKE_DEFAULTS.maxPerMinute))
  };
}
var WakeAsrGate = class {
  hits = /* @__PURE__ */ new Map();
  busy = /* @__PURE__ */ new Set();
  /** true = this session may send a window now (and the slot is taken until `done`). */
  take(sessionId, maxPerMinute, now) {
    if (this.busy.has(sessionId)) return false;
    const list = (this.hits.get(sessionId) ?? []).filter((t) => now - t < 6e4);
    if (list.length >= maxPerMinute) {
      this.hits.set(sessionId, list);
      return false;
    }
    list.push(now);
    this.hits.set(sessionId, list);
    this.busy.add(sessionId);
    return true;
  }
  done(sessionId) {
    this.busy.delete(sessionId);
  }
  clear(sessionId) {
    this.busy.delete(sessionId);
    this.hits.delete(sessionId);
  }
};
function mayaWakeBootPayload(cfg) {
  return cfg ? { windowMs: cfg.windowMs, label: cfg.phrases[0] ?? "" } : null;
}

// src/wake-asr-route.ts
var WAKE_CHECK_PATH = "/wake-check";
function pcm16ToFloat(buf) {
  const n = Math.floor(buf.length / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
}
function createWakeCheckRoute(d) {
  const now = d.now ?? Date.now;
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (d.denyCrossOrigin(req, res)) return;
    if (req.method !== "POST") {
      res.setHeader("allow", "POST");
      d.respondJson(res, 405, { code: "method_not_allowed", error: "POST required" });
      return;
    }
    const cfg = d.config();
    const remote = d.remote();
    if (!cfg || !remote) {
      d.respondJson(res, 404, { code: "voice_disabled", error: "wake check is off" });
      return;
    }
    const sid = new URL(req.url ?? "", "http://x").searchParams.get("sessionId") ?? "";
    if (!sid || sid.length > 128) {
      d.respondJson(res, 400, { code: "bad_request", error: "sessionId required" });
      return;
    }
    if (!d.gate.take(sid, cfg.maxPerMinute, now())) {
      d.respondJson(res, 429, { code: "rate_limited", error: "rate limited" });
      return;
    }
    const maxBytes = Math.ceil(cfg.windowMs / 1e3 * 16e3) * 2 + 64;
    const chunks = [];
    let size = 0;
    let done = false;
    const finish = (status, body) => {
      if (done) return;
      done = true;
      d.gate.done(sid);
      d.respondJson(res, status, body);
    };
    req.on("data", (c) => {
      size += c.length;
      if (size > maxBytes) {
        finish(413, { code: "payload_too_large", error: "window too long" });
        req.destroy?.();
        return;
      }
      chunks.push(c);
    });
    req.on("error", () => finish(400, { code: "bad_request", error: "read error" }));
    req.on("end", () => {
      if (done) return;
      const pcm = pcm16ToFloat(Buffer.concat(chunks));
      if (pcm.length < 1600) {
        finish(200, { match: null });
        return;
      }
      const o = { ...remote, timeoutMs: Math.min(remote.timeoutMs, 5e3) };
      d.transcribe([pcm], o).then(
        (text) => finish(200, { match: matchWakePhrase(text, cfg.phrases) }),
        () => finish(502, { code: "remote_asr_unavailable", error: "remote ASR failed", match: null })
      );
    });
  };
}

// src/asr-replacements.ts
import z from "@deepseek-ai/schemastery";
var AsrReplacementSchema = z.object({
  from: z.array(z.string()).description('Spellings the recognizer produces, e.g. ["sakeena"]; case-insensitive, whitespace between Latin and CJK text ignored.'),
  to: z.string().description('The spelling you want, e.g. "Sakina".')
});
function createAsrReplacer2(rules, onHit) {
  return createAsrReplacer(rules, onHit);
}

// src/speech-normalize.ts
var SPEECH_NORMALIZE_DEFAULTS = Object.freeze({ enabled: "auto", language: "auto" });
function speechNormalizeActive(cfg, remoteAsrOn) {
  const e = cfg?.enabled ?? SPEECH_NORMALIZE_DEFAULTS.enabled;
  return e === true || e === "auto" && remoteAsrOn;
}
var CODE_ON_SCREEN = {
  hinglish: { codeLine: "Code screen pe hai.", tableLine: "Table screen pe hai." },
  en: { codeLine: "The code is on screen.", tableLine: "The table is on screen." }
};
var EN_ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen"
];
var EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
var HI_0_99 = [
  "zero",
  "ek",
  "do",
  "teen",
  "chaar",
  "paanch",
  "chhah",
  "saat",
  "aath",
  "nau",
  "das",
  "gyaarah",
  "baarah",
  "terah",
  "chaudah",
  "pandrah",
  "solah",
  "satrah",
  "athaarah",
  "unnees",
  "bees",
  "ikkees",
  "baaees",
  "teyees",
  "chaubees",
  "pachchees",
  "chhabbees",
  "sattaaees",
  "atthaaees",
  "untees",
  "tees",
  "ikattees",
  "battees",
  "taintees",
  "chauntees",
  "paintees",
  "chhattees",
  "saintees",
  "adtees",
  "untaalees",
  "chaalees",
  "iktaalees",
  "bayaalees",
  "taintaalees",
  "chavaalees",
  "paintaalees",
  "chhiyaalees",
  "saintaalees",
  "adtaalees",
  "unchaas",
  "pachaas",
  "ikyaavan",
  "baavan",
  "tirpan",
  "chauvan",
  "pachpan",
  "chhappan",
  "sattaavan",
  "atthaavan",
  "unsath",
  "saath",
  "iksath",
  "baasath",
  "tirsath",
  "chausath",
  "painsath",
  "chhiyaasath",
  "sadsath",
  "adsath",
  "unhattar",
  "sattar",
  "ikhattar",
  "bahattar",
  "tihattar",
  "chauhattar",
  "pachhattar",
  "chhihattar",
  "satattar",
  "athhattar",
  "unyaasi",
  "assi",
  "ikyaasi",
  "bayaasi",
  "tiraasi",
  "chauraasi",
  "pachaasi",
  "chhiyaasi",
  "sattaasi",
  "atthaasi",
  "navaasi",
  "nabbe",
  "ikyaanve",
  "baanve",
  "tiraanve",
  "chauraanve",
  "pachaanve",
  "chhiyaanve",
  "sattaanve",
  "atthaanve",
  "ninyaanve"
];
var MAX_WORD_NUMBER = 999999999999999;
function en99(n) {
  if (n < 20) return EN_ONES[n];
  const t = EN_TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}-${EN_ONES[n % 10]}` : t;
}
function en999(n) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts = [];
  if (h) parts.push(`${EN_ONES[h]} hundred`);
  if (r) parts.push(en99(r));
  return parts.join(" ");
}
function enIndian(n) {
  if (n < 1e3) return en999(n);
  const parts = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor(n % 1e7 / 1e5);
  const thousand = Math.floor(n % 1e5 / 1e3);
  const rest = n % 1e3;
  if (crore) parts.push(`${enIndian(crore)} crore`);
  if (lakh) parts.push(`${en99(lakh)} lakh`);
  if (thousand) parts.push(`${en99(thousand)} thousand`);
  if (rest) parts.push(en999(rest));
  return parts.join(" ");
}
function enWestern(n) {
  if (n < 1e3) return en999(n);
  const scales = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
  const parts = [];
  let rest = n;
  for (const [v, w] of scales) {
    const q = Math.floor(rest / v);
    if (q) parts.push(`${en999(q)} ${w}`);
    rest -= q * v;
  }
  if (rest) parts.push(en999(rest));
  return parts.join(" ");
}
function hi999(n) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts = [];
  if (h) parts.push(`${HI_0_99[h]} sau`);
  if (r) parts.push(HI_0_99[r]);
  return parts.join(" ");
}
function hiIndian(n) {
  if (n < 1e3) return n === 0 ? "zero" : hi999(n);
  const parts = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor(n % 1e7 / 1e5);
  const thousand = Math.floor(n % 1e5 / 1e3);
  const rest = n % 1e3;
  if (crore) parts.push(`${hiIndian(crore)} crore`);
  if (lakh) parts.push(`${HI_0_99[lakh]} lakh`);
  if (thousand) parts.push(`${HI_0_99[thousand]} hazaar`);
  if (rest) parts.push(hi999(rest));
  return parts.join(" ");
}
var EN_DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
var HI_DIGITS = ["zero", "ek", "do", "teen", "chaar", "paanch", "chhah", "saat", "aath", "nau"];
function readDigits(digits) {
  const out = [];
  for (const ch of digits) if (ch >= "0" && ch <= "9") out.push(EN_DIGITS[ch.charCodeAt(0) - 48]);
  return out.join(" ");
}
function integerToWords(n, lang, system = "indian") {
  if (!Number.isInteger(n) || Math.abs(n) > MAX_WORD_NUMBER) return readDigits(String(n));
  if (n < 0) return `minus ${integerToWords(-n, lang, system)}`;
  if (lang === "hinglish") return hiIndian(n);
  if (n === 0) return "zero";
  return system === "western" ? enWestern(n) : enIndian(n);
}
function fractionDigits(frac, lang) {
  const names = lang === "hinglish" ? HI_DIGITS : EN_DIGITS;
  return [...frac].map((d) => names[d.charCodeAt(0) - 48] ?? "").filter(Boolean).join(" ");
}
function numberToWords(raw, lang, opts = {}) {
  const s = raw.trim();
  const neg = s.startsWith("-") || s.startsWith("\u2212");
  const body = neg ? s.slice(1) : s;
  const [intRaw, frac = ""] = body.split(".");
  const digits = intRaw.replace(/,/g, "");
  if (!/^\d+$/.test(digits) || frac && !/^\d+$/.test(frac)) return raw;
  if (digits.length > 15) return readDigits(digits + frac);
  const system = opts.system ?? groupingSystem(intRaw);
  const n = Number(digits);
  let words;
  if (lang === "hinglish" && opts.amount && frac === "5" && n >= 1 && n <= 99) {
    words = n === 1 ? "dedh" : n === 2 ? "dhaai" : `saadhe ${HI_0_99[n]}`;
  } else {
    words = integerToWords(n, lang, system);
    if (frac) words += ` point ${fractionDigits(frac, lang)}`;
  }
  return neg ? `minus ${words}` : words;
}
function groupingSystem(intRaw) {
  if (!intRaw.includes(",")) return "indian";
  const groups = intRaw.split(",");
  const allThree = groups.slice(1).every((g) => g.length === 3);
  return allThree && intRaw.replace(/,/g, "").length >= 6 ? "western" : "indian";
}
var EN_ORDINAL_IRREGULAR = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth"
};
function ordinalWords(n, lang) {
  if (lang === "hinglish") {
    const special = { 1: "pehla", 2: "doosra", 3: "teesra", 4: "chautha", 6: "chhatha" };
    return special[n] ?? `${integerToWords(n, "hinglish")}vaan`;
  }
  const words = integerToWords(n, "en");
  const m = /^(.*?)([a-z]+)$/.exec(words);
  if (!m) return words;
  const [, head, last] = m;
  if (EN_ORDINAL_IRREGULAR[last]) return head + EN_ORDINAL_IRREGULAR[last];
  if (last.endsWith("y")) return `${head}${last.slice(0, -1)}ieth`;
  return `${head}${last}th`;
}
function yearWords(y, lang) {
  if (lang === "hinglish" || y < 1100 || y > 2099) return integerToWords(y, lang);
  if (y >= 2e3 && y < 2010) return integerToWords(y, "en", "western");
  const hi = Math.floor(y / 100);
  const lo = y % 100;
  if (lo === 0) return `${en99(hi)} hundred`;
  return `${en99(hi)} ${lo < 10 ? `oh ${EN_ONES[lo]}` : en99(lo)}`;
}
var L = "(?<![\\p{L}\\p{N}_])";
var R = "(?![\\p{L}\\p{N}_])";
var NUM = "\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?";
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var MONTH_RE = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
function monthIndex(name2) {
  const k = name2.slice(0, 3).toLowerCase();
  return ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(k);
}
function dateWords(d, m, y, lang) {
  if (m < 0 || m > 11 || d < 1 || d > 31) return null;
  const day = lang === "hinglish" ? integerToWords(d, "hinglish") : ordinalWords(d, "en");
  const parts = [day, MONTHS[m]];
  if (y !== null) parts.push(yearWords(y, lang));
  return parts.join(" ");
}
var HI_HOURS = ["baarah", "ek", "do", "teen", "chaar", "paanch", "chhah", "saat", "aath", "nau", "das", "gyaarah", "baarah"];
function hiDayPart(h24) {
  if (h24 >= 4 && h24 < 12) return "subah";
  if (h24 >= 12 && h24 < 16) return "dopahar";
  if (h24 >= 16 && h24 < 20) return "shaam";
  return "raat";
}
function timeWords(h, min, ampm, lang) {
  if (h > 23 || min > 59 || ampm && (h < 1 || h > 12)) return null;
  let h24 = null;
  if (ampm) h24 = h % 12 + (/^p/i.test(ampm) ? 12 : 0);
  else if (h >= 13 || h === 0) h24 = h;
  const h12 = h24 !== null ? h24 % 12 === 0 ? 12 : h24 % 12 : h;
  if (lang === "en") {
    const hw2 = EN_ONES[h12] ?? en99(h12);
    const mw = min === 0 ? "" : min < 10 ? ` oh ${EN_ONES[min]}` : ` ${en99(min)}`;
    const suffix = h24 !== null ? h24 >= 12 ? " PM" : " AM" : min === 0 ? " o'clock" : "";
    return `${hw2}${mw}${suffix}`;
  }
  const part = h24 !== null ? `${hiDayPart(h24)} ` : "";
  const hw = HI_HOURS[h12];
  const next = HI_HOURS[h12 % 12 + 1];
  let core;
  if (min === 0) core = `${hw} baje`;
  else if (min === 30) core = h12 === 1 ? "dedh baje" : h12 === 2 ? "dhaai baje" : `saadhe ${hw} baje`;
  else if (min === 15) core = `sava ${hw} baje`;
  else if (min === 45) core = `paune ${next} baje`;
  else core = `${hw} baj ke ${integerToWords(min, "hinglish")} minute`;
  return part + core;
}
var UNITS = {
  ms: { en: ["millisecond", "milliseconds"], hi: "millisecond" },
  s: { en: ["second", "seconds"], hi: "second" },
  sec: { en: ["second", "seconds"], hi: "second" },
  secs: { en: ["second", "seconds"], hi: "second" },
  min: { en: ["minute", "minutes"], hi: "minute" },
  mins: { en: ["minute", "minutes"], hi: "minute" },
  hr: { en: ["hour", "hours"], hi: "ghante" },
  hrs: { en: ["hour", "hours"], hi: "ghante" },
  kb: { en: ["kilobyte", "kilobytes"], hi: "KB" },
  mb: { en: ["megabyte", "megabytes"], hi: "MB" },
  gb: { en: ["gigabyte", "gigabytes"], hi: "GB" },
  tb: { en: ["terabyte", "terabytes"], hi: "TB" },
  gib: { en: ["gigabyte", "gigabytes"], hi: "GB" },
  mib: { en: ["megabyte", "megabytes"], hi: "MB" },
  kbps: { en: ["kilobit per second", "kilobits per second"], hi: "kbps" },
  mbps: { en: ["megabit per second", "megabits per second"], hi: "Mbps" },
  gbps: { en: ["gigabit per second", "gigabits per second"], hi: "Gbps" },
  hz: { en: ["hertz", "hertz"], hi: "hertz" },
  khz: { en: ["kilohertz", "kilohertz"], hi: "kilohertz" },
  mhz: { en: ["megahertz", "megahertz"], hi: "megahertz" },
  ghz: { en: ["gigahertz", "gigahertz"], hi: "gigahertz" },
  km: { en: ["kilometre", "kilometres"], hi: "kilometre" },
  kg: { en: ["kilogram", "kilograms"], hi: "kilo" },
  cm: { en: ["centimetre", "centimetres"], hi: "centimetre" },
  mm: { en: ["millimetre", "millimetres"], hi: "millimetre" },
  px: { en: ["pixel", "pixels"], hi: "pixel" },
  fps: { en: ["frame per second", "frames per second"], hi: "frames per second" },
  "tok/s": { en: ["token per second", "tokens per second"], hi: "tokens per second" },
  "tokens/s": { en: ["token per second", "tokens per second"], hi: "tokens per second" },
  "km/h": { en: ["kilometre per hour", "kilometres per hour"], hi: "kilometre per ghanta" },
  "\xB0c": { en: ["degree Celsius", "degrees Celsius"], hi: "degree" },
  x: { en: ["times", "times"], hi: "guna" }
};
var UNIT_RE = "(tok/s|tokens/s|km/h|\xB0C|ms|secs?|s|mins?|hrs?|KB|MB|GB|TB|GiB|MiB|kbps|Mbps|Gbps|kHz|MHz|GHz|Hz|km|kg|cm|mm|px|fps|x)";
var SCALE_WORDS = {
  k: { en: "thousand", hi: "hazaar", mult: "k" },
  thousand: { en: "thousand", hi: "hazaar", mult: "k" },
  hazaar: { en: "thousand", hi: "hazaar", mult: "k" },
  l: { en: "lakh", hi: "lakh", mult: "l" },
  lakh: { en: "lakh", hi: "lakh", mult: "l" },
  lakhs: { en: "lakh", hi: "lakh", mult: "l" },
  lac: { en: "lakh", hi: "lakh", mult: "l" },
  lacs: { en: "lakh", hi: "lakh", mult: "l" },
  cr: { en: "crore", hi: "crore", mult: "c" },
  crore: { en: "crore", hi: "crore", mult: "c" },
  crores: { en: "crore", hi: "crore", mult: "c" },
  m: { en: "million", hi: "million", mult: "m" },
  mn: { en: "million", hi: "million", mult: "m" },
  million: { en: "million", hi: "million", mult: "m" },
  b: { en: "billion", hi: "billion", mult: "b" },
  bn: { en: "billion", hi: "billion", mult: "b" },
  billion: { en: "billion", hi: "billion", mult: "b" }
};
var SCALE_RE = "(k|K|L|lakhs?|lacs?|Cr|cr|crores?|M|mn|million|B|bn|billion|thousand|hazaar)";
function currencyOf(sym) {
  return /^(\$|usd|us\$)/i.test(sym) ? "usd" : "inr";
}
function moneyWords(num, scale, cur, lang) {
  const system = cur === "usd" && lang === "en" && !scale ? "western" : void 0;
  const [intRaw, frac = ""] = num.split(".");
  const sc = scale ? SCALE_WORDS[scale.toLowerCase()] ?? SCALE_WORDS[scale] : void 0;
  if (sc) {
    const amount = numberToWords(num, lang, { amount: true, system });
    const unit2 = cur === "usd" ? lang === "en" ? "dollars" : "dollar" : lang === "en" ? "rupees" : "rupaye";
    return `${amount} ${lang === "en" ? sc.en : sc.hi} ${unit2}`;
  }
  const n = Number(intRaw.replace(/,/g, ""));
  const fracOk = /^\d{1,2}$/.test(frac);
  const sub = fracOk ? Number(frac.length === 1 ? `${frac}0` : frac) : 0;
  if (frac && !fracOk) {
    const unit2 = cur === "usd" ? lang === "en" ? "dollars" : "dollar" : lang === "en" ? "rupees" : "rupaye";
    return `${numberToWords(num, lang, { system })} ${unit2}`;
  }
  const main = integerToWords(n, lang, system ?? groupingSystem(intRaw));
  let unit;
  if (cur === "usd") unit = lang === "en" ? n === 1 ? "dollar" : "dollars" : "dollar";
  else unit = lang === "en" ? n === 1 ? "rupee" : "rupees" : n === 1 ? "rupaya" : "rupaye";
  let out = n === 0 && sub > 0 ? "" : `${main} ${unit}`;
  if (sub > 0) {
    const subWords = integerToWords(sub, lang);
    const subUnit = cur === "usd" ? lang === "en" && sub === 1 ? "cent" : "cents" : sub === 1 && lang === "en" ? "paisa" : "paise";
    const joiner = out ? lang === "en" ? " and " : " " : "";
    out = `${out}${joiner}${subWords} ${lang === "hinglish" && cur === "usd" ? "cent" : subUnit}`;
  }
  return out;
}
var TLDS = "com|in|org|net|io|ai|co|dev|app|xyz|me|us|uk|info|biz|tech|cloud|gov|edu|tv|online|site|store|live|so";
var FILE_EXTS = "ts|tsx|js|jsx|mjs|cjs|json|md|mdx|py|rb|go|rs|java|kt|cpp|hpp|cs|php|sh|bash|yml|yaml|toml|ini|cfg|conf|txt|csv|log|html|css|scss|sql|lock|xml|svg|png|jpe?g|gif|pdf|wav|mp3|mp4|onnx|gguf|env|d\\.ts";
var VOCAB = [
  [/(?<![\p{L}\p{N}_])zp2trk(?![\p{L}\p{N}_])/giu, "Z P two T R K"],
  [/(?<![\p{L}\p{N}_])ClickGo(?![\p{L}\p{N}_])/gu, "Click Go"],
  [/(?<![\p{L}\p{N}_])LiveKit(?![\p{L}\p{N}_])/gu, "Live Kit"],
  [/(?<![\p{L}\p{N}_])dsh(?![\p{L}\p{N}_])/gu, "D S H"]
];
function applyVocab(s) {
  for (const [re, to] of VOCAB) s = s.replace(re, to);
  return s;
}
function speakDomain(host) {
  const labels = host.toLowerCase().replace(/^www\./, "").split(".").filter(Boolean);
  return applyVocab(labels.join(" dot "));
}
function splitIdentifier(id) {
  let s = id.replace(/\(\)$/, "");
  s = s.replace(/[_]+/g, " ").replace(/-+/g, " ");
  s = s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
  return s.split(/\s+/).filter(Boolean).map((w) => /^[A-Z][a-z0-9]*$/.test(w) ? w.toLowerCase() : /^[A-Z0-9]+$/.test(w) && /_/.test(id) ? w.toLowerCase() : w).join(" ");
}
function speakFileName(name2) {
  const m = new RegExp(`^(.*?)\\.(${FILE_EXTS})$`, "i").exec(name2);
  if (!m) return splitIdentifier(name2);
  const base = m[1].replace(/\./g, " dot ");
  const ext = m[2].toLowerCase().replace(".", " dot ");
  return `${splitIdentifier(base)} dot ${ext}`;
}
var ABBREV = [
  [/(?<![\p{L}])e\.g\.(?=\s|,|$)/giu, { en: "for example", hinglish: "jaise" }],
  [/(?<![\p{L}])i\.e\.(?=\s|,|$)/giu, { en: "that is", hinglish: "yaani" }],
  [/(?<![\p{L}])etc\./giu, { en: "et cetera.", hinglish: "vagairah." }],
  [/(?<![\p{L}])vs\.?(?=\s)/giu, { en: "versus", hinglish: "versus" }],
  [/(?<![\p{L}])approx\.(?=\s)/giu, { en: "approximately", hinglish: "lagbhag" }],
  [/(?<![\p{L}])w\.r\.t\.?(?=\s)/giu, { en: "with respect to", hinglish: "ke hisaab se" }]
];
var HINT_DIGIT_WORDS = "(OTP|PIN|pin|code|Code|ID|id|Id|no\\.|No\\.|number|Number|account|Account|a/c|A/C|ticket|Ticket|order|Order|ref|Ref)";
var RX = {
  cjk: /[\u3400-\u9fff\u3040-\u30ff]/,
  emotionTag: /(<\s*\/?\s*[a-z]+(?:\s+\d+\s*ms)?\s*>)/gi,
  email: /(?<![\w.+-])[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})(?![\w-])/g,
  url: new RegExp(`(?<![\\w@.-])(?:https?://)?((?:www\\.)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${TLDS}))(?::\\d+)?(?:/[^\\s<>()"']*[^\\s<>()"'.,;:!?])?(?![\\w-])`, "gi"),
  ip: /(?<![\w.])(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?(?![\w.]\d)/g,
  path: new RegExp(`(?<![\\w/~.])(?:~|\\.{1,2})?/?(?:[\\w@.-]+/)+([\\w@-]+(?:\\.[\\w-]+)*)(?![\\w/])`, "g"),
  fileName: new RegExp(`(?<![\\w/.-])([A-Za-z_][\\w-]*(?:\\.[A-Za-z_][\\w-]*)*\\.(?:${FILE_EXTS}))(?![\\w-])`, "g"),
  isoDate: new RegExp(`${L}(\\d{4})-(\\d{2})-(\\d{2})${R}`, "gu"),
  dmyDate: new RegExp(`${L}(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4}|\\d{2})${R}`, "gu"),
  dMonY: new RegExp(`${L}(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}(?:,?\\s+(\\d{4}))?(?![\\p{L}\\p{N}])`, "giu"),
  monDY: new RegExp(`(?<![\\p{L}])${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${R}`, "giu"),
  time: new RegExp(`${L}(\\d{1,2}):(\\d{2})(?!:\\d)(?:\\s?(?:([AaPp])[Mm]|([AaPp])\\.[Mm]\\.)(?![\\p{L}]))?${R}`, "gu"),
  hourAmPm: new RegExp(`${L}(\\d{1,2})\\s?(?:([AaPp])[Mm]|([AaPp])\\.[Mm]\\.)(?![\\p{L}\\p{N}])`, "gu"),
  bajeTwice: /\bbaje(\s+)baje\b/g,
  dayPartTwice: /\b(subah|dopahar|shaam|raat)\s+(?:subah|dopahar|shaam|raat)\b/gi,
  version: new RegExp(`${L}v?(\\d+(?:\\.\\d+){2,})${R}`, "gu"),
  twentyFourSeven: new RegExp(`${L}24\\s?[/x\xD7]\\s?7${R}`, "gu"),
  hintedDigits: new RegExp(`${HINT_DIGIT_WORDS}(\\s*(?:[:#]|is|hai)?\\s*)(\\d{4,})${R}`, "gu"),
  phonePlus: /(?<![\w+])\+(\d{1,3})[\s-]?(\d{2,5}(?:[\s-]?\d{2,5}){1,3})(?![\w])/g,
  phoneGroups: new RegExp(`${L}(\\d{3,5}(?:[\\s-]\\d{3,5}){1,3})${R}`, "gu"),
  longDigits: new RegExp(`${L}(0\\d{5,}|\\d{11,})${R}`, "gu"),
  money: new RegExp(`(\u20B9|Rs\\.?|INR|US\\$|\\$|USD)\\s?(${NUM})(?:\\s?${SCALE_RE}(?![\\p{L}]))?${R}`, "gu"),
  moneyAfter: new RegExp(`${L}(${NUM})(?:\\s?${SCALE_RE})?\\s?(rupees?|rs\\.?|INR|USD|dollars?)(?![\\p{L}])`, "giu"),
  scaled: new RegExp(`${L}(${NUM})\\s?(k|K|lakhs?|lacs?|Cr|cr|crores?|mn|million|bn|billion)(?![\\p{L}\\p{N}])`, "gu"),
  range: new RegExp(`${L}(${NUM})\\s?[-\u2013\u2014]\\s?(${NUM})(?=\\s?(?:%|${UNIT_RE}(?![\\p{L}])|${SCALE_RE}(?![\\p{L}])|[^\\p{L}\\p{N}_]|$))`, "gu"),
  percent: new RegExp(`${L}(-?(?:${NUM}))\\s?%`, "gu"),
  unit: new RegExp(`${L}(${NUM})\\s?${UNIT_RE}(?![\\p{L}\\p{N}])`, "gu"),
  ordinal: new RegExp(`${L}(\\d{1,4})(st|nd|rd|th)${R}`, "gu"),
  year: new RegExp(`(?<![\\p{L}])(in|In|since|Since|year|Year|from|From|till|until|by|of)\\s+((?:19|20)\\d{2})${R}`, "gu"),
  negative: new RegExp(`(^|[\\s(])[-\u2212](${NUM})${R}`, "gu"),
  number: new RegExp(`${L}(${NUM})${R}`, "gu"),
  camel: /(?<![\p{L}\p{N}_.])([a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+|[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*){2,})(?:\(\))?(?![\p{L}\p{N}_])/gu,
  snake: /(?<![\p{L}\p{N}_])([A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+)(?:\(\))?(?![\p{L}\p{N}_])/gu,
  kebab: /(?<![\p{L}\p{N}_-])([a-z][a-z0-9]*(?:-[a-z0-9]+){2,})(?![\p{L}\p{N}_-])/gu,
  member: /(?<![\p{L}\p{N}_.])([a-z_][\w]*)\.([a-z_][\w]*(?:\.[a-z_][\w]*)*)(?:\(\))?(?![\p{L}\p{N}_.])/gu,
  callParens: /(?<=[\p{L}\p{N}_])\(\)/gu,
  amp: /\s&\s/g,
  arrow: /\s(?:->|→|=>)\s/g,
  spaces: /\s{2,}/g
};
function hasSixLong(s) {
  return s.replace(/\D/g, "").length >= 10;
}
function normalizeChunk(input, lang) {
  let s = input;
  s = s.replace(RX.email, (_m, host) => speakDomain(host));
  s = s.replace(RX.url, (m, host) => {
    if (/^[\d.]+$/.test(host)) return m;
    return speakDomain(host);
  });
  s = s.replace(RX.ip, (_m, ip, port) => {
    const parts = ip.split(".").map((p2) => integerToWords(Number(p2), "en"));
    return parts.join(" dot ") + (port ? ` port ${integerToWords(Number(port), lang, "western")}` : "");
  });
  s = s.replace(RX.version, (_m, v) => v.split(".").map((p2) => integerToWords(Number(p2), lang)).join(" point "));
  s = s.replace(RX.twentyFourSeven, lang === "en" ? "twenty-four by seven" : "chaubees ghante");
  s = s.replace(RX.isoDate, (m, y, mo, d) => dateWords(Number(d), Number(mo) - 1, Number(y), lang) ?? m);
  s = s.replace(RX.dmyDate, (m, d, mo, y) => {
    const yy = y.length === 2 ? 2e3 + Number(y) : Number(y);
    return dateWords(Number(d), Number(mo) - 1, yy, lang) ?? m;
  });
  s = s.replace(RX.dMonY, (m, d, mon, y) => dateWords(Number(d), monthIndex(mon), y ? Number(y) : null, lang) ?? m);
  s = s.replace(RX.monDY, (m, mon, d, y) => dateWords(Number(d), monthIndex(mon), y ? Number(y) : null, lang) ?? m);
  s = s.replace(RX.path, (m, last) => {
    const slashes = (m.match(/\//g) ?? []).length;
    const hasExt = new RegExp(`\\.(${FILE_EXTS})$`, "i").test(last);
    if (!/[A-Za-z]/.test(m) || !hasExt && slashes < 2 && !/^[~./]/.test(m)) return m;
    return speakFileName(last);
  });
  s = s.replace(RX.fileName, (_m, name2) => speakFileName(name2));
  const stop = (m, off, all) => m.endsWith(".") && off + m.length === all.length ? "." : "";
  s = s.replace(RX.time, (m, h, mi, a1, a2, off, all) => {
    const ap = a1 ?? a2;
    const w = timeWords(Number(h), Number(mi), ap ? `${ap}m` : null, lang);
    return w === null ? m : w + stop(m, off, all);
  });
  s = s.replace(RX.hourAmPm, (m, h, a1, a2, off, all) => {
    const w = timeWords(Number(h), 0, `${a1 ?? a2}m`, lang);
    return w === null ? m : w + stop(m, off, all);
  });
  s = s.replace(RX.bajeTwice, "baje");
  s = s.replace(RX.dayPartTwice, "$1");
  s = s.replace(RX.hintedDigits, (_m, word, sep, digits) => `${word}${sep}${readDigits(digits)}`);
  s = s.replace(RX.phonePlus, (_m, cc, rest) => `plus ${readDigits(cc)}, ${rest.split(/[\s-]+/).map(readDigits).join(", ")}`);
  s = s.replace(RX.phoneGroups, (m, g) => {
    const groups = g.split(/[\s-]+/);
    if (groups.length < 3 && !hasSixLong(g)) return m;
    return groups.map(readDigits).join(", ");
  });
  s = s.replace(RX.longDigits, (_m, d) => readDigits(d));
  s = s.replace(RX.money, (_m, sym, num, scale) => moneyWords(num, scale, currencyOf(sym), lang));
  s = s.replace(
    RX.moneyAfter,
    (_m, num, scale, cur) => moneyWords(num, scale, /^(usd|dollar)/i.test(cur) ? "usd" : "inr", lang)
  );
  s = s.replace(RX.range, (_m, a, b) => `${a} ${lang === "en" ? "to" : "se"} ${b}`);
  s = s.replace(RX.scaled, (_m, num, scale) => {
    const sc = SCALE_WORDS[scale.toLowerCase()] ?? SCALE_WORDS[scale];
    return `${numberToWords(num, lang, { amount: true })} ${lang === "en" ? sc.en : sc.hi}`;
  });
  s = s.replace(RX.percent, (_m, num) => `${numberToWords(num, lang, { amount: true })} percent`);
  s = s.replace(RX.unit, (_m, num, unit) => {
    const u = UNITS[unit.toLowerCase()];
    if (!u) return _m;
    const one = num === "1" || num === "1.0";
    return `${numberToWords(num, lang, { amount: true })} ${lang === "en" ? u.en[one ? 0 : 1] : u.hi}`;
  });
  s = s.replace(RX.ordinal, (_m, n) => ordinalWords(Number(n), lang));
  s = s.replace(RX.year, (_m, w, y) => `${w} ${yearWords(Number(y), lang)}`);
  s = s.replace(RX.snake, (_m, id) => splitIdentifier(id));
  s = s.replace(RX.camel, (_m, id) => splitIdentifier(id));
  s = s.replace(RX.kebab, (_m, id) => splitIdentifier(id));
  s = s.replace(RX.member, (m, a, b) => {
    if (!/[A-Z_]/.test(a + b) && !m.endsWith("()") && !b.includes(".")) return m;
    return `${splitIdentifier(a)} dot ${b.split(".").map(splitIdentifier).join(" dot ")}`;
  });
  s = s.replace(RX.callParens, "");
  s = s.replace(RX.negative, (_m, pre, num) => `${pre}minus ${numberToWords(num, lang)}`);
  s = s.replace(RX.number, (_m, num) => numberToWords(num, lang));
  for (const [re, words] of ABBREV) s = s.replace(re, words[lang]);
  s = s.replace(RX.amp, lang === "en" ? " and " : " aur ");
  s = s.replace(RX.arrow, lang === "en" ? " to " : " se ");
  s = applyVocab(s);
  return s;
}
function normalizeForSpeech(text, lang) {
  if (typeof text !== "string" || !text) return text;
  if (RX.cjk.test(text)) return text;
  if (!/[\d@/_.%₹$&:A-Z>-]/.test(text)) return text;
  try {
    const parts = text.split(RX.emotionTag);
    for (let i = 0; i < parts.length; i += 2) parts[i] = normalizeChunk(parts[i], lang);
    return parts.join("").replace(RX.spaces, " ").trim();
  } catch {
    return text;
  }
}
var HINGLISH_HINT = /* @__PURE__ */ new Set([
  "hai",
  "hain",
  "haan",
  "nahi",
  "nahin",
  "kya",
  "kyun",
  "kaise",
  "kitna",
  "kitne",
  "kitni",
  "kahan",
  "mujhe",
  "mera",
  "meri",
  "aap",
  "aapka",
  "karo",
  "karna",
  "kar",
  "raha",
  "rahi",
  "rahe",
  "hoon",
  "tha",
  "thi",
  "gaya",
  "gayi",
  "chahiye",
  "abhi",
  "thoda",
  "bahut",
  "accha",
  "acha",
  "theek",
  "yaar",
  "matlab",
  "kuch",
  "sab",
  "wala",
  "wali",
  "aur",
  "lekin",
  "phir",
  "bhi",
  "kal",
  "aaj",
  "kaam",
  "ko",
  "ka",
  "ki",
  "ke",
  "mein",
  "pe",
  "par",
  "se",
  "ho",
  "hua",
  "hui",
  "diya",
  "liya",
  "dekho"
]);
function resolveNormalizeLang(setting, sentence, sessionLang) {
  if (setting === "hinglish" || setting === "en") return setting;
  if (/[\u0900-\u097F]/.test(sentence)) return "hinglish";
  const words = sentence.toLowerCase().match(/[a-z]+/g) ?? [];
  let hits = 0;
  for (const w of words) if (HINGLISH_HINT.has(w)) hits++;
  if (hits >= 1 && (hits >= 2 || words.length <= 8)) return "hinglish";
  if (words.length >= 4 && hits === 0) return "en";
  return sessionLang ?? "en";
}
var TABLE_DELIM = /^\s*\|\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$|^\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
var CodeBlockWatcher = class {
  hang = "";
  line = "";
  seen = null;
  /** Returns 'code' / 'table' the FIRST time one appears in the stream, else null. */
  feed(delta) {
    if (this.seen || typeof delta !== "string" || !delta) return null;
    const s = this.hang + delta;
    if (/`{3,}|~{3,}/.test(s)) return this.seen = "code";
    const tail = /[`~]{1,2}$/.exec(s);
    this.hang = tail ? tail[0] : "";
    const lines = (this.line + delta).split("\n");
    this.line = (lines.pop() ?? "").slice(-400);
    for (const l of lines) if (TABLE_DELIM.test(l)) return this.seen = "table";
    return null;
  }
  /** End of stream: a table delimiter on the last (unterminated) line also counts. */
  end() {
    if (this.seen) return null;
    if (TABLE_DELIM.test(this.line)) return this.seen = "table";
    return null;
  }
};
var CodeNoticeTracker = class {
  said = /* @__PURE__ */ new Map();
  /** Watcher for one stream. `say(kind)` must enqueue the notice; it is called at most once per answer. */
  begin(sessionId, turn) {
    const watcher = new CodeBlockWatcher();
    const already = () => turn !== void 0 && this.said.get(sessionId) === turn;
    const mark = (kind) => {
      if (!kind || already()) return null;
      this.said.set(sessionId, turn ?? "stream");
      if (this.said.size > 256) {
        const oldest = this.said.keys().next().value;
        if (oldest !== void 0) this.said.delete(oldest);
      }
      return kind;
    };
    return { feed: (d) => mark(watcher.feed(d)), end: () => mark(watcher.end()) };
  }
  forget(sessionId) {
    this.said.delete(sessionId);
  }
};
var SpeechNormalizer = class {
  cfg;
  remoteAsrOn;
  sessionLang;
  notices = new CodeNoticeTracker();
  constructor(deps) {
    this.cfg = deps.config;
    this.remoteAsrOn = deps.remoteAsrOn;
    this.sessionLang = deps.sessionLang;
  }
  active() {
    return speechNormalizeActive(this.cfg(), this.remoteAsrOn());
  }
  speechText(sessionId, text) {
    if (!this.active()) return text;
    const lang = resolveNormalizeLang(this.cfg()?.language, text, this.sessionLang(sessionId));
    return normalizeForSpeech(text, lang);
  }
  /** Notice language: the explicit setting, else the session language (en when unknown). */
  noticeLang(sessionId) {
    const l = this.cfg()?.language;
    return l === "hinglish" || l === "en" ? l : this.sessionLang(sessionId) ?? "en";
  }
  /** Per-stream watcher: feed/end return the notice line to speak (once per answer), else null. */
  beginStream(sessionId, turn) {
    if (!this.active()) return void 0;
    const w = this.notices.begin(sessionId, turn);
    const line = (kind) => kind ? CODE_ON_SCREEN[this.noticeLang(sessionId)][kind === "code" ? "codeLine" : "tableLine"] : null;
    return { feed: (d) => line(w.feed(d)), end: () => line(w.end()) };
  }
};

// src/tts-queue.ts
import { MsEdgeTTS, OUTPUT_FORMAT } from "./msedge-tts.cjs";
var MP3_MAGIC = 255;
var TTS_METADATA = { wordBoundaryEnabled: false, sentenceBoundaryEnabled: false };
var EDGE_VOICES_TIMEOUT_MS = 3e4;
function prosodyFromRate(rate) {
  if (rate !== void 0 && rate > 0 && rate !== 1) return { rate };
  return void 0;
}
function isValidMp3(buf) {
  return buf.length > 0 && buf[0] === MP3_MAGIC;
}
function escapeXmlText(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function isEmptyAudio(buf) {
  if (buf.length === 0) return true;
  if (buf.length !== 44) return false;
  if (buf.toString("latin1", 0, 4) !== "RIFF") return false;
  if (buf.toString("latin1", 8, 12) !== "WAVE") return false;
  if (buf.toString("latin1", 36, 40) !== "data") return false;
  return buf.readUInt32LE(40) === 0;
}
var EdgeTtsEngine = class {
  voice;
  rate;
  /** 在途连接→每调用独立中止态：并发试听与朗读不互相清零 aborted，interrupt/close 即时生效（I9）。 */
  active = /* @__PURE__ */ new Map();
  /** 便于单测注入打桩（默认真实 msedge-tts）。 */
  createTts;
  constructor(voice = "zh-CN-XiaoxiaoNeural", rate, createTts) {
    this.voice = voice;
    this.rate = rate;
    this.createTts = createTts ?? (() => new MsEdgeTTS());
  }
  /**
   * 立刻中止在途合成：关闭底层连接并置位每调用中止标志 → audioStream 结束 → synthesize 必以错误返回。
   * 此前该引擎没有 interrupt，cancel 只能等库超时（连接 10s / 合成无活动 60s），
   * 「停止朗读」后最长 60s 仍在合成。
   */
  interrupt() {
    for (const [t, state] of this.active) {
      state.aborted = true;
      try {
        void t.close();
      } catch {
      }
    }
    this.active.clear();
  }
  mime = "audio/mpeg";
  updateVoice(voice, rate) {
    this.voice = voice;
    if (rate !== void 0 && Number.isFinite(rate)) this.rate = rate;
  }
  async synthesize(text, options = {}) {
    const spoken = escapeXmlText(stripEmotionTags(text));
    if (spoken.trim() === "") return Buffer.alloc(0);
    const tts = this.createTts();
    const state = { aborted: false };
    this.active.set(tts, state);
    try {
      await tts.setMetadata(
        options.voice ?? this.voice,
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
        TTS_METADATA
      );
      if (state.aborted) throw new Error("tts interrupted");
      const { audioStream } = tts.toStream(spoken, prosodyFromRate(options.rate ?? this.rate));
      const chunks = [];
      for await (const chunk of audioStream) {
        if (state.aborted) throw new Error("tts interrupted");
        chunks.push(chunk);
      }
      if (state.aborted) throw new Error("tts interrupted");
      const buf = Buffer.concat(chunks);
      if (!isValidMp3(buf)) throw new Error("empty or invalid audio");
      return buf;
    } finally {
      this.active.delete(tts);
      try {
        await tts.close();
      } catch {
      }
    }
  }
  async close() {
    this.interrupt();
  }
};
var edgeVoicesCache = null;
async function listEdgeVoices(force = false) {
  if (edgeVoicesCache && !force) return edgeVoicesCache;
  const tts = new MsEdgeTTS();
  try {
    let voicesTimer = null;
    const voices = await Promise.race([
      tts.getVoices(),
      new Promise((_, reject) => {
        voicesTimer = setTimeout(() => reject(new Error("edge voices request timed out")), EDGE_VOICES_TIMEOUT_MS);
      })
    ]).finally(() => {
      if (voicesTimer) clearTimeout(voicesTimer);
    });
    edgeVoicesCache = voices.map((v) => ({
      ShortName: v.ShortName,
      Locale: v.Locale,
      Gender: v.Gender,
      FriendlyName: v.FriendlyName
    }));
    return edgeVoicesCache;
  } finally {
    try {
      await tts.close();
    } catch {
    }
  }
}
var TtsQueue = class {
  /**
   * 各会话队列：只在**有活**时存在（见 pump finally 的退休处置），不再随历史会话数增长。
   *
   * R15（Issue #15 T-3）：本表原先每会话留一个空 SessionQueue 且永不回收，而所有对外
   * 清理入口都是 cancel()（index.ts:1007/1376/1390/1409/1665）——cancel 按设计必须保留
   * 队列对象，故 turn 退出路径下这张表只增不减（量级 = 历史会话数，非本次回归）。
   * 真正的回收点只能是「队列已排空、泵已收工」的那一刻。
   *
   * 【不变式：seq 单调】回收绝不能让某会话的 sentenceId 归零或回退——client 的
   * rejectSeqUpTo（client.tsx:1359/1385，`frame.sentenceId <= rejectLine` 即丢弃）记的是
   * 「本会话已见过的最大句号」，新句必须**大于**它，否则新回复前 N 句被静默丢弃（静音）。
   * 这正是 index.ts:1376/1409 与 setEngine B1 都写明「用 cancel 而非 prune 保 seq 连续」
   * 的同一条理由，也是不用 prune() 回收的直接原因。
   * 故 seq 已上移为本类的全局计数器（见下方 seq），会话维度不再持有任何 seq 状态——
   * 这样「回收」与「seq 不归零」不再互相排斥：会话回来时拿到的必然是一个比它历史上
   * 任何一句都大的句号（全局单调在会话上的投影必然严格递增）。
   */
  queues = /* @__PURE__ */ new Map();
  /**
   * 句序号发号器（**全局**，非每会话）。
   *
   * 为什么不是每会话：每会话 seq 必须活到会话彻底消失，可任何「活到会话消失」的形态
   * （墓碑表、有界 LRU 淘汰）都只是把同一张永不回收的表换个名字——LRU 淘汰后该会话再回来
   * 仍会 seq 归零，仍撞 rejectSeqUpTo。全局计数器则让「会话维度 seq 状态」根本不存在，
   * 回收得以无条件成立。
   *
   * 只在成功广播时自增（pump 的 `const sentenceId = this.seq++` 位于成功分支内），
   * 与改动前逐字等价。client 只把 sentenceId 用于**比较**（`> rejectLine` 放行、
   * `!== curSentenceId` 重建拼帧缓冲），从不假设连续或小值——见 client.tsx:1354
   * 「host 的 sentenceId 跨回合单调递增，新回合必然 > 线」。
   */
  seq = 0;
  listeners = /* @__PURE__ */ new Set();
  engine;
  /** Maya patch D4: optional speech-text hook (see constructor option `speechText`). */
  speechText;
  /** TTS 全体不可达通知（每会话去重，成功后复位）。 */
  onError;
  /** 单句合成重试耗尽被跳过通知；onRetry 为单句重试进度通知，synthBudgetMs 为单句重试总预算。 */
  onSkip;
  onRetry;
  synthBudgetMs;
  /** 某会话队列跑空（无在途、无积压）：「说完就关」据此判定朗读真正结束；口径见 openTurns。 */
  onIdle;
  /**
   * R15（Issue #15 Important-2）：回合闸门——「队列排空」≠「回合结束」。
   *
   * 缺陷（逐行核对 8c0368a）：onIdle 原义「排空一次即发」，无「回合是否真正结束」约束。
   * 而 host 在**每一条** llm/stream 的 finally 都把 turn 打回 listening（index.ts:1875，
   * 于是一条流结束 = 回合结束）。带工具调用的 agent 在第一轮流结束与第二轮开始之间存在
   * 秒级到分钟级的空档：第一段文本排空 → tts-idle → 客户端 ttsDrained=true；播完、playing
   * =false → mic-gesture.onceFinished（sawRun && !running && ttsDrained && !playing）成立
   * → 维持 ONCE_SETTLE_MS=1.2s 后 exitMode('manual') → /toggle off → queue.cancel；第二轮
   * llm/stream 因 activeVoiceSession 已空不再被 tap（index.ts:957）→ **后半段回复永不朗读**，
   * 麦克风在 AI 还在干活时熄灭。非工具场景的等价触发是句间停顿 >1.2s。
   *
   * 修法：onIdle 降级为「候选空闲」，真正的结束信号由 host 在**回合真正结束**时确认——
   * 即宿主 dsh 的 `agent/turn-stopping`（契约原文「the model owes no response: no live
   * tool calls, no fresh steering」，正是工具空档与真回合结束的判别式），在那儿调
   * noteTurnEnd(sessionId)。队列侧：enqueue 视为「新回合在途」标记，pump finally 的排空
   * 回调在该标记存在时**不发**（那只是句间空档）；回合结束标记被清且队列已排空时补发。
   *
   * awaitTurnEnd 缺省 false = 闸门关闭，保持原语义（排空即发），供尚未接回合结束钩子的
   * 宿主零行为变化地兼容；置 true 后本集合才被 enqueue 填充。
   */
  awaitTurnEnd;
  /** awaitTurnEnd 开启时：某会话当前有一轮可能仍在进行（已入队过文本、回合尚未确认结束）。 */
  openTurns = /* @__PURE__ */ new Set();
  /**
   * M7②（Issue #15 R11）：退避重启计时器句柄集。
   *
   * 漏洞：pump 失败退避路径的 `setTimeout(() => void this.pump(...), delay)` 不持句柄，
   * close() 无从取消。close 后计时器仍触发 pump → 若该会话还有 pending，就会调
   * engine.synthesize → 本地引擎 ensureReady() **重新 fork 合成子进程**——插件已卸载、
   * 引擎已 close，却留下一个孤儿子进程（热重载每代泄漏一个，CPU/内存常驻）。
   * 修法：句柄入集，触发即自摘；close() 时全量 clearTimeout（与 asr-host senseP、
   * listEdgeVoices 的 timer 修法同构）。
   */
  backoffTimers = /* @__PURE__ */ new Set();
  /**
   * R13（Issue #15 Important-1）：重试 sleep 计时器句柄集。
   *
   * 与 backoffTimers 分开而非合并：语义不同（一个是「失败退避后重启泵」，一个是
   * 「单句合成重试间的 sleep」），且 sleep 由 retrySleep 统一创建、落定即自摘。
   * 不持句柄的后果：close 落进 400/800ms sleep 窗口时，该 timer 仍会走完——
   * 残留一个 ref'd Timeout 拖住事件循环 ≤800ms（同型反模式家族第 5 处，
   * 前三处：asr-host senseP、listEdgeVoices、warmupSense；第四处 backoffTimers）。
   */
  retryTimers = /* @__PURE__ */ new Set();
  clearBackoff(q) {
    if (q.backoffTimer !== void 0) {
      clearTimeout(q.backoffTimer);
      this.backoffTimers.delete(q.backoffTimer);
      q.backoffTimer = void 0;
    }
  }
  /** R13 + I8：可取消的重试 sleep——句柄入集供 close() 取消并立刻 resolve，防止 pump 永久挂死。 */
  retrySleep(ms) {
    if (this.closed) return Promise.resolve();
    return new Promise((resolve) => {
      const entry = {
        timer: setTimeout(() => {
          this.retryTimers.delete(entry);
          resolve();
        }, ms),
        resolve
      };
      this.retryTimers.add(entry);
    });
  }
  constructor(options) {
    this.speechText = options.speechText;
    this.engine = options.engine;
    this.onError = options.onError;
    this.onSkip = options.onSkip;
    this.onRetry = options.onRetry;
    this.synthBudgetMs = options.synthBudgetMs ?? 6e3;
    this.onIdle = options.onIdle;
    this.awaitTurnEnd = options.awaitTurnEnd === true;
  }
  /**
   * R15（Issue #15 Important-2）：host 确认该会话的一轮作答**真正结束**（不会再有新的
   * llm/stream）时调用，接线点为宿主 dsh 的 `agent/turn-stopping`。
   *
   * 置 awaitTurnEnd 后：关闭该会话的在途标记；若队列此刻已排空则立即补发一次 onIdle
   * ——回合结束时 pump 的 finally 可能早已过去（最后一句播完时就发过「候选空闲」被
   * 闸门拦下），此时没有后续回调可等，必须在此补发。
   * 幂等/重复调用无害：重复触发时消费侧有 `!ttsDrained` 去重护栏（client.tsx:1189）。
   */
  noteTurnEnd(sessionId) {
    if (this.closed) return;
    this.openTurns.delete(sessionId);
    if (this.isIdle(sessionId)) this.queues.delete(sessionId);
    if (!this.awaitTurnEnd || !this.isIdle(sessionId)) return;
    try {
      this.onIdle?.(sessionId);
    } catch {
    }
  }
  /** 该会话当前无在途合成、无积压（未建队列也算空闲）。 */
  isIdle(sessionId) {
    const q = this.queues.get(sessionId);
    return !q || !q.busy && q.pending.length === 0;
  }
  /**
   * R15（Issue #15 T-4）：回合作废——本轮**不会再有任何后续文本**，但与「回合正常结束」
   * （noteTurnEnd）不同的一点是：**不补发 onIdle**。
   *
   * 为何队列侧无法自行判断 abort（宿主侧实测 + 本文件调用点实测）：
   *  · 回合 abort 时宿主是 `catch → 直接重抛`：不派发 `agent/turn-stopping`、不派发
   *    `agent/error`、不经本插件的任何入口——队列侧**收不到任何信号**，无法自愈；
   *  · 唯一在队列侧与 abort「沾边」的入口是 cancel()，但它是五处语义完全不同的出口的
   *    共同出口，对队列可见的输入**只有 sessionId 一个**：/cancel「停止朗读」与用户打断
   *    (index.ts:1665)、进模式 (:1376)、退模式 (:1409)、会话让出 (:1007/:1390)。
   *    在 cancel() 里清 openTurns，「停止朗读」后队列排空就会补发一条 tts-idle → 把
   *    R15 Important-1（回合间空档误发致 mode:once 提前退出、后半段永不朗读）**重新
   *    引进来**。故这里刻意不挂 cancel()，宁可把区分权交回 host。
   *
   * 语义（与 noteTurnEnd 唯一的差别就是不发 onIdle）：
   *  · 只合闸门（清 openTurns）：此后该会话若还有句子读尽，pump finally 会正常补发；
   *    下一回合的 enqueue 也照常重开闸门，语义与 noteTurnEnd 之后完全一致。
   *  · 不主动补发：abort 时队列可能已空，此时该不该让 mode:once 立即收尾取决于 host
   *    的上下文（用户是否马上又要开口），队列无从判断。若 host 判定「abort 前已读尽」，
   *    在其后紧接一次 noteTurnEnd(sessionId) 即可补发（两次调用对 openTurns 幂等）。
   *
   * 接线点：宿主侧在判定回合被 abort / blocked / 空首步时调用（这三类路径都不派发
   * agent/turn-stopping——error 半边已由 ctx.on('agent/error') 覆盖，见 index.ts:1112）。
   */
  abandonTurn(sessionId) {
    this.openTurns.delete(sessionId);
    if (this.isIdle(sessionId)) this.queues.delete(sessionId);
  }
  /** 当前引擎音频 MIME（/preview 的 Content-Type 也用它）。 */
  get mime() {
    return this.engine.mime;
  }
  /**
   * 运行时切换引擎（设置面板「朗读引擎」即时生效 / Kokoro 精度切换 / 清理模型缓存后重建）：
   * 关闭旧引擎、作废所有会话的在途与积压；新句子用新引擎合成。
   *
   * B1（Issue #15 审查 Blocker）：早年实现只 `this.queues.clear()`——不升各队列的
   * epoch，也不保留队列本身，两处都错：
   *  1) 孤儿泵不停播：在途 synthesize 完成后 `item.epoch === q.epoch` 恒真，旧引擎的
   *     帧继续下行，与新引擎的帧双轨广播（prune() 已修同一反模式，setEngine 漏修）；
   *  2) seq 归零撞拒绝线：删队列后重入的新 SessionQueue seq 从 0 起算，而 client 的
   *     sentenceId 拒绝线（rejectSeqUpTo）是「旧会话遗留的最大句号」，新回复前 N 句
   *     全部 ≤ 线被静默丢弃——正是 /toggle 用 cancel 而非 prune 保 seq 连续的同一条
   *     不变式（index.ts:1177 进模式 cancel / :1191 让出旧会话 cancel(previous) / :1210 退出 cancel）。
   * 故此处与 cancel() 同构：逐队列 epoch++ + 清积压，但保留 SessionQueue 对象本身。
   * R15 T-3 后这条顾虑的一半已由构造消除：seq 是**全局**发号器（不再随队列存亡），
   * 故即便队列对象事后被回收，重入的会话拿到的句号仍必然 > 旧线；但 epoch 仍必须
   * 逐队列提升才能压住孤儿泵，那部分保留原样。
   */
  setEngine(engine) {
    const old = this.engine;
    this.engine = engine;
    for (const q of this.queues.values()) {
      this.clearBackoff(q);
      q.epoch++;
      q.pending.length = 0;
      q.failStreak = 0;
      q.errorNotified = false;
      q.backoff = 0;
    }
    void old.close().catch(() => {
    });
  }
  /** 动态更换音色/语速（设置即时生效；正在合成的句子不受影响）。 */
  updateVoice(voice, rate) {
    this.engine.updateVoice(voice, rate);
  }
  /** 当前引擎/模型现状（设置面板状态区轮询）。 */
  status() {
    const s = this.engine.status?.();
    if (s) return s;
    return { engine: "edge", ready: true, loading: false };
  }
  /** 触发当前引擎预热/下载模型并初始化（设置面板「下载」按钮；Edge 为无操作）。 */
  async prepare() {
    if (this.closed) return;
    await this.engine.prepare?.();
  }
  /**
   * 一次性合成（设置卡「试听」用）：委托当前引擎；不干扰朗读队列的在途合成。
   * 失败（含非法音色）抛错。
   */
  async synthesize(text, options = {}) {
    if (this.closed) throw new Error("tts queue closed");
    return this.engine.synthesize(text, options);
  }
  /**
   * 一次性合成并返回 MIME（试听/自测用）。
   * A2 审计 Important：不能 await 之后再读 engine.mime——引擎级「最近一次」状态在
   * 试听与朗读并发时会串味，客户端按错容器解码，整句无声。
   */
  async synthesizeWithMime(text, options = {}) {
    if (this.closed) throw new Error("tts queue closed");
    const withMime = this.engine.synthesizeWithMime;
    if (withMime) return withMime.call(this.engine, text, options);
    return { buf: await this.engine.synthesize(text, options), mime: this.engine.mime };
  }
  /** Maya patch D4: the hook's text, or the sentence unchanged when there is no hook / it fails. */
  toSpeech(sessionId, text) {
    if (!this.speechText) return text;
    try {
      const out = this.speechText(sessionId, text);
      return typeof out === "string" ? out : text;
    } catch {
      return text;
    }
  }
  /** Maya patch P1-6: send one frame to every listener (a listener error never kills the pump). */
  broadcast(frame2) {
    for (const fn of this.listeners) {
      try {
        fn(frame2);
      } catch {
      }
    }
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  /**
   * I-1（Issue #15 R12）：关闭闸门。close() 最早期置位，此后：
   *  · enqueue 不再入队/起泵；
   *  · pump 入口直接返回；
   *  · pump while 不再取新句（在途那句已发出的 synthesize 允许自然结束——无法取消，
   *    但其结果不再广播，因为客户端已断开、广播无接收方）；
   *  · finally 的 pending>0 分支不再重排（即时重启与 backoff timer 都不排）。
   * 缺此闸门时 close 后仍会触达 engine.synthesize，而 tts-local 的 close() 已把
   * child/childInit/ready 全置 null → ensureReady 首行守卫失效 → 重走模型校验 + fork
   * 新子进程（热重载每代泄漏一个孤儿子进程）。详见 close() 处注释。
   */
  closed = false;
  /** 为某会话入队一句；若泵空闲则启动。 */
  enqueue(sessionId, text, isStale) {
    if (this.closed) return;
    if (this.awaitTurnEnd) this.openTurns.add(sessionId);
    let q = this.queues.get(sessionId);
    if (!q) {
      q = { pending: [], busy: false, epoch: 0, errorNotified: false, backoff: 0, failStreak: 0 };
      this.queues.set(sessionId, q);
    }
    if (q.pending.length >= 500) {
      console.warn("[dsh-voice-mode] TTS queue overflow, dropping oldest sentence");
      q.pending.shift();
    }
    q.pending.push(isStale ? { text, epoch: q.epoch, isStale } : { text, epoch: q.epoch });
    void this.pump(sessionId, q);
  }
  /**
   * 弃掉某会话的所有积压并作废正在合成的句子（打断）。之后入队的句子
   * 获得新 epoch 正常播放。同时立刻中止在途合成（本地引擎杀子进程释放 CPU）。
   */
  cancel(sessionId) {
    const q = this.queues.get(sessionId);
    const wasBusy = Boolean(q?.busy);
    if (q) {
      this.clearBackoff(q);
      q.epoch++;
      q.pending.length = 0;
    }
    const othersBusy = [...this.queues].some(([sid, other]) => sid !== sessionId && other.busy);
    if (wasBusy && !othersBusy) this.engine.interrupt?.();
  }
  /** 会话退出/被抢占时彻底清理其队列（防止 Map 长期累积）。 */
  prune(sessionId) {
    const q = this.queues.get(sessionId);
    if (q) {
      this.clearBackoff(q);
      q.epoch++;
      q.pending.length = 0;
    }
    this.openTurns.delete(sessionId);
    this.queues.delete(sessionId);
  }
  async pump(sessionId, q) {
    if (this.closed || q.busy || q.backoffTimer !== void 0) return;
    q.busy = true;
    try {
      while (q.pending.length > 0) {
        if (this.closed) break;
        const item = q.pending.shift();
        if (item.isStale?.()) continue;
        const synthText = this.toSpeech(sessionId, item.text);
        const MAX_SYNTH_ATTEMPTS = 3;
        const startedAt = Date.now();
        let buf = null;
        let frameMime = null;
        let streamId = null;
        let streamChunks = 0;
        let streamMime = "";
        let streamedAll = false;
        for (let attempt = 0; attempt < MAX_SYNTH_ATTEMPTS; attempt++) {
          if (item.epoch !== q.epoch) break;
          if (this.closed) break;
          try {
            const streaming = this.engine.synthesizeStreaming;
            if (streaming) {
              const r = await streaming.call(this.engine, synthText, (chunk) => {
                if (this.closed || item.epoch !== q.epoch) return false;
                if (chunk.buf.length === 0) return true;
                if (streamId === null) streamId = this.seq++;
                streamMime = chunk.mime;
                this.broadcast({
                  sessionId,
                  sentenceId: streamId,
                  chunkId: streamChunks++,
                  final: false,
                  text: item.text,
                  audio: chunk.buf.toString("base64"),
                  mime: chunk.mime,
                  stream: true
                });
                return true;
              });
              if (r) {
                buf = r.buf;
                frameMime = r.mime;
              } else streamedAll = true;
              break;
            }
            const withMime = this.engine.synthesizeWithMime;
            if (withMime) {
              const r = await withMime.call(this.engine, synthText);
              buf = r.buf;
              frameMime = r.mime;
            } else {
              buf = await this.engine.synthesize(synthText);
            }
            break;
          } catch (e) {
            console.warn(`[dsh-voice-mode] synthesis failed (${attempt + 1}/${MAX_SYNTH_ATTEMPTS}): ${redactSecrets(e)}`);
            if (streamId !== null) break;
            if (item.epoch !== q.epoch || this.closed) break;
            const sleepMs = 400 * (attempt + 1);
            if (attempt < MAX_SYNTH_ATTEMPTS - 1 && Date.now() - startedAt + sleepMs < this.synthBudgetMs) {
              try {
                this.onRetry?.(sessionId, attempt + 2, MAX_SYNTH_ATTEMPTS);
              } catch {
              }
              await this.retrySleep(sleepMs);
            } else {
              break;
            }
          }
        }
        if (this.closed) break;
        if (item.epoch !== q.epoch) continue;
        if (streamId !== null) {
          q.errorNotified = false;
          q.failStreak = 0;
          q.backoff = 0;
          this.broadcast({ sessionId, sentenceId: streamId, chunkId: streamChunks, final: true, text: item.text, audio: "", mime: streamMime, stream: true });
          continue;
        }
        if (streamedAll) continue;
        if (buf === null) {
          q.failStreak++;
          this.onSkip?.(sessionId, item.text, q.failStreak);
          if (q.failStreak >= 2) {
            q.errorNotified = true;
            break;
          }
          continue;
        }
        if (isEmptyAudio(buf)) continue;
        q.errorNotified = false;
        q.failStreak = 0;
        q.backoff = 0;
        const sentenceId = this.seq++;
        const mime = frameMime ?? this.engine.mime;
        const dataFrame = {
          sessionId,
          sentenceId,
          chunkId: 0,
          final: false,
          audio: buf.toString("base64"),
          mime
        };
        for (const fn of this.listeners) {
          try {
            fn(dataFrame);
          } catch {
          }
        }
        const finalFrame = {
          sessionId,
          sentenceId,
          chunkId: 1,
          final: true,
          text: item.text,
          audio: "",
          mime
        };
        for (const fn of this.listeners) {
          try {
            fn(finalFrame);
          } catch {
          }
        }
      }
    } catch (e) {
      console.warn(`[dsh-voice-mode] TTS unavailable: sid=${sessionId} err=${redactSecrets(e)}`);
      if (!q.errorNotified) {
        q.errorNotified = true;
        this.onError?.(sessionId);
      }
    } finally {
      q.busy = false;
      if (this.queues.get(sessionId) !== q) return;
      if (this.closed) return;
      if (q.pending.length === 0) {
        if (!this.openTurns.has(sessionId)) {
          try {
            this.onIdle?.(sessionId);
          } catch {
          }
        }
        if (!this.openTurns.has(sessionId)) this.queues.delete(sessionId);
      } else {
        const delay = q.errorNotified ? Math.max(1e3, q.backoff) : 0;
        q.backoff = Math.min(8e3, delay + 1e3);
        if (delay > 0) {
          const timer = setTimeout(() => {
            this.backoffTimers.delete(timer);
            if (q.backoffTimer === timer) q.backoffTimer = void 0;
            void this.pump(sessionId, q);
          }, delay);
          q.backoffTimer = timer;
          this.backoffTimers.add(timer);
        } else void this.pump(sessionId, q);
      }
    }
  }
  async close() {
    this.closed = true;
    this.openTurns.clear();
    for (const q of this.queues.values()) q.backoffTimer = void 0;
    for (const timer of this.backoffTimers) clearTimeout(timer);
    this.backoffTimers.clear();
    for (const entry of this.retryTimers) {
      clearTimeout(entry.timer);
      entry.resolve();
    }
    this.retryTimers.clear();
    await this.engine.close();
  }
};

// src/tts-local.ts
import { fork } from "node:child_process";

// src/tts-runtime.ts
import { spawnSync } from "node:child_process";
var probeNode = (command, env) => {
  try {
    const r = spawnSync(
      command,
      ["-p", "JSON.stringify([process.versions.node, !!process.versions.electron, process.execPath])"],
      { env, encoding: "utf8", timeout: 5e3, windowsHide: true }
    );
    if (r.status !== 0) return null;
    const [version, electron, execPath] = JSON.parse(r.stdout.trim());
    return !electron && Number.parseInt(version, 10) >= 18 && typeof execPath === "string" ? execPath : null;
  } catch {
    return null;
  }
};
var NATIVE_RUNTIME_UNAVAILABLE = 'Local Kokoro cannot run inside the Electron-based desktop host (native add-on blocked: "External buffers are not allowed"). Install Node.js >= 18 on PATH (or set DSHVM_NODE to its path), or switch the read-aloud engine to Edge or VITS.';
var NativeRuntimeUnavailableError = class extends Error {
  code = "kokoro_needs_node";
  constructor() {
    super(NATIVE_RUNTIME_UNAVAILABLE);
    this.name = "NativeRuntimeUnavailableError";
  }
};
var cached;
function resolveNativeRuntime(opts = {}) {
  const env = opts.env ?? process.env;
  const useCache = opts.useCache ?? opts.env === void 0;
  if (useCache && cached !== void 0) return cached;
  const electron = opts.electron ?? !!process.versions.electron;
  let result;
  if (!electron) {
    result = { env };
  } else {
    const childEnv = { ...env };
    delete childEnv.ELECTRON_RUN_AS_NODE;
    const probe = opts.probe ?? probeNode;
    const candidates = [env.DSHVM_NODE, "node"].filter((c) => typeof c === "string" && c.length > 0);
    let execPath = null;
    for (const c of candidates) {
      execPath = probe(c, childEnv);
      if (execPath) break;
    }
    result = execPath ? { execPath, env: childEnv } : null;
  }
  if (useCache && result !== null) cached = result;
  return result;
}

// src/tts-local.ts
import { fileURLToPath as fileURLToPath2 } from "node:url";
import { join as join3 } from "node:path";
import { statSync as statSync2 } from "node:fs";
var TTS_MODEL_REPO = "csukuangfj/sherpa-onnx-vits-zh-ll";
var KOKORO_MODEL_DIR_INT8 = "csukuangfj/kokoro-int8-multi-lang-v1_1";
var KOKORO_MODEL_DIR_FP32 = "csukuangfj/kokoro-multi-lang-v1_1";
var kokoroModelDir = (m) => m === "fp32" ? KOKORO_MODEL_DIR_FP32 : KOKORO_MODEL_DIR_INT8;
var TTS_MODEL_FILES = [
  { file: "model.onnx", sha256: "6c349bdd73dc928234dd7bc86929748bba32cd5264d32d915bf7b7aa0595965b" },
  { file: "lexicon.txt", sha256: "b3a82f16b286c424953dea3686039e7ab465fa8e15d87ef8abd0ec69175beb21" },
  { file: "tokens.txt", sha256: "34b035b9aeb070df6188b022f29c00e0e142c7ade9f25611ced65db5e9cc8402" },
  { file: "G_multisperaker_latest.json", sha256: "f31e4bf23827c3528fdf090fd7b6fb8e63333709b80670d40fa864f1fa9fadf3" },
  { file: "date.fst", sha256: "eb8aa079ae3cb81d8f4404992f39d61a0cb990947512b5b8d1e54d1f6980e718" },
  { file: "phone.fst", sha256: "1ac2b6fa56b1442320c4de7db08353bab8963a2b57f365eebcdd3a2d3562f8d7" },
  { file: "number.fst", sha256: "743f402181fcfebf76cc2f0546b71fa26476e626fbe4e460fb7b4c3a7a8bd5bd" }
];
function voiceToSid(voice) {
  const v = String(voice ?? "").trim().toLowerCase();
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n >= 0 && n < VITS_SPEAKERS.length) return n;
  }
  const hit = VITS_SPEAKERS.find((s) => s.name.toLowerCase() === v);
  return hit ? hit.sid : 0;
}
function kokoroVoiceToSid(voice) {
  const v = String(voice ?? "").trim().toLowerCase();
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    if (n >= 0 && n <= KOKORO_VOICES.length - 1) return n;
  }
  const hit = KOKORO_VOICES.find((s) => s.name.toLowerCase() === v);
  return hit ? hit.sid : 48;
}
function floatToPcm16(samples) {
  const buf = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(s < 0 ? s * 32768 : s * 32767, i * 2);
  }
  return buf;
}
function pcmToWav(pcm, sampleRate) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
var VITS_SPEC = {
  files: TTS_MODEL_FILES,
  workerPaths: (dir) => ({
    model: join3(dir, "model.onnx"),
    lexicon: join3(dir, "lexicon.txt"),
    tokens: join3(dir, "tokens.txt"),
    date: join3(dir, "date.fst"),
    phone: join3(dir, "phone.fst"),
    number: join3(dir, "number.fst")
  }),
  defaultVoice: "suyingxue",
  toSid: voiceToSid
};
var KOKORO_SHARED_FILES = [
  { file: "voices.bin", sha256: "e64a5a581d8c2a350d848f51c3121657cd83aa07ed6109172177345874a7244c" },
  { file: "tokens.txt", sha256: "931ab2df2400cd65d580a22402024c2347ced8ae9ea300e545144b1aacc48e14" },
  { file: "lexicon-us-en.txt", sha256: "7daaab53a181be9885b853a8582bf1838186317e5dadacbcef9c426d6fa0da14" },
  { file: "lexicon-zh.txt", sha256: "11111d8cd695fba2ace1367a1d0a708b586e6ef5c1f9be91da5d7eef129b651c" },
  { file: "espeak-ng-data/phontab", sha256: "886f3fa402cb0ba73d483aa8ad000af47a6b7cc06293c75a97913fba68a530f6" },
  { file: "date-zh.fst", sha256: "eb8aa079ae3cb81d8f4404992f39d61a0cb990947512b5b8d1e54d1f6980e718" },
  { file: "number-zh.fst", sha256: "743f402181fcfebf76cc2f0546b71fa26476e626fbe4e460fb7b4c3a7a8bd5bd" },
  { file: "phone-zh.fst", sha256: "1ac2b6fa56b1442320c4de7db08353bab8963a2b57f365eebcdd3a2d3562f8d7" }
];
var kokoroWorkerPaths = (dir, modelFile) => ({
  model: join3(dir, modelFile),
  voices: join3(dir, "voices.bin"),
  tokens: join3(dir, "tokens.txt"),
  dataDir: join3(dir, "espeak-ng-data"),
  lexicon: [join3(dir, "lexicon-us-en.txt"), join3(dir, "lexicon-zh.txt")].join(","),
  date: join3(dir, "date-zh.fst"),
  phone: join3(dir, "phone-zh.fst"),
  number: join3(dir, "number-zh.fst"),
  lang: ""
});
function kokoroSpec(model) {
  const main = model === "fp32" ? { file: "model.onnx", revision: "914313412b607d95400bcd12446233fbd1248801", sha256: "acc4adc175b9d9986106cd20060329673ad5a2e12ef3c557d2d3745b694f8b38" } : { file: "model.int8.onnx", revision: "155831f1b4ba23b1f5c058be6a61df90cefb2a37", sha256: "bda15858163726a492d02a9a727bc263551b86ac77f90812c4b30ff41d380e26" };
  return {
    files: [main, ...KOKORO_SHARED_FILES.map((f) => ({ ...f, revision: main.revision }))],
    workerPaths: (dir) => kokoroWorkerPaths(dir, main.file),
    defaultVoice: "zf_xiaobei",
    toSid: kokoroVoiceToSid
  };
}
var CALL_TIMEOUT_MS = 12e4;
function createSherpaLocalEngine(options) {
  const { cacheDir, modelHost, allowCustomHost, broadcast } = options;
  let downloadProgress = null;
  const trackedBroadcast = (event, payload) => {
    if (event === "asr-progress" && payload && typeof payload === "object") {
      const pr = payload;
      if (typeof pr.file === "string" && typeof pr.percent === "number") {
        downloadProgress = { file: pr.file, percent: Math.min(100, Math.max(0, pr.percent)) };
      }
    }
    broadcast(event, payload);
  };
  const kokoroModel = options.model ?? "int8";
  const spec = options.kind === "kokoro" ? kokoroSpec(kokoroModel) : VITS_SPEC;
  const repoName = options.kind === "kokoro" ? kokoroModelDir(kokoroModel) : TTS_MODEL_REPO;
  const repoDir = join3(cacheDir, repoName);
  const workerPath = fileURLToPath2(new URL("./tts-vits-worker.cjs", import.meta.url));
  let child = null;
  let childInit = false;
  let closed = false;
  const dlAbort = new AbortController();
  let starting = false;
  let initInterrupted = false;
  const respawnChild = async (userInterrupt = false) => {
    if (starting && userInterrupt) initInterrupted = true;
    if (child) {
      child.kill();
      child = null;
    }
    childInit = false;
    if (!starting) ready = null;
  };
  let voice = spec.defaultVoice;
  let speed = 1;
  let ready = null;
  let engineLoading = false;
  let engineError;
  let engineErrorCode;
  let nextId = 1;
  const pending = /* @__PURE__ */ new Map();
  const call = (msg, timeoutMs = CALL_TIMEOUT_MS) => new Promise((resolve, reject) => {
    if (!child) {
      reject(new Error("tts child not running"));
      return;
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      if (!pending.delete(id)) return;
      reject(new Error(`tts child call timeout: ${String(msg.type)}`));
      if (msg.type !== "close") void respawnChild();
    }, timeoutMs);
    pending.set(id, {
      owner: child,
      resolve: (r) => (clearTimeout(timer), resolve(r)),
      reject: (e) => (clearTimeout(timer), reject(e))
    });
    child.send({ id, ...msg });
  });
  const rejectAll = (e, owner) => {
    for (const [id, p2] of pending) {
      if (owner && p2.owner !== owner) continue;
      pending.delete(id);
      p2.reject(e);
    }
  };
  let initFailUntil = 0;
  let initFailError = null;
  const initCooldownMs = options.initFailureCooldownMs ?? 6e4;
  const ensureReady = () => {
    if (ready && child) return ready;
    if (ready && !child && !starting) ready = null;
    if (Date.now() < initFailUntil) {
      return Promise.reject(initFailError ?? new Error("local TTS engine is in failure cooldown"));
    }
    if (!ready) {
      ready = (async () => {
        starting = true;
        initInterrupted = false;
        engineLoading = true;
        engineError = void 0;
        engineErrorCode = void 0;
        downloadProgress = null;
        try {
          if (closed) return;
          if (!child || !childInit) {
            for (const f of spec.files) {
              const ok = await ensureModelFile({
                repo: repoName,
                repoDir,
                spec: f,
                primaryHost: modelHost(),
                allowCustomHost,
                broadcast: trackedBroadcast,
                signal: dlAbort.signal
              });
              if (closed) return;
              if (!ok) throw new Error("local TTS model download/verify failed: " + f.file);
            }
            if (options.kind === "kokoro") {
              const treeOk = await ensureModelTree({
                repo: repoName,
                repoDir,
                subdir: "espeak-ng-data",
                primaryHost: modelHost(),
                allowCustomHost,
                broadcast: trackedBroadcast,
                signal: dlAbort.signal,
                // I-3：本地完整则 0 网络；无清单的旧缓存以哨兵 + 文件数兜底。
                // 取上游整树文件数（HF API 实测 int8/fp32 均 355）：低于它一律联网补全，半成品树不会被误判完整。
                sentinel: "espeak-ng-data/phontab",
                minFiles: 355
              });
              if (closed) return;
              if (!treeOk) throw new Error("local TTS model download failed: espeak-ng-data");
            }
            if (!child) {
              const runtime = options.kind === "kokoro" ? resolveNativeRuntime() : { env: process.env };
              if (!runtime) throw new NativeRuntimeUnavailableError();
              child = fork(workerPath, [], {
                stdio: ["ignore", "ignore", "pipe", "ipc"],
                ...runtime.execPath ? { execPath: runtime.execPath, env: runtime.env } : {}
              });
              const me = child;
              let stderrTail = "";
              child.stderr?.on("data", (chunk) => {
                stderrTail += String(chunk);
                const lines = stderrTail.split("\n");
                stderrTail = lines.pop() ?? "";
                for (const line of lines) {
                  const s = line.trim();
                  if (!s) continue;
                  if (/Skip unknown phonemes/.test(s)) continue;
                  console.error(`[tts-worker:${options.kind}] ${s}`);
                }
              });
              child.on("message", (m) => {
                const p2 = pending.get(m.id);
                if (!p2) return;
                pending.delete(m.id);
                if (m.ok) p2.resolve(m);
                else p2.reject(new Error(m.error ?? "tts child error"));
              });
              child.on("error", (e) => {
                rejectAll(e instanceof Error ? e : new Error(String(e)), me);
                if (child !== me) return;
                child = null;
                childInit = false;
                if (!starting) ready = null;
              });
              child.on("exit", (code) => {
                rejectAll(new Error(`tts child exited with code ${code}`), me);
                if (child !== me) return;
                child = null;
                childInit = false;
                if (!starting) ready = null;
              });
            }
            if (!childInit) {
              const init = await call({ type: "init", kind: options.kind, paths: spec.workerPaths(repoDir) });
              if (closed) return;
              if (!init.ok) throw new Error(init.error ?? "tts child init failed");
              childInit = true;
            }
          }
          broadcast("tts-ready", { engine: options.kind, worker: true });
        } catch (e) {
          engineError = e instanceof Error ? e.message : String(e);
          engineErrorCode = e instanceof NativeRuntimeUnavailableError ? e.code : void 0;
          throw e;
        } finally {
          engineLoading = false;
          starting = false;
          downloadProgress = null;
        }
      })().then(
        (v) => {
          return v;
        },
        (e) => {
          ready = null;
          if (!initInterrupted && !closed) {
            initFailUntil = Date.now() + initCooldownMs;
            initFailError = e instanceof Error ? e : new Error(String(e));
          }
          throw e;
        }
      );
    }
    return ready;
  };
  return {
    mime: "audio/wav",
    updateVoice(nextVoice, nextRate) {
      voice = nextVoice || voice;
      if (typeof nextRate === "number" && Number.isFinite(nextRate)) {
        speed = Math.min(2, Math.max(0.5, nextRate));
      }
    },
    status() {
      const files = spec.files.map((f) => {
        const p2 = join3(repoDir, f.file);
        let exists = false;
        let size = 0;
        try {
          const st = statSync2(p2);
          exists = st.isFile();
          size = st.size;
        } catch {
        }
        return { name: f.file, exists, size };
      });
      return {
        engine: options.kind,
        ready: childInit === true,
        loading: engineLoading,
        error: engineError,
        errorCode: engineErrorCode,
        progress: downloadProgress ?? void 0,
        local: {
          repo: repoName,
          ready: files.every((f) => f.exists),
          loading: engineLoading,
          error: engineError,
          files
        }
      };
    },
    // 设置面板「下载」按钮：无文本也触发模型下载 + 子进程初始化（与首次合成路径一致）。
    prepare: () => {
      initFailUntil = 0;
      initFailError = null;
      return ensureReady();
    },
    async synthesize(text, opts = {}) {
      if (closed) throw new Error("local TTS engine closed");
      await ensureReady();
      if (closed) throw new Error("local TTS engine closed");
      const sid = spec.toSid(opts.voice ?? voice);
      const spd = typeof opts.rate === "number" && Number.isFinite(opts.rate) ? Math.min(2, Math.max(0.5, opts.rate)) : speed;
      const segments = parseEmotionTags(text);
      if (segments.length === 0) {
        return Buffer.alloc(0);
      }
      const chunks = [];
      let resolvedSampleRate = 0;
      let needsRespawn = true;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const preBreak = seg.preBreakMs ?? 0;
        let res = await call({ type: "synth", text: seg.text, sid, speed: spd });
        if (!res.ok && /Aborted/.test(res.error ?? "") && needsRespawn) {
          await respawnChild();
          res = await call({ type: "synth", text: seg.text, sid, speed: spd });
          needsRespawn = false;
        }
        if (!res.ok) throw new Error(res.error ?? "local TTS synthesis failed");
        if (typeof res.samples !== "string" || res.samples.length === 0) continue;
        const bytes = Buffer.from(res.samples, "base64");
        const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
        if (samples.length === 0) continue;
        const sr = res.sampleRate || 16e3;
        if (!resolvedSampleRate) resolvedSampleRate = sr;
        if (seg.whisper) {
          for (let j = 0; j < samples.length; j++) samples[j] *= 0.5;
        }
        chunks.push(samples);
        if (preBreak > 0 && resolvedSampleRate) {
          chunks.push(new Float32Array(Math.round(resolvedSampleRate * preBreak / 1e3)));
        }
      }
      if (chunks.length === 0) {
        return Buffer.alloc(0);
      }
      const total = chunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.length;
      }
      return pcmToWav(floatToPcm16(merged), resolvedSampleRate || 16e3);
    },
    async close() {
      closed = true;
      dlAbort.abort();
      const c = child;
      if (c) {
        try {
          await call({ type: "close" }, 100);
        } catch {
        }
        try {
          c.kill();
        } catch {
        }
      }
      child = null;
      childInit = false;
      ready = null;
    },
    interrupt() {
      void respawnChild(true);
    }
  };
}
function createSherpaVitsEngine(options) {
  return createSherpaLocalEngine({ ...options, kind: "vits" });
}
function createSherpaKokoroEngine(options) {
  return createSherpaLocalEngine({ ...options, kind: "kokoro" });
}

// src/strings.ts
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

// src/llm-correct.ts
async function correctText(ctx, text, lang) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) return text;
  try {
    const llm = ctx?.get?.("llm");
    const sel = ctx?.get?.("agentDefaultModel")?.currentSelection?.();
    if (!llm || typeof llm.stream !== "function") return text;
    if (!sel?.provider || !sel?.model) return text;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error("llm correction timeout")), 1e4);
    const maxAllowed = Math.max(trimmed.length * 3, trimmed.length + 24);
    let out = "";
    try {
      const stream = llm.stream({
        provider: sel.provider,
        model: sel.model,
        system: correctionSystem(lang),
        signal: ac.signal,
        messages: [{ role: "user", content: [{ type: "text", text: trimmed }] }]
      });
      for await (const chunk of stream) {
        if (chunk && chunk.type === "text-delta" && typeof chunk.text === "string") {
          out += chunk.text;
          if (out.length > maxAllowed + 32) {
            ac.abort(new Error("llm correction output exceeded max length"));
            return text;
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }
    return applyCorrectionGuards(text, out);
  } catch (e) {
    console.warn(`[dsh-voice-mode] llm correction failed: ${redactSecrets(e)}`);
    return text;
  }
}

// src/audio-format.ts
function sniffAudioMime2(buf, fallback) {
  if (buf.length === 0) return fallback;
  if (buf[0] === 255) {
    if (buf.length >= 7 && (buf[1] & 246) === 240) return "audio/aac";
    if (buf.length >= 3 && (buf[1] & 224) === 224 && (buf[1] & 24) !== 8 && ((buf[1] & 6) === 2 || (buf[1] & 6) === 4) && (buf[2] & 240) !== 240 && (buf[2] & 12) !== 12) {
      return "audio/mpeg";
    }
    return fallback;
  }
  return sniffAudioMime(buf) ?? fallback;
}

// src/online-tts.ts
var CUSTOM_PRESET_ID = "custom";
var trim = (v) => typeof v === "string" ? v.trim() : "";
function lookupPreset(presetId) {
  const id = trim(presetId);
  if (!id || id === CUSTOM_PRESET_ID) return null;
  return Object.hasOwn(OPENAI_PRESETS, id) ? OPENAI_PRESETS[id] : null;
}
function resolveOnlineTts(overrides, config) {
  const preset = lookupPreset(overrides.presetId);
  const settingBase = trim(overrides.baseUrl);
  const presetBase = trim(preset?.baseUrl);
  const configBase = trim(config.baseUrl);
  const baseUrl = settingBase || presetBase || configBase;
  const settingModel = trim(overrides.model);
  const presetModel = trim(preset?.model);
  const configModel = trim(config.model);
  const model = settingModel || presetModel || configModel;
  const settingVoice = trim(overrides.voice);
  const presetVoice = trim(preset?.voice);
  const configVoice = trim(config.voice);
  const voice = settingVoice || presetVoice || configVoice;
  const settingKey = trim(overrides.apiKey);
  const presetId = trim(overrides.presetId);
  const settingsPresetKey = preset !== null && presetId && Object.hasOwn(overrides.apiKeys ?? {}, presetId) && typeof overrides.apiKeys?.[presetId] === "string" ? trim(overrides.apiKeys?.[presetId]) : "";
  const presetKey = presetId && presetId !== "__proto__" && presetId !== "constructor" && presetId !== "prototype" && config.apiKeys && Object.hasOwn(config.apiKeys, presetId) && typeof config.apiKeys[presetId] === "string" ? trim(config.apiKeys[presetId]) : "";
  const configKey = trim(config.apiKey);
  const apiKey = settingsPresetKey || settingKey || presetKey || configKey;
  return {
    presetId,
    baseUrl,
    model,
    voice,
    apiKey,
    from: {
      baseUrl: settingBase ? "settings" : presetBase ? "preset" : configBase ? "config" : "none",
      model: settingModel ? "settings" : presetModel ? "preset" : configModel ? "config" : "none",
      voice: settingVoice ? "settings" : presetVoice ? "preset" : configVoice ? "config" : "none",
      apiKey: settingsPresetKey ? "settingsPreset" : settingKey ? "settings" : presetKey ? "presetKey" : configKey ? "configKey" : "none"
    }
  };
}

// src/tts-openai.ts
var MIME = { mp3: "audio/mpeg", wav: "audio/wav" };
var MAX_AUDIO_BYTES2 = 16 * 1024 * 1024;
var MAX_ERROR_BYTES2 = 8 * 1024;
async function readResponseBytes(res, maxBytes, truncate) {
  const lenHeader = Number(res.headers.get("content-length") ?? 0);
  if (!truncate && Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    await res.body?.cancel().catch(() => void 0);
    throw new OpenAiTtsError("openai_too_large", `audio response exceeds ${maxBytes} bytes`);
  }
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        if (total + value.byteLength > maxBytes) {
          if (truncate) {
            const take = maxBytes - total;
            if (take > 0) chunks.push(value.subarray(0, take));
            await reader.cancel().catch(() => void 0);
            break;
          }
          await reader.cancel().catch(() => void 0);
          throw new OpenAiTtsError("openai_too_large", `audio response exceeds ${maxBytes} bytes`);
        }
        chunks.push(value);
        total += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) {
    if (truncate) return buf.subarray(0, maxBytes);
    throw new OpenAiTtsError("openai_too_large", `audio response exceeds ${maxBytes} bytes`);
  }
  return buf;
}
var OpenAiTtsError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "OpenAiTtsError";
    this.code = code;
  }
};
function speechUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new OpenAiTtsError("openai_bad_url", "baseUrl must be http(s)");
  }
  if (url.username || url.password) {
    throw new OpenAiTtsError("openai_bad_url", "baseUrl must not include credentials");
  }
  const noSlash = url.pathname.replace(/\/+$/, "");
  const base = noSlash.endsWith("/audio/speech") ? noSlash.slice(0, -"/audio/speech".length) : noSlash;
  url.pathname = `${base}/audio/speech`;
  return url.toString();
}
var OpenAiTtsEngine = class {
  voice;
  rate;
  url;
  configError;
  format;
  timeoutMs;
  cooldownMs;
  fetchImpl;
  now;
  fallbackEngine = null;
  inflight = /* @__PURE__ */ new Set();
  closed = false;
  downUntil = 0;
  lastError;
  lastMime;
  /** Maya patch: the server rejected `speed` (Maya: "speed must be 1.0") → stop sending it for this engine. */
  speedUnsupported = false;
  options;
  constructor(options) {
    this.options = options;
    let url = null;
    try {
      if (!options.baseUrl.trim() || !options.model.trim()) throw new OpenAiTtsError("openai_not_configured", "openaiTts.baseUrl and openaiTts.model are required");
      url = speechUrl(options.baseUrl);
    } catch (e) {
      this.configError = e instanceof OpenAiTtsError ? e : new OpenAiTtsError("openai_bad_url", String(e));
    }
    this.url = url;
    this.lastError = this.configError;
    this.voice = options.voice;
    this.format = options.responseFormat ?? "mp3";
    this.timeoutMs = options.timeoutMs ?? 8e3;
    this.cooldownMs = options.cooldownMs ?? 3e4;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.lastMime = MIME[this.format];
  }
  /** 最近一次成功合成所用格式（远程或回退引擎的 MIME 可能不同；并发请用 synthesizeWithMime）。 */
  get mime() {
    return this.lastMime;
  }
  updateVoice(voice, rate) {
    this.voice = voice.trim() || this.options.voice;
    if (rate !== void 0 && Number.isFinite(rate)) this.rate = rate;
  }
  async synthesize(text, options = {}) {
    return (await this.synthesizeWithMime(text, options)).buf;
  }
  /** 合成并**随结果返回**本句专属 MIME（B6：不从共享 this.lastMime 事后回读，并发异构容器不串味）。 */
  async synthesizeWithMime(text, options = {}) {
    if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
    const input = stripEmotionTags(text).replace(/\s+/g, " ").trim();
    if (input === "") return { buf: Buffer.alloc(0), mime: this.lastMime };
    if (this.now() >= this.downUntil && !this.options.health?.isDown()) {
      try {
        const res = await this.remote(input, options);
        this.lastError = void 0;
        this.options.health?.report(true);
        return res;
      } catch (e) {
        if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
        if (e.name === "AbortError" && !(e instanceof OpenAiTtsError)) throw e;
        const err = e instanceof OpenAiTtsError ? e : new OpenAiTtsError("openai_unreachable", String(e));
        this.lastError = err;
        this.options.health?.report(false, err);
        this.downUntil = this.now() + this.cooldownMs;
        if (!this.options.fallback) throw err;
        console.warn(`[dsh-voice-mode] remote TTS failed, using the local fallback for ${this.cooldownMs} ms: ${redactSecrets(err)}`);
      }
    }
    if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
    return this.viaFallback(text, options);
  }
  async remote(input, options) {
    if (this.url === null) throw this.configError;
    const body = {
      model: this.options.model,
      input,
      response_format: this.format
    };
    const voice = (options.voice || this.voice || "").trim();
    if (voice) body.voice = voice;
    const rate = options.rate ?? this.rate;
    if (rate !== void 0 && rate > 0 && rate !== 1 && !this.speedUnsupported) body.speed = rate;
    const instructions = options.instructions || this.options.instructions;
    if (instructions) body.instructions = instructions;
    const headers = { "content-type": "application/json" };
    if (this.options.apiKey) headers.authorization = `Bearer ${this.options.apiKey}`;
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, this.timeoutMs);
    this.inflight.add(ac);
    try {
      const res = await this.fetchImpl(this.url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: ac.signal,
        redirect: "error"
      });
      if (!res.ok) {
        const rawErr = await readResponseBytes(res, MAX_ERROR_BYTES2, true).then((b) => b.toString("utf8"), () => "");
        if (res.status === 400 && body.speed !== void 0 && /speed/i.test(rawErr)) {
          this.speedUnsupported = true;
          console.warn("[dsh-voice-mode] remote TTS rejected `speed`; sending requests without it from now on");
          return await this.remote(input, options);
        }
        const detail = redactBodySnippet(rawErr);
        throw new OpenAiTtsError("openai_http_error", `HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
      }
      const ctype = (res.headers.get("content-type") ?? "").toLowerCase();
      const buf = await readResponseBytes(res, MAX_AUDIO_BYTES2, false);
      if (buf.length === 0) throw new OpenAiTtsError("openai_empty_audio", "empty audio");
      const sniffed = sniffAudioMime2(buf, "");
      let mime;
      if (sniffed) {
        mime = sniffed;
      } else if (ctype.startsWith("audio/")) {
        const head = buf.subarray(0, 64).toString("utf8").trimStart();
        if (head.startsWith("<") || head.startsWith("{") || head.startsWith("[")) {
          throw new OpenAiTtsError("openai_bad_payload", "audio content-type but textual body");
        }
        mime = ctype.split(";")[0].trim();
      } else {
        throw new OpenAiTtsError("openai_bad_payload", `non-audio response (content-type: ${ctype || "none"})`);
      }
      this.lastMime = mime;
      return { buf, mime };
    } catch (e) {
      if (timedOut) throw new OpenAiTtsError("openai_timeout", `no audio within ${this.timeoutMs} ms`);
      throw e;
    } finally {
      clearTimeout(timer);
      this.inflight.delete(ac);
    }
  }
  async viaFallback(text, options) {
    if (this.closed) throw new OpenAiTtsError("openai_closed", "remote TTS engine closed");
    if (!this.options.fallback) {
      throw this.lastError ?? new OpenAiTtsError("openai_unreachable", "remote TTS unavailable");
    }
    this.fallbackEngine ??= this.options.fallback();
    const fb = this.fallbackEngine;
    const rateOpt = { rate: options.rate ?? this.rate };
    const res = fb.synthesizeWithMime ? await fb.synthesizeWithMime(text, rateOpt) : { buf: await fb.synthesize(text, rateOpt), mime: fb.mime };
    this.lastMime = res.mime;
    return res;
  }
  interrupt() {
    for (const ac of this.inflight) ac.abort();
    this.inflight.clear();
    this.fallbackEngine?.interrupt?.();
  }
  status() {
    const fallingBack = this.now() < this.downUntil;
    return {
      engine: "openai",
      // 未配置（baseUrl/model 缺失）即非就绪：ready 与 error 必须一致，
      // 不得出现 ready=true 却带 openai_not_configured 的矛盾态。
      ready: !fallingBack && !this.configError,
      loading: false,
      error: this.lastError?.message,
      errorCode: this.lastError?.code,
      // 2026-11-20 UX：只回布尔——状态卡据此提示「缺 API Key」，绝不回传 key。
      keyPresent: Boolean(this.options.apiKey && this.options.apiKey.trim().length > 0),
      ...this.speedUnsupported ? { speedUnsupported: true } : {}
      // Maya patch C1
    };
  }
  async close() {
    this.closed = true;
    this.interrupt();
    const fb = this.fallbackEngine;
    this.fallbackEngine = null;
    await fb?.close();
  }
};
function presetRequiresKey(presetId) {
  if (!presetId) return false;
  if (!Object.prototype.hasOwnProperty.call(OPENAI_PRESETS, presetId)) return false;
  return !presetId.startsWith("selfhosted-");
}
var SILICONFLOW_SYSTEM_VOICES2 = ["alex", "benjamin", "charles", "david", "anna", "bella", "claire", "diana"];
var OPENAI_API_VOICES2 = ["alloy", "ash", "ballad", "coral", "echo", "fable", "marin", "cedar", "nova", "onyx", "sage", "shimmer"];
var OPENAI_PRESETS = {
  "siliconflow-cosyvoice2": {
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "FunAudioLLM/CosyVoice2-0.5B",
    voice: "FunAudioLLM/CosyVoice2-0.5B:alex",
    voices: SILICONFLOW_SYSTEM_VOICES2.map((v) => `FunAudioLLM/CosyVoice2-0.5B:${v}`)
  },
  "siliconflow-fish": {
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "fishaudio/fish-speech-1.5",
    voice: "fishaudio/fish-speech-1.5:anna",
    voices: SILICONFLOW_SYSTEM_VOICES2.map((v) => `fishaudio/fish-speech-1.5:${v}`)
  },
  // OpenRouter 官方 TTS 文档（2026-05-01 公告）：POST /api/v1/audio/speech，
  // 示例模型 slug 为带日期的 `openai/gpt-4o-mini-tts-2025-12-15`、voice `alloy`、response_format mp3。
  // OpenRouter 透传 OpenAI 语音名，故沿用 OpenAI 全量音色表。
  "openrouter-openai": {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini-tts-2025-12-15",
    voice: "alloy",
    voices: [...OPENAI_API_VOICES2]
  },
  // OpenAI 官方（docs: /v1/audio/speech，模型 gpt-4o-mini-tts，官方推荐 marin/cedar 音质最佳）。
  "openai-official": {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini-tts",
    voice: "marin",
    voices: [...OPENAI_API_VOICES2]
  },
  // 自建示例（本机地址为占位；无鉴权时 key 留空即可）：
  //   Kokoro-FastAPI / LocalAI 的 OpenAI 兼容面，Kokoro 音色名取自本插件本地目录（zf_xiaobei 等）。
  //   仅收录命名中文音色（与本地 Kokoro 一致）；其余 100+ 数字 sid 音色走「自定义手输」。
  "selfhosted-kokoro": {
    baseUrl: "http://127.0.0.1:8880/v1",
    model: "kokoro",
    voice: "zf_xiaobei",
    voices: ["zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi"]
  },
  // Groq 官方 API Reference「Create speech」：POST /openai/v1/audio/speech（base 为
  // https://api.groq.com/openai/v1），模型 playai-tts，音色列表形如 Fritz-PlayAI。
  // 注意（2026-11-20 核实）：上游已有仓库把 playai-tts 标记为 decommissioned 并迁移到 Orpheus；
  // 此处仅保留文档示例音色 + 自定义手输，若 Groq 下线该模型，用户切 Orpheus 端点手填即可。
  "groq-playai": {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "playai-tts",
    voice: "Fritz-PlayAI",
    voices: ["Fritz-PlayAI"]
  },
  //   vLLM-Omni（ADR-0013 实测过 VoxCPM2 / Qwen3-TTS 部署）。音色名取决于部署的模型，保留默认 + 手输。
  "selfhosted-vllm": {
    baseUrl: "http://127.0.0.1:8000/v1",
    model: "tts-1",
    voice: "default",
    voices: ["default"]
  }
};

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

// src/tts-maya-stream.ts
var MayaStreamError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "MayaStreamError";
    this.code = code;
  }
};
var WS_OPEN = 1;
var BYTES_PER_MS = MAYA_SAMPLE_RATE * 2 / 1e3;
function mayaStreamUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  if (url.protocol === "http:") url.protocol = "ws:";
  else if (url.protocol === "https:") url.protocol = "wss:";
  else if (url.protocol !== "ws:" && url.protocol !== "wss:") throw new MayaStreamError("maya_bad_url", "baseUrl must be http(s) or ws(s)");
  if (url.username || url.password) throw new MayaStreamError("maya_bad_url", "baseUrl must not include credentials");
  let path = url.pathname.replace(/\/+$/, "");
  if (path.endsWith("/tts/stream")) path = path.slice(0, -"/tts/stream".length);
  if (path.endsWith("/audio/speech")) path = path.slice(0, -"/audio/speech".length);
  url.pathname = `${path}/tts/stream`;
  url.search = "";
  url.hash = "";
  return url.toString();
}
function defaultSocketFactory() {
  const WS = globalThis.WebSocket;
  if (typeof WS !== "function") return null;
  return (url, headers, dispatcher) => {
    const init = {};
    if (Object.keys(headers).length > 0) init.headers = headers;
    if (dispatcher) init.dispatcher = dispatcher;
    return Object.keys(init).length > 0 ? new WS(url, init) : new WS(url);
  };
}
var MayaStreamTtsEngine = class {
  voice;
  options;
  http;
  factory;
  firstAudioTimeoutMs;
  idleTimeoutMs;
  cooldownMs;
  leadMs;
  segmentMs;
  now;
  sock = null;
  opening = null;
  contexts = /* @__PURE__ */ new Map();
  nextId = 0;
  downUntil = 0;
  closed = false;
  warnedNoSocket = false;
  /** Last stream failure (diagnostics / tests; the status card shows the HTTP engine's state). */
  lastStreamError;
  /** Sockets opened so far (tests assert reuse). */
  socketsOpened = 0;
  constructor(options) {
    this.options = options;
    this.http = options.http;
    this.voice = options.voice;
    this.factory = options.createSocket === void 0 ? defaultSocketFactory() : options.createSocket;
    this.firstAudioTimeoutMs = options.firstAudioTimeoutMs ?? 3e3;
    this.idleTimeoutMs = options.idleTimeoutMs ?? 3e3;
    this.cooldownMs = options.cooldownMs ?? 3e4;
    this.leadMs = options.leadMs ?? 400;
    this.segmentMs = options.segmentMs ?? 320;
    this.now = options.now ?? Date.now;
    if (options.prewarm && this.factory) void this.ensureSocket().catch(() => void 0);
  }
  get mime() {
    return this.http.mime;
  }
  updateVoice(voice, rate) {
    this.voice = voice.trim() || this.options.voice;
    this.http.updateVoice(voice, rate);
  }
  synthesize(text, options) {
    return this.http.synthesize(text, options);
  }
  /** Whole-sentence synthesis (settings preview): the HTTP engine. */
  async synthesizeWithMime(text, options = {}) {
    if (this.http.synthesizeWithMime) return this.http.synthesizeWithMime(text, options);
    return { buf: await this.http.synthesize(text, options), mime: this.http.mime };
  }
  /**
   * Stream one sentence. Returns null when its audio went out through `onChunk` (at least one chunk), or a
   * whole-sentence result (HTTP fallback, or empty audio). Throws an AbortError when interrupted.
   */
  async synthesizeStreaming(text, onChunk, options = {}) {
    if (this.closed) throw new MayaStreamError("maya_closed", "stream TTS engine closed");
    const input = stripEmotionTags(text).replace(/\s+/g, " ").trim();
    if (input === "") return { buf: Buffer.alloc(0), mime: "audio/wav" };
    if (!this.factory) {
      if (!this.warnedNoSocket) {
        this.warnedNoSocket = true;
        console.warn("[dsh-voice-mode] no WebSocket in this Node runtime (needs Node 22+): Maya streaming off, using /audio/speech");
      }
      return this.viaHttp(text, options);
    }
    if (this.now() < this.downUntil || this.options.health?.isDown()) return this.viaHttp(text, options);
    const voice = (options.voice || this.voice || "").trim();
    let emitted = 0;
    try {
      await this.stream(input, voice, (wav) => {
        const ok = onChunk({ buf: wav, mime: "audio/wav" });
        if (ok) emitted++;
        return ok;
      });
      this.options.health?.report(true);
      return emitted > 0 ? null : { buf: Buffer.alloc(0), mime: "audio/wav" };
    } catch (e) {
      if (this.closed) throw new MayaStreamError("maya_closed", "stream TTS engine closed");
      if (e.name === "AbortError") throw e;
      const err = e instanceof MayaStreamError ? e : new MayaStreamError("maya_ws_failed", String(e));
      this.lastStreamError = err;
      this.options.health?.report(false, err);
      if (emitted > 0) {
        console.warn(`[dsh-voice-mode] Maya stream broke mid-sentence; the sentence ends early: ${redactSecrets(err)}`);
        return null;
      }
      this.downUntil = this.now() + this.cooldownMs;
      console.warn(`[dsh-voice-mode] Maya stream failed, using /audio/speech for ${this.cooldownMs} ms: ${redactSecrets(err)}`);
      return this.viaHttp(text, options);
    }
  }
  async viaHttp(text, options) {
    if (this.closed) throw new MayaStreamError("maya_closed", "stream TTS engine closed");
    return this.synthesizeWithMime(text, options);
  }
  ensureSocket() {
    if (this.sock && this.sock.readyState === WS_OPEN) return Promise.resolve(this.sock);
    if (this.opening) return this.opening;
    if (!this.factory) return Promise.reject(new MayaStreamError("maya_no_websocket", "no WebSocket available"));
    const guard = this.options.guard;
    if (!guard) return this.openSocket(this.factory);
    const factory = this.factory;
    const checked = guard(this.options.wsUrl).then(
      (g) => {
        if (this.closed) throw new MayaStreamError("maya_closed", "stream TTS engine closed");
        return this.openSocket(factory, g.dispatcher);
      },
      (e) => {
        const code = e?.code;
        throw new MayaStreamError(code === "host_not_allowed" ? "host_not_allowed" : "maya_ws_failed", String(e));
      }
    );
    this.opening = checked;
    const clear = () => {
      if (this.opening === checked) this.opening = null;
    };
    checked.then(clear, clear);
    return checked;
  }
  openSocket(factory, dispatcher) {
    const headers = {};
    if (this.options.apiKey) headers.authorization = `Bearer ${this.options.apiKey}`;
    let sock;
    try {
      sock = dispatcher ? factory(this.options.wsUrl, headers, dispatcher) : factory(this.options.wsUrl, headers);
    } catch (e) {
      return Promise.reject(new MayaStreamError("maya_ws_failed", String(e)));
    }
    this.socketsOpened++;
    sock.binaryType = "arraybuffer";
    const opening = new Promise((resolve, reject) => {
      let opened = false;
      sock.onopen = () => {
        opened = true;
        if (this.closed) {
          sock.close();
          reject(new MayaStreamError("maya_closed", "stream TTS engine closed"));
          return;
        }
        this.sock = sock;
        resolve(sock);
      };
      sock.onmessage = (ev) => this.onMessage(ev.data);
      const lost = (why) => {
        if (this.sock === sock) this.sock = null;
        if (!opened) reject(new MayaStreamError("maya_ws_failed", why));
        opened = true;
        for (const ctx of [...this.contexts.values()]) ctx.fail(new MayaStreamError("maya_ws_closed", why));
      };
      sock.onerror = () => lost("WebSocket error");
      sock.onclose = () => lost("WebSocket closed");
    });
    this.opening = opening;
    const clear = () => {
      if (this.opening === opening) this.opening = null;
    };
    opening.then(clear, clear);
    return opening;
  }
  onMessage(data) {
    if (typeof data === "string") {
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      const cid2 = typeof msg.context_id === "string" ? msg.context_id : null;
      const ctx = cid2 === null ? void 0 : this.contexts.get(cid2);
      if (msg.type === "metadata") {
        if (msg.sample_rate !== MAYA_SAMPLE_RATE || msg.encoding !== "pcm_s16le" || (msg.channels ?? 1) !== 1) {
          console.warn(`[dsh-voice-mode] Maya stream metadata is not 24 kHz mono pcm_s16le; streaming off for ${this.cooldownMs} ms`);
          this.downUntil = this.now() + this.cooldownMs;
          for (const c of [...this.contexts.values()]) c.fail(new MayaStreamError("maya_bad_format", "unexpected stream format"));
          this.sock?.close();
        }
        return;
      }
      if (!ctx) return;
      if (msg.type === "audio" && typeof msg.audio === "string") ctx.audio(new Uint8Array(Buffer.from(msg.audio, "base64")));
      else if (msg.type === "end") ctx.end(typeof msg.reason === "string" ? msg.reason : "");
      else if (msg.type === "error") ctx.fail(new MayaStreamError(`maya_${typeof msg.code === "string" ? msg.code : "error"}`, typeof msg.error === "string" ? msg.error : "stream error"));
      return;
    }
    let bytes = null;
    if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
    else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (!bytes || bytes.length < 4) return;
    const n = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
    if (4 + n > bytes.length) return;
    const cid = Buffer.from(bytes.subarray(4, 4 + n)).toString("utf8");
    this.contexts.get(cid)?.audio(bytes.subarray(4 + n));
  }
  /** Run one speak context; `deliver` gets ordered WAV segments and returns false to stop. */
  stream(text, voice, deliver) {
    const cid = `dsh${++this.nextId}`;
    return new Promise((resolve, reject) => {
      let done = false;
      let pending = [];
      let pendingBytes = 0;
      let carry = null;
      let emittedBytes = 0;
      let firstEmitAt = 0;
      let timer = null;
      const arm = (ms, code, why) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          this.sendCancel(cid);
          settle(new MayaStreamError(code, why));
        }, ms);
      };
      const settle = (err) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        this.contexts.delete(cid);
        if (err) reject(err);
        else resolve();
      };
      const flush = () => {
        if (pendingBytes === 0) return true;
        const pcm = new Uint8Array(pendingBytes);
        let off = 0;
        for (const p2 of pending) {
          pcm.set(p2, off);
          off += p2.length;
        }
        pending = [];
        pendingBytes = 0;
        if (firstEmitAt === 0) firstEmitAt = this.now();
        emittedBytes += pcm.length;
        const wav = pcm16ToWav(pcm);
        if (deliver(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength))) return true;
        this.sendCancel(cid);
        settle(abortError());
        return false;
      };
      const ctx = {
        audio: (raw) => {
          if (done || raw.length === 0) return;
          let pcm = raw;
          if (carry) {
            const joined = new Uint8Array(carry.length + raw.length);
            joined.set(carry);
            joined.set(raw, carry.length);
            pcm = joined;
            carry = null;
          }
          if (pcm.length % 2 === 1) {
            carry = pcm.slice(pcm.length - 1);
            pcm = pcm.subarray(0, pcm.length - 1);
          }
          if (pcm.length === 0) return;
          pending.push(pcm.slice());
          pendingBytes += pcm.length;
          arm(this.idleTimeoutMs, "maya_ws_stalled", `no audio for ${this.idleTimeoutMs} ms`);
          const leadMs = emittedBytes / BYTES_PER_MS - (this.now() - firstEmitAt);
          if (emittedBytes === 0 || leadMs < this.leadMs || pendingBytes / BYTES_PER_MS >= this.segmentMs) flush();
        },
        end: (reason) => {
          if (done) return;
          if (reason === "cancelled") {
            settle(abortError());
            return;
          }
          if (flush()) settle();
        },
        fail: (err) => settle(err)
      };
      this.contexts.set(cid, ctx);
      arm(this.firstAudioTimeoutMs, "maya_ws_timeout", `no audio within ${this.firstAudioTimeoutMs} ms`);
      this.ensureSocket().then(
        (sock) => {
          if (done) return;
          const msg = { type: "speak", context_id: cid, text, binary: true };
          if (voice) msg.voice = voice;
          if (this.options.language) msg.language = this.options.language;
          try {
            sock.send(JSON.stringify(msg));
          } catch (e) {
            settle(new MayaStreamError("maya_ws_failed", String(e)));
          }
        },
        (err) => settle(err instanceof MayaStreamError ? err : new MayaStreamError("maya_ws_failed", String(err)))
      );
    });
  }
  sendCancel(cid) {
    const sock = this.sock;
    if (!sock || sock.readyState !== WS_OPEN) return;
    try {
      sock.send(JSON.stringify({ type: "cancel", context_id: cid }));
    } catch {
    }
  }
  /** Barge-in: cancel every open context now (no chunk is delivered after this). The socket stays open. */
  interrupt() {
    for (const [cid, ctx] of [...this.contexts]) {
      this.sendCancel(cid);
      ctx.fail(abortError());
    }
    this.http.interrupt?.();
  }
  status() {
    return { ...this.http.status?.() ?? { engine: "openai", ready: true, loading: false }, speedUnsupported: true };
  }
  async close() {
    this.closed = true;
    this.interrupt();
    const sock = this.sock;
    this.sock = null;
    try {
      sock?.close();
    } catch {
    }
    await this.http.close();
  }
};
function abortError() {
  const e = new Error("Maya stream interrupted");
  e.name = "AbortError";
  return e;
}

// src/maya-emotion.ts
var MAYA_EMOTION_DEFAULTS = Object.freeze({ enabled: "auto", map: {} });
var TAG_RE2 = /<\s*(\/?)\s*(break\s+\d+\s*ms|whisper|laugh|sigh|emphasis)\s*>/gi;
function clean(v) {
  return typeof v === "string" && v.trim() ? v.trim() : void 0;
}
function planEmotion(text, map) {
  if (typeof text !== "string" || !map || Object.keys(map).length === 0 || !text.includes("<")) return { text };
  const plan = { text };
  let changed = false;
  const out = text.replace(TAG_RE2, (whole, slash, raw) => {
    const name2 = raw.toLowerCase().startsWith("break") ? "break" : raw.toLowerCase();
    const entry = Object.hasOwn(map, name2) ? map[name2] : void 0;
    if (!entry || typeof entry !== "object") return whole;
    changed = true;
    if (!slash && plan.tag === void 0 && (clean(entry.voice) || clean(entry.style) || clean(entry.instructions))) {
      plan.tag = name2;
      plan.voice = clean(entry.voice);
      plan.style = clean(entry.style);
      plan.instructions = clean(entry.instructions);
    }
    if (slash) return " ";
    const say = typeof entry.say === "string" ? entry.say : "";
    return say ? ` ${say} ` : " ";
  });
  if (changed) plan.text = out.replace(/\s+([,.!?…])/g, "$1").replace(/\s{2,}/g, " ").trim();
  return plan;
}
function mayaEmotionActive(cfg, mayaStream) {
  const e = cfg?.enabled ?? MAYA_EMOTION_DEFAULTS.enabled;
  if (!(e === true || e === "auto" && mayaStream)) return false;
  return !!cfg?.map && Object.keys(cfg.map).length > 0;
}
var MayaEmotionEngine = class {
  inner;
  cfg;
  active;
  constructor(inner, cfg, active) {
    this.inner = inner;
    this.cfg = cfg;
    this.active = active;
    if (!inner.synthesizeStreaming) this.synthesizeStreaming = void 0;
    if (!inner.synthesizeWithMime) this.synthesizeWithMime = void 0;
    if (!inner.interrupt) this.interrupt = void 0;
    if (!inner.status) this.status = void 0;
    if (!inner.prepare) this.prepare = void 0;
  }
  get mime() {
    return this.inner.mime;
  }
  /** Per-sentence text and options; identity when inactive or nothing is mapped. */
  plan(text, options = {}) {
    if (!this.active()) return { text, options };
    let p2;
    try {
      p2 = planEmotion(text, this.cfg()?.map);
    } catch {
      return { text, options };
    }
    const opts = { ...options };
    if (p2.voice && !options.voice) opts.voice = p2.voice;
    if (p2.instructions) opts.instructions = p2.instructions;
    return { text: p2.text, options: opts };
  }
  updateVoice(voice, rate) {
    this.inner.updateVoice(voice, rate);
  }
  synthesize(text, options) {
    const p2 = this.plan(text, options);
    return this.inner.synthesize(p2.text, p2.options);
  }
  synthesizeWithMime(text, options) {
    const p2 = this.plan(text, options);
    return this.inner.synthesizeWithMime(p2.text, p2.options);
  }
  synthesizeStreaming(text, onChunk, options) {
    const p2 = this.plan(text, options);
    return this.inner.synthesizeStreaming(p2.text, onChunk, p2.options);
  }
  interrupt() {
    this.inner.interrupt?.();
  }
  close() {
    return this.inner.close();
  }
  status() {
    return this.inner.status();
  }
  prepare() {
    return this.inner.prepare();
  }
};

// src/device-profile.ts
function deviceTuningActive(cfg, remoteAsrOn) {
  const e = cfg?.enabled ?? "auto";
  return e === true || e === "auto" && remoteAsrOn;
}
var DEVICE_TUNING_DEFAULTS = Object.freeze({ enabled: "auto" });

// src/engine-rebuild.ts
function stableApiKeys(m) {
  if (m === null || typeof m !== "object" || Array.isArray(m)) return "";
  const rec = m;
  const keys = Object.keys(rec).filter((k) => typeof rec[k] === "string").sort();
  return JSON.stringify(keys.map((k) => [k, rec[k]]));
}
function engineRebuildReason(prev, next, engineKind, activeKokoroModel) {
  if (next.ttsEngine !== engineKind) return "engine-switch";
  if (engineKind === "mimo" && next.mimoApiKey !== prev.mimoApiKey) return "mimo-key";
  if (engineKind === "kokoro" && next.kokoroModel !== activeKokoroModel) return "kokoro-model";
  if (engineKind === "openai" && (next.openaiPreset !== prev.openaiPreset || next.openaiBaseUrl !== prev.openaiBaseUrl || next.openaiModel !== prev.openaiModel || next.openaiApiKey !== prev.openaiApiKey || stableApiKeys(next.openaiApiKeys) !== stableApiKeys(prev.openaiApiKeys))) {
    return "openai-config";
  }
  return null;
}

// src/settings-view.ts
var SECRET_SETTING_KEYS = ["openaiApiKey", "mimoApiKey", "openaiApiKeys", "remoteAsrApiKey"];
function publicSettingsView(vset, presence, fromConfig) {
  return {
    value: { ...vset, openaiApiKey: "", mimoApiKey: "", openaiApiKeys: {}, remoteAsrApiKey: "" },
    keys: { openaiApiKey: Boolean(presence.openaiApiKey), mimoApiKey: Boolean(presence.mimoApiKey), openaiApiKeys: boolMap(presence.openaiApiKeys), remoteAsrApiKey: Boolean(presence.remoteAsrApiKey) },
    keysFromConfig: {
      openaiApiKey: Boolean(fromConfig?.openaiApiKey),
      mimoApiKey: Boolean(fromConfig?.mimoApiKey),
      openaiApiKeys: boolMap(fromConfig?.openaiApiKeys),
      remoteAsrApiKey: Boolean(fromConfig?.remoteAsrApiKey)
    }
  };
}
function applyClearSecrets(patch, clearList) {
  const { clearSecrets: _ignored, ...rest } = patch;
  if (clearList !== void 0 && !Array.isArray(clearList)) {
    throw new Error("clearSecrets must be an array");
  }
  const list = clearList ?? [];
  const out = { ...rest };
  for (const item of list) {
    if (typeof item !== "string") continue;
    if (!SECRET_SETTING_KEYS.includes(item)) {
      throw new Error(`unknown secret: ${item}`);
    }
    out[item] = item === "openaiApiKeys" ? {} : "";
  }
  return out;
}
function mergePresetApiKeys(existing, patchMap, clearAll = false) {
  const out = {};
  if (!clearAll) {
    const base = readKeyMap(existing);
    for (const id of Object.keys(base)) {
      if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
      const v = base[id];
      if (typeof v === "string" && v.trim().length > 0) out[id] = v.trim();
    }
  }
  const inc = readKeyMap(patchMap);
  for (const id of Object.keys(inc)) {
    if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
    const v = inc[id];
    if (typeof v !== "string") continue;
    if (v.trim().length > 0) out[id] = v.trim();
    else delete out[id];
  }
  return out;
}
function hasSecret(value, ...fallbacks) {
  const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
  return nonEmpty(value) || fallbacks.some(nonEmpty);
}
function boolMap(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
  const out = {};
  for (const k of Object.keys(v)) out[k] = Boolean(v[k]);
  return out;
}
function readKeyMap(v) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
  return v;
}
function buildPresetKeyPresence(settingsMap, configMap) {
  const s = readKeyMap(settingsMap);
  const c = readKeyMap(configMap);
  const ids = /* @__PURE__ */ new Set([...Object.keys(s), ...Object.keys(c)]);
  const presence = {};
  const fromConfig = {};
  for (const id of ids) {
    if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
    presence[id] = hasSecret(s[id], c[id]);
    fromConfig[id] = hasSecret(c[id]);
  }
  return { presence, fromConfig };
}
function buildSettingsGetView(vset, config) {
  const cfgKey = hasSecret(config.openaiTts?.apiKey);
  const cfgMimo = hasSecret(config.mimoTts?.apiKey);
  const presetKeys = buildPresetKeyPresence(vset.openaiApiKeys, config.openaiTts?.apiKeys);
  return publicSettingsView(
    vset,
    {
      openaiApiKey: hasSecret(vset.openaiApiKey, config.openaiTts?.apiKey),
      mimoApiKey: hasSecret(vset.mimoApiKey, config.mimoTts?.apiKey),
      openaiApiKeys: presetKeys.presence,
      remoteAsrApiKey: hasSecret(vset.remoteAsrApiKey, config.remoteAsr?.apiKey)
    },
    { openaiApiKey: cfgKey, mimoApiKey: cfgMimo, openaiApiKeys: presetKeys.fromConfig, remoteAsrApiKey: hasSecret(config.remoteAsr?.apiKey) }
  );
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
function isLocalEngine(value) {
  return isLocalTtsEngine(toCoreTtsKind(value));
}
function usesBilingualSample2(value) {
  return usesBilingualSample(toCoreTtsKind(value));
}

// src/prompts.ts
var ZH = "\u3010\u8BED\u97F3\u6A21\u5F0F\u3011\u5F53\u524D\u56DE\u590D\u4F1A\u88AB\u8BED\u97F3\u6717\u8BFB\uFF0C\u8BF7\u59CB\u7EC8\u7528\u7528\u6237\u6240\u7528\u8BED\u8A00\u3001\u4EE5\u53E3\u8BED\u5316\u7684\u77ED\u53E5\u76F4\u63A5\u56DE\u7B54\uFF0C\u50CF\u9762\u5BF9\u9762\u804A\u5929\u4E00\u6837\u81EA\u7136\uFF0C\u907F\u514D\u4E66\u9762\u8BED\u548C\u957F\u96BE\u53E5\u3002\u4E0D\u8981\u4F7F\u7528\u4EFB\u4F55 Markdown \u6216\u6392\u7248\u7B26\u53F7\uFF08\u661F\u53F7\u3001\u4E0B\u5212\u7EBF\u3001\u53CD\u5F15\u53F7\u3001\u4E95\u53F7\u3001\u5217\u8868\u4E0E\u8868\u683C\u6807\u8BB0\u3001\u4EE3\u7801\u5757\u7B49\uFF09\u3002\u9700\u8981\u5206\u70B9\u8BF4\u660E\u65F6\u7528\u300C\u7B2C\u4E00\u3001\u7B2C\u4E8C\u300D\u6216\u8FDE\u8D2F\u7684\u77ED\u53E5\u8868\u8FBE\uFF1B\u9664\u975E\u7528\u6237\u660E\u786E\u8981\u6C42\uFF0C\u4E0D\u8981\u8F93\u51FA\u4EE3\u7801\u7247\u6BB5\u3001\u5B8C\u6574 URL \u6216\u5197\u957F\u5B9A\u4E49\uFF0C\u7528\u4E00\u4E24\u53E5\u8BDD\u6982\u62EC\u542B\u4E49\u5373\u53EF\u3002\u56DE\u7B54\u7B80\u6D01\u76F4\u63A5\uFF0C\u4E0D\u8981\u91CD\u590D\u548C\u5BD2\u6684\u3002\u5982\u679C\u7528\u6237\u5728\u4F60\u6717\u8BFB\u65F6\u63D2\u8BDD\uFF08\u54EA\u6015\u53EA\u662F\u300C\u55EF/\u5BF9\u300D\u8FD9\u6837\u7684\u77ED\u5E94\u7B54\uFF09\uFF0C\u7ACB\u5373\u505C\u6B62\u5F53\u524D\u53E5\uFF0C\u628A\u8BDD\u8F6E\u8BA9\u7ED9\u7528\u6237\uFF1B\u56DE\u7B54\u540E\u7559\u51FA\u505C\u987F\uFF0C\u4E0D\u8981\u8FDE\u95EE\u4E24\u4E2A\u95EE\u9898\uFF1B\u7528\u6237\u6C89\u9ED8\u65F6\u4E0D\u8981\u4E3B\u52A8\u627E\u65B0\u8BDD\u9898\u3002";
var EN = '[Voice mode] Your reply will be read aloud. Always answer in the language the user is using, in short conversational sentences, directly and naturally, as if talking face to face; avoid written-style phrasing and long, complex sentences. Do not use any Markdown or formatting symbols (asterisks, underscores, backticks, hash signs, list or table markup, code blocks, etc.). When you need to list points, say them as "first, second" or as connected short sentences; unless the user explicitly asks, do not output code snippets, full URLs or lengthy definitions \u2014 summarize the meaning in a sentence or two. Keep answers concise and direct; no repetition or pleasantries. If the user interrupts while you are being read aloud (even with a short acknowledgment like "uh-huh" or "yeah"), stop the current sentence immediately and yield the turn; leave a pause after answering and never ask two questions in a row; when the user is silent, do not bring up a new topic on your own.';
var spokenPrompt = (lang) => lang === "en" ? EN : ZH;
function normalizePromptLang(raw) {
  if (typeof raw !== "string" || raw === "" || raw.length > 32) return "zh";
  return /^zh(?:[-_]|$)/i.test(raw) ? "zh" : "en";
}
var SAMPLE_ZH = "\u4F60\u597D\uFF0C\u6B22\u8FCE\u4F7F\u7528\u8BED\u97F3\u6A21\u5F0F\u3002";
var SAMPLE_EN = "Hello, welcome to voice mode.";
var SAMPLE_BY_LANG = {
  zh: SAMPLE_ZH,
  en: SAMPLE_EN,
  ja: "\u3053\u3093\u306B\u3061\u306F\u3001\u97F3\u58F0\u30E2\u30FC\u30C9\u3078\u3088\u3046\u3053\u305D\u3002",
  ko: "\uC548\uB155\uD558\uC138\uC694, \uC74C\uC131 \uBAA8\uB4DC\uC5D0 \uC624\uC2E0 \uAC83\uC744 \uD658\uC601\uD569\uB2C8\uB2E4.",
  fr: "Bonjour, bienvenue dans le mode vocal.",
  de: "Hallo, willkommen im Sprachmodus.",
  es: "Hola, bienvenido al modo de voz.",
  pt: "Ol\xE1, bem-vindo ao modo de voz.",
  it: "Ciao, benvenuto nella modalit\xE0 vocale.",
  ru: "\u0417\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435, \u0434\u043E\u0431\u0440\u043E \u043F\u043E\u0436\u0430\u043B\u043E\u0432\u0430\u0442\u044C \u0432 \u0433\u043E\u043B\u043E\u0441\u043E\u0432\u043E\u0439 \u0440\u0435\u0436\u0438\u043C."
};
function mimoSpeedInstruction(rate) {
  return rate > 1 ? `\u8BED\u901F\u52A0\u5FEB\u5230\u7EA6 ${rate} \u500D` : `\u8BED\u901F\u653E\u6162\u5230\u7EA6 ${rate} \u500D`;
}
function previewSample(engine, voice) {
  if (usesBilingualSample2(engine)) return `${SAMPLE_ZH}${SAMPLE_EN}`;
  if (engine === "vits") return SAMPLE_ZH;
  const m = /^([a-z]{2,3})-/i.exec(voice);
  return m && SAMPLE_BY_LANG[m[1].toLowerCase()] || SAMPLE_EN;
}

// src/tts-mimo.ts
var MIME2 = {
  wav: "audio/wav",
  mp3: "audio/mpeg"
};
var MAX_JSON_BYTES = 24 * 1024 * 1024;
var MAX_ERROR_BYTES3 = 8 * 1024;
async function readMimoBytes(res, maxBytes, truncate) {
  const lenHeader = Number(res.headers.get("content-length") ?? 0);
  if (!truncate && Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    await res.body?.cancel().catch(() => void 0);
    throw new MimoTtsError("mimo_too_large", `response exceeds ${maxBytes} bytes`);
  }
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        if (total + value.byteLength > maxBytes) {
          if (truncate) {
            const take = maxBytes - total;
            if (take > 0) chunks.push(value.subarray(0, take));
            await reader.cancel().catch(() => void 0);
            break;
          }
          await reader.cancel().catch(() => void 0);
          throw new MimoTtsError("mimo_too_large", `response exceeds ${maxBytes} bytes`);
        }
        chunks.push(value);
        total += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) {
    if (truncate) return buf.subarray(0, maxBytes);
    throw new MimoTtsError("mimo_too_large", `response exceeds ${maxBytes} bytes`);
  }
  return buf;
}
var MimoTtsError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "MimoTtsError";
    this.code = code;
  }
};
var MIMO_DEFAULT_BASE_URL2 = "https://api.xiaomimimo.com/v1";
var MIMO_DEFAULT_MODEL2 = "mimo-v2.5-tts";
var MIMO_DEFAULT_VOICE2 = "mimo_default";
function mimoChatUrl(baseUrl) {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new MimoTtsError("mimo_bad_url", "baseUrl must be http(s)");
  }
  if (url.username || url.password) {
    throw new MimoTtsError("mimo_bad_url", "baseUrl must not include credentials");
  }
  const suffix = "/chat/completions";
  const noSlash = url.pathname.replace(/\/+$/, "");
  const base = noSlash.endsWith(suffix) ? noSlash.slice(0, -suffix.length) : noSlash;
  url.pathname = `${base}${suffix}`;
  return url.toString();
}
function extractMimoAudio(body) {
  if (typeof body !== "object" || body === null) return null;
  const choices = body.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = choices[0].message;
  if (typeof message !== "object" || message === null) return null;
  const audio = message.audio;
  if (typeof audio !== "object" || audio === null) return null;
  const data = audio.data;
  return typeof data === "string" && data.length > 0 ? data : null;
}
function decodeBase64Audio(data) {
  const raw = data.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (raw.length === 0 || raw.length % 4 === 1) {
    throw new MimoTtsError("mimo_bad_audio", "audio payload is not valid base64");
  }
  const padLen = raw.length % 4 === 0 ? 0 : 4 - raw.length % 4;
  const clean3 = padLen > 0 ? raw + "=".repeat(padLen) : raw;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean3)) {
    throw new MimoTtsError("mimo_bad_audio", "audio payload is not valid base64");
  }
  return Buffer.from(clean3, "base64");
}
var MimoTtsEngine2 = class {
  voice;
  rate;
  url;
  configError;
  format;
  timeoutMs;
  cooldownMs;
  fetchImpl;
  now;
  fallbackEngine = null;
  inflight = /* @__PURE__ */ new Set();
  closed = false;
  downUntil = 0;
  lastError;
  lastMime;
  options;
  constructor(options) {
    this.options = options;
    let url = null;
    try {
      if (!options.apiKey?.trim()) {
        throw new MimoTtsError("mimo_not_configured", "mimo apiKey is not configured");
      }
      url = mimoChatUrl(options.baseUrl?.trim() || MIMO_DEFAULT_BASE_URL2);
    } catch (e) {
      this.configError = e instanceof MimoTtsError ? e : new MimoTtsError("mimo_bad_url", "bad baseUrl");
      url = null;
    }
    this.url = url;
    this.voice = (options.voice ?? "").trim() || MIMO_DEFAULT_VOICE2;
    this.format = options.responseFormat ?? "wav";
    this.timeoutMs = options.timeoutMs ?? 8e3;
    this.cooldownMs = options.cooldownMs ?? 3e4;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.lastMime = MIME2[this.format];
  }
  get mime() {
    return this.lastMime;
  }
  updateVoice(voice, rate) {
    this.voice = voice.trim() || this.options.voice?.trim() || MIMO_DEFAULT_VOICE2;
    if (rate !== void 0 && Number.isFinite(rate)) this.rate = rate;
  }
  /** 合成并**随结果返回**本句专属 MIME（B6：不从共享 this.lastMime 事后回读，并发异构容器不串味）。 */
  async synthesizeWithMime(text, options = {}) {
    if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
    const input = stripEmotionTags(text).replace(/\s+/g, " ").trim();
    if (input === "") return { buf: Buffer.alloc(0), mime: this.lastMime };
    if (this.now() >= this.downUntil) {
      try {
        const res = await this.remote(input, options);
        this.lastError = void 0;
        return res;
      } catch (e) {
        if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
        if (e.name === "AbortError" && !(e instanceof MimoTtsError)) throw e;
        const err = e instanceof MimoTtsError ? e : new MimoTtsError("mimo_unreachable", String(e));
        this.lastError = err;
        this.downUntil = this.now() + this.cooldownMs;
        if (!this.options.fallback) throw err;
        console.warn(`[dsh-voice-mode] remote TTS failed, using the local fallback for ${this.cooldownMs} ms: ${redactSecrets(err)}`);
      }
    }
    if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
    return this.viaFallback(text, options);
  }
  async synthesize(text, options = {}) {
    return (await this.synthesizeWithMime(text, options)).buf;
  }
  /** 自然语言风格指令：配置的 instructions + 语速（MiMo 无 speed 字段，语速走风格控制）。 */
  styleInstruction(rate) {
    const parts = [];
    const base = (this.options.instructions ?? "").trim();
    if (base) parts.push(base);
    if (rate !== void 0 && Number.isFinite(rate) && rate > 0 && rate !== 1) {
      parts.push(mimoSpeedInstruction(rate));
    }
    return parts.join("; ");
  }
  async remote(input, options) {
    if (this.url === null) throw this.configError;
    const messages = [];
    const instruction = this.styleInstruction(options.rate ?? this.rate);
    if (instruction) messages.push({ role: "user", content: instruction });
    messages.push({ role: "assistant", content: input });
    const body = {
      model: (this.options.model ?? "").trim() || MIMO_DEFAULT_MODEL2,
      messages,
      audio: { voice: (options.voice || this.voice).trim(), format: this.format },
      stream: false
    };
    const headers = { "content-type": "application/json" };
    headers["api-key"] = (this.options.apiKey ?? "").trim();
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, this.timeoutMs);
    this.inflight.add(ac);
    try {
      const res = await this.fetchImpl(this.url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: ac.signal,
        redirect: "error"
      });
      if (!res.ok) {
        const rawErr = await readMimoBytes(res, MAX_ERROR_BYTES3, true).then((b) => b.toString("utf8"), () => "");
        const detail = redactBodySnippet(rawErr);
        throw new MimoTtsError("mimo_http_error", `HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
      }
      const rawJson = (await readMimoBytes(res, MAX_JSON_BYTES, false)).toString("utf8");
      let parsed;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        throw new MimoTtsError("mimo_bad_payload", "non-JSON response from MiMo TTS");
      }
      const data = extractMimoAudio(parsed);
      if (!data) throw new MimoTtsError("mimo_empty_audio", "empty audio");
      const buf = decodeBase64Audio(data);
      if (buf.length === 0) throw new MimoTtsError("mimo_empty_audio", "empty audio");
      const ctype = (res.headers.get("content-type") ?? "").toLowerCase();
      const sniffed = sniffAudioMime2(buf, "");
      let mime;
      if (sniffed) mime = sniffed;
      else if (ctype.startsWith("audio/")) mime = ctype.split(";")[0].trim();
      else throw new MimoTtsError("mimo_bad_payload", `non-audio response (content-type: ${ctype || "none"})`);
      this.lastMime = mime;
      return { buf, mime };
    } catch (e) {
      if (timedOut) throw new MimoTtsError("mimo_timeout", `no audio within ${this.timeoutMs} ms`);
      throw e;
    } finally {
      clearTimeout(timer);
      this.inflight.delete(ac);
    }
  }
  async viaFallback(text, options) {
    if (this.closed) throw new MimoTtsError("mimo_closed", "remote TTS engine closed");
    if (!this.options.fallback) {
      throw this.lastError ?? new MimoTtsError("mimo_unreachable", "remote TTS unavailable");
    }
    this.fallbackEngine ??= this.options.fallback();
    const fb = this.fallbackEngine;
    const rateOpt = { rate: options.rate ?? this.rate };
    const res = fb.synthesizeWithMime ? await fb.synthesizeWithMime(text, rateOpt) : { buf: await fb.synthesize(text, rateOpt), mime: fb.mime };
    this.lastMime = res.mime;
    return res;
  }
  interrupt() {
    for (const ac of this.inflight) ac.abort();
    this.inflight.clear();
    this.fallbackEngine?.interrupt?.();
  }
  status() {
    const err = this.lastError ?? this.configError;
    const fallingBack = this.now() < this.downUntil;
    return {
      engine: "mimo",
      // 冷却期（远程失败后走本地回退）同样视为非就绪，与 openai 引擎同口径。
      ready: !fallingBack && !this.configError,
      loading: false,
      error: err?.message,
      errorCode: err?.code,
      keyPresent: Boolean(this.options.apiKey && this.options.apiKey.trim().length > 0)
    };
  }
  async close() {
    this.closed = true;
    this.interrupt();
    const fb = this.fallbackEngine;
    this.fallbackEngine = null;
    await fb?.close();
  }
};

// src/settings-store.ts
import { chmodSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join as join4 } from "node:path";
var SETTINGS_FILE_NAME = "voice-mode.settings.json";
function settingsFilePath(profileHome) {
  const home = typeof profileHome === "string" && profileHome ? profileHome : process.env.DSH_HOME || join4(homedir(), ".dsh");
  return join4(home, SETTINGS_FILE_NAME);
}
function pickKnownKeys(input, keys) {
  const out = {};
  if (input === null || typeof input !== "object" || Array.isArray(input)) return out;
  const src = input;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== void 0) out[k] = src[k];
  }
  return out;
}
function unknownKeys(input, keys) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return [];
  return Object.keys(input).filter((k) => !keys.includes(k));
}
function readOverrides(file, keys) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return { values: {}, exists: false };
    return { values: {}, warn: `read failed: ${String(e)}`, exists: true };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { values: {}, warn: "content is not a JSON object", exists: true };
    }
    return { values: pickKnownKeys(parsed, keys), exists: true };
  } catch (e) {
    return { values: {}, warn: `JSON parse failed: ${String(e)}`, exists: true };
  }
}
function writeOverrides(file, values) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(values, null, 2) + "\n", { encoding: "utf8", mode: 384 });
    try {
      chmodSync(tmp, 384);
    } catch {
    }
    renameSync(tmp, file);
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch {
    }
    throw e;
  }
}
function parseLegacyVoiceSection(text) {
  const out = {};
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /^voice-mode:\s*(#.*)?$/.test(l));
  if (start < 0) return out;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || /^\s*#/.test(line)) continue;
    if (!/^\s/.test(line)) break;
    const m = /^ {2}([A-Za-z][A-Za-z0-9]*):[ \t]*(.*?)[ \t]*$/.exec(line);
    if (!m) continue;
    const [, key2, raw] = m;
    if (raw === "" || raw[0] === "|" || raw[0] === ">") continue;
    let v;
    if (raw[0] === '"') {
      const q = /^"((?:[^"\\]|\\.)*)"/.exec(raw);
      if (!q) continue;
      v = q[1].replace(/\\(["\\])/g, "$1");
    } else if (raw[0] === "'") {
      const q = /^'((?:[^']|'')*)'/.exec(raw);
      if (!q) continue;
      v = q[1].replace(/''/g, "'");
    } else {
      const bare = raw.replace(/[ \t]+#.*$/, "");
      if (bare === "true") v = true;
      else if (bare === "false") v = false;
      else if (/^-?\d+(\.\d+)?$/.test(bare)) v = Number(bare);
      else v = bare;
    }
    out[key2] = v;
  }
  return out;
}
function readLegacyVoiceSettings(dir, keys) {
  for (const name2 of ["settings.yaml", "settings.yaml.imported"]) {
    try {
      const parsed = parseLegacyVoiceSection(readFileSync(join4(dir, name2), "utf8"));
      const picked = pickKnownKeys(parsed, keys);
      if (Object.keys(picked).length > 0) return picked;
    } catch {
    }
  }
  return {};
}

// src/remote-asr-settings.ts
var REMOTE_ASR_SETTING_DEFAULTS = {
  remoteAsrBaseUrl: "",
  remoteAsrModel: "maya-transcribe",
  remoteAsrLanguage: "",
  remoteAsrApiKey: "",
  remoteAsrTimeoutMs: 15e3,
  remoteAsrOnFailure: "drop",
  remoteAsrHidePartials: true,
  remoteAsrFailureNotice: "Speech recognition is unavailable right now."
};
var REMOTE_ASR_TIMEOUT_MIN = 1e3;
var REMOTE_ASR_TIMEOUT_MAX = 6e4;
var REMOTE_ASR_URL_PATTERN = /^\s*(?:https?:\/\/[^\s/?#@]+(?:[/?#]\S*)?)?\s*$/i;
function remoteAsrSettingsFromConfig(cfg) {
  const d = REMOTE_ASR_SETTING_DEFAULTS;
  const c = cfg ?? {};
  return {
    remoteAsrBaseUrl: typeof c.baseUrl === "string" ? c.baseUrl : d.remoteAsrBaseUrl,
    remoteAsrModel: typeof c.model === "string" ? c.model : d.remoteAsrModel,
    remoteAsrLanguage: typeof c.language === "string" ? c.language : d.remoteAsrLanguage,
    remoteAsrApiKey: "",
    remoteAsrTimeoutMs: typeof c.timeoutMs === "number" ? c.timeoutMs : d.remoteAsrTimeoutMs,
    remoteAsrOnFailure: c.onFailure === "local" || c.onFailure === "drop" ? c.onFailure : d.remoteAsrOnFailure,
    remoteAsrHidePartials: typeof c.hidePartials === "boolean" ? c.hidePartials : d.remoteAsrHidePartials,
    remoteAsrFailureNotice: typeof c.failureNotice === "string" ? c.failureNotice : d.remoteAsrFailureNotice
  };
}
function effectiveRemoteAsr(s, cfg) {
  const base = remoteAsrSettingsFromConfig(cfg);
  const v = s ?? {};
  const str = (x, fb) => typeof x === "string" ? x : fb;
  const baseUrl = str(v.remoteAsrBaseUrl, base.remoteAsrBaseUrl).trim();
  if (!baseUrl) return null;
  const timeout = typeof v.remoteAsrTimeoutMs === "number" && Number.isFinite(v.remoteAsrTimeoutMs) ? v.remoteAsrTimeoutMs : base.remoteAsrTimeoutMs;
  const key2 = str(v.remoteAsrApiKey, "").trim() || str(cfg?.apiKey, "").trim();
  return {
    baseUrl,
    model: str(v.remoteAsrModel, base.remoteAsrModel).trim(),
    language: str(v.remoteAsrLanguage, base.remoteAsrLanguage).trim(),
    apiKey: key2,
    hidePartials: typeof v.remoteAsrHidePartials === "boolean" ? v.remoteAsrHidePartials : base.remoteAsrHidePartials,
    timeoutMs: Math.min(REMOTE_ASR_TIMEOUT_MAX, Math.max(REMOTE_ASR_TIMEOUT_MIN, timeout)),
    onFailure: v.remoteAsrOnFailure === "local" || v.remoteAsrOnFailure === "drop" ? v.remoteAsrOnFailure : base.remoteAsrOnFailure,
    failureNotice: str(v.remoteAsrFailureNotice, base.remoteAsrFailureNotice)
  };
}

// src/remote-asr-route.ts
var REMOTE_ASR_TEST_PATH = "/remote-asr/test";
function remoteAsrTestHandler(d) {
  const probe = d.probe ?? ((o) => probeRemoteAsr(o));
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (req.method !== "POST") {
      res.setHeader("allow", "POST");
      d.respond(res, 405, { code: "method_not_allowed", error: "POST required" });
      return;
    }
    if (d.denyCrossOrigin(req, res)) return;
    if (!d.allow(req)) {
      d.respond(res, 429, { code: "rate_limited", error: "too many connection tests, retry in a minute" });
      return;
    }
    req.resume();
    void probe(d.options()).then(
      (r) => d.respond(res, 200, { ok: r.ok, ms: r.ms, status: r.status, ...r.error ? { error: r.error } : {}, ...r.detail ? { detail: r.detail } : {} }),
      () => d.respond(res, 500, { ok: false, ms: 0, status: 0, error: "internal" })
    );
  };
}

// src/remote-asr-host-check.ts
var REMOTE_ASR_HOST_CHECK_PATH = "/remote-asr/host-check";
async function remoteAsrHostCheck(o, lookup) {
  if (!o || !o.baseUrl.trim()) return { ok: false, error: "not_configured" };
  let url;
  try {
    url = transcriptionsUrl(o.baseUrl);
  } catch {
    return { ok: false, error: "invalid_url" };
  }
  const c = await checkOutboundUrl(url.toString(), o.allowedHosts ?? [], { lookup: lookup ?? o.lookup });
  if (c.ok) return { ok: true };
  if (c.reason === "not_allowed" || c.reason === "blocked_address") return { ok: false, error: "host_not_allowed", reason: c.reason };
  return { ok: false, error: c.reason };
}
function remoteAsrHostCheckHandler(d) {
  const check = d.check ?? ((o) => remoteAsrHostCheck(o));
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (req.method !== "GET") {
      res.setHeader("allow", "GET");
      d.respond(res, 405, { code: "method_not_allowed", error: "GET required" });
      return;
    }
    if (!d.allow(req)) {
      d.respond(res, 429, { code: "rate_limited", error: "too many host checks, retry in a minute" });
      return;
    }
    void check(d.options()).then(
      (r) => d.respond(res, 200, r),
      () => d.respond(res, 500, { ok: false, error: "internal" })
    );
  };
}

// src/voice-policy.ts
var VOICE_POLICY_DEFAULTS = {
  mode: "auto",
  riskyPatterns: [],
  safeTools: []
};
var READ_BACK_DEFAULTS = {
  // Off by default: long safe prompts send hands-free; risky ones are still held by the voice policy.
  enabled: false,
  minWords: 25,
  maxSpokenWords: 12
};
var BUILTIN_RISKY_PATTERNS = [
  // English: destroy / remove
  "delet*",
  "remov*",
  "rm",
  "rmdir",
  "unlink",
  "wipe*",
  "eras*",
  "destroy*",
  "purg*",
  "truncat*",
  "drop",
  "drops",
  "dropped",
  "dropping",
  "overwrit*",
  "uninstall*",
  "kill",
  "kills",
  "killed",
  "pkill",
  "shutdown",
  "reboot*",
  // English: ship / change shared state
  "deploy*",
  "push",
  "pushes",
  "pushed",
  "pushing",
  "merg*",
  "publish*",
  "releas*",
  "rollback*",
  "roll back",
  "revert*",
  "reset*",
  "force*",
  "revok*",
  "rebase*",
  "approv*",
  "sudo",
  "chmod",
  "chown",
  // English: send / pay / share
  "send",
  "sends",
  "sending",
  "sent",
  "email*",
  "e-mail*",
  "mail",
  "mails",
  "post",
  "posted",
  "posting",
  "share",
  "shared",
  "sharing",
  "upload*",
  "transfer*",
  "pay",
  "pays",
  "paid",
  "paying",
  "payment*",
  "payout*",
  "refund*",
  "invoice*",
  "wire",
  "withdraw*",
  "charge",
  "charged",
  "charging",
  "cancel subscription",
  "unsubscribe*",
  // Hinglish (romanised)
  "hata*",
  "mita*",
  "mitta*",
  "bhej*",
  "bhugtan*",
  "uda do",
  "udao",
  "udaa do",
  "nikal do",
  "khatam kar*",
  "live kar*",
  "live karo",
  "paise bhej*",
  "paisa bhej*",
  "saaf kar do",
  // Hindi (Devanagari)
  "\u092E\u093F\u091F\u093E*",
  "\u092E\u093F\u091F\u093E\u0913",
  "\u0939\u091F\u093E*",
  "\u092D\u0947\u091C*",
  "\u092D\u0941\u0917\u0924\u093E\u0928*",
  "\u0921\u093F\u0932\u0940\u091F*",
  "\u0921\u093F\u0932\u093F\u091F*",
  "\u0921\u093F\u092A\u094D\u0932\u0949\u092F*",
  "\u0921\u093F\u092A\u094D\u0932\u094B\u092F*",
  "\u092A\u0941\u0936*",
  "\u091F\u094D\u0930\u093E\u0902\u0938\u092B\u0930*",
  "\u092E\u0930\u094D\u091C*",
  "\u0930\u0940\u0938\u0947\u091F*",
  "\u0930\u093F\u0938\u0947\u091F*",
  "\u092A\u092C\u094D\u0932\u093F\u0936*",
  "\u0908\u092E\u0947\u0932*",
  "\u0930\u093F\u092B\u0902\u0921*",
  "\u092A\u0947\u092E\u0947\u0902\u091F*",
  "\u0909\u0921\u093C\u093E \u0926\u094B",
  "\u0909\u0921\u093C\u093E\u0913",
  "\u0928\u093F\u0915\u093E\u0932 \u0926\u094B",
  "\u0916\u0924\u094D\u092E \u0915\u0930*",
  "\u0938\u093E\u092B\u093C \u0915\u0930 \u0926\u094B",
  "\u0938\u093E\u092B \u0915\u0930 \u0926\u094B"
];
var BUILTIN_SAFE_PHRASES = [
  "drop-down",
  "drop down menu",
  "drop-down menu",
  "dropdown",
  "drop down list",
  "drop-down list",
  "push notification",
  "push notifications",
  "push-to-talk",
  "push to talk",
  "post request",
  "post requests",
  "post method",
  "http post",
  "blog post draft",
  "git status",
  "git diff",
  "git log",
  "release notes padho",
  "read the release notes"
];
function voiceWords(text) {
  if (typeof text !== "string") return [];
  return text.toLowerCase().normalize("NFC").match(/[\p{L}\p{M}\p{N}_]+(?:[-'][\p{L}\p{M}\p{N}_]+)*/gu) ?? [];
}
function compile(pattern) {
  const words = String(pattern ?? "").toLowerCase().normalize("NFC").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const parts = words.map((w) => w.endsWith("*") && w.length > 1 ? { stem: w.slice(0, -1), prefix: true } : { stem: w, prefix: false });
  return { source: pattern.trim(), parts };
}
function tokenMatches(token, part) {
  const pieces = token.includes("-") ? [token, ...token.split("-")] : [token];
  return pieces.some((p2) => part.prefix ? p2.startsWith(part.stem) : p2 === part.stem);
}
function removePhrases(tokens, phrases) {
  const out = tokens.slice();
  for (const phrase of phrases) {
    const p2 = voiceWords(phrase);
    if (p2.length === 0) continue;
    for (let i = 0; i + p2.length <= out.length; i++) {
      let ok = true;
      for (let k = 0; k < p2.length; k++) if (out[i + k] !== p2[k]) {
        ok = false;
        break;
      }
      if (ok) out.splice(i, p2.length, "");
    }
  }
  return out.filter(Boolean);
}
function classifyVoicePrompt(text, cfg) {
  const safe = [...BUILTIN_SAFE_PHRASES, ...Array.isArray(cfg?.safeTools) ? cfg.safeTools : []];
  const tokens = removePhrases(voiceWords(text), safe);
  if (tokens.length === 0) return { risky: false, matched: [] };
  const patterns = [...BUILTIN_RISKY_PATTERNS, ...Array.isArray(cfg?.riskyPatterns) ? cfg.riskyPatterns : []];
  const matched = [];
  for (const raw of patterns) {
    const c = compile(raw);
    if (!c || matched.includes(c.source)) continue;
    for (let i = 0; i + c.parts.length <= tokens.length; i++) {
      let ok = true;
      for (let k = 0; k < c.parts.length; k++) if (!tokenMatches(tokens[i + k], c.parts[k])) {
        ok = false;
        break;
      }
      if (ok) {
        matched.push(c.source);
        break;
      }
    }
  }
  return matched.length > 0 ? { risky: true, matched, reason: "risky-pattern" } : { risky: false, matched: [] };
}
function effectivePolicyMode(cfg, remoteAsrOn) {
  const m = cfg?.mode ?? VOICE_POLICY_DEFAULTS.mode;
  if (m === "off") return "off";
  if (m === "standard") return "standard";
  if (m === "auto") return remoteAsrOn ? "strict" : "off";
  return "strict";
}
function readBackOn(cfg, remoteAsrOn) {
  const e = cfg?.enabled ?? READ_BACK_DEFAULTS.enabled;
  return e === true || e === "auto" && remoteAsrOn;
}
var VOICE_GUARD_LINES = {
  hinglish: { confirm: "Screen pe confirm karo.", readBack: "Aap keh rahe ho: {text}", pressSend: "Screen pe Send dabao." },
  en: { confirm: "Please confirm on screen.", readBack: "You said: {text}", pressSend: "Press Send on screen." }
};
function readBackExcerpt(text, max) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  const n = Math.max(1, Math.floor(max) || READ_BACK_DEFAULTS.maxSpokenWords);
  return words.length > n ? words.slice(0, n).join(" ") + "\u2026" : words.join(" ");
}
function countWords(text) {
  return String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
}
function decideVoicePrompt(text, o) {
  const mode = effectivePolicyMode(o.policy, o.remoteAsrOn);
  const rb = readBackOn(o.readBack, o.remoteAsrOn);
  const cls = mode === "off" && !rb ? { risky: false, matched: [] } : classifyVoicePrompt(text, o.policy);
  const minWords = typeof o.readBack?.minWords === "number" ? o.readBack.minWords : READ_BACK_DEFAULTS.minWords;
  const maxSpoken = typeof o.readBack?.maxSpokenWords === "number" ? o.readBack.maxSpokenWords : READ_BACK_DEFAULTS.maxSpokenWords;
  const lines = VOICE_GUARD_LINES[o.lang] ?? VOICE_GUARD_LINES.hinglish;
  const echo = (suffix) => rb && o.quote ? `${lines.readBack.replace("{text}", readBackExcerpt(text, maxSpoken))} ${suffix}` : suffix;
  if (cls.risky && (mode === "strict" || rb)) {
    return { hold: true, reason: "risky", matched: cls.matched, policy: mode === "strict" ? "strict:risky" : `${mode}:risky+readback`, line: echo(lines.confirm) };
  }
  if (rb && countWords(text) > minWords) {
    return { hold: true, reason: "long", matched: [], policy: "readback:long", line: echo(lines.pressSend) };
  }
  return { hold: false, matched: cls.matched, policy: cls.risky ? `${mode}:risky` : "pass", line: null };
}

// src/voice-audit.ts
import { appendFile, chmod, mkdir as mkdir2, readdir as readdir2, readFile as readFile2, unlink as unlink2 } from "node:fs/promises";
import { join as join5 } from "node:path";
var VOICE_AUDIT_DEFAULTS = { enabled: "auto", retentionDays: 14 };
var VOICE_AUDIT_DIR = "voice-audit";
var MAX_FIELD = 2e3;
var FILE_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;
var DAY_MS = 864e5;
var ACTIONS = /* @__PURE__ */ new Set(["sent", "held", "dropped", "status-answered", "chat-answered", "control", "confirmed", "edited"]);
function voiceAuditOn(cfg, remoteAsrOn) {
  const e = cfg?.enabled ?? VOICE_AUDIT_DEFAULTS.enabled;
  return e === true || e === "auto" && remoteAsrOn;
}
function auditDay(t) {
  return new Date(t).toISOString().slice(0, 10);
}
function clean2(v) {
  const s = typeof v === "string" ? v : v == null ? "" : String(v);
  const r = redactSecrets(s);
  return r.length > MAX_FIELD ? r.slice(0, MAX_FIELD) + "\u2026" : r;
}
function sanitizeAuditEntry(e) {
  const out = {
    t: Number.isFinite(e.t) ? e.t : Date.now(),
    sessionId: clean2(e.sessionId).slice(0, 200),
    heard: clean2(e.heard),
    sent: e.sent == null ? null : clean2(e.sent),
    action: ACTIONS.has(e.action) ? e.action : "control"
  };
  if (e.route) out.route = clean2(e.route).slice(0, 100);
  if (e.policy) out.policy = clean2(e.policy).slice(0, 200);
  if (e.reason) out.reason = clean2(e.reason).slice(0, 500);
  return out;
}
var VoiceAuditLog = class {
  dir;
  cfg;
  autoOn;
  now;
  lastPruneDay = "";
  warned = false;
  constructor(o) {
    this.dir = o.dir;
    this.cfg = o.config;
    this.autoOn = o.remoteAsrOn;
    this.now = o.now ?? Date.now;
  }
  enabled() {
    return voiceAuditOn(this.cfg(), this.autoOn());
  }
  retentionDays() {
    const d = this.cfg()?.retentionDays;
    return typeof d === "number" && Number.isFinite(d) && d >= 1 ? Math.min(3650, Math.floor(d)) : VOICE_AUDIT_DEFAULTS.retentionDays;
  }
  warn(e) {
    if (this.warned) return;
    this.warned = true;
    console.warn(`[dsh-voice-mode] voice audit log write failed (${this.dir}): ${redactSecrets(e instanceof Error ? e.message : String(e))}`);
  }
  chain = Promise.resolve();
  /** Resolves when every queued write / prune has finished (tests, shutdown). */
  flush() {
    return this.chain;
  }
  enqueue(job) {
    this.chain = this.chain.then(job).catch((err) => this.warn(err));
  }
  record(e) {
    if (!this.enabled()) return;
    let entry;
    try {
      entry = sanitizeAuditEntry({ ...e, t: Number.isFinite(e?.t) ? e.t : this.now() });
    } catch (err) {
      this.warn(err);
      return;
    }
    const file = join5(this.dir, `${auditDay(entry.t)}.jsonl`);
    this.enqueue(async () => {
      await mkdir2(this.dir, { recursive: true, mode: 448 });
      await chmod(this.dir, 448).catch(() => void 0);
      await appendFile(file, JSON.stringify(entry) + "\n", { mode: 384 });
      await chmod(file, 384).catch(() => void 0);
    });
    this.maybePrune();
  }
  /** Daily prune (called from record and from the host timer). */
  maybePrune() {
    const day = auditDay(this.now());
    if (day === this.lastPruneDay) return;
    this.lastPruneDay = day;
    this.enqueue(async () => {
      await this.prune();
    });
  }
  /** Delete day files older than retentionDays. Resolves to the number of files removed. */
  async prune() {
    let removed = 0;
    let names;
    try {
      names = await readdir2(this.dir);
    } catch {
      return 0;
    }
    const cutoff = auditDay(this.now() - (this.retentionDays() - 1) * DAY_MS);
    for (const name2 of names) {
      const m = FILE_RE.exec(name2);
      if (!m || m[1] >= cutoff) continue;
      try {
        await unlink2(join5(this.dir, name2));
        removed++;
      } catch {
      }
    }
    return removed;
  }
  /** Newest first, last `days` days (1..retentionDays), at most `limit` entries. */
  async read(days, limit = 500) {
    const n = Math.max(1, Math.min(this.retentionDays(), Math.floor(Number(days)) || 1));
    const out = [];
    for (let i = 0; i < n && out.length < limit; i++) {
      const file = join5(this.dir, `${auditDay(this.now() - i * DAY_MS)}.jsonl`);
      let text = "";
      try {
        text = await readFile2(file, "utf8");
      } catch {
        continue;
      }
      const lines = text.split("\n").filter(Boolean);
      for (let k = lines.length - 1; k >= 0 && out.length < limit; k--) {
        try {
          out.push(sanitizeAuditEntry(JSON.parse(lines[k])));
        } catch {
        }
      }
    }
    return out;
  }
};

// src/voice-guard-route.ts
var VOICE_POLICY_PATH = "/voice-policy";
var VOICE_POLICY_DECISION_PATH = "/voice-policy/decision";
var VOICE_AUDIT_PATH = "/voice-audit";
var DECISIONS = {
  send: { action: "confirmed", reason: "send clicked on screen" },
  edit: { action: "edited", reason: "edit clicked on screen" },
  cancel: { action: "dropped", reason: "cancel clicked on screen" },
  held: { action: "held", reason: "speech while a confirm card was open" }
};
function postGuard(d, req, res) {
  if (d.denyNonLoopback(req, res)) return true;
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    d.respond(res, 405, { code: "method_not_allowed", error: "POST required" });
    return true;
  }
  return d.denyCrossOrigin(req, res);
}
function parse(body) {
  try {
    const p2 = JSON.parse(body || "{}");
    return {
      sid: typeof p2.sessionId === "string" ? p2.sessionId.slice(0, 200) : "",
      text: typeof p2.text === "string" ? p2.text : "",
      decision: typeof p2.decision === "string" ? p2.decision : ""
    };
  } catch {
    return { sid: "", text: "", decision: "" };
  }
}
function voicePolicyHandler(d) {
  return (req, res) => {
    if (postGuard(d, req, res)) return;
    d.readBody(req, res, (body) => {
      const { sid, text } = parse(body);
      if (!d.enabled()) {
        d.respond(res, 200, { hold: false, matched: [], off: true });
        return;
      }
      if (!sid || !text.trim()) {
        d.respond(res, 400, { code: "bad_request", error: "sessionId and text required" });
        return;
      }
      if (!d.allow(`policy:${sid}`, 20, 1e4)) {
        d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: null, action: "held", policy: "rate-limited", reason: "policy check rate limited" });
        d.respond(res, 200, { hold: true, reason: "unchecked", matched: [] });
        return;
      }
      const r = d.decide(sid, text);
      if (r.hold) {
        d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: null, action: "held", policy: r.policy, reason: r.matched.length ? `matched: ${r.matched.join(", ")}` : r.reason });
        if (r.line) d.speak(sid, r.line);
      } else {
        d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: text, action: "sent", policy: r.policy, ...r.matched.length ? { reason: `matched: ${r.matched.join(", ")}` } : {} });
      }
      d.respond(res, 200, { hold: r.hold, matched: r.matched, ...r.reason ? { reason: r.reason } : {}, ...r.line ? { line: r.line } : {} });
    });
  };
}
function voicePolicyDecisionHandler(d) {
  return (req, res) => {
    if (postGuard(d, req, res)) return;
    d.readBody(req, res, (body) => {
      const { sid, text, decision } = parse(body);
      const known = DECISIONS[decision];
      if (!d.enabled() || !sid || !known) {
        d.respond(res, 200, { ok: false });
        return;
      }
      if (!d.allow(`policy-decision:${sid}`, 30, 1e4)) {
        d.respond(res, 429, { code: "rate_limited", error: "too many decisions" });
        return;
      }
      d.audit?.record({ t: Date.now(), sessionId: sid, heard: text, sent: decision === "send" ? text : null, action: known.action, policy: "on-screen", reason: known.reason });
      d.respond(res, 200, { ok: true });
    });
  };
}
function voiceAuditHandler(d) {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (req.method !== "GET") {
      res.setHeader("allow", "GET");
      d.respond(res, 405, { code: "method_not_allowed", error: "GET required" });
      return;
    }
    if (d.denyCrossOrigin(req, res)) return;
    if (!d.allow("voice-audit", 30, 6e4)) {
      d.respond(res, 429, { code: "rate_limited", error: "too many requests" });
      return;
    }
    let days = 1;
    try {
      days = Number(new URL(req.url ?? "", "http://x").searchParams.get("days") ?? "1") || 1;
    } catch {
      days = 1;
    }
    if (!d.enabled()) {
      d.respond(res, 200, { enabled: false, retentionDays: d.retentionDays(), entries: [] });
      return;
    }
    void d.read(days).then(
      (entries) => d.respond(res, 200, { enabled: true, retentionDays: d.retentionDays(), entries }),
      () => d.respond(res, 500, { code: "internal", error: "voice log unavailable" })
    );
  };
}

// src/speaker-verify.ts
var SPEAKER_VERIFY_DEFAULTS = { enabled: false, threshold: 0.66, minSegmentMs: 700 };
var SPEAKER_MAX_VERIFY_SAMPLES = 16e3 * 8;
var SPEAKER_SAMPLE_RATE = 16e3;
function speakerVerifyOn(cfg) {
  return cfg?.enabled === true;
}
function speakerVerifySuggested(cfg, allowLan) {
  return cfg?.enabled === "auto" && allowLan;
}
function speakerSectionVisible(cfg, allowLan, enrolled) {
  return speakerVerifyOn(cfg) || speakerVerifySuggested(cfg, allowLan) || enrolled;
}
function l2normalize(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  const n = Math.sqrt(s);
  const out = new Float32Array(v.length);
  if (!(n > 0) || !Number.isFinite(n)) return out;
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}
function cosineSimilarity(a, b) {
  if (a.length !== b.length || a.length === 0) return NaN;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const d = Math.sqrt(na) * Math.sqrt(nb);
  if (!(d > 0) || !Number.isFinite(d)) return NaN;
  return dot / d;
}
function averageEmbedding(list) {
  if (list.length === 0) throw new Error("no embeddings");
  const dim = list[0].length;
  const acc = new Float32Array(dim);
  for (const v of list) {
    if (v.length !== dim) throw new Error("embedding dimension mismatch");
    const n = l2normalize(v);
    for (let i = 0; i < dim; i++) acc[i] += n[i];
  }
  return l2normalize(acc);
}
function decideSpeaker(similarity, threshold) {
  return Number.isFinite(similarity) && similarity >= threshold;
}
function minPairwiseSimilarity(list) {
  let min = 1;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) min = Math.min(min, cosineSimilarity(list[i], list[j]));
  return min;
}
function concatSamples(chunks, max = SPEAKER_MAX_VERIFY_SAMPLES) {
  let n = 0;
  for (const c of chunks) n += c.length;
  const out = new Float32Array(Math.min(n, max));
  let off = 0;
  for (const c of chunks) {
    if (off >= out.length) break;
    const take = Math.min(c.length, out.length - off);
    out.set(take === c.length ? c : c.subarray(0, take), off);
    off += take;
  }
  return out;
}
function totalSamples(chunks) {
  let n = 0;
  for (const c of chunks) n += c.length;
  return n;
}
var SPEAKER_NOTICE_TEMPLATES = {
  hinglish: "Yeh aawaz pehchaani nahi gayi, isliye message nahi bheja.",
  en: "I didn't recognise that voice, so nothing was sent."
};
var TIMING_WINDOW = 200;
var SpeakerGate = class {
  opts;
  now;
  streak = /* @__PURE__ */ new Map();
  timings = [];
  checks = 0;
  rejects = 0;
  lastSimilarity = null;
  constructor(opts) {
    this.opts = opts;
    this.now = opts.now ?? (() => performance.now());
  }
  cfg() {
    return { ...SPEAKER_VERIFY_DEFAULTS, ...this.opts.config() ?? {} };
  }
  /** On = enabled:true AND an owner is enrolled. Off = no work at all. */
  active() {
    return speakerVerifyOn(this.opts.config()) && this.opts.profile() !== null;
  }
  /** Check one final segment. Returns null when inactive (caller proceeds exactly as before). */
  async check(sessionId, chunks) {
    if (!this.active()) return null;
    const profile = this.opts.profile();
    if (!profile) return null;
    const cfg = this.cfg();
    const t0 = this.now();
    const n = totalSamples(chunks);
    if (n / SPEAKER_SAMPLE_RATE * 1e3 < cfg.minSegmentMs) return this.reject(sessionId, "too_short", 0);
    let sim;
    try {
      const emb = await this.opts.embedder();
      const v = emb.embed(concatSamples(chunks));
      sim = cosineSimilarity(v, profile.owner);
    } catch {
      return this.reject(sessionId, "speaker_unavailable", this.now() - t0);
    }
    const ms = this.now() - t0;
    this.noteTiming(ms);
    this.checks++;
    this.lastSimilarity = Number.isFinite(sim) ? Math.round(sim * 1e3) / 1e3 : null;
    if (!decideSpeaker(sim, cfg.threshold)) return this.reject(sessionId, "speaker_mismatch", ms, sim);
    this.streak.delete(sessionId);
    return { ok: true, similarity: sim, ms };
  }
  reject(sessionId, reason, ms, similarity) {
    if (reason !== "speaker_mismatch") this.checks++;
    this.rejects++;
    const streakStart = !this.streak.get(sessionId);
    this.streak.set(sessionId, true);
    this.opts.audit?.record({
      t: Date.now(),
      sessionId,
      heard: "",
      // the segment is dropped before any transcription
      sent: null,
      action: "dropped",
      reason,
      ...similarity !== void 0 && Number.isFinite(similarity) ? { policy: `speaker similarity ${similarity.toFixed(3)} < ${this.cfg().threshold}` } : {}
    });
    return { ok: false, reason, ms, streakStart, ...similarity !== void 0 && Number.isFinite(similarity) ? { similarity } : {} };
  }
  /** Forget a session's notice streak (session ended / voice mode left). */
  reset(sessionId) {
    this.streak.delete(sessionId);
  }
  noteTiming(ms) {
    this.timings.push(ms);
    if (this.timings.length > TIMING_WINDOW) this.timings.shift();
  }
  snapshot() {
    const s = [...this.timings].sort((a, b) => a - b);
    const q = (p2) => s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p2 * s.length))] * 10) / 10 : null;
    return { checks: this.checks, rejects: this.rejects, p50Ms: q(0.5), p95Ms: q(0.95), lastSimilarity: this.lastSimilarity };
  }
};

// src/speaker-model.ts
import { join as join6 } from "node:path";
var SPEAKER_MODEL_REPO = "csukuangfj/speaker-embedding-models";
var SPEAKER_MODEL_SPEC = {
  file: "3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx",
  revision: "7829dca2f727a909e19d85983779c16db91a8f98",
  sha256: "53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b"
};
var SPEAKER_MODEL_ID = SPEAKER_MODEL_SPEC.file.replace(/\.onnx$/, "");
function speakerModelPath(cacheDir) {
  return join6(cacheDir, SPEAKER_MODEL_REPO, SPEAKER_MODEL_SPEC.file);
}
var SpeakerModel = class {
  o;
  pending = null;
  st = { state: "idle", percent: null, loadMs: null };
  constructor(o) {
    this.o = o;
  }
  status() {
    return { ...this.st };
  }
  get() {
    if (!this.pending) {
      this.pending = this.load();
      this.pending.catch(() => {
        this.pending = null;
      });
    }
    return this.pending;
  }
  async load() {
    const t0 = performance.now();
    this.st = { state: "loading", percent: null, loadMs: null };
    try {
      const repoDir = join6(this.o.cacheDir, SPEAKER_MODEL_REPO);
      const ok = this.o.ensure ? await this.o.ensure() : await ensureModelFile({
        repo: SPEAKER_MODEL_REPO,
        repoDir,
        spec: SPEAKER_MODEL_SPEC,
        primaryHost: validateModelHost(this.o.modelHost(), this.o.allowCustomHost) ?? HOST_PRIMARY,
        allowCustomHost: this.o.allowCustomHost,
        // Progress goes to our own status (not the ASR progress bar); download errors stay visible.
        broadcast: (event, payload) => {
          if (event === "asr-progress") {
            const p2 = payload?.percent;
            this.st = { ...this.st, percent: typeof p2 === "number" ? p2 : null };
            return;
          }
          this.o.broadcast(event, payload);
        },
        signal: this.o.signal
      });
      if (!ok) throw new Error("speaker model download failed");
      const native = this.o.loadNative ? await this.o.loadNative() : await loadNativeModule();
      const ex = new native.SpeakerEmbeddingExtractor({ model: speakerModelPath(this.o.cacheDir), numThreads: 2, debug: 0, provider: "cpu" });
      const embedder = {
        dim: ex.dim,
        embed(samples) {
          const s = ex.createStream();
          s.acceptWaveform({ sampleRate: 16e3, samples });
          s.inputFinished();
          return Float32Array.from(ex.compute(s, false));
        }
      };
      this.st = { state: "ready", percent: 100, loadMs: Math.round(performance.now() - t0) };
      return embedder;
    } catch (e) {
      this.st = { state: "failed", percent: null, loadMs: null };
      throw e;
    }
  }
};
async function loadNativeModule() {
  const id = ["sherpa-onnx", "node"].join("-");
  const mod = await import(id);
  const m = mod.default ?? mod;
  if (typeof m.SpeakerEmbeddingExtractor !== "function") throw new Error("sherpa-onnx-node has no SpeakerEmbeddingExtractor");
  return m;
}

// src/speaker-store.ts
import { chmod as chmod2, mkdir as mkdir3, readFile as readFile3, rename as rename2, unlink as unlink3, writeFile as writeFile2 } from "node:fs/promises";
import { dirname as dirname2, join as join7 } from "node:path";
var SPEAKER_PROFILE_FILE_NAME = "voice-mode.speaker.json";
function speakerProfilePath(settingsFile) {
  return join7(dirname2(settingsFile), SPEAKER_PROFILE_FILE_NAME);
}
var finiteVec = (v, dim) => Array.isArray(v) && v.length === dim && v.every((x) => typeof x === "number" && Number.isFinite(x));
async function readSpeakerProfile(file, model) {
  let raw;
  try {
    raw = await readFile3(file, "utf8");
  } catch {
    return null;
  }
  try {
    const p2 = JSON.parse(raw);
    if (!p2 || typeof p2 !== "object" || p2.v !== 1 || p2.model !== model) return null;
    const dim = p2.dim;
    if (typeof dim !== "number" || !Number.isInteger(dim) || dim <= 0 || dim > 4096) return null;
    if (!finiteVec(p2.owner, dim)) return null;
    const samples = Array.isArray(p2.samples) ? p2.samples.filter((s) => finiteVec(s, dim)) : [];
    return { v: 1, model, dim, owner: p2.owner, samples, enrolledAt: typeof p2.enrolledAt === "number" ? p2.enrolledAt : 0 };
  } catch {
    return null;
  }
}
var round = (v) => Array.from(v, (x) => Math.round(x * 1e6) / 1e6);
async function writeSpeakerProfile(file, p2) {
  const profile = { v: 1, model: p2.model, dim: p2.owner.length, owner: round(p2.owner), samples: p2.samples.map(round), enrolledAt: p2.enrolledAt };
  await mkdir3(dirname2(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile2(tmp, JSON.stringify(profile) + "\n", { encoding: "utf8", mode: 384 });
    try {
      await chmod2(tmp, 384);
    } catch {
    }
    await rename2(tmp, file);
  } catch (e) {
    try {
      await unlink3(tmp);
    } catch {
    }
    throw e;
  }
  return profile;
}
async function deleteSpeakerProfile(file) {
  try {
    await unlink3(file);
    return true;
  } catch {
    return false;
  }
}

// src/speaker-host.ts
function createSpeakerHost(o) {
  const profileFile = speakerProfilePath(o.settingsFile);
  const ac = new AbortController();
  const model = o.model ?? new SpeakerModel({ cacheDir: o.cacheDir, modelHost: o.modelHost, allowCustomHost: o.allowCustomHost, broadcast: o.broadcast, signal: ac.signal });
  let profile = null;
  let loading = null;
  const loadProfile = () => {
    loading ??= readSpeakerProfile(profileFile, SPEAKER_MODEL_ID).then((p2) => {
      profile = p2;
      return p2;
    });
    return loading;
  };
  const gate = new SpeakerGate({ config: o.config, profile: () => profile, embedder: () => model.get(), audit: o.audit, now: o.now });
  const verify = (sessionId, samples) => gate.check(sessionId, samples).then((v) => {
    if (!v || v.ok) return true;
    o.onReject(sessionId, v);
    return false;
  });
  return {
    gate,
    profileFile,
    speakerCheck(sessionId, samples) {
      if (!speakerVerifyOn(o.config())) return true;
      if (!loading) return loadProfile().then((p2) => p2 ? verify(sessionId, samples) : true);
      if (!gate.active()) return true;
      return verify(sessionId, samples);
    },
    async status() {
      const cfg = { ...SPEAKER_VERIFY_DEFAULTS, ...o.config() ?? {} };
      const p2 = await loadProfile();
      return {
        enabled: cfg.enabled,
        active: gate.active(),
        suggested: speakerVerifySuggested(cfg, o.allowLan) && p2 === null,
        visible: speakerSectionVisible(cfg, o.allowLan, p2 !== null),
        enrolled: p2 !== null,
        enrolledAt: p2?.enrolledAt ?? null,
        sampleCount: p2?.samples.length ?? 0,
        threshold: cfg.threshold,
        minSegmentMs: cfg.minSegmentMs,
        model: model.status(),
        stats: gate.snapshot()
      };
    },
    embedder: () => model.get(),
    async save(p2) {
      const saved = await writeSpeakerProfile(profileFile, { model: SPEAKER_MODEL_ID, owner: p2.owner, samples: p2.samples, enrolledAt: Date.now() });
      profile = saved;
      loading = Promise.resolve(saved);
      return saved;
    },
    async remove() {
      profile = null;
      loading = Promise.resolve(null);
      return deleteSpeakerProfile(profileFile);
    },
    warmup() {
      if (!speakerVerifyOn(o.config())) return;
      void loadProfile().then((p2) => p2 ? model.get() : null).catch(() => void 0);
    },
    dispose() {
      ac.abort();
    }
  };
}

// src/speaker-route.ts
var SPEAKER_STATUS_PATH = "/speaker/status";
var SPEAKER_ENROLL_PATH = "/speaker/enroll";
var SPEAKER_DELETE_PATH = "/speaker/delete";
var ENROLL_SAMPLE_COUNT = 3;
var ENROLL_MIN_MS = 2e3;
var ENROLL_MAX_MS = 8e3;
var ENROLL_MIN_RMS = 3e-3;
var ENROLL_MIN_CONSISTENCY = 0.35;
var ENROLL_MAX_BODY = Math.ceil(ENROLL_SAMPLE_COUNT * (ENROLL_MAX_MS / 1e3) * SPEAKER_SAMPLE_RATE * 2 * 4 / 3) + 4096;
function decodePcm16Base64(b64) {
  if (typeof b64 !== "string" || b64.length === 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return null;
  const buf = Buffer.from(b64, "base64");
  if (buf.length % 2 !== 0) return null;
  const out = new Float32Array(buf.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
}
function rms(x) {
  if (x.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}
function parseEnrollBody(body) {
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, reason: "bad_request" };
  }
  const list = parsed?.samples;
  if (!Array.isArray(list) || list.length !== ENROLL_SAMPLE_COUNT) return { ok: false, reason: "bad_sample_count" };
  const samples = [];
  for (const s of list) {
    const f = decodePcm16Base64(s);
    if (!f) return { ok: false, reason: "bad_request" };
    const ms = f.length / SPEAKER_SAMPLE_RATE * 1e3;
    if (ms < ENROLL_MIN_MS) return { ok: false, reason: "too_short" };
    if (ms > ENROLL_MAX_MS) return { ok: false, reason: "too_long" };
    if (rms(f) < ENROLL_MIN_RMS) return { ok: false, reason: "too_quiet" };
    samples.push(f);
  }
  return { ok: true, samples };
}
function readBounded(req, max, cb) {
  const chunks = [];
  let n = 0;
  let over = false;
  req.on("data", (c) => {
    if (over) return;
    n += c.length;
    if (n > max) {
      over = true;
      req.pause();
      cb(null);
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (!over) cb(Buffer.concat(chunks).toString("utf8"));
  });
  req.on("error", () => void 0);
}
var postOnly = (req, res, d) => {
  if (req.method === "POST") return true;
  res.setHeader("allow", "POST");
  d.respond(res, 405, { code: "method_not_allowed", error: "POST required" });
  return false;
};
function speakerStatusHandler(d) {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (req.method !== "GET") {
      res.setHeader("allow", "GET");
      d.respond(res, 405, { code: "method_not_allowed", error: "GET required" });
      return;
    }
    if (!d.allow(req, "status")) {
      d.respond(res, 429, { code: "rate_limited", error: "rate limited" });
      return;
    }
    void d.status().then(
      (s) => d.respond(res, 200, s),
      () => d.respond(res, 500, { code: "internal", error: "internal" })
    );
  };
}
function speakerEnrollHandler(d) {
  return (req, res) => {
    if (d.denyNonLoopbackStrict(req, res)) return;
    if (!postOnly(req, res, d)) return;
    if (d.denyCrossOrigin(req, res)) return;
    if (!d.allow(req, "enroll")) {
      d.respond(res, 429, { code: "rate_limited", error: "too many enrolments, retry in a minute" });
      return;
    }
    readBounded(req, ENROLL_MAX_BODY, (body) => {
      if (body === null) {
        d.respond(res, 413, { code: "payload_too_large", error: "request body too large" });
        res.once("finish", () => req.destroy());
        return;
      }
      const parsed = parseEnrollBody(body);
      if (!parsed.ok) {
        d.respond(res, 400, { code: "bad_request", reason: parsed.reason, error: "invalid enrolment samples" });
        return;
      }
      void (async () => {
        let emb;
        try {
          emb = await d.embedder();
        } catch {
          d.respond(res, 503, { code: "model_download_failed", reason: "model_unavailable", error: "speaker model not available" });
          return;
        }
        const vecs = parsed.samples.map((s) => emb.embed(s));
        parsed.samples.length = 0;
        const consistency = minPairwiseSimilarity(vecs);
        if (!(consistency >= ENROLL_MIN_CONSISTENCY)) {
          d.respond(res, 422, { code: "bad_request", reason: "inconsistent", consistency: Math.round(consistency * 1e3) / 1e3, error: "samples do not sound like one speaker" });
          return;
        }
        try {
          const p2 = await d.save({ owner: averageEmbedding(vecs), samples: vecs });
          d.respond(res, 200, { ok: true, enrolledAt: p2.enrolledAt, sampleCount: p2.samples.length, consistency: Math.round(consistency * 1e3) / 1e3 });
        } catch {
          d.respond(res, 500, { code: "internal", error: "could not save the profile" });
        }
      })().catch(() => d.respond(res, 500, { code: "internal", error: "internal" }));
    });
  };
}
function speakerDeleteHandler(d) {
  return (req, res) => {
    if (d.denyNonLoopbackStrict(req, res)) return;
    if (!postOnly(req, res, d)) return;
    if (d.denyCrossOrigin(req, res)) return;
    if (!d.allow(req, "delete")) {
      d.respond(res, 429, { code: "rate_limited", error: "rate limited" });
      return;
    }
    req.resume();
    void d.remove().then(
      (deleted) => d.respond(res, 200, { ok: true, deleted }),
      () => d.respond(res, 500, { code: "internal", error: "internal" })
    );
  };
}

// src/health-lines.ts
var HEALTH_NOTICES = {
  hinglish: {
    stt: "Maya abhi sun nahi pa raha. Thodi der mein apne aap phir try karunga.",
    tts: "Maya ki awaaz abhi band hai, thodi der local awaaz se bolunga.",
    recovered: "Maya wapas aa gaya."
  },
  en: {
    stt: "Maya speech recognition is down. I will retry by myself in a moment.",
    tts: "Maya voice is down; using the local voice for now.",
    recovered: "Maya is back."
  },
  zh: {
    stt: "Maya \u8BED\u97F3\u8BC6\u522B\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u7A0D\u540E\u81EA\u52A8\u91CD\u8BD5\u3002",
    tts: "Maya \u8BED\u97F3\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u5148\u7528\u672C\u5730\u8BED\u97F3\u3002",
    recovered: "Maya \u5DF2\u6062\u590D\u3002"
  }
};

// src/service-health.ts
var SERVICE_NAMES = ["maya-stt", "maya-tts-http", "maya-tts-ws", "talker"];
var GROUP_OF = {
  "maya-stt": "maya",
  "maya-tts-http": "maya",
  "maya-tts-ws": "maya",
  talker: "talker"
};
var SPOKEN_GROUPS = /* @__PURE__ */ new Set(["maya"]);
var SERVICE_HEALTH_DEFAULTS = {
  enabled: "auto",
  failuresToTrip: 3,
  downForMs: 3e4,
  probe: true,
  recoveryNotice: true
};
function scrubErrorText(text) {
  return String(text ?? "").replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]*@/gi, "$1").replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s?#]*)[?#][^\s]*/gi, "$1").replace(/\b(bearer)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [redacted]").replace(/\s+/g, " ").trim().slice(0, 200);
}
function errorText(e) {
  if (e === void 0 || e === null) return "failed";
  if (typeof e === "string") return e;
  const err = e;
  const code = typeof err.code === "string" ? err.code : "";
  const msg = typeof err.message === "string" ? err.message : String(e);
  return code && !msg.includes(code) ? `${code}: ${msg}` : msg;
}
function clampInt(v, min, max, dflt) {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : dflt;
  return Math.min(max, Math.max(min, n));
}
function resolveServiceHealthConfig(raw) {
  const c = raw ?? {};
  return {
    enabled: c.enabled === true || c.enabled === false ? c.enabled : "auto",
    failuresToTrip: clampInt(c.failuresToTrip, 1, 20, SERVICE_HEALTH_DEFAULTS.failuresToTrip),
    downForMs: clampInt(c.downForMs, 1e3, 6e5, SERVICE_HEALTH_DEFAULTS.downForMs),
    probe: c.probe !== false,
    recoveryNotice: c.recoveryNotice !== false
  };
}
var ServiceHealth = class _ServiceHealth {
  o;
  now;
  random;
  setTimer;
  clearTimer;
  entries = /* @__PURE__ */ new Map();
  episodes = /* @__PURE__ */ new Map();
  disposed = false;
  constructor(options) {
    this.o = options;
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
    this.setTimer = options.setTimer ?? ((fn, ms) => {
      const t = setTimeout(fn, ms);
      t.unref?.();
      return t;
    });
    this.clearTimer = options.clearTimer ?? ((t) => clearTimeout(t));
    for (const s of SERVICE_NAMES) this.entries.set(s, _ServiceHealth.freshEntry());
  }
  static freshEntry() {
    return {
      state: "up",
      consecutive: 0,
      ok: 0,
      failed: 0,
      trips: 0,
      downUntil: 0,
      lastOkAt: 0,
      lastErrorAt: 0,
      lastError: null,
      probeOk: 0,
      probeFailed: 0,
      probeTimer: null,
      probeAbort: null
    };
  }
  cfg() {
    return resolveServiceHealthConfig(this.o.config());
  }
  /** Breaker on? `enabled: true`, or 'auto' with remote services configured. Never on after dispose. */
  active() {
    if (this.disposed) return false;
    const e = this.cfg().enabled;
    if (e === false) return false;
    try {
      return e === true || this.o.remoteConfigured();
    } catch {
      return false;
    }
  }
  entry(service) {
    return this.entries.get(service);
  }
  episode(group) {
    let ep = this.episodes.get(group);
    if (!ep) {
      ep = { open: false, noticeSpoken: false, tripped: false };
      this.episodes.set(group, ep);
    }
    return ep;
  }
  /** Report one real request. `ok` false = failure (callers must NOT report aborts / barge-ins). */
  report(service, ok, error) {
    if (!this.active()) return;
    const e = this.entry(service);
    if (!e) return;
    const now = this.now();
    if (ok) {
      e.ok++;
      e.lastOkAt = now;
      e.consecutive = 0;
      if (e.state !== "up") this.recover(service, e);
      else this.maybeCloseEpisode(GROUP_OF[service]);
      return;
    }
    e.failed++;
    e.consecutive++;
    e.lastErrorAt = now;
    e.lastError = this.cleanError(error);
    const ep = this.episode(GROUP_OF[service]);
    ep.open = true;
    const cfg = this.cfg();
    if (e.state === "up" && e.consecutive >= cfg.failuresToTrip) {
      this.trip(service, e, cfg);
    } else if (e.state !== "up" && now >= e.downUntil) {
      e.state = "down";
      e.downUntil = now + cfg.downForMs;
      this.scheduleProbe(service, e, cfg);
    }
  }
  cleanError(error) {
    let t = errorText(error);
    try {
      if (this.o.redact) t = this.o.redact(t);
    } catch {
    }
    return scrubErrorText(t);
  }
  trip(service, e, cfg) {
    e.state = "down";
    e.trips++;
    e.downUntil = this.now() + cfg.downForMs;
    const group = GROUP_OF[service];
    const ep = this.episode(group);
    ep.open = true;
    ep.tripped = true;
    if (SPOKEN_GROUPS.has(group) && !ep.noticeSpoken) {
      ep.noticeSpoken = true;
      try {
        this.o.onOutage?.(group, service === "maya-stt" ? "stt" : "tts");
      } catch {
      }
    }
    this.scheduleProbe(service, e, cfg);
  }
  recover(service, e) {
    e.state = "up";
    e.consecutive = 0;
    e.downUntil = 0;
    this.cancelProbe(e);
    this.maybeCloseEpisode(GROUP_OF[service]);
  }
  /** An episode ends when no service of the group is failing; recovery notice if an outage was announced. */
  maybeCloseEpisode(group) {
    const ep = this.episodes.get(group);
    if (!ep || !ep.open) return;
    for (const s of SERVICE_NAMES) {
      if (GROUP_OF[s] !== group) continue;
      const e = this.entries.get(s);
      if (e && (e.state !== "up" || e.consecutive > 0)) return;
    }
    const announce = ep.tripped && ep.noticeSpoken && this.cfg().recoveryNotice && SPOKEN_GROUPS.has(group);
    ep.open = false;
    ep.noticeSpoken = false;
    ep.tripped = false;
    if (announce) {
      try {
        this.o.onRecovered?.(group);
      } catch {
      }
    }
  }
  /**
   * Claim the one spoken notice of the current outage of the service's group (the P0-1 remote ASR streak
   * notice calls this). Returns true once per outage; when the breaker is inactive it always returns true
   * (upstream/P0-1 behaviour unchanged).
   */
  claimNotice(service) {
    if (!this.active()) return true;
    const ep = this.episode(GROUP_OF[service]);
    ep.open = true;
    if (ep.noticeSpoken) return false;
    ep.noticeSpoken = true;
    return true;
  }
  /** Down now (skip the remote call)? Half-open (down time over) = false: the next request is a trial. */
  isDown(service) {
    if (!this.active()) return false;
    const e = this.entry(service);
    if (!e || e.state === "up") return false;
    if (this.now() < e.downUntil) return true;
    e.state = "half-open";
    return false;
  }
  /** Port for one service (what engines take: no service names inside them). */
  port(service) {
    return {
      isDown: () => this.isDown(service),
      report: (ok, error) => this.report(service, ok, error)
    };
  }
  scheduleProbe(service, e, cfg) {
    this.cancelProbe(e);
    if (!cfg.probe || !this.o.probeFor) return;
    const delay = Math.max(250, Math.round(cfg.downForMs * (0.5 + 0.4 * this.random())));
    e.probeTimer = this.setTimer(() => {
      e.probeTimer = null;
      void this.runProbe(service, e);
    }, delay);
  }
  cancelProbe(e) {
    if (e.probeTimer !== null) this.clearTimer(e.probeTimer);
    e.probeTimer = null;
    if (e.probeAbort) e.probeAbort.abort();
    e.probeAbort = null;
  }
  async runProbe(service, e) {
    if (!this.active() || e.state === "up") return;
    let session = false;
    try {
      session = this.o.sessionActive ? this.o.sessionActive() : true;
    } catch {
      session = false;
    }
    if (!session) return;
    let probe = null;
    try {
      probe = this.o.probeFor?.(service) ?? null;
    } catch {
      probe = null;
    }
    if (!probe) return;
    const ac = new AbortController();
    e.probeAbort = ac;
    const timer = this.setTimer(() => ac.abort(new Error("probe timeout")), this.o.probeTimeoutMs ?? 5e3);
    let ok = false;
    try {
      ok = await probe(ac.signal) === true && !ac.signal.aborted;
    } catch {
      ok = false;
    } finally {
      this.clearTimer(timer);
      if (e.probeAbort === ac) e.probeAbort = null;
    }
    if (this.disposed || !this.active() || e.state === "up") return;
    if (ok) {
      e.probeOk++;
      e.lastOkAt = this.now();
      this.recover(service, e);
      return;
    }
    e.probeFailed++;
    const cfg = this.cfg();
    e.state = "down";
    e.downUntil = this.now() + cfg.downForMs;
    this.scheduleProbe(service, e, cfg);
  }
  snapshot() {
    const cfg = this.cfg();
    const now = this.now();
    const iso = (t) => t > 0 ? new Date(t).toISOString() : null;
    const services = {};
    for (const s of SERVICE_NAMES) {
      const e = this.entries.get(s);
      const down = e.state !== "up" && now < e.downUntil;
      services[s] = {
        state: e.state === "up" ? "up" : down ? "down" : "half-open",
        consecutiveFailures: e.consecutive,
        ok: e.ok,
        failed: e.failed,
        trips: e.trips,
        downForMs: down ? e.downUntil - now : 0,
        lastOkAt: iso(e.lastOkAt),
        lastErrorAt: iso(e.lastErrorAt),
        lastError: e.lastError,
        probes: { ok: e.probeOk, failed: e.probeFailed }
      };
    }
    return {
      active: this.active(),
      config: { failuresToTrip: cfg.failuresToTrip, downForMs: cfg.downForMs, probe: cfg.probe, recoveryNotice: cfg.recoveryNotice },
      services
    };
  }
  /** Clears probes/timers (plugin unload). */
  dispose() {
    this.disposed = true;
    for (const e of this.entries.values()) this.cancelProbe(e);
  }
};
function healthTalker(talk, health, remoteTalker) {
  return async (...args) => {
    const tracked = remoteTalker();
    if (tracked && health.isDown("talker")) return null;
    const out = await talk(...args);
    if (tracked) health.report("talker", out !== null, out === null ? "talker failed or timed out" : void 0);
    return out;
  };
}
function healthNoticeLang(spoken, chineseVoice, noLatinFinal) {
  if (chineseVoice && noLatinFinal) return "zh";
  return spoken;
}
function joinUrl(base, suffix) {
  const url = new URL(base.trim());
  if (url.protocol === "ws:") url.protocol = "http:";
  else if (url.protocol === "wss:") url.protocol = "https:";
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("probe URL must be http(s)");
  if (url.username || url.password) throw new Error("probe URL must not include credentials");
  let path = url.pathname.replace(/\/+$/, "");
  for (const tail of ["/tts/stream", "/audio/speech", "/audio/transcriptions", "/chat/completions"]) {
    if (path.endsWith(tail)) path = path.slice(0, -tail.length);
  }
  url.pathname = `${path}${suffix}`;
  url.search = "";
  url.hash = "";
  return url;
}
function httpGetProbe(base, suffix, apiKey, fetchImpl = fetch) {
  return async (signal) => {
    const url = joinUrl(base, suffix);
    const res = await fetchImpl(url, {
      method: "GET",
      redirect: "error",
      headers: apiKey ? { authorization: `Bearer ${apiKey}` } : void 0,
      signal
    });
    await res.body?.cancel().catch(() => void 0);
    return res.status < 500;
  };
}

// src/service-health-host.ts
function createHealthWiring(d) {
  return {
    probeFor(service) {
      if (service === "maya-stt") {
        const o = d.stt();
        if (!o) return null;
        return async () => (await probeRemoteAsr({ ...o, timeoutMs: Math.min(o.timeoutMs, 5e3) })).ok;
      }
      if (service === "maya-tts-http") {
        const t2 = d.ttsHttp();
        return t2 && t2.baseUrl.trim() ? httpGetProbe(t2.baseUrl, "/voices", t2.apiKey || void 0, d.fetchImpl) : null;
      }
      if (service === "maya-tts-ws") {
        const t2 = d.ttsWs();
        return t2 && t2.url.trim() ? httpGetProbe(t2.url, "/voices", t2.apiKey || void 0, d.fetchImpl) : null;
      }
      const t = d.talker();
      return t && t.baseUrl.trim() ? httpGetProbe(t.baseUrl, "/models", t.apiKey || void 0, d.fetchImpl) : null;
    },
    speak(kind) {
      const sid = d.activeSession();
      if (!sid || !d.canSpeak(sid)) return;
      const lang = healthNoticeLang(d.spokenLang(sid), d.chineseVoice(), d.detectedLang(sid) === void 0);
      d.enqueue(sid, HEALTH_NOTICES[lang][kind]);
    }
  };
}

// src/diagnostics-host.ts
import { readdir as readdir3, readFile as readFile4 } from "node:fs/promises";
import { homedir as homedir2, platform } from "node:os";
import { dirname as dirname3, join as join8 } from "node:path";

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

// src/diagnostics-host.ts
var DIAGNOSTICS_PATH = "/diagnostics";
var pluginVersionCache;
async function pluginVersion() {
  if (pluginVersionCache !== void 0) return pluginVersionCache;
  try {
    const j = JSON.parse(await readFile4(new URL("../package.json", import.meta.url), "utf8"));
    pluginVersionCache = typeof j.version === "string" ? j.version : null;
  } catch {
    pluginVersionCache = null;
  }
  return pluginVersionCache;
}
var dshVersionCache;
async function dshVersion() {
  if (dshVersionCache !== void 0) return dshVersionCache;
  dshVersionCache = null;
  const env = process.env.DSH_VERSION;
  if (env && /^[0-9A-Za-z.+-]{1,40}$/.test(env)) return dshVersionCache = env;
  for (const start of [process.argv[1], process.cwd()]) {
    let dir = start ? dirname3(start) : "";
    for (let i = 0; dir && i < 12; i++) {
      for (const pkg of ["@deepseek-ai/dsh-host-webserver", "@deepseek-ai/dsh"]) {
        try {
          const j = JSON.parse(await readFile4(join8(dir, "node_modules", pkg, "package.json"), "utf8"));
          if (typeof j.version === "string") return dshVersionCache = j.version;
        } catch {
        }
      }
      const up = dirname3(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  return dshVersionCache;
}
async function modelDirPresent(cacheDir, repo) {
  try {
    return (await readdir3(join8(cacheDir, repo))).length > 0;
  } catch {
    return false;
  }
}
async function buildDiagnostics(d) {
  const now = (d.now ?? Date.now)();
  const safe = async (fn) => {
    try {
      return await fn();
    } catch (e) {
      return { error: String(e?.message ?? e) };
    }
  };
  const providers = {};
  const list = await safe(() => d.providers?.() ?? []);
  for (const p2 of Array.isArray(list) ? list : []) {
    if (!p2 || typeof p2.name !== "string" || typeof p2.snapshot !== "function") continue;
    providers[p2.name.slice(0, 64)] = await safe(() => p2.snapshot());
  }
  const payload = {
    generatedAt: new Date(now).toISOString(),
    plugin: { name: "dsh-voice-mode", version: await pluginVersion(), buildTag: d.buildTag },
    runtime: { node: process.version, dsh: await dshVersion(), platform: `${platform()}-${process.arch}` },
    services: await safe(d.services),
    latency: await safe(d.latency),
    models: await safe(d.models),
    providers
  };
  return redactDiagnostics(payload, homedir2());
}
function createDiagnosticsRoute(d) {
  return (req, res) => {
    if (d.denyNonLoopback(req, res)) return;
    if (d.denyCrossOrigin(req, res)) return;
    if (!d.rateOk(req)) {
      d.respondJson(res, 429, { code: "rate_limited", error: "rate limited" });
      return;
    }
    if (req.method !== "GET") {
      res.setHeader("allow", "GET");
      d.respondJson(res, 405, { code: "method_not_allowed", error: "GET required" });
      return;
    }
    res.setHeader("cache-control", "no-store");
    if (!d.active()) {
      d.respondJson(res, 200, { active: false });
      return;
    }
    void buildDiagnostics(d).then(
      (payload) => d.respondJson(res, 200, { active: true, ...payload }),
      () => d.respondJson(res, 500, { code: "internal", error: "diagnostics failed" })
    );
  };
}

// src/index.ts
var BUILD_TAG = (() => {
  const v = globalThis.__DSHVM_BUILD_TAG__;
  return typeof v === "string" && v ? v : "unknown";
})();
var name = "voice-mode";
var NS_VOICE_MODE = "voice-mode";
var MUTED_STREAMS_WITHOUT_TURN = 4;
var BASE_PATH = "/voice-mode";
var PREVIEW_NETWORK_PATTERN = /fetch failed|ECONN|ENOTFOUND|getaddrinfo|ETIMEDOUT|EAI_AGAIN|network|unreachable|socket hang up|aborted|WebSocket error/i;
var PREVIEW_AUTH_PATTERN = /HTTP 401|HTTP 403|unauthorized|invalid[ _-]?api[ _-]?key|incorrect api key|authentication failed|missing api key/i;
var PREVIEW_ENGINE_PATTERN = /model download|model verify|init failed|child exited|tts child|local TTS|prepare|sherpa|local Kokoro|closed|init cooldown/i;
var PREVIEW_TEXT_PATTERN = /empty or invalid audio|invalid audio|invalid text|too long|truncat|exceeds \d+ bytes|bad_payload|bad_audio|invalid base64|textual body/i;
function classifyPreviewError(msg) {
  if (PREVIEW_TEXT_PATTERN.test(msg)) return "text";
  if (PREVIEW_AUTH_PATTERN.test(msg)) return "auth";
  if (PREVIEW_NETWORK_PATTERN.test(msg)) return "network";
  if (PREVIEW_ENGINE_PATTERN.test(msg)) return "engine";
  return "unknown";
}
var PREVIEW_ERROR_CODES = {
  network: "preview_network",
  engine: "preview_engine",
  text: "preview_text",
  auth: "preview_auth",
  unknown: "preview_unknown"
};
var respondJson2 = (res, status, payload) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
};
var VOICE_SPOKEN_SECTION = "voice-mode:spoken-format";
var VOICE_SPOKEN_SECTION_ORDER = 10300;
var inject = ["webServer", "settings", "sessions"];
var defaultModelCacheDir = () => process.platform === "win32" ? join9(process.env.LOCALAPPDATA ?? join9(homedir3(), "AppData", "Local"), "dsh-voice-mode", "models") : join9(homedir3(), ".cache", "dsh-voice-mode", "models");
var VOICE_SETTINGS_DEFAULTS = {
  ttsEngine: "edge",
  kokoroModel: "int8",
  voice: "zh-CN-XiaoxiaoNeural",
  rate: 1.1,
  interruptLevel: 0,
  silenceMs: 1500,
  idleTimeoutMinutes: 5,
  modelHost: "",
  autoSend: true,
  autoResume: false,
  mode: "toggle",
  readAloud: "voice",
  showCaptions: true,
  showStatusBar: true,
  // 批 7O（ADR-0006）：bargeInMode 默认 'auto' → 'detect'（I10 豁免：ADR-0006 已 accepted 拍板，
  // 老用户显式 auto 不受影响，新用户/未调过的用户开箱即对）。
  bargeInMode: "detect",
  echoGateDb: 6,
  shortcut: "Ctrl+Shift+V",
  composerShortcut: "Alt+Enter",
  spokenFormat: true,
  senseVoice: true,
  wakeWord: "",
  toolBeep: false,
  senseITN: true,
  // 批 3：captionFontSize 默认 0（12px），与现状 client.tsx 外层 fontSize:12 视觉零变化；
  //   captionMaxWidth 默认 1（70vw）：视口 <686px 时窄于现状 480px；≈686px 时接近；>686px 时宽于 480px（取舍见 schema description）。
  captionFontSize: 0,
  captionMaxWidth: 1,
  // 批 5：backchannel 默认 true（产品决策；关 = 不挂 onBackchannel 回调，行为等同改造前）。
  backchannelYield: true,
  // Issue #15 批 1 / ADR-0012：打断抢救默认开（I10 有意豁免：默认体验破损=本 issue 存在原因）。
  bargeInSalvage: true,
  // Issue #15 批 4：LLM 纠错默认关（默认开=未申报的 I10 豁免+每条多一次 RTT/token）。
  llmCorrect: false,
  // E1：在线预设默认空 = 手动（沿用 Config 文件值，零行为变化）。
  openaiPreset: "",
  openaiBaseUrl: "",
  openaiModel: "",
  openaiApiKey: "",
  // Q2 Key 跟预设走：面板按预设存的 key 表（空对象 = 全未配）。
  openaiApiKeys: {},
  mimoApiKey: "",
  // P1-3：纠错词表默认空（与 Config 层 asrReplacements 默认 [] 对齐）。
  asrReplacements: [],
  // 批 G 任务 3：让位窗口默认 1500ms（与改造前批 5 行为字节等价；用户可调 500-3000ms）。
  yieldMs: 1500,
  // Maya patch P0-3: remote ASR panel fields (defaults = bundle RemoteAsrConfig defaults; empty URL = upstream).
  ...REMOTE_ASR_SETTING_DEFAULTS
};
var DESC = {
  ttsEngine: en.descTtsEngine,
  kokoroModel: en.descKokoroModel,
  voice: en.descVoice,
  rate: en.descRate,
  interruptLevel: en.descInterrupt,
  silenceMs: en.descSilence,
  idleTimeoutMinutes: en.descIdle,
  modelHost: en.descModelHost,
  autoSend: en.descAutoSend,
  autoResume: en.descAutoResume,
  mode: en.descMode,
  readAloud: en.descReadAloud,
  showCaptions: en.descShowCaptions,
  showStatusBar: en.descShowStatusBar,
  composerShortcut: en.descComposerShortcut,
  bargeInMode: en.descBargeIn,
  echoGateDb: en.descEchoGate,
  shortcut: en.descShortcut,
  spokenFormat: en.descSpokenFormat,
  senseVoice: en.descSenseVoice,
  wakeWord: en.descWakeWord,
  toolBeep: en.descToolBeep,
  senseITN: en.descSenseITN,
  captionFontSize: en.descCaptionFontSize,
  captionMaxWidth: en.descCaptionMaxWidth,
  backchannelYield: en.descBackchannelYield,
  bargeInSalvage: en.descBargeInSalvage,
  llmCorrect: en.descLlmCorrect,
  openaiPreset: en.descOpenaiPreset,
  openaiBaseUrl: en.descOpenaiBaseUrl,
  openaiModel: en.descOpenaiModel,
  openaiApiKey: en.descOpenaiApiKey,
  openaiApiKeys: en.descOpenaiApiKeys,
  mimoApiKey: en.descMimoApiKey,
  asrReplacements: en.descAsrReplacements,
  yieldMs: en.descYieldMs
};
function createVoiceSettingsSchema(defs) {
  const d = { ...VOICE_SETTINGS_DEFAULTS, ...defs };
  return z2.object({
    ttsEngine: z2.union(TTS_ENGINE_KINDS2.map((k) => z2.const(k))).default(d.ttsEngine).description(
      DESC.ttsEngine
    ),
    kokoroModel: z2.union([z2.const("int8"), z2.const("fp32")]).default(d.kokoroModel).description(
      DESC.kokoroModel
    ),
    voice: z2.string().default(d.voice).description(
      DESC.voice
    ),
    rate: z2.number().min(0.5).max(2).default(d.rate).description(DESC.rate),
    interruptLevel: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(d.interruptLevel).description(
      DESC.interruptLevel
    ),
    silenceMs: z2.number().min(500).max(3e4).default(d.silenceMs).description(DESC.silenceMs),
    idleTimeoutMinutes: z2.number().min(1).max(120).default(d.idleTimeoutMinutes).description(DESC.idleTimeoutMinutes),
    modelHost: z2.string().default(d.modelHost).description(DESC.modelHost),
    autoSend: z2.boolean().default(d.autoSend).description(DESC.autoSend),
    // 批 7N 重做 5/5：与 strings.ts descAutoResume 同步——明确「下次进入语音会话即生效」。
    autoResume: z2.boolean().default(d.autoResume).description(DESC.autoResume),
    mode: z2.union([z2.const("toggle"), z2.const("hold"), z2.const("once")]).default(d.mode).description(DESC.mode),
    readAloud: z2.union([z2.const("voice"), z2.const("always"), z2.const("off")]).default(d.readAloud).description(DESC.readAloud),
    showCaptions: z2.boolean().default(d.showCaptions).description(DESC.showCaptions),
    showStatusBar: z2.boolean().default(d.showStatusBar).description(DESC.showStatusBar),
    composerShortcut: z2.string().default(d.composerShortcut).description(DESC.composerShortcut),
    bargeInMode: z2.union([z2.const("auto"), z2.const("manual"), z2.const("detect")]).default(d.bargeInMode).description(DESC.bargeInMode),
    echoGateDb: z2.number().min(3).max(12).default(d.echoGateDb).description(
      DESC.echoGateDb
    ),
    shortcut: z2.string().default(d.shortcut).description(DESC.shortcut),
    spokenFormat: z2.boolean().default(d.spokenFormat).description(DESC.spokenFormat),
    senseVoice: z2.boolean().default(d.senseVoice).description(DESC.senseVoice),
    wakeWord: z2.string().default(d.wakeWord).description(DESC.wakeWord),
    toolBeep: z2.boolean().default(d.toolBeep).description(DESC.toolBeep),
    senseITN: z2.boolean().default(d.senseITN).description(DESC.senseITN),
    captionFontSize: z2.union([z2.const(0), z2.const(1), z2.const(2), z2.const(3)]).default(d.captionFontSize).description(
      DESC.captionFontSize
    ),
    captionMaxWidth: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(d.captionMaxWidth).description(
      DESC.captionMaxWidth
    ),
    backchannelYield: z2.boolean().default(d.backchannelYield).description(
      DESC.backchannelYield
    ),
    // Issue #15 批 1 / ADR-0012：打断语音抢救（默认 true，I10 有意豁免）。
    bargeInSalvage: z2.boolean().default(d.bargeInSalvage).description(
      DESC.bargeInSalvage
    ),
    // Issue #15 批 4：LLM 纠错（默认 false）。
    llmCorrect: z2.boolean().default(d.llmCorrect).description(
      DESC.llmCorrect
    ),
    // E1：在线预设 id（'' = 手动沿用 Config 文件；已知 id 见 tts-openai.ts OPENAI_PRESETS）。
    openaiPreset: z2.string().default(d.openaiPreset).description(
      DESC.openaiPreset
    ),
    // 2026-11-19：在线 TTS 的 URL/模型/key 允许在设置卡片里填（不必改 profile YAML）。
    openaiBaseUrl: z2.string().default(d.openaiBaseUrl).description(DESC.openaiBaseUrl),
    openaiModel: z2.string().default(d.openaiModel).description(DESC.openaiModel),
    // secret：GET /settings 会把它抹成空串，只回 hasOpenaiApiKey 布尔；POST 可写。
    openaiApiKey: z2.string().role("secret").default(d.openaiApiKey).description(DESC.openaiApiKey),
    // Q2 Key 跟预设走：面板按预设存的 key 表（值须为字符串；非字符串由 zod 拒收回 400）。
    openaiApiKeys: z2.dict(z2.string()).default(d.openaiApiKeys ?? {}).description(DESC.openaiApiKeys),
    mimoApiKey: z2.string().role("secret").default(d.mimoApiKey).description(DESC.mimoApiKey),
    // P1-3：用户纠错词表（默认空；非法条目由 zod 整表拒绝，POST 回 400；上限 200 条与设置卡片一致，防超大覆盖层）。
    asrReplacements: z2.array(AsrReplacementSchema).max(200).default(d.asrReplacements).description(
      DESC.asrReplacements
    ),
    yieldMs: z2.number().min(500).max(3e3).default(d.yieldMs).description(
      DESC.yieldMs
    ),
    // Maya patch P0-3: remote ASR in the Settings panel (settings > bundle remoteAsr; key is host-only).
    remoteAsrBaseUrl: z2.string().max(2048).pattern(REMOTE_ASR_URL_PATTERN).default(d.remoteAsrBaseUrl).description(en.descRemoteAsrBaseUrl),
    remoteAsrModel: z2.string().max(200).default(d.remoteAsrModel).description(en.descRemoteAsrModel),
    remoteAsrLanguage: z2.string().max(32).default(d.remoteAsrLanguage).description(en.descRemoteAsrLanguage),
    remoteAsrApiKey: z2.string().role("secret").default(d.remoteAsrApiKey).description(en.descRemoteAsrApiKey),
    remoteAsrTimeoutMs: z2.number().min(1e3).max(6e4).default(d.remoteAsrTimeoutMs).description(en.descRemoteAsrTimeoutMs),
    remoteAsrOnFailure: z2.union([z2.const("drop"), z2.const("local")]).default(d.remoteAsrOnFailure).description(en.descRemoteAsrOnFailure),
    remoteAsrHidePartials: z2.boolean().default(d.remoteAsrHidePartials).description(en.descRemoteAsrHidePartials),
    remoteAsrFailureNotice: z2.string().max(300).default(d.remoteAsrFailureNotice).description(en.descRemoteAsrFailureNotice)
  });
}
var VoiceSettingsSchema = createVoiceSettingsSchema();
var RemoteAsrConfig = z2.object({
  baseUrl: z2.string().default("").description("OpenAI-compatible ASR base URL, e.g. http://192.168.0.10:8201/v1 (Maya Transcribe). Empty = built-in SenseVoice."),
  model: z2.string().default("maya-transcribe").description("Model name sent to the ASR server."),
  language: z2.string().default("").description("Optional language hint (e.g. hi). Empty = server default."),
  apiKey: z2.string().role("secret").default("").description("Bearer key; leave empty for servers without auth."),
  hidePartials: z2.boolean().default(true).description("Hide live zipformer partials (zh/en only) and show only the remote final text."),
  timeoutMs: z2.number().min(1e3).max(6e4).default(15e3).description("Per-segment timeout."),
  onFailure: z2.union([z2.const("drop"), z2.const("local")]).default("drop").description("On remote failure: drop the segment (nothing is sent) or use the built-in zh/en recogniser text."),
  failureNotice: z2.string().default("Speech recognition is unavailable right now.").description("Spoken once per failure streak (empty = status bar only)."),
  partialIntervalMs: z2.number().min(0).max(1e4).default(0).description("Live preview caption while speaking: send the segment-so-far every N ms (0 = off; values under 500 are raised to 500). Caption only; only the final text is sent.")
});
var ProgressSpeechSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(PROGRESS_DEFAULTS.enabled).description("Speak a short line when the agent starts a tool, and once more if it is still running. 'auto' = only when remoteAsr is configured."),
  language: z2.union([z2.const("auto"), z2.const("hinglish"), z2.const("en")]).default(PROGRESS_DEFAULTS.language).description("Language of the progress and attention lines. 'auto' = language of the user's last final transcript (Hinglish never goes to a Chinese Edge/Kokoro voice)."),
  startTemplate: z2.string().default(PROGRESS_DEFAULTS.startTemplate).description("Spoken when a tool starts; {tool} = spoken tool label."),
  stillTemplate: z2.string().default(PROGRESS_DEFAULTS.stillTemplate).description("Spoken once if the tool is still running after stillAfterMs."),
  stillAfterMs: z2.number().min(0).max(3e5).default(PROGRESS_DEFAULTS.stillAfterMs).description("0 = never say the still-working line."),
  minGapMs: z2.number().min(0).max(6e4).default(PROGRESS_DEFAULTS.minGapMs),
  maxPerTurn: z2.number().min(0).max(50).default(PROGRESS_DEFAULTS.maxPerTurn),
  silentTools: z2.array(z2.string()).default(PROGRESS_DEFAULTS.silentTools).description("Tool-name substrings that are never announced."),
  labels: z2.dict(z2.string()).default({}).description('Tool-name substring \u2192 spoken label, e.g. { splitwise: "Splitwise check" }.'),
  useTalker: z2.boolean().default(false).description("C3: also speak a one-line talker summary of what a tool just found (same minGapMs/maxPerTurn budget; never over the answer).")
});
var AttentionSpeechSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(ATTENTION_DEFAULTS.enabled).description("Announce on-screen approvals/questions by voice. 'auto' = only when remoteAsr is configured. Voice never approves or denies."),
  approvalTemplate: z2.string().default(ATTENTION_DEFAULTS.approvalTemplate).description("Spoken once per approval request; {tool} = spoken tool label."),
  questionTemplate: z2.string().default(ATTENTION_DEFAULTS.questionTemplate).description("Spoken when the agent asks the user a question on screen."),
  questionTools: z2.array(z2.string()).default(ATTENTION_DEFAULTS.questionTools).description('Tool-name substrings treated as "asking the user".')
});
var SpokenStyleSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(SPOKEN_STYLE_DEFAULTS.enabled).description("Add the Hinglish spoken-style rules to the voice prompt. 'auto' = only when remoteAsr is configured."),
  hindiScript: z2.union([z2.const("roman"), z2.const("devanagari")]).default(SPOKEN_STYLE_DEFAULTS.hindiScript).description("Script for Hindi words in spoken replies: roman (for voices that read Roman text) or devanagari.")
});
var MayaTtsSchema = z2.object({
  stream: z2.boolean().default(false).description("With ttsEngine=openai: stream each sentence over Maya's WebSocket (first audio in ~0.1 s); falls back to /audio/speech on failure. Off = unchanged."),
  wsUrl: z2.string().default("").description("WebSocket URL, e.g. ws://192.168.0.10:8202/v1/tts/stream. Empty = derived from the openai baseUrl."),
  language: z2.string().default("").description("Optional language hint (hi, en, ...). Empty = the server guesses from the script."),
  firstAudioTimeoutMs: z2.number().min(500).max(3e4).default(3e3).description("No audio within this time = use /audio/speech for this sentence."),
  idleTimeoutMs: z2.number().min(500).max(3e4).default(3e3).description("Longest gap between audio frames once a sentence started.")
});
var ServiceHealthSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(SERVICE_HEALTH_DEFAULTS.enabled).description("Circuit breaker for the remote voice services. 'auto' = only when remoteAsr is configured."),
  failuresToTrip: z2.number().min(1).max(20).default(SERVICE_HEALTH_DEFAULTS.failuresToTrip).description("Consecutive failures that mark a service down."),
  downForMs: z2.number().min(1e3).max(6e5).default(SERVICE_HEALTH_DEFAULTS.downForMs).description("How long a service stays down before it is tried again (ms)."),
  probe: z2.boolean().default(SERVICE_HEALTH_DEFAULTS.probe).description("Probe a down service in the background (only while a voice session is active)."),
  recoveryNotice: z2.boolean().default(SERVICE_HEALTH_DEFAULTS.recoveryNotice).description("Speak a short line when the service is back.")
});
var StatusTemplatesSchema = (d) => z2.object({
  busy: z2.string().default(d.busy).description("A tool is running. {tool} {elapsed} {done} {steps}."),
  thinking: z2.string().default(d.thinking).description("No tool is running. {elapsed} {done} {steps}.")
});
var StatusSpeechSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(STATUS_DEFAULTS.enabled).description("Answer short status questions from progress state instead of sending them to the agent. 'auto' = only when remoteAsr is configured."),
  phrases: z2.array(z2.string()).default(STATUS_DEFAULTS.phrases).description("Status phrases (whole words, case-insensitive)."),
  fillers: z2.array(z2.string()).default(STATUS_DEFAULTS.fillers).description("Words allowed around a status phrase; any other word means it is not a status question."),
  maxWords: z2.number().min(1).max(20).default(STATUS_DEFAULTS.maxWords).description("Longer utterances are always sent to the agent."),
  language: z2.union([z2.const("auto"), z2.const("hinglish"), z2.const("english")]).default(STATUS_DEFAULTS.language),
  hinglish: StatusTemplatesSchema(STATUS_DEFAULTS.hinglish),
  english: StatusTemplatesSchema(STATUS_DEFAULTS.english),
  useTalker: z2.boolean().default(false).description("Summarise the latest tool results with the talker LLM (falls back to the template).")
});
var SummaryTemplatesSchema = (d) => z2.object({
  tools: z2.string().default(d.tools).description('{tools} ("3 tools") {count} {elapsed} {steps}.'),
  noTools: z2.string().default(d.noTools).description("Used when no tool ran. {elapsed} {steps}.")
});
var TurnSummarySchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(TURN_SUMMARY_DEFAULTS.enabled).description("Speak a one-line outcome before the answer of a long turn. 'auto' = only when remoteAsr is configured."),
  minDurationMs: z2.number().min(0).max(6e5).default(TURN_SUMMARY_DEFAULTS.minDurationMs).description("Long turn = at least this long (0 = ignore)..."),
  minTools: z2.number().min(0).max(100).default(TURN_SUMMARY_DEFAULTS.minTools).description("...or at least this many tools (0 = ignore)."),
  holdMs: z2.number().min(0).max(1e4).default(TURN_SUMMARY_DEFAULTS.holdMs).description("Max delay of the first answer sentences while waiting to know the step is the last one."),
  language: z2.union([z2.const("auto"), z2.const("hinglish"), z2.const("english")]).default(TURN_SUMMARY_DEFAULTS.language),
  hinglish: SummaryTemplatesSchema(TURN_SUMMARY_DEFAULTS.hinglish),
  english: SummaryTemplatesSchema(TURN_SUMMARY_DEFAULTS.english),
  useTalker: z2.boolean().default(false).description("One-sentence talker summary instead of the template (template on timeout).")
});
var VoicePolicySchema = z2.object({
  mode: z2.union([z2.const("auto"), z2.const("strict"), z2.const("standard"), z2.const("off")]).default(VOICE_POLICY_DEFAULTS.mode).description("strict = risky voice prompts wait for an on-screen Send; standard = never held (audit only); 'auto' = strict only when remoteAsr is configured, else off."),
  riskyPatterns: z2.array(z2.string()).default([]).description("Extra risky patterns: word, stem* or a phrase (added to the built-in en/hi/Hinglish list)."),
  safeTools: z2.array(z2.string()).default([]).description('Safe phrases / tool or command names never counted as risky (e.g. "drop-down", "git status").')
});
var ReadBackSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(READ_BACK_DEFAULTS.enabled).description(`Speak "Aap keh rahe ho: ..." and wait for an on-screen Send/Edit. 'auto' = only when remoteAsr is configured.`),
  minWords: z2.number().min(1).max(500).default(READ_BACK_DEFAULTS.minWords).description("Prompts with more words than this are read back."),
  maxSpokenWords: z2.number().min(1).max(60).default(READ_BACK_DEFAULTS.maxSpokenWords).description("At most this many words are spoken back.")
});
var VoiceAuditSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(VOICE_AUDIT_DEFAULTS.enabled).description("Record heard/sent text and decisions per voice session. 'auto' = only when remoteAsr is configured."),
  retentionDays: z2.number().min(1).max(3650).default(VOICE_AUDIT_DEFAULTS.retentionDays).description("Day files older than this are deleted.")
});
var VoiceRouterSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(VOICE_ROUTER_DEFAULTS.enabled).description("Route final transcripts: control words and status answered locally, small talk answered by the talker, everything else sent to the agent. 'auto' = only when remoteAsr is configured."),
  llm: z2.boolean().default(VOICE_ROUTER_DEFAULTS.llm).description("Ask the talker LLM (talker.baseUrl must be set) when no rule matches. Off = rules only."),
  minConfidence: z2.number().min(0).max(1).default(VOICE_ROUTER_DEFAULTS.minConfidence).description("LLM answers below this confidence go to the agent."),
  routeTimeoutMs: z2.number().min(100).max(2500).default(VOICE_ROUTER_DEFAULTS.routeTimeoutMs).description("Routing deadline; slower = sent to the agent."),
  llmMaxWords: z2.number().min(1).max(200).default(VOICE_ROUTER_DEFAULTS.llmMaxWords).description("Longer utterances skip the LLM and go to the agent."),
  controlWords: z2.dict(z2.array(z2.string())).default({}).description("Extra control phrases per action: stop, repeat, slower, faster, louder, quieter, new-session."),
  contextTurns: z2.number().min(0).max(20).default(VOICE_ROUTER_DEFAULTS.contextTurns).description("Recent conversation lines given to the chat talker."),
  riskyWords: z2.array(z2.string()).default([]).description("Extra risky words; risky utterances always go to the agent, never to chat.")
});
var SpeakerVerifySchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(SPEAKER_VERIFY_DEFAULTS.enabled).description("Drop final segments that do not sound like the enrolled owner. 'auto' never enables it: it only suggests it in Settings when allowLan is on."),
  threshold: z2.number().min(0).max(1).default(SPEAKER_VERIFY_DEFAULTS.threshold).description("Cosine similarity needed to accept a segment (higher = stricter)."),
  minSegmentMs: z2.number().min(0).max(1e4).default(SPEAKER_VERIFY_DEFAULTS.minSegmentMs).description("Shorter segments are dropped while verification is on (too short to verify).")
});
var SpeechNormalizeSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(SPEECH_NORMALIZE_DEFAULTS.enabled).description("Read numbers, money (lakh/crore), dates, times, URLs and code names naturally; say once that code or a table is on screen. 'auto' = only when remoteAsr is configured."),
  language: z2.union([z2.const("auto"), z2.const("hinglish"), z2.const("en")]).default(SPEECH_NORMALIZE_DEFAULTS.language).description("'auto' = language of each sentence (fallback: your last message).")
});
var MayaEmotionEntrySchema = z2.object({
  voice: z2.string().description("Maya voice for the whole sentence (GET /v1/voices), e.g. Vaidehi."),
  say: z2.string().description('Spoken in place of the tag, e.g. "haha," for laugh or "," for break. Empty = tag dropped.'),
  instructions: z2.string().description("Sent as `instructions` on the HTTP path (OpenAI gpt-4o-mini-tts honours it; Maya ignores it)."),
  style: z2.string().description("Reserved for a server with style control; not sent today.")
});
var MayaEmotionSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(MAYA_EMOTION_DEFAULTS.enabled).description("'auto' = only when mayaTts.stream is on. With an empty map nothing changes."),
  map: z2.dict(MayaEmotionEntrySchema).default({}).description("Keys: laugh, sigh, emphasis, whisper, break. Tags without an entry keep today's behaviour (stripped).")
});
var DeviceTuningSchema = z2.object({
  enabled: z2.union([z2.boolean(), z2.const("auto")]).default(DEVICE_TUNING_DEFAULTS.enabled).description("Speakers: echo gate \u2265 8 dB and \u2265 0.3 s of speech before barge-in; phones: \u2265 9 dB and \u2265 0.4 s; headsets unchanged. 'auto' = only when remoteAsr is configured.")
});
var mobileFlag = z2.union([z2.boolean(), z2.const("auto")]);
var MobileSchema = z2.object({
  pushToTalk: mobileFlag.default(MOBILE_DEFAULTS.pushToTalk).description("Large hold-to-talk pad while voice mode is on. 'auto' = phones/touch devices when remoteAsr is configured."),
  wakeLock: mobileFlag.default(MOBILE_DEFAULTS.wakeLock).description("Keep the screen on while voice mode is on (Screen Wake Lock). 'auto' = phones/touch devices when remoteAsr is configured.")
});
var MayaWakeSchema = z2.object({
  enabled: z2.boolean().default(MAYA_WAKE_DEFAULTS.enabled).description("Wake standby listens for the phrases below through remote ASR (short windows, rate-limited). Needs remoteAsr."),
  engine: z2.union([z2.const("asr-prefix"), z2.const("kws")]).default(MAYA_WAKE_DEFAULTS.engine).description("asr-prefix = short windows to remote ASR + phrase prefix match. 'kws' has no Hindi model yet and uses asr-prefix."),
  phrases: z2.array(z2.string()).default(MAYA_WAKE_DEFAULTS.phrases).description("Wake phrases (at least 6 letters each, any script); the transcript must start with one of them."),
  windowMs: z2.number().min(500).max(2e3).default(MAYA_WAKE_DEFAULTS.windowMs).description("Longest audio window sent per check (ms)."),
  maxPerMinute: z2.number().min(1).max(60).default(MAYA_WAKE_DEFAULTS.maxPerMinute).description("Most checks per voice session per minute.")
});
var TalkerSchema = z2.object({
  baseUrl: z2.string().default(TALKER_DEFAULTS.baseUrl).description("OpenAI-compatible base URL, e.g. http://192.168.0.10:8091/v1. Empty = dsh llm service (agent default model)."),
  model: z2.string().default(TALKER_DEFAULTS.model).description("Model name for the OpenAI-compatible endpoint, e.g. qwen4-35b-a3b."),
  apiKey: z2.string().role("secret").default("").description("Bearer key; leave empty for servers without auth."),
  maxTokens: z2.number().min(8).max(200).default(TALKER_DEFAULTS.maxTokens),
  timeoutMs: z2.number().min(300).max(1e4).default(TALKER_DEFAULTS.timeoutMs).description("After this the template is spoken instead."),
  reasoningOff: z2.boolean().default(TALKER_DEFAULTS.reasoningOff).description('Send reasoning_effort "off" (fast short replies).')
});
var OpenAiTtsConfig = z2.object({
  baseUrl: z2.string().default("").description("API base URL, e.g. https://api.openai.com/v1, https://openrouter.ai/api/v1 or a self-hosted server."),
  apiKey: z2.string().role("secret").default("").description("Bearer key; leave empty for servers without auth."),
  apiKeys: z2.dict(z2.string().role("secret")).role("secret").default({}).description("Per-preset key override keyed by preset id (apiKeys[id] wins over apiKey). Keeps one credential per provider without editing the single key on every switch."),
  model: z2.string().default("").description("Model name sent to the server."),
  voice: z2.string().default("").description("Default voice name on the server (the voice setting overrides it)."),
  instructions: z2.string().default("").description("Optional style instructions for models that accept them."),
  responseFormat: z2.union([z2.const("mp3"), z2.const("wav")]).default("mp3"),
  timeoutMs: z2.number().min(1e3).max(6e4).default(8e3).description("Per-sentence timeout; slower counts as unavailable."),
  fallback: z2.union([z2.const("none"), z2.const("vits"), z2.const("kokoro")]).default("none").description("Local engine used while the server is unreachable or slow."),
  fallbackVoice: z2.string().default("").description("Voice for the fallback engine (empty = its default).")
});
var MimoTtsConfig = z2.object({
  apiKey: z2.string().role("secret").default("").description("MiMo API key (sent as the api-key header; never reuse another vendor key here)."),
  baseUrl: z2.string().default("https://api.xiaomimimo.com/v1").description("MiMo API base URL; defaults to the official endpoint."),
  model: z2.string().default("mimo-v2.5-tts").description("Model id: mimo-v2.5-tts / mimo-v2.5-tts-voicedesign / mimo-v2.5-tts-voiceclone."),
  voice: z2.string().default("mimo_default").description("Preset voice id (the voice setting overrides it)."),
  instructions: z2.string().default("").description("Natural-language style instruction (emotion, dialect, pace)."),
  responseFormat: z2.union([z2.const("wav"), z2.const("mp3")]).default("wav").description("Container format; raw pcm is not supported because it cannot be labelled with a decodable MIME."),
  timeoutMs: z2.number().min(1e3).max(6e4).default(8e3).description("Per-sentence timeout; slower counts as unavailable."),
  fallback: z2.union([z2.const("none"), z2.const("vits"), z2.const("kokoro")]).default("none").description("Local engine used while the server is unreachable or slow."),
  fallbackVoice: z2.string().default("").description("Voice for the fallback engine (empty = its default).")
});
var Config = z2.object({
  enabled: z2.boolean().default(true),
  cacheDir: z2.string().default(defaultModelCacheDir()),
  modelHost: z2.string().default("https://huggingface.co"),
  ttsEngine: z2.union(TTS_ENGINE_KINDS2.map((k) => z2.const(k))).default("edge"),
  openaiTts: OpenAiTtsConfig,
  mimoTts: MimoTtsConfig,
  kokoroModel: z2.union([z2.const("int8"), z2.const("fp32")]).default("int8"),
  allowLan: z2.boolean().default(false),
  asrReplacements: z2.array(AsrReplacementSchema).default([]),
  allowCustomModelHost: z2.boolean().default(false),
  voice: z2.string().default("zh-CN-XiaoxiaoNeural"),
  // I3（Issue #15 审查 Important）：数值旋钮补 min/max，与 VoiceSettingsValue schema
  // （createVoiceSettingsSchema）逐字段一致。早年 Config 层是裸 z.number()——cordis.patch.yml
  // 手滑写 rate:5 会得到五倍速朗读、silenceMs:10 会把每句话按音节碎切，且没有任何一层会拦。
  // 两层同界：Config 是 baseline、settings schema 是覆盖层，任一层失守都让非法值直达运行时。
  rate: z2.number().min(0.5).max(2).default(1.1),
  interruptLevel: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(0),
  silenceMs: z2.number().min(500).max(3e4).default(1500),
  idleTimeoutMinutes: z2.number().min(1).max(120).default(5),
  // 设置面板字段（与 VoiceSettingsValue 一一对应；0.1.7+ 由插件自身 Config 派生读取）。
  // 注意：刻意不标 .volatile() —— schemastery 3.18.4 的 volatile 会破坏 schema 函数
  // 调用形态（sv({}) → {field:{}}），而 0.1.5-rc.3 起的设置分层会调用插件 Config 做
  // merge，{} 透过 mergeLayers 污染并触发 ValidationError（2026-09-23 实测）。
  // 0.1.7 功能读取走 config 直接读，不依赖 volatile（仅官方 UI 自动投影受影响，
  // 本插件自带 settings-form 设置面板 + /voice-mode/config，不受影响）。
  autoSend: z2.boolean().default(true),
  autoResume: z2.boolean().default(false),
  mode: z2.union([z2.const("toggle"), z2.const("hold"), z2.const("once")]).default("toggle"),
  readAloud: z2.union([z2.const("voice"), z2.const("always"), z2.const("off")]).default("voice"),
  showCaptions: z2.boolean().default(true),
  showStatusBar: z2.boolean().default(true),
  bargeInMode: z2.union([z2.const("auto"), z2.const("manual"), z2.const("detect")]).default("detect"),
  // I3 + M7（zod 界）：echoGateDb / yieldMs 与 settings schema 同界（3-12 dB / 500-3000ms）。
  // client 与 NumberField 虽会 clamp，但那只是 UI 兜底——Config 层无界时 YAML 手滑
  // 仍可把回声门阈设成 0（句句误打断）或让位窗口设成 60000（让位后一分钟不说话）。
  echoGateDb: z2.number().min(3).max(12).default(6),
  shortcut: z2.string().default("Ctrl+Shift+V"),
  composerShortcut: z2.string().default("Alt+Enter"),
  spokenFormat: z2.boolean().default(true),
  senseVoice: z2.boolean().default(true),
  remoteAsr: RemoteAsrConfig,
  progressSpeech: ProgressSpeechSchema,
  attentionSpeech: AttentionSpeechSchema,
  spokenStyle: SpokenStyleSchema,
  asrReplacementPresets: z2.array(z2.string()).default([]).description('Named replacement presets merged after asrReplacements (user rules win), e.g. ["team-zappian"].'),
  mayaTts: MayaTtsSchema,
  statusSpeech: StatusSpeechSchema,
  talker: TalkerSchema,
  allowedHosts: z2.array(z2.string()).default([]).description("Maya patch A1 (host config only): hosts the plugin may call for remote ASR, Maya TTS (HTTP + WebSocket), the talker and \u2014 when remote ASR is on or this list is non-empty \u2014 the OpenAI-compatible TTS. Hostnames, *.suffix wildcards, IPs or CIDRs (e.g. 100.64.0.0/10). Empty = this machine (loopback) only. Link-local/metadata addresses are always blocked."),
  turnSummary: TurnSummarySchema,
  voicePolicy: VoicePolicySchema,
  readBack: ReadBackSchema,
  voiceAudit: VoiceAuditSchema,
  voiceRouter: VoiceRouterSchema,
  speakerVerify: SpeakerVerifySchema,
  speechNormalize: SpeechNormalizeSchema,
  mayaEmotion: MayaEmotionSchema,
  deviceTuning: DeviceTuningSchema,
  serviceHealth: ServiceHealthSchema,
  transport: z2.union([z2.const("auto"), z2.const("http"), z2.const("ws")]).default("auto").description("Realtime transport: auto = one WebSocket per voice session when the Maya patch is active (remote ASR set) and dsh supports upgrade, else HTTP+SSE; http = always HTTP+SSE (upstream); ws = WebSocket whenever dsh supports it. HTTP+SSE stays the automatic fallback."),
  mobile: MobileSchema,
  mayaWake: MayaWakeSchema,
  wakeWord: z2.string().default(""),
  toolBeep: z2.boolean().default(false),
  senseITN: z2.boolean().default(true),
  captionFontSize: z2.union([z2.const(0), z2.const(1), z2.const(2), z2.const(3)]).default(0),
  captionMaxWidth: z2.union([z2.const(0), z2.const(1), z2.const(2)]).default(1),
  backchannelYield: z2.boolean().default(true),
  // Issue #15 批 4：LLM 纠错默认关。
  llmCorrect: z2.boolean().default(false),
  // Issue #15 批 1 / ADR-0012：打断语音抢救（默认 true，I10 有意豁免）。
  bargeInSalvage: z2.boolean().default(true),
  // I3 + M7（zod 界）：500-3000ms，与 settings schema 一致。
  yieldMs: z2.number().min(500).max(3e3).default(1500)
});
function displayOf(v) {
  return { readAloud: v.readAloud, showCaptions: v.showCaptions, showStatusBar: v.showStatusBar };
}
function voiceSettingsFromConfig(config) {
  const {
    ttsEngine,
    kokoroModel,
    voice,
    rate,
    interruptLevel,
    silenceMs,
    idleTimeoutMinutes,
    modelHost,
    autoSend,
    autoResume,
    mode,
    readAloud,
    showCaptions,
    showStatusBar,
    bargeInMode,
    echoGateDb,
    shortcut,
    composerShortcut,
    spokenFormat,
    senseVoice,
    wakeWord,
    toolBeep,
    senseITN,
    captionFontSize,
    captionMaxWidth,
    backchannelYield,
    yieldMs,
    bargeInSalvage,
    llmCorrect,
    asrReplacements
  } = config;
  return {
    ttsEngine,
    kokoroModel,
    voice,
    rate,
    interruptLevel,
    silenceMs,
    idleTimeoutMinutes,
    modelHost,
    autoSend,
    autoResume,
    mode,
    readAloud,
    showCaptions,
    showStatusBar,
    bargeInMode,
    echoGateDb,
    shortcut,
    composerShortcut,
    spokenFormat,
    senseVoice,
    wakeWord,
    toolBeep,
    senseITN,
    captionFontSize,
    captionMaxWidth,
    backchannelYield,
    yieldMs,
    bargeInSalvage,
    llmCorrect,
    asrReplacements,
    // E1：预设无 Config 基线（用户覆盖层专属），默认空 = 手动。
    openaiPreset: "",
    // 在线 TTS 的 UI 覆盖默认空：未填时按预设/配置文件走（零行为变化）。
    openaiBaseUrl: "",
    openaiModel: "",
    openaiApiKey: "",
    openaiApiKeys: {},
    mimoApiKey: "",
    // Maya patch P0-3: bundle remoteAsr is the baseline of the panel fields (key excluded: host-only fallback).
    ...remoteAsrSettingsFromConfig(config.remoteAsr)
  };
}
function apply(ctx, config) {
  let activeVoiceSession = null;
  let focusedSessionId = null;
  let focusedTabId = null;
  let activeTabId = null;
  let activeVoiceLang = "zh";
  let ownerYieldTimer = null;
  const readMuted = /* @__PURE__ */ new Map();
  const turnOfSession = /* @__PURE__ */ new Map();
  const tapInFlight = /* @__PURE__ */ new Set();
  const turnStates = /* @__PURE__ */ new Map();
  const setTurn = (sessionId, state, turn) => {
    if (turnStates.get(sessionId) === state) return;
    turnStates.set(sessionId, state);
    broadcast("turn", { sessionId, state, turn });
  };
  const turnGen = /* @__PURE__ */ new Map();
  const dropTurnTables = (sessionId) => {
    turnStates.delete(sessionId);
    turnGen.delete(sessionId);
    readMuted.delete(sessionId);
    turnOfSession.delete(sessionId);
  };
  const clearTurnState = (sessionId) => {
    setTurn(sessionId, "idle");
    dropTurnTables(sessionId);
  };
  const reclaimFocusState = (sessionId) => {
    if (sessionId === null || sessionId === activeVoiceSession || tapInFlight.has(sessionId)) return;
    dropTurnTables(sessionId);
  };
  const stopFocusReading = (sessionId, fromTabId) => {
    if (sessionId === null) return;
    if (sessionId === activeVoiceSession && activeTabId !== null && fromTabId !== activeTabId) return;
    queue.cancel(sessionId);
    progress.cancel(sessionId);
    voiceCancel(sessionId);
    tracker.onTurnEnd(sessionId);
    turnGen.set(sessionId, (turnGen.get(sessionId) ?? 0) + 1);
  };
  const sessions = ctx.get("sessions");
  const limiter = new RateLimiter();
  const limiterPrune = setInterval(() => limiter.prune(Date.now(), 6e4), 6e4);
  ctx.effect(() => () => clearInterval(limiterPrune));
  const normalizedModelHost = () => validateModelHost(vset.modelHost, config.allowCustomModelHost) ?? HOST_PRIMARY;
  const denyNonLoopback = (req, res) => {
    if (!config.allowLan && !isLoopbackRequest(req)) {
      respondJson2(res, 403, { code: "forbidden", error: "loopback only (allowLan=false)" });
      return true;
    }
    return false;
  };
  const denyCrossOrigin = (req, res) => {
    if (!sameOriginRequest(req)) {
      respondJson2(res, 403, { code: "forbidden", error: "cross-origin request denied" });
      return true;
    }
    return false;
  };
  const clientKey = (req) => {
    if (isLoopbackRequest(req)) {
      const xff = req.headers["x-forwarded-for"];
      const first = (typeof xff === "string" ? xff : Array.isArray(xff) ? xff[0] : "").split(",")[0].trim();
      if (first) return first;
    }
    return req.socket.remoteAddress ?? "unknown";
  };
  const sseClients = /* @__PURE__ */ new Set();
  const latestConnByTab = /* @__PURE__ */ new Map();
  const SSE_MAX_BUFFERED = 4 * 1024 * 1024;
  ctx.effect(() => () => {
    if (ownerYieldTimer) clearTimeout(ownerYieldTimer);
    ownerYieldTimer = null;
    const live = [...sseClients];
    sseClients.clear();
    latestConnByTab.clear();
    for (const c of live) c.end();
  });
  const broadcast = (event, payload) => {
    for (const c of sseClients) {
      try {
        c.send(event, payload);
      } catch {
      }
    }
  };
  const legacySettings = ctx.settings;
  const useLegacySettings = typeof legacySettings?.register === "function";
  let settingsScopeRef = null;
  let vset;
  const SETTING_KEYS = Object.keys(VOICE_SETTINGS_DEFAULTS);
  const profileHome = (() => {
    try {
      return ctx.get?.("profileContext")?.home;
    } catch {
      return void 0;
    }
  })();
  const settingsFile = settingsFilePath(profileHome);
  const voiceAudit = new VoiceAuditLog({
    dir: join9(dirname4(settingsFile), VOICE_AUDIT_DIR),
    config: () => config.voiceAudit,
    remoteAsrOn: () => effectiveRemoteAsr(vset, config.remoteAsr) !== null
  });
  const resolveSettings = (o) => createVoiceSettingsSchema(voiceSettingsFromConfig(config))(o);
  let overrides = {};
  if (useLegacySettings && legacySettings && typeof legacySettings.register === "function") {
    const settingsScope = legacySettings.register.call(
      legacySettings,
      NS_VOICE_MODE,
      createVoiceSettingsSchema(),
      {
        // base 用**全量** Config 映射：此前只给 7 键，其余落到 schema 默认值；旧宿主若 get() 返回
        // 全量，config 基线（如 voice/rate 之外的 openaiPreset 等）会被默认值覆盖（A3 审计 Minor）。
        base: voiceSettingsFromConfig(config)
      }
    );
    const fromScope = settingsScope.get() ?? {};
    try {
      vset = resolveSettings(fromScope);
    } catch (e) {
      console.warn(`[dsh-voice-mode] settings scope returned invalid values; keeping valid keys only: ${redactSecrets(e)}`);
      const salvaged = {};
      for (const k of SETTING_KEYS) {
        if (!(k in fromScope)) continue;
        try {
          resolveSettings({ [k]: fromScope[k] });
          salvaged[k] = fromScope[k];
        } catch {
          console.warn(`[dsh-voice-mode] ignoring invalid setting from host scope: ${k}`);
        }
      }
      vset = resolveSettings(salvaged);
    }
    settingsScopeRef = settingsScope;
  } else {
    const loaded = readOverrides(settingsFile, SETTING_KEYS);
    if (loaded.warn) console.warn(`[dsh-voice-mode] ignoring settings overlay ${settingsFile}: ${redactSecrets(loaded.warn)}`);
    let migrated = false;
    if (!loaded.exists) {
      const legacy = readLegacyVoiceSettings(dirname4(settingsFile), SETTING_KEYS);
      if (Object.keys(legacy).length > 0) {
        loaded.values = legacy;
        migrated = true;
      }
    }
    const valid = {};
    for (const [k, v] of Object.entries(loaded.values)) {
      try {
        resolveSettings({ [k]: v });
        valid[k] = v;
      } catch (e) {
        console.warn(`[dsh-voice-mode] ignoring invalid settings override "${k}" (falling back to the Config baseline): ${redactSecrets(e).slice(0, 160)}`);
      }
    }
    try {
      vset = resolveSettings(valid);
      overrides = valid;
      if (migrated) {
        try {
          writeOverrides(settingsFile, valid);
          console.log(`[dsh-voice-mode] migrated ${Object.keys(valid).length} setting(s) from the legacy settings.yaml to ${settingsFile}`);
        } catch (e) {
          console.warn(`[dsh-voice-mode] legacy settings migration could not be saved (still in effect for this run): ${redactSecrets(e)}`);
        }
      }
    } catch (e) {
      console.warn(`[dsh-voice-mode] settings overlay failed validation as a whole; falling back to the Config baseline: ${redactSecrets(e)}`);
      vset = voiceSettingsFromConfig(config);
    }
  }
  let replacementHits = [];
  let replacementRuleCount = 0;
  const replacerBox = { fn: (text) => text };
  const rebuildReplacer = (rules) => {
    replacementRuleCount = rules.length;
    replacementHits = new Array(rules.length).fill(0);
    const merged = mergeAsrReplacementPresets(rules, config.asrReplacementPresets);
    if (merged.unknown.length) console.warn(`[dsh-voice-mode] unknown asrReplacementPresets: ${merged.unknown.join(", ")}`);
    replacerBox.fn = createAsrReplacer2(merged.rules, (i) => {
      if (i < rules.length) replacementHits[i] = (replacementHits[i] ?? 0) + 1;
    });
  };
  rebuildReplacer(vset.asrReplacements ?? []);
  const spokenLangs = new SessionLanguageTracker();
  const latency = new LatencyRecorder();
  const remoteAsrWithAllowlist = () => {
    const o = effectiveRemoteAsr(vset, config.remoteAsr);
    return o ? { ...o, allowedHosts: config.allowedHosts ?? [] } : null;
  };
  {
    const bad = parseAllowedHosts(config.allowedHosts ?? []).invalid;
    if (bad.length > 0) console.warn(`[dsh-voice-mode] allowedHosts: ignoring invalid entries: ${redactSecrets(bad.slice(0, 5).map((e) => JSON.stringify(e)).join(", "))}`);
  }
  ctx.effect(() => () => {
    void closePinnedAgents();
  });
  const speaker = createSpeakerHost({
    cacheDir: config.cacheDir,
    modelHost: () => vset.modelHost,
    allowCustomHost: config.allowCustomModelHost,
    allowLan: config.allowLan,
    settingsFile,
    config: () => config.speakerVerify,
    broadcast,
    audit: voiceAudit,
    // integration: A5 audit log records speaker drops
    onReject: (sid, v) => {
      broadcast("asr-notice", { code: v.reason === "speaker_unavailable" ? "speaker_unavailable" : "speaker_mismatch", sessionId: sid });
      if (v.streakStart && sid === activeVoiceSession && vset.readAloud !== "off") queue.enqueue(sid, SPEAKER_NOTICE_TEMPLATES[spokenLang(sid)]);
    }
  });
  ctx.effect(() => () => speaker.dispose());
  speaker.warmup();
  const health = new ServiceHealth({
    config: () => config.serviceHealth,
    remoteConfigured: () => effectiveRemoteAsr(vset, config.remoteAsr) !== null,
    sessionActive: () => activeVoiceSession !== null,
    probeFor: (service) => healthWiring.probeFor(service),
    onOutage: (_group, kind) => healthWiring.speak(kind),
    onRecovered: () => healthWiring.speak("recovered"),
    redact: (t) => redactSecrets(t)
  });
  ctx.effect(() => () => health.dispose());
  const diagnosticsProviders = [];
  const asr = createAsrRuntime({
    cacheDir: config.cacheDir,
    modelHost: () => vset.modelHost,
    // P4：SenseVoice 定稿重译开关（实时读取，关闭则不下载/不创建模型）。
    senseVoice: () => vset.senseVoice,
    // Maya patch: remote ASR (P0-3: settings > bundle config; empty baseUrl keeps the original behaviour).
    remoteAsr: () => remoteAsrWithAllowlist(),
    // P0-1: tell the voice user once per failure streak (never auto-send a dropped segment).
    onRemoteAsrFailure: (sid, streakStart) => {
      if (streakStart && !health.claimNotice("maya-stt")) return;
      const notice = effectiveRemoteAsr(vset, config.remoteAsr)?.failureNotice?.trim();
      if (streakStart && notice && sid === activeVoiceSession && vset.readAloud !== "off") queue.enqueue(sid, notice);
      voiceAudit.record({ t: Date.now(), sessionId: sid, heard: "", sent: null, action: "dropped", reason: "remote ASR failed (P0-1 drop)" });
    },
    // Maya patch B4: circuit breaker (skip while down; each real request reported).
    remoteAsrDown: () => health.isDown("maya-stt"),
    onRemoteAsrOutcome: (ok, error) => health.report("maya-stt", ok, error),
    // Maya patch P1-5: passive remote ASR timing (only called when remote ASR is configured).
    onRemoteAsrTiming: (sid, ms, status2) => latency.noteRemoteAsr(sid, ms, status2, Date.now()),
    speakerCheck: (sid, samples) => speaker.speakerCheck(sid, samples),
    // Maya patch A4
    // 断句静音阈值（实时读取）：端点 VAD minSilenceDuration 跟随设置。
    silenceMs: () => vset.silenceMs,
    // 批 2：SenseVoice ITN 实时读取；变更触发 worker 重建。
    senseITN: () => vset.senseITN,
    allowCustomHost: config.allowCustomModelHost,
    broadcast,
    // 批 7N（ADR-0006）：打断方式 getter（实时读设置）；manual 模式下 feed 需 manualPressed=true。
    //
    // I5（Issue #15 审查 Important）——toggle + manual 的已知缺口，注释如实登记：
    // manual 下 host 与客户端双重丢帧（asr-host.ts feed 入口 manualPressed=false 直接
    // 返回、asr.ts handleAudio 非 holdActive 丢弃），而客户端的 hold 入口（mic 长按 /
    // Ctrl）**仅在 bus.ui.playing 为真时开放**（client.tsx 的 toggle 分支与 Ctrl 分支均以
    // playing 为条件）。于是 toggle + manual 组合下：AI 朗读中可以长按打断并说话，
    // 待机态（不播放）则完全无法输入——用户看到的是「麦克风亮着但说话没反应」的静默致聋，
    // 而 bargeInMode=detect 在原生 AEC 未生效的机器上会自动落到 manual，即默认路径就可能命中。
    // 待机态 push-to-talk 属产品决策（要改的是客户端手势开放条件），PM 已登记待用户拍板，
    // 此处不加功能；host 侧只保证「manual 时非按压帧不入流」这一既有语义不被悄悄扩大。
    bargeInMode: () => vset.bargeInMode,
    replaceText: (text, isFinal) => replacerBox.fn(text, isFinal !== false),
    // Maya patch P0-4: remember the language of the user's last final transcript (observe-only).
    onFinalText: (sid, text) => spokenLangs.observeFinal(sid, text)
  });
  let pluginDisposed = false;
  let toggleGen = 0;
  const enteringToggles = /* @__PURE__ */ new Set();
  ctx.effect(() => () => {
    pluginDisposed = true;
    toggleGen++;
    asr.dispose();
  });
  const warmupAsrIfCached = () => {
    if (!config.enabled) return;
    const st = asr.modelStatus();
    if (!st.asr.ready || !st.vad.ready) return;
    if (st.sense.enabled && !st.sense.ready) return;
    void asr.warmup();
  };
  warmupAsrIfCached();
  const withMayaStream = (http, resolved) => {
    const m = config.mayaTts;
    if (!m?.stream) return http;
    let wsUrl;
    try {
      wsUrl = mayaStreamUrl(m.wsUrl.trim() || resolved.baseUrl);
    } catch (e) {
      console.warn(`[dsh-voice-mode] mayaTts.stream is on but no usable WebSocket URL (set mayaTts.wsUrl or openaiTts.baseUrl); using /audio/speech: ${redactSecrets(e)}`);
      return http;
    }
    return new MayaStreamTtsEngine({
      wsUrl,
      apiKey: resolved.apiKey || void 0,
      voice: resolved.voice,
      language: m.language.trim() || void 0,
      http,
      firstAudioTimeoutMs: m.firstAudioTimeoutMs,
      idleTimeoutMs: m.idleTimeoutMs,
      prewarm: true,
      // Maya patch A1: the WebSocket host must pass allowedHosts (connection pinned to the checked address).
      guard: (url) => guardOutbound(url, config.allowedHosts ?? []),
      health: health.port("maya-tts-ws")
      // Maya patch B4
    });
  };
  const makeEngine = (kind) => {
    if (kind === "edge") return new EdgeTtsEngine(vset.voice, vset.rate);
    if (kind === "mimo") {
      const m = config.mimoTts;
      const fb = m.fallback;
      return new MimoTtsEngine2({
        // 设置卡片里填的 key 优先（留空则回落到配置文件 mimoTts.apiKey）；key 只在宿主侧。
        apiKey: (vset.mimoApiKey ?? "").trim() || m.apiKey,
        baseUrl: m.baseUrl,
        model: m.model,
        voice: m.voice,
        instructions: m.instructions,
        responseFormat: m.responseFormat,
        timeoutMs: m.timeoutMs,
        fallback: fb === "none" ? void 0 : () => {
          const engine = makeEngine(fb === "vits" ? "vits" : "kokoro");
          if (m.fallbackVoice) engine.updateVoice(m.fallbackVoice, vset.rate);
          return engine;
        }
      });
    }
    if (kind === "openai") {
      const o = config.openaiTts;
      const fallbackKind = o.fallback;
      const resolved = resolveOnlineTts(
        {
          presetId: vset.openaiPreset ?? "",
          baseUrl: vset.openaiBaseUrl ?? "",
          model: vset.openaiModel ?? "",
          apiKey: vset.openaiApiKey ?? "",
          apiKeys: vset.openaiApiKeys ?? {},
          voice: ""
        },
        { baseUrl: o.baseUrl, model: o.model, voice: o.voice, apiKey: o.apiKey, apiKeys: o.apiKeys }
      );
      const http = new OpenAiTtsEngine({
        baseUrl: resolved.baseUrl,
        // E1 多 key：预设专属 key 优先（换服务商不必再手改单个 key）。key 始终只在宿主侧。
        apiKey: resolved.apiKey || void 0,
        model: resolved.model,
        voice: resolved.voice,
        instructions: o.instructions || void 0,
        responseFormat: o.responseFormat,
        timeoutMs: o.timeoutMs,
        // Maya patch A1: allowlist only when remote ASR is on or allowedHosts is set (cloud presets unchanged otherwise).
        fetchImpl: createAllowlistedFetch(
          () => config.allowedHosts,
          () => openAiTtsGuardActive(effectiveRemoteAsr(vset, config.remoteAsr) !== null, config.allowedHosts)
        ),
        health: health.port("maya-tts-http"),
        // Maya patch B4
        fallback: fallbackKind === "none" ? void 0 : () => {
          const local = makeEngine(fallbackKind);
          if (o.fallbackVoice) local.updateVoice(o.fallbackVoice, vset.rate);
          return local;
        }
      });
      const emo = () => config.mayaEmotion;
      const emoOn = () => mayaEmotionActive(emo(), !!config.mayaTts?.stream);
      if (emoOn()) return new MayaEmotionEngine(withMayaStream(http, resolved), emo, emoOn);
      return withMayaStream(http, resolved);
    }
    if (kind === "kokoro") {
      return createSherpaKokoroEngine({
        cacheDir: config.cacheDir,
        modelHost: normalizedModelHost,
        allowCustomHost: config.allowCustomModelHost,
        model: vset.kokoroModel,
        broadcast
      });
    }
    return createSherpaVitsEngine({
      cacheDir: config.cacheDir,
      modelHost: normalizedModelHost,
      allowCustomHost: config.allowCustomModelHost,
      broadcast
    });
  };
  let engineKind = asTtsEngineKind2(vset.ttsEngine ?? config.ttsEngine);
  let activeKokoroModel = vset.kokoroModel;
  const queue = new TtsQueue({
    engine: makeEngine(engineKind),
    onError: (sessionId) => broadcast("tts-error", { sessionId }),
    // 单句重试耗尽被跳过：显式下行（客户端提示 + 诊断），不再静默丢句。
    // streak = 连续被跳过的句数：客户端据此区分偶发抖动与「云端整体不可用」（如服务端拒绝握手）。
    onSkip: (sessionId, text, streak) => broadcast("tts-skip", { sessionId, text: text.slice(0, 80), streak }),
    onRetry: (sessionId, attempt, maxAttempts) => broadcast("tts-retry", { sessionId, attempt, maxAttempts }),
    onIdle: (sessionId) => {
      ttsDebug(`idle sid=${sessionId}`);
      broadcast("tts-idle", { sessionId, turn: turnOfSession.get(sessionId)?.turn });
    },
    // R15（Issue #15 Important-2 host 侧接线）：onIdle 降级为「候选空闲」——「队列排空」不等于
    // 「回合结束」。带工具调用的回合会在工具执行期间把队列排空一次，据此发 tts-idle 会让
    // mode:once 在空档里提前 exitMode（麦克风熄灭、后半段回复永不朗读）。置 true 后 tts-idle
    // 只在 host 经 `agent/turn-stopping` 确认回合真正结束后才发（见下方钩子）。
    awaitTurnEnd: true,
    speechText: (sid, text) => speechNorm.speechText(sid, text)
    // Maya patch D4 (identity when off)
  });
  const remoteAsrOn = () => effectiveRemoteAsr(vset, config.remoteAsr) !== null;
  const wsOn = () => wsTransportOn(config.transport, remoteAsrOn(), hostSupportsUpgrade(ctx.webServer));
  let wsStreamRoute;
  let wsAsrRoute;
  const wsCapture = (r) => {
    const h = "handler" in r ? r.handler : void 0;
    if (r.path.endsWith("/stream")) wsStreamRoute = h;
    else if (r.path.endsWith("/asr")) wsAsrRoute = h;
    return r;
  };
  const spokenLang = (sid) => resolveSpokenLang(config.progressSpeech?.language, spokenLangs.get(sid), isChineseEdgeOrKokoroVoice(vset.ttsEngine, vset.voice));
  const openaiTarget = () => {
    if (engineKind !== "openai") return null;
    const o = config.openaiTts;
    const r = resolveOnlineTts(
      { presetId: vset.openaiPreset ?? "", baseUrl: vset.openaiBaseUrl ?? "", model: vset.openaiModel ?? "", apiKey: vset.openaiApiKey ?? "", apiKeys: vset.openaiApiKeys ?? {}, voice: "" },
      { baseUrl: o.baseUrl, model: o.model, voice: o.voice, apiKey: o.apiKey, apiKeys: o.apiKeys }
    );
    return { baseUrl: r.baseUrl, apiKey: r.apiKey };
  };
  const healthWiring = createHealthWiring({
    stt: () => effectiveRemoteAsr(vset, config.remoteAsr),
    ttsHttp: openaiTarget,
    ttsWs: () => {
      const t = openaiTarget();
      return t && config.mayaTts?.stream ? { url: config.mayaTts.wsUrl.trim() || t.baseUrl, apiKey: t.apiKey } : null;
    },
    talker: () => config.talker?.baseUrl?.trim() ? { baseUrl: config.talker.baseUrl, apiKey: config.talker.apiKey ?? "" } : null,
    activeSession: () => activeVoiceSession,
    canSpeak: (sid) => vset.readAloud !== "off" && !readMuted.has(sid),
    enqueue: (sid, text) => queue.enqueue(sid, text),
    spokenLang,
    detectedLang: (sid) => spokenLangs.get(sid),
    chineseVoice: () => isChineseEdgeOrKokoroVoice(vset.ttsEngine, vset.voice)
  });
  const progress = new ProgressSpeaker(queue, () => config.progressSpeech, Date.now, remoteAsrOn, spokenLang);
  const speechNorm = new SpeechNormalizer({ config: () => config.speechNormalize, remoteAsrOn, sessionLang: (sid) => resolveSpokenLang("auto", spokenLangs.get(sid), isChineseEdgeOrKokoroVoice(vset.ttsEngine, vset.voice)) });
  const attention = new AttentionAnnouncer(queue, progress, () => config.attentionSpeech, remoteAsrOn, spokenLang);
  const narrator = combineNarrators(attention, progress);
  const tracker = new TurnTracker();
  const talk = healthTalker(createTalker(() => config.talker, ctx, createAllowlistedFetch(() => config.allowedHosts)), health, () => Boolean(config.talker?.baseUrl?.trim()));
  const status = new StatusResponder({
    tracker,
    config: () => config.statusSpeech,
    autoOn: remoteAsrOn,
    labels: () => config.progressSpeech?.labels ?? {},
    sink: queue,
    talk,
    talkTimeoutMs: () => config.talker?.timeoutMs ?? TALKER_DEFAULTS.timeoutMs
  });
  const turnSummary = new TurnSummarizer({
    tracker,
    config: () => config.turnSummary,
    autoOn: remoteAsrOn,
    talk,
    talkTimeoutMs: () => config.talker?.timeoutMs ?? TALKER_DEFAULTS.timeoutMs
  });
  const voiceGuardOn = () => effectivePolicyMode(config.voicePolicy, remoteAsrOn()) !== "off" || readBackOn(config.readBack, remoteAsrOn()) || voiceAudit.enabled();
  let rateOverride = null;
  const adjustRate = (direction) => {
    if (queue.status().speedUnsupported === true) return "unsupported";
    const cur = rateOverride ?? vset.rate;
    const next = Math.round(Math.min(1.6, Math.max(0.7, cur + direction * 0.15)) * 100) / 100;
    if (next === cur) return "limit";
    rateOverride = next;
    queue.updateVoice(vset.voice, next);
    return "ok";
  };
  const isQuestionTool = (name2) => {
    const lower = name2.toLowerCase();
    const tools = config.attentionSpeech?.questionTools ?? ["ask_user_question", "ask_user"];
    return tools.some((q) => q && lower.includes(q.toLowerCase()));
  };
  const router = new VoiceRouter({
    config: () => config.voiceRouter,
    // Integration: same risky list as the voice policy (A2) and the same audit log (A5).
    classify: (text) => classifyVoicePrompt(text, config.voicePolicy),
    audit: voiceAudit,
    autoOn: remoteAsrOn,
    talk,
    talkTimeoutMs: () => config.talker?.timeoutMs ?? TALKER_DEFAULTS.timeoutMs,
    llmAvailable: () => Boolean((config.talker?.baseUrl ?? "").trim()),
    status: (sid, text, canSpeak) => status.handle(sid, text, canSpeak),
    // A reply outside an agent turn (chat / control line) closes its own "turn" so tts-idle still fires after it.
    sink: {
      enqueue: (sid, text) => {
        queue.enqueue(sid, text);
        if (!tracker.snapshot(sid)) queue.noteTurnEnd(sid);
      }
    },
    adjustRate,
    // an on-screen question = the question tool of the current step has not returned yet
    pending: (sid) => {
      const cur = tracker.snapshot(sid)?.current;
      return Boolean(cur && isQuestionTool(cur.name));
    },
    toolResults: (sid) => tracker.snapshot(sid)?.lastToolResults ?? []
  });
  diagnosticsProviders.push({ name: "voice-router", snapshot: () => ({ ...router.snapshot() }) });
  const progressTalker = new ProgressTalker({
    talk,
    enabled: () => {
      const p2 = config.progressSpeech;
      const on = p2?.enabled === true || p2?.enabled === "auto" && remoteAsrOn();
      return on && p2?.useTalker === true;
    },
    sink: queue,
    reserve: (sid) => progress.reserve(sid),
    language: spokenLang,
    timeoutMs: () => config.talker?.timeoutMs ?? TALKER_DEFAULTS.timeoutMs
  });
  const voiceCancel = (sid) => {
    router.cancel(sid);
    progressTalker.cancel(sid);
  };
  const enqueueRaw = queue.enqueue.bind(queue);
  queue.enqueue = (sid, text) => {
    if (router.enabled()) router.noteSpoken(sid, text);
    enqueueRaw(sid, text);
  };
  ctx.effect(() => () => {
    router.dispose();
    progressTalker.dispose();
  });
  const wantToolResults = () => status.enabled() && status.cfg().useTalker || turnSummary.enabled() && turnSummary.cfg().useTalker || router.enabled() || progressTalker.enabled();
  ctx.on("session/event", (session, event) => {
    const sid = session?.id;
    if (!sid || sid !== activeVoiceSession) return;
    attention.onSessionEvent(sid, event, () => vset.readAloud !== "off" && !readMuted.has(sid));
    router.onSessionEvent(sid, event);
  });
  const ttsKeyState = () => {
    const st = queue.status();
    if (st.engine === "mimo") return { keyRequired: true, keyPresent: st.keyPresent === true };
    if (st.engine === "openai") return { keyRequired: presetRequiresKey(vset.openaiPreset), keyPresent: st.keyPresent === true };
    return { keyRequired: false, keyPresent: false };
  };
  queue.updateVoice(vset.voice, vset.rate);
  const unsubscribe = queue.subscribe((frame2) => {
    ttsDebug(`frame sid=${frame2.sessionId} seq=${frame2.sentenceId} kind=${frame2.final ? "final" : "data"}`);
    broadcast("audio", frame2);
  });
  ctx.effect(() => unsubscribe);
  ctx.effect(() => () => void queue.close());
  const checkRemoteConfig = (kind) => {
    if (kind === "mimo" && !((vset.mimoApiKey ?? "").trim() || config.mimoTts?.apiKey)) {
      console.warn("[dsh-voice-mode] tts engine is mimo but no key is configured (settings or mimoTts.apiKey): synthesis will fail (falls back to local if configured)");
    } else if (kind === "openai") {
      const o = config.openaiTts;
      const r = resolveOnlineTts(
        { presetId: vset.openaiPreset ?? "", baseUrl: vset.openaiBaseUrl ?? "", model: vset.openaiModel ?? "", apiKey: vset.openaiApiKey ?? "", apiKeys: vset.openaiApiKeys ?? {}, voice: vset.voice },
        { baseUrl: o.baseUrl, model: o.model, voice: o.voice, apiKey: o.apiKey, apiKeys: o.apiKeys }
      );
      if (!r.baseUrl || !r.model) {
        console.warn("[dsh-voice-mode] tts engine is openai-compatible but baseUrl/model is missing: fill them in the settings card or the profile openaiTts block");
      } else if (!r.voice) {
        console.warn("[dsh-voice-mode] tts engine is openai-compatible but no voice is set: the server default voice will be used (set one in the settings card or via a preset)");
      }
    }
  };
  const applyVset = (incoming) => {
    const prev = vset;
    let next;
    try {
      next = resolveSettings(incoming);
    } catch (e) {
      console.warn(`[dsh-voice-mode] settings update rejected by schema; keeping previous values: ${redactSecrets(e)}`);
      return;
    }
    vset = next;
    broadcast("display", displayOf(next));
    const reason = engineRebuildReason(prev, next, engineKind, activeKokoroModel);
    if (reason === "engine-switch") {
      engineKind = next.ttsEngine;
      if (engineKind === "kokoro") activeKokoroModel = next.kokoroModel;
      checkRemoteConfig(engineKind);
      queue.setEngine(makeEngine(engineKind));
    } else if (reason === "mimo-key") {
      checkRemoteConfig("mimo");
      queue.setEngine(makeEngine("mimo"));
    } else if (reason === "kokoro-model") {
      activeKokoroModel = next.kokoroModel;
      queue.setEngine(makeEngine("kokoro"));
    } else if (reason === "openai-config") {
      checkRemoteConfig("openai");
      queue.setEngine(makeEngine("openai"));
    }
    queue.updateVoice(next.voice, next.rate);
    if (next.senseITN !== prev.senseITN || next.senseVoice !== prev.senseVoice) {
      asr.markStale();
    }
    if (JSON.stringify(next.asrReplacements ?? []) !== JSON.stringify(prev.asrReplacements ?? [])) {
      rebuildReplacer(next.asrReplacements ?? []);
    }
  };
  if (settingsScopeRef) {
    const scopeRef = settingsScopeRef;
    ctx.effect(() => scopeRef.watch(applyVset));
  }
  let settingsWriteChain = Promise.resolve();
  const persistSettings = (patch, clearAllPresetKeys = false) => {
    const run = async () => {
      const candidate = { ...overrides, ...patch };
      if ("openaiApiKeys" in patch || clearAllPresetKeys) {
        candidate.openaiApiKeys = mergePresetApiKeys(overrides.openaiApiKeys, patch.openaiApiKeys, clearAllPresetKeys);
      }
      const next = resolveSettings(candidate);
      writeOverrides(settingsFile, candidate);
      overrides = candidate;
      applyVset(next);
      return next;
    };
    const result = settingsWriteChain.then(run, run);
    settingsWriteChain = result.catch(() => void 0);
    return result;
  };
  const currentVoice = () => vset.voice;
  const currentRate = () => vset.rate;
  const currentInterrupt = () => vset.interruptLevel;
  const currentEngine = () => engineKind;
  checkRemoteConfig(engineKind);
  const yieldActiveSession = (expectedSid) => {
    ownerYieldTimer = null;
    const sid = activeVoiceSession;
    if (!sid) return;
    if (expectedSid !== void 0 && expectedSid !== sid) return;
    activeVoiceSession = null;
    activeTabId = null;
    queue.cancel(sid);
    asr.reset(sid);
    clearTurnState(sid);
    broadcast("mode", { active: null, ownerTabId: activeTabId });
  };
  ctx.on("system-prompt/assemble", (assembly, context, next) => {
    if (!config.enabled || !vset.spokenFormat) return next();
    const agentId = context.agent?.id;
    if (agentId !== void 0 && agentId === activeVoiceSession) {
      const spokenSection = {
        name: VOICE_SPOKEN_SECTION,
        text: withSpokenStyle(spokenPrompt(activeVoiceLang), config.spokenStyle, remoteAsrOn()),
        order: VOICE_SPOKEN_SECTION_ORDER
      };
      assembly.sections.push(spokenSection);
    }
    return next();
  });
  ctx.on("llm/stream", (options, next) => {
    const rawSessionId = options.sessionId;
    if (!config.enabled || rawSessionId === void 0 || options.purpose !== void 0) return next();
    const sessionId = rawSessionId;
    const alwaysRead = vset.readAloud === "always" && focusedSessionId === sessionId && activeVoiceSession === null;
    if (activeVoiceSession !== sessionId && !alwaysRead) return next();
    const gen = (turnGen.get(sessionId) ?? 0) + 1;
    turnGen.set(sessionId, gen);
    const mute = readMuted.get(sessionId);
    const pos = turnOfSession.get(sessionId);
    if (mute !== void 0) {
      const atTurnBoundary = pos !== void 0 && (mute.turn === null ? pos.step === 1 : pos.turn !== mute.turn);
      if (atTurnBoundary) {
        readMuted.delete(sessionId);
      } else if (pos === void 0 || mute.turn === null) {
        mute.streams += 1;
        if (mute.streams > MUTED_STREAMS_WITHOUT_TURN) readMuted.delete(sessionId);
      }
    }
    tapInFlight.add(sessionId);
    tracker.onStreamStart(sessionId, options.messages, wantToolResults());
    const observer = { chunk: (c) => {
      if (c.type === "tool-call-delta") tracker.onToolCall(sessionId, c.id, c.name);
    } };
    if (progressTalker.enabled()) {
      progressTalker.onStep(sessionId, tracker.snapshot(sessionId)?.lastToolResults ?? [], () => vset.readAloud !== "off" && !readMuted.has(sessionId) && turnGen.get(sessionId) === gen);
      const track0 = observer.chunk;
      observer.chunk = (c) => {
        track0(c);
        if (c.type === "text-delta") progressTalker.onText(sessionId);
      };
    }
    if (turnSummary.enabled()) {
      const speakNow = vset.readAloud !== "off";
      const gate = turnSummary.beginStep(sessionId, (text) => {
        if (speakNow && !readMuted.has(sessionId) && turnGen.get(sessionId) === gen) queue.enqueue(sessionId, text);
      });
      const track = observer.chunk;
      observer.chunk = (c) => {
        track(c);
        gate.chunk(c);
      };
      observer.sentence = gate.sentence;
      observer.end = gate.end;
    }
    return tapActiveStream(
      sessionId,
      next(),
      queue,
      broadcast,
      (state) => {
        const turn = turnOfSession.get(sessionId)?.turn;
        if (state === "listening") {
          tapInFlight.delete(sessionId);
          if (focusedSessionId !== sessionId && activeVoiceSession !== sessionId) {
            reclaimFocusState(sessionId);
          }
        }
        if ((turnGen.get(sessionId) ?? 0) !== gen) return;
        setTurn(sessionId, state, turn);
      },
      vset.readAloud !== "off",
      () => readMuted.has(sessionId) || turnGen.get(sessionId) !== gen,
      narrator,
      observer,
      speechNorm.beginStream(sessionId, turnOfSession.get(sessionId)?.turn)
    );
  });
  ctx.on("agent/turn-stopping", ({ agent }) => {
    progress.onTurnEnd(agent.id);
    attention.onTurnEnd(agent.id);
    tracker.onTurnEnd(agent.id);
    progressTalker.onTurnEnd(agent.id);
    router.onTurnEnd(agent.id);
    turnSummary.onTurnEnd(agent.id);
    turnSummary.settle(agent.id, () => queue.noteTurnEnd(agent.id));
  });
  ctx.on("agent/error", ({ agent }) => {
    progress.onTurnEnd(agent.id);
    attention.onTurnEnd(agent.id);
    tracker.onTurnEnd(agent.id);
    progressTalker.onTurnEnd(agent.id);
    router.onTurnEnd(agent.id);
    turnSummary.onTurnEnd(agent.id);
    turnSummary.settle(agent.id, () => queue.noteTurnEnd(agent.id));
  });
  ctx.on("agent/pre-step", ({ agent, turn, step }, next) => {
    const sid = agent.id;
    if (sid === activeVoiceSession || sid === focusedSessionId) turnOfSession.set(sid, { turn, step });
    if (step === 1) tracker.onTurnEnd(sid);
    return next();
  });
  const base = BASE_PATH;
  ctx.effect(
    () => ctx.webServer.register({
      kind: "prefix",
      path: base,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        respondJson2(res, 200, {
          ok: true,
          name: "dsh-voice-mode",
          enabled: config.enabled,
          active: activeVoiceSession
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/presets`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        respondJson2(res, 200, { presets: OPENAI_PRESETS });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}${REMOTE_ASR_TEST_PATH}`,
      handler: remoteAsrTestHandler({
        denyNonLoopback,
        denyCrossOrigin,
        allow: (req) => limiter.hit(`remote-asr-test:${clientKey(req)}`, 10, 6e4),
        options: () => remoteAsrWithAllowlist(),
        respond: respondJson2
      })
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}${REMOTE_ASR_HOST_CHECK_PATH}`,
      handler: remoteAsrHostCheckHandler({
        denyNonLoopback,
        allow: (req) => limiter.hit(`remote-asr-host-check:${clientKey(req)}`, 30, 6e4),
        options: () => remoteAsrWithAllowlist(),
        respond: respondJson2
      })
    })
  );
  const guardDeps = {
    denyNonLoopback,
    denyCrossOrigin,
    allow: (key2, max, windowMs) => limiter.hit(key2, max, windowMs),
    respond: respondJson2,
    readBody: (req, res, onBody) => collectBody(req, res, MAX_JSON_BODY, onBody),
    enabled: () => config.enabled && voiceGuardOn(),
    decide: (sid, text) => decideVoicePrompt(text, {
      policy: config.voicePolicy,
      readBack: config.readBack,
      remoteAsrOn: remoteAsrOn(),
      lang: resolveSpokenLang(config.progressSpeech?.language, detectSpokenLang(text) ?? spokenLangs.get(sid), isChineseEdgeOrKokoroVoice(vset.ttsEngine, vset.voice)),
      // the user's own words are quoted only to a voice the user configured (not the public Edge voice)
      quote: vset.ttsEngine !== "edge"
    }),
    speak: (sid, line) => {
      if (sid === activeVoiceSession && vset.readAloud !== "off" && !readMuted.has(sid)) queue.enqueue(sid, line);
    },
    audit: voiceAudit
  };
  ctx.effect(() => ctx.webServer.register({ kind: "exact", path: `${base}${VOICE_POLICY_PATH}`, handler: voicePolicyHandler(guardDeps) }));
  ctx.effect(() => ctx.webServer.register({ kind: "exact", path: `${base}${VOICE_POLICY_DECISION_PATH}`, handler: voicePolicyDecisionHandler(guardDeps) }));
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}${VOICE_AUDIT_PATH}`,
      handler: voiceAuditHandler({
        denyNonLoopback,
        denyCrossOrigin,
        allow: (key2, max, windowMs) => limiter.hit(key2, max, windowMs),
        respond: respondJson2,
        enabled: () => voiceAudit.enabled(),
        retentionDays: () => voiceAudit.retentionDays(),
        read: (days) => voiceAudit.read(days)
      })
    })
  );
  voiceAudit.maybePrune();
  const voiceAuditPrune = setInterval(() => voiceAudit.maybePrune(), 36e5);
  ctx.effect(() => () => clearInterval(voiceAuditPrune));
  {
    const deps = {
      denyNonLoopback,
      denyNonLoopbackStrict: (req, res) => {
        if (isLoopbackRequest(req)) return false;
        respondJson2(res, 403, { code: "forbidden", error: "loopback only" });
        return true;
      },
      denyCrossOrigin,
      allow: (req, b) => limiter.hit(`speaker-${b}:${clientKey(req)}`, b === "status" ? 60 : 10, 6e4),
      respond: respondJson2,
      status: () => speaker.status(),
      embedder: () => speaker.embedder(),
      save: (p2) => speaker.save(p2),
      remove: () => speaker.remove()
    };
    ctx.effect(() => ctx.webServer.register({ kind: "exact", path: `${base}${SPEAKER_STATUS_PATH}`, handler: speakerStatusHandler(deps) }));
    ctx.effect(() => ctx.webServer.register({ kind: "exact", path: `${base}${SPEAKER_ENROLL_PATH}`, handler: speakerEnrollHandler(deps) }));
    ctx.effect(() => ctx.webServer.register({ kind: "exact", path: `${base}${SPEAKER_DELETE_PATH}`, handler: speakerDeleteHandler(deps) }));
  }
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/config`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        const keyState = ttsKeyState();
        respondJson2(res, 200, {
          basePath: base,
          rate: currentRate(),
          voice: currentVoice(),
          // P1-2：入口探针还要判「预设音色」。ttsEngine 本就在下方载荷里；
          // 此前探针只能读设置卡快照——0.1.7+ 只有首个订阅者才触发加载，未开过设置的用户
          // 快照恒 loading，探针从未生效（T5 审计 B①）。这里补 openaiPreset 即可闭环。
          senseVoice: vset.senseVoice,
          interruptLevel: currentInterrupt(),
          silenceMs: vset.silenceMs,
          idleTimeoutMinutes: vset.idleTimeoutMinutes,
          modelHost: vset.modelHost,
          autoSend: vset.autoSend,
          autoResume: vset.autoResume,
          mode: vset.mode,
          readAloud: vset.readAloud,
          // 2026-11-20 UX：进模式前即可判断「云朗读缺 Key」，客户端据此常驻提示。
          ttsNeedsKey: keyState.keyRequired,
          ttsKeyPresent: keyState.keyPresent,
          showCaptions: vset.showCaptions,
          showStatusBar: vset.showStatusBar,
          bargeInMode: vset.bargeInMode,
          echoGateDb: vset.echoGateDb,
          shortcut: vset.shortcut,
          composerShortcut: vset.composerShortcut,
          wakeWord: vset.wakeWord,
          toolBeep: vset.toolBeep,
          captionFontSize: vset.captionFontSize,
          captionMaxWidth: vset.captionMaxWidth,
          backchannelYield: vset.backchannelYield,
          bargeInSalvage: vset.bargeInSalvage,
          llmCorrect: vset.llmCorrect,
          yieldMs: vset.yieldMs,
          senseITN: vset.senseITN,
          cacheDir: config.cacheDir,
          ttsEngine: currentEngine(),
          openaiPreset: vset.openaiPreset,
          audioMime: queue.mime,
          allowLan: config.allowLan,
          // Issue #78 排查副产物：宿主构建标签，供界面检测「宿主与界面版本不一致」
          // （插件升级后只刷新页面不重启宿主时，宿主侧修复不会生效，需明确提示）。
          buildTag: BUILD_TAG,
          // Maya patch P2-9: present only when on (payload unchanged when off).
          ...status.enabled() ? { statusSpeech: true } : {},
          // Maya patch A2/A3/A5: present only when on (payload unchanged when off).
          ...voiceGuardOn() ? { voiceGuard: true } : {},
          ...router.enabled() ? { voiceRouter: true } : {},
          // Maya patch C1
          // Maya patch D2: same rule (absent when off).
          ...deviceTuningActive(config.deviceTuning, remoteAsrOn()) ? { deviceTuning: true } : {},
          // Maya patch D1: present only when the WebSocket transport is on (payload unchanged when off).
          ...wsOn() ? { transport: "ws" } : {},
          // Maya patch E2: present only when a flag can be on (payload unchanged with Maya off + defaults).
          .../* @__PURE__ */ ((m) => m ? { mobile: m } : {})(mobileBootPayload(config.mobile, remoteAsrOn())),
          // Maya patch E3: present only when opted in and remote ASR is configured.
          .../* @__PURE__ */ ((w) => w ? { mayaWake: w } : {})(mayaWakeBootPayload(resolveMayaWake(config.mayaWake, remoteAsrOn())))
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/preview`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, async (body) => {
          let voice = "";
          let rate;
          try {
            const parsed = JSON.parse(body || "{}");
            voice = String(parsed.voice ?? "").trim();
            if (typeof parsed.rate === "number" && Number.isFinite(parsed.rate)) {
              rate = Math.min(2, Math.max(0.5, parsed.rate));
            }
          } catch {
          }
          if (voice.length > 128) {
            respondJson2(res, 400, { code: "bad_request", error: "voice too long" });
            return;
          }
          if (!voice && currentEngine() !== "openai") {
            respondJson2(res, 400, { code: "bad_request", error: "voice required" });
            return;
          }
          if (!limiter.hit(`preview:${clientKey(req)}`, 20, 6e4)) {
            respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
            return;
          }
          const sample = previewSample(currentEngine(), voice);
          let buf;
          let mime = queue.mime;
          try {
            const r = await queue.synthesizeWithMime(sample, { voice, rate });
            buf = r.buf;
            mime = r.mime;
          } catch (e) {
            const errMsg = e instanceof Error ? e.message : String(e);
            const category = classifyPreviewError(errMsg);
            const engineName = currentEngine();
            const engineStatus = queue.status();
            const sampleLen = sample.length;
            console.warn(
              `[dsh-voice-mode] preview synthesis failed: category=${category} engine=${engineName} engineReady=${engineStatus.ready} sampleLen=${sampleLen} attempt=1 voice=${redactSecrets(voice)} err=${redactSecrets(errMsg)}`
            );
            respondJson2(res, 502, { code: PREVIEW_ERROR_CODES[category], error: `preview failed (${category})` });
            return;
          }
          res.writeHead(200, { "content-type": mime, "cache-control": "no-store" });
          res.end(buf);
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/correct`,
      handler: (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let text = "";
          let lang = "zh";
          try {
            const parsed = JSON.parse(body || "{}");
            text = typeof parsed.text === "string" ? parsed.text : "";
            lang = normalizePromptLang(parsed.lang);
          } catch {
          }
          const trimmed = text.trim();
          if (!trimmed) {
            respondJson2(res, 200, { text });
            return;
          }
          if (!config.enabled) {
            respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled", text: trimmed });
            return;
          }
          if (!limiter.hit(`correct:${clientKey(req)}`, 10, 6e4)) {
            respondJson2(res, 429, { code: "rate_limited", error: "rate limited", text: trimmed });
            return;
          }
          void correctText(ctx, trimmed, lang).then((corrected) => {
            respondJson2(res, 200, { text: corrected });
          }).catch(() => respondJson2(res, 200, { text: trimmed }));
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/status-query`,
      handler: (req, res) => {
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let sid = "";
          let text = "";
          try {
            const parsed = JSON.parse(body || "{}");
            sid = typeof parsed.sessionId === "string" ? parsed.sessionId : "";
            text = typeof parsed.text === "string" ? parsed.text : "";
          } catch {
          }
          if (!config.enabled || !sid || sid !== activeVoiceSession || !limiter.hit(`status:${sid}`, 10, 1e4)) {
            respondJson2(res, 200, { handled: false });
            return;
          }
          const handled = status.handle(sid, text, () => vset.readAloud !== "off" && !readMuted.has(sid));
          if (handled) voiceAudit.record({ t: Date.now(), sessionId: sid, heard: text, sent: null, action: "status-answered" });
          respondJson2(res, 200, { handled });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/route`,
      handler: (req, res) => {
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let sid = "";
          let text = "";
          try {
            const parsed = JSON.parse(body || "{}");
            sid = typeof parsed.sessionId === "string" ? parsed.sessionId : "";
            text = typeof parsed.text === "string" ? parsed.text.slice(0, 4e3) : "";
          } catch {
          }
          if (!config.enabled || !sid || sid !== activeVoiceSession || !router.enabled() || !limiter.hit(`route:${sid}`, 20, 1e4)) {
            respondJson2(res, 200, { handled: false, route: "task" });
            return;
          }
          void router.route({
            sessionId: sid,
            text,
            canSpeak: () => vset.readAloud !== "off" && !readMuted.has(sid),
            // a reply the user just asked for is spoken even if the agent's leftover sentences are muted
            canReply: () => vset.readAloud !== "off" && sid === activeVoiceSession
          }).catch(() => ({ handled: false, route: "task" })).then((r) => respondJson2(res, 200, r));
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/toggle`,
      handler: (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, async (body) => {
          let sessionId;
          let on;
          let tabId;
          let langRaw;
          try {
            const parsed = JSON.parse(body || "{}");
            langRaw = parsed.lang;
            sessionId = parsed.sessionId;
            on = parsed.on;
            tabId = typeof parsed.tabId === "string" && parsed.tabId.length <= 64 ? parsed.tabId : void 0;
          } catch {
          }
          if (typeof sessionId !== "string" || !sessionId || sessionId.length > 128) {
            respondJson2(res, 400, { code: "bad_request", error: "sessionId required" });
            return;
          }
          if (on === void 0) {
            respondJson2(res, 400, { code: "bad_request", error: "on required" });
            return;
          }
          if (typeof on !== "boolean") {
            respondJson2(res, 400, { code: "bad_request", error: "invalid on" });
            return;
          }
          if (on === true && !limiter.hit(`toggle:${sessionId}`, 2, 2e3)) {
            respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
            return;
          }
          if (on === true) {
            if (!config.enabled) {
              respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
              return;
            }
            if (sessions && !sessions.get(sessionId)) {
              respondJson2(res, 403, { code: "unknown_session", error: "unknown session" });
              return;
            }
            const myToggleGen = ++toggleGen;
            enteringToggles.add(sessionId);
            await asr.warmupSense();
            const enterStale = pluginDisposed || myToggleGen !== toggleGen;
            enteringToggles.delete(sessionId);
            if (enterStale) {
              respondJson2(res, 200, { active: activeVoiceSession, stale: true });
              return;
            }
            asr.reset(sessionId);
            queue.cancel(sessionId);
            progress.cancel(sessionId);
            voiceCancel(sessionId);
            tracker.onTurnEnd(sessionId);
            const previous = activeVoiceSession;
            activeVoiceSession = sessionId;
            router.warm();
            activeVoiceLang = normalizePromptLang(langRaw);
            activeTabId = tabId ?? null;
            if (ownerYieldTimer) {
              clearTimeout(ownerYieldTimer);
              ownerYieldTimer = null;
            }
            if (previous && previous !== sessionId) {
              queue.cancel(previous);
              asr.reset(previous);
              clearTurnState(previous);
            }
            broadcast("mode", { active: activeVoiceSession, ownerTabId: activeTabId });
          } else {
            if (activeVoiceSession === sessionId || enteringToggles.has(sessionId)) toggleGen++;
            if (activeVoiceSession === sessionId) {
              activeVoiceSession = null;
              activeTabId = null;
              if (ownerYieldTimer) {
                clearTimeout(ownerYieldTimer);
                ownerYieldTimer = null;
              }
              queue.cancel(sessionId);
              progress.cancel(sessionId);
              voiceCancel(sessionId);
              tracker.onTurnEnd(sessionId);
              asr.reset(sessionId);
              clearTurnState(sessionId);
              broadcast("mode", { active: null, ownerTabId: null });
            }
          }
          respondJson2(res, 200, { active: activeVoiceSession });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/status`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        respondJson2(res, 200, {
          ...asr.modelStatus(),
          tts: { ...queue.status(), ...ttsKeyState() },
          // P1-3：词表规则数与命中计数（本次生效以来；设置变更重建即清零）。
          replacements: { rules: replacementRuleCount, hits: [...replacementHits] }
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/retry`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "model cache writes are loopback-only" });
          return;
        }
        if (!limiter.hit(`models-retry:${clientKey(req)}`, 6, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let kind = "asr";
          try {
            const p2 = JSON.parse(body || "{}");
            if (p2.kind === void 0) {
            } else if (p2.kind === "vad" || p2.kind === "sense" || p2.kind === "asr") {
              kind = p2.kind;
            } else {
              respondJson2(res, 400, { code: "bad_request", error: "invalid kind" });
              return;
            }
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid json" });
            return;
          }
          void asr.retryModel(kind).then((done) => {
            respondJson2(res, 200, { ok: done, kind });
          }).catch((e) => {
            console.warn(`[dsh-voice-mode] model retry failed: ${redactSecrets(e)}`);
            respondJson2(res, 500, { code: "internal", error: "model retry failed" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/clean`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "model cache writes are loopback-only" });
          return;
        }
        if (!limiter.hit(`models-clean:${clientKey(req)}`, 6, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let engine = "vits";
          try {
            const p2 = JSON.parse(body || "{}");
            if (isLocalEngine(p2.engine)) engine = p2.engine;
            else {
              respondJson2(res, 400, { code: "bad_request", error: "invalid engine" });
              return;
            }
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid json" });
            return;
          }
          const dirs = engine === "kokoro" ? [kokoroModelDir("int8"), kokoroModelDir("fp32")].map((d) => join9(config.cacheDir, d)) : [join9(config.cacheDir, TTS_MODEL_REPO)];
          void Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))).then(() => {
            if (engineKind === engine) {
              queue.setEngine(makeEngine(engine));
              queue.updateVoice(vset.voice, vset.rate);
            }
            respondJson2(res, 200, { ok: true, engine });
          }).catch((e) => {
            console.warn(`[dsh-voice-mode] models/clean failed: ${redactSecrets(e)}`);
            respondJson2(res, 500, { code: "internal", error: "internal error" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/models/download`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "model cache writes are loopback-only" });
          return;
        }
        if (!limiter.hit(`models-download:${clientKey(req)}`, 6, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (!config.enabled) {
          respondJson2(res, 403, { code: "voice_disabled", error: "voice mode disabled" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let engine = "vits";
          try {
            const p2 = JSON.parse(body || "{}");
            if (isLocalEngine(p2.engine)) engine = p2.engine;
            else {
              respondJson2(res, 400, { code: "bad_request", error: "invalid engine" });
              return;
            }
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid json" });
            return;
          }
          if (engineKind !== engine) {
            respondJson2(res, 400, { code: "engine_not_active", error: "engine not active" });
            return;
          }
          void queue.prepare().then(() => respondJson2(res, 200, { ok: true, engine })).catch((e) => {
            console.warn(`[dsh-voice-mode] model download failed: ${redactSecrets(e)}`);
            respondJson2(res, 502, { code: "model_download_failed", error: "model download failed" });
          });
        });
      }
    })
  );
  const wakeGate = new WakeAsrGate();
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}${WAKE_CHECK_PATH}`,
      handler: createWakeCheckRoute({
        config: () => resolveMayaWake(config.mayaWake, remoteAsrOn()),
        remote: () => remoteAsrWithAllowlist(),
        // integration: A1 allowedHosts applies to wake checks too
        gate: wakeGate,
        transcribe: remoteTranscribe,
        denyNonLoopback,
        denyCrossOrigin,
        respondJson: respondJson2
      })
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/presets/env`,
      handler: createPresetEnvRoute({
        env: () => readPresetEnv(ctx, config.allowLan === true),
        denyNonLoopback,
        denyCrossOrigin,
        respondJson: respondJson2
      })
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/latency`,
      handler: createLatencyRoute({
        recorder: latency,
        denyNonLoopback,
        denyCrossOrigin,
        rateOk: (req, kind) => limiter.hit(`latency-${kind}:${clientKey(req)}`, kind === "write" ? 120 : 30, 6e4),
        respondJson: respondJson2,
        collectBody: (req, res, onBody) => collectBody(req, res, MAX_JSON_BODY, onBody),
        log: (line) => console.log(line)
      })
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}${DIAGNOSTICS_PATH}`,
      handler: createDiagnosticsRoute({
        active: remoteAsrOn,
        buildTag: BUILD_TAG,
        services: () => health.snapshot(),
        latency: () => {
          const { recent: _recent, ...rest } = latency.snapshot(Date.now());
          return rest;
        },
        models: async () => ({
          ...asr.modelStatus(),
          tts: {
            engine: queue.status().engine,
            vits: await modelDirPresent(config.cacheDir, TTS_MODEL_REPO),
            kokoroInt8: await modelDirPresent(config.cacheDir, kokoroModelDir("int8")),
            kokoroFp32: await modelDirPresent(config.cacheDir, kokoroModelDir("fp32"))
          }
        }),
        providers: () => diagnosticsProviders,
        denyNonLoopback,
        denyCrossOrigin,
        rateOk: (req) => limiter.hit(`diagnostics:${clientKey(req)}`, 30, 6e4),
        respondJson: respondJson2
      })
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/voices`,
      handler: async (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        if (!limiter.hit(`voices:${clientKey(req)}`, 10, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        try {
          const voices = await listEdgeVoices();
          respondJson2(res, 200, { voices });
        } catch (e) {
          console.warn(`[dsh-voice-mode] listing Edge voices failed: ${redactSecrets(e)}`);
          respondJson2(res, 502, { code: "internal", error: "voice list unavailable" });
        }
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register(wsCapture({
      kind: "exact",
      path: `${base}/asr`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        let sid = "";
        try {
          const url = new URL(req.url ?? "/", "http://localhost");
          sid = url.searchParams.get("sessionId") ?? "";
        } catch {
        }
        if (!limiter.hit(`asr:${sid || "unknown"}`, 60, 1e3)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        if (sid && sid === activeVoiceSession) {
          try {
            const url = new URL(req.url ?? "/", "http://localhost");
            if (url.searchParams.get("vadOnly") !== "1" && url.searchParams.get("reset") !== "1") {
              setTurn(sid, url.searchParams.get("final") === "1" ? "finalizing" : "listening");
            }
          } catch {
          }
        }
        handleAsrRequest(asr, activeVoiceSession, req, res);
      }
    }))
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/cancel`,
      handler: (req, res) => {
        if (req.method !== "POST" && req.method !== "GET") {
          respondJson2(res, 405, { code: "method_not_allowed", error: "method not allowed" });
          return;
        }
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let sessionId;
          let keepAsr = false;
          let isInterrupt = false;
          try {
            const parsed = JSON.parse(body || "{}");
            sessionId = parsed.sessionId;
            keepAsr = parsed.keepAsr === true;
            isInterrupt = parsed.reason === "interrupt";
          } catch {
          }
          if (sessionId && (sessionId === activeVoiceSession || sessionId === focusedSessionId)) {
            if (!limiter.hit(`cancel:${sessionId}`, 2, 1e3)) {
              respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
              return;
            }
            queue.cancel(sessionId);
            progress.cancel(sessionId);
            voiceCancel(sessionId);
            if (isInterrupt) queue.abandonTurn(sessionId);
            readMuted.set(sessionId, { turn: turnOfSession.get(sessionId)?.turn ?? null, streams: 0 });
            if (!keepAsr && sessionId === activeVoiceSession) asr.reset(sessionId);
          }
          respondJson2(res, 200, { ok: true });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/settings`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method === "GET") {
          const view = buildSettingsGetView(vset, config);
          respondJson2(res, 200, { managedBy: settingsScopeRef ? "dsh" : "plugin", ...view, ...mayaSettingsView(config.progressSpeech, config.attentionSpeech, remoteAsrOn()), ...voiceAudit.enabled() ? { voiceAudit: true } : {}, ...deviceTuningActive(config.deviceTuning, remoteAsrOn()) ? { deviceTuning: true } : {} });
          return;
        }
        if (req.method !== "POST") {
          res.setHeader("allow", "GET, POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "GET or POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (settingsScopeRef) {
          respondJson2(res, 409, { code: "settings_managed", error: "settings are managed by dsh on this host" });
          return;
        }
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "settings writes are loopback-only" });
          return;
        }
        if (!limiter.hit(`settings:${clientKey(req)}`, 30, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "too many settings updates, retry in a minute" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, async (body) => {
          let patch;
          try {
            patch = JSON.parse(body || "{}");
          } catch {
            respondJson2(res, 400, { code: "bad_request", error: "invalid JSON" });
            return;
          }
          if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
            respondJson2(res, 400, { code: "bad_request", error: "body must be a JSON object" });
            return;
          }
          const rawClear = patch.clearSecrets;
          let cleared;
          try {
            cleared = applyClearSecrets(patch, rawClear);
          } catch (e) {
            respondJson2(res, 400, { code: "bad_request", error: String(e.message).slice(0, 120) });
            return;
          }
          const unknown = unknownKeys(cleared, SETTING_KEYS);
          if (unknown.length > 0) {
            respondJson2(res, 400, { code: "bad_request", error: `unknown settings: ${unknown.slice(0, 5).join(", ")}` });
            return;
          }
          const rest = { ...pickKnownKeys(cleared, SETTING_KEYS) };
          const clearAllMap = Array.isArray(rawClear) && rawClear.includes("openaiApiKeys");
          try {
            const next = await persistSettings(rest, clearAllMap);
            const out = { ...next, openaiApiKey: "", mimoApiKey: "", openaiApiKeys: {}, remoteAsrApiKey: "" };
            respondJson2(res, 200, { ok: true, managedBy: "plugin", value: out });
          } catch (e) {
            const isValidation = e instanceof Error && e.name === "ValidationError";
            console.warn(`[dsh-voice-mode] settings update failed: ${redactSecrets(e)}`);
            respondJson2(res, isValidation ? 400 : 500, {
              code: isValidation ? "bad_request" : "internal",
              error: isValidation ? `invalid value: ${e.message.slice(0, 200)}` : "settings update failed"
            });
          }
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/mode`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (req.method !== "POST") {
          res.setHeader("allow", "POST");
          respondJson2(res, 405, { code: "method_not_allowed", error: "POST required" });
          return;
        }
        if (denyCrossOrigin(req, res)) return;
        if (!isLoopbackRequest(req)) {
          respondJson2(res, 403, { code: "forbidden", error: "settings writes are loopback-only" });
          return;
        }
        if (!limiter.hit(`mode:${clientKey(req)}`, 30, 6e4)) {
          respondJson2(res, 429, { code: "rate_limited", error: "rate limited" });
          return;
        }
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let mode;
          try {
            const parsed = JSON.parse(body || "{}");
            mode = parsed.mode === "toggle" || parsed.mode === "hold" || parsed.mode === "once" ? parsed.mode : void 0;
          } catch {
          }
          if (!mode) {
            respondJson2(res, 400, { code: "bad_request", error: "mode must be toggle, hold or once" });
            return;
          }
          const persistMode = settingsScopeRef ? settingsScopeRef.update({ mode }) : persistSettings({ mode });
          void persistMode.then(() => {
            respondJson2(res, 200, { ok: true, mode });
          }).catch((e) => {
            console.warn(`[dsh-voice-mode] mode update failed: ${redactSecrets(e)}`);
            respondJson2(res, 500, { code: "internal", error: "mode update failed" });
          });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: `${base}/focus`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        collectBody(req, res, MAX_JSON_BODY, (body) => {
          let parsed = {};
          try {
            parsed = JSON.parse(body || "{}");
          } catch {
          }
          const { sessionId, tabId } = parsed;
          const prevFocus = focusedSessionId;
          const validTab = typeof tabId === "string" && tabId.length > 0 && tabId.length <= 64;
          const validSid = typeof sessionId === "string" && sessionId.length > 0 && sessionId.length <= 128;
          if (!validTab || !(validSid || sessionId === null)) {
            respondJson2(res, 400, { code: "bad_request", error: "expected {sessionId: string|null, tabId: string}" });
            return;
          }
          if (validSid) {
            if (sessions && !sessions.get(sessionId)) {
              respondJson2(res, 403, { code: "unknown_session", error: "unknown session" });
              return;
            }
            focusedSessionId = sessionId;
            focusedTabId = tabId;
          } else if (tabId === focusedTabId) {
            focusedSessionId = null;
            focusedTabId = null;
          }
          if (prevFocus !== null && prevFocus !== focusedSessionId) stopFocusReading(prevFocus, tabId);
          if (prevFocus !== null && prevFocus !== focusedSessionId) reclaimFocusState(prevFocus);
          broadcast("focus", { sessionId: focusedSessionId, tabId: focusedTabId });
          respondJson2(res, 200, { ok: true, sessionId: focusedSessionId, tabId: focusedTabId });
        });
      }
    })
  );
  ctx.effect(
    () => ctx.webServer.register(wsCapture({
      kind: "exact",
      path: `${base}/stream`,
      handler: (req, res) => {
        if (denyNonLoopback(req, res)) return;
        if (denyCrossOrigin(req, res)) return;
        if (req.method && req.method !== "GET") {
          res.setHeader("allow", "GET");
          respondJson2(res, 405, { code: "method_not_allowed", error: "GET required" });
          return;
        }
        let tabId = null;
        try {
          const u = new URL(req.url ?? "/", "http://localhost");
          tabId = u.searchParams.get("tabId");
        } catch {
        }
        if (tabId !== null && tabId.length > 64) tabId = null;
        if (tabId !== null) {
          for (const old of sseClients) {
            if (old.tabId !== tabId) continue;
            sseClients.delete(old);
            try {
              old.send("replaced", {});
            } catch {
            }
            old.end();
          }
        }
        if (sseClients.size >= 8) {
          respondJson2(res, 429, { code: "too_many_streams", error: "too many streams" });
          return;
        }
        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive"
        });
        res.write("retry: 3000\n\n");
        const send = (event, payload) => {
          res.write(`event: ${event}
data: ${JSON.stringify(payload)}

`);
          if (res.writableLength > SSE_MAX_BUFFERED) {
            console.warn(`[dsh-voice-mode] SSE client too slow (buffered ${res.writableLength}B); dropping connection`);
            res.destroy();
          }
        };
        let heartbeat = null;
        const end = () => {
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          sseClients.delete(client);
          try {
            res.end();
          } catch {
          }
        };
        const client = { tabId, send, end };
        sseClients.add(client);
        if (tabId !== null) latestConnByTab.set(tabId, client);
        if (tabId !== null && tabId === activeTabId && ownerYieldTimer) {
          clearTimeout(ownerYieldTimer);
          ownerYieldTimer = null;
        }
        send("mode", { active: activeVoiceSession, ownerTabId: activeTabId });
        send("focus", { sessionId: focusedSessionId, tabId: focusedTabId });
        send("display", displayOf(vset));
        heartbeat = setInterval(() => {
          try {
            res.write(": hb\n");
          } catch {
            cleanup();
          }
        }, 25e3);
        let cleaned = false;
        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          sseClients.delete(client);
          if (tabId !== null && latestConnByTab.get(tabId) === client) {
            latestConnByTab.delete(tabId);
            if (tabId === focusedTabId) {
              const prevFocus = focusedSessionId;
              focusedSessionId = null;
              focusedTabId = null;
              reclaimFocusState(prevFocus);
              broadcast("focus", { sessionId: null, tabId: null });
            }
            if (tabId === activeTabId) {
              if (ownerYieldTimer) clearTimeout(ownerYieldTimer);
              ownerYieldTimer = setTimeout(() => yieldActiveSession(activeVoiceSession), 8e3);
            }
          }
        };
        req.on("close", cleanup);
        res.on("close", cleanup);
      }
    }))
  );
  if (config.transport !== "http" && hostSupportsUpgrade(ctx.webServer)) {
    const wsHost = new WsVoiceTransportHost({
      basePath: base,
      enabled: () => config.enabled && wsOn(),
      allowLan: () => config.allowLan,
      clientKey,
      allowConnect: (key2) => limiter.hit(`ws:${key2}`, 30, 6e4),
      streamHandler: () => wsStreamRoute,
      asrHandler: () => wsAsrRoute
    });
    ctx.effect(() => {
      const off = ctx.webServer.registerUpgrade({ path: wsHost.path, handler: (req, socket, head) => wsHost.handleUpgrade(req, socket, head) });
      return () => {
        wsHost.dispose();
        off();
      };
    });
  }
}
var MAX_JSON_BODY = 16 * 1024;
function collectBody(req, res, maxBytes, onBody) {
  const chunks = [];
  let received = 0;
  let tooLarge = false;
  req.on("data", (c) => {
    if (tooLarge) return;
    received += c.length;
    if (received > maxBytes) {
      tooLarge = true;
      respondJson2(res, 413, { code: "payload_too_large", error: "request body too large" });
      req.pause();
      res.once("finish", () => req.destroy());
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (tooLarge) return;
    const body = Buffer.concat(chunks).toString("utf8");
    try {
      const r = onBody(body);
      if (r && typeof r.then === "function") r.catch(() => {
      });
    } catch {
    }
  });
  req.on("error", () => {
  });
}
async function* tapActiveStream(sessionId, inner, queue, broadcast, onTurn, speak = true, muted = () => false, progress, observer, codeNotice) {
  progress?.onStepStart(sessionId);
  const segmenter = new SentenceSegmenter();
  let firstTokenBroadcast = false;
  let firstSentenceBroadcast = false;
  let flushed = false;
  let finishReason = null;
  const say = (s) => {
    if (observer?.sentence) observer.sentence(s);
    else queue.enqueue(sessionId, s);
  };
  const flushOnce = () => {
    if (flushed) return;
    flushed = true;
    for (const s of segmenter.flush()) {
      if (speak && !muted()) say(s);
    }
    const notice = codeNotice?.end();
    if (notice && speak && !muted()) say(notice);
  };
  try {
    for await (const chunk of inner) {
      observer?.chunk(chunk);
      if (chunk.type === "text-delta" && chunk.text) {
        progress?.onText?.(sessionId);
        if (!firstTokenBroadcast) {
          firstTokenBroadcast = true;
          broadcast("latency", { sessionId, stage: "first-llm-token" });
          onTurn("agent-speaking");
        }
        for (const s of segmenter.feed(chunk.text)) {
          if (!firstSentenceBroadcast) {
            firstSentenceBroadcast = true;
            broadcast("latency", { sessionId, stage: "first-sentence-text" });
          }
          if (speak && !muted()) say(s);
        }
        const notice = codeNotice?.feed(chunk.text);
        if (notice && speak && !muted()) say(notice);
      }
      if (chunk.type === "tool-call-delta" && chunk.name) {
        broadcast("tool", { sessionId, name: chunk.name });
        progress?.onToolCall(sessionId, chunk.name, () => speak && !muted());
      }
      if (chunk.type === "finish") {
        finishReason = chunk.reason;
      }
      yield chunk;
    }
  } finally {
    const aborted = finishReason !== null && typeof finishReason === "object" && finishReason.kind === "aborted";
    if (!aborted) flushOnce();
    observer?.end?.(aborted);
    onTurn("listening");
  }
}
function ttsDebug(line) {
  const on = process.env.DSHVM_TTS_DEBUG;
  if (on !== "1" && on !== "true") return;
  console.error(`[dsh-voice-mode][tts-debug] ${Date.now()} ${line}`);
}
export {
  AttentionSpeechSchema,
  Config,
  DeviceTuningSchema,
  MayaEmotionSchema,
  MayaTtsSchema,
  MayaWakeSchema,
  MimoTtsConfig,
  MobileSchema,
  OpenAiTtsConfig,
  ProgressSpeechSchema,
  ReadBackSchema,
  RemoteAsrConfig,
  ServiceHealthSchema,
  SpeakerVerifySchema,
  SpeechNormalizeSchema,
  SpokenStyleSchema,
  StatusSpeechSchema,
  TalkerSchema,
  TurnSummarySchema,
  VoiceAuditSchema,
  VoicePolicySchema,
  VoiceRouterSchema,
  VoiceSettingsSchema,
  apply,
  createVoiceSettingsSchema,
  inject,
  name
};

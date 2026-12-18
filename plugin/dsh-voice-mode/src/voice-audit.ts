/**
 * Maya patch A5: voice audit log (host side, JSONL, text only — never audio).
 *
 * One file per UTC day, `<profile home>/voice-audit/YYYY-MM-DD.jsonl` (sibling of the 0600 settings
 * overlay file). Directory 0700, files 0600. Every text field passes through `redactSecrets` and is cut to
 * MAX_FIELD characters. Files older than `retentionDays` are deleted on start and once a day.
 *
 * `voiceAudit.enabled`: true / false / 'auto' (default; on only when remote ASR is effectively configured,
 * so with all Maya fields empty nothing is ever written — spec rule 2).
 *
 * Other modules do not import this file: they accept an optional `audit?: VoiceAuditSink` (structural type).
 */
// node:fs/promises only (the host-bundle tests externalise it; writes are serialised on one chain).
import { appendFile, chmod, mkdir, readdir, readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { redactSecrets } from './redact.ts'

export interface VoiceAuditEntry {
  t: number
  sessionId: string
  heard: string
  sent: string | null
  action: 'sent' | 'held' | 'dropped' | 'status-answered' | 'chat-answered' | 'control' | 'confirmed' | 'edited'
  route?: string
  policy?: string
  reason?: string
}

export interface VoiceAuditSink {
  record(e: VoiceAuditEntry): void
}

export interface VoiceAuditConfig {
  enabled: boolean | 'auto'
  retentionDays: number
}

export const VOICE_AUDIT_DEFAULTS: VoiceAuditConfig = { enabled: 'auto', retentionDays: 14 }

export const VOICE_AUDIT_DIR = 'voice-audit'
const MAX_FIELD = 2000
const FILE_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/
const DAY_MS = 86_400_000
const ACTIONS: ReadonlySet<string> = new Set(['sent', 'held', 'dropped', 'status-answered', 'chat-answered', 'control', 'confirmed', 'edited'])

export function voiceAuditOn(cfg: Partial<VoiceAuditConfig> | undefined, remoteAsrOn: boolean): boolean {
  const e = cfg?.enabled ?? VOICE_AUDIT_DEFAULTS.enabled
  return e === true || (e === 'auto' && remoteAsrOn)
}

/** UTC day key of a timestamp. */
export function auditDay(t: number): string {
  return new Date(t).toISOString().slice(0, 10)
}

function clean(v: unknown): string {
  const s = typeof v === 'string' ? v : v == null ? '' : String(v)
  const r = redactSecrets(s)
  return r.length > MAX_FIELD ? r.slice(0, MAX_FIELD) + '…' : r
}

/** Normalised, redacted copy of an entry (unknown fields dropped). Exported for tests. */
export function sanitizeAuditEntry(e: VoiceAuditEntry): VoiceAuditEntry {
  const out: VoiceAuditEntry = {
    t: Number.isFinite(e.t) ? e.t : Date.now(),
    sessionId: clean(e.sessionId).slice(0, 200),
    heard: clean(e.heard),
    sent: e.sent == null ? null : clean(e.sent),
    action: ACTIONS.has(e.action) ? e.action : 'control',
  }
  if (e.route) out.route = clean(e.route).slice(0, 100)
  if (e.policy) out.policy = clean(e.policy).slice(0, 200)
  if (e.reason) out.reason = clean(e.reason).slice(0, 500)
  return out
}

export interface VoiceAuditLogOptions {
  /** Directory of the log files (created 0700 on first write). */
  dir: string
  config: () => Partial<VoiceAuditConfig> | undefined
  remoteAsrOn: () => boolean
  now?: () => number
}

/** Host-side JSONL writer + reader. Never throws to the caller. */
export class VoiceAuditLog implements VoiceAuditSink {
  readonly dir: string
  private readonly cfg: () => Partial<VoiceAuditConfig> | undefined
  private readonly autoOn: () => boolean
  private readonly now: () => number
  private lastPruneDay = ''
  private warned = false

  constructor(o: VoiceAuditLogOptions) {
    this.dir = o.dir
    this.cfg = o.config
    this.autoOn = o.remoteAsrOn
    this.now = o.now ?? Date.now
  }

  enabled(): boolean {
    return voiceAuditOn(this.cfg(), this.autoOn())
  }

  retentionDays(): number {
    const d = this.cfg()?.retentionDays
    return typeof d === 'number' && Number.isFinite(d) && d >= 1 ? Math.min(3650, Math.floor(d)) : VOICE_AUDIT_DEFAULTS.retentionDays
  }

  private warn(e: unknown): void {
    if (this.warned) return
    this.warned = true
    console.warn(`[dsh-voice-mode] voice audit log write failed (${this.dir}): ${redactSecrets(e instanceof Error ? e.message : String(e))}`)
  }

  private chain: Promise<void> = Promise.resolve()

  /** Resolves when every queued write / prune has finished (tests, shutdown). */
  flush(): Promise<void> {
    return this.chain
  }

  private enqueue(job: () => Promise<void>): void {
    this.chain = this.chain.then(job).catch((err) => this.warn(err))
  }

  record(e: VoiceAuditEntry): void {
    if (!this.enabled()) return
    let entry: VoiceAuditEntry
    try {
      entry = sanitizeAuditEntry({ ...e, t: Number.isFinite(e?.t) ? e.t : this.now() })
    } catch (err) {
      this.warn(err)
      return
    }
    const file = join(this.dir, `${auditDay(entry.t)}.jsonl`)
    this.enqueue(async () => {
      await mkdir(this.dir, { recursive: true, mode: 0o700 })
      await chmod(this.dir, 0o700).catch(() => undefined) // best effort (e.g. Windows)
      await appendFile(file, JSON.stringify(entry) + '\n', { mode: 0o600 })
      await chmod(file, 0o600).catch(() => undefined) // also fixes a file created with a wider umask
    })
    this.maybePrune()
  }

  /** Daily prune (called from record and from the host timer). */
  maybePrune(): void {
    const day = auditDay(this.now())
    if (day === this.lastPruneDay) return
    this.lastPruneDay = day
    this.enqueue(async () => {
      await this.prune()
    })
  }

  /** Delete day files older than retentionDays. Resolves to the number of files removed. */
  async prune(): Promise<number> {
    let removed = 0
    let names: string[]
    try {
      names = await readdir(this.dir)
    } catch {
      return 0
    }
    const cutoff = auditDay(this.now() - (this.retentionDays() - 1) * DAY_MS)
    for (const name of names) {
      const m = FILE_RE.exec(name)
      if (!m || m[1]! >= cutoff) continue
      try {
        await unlink(join(this.dir, name))
        removed++
      } catch {
        // ignore
      }
    }
    return removed
  }

  /** Newest first, last `days` days (1..retentionDays), at most `limit` entries. */
  async read(days: number, limit = 500): Promise<VoiceAuditEntry[]> {
    const n = Math.max(1, Math.min(this.retentionDays(), Math.floor(Number(days)) || 1))
    const out: VoiceAuditEntry[] = []
    for (let i = 0; i < n && out.length < limit; i++) {
      const file = join(this.dir, `${auditDay(this.now() - i * DAY_MS)}.jsonl`)
      let text = ''
      try {
        text = await readFile(file, 'utf8')
      } catch {
        continue
      }
      const lines = text.split('\n').filter(Boolean)
      for (let k = lines.length - 1; k >= 0 && out.length < limit; k--) {
        try {
          out.push(sanitizeAuditEntry(JSON.parse(lines[k]!) as VoiceAuditEntry))
        } catch {
          // skip a broken line
        }
      }
    }
    return out
  }
}

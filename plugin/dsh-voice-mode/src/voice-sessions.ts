/**
 * Maya patch C1/E4: session voice commands in the browser — "new session", "<name> session pe jao",
 * "<name> session ko bolo …" / "tell <name> session …".
 *
 * Uses only public client services, feature-detected at runtime (dsh >=0.1.1-rc.2 <0.4.0-0):
 *   - list:     `sessions.list.getSnapshot()` → { ids, byId: { title, displayTitle, origin, parentId } };
 *   - archived: `workspaces.list.getSnapshot().archivedSessionIds` (optional service);
 *   - open/new: `uiWorkspace.openSession(id)` / `uiWorkspace.startSession()` (0.2+), else `sessions.open(id)` /
 *               `sessions.create()` + `sessions.open(id)` (0.1.x);
 *   - deliver:  `sessions.binding(id).session.prompt([{type:'text',text}], running ? 'steer' : 'queue')`, or for a
 *               session not open on screen `sessions.using(id, { source }, ref => …)` (0.2+).
 * Rules: never guess. Exactly one usable title match → act; several / none → an on-screen picker; a risky
 * message → an on-screen confirm. Archived and subagent sessions are refused. Nothing here touches approvals.
 */

export interface SessionCandidate {
  id: string
  title: string
  origin?: string
  parentId?: string
  archived?: boolean
}

/** Lower-case, punctuation removed (Devanagari kept), the word "session" dropped. */
export function normTitle(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ')
    .replace(/(^|\s)(session|सेशन)(?=\s|$)/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function usable(s: SessionCandidate): boolean {
  return !s.archived && s.origin !== 'subagent' && !s.parentId
}

export type SessionResolution =
  | { kind: 'one'; id: string }
  | { kind: 'ambiguous'; ids: string[] }
  | { kind: 'none' }
  | { kind: 'refused'; id: string; why: 'archived' | 'subagent' }

/**
 * Resolve a spoken session name against titles. Never guesses:
 *   one exact (normalised) title → it; else one title containing every spoken word → it;
 *   several → ambiguous (usable ones only); archived / subagent single match → refused.
 */
export function resolveSessionByTitle(spoken: string, sessions: readonly SessionCandidate[], currentId?: string): SessionResolution {
  const q = normTitle(spoken)
  if (!q) return { kind: 'none' }
  const words = q.split(' ')
  const score = (s: SessionCandidate): 0 | 1 | 2 => {
    const t = normTitle(s.title)
    if (!t) return 0
    if (t === q) return 2
    const tw = t.split(' ')
    return words.every((w) => tw.some((x) => x === w || (w.length >= 4 && x.startsWith(w)))) ? 1 : 0
  }
  const pool = sessions.filter((s) => s.id !== currentId)
  const exact = pool.filter((s) => score(s) === 2)
  const pick = exact.length ? exact : pool.filter((s) => score(s) === 1)
  if (pick.length === 1) {
    const s = pick[0]
    if (s.archived) return { kind: 'refused', id: s.id, why: 'archived' }
    if (s.origin === 'subagent' || s.parentId) return { kind: 'refused', id: s.id, why: 'subagent' }
    return { kind: 'one', id: s.id }
  }
  if (pick.length > 1) {
    const ok = pick.filter(usable)
    return ok.length === 1 ? { kind: 'ambiguous', ids: [ok[0].id] } : ok.length ? { kind: 'ambiguous', ids: ok.map((s) => s.id) } : { kind: 'none' }
  }
  return { kind: 'none' }
}

// ---- runtime service access (all optional / feature-detected) ----

interface Snap<T> {
  getSnapshot?: () => T
}
interface LooseSummary {
  id?: string
  title?: string
  displayTitle?: string
  origin?: string
  parentId?: string
  updatedAt?: number
}
interface LooseFace {
  prompt?: (content: { type: 'text'; text: string }[], mode: 'queue' | 'steer') => Promise<unknown>
  getSnapshot?: () => { running?: boolean } | undefined
}
interface LooseSessions {
  list?: Snap<{ ids?: string[]; byId?: Record<string, LooseSummary> }>
  binding?: (id: string) => { session?: LooseFace } | undefined
  using?: <T>(target: string, opts: { source: string }, op: (ref: { ready: Promise<{ session?: LooseFace }> }) => Promise<T>) => Promise<T>
  open?: (id: string) => unknown
  create?: (opts?: unknown) => Promise<string>
}
interface LooseCtx {
  sessions?: LooseSessions
  get?: (name: string) => unknown
}

const SOURCE = 'dshVoiceMode'

export function readSessionCandidates(ctx: LooseCtx): SessionCandidate[] {
  const snap = ctx.sessions?.list?.getSnapshot?.()
  const ids = Array.isArray(snap?.ids) ? snap!.ids! : []
  const byId = snap?.byId ?? {}
  let archived: string[] = []
  try {
    const ws = ctx.get?.('workspaces') as { list?: Snap<{ archivedSessionIds?: string[] }> } | undefined
    const a = ws?.list?.getSnapshot?.()?.archivedSessionIds
    if (Array.isArray(a)) archived = a
  } catch {
    // optional service
  }
  return ids
    .map((id) => {
      const s = byId[id] ?? {}
      return {
        id,
        title: String(s.displayTitle ?? s.title ?? ''),
        origin: typeof s.origin === 'string' ? s.origin : undefined,
        parentId: typeof s.parentId === 'string' ? s.parentId : undefined,
        archived: archived.includes(id),
      }
    })
    .filter((s) => s.title)
}

/** Open a session in the UI. false = no API on this dsh version. */
export function openSessionInUi(ctx: LooseCtx, id: string): boolean {
  try {
    const ui = ctx.get?.('uiWorkspace') as { openSession?: (id: string) => void } | undefined
    if (typeof ui?.openSession === 'function') {
      ui.openSession(id)
      return true
    }
    if (typeof ctx.sessions?.open === 'function') {
      void ctx.sessions.open(id)
      return true
    }
  } catch {
    // fall through
  }
  return false
}

/** Start (and open) a new session. false = no API on this dsh version. */
export async function startNewSession(ctx: LooseCtx): Promise<boolean> {
  try {
    const ui = ctx.get?.('uiWorkspace') as { startSession?: () => void } | undefined
    if (typeof ui?.startSession === 'function') {
      ui.startSession()
      return true
    }
    if (typeof ctx.sessions?.create === 'function' && typeof ctx.sessions.open === 'function') {
      const id = await ctx.sessions.create()
      if (typeof id === 'string' && id) {
        void ctx.sessions.open(id)
        return true
      }
    }
  } catch {
    // fall through
  }
  return false
}

async function promptFace(face: LooseFace | undefined, text: string): Promise<boolean> {
  if (typeof face?.prompt !== 'function') return false
  const running = face.getSnapshot?.()?.running === true
  const r = (await face.prompt([{ type: 'text', text }], running ? 'steer' : 'queue')) as { ok?: boolean } | undefined
  return !(r && r.ok === false)
}

/** Deliver `text` to another session (prompt when idle, steer when running). false = failed / no API. */
export async function deliverToSession(ctx: LooseCtx, id: string, text: string): Promise<boolean> {
  try {
    const bound = ctx.sessions?.binding?.(id)?.session
    if (bound) return await promptFace(bound, text)
    if (typeof ctx.sessions?.using === 'function') {
      return await ctx.sessions.using(id, { source: SOURCE }, async (ref) => promptFace((await ref.ready)?.session, text))
    }
  } catch {
    // fall through
  }
  return false
}

// ---- on-screen picker / confirm (plain DOM; nothing is chosen without a click) ----

export interface PickerOptions {
  title: string
  /** Optional preview line (e.g. the message to deliver). */
  detail?: string
  options: { id: string; label: string }[]
  cancelLabel: string
  doc?: Document
}

/** Show a small modal; resolves to the clicked option id, or null (Cancel / Escape / outside click). */
export function showPicker(opts: PickerOptions): Promise<string | null> {
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : undefined)
  if (!doc?.body) return Promise.resolve(null)
  return new Promise((resolve) => {
    const wrap = doc.createElement('div')
    wrap.setAttribute('role', 'dialog')
    wrap.setAttribute('aria-modal', 'true')
    wrap.dataset.dshVoicePicker = '1'
    wrap.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35)'
    const box = doc.createElement('div')
    box.style.cssText =
      'max-width:min(92vw,420px);background:var(--background,#fff);color:var(--foreground,#111);border-radius:12px;padding:16px;box-shadow:0 8px 32px rgba(0,0,0,.3);font:14px system-ui,sans-serif'
    const h = doc.createElement('div')
    h.textContent = opts.title
    h.style.cssText = 'font-weight:600;margin-bottom:8px'
    box.appendChild(h)
    if (opts.detail) {
      const d = doc.createElement('div')
      d.textContent = opts.detail
      d.style.cssText = 'opacity:.8;margin-bottom:12px;word-break:break-word'
      box.appendChild(d)
    }
    let done = false
    const finish = (v: string | null): void => {
      if (done) return
      done = true
      doc.removeEventListener('keydown', onKey, true)
      wrap.remove()
      resolve(v)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') finish(null)
    }
    const button = (label: string, v: string | null, primary: boolean): HTMLButtonElement => {
      const b = doc.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.style.cssText = `display:block;width:100%;margin:6px 0;padding:12px;border-radius:8px;border:1px solid rgba(127,127,127,.4);font:inherit;cursor:pointer;${primary ? 'font-weight:600' : 'opacity:.85'}`
      b.addEventListener('click', () => finish(v))
      return b
    }
    for (const o of opts.options) box.appendChild(button(o.label, o.id, true))
    box.appendChild(button(opts.cancelLabel, null, false))
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) finish(null)
    })
    doc.addEventListener('keydown', onKey, true)
    wrap.appendChild(box)
    doc.body.appendChild(wrap)
  })
}

export interface SessionActionText {
  pickTarget: string
  confirmSend: string
  send: string
  cancel: string
  sent: (title: string) => string
  notSent: string
  refused: (title: string) => string
  noApi: string
  opened: (title: string) => string
}

export interface SessionActionResult {
  action?: string
  target?: string
  message?: string
  confirm?: boolean
}

/**
 * Run a router session action in the browser. Returns the notice to show (never throws).
 * `currentId` = the session the user is in (excluded from matching).
 */
export async function runSessionAction(
  ctx: LooseCtx,
  r: SessionActionResult,
  currentId: string | undefined,
  text: SessionActionText,
  picker: (o: PickerOptions) => Promise<string | null> = showPicker,
): Promise<string> {
  try {
    if (r.action === 'new-session') return (await startNewSession(ctx)) ? '' : text.noApi
    if (r.action !== 'switch-session' && r.action !== 'tell-session') return ''
    const all = readSessionCandidates(ctx)
    if (!all.length && !ctx.sessions?.list) return text.noApi
    const res = resolveSessionByTitle(r.target ?? '', all, currentId)
    const titleOf = (id: string): string => all.find((s) => s.id === id)?.title ?? id
    if (res.kind === 'refused') return text.refused(titleOf(res.id))
    let id: string | null = res.kind === 'one' ? res.id : null
    const isTell = r.action === 'tell-session'
    if (!id || (isTell && r.confirm)) {
      const ids = res.kind === 'one' ? [res.id] : res.kind === 'ambiguous' ? res.ids : all.filter(usable).filter((s) => s.id !== currentId).slice(0, 8).map((s) => s.id)
      if (!ids.length) return text.notSent
      id = await picker({
        title: isTell ? (res.kind === 'one' ? text.confirmSend : text.pickTarget) : text.pickTarget,
        detail: isTell ? `"${r.message ?? ''}"` : r.target,
        options: ids.map((x) => ({ id: x, label: isTell && res.kind === 'one' ? `${text.send}: ${titleOf(x)}` : titleOf(x) })),
        cancelLabel: text.cancel,
      })
      if (!id) return text.notSent
    }
    if (!isTell) return openSessionInUi(ctx, id) ? text.opened(titleOf(id)) : text.noApi
    const ok = await deliverToSession(ctx, id, r.message ?? '')
    return ok ? text.sent(titleOf(id)) : text.notSent
  } catch {
    return text.notSent
  }
}

/**
 * Maya patch A1: host allowlist for every outbound URL of the Maya patch (remote ASR + preview + Test
 * connection, Maya streaming TTS WebSocket, talker) and — under the rule below — the OpenAI-compatible TTS engine.
 *
 * Config: `allowedHosts: string[]` in the bundle Config (host YAML only, never in the browser-editable settings).
 * Entries (case-insensitive, surrounding whitespace and a trailing dot ignored):
 *   - a hostname            `maya.office.lan`       exact match only;
 *   - a wildcard            `*.office.lan`          any SUBDOMAIN of office.lan (not office.lan itself);
 *   - an IPv4 / IPv6 address `100.64.1.5`, `fd7a::5`, `[fd7a::5]`;
 *   - an IPv4 / IPv6 CIDR   `100.64.0.0/10`, `fd7a:115c:a1e0::/48` (e.g. a Tailscale subnet route).
 *   Invalid entries are ignored (`parseAllowedHosts` reports them; the host logs a warning once).
 *   Wildcards are safe enough here because the resolved address is still checked: a wildcard (like an exact
 *   hostname) may resolve anywhere EXCEPT the always-blocked ranges below. A bare `*` is not accepted.
 *
 * Rules (`checkOutboundUrl`):
 *   1. Scheme http/https/ws/wss only; no `user:password@` in the URL. Otherwise `invalid_url`.
 *   2. Loopback (127.0.0.0/8, ::1, and hostnames that resolve only to loopback, e.g. `localhost`) is always
 *      allowed: an empty list therefore means "this machine only".
 *   3. Always blocked, even when listed or when a listed hostname resolves to it (`blocked_address`):
 *      link-local / cloud metadata 169.254.0.0/16 and fe80::/10, the unspecified 0.0.0.0/8 and ::,
 *      fd00:ec2::254 (AWS IPv6 metadata) and 100.100.100.200 (Alibaba metadata). IPv4-mapped IPv6
 *      (`::ffff:169.254.169.254`) is matched as IPv4.
 *   4. An IP literal must be loopback or inside a listed address/CIDR (`not_allowed`).
 *   5. A hostname is resolved ONCE (`dns.lookup`, all addresses). A listed hostname (exact or wildcard) may
 *      resolve to any address except rule 3. An unlisted hostname is allowed only when EVERY resolved address
 *      is loopback or inside a listed address/CIDR. Lookup failure = `dns_failed`.
 *   6. The result carries the chosen address; callers connect to THAT address (DNS-rebinding guard: a second
 *      lookup by the HTTP client could return a different, unchecked address).
 *
 * Connecting by the checked IP while keeping the Host header and TLS SNI correct:
 *   Node's global fetch and global WebSocket are undici. Both accept a `dispatcher` in their init object (Node 22
 *   and 24). `pinnedDispatcher()` builds an undici `Agent` whose `connect.lookup` returns the checked address for
 *   the URL's own hostname. The URL is left unchanged, so undici still sends `Host: <hostname[:port]>` and uses the
 *   hostname as TLS SNI and for certificate verification — only the socket's IP is pinned. The `Agent` class is
 *   not exported by Node, so it is taken from the global dispatcher (`Symbol.for('undici.globalDispatcher.1')`),
 *   which is an `Agent` on stock Node 22/24 (verified by test/host-allowlist.test.mjs on both). If that is not
 *   available (custom global dispatcher, very old Node), requests still pass the allowlist check but are not
 *   pinned; a warning is logged once. A pinned request does not use a proxy dispatcher installed globally.
 *
 * Redirects are refused by every guarded call (`redirect: 'error'`), so an allowed host cannot bounce a request
 * to a host that was never checked.
 *
 * OpenAI-compatible TTS (upstream engine): to keep upstream behaviour (rule 2: cloud presets such as OpenAI,
 * OpenRouter, SiliconFlow keep working with no new config) the allowlist applies to it ONLY when the Maya patch is
 * active (remote ASR effectively configured) OR `allowedHosts` is non-empty — see `openAiTtsGuardActive`.
 */
import { BlockList, isIP } from 'node:net'
import { lookup as dnsLookup } from 'node:dns/promises'

export type OutboundCheckReason = 'not_allowed' | 'invalid_url' | 'dns_failed' | 'blocked_address'
export type OutboundCheck = { ok: true; url: URL; address: string } | { ok: false; reason: OutboundCheckReason }

export interface LookupAddress {
  address: string
  family: number
}
/** All addresses of a hostname (test seam; default `dns.promises.lookup(host, { all: true, verbatim: true })`). */
export type LookupAllFn = (hostname: string) => Promise<LookupAddress[]>

export interface CheckOptions {
  lookup?: LookupAllFn
}

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'ws:', 'wss:'])

const defaultLookup: LookupAllFn = async (hostname) => {
  const r = await dnsLookup(hostname, { all: true, verbatim: true })
  return r.map((a) => ({ address: a.address, family: a.family }))
}

function family(ip: string): 'ipv4' | 'ipv6' {
  return isIP(ip) === 6 ? 'ipv6' : 'ipv4'
}

const LOOPBACK = new BlockList()
LOOPBACK.addSubnet('127.0.0.0', 8, 'ipv4')
LOOPBACK.addAddress('::1', 'ipv6')

const ALWAYS_BLOCKED = new BlockList()
ALWAYS_BLOCKED.addSubnet('169.254.0.0', 16, 'ipv4')
ALWAYS_BLOCKED.addSubnet('0.0.0.0', 8, 'ipv4')
ALWAYS_BLOCKED.addAddress('100.100.100.200', 'ipv4')
ALWAYS_BLOCKED.addSubnet('fe80::', 10, 'ipv6')
ALWAYS_BLOCKED.addAddress('::', 'ipv6')
ALWAYS_BLOCKED.addAddress('fd00:ec2::254', 'ipv6')

/** `[::1]` → `::1`, lowercase, no trailing dot; IPv4-mapped IPv6 → the IPv4 address. */
export function normalizeHost(raw: string): string {
  let h = raw.trim().toLowerCase()
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1)
  if (h.endsWith('.') && isIP(h) === 0) h = h.slice(0, -1)
  return unmapIpv4(h)
}

/** `::ffff:a.b.c.d` / `::ffff:7f00:1` → `a.b.c.d`; anything else unchanged. */
function unmapIpv4(ip: string): string {
  if (isIP(ip) !== 6) return ip
  const m = /^(?:::|(?:0{1,4}:){5})ffff:(.+)$/i.exec(ip)
  if (!m) return ip
  const tail = m[1]
  if (isIP(tail) === 4) return tail
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(tail)
  if (!hex) return ip
  const hi = parseInt(hex[1], 16)
  const lo = parseInt(hex[2], 16)
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
}

export function isAlwaysBlocked(ip: string): boolean {
  const a = unmapIpv4(normalizeHost(ip))
  return ALWAYS_BLOCKED.check(a, family(a))
}

export function isLoopback(ip: string): boolean {
  const a = unmapIpv4(normalizeHost(ip))
  return LOOPBACK.check(a, family(a))
}

export interface ParsedAllowlist {
  hosts: Set<string>
  wildcards: string[]
  ips: BlockList
  invalid: string[]
}

const HOSTNAME_RE = /^(?=.{1,253}$)[a-z0-9_](?:[a-z0-9_-]{0,62})(?:\.[a-z0-9_](?:[a-z0-9_-]{0,62}))*$/

/** Parse the `allowedHosts` entries (see the module header for the accepted forms). */
export function parseAllowedHosts(entries: readonly string[] | null | undefined): ParsedAllowlist {
  const out: ParsedAllowlist = { hosts: new Set(), wildcards: [], ips: new BlockList(), invalid: [] }
  for (const raw of entries ?? []) {
    if (typeof raw !== 'string') continue
    const e = raw.trim().toLowerCase()
    if (!e) continue
    const slash = e.indexOf('/')
    if (slash > 0) {
      const ip = normalizeHost(e.slice(0, slash))
      const bits = Number(e.slice(slash + 1))
      const fam = isIP(ip)
      if (fam !== 0 && Number.isInteger(bits) && bits >= 0 && bits <= (fam === 4 ? 32 : 128) && /^\d+$/.test(e.slice(slash + 1))) {
        out.ips.addSubnet(ip, bits, fam === 4 ? 'ipv4' : 'ipv6')
      } else out.invalid.push(raw)
      continue
    }
    const h = normalizeHost(e)
    if (isIP(h) !== 0) {
      out.ips.addAddress(h, family(h))
      continue
    }
    if (h.startsWith('*.')) {
      const suffix = h.slice(2)
      if (HOSTNAME_RE.test(suffix)) out.wildcards.push(suffix)
      else out.invalid.push(raw)
      continue
    }
    if (HOSTNAME_RE.test(h)) out.hosts.add(h)
    else out.invalid.push(raw)
  }
  return out
}

function hostListed(host: string, list: ParsedAllowlist): boolean {
  if (list.hosts.has(host)) return true
  return list.wildcards.some((s) => host.length > s.length + 1 && host.endsWith(`.${s}`))
}

function ipAllowed(ip: string, list: ParsedAllowlist): boolean {
  const a = unmapIpv4(ip)
  return LOOPBACK.check(a, family(a)) || list.ips.check(a, family(a))
}

/**
 * Check one outbound URL against `allowedHosts` (module header: rules 1-6). Never throws.
 * `ok: true` carries the parsed URL and the address the caller must connect to.
 */
export async function checkOutboundUrl(
  url: string,
  allowedHosts: readonly string[],
  opts: CheckOptions = {},
): Promise<{ ok: true; url: URL; address: string } | { ok: false; reason: 'not_allowed' | 'invalid_url' | 'dns_failed' | 'blocked_address' }> {
  let u: URL
  try {
    u = new URL(String(url).trim())
  } catch {
    return { ok: false, reason: 'invalid_url' }
  }
  if (!ALLOWED_PROTOCOLS.has(u.protocol) || u.username || u.password || !u.hostname) return { ok: false, reason: 'invalid_url' }
  const list = parseAllowedHosts(allowedHosts)
  const host = normalizeHost(u.hostname)
  if (isIP(host) !== 0) {
    if (isAlwaysBlocked(host)) return { ok: false, reason: 'blocked_address' }
    return ipAllowed(host, list) ? { ok: true, url: u, address: host } : { ok: false, reason: 'not_allowed' }
  }
  const listed = hostListed(host, list)
  let addrs: LookupAddress[]
  try {
    addrs = await (opts.lookup ?? defaultLookup)(host)
  } catch {
    return { ok: false, reason: 'dns_failed' }
  }
  const valid = (addrs ?? []).map((a) => normalizeHost(String(a?.address ?? ''))).filter((a) => isIP(a) !== 0)
  if (valid.length === 0) return { ok: false, reason: 'dns_failed' }
  for (const a of valid) {
    if (isAlwaysBlocked(a)) return { ok: false, reason: 'blocked_address' }
    if (!listed && !ipAllowed(a, list)) return { ok: false, reason: 'not_allowed' }
  }
  return { ok: true, url: u, address: valid[0] }
}

/** Thrown by guarded calls; `code` is what Settings shows (`host_not_allowed`, or `dns_failed` / `invalid_url`). */
export class OutboundBlockedError extends Error {
  readonly code: 'host_not_allowed' | 'dns_failed' | 'invalid_url'
  readonly reason: OutboundCheckReason
  constructor(reason: OutboundCheckReason, host: string) {
    super(`outbound host refused (${reason}): ${host}`)
    this.name = 'OutboundBlockedError'
    this.reason = reason
    this.code = reason === 'not_allowed' || reason === 'blocked_address' ? 'host_not_allowed' : reason
  }
}

export function isHostNotAllowed(e: unknown): boolean {
  return e instanceof OutboundBlockedError && e.code === 'host_not_allowed'
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return '(invalid url)'
  }
}

// --- pinning: undici Agent with connect.lookup → checked address ---

type AgentCtor = new (opts: { connect: { lookup: (...args: unknown[]) => void } }) => { close(): Promise<void> }

let warnedNoPin = false

function undiciAgentCtor(): AgentCtor | null {
  const d = (globalThis as Record<symbol, unknown>)[Symbol.for('undici.globalDispatcher.1')] as { constructor?: unknown } | undefined
  const C = d?.constructor as (AgentCtor & { name?: string }) | undefined
  return typeof C === 'function' && C.name === 'Agent' ? C : null
}

const agents = new Map<string, { close(): Promise<void> }>()
const AGENT_CACHE_MAX = 16

/**
 * An undici dispatcher that connects `hostname` to `address` only (cached per pair, so keep-alive still works).
 * undefined = pinning unavailable in this runtime (see the module header).
 */
export function pinnedDispatcher(hostname: string, address: string): object | undefined {
  const key = `${normalizeHost(hostname)}\n${address}`
  const hit = agents.get(key)
  if (hit) return hit
  const Agent = undiciAgentCtor()
  if (!Agent) {
    if (!warnedNoPin) {
      warnedNoPin = true
      console.warn('[dsh-voice-mode] allowedHosts: no undici Agent available, outbound connections are checked but not pinned to the checked IP')
    }
    return undefined
  }
  const fam = isIP(address) === 6 ? 6 : 4
  const agent = new Agent({
    connect: {
      lookup: (...args: unknown[]) => {
        const cb = args[args.length - 1] as (err: Error | null, a: unknown, f?: number) => void
        const o = args.length > 2 ? (args[1] as { all?: boolean } | number | undefined) : undefined
        if (o && typeof o === 'object' && o.all) cb(null, [{ address, family: fam }])
        else cb(null, address, fam)
      },
    },
  })
  agents.set(key, agent)
  if (agents.size > AGENT_CACHE_MAX) {
    const oldest = agents.keys().next().value
    if (oldest !== undefined) {
      const a = agents.get(oldest)
      agents.delete(oldest)
      void a?.close().catch(() => undefined)
    }
  }
  return agent
}

/** Close cached pinned agents (plugin dispose / tests). */
export async function closePinnedAgents(): Promise<void> {
  const all = [...agents.values()]
  agents.clear()
  await Promise.all(all.map((a) => a.close().catch(() => undefined)))
}

export interface GuardDeps {
  lookup?: LookupAllFn
  /** Default: the global fetch at call time. */
  fetchImpl?: typeof fetch
}

/** Check, then connect: throws `OutboundBlockedError` before any request when the host is not allowed. */
export async function guardOutbound(url: string, allowedHosts: readonly string[], deps: GuardDeps = {}): Promise<{ url: URL; dispatcher?: object }> {
  const c = await checkOutboundUrl(url, allowedHosts, { lookup: deps.lookup })
  if (!c.ok) throw new OutboundBlockedError(c.reason, hostOf(url))
  return { url: c.url, dispatcher: pinnedDispatcher(c.url.hostname, c.address) }
}

/** `fetch` through the allowlist: checked, pinned, redirects refused. */
export async function guardedFetch(url: string | URL, init: RequestInit, allowedHosts: readonly string[], deps: GuardDeps = {}): Promise<Response> {
  const { dispatcher } = await guardOutbound(String(url), allowedHosts, deps)
  const f = deps.fetchImpl ?? globalThis.fetch
  const next = { ...init, redirect: 'error' as const, ...(dispatcher ? { dispatcher } : {}) }
  return f(url, next as RequestInit)
}

/**
 * A `fetch` replacement for engines that take `fetchImpl`. `active()` is read per call: false = plain global fetch
 * (exact upstream behaviour), true = `guardedFetch` with the current `allowedHosts()`.
 */
export function createAllowlistedFetch(
  allowedHosts: () => readonly string[] | null | undefined,
  active: () => boolean = () => true,
  deps: GuardDeps = {},
): typeof fetch {
  const f = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const plain = deps.fetchImpl ?? globalThis.fetch
    if (!active()) return plain(input, init)
    const url = typeof input === 'string' || input instanceof URL ? String(input) : input.url
    return guardedFetch(url, init ?? {}, allowedHosts() ?? [], deps)
  }
  return f as typeof fetch
}

/**
 * Rule-2 decision for the upstream OpenAI-compatible TTS engine: guarded only when the Maya patch is active
 * (remote ASR effectively configured) or the admin set a non-empty `allowedHosts`.
 */
export function openAiTtsGuardActive(remoteAsrActive: boolean, allowedHosts: readonly string[] | null | undefined): boolean {
  return remoteAsrActive || (Array.isArray(allowedHosts) && allowedHosts.some((h) => typeof h === 'string' && h.trim() !== ''))
}

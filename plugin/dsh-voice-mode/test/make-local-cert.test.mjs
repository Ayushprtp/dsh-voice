/**
 * Maya patch E1: scripts/make-local-cert.sh (local CA + server certificate for HTTPS on phones).
 * Runs the script in a temp dir, then checks with openssl and with a real node:https server + client:
 * SANs, CA chain, name constraints, file modes, CA reuse on re-issue, refusal of public / bad names.
 * Skipped (exit 0) when openssl or bash is missing.
 * Run: node test/make-local-cert.test.mjs (listed in scripts/test-files.txt)
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { X509Certificate } from 'node:crypto'

const has = (cmd) => spawnSync(cmd, ['version'], { encoding: 'utf8' }).status === 0
if (!has('openssl') || spawnSync('bash', ['--version']).status !== 0) {
  console.log('make-local-cert: skipped (openssl or bash not installed)')
  process.exit(0)
}

const script = fileURLToPath(new URL('../scripts/make-local-cert.sh', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'dshvm-cert-'))
const tls = join(dir, 'tls')
const run = (...args) => spawnSync('bash', [script, '--dir', tls, ...args], { encoding: 'utf8' })
let passed = 0
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓ ' + name) }

try {
  const first = run('100.101.102.103', 'mybox.tail1234.ts.net', 'fd7a:115c:a1e0::1')
  await t('creates CA + server cert and prints the dsh tls snippet', () => {
    assert.equal(first.status, 0, first.stderr)
    assert.match(first.stdout, /dsh-host-webserver/)
    assert.match(first.stdout, /host: 100\.101\.102\.103/)
    assert.match(first.stdout, new RegExp(`certFile: ${tls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/server\\.crt`))
    assert.match(first.stdout, /keyFile: .*server\.key/)
    assert.match(first.stdout, /allowLan: true/)
    assert.match(first.stdout, /SHA-256 fingerprint/)
  })

  await t('private keys are 0600, directory 0700, CA cert readable', () => {
    assert.equal(statSync(join(tls, 'ca.key')).mode & 0o777, 0o600)
    assert.equal(statSync(join(tls, 'server.key')).mode & 0o777, 0o600)
    assert.equal(statSync(tls).mode & 0o777, 0o700)
    assert.equal(statSync(join(tls, 'ca.crt')).mode & 0o777, 0o644)
  })

  const caPem = readFileSync(join(tls, 'ca.crt'), 'utf8')
  const chainPem = readFileSync(join(tls, 'server.crt'), 'utf8')
  const leaf = new X509Certificate(chainPem)
  const ca = new X509Certificate(caPem)

  await t('leaf has the requested SANs, serverAuth, not a CA, <= 397 days', () => {
    assert.match(leaf.subjectAltName, /IP Address:100\.101\.102\.103/)
    assert.match(leaf.subjectAltName, /DNS:mybox\.tail1234\.ts\.net/)
    assert.match(leaf.subjectAltName, /IP Address:FD7A:115C:A1E0:0:0:0:0:1/i)
    assert.equal(leaf.ca, false)
    assert.ok(leaf.keyUsage === undefined || leaf.keyUsage.includes('1.3.6.1.5.5.7.3.1'))
    const days = (Date.parse(leaf.validTo) - Date.parse(leaf.validFrom)) / 86400000
    assert.ok(days <= 398, `validity ${days} days`)
  })

  await t('chain: leaf first, CA second; leaf is signed by the CA (openssl verify)', () => {
    assert.equal((chainPem.match(/BEGIN CERTIFICATE/g) ?? []).length, 2)
    assert.ok(leaf.checkIssued(ca))
    assert.ok(leaf.verify(ca.publicKey))
    assert.equal(ca.ca, true)
    const v = spawnSync('openssl', ['verify', '-CAfile', join(tls, 'ca.crt'), join(tls, 'server.crt')], { encoding: 'utf8' })
    assert.equal(v.status, 0, v.stderr)
    const ext = spawnSync('openssl', ['x509', '-in', join(tls, 'ca.crt'), '-noout', '-ext', 'nameConstraints,basicConstraints'], { encoding: 'utf8' })
    assert.match(ext.stdout, /CA:TRUE/)
    assert.match(ext.stdout, /pathlen:0/)
    assert.match(ext.stdout, /Permitted/)
    assert.match(ext.stdout, /DNS:ts\.net/)
  })

  await t('a real HTTPS server with these files is trusted by a client that trusts only ca.crt', async () => {
    const server = https.createServer({ cert: chainPem, key: readFileSync(join(tls, 'server.key')) }, (_req, res) => res.end('ok'))
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    const port = server.address().port
    const get = (servername) => new Promise((resolve, reject) => {
      const req = https.request({ host: '127.0.0.1', port, ca: caPem, servername, path: '/', checkServerIdentity: (_h, cert) => {
        // the phone connects by MagicDNS name; check that name against the presented cert
        const err = (new X509Certificate(cert.raw)).checkHost(servername) ? undefined : new Error('name mismatch')
        return err
      } }, (res) => { let b = ''; res.on('data', (c) => { b += c }); res.on('end', () => resolve(b)) })
      req.on('error', reject)
      req.end()
    })
    try {
      assert.equal(await get('mybox.tail1234.ts.net'), 'ok')
      await assert.rejects(get('other.example.com'), /name mismatch/)
    } finally {
      await new Promise((r) => server.close(r))
    }
  })

  await t('re-issue keeps the CA (phones keep trusting it) and replaces the SANs', () => {
    const again = run('mybox.tail1234.ts.net')
    assert.equal(again.status, 0, again.stderr)
    assert.match(again.stdout, /reusing local CA/)
    assert.equal(readFileSync(join(tls, 'ca.crt'), 'utf8'), caPem)
    const leaf2 = new X509Certificate(readFileSync(join(tls, 'server.crt'), 'utf8'))
    assert.equal(leaf2.subjectAltName, 'DNS:mybox.tail1234.ts.net')
    assert.match(again.stdout, /host: <tailscale-ip>/) // no IP given -> placeholder, never a guess
  })

  await t('public IP is refused by the name-constrained CA; old files stay', () => {
    const before = readFileSync(join(tls, 'server.crt'), 'utf8')
    const bad = run('8.8.8.8')
    assert.equal(bad.status, 4)
    assert.match(bad.stderr, /--no-constraints/)
    assert.equal(readFileSync(join(tls, 'server.crt'), 'utf8'), before)
  })

  await t('bad input: no names, a non-name, days out of range', () => {
    assert.equal(run().status, 2)
    assert.equal(run('bad name').status, 2)
    assert.equal(run('--days', '900', '100.64.0.1').status, 2)
  })

  await t('--new-ca --no-constraints allows other names (opt-in)', () => {
    const r = run('--new-ca', '--no-constraints', 'maya')
    assert.equal(r.status, 0, r.stderr)
    assert.notEqual(readFileSync(join(tls, 'ca.crt'), 'utf8'), caPem)
    const ext = spawnSync('openssl', ['x509', '-in', join(tls, 'ca.crt'), '-noout', '-ext', 'nameConstraints'], { encoding: 'utf8' })
    assert.doesNotMatch(ext.stdout, /Permitted/)
  })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(`make-local-cert: ${passed} cases ok`)

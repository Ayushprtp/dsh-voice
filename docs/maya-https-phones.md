# HTTPS for phones (Maya patch E1)

Browsers allow the microphone only on **HTTPS** or on **localhost**. A phone that opens dsh Web as
`http://<tailscale-ip>:3000/` gets no microphone: Chrome hides `navigator.mediaDevices`, and voice mode
fails with "Microphone needs HTTPS on phones". This page shows how to serve dsh Web over HTTPS on your
Tailscale address with a local certificate authority (CA), and how to make phones trust it.

Placeholders: `<tailscale-ip>` is the host's Tailscale IPv4 address (`tailscale ip -4`), `<magicdns-name>`
is its MagicDNS name (`<machine>.<tailnet>.ts.net`, see `tailscale status --self`). Never commit real values.

## 1. What dsh supports

| Item | Fact |
|---|---|
| Package | `@deepseek-ai/dsh-host-webserver` (the web GUI's HTTP server) |
| Config | `tls: { certFile, keyFile }` in the webserver entry of the profile |
| Versions | TLS exists from the 0.2.1 line (checked: 0.2.1-rc.5, 0.2.2-rc.1, 0.2.2-rc.5, 0.2.3-alpha.4, 0.3.0-rc.3, 0.3.0-rc.4). The 0.1.x and 0.2.0 lines have no `tls` key: use a reverse proxy there (section 6). |
| Files | PEM, read once at start. `certFile` may hold a chain (leaf first). The key must be unencrypted. A bad file stops dsh from starting; it never falls back to HTTP. |
| Address | `host` must be one concrete address. `0.0.0.0` / `::` are refused. Use `<tailscale-ip>`. |
| What it does not do | No HTTP→HTTPS redirect, no HSTS, no certificate renewal. Replacing the files needs a dsh restart. |

The voice plugin does not change any of this: it only shows a warning when the page is plain HTTP on a
non-local address (Settings → Voice Mode, and the voice button's error line). On localhost or HTTPS
nothing new is shown.

## 2. Make the certificate (once per host)

```bash
cd plugin/dsh-voice-mode
bash scripts/make-local-cert.sh <tailscale-ip> <magicdns-name>
```

The script needs only `openssl`. It writes to `~/.config/dsh-voice-mode/tls/` (change with `--dir`):

| File | Mode | Purpose |
|---|---|---|
| `ca.key` | 0600 | Local CA private key. Created once. **Never copy it off the host.** |
| `ca.crt` | 0644 | Local CA certificate. **Install this one on each phone.** |
| `server.key` | 0600 | Server key for dsh. |
| `server.crt` | 0644 | Server certificate (leaf + CA), SANs = the names you gave, valid 397 days. |

Safety limits built into the CA:

- `pathLen:0` (the CA cannot make other CAs) and **name constraints**: it can only issue certificates for
  private IPv4 ranges, the Tailscale range 100.64.0.0/10, private IPv6 (fd00::/8), loopback, and names
  under `ts.net`, `local`, `lan`, `internal`, `home.arpa`, `localhost`. A leaked `ca.key` therefore
  cannot be used to impersonate public websites to your phone. `--new-ca --no-constraints` removes this
  limit (only if you really need a public IP or a one-label name).
- Re-running the script with other names re-issues `server.crt` and **keeps the CA**, so phones do not
  need a new install. Run it again before the 397 days end (set a calendar reminder).

The script prints the dsh snippet, for example:

```yaml
- name: '@deepseek-ai/dsh-host-webserver'
  config:
    host: <tailscale-ip>
    port: 3000
    tls:
      certFile: /home/<user>/.config/dsh-voice-mode/tls/server.crt
      keyFile: /home/<user>/.config/dsh-voice-mode/tls/server.key
```

and in the voice-mode entry `allowLan: true` (without it the phone gets HTTP 403 on `/voice-mode/*`).
Restart dsh. Settings writes stay loopback-only even with `allowLan: true`: change settings on the host.

Note: binding to `<tailscale-ip>` means dsh no longer listens on `127.0.0.1`. On the host itself open
`https://<magicdns-name>:3000/` (the host trusts the CA after step 3 on desktop, or accept the warning).

## 3. Install the CA on the phone

Copy `ca.crt` to the phone (Tailscale Taildrop, USB, or a chat to yourself). Do **not** send `ca.key`.
Check the SHA-256 fingerprint the script printed against what the phone shows.

### Android (Chrome)

1. Settings → Security & privacy → More security settings → Encryption & credentials →
   **Install a certificate** → **CA certificate** (names vary by vendor: "Install from storage",
   "Install certificates from SD card").
2. Accept the warning ("Your network may be monitored"), pick `ca.crt`.
3. Check: Settings → … → Trusted credentials → **User** tab shows "dsh-voice-mode local CA".
4. Fully close Chrome (swipe it away) and open `https://<magicdns-name>:3000/`.

Chrome on Android trusts user-installed CAs for normal sites. Some work profiles (MDM) block user CAs; ask
the device admin.

### iOS / iPadOS (Safari, Chrome)

1. Open `ca.crt` (AirDrop, Files, or mail) → "Profile Downloaded".
2. Settings → General → VPN & Device Management → the profile → **Install**.
3. Settings → General → About → **Certificate Trust Settings** → turn on full trust for
   "dsh-voice-mode local CA". (Without this step Safari still says "Not Private".)
4. Open `https://<magicdns-name>:3000/`.

### Desktop (optional)

Linux: `sudo cp ca.crt /usr/local/share/ca-certificates/dsh-voice-mode.crt && sudo update-ca-certificates`
(Chrome on Linux uses its own NSS store: Settings → Privacy and security → Security → Manage certificates
→ Authorities → Import). macOS: Keychain Access → System → import, then "Always Trust". Windows:
`certmgr.msc` → Trusted Root Certification Authorities → Import.

## 4. Tailscale usage

- The phone needs the Tailscale app, signed in to the same tailnet, VPN on.
- Use the MagicDNS name or the Tailscale IP that you put into the certificate. A name that is not in the
  certificate gives `NET::ERR_CERT_COMMON_NAME_INVALID`.
- Tailscale ACLs must allow the phone to reach the host on port 3000.
- If the phone also needs Maya directly: it does not. All Maya calls (ASR, TTS) are made by the host; the
  phone talks only to dsh.

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| "Microphone needs HTTPS on phones" | Page opened over `http://` | Open the `https://` URL. |
| `NET::ERR_CERT_AUTHORITY_INVALID` | CA not installed / not trusted | Section 3; on iOS also Certificate Trust Settings. Restart the browser. |
| `NET::ERR_CERT_COMMON_NAME_INVALID` | URL name/IP not in the certificate | Re-run the script with that name; restart dsh. |
| `ERR_CERT_DATE_INVALID` | Certificate expired, or phone clock wrong | Re-run the script (CA kept); restart dsh. |
| dsh does not start, log names `tls.certFile` | Wrong path, empty file, key/cert mismatch | Check the paths in the snippet; files must be readable by the dsh user. |
| dsh refuses `host: 0.0.0.0` | Wildcard bind is not supported | Use `<tailscale-ip>`. |
| Page loads, voice says 403 | `allowLan` is false | Set `allowLan: true` in the voice-mode entry. |
| Mic works, then stops when the screen locks | Android/iOS stop web audio capture in the background | Expected. Keep the screen on (voice mode holds a screen wake lock on phones when the Maya patch is active). See `maya-integration.md` (E2). |
| Script says "permitted subtree violation" | Name outside the CA's allowed ranges | Use the Tailscale IP / MagicDNS name, or `--new-ca --no-constraints`. |

## 6. Alternatives

- **`tailscale serve`** (Tailscale HTTPS certificates): `tailscale serve --bg --https=443 http://127.0.0.1:3000`
  gives `https://<magicdns-name>/` with a publicly trusted certificate, so no CA install is needed, and dsh
  stays on `127.0.0.1`. Requires "HTTPS Certificates" enabled in the tailnet admin console. Trade-offs:
  the MagicDNS name is published in public Certificate Transparency logs; the plugin sees requests coming
  from loopback (so `allowLan` is not needed, but every tailnet user that can reach the serve port can use
  voice mode). This is a human decision for the office tailnet.
- **Reverse proxy** (Caddy / nginx with the same `server.crt` / `server.key`) for dsh versions without `tls`.

## 7. Who owns what

| Step | Owner |
|---|---|
| Script, docs, warning in the UI, tests | agent |
| Run the script on the host, edit the dsh profile, restart dsh | human |
| Install the CA on each phone, check the fingerprint | human (phone owner) |
| Decide `tailscale serve` vs local CA for the office | human |

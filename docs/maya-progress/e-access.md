# Progress: agent e-access (Stage E: E1, E2, E5, E3)

## E1 — HTTPS for phones

- **Changed:**
  - new script `scripts/make-local-cert.sh`
  - `src/mobile.ts` (new): the secure-context check
  - `src/maya-access-form.tsx` (new): the Settings banner
  - one-line hooks in the settings form (banner) and in the client (error text); strings zh/en
  - docs: `docs/maya-https-phones.md`, README en/zh, CHANGELOG, integration doc §8.1
- **Host API:** dsh-host-webserver `tls: { certFile, keyFile }` exists in 0.2.1-rc.5 and later (checked the
  installed 0.2.1-rc.5, 0.2.2-rc.1/rc.5, 0.2.3-alpha.4, 0.3.0-rc.3/rc.4); not in 0.1.x / 0.2.0 (gap documented:
  use a reverse proxy there). `host` must be a concrete address (no `0.0.0.0`).
- **Tests:**
  - `test/make-local-cert.test.mjs`: SANs, chain, name constraints, file modes, a real HTTPS handshake that trusts only
    the CA file, CA reuse, refusal of a public IP (9 cases)
  - `test/maya-https.test.mjs`: warning condition, real MicButton error text, Settings banner (5 cases)
- **Open risks:** the CA name constraints are honoured by Chrome/Android/iOS per RFC 5280, but not yet checked on a
  real phone. A user-installed CA can be blocked by MDM work profiles.
- **Needs a human:** run the script on the host, edit the dsh profile, install `ca.crt` on each phone, try Android
  Chrome over Tailscale; decide local CA vs `tailscale serve` for the office.

#!/usr/bin/env bash
# Maya patch E1: local CA + HTTPS server certificate for dsh Web on phones (Tailscale / LAN).
#
# Browsers block the microphone on plain HTTP unless the page is on localhost. dsh-host-webserver
# (0.2.1 and later) can serve HTTPS with `tls: { certFile, keyFile }`. This script makes:
#   <dir>/ca.key      local CA private key (0600, created once, never leaves this machine)
#   <dir>/ca.crt      local CA certificate  -> install this file on the phone (CA certificate)
#   <dir>/server.key  server private key (0600)
#   <dir>/server.crt  server certificate (leaf first, then the CA) with the given IPs / DNS names
# and prints the dsh config snippet. Only openssl is needed.
#
# Usage: scripts/make-local-cert.sh [--dir DIR] [--days N] [--port N] [--new-ca] [--no-constraints] <ip-or-name>...
#   e.g. scripts/make-local-cert.sh <tailscale-ip> <magicdns-name>
# Run it again with other names to re-issue the server certificate; the CA is kept (phones keep trusting it).
# The CA is name-constrained to private / Tailscale addresses and *.ts.net, *.local, *.lan, *.internal,
# *.home.arpa, localhost, so even a leaked ca.key cannot impersonate public sites. --no-constraints (with
# --new-ca) drops that limit, e.g. for a public IP or a one-label name; avoid it if you can.
set -euo pipefail

DIR="${XDG_CONFIG_HOME:-$HOME/.config}/dsh-voice-mode/tls"
DAYS=397          # Apple and Chrome reject leaf certificates valid for longer than 398 days
CA_DAYS=3650
PORT=3000
NEW_CA=0
CONSTRAIN=1
SANS=()

usage() {
  sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dir) DIR="${2:?--dir needs a value}"; shift 2 ;;
    --days) DAYS="${2:?--days needs a value}"; shift 2 ;;
    --port) PORT="${2:?--port needs a value}"; shift 2 ;;
    --new-ca) NEW_CA=1; shift ;;
    --no-constraints) CONSTRAIN=0; shift ;;
    -h|--help) usage; exit 0 ;;
    --) shift; while [ $# -gt 0 ]; do SANS+=("$1"); shift; done ;;
    -*) echo "unknown option: $1" >&2; usage >&2; exit 2 ;;
    *) SANS+=("$1"); shift ;;
  esac
done

command -v openssl >/dev/null 2>&1 || { echo "openssl not found; install it (apt install openssl)" >&2; exit 3; }
[ ${#SANS[@]} -gt 0 ] || { echo "give at least one IP address or DNS name (e.g. your Tailscale IP and MagicDNS name)" >&2; usage >&2; exit 2; }
case "$DAYS" in ''|*[!0-9]*) echo "--days must be a number" >&2; exit 2 ;; esac
[ "$DAYS" -ge 1 ] && [ "$DAYS" -le 397 ] || { echo "--days must be 1..397 (phones reject longer server certificates)" >&2; exit 2; }

is_ipv4() { [[ "$1" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; }
is_ipv6() { [[ "$1" == *:* ]] && [[ "$1" =~ ^[0-9A-Fa-f:.]+$ ]]; }
is_dns() { [[ "$1" =~ ^[A-Za-z0-9*]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]; }

SAN_LIST=""
FIRST_IP=""
for s in "${SANS[@]}"; do
  s="${s#[}"; s="${s%]}"
  if is_ipv4 "$s" || is_ipv6 "$s"; then
    SAN_LIST="${SAN_LIST:+$SAN_LIST,}IP:$s"
    [ -n "$FIRST_IP" ] || FIRST_IP="$s"
  elif is_dns "$s"; then
    SAN_LIST="${SAN_LIST:+$SAN_LIST,}DNS:$s"
  else
    echo "not an IP address or DNS name: $s" >&2; exit 2
  fi
done

umask 077
mkdir -p "$DIR"
chmod 700 "$DIR"

CA_KEY="$DIR/ca.key"; CA_CRT="$DIR/ca.crt"
SRV_KEY="$DIR/server.key"; SRV_CRT="$DIR/server.crt"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [ "$NEW_CA" = 1 ] || [ ! -s "$CA_KEY" ] || [ ! -s "$CA_CRT" ]; then
  if [ -s "$CA_CRT" ] && [ "$NEW_CA" = 1 ]; then
    echo "note: replacing the local CA; phones must install the new ca.crt again" >&2
  fi
  HOSTNAME_SHORT="$(hostname 2>/dev/null | cut -d. -f1 || echo host)"
  cat > "$WORK/ca.cnf" <<EOF
[req]
distinguished_name = dn
prompt = no
x509_extensions = v3_ca
[dn]
CN = dsh-voice-mode local CA ($HOSTNAME_SHORT)
O = dsh-voice-mode (local, not public)
[v3_ca]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
EOF
  if [ "$CONSTRAIN" = 1 ]; then
    # RFC 5280 name constraints: private IPv4, Tailscale CGNAT + ULA IPv6, loopback, private DNS suffixes.
    echo "nameConstraints = critical, permitted;IP:10.0.0.0/255.0.0.0, permitted;IP:172.16.0.0/255.240.0.0, permitted;IP:192.168.0.0/255.255.0.0, permitted;IP:100.64.0.0/255.192.0.0, permitted;IP:127.0.0.0/255.0.0.0, permitted;IP:fd00:0:0:0:0:0:0:0/ff00:0:0:0:0:0:0:0, permitted;IP:0:0:0:0:0:0:0:1/ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff, permitted;DNS:ts.net, permitted;DNS:local, permitted;DNS:lan, permitted;DNS:internal, permitted;DNS:home.arpa, permitted;DNS:localhost" >> "$WORK/ca.cnf"
  fi
  openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$CA_KEY" 2>/dev/null
  chmod 600 "$CA_KEY"
  openssl req -x509 -new -key "$CA_KEY" -sha256 -days "$CA_DAYS" -config "$WORK/ca.cnf" -out "$CA_CRT"
  chmod 644 "$CA_CRT"
  echo "created local CA: $CA_CRT"
else
  echo "reusing local CA: $CA_CRT"
fi

CN="${SANS[0]#[}"; CN="${CN%]}"
cat > "$WORK/srv.cnf" <<EOF
[req]
distinguished_name = dn
prompt = no
[dn]
CN = $CN
[v3_srv]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = $SAN_LIST
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
EOF
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$WORK/server.key" 2>/dev/null
openssl req -new -key "$WORK/server.key" -config "$WORK/srv.cnf" -out "$WORK/server.csr"
openssl x509 -req -in "$WORK/server.csr" -CA "$CA_CRT" -CAkey "$CA_KEY" -CAcreateserial -CAserial "$WORK/ca.srl" \
  -days "$DAYS" -sha256 -extfile "$WORK/srv.cnf" -extensions v3_srv -out "$WORK/leaf.crt" 2>/dev/null
if ! openssl verify -CAfile "$CA_CRT" "$WORK/leaf.crt" >/dev/null 2>"$WORK/verify.err"; then
  cat "$WORK/verify.err" >&2
  echo "the server certificate does not verify against the CA. A name outside the CA's private ranges" >&2
  echo "(see --help) needs a Tailscale IP / MagicDNS name instead, or --new-ca --no-constraints." >&2
  exit 4
fi
cat "$WORK/leaf.crt" "$CA_CRT" > "$WORK/server.crt"
install -m 600 "$WORK/server.key" "$SRV_KEY"
install -m 644 "$WORK/server.crt" "$SRV_CRT"

FPR="$(openssl x509 -in "$CA_CRT" -noout -fingerprint -sha256 | cut -d= -f2)"
LISTEN="${FIRST_IP:-<tailscale-ip>}"
cat <<EOF

server certificate: $SRV_CRT  (SAN: $SAN_LIST, valid $DAYS days)
server key:         $SRV_KEY  (0600)

1) dsh config (webserver entry of your profile; host must be one concrete address, not 0.0.0.0):

- name: '@deepseek-ai/dsh-host-webserver'
  config:
    host: $LISTEN
    port: $PORT
    tls:
      certFile: $SRV_CRT
      keyFile: $SRV_KEY

   and in the voice-mode entry: allowLan: true   (lets the phone open /voice-mode/* routes)

2) install on each phone, as a CA certificate (see docs/maya-https-phones.md):
   $CA_CRT
   SHA-256 fingerprint (check it on the phone): $FPR

3) restart dsh, then open https://${SANS[0]}:$PORT/ on the phone.
Keep $CA_KEY private: anyone with it can impersonate local sites (any site with --no-constraints) to phones that trust this CA.
EOF

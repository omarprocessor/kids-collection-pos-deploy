#!/bin/bash
# Generate localhost TLS cert (SAN) and trust it system-wide for HTTPS POS → OPS.
set -euo pipefail

CERT_DIR="${1:-/var/lib/ops-device-service/certs}"
SERVICE_USER="${2:-ops-device}"

mkdir -p "$CERT_DIR"
CRT="$CERT_DIR/localhost.crt"
KEY="$CERT_DIR/localhost.key"

if [ ! -f "$CRT" ] || [ ! -f "$KEY" ]; then
  echo "Generating TLS certificate for https://127.0.0.1:9103 ..."
  OPENSSL_CFG="$(mktemp)"
  cat > "$OPENSSL_CFG" << 'EOF'
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no

[req_distinguished_name]
CN = localhost

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
EOF
  openssl req -x509 -newkey rsa:2048 -nodes \
    -keyout "$KEY" \
    -out "$CRT" \
    -days 3650 \
    -config "$OPENSSL_CFG" \
    -extensions v3_req
  rm -f "$OPENSSL_CFG"
fi

chmod 640 "$KEY"
chmod 644 "$CRT"
if id "$SERVICE_USER" &>/dev/null; then
  chown -R "$SERVICE_USER:$SERVICE_USER" "$CERT_DIR"
fi

# Linux system trust — Chrome/Firefox pick this up on most distros.
if command -v update-ca-certificates >/dev/null 2>&1; then
  install -m 0644 "$CRT" /usr/local/share/ca-certificates/ops-device-service.crt
  update-ca-certificates >/dev/null 2>&1 || true
  echo "Trusted OPS TLS certificate in system CA store."
fi

echo "TLS ready: $CRT"

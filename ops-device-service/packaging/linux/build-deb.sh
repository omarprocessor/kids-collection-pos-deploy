#!/bin/bash
# Build .deb with systemd auto-start for OPS Device Service.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
VERSION="$(python3 -c "import sys; sys.path.insert(0, '$ROOT'); from ops_device_service.version import __version__; print(__version__)")"
PKG="ops-device-service_${VERSION}_all"
STAGING="/tmp/${PKG}"
DEBIAN="$STAGING/DEBIAN"

rm -rf "$STAGING"
mkdir -p "$DEBIAN" "$STAGING/opt/ops-device-service" "$STAGING/var/lib/ops-device-service"
mkdir -p "$STAGING/etc/systemd/system" "$STAGING/etc/udev/rules.d" "$STAGING/usr/bin"
mkdir -p "$STAGING/opt/ops-device-service/packaging/scripts"

cp -a "$ROOT/ops_device_service" "$STAGING/opt/ops-device-service/"
cp "$ROOT/requirements.txt" "$STAGING/opt/ops-device-service/"
cp -a "$SCRIPT_DIR/../scripts/." "$STAGING/opt/ops-device-service/packaging/scripts/"
cp "$SCRIPT_DIR/ops-device-service.service" "$STAGING/etc/systemd/system/"
cp "$SCRIPT_DIR/99-ops-device-printers.rules" "$STAGING/etc/udev/rules.d/"

cat > "$STAGING/usr/bin/ops-device-service" << 'LAUNCHER'
#!/bin/sh
export PYTHONPATH="/opt/ops-device-service${PYTHONPATH:+:$PYTHONPATH}"
export OPS_DEVICE_SERVICE_CONFIG="/var/lib/ops-device-service"
export OPS_DEVICE_SERVICE_HOST="127.0.0.1"
export OPS_DEVICE_SERVICE_PORT="9102"
export OPS_DEVICE_SERVICE_TLS_PORT="9103"
exec /usr/bin/python3 -m ops_device_service "$@"
LAUNCHER
chmod +x "$STAGING/usr/bin/ops-device-service"

cat > "$STAGING/opt/ops-device-service/README.txt" << 'README'
OPS Device Service — manage with systemctl:
  sudo systemctl start|stop|restart|status ops-device-service
  journalctl -u ops-device-service -f
README

cat > "$DEBIAN/control" << EOF
Package: ops-device-service
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: all
Depends: python3, python3-pip, openssl, curl, ca-certificates
Maintainer: OPS <ops@localhost>
Description: OPS Device Service for POS printers and peripherals
 Local HTTPS API on port 9103. Installed as a systemd service with boot auto-start.
EOF

cat > "$DEBIAN/postinst" << 'POSTINST'
#!/bin/sh
set -e
SERVICE_USER="ops-device"
CERT_DIR="/var/lib/ops-device-service/certs"
SCRIPTS="/opt/ops-device-service/packaging/scripts"

if ! id "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
fi
usermod -aG plugdev "$SERVICE_USER" 2>/dev/null || true
mkdir -p /var/lib/ops-device-service "$CERT_DIR"
chown -R "$SERVICE_USER:$SERVICE_USER" /var/lib/ops-device-service
chmod 750 /var/lib/ops-device-service

pip3 install -q -r /opt/ops-device-service/requirements.txt 2>/dev/null || true
bash "$SCRIPTS/setup-tls.sh" "$CERT_DIR" "$SERVICE_USER"
udevadm control --reload-rules 2>/dev/null || true
udevadm trigger --subsystem-match=usb 2>/dev/null || true
systemctl daemon-reload
systemctl enable ops-device-service
systemctl restart ops-device-service || systemctl start ops-device-service
bash "$SCRIPTS/verify-ops.sh"
echo "OPS Device Service ready — HTTPS https://127.0.0.1:9103 (auto-starts on boot)."
POSTINST
chmod +x "$DEBIAN/postinst"

cat > "$DEBIAN/prerm" << 'PRERM'
#!/bin/sh
set -e
systemctl stop ops-device-service 2>/dev/null || true
systemctl disable ops-device-service 2>/dev/null || true
PRERM
chmod +x "$DEBIAN/prerm"

OUT_DIR="${1:-$ROOT/../dist/ops-installers}"
mkdir -p "$OUT_DIR"
dpkg-deb --build "$STAGING" "$OUT_DIR/${PKG}.deb"
echo "Built $OUT_DIR/${PKG}.deb"

#!/bin/bash
# Install OPS Device Service as a systemd unit with boot auto-start.
# Usage: sudo ./install.sh [path-to-ops-device-service-source]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACKAGING_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SRC="${1:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
INSTALL_ROOT="/opt/ops-device-service"
DATA_DIR="/var/lib/ops-device-service"
CERT_DIR="$DATA_DIR/certs"
SERVICE_USER="ops-device"
UNIT_NAME="ops-device-service"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo $0"
  exit 1
fi

echo "Installing OPS Device Service to $INSTALL_ROOT ..."

if ! id "$SERVICE_USER" &>/dev/null; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "$SERVICE_USER"
  echo "Created system user: $SERVICE_USER"
fi
usermod -aG plugdev "$SERVICE_USER" 2>/dev/null || true

mkdir -p "$INSTALL_ROOT" "$DATA_DIR" "$CERT_DIR"
cp -a "$SRC/ops_device_service" "$INSTALL_ROOT/"
cp "$SRC/requirements.txt" "$INSTALL_ROOT/"
cp -a "$PACKAGING_DIR/scripts" "$INSTALL_ROOT/packaging/"
chown -R "$SERVICE_USER:$SERVICE_USER" "$DATA_DIR"
chmod 750 "$DATA_DIR"

python3 -m pip install -q -r "$INSTALL_ROOT/requirements.txt" 2>/dev/null || \
  pip3 install -q -r "$INSTALL_ROOT/requirements.txt"

# TLS for https://127.0.0.1:9103 + system trust (required for hosted HTTPS POS)
bash "$INSTALL_ROOT/packaging/scripts/setup-tls.sh" "$CERT_DIR" "$SERVICE_USER"

cat > /usr/bin/ops-device-service << LAUNCHER
#!/bin/sh
export PYTHONPATH="/opt/ops-device-service\${PYTHONPATH:+:\$PYTHONPATH}"
export OPS_DEVICE_SERVICE_CONFIG="/var/lib/ops-device-service"
export OPS_DEVICE_SERVICE_HOST="127.0.0.1"
export OPS_DEVICE_SERVICE_PORT="9102"
export OPS_DEVICE_SERVICE_TLS_PORT="9103"
exec /usr/bin/python3 -m ops_device_service "\$@"
LAUNCHER
chmod +x /usr/bin/ops-device-service

install -m 0644 "$SCRIPT_DIR/99-ops-device-printers.rules" \
  /etc/udev/rules.d/99-ops-device-printers.rules
udevadm control --reload-rules 2>/dev/null || true
udevadm trigger --subsystem-match=usb 2>/dev/null || true

install -m 0644 "$SCRIPT_DIR/ops-device-service.service" \
  /etc/systemd/system/ops-device-service.service

cat > "$INSTALL_ROOT/README.txt" << 'README'
OPS Device Service
==================
HTTPS local device API on port 9103 (printers, peripherals).

Manage:
  sudo systemctl start ops-device-service
  sudo systemctl stop ops-device-service
  sudo systemctl restart ops-device-service
  sudo systemctl status ops-device-service

Boot auto-start (enabled by install):
  sudo systemctl enable ops-device-service

Logs:
  journalctl -u ops-device-service -f

Health:
  curl -k https://127.0.0.1:9103/api/v1/health
README

systemctl daemon-reload
systemctl enable "$UNIT_NAME"
systemctl restart "$UNIT_NAME"

bash "$INSTALL_ROOT/packaging/scripts/verify-ops.sh"

echo ""
echo "OPS Device Service installed and verified (HTTP :9102 + HTTPS :9103)."
echo "  Status:  systemctl status $UNIT_NAME"
echo "  Logs:    journalctl -u $UNIT_NAME -f"

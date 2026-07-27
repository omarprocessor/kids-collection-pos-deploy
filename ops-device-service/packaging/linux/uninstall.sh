#!/bin/bash
# Remove OPS Device Service systemd unit and installed files.
set -euo pipefail

UNIT_NAME="ops-device-service"
INSTALL_ROOT="/opt/ops-device-service"
DATA_DIR="/var/lib/ops-device-service"
SERVICE_USER="ops-device"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo $0"
  exit 1
fi

echo "Stopping and disabling $UNIT_NAME ..."
systemctl stop "$UNIT_NAME" 2>/dev/null || true
systemctl disable "$UNIT_NAME" 2>/dev/null || true

rm -f /etc/systemd/system/ops-device-service.service
rm -f /usr/bin/ops-device-service
rm -f /etc/udev/rules.d/99-ops-device-printers.rules
udevadm control --reload-rules 2>/dev/null || true

systemctl daemon-reload
systemctl reset-failed 2>/dev/null || true

rm -rf "$INSTALL_ROOT"

read -r -p "Remove data directory $DATA_DIR? [y/N] " ans
if [ "$ans" = "y" ] || [ "$ans" = "Y" ]; then
  rm -rf "$DATA_DIR"
fi

read -r -p "Remove system user $SERVICE_USER? [y/N] " ans
if [ "$ans" = "y" ] || [ "$ans" = "Y" ]; then
  userdel "$SERVICE_USER" 2>/dev/null || true
fi

echo "OPS Device Service uninstalled."

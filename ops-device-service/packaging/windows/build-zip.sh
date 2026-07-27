#!/bin/bash
# Build portable Windows zip for OPS Device Service.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
VERSION="$(python3 -c "import sys; sys.path.insert(0, '$ROOT'); from ops_device_service.version import __version__; print(__version__)")"
OUT_DIR="${1:-$ROOT/../dist/ops-installers}"
STAGE="/tmp/ops-device-service-${VERSION}-windows"
WIN="$SCRIPT_DIR"

rm -rf "$STAGE"
mkdir -p "$STAGE"
cp -a "$ROOT/ops_device_service" "$STAGE/"
cp "$ROOT/requirements.txt" "$STAGE/"
mkdir -p "$STAGE/packaging"
cp -a "$SCRIPT_DIR/../scripts" "$STAGE/packaging/scripts"
cp "$WIN/install.ps1" "$WIN/install.bat" "$WIN/uninstall.ps1" "$WIN/uninstall.bat" "$STAGE/"
cp "$WIN/post-install.ps1" "$WIN/run-service.cmd" "$WIN/start-ops.bat" "$STAGE/"
cp "$WIN/launch-ops-hidden.vbs" "$STAGE/"
cp "$WIN/install-service.ps1" "$WIN/uninstall-service.ps1" "$STAGE/"
cp "$WIN/repair-service.ps1" "$WIN/repair-service.bat" "$STAGE/"
cp "$WIN/stop-legacy-ops.ps1" "$STAGE/"
cp "$WIN/python-bootstrap.ps1" "$STAGE/"
cp "$WIN/register-autostart.ps1" "$STAGE/"

# WinSW service wrapper (preferred over pythonservice.exe)
# x64 WinSW can launch 32-bit Python; skip shipping both to keep installer smaller.
if [[ -f "$WIN/vendor/WinSW-x64.exe" ]]; then
  cp "$WIN/vendor/WinSW-x64.exe" "$STAGE/"
elif [[ -f "$WIN/vendor/WinSW-x86.exe" ]]; then
  cp "$WIN/vendor/WinSW-x86.exe" "$STAGE/WinSW-x64.exe"
  echo "NOTE: using WinSW-x86.exe renamed for packaging"
else
  echo "ERROR: WinSW binaries missing under packaging/windows/vendor/" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
(cd "$STAGE" && zip -rq "$OUT_DIR/ops-device-service-${VERSION}-windows.zip" .)
echo "Built $OUT_DIR/ops-device-service-${VERSION}-windows.zip"

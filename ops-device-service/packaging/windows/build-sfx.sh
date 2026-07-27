#!/usr/bin/env bash
# Build a Windows self-extracting setup.exe (7-Zip SFX) on Linux.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="${1:-$ROOT/../../dist/ops-installers}"
VENDOR_DIR="$SCRIPT_DIR/vendor"
SFX_MODULE="$VENDOR_DIR/7zSD.sfx"
EXTRA_ARCHIVE="$VENDOR_DIR/7z-extra.7z"
EXTRA_URL="${OPS_7Z_EXTRA_URL:-https://www.7-zip.org/a/7z2409-extra.7z}"

VERSION="$(python3 -c "import sys; sys.path.insert(0, '$ROOT'); from ops_device_service.version import __version__; print(__version__)")"
EXE_NAME="ops-device-service-${VERSION}-setup.exe"
STAGE="$(mktemp -d)"
ARCHIVE="$STAGE/payload.7z"

mkdir -p "$OUT_DIR" "$VENDOR_DIR" "$STAGE/packaging/scripts"

if [[ ! -f "$SFX_MODULE" ]]; then
  echo "Downloading 7-Zip Windows SFX module..."
  curl -fsSL "$EXTRA_URL" -o "$EXTRA_ARCHIVE"
  7z x -o"$VENDOR_DIR" -y "$EXTRA_ARCHIVE" 7zSD.sfx >/dev/null
  rm -f "$EXTRA_ARCHIVE"
fi

if ! file "$SFX_MODULE" | grep -q 'PE32'; then
  echo "ERROR: $SFX_MODULE is not a Windows PE SFX module." >&2
  exit 1
fi

echo "Staging OPS Device Service v$VERSION ..."
rsync -a \
  --exclude '__pycache__' \
  --exclude '*.pyc' \
  "$ROOT/ops_device_service" \
  "$ROOT/requirements.txt" \
  "$STAGE/"

cp -a "$SCRIPT_DIR/../scripts/." "$STAGE/packaging/scripts/"

cp "$SCRIPT_DIR/stop-legacy-ops.ps1" \
   "$SCRIPT_DIR/python-bootstrap.ps1" \
   "$SCRIPT_DIR/install-service.ps1" \
   "$SCRIPT_DIR/register-autostart.ps1" \
   "$SCRIPT_DIR/uninstall-service.ps1" \
   "$SCRIPT_DIR/repair-service.ps1" \
   "$SCRIPT_DIR/repair-service.bat" \
   "$SCRIPT_DIR/run-service.cmd" \
   "$SCRIPT_DIR/install.bat" \
   "$SCRIPT_DIR/install.ps1" \
   "$SCRIPT_DIR/post-install.ps1" \
   "$SCRIPT_DIR/uninstall.bat" \
   "$SCRIPT_DIR/uninstall.ps1" \
   "$SCRIPT_DIR/start-ops.bat" \
   "$STAGE/"

# WinSW service wrapper (x64 host can launch 32-bit Python)
if [[ -f "$SCRIPT_DIR/vendor/WinSW-x64.exe" ]]; then
  cp "$SCRIPT_DIR/vendor/WinSW-x64.exe" "$STAGE/"
elif [[ -f "$SCRIPT_DIR/vendor/WinSW-x86.exe" ]]; then
  cp "$SCRIPT_DIR/vendor/WinSW-x86.exe" "$STAGE/"
else
  echo "ERROR: WinSW binaries missing under packaging/windows/vendor/" >&2
  exit 1
fi

cat > "$STAGE/sfx-config.txt" <<'EOF'
;!@Install@!UTF-8!
Title="OPS Device Service"
BeginPrompt="Install OPS Device Service for Kids Collection POS?\n\nRequires Python 3 (Add to PATH).\nhttps://www.python.org/downloads/"
RunProgram="install.bat"
;!@InstallEnd@!
EOF

(
  cd "$STAGE"
  7z a -t7z -mx=9 "$ARCHIVE" . >/dev/null
)

cat "$SFX_MODULE" "$STAGE/sfx-config.txt" "$ARCHIVE" > "$OUT_DIR/$EXE_NAME"
rm -rf "$STAGE"

BYTES=$(wc -c < "$OUT_DIR/$EXE_NAME")
if [[ "$BYTES" -lt 50000 ]]; then
  echo "ERROR: setup.exe too small ($BYTES bytes) — build failed." >&2
  exit 1
fi

echo "Built $OUT_DIR/$EXE_NAME ($BYTES bytes)"

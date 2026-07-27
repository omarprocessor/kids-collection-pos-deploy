#!/bin/bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT="$REPO/dist/ops-installers"
mkdir -p "$OUT" "$REPO/client/public/ops-installers"

echo "Building Linux .deb..."
bash "$SCRIPT_DIR/linux/build-deb.sh" "$OUT"

if [ "$(uname -s)" = "Linux" ]; then
  echo "Building Windows zip..."
  bash "$SCRIPT_DIR/windows/build-zip.sh" "$OUT" || echo "Windows zip skipped (see errors above)"
  echo "Building Windows setup.exe (SFX)..."
  bash "$SCRIPT_DIR/windows/build-sfx.sh" "$OUT" || echo "Windows setup.exe skipped (see errors above)"
fi

bash "$SCRIPT_DIR/write-manifest.sh" "$OUT"

echo "Running Windows installer tests..."
bash "$SCRIPT_DIR/test-windows-installers.sh" "$OUT"

cp -f "$OUT"/* "$REPO/client/public/ops-installers/" 2>/dev/null || true
echo "Installers in $OUT and client/public/ops-installers/"

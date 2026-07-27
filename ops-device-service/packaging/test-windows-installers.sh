#!/usr/bin/env bash
# Strict pre-deploy checks for Windows OPS installers.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
WIN="$ROOT/packaging/windows"
OUT="${1:-$ROOT/../../dist/ops-installers}"
VERSION="$(PYTHONPATH="$ROOT" python3 -c "from ops_device_service.version import __version__; print(__version__)")"
ZIP="$OUT/ops-device-service-${VERSION}-windows.zip"
SFX="$OUT/ops-device-service-${VERSION}-setup.exe"
STAGE="$(mktemp -d)"
FAIL=0

pass() { echo "  OK  $*"; }
fail() { echo "  FAIL $*"; FAIL=1; }

source_path() {
  case "$1" in
    ops_device_service/*|requirements.txt) echo "$ROOT/$1" ;;
    packaging/*) echo "$ROOT/$1" ;;
    WinSW-*.exe) echo "$WIN/vendor/$1" ;;
    *) echo "$WIN/$1" ;;
  esac
}

echo "==> OPS Windows installer tests (v${VERSION})"

REQUIRED=(
  post-install.ps1
  python-bootstrap.ps1
  install.ps1
  install.bat
  install-service.ps1
  stop-legacy-ops.ps1
  repair-service.ps1
  repair-service.bat
  register-autostart.ps1
  uninstall.ps1
  uninstall.bat
  requirements.txt
  ops_device_service/__main__.py
  ops_device_service/version.py
  packaging/scripts/setup-tls.ps1
  WinSW-x64.exe
)

echo "-- Source script checks"
for file in "${REQUIRED[@]}"; do
  src="$(source_path "$file")"
  if [[ -f "$src" ]]; then
    pass "source present: $file"
  else
    fail "missing source: $file ($src)"
  fi
done

echo "-- Anti-pattern checks"
echo "-- PowerShell encoding checks"
python3 - "$WIN" "$ROOT/packaging/scripts/setup-tls.ps1" <<'PY' || FAIL=1
import pathlib
import sys

fail = 0
paths = list(pathlib.Path(sys.argv[1]).glob('*.ps1'))
paths.append(pathlib.Path(sys.argv[2]))
for path in paths:
    if not path.is_file():
        continue
    raw = path.read_bytes()
    text = raw.decode('utf-8-sig')
    if '\u2014' in text or '\u2013' in text:
        print(f'  FAIL em/en dash in {path.name} (breaks Windows PowerShell 5.1)')
        fail = 1
    elif not raw.startswith(b'\xef\xbb\xbf'):
        print(f'  FAIL missing UTF-8 BOM: {path.name}')
        fail = 1
    else:
        print(f'  OK  {path.name} ASCII-safe + UTF-8 BOM')
sys.exit(fail)
PY

if grep -q 'InstallRoot "%~dp0"' "$WIN"/*.bat 2>/dev/null; then
  fail 'batch file passes InstallRoot "%~dp0" (trailing backslash breaks quoting)'
else
  pass 'batch files avoid InstallRoot "%~dp0"'
fi

if grep -q '& @bootstrap' "$WIN"/*.ps1 2>/dev/null; then
  fail 'PowerShell uses invalid "& @bootstrap" invocation'
else
  pass 'no invalid "& @bootstrap" invocation'
fi

if ! grep -q 'cd /d "%~dp0"' "$WIN/install.bat"; then
  fail 'install.bat must cd to script directory first'
else
  pass 'install.bat cds to script directory'
fi

if ! grep -q 'Find-OpsBootstrapPython' "$WIN/python-bootstrap.ps1"; then
  fail 'python-bootstrap.ps1 missing Find-OpsBootstrapPython'
else
  pass 'python-bootstrap.ps1 helper present'
fi

if ! grep -q "__version__ = '${VERSION}'" "$ROOT/ops_device_service/version.py"; then
  fail "version.py is not ${VERSION}"
else
  pass "version.py is ${VERSION}"
fi

echo "-- Windows service class checks"
python3 - "$ROOT/ops_device_service/windows_service.py" <<'PY' || FAIL=1
import ast
import pathlib
import sys

src = pathlib.Path(sys.argv[1])
text = src.read_text(encoding='utf-8')
tree = ast.parse(text)
parents = {child: parent for parent in ast.walk(tree) for child in ast.iter_child_nodes(parent)}
found = False
nested_bad = False
for node in ast.walk(tree):
    if not (isinstance(node, ast.ClassDef) and node.name == 'OpsDeviceService'):
        continue
    found = True
    cur = node
    while cur in parents:
        cur = parents[cur]
        if isinstance(cur, (ast.FunctionDef, ast.AsyncFunctionDef)):
            nested_bad = True
            break
if nested_bad or 'def _service_class' in text:
    print('  FAIL OpsDeviceService nested inside a function (breaks pywin32 pickle)')
    sys.exit(1)
if not found:
    print('  FAIL OpsDeviceService class missing')
    sys.exit(1)
print('  OK  OpsDeviceService is module-level (pickle-safe)')
PY

if ! grep -q 'Publish-OpsToProgramFiles' "$WIN/post-install.ps1"; then
  fail 'post-install.ps1 must publish to Program Files (SFX temp is not service-safe)'
else
  pass 'post-install.ps1 publishes to Program Files'
fi

if ! grep -q 'WinSW' "$WIN/install-service.ps1"; then
  fail 'install-service.ps1 must use WinSW (pythonservice.exe hits SCM 1053)'
else
  pass 'install-service.ps1 uses WinSW service host'
fi

echo "-- Zip archive checks"
if [[ ! -f "$ZIP" ]]; then
  fail "zip missing: $ZIP"
else
  pass "zip exists: $(basename "$ZIP")"
  list_zip="$(mktemp)"
  unzip -l "$ZIP" > "$list_zip"
  for file in "${REQUIRED[@]}"; do
    if grep -Fq "$file" "$list_zip"; then
      pass "zip contains $file"
    else
      fail "zip missing $file"
    fi
  done
  rm -f "$list_zip"
fi

echo "-- SFX archive checks"
if [[ ! -f "$SFX" ]]; then
  fail "setup.exe missing: $SFX"
else
  bytes=$(wc -c < "$SFX")
  if [[ "$bytes" -lt 50000 ]]; then
    fail "setup.exe too small ($bytes bytes)"
  else
    pass "setup.exe size ${bytes} bytes"
  fi
  list_sfx="$(mktemp)"
  7z l "$SFX" > "$list_sfx"
  for file in "${REQUIRED[@]}"; do
    if grep -Fq "$file" "$list_sfx"; then
      pass "setup.exe contains $file"
    else
      fail "setup.exe missing $file"
    fi
  done
  rm -f "$list_sfx"
fi

echo "-- Extracted install path simulation"
if [[ -f "$ZIP" ]]; then
  unzip -q "$ZIP" -d "$STAGE"
  root="$STAGE"
  if [[ ! -f "$STAGE/post-install.ps1" ]]; then
    subdir="$(find "$STAGE" -mindepth 1 -maxdepth 1 -type d | head -1 || true)"
    if [[ -n "$subdir" && -f "$subdir/post-install.ps1" ]]; then
      root="$subdir"
    fi
  fi
  if [[ -f "$root/post-install.ps1" && -f "$root/python-bootstrap.ps1" && -f "$root/install.bat" ]]; then
    pass 'zip extracts runnable install payload'
  else
    fail 'zip extract missing install payload'
  fi
fi

echo "-- Manifest checks"
MANIFEST="$OUT/manifest.json"
if [[ ! -f "$MANIFEST" ]]; then
  fail "manifest missing"
else
  if python3 - <<PY
import json, sys
from pathlib import Path
manifest = json.loads(Path("$MANIFEST").read_text())
version = manifest.get("version")
windows = manifest.get("windows", {})
expected_zip = "ops-device-service-${VERSION}-windows.zip"
expected_exe = "ops-device-service-${VERSION}-setup.exe"
ok = True
if version != "${VERSION}":
    print("  FAIL manifest version is", version)
    ok = False
if windows.get("zip") != expected_zip:
    print("  FAIL manifest zip is", windows.get("zip"))
    ok = False
if windows.get("setup_exe") != expected_exe:
    print("  FAIL manifest setup_exe is", windows.get("setup_exe"))
    ok = False
if ok:
    print("  OK  manifest matches ${VERSION}")
    sys.exit(0)
sys.exit(1)
PY
  then
    :
  else
    FAIL=1
  fi
fi

rm -rf "$STAGE"

if [[ "$FAIL" -ne 0 ]]; then
  echo ""
  echo "TESTS FAILED — do not deploy"
  exit 1
fi

echo ""
echo "All Windows installer tests passed."

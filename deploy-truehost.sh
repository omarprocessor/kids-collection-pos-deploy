#!/usr/bin/env bash
# Deploy production build to Truehost via SSH (tar over ssh — no rsync required).
set -euo pipefail

REMOTE="${DEPLOY_REMOTE:-truehost}"
REMOTE_DIR="${DEPLOY_DIR:-kidspos}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -f "$ROOT/ops-device-service/packaging/test-windows-installers.sh" ]]; then
  echo "==> Running installer tests before deploy..."
  bash "$ROOT/ops-device-service/packaging/test-windows-installers.sh" "$ROOT/dist/ops-installers"
fi

echo "==> Packaging production files..."
TMP_TAR="$(mktemp /tmp/pos-deploy-XXXXXX.tar.gz)"
trap 'rm -f "$TMP_TAR"' EXIT

tar -czf "$TMP_TAR" -C "$ROOT" \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='client' \
  --exclude='desktop' \
  --exclude='ops-device-service' \
  --exclude='scripts' \
  --exclude='recovered-from-transcripts' \
  --exclude='__pycache__' \
  --exclude='*.pyc' \
  dist server public php-api passenger_wsgi.py .htaccess

echo "==> Uploading to ${REMOTE}:~/${REMOTE_DIR} ..."
ssh "${REMOTE}" "mkdir -p ~/${REMOTE_DIR}"
scp -q "$TMP_TAR" "${REMOTE}:~/${REMOTE_DIR}/deploy.tar.gz"

echo "==> Extracting and configuring on remote..."
ssh "${REMOTE}" bash -s <<REMOTE_SCRIPT
set -euo pipefail
cd ~/${REMOTE_DIR}
# Replace dist cleanly so old hashed bundles don't linger
rm -rf dist
tar -xzf deploy.tar.gz
rm -f deploy.tar.gz
mkdir -p tmp server/data public/cgi-bin public/api

# PHP API front controller
if [ ! -f public/api/index.php ]; then
  echo '<?php require_once dirname(__DIR__, 2) . "/php-api/public/index.php";' > public/api/index.php
fi

# Static assets (served directly by LiteSpeed) — always refresh links to latest dist
mkdir -p public
# Drop stale hashed bundles that are real files/dirs (not the live dist symlink)
if [ -e public/assets ] && [ ! -L public/assets ]; then
  rm -rf public/assets
fi
for name in assets index.html manifest.webmanifest sw.js registerSW.js; do
  if [ -e "dist/\$name" ]; then
    rm -rf "public/\$name"
    ln -sfn "../dist/\$name" "public/\$name"
  fi
done
# workbox runtime files change hash each build
rm -f public/workbox-*.js
for wb in dist/workbox-*.js; do
  if [ -f "\$wb" ]; then
    base=\$(basename "\$wb")
    ln -sfn "../dist/\$base" "public/\$base"
  fi
done
# Icons / fonts / images from dist when present
for name in icons fonts images favicon.ico manifest.json; do
  if [ -e "dist/\$name" ]; then
    rm -rf "public/\$name"
    ln -sfn "../dist/\$name" "public/\$name"
  fi
done
# ops installers
if [ -d dist/ops-installers ]; then
  rm -rf public/ops-installers
  ln -sfn "../dist/ops-installers" "public/ops-installers"
fi

# Copy .htaccess into public docroot if missing
if [ -f .htaccess ] && [ ! -f public/.htaccess ]; then
  cp .htaccess public/.htaccess
fi

# Python venv (kidspos app on Truehost — optional SPA fallback)
if [ -x "\$HOME/virtualenv/kidspos/3.10/bin/python3" ]; then
  PY="\$HOME/virtualenv/kidspos/3.10/bin/python3"
  PIP="\$HOME/virtualenv/kidspos/3.10/bin/pip"
elif [ -x "\$HOME/virtualenv/kidspos/3.11/bin/python3" ]; then
  PY="\$HOME/virtualenv/kidspos/3.11/bin/python3"
  PIP="\$HOME/virtualenv/kidspos/3.11/bin/pip"
else
  PY="python3"
  PIP="python3 -m pip"
fi

# CGI script shebang + permissions (LiteSpeed workaround)
if [ -x "\$PY" ]; then
  sed -i "1s|^.*\$|#!\$PY|" public/cgi-bin/pos.cgi
  chmod 755 public/cgi-bin/pos.cgi
fi

echo "Using Python: \$PY"
\$PIP install -q -r server/requirements.txt 2>/dev/null || \$PIP install --user -q -r server/requirements.txt || true
cd server && \$PY -c "from database import init_db; from seed import seed_if_empty; init_db(); seed_if_empty(); print('Database ready')"
cd ~/${REMOTE_DIR}
touch tmp/restart.txt
echo "Files deployed to ~/${REMOTE_DIR}"
ls -la dist/index.html server/app.py passenger_wsgi.py 2>/dev/null || true
REMOTE_SCRIPT

echo ""
echo "Done. Verify:"
echo "  https://a-a-pos.omarprocessor.co.ke/api/health"
echo "  https://a-a-pos.omarprocessor.co.ke/"
echo ""
echo "cPanel: domain docroot → ${REMOTE_DIR}/public"
echo "Uses PHP API (/api) + CGI fallback for SPA. Domain docroot → ${REMOTE_DIR}/public"

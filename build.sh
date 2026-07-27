#!/usr/bin/env bash
set -euo pipefail

echo "==> Installing frontend dependencies"
npm ci 2>/dev/null || npm install

echo "==> Building Vite frontend"
npm run build

echo "==> Installing Python dependencies"
pip install -r server/requirements.txt

echo "==> Initializing database"
cd server && python3 -c "from database import init_db; from seed import seed_if_empty; init_db(); seed_if_empty()"

echo ""
echo "Build complete!"
echo "  Frontend: dist/"
echo "  Backend:  server/app.py"
echo ""
echo "cPanel deploy:"
echo "  1. Upload project to ~/pos (or your app directory)"
echo "  2. Create Python 3.11 virtualenv named 'pos' in cPanel"
echo "  3. Set application root to project folder"
echo "  4. Set startup file to passenger_wsgi.py"
echo "  5. pip install -r server/requirements.txt inside virtualenv"
echo "  6. Set SECRET_KEY env var in cPanel Python app settings"

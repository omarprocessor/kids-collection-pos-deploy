import os
import sys
from pathlib import Path

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
DIST_DIR = ROOT_DIR / 'dist'

sys.path.insert(0, str(BASE_DIR))

from database import init_db
from seed import seed_if_empty
from routes.auth import auth_bp
from routes.products import products_bp
from routes.customers import customers_bp
from routes.sales import sales_bp
from routes.dashboard import dashboard_bp, settings_bp
from routes.inventory import inventory_bp
from routes.ops_device import ops_device_bp


def create_app():
    # static_folder=None so SPA routes (/settings, /ops-device-service) are not stolen by Flask static 404s
    app = Flask(__name__, static_folder=None)
    app.secret_key = os.environ.get('SECRET_KEY', 'kids-collection-pos-dev-key-change-in-prod')
    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['SESSION_COOKIE_SECURE'] = os.environ.get('FLASK_ENV') == 'production'

    CORS(app, supports_credentials=True, origins=os.environ.get('CORS_ORIGINS', '*').split(','))

    app.register_blueprint(auth_bp)
    app.register_blueprint(products_bp)
    app.register_blueprint(customers_bp)
    app.register_blueprint(sales_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(settings_bp)
    app.register_blueprint(inventory_bp)
    app.register_blueprint(ops_device_bp)

    @app.get('/api/health')
    def health():
        return jsonify({'status': 'ok', 'service': 'kids-collection-pos'})

    @app.route('/', defaults={'path': ''})
    @app.route('/<path:path>')
    def serve_frontend(path):
        if path.startswith('api') or path.startswith('ops-local'):
            return jsonify({'error': 'Not found'}), 404

        if path.startswith('ops-installers/'):
            installer_file = DIST_DIR / path
            if installer_file.is_file():
                return send_from_directory(DIST_DIR, path)
            return jsonify({'error': 'Installer not found'}), 404

        if not DIST_DIR.exists():
            return jsonify({
                'error': 'Frontend not built',
                'hint': 'Run npm run build before starting the server',
            }), 503

        if path and (DIST_DIR / path).is_file():
            return send_from_directory(DIST_DIR, path)

        if path and not path.endswith('.html'):
            html_file = DIST_DIR / f'{path}.html'
            if html_file.is_file():
                return send_from_directory(DIST_DIR, f'{path}.html')

        return send_from_directory(DIST_DIR, 'index.html')

    return app


init_db()
seed_if_empty()
application = create_app()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', '1') == '1'
    application.run(host='0.0.0.0', port=port, debug=debug)

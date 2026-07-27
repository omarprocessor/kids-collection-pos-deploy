from __future__ import annotations

import json
import os
import socketserver
import ssl
import threading
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from ops_device_service.core.service_context import ServiceContext

HOST = os.environ.get('OPS_DEVICE_SERVICE_HOST', '127.0.0.1')
PORT = int(os.environ.get('OPS_DEVICE_SERVICE_PORT', '9102'))
TLS_PORT = int(os.environ.get('OPS_DEVICE_SERVICE_TLS_PORT', '9103'))


def _cert_paths() -> tuple[Path, Path]:
    """Prefer TLS files under OPS_DEVICE_SERVICE_CONFIG/certs (install path)."""
    from ops_device_service.tls_setup import ensure_tls_certificates, tls_directory

    cert_dir = tls_directory()
    try:
        ensure_tls_certificates(cert_dir)
    except Exception as exc:
        print(f'Warning: could not auto-generate TLS certs in {cert_dir}: {exc}')
    cert = cert_dir / 'localhost.crt'
    key = cert_dir / 'localhost.key'
    if cert.is_file() and key.is_file():
        return cert, key
    # Dev fallback: package-bundled certs
    fallback = Path(__file__).resolve().parent.parent / 'certs'
    return fallback / 'localhost.crt', fallback / 'localhost.key'


class ThreadingHTTPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


_http_server: ThreadingHTTPServer | None = None
_tls_server: ThreadingHTTPServer | None = None
_active_ctx: ServiceContext | None = None


class OpsDeviceServiceHandler(BaseHTTPRequestHandler):
    ctx: ServiceContext

    def log_message(self, fmt: str, *args) -> None:
        print(f'[{self.log_date_time_string()}] {fmt % args}')

    def _cors(self) -> None:
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-OPS-PWA-Version')
        # Chrome Private Network Access — required when a public HTTPS site calls 127.0.0.1
        self.send_header('Access-Control-Allow-Private-Network', 'true')

    def _json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status: int, code: str, message: str, **extra: Any) -> None:
        self._json(status, {
            'ok': False,
            'error': {'code': code, 'message': message, **extra},
        })

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get('Content-Length', '0'))
        raw = self.rfile.read(length) if length else b'{}'
        return json.loads(raw or b'{}')

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        if self.headers.get('Access-Control-Request-Private-Network') == 'true':
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.end_headers()

    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip('/') or '/'

        if not path.startswith('/api/v1'):
            self._error(404, 'NOT_FOUND', 'Endpoint not found')
            return

        handler, params = self.ctx.router.match(method, path)
        if handler is None:
            self._error(404, 'NOT_FOUND', 'Endpoint not found')
            return

        try:
            body = self._read_json() if method in ('POST', 'PUT', 'DELETE') else {}
            if method == 'GET':
                qs = parse_qs(parsed.query)
                body = {k: v[0] for k, v in qs.items()}
            status, payload = handler(body, params)
            self._json(status, payload)
        except ValueError as exc:
            self._error(400, 'INVALID_PAYLOAD', str(exc))
        except FileNotFoundError as exc:
            self._error(404, 'DEVICE_NOT_FOUND', str(exc))
        except PermissionError as exc:
            self._error(403, 'PERMISSION_DENIED', 'Driver missing or permission denied', detail=str(exc))
        except OSError as exc:
            self._error(503, 'DEVICE_OFFLINE', 'Device is offline or unreachable', detail=str(exc))
        except Exception as exc:
            self._error(500, 'SERVICE_ERROR', 'An unexpected error occurred', detail=str(exc))

    def do_GET(self) -> None:
        self._dispatch('GET')

    def do_POST(self) -> None:
        self._dispatch('POST')

    def do_PUT(self) -> None:
        self._dispatch('PUT')

    def do_DELETE(self) -> None:
        self._dispatch('DELETE')


def _start_tls_server(handler_cls: type) -> None:
    global _tls_server
    try:
        cert, key = _cert_paths()
        if not cert.is_file() or not key.is_file():
            print(f'TLS certificates not found ({cert}) — HTTPS disabled')
            return

        server = ThreadingHTTPServer((HOST, TLS_PORT), handler_cls)
        _tls_server = server
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(certfile=cert, keyfile=key)
        server.socket = ctx.wrap_socket(server.socket, server_side=True)
        print(f'OPS Device Service listening on https://{HOST}:{TLS_PORT}')
        server.serve_forever()
    except Exception as exc:
        print(f'HTTPS server failed to start on port {TLS_PORT}: {exc}')


def stop_server() -> None:
    """Graceful shutdown for Windows Service / systemd stop."""
    global _http_server, _tls_server, _active_ctx
    if _tls_server is not None:
        _tls_server.shutdown()
        _tls_server = None
    if _http_server is not None:
        _http_server.shutdown()
        _http_server = None
    if _active_ctx is not None:
        _active_ctx.shutdown()
        _active_ctx = None


def run_server(ctx: ServiceContext) -> None:
    global _http_server, _active_ctx
    _active_ctx = ctx
    handler_cls = type('BoundHandler', (OpsDeviceServiceHandler,), {'ctx': ctx})

    tls_thread = threading.Thread(target=_start_tls_server, args=(handler_cls,), daemon=True)
    tls_thread.start()

    server = ThreadingHTTPServer((HOST, PORT), handler_cls)
    _http_server = server
    print(f'OPS Device Service listening on http://{HOST}:{PORT}')
    print('API base: /api/v1')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nStopping OPS Device Service...')
    finally:
        stop_server()
        server.server_close()

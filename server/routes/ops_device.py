"""Proxy OPS Device Service through the POS server (HTTPS / ngrok safe)."""
from __future__ import annotations

import os
import urllib.error
import urllib.request

from flask import Blueprint, Response, jsonify, request

OPS_DEVICE_URL = os.environ.get('OPS_DEVICE_SERVICE_URL', 'http://127.0.0.1:9102').rstrip('/')

ops_device_bp = Blueprint('ops_device_proxy', __name__)

_CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-OPS-PWA-Version',
}


@ops_device_bp.route('/ops-local', defaults={'path': ''}, methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'])
@ops_device_bp.route('/ops-local/<path:path>', methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'])
def proxy_ops_device(path: str):
    if request.method == 'OPTIONS':
        return Response('', status=204, headers=_CORS_HEADERS)

    target = OPS_DEVICE_URL
    if path:
        target = f'{target}/{path}'
    if request.query_string:
        target = f'{target}?{request.query_string.decode()}'

    headers = {'Content-Type': request.headers.get('Content-Type', 'application/json')}
    pwa_version = request.headers.get('X-OPS-PWA-Version')
    if pwa_version:
        headers['X-OPS-PWA-Version'] = pwa_version

    data = request.get_data() if request.method in ('POST', 'PUT', 'DELETE') else None
    upstream = urllib.request.Request(target, data=data or None, headers=headers, method=request.method)

    try:
        with urllib.request.urlopen(upstream, timeout=20) as resp:
            body = resp.read()
            out = Response(body, status=resp.status)
            out.headers['Content-Type'] = resp.headers.get('Content-Type', 'application/json')
            for key, value in _CORS_HEADERS.items():
                out.headers[key] = value
            return out
    except urllib.error.HTTPError as exc:
        body = exc.read()
        out = Response(body, status=exc.code)
        out.headers['Content-Type'] = exc.headers.get('Content-Type', 'application/json')
        return out
    except Exception as exc:
        return jsonify({
            'ok': False,
            'error': {
                'code': 'SERVICE_NOT_RUNNING',
                'message': 'OPS Device Service not running on this computer',
                'detail': str(exc),
            },
        }), 503

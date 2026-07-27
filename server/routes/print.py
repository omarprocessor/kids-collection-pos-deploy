import base64
import glob
import os
import re
import socket

from flask import Blueprint, jsonify, request

from routes.auth import login_required

print_bp = Blueprint('print', __name__, url_prefix='/api/print')

_IP_RE = re.compile(r'^\d{1,3}(\.\d{1,3}){3}$')
_DEVICE_RE = re.compile(r'^/dev/usb/lp\d+$')


def _validate_ip(ip):
    if not _IP_RE.match(ip):
        return False
    return all(0 <= int(part) <= 255 for part in ip.split('.'))


def _validate_device_path(path):
    return bool(_DEVICE_RE.match(path)) and os.path.exists(path)


def _list_usb_printers():
    devices = []
    for path in sorted(glob.glob('/dev/usb/lp*')):
        name = os.path.basename(path)
        devices.append({
            'path': path,
            'name': name,
            'writable': os.access(path, os.W_OK),
        })
    return devices


@print_bp.get('/local/devices')
@login_required
def list_local_devices():
    """List USB thermal printers visible to the POS server (Linux /dev/usb/lp*)."""
    return jsonify({'devices': _list_usb_printers()})


@print_bp.post('/local')
@login_required
def print_local():
    """Send raw ESC/POS bytes to a local USB printer device (e.g. /dev/usb/lp0)."""
    payload = request.get_json(silent=True) or {}
    device_path = str(payload.get('device_path', '/dev/usb/lp0')).strip()
    data_b64 = payload.get('data', '')

    if not _validate_device_path(device_path):
        available = [d['path'] for d in _list_usb_printers()]
        hint = f' Available: {", ".join(available)}' if available else ' Plug in the printer via USB.'
        return jsonify({'error': f'Printer device not found at {device_path}.{hint}'}), 400

    if not os.access(device_path, os.W_OK):
        return jsonify({
            'error': f'No permission to write to {device_path}. Add your user to the "lp" group and log out/in.',
        }), 403

    if not data_b64:
        return jsonify({'error': 'No print data'}), 400

    try:
        raw = base64.b64decode(data_b64)
    except Exception:
        return jsonify({'error': 'Invalid print data'}), 400

    try:
        with open(device_path, 'wb') as dev:
            dev.write(raw)
            dev.flush()
    except OSError as exc:
        return jsonify({'error': f'Could not write to {device_path} — {exc}'}), 502

    return jsonify({'ok': True})


@print_bp.post('/network')
@login_required
def print_network():
    """Send raw ESC/POS bytes to a network thermal printer (port 9100)."""
    payload = request.get_json(silent=True) or {}
    ip = str(payload.get('printer_ip', '')).strip()
    port = int(payload.get('port', 9100))
    data_b64 = payload.get('data', '')

    if not _validate_ip(ip):
        return jsonify({'error': 'Invalid printer IP address'}), 400
    if port < 1 or port > 65535:
        return jsonify({'error': 'Invalid port number'}), 400
    if not data_b64:
        return jsonify({'error': 'No print data'}), 400

    try:
        raw = base64.b64decode(data_b64)
    except Exception:
        return jsonify({'error': 'Invalid print data'}), 400

    try:
        with socket.create_connection((ip, port), timeout=10) as sock:
            sock.sendall(raw)
    except socket.timeout:
        return jsonify({'error': f'Printer at {ip}:{port} timed out'}), 502
    except OSError as exc:
        return jsonify({'error': f'Could not reach printer at {ip}:{port} — {exc}'}), 502

    return jsonify({'ok': True})

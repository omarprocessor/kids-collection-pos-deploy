import secrets
from datetime import datetime, timedelta, timezone
from functools import wraps

from flask import Blueprint, jsonify, request, session
from werkzeug.security import generate_password_hash

from database import get_db, hash_pin, row_to_dict, verify_staff_pin
from email_service import send_password_reset_email
from settings_store import password_reset_available
from rbac import get_current_staff, normalize_role, permission_required, permissions_for_role

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

VALID_ROLES = ('manager', 'cashier', 'stock')


@auth_bp.after_request
def auth_no_cache(response):
    response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    response.headers['Pragma'] = 'no-cache'
    return response


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('staff_id'):
            return jsonify({'error': 'Authentication required'}), 401
        return f(*args, **kwargs)
    return decorated


def _staff_public(row):
    data = row_to_dict(row)
    return {
        'id': data['id'],
        'name': data['name'],
        'role': data['role'],
        'avatar_url': data.get('avatar_url'),
    }


def _staff_response(row):
    data = row_to_dict(row)
    role_key = normalize_role(data['role'])
    return {
        'id': data['id'],
        'name': data['name'],
        'role': data['role'],
        'role_key': role_key,
        'email': data.get('email'),
        'avatar_url': data.get('avatar_url'),
        'active': bool(data.get('active', 1)),
        'permissions': sorted(permissions_for_role(data['role'])),
    }


@auth_bp.get('/staff-login')
def staff_for_login():
    conn = get_db()
    rows = conn.execute(
        'SELECT id, name, role, avatar_url FROM staff WHERE active = 1 ORDER BY name'
    ).fetchall()
    conn.close()
    return jsonify({'staff': [_staff_public(r) for r in rows]})


@auth_bp.post('/login')
def login():
    data = request.get_json(silent=True) or {}
    pin = str(data.get('pin', '')).strip()
    staff_id = data.get('staff_id', 1)

    if len(pin) < 4:
        return jsonify({'error': 'PIN must be 4 digits'}), 400

    conn = get_db()
    row = conn.execute(
        'SELECT * FROM staff WHERE id = ? AND active = 1',
        (staff_id,),
    ).fetchone()

    if not row or not verify_staff_pin(row, pin):
        conn.close()
        return jsonify({'error': 'Invalid PIN'}), 401

    if not row['pin_hash']:
        conn.execute(
            'UPDATE staff SET pin_hash = ? WHERE id = ?',
            (hash_pin(pin), staff_id),
        )
        conn.commit()

    updated = conn.execute('SELECT * FROM staff WHERE id = ?', (staff_id,)).fetchone()
    conn.close()

    staff = _staff_response(updated)
    token = secrets.token_hex(16)
    session['staff_id'] = staff['id']
    session['token'] = token

    return jsonify({'token': token, 'staff': staff})


@auth_bp.post('/logout')
def logout():
    session.clear()
    return jsonify({'ok': True})


@auth_bp.get('/me')
def me():
    staff = get_current_staff()
    if not staff:
        session.clear()
        return jsonify({'staff': None})
    return jsonify({'staff': staff})


@auth_bp.get('/staff')
@permission_required('staff')
def list_staff():
    conn = get_db()
    rows = conn.execute(
        'SELECT id, name, role, email, avatar_url, active FROM staff ORDER BY name'
    ).fetchall()
    conn.close()
    return jsonify({'staff': [_staff_response(r) for r in rows]})


@auth_bp.post('/staff')
@permission_required('staff')
def create_staff():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    role = normalize_role(data.get('role', 'cashier'))
    pin = str(data.get('pin', '')).strip()
    email = (data.get('email') or '').strip() or None

    if not name:
        return jsonify({'error': 'Name is required'}), 400
    if len(pin) < 4:
        return jsonify({'error': 'PIN must be at least 4 digits'}), 400
    if role not in VALID_ROLES:
        return jsonify({'error': f'Role must be one of: {", ".join(VALID_ROLES)}'}), 400

    conn = get_db()
    try:
        conn.execute(
            'INSERT INTO staff (name, role, pin, pin_hash, email, avatar_url, active) VALUES (?, ?, ?, ?, ?, ?, 1)',
            (name, role.title(), pin, hash_pin(pin), email, data.get('avatar_url')),
        )
        conn.commit()
        staff_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
        row = conn.execute('SELECT * FROM staff WHERE id = ?', (staff_id,)).fetchone()
    except Exception as exc:
        conn.close()
        return jsonify({'error': str(exc)}), 400
    conn.close()
    return jsonify({'staff': _staff_response(row)}), 201


@auth_bp.put('/staff/<int:staff_id>')
@permission_required('staff')
def update_staff(staff_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM staff WHERE id = ?', (staff_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Staff not found'}), 404

    name = (data.get('name') or row['name']).strip()
    role = normalize_role(data.get('role', row['role']))
    email = data.get('email', row['email'])
    if email is not None:
        email = str(email).strip() or None
    active = data.get('active', row['active'])
    avatar_url = data.get('avatar_url', row['avatar_url'])

    if role not in VALID_ROLES:
        conn.close()
        return jsonify({'error': f'Role must be one of: {", ".join(VALID_ROLES)}'}), 400

    pin_hash = row['pin_hash']
    pin_plain = row['pin']
    if 'pin' in data and data['pin']:
        pin_plain = str(data['pin']).strip()
        if len(pin_plain) < 4:
            conn.close()
            return jsonify({'error': 'PIN must be at least 4 digits'}), 400
        pin_hash = hash_pin(pin_plain)

    conn.execute(
        '''UPDATE staff SET name = ?, role = ?, pin = ?, pin_hash = ?, email = ?, avatar_url = ?, active = ?
           WHERE id = ?''',
        (name, role.title(), pin_plain, pin_hash, email, avatar_url, 1 if active else 0, staff_id),
    )
    conn.commit()
    updated = conn.execute('SELECT * FROM staff WHERE id = ?', (staff_id,)).fetchone()
    conn.close()
    return jsonify({'staff': _staff_response(updated)})


@auth_bp.delete('/staff/<int:staff_id>')
@permission_required('staff')
def deactivate_staff(staff_id):
    if session.get('staff_id') == staff_id:
        return jsonify({'error': 'You cannot deactivate your own account'}), 400

    conn = get_db()
    row = conn.execute('SELECT id FROM staff WHERE id = ?', (staff_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Staff not found'}), 404
    conn.execute('UPDATE staff SET active = 0 WHERE id = ?', (staff_id,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})


@auth_bp.get('/password-reset-status')
def password_reset_status():
    return jsonify({
        'enabled': password_reset_available(),
    })


@auth_bp.post('/forgot-password')
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get('email') or '').strip().lower()
    if not email:
        return jsonify({'error': 'Email is required'}), 400

    conn = get_db()
    row = conn.execute(
        'SELECT * FROM staff WHERE LOWER(email) = ? AND active = 1',
        (email,),
    ).fetchone()

    # Always return success to avoid email enumeration
    if not row or not password_reset_available():
        conn.close()
        return jsonify({'ok': True, 'message': 'If that email is registered, a reset link has been sent.'})

    token = secrets.token_urlsafe(32)
    expires = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    conn.execute(
        'INSERT INTO password_reset_tokens (staff_id, token, expires_at) VALUES (?, ?, ?)',
        (row['id'], token, expires),
    )
    conn.commit()
    conn.close()

    try:
        send_password_reset_email(to_email=email, staff_name=row['name'], token=token)
    except Exception as exc:
        return jsonify({'error': str(exc)}), 503

    return jsonify({'ok': True, 'message': 'If that email is registered, a reset link has been sent.'})


@auth_bp.post('/reset-password')
def reset_password():
    data = request.get_json(silent=True) or {}
    token = (data.get('token') or '').strip()
    pin = str(data.get('pin', '')).strip()

    if not token:
        return jsonify({'error': 'Reset token is required'}), 400
    if len(pin) < 4:
        return jsonify({'error': 'PIN must be at least 4 digits'}), 400

    conn = get_db()
    row = conn.execute(
        '''SELECT t.*, s.id AS staff_id FROM password_reset_tokens t
           JOIN staff s ON s.id = t.staff_id
           WHERE t.token = ? AND t.used = 0 AND s.active = 1''',
        (token,),
    ).fetchone()

    if not row:
        conn.close()
        return jsonify({'error': 'Invalid or expired reset link'}), 400

    try:
        expires = datetime.fromisoformat(row['expires_at'])
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
    except ValueError:
        conn.close()
        return jsonify({'error': 'Invalid or expired reset link'}), 400

    if datetime.now(timezone.utc) > expires:
        conn.close()
        return jsonify({'error': 'Invalid or expired reset link'}), 400

    conn.execute(
        'UPDATE staff SET pin = ?, pin_hash = ? WHERE id = ?',
        (pin, hash_pin(pin), row['staff_id']),
    )
    conn.execute('UPDATE password_reset_tokens SET used = 1 WHERE id = ?', (row['id'],))
    conn.commit()
    conn.close()
    return jsonify({'ok': True, 'message': 'PIN updated. You can sign in now.'})

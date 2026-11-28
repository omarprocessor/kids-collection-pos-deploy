"""Role-based access control for Kids Collection POS."""

from functools import wraps

from flask import jsonify, session

from database import get_db, row_to_dict

ROLE_PERMISSIONS = {
    'manager': {
        'pos', 'inventory', 'customers', 'dashboard', 'settings', 'staff', 'sales',
    },
    # Cashiers can open Settings (printer / OPS install) on phone and desk
    'cashier': {'pos', 'customers', 'sales', 'settings'},
    'stock': {'inventory', 'pos'},
}

ROLE_ALIASES = {
    'manager': 'manager',
    'admin': 'manager',
    'cashier': 'cashier',
    'stock': 'stock',
    'stock clerk': 'stock',
    'stock_clerk': 'stock',
}


def normalize_role(role: str) -> str:
    key = (role or 'cashier').strip().lower()
    return ROLE_ALIASES.get(key, key if key in ROLE_PERMISSIONS else 'cashier')


def permissions_for_role(role: str) -> set[str]:
    return set(ROLE_PERMISSIONS.get(normalize_role(role), ROLE_PERMISSIONS['cashier']))


def get_current_staff():
    staff_id = session.get('staff_id')
    if not staff_id:
        return None
    conn = get_db()
    row = conn.execute(
        'SELECT id, name, role, email, avatar_url, active FROM staff WHERE id = ? AND active = 1',
        (staff_id,),
    ).fetchone()
    conn.close()
    if not row:
        return None
    staff = row_to_dict(row)
    staff['role_key'] = normalize_role(staff['role'])
    staff['permissions'] = sorted(permissions_for_role(staff['role']))
    return staff


def staff_has_permission(staff: dict | None, permission: str) -> bool:
    if not staff:
        return False
    perms = permissions_for_role(staff.get('role', ''))
    return permission in perms


def permission_required(permission: str):
    def decorator(f):
        @wraps(f)
        def wrapped(*args, **kwargs):
            staff = get_current_staff()
            if not staff:
                return jsonify({'error': 'Authentication required'}), 401
            if not staff_has_permission(staff, permission):
                return jsonify({'error': 'Permission denied'}), 403
            return f(*args, **kwargs)
        return wrapped
    return decorator


def any_permission_required(*permissions: str):
    def decorator(f):
        @wraps(f)
        def wrapped(*args, **kwargs):
            staff = get_current_staff()
            if not staff:
                return jsonify({'error': 'Authentication required'}), 401
            if not any(staff_has_permission(staff, p) for p in permissions):
                return jsonify({'error': 'Permission denied'}), 403
            return f(*args, **kwargs)
        return wrapped
    return decorator

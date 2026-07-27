"""Read/write app settings from SQLite."""

from database import get_db

SETTING_DEFAULTS = {
    'store_name': 'Kids Collection',
    'store_location': 'Valley Arcade, Nairobi',
    'store_phone': '+254 700 000 000',
    'store_email': 'hello@kidscollection.co.ke',
    'currency': 'KES',
    'tax_rate': '16',
    'mpesa_enabled': 'true',
    'mpesa_paybill': '247247',
    'mpesa_account': 'KidsCollection',
    'receipt_footer': 'Exchange within 7 days with valid receipt. No refunds.',
    'loyalty_rate': '1',
    'password_reset_enabled': 'false',
    'smtp_host': 'smtp.gmail.com',
    'smtp_port': '587',
    'smtp_user': '',
    'smtp_app_password': '',
    'smtp_from': '',
    'app_url': 'http://127.0.0.1:5173',
}

SENSITIVE_KEYS = frozenset({'smtp_app_password'})


def ensure_setting_defaults(conn=None):
    own = conn is None
    if own:
        conn = get_db()
    for key, value in SETTING_DEFAULTS.items():
        conn.execute(
            'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
            (key, value),
        )
    if own:
        conn.commit()
        conn.close()


def load_settings(conn=None) -> dict:
    own = conn is None
    if own:
        conn = get_db()
    ensure_setting_defaults(conn)
    rows = conn.execute('SELECT key, value FROM settings').fetchall()
    if own:
        conn.close()
    settings = {**SETTING_DEFAULTS, **{r['key']: r['value'] for r in rows}}
    return settings


def public_settings_response(settings: dict) -> dict:
    """Settings safe for authenticated managers; password value is never returned."""
    out = dict(settings)
    password = (out.get('smtp_app_password') or '').strip()
    out['smtp_app_password'] = ''
    out['smtp_password_configured'] = bool(password)
    return out


def password_reset_available(settings: dict | None = None) -> bool:
    if settings is None:
        settings = load_settings()
    if settings.get('password_reset_enabled') != 'true':
        return False
    user = (settings.get('smtp_user') or '').strip()
    password = (settings.get('smtp_app_password') or '').strip()
    return bool(user and password)


def smtp_config_from_settings(settings: dict | None = None) -> dict:
    if settings is None:
        settings = load_settings()
    user = (settings.get('smtp_user') or '').strip()
    password = (settings.get('smtp_app_password') or '').strip()
    from_addr = (settings.get('smtp_from') or user).strip()
    return {
        'host': (settings.get('smtp_host') or 'smtp.gmail.com').strip(),
        'port': int(settings.get('smtp_port') or '587'),
        'user': user,
        'password': password,
        'from_addr': from_addr,
        'app_url': (settings.get('app_url') or 'http://127.0.0.1:5173').rstrip('/'),
    }

import os
import sqlite3
from pathlib import Path

from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / 'data'
DATA_DIR.mkdir(exist_ok=True)
DATABASE_PATH = DATA_DIR / 'pos.db'

PRODUCTS_SCHEMA = '''
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY,
        code TEXT UNIQUE,
        description TEXT NOT NULL,
        years TEXT,
        gender TEXT,
        price REAL NOT NULL,
        shipping_price REAL DEFAULT 0,
        sell_price REAL,
        stock INTEGER DEFAULT 0,
        image_url TEXT,
        active INTEGER DEFAULT 1
    );
'''


def get_db():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys = ON')
    return conn


def _table_columns(conn, table):
    return [row[1] for row in conn.execute(f'PRAGMA table_info({table})').fetchall()]


def migrate_products(conn):
    cols = _table_columns(conn, 'products')
    if not cols:
        return
    if 'code' in cols:
        return

    conn.execute('PRAGMA foreign_keys = OFF')
    if 'products_new' in [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]:
        conn.execute('DROP TABLE IF EXISTS products')
        conn.execute('ALTER TABLE products_new RENAME TO products')
    else:
        conn.executescript('''
            CREATE TABLE products_new (
                id INTEGER PRIMARY KEY,
                code TEXT UNIQUE,
                description TEXT NOT NULL,
                years TEXT,
                gender TEXT,
                price REAL NOT NULL,
                shipping_price REAL DEFAULT 0,
                sell_price REAL,
                stock INTEGER DEFAULT 0,
                image_url TEXT,
                active INTEGER DEFAULT 1
            );
            INSERT INTO products_new (id, code, description, years, gender, price, shipping_price, sell_price, stock, image_url, active)
            SELECT id,
                   sku,
                   name,
                   size,
                   COALESCE(color, category, ''),
                   COALESCE(cost, 0),
                   0,
                   price,
                   stock,
                   image_url,
                   active
            FROM products;
            DROP TABLE products;
            ALTER TABLE products_new RENAME TO products;
        ''')
    conn.execute('PRAGMA foreign_keys = ON')


def migrate_staff(conn):
    cols = _table_columns(conn, 'staff')
    if 'email' not in cols:
        conn.execute('ALTER TABLE staff ADD COLUMN email TEXT')
    if 'pin_hash' not in cols:
        conn.execute('ALTER TABLE staff ADD COLUMN pin_hash TEXT')

    rows = conn.execute('SELECT id, pin, pin_hash FROM staff').fetchall()
    for row in rows:
        if row['pin_hash']:
            continue
        pin = row['pin'] or ''
        if pin:
            conn.execute(
                'UPDATE staff SET pin_hash = ? WHERE id = ?',
                (generate_password_hash(pin), row['id']),
            )

    conn.execute(
        "UPDATE staff SET email = 'admin@kidscollection.co.ke' WHERE id = 1 AND (email IS NULL OR email = '')"
    )


def migrate_sales(conn):
    """Add spreadsheet report fields: Mpesa Code, Delivery; snapshot Initial Cost on line items."""
    sales_cols = _table_columns(conn, 'sales')
    if not sales_cols:
        return
    if 'mpesa_code' not in sales_cols:
        conn.execute('ALTER TABLE sales ADD COLUMN mpesa_code TEXT')
    if 'delivery' not in sales_cols:
        conn.execute('ALTER TABLE sales ADD COLUMN delivery REAL DEFAULT 0')

    item_cols = _table_columns(conn, 'sale_items')
    if item_cols and 'unit_cost' not in item_cols:
        conn.execute('ALTER TABLE sale_items ADD COLUMN unit_cost REAL DEFAULT 0')


def verify_staff_pin(row, pin: str) -> bool:
    if not row:
        return False
    pin_hash = row['pin_hash'] if 'pin_hash' in row.keys() else None
    if pin_hash:
        return check_password_hash(pin_hash, pin)
    legacy = row['pin'] if 'pin' in row.keys() else None
    return legacy == pin


def hash_pin(pin: str) -> str:
    return generate_password_hash(str(pin))


def init_db():
    conn = get_db()
    conn.executescript('''
        CREATE TABLE IF NOT EXISTS staff (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            pin TEXT NOT NULL,
            avatar_url TEXT,
            active INTEGER DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            loyalty_points INTEGER DEFAULT 0,
            total_spent REAL DEFAULT 0,
            visits INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY,
            receipt_no TEXT UNIQUE,
            staff_id INTEGER,
            customer_id INTEGER,
            subtotal REAL,
            tax REAL,
            total REAL,
            payment_method TEXT,
            mpesa_code TEXT,
            delivery REAL DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (staff_id) REFERENCES staff(id),
            FOREIGN KEY (customer_id) REFERENCES customers(id)
        );

        CREATE TABLE IF NOT EXISTS sale_items (
            id INTEGER PRIMARY KEY,
            sale_id INTEGER,
            product_id INTEGER,
            quantity INTEGER,
            unit_price REAL,
            unit_cost REAL DEFAULT 0,
            FOREIGN KEY (sale_id) REFERENCES sales(id),
            FOREIGN KEY (product_id) REFERENCES products(id)
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        );

        CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id INTEGER PRIMARY KEY,
            staff_id INTEGER NOT NULL,
            token TEXT UNIQUE NOT NULL,
            expires_at TEXT NOT NULL,
            used INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (staff_id) REFERENCES staff(id)
        );

        CREATE TABLE IF NOT EXISTS stock_movements (
            id INTEGER PRIMARY KEY,
            product_id INTEGER NOT NULL,
            delta INTEGER NOT NULL,
            reason TEXT DEFAULT 'receive',
            staff_id INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products(id),
            FOREIGN KEY (staff_id) REFERENCES staff(id)
        );
    ''')

    migrate_staff(conn)

    cols = _table_columns(conn, 'products')
    if not cols:
        conn.executescript(PRODUCTS_SCHEMA)
    else:
        migrate_products(conn)

    migrate_sales(conn)

    from settings_store import ensure_setting_defaults
    ensure_setting_defaults(conn)

    conn.commit()
    conn.close()


def row_to_dict(row):
    return dict(row) if row else None

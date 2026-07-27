from flask import Blueprint, jsonify, request

from database import get_db, row_to_dict
from rbac import any_permission_required, permission_required

products_bp = Blueprint('products', __name__, url_prefix='/api/products')

PRODUCT_FIELDS = [
    'code', 'description', 'years', 'gender',
    'price', 'shipping_price', 'sell_price', 'stock', 'image_url',
]


def _next_code(conn):
    count = conn.execute('SELECT COUNT(*) FROM products').fetchone()[0]
    return f'KCD-{count + 1:03d}'


@products_bp.get('')
@permission_required('pos')
def list_products():
    gender = request.args.get('gender')
    search = request.args.get('q', '').strip()
    low_stock = request.args.get('low_stock')

    query = 'SELECT * FROM products WHERE active = 1'
    params = []

    if gender and gender != 'All Items':
        query += ' AND gender = ?'
        params.append(gender)

    if search:
        query += ' AND (description LIKE ? OR code LIKE ?)'
        params.extend([f'%{search}%', f'%{search}%'])

    if low_stock:
        query += ' AND stock <= 10'

    query += ' ORDER BY description'

    conn = get_db()
    rows = conn.execute(query, params).fetchall()
    conn.close()

    return jsonify({'products': [row_to_dict(r) for r in rows]})


@products_bp.get('/<int:product_id>')
@permission_required('pos')
def get_product(product_id):
    conn = get_db()
    row = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
    conn.close()

    if not row:
        return jsonify({'error': 'Product not found'}), 404

    return jsonify({'product': row_to_dict(row)})


@products_bp.patch('/<int:product_id>/stock')
@permission_required('inventory')
def update_stock(product_id):
    data = request.get_json(silent=True) or {}
    delta = int(data.get('delta', 0))

    conn = get_db()
    row = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Product not found'}), 404

    new_stock = max(0, row['stock'] + delta)
    conn.execute('UPDATE products SET stock = ? WHERE id = ?', (new_stock, product_id))
    conn.commit()
    updated = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
    conn.close()

    return jsonify({
        'stock': new_stock,
        'delta': delta,
        'product': row_to_dict(updated),
    })


@products_bp.post('')
@any_permission_required('inventory', 'pos')
def create_product():
    data = request.get_json(silent=True) or {}
    required = ['description', 'price']
    for field in required:
        if not data.get(field):
            return jsonify({'error': f'{field} is required'}), 400

    conn = get_db()
    code = (data.get('code') or '').strip() or _next_code(conn)
    sell_price = data.get('sell_price')
    if sell_price is None or sell_price == '':
        sell_price = data['price']

    conn.execute(
        '''INSERT INTO products (code, description, years, gender, price, shipping_price, sell_price, stock, image_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
        (
            code,
            data['description'].strip(),
            data.get('years', ''),
            data.get('gender', ''),
            float(data['price']),
            float(data.get('shipping_price', 0) or 0),
            float(sell_price),
            int(data.get('stock', 0)),
            data.get('image_url'),
        ),
    )
    conn.commit()
    product_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    row = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
    conn.close()
    return jsonify({'product': row_to_dict(row)}), 201


@products_bp.put('/<int:product_id>')
@permission_required('inventory')
def update_product(product_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Product not found'}), 404

    updates = {k: data[k] for k in PRODUCT_FIELDS if k in data}
    if not updates:
        conn.close()
        return jsonify({'product': row_to_dict(row)})

    set_clause = ', '.join(f'{k} = ?' for k in updates)
    conn.execute(
        f'UPDATE products SET {set_clause} WHERE id = ?',
        [*updates.values(), product_id],
    )
    conn.commit()
    row = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
    conn.close()
    return jsonify({'product': row_to_dict(row)})


@products_bp.delete('/<int:product_id>')
@permission_required('inventory')
def delete_product(product_id):
    conn = get_db()
    row = conn.execute('SELECT id FROM products WHERE id = ?', (product_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Product not found'}), 404
    conn.execute('UPDATE products SET active = 0 WHERE id = ?', (product_id,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})

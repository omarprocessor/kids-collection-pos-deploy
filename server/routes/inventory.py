from flask import Blueprint, jsonify, request

from database import get_db, row_to_dict
from rbac import get_current_staff, permission_required

inventory_bp = Blueprint('inventory', __name__, url_prefix='/api/inventory')


@inventory_bp.post('/receive')
@permission_required('inventory')
def receive_stock():
    data = request.get_json(silent=True) or {}
    items = data.get('items') or []
    if not items:
        return jsonify({'error': 'No items to receive'}), 400

    staff = get_current_staff()
    conn = get_db()
    received = []

    try:
        for entry in items:
            product_id = int(entry.get('product_id', 0))
            quantity = int(entry.get('quantity', 0))
            if product_id <= 0 or quantity <= 0:
                continue

            row = conn.execute('SELECT * FROM products WHERE id = ? AND active = 1', (product_id,)).fetchone()
            if not row:
                continue

            new_stock = row['stock'] + quantity
            conn.execute('UPDATE products SET stock = ? WHERE id = ?', (new_stock, product_id))
            conn.execute(
                '''INSERT INTO stock_movements (product_id, delta, reason, staff_id)
                   VALUES (?, ?, 'receive', ?)''',
                (product_id, quantity, staff['id'] if staff else None),
            )
            updated = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
            received.append({
                'product_id': product_id,
                'quantity': quantity,
                'stock': new_stock,
                'product': row_to_dict(updated),
            })

        conn.commit()
    finally:
        conn.close()

    if not received:
        return jsonify({'error': 'No valid items received'}), 400

    return jsonify({'ok': True, 'received': received})

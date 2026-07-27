from flask import Blueprint, jsonify, request

from database import get_db, row_to_dict
from routes.auth import login_required

customers_bp = Blueprint('customers', __name__, url_prefix='/api/customers')


@customers_bp.get('')
@login_required
def list_customers():
    search = request.args.get('q', '').strip()
    sort = request.args.get('sort', 'name')

    query = 'SELECT * FROM customers WHERE 1=1'
    params = []

    if search:
        query += ' AND (name LIKE ? OR phone LIKE ? OR email LIKE ?)'
        params.extend([f'%{search}%'] * 3)

    sort_map = {
        'name': 'name ASC',
        'spent': 'total_spent DESC',
        'visits': 'visits DESC',
        'points': 'loyalty_points DESC',
    }
    query += f' ORDER BY {sort_map.get(sort, "name ASC")}'

    conn = get_db()
    rows = conn.execute(query, params).fetchall()
    conn.close()

    return jsonify({'customers': [row_to_dict(r) for r in rows]})


@customers_bp.get('/<int:customer_id>')
@login_required
def get_customer(customer_id):
    conn = get_db()
    row = conn.execute('SELECT * FROM customers WHERE id = ?', (customer_id,)).fetchone()
    conn.close()

    if not row:
        return jsonify({'error': 'Customer not found'}), 404

    return jsonify({'customer': row_to_dict(row)})


@customers_bp.post('')
@login_required
def create_customer():
    data = request.get_json(silent=True) or {}
    if not data.get('name'):
        return jsonify({'error': 'name is required'}), 400

    conn = get_db()
    conn.execute(
        'INSERT INTO customers (name, phone, email) VALUES (?, ?, ?)',
        (data['name'], data.get('phone', ''), data.get('email', '')),
    )
    conn.commit()
    customer_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    row = conn.execute('SELECT * FROM customers WHERE id = ?', (customer_id,)).fetchone()
    conn.close()
    return jsonify({'customer': row_to_dict(row)}), 201


@customers_bp.put('/<int:customer_id>')
@login_required
def update_customer(customer_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM customers WHERE id = ?', (customer_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Customer not found'}), 404

    fields = ['name', 'phone', 'email']
    updates = {k: data[k] for k in fields if k in data}
    if updates:
        set_clause = ', '.join(f'{k} = ?' for k in updates)
        conn.execute(f'UPDATE customers SET {set_clause} WHERE id = ?', [*updates.values(), customer_id])
        conn.commit()

    row = conn.execute('SELECT * FROM customers WHERE id = ?', (customer_id,)).fetchone()
    conn.close()
    return jsonify({'customer': row_to_dict(row)})


@customers_bp.delete('/<int:customer_id>')
@login_required
def delete_customer(customer_id):
    conn = get_db()
    row = conn.execute('SELECT id FROM customers WHERE id = ?', (customer_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Customer not found'}), 404

    # Keep sale history; detach customer from past sales.
    conn.execute('UPDATE sales SET customer_id = NULL WHERE customer_id = ?', (customer_id,))
    conn.execute('DELETE FROM customers WHERE id = ?', (customer_id,))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})

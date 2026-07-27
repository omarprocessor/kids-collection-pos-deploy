from datetime import datetime, timezone

from flask import Blueprint, jsonify, request, session

from database import get_db, row_to_dict
from routes.auth import login_required

sales_bp = Blueprint('sales', __name__, url_prefix='/api/sales')


def generate_receipt_no():
    now = datetime.now(timezone.utc)
    return f'KC-{now.strftime("%Y%m%d")}-{now.strftime("%H%M%S")}'


def fetch_customer(conn, customer_id):
    if not customer_id:
        return None
    row = conn.execute(
        'SELECT id, name, phone, email FROM customers WHERE id = ?',
        (customer_id,),
    ).fetchone()
    return row_to_dict(row)


@sales_bp.post('/checkout')
@login_required
def checkout():
    data = request.get_json(silent=True) or {}
    items = data.get('items', [])
    payment_method = data.get('payment_method', 'M-Pesa')
    customer_id = data.get('customer_id')
    mpesa_code = (data.get('mpesa_code') or '').strip() or None
    try:
        delivery = float(data.get('delivery') or 0)
    except (TypeError, ValueError):
        delivery = 0.0
    if delivery < 0:
        delivery = 0.0

    if not items:
        return jsonify({'error': 'Cart is empty'}), 400

    conn = get_db()
    subtotal = 0.0
    validated_items = []

    for item in items:
        product_id = item.get('product_id')
        qty = int(item.get('quantity', 1))
        row = conn.execute('SELECT * FROM products WHERE id = ?', (product_id,)).fetchone()
        if not row:
            conn.close()
            return jsonify({'error': f'Product {product_id} not found'}), 400
        if row['stock'] < qty:
            conn.close()
            return jsonify({'error': f'Insufficient stock for {row["description"]}'}), 400

        unit_price = row['sell_price'] if row['sell_price'] is not None else row['price']
        unit_cost = float(row['price'] or 0)
        line_total = unit_price * qty
        subtotal += line_total
        validated_items.append({
            'product_id': product_id,
            'quantity': qty,
            'unit_price': unit_price,
            'unit_cost': unit_cost,
            'name': row['description'],
        })

    tax_row = conn.execute("SELECT value FROM settings WHERE key = 'tax_rate'").fetchone()
    tax_rate = float(tax_row['value']) / 100 if tax_row else 0.16
    tax = round(subtotal * tax_rate, 2)
    total = round(subtotal + tax, 2)
    receipt_no = generate_receipt_no()
    staff_id = session.get('staff_id')

    conn.execute(
        '''INSERT INTO sales (receipt_no, staff_id, customer_id, subtotal, tax, total,
           payment_method, mpesa_code, delivery)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
        (receipt_no, staff_id, customer_id, subtotal, tax, total, payment_method, mpesa_code, delivery),
    )
    sale_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]

    for item in validated_items:
        conn.execute(
            '''INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost)
               VALUES (?, ?, ?, ?, ?)''',
            (sale_id, item['product_id'], item['quantity'], item['unit_price'], item['unit_cost']),
        )
        conn.execute(
            'UPDATE products SET stock = stock - ? WHERE id = ?',
            (item['quantity'], item['product_id']),
        )

    if customer_id:
        points = int(total // 100)
        conn.execute(
            '''UPDATE customers SET total_spent = total_spent + ?, visits = visits + 1,
               loyalty_points = loyalty_points + ? WHERE id = ?''',
            (total, points, customer_id),
        )

    conn.commit()

    sale = conn.execute('SELECT * FROM sales WHERE id = ?', (sale_id,)).fetchone()
    item_rows = conn.execute(
        '''SELECT si.*, p.description AS name, p.code, p.years, p.gender FROM sale_items si
           JOIN products p ON p.id = si.product_id WHERE sale_id = ?''',
        (sale_id,),
    ).fetchall()
    customer = fetch_customer(conn, customer_id)
    conn.close()

    return jsonify({
        'sale': row_to_dict(sale),
        'items': [row_to_dict(r) for r in item_rows],
        'customer': customer,
        'loyalty_points_earned': int(total // 100) if customer_id else 0,
    })


@sales_bp.get('')
@login_required
def list_sales():
    """Sales ledger matching client spreadsheet report columns."""
    limit = min(int(request.args.get('limit', 100)), 500)
    conn = get_db()
    sales = conn.execute(
        '''SELECT * FROM sales ORDER BY datetime(created_at) DESC, id DESC LIMIT ?''',
        (limit,),
    ).fetchall()

    result = []
    for sale in sales:
        items = conn.execute(
            '''SELECT si.*, p.description AS name, p.code, p.years, p.gender
               FROM sale_items si
               JOIN products p ON p.id = si.product_id
               WHERE sale_id = ?''',
            (sale['id'],),
        ).fetchall()
        item_dicts = [row_to_dict(r) for r in items]
        cost_total = sum((i.get('unit_cost') or 0) * (i.get('quantity') or 0) for i in item_dicts)
        delivery = float(sale['delivery'] or 0)
        revenue = float(sale['subtotal'] or 0)
        result.append({
            'sale': row_to_dict(sale),
            'items': item_dicts,
            'customer': fetch_customer(conn, sale['customer_id']),
            'cost_total': cost_total,
            'profit': round(revenue - cost_total - delivery, 2),
        })
    conn.close()
    return jsonify({'sales': result})


@sales_bp.get('/<int:sale_id>')
@login_required
def get_sale(sale_id):
    conn = get_db()
    sale = conn.execute('SELECT * FROM sales WHERE id = ?', (sale_id,)).fetchone()
    if not sale:
        conn.close()
        return jsonify({'error': 'Sale not found'}), 404

    items = conn.execute(
        '''SELECT si.*, p.description AS name, p.code, p.years, p.gender FROM sale_items si
           JOIN products p ON p.id = si.product_id WHERE sale_id = ?''',
        (sale_id,),
    ).fetchall()
    customer = fetch_customer(conn, sale['customer_id'])
    conn.close()

    return jsonify({
        'sale': row_to_dict(sale),
        'items': [row_to_dict(r) for r in items],
        'customer': customer,
    })

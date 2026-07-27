from flask import Blueprint, jsonify, request

from database import get_db, row_to_dict
from rbac import get_current_staff, permission_required
from routes.sales import fetch_customer
from settings_store import (
    SENSITIVE_KEYS,
    load_settings,
    public_settings_response,
)

dashboard_bp = Blueprint('dashboard', __name__, url_prefix='/api/dashboard')
settings_bp = Blueprint('settings', __name__, url_prefix='/api/settings')


@dashboard_bp.get('')
@permission_required('dashboard')
def dashboard_stats():
    conn = get_db()

    today_sales = conn.execute(
        "SELECT COALESCE(SUM(total), 0) as total, COUNT(*) as count FROM sales WHERE date(created_at) = date('now')"
    ).fetchone()

    month_sales = conn.execute(
        "SELECT COALESCE(SUM(total), 0) as total FROM sales WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')"
    ).fetchone()

    low_stock = conn.execute(
        'SELECT COUNT(*) as count FROM products WHERE stock <= 10 AND active = 1'
    ).fetchone()

    total_stock = conn.execute(
        'SELECT COALESCE(SUM(stock), 0) as units, COUNT(DISTINCT gender) as cats FROM products WHERE active = 1'
    ).fetchone()

    total_sales_count = conn.execute('SELECT COUNT(*) as count FROM sales').fetchone()

    customer_count = conn.execute('SELECT COUNT(*) as count FROM customers').fetchone()

    top_products = conn.execute('''
        SELECT p.description AS name, p.image_url, SUM(si.quantity) as qty, SUM(si.quantity * si.unit_price) as revenue
        FROM sale_items si
        JOIN products p ON p.id = si.product_id
        GROUP BY p.id
        ORDER BY revenue DESC
        LIMIT 5
    ''').fetchall()

    categories = conn.execute('''
        SELECT p.gender AS category, SUM(si.quantity * si.unit_price) as revenue
        FROM sale_items si
        JOIN products p ON p.id = si.product_id
        GROUP BY p.gender
        ORDER BY revenue DESC
    ''').fetchall()

    month_delivery = conn.execute(
        "SELECT COALESCE(SUM(delivery), 0) as total FROM sales WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')"
    ).fetchone()

    month_cogs = conn.execute('''
        SELECT COALESCE(SUM(si.quantity * COALESCE(si.unit_cost, p.price, 0)), 0) as total
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        JOIN products p ON p.id = si.product_id
        WHERE strftime('%Y-%m', s.created_at) = strftime('%Y-%m', 'now')
    ''').fetchone()

    recent = conn.execute(
        '''SELECT * FROM sales ORDER BY datetime(created_at) DESC, id DESC LIMIT 40'''
    ).fetchall()
    recent_sales = []
    for sale in recent:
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
        recent_sales.append({
            'sale': row_to_dict(sale),
            'items': item_dicts,
            'customer': fetch_customer(conn, sale['customer_id']),
            'cost_total': cost_total,
            'profit': round(revenue - cost_total - delivery, 2),
        })

    month_revenue = float(month_sales['total'] or 0)
    # Prefer pre-tax revenue for profit; fall back using month subtotal sum
    month_subtotal = conn.execute(
        "SELECT COALESCE(SUM(subtotal), 0) as total FROM sales WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')"
    ).fetchone()
    month_profit = round(
        float(month_subtotal['total'] or 0) - float(month_cogs['total'] or 0) - float(month_delivery['total'] or 0),
        2,
    )

    conn.close()

    return jsonify({
        'today': {'total': today_sales['total'], 'count': today_sales['count']},
        'month': {
            'total': month_revenue,
            'delivery': month_delivery['total'],
            'cogs': month_cogs['total'],
            'profit': month_profit,
        },
        'total_sales': total_sales_count['count'],
        'low_stock_count': low_stock['count'],
        'customer_count': customer_count['count'],
        'total_stock_units': total_stock['units'],
        'category_count': total_stock['cats'],
        'top_products': [row_to_dict(r) for r in top_products],
        'categories': [row_to_dict(r) for r in categories],
        'recent_sales': recent_sales,
    })


@settings_bp.get('')
def get_settings():
    # Cashiers need tax_rate / store info on POS (loaded with products).
    # Editing settings remains manager-only via update_settings().
    if not get_current_staff():
        return jsonify({'error': 'Authentication required'}), 401
    settings = load_settings()
    return jsonify({'settings': public_settings_response(settings)})


@settings_bp.put('')
@permission_required('settings')
def update_settings():
    data = request.get_json(silent=True) or {}
    conn = get_db()
    for key, value in data.items():
        if key == 'smtp_password_configured':
            continue
        if key in SENSITIVE_KEYS:
            text = str(value or '').strip()
            if not text or text == '********':
                continue
        conn.execute(
            'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?',
            (key, str(value), str(value)),
        )
    conn.commit()
    conn.close()
    updated = load_settings()
    return jsonify({'ok': True, 'settings': public_settings_response(updated)})

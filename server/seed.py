from database import get_db, hash_pin


def seed_if_empty():
    conn = get_db()
    count = conn.execute('SELECT COUNT(*) FROM staff').fetchone()[0]
    if count > 0:
        conn.close()
        return

    staff = [
        (1, 'Admin User', 'Manager', '1234', hash_pin('1234'), 'admin@kidscollection.co.ke',
         'https://lh3.googleusercontent.com/aida-public/AB6AXuBVQtisHcSS0edt_4I7gDsd5S5txCRjCDypwVvAAYAYind1MBs3uXWSJa3iDS4NMMmASAkJ2qp-brSxlixsyPPgDiIf4WQXlDa3iJcgpsDwzT8Bctag3seeaVX-k7gHQngTDyJjmlwX57CbCCZkzFYS5ux1xLQkY0QiWEvrSTa93jdmUxrCNBUvJfmkXmRp9hEM6AhMUJ-tQUQdWEBPWhKQnUXctq2xGmiosYmrrk4-0_bcJIN0wTJmCRPlg29cYHc7jR_O9EYXhxqW'),
        (2, 'Cashier 1', 'Cashier', '1111', hash_pin('1111'), None, None),
        (3, 'Cashier 2', 'Cashier', '2222', hash_pin('2222'), None, None),
    ]
    conn.executemany(
        'INSERT INTO staff (id, name, role, pin, pin_hash, email, avatar_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
        staff,
    )

    products = [
        ('KCD-001', 'Floral Linen Dress', '2-3 Years', 'Girls', 3480, 500, 8410, 24,
         'https://lh3.googleusercontent.com/aida-public/AB6AXuADBy7JLEWtIgW9QVU9yuocZXqFQ3enwjktXfifflXHj0jI1v0o5xC6KHkJ4v5ECSNxW9FiEXBGh9PG1_4I2UYliMM6WPx52XUgsBBPSEBuWNsXBPlzLYb8Te5dCZdk0eP2ItSA6DusOIrDBMqlMPZ8hXphC57We6hmf-WfBl9eCcjCc5oUY9lftCNEJ04nFQHfEK4u_mfmF1Qn2pdDGYM9HxUL0HxzGhzfVH10UacfxPIYQkGQEHG9ZqpfZGMH_-smmv4ecHpn1Dxs'),
        ('KCD-002', 'Denim Utility Overalls', '4-5 Years', 'Boys', 2680, 450, 6090, 18, None),
        ('KCD-003', 'Merino Knit Sweater', '3-4 Years', 'Unisex', 4640, 500, 10870, 12, None),
        ('KCD-004', 'Silk Bow Set (3pk)', 'One Size', 'Girls', 1280, 300, 3240, 45, None),
        ('KCD-005', 'Organic Cotton Sweater', '2-3 Years', 'Unisex', 3480, 500, 8410, 8, None),
        ('KCD-006', 'Linen Blend Romper', '6-12 Months', 'Newborn', 2680, 450, 6090, 5, None),
        ('KCD-007', 'Classic Navy Polo', '5-6 Years', 'Boys', 2100, 400, 4890, 30, None),
        ('KCD-008', 'Pleated Tulle Skirt', '4-5 Years', 'Girls', 3100, 450, 7290, 15, None),
    ]
    conn.executemany(
        '''INSERT INTO products (code, description, years, gender, price, shipping_price, sell_price, stock, image_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
        products,
    )

    customers = [
        ('Grace Wanjiku', '+254712345678', 'grace@email.com', 420, 89400, 12),
        ('James Otieno', '+254723456789', 'james@email.com', 180, 45200, 7),
        ('Amina Hassan', '+254734567890', 'amina@email.com', 650, 128900, 18),
        ('Peter Kamau', '+254745678901', 'peter@email.com', 90, 22100, 4),
        ('Faith Muthoni', '+254756789012', 'faith@email.com', 310, 67300, 9),
    ]
    conn.executemany(
        '''INSERT INTO customers (name, phone, email, loyalty_points, total_spent, visits)
           VALUES (?, ?, ?, ?, ?, ?)''',
        customers,
    )

    settings = [
        ('store_name', 'Kids Collection'),
        ('store_location', 'Valley Arcade, Nairobi'),
        ('store_phone', '+254 700 000 000'),
        ('store_email', 'hello@kidscollection.co.ke'),
        ('currency', 'KES'),
        ('tax_rate', '16'),
        ('mpesa_enabled', 'true'),
        ('mpesa_paybill', '247247'),
        ('mpesa_account', 'KidsCollection'),
        ('receipt_footer', 'Exchange within 7 days with valid receipt. No refunds.'),
        ('loyalty_rate', '1'),
    ]
    conn.executemany(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING',
        settings,
    )

    conn.commit()
    conn.close()

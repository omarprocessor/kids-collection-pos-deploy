<?php
declare(strict_types=1);

namespace Pos\Controllers;

use Pos\Database;
use Pos\Request;
use Pos\Response;
use Pos\Rbac;

final class ProductsController
{
    private const FIELDS = ['code', 'description', 'years', 'gender', 'price', 'shipping_price', 'sell_price', 'stock', 'image_url'];

    public static function list(): void
    {
        Rbac::requirePermission('pos');
        $gender = Request::query('gender');
        $search = trim((string) Request::query('q', ''));
        $lowStock = Request::query('low_stock');

        $query = 'SELECT * FROM products WHERE active = 1';
        $params = [];

        if ($gender && $gender !== 'All Items') {
            $query .= ' AND gender = ?';
            $params[] = $gender;
        }
        if ($search !== '') {
            $query .= ' AND (description LIKE ? OR code LIKE ?)';
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
        }
        if ($lowStock) {
            $query .= ' AND stock <= 10';
        }
        $query .= ' ORDER BY description';

        $stmt = Database::pdo()->prepare($query);
        $stmt->execute($params);
        Response::json(['products' => $stmt->fetchAll()]);
    }

    public static function get(int $id): void
    {
        Rbac::requirePermission('pos');
        $stmt = Database::pdo()->prepare('SELECT * FROM products WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Product not found', 404);
        }
        Response::json(['product' => $row]);
    }

    public static function create(): void
    {
        // POS scan-to-add needs create; inventory staff also create products.
        Rbac::requireAnyPermission(['inventory', 'pos']);
        $data = Request::json();
        foreach (['description', 'price'] as $field) {
            if (empty($data[$field])) {
                Response::error("{$field} is required", 400);
            }
        }
        $pdo = Database::pdo();
        $count = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
        $code = trim((string) ($data['code'] ?? '')) ?: sprintf('KCD-%03d', $count + 1);
        $sellPrice = $data['sell_price'] ?? $data['price'];
        if ($sellPrice === '' || $sellPrice === null) {
            $sellPrice = $data['price'];
        }
        $pdo->prepare(
            'INSERT INTO products (code, description, years, gender, price, shipping_price, sell_price, stock, image_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $code,
            trim($data['description']),
            $data['years'] ?? '',
            $data['gender'] ?? '',
            (float) $data['price'],
            (float) ($data['shipping_price'] ?? 0),
            (float) $sellPrice,
            (int) ($data['stock'] ?? 0),
            $data['image_url'] ?? null,
        ]);
        $id = (int) $pdo->lastInsertId();
        $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ?');
        $stmt->execute([$id]);
        Response::json(['product' => $stmt->fetch()], 201);
    }

    public static function update(int $id): void
    {
        Rbac::requirePermission('inventory');
        $data = Request::json();
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Product not found', 404);
        }
        $updates = [];
        $values = [];
        foreach (self::FIELDS as $field) {
            if (array_key_exists($field, $data)) {
                $updates[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }
        if ($updates) {
            $values[] = $id;
            $pdo->prepare('UPDATE products SET ' . implode(', ', $updates) . ' WHERE id = ?')->execute($values);
        }
        $stmt->execute([$id]);
        Response::json(['product' => $stmt->fetch()]);
    }

    public static function patchStock(int $id): void
    {
        Rbac::requirePermission('inventory');
        $data = Request::json();
        $delta = (int) ($data['delta'] ?? 0);
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Product not found', 404);
        }
        $newStock = max(0, (int) $row['stock'] + $delta);
        $pdo->prepare('UPDATE products SET stock = ? WHERE id = ?')->execute([$newStock, $id]);
        $stmt->execute([$id]);
        Response::json(['stock' => $newStock, 'delta' => $delta, 'product' => $stmt->fetch()]);
    }

    public static function delete(int $id): void
    {
        Rbac::requirePermission('inventory');
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT id FROM products WHERE id = ?');
        $stmt->execute([$id]);
        if (!$stmt->fetch()) {
            Response::error('Product not found', 404);
        }
        $pdo->prepare('UPDATE products SET active = 0 WHERE id = ?')->execute([$id]);
        Response::json(['ok' => true]);
    }
}

final class CustomersController
{
    public static function list(): void
    {
        Rbac::requireLogin();
        $search = trim((string) Request::query('q', ''));
        $sort = (string) Request::query('sort', 'name');
        $sortMap = [
            'name' => 'name ASC',
            'spent' => 'total_spent DESC',
            'visits' => 'visits DESC',
            'points' => 'loyalty_points DESC',
        ];
        $query = 'SELECT * FROM customers WHERE 1=1';
        $params = [];
        if ($search !== '') {
            $query .= ' AND (name LIKE ? OR phone LIKE ? OR email LIKE ?)';
            $params = ["%{$search}%", "%{$search}%", "%{$search}%"];
        }
        $query .= ' ORDER BY ' . ($sortMap[$sort] ?? 'name ASC');
        $stmt = Database::pdo()->prepare($query);
        $stmt->execute($params);
        Response::json(['customers' => $stmt->fetchAll()]);
    }

    public static function get(int $id): void
    {
        Rbac::requireLogin();
        $stmt = Database::pdo()->prepare('SELECT * FROM customers WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Customer not found', 404);
        }
        Response::json(['customer' => $row]);
    }

    public static function create(): void
    {
        Rbac::requirePermission('customers');
        $data = Request::json();
        if (empty($data['name'])) {
            Response::error('name is required', 400);
        }
        $pdo = Database::pdo();
        $pdo->prepare('INSERT INTO customers (name, phone, email) VALUES (?, ?, ?)')
            ->execute([$data['name'], $data['phone'] ?? '', $data['email'] ?? '']);
        $id = (int) $pdo->lastInsertId();
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
        $stmt->execute([$id]);
        Response::json(['customer' => $stmt->fetch()], 201);
    }

    public static function update(int $id): void
    {
        Rbac::requirePermission('customers');
        $data = Request::json();
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
        $stmt->execute([$id]);
        if (!$stmt->fetch()) {
            Response::error('Customer not found', 404);
        }
        $fields = ['name', 'phone', 'email'];
        $updates = [];
        $values = [];
        foreach ($fields as $f) {
            if (array_key_exists($f, $data)) {
                $updates[] = "{$f} = ?";
                $values[] = $data[$f];
            }
        }
        if ($updates) {
            $values[] = $id;
            $pdo->prepare('UPDATE customers SET ' . implode(', ', $updates) . ' WHERE id = ?')->execute($values);
        }
        $stmt->execute([$id]);
        Response::json(['customer' => $stmt->fetch()]);
    }

    public static function delete(int $id): void
    {
        Rbac::requirePermission('customers');
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT id FROM customers WHERE id = ?');
        $stmt->execute([$id]);
        if (!$stmt->fetch()) {
            Response::error('Customer not found', 404);
        }
        // Keep sale history; detach customer from past sales.
        $pdo->prepare('UPDATE sales SET customer_id = NULL WHERE customer_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM customers WHERE id = ?')->execute([$id]);
        Response::json(['ok' => true]);
    }
}

<?php
declare(strict_types=1);

namespace Pos\Controllers;

use PDO;
use Pos\Database;
use Pos\Request;
use Pos\Response;
use Pos\Rbac;
use Pos\Settings;

final class SalesController
{
    public static function checkout(): void
    {
        Rbac::requireLogin();
        $data = Request::json();
        $items = $data['items'] ?? [];
        $paymentMethod = $data['payment_method'] ?? 'M-Pesa';
        $customerId = $data['customer_id'] ?? null;
        $mpesaCode = trim((string) ($data['mpesa_code'] ?? ''));
        $mpesaCode = $mpesaCode !== '' ? $mpesaCode : null;
        $delivery = (float) ($data['delivery'] ?? 0);
        if ($delivery < 0) {
            $delivery = 0.0;
        }

        if (!$items) {
            Response::error('Cart is empty', 400);
        }

        $pdo = Database::pdo();
        self::ensureSaleColumns($pdo);
        $pdo->beginTransaction();
        try {
            $subtotal = 0.0;
            $validated = [];

            foreach ($items as $item) {
                $productId = $item['product_id'] ?? null;
                $qty = (int) ($item['quantity'] ?? 1);
                $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ?');
                $stmt->execute([$productId]);
                $row = $stmt->fetch();
                if (!$row) {
                    throw new \RuntimeException("Product {$productId} not found");
                }
                if ((int) $row['stock'] < $qty) {
                    throw new \RuntimeException("Insufficient stock for {$row['description']}");
                }
                $unitPrice = $row['sell_price'] !== null ? (float) $row['sell_price'] : (float) $row['price'];
                $unitCost = (float) ($row['price'] ?? 0);
                $subtotal += $unitPrice * $qty;
                $validated[] = [
                    'product_id' => $productId,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'unit_cost' => $unitCost,
                    'name' => $row['description'],
                ];
            }

            $settings = Settings::load();
            $taxRate = ((float) ($settings['tax_rate'] ?? 16)) / 100;
            $tax = round($subtotal * $taxRate, 2);
            $total = round($subtotal + $tax, 2);
            $receiptNo = 'KC-' . gmdate('Ymd-His');
            $staffId = $_SESSION['staff_id'] ?? null;

            $pdo->prepare(
                'INSERT INTO sales (receipt_no, staff_id, customer_id, subtotal, tax, total, payment_method, mpesa_code, delivery)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([$receiptNo, $staffId, $customerId, $subtotal, $tax, $total, $paymentMethod, $mpesaCode, $delivery]);
            $saleId = (int) $pdo->lastInsertId();

            foreach ($validated as $item) {
                $pdo->prepare(
                    'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost) VALUES (?, ?, ?, ?, ?)'
                )->execute([$saleId, $item['product_id'], $item['quantity'], $item['unit_price'], $item['unit_cost']]);
                $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?')
                    ->execute([$item['quantity'], $item['product_id']]);
            }

            if ($customerId) {
                $points = (int) floor($total / 100);
                $pdo->prepare(
                    'UPDATE customers SET total_spent = total_spent + ?, visits = visits + 1,
                     loyalty_points = loyalty_points + ? WHERE id = ?'
                )->execute([$total, $points, $customerId]);
            }

            $pdo->commit();
        } catch (\RuntimeException $e) {
            $pdo->rollBack();
            Response::error($e->getMessage(), 400);
        }

        $stmt = $pdo->prepare('SELECT * FROM sales WHERE id = ?');
        $stmt->execute([$saleId]);
        $sale = $stmt->fetch();
        $itemsStmt = $pdo->prepare(
            'SELECT si.*, p.description AS name, p.code, p.years, p.gender FROM sale_items si
             JOIN products p ON p.id = si.product_id WHERE sale_id = ?'
        );
        $itemsStmt->execute([$saleId]);

        Response::json([
            'sale' => $sale,
            'items' => $itemsStmt->fetchAll(),
            'customer' => self::fetchCustomer($pdo, $customerId),
            'loyalty_points_earned' => $customerId ? (int) floor($total / 100) : 0,
        ]);
    }

    public static function list(): void
    {
        Rbac::requireLogin();
        $limit = min((int) ($_GET['limit'] ?? 100), 500);
        $pdo = Database::pdo();
        self::ensureSaleColumns($pdo);
        $sales = $pdo->query(
            "SELECT * FROM sales ORDER BY datetime(created_at) DESC, id DESC LIMIT {$limit}"
        )->fetchAll();
        $result = [];
        foreach ($sales as $sale) {
            $itemsStmt = $pdo->prepare(
                'SELECT si.*, p.description AS name, p.code, p.years, p.gender
                 FROM sale_items si JOIN products p ON p.id = si.product_id WHERE sale_id = ?'
            );
            $itemsStmt->execute([$sale['id']]);
            $items = $itemsStmt->fetchAll();
            $costTotal = 0.0;
            foreach ($items as $item) {
                $costTotal += ((float) ($item['unit_cost'] ?? 0)) * ((int) ($item['quantity'] ?? 0));
            }
            $delivery = (float) ($sale['delivery'] ?? 0);
            $revenue = (float) ($sale['subtotal'] ?? 0);
            $result[] = [
                'sale' => $sale,
                'items' => $items,
                'customer' => self::fetchCustomer($pdo, $sale['customer_id'] ?? null),
                'cost_total' => $costTotal,
                'profit' => round($revenue - $costTotal - $delivery, 2),
            ];
        }
        Response::json(['sales' => $result]);
    }

    public static function get(int $saleId): void
    {
        Rbac::requireLogin();
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM sales WHERE id = ?');
        $stmt->execute([$saleId]);
        $sale = $stmt->fetch();
        if (!$sale) {
            Response::error('Sale not found', 404);
        }
        $itemsStmt = $pdo->prepare(
            'SELECT si.*, p.description AS name, p.code, p.years, p.gender FROM sale_items si
             JOIN products p ON p.id = si.product_id WHERE sale_id = ?'
        );
        $itemsStmt->execute([$saleId]);
        Response::json([
            'sale' => $sale,
            'items' => $itemsStmt->fetchAll(),
            'customer' => self::fetchCustomer($pdo, $sale['customer_id'] ?? null),
        ]);
    }

    public static function ensureSaleColumnsPublic(PDO $pdo): void
    {
        self::ensureSaleColumns($pdo);
    }

    public static function fetchCustomer(PDO $pdo, $customerId): ?array
    {
        if (!$customerId) {
            return null;
        }
        $stmt = $pdo->prepare('SELECT id, name, phone, email FROM customers WHERE id = ?');
        $stmt->execute([$customerId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    private static function ensureSaleColumns(PDO $pdo): void
    {
        $cols = $pdo->query('PRAGMA table_info(sales)')->fetchAll();
        $names = array_column($cols, 'name');
        if (!in_array('mpesa_code', $names, true)) {
            $pdo->exec('ALTER TABLE sales ADD COLUMN mpesa_code TEXT');
        }
        if (!in_array('delivery', $names, true)) {
            $pdo->exec('ALTER TABLE sales ADD COLUMN delivery REAL DEFAULT 0');
        }
        $itemCols = $pdo->query('PRAGMA table_info(sale_items)')->fetchAll();
        $itemNames = array_column($itemCols, 'name');
        if (!in_array('unit_cost', $itemNames, true)) {
            $pdo->exec('ALTER TABLE sale_items ADD COLUMN unit_cost REAL DEFAULT 0');
        }
    }
}

final class DashboardController
{
    public static function stats(): void
    {
        Rbac::requirePermission('dashboard');
        $pdo = Database::pdo();

        $today = $pdo->query(
            "SELECT COALESCE(SUM(total), 0) as total, COUNT(*) as count FROM sales WHERE date(created_at) = date('now')"
        )->fetch();
        $month = $pdo->query(
            "SELECT COALESCE(SUM(total), 0) as total FROM sales WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')"
        )->fetch();
        $lowStock = $pdo->query(
            'SELECT COUNT(*) as count FROM products WHERE stock <= 10 AND active = 1'
        )->fetch();
        $totalStock = $pdo->query(
            'SELECT COALESCE(SUM(stock), 0) as units, COUNT(DISTINCT gender) as cats FROM products WHERE active = 1'
        )->fetch();
        $totalSales = $pdo->query('SELECT COUNT(*) as count FROM sales')->fetch();
        $customerCount = $pdo->query('SELECT COUNT(*) as count FROM customers')->fetch();
        $topProducts = $pdo->query(
            'SELECT p.description AS name, p.image_url, SUM(si.quantity) as qty,
                    SUM(si.quantity * si.unit_price) as revenue
             FROM sale_items si JOIN products p ON p.id = si.product_id
             GROUP BY p.id ORDER BY revenue DESC LIMIT 5'
        )->fetchAll();
        $categories = $pdo->query(
            'SELECT p.gender AS category, SUM(si.quantity * si.unit_price) as revenue
             FROM sale_items si JOIN products p ON p.id = si.product_id
             GROUP BY p.gender ORDER BY revenue DESC'
        )->fetchAll();

        SalesController::ensureSaleColumnsPublic($pdo);

        $monthDelivery = $pdo->query(
            "SELECT COALESCE(SUM(delivery), 0) as total FROM sales WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')"
        )->fetch();
        $monthCogs = $pdo->query(
            "SELECT COALESCE(SUM(si.quantity * COALESCE(si.unit_cost, p.price, 0)), 0) as total
             FROM sale_items si
             JOIN sales s ON s.id = si.sale_id
             JOIN products p ON p.id = si.product_id
             WHERE strftime('%Y-%m', s.created_at) = strftime('%Y-%m', 'now')"
        )->fetch();
        $monthSubtotal = $pdo->query(
            "SELECT COALESCE(SUM(subtotal), 0) as total FROM sales WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')"
        )->fetch();
        $monthProfit = round(
            (float) $monthSubtotal['total'] - (float) $monthCogs['total'] - (float) $monthDelivery['total'],
            2
        );

        $recentRows = $pdo->query(
            'SELECT * FROM sales ORDER BY datetime(created_at) DESC, id DESC LIMIT 40'
        )->fetchAll();
        $recentSales = [];
        foreach ($recentRows as $sale) {
            $itemsStmt = $pdo->prepare(
                'SELECT si.*, p.description AS name, p.code, p.years, p.gender
                 FROM sale_items si JOIN products p ON p.id = si.product_id WHERE sale_id = ?'
            );
            $itemsStmt->execute([$sale['id']]);
            $items = $itemsStmt->fetchAll();
            $costTotal = 0.0;
            foreach ($items as $item) {
                $costTotal += ((float) ($item['unit_cost'] ?? 0)) * ((int) ($item['quantity'] ?? 0));
            }
            $delivery = (float) ($sale['delivery'] ?? 0);
            $revenue = (float) ($sale['subtotal'] ?? 0);
            $recentSales[] = [
                'sale' => $sale,
                'items' => $items,
                'customer' => SalesController::fetchCustomer($pdo, $sale['customer_id'] ?? null),
                'cost_total' => $costTotal,
                'profit' => round($revenue - $costTotal - $delivery, 2),
            ];
        }

        Response::json([
            'today' => ['total' => (float) $today['total'], 'count' => (int) $today['count']],
            'month' => [
                'total' => (float) $month['total'],
                'delivery' => (float) $monthDelivery['total'],
                'cogs' => (float) $monthCogs['total'],
                'profit' => $monthProfit,
            ],
            'total_sales' => (int) $totalSales['count'],
            'low_stock_count' => (int) $lowStock['count'],
            'customer_count' => (int) $customerCount['count'],
            'total_stock_units' => (int) $totalStock['units'],
            'category_count' => (int) $totalStock['cats'],
            'top_products' => $topProducts,
            'categories' => $categories,
            'recent_sales' => $recentSales,
        ]);
    }
}

final class SettingsController
{
    public static function get(): void
    {
        // Cashiers need tax_rate / store info on POS (loaded with products).
        // Editing settings remains manager-only via update().
        Rbac::requireLogin();
        $settings = Settings::load();
        Response::json(['settings' => Settings::publicResponse($settings)]);
    }

    public static function update(): void
    {
        Rbac::requirePermission('settings');
        $data = Request::json();
        $pdo = Database::pdo();
        foreach ($data as $key => $value) {
            if ($key === 'smtp_password_configured') {
                continue;
            }
            if ($key === 'smtp_app_password') {
                $text = trim((string) $value);
                if ($text === '' || $text === '********') {
                    continue;
                }
            }
            $pdo->prepare(
                'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?'
            )->execute([$key, (string) $value, (string) $value]);
        }
        $settings = Settings::load();
        Response::json(['ok' => true, 'settings' => Settings::publicResponse($settings)]);
    }
}

final class InventoryController
{
    public static function receive(): void
    {
        $staff = Rbac::requirePermission('inventory');
        $data = Request::json();
        $items = $data['items'] ?? [];
        if (!$items) {
            Response::error('No items to receive', 400);
        }
        $pdo = Database::pdo();
        $received = [];
        foreach ($items as $entry) {
            $productId = (int) ($entry['product_id'] ?? 0);
            $quantity = (int) ($entry['quantity'] ?? 0);
            if ($productId <= 0 || $quantity <= 0) {
                continue;
            }
            $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ? AND active = 1');
            $stmt->execute([$productId]);
            $row = $stmt->fetch();
            if (!$row) {
                continue;
            }
            $newStock = (int) $row['stock'] + $quantity;
            $pdo->prepare('UPDATE products SET stock = ? WHERE id = ?')->execute([$newStock, $productId]);
            $pdo->prepare(
                'INSERT INTO stock_movements (product_id, delta, reason, staff_id) VALUES (?, ?, ?, ?)'
            )->execute([$productId, $quantity, 'receive', $staff['id']]);
            $stmt->execute([$productId]);
            $received[] = [
                'product_id' => $productId,
                'quantity' => $quantity,
                'stock' => $newStock,
                'product' => $stmt->fetch(),
            ];
        }
        if (!$received) {
            Response::error('No valid items received', 400);
        }
        Response::json(['ok' => true, 'received' => $received]);
    }
}

final class OpsController
{
    public static function proxy(string $path = ''): void
    {
        if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
            http_response_code(204);
            header('Access-Control-Allow-Origin: *');
            header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, X-OPS-PWA-Version');
            header('Access-Control-Allow-Private-Network: true');
            exit;
        }

        $target = OPS_DEVICE_SERVICE_URL . ($path !== '' ? '/' . $path : '');
        if (!empty($_SERVER['QUERY_STRING'])) {
            $target .= '?' . $_SERVER['QUERY_STRING'];
        }

        $headers = ['Content-Type: ' . ($_SERVER['CONTENT_TYPE'] ?? 'application/json')];
        if (!empty($_SERVER['HTTP_X_OPS_PWA_VERSION'])) {
            $headers[] = 'X-OPS-PWA-Version: ' . $_SERVER['HTTP_X_OPS_PWA_VERSION'];
        }

        $body = in_array($_SERVER['REQUEST_METHOD'], ['POST', 'PUT', 'DELETE'], true)
            ? file_get_contents('php://input') : null;

        $ch = curl_init($target);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $_SERVER['REQUEST_METHOD'],
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_POSTFIELDS => $body,
        ]);
        $response = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: 'application/json';
        $err = curl_error($ch);
        curl_close($ch);

        if ($response === false) {
            Response::json([
                'ok' => false,
                'error' => [
                    'code' => 'SERVICE_NOT_RUNNING',
                    'message' => 'OPS Device Service not running on this computer',
                    'detail' => $err,
                ],
            ], 503);
        }

        http_response_code($code ?: 200);
        header('Content-Type: ' . $contentType);
        header('Access-Control-Allow-Origin: *');
        header('Access-Control-Allow-Private-Network: true');
        echo $response;
        exit;
    }
}

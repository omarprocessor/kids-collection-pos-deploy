<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config.php';

spl_autoload_register(function (string $class): void {
    if (!str_starts_with($class, 'Pos\\')) {
        return;
    }
    $path = dirname(__DIR__) . '/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
    if (is_file($path)) {
        require_once $path;
    }
});

foreach (glob(dirname(__DIR__) . '/src/Controllers/*.php') ?: [] as $controllerFile) {
    require_once $controllerFile;
}

use Pos\Response;

session_name(SESSION_NAME);
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

Response::cors();
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
// Strip /api prefix when routed through api/index.php
if (str_starts_with($uri, '/api/index.php')) {
    $uri = '/api' . (str_contains($uri, '?') ? '' : '');
}
// When rewrite sends to api/index.php, REQUEST_URI may be /api/health or full path
if (preg_match('#^/api(?:/index\.php)?(.*)$#', $uri, $m)) {
    $uri = '/api' . ($m[1] ?: '');
}

// OPS device proxy (not under /api)
if (str_starts_with($uri, '/ops-local')) {
    $opsPath = ltrim(substr($uri, strlen('/ops-local')), '/');
    Pos\Controllers\OpsController::proxy($opsPath);
}

$routes = [
    'GET /api/health' => [Pos\Controllers\HealthController::class, 'health'],

    'GET /api/auth/staff-login' => [Pos\Controllers\AuthController::class, 'staffLogin'],
    'POST /api/auth/login' => [Pos\Controllers\AuthController::class, 'login'],
    'POST /api/auth/logout' => [Pos\Controllers\AuthController::class, 'logout'],
    'GET /api/auth/me' => [Pos\Controllers\AuthController::class, 'me'],
    'GET /api/auth/staff' => [Pos\Controllers\AuthController::class, 'listStaff'],
    'POST /api/auth/staff' => [Pos\Controllers\AuthController::class, 'createStaff'],
    'GET /api/auth/password-reset-status' => [Pos\Controllers\AuthController::class, 'passwordResetStatus'],
    'POST /api/auth/forgot-password' => [Pos\Controllers\AuthController::class, 'forgotPassword'],
    'POST /api/auth/reset-password' => [Pos\Controllers\AuthController::class, 'resetPassword'],

    'GET /api/products' => [Pos\Controllers\ProductsController::class, 'list'],
    'POST /api/products' => [Pos\Controllers\ProductsController::class, 'create'],

    'GET /api/customers' => [Pos\Controllers\CustomersController::class, 'list'],
    'POST /api/customers' => [Pos\Controllers\CustomersController::class, 'create'],

    'GET /api/sales' => [Pos\Controllers\SalesController::class, 'list'],
    'POST /api/sales/checkout' => [Pos\Controllers\SalesController::class, 'checkout'],

    'GET /api/dashboard' => [Pos\Controllers\DashboardController::class, 'stats'],

    'GET /api/settings' => [Pos\Controllers\SettingsController::class, 'get'],
    'PUT /api/settings' => [Pos\Controllers\SettingsController::class, 'update'],

    'POST /api/inventory/receive' => [Pos\Controllers\InventoryController::class, 'receive'],
];

$key = $method . ' ' . $uri;
if (isset($routes[$key])) {
    [$class, $action] = $routes[$key];
    $class::$action();
}

// Parameterized routes
if (preg_match('#^GET /api/products/(\d+)$#', $key, $m)) {
    Pos\Controllers\ProductsController::get((int) $m[1]);
}
if (preg_match('#^PUT /api/products/(\d+)$#', $key, $m)) {
    Pos\Controllers\ProductsController::update((int) $m[1]);
}
if (preg_match('#^PATCH /api/products/(\d+)/stock$#', $key, $m)) {
    Pos\Controllers\ProductsController::patchStock((int) $m[1]);
}
if (preg_match('#^DELETE /api/products/(\d+)$#', $key, $m)) {
    Pos\Controllers\ProductsController::delete((int) $m[1]);
}
if (preg_match('#^GET /api/customers/(\d+)$#', $key, $m)) {
    Pos\Controllers\CustomersController::get((int) $m[1]);
}
if (preg_match('#^PUT /api/customers/(\d+)$#', $key, $m)) {
    Pos\Controllers\CustomersController::update((int) $m[1]);
}
if (preg_match('#^DELETE /api/customers/(\d+)$#', $key, $m)) {
    Pos\Controllers\CustomersController::delete((int) $m[1]);
}
if (preg_match('#^GET /api/sales/(\d+)$#', $key, $m)) {
    Pos\Controllers\SalesController::get((int) $m[1]);
}
if (preg_match('#^PUT /api/auth/staff/(\d+)$#', $key, $m)) {
    Pos\Controllers\AuthController::updateStaff((int) $m[1]);
}
if (preg_match('#^DELETE /api/auth/staff/(\d+)$#', $key, $m)) {
    Pos\Controllers\AuthController::deactivateStaff((int) $m[1]);
}

Response::error('Not found', 404);

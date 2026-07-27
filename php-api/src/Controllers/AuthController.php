<?php
declare(strict_types=1);

namespace Pos\Controllers;

use Pos\Database;
use Pos\Request;
use Pos\Response;
use Pos\Rbac;
use Pos\Settings;
use PDO;

final class HealthController
{
    public static function health(): void
    {
        Response::json(['status' => 'ok', 'service' => 'kids-collection-pos']);
    }
}

final class AuthController
{
    private const VALID_ROLES = ['manager', 'cashier', 'stock'];

    public static function staffLogin(): void
    {
        $rows = Database::pdo()->query(
            'SELECT id, name, role, avatar_url FROM staff WHERE active = 1 ORDER BY name'
        )->fetchAll();
        $staff = array_map(fn ($r) => [
            'id' => (int) $r['id'],
            'name' => $r['name'],
            'role' => $r['role'],
            'avatar_url' => $r['avatar_url'],
        ], $rows);
        Response::json(['staff' => $staff], 200, self::noCache());
    }

    public static function login(): void
    {
        $data = Request::json();
        $pin = trim((string) ($data['pin'] ?? ''));
        $staffId = (int) ($data['staff_id'] ?? 1);

        if (strlen($pin) < 4) {
            Response::error('PIN must be 4 digits', 400);
        }

        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM staff WHERE id = ? AND active = 1');
        $stmt->execute([$staffId]);
        $row = $stmt->fetch();

        if (!$row || !Database::verifyStaffPin($row, $pin)) {
            Response::error('Invalid PIN', 401);
        }

        if (empty($row['pin_hash']) || str_starts_with((string) $row['pin_hash'], 'pbkdf2:') || str_starts_with((string) $row['pin_hash'], 'scrypt:')) {
            $pdo->prepare('UPDATE staff SET pin_hash = ? WHERE id = ?')
                ->execute([Database::hashPin($pin), $staffId]);
        }

        $stmt = $pdo->prepare('SELECT * FROM staff WHERE id = ?');
        $stmt->execute([$staffId]);
        $updated = $stmt->fetch();
        $staff = self::staffResponse($updated);
        $token = bin2hex(random_bytes(16));
        $_SESSION['staff_id'] = $staff['id'];
        $_SESSION['token'] = $token;
        Response::json(['token' => $token, 'staff' => $staff]);
    }

    public static function logout(): void
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
        }
        session_destroy();
        Response::json(['ok' => true]);
    }

    public static function me(): void
    {
        $staff = Rbac::getCurrentStaff();
        if (!$staff) {
            $_SESSION = [];
            Response::json(['staff' => null]);
        }
        Response::json(['staff' => $staff]);
    }

    public static function listStaff(): void
    {
        Rbac::requirePermission('staff');
        $rows = Database::pdo()->query(
            'SELECT id, name, role, email, avatar_url, active FROM staff ORDER BY name'
        )->fetchAll();
        Response::json(['staff' => array_map([self::class, 'staffResponse'], $rows)]);
    }

    public static function createStaff(): void
    {
        Rbac::requirePermission('staff');
        $data = Request::json();
        $name = trim((string) ($data['name'] ?? ''));
        $role = Rbac::normalizeRole($data['role'] ?? 'cashier');
        $pin = trim((string) ($data['pin'] ?? ''));
        $email = trim((string) ($data['email'] ?? '')) ?: null;

        if ($name === '') {
            Response::error('Name is required', 400);
        }
        if (strlen($pin) < 4) {
            Response::error('PIN must be at least 4 digits', 400);
        }
        if (!in_array($role, self::VALID_ROLES, true)) {
            Response::error('Role must be one of: manager, cashier, stock', 400);
        }

        $pdo = Database::pdo();
        $pdo->prepare(
            'INSERT INTO staff (name, role, pin, pin_hash, email, avatar_url, active) VALUES (?, ?, ?, ?, ?, ?, 1)'
        )->execute([
            $name,
            ucfirst($role === 'stock' ? 'Stock' : ($role === 'manager' ? 'Manager' : 'Cashier')),
            $pin,
            Database::hashPin($pin),
            $email,
            $data['avatar_url'] ?? null,
        ]);
        $id = (int) $pdo->lastInsertId();
        $stmt = $pdo->prepare('SELECT * FROM staff WHERE id = ?');
        $stmt->execute([$id]);
        Response::json(['staff' => self::staffResponse($stmt->fetch())], 201);
    }

    public static function updateStaff(int $staffId): void
    {
        Rbac::requirePermission('staff');
        $data = Request::json();
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM staff WHERE id = ?');
        $stmt->execute([$staffId]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Staff not found', 404);
        }

        $role = Rbac::normalizeRole($data['role'] ?? $row['role']);
        if (!in_array($role, self::VALID_ROLES, true)) {
            Response::error('Role must be one of: manager, cashier, stock', 400);
        }

        $name = trim((string) ($data['name'] ?? $row['name']));
        $email = array_key_exists('email', $data) ? (trim((string) $data['email']) ?: null) : $row['email'];
        $active = array_key_exists('active', $data) ? ($data['active'] ? 1 : 0) : $row['active'];
        $avatarUrl = $data['avatar_url'] ?? $row['avatar_url'];
        $pinPlain = $row['pin'];
        $pinHash = $row['pin_hash'];

        if (!empty($data['pin'])) {
            $pinPlain = trim((string) $data['pin']);
            if (strlen($pinPlain) < 4) {
                Response::error('PIN must be at least 4 digits', 400);
            }
            $pinHash = Database::hashPin($pinPlain);
        }

        $roleTitle = match ($role) {
            'manager' => 'Manager',
            'stock' => 'Stock',
            default => 'Cashier',
        };

        $pdo->prepare(
            'UPDATE staff SET name = ?, role = ?, pin = ?, pin_hash = ?, email = ?, avatar_url = ?, active = ? WHERE id = ?'
        )->execute([$name, $roleTitle, $pinPlain, $pinHash, $email, $avatarUrl, $active, $staffId]);

        $stmt->execute([$staffId]);
        Response::json(['staff' => self::staffResponse($stmt->fetch())]);
    }

    public static function deactivateStaff(int $staffId): void
    {
        Rbac::requirePermission('staff');
        if (($_SESSION['staff_id'] ?? null) == $staffId) {
            Response::error('You cannot deactivate your own account', 400);
        }
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT id FROM staff WHERE id = ?');
        $stmt->execute([$staffId]);
        if (!$stmt->fetch()) {
            Response::error('Staff not found', 404);
        }
        $pdo->prepare('UPDATE staff SET active = 0 WHERE id = ?')->execute([$staffId]);
        Response::json(['ok' => true]);
    }

    public static function passwordResetStatus(): void
    {
        Response::json(['enabled' => Settings::passwordResetAvailable()]);
    }

    public static function forgotPassword(): void
    {
        $data = Request::json();
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        if ($email === '') {
            Response::error('Email is required', 400);
        }
        $msg = 'If that email is registered, a reset link has been sent.';
        $pdo = Database::pdo();
        $stmt = $pdo->prepare('SELECT * FROM staff WHERE LOWER(email) = ? AND active = 1');
        $stmt->execute([$email]);
        $row = $stmt->fetch();
        if (!$row || !Settings::passwordResetAvailable()) {
            Response::json(['ok' => true, 'message' => $msg]);
        }
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $expires = gmdate('c', time() + 3600);
        $pdo->prepare('INSERT INTO password_reset_tokens (staff_id, token, expires_at) VALUES (?, ?, ?)')
            ->execute([$row['id'], $token, $expires]);
        try {
            EmailService::sendPasswordReset($email, $row['name'], $token);
        } catch (\Throwable $e) {
            Response::error($e->getMessage(), 503);
        }
        Response::json(['ok' => true, 'message' => $msg]);
    }

    public static function resetPassword(): void
    {
        $data = Request::json();
        $token = trim((string) ($data['token'] ?? ''));
        $pin = trim((string) ($data['pin'] ?? ''));
        if ($token === '') {
            Response::error('Reset token is required', 400);
        }
        if (strlen($pin) < 4) {
            Response::error('PIN must be at least 4 digits', 400);
        }
        $pdo = Database::pdo();
        $stmt = $pdo->prepare(
            'SELECT t.*, s.id AS staff_id FROM password_reset_tokens t
             JOIN staff s ON s.id = t.staff_id
             WHERE t.token = ? AND t.used = 0 AND s.active = 1'
        );
        $stmt->execute([$token]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Invalid or expired reset link', 400);
        }
        $expires = strtotime($row['expires_at']);
        if ($expires === false || time() > $expires) {
            Response::error('Invalid or expired reset link', 400);
        }
        $hash = Database::hashPin($pin);
        $pdo->prepare('UPDATE staff SET pin = ?, pin_hash = ? WHERE id = ?')->execute([$pin, $hash, $row['staff_id']]);
        $pdo->prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?')->execute([$row['id']]);
        Response::json(['ok' => true, 'message' => 'PIN updated. You can sign in now.']);
    }

    private static function staffResponse(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'role' => $row['role'],
            'role_key' => Rbac::normalizeRole($row['role']),
            'email' => $row['email'] ?? null,
            'avatar_url' => $row['avatar_url'] ?? null,
            'active' => (bool) ($row['active'] ?? 1),
            'permissions' => Rbac::permissionsForRole($row['role']),
        ];
    }

    private static function noCache(): array
    {
        return [
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
        ];
    }
}

final class EmailService
{
    public static function sendPasswordReset(string $to, string $name, string $token): void
    {
        if (!Settings::passwordResetAvailable()) {
            throw new \RuntimeException('PIN reset email is not configured.');
        }
        $settings = Settings::load();
        $appUrl = rtrim($settings['app_url'] ?? '', '/');
        $resetUrl = "{$appUrl}/reset-password?token={$token}";
        $subject = 'Kids Collection POS — Reset your PIN';
        $body = "Hello {$name},\n\nReset your PIN: {$resetUrl}\n\nExpires in 1 hour.\n";
        $from = trim($settings['smtp_from'] ?? '') ?: trim($settings['smtp_user'] ?? '');
        if (!@mail($to, $subject, $body, "From: {$from}\r\n")) {
            throw new \RuntimeException('Failed to send email. Check SMTP settings.');
        }
    }
}

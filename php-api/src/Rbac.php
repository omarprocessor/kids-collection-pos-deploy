<?php
declare(strict_types=1);

namespace Pos;

final class Rbac
{
    private const ROLE_PERMISSIONS = [
        'manager' => ['pos', 'inventory', 'customers', 'dashboard', 'settings', 'staff', 'sales'],
        'cashier' => ['pos', 'customers', 'sales'],
        'stock' => ['inventory', 'pos'],
    ];

    private const ROLE_ALIASES = [
        'manager' => 'manager',
        'admin' => 'manager',
        'cashier' => 'cashier',
        'stock' => 'stock',
        'stock clerk' => 'stock',
        'stock_clerk' => 'stock',
    ];

    public static function normalizeRole(?string $role): string
    {
        $key = strtolower(trim($role ?? 'cashier'));
        if (isset(self::ROLE_ALIASES[$key])) {
            return self::ROLE_ALIASES[$key];
        }
        return isset(self::ROLE_PERMISSIONS[$key]) ? $key : 'cashier';
    }

    public static function permissionsForRole(?string $role): array
    {
        $key = self::normalizeRole($role);
        $perms = self::ROLE_PERMISSIONS[$key] ?? self::ROLE_PERMISSIONS['cashier'];
        sort($perms);
        return $perms;
    }

    public static function getCurrentStaff(): ?array
    {
        $staffId = $_SESSION['staff_id'] ?? null;
        if (!$staffId) {
            return null;
        }
        $stmt = Database::pdo()->prepare(
            'SELECT id, name, role, email, avatar_url, active FROM staff WHERE id = ? AND active = 1'
        );
        $stmt->execute([$staffId]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $row['role_key'] = self::normalizeRole($row['role']);
        $row['permissions'] = self::permissionsForRole($row['role']);
        $row['active'] = (bool) $row['active'];
        return $row;
    }

    public static function staffHasPermission(?array $staff, string $permission): bool
    {
        if (!$staff) {
            return false;
        }
        return in_array($permission, self::permissionsForRole($staff['role'] ?? ''), true);
    }

    public static function requireLogin(): array
    {
        $staff = self::getCurrentStaff();
        if (!$staff) {
            Response::error('Authentication required', 401);
        }
        return $staff;
    }

    public static function requirePermission(string $permission): array
    {
        $staff = self::requireLogin();
        if (!self::staffHasPermission($staff, $permission)) {
            Response::error('Permission denied', 403);
        }
        return $staff;
    }

    /** @param list<string> $permissions */
    public static function requireAnyPermission(array $permissions): array
    {
        $staff = self::requireLogin();
        foreach ($permissions as $permission) {
            if (self::staffHasPermission($staff, $permission)) {
                return $staff;
            }
        }
        Response::error('Permission denied', 403);
    }
}

<?php
declare(strict_types=1);

namespace Pos;

use PDO;

final class Database
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            if (!is_file(DATABASE_PATH)) {
                throw new \RuntimeException('Database not found: ' . DATABASE_PATH);
            }
            self::$pdo = new PDO('sqlite:' . DATABASE_PATH, null, null, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            self::$pdo->exec('PRAGMA foreign_keys = ON');
        }
        return self::$pdo;
    }

    public static function rowToDict(?array $row): ?array
    {
        return $row ?: null;
    }

    public static function verifyStaffPin(array $row, string $pin): bool
    {
        $pinHash = (string) ($row['pin_hash'] ?? '');
        if ($pinHash !== '') {
            if (str_starts_with($pinHash, 'pbkdf2:') || str_starts_with($pinHash, 'scrypt:')) {
                if (str_starts_with($pinHash, 'pbkdf2:')) {
                    return self::verifyWerkzeugPbkdf2($pin, $pinHash);
                }
                if (($row['pin'] ?? '') === $pin) {
                    return true;
                }
                return self::verifyWerkzeugScrypt($pin, $pinHash);
            }
            $info = password_get_info($pinHash);
            if ($info['algo'] !== null && $info['algo'] !== 0) {
                return password_verify($pin, $pinHash);
            }
        }
        return ($row['pin'] ?? '') === $pin;
    }

    public static function hashPin(string $pin): string
    {
        return password_hash($pin, PASSWORD_DEFAULT);
    }

    /** Werkzeug pbkdf2:sha256 format from Flask backend */
    private static function verifyWerkzeugPbkdf2(string $password, string $hash): bool
    {
        if (!str_starts_with($hash, 'pbkdf2:')) {
            return false;
        }
        $parts = explode('$', $hash, 3);
        if (count($parts) !== 3) {
            return false;
        }
        [$method, $salt, $digestHex] = $parts;
        $methodParts = explode(':', $method);
        if (count($methodParts) !== 3 || $methodParts[1] !== 'sha256') {
            return false;
        }
        $iterations = (int) $methodParts[2];
        $calc = hash_pbkdf2('sha256', $password, $salt, $iterations, 0, true);
        return hash_equals($digestHex, bin2hex($calc));
    }

    /** Werkzeug scrypt format (scrypt:n:r:p$salt$hex) when ext is available */
    private static function verifyWerkzeugScrypt(string $password, string $hash): bool
    {
        if (!str_starts_with($hash, 'scrypt:')) {
            return false;
        }
        $parts = explode('$', $hash, 3);
        if (count($parts) !== 3) {
            return false;
        }
        [$method, $salt, $digestHex] = $parts;
        $methodParts = explode(':', $method);
        if (count($methodParts) !== 4 || $methodParts[0] !== 'scrypt') {
            return false;
        }
        $n = (int) $methodParts[1];
        $r = (int) $methodParts[2];
        $p = (int) $methodParts[3];
        if ($n <= 0 || $r <= 0 || $p <= 0) {
            return false;
        }
        if (!function_exists('sodium_memcmp')) {
            return false;
        }
        // Prefer hash() scrypt when compiled in (some PHP builds).
        if (in_array('scrypt', hash_algos(), true)) {
            $calc = hash('scrypt', $password, [
                'salt' => $salt,
                'N' => $n,
                'r' => $r,
                'p' => $p,
                'memory_cost' => 132 * $n * $r * $p,
            ]);
            return $calc !== false && hash_equals($digestHex, $calc);
        }
        return false;
    }
}

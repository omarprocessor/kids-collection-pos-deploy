<?php
declare(strict_types=1);

namespace Pos;

final class Settings
{
    public const DEFAULTS = [
        'store_name' => 'Kids Collection',
        'store_location' => 'Valley Arcade, Nairobi',
        'store_phone' => '+254 700 000 000',
        'store_email' => 'hello@kidscollection.co.ke',
        'currency' => 'KES',
        'tax_rate' => '16',
        'mpesa_enabled' => 'true',
        'mpesa_paybill' => '247247',
        'mpesa_account' => 'KidsCollection',
        'receipt_footer' => 'Exchange within 7 days with valid receipt. No refunds.',
        'loyalty_rate' => '1',
        'password_reset_enabled' => 'false',
        'smtp_host' => 'smtp.gmail.com',
        'smtp_port' => '587',
        'smtp_user' => '',
        'smtp_app_password' => '',
        'smtp_from' => '',
        'app_url' => 'http://127.0.0.1:5173',
    ];

    public static function load(): array
    {
        $pdo = Database::pdo();
        foreach (self::DEFAULTS as $key => $value) {
            $pdo->prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
                ->execute([$key, $value]);
        }
        $rows = $pdo->query('SELECT key, value FROM settings')->fetchAll();
        $settings = self::DEFAULTS;
        foreach ($rows as $row) {
            $settings[$row['key']] = $row['value'];
        }
        return $settings;
    }

    public static function publicResponse(array $settings): array
    {
        $out = $settings;
        $password = trim($out['smtp_app_password'] ?? '');
        $out['smtp_app_password'] = '';
        $out['smtp_password_configured'] = $password !== '';
        return $out;
    }

    public static function passwordResetAvailable(?array $settings = null): bool
    {
        $settings ??= self::load();
        if (($settings['password_reset_enabled'] ?? '') !== 'true') {
            return false;
        }
        return trim($settings['smtp_user'] ?? '') !== '' && trim($settings['smtp_app_password'] ?? '') !== '';
    }
}

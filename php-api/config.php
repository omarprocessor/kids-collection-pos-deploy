<?php
declare(strict_types=1);

// Path to shared SQLite DB (same file as Flask backend)
define('POS_ROOT', dirname(__DIR__));
define('DATABASE_PATH', POS_ROOT . '/server/data/pos.db');

define('SESSION_NAME', 'kidspos_session');
define('CORS_ORIGINS', getenv('CORS_ORIGINS') ?: '*');
define('OPS_DEVICE_SERVICE_URL', rtrim(getenv('OPS_DEVICE_SERVICE_URL') ?: 'http://127.0.0.1:9102', '/'));

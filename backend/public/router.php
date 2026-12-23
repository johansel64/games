<?php

declare(strict_types=1);

/**
 * Router para el servidor embebido de PHP (solo desarrollo local).
 * En producción Apache/LiteSpeed usa el .htaccess de public_html.
 */

$path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
$file = __DIR__ . $path;
if ($path !== '/' && is_file($file)) {
    return false;
}
require __DIR__ . '/index.php';

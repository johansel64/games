<?php

declare(strict_types=1);

/**
 * Game Hub · Único punto de entrada de la API REST.
 * Desarrollo local: php -S 127.0.0.1:8000 -t backend/public backend/public/router.php
 * Producción: public_html/api/index.php (el .htaccess raíz reenvía /api/* aquí).
 */

use GameHub\ApiException;
use GameHub\App;
use GameHub\Config;
use GameHub\Database;
use GameHub\Http\Request;
use GameHub\Http\Response;

// En desarrollo: backend/public/index.php -> backend/ es la carpeta del backend.
// En Hostinger: public_html/api/index.php -> api/ contiene src/ y es la carpeta del backend.
$backendDir = is_dir(__DIR__ . '/src') ? __DIR__ : dirname(__DIR__);

require $backendDir . '/src/bootstrap.php';

$config = null;

try {
    $config = Config::load($backendDir);
    $pdo = Database::connect($config->db());
    $app = new App($config, $pdo);
    $request = Request::fromGlobals();
    $data = $app->handle($request);
    Response::success($data);
} catch (ApiException $e) {
    $error = [
        'code' => $e->errorCode,
        'message' => $e->getMessage(),
    ];
    if ($e->extra !== []) {
        $error += $e->extra;
    }
    Response::send(['ok' => false, 'error' => $error], $e->status);
} catch (Throwable $e) {
    error_log(sprintf(
        '[GameHub] %s: %s en %s:%d',
        get_class($e),
        $e->getMessage(),
        $e->getFile(),
        $e->getLine()
    ));
    $debug = $config instanceof Config && $config->debug();
    Response::send([
        'ok' => false,
        'error' => [
            'code' => 'SERVER_ERROR',
            'message' => $debug
                ? 'Error interno: ' . $e->getMessage()
                : 'Ocurrió un error inesperado. Inténtalo de nuevo en un momento.',
        ],
    ], 500);
}

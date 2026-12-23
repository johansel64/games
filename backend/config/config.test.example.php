<?php

declare(strict_types=1);

/**
 * Copia este archivo como backend/config/config.test.php para ejecutar tests/api.ts
 * contra una base de datos de pruebas (nunca la de producción).
 * Luego define GAMEHUB_CONFIG con la ruta a config.test.php al iniciar el servidor de pruebas.
 */
return [
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'name' => 'gamehub_test',
        'user' => 'gamehub',
        'pass' => 'CAMBIAR',
        'charset' => 'utf8mb4',
    ],
    'app_secret' => 'test-secret-cambia-esta-cadena-por-una-larga-y-aleatoria-1234567890',
    'debug' => true,
    'rate_limits' => [
        'create_room_per_hour' => 300,
        'join_per_10_minutes' => 2000,
    ],
];

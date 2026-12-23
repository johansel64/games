<?php
/**
 * Copia este archivo como config.local.php (desarrollo local)
 * o como gamehub-config.php en la carpeta de tu dominio, junto a public_html (Hostinger).
 * Nunca subas credenciales reales al repositorio.
 *
 * En Hostinger la ruta recomendada es:
 *   /home/uXXXXXXX/domains/tudominio.com/gamehub-config.php
 *   /home/uXXXXXXX/domains/tudominio.com/public_html/  <- aquí va el contenido de public_html
 */
return [
    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'name' => 'u000000000_gamehub',
        'user' => 'u000000000_gamehub',
        'pass' => 'CAMBIA_ESTA_CONTRASENA',
        'charset' => 'utf8mb4',
    ],
    // Cadena aleatoria larga (mínimo 32 caracteres). Se usa para firmar claves de límite de peticiones.
    'app_secret' => 'cambia-esto-por-una-cadena-aleatoria-de-al-menos-64-caracteres',
    // Nunca activar en producción.
    'debug' => false,
    // Límites básicos anti-abuso por IP (la IP se guarda siempre cifrada).
    'rate_limits' => [
        'create_room_per_hour' => 30,
        'join_per_10_minutes' => 120,
    ],
];

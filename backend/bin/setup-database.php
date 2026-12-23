<?php

declare(strict_types=1);

/**
 * Crea la base de datos (si no existe) e importa backend/database/schema.sql.
 * Uso local: php backend/bin/setup-database.php
 * En Hostinger crea la base desde hPanel e importa schema.sql con phpMyAdmin.
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "Este script solo se ejecuta por línea de comandos.\n");
    exit(1);
}

require dirname(__DIR__) . '/src/bootstrap.php';

use GameHub\Config;

try {
    $config = Config::load(dirname(__DIR__));
} catch (Throwable $e) {
    fwrite(STDERR, "Error de configuración: " . $e->getMessage() . "\n");
    exit(1);
}

$db = $config->db();
$name = (string) $db['name'];
if (!preg_match('/^[A-Za-z0-9_]+$/', $name)) {
    fwrite(STDERR, "El nombre de la base contiene caracteres no permitidos.\n");
    exit(1);
}
$host = (string) $db['host'];
$port = (int) ($db['port'] ?? 3306);
$charset = (string) ($db['charset'] ?? 'utf8mb4');

try {
    $root = new PDO(
        sprintf('mysql:host=%s;port=%d;charset=%s', $host, $port, $charset),
        (string) $db['user'],
        (string) ($db['pass'] ?? ''),
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
    $exists = $root->prepare('SELECT 1 FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ? LIMIT 1');
    $exists->execute([$name]);
    if ($exists->fetchColumn() === false) {
        $root->exec("CREATE DATABASE `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        echo "Base de datos `{$name}` creada.\n";
    } else {
        echo "Base de datos `{$name}` ya existe.\n";
    }

    $pdo = new PDO(
        sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset),
        (string) $db['user'],
        (string) ($db['pass'] ?? ''),
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );

    $schema = file_get_contents(dirname(__DIR__) . '/database/schema.sql');
    if ($schema === false) {
        throw new RuntimeException('No se pudo leer database/schema.sql');
    }

    // El esquema solo contiene CREATE TABLE / INSERT ... ON DUPLICATE KEY; se separa por ';' al final de línea.
    $statements = preg_split('/;\s*(?:\r?\n|$)/', $schema) ?: [];
    $executed = 0;
    foreach ($statements as $statement) {
        $sql = trim($statement);
        if ($sql === '' || str_starts_with($sql, '--')) {
            // Quitar líneas de comentario iniciales y comprobar si queda SQL real.
            $lines = array_filter(array_map('trim', explode("\n", $sql)), static fn (string $l): bool => $l !== '' && !str_starts_with($l, '--'));
            $sql = implode("\n", $lines);
            if ($sql === '') {
                continue;
            }
        }
        $pdo->exec($sql);
        $executed++;
    }
    echo "Esquema importado ({$executed} sentencias).\n";
    $games = (int) $pdo->query('SELECT COUNT(*) FROM games')->fetchColumn();
    echo "Juegos en catálogo: {$games}.\n";
} catch (Throwable $e) {
    fwrite(STDERR, 'Error: ' . $e->getMessage() . "\n");
    exit(1);
}

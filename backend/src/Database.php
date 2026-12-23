<?php

declare(strict_types=1);

namespace GameHub;

use PDO;

final class Database
{
    private static ?PDO $pdo = null;

    /** @param array<string, mixed> $config */
    public static function connect(array $config): PDO
    {
        if (self::$pdo instanceof PDO) {
            return self::$pdo;
        }

        $host = (string) $config['host'];
        $port = (int) ($config['port'] ?? 3306);
        $name = (string) $config['name'];
        $charset = (string) ($config['charset'] ?? 'utf8mb4');
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);

        self::$pdo = new PDO($dsn, (string) $config['user'], (string) ($config['pass'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        // Todo el backend trabaja en UTC para que las fechas de MySQL y PHP coincidan.
        self::$pdo->exec("SET time_zone = '+00:00'");
        self::$pdo->exec("SET NAMES {$charset} COLLATE utf8mb4_unicode_ci");

        return self::$pdo;
    }

    public static function reset(): void
    {
        self::$pdo = null;
    }

    public static function now(): string
    {
        return gmdate('Y-m-d H:i:s');
    }

    /**
     * Ejecuta una función dentro de una transacción y revierte si algo falla.
     *
     * @template T
     * @param callable(): T $callback
     * @return T
     */
    public static function transaction(PDO $pdo, callable $callback): mixed
    {
        if ($pdo->inTransaction()) {
            return $callback();
        }
        $pdo->beginTransaction();
        try {
            $result = $callback();
            $pdo->commit();
            return $result;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    public static function nowMs(): int
    {
        return (int) floor(microtime(true) * 1000);
    }
}

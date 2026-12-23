<?php

declare(strict_types=1);

namespace GameHub\Support;

use GameHub\ApiException;
use PDO;

final class RateLimiter
{
    public function __construct(private readonly PDO $pdo, private readonly string $secret)
    {
    }

    public function assertWithin(string $bucket, string $identifier, int $limit, int $windowSeconds): void
    {
        if ($limit <= 0) {
            return;
        }
        $key = substr(hash('sha256', $bucket . '|' . $identifier . '|' . $this->secret), 0, 64);
        $cutoff = gmdate('Y-m-d H:i:s', time() - $windowSeconds);

        $stmt = $this->pdo->prepare(
            'INSERT INTO rate_limits (rate_key, hits, window_started_at)
             VALUES (?, 1, NOW())
             ON DUPLICATE KEY UPDATE
               hits = IF(window_started_at <= ?, 1, hits + 1),
               window_started_at = IF(window_started_at <= ?, NOW(), window_started_at)'
        );
        $stmt->execute([$key, $cutoff, $cutoff]);

        $stmt = $this->pdo->prepare('SELECT hits FROM rate_limits WHERE rate_key = ?');
        $stmt->execute([$key]);
        $hits = (int) $stmt->fetchColumn();

        if ($hits > $limit) {
            throw new ApiException(429, 'RATE_LIMITED', 'Demasiados intentos seguidos. Espera un momento y vuelve a probar.');
        }
    }

    public function cleanup(): void
    {
        $stmt = $this->pdo->prepare('DELETE FROM rate_limits WHERE window_started_at < DATE_SUB(NOW(), INTERVAL 2 DAY) LIMIT 200');
        $stmt->execute();
    }
}

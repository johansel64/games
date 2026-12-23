<?php

declare(strict_types=1);

namespace GameHub\Controllers;

use GameHub\Clock;
use GameHub\Http\Request;
use GameHub\Services\RoomService;
use PDO;

final class CatalogController
{
    public function __construct(private readonly PDO $pdo, private readonly RoomService $rooms)
    {
    }

    /** @return array<string, mixed> */
    public function games(): array
    {
        return ['games' => $this->rooms->catalog()];
    }

    /** @return array<string, mixed> */
    public function health(): array
    {
        $this->pdo->query('SELECT 1');
        return [
            'status' => 'ok',
            'database' => 'ok',
            'server_time' => Clock::nowMs(),
        ];
    }
}

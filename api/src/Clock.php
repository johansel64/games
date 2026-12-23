<?php

declare(strict_types=1);

namespace GameHub;

final class Clock
{
    public static function nowMs(): int
    {
        return (int) floor(microtime(true) * 1000);
    }

    public static function nowSql(): string
    {
        return gmdate('Y-m-d H:i:s');
    }

    public static function sqlAfter(int $seconds): string
    {
        return gmdate('Y-m-d H:i:s', time() + $seconds);
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Support;

final class Dates
{
    public static function iso(?string $sqlDatetime): ?string
    {
        if ($sqlDatetime === null || $sqlDatetime === '') {
            return null;
        }
        // MySQL devuelve "Y-m-d H:i:s" o "Y-m-d H:i:s.mmm"; la conexión trabaja en UTC.
        $base = substr($sqlDatetime, 0, 19);
        $date = \DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $base, new \DateTimeZone('UTC'));
        if ($date === false) {
            return null;
        }
        return $date->format('Y-m-d\TH:i:s\Z');
    }
}

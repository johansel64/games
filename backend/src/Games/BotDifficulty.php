<?php

declare(strict_types=1);

namespace GameHub\Games;

/**
 * Niveles de dificultad para el jugador controlado por la IA.
 * Se guardan en rooms.settings.bot_difficulty (sin migración SQL).
 */
final class BotDifficulty
{
    public const EASY = 'easy';
    public const NORMAL = 'normal';
    public const HARD = 'hard';

    public const ALL = [self::EASY, self::NORMAL, self::HARD];

    public static function isValid(mixed $value): bool
    {
        return is_string($value) && in_array($value, self::ALL, true);
    }

    public static function normalize(mixed $value): string
    {
        return self::isValid($value) ? (string) $value : self::NORMAL;
    }
}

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

    /**
     * Probabilidad (en %) de que la IA cometa un descuido y elija una jugada sencilla/aleatoria
     * en lugar de la mejor. Hace que Fácil sea realmente fácil, Normal asequible y Difícil exigente
     * pero no invencible.
     */
    public static function blunderPercent(string $difficulty): int
    {
        return match (self::normalize($difficulty)) {
            self::EASY => 65,
            self::HARD => 18,
            default => 42,
        };
    }

    public static function chance(int $percent): bool
    {
        if ($percent <= 0) {
            return false;
        }
        if ($percent >= 100) {
            return true;
        }
        return random_int(1, 100) <= $percent;
    }
}

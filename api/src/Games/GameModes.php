<?php

declare(strict_types=1);

namespace GameHub\Games;

/**
 * Reglas de los modos de juego: qué modo admite cada juego, equipos, torneo y liga.
 */
final class GameModes
{
    public const INDIVIDUAL = 'individual';
    public const TEAMS = 'teams';
    public const TOURNAMENT = 'tournament';
    public const LEAGUE = 'league';

    public const ALL = [self::INDIVIDUAL, self::TEAMS, self::TOURNAMENT, self::LEAGUE];

    public const TEAM_NAMES = [
        1 => 'Equipo Coral',
        2 => 'Equipo Azul',
    ];

    /** Juegos que admiten modo por equipos. */
    public const TEAMS_GAMES = [
        'piedra-papel-tijera',
        'trivia-familiar',
        'memoria',
        'dibuja-y-adivina',
        'ahorcado',
        'charadas',
        'quien-soy',
    ];

    /** Juegos de duelo 1v1 que admiten torneo eliminatorio. */
    public const TOURNAMENT_GAMES = [
        'tres-en-raya',
        'cuatro-en-linea',
        'damas',
        'ajedrez',
        'adivina-quien',
        'piedra-papel-tijera',
    ];

    /** Juegos compatibles con la liga "Todos contra todos". */
    public const LEAGUE_GAMES = [
        'piedra-papel-tijera',
        'trivia-familiar',
        'memoria',
        'dibuja-y-adivina',
        'palabras',
        'ahorcado',
        'charadas',
        'quien-soy',
    ];

    /** Juegos que tienen rival controlado por la IA ("Jugar solo contra la IA"). */
    public const BOT_GAMES = [
        'tres-en-raya',
        'cuatro-en-linea',
        'damas',
        'ajedrez',
        'piedra-papel-tijera',
        'memoria',
        'adivina-quien',
        'palabras',
        'ahorcado',
        'trivia-familiar',
    ];

    /** Puntos de liga por posición (1.º a 8.º). */
    public const LEAGUE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

    public const LEAGUE_MIN_GAMES = 2;
    public const LEAGUE_MAX_GAMES = 4;

    public static function isValid(string $mode): bool
    {
        return in_array($mode, self::ALL, true);
    }

    public static function supports(string $slug, string $mode): bool
    {
        return match ($mode) {
            self::INDIVIDUAL => true,
            self::TEAMS => in_array($slug, self::TEAMS_GAMES, true),
            self::TOURNAMENT => in_array($slug, self::TOURNAMENT_GAMES, true),
            self::LEAGUE => in_array($slug, self::LEAGUE_GAMES, true),
            default => false,
        };
    }

    /** @return list<string> */
    public static function supportedModes(string $slug): array
    {
        $modes = [];
        foreach (self::ALL as $mode) {
            if (self::supports($slug, $mode)) {
                $modes[] = $mode;
            }
        }
        return $modes;
    }

    public static function supportsBot(string $slug): bool
    {
        return in_array($slug, self::BOT_GAMES, true);
    }

    public static function teamName(int $team): string
    {
        return self::TEAM_NAMES[$team] ?? 'Equipo';
    }

    public static function tournamentSize(int $players): ?int
    {
        return in_array($players, [4, 8], true) ? $players : null;
    }

    public static function roundName(int $size, int $round): string
    {
        $rounds = $size === 8 ? 3 : 2;
        if ($round === $rounds) {
            return 'Final';
        }
        if ($round === $rounds - 1) {
            return $size === 8 ? 'Semifinal' : 'Semifinal';
        }
        return 'Cuartos de final';
    }

    public static function pointsForPosition(int $position): int
    {
        $index = max(1, $position) - 1;
        return self::LEAGUE_POINTS[$index] ?? 0;
    }
}

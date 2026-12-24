<?php

declare(strict_types=1);

namespace GameHub\Games;

interface GameEngine
{
    public function slug(): string;

    public function minPlayers(): int;

    public function maxPlayers(): int;

    /**
     * @param list<int> $playerIds
     * @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    public function initState(array $playerIds, array $options, int $nowMs): array;

    /**
     * Devuelve el estado que puede ver un jugador concreto (sin información secreta).
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function sanitizeState(array $state, int $viewerPlayerId): array;

    /**
     * Valida y aplica una acción. Lanza ApiException si la acción no es válida.
     *
     * @param array<string, mixed> $state
     * @param array<string, mixed> $action
     * @return array<string, mixed> Nuevo estado
     */
    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array;

    /** @param array<string, mixed> $state */
    public function needsAdvance(array $state, int $nowMs): bool;

    /**
     * Aplica un avance automático (tiempo agotado, fase de revelado, etc.).
     * Devuelve el nuevo estado o null si no hubo cambios.
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>|null
     */
    public function advance(array $state, int $nowMs): ?array;

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    public function onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array;

    /** @param array<string, mixed> $state */
    public function isFinished(array $state): bool;

    /**
     * Resultados finales por jugador participante.
     *
     * @param array<string, mixed> $state
     * @return list<array{player_id:int, score:int, position:int, outcome:string, details:array<string, mixed>}>
     */
    public function results(array $state): array;

    /** Indica si el motor sabe jugar turnos de un bot (modo "Jugar solo contra la IA"). */
    public function supportsBot(): bool;

    /**
     * Decide la próxima acción del bot, o null si no le toca actuar.
     * Devuelve una acción con la misma forma que enviaría un jugador (incluye "type").
     *
     * @param array<string, mixed> $state
     * @return array<string, mixed>|null
     */
    public function botAction(
        array $state,
        int $botPlayerId,
        int $nowMs,
        string $difficulty = BotDifficulty::NORMAL,
    ): ?array;
}

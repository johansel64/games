<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

final class MemoryEngine extends AbstractGame
{
    private const ICONS = ['🦊', '🐼', '🐸', '🐙', '🦁', '🐧', '🦄', '🐵'];
    public const RESOLVE_MS = 1400;
    public const BOT_FLIP_DELAY_MS = 900;

    public function slug(): string
    {
        return 'memoria';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 4;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Memoria necesita al menos 2 jugadores.');
        }
        $deck = [];
        foreach (self::ICONS as $icon) {
            $deck[] = ['icon' => $icon];
            $deck[] = ['icon' => $icon];
        }
        // Mezcla Fisher-Yates con random_int (criptográficamente seguro).
        for ($i = count($deck) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$deck[$i], $deck[$j]] = [$deck[$j], $deck[$i]];
        }
        $scores = [];
        foreach ($ids as $id) {
            $scores[$id] = 0;
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'deck' => $deck,
            'matched' => array_fill(0, count($deck), false),
            'flipped' => [],
            'seen_cards' => [],
            'resolve_at' => null,
            'turn_player_id' => $ids[0],
            'scores' => $scores,
            'last_match' => null,
            'pairs_total' => count(self::ICONS),
            'pairs_found' => 0,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $flipped = $state['flipped'];
        $flippedSet = array_fill_keys($flipped, true);
        $cards = [];
        foreach ($state['deck'] as $index => $card) {
            $isMatched = (bool) $state['matched'][$index];
            $isFlipped = isset($flippedSet[$index]);
            $visible = $isMatched || $isFlipped;
            $cards[] = [
                'icon' => $visible ? $card['icon'] : null,
                'face_up' => $visible,
                'matched' => $isMatched,
            ];
        }
        return [
            'phase' => $state['phase'],
            'player_ids' => $state['player_ids'],
            'scores' => $state['scores'],
            'turn_player_id' => $state['turn_player_id'],
            'flipped' => $state['flipped'],
            'resolve_at' => $state['resolve_at'],
            'cards' => $cards,
            'last_match' => $state['last_match'],
            'pairs_total' => $state['pairs_total'],
            'pairs_found' => $state['pairs_found'],
            'card_count' => count($state['deck']),
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        if ($this->actionType($action) !== 'flip') {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'resolve') {
            throw new ApiException(409, 'INVALID_MOVE', 'Espera a que se volteen las cartas.');
        }
        if ($state['phase'] !== 'playing') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        if ((int) $state['turn_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu turno.');
        }
        $index = $this->requireInt($action['index'] ?? null, 'Carta inválida.');
        $cardCount = count($state['deck']);
        if ($index < 0 || $index >= $cardCount) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Carta inválida.');
        }
        if ((bool) $state['matched'][$index]) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa pareja ya está encontrada.');
        }
        if (in_array($index, $state['flipped'], true)) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa carta ya está volteada.');
        }

        $state['flipped'][] = $index;
        if (!is_array($state['seen_cards'] ?? null)) {
            $state['seen_cards'] = [];
        }
        foreach ($state['flipped'] as $flippedIndex) {
            $state['seen_cards'][(int) $flippedIndex] = $state['deck'][(int) $flippedIndex]['icon'];
        }
        if (count($state['flipped']) === 1) {
            return $state;
        }

        [$first, $second] = $state['flipped'];
        if ($state['deck'][$first]['icon'] === $state['deck'][$second]['icon']) {
            $state['matched'][$first] = true;
            $state['matched'][$second] = true;
            $state['scores'][$playerId] = (int) $state['scores'][$playerId] + 1;
            $state['pairs_found'] = (int) $state['pairs_found'] + 1;
            $state['last_match'] = [
                'player_id' => $playerId,
                'indices' => [$first, $second],
                'icon' => $state['deck'][$first]['icon'],
            ];
            $state['flipped'] = [];
            $state['resolve_at'] = null;
            if ($state['pairs_found'] >= $state['pairs_total']) {
                $state['phase'] = 'finished';
                $state['turn_player_id'] = null;
            }
            return $state;
        }

        // Fallo: las cartas quedan visibles brevemente y luego se pasa el turno.
        $state['phase'] = 'resolve';
        $state['resolve_at'] = $nowMs + self::RESOLVE_MS;
        $state['last_match'] = null;
        return $state;
    }

    public function needsAdvance(array $state, int $nowMs): bool
    {
        return $state['phase'] === 'resolve'
            && is_int($state['resolve_at'])
            && $nowMs >= $state['resolve_at'];
    }

    public function advance(array $state, int $nowMs): ?array
    {
        if ($state['phase'] !== 'resolve' || !is_int($state['resolve_at']) || $nowMs < $state['resolve_at']) {
            return null;
        }
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (count($ids) < 2) {
            $state['phase'] = 'finished';
            $state['flipped'] = [];
            $state['resolve_at'] = null;
            $state['turn_player_id'] = null;
            return $state;
        }
        $state['flipped'] = [];
        $state['resolve_at'] = null;
        $state['phase'] = 'playing';
        $state['turn_player_id'] = $this->nextPlayer($ids, (int) $state['turn_player_id']);
        return $state;
    }

    public function onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $nextAfterLeaver = $this->nextPlayer($ids, $leftPlayerId);
        if (!in_array($nextAfterLeaver, $remaining, true)) {
            $nextAfterLeaver = $remaining[0] ?? 0;
        }
        $state['player_ids'] = $remaining;
        unset($state['scores'][$leftPlayerId]);
        if (is_array($state['last_match']) && $state['last_match']['player_id'] === $leftPlayerId) {
            $state['last_match'] = null;
        }
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['flipped'] = [];
            $state['resolve_at'] = null;
            $state['turn_player_id'] = null;
            return $state;
        }
        if ($state['phase'] === 'playing' && (int) $state['turn_player_id'] === $leftPlayerId) {
            $state['flipped'] = [];
            $state['turn_player_id'] = $nextAfterLeaver;
        } elseif ($state['phase'] === 'resolve' && (int) $state['turn_player_id'] === $leftPlayerId) {
            // El jugador que falló salió durante la pausa de resolución: cerrar
            // la pausa y pasar el turno a quien iba después de él, no a ids[0].
            $state['phase'] = 'playing';
            $state['flipped'] = [];
            $state['resolve_at'] = null;
            $state['turn_player_id'] = $nextAfterLeaver;
        }
        return $state;
    }

    public function supportsBot(): bool
    {
        return true;
    }

    public function botAction(
        array $state,
        int $botPlayerId,
        int $nowMs,
        string $difficulty = BotDifficulty::NORMAL,
    ): ?array {
        if ($state['phase'] !== 'playing' || (int) $state['turn_player_id'] !== $botPlayerId) {
            return null;
        }
        $nextActionAt = $state['bot_next_action_at'] ?? null;
        if (is_int($nextActionAt) && $nowMs < $nextActionAt) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        $deck = $state['deck'];
        $matched = $state['matched'];
        $flipped = $state['flipped'];
        $seen = is_array($state['seen_cards'] ?? null) ? $state['seen_cards'] : [];
        $memoryChance = match ($difficulty) {
            BotDifficulty::EASY => 15,
            BotDifficulty::HARD => 70,
            default => 45,
        };
        $useMemory = BotDifficulty::chance($memoryChance);

        $open = [];
        foreach ($deck as $index => $card) {
            if (!(bool) $matched[$index] && !in_array($index, $flipped, true)) {
                $open[] = (int) $index;
            }
        }
        if ($open === []) {
            return null;
        }

        if (count($flipped) === 1) {
            $first = (int) $flipped[0];
            $icon = (string) $deck[$first]['icon'];
            if ($useMemory) {
                foreach ($open as $index) {
                    if ($this->seenIcon($seen, $index) === $icon) {
                        return ['type' => 'flip', 'index' => $index];
                    }
                }
            }
            $unseen = array_values(array_filter($open, fn (int $index): bool => $this->seenIcon($seen, $index) === null));
            $pool = $useMemory && $unseen !== [] ? $unseen : $open;
            return ['type' => 'flip', 'index' => $pool[random_int(0, count($pool) - 1)]];
        }

        if ($flipped === []) {
            if ($useMemory) {
                $byIcon = [];
                foreach ($open as $index) {
                    $icon = $this->seenIcon($seen, $index);
                    if ($icon === null) {
                        continue;
                    }
                    if (isset($byIcon[$icon])) {
                        return ['type' => 'flip', 'index' => $byIcon[$icon]];
                    }
                    $byIcon[$icon] = $index;
                }
            }
            $unseen = array_values(array_filter($open, fn (int $index): bool => $this->seenIcon($seen, $index) === null));
            $pool = $useMemory && $unseen !== [] ? $unseen : $open;
            return ['type' => 'flip', 'index' => $pool[random_int(0, count($pool) - 1)]];
        }

        return null;
    }

    /** @param array<int|string, string> $seen */
    private function seenIcon(array $seen, int $index): ?string
    {
        $value = $seen[$index] ?? $seen[(string) $index] ?? null;
        return is_string($value) ? $value : null;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        /** @var array<int, int> $scores */
        $scores = $state['scores'];
        $ranking = $this->rankByScore($ids, $scores);
        $rows = [];
        foreach ($ids as $id) {
            $score = (int) ($scores[$id] ?? 0);
            $rows[] = [
                'player_id' => $id,
                'score' => $score,
                'position' => $ranking['positions'][$id],
                'outcome' => $ranking['outcomes'][$id],
                'details' => ['pairs' => $score],
            ];
        }
        usort($rows, static fn (array $a, array $b): int => $a['position'] <=> $b['position']);
        return $rows;
    }
}

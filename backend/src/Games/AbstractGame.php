<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;
use GameHub\Database;

abstract class AbstractGame implements GameEngine
{
    /** @param array<string, mixed> $state */
    public function isFinished(array $state): bool
    {
        return ($state['phase'] ?? '') === 'finished';
    }

    /** @param array<string, mixed> $action */
    protected function actionType(array $action): string
    {
        $type = $action['type'] ?? null;
        return is_string($type) ? $type : '';
    }

    protected function requireInt(mixed $value, string $message): int
    {
        if (is_int($value)) {
            return $value;
        }
        if (is_string($value) && preg_match('/^-?\d+$/', $value)) {
            return (int) $value;
        }
        throw new ApiException(422, 'VALIDATION_ERROR', $message);
    }

    /**
     * @param array<string, mixed> $state
     * @param list<int> $playerIds
     */
    protected function assertParticipant(array $state, int $playerId): void
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (!in_array($playerId, $ids, true)) {
            throw new ApiException(409, 'INVALID_MOVE', 'No participas en esta partida.');
        }
    }

    /**
     * @param list<int> $ids
     */
    protected function nextPlayer(array $ids, int $current): int
    {
        $position = array_search($current, $ids, true);
        if ($position === false) {
            return $ids[0];
        }
        return $ids[($position + 1) % count($ids)];
    }

    /**
     * @param list<int> $ids
     * @return array{positions: array<int, int>, outcomes: array<int, string>, topScore: int}
     */
    protected function rankByScore(array $ids, array $scores, bool $drawOnTopTie = true): array
    {
        $sorted = $ids;
        usort($sorted, static function (int $a, int $b) use ($scores): int {
            $byScore = ($scores[$b] ?? 0) <=> ($scores[$a] ?? 0);
            return $byScore !== 0 ? $byScore : $a <=> $b;
        });

        $positions = [];
        $outcomes = [];
        $topScore = $scores[$sorted[0]] ?? 0;
        $topCount = 0;
        foreach ($sorted as $id) {
            if (($scores[$id] ?? 0) === $topScore) {
                $topCount++;
            }
        }

        $previousScore = null;
        $previousPosition = 0;
        foreach ($sorted as $index => $id) {
            $score = $scores[$id] ?? 0;
            if ($previousScore !== null && $score === $previousScore) {
                $position = $previousPosition;
            } else {
                $position = $index + 1;
            }
            $positions[$id] = $position;
            $previousScore = $score;
            $previousPosition = $position;

            if ($score !== $topScore) {
                $outcomes[$id] = 'loss';
            } elseif ($topCount === 1) {
                $outcomes[$id] = 'win';
            } else {
                $outcomes[$id] = $drawOnTopTie ? 'draw' : 'win';
            }
        }

        return ['positions' => $positions, 'outcomes' => $outcomes, 'topScore' => $topScore];
    }

    /**
     * @param list<int> $ids
     * @return list<int>
     */
    protected function withoutPlayer(array $ids, int $playerId): array
    {
        return array_values(array_filter($ids, static fn (int $id): bool => $id !== $playerId));
    }

    protected function nowMs(): int
    {
        return Database::nowMs();
    }

    public function supportsBot(): bool
    {
        return false;
    }

    /** @param array<string, mixed> $state */
    public function botAction(
        array $state,
        int $botPlayerId,
        int $nowMs,
        string $difficulty = BotDifficulty::NORMAL,
    ): ?array {
        return null;
    }
}

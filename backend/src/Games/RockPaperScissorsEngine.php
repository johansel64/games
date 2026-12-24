<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

final class RockPaperScissorsEngine extends AbstractGame
{
    public const CHOICES = ['piedra', 'papel', 'tijera'];
    private const BEATS = [
        'piedra' => 'tijera',
        'papel' => 'piedra',
        'tijera' => 'papel',
    ];

    public const TOTAL_ROUNDS = 5;
    public const CHOOSE_MS = 30000;
    public const REVEAL_MS = 3000;

    public function slug(): string
    {
        return 'piedra-papel-tijera';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 6;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Piedra, papel o tijera necesita al menos 2 jugadores.');
        }
        $scores = [];
        foreach ($ids as $id) {
            $scores[$id] = 0;
        }
        return [
            'phase' => 'choosing',
            'player_ids' => $ids,
            'scores' => $scores,
            'round' => 1,
            'total_rounds' => self::TOTAL_ROUNDS,
            'choices' => [],
            'round_result' => null,
            'choose_ms' => self::CHOOSE_MS,
            'reveal_ms' => self::REVEAL_MS,
            'deadline_at' => $nowMs + self::CHOOSE_MS,
            'history' => [],
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $choices = $state['choices'];
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $submitted = [];
        foreach ($ids as $id) {
            if (isset($choices[$id])) {
                $submitted[] = $id;
            }
        }
        unset($state['choices']);
        $state['submitted_player_ids'] = $submitted;
        $state['you_chose'] = in_array($viewerPlayerId, $submitted, true);
        if ($state['phase'] === 'choosing') {
            $state['round_result'] = null;
        }
        return $state;
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        if ($this->actionType($action) !== 'choose') {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] !== 'choosing') {
            throw new ApiException(409, 'INVALID_MOVE', 'Espera a que termine la ronda actual.');
        }
        if ($nowMs >= (int) $state['deadline_at']) {
            throw new ApiException(409, 'INVALID_MOVE', 'Se acabó el tiempo de esta ronda. Espera el resultado.');
        }
        $choice = $action['choice'] ?? null;
        if (!is_string($choice) || !in_array($choice, self::CHOICES, true)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige piedra, papel o tijera.');
        }
        if (isset($state['choices'][$playerId])) {
            throw new ApiException(409, 'INVALID_MOVE', 'Ya enviaste tu elección para esta ronda.');
        }
        $state['choices'][$playerId] = $choice;

        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        foreach ($ids as $id) {
            if (!isset($state['choices'][$id])) {
                return $state;
            }
        }
        // Todos los jugadores activos ya eligieron: revelar de inmediato.
        return $this->resolveRound($state, $nowMs);
    }

    public function needsAdvance(array $state, int $nowMs): bool
    {
        if ($state['phase'] === 'finished') {
            return false;
        }
        $deadline = $state['deadline_at'] ?? null;
        return is_int($deadline) && $nowMs >= $deadline;
    }

    public function advance(array $state, int $nowMs): ?array
    {
        if ($state['phase'] === 'finished') {
            return null;
        }
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (count($ids) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['choices'] = [];
            return $state;
        }

        if ($state['phase'] === 'choosing') {
            if ($nowMs < (int) $state['deadline_at']) {
                return null;
            }
            return $this->resolveRound($state, $nowMs);
        }

        if ($state['phase'] === 'reveal') {
            if ($nowMs < (int) $state['deadline_at']) {
                return null;
            }
            if ((int) $state['round'] >= (int) $state['total_rounds']) {
                $state['phase'] = 'finished';
                $state['deadline_at'] = null;
                $state['choices'] = [];
                return $state;
            }
            $state['round'] = (int) $state['round'] + 1;
            $state['phase'] = 'choosing';
            $state['choices'] = [];
            $state['round_result'] = null;
            $state['deadline_at'] = $nowMs + (int) $state['choose_ms'];
            return $state;
        }

        return null;
    }

    public function onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        unset($state['scores'][$leftPlayerId], $state['choices'][$leftPlayerId]);
        if (is_array($state['round_result'])) {
            unset(
                $state['round_result']['choices'][$leftPlayerId],
                $state['round_result']['gains'][$leftPlayerId]
            );
            $state['round_result']['winners'] = $this->withoutPlayer($state['round_result']['winners'], $leftPlayerId);
        }

        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['choices'] = [];
            return $state;
        }
        if ($state['phase'] === 'choosing') {
            $allChosen = true;
            foreach ($remaining as $id) {
                if (!isset($state['choices'][$id])) {
                    $allChosen = false;
                    break;
                }
            }
            if ($allChosen) {
                return $this->resolveRound($state, $nowMs);
            }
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
        if ($state['phase'] !== 'choosing' || $nowMs >= (int) $state['deadline_at']) {
            return null;
        }
        if (!in_array($botPlayerId, $state['player_ids'], true) || isset($state['choices'][$botPlayerId])) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        $choices = self::CHOICES;
        if ($difficulty === BotDifficulty::HARD && is_array($state['history'] ?? null) && $state['history'] !== []) {
            // Nivel difícil: anticipa que el rival suele repetir o responder a la última jugada visible.
            $opponentId = null;
            foreach ($state['player_ids'] as $id) {
                if ((int) $id !== $botPlayerId) {
                    $opponentId = (int) $id;
                    break;
                }
            }
            $history = $state['history'];
            $lastRound = end($history);
            $lastChoice = is_array($lastRound) ? ($lastRound['choices'][$opponentId] ?? null) : null;
            if (is_string($lastChoice) && in_array($lastChoice, self::CHOICES, true) && random_int(1, 100) <= 65) {
                foreach (self::BEATS as $candidate => $beaten) {
                    if ($beaten === $lastChoice) {
                        return ['type' => 'choose', 'choice' => $candidate];
                    }
                }
            }
        }
        return ['type' => 'choose', 'choice' => $choices[random_int(0, count($choices) - 1)]];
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
            $rows[] = [
                'player_id' => $id,
                'score' => $scores[$id] ?? 0,
                'position' => $ranking['positions'][$id],
                'outcome' => $ranking['outcomes'][$id],
                'details' => [],
            ];
        }
        usort($rows, static fn (array $a, array $b): int => $a['position'] <=> $b['position']);
        return $rows;
    }

    /** @param array<string, mixed> $state */
    private function resolveRound(array $state, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $choices = $state['choices'];
        $gains = [];
        $revealed = [];
        foreach ($ids as $id) {
            $gains[$id] = 0;
            $revealed[$id] = $choices[$id] ?? null;
        }
        foreach ($ids as $i => $a) {
            foreach ($ids as $j => $b) {
                if ($j <= $i) {
                    continue;
                }
                $choiceA = $revealed[$a];
                $choiceB = $revealed[$b];
                if ($choiceA === null || $choiceB === null || $choiceA === $choiceB) {
                    continue;
                }
                if (self::BEATS[$choiceA] === $choiceB) {
                    $gains[$a]++;
                } elseif (self::BEATS[$choiceB] === $choiceA) {
                    $gains[$b]++;
                }
            }
        }
        $maxGain = max($gains);
        $winners = [];
        if ($maxGain > 0) {
            foreach ($ids as $id) {
                if ($gains[$id] === $maxGain) {
                    $winners[] = $id;
                }
            }
        }
        foreach ($ids as $id) {
            $state['scores'][$id] = ($state['scores'][$id] ?? 0) + $gains[$id];
        }
        $state['round_result'] = [
            'round' => (int) $state['round'],
            'choices' => $revealed,
            'gains' => $gains,
            'winners' => $winners,
            'is_draw' => $maxGain === 0,
        ];
        if (!is_array($state['history'] ?? null)) {
            $state['history'] = [];
        }
        $state['history'][] = [
            'round' => (int) $state['round'],
            'choices' => $revealed,
        ];
        if (count($state['history']) > 20) {
            $state['history'] = array_slice($state['history'], -20);
        }
        $state['phase'] = 'reveal';
        $state['choices'] = [];
        $state['deadline_at'] = $nowMs + (int) $state['reveal_ms'];
        return $state;
    }
}

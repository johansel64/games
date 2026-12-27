<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

final class TicTacToeEngine extends AbstractGame
{
    private const LINES = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
    ];

    public function slug(): string
    {
        return 'tres-en-raya';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 2;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) !== 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Tres en raya necesita exactamente 2 jugadores.');
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'board' => array_fill(0, 9, null),
            'symbols' => [$ids[0] => 'X', $ids[1] => 'O'],
            'turn_player_id' => $ids[0],
            'winner_player_id' => null,
            'winning_line' => null,
            'is_draw' => false,
            'move_count' => 0,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        return $state;
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        if ($this->actionType($action) !== 'move') {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] !== 'playing') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        if ((int) $state['turn_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu turno.');
        }
        $index = $this->requireInt($action['index'] ?? null, 'Casilla inválida.');
        if ($index < 0 || $index > 8) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Casilla inválida.');
        }
        if ($state['board'][$index] !== null) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa casilla ya está ocupada.');
        }

        $state['board'][$index] = $playerId;
        $state['move_count'] = (int) $state['move_count'] + 1;

        $winnerLine = $this->findWinningLine($state['board']);
        if ($winnerLine !== null) {
            $state['phase'] = 'finished';
            $state['winner_player_id'] = $state['board'][$winnerLine[0]];
            $state['winning_line'] = $winnerLine;
            $state['turn_player_id'] = null;
            return $state;
        }
        if ($state['move_count'] >= 9) {
            $state['phase'] = 'finished';
            $state['is_draw'] = true;
            $state['turn_player_id'] = null;
            return $state;
        }

        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $state['turn_player_id'] = $this->nextPlayer($ids, $playerId);
        return $state;
    }

    public function needsAdvance(array $state, int $nowMs): bool
    {
        return false;
    }

    public function advance(array $state, int $nowMs): ?array
    {
        return null;
    }

    public function onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if ($state['phase'] === 'finished') {
            $state['player_ids'] = $this->withoutPlayer($ids, $leftPlayerId);
            return $state;
        }
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        $state['phase'] = 'finished';
        $state['turn_player_id'] = null;
        $state['forfeited_by'] = $leftPlayerId;
        $state['winning_line'] = null;
        if (count($remaining) > 0) {
            $state['winner_player_id'] = $remaining[0];
            $state['is_draw'] = false;
        } else {
            $state['winner_player_id'] = null;
            $state['is_draw'] = true;
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $winner = $state['winner_player_id'];
        $isDraw = (bool) $state['is_draw'];
        $forfeit = $state['forfeited_by'] !== null;
        $rows = [];
        foreach ($ids as $id) {
            if ($isDraw) {
                $rows[] = ['player_id' => $id, 'score' => 0, 'position' => 1, 'outcome' => 'draw', 'details' => []];
            } elseif ($winner === $id) {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 1,
                    'position' => 1,
                    'outcome' => 'win',
                    'details' => $forfeit ? ['reason' => 'abandono'] : ['reason' => 'linea'],
                ];
            } else {
                $rows[] = ['player_id' => $id, 'score' => 0, 'position' => 2, 'outcome' => 'loss', 'details' => []];
            }
        }
        return $rows;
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
        $difficulty = BotDifficulty::normalize($difficulty);
        $ids = $state['player_ids'];
        $opponentId = (int) ($this->withoutPlayer($ids, $botPlayerId)[0] ?? 0);
        $board = $state['board'];
        $order = [4, 0, 2, 6, 8, 1, 3, 5, 7];
        $empty = [];
        foreach ($order as $index) {
            if ($board[$index] === null) {
                $empty[] = $index;
            }
        }
        if ($empty === []) {
            return null;
        }

        // Ganar de inmediato: casi siempre en Normal/Difícil, a veces en Fácil.
        $winChance = match ($difficulty) {
            BotDifficulty::EASY => 50,
            BotDifficulty::NORMAL => 88,
            default => 100,
        };
        if (BotDifficulty::chance($winChance)) {
            foreach ($empty as $index) {
                $board[$index] = $botPlayerId;
                if ($this->findWinningLine($board) !== null) {
                    return ['type' => 'move', 'index' => $index];
                }
                $board[$index] = null;
            }
        }

        // Fácil: casi siempre una casilla al azar.
        if ($difficulty === BotDifficulty::EASY) {
            return ['type' => 'move', 'index' => $empty[random_int(0, count($empty) - 1)]];
        }

        // Descuido humano: a veces no ve la mejor jugada.
        if (BotDifficulty::chance(BotDifficulty::blunderPercent($difficulty))) {
            return ['type' => 'move', 'index' => $empty[random_int(0, count($empty) - 1)]];
        }

        // Bloquear un remate rival: Normal 45 %, Difícil 78 %.
        $blockChance = $difficulty === BotDifficulty::HARD ? 78 : 45;
        if (BotDifficulty::chance($blockChance)) {
            foreach ($empty as $index) {
                $board[$index] = $opponentId;
                $wins = $this->findWinningLine($board) !== null;
                $board[$index] = null;
                if ($wins) {
                    return ['type' => 'move', 'index' => $index];
                }
            }
        }

        // Estrategia: Normal usa minimax pocas veces (25 %), Difícil la mitad de las veces.
        $thinkChance = $difficulty === BotDifficulty::HARD ? 50 : 25;
        if (!BotDifficulty::chance($thinkChance)) {
            return ['type' => 'move', 'index' => $empty[random_int(0, count($empty) - 1)]];
        }

        $bestScore = -2;
        $bestMove = null;
        foreach ($empty as $index) {
            $board[$index] = $botPlayerId;
            $score = $this->minimax($board, $botPlayerId, $opponentId, false);
            $board[$index] = null;
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestMove = $index;
            }
        }
        return $bestMove === null ? null : ['type' => 'move', 'index' => $bestMove];
    }

    /**
     * @param list<int|null> $board
     */
    private function minimax(array $board, int $botId, int $opponentId, bool $botTurn): int
    {
        $line = $this->findWinningLine($board);
        if ($line !== null) {
            return $board[$line[0]] === $botId ? 1 : -1;
        }
        $empty = false;
        foreach ($board as $cell) {
            if ($cell === null) {
                $empty = true;
                break;
            }
        }
        if (!$empty) {
            return 0;
        }
        $player = $botTurn ? $botId : $opponentId;
        $best = $botTurn ? -2 : 2;
        foreach ([4, 0, 2, 6, 8, 1, 3, 5, 7] as $index) {
            if ($board[$index] !== null) {
                continue;
            }
            $board[$index] = $player;
            $score = $this->minimax($board, $botId, $opponentId, !$botTurn);
            $board[$index] = null;
            $best = $botTurn ? max($best, $score) : min($best, $score);
        }
        return $best;
    }

    /**
     * @param list<int|null> $board
     * @return list<int>|null
     */
    private function findWinningLine(array $board): ?array
    {
        foreach (self::LINES as $line) {
            $a = $board[$line[0]];
            if ($a !== null && $a === $board[$line[1]] && $a === $board[$line[2]]) {
                return $line;
            }
        }
        return null;
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

final class ConnectFourEngine extends AbstractGame
{
    public const ROWS = 6;
    public const COLS = 7;

    public function slug(): string
    {
        return 'cuatro-en-linea';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Cuatro en línea necesita exactamente 2 jugadores.');
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'board' => array_fill(0, self::ROWS * self::COLS, null),
            'turn_player_id' => $ids[0],
            'winner_player_id' => null,
            'winning_line' => null,
            'is_draw' => false,
            'move_count' => 0,
            'last_move' => null,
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
        $column = $this->requireInt($action['column'] ?? null, 'Columna inválida.');
        if ($column < 0 || $column >= self::COLS) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Columna inválida.');
        }
        $row = $this->firstEmptyRow($state['board'], $column);
        if ($row === null) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa columna ya está completa. Elige otra.');
        }

        $index = $row * self::COLS + $column;
        $state['board'][$index] = $playerId;
        $state['move_count'] = (int) $state['move_count'] + 1;
        $state['last_move'] = ['index' => $index, 'row' => $row, 'column' => $column, 'player_id' => $playerId];

        $line = $this->findWinningLine($state['board'], $row, $column, $playerId);
        if ($line !== null) {
            $state['phase'] = 'finished';
            $state['winner_player_id'] = $playerId;
            $state['winning_line'] = $line;
            $state['turn_player_id'] = null;
            return $state;
        }
        if ($state['move_count'] >= self::ROWS * self::COLS) {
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
                    'details' => $forfeit ? ['reason' => 'abandono'] : ['reason' => 'cuatro'],
                ];
            } else {
                $rows[] = ['player_id' => $id, 'score' => 0, 'position' => 2, 'outcome' => 'loss', 'details' => []];
            }
        }
        return $rows;
    }

    /**
     * @param list<int|null> $board
     */
    private function firstEmptyRow(array $board, int $column): ?int
    {
        for ($row = self::ROWS - 1; $row >= 0; $row--) {
            if ($board[$row * self::COLS + $column] === null) {
                return $row;
            }
        }
        return null;
    }

    /**
     * @param list<int|null> $board
     * @return list<int>|null
     */
    private function findWinningLine(array $board, int $row, int $col, int $playerId): ?array
    {
        $directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
        foreach ($directions as [$dr, $dc]) {
            $cells = [[$row, $col]];
            // Hacia atrás
            $r = $row - $dr;
            $c = $col - $dc;
            while ($r >= 0 && $r < self::ROWS && $c >= 0 && $c < self::COLS && $board[$r * self::COLS + $c] === $playerId) {
                array_unshift($cells, [$r, $c]);
                $r -= $dr;
                $c -= $dc;
            }
            // Hacia adelante
            $r = $row + $dr;
            $c = $col + $dc;
            while ($r >= 0 && $r < self::ROWS && $c >= 0 && $c < self::COLS && $board[$r * self::COLS + $c] === $playerId) {
                $cells[] = [$r, $c];
                $r += $dr;
                $c += $dc;
            }
            if (count($cells) >= 4) {
                // Devolver las 4 primeras consecutivas que incluyan la ficha recién puesta.
                $start = 0;
                $length = count($cells);
                while ($length - $start > 4) {
                    $start++;
                }
                $line = [];
                for ($i = $start; $i < $start + 4; $i++) {
                    $line[] = $cells[$i][0] * self::COLS + $cells[$i][1];
                }
                return $line;
            }
        }
        return null;
    }
}

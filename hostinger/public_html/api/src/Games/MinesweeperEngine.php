<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Buscaminas: admite partidas individuales y competitivas. En las competitivas
 * todos comparten el campo, pero cada quien tiene sus propias casillas reveladas
 * y banderas.
 */
final class MinesweeperEngine extends AbstractGame
{
    public const SIZE = 9;
    public const MINES = 10;
    public const DEFAULT_DIFFICULTY = 'easy';
    private const DIFFICULTIES = [
        'easy' => ['width' => 9, 'height' => 9, 'mines' => 10],
        'normal' => ['width' => 16, 'height' => 16, 'mines' => 40],
        'hard' => ['width' => 30, 'height' => 16, 'mines' => 99],
    ];

    public static function isValidDifficulty(mixed $difficulty): bool
    {
        return is_string($difficulty) && isset(self::DIFFICULTIES[$difficulty]);
    }

    public static function normalizeDifficulty(mixed $difficulty): string
    {
        return self::isValidDifficulty($difficulty) ? (string) $difficulty : self::DEFAULT_DIFFICULTY;
    }

    /** @return array{width:int, height:int, mines:int} */
    public static function difficultySettings(string $difficulty): array
    {
        return self::DIFFICULTIES[self::normalizeDifficulty($difficulty)];
    }

    public function slug(): string
    {
        return 'buscaminas';
    }

    public function minPlayers(): int
    {
        return 1;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < $this->minPlayers()) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Buscaminas necesita al menos 1 jugador.');
        }
        if (count($ids) > $this->maxPlayers()) {
            throw new ApiException(409, 'TOO_MANY_PLAYERS', 'Buscaminas admite como máximo 8 jugadores.');
        }

        $difficulty = self::normalizeDifficulty($options['difficulty'] ?? null);
        $settings = self::difficultySettings($difficulty);
        $width = $settings['width'];
        $height = $settings['height'];
        $mineCount = $settings['mines'];
        $cellCount = $width * $height;
        $remaining = range(0, $cellCount - 1);
        $mines = [];
        for ($count = 0; $count < $mineCount; $count++) {
            $pick = random_int(0, count($remaining) - 1);
            $mines[] = $remaining[$pick];
            array_splice($remaining, $pick, 1);
        }
        sort($mines);
        $mineSet = array_fill_keys($mines, true);
        $numbers = array_fill(0, $cellCount, 0);
        foreach ($mines as $mine) {
            foreach ($this->neighbors($mine, $width, $height) as $neighbor) {
                if (!isset($mineSet[$neighbor])) {
                    $numbers[$neighbor]++;
                }
            }
        }

        $players = [];
        foreach ($ids as $id) {
            $players[(string) $id] = [
                'status' => 'playing',
                'revealed' => [],
                'flags' => [],
                'hit_mine' => null,
            ];
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'difficulty' => $difficulty,
            'board_width' => $width,
            'board_height' => $height,
            'mine_count' => $mineCount,
            'safe_cells_total' => $cellCount - $mineCount,
            'mines' => $mines,
            'numbers' => $numbers,
            'players' => $players,
            'winner_player_id' => null,
            'is_draw' => false,
            'end_reason' => null,
            'move_count' => 0,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $players = is_array($state['players'] ?? null) ? $state['players'] : [];
        $mineSet = array_fill_keys(array_map('intval', $state['mines'] ?? []), true);
        $numbers = is_array($state['numbers'] ?? null) ? $state['numbers'] : [];
        $width = (int) ($state['board_width'] ?? $state['board_size'] ?? self::SIZE);
        $height = (int) ($state['board_height'] ?? $state['board_size'] ?? self::SIZE);
        $mineCount = (int) ($state['mine_count'] ?? count($mineSet));
        $safeCells = (int) ($state['safe_cells_total'] ?? ($width * $height - $mineCount));
        $minePlayer = $players[(string) $viewerPlayerId] ?? ['status' => 'left', 'revealed' => [], 'flags' => []];
        $revealed = array_values(array_map('intval', $minePlayer['revealed'] ?? []));
        $flags = array_values(array_map('intval', $minePlayer['flags'] ?? []));
        $isFinished = $state['phase'] === 'finished';
        $competitors = [];
        foreach ($state['player_ids'] as $id) {
            $player = $players[(string) $id] ?? [];
            $isViewer = (int) $id === $viewerPlayerId;
            $competitors[] = [
                'player_id' => (int) $id,
                'status' => (string) ($player['status'] ?? 'left'),
                'revealed_count' => $isViewer ? count($player['revealed'] ?? []) : null,
                'flag_count' => $isViewer ? count($player['flags'] ?? []) : null,
            ];
        }

        $view = [
            'phase' => (string) $state['phase'],
            'player_ids' => array_values(array_map('intval', $state['player_ids'])),
            'difficulty' => self::normalizeDifficulty($state['difficulty'] ?? null),
            'board_size' => $width,
            'board_width' => $width,
            'board_height' => $height,
            'mine_count' => $mineCount,
            'safe_cells_total' => $safeCells,
            'your_status' => (string) ($minePlayer['status'] ?? 'left'),
            'revealed' => $revealed,
            'flags' => $flags,
            'numbers' => [],
            'players' => $competitors,
            'winner_player_id' => $state['winner_player_id'],
            'is_draw' => (bool) $state['is_draw'],
            'end_reason' => $state['end_reason'],
            'hit_mine' => $minePlayer['hit_mine'] ?? null,
        ];
        foreach ($revealed as $index) {
            $view['numbers'][(string) $index] = (int) ($numbers[$index] ?? 0);
        }
        if ($isFinished) {
            $view['mine_indices'] = array_values(array_map('intval', $state['mines']));
        }
        return $view;
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        if (!in_array($type, ['reveal', 'flag'], true)) {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] !== 'playing') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        $playerKey = (string) $playerId;
        $player = $state['players'][$playerKey] ?? null;
        if (!is_array($player) || ($player['status'] ?? '') !== 'playing') {
            throw new ApiException(409, 'INVALID_MOVE', 'Ya no participas activamente en esta partida.');
        }
        $index = $this->requireInt($action['index'] ?? null, 'Casilla inválida.');
        $width = (int) ($state['board_width'] ?? $state['board_size'] ?? self::SIZE);
        $height = (int) ($state['board_height'] ?? $state['board_size'] ?? self::SIZE);
        $mineCount = (int) ($state['mine_count'] ?? count($state['mines'] ?? []));
        $safeCellsTotal = (int) ($state['safe_cells_total'] ?? ($width * $height - $mineCount));
        if ($index < 0 || $index >= $width * $height) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Casilla fuera del tablero.');
        }

        $revealed = array_values(array_map('intval', $player['revealed'] ?? []));
        $flags = array_values(array_map('intval', $player['flags'] ?? []));
        if ($type === 'flag') {
            if (in_array($index, $revealed, true)) {
                throw new ApiException(409, 'INVALID_MOVE', 'No puedes marcar una casilla ya revelada.');
            }
            if (in_array($index, $flags, true)) {
                $flags = array_values(array_filter($flags, static fn (int $flag): bool => $flag !== $index));
            } else {
                if (count($flags) >= $mineCount) {
                    throw new ApiException(409, 'INVALID_MOVE', sprintf('Ya usaste las %d banderas disponibles.', $mineCount));
                }
                $flags[] = $index;
                sort($flags);
            }
            $state['players'][$playerKey]['flags'] = $flags;
            return $state;
        }

        if (in_array($index, $revealed, true)) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa casilla ya está revelada.');
        }
        if (in_array($index, $flags, true)) {
            throw new ApiException(409, 'INVALID_MOVE', 'Quita la bandera antes de revelar esa casilla.');
        }

        $state['move_count'] = (int) $state['move_count'] + 1;
        $mineSet = array_fill_keys(array_map('intval', $state['mines']), true);
        if (isset($mineSet[$index])) {
            $state['players'][$playerKey]['status'] = 'lost';
            $state['players'][$playerKey]['hit_mine'] = $index;
            $this->finishIfOnlyOneRemains($state);
            return $state;
        }

        $numbers = $state['numbers'];
        $queue = [$index];
        $seen = [];
        while ($queue !== []) {
            $current = array_pop($queue);
            if (isset($seen[$current]) || in_array($current, $revealed, true) || isset($mineSet[$current])) {
                continue;
            }
            $seen[$current] = true;
            $revealed[] = $current;
            if ((int) ($numbers[$current] ?? 0) === 0) {
                foreach ($this->neighbors($current, $width, $height) as $neighbor) {
                    if (!isset($seen[$neighbor]) && !in_array($neighbor, $flags, true)) {
                        $queue[] = $neighbor;
                    }
                }
            }
        }
        sort($revealed);
        $state['players'][$playerKey]['revealed'] = $revealed;
        $state['players'][$playerKey]['flags'] = array_values(array_filter(
            $flags,
            static fn (int $flag): bool => !in_array($flag, $revealed, true),
        ));
        if (count($revealed) >= $safeCellsTotal) {
            $state['players'][$playerKey]['status'] = 'won';
            $state['winner_player_id'] = $playerId;
            $state['phase'] = 'finished';
            $state['end_reason'] = 'all_safe';
            return $state;
        }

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
        if (!in_array($leftPlayerId, $ids, true) || $state['phase'] === 'finished') {
            return $state;
        }
        $state['players'][(string) $leftPlayerId]['status'] = 'abandoned';
        $state['player_ids'] = $this->withoutPlayer($ids, $leftPlayerId);
        $state['forfeited_by'] = $leftPlayerId;
        if ($state['phase'] === 'playing') {
            $this->finishIfOnlyOneRemains($state);
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $winner = $state['winner_player_id'];
        $draw = (bool) $state['is_draw'];
        $rows = [];
        foreach ($ids as $id) {
            if ($draw) {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 0,
                    'position' => 1,
                    'outcome' => 'draw',
                    'details' => ['reason' => $state['end_reason'] ?? 'todos_eliminados'],
                ];
            } elseif ((int) $winner === $id) {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 1,
                    'position' => 1,
                    'outcome' => 'win',
                    'details' => ['reason' => $state['end_reason'] ?? 'all_safe'],
                ];
            } else {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 0,
                    // En solitario, pisar la única mina no convierte al jugador en «2.º».
                    'position' => count($ids) === 1 ? 1 : 2,
                    'outcome' => 'loss',
                    'details' => [
                        'reason' => ($state['players'][(string) $id]['status'] ?? '') === 'lost' ? 'mina' : 'competidor',
                    ],
                ];
            }
        }
        return $rows;
    }

    /**
     * If there are no active players left, the field is a draw. If exactly one
     * competitor remains, they win by being the last player standing.
     *
     * @param array<string, mixed> $state
     */
    private function finishIfOnlyOneRemains(array &$state): void
    {
        $active = [];
        foreach ($state['player_ids'] as $id) {
            if (($state['players'][(string) $id]['status'] ?? '') === 'playing') {
                $active[] = (int) $id;
            }
        }
        if (count($active) > 1) {
            return;
        }
        $state['phase'] = 'finished';
        if (count($active) === 1) {
            $state['winner_player_id'] = $active[0];
            $state['players'][(string) $active[0]]['status'] = 'won';
            $state['end_reason'] = 'last_survivor';
        } else {
            if (
                count($state['player_ids']) === 1
                && ($state['players'][(string) $state['player_ids'][0]]['status'] ?? '') === 'lost'
            ) {
                $state['winner_player_id'] = null;
                $state['is_draw'] = false;
                $state['end_reason'] = 'mine_hit';
                return;
            }
            $state['winner_player_id'] = null;
            $state['is_draw'] = true;
            $state['end_reason'] = 'todos_eliminados';
        }
    }

    /** @return list<int> */
    private function neighbors(int $index, int $width, int $height): array
    {
        $row = intdiv($index, $width);
        $col = $index % $width;
        $neighbors = [];
        for ($dr = -1; $dr <= 1; $dr++) {
            for ($dc = -1; $dc <= 1; $dc++) {
                if ($dr === 0 && $dc === 0) {
                    continue;
                }
                $r = $row + $dr;
                $c = $col + $dc;
                if ($r >= 0 && $r < $height && $c >= 0 && $c < $width) {
                    $neighbors[] = $r * $width + $c;
                }
            }
        }
        return $neighbors;
    }
}

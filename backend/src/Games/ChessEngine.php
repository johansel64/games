<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Ajedrez estándar para dos jugadores. Incluye jaque, mate, ahogado,
 * enroque, captura al paso, promoción, repetición y tablas por material/regla de 50 jugadas.
 */
final class ChessEngine extends AbstractGame
{
    private const SIZE = 8;
    private const PROMOTIONS = ['Q', 'R', 'B', 'N'];
    private const VALUES = ['P' => 100, 'N' => 320, 'B' => 330, 'R' => 500, 'Q' => 900, 'K' => 20000];
    private const MATE_SCORE = 100000;

    public function slug(): string
    {
        return 'ajedrez';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Ajedrez necesita exactamente 2 jugadores.');
        }

        $board = array_fill(0, 64, null);
        $backRank = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
        for ($col = 0; $col < 8; $col++) {
            $board[$col] = ['p' => $ids[1], 't' => $backRank[$col]];
            $board[8 + $col] = ['p' => $ids[1], 't' => 'P'];
            $board[48 + $col] = ['p' => $ids[0], 't' => 'P'];
            $board[56 + $col] = ['p' => $ids[0], 't' => $backRank[$col]];
        }

        $state = [
            'phase' => 'playing',
            'player_ids' => $ids,
            'board' => $board,
            'turn_player_id' => $ids[0],
            'winner_player_id' => null,
            'is_draw' => false,
            'draw_reason' => null,
            'end_reason' => null,
            'castling' => [
                (string) $ids[0] => ['king' => true, 'queen' => true],
                (string) $ids[1] => ['king' => true, 'queen' => true],
            ],
            'en_passant' => null,
            'halfmove_clock' => 0,
            'move_count' => 0,
            'position_counts' => [],
            'last_move' => null,
            'forfeited_by' => null,
        ];
        $state['position_counts'][$this->positionKey($state)] = 1;
        return $state;
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $state['legal_moves'] = $state['phase'] === 'playing'
            ? $this->legalMovesForTurn($state, (int) $state['turn_player_id'])
            : [];
        $state['in_check'] = $state['phase'] === 'playing'
            && $this->isInCheck($state['board'], $state, (int) $state['turn_player_id']);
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

        $from = $this->requireInt($action['from'] ?? null, 'Casilla de origen inválida.');
        $to = $this->requireInt($action['to'] ?? null, 'Casilla de destino inválida.');
        if ($from < 0 || $from > 63 || $to < 0 || $to > 63) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Movimiento fuera del tablero.');
        }

        $legal = $this->legalMovesForTurn($state, $playerId);
        $matching = array_values(array_filter(
            $legal,
            static fn (array $move): bool => $move['from'] === $from && $move['to'] === $to,
        ));
        if ($matching === []) {
            throw new ApiException(409, 'INVALID_MOVE', 'Ese movimiento es ilegal o deja a tu rey en jaque.');
        }

        $promotion = $action['promotion'] ?? null;
        if ($promotion === null && count($matching) > 1) {
            $promotion = 'Q';
        }
        if ($promotion !== null && (!is_string($promotion) || !in_array(strtoupper($promotion), self::PROMOTIONS, true))) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una pieza válida para la promoción.');
        }
        $promotion = is_string($promotion) ? strtoupper($promotion) : null;
        $chosen = null;
        foreach ($matching as $move) {
            if (($move['promotion'] ?? null) === $promotion) {
                $chosen = $move;
                break;
            }
        }
        if ($chosen === null) {
            throw new ApiException(409, 'INVALID_MOVE', 'Ese movimiento no admite la promoción elegida.');
        }

        $piece = $state['board'][$from];
        $state = $this->applyMove($state, $chosen, $playerId);
        $state['move_count'] = (int) $state['move_count'] + 1;
        $state['last_move'] = [
            'from' => $from,
            'to' => $to,
            'player_id' => $playerId,
            'piece' => $piece['t'],
            'captured' => $chosen['captured'] !== null,
            'promotion' => $chosen['promotion'],
            'castle' => $chosen['castle'] ?? null,
        ];

        $nextPlayer = (int) $state['turn_player_id'];
        $nextMoves = $this->legalMovesForTurn($state, $nextPlayer);
        $nextInCheck = $this->isInCheck($state['board'], $state, $nextPlayer);
        if ($nextMoves === []) {
            if ($nextInCheck) {
                $state['phase'] = 'finished';
                $state['winner_player_id'] = $playerId;
                $state['end_reason'] = 'checkmate';
            } else {
                $this->finishDraw($state, 'stalemate');
            }
            $state['turn_player_id'] = null;
            return $state;
        }

        $key = $this->positionKey($state);
        $repetitions = (int) ($state['position_counts'][$key] ?? 0);
        if ($repetitions >= 3) {
            $this->finishDraw($state, 'repetition');
            $state['turn_player_id'] = null;
        } elseif ((int) $state['halfmove_clock'] >= 100) {
            $this->finishDraw($state, 'fifty_moves');
            $state['turn_player_id'] = null;
        } elseif ($this->isInsufficientMaterial($state['board'])) {
            $this->finishDraw($state, 'insufficient_material');
            $state['turn_player_id'] = null;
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
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        $state['phase'] = 'finished';
        $state['turn_player_id'] = null;
        $state['forfeited_by'] = $leftPlayerId;
        if ($remaining !== []) {
            $state['winner_player_id'] = $remaining[0];
            $state['end_reason'] = 'abandono';
        } else {
            $this->finishDraw($state, 'abandono');
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $rows = [];
        foreach ($ids as $id) {
            if ((bool) $state['is_draw']) {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 0,
                    'position' => 1,
                    'outcome' => 'draw',
                    'details' => ['reason' => $state['draw_reason'] ?? 'tablas'],
                ];
            } elseif ((int) $state['winner_player_id'] === $id) {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 1,
                    'position' => 1,
                    'outcome' => 'win',
                    'details' => ['reason' => $state['end_reason'] ?? 'checkmate'],
                ];
            } else {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 0,
                    'position' => 2,
                    'outcome' => 'loss',
                    'details' => ['reason' => $state['end_reason'] ?? 'checkmate'],
                ];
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
        $moves = $this->legalMovesForTurn($state, $botPlayerId);
        if ($moves === []) {
            return null;
        }

        $difficulty = BotDifficulty::normalize($difficulty);
        if ($difficulty === BotDifficulty::EASY || BotDifficulty::chance(BotDifficulty::blunderPercent($difficulty))) {
            $move = $moves[random_int(0, count($moves) - 1)];
            return $this->actionForMove($move);
        }

        $depth = $difficulty === BotDifficulty::HARD ? 3 : 2;
        $nodes = 0;
        $bestScore = -PHP_INT_MAX;
        $bestMoves = [];
        foreach ($this->orderMoves($state, $moves) as $move) {
            $next = $this->applyMove($state, $move, $botPlayerId);
            $score = $this->search($next, $depth - 1, $botPlayerId, -PHP_INT_MAX, PHP_INT_MAX, $nodes);
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestMoves = [$move];
            } elseif ($score === $bestScore) {
                $bestMoves[] = $move;
            }
            if ($nodes >= 3000) {
                break;
            }
        }
        $move = $bestMoves[random_int(0, count($bestMoves) - 1)] ?? $moves[0];
        return $this->actionForMove($move);
    }

    /**
     * @return list<array{from:int,to:int,captured:?int,promotion:?string,castle:?string}>
     */
    private function legalMovesForTurn(array $state, int $playerId): array
    {
        $moves = [];
        foreach ($state['board'] as $index => $piece) {
            if (!is_array($piece) || (int) $piece['p'] !== $playerId) {
                continue;
            }
            foreach ($this->pseudoMovesForPiece($state, (int) $index, $piece) as $move) {
                $board = $this->applyMoveToBoard($state['board'], $move);
                if (!$this->isInCheck($board, $state, $playerId)) {
                    $moves[] = $move;
                }
            }
        }
        return $moves;
    }

    /**
     * @param array{p:int,t:string} $piece
     * @return list<array{from:int,to:int,captured:?int,promotion:?string,castle:?string}>
     */
    private function pseudoMovesForPiece(array $state, int $from, array $piece): array
    {
        $board = $state['board'];
        $playerId = (int) $piece['p'];
        $type = (string) $piece['t'];
        $row = intdiv($from, 8);
        $col = $from % 8;
        $moves = [];

        if ($type === 'P') {
            $direction = $this->pawnDirection($state, $playerId);
            $homeRow = $direction === -1 ? 6 : 1;
            $nextRow = $row + $direction;
            if ($this->inside($nextRow, $col) && $board[$nextRow * 8 + $col] === null) {
                $this->appendPawnMove($moves, $from, $nextRow * 8 + $col, null, $nextRow);
                $doubleRow = $row + 2 * $direction;
                if ($row === $homeRow && $board[$doubleRow * 8 + $col] === null) {
                    $moves[] = [
                        'from' => $from,
                        'to' => $doubleRow * 8 + $col,
                        'captured' => null,
                        'promotion' => null,
                        'castle' => null,
                    ];
                }
            }
            foreach ([-1, 1] as $dc) {
                $targetRow = $row + $direction;
                $targetCol = $col + $dc;
                if (!$this->inside($targetRow, $targetCol)) {
                    continue;
                }
                $to = $targetRow * 8 + $targetCol;
                $target = $board[$to];
                if (is_array($target) && (int) $target['p'] !== $playerId) {
                    $this->appendPawnMove($moves, $from, $to, $to, $targetRow);
                } elseif ($to === ($state['en_passant'] ?? null)) {
                    $captured = $to - $direction * 8;
                    if (is_array($board[$captured] ?? null)
                        && $board[$captured]['t'] === 'P'
                        && (int) $board[$captured]['p'] !== $playerId
                    ) {
                        $moves[] = [
                            'from' => $from,
                            'to' => $to,
                            'captured' => $captured,
                            'promotion' => null,
                            'castle' => null,
                        ];
                    }
                }
            }
            return $moves;
        }

        $directions = match ($type) {
            'N' => [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]],
            'K' => [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
            'B' => [[-1, -1], [-1, 1], [1, -1], [1, 1]],
            'R' => [[-1, 0], [1, 0], [0, -1], [0, 1]],
            default => [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
        };
        $sliding = in_array($type, ['B', 'R', 'Q'], true);
        foreach ($directions as [$dr, $dc]) {
            for ($distance = 1; ; $distance++) {
                $targetRow = $row + $dr * $distance;
                $targetCol = $col + $dc * $distance;
                if (!$this->inside($targetRow, $targetCol)) {
                    break;
                }
                $to = $targetRow * 8 + $targetCol;
                $target = $board[$to];
                if ($target === null) {
                    $moves[] = ['from' => $from, 'to' => $to, 'captured' => null, 'promotion' => null, 'castle' => null];
                } elseif ((int) $target['p'] !== $playerId) {
                    if ($target['t'] !== 'K') {
                        $moves[] = ['from' => $from, 'to' => $to, 'captured' => $to, 'promotion' => null, 'castle' => null];
                    }
                    break;
                } else {
                    break;
                }
                if (!$sliding) {
                    break;
                }
            }
        }

        if ($type === 'K') {
            $rights = $state['castling'][(string) $playerId] ?? ['king' => false, 'queen' => false];
            $homeRow = $this->homeRow($state, $playerId);
            $kingFrom = $homeRow * 8 + 4;
            if ($from === $kingFrom && !$this->isSquareAttacked($board, $from, $this->opponentOf($state, $playerId), $state)) {
                foreach (['king', 'queen'] as $side) {
                    if (!(bool) ($rights[$side] ?? false)) {
                        continue;
                    }
                    $kingSide = $side === 'king';
                    $rookCol = $kingSide ? 7 : 0;
                    $rook = $board[$homeRow * 8 + $rookCol];
                    if (!is_array($rook) || $rook['t'] !== 'R' || (int) $rook['p'] !== $playerId) {
                        continue;
                    }
                    $emptyCols = $kingSide ? [5, 6] : [1, 2, 3];
                    $safeCols = $kingSide ? [5, 6] : [3, 2];
                    $clear = true;
                    foreach ($emptyCols as $emptyCol) {
                        if ($board[$homeRow * 8 + $emptyCol] !== null) {
                            $clear = false;
                            break;
                        }
                    }
                    if (!$clear) {
                        continue;
                    }
                    $safe = true;
                    foreach ($safeCols as $safeCol) {
                        if ($this->isSquareAttacked(
                            $board,
                            $homeRow * 8 + $safeCol,
                            $this->opponentOf($state, $playerId),
                            $state,
                        )) {
                            $safe = false;
                            break;
                        }
                    }
                    if ($safe) {
                        $moves[] = [
                            'from' => $from,
                            'to' => $homeRow * 8 + ($kingSide ? 6 : 2),
                            'captured' => null,
                            'promotion' => null,
                            'castle' => $side,
                        ];
                    }
                }
            }
        }
        return $moves;
    }

    /**
     * @param list<array{from:int,to:int,captured:?int,promotion:?string,castle:?string}> $moves
     */
    private function appendPawnMove(array &$moves, int $from, int $to, ?int $captured, int $targetRow): void
    {
        if ($targetRow === 0 || $targetRow === 7) {
            foreach (self::PROMOTIONS as $promotion) {
                $moves[] = [
                    'from' => $from,
                    'to' => $to,
                    'captured' => $captured,
                    'promotion' => $promotion,
                    'castle' => null,
                ];
            }
            return;
        }
        $moves[] = ['from' => $from, 'to' => $to, 'captured' => $captured, 'promotion' => null, 'castle' => null];
    }

    /** @param list<array{p:int,t:string}|null> $board */
    private function applyMoveToBoard(array $board, array $move): array
    {
        $piece = $board[$move['from']];
        $board[$move['from']] = null;
        if ($move['captured'] !== null) {
            $board[$move['captured']] = null;
        }
        if (($move['castle'] ?? null) !== null) {
            $row = intdiv($move['from'], 8);
            $kingSide = $move['castle'] === 'king';
            $rookFrom = $row * 8 + ($kingSide ? 7 : 0);
            $rookTo = $row * 8 + ($kingSide ? 5 : 3);
            $board[$rookTo] = $board[$rookFrom];
            $board[$rookFrom] = null;
        }
        if (($move['promotion'] ?? null) !== null) {
            $piece['t'] = $move['promotion'];
        }
        $board[$move['to']] = $piece;
        return $board;
    }

    private function applyMove(array $state, array $move, int $playerId): array
    {
        $piece = $state['board'][$move['from']];
        $capturedPiece = $move['captured'] !== null ? ($state['board'][$move['captured']] ?? null) : null;
        $state['board'] = $this->applyMoveToBoard($state['board'], $move);

        $rights = $state['castling'][(string) $playerId] ?? ['king' => false, 'queen' => false];
        if ($piece['t'] === 'K') {
            $rights = ['king' => false, 'queen' => false];
        } elseif ($piece['t'] === 'R') {
            $rights = $this->removeRookRight($state, $rights, $playerId, (int) $move['from']);
        }
        $state['castling'][(string) $playerId] = $rights;
        if (is_array($capturedPiece) && $capturedPiece['t'] === 'R') {
            $capturedId = (int) $capturedPiece['p'];
            $capturedRights = $state['castling'][(string) $capturedId] ?? ['king' => false, 'queen' => false];
            $state['castling'][(string) $capturedId] = $this->removeRookRight($state, $capturedRights, $capturedId, (int) $move['captured']);
        }

        $direction = $this->pawnDirection($state, $playerId);
        $state['en_passant'] = $piece['t'] === 'P' && abs($move['to'] - $move['from']) === 16
            ? $move['from'] + $direction * 8
            : null;
        $state['halfmove_clock'] = $piece['t'] === 'P' || $move['captured'] !== null
            ? 0
            : (int) $state['halfmove_clock'] + 1;
        $state['turn_player_id'] = $this->opponentOf($state, $playerId);

        $key = $this->positionKey($state);
        $state['position_counts'][$key] = (int) ($state['position_counts'][$key] ?? 0) + 1;
        return $state;
    }

    /** @param array{king:bool,queen:bool} $rights
     *  @return array{king:bool,queen:bool}
     */
    private function removeRookRight(array $state, array $rights, int $playerId, int $square): array
    {
        $homeRow = $this->homeRow($state, $playerId);
        if ($square === $homeRow * 8 + 7) {
            $rights['king'] = false;
        } elseif ($square === $homeRow * 8) {
            $rights['queen'] = false;
        }
        return $rights;
    }

    /** @param list<array{p:int,t:string}|null> $board */
    private function isInCheck(array $board, array $state, int $playerId): bool
    {
        $kingSquare = null;
        foreach ($board as $index => $piece) {
            if (is_array($piece) && (int) $piece['p'] === $playerId && $piece['t'] === 'K') {
                $kingSquare = (int) $index;
                break;
            }
        }
        return $kingSquare === null
            || $this->isSquareAttacked($board, $kingSquare, $this->opponentOf($state, $playerId), $state);
    }

    /** @param list<array{p:int,t:string}|null> $board */
    private function isSquareAttacked(array $board, int $square, int $attackerId, array $state): bool
    {
        $targetRow = intdiv($square, 8);
        $targetCol = $square % 8;
        foreach ($board as $index => $piece) {
            if (!is_array($piece) || (int) $piece['p'] !== $attackerId) {
                continue;
            }
            $row = intdiv((int) $index, 8);
            $col = (int) $index % 8;
            $dr = $targetRow - $row;
            $dc = $targetCol - $col;
            $absRow = abs($dr);
            $absCol = abs($dc);
            $type = $piece['t'];
            if ($type === 'P') {
                if ($dr === $this->pawnDirection($state, $attackerId) && $absCol === 1) {
                    return true;
                }
                continue;
            }
            if ($type === 'N') {
                if (($absRow === 2 && $absCol === 1) || ($absRow === 1 && $absCol === 2)) {
                    return true;
                }
                continue;
            }
            if ($type === 'K') {
                if (max($absRow, $absCol) === 1) {
                    return true;
                }
                continue;
            }

            $diagonal = $absRow === $absCol && $absRow > 0;
            $straight = (($dr === 0) xor ($dc === 0)) && max($absRow, $absCol) > 0;
            if (!(($type === 'B' && $diagonal)
                || ($type === 'R' && $straight)
                || ($type === 'Q' && ($diagonal || $straight)))) {
                continue;
            }
            $stepRow = $dr === 0 ? 0 : ($dr > 0 ? 1 : -1);
            $stepCol = $dc === 0 ? 0 : ($dc > 0 ? 1 : -1);
            $clear = true;
            for ($distance = 1; $distance < max($absRow, $absCol); $distance++) {
                $between = ($row + $stepRow * $distance) * 8 + $col + $stepCol * $distance;
                if ($board[$between] !== null) {
                    $clear = false;
                    break;
                }
            }
            if ($clear) {
                return true;
            }
        }
        return false;
    }

    private function search(array $state, int $depth, int $botId, int $alpha, int $beta, int &$nodes): int
    {
        $nodes++;
        if ($depth <= 0 || $nodes >= 3000) {
            return $this->evaluate($state['board'], $botId);
        }
        $turn = (int) $state['turn_player_id'];
        $moves = $this->legalMovesForTurn($state, $turn);
        if ($moves === []) {
            return $this->isInCheck($state['board'], $state, $turn)
                ? ($turn === $botId ? -self::MATE_SCORE - $depth : self::MATE_SCORE + $depth)
                : 0;
        }
        if ((int) $state['halfmove_clock'] >= 100 || $this->isInsufficientMaterial($state['board'])) {
            return 0;
        }
        if ((int) ($state['position_counts'][$this->positionKey($state)] ?? 0) >= 3) {
            return 0;
        }

        $maximizing = $turn === $botId;
        $best = $maximizing ? -PHP_INT_MAX : PHP_INT_MAX;
        foreach ($this->orderMoves($state, $moves) as $move) {
            $next = $this->applyMove($state, $move, $turn);
            $score = $this->search($next, $depth - 1, $botId, $alpha, $beta, $nodes);
            if ($maximizing) {
                $best = max($best, $score);
                $alpha = max($alpha, $best);
            } else {
                $best = min($best, $score);
                $beta = min($beta, $best);
            }
            if ($beta <= $alpha || $nodes >= 3000) {
                break;
            }
        }
        return $best;
    }

    /** @param list<array{from:int,to:int,captured:?int,promotion:?string,castle:?string}> $moves
     *  @return list<array{from:int,to:int,captured:?int,promotion:?string,castle:?string}>
     */
    private function orderMoves(array $state, array $moves): array
    {
        usort($moves, static function (array $a, array $b) use ($state): int {
            $score = static function (array $move) use ($state): int {
                $capture = $move['captured'] !== null ? 10 * (self::VALUES[$state['board'][$move['captured']]['t']] ?? 0) : 0;
                $promotion = $move['promotion'] !== null ? (self::VALUES[$move['promotion']] ?? 0) : 0;
                $center = 7 - (abs(3 - ($move['to'] % 8)) + abs(3 - intdiv($move['to'], 8)));
                return $capture + $promotion + $center;
            };
            return $score($b) <=> $score($a);
        });
        return $moves;
    }

    /** @param list<array{p:int,t:string}|null> $board */
    private function evaluate(array $board, int $perspective): int
    {
        $score = 0;
        foreach ($board as $index => $piece) {
            if (!is_array($piece)) {
                continue;
            }
            $value = self::VALUES[$piece['t']] ?? 0;
            $row = intdiv((int) $index, 8);
            $col = (int) $index % 8;
            $center = 7 - (abs(3 - $row) + abs(3 - $col));
            if ($piece['t'] === 'P') {
                $value += ((int) $piece['p'] === $perspective ? 6 - $row : $row - 1) * 5;
            } elseif ($piece['t'] !== 'K') {
                $value += $center * 3;
            }
            $score += (int) $piece['p'] === $perspective ? $value : -$value;
        }
        return $score;
    }

    private function actionForMove(array $move): array
    {
        $action = ['type' => 'move', 'from' => $move['from'], 'to' => $move['to']];
        if ($move['promotion'] !== null) {
            $action['promotion'] = $move['promotion'];
        }
        return $action;
    }

    private function positionKey(array $state): string
    {
        $board = '';
        foreach ($state['board'] as $piece) {
            if (!is_array($piece)) {
                $board .= '-';
                continue;
            }
            $seat = (int) $piece['p'] === (int) $state['player_ids'][0] ? 'w' : 'b';
            $board .= $seat . $piece['t'];
        }
        $castling = '';
        foreach ($state['player_ids'] as $id) {
            $rights = $state['castling'][(string) $id] ?? [];
            $castling .= !empty($rights['king']) ? 'K' : '-';
            $castling .= !empty($rights['queen']) ? 'Q' : '-';
        }
        $turn = (int) $state['turn_player_id'] === (int) $state['player_ids'][0] ? 'w' : 'b';
        return hash('sha256', $board . '|' . $turn . '|' . $castling . '|' . ($state['en_passant'] ?? '-'));
    }

    /** @param list<array{p:int,t:string}|null> $board */
    private function isInsufficientMaterial(array $board): bool
    {
        $minors = [];
        foreach ($board as $index => $piece) {
            if (!is_array($piece) || $piece['t'] === 'K') {
                continue;
            }
            if (in_array($piece['t'], ['P', 'R', 'Q'], true)) {
                return false;
            }
            $minors[] = ['t' => $piece['t'], 'color' => (intdiv((int) $index, 8) + ((int) $index % 8)) % 2];
        }
        if (count($minors) <= 1) {
            return true;
        }
        if (count(array_filter($minors, static fn (array $piece): bool => $piece['t'] === 'N')) > 0) {
            return false;
        }
        $colors = array_unique(array_column($minors, 'color'));
        return count($colors) === 1;
    }

    private function finishDraw(array &$state, string $reason): void
    {
        $state['phase'] = 'finished';
        $state['winner_player_id'] = null;
        $state['is_draw'] = true;
        $state['draw_reason'] = $reason;
        $state['end_reason'] = $reason;
    }

    private function pawnDirection(array $state, int $playerId): int
    {
        return $playerId === (int) $state['player_ids'][0] ? -1 : 1;
    }

    private function homeRow(array $state, int $playerId): int
    {
        return $playerId === (int) $state['player_ids'][0] ? 7 : 0;
    }

    private function opponentOf(array $state, int $playerId): int
    {
        return (int) ($this->withoutPlayer($state['player_ids'], $playerId)[0] ?? $playerId);
    }

    private function inside(int $row, int $col): bool
    {
        return $row >= 0 && $row < self::SIZE && $col >= 0 && $col < self::SIZE;
    }
}

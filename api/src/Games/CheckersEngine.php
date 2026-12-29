<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Damas clásicas 8×8 para 2 jugadores.
 * - Las piezas normales avanzan y comen en diagonal hacia adelante.
 * - Las capturas son obligatorias; si se puede seguir comiendo con la misma ficha, se debe continuar.
 * - Al llegar a la última fila la ficha se corona (reina) y puede deslizarse y capturar a distancia en las diagonales.
 * - Gana quien deje al rival sin fichas o sin movimientos legales; tablas tras 80 jugadas sin capturas.
 */
final class CheckersEngine extends AbstractGame
{
    public const SIZE = 8;
    public const DRAW_PLIES = 80;

    public function slug(): string
    {
        return 'damas';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Damas necesita exactamente 2 jugadores.');
        }
        $board = array_fill(0, 64, null);
        // Jugador 1 (primero): filas 5, 6 y 7 (abajo), avanza hacia arriba.
        for ($row = 5; $row <= 7; $row++) {
            for ($col = 0; $col < 8; $col++) {
                if (($row + $col) % 2 === 1) {
                    $board[$row * 8 + $col] = ['p' => $ids[0], 'k' => false];
                }
            }
        }
        // Jugador 2: filas 0, 1 y 2 (arriba), avanza hacia abajo.
        for ($row = 0; $row <= 2; $row++) {
            for ($col = 0; $col < 8; $col++) {
                if (($row + $col) % 2 === 1) {
                    $board[$row * 8 + $col] = ['p' => $ids[1], 'k' => false];
                }
            }
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'board' => $board,
            'turn_player_id' => $ids[0],
            'winner_player_id' => null,
            'is_draw' => false,
            'draw_reason' => null,
            'forced_piece_index' => null,
            'last_move' => null,
            'move_count' => 0,
            'ply_without_capture' => 0,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $state['legal_moves'] = $state['phase'] === 'playing' ? $this->legalMovesForTurn($state) : [];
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
        $from = $this->requireInt($action['from'] ?? null, 'Ficha inválida.');
        $to = $this->requireInt($action['to'] ?? null, 'Destino inválido.');
        if ($from < 0 || $from > 63 || $to < 0 || $to > 63) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Movimiento fuera del tablero.');
        }

        $legal = $this->legalMovesForTurn($state);
        $chosen = null;
        foreach ($legal as $move) {
            if ($move['from'] === $from && $move['to'] === $to) {
                $chosen = $move;
                break;
            }
        }
        if ($chosen === null) {
            if ($state['forced_piece_index'] !== null && $from !== (int) $state['forced_piece_index']) {
                throw new ApiException(409, 'INVALID_MOVE', 'Debes continuar la captura con la misma ficha.');
            }
            $allMoves = $this->allMovesForPlayer($state, $playerId, null);
            if ($allMoves['captures'] !== [] && $chosen === null) {
                throw new ApiException(409, 'INVALID_MOVE', 'Las capturas son obligatorias. Elige una ficha que pueda comer.');
            }
            throw new ApiException(409, 'INVALID_MOVE', 'Ese movimiento no es válido.');
        }

        $piece = $state['board'][$from];
        if (!is_array($piece)) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa casilla está vacía.');
        }
        $capturedIndex = $chosen['captured'];
        $wasKing = (bool) $piece['k'];

        // Mover ficha y retirar la ficha comida (si la hay).
        $state['board'][$from] = null;
        $state['board'][$to] = $piece;
        if ($capturedIndex !== null) {
            $state['board'][$capturedIndex] = null;
        }

        // Coronación.
        $promoted = false;
        $row = intdiv($to, 8);
        $lastRow = $this->forwardDirection($state, $playerId) === -1 ? 0 : 7;
        if (!$wasKing && $row === $lastRow) {
            $state['board'][$to]['k'] = true;
            $promoted = true;
        }

        $state['last_move'] = [
            'from' => $from,
            'to' => $to,
            'captured' => $capturedIndex,
            'promoted' => $promoted,
            'player_id' => $playerId,
        ];
        $state['move_count'] = (int) $state['move_count'] + 1;

        $isCapture = $capturedIndex !== null;
        $state['ply_without_capture'] = $isCapture ? 0 : (int) $state['ply_without_capture'] + 1;

        // ¿Captura múltiple? La misma ficha debe seguir comiendo (ya como reina si se coronó).
        if ($isCapture) {
            $more = $this->captureMovesForPiece($state, $to);
            if ($more !== []) {
                $state['forced_piece_index'] = $to;
                $state['turn_player_id'] = $playerId;
                return $state;
            }
        }
        $state['forced_piece_index'] = null;

        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $opponent = $this->withoutPlayer($ids, $playerId)[0] ?? $playerId;
        $opponentMoves = $this->allMovesForPlayer($state, $opponent, null);
        if ($opponentMoves['captures'] === [] && $opponentMoves['simple'] === []) {
            // Si el rival se queda sin movimientos, gana quien bloqueó, aunque
            // la jugada número 80 sin captura coincida con este mismo movimiento.
            $state['phase'] = 'finished';
            $state['winner_player_id'] = $playerId;
            $state['is_draw'] = false;
            $state['turn_player_id'] = null;
            return $state;
        }

        // Tablas por jugadas sin captura.
        if ((int) $state['ply_without_capture'] >= self::DRAW_PLIES) {
            $state['phase'] = 'finished';
            $state['is_draw'] = true;
            $state['draw_reason'] = 'sin_capturas';
            $state['turn_player_id'] = null;
            return $state;
        }

        $state['turn_player_id'] = $opponent;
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
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        if ($state['phase'] === 'finished') {
            return $state;
        }
        $state['phase'] = 'finished';
        $state['turn_player_id'] = null;
        $state['forced_piece_index'] = null;
        $state['forfeited_by'] = $leftPlayerId;
        if (count($remaining) > 0) {
            $state['winner_player_id'] = $remaining[0];
            $state['is_draw'] = false;
        } else {
            $state['winner_player_id'] = null;
            $state['is_draw'] = true;
            $state['draw_reason'] = 'abandono';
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
        $drawReason = $state['draw_reason'];
        $rows = [];
        foreach ($ids as $id) {
            if ($isDraw) {
                $rows[] = ['player_id' => $id, 'score' => 0, 'position' => 1, 'outcome' => 'draw', 'details' => ['reason' => $drawReason ?? 'tablas']];
            } elseif ($winner === $id) {
                $rows[] = ['player_id' => $id, 'score' => 1, 'position' => 1, 'outcome' => 'win', 'details' => ['reason' => $forfeit ? 'abandono' : 'sin_movimientos']];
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
        $moves = $this->legalMovesForTurn($state);
        if ($moves === []) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        if ($difficulty === BotDifficulty::EASY) {
            $move = $moves[random_int(0, count($moves) - 1)];
            return ['type' => 'move', 'from' => $move['from'], 'to' => $move['to']];
        }
        if (BotDifficulty::chance(BotDifficulty::blunderPercent($difficulty))) {
            $move = $moves[random_int(0, count($moves) - 1)];
            return ['type' => 'move', 'from' => $move['from'], 'to' => $move['to']];
        }
        $ids = $state['player_ids'];
        $opponent = $this->withoutPlayer($ids, $botPlayerId)[0] ?? null;
        $direction = $this->forwardDirection($state, $botPlayerId);
        $bestScore = -PHP_INT_MAX;
        $bestMove = $moves[0];
        foreach ($moves as $move) {
            $score = 0.0;
            $piece = $state['board'][$move['from']];
            if (!is_array($piece)) {
                continue;
            }
            $sim = $state;
            $sim['board'][$move['from']] = null;
            $sim['board'][$move['to']] = $piece;
            if ($move['captured'] !== null) {
                $capturedPiece = $state['board'][$move['captured']] ?? null;
                $score += is_array($capturedPiece) && $capturedPiece['k'] ? 18.0 : 12.0;
                $sim['board'][$move['captured']] = null;
            }
            if ($move['promotes']) {
                $score += 9.0;
                $sim['board'][$move['to']]['k'] = true;
            }
            $fromRow = intdiv($move['from'], 8);
            $toRow = intdiv($move['to'], 8);
            $toCol = $move['to'] % 8;
            $score += ($toRow - $fromRow) * $direction * 1.5;
            $score += (3.5 - abs($toCol - 3.5)) * 0.3;
            if ($move['capture'] && $this->captureMovesForPiece($sim, $move['to']) !== []) {
                $score += 7.0;
            }
            if ($opponent !== null) {
                $opponentMoves = $this->allMovesForPlayer($sim, (int) $opponent, null);
                foreach ($opponentMoves['captures'] as $opponentMove) {
                    if ($opponentMove['captured'] === $move['to']) {
                        $score -= 7.0;
                        break;
                    }
                }
                if ($opponentMoves['captures'] === [] && $opponentMoves['simple'] === []) {
                    $score += 1000.0;
                } elseif ($difficulty === BotDifficulty::HARD) {
                    // Nivel difícil: descuenta la mejor respuesta inmediata del rival (capturas/coronación).
                    $worstReply = 0.0;
                    foreach (array_merge($opponentMoves['captures'], $opponentMoves['simple']) as $reply) {
                        $replyPiece = $sim['board'][$reply['from']] ?? null;
                        if (!is_array($replyPiece)) {
                            continue;
                        }
                        $replyScore = 0.0;
                        $replyState = $sim;
                        $replyState['board'][$reply['from']] = null;
                        $replyState['board'][$reply['to']] = $replyPiece;
                        if ($reply['captured'] !== null) {
                            $capturedByReply = $sim['board'][$reply['captured']] ?? null;
                            $replyScore += is_array($capturedByReply) && $capturedByReply['k'] ? 18.0 : 10.0;
                            $replyState['board'][$reply['captured']] = null;
                        }
                        if ($reply['promotes']) {
                            $replyScore += 8.0;
                            $replyState['board'][$reply['to']]['k'] = true;
                        }
                        if ($reply['capture'] && $this->captureMovesForPiece($replyState, $reply['to']) !== []) {
                            $replyScore += 6.0;
                        }
                        if ($replyScore > $worstReply) {
                            $worstReply = $replyScore;
                        }
                    }
                    if ($worstReply > 0) {
                        $score -= $worstReply * 0.85;
                    }
                }
            }
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestMove = $move;
            }
        }
        return ['type' => 'move', 'from' => $bestMove['from'], 'to' => $bestMove['to']];
    }

    // ------------------------------------------------------------------
    // Generación de movimientos
    // ------------------------------------------------------------------

    /**
     * @return list<array{from:int,to:int,captured:?int,promotes:bool,capture:bool}>
     */
    private function legalMovesForTurn(array $state): array
    {
        $playerId = (int) $state['turn_player_id'];
        $forced = $state['forced_piece_index'];
        if ($forced !== null) {
            $forcedMoves = $this->captureMovesForPiece($state, (int) $forced);
            if ($forcedMoves !== []) {
                return $forcedMoves;
            }
            $forced = null;
        }
        $moves = $this->allMovesForPlayer($state, $playerId, $forced);
        return $moves['captures'] !== [] ? $moves['captures'] : $moves['simple'];
    }

    /**
     * @return array{captures: list<array{from:int,to:int,captured:?int,promotes:bool,capture:bool}>, simple: list<array{from:int,to:int,captured:?int,promotes:bool,capture:bool}>}
     */
    private function allMovesForPlayer(array $state, int $playerId, ?int $forcedIndex): array
    {
        $captures = [];
        $simple = [];
        foreach ($state['board'] as $index => $piece) {
            if (!is_array($piece) || $piece['p'] !== $playerId) {
                continue;
            }
            if ($forcedIndex !== null && $index !== $forcedIndex) {
                continue;
            }
            foreach ($this->movesForPiece($state, $index) as $move) {
                if ($move['capture']) {
                    $captures[] = $move;
                } else {
                    $simple[] = $move;
                }
            }
        }
        return ['captures' => $captures, 'simple' => $simple];
    }

    /**
     * @return list<array{from:int,to:int,captured:?int,promotes:bool,capture:bool}>
     */
    private function captureMovesForPiece(array $state, int $index): array
    {
        return array_values(array_filter(
            $this->movesForPiece($state, $index),
            static fn (array $move): bool => $move['capture']
        ));
    }

    /**
     * @return list<array{from:int,to:int,captured:?int,promotes:bool,capture:bool}>
     */
    private function movesForPiece(array $state, int $index): array
    {
        $piece = $state['board'][$index] ?? null;
        if (!is_array($piece)) {
            return [];
        }
        $playerId = (int) $piece['p'];
        $king = (bool) $piece['k'];
        $dir = $this->forwardDirection($state, $playerId);
        $row = intdiv($index, 8);
        $col = $index % 8;
        $moves = [];

        $directions = $king ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[$dir, -1], [$dir, 1]];

        foreach ($directions as [$dr, $dc]) {
            if ($king) {
                $capturedIndex = null;
                for ($distance = 1; ; $distance++) {
                    $nr = $row + $dr * $distance;
                    $nc = $col + $dc * $distance;
                    if (!$this->inside($nr, $nc)) {
                        break;
                    }
                    $targetIndex = $nr * 8 + $nc;
                    $target = $state['board'][$targetIndex];
                    if ($target === null) {
                        $moves[] = [
                            'from' => $index,
                            'to' => $targetIndex,
                            'captured' => $capturedIndex,
                            'promotes' => false,
                            'capture' => $capturedIndex !== null,
                        ];
                        continue;
                    }
                    if ($capturedIndex !== null || $target['p'] === $playerId) {
                        break;
                    }
                    $capturedIndex = $targetIndex;
                }
                continue;
            }

            // Movimiento simple
            $nr = $row + $dr;
            $nc = $col + $dc;
            if (!$this->inside($nr, $nc)) {
                continue;
            }
            if ($state['board'][$nr * 8 + $nc] === null) {
                $moves[] = [
                    'from' => $index,
                    'to' => $nr * 8 + $nc,
                    'captured' => null,
                    'promotes' => $nr === ($dir === -1 ? 0 : 7),
                    'capture' => false,
                ];
                continue;
            }
            // Captura: casilla adyacente ocupada por rival y siguiente libre.
            $adjacent = $state['board'][$nr * 8 + $nc];
            if (!is_array($adjacent) || $adjacent['p'] === $playerId) {
                continue;
            }
            $lr = $row + 2 * $dr;
            $lc = $col + 2 * $dc;
            if ($this->inside($lr, $lc) && $state['board'][$lr * 8 + $lc] === null) {
                $moves[] = [
                    'from' => $index,
                    'to' => $lr * 8 + $lc,
                    'captured' => $nr * 8 + $nc,
                    'promotes' => $lr === ($dir === -1 ? 0 : 7),
                    'capture' => true,
                ];
            }
        }
        return $moves;
    }

    /** @param array<string, mixed> $state */
    private function forwardDirection(array $state, int $playerId): int
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        return $playerId === $ids[0] ? -1 : 1;
    }

    private function inside(int $row, int $col): bool
    {
        return $row >= 0 && $row < 8 && $col >= 0 && $col < 8;
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Bingo familiar · 2 a 8 jugadores.
 * - El anfitrión controla el sorteo (manual o automático) y puede pausar la partida.
 * - Cada jugador recibe un cartón 5×5 único (B 1-15, I 16-30, N 31-45, G 46-60, O 61-75) con centro LIBRE.
 * - Cada jugador marca sus números; el servidor valida que el número haya salido y valida los BINGO.
 * - Se juega una ronda por cada patrón seleccionado (línea, X, L, T, cuatro esquinas o cartón lleno).
 * - Al completar una modalidad, el jugador que canta BINGO primero gana esa ronda; el anfitrión avanza a la siguiente.
 */
final class BingoEngine extends AbstractGame
{
    public const MODALITIES = [
        'linea' => [
            'label' => 'Cualquier línea',
            'description' => 'Completa una fila, una columna o cualquiera de las dos diagonales.',
        ],
        'x' => [
            'label' => 'X',
            'description' => 'Completa las dos diagonales: 9 casillas contando el centro libre.',
        ],
        'l' => [
            'label' => 'L',
            'description' => 'Completa dos brazos de 5 casillas que se juntan en una esquina.',
        ],
        't' => [
            'label' => 'T',
            'description' => 'Completa una línea de 5 y otra perpendicular que nace en su centro.',
        ],
        'esquinas' => [
            'label' => 'Cuatro esquinas (4)',
            'description' => 'Marca las cuatro esquinas. Es un patrón ganador propio, no cartón lleno ni X.',
        ],
        'carton_lleno' => [
            'label' => 'Cartón lleno',
            'description' => 'Marca todas las casillas del cartón.',
        ],
    ];

    public const DEFAULT_MODALITIES = ['linea'];
    private const LEGACY_MODALITIES = ['linea_horizontal', 'linea_vertical', 'diagonal'];
    public const AUTO_DRAW_MS = 4000;
    public const MIN_NUMBER = 1;
    public const MAX_NUMBER = 75;
    public const SIZE = 5;
    public const FREE_INDEX = 12;

    public function slug(): string
    {
        return 'bingo-familiar';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    /** @return list<string> */
    public static function modalityIds(): array
    {
        return array_keys(self::MODALITIES);
    }

    /**
     * @return list<array{id:string,label:string,description:string}>
     */
    public static function availableModalities(): array
    {
        $out = [];
        foreach (self::MODALITIES as $id => $meta) {
            $out[] = [
                'id' => $id,
                'label' => $meta['label'],
                'description' => $meta['description'],
            ];
        }
        return $out;
    }

    public static function isValidModality(mixed $value): bool
    {
        return is_string($value) && (isset(self::MODALITIES[$value]) || in_array($value, self::LEGACY_MODALITIES, true));
    }

    public static function isValidModalitiesList(mixed $value): bool
    {
        if (!is_array($value) || $value === []) {
            return false;
        }
        foreach ($value as $item) {
            if (!self::isValidModality($item)) {
                return false;
            }
        }
        return true;
    }

    /**
     * @return list<string>
     */
    public static function normalizeModalities(mixed $value): array
    {
        $picked = [];
        if (is_array($value)) {
            foreach ($value as $item) {
                if (self::isValidModality($item)) {
                    $canonical = in_array($item, self::LEGACY_MODALITIES, true) ? 'linea' : (string) $item;
                    $picked[$canonical] = true;
                }
            }
        }
        $ordered = [];
        foreach (self::modalityIds() as $id) {
            if (isset($picked[$id])) {
                $ordered[] = $id;
            }
        }
        return $ordered === [] ? self::DEFAULT_MODALITIES : $ordered;
    }

    public static function modalityLabel(string $id): string
    {
        $canonical = in_array($id, self::LEGACY_MODALITIES, true) ? 'linea' : $id;
        return self::MODALITIES[$canonical]['label'] ?? $id;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'El bingo necesita al menos 2 jugadores.');
        }
        if (count($ids) > 8) {
            throw new ApiException(409, 'TOO_MANY_PLAYERS', 'El bingo admite como máximo 8 jugadores.');
        }
        $modalities = self::normalizeModalities($options['modalities'] ?? null);
        $hostId = (int) ($options['host_player_id'] ?? 0);
        if (!in_array($hostId, $ids, true)) {
            $hostId = $ids[0];
        }
        $cards = [];
        $seenSignatures = [];
        $marks = [];
        $scores = [];
        foreach ($ids as $id) {
            $attempts = 0;
            do {
                $card = $this->generateCard();
                $signature = implode(',', array_map(static fn (?int $v): string => $v === null ? 'F' : (string) $v, $card));
                $attempts++;
            } while (isset($seenSignatures[$signature]) && $attempts < 200);
            $seenSignatures[$signature] = true;
            $cards[$id] = $card;
            $marks[$id] = [];
            $scores[$id] = 0;
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'host_player_id' => $hostId,
            'modalities' => $modalities,
            'round_index' => 0,
            'drawn' => [],
            'last_number' => null,
            'last_drawn_at' => null,
            'paused' => false,
            'auto_draw' => false,
            'draw_interval_ms' => self::AUTO_DRAW_MS,
            'next_draw_at' => null,
            'cards' => $cards,
            'marks' => $marks,
            'scores' => $scores,
            'round_winners' => [],
            'rounds_history' => [],
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $roundIndex = (int) $state['round_index'];
        $cards = is_array($state['cards'] ?? null) ? $state['cards'] : [];
        $marks = is_array($state['marks'] ?? null) ? $state['marks'] : [];
        $card = $cards[$viewerPlayerId] ?? null;
        $yourMarks = $marks[$viewerPlayerId] ?? [];
        return [
            'phase' => (string) $state['phase'],
            'player_ids' => $state['player_ids'],
            'host_player_id' => (int) $state['host_player_id'],
            'modalities' => $state['modalities'],
            'current_modality' => $state['modalities'][$roundIndex] ?? null,
            'round_index' => $roundIndex,
            'round_number' => $roundIndex + 1,
            'total_rounds' => count($state['modalities']),
            'drawn' => $state['drawn'],
            'last_number' => $state['last_number'],
            'last_drawn_at' => $state['last_drawn_at'],
            'paused' => (bool) $state['paused'],
            'auto_draw' => (bool) $state['auto_draw'],
            'draw_interval_ms' => (int) $state['draw_interval_ms'],
            'next_draw_at' => $state['next_draw_at'],
            'scores' => $state['scores'],
            'round_winners' => $state['round_winners'],
            'rounds_history' => $state['rounds_history'],
            'your_card' => is_array($card) ? array_values($card) : null,
            'your_marks' => array_values(array_map('intval', is_array($yourMarks) ? $yourMarks : [])),
            'forfeited_by' => $state['forfeited_by'],
            'modality_catalog' => self::availableModalities(),
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'finished') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }

        if ($type === 'draw') {
            $this->assertHost($state, $playerId, 'Solo el anfitrión puede sacar números.');
            if ($state['phase'] !== 'playing') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La ronda actual ya terminó. Inicia la siguiente o finaliza la partida.');
            }
            if ((bool) $state['paused']) {
                throw new ApiException(409, 'GAME_PAUSED', 'La partida está en pausa. Reanúdala para sacar más números.');
            }
            $drawn = array_map('intval', is_array($state['drawn'] ?? null) ? $state['drawn'] : []);
            if (count($drawn) >= self::MAX_NUMBER) {
                throw new ApiException(409, 'ALL_NUMBERS_DRAWN', 'Ya salieron todos los números del bombo.');
            }
            $remaining = array_values(array_diff(range(self::MIN_NUMBER, self::MAX_NUMBER), $drawn));
            $number = $remaining[random_int(0, count($remaining) - 1)];
            return $this->applyDraw($state, $number, $nowMs);
        }

        if ($type === 'auto') {
            $this->assertHost($state, $playerId, 'Solo el anfitrión puede activar el sorteo automático.');
            if ($state['phase'] !== 'playing') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'El sorteo automático solo funciona mientras la ronda está activa.');
            }
            $enabled = $action['enabled'] ?? null;
            if (!is_bool($enabled)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Indica si quieres activar o pausar el sorteo automático.');
            }
            $state['auto_draw'] = $enabled;
            $drawnCount = count(is_array($state['drawn'] ?? null) ? $state['drawn'] : []);
            $state['next_draw_at'] = ($enabled && !$state['paused'] && $drawnCount < self::MAX_NUMBER)
                ? $nowMs + (int) $state['draw_interval_ms']
                : null;
            return $state;
        }

        if ($type === 'pause') {
            $this->assertHost($state, $playerId, 'Solo el anfitrión puede pausar la partida.');
            if ($state['phase'] !== 'playing') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Solo se puede pausar una ronda en juego.');
            }
            $paused = $action['paused'] ?? null;
            if (!is_bool($paused)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Indica si quieres pausar o reanudar la partida.');
            }
            $state['paused'] = $paused;
            $drawnCount = count(is_array($state['drawn'] ?? null) ? $state['drawn'] : []);
            $state['next_draw_at'] = (!$paused && (bool) $state['auto_draw'] && $drawnCount < self::MAX_NUMBER)
                ? $nowMs + (int) $state['draw_interval_ms']
                : null;
            return $state;
        }

        if ($type === 'mark') {
            if ($state['phase'] !== 'playing') {
                throw new ApiException(409, 'INVALID_MOVE', 'La ronda ya terminó. Espera la siguiente o los resultados.');
            }
            $index = $this->requireInt($action['index'] ?? null, 'Casilla inválida.');
            if ($index < 0 || $index > 24) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Casilla inválida.');
            }
            if ($index === self::FREE_INDEX) {
                throw new ApiException(409, 'INVALID_MOVE', 'La casilla central es LIBRE y ya cuenta como marcada.');
            }
            $card = $state['cards'][$playerId] ?? null;
            if (!is_array($card)) {
                throw new ApiException(500, 'STATE_ERROR', 'No se encontró tu cartón.');
            }
            $number = $card[$index] ?? null;
            if (!is_int($number)) {
                throw new ApiException(409, 'INVALID_MOVE', 'Esa casilla no tiene número.');
            }
            $drawnSet = array_fill_keys(array_map('intval', is_array($state['drawn'] ?? null) ? $state['drawn'] : []), true);
            if (!isset($drawnSet[$number])) {
                throw new ApiException(409, 'INVALID_MOVE', 'Ese número todavía no ha salido. Espera a que lo canten.');
            }
            $marks = is_array($state['marks'][$playerId] ?? null) ? array_map('intval', $state['marks'][$playerId]) : [];
            if (in_array($index, $marks, true)) {
                $marks = array_values(array_filter($marks, static fn (int $i): bool => $i !== $index));
            } else {
                $marks[] = $index;
            }
            $state['marks'][$playerId] = array_values($marks);
            return $state;
        }

        if ($type === 'bingo') {
            if ($state['phase'] !== 'playing') {
                throw new ApiException(409, 'INVALID_MOVE', 'La ronda ya terminó.');
            }
            $card = $state['cards'][$playerId] ?? null;
            if (!is_array($card)) {
                throw new ApiException(500, 'STATE_ERROR', 'No se encontró tu cartón.');
            }
            $drawnSet = array_fill_keys(array_map('intval', is_array($state['drawn'] ?? null) ? $state['drawn'] : []), true);
            $roundIndex = (int) $state['round_index'];
            $modality = (string) ($state['modalities'][$roundIndex] ?? self::DEFAULT_MODALITIES[0]);
            if (!$this->hasWinningPattern($card, $drawnSet, $modality)) {
                throw new ApiException(
                    409,
                    'INVALID_BINGO',
                    'Todavía no completas «' . self::modalityLabel($modality) . '». Sigue marcando números.'
                );
            }
            $state['round_winners'] = [$playerId];
            $state['scores'][$playerId] = (int) ($state['scores'][$playerId] ?? 0) + 1;
            $state['rounds_history'][] = [
                'round' => $roundIndex + 1,
                'modality' => $modality,
                'winner_player_ids' => [$playerId],
                'reason' => 'bingo',
                'at' => $nowMs,
            ];
            $state['paused'] = false;
            $state['next_draw_at'] = null;
            $isLast = $roundIndex + 1 >= count($state['modalities']);
            $state['phase'] = $isLast ? 'finished' : 'round_finished';
            return $state;
        }

        if ($type === 'next_round') {
            $this->assertHost($state, $playerId, 'Solo el anfitrión puede iniciar la siguiente ronda.');
            if ($state['phase'] !== 'round_finished') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La ronda actual todavía no ha terminado.');
            }
            $nextIndex = (int) $state['round_index'] + 1;
            if (!isset($state['modalities'][$nextIndex])) {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'No hay más rondas en esta partida.');
            }
            $state['round_index'] = $nextIndex;
            $state['drawn'] = [];
            $state['last_number'] = null;
            $state['last_drawn_at'] = null;
            $state['round_winners'] = [];
            $state['paused'] = false;
            $state['phase'] = 'playing';
            $state['next_draw_at'] = (bool) $state['auto_draw'] ? $nowMs + (int) $state['draw_interval_ms'] : null;
            $marks = [];
            foreach ($state['player_ids'] as $id) {
                $marks[(int) $id] = [];
            }
            $state['marks'] = $marks;
            return $state;
        }

        if ($type === 'finish') {
            $this->assertHost($state, $playerId, 'Solo el anfitrión puede finalizar la partida.');
            $state['phase'] = 'finished';
            $state['paused'] = false;
            $state['next_draw_at'] = null;
            return $state;
        }

        throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
    }

    public function needsAdvance(array $state, int $nowMs): bool
    {
        if (($state['phase'] ?? '') !== 'playing') {
            return false;
        }
        if ((bool) ($state['paused'] ?? false) || !(bool) ($state['auto_draw'] ?? false)) {
            return false;
        }
        $next = $state['next_draw_at'] ?? null;
        if (!is_int($next) || $nowMs < $next) {
            return false;
        }
        $drawn = is_array($state['drawn'] ?? null) ? $state['drawn'] : [];
        return count($drawn) < self::MAX_NUMBER;
    }

    public function advance(array $state, int $nowMs): ?array
    {
        if (!$this->needsAdvance($state, $nowMs)) {
            return null;
        }
        $drawn = array_map('intval', is_array($state['drawn'] ?? null) ? $state['drawn'] : []);
        $remaining = array_values(array_diff(range(self::MIN_NUMBER, self::MAX_NUMBER), $drawn));
        if ($remaining === []) {
            $state['next_draw_at'] = null;
            return $state;
        }
        $number = $remaining[random_int(0, count($remaining) - 1)];
        return $this->applyDraw($state, $number, $nowMs);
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
        unset($state['cards'][$leftPlayerId], $state['marks'][$leftPlayerId], $state['scores'][$leftPlayerId]);
        $state['round_winners'] = array_values(array_filter(
            is_array($state['round_winners'] ?? null) ? $state['round_winners'] : [],
            static fn (int $id): bool => $id !== $leftPlayerId
        ));
        if (is_array($state['rounds_history'] ?? null)) {
            foreach ($state['rounds_history'] as &$entry) {
                if (is_array($entry['winner_player_ids'] ?? null)) {
                    $entry['winner_player_ids'] = array_values(array_filter(
                        $entry['winner_player_ids'],
                        static fn (int $id): bool => $id !== $leftPlayerId
                    ));
                }
            }
            unset($entry);
        }
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['paused'] = false;
            $state['next_draw_at'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            return $state;
        }
        if ((int) $state['host_player_id'] === $leftPlayerId) {
            $state['host_player_id'] = (int) $remaining[0];
        }
        return $state;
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
            $rounds = [];
            foreach ($state['rounds_history'] as $entry) {
                $winnerIds = is_array($entry['winner_player_ids'] ?? null) ? $entry['winner_player_ids'] : [];
                if (in_array($id, $winnerIds, true)) {
                    $rounds[] = ['round' => (int) ($entry['round'] ?? 0), 'modality' => (string) ($entry['modality'] ?? '')];
                }
            }
            $details = ['rounds_won' => $score, 'rounds' => $rounds];
            if ($state['forfeited_by'] !== null) {
                $details['forfeited_by'] = (int) $state['forfeited_by'];
            }
            $rows[] = [
                'player_id' => $id,
                'score' => $score,
                'position' => $ranking['positions'][$id],
                'outcome' => $ranking['outcomes'][$id],
                'details' => $details,
            ];
        }
        usort($rows, static fn (array $a, array $b): int => $a['position'] <=> $b['position'] ?: $b['score'] <=> $a['score']);
        return $rows;
    }

    /**
     * @param array<string, mixed> $state
     */
    private function assertHost(array $state, int $playerId, string $message): void
    {
        if ((int) ($state['host_player_id'] ?? 0) !== $playerId) {
            throw new ApiException(403, 'FORBIDDEN', $message);
        }
    }

    /**
     * @param array<string, mixed> $state
     * @return array<string, mixed>
     */
    private function applyDraw(array $state, int $number, int $nowMs): array
    {
        $drawn = array_map('intval', is_array($state['drawn'] ?? null) ? $state['drawn'] : []);
        $drawn[] = $number;
        $state['drawn'] = $drawn;
        $state['last_number'] = $number;
        $state['last_drawn_at'] = $nowMs;
        $state['next_draw_at'] = (
            (bool) ($state['auto_draw'] ?? false)
            && !(bool) ($state['paused'] ?? false)
            && count($drawn) < self::MAX_NUMBER
        ) ? $nowMs + (int) ($state['draw_interval_ms'] ?? self::AUTO_DRAW_MS) : null;
        return $state;
    }

    /**
     * @return list<int|null>
     */
    private function generateCard(): array
    {
        $card = array_fill(0, 25, null);
        $ranges = [[1, 15], [16, 30], [31, 45], [46, 60], [61, 75]];
        foreach ($ranges as $col => [$min, $max]) {
            $pool = range($min, $max);
            for ($i = count($pool) - 1; $i > 0; $i--) {
                $j = random_int(0, $i);
                [$pool[$i], $pool[$j]] = [$pool[$j], $pool[$i]];
            }
            $picked = array_slice($pool, 0, 5);
            sort($picked);
            for ($row = 0; $row < 5; $row++) {
                $index = $row * 5 + $col;
                if ($index === self::FREE_INDEX) {
                    $card[$index] = null;
                    continue;
                }
                $card[$index] = (int) $picked[$row];
            }
        }
        return $card;
    }

    /**
     * @param list<int|null> $card
     * @param array<int, bool> $drawnSet
     */
    private function hasWinningPattern(array $card, array $drawnSet, string $modality): bool
    {
        $marked = static function (int $index) use ($card, $drawnSet): bool {
            if ($index === self::FREE_INDEX) {
                return true;
            }
            $value = $card[$index] ?? null;
            return is_int($value) && isset($drawnSet[$value]);
        };

        // Estados guardados por versiones anteriores pueden conservar los IDs legacy.
        if (in_array($modality, self::LEGACY_MODALITIES, true)) {
            $modality = 'linea';
        }

        if ($modality === 'linea') {
            for ($row = 0; $row < 5; $row++) {
                $ok = true;
                for ($col = 0; $col < 5; $col++) {
                    if (!$marked($row * 5 + $col)) {
                        $ok = false;
                        break;
                    }
                }
                if ($ok) {
                    return true;
                }
            }
            for ($col = 0; $col < 5; $col++) {
                $ok = true;
                for ($row = 0; $row < 5; $row++) {
                    if (!$marked($row * 5 + $col)) {
                        $ok = false;
                        break;
                    }
                }
                if ($ok) {
                    return true;
                }
            }
            $main = true;
            $anti = true;
            for ($i = 0; $i < 5; $i++) {
                if (!$marked($i * 5 + $i)) {
                    $main = false;
                }
                if (!$marked($i * 5 + (4 - $i))) {
                    $anti = false;
                }
            }
            return $main || $anti;
        }

        if ($modality === 'x') {
            for ($i = 0; $i < 5; $i++) {
                if (!$marked($i * 5 + $i) || !$marked($i * 5 + (4 - $i))) {
                    return false;
                }
            }
            return true;
        }

        if ($modality === 'l') {
            $patterns = [];
            foreach ([0, 4] as $edge) {
                foreach ([0, 4] as $cornerRow) {
                    $pattern = [];
                    for ($i = 0; $i < 5; $i++) {
                        $pattern[] = $i * 5 + $edge;
                        $pattern[] = $cornerRow * 5 + $i;
                    }
                    $patterns[] = array_values(array_unique($pattern));
                }
            }
            return $this->hasAnyMarkedPattern($patterns, $marked);
        }

        if ($modality === 't') {
            $patterns = [];
            $patterns[] = array_values(array_unique(array_merge(
                range(0, 4),
                array_map(static fn (int $row): int => $row * 5 + 2, range(1, 4)),
            )));
            $patterns[] = array_values(array_unique(array_merge(
                range(20, 24),
                array_map(static fn (int $row): int => $row * 5 + 2, range(0, 3)),
            )));
            $patterns[] = array_values(array_unique(array_merge(
                [0, 5, 10, 15, 20],
                array_map(static fn (int $col): int => 10 + $col, range(1, 4)),
            )));
            $patterns[] = array_values(array_unique(array_merge(
                [4, 9, 14, 19, 24],
                array_map(static fn (int $col): int => 10 + $col, range(0, 3)),
            )));
            return $this->hasAnyMarkedPattern($patterns, $marked);
        }

        if ($modality === 'esquinas') {
            return $marked(0) && $marked(4) && $marked(20) && $marked(24);
        }

        if ($modality === 'carton_lleno') {
            for ($i = 0; $i < 25; $i++) {
                if (!$marked($i)) {
                    return false;
                }
            }
            return true;
        }

        return false;
    }

    /**
     * @param list<list<int>> $patterns
     * @param callable(int): bool $marked
     */
    private function hasAnyMarkedPattern(array $patterns, callable $marked): bool
    {
        foreach ($patterns as $pattern) {
            $complete = true;
            foreach ($pattern as $index) {
                if (!$marked($index)) {
                    $complete = false;
                    break;
                }
            }
            if ($complete) {
                return true;
            }
        }
        return false;
    }
}

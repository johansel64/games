<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Dibuja y adivina · 2 a 8 jugadores.
 * Por rondas: un dibujante elige una palabra entre 3 opciones, la dibuja en un lienzo vectorial
 * (trazos sincronizados por el servidor) y los demás escriben sus respuestas. El primer acierto
 * suma 100 puntos al que adivina y 50 al dibujante. La palabra solo se revela al terminar la ronda.
 */
final class DrawGuessEngine extends AbstractGame
{
    public const CHOOSE_MS = 20000;
    public const DRAW_MS = 60000;
    public const REVEAL_MS = 5000;
    public const MAX_STROKES = 240;
    public const MAX_POINTS_PER_STROKE = 250;
    public const GUESS_POINTS = 100;
    public const DRAWER_POINTS = 50;

    /** @var list<string> */
    private const PALETTE = [
        '#2B2440', '#FF6B5E', '#FFC93C', '#2EC4A6', '#45C4EC',
        '#8B5CF6', '#F472B6', '#8B5E3C', '#F97316', '#FFFFFF',
    ];

    /** @var list<int> */
    private const BRUSH_SIZES = [8, 16, 28];

    /** @var list<string> */
    private const WORDS = [
        'helado', 'sol', 'luna', 'estrella', 'gato', 'perro', 'casa', 'árbol', 'flor', 'coche',
        'tren', 'avión', 'barco', 'globo', 'pastel', 'pizza', 'manzana', 'plátano', 'sandía', 'paraguas',
        'sombrero', 'gafas', 'reloj', 'teléfono', 'computadora', 'bicicleta', 'pelota', 'raqueta', 'pez', 'ballena',
        'pulpo', 'mariposa', 'abeja', 'araña', 'dinosaurio', 'dragón', 'robot', 'cohete', 'castillo', 'corona',
        'llave', 'candado', 'escalera', 'puente', 'montaña', 'playa', 'isla', 'nube', 'lluvia', 'arcoíris',
        'nieve', 'fantasma', 'calabaza', 'bruja', 'mago', 'guitarra', 'tambor', 'piano', 'taza', 'café',
        'hamburguesa', 'zanahoria', 'fresa', 'cereza', 'uvas', 'piña', 'cactus', 'caracol', 'tortuga', 'pingüino',
        'jirafa', 'elefante', 'león', 'tigre', 'ratón', 'corazón', 'campana', 'vela', 'linterna', 'mochila',
        'parque', 'faro', 'puerta', 'ventana', 'silla', 'mesa', 'libro', 'lápiz', 'tijeras', 'parche',
    ];

    public function slug(): string
    {
        return 'dibuja-y-adivina';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Dibuja y adivina necesita al menos 2 jugadores.');
        }
        $scores = [];
        foreach ($ids as $id) {
            $scores[$id] = 0;
        }
        $totalRounds = min(count($ids), 5);
        return [
            'phase' => 'choosing',
            'player_ids' => $ids,
            'scores' => $scores,
            'round' => 1,
            'total_rounds' => $totalRounds,
            'drawer_player_id' => $ids[0],
            'word_options' => $this->pickWordOptions([]),
            'word' => null,
            'used_words' => [],
            'deadline_at' => $nowMs + self::CHOOSE_MS,
            'choose_ms' => self::CHOOSE_MS,
            'draw_ms' => self::DRAW_MS,
            'reveal_ms' => self::REVEAL_MS,
            'strokes' => [],
            'guessed_player_id' => null,
            'round_reason' => null,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $phase = (string) $state['phase'];
        $isDrawer = (int) $state['drawer_player_id'] === $viewerPlayerId;
        $revealed = $phase === 'reveal' || $phase === 'finished' || $state['forfeited_by'] !== null;
        $showWord = $isDrawer || $revealed;
        $word = $state['word'];
        $pattern = null;
        if (is_string($word) && !$showWord) {
            $chars = preg_split('//u', $word, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $pattern = implode(' ', array_map(static fn (string $c): string => $c === ' ' ? '·' : '_', $chars));
        }
        return [
            'phase' => $phase,
            'player_ids' => $state['player_ids'],
            'scores' => $state['scores'],
            'round' => $state['round'],
            'total_rounds' => $state['total_rounds'],
            'drawer_player_id' => $state['drawer_player_id'],
            'is_drawer' => $isDrawer,
            'deadline_at' => $state['deadline_at'],
            'choose_ms' => $state['choose_ms'],
            'draw_ms' => $state['draw_ms'],
            'reveal_ms' => $state['reveal_ms'],
            'strokes' => $state['strokes'],
            'guessed_player_id' => $state['guessed_player_id'],
            'round_reason' => $state['round_reason'],
            'forfeited_by' => $state['forfeited_by'],
            'revealed' => $revealed,
            'word' => $showWord ? $word : null,
            'word_options' => $isDrawer && $phase === 'choosing' ? $state['word_options'] : [],
            'word_pattern' => $pattern,
            'word_length' => is_string($word) ? mb_strlen($word, 'UTF-8') : null,
            'palette' => self::PALETTE,
            'brush_sizes' => self::BRUSH_SIZES,
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'finished') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        $isDrawer = (int) $state['drawer_player_id'] === $playerId;

        if ($type === 'choose_word') {
            if (!$isDrawer || $state['phase'] !== 'choosing') {
                throw new ApiException(409, 'INVALID_MOVE', 'Solo el dibujante puede elegir la palabra.');
            }
            $index = $this->requireInt($action['word_index'] ?? null, 'Elige una de las palabras propuestas.');
            $options = $state['word_options'];
            if ($index < 0 || $index >= count($options)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Esa palabra no está entre las opciones.');
            }
            return $this->beginDrawing($state, (string) $options[$index], $nowMs);
        }

        if ($type === 'stroke') {
            if (!$isDrawer || $state['phase'] !== 'drawing') {
                throw new ApiException(409, 'INVALID_MOVE', 'Solo el dibujante puede pintar en este momento.');
            }
            if (count($state['strokes']) >= self::MAX_STROKES) {
                throw new ApiException(409, 'INVALID_MOVE', 'El lienzo está lleno. Usa Deshacer o espera la siguiente ronda.');
            }
            $color = $action['color'] ?? null;
            if (!is_string($color) || !in_array($color, self::PALETTE, true)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Color de trazo inválido.');
            }
            $size = $this->requireInt($action['size'] ?? null, 'Grosor de trazo inválido.');
            if (!in_array($size, self::BRUSH_SIZES, true)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Grosor de trazo inválido.');
            }
            $rawPoints = $action['points'] ?? null;
            if (!is_array($rawPoints) || count($rawPoints) < 1 || count($rawPoints) > self::MAX_POINTS_PER_STROKE) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Trazo inválido.');
            }
            $points = [];
            foreach ($rawPoints as $point) {
                if (!is_array($point) || count($point) !== 2) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Trazo inválido.');
                }
                $x = $point[0] ?? null;
                $y = $point[1] ?? null;
                if ((!is_int($x) && !is_float($x)) || (!is_int($y) && !is_float($y))) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Trazo inválido.');
                }
                $points[] = [
                    max(0, min(1000, (int) round((float) $x))),
                    max(0, min(1000, (int) round((float) $y))),
                ];
            }
            $state['strokes'][] = [
                'color' => $color,
                'size' => $size,
                'points' => $points,
            ];
            return $state;
        }

        if ($type === 'undo') {
            if (!$isDrawer || $state['phase'] !== 'drawing') {
                throw new ApiException(409, 'INVALID_MOVE', 'Solo el dibujante puede deshacer.');
            }
            array_pop($state['strokes']);
            return $state;
        }

        if ($type === 'guess') {
            if ($isDrawer) {
                throw new ApiException(409, 'INVALID_MOVE', 'El dibujante no puede adivinar su propia palabra.');
            }
            if ($state['phase'] !== 'drawing') {
                throw new ApiException(409, 'INVALID_MOVE', 'Espera a que empiece el dibujo.');
            }
            $raw = $action['text'] ?? null;
            if (!is_string($raw)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una palabra para adivinar.');
            }
            $guess = $this->normalizeWord($raw);
            if ($guess === '') {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una palabra para adivinar.');
            }
            if ($state['word'] !== null && $guess === $this->normalizeWord((string) $state['word'])) {
                $drawerId = (int) $state['drawer_player_id'];
                $state['guessed_player_id'] = $playerId;
                $state['scores'][$playerId] = (int) ($state['scores'][$playerId] ?? 0) + self::GUESS_POINTS;
                $state['scores'][$drawerId] = (int) ($state['scores'][$drawerId] ?? 0) + self::DRAWER_POINTS;
                $state['phase'] = 'reveal';
                $state['round_reason'] = 'acierto';
                $state['deadline_at'] = $nowMs + (int) $state['reveal_ms'];
            }
            return $state;
        }

        throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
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
        if (count($state['player_ids']) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            return $state;
        }
        if ($nowMs < (int) $state['deadline_at']) {
            return null;
        }

        if ($state['phase'] === 'choosing') {
            $options = $state['word_options'];
            return $this->beginDrawing($state, (string) $options[0], $nowMs);
        }

        if ($state['phase'] === 'drawing') {
            $state['phase'] = 'reveal';
            $state['round_reason'] = 'tiempo';
            $state['guessed_player_id'] = null;
            $state['deadline_at'] = $nowMs + (int) $state['reveal_ms'];
            return $state;
        }

        if ($state['phase'] === 'reveal') {
            if ((int) $state['round'] >= (int) $state['total_rounds']) {
                $state['phase'] = 'finished';
                $state['deadline_at'] = null;
                return $state;
            }
            return $this->beginNextRound($state, $nowMs);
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
        $nextAfter = $this->nextPlayer($ids, $leftPlayerId);
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $wasDrawer = (int) $state['drawer_player_id'] === $leftPlayerId;
        $state['player_ids'] = $remaining;
        unset($state['scores'][$leftPlayerId]);

        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            $state['guessed_player_id'] = null;
            $state['round_reason'] = 'abandono';
            return $state;
        }

        if ($wasDrawer && in_array($state['phase'], ['choosing', 'drawing'], true)) {
            // El dibujante se fue antes de terminar la ronda: se reinicia la ronda con el siguiente.
            $newDrawer = in_array($nextAfter, $remaining, true) ? $nextAfter : $remaining[0];
            $state['drawer_player_id'] = $newDrawer;
            $state['word'] = null;
            $state['word_options'] = $this->pickWordOptions($state['used_words']);
            $state['strokes'] = [];
            $state['guessed_player_id'] = null;
            $state['round_reason'] = null;
            $state['phase'] = 'choosing';
            $state['deadline_at'] = $nowMs + (int) $state['choose_ms'];
        } elseif ($wasDrawer && $state['phase'] === 'reveal') {
            // Igual que en Charadas: beginNextRound avanza desde drawer_player_id;
            // fijar al predecesor del siguiente evita repetir jugador y saltarse a otro.
            $desired = in_array($nextAfter, $remaining, true) ? $nextAfter : $remaining[0];
            $position = array_search($desired, $remaining, true);
            $state['drawer_player_id'] = $remaining[(($position === false ? 0 : $position) - 1 + count($remaining)) % count($remaining)];
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        /** @var array<int, int> $scores */
        $scores = $state['scores'];
        if (count($ids) === 1) {
            return [['player_id' => $ids[0], 'score' => (int) ($scores[$ids[0]] ?? 0), 'position' => 1, 'outcome' => 'win', 'details' => []]];
        }
        $ranking = $this->rankByScore($ids, $scores);
        $rows = [];
        foreach ($ids as $id) {
            $rows[] = [
                'player_id' => $id,
                'score' => (int) ($scores[$id] ?? 0),
                'position' => $ranking['positions'][$id],
                'outcome' => $ranking['outcomes'][$id],
                'details' => [],
            ];
        }
        usort($rows, static fn (array $a, array $b): int => $a['position'] <=> $b['position'] ?: $b['score'] <=> $a['score']);
        return $rows;
    }

    // ------------------------------------------------------------------

    /** @param array<string, mixed> $state */
    private function beginDrawing(array $state, string $word, int $nowMs): array
    {
        $state['word'] = $word;
        $normalized = $this->normalizeWord($word);
        if (!in_array($normalized, $state['used_words'], true)) {
            $state['used_words'][] = $normalized;
        }
        $state['phase'] = 'drawing';
        $state['strokes'] = [];
        $state['guessed_player_id'] = null;
        $state['round_reason'] = null;
        $state['deadline_at'] = $nowMs + (int) $state['draw_ms'];
        return $state;
    }

    /** @param array<string, mixed> $state */
    private function beginNextRound(array $state, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $current = (int) $state['drawer_player_id'];
        $next = in_array($current, $ids, true) ? $this->nextPlayer($ids, $current) : $ids[0];

        $state['round'] = (int) $state['round'] + 1;
        $state['drawer_player_id'] = $next;
        $state['word'] = null;
        $state['word_options'] = $this->pickWordOptions($state['used_words']);
        $state['strokes'] = [];
        $state['guessed_player_id'] = null;
        $state['round_reason'] = null;
        $state['phase'] = 'choosing';
        $state['deadline_at'] = $nowMs + (int) $state['choose_ms'];
        return $state;
    }

    /**
     * @param list<string> $used
     * @return list<string>
     */
    private function pickWordOptions(array $used): array
    {
        $pool = [];
        foreach (self::WORDS as $word) {
            if (!in_array($this->normalizeWord($word), $used, true)) {
                $pool[] = $word;
            }
        }
        if (count($pool) < 3) {
            $pool = self::WORDS;
        }
        for ($i = count($pool) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$pool[$i], $pool[$j]] = [$pool[$j], $pool[$i]];
        }
        return array_slice($pool, 0, 3);
    }

    public function normalizeWord(string $word): string
    {
        $word = mb_strtolower(trim($word), 'UTF-8');
        $word = strtr($word, [
            'á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a',
            'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e',
            'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i',
            'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o',
            'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u',
            'ñ' => 'n', 'ç' => 'c',
        ]);
        $word = (string) preg_replace('/\s+/u', ' ', $word);
        $word = (string) preg_replace('/[^a-z ]/', '', $word);
        return trim($word);
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Charadas · 2 a 8 jugadores.
 * Por rondas, una persona elige una palabra/acción entre 3 opciones y la representa sin hablar
 * (en persona o por videollamada). Los demás escriben sus respuestas en la app. El primer acierto
 * suma 100 puntos al que adivina y 50 a quien actúa; si nadie acierta o la persona se rinde, no hay puntos.
 */
final class CharadesEngine extends AbstractGame
{
    public const CHOOSE_MS = 15000;
    public const ACT_MS = 60000;
    public const REVEAL_MS = 5000;
    public const GUESS_POINTS = 100;
    public const ACTOR_POINTS = 50;

    /** @var list<array{word:string,category:string}> */
    private const ITEMS = [
        ['word' => 'barrer', 'category' => 'Acciones'],
        ['word' => 'saltar', 'category' => 'Acciones'],
        ['word' => 'nadar', 'category' => 'Acciones'],
        ['word' => 'cocinar', 'category' => 'Acciones'],
        ['word' => 'dormir', 'category' => 'Acciones'],
        ['word' => 'estornudar', 'category' => 'Acciones'],
        ['word' => 'lavarse los dientes', 'category' => 'Acciones'],
        ['word' => 'peinarse', 'category' => 'Acciones'],
        ['word' => 'conducir', 'category' => 'Acciones'],
        ['word' => 'pescar', 'category' => 'Acciones'],
        ['word' => 'pintar', 'category' => 'Acciones'],
        ['word' => 'leer un libro', 'category' => 'Acciones'],
        ['word' => 'tocar la guitarra', 'category' => 'Acciones'],
        ['word' => 'montar en bicicleta', 'category' => 'Acciones'],
        ['word' => 'volar', 'category' => 'Acciones'],
        ['word' => 'patinar', 'category' => 'Acciones'],
        ['word' => 'hacer malabares', 'category' => 'Acciones'],
        ['word' => 'escalar', 'category' => 'Acciones'],
        ['word' => 'regar las plantas', 'category' => 'Acciones'],
        ['word' => 'preparar café', 'category' => 'Acciones'],
        ['word' => 'pingüino', 'category' => 'Animales'],
        ['word' => 'cangrejo', 'category' => 'Animales'],
        ['word' => 'elefante', 'category' => 'Animales'],
        ['word' => 'mono', 'category' => 'Animales'],
        ['word' => 'serpiente', 'category' => 'Animales'],
        ['word' => 'rana', 'category' => 'Animales'],
        ['word' => 'perro', 'category' => 'Animales'],
        ['word' => 'gato', 'category' => 'Animales'],
        ['word' => 'león', 'category' => 'Animales'],
        ['word' => 'tortuga', 'category' => 'Animales'],
        ['word' => 'abeja', 'category' => 'Animales'],
        ['word' => 'dinosaurio', 'category' => 'Animales'],
        ['word' => 'gallina', 'category' => 'Animales'],
        ['word' => 'murciélago', 'category' => 'Animales'],
        ['word' => 'bombero', 'category' => 'Oficios'],
        ['word' => 'chef', 'category' => 'Oficios'],
        ['word' => 'médico', 'category' => 'Oficios'],
        ['word' => 'maestro', 'category' => 'Oficios'],
        ['word' => 'astronauta', 'category' => 'Oficios'],
        ['word' => 'mago', 'category' => 'Oficios'],
        ['word' => 'payaso', 'category' => 'Oficios'],
        ['word' => 'músico', 'category' => 'Oficios'],
        ['word' => 'pintor', 'category' => 'Oficios'],
        ['word' => 'detective', 'category' => 'Oficios'],
        ['word' => 'jardinero', 'category' => 'Oficios'],
        ['word' => 'carpintero', 'category' => 'Oficios'],
        ['word' => 'fotógrafo', 'category' => 'Oficios'],
        ['word' => 'paraguas', 'category' => 'Objetos'],
        ['word' => 'reloj despertador', 'category' => 'Objetos'],
        ['word' => 'teléfono', 'category' => 'Objetos'],
        ['word' => 'escoba', 'category' => 'Objetos'],
        ['word' => 'guitarra', 'category' => 'Objetos'],
        ['word' => 'bicicleta', 'category' => 'Objetos'],
        ['word' => 'avión', 'category' => 'Objetos'],
        ['word' => 'tren', 'category' => 'Objetos'],
        ['word' => 'robot', 'category' => 'Objetos'],
        ['word' => 'espejo', 'category' => 'Objetos'],
        ['word' => 'ventilador', 'category' => 'Objetos'],
        ['word' => 'microondas', 'category' => 'Objetos'],
        ['word' => 'superhéroe', 'category' => 'Fantasía'],
        ['word' => 'dragón', 'category' => 'Fantasía'],
        ['word' => 'fantasma', 'category' => 'Fantasía'],
        ['word' => 'bruja', 'category' => 'Fantasía'],
        ['word' => 'hada', 'category' => 'Fantasía'],
        ['word' => 'vampiro', 'category' => 'Fantasía'],
        ['word' => 'pirata', 'category' => 'Fantasía'],
        ['word' => 'unicornio', 'category' => 'Fantasía'],
        ['word' => 'hombre lobo', 'category' => 'Fantasía'],
        ['word' => 'sirena', 'category' => 'Fantasía'],
        ['word' => 'gigante', 'category' => 'Fantasía'],
        ['word' => 'extraterrestre', 'category' => 'Fantasía'],
    ];

    public function slug(): string
    {
        return 'charadas';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Charadas necesita al menos 2 jugadores.');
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
            'total_rounds' => min(count($ids), 5),
            'actor_player_id' => $ids[0],
            'word_options' => $this->pickOptions([], []),
            'word' => null,
            'used_words' => [],
            'deadline_at' => $nowMs + self::CHOOSE_MS,
            'choose_ms' => self::CHOOSE_MS,
            'act_ms' => self::ACT_MS,
            'reveal_ms' => self::REVEAL_MS,
            'guessed_player_id' => null,
            'round_reason' => null,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $phase = (string) $state['phase'];
        $isActor = (int) $state['actor_player_id'] === $viewerPlayerId;
        $revealed = $phase === 'reveal' || $phase === 'finished' || $state['forfeited_by'] !== null;
        $showWord = $isActor || $revealed;
        $word = $state['word'];
        $pattern = null;
        $wordCount = null;
        if (is_string($word)) {
            $parts = preg_split('/\s+/u', trim($word), -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $wordCount = count($parts);
            if (!$showWord) {
                $pattern = implode(' / ', array_map(
                    static function (string $part): string {
                        $chars = preg_split('//u', $part, -1, PREG_SPLIT_NO_EMPTY) ?: [];
                        return implode(' ', array_map(static fn (): string => '_', $chars));
                    },
                    $parts
                ));
            }
        }
        return [
            'phase' => $phase,
            'player_ids' => $state['player_ids'],
            'scores' => $state['scores'],
            'round' => $state['round'],
            'total_rounds' => $state['total_rounds'],
            'actor_player_id' => $state['actor_player_id'],
            'is_actor' => $isActor,
            'deadline_at' => $state['deadline_at'],
            'choose_ms' => $state['choose_ms'],
            'act_ms' => $state['act_ms'],
            'reveal_ms' => $state['reveal_ms'],
            'guessed_player_id' => $state['guessed_player_id'],
            'round_reason' => $state['round_reason'],
            'forfeited_by' => $state['forfeited_by'],
            'revealed' => $revealed,
            'word' => $showWord ? $word : null,
            'category' => $state['category'] ?? null,
            'word_options' => $isActor && $phase === 'choosing' ? $state['word_options'] : [],
            'word_pattern' => $pattern,
            'word_count' => $wordCount,
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'finished') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        $isActor = (int) $state['actor_player_id'] === $playerId;

        if ($type === 'choose_word') {
            if (!$isActor || $state['phase'] !== 'choosing') {
                throw new ApiException(409, 'INVALID_MOVE', 'Solo quien actúa puede elegir la palabra.');
            }
            $index = $this->requireInt($action['word_index'] ?? null, 'Elige una de las opciones.');
            $options = $state['word_options'];
            if ($index < 0 || $index >= count($options)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Esa opción no existe.');
            }
            return $this->beginActing($state, $options[$index], $nowMs);
        }

        if ($type === 'guess') {
            if ($isActor) {
                throw new ApiException(409, 'INVALID_MOVE', 'Quien actúa no puede adivinar su propia charada.');
            }
            if ($state['phase'] !== 'acting') {
                throw new ApiException(409, 'INVALID_MOVE', 'Espera a que empiece la actuación.');
            }
            $raw = $action['text'] ?? null;
            if (!is_string($raw)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe lo que crees que está actuando.');
            }
            $guess = $this->normalizeWord($raw);
            if ($guess === '') {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una palabra o frase para adivinar.');
            }
            if ($state['word'] !== null && $guess === $this->normalizeWord((string) $state['word'])) {
                $actorId = (int) $state['actor_player_id'];
                $state['guessed_player_id'] = $playerId;
                $state['scores'][$playerId] = (int) ($state['scores'][$playerId] ?? 0) + self::GUESS_POINTS;
                $state['scores'][$actorId] = (int) ($state['scores'][$actorId] ?? 0) + self::ACTOR_POINTS;
                $state['phase'] = 'reveal';
                $state['round_reason'] = 'acierto';
                $state['deadline_at'] = $nowMs + (int) $state['reveal_ms'];
            }
            return $state;
        }

        if ($type === 'skip') {
            if (!$isActor || $state['phase'] !== 'acting') {
                throw new ApiException(409, 'INVALID_MOVE', 'Solo quien actúa puede rendirse durante su turno.');
            }
            $state['phase'] = 'reveal';
            $state['round_reason'] = 'rendido';
            $state['guessed_player_id'] = null;
            $state['deadline_at'] = $nowMs + (int) $state['reveal_ms'];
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
            $first = $state['word_options'][0] ?? ['word' => 'nadar', 'category' => 'Acciones'];
            return $this->beginActing($state, $first, $nowMs);
        }
        if ($state['phase'] === 'acting') {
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
        $wasActor = (int) $state['actor_player_id'] === $leftPlayerId;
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
        if ($wasActor && in_array($state['phase'], ['choosing', 'acting'], true)) {
            $newActor = in_array($nextAfter, $remaining, true) ? $nextAfter : $remaining[0];
            $state['actor_player_id'] = $newActor;
            $state['word'] = null;
            $state['word_options'] = $this->pickOptions($state['used_words'], []);
            $state['guessed_player_id'] = null;
            $state['round_reason'] = null;
            $state['phase'] = 'choosing';
            $state['deadline_at'] = $nowMs + (int) $state['choose_ms'];
        } elseif ($wasActor && $state['phase'] === 'reveal') {
            // beginNextRound avanza desde actor_player_id: fijar como actor al
            // predecesor del siguiente jugador para que la próxima ronda le toque a él.
            $desired = in_array($nextAfter, $remaining, true) ? $nextAfter : $remaining[0];
            $position = array_search($desired, $remaining, true);
            $state['actor_player_id'] = $remaining[(($position === false ? 0 : $position) - 1 + count($remaining)) % count($remaining)];
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $scores = $state['scores'];
        if (count($ids) === 1) {
            return [['player_id' => $ids[0], 'score' => (int) ($scores[$ids[0]] ?? 0), 'position' => 1, 'outcome' => 'win', 'details' => ['reason' => 'abandono']]];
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
    private function beginActing(array $state, array $option, int $nowMs): array
    {
        $state['word'] = $option['word'];
        $state['category'] = $option['category'];
        $normalized = $this->normalizeWord($option['word']);
        if (!in_array($normalized, $state['used_words'], true)) {
            $state['used_words'][] = $normalized;
        }
        $state['phase'] = 'acting';
        $state['guessed_player_id'] = null;
        $state['round_reason'] = null;
        $state['deadline_at'] = $nowMs + (int) $state['act_ms'];
        return $state;
    }

    /** @param array<string, mixed> $state */
    private function beginNextRound(array $state, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $current = (int) $state['actor_player_id'];
        $next = in_array($current, $ids, true) ? $this->nextPlayer($ids, $current) : $ids[0];
        $state['round'] = (int) $state['round'] + 1;
        $state['actor_player_id'] = $next;
        $state['word'] = null;
        $state['category'] = null;
        $state['word_options'] = $this->pickOptions($state['used_words'], []);
        $state['guessed_player_id'] = null;
        $state['round_reason'] = null;
        $state['phase'] = 'choosing';
        $state['deadline_at'] = $nowMs + (int) $state['choose_ms'];
        return $state;
    }

    /**
     * @param list<string> $used
     * @param list<string> $exclude
     * @return list<array{word:string,category:string}>
     */
    private function pickOptions(array $used, array $exclude): array
    {
        $pool = [];
        foreach (self::ITEMS as $item) {
            $normalized = $this->normalizeWord($item['word']);
            if (!in_array($normalized, $used, true) && !in_array($normalized, $exclude, true)) {
                $pool[] = $item;
            }
        }
        if (count($pool) < 3) {
            $pool = self::ITEMS;
        }
        for ($i = count($pool) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$pool[$i], $pool[$j]] = [$pool[$j], $pool[$i]];
        }
        return array_slice($pool, 0, 3);
    }

    private function normalizeWord(string $word): string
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

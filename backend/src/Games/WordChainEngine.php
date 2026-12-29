<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Palabras encadenadas · 2 a 6 jugadores.
 * Cada jugador empieza con 3 vidas. En su turno escribe una palabra del diccionario que empiece
 * con la última letra de la palabra anterior, sin repetir palabras. Cada acierto suma puntos
 * (2 por letra) y pasa el turno. Si se agota el tiempo (25 s) se pierde una vida; al quedarse
 * sin vidas el jugador queda eliminado. Gana el último jugador con vidas.
 */
final class WordChainEngine extends AbstractGame
{
    public const START_LIVES = 3;
    public const TURN_MS = 25000;
    public const MIN_LENGTH = 3;
    public const MAX_LENGTH = 20;

    /** @var list<string> */
    private const WORDS = [
        // A
        'agua', 'avión', 'árbol', 'arena', 'amigo', 'amor', 'abeja', 'anillo', 'araña', 'arroz',
        'auto', 'alfombra', 'almohada', 'ancla', 'arco', 'arcoíris', 'astronauta', 'avena', 'aguacate', 'ajedrez',
        'alacrán', 'amapola',
        // B
        'barco', 'ballena', 'bicicleta', 'bebé', 'boca', 'bosque', 'botella', 'bufanda', 'burro', 'bombilla',
        'bandera', 'bañera', 'béisbol', 'biblioteca', 'bizcocho', 'búho', 'bruja', 'banco', 'bolsa', 'brújula',
        'bombero',
        // C
        'casa', 'coche', 'caballo', 'conejo', 'cama', 'camisa', 'campana', 'corazón', 'corona', 'cuaderno',
        'cuchara', 'cuchillo', 'cueva', 'calcetín', 'calle', 'cangrejo', 'caracol', 'castillo', 'cereza', 'cielo',
        'circo', 'cocina', 'cometa', 'computadora', 'cuna', 'cómic', 'carnet', 'club',
        // D
        'dinosaurio', 'dragón', 'diamante', 'dedo', 'diente', 'ducha', 'dulce', 'duende', 'disfraz', 'deporte',
        'desierto', 'dinero', 'delfín', 'domingo', 'dado',
        // E
        'estrella', 'elefante', 'escuela', 'espejo', 'espada', 'escalera', 'escoba', 'escudo', 'estatua', 'estación',
        'edificio', 'enano', 'enchufe', 'erizo', 'esqueleto', 'ensalada', 'espuma', 'esquina', 'estufa', 'espantapájaros',
        // F
        'flor', 'fresa', 'fútbol', 'foca', 'fuego', 'fuente', 'feria', 'fideos', 'fiesta', 'fábrica',
        'faro', 'fantasma', 'farmacia', 'flamenco', 'flecha', 'frasco', 'frijol', 'fruta',
        // G
        'gato', 'gallina', 'galleta', 'gafas', 'globo', 'guitarra', 'guante', 'gusano', 'gota', 'granja',
        'grúa', 'girasol', 'gigante', 'gimnasio', 'golf', 'gorra', 'gaviota', 'gelatina',
        // H
        'helado', 'hoja', 'hormiga', 'hipopótamo', 'huevo', 'harina', 'helicóptero', 'hotel', 'hada', 'hielo',
        'hueso', 'hilo', 'hoguera', 'hamburguesa', 'hacha', 'héroe', 'hoy',
        // I
        'iglesia', 'imán', 'isla', 'insecto', 'invierno', 'idea', 'iguana', 'impermeable', 'incendio', 'instrumento',
        'idioma', 'imagen',
        // J
        'jardín', 'jamón', 'jaula', 'jirafa', 'jugo', 'juez', 'junio', 'joya', 'jefe', 'jarrón',
        'jersey', 'jinete', 'jabón', 'jungla',
        // K
        'koala', 'kiosco', 'kiwi', 'kayak', 'kilo', 'karate', 'karaoke',
        // L
        'luna', 'libro', 'lápiz', 'león', 'lluvia', 'llave', 'lámpara', 'leche', 'limón', 'lombriz',
        'loro', 'lobo', 'luciérnaga', 'linterna', 'lago', 'langosta', 'lavadora', 'leyenda', 'libélula', 'lupa',
        // M
        'manzana', 'mesa', 'mariposa', 'montaña', 'música', 'mundo', 'muñeca', 'murciélago', 'maleta', 'mapa',
        'martillo', 'mar', 'miel', 'mono', 'mosca', 'moto', 'muralla', 'museo', 'mago', 'maíz',
        'medalla', 'menú',
        // N
        'nube', 'noche', 'naranja', 'nariz', 'nave', 'neumático', 'nido', 'nieve', 'número', 'nudo',
        'nutria', 'niño', 'niña', 'naranjo', 'naturaleza',
        // O
        'oso', 'oveja', 'oruga', 'océano', 'ola', 'ojo', 'oreja', 'olla', 'orquesta', 'otoño',
        'olivo', 'orquídea', 'ovni', 'ostra', 'oficina', 'ogro',
        // P
        'perro', 'pato', 'pelota', 'pastel', 'pizza', 'plátano', 'playa', 'puente', 'puerta', 'paraguas',
        'payaso', 'pez', 'pingüino', 'pirata', 'pincel', 'piña', 'pájaro', 'paloma', 'pantalla', 'papel',
        'parque', 'peine', 'plancha', 'pluma', 'policía', 'pollo', 'pozo', 'prado', 'primavera', 'pulpo',
        'puzzle',
        // Q
        'queso', 'quince', 'quiosco', 'químico', 'quesadilla', 'quetzal', 'quinoa',
        // R
        'ratón', 'rana', 'reloj', 'regalo', 'río', 'rosa', 'rueda', 'robot', 'raqueta', 'rama',
        'rey', 'reina', 'remo', 'rinoceronte', 'roble', 'rodilla', 'rompecabezas', 'rubí', 'ruiseñor', 'ruta',
        'relámpago', 'refrigerador', 'regla',
        // S
        'sol', 'silla', 'sandía', 'sombrero', 'serpiente', 'sapo', 'sirena', 'sobre', 'sartén', 'saxofón',
        'semáforo', 'serrucho', 'sierra', 'sillón', 'sofá', 'soldado', 'submarino', 'suéter', 'sushi', 'semilla',
        'sombra', 'sonrisa', 'sopa', 'sorpresa',
        // T
        'tren', 'taza', 'tigre', 'tortuga', 'teléfono', 'telaraña', 'tijeras', 'tambor', 'teatro', 'tetera',
        'tinta', 'tiburón', 'tomate', 'tormenta', 'tornillo', 'torre', 'toalla', 'trucha', 'trompeta', 'trébol',
        'trenza', 'tuerca', 'túnel', 'turista', 'álbum',
        // U
        'uva', 'uña', 'unicornio', 'uniforme', 'universo', 'utensilio', 'utopía', 'urraca', 'ukelele',
        // V
        'vaca', 'ventana', 'vela', 'violín', 'volcán', 'volante', 'vaso', 'vecino', 'verdura', 'vestido',
        'viaje', 'viento', 'videojuego', 'valla', 'vampiro', 'venda', 'venado', 'verano', 'víbora', 'vicuña',
        'viña', 'voz',
        // W
        'waterpolo', 'wafle', 'wifi', 'windsurf',
        // X
        'xilófono', 'xilografía', 'xenón', 'xerografía',
        // Y
        'yate', 'yegua', 'yema', 'yodo', 'yogur', 'yunque', 'yuca', 'yeso', 'yoyo',
        // Z
        'zapato', 'zanahoria', 'zorro', 'zebra', 'zoo', 'zumo', 'zueco', 'zafiro', 'zócalo', 'zapallo',
        'zarigüeya', 'zombi', 'zodiaco', 'zanja', 'zarpa',
    ];

    public function slug(): string
    {
        return 'palabras';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Palabras encadenadas necesita al menos 2 jugadores.');
        }
        $lives = [];
        $scores = [];
        foreach ($ids as $id) {
            $lives[$id] = self::START_LIVES;
            $scores[$id] = 0;
        }
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'lives' => $lives,
            'scores' => $scores,
            'turn_player_id' => $ids[0],
            'required_letter' => null,
            'last_word' => null,
            'last_player_id' => null,
            'chain' => [],
            'used_words' => [],
            'turn_ms' => self::TURN_MS,
            'deadline_at' => $nowMs + self::TURN_MS,
            'winner_player_id' => null,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $state['dictionary'] = self::WORDS;
        return $state;
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        if ($this->actionType($action) !== 'word') {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] !== 'playing') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        if ((int) ($state['lives'][$playerId] ?? 0) <= 0) {
            throw new ApiException(409, 'INVALID_MOVE', 'Te quedaste sin vidas. Espera a que termine la partida.');
        }
        if ((int) $state['turn_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu turno.');
        }
        if ($nowMs >= (int) $state['deadline_at']) {
            throw new ApiException(409, 'INVALID_MOVE', 'Se acabó el tiempo de este turno.');
        }
        $raw = $action['word'] ?? null;
        if (!is_string($raw) || preg_match('/\s/u', trim($raw))) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una sola palabra, sin espacios.');
        }
        $normalized = $this->normalizeWord($raw);
        if ($normalized === '' || !preg_match('/^[a-z]+$/', $normalized)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una sola palabra usando solo letras.');
        }
        $length = strlen($normalized);
        if ($length < self::MIN_LENGTH || $length > self::MAX_LENGTH) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'La palabra debe tener entre 3 y 20 letras.');
        }
        $required = $state['required_letter'];
        if (is_string($required) && $required !== '' && $normalized[0] !== $required) {
            throw new ApiException(409, 'INVALID_MOVE', 'La palabra debe empezar con «' . mb_strtoupper($required, 'UTF-8') . '».');
        }
        $dictionary = $this->normalizedDictionary();
        if (!isset($dictionary[$normalized])) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa palabra no está en el diccionario del juego. Prueba con otra de las ideas de abajo.');
        }
        if (in_array($normalized, $state['used_words'], true)) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa palabra ya se usó. Busca una diferente.');
        }

        $canonical = $dictionary[$normalized];
        $gain = $length * 2;
        $state['used_words'][] = $normalized;
        $state['last_word'] = $canonical;
        $state['last_player_id'] = $playerId;
        $state['required_letter'] = substr($normalized, -1);
        $state['scores'][$playerId] = (int) ($state['scores'][$playerId] ?? 0) + $gain;
        $state['chain'][] = [
            'word' => $canonical,
            'player_id' => $playerId,
            'letter' => substr($normalized, -1),
            'points' => $gain,
        ];

        $next = $this->nextAlivePlayer($state, $playerId);
        if ($next === null) {
            $state['phase'] = 'finished';
            $state['winner_player_id'] = $playerId;
            $state['deadline_at'] = null;
            return $state;
        }
        $state['turn_player_id'] = $next;
        $state['deadline_at'] = $nowMs + (int) $state['turn_ms'];
        return $state;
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
        if ($nowMs < (int) $state['deadline_at']) {
            return null;
        }
        $alive = $this->alivePlayerIds($state);
        if (count($alive) < 2) {
            $state['phase'] = 'finished';
            $state['winner_player_id'] = $alive[0] ?? null;
            $state['deadline_at'] = null;
            return $state;
        }
        $current = (int) $state['turn_player_id'];
        if (($state['lives'][$current] ?? 0) > 0) {
            $state['lives'][$current] = (int) $state['lives'][$current] - 1;
        }
        $alive = $this->alivePlayerIds($state);
        if (count($alive) <= 1) {
            $state['phase'] = 'finished';
            $state['winner_player_id'] = $alive[0] ?? null;
            $state['deadline_at'] = null;
            return $state;
        }
        $next = $this->nextAlivePlayer($state, $current);
        if ($next === null) {
            $next = $alive[0];
        }
        $state['turn_player_id'] = $next;
        $state['deadline_at'] = $nowMs + (int) $state['turn_ms'];
        return $state;
    }

    public function onPlayerLeave(array $state, int $leftPlayerId, int $nowMs): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $nextAfterLeaver = $this->nextAliveAfter($state, $leftPlayerId);
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        unset($state['lives'][$leftPlayerId], $state['scores'][$leftPlayerId]);
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            $state['winner_player_id'] = $remaining[0] ?? null;
            return $state;
        }
        $alive = $this->alivePlayerIds($state);
        if (count($alive) <= 1) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            $state['winner_player_id'] = $alive[0] ?? $remaining[0] ?? null;
            return $state;
        }
        $current = (int) $state['turn_player_id'];
        if ($current === $leftPlayerId || ($state['lives'][$current] ?? 0) <= 0) {
            $next = $nextAfterLeaver !== null && in_array($nextAfterLeaver, $alive, true)
                ? $nextAfterLeaver
                : $alive[0];
            $state['turn_player_id'] = $next;
            $state['deadline_at'] = $nowMs + (int) $state['turn_ms'];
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
        if ($state['phase'] !== 'playing' || (int) $state['turn_player_id'] !== $botPlayerId) {
            return null;
        }
        if ((int) ($state['lives'][$botPlayerId] ?? 0) <= 0 || $nowMs >= (int) $state['deadline_at']) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        $required = $state['required_letter'];
        $dictionary = $this->normalizedDictionary();
        $used = array_fill_keys($state['used_words'], true);
        $candidates = [];
        foreach ($dictionary as $normalized => $canonical) {
            $length = strlen($normalized);
            if ($length < self::MIN_LENGTH || $length > self::MAX_LENGTH || isset($used[$normalized])) {
                continue;
            }
            if (is_string($required) && $required !== '' && $normalized[0] !== $required) {
                continue;
            }
            $candidates[] = ['normalized' => $normalized, 'canonical' => $canonical, 'length' => $length];
        }
        if ($candidates === []) {
            return null;
        }
        if ($difficulty === BotDifficulty::EASY) {
            $choice = $candidates[random_int(0, count($candidates) - 1)];
            return ['type' => 'word', 'word' => $choice['canonical']];
        }
        if ($difficulty === BotDifficulty::NORMAL) {
            $choice = $candidates[random_int(0, count($candidates) - 1)];
            return ['type' => 'word', 'word' => $choice['canonical']];
        }
        // Nivel difícil: a veces elige la letra más difícil para el rival; otras juega una palabra normal.
        if (!BotDifficulty::chance(55)) {
            $choice = $candidates[random_int(0, count($candidates) - 1)];
            return ['type' => 'word', 'word' => $choice['canonical']];
        }
        // Nivel difícil: deja al rival la letra con menos palabras disponibles.
        $best = [];
        $bestOptions = PHP_INT_MAX;
        $bestLength = PHP_INT_MAX;
        foreach ($candidates as $candidate) {
            $nextUsed = $used;
            $nextUsed[$candidate['normalized']] = true;
            $nextLetter = substr($candidate['normalized'], -1);
            $options = 0;
            foreach ($dictionary as $normalized => $canonical) {
                $length = strlen($normalized);
                if ($length < self::MIN_LENGTH || $length > self::MAX_LENGTH || isset($nextUsed[$normalized])) {
                    continue;
                }
                if ($normalized[0] === $nextLetter) {
                    $options++;
                }
            }
            if ($options < $bestOptions || ($options === $bestOptions && $candidate['length'] < $bestLength)) {
                $bestOptions = $options;
                $bestLength = $candidate['length'];
                $best = [$candidate];
            } elseif ($options === $bestOptions && $candidate['length'] === $bestLength) {
                $best[] = $candidate;
            }
        }
        $choice = $best[random_int(0, count($best) - 1)];
        return ['type' => 'word', 'word' => $choice['canonical']];
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $winner = $state['winner_player_id'];
        $scores = $state['scores'];
        $lives = $state['lives'];
        $others = [];
        foreach ($ids as $id) {
            if ($id === $winner) {
                continue;
            }
            $others[] = $id;
        }
        usort($others, static function (int $a, int $b) use ($scores, $lives): int {
            $byScore = (int) ($scores[$b] ?? 0) <=> (int) ($scores[$a] ?? 0);
            if ($byScore !== 0) {
                return $byScore;
            }
            return (int) ($lives[$b] ?? 0) <=> (int) ($lives[$a] ?? 0) ?: $a <=> $b;
        });
        $rows = [];
        if ($winner !== null && in_array($winner, $ids, true)) {
            $rows[] = [
                'player_id' => $winner,
                'score' => (int) ($scores[$winner] ?? 0),
                'position' => 1,
                'outcome' => 'win',
                'details' => ['reason' => $state['forfeited_by'] !== null ? 'abandono' : 'ultimo_en_pie'],
            ];
        }
        foreach ($others as $index => $id) {
            $rows[] = [
                'player_id' => $id,
                'score' => (int) ($scores[$id] ?? 0),
                'position' => $index + 2,
                'outcome' => 'loss',
                'details' => [],
            ];
        }
        return $rows;
    }

    // ------------------------------------------------------------------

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
        $word = (string) preg_replace('/\s+/u', '', $word);
        return $word;
    }

    /**
     * @return array<string, string> palabra normalizada => palabra canónica
     */
    private function normalizedDictionary(): array
    {
        static $map = null;
        if ($map === null) {
            $map = [];
            foreach (self::WORDS as $word) {
                $normalized = $this->normalizeWord($word);
                if ($normalized !== '' && !isset($map[$normalized])) {
                    $map[$normalized] = $word;
                }
            }
        }
        return $map;
    }

    /** @return list<int> */
    private function alivePlayerIds(array $state): array
    {
        $alive = [];
        foreach ($state['player_ids'] as $id) {
            if ((int) ($state['lives'][$id] ?? 0) > 0) {
                $alive[] = (int) $id;
            }
        }
        return $alive;
    }

    /** @param array<string, mixed> $state */
    private function nextAlivePlayer(array $state, int $current): ?int
    {
        return $this->nextAliveAfter($state, $current);
    }

    /** @param array<string, mixed> $state */
    private function nextAliveAfter(array $state, int $current): ?int
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $count = count($ids);
        $start = array_search($current, $ids, true);
        if ($start === false) {
            $start = -1;
        }
        for ($step = 1; $step <= $count; $step++) {
            $id = $ids[($start + $step + $count) % $count];
            if ((int) ($state['lives'][$id] ?? 0) > 0) {
                return (int) $id;
            }
        }
        return null;
    }
}

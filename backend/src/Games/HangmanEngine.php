<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Ahorcado · 2 a 6 jugadores.
 * Palabra secreta con categoría como pista. Por turnos, cada jugador propone una letra:
 * si acierta suma 10 puntos y sigue jugando; si falla pasa el turno y aumenta el muñeco (máx. 6 fallos).
 * Completar la palabra da +20 de bonus a quien pone la última letra. Al terminar (acertada o con 6 fallos)
 * gana quien tenga más puntos.
 */
final class HangmanEngine extends AbstractGame
{
    public const MAX_MISTAKES = 6;
    public const LETTER_POINTS = 10;
    public const SOLVE_BONUS = 20;

    /** @var list<array{word:string,category:string}> */
    private const WORDS = [
        ['word' => 'jirafa', 'category' => 'Animales'],
        ['word' => 'elefante', 'category' => 'Animales'],
        ['word' => 'mariposa', 'category' => 'Animales'],
        ['word' => 'pingüino', 'category' => 'Animales'],
        ['word' => 'murciélago', 'category' => 'Animales'],
        ['word' => 'tortuga', 'category' => 'Animales'],
        ['word' => 'cangrejo', 'category' => 'Animales'],
        ['word' => 'ardilla', 'category' => 'Animales'],
        ['word' => 'ballena', 'category' => 'Animales'],
        ['word' => 'delfín', 'category' => 'Animales'],
        ['word' => 'cocodrilo', 'category' => 'Animales'],
        ['word' => 'hormiga', 'category' => 'Animales'],
        ['word' => 'manzana', 'category' => 'Comida'],
        ['word' => 'plátano', 'category' => 'Comida'],
        ['word' => 'sandía', 'category' => 'Comida'],
        ['word' => 'chocolate', 'category' => 'Comida'],
        ['word' => 'hamburguesa', 'category' => 'Comida'],
        ['word' => 'espagueti', 'category' => 'Comida'],
        ['word' => 'aguacate', 'category' => 'Comida'],
        ['word' => 'zanahoria', 'category' => 'Comida'],
        ['word' => 'galleta', 'category' => 'Comida'],
        ['word' => 'cereza', 'category' => 'Comida'],
        ['word' => 'limón', 'category' => 'Comida'],
        ['word' => 'montaña', 'category' => 'Naturaleza'],
        ['word' => 'volcán', 'category' => 'Naturaleza'],
        ['word' => 'océano', 'category' => 'Naturaleza'],
        ['word' => 'arcoíris', 'category' => 'Naturaleza'],
        ['word' => 'tormenta', 'category' => 'Naturaleza'],
        ['word' => 'desierto', 'category' => 'Naturaleza'],
        ['word' => 'relámpago', 'category' => 'Naturaleza'],
        ['word' => 'cascada', 'category' => 'Naturaleza'],
        ['word' => 'huracán', 'category' => 'Naturaleza'],
        ['word' => 'bicicleta', 'category' => 'Casa'],
        ['word' => 'paraguas', 'category' => 'Casa'],
        ['word' => 'teléfono', 'category' => 'Casa'],
        ['word' => 'computadora', 'category' => 'Casa'],
        ['word' => 'guitarra', 'category' => 'Casa'],
        ['word' => 'almohada', 'category' => 'Casa'],
        ['word' => 'linterna', 'category' => 'Casa'],
        ['word' => 'escalera', 'category' => 'Casa'],
        ['word' => 'calendario', 'category' => 'Casa'],
        ['word' => 'biblioteca', 'category' => 'Lugares'],
        ['word' => 'castillo', 'category' => 'Lugares'],
        ['word' => 'escuela', 'category' => 'Lugares'],
        ['word' => 'hospital', 'category' => 'Lugares'],
        ['word' => 'mercado', 'category' => 'Lugares'],
        ['word' => 'aeropuerto', 'category' => 'Lugares'],
        ['word' => 'restaurante', 'category' => 'Lugares'],
        ['word' => 'panadería', 'category' => 'Lugares'],
        ['word' => 'laboratorio', 'category' => 'Lugares'],
        ['word' => 'dinosaurio', 'category' => 'Fantasía'],
        ['word' => 'fantasma', 'category' => 'Fantasía'],
        ['word' => 'unicornio', 'category' => 'Fantasía'],
        ['word' => 'vampiro', 'category' => 'Fantasía'],
        ['word' => 'sirena', 'category' => 'Fantasía'],
        ['word' => 'gigante', 'category' => 'Fantasía'],
        ['word' => 'hechicera', 'category' => 'Fantasía'],
        ['word' => 'cohete', 'category' => 'Fantasía'],
    ];

    public function slug(): string
    {
        return 'ahorcado';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'El ahorcado necesita al menos 2 jugadores.');
        }
        $scores = [];
        foreach ($ids as $id) {
            $scores[$id] = 0;
        }
        $pick = self::WORDS[random_int(0, count(self::WORDS) - 1)];
        return [
            'phase' => 'playing',
            'player_ids' => $ids,
            'scores' => $scores,
            'turn_player_id' => $ids[0],
            'word' => $pick['word'],
            'word_normalized' => $this->normalizeWord($pick['word']),
            'category' => $pick['category'],
            'guessed_letters' => [],
            'wrong_letters' => [],
            'mistakes' => 0,
            'max_mistakes' => self::MAX_MISTAKES,
            'last_action' => null,
            'end_reason' => null,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $canonical = preg_split('//u', (string) $state['word'], -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $normalized = preg_split('//u', (string) $state['word_normalized'], -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $guessed = array_fill_keys($state['guessed_letters'], true);
        $pattern = [];
        foreach ($normalized as $index => $char) {
            if (isset($guessed[$char])) {
                $pattern[] = mb_strtoupper($canonical[$index] ?? $char, 'UTF-8');
            } else {
                $pattern[] = '_';
            }
        }
        $finished = $state['phase'] === 'finished';
        return [
            'phase' => $state['phase'],
            'player_ids' => $state['player_ids'],
            'scores' => $state['scores'],
            'turn_player_id' => $state['turn_player_id'],
            'category' => $state['category'],
            'pattern' => implode(' ', $pattern),
            'length' => count($normalized),
            'guessed_letters' => $state['guessed_letters'],
            'wrong_letters' => $state['wrong_letters'],
            'mistakes' => $state['mistakes'],
            'max_mistakes' => $state['max_mistakes'],
            'last_action' => $state['last_action'],
            'end_reason' => $state['end_reason'],
            'forfeited_by' => $state['forfeited_by'],
            'word' => $finished ? $state['word'] : null,
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        if ($this->actionType($action) !== 'guess_letter') {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] !== 'playing') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        if ((int) $state['turn_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu turno.');
        }
        $raw = $action['letter'] ?? null;
        if (!is_string($raw)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una letra.');
        }
        $letter = $this->normalizeWord($raw);
        if (!preg_match('/^[a-zñ]$/u', $letter)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una sola letra (de la A a la Z o Ñ).');
        }
        if (in_array($letter, $state['guessed_letters'], true)) {
            throw new ApiException(409, 'INVALID_MOVE', 'Esa letra ya se probó. Elige otra.');
        }
        $state['guessed_letters'][] = $letter;
        $displayLetter = mb_strtoupper($letter === 'ñ' ? 'ñ' : $letter, 'UTF-8');
        $isCorrect = str_contains((string) $state['word_normalized'], $letter);
        $state['last_action'] = [
            'player_id' => $playerId,
            'letter' => $displayLetter,
            'correct' => $isCorrect,
        ];

        if ($isCorrect) {
            $state['scores'][$playerId] = (int) ($state['scores'][$playerId] ?? 0) + self::LETTER_POINTS;
            $unique = array_unique(preg_split('//u', (string) $state['word_normalized'], -1, PREG_SPLIT_NO_EMPTY) ?: []);
            $allGuessed = true;
            foreach ($unique as $char) {
                if (!in_array($char, $state['guessed_letters'], true)) {
                    $allGuessed = false;
                    break;
                }
            }
            if ($allGuessed) {
                $state['scores'][$playerId] = (int) $state['scores'][$playerId] + self::SOLVE_BONUS;
                $state['phase'] = 'finished';
                $state['turn_player_id'] = null;
                $state['end_reason'] = 'completada';
            }
            return $state;
        }

        $state['wrong_letters'][] = $letter;
        $state['mistakes'] = (int) $state['mistakes'] + 1;
        if ((int) $state['mistakes'] >= self::MAX_MISTAKES) {
            $state['phase'] = 'finished';
            $state['turn_player_id'] = null;
            $state['end_reason'] = 'fallos';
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
        if (!in_array($leftPlayerId, $ids, true)) {
            return $state;
        }
        $nextAfter = $this->nextPlayer($ids, $leftPlayerId);
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        unset($state['scores'][$leftPlayerId]);
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['turn_player_id'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            $state['end_reason'] = 'abandono';
            return $state;
        }
        if ((int) $state['turn_player_id'] === $leftPlayerId) {
            $state['turn_player_id'] = in_array($nextAfter, $remaining, true) ? $nextAfter : $remaining[0];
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
        $difficulty = BotDifficulty::normalize($difficulty);
        $guessed = array_fill_keys($state['guessed_letters'], true);
        $frequencyText = 'eaosrnidlctumpbgvyqhfzjñxkw';
        $frequency = preg_split('//u', $frequencyText, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if ($difficulty === BotDifficulty::EASY) {
            $alphabet = preg_split('//u', 'abcdefghijklmnñopqrstuvwxyz', -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $available = array_values(array_filter($alphabet, static fn (string $letter): bool => !isset($guessed[$letter])));
            if ($available === []) {
                return null;
            }
            return ['type' => 'guess_letter', 'letter' => $available[random_int(0, count($available) - 1)]];
        }
        if ($difficulty === BotDifficulty::HARD && BotDifficulty::chance(60)) {
            $choice = $this->hardLetter($state, $guessed, $frequency);
            if ($choice !== null) {
                return ['type' => 'guess_letter', 'letter' => $choice];
            }
        }
        if ($difficulty === BotDifficulty::NORMAL && BotDifficulty::chance(30)) {
            $alphabet = preg_split('//u', 'abcdefghijklmnñopqrstuvwxyz', -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $available = array_values(array_filter($alphabet, static fn (string $letter): bool => !isset($guessed[$letter])));
            if ($available !== []) {
                return ['type' => 'guess_letter', 'letter' => $available[random_int(0, count($available) - 1)]];
            }
        }
        $choice = null;
        foreach ($frequency as $letter) {
            if ($letter !== '' && !isset($guessed[$letter])) {
                $choice = $letter;
                break;
            }
        }
        if ($choice === null) {
            $alphabet = preg_split('//u', 'abcdefghijklmnñopqrstuvwxyz', -1, PREG_SPLIT_NO_EMPTY) ?: [];
            foreach ($alphabet as $letter) {
                if (!isset($guessed[$letter])) {
                    $choice = $letter;
                    break;
                }
            }
        }
        return $choice === null ? null : ['type' => 'guess_letter', 'letter' => $choice];
    }

    /**
     * Nivel difícil: descarta las palabras compatibles con la pista y elige la letra más probable.
     *
     * @param array<string, mixed> $state
     * @param array<string, bool> $guessed
     * @param list<string> $frequency
     */
    private function hardLetter(array $state, array $guessed, array $frequency): ?string
    {
        $wordNormalized = (string) ($state['word_normalized'] ?? '');
        $letters = preg_split('//u', $wordNormalized, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if ($letters === []) {
            return null;
        }
        $wrong = array_fill_keys(array_map('strval', $state['wrong_letters'] ?? []), true);
        $category = (string) ($state['category'] ?? '');
        $counts = [];
        $anyCandidate = false;
        foreach (self::WORDS as $entry) {
            if ($category !== '' && $entry['category'] !== $category) {
                continue;
            }
            $candidate = $this->normalizeWord($entry['word']);
            $candidateLetters = preg_split('//u', $candidate, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            if (count($candidateLetters) !== count($letters)) {
                continue;
            }
            $valid = true;
            foreach ($candidateLetters as $index => $letter) {
                if (isset($wrong[$letter])) {
                    $valid = false;
                    break;
                }
                $revealed = isset($guessed[$letters[$index]]);
                $candidateRevealed = isset($guessed[$letter]);
                if ($revealed !== $candidateRevealed || ($revealed && $letter !== $letters[$index])) {
                    $valid = false;
                    break;
                }
            }
            if (!$valid) {
                continue;
            }
            $anyCandidate = true;
            foreach (array_unique($candidateLetters) as $letter) {
                if (!isset($guessed[$letter])) {
                    $counts[$letter] = ($counts[$letter] ?? 0) + 1;
                }
            }
        }
        if (!$anyCandidate || $counts === []) {
            return null;
        }
        $best = null;
        $bestCount = -1;
        $bestRank = PHP_INT_MAX;
        $rankOrder = array_flip($frequency);
        foreach ($counts as $letter => $count) {
            $rank = $rankOrder[$letter] ?? 999;
            if ($count > $bestCount || ($count === $bestCount && $rank < $bestRank)) {
                $best = $letter;
                $bestCount = $count;
                $bestRank = $rank;
            }
        }
        return $best === null ? null : (string) $best;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $scores = $state['scores'];
        if ($state['forfeited_by'] !== null && count($ids) === 1) {
            $id = $ids[0];
            return [[
                'player_id' => $id,
                'score' => (int) ($scores[$id] ?? 0),
                'position' => 1,
                'outcome' => 'win',
                'details' => ['reason' => 'abandono'],
            ]];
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

    private function normalizeWord(string $value): string
    {
        $value = mb_strtolower(trim($value), 'UTF-8');
        return strtr($value, [
            'á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a',
            'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e',
            'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i',
            'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o',
            'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u',
        ]);
    }
}

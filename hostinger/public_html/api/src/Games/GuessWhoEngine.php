<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Adivina quién · 2 jugadores.
 * Cada jugador recibe un personaje secreto distinto y ve el suyo. En su turno escribe una pregunta
 * de sí/no en el chat; el rival la responde manualmente con Sí o No (la IA la responde si juega sola).
 * Después el preguntador puede descartar personajes en su tablero, acusar o pasar el turno.
 * El servidor ya no responde preguntas por los jugadores humanos: la conversación es entre ellos.
 */
final class GuessWhoEngine extends AbstractGame
{
    public const MIN_QUESTION_LENGTH = 3;
    public const MAX_QUESTION_LENGTH = 160;

    /** @var list<array{id:int,name:string,skin:string,hair:string,accessory:string}> */
    private const CHARACTERS = [
        ['id' => 1, 'name' => 'Zorg', 'skin' => 'verde', 'hair' => 'rojo', 'accessory' => 'gafas'],
        ['id' => 2, 'name' => 'Lumi', 'skin' => 'azul', 'hair' => 'amarillo', 'accessory' => 'sombrero'],
        ['id' => 3, 'name' => 'Toco', 'skin' => 'rosa', 'hair' => 'azul', 'accessory' => 'bigote'],
        ['id' => 4, 'name' => 'Nube', 'skin' => 'amarillo', 'hair' => 'verde', 'accessory' => 'corona'],
        ['id' => 5, 'name' => 'Coco', 'skin' => 'naranja', 'hair' => 'morado', 'accessory' => 'gafas'],
        ['id' => 6, 'name' => 'Bibi', 'skin' => 'morado', 'hair' => 'naranja', 'accessory' => 'ninguno'],
        ['id' => 7, 'name' => 'Roco', 'skin' => 'verde', 'hair' => 'azul', 'accessory' => 'sombrero'],
        ['id' => 8, 'name' => 'Pipa', 'skin' => 'azul', 'hair' => 'rojo', 'accessory' => 'corona'],
        ['id' => 9, 'name' => 'Momo', 'skin' => 'rosa', 'hair' => 'amarillo', 'accessory' => 'gafas'],
        ['id' => 10, 'name' => 'Titi', 'skin' => 'amarillo', 'hair' => 'azul', 'accessory' => 'bigote'],
        ['id' => 11, 'name' => 'Dodo', 'skin' => 'naranja', 'hair' => 'verde', 'accessory' => 'ninguno'],
        ['id' => 12, 'name' => 'Kira', 'skin' => 'morado', 'hair' => 'rojo', 'accessory' => 'sombrero'],
        ['id' => 13, 'name' => 'Bolo', 'skin' => 'verde', 'hair' => 'amarillo', 'accessory' => 'bigote'],
        ['id' => 14, 'name' => 'Yuyu', 'skin' => 'azul', 'hair' => 'morado', 'accessory' => 'gafas'],
        ['id' => 15, 'name' => 'Nina', 'skin' => 'rosa', 'hair' => 'verde', 'accessory' => 'corona'],
        ['id' => 16, 'name' => 'Tavo', 'skin' => 'amarillo', 'hair' => 'rojo', 'accessory' => 'ninguno'],
        ['id' => 17, 'name' => 'Chispa', 'skin' => 'naranja', 'hair' => 'azul', 'accessory' => 'sombrero'],
        ['id' => 18, 'name' => 'Mau', 'skin' => 'morado', 'hair' => 'amarillo', 'accessory' => 'bigote'],
        ['id' => 19, 'name' => 'Lua', 'skin' => 'verde', 'hair' => 'naranja', 'accessory' => 'corona'],
        ['id' => 20, 'name' => 'Peco', 'skin' => 'azul', 'hair' => 'verde', 'accessory' => 'ninguno'],
        ['id' => 21, 'name' => 'Rina', 'skin' => 'rosa', 'hair' => 'morado', 'accessory' => 'sombrero'],
        ['id' => 22, 'name' => 'Tino', 'skin' => 'amarillo', 'hair' => 'naranja', 'accessory' => 'gafas'],
        ['id' => 23, 'name' => 'Gumi', 'skin' => 'naranja', 'hair' => 'rojo', 'accessory' => 'bigote'],
        ['id' => 24, 'name' => 'Zeta', 'skin' => 'morado', 'hair' => 'verde', 'accessory' => 'gafas'],
    ];

    /**
     * Banco ampliado de preguntas sugeridas (33). Cada una está asociada a un atributo para que
     * la IA pueda responder y razonar cuando juega sola; las personas pueden escribir cualquier otra.
     *
     * @var list<array{id:string,label:string,attr:string,value:string,negate?:bool}>
     */
    private const QUESTIONS = [
        ['id' => 'piel_verde', 'label' => '¿Tiene la piel verde?', 'attr' => 'skin', 'value' => 'verde'],
        ['id' => 'piel_azul', 'label' => '¿Tiene la piel azul?', 'attr' => 'skin', 'value' => 'azul'],
        ['id' => 'piel_rosa', 'label' => '¿Tiene la piel rosa?', 'attr' => 'skin', 'value' => 'rosa'],
        ['id' => 'piel_amarilla', 'label' => '¿Tiene la piel amarilla?', 'attr' => 'skin', 'value' => 'amarillo'],
        ['id' => 'piel_naranja', 'label' => '¿Tiene la piel naranja?', 'attr' => 'skin', 'value' => 'naranja'],
        ['id' => 'piel_morada', 'label' => '¿Tiene la piel morada?', 'attr' => 'skin', 'value' => 'morado'],
        ['id' => 'piel_no_verde', 'label' => '¿Su piel no es verde?', 'attr' => 'skin', 'value' => 'verde', 'negate' => true],
        ['id' => 'piel_no_azul', 'label' => '¿Su piel no es azul?', 'attr' => 'skin', 'value' => 'azul', 'negate' => true],
        ['id' => 'piel_no_rosa', 'label' => '¿Su piel no es rosa?', 'attr' => 'skin', 'value' => 'rosa', 'negate' => true],
        ['id' => 'piel_no_amarilla', 'label' => '¿Su piel no es amarilla?', 'attr' => 'skin', 'value' => 'amarillo', 'negate' => true],
        ['id' => 'piel_no_naranja', 'label' => '¿Su piel no es naranja?', 'attr' => 'skin', 'value' => 'naranja', 'negate' => true],
        ['id' => 'piel_no_morada', 'label' => '¿Su piel no es morada?', 'attr' => 'skin', 'value' => 'morado', 'negate' => true],
        ['id' => 'pelo_rojo', 'label' => '¿Tiene el pelo rojo?', 'attr' => 'hair', 'value' => 'rojo'],
        ['id' => 'pelo_azul', 'label' => '¿Tiene el pelo azul?', 'attr' => 'hair', 'value' => 'azul'],
        ['id' => 'pelo_amarillo', 'label' => '¿Tiene el pelo amarillo?', 'attr' => 'hair', 'value' => 'amarillo'],
        ['id' => 'pelo_verde', 'label' => '¿Tiene el pelo verde?', 'attr' => 'hair', 'value' => 'verde'],
        ['id' => 'pelo_morado', 'label' => '¿Tiene el pelo morado?', 'attr' => 'hair', 'value' => 'morado'],
        ['id' => 'pelo_naranja', 'label' => '¿Tiene el pelo naranja?', 'attr' => 'hair', 'value' => 'naranja'],
        ['id' => 'pelo_no_rojo', 'label' => '¿Su pelo no es rojo?', 'attr' => 'hair', 'value' => 'rojo', 'negate' => true],
        ['id' => 'pelo_no_azul', 'label' => '¿Su pelo no es azul?', 'attr' => 'hair', 'value' => 'azul', 'negate' => true],
        ['id' => 'pelo_no_amarillo', 'label' => '¿Su pelo no es amarillo?', 'attr' => 'hair', 'value' => 'amarillo', 'negate' => true],
        ['id' => 'pelo_no_verde', 'label' => '¿Su pelo no es verde?', 'attr' => 'hair', 'value' => 'verde', 'negate' => true],
        ['id' => 'pelo_no_morado', 'label' => '¿Su pelo no es morado?', 'attr' => 'hair', 'value' => 'morado', 'negate' => true],
        ['id' => 'pelo_no_naranja', 'label' => '¿Su pelo no es naranja?', 'attr' => 'hair', 'value' => 'naranja', 'negate' => true],
        ['id' => 'gafas', 'label' => '¿Tiene gafas?', 'attr' => 'accessory', 'value' => 'gafas'],
        ['id' => 'sombrero', 'label' => '¿Lleva sombrero?', 'attr' => 'accessory', 'value' => 'sombrero'],
        ['id' => 'bigote', 'label' => '¿Tiene bigote?', 'attr' => 'accessory', 'value' => 'bigote'],
        ['id' => 'corona', 'label' => '¿Lleva corona?', 'attr' => 'accessory', 'value' => 'corona'],
        ['id' => 'sin_accesorio', 'label' => '¿No lleva ningún accesorio?', 'attr' => 'accessory', 'value' => 'ninguno'],
        ['id' => 'sin_gafas', 'label' => '¿No tiene gafas?', 'attr' => 'accessory', 'value' => 'gafas', 'negate' => true],
        ['id' => 'sin_sombrero', 'label' => '¿No lleva sombrero?', 'attr' => 'accessory', 'value' => 'sombrero', 'negate' => true],
        ['id' => 'sin_bigote', 'label' => '¿No tiene bigote?', 'attr' => 'accessory', 'value' => 'bigote', 'negate' => true],
        ['id' => 'sin_corona', 'label' => '¿No lleva corona?', 'attr' => 'accessory', 'value' => 'corona', 'negate' => true],
    ];

    public function slug(): string
    {
        return 'adivina-quien';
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
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Adivina quién necesita exactamente 2 jugadores.');
        }
        $first = random_int(1, count(self::CHARACTERS));
        do {
            $second = random_int(1, count(self::CHARACTERS));
        } while ($second === $first);

        return [
            'phase' => 'asking',
            'player_ids' => $ids,
            'secrets' => [$ids[0] => $first, $ids[1] => $second],
            'turn_player_id' => $ids[0],
            'pending_question' => null,
            'next_question_number' => 1,
            'eliminated' => [$ids[0] => [], $ids[1] => []],
            'history' => [],
            'winner_player_id' => null,
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $opponentId = null;
        foreach ($ids as $id) {
            if ($id !== $viewerPlayerId) {
                $opponentId = $id;
                break;
            }
        }
        $finished = $state['phase'] === 'finished';
        $questions = array_map(
            static fn (array $q): array => ['id' => $q['id'], 'label' => $q['label']],
            self::QUESTIONS
        );
        $pending = $state['pending_question'] ?? null;
        $publicPending = null;
        if (is_array($pending)) {
            $publicPending = [
                'id' => (string) ($pending['id'] ?? ''),
                'asker_id' => (int) ($pending['asker_id'] ?? 0),
                'text' => (string) ($pending['text'] ?? ''),
                'asked_at' => (int) ($pending['asked_at'] ?? 0),
            ];
        }
        $answererId = null;
        if ($state['phase'] === 'answering' && is_array($pending)) {
            $answererId = (int) $pending['asker_id'] === (int) $viewerPlayerId ? null : $viewerPlayerId;
        }
        return [
            'phase' => $state['phase'],
            'player_ids' => $ids,
            'turn_player_id' => $state['turn_player_id'],
            'winner_player_id' => $state['winner_player_id'],
            'forfeited_by' => $state['forfeited_by'],
            'characters' => self::CHARACTERS,
            'questions' => $questions,
            'pending_question' => $publicPending,
            'answerer_player_id' => $state['phase'] === 'answering' && is_array($pending)
                ? ($answererId !== null ? $viewerPlayerId : ($opponentId ?? 0))
                : null,
            'your_secret_id' => $state['secrets'][$viewerPlayerId] ?? null,
            'opponent_secret_id' => $finished && $opponentId !== null ? ($state['secrets'][$opponentId] ?? null) : null,
            'eliminated' => array_values($state['eliminated'][$viewerPlayerId] ?? []),
            'history' => $state['history'],
            'you_are_player' => in_array($viewerPlayerId, $ids, true),
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'finished') {
            throw new ApiException(409, 'INVALID_MOVE', 'La partida ya terminó.');
        }
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $opponentId = $this->withoutPlayer($ids, $playerId)[0] ?? $playerId;

        if ($type === 'set_eliminated') {
            $raw = $action['ids'] ?? null;
            if (!is_array($raw) || count($raw) > count(self::CHARACTERS)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Lista de descartes inválida.');
            }
            $clean = [];
            $validIds = array_column(self::CHARACTERS, 'id');
            foreach ($raw as $id) {
                if (!is_int($id) || !in_array($id, $validIds, true)) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Personaje inválido en los descartes.');
                }
                $clean[$id] = $id;
            }
            $state['eliminated'][$playerId] = array_values($clean);
            return $state;
        }

        if ($type === 'answer') {
            $pending = $state['pending_question'] ?? null;
            if ($state['phase'] !== 'answering' || !is_array($pending)) {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'No hay ninguna pregunta esperando respuesta.');
            }
            if ((int) $pending['asker_id'] === $playerId) {
                throw new ApiException(403, 'FORBIDDEN', 'Solo tu rival puede responder la pregunta.');
            }
            if (!array_key_exists('answer', $action) || !is_bool($action['answer'])) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'La respuesta debe ser Sí o No.', ['field' => 'answer']);
            }
            $state['history'][] = [
                'type' => 'question',
                'id' => (string) $pending['id'],
                'player_id' => (int) $pending['asker_id'],
                'text' => (string) $pending['text'],
                'bank_id' => $pending['bank_id'] ?? null,
                'answer' => $action['answer'],
                'answered_by' => $playerId,
                'asked_at' => (int) $pending['asked_at'],
                'answered_at' => $nowMs,
            ];
            $state['pending_question'] = null;
            $state['phase'] = 'deciding';
            return $state;
        }

        if ((int) $state['turn_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu turno.');
        }

        if ($type === 'ask') {
            if ($state['phase'] !== 'asking') {
                throw new ApiException(409, 'INVALID_MOVE', 'Primero espera la respuesta, acusa o pasa el turno.');
            }
            $text = $this->normalizeQuestionText($action['text'] ?? null);
            $bankId = null;
            if (array_key_exists('bank_id', $action) && $action['bank_id'] !== null && $action['bank_id'] !== '') {
                if (!is_string($action['bank_id']) || $this->bankQuestion($action['bank_id']) === null) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'La pregunta sugerida no existe.', ['field' => 'bank_id']);
                }
                $bankId = $action['bank_id'];
            }
            $number = (int) ($state['next_question_number'] ?? 1);
            $state['next_question_number'] = $number + 1;
            $state['pending_question'] = [
                'id' => 'q' . $number,
                'asker_id' => $playerId,
                'text' => $text,
                'bank_id' => $bankId,
                'asked_at' => $nowMs,
            ];
            $state['phase'] = 'answering';
            return $state;
        }

        if ($type === 'pass') {
            if ($state['phase'] !== 'asking' && $state['phase'] !== 'deciding') {
                throw new ApiException(409, 'INVALID_MOVE', 'Espera la respuesta antes de pasar el turno.');
            }
            $state['history'][] = ['type' => 'pass', 'player_id' => $playerId, 'at' => $nowMs];
            $state['turn_player_id'] = $opponentId;
            $state['phase'] = 'asking';
            $state['pending_question'] = null;
            return $state;
        }

        if ($type === 'guess') {
            if ($state['phase'] !== 'asking' && $state['phase'] !== 'deciding') {
                throw new ApiException(409, 'INVALID_MOVE', 'Espera la respuesta antes de acusar.');
            }
            $characterId = $this->requireInt($action['character_id'] ?? null, 'Personaje inválido.');
            $character = $this->characterById($characterId);
            if ($character === null) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Ese personaje no existe.');
            }
            $correct = (int) $state['secrets'][$opponentId] === $characterId;
            $state['history'][] = [
                'type' => 'guess',
                'player_id' => $playerId,
                'character_id' => $characterId,
                'name' => $character['name'],
                'correct' => $correct,
                'at' => $nowMs,
            ];
            if ($correct) {
                $state['phase'] = 'finished';
                $state['winner_player_id'] = $playerId;
                $state['turn_player_id'] = null;
                $state['pending_question'] = null;
            } else {
                $state['turn_player_id'] = $opponentId;
                $state['phase'] = 'asking';
                $state['pending_question'] = null;
            }
            return $state;
        }

        throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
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
        unset($state['secrets'][$leftPlayerId], $state['eliminated'][$leftPlayerId]);
        $state['pending_question'] = null;
        if ($state['phase'] === 'finished') {
            return $state;
        }
        $state['phase'] = 'finished';
        $state['turn_player_id'] = null;
        $state['forfeited_by'] = $leftPlayerId;
        $state['winner_player_id'] = $remaining[0] ?? null;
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
        if (($state['phase'] ?? '') === 'finished') {
            return null;
        }
        $pending = $state['pending_question'] ?? null;
        if (($state['phase'] ?? '') === 'answering' && is_array($pending)) {
            if ((int) $pending['asker_id'] === $botPlayerId) {
                return null;
            }
            $secret = $this->characterById((int) ($state['secrets'][$botPlayerId] ?? 0));
            return [
                'type' => 'answer',
                'answer' => $this->botAnswerQuestion($pending, $secret),
            ];
        }
        if ((int) ($state['turn_player_id'] ?? 0) !== $botPlayerId) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        $candidates = $this->botCandidates($state, $botPlayerId);

        if ($state['phase'] === 'deciding') {
            if (count($candidates) <= 1) {
                $candidate = reset($candidates);
                if (is_array($candidate) && ($difficulty !== BotDifficulty::EASY || BotDifficulty::chance(70))) {
                    return ['type' => 'guess', 'character_id' => (int) $candidate['id']];
                }
                return ['type' => 'pass'];
            }
            if ($difficulty === BotDifficulty::HARD && count($candidates) === 2 && BotDifficulty::chance(40)) {
                $candidate = $candidates[array_rand($candidates)];
                return ['type' => 'guess', 'character_id' => (int) $candidate['id']];
            }
            return ['type' => 'pass'];
        }
        if ($state['phase'] !== 'asking') {
            return null;
        }
        $asked = [];
        foreach ($state['history'] as $event) {
            if (($event['player_id'] ?? null) === $botPlayerId && ($event['type'] ?? '') === 'question') {
                $asked[(string) ($event['bank_id'] ?? '')] = true;
            }
        }
        if (count($candidates) === 1) {
            $candidate = reset($candidates);
            if (is_array($candidate)) {
                return ['type' => 'guess', 'character_id' => (int) $candidate['id']];
            }
        }
        $available = [];
        foreach (self::QUESTIONS as $question) {
            if (!isset($asked[$question['id']])) {
                $available[] = $question;
            }
        }
        if ($difficulty === BotDifficulty::EASY || ($difficulty === BotDifficulty::NORMAL && BotDifficulty::chance(55))) {
            if ($available !== []) {
                $question = $available[random_int(0, count($available) - 1)];
                return ['type' => 'ask', 'text' => $question['label'], 'bank_id' => $question['id']];
            }
        }
        $bestQuestion = null;
        $bestScore = 0;
        foreach (self::QUESTIONS as $question) {
            if (isset($asked[$question['id']])) {
                continue;
            }
            $trueCount = 0;
            $falseCount = 0;
            foreach ($candidates as $candidate) {
                if ($this->questionMatchesCharacter($question, $candidate)) {
                    $trueCount++;
                } else {
                    $falseCount++;
                }
            }
            if ($trueCount === 0 || $falseCount === 0) {
                continue;
            }
            $score = min($trueCount, $falseCount) * 100 - abs($trueCount - $falseCount);
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestQuestion = $question;
            }
        }
        if ($bestQuestion !== null) {
            return ['type' => 'ask', 'text' => $bestQuestion['label'], 'bank_id' => $bestQuestion['id']];
        }
        if ($candidates !== []) {
            $candidate = reset($candidates);
            if (is_array($candidate)) {
                return ['type' => 'guess', 'character_id' => (int) $candidate['id']];
            }
        }
        return ['type' => 'pass'];
    }

    /**
     * @param array<string, mixed> $pending
     * @param array{id:int,name:string,skin:string,hair:string,accessory:string}|null $secret
     */
    private function botAnswerQuestion(array $pending, ?array $secret): bool
    {
        if ($secret === null) {
            return false;
        }
        $bankId = $pending['bank_id'] ?? null;
        if (is_string($bankId)) {
            $bank = $this->bankQuestion($bankId);
            if ($bank !== null) {
                return $this->questionMatchesCharacter($bank, $secret);
            }
        }
        return $this->inferAnswerFromText((string) ($pending['text'] ?? ''), $secret);
    }

    /**
     * Interpretación básica de preguntas libres para partidas contra la IA.
     *
     * @param array{id:int,name:string,skin:string,hair:string,accessory:string} $secret
     */
    private function inferAnswerFromText(string $text, array $secret): bool
    {
        $clean = mb_strtolower($text, 'UTF-8');
        $negated = (bool) preg_match('/\b(no|sin|ning[uú]n|ninguna|nunca|tampoco)\b/u', $clean);
        $colorMap = [
            'verde' => 'verde', 'azul' => 'azul', 'rosa' => 'rosa', 'rosado' => 'rosa', 'rosada' => 'rosa',
            'amarillo' => 'amarillo', 'amarilla' => 'amarillo', 'naranja' => 'naranja',
            'morado' => 'morado', 'morada' => 'morado', 'rojo' => 'rojo', 'roja' => 'rojo',
        ];
        $colors = implode('|', array_keys($colorMap));
        $matched = null;
        if (preg_match('/\b(?:piel|cara)\b[^?]*\b(' . $colors . ')\b/u', $clean, $m)) {
            $matched = ['attr' => 'skin', 'value' => $colorMap[$m[1]]];
        } elseif (preg_match('/\b(?:pelo|cabello)\b[^?]*\b(' . $colors . ')\b/u', $clean, $m)) {
            $matched = ['attr' => 'hair', 'value' => $colorMap[$m[1]]];
        } elseif (preg_match('/\bpelirroj[oa]\b/u', $clean)) {
            $matched = ['attr' => 'hair', 'value' => 'rojo'];
        } elseif (preg_match('/\bgafas\b/u', $clean)) {
            $matched = ['attr' => 'accessory', 'value' => 'gafas'];
        } elseif (preg_match('/\bsombrero\b/u', $clean)) {
            $matched = ['attr' => 'accessory', 'value' => 'sombrero'];
        } elseif (preg_match('/\bbigote\b/u', $clean)) {
            $matched = ['attr' => 'accessory', 'value' => 'bigote'];
        } elseif (preg_match('/\bcorona\b/u', $clean)) {
            $matched = ['attr' => 'accessory', 'value' => 'corona'];
        } elseif (preg_match('/\b(?:ning[uú]n accesorio|sin accesorio|nada)\b/u', $clean)) {
            $matched = ['attr' => 'accessory', 'value' => 'ninguno'];
            $negated = false;
        }
        if ($matched === null) {
            return false;
        }
        $matches = ($secret[$matched['attr']] ?? null) === $matched['value'];
        return $negated ? !$matches : $matches;
    }

    /**
     * @param array<string, mixed> $question
     * @param array{id:int,name:string,skin:string,hair:string,accessory:string} $character
     */
    private function questionMatchesCharacter(array $question, array $character): bool
    {
        $matches = ($character[$question['attr'] ?? ''] ?? null) === ($question['value'] ?? null);
        return !empty($question['negate']) ? !$matches : $matches;
    }

    /**
     * @param array<string, mixed> $state
     * @return array<int, array{id:int,name:string,skin:string,hair:string,accessory:string}>
     */
    private function botCandidates(array $state, int $botPlayerId): array
    {
        $candidates = [];
        foreach (self::CHARACTERS as $character) {
            $candidates[(int) $character['id']] = $character;
        }
        foreach ($state['history'] as $event) {
            if (($event['player_id'] ?? null) !== $botPlayerId) {
                continue;
            }
            $type = $event['type'] ?? '';
            if ($type === 'question') {
                $bank = is_string($event['bank_id'] ?? null) ? $this->bankQuestion($event['bank_id']) : null;
                if ($bank === null) {
                    continue;
                }
                $answer = (bool) ($event['answer'] ?? false);
                foreach ($candidates as $id => $candidate) {
                    if ($this->questionMatchesCharacter($bank, $candidate) !== $answer) {
                        unset($candidates[$id]);
                    }
                }
            } elseif ($type === 'guess' && ($event['correct'] ?? false) === false) {
                unset($candidates[(int) ($event['character_id'] ?? 0)]);
            }
        }
        if ($candidates === []) {
            foreach (self::CHARACTERS as $character) {
                $candidates[(int) $character['id']] = $character;
            }
        }
        return $candidates;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $winner = $state['winner_player_id'];
        $rows = [];
        foreach ($ids as $id) {
            if ($winner === $id) {
                $rows[] = [
                    'player_id' => $id,
                    'score' => 1,
                    'position' => 1,
                    'outcome' => 'win',
                    'details' => ['reason' => $state['forfeited_by'] !== null ? 'abandono' : 'acierto'],
                ];
            } else {
                $rows[] = ['player_id' => $id, 'score' => 0, 'position' => 2, 'outcome' => 'loss', 'details' => []];
            }
        }
        return $rows;
    }

    private function normalizeQuestionText(mixed $value): string
    {
        if (!is_string($value)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una pregunta de Sí o No.', ['field' => 'text']);
        }
        $text = trim((string) preg_replace('/\s+/u', ' ', $value));
        $length = mb_strlen($text, 'UTF-8');
        if ($length < self::MIN_QUESTION_LENGTH || $length > self::MAX_QUESTION_LENGTH) {
            throw new ApiException(
                422,
                'VALIDATION_ERROR',
                'La pregunta debe tener entre ' . self::MIN_QUESTION_LENGTH . ' y ' . self::MAX_QUESTION_LENGTH . ' caracteres.',
                ['field' => 'text']
            );
        }
        if (!preg_match('/[\p{L}\p{N}]/u', $text)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una pregunta con texto válido.', ['field' => 'text']);
        }
        return $text;
    }

    /** @return array{id:string,label:string,attr:string,value:string,negate?:bool}|null */
    private function bankQuestion(string $id): ?array
    {
        foreach (self::QUESTIONS as $question) {
            if ($question['id'] === $id) {
                return $question;
            }
        }
        return null;
    }

    /** @return array{id:int,name:string,skin:string,hair:string,accessory:string}|null */
    private function characterById(int $id): ?array
    {
        foreach (self::CHARACTERS as $character) {
            if ($character['id'] === $id) {
                return $character;
            }
        }
        return null;
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Adivina quién · 2 jugadores.
 * Cada jugador recibe un personaje secreto distinto. En su turno puede hacer una pregunta de sí/no
 * (el servidor la responde automáticamente según el personaje rival), descartar candidatos en su tablero,
 * acusar a un personaje o pasar. Acusar mal entrega el turno al rival; acertar gana la partida.
 */
final class GuessWhoEngine extends AbstractGame
{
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

    /** @var list<array{id:string,label:string,attribute:string,value:string}> */
    private const QUESTIONS = [
        ['id' => 'piel_verde', 'label' => '¿Tiene la piel verde?', 'attribute' => 'skin', 'value' => 'verde'],
        ['id' => 'piel_azul', 'label' => '¿Tiene la piel azul?', 'attribute' => 'skin', 'value' => 'azul'],
        ['id' => 'piel_rosa', 'label' => '¿Tiene la piel rosa?', 'attribute' => 'skin', 'value' => 'rosa'],
        ['id' => 'piel_amarilla', 'label' => '¿Tiene la piel amarilla?', 'attribute' => 'skin', 'value' => 'amarillo'],
        ['id' => 'piel_naranja', 'label' => '¿Tiene la piel naranja?', 'attribute' => 'skin', 'value' => 'naranja'],
        ['id' => 'piel_morada', 'label' => '¿Tiene la piel morada?', 'attribute' => 'skin', 'value' => 'morado'],
        ['id' => 'pelo_rojo', 'label' => '¿Tiene el pelo rojo?', 'attribute' => 'hair', 'value' => 'rojo'],
        ['id' => 'pelo_azul', 'label' => '¿Tiene el pelo azul?', 'attribute' => 'hair', 'value' => 'azul'],
        ['id' => 'pelo_amarillo', 'label' => '¿Tiene el pelo amarillo?', 'attribute' => 'hair', 'value' => 'amarillo'],
        ['id' => 'pelo_verde', 'label' => '¿Tiene el pelo verde?', 'attribute' => 'hair', 'value' => 'verde'],
        ['id' => 'pelo_morado', 'label' => '¿Tiene el pelo morado?', 'attribute' => 'hair', 'value' => 'morado'],
        ['id' => 'pelo_naranja', 'label' => '¿Tiene el pelo naranja?', 'attribute' => 'hair', 'value' => 'naranja'],
        ['id' => 'gafas', 'label' => '¿Tiene gafas?', 'attribute' => 'accessory', 'value' => 'gafas'],
        ['id' => 'sombrero', 'label' => '¿Lleva sombrero?', 'attribute' => 'accessory', 'value' => 'sombrero'],
        ['id' => 'bigote', 'label' => '¿Tiene bigote?', 'attribute' => 'accessory', 'value' => 'bigote'],
        ['id' => 'corona', 'label' => '¿Lleva corona?', 'attribute' => 'accessory', 'value' => 'corona'],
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
        return [
            'phase' => $state['phase'],
            'player_ids' => $ids,
            'turn_player_id' => $state['turn_player_id'],
            'winner_player_id' => $state['winner_player_id'],
            'forfeited_by' => $state['forfeited_by'],
            'characters' => self::CHARACTERS,
            'questions' => $questions,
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

        if ((int) $state['turn_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu turno.');
        }

        if ($type === 'ask') {
            if ($state['phase'] !== 'asking') {
                throw new ApiException(409, 'INVALID_MOVE', 'Primero decide si acusas o pasas el turno.');
            }
            $questionId = $action['question_id'] ?? null;
            $question = null;
            foreach (self::QUESTIONS as $candidate) {
                if ($candidate['id'] === $questionId) {
                    $question = $candidate;
                    break;
                }
            }
            if ($question === null) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una pregunta válida.');
            }
            foreach ($state['history'] as $event) {
                if (($event['type'] ?? '') === 'question' && $event['player_id'] === $playerId && $event['question_id'] === $questionId) {
                    throw new ApiException(409, 'INVALID_MOVE', 'Ya hiciste esa pregunta. Prueba con otra.');
                }
            }
            $targetCharacterId = (int) $state['secrets'][$opponentId];
            $targetCharacter = $this->characterById($targetCharacterId);
            $answer = $targetCharacter !== null && $targetCharacter[$question['attribute']] === $question['value'];
            $state['history'][] = [
                'type' => 'question',
                'player_id' => $playerId,
                'question_id' => $question['id'],
                'label' => $question['label'],
                'answer' => $answer,
            ];
            $state['phase'] = 'deciding';
            return $state;
        }

        if ($type === 'pass') {
            if ($state['phase'] !== 'asking' && $state['phase'] !== 'deciding') {
                throw new ApiException(409, 'INVALID_MOVE', 'No puedes pasar el turno ahora.');
            }
            $state['turn_player_id'] = $opponentId;
            $state['phase'] = 'asking';
            return $state;
        }

        if ($type === 'guess') {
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
            ];
            if ($correct) {
                $state['phase'] = 'finished';
                $state['winner_player_id'] = $playerId;
                $state['turn_player_id'] = null;
            } else {
                $state['turn_player_id'] = $opponentId;
                $state['phase'] = 'asking';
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
        if (($state['phase'] ?? '') === 'finished' || (int) ($state['turn_player_id'] ?? 0) !== $botPlayerId) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        $candidates = $this->botCandidates($state, $botPlayerId);
        if ($state['phase'] === 'deciding') {
            $guessLimit = $difficulty === BotDifficulty::HARD ? 2 : 1;
            if (count($candidates) <= $guessLimit) {
                $candidate = reset($candidates);
                if (is_array($candidate)) {
                    return ['type' => 'guess', 'character_id' => (int) $candidate['id']];
                }
            }
            return ['type' => 'pass'];
        }
        if ($state['phase'] !== 'asking') {
            return null;
        }
        $asked = [];
        foreach ($state['history'] as $event) {
            if (($event['player_id'] ?? null) === $botPlayerId && ($event['type'] ?? '') === 'question') {
                $asked[(string) ($event['question_id'] ?? '')] = true;
            }
        }
        if (count($candidates) === 1) {
            $candidate = reset($candidates);
            if (is_array($candidate)) {
                return ['type' => 'guess', 'character_id' => (int) $candidate['id']];
            }
        }
        if ($difficulty === BotDifficulty::EASY) {
            $available = [];
            foreach (self::QUESTIONS as $question) {
                if (!isset($asked[$question['id']])) {
                    $available[] = $question;
                }
            }
            if ($available !== []) {
                $question = $available[random_int(0, count($available) - 1)];
                return ['type' => 'ask', 'question_id' => $question['id']];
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
                if (($candidate[$question['attribute']] ?? null) === $question['value']) {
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
            return ['type' => 'ask', 'question_id' => $bestQuestion['id']];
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
     * @param array<string, mixed> $state
     * @return array<int, array{id:int,name:string,skin:string,hair:string,accessory:string}>
     */
    private function botCandidates(array $state, int $botPlayerId): array
    {
        $candidates = [];
        foreach (self::CHARACTERS as $character) {
            $candidates[(int) $character['id']] = $character;
        }
        $questions = [];
        foreach (self::QUESTIONS as $question) {
            $questions[$question['id']] = $question;
        }
        foreach ($state['history'] as $event) {
            if (($event['player_id'] ?? null) !== $botPlayerId) {
                continue;
            }
            $type = $event['type'] ?? '';
            if ($type === 'question') {
                $question = $questions[$event['question_id'] ?? ''] ?? null;
                if ($question === null) {
                    continue;
                }
                $answer = (bool) ($event['answer'] ?? false);
                foreach ($candidates as $id => $candidate) {
                    $matches = ($candidate[$question['attribute']] ?? null) === $question['value'];
                    if ($matches !== $answer) {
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

<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

final class TriviaEngine extends AbstractGame
{
    public const QUESTION_COUNT = 10;
    public const MAX_CUSTOM_QUESTIONS = 10;
    public const QUESTION_MS = 15000;
    public const REVEAL_MS = 4000;
    public const POINTS_PER_CORRECT = 100;

    public function slug(): string
    {
        return 'trivia-familiar';
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    /**
     * Mezcla las preguntas personalizadas con el banco integrado hasta completar 10.
     *
     * @param list<array{prompt:string, options:list<string>, correct:int}> $custom
     * @return list<array{prompt:string, options:list<string>, correct:int}>
     */
    public static function pickQuestions(array $custom): array
    {
        $selected = [];
        foreach ($custom as $question) {
            $selected[] = [
                'prompt' => (string) $question['prompt'],
                'options' => array_values(array_map('strval', $question['options'])),
                'correct' => (int) $question['correct'],
            ];
            if (count($selected) >= self::QUESTION_COUNT) {
                break;
            }
        }
        $needed = self::QUESTION_COUNT - count($selected);
        if ($needed > 0) {
            $bank = TriviaQuestionBank::all();
            for ($i = count($bank) - 1; $i > 0; $i--) {
                $j = random_int(0, $i);
                [$bank[$i], $bank[$j]] = [$bank[$j], $bank[$i]];
            }
            foreach (array_slice($bank, 0, $needed) as $question) {
                $selected[] = $question;
            }
        }
        // Mezclar el conjunto final para que las personalizadas no salgan siempre primero.
        for ($i = count($selected) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$selected[$i], $selected[$j]] = [$selected[$j], $selected[$i]];
        }
        return array_values($selected);
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 2) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'La trivia necesita al menos 2 jugadores.');
        }
        $rawQuestions = $options['questions'] ?? [];
        if (!is_array($rawQuestions) || count($rawQuestions) === 0) {
            $rawQuestions = self::pickQuestions([]);
        }
        $questions = [];
        foreach ($rawQuestions as $question) {
            $questions[] = [
                'prompt' => (string) $question['prompt'],
                'options' => array_values(array_map('strval', $question['options'])),
                'correct' => (int) $question['correct'],
            ];
        }
        $scores = [];
        foreach ($ids as $id) {
            $scores[$id] = 0;
        }
        return [
            'phase' => 'question',
            'player_ids' => $ids,
            'scores' => $scores,
            'questions' => $questions,
            'question_index' => 0,
            'total_questions' => count($questions),
            'question_ms' => self::QUESTION_MS,
            'reveal_ms' => self::REVEAL_MS,
            'deadline_at' => $nowMs + self::QUESTION_MS,
            'answers' => [],
            'reveal' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $index = (int) $state['question_index'];
        $question = $state['questions'][$index] ?? null;
        $phase = (string) $state['phase'];

        $public = [
            'phase' => $phase,
            'player_ids' => $ids,
            'scores' => $state['scores'],
            'question_index' => $index,
            'total_questions' => (int) $state['total_questions'],
            'question_ms' => (int) $state['question_ms'],
            'reveal_ms' => (int) $state['reveal_ms'],
            'deadline_at' => $state['deadline_at'],
            'your_answer' => null,
            'answered_player_ids' => [],
            'reveal' => $state['reveal'],
            'question' => $question === null ? null : [
                'prompt' => $question['prompt'],
                'options' => $question['options'],
            ],
        ];

        if ($phase === 'question') {
            $answered = [];
            foreach ($ids as $id) {
                if (isset($state['answers'][$id])) {
                    $answered[] = $id;
                }
            }
            $public['answered_player_ids'] = $answered;
            $public['your_answer'] = isset($state['answers'][$viewerPlayerId])
                ? (int) $state['answers'][$viewerPlayerId]['choice']
                : null;
            $public['reveal'] = null;
        } elseif ($phase === 'reveal' && is_array($state['reveal'])) {
            $answered = [];
            foreach ($state['reveal']['answers'] as $id => $answer) {
                if (($answer['choice'] ?? null) !== null) {
                    $answered[] = (int) $id;
                }
            }
            $public['answered_player_ids'] = $answered;
            $public['your_answer'] = isset($state['reveal']['answers'][$viewerPlayerId])
                ? $state['reveal']['answers'][$viewerPlayerId]['choice']
                : null;
        }

        return $public;
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        if ($this->actionType($action) !== 'answer') {
            throw new ApiException(422, 'UNKNOWN_ACTION', 'Acción no reconocida.');
        }
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] !== 'question') {
            throw new ApiException(409, 'INVALID_MOVE', 'La pregunta ya cerró. Espera la siguiente.');
        }
        if ($nowMs >= (int) $state['deadline_at']) {
            throw new ApiException(409, 'INVALID_MOVE', 'Se acabó el tiempo para responder. Espera el resultado.');
        }
        $index = (int) $state['question_index'];
        $question = $state['questions'][$index];
        $choice = $this->requireInt($action['choice'] ?? null, 'Elige una respuesta.');
        if ($choice < 0 || $choice >= count($question['options'])) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Esa respuesta no existe.');
        }
        if (isset($state['answers'][$playerId])) {
            throw new ApiException(409, 'INVALID_MOVE', 'Ya respondiste esta pregunta.');
        }
        $state['answers'][$playerId] = ['choice' => $choice];

        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        foreach ($ids as $id) {
            if (!isset($state['answers'][$id])) {
                return $state;
            }
        }
        return $this->transitionToReveal($state, $nowMs);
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
        if (count($state['player_ids']) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['answers'] = [];
            return $state;
        }
        if ($state['phase'] === 'question') {
            return $this->transitionToReveal($state, $nowMs);
        }
        if ($state['phase'] === 'reveal') {
            $next = (int) $state['question_index'] + 1;
            if ($next >= (int) $state['total_questions']) {
                $state['phase'] = 'finished';
                $state['deadline_at'] = null;
                $state['answers'] = [];
                return $state;
            }
            $state['question_index'] = $next;
            $state['phase'] = 'question';
            $state['answers'] = [];
            $state['reveal'] = null;
            $state['deadline_at'] = $nowMs + (int) $state['question_ms'];
            return $state;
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
        $remaining = $this->withoutPlayer($ids, $leftPlayerId);
        $state['player_ids'] = $remaining;
        unset($state['scores'][$leftPlayerId], $state['answers'][$leftPlayerId]);
        if (is_array($state['reveal'])) {
            unset($state['reveal']['answers'][$leftPlayerId]);
        }
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['answers'] = [];
            return $state;
        }
        if ($state['phase'] === 'question') {
            $allAnswered = true;
            foreach ($remaining as $id) {
                if (!isset($state['answers'][$id])) {
                    $allAnswered = false;
                    break;
                }
            }
            if ($allAnswered) {
                return $this->transitionToReveal($state, $nowMs);
            }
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
        if ($state['phase'] !== 'question' || $nowMs >= (int) $state['deadline_at']) {
            return null;
        }
        if (!in_array($botPlayerId, $state['player_ids'], true) || isset($state['answers'][$botPlayerId])) {
            return null;
        }
        $index = (int) $state['question_index'];
        $question = $state['questions'][$index] ?? null;
        if (!is_array($question) || $question['options'] === []) {
            return null;
        }
        $difficulty = BotDifficulty::normalize($difficulty);
        $accuracy = match ($difficulty) {
            BotDifficulty::EASY => 35,
            BotDifficulty::HARD => 85,
            default => 65,
        };
        $optionCount = count($question['options']);
        $correct = max(0, min($optionCount - 1, (int) $question['correct']));
        if (random_int(1, 100) <= $accuracy) {
            $choice = $correct;
        } else {
            $choice = random_int(0, $optionCount - 1);
            if ($choice === $correct && $optionCount > 1) {
                $choice = ($choice + 1) % $optionCount;
            }
        }
        return ['type' => 'answer', 'choice' => $choice];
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
            $rows[] = [
                'player_id' => $id,
                'score' => $score,
                'position' => $ranking['positions'][$id],
                'outcome' => $ranking['outcomes'][$id],
                'details' => ['correct' => intdiv($score, self::POINTS_PER_CORRECT)],
            ];
        }
        usort($rows, static fn (array $a, array $b): int => $a['position'] <=> $b['position']);
        return $rows;
    }

    /** @param array<string, mixed> $state */
    private function transitionToReveal(array $state, int $nowMs): array
    {
        $index = (int) $state['question_index'];
        $question = $state['questions'][$index];
        $correct = (int) $question['correct'];
        $revealAnswers = [];
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        foreach ($ids as $id) {
            $choice = isset($state['answers'][$id]) ? (int) $state['answers'][$id]['choice'] : null;
            $isCorrect = $choice !== null && $choice === $correct;
            $points = $isCorrect ? self::POINTS_PER_CORRECT : 0;
            if ($isCorrect) {
                $state['scores'][$id] = (int) ($state['scores'][$id] ?? 0) + $points;
            }
            $revealAnswers[$id] = [
                'choice' => $choice,
                'correct' => $isCorrect,
                'points' => $points,
            ];
        }
        $state['reveal'] = [
            'question_index' => $index,
            'correct' => $correct,
            'answers' => $revealAnswers,
        ];
        $state['answers'] = [];
        $state['phase'] = 'reveal';
        $state['deadline_at'] = $nowMs + (int) $state['reveal_ms'];
        return $state;
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

/**
 * Teléfono descompuesto · 3 a 8 jugadores.
 * Cadena secuencial de pasos alternos: frase → dibujo → interpretación → dibujo → interpretación…
 * Cada jugador solo ve el paso inmediatamente anterior cuando le toca actuar; los demás solo ven quién actúa.
 * Al completar todos los pasos se revela la cadena completa. Los pasos se guardan dentro del estado de la
 * sesión (el saneo solo los envía al final, por lo que el polling es ligero durante la partida).
 */
final class TelephoneEngine extends AbstractGame
{
    public const MIN_STEPS = 5;
    public const MAX_STEPS = 9;
    public const TEXT_MS = 45000;
    public const DRAW_MS = 60000;
    public const MAX_STROKES = 80;
    public const MAX_POINTS_PER_STROKE = 120;
    public const MAX_TEXT_LENGTH = 100;

    /** @var list<string> */
    private const PALETTE = [
        '#2B2440', '#FF6B5E', '#FFC93C', '#2EC4A6', '#45C4EC',
        '#8B5CF6', '#F472B6', '#8B5E3C', '#F97316', '#FFFFFF',
    ];

    /** @var list<int> */
    private const BRUSH_SIZES = [8, 16, 28];

    public function slug(): string
    {
        return 'telefono-descompuesto';
    }

    public function minPlayers(): int
    {
        return 3;
    }

    public function maxPlayers(): int
    {
        return 8;
    }

    public function initState(array $playerIds, array $options, int $nowMs): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        if (count($ids) < 3) {
            throw new ApiException(409, 'NOT_ENOUGH_PLAYERS', 'Teléfono descompuesto necesita al menos 3 jugadores.');
        }
        $count = count($ids);
        $steps = $count % 2 === 0 ? $count + 1 : $count;
        $steps = max(self::MIN_STEPS, min(self::MAX_STEPS, $steps));
        return [
            'phase' => 'collecting',
            'player_ids' => $ids,
            'total_steps' => $steps,
            'step_index' => 0,
            'current_player_id' => $ids[0],
            'current_type' => 'phrase',
            'deadline_at' => $nowMs + self::TEXT_MS,
            'text_ms' => self::TEXT_MS,
            'draw_ms' => self::DRAW_MS,
            'entries' => [],
            'forfeited_by' => null,
        ];
    }

    public function sanitizeState(array $state, int $viewerPlayerId): array
    {
        $finished = $state['phase'] === 'finished';
        $isCurrent = !$finished && (int) $state['current_player_id'] === $viewerPlayerId;
        $entries = $state['entries'];
        $previous = null;
        if ($isCurrent && count($entries) > 0) {
            $previous = $entries[count($entries) - 1];
        }
        return [
            'phase' => $state['phase'],
            'player_ids' => $state['player_ids'],
            'total_steps' => (int) $state['total_steps'],
            'step_index' => (int) $state['step_index'],
            'current_player_id' => $state['current_player_id'],
            'current_type' => $state['current_type'],
            'deadline_at' => $state['deadline_at'],
            'text_ms' => (int) $state['text_ms'],
            'draw_ms' => (int) $state['draw_ms'],
            'finished' => $finished,
            'forfeited_by' => $state['forfeited_by'],
            'is_current_actor' => $isCurrent,
            'previous_entry' => $previous,
            'entries' => $finished ? $entries : [],
            'palette' => self::PALETTE,
            'brush_sizes' => self::BRUSH_SIZES,
            'max_strokes' => self::MAX_STROKES,
            'max_text_length' => self::MAX_TEXT_LENGTH,
        ];
    }

    public function handleAction(array $state, int $playerId, array $action, int $nowMs): array
    {
        $type = $this->actionType($action);
        $this->assertParticipant($state, $playerId);
        if ($state['phase'] === 'finished') {
            throw new ApiException(409, 'INVALID_MOVE', 'La cadena ya terminó.');
        }
        if ((int) $state['current_player_id'] !== $playerId) {
            throw new ApiException(409, 'INVALID_MOVE', 'Todavía no es tu paso en la cadena.');
        }
        $currentType = $state['current_type'];

        if ($type === 'submit_phrase') {
            if ($currentType !== 'phrase') {
                throw new ApiException(409, 'INVALID_MOVE', 'En este paso debes enviar un dibujo.');
            }
            $raw = $action['text'] ?? null;
            if (!is_string($raw)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe una frase.');
            }
            $text = trim((string) preg_replace('/\s+/u', ' ', $raw));
            $length = mb_strlen($text, 'UTF-8');
            if ($length < 3 || $length > self::MAX_TEXT_LENGTH) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'La frase debe tener entre 3 y 100 caracteres.');
            }
            if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $text)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'La frase contiene caracteres no permitidos.');
            }
            return $this->completeStep($state, [
                'step' => (int) $state['step_index'],
                'player_id' => $playerId,
                'type' => 'phrase',
                'text' => $text,
                'auto' => false,
            ], $nowMs);
        }

        if ($type === 'submit_drawing') {
            if ($currentType !== 'drawing') {
                throw new ApiException(409, 'INVALID_MOVE', 'En este paso debes escribir una frase.');
            }
            $rawStrokes = $action['strokes'] ?? null;
            if (!is_array($rawStrokes) || count($rawStrokes) < 1 || count($rawStrokes) > self::MAX_STROKES) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Dibuja algo antes de enviar (máximo 80 trazos).');
            }
            $strokes = [];
            foreach ($rawStrokes as $rawStroke) {
                if (!is_array($rawStroke)) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Trazo inválido.');
                }
                $color = $rawStroke['color'] ?? null;
                $size = $rawStroke['size'] ?? null;
                $rawPoints = $rawStroke['points'] ?? null;
                if (!is_string($color) || !in_array($color, self::PALETTE, true)) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Color de trazo inválido.');
                }
                if (!is_int($size) || !in_array($size, self::BRUSH_SIZES, true)) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Grosor de trazo inválido.');
                }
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
                $strokes[] = ['color' => $color, 'size' => $size, 'points' => $points];
            }
            return $this->completeStep($state, [
                'step' => (int) $state['step_index'],
                'player_id' => $playerId,
                'type' => 'drawing',
                'strokes' => $strokes,
                'auto' => false,
            ], $nowMs);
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
            $state['current_player_id'] = null;
            return $state;
        }
        if ($nowMs < (int) $state['deadline_at']) {
            return null;
        }
        $step = (int) $state['step_index'];
        $playerId = (int) $state['current_player_id'];
        if ($state['current_type'] === 'phrase') {
            $fallback = $step === 0 ? 'Un pingüino patinando' : 'No se entendió el dibujo';
            $entry = [
                'step' => $step,
                'player_id' => $playerId,
                'type' => 'phrase',
                'text' => $fallback,
                'auto' => true,
            ];
        } else {
            $entry = [
                'step' => $step,
                'player_id' => $playerId,
                'type' => 'drawing',
                'strokes' => [],
                'auto' => true,
            ];
        }
        return $this->completeStep($state, $entry, $nowMs);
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
        $wasCurrent = (int) $state['current_player_id'] === $leftPlayerId;
        $state['player_ids'] = $remaining;
        if ($state['phase'] === 'finished') {
            return $state;
        }
        if (count($remaining) < 2) {
            $state['phase'] = 'finished';
            $state['deadline_at'] = null;
            $state['current_player_id'] = null;
            $state['forfeited_by'] = $leftPlayerId;
            return $state;
        }
        if ($wasCurrent) {
            $newActor = in_array($nextAfter, $remaining, true) ? $nextAfter : $remaining[0];
            $state['current_player_id'] = $newActor;
            $duration = $state['current_type'] === 'drawing' ? (int) $state['draw_ms'] : (int) $state['text_ms'];
            $state['deadline_at'] = $nowMs + $duration;
        }
        return $state;
    }

    public function results(array $state): array
    {
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $rows = [];
        foreach ($ids as $id) {
            $rows[] = [
                'player_id' => $id,
                'score' => 0,
                'position' => 1,
                'outcome' => 'draw',
                'details' => ['steps' => (int) $state['total_steps']],
            ];
        }
        return $rows;
    }

    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $state
     * @param array<string, mixed> $entry
     * @return array<string, mixed>
     */
    private function completeStep(array $state, array $entry, int $nowMs): array
    {
        $state['entries'][] = $entry;
        $nextIndex = (int) $state['step_index'] + 1;
        if ($nextIndex >= (int) $state['total_steps']) {
            $state['phase'] = 'finished';
            $state['step_index'] = $nextIndex;
            $state['deadline_at'] = null;
            return $state;
        }
        /** @var list<int> $ids */
        $ids = $state['player_ids'];
        $current = (int) $state['current_player_id'];
        $nextPlayer = in_array($current, $ids, true) ? $this->nextPlayer($ids, $current) : $ids[0];
        $nextType = $nextIndex % 2 === 1 ? 'drawing' : 'phrase';

        $state['step_index'] = $nextIndex;
        $state['current_player_id'] = $nextPlayer;
        $state['current_type'] = $nextType;
        $state['deadline_at'] = $nowMs + ($nextType === 'drawing' ? (int) $state['draw_ms'] : (int) $state['text_ms']);
        return $state;
    }
}

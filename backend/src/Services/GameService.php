<?php

declare(strict_types=1);

namespace GameHub\Services;

use GameHub\ApiException;
use GameHub\Clock;
use GameHub\Database;
use GameHub\Games\GameEngine;
use GameHub\Games\GameRegistry;
use GameHub\Games\TriviaEngine;
use GameHub\Support\Constants;
use GameHub\Support\Validator;
use PDO;

final class GameService
{
    public function __construct(
        private readonly PDO $pdo,
        private readonly GameRegistry $registry,
    ) {
    }

    public function engine(string $slug): GameEngine
    {
        return $this->registry->forSlug($slug);
    }

    /**
     * Crea una sesión de juego nueva. Debe llamarse dentro de una transacción
     * que ya tenga bloqueada la fila de la sala.
     *
     * @param array<string, mixed> $room
     * @param array<string, mixed> $game
     * @param list<array<string, mixed>> $activePlayers
     * @param list<array<string, mixed>> $customQuestionRows
     */
    public function createSession(array $room, array $game, array $activePlayers, array $customQuestionRows = []): int
    {
        $engine = $this->engine((string) $game['slug']);
        $roomId = (int) $room['id'];
        if (count($activePlayers) < $engine->minPlayers()) {
            throw new ApiException(
                409,
                'NOT_ENOUGH_PLAYERS',
                sprintf('Se necesitan al menos %d jugadores para empezar.', $engine->minPlayers())
            );
        }
        if (count($activePlayers) > $engine->maxPlayers()) {
            throw new ApiException(409, 'TOO_MANY_PLAYERS', 'Hay más jugadores de los permitidos para este juego.');
        }

        $ids = array_map(static fn (array $p): int => (int) $p['id'], $activePlayers);
        $options = [];
        if ($engine->slug() === 'trivia-familiar') {
            $custom = [];
            foreach ($customQuestionRows as $row) {
                $optionsRaw = $row['options'] ?? '[]';
                $optionsDecoded = is_string($optionsRaw) ? json_decode($optionsRaw, true) : $optionsRaw;
                $custom[] = [
                    'prompt' => (string) $row['prompt'],
                    'options' => is_array($optionsDecoded) ? array_values(array_map('strval', $optionsDecoded)) : [],
                    'correct' => (int) $row['correct_index'],
                ];
            }
            $options['questions'] = TriviaEngine::pickQuestions($custom);
        }

        $state = $engine->initState($ids, $options, Clock::nowMs());
        $nowMs = Clock::nowMs();

        $stmt = $this->pdo->prepare('SELECT COALESCE(MAX(round_number), 0) FROM game_sessions WHERE room_id = ?');
        $stmt->execute([$roomId]);
        $round = (int) $stmt->fetchColumn() + 1;

        $stmt = $this->pdo->prepare(
            'INSERT INTO game_sessions (room_id, game_id, round_number, status, state, version, started_at, updated_at)
             VALUES (?, ?, ?, \'active\', ?, 1, NOW(), NOW())'
        );
        $stmt->execute([
            $roomId,
            (int) $game['id'],
            $round,
            json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
        ]);
        return (int) $this->pdo->lastInsertId();
    }

    /**
     * Procesa una acción de juego con bloqueo de sala, control de idempotencia y validación en servidor.
     *
     * @param array<string, mixed> $body
     * @return array{duplicate: bool, finished: bool}
     */
    public function handleAction(string $code, int $guestId, array $body): array
    {
        $clientMoveId = Validator::clientMoveId($body['client_move_id'] ?? null);
        $type = $body['type'] ?? null;
        if (!is_string($type) || !preg_match('/^[a-z_]{2,32}$/', $type)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Tipo de acción inválido.', ['field' => 'type']);
        }
        $payload = $body['payload'] ?? [];
        if (!is_array($payload) || (array_is_list($payload) && $payload !== [])) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Los datos de la jugada no son válidos.', ['field' => 'payload']);
        }
        /** @var array<string, mixed> $action */
        $action = $payload;
        $action['type'] = $type;

        return Database::transaction($this->pdo, function () use ($code, $guestId, $clientMoveId, $type, $action): array {
            $room = $this->lockRoom($code);
            $this->assertRoomOpen($room);
            $player = $this->requireActiveMembership((int) $room['id'], $guestId);

            $game = $this->gameById((int) $room['game_id']);
            $latest = $this->latestSessionRow((int) $room['id'], true);

            // Idempotencia: si esta jugada ya se procesó (incluso si terminó la partida), no se repite.
            if ($latest !== null) {
                $stmt = $this->pdo->prepare('SELECT id FROM game_moves WHERE session_id = ? AND client_move_id = ? LIMIT 1');
                $stmt->execute([(int) $latest['id'], $clientMoveId]);
                if ($stmt->fetchColumn() !== false) {
                    return ['duplicate' => true, 'finished' => $latest['status'] === 'finished'];
                }
            }

            if ($room['status'] !== 'playing' || $latest === null || $latest['status'] !== 'active') {
                throw new ApiException(409, 'NO_ACTIVE_GAME', 'No hay una partida en curso en esta sala.');
            }

            $engine = $this->engine((string) $game['slug']);
            $state = $this->decodeState((string) $latest['state']);
            $newState = $engine->handleAction($state, (int) $player['id'], $action, Clock::nowMs());

            $activePlayers = $this->activePlayers((int) $room['id']);
            $this->insertMove((int) $latest['id'], (int) $player['id'], $type, $action, $clientMoveId);
            $this->persistState($latest, $newState, $engine, $activePlayers, (int) $room['id']);

            return ['duplicate' => false, 'finished' => $engine->isFinished($newState)];
        });
    }

    /**
     * Avanza fases automáticas (tiempos agotados, revelados, cambio de turno) si corresponde.
     * La lectura previa sin bloqueo evita abrir transacciones en cada sondeo.
     */
    public function advanceTimersIfNeeded(string $code): void
    {
        $stmt = $this->pdo->prepare(
            'SELECT s.id AS session_id, s.state, g.slug
             FROM rooms r
             JOIN game_sessions s ON s.room_id = r.id AND s.status = \'active\'
             JOIN games g ON g.id = r.game_id
             WHERE r.code = ? AND r.status = \'playing\'
             ORDER BY s.id DESC LIMIT 1'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!$row) {
            return;
        }
        $state = $this->decodeState((string) $row['state']);
        $engine = $this->engine((string) $row['slug']);
        if (!$engine->needsAdvance($state, Clock::nowMs())) {
            return;
        }

        Database::transaction($this->pdo, function () use ($code, $engine): void {
            $room = $this->lockRoom($code);
            if ($room['status'] !== 'playing' || $this->isExpired($room)) {
                return;
            }
            $session = $this->activeSessionRow((int) $room['id'], true);
            if ($session === null) {
                return;
            }
            $state = $this->decodeState((string) $session['state']);
            $now = Clock::nowMs();
            $loops = 0;
            $changed = false;
            while ($engine->needsAdvance($state, $now) && $loops < 10) {
                $next = $engine->advance($state, $now);
                if ($next === null) {
                    break;
                }
                $state = $next;
                $changed = true;
                $loops++;
            }
            if (!$changed) {
                return;
            }

            $activePlayers = $this->activePlayers((int) $room['id']);
            $log = [
                'phase' => $state['phase'] ?? null,
                'round' => $state['round'] ?? null,
                'question_index' => $state['question_index'] ?? null,
            ];
            $this->insertMove((int) $session['id'], null, 'auto', $log, 'auto_' . bin2hex(random_bytes(8)));
            $this->persistState($session, $state, $engine, $activePlayers, (int) $room['id']);
        });
    }

    /**
     * Guarda un estado ya validado por el motor. Si la partida terminó, cierra la sesión,
     * guarda resultados y actualiza la sala. Debe llamarse dentro de una transacción.
     *
     * @param array<string, mixed> $session
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $activePlayers
     */
    public function persistState(array $session, array $state, GameEngine $engine, array $activePlayers, int $roomId): void
    {
        $finished = $engine->isFinished($state);
        $jsonState = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

        if ($finished) {
            $stmt = $this->pdo->prepare(
                'UPDATE game_sessions
                 SET state = ?, version = version + 1, status = \'finished\', updated_at = NOW(), finished_at = NOW()
                 WHERE id = ?'
            );
            $stmt->execute([$jsonState, (int) $session['id']]);

            $playersById = [];
            foreach ($activePlayers as $player) {
                $playersById[(int) $player['id']] = $player;
            }
            $results = $engine->results($state);

            $insert = $this->pdo->prepare(
                'INSERT INTO game_results
                   (session_id, room_id, room_player_id, guest_id, nickname, avatar, score, position, outcome, details, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())'
            );
            foreach ($results as $result) {
                $playerId = (int) $result['player_id'];
                if (!isset($playersById[$playerId])) {
                    continue;
                }
                $player = $playersById[$playerId];
                $insert->execute([
                    (int) $session['id'],
                    $roomId,
                    $playerId,
                    (int) $player['guest_id'],
                    (string) $player['nickname'],
                    (string) $player['avatar'],
                    (int) $result['score'],
                    (int) $result['position'],
                    (string) $result['outcome'],
                    json_encode($result['details'] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ]);
            }

            $stmt = $this->pdo->prepare(
                'UPDATE rooms
                 SET status = \'finished\', version = version + 1, updated_at = NOW(), expires_at = ?
                 WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::GAME_TTL_SECONDS), $roomId]);
            return;
        }

        $stmt = $this->pdo->prepare(
            'UPDATE game_sessions SET state = ?, version = version + 1, updated_at = NOW() WHERE id = ?'
        );
        $stmt->execute([$jsonState, (int) $session['id']]);
    }

    /** @param array<string, mixed> $payload */
    public function insertMove(int $sessionId, ?int $roomPlayerId, string $type, array $payload, string $clientMoveId): void
    {
        $stmt = $this->pdo->prepare('SELECT COALESCE(MAX(move_seq), 0) FROM game_moves WHERE session_id = ?');
        $stmt->execute([$sessionId]);
        $nextSeq = (int) $stmt->fetchColumn() + 1;

        $stmt = $this->pdo->prepare(
            'INSERT INTO game_moves (session_id, room_player_id, move_seq, client_move_id, type, payload, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NOW())'
        );
        $stmt->execute([
            $sessionId,
            $roomPlayerId,
            $nextSeq,
            $clientMoveId,
            $type,
            json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);
    }

    /** @return array<string, mixed>|null */
    public function latestSessionRow(int $roomId, bool $forUpdate = false): ?array
    {
        $sql = 'SELECT * FROM game_sessions WHERE room_id = ? ORDER BY id DESC LIMIT 1';
        if ($forUpdate) {
            $sql .= ' FOR UPDATE';
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([$roomId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /** @return array<string, mixed>|null */
    public function activeSessionRow(int $roomId, bool $forUpdate = false): ?array
    {
        $sql = 'SELECT * FROM game_sessions WHERE room_id = ? AND status = \'active\' ORDER BY id DESC LIMIT 1';
        if ($forUpdate) {
            $sql .= ' FOR UPDATE';
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([$roomId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /** @return list<array<string, mixed>> */
    public function activePlayers(int $roomId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT * FROM room_players WHERE room_id = ? AND status = \'active\' ORDER BY id ASC'
        );
        $stmt->execute([$roomId]);
        /** @var list<array<string, mixed>> $rows */
        $rows = $stmt->fetchAll();
        return $rows;
    }

    /** @param array<string, mixed> $room */
    public function isExpired(array $room): bool
    {
        $expires = strtotime((string) $room['expires_at'] . ' UTC');
        return $expires !== false && $expires <= time();
    }

    /**
     * @return array<string, mixed>
     */
    public function lockRoom(string $code): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM rooms WHERE code = ? LIMIT 1 FOR UPDATE');
        $stmt->execute([$code]);
        $room = $stmt->fetch();
        if (!$room) {
            throw new ApiException(404, 'ROOM_NOT_FOUND', 'No encontramos esa sala. Revisa el código o el enlace.');
        }
        return $room;
    }

    /** @param array<string, mixed> $room */
    public function assertRoomOpen(array $room): void
    {
        if ($room['status'] === 'closed' || $this->isExpired($room)) {
            throw new ApiException(410, 'ROOM_CLOSED', 'Esta sala ya no está disponible.');
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function requireActiveMembership(int $roomId, int $guestId, bool $forUpdate = false): array
    {
        $sql = 'SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1';
        if ($forUpdate) {
            $sql .= ' FOR UPDATE';
        }
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([$roomId, $guestId]);
        $membership = $stmt->fetch();
        if (!$membership) {
            throw new ApiException(403, 'NOT_IN_ROOM', 'No estás en esta sala. Usa el enlace o código para entrar.');
        }
        if ($membership['status'] === 'kicked') {
            throw new ApiException(403, 'KICKED', 'El anfitrión te sacó de esta sala.');
        }
        if ($membership['status'] !== 'active') {
            throw new ApiException(403, 'NOT_IN_ROOM', 'Ya no estás en esta sala.');
        }
        return $membership;
    }

    /**
     * @return array<string, mixed>
     */
    public function gameById(int $gameId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM games WHERE id = ? LIMIT 1');
        $stmt->execute([$gameId]);
        $game = $stmt->fetch();
        if (!$game) {
            throw new ApiException(500, 'GAME_NOT_FOUND', 'El juego configurado no existe.');
        }
        return $game;
    }

    /**
     * @return array<string, mixed>
     */
    public function decodeState(string $json): array
    {
        $state = json_decode($json, true);
        if (!is_array($state)) {
            throw new ApiException(500, 'STATE_ERROR', 'No se pudo leer el estado de la partida.');
        }
        /** @var array<string, mixed> $state */
        return $state;
    }
}

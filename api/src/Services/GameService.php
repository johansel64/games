<?php

declare(strict_types=1);

namespace GameHub\Services;

use GameHub\ApiException;
use GameHub\Clock;
use GameHub\Database;
use GameHub\Games\BingoEngine;
use GameHub\Games\BotDifficulty;
use GameHub\Games\GameEngine;
use GameHub\Games\GameModes;
use GameHub\Games\GameRegistry;
use GameHub\Games\MemoryEngine;
use GameHub\Games\MinesweeperEngine;
use GameHub\Games\TriviaEngine;
use GameHub\Games\WhoAmIEngine;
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
     * Los juegos con motor de sala se juegan dentro de una sala; el resto son
     * experiencias instantáneas que se ejecutan en el navegador.
     */
    public function playMode(string $slug): string
    {
        return $this->registry->has($slug) ? 'room' : 'instant';
    }

    public function supportsRooms(string $slug): bool
    {
        return $this->playMode($slug) === 'room';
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
        // El anfitrión siempre es el primer jugador activo por rol; se pasa explícitamente para motores que lo necesitan.
        $hostGuestId = (int) ($room['host_guest_id'] ?? 0);
        $hostPlayerId = $ids[0] ?? 0;
        foreach ($activePlayers as $activePlayer) {
            if ($hostGuestId > 0 && (int) $activePlayer['guest_id'] === $hostGuestId) {
                $hostPlayerId = (int) $activePlayer['id'];
                break;
            }
        }
        $options['host_player_id'] = $hostPlayerId;
        if ($engine->slug() === 'bingo-familiar') {
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            $options['modalities'] = BingoEngine::normalizeModalities($settings['bingo_modalities'] ?? null);
        }
        if ($engine->slug() === 'buscaminas') {
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            $options['difficulty'] = MinesweeperEngine::normalizeDifficulty(
                $settings['minesweeper_difficulty'] ?? null
            );
        }
        if ($engine->slug() === 'trivia-familiar') {
            if ($customQuestionRows === []) {
                $stmt = $this->pdo->prepare(
                    'SELECT prompt, options, correct_index FROM room_questions WHERE room_id = ? ORDER BY id ASC'
                );
                $stmt->execute([$roomId]);
                /** @var list<array<string, mixed>> $customQuestionRows */
                $customQuestionRows = $stmt->fetchAll();
            }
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
        if ($engine->slug() === 'quien-soy') {
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            $options['category'] = WhoAmIEngine::normalizeCategory(
                (string) ($settings['category'] ?? WhoAmIEngine::DEFAULT_CATEGORY)
            );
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

            $latest = $this->latestSessionRow((int) $room['id'], true);

            // Idempotencia: si esta jugada ya se procesó en cualquier sesión de la sala
            // (incluida una revancha, reinicio o siguiente juego de liga), no se repite.
            $stmt = $this->pdo->prepare(
                'SELECT s.status
                 FROM game_moves m
                 JOIN game_sessions s ON s.id = m.session_id
                 WHERE s.room_id = ? AND m.client_move_id = ?
                 ORDER BY m.id DESC LIMIT 1'
            );
            $stmt->execute([(int) $room['id'], $clientMoveId]);
            $duplicateStatus = $stmt->fetchColumn();
            if ($duplicateStatus !== false) {
                return ['duplicate' => true, 'finished' => $duplicateStatus === 'finished'];
            }

            if ($room['status'] !== 'playing' || $latest === null || $latest['status'] !== 'active') {
                throw new ApiException(409, 'NO_ACTIVE_GAME', 'No hay una partida en curso en esta sala.');
            }

            // En liga cada sesión puede ser de un juego distinto al juego base de la sala.
            $game = $this->gameById((int) $latest['game_id']);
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
             JOIN games g ON g.id = s.game_id
             WHERE r.code = ? AND r.status = \'playing\' AND r.mode <> \'challenge\'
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

        Database::transaction($this->pdo, function () use ($code): void {
            $room = $this->lockRoom($code);
            if ($room['status'] !== 'playing' || $this->isExpired($room)) {
                return;
            }
            $session = $this->activeSessionRow((int) $room['id'], true);
            if ($session === null) {
                return;
            }
            // Recalcular el motor con la sesión bloqueada: en liga pudo cambiar el juego
            // entre la lectura previa sin lock y esta transacción.
            $game = $this->gameById((int) $session['game_id']);
            $engine = $this->engine((string) $game['slug']);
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
     * Si la sala tiene un jugador IA y le toca actuar, aplica una o varias acciones automáticas.
     * Se repite dentro de la misma transacción mientras la IA conserve el turno (aciertos de
     * ahorcado, capturas múltiples de damas y pregunta + decisión de Adivina quién). Memoria
     * avanza una carta por sondeo, con una pausa entre giros para hacer visible la acción en el tablero.
     * Se invoca tras las acciones humanas y en cada sondeo de estado.
     */
    public function playBotIfNeeded(string $code): void
    {
        $stmt = $this->pdo->prepare(
            'SELECT r.id AS room_id, r.settings, s.id AS session_id, s.state, g.slug
             FROM rooms r
             JOIN game_sessions s ON s.room_id = r.id AND s.status = \'active\'
             JOIN games g ON g.id = s.game_id
             WHERE r.code = ? AND r.status = \'playing\' AND r.mode <> \'challenge\'
             ORDER BY s.id DESC LIMIT 1'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!is_array($row)) {
            return;
        }
        $settings = $this->decodeJsonArray($row['settings'] ?? null);
        $botId = (int) ($settings['bot_player_id'] ?? 0);
        if ($botId <= 0) {
            return;
        }
        $difficulty = BotDifficulty::normalize($settings['bot_difficulty'] ?? null);
        $engine = $this->engine((string) $row['slug']);
        if (!$engine->supportsBot()) {
            return;
        }
        $state = $this->decodeState((string) $row['state']);
        $action = $engine->botAction($state, $botId, Clock::nowMs(), $difficulty);
        if (!is_array($action) || !isset($action['type']) || !is_string($action['type'])) {
            return;
        }

        Database::transaction($this->pdo, function () use ($code): void {
            $room = $this->lockRoom($code);
            if ($room['status'] !== 'playing' || $this->isExpired($room)) {
                return;
            }
            $session = $this->activeSessionRow((int) $room['id'], true);
            if ($session === null) {
                return;
            }
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            $botId = (int) ($settings['bot_player_id'] ?? 0);
            if ($botId <= 0) {
                return;
            }
            $game = $this->gameById((int) $session['game_id']);
            $engine = $this->engine((string) $game['slug']);
            if (!$engine->supportsBot()) {
                return;
            }
            $stmt = $this->pdo->prepare(
                'SELECT * FROM room_players WHERE id = ? AND room_id = ? AND status = \'active\' LIMIT 1'
            );
            $stmt->execute([$botId, (int) $room['id']]);
            if ($stmt->fetch() === false) {
                return;
            }
            $difficulty = BotDifficulty::normalize($settings['bot_difficulty'] ?? null);
            $roomId = (int) $room['id'];
            $activePlayers = $this->activePlayers($roomId);
            $state = $this->decodeState((string) $session['state']);

            // Tope defensivo: evita bucles infinitos si un motor pidiera acciones sin avanzar.
            for ($step = 0; $step < 64; $step++) {
                if ($engine->isFinished($state)) {
                    break;
                }
                $now = Clock::nowMs();
                $action = $engine->botAction($state, $botId, $now, $difficulty);
                if (!is_array($action) || !isset($action['type']) || !is_string($action['type'])) {
                    break;
                }
                try {
                    $newState = $engine->handleAction($state, $botId, $action, $now);
                } catch (ApiException $e) {
                    // Si el estado cambió justo antes de la acción del bot, se reintentará en el próximo sondeo.
                    break;
                }
                $type = 'bot_' . substr((string) preg_replace('/[^a-z_]/', '', $action['type']), 0, 24);
                $this->insertMove((int) $session['id'], $botId, $type, $action, 'bot_' . bin2hex(random_bytes(8)));
                if ($game['slug'] === 'memoria') {
                    $newState['bot_next_action_at'] = $now + MemoryEngine::BOT_FLIP_DELAY_MS;
                }
                $this->persistState($session, $newState, $engine, $activePlayers, $roomId);
                if ($engine->isFinished($newState)) {
                    break;
                }
                $state = $newState;
                if ($game['slug'] === 'memoria') {
                    break;
                }
            }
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

            $stmt = $this->pdo->prepare('SELECT * FROM rooms WHERE id = ? LIMIT 1');
            $stmt->execute([$roomId]);
            $roomRow = $stmt->fetch();
            if (is_array($roomRow)) {
                $this->applyModeAfterFinish($roomRow, $session, $engine, $results, $state, $activePlayers);
            }
            return;
        }

        $stmt = $this->pdo->prepare(
            'UPDATE game_sessions SET state = ?, version = version + 1, updated_at = NOW() WHERE id = ?'
        );
        $stmt->execute([$jsonState, (int) $session['id']]);
        // Renovar el TTL de la sala con actividad para que las partidas largas
        // (ajedrez, damas, bingo, torneos) no expiren a mitad de juego.
        $stmt = $this->pdo->prepare(
            'UPDATE rooms
             SET expires_at = ?, version = version + 1, updated_at = NOW()
             WHERE id = ? AND status = \'playing\''
        );
        $stmt->execute([Clock::sqlAfter(Constants::GAME_TTL_SECONDS), $roomId]);
    }

    /**
     * Si un torneo quedó en juego sin sesión activa (por ejemplo tras una salida),
     * intenta avanzar a la siguiente llave o resolver walkovers.
     */
    public function resolveTournamentIfNeeded(int $roomId): void
    {
        $stmt = $this->pdo->prepare('SELECT * FROM rooms WHERE id = ? LIMIT 1');
        $stmt->execute([$roomId]);
        $room = $stmt->fetch();
        if (!is_array($room) || $room['status'] !== 'playing' || ($room['mode'] ?? '') !== GameModes::TOURNAMENT) {
            return;
        }
        if ($this->activeSessionRow($roomId) !== null) {
            return;
        }
        $config = $this->decodeJsonArray($room['mode_config'] ?? null);
        if (!is_array($config['matches'] ?? null) || $config['matches'] === []) {
            return;
        }
        $this->continueTournament($room, $config, $this->activePlayers($roomId));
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
        $stmt = $this->pdo->prepare('SELECT * FROM rooms WHERE code = ? AND mode <> \'challenge\' LIMIT 1 FOR UPDATE');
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
            throw new ApiException(403, 'NOT_IN_ROOM', 'Ya saliste de esta sala.');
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

    /**
     * @return array<string, mixed>
     */
    private function decodeJsonArray(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }
        if (!is_string($value) || $value === '') {
            return [];
        }
        $decoded = json_decode($value, true);
        return is_array($decoded) ? $decoded : [];
    }

    /** @param array<string, mixed> $value */
    private function encodeJson(array $value): string
    {
        return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    // ------------------------------------------------------------------
    // Resolución de modos al terminar una sesión
    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $room
     * @param array<string, mixed> $session
     * @param list<array<string, mixed>> $results
     * @param array<string, mixed> $state
     * @param list<array<string, mixed>> $activePlayers
     */
    private function applyModeAfterFinish(
        array $room,
        array $session,
        GameEngine $engine,
        array $results,
        array $state,
        array $activePlayers,
    ): void {
        $mode = (string) ($room['mode'] ?? GameModes::INDIVIDUAL);
        if ($mode === GameModes::TOURNAMENT) {
            $this->resolveTournamentAfterFinish($room, $session, $activePlayers, $results);
        } elseif ($mode === GameModes::LEAGUE) {
            $this->resolveLeagueAfterFinish($room, $session, $engine, $results);
        }
    }

    /**
     * @param array<string, mixed> $room
     * @param array<string, mixed> $session
     * @param list<array<string, mixed>> $activePlayers
     * @param list<array<string, mixed>> $results
     */
    private function resolveTournamentAfterFinish(array $room, array $session, array $activePlayers, array $results): void
    {
        $config = $this->decodeJsonArray($room['mode_config'] ?? null);
        $matches = is_array($config['matches'] ?? null) ? array_values($config['matches']) : [];
        if ($matches === []) {
            return;
        }
        $current = (int) ($config['current'] ?? 0);
        if (!isset($matches[$current])) {
            return;
        }
        if ((int) ($matches[$current]['session_id'] ?? 0) !== (int) $session['id']) {
            return;
        }
        $activeSet = [];
        foreach ($activePlayers as $player) {
            $activeSet[(int) $player['id']] = $player;
        }
        $p1 = isset($matches[$current]['p1']) ? (int) $matches[$current]['p1'] : null;
        $p2 = isset($matches[$current]['p2']) ? (int) $matches[$current]['p2'] : null;
        $p1Active = $p1 !== null && isset($activeSet[$p1]);
        $p2Active = $p2 !== null && isset($activeSet[$p2]);

        $winners = [];
        foreach ($results as $result) {
            if (($result['outcome'] ?? '') !== 'win') {
                continue;
            }
            $pid = (int) $result['player_id'];
            if ($pid === $p1 || $pid === $p2) {
                $winners[] = $pid;
            }
        }
        $winners = array_values(array_unique($winners));
        $winner = null;
        if (count($winners) === 1) {
            $winner = $winners[0];
        } elseif ($p1Active && !$p2Active) {
            $winner = $p1;
        } elseif ($p2Active && !$p1Active) {
            $winner = $p2;
        } elseif ($p1Active && $p2Active && $p1 !== null && $p2 !== null) {
            // Empate: se repite el mismo partido con una sesión nueva, conservando
            // el orden p1/p2 para que no se invierta quién juega primero.
            $matchPlayers = [$activeSet[$p1], $activeSet[$p2]];
            $game = $this->gameById((int) $room['game_id']);
            $newSessionId = $this->createSession($room, $game, $matchPlayers, []);
            $matches[$current]['session_id'] = $newSessionId;
            $matches[$current]['replays'] = (int) ($matches[$current]['replays'] ?? 0) + 1;
            $config['matches'] = $matches;
            $config['last_result'] = [
                'match_index' => $current,
                'round_name' => (string) ($matches[$current]['round_name'] ?? ''),
                'winner_player_id' => null,
                'loser_player_id' => null,
                'draw' => true,
                'replay' => true,
            ];
            $stmt = $this->pdo->prepare(
                'UPDATE rooms
                 SET status = \'playing\', mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
                 WHERE id = ?'
            );
            $stmt->execute([$this->encodeJson($config), Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
            return;
        } else {
            // Ningún jugador de la llave sigue activo: no coronar a un ausente.
            $winner = null;
        }

        $loser = null;
        if ($winner !== null) {
            $loser = $p1 === $winner ? $p2 : $p1;
        }
        $matches[$current]['winner'] = $winner;
        $config['matches'] = $matches;
        $config['last_result'] = [
            'match_index' => $current,
            'round_name' => (string) ($matches[$current]['round_name'] ?? ''),
            'winner_player_id' => $winner,
            'loser_player_id' => $loser,
        ];

        if (isset($matches[$current]['next_match'])) {
            $nextIdx = (int) $matches[$current]['next_match'];
            $slot = (string) ($matches[$current]['next_slot'] ?? 'p1');
            if (isset($matches[$nextIdx])) {
                $matches[$nextIdx][$slot] = $winner;
                $config['matches'] = $matches;
            }
            $config['current'] = $current + 1;
            $this->continueTournament($room, $config, $activePlayers);
            return;
        }

        // Final resuelta: campeón del torneo.
        $config['champion'] = $winner;
        $config['current'] = $current;
        $stmt = $this->pdo->prepare(
            'UPDATE rooms
             SET status = \'finished\', mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
             WHERE id = ?'
        );
        $stmt->execute([$this->encodeJson($config), Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
    }

    /**
     * @param array<string, mixed> $room
     * @param array<string, mixed> $config
     * @param list<array<string, mixed>> $activePlayers
     */
    private function continueTournament(array $room, array $config, array $activePlayers): void
    {
        $matches = is_array($config['matches'] ?? null) ? array_values($config['matches']) : [];
        $activeById = [];
        foreach ($activePlayers as $player) {
            $activeById[(int) $player['id']] = $player;
        }
        $count = count($matches);

        while (true) {
            $current = (int) ($config['current'] ?? 0);
            if ($current >= $count) {
                $stmt = $this->pdo->prepare(
                    'UPDATE rooms
                     SET status = \'finished\', mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
                     WHERE id = ?'
                );
                $stmt->execute([$this->encodeJson($config), Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
                return;
            }
            $match = $matches[$current];
            if (($match['winner'] ?? null) !== null) {
                $config['current'] = $current + 1;
                continue;
            }
            $p1 = isset($match['p1']) ? (int) $match['p1'] : null;
            $p2 = isset($match['p2']) ? (int) $match['p2'] : null;
            $p1Active = $p1 !== null && isset($activeById[$p1]);
            $p2Active = $p2 !== null && isset($activeById[$p2]);

            if ($p1Active && $p2Active && $p1 !== null && $p2 !== null) {
                $game = $this->gameById((int) $room['game_id']);
                $matchPlayers = [$activeById[$p1], $activeById[$p2]];
                $sessionId = $this->createSession($room, $game, $matchPlayers, []);
                $matches[$current]['session_id'] = $sessionId;
                $config['matches'] = $matches;
                $stmt = $this->pdo->prepare(
                    'UPDATE rooms
                     SET status = \'playing\', mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
                     WHERE id = ?'
                );
                $stmt->execute([$this->encodeJson($config), Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
                return;
            }

            // Walkover: uno de los jugadores ya no está activo (o la llave llegó incompleta).
            if ($p1Active && !$p2Active) {
                $winner = $p1;
            } elseif ($p2Active && !$p1Active) {
                $winner = $p2;
            } else {
                // Ambos ausentes (o llave incompleta): resolver sin ganador fantasma.
                $winner = null;
            }
            $matches[$current]['winner'] = $winner;
            $matches[$current]['walkover'] = true;
            $config['matches'] = $matches;
            $config['last_result'] = [
                'match_index' => $current,
                'round_name' => (string) ($match['round_name'] ?? ''),
                'winner_player_id' => $winner,
                'loser_player_id' => null,
                'walkover' => true,
            ];
            if (isset($match['next_match'])) {
                $nextIdx = (int) $match['next_match'];
                $slot = (string) ($match['next_slot'] ?? 'p1');
                if (isset($matches[$nextIdx])) {
                    $matches[$nextIdx][$slot] = $winner;
                    $config['matches'] = $matches;
                }
                $config['current'] = $current + 1;
                continue;
            }
            $config['champion'] = $winner;
            $config['current'] = $current;
            $stmt = $this->pdo->prepare(
                'UPDATE rooms
                 SET status = \'finished\', mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
                 WHERE id = ?'
            );
            $stmt->execute([$this->encodeJson($config), Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
            return;
        }
    }

    /**
     * @param array<string, mixed> $room
     * @param array<string, mixed> $session
     * @param list<array<string, mixed>> $results
     */
    private function resolveLeagueAfterFinish(array $room, array $session, GameEngine $engine, array $results): void
    {
        $config = $this->decodeJsonArray($room['mode_config'] ?? null);
        $playlist = is_array($config['playlist'] ?? null) ? array_values($config['playlist']) : [];
        if ($playlist === []) {
            return;
        }
        $playlist = array_values(array_map('strval', $playlist));
        $index = max(0, (int) ($config['index'] ?? 0));
        $standings = [];
        if (is_array($config['standings'] ?? null)) {
            foreach ($config['standings'] as $pid => $row) {
                if (!is_array($row)) {
                    continue;
                }
                $standings[(string) $pid] = [
                    'points' => (int) ($row['points'] ?? 0),
                    'games_played' => (int) ($row['games_played'] ?? 0),
                ];
            }
        }
        foreach ($results as $result) {
            $pid = (string) (int) $result['player_id'];
            if (!isset($standings[$pid])) {
                $standings[$pid] = ['points' => 0, 'games_played' => 0];
            }
            $standings[$pid]['points'] += GameModes::pointsForPosition((int) ($result['position'] ?? 1));
            $standings[$pid]['games_played'] += 1;
        }
        $sessionIds = is_array($config['session_ids'] ?? null) ? $config['session_ids'] : [];
        $sessionIds[$index] = (int) $session['id'];
        $nextIndex = $index + 1;
        $nextSlug = $playlist[$nextIndex] ?? null;

        $config['playlist'] = $playlist;
        $config['index'] = $index;
        $config['session_ids'] = $sessionIds;
        $config['standings'] = $standings;
        $config['last_result'] = [
            'index' => $index,
            'total' => count($playlist),
            'game_slug' => $engine->slug(),
            'next_game_slug' => $nextSlug,
        ];

        if ($nextSlug === null) {
            $max = 0;
            foreach ($standings as $row) {
                $max = max($max, (int) $row['points']);
            }
            $champions = [];
            foreach ($standings as $pid => $row) {
                if ((int) $row['points'] === $max) {
                    $champions[] = (int) $pid;
                }
            }
            sort($champions);
            $config['champion_player_ids'] = $champions;
        } else {
            $config['champion_player_ids'] = [];
        }

        $stmt = $this->pdo->prepare(
            'UPDATE rooms SET mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
        );
        $stmt->execute([$this->encodeJson($config), Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
    }
}

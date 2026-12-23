<?php

declare(strict_types=1);

namespace GameHub\Services;

use GameHub\ApiException;
use GameHub\Clock;
use GameHub\Config;
use GameHub\Database;
use GameHub\Games\TriviaEngine;
use GameHub\Http\Request;
use GameHub\Support\Constants;
use GameHub\Support\Dates;
use GameHub\Support\RateLimiter;
use GameHub\Support\Validator;
use PDO;
use PDOException;

final class RoomService
{
    public function __construct(
        private readonly PDO $pdo,
        private readonly Config $config,
        private readonly GuestService $guests,
        private readonly GameService $games,
        private readonly RateLimiter $limiter,
    ) {
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function catalog(): array
    {
        $stmt = $this->pdo->query('SELECT * FROM games ORDER BY sort_order ASC, id ASC');
        /** @var list<array<string, mixed>> $rows */
        $rows = $stmt->fetchAll();
        return array_map(fn (array $row): array => $this->serializeGame($row), $rows);
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function createRoom(Request $request, array $body): array
    {
        $nickname = Validator::nickname($body['nickname'] ?? null);
        $avatar = Validator::avatar($body['avatar'] ?? null);
        $slug = $body['game_slug'] ?? null;
        if (!is_string($slug) || $slug === '') {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige un juego para crear la sala.', ['field' => 'game_slug']);
        }
        $game = $this->gameBySlug($slug);
        if ($game['status'] !== 'available') {
            throw new ApiException(422, 'GAME_UNAVAILABLE', 'Ese juego estará disponible muy pronto.');
        }

        $limit = (int) $this->config->get('rate_limits.create_room_per_hour', 30);
        $this->limiter->assertWithin('create_room', $request->ip, $limit, 3600);

        $this->cleanupExpired();

        $resolved = $this->guests->resolveOrCreate(Validator::token($request->header('x-guest-token')), $nickname, $avatar);
        $guestId = (int) $resolved['guest']['id'];

        $code = Database::transaction($this->pdo, function () use ($game, $guestId, $resolved): string {
            $now = Clock::nowSql();
            $expires = Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS);
            $code = '';
            $inserted = false;
            $insertRoom = $this->pdo->prepare(
                'INSERT INTO rooms (code, game_id, host_guest_id, status, version, created_at, updated_at, expires_at)
                 VALUES (?, ?, ?, \'lobby\', 1, ?, ?, ?)'
            );
            for ($attempt = 0; $attempt < 12; $attempt++) {
                $candidate = $this->randomCode();
                $check = $this->pdo->prepare('SELECT 1 FROM rooms WHERE code = ? LIMIT 1');
                $check->execute([$candidate]);
                if ($check->fetchColumn() !== false) {
                    continue;
                }
                try {
                    $insertRoom->execute([$candidate, (int) $game['id'], $guestId, $now, $now, $expires]);
                    $code = $candidate;
                    $inserted = true;
                    break;
                } catch (PDOException $e) {
                    if ($e->getCode() !== '23000') {
                        throw $e;
                    }
                }
            }
            if (!$inserted) {
                throw new ApiException(500, 'ROOM_CODE_ERROR', 'No se pudo crear la sala. Inténtalo de nuevo.');
            }
            $roomId = (int) $this->pdo->lastInsertId();
            $stmt = $this->pdo->prepare(
                'INSERT INTO room_players (room_id, guest_id, nickname, avatar, role, status, joined_at, last_seen_at)
                 VALUES (?, ?, ?, ?, \'host\', \'active\', ?, ?)'
            );
            $stmt->execute([
                $roomId,
                $guestId,
                (string) $resolved['guest']['nickname'],
                (string) $resolved['guest']['avatar'],
                $now,
                $now,
            ]);
            return $code;
        });

        return [
            'code' => $code,
            'token' => $resolved['token'],
            'snapshot' => $this->snapshotForGuest($code, $guestId),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function preview(string $rawCode): array
    {
        $code = Validator::roomCode($rawCode);
        $stmt = $this->pdo->prepare(
            'SELECT r.*, g.slug AS g_slug, g.name AS g_name, g.description AS g_description,
                    g.category AS g_category, g.min_players AS g_min_players, g.max_players AS g_max_players,
                    g.status AS g_status, g.icon AS g_icon, g.theme AS g_theme, g.sort_order AS g_sort_order,
                    (SELECT COUNT(*) FROM room_players rp WHERE rp.room_id = r.id AND rp.status = \'active\') AS active_count
             FROM rooms r
             JOIN games g ON g.id = r.game_id
             WHERE r.code = ? LIMIT 1'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'ROOM_NOT_FOUND', 'No encontramos una sala con ese código. Revísalo e inténtalo de nuevo.');
        }
        if ($row['status'] === 'closed' || $this->games->isExpired($row)) {
            throw new ApiException(410, 'ROOM_CLOSED', 'Esta sala ya no está disponible.');
        }
        $stmt = $this->pdo->prepare(
            'SELECT nickname, avatar FROM room_players
             WHERE room_id = ? AND role = \'host\' AND status = \'active\' LIMIT 1'
        );
        $stmt->execute([(int) $row['id']]);
        $host = $stmt->fetch() ?: null;

        return [
            'code' => (string) $row['code'],
            'status' => (string) $row['status'],
            'game' => $this->gameFromJoined($row),
            'host' => $host ? ['nickname' => (string) $host['nickname'], 'avatar' => (string) $host['avatar']] : null,
            'players_count' => (int) $row['active_count'],
            'max_players' => (int) $row['g_max_players'],
        ];
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function join(Request $request, string $rawCode, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $nickname = Validator::nickname($body['nickname'] ?? null);
        $avatar = Validator::avatar($body['avatar'] ?? null);

        $limit = (int) $this->config->get('rate_limits.join_per_10_minutes', 120);
        $this->limiter->assertWithin('join_room', $request->ip, $limit, 600);

        $token = Validator::token($request->header('x-guest-token'));

        /** @var array{guestId:int, token:?string} $joined */
        $joined = Database::transaction($this->pdo, function () use ($code, $nickname, $avatar, $token): array {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $game = $this->games->gameById((int) $room['game_id']);
            $roomId = (int) $room['id'];

            $resolved = $this->guests->resolveOrCreate($token, $nickname, $avatar);
            $guestId = (int) $resolved['guest']['id'];

            $stmt = $this->pdo->prepare('SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1 FOR UPDATE');
            $stmt->execute([$roomId, $guestId]);
            $existing = $stmt->fetch();

            if ($existing) {
                if ($existing['status'] === 'kicked') {
                    throw new ApiException(403, 'KICKED', 'El anfitrión te sacó de esta sala.');
                }
                if ($existing['status'] === 'left') {
                    if ($room['status'] !== 'lobby') {
                        throw new ApiException(409, 'ROOM_IN_PROGRESS', 'La partida ya comenzó. Solo pueden volver quienes ya estaban jugando.');
                    }
                    $this->assertNicknameAvailable($roomId, $nickname, (int) $existing['id']);
                    $upd = $this->pdo->prepare(
                        'UPDATE room_players
                         SET nickname = ?, avatar = ?, status = \'active\', joined_at = NOW(), last_seen_at = NOW(), left_at = NULL
                         WHERE id = ?'
                    );
                    $upd->execute([$nickname, $avatar, (int) $existing['id']]);
                    $this->touchRoomLobby($roomId);
                } else {
                    // Ya es miembro activo: reconexión o actualización de perfil.
                    $this->assertNicknameAvailable($roomId, $nickname, (int) $existing['id']);
                    $upd = $this->pdo->prepare(
                        'UPDATE room_players SET nickname = ?, avatar = ?, last_seen_at = NOW() WHERE id = ?'
                    );
                    $upd->execute([$nickname, $avatar, (int) $existing['id']]);
                }
                return ['guestId' => $guestId, 'token' => $resolved['token']];
            }

            if ($room['status'] === 'playing') {
                throw new ApiException(409, 'ROOM_IN_PROGRESS', 'La partida ya comenzó. Solo pueden entrar quienes ya estaban en la sala.');
            }
            if ($room['status'] === 'finished') {
                throw new ApiException(409, 'ROOM_IN_PROGRESS', 'Esta partida ya terminó. Crea una sala nueva o pide que te inviten a la próxima.');
            }

            $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM room_players WHERE room_id = ? AND status = \'active\'');
            $stmt->execute([$roomId]);
            $activeCount = (int) $stmt->fetchColumn();
            $max = (int) $game['max_players'];
            if ($activeCount >= $max) {
                throw new ApiException(409, 'ROOM_FULL', 'La sala está completa (máximo ' . $max . ' jugadores).');
            }
            $this->assertNicknameAvailable($roomId, $nickname, null);

            $stmt = $this->pdo->prepare(
                'INSERT INTO room_players (room_id, guest_id, nickname, avatar, role, status, joined_at, last_seen_at)
                 VALUES (?, ?, ?, ?, \'player\', \'active\', NOW(), NOW())'
            );
            $stmt->execute([$roomId, $guestId, $nickname, $avatar]);
            $this->touchRoomLobby($roomId);
            return ['guestId' => $guestId, 'token' => $resolved['token']];
        });

        return [
            'code' => $code,
            'token' => $joined['token'],
            'snapshot' => $this->snapshotForGuest($code, $joined['guestId']),
        ];
    }

    public function stateForGuest(string $rawCode, int $guestId, ?int $afterReactionId): array
    {
        $code = Validator::roomCode($rawCode);
        $this->games->advanceTimersIfNeeded($code);
        return $this->snapshotForGuest($code, $guestId, $afterReactionId);
    }

    public function advanceTimersBeforeAction(string $rawCode): void
    {
        $code = Validator::roomCode($rawCode);
        $this->games->advanceTimersIfNeeded($code);
    }

    /**
     * @param array<string, mixed> $body
     */
    public function gameAction(string $rawCode, int $guestId, array $body): void
    {
        $code = Validator::roomCode($rawCode);
        $this->games->handleAction($code, $guestId, $body);
    }

    /**
     * @return array<string, mixed>
     */
    public function snapshot(string $rawCode, int $guestId): array
    {
        return $this->snapshotForGuest($rawCode, $guestId, 0);
    }

    /**
     * @return array<string, mixed>
     */
    public function snapshotForGuest(string $rawCode, int $guestId, ?int $afterReactionId = null): array
    {
        $code = Validator::roomCode($rawCode);
        $stmt = $this->pdo->prepare(
            'SELECT r.*, g.slug AS g_slug, g.name AS g_name, g.description AS g_description,
                    g.category AS g_category, g.min_players AS g_min_players, g.max_players AS g_max_players,
                    g.status AS g_status, g.icon AS g_icon, g.theme AS g_theme, g.sort_order AS g_sort_order
             FROM rooms r
             JOIN games g ON g.id = r.game_id
             WHERE r.code = ? LIMIT 1'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'ROOM_NOT_FOUND', 'No encontramos esa sala. Revisa el código o el enlace.');
        }
        if ($row['status'] === 'closed' || $this->games->isExpired($row)) {
            throw new ApiException(410, 'ROOM_CLOSED', 'Esta sala ya no está disponible.');
        }
        $roomId = (int) $row['id'];

        $stmt = $this->pdo->prepare('SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1');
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
        $selfId = (int) $membership['id'];

        // Presencia: como máximo una escritura cada 7 segundos por jugador.
        $stmt = $this->pdo->prepare(
            'UPDATE room_players SET last_seen_at = NOW()
             WHERE id = ? AND last_seen_at < DATE_SUB(NOW(), INTERVAL 7 SECOND)'
        );
        $stmt->execute([$selfId]);

        $stmt = $this->pdo->prepare(
            'SELECT id, nickname, avatar, role, joined_at,
                    (TIMESTAMPDIFF(SECOND, last_seen_at, NOW()) <= ?) AS is_online
             FROM room_players
             WHERE room_id = ? AND status = \'active\'
             ORDER BY id ASC'
        );
        $stmt->execute([Constants::PRESENCE_ONLINE_SECONDS, $roomId]);
        /** @var list<array<string, mixed>> $playerRows */
        $playerRows = $stmt->fetchAll();

        $players = [];
        $hostPlayerId = 0;
        foreach ($playerRows as $player) {
            $isHost = $player['role'] === 'host';
            if ($isHost) {
                $hostPlayerId = (int) $player['id'];
            }
            $players[] = [
                'id' => (int) $player['id'],
                'nickname' => (string) $player['nickname'],
                'avatar' => (string) $player['avatar'],
                'role' => (string) $player['role'],
                'is_host' => $isHost,
                'is_you' => (int) $player['id'] === $selfId,
                'online' => (bool) $player['is_online'],
                'joined_at' => Dates::iso((string) $player['joined_at']),
            ];
        }
        if ($hostPlayerId === 0) {
            // El anfitrión siempre está activo mientras la sala existe; si no, la sala está inconsistente.
            throw new ApiException(410, 'ROOM_CLOSED', 'Esta sala ya no está disponible.');
        }

        $game = $this->gameFromJoined($row);
        $viewerIsHost = $membership['role'] === 'host';
        $snapshotSession = null;
        $results = null;

        if ($row['status'] !== 'lobby') {
            $sessionRow = $this->games->latestSessionRow($roomId);
            if ($sessionRow && in_array($sessionRow['status'], ['active', 'finished'], true)) {
                $engine = $this->games->engine($game['slug']);
                $rawState = $this->games->decodeState((string) $sessionRow['state']);
                $publicState = $engine->sanitizeState($rawState, $selfId);
                $snapshotSession = [
                    'round_number' => (int) $sessionRow['round_number'],
                    'version' => (int) $sessionRow['version'],
                    'status' => (string) $sessionRow['status'],
                    'state' => $publicState,
                    'started_at' => Dates::iso((string) $sessionRow['started_at']),
                    'finished_at' => Dates::iso($sessionRow['finished_at'] !== null ? (string) $sessionRow['finished_at'] : null),
                ];
                if ($sessionRow['status'] === 'finished') {
                    $stmt = $this->pdo->prepare(
                        'SELECT * FROM game_results WHERE session_id = ? ORDER BY position ASC, score DESC, id ASC'
                    );
                    $stmt->execute([(int) $sessionRow['id']]);
                    $results = [];
                    foreach ($stmt->fetchAll() as $resultRow) {
                        $details = json_decode((string) ($resultRow['details'] ?? '[]'), true);
                        $results[] = [
                            'player_id' => $resultRow['room_player_id'] !== null ? (int) $resultRow['room_player_id'] : 0,
                            'nickname' => (string) $resultRow['nickname'],
                            'avatar' => (string) $resultRow['avatar'],
                            'score' => (int) $resultRow['score'],
                            'position' => (int) $resultRow['position'],
                            'outcome' => (string) $resultRow['outcome'],
                            'is_you' => $resultRow['room_player_id'] !== null && (int) $resultRow['room_player_id'] === $selfId,
                            'details' => is_array($details) ? $details : [],
                        ];
                    }
                }
            }
        }

        $customQuestions = [];
        if ($game['slug'] === 'trivia-familiar') {
            $stmt = $this->pdo->prepare(
                'SELECT q.*, p.nickname AS creator_nickname
                 FROM room_questions q
                 JOIN room_players p ON p.id = q.created_by_player_id
                 WHERE q.room_id = ? ORDER BY q.id ASC'
            );
            $stmt->execute([$roomId]);
            foreach ($stmt->fetchAll() as $q) {
                $options = json_decode((string) $q['options'], true);
                $item = [
                    'id' => (int) $q['id'],
                    'prompt' => (string) $q['prompt'],
                    'options' => is_array($options) ? array_values($options) : [],
                    'created_by_player_id' => (int) $q['created_by_player_id'],
                    'created_by_nickname' => (string) $q['creator_nickname'],
                    'created_at' => Dates::iso((string) $q['created_at']),
                ];
                if ($viewerIsHost) {
                    $item['correct_index'] = (int) $q['correct_index'];
                }
                $customQuestions[] = $item;
            }
        }

        $stmt = $this->pdo->prepare('SELECT COALESCE(MAX(id), 0) FROM room_reactions WHERE room_id = ?');
        $stmt->execute([$roomId]);
        $lastReactionId = (int) $stmt->fetchColumn();

        $reactions = [];
        if ($afterReactionId !== null && $afterReactionId < $lastReactionId) {
            $stmt = $this->pdo->prepare(
                'SELECT rr.id, rr.room_player_id, rr.kind, rr.content, rr.created_at, p.nickname, p.avatar
                 FROM room_reactions rr
                 JOIN room_players p ON p.id = rr.room_player_id
                 WHERE rr.room_id = ? AND rr.id > ?
                 ORDER BY rr.id ASC LIMIT 30'
            );
            $stmt->execute([$roomId, $afterReactionId]);
            foreach ($stmt->fetchAll() as $reaction) {
                $reactions[] = [
                    'id' => (int) $reaction['id'],
                    'player_id' => (int) $reaction['room_player_id'],
                    'nickname' => (string) $reaction['nickname'],
                    'avatar' => (string) $reaction['avatar'],
                    'kind' => (string) $reaction['kind'],
                    'content' => (string) $reaction['content'],
                    'created_at' => Dates::iso((string) $reaction['created_at']),
                ];
            }
        }

        return [
            'server_time' => Clock::nowMs(),
            'room' => [
                'code' => (string) $row['code'],
                'status' => (string) $row['status'],
                'game' => $game,
                'host_player_id' => $hostPlayerId,
                'created_at' => Dates::iso((string) $row['created_at']),
            ],
            'players' => $players,
            'viewer' => [
                'player_id' => $selfId,
                'is_host' => $viewerIsHost,
            ],
            'session' => $snapshotSession,
            'results' => $results,
            'custom_questions' => $customQuestions,
            'last_reaction_id' => $lastReactionId,
            'reactions' => $reactions,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function kick(string $rawCode, int $guestId, mixed $targetPlayerId): array
    {
        $code = Validator::roomCode($rawCode);
        $targetId = Validator::integer($targetPlayerId, 'player_id', 1, PHP_INT_MAX);

        Database::transaction($this->pdo, function () use ($code, $guestId, $targetId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede expulsar jugadores.');
            }
            if ($room['status'] !== 'lobby' && $room['status'] !== 'finished') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Solo puedes expulsar jugadores en la sala de espera.');
            }
            if ($targetId === (int) $host['id']) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'No puedes expulsarte a ti mismo.');
            }
            $stmt = $this->pdo->prepare(
                'SELECT * FROM room_players WHERE id = ? AND room_id = ? AND status = \'active\' LIMIT 1 FOR UPDATE'
            );
            $stmt->execute([$targetId, (int) $room['id']]);
            $target = $stmt->fetch();
            if (!$target) {
                throw new ApiException(404, 'PLAYER_NOT_FOUND', 'Ese jugador ya no está en la sala.');
            }
            $stmt = $this->pdo->prepare(
                'UPDATE room_players SET status = \'kicked\', left_at = NOW() WHERE id = ?'
            );
            $stmt->execute([$targetId]);
            $this->touchRoom((int) $room['id'], Constants::LOBBY_TTL_SECONDS);
        });

        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * @return array<string, mixed>
     */
    public function start(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede iniciar la partida.');
            }
            if ($room['status'] !== 'lobby') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La partida ya comenzó.');
            }
            $game = $this->games->gameById((int) $room['game_id']);
            $players = $this->games->activePlayers((int) $room['id']);
            $questions = $game['slug'] === 'trivia-familiar' ? $this->customQuestionRows((int) $room['id']) : [];
            $this->games->createSession($room, $game, $players, $questions);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms SET status = \'playing\', version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * @return array<string, mixed>
     */
    public function rematch(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede iniciar la revancha.');
            }
            if ($room['status'] !== 'finished') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La partida todavía no ha terminado.');
            }
            $game = $this->games->gameById((int) $room['game_id']);
            $players = $this->games->activePlayers((int) $room['id']);
            $questions = $game['slug'] === 'trivia-familiar' ? $this->customQuestionRows((int) $room['id']) : [];
            $this->games->createSession($room, $game, $players, $questions);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms SET status = \'playing\', version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::GAME_TTL_SECONDS), (int) $room['id']]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Reinicia la partida en curso con los mismos jugadores (crea una sesión nueva).
     *
     * @return array<string, mixed>
     */
    public function restart(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede reiniciar la partida.');
            }
            if ($room['status'] !== 'playing') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'No hay una partida en curso para reiniciar.');
            }
            $roomId = (int) $room['id'];
            $game = $this->games->gameById((int) $room['game_id']);
            $players = $this->games->activePlayers($roomId);
            $questions = $game['slug'] === 'trivia-familiar' ? $this->customQuestionRows($roomId) : [];
            $stmt = $this->pdo->prepare(
                'UPDATE game_sessions SET status = \'cancelled\', updated_at = NOW() WHERE room_id = ? AND status = \'active\''
            );
            $stmt->execute([$roomId]);
            $this->games->createSession($room, $game, $players, $questions);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms SET version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::GAME_TTL_SECONDS), $roomId]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * @return array<string, mixed>
     */
    public function backToLobby(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede volver a la sala de espera.');
            }
            if ($room['status'] !== 'playing' && $room['status'] !== 'finished') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La sala ya está en la sala de espera.');
            }
            $roomId = (int) $room['id'];
            $stmt = $this->pdo->prepare(
                'UPDATE game_sessions SET status = \'cancelled\', updated_at = NOW() WHERE room_id = ? AND status = \'active\''
            );
            $stmt->execute([$roomId]);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms SET status = \'lobby\', version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS), $roomId]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * @return array<string, mixed>
     */
    public function close(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId): void {
            $room = $this->games->lockRoom($code);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede cerrar la sala.');
            }
            if ($room['status'] === 'closed') {
                return;
            }
            $this->closeRoomLocked($room);
        });
        return ['closed' => true];
    }

    /**
     * Sale de la sala. Si es el anfitrión, la sala se cierra para todos.
     *
     * @return array{left: bool, closed: bool}
     */
    public function leave(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        /** @var array{left: bool, closed: bool} $result */
        $result = Database::transaction($this->pdo, function () use ($code, $guestId): array {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $roomId = (int) $room['id'];
            $stmt = $this->pdo->prepare('SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1 FOR UPDATE');
            $stmt->execute([$roomId, $guestId]);
            $membership = $stmt->fetch();
            if (!$membership || $membership['status'] !== 'active') {
                throw new ApiException(403, 'NOT_IN_ROOM', 'Ya no estás en esta sala.');
            }
            if ($membership['role'] === 'host') {
                $this->closeRoomLocked($room);
                return ['left' => true, 'closed' => true];
            }

            $playerId = (int) $membership['id'];
            $stmt = $this->pdo->prepare(
                'UPDATE room_players SET status = \'left\', left_at = NOW() WHERE id = ?'
            );
            $stmt->execute([$playerId]);
            $activeAfter = $this->games->activePlayers($roomId);

            if ($room['status'] === 'playing') {
                $session = $this->games->activeSessionRow($roomId, true);
                if ($session !== null) {
                    $game = $this->games->gameById((int) $room['game_id']);
                    $engine = $this->games->engine((string) $game['slug']);
                    $state = $this->games->decodeState((string) $session['state']);
                    $newState = $engine->onPlayerLeave($state, $playerId, Clock::nowMs());
                    $this->games->insertMove(
                        (int) $session['id'],
                        null,
                        'player_left',
                        ['player_id' => $playerId],
                        'sys_' . bin2hex(random_bytes(8))
                    );
                    $this->games->persistState($session, $newState, $engine, $activeAfter, $roomId);
                    if (!$engine->isFinished($newState)) {
                        $stmt = $this->pdo->prepare(
                            'UPDATE rooms SET version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
                        );
                        $stmt->execute([Clock::sqlAfter(Constants::GAME_TTL_SECONDS), $roomId]);
                    }
                }
            } else {
                $ttl = $room['status'] === 'finished' ? Constants::GAME_TTL_SECONDS : Constants::LOBBY_TTL_SECONDS;
                $this->touchRoom($roomId, $ttl);
            }
            return ['left' => true, 'closed' => false];
        });
        return $result;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed> snapshot actualizado
     */
    public function addQuestion(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $prompt = Validator::cleanText($body['prompt'] ?? null, 'prompt', 'La pregunta', 5, 160);
        $rawOptions = $body['options'] ?? null;
        if (!is_array($rawOptions) || count($rawOptions) < 2 || count($rawOptions) > 4) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Agrega entre 2 y 4 opciones de respuesta.', ['field' => 'options']);
        }
        $options = [];
        $seen = [];
        foreach (array_values($rawOptions) as $index => $rawOption) {
            $option = Validator::cleanText($rawOption, 'options.' . $index, 'Cada opción', 1, 60);
            $normalized = mb_strtolower($option, 'UTF-8');
            if (isset($seen[$normalized])) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Las opciones de respuesta deben ser distintas.', ['field' => 'options']);
            }
            $seen[$normalized] = true;
            $options[] = $option;
        }
        $correct = Validator::integer($body['correct_index'] ?? null, 'correct_index', 0, count($options) - 1);

        Database::transaction($this->pdo, function () use ($code, $guestId, $prompt, $options, $correct): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede agregar preguntas personalizadas.');
            }
            if ($room['status'] !== 'lobby') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Las preguntas solo se pueden agregar en la sala de espera.');
            }
            $game = $this->games->gameById((int) $room['game_id']);
            if ($game['slug'] !== 'trivia-familiar') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Solo la trivia familiar admite preguntas personalizadas.');
            }
            $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM room_questions WHERE room_id = ?');
            $stmt->execute([(int) $room['id']]);
            if ((int) $stmt->fetchColumn() >= TriviaEngine::MAX_CUSTOM_QUESTIONS) {
                throw new ApiException(409, 'QUESTION_LIMIT', 'Puedes agregar hasta ' . TriviaEngine::MAX_CUSTOM_QUESTIONS . ' preguntas personalizadas.');
            }
            $stmt = $this->pdo->prepare(
                'INSERT INTO room_questions (room_id, created_by_player_id, prompt, options, correct_index, created_at)
                 VALUES (?, ?, ?, ?, ?, NOW())'
            );
            $stmt->execute([
                (int) $room['id'],
                (int) $host['id'],
                $prompt,
                json_encode($options, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                $correct,
            ]);
            $this->touchRoom((int) $room['id'], Constants::LOBBY_TTL_SECONDS);
        });

        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * @return array<string, mixed>
     */
    public function deleteQuestion(string $rawCode, int $guestId, int $questionId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId, $questionId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede eliminar preguntas personalizadas.');
            }
            if ($room['status'] !== 'lobby') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Las preguntas solo se pueden editar en la sala de espera.');
            }
            $stmt = $this->pdo->prepare('DELETE FROM room_questions WHERE id = ? AND room_id = ?');
            $stmt->execute([$questionId, (int) $room['id']]);
            if ($stmt->rowCount() === 0) {
                throw new ApiException(404, 'QUESTION_NOT_FOUND', 'Esa pregunta ya no existe.');
            }
            $this->touchRoom((int) $room['id'], Constants::LOBBY_TTL_SECONDS);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function addReaction(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $kind = $body['kind'] ?? null;
        if ($kind === 'emoji') {
            $content = Validator::reactionEmoji($body['content'] ?? null);
        } elseif ($kind === 'quick') {
            $content = Validator::reactionPhrase($body['content'] ?? null);
        } else {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Tipo de reacción inválido.');
        }

        $stmt = $this->pdo->prepare('SELECT * FROM rooms WHERE code = ? LIMIT 1');
        $stmt->execute([$code]);
        $room = $stmt->fetch();
        if (!$room) {
            throw new ApiException(404, 'ROOM_NOT_FOUND', 'No encontramos esa sala.');
        }
        $this->games->assertRoomOpen($room);
        $membership = $this->games->requireActiveMembership((int) $room['id'], $guestId);

        $stmt = $this->pdo->prepare(
            'SELECT id FROM room_reactions
             WHERE room_player_id = ? AND created_at > DATE_SUB(NOW(3), INTERVAL 700000 MICROSECOND)
             LIMIT 1'
        );
        $stmt->execute([(int) $membership['id']]);
        if ($stmt->fetchColumn() !== false) {
            throw new ApiException(429, 'SLOW_DOWN', 'Espera un momento antes de enviar otra reacción.');
        }

        $stmt = $this->pdo->prepare(
            'INSERT INTO room_reactions (room_id, room_player_id, kind, content, created_at)
             VALUES (?, ?, ?, ?, NOW(3))'
        );
        $stmt->execute([(int) $room['id'], (int) $membership['id'], $kind, $content]);
        $id = (int) $this->pdo->lastInsertId();
        $stmt = $this->pdo->prepare('SELECT created_at FROM room_reactions WHERE id = ?');
        $stmt->execute([$id]);
        $createdAt = (string) $stmt->fetchColumn();

        return [
            'reaction' => [
                'id' => $id,
                'player_id' => (int) $membership['id'],
                'nickname' => (string) $membership['nickname'],
                'avatar' => (string) $membership['avatar'],
                'kind' => $kind,
                'content' => $content,
                'created_at' => Dates::iso($createdAt),
            ],
            'last_reaction_id' => $id,
        ];
    }

    public function cleanupExpired(): void
    {
        try {
            $this->pdo->exec('DELETE FROM rooms WHERE expires_at < NOW() LIMIT 100');
            $this->pdo->exec(
                'DELETE FROM guest_players
                 WHERE created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)
                   AND NOT EXISTS (SELECT 1 FROM room_players rp WHERE rp.guest_id = guest_players.id)
                   AND NOT EXISTS (SELECT 1 FROM rooms r WHERE r.host_guest_id = guest_players.id)'
            );
            $this->limiter->cleanup();
        } catch (\Throwable $e) {
            // La limpieza oportunista nunca debe impedir crear una sala.
            error_log('GameHub cleanup warning: ' . $e->getMessage());
        }
    }

    /**
     * @param array<string, mixed> $room
     */
    private function closeRoomLocked(array $room): void
    {
        $roomId = (int) $room['id'];
        $stmt = $this->pdo->prepare(
            'UPDATE game_sessions SET status = \'cancelled\', updated_at = NOW() WHERE room_id = ? AND status = \'active\''
        );
        $stmt->execute([$roomId]);
        $stmt = $this->pdo->prepare(
            'UPDATE rooms SET status = \'closed\', closed_at = NOW(), version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
        );
        $stmt->execute([Clock::sqlAfter(Constants::CLOSED_TTL_SECONDS), $roomId]);
    }

    private function touchRoom(int $roomId, int $ttlSeconds): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE rooms SET version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
        );
        $stmt->execute([Clock::sqlAfter($ttlSeconds), $roomId]);
    }

    private function touchRoomLobby(int $roomId): void
    {
        $this->touchRoom($roomId, Constants::LOBBY_TTL_SECONDS);
    }

    private function assertNicknameAvailable(int $roomId, string $nickname, ?int $exceptPlayerId): void
    {
        $sql = 'SELECT id FROM room_players WHERE room_id = ? AND status = \'active\' AND nickname = ?';
        $params = [$roomId, $nickname];
        if ($exceptPlayerId !== null) {
            $sql .= ' AND id <> ?';
            $params[] = $exceptPlayerId;
        }
        $sql .= ' LIMIT 1';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        if ($stmt->fetchColumn() !== false) {
            throw new ApiException(409, 'NICKNAME_TAKEN', 'Ese apodo ya está en uso en esta sala. Prueba con otro.');
        }
    }

    private function randomCode(): string
    {
        $alphabet = Constants::ROOM_CODE_ALPHABET;
        $max = strlen($alphabet) - 1;
        $code = '';
        for ($i = 0; $i < Constants::ROOM_CODE_LENGTH; $i++) {
            $code .= $alphabet[random_int(0, $max)];
        }
        return $code;
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function customQuestionRows(int $roomId): array
    {
        $stmt = $this->pdo->prepare('SELECT prompt, options, correct_index FROM room_questions WHERE room_id = ? ORDER BY id ASC');
        $stmt->execute([$roomId]);
        /** @var list<array<string, mixed>> $rows */
        $rows = $stmt->fetchAll();
        return $rows;
    }

    /**
     * @return array<string, mixed>
     */
    private function gameBySlug(string $slug): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM games WHERE slug = ? LIMIT 1');
        $stmt->execute([$slug]);
        $game = $stmt->fetch();
        if (!$game) {
            throw new ApiException(422, 'GAME_NOT_FOUND', 'Ese juego no existe.');
        }
        return $game;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function serializeGame(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'slug' => (string) $row['slug'],
            'name' => (string) $row['name'],
            'description' => (string) $row['description'],
            'category' => (string) $row['category'],
            'min_players' => (int) $row['min_players'],
            'max_players' => (int) $row['max_players'],
            'status' => (string) $row['status'],
            'icon' => (string) $row['icon'],
            'theme' => (string) $row['theme'],
            'sort_order' => (int) $row['sort_order'],
        ];
    }

    /**
     * @param array<string, mixed> $row fila de rooms con columnas g_* de games
     * @return array<string, mixed>
     */
    private function gameFromJoined(array $row): array
    {
        return [
            'id' => (int) $row['game_id'],
            'slug' => (string) $row['g_slug'],
            'name' => (string) $row['g_name'],
            'description' => (string) $row['g_description'],
            'category' => (string) $row['g_category'],
            'min_players' => (int) $row['g_min_players'],
            'max_players' => (int) $row['g_max_players'],
            'status' => (string) $row['g_status'],
            'icon' => (string) $row['g_icon'],
            'theme' => (string) $row['g_theme'],
            'sort_order' => (int) $row['g_sort_order'],
        ];
    }
}

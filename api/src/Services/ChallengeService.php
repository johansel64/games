<?php

declare(strict_types=1);

namespace GameHub\Services;

use GameHub\ApiException;
use GameHub\Clock;
use GameHub\Config;
use GameHub\Database;
use GameHub\Http\Request;
use GameHub\Support\Constants;
use GameHub\Support\Dates;
use GameHub\Support\RateLimiter;
use GameHub\Support\Validator;
use PDO;
use PDOException;

/**
 * Retos asíncronos para juegos instantáneos.
 *
 * Reutiliza rooms (mode = 'challenge'), room_players, game_sessions y game_results:
 * cada reto tiene una sesión compartida y cada participante guarda su mejor marca.
 * No requiere WebSockets ni tablas nuevas.
 */
final class ChallengeService
{
    private const MAX_PLAYERS = 8;
    private const MAX_SCORE = 10000000;
    private const MAX_DETAILS = 6;

    public function __construct(
        private readonly PDO $pdo,
        private readonly Config $config,
        private readonly GuestService $guests,
        private readonly GameService $games,
        private readonly RateLimiter $limiter,
    ) {
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function create(Request $request, array $body): array
    {
        $nickname = Validator::nickname($body['nickname'] ?? null);
        $avatar = Validator::avatar($body['avatar'] ?? null);
        $slug = $body['game_slug'] ?? null;
        if (!is_string($slug) || $slug === '') {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige un juego para crear el reto.', ['field' => 'game_slug']);
        }
        $game = $this->gameBySlug($slug);
        if ($game['status'] !== 'available') {
            throw new ApiException(422, 'GAME_UNAVAILABLE', 'Ese juego estará disponible muy pronto.');
        }
        if ($this->games->supportsRooms((string) $game['slug'])) {
            throw new ApiException(
                422,
                'GAME_NOT_INSTANT',
                'Ese juego se juega en una sala. Crea una sala normal para jugar con tu familia.'
            );
        }

        $limit = (int) $this->config->get('rate_limits.create_room_per_hour', 30);
        $this->limiter->assertWithin('create_challenge', $request->ip, $limit, 3600);
        $this->cleanupExpired();

        $resolved = $this->guests->resolveOrCreate(
            Validator::token($request->header('x-guest-token')),
            $nickname,
            $avatar
        );
        $guestId = (int) $resolved['guest']['id'];

        $code = Database::transaction($this->pdo, function () use ($game, $guestId, $resolved): string {
            $now = Clock::nowSql();
            $expires = Clock::sqlAfter(Constants::CHALLENGE_TTL_SECONDS);
            $settings = $this->encodeJson(['challenge' => true]);
            $code = '';
            $inserted = false;
            $insertRoom = $this->pdo->prepare(
                'INSERT INTO rooms (code, game_id, host_guest_id, status, mode, settings, version, created_at, updated_at, expires_at)
                 VALUES (?, ?, ?, \'playing\', \'challenge\', ?, 1, ?, ?, ?)'
            );
            $check = $this->pdo->prepare('SELECT 1 FROM rooms WHERE code = ? LIMIT 1');
            for ($attempt = 0; $attempt < 12; $attempt++) {
                $candidate = $this->randomCode();
                $check->execute([$candidate]);
                if ($check->fetchColumn() !== false) {
                    continue;
                }
                try {
                    $insertRoom->execute([$candidate, (int) $game['id'], $guestId, $settings, $now, $now, $expires]);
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
                throw new ApiException(500, 'CHALLENGE_CODE_ERROR', 'No se pudo crear el reto. Inténtalo de nuevo.');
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
            $state = $this->encodeJson(['kind' => 'instant_challenge', 'game_slug' => (string) $game['slug']]);
            $stmt = $this->pdo->prepare(
                'INSERT INTO game_sessions (room_id, game_id, round_number, status, state, version, started_at, updated_at)
                 VALUES (?, ?, 1, \'active\', ?, 1, ?, ?)'
            );
            $stmt->execute([$roomId, (int) $game['id'], $state, $now, $now]);
            return $code;
        });

        return [
            'code' => $code,
            'token' => $resolved['token'],
            'snapshot' => $this->snapshot($code, $guestId),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function publicSnapshot(string $rawCode, ?string $rawToken): array
    {
        $guest = $this->guests->findByToken($rawToken);
        return $this->snapshot($rawCode, $guest !== null ? (int) $guest['id'] : null);
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function join(Request $request, string $rawCode, array $body): array
    {
        $code = $this->normalizeCode($rawCode);
        $nickname = Validator::nickname($body['nickname'] ?? null);
        $avatar = Validator::avatar($body['avatar'] ?? null);

        $limit = (int) $this->config->get('rate_limits.join_per_10_minutes', 120);
        $this->limiter->assertWithin('join_challenge', $request->ip, $limit, 600);
        $token = Validator::token($request->header('x-guest-token'));

        /** @var array{guestId:int, token:?string} $joined */
        $joined = Database::transaction($this->pdo, function () use ($code, $nickname, $avatar, $token): array {
            $room = $this->lockRoom($code);
            $this->assertOpen($room);
            $roomId = (int) $room['id'];

            $resolved = $this->guests->resolveOrCreate($token, $nickname, $avatar);
            $guestId = (int) $resolved['guest']['id'];

            $stmt = $this->pdo->prepare('SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1 FOR UPDATE');
            $stmt->execute([$roomId, $guestId]);
            $existing = $stmt->fetch();

            if ($existing) {
                if ($existing['status'] === 'kicked') {
                    throw new ApiException(403, 'KICKED', 'El anfitrión te sacó de este reto.');
                }
                $this->assertNicknameAvailable($roomId, $nickname, (int) $existing['id']);
                if ($existing['status'] !== 'active') {
                    $stmt = $this->pdo->prepare(
                        'UPDATE room_players
                         SET nickname = ?, avatar = ?, status = \'active\', joined_at = NOW(), last_seen_at = NOW(), left_at = NULL
                         WHERE id = ?'
                    );
                    $stmt->execute([$nickname, $avatar, (int) $existing['id']]);
                } else {
                    $stmt = $this->pdo->prepare(
                        'UPDATE room_players SET nickname = ?, avatar = ?, last_seen_at = NOW() WHERE id = ?'
                    );
                    $stmt->execute([$nickname, $avatar, (int) $existing['id']]);
                }
                $this->touchRoom($roomId);
                return ['guestId' => $guestId, 'token' => $resolved['token']];
            }

            $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM room_players WHERE room_id = ? AND status = \'active\'');
            $stmt->execute([$roomId]);
            if ((int) $stmt->fetchColumn() >= self::MAX_PLAYERS) {
                throw new ApiException(
                    409,
                    'CHALLENGE_FULL',
                    sprintf('Este reto ya tiene el máximo de %d participantes.', self::MAX_PLAYERS)
                );
            }
            $this->assertNicknameAvailable($roomId, $nickname, null);
            $now = Clock::nowSql();
            $stmt = $this->pdo->prepare(
                'INSERT INTO room_players (room_id, guest_id, nickname, avatar, role, status, joined_at, last_seen_at)
                 VALUES (?, ?, ?, ?, \'player\', \'active\', ?, ?)'
            );
            $stmt->execute([$roomId, $guestId, $nickname, $avatar, $now, $now]);
            $this->touchRoom($roomId);
            return ['guestId' => $guestId, 'token' => $resolved['token']];
        });

        return [
            'code' => $code,
            'token' => $joined['token'],
            'snapshot' => $this->snapshot($code, $joined['guestId']),
        ];
    }

    /**
     * Guarda la mejor marca del participante en el reto.
     *
     * @param array<string, mixed> $body
     * @return array{improved:bool, snapshot:array<string, mixed>}
     */
    public function submitScore(string $rawCode, int $guestId, array $body): array
    {
        $code = $this->normalizeCode($rawCode);
        $score = Validator::integer($body['score'] ?? null, 'score', 0, self::MAX_SCORE);
        $details = $this->sanitizeDetails($body['details'] ?? null);
        $detailsJson = $details === [] ? null : $this->encodeJson($details);

        /** @var array{0:bool, 1:array<string, mixed>} $result */
        $result = Database::transaction($this->pdo, function () use ($code, $guestId, $score, $detailsJson): array {
            $room = $this->lockRoom($code);
            $this->assertOpen($room);
            $roomId = (int) $room['id'];

            $stmt = $this->pdo->prepare('SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1 FOR UPDATE');
            $stmt->execute([$roomId, $guestId]);
            $player = $stmt->fetch();
            if (!$player || $player['status'] !== 'active') {
                throw new ApiException(403, 'NOT_IN_CHALLENGE', 'Únete al reto con tu apodo para enviar tu marca.');
            }
            $playerId = (int) $player['id'];

            $session = $this->lockSession($roomId, (int) $room['game_id']);
            $sessionId = (int) $session['id'];

            $stmt = $this->pdo->prepare(
                'SELECT * FROM game_results WHERE session_id = ? AND room_player_id = ? LIMIT 1 FOR UPDATE'
            );
            $stmt->execute([$sessionId, $playerId]);
            $existing = $stmt->fetch();
            $improved = false;
            $now = Clock::nowSql();
            $outcome = $score > 0 ? 'win' : 'draw';

            if ($existing) {
                $previous = (int) $existing['score'];
                if ($score > $previous) {
                    $stmt = $this->pdo->prepare(
                        'UPDATE game_results
                         SET nickname = ?, avatar = ?, score = ?, outcome = ?, details = ?, created_at = ?
                         WHERE id = ?'
                    );
                    $stmt->execute([
                        (string) $player['nickname'],
                        (string) $player['avatar'],
                        $score,
                        $outcome,
                        $detailsJson,
                        $now,
                        (int) $existing['id'],
                    ]);
                    $improved = true;
                } else {
                    $stmt = $this->pdo->prepare('UPDATE game_results SET nickname = ?, avatar = ? WHERE id = ?');
                    $stmt->execute([(string) $player['nickname'], (string) $player['avatar'], (int) $existing['id']]);
                }
            } else {
                $stmt = $this->pdo->prepare(
                    'INSERT INTO game_results
                       (session_id, room_id, room_player_id, guest_id, nickname, avatar, score, position, outcome, details, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)'
                );
                $stmt->execute([
                    $sessionId,
                    $roomId,
                    $playerId,
                    $guestId,
                    (string) $player['nickname'],
                    (string) $player['avatar'],
                    $score,
                    $outcome,
                    $detailsJson,
                    $now,
                ]);
                $improved = true;
            }

            $this->updatePositions($sessionId);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms SET version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::CHALLENGE_TTL_SECONDS), $roomId]);

            return [$improved, $this->snapshot($code, $guestId)];
        });

        return ['improved' => $result[0], 'snapshot' => $result[1]];
    }

    /**
     * @return array{closed:bool}
     */
    public function close(string $rawCode, int $guestId): array
    {
        $code = $this->normalizeCode($rawCode);
        return Database::transaction($this->pdo, function () use ($code, $guestId): array {
            $room = $this->lockRoom($code);
            if ($this->isExpired($room)) {
                throw new ApiException(410, 'CHALLENGE_CLOSED', 'Este reto ya terminó o expiró.');
            }
            $roomId = (int) $room['id'];
            $stmt = $this->pdo->prepare('SELECT * FROM room_players WHERE room_id = ? AND guest_id = ? LIMIT 1');
            $stmt->execute([$roomId, $guestId]);
            $player = $stmt->fetch();
            if (!$player || $player['status'] !== 'active') {
                throw new ApiException(403, 'NOT_IN_CHALLENGE', 'No participas en este reto.');
            }
            if ($player['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo quien creó el reto puede cerrarlo.');
            }
            if ($room['status'] !== 'closed') {
                $now = Clock::nowSql();
                $stmt = $this->pdo->prepare(
                    'UPDATE game_sessions SET status = \'finished\', finished_at = ?, updated_at = ?
                     WHERE room_id = ? AND status = \'active\''
                );
                $stmt->execute([$now, $now, $roomId]);
                $stmt = $this->pdo->prepare(
                    'UPDATE rooms SET status = \'closed\', closed_at = ?, expires_at = ?, version = version + 1, updated_at = ?
                     WHERE id = ?'
                );
                $stmt->execute([$now, Clock::sqlAfter(Constants::CLOSED_TTL_SECONDS), $now, $roomId]);
            }
            return ['closed' => true];
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshot(string $rawCode, ?int $guestId): array
    {
        $code = $this->normalizeCode($rawCode);
        $room = $this->roomByCode($code);
        if ($room === null) {
            throw new ApiException(404, 'CHALLENGE_NOT_FOUND', 'No encontramos ese reto. Revisa el código o el enlace.');
        }
        if ($this->isExpired($room)) {
            throw new ApiException(410, 'CHALLENGE_CLOSED', 'Este reto ya terminó o expiró.');
        }
        $roomId = (int) $room['id'];

        $stmt = $this->pdo->prepare(
            'SELECT id, guest_id, nickname, avatar, role
             FROM room_players
             WHERE room_id = ? AND status = \'active\'
             ORDER BY id ASC'
        );
        $stmt->execute([$roomId]);
        /** @var list<array<string, mixed>> $players */
        $players = $stmt->fetchAll();

        $sessionId = null;
        $stmt = $this->pdo->prepare(
            'SELECT id FROM game_sessions WHERE room_id = ? ORDER BY round_number DESC LIMIT 1'
        );
        $stmt->execute([$roomId]);
        $sessionValue = $stmt->fetchColumn();
        if ($sessionValue !== false) {
            $sessionId = (int) $sessionValue;
        }

        $resultsByPlayer = [];
        if ($sessionId !== null) {
            $stmt = $this->pdo->prepare(
                'SELECT room_player_id, score, details, created_at
                 FROM game_results
                 WHERE session_id = ? AND room_player_id IS NOT NULL'
            );
            $stmt->execute([$sessionId]);
            foreach ($stmt->fetchAll() as $row) {
                $resultsByPlayer[(int) $row['room_player_id']] = $row;
            }
        }

        $participants = [];
        $viewer = null;
        $host = null;
        foreach ($players as $player) {
            $playerId = (int) $player['id'];
            $guestPlayerId = (int) $player['guest_id'];
            $isHost = $player['role'] === 'host';
            $result = $resultsByPlayer[$playerId] ?? null;
            $score = $result !== null ? (int) $result['score'] : null;
            $details = null;
            if ($result !== null && is_string($result['details'] ?? null) && $result['details'] !== '') {
                $decoded = json_decode((string) $result['details'], true);
                $details = is_array($decoded) ? $decoded : null;
            }
            $isYou = $guestId !== null && $guestPlayerId === $guestId;
            $participant = [
                'nickname' => (string) $player['nickname'],
                'avatar' => (string) $player['avatar'],
                'is_host' => $isHost,
                'is_you' => $isYou,
                'score' => $score,
                'details' => $details,
                'position' => null,
                'submitted_at' => $result !== null ? Dates::iso((string) $result['created_at']) : null,
            ];
            $participants[] = $participant;
            if ($isHost && $host === null) {
                $host = ['nickname' => (string) $player['nickname'], 'avatar' => (string) $player['avatar']];
            }
            if ($isYou) {
                $viewer = [
                    'player_id' => $playerId,
                    'nickname' => (string) $player['nickname'],
                    'avatar' => (string) $player['avatar'],
                    'is_host' => $isHost,
                    'has_result' => $result !== null,
                ];
            }
        }

        usort($participants, static function (array $a, array $b): int {
            $aHas = $a['score'] !== null;
            $bHas = $b['score'] !== null;
            if ($aHas !== $bHas) {
                return $aHas ? -1 : 1;
            }
            if ($aHas && $bHas) {
                $byScore = (int) $b['score'] <=> (int) $a['score'];
                if ($byScore !== 0) {
                    return $byScore;
                }
                $byTime = strcmp((string) ($a['submitted_at'] ?? ''), (string) ($b['submitted_at'] ?? ''));
                if ($byTime !== 0) {
                    return $byTime;
                }
            }
            return strcmp((string) $a['nickname'], (string) $b['nickname']);
        });

        $rank = 0;
        $position = 0;
        $previousScore = null;
        foreach ($participants as &$participant) {
            if ($participant['score'] !== null) {
                $rank++;
                if ($previousScore === null || $participant['score'] !== $previousScore) {
                    $position = $rank;
                    $previousScore = $participant['score'];
                }
                $participant['position'] = $position;
            }
        }
        unset($participant);

        return [
            'server_time' => Clock::nowMs(),
            'challenge' => [
                'code' => (string) $room['code'],
                'status' => $room['status'] === 'closed' ? 'closed' : 'open',
                'created_at' => Dates::iso((string) $room['created_at']),
                'expires_at' => Dates::iso((string) $room['expires_at']),
                'max_players' => self::MAX_PLAYERS,
                'players_count' => count($participants),
                'game' => $this->gameFromJoined($room),
                'host' => $host,
            ],
            'participants' => $participants,
            'viewer' => $viewer,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function roomByCode(string $code): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT r.*, g.slug AS g_slug, g.name AS g_name, g.description AS g_description,
                    g.category AS g_category, g.min_players AS g_min_players, g.max_players AS g_max_players,
                    g.status AS g_status, g.icon AS g_icon, g.theme AS g_theme, g.sort_order AS g_sort_order
             FROM rooms r
             JOIN games g ON g.id = r.game_id
             WHERE r.code = ? AND r.mode = \'challenge\'
             LIMIT 1'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /**
     * @return array<string, mixed>
     */
    private function lockRoom(string $code): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT r.*, g.slug AS g_slug, g.name AS g_name, g.description AS g_description,
                    g.category AS g_category, g.min_players AS g_min_players, g.max_players AS g_max_players,
                    g.status AS g_status, g.icon AS g_icon, g.theme AS g_theme, g.sort_order AS g_sort_order
             FROM rooms r
             JOIN games g ON g.id = r.game_id
             WHERE r.code = ? AND r.mode = \'challenge\'
             LIMIT 1 FOR UPDATE'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'CHALLENGE_NOT_FOUND', 'No encontramos ese reto. Revisa el código o el enlace.');
        }
        /** @var array<string, mixed> $row */
        return $row;
    }

    /**
     * @param array<string, mixed> $room
     */
    private function assertOpen(array $room): void
    {
        if ($room['status'] === 'closed' || $this->isExpired($room)) {
            throw new ApiException(410, 'CHALLENGE_CLOSED', 'Este reto ya terminó o expiró.');
        }
    }

    /**
     * @param array<string, mixed> $room
     */
    private function isExpired(array $room): bool
    {
        $timestamp = strtotime((string) $room['expires_at'] . ' UTC');
        return $timestamp === false || $timestamp <= time();
    }

    /**
     * @return array<string, mixed>
     */
    private function lockSession(int $roomId, int $gameId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT * FROM game_sessions WHERE room_id = ? ORDER BY round_number DESC LIMIT 1 FOR UPDATE'
        );
        $stmt->execute([$roomId]);
        $session = $stmt->fetch();
        if ($session) {
            /** @var array<string, mixed> $session */
            return $session;
        }
        $stmt = $this->pdo->prepare('SELECT COALESCE(MAX(round_number), 0) FROM game_sessions WHERE room_id = ?');
        $stmt->execute([$roomId]);
        $round = (int) $stmt->fetchColumn() + 1;
        $now = Clock::nowSql();
        $state = $this->encodeJson(['kind' => 'instant_challenge']);
        $stmt = $this->pdo->prepare(
            'INSERT INTO game_sessions (room_id, game_id, round_number, status, state, version, started_at, updated_at)
             VALUES (?, ?, ?, \'active\', ?, 1, ?, ?)'
        );
        $stmt->execute([$roomId, $gameId, $round, $state, $now, $now]);
        return ['id' => (int) $this->pdo->lastInsertId()];
    }

    private function updatePositions(int $sessionId): void
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, score FROM game_results
             WHERE session_id = ?
             ORDER BY score DESC, created_at ASC, id ASC'
        );
        $stmt->execute([$sessionId]);
        $rows = $stmt->fetchAll();
        $update = $this->pdo->prepare('UPDATE game_results SET position = ? WHERE id = ?');
        $position = 0;
        $previousScore = null;
        foreach ($rows as $index => $row) {
            $score = (int) $row['score'];
            if ($previousScore === null || $score !== $previousScore) {
                $position = $index + 1;
                $previousScore = $score;
            }
            $update->execute([$position, (int) $row['id']]);
        }
    }

    private function touchRoom(int $roomId): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE rooms SET version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
        );
        $stmt->execute([Clock::sqlAfter(Constants::CHALLENGE_TTL_SECONDS), $roomId]);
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
            throw new ApiException(409, 'NICKNAME_TAKEN', 'Ese apodo ya está en uso en este reto. Prueba con otro.');
        }
    }

    private function normalizeCode(string $value): string
    {
        $code = strtoupper(trim($value));
        if (!preg_match('/^[A-HJ-NP-Z2-9]{6}$/', $code)) {
            throw new ApiException(404, 'CHALLENGE_NOT_FOUND', 'No encontramos ese reto. Revisa el código o el enlace.');
        }
        return $code;
    }

    /**
     * @return array<string, scalar>
     */
    private function sanitizeDetails(mixed $raw): array
    {
        if (!is_array($raw)) {
            return [];
        }
        $clean = [];
        foreach ($raw as $key => $value) {
            if (count($clean) >= self::MAX_DETAILS) {
                break;
            }
            if (!is_string($key)) {
                continue;
            }
            $label = trim($key);
            if ($label === '' || mb_strlen($label, 'UTF-8') > 24) {
                continue;
            }
            if (is_float($value)) {
                if (!is_finite($value)) {
                    continue;
                }
                $value = round($value, 2);
            } elseif (is_int($value) || is_bool($value)) {
                // Valores escalares simples permitidos.
            } elseif (is_string($value)) {
                $value = trim($value);
                if (mb_strlen($value, 'UTF-8') > 60) {
                    $value = mb_substr($value, 0, 60, 'UTF-8');
                }
            } else {
                continue;
            }
            $clean[$label] = $value;
        }
        return $clean;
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
        /** @var array<string, mixed> $game */
        return $game;
    }

    /**
     * @param array<string, mixed> $row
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
            'supports_bot' => false,
            'play_mode' => $this->games->playMode((string) $row['g_slug']),
        ];
    }

    private function cleanupExpired(): void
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
            error_log('GameHub challenge cleanup warning: ' . $e->getMessage());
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
     * @param array<string, mixed> $value
     */
    private function encodeJson(array $value): string
    {
        return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }
}

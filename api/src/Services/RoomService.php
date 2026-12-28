<?php

declare(strict_types=1);

namespace GameHub\Services;

use GameHub\ApiException;
use GameHub\Clock;
use GameHub\Config;
use GameHub\Database;
use GameHub\Games\BingoEngine;
use GameHub\Games\BotDifficulty;
use GameHub\Games\GameModes;
use GameHub\Games\MinesweeperEngine;
use GameHub\Games\TriviaEngine;
use GameHub\Games\WhoAmIEngine;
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
        if (!$this->games->supportsRooms((string) $game['slug'])) {
            throw new ApiException(422, 'GAME_NOT_ROOM', 'Este juego se juega al instante y no necesita una sala.');
        }
        $wantBot = ($body['bot'] ?? false) === true;
        if (array_key_exists('bot_difficulty', $body) && $body['bot_difficulty'] !== null && !BotDifficulty::isValid($body['bot_difficulty'])) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una dificultad válida para la IA.', ['field' => 'bot_difficulty']);
        }
        $botDifficulty = BotDifficulty::normalize($body['bot_difficulty'] ?? null);
        if ($wantBot && !GameModes::supportsBot((string) $game['slug'])) {
            throw new ApiException(422, 'BOT_NOT_SUPPORTED', 'Este juego todavía no tiene modo contra la IA.');
        }

        $limit = (int) $this->config->get('rate_limits.create_room_per_hour', 30);
        $this->limiter->assertWithin('create_room', $request->ip, $limit, 3600);

        $this->cleanupExpired();

        $resolved = $this->guests->resolveOrCreate(Validator::token($request->header('x-guest-token')), $nickname, $avatar);
        $guestId = (int) $resolved['guest']['id'];

        $code = Database::transaction($this->pdo, function () use ($game, $guestId, $resolved, $wantBot, $botDifficulty): string {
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
            if ($wantBot) {
                $botId = $this->addBotToRoom($roomId);
                $settings = ['bot_player_id' => $botId, 'bot_difficulty' => $botDifficulty];
                $stmt = $this->pdo->prepare('UPDATE rooms SET settings = ?, version = version + 1 WHERE id = ?');
                $stmt->execute([
                    $this->encodeJson($settings),
                    $roomId,
                ]);
            }
            return $code;
        });

        return [
            'code' => $code,
            'token' => $resolved['token'],
            'snapshot' => $this->snapshotForGuest($code, $guestId),
        ];
    }

    /**
     * Datos públicos de la sala para una pantalla grande (Modo TV), sin requerir token de invitado.
     * Solo expone el estado público de Bingo (números cantados, jugadores y ganadores), nunca los cartones.
     *
     * @return array<string, mixed>
     */
    public function tvSnapshot(string $rawCode): array
    {
        $code = Validator::roomCode($rawCode);
        // La pantalla TV también puede hacer avanzar el sorteo automático aunque el anfitrión no esté sondeando.
        $this->games->advanceTimersIfNeeded($code);
        $stmt = $this->pdo->prepare(
            'SELECT r.*, g.slug AS g_slug, g.name AS g_name, g.description AS g_description,
                    g.category AS g_category, g.min_players AS g_min_players, g.max_players AS g_max_players,
                    g.status AS g_status, g.icon AS g_icon, g.theme AS g_theme, g.sort_order AS g_sort_order
             FROM rooms r
             JOIN games g ON g.id = r.game_id
             WHERE r.code = ? AND r.mode <> \'challenge\' LIMIT 1'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!$row) {
            throw new ApiException(404, 'ROOM_NOT_FOUND', 'No encontramos una sala con ese código.');
        }
        if ($row['status'] === 'closed' || $this->games->isExpired($row)) {
            throw new ApiException(410, 'ROOM_CLOSED', 'Esta sala ya no está disponible.');
        }
        $roomId = (int) $row['id'];
        $stmt = $this->pdo->prepare(
            'SELECT id, nickname, avatar, role FROM room_players
             WHERE room_id = ? AND status = \'active\' ORDER BY id ASC'
        );
        $stmt->execute([$roomId]);
        $players = [];
        foreach ($stmt->fetchAll() as $player) {
            $players[] = [
                'id' => (int) $player['id'],
                'nickname' => (string) $player['nickname'],
                'avatar' => (string) $player['avatar'],
                'is_host' => $player['role'] === 'host',
            ];
        }
        $publicState = null;
        if ($row['status'] !== 'lobby') {
            $session = $this->games->latestSessionRow($roomId);
            if ($session !== null && in_array($session['status'], ['active', 'finished'], true)) {
                $raw = $this->games->decodeState((string) $session['state']);
                $roundIndex = (int) ($raw['round_index'] ?? 0);
                $modalities = is_array($raw['modalities'] ?? null) ? $raw['modalities'] : BingoEngine::DEFAULT_MODALITIES;
                $publicState = [
                    'phase' => (string) ($raw['phase'] ?? 'finished'),
                    'round_index' => $roundIndex,
                    'round_number' => $roundIndex + 1,
                    'total_rounds' => count($modalities),
                    'modalities' => $modalities,
                    'current_modality' => $modalities[$roundIndex] ?? null,
                    'drawn' => is_array($raw['drawn'] ?? null) ? $raw['drawn'] : [],
                    'last_number' => $raw['last_number'] ?? null,
                    'paused' => (bool) ($raw['paused'] ?? false),
                    'auto_draw' => (bool) ($raw['auto_draw'] ?? false),
                    'next_draw_at' => $raw['next_draw_at'] ?? null,
                    'scores' => is_array($raw['scores'] ?? null) ? $raw['scores'] : [],
                    'round_winners' => is_array($raw['round_winners'] ?? null) ? $raw['round_winners'] : [],
                    'rounds_history' => is_array($raw['rounds_history'] ?? null) ? $raw['rounds_history'] : [],
                    'host_player_id' => (int) ($raw['host_player_id'] ?? 0),
                    'forfeited_by' => $raw['forfeited_by'] ?? null,
                ];
            }
        }
        return [
            'server_time' => Clock::nowMs(),
            'room' => [
                'code' => (string) $row['code'],
                'status' => (string) $row['status'],
                'game' => $this->gameFromJoined($row),
            ],
            'players' => $players,
            'state' => $publicState,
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
             WHERE r.code = ? AND r.mode <> \'challenge\' LIMIT 1'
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
            'max_players' => $this->roomPlayerCapacity(
                $this->roomMode($row),
                (string) $row['g_slug'],
                (int) $row['g_max_players']
            ),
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
                    if (($room['mode'] ?? GameModes::INDIVIDUAL) === GameModes::TEAMS) {
                        $this->assignTeamToNewMember($roomId, (int) $existing['id']);
                    }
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
            $max = $this->roomPlayerCapacity($this->roomMode($room), (string) $game['slug'], (int) $game['max_players']);
            if ($activeCount >= $max) {
                throw new ApiException(409, 'ROOM_FULL', 'La sala está completa (máximo ' . $max . ' jugadores).');
            }
            $this->assertNicknameAvailable($roomId, $nickname, null);

            $stmt = $this->pdo->prepare(
                'INSERT INTO room_players (room_id, guest_id, nickname, avatar, role, status, joined_at, last_seen_at)
                 VALUES (?, ?, ?, ?, \'player\', \'active\', NOW(), NOW())'
            );
            $stmt->execute([$roomId, $guestId, $nickname, $avatar]);
            if (($room['mode'] ?? GameModes::INDIVIDUAL) === GameModes::TEAMS) {
                $this->assignTeamToNewMember($roomId, (int) $this->pdo->lastInsertId());
            }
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
        $this->games->playBotIfNeeded($code);
        return $this->snapshotForGuest($code, $guestId, $afterReactionId);
    }

    public function advanceTimersBeforeAction(string $rawCode): void
    {
        $code = Validator::roomCode($rawCode);
        $this->games->advanceTimersIfNeeded($code);
    }

    public function playBotTurn(string $rawCode): void
    {
        $code = Validator::roomCode($rawCode);
        $this->games->playBotIfNeeded($code);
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
             WHERE r.code = ? AND r.mode <> \'challenge\' LIMIT 1'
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
            'SELECT id, nickname, avatar, role, team, joined_at,
                    (TIMESTAMPDIFF(SECOND, last_seen_at, NOW()) <= ?) AS is_online
             FROM room_players
             WHERE room_id = ? AND status = \'active\'
             ORDER BY id ASC'
        );
        $stmt->execute([Constants::PRESENCE_ONLINE_SECONDS, $roomId]);
        /** @var list<array<string, mixed>> $playerRows */
        $playerRows = $stmt->fetchAll();

        $settings = $this->decodeJsonArray($row['settings'] ?? null);
        $botPlayerId = (int) ($settings['bot_player_id'] ?? 0);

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
                'team' => $player['team'] !== null ? (int) $player['team'] : null,
                'is_bot' => (int) $player['id'] === $botPlayerId,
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

        $stmt = $this->pdo->prepare('SELECT id, nickname, avatar, status, team FROM room_players WHERE room_id = ?');
        $stmt->execute([$roomId]);
        $allPlayersById = [];
        foreach ($stmt->fetchAll() as $playerRow) {
            $allPlayersById[(int) $playerRow['id']] = $playerRow;
        }

        $mode = (string) ($row['mode'] ?? GameModes::INDIVIDUAL);
        if (!GameModes::isValid($mode)) {
            $mode = GameModes::INDIVIDUAL;
        }
        $modeConfig = $this->decodeJsonArray($row['mode_config'] ?? null);
        $baseGame = $this->gameFromJoined($row);
        if ($baseGame['slug'] === 'quien-soy' && !isset($settings['category'])) {
            $settings['category'] = WhoAmIEngine::DEFAULT_CATEGORY;
        }
        if ($baseGame['slug'] === 'bingo-familiar') {
            $settings['bingo_modalities'] = BingoEngine::normalizeModalities($settings['bingo_modalities'] ?? null);
            $settings['bingo_highlight_called'] = (bool) ($settings['bingo_highlight_called'] ?? false);
        }
        if ($baseGame['slug'] === 'buscaminas') {
            $settings['minesweeper_difficulty'] = MinesweeperEngine::normalizeDifficulty(
                $settings['minesweeper_difficulty'] ?? null
            );
        }

        $game = $baseGame;
        $viewerIsHost = $membership['role'] === 'host';
        $snapshotSession = null;
        $results = null;
        $sessionRow = null;
        $rawState = null;

        if ($row['status'] !== 'lobby') {
            $sessionRow = $this->games->latestSessionRow($roomId);
            if ($sessionRow && in_array($sessionRow['status'], ['active', 'finished'], true)) {
                if ($mode === GameModes::LEAGUE) {
                    // En liga la sala muestra el juego de la sesión actual.
                    $sessionGame = $this->games->gameById((int) $sessionRow['game_id']);
                    $game = $this->serializeGame($sessionGame);
                }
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

        $modeInfo = $this->buildModeSnapshot(
            $row,
            $baseGame,
            $game,
            $mode,
            $modeConfig,
            $settings,
            $playerRows,
            $allPlayersById,
            $rawState,
            $results,
        );
        $hasBot = $botPlayerId > 0 && isset($allPlayersById[$botPlayerId]);
        $modeInfo['has_bot'] = $hasBot;
        $modeInfo['bot_difficulty'] = $hasBot ? BotDifficulty::normalize($settings['bot_difficulty'] ?? null) : null;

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
            'mode' => $modeInfo,
            'settings' => $settings,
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
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            if ($this->activeBotPlayerId((int) $room['id'], $settings) === $targetId) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Para quitar a la IA usa la opción de IA en la sala de espera.');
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
            $roomId = (int) $room['id'];
            $game = $this->games->gameById((int) $room['game_id']);
            $players = $this->games->activePlayers($roomId);
            $mode = $this->roomMode($room);
            $questions = $game['slug'] === 'trivia-familiar' ? $this->customQuestionRows($roomId) : [];
            $config = $this->decodeJsonArray($room['mode_config'] ?? null);

            if ($mode === GameModes::INDIVIDUAL) {
                $this->games->createSession($room, $game, $players, $questions);
                $this->markRoomPlaying($roomId, null);
                return;
            }

            if ($mode === GameModes::TEAMS) {
                if (!GameModes::supports((string) $game['slug'], GameModes::TEAMS)) {
                    throw new ApiException(409, 'MODE_NOT_SUPPORTED', 'Este juego no admite el modo por equipos.');
                }
                $this->ensureTeamsAssigned($roomId, $players);
                $this->games->createSession($room, $game, $players, $questions);
                $this->markRoomPlaying($roomId, null);
                return;
            }

            if ($mode === GameModes::TOURNAMENT) {
                if (!GameModes::supports((string) $game['slug'], GameModes::TOURNAMENT)) {
                    throw new ApiException(409, 'MODE_NOT_SUPPORTED', 'Este juego no admite torneos.');
                }
                $size = GameModes::tournamentSize(count($players));
                if ($size === null) {
                    throw new ApiException(
                        409,
                        'NOT_ENOUGH_PLAYERS',
                        'El torneo necesita exactamente 4 u 8 jugadores (hay ' . count($players) . ').'
                    );
                }
                [$config, $sessionId] = $this->startTournamentLocked($room, $game, $players);
                $this->markRoomPlaying($roomId, $config);
                return;
            }

            // Liga "Todos contra todos".
            if (!GameModes::supports((string) $game['slug'], GameModes::LEAGUE)) {
                throw new ApiException(409, 'MODE_NOT_SUPPORTED', 'Este juego no admite el modo liga.');
            }
            $playlist = $this->playlistFromConfig($config);
            if (count($playlist) < GameModes::LEAGUE_MIN_GAMES || count($playlist) > GameModes::LEAGUE_MAX_GAMES
                || $playlist[0] !== (string) $game['slug']) {
                throw new ApiException(409, 'INVALID_MODE_CONFIG', 'La playlist de la liga no es válida. Vuelve a configurarla.');
            }
            $playlistGames = $this->assertPlaylistPlayable($playlist, count($players));
            $firstGame = $playlistGames[0];
            $firstQuestions = $firstGame['slug'] === 'trivia-familiar' ? $this->customQuestionRows($roomId) : [];
            $sessionId = $this->games->createSession($room, $firstGame, $players, $firstQuestions);
            $standings = [];
            foreach ($players as $player) {
                $standings[(string) (int) $player['id']] = ['points' => 0, 'games_played' => 0];
            }
            $config = [
                'playlist' => $playlist,
                'index' => 0,
                'session_ids' => [0 => $sessionId],
                'standings' => $standings,
                'champion_player_ids' => [],
                'last_result' => null,
            ];
            $this->markRoomPlaying($roomId, $config);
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
            $roomId = (int) $room['id'];
            $game = $this->games->gameById((int) $room['game_id']);
            $players = $this->games->activePlayers($roomId);
            $mode = $this->roomMode($room);
            $config = $this->decodeJsonArray($room['mode_config'] ?? null);
            $questions = $game['slug'] === 'trivia-familiar' ? $this->customQuestionRows($roomId) : [];

            if ($mode === GameModes::INDIVIDUAL) {
                $this->games->createSession($room, $game, $players, $questions);
                $this->markRoomPlaying($roomId, null);
                return;
            }

            if ($mode === GameModes::TEAMS) {
                if (!GameModes::supports((string) $game['slug'], GameModes::TEAMS)) {
                    throw new ApiException(409, 'MODE_NOT_SUPPORTED', 'Este juego no admite el modo por equipos.');
                }
                $this->ensureTeamsAssigned($roomId, $players);
                $this->games->createSession($room, $game, $players, $questions);
                $this->markRoomPlaying($roomId, null);
                return;
            }

            if ($mode === GameModes::TOURNAMENT) {
                if (!GameModes::supports((string) $game['slug'], GameModes::TOURNAMENT)) {
                    throw new ApiException(409, 'MODE_NOT_SUPPORTED', 'Este juego no admite torneos.');
                }
                if (GameModes::tournamentSize(count($players)) === null) {
                    throw new ApiException(
                        409,
                        'NOT_ENOUGH_PLAYERS',
                        'El torneo necesita exactamente 4 u 8 jugadores (hay ' . count($players) . ').'
                    );
                }
                [$newConfig] = $this->startTournamentLocked($room, $game, $players);
                $this->markRoomPlaying($roomId, $newConfig);
                return;
            }

            // Liga: la revancha inicia una liga nueva con la misma playlist.
            if (!GameModes::supports((string) $game['slug'], GameModes::LEAGUE)) {
                throw new ApiException(409, 'MODE_NOT_SUPPORTED', 'Este juego no admite el modo liga.');
            }
            $playlist = $this->playlistFromConfig($config);
            if (count($playlist) < GameModes::LEAGUE_MIN_GAMES || count($playlist) > GameModes::LEAGUE_MAX_GAMES
                || $playlist[0] !== (string) $game['slug']) {
                throw new ApiException(409, 'INVALID_MODE_CONFIG', 'La playlist de la liga no es válida. Vuelve a configurarla.');
            }
            $playlistGames = $this->assertPlaylistPlayable($playlist, count($players));
            $firstGame = $playlistGames[0];
            $firstQuestions = $firstGame['slug'] === 'trivia-familiar' ? $this->customQuestionRows($roomId) : [];
            $sessionId = $this->games->createSession($room, $firstGame, $players, $firstQuestions);
            $standings = [];
            foreach ($players as $player) {
                $standings[(string) (int) $player['id']] = ['points' => 0, 'games_played' => 0];
            }
            $newConfig = [
                'playlist' => $playlist,
                'index' => 0,
                'session_ids' => [0 => $sessionId],
                'standings' => $standings,
                'champion_player_ids' => [],
                'last_result' => null,
            ];
            $this->markRoomPlaying($roomId, $newConfig);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Reinicia la partida en curso con los mismos jugadores (crea una sesión nueva).
     * No está disponible en torneo ni en liga.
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
            $mode = $this->roomMode($room);
            if ($mode === GameModes::TOURNAMENT || $mode === GameModes::LEAGUE) {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'No se puede reiniciar la partida en este modo.');
            }
            $roomId = (int) $room['id'];
            $game = $this->games->gameById((int) $room['game_id']);
            $players = $this->games->activePlayers($roomId);
            if ($mode === GameModes::TEAMS) {
                $this->ensureTeamsAssigned($roomId, $players);
            }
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
            $stmt = $this->pdo->prepare('UPDATE room_players SET team = NULL WHERE room_id = ?');
            $stmt->execute([$roomId]);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms
                 SET status = \'lobby\', mode = \'individual\', mode_config = NULL, version = version + 1,
                     updated_at = NOW(), expires_at = ?
                 WHERE id = ?'
            );
            $stmt->execute([Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS), $roomId]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Cambia el modo de juego de la sala (solo anfitrión, en la sala de espera).
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function setMode(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $mode = $body['mode'] ?? null;
        if (!is_string($mode) || !GameModes::isValid($mode)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige un modo de juego válido.', ['field' => 'mode']);
        }

        Database::transaction($this->pdo, function () use ($code, $guestId, $mode, $body): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede cambiar el modo de juego.');
            }
            if ($room['status'] !== 'lobby') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'El modo solo se puede cambiar en la sala de espera.');
            }
            $roomId = (int) $room['id'];
            $game = $this->games->gameById((int) $room['game_id']);
            if (!GameModes::supports((string) $game['slug'], $mode)) {
                throw new ApiException(422, 'MODE_NOT_SUPPORTED', 'Este juego no admite ese modo.');
            }
            $roomSettings = $this->decodeJsonArray($room['settings'] ?? null);
            $existingBotId = $this->activeBotPlayerId($roomId, $roomSettings);
            if ($existingBotId > 0 && $mode !== GameModes::INDIVIDUAL) {
                throw new ApiException(
                    409,
                    'ACTION_NOT_ALLOWED',
                    'En una partida contra la IA solo está disponible el modo individual. Quita la IA para usar otros modos.'
                );
            }

            $oldMode = $this->roomMode($room);
            $config = null;
            if ($mode === GameModes::LEAGUE) {
                $playlist = $this->validateLeaguePlaylist($body['playlist'] ?? null, $game);
                $config = [
                    'playlist' => $playlist,
                    'index' => 0,
                    'session_ids' => [],
                    'standings' => [],
                    'champion_player_ids' => [],
                    'last_result' => null,
                ];
            }

            if ($mode === GameModes::TEAMS) {
                if ($oldMode !== GameModes::TEAMS) {
                    $this->assignTeamsBalanced($roomId);
                }
            } else {
                $stmt = $this->pdo->prepare('UPDATE room_players SET team = NULL WHERE room_id = ?');
                $stmt->execute([$roomId]);
            }

            $stmt = $this->pdo->prepare(
                'UPDATE rooms
                 SET mode = ?, mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
                 WHERE id = ?'
            );
            $stmt->execute([
                $mode,
                $config !== null ? $this->encodeJson($config) : null,
                Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS),
                $roomId,
            ]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Asigna o cambia el equipo de un jugador (solo anfitrión, en la sala de espera).
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function setTeam(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $targetId = Validator::integer($body['player_id'] ?? null, 'player_id', 1, PHP_INT_MAX);
        $team = Validator::integer($body['team'] ?? null, 'team', 1, 2);

        Database::transaction($this->pdo, function () use ($code, $guestId, $targetId, $team): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede organizar los equipos.');
            }
            if ($room['status'] !== 'lobby') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Los equipos solo se pueden cambiar en la sala de espera.');
            }
            if ($this->roomMode($room) !== GameModes::TEAMS) {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Activa el modo por equipos primero.');
            }
            $stmt = $this->pdo->prepare(
                'SELECT * FROM room_players WHERE id = ? AND room_id = ? AND status = \'active\' LIMIT 1 FOR UPDATE'
            );
            $stmt->execute([$targetId, (int) $room['id']]);
            $target = $stmt->fetch();
            if (!$target) {
                throw new ApiException(404, 'PLAYER_NOT_FOUND', 'Ese jugador ya no está en la sala.');
            }
            $stmt = $this->pdo->prepare('UPDATE room_players SET team = ? WHERE id = ?');
            $stmt->execute([$team, $targetId]);
            $this->touchRoomLobby((int) $room['id']);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Guarda categoría de ¿Quién soy?, ajustes de Bingo o dificultad de Buscaminas.
     * En Bingo, las modalidades solo se cambian en el lobby; la ayuda para resaltar números
     * cantados (desactivada por defecto) puede activarse o desactivarse también en partida.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function updateSettings(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $category = $body['category'] ?? null;
        $modalitiesProvided = array_key_exists('bingo_modalities', $body);
        $modalities = $body['bingo_modalities'] ?? null;
        $highlightProvided = array_key_exists('bingo_highlight_called', $body);
        $highlight = $body['bingo_highlight_called'] ?? null;
        $minesweeperDifficultyProvided = array_key_exists('minesweeper_difficulty', $body);
        $minesweeperDifficulty = $body['minesweeper_difficulty'] ?? null;
        Database::transaction($this->pdo, function () use (
            $code,
            $guestId,
            $category,
            $modalitiesProvided,
            $modalities,
            $highlightProvided,
            $highlight,
            $minesweeperDifficultyProvided,
            $minesweeperDifficulty
        ): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede cambiar los ajustes.');
            }
            $game = $this->games->gameById((int) $room['game_id']);
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            if ($game['slug'] === 'quien-soy') {
                if ($room['status'] !== 'lobby') {
                    throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Los ajustes solo se pueden cambiar en la sala de espera.');
                }
                if (!is_string($category) || !WhoAmIEngine::categoryExists($category)) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una categoría válida.', ['field' => 'category']);
                }
                $settings['category'] = $category;
            } elseif ($game['slug'] === 'bingo-familiar') {
                if ($room['status'] === 'finished') {
                    throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La partida ya terminó; inicia una revancha para cambiar los ajustes.');
                }
                if ($modalitiesProvided && $room['status'] !== 'lobby') {
                    throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Las modalidades solo se pueden cambiar en la sala de espera.');
                }
                if (!$modalitiesProvided && !$highlightProvided) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Elige al menos una modalidad válida de bingo.', ['field' => 'bingo_modalities']);
                }
                if ($modalitiesProvided) {
                    if (!BingoEngine::isValidModalitiesList($modalities)) {
                        throw new ApiException(422, 'VALIDATION_ERROR', 'Elige al menos una modalidad válida de bingo.', ['field' => 'bingo_modalities']);
                    }
                    $settings['bingo_modalities'] = BingoEngine::normalizeModalities($modalities);
                }
                if ($highlightProvided) {
                    if (!is_bool($highlight)) {
                        throw new ApiException(422, 'VALIDATION_ERROR', 'Indica si quieres activar o desactivar la ayuda de números cantados.', ['field' => 'bingo_highlight_called']);
                    }
                    $settings['bingo_highlight_called'] = $highlight;
                }
            } elseif ($game['slug'] === 'buscaminas') {
                if ($room['status'] !== 'lobby') {
                    throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La dificultad solo se puede cambiar en la sala de espera.');
                }
                if (
                    !$minesweeperDifficultyProvided
                    || !MinesweeperEngine::isValidDifficulty($minesweeperDifficulty)
                ) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una dificultad válida para Buscaminas.', ['field' => 'minesweeper_difficulty']);
                }
                $settings['minesweeper_difficulty'] = MinesweeperEngine::normalizeDifficulty($minesweeperDifficulty);
            } else {
                if ($room['status'] !== 'lobby') {
                    throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Los ajustes solo se pueden cambiar en la sala de espera.');
                }
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Este juego no tiene ajustes configurables.');
            }
            $ttl = $room['status'] === 'lobby' ? Constants::LOBBY_TTL_SECONDS : Constants::GAME_TTL_SECONDS;
            $stmt = $this->pdo->prepare(
                'UPDATE rooms SET settings = ?, version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
            );
            $stmt->execute([
                $this->encodeJson($settings),
                Clock::sqlAfter($ttl),
                (int) $room['id'],
            ]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Agrega o quita el jugador controlado por la IA (solo anfitrión, en la sala de espera).
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function setBot(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $enabled = $body['enabled'] ?? null;
        if (!is_bool($enabled)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Indica si quieres activar o desactivar la IA.', ['field' => 'enabled']);
        }
        $difficulty = null;
        if (array_key_exists('difficulty', $body) && $body['difficulty'] !== null) {
            if (!BotDifficulty::isValid($body['difficulty'])) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Elige una dificultad válida para la IA.', ['field' => 'difficulty']);
            }
            $difficulty = (string) $body['difficulty'];
        }

        Database::transaction($this->pdo, function () use ($code, $guestId, $enabled, $difficulty): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede configurar la IA.');
            }
            if ($room['status'] !== 'lobby') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La IA solo se puede configurar en la sala de espera.');
            }
            $roomId = (int) $room['id'];
            $game = $this->games->gameById((int) $room['game_id']);
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            $existingBotId = $this->activeBotPlayerId($roomId, $settings);

            if ($enabled) {
                if (!GameModes::supportsBot((string) $game['slug'])) {
                    throw new ApiException(422, 'BOT_NOT_SUPPORTED', 'Este juego todavía no tiene modo contra la IA.');
                }
                if ($this->roomMode($room) !== GameModes::INDIVIDUAL) {
                    throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La IA solo está disponible en el modo individual.');
                }
                if ($existingBotId > 0) {
                    if ($difficulty !== null && ($settings['bot_difficulty'] ?? BotDifficulty::NORMAL) !== $difficulty) {
                        $settings['bot_player_id'] = $existingBotId;
                        $settings['bot_difficulty'] = $difficulty;
                        $stmt = $this->pdo->prepare(
                            'UPDATE rooms SET settings = ?, version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
                        );
                        $stmt->execute([
                            $this->encodeJson($settings),
                            Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS),
                            $roomId,
                        ]);
                    }
                    return;
                }
                $activeCount = count($this->games->activePlayers($roomId));
                if ($activeCount >= (int) $game['max_players']) {
                    throw new ApiException(
                        409,
                        'ROOM_FULL',
                        sprintf('La sala ya está completa (máximo %d jugadores); no hay cupo para agregar la IA.', (int) $game['max_players'])
                    );
                }
                $botId = $this->addBotToRoom($roomId);
                $settings['bot_player_id'] = $botId;
                $settings['bot_difficulty'] = $difficulty ?? BotDifficulty::NORMAL;
                $stmt = $this->pdo->prepare(
                    'UPDATE rooms SET settings = ?, version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
                );
                $stmt->execute([
                    $this->encodeJson($settings),
                    Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS),
                    $roomId,
                ]);
                return;
            }

            if ($existingBotId > 0) {
                $stmt = $this->pdo->prepare('SELECT guest_id FROM room_players WHERE id = ? AND room_id = ? LIMIT 1');
                $stmt->execute([$existingBotId, $roomId]);
                $botGuestId = (int) $stmt->fetchColumn();
                $stmt = $this->pdo->prepare('DELETE FROM room_players WHERE id = ? AND room_id = ?');
                $stmt->execute([$existingBotId, $roomId]);
                if ($botGuestId > 0) {
                    $stmt = $this->pdo->prepare(
                        'DELETE FROM guest_players
                         WHERE id = ?
                           AND NOT EXISTS (SELECT 1 FROM room_players WHERE guest_id = ?)
                           AND NOT EXISTS (SELECT 1 FROM rooms WHERE host_guest_id = ?)'
                    );
                    $stmt->execute([$botGuestId, $botGuestId, $botGuestId]);
                }
                unset($settings['bot_player_id'], $settings['bot_difficulty']);
                $stmt = $this->pdo->prepare(
                    'UPDATE rooms SET settings = ?, version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
                );
                $stmt->execute([
                    $settings === [] ? null : $this->encodeJson($settings),
                    Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS),
                    $roomId,
                ]);
            } elseif (isset($settings['bot_player_id']) || isset($settings['bot_difficulty'])) {
                unset($settings['bot_player_id'], $settings['bot_difficulty']);
                $stmt = $this->pdo->prepare(
                    'UPDATE rooms SET settings = ?, version = version + 1, updated_at = NOW(), expires_at = ? WHERE id = ?'
                );
                $stmt->execute([
                    $settings === [] ? null : $this->encodeJson($settings),
                    Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS),
                    $roomId,
                ]);
            }
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Cambia el juego de la sala manteniendo a los jugadores activos.
     * Solo se permite en la sala de espera o cuando la partida terminó.
     *
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public function changeGame(string $rawCode, int $guestId, array $body): array
    {
        $code = Validator::roomCode($rawCode);
        $slug = $body['game_slug'] ?? null;
        if (!is_string($slug) || trim($slug) === '') {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige un juego disponible.', ['field' => 'game_slug']);
        }
        $newGame = $this->gameBySlug(trim($slug));
        if ($newGame['status'] !== 'available') {
            throw new ApiException(422, 'GAME_UNAVAILABLE', 'Ese juego estará disponible muy pronto.');
        }
        if (!$this->games->supportsRooms((string) $newGame['slug'])) {
            throw new ApiException(422, 'GAME_NOT_ROOM', 'Los juegos instantáneos no se pueden usar dentro de una sala.');
        }

        Database::transaction($this->pdo, function () use ($code, $guestId, $newGame): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede cambiar el juego de la sala.');
            }
            if ($room['status'] !== 'lobby' && $room['status'] !== 'finished') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Primero termina la partida o vuelve a la sala de espera para cambiar de juego.');
            }
            $roomId = (int) $room['id'];
            $players = $this->games->activePlayers($roomId);
            $count = count($players);
            $min = (int) $newGame['min_players'];
            $max = (int) $newGame['max_players'];
            if ($count < $min) {
                throw new ApiException(
                    409,
                    'NOT_ENOUGH_PLAYERS',
                    sprintf('«%s» necesita al menos %d jugadores (hay %d en la sala).', (string) $newGame['name'], $min, $count)
                );
            }
            if ($count > $max) {
                throw new ApiException(
                    409,
                    'TOO_MANY_PLAYERS',
                    sprintf('«%s» admite como máximo %d jugadores (hay %d en la sala).', (string) $newGame['name'], $max, $count)
                );
            }
            $settings = $this->decodeJsonArray($room['settings'] ?? null);
            $botId = $this->activeBotPlayerId($roomId, $settings);
            if ($botId > 0 && !GameModes::supportsBot((string) $newGame['slug'])) {
                throw new ApiException(
                    422,
                    'BOT_NOT_SUPPORTED',
                    'Ese juego no tiene modo contra la IA. Quita la IA antes de cambiar o elige otro juego.'
                );
            }
            $stmt = $this->pdo->prepare(
                'UPDATE game_sessions SET status = \'cancelled\', updated_at = NOW() WHERE room_id = ? AND status = \'active\''
            );
            $stmt->execute([$roomId]);
            $stmt = $this->pdo->prepare('UPDATE room_players SET team = NULL WHERE room_id = ?');
            $stmt->execute([$roomId]);
            $stmt = $this->pdo->prepare(
                'UPDATE rooms
                 SET game_id = ?, status = \'lobby\', mode = \'individual\', mode_config = NULL, version = version + 1,
                     updated_at = NOW(), expires_at = ?
                 WHERE id = ?'
            );
            $stmt->execute([
                (int) $newGame['id'],
                Clock::sqlAfter(Constants::LOBBY_TTL_SECONDS),
                $roomId,
            ]);
        });
        return $this->snapshotForGuest($code, $guestId);
    }

    /**
     * Pasa al siguiente juego de la liga (solo anfitrión, tras terminar el juego actual).
     *
     * @return array<string, mixed>
     */
    public function leagueNext(string $rawCode, int $guestId): array
    {
        $code = Validator::roomCode($rawCode);
        Database::transaction($this->pdo, function () use ($code, $guestId): void {
            $room = $this->games->lockRoom($code);
            $this->games->assertRoomOpen($room);
            $host = $this->games->requireActiveMembership((int) $room['id'], $guestId, true);
            if ($host['role'] !== 'host') {
                throw new ApiException(403, 'FORBIDDEN', 'Solo el anfitrión puede avanzar al siguiente juego.');
            }
            if ($this->roomMode($room) !== GameModes::LEAGUE) {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La sala no está en modo liga.');
            }
            if ($room['status'] !== 'finished') {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'Primero debe terminar el juego actual de la liga.');
            }
            $roomId = (int) $room['id'];
            $config = $this->decodeJsonArray($room['mode_config'] ?? null);
            $playlist = $this->playlistFromConfig($config);
            $currentIndex = max(0, (int) ($config['index'] ?? 0));
            $nextIndex = $currentIndex + 1;
            if (!isset($playlist[$nextIndex])) {
                throw new ApiException(409, 'ACTION_NOT_ALLOWED', 'La liga ya terminó. Inicia una liga nueva o vuelve a la sala.');
            }
            $players = $this->games->activePlayers($roomId);
            $nextGame = $this->gameBySlug($playlist[$nextIndex]);
            if ($nextGame['status'] !== 'available') {
                throw new ApiException(409, 'GAME_UNAVAILABLE', 'El siguiente juego no está disponible.');
            }
            if (count($players) < (int) $nextGame['min_players']) {
                throw new ApiException(
                    409,
                    'NOT_ENOUGH_PLAYERS',
                    sprintf('«%s» necesita al menos %d jugadores para continuar la liga.', (string) $nextGame['name'], (int) $nextGame['min_players'])
                );
            }
            if (count($players) > (int) $nextGame['max_players']) {
                throw new ApiException(
                    409,
                    'TOO_MANY_PLAYERS',
                    sprintf('«%s» admite como máximo %d jugadores.', (string) $nextGame['name'], (int) $nextGame['max_players'])
                );
            }
            $questions = $nextGame['slug'] === 'trivia-familiar' ? $this->customQuestionRows($roomId) : [];
            $sessionId = $this->games->createSession($room, $nextGame, $players, $questions);
            $sessionIds = is_array($config['session_ids'] ?? null) ? $config['session_ids'] : [];
            $sessionIds[$nextIndex] = $sessionId;
            $config['playlist'] = $playlist;
            $config['index'] = $nextIndex;
            $config['session_ids'] = $sessionIds;
            $this->markRoomPlaying($roomId, $config);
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
                    $game = $this->games->gameById((int) $session['game_id']);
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
                $this->games->resolveTournamentIfNeeded($roomId);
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

        $stmt = $this->pdo->prepare('SELECT * FROM rooms WHERE code = ? AND mode <> \'challenge\' LIMIT 1');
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

    // ------------------------------------------------------------------
    // Ayudas de modos (equipos, torneo, liga) y snapshot
    // ------------------------------------------------------------------

    /** @param array<string, mixed> $room */
    private function roomMode(array $room): string
    {
        $mode = (string) ($room['mode'] ?? GameModes::INDIVIDUAL);
        return GameModes::isValid($mode) ? $mode : GameModes::INDIVIDUAL;
    }

    private function roomPlayerCapacity(string $mode, string $baseSlug, int $baseMax): int
    {
        // En torneo cada partido es 1v1 y el resto mira: la sala admite hasta 8 participantes.
        if ($mode === GameModes::TOURNAMENT && GameModes::supports($baseSlug, GameModes::TOURNAMENT)) {
            return 8;
        }
        return $baseMax;
    }

    /** @return array<string, mixed> */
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

    private function markRoomPlaying(int $roomId, ?array $config): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE rooms
             SET status = \'playing\', mode_config = ?, version = version + 1, updated_at = NOW(), expires_at = ?
             WHERE id = ?'
        );
        $stmt->execute([
            $config !== null ? $this->encodeJson($config) : null,
            Clock::sqlAfter(Constants::GAME_TTL_SECONDS),
            $roomId,
        ]);
    }

    private function assignTeamsBalanced(int $roomId): void
    {
        $stmt = $this->pdo->prepare(
            'SELECT id FROM room_players WHERE room_id = ? AND status = \'active\' ORDER BY id ASC'
        );
        $stmt->execute([$roomId]);
        $ids = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
        $update = $this->pdo->prepare('UPDATE room_players SET team = ? WHERE id = ?');
        foreach ($ids as $index => $playerId) {
            $update->execute([$index % 2 === 0 ? 1 : 2, $playerId]);
        }
    }

    /** Crea un invitado y jugador IA (activo) dentro de una transacción de sala. */
    private function addBotToRoom(int $roomId): int
    {
        $nickname = 'IA';
        $suffix = 2;
        $check = $this->pdo->prepare(
            'SELECT 1 FROM room_players WHERE room_id = ? AND status = \'active\' AND nickname = ? LIMIT 1'
        );
        while (true) {
            $check->execute([$roomId, $nickname]);
            if ($check->fetchColumn() === false) {
                break;
            }
            $nickname = 'IA ' . $suffix;
            $suffix++;
        }
        $avatar = 'pinguino';
        $tokenHash = hash('sha256', bin2hex(random_bytes(32)));
        $stmt = $this->pdo->prepare(
            'INSERT INTO guest_players (token_hash, nickname, avatar, created_at, last_seen_at)
             VALUES (?, ?, ?, NOW(), NOW())'
        );
        $stmt->execute([$tokenHash, $nickname, $avatar]);
        $guestId = (int) $this->pdo->lastInsertId();
        $stmt = $this->pdo->prepare(
            'INSERT INTO room_players (room_id, guest_id, nickname, avatar, role, status, joined_at, last_seen_at)
             VALUES (?, ?, ?, ?, \'player\', \'active\', NOW(), NOW())'
        );
        $stmt->execute([$roomId, $guestId, $nickname, $avatar]);
        return (int) $this->pdo->lastInsertId();
    }

    /** @param array<string, mixed> $settings */
    private function activeBotPlayerId(int $roomId, array $settings): int
    {
        $botId = (int) ($settings['bot_player_id'] ?? 0);
        if ($botId <= 0) {
            return 0;
        }
        $stmt = $this->pdo->prepare(
            'SELECT 1 FROM room_players WHERE id = ? AND room_id = ? AND status = \'active\' LIMIT 1'
        );
        $stmt->execute([$botId, $roomId]);
        return $stmt->fetchColumn() !== false ? $botId : 0;
    }

    private function assignTeamToNewMember(int $roomId, int $playerId): void
    {
        $stmt = $this->pdo->prepare(
            'SELECT team, COUNT(*) AS total
             FROM room_players
             WHERE room_id = ? AND status = \'active\' AND id <> ? AND team IN (1, 2)
             GROUP BY team'
        );
        $stmt->execute([$roomId, $playerId]);
        $counts = [1 => 0, 2 => 0];
        foreach ($stmt->fetchAll() as $row) {
            $counts[(int) $row['team']] = (int) $row['total'];
        }
        $team = $counts[1] <= $counts[2] ? 1 : 2;
        $stmt = $this->pdo->prepare('UPDATE room_players SET team = ? WHERE id = ?');
        $stmt->execute([$team, $playerId]);
    }

    /** @param list<array<string, mixed>> $players */
    private function ensureTeamsAssigned(int $roomId, array $players): void
    {
        $missing = false;
        foreach ($players as $player) {
            $team = $player['team'] ?? null;
            if ($team === null || !in_array((int) $team, [1, 2], true)) {
                $missing = true;
                break;
            }
        }
        if ($missing) {
            $this->assignTeamsBalanced($roomId);
        }
    }

    /**
     * @param array<string, mixed> $baseGame
     * @return list<string>
     */
    private function validateLeaguePlaylist(mixed $rawPlaylist, array $baseGame): array
    {
        if (!is_array($rawPlaylist)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige entre 2 y 4 juegos para la liga.', ['field' => 'playlist']);
        }
        $slugs = [];
        foreach ($rawPlaylist as $item) {
            if (!is_string($item) || trim($item) === '') {
                throw new ApiException(422, 'VALIDATION_ERROR', 'La playlist contiene un juego inválido.', ['field' => 'playlist']);
            }
            $slugs[] = trim($item);
        }
        if (count($slugs) < GameModes::LEAGUE_MIN_GAMES || count($slugs) > GameModes::LEAGUE_MAX_GAMES) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'La liga debe tener entre 2 y 4 juegos.', ['field' => 'playlist']);
        }
        if (count(array_unique($slugs)) !== count($slugs)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'No repitas juegos en la liga.', ['field' => 'playlist']);
        }
        if ($slugs[0] !== (string) $baseGame['slug']) {
            throw new ApiException(
                422,
                'VALIDATION_ERROR',
                'La playlist debe empezar por el juego de la sala.',
                ['field' => 'playlist']
            );
        }
        foreach ($slugs as $slug) {
            if (!in_array($slug, GameModes::LEAGUE_GAMES, true)) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Ese juego no se puede jugar en liga.', ['field' => 'playlist']);
            }
            $game = $this->gameBySlug($slug);
            if ($game['status'] !== 'available') {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Ese juego no está disponible para la liga.', ['field' => 'playlist']);
            }
        }
        return $slugs;
    }

    /**
     * @param array<string, mixed> $config
     * @return list<string>
     */
    private function playlistFromConfig(array $config): array
    {
        $raw = $config['playlist'] ?? null;
        if (!is_array($raw)) {
            return [];
        }
        $out = [];
        foreach ($raw as $item) {
            if (is_string($item) && $item !== '') {
                $out[] = $item;
            }
        }
        return $out;
    }

    /**
     * @param list<string> $playlist
     * @return list<array<string, mixed>>
     */
    private function assertPlaylistPlayable(array $playlist, int $playerCount): array
    {
        $games = [];
        foreach ($playlist as $slug) {
            $game = $this->gameBySlug($slug);
            if ($game['status'] !== 'available') {
                throw new ApiException(409, 'GAME_UNAVAILABLE', 'Uno de los juegos de la liga no está disponible.');
            }
            if ($playerCount < (int) $game['min_players']) {
                throw new ApiException(
                    409,
                    'NOT_ENOUGH_PLAYERS',
                    sprintf('«%s» necesita al menos %d jugadores para la liga.', (string) $game['name'], (int) $game['min_players'])
                );
            }
            if ($playerCount > (int) $game['max_players']) {
                throw new ApiException(
                    409,
                    'TOO_MANY_PLAYERS',
                    sprintf('«%s» admite como máximo %d jugadores.', (string) $game['name'], (int) $game['max_players'])
                );
            }
            $games[] = $game;
        }
        return $games;
    }

    /**
     * @param list<int> $playerIds
     * @return array<string, mixed>
     */
    private function buildTournamentConfig(array $playerIds): array
    {
        $ids = array_values(array_map('intval', $playerIds));
        shuffle($ids);
        $size = count($ids);
        $rounds = $size === 8 ? 3 : 2;
        $matches = [];
        $roundStart = [];
        $counter = 0;
        for ($round = 1; $round <= $rounds; $round++) {
            $roundStart[$round] = $counter;
            $count = (int) ($size / (2 ** $round));
            for ($i = 0; $i < $count; $i++) {
                $matches[] = [
                    'index' => $counter,
                    'round' => $round,
                    'round_name' => GameModes::roundName($size, $round),
                    'p1' => null,
                    'p2' => null,
                    'winner' => null,
                    'session_id' => null,
                    'next_match' => null,
                    'next_slot' => null,
                ];
                $counter++;
            }
        }
        for ($i = 0; $i < (int) ($size / 2); $i++) {
            $matches[$i]['p1'] = $ids[$i * 2] ?? null;
            $matches[$i]['p2'] = $ids[$i * 2 + 1] ?? null;
        }
        for ($round = 1; $round <= $rounds; $round++) {
            $start = $roundStart[$round];
            $count = (int) ($size / (2 ** $round));
            if ($round < $rounds) {
                $nextStart = $roundStart[$round + 1];
                for ($i = 0; $i < $count; $i++) {
                    $idx = $start + $i;
                    $matches[$idx]['next_match'] = $nextStart + intdiv($i, 2);
                    $matches[$idx]['next_slot'] = $i % 2 === 0 ? 'p1' : 'p2';
                }
            }
        }
        return [
            'size' => $size,
            'matches' => $matches,
            'current' => 0,
            'champion' => null,
            'last_result' => null,
        ];
    }

    /**
     * @param array<string, mixed> $room
     * @param array<string, mixed> $game
     * @param list<array<string, mixed>> $players
     * @return array{0: array<string, mixed>, 1: int}
     */
    private function startTournamentLocked(array $room, array $game, array $players): array
    {
        $ids = array_map(static fn (array $p): int => (int) $p['id'], $players);
        $config = $this->buildTournamentConfig($ids);
        $playersById = [];
        foreach ($players as $player) {
            $playersById[(int) $player['id']] = $player;
        }
        $first = $config['matches'][0];
        $matchPlayers = [
            $playersById[(int) $first['p1']],
            $playersById[(int) $first['p2']],
        ];
        $sessionId = $this->games->createSession($room, $game, $matchPlayers, []);
        $config['matches'][0]['session_id'] = $sessionId;
        return [$config, $sessionId];
    }

    /**
     * @param array<string, mixed> $row
     * @param array<string, mixed> $baseGame
     * @param array<string, mixed> $game
     * @param array<string, mixed> $config
     * @param array<string, mixed> $settings
     * @param list<array<string, mixed>> $playerRows
     * @param array<int, array<string, mixed>> $allPlayersById
     * @param array<string, mixed>|null $rawState
     * @param list<array<string, mixed>>|null $results
     * @return array<string, mixed>
     */
    private function buildModeSnapshot(
        array $row,
        array $baseGame,
        array $game,
        string $mode,
        array $config,
        array $settings,
        array $playerRows,
        array $allPlayersById,
        ?array $rawState,
        ?array $results,
    ): array {
        $baseSlug = (string) $baseGame['slug'];
        $status = (string) $row['status'];
        $supported = GameModes::supportedModes($baseSlug);
        $activeIds = [];
        foreach ($playerRows as $player) {
            $activeIds[(int) $player['id']] = true;
        }
        $playerCount = count($playerRows);

        // Catálogo de juegos disponibles para una liga.
        $leagueGames = [];
        if (in_array($baseSlug, GameModes::LEAGUE_GAMES, true)) {
            $placeholders = implode(',', array_fill(0, count(GameModes::LEAGUE_GAMES), '?'));
            $stmt = $this->pdo->prepare(
                "SELECT * FROM games WHERE status = 'available' AND slug IN ($placeholders) ORDER BY sort_order ASC, id ASC"
            );
            $stmt->execute(GameModes::LEAGUE_GAMES);
            foreach ($stmt->fetchAll() as $gameRow) {
                $leagueGames[] = $this->serializeGame($gameRow);
            }
        }

        $playlistSlugs = [];
        $playlistGames = [];
        $index = 0;
        $total = 0;
        $nextGame = null;
        $standings = [];
        if ($mode === GameModes::LEAGUE) {
            $playlistSlugs = $this->playlistFromConfig($config);
            if ($playlistSlugs === []) {
                $playlistSlugs = [$baseSlug];
            }
            foreach ($playlistSlugs as $slug) {
                try {
                    $playlistGames[] = $this->serializeGame($this->gameBySlug($slug));
                } catch (\Throwable) {
                    // Un juego retirado del catálogo no debe tumbar la sala.
                }
            }
            $index = max(0, (int) ($config['index'] ?? 0));
            $total = count($playlistGames);
            if ($index < $total - 1) {
                $nextGame = $playlistGames[$index + 1];
            }
            $rawStandings = is_array($config['standings'] ?? null) ? $config['standings'] : [];
            if ($rawStandings === []) {
                foreach ($playerRows as $player) {
                    $rawStandings[(string) (int) $player['id']] = ['points' => 0, 'games_played' => 0];
                }
            }
            foreach ($rawStandings as $pid => $srow) {
                if (!is_array($srow)) {
                    continue;
                }
                $pidInt = (int) $pid;
                $info = $allPlayersById[$pidInt] ?? null;
                $standings[] = [
                    'player_id' => $pidInt,
                    'nickname' => (string) ($info['nickname'] ?? 'Jugador'),
                    'avatar' => (string) ($info['avatar'] ?? 'zorro'),
                    'points' => (int) ($srow['points'] ?? 0),
                    'games_played' => (int) ($srow['games_played'] ?? 0),
                    'active' => isset($activeIds[$pidInt]),
                ];
            }
            usort($standings, static function (array $a, array $b): int {
                return $b['points'] <=> $a['points'] ?: $a['player_id'] <=> $b['player_id'];
            });
            $prevPoints = null;
            $prevPosition = 0;
            foreach ($standings as $i => &$standing) {
                if ($prevPoints !== null && $standing['points'] === $prevPoints) {
                    $standing['position'] = $prevPosition;
                } else {
                    $standing['position'] = $i + 1;
                    $prevPoints = $standing['points'];
                    $prevPosition = $standing['position'];
                }
            }
            unset($standing);
        }

        $teams = [];
        $winningTeamIds = [];
        if ($mode === GameModes::TEAMS) {
            $scoreByPlayer = [];
            if (is_array($rawState['scores'] ?? null)) {
                foreach ($rawState['scores'] as $pid => $score) {
                    $scoreByPlayer[(int) $pid] = (int) $score;
                }
            }
            if ($results !== null) {
                foreach ($results as $result) {
                    $scoreByPlayer[(int) $result['player_id']] = (int) $result['score'];
                }
            }
            foreach ([1, 2] as $tid) {
                $members = [];
                $score = 0;
                foreach ($playerRows as $player) {
                    $team = $player['team'] ?? null;
                    if ($team !== null && (int) $team === $tid) {
                        $pid = (int) $player['id'];
                        $members[] = $pid;
                        $score += $scoreByPlayer[$pid] ?? 0;
                    }
                }
                $teams[] = [
                    'id' => $tid,
                    'name' => GameModes::teamName($tid),
                    'player_ids' => $members,
                    'score' => $score,
                ];
            }
            if ($status === 'finished') {
                $s1 = $teams[0]['score'];
                $s2 = $teams[1]['score'];
                if ($s1 === $s2) {
                    $winningTeamIds = [1, 2];
                } else {
                    $winningTeamIds = $s1 > $s2 ? [1] : [2];
                }
            }
        }

        $matches = [];
        $currentMatchIndex = null;
        $championPlayerId = null;
        if ($mode === GameModes::TOURNAMENT && is_array($config['matches'] ?? null)) {
            foreach (array_values($config['matches']) as $i => $match) {
                $out = [
                    'index' => (int) ($match['index'] ?? $i),
                    'round' => (int) ($match['round'] ?? 1),
                    'round_name' => (string) ($match['round_name'] ?? ''),
                    'p1' => isset($match['p1']) && $match['p1'] !== null ? (int) $match['p1'] : null,
                    'p2' => isset($match['p2']) && $match['p2'] !== null ? (int) $match['p2'] : null,
                    'winner' => isset($match['winner']) && $match['winner'] !== null ? (int) $match['winner'] : null,
                    'session_id' => isset($match['session_id']) && $match['session_id'] !== null ? (int) $match['session_id'] : null,
                    'next_match' => isset($match['next_match']) && $match['next_match'] !== null ? (int) $match['next_match'] : null,
                    'next_slot' => $match['next_slot'] ?? null,
                    'walkover' => (bool) ($match['walkover'] ?? false),
                    'replays' => (int) ($match['replays'] ?? 0),
                ];
                foreach (['p1', 'p2', 'winner'] as $slot) {
                    $pid = $out[$slot];
                    $info = $pid !== null ? ($allPlayersById[$pid] ?? null) : null;
                    $out[$slot . '_name'] = $pid !== null ? (string) ($info['nickname'] ?? 'Jugador') : null;
                    $out[$slot . '_avatar'] = $pid !== null ? (string) ($info['avatar'] ?? 'zorro') : null;
                }
                $matches[] = $out;
            }
            $currentMatchIndex = isset($config['current']) ? (int) $config['current'] : null;
            if (isset($config['champion']) && $config['champion'] !== null) {
                $championPlayerId = (int) $config['champion'];
            }
        }

        $championIds = [];
        if ($mode === GameModes::LEAGUE && is_array($config['champion_player_ids'] ?? null)) {
            $championIds = array_values(array_map('intval', $config['champion_player_ids']));
        }
        $lastResult = is_array($config['last_result'] ?? null) ? $config['last_result'] : null;

        [$evaluationOk, $blockReason] = $this->evaluateModeStart($baseSlug, $mode, $baseGame, $playlistGames, $playerCount);
        $startLabel = match ($mode) {
            GameModes::TEAMS => 'Empezar por equipos',
            GameModes::TOURNAMENT => 'Iniciar torneo',
            GameModes::LEAGUE => 'Iniciar liga',
            default => 'Empezar partida',
        };
        $isLobby = $status === 'lobby';

        $categories = [];
        $selectedCategory = null;
        if ($baseSlug === 'quien-soy') {
            $categories = WhoAmIEngine::availableCategories();
            $selectedCategory = (string) ($settings['category'] ?? WhoAmIEngine::DEFAULT_CATEGORY);
        }

        $minPlayers = (int) $baseGame['min_players'];
        $maxPlayers = (int) $baseGame['max_players'];
        if ($mode === GameModes::TOURNAMENT) {
            $minPlayers = 4;
            $maxPlayers = 8;
        } elseif ($mode === GameModes::LEAGUE && $playlistGames !== []) {
            $minPlayers = 0;
            $maxPlayers = 99;
            foreach ($playlistGames as $playlistGame) {
                $minPlayers = max($minPlayers, (int) $playlistGame['min_players']);
                $maxPlayers = min($maxPlayers, (int) $playlistGame['max_players']);
            }
            if ($minPlayers === 0) {
                $minPlayers = (int) $baseGame['min_players'];
            }
            if ($maxPlayers === 99) {
                $maxPlayers = (int) $baseGame['max_players'];
            }
        }

        return [
            'type' => $mode,
            'min_players' => $minPlayers,
            'max_players' => $maxPlayers,
            'can_start' => $isLobby && $evaluationOk,
            'block_reason' => $evaluationOk ? null : $blockReason,
            'start_label' => $startLabel,
            'can_rematch' => $status === 'finished' && $evaluationOk,
            'rematch_block_reason' => $evaluationOk ? null : $blockReason,
            'supported_modes' => $supported,
            'teams' => $teams,
            'winning_team_ids' => $winningTeamIds,
            'playlist_games' => $playlistGames,
            'league_games' => $leagueGames,
            'index' => $index,
            'total' => $total,
            'next_game' => $nextGame,
            'league_standings' => $standings,
            'champion_player_ids' => $championIds,
            'matches' => $matches,
            'current_match_index' => $currentMatchIndex,
            'champion_player_id' => $championPlayerId,
            'last_result' => $lastResult,
            'categories' => $categories,
            'selected_category' => $selectedCategory,
        ];
    }

    /**
     * @param array<string, mixed> $baseGame
     * @param list<array<string, mixed>> $playlistGames
     * @return array{0: bool, 1: ?string}
     */
    private function evaluateModeStart(
        string $baseSlug,
        string $mode,
        array $baseGame,
        array $playlistGames,
        int $playerCount,
    ): array {
        if ($mode !== GameModes::INDIVIDUAL && !GameModes::supports($baseSlug, $mode)) {
            return [false, 'Este juego no admite ese modo.'];
        }
        if ($mode === GameModes::INDIVIDUAL || $mode === GameModes::TEAMS) {
            $min = (int) $baseGame['min_players'];
            $max = (int) $baseGame['max_players'];
            if ($playerCount < $min) {
                $missing = $min - $playerCount;
                return [false, sprintf('Falta%s %d %s para empezar (mínimo %d).', $missing === 1 ? '' : 'n', $missing, $missing === 1 ? 'jugador' : 'jugadores', $min)];
            }
            if ($playerCount > $max) {
                return [false, sprintf('Hay más jugadores de los permitidos (máximo %d).', $max)];
            }
            return [true, null];
        }
        if ($mode === GameModes::TOURNAMENT) {
            if (GameModes::tournamentSize($playerCount) === null) {
                return [false, sprintf('El torneo necesita exactamente 4 u 8 jugadores (hay %d).', $playerCount)];
            }
            return [true, null];
        }
        if ($mode === GameModes::LEAGUE) {
            $total = count($playlistGames);
            if ($total < GameModes::LEAGUE_MIN_GAMES || $total > GameModes::LEAGUE_MAX_GAMES) {
                return [false, 'Elige entre 2 y 4 juegos para la liga.'];
            }
            foreach ($playlistGames as $g) {
                if ($playerCount < (int) $g['min_players']) {
                    return [false, sprintf('«%s» necesita al menos %d jugadores.', (string) $g['name'], (int) $g['min_players'])];
                }
                if ($playerCount > (int) $g['max_players']) {
                    return [false, sprintf('«%s» admite como máximo %d jugadores.', (string) $g['name'], (int) $g['max_players'])];
                }
            }
            return [true, null];
        }
        return [false, 'Modo no disponible.'];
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
            'supports_bot' => GameModes::supportsBot((string) $row['slug']),
            'play_mode' => $this->games->playMode((string) $row['slug']),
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
            'supports_bot' => GameModes::supportsBot((string) $row['g_slug']),
            'play_mode' => $this->games->playMode((string) $row['g_slug']),
        ];
    }
}

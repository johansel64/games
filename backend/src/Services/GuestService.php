<?php

declare(strict_types=1);

namespace GameHub\Services;

use GameHub\ApiException;
use GameHub\Http\Request;
use GameHub\Support\Validator;
use PDO;

final class GuestService
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    /**
     * Identifica al invitado por su token secreto. Devuelve null si no existe.
     *
     * @return array{id:int, nickname:string, avatar:string}|null
     */
    public function findByToken(?string $token): ?array
    {
        $clean = Validator::token($token);
        if ($clean === null) {
            return null;
        }
        $stmt = $this->pdo->prepare('SELECT id, nickname, avatar FROM guest_players WHERE token_hash = ? LIMIT 1');
        $stmt->execute([hash('sha256', $clean)]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        return [
            'id' => (int) $row['id'],
            'nickname' => (string) $row['nickname'],
            'avatar' => (string) $row['avatar'],
        ];
    }

    /**
     * @return array{id:int, nickname:string, avatar:string}
     */
    public function requireGuest(Request $request): array
    {
        $token = $request->header('x-guest-token');
        $guest = $this->findByToken($token);
        if ($guest === null) {
            throw new ApiException(401, 'GUEST_REQUIRED', 'Tu sesión de invitado no es válida. Vuelve a entrar a la sala.');
        }
        // Actualiza presencia de forma perezosa (como máximo una escritura cada 5 minutos).
        $stmt = $this->pdo->prepare(
            'UPDATE guest_players SET last_seen_at = NOW()
             WHERE id = ? AND last_seen_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE)'
        );
        $stmt->execute([$guest['id']]);
        return $guest;
    }

    /**
     * Reutiliza la identidad del navegador si el token es válido o crea una nueva.
     * Devuelve el token en claro solo cuando se crea un invitado nuevo.
     *
     * @return array{guest: array{id:int, nickname:string, avatar:string}, token: ?string}
     */
    public function resolveOrCreate(?string $rawToken, string $nickname, string $avatar): array
    {
        $existing = $this->findByToken($rawToken);
        if ($existing !== null) {
            $stmt = $this->pdo->prepare(
                'UPDATE guest_players SET nickname = ?, avatar = ?, last_seen_at = NOW() WHERE id = ?'
            );
            $stmt->execute([$nickname, $avatar, $existing['id']]);
            $existing['nickname'] = $nickname;
            $existing['avatar'] = $avatar;
            return ['guest' => $existing, 'token' => null];
        }

        $token = bin2hex(random_bytes(32));
        $stmt = $this->pdo->prepare(
            'INSERT INTO guest_players (token_hash, nickname, avatar, created_at, last_seen_at)
             VALUES (?, ?, ?, NOW(), NOW())'
        );
        $stmt->execute([hash('sha256', $token), $nickname, $avatar]);
        $id = (int) $this->pdo->lastInsertId();
        return [
            'guest' => ['id' => $id, 'nickname' => $nickname, 'avatar' => $avatar],
            'token' => $token,
        ];
    }
}

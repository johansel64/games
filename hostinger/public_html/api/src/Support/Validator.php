<?php

declare(strict_types=1);

namespace GameHub\Support;

use GameHub\ApiException;

final class Validator
{
    public static function nickname(mixed $value): string
    {
        if (!is_string($value)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Escribe un apodo para jugar.', ['field' => 'nickname']);
        }
        $nickname = trim((string) preg_replace('/\s+/u', ' ', $value));
        $length = mb_strlen($nickname, 'UTF-8');
        if ($length < 2 || $length > 16) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'El apodo debe tener entre 2 y 16 caracteres.', ['field' => 'nickname']);
        }
        if (!preg_match('/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u', $nickname)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Usa solo letras, números, espacios, punto, guion o guion bajo.', ['field' => 'nickname']);
        }
        return $nickname;
    }

    public static function avatar(mixed $value): string
    {
        if (!is_string($value) || !array_key_exists($value, Constants::AVATARS)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Elige uno de los avatares disponibles.', ['field' => 'avatar']);
        }
        return $value;
    }

    public static function roomCode(string $value): string
    {
        $code = strtoupper(trim($value));
        if (!preg_match('/^[A-HJ-NP-Z2-9]{6}$/', $code)) {
            throw new ApiException(404, 'ROOM_NOT_FOUND', 'No encontramos una sala con ese código.');
        }
        return $code;
    }

    public static function clientMoveId(mixed $value): string
    {
        if (!is_string($value) || !preg_match('/^[A-Za-z0-9_-]{8,64}$/', $value)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Identificador de jugada inválido.', ['field' => 'client_move_id']);
        }
        return $value;
    }

    public static function integer(mixed $value, string $field, int $min, int $max): int
    {
        if (is_int($value)) {
            $int = $value;
        } elseif (is_string($value) && preg_match('/^-?\d+$/', $value)) {
            $int = (int) $value;
        } else {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Valor numérico inválido.', ['field' => $field]);
        }
        if ($int < $min || $int > $max) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Valor fuera de rango.', ['field' => $field]);
        }
        return $int;
    }

    public static function token(?string $token): ?string
    {
        if ($token === null) {
            return null;
        }
        $token = trim($token);
        return preg_match('/^[a-f0-9]{64}$/', $token) ? $token : null;
    }

    public static function reactionEmoji(mixed $value): string
    {
        if (!is_string($value) || !in_array($value, Constants::REACTION_EMOJIS, true)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Esa reacción no está disponible.');
        }
        return $value;
    }

    public static function reactionPhrase(mixed $value): string
    {
        if (!is_string($value) || !in_array($value, Constants::REACTION_PHRASES, true)) {
            throw new ApiException(422, 'VALIDATION_ERROR', 'Ese mensaje rápido no está disponible.');
        }
        return $value;
    }

    public static function cleanText(mixed $value, string $field, string $label, int $min, int $max): string
    {
        if (!is_string($value)) {
            throw new ApiException(422, 'VALIDATION_ERROR', "Escribe {$label}.", ['field' => $field]);
        }
        $text = trim((string) preg_replace('/\s+/u', ' ', $value));
        $length = mb_strlen($text, 'UTF-8');
        if ($length < $min || $length > $max) {
            throw new ApiException(422, 'VALIDATION_ERROR', "{$label} debe tener entre {$min} y {$max} caracteres.", ['field' => $field]);
        }
        if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $text)) {
            throw new ApiException(422, 'VALIDATION_ERROR', "{$label} contiene caracteres no permitidos.", ['field' => $field]);
        }
        return $text;
    }
}

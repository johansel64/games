<?php

declare(strict_types=1);

namespace GameHub\Support;

final class Constants
{
    /** Avatares disponibles: clave estable -> emoji. */
    public const AVATARS = [
        'zorro' => '🦊',
        'panda' => '🐼',
        'rana' => '🐸',
        'pulpo' => '🐙',
        'leon' => '🦁',
        'tigre' => '🐯',
        'koala' => '🐨',
        'pinguino' => '🐧',
        'unicornio' => '🦄',
        'mono' => '🐵',
        'perro' => '🐶',
        'gato' => '🐱',
    ];

    /** Reacciones rápidas permitidas (nunca chat libre). */
    public const REACTION_EMOJIS = ['😂', '😍', '🔥', '👏', '😱', '🎉', '🤔', '❤️'];

    public const REACTION_PHRASES = [
        '¡Vamos!',
        '¡Buena jugada!',
        '¡Qué risa!',
        'Ay, no...',
        '¡Suerte!',
        '¡Gané!',
        'Gracias',
        'Wow',
    ];

    public const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    public const ROOM_CODE_LENGTH = 6;

    /** Segundos de inactividad para considerar que una sala expiró. */
    public const LOBBY_TTL_SECONDS = 10800;   // 3 horas
    public const GAME_TTL_SECONDS = 21600;    // 6 horas
    public const CLOSED_TTL_SECONDS = 900;    // 15 minutos (para avisar "sala cerrada")
    public const CHALLENGE_TTL_SECONDS = 604800; // 7 días para retos instantáneos asíncronos
    public const PRESENCE_ONLINE_SECONDS = 25;
}

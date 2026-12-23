<?php

declare(strict_types=1);

namespace GameHub\Http;

final class Response
{
    /** @param array<string, mixed> $payload */
    public static function send(array $payload, int $status = 200): never
    {
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
            header('X-Content-Type-Options: nosniff');
            header('Referrer-Policy: same-origin');
            header('X-Frame-Options: DENY');
            header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
        }
        $json = json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        );
        if ($json === false) {
            http_response_code(500);
            $json = '{"ok":false,"error":{"code":"ENCODING_ERROR","message":"No se pudo generar la respuesta."}}';
        }
        echo $json;
        exit;
    }

    /** @param array<string, mixed> $data */
    public static function success(array $data, int $status = 200): never
    {
        self::send(['ok' => true, 'data' => $data], $status);
    }
}

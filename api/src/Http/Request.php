<?php

declare(strict_types=1);

namespace GameHub\Http;

use GameHub\ApiException;

final class Request
{
    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $body
     * @param array<string, string> $headers
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query,
        public readonly array $body,
        public readonly array $headers,
        public readonly string $ip,
    ) {
    }

    public static function fromGlobals(): self
    {
        $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $uriPath = (string) (parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/');
        $path = rawurldecode($uriPath);

        // La API vive bajo /api. El frontend y el backend comparten origen.
        if ($path === '/api' || str_starts_with($path, '/api/')) {
            $path = substr($path, 4);
        }
        if ($path === '' || $path === false) {
            $path = '/';
        }
        if ($path !== '/') {
            $path = rtrim($path, '/');
        }
        if ($path === '') {
            $path = '/';
        }

        $headers = [];
        if (function_exists('getallheaders')) {
            $rawHeaders = getallheaders();
            if (is_array($rawHeaders)) {
                foreach ($rawHeaders as $name => $value) {
                    $headers[strtolower((string) $name)] = (string) $value;
                }
            }
        }
        foreach ($_SERVER as $key => $value) {
            if (str_starts_with((string) $key, 'HTTP_') && is_string($value)) {
                $name = strtolower(str_replace('_', '-', substr((string) $key, 5)));
                if (!isset($headers[$name])) {
                    $headers[$name] = $value;
                }
            }
        }
        if (isset($_SERVER['CONTENT_TYPE']) && is_string($_SERVER['CONTENT_TYPE'])) {
            $headers['content-type'] = $_SERVER['CONTENT_TYPE'];
        }

        $rawBody = file_get_contents('php://input');
        if ($rawBody === false) {
            $rawBody = '';
        }
        $body = [];
        if (trim($rawBody) !== '') {
            if (strlen($rawBody) > 65536) {
                throw new ApiException(413, 'PAYLOAD_TOO_LARGE', 'La solicitud es demasiado grande.');
            }
            try {
                $decoded = json_decode($rawBody, true, 32, JSON_THROW_ON_ERROR);
            } catch (\JsonException) {
                throw new ApiException(400, 'INVALID_JSON', 'El cuerpo de la solicitud no es JSON válido.');
            }
            if (!is_array($decoded) || (array_is_list($decoded) && $decoded !== [])) {
                throw new ApiException(400, 'INVALID_JSON', 'El cuerpo debe ser un objeto JSON.');
            }
            /** @var array<string, mixed> $decoded */
            $body = $decoded;
        }

        return new self(
            $method,
            $path,
            $_GET,
            $body,
            $headers,
            (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'),
        );
    }

    public function header(string $name): ?string
    {
        $value = $this->headers[strtolower($name)] ?? null;
        return $value === null || $value === '' ? null : trim($value);
    }

    public function queryString(string $key, ?string $default = null): ?string
    {
        $value = $this->query[$key] ?? null;
        return is_string($value) ? $value : $default;
    }

    public function queryInt(string $key, int $default = 0): int
    {
        $value = $this->query[$key] ?? null;
        if (is_string($value) && ctype_digit($value)) {
            return (int) $value;
        }
        if (is_int($value)) {
            return $value;
        }
        return $default;
    }
}

<?php

declare(strict_types=1);

namespace GameHub;

use RuntimeException;

final class Config
{
    /** @param array<string, mixed> $data */
    private function __construct(private readonly array $data)
    {
    }

    public static function load(string $backendDir): self
    {
        $candidates = [];
        $env = getenv('GAMEHUB_CONFIG');
        if (is_string($env) && $env !== '') {
            $candidates[] = $env;
        }
        // Desarrollo local: backend/config/config.local.php
        $candidates[] = $backendDir . '/config/config.local.php';
        // Producción (Hostinger): gamehub-config.php junto a public_html (dos niveles sobre api/)
        $candidates[] = dirname($backendDir, 2) . '/gamehub-config.php';
        // Variante si la API se instala como backend/ y la configuración queda en la raíz del proyecto.
        $candidates[] = dirname($backendDir) . '/gamehub-config.php';

        $path = null;
        foreach ($candidates as $candidate) {
            if (is_file($candidate)) {
                $path = $candidate;
                break;
            }
        }
        if ($path === null) {
            throw new RuntimeException('No se encontró la configuración de Game Hub.');
        }

        /** @var mixed $data */
        $data = require $path;
        if (!is_array($data)) {
            throw new RuntimeException('La configuración de Game Hub no es válida.');
        }

        $config = new self($data);
        $config->validate();
        return $config;
    }

    private function validate(): void
    {
        $db = $this->data['db'] ?? null;
        if (!is_array($db)) {
            throw new RuntimeException('Falta la sección db en la configuración.');
        }
        foreach (['host', 'name', 'user'] as $key) {
            if (!isset($db[$key]) || !is_string($db[$key]) || $db[$key] === '') {
                throw new RuntimeException("Falta db.{$key} en la configuración.");
            }
        }
        $secret = $this->data['app_secret'] ?? '';
        if (!is_string($secret) || strlen($secret) < 32) {
            throw new RuntimeException('app_secret debe tener al menos 32 caracteres.');
        }
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $segments = explode('.', $key);
        $value = $this->data;
        foreach ($segments as $segment) {
            if (!is_array($value) || !array_key_exists($segment, $value)) {
                return $default;
            }
            $value = $value[$segment];
        }
        return $value;
    }

    /** @return array<string, mixed> */
    public function db(): array
    {
        /** @var array<string, mixed> $db */
        $db = $this->data['db'];
        return $db;
    }

    public function appSecret(): string
    {
        return (string) $this->data['app_secret'];
    }

    public function debug(): bool
    {
        return (bool) ($this->data['debug'] ?? false);
    }
}

<?php

declare(strict_types=1);

namespace GameHub\Controllers;

use GameHub\Http\Request;
use GameHub\Services\ChallengeService;
use GameHub\Services\GuestService;

final class ChallengeController
{
    public function __construct(
        private readonly ChallengeService $challenges,
        private readonly GuestService $guests,
    ) {
    }

    /** @return array<string, mixed> */
    public function create(Request $request): array
    {
        return $this->challenges->create($request, $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function show(Request $request, array $params): array
    {
        return $this->challenges->publicSnapshot($params['code'] ?? '', $request->header('x-guest-token'));
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function join(Request $request, array $params): array
    {
        return $this->challenges->join($request, $params['code'] ?? '', $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function submitScore(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->challenges->submitScore($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function close(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->challenges->close($params['code'] ?? '', $guest['id']);
    }
}

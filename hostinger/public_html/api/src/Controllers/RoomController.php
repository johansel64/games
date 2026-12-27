<?php

declare(strict_types=1);

namespace GameHub\Controllers;

use GameHub\Http\Request;
use GameHub\Services\GuestService;
use GameHub\Services\RoomService;

final class RoomController
{
    public function __construct(
        private readonly RoomService $rooms,
        private readonly GuestService $guests,
    ) {
    }

    /** @return array<string, mixed> */
    public function create(Request $request): array
    {
        return $this->rooms->createRoom($request, $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function preview(Request $request, array $params): array
    {
        return $this->rooms->preview($params['code'] ?? '');
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function tv(Request $request, array $params): array
    {
        return $this->rooms->tvSnapshot($params['code'] ?? '');
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function join(Request $request, array $params): array
    {
        return $this->rooms->join($request, $params['code'] ?? '', $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function state(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        $after = array_key_exists('after_reaction_id', $request->query)
            ? max(0, $request->queryInt('after_reaction_id', 0))
            : null;
        return $this->rooms->stateForGuest($params['code'] ?? '', $guest['id'], $after);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function kick(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->kick($params['code'] ?? '', $guest['id'], $request->body['player_id'] ?? null);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function start(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->start($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function rematch(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->rematch($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function restart(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->restart($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function lobby(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->backToLobby($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function close(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->close($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function leave(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->leave($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function mode(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->setMode($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function team(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->setTeam($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function settings(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->updateSettings($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function leagueNext(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->leagueNext($params['code'] ?? '', $guest['id']);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function bot(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->setBot($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function changeGame(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->changeGame($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function addQuestion(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->addQuestion($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function deleteQuestion(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        $questionId = (int) ($params['question_id'] ?? 0);
        return $this->rooms->deleteQuestion($params['code'] ?? '', $guest['id'], $questionId);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function reaction(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        return $this->rooms->addReaction($params['code'] ?? '', $guest['id'], $request->body);
    }

    /**
     * @param array<string, string> $params
     * @return array<string, mixed>
     */
    public function gameAction(Request $request, array $params): array
    {
        $guest = $this->guests->requireGuest($request);
        $code = $params['code'] ?? '';
        $this->rooms->advanceTimersBeforeAction($code);
        $this->rooms->gameAction($code, $guest['id'], $request->body);
        $this->rooms->playBotTurn($code);
        return $this->rooms->snapshot($code, $guest['id']);
    }
}

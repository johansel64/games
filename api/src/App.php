<?php

declare(strict_types=1);

namespace GameHub;

use GameHub\Controllers\CatalogController;
use GameHub\Controllers\ChallengeController;
use GameHub\Controllers\RoomController;
use GameHub\Http\Request;
use GameHub\Http\Router;
use GameHub\Services\ChallengeService;
use GameHub\Services\GameService;
use GameHub\Services\GuestService;
use GameHub\Services\RoomService;
use GameHub\Games\GameRegistry;
use GameHub\Support\RateLimiter;
use PDO;

final class App
{
    private Router $router;

    public function __construct(private readonly Config $config, PDO $pdo)
    {
        $this->router = new Router();

        $registry = new GameRegistry();
        $guests = new GuestService($pdo);
        $games = new GameService($pdo, $registry);
        $limiter = new RateLimiter($pdo, $config->appSecret());
        $rooms = new RoomService($pdo, $config, $guests, $games, $limiter);
        $challenges = new ChallengeService($pdo, $config, $guests, $games, $limiter);

        $catalog = new CatalogController($pdo, $rooms);
        $room = new RoomController($rooms, $guests);
        $challenge = new ChallengeController($challenges, $guests);

        $r = $this->router;
        $r->add('GET', '/health', fn (Request $req): array => $catalog->health());
        $r->add('GET', '/games', fn (Request $req): array => $catalog->games());

        $r->add('POST', '/challenges', fn (Request $req): array => $challenge->create($req));
        $r->add('GET', '/challenges/{code}', fn (Request $req, array $p): array => $challenge->show($req, $p));
        $r->add('POST', '/challenges/{code}/join', fn (Request $req, array $p): array => $challenge->join($req, $p));
        $r->add('POST', '/challenges/{code}/scores', fn (Request $req, array $p): array => $challenge->submitScore($req, $p));
        $r->add('POST', '/challenges/{code}/close', fn (Request $req, array $p): array => $challenge->close($req, $p));

        $r->add('POST', '/rooms', fn (Request $req): array => $room->create($req));
        $r->add('GET', '/rooms/{code}/preview', fn (Request $req, array $p): array => $room->preview($req, $p));
        $r->add('GET', '/rooms/{code}/tv', fn (Request $req, array $p): array => $room->tv($req, $p));
        $r->add('POST', '/rooms/{code}/join', fn (Request $req, array $p): array => $room->join($req, $p));
        $r->add('GET', '/rooms/{code}/state', fn (Request $req, array $p): array => $room->state($req, $p));
        $r->add('POST', '/rooms/{code}/kick', fn (Request $req, array $p): array => $room->kick($req, $p));
        $r->add('POST', '/rooms/{code}/start', fn (Request $req, array $p): array => $room->start($req, $p));
        $r->add('POST', '/rooms/{code}/rematch', fn (Request $req, array $p): array => $room->rematch($req, $p));
        $r->add('POST', '/rooms/{code}/restart', fn (Request $req, array $p): array => $room->restart($req, $p));
        $r->add('POST', '/rooms/{code}/lobby', fn (Request $req, array $p): array => $room->lobby($req, $p));
        $r->add('POST', '/rooms/{code}/close', fn (Request $req, array $p): array => $room->close($req, $p));
        $r->add('POST', '/rooms/{code}/leave', fn (Request $req, array $p): array => $room->leave($req, $p));
        $r->add('POST', '/rooms/{code}/mode', fn (Request $req, array $p): array => $room->mode($req, $p));
        $r->add('POST', '/rooms/{code}/team', fn (Request $req, array $p): array => $room->team($req, $p));
        $r->add('POST', '/rooms/{code}/settings', fn (Request $req, array $p): array => $room->settings($req, $p));
        $r->add('POST', '/rooms/{code}/league/next', fn (Request $req, array $p): array => $room->leagueNext($req, $p));
        $r->add('POST', '/rooms/{code}/bot', fn (Request $req, array $p): array => $room->bot($req, $p));
        $r->add('POST', '/rooms/{code}/game', fn (Request $req, array $p): array => $room->changeGame($req, $p));
        $r->add('POST', '/rooms/{code}/questions', fn (Request $req, array $p): array => $room->addQuestion($req, $p));
        $r->add('DELETE', '/rooms/{code}/questions/{question_id}', fn (Request $req, array $p): array => $room->deleteQuestion($req, $p));
        $r->add('POST', '/rooms/{code}/reactions', fn (Request $req, array $p): array => $room->reaction($req, $p));
        $r->add('POST', '/rooms/{code}/game/action', fn (Request $req, array $p): array => $room->gameAction($req, $p));
    }

    /** @return array<string, mixed> */
    public function handle(Request $request): array
    {
        $result = $this->router->dispatch($request);
        /** @var array<string, mixed> $result */
        return is_array($result) ? $result : ['result' => $result];
    }

    public function config(): Config
    {
        return $this->config;
    }
}

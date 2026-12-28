<?php

declare(strict_types=1);

namespace GameHub\Games;

use GameHub\ApiException;

final class GameRegistry
{
    /** @var array<string, GameEngine> */
    private array $engines = [];

    public function __construct()
    {
        foreach ([
            new TicTacToeEngine(),
            new ConnectFourEngine(),
            new RockPaperScissorsEngine(),
            new TriviaEngine(),
            new MemoryEngine(),
            new CheckersEngine(),
            new ChessEngine(),
            new MinesweeperEngine(),
            new GuessWhoEngine(),
            new DrawGuessEngine(),
            new WordChainEngine(),
            new HangmanEngine(),
            new CharadesEngine(),
            new TelephoneEngine(),
            new WhoAmIEngine(),
            new BingoEngine(),
        ] as $engine) {
            $this->engines[$engine->slug()] = $engine;
        }
    }

    public function forSlug(string $slug): GameEngine
    {
        if (!isset($this->engines[$slug])) {
            throw new ApiException(422, 'GAME_UNAVAILABLE', 'Ese juego no está disponible todavía.');
        }
        return $this->engines[$slug];
    }

    public function has(string $slug): bool
    {
        return isset($this->engines[$slug]);
    }
}

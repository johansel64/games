<?php

declare(strict_types=1);

/**
 * Pruebas unitarias de la IA (botAction) de los juegos compatibles con "Jugar solo contra la IA".
 *
 * Uso: php tests/bot-engines.php
 */

require dirname(__DIR__) . '/backend/src/bootstrap.php';

use GameHub\Games\BotDifficulty;
use GameHub\Games\CheckersEngine;
use GameHub\Games\ConnectFourEngine;
use GameHub\Games\GameModes;
use GameHub\Games\GuessWhoEngine;
use GameHub\Games\HangmanEngine;
use GameHub\Games\MemoryEngine;
use GameHub\Games\RockPaperScissorsEngine;
use GameHub\Games\TicTacToeEngine;
use GameHub\Games\TriviaEngine;
use GameHub\Games\WordChainEngine;

$passed = 0;
$failed = 0;

function check(bool $condition, string $message): void
{
    global $passed, $failed;
    if ($condition) {
        $passed++;
        echo "  ✓ {$message}\n";
    } else {
        $failed++;
        echo "  ✗ {$message}\n";
    }
}

function sampleUntil(callable $callback, callable $predicate, int $attempts = 400): bool
{
    for ($i = 0; $i < $attempts; $i++) {
        if ($predicate($callback())) {
            return true;
        }
    }
    return false;
}

echo "\nIA · motores compatibles\n\n";

// Matriz de soporte
$expectedBotGames = [
    'tres-en-raya',
    'cuatro-en-linea',
    'damas',
    'ajedrez',
    'piedra-papel-tijera',
    'memoria',
    'adivina-quien',
    'palabras',
    'ahorcado',
    'trivia-familiar',
];
check(GameModes::BOT_GAMES === $expectedBotGames, 'la lista de juegos con IA es la esperada');
check(GameModes::supportsBot('tres-en-raya') && !GameModes::supportsBot('charadas'), 'supportsBot distingue juegos compatibles');
check(!GameModes::supportsBot('telefono-descompuesto') && !GameModes::supportsBot('quien-soy'), 'juegos sin IA quedan fuera');
check(
    BotDifficulty::normalize('hard') === BotDifficulty::HARD
        && BotDifficulty::normalize('raro') === BotDifficulty::NORMAL
        && BotDifficulty::isValid('easy')
        && !BotDifficulty::isValid('imposible'),
    'Dificultad: normaliza valores válidos y usa normal por defecto'
);

// Tres en raya · bloquea y gana
$ttt = new TicTacToeEngine();
check($ttt->supportsBot(), 'Tres en raya soporta IA');
$state = $ttt->initState([1, 2], [], 1000);
check($ttt->botAction($state, 2, 1000) === null, 'Tres en raya: bot no actúa si no es su turno');
$blockState = $state;
$blockState['board'] = [1, 1, null, null, 2, null, null, null, null];
$blockState['turn_player_id'] = 2;
check(
    sampleUntil(
        fn () => $ttt->botAction($blockState, 2, 1000),
        fn ($action) => is_array($action) && $action['type'] === 'move' && $action['index'] === 2
    ) || sampleUntil(
        fn () => $ttt->botAction($blockState, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['index'] === 2
    ),
    'Tres en raya: a veces bloquea la línea rival (Normal/Difícil)'
);
$winState = $state;
$winState['board'] = [2, 2, null, 1, null, null, 1, null, null];
$winState['turn_player_id'] = 2;
check(
    sampleUntil(
        fn () => $ttt->botAction($winState, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['index'] === 2
    ),
    'Tres en raya: completa su línea para ganar'
);
$freshTtt = $ttt->initState([1, 2], [], 1000);
$freshTtt['turn_player_id'] = 2;
$easyAction = $ttt->botAction($freshTtt, 2, 1000, BotDifficulty::EASY);
check(
    is_array($easyAction) && $easyAction['type'] === 'move' && $easyAction['index'] >= 0 && $easyAction['index'] <= 8,
    'Tres en raya fácil: elige una casilla libre'
);
check(
    sampleUntil(
        fn () => $ttt->botAction($freshTtt, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['index'] === 4
    ),
    'Tres en raya difícil: muchas veces abre por el centro'
);
check(
    sampleUntil(
        fn () => $ttt->botAction($blockState, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['index'] === 2
    ),
    'Tres en raya difícil: bloquea la línea rival'
);
$easyBlunders = 0;
for ($i = 0; $i < 60; $i++) {
    $sample = $ttt->botAction($blockState, 2, 1000, BotDifficulty::EASY);
    if (is_array($sample) && $sample['index'] !== 2) {
        $easyBlunders++;
    }
}
check($easyBlunders > 10, 'Tres en raya fácil: suele fallar y deja pasar oportunidades');

// Cuatro en línea · bloquea y gana
$c4 = new ConnectFourEngine();
check($c4->supportsBot(), 'Cuatro en línea soporta IA');
$state = $c4->initState([1, 2], [], 1000);
$state['turn_player_id'] = 2;
$state['board'] = array_fill(0, 42, null);
for ($col = 0; $col < 3; $col++) {
    $state['board'][5 * 7 + $col] = 1;
}
check(
    sampleUntil(
        fn () => $c4->botAction($state, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['type'] === 'move' && $action['column'] === 3
    ),
    'Cuatro en línea: bloquea 3 en raya rival'
);
$state['board'] = array_fill(0, 42, null);
for ($col = 0; $col < 3; $col++) {
    $state['board'][5 * 7 + $col] = 2;
}
check(
    sampleUntil(
        fn () => $c4->botAction($state, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['type'] === 'move' && $action['column'] === 3
    ),
    'Cuatro en línea: remata su línea ganadora'
);
$fresh = $c4->initState([1, 2], [], 1000);
$fresh['turn_player_id'] = 2;
$action = $c4->botAction($fresh, 2, 1000);
check(is_array($action) && $action['column'] >= 0 && $action['column'] <= 6, 'Cuatro en línea: elige columna legal al inicio');
$easyC4 = $c4->botAction($fresh, 2, 1000, BotDifficulty::EASY);
check(
    is_array($easyC4) && $easyC4['type'] === 'move' && $easyC4['column'] >= 0 && $easyC4['column'] <= 6,
    'Cuatro en línea fácil: elige una columna legal'
);
$state['board'] = array_fill(0, 42, null);
for ($col = 0; $col < 3; $col++) {
    $state['board'][5 * 7 + $col] = 1;
}
$normalC4Misses = 0;
for ($i = 0; $i < 60; $i++) {
    $sample = $c4->botAction($state, 2, 1000, BotDifficulty::NORMAL);
    if (is_array($sample) && $sample['column'] !== 3) {
        $normalC4Misses++;
    }
}
check($normalC4Misses > 8, 'Cuatro en línea normal: a veces no bloquea (nivel asequible)');

// Damas · prefiere captura y devuelve movimiento legal
$checkers = new CheckersEngine();
check($checkers->supportsBot(), 'Damas soporta IA');
$state = $checkers->initState([1, 2], [], 1000);
check($checkers->botAction($state, 2, 1000) === null, 'Damas: bot no actúa fuera de turno');
$state['board'] = array_fill(0, 64, null);
$state['board'][10] = ['p' => 2, 'k' => false]; // fila 1, col 2
$state['board'][19] = ['p' => 1, 'k' => false]; // fila 2, col 3 (comida)
$state['board'][28] = null; // fila 3, col 4 (destino)
$state['turn_player_id'] = 2;
$state['forced_piece_index'] = null;
$action = $checkers->botAction($state, 2, 1000, BotDifficulty::HARD);
check(
    is_array($action) && $action['type'] === 'move' && $action['from'] === 10 && $action['to'] === 28,
    'Damas: el bot elige la captura obligatoria'
);
$legalAfter = $checkers->handleAction($state, 2, $action, 1000);
check($legalAfter['board'][28]['p'] === 2 && $legalAfter['board'][19] === null, 'Damas: la acción del bot es válida');
$hardCheckers = $checkers->botAction($state, 2, 1000, BotDifficulty::HARD);
check(
    is_array($hardCheckers) && $hardCheckers['from'] === 10 && $hardCheckers['to'] === 28,
    'Damas difícil: elige la captura obligatoria'
);
$easyCheckers = $checkers->botAction($state, 2, 1000, BotDifficulty::EASY);
check(
    is_array($easyCheckers) && $easyCheckers['from'] === 10 && $easyCheckers['to'] === 28,
    'Damas fácil: devuelve un movimiento legal (captura obligatoria)'
);

// Piedra, papel o tijera
$rps = new RockPaperScissorsEngine();
check($rps->supportsBot(), 'Piedra, papel o tijera soporta IA');
$state = $rps->initState([1, 2], [], 1000);
$action = $rps->botAction($state, 1, 1000);
check(is_array($action) && $action['type'] === 'choose' && in_array($action['choice'], RockPaperScissorsEngine::CHOICES, true), 'RPS: elige una opción válida');
$state = $rps->handleAction($state, 1, $action, 1000);
check($rps->botAction($state, 1, 1000) === null, 'RPS: no elige dos veces en la misma ronda');
$resolved = $rps->handleAction($state, 2, ['type' => 'choose', 'choice' => 'piedra'], 1000);
check(
    $resolved['phase'] === 'reveal' && is_array($resolved['history'] ?? null) && count($resolved['history']) === 1,
    'RPS: guarda el historial de rondas para la IA difícil'
);
$state = $rps->initState([1, 2], [], 1000);
$hardRps = $rps->botAction($state, 1, 1000, BotDifficulty::HARD);
check(
    is_array($hardRps) && $hardRps['type'] === 'choose' && in_array($hardRps['choice'], RockPaperScissorsEngine::CHOICES, true),
    'RPS difícil: elige una opción válida'
);

// Memoria · elige cartas legales y recuerda parejas vistas
$memory = new MemoryEngine();
check($memory->supportsBot(), 'Memoria soporta IA');
$state = $memory->initState([1, 2], [], 1000);
$state['turn_player_id'] = 2;
$action = $memory->botAction($state, 2, 1000);
check(is_array($action) && $action['type'] === 'flip' && is_int($action['index']), 'Memoria: voltea una carta válida');
$first = $action['index'];
$state = $memory->handleAction($state, 2, $action, 1000);
$state['turn_player_id'] = 2;
$state['bot_next_action_at'] = 1900;
check($memory->botAction($state, 2, 1899) === null, 'Memoria: espera para dejar visible la primera carta de la IA');
$action2 = $memory->botAction($state, 2, 1900);
check(is_array($action2) && $action2['index'] !== $first, 'Memoria: elige una segunda carta distinta');
$state = $memory->initState([1, 2], [], 1000);
$state['matched'] = array_fill(0, 16, true);
$state['matched'][3] = false;
$state['matched'][9] = false;
$state['deck'][9]['icon'] = $state['deck'][3]['icon'];
$state['flipped'] = [];
$state['turn_player_id'] = 2;
$state['seen_cards'] = [9 => $state['deck'][9]['icon']];
check(
    sampleUntil(
        fn () => $memory->botAction($state, 2, 1000),
        fn ($action) => is_array($action) && $action['index'] === 3
    ),
    'Memoria: descubre una carta no vista'
);
$actionSample = $memory->botAction($state, 2, 1000, BotDifficulty::EASY);
check(is_array($actionSample) && in_array($actionSample['index'], [3, 9], true), 'Memoria fácil: elige una carta legal');
$state['flipped'] = [3];
$seenAction = $memory->botAction($state, 2, 1000);
check(is_array($seenAction) && $seenAction['index'] === 9, 'Memoria: empareja si recuerda la pareja');
check(
    sampleUntil(
        fn () => $memory->botAction($state, 2, 1000, BotDifficulty::HARD),
        fn ($action) => is_array($action) && $action['index'] === 9
    ),
    'Memoria difícil: empareja si recuerda la pareja'
);
$freshMemory = $memory->initState([1, 2], [], 1000);
$freshMemory['turn_player_id'] = 2;
$easyMemory = $memory->botAction($freshMemory, 2, 1000, BotDifficulty::EASY);
check(
    is_array($easyMemory) && $easyMemory['type'] === 'flip' && is_int($easyMemory['index']) && $easyMemory['index'] >= 0 && $easyMemory['index'] < 16,
    'Memoria fácil: voltea una carta legal'
);

// Adivina quién · chat humano + IA: la IA responde, pregunta y decide
$guessWho = new GuessWhoEngine();
check($guessWho->supportsBot(), 'Adivina quién soporta IA');
$state = $guessWho->initState([1, 2], [], 1000);
$state = $guessWho->handleAction($state, 1, ['type' => 'ask', 'text' => '¿Tiene gafas?', 'bank_id' => 'gafas'], 1000);
$botReply = $guessWho->botAction($state, 2, 1000);
check(is_array($botReply) && $botReply['type'] === 'answer' && is_bool($botReply['answer']), 'Adivina quién: la IA responde la pregunta humana');
$state = $guessWho->handleAction($state, 2, $botReply, 1000);
check($state['phase'] === 'deciding' && $state['history'][0]['answered_by'] === 2, 'Adivina quién: la respuesta de la IA queda registrada');
$state = $guessWho->handleAction($state, 1, ['type' => 'pass'], 1000);
$askAction = $guessWho->botAction($state, 2, 1000);
check(
    is_array($askAction) && $askAction['type'] === 'ask' && is_string($askAction['text'] ?? null) && isset($askAction['bank_id']),
    'Adivina quién: la IA formula una pregunta del banco'
);
$state = $guessWho->handleAction($state, 2, $askAction, 1000);
check($state['phase'] === 'answering' && $state['pending_question']['asker_id'] === 2, 'Adivina quién: la IA espera la respuesta humana');
$state = $guessWho->handleAction($state, 1, ['type' => 'answer', 'answer' => true], 1000);
$botDecision = $guessWho->botAction($state, 2, 1000);
check(is_array($botDecision) && in_array($botDecision['type'], ['guess', 'pass'], true), 'Adivina quién: tras la respuesta humana la IA decide');
$easyState = $guessWho->initState([1, 2], [], 1000);
$easyState['turn_player_id'] = 2;
$easyGuessAction = $guessWho->botAction($easyState, 2, 1000, BotDifficulty::EASY);
check(
    is_array($easyGuessAction) && in_array($easyGuessAction['type'], ['ask', 'guess', 'pass'], true),
    'Adivina quién fácil: devuelve una acción válida'
);

// Palabras encadenadas
$wordChain = new WordChainEngine();
check($wordChain->supportsBot(), 'Palabras encadenadas soporta IA');
$state = $wordChain->initState([1, 2], [], 1000);
$action = $wordChain->botAction($state, 1, 1000);
check(is_array($action) && $action['type'] === 'word' && is_string($action['word']), 'Palabras: devuelve una palabra');
$newState = $wordChain->handleAction($state, 1, $action, 1000);
check($newState['turn_player_id'] === 2 && $newState['last_player_id'] === 1, 'Palabras: la palabra del bot es válida');
$nextAction = $wordChain->botAction($newState, 1, 1000);
check($nextAction === null, 'Palabras: el bot espera su siguiente turno');
$hardWord = $wordChain->botAction($state, 1, 1000, BotDifficulty::HARD);
check(is_array($hardWord) && $hardWord['type'] === 'word' && is_string($hardWord['word']), 'Palabras difícil: devuelve una palabra');
$newHardState = $wordChain->handleAction($state, 1, $hardWord, 1000);
check($newHardState['turn_player_id'] === 2, 'Palabras difícil: la palabra elegida es válida');
$easyWord = $wordChain->botAction($state, 1, 1000, BotDifficulty::EASY);
check(is_array($easyWord) && $easyWord['type'] === 'word' && is_string($easyWord['word']), 'Palabras fácil: devuelve una palabra válida');

// Ahorcado
$hangman = new HangmanEngine();
check($hangman->supportsBot(), 'Ahorcado soporta IA');
$state = $hangman->initState([1, 2], [], 1000);
$action = $hangman->botAction($state, 1, 1000);
check(is_array($action) && $action['type'] === 'guess_letter' && preg_match('/^[a-zñ]$/u', $action['letter']) === 1, 'Ahorcado: propone una letra válida');
$newState = $hangman->handleAction($state, 1, $action, 1000);
check(in_array($action['letter'], $newState['guessed_letters'], true), 'Ahorcado: la letra del bot se registra');
$hardHangman = $hangman->botAction($state, 1, 1000, BotDifficulty::HARD);
check(
    is_array($hardHangman) && $hardHangman['type'] === 'guess_letter'
        && preg_match('/^[a-zñ]$/u', $hardHangman['letter']) === 1
        && !in_array($hardHangman['letter'], $state['guessed_letters'], true),
    'Ahorcado difícil: elige una letra no probada'
);
$easyHangman = $hangman->botAction($state, 1, 1000, BotDifficulty::EASY);
check(
    is_array($easyHangman) && $easyHangman['type'] === 'guess_letter'
        && preg_match('/^[a-zñ]$/u', $easyHangman['letter']) === 1
        && !in_array($easyHangman['letter'], $state['guessed_letters'], true),
    'Ahorcado fácil: elige una letra no probada'
);

// Trivia
$trivia = new TriviaEngine();
check($trivia->supportsBot(), 'Trivia familiar soporta IA');
$questions = [[
    'prompt' => '¿Cuánto es 2 + 2?',
    'options' => ['3', '4', '5', '6'],
    'correct' => 1,
]];
$state = $trivia->initState([1, 2], ['questions' => $questions], 1000);
$action = $trivia->botAction($state, 1, 1000);
check(is_array($action) && $action['type'] === 'answer' && is_int($action['choice']) && $action['choice'] >= 0 && $action['choice'] <= 3, 'Trivia: el bot elige una opción válida');
$newState = $trivia->handleAction($state, 1, $action, 1000);
check(isset($newState['answers'][1]), 'Trivia: la respuesta del bot se guarda');
check($trivia->botAction($newState, 1, 1000) === null, 'Trivia: el bot no responde dos veces la misma pregunta');
$easyTrivia = $trivia->botAction($state, 1, 1000, BotDifficulty::EASY);
check(
    is_array($easyTrivia) && $easyTrivia['type'] === 'answer' && is_int($easyTrivia['choice']) && $easyTrivia['choice'] >= 0 && $easyTrivia['choice'] <= 3,
    'Trivia fácil: elige una opción válida'
);
$hardTrivia = $trivia->botAction($state, 1, 1000, BotDifficulty::HARD);
check(
    is_array($hardTrivia) && $hardTrivia['type'] === 'answer' && is_int($hardTrivia['choice']) && $hardTrivia['choice'] >= 0 && $hardTrivia['choice'] <= 3,
    'Trivia difícil: elige una opción válida'
);

echo "\nResultado: {$passed} pruebas aprobadas, {$failed} fallidas.\n";
if ($failed > 0) {
    exit(1);
}

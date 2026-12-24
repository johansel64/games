<?php

declare(strict_types=1);

/**
 * Pruebas unitarias de la IA (botAction) de los juegos compatibles con "Jugar solo contra la IA".
 *
 * Uso: php tests/bot-engines.php
 */

require dirname(__DIR__) . '/backend/src/bootstrap.php';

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

echo "\nIA · motores compatibles\n\n";

// Matriz de soporte
$expectedBotGames = [
    'tres-en-raya',
    'cuatro-en-linea',
    'damas',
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

// Tres en raya · bloquea y gana
$ttt = new TicTacToeEngine();
check($ttt->supportsBot(), 'Tres en raya soporta IA');
$state = $ttt->initState([1, 2], [], 1000);
check($ttt->botAction($state, 2, 1000) === null, 'Tres en raya: bot no actúa si no es su turno');
$state['board'] = [1, 1, null, null, 2, null, null, null, null];
$state['turn_player_id'] = 2;
$action = $ttt->botAction($state, 2, 1000);
check(is_array($action) && $action['type'] === 'move' && $action['index'] === 2, 'Tres en raya: bloquea la línea rival');
$state['board'] = [2, 2, null, 1, null, null, 1, null, null];
$action = $ttt->botAction($state, 2, 1000);
check(is_array($action) && $action['index'] === 2, 'Tres en raya: completa su línea para ganar');

// Cuatro en línea · bloquea y gana
$c4 = new ConnectFourEngine();
check($c4->supportsBot(), 'Cuatro en línea soporta IA');
$state = $c4->initState([1, 2], [], 1000);
$state['turn_player_id'] = 2;
$state['board'] = array_fill(0, 42, null);
for ($col = 0; $col < 3; $col++) {
    $state['board'][5 * 7 + $col] = 1;
}
$action = $c4->botAction($state, 2, 1000);
check(is_array($action) && $action['type'] === 'move' && $action['column'] === 3, 'Cuatro en línea: bloquea 3 en raya rival');
$state['board'] = array_fill(0, 42, null);
for ($col = 0; $col < 3; $col++) {
    $state['board'][5 * 7 + $col] = 2;
}
$action = $c4->botAction($state, 2, 1000);
check(is_array($action) && $action['column'] === 3, 'Cuatro en línea: remata su línea ganadora');
$fresh = $c4->initState([1, 2], [], 1000);
$fresh['turn_player_id'] = 2;
$action = $c4->botAction($fresh, 2, 1000);
check(is_array($action) && $action['column'] >= 0 && $action['column'] <= 6, 'Cuatro en línea: elige columna legal al inicio');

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
$action = $checkers->botAction($state, 2, 1000);
check(
    is_array($action) && $action['type'] === 'move' && $action['from'] === 10 && $action['to'] === 28,
    'Damas: el bot elige la captura obligatoria'
);
$legalAfter = $checkers->handleAction($state, 2, $action, 1000);
check($legalAfter['board'][28]['p'] === 2 && $legalAfter['board'][19] === null, 'Damas: la acción del bot es válida');

// Piedra, papel o tijera
$rps = new RockPaperScissorsEngine();
check($rps->supportsBot(), 'Piedra, papel o tijera soporta IA');
$state = $rps->initState([1, 2], [], 1000);
$action = $rps->botAction($state, 1, 1000);
check(is_array($action) && $action['type'] === 'choose' && in_array($action['choice'], RockPaperScissorsEngine::CHOICES, true), 'RPS: elige una opción válida');
$state = $rps->handleAction($state, 1, $action, 1000);
check($rps->botAction($state, 1, 1000) === null, 'RPS: no elige dos veces en la misma ronda');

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
$action2 = $memory->botAction($state, 2, 1000);
check(is_array($action2) && $action2['index'] !== $first, 'Memoria: elige una segunda carta distinta');
$state = $memory->initState([1, 2], [], 1000);
$state['matched'] = array_fill(0, 16, true);
$state['matched'][3] = false;
$state['matched'][9] = false;
$state['deck'][9]['icon'] = $state['deck'][3]['icon'];
$state['flipped'] = [];
$state['turn_player_id'] = 2;
$state['seen_cards'] = [9 => $state['deck'][9]['icon']];
$action = $memory->botAction($state, 2, 1000);
check(is_array($action) && $action['index'] === 3, 'Memoria: prefiere descubrir una carta no vista');
$state['flipped'] = [3];
$seenAction = $memory->botAction($state, 2, 1000);
check(is_array($seenAction) && $seenAction['index'] === 9, 'Memoria: empareja si recuerda la pareja');

// Adivina quién · juega una partida completa preguntando y acusando
$guessWho = new GuessWhoEngine();
check($guessWho->supportsBot(), 'Adivina quién soporta IA');
$state = $guessWho->initState([1, 2], [], 1000);
$guard = 0;
$botAlwaysActed = true;
while ($state['phase'] !== 'finished' && $guard < 80) {
    $guard++;
    if ((int) $state['turn_player_id'] === 1) {
        $action = $guessWho->botAction($state, 1, 1000);
        if ($action === null) {
            $botAlwaysActed = false;
            break;
        }
        $state = $guessWho->handleAction($state, 1, $action, 1000);
    } else {
        // El oponente pasa el turno para que el bot juegue todas sus oportunidades.
        $state = $guessWho->handleAction($state, 2, ['type' => 'pass'], 1000);
    }
}
check($botAlwaysActed, 'Adivina quién: el bot siempre tiene una acción en su turno');
check($state['phase'] === 'finished', 'Adivina quién: la partida del bot termina');
check($state['winner_player_id'] === 1, 'Adivina quién: el bot logra acertar el personaje');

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

// Ahorcado
$hangman = new HangmanEngine();
check($hangman->supportsBot(), 'Ahorcado soporta IA');
$state = $hangman->initState([1, 2], [], 1000);
$action = $hangman->botAction($state, 1, 1000);
check(is_array($action) && $action['type'] === 'guess_letter' && preg_match('/^[a-zñ]$/u', $action['letter']) === 1, 'Ahorcado: propone una letra válida');
$newState = $hangman->handleAction($state, 1, $action, 1000);
check(in_array($action['letter'], $newState['guessed_letters'], true), 'Ahorcado: la letra del bot se registra');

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

echo "\nResultado: {$passed} pruebas aprobadas, {$failed} fallidas.\n";
if ($failed > 0) {
    exit(1);
}

<?php

declare(strict_types=1);

/**
 * Pruebas unitarias del motor de Damas para reglas que son difíciles de alcanzar por API
 * en pocos movimientos: captura múltiple, coronación durante cadena, captura obligatoria,
 * victoria por bloqueo y tablas por jugadas sin captura.
 *
 * Uso: php tests/checkers-engine.php
 */

require dirname(__DIR__) . '/backend/src/bootstrap.php';

use GameHub\ApiException;
use GameHub\Games\CheckersEngine;

$engine = new CheckersEngine();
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

/** @return array<string, mixed> */
function blankState(CheckersEngine $engine, int $first = 1, int $second = 2): array
{
    $state = $engine->initState([$first, $second], [], 1000);
    $state['board'] = array_fill(0, 64, null);
    return $state;
}

/** @return array<string, mixed> */
function move(CheckersEngine $engine, array $state, int $playerId, int $from, int $to): array
{
    return $engine->handleAction($state, $playerId, ['type' => 'move', 'from' => $from, 'to' => $to], 1000);
}

echo "\nDamas · pruebas unitarias del motor\n\n";

// 1) Captura múltiple + coronación durante la cadena
$state = blankState($engine);
$state['board'][33] = ['p' => 1, 'k' => false]; // r4c1
$state['board'][26] = ['p' => 2, 'k' => false]; // r3c2 (comida 1)
$state['board'][12] = ['p' => 2, 'k' => false]; // r1c4 (comida 2)
$state['board'][8] = ['p' => 2, 'k' => false];  // r1c0, para que el rival tenga jugadas
$state['board'][56] = ['p' => 1, 'k' => false]; // r7c0
$state = move($engine, $state, 1, 33, 19);
check($state['board'][19]['p'] === 1 && $state['board'][26] === null && $state['board'][33] === null, 'captura 33→19 retira la ficha de 26');
check($state['forced_piece_index'] === 19 && $state['turn_player_id'] === 1, 'tras comer, la misma ficha debe seguir comiendo');
check($state['phase'] === 'playing', 'la partida sigue tras la primera captura');

$blocked = false;
try {
    move($engine, $state, 1, 56, 49);
} catch (ApiException $e) {
    $blocked = $e->errorCode === 'INVALID_MOVE' && str_contains($e->getMessage(), 'misma ficha');
}
check($blocked, 'no se puede mover otra ficha durante una cadena de capturas');

$state = move($engine, $state, 1, 19, 5);
check($state['board'][5]['p'] === 1 && $state['board'][5]['k'] === true, 'al llegar a la última fila la ficha se corona');
check($state['board'][12] === null && $state['last_move']['promoted'] === true, 'segunda captura y promoción registradas');
check($state['forced_piece_index'] === null, 'la cadena termina al no haber más capturas');
check($state['turn_player_id'] === 2 && $state['phase'] === 'playing', 'el turno pasa al rival si aún tiene jugadas');

// 2) Las capturas son obligatorias
$state = blankState($engine);
$state['board'][33] = ['p' => 1, 'k' => false];
$state['board'][26] = ['p' => 2, 'k' => false];
$state['board'][42] = ['p' => 1, 'k' => false];
$state['board'][0] = ['p' => 2, 'k' => false];
$stateView = $engine->sanitizeState($state, 1);
$captureOnly = count($stateView['legal_moves']) === 1 && $stateView['legal_moves'][0]['capture'] === true && $stateView['legal_moves'][0]['to'] === 19;
check($captureOnly, 'con captura disponible solo se ofrece la captura');
$forcedError = false;
try {
    move($engine, $state, 1, 42, 35);
} catch (ApiException $e) {
    $forcedError = $e->errorCode === 'INVALID_MOVE' && str_contains($e->getMessage(), 'obligatorias');
}
check($forcedError, 'se rechaza un movimiento simple si existe una captura');

// 3) Victoria cuando el rival se queda sin movimientos
$state = blankState($engine);
$state['board'][40] = ['p' => 1, 'k' => false]; // r5c0
$state['board'][56] = ['p' => 2, 'k' => false]; // r7c0: peón rival sin salida
$state = move($engine, $state, 1, 40, 33);
check($state['phase'] === 'finished' && $state['winner_player_id'] === 1, 'gana quien deja al rival sin movimientos');
$results = $engine->results($state);
check($results[0]['outcome'] === 'win' && $results[0]['details']['reason'] === 'sin_movimientos', 'resultado de victoria por bloqueo');
check($results[1]['outcome'] === 'loss', 'el rival queda como perdedor');

// 4) Tablas tras 80 jugadas sin capturas
$state = blankState($engine);
$state['board'][40] = ['p' => 1, 'k' => false];
$state['board'][2] = ['p' => 2, 'k' => false];
$state['ply_without_capture'] = 79;
$state = move($engine, $state, 1, 40, 33);
check($state['phase'] === 'finished' && $state['is_draw'] === true, 'la partida termina en tablas tras 80 jugadas sin captura');
check($state['draw_reason'] === 'sin_capturas', 'motivo de tablas registrado');
$drawResults = $engine->results($state);
check(count($drawResults) === 2 && $drawResults[0]['outcome'] === 'draw' && $drawResults[1]['outcome'] === 'draw', 'ambos jugadores reciben empate');

// 5) La reina se desliza varias casillas y captura a distancia
$state = blankState($engine);
$state['board'][27] = ['p' => 1, 'k' => true]; // r3c3 reina
$moves = $engine->sanitizeState($state, 1)['legal_moves'];
$destinations = array_column($moves, 'to');
sort($destinations);
check(
    $destinations === [0, 6, 9, 13, 18, 20, 34, 36, 41, 45, 48, 54, 55, 63],
    'la reina se desliza por todas las casillas libres en las cuatro diagonales',
);

$state['board'][18] = ['p' => 2, 'k' => false];
$moves = $engine->sanitizeState($state, 1)['legal_moves'];
$captureTargets = array_column($moves, 'to');
sort($captureTargets);
check($captureTargets === [9, 0], 'la reina captura a distancia y puede aterrizar en cualquiera de las casillas libres posteriores');
check(
    count(array_filter($moves, static fn (array $move): bool => $move['captured'] === 18)) === 2,
    'las dos opciones de aterrizaje registran la ficha capturada',
);

// 6) Abandono en cadena: gana el rival
$state = blankState($engine);
$state['board'][33] = ['p' => 1, 'k' => false];
$state['board'][26] = ['p' => 2, 'k' => false];
$state['board'][42] = ['p' => 1, 'k' => false];
$state = $engine->onPlayerLeave($state, 2, 1000);
check($state['phase'] === 'finished' && $state['winner_player_id'] === 1 && $state['forfeited_by'] === 2, 'si el rival abandona, gana el jugador restante');

echo "\nResultado: {$passed} aprobadas, {$failed} fallidas.\n";
exit($failed > 0 ? 1 : 0);

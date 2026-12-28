<?php

declare(strict_types=1);

/**
 * Pruebas unitarias del motor Bingo familiar.
 * Uso: php tests/bingo-engine.php
 */

require dirname(__DIR__) . '/backend/src/bootstrap.php';

use GameHub\ApiException;
use GameHub\Games\BingoEngine;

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

/** @param callable(): mixed $callback */
function expectApiError(callable $callback, string $expectedCode, string $message): void
{
    try {
        $callback();
        check(false, $message . " (no lanzó error)");
    } catch (ApiException $e) {
        check($e->getCode() === $expectedCode || $e->errorCode === $expectedCode, $message . " ({$e->errorCode})");
    }
}

echo "\nBingo familiar · motor\n\n";

$engine = new BingoEngine();
check($engine->slug() === 'bingo-familiar', 'slug correcto');
check($engine->minPlayers() === 2 && $engine->maxPlayers() === 8, 'admite de 2 a 8 jugadores');
check(!$engine->supportsBot(), 'Bingo no tiene IA por ahora');
check(BingoEngine::isValidModalitiesList(['linea_horizontal', 'carton_lleno']), 'lista de modalidades válida');
check(!BingoEngine::isValidModalitiesList([]), 'lista vacía inválida');
check(!BingoEngine::isValidModalitiesList(['inventada']), 'modalidad inexistente inválida');
check(
    BingoEngine::normalizeModalities(['carton_lleno', 'diagonal', 'carton_lleno'])
        === ['linea', 'carton_lleno'],
    'normaliza modalidades antiguas a cualquier línea, sin duplicados y en orden canónico'
);
check(BingoEngine::normalizeModalities(null) === ['linea'], 'modalidad por defecto: cualquier línea');
check(count(BingoEngine::availableModalities()) === 6, 'catálogo de 6 patrones');

// Cartones
$state = $engine->initState([11, 22], ['modalities' => ['linea'], 'host_player_id' => 11], 1000);
check($state['phase'] === 'playing' && $state['host_player_id'] === 11, 'estado inicial correcto con anfitrión');
check(count($state['cards']) === 2 && count($state['cards'][11]) === 25, 'reparte un cartón de 25 casillas por jugador');
check($state['cards'][11][12] === null && $state['cards'][22][12] === null, 'la casilla central es LIBRE');
$card = $state['cards'][11];
$validColumns = true;
for ($col = 0; $col < 5; $col++) {
    $min = $col * 15 + 1;
    $max = $min + 14;
    $values = [];
    for ($row = 0; $row < 5; $row++) {
        $value = $card[$row * 5 + $col];
        if ($value === null) {
            if ($row !== 2 || $col !== 2) {
                $validColumns = false;
            }
            continue;
        }
        if ($value < $min || $value > $max) {
            $validColumns = false;
        }
        $values[] = $value;
    }
    $sorted = $values;
    sort($sorted);
    if (count(array_unique($values)) !== count($values) || $values !== $sorted) {
        $validColumns = false;
    }
}
check($validColumns, 'cada columna respeta su rango B/I/N/G/O, sin repetidos y ordenada');
$allNumbers = array_values(array_filter($card, static fn (?int $v): bool => $v !== null));
check(count($allNumbers) === 24 && count(array_unique($allNumbers)) === 24, '24 números únicos por cartón');
check($state['cards'][11] !== $state['cards'][22], 'los cartones de los jugadores son distintos');
$sanitized = $engine->sanitizeState($state, 22);
check($sanitized['your_card'] === $state['cards'][22], 'sanitize entrega el cartón propio');
check(!isset($sanitized['cards']), 'sanitize no expone los cartones ajenos');
check($sanitized['round_number'] === 1 && $sanitized['total_rounds'] === 1, 'informa ronda y total');

// Marcado
$drawnNumber = $state['cards'][11][0];
$stateDrawn = $state;
$stateDrawn['drawn'] = [$drawnNumber];
$marked = $engine->handleAction($stateDrawn, 11, ['type' => 'mark', 'index' => 0], 1000);
check($marked['marks'][11] === [0], 'se puede marcar tras salir el número');
expectApiError(
    fn () => $engine->handleAction($stateDrawn, 11, ['type' => 'mark', 'index' => 1], 1000),
    'INVALID_MOVE',
    'no se puede marcar un número que no ha salido'
);
expectApiError(
    fn () => $engine->handleAction($stateDrawn, 11, ['type' => 'mark', 'index' => 12], 1000),
    'INVALID_MOVE',
    'no se puede marcar la casilla libre'
);
expectApiError(
    fn () => $engine->handleAction($stateDrawn, 99, ['type' => 'mark', 'index' => 0], 1000),
    'INVALID_MOVE',
    'un jugador ajeno no puede marcar'
);
$unmarked = $engine->handleAction($marked, 11, ['type' => 'mark', 'index' => 0], 1000);
check($unmarked['marks'][11] === [], 'volver a tocar desmarca un número sorteado');

// Sorteo
$afterDraw = $engine->handleAction($state, 11, ['type' => 'draw'], 1000);
check(count($afterDraw['drawn']) === 1 && $afterDraw['last_number'] === $afterDraw['drawn'][0], 'el anfitrión saca un número');
check($afterDraw['last_number'] >= 1 && $afterDraw['last_number'] <= 75, 'el número sorteado está entre 1 y 75');
expectApiError(
    fn () => $engine->handleAction($afterDraw, 22, ['type' => 'draw'], 1000),
    'FORBIDDEN',
    'un invitado no puede sacar números'
);
expectApiError(
    fn () => $engine->handleAction($afterDraw, 22, ['type' => 'pause', 'paused' => true], 1000),
    'FORBIDDEN',
    'un invitado no puede pausar'
);
$paused = $engine->handleAction($afterDraw, 11, ['type' => 'pause', 'paused' => true], 1000);
check($paused['paused'] === true, 'el anfitrión pausa la partida');
expectApiError(
    fn () => $engine->handleAction($paused, 11, ['type' => 'draw'], 1000),
    'GAME_PAUSED',
    'no se puede sacar número en pausa'
);
$resumed = $engine->handleAction($paused, 11, ['type' => 'pause', 'paused' => false], 1000);
check($resumed['paused'] === false, 'el anfitrión reanuda la partida');
$auto = $engine->handleAction($resumed, 11, ['type' => 'auto', 'enabled' => true], 1000);
check($auto['auto_draw'] === true && is_int($auto['next_draw_at']), 'activa el sorteo automático');
check($engine->needsAdvance($auto, 1000 + BingoEngine::AUTO_DRAW_MS - 1) === false, 'no adelanta antes de tiempo');
check($engine->needsAdvance($auto, 1000 + BingoEngine::AUTO_DRAW_MS) === true, 'necesita avanzar al cumplirse el intervalo');
$advanced = $engine->advance($auto, 1000 + BingoEngine::AUTO_DRAW_MS);
check(is_array($advanced) && count($advanced['drawn']) === 2, 'advance saca el siguiente número automáticamente');
$pausedAuto = $engine->handleAction($auto, 11, ['type' => 'pause', 'paused' => true], 1000);
check($pausedAuto['next_draw_at'] === null && !$engine->needsAdvance($pausedAuto, 999999), 'la pausa detiene el sorteo automático');
$disabledAuto = $engine->handleAction($auto, 11, ['type' => 'auto', 'enabled' => false], 1000);
check($disabledAuto['auto_draw'] === false && $disabledAuto['next_draw_at'] === null, 'desactiva el sorteo automático');

// Sorteo completo sin repetidos
$full = $state;
for ($i = 0; $i < 75; $i++) {
    $full = $engine->handleAction($full, 11, ['type' => 'draw'], 1000 + $i);
}
check(count($full['drawn']) === 75 && count(array_unique($full['drawn'])) === 75, '75 sorteos no repiten ningún número');
check(min($full['drawn']) === 1 && max($full['drawn']) === 75, 'el bombo cubre del 1 al 75');
expectApiError(
    fn () => $engine->handleAction($full, 11, ['type' => 'draw'], 2000),
    'ALL_NUMBERS_DRAWN',
    'no se puede sortear más de 75 números'
);

// Validación de BINGO por patrón.
$patternCases = [
    'linea' => [0, 1, 2, 3, 4],
    'x' => [0, 4, 6, 8, 12, 16, 18, 20, 24],
    'l' => [0, 5, 10, 15, 20, 21, 22, 23, 24],
    't' => [0, 1, 2, 3, 4, 7, 12, 17, 22],
    'esquinas' => [0, 4, 20, 24],
    'carton_lleno' => range(0, 24),
];
foreach ($patternCases as $modality => $indices) {
    $caseState = $engine->initState([1, 2], ['modalities' => [$modality], 'host_player_id' => 1], 1000);
    $caseCard = $caseState['cards'][1];
    $needed = [];
    foreach ($indices as $idx) {
        if ($caseCard[$idx] !== null) {
            $needed[] = $caseCard[$idx];
        }
    }
    $caseState['drawn'] = array_values(array_unique($needed));
    $won = $engine->handleAction($caseState, 1, ['type' => 'bingo'], 2000);
    check($won['phase'] === 'finished' && $won['round_winners'] === [1], "gana con {$modality}");
    check(($won['scores'][1] ?? 0) === 1 && count($won['rounds_history']) === 1, "registra puntaje e historial en {$modality}");
}

$verticalLine = $engine->initState([1, 2], ['modalities' => ['linea'], 'host_player_id' => 1], 1000);
$verticalCard = $verticalLine['cards'][1];
$verticalNumbers = array_values(array_filter([$verticalCard[0], $verticalCard[5], $verticalCard[10], $verticalCard[15], $verticalCard[20]]));
$verticalLine['drawn'] = $verticalNumbers;
$verticalWin = $engine->handleAction($verticalLine, 1, ['type' => 'bingo'], 2000);
check($verticalWin['phase'] === 'finished', 'cualquier línea también acepta una columna vertical');

$diagonalLine = $engine->initState([1, 2], ['modalities' => ['linea'], 'host_player_id' => 1], 1000);
$diagonalCard = $diagonalLine['cards'][1];
$diagonalNumbers = array_values(array_filter([$diagonalCard[0], $diagonalCard[6], $diagonalCard[12], $diagonalCard[18], $diagonalCard[24]]));
$diagonalLine['drawn'] = $diagonalNumbers;
$diagonalWin = $engine->handleAction($diagonalLine, 1, ['type' => 'bingo'], 2000);
check($diagonalWin['phase'] === 'finished', 'cualquier línea también acepta una diagonal');

$fourCornersOnly = $engine->initState([1, 2], ['modalities' => ['x'], 'host_player_id' => 1], 1000);
$fourCornersCard = $fourCornersOnly['cards'][1];
$fourCornersOnly['drawn'] = array_values(array_filter([
    $fourCornersCard[0], $fourCornersCard[4], $fourCornersCard[20], $fourCornersCard[24],
]));
expectApiError(
    fn () => $engine->handleAction($fourCornersOnly, 1, ['type' => 'bingo'], 2000),
    'INVALID_BINGO',
    'cuatro esquinas por sí solas no completan una X',
);
$fourCornersOnly['modalities'] = ['carton_lleno'];
expectApiError(
    fn () => $engine->handleAction($fourCornersOnly, 1, ['type' => 'bingo'], 2000),
    'INVALID_BINGO',
    'cuatro esquinas por sí solas no completan el cartón lleno',
);

$failState = $engine->initState([1, 2], ['modalities' => ['linea', 'esquinas'], 'host_player_id' => 1], 1000);
expectApiError(
    fn () => $engine->handleAction($failState, 1, ['type' => 'bingo'], 1000),
    'INVALID_BINGO',
    'no se declara BINGO sin completar la modalidad'
);
$cardOne = $failState['cards'][1];
$failState['drawn'] = array_values(array_filter([$cardOne[0], $cardOne[1], $cardOne[2], $cardOne[3], $cardOne[4]]));
$roundDone = $engine->handleAction($failState, 1, ['type' => 'bingo'], 2000);
check($roundDone['phase'] === 'round_finished' && $roundDone['round_winners'] === [1], 'con varias modalidades pasa a ronda completada');
expectApiError(
    fn () => $engine->handleAction($roundDone, 2, ['type' => 'bingo'], 2000),
    'INVALID_MOVE',
    'no se puede declarar BINGO tras cerrar la ronda'
);
expectApiError(
    fn () => $engine->handleAction($roundDone, 2, ['type' => 'next_round'], 2000),
    'FORBIDDEN',
    'un invitado no inicia la siguiente ronda'
);
$card2Line = $roundDone['cards'][2];
$lineTwo = array_values(array_filter([$card2Line[0], $card2Line[4], $card2Line[20], $card2Line[24]]));
$roundTwo = $engine->handleAction($roundDone, 1, ['type' => 'next_round'], 2000);
check($roundTwo['phase'] === 'playing' && $roundTwo['round_index'] === 1 && $roundTwo['drawn'] === [], 'next_round reinicia números y avanza modalidad');
check($roundTwo['cards'] === $roundDone['cards'], 'los cartones se mantienen durante toda la partida');
check($roundTwo['scores'][1] === 1, 'el puntaje se conserva entre rondas');
$roundTwo['drawn'] = $lineTwo;
$wonTwo = $engine->handleAction($roundTwo, 2, ['type' => 'bingo'], 3000);
check($wonTwo['phase'] === 'finished' && $wonTwo['scores'][2] === 1, 'el segundo jugador gana la ronda final');
$results = $engine->results($wonTwo);
check(count($results) === 2 && $results[0]['position'] === 1 && $results[1]['position'] === 1, 'resultados con empate en rondas ganadas');
check($results[0]['outcome'] === 'draw', 'empate cuando ambos tienen un bingo');

// Sanitize y salida de jugador
$view = $engine->sanitizeState($wonTwo, 2);
check($view['your_card'] === $wonTwo['cards'][2] && !isset($view['cards']), 'sanitize sigue ocultando cartones ajenos al finalizar');
$stateLeave = $engine->initState([1, 2, 3], ['modalities' => ['linea'], 'host_player_id' => 1], 1000);
$left = $engine->onPlayerLeave($stateLeave, 2, 1000);
check(count($left['player_ids']) === 2 && !isset($left['cards'][2]), 'al salir un jugador se elimina su cartón');
$leftTwo = $engine->onPlayerLeave($left, 3, 1000);
check($leftTwo['phase'] === 'finished' && $leftTwo['forfeited_by'] === 3, 'si quedan menos de 2 jugadores termina la partida');

$hostLeave = $engine->initState([1, 2, 3], ['modalities' => ['diagonal', 'carton_lleno'], 'host_player_id' => 1], 1000);
$hostGone = $engine->onPlayerLeave($hostLeave, 1, 1000);
check($hostGone['host_player_id'] === 2, 'si sale el anfitrión, el siguiente jugador asume el sorteo');
$nextHost = $engine->handleAction($hostGone, 2, ['type' => 'draw'], 1000);
check(count($nextHost['drawn']) === 1, 'el nuevo anfitrión puede sacar números');

$eight = $engine->initState([1, 2, 3, 4, 5, 6, 7, 8], ['modalities' => ['linea_vertical', 'carton_lleno'], 'host_player_id' => 8], 1000);
$uniqueCards = array_unique(array_map(static fn (array $c): string => implode(',', array_map(static fn (?int $v): string => $v === null ? 'F' : (string) $v, $c)), $eight['cards']));
check(count($eight['cards']) === 8 && count($uniqueCards) === 8, '8 jugadores reciben 8 cartones únicos');
check($eight['host_player_id'] === 8, 'el anfitrión puede ser cualquier jugador de la sala');

echo "\nResultado: {$passed} pruebas aprobadas, {$failed} fallidas.\n";
if ($failed > 0) {
    exit(1);
}

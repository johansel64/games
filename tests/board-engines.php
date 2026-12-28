<?php

declare(strict_types=1);

require dirname(__DIR__) . '/backend/src/bootstrap.php';

use GameHub\ApiException;
use GameHub\Games\ChessEngine;
use GameHub\Games\MinesweeperEngine;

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

function expectInvalidMove(callable $fn, string $message): void
{
    try {
        $fn();
        check(false, $message . ' (no lanzó error)');
    } catch (ApiException $e) {
        check($e->errorCode === 'INVALID_MOVE', $message);
    }
}

function chessMove(ChessEngine $engine, array $state, int $player, int $from, int $to, ?string $promotion = null): array
{
    $action = ['type' => 'move', 'from' => $from, 'to' => $to];
    if ($promotion !== null) {
        $action['promotion'] = $promotion;
    }
    return $engine->handleAction($state, $player, $action, 1000);
}

echo "\nAjedrez · reglas y bot\n\n";
$chess = new ChessEngine();
$state = $chess->initState([1, 2], [], 1000);
$view = $chess->sanitizeState($state, 1);
check(count($view['legal_moves']) === 20, 'la posición inicial tiene 20 movimientos legales');
check($view['turn_player_id'] === 1 && !$view['in_check'], 'empieza blancas y el rey no está en jaque');
expectInvalidMove(fn () => chessMove($chess, $state, 2, 12, 28), 'no permite jugar fuera de turno');

$state = chessMove($chess, $state, 1, 52, 36);
check($state['board'][36]['t'] === 'P' && $state['en_passant'] === 44, 'el peón blanco avanza dos casillas y habilita al paso');
$state = chessMove($chess, $state, 2, 8, 16);
$state = chessMove($chess, $state, 1, 36, 28);
$state = chessMove($chess, $state, 2, 11, 27);
$epMoves = $chess->sanitizeState($state, 1)['legal_moves'];
check(
    count(array_filter($epMoves, static fn (array $move): bool => $move['from'] === 28 && $move['to'] === 19 && $move['captured'] === 27)) === 1,
    'se ofrece la captura al paso contra el peón recién avanzado',
);
$state = chessMove($chess, $state, 1, 28, 19);
check($state['board'][19]['t'] === 'P' && $state['board'][27] === null, 'la captura al paso elimina el peón correcto');

$castle = $chess->initState([1, 2], [], 1000);
$castle['board'] = array_fill(0, 64, null);
$castle['board'][60] = ['p' => 1, 't' => 'K'];
$castle['board'][63] = ['p' => 1, 't' => 'R'];
$castle['board'][4] = ['p' => 2, 't' => 'K'];
$castle['board'][7] = ['p' => 2, 't' => 'R'];
$castleMoves = $chess->sanitizeState($castle, 1)['legal_moves'];
check(
    count(array_filter($castleMoves, static fn (array $move): bool => $move['from'] === 60 && $move['to'] === 62 && $move['castle'] === 'king')) === 1,
    'se ofrece el enroque corto si el rey y las casillas están seguros',
);
$castle = chessMove($chess, $castle, 1, 60, 62);
check($castle['board'][62]['t'] === 'K' && $castle['board'][61]['t'] === 'R', 'el enroque mueve rey y torre');
check($castle['castling']['1'] === ['king' => false, 'queen' => false], 'el rey pierde ambos derechos de enroque');

$promotion = $chess->initState([1, 2], [], 1000);
$promotion['board'] = array_fill(0, 64, null);
$promotion['board'][60] = ['p' => 1, 't' => 'K'];
$promotion['board'][4] = ['p' => 2, 't' => 'K'];
$promotion['board'][8] = ['p' => 1, 't' => 'P'];
$promotions = array_values(array_filter(
    $chess->sanitizeState($promotion, 1)['legal_moves'],
    static fn (array $move): bool => $move['from'] === 8 && $move['to'] === 0,
));
$types = array_column($promotions, 'promotion');
sort($types);
check($types === ['B', 'N', 'Q', 'R'], 'se ofrecen las cuatro piezas de promoción');
$promotion = chessMove($chess, $promotion, 1, 8, 0, 'N');
check($promotion['board'][0]['t'] === 'N', 'el jugador puede elegir caballo al promocionar');

$mate = $chess->initState([1, 2], [], 1000);
$mate = chessMove($chess, $mate, 1, 53, 45); // f3
$mate = chessMove($chess, $mate, 2, 12, 28); // e5
$mate = chessMove($chess, $mate, 1, 54, 38); // g4
$mate = chessMove($chess, $mate, 2, 3, 39); // Qh4#
check($mate['phase'] === 'finished' && $mate['winner_player_id'] === 2 && $mate['end_reason'] === 'checkmate', 'detecta el mate del loco');
check($chess->results($mate)[1]['outcome'] === 'win', 'el resultado asigna la victoria al ganador del mate');

$botState = $chess->initState([1, 2], [], 1000);
$botState = chessMove($chess, $botState, 1, 52, 36); // e2-e4: ahora le toca a las negras (IA)
$botAction = $chess->botAction($botState, 2, 1000, 'hard');
check(
    is_array($botAction) && isset($botAction['from'], $botAction['to'])
        && count(array_filter(
            $chess->sanitizeState($botState, 2)['legal_moves'],
            static fn (array $move): bool => $move['from'] === $botAction['from'] && $move['to'] === $botAction['to'],
        )) > 0,
    'la IA difícil elige una jugada legal',
);

echo "\nBuscaminas · campo compartido y progreso privado\n\n";
$mines = new MinesweeperEngine();
$state = $mines->initState([11, 22, 33], [], 1000);
$hostView = $mines->sanitizeState($state, 11);
$guestView = $mines->sanitizeState($state, 22);
check(count($state['mines']) === 10 && count(array_unique($state['mines'])) === 10, 'crea diez minas distintas en el campo');
check(!array_key_exists('mines', $hostView) && !array_key_exists('mine_indices', $hostView), 'no revela posiciones de minas antes del final');
check(count($hostView['numbers']) === 0, 'no expone pistas de casillas ocultas');

$safe = null;
foreach ($state['numbers'] as $index => $number) {
    if (!in_array($index, $state['mines'], true) && $number > 0) {
        $safe = (int) $index;
        break;
    }
}
check($safe !== null, 'hay una casilla segura numerada para probar');
$state = $mines->handleAction($state, 11, ['type' => 'reveal', 'index' => $safe], 1000);
$hostView = $mines->sanitizeState($state, 11);
$guestView = $mines->sanitizeState($state, 22);
check(in_array($safe, $hostView['revealed'], true), 'revela la casilla solo en el progreso del jugador');
check(!in_array($safe, $guestView['revealed'], true), 'el rival conserva su propio tablero oculto');
check($hostView['players'][1]['revealed_count'] === null, 'el rival no ve el contador del progreso ajeno');
check($hostView['players'][1]['flag_count'] === null, 'el rival tampoco ve cuántas banderas ajenas se usaron');
check(($hostView['numbers'][(string) $safe] ?? null) === $state['numbers'][$safe], 'la pista numerada aparece al revelar');

$flagIndex = 0;
while (
    $flagIndex === $safe
    || in_array($flagIndex, $state['mines'], true)
    || in_array($flagIndex, $hostView['revealed'], true)
) {
    $flagIndex++;
}
$state = $mines->handleAction($state, 11, ['type' => 'flag', 'index' => $flagIndex], 1000);
check(in_array($flagIndex, $mines->sanitizeState($state, 11)['flags'], true), 'permite poner una bandera');
check(!in_array($flagIndex, $mines->sanitizeState($state, 22)['flags'], true), 'las banderas también son privadas');

$mineIndex = (int) $state['mines'][0];
$state = $mines->handleAction($state, 11, ['type' => 'reveal', 'index' => $mineIndex], 1000);
check($state['players']['11']['status'] === 'lost' && $state['phase'] === 'playing', 'pisar una mina elimina al jugador y deja competir a los demás');
$state = $mines->handleAction($state, 22, ['type' => 'reveal', 'index' => (int) $state['mines'][1]], 1000);
check($state['phase'] === 'finished' && $state['winner_player_id'] === 33, 'el último competidor activo gana si el resto queda eliminado');
check($mines->sanitizeState($state, 22)['mine_indices'] === $state['mines'], 'revela el campo completo al terminar');

$duel = $mines->initState([41, 42], [], 1000);
$duel = $mines->handleAction($duel, 41, ['type' => 'reveal', 'index' => (int) $duel['mines'][0]], 1000);
check($duel['phase'] === 'finished' && $duel['winner_player_id'] === 42, 'en duelo, si alguien pisa una mina gana el último superviviente');

$clear = $mines->initState([51, 52], [], 1000);
$safeIndices = array_values(array_filter(range(0, 80), static fn (int $index): bool => !in_array($index, $clear['mines'], true)));
foreach ($safeIndices as $index) {
    if ($clear['phase'] === 'finished') {
        break;
    }
    if (!in_array($index, $clear['players']['51']['revealed'], true)) {
        $clear = $mines->handleAction($clear, 51, ['type' => 'reveal', 'index' => $index], 1000);
    }
}
check($clear['phase'] === 'finished' && $clear['winner_player_id'] === 51 && $clear['end_reason'] === 'all_safe', 'despejar las 71 casillas seguras gana la partida');

$soloEasy = $mines->initState([61], ['difficulty' => 'easy'], 1000);
$soloView = $mines->sanitizeState($soloEasy, 61);
check($soloEasy['difficulty'] === 'easy' && $soloView['board_width'] === 9 && $soloView['board_height'] === 9, 'la dificultad fácil usa el tablero clásico 9×9');
$soloNormal = $mines->initState([63], ['difficulty' => 'normal'], 1000);
$soloNormalView = $mines->sanitizeState($soloNormal, 63);
check($soloNormalView['board_width'] === 16 && $soloNormalView['board_height'] === 16 && $soloNormalView['mine_count'] === 40, 'la dificultad normal usa el tablero clásico 16×16 con 40 minas');
$soloHard = $mines->initState([62], ['difficulty' => 'hard'], 1000);
$soloHardView = $mines->sanitizeState($soloHard, 62);
check($soloHardView['board_width'] === 30 && $soloHardView['board_height'] === 16 && $soloHardView['mine_count'] === 99, 'la dificultad difícil usa un campo 30×16 con 99 minas');
$soloHard = $mines->handleAction($soloHard, 62, ['type' => 'reveal', 'index' => (int) $soloHard['mines'][0]], 1000);
$soloResult = $mines->results($soloHard);
check(
    $soloHard['phase'] === 'finished' && $soloHard['end_reason'] === 'mine_hit'
        && !$soloHard['is_draw'] && $soloResult[0]['outcome'] === 'loss',
    'en solitario, pisar una mina termina la partida como derrota y no como empate',
);

echo "\nResultado: {$passed} aprobadas, {$failed} fallidas.\n";
exit($failed > 0 ? 1 : 0);

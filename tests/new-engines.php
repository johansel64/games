<?php

declare(strict_types=1);

/**
 * Pruebas unitarias de los motores nuevos: Ahorcado, Charadas, Teléfono descompuesto y ¿Quién soy?.
 * También valida que cada categoría de ¿Quién soy? sea identificable con sus preguntas.
 *
 * Uso: php tests/new-engines.php
 */

require dirname(__DIR__) . '/backend/src/bootstrap.php';

use GameHub\ApiException;
use GameHub\Games\CharadesEngine;
use GameHub\Games\HangmanEngine;
use GameHub\Games\TelephoneEngine;
use GameHub\Games\WhoAmIEngine;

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

function expectApiError(callable $fn, string $code, string $message): void
{
    try {
        $fn();
        check(false, $message . ' (no lanzó error)');
    } catch (ApiException $e) {
        check($e->errorCode === $code, $message . ' (' . $e->errorCode . ')');
    }
}

// ---------------------------------------------------------------------------
echo "\nAhorcado · motor\n\n";
$hangman = new HangmanEngine();
$state = $hangman->initState([1, 2], [], 1000);
check($state['turn_player_id'] === 1, 'empieza el jugador 1');
$view = $hangman->sanitizeState($state, 1);
check($view['word'] === null, 'la palabra no se revela al inicio');
check(substr_count($view['pattern'], '_') === $view['length'], 'el patrón oculta todas las letras');

$normalized = preg_split('//u', (string) $state['word_normalized'], -1, PREG_SPLIT_NO_EMPTY) ?: [];
$unique = array_values(array_unique($normalized));
$first = $unique[0];
$state = $hangman->handleAction($state, 1, ['type' => 'guess_letter', 'letter' => $first], 1000);
check($state['scores'][1] === HangmanEngine::LETTER_POINTS, '+10 por letra correcta');
check($state['turn_player_id'] === 1, 'acertar mantiene el turno');
$wrongLetter = 'x';
while (in_array($wrongLetter, $unique, true)) {
    $wrongLetter = chr(ord($wrongLetter) + 1);
}
$state = $hangman->handleAction($state, 1, ['type' => 'guess_letter', 'letter' => $wrongLetter], 1000);
check($state['mistakes'] === 1, 'letra incorrecta suma un fallo');
check($state['turn_player_id'] === 2, 'fallar pasa el turno');
expectApiError(
    fn () => $hangman->handleAction($state, 1, ['type' => 'guess_letter', 'letter' => 'a'], 1000),
    'INVALID_MOVE',
    'no se puede jugar fuera de turno'
);
expectApiError(
    fn () => $hangman->handleAction($state, 2, ['type' => 'guess_letter', 'letter' => $first], 1000),
    'INVALID_MOVE',
    'no se repite una letra ya probada'
);
// Completar la palabra con el jugador 2 (turno actual) acertando el resto de letras.
$remaining = array_values(array_diff($unique, [$first]));
$guessPlayer = 2;
foreach ($remaining as $letter) {
    $state = $hangman->handleAction($state, $guessPlayer, ['type' => 'guess_letter', 'letter' => $letter], 1000);
}
check($state['phase'] === 'finished', 'la palabra completada termina la partida');
check($state['end_reason'] === 'completada', 'motivo completada');
check($state['scores'][2] === count($remaining) * HangmanEngine::LETTER_POINTS + HangmanEngine::SOLVE_BONUS, 'bonus +20 por completar');
$finishedView = $hangman->sanitizeState($state, 1);
check($finishedView['word'] === $state['word'], 'la palabra se revela al terminar');
$results = $hangman->results($state);
check($results[0]['player_id'] === 2 && $results[0]['outcome'] === 'win', 'gana quien más puntos sumó');

$leaveState = $hangman->initState([1, 2], [], 1000);
$leaveState = $hangman->onPlayerLeave($leaveState, 1, 1000);
check($leaveState['phase'] === 'finished' && $leaveState['forfeited_by'] === 1, 'si sale un jugador en duelo termina por abandono');

// ---------------------------------------------------------------------------
echo "\nCharadas · motor\n\n";
$charades = new CharadesEngine();
$state = $charades->initState([1, 2, 3], [], 1000);
check($state['phase'] === 'choosing' && $state['round'] === 1 && $state['total_rounds'] === 3, 'inicia en elección con 3 rondas');
$actorView = $charades->sanitizeState($state, 1);
$guesserView = $charades->sanitizeState($state, 2);
check(count($actorView['word_options']) === 3, 'quien actúa ve 3 opciones');
check(count($guesserView['word_options']) === 0, 'los adivinadores no ven opciones');
$chosen = $state['word_options'][1];
$state = $charades->handleAction($state, 1, ['type' => 'choose_word', 'word_index' => 1], 1000);
check($state['phase'] === 'acting', 'al elegir comienza la actuación');
check($charades->sanitizeState($state, 1)['word'] === $chosen['word'], 'quien actúa ve su palabra');
check($charades->sanitizeState($state, 2)['word'] === null, 'los demás no ven la palabra durante la actuación');
expectApiError(
    fn () => $charades->handleAction($state, 1, ['type' => 'guess', 'text' => $chosen['word']], 1000),
    'INVALID_MOVE',
    'quien actúa no puede adivinar'
);
$state = $charades->handleAction($state, 2, ['type' => 'guess', 'text' => mb_strtoupper($chosen['word'], 'UTF-8')], 1000);
check($state['phase'] === 'reveal' && $state['round_reason'] === 'acierto', 'acierto pasa a revelado');
check($state['scores'][2] === CharadesEngine::GUESS_POINTS, '+100 al adivinador');
check($state['scores'][1] === CharadesEngine::ACTOR_POINTS, '+50 a quien actúa');
$viewAfter = $charades->sanitizeState($state, 3);
check($viewAfter['word'] === $chosen['word'], 'la palabra se revela a todos en el revelado');
$state = $charades->initState([1, 2, 3], [], 1000);
$state = $charades->handleAction($state, 1, ['type' => 'choose_word', 'word_index' => 0], 1000);
$state = $charades->handleAction($state, 1, ['type' => 'skip', 'word_index' => 0], 1000);
check($state['phase'] === 'reveal' && $state['round_reason'] !== null, 'rendirse pasa a revelado sin puntos');
$state['deadline_at'] = 2000;
$next = $charades->advance($state, 3000);
check($next !== null && $next['round'] === 2 && $next['phase'] === 'choosing' && $next['actor_player_id'] === 2, 'avanza a la ronda 2 con el siguiente actor');
$state = $charades->initState([1, 2], [], 1000);
$next = $charades->advance($state, 1000 + CharadesEngine::CHOOSE_MS + 1);
check($next !== null && $next['phase'] === 'acting' && $next['word'] !== null, 'tiempo agotado en elección elige la primera opción');
$state = $next;
$state['deadline_at'] = 5000;
$next = $charades->advance($state, 6000);
check($next !== null && $next['phase'] === 'reveal' && $next['round_reason'] === 'tiempo', 'tiempo agotado en actuación pasa a revelado');
$state = $next;
$state['round'] = 1;
$state['total_rounds'] = 1;
$state['deadline_at'] = 10000;
$next = $charades->advance($state, 11000);
check($next !== null && $next['phase'] === 'finished', 'última ronda termina la partida');
$leaveCharades = $charades->initState([1, 2, 3], [], 1000);
$leaveCharades = $charades->onPlayerLeave($leaveCharades, 1, 1000);
check($leaveCharades['actor_player_id'] === 2 && $leaveCharades['phase'] === 'choosing', 'si sale el actor, otro toma la charada');

// ---------------------------------------------------------------------------
echo "\nTeléfono descompuesto · motor\n\n";
$phone = new TelephoneEngine();
$state = $phone->initState([1, 2, 3], [], 1000);
check($state['total_steps'] === 5, 'con 3 jugadores hay 5 pasos');
check($state['current_player_id'] === 1 && $state['current_type'] === 'phrase', 'empieza el jugador 1 con frase');
$view1 = $phone->sanitizeState($state, 1);
$view2 = $phone->sanitizeState($state, 2);
check($view1['previous_entry'] === null && $view1['entries'] === [], 'no hay entradas visibles al inicio');
check($view1['is_current_actor'] === true && $view2['is_current_actor'] === false, 'solo el actor actual puede actuar');
$state = $phone->handleAction($state, 1, ['type' => 'submit_phrase', 'text' => 'Un gato bailando'], 1000);
check($state['step_index'] === 1 && $state['current_type'] === 'drawing' && $state['current_player_id'] === 2, 'tras la frase toca dibujar al jugador 2');
$view2 = $phone->sanitizeState($state, 2);
$view3 = $phone->sanitizeState($state, 3);
check($view2['previous_entry']['text'] === 'Un gato bailando', 'el dibujante ve la frase anterior');
check($view3['previous_entry'] === null && $view3['entries'] === [], 'los demás no ven la cadena durante la partida');
expectApiError(
    fn () => $phone->handleAction($state, 3, ['type' => 'submit_drawing', 'strokes' => [['color' => '#2B2440', 'size' => 8, 'points' => [[1, 2]]]]], 1000),
    'INVALID_MOVE',
    'solo el actor actual envía'
);
expectApiError(
    fn () => $phone->handleAction($state, 2, ['type' => 'submit_drawing', 'strokes' => []], 1000),
    'VALIDATION_ERROR',
    'el dibujo no puede estar vacío'
);
expectApiError(
    fn () => $phone->handleAction($state, 2, ['type' => 'submit_drawing', 'strokes' => [['color' => '#000000', 'size' => 8, 'points' => [[1, 2]]]]], 1000),
    'VALIDATION_ERROR',
    'color de trazo inválido'
);
$state = $phone->handleAction($state, 2, ['type' => 'submit_drawing', 'strokes' => [['color' => '#FF6B5E', 'size' => 16, 'points' => [[10, 20], [400, 500]]]]], 1000);
check($state['step_index'] === 2 && $state['current_type'] === 'phrase' && $state['current_player_id'] === 3, 'tras el dibujo toca interpretar al jugador 3');
check($phone->sanitizeState($state, 3)['previous_entry']['type'] === 'drawing', 'quien interpreta ve el dibujo anterior');
$state = $phone->handleAction($state, 3, ['type' => 'submit_phrase', 'text' => 'Un gato en el techo'], 1000);
check($state['step_index'] === 3 && $state['current_type'] === 'drawing' && $state['current_player_id'] === 1, 'el turno vuelve al jugador 1 para dibujar');
// Completar los pasos restantes con acciones válidas.
$state = $phone->handleAction($state, 1, ['type' => 'submit_drawing', 'strokes' => [['color' => '#45C4EC', 'size' => 8, 'points' => [[100, 100]]]]], 1000);
$state = $phone->handleAction($state, 2, ['type' => 'submit_phrase', 'text' => 'Un animal azul'], 1000);
check($state['phase'] === 'finished', 'la cadena termina al completar todos los pasos');
$doneView = $phone->sanitizeState($state, 1);
check(count($doneView['entries']) === 5, 'al terminar se revelan todas las entradas');
check($doneView['entries'][0]['type'] === 'phrase' && $doneView['entries'][1]['type'] === 'drawing', 'la cadena alterna frase y dibujo');
check($doneView['entries'][4]['type'] === 'phrase', 'el último paso es una frase');

$timeout = $phone->initState([1, 2, 3], [], 1000);
$timeout['deadline_at'] = 2000;
$next = $phone->advance($timeout, 3000);
check($next !== null && $next['entries'][0]['auto'] === true && $next['entries'][0]['text'] === 'Un pingüino patinando', 'tiempo agotado en frase inicial usa relleno');
$timeout = $phone->initState([1, 2, 3], [], 1000);
$timeout = $phone->handleAction($timeout, 1, ['type' => 'submit_phrase', 'text' => 'Hola mundo'], 1000);
$timeout['deadline_at'] = 2000;
$next = $phone->advance($timeout, 3000);
check($next !== null && $next['entries'][1]['type'] === 'drawing' && $next['entries'][1]['strokes'] === [], 'tiempo agotado en dibujo guarda dibujo vacío');
$timeout = $next;
$timeout = $phone->handleAction($timeout, 3, ['type' => 'submit_phrase', 'text' => 'Hola otra vez'], 1000);
// Ahora toca dibujar al jugador 1 (paso 3); el paso 4 sería frase del jugador 2.
$timeout = $phone->handleAction($timeout, 1, ['type' => 'submit_drawing', 'strokes' => [['color' => '#2B2440', 'size' => 8, 'points' => [[1, 1]]]]], 1000);
$timeout['deadline_at'] = 2000;
$next = $phone->advance($timeout, 3000);
check($next !== null && $next['entries'][4]['type'] === 'phrase' && $next['entries'][4]['text'] === 'No se entendió el dibujo', 'tiempo agotado en interpretación usa relleno');

$phoneLeave = $phone->initState([1, 2, 3], [], 1000);
$phoneLeave = $phone->handleAction($phoneLeave, 1, ['type' => 'submit_phrase', 'text' => 'Hola mundo'], 1000);
$phoneLeave = $phone->onPlayerLeave($phoneLeave, 2, 1000);
check($phoneLeave['current_player_id'] === 3 && $phoneLeave['phase'] !== 'finished', 'si sale el actor actual, el siguiente toma el paso');

// ---------------------------------------------------------------------------
echo "\n¿Quién soy? · motor y categorías\n\n";
$who = new WhoAmIEngine();
$categories = WhoAmIEngine::availableCategories();
check(count($categories) === 4, 'hay 4 categorías disponibles');
$ids = array_map(static fn (array $c): string => $c['id'], $categories);
check($ids === ['animales', 'trabajos', 'anime', 'personas'], 'categorías: animales, trabajos, anime y personas');

$reflection = new ReflectionClass(WhoAmIEngine::class);
$categoriesConst = $reflection->getConstant('CATEGORIES');
foreach ($categoriesConst as $categoryId => $category) {
    $characters = $category['characters'];
    $questions = $category['questions'];
    check(count($characters) >= 20, "{$category['label']}: catálogo amplio (" . count($characters) . ')');
    $combos = [];
    $uniqueCombos = true;
    foreach ($characters as $character) {
        $combo = json_encode($character['attrs'], JSON_UNESCAPED_UNICODE);
        if (isset($combos[$combo])) {
            $uniqueCombos = false;
            break;
        }
        $combos[$combo] = true;
    }
    check($uniqueCombos, "{$category['label']}: cada personaje tiene una combinación de atributos única");
    $questionAttrValues = [];
    foreach ($questions as $question) {
        $questionAttrValues[$question['attr'] . '=' . $question['value']] = true;
    }
    $allCovered = true;
    foreach ($characters as $character) {
        foreach ($character['attrs'] as $attr => $value) {
            if (!isset($questionAttrValues[$attr . '=' . $value])) {
                $allCovered = false;
                break 2;
            }
        }
    }
    check($allCovered, "{$category['label']}: todas las respuestas de atributos tienen pregunta");
    $uniqueQuestions = count(array_unique(array_map(static fn (array $q): string => $q['id'], $questions))) === count($questions);
    check($uniqueQuestions, "{$category['label']}: ids de pregunta únicos");
}

$state = $who->initState([1, 2, 3], ['category' => 'trabajos'], 1000);
check($state['category'] === 'trabajos', 'respeta la categoría elegida');
$view = $who->sanitizeState($state, 1);
check($view['your_character_id'] === null, 'no se revela el personaje propio');
check(!isset($view['others_secrets'][1]) && isset($view['others_secrets'][2]) && isset($view['others_secrets'][3]), 'se ven los personajes de los demás, no el propio');
check(count($view['others_secrets']) === 2, 'hay dos secretos ajenos visibles');
check(count($view['questions']) >= 30 && count($view['characters']) === 24, 'estado inicial de trabajos con más de 30 ideas de pregunta');
check($view['eliminated'] === [] && $view['chat'] === [] && !isset($view['candidates']) && !isset($view['history']), 'sin descartes ni chat iniciales y sin filtro automático de candidatos');

// Descartes manuales privados
$state = $who->handleAction($state, 1, ['type' => 'set_eliminated', 'ids' => [1, 2, 3]], 1000);
$viewOwn = $who->sanitizeState($state, 1);
$viewOther = $who->sanitizeState($state, 2);
check($viewOwn['eliminated'] === [1, 2, 3], 'el jugador descarta manualmente sus candidatos');
check($viewOther['eliminated'] === [], 'los descartes son privados');
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'set_eliminated', 'ids' => [99]], 1000),
    'VALIDATION_ERROR',
    'descarte inválido se rechaza'
);

// Chat interactivo: preguntas humanas y respuestas manuales
$time = 1000;
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'ask', 'text' => 'a'], $time),
    'VALIDATION_ERROR',
    'pregunta demasiado corta se rechaza'
);
$state = $who->handleAction($state, 1, ['type' => 'ask', 'text' => '¿Trabajo en un hospital?'], $time);
$chatView = $who->sanitizeState($state, 2)['chat'];
check(count($chatView) === 1 && $chatView[0]['type'] === 'question' && $chatView[0]['text'] === '¿Trabajo en un hospital?', 'la pregunta aparece en el chat compartido');
check($chatView[0]['answer'] === null && $chatView[0]['answered_by'] === null, 'la pregunta queda pendiente de respuesta');
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'ask', 'text' => '¿Otra pregunta?'], $time),
    'INVALID_MOVE',
    'no se puede tener más de una pregunta pendiente'
);
$state = $who->handleAction($state, 2, ['type' => 'ask', 'text' => '¿Uso uniforme?'], $time);
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'answer', 'question_id' => 'm1', 'answer' => true], $time),
    'FORBIDDEN',
    'no se puede responder la propia pregunta'
);
expectApiError(
    fn () => $who->handleAction($state, 2, ['type' => 'answer', 'question_id' => 'm999', 'answer' => true], $time),
    'VALIDATION_ERROR',
    'responder una pregunta inexistente falla'
);
expectApiError(
    fn () => $who->handleAction($state, 2, ['type' => 'answer', 'question_id' => 'm1', 'answer' => 'si'], $time),
    'VALIDATION_ERROR',
    'la respuesta debe ser booleana'
);
$state = $who->handleAction($state, 2, ['type' => 'answer', 'question_id' => 'm1', 'answer' => true], $time);
$state = $who->handleAction($state, 1, ['type' => 'answer', 'question_id' => 'm2', 'answer' => false], $time);
$chatView = $who->sanitizeState($state, 3)['chat'];
check($chatView[0]['answer'] === true && $chatView[0]['answered_by'] === 2, 'otro jugador responde Sí manualmente');
check($chatView[1]['answer'] === false && $chatView[1]['answered_by'] === 1, 'otro jugador responde No manualmente');
expectApiError(
    fn () => $who->handleAction($state, 3, ['type' => 'answer', 'question_id' => 'm1', 'answer' => false], $time),
    'INVALID_MOVE',
    'una pregunta ya respondida no se puede cambiar'
);

// Acusaciones, bloqueo y puntaje
$ownSecret = (int) $state['secrets'][1];
$wrongId = (int) $state['secrets'][2];
$state = $who->handleAction($state, 1, ['type' => 'guess', 'character_id' => $wrongId], $time);
check($state['solved'][1] === false && $state['guess_blocked_until'][1] === $time + WhoAmIEngine::GUESS_COOLDOWN_MS, 'acusación fallida bloquea 6 segundos');
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'guess', 'character_id' => $ownSecret], $time + 1000),
    'INVALID_MOVE',
    'no se puede acusar durante el bloqueo'
);
$time += WhoAmIEngine::GUESS_COOLDOWN_MS + 1;
$state = $who->handleAction($state, 1, ['type' => 'guess', 'character_id' => $ownSecret], $time);
check($state['solved'][1] === true && $state['scores'][1] === 100, 'acertar suma 100 al primero');
$viewSolved = $who->sanitizeState($state, 1);
check($viewSolved['your_character_id'] === $ownSecret && $viewSolved['your_solved'] === true, 'al acertar se revela el personaje propio');
check($viewSolved['chat'][count($viewSolved['chat']) - 1]['type'] === 'guess', 'la acusación se registra en el chat');
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'ask', 'text' => '¿Sigo preguntando?'], $time),
    'INVALID_MOVE',
    'quien ya descubrió su personaje no sigue preguntando'
);
expectApiError(
    fn () => $who->handleAction($state, 1, ['type' => 'guess', 'character_id' => $ownSecret], $time),
    'INVALID_MOVE',
    'quien ya acertó no vuelve a acusar'
);
$expired = $state;
$expired['deadline_at'] = $time;
$next = $who->advance($expired, $time + 1);
check($next !== null && $next['phase'] === 'finished', 'el tiempo global termina la partida');

$leaveWho = $who->initState([1, 2, 3], ['category' => 'animales'], 1000);
$leaveWho = $who->handleAction($leaveWho, 2, ['type' => 'set_eliminated', 'ids' => [1, 2]], 1000);
$leaveWho = $who->onPlayerLeave($leaveWho, 2, 1000);
check(!isset($leaveWho['eliminated'][2]) && !isset($leaveWho['secrets'][2]) && count($leaveWho['player_ids']) === 2, 'al salir un jugador se limpian sus datos privados');
$leaveWho = $who->onPlayerLeave($leaveWho, 1, 1000);
check($leaveWho['phase'] === 'finished' && $leaveWho['forfeited_by'] === 1, 'si sale un jugador en duelo termina por abandono');

echo "\nResultado: {$passed} pruebas aprobadas, {$failed} fallidas.\n";
if ($failed > 0) {
    exit(1);
}

/**
 * Pruebas de integración de juegos nuevos: Damas, Adivina quién, Dibuja y adivina,
 * Palabras encadenadas, Ajedrez y Buscaminas.
 * Uso: API_URL=http://127.0.0.1:8001/api bun run tests/api-new-games.ts
 */
import { randomUUID } from 'node:crypto';

const API = process.env.API_URL ?? 'http://127.0.0.1:8001/api';

interface ApiResult {
  status: number;
  ok: boolean;
  data: any;
  error: { code: string; message: string; [key: string]: any } | null;
}

let passed = 0;
let failed = 0;
const failures: string[] = [];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function eq(actual: unknown, expected: unknown, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message} (esperado: ${JSON.stringify(expected)}, recibido: ${JSON.stringify(actual)})`);
  }
}

async function test(name: string, fn: () => Promise<void>): Promise<void> {
  const started = Date.now();
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    failed++;
    const msg = error instanceof Error ? error.message : String(error);
    failures.push(`${name}: ${msg}`);
    console.log(`  ✗ ${name}\n      ${msg}`);
  }
}

async function api(method: string, path: string, options: { token?: string; body?: unknown } = {}): Promise<ApiResult> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.token) headers['X-Guest-Token'] = options.token;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let json: any = null;
  try {
    json = await response.json();
  } catch {
    throw new Error(`Respuesta no JSON (${response.status}) en ${method} ${path}`);
  }
  return { status: response.status, ok: response.ok && json.ok === true, data: json.data ?? null, error: json.error ?? null };
}

function expectOk(result: ApiResult, label: string): any {
  if (!result.ok) {
    throw new Error(`${label}: ${result.status} ${result.error?.code ?? ''} ${result.error?.message ?? JSON.stringify(result)}`);
  }
  return result.data;
}

function expectError(result: ApiResult, status: number, code: string, label: string): void {
  if (result.ok) throw new Error(`${label}: se esperaba error ${status}/${code} pero la petición tuvo éxito`);
  eq(result.status, status, `${label}: status`);
  eq(result.error?.code, code, `${label}: code`);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const moveId = () => `m_${randomUUID().replace(/-/g, '')}`;

interface Actor {
  token: string;
  playerId: number;
  nickname: string;
}

async function createRoom(slug: string, nickname: string, avatar: string): Promise<{ code: string; actor: Actor }> {
  const data = expectOk(await api('POST', '/rooms', { body: { game_slug: slug, nickname, avatar } }), `crear sala ${slug}`);
  return { code: data.code, actor: { token: data.token, playerId: data.snapshot.viewer.player_id, nickname } };
}

async function joinRoom(code: string, nickname: string, avatar: string): Promise<Actor> {
  const data = expectOk(await api('POST', `/rooms/${code}/join`, { body: { nickname, avatar } }), `unirse ${code}`);
  return { token: data.token, playerId: data.snapshot.viewer.player_id, nickname };
}

async function state(code: string, token: string): Promise<any> {
  return expectOk(await api('GET', `/rooms/${code}/state`, { token }), `estado ${code}`);
}

async function action(code: string, token: string, type: string, payload: Record<string, unknown>): Promise<ApiResult> {
  return api('POST', `/rooms/${code}/game/action`, {
    token,
    body: { client_move_id: moveId(), type, payload },
  });
}

async function act(code: string, token: string, type: string, payload: Record<string, unknown>, label: string): Promise<any> {
  return expectOk(await action(code, token, type, payload), label);
}

console.log(`\nGame Hub · Pruebas de juegos nuevos contra ${API}\n`);

// ---------------------------------------------------------------------------
await test('Damas: tablero inicial, captura obligatoria, captura real y abandono', async () => {
  const { code, actor: host } = await createRoom('damas', 'Ana', 'zorro');
  const guest = await joinRoom(code, 'Luis', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar damas');
  let st = snap.session.state;
  eq(st.phase, 'playing', 'fase inicial');
  eq(st.board.length, 64, '64 casillas');
  eq(st.board.filter((c: any) => c && c.p === host.playerId).length, 12, '12 fichas del anfitrión');
  eq(st.board.filter((c: any) => c && c.p === guest.playerId).length, 12, '12 fichas del invitado');
  eq(st.turn_player_id, host.playerId, 'empieza el anfitrión');
  eq(st.legal_moves.length, 7, '7 movimientos iniciales legales');
  assert(st.legal_moves.every((m: any) => m.captured === null), 'ninguna captura inicial');

  expectError(await action(code, guest.token, 'move', { from: 17, to: 24 }), 409, 'INVALID_MOVE', 'fuera de turno');
  expectError(await action(code, host.token, 'move', { from: 40, to: 41 }), 409, 'INVALID_MOVE', 'movimiento inválido');
  expectError(await action(code, host.token, 'move', { from: 40, to: 99 }), 422, 'VALIDATION_ERROR', 'destino fuera del tablero');

  snap = await act(code, host.token, 'move', { from: 40, to: 33 }, 'peón 40→33');
  st = snap.session.state;
  eq(st.board[33].p, host.playerId, 'ficha en 33');
  eq(st.board[40], null, 'origen vacío');
  eq(st.turn_player_id, guest.playerId, 'turno del invitado');
  eq(st.last_move.from, 40, 'último origen');
  eq(st.last_move.to, 33, 'último destino');

  snap = await act(code, guest.token, 'move', { from: 19, to: 26 }, 'ficha 19→26');
  st = snap.session.state;
  eq(st.turn_player_id, host.playerId, 'turno del anfitrión');
  eq(st.legal_moves.length, 1, 'solo hay una jugada legal: la captura');
  eq(st.legal_moves[0].from, 33, 'captura desde 33');
  eq(st.legal_moves[0].to, 19, 'captura hacia 19');
  eq(st.legal_moves[0].captured, 26, 'captura la ficha de 26');

  expectError(await action(code, host.token, 'move', { from: 42, to: 35 }), 409, 'INVALID_MOVE', 'movimiento simple con captura disponible');

  snap = await act(code, host.token, 'move', { from: 33, to: 19 }, 'captura 33→19');
  st = snap.session.state;
  eq(st.board[19].p, host.playerId, 'ficha en 19');
  eq(st.board[26], null, 'ficha comida retirada');
  eq(st.board[33], null, 'origen de captura vacío');
  eq(st.last_move.captured, 26, 'último movimiento registra captura');
  eq(st.turn_player_id, guest.playerId, 'turno del invitado tras capturar');
  eq(st.board.filter((c: any) => c && c.p === guest.playerId).length, 11, 'el invitado tiene 11 fichas');
  assert(st.legal_moves.length > 0 && st.legal_moves.every((m: any) => m.captured !== null), 'el invitado también está obligado a capturar');

  snap = await act(code, guest.token, 'move', { from: 10, to: 28 }, 'captura 10→28');
  st = snap.session.state;
  eq(st.board[28].p, guest.playerId, 'ficha del invitado en 28');
  eq(st.board[19], null, 'ficha del anfitrión comida');
  eq(st.board.filter((c: any) => c && c.p === host.playerId).length, 11, 'el anfitrión tiene 11 fichas');
  eq(st.turn_player_id, host.playerId, 'turno del anfitrión');

  expectOk(await api('POST', `/rooms/${code}/leave`, { token: guest.token }), 'el invitado abandona damas');
  snap = await state(code, host.token);
  eq(snap.room.status, 'finished', 'damas termina por abandono');
  eq(snap.results.length, 1, 'un resultado');
  eq(snap.results[0].player_id, host.playerId, 'gana el anfitrión');
  eq(snap.results[0].details.reason, 'abandono', 'motivo abandono');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Adivina quién: chat de preguntas y respuestas manuales, descartes privados, fallo y acierto', async () => {
  const { code, actor: host } = await createRoom('adivina-quien', 'AdivinaHost', 'zorro');
  const guest = await joinRoom(code, 'AdivinaGuest', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar adivina quién');
  let hState = snap.session.state;
  const hostSecret = hState.your_secret_id;
  assert(Number.isInteger(hostSecret), 'secreto del anfitrión asignado');
  eq(hState.opponent_secret_id, null, 'el secreto rival no se revela al inicio');
  assert(!('secrets' in hState), 'el estado saneado no contiene el mapa de secretos');
  eq(hState.characters.length, 24, '24 personajes');
  assert(hState.questions.length >= 30, 'banco ampliado de más de 30 preguntas sugeridas');
  eq(hState.turn_player_id, host.playerId, 'empieza el anfitrión');
  eq(hState.pending_question, null, 'sin pregunta pendiente al inicio');

  const gState0 = (await state(code, guest.token)).session.state;
  const guestSecret = gState0.your_secret_id;
  assert(Number.isInteger(guestSecret) && guestSecret !== hostSecret, 'secretos distintos');
  eq(hState.eliminated.length, 0, 'sin descartes iniciales');

  // Descartes privados
  hState = (await act(code, host.token, 'set_eliminated', { ids: [1, 2, 3] }, 'descartes del anfitrión')).session.state;
  eq(JSON.stringify(hState.eliminated), JSON.stringify([1, 2, 3]), 'descartes guardados para el anfitrión');
  let gState = (await state(code, guest.token)).session.state;
  eq(gState.eliminated.length, 0, 'el invitado no ve los descartes ajenos');
  expectError(await action(code, host.token, 'set_eliminated', { ids: [99] }), 422, 'VALIDATION_ERROR', 'descarte inválido');

  // Validaciones de la pregunta libre
  expectError(await action(code, host.token, 'ask', { text: 'a' }), 422, 'VALIDATION_ERROR', 'pregunta demasiado corta');
  expectError(await action(code, host.token, 'ask', { text: 'x'.repeat(161) }), 422, 'VALIDATION_ERROR', 'pregunta demasiado larga');
  expectError(await action(code, guest.token, 'ask', { text: '¿Tiene gafas?' }), 409, 'INVALID_MOVE', 'no se pregunta fuera de turno');
  expectError(await action(code, host.token, 'answer', { answer: true }), 409, 'ACTION_NOT_ALLOWED', 'no se responde sin pregunta pendiente');

  // El anfitrión escribe una pregunta y el invitado la responde manualmente.
  hState = (await act(code, host.token, 'ask', { text: '  ¿Tiene   la piel verde?  ' }, 'pregunta libre del anfitrión')).session.state;
  eq(hState.phase, 'answering', 'fase esperando respuesta del rival');
  eq(hState.pending_question.text, '¿Tiene la piel verde?', 'texto normalizado en la pregunta pendiente');
  eq(hState.pending_question.asker_id, host.playerId, 'autor de la pregunta pendiente');
  eq(hState.history.length, 0, 'la pregunta aún no está respondida');
  expectError(await action(code, host.token, 'answer', { answer: true }), 403, 'FORBIDDEN', 'el pregunton no se autorresponde');
  expectError(await action(code, host.token, 'pass', {}), 409, 'INVALID_MOVE', 'no se pasa turno esperando respuesta');
  expectError(await action(code, guest.token, 'answer', { answer: 'si' }), 422, 'VALIDATION_ERROR', 'la respuesta debe ser Sí o No booleana');
  let guestAfter = await act(code, guest.token, 'answer', { answer: true }, 'respuesta manual Sí');
  gState = guestAfter.session.state;
  eq(gState.phase, 'deciding', 'fase de decisión tras responder');
  eq(gState.pending_question, null, 'sin pregunta pendiente tras responder');
  const firstAnswer = gState.history[gState.history.length - 1];
  eq(firstAnswer.type, 'question', 'evento de pregunta respondida');
  eq(firstAnswer.text, '¿Tiene la piel verde?', 'la pregunta libre se conserva en el historial');
  eq(firstAnswer.answer, true, 'la respuesta es la que dio el rival humano');
  eq(firstAnswer.answered_by, guest.playerId, 'queda registrado quién respondió');
  expectError(await action(code, guest.token, 'answer', { answer: false }), 409, 'ACTION_NOT_ALLOWED', 'no se responde dos veces');

  // Turno del invitado: pregunta sobre accesorio y el anfitrión responde No.
  await act(code, host.token, 'pass', {}, 'el anfitrión pasa tras decidir');
  expectError(await action(code, host.token, 'ask', { text: '¿Tiene gafas?' }), 409, 'INVALID_MOVE', 'no se pregunta fuera de turno');
  gState = (await act(code, guest.token, 'ask', { text: '¿Tiene gafas?', bank_id: 'gafas' }, 'pregunta del invitado')).session.state;
  eq(gState.phase, 'answering', 'esperando respuesta del anfitrión');
  eq(gState.pending_question.asker_id, guest.playerId, 'pregunta pendiente del invitado');
  let hostAfter = await act(code, host.token, 'answer', { answer: false }, 'respuesta manual No');
  hState = hostAfter.session.state;
  eq(hState.phase, 'deciding', 'el invitado decide tras la respuesta');
  eq(hState.turn_player_id, guest.playerId, 'el turno sigue siendo del preguntón');
  eq(hState.history[hState.history.length - 1].answer, false, 'la respuesta No queda registrada');

  // El invitado pasa y el anfitrión acusa a su propio personaje (siempre incorrecto).
  await act(code, guest.token, 'pass', {}, 'el invitado pasa');
  hState = (await act(code, host.token, 'guess', { character_id: hostSecret }, 'acusación incorrecta')).session.state;
  eq(hState.phase, 'asking', 'sigue la partida tras fallar');
  eq(hState.winner_player_id, null, 'sin ganador aún');
  eq(hState.turn_player_id, guest.playerId, 'el turno pasa al invitado');
  const wrongGuess = hState.history[hState.history.length - 1];
  eq(wrongGuess.type, 'guess', 'evento de acusación');
  eq(wrongGuess.correct, false, 'acusación incorrecta registrada');

  // Acusación correcta del invitado
  snap = await act(code, guest.token, 'guess', { character_id: hostSecret }, 'acusación correcta');
  gState = snap.session.state;
  eq(gState.phase, 'finished', 'partida terminada tras acertar');
  eq(gState.winner_player_id, guest.playerId, 'gana el invitado');
  eq(gState.opponent_secret_id, hostSecret, 'se revela el secreto del rival al terminar');
  eq(gState.your_secret_id, guestSecret, 'el invitado conserva su propio personaje');
  eq(snap.results[0].player_id, guest.playerId, 'primer resultado: invitado');
  eq(snap.results[0].outcome, 'win', 'outcome win');

  const hostView = await state(code, host.token);
  eq(hostView.results[0].player_id, guest.playerId, 'el anfitrión ve ganar al invitado');
  eq(hostView.session.state.winner_player_id, guest.playerId, 'ganador visible para ambos');

  const rematch = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'revancha adivina quién');
  eq(rematch.session.state.phase, 'asking', 'nueva partida');
  eq(rematch.session.state.history.length, 0, 'historial limpio');
  eq(rematch.session.state.pending_question, null, 'sin pregunta pendiente en la revancha');
  assert(rematch.session.state.your_secret_id !== rematch.session.state.opponent_secret_id, 'nuevos secretos distintos');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Dibuja y adivina: palabra oculta, trazos, deshacer, intento fallido, acierto y cambio de ronda', async () => {
  const { code, actor: host } = await createRoom('dibuja-y-adivina', 'Dani', 'zorro');
  const g1 = await joinRoom(code, 'Eva', 'panda');
  const g2 = await joinRoom(code, 'Fer', 'rana');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar dibuja y adivina');
  let hState = snap.session.state;
  eq(hState.phase, 'choosing', 'fase de elección');
  eq(hState.drawer_player_id, host.playerId, 'el anfitrión dibuja primero');
  eq(hState.is_drawer, true, 'anfitrión es dibujante');
  eq(hState.word_options.length, 3, '3 opciones de palabra para el dibujante');
  eq(hState.round, 1, 'ronda 1');
  eq(hState.total_rounds, 3, '3 rondas con 3 jugadores');

  let g1State = (await state(code, g1.token)).session.state;
  let g2State: any;
  eq(g1State.word_options.length, 0, 'los adivinadores no ven las opciones');
  eq(g1State.word, null, 'los adivinadores no ven la palabra');
  eq(g1State.word_pattern, null, 'sin patrón antes de elegir palabra');
  eq(g1State.is_drawer, false, 'invitado no es dibujante');

  expectError(await action(code, g1.token, 'choose_word', { word_index: 0 }), 409, 'INVALID_MOVE', 'adivinador elige palabra');
  expectError(await action(code, host.token, 'choose_word', { word_index: 9 }), 422, 'VALIDATION_ERROR', 'índice de palabra inválido');

  const chosenWord: string = hState.word_options[1];
  snap = await act(code, host.token, 'choose_word', { word_index: 1 }, 'elegir palabra');
  hState = snap.session.state;
  eq(hState.phase, 'drawing', 'fase de dibujo');
  eq(hState.word, chosenWord, 'el dibujante ve su palabra');
  eq(hState.revealed, false, 'palabra aún no revelada a los demás');

  g1State = (await state(code, g1.token)).session.state;
  eq(g1State.word, null, 'la palabra sigue oculta para el invitado');
  eq(g1State.revealed, false, 'no revelada');
  assert(typeof g1State.word_pattern === 'string' && g1State.word_pattern.includes('_'), 'patrón de guiones visible');
  eq(g1State.word_pattern.split(' ').length, [...chosenWord].length, 'el patrón tiene una posición por letra');
  assert(!JSON.stringify(g1State).includes(`"word":"${chosenWord}"`), 'la palabra no aparece en el JSON público');

  expectError(await action(code, g1.token, 'stroke', { color: '#FF6B5E', size: 16, points: [[10, 10]] }), 409, 'INVALID_MOVE', 'adivinador dibuja');
  expectError(await action(code, host.token, 'stroke', { color: '#000000', size: 16, points: [[10, 10]] }), 422, 'VALIDATION_ERROR', 'color no permitido');
  expectError(await action(code, host.token, 'stroke', { color: '#FF6B5E', size: 99, points: [[10, 10]] }), 422, 'VALIDATION_ERROR', 'grosor no permitido');
  expectError(await action(code, host.token, 'stroke', { color: '#FF6B5E', size: 16, points: [] }), 422, 'VALIDATION_ERROR', 'trazo sin puntos');

  hState = (await act(code, host.token, 'stroke', { color: '#FF6B5E', size: 16, points: [[100, 120.4], [200, 240], [300, 260]] }, 'primer trazo')).session.state;
  eq(hState.strokes.length, 1, 'un trazo guardado');
  eq(hState.strokes[0].points[0][0], 100, 'punto X normalizado');
  eq(hState.strokes[0].points[0][1], 120, 'punto Y redondeado');
  g2State = (await state(code, g2.token)).session.state;
  eq(g2State.strokes.length, 1, 'el otro invitado ve el trazo');

  hState = (await act(code, host.token, 'undo', {}, 'deshacer trazo')).session.state;
  eq(hState.strokes.length, 0, 'trazo deshecho');
  await act(code, host.token, 'stroke', { color: '#2B2440', size: 8, points: [[500, 500], [520, 520]] }, 'trazo definitivo');
  await act(code, host.token, 'stroke', { color: '#FFFFFF', size: 28, points: [[10, 10], [990, 990]] }, 'trazo borrador');

  expectError(await action(code, host.token, 'guess', { text: chosenWord }), 409, 'INVALID_MOVE', 'el dibujante intenta adivinar');

  snap = await act(code, g1.token, 'guess', { text: 'zzzz' }, 'intento fallido');
  eq(snap.session.state.phase, 'drawing', 'sigue dibujando tras fallar');
  eq(snap.session.state.guessed_player_id, null, 'sin ganador de ronda aún');
  eq(snap.session.state.scores[g1.playerId], 0, 'sin puntos por fallar');

  snap = await act(code, g2.token, 'guess', { text: chosenWord.toUpperCase() }, 'acierto del invitado 2');
  let g2View = snap.session.state;
  eq(g2View.phase, 'reveal', 'revelado tras acertar');
  eq(g2View.guessed_player_id, g2.playerId, 'acertó el invitado 2');
  eq(g2View.word, chosenWord, 'palabra revelada a todos');
  eq(g2View.scores[g2.playerId], 100, '+100 al que adivina');
  eq(g2View.scores[host.playerId], 50, '+50 al dibujante');
  eq(g2View.scores[g1.playerId], 0, 'el que falló no suma');

  g1State = (await state(code, g1.token)).session.state;
  eq(g1State.phase, 'reveal', 'revelado visible para todos');
  eq(g1State.word, chosenWord, 'la palabra ya es pública en el revelado');

  await sleep(5400);
  hState = (await state(code, host.token)).session.state;
  eq(hState.round, 2, 'ronda 2 tras el revelado');
  eq(hState.phase, 'choosing', 'nueva ronda elige palabra');
  eq(hState.drawer_player_id, g1.playerId, 'el siguiente jugador dibuja');
  eq(hState.word, null, 'palabra limpia');
  eq(hState.strokes.length, 0, 'lienzo limpio');
  eq(hState.word_options.length, 0, 'las opciones solo las ve quien dibuja');
  const g1Round2 = (await state(code, g1.token)).session.state;
  eq(g1Round2.is_drawer, true, 'la invitada 1 es la nueva dibujante');
  eq(g1Round2.word_options.length, 3, 'nuevas opciones para la dibujante');

  // El dibujante de la ronda 2 se va: la ronda pasa al siguiente sin terminar la partida.
  await api('POST', `/rooms/${code}/leave`, { token: g1.token });
  hState = (await state(code, host.token)).session.state;
  eq(hState.phase, 'choosing', 'la partida sigue con 2 jugadores');
  eq(hState.drawer_player_id, g2.playerId, 'el siguiente jugador toma el pincel');
  eq(hState.round, 2, 'se conserva el número de ronda');
  eq(hState.word_options.length, 0, 'las opciones solo las ve el nuevo dibujante');
  g2State = (await state(code, g2.token)).session.state;
  eq(g2State.is_drawer, true, 'el invitado 2 es el nuevo dibujante');
  eq(g2State.word_options.length, 3, 'nuevas opciones para el nuevo dibujante');

  await api('POST', `/rooms/${code}/leave`, { token: g2.token });
  snap = await state(code, host.token);
  eq(snap.room.status, 'finished', 'termina al quedar un jugador');
  eq(snap.results.length, 1, 'un solo resultado');
  eq(snap.results[0].player_id, host.playerId, 'gana el anfitrión');
  eq(snap.results[0].score, 50, 'conserva los puntos de dibujante');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Palabras encadenadas: turnos, validaciones, cadena, tiempo agotado, vidas y abandono', async () => {
  const { code, actor: host } = await createRoom('palabras', 'PalabrasHost', 'zorro');
  const guest = await joinRoom(code, 'PalabrasGuest', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar palabras');
  let st = snap.session.state;
  eq(st.phase, 'playing', 'fase jugando');
  eq(st.turn_player_id, host.playerId, 'empieza el anfitrión');
  eq(st.required_letter, null, 'primera palabra libre');
  eq(st.lives[host.playerId], 3, '3 vidas para el anfitrión');
  eq(st.lives[guest.playerId], 3, '3 vidas para el invitado');
  eq(st.scores[host.playerId], 0, 'puntuación inicial 0');
  assert(Array.isArray(st.dictionary) && st.dictionary.length >= 400, 'diccionario amplio incluido');

  expectError(await action(code, guest.token, 'word', { word: 'agua' }), 409, 'INVALID_MOVE', 'fuera de turno');
  expectError(await action(code, host.token, 'word', { word: 'ab' }), 422, 'VALIDATION_ERROR', 'palabra demasiado corta');
  expectError(await action(code, host.token, 'word', { word: 'casa!' }), 422, 'VALIDATION_ERROR', 'caracteres no permitidos');
  expectError(await action(code, host.token, 'word', { word: 'zzzz' }), 409, 'INVALID_MOVE', 'palabra fuera del diccionario');

  snap = await act(code, host.token, 'word', { word: 'Agua' }, 'primera palabra');
  st = snap.session.state;
  eq(st.last_word, 'agua', 'palabra canónica');
  eq(st.required_letter, 'a', 'siguiente letra');
  eq(st.scores[host.playerId], 8, '+2 por letra');
  eq(st.turn_player_id, guest.playerId, 'pasa el turno');
  eq(JSON.stringify(st.used_words), JSON.stringify(['agua']), 'palabra usada registrada');

  expectError(await action(code, guest.token, 'word', { word: 'perro' }), 409, 'INVALID_MOVE', 'letra inicial incorrecta');
  expectError(await action(code, guest.token, 'word', { word: 'agua' }), 409, 'INVALID_MOVE', 'palabra repetida');

  snap = await act(code, guest.token, 'word', { word: 'avión' }, 'avión');
  st = snap.session.state;
  eq(st.last_word, 'avión', 'canónica con acento');
  eq(st.required_letter, 'n', 'letra final normalizada');
  eq(st.scores[guest.playerId], 10, 'puntos del invitado');

  snap = await act(code, host.token, 'word', { word: 'nube' }, 'nube');
  st = snap.session.state;
  eq(st.required_letter, 'e', 'siguiente letra e');
  eq(st.turn_player_id, guest.playerId, 'turno del invitado');

  // Dejar vencer el tiempo (25 s): el invitado pierde una vida y pasa el turno.
  await sleep(25400);
  snap = await state(code, host.token);
  st = snap.session.state;
  eq(st.lives[guest.playerId], 2, 'el invitado pierde una vida por tiempo');
  eq(st.turn_player_id, host.playerId, 'el turno pasa al anfitrión tras el tiempo');
  eq(st.required_letter, 'e', 'la letra obligatoria se mantiene');

  snap = await act(code, host.token, 'word', { word: 'elefante' }, 'elefante');
  eq(snap.session.state.scores[host.playerId], 32, 'puntos del anfitrión (8+8+16)');
  eq(snap.session.state.turn_player_id, guest.playerId, 'turno del invitado');
  snap = await act(code, guest.token, 'word', { word: 'erizo' }, 'erizo');
  eq(snap.session.state.scores[guest.playerId], 20, 'puntos del invitado (10+10)');
  eq(snap.session.state.required_letter, 'o', 'letra o');

  await api('POST', `/rooms/${code}/leave`, { token: guest.token });
  snap = await state(code, host.token);
  eq(snap.room.status, 'finished', 'termina al quedar uno');
  eq(snap.results.length, 1, 'resultado del ganador');
  eq(snap.results[0].player_id, host.playerId, 'gana el anfitrión');
  eq(snap.results[0].score, 32, 'puntaje final conservado');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Ajedrez: partida 1v1, movimientos legales y rival IA', async () => {
  const { code, actor: host } = await createRoom('ajedrez', 'ChessHost', 'zorro');
  const guest = await joinRoom(code, 'ChessGuest', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar ajedrez');
  let st = snap.session.state;
  eq(st.phase, 'playing', 'fase inicial');
  eq(st.board.length, 64, 'tablero de 64 casillas');
  eq(st.turn_player_id, host.playerId, 'las blancas del anfitrión empiezan');
  eq(st.legal_moves.length, 20, '20 movimientos legales iniciales');
  expectError(
    await action(code, guest.token, 'move', { from: 12, to: 28 }),
    409,
    'INVALID_MOVE',
    'no se mueve fuera de turno',
  );
  snap = await act(code, host.token, 'move', { from: 52, to: 36 }, 'e2-e4');
  st = snap.session.state;
  eq(st.board[36].t, 'P', 'el peón blanco avanza dos casillas');
  eq(st.turn_player_id, guest.playerId, 'pasa el turno a negras');
  snap = await act(code, guest.token, 'move', { from: 12, to: 28 }, 'e7-e5');
  st = snap.session.state;
  eq(st.board[28].p, guest.playerId, 'el peón negro responde legalmente');
  eq(st.turn_player_id, host.playerId, 'vuelve el turno a blancas');
  expectError(
    await action(code, host.token, 'move', { from: 52, to: 36 }),
    409,
    'INVALID_MOVE',
    'rechaza repetir una jugada desde una casilla vacía',
  );
  await api('POST', `/rooms/${code}/close`, { token: host.token });

  const botRoom = await createRoom('ajedrez', 'ChessBotHost', 'zorro');
  snap = expectOk(
    await api('POST', `/rooms/${botRoom.code}/bot`, {
      token: botRoom.actor.token,
      body: { enabled: true, difficulty: 'easy' },
    }),
    'agregar bot de ajedrez',
  );
  eq(snap.mode.has_bot, true, 'la sala informa que tiene IA');
  snap = expectOk(await api('POST', `/rooms/${botRoom.code}/start`, { token: botRoom.actor.token }), 'iniciar ajedrez contra IA');
  st = snap.session.state;
  eq(st.player_ids.length, 2, 'el bot ocupa el segundo asiento');
  snap = await act(botRoom.code, botRoom.actor.token, 'move', { from: 52, to: 36 }, 'primer movimiento contra IA');
  st = snap.session.state;
  eq(st.move_count, 2, 'la IA responde automáticamente con una jugada');
  eq(st.turn_player_id, botRoom.actor.playerId, 'el turno regresa al jugador humano');
  await api('POST', `/rooms/${botRoom.code}/close`, { token: botRoom.actor.token });
});

// ---------------------------------------------------------------------------
await test('Buscaminas: campo compartido, progreso privado y eliminación por mina', async () => {
  const { code, actor: host } = await createRoom('buscaminas', 'MinesHost', 'zorro');
  const guest = await joinRoom(code, 'MinesGuest', 'panda');
  await joinRoom(code, 'MinesThird', 'rana');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar buscaminas');
  let hostState = snap.session.state;
  eq(hostState.phase, 'playing', 'fase inicial');
  eq(hostState.board_size, 9, 'tablero de 9×9');
  eq(hostState.mine_count, 10, 'diez minas');
  eq(hostState.safe_cells_total, 71, '71 casillas seguras');
  assert(!('mines' in hostState) && !('mine_indices' in hostState), 'el estado inicial no expone las minas');

  await act(code, host.token, 'flag', { index: 80 }, 'marcar una casilla');
  hostState = (await state(code, host.token)).session.state;
  const guestState = (await state(code, guest.token)).session.state;
  assert(hostState.flags.includes(80), 'la bandera aparece en el tablero propio');
  eq(guestState.flags.length, 0, 'las banderas no se comparten');
  eq(guestState.players.find((player: any) => player.player_id === host.playerId).revealed_count, null, 'no se muestra el progreso ajeno');
  eq(guestState.players.find((player: any) => player.player_id === host.playerId).flag_count, null, 'no se muestra el contador de banderas ajeno');
  assert(!('mine_indices' in guestState), 'el rival tampoco conoce las minas');

  await act(code, host.token, 'reveal', { index: 0 }, 'revelar una casilla');
  hostState = (await state(code, host.token)).session.state;
  const guestAfterReveal = (await state(code, guest.token)).session.state;
  eq(hostState.phase, 'playing', 'con tres participantes una eliminación no termina la carrera');
  eq(guestAfterReveal.revealed.length, 0, 'el rival no ve las casillas reveladas por el anfitrión');
  eq(guestAfterReveal.your_status, 'playing', 'el progreso ajeno no elimina al rival');
  assert(!('mine_indices' in guestAfterReveal), 'las minas siguen ocultas mientras hay partida');
  if (hostState.your_status === 'lost') {
    eq(typeof hostState.hit_mine, 'number', 'se conserva cuál mina eliminó al anfitrión');
    expectError(
      await action(code, host.token, 'reveal', { index: 2 }),
      409,
      'INVALID_MOVE',
      'eliminado no puede seguir jugando',
    );
    eq(guestAfterReveal.hit_mine, null, 'el rival no ve cuál mina pisó otra persona');
  } else {
    assert(hostState.revealed.includes(0), 'el anfitrión ve su casilla segura');
  }
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

await test('Buscaminas: inicia en solitario y aplica la dificultad elegida', async () => {
  const { code, actor: host } = await createRoom('buscaminas', 'MinesSolo', 'zorro');
  expectError(
    await api('POST', `/rooms/${code}/settings`, {
      token: host.token,
      body: { minesweeper_difficulty: 'impossible' },
    }),
    422,
    'VALIDATION_ERROR',
    'rechaza dificultad desconocida',
  );
  let snap = expectOk(
    await api('POST', `/rooms/${code}/settings`, {
      token: host.token,
      body: { minesweeper_difficulty: 'hard' },
    }),
    'guardar dificultad difícil',
  );
  eq(snap.settings.minesweeper_difficulty, 'hard', 'la sala guarda la dificultad');

  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar buscaminas solo');
  const gameState = snap.session.state;
  eq(gameState.player_ids.length, 1, 'se puede iniciar con una sola persona');
  eq(gameState.difficulty, 'hard', 'la partida conserva la dificultad elegida');
  eq(gameState.board_width, 30, 'la dificultad difícil usa 30 columnas');
  eq(gameState.board_height, 16, 'la dificultad difícil usa 16 filas');
  eq(gameState.mine_count, 99, 'la dificultad difícil coloca 99 minas');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

console.log(`\nResultado: ${passed} pruebas aprobadas, ${failed} fallidas.\n`);
if (failed > 0) {
  console.log('Fallos:');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}

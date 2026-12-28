/**
 * Pruebas de integración de los 4 juegos nuevos (Ahorcado, Charadas, Teléfono descompuesto y ¿Quién soy?)
 * y de los modos de juego (por equipos, torneo y liga "Todos contra todos").
 * Uso: API_URL=http://127.0.0.1:8001/api bun run tests/api-modes.ts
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
const HANGMAN_ALPHABET = 'abcdefghijklmnñopqrstuvwxyz'.split('');
/** Letras que no aparecen en ninguna palabra del banco de Ahorcado. */
const HANGMAN_SAFE_WRONG = ['x', 'w', 'k', 'y', 'q'];
const LEAGUE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

function leaguePointsFor(position: number): number {
  return LEAGUE_POINTS[position - 1] ?? 0;
}

/** Termina un Ahorcado probando letras no usadas con el jugador en turno (puede acertar o fallar). */
async function finishHangman(code: string, tokenByPlayer: Map<number, string>, startSnap: any): Promise<any> {
  let snap = startSnap;
  let guard = 0;
  while (snap.room.status === 'playing' && guard < 40) {
    guard++;
    const st = snap.session.state;
    const guessed = new Set<string>(st.guessed_letters);
    const letter = HANGMAN_ALPHABET.find((item) => !guessed.has(item));
    assert(letter, 'debe quedar alguna letra por probar');
    const token = tokenByPlayer.get(st.turn_player_id);
    assert(token, `token del jugador en turno ${st.turn_player_id}`);
    snap = expectOk(await action(code, token!, 'guess_letter', { letter }), `letra ${letter}`);
  }
  return snap;
}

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

console.log(`\nGame Hub · Pruebas de los 4 juegos nuevos y modos contra ${API}\n`);

// ---------------------------------------------------------------------------
await test('Catálogo de 22 juegos y permisos de modos según el juego', async () => {
  const games: any[] = expectOk(await api('GET', '/games'), 'games').games;
  eq(games.length, 22, 'cantidad de juegos');
  const available = games.filter((g) => g.status === 'available').map((g) => g.slug);
  eq(
    JSON.stringify(available),
    JSON.stringify([
      'tres-en-raya', 'cuatro-en-linea', 'memoria', 'piedra-papel-tijera', 'trivia-familiar',
      'dibuja-y-adivina', 'adivina-quien', 'damas', 'palabras',
      'quien-soy', 'charadas', 'telefono-descompuesto', 'ahorcado', 'bingo-familiar', 'ajedrez', 'buscaminas',
      'carrera-nube', 'circuito-neon', 'veintiuno-familiar', 'memoria-galactica', 'diana-cosmica', 'saltarin-estelar',
    ]),
    '22 juegos disponibles',
  );
  assert(games.some((g) => g.slug === 'bingo-familiar' && g.category === 'Fiesta y reuniones'), 'Bingo en Fiesta y reuniones');

  const { code, actor: host } = await createRoom('tres-en-raya', 'ModosHost', 'zorro');
  const guest = await joinRoom(code, 'ModosGuest', 'panda');

  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'carrera-nube' } }),
    422,
    'GAME_NOT_ROOM',
    'no se cambia una sala a un juego instantáneo',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'circuito-neon' } }),
    422,
    'GAME_NOT_ROOM',
    'no se cambia una sala a un juego 3D instantáneo',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'veintiuno-familiar' } }),
    422,
    'GAME_NOT_ROOM',
    'no se cambia una sala a un juego de cartas instantáneo',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'memoria-galactica' } }),
    422,
    'GAME_NOT_ROOM',
    'no se cambia una sala a un juego de memoria instantáneo',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'diana-cosmica' } }),
    422,
    'GAME_NOT_ROOM',
    'no se cambia una sala a un juego 3D de puntería instantáneo',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'saltarin-estelar' } }),
    422,
    'GAME_NOT_ROOM',
    'no se cambia una sala a un juego de plataformas instantáneo',
  );

  let snap = expectOk(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'tournament' } }), 'modo torneo');
  eq(snap.mode.type, 'tournament', 'tipo torneo');
  eq(JSON.stringify(snap.mode.supported_modes), JSON.stringify(['individual', 'tournament']), 'modos compatibles con tres en raya');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'teams' } }), 422, 'MODE_NOT_SUPPORTED', 'tres en raya no admite equipos');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'league' } }), 422, 'MODE_NOT_SUPPORTED', 'tres en raya no admite liga');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: guest.token, body: { mode: 'individual' } }), 403, 'FORBIDDEN', 'invitado cambia modo');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'inventado' } }), 422, 'VALIDATION_ERROR', 'modo inválido');
  snap = expectOk(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'individual' } }), 'volver a individual');
  eq(snap.mode.type, 'individual', 'modo individual');

  // Ajustes solo para ¿Quién soy?
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { category: 'animales' } }),
    409,
    'ACTION_NOT_ALLOWED',
    'ajustes en juego sin categorías',
  );
});

// ---------------------------------------------------------------------------
await test('Ahorcado: palabra oculta, turnos, fallos compartidos y fin de partida', async () => {
  const { code, actor: host } = await createRoom('ahorcado', 'HangHost', 'zorro');
  const guest = await joinRoom(code, 'HangGuest', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar ahorcado');
  let st = snap.session.state;
  eq(st.phase, 'playing', 'fase jugando');
  eq(st.word, null, 'palabra oculta');
  eq(st.max_mistakes, 6, '6 fallos máximos');
  eq(st.mistakes, 0, 'sin fallos');
  eq(st.turn_player_id, host.playerId, 'empieza el anfitrión');
  eq(typeof st.category, 'string', 'categoría como pista');
  assert(st.pattern.includes('_'), 'patrón con guiones');
  assert(!('word_normalized' in st), 'no se filtra la palabra normalizada');

  expectError(await action(code, guest.token, 'guess_letter', { letter: 'x' }), 409, 'INVALID_MOVE', 'fuera de turno');
  expectError(await action(code, host.token, 'guess_letter', { letter: 'ab' }), 422, 'VALIDATION_ERROR', 'letra inválida');
  expectError(await action(code, host.token, 'guess_letter', { letter: '1' }), 422, 'VALIDATION_ERROR', 'número inválido');
  expectError(await action(code, host.token, 'otra', {}), 422, 'UNKNOWN_ACTION', 'acción desconocida');

  const actors = [host, guest];
  for (let i = 0; i < HANGMAN_SAFE_WRONG.length; i++) {
    const actor = actors[i % 2];
    const letter = HANGMAN_SAFE_WRONG[i];
    snap = await act(code, actor.token, 'guess_letter', { letter }, `fallo ${letter}`);
    st = snap.session.state;
    eq(st.mistakes, i + 1, `fallo ${i + 1} contado`);
    assert(st.wrong_letters.includes(letter), 'letra fallada registrada');
  }
  const tokens = new Map<number, string>([
    [host.playerId, host.token],
    [guest.playerId, guest.token],
  ]);
  snap = await finishHangman(code, tokens, snap);
  st = snap.session.state;
  eq(snap.room.status, 'finished', 'la partida termina');
  eq(st.phase, 'finished', 'fase terminada');
  assert(['fallos', 'completada'].includes(st.end_reason), 'motivo de fin válido');
  assert(typeof st.word === 'string' && st.word.length > 0, 'palabra revelada al terminar');
  eq(snap.results.length, 2, 'dos resultados');

  // Repetir letra en otra sala para validar regla
  const second = await createRoom('ahorcado', 'HangHost2', 'zorro');
  const secondGuest = await joinRoom(second.code, 'HangGuest2', 'panda');
  snap = expectOk(await api('POST', `/rooms/${second.code}/start`, { token: second.actor.token }), 'iniciar ahorcado 2');
  await act(second.code, second.actor.token, 'guess_letter', { letter: 'x' }, 'primer fallo');
  expectError(await action(second.code, secondGuest.token, 'guess_letter', { letter: 'x' }), 409, 'INVALID_MOVE', 'letra repetida');
});

// ---------------------------------------------------------------------------
await test('Charadas: opciones del actor, palabra oculta, acierto, puntos y avance de ronda', async () => {
  const { code, actor: host } = await createRoom('charadas', 'CharHost', 'zorro');
  const g1 = await joinRoom(code, 'CharGuest1', 'panda');
  const g2 = await joinRoom(code, 'CharGuest2', 'rana');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar charadas');
  let st = snap.session.state;
  eq(st.phase, 'choosing', 'fase elección');
  eq(st.actor_player_id, host.playerId, 'empieza actuando el anfitrión');
  eq(st.total_rounds, 3, '3 rondas con 3 jugadores');
  eq(st.word_options.length, 3, '3 opciones para el actor');
  assert(st.word_options.every((o: any) => typeof o.word === 'string' && typeof o.category === 'string'), 'opciones con palabra y categoría');
  const g1View = await state(code, g1.token);
  eq(g1View.session.state.word_options.length, 0, 'los adivinadores no ven opciones');
  eq(g1View.session.state.word, null, 'sin palabra visible');

  expectError(await action(code, g1.token, 'choose_word', { word_index: 0 }), 409, 'INVALID_MOVE', 'adivinador elige');
  expectError(await action(code, host.token, 'choose_word', { word_index: 99 }), 422, 'VALIDATION_ERROR', 'índice inválido');
  const chosenWord = st.word_options[1].word;
  snap = await act(code, host.token, 'choose_word', { word_index: 1 }, 'actor elige');
  st = snap.session.state;
  eq(st.phase, 'acting', 'fase actuación');
  eq(st.word, chosenWord, 'actor ve su palabra');
  const g2View = await state(code, g2.token);
  eq(g2View.session.state.word, null, 'adivinadores no ven la palabra en actuación');
  assert(typeof g2View.session.state.word_pattern === 'string' && g2View.session.state.word_pattern.includes('_'), 'patrón visible');

  expectError(await action(code, host.token, 'guess', { text: chosenWord }), 409, 'INVALID_MOVE', 'actor intenta adivinar');
  snap = await act(code, g1.token, 'guess', { text: 'zzzz' }, 'intento fallido');
  eq(snap.session.state.phase, 'acting', 'sigue actuando tras fallar');
  eq(snap.session.state.scores[g1.playerId], 0, 'sin puntos por fallo');
  snap = await act(code, g2.token, 'guess', { text: chosenWord.toUpperCase() }, 'acierto');
  st = snap.session.state;
  eq(st.phase, 'reveal', 'revelado tras acierto');
  eq(st.guessed_player_id, g2.playerId, 'acertó invitado 2');
  eq(st.scores[g2.playerId], 100, '+100 al adivinador');
  eq(st.scores[host.playerId], 50, '+50 al actor');
  eq(st.word, chosenWord, 'palabra revelada');

  await sleep(5400);
  snap = await state(code, host.token);
  st = snap.session.state;
  eq(st.phase, 'choosing', 'ronda 2 en elección');
  eq(st.round, 2, 'ronda 2');
  eq(st.actor_player_id, g1.playerId, 'actor rota al invitado 1');
  snap = await act(code, g1.token, 'choose_word', { word_index: 0 }, 'invitado elige');
  const word2 = snap.session.state.word;
  snap = await act(code, g1.token, 'skip', {}, 'actor se rinde');
  st = snap.session.state;
  eq(st.phase, 'reveal', 'rendirse revela');
  eq(st.round_reason, 'rendido', 'motivo rendido');
  eq(st.word, word2, 'se muestra la palabra al rendirse');
  eq(st.guessed_player_id, null, 'sin adivinador');
  eq(st.scores[g1.playerId], 0, 'no suma al rendirse');
});

// ---------------------------------------------------------------------------
await test('Teléfono descompuesto: cadena secreta, validaciones, dibujo, revelado y salida', async () => {
  const { code, actor: host } = await createRoom('telefono-descompuesto', 'TelHost', 'zorro');
  const g1 = await joinRoom(code, 'TelGuest1', 'panda');
  const g2 = await joinRoom(code, 'TelGuest2', 'rana');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar teléfono');
  let st = snap.session.state;
  eq(st.total_steps, 5, '5 pasos con 3 jugadores');
  eq(st.step_index, 0, 'empieza paso 0');
  eq(st.current_type, 'phrase', 'primer paso frase');
  eq(st.current_player_id, host.playerId, 'empieza el anfitrión');
  eq(st.previous_entry, null, 'sin paso anterior');
  eq(JSON.stringify(st.entries), '[]', 'entradas ocultas durante la partida');
  const g1View = await state(code, g1.token);
  eq(g1View.session.state.is_current_actor, false, 'invitado no actúa aún');
  eq(g1View.session.state.entries.length, 0, 'invitado no ve entradas');

  expectError(await action(code, g1.token, 'submit_phrase', { text: 'No me toca' }), 409, 'INVALID_MOVE', 'fuera de turno');
  expectError(await action(code, host.token, 'submit_phrase', { text: 'ab' }), 422, 'VALIDATION_ERROR', 'frase demasiado corta');
  snap = await act(code, host.token, 'submit_phrase', { text: 'Un gato bailando' }, 'frase inicial');
  st = snap.session.state;
  eq(st.step_index, 1, 'paso 1');
  eq(st.current_type, 'drawing', 'paso 2 dibujo');
  eq(st.current_player_id, g1.playerId, 'dibuja invitado 1');
  eq(st.previous_entry, null, 'otros no ven la frase anterior');
  const g1Turn = await state(code, g1.token);
  eq(g1Turn.session.state.previous_entry.type, 'phrase', 'dibujante ve frase anterior');
  eq(g1Turn.session.state.previous_entry.text, 'Un gato bailando', 'texto anterior correcto');
  expectError(
    await action(code, g1.token, 'submit_drawing', { strokes: [] }),
    422,
    'VALIDATION_ERROR',
    'dibujo vacío',
  );
  expectError(
    await action(code, g1.token, 'submit_drawing', { strokes: [{ color: '#000000', size: 8, points: [[1, 2]] }] }),
    422,
    'VALIDATION_ERROR',
    'color inválido',
  );
  expectError(
    await action(code, g1.token, 'submit_phrase', { text: 'Tipo incorrecto' }),
    409,
    'INVALID_MOVE',
    'acción de frase en paso de dibujo',
  );
  snap = await act(
    code,
    g1.token,
    'submit_drawing',
    { strokes: [{ color: '#FF6B5E', size: 16, points: [[100, 120], [500, 700]] }] },
    'dibujo válido',
  );
  st = snap.session.state;
  eq(st.step_index, 2, 'paso 2');
  eq(st.current_type, 'phrase', 'paso 3 frase');
  eq(st.current_player_id, g2.playerId, 'interpreta invitado 2');
  const g2Turn = await state(code, g2.token);
  eq(g2Turn.session.state.previous_entry.type, 'drawing', 'interprete ve dibujo');
  eq(g2Turn.session.state.previous_entry.strokes.length, 1, 'dibujo anterior con trazo');
  snap = await act(code, g2.token, 'submit_phrase', { text: 'Un gato en el techo' }, 'interpretación');
  eq(snap.session.state.step_index, 3, 'paso 3');
  eq(snap.session.state.current_type, 'drawing', 'paso 4 dibujo');
  eq(snap.session.state.current_player_id, host.playerId, 'dibuja anfitrión');
  snap = await act(
    code,
    host.token,
    'submit_drawing',
    { strokes: [{ color: '#45C4EC', size: 8, points: [[50, 50], [900, 900]] }] },
    'segundo dibujo',
  );
  eq(snap.session.state.current_player_id, g1.playerId, 'interpreta invitado 1');
  snap = await act(code, g1.token, 'submit_phrase', { text: 'Un animal azul' }, 'frase final');
  st = snap.session.state;
  eq(snap.room.status, 'finished', 'cadena terminada');
  eq(st.phase, 'finished', 'fase final');
  eq(st.entries.length, 5, '5 entradas reveladas');
  eq(
    JSON.stringify(st.entries.map((e: any) => e.type)),
    JSON.stringify(['phrase', 'drawing', 'phrase', 'drawing', 'phrase']),
    'alternancia de tipos',
  );
  eq(st.entries[0].text, 'Un gato bailando', 'primera frase conservada');
  eq(st.entries[4].text, 'Un animal azul', 'última frase conservada');
  eq(snap.results.length, 3, 'resultados de los 3 jugadores');

  // Salida del actor actual: el siguiente asume el paso
  const second = await createRoom('telefono-descompuesto', 'TelHost2', 'zorro');
  const s1 = await joinRoom(second.code, 'TelGuest3', 'panda');
  const s2 = await joinRoom(second.code, 'TelGuest4', 'rana');
  let snap2 = expectOk(await api('POST', `/rooms/${second.code}/start`, { token: second.actor.token }), 'iniciar teléfono 2');
  snap2 = await act(second.code, second.actor.token, 'submit_phrase', { text: 'Frase inicial' }, 'frase inicial 2');
  expectOk(await api('POST', `/rooms/${second.code}/leave`, { token: s1.token }), 'sale el dibujante');
  snap2 = await state(second.code, second.actor.token);
  eq(snap2.room.status, 'playing', 'sigue en juego tras salir el actor');
  eq(snap2.session.state.current_player_id, s2.playerId, 'el siguiente toma el paso');
  eq(snap2.session.state.step_index, 1, 'mismo paso pendiente');
  const s2View = await state(second.code, s2.token);
  eq(s2View.session.state.is_current_actor, true, 'nuevo actor puede actuar');
});

// ---------------------------------------------------------------------------
await test('¿Quién soy?: categorías, chat manual de Sí/No, descartes privados y bloqueo', async () => {
  const { code, actor: host } = await createRoom('quien-soy', 'WhoHost', 'zorro');
  const g1 = await joinRoom(code, 'WhoGuest1', 'panda');
  const g2 = await joinRoom(code, 'WhoGuest2', 'rana');
  let snap = await state(code, host.token);
  eq(snap.mode.categories.length, 4, '4 categorías disponibles');
  eq(snap.mode.selected_category, 'animales', 'categoría por defecto animales');
  expectError(await api('POST', `/rooms/${code}/settings`, { token: g1.token, body: { category: 'trabajos' } }), 403, 'FORBIDDEN', 'invitado cambia categoría');
  expectError(await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { category: 'no-existe' } }), 422, 'VALIDATION_ERROR', 'categoría inválida');
  snap = expectOk(await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { category: 'trabajos' } }), 'elegir trabajos');
  eq(snap.settings.category, 'trabajos', 'ajuste guardado');
  eq(snap.mode.selected_category, 'trabajos', 'modo refleja categoría');

  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar quién soy');
  let st = snap.session.state;
  eq(st.phase, 'playing', 'fase jugando');
  eq(st.category, 'trabajos', 'categoría de partida');
  eq(st.category_label, 'Trabajos', 'etiqueta de categoría');
  eq(st.characters.length, 24, '24 personajes de trabajos');
  assert(st.questions.length >= 30, 'más de 30 ideas de pregunta de trabajos');
  eq(st.your_character_id, null, 'personaje propio oculto');
  eq(st.your_solved, false, 'sin resolver');
  eq(st.eliminated.length, 0, 'sin descartes iniciales');
  eq(st.chat.length, 0, 'chat vacío al inicio');
  assert(!('candidates' in st) && !('history' in st), 'sin filtro automático de candidatos');
  eq(Object.keys(st.others_secrets).length, 2, 've los secretos de los otros dos');
  assert(!(String(host.playerId) in st.others_secrets), 'no aparece su propio secreto');

  // Pregunta libre del anfitrión: queda pendiente hasta que otro jugador responde.
  expectError(await action(code, host.token, 'ask', { text: 'a' }), 422, 'VALIDATION_ERROR', 'pregunta demasiado corta');
  snap = await act(code, host.token, 'ask', { text: '  ¿Trabajo   en un hospital? ' }, 'pregunta libre');
  st = snap.session.state;
  eq(st.chat.length, 1, 'una pregunta en el chat');
  eq(st.chat[0].type, 'question', 'tipo pregunta');
  eq(st.chat[0].text, '¿Trabajo en un hospital?', 'texto normalizado');
  eq(st.chat[0].answer, null, 'pendiente de respuesta manual');
  expectError(await action(code, host.token, 'ask', { text: '¿Otra pregunta?' }), 409, 'INVALID_MOVE', 'una sola pregunta pendiente por jugador');
  expectError(await action(code, host.token, 'answer', { question_id: st.chat[0].id, answer: true }), 403, 'FORBIDDEN', 'no se responde la propia pregunta');
  expectError(await action(code, g1.token, 'answer', { question_id: 'm999', answer: true }), 422, 'VALIDATION_ERROR', 'pregunta inexistente');
  expectError(await action(code, g1.token, 'answer', { question_id: st.chat[0].id, answer: 'si' }), 422, 'VALIDATION_ERROR', 'respuesta no booleana');
  snap = await act(code, g1.token, 'answer', { question_id: st.chat[0].id, answer: true }, 'respuesta manual de invitado 1');
  st = snap.session.state;
  eq(st.chat[0].answer, true, 'respuesta Sí guardada');
  eq(st.chat[0].answered_by, g1.playerId, 'autor de la respuesta registrado');
  expectError(await action(code, g2.token, 'answer', { question_id: st.chat[0].id, answer: false }), 409, 'INVALID_MOVE', 'una pregunta respondida no se cambia');

  // Otra pregunta (de invitado 1) respondida por el anfitrión con No.
  snap = await act(code, g1.token, 'ask', { text: '¿Uso uniforme?' }, 'pregunta de invitado 1');
  const secondQuestion = snap.session.state.chat.find((event: any) => event.player_id === g1.playerId && event.answer === null);
  assert(secondQuestion, 'pregunta pendiente de invitado 1');
  snap = await act(code, host.token, 'answer', { question_id: secondQuestion.id, answer: false }, 'respuesta manual del anfitrión');
  st = snap.session.state;
  const answeredSecond = st.chat.find((event: any) => event.id === secondQuestion.id);
  eq(answeredSecond.answer, false, 'respuesta No guardada');
  eq(answeredSecond.answered_by, host.playerId, 'anfitrión como autor de la respuesta');

  // Descartes manuales privados (no hay filtrado automático por respuestas).
  snap = await act(code, host.token, 'set_eliminated', { ids: [1, 2, 3] }, 'descartes manuales');
  eq(JSON.stringify(snap.session.state.eliminated), JSON.stringify([1, 2, 3]), 'descartes guardados para el anfitrión');
  const g1View = await state(code, g1.token);
  eq(g1View.session.state.eliminated.length, 0, 'los descartes ajenos son privados');
  expectError(await action(code, host.token, 'set_eliminated', { ids: [99] }), 422, 'VALIDATION_ERROR', 'descarte inválido');

  // Acusación fallida de invitado 1 usando el secreto visible de invitado 2: bloqueo de 6 s.
  const g1State = g1View.session.state;
  const wrongId = g1State.others_secrets[String(g2.playerId)];
  assert(typeof wrongId === 'number', 'secreto de invitado 2 visible para invitado 1');
  snap = await act(code, g1.token, 'guess', { character_id: wrongId }, 'acusación fallida');
  st = snap.session.state;
  eq(st.your_solved, false, 'sigue sin resolver');
  eq(st.chat[st.chat.length - 1].type, 'guess', 'la acusación aparece en el chat');
  eq(st.chat[st.chat.length - 1].correct, false, 'fallo registrado');
  assert(st.your_guess_blocked_until > snap.server_time, 'bloqueo activo tras fallar');
  expectError(await action(code, g1.token, 'guess', { character_id: wrongId }), 409, 'INVALID_MOVE', 'bloqueo impide acusar');

  // Salidas: al quedar solo el anfitrión, termina por abandono.
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: g1.token }), 'sale invitado 1');
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: g2.token }), 'sale invitado 2');
  snap = await state(code, host.token);
  eq(snap.room.status, 'finished', 'partida terminada al quedar uno');
  eq(snap.results.length, 1, 'un resultado');
  eq(snap.results[0].player_id, host.playerId, 'gana el anfitrión por abandono');
  assert(snap.session.state.chat.length >= 3, 'el chat se conserva al finalizar');
});

// ---------------------------------------------------------------------------
await test('Modo por equipos: asignación equilibrada, intercambio, inicio y puntaje por equipo', async () => {
  const { code, actor: host } = await createRoom('ahorcado', 'TeamHost', 'zorro');
  const g1 = await joinRoom(code, 'TeamGuest1', 'panda');
  const g2 = await joinRoom(code, 'TeamGuest2', 'rana');
  let snap = expectOk(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'teams' } }), 'modo equipos');
  eq(snap.mode.type, 'teams', 'tipo equipos');
  eq(snap.mode.teams.length, 2, 'dos equipos');
  eq(snap.mode.teams[0].name, 'Equipo Coral', 'nombre equipo 1');
  eq(snap.mode.teams[1].name, 'Equipo Azul', 'nombre equipo 2');
  const teamOf = (playerId: number) => snap.players.find((p: any) => p.id === playerId)?.team;
  eq(teamOf(host.playerId), 1, 'anfitrión en equipo 1');
  eq(teamOf(g1.playerId), 2, 'invitado 1 en equipo 2');
  eq(teamOf(g2.playerId), 1, 'invitado 2 en equipo 1');
  eq(snap.mode.teams[0].player_ids.length, 2, 'equipo 1 con 2 jugadores');
  eq(snap.mode.teams[1].player_ids.length, 1, 'equipo 2 con 1 jugador');

  // Nuevo jugador se asigna al equipo con menos jugadores.
  const g3 = await joinRoom(code, 'TeamGuest3', 'leon');
  snap = await state(code, host.token);
  eq(teamOf(g3.playerId), 2, 'nuevo jugador va al equipo con menos gente');

  expectError(await api('POST', `/rooms/${code}/team`, { token: g1.token, body: { player_id: g3.playerId, team: 1 } }), 403, 'FORBIDDEN', 'invitado cambia equipo');
  expectError(await api('POST', `/rooms/${code}/team`, { token: host.token, body: { player_id: g3.playerId, team: 9 } }), 422, 'VALIDATION_ERROR', 'equipo inválido');
  expectError(await api('POST', `/rooms/${code}/team`, { token: host.token, body: { player_id: 999999, team: 1 } }), 404, 'PLAYER_NOT_FOUND', 'jugador inexistente');
  snap = expectOk(await api('POST', `/rooms/${code}/team`, { token: host.token, body: { player_id: g2.playerId, team: 2 } }), 'mover invitado 2');
  eq(teamOf(g2.playerId), 2, 'invitado 2 movido a equipo 2');
  eq(snap.mode.teams[0].player_ids.length, 1, 'equipo 1 con 1 jugador');
  eq(snap.mode.teams[1].player_ids.length, 3, 'equipo 2 con 3 jugadores');

  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar equipos');
  eq(snap.room.status, 'playing', 'partida iniciada');
  eq(snap.mode.type, 'teams', 'sigue en equipos');
  eq(snap.mode.teams[0].score, 0, 'puntaje inicial equipo 1');
  eq(snap.mode.teams[1].score, 0, 'puntaje inicial equipo 2');

  const order = [host, g1, g2, g3];
  for (let i = 0; i < HANGMAN_SAFE_WRONG.length; i++) {
    snap = await act(code, order[i % order.length].token, 'guess_letter', { letter: HANGMAN_SAFE_WRONG[i] }, `equipo fallo ${i + 1}`);
  }
  const teamTokens = new Map<number, string>([
    [host.playerId, host.token],
    [g1.playerId, g1.token],
    [g2.playerId, g2.token],
    [g3.playerId, g3.token],
  ]);
  snap = await finishHangman(code, teamTokens, snap);
  eq(snap.room.status, 'finished', 'termina la partida');
  eq(snap.results.length, 4, 'resultados individuales');
  const scoreByPlayer = new Map<number, number>(snap.results.map((r: any) => [r.player_id, r.score]));
  const expectedTeamScores = [1, 2].map((teamId) =>
    snap.players
      .filter((player: any) => player.team === teamId)
      .reduce((total: number, player: any) => total + (scoreByPlayer.get(player.id) ?? 0), 0),
  );
  eq(snap.mode.teams[0].score, expectedTeamScores[0], 'equipo 1 suma los puntos de sus integrantes');
  eq(snap.mode.teams[1].score, expectedTeamScores[1], 'equipo 2 suma los puntos de sus integrantes');
  const maxTeamScore = Math.max(...expectedTeamScores);
  const expectedWinners = expectedTeamScores
    .map((score, index) => (score === maxTeamScore ? index + 1 : null))
    .filter((teamId): teamId is number => teamId !== null);
  eq(JSON.stringify(snap.mode.winning_team_ids), JSON.stringify(expectedWinners), 'ganadores por puntaje de equipo');

  // En equipos se puede pedir revancha y reiniciar mientras se juega.
  let again = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'revancha equipos');
  eq(again.room.status, 'playing', 'revancha equipos en juego');
  eq(again.mode.type, 'teams', 'conserva modo equipos');
  again = expectOk(await api('POST', `/rooms/${code}/restart`, { token: host.token }), 'reiniciar equipos');
  eq(again.room.status, 'playing', 'reinicio permitido en equipos');
  eq(again.mode.type, 'teams', 'sigue en modo equipos tras reiniciar');
});

// ---------------------------------------------------------------------------
await test('Torneo: 4 jugadores, llaves, espectadores, avance automático, campeón y otra revancha', async () => {
  // Con 3 jugadores no se puede iniciar torneo
  const { code: code3, actor: t1 } = await createRoom('tres-en-raya', 'TourA', 'zorro');
  expectOk(await api('POST', `/rooms/${code3}/mode`, { token: t1.token, body: { mode: 'tournament' } }), 'modo torneo con 3');
  await joinRoom(code3, 'TourB', 'panda');
  await joinRoom(code3, 'TourC', 'rana');
  let snap3 = await state(code3, t1.token);
  eq(snap3.mode.can_start, false, 'no se puede iniciar torneo con 3');
  assert(typeof snap3.mode.block_reason === 'string' && snap3.mode.block_reason.includes('4 u 8'), 'motivo visible');
  eq(snap3.mode.max_players, 8, 'sala de torneo admite hasta 8');
  expectError(await api('POST', `/rooms/${code3}/start`, { token: t1.token }), 409, 'NOT_ENOUGH_PLAYERS', 'iniciar torneo con 3');

  const { code, actor: p1 } = await createRoom('tres-en-raya', 'Tour1', 'zorro');
  let snap = expectOk(await api('POST', `/rooms/${code}/mode`, { token: p1.token, body: { mode: 'tournament' } }), 'modo torneo');
  eq(snap.mode.type, 'tournament', 'tipo torneo');
  const p2 = await joinRoom(code, 'Tour2', 'panda');
  const p3 = await joinRoom(code, 'Tour3', 'rana');
  const p4 = await joinRoom(code, 'Tour4', 'leon');
  const actors = new Map<number, Actor>([
    [p1.playerId, p1],
    [p2.playerId, p2],
    [p3.playerId, p3],
    [p4.playerId, p4],
  ]);
  const actorOf = (id: number): Actor => {
    const actor = actors.get(id);
    assert(actor, `actor ${id} debe existir`);
    return actor;
  };
  snap = await state(code, p1.token);
  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: p1.token }), 'iniciar torneo');
  eq(snap.room.status, 'playing', 'torneo en juego');
  eq(snap.mode.matches.length, 3, '3 partidos en llave de 4');
  eq(snap.mode.matches[0].round_name, 'Semifinal', 'primera semifinal');
  eq(snap.mode.matches[1].round_name, 'Semifinal', 'segunda semifinal');
  eq(snap.mode.matches[2].round_name, 'Final', 'final');
  eq(snap.mode.current_match_index, 0, 'partido actual 0');
  eq(snap.session.state.player_ids.length, 2, 'solo juegan 2 en la semifinal');
  const match0 = snap.mode.matches[0];
  eq(JSON.stringify(snap.session.state.player_ids), JSON.stringify([match0.p1, match0.p2]), 'sesión con jugadores del partido 0');

  const spectatorId = [p1.playerId, p2.playerId, p3.playerId, p4.playerId].find(
    (id) => id !== match0.p1 && id !== match0.p2,
  )!;
  expectError(await action(code, actorOf(spectatorId).token, 'move', { index: 0 }), 409, 'INVALID_MOVE', 'espectador no juega');

  const playTttWin = async (matchIndex: number) => {
    let s = await state(code, p1.token);
    const match = s.mode.matches[matchIndex];
    const current = s.session.state;
    const firstId = current.player_ids[0];
    const secondId = current.player_ids[1];
    const first = actorOf(firstId);
    const second = actorOf(secondId);
    for (const [actor, index] of [[first, 0], [second, 3], [first, 1], [second, 4], [first, 2]] as Array<[Actor, number]>) {
      s = await act(code, actor.token, 'move', { index }, `ttt torneo ${matchIndex} índice ${index}`);
    }
    return { snap: s, winner: firstId, loser: secondId, match };
  };

  const semi1 = await playTttWin(0);
  snap = semi1.snap;
  eq(snap.room.status, 'playing', 'el torneo sigue tras la semifinal 1');
  eq(snap.mode.matches[0].winner, semi1.winner, 'ganador registrado en llave 0');
  eq(snap.mode.current_match_index, 1, 'avanza automáticamente a la semifinal 2');
  eq(snap.mode.last_result.winner_player_id, semi1.winner, 'último resultado visible');
  eq(JSON.stringify(snap.session.state.player_ids), JSON.stringify([snap.mode.matches[1].p1, snap.mode.matches[1].p2]), 'nueva sesión de semifinal 2');

  const semi2 = await playTttWin(1);
  snap = semi2.snap;
  eq(snap.room.status, 'playing', 'el torneo sigue tras la semifinal 2');
  eq(snap.mode.current_match_index, 2, 'avanza a la final');
  eq(snap.mode.matches[2].p1, semi1.winner, 'finalista 1');
  eq(snap.mode.matches[2].p2, semi2.winner, 'finalista 2');
  const finalIds = snap.session.state.player_ids;
  eq(finalIds.length, 2, 'final con 2 jugadores');
  assert([semi1.winner, semi2.winner].every((id) => finalIds.includes(id)), 'final entre los dos ganadores');

  expectError(await action(code, actorOf(semi1.loser).token, 'move', { index: 0 }), 409, 'INVALID_MOVE', 'eliminado mira la final');

  const finalResult = await playTttWin(2);
  snap = finalResult.snap;
  eq(snap.room.status, 'finished', 'el torneo termina tras la final');
  eq(snap.mode.champion_player_id, finalResult.winner, 'campeón registrado');
  eq(snap.mode.matches[2].winner, finalResult.winner, 'ganador de la final');
  eq(snap.results.length, 2, 'resultados de la final');
  eq(snap.results[0].player_id, finalResult.winner, 'resultado final con ganador');
  eq(snap.results[0].outcome, 'win', 'outcome win en final');

  expectError(await api('POST', `/rooms/${code}/restart`, { token: p1.token }), 409, 'ACTION_NOT_ALLOWED', 'no reiniciar en torneo');
  snap = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: p1.token }), 'jugar otro torneo');
  eq(snap.room.status, 'playing', 'nuevo torneo en juego');
  eq(snap.mode.current_match_index, 0, 'nuevo torneo empieza en 0');
  eq(snap.mode.champion_player_id, null, 'sin campeón todavía');
  assert(snap.mode.matches.every((m: any) => m.winner === null), 'llaves limpias');
  eq(snap.session.state.player_ids.length, 2, 'nueva primera semifinal con 2 jugadores');
});

// ---------------------------------------------------------------------------
await test('Torneo: walkover automático cuando un jugador sale de la llave', async () => {
  const { code, actor: p1 } = await createRoom('tres-en-raya', 'WO1', 'zorro');
  expectOk(await api('POST', `/rooms/${code}/mode`, { token: p1.token, body: { mode: 'tournament' } }), 'modo torneo walkover');
  const p2 = await joinRoom(code, 'WO2', 'panda');
  const p3 = await joinRoom(code, 'WO3', 'rana');
  const p4 = await joinRoom(code, 'WO4', 'leon');
  const actors = new Map<number, Actor>([
    [p1.playerId, p1],
    [p2.playerId, p2],
    [p3.playerId, p3],
    [p4.playerId, p4],
  ]);
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: p1.token }), 'iniciar torneo walkover');
  const match0 = snap.mode.matches[0];
  const match1 = snap.mode.matches[1];
  // Sale un jugador (nunca el anfitrión, porque cerraría la sala) de la segunda semifinal, que aún no se juega.
  const hostId = p1.playerId;
  const leaverId = match1.p1 !== hostId ? match1.p1 : match1.p2;
  const stayerId = leaverId === match1.p1 ? match1.p2 : match1.p1;
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: actors.get(leaverId)!.token }), 'sale jugador de semifinal futura');

  // Se juega la primera semifinal; match1 debe resolverse por walkover y arrancar la final.
  const firstId = match0.p1;
  const secondId = match0.p2;
  const first = actors.get(firstId)!;
  const second = actors.get(secondId)!;
  for (const [actor, index] of [[first, 0], [second, 3], [first, 1], [second, 4], [first, 2]] as Array<[Actor, number]>) {
    snap = await act(code, actor.token, 'move', { index }, `walkover semifinal índice ${index}`);
  }
  eq(snap.room.status, 'playing', 'sigue el torneo con la final');
  eq(snap.mode.current_match_index, 2, 'salta la semifinal 2 y llega a la final');
  eq(snap.mode.matches[1].winner, stayerId, 'el rival avanza por walkover');
  eq(snap.mode.matches[1].walkover, true, 'marcado como walkover');
  eq(snap.mode.matches[2].p1, firstId, 'finalista 1');
  eq(snap.mode.matches[2].p2, stayerId, 'finalista 2 por walkover');
  eq(JSON.stringify(snap.session.state.player_ids), JSON.stringify([firstId, stayerId]), 'final arranca automáticamente');
});

// ---------------------------------------------------------------------------
await test('Torneo: si un semifinalista sale en pleno partido, el rival avanza', async () => {
  const { code, actor: p1 } = await createRoom('tres-en-raya', 'LeaveTour1', 'zorro');
  expectOk(await api('POST', `/rooms/${code}/mode`, { token: p1.token, body: { mode: 'tournament' } }), 'modo torneo salida');
  const p2 = await joinRoom(code, 'LeaveTour2', 'panda');
  const p3 = await joinRoom(code, 'LeaveTour3', 'rana');
  const p4 = await joinRoom(code, 'LeaveTour4', 'leon');
  const actors = new Map<number, Actor>([
    [p1.playerId, p1],
    [p2.playerId, p2],
    [p3.playerId, p3],
    [p4.playerId, p4],
  ]);
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: p1.token }), 'iniciar torneo salida');
  const match0 = snap.mode.matches[0];
  const hostId = p1.playerId;
  const leaver = match0.p1 !== hostId ? match0.p1 : match0.p2;
  const stayer = leaver === match0.p1 ? match0.p2 : match0.p1;
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: actors.get(leaver)!.token }), 'semifinalista abandona');
  snap = await state(code, p1.token);
  eq(snap.room.status, 'playing', 'el torneo continúa');
  eq(snap.mode.matches[0].winner, stayer, 'el rival avanza por abandono');
  eq(snap.mode.current_match_index, 1, 'arranca la segunda semifinal');
  eq(snap.session.state.player_ids.length, 2, 'nueva semifinal con 2 jugadores');
  eq(snap.mode.matches[0].winner, stayer, 'sin sesión colgada del partido abandonado');
});

// ---------------------------------------------------------------------------
await test('Liga "Todos contra todos": playlist, avance, tabla, campeones, nueva liga y validaciones', async () => {
  const { code, actor: host } = await createRoom('ahorcado', 'LeagueHost', 'zorro');
  const guest = await joinRoom(code, 'LeagueGuest', 'panda');

  expectError(await api('POST', `/rooms/${code}/mode`, { token: guest.token, body: { mode: 'league', playlist: ['ahorcado', 'charadas'] } }), 403, 'FORBIDDEN', 'invitado configura liga');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'league', playlist: ['ahorcado'] } }), 422, 'VALIDATION_ERROR', 'playlist de 1 juego');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'league', playlist: ['charadas', 'ahorcado'] } }), 422, 'VALIDATION_ERROR', 'playlist no empieza por el juego base');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'league', playlist: ['ahorcado', 'ahorcado'] } }), 422, 'VALIDATION_ERROR', 'juegos repetidos');
  expectError(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'league', playlist: ['ahorcado', 'tres-en-raya'] } }), 422, 'VALIDATION_ERROR', 'juego no compatible con liga');

  let snap = expectOk(
    await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'league', playlist: ['ahorcado', 'charadas'] } }),
    'configurar liga',
  );
  eq(snap.mode.type, 'league', 'tipo liga');
  eq(
    JSON.stringify(snap.mode.playlist_games.map((g: any) => g.slug)),
    JSON.stringify(['ahorcado', 'charadas']),
    'playlist ordenada',
  );
  eq(snap.mode.index, 0, 'índice inicial 0');
  eq(snap.mode.total, 2, 'total 2 juegos');
  eq(snap.mode.next_game.slug, 'charadas', 'siguiente juego visible');
  eq(snap.mode.league_standings.length, 2, 'tabla con 2 jugadores');
  assert(snap.mode.league_standings.every((r: any) => r.points === 0 && r.games_played === 0), 'tabla en cero');

  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar liga');
  eq(snap.room.status, 'playing', 'liga en juego');
  eq(snap.room.game.slug, 'ahorcado', 'primer juego de la liga');
  eq(snap.mode.type, 'league', 'modo liga activo');

  // Juego 1: ahorcado. Los puntos de liga se asignan según la posición en los resultados.
  let actorIndex = 0;
  for (const letter of HANGMAN_SAFE_WRONG) {
    const actor = actorIndex % 2 === 0 ? host : guest;
    actorIndex++;
    snap = await act(code, actor.token, 'guess_letter', { letter }, `liga ahorcado fallo ${letter}`);
  }
  const leagueTokens = new Map<number, string>([
    [host.playerId, host.token],
    [guest.playerId, guest.token],
  ]);
  snap = await finishHangman(code, leagueTokens, snap);
  eq(snap.room.status, 'finished', 'termina el juego 1 de la liga');
  eq(snap.results.length, 2, 'resultados del juego 1');
  eq(snap.mode.index, 0, 'sigue en índice 0 hasta avanzar');
  eq(snap.mode.next_game.slug, 'charadas', 'siguiente juego charadas');
  eq(snap.mode.league_standings.length, 2, 'tabla tras juego 1');
  const pointsAfterGame1 = new Map<number, number>();
  for (const result of snap.results) {
    pointsAfterGame1.set(result.player_id, leaguePointsFor(result.position));
  }
  assert(
    snap.mode.league_standings.every(
      (r: any) => r.games_played === 1 && r.points === (pointsAfterGame1.get(r.player_id) ?? -1),
    ),
    'los puntos de liga corresponden a la posición del juego 1',
  );
  expectError(await api('POST', `/rooms/${code}/restart`, { token: host.token }), 409, 'ACTION_NOT_ALLOWED', 'no reiniciar en liga');
  expectError(await api('POST', `/rooms/${code}/league/next`, { token: guest.token }), 403, 'FORBIDDEN', 'invitado avanza liga');

  snap = expectOk(await api('POST', `/rooms/${code}/league/next`, { token: host.token }), 'siguiente juego de liga');
  eq(snap.room.status, 'playing', 'juego 2 en curso');
  eq(snap.room.game.slug, 'charadas', 'sala muestra el juego de la sesión actual');
  eq(snap.mode.index, 1, 'índice 1');
  eq(snap.mode.next_game, null, 'no hay más juegos después');
  assert(
    snap.mode.league_standings.every(
      (r: any) => r.points === (pointsAfterGame1.get(r.player_id) ?? -1) && r.games_played === 1,
    ),
    'tabla conservada al pasar al juego 2',
  );
  eq(snap.session.state.phase, 'choosing', 'charadas inicia en elección');

  // Juego 2: charadas con 2 rondas (rendirse en ambas para terminar rápido)
  snap = await act(code, host.token, 'choose_word', { word_index: 0 }, 'charadas liga ronda 1 elige');
  snap = await act(code, host.token, 'skip', {}, 'charadas liga ronda 1 rinde');
  eq(snap.session.state.phase, 'reveal', 'revelado ronda 1');
  await sleep(5400);
  snap = await state(code, host.token);
  eq(snap.session.state.phase, 'choosing', 'ronda 2 de charadas');
  eq(snap.session.state.actor_player_id, guest.playerId, 'invitado actúa en ronda 2');
  snap = await act(code, guest.token, 'choose_word', { word_index: 0 }, 'charadas liga ronda 2 elige');
  snap = await act(code, guest.token, 'skip', {}, 'charadas liga ronda 2 rinde');
  await sleep(5400);
  snap = await state(code, host.token);
  eq(snap.room.status, 'finished', 'liga terminada tras el juego 2');
  eq(snap.mode.index, 1, 'índice final 1');
  eq(snap.mode.next_game, null, 'sin siguiente juego');
  // Charadas termina empatada sin puntos: ambos suman 10 de liga por el primer puesto.
  const finalPoints = new Map<number, number>();
  for (const [playerId, points] of pointsAfterGame1) finalPoints.set(playerId, points + 10);
  assert(
    snap.mode.league_standings.every(
      (r: any) => r.games_played === 2 && r.points === (finalPoints.get(r.player_id) ?? -1),
    ),
    'la tabla suma 10 puntos por el empate en charadas',
  );
  const maxFinalPoints = Math.max(...finalPoints.values());
  const expectedChampions = [...finalPoints.entries()]
    .filter(([, points]) => points === maxFinalPoints)
    .map(([playerId]) => playerId)
    .sort((a, b) => a - b);
  eq(JSON.stringify(snap.mode.champion_player_ids), JSON.stringify(expectedChampions), 'campeones de la liga');

  // Revancha en liga final inicia una liga nueva.
  snap = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'nueva liga');
  eq(snap.room.status, 'playing', 'nueva liga iniciada');
  eq(snap.room.game.slug, 'ahorcado', 'nueva liga empieza por el juego base');
  eq(snap.mode.index, 0, 'índice reiniciado');
  assert(
    snap.mode.league_standings.every((r: any) => r.points === 0 && r.games_played === 0),
    'puntuaciones de liga reiniciadas',
  );
  eq(snap.mode.champion_player_ids.length, 0, 'sin campeones al reiniciar');

  // Validación: si un juego de la playlist no admite la cantidad de jugadores, no se puede iniciar.
  const big = await createRoom('trivia-familiar', 'BigHost', 'zorro');
  for (let i = 0; i < 4; i++) {
    await joinRoom(big.code, `BigGuest${i}`, 'panda');
  }
  let bigSnap = expectOk(
    await api('POST', `/rooms/${big.code}/mode`, { token: big.actor.token, body: { mode: 'league', playlist: ['trivia-familiar', 'memoria'] } }),
    'liga con 5 jugadores',
  );
  eq(bigSnap.mode.can_start, false, '5 jugadores no permiten memoria (máx. 4)');
  assert(String(bigSnap.mode.block_reason).includes('Memoria'), 'motivo menciona a Memoria');
  expectError(await api('POST', `/rooms/${big.code}/start`, { token: big.actor.token }), 409, 'TOO_MANY_PLAYERS', 'iniciar liga con demasiados jugadores');
});

// ---------------------------------------------------------------------------
await test('Torneo de 8 jugadores: capacidad de sala y llave de cuartos a final', async () => {
  const { code, actor: host } = await createRoom('tres-en-raya', 'T8Host', 'zorro');
  expectOk(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'tournament' } }), 'modo torneo 8');
  const avatars = ['panda', 'rana', 'leon', 'tigre', 'koala', 'pinguino', 'unicornio'];
  for (let i = 0; i < 7; i++) {
    await joinRoom(code, `T8Guest${i + 1}`, avatars[i]);
  }
  const preview = expectOk(await api('GET', `/rooms/${code}/preview`), 'preview torneo 8');
  eq(preview.max_players, 8, 'preview con capacidad de torneo');
  expectError(await api('POST', `/rooms/${code}/join`, { body: { nickname: 'T8Sobra', avatar: 'gato' } }), 409, 'ROOM_FULL', 'noveno jugador rechazado');
  let snap = await state(code, host.token);
  eq(snap.mode.can_start, true, '8 jugadores listos para torneo');
  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar torneo de 8');
  eq(snap.mode.matches.length, 7, '7 partidos en llave de 8');
  eq(snap.mode.matches.filter((m: any) => m.round_name === 'Cuartos de final').length, 4, '4 cuartos de final');
  eq(snap.mode.matches.filter((m: any) => m.round_name === 'Semifinal').length, 2, '2 semifinales');
  eq(snap.mode.matches.filter((m: any) => m.round_name === 'Final').length, 1, '1 final');
  eq(snap.mode.current_match_index, 0, 'empieza por el primer cuarto de final');
  eq(snap.session.state.player_ids.length, 2, 'solo 2 juegan el primer partido');
});

// ---------------------------------------------------------------------------
await test('Modo por equipos: el puntaje del equipo suma los puntos individuales', async () => {
  const { code, actor: host } = await createRoom('charadas', 'TeamPtsHost', 'zorro');
  const guest = await joinRoom(code, 'TeamPtsGuest', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'teams' } }), 'equipos para puntaje');
  eq(snap.mode.teams[0].player_ids[0], host.playerId, 'anfitrión en equipo coral');
  eq(snap.mode.teams[1].player_ids[0], guest.playerId, 'invitado en equipo azul');
  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar charadas por equipos');
  const chosenWord = snap.session.state.word_options[0].word;
  snap = await act(code, host.token, 'choose_word', { word_index: 0 }, 'actor elige');
  snap = await act(code, guest.token, 'guess', { text: chosenWord }, 'invitado acierta');
  eq(snap.session.state.phase, 'reveal', 'revelado');
  eq(snap.mode.teams[0].score, 50, 'equipo coral suma 50 del actor');
  eq(snap.mode.teams[1].score, 100, 'equipo azul suma 100 del adivinador');
  eq(snap.mode.winning_team_ids.length, 0, 'sin ganador hasta terminar');
});

console.log(`\nResultado: ${passed} pruebas aprobadas, ${failed} fallidas.\n`);
if (failed > 0) {
  console.log('Fallos:');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}

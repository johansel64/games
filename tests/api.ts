/**
 * Pruebas de integración de la API de Game Hub.
 * Requiere un servidor PHP apuntando a una base de datos de pruebas limpia.
 * Uso: API_URL=http://127.0.0.1:8001/api bun run tests/api.ts
 */
import { randomUUID } from 'node:crypto';

const API = process.env.API_URL ?? 'http://127.0.0.1:8001/api';

type Json = Record<string, any>;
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
  return {
    status: response.status,
    ok: response.ok && json.ok === true,
    data: json.data ?? null,
    error: json.error ?? null,
  };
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

function moveId(): string {
  return `m_${randomUUID().replace(/-/g, '')}`;
}

async function gameAction(code: string, token: string, type: string, payload: Json, clientMoveId = moveId()): Promise<ApiResult> {
  return api('POST', `/rooms/${code}/game/action`, {
    token,
    body: { client_move_id: clientMoveId, type, payload },
  });
}

interface Actor {
  token: string;
  playerId: number;
  nickname: string;
}

async function createRoom(slug: string, nickname: string, avatar: string): Promise<{ code: string; actor: Actor; snapshot: any; token: string }> {
  const data = expectOk(await api('POST', '/rooms', { body: { game_slug: slug, nickname, avatar } }), `crear sala ${slug}`);
  const actor: Actor = { token: data.token, playerId: data.snapshot.viewer.player_id, nickname };
  return { code: data.code, actor, snapshot: data.snapshot, token: data.token };
}

async function joinRoom(code: string, nickname: string, avatar: string, existingToken?: string): Promise<{ actor: Actor; snapshot: any; token: string | null }> {
  const data = expectOk(
    await api('POST', `/rooms/${code}/join`, { token: existingToken, body: { nickname, avatar } }),
    `unirse ${code}`,
  );
  const actor: Actor = { token: data.token ?? existingToken!, playerId: data.snapshot.viewer.player_id, nickname };
  return { actor, snapshot: data.snapshot, token: data.token ?? null };
}

async function state(code: string, token: string, after: number | null = null): Promise<any> {
  const suffix = after !== null ? `?after_reaction_id=${after}` : '';
  return expectOk(await api('GET', `/rooms/${code}/state${suffix}`, { token }), `estado ${code}`);
}

console.log(`\nGame Hub · Pruebas de API contra ${API}\n`);

// ---------------------------------------------------------------------------
await test('Salud y catálogo de juegos (22 disponibles, con Bingo, Ajedrez, Buscaminas, Carrera Nube, Circuito Neón 3D, Veintiuno Familiar, Memoria Galáctica, Diana Cósmica 3D y Saltarín Estelar)', async () => {
  const health = expectOk(await api('GET', '/health'), 'health');
  eq(health.status, 'ok', 'health.status');
  eq(health.database, 'ok', 'health.database');

  const games: any[] = expectOk(await api('GET', '/games'), 'games').games;
  eq(games.length, 22, 'cantidad de juegos');
  const available = games.filter((g) => g.status === 'available').map((g) => g.slug);
  eq(
    JSON.stringify(available),
    JSON.stringify([
      'tres-en-raya',
      'cuatro-en-linea',
      'memoria',
      'piedra-papel-tijera',
      'trivia-familiar',
      'dibuja-y-adivina',
      'adivina-quien',
      'damas',
      'palabras',
      'quien-soy',
      'charadas',
      'telefono-descompuesto',
      'ahorcado',
      'bingo-familiar',
      'ajedrez',
      'buscaminas',
      'carrera-nube',
      'circuito-neon',
      'veintiuno-familiar',
      'memoria-galactica',
      'diana-cosmica',
      'saltarin-estelar',
    ]),
    'disponibles',
  );
  eq(games.filter((g) => g.status === 'coming_soon').length, 0, 'próximamente');
  const bingo = games.find((g) => g.slug === 'bingo-familiar');
  assert(bingo && bingo.category === 'Fiesta y reuniones', 'Bingo debe aparecer en Fiesta y reuniones');
  const expectedCategories: Record<string, string> = {
    'tres-en-raya': 'Competitivos',
    'memoria': 'Familiares',
    'trivia-familiar': 'Trivia y conocimiento',
    'damas': 'Estrategia',
    'palabras': 'Palabras',
    'bingo-familiar': 'Fiesta y reuniones',
    'ajedrez': 'Estrategia',
    'buscaminas': 'Estrategia',
    'carrera-nube': 'Arcade',
    'circuito-neon': 'Mundo 3D',
    'veintiuno-familiar': 'Familiares',
    'memoria-galactica': 'Familiares',
    'diana-cosmica': 'Mundo 3D',
    'saltarin-estelar': 'Arcade',
  };
  for (const [slug, category] of Object.entries(expectedCategories)) {
    eq(games.find((g) => g.slug === slug)?.category, category, `categoría de ${slug}`);
  }
  assert(games.every((g) => Number.isInteger(g.min_players) && Number.isInteger(g.max_players)), 'números como enteros');
  eq(games.find((g) => g.slug === 'carrera-nube')?.play_mode, 'instant', 'Carrera Nube es un juego instantáneo');
  eq(games.find((g) => g.slug === 'tres-en-raya')?.play_mode, 'room', 'Tres en raya es un juego de sala');
  eq(games.find((g) => g.slug === 'carrera-nube')?.supports_bot, false, 'Carrera Nube no usa IA de sala');
  eq(games.find((g) => g.slug === 'circuito-neon')?.play_mode, 'instant', 'Circuito Neón 3D es un juego instantáneo');
  eq(games.find((g) => g.slug === 'circuito-neon')?.supports_bot, false, 'Circuito Neón 3D no usa IA de sala');
  eq(games.find((g) => g.slug === 'veintiuno-familiar')?.play_mode, 'instant', 'Veintiuno Familiar es un juego instantáneo');
  eq(games.find((g) => g.slug === 'veintiuno-familiar')?.supports_bot, false, 'Veintiuno Familiar no usa IA de sala');
  eq(games.find((g) => g.slug === 'memoria-galactica')?.play_mode, 'instant', 'Memoria Galáctica es un juego instantáneo');
  eq(games.find((g) => g.slug === 'memoria-galactica')?.supports_bot, false, 'Memoria Galáctica no usa IA de sala');
  eq(games.find((g) => g.slug === 'diana-cosmica')?.play_mode, 'instant', 'Diana Cósmica 3D es un juego instantáneo');
  eq(games.find((g) => g.slug === 'diana-cosmica')?.supports_bot, false, 'Diana Cósmica 3D no usa IA de sala');
  eq(games.find((g) => g.slug === 'saltarin-estelar')?.play_mode, 'instant', 'Saltarín Estelar es un juego instantáneo');
  eq(games.find((g) => g.slug === 'saltarin-estelar')?.supports_bot, false, 'Saltarín Estelar no usa IA de sala');
});

// ---------------------------------------------------------------------------
await test('Validaciones de creación y autenticación de invitados', async () => {
  expectError(await api('POST', '/rooms', { body: { game_slug: 'tres-en-raya', nickname: 'A', avatar: 'zorro' } }), 422, 'VALIDATION_ERROR', 'apodo corto');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'tres-en-raya', nickname: 'Ana', avatar: 'dragon' } }), 422, 'VALIDATION_ERROR', 'avatar inválido');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'no-existe', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_FOUND', 'juego inexistente');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'carrera-nube', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_ROOM', 'juego instantáneo no crea sala');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'circuito-neon', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_ROOM', 'juego 3D instantáneo no crea sala');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'veintiuno-familiar', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_ROOM', 'juego de cartas instantáneo no crea sala');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'memoria-galactica', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_ROOM', 'juego de memoria instantáneo no crea sala');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'diana-cosmica', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_ROOM', 'juego 3D de puntería instantáneo no crea sala');
  expectError(await api('POST', '/rooms', { body: { game_slug: 'saltarin-estelar', nickname: 'Ana', avatar: 'zorro' } }), 422, 'GAME_NOT_ROOM', 'juego de plataformas instantáneo no crea sala');
  expectError(await api('GET', '/rooms/ABC234/state'), 401, 'GUEST_REQUIRED', 'estado sin token');
  expectError(await api('GET', '/rooms/ZZZZZZ/preview'), 404, 'ROOM_NOT_FOUND', 'preview inexistente');
  expectError(await api('GET', '/rooms/abc/preview'), 404, 'ROOM_NOT_FOUND', 'código inválido');
});

// ---------------------------------------------------------------------------
let tttCode = '';
let tttHost!: Actor;
let tttGuest!: Actor;

await test('Sala de tres en raya: crear, previsualizar, unirse y límites', async () => {
  const created = await createRoom('tres-en-raya', 'Ana', 'zorro');
  tttCode = created.code;
  tttHost = created.actor;
  assert(/^[A-HJ-NP-Z2-9]{6}$/.test(tttCode), 'código de sala válido');
  assert(/^[a-f0-9]{64}$/.test(created.token), 'token de invitado seguro');
  eq(created.snapshot.room.status, 'lobby', 'estado lobby');
  eq(created.snapshot.players.length, 1, 'un jugador');
  eq(created.snapshot.viewer.is_host, true, 'anfitrión');
  eq(created.snapshot.room.game.slug, 'tres-en-raya', 'juego');
  eq(created.snapshot.session, null, 'sin sesión');

  const preview = expectOk(await api('GET', `/rooms/${tttCode}/preview`), 'preview');
  eq(preview.host.nickname, 'Ana', 'anfitriona en preview');
  eq(preview.players_count, 1, 'conteo preview');
  eq(preview.max_players, 2, 'máximo preview');
  eq(preview.game.slug, 'tres-en-raya', 'juego preview');

  const joined = await joinRoom(tttCode, 'Luis', 'panda');
  tttGuest = joined.actor;
  eq(joined.snapshot.players.length, 2, 'dos jugadores');
  eq(joined.snapshot.viewer.is_host, false, 'invitado no es anfitrión');
  assert(joined.snapshot.players.every((p: any) => p.online === true), 'ambos en línea');

  expectError(
    await api('POST', `/rooms/${tttCode}/join`, { body: { nickname: 'Pedro', avatar: 'rana' } }),
    409,
    'ROOM_FULL',
    'sala llena',
  );
});

await test('Permisos del anfitrión y reingreso desde el lobby', async () => {
  expectError(await api('POST', `/rooms/${tttCode}/start`, { token: tttGuest.token }), 403, 'FORBIDDEN', 'invitado inicia');
  expectError(await api('POST', `/rooms/${tttCode}/kick`, { token: tttGuest.token, body: { player_id: tttHost.playerId } }), 403, 'FORBIDDEN', 'invitado expulsa');
  expectError(await api('POST', `/rooms/${tttCode}/kick`, { token: tttHost.token, body: { player_id: tttHost.playerId } }), 422, 'VALIDATION_ERROR', 'anfitrión se expulsa');
  expectError(await api('POST', `/rooms/${tttCode}/kick`, { token: tttHost.token, body: { player_id: 999999 } }), 404, 'PLAYER_NOT_FOUND', 'expulsar inexistente');
  expectError(await api('POST', `/rooms/${tttCode}/close`, { token: tttGuest.token }), 403, 'FORBIDDEN', 'invitado cierra');

  // Salir y volver a entrar en lobby
  expectOk(await api('POST', `/rooms/${tttCode}/leave`, { token: tttGuest.token }), 'invitado sale');
  expectError(await api('GET', `/rooms/${tttCode}/state`, { token: tttGuest.token }), 403, 'NOT_IN_ROOM', 'estado tras salir');
  const rejoined = await joinRoom(tttCode, 'Luis', 'panda', tttGuest.token);
  tttGuest = rejoined.actor;
  eq(rejoined.snapshot.players.length, 2, 'reingreso al lobby');
  eq(rejoined.token, null, 'reutiliza token existente');
});

await test('Tres en raya: turnos, validaciones, idempotencia, victoria y resultados', async () => {
  const started = expectOk(await api('POST', `/rooms/${tttCode}/start`, { token: tttHost.token }), 'iniciar');
  eq(started.room.status, 'playing', 'sala jugando');
  eq(started.session.state.phase, 'playing', 'fase jugando');
  eq(started.session.state.board.length, 9, 'tablero de 9');
  assert(started.session.state.board.every((c: any) => c === null), 'tablero vacío');
  eq(started.session.state.turn_player_id, tttHost.playerId, 'empieza el anfitrión');
  eq(started.session.state.symbols[String(tttHost.playerId)], 'X', 'anfitrión es X');
  eq(started.session.state.symbols[String(tttGuest.playerId)], 'O', 'invitado es O');

  expectError(await api('POST', `/rooms/${tttCode}/start`, { token: tttHost.token }), 409, 'ACTION_NOT_ALLOWED', 'iniciar dos veces');

  // Fuera de turno
  expectError(await gameAction(tttCode, tttGuest.token, 'move', { index: 0 }), 409, 'INVALID_MOVE', 'invitado mueve primero');
  // Movimiento inválido
  expectError(await gameAction(tttCode, tttHost.token, 'move', { index: 9 }), 422, 'VALIDATION_ERROR', 'casilla fuera de rango');
  expectError(await gameAction(tttCode, tttHost.token, 'jump', { index: 0 }), 422, 'UNKNOWN_ACTION', 'acción desconocida');

  const m1 = moveId();
  let snap = expectOk(await gameAction(tttCode, tttHost.token, 'move', { index: 0 }, m1), 'X 0');
  eq(snap.session.state.board[0], tttHost.playerId, 'ficha X en 0');
  eq(snap.session.state.turn_player_id, tttGuest.playerId, 'turno de O');
  const versionAfterFirst = snap.session.version;

  // Reintento idempotente de la misma jugada
  snap = expectOk(await gameAction(tttCode, tttHost.token, 'move', { index: 0 }, m1), 'reintento X 0');
  eq(snap.session.version, versionAfterFirst, 'reintento no cambia versión');
  eq(snap.session.state.board.filter((x: any) => x !== null).length, 1, 'reintento no duplica ficha');

  // Casilla ocupada
  expectError(await gameAction(tttCode, tttGuest.token, 'move', { index: 0 }), 409, 'INVALID_MOVE', 'casilla ocupada');

  expectOk(await gameAction(tttCode, tttGuest.token, 'move', { index: 3 }), 'O 3');
  expectOk(await gameAction(tttCode, tttHost.token, 'move', { index: 1 }), 'X 1');
  expectOk(await gameAction(tttCode, tttGuest.token, 'move', { index: 4 }), 'O 4');
  const winningMoveId = moveId();
  snap = expectOk(await gameAction(tttCode, tttHost.token, 'move', { index: 2 }, winningMoveId), 'X 2 gana');
  eq(snap.room.status, 'finished', 'sala terminada');
  eq(snap.session.state.phase, 'finished', 'fase terminada');
  eq(snap.session.state.winner_player_id, tttHost.playerId, 'ganador');
  eq(JSON.stringify(snap.session.state.winning_line), JSON.stringify([0, 1, 2]), 'línea ganadora');
  eq(snap.session.state.is_draw, false, 'no es empate');
  eq(snap.results.length, 2, 'dos resultados');
  eq(snap.results[0].player_id, tttHost.playerId, 'primero el ganador');
  eq(snap.results[0].position, 1, 'posición 1');
  eq(snap.results[0].outcome, 'win', 'outcome win');
  eq(snap.results[0].score, 1, 'score ganador');
  eq(snap.results[0].is_you, true, 'resultado propio');
  eq(snap.results[1].outcome, 'loss', 'outcome loss');

  // Reintento de la jugada ganadora tras finalizar (idempotencia)
  snap = expectOk(await gameAction(tttCode, tttHost.token, 'move', { index: 2 }, winningMoveId), 'reintento jugada ganadora');
  eq(snap.room.status, 'finished', 'sigue terminada');
  // Acción nueva tras terminar
  expectError(await gameAction(tttCode, tttGuest.token, 'move', { index: 5 }), 409, 'NO_ACTIVE_GAME', 'mover tras terminar');

  // Revancha y permisos
  expectError(await api('POST', `/rooms/${tttCode}/rematch`, { token: tttGuest.token }), 403, 'FORBIDDEN', 'invitado revancha');
  snap = expectOk(await api('POST', `/rooms/${tttCode}/rematch`, { token: tttHost.token }), 'revancha');
  eq(snap.room.status, 'playing', 'revancha en juego');
  eq(snap.session.round_number, 2, 'ronda 2');
  eq(snap.session.state.phase, 'playing', 'tablero nuevo');
  assert(snap.session.state.board.every((c: any) => c === null), 'tablero limpio');
  eq(snap.results, null, 'sin resultados en juego');

  // Reiniciar partida en curso
  const beforeRestart = snap.session.round_number;
  snap = expectOk(await api('POST', `/rooms/${tttCode}/restart`, { token: tttHost.token }), 'reiniciar');
  eq(snap.session.round_number, beforeRestart + 1, 'nueva sesión al reiniciar');
  eq(snap.session.state.phase, 'playing', 'reinicio limpio');

  // Volver a la sala de espera
  snap = expectOk(await api('POST', `/rooms/${tttCode}/lobby`, { token: tttHost.token }), 'volver a lobby');
  eq(snap.room.status, 'lobby', 'de vuelta en lobby');
  eq(snap.session, null, 'sin sesión en lobby');
  eq(snap.results, null, 'sin resultados en lobby');
});

// ---------------------------------------------------------------------------
await test('Cuatro en línea: victoria vertical y diagonal', async () => {
  const { code, actor: host } = await createRoom('cuatro-en-linea', 'Carla', 'tigre');
  expectError(await api('POST', `/rooms/${code}/start`, { token: host.token }), 409, 'NOT_ENOUGH_PLAYERS', 'empezar con uno');
  const { actor: guest } = await joinRoom(code, 'Diego', 'koala');
  expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar conecta');

  expectError(await gameAction(code, host.token, 'move', { column: 7 }), 422, 'VALIDATION_ERROR', 'columna inválida');
  expectError(await gameAction(code, guest.token, 'move', { column: 0 }), 409, 'INVALID_MOVE', 'fuera de turno');

  // Victoria vertical del anfitrión en columna 0
  let snap: any = null;
  const seq: Array<[Actor, number]> = [
    [host, 0], [guest, 1],
    [host, 0], [guest, 1],
    [host, 0], [guest, 1],
    [host, 0],
  ];
  for (const [actor, column] of seq) {
    snap = expectOk(await gameAction(code, actor.token, 'move', { column }), `soltar en columna ${column}`);
  }
  eq(snap.room.status, 'finished', 'terminó vertical');
  eq(snap.session.state.winner_player_id, host.playerId, 'ganador vertical');
  eq(snap.session.state.winning_line.length, 4, 'línea de 4');
  const expectedVertical = [3 * 7 + 0, 4 * 7 + 0, 5 * 7 + 0, 2 * 7 + 0].sort((a, b) => a - b);
  eq(JSON.stringify([...snap.session.state.winning_line].sort((a: number, b: number) => a - b)), JSON.stringify(expectedVertical), 'celdas verticales');
  eq(snap.results[0].outcome, 'win', 'resultado victoria');
  eq(snap.results[1].outcome, 'loss', 'resultado derrota');

  // Revancha con victoria horizontal
  snap = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'revancha conecta');
  for (const [actor, col] of [[host, 0], [guest, 0], [host, 1], [guest, 1], [host, 2], [guest, 2], [host, 3]] as Array<[Actor, number]>) {
    snap = expectOk(await gameAction(code, actor.token, 'move', { column: col }), `horizontal col ${col}`);
  }
  eq(snap.session.state.winner_player_id, host.playerId, 'ganador horizontal');
  eq(snap.results[0].outcome, 'win', 'victoria horizontal');

  // Revancha con victoria diagonal (de abajo-izquierda a arriba-derecha)
  snap = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'revancha diagonal');
  const diag: Array<[Actor, number]> = [
    [host, 0], [guest, 0],
    [host, 0], [guest, 1],
    [host, 1], [guest, 2],
    [host, 0], [guest, 5],
    [host, 1], [guest, 6],
    [host, 2], [guest, 4],
    [host, 3],
  ];
  for (const [actor, col] of diag) {
    let res = await gameAction(code, actor.token, 'move', { column: col });
    if (!res.ok) {
      throw new Error(`diagonal falló en columna ${col}: ${res.status} ${res.error?.code} ${res.error?.message}`);
    }
    snap = res.data;
  }
  eq(snap.room.status, 'finished', 'terminó diagonal');
  eq(snap.session.state.winner_player_id, host.playerId, 'ganador diagonal');
  eq(snap.session.state.winning_line.length, 4, 'diagonal de 4');
  const expectedDiagonal = [2 * 7 + 0, 3 * 7 + 1, 4 * 7 + 2, 5 * 7 + 3].sort((a, b) => a - b);
  eq(
    JSON.stringify([...snap.session.state.winning_line].sort((a: number, b: number) => a - b)),
    JSON.stringify(expectedDiagonal),
    'celdas diagonales',
  );
});

// ---------------------------------------------------------------------------
await test('Piedra, papel o tijera: elecciones ocultas, revelado simultáneo y salida', async () => {
  const { code, actor: eva } = await createRoom('piedra-papel-tijera', 'Eva', 'pulpo');
  const { actor: fer } = await joinRoom(code, 'Fer', 'rana');
  const { actor: gabi } = await joinRoom(code, 'Gabi', 'leon');
  expectError(
    await api('POST', `/rooms/${code}/join`, { body: { nickname: 'gabi', avatar: 'zorro' } }),
    409,
    'NICKNAME_TAKEN',
    'apodo duplicado sin distinguir mayúsculas',
  );
  expectOk(await api('POST', `/rooms/${code}/start`, { token: eva.token }), 'iniciar rps');

  let snap = expectOk(await gameAction(code, eva.token, 'choose', { choice: 'piedra' }), 'Eva elige');
  eq(snap.session.state.phase, 'choosing', 'sigue eligiendo');
  eq(JSON.stringify(snap.session.state.submitted_player_ids), JSON.stringify([eva.playerId]), 'solo Eva envió');
  assert(!('choices' in snap.session.state), 'no se filtran las elecciones');
  assert(!JSON.stringify(snap.session.state).includes('piedra'), 'la elección de Eva no aparece en el estado público');
  eq(snap.session.state.you_chose, true, 'Eva ya eligió');

  snap = expectOk(await gameAction(code, fer.token, 'choose', { choice: 'papel' }), 'Fer elige');
  eq(snap.session.state.phase, 'choosing', 'falta Gabi');
  expectError(await gameAction(code, eva.token, 'choose', { choice: 'papel' }), 409, 'INVALID_MOVE', 'Eva no puede cambiar');
  expectError(await gameAction(code, eva.token, 'choose', { choice: 'lagarto' }), 422, 'VALIDATION_ERROR', 'opción inválida');

  snap = expectOk(await gameAction(code, gabi.token, 'choose', { choice: 'tijera' }), 'Gabi elige');
  eq(snap.session.state.phase, 'reveal', 'revelado inmediato');
  eq(snap.session.state.round_result.choices[eva.playerId], 'piedra', 'elección Eva revelada');
  eq(snap.session.state.round_result.gains[eva.playerId], 1, 'Eva gana 1');
  eq(snap.session.state.round_result.gains[fer.playerId], 1, 'Fer gana 1');
  eq(snap.session.state.round_result.gains[gabi.playerId], 1, 'Gabi gana 1');
  eq(snap.session.state.scores[eva.playerId], 1, 'marcador Eva');
  eq(snap.session.state.scores[gabi.playerId], 1, 'marcador Gabi');
  expectError(await gameAction(code, eva.token, 'choose', { choice: 'papel' }), 409, 'INVALID_MOVE', 'elegir en revelado');

  // Esperar fin del revelado y avanzar por sondeo
  await sleep(3200);
  snap = await state(code, eva.token);
  eq(snap.session.state.phase, 'choosing', 'ronda 2 en elección');
  eq(snap.session.state.round, 2, 'ronda 2');
  eq(snap.session.state.round_result, null, 'resultado anterior limpio');
  eq(snap.session.state.scores[eva.playerId], 1, 'puntaje persiste');

  // Ronda 2: Eva gana a los dos
  expectOk(await gameAction(code, eva.token, 'choose', { choice: 'piedra' }), 'Eva r2');
  expectOk(await gameAction(code, fer.token, 'choose', { choice: 'tijera' }), 'Fer r2');
  snap = expectOk(await gameAction(code, gabi.token, 'choose', { choice: 'tijera' }), 'Gabi r2');
  eq(snap.session.state.round_result.gains[eva.playerId], 2, 'Eva gana 2 en ronda 2');
  eq(snap.session.state.scores[eva.playerId], 3, 'Eva acumula 3');
  eq(snap.session.state.scores[fer.playerId], 1, 'Fer acumula 1');

  await sleep(3200);
  snap = await state(code, eva.token);
  eq(snap.session.state.round, 3, 'ronda 3');

  // Salidas: al quedar uno solo, la partida termina
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: gabi.token }), 'Gabi sale');
  snap = await state(code, eva.token);
  eq(snap.session.state.phase, 'choosing', 'sigue con 2');
  eq(snap.players.length, 2, 'quedan 2');
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: fer.token }), 'Fer sale');
  snap = await state(code, eva.token);
  eq(snap.room.status, 'finished', 'termina al quedar uno');
  eq(snap.results.length, 1, 'un solo resultado');
  eq(snap.results[0].player_id, eva.playerId, 'ganadora Eva');
  eq(snap.results[0].outcome, 'win', 'outcome win');
  eq(snap.session.state.scores[gabi.playerId], undefined, 'sin puntaje de jugador que salió');
  expectError(await api('GET', `/rooms/${code}/state`, { token: fer.token }), 403, 'NOT_IN_ROOM', 'salido no ve estado');
  expectError(await api('POST', `/rooms/${code}/rematch`, { token: eva.token }), 409, 'NOT_ENOUGH_PLAYERS', 'revancha sin jugadores');
});

// ---------------------------------------------------------------------------
await test('Trivia familiar: preguntas personalizadas, respuestas ocultas, tiempo y resultados', async () => {
  const { code, actor: hugo } = await createRoom('trivia-familiar', 'Hugo', 'unicornio');
  const { actor: iris } = await joinRoom(code, 'Iris', 'gato');
  const { actor: juan } = await joinRoom(code, 'Juan', 'perro');

  const addQuestion = (token: string, body: Json) => api('POST', `/rooms/${code}/questions`, { token, body });
  expectError(
    await addQuestion(iris.token, { prompt: '¿Pregunta de invitado?', options: ['Sí', 'No'], correct_index: 0 }),
    403,
    'FORBIDDEN',
    'invitado agrega pregunta',
  );
  expectError(
    await addQuestion(hugo.token, { prompt: '¿Opciones repetidas?', options: ['Azul', 'azul'], correct_index: 0 }),
    422,
    'VALIDATION_ERROR',
    'opciones repetidas',
  );
  expectError(
    await addQuestion(hugo.token, { prompt: '¿Índice inválido?', options: ['Sí', 'No'], correct_index: 2 }),
    422,
    'VALIDATION_ERROR',
    'índice correcto inválido',
  );

  let snap = expectOk(
    await addQuestion(hugo.token, {
      prompt: '¿Cuál es el color del cielo en un día despejado?',
      options: ['Azul', 'Verde', 'Rojo'],
      correct_index: 0,
    }),
    'pregunta personalizada',
  );
  eq(snap.custom_questions.length, 1, 'una pregunta personalizada');
  eq(snap.custom_questions[0].correct_index, 0, 'anfitrión ve respuesta correcta');
  const guestView = await state(code, iris.token);
  assert(!('correct_index' in guestView.custom_questions[0]), 'invitados no ven la respuesta correcta en el lobby');

  // Completar hasta 10 y comprobar límite
  for (let i = 2; i <= 10; i++) {
    snap = expectOk(
      await addQuestion(hugo.token, {
        prompt: `Pregunta personalizada número ${i}`,
        options: ['Opción A', 'Opción B', 'Opción C'],
        correct_index: i % 3,
      }),
      `pregunta ${i}`,
    );
  }
  eq(snap.custom_questions.length, 10, 'diez preguntas personalizadas');
  expectError(
    await addQuestion(hugo.token, { prompt: 'Una pregunta de más', options: ['Sí', 'No'], correct_index: 0 }),
    409,
    'QUESTION_LIMIT',
    'límite de preguntas',
  );
  expectError(
    await api('DELETE', `/rooms/${code}/questions/${snap.custom_questions[9].id}`, { token: iris.token }),
    403,
    'FORBIDDEN',
    'invitado elimina pregunta',
  );
  snap = expectOk(
    await api('DELETE', `/rooms/${code}/questions/${snap.custom_questions[9].id}`, { token: hugo.token }),
    'anfitrión elimina pregunta',
  );
  eq(snap.custom_questions.length, 9, 'quedan nueve');

  expectError(await api('POST', `/rooms/${code}/start`, { token: iris.token }), 403, 'FORBIDDEN', 'invitado inicia trivia');
  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: hugo.token }), 'iniciar trivia');
  eq(snap.room.status, 'playing', 'trivia iniciada');
  const s0 = snap.session.state;
  eq(s0.phase, 'question', 'fase pregunta');
  eq(s0.question_index, 0, 'índice 0');
  eq(s0.total_questions, 10, 'diez preguntas');
  eq(s0.question.options.length >= 2 && s0.question.options.length <= 4, true, 'opciones válidas');
  eq(s0.your_answer, null, 'sin respuesta propia');
  assert(!('correct' in s0.question), 'la pregunta pública no incluye la respuesta correcta');
  assert(!('questions' in s0), 'no se filtran todas las preguntas');
  assert(!('answers' in s0), 'no se filtran respuestas');
  eq(s0.reveal, null, 'sin revelado');
  eq(s0.scores[hugo.playerId], 0, 'puntaje inicial 0');

  expectError(await gameAction(code, hugo.token, 'answer', { choice: 5 }), 422, 'VALIDATION_ERROR', 'opción inexistente');
  snap = expectOk(await gameAction(code, hugo.token, 'answer', { choice: 0 }), 'Hugo responde');
  eq(snap.session.state.phase, 'question', 'faltan respuestas');
  eq(snap.session.state.your_answer, 0, 'Hugo ve su elección');
  eq(snap.session.state.answered_player_ids.length, 1, 'un jugador respondió');
  expectError(await gameAction(code, hugo.token, 'answer', { choice: 1 }), 409, 'INVALID_MOVE', 'responder dos veces');

  const irisView = await state(code, iris.token);
  eq(irisView.session.state.your_answer, null, 'Iris aún no responde');
  assert(!('answers' in irisView.session.state), 'Iris no ve la respuesta de Hugo');
  assert(!('reveal' in irisView.session.state) || irisView.session.state.reveal === null, 'sin revelado antes de tiempo');

  expectOk(await gameAction(code, iris.token, 'answer', { choice: 1 }), 'Iris responde');
  snap = expectOk(await gameAction(code, juan.token, 'answer', { choice: 2 }), 'Juan responde');
  eq(snap.session.state.phase, 'reveal', 'revelado al responder todos');
  const reveal = snap.session.state.reveal;
  assert(Number.isInteger(reveal.correct) && reveal.correct >= 0 && reveal.correct < s0.question.options.length, 'respuesta correcta revelada');
  const correctOption = reveal.correct;
  const choices: Record<number, number> = { [hugo.playerId]: 0, [iris.playerId]: 1, [juan.playerId]: 2 };
  for (const actor of [hugo, iris, juan]) {
    const answer = reveal.answers[actor.playerId];
    eq(answer.points, choices[actor.playerId] === correctOption ? 100 : 0, `puntos de ${actor.nickname}`);
    eq(snap.session.state.scores[actor.playerId], answer.points, `marcador de ${actor.nickname}`);
  }
  assert(
    Number.isInteger(correctOption) && correctOption >= 0 && correctOption < s0.question.options.length,
    'la respuesta correcta debe ser una opción válida de la pregunta',
  );

  await sleep(4300);
  snap = await state(code, hugo.token);
  eq(snap.session.state.phase, 'question', 'siguiente pregunta');
  eq(snap.session.state.question_index, 1, 'índice 1');
  eq(snap.session.state.reveal, null, 'revelado limpio');
  eq(snap.session.state.answered_player_ids.length, 0, 'sin respuestas nuevas');
  const scoresAfterQ1 = { ...snap.session.state.scores };

  // Dejar vencer el tiempo de la pregunta 2 (15 s) y comprobar avance automático
  await sleep(15600);
  snap = await state(code, iris.token);
  eq(snap.session.state.phase, 'reveal', 'revelado por tiempo agotado');
  eq(snap.session.state.question_index, 1, 'misma pregunta en revelado');
  assert(
    Object.values(snap.session.state.reveal.answers).every((a: any) => a.choice === null && a.points === 0 && a.correct === false),
    'sin respuestas al agotarse el tiempo',
  );
  eq(JSON.stringify(snap.session.state.scores), JSON.stringify(scoresAfterQ1), 'marcadores no cambian por tiempo agotado');

  // Salidas durante el revelado: al quedar uno, termina
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: iris.token }), 'Iris sale de trivia');
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: juan.token }), 'Juan sale de trivia');
  snap = await state(code, hugo.token);
  eq(snap.room.status, 'finished', 'trivia termina con un jugador');
  eq(snap.results.length, 1, 'resultado único');
  eq(snap.results[0].player_id, hugo.playerId, 'ganador Hugo');
  eq(snap.results[0].score, scoresAfterQ1[hugo.playerId], 'puntaje final conservado');
  eq(snap.custom_questions.length, 9, 'preguntas personalizadas siguen visibles');
});

// ---------------------------------------------------------------------------
await test('Memoria: tablero oculto, turnos, parejas, resolución y final completo', async () => {
  const { code, actor: karla } = await createRoom('memoria', 'Karla', 'zorro');
  const { actor: leo } = await joinRoom(code, 'Leo', 'panda');
  expectOk(await api('POST', `/rooms/${code}/start`, { token: karla.token }), 'iniciar memoria');

  let snap = await state(code, karla.token);
  let st = snap.session.state;
  eq(st.phase, 'playing', 'fase inicial');
  eq(st.card_count, 16, '16 cartas');
  eq(st.pairs_total, 8, '8 parejas');
  eq(st.cards.length, 16, '16 cartas públicas');
  assert(st.cards.every((c: any) => c.face_up === false && c.icon === null && c.matched === false), 'todas las cartas boca abajo y sin icono');
  const rawState = JSON.stringify(st);
  assert(!rawState.includes('deck'), 'el mazo real no se expone');
  assert(!rawState.includes('🦊'), 'los iconos ocultos no se filtran');
  eq(st.turn_player_id, karla.playerId, 'empieza Karla');

  expectError(await gameAction(code, leo.token, 'flip', { index: 0 }), 409, 'INVALID_MOVE', 'Leo flip fuera de turno');
  expectError(await gameAction(code, karla.token, 'flip', { index: 16 }), 422, 'VALIDATION_ERROR', 'índice inválido');
  snap = expectOk(await gameAction(code, karla.token, 'flip', { index: 0 }), 'Karla voltea 0');
  eq(snap.session.state.flipped.length, 1, 'una carta volteada');
  assert(typeof snap.session.state.cards[0].icon === 'string', 'la carta volteada muestra su icono');
  expectError(await gameAction(code, karla.token, 'flip', { index: 0 }), 409, 'INVALID_MOVE', 'no repetir carta');
  expectError(await gameAction(code, leo.token, 'flip', { index: 1 }), 409, 'INVALID_MOVE', 'Leo no puede seguir');

  // Solver con memoria: ambos jugadores son controlados por la prueba.
  const actorsByPlayer = new Map<number, Actor>([
    [karla.playerId, karla],
    [leo.playerId, leo],
  ]);
  const known = new Map<number, string>();
  const action = async (actor: Actor, index: number) => {
    const res = await gameAction(code, actor.token, 'flip', { index });
    if (!res.ok) throw new Error(`flip ${index} falló: ${res.status} ${res.error?.code} ${res.error?.message}`);
    return res.data;
  };

  // Segundo giro de Karla: si no coincide, se abre la fase resolve.
  snap = await action(karla, 1);
  st = snap.session.state;
  assert(!('log' in st), 'Memoria no devuelve un registro textual redundante de jugadas');
  if (st.phase === 'resolve') {
    eq(st.flipped.length, 2, 'dos cartas visibles en resolve');
    assert(Number.isInteger(st.resolve_at), 'resolve_at presente');
    expectError(await gameAction(code, karla.token, 'flip', { index: 2 }), 409, 'INVALID_MOVE', 'no voltear durante resolve');
    const wait = Math.max(0, st.resolve_at - snap.server_time + 120);
    await sleep(wait);
    snap = await state(code, leo.token);
    st = snap.session.state;
    eq(st.phase, 'playing', 'vuelve a playing tras resolve');
    eq(st.turn_player_id, leo.playerId, 'turno pasa a Leo');
    assert(st.flipped.length === 0, 'cartas ocultas de nuevo');
  } else {
    // Coincidencia afortunada: Karla conserva el turno.
    eq(st.turn_player_id, karla.playerId, 'Karla conserva turno al acertar');
  }

  // Bucle hasta completar el tablero
  let guard = 0;
  while (snap.room.status !== 'finished' && guard < 120) {
    guard++;
    st = snap.session.state;
    // Registrar iconos visibles de cartas no emparejadas (incluidas las de resolve)
    for (let i = 0; i < st.cards.length; i++) {
      const card = st.cards[i];
      if (!card.matched && card.face_up && typeof card.icon === 'string') known.set(i, card.icon);
    }
    if (st.phase === 'resolve') {
      const wait = Math.max(0, st.resolve_at - snap.server_time + 120);
      await sleep(wait);
      snap = await state(code, karla.token);
      continue;
    }
    const actor = actorsByPlayer.get(st.turn_player_id);
    assert(actor, `turno de jugador desconocido ${st.turn_player_id}`);
    const available: number[] = [];
    for (let i = 0; i < st.cards.length; i++) if (!st.cards[i].matched) available.push(i);
    if (available.length === 0) break;

    // Buscar pareja conocida
    let pair: [number, number] | null = null;
    const knownAvailable = available.filter((i) => known.has(i));
    for (let i = 0; i < knownAvailable.length && !pair; i++) {
      for (let j = i + 1; j < knownAvailable.length; j++) {
        if (known.get(knownAvailable[i]) === known.get(knownAvailable[j])) {
          pair = [knownAvailable[i], knownAvailable[j]];
          break;
        }
      }
    }
    let picks: [number, number];
    if (pair) {
      picks = pair;
    } else {
      const unknown = available.filter((i) => !known.has(i));
      if (unknown.length >= 2) picks = [unknown[0], unknown[1]];
      else picks = [available[0], available[1]];
    }

    // Primer giro
    snap = await action(actor, picks[0]);
    st = snap.session.state;
    // Registrar icono revelado
    if (typeof st.cards[picks[0]].icon === 'string') known.set(picks[0], st.cards[picks[0]].icon);
    if (st.phase === 'finished') break;
    // Segundo giro
    snap = await action(actor, picks[1]);
    st = snap.session.state;
    for (const idx of picks) {
      if (typeof st.cards[idx].icon === 'string') known.set(idx, st.cards[idx].icon);
    }
    // Si era mismatch, el bucle esperará resolve; si era match, continúa el mismo jugador.
    // Actualizar conocimiento de parejas encontradas
    if (st.phase === 'playing' || st.phase === 'resolve') {
      for (let i = 0; i < st.cards.length; i++) {
        const card = st.cards[i];
        if (card.matched) {
          known.delete(i);
        }
      }
    }
  }

  snap = await state(code, karla.token);
  eq(snap.room.status, 'finished', 'memoria terminada');
  eq(snap.session.state.pairs_found, 8, '8 parejas encontradas');
  assert(snap.session.state.cards.every((c: any) => c.matched === true), 'todas las cartas emparejadas');
  const totalPairs = Object.values(snap.session.state.scores as Record<string, number>).reduce((a, b) => a + b, 0);
  eq(totalPairs, 8, 'la suma de parejas es 8');
  eq(snap.results.length, 2, 'dos resultados');
  eq(snap.results[0].score, Math.max(...Object.values(snap.session.state.scores as Record<string, number>)), 'mejor puntaje primero');
  eq(snap.results[0].position, 1, 'posición 1');
  expectError(await api('POST', `/rooms/${code}/rematch`, { token: leo.token }), 403, 'FORBIDDEN', 'Leo no puede revancha');
  snap = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: karla.token }), 'revancha memoria');
  eq(snap.session.state.phase, 'playing', 'nueva partida de memoria');
  eq(snap.session.state.pairs_found, 0, 'tablero reiniciado');
  assert(snap.session.state.cards.every((c: any) => c.icon === null), 'cartas ocultas de nuevo');
});

// ---------------------------------------------------------------------------
await test('Abandono en partida de dos: el rival gana por forfeit', async () => {
  const { code, actor: host } = await createRoom('tres-en-raya', 'Nicolás', 'zorro');
  const { actor: guest } = await joinRoom(code, 'Sofía', 'panda');
  expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar abandono');
  expectOk(await gameAction(code, host.token, 'move', { index: 4 }), 'movimiento previo al abandono');
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: guest.token }), 'Sofía abandona');
  const snap = await state(code, host.token);
  eq(snap.room.status, 'finished', 'la partida termina al abandonar');
  eq(snap.results.length, 1, 'solo queda el resultado del ganador');
  eq(snap.results[0].player_id, host.playerId, 'gana quien se quedó');
  eq(snap.results[0].outcome, 'win', 'outcome win por abandono');
  eq(snap.results[0].details.reason, 'abandono', 'motivo abandono');
  eq(snap.session.state.board[4], host.playerId, 'el tablero conserva la jugada previa');
  expectError(await api('GET', `/rooms/${code}/state`, { token: guest.token }), 403, 'NOT_IN_ROOM', 'quien abandona ya no ve la sala');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Reacciones, expulsión, cierre de sala y límites', async () => {
  // Volver al lobby de la sala de tres en raya para probar reacciones y cierre
  const before = await state(tttCode, tttHost.token);
  const baseline = before.last_reaction_id;
  let res = expectOk(
    await api('POST', `/rooms/${tttCode}/reactions`, { token: tttHost.token, body: { kind: 'emoji', content: '🎉' } }),
    'reacción emoji',
  );
  eq(res.reaction.content, '🎉', 'contenido emoji');
  eq(res.reaction.nickname, 'Ana', 'autor reacción');
  expectError(
    await api('POST', `/rooms/${tttCode}/reactions`, { token: tttHost.token, body: { kind: 'emoji', content: '🔥' } }),
    429,
    'SLOW_DOWN',
    'límite de frecuencia reacción',
  );
  expectError(
    await api('POST', `/rooms/${tttCode}/reactions`, { token: tttGuest.token, body: { kind: 'emoji', content: 'texto libre' } }),
    422,
    'VALIDATION_ERROR',
    'contenido no permitido',
  );
  await sleep(800);
  res = expectOk(
    await api('POST', `/rooms/${tttCode}/reactions`, { token: tttGuest.token, body: { kind: 'quick', content: '¡Buena jugada!' } }),
    'mensaje rápido',
  );
  eq(res.reaction.kind, 'quick', 'tipo quick');
  const polled = await state(tttCode, tttHost.token, baseline);
  eq(polled.reactions.length, 2, 'dos reacciones nuevas');
  eq(polled.reactions[0].content, '🎉', 'primera reacción');
  eq(polled.reactions[1].nickname, 'Luis', 'segunda reacción de Luis');
  eq(polled.reactions[1].kind, 'quick', 'segunda es quick');
  const polledAgain = await state(tttCode, tttHost.token, polled.last_reaction_id);
  eq(polledAgain.reactions.length, 0, 'sin reacciones repetidas');

  // Expulsión en una sala nueva
  const { code, actor: mario } = await createRoom('tres-en-raya', 'Mario', 'perro');
  const { actor: nora } = await joinRoom(code, 'Nora', 'gato');
  let snap = expectOk(await api('POST', `/rooms/${code}/kick`, { token: mario.token, body: { player_id: nora.playerId } }), 'expulsar a Nora');
  eq(snap.players.length, 1, 'solo queda Mario');
  expectError(await api('GET', `/rooms/${code}/state`, { token: nora.token }), 403, 'KICKED', 'Nora expulsada');
  expectError(
    await api('POST', `/rooms/${code}/join`, { token: nora.token, body: { nickname: 'Nora', avatar: 'gato' } }),
    403,
    'KICKED',
    'Nora no puede volver',
  );
  // Otro invitado puede usar el apodo liberado
  const { actor: nuevaNora } = await joinRoom(code, 'Nora', 'rana');
  snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: mario.token }), 'iniciar tras expulsión');
  eq(snap.room.status, 'playing', 'partida iniciada con la nueva Nora');
  expectError(await api('POST', `/rooms/${code}/kick`, { token: mario.token, body: { player_id: nuevaNora.playerId } }), 409, 'ACTION_NOT_ALLOWED', 'no expulsar en juego');

  // Cerrar sala en juego
  expectError(await api('POST', `/rooms/${code}/close`, { token: nuevaNora.token }), 403, 'FORBIDDEN', 'invitada no cierra');
  expectOk(await api('POST', `/rooms/${code}/close`, { token: mario.token }), 'anfitrión cierra');
  expectError(await api('GET', `/rooms/${code}/state`, { token: mario.token }), 410, 'ROOM_CLOSED', 'estado tras cerrar');
  expectError(await api('GET', `/rooms/${code}/preview`), 410, 'ROOM_CLOSED', 'preview tras cerrar');
  expectError(await api('POST', `/rooms/${code}/join`, { body: { nickname: 'Otro', avatar: 'zorro' } }), 410, 'ROOM_CLOSED', 'join tras cerrar');

  // Cerrar la sala de tres en raya desde el lobby
  expectOk(await api('POST', `/rooms/${tttCode}/close`, { token: tttHost.token }), 'cerrar sala TTT');
  expectError(await api('GET', `/rooms/${tttCode}/state`, { token: tttGuest.token }), 410, 'ROOM_CLOSED', 'invitado ve sala cerrada');
});

console.log(`\nResultado: ${passed} pruebas aprobadas, ${failed} fallidas.\n`);
if (failed > 0) {
  console.log('Fallos:');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}

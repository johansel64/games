/**
 * Pruebas de integración del modo "Jugar solo contra la IA" y del cambio de juego en la sala.
 * Uso: API_URL=http://127.0.0.1:8001/api bun run tests/api-bot-game-change.ts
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

const moveId = () => `m_${randomUUID().replace(/-/g, '')}`;

interface Actor {
  token: string;
  playerId: number;
  nickname: string;
}

async function createRoom(
  slug: string,
  nickname: string,
  avatar: string,
  options: { bot?: boolean; botDifficulty?: string } = {},
): Promise<{ code: string; actor: Actor; snapshot: any }> {
  const data = expectOk(
    await api('POST', '/rooms', {
      body: {
        game_slug: slug,
        nickname,
        avatar,
        ...(options.bot ? { bot: true, ...(options.botDifficulty ? { bot_difficulty: options.botDifficulty } : {}) } : {}),
      },
    }),
    `crear sala ${slug}`,
  );
  return {
    code: data.code,
    actor: { token: data.token, playerId: data.snapshot.viewer.player_id, nickname },
    snapshot: data.snapshot,
  };
}

async function joinRoom(code: string, nickname: string, avatar: string): Promise<Actor> {
  const data = expectOk(await api('POST', `/rooms/${code}/join`, { body: { nickname, avatar } }), `unirse ${code}`);
  return { token: data.token, playerId: data.snapshot.viewer.player_id, nickname };
}

async function state(code: string, token: string): Promise<any> {
  return expectOk(await api('GET', `/rooms/${code}/state`, { token }), `estado ${code}`);
}

async function act(code: string, token: string, type: string, payload: Record<string, unknown>): Promise<any> {
  return expectOk(
    await api('POST', `/rooms/${code}/game/action`, {
      token,
      body: { client_move_id: moveId(), type, payload },
    }),
    `acción ${type}`,
  );
}

console.log(`\nGame Hub · Pruebas de IA y cambio de juego contra ${API}\n`);

// ---------------------------------------------------------------------------
await test('Catálogo: marca los juegos compatibles con la IA', async () => {
  const games: any[] = expectOk(await api('GET', '/games'), 'games').games;
  const botGames = games.filter((g) => g.supports_bot === true).map((g) => g.slug);
  eq(
    JSON.stringify(botGames),
    JSON.stringify([
      'tres-en-raya',
      'cuatro-en-linea',
      'memoria',
      'piedra-papel-tijera',
      'trivia-familiar',
      'adivina-quien',
      'damas',
      'palabras',
      'ahorcado',
      'ajedrez',
    ]),
    'juegos con supports_bot',
  );
  const noBot = games.filter((g) => g.supports_bot !== true).map((g) => g.slug);
  for (const slug of ['dibuja-y-adivina', 'charadas', 'telefono-descompuesto', 'quien-soy', 'bingo-familiar']) {
    assert(noBot.includes(slug), `${slug} no debe tener IA`);
  }
  expectError(
    await api('POST', '/rooms', { body: { game_slug: 'charadas', nickname: 'NoBot', avatar: 'zorro', bot: true } }),
    422,
    'BOT_NOT_SUPPORTED',
    'crear sala con IA en juego no compatible',
  );
});

// ---------------------------------------------------------------------------
await test('Jugar solo contra la IA en Tres en raya: crear, jugar, revancha y resultados', async () => {
  const { code, actor: host, snapshot } = await createRoom('tres-en-raya', 'SoloHost', 'zorro', { bot: true });
  eq(snapshot.players.length, 2, 'la sala nace con humano + IA');
  const bots = snapshot.players.filter((p: any) => p.is_bot === true);
  eq(bots.length, 1, 'un jugador IA');
  eq(bots[0].nickname, 'IA', 'apodo de la IA');
  eq(snapshot.players.some((p: any) => p.is_host && !p.is_bot), true, 'el humano es anfitrión');
  eq(snapshot.room.game.supports_bot, true, 'el juego indica soporte de IA');
  eq(snapshot.mode.has_bot, true, 'el snapshot del modo detecta la IA');
  eq(snapshot.mode.bot_difficulty, 'normal', 'la dificultad por defecto es normal');
  eq(snapshot.mode.can_start, true, 'se puede iniciar con humano + IA');

  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar solo');
  eq(snap.room.status, 'playing', 'partida iniciada');
  eq(snap.session.state.turn_player_id, host.playerId, 'empieza el humano');
  eq(snap.session.state.player_ids.length, 2, '2 participantes en la sesión');
  const board = snap.session.state.board;
  const firstEmpty = board.findIndex((cell: any) => cell === null);
  snap = await act(code, host.token, 'move', { index: firstEmpty });
  eq(snap.session.state.board[firstEmpty], host.playerId, 'la ficha humana quedó colocada');
  eq(snap.session.state.phase, 'playing', 'la partida continúa');
  eq(snap.session.state.turn_player_id, host.playerId, 'tras responder la IA vuelve el turno humano');
  const botCells = snap.session.state.board.filter((cell: any) => cell === bots[0].id).length;
  eq(botCells, 1, 'la IA colocó una ficha automáticamente');

  // Completar la partida jugando el humano en casillas libres hasta que termine.
  let guard = 0;
  while (snap.room.status === 'playing' && guard < 12) {
    guard++;
    const st = snap.session.state;
    if (st.phase === 'finished') break;
    if (st.turn_player_id !== host.playerId) {
      snap = await state(code, host.token);
      continue;
    }
    const emptyIndex = st.board.findIndex((cell: any) => cell === null);
    if (emptyIndex < 0) break;
    snap = await act(code, host.token, 'move', { index: emptyIndex });
  }
  eq(snap.room.status, 'finished', 'la partida contra la IA termina');
  eq(snap.results.length, 2, 'resultados de humano e IA');
  assert(snap.results.some((r: any) => r.player_id === bots[0].id), 'la IA aparece en resultados');

  snap = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'revancha contra IA');
  eq(snap.room.status, 'playing', 'revancha iniciada');
  eq(snap.players.filter((p: any) => p.is_bot).length, 1, 'la IA sigue en la sala');
  assert(snap.session.state.board.every((cell: any) => cell === null), 'tablero nuevo');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Dificultad de la IA: se guarda, se actualiza en el lobby y se limpia al quitarla', async () => {
  const { code, actor: host, snapshot } = await createRoom('memoria', 'DiffHost', 'zorro', {
    bot: true,
    botDifficulty: 'hard',
  });
  eq(snapshot.mode.bot_difficulty, 'hard', 'dificultad inicial guardada');
  const botId = snapshot.players.find((p: any) => p.is_bot)?.id;
  assert(typeof botId === 'number', 'la IA está presente');
  const guest = await joinRoom(code, 'DiffGuest', 'panda');
  expectError(
    await api('POST', `/rooms/${code}/bot`, { token: guest.token, body: { enabled: true, difficulty: 'easy' } }),
    403,
    'FORBIDDEN',
    'invitado cambia la dificultad',
  );
  expectError(
    await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: true, difficulty: 'imposible' } }),
    422,
    'VALIDATION_ERROR',
    'dificultad inválida al actualizar',
  );
  expectError(
    await api('POST', '/rooms', {
      body: { game_slug: 'memoria', nickname: 'BadDiff', avatar: 'panda', bot: true, bot_difficulty: 'imposible' },
    }),
    422,
    'VALIDATION_ERROR',
    'dificultad inválida al crear',
  );
  let snap = expectOk(
    await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: true, difficulty: 'easy' } }),
    'cambiar dificultad',
  );
  eq(snap.mode.bot_difficulty, 'easy', 'dificultad actualizada');
  eq(snap.players.filter((p: any) => p.is_bot).length, 1, 'no se duplica la IA');
  eq(snap.players.find((p: any) => p.is_bot)?.id, botId, 'se conserva el mismo jugador IA');
  snap = expectOk(
    await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: false } }),
    'quitar IA con dificultad',
  );
  eq(snap.mode.has_bot, false, 'sin IA');
  eq(snap.mode.bot_difficulty, null, 'la dificultad se limpia al quitar la IA');
  snap = expectOk(
    await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: true, difficulty: 'hard' } }),
    'agregar IA con dificultad',
  );
  eq(snap.mode.has_bot, true, 'IA agregada de nuevo');
  eq(snap.mode.bot_difficulty, 'hard', 'se respeta la dificultad al agregar');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Adivina quién con IA: chat interactivo, la IA responde y pregunta, y decide en la misma petición', async () => {
  const { code, actor: host, snapshot } = await createRoom('adivina-quien', 'ChainHost', 'zorro', {
    bot: true,
    botDifficulty: 'normal',
  });
  const bot = snapshot.players.find((p: any) => p.is_bot);
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar adivina quién');
  eq(snap.session.state.turn_player_id, host.playerId, 'empieza el humano');

  // El humano pregunta y la IA responde automáticamente en la misma petición.
  snap = await act(code, host.token, 'ask', { text: '¿Tiene gafas?', bank_id: 'gafas' });
  eq(snap.session.state.phase, 'deciding', 'tras preguntar, la IA ya respondió');
  assert(snap.session.state.pending_question === null, 'no queda pregunta pendiente');
  const firstAnswer = snap.session.state.history[snap.session.state.history.length - 1];
  assert(firstAnswer.type === 'question' && firstAnswer.player_id === host.playerId, 'pregunta del humano registrada');
  assert(firstAnswer.answered_by === bot.id, 'la IA respondió la pregunta');
  eq(typeof firstAnswer.answer, 'boolean', 'respuesta Sí/No de la IA');

  // El humano pasa y la IA formula una pregunta de su banco; ahora responde el humano.
  snap = await act(code, host.token, 'pass', {});
  eq(snap.session.state.phase, 'answering', 'la IA pregunta y espera respuesta humana');
  const pending = snap.session.state.pending_question;
  assert(pending && pending.asker_id === bot.id, 'la IA hizo su pregunta');
  assert(typeof pending.text === 'string' && pending.text.length >= 3, 'la pregunta de la IA tiene texto');
  snap = await act(code, host.token, 'answer', { answer: true });
  const history: any[] = snap.session.state.history ?? [];
  assert(
    history.some((event) => event.type === 'question' && event.player_id === bot.id && event.answered_by === host.playerId),
    'la respuesta humana queda registrada',
  );
  eq(snap.session.state.pending_question, null, 'sin pregunta pendiente tras responder');
  eq(
    snap.session.state.turn_player_id,
    host.playerId,
    'tras la respuesta, la IA decide y devuelve el turno en la misma petición',
  );
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Polling activa a la IA cuando falta su elección (Piedra, papel o tijera)', async () => {
  const { code, actor: host, snapshot } = await createRoom('piedra-papel-tijera', 'RpsSolo', 'panda', { bot: true });
  const bot = snapshot.players.find((p: any) => p.is_bot);
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar RPS solo');
  eq(snap.room.status, 'playing', 'RPS iniciado');
  snap = await state(code, host.token);
  assert(
    snap.session.state.submitted_player_ids.includes(bot.id),
    'la IA envió su elección al sondear el estado',
  );
  eq(snap.session.state.you_chose, false, 'el humano todavía no elige');
  snap = await act(code, host.token, 'choose', { choice: 'piedra' });
  eq(snap.session.state.phase, 'reveal', 'al elegir el humano se revela la ronda');
  assert(
    ['piedra', 'papel', 'tijera'].includes(snap.session.state.round_result.choices[bot.id]),
    'la elección de la IA es válida',
  );
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Agregar/quitar IA en el lobby, permisos y restricciones de modo/juego', async () => {
  const { code, actor: host } = await createRoom('tres-en-raya', 'BotLobby', 'zorro');
  const guest = await joinRoom(code, 'BotGuest', 'panda');
  expectError(
    await api('POST', `/rooms/${code}/bot`, { token: guest.token, body: { enabled: true } }),
    403,
    'FORBIDDEN',
    'invitado agrega IA',
  );
  expectError(
    await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: true } }),
    409,
    'ROOM_FULL',
    'sala llena de humanos no admite IA',
  );
  expectError(
    await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: 'sí' } }),
    422,
    'VALIDATION_ERROR',
    'valor no booleano',
  );
  expectOk(await api('POST', `/rooms/${code}/leave`, { token: guest.token }), 'sale el invitado');

  let snap = expectOk(await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: true } }), 'agregar IA');
  eq(snap.players.length, 2, 'ahora hay humano + IA');
  eq(snap.players.filter((p: any) => p.is_bot).length, 1, 'IA presente');
  expectError(
    await api('POST', `/rooms/${code}/kick`, { token: host.token, body: { player_id: snap.players.find((p: any) => p.is_bot).id } }),
    422,
    'VALIDATION_ERROR',
    'no se expulsa a la IA desde kick',
  );
  expectError(
    await api('POST', `/rooms/${code}/mode`, { token: host.token, body: { mode: 'tournament' } }),
    409,
    'ACTION_NOT_ALLOWED',
    'IA bloquea modo torneo',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'charadas' } }),
    422,
    'BOT_NOT_SUPPORTED',
    'IA bloquea cambio a juego sin IA',
  );
  snap = expectOk(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'cuatro-en-linea' } }),
    'cambiar a otro juego con IA',
  );
  eq(snap.room.game.slug, 'cuatro-en-linea', 'juego cambiado');
  eq(snap.players.length, 2, 'se conservan humano e IA');
  eq(snap.players.filter((p: any) => p.is_bot).length, 1, 'la IA se mantiene al cambiar de juego');
  eq(snap.mode.type, 'individual', 'modo individual tras cambiar');
  snap = expectOk(await api('POST', `/rooms/${code}/bot`, { token: host.token, body: { enabled: false } }), 'quitar IA');
  eq(snap.players.length, 1, 'solo queda el humano');
  eq(snap.players.some((p: any) => p.is_bot), false, 'sin IA');
  eq(snap.mode.has_bot, false, 'modo sin IA');
  expectError(
    await api('POST', `/rooms/${code}/start`, { token: host.token }),
    409,
    'NOT_ENOUGH_PLAYERS',
    'iniciar sin IA ni segundo jugador',
  );
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Cambiar de juego con 4 jugadores respeta mínimos y máximos', async () => {
  const { code, actor: host } = await createRoom('trivia-familiar', 'ChangeHost', 'zorro');
  const g1 = await joinRoom(code, 'ChangeG1', 'panda');
  const g2 = await joinRoom(code, 'ChangeG2', 'rana');
  const g3 = await joinRoom(code, 'ChangeG3', 'leon');
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: g1.token, body: { game_slug: 'memoria' } }),
    403,
    'FORBIDDEN',
    'invitado no cambia juego',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'tres-en-raya' } }),
    409,
    'TOO_MANY_PLAYERS',
    '4 jugadores no caben en tres en raya',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'no-existe' } }),
    422,
    'GAME_NOT_FOUND',
    'juego inexistente',
  );
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: '' } }),
    422,
    'VALIDATION_ERROR',
    'slug vacío',
  );

  for (const slug of ['quien-soy', 'memoria', 'telefono-descompuesto']) {
    const snap = expectOk(
      await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: slug } }),
      `cambiar a ${slug}`,
    );
    eq(snap.room.game.slug, slug, `juego actual ${slug}`);
    eq(snap.room.status, 'lobby', 'vuelve a la sala de espera');
    eq(snap.players.length, 4, 'se conservan los 4 jugadores');
    eq(snap.players.map((p: any) => p.id).sort((a: number, b: number) => a - b).join(','), [host.playerId, g1.playerId, g2.playerId, g3.playerId].sort((a: number, b: number) => a - b).join(','), 'mismos ids de jugadores');
    eq(snap.session, null, 'sin sesión en lobby');
    eq(snap.mode.type, 'individual', 'modo individual');
  }
  const guestView = await state(code, g1.token);
  eq(guestView.room.game.slug, 'telefono-descompuesto', 'el invitado ve el nuevo juego');
  eq(guestView.players.length, 4, 'el invitado conserva su lugar');
});

// ---------------------------------------------------------------------------
await test('Cambiar de juego tras terminar una partida y reinicio de modo/equipos', async () => {
  const { code, actor: host } = await createRoom('tres-en-raya', 'EndHost', 'zorro');
  const guest = await joinRoom(code, 'EndGuest', 'panda');
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar tres en raya');
  for (const [actor, index] of [[host, 0], [guest, 3], [host, 1], [guest, 4], [host, 2]] as Array<[Actor, number]>) {
    snap = await act(code, actor.token, 'move', { index });
  }
  eq(snap.room.status, 'finished', 'partida terminada');
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: guest.token, body: { game_slug: 'cuatro-en-linea' } }),
    403,
    'FORBIDDEN',
    'invitado no cambia juego al terminar',
  );
  snap = expectOk(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'cuatro-en-linea' } }),
    'cambiar de juego tras terminar',
  );
  eq(snap.room.status, 'lobby', 'pasa a lobby con el nuevo juego');
  eq(snap.room.game.slug, 'cuatro-en-linea', 'nuevo juego');
  eq(snap.players.length, 2, 'conserva a los 2 jugadores');
  eq(snap.session, null, 'sin sesión anterior');
  eq(snap.results, null, 'sin resultados anteriores');
  const guestView = await state(code, guest.token);
  eq(guestView.room.game.slug, 'cuatro-en-linea', 'el invitado ve el cambio');

  // No se puede cambiar de juego en plena partida.
  await api('POST', `/rooms/${code}/start`, { token: host.token });
  expectError(
    await api('POST', `/rooms/${code}/game`, { token: host.token, body: { game_slug: 'memoria' } }),
    409,
    'ACTION_NOT_ALLOWED',
    'no cambia juego durante partida',
  );

  // Cambiar de juego limpia equipos y modo.
  const second = await createRoom('ahorcado', 'TeamChangeHost', 'zorro');
  const t1 = await joinRoom(second.code, 'TeamChange1', 'panda');
  await joinRoom(second.code, 'TeamChange2', 'rana');
  snap = expectOk(await api('POST', `/rooms/${second.code}/mode`, { token: second.actor.token, body: { mode: 'teams' } }), 'modo equipos');
  assert(snap.players.every((p: any) => p.team === 1 || p.team === 2), 'equipos asignados');
  snap = expectOk(
    await api('POST', `/rooms/${second.code}/game`, { token: second.actor.token, body: { game_slug: 'memoria' } }),
    'cambiar juego con equipos',
  );
  eq(snap.room.game.slug, 'memoria', 'nuevo juego');
  eq(snap.mode.type, 'individual', 'modo vuelve a individual');
  assert(snap.players.every((p: any) => p.team === null), 'equipos limpios');
  eq(snap.players.length, 3, 'se conservan los 3 jugadores');
  assert(t1.playerId > 0, 'invitado sigue activo');
});

console.log(`\nResultado: ${passed} pruebas aprobadas, ${failed} fallidas.\n`);
if (failed > 0) {
  console.log('Fallos:');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}

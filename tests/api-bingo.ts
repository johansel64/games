/**
 * Pruebas de integración de Bingo familiar contra la API real.
 * Uso: API_URL=http://127.0.0.1:8001/api bun run tests/api-bingo.ts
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
  id: number;
  token: string;
  nickname: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function createRoom(slug: string, nickname: string, avatar: string): Promise<{ code: string; host: Actor; snapshot: any }> {
  const data = expectOk(
    await api('POST', '/rooms', { body: { game_slug: slug, nickname, avatar } }),
    `crear sala ${slug}`,
  );
  return {
    code: data.code,
    host: { id: data.snapshot.viewer.player_id, token: data.token, nickname },
    snapshot: data.snapshot,
  };
}

async function joinRoom(code: string, nickname: string, avatar: string): Promise<Actor> {
  const data = expectOk(await api('POST', `/rooms/${code}/join`, { body: { nickname, avatar } }), `unirse ${code}`);
  return { id: data.snapshot.viewer.player_id, token: data.token, nickname };
}

async function state(code: string, token: string): Promise<any> {
  return expectOk(await api('GET', `/rooms/${code}/state`, { token }), `estado ${code}`);
}

async function act(code: string, actor: Actor, type: string, payload: Record<string, unknown> = {}): Promise<ApiResult> {
  return api('POST', `/rooms/${code}/game/action`, {
    token: actor.token,
    body: { client_move_id: moveId(), type, payload },
  });
}

async function actOk(code: string, actor: Actor, type: string, payload: Record<string, unknown> = {}): Promise<any> {
  return expectOk(await act(code, actor, type, payload), `acción ${type}`);
}

function rowNumbers(card: Array<number | null>, row: number): number[] {
  return card.slice(row * 5, row * 5 + 5).filter((value): value is number => typeof value === 'number');
}

function cornerNumbers(card: Array<number | null>): number[] {
  return [card[0], card[4], card[20], card[24]].filter((value): value is number => typeof value === 'number');
}

async function drawBatches(code: string, host: Actor, count: number, batchSize = 5): Promise<void> {
  let remaining = count;
  while (remaining > 0) {
    const size = Math.min(batchSize, remaining);
    const results = await Promise.all(Array.from({ length: size }, () => act(code, host, 'draw')));
    for (const result of results) {
      // Al completar el bombo en mitad de un lote, las peticiones sobrantes
      // reciben ALL_NUMBERS_DRAWN; el test de concurrencia valida aparte que
      // los 75 números estén presentes y sin duplicados.
      if (result.status === 409 && result.error?.code === 'ALL_NUMBERS_DRAWN') continue;
      expectOk(result, 'sorteo simultáneo');
    }
    remaining -= size;
  }
}

async function drawUntil(
  code: string,
  host: Actor,
  actorForState: Actor,
  predicate: (snap: any) => boolean,
  label: string,
): Promise<any> {
  let snap = await state(code, actorForState.token);
  let guard = 0;
  while (!predicate(snap) && guard < 17) {
    guard++;
    await drawBatches(code, host, 5, 5);
    snap = await state(code, actorForState.token);
  }
  if (!predicate(snap)) throw new Error(`No se alcanzó la condición: ${label}`);
  return snap;
}

console.log(`\nGame Hub · Pruebas de Bingo familiar contra ${API}\n`);

// ---------------------------------------------------------------------------
await test('Catálogo: Bingo disponible y nuevas categorías', async () => {
  const games: any[] = expectOk(await api('GET', '/games'), 'games').games;
  eq(games.length, 22, '22 juegos en el catálogo');
  eq(games.every((g) => g.status === 'available'), true, 'todos disponibles');
  const bingo = games.find((g) => g.slug === 'bingo-familiar');
  assert(bingo, 'Bingo familiar existe en el catálogo');
  eq(bingo.name, 'Bingo familiar', 'nombre');
  eq(bingo.category, 'Fiesta y reuniones', 'categoría');
  eq(bingo.min_players, 2, 'mínimo de jugadores');
  eq(bingo.max_players, 8, 'máximo de jugadores');
  eq(bingo.supports_bot, false, 'sin IA');
  const cats = new Set(games.map((g) => g.category));
  for (const expected of ['Familiares', 'Arcade', 'Mundo 3D', 'Trivia y conocimiento', 'Palabras', 'Estrategia', 'Competitivos', 'Fiesta y reuniones']) {
    assert(cats.has(expected), `categoría ${expected} presente`);
  }
  const ia = games.filter((g) => g.supports_bot === true);
  eq(ia.length, 10, '10 juegos con IA siguen disponibles');
});

// ---------------------------------------------------------------------------
await test('Lobby Bingo: modalidades configurables solo por el anfitrión', async () => {
  const { code, host, snapshot } = await createRoom('bingo-familiar', 'BingoHost', 'zorro');
  eq(snapshot.room.game.slug, 'bingo-familiar', 'sala de Bingo creada');
  eq(snapshot.settings.bingo_modalities.join(','), 'linea', 'modalidad por defecto');
  eq(snapshot.settings.bingo_highlight_called, false, 'ayuda de números cantados desactivada por defecto');
  eq(snapshot.mode.type, 'individual', 'modo individual');
  eq(snapshot.mode.supported_modes.join(','), 'individual', 'solo modo individual');
  const guest = await joinRoom(code, 'BingoGuest', 'panda');
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: guest.token, body: { bingo_modalities: ['diagonal'] } }),
    403,
    'FORBIDDEN',
    'invitado no cambia modalidades',
  );
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: guest.token, body: { bingo_highlight_called: true } }),
    403,
    'FORBIDDEN',
    'invitado no cambia la ayuda de números cantados',
  );
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_modalities: [] } }),
    422,
    'VALIDATION_ERROR',
    'lista vacía inválida',
  );
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_modalities: ['linea_horizontal', 'inventada'] } }),
    422,
    'VALIDATION_ERROR',
    'modalidad inexistente inválida',
  );
  let snap = expectOk(
    await api('POST', `/rooms/${code}/settings`, {
      token: host.token,
      body: { bingo_modalities: ['esquinas', 'linea_horizontal'] },
    }),
    'configurar modalidades',
  );
  eq(snap.settings.bingo_modalities.join(','), 'linea,esquinas', 'normaliza orden canónico');
  eq(snap.settings.bingo_highlight_called, false, 'cambiar modalidades no activa la ayuda');
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_highlight_called: 'si' } }),
    422,
    'VALIDATION_ERROR',
    'valor no booleano para la ayuda',
  );
  snap = expectOk(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_highlight_called: true } }),
    'activar ayuda en lobby',
  );
  eq(snap.settings.bingo_highlight_called, true, 'el anfitrión activa la ayuda');
  eq(snap.settings.bingo_modalities.join(','), 'linea,esquinas', 'activar ayuda conserva modalidades');
  snap = await state(code, guest.token);
  eq(snap.settings.bingo_highlight_called, true, 'el invitado ve la ayuda activada');
  eq(snap.settings.bingo_modalities.join(','), 'linea,esquinas', 'el invitado ve la configuración');
  snap = expectOk(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_highlight_called: false } }),
    'desactivar ayuda en lobby',
  );
  eq(snap.settings.bingo_highlight_called, false, 'el anfitrión desactiva la ayuda');
  eq(snap.mode.can_start, true, 'se puede iniciar con 2 jugadores');
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { category: 'trabajos' } }),
    422,
    'VALIDATION_ERROR',
    'Bingo no acepta categoría de ¿Quién soy?',
  );
  const tv = expectOk(await api('GET', `/rooms/${code}/tv`), 'tv lobby');
  eq(tv.room.code, code, 'TV accesible sin token');
  eq(tv.state, null, 'TV en lobby sin estado de juego');
  eq(tv.players.length, 2, 'TV muestra jugadores');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Partida Bingo: cartones, marcado, modalidades, ganadores y TV', async () => {
  const { code, host } = await createRoom('bingo-familiar', 'PartidaHost', 'zorro');
  const guest = await joinRoom(code, 'PartidaGuest', 'panda');
  expectOk(
    await api('POST', `/rooms/${code}/settings`, {
      token: host.token,
      body: { bingo_modalities: ['linea', 'esquinas'] },
    }),
    'modalidades',
  );
  let snap = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar Bingo');
  eq(snap.room.status, 'playing', 'partida iniciada');
  eq(snap.session.state.phase, 'playing', 'fase inicial');
  eq(snap.settings.bingo_highlight_called, false, 'la ayuda sigue desactivada al iniciar');
  // El anfitrión puede activar la ayuda durante la partida sin tocar las modalidades.
  snap = expectOk(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_highlight_called: true } }),
    'activar ayuda en partida',
  );
  eq(snap.room.status, 'playing', 'la partida continúa tras activar la ayuda');
  eq(snap.settings.bingo_highlight_called, true, 'ayuda activada durante la partida');
  eq(snap.session.state.modalities.join(','), 'linea,esquinas', 'la sesión conserva sus modalidades');
  snap = expectOk(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_highlight_called: false } }),
    'desactivar ayuda en partida',
  );
  eq(snap.settings.bingo_highlight_called, false, 'ayuda desactivada durante la partida');
  expectError(
    await api('POST', `/rooms/${code}/settings`, { token: host.token, body: { bingo_modalities: ['diagonal'] } }),
    409,
    'ACTION_NOT_ALLOWED',
    'no se cambian modalidades con la partida iniciada',
  );
  eq(snap.session.state.modalities.join(','), 'linea,esquinas', 'modalidades de la sesión');
  eq(snap.session.state.total_rounds, 2, 'dos rondas');
  const hostCard: Array<number | null> = snap.session.state.your_card;
  assert(Array.isArray(hostCard) && hostCard.length === 25, 'cartón del anfitrión');
  eq(hostCard[12], null, 'centro libre');
  assert(!('cards' in snap.session.state), 'el snapshot no expone todos los cartones');
  const guestSnap = await state(code, guest.token);
  const guestCard: Array<number | null> = guestSnap.session.state.your_card;
  assert(Array.isArray(guestCard) && guestCard.length === 25, 'cartón del invitado');
  eq(JSON.stringify(hostCard), JSON.stringify(snap.session.state.your_card), 'el anfitrión conserva su cartón');
  assert(JSON.stringify(hostCard) !== JSON.stringify(guestCard), 'cartones distintos por jugador');
  const validCard = (card: Array<number | null>) =>
    [0, 1, 2, 3, 4].every((col) => {
      const values = card.filter((_, i) => i % 5 === col && card[i] !== null) as number[];
      const min = col * 15 + 1;
      const expectedCount = col === 2 ? 4 : 5;
      return (
        values.length === expectedCount &&
        values.every((v) => v >= min && v <= min + 14) &&
        new Set(values).size === expectedCount
      );
    });
  assert(validCard(hostCard) && validCard(guestCard), 'columnas B/I/N/G/O válidas y sin repetidos');

  expectError(await act(code, guest, 'draw'), 403, 'FORBIDDEN', 'invitado no puede sacar números');
  expectError(await act(code, guest, 'pause', { paused: true }), 403, 'FORBIDDEN', 'invitado no puede pausar');
  expectError(await act(code, host, 'bingo'), 409, 'INVALID_BINGO', 'Bingo inválido sin números');
  const undrawnIndex = guestCard.findIndex((value, index) => index !== 12 && value !== null);
  expectError(
    await act(code, guest, 'mark', { index: undrawnIndex }),
    409,
    'INVALID_MOVE',
    'marcar número no sorteado se rechaza',
  );
  expectError(await act(code, guest, 'mark', { index: 12 }), 409, 'INVALID_MOVE', 'marcar la casilla libre se rechaza');

  snap = await actOk(code, host, 'draw');
  const firstNumber = snap.session.state.drawn[0];
  const otherSnap = await state(code, guest.token);
  eq(otherSnap.session.state.last_number, firstNumber, 'el invitado ve el número sorteado');
  eq(otherSnap.session.state.drawn.length, 1, 'historial sincronizado');
  const tv = expectOk(await api('GET', `/rooms/${code}/tv`), 'tv en juego');
  eq(tv.state.last_number, firstNumber, 'TV muestra el último número');
  eq(tv.state.drawn.length, 1, 'TV muestra el historial');
  assert(!('your_card' in tv.state) && !('cards' in tv.state), 'TV nunca expone cartones');

  // Completar una fila con centro libre para el invitado
  const targetRow = Math.floor(guestCard.indexOf(null) / 5);
  const needed = rowNumbers(guestCard, targetRow);
  snap = await drawUntil(
    code,
    host,
    guest,
    (s) => needed.every((n) => s.session.state.drawn.includes(n)),
    'fila del invitado completa',
  );
  const hostId = host.id;
  const uniqueDrawn = new Set(snap.session.state.drawn);
  eq(uniqueDrawn.size, snap.session.state.drawn.length, 'sin números repetidos');
  assert(snap.session.state.drawn.every((n: number) => n >= 1 && n <= 75), 'números entre 1 y 75');
  const marksBefore = (await state(code, guest.token)).session.state.your_marks as number[];
  eq(marksBefore.length, 0, 'sin marcas iniciales');
  let markSnap: any = null;
  for (let col = 0; col < 5; col++) {
    const index = targetRow * 5 + col;
    if (guestCard[index] === null) continue;
    markSnap = await actOk(code, guest, 'mark', { index });
    assert(markSnap.session.state.your_marks.includes(index), `marca ${index} registrada`);
    if (markSnap.session.state.your_marks.includes(index)) {
      // desmarcar y volver a marcar para validar el toggle
      markSnap = await actOk(code, guest, 'mark', { index });
      assert(!markSnap.session.state.your_marks.includes(index), `desmarca ${index}`);
      markSnap = await actOk(code, guest, 'mark', { index });
    }
  }
  const hostView = await state(code, host.token);
  assert(!hostView.session.state.your_marks.includes(targetRow * 5), 'las marcas son privadas por jugador');

  const won = await actOk(code, guest, 'bingo');
  eq(won.session.state.phase, 'round_finished', 'ronda completada tras BINGO válido');
  eq(won.session.state.round_winners.join(','), String(guest.id), 'ganador de la ronda');
  eq(won.session.state.scores[String(guest.id)], 1, 'puntaje del ganador');
  eq(won.room.status, 'playing', 'la sala sigue en juego por la segunda modalidad');
  expectError(await act(code, host, 'bingo'), 409, 'INVALID_MOVE', 'no se acepta otro BINGO en la misma ronda');
  expectError(await act(code, host, 'draw'), 409, 'ACTION_NOT_ALLOWED', 'no se sortea con ronda completada');
  expectError(await act(code, guest, 'next_round'), 403, 'FORBIDDEN', 'invitado no avanza de ronda');

  snap = await actOk(code, host, 'next_round');
  eq(snap.session.state.phase, 'playing', 'nueva ronda activa');
  eq(snap.session.state.round_index, 1, 'índice de ronda 1');
  eq(snap.session.state.current_modality, 'esquinas', 'modalidad actual esquinas');
  eq(snap.session.state.drawn.length, 0, 'números reiniciados');
  eq(snap.session.state.your_marks.length, 0, 'marcas reiniciadas');
  eq(JSON.stringify(snap.session.state.your_card), JSON.stringify(hostCard), 'cartón conservado entre rondas');

  const corners = cornerNumbers(hostCard);
  snap = await drawUntil(
    code,
    host,
    host,
    (s) => corners.every((n) => s.session.state.drawn.includes(n)),
    'esquinas del anfitrión completas',
  );
  const finalSnap = await actOk(code, host, 'bingo');
  eq(finalSnap.session.state.phase, 'finished', 'partida finalizada tras la última modalidad');
  eq(finalSnap.room.status, 'finished', 'sala finalizada');
  eq(finalSnap.session.state.rounds_history.length, 2, 'historial de 2 rondas');
  eq(finalSnap.results.length, 2, 'resultados de 2 jugadores');
  assert(finalSnap.results.every((r: any) => r.score === 1), 'cada jugador ganó una ronda');
  const replay = expectOk(await api('POST', `/rooms/${code}/rematch`, { token: host.token }), 'revancha Bingo');
  eq(replay.room.status, 'playing', 'revancha iniciada');
  assert(replay.session.state.drawn.length === 0, 'revancha parte de cero');
  eq(replay.session.state.modalities.join(','), 'linea,esquinas', 'revancha conserva modalidades');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
  assert(hostId > 0, 'anfitrión válido');
});

// ---------------------------------------------------------------------------
await test('Sorteo automático, pausa y sincronización por polling', async () => {
  const { code, host } = await createRoom('bingo-familiar', 'AutoHost', 'rana');
  const guest = await joinRoom(code, 'AutoGuest', 'koala');
  expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar');
  let snap = await actOk(code, host, 'draw');
  eq(snap.session.state.drawn.length, 1, 'primer número manual');
  snap = await actOk(code, host, 'pause', { paused: true });
  eq(snap.session.state.paused, true, 'pausa activada');
  expectError(await act(code, host, 'draw'), 409, 'GAME_PAUSED', 'no se saca número en pausa');
  snap = await actOk(code, host, 'auto', { enabled: true });
  eq(snap.session.state.auto_draw, true, 'automático activado');
  eq(snap.session.state.next_draw_at, null, 'sin programar número mientras está en pausa');
  snap = await actOk(code, host, 'pause', { paused: false });
  assert(typeof snap.session.state.next_draw_at === 'number', 'reanudar programa el siguiente número');
  const beforeCount = snap.session.state.drawn.length;
  let count = beforeCount;
  let tvPolled: any = null;
  for (let i = 0; i < 12; i++) {
    await sleep(450);
    // El Modo TV (GET público /tv) también debe avanzar el sorteo automático aunque nadie más sondee.
    tvPolled = expectOk(await api('GET', `/rooms/${code}/tv`), 'tv sorteo automático');
    count = tvPolled.state.drawn.length;
    if (count > beforeCount) break;
  }
  assert(count > beforeCount, 'el sondeo público de TV hace avanzar el sorteo automático');
  eq(tvPolled.players.length, 2, 'TV conserva jugadores durante el sorteo automático');
  const pausedSnap = await actOk(code, host, 'pause', { paused: true });
  eq(pausedSnap.session.state.next_draw_at, null, 'pausar detiene el temporizador');
  const frozenCount = pausedSnap.session.state.drawn.length;
  await sleep(900);
  eq((await state(code, guest.token)).session.state.drawn.length, frozenCount, 'no salen números en pausa');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Reiniciar partida: solo anfitrión, conserva modalidades y reinicia estado', async () => {
  const { code, host } = await createRoom('bingo-familiar', 'RestartHost', 'zorro');
  const guest = await joinRoom(code, 'RestartGuest', 'panda');
  expectOk(
    await api('POST', `/rooms/${code}/settings`, {
      token: host.token,
      body: { bingo_modalities: ['esquinas', 'linea'] },
    }),
    'modalidades antes de reiniciar',
  );
  const started = expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar');
  const firstCard = started.session.state.your_card;
  await drawBatches(code, host, 3, 3);
  await actOk(code, host, 'auto', { enabled: true });
  expectError(await api('POST', `/rooms/${code}/restart`, { token: guest.token }), 403, 'FORBIDDEN', 'invitado no reinicia');
  const restarted = expectOk(await api('POST', `/rooms/${code}/restart`, { token: host.token }), 'reiniciar partida');
  eq(restarted.room.status, 'playing', 'sala sigue en juego');
  eq(restarted.session.state.phase, 'playing', 'nueva sesión activa');
  eq(restarted.session.state.round_index, 0, 'vuelve a la primera ronda');
  eq(restarted.session.state.drawn.length, 0, 'sin números cantados');
  eq(restarted.session.state.last_number, null, 'sin último número');
  eq(restarted.session.state.paused, false, 'sin pausa');
  eq(restarted.session.state.auto_draw, false, 'sin sorteo automático');
  eq(restarted.session.state.scores[String(host.id)], 0, 'puntajes en cero');
  eq(restarted.session.state.modalities.join(','), 'linea,esquinas', 'conserva modalidades configuradas');
  assert(Array.isArray(restarted.session.state.your_card), 'nuevo cartón repartido');
  assert(JSON.stringify(restarted.session.state.your_card) !== JSON.stringify(firstCard), 'el cartón se regenera');
  const tv = expectOk(await api('GET', `/rooms/${code}/tv`), 'tv tras reiniciar');
  eq(tv.state.drawn.length, 0, 'TV refleja el reinicio');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

// ---------------------------------------------------------------------------
await test('Solicitudes simultáneas no duplican números ni ganadores', async () => {
  const { code, host } = await createRoom('bingo-familiar', 'RaceHost', 'leon');
  const guest = await joinRoom(code, 'RaceGuest', 'tigre');
  expectOk(await api('POST', `/rooms/${code}/start`, { token: host.token }), 'iniciar');
  await drawBatches(code, host, 75, 15);
  const full = await state(code, host.token);
  eq(full.session.state.drawn.length, 75, '75 números sorteados');
  eq(new Set(full.session.state.drawn).size, 75, 'ningún número duplicado con peticiones concurrentes');
  const [first, second] = await Promise.all([act(code, host, 'bingo'), act(code, guest, 'bingo')]);
  const okResults = [first, second].filter((result) => result.ok);
  const failedResults = [first, second].filter((result) => !result.ok);
  eq(okResults.length, 1, 'solo un BINGO se acepta en la misma ronda');
  eq(failedResults.length, 1, 'el otro recibe error');
  eq(failedResults[0].status, 409, 'conflicto en la solicitud perdedora');
  const winnerSnap = okResults[0].data;
  eq(winnerSnap.session.state.round_winners.length, 1, 'un único ganador registrado');
  eq(winnerSnap.room.status, 'finished', 'partida finalizada');
  const wins = winnerSnap.results.filter((r: any) => r.outcome === 'win');
  eq(wins.length, 1, 'un solo ganador en resultados');
  const loser = winnerSnap.results.find((r: any) => r.outcome === 'loss');
  assert(loser && loser.score === 0, 'el rival queda sin puntos');
  await api('POST', `/rooms/${code}/close`, { token: host.token });
});

console.log(`\nResultado: ${passed} pruebas aprobadas, ${failed} fallidas.\n`);
if (failed > 0) {
  console.log('Fallos:');
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}

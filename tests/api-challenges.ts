/**
 * Pruebas de integración de retos asíncronos para juegos instantáneos.
 * Reutilizan rooms/game_results sin tablas nuevas.
 * Uso: API_URL=http://127.0.0.1:8001/api bun run tests/api-challenges.ts
 */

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

async function createChallenge(slug: string, nickname: string, avatar = 'zorro'): Promise<{
  code: string;
  token: string;
  snapshot: any;
}> {
  const data = expectOk(
    await api('POST', '/challenges', { body: { game_slug: slug, nickname, avatar } }),
    `crear reto ${slug}`,
  );
  return { code: data.code, token: data.token, snapshot: data.snapshot };
}

async function joinChallenge(
  code: string,
  nickname: string,
  avatar = 'panda',
  existingToken?: string,
): Promise<{ token: string | null; snapshot: any }> {
  const data = expectOk(
    await api('POST', `/challenges/${code}/join`, {
      token: existingToken,
      body: { nickname, avatar },
    }),
    `unirse al reto ${code}`,
  );
  return { token: data.token ?? null, snapshot: data.snapshot };
}

console.log(`\nGame Hub · Pruebas de retos instantáneos contra ${API}\n`);

// ---------------------------------------------------------------------------
await test('Retos: creación, validaciones y aislamiento de salas normales', async () => {
  expectError(
    await api('POST', '/challenges', { body: { game_slug: 'tres-en-raya', nickname: 'Host', avatar: 'zorro' } }),
    422,
    'GAME_NOT_INSTANT',
    'un juego de sala no crea reto instantáneo',
  );
  expectError(
    await api('POST', '/challenges', { body: { game_slug: 'no-existe', nickname: 'Host', avatar: 'zorro' } }),
    422,
    'GAME_NOT_FOUND',
    'juego inexistente',
  );
  expectError(
    await api('POST', '/challenges', { body: { game_slug: 'carrera-nube', nickname: 'A', avatar: 'zorro' } }),
    422,
    'VALIDATION_ERROR',
    'apodo demasiado corto',
  );
  expectError(
    await api('POST', '/challenges', { body: { game_slug: 'carrera-nube', nickname: 'Host', avatar: 'dragon' } }),
    422,
    'VALIDATION_ERROR',
    'avatar inválido',
  );
  expectError(await api('GET', '/challenges/OOOOOO'), 404, 'CHALLENGE_NOT_FOUND', 'código con letras excluidas');
  expectError(await api('GET', '/challenges/abc'), 404, 'CHALLENGE_NOT_FOUND', 'código inválido');

  const created = await createChallenge('carrera-nube', 'HostReto');
  assert(/^[A-HJ-NP-Z2-9]{6}$/.test(created.code), 'código de reto con formato válido');
  eq(String(created.token).length, 64, 'token de invitado de 64 hex');
  const snap = created.snapshot;
  eq(snap.challenge.code, created.code, 'código en snapshot');
  eq(snap.challenge.status, 'open', 'estado abierto');
  eq(snap.challenge.max_players, 8, 'máximo de participantes');
  eq(snap.challenge.players_count, 1, 'participantes iniciales');
  eq(snap.challenge.game.slug, 'carrera-nube', 'juego del reto');
  eq(snap.challenge.game.play_mode, 'instant', 'modo instantáneo');
  eq(snap.challenge.host.nickname, 'HostReto', 'anfitrión del reto');
  eq(snap.viewer.nickname, 'HostReto', 'viewer del anfitrión');
  eq(snap.viewer.is_host, true, 'viewer es anfitrión');
  eq(snap.viewer.has_result, false, 'anfitrión sin marca todavía');
  eq(snap.participants.length, 1, 'lista inicial de participantes');
  eq(snap.participants[0].nickname, 'HostReto', 'nombre del participante');
  eq(snap.participants[0].is_host, true, 'marca de anfitrión');
  eq(snap.participants[0].is_you, true, 'marca is_you para el anfitrión');
  eq(snap.participants[0].score, null, 'marca vacía al crear');
  eq(snap.participants[0].position, null, 'posición vacía sin marca');
  eq(snap.participants[0].details, null, 'detalles vacíos al crear');

  const publicView = expectOk(await api('GET', `/challenges/${created.code}`), 'reto público');
  eq(publicView.viewer, null, 'sin token no hay viewer');
  eq(publicView.participants.length, 1, 'participantes visibles sin token');
  eq(publicView.participants[0].is_you, false, 'is_you falso sin token');
  eq(publicView.challenge.game.slug, 'carrera-nube', 'juego visible públicamente');

  expectError(await api('GET', `/rooms/${created.code}/preview`), 404, 'ROOM_NOT_FOUND', 'el reto no se expone como sala');
  expectError(
    await api('POST', '/rooms', { body: { game_slug: 'diana-cosmica', nickname: 'Ana', avatar: 'zorro' } }),
    422,
    'GAME_NOT_ROOM',
    'crear sala normal de un juego instantáneo sigue rechazado',
  );
});

// ---------------------------------------------------------------------------
await test('Retos: unión de participantes, reconexión y validaciones', async () => {
  const created = await createChallenge('diana-cosmica', 'Anfitrion');
  const joined = await joinChallenge(created.code, 'Invitada', 'panda');
  eq(String(joined.token).length, 64, 'token de la participante');
  eq(joined.snapshot.challenge.players_count, 2, 'dos participantes');
  eq(joined.snapshot.viewer.nickname, 'Invitada', 'viewer de la invitada');
  eq(joined.snapshot.viewer.is_host, false, 'la invitada no es anfitriona');
  eq(joined.snapshot.viewer.has_result, false, 'sin marca al entrar');
  eq(joined.snapshot.participants.length, 2, 'dos filas');
  const hostRow = joined.snapshot.participants.find((p: any) => p.is_host);
  const guestRow = joined.snapshot.participants.find((p: any) => p.is_you);
  assert(hostRow && guestRow, 'filas de anfitrión e invitada');
  eq(hostRow.is_you, false, 'el anfitrión no es is_you para la invitada');
  eq(guestRow.nickname, 'Invitada', 'nombre de la invitada');

  const publicView = expectOk(await api('GET', `/challenges/${created.code}`), 'reto público con dos');
  eq(publicView.challenge.players_count, 2, 'conteo público');
  eq(publicView.participants.some((p: any) => p.is_you), false, 'ninguno is_you sin token');

  const reconnected = await joinChallenge(created.code, 'InvitadaDos', 'rana', joined.token!);
  eq(reconnected.token, null, 'reconexión reutiliza token existente');
  eq(reconnected.snapshot.challenge.players_count, 2, 'no duplica participante');
  eq(reconnected.snapshot.viewer.nickname, 'InvitadaDos', 'apodo actualizado');
  eq(reconnected.snapshot.viewer.avatar, 'rana', 'avatar actualizado');
  const updatedRow = reconnected.snapshot.participants.find((p: any) => p.is_you);
  eq(updatedRow.nickname, 'InvitadaDos', 'fila actualizada');

  expectError(
    await api('POST', `/challenges/${created.code}/join`, { body: { nickname: 'Anfitrion', avatar: 'gato' } }),
    409,
    'NICKNAME_TAKEN',
    'apodo duplicado en el reto',
  );
  expectError(
    await api('POST', `/challenges/${created.code}/join`, { body: { nickname: 'A', avatar: 'gato' } }),
    422,
    'VALIDATION_ERROR',
    'apodo inválido al unirse',
  );
  expectError(
    await api('POST', `/challenges/${created.code}/join`, { body: { nickname: 'Otra', avatar: 'dragon' } }),
    422,
    'VALIDATION_ERROR',
    'avatar inválido al unirse',
  );
  expectError(await api('POST', '/challenges/OOOOOO/join', { body: { nickname: 'Otra', avatar: 'gato' } }), 404, 'CHALLENGE_NOT_FOUND', 'unirse a reto inexistente');
});

// ---------------------------------------------------------------------------
await test('Retos: envío de marcas, mejores marcas y clasificación', async () => {
  const created = await createChallenge('saltarin-estelar', 'HostMarca');
  const guest = await joinChallenge(created.code, 'GuestMarca', 'panda');
  const outsider = await createChallenge('veintiuno-familiar', 'Outsider');

  expectError(
    await api('POST', `/challenges/${created.code}/scores`, { body: { score: 10 } }),
    401,
    'GUEST_REQUIRED',
    'enviar marca sin token',
  );
  expectError(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: outsider.token,
      body: { score: 10 },
    }),
    403,
    'NOT_IN_CHALLENGE',
    'un invitado externo no envía marca',
  );
  for (const invalid of ['abc', -1, 200.5, null, 10000001]) {
    expectError(
      await api('POST', `/challenges/${created.code}/scores`, {
        token: created.token,
        body: { score: invalid },
      }),
      422,
      'VALIDATION_ERROR',
      `marca inválida ${String(invalid)}`,
    );
  }

  const first = expectOk(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: created.token,
      body: { score: 100, details: { Altura: '13 m', Estrellas: 1, extra: { x: 1 } } },
    }),
    'primera marca del anfitrión',
  );
  eq(first.improved, true, 'primera marca mejora');
  const hostEntry = first.snapshot.participants.find((p: any) => p.is_host);
  eq(hostEntry.score, 100, 'score del anfitrión');
  eq(hostEntry.position, 1, 'posición 1 provisional');
  eq(hostEntry.details.Altura, '13 m', 'detalle Altura guardado');
  eq(hostEntry.details.Estrellas, 1, 'detalle Estrellas guardado');
  eq(hostEntry.details.extra, undefined, 'detalle no escalar filtrado');
  eq(first.snapshot.viewer.has_result, true, 'viewer anfitrión con marca');
  const guestBefore = first.snapshot.participants.find((p: any) => p.is_you === false && !p.is_host);
  eq(guestBefore.score, null, 'invitada aún sin marca');
  eq(guestBefore.position, null, 'invitada sin posición aún');

  const second = expectOk(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: guest.token!,
      body: { score: 150, details: { Altura: '31 m', Estrellas: 3 } },
    }),
    'marca de la invitada',
  );
  eq(second.improved, true, 'primera marca de la invitada');
  eq(second.snapshot.participants[0].nickname, 'GuestMarca', 'líder invitada');
  eq(second.snapshot.participants[0].score, 150, 'score líder');
  eq(second.snapshot.participants[0].position, 1, 'posición 1');
  eq(second.snapshot.participants[1].nickname, 'HostMarca', 'segundo anfitrión');
  eq(second.snapshot.participants[1].position, 2, 'posición 2');

  const worse = expectOk(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: guest.token!,
      body: { score: 120, details: { Altura: '20 m' } },
    }),
    'intento peor de la invitada',
  );
  eq(worse.improved, false, 'una marca peor no reemplaza la mejor');
  const guestAfterWorse = worse.snapshot.participants.find((p: any) => p.nickname === 'GuestMarca');
  eq(guestAfterWorse.score, 150, 'se conserva la mejor marca');
  eq(guestAfterWorse.details.Altura, '31 m', 'se conservan los detalles de la mejor marca');

  const tie = expectOk(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: created.token,
      body: { score: 150, details: { Altura: '40 m' } },
    }),
    'empate del anfitrión',
  );
  eq(tie.improved, true, 'subir a 150 mejora');
  const tiedHost = tie.snapshot.participants.find((p: any) => p.nickname === 'HostMarca');
  const tiedGuest = tie.snapshot.participants.find((p: any) => p.nickname === 'GuestMarca');
  eq(tiedHost.score, 150, 'anfitrión empatado a 150');
  eq(tiedHost.position, 1, 'posición compartida del anfitrión');
  eq(tiedGuest.position, 1, 'posición compartida de la invitada');
  eq(tie.snapshot.participants[0].nickname, 'GuestMarca', 'desempate por envío más temprano');

  const top = expectOk(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: created.token,
      body: { score: 200, details: { Altura: '55 m', Estrellas: 5 } },
    }),
    'nueva mejor marca del anfitrión',
  );
  eq(top.improved, true, '200 mejora');
  eq(top.snapshot.participants[0].nickname, 'HostMarca', 'anfitrión líder');
  eq(top.snapshot.participants[0].position, 1, 'posición 1 del anfitrión');
  eq(top.snapshot.participants[1].position, 2, 'invitada baja a posición 2');

  const publicView = expectOk(await api('GET', `/challenges/${created.code}`), 'clasificación pública');
  eq(publicView.participants[0].nickname, 'HostMarca', 'clasificación pública coincide');
  eq(publicView.participants[0].score, 200, 'score público');
  eq(publicView.viewer, null, 'viewer nulo sin token');
});

// ---------------------------------------------------------------------------
await test('Retos: cierre por el anfitrión, permisos y bloqueo de envíos', async () => {
  const created = await createChallenge('circuito-neon', 'HostCierre');
  const guest = await joinChallenge(created.code, 'GuestCierre', 'panda');
  const outsider = await createChallenge('memoria-galactica', 'OutsiderCierre');
  expectOk(
    await api('POST', `/challenges/${created.code}/scores`, {
      token: guest.token!,
      body: { score: 77, details: { Orbes: 2 } },
    }),
    'marca antes de cerrar',
  );

  expectError(
    await api('POST', `/challenges/${created.code}/close`, { token: guest.token! }),
    403,
    'FORBIDDEN',
    'una invitada no cierra el reto',
  );
  expectError(
    await api('POST', `/challenges/${created.code}/close`, { token: outsider.token }),
    403,
    'NOT_IN_CHALLENGE',
    'un externo no cierra el reto',
  );

  const closed = expectOk(
    await api('POST', `/challenges/${created.code}/close`, { token: created.token }),
    'cerrar reto',
  );
  eq(closed.closed, true, 'respuesta de cierre');
  const snapshot = expectOk(await api('GET', `/challenges/${created.code}`, { token: created.token }), 'reto cerrado');
  eq(snapshot.challenge.status, 'closed', 'estado cerrado');
  eq(snapshot.viewer.is_host, true, 'el anfitrión sigue viendo el reto');
  eq(snapshot.participants.find((p: any) => p.nickname === 'GuestCierre').score, 77, 'marca conservada al cerrar');

  expectError(
    await api('POST', `/challenges/${created.code}/join`, { body: { nickname: 'Tarde', avatar: 'gato' } }),
    410,
    'CHALLENGE_CLOSED',
    'no se unen participantes a reto cerrado',
  );
  expectError(
    await api('POST', `/challenges/${created.code}/scores`, { token: created.token, body: { score: 999 } }),
    410,
    'CHALLENGE_CLOSED',
    'no se envían marcas a reto cerrado',
  );
  const again = expectOk(
    await api('POST', `/challenges/${created.code}/close`, { token: created.token }),
    'cerrar reto otra vez',
  );
  eq(again.closed, true, 'cierre idempotente para el anfitrión');
  const publicView = expectOk(await api('GET', `/challenges/${created.code}`), 'reto cerrado público');
  eq(publicView.challenge.status, 'closed', 'estado cerrado visible sin token');
  eq(publicView.participants.length, 2, 'participantes visibles al cerrar');
});

// ---------------------------------------------------------------------------
await test('Retos: límite de 8 participantes', async () => {
  const created = await createChallenge('memoria-galactica', 'HostOcho');
  for (let i = 1; i <= 7; i++) {
    const joined = await joinChallenge(created.code, `Jugador${i}`, i % 2 === 0 ? 'panda' : 'gato');
    eq(joined.snapshot.challenge.players_count, i + 1, `participantes tras jugador ${i}`);
  }
  expectError(
    await api('POST', `/challenges/${created.code}/join`, { body: { nickname: 'Jugador8', avatar: 'zorro' } }),
    409,
    'CHALLENGE_FULL',
    'noveno participante rechazado',
  );
  const snapshot = expectOk(await api('GET', `/challenges/${created.code}`), 'reto lleno');
  eq(snapshot.challenge.players_count, 8, 'ocho participantes');
  eq(snapshot.participants.length, 8, 'ocho filas');
});

console.log(`\nResultado: ${passed} pruebas aprobadas, ${failed} fallidas.`);
if (failures.length > 0) {
  console.error('\nFallos:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

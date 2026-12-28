import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright-core';

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gamehub-shots');
mkdirSync(SHOTS, { recursive: true });
const CHROME_PATH = process.env.CHROME_PATH;

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ASSERT: ${message}`);
}

const browser = await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH, headless: true } : { channel: 'chrome', headless: true });
const allErrors: string[] = [];

async function newPage(label: string, mobile = false): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 900 } },
  );
  const page = await ctx.newPage();
  page.on('pageerror', (err) => allErrors.push(`[${label}] pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      allErrors.push(`[${label}] console: ${msg.text()}`);
    }
  });
  return { ctx, page };
}

async function createViaUi(page: Page, gameName: string, nickname: string, avatar: string): Promise<string> {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Jugar ${gameName}`, exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Tu apodo').fill(nickname);
  await page.getByRole('radio', { name: avatar }).click();
  await page.getByRole('button', { name: /Crear sala y jugar/ }).click();
  await page.waitForURL(/\/sala\/[A-Z0-9]{6}$/);
  const code = page.url().split('/').pop()!;
  await page.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
  return code;
}

async function joinViaUi(page: Page, code: string, nickname: string, avatar: string): Promise<void> {
  await page.goto(`${BASE}/unirse/${code}`, { waitUntil: 'networkidle' });
  await page.getByLabel('Tu apodo').fill(nickname);
  await page.getByRole('radio', { name: avatar }).click();
  await page.getByRole('button', { name: /Entrar a la sala/ }).click();
  await page.waitForURL(new RegExp(`/sala/${code}$`));
  await page.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
}

async function tokenOf(page: Page): Promise<string> {
  const token = await page.evaluate(() => localStorage.getItem('gamehub.guest_token'));
  check(token, 'token de invitado en localStorage');
  return token!;
}

async function fetchState(code: string, token: string): Promise<any> {
  const res = await fetch(`${BASE}/api/rooms/${code}/state`, { headers: { 'X-Guest-Token': token }, cache: 'no-store' });
  const payload = await res.json();
  if (!payload.ok) throw new Error(`estado ${code}: ${JSON.stringify(payload.error)}`);
  return payload.data;
}

async function waitForState(code: string, token: string, predicate: (snap: any) => boolean, label: string, timeout = 8000): Promise<any> {
  const start = Date.now();
  let last: any = null;
  while (Date.now() - start < timeout) {
    last = await fetchState(code, token);
    if (predicate(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timeout esperando estado: ${label}`);
}

async function closeRoomFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Opciones/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

// ---------------------------------------------------------------------------
// Damas
// ---------------------------------------------------------------------------
{
  console.log('\n== Damas ==');
  const host = (await newPage('damas-host')).page;
  const guest = (await newPage('damas-guest', true)).page;
  const code = await createViaUi(host, 'Damas', 'DamaHost', 'Zorro');
  await joinViaUi(guest, code, 'DamaGuest', 'Panda');
  await host.getByText('DamaGuest', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('grid', { name: 'Tablero de damas' }).waitFor();
  await guest.getByRole('grid', { name: 'Tablero de damas' }).waitFor();
  const hostToken = await tokenOf(host);
  const guestToken = await tokenOf(guest);
  let snap = await fetchState(code, hostToken);
  check(snap.session.state.board.filter((c: any) => c && c.p === snap.viewer.player_id).length === 12, '12 fichas iniciales del anfitrión');
  await host.screenshot({ path: `${SHOTS}/damas-host.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/damas-guest-mobile.png`, fullPage: true });

  const cell = (page: Page, name: RegExp | string) => page.getByRole('gridcell', { name });
  await cell(host, 'Fila 6, columna 1: ficha de DamaHost').click();
  await cell(host, 'Fila 5, columna 2: casilla libre').click();
  await cell(guest, 'Fila 5, columna 2: ficha de DamaHost').waitFor({ timeout: 7000 });
  await cell(guest, 'Fila 3, columna 4: ficha de DamaGuest').click();
  await cell(guest, 'Fila 4, columna 3: casilla libre').click();
  await cell(host, 'Fila 4, columna 3: ficha de DamaGuest').waitFor({ timeout: 7000 });
  await cell(host, 'Fila 5, columna 2: ficha de DamaHost').click();
  await cell(host, 'Fila 3, columna 4: casilla libre').click();
  await cell(guest, 'Fila 3, columna 4: ficha de DamaHost').waitFor({ timeout: 7000 });
  await cell(guest, 'Fila 4, columna 3: casilla libre').waitFor({ timeout: 5000 });
  await cell(guest, 'Fila 2, columna 3: ficha de DamaGuest').click();
  await cell(guest, 'Fila 4, columna 5: casilla libre').click();
  await cell(host, 'Fila 4, columna 5: ficha de DamaGuest').waitFor({ timeout: 7000 });
  snap = await fetchState(code, hostToken);
  const guestIdAfter = snap.session.state.player_ids.find((id: number) => id !== snap.viewer.player_id);
  check(snap.session.state.board[28] && snap.session.state.board[28].p === guestIdAfter, 'ficha del invitado en 28');
  check(snap.session.state.board[19] === null, 'ficha del anfitrión comida en 19');
  await host.screenshot({ path: `${SHOTS}/damas-host-capture.png`, fullPage: true });

  // El invitado sale: el anfitrión gana por abandono.
  await guest.getByRole('button', { name: 'Salir', exact: true }).click();
  await guest.getByRole('dialog').filter({ hasText: '¿Salir de la sala?' }).getByRole('button', { name: 'Salir de la sala' }).click();
  await guest.waitForURL(`${BASE}/`, { timeout: 8000 });
  await host.locator('#results-title').waitFor({ timeout: 8000 });
  const title = (await host.locator('#results-title').textContent()) ?? '';
  check(title.includes('Ganaste'), `título de resultados de damas: ${title}`);
  await host.locator('[aria-labelledby="results-title"]').getByRole('button', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 8000 });
  await host.context().close();
  await guest.context().close();
  console.log('   OK');
}

// ---------------------------------------------------------------------------
// Adivina quién
// ---------------------------------------------------------------------------
{
  console.log('\n== Adivina quién ==');
  const host = (await newPage('who-host')).page;
  const guest = (await newPage('who-guest', true)).page;
  const code = await createViaUi(host, 'Adivina quién', 'WhoHost', 'Zorro');
  await joinViaUi(guest, code, 'WhoGuest', 'Panda');
  await host.getByText('WhoGuest', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('heading', { name: 'Personajes' }).waitFor();
  await host.getByRole('heading', { name: 'Chat de preguntas' }).waitFor();
  await guest.getByRole('heading', { name: 'Personajes' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/adivina-host.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/adivina-guest-mobile.png`, fullPage: true });

  const hostToken = await tokenOf(host);
  const guestToken = await tokenOf(guest);
  const hostSnap = await fetchState(code, hostToken);
  const guestSnap = await fetchState(code, guestToken);
  const hostState = hostSnap.session.state;
  const guestState = guestSnap.session.state;
  const hostSecretId = hostState.your_secret_id;
  const guestSecretId = guestState.your_secret_id;
  check(hostSecretId !== guestSecretId, 'secretos distintos');
  check(guestState.opponent_secret_id === null, 'secreto rival oculto');
  check(hostState.questions.length >= 30, 'banco ampliado de ideas');
  check(hostState.pending_question === null, 'sin pregunta pendiente al iniciar');
  const chars: any[] = hostState.characters;
  const target = chars.find((c) => c.id === guestSecretId);
  const hostChar = chars.find((c) => c.id === hostSecretId);
  const wrong = chars.find((c) => c.id !== guestSecretId && c.id !== hostSecretId);
  check(target && hostChar && wrong, 'personajes de prueba disponibles');

  // Tachar y destachar una tarjeta (descarte manual)
  await host.getByRole('button', { name: new RegExp(`^Tachar a ${wrong.name}\\.`) }).click();
  await host.getByRole('button', { name: new RegExp(`^Quitar tachado de ${wrong.name}\\.`) }).waitFor({ timeout: 5000 });
  check((await guest.getByRole('button', { name: new RegExp(`^Tachar a ${wrong.name}\\.`) }).count()) === 1, 'el invitado no ve los descartes ajenos');
  await host.getByRole('button', { name: new RegExp(`^Quitar tachado de ${wrong.name}\\.`) }).click();
  await host.getByRole('button', { name: new RegExp(`^Tachar a ${wrong.name}\\.`) }).waitFor({ timeout: 5000 });

  // Acusación incorrecta: pierde el turno
  await host.getByRole('button', { name: `Acusar a ${wrong.name}` }).click();
  const guessDialog = host.getByRole('dialog').filter({ hasText: `¿Acusar a ${wrong.name}?` });
  await guessDialog.waitFor();
  await guessDialog.getByRole('button', { name: 'Sí, acusar' }).click();
  await guessDialog.waitFor({ state: 'hidden' });
  await guest.getByLabel('Tu pregunta de Sí o No').waitFor({ timeout: 8000 });
  await host.getByText(/acusó a .* · Fallo/).waitFor({ timeout: 5000 });

  // Turno del invitado (móvil): escribe una pregunta y el anfitrión responde manualmente.
  await guest.getByLabel('Tu pregunta de Sí o No').fill('¿Tiene el pelo rojo?');
  await guest.getByRole('button', { name: 'Enviar pregunta' }).click();
  await host.getByRole('button', { name: 'Responder Sí' }).waitFor({ timeout: 8000 });
  const expectedHostAnswer = hostChar.hair === 'rojo';
  await host.getByRole('button', { name: expectedHostAnswer ? 'Responder Sí' : 'Responder No' }).click();
  await guest.getByText('respondió WhoHost').waitFor({ timeout: 8000 });
  await guest.getByText('¿Tiene el pelo rojo?').waitFor();
  await guest.screenshot({ path: `${SHOTS}/adivina-guest-mobile-chat.png`, fullPage: true });
  await guest.getByRole('button', { name: 'Pasar turno' }).click();

  // Turno del anfitrión: pregunta por el personaje del invitado y el invitado responde Sí o No.
  await host.getByLabel('Tu pregunta de Sí o No').waitFor({ timeout: 8000 });
  await host.getByLabel('Tu pregunta de Sí o No').fill('¿Tiene la piel verde?');
  await host.getByRole('button', { name: 'Enviar pregunta' }).click();
  await guest.getByRole('button', { name: 'Responder Sí' }).waitFor({ timeout: 8000 });
  const expectedGuestAnswer = target.skin === 'verde';
  await guest.getByRole('button', { name: expectedGuestAnswer ? 'Responder Sí' : 'Responder No' }).click();
  await host.getByText('respondió WhoGuest').waitFor({ timeout: 8000 });
  await host.getByText('¿Tiene la piel verde?').waitFor();
  await host.screenshot({ path: `${SHOTS}/adivina-host-question.png`, fullPage: true });
  await host.getByRole('button', { name: 'Pasar turno' }).click();
  await guest.getByRole('button', { name: 'Pasar turno' }).waitFor({ timeout: 8000 });

  // El invitado pasa y el anfitrión vuelve a tener el turno para acusar correctamente.
  await guest.getByRole('button', { name: 'Pasar turno' }).click();
  await host.getByRole('button', { name: `Acusar a ${target.name}` }).waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: `Acusar a ${target.name}` }).click();
  const finalDialog = host.getByRole('dialog').filter({ hasText: `¿Acusar a ${target.name}?` });
  await finalDialog.waitFor();
  await host.screenshot({ path: `${SHOTS}/adivina-host-confirm.png` });
  await finalDialog.getByRole('button', { name: 'Sí, acusar' }).click();
  await host.locator('#results-title').waitFor({ timeout: 8000 });
  await guest.locator('#results-title').waitFor({ timeout: 8000 });
  const hostTitle = (await host.locator('#results-title').textContent()) ?? '';
  const guestTitle = (await guest.locator('#results-title').textContent()) ?? '';
  check(hostTitle.includes('Ganaste'), `título del anfitrión: ${hostTitle}`);
  check(guestTitle.includes('WhoHost') && guestTitle.includes('gana'), `título del invitado: ${guestTitle}`);
  await host.getByText('Los personajes de la partida').waitFor({ timeout: 5000 });
  await host.locator('[aria-labelledby="results-title"]').getByRole('button', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 8000 });
  await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await guest.context().close();
  console.log('   OK');
}

// ---------------------------------------------------------------------------
// Dibuja y adivina
// ---------------------------------------------------------------------------
{
  console.log('\n== Dibuja y adivina ==');
  const host = (await newPage('draw-host')).page;
  const guest = (await newPage('draw-guest', true)).page;
  const code = await createViaUi(host, 'Dibuja y adivina', 'DrawHost', 'Zorro');
  await joinViaUi(guest, code, 'DrawGuest', 'Panda');
  await host.getByText('DrawGuest', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('heading', { name: 'Elige una palabra para dibujar' }).waitFor();
  await guest.getByRole('heading', { name: 'DrawHost está eligiendo una palabra…' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/dibuja-host-choosing.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/dibuja-guest-mobile-choosing.png`, fullPage: true });

  const hostToken = await tokenOf(host);
  const guestToken = await tokenOf(guest);
  let snap = await fetchState(code, hostToken);
  const chosenWord: string = snap.session.state.word_options[0];
  const chooseButton = host.getByRole('button', { name: new RegExp(`^${chosenWord} \\d+ letras$`, 'i') });
  await chooseButton.click();
  await host.getByText('Tu palabra secreta es').waitFor({ timeout: 7000 });
  await guest.getByText('¿Qué está dibujando DrawHost?').waitFor({ timeout: 8000 });
  const guestView = await fetchState(code, guestToken);
  check(guestView.session.state.word === null && !JSON.stringify(guestView.session.state).includes(`"word":"${chosenWord}"`), 'la palabra no se filtra al invitado');
  await host.screenshot({ path: `${SHOTS}/dibuja-host-drawing.png`, fullPage: true });
  await host.screenshot({ path: `${SHOTS}/dibuja-host-drawing-viewport.png` });
  await guest.screenshot({ path: `${SHOTS}/dibuja-guest-mobile-drawing.png`, fullPage: true });

  const canvas = host.locator('canvas[aria-label^="Lienzo de dibujo"]');
  await canvas.scrollIntoViewIfNeeded();
  await host.getByRole('button', { name: 'Color #FF6B5E' }).click();
  await host.getByRole('button', { name: 'Pincel Medio' }).click();
  const box = (await canvas.boundingBox())!;
  const drawZigzag = async () => {
    await host.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
    await host.mouse.down();
    await host.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.2, { steps: 8 });
    await host.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.5, { steps: 8 });
    await host.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.35, { steps: 8 });
    await host.mouse.up();
  };
  await drawZigzag();
  snap = await waitForState(code, hostToken, (s) => s.session.state.strokes.length === 1, 'primer trazo');
  check(snap.session.state.strokes[0].color === '#FF6B5E', 'color del trazo');
  check(snap.session.state.strokes[0].size === 16, 'grosor del trazo');
  check(snap.session.state.strokes[0].points.length > 2, 'puntos del trazo');
  await host.locator('canvas[aria-label^="Lienzo de dibujo"]').waitFor();
  await guest.waitForTimeout(1300);
  await guest.screenshot({ path: `${SHOTS}/dibuja-guest-mobile-stroke.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/dibuja-guest-mobile-stroke-viewport.png` });

  await host.getByRole('button', { name: 'Deshacer' }).click();
  await waitForState(code, hostToken, (s) => s.session.state.strokes.length === 0, 'deshacer');
  await drawZigzag();
  await waitForState(code, hostToken, (s) => s.session.state.strokes.length === 1, 'segundo trazo');

  // Intento fallido del invitado
  const guessInput = guest.getByLabel('Tu respuesta');
  await guessInput.fill('zzzz');
  await guest.getByRole('button', { name: 'Adivinar' }).click();
  await guest.getByText('No es esa palabra. ¡Sigue intentando!').waitFor({ timeout: 6000 });

  // Acierto del invitado
  await guessInput.fill(chosenWord);
  await guest.getByRole('button', { name: 'Adivinar' }).click();
  await host.getByRole('heading', { name: '¡DrawGuest lo adivinó!' }).waitFor({ timeout: 8000 });
  await guest.getByRole('heading', { name: '¡DrawGuest lo adivinó!' }).waitFor({ timeout: 8000 });
  await guest.getByText(chosenWord, { exact: true }).first().waitFor({ timeout: 5000 });
  const afterCorrect = await fetchState(code, hostToken);
  check(afterCorrect.session.state.scores[afterCorrect.viewer.player_id] === 50, 'el dibujante suma 50');
  await host.screenshot({ path: `${SHOTS}/dibuja-host-reveal.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/dibuja-guest-mobile-reveal.png`, fullPage: true });

  // Ronda 2: la invitada es la nueva dibujante
  await guest.getByRole('heading', { name: 'Elige una palabra para dibujar' }).waitFor({ timeout: 11000 });
  await host.getByText('DrawGuest está eligiendo una palabra…').waitFor({ timeout: 8000 });
  await closeRoomFromMenu(host);
  await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await guest.context().close();
  console.log('   OK');
}

// ---------------------------------------------------------------------------
// Palabras encadenadas
// ---------------------------------------------------------------------------
{
  console.log('\n== Palabras encadenadas ==');
  const host = (await newPage('words-host')).page;
  const guest = (await newPage('words-guest', true)).page;
  const code = await createViaUi(host, 'Palabras encadenadas', 'WordHost', 'Zorro');
  await joinViaUi(guest, code, 'WordGuest', 'Panda');
  await host.getByText('WordGuest', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('heading', { name: 'Empieza la cadena con cualquier palabra' }).waitFor();
  await guest.getByRole('heading', { name: 'WordHost está pensando una palabra…' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/palabras-host-inicio.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/palabras-guest-mobile-inicio.png`, fullPage: true });

  const hostToken = await tokenOf(host);

  // Palabra inválida
  const wordInput = host.getByLabel('Escribe tu palabra');
  await wordInput.fill('zzzz');
  await host.getByRole('button', { name: 'Enviar', exact: true }).click();
  await host.getByText(/Esa palabra no está en el diccionario/).waitFor({ timeout: 6000 });

  // Palabra válida del anfitrión
  await wordInput.fill('agua');
  await host.getByRole('button', { name: 'Enviar', exact: true }).click();
  const guestHeading = guest.getByRole('heading', { name: 'Escribe una palabra que empiece con «A»' });
  await guestHeading.waitFor({ timeout: 8000 });
  await host.getByText('WordGuest está pensando una palabra…').waitFor({ timeout: 7000 });
  await guest.screenshot({ path: `${SHOTS}/palabras-guest-mobile-turno.png`, fullPage: true });

  // Palabra válida del invitado (con acento)
  const guestInput = guest.getByLabel('Escribe tu palabra');
  await guestInput.fill('avión');
  await guest.getByRole('button', { name: 'Enviar', exact: true }).click();
  await host.getByRole('heading', { name: 'Escribe una palabra que empiece con «N»' }).waitFor({ timeout: 8000 });
  await host.getByRole('heading', { name: 'Ideas con «N»' }).waitFor({ timeout: 5000 });

  // El anfitrión toca una sugerencia
  const ideas = host.locator('section[aria-labelledby="ideas-title"] button');
  const suggested = (await ideas.first().textContent())?.trim() ?? '';
  check(suggested.length >= 3, 'sugerencia disponible');
  await ideas.first().click();
  const lastLetter = suggested
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n')
    .slice(-1)
    .toUpperCase();
  await guest.getByRole('heading', { name: `Escribe una palabra que empiece con «${lastLetter}»` }).waitFor({ timeout: 8000 });
  const snap = await waitForState(code, hostToken, (s) => s.session.state.chain.length === 3, 'cadena de 3 palabras');
  check(snap.session.state.chain[0].word === 'agua', 'primera palabra de la cadena');
  check(snap.session.state.chain[1].word === 'avión', 'segunda palabra de la cadena');
  check(snap.session.state.chain[2].word === suggested, 'tercera palabra de la cadena');
  const guestId = snap.players.find((p: any) => !p.is_host).id;
  check(snap.session.state.scores[snap.viewer.player_id] === 8 + suggested.length * 2, 'puntos del anfitrión');
  check(snap.session.state.scores[guestId] === 10, 'puntos del invitado');
  await host.screenshot({ path: `${SHOTS}/palabras-host-cadena.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/palabras-guest-mobile-cadena.png`, fullPage: true });

  await closeRoomFromMenu(host);
  await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await guest.context().close();
  console.log('   OK');
}

await browser.close();
console.log('\nErrores no esperados:', allErrors.length ? allErrors : 'ninguno');
if (allErrors.length) process.exit(1);

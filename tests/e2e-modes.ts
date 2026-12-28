import { randomUUID } from 'node:crypto';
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

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

async function apiCall(method: string, path: string, token: string, body?: unknown): Promise<any> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Guest-Token': token };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const payload = await res.json();
  if (!res.ok || !payload.ok) {
    throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(payload.error)}`);
  }
  return payload.data;
}

async function fetchState(code: string, token: string): Promise<any> {
  return apiCall('GET', `/rooms/${code}/state`, token);
}

async function waitForApi(code: string, token: string, predicate: (snap: any) => boolean, label: string, timeout = 10000): Promise<any> {
  const start = Date.now();
  let last: any = null;
  while (Date.now() - start < timeout) {
    last = await fetchState(code, token);
    if (predicate(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timeout esperando estado: ${label}`);
}

async function sendAction(code: string, token: string, type: string, payload: Record<string, unknown>): Promise<any> {
  return apiCall('POST', `/rooms/${code}/game/action`, token, {
    client_move_id: `m_${randomUUID().replace(/-/g, '')}`,
    type,
    payload,
  });
}

async function closeFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Opciones/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

async function closeFromResults(page: Page): Promise<void> {
  await page.locator('[aria-labelledby="results-title"]').getByRole('button', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

async function waitLetterEnabled(page: Page, letter: string): Promise<void> {
  await page.waitForFunction(
    (label) => {
      const btn = document.querySelector(`button[aria-label="Letra ${label}"]`);
      return btn instanceof HTMLButtonElement && !btn.disabled;
    },
    letter,
    { timeout: 10000 },
  );
}

async function drawOnCanvas(page: Page, selector: string): Promise<void> {
  const canvas = page.locator(selector);
  await canvas.waitFor({ timeout: 8000 });
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.2, { steps: 8 });
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, { steps: 8 });
  await page.mouse.up();
}

try {
  // -------------------------------------------------------------------------
  console.log('\n== Ahorcado por equipos ==');
  {
    const host = (await newPage('hang-host')).page;
    const guest = (await newPage('hang-guest', true)).page;
    const code = await createViaUi(host, 'Ahorcado', 'HangHost', 'Zorro');
    const hostToken = await tokenOf(host);
    check((await host.getByRole('heading', { name: 'Modo de juego' }).count()) === 1, 'Lobby debe mostrar Modo de juego');
    await host.getByRole('button', { name: /^Por equipos/ }).click();
    await waitForApi(code, hostToken, (s) => s.mode.type === 'teams', 'modo equipos');
    await host.getByText('Equipo Coral', { exact: true }).waitFor({ timeout: 6000 });
    await host.getByText('Equipo Azul', { exact: true }).waitFor({ timeout: 6000 });
    await host.screenshot({ path: `${SHOTS}/modes-lobby-teams.png`, fullPage: true });

    await joinViaUi(guest, code, 'HangGuest', 'Panda');
    await host.getByText('HangGuest', { exact: true }).first().waitFor({ timeout: 8000 });
    const guestToken = await tokenOf(guest);
    const snapLobby = await waitForApi(
      code,
      hostToken,
      (s) => s.mode.teams.reduce((acc: number, t: any) => acc + t.player_ids.length, 0) === 2,
      'equipos asignados',
    );
    check(snapLobby.mode.teams[0].player_ids.includes(snapLobby.viewer.player_id), 'anfitrión en equipo coral');
    check(snapLobby.mode.teams[1].player_ids.length === 1, 'invitado en equipo azul');

    await host.getByRole('button', { name: /Empezar por equipos/ }).click();
    await host.getByText('Equipo Coral', { exact: true }).waitFor({ timeout: 8000 });
    await host.getByText('Equipo Azul', { exact: true }).waitFor({ timeout: 8000 });
    await host.screenshot({ path: `${SHOTS}/ahorcado-teams-host.png`, fullPage: true });
    await guest.screenshot({ path: `${SHOTS}/ahorcado-teams-guest.png`, fullPage: true });

    // Cinco letras que no existen en el banco de Ahorcado; después se completa con letras no probadas.
    const safeWrong = ['X', 'W', 'K', 'Y', 'Q'];
    const waitLetterProcessed = async (letter: string): Promise<void> => {
      await waitForApi(
        code,
        hostToken,
        (s) =>
          s.room.status === 'finished' ||
          ((s.session?.state?.guessed_letters ?? []) as string[]).includes(letter.toLowerCase()),
        `letra ${letter} procesada`,
      );
    };
    for (let i = 0; i < safeWrong.length; i++) {
      const page = i % 2 === 0 ? host : guest;
      await waitLetterEnabled(page, safeWrong[i]);
      await page.getByRole('button', { name: `Letra ${safeWrong[i]}`, exact: true }).click();
      await waitLetterProcessed(safeWrong[i]);
    }
    const alphabet = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');
    const hostState0 = await fetchState(code, hostToken);
    const hostId = hostState0.viewer.player_id;
    let guard = 0;
    while (guard < 30) {
      guard++;
      const st = await fetchState(code, hostToken);
      if (st.room.status === 'finished') break;
      const used = new Set((st.session.state.guessed_letters as string[]).map((letter) => letter.toUpperCase()));
      const nextLetter = alphabet.find((letter) => !used.has(letter));
      check(nextLetter, 'debe quedar una letra disponible en Ahorcado');
      const page = st.session.state.turn_player_id === hostId ? host : guest;
      await waitLetterEnabled(page, nextLetter!);
      await page.getByRole('button', { name: `Letra ${nextLetter}`, exact: true }).click();
      await waitLetterProcessed(nextLetter!);
    }
    await host.locator('#results-title').waitFor({ timeout: 10000 });
    await guest.locator('#results-title').waitFor({ timeout: 10000 });
    const title = (await host.locator('#results-title').textContent()) ?? '';
    check(
      title.includes('Equipo') || title.includes('Empate'),
      `resultado por equipos inesperado: ${title}`,
    );
    check(guestToken.length === 64, 'token de invitado disponible');
    check((await host.getByRole('button', { name: 'Jugar revancha' }).count()) === 1, 'revancha disponible en equipos');
    await host.screenshot({ path: `${SHOTS}/ahorcado-teams-results.png` });
    await closeFromResults(host);
    await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    await host.context().close();
    await guest.context().close();
    console.log('   OK');
  }

  // -------------------------------------------------------------------------
  console.log('\n== Charadas ==');
  {
    const host = (await newPage('char-host')).page;
    const guest = (await newPage('char-guest', true)).page;
    const code = await createViaUi(host, 'Charadas', 'CharHost', 'Zorro');
    const hostToken = await tokenOf(host);
    await joinViaUi(guest, code, 'CharGuest', 'Panda');
    await host.getByText('CharGuest', { exact: true }).first().waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('heading', { name: 'Elige una charada para actuar' }).waitFor({ timeout: 8000 });
    await guest.getByRole('heading', { name: 'CharHost está eligiendo una charada…' }).waitFor({ timeout: 8000 });
    await host.screenshot({ path: `${SHOTS}/charadas-host-choosing.png`, fullPage: true });
    await guest.screenshot({ path: `${SHOTS}/charadas-guest-choosing.png`, fullPage: true });
    const snap = await fetchState(code, hostToken);
    const chosenWord: string = snap.session.state.word_options[1].word;
    await host.locator('button').filter({ hasText: chosenWord }).first().click();
    await host.getByText('Tu charada secreta es').waitFor({ timeout: 8000 });
    await guest.getByRole('heading', { name: '¿Qué está actuando CharHost?' }).waitFor({ timeout: 8000 });
    await guest.screenshot({ path: `${SHOTS}/charadas-guest-acting.png`, fullPage: true });
    const input = guest.getByLabel('Tu respuesta');
    await input.fill('zzzz');
    await guest.getByRole('button', { name: 'Adivinar' }).click();
    await guest.getByText('No es esa palabra. ¡Sigue intentando!').waitFor({ timeout: 6000 });
    await input.fill(chosenWord);
    await guest.getByRole('button', { name: 'Adivinar' }).click();
    await host.getByRole('heading', { name: '¡CharGuest lo adivinó!' }).waitFor({ timeout: 8000 });
    await guest.getByRole('heading', { name: '¡CharGuest lo adivinó!' }).waitFor({ timeout: 8000 });
    await host.screenshot({ path: `${SHOTS}/charadas-host-reveal.png`, fullPage: true });
    await closeFromMenu(host);
    await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    await host.context().close();
    await guest.context().close();
    console.log('   OK');
  }

  // -------------------------------------------------------------------------
  console.log('\n== Teléfono descompuesto ==');
  {
    const host = (await newPage('tel-host')).page;
    const g1 = (await newPage('tel-g1')).page;
    const g2 = (await newPage('tel-g2', true)).page;
    const code = await createViaUi(host, 'Teléfono descompuesto', 'TelHost', 'Zorro');
    await joinViaUi(g1, code, 'TelGuest1', 'Panda');
    await joinViaUi(g2, code, 'TelGuest2', 'Rana');
    await host.getByText('TelGuest2', { exact: true }).first().waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('heading', { name: 'Empieza la cadena' }).waitFor({ timeout: 8000 });
    await host.getByLabel('Tu frase inicial').fill('Un gato bailando');
    await host.getByRole('button', { name: 'Enviar', exact: true }).click();

    await g1.getByText('Frase que debes dibujar').waitFor({ timeout: 8000 });
    await g1.getByText('«Un gato bailando»').waitFor({ timeout: 5000 });
    await g1.screenshot({ path: `${SHOTS}/telefono-g1-drawing.png`, fullPage: true });
    await drawOnCanvas(g1, 'canvas[aria-label="Lienzo para dibujar el teléfono descompuesto"]');
    await g1.getByRole('button', { name: 'Enviar dibujo' }).waitFor();
    await g1.waitForFunction(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('Enviar dibujo'));
      return btn instanceof HTMLButtonElement && !btn.disabled;
    });
    await g1.getByRole('button', { name: 'Enviar dibujo' }).click();

    await g2.getByText('Dibujo anterior · ¿qué crees que es?').waitFor({ timeout: 8000 });
    await g2.getByLabel('Escribe lo que crees que se dibujó').fill('Un gato en el techo');
    await g2.getByRole('button', { name: 'Enviar', exact: true }).click();

    await host.getByText('Frase que debes dibujar').waitFor({ timeout: 8000 });
    await host.getByText('«Un gato en el techo»').waitFor({ timeout: 5000 });
    await host.screenshot({ path: `${SHOTS}/telefono-host-drawing.png`, fullPage: true });
    await drawOnCanvas(host, 'canvas[aria-label="Lienzo para dibujar el teléfono descompuesto"]');
    await host.waitForFunction(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => b.textContent?.includes('Enviar dibujo'));
      return btn instanceof HTMLButtonElement && !btn.disabled;
    });
    await host.getByRole('button', { name: 'Enviar dibujo' }).click();

    await g1.getByLabel('Escribe lo que crees que se dibujó').fill('Un animal azul');
    await g1.getByRole('button', { name: 'Enviar', exact: true }).click();

    await host.getByRole('heading', { name: /Así se transformó el mensaje/ }).waitFor({ timeout: 10000 });
    await g1.getByRole('heading', { name: /Así se transformó el mensaje/ }).waitFor({ timeout: 8000 });
    await g2.getByRole('heading', { name: /Así se transformó el mensaje/ }).waitFor({ timeout: 8000 });
    const entries = await host.locator('ol > li').count();
    check(entries === 5, `la cadena debe mostrar 5 entradas (mostró ${entries})`);
    check((await host.locator('#results-title').count()) === 0, 'el teléfono no usa el overlay estándar de resultados');
    check((await host.getByRole('button', { name: 'Jugar revancha' }).count()) === 1, 'anfitrión tiene revancha inline');
    check((await host.getByRole('button', { name: 'Volver a la sala' }).count()) === 1, 'anfitrión tiene volver a la sala inline');
    check((await g1.getByRole('button', { name: 'Salir de la sala' }).count()) === 1, 'invitado ve salida inline');
    await host.screenshot({ path: `${SHOTS}/telefono-chain-host.png`, fullPage: true });
    await g2.screenshot({ path: `${SHOTS}/telefono-chain-guest-mobile.png`, fullPage: true });
    await closeFromMenu(host);
    await g1.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    await host.context().close();
    await g1.context().close();
    await g2.context().close();
    console.log('   OK');
  }

  // -------------------------------------------------------------------------
  console.log('\n== ¿Quién soy? ==');
  {
    const host = (await newPage('whoami-host')).page;
    const guest = (await newPage('whoami-guest', true)).page;
    const code = await createViaUi(host, '¿Quién soy?', 'WhoHost', 'Zorro');
    const hostToken = await tokenOf(host);
    await host.getByRole('heading', { name: 'Categoría de ¿Quién soy?' }).waitFor({ timeout: 6000 });
    await host.getByRole('button', { name: /^Trabajos/ }).click();
    await waitForApi(code, hostToken, (s) => s.settings.category === 'trabajos', 'categoría trabajos');

    await joinViaUi(guest, code, 'WhoGuest', 'Panda');
    const guestToken = await tokenOf(guest);
    await host.getByText('WhoGuest', { exact: true }).first().waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('heading', { name: 'Tu personaje secreto' }).waitFor({ timeout: 8000 });
    await host.getByText('No puedes verlo').waitFor({ timeout: 5000 });
    await host.getByRole('heading', { name: 'Chat de Sí o No' }).waitFor({ timeout: 5000 });
    await host.getByRole('heading', { name: 'Tus candidatos' }).waitFor({ timeout: 5000 });
    await host.screenshot({ path: `${SHOTS}/whoami-host-start.png`, fullPage: true });
    await guest.screenshot({ path: `${SHOTS}/whoami-guest-start.png`, fullPage: true });

    const initial = await fetchState(code, hostToken);
    check(initial.session.state.questions.length >= 30, 'más de 30 ideas de pregunta de trabajos');
    check(Array.isArray(initial.session.state.eliminated) && initial.session.state.eliminated.length === 0, 'sin descartes iniciales');
    check(!('candidates' in initial.session.state), 'sin filtro automático de candidatos');

    // El anfitrión pregunta desde el chat; el invitado responde manualmente con Sí o No.
    const guestView = await fetchState(code, guestToken);
    const hostId = initial.viewer.player_id;
    const hostSecretId = guestView.session.state.others_secrets[String(hostId)];
    const hostSecretChar = guestView.session.state.characters.find((c: any) => c.id === hostSecretId);
    check(hostSecretChar, 'el invitado ve el personaje secreto del anfitrión');
    const hospitalAnswer = hostSecretChar.attrs?.lugar === 'hospital';
    const askInput = host.getByLabel('Pregunta de Sí o No sobre tu personaje');
    await askInput.fill('¿Trabajo en un hospital?');
    await host.getByRole('button', { name: 'Preguntar', exact: true }).click();
    await host.getByText(/está esperando respuesta/).waitFor({ timeout: 7000 });
    await guest.getByText('Respuesta sobre WhoHost:').waitFor({ timeout: 8000 });
    await guest.getByRole('button', { name: `Responder ${hospitalAnswer ? 'Sí' : 'No'} a WhoHost` }).click();
    await host.getByText('respondió WhoGuest').waitFor({ timeout: 8000 });
    check(await host.getByText('¿Trabajo en un hospital?').count() > 0, 'la pregunta y respuesta quedan en el chat');

    // La invitada pregunta en móvil y el anfitrión responde con la ropa de su personaje visible.
    const hostView2 = await fetchState(code, hostToken);
    const guestId = hostView2.session.state.player_ids.find((id: number) => id !== hostId);
    const guestSecretId = hostView2.session.state.others_secrets[String(guestId)];
    const guestSecretChar = hostView2.session.state.characters.find((c: any) => c.id === guestSecretId);
    check(guestSecretChar, 'el anfitrión ve el personaje secreto del invitado');
    const uniformAnswer = guestSecretChar.attrs?.ropa === 'uniforme';
    await guest.getByLabel('Pregunta de Sí o No sobre tu personaje').fill('¿Uso uniforme?');
    await guest.getByRole('button', { name: 'Preguntar', exact: true }).click();
    await host.getByText('Respuesta sobre WhoGuest:').waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: `Responder ${uniformAnswer ? 'Sí' : 'No'} a WhoGuest` }).click();
    await guest.getByText('respondió WhoHost').waitFor({ timeout: 8000 });
    await guest.screenshot({ path: `${SHOTS}/whoami-guest-mobile-chat.png`, fullPage: true });

    // Descarte manual privado de un candidato
    const firstCharacter = hostView2.session.state.characters[0];
    await host.getByRole('button', { name: `Descartar a ${firstCharacter.name}` }).click();
    await host.getByRole('button', { name: `Quitar descartado de ${firstCharacter.name}` }).waitFor({ timeout: 5000 });
    await host.getByText('23 de 24 posibles').waitFor();
    check((await guest.getByRole('button', { name: `Descartar a ${firstCharacter.name}` }).count()) === 1, 'el invitado no ve los descartes ajenos');

    // Acusación fallida: aparece el bloqueo de 6 segundos
    const wrongCharacter = hostView2.session.state.characters.find(
      (c: any) => c.id !== hostSecretId && c.id !== firstCharacter.id,
    );
    check(wrongCharacter, 'personaje incorrecto disponible');
    await host.getByRole('button', { name: `Acusar a ${wrongCharacter.name}` }).click();
    const accuseDialog = host.getByRole('dialog').filter({ hasText: `¿Acusar a ${wrongCharacter.name}?` });
    await accuseDialog.waitFor();
    await accuseDialog.getByRole('button', { name: 'Sí, acusar' }).click();
    await accuseDialog.waitFor({ state: 'hidden' });
    await host.getByText('No era ese personaje. Espera unos segundos antes de volver a acusar.').waitFor({ timeout: 8000 });
    const blocked = await waitForApi(code, hostToken, (s) => s.session.state.your_guess_blocked_until > 0, 'bloqueo tras fallar');
    check(blocked.session.state.your_solved === false, 'sin resolver tras fallar');
    check(blocked.session.state.chat.some((event: any) => event.type === 'guess' && event.correct === false), 'la acusación fallida queda en el chat');
    await host.screenshot({ path: `${SHOTS}/whoami-host-accused.png`, fullPage: true });

    await closeFromMenu(host);
    await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    await host.context().close();
    await guest.context().close();
    console.log('   OK');
  }

  // -------------------------------------------------------------------------
  console.log('\n== Torneo (4 jugadores) ==');
  {
    const host = (await newPage('tour-host')).page;
    const g1 = (await newPage('tour-g1')).page;
    const g2 = (await newPage('tour-g2', true)).page;
    const g3 = (await newPage('tour-g3')).page;
    const code = await createViaUi(host, 'Tres en raya', 'TourHost', 'Zorro');
    const hostToken = await tokenOf(host);
    await host.getByRole('button', { name: /^Torneo/ }).click();
    await waitForApi(code, hostToken, (s) => s.mode.type === 'tournament', 'modo torneo');
    await host.screenshot({ path: `${SHOTS}/modes-lobby-tournament.png`, fullPage: true });
    await joinViaUi(g1, code, 'TourGuest1', 'Panda');
    await joinViaUi(g2, code, 'TourGuest2', 'Rana');
    await joinViaUi(g3, code, 'TourGuest3', 'León');
    await host.getByText('TourGuest3', { exact: true }).first().waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: /Iniciar torneo/ }).click();
    await host.getByRole('heading', { name: 'Llave del torneo' }).waitFor({ timeout: 8000 });
    await g1.getByRole('heading', { name: 'Llave del torneo' }).waitFor({ timeout: 8000 });

    const pages = [host, g1, g2, g3];
    const tokens = new Map<number, string>();
    for (const page of pages) {
      const token = await tokenOf(page);
      const st = await fetchState(code, token);
      tokens.set(st.viewer.player_id, token);
    }
    let snap = await fetchState(code, hostToken);
    check(snap.mode.matches.length === 3, 'llave de 3 partidos');
    const firstPlayers: number[] = snap.session.state.player_ids;
    const spectatorPage = pages.find((_, index) => {
      return index > 0;
    });
    // Al menos una página debe mostrar el aviso de espectador.
    let spectatorSeen = false;
    for (const page of pages) {
      if ((await page.getByText('Estás mirando este partido de la llave.').count()) > 0) {
        spectatorSeen = true;
        break;
      }
    }
    if (!spectatorSeen) {
      // Dar tiempo al sondeo para mostrar el aviso.
      await host.waitForTimeout(1200);
      for (const page of pages) {
        if ((await page.getByText('Estás mirando este partido de la llave.').count()) > 0) {
          spectatorSeen = true;
          break;
        }
      }
    }
    check(spectatorSeen, 'los espectadores ven el aviso de la llave');
    check(firstPlayers.length === 2, 'solo 2 juegan la primera semifinal');
    if (spectatorPage) {
      await spectatorPage.screenshot({ path: `${SHOTS}/tournament-spectator.png`, fullPage: true });
    }

    for (let matchIndex = 0; matchIndex < 3; matchIndex++) {
      snap = await fetchState(code, hostToken);
      const st = snap.session.state;
      const [firstId, secondId] = st.player_ids;
      const firstToken = tokens.get(firstId)!;
      const secondToken = tokens.get(secondId)!;
      const moves: Array<[string, number]> = [
        [firstToken, 0],
        [secondToken, 3],
        [firstToken, 1],
        [secondToken, 4],
        [firstToken, 2],
      ];
      for (const [token, index] of moves) {
        await sendAction(code, token, 'move', { index });
      }
    }
    snap = await waitForApi(code, hostToken, (s) => s.room.status === 'finished', 'torneo finalizado');
    check(snap.mode.champion_player_id !== null, 'campeón definido');
    await host.locator('#results-title').waitFor({ timeout: 10000 });
    await g1.locator('#results-title').waitFor({ timeout: 10000 });
    const title = (await host.locator('#results-title').textContent()) ?? '';
    check(title.toLowerCase().includes('campeón') || title.toLowerCase().includes('campeona'), `título de torneo: ${title}`);
    check((await host.getByRole('button', { name: 'Jugar otro torneo' }).count()) === 1, 'botón jugar otro torneo');
    await host.waitForTimeout(400);
    await host.screenshot({ path: `${SHOTS}/tournament-results-host.png` });
    await closeFromResults(host);
    await g1.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    for (const page of pages) await page.context().close();
    console.log('   OK');
  }

  // -------------------------------------------------------------------------
  console.log('\n== Liga "Todos contra todos" ==');
  {
    const host = (await newPage('league-host')).page;
    const guest = (await newPage('league-guest', true)).page;
    const code = await createViaUi(host, 'Ahorcado', 'LeagueHost', 'Zorro');
    const hostToken = await tokenOf(host);
    await host.getByRole('button', { name: /^Todos contra todos/ }).click();
    await host.getByText('Playlist de la liga').waitFor({ timeout: 6000 });
    let snap = await waitForApi(code, hostToken, (s) => s.mode.type === 'league', 'modo liga');
    const defaultOther = snap.mode.playlist_games[1].name as string;
    await host.getByRole('button', { name: /^Charadas/ }).click();
    await waitForApi(code, hostToken, (s) => s.mode.playlist_games.some((g: any) => g.slug === 'charadas'), 'charadas en playlist');
    await host.getByRole('button', { name: new RegExp(`^${escapeRegex(defaultOther)}`) }).click();
    snap = await waitForApi(
      code,
      hostToken,
      (s) => JSON.stringify(s.mode.playlist_games.map((g: any) => g.slug)) === JSON.stringify(['ahorcado', 'charadas']),
      'playlist ahorcado + charadas',
    );
    await host.screenshot({ path: `${SHOTS}/modes-lobby-league.png`, fullPage: true });

    await joinViaUi(guest, code, 'LeagueGuest', 'Panda');
    await host.getByText('LeagueGuest', { exact: true }).first().waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: /Iniciar liga/ }).click();
    snap = await waitForApi(code, hostToken, (s) => s.room.status === 'playing', 'liga iniciada');
    const guestToken = await tokenOf(guest);
    const hostId = snap.viewer.player_id;
    const guestState = await fetchState(code, guestToken);
    const guestId = guestState.viewer.player_id;
    const alphabet = 'abcdefghijklmnñopqrstuvwxyz'.split('');
    let guard = 0;
    while (snap.room.status === 'playing' && guard < 40) {
      guard++;
      const st = snap.session.state;
      const guessed = new Set<string>(st.guessed_letters);
      const letter = alphabet.find((item) => !guessed.has(item));
      check(letter, 'debe quedar una letra disponible en Ahorcado');
      const token = st.turn_player_id === hostId ? hostToken : guestToken;
      snap = await sendAction(code, token, 'guess_letter', { letter: letter! });
    }
    check(snap.room.status === 'finished', 'ahorcado de liga terminado');
    const leaguePoints = [10, 8, 6, 5, 4, 3, 2, 1];
    const pointsAfterGame1 = new Map<number, number>();
    for (const result of snap.results) pointsAfterGame1.set(result.player_id, leaguePoints[result.position - 1] ?? 0);
    check(
      snap.mode.league_standings.every(
        (row: any) => row.games_played === 1 && row.points === (pointsAfterGame1.get(row.player_id) ?? -1),
      ),
      'puntos de liga según la posición en Ahorcado',
    );
    await host.locator('#results-title').waitFor({ timeout: 10000 });
    await guest.locator('#results-title').waitFor({ timeout: 10000 });
    const title = (await host.locator('#results-title').textContent()) ?? '';
    check(title.includes('Ahorcado terminado'), `título intermedio de liga: ${title}`);
    await host.getByText('Tabla de la liga').waitFor({ timeout: 5000 });
    check((await host.getByRole('button', { name: /Siguiente juego: Charadas/ }).count()) === 1, 'anfitrión ve siguiente juego');
    check((await guest.getByRole('button', { name: /Siguiente juego: Charadas/ }).count()) === 0, 'invitado no avanza la liga');
    await host.waitForTimeout(400);
    await host.screenshot({ path: `${SHOTS}/league-intermediate-host.png` });
    await host.getByRole('button', { name: /Siguiente juego: Charadas/ }).click();
    await host.getByRole('heading', { name: 'Elige una charada para actuar' }).waitFor({ timeout: 10000 });
    snap = await waitForApi(code, hostToken, (s) => s.room.game.slug === 'charadas' && s.mode.index === 1, 'juego 2 de liga');
    check(
      [hostId, guestId].every((id) =>
        snap.mode.league_standings.some((r: any) => r.player_id === id && r.points === (pointsAfterGame1.get(id) ?? -1) && r.games_played === 1),
      ),
      'tabla conserva los puntos del juego 1',
    );
    await host.screenshot({ path: `${SHOTS}/league-game2-host.png`, fullPage: true });
    await closeFromMenu(host);
    await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    await host.context().close();
    await guest.context().close();
    console.log('   OK');
  }

  console.log('\nErrores de consola/página:', allErrors.length ? allErrors : 'ninguno');
  if (allErrors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

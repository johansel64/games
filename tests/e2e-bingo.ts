import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium, type BrowserContext, type Page } from 'playwright-core';

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gamehub-shots');
mkdirSync(SHOTS, { recursive: true });
const CHROME_PATH = process.env.CHROME_PATH;

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ASSERT: ${message}`);
}

const browser = await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH, headless: true } : { channel: 'chrome', headless: true });
const errors: string[] = [];

async function newPage(label: string, mobile = false): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1440, height: 950 } },
  );
  const page = await ctx.newPage();
  page.on('pageerror', (err) => errors.push(`[${label}] pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`[${label}] console: ${msg.text()}`);
    }
  });
  return { ctx, page };
}

async function tokenOf(page: Page): Promise<string> {
  const token = await page.evaluate(() => localStorage.getItem('gamehub.guest_token'));
  check(token, 'token de invitado disponible');
  return token!;
}

async function fetchState(code: string, token: string): Promise<any> {
  const res = await fetch(`${BASE}/api/rooms/${code}/state`, {
    headers: { Accept: 'application/json', 'X-Guest-Token': token },
    cache: 'no-store',
  });
  const payload = await res.json();
  if (!payload.ok) throw new Error(`estado ${code}: ${JSON.stringify(payload.error)}`);
  return payload.data;
}

async function apiAction(code: string, token: string, type: string, payload: Record<string, unknown> = {}): Promise<any> {
  const res = await fetch(`${BASE}/api/rooms/${code}/game/action`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Guest-Token': token },
    body: JSON.stringify({ type, payload, client_move_id: `e2e_${randomUUID().replace(/-/g, '')}` }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`acción ${type}: ${JSON.stringify(json.error)}`);
  return json.data;
}

async function waitForState(
  code: string,
  token: string,
  predicate: (snap: any) => boolean,
  label: string,
  timeout = 12000,
): Promise<any> {
  const started = Date.now();
  let last: any = null;
  while (Date.now() - started < timeout) {
    last = await fetchState(code, token);
    if (predicate(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`Timeout esperando estado: ${label}`);
}

async function drawUntil(
  code: string,
  hostToken: string,
  guestToken: string,
  numbers: number[],
  label: string,
): Promise<any> {
  const wanted = new Set(numbers.filter((value) => typeof value === 'number'));
  let snap = await fetchState(code, guestToken);
  let guard = 0;
  while (guard < 80) {
    const drawn = new Set<number>(snap.session.state.drawn);
    let missing = false;
    for (const value of wanted) {
      if (!drawn.has(value)) {
        missing = true;
        break;
      }
    }
    if (!missing) return snap;
    // Sorteos secuenciales como en la UI; los límites de procesos de Hostinger compartido
    // no toleran ráfagas de conexiones simultáneas (la concurrencia se prueba en tests/api-bingo.ts).
    snap = await apiAction(code, hostToken, 'draw');
    guard++;
  }
  throw new Error(`No se completaron los números para ${label}`);
}

function cellLetter(index: number): string {
  return ['B', 'I', 'N', 'G', 'O'][index % 5];
}

function numberLetter(value: number): string {
  return ['B', 'I', 'N', 'G', 'O'][Math.min(4, Math.floor((value - 1) / 15))];
}

async function markRow(page: Page, card: Array<number | null>, row: number, toggleFirst: boolean): Promise<void> {
  const grid = page.getByRole('grid', { name: 'Tu cartón de bingo' });
  let first = true;
  for (let col = 0; col < 5; col++) {
    const index = row * 5 + col;
    const value = card[index];
    if (value === null) continue;
    const label = new RegExp(`^Casilla ${cellLetter(index)}${row + 1}: ${value}\\.`);
    const cell = grid.getByRole('gridcell', { name: label });
    await cell.waitFor({ state: 'visible', timeout: 9000 });
    if (toggleFirst && first) {
      await page.waitForFunction(
        ({ letter, rowNumber, value }) => {
          const el = document.querySelector(`[role="gridcell"][aria-label^="Casilla ${letter}${rowNumber}: ${value}."]`);
          return el?.getAttribute('aria-label')?.includes('Disponible para marcar') ?? false;
        },
        { letter: cellLetter(index), rowNumber: row + 1, value },
        { timeout: 9000 },
      );
      await cell.click();
      await page.waitForFunction(
        ({ letter, rowNumber, value }) =>
          document
            .querySelector(`[role="gridcell"][aria-label^="Casilla ${letter}${rowNumber}: ${value}."]`)
            ?.getAttribute('aria-label')
            ?.includes('Marcada') ?? false,
        { letter: cellLetter(index), rowNumber: row + 1, value },
        { timeout: 5000 },
      );
      await cell.click();
      await page.waitForFunction(
        ({ letter, rowNumber, value }) =>
          document
            .querySelector(`[role="gridcell"][aria-label^="Casilla ${letter}${rowNumber}: ${value}."]`)
            ?.getAttribute('aria-label')
            ?.includes('Disponible para marcar') ?? false,
        { letter: cellLetter(index), rowNumber: row + 1, value },
        { timeout: 5000 },
      );
    }
    await cell.click();
    await page.waitForFunction(
      ({ letter, rowNumber, value }) =>
        document
          .querySelector(`[role="gridcell"][aria-label^="Casilla ${letter}${rowNumber}: ${value}."]`)
          ?.getAttribute('aria-label')
          ?.includes('Marcada') ?? false,
      { letter: cellLetter(index), rowNumber: row + 1, value },
      { timeout: 5000 },
    );
    first = false;
  }
}

async function markIndices(page: Page, card: Array<number | null>, indices: number[]): Promise<void> {
  const grid = page.getByRole('grid', { name: 'Tu cartón de bingo' });
  for (const index of indices) {
    const value = card[index];
    if (value === null) continue;
    const row = Math.floor(index / 5);
    const label = new RegExp(`^Casilla ${cellLetter(index)}${row + 1}: ${value}\\.`);
    const cell = grid.getByRole('gridcell', { name: label });
    await page.waitForFunction(
      ({ letter, rowNumber, value }) =>
        document
          .querySelector(`[role="gridcell"][aria-label^="Casilla ${letter}${rowNumber}: ${value}."]`)
          ?.getAttribute('aria-label')
          ?.includes('Disponible para marcar') ?? false,
      { letter: cellLetter(index), rowNumber: row + 1, value },
      { timeout: 9000 },
    );
    await cell.click();
    await page.waitForFunction(
      ({ letter, rowNumber, value }) =>
        document
          .querySelector(`[role="gridcell"][aria-label^="Casilla ${letter}${rowNumber}: ${value}."]`)
          ?.getAttribute('aria-label')
          ?.includes('Marcada') ?? false,
      { letter: cellLetter(index), rowNumber: row + 1, value },
      { timeout: 5000 },
    );
  }
}

try {
  console.log('\n== Home: perfil local y catálogo rediseñado ==');
  const hostSession = await newPage('bingo-host');
  const host = hostSession.page;
  await host.goto(BASE, { waitUntil: 'networkidle' });
  await host.getByRole('button', { name: 'Jugar Bingo familiar' }).waitFor();
  check((await host.getByRole('button', { name: /^Jugar / }).count()) === 14, 'el catálogo debe mostrar 14 juegos');
  await host.screenshot({ path: `${SHOTS}/bingo-home-desktop.png` });
  check((await host.locator('#recientes').innerText()).includes('Todavía no tienes juegos recientes'), 'sin historial no se inventan recientes');

  const mobileSession = await newPage('bingo-mobile', true);
  const mobile = mobileSession.page;
  await mobile.goto(BASE, { waitUntil: 'networkidle' });
  await mobile.getByRole('button', { name: 'Jugar Bingo familiar' }).waitFor();
  check(!(await mobile.evaluate(() => document.body.scrollWidth > window.innerWidth)), 'home móvil sin scroll horizontal');
  await mobile.screenshot({ path: `${SHOTS}/bingo-home-mobile.png` });
  await mobile.context().close();

  await host.getByRole('button', { name: 'Abrir perfil de jugador' }).click();
  const profileDialog = host.getByRole('dialog');
  await profileDialog.getByRole('heading', { name: 'Tu perfil de jugador' }).waitFor();
  await profileDialog.getByLabel('Tu apodo').fill('Ana');
  await profileDialog.getByRole('radio', { name: 'Zorro' }).click();
  await profileDialog.screenshot({ path: `${SHOTS}/bingo-profile-modal.png` });
  await profileDialog.getByRole('button', { name: 'Guardar perfil' }).click();
  await profileDialog.waitFor({ state: 'hidden' });
  await host.getByRole('button', { name: 'Abrir perfil de jugador' }).filter({ hasText: 'Ana' }).waitFor();

  console.log('\n== Lobby Bingo: modalidades configurables ==');
  await host.getByRole('button', { name: 'Jugar Bingo familiar' }).click();
  const createDialog = host.getByRole('dialog');
  const nickname = createDialog.getByLabel('Tu apodo');
  if ((await nickname.inputValue()) !== 'Ana') await nickname.fill('Ana');
  await createDialog.getByRole('button', { name: /Crear sala y jugar/ }).click();
  await host.waitForURL(/\/sala\/[A-Z0-9]{6}$/);
  const code = host.url().split('/').pop()!;
  const hostToken = await tokenOf(host);
  await host.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
  await host.getByRole('heading', { name: 'Modalidades de Bingo' }).waitFor();
  check((await host.getByRole('button', { name: /^Línea horizontal/ }).getAttribute('aria-pressed')) === 'true', 'Línea horizontal activa por defecto');
  check(await host.getByRole('button', { name: /^Línea horizontal/ }).isDisabled(), 'la última modalidad activa no se puede quitar');
  const hostHelpSwitch = host.getByRole('switch', { name: /Resaltar números cantados/ });
  check((await hostHelpSwitch.getAttribute('aria-checked')) === 'false', 'la ayuda de números cantados viene desactivada por defecto');
  check(!(await hostHelpSwitch.isDisabled()), 'el anfitrión puede activar la ayuda en el lobby');
  await host.getByRole('button', { name: /^Línea diagonal/ }).click();
  await host.getByRole('button', { name: /^Línea diagonal/ }).and(host.locator('[aria-pressed="true"]')).waitFor();
  await host.getByText(/2 rondas/i).first().waitFor();
  const settingsSnap = await waitForState(
    code,
    hostToken,
    (snap) => snap.settings?.bingo_modalities?.length === 2,
    'modalidades guardadas',
  );
  check(settingsSnap.settings.bingo_modalities.join(',') === 'linea_horizontal,diagonal', 'orden canónico de modalidades');
  await host.screenshot({ path: `${SHOTS}/bingo-lobby-host.png`, fullPage: true });

  console.log('\n== Ingreso móvil con enlace ==');
  const guestSession = await newPage('bingo-guest', true);
  const guest = guestSession.page;
  await guest.goto(`${BASE}/unirse/${code}`, { waitUntil: 'networkidle' });
  await guest.getByRole('heading', { name: 'Bingo familiar' }).waitFor();
  await guest.getByLabel('Tu apodo').fill('Luis');
  await guest.getByRole('radio', { name: 'Panda' }).click();
  await guest.getByRole('button', { name: 'Entrar a la sala' }).click();
  await guest.waitForURL(new RegExp(`/sala/${code}$`));
  const guestToken = await tokenOf(guest);
  await guest.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
  const guestHelpSwitch = guest.getByRole('switch', { name: /Resaltar números cantados/ });
  check(await guestHelpSwitch.isDisabled(), 'el invitado no puede cambiar la ayuda');
  check((await guestHelpSwitch.getAttribute('aria-checked')) === 'false', 'el invitado ve la ayuda desactivada');
  await host.getByText('Luis', { exact: true }).first().waitFor({ timeout: 9000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  const gameHeading = host.getByRole('heading', { name: 'Bingo familiar' });
  await gameHeading.waitFor();
  await guest.getByRole('heading', { name: 'Bingo familiar' }).waitFor({ timeout: 9000 });
  await host.getByRole('button', { name: 'Ayuda: OFF' }).waitFor();
  await host.getByText('Ayuda desactivada: sigue el sorteo y busca cada número en tu cartón.').waitFor();
  await host.waitForTimeout(400);
  await host.screenshot({ path: `${SHOTS}/bingo-host-start.png`, fullPage: true });
  await guest.waitForTimeout(400);
  await guest.screenshot({ path: `${SHOTS}/bingo-guest-start-mobile.png`, fullPage: true });

  console.log('\n== Modo TV sincronizado ==');
  const tv = await hostSession.ctx.newPage();
  tv.on('pageerror', (err) => errors.push(`[tv] pageerror: ${err.message}`));
  await tv.goto(`${BASE}/tv/${code}`, { waitUntil: 'networkidle' });
  await tv.getByRole('heading', { name: 'Tablero del 1 al 75' }).waitFor();
  await tv.getByText('Ana', { exact: true }).first().waitFor();
  await tv.getByText('Luis', { exact: true }).first().waitFor();
  check((await tv.getByRole('button', { name: 'Pantalla completa' }).count()) === 1, 'TV ofrece pantalla completa');

  console.log('\n== Sorteo manual, automático y pausa ==');
  await host.getByRole('button', { name: 'Sacar siguiente número' }).click();
  const afterFirst = await waitForState(code, hostToken, (s) => s.session.state.drawn.length === 1, 'primer número');
  const firstNumber = afterFirst.session.state.drawn[0];
  await guest.getByText('Último número cantado').waitFor();
  await guest.waitForFunction((num) => document.body.innerText.includes(`· ${num}`), firstNumber, { timeout: 9000 });
  const tvSnap = await fetch(`${BASE}/api/rooms/${code}/tv`, { cache: 'no-store' }).then((r) => r.json());
  check(tvSnap.ok && tvSnap.data.state.last_number === firstNumber, 'TV recibe el último número por API pública');
  check(!('your_card' in tvSnap.data.state) && !('cards' in tvSnap.data.state), 'TV nunca recibe cartones');
  await tv.waitForFunction((num) => document.body.innerText.includes(`· ${num}`), firstNumber, { timeout: 9000 });
  const hostBoard = host.getByRole('grid', { name: 'Tablero de números cantados del 1 al 75' });
  const neutralBoardCell = await hostBoard
    .getByRole('gridcell', { name: new RegExp(`^${numberLetter(firstNumber)} ${firstNumber}$`) })
    .getAttribute('aria-label');
  check(neutralBoardCell === `${numberLetter(firstNumber)} ${firstNumber}`, 'sin ayuda, el tablero no revela qué número salió');
  await tv.screenshot({ path: `${SHOTS}/bingo-tv-drawn.png`, fullPage: true });

  await host.getByRole('button', { name: 'Automático OFF' }).click();
  await host.getByRole('button', { name: 'Automático ON' }).waitFor();
  const autoSnap = await waitForState(code, hostToken, (s) => s.session.state.drawn.length >= 2, 'sorteo automático', 9000);
  check(autoSnap.session.state.auto_draw === true, 'estado auto_draw activo');
  await host.getByRole('button', { name: 'Pausar', exact: true }).click();
  await host.getByRole('heading', { name: 'Partida en pausa' }).waitFor();
  await guest.getByText('Partida en pausa').first().waitFor({ timeout: 9000 });
  const pausedSnap = await fetchState(code, hostToken);
  check(pausedSnap.session.state.paused === true, 'estado pausado');
  const pausedCount = pausedSnap.session.state.drawn.length;
  await host.waitForTimeout(4400);
  const stillPaused = await fetchState(code, hostToken);
  check(stillPaused.session.state.drawn.length === pausedCount, 'no salen números durante la pausa');
  await host.screenshot({ path: `${SHOTS}/bingo-host-paused.png`, fullPage: true });
  await host.getByRole('button', { name: 'Reanudar', exact: true }).click();
  await host.getByRole('button', { name: 'Pausar', exact: true }).waitFor();
  await host.getByRole('button', { name: 'Automático ON' }).click();
  await host.getByRole('button', { name: 'Automático OFF' }).waitFor();
  const resumedSnap = await waitForState(code, hostToken, (s) => s.session.state.auto_draw === false, 'automático desactivado');
  check(resumedSnap.session.state.paused === false, 'partida reanudada');

  console.log('\n== Ronda 1: línea horizontal con toggle y validación de BINGO ==');
  const guestSnap1 = await fetchState(code, guestToken);
  const guestId = guestSnap1.viewer.player_id as number;
  const card: Array<number | null> = guestSnap1.session.state.your_card;
  check(Array.isArray(card) && card.length === 25 && card[12] === null, 'cartón móvil válido con centro libre');
  const drawnValues = new Set<number>(guestSnap1.session.state.drawn);
  const rowNumbers = (row: number) =>
    card.slice(row * 5, row * 5 + 5).filter((v): v is number => typeof v === 'number');
  let targetRow = 0;
  let bestMissing = Infinity;
  for (let row = 0; row < 5; row++) {
    const missing = rowNumbers(row).filter((n) => !drawnValues.has(n)).length;
    if (missing < bestMissing) {
      bestMissing = missing;
      targetRow = row;
    }
  }
  const neededRow = rowNumbers(targetRow);

  // Tocar un número que todavía no ha salido no debe marcar ni enviar acción.
  const grid = guest.getByRole('grid', { name: 'Tu cartón de bingo' });
  let undrawnIndex = -1;
  for (let i = 0; i < 25; i++) {
    const value = card[i];
    if (i !== 12 && typeof value === 'number' && !drawnValues.has(value) && Math.floor(i / 5) !== targetRow) {
      undrawnIndex = i;
      break;
    }
  }
  check(undrawnIndex >= 0, 'hay una casilla sin salir para probar el aviso');
  const undrawnValue = card[undrawnIndex]!;
  await grid
    .getByRole('gridcell', { name: new RegExp(`^Casilla ${cellLetter(undrawnIndex)}${Math.floor(undrawnIndex / 5) + 1}: ${undrawnValue}\\.`) })
    .click();
  await guest.getByText('Ese número todavía no ha salido. Espera a que lo canten.').waitFor();
  const afterInvalidClick = await fetchState(code, guestToken);
  check(afterInvalidClick.session.state.your_marks.length === 0, 'el clic inválido no envía marcas al servidor');

  await drawUntil(code, hostToken, guestToken, neededRow, 'fila horizontal');
  const drawnCount = (await fetchState(code, hostToken)).session.state.drawn.length;
  await host.waitForFunction(
    (count) => document.body.innerText.includes(`${count} de 75 números cantados`),
    drawnCount,
    { timeout: 9000 },
  );
  // Con la ayuda desactivada (por defecto), el cartón tampoco señala qué números ya salieron.
  const firstTargetIndex = targetRow * 5;
  const firstTargetNumber = card[firstTargetIndex]!;
  const firstTargetLabel = `Casilla ${cellLetter(firstTargetIndex)}${targetRow + 1}: ${firstTargetNumber}.`;
  await guest.waitForFunction(
    (prefix) =>
      document
        .querySelector(`[role="gridcell"][aria-label^="${prefix}"]`)
        ?.getAttribute('aria-label')
        ?.includes('Sin marcar') ?? false,
    firstTargetLabel,
    { timeout: 9000 },
  );
  check(
    !(await grid.getByRole('gridcell', { name: new RegExp(`^${firstTargetLabel}`) }).getAttribute('aria-label'))?.includes('Disponible'),
    'sin ayuda, el cartón no revela qué números se pueden marcar',
  );
  await guest.screenshot({ path: `${SHOTS}/bingo-guest-no-help-mobile.png`, fullPage: true });

  // El anfitrión activa la ayuda durante la partida; todos los dispositivos se sincronizan.
  await host.getByRole('button', { name: 'Ayuda: OFF' }).click();
  await host.getByRole('button', { name: 'Ayuda: ON' }).waitFor();
  await waitForState(code, hostToken, (s) => s.settings.bingo_highlight_called === true, 'ayuda activada en partida');
  await guest.waitForFunction(
    (prefix) =>
      document
        .querySelector(`[role="gridcell"][aria-label^="${prefix}"]`)
        ?.getAttribute('aria-label')
        ?.includes('Disponible para marcar') ?? false,
    firstTargetLabel,
    { timeout: 9000 },
  );
  await guest.screenshot({ path: `${SHOTS}/bingo-guest-help-mobile.png`, fullPage: true });
  await markRow(guest, card, targetRow, true);
  const beforeBingo = await fetchState(code, guestToken);
  check(beforeBingo.session.state.your_marks.length === rowNumbers(targetRow).length, 'marcas guardadas en servidor');
  await guest.screenshot({ path: `${SHOTS}/bingo-guest-round1-mobile.png`, fullPage: true });
  await guest.getByRole('button', { name: '¡BINGO!' }).click();
  const roundDone = await waitForState(code, guestToken, (s) => s.session.state.phase === 'round_finished', 'ronda 1 ganada');
  check(roundDone.session.state.round_winners.join(',') === String(guestId), 'Luis gana la ronda 1');
  check(roundDone.session.state.scores[String(guestId)] === 1, 'Luis suma un bingo');
  await host.getByRole('heading', { name: '¡Ronda completada!' }).waitFor({ timeout: 9000 });
  await host.getByRole('button', { name: /Siguiente ronda: Línea diagonal/ }).waitFor();
  await guest.getByRole('heading', { name: '¡Ronda completada!' }).waitFor({ timeout: 9000 });
  await host.waitForTimeout(450);
  await host.screenshot({ path: `${SHOTS}/bingo-host-round-done.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/bingo-guest-round-done-mobile.png`, fullPage: true });
  await tv.waitForFunction(() => document.body.innerText.includes('¡BINGO de Luis!'), null, { timeout: 9000 });

  console.log('\n== Ronda 2: diagonal y fin de partida ==');
  await host.getByRole('button', { name: /Siguiente ronda: Línea diagonal/ }).click();
  await host.getByText('Ronda 2 de 2').waitFor({ timeout: 9000 });
  await guest.getByText('Ronda 2 de 2').waitFor({ timeout: 9000 });
  const guestSnap2 = await waitForState(code, guestToken, (s) => s.session.state.round_index === 1, 'ronda 2');
  check(guestSnap2.session.state.drawn.length === 0, 'números reiniciados en la ronda 2');
  check(JSON.stringify(guestSnap2.session.state.your_card) === JSON.stringify(card), 'el cartón se conserva entre rondas');
  const diagonalIndices = [0, 6, 12, 18, 24];
  const diagonalNumbers = diagonalIndices
    .map((i) => card[i])
    .filter((v): v is number => typeof v === 'number');
  await drawUntil(code, hostToken, guestToken, diagonalNumbers, 'diagonal');
  await markIndices(guest, card, diagonalIndices);
  await guest.getByRole('button', { name: '¡BINGO!' }).click();
  const finished = await waitForState(code, guestToken, (s) => s.session.state.phase === 'finished', 'partida terminada');
  check(finished.session.state.rounds_history.length === 2, 'historial de 2 rondas');
  check(finished.session.state.scores[String(guestId)] === 2, 'Luis gana las dos rondas');
  check(finished.results.every((r: any) => typeof r.score === 'number'), 'resultados persistidos');
  await host.locator('[aria-labelledby="results-title"]').waitFor({ timeout: 9000 });
  await guest.locator('[aria-labelledby="results-title"]').waitFor({ timeout: 9000 });
  const resultsText = await host.locator('[aria-labelledby="results-title"]').innerText();
  check(resultsText.includes('Luis') && resultsText.includes('Ana'), 'resultados muestran a ambos jugadores');
  await host.waitForTimeout(500);
  await host.screenshot({ path: `${SHOTS}/bingo-results-host.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/bingo-results-guest-mobile.png`, fullPage: true });
  await tv.waitForFunction(() => document.body.innerText.includes('Fin de la partida'), null, { timeout: 9000 });
  await tv.waitForFunction(() => document.body.innerText.includes('Campeón: Luis'), null, { timeout: 9000 });
  await tv.screenshot({ path: `${SHOTS}/bingo-tv-finished.png`, fullPage: true });
  await tv.close();

  console.log('\n== Cierre y juegos recientes reales ==');
  await host.locator('[aria-labelledby="results-title"]').getByRole('button', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 9000 });
  await host.getByRole('button', { name: 'Volver a jugar Bingo familiar' }).waitFor({ timeout: 9000 });
  const recentText = await host.locator('#recientes').innerText();
  check(recentText.includes('Bingo familiar'), 'Bingo aparece en juegos recientes tras crear la sala');
  await host.locator('#recientes').scrollIntoViewIfNeeded();
  await host.screenshot({ path: `${SHOTS}/bingo-home-recent.png` });
  await hostSession.ctx.close();
  await guestSession.ctx.close();

  console.log('Errores:', errors.length ? errors : 'ninguno');
  if (errors.length) process.exit(1);
} catch (error) {
  console.error('Errores:', errors.length ? errors : 'ninguno');
  await browser.close();
  throw error;
}
await browser.close();

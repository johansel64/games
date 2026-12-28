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
const errors: string[] = [];

async function newPage(label: string, mobile = false): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 900 } },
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

async function waitForApi(
  code: string,
  token: string,
  predicate: (snap: any) => boolean,
  label: string,
  timeout = 10000,
): Promise<any> {
  const start = Date.now();
  let last: any = null;
  while (Date.now() - start < timeout) {
    last = await fetchState(code, token);
    if (predicate(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 140));
  }
  throw new Error(`Timeout esperando estado: ${label}`);
}

async function createRoomViaUi(
  page: Page,
  gameName: string,
  nickname: string,
  avatar: string,
  solo = false,
): Promise<string> {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Jugar ${gameName}`, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  if (solo) {
    await page.getByRole('checkbox', { name: /Jugar solo contra la IA/ }).check();
  }
  await page.getByLabel('Tu apodo').fill(nickname);
  await page.getByRole('radio', { name: avatar }).click();
  await page.getByRole('button', { name: /Crear sala y jugar/ }).click();
  await page.waitForURL(/\/sala\/[A-Z0-9]{6}$/);
  const code = page.url().split('/').pop()!;
  await page.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
  return code;
}

async function closeFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Opciones/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

try {
  // -------------------------------------------------------------------------
  console.log('\n== Catálogo: filtro Con IA, juego al azar y móvil ==');
  {
    const host = (await newPage('home-delight')).page;
    await host.goto(BASE, { waitUntil: 'networkidle' });
    await host.getByRole('button', { name: 'Jugar Tres en raya' }).waitFor();
    check((await host.getByRole('button', { name: /^Jugar / }).count()) === 22, 'el catálogo debe mostrar 22 juegos');
    await host.getByRole('button', { name: /^Con IA/ }).click();
    check((await host.getByRole('button', { name: /^Jugar / }).count()) === 10, 'el filtro Con IA debe mostrar 10 juegos');
    check((await host.getByRole('button', { name: 'Jugar Charadas' }).count()) === 0, 'Charadas no debe aparecer en Con IA');
    check((await host.getByRole('button', { name: 'Jugar Bingo familiar' }).count()) === 0, 'Bingo no debe aparecer en Con IA');
    await host.screenshot({ path: `${SHOTS}/delight-home-ia-filter.png` });
    await host.getByRole('button', { name: /^Con IA/ }).click();
    check((await host.getByRole('button', { name: /^Jugar / }).count()) === 22, 'quitar el filtro devuelve los 22 juegos');
    await host.getByRole('button', { name: 'Sorpréndeme' }).click();
    const dialog = host.getByRole('dialog');
    await dialog.getByRole('heading', { name: 'Prepara tu sala' }).waitFor({ timeout: 6000 });
    await dialog.getByText('Juego elegido').waitFor();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await dialog.waitFor({ state: 'hidden' });

    const mobile = (await newPage('home-delight-mobile', true)).page;
    await mobile.goto(BASE, { waitUntil: 'networkidle' });
    await mobile.getByRole('button', { name: 'Jugar Tres en raya' }).waitFor();
    await mobile.getByRole('button', { name: /^Con IA/ }).click();
    check((await mobile.getByRole('button', { name: /^Jugar / }).count()) === 10, 'filtro Con IA en móvil');
    const overflow = await mobile.evaluate(() => document.body.scrollWidth > window.innerWidth);
    check(!overflow, 'el catálogo móvil con filtro Con IA no debe tener scroll horizontal');
    await mobile.screenshot({ path: `${SHOTS}/delight-home-ia-filter-mobile.png` });
    await mobile.context().close();
    await host.context().close();
  }

  // -------------------------------------------------------------------------
  console.log('\n== Cómo jugar y atajos de teclado (Tres en raya) ==');
  {
    const host = (await newPage('help-ttt')).page;
    const code = await createRoomViaUi(host, 'Tres en raya', 'TeclasHost', 'Zorro', true);
    const token = await tokenOf(host);
    await host.getByRole('button', { name: 'Cómo jugar' }).click();
    const help = host.getByRole('dialog', { name: 'Cómo jugar' });
    await help.waitFor();
    await help.getByText('Consigue tres símbolos iguales en línea antes que tu rival.').waitFor();
    await help.getByText(/Toca una casilla o pulsa las teclas 1–9/).waitFor();
    await host.waitForTimeout(420);
    await host.screenshot({ path: `${SHOTS}/delight-help-modal.png` });
    await help.getByRole('button', { name: /Entendido/ }).click();
    await help.waitFor({ state: 'hidden' });

    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor({ timeout: 8000 });
    const snap0 = await fetchState(code, token);
    const hostId = snap0.viewer.player_id as number;
    await host.waitForFunction(() => document.title.includes('¡Tu turno!'), null, { timeout: 5000 });
    await host.keyboard.press('5');
    const snap1 = await waitForApi(
      code,
      token,
      (s) => s.session?.state?.board?.[4] === hostId || s.room.status === 'finished',
      'movimiento con tecla 5',
    );
    check(snap1.session?.state?.board?.[4] === hostId, 'la tecla 5 debe colocar la ficha en el centro');
    await host.screenshot({ path: `${SHOTS}/delight-ttt-keys.png` });
    await closeFromMenu(host);
    await host.context().close();
  }

  // -------------------------------------------------------------------------
  console.log('\n== Atajos de teclado (Piedra, papel o tijera) ==');
  {
    const host = (await newPage('keys-rps')).page;
    const code = await createRoomViaUi(host, 'Piedra, papel o tijera', 'RpsTeclas', 'Pulpo', true);
    const token = await tokenOf(host);
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('heading', { name: '¿Piedra, papel o tijera?' }).waitFor({ timeout: 8000 });
    const snap0 = await fetchState(code, token);
    const hostId = snap0.viewer.player_id as number;
    await host.keyboard.press('1');
    const snap1 = await waitForApi(
      code,
      token,
      (s) => s.session?.state?.round_result?.choices?.[hostId] === 'piedra',
      'elección de piedra con tecla 1',
    );
    check(snap1.session?.state?.round_result?.choices?.[hostId] === 'piedra', 'la tecla 1 debe elegir piedra');
    await host.screenshot({ path: `${SHOTS}/delight-rps-keys.png` });
    await closeFromMenu(host);
    await host.context().close();
  }

  // -------------------------------------------------------------------------
  console.log('\n== Atajos de teclado (Cuatro en línea) ==');
  {
    const host = (await newPage('keys-c4')).page;
    const code = await createRoomViaUi(host, 'Cuatro en línea', 'C4Teclas', 'Koala', true);
    const token = await tokenOf(host);
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('grid', { name: 'Tablero de cuatro en línea' }).waitFor({ timeout: 8000 });
    const snap0 = await fetchState(code, token);
    const hostId = snap0.viewer.player_id as number;
    await host.keyboard.press('4');
    const snap1 = await waitForApi(
      code,
      token,
      (s) => s.session?.state?.board?.[5 * 7 + 3] === hostId,
      'ficha en columna 4 con tecla 4',
    );
    check(snap1.session?.state?.board?.[5 * 7 + 3] === hostId, 'la tecla 4 debe soltar la ficha en la columna 4');
    await host.screenshot({ path: `${SHOTS}/delight-c4-keys.png` });
    await closeFromMenu(host);
    await host.context().close();
  }

  console.log('\nErrores de consola/página:', errors.length ? errors : 'ninguno');
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

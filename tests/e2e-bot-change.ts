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

async function createRoomViaUi(
  page: Page,
  gameName: string,
  nickname: string,
  avatar: string,
  solo = false,
  difficulty?: string,
): Promise<string> {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Jugar ${gameName}`, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  if (solo) {
    await page.getByRole('checkbox', { name: /Jugar solo contra la IA/ }).check();
    if (difficulty) {
      await dialog.getByRole('radio', { name: new RegExp(difficulty) }).click();
    }
  }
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

async function closeFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Opciones/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

try {
  // -------------------------------------------------------------------------
  console.log('\n== Jugar solo contra la IA (Tres en raya) y cambiar de juego al terminar ==');
  {
    const host = (await newPage('solo-host')).page;
    const code = await createRoomViaUi(host, 'Tres en raya', 'SoloHost', 'Zorro', true, 'Difícil');
    const hostToken = await tokenOf(host);
    const snap0 = await fetchState(code, hostToken);
    const bot = snap0.players.find((p: any) => p.is_bot);
    check(bot, 'la sala debe tener un jugador IA');
    check(snap0.players.length === 2, 'debe haber humano + IA');
    check(snap0.mode.bot_difficulty === 'hard', 'la sala debe iniciar con dificultad difícil');
    await host.getByText('Jugador IA').waitFor({ timeout: 6000 });
    await host.getByText('Jugador IA · Nivel difícil').waitFor({ timeout: 6000 });
    await host.getByText('Dificultad de la IA').waitFor({ timeout: 6000 });
    await host.getByRole('radio', { name: 'Fácil' }).click();
    await waitForApi(code, hostToken, (s) => s.mode?.bot_difficulty === 'easy', 'dificultad cambiada a fácil');
    await host.getByText('Jugador IA · Nivel fácil').waitFor({ timeout: 6000 });
    await host.getByRole('button', { name: /Empezar partida/ }).waitFor();
    await host.screenshot({ path: `${SHOTS}/solo-bot-lobby.png`, fullPage: true });
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor({ timeout: 8000 });
    const hostId = snap0.viewer.player_id;
    let snap = await fetchState(code, hostToken);
    let guard = 0;
    while (snap.room.status === 'playing' && guard < 16) {
      guard++;
      const st = snap.session.state;
      if (st.phase === 'finished') break;
      if (st.turn_player_id !== hostId) {
        await host.waitForTimeout(300);
        snap = await fetchState(code, hostToken);
        continue;
      }
      const empty = st.board.findIndex((cell: any) => cell === null);
      if (empty < 0) break;
      const cell = host.getByRole('gridcell', { name: new RegExp(`Casilla ${empty + 1}, libre`) });
      await cell.click();
      snap = await waitForApi(
        code,
        hostToken,
        (s) => s.room.status === 'finished' || s.session?.state?.board?.[empty] === s.viewer.player_id,
        `movimiento humano en casilla ${empty + 1}`,
      );
    }
    snap = await waitForApi(code, hostToken, (s) => s.room.status === 'finished', 'partida contra IA terminada');
    await host.locator('#results-title').waitFor({ timeout: 10000 });
    await host.getByText('IA · Fácil').first().waitFor({ timeout: 6000 });
    check((await host.getByRole('button', { name: 'Cambiar de juego' }).count()) === 1, 'resultados deben ofrecer cambiar de juego');
    await host.waitForTimeout(350);
    await host.screenshot({ path: `${SHOTS}/solo-bot-results.png` });

    console.log('   resultados: IA jugó y se ofrece cambiar de juego');

    await host.getByRole('button', { name: 'Cambiar de juego' }).click();
    const modal = host.getByRole('dialog', { name: 'Cambiar de juego' });
    await modal.waitFor();
    await modal.getByRole('button', { name: /Cuatro en línea/ }).waitFor();
    const currentButton = modal.getByRole('button', { name: /Tres en raya/ });
    check(await currentButton.isDisabled(), 'el juego actual debe estar deshabilitado');
    check(await modal.getByRole('button', { name: /Charadas/ }).isDisabled(), 'Charadas no debe estar disponible con IA');
    check(await modal.getByRole('button', { name: /Memoria/ }).isEnabled(), 'Memoria debe estar disponible con 2 participantes e IA');
    check(!(await modal.getByRole('button', { name: /Cuatro en línea/ }).isDisabled()), 'Cuatro en línea debe estar disponible con IA');
    await host.screenshot({ path: `${SHOTS}/change-game-modal-bot.png` });
    await modal.getByRole('button', { name: /Cuatro en línea/ }).click();
    await modal.waitFor({ state: 'hidden', timeout: 8000 });
    await host.getByRole('heading', { name: 'Cuatro en línea' }).waitFor({ timeout: 8000 });
    const changed = await waitForApi(
      code,
      hostToken,
      (s) => s.room.status === 'lobby' && s.room.game.slug === 'cuatro-en-linea',
      'sala cambiada a cuatro en línea',
    );
    check(changed.players.length === 2, 'se conservan humano + IA');
    check(changed.players.some((p: any) => p.is_bot), 'la IA sigue en la sala');
    await host.getByText('Jugador IA').waitFor({ timeout: 6000 });
    await host.getByRole('button', { name: /Empezar partida/ }).click();
    await host.getByRole('grid', { name: 'Tablero de cuatro en línea' }).waitFor({ timeout: 8000 });
    await closeFromMenu(host);
    await host.context().close();
  }

  // -------------------------------------------------------------------------
  console.log('\n== Agregar y quitar IA desde el lobby (Ahorcado) ==');
  {
    const host = (await newPage('bot-toggle')).page;
    const code = await createRoomViaUi(host, 'Ahorcado', 'ToggleHost', 'Zorro');
    check((await host.getByRole('button', { name: 'Agregar IA' }).count()) === 1, 'debe ofrecer agregar IA');
    await host.getByRole('button', { name: 'Agregar IA' }).click();
    await host.getByText('Jugador IA').waitFor({ timeout: 8000 });
    check((await host.getByRole('button', { name: 'Quitar IA' }).count()) === 1, 'debe ofrecer quitar IA');
    await host.getByRole('radiogroup', { name: 'Dificultad de la IA' }).waitFor({ timeout: 5000 });
    const toggleSnap = await fetchState(code, await tokenOf(host));
    check(toggleSnap.mode.bot_difficulty === 'normal', 'la IA agregada desde el lobby usa dificultad normal');
    await host.screenshot({ path: `${SHOTS}/lobby-with-bot.png`, fullPage: true });
    await host.getByRole('button', { name: 'Quitar IA' }).click();
    await host.getByText('Jugador IA').waitFor({ state: 'detached', timeout: 8000 });
    check((await host.getByRole('button', { name: 'Agregar IA' }).count()) === 1, 'vuelve a ofrecer agregar IA');
    const snap = await fetchState(code, await tokenOf(host));
    check(snap.players.length === 1, 'solo queda el anfitrión tras quitar la IA');
    check((await host.getByRole('button', { name: /Empezar partida/ }).isDisabled()), 'sin IA ni compañero no se puede iniciar');
    await closeFromMenu(host);
    await host.context().close();
  }

  // -------------------------------------------------------------------------
  console.log('\n== Cambiar de juego con 4 jugadores (solo compatibles) ==');
  {
    const host = (await newPage('change4-host')).page;
    const g1 = (await newPage('change4-g1', true)).page;
    const g2 = (await newPage('change4-g2')).page;
    const g3 = (await newPage('change4-g3')).page;
    const code = await createRoomViaUi(host, 'Trivia familiar', 'ChangeHost', 'Zorro');
    const hostToken = await tokenOf(host);
    await joinViaUi(g1, code, 'ChangeG1', 'Panda');
    await joinViaUi(g2, code, 'ChangeG2', 'Rana');
    await joinViaUi(g3, code, 'ChangeG3', 'León');
    await host.getByText('ChangeG3', { exact: true }).first().waitFor({ timeout: 8000 });
    await host.getByRole('button', { name: 'Cambiar de juego' }).click();
    const modal = host.getByRole('dialog', { name: 'Cambiar de juego' });
    await modal.waitFor();
    await modal.getByRole('button', { name: /Memoria/ }).waitFor();
    check(await modal.getByRole('button', { name: /Tres en raya/ }).isDisabled(), 'Tres en raya no admite 4 jugadores');
    check(await modal.getByRole('button', { name: /Memoria/ }).isEnabled(), 'Memoria admite 4 jugadores');
    check(await modal.getByRole('button', { name: /¿Quién soy\?/ }).isEnabled(), '¿Quién soy? admite 4 jugadores');
    await host.screenshot({ path: `${SHOTS}/change-game-modal-4players.png` });
    await modal.getByRole('button', { name: /Memoria/ }).click();
    await modal.waitFor({ state: 'hidden', timeout: 8000 });
    await host.getByRole('heading', { name: 'Memoria' }).waitFor({ timeout: 8000 });
    await g1.getByRole('heading', { name: 'Memoria' }).waitFor({ timeout: 8000 });
    const snap = await waitForApi(
      code,
      hostToken,
      (s) => s.room.game.slug === 'memoria' && s.room.status === 'lobby' && s.players.length === 4,
      'sala de 4 cambiada a memoria',
    );
    check(snap.mode.can_start, 'con 4 jugadores se puede iniciar Memoria');
    await host.getByRole('button', { name: /Empezar partida/ }).waitFor();
    await host.screenshot({ path: `${SHOTS}/lobby-4players-new-game.png`, fullPage: true });
    await closeFromMenu(host);
    await g1.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
    for (const page of [host, g1, g2, g3]) await page.context().close();
  }

  console.log('\nErrores de consola/página:', errors.length ? errors : 'ninguno');
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

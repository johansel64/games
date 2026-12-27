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
      : { viewport: { width: 1360, height: 940 } },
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

async function apiAction(code: string, token: string, type: string, payload: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${BASE}/api/rooms/${code}/game/action`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Guest-Token': token },
    body: JSON.stringify({ type, payload, client_move_id: `e2e_${Date.now()}_${Math.random().toString(36).slice(2)}` }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`acción ${type}: ${JSON.stringify(json.error)}`);
  return json.data;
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

async function closeFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Opciones/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 9000 });
}

try {
  console.log('\n== Home: categorías ilustradas, arte en lobby y cabecera de juego ==');
  {
    const { ctx, page } = await newPage('graphics-home');
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Jugar Memoria/ }).waitFor();
    const categoryButtons = page.locator('#juegos button[aria-pressed]').filter({ has: page.locator('svg[role="presentation"]') });
    check((await categoryButtons.count()) === 7, 'las 7 categorías (Todos + 6) usan ilustraciones SVG propias');
    check((await page.locator('#juegos svg[role="presentation"]').count()) >= 7, 'las ilustraciones de categoría están visibles');
    await page.locator('#juegos').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/interactive-home-categories.png` });

    // Crear sala de Memoria y comprobar el arte del lobby y de la cabecera del juego
    await page.getByRole('button', { name: /^Jugar Memoria/ }).click();
    const dialog = page.getByRole('dialog');
    await page.getByRole('checkbox', { name: /Jugar solo contra la IA/ }).check();
    await dialog.getByRole('radio', { name: /Fácil/ }).click();
    await page.getByLabel('Tu apodo').fill('ArteHost');
    await page.getByRole('radio', { name: 'Zorro' }).click();
    await page.getByRole('button', { name: /Crear sala y jugar/ }).click();
    await page.waitForURL(/\/sala\/[A-Z0-9]{6}$/);
    const code = page.url().split('/').pop()!;
    const token = await tokenOf(page);
    await page.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
    check((await page.locator('.game-art').count()) >= 1, 'el lobby muestra una ilustración grande del juego');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/interactive-lobby-art.png`, fullPage: true });

    console.log('\n== Memoria contra la IA: registro visible de lo que hizo la IA ==');
    await page.getByRole('button', { name: /Empezar partida/ }).click();
    await page.getByRole('grid', { name: 'Tablero de memoria' }).waitFor();
    const snap0 = await fetchState(code, token);
    const bot = snap0.players.find((p: any) => p.is_bot);
    check(bot, 'la partida tiene jugador IA');
    check(snap0.mode.bot_difficulty === 'easy', 'se creó con dificultad Fácil');

    // El humano voltea cartas hasta fallar y ceder el turno a la IA (se usa la API para agilizar;
    // la interfaz se actualiza por polling y es donde se comprueba el registro visible).
    for (let attempt = 0; attempt < 8; attempt += 1) {
      let snap = await fetchState(code, token);
      let open = snap.session.state.cards
        .map((card: any, index: number) => ({ card, index }))
        .filter((item: any) => !item.card.matched && !item.card.face_up)
        .map((item: any) => item.index);
      if (open.length < 2) break;
      snap = await apiAction(code, token, 'flip', { index: open[0] });
      if (snap.session.state.phase !== 'playing' || snap.session.state.turn_player_id !== snap0.viewer.player_id) break;
      open = snap.session.state.cards
        .map((card: any, index: number) => ({ card, index }))
        .filter((item: any) => !item.card.matched && !item.card.face_up)
        .map((item: any) => item.index);
      if (open.length === 0) break;
      snap = await apiAction(code, token, 'flip', { index: open[0] });
      if (snap.session.state.phase === 'resolve' || snap.session.state.turn_player_id !== snap0.viewer.player_id) break;
    }

    const withBotLog = await waitForStateWithBotLog(code, token, bot.id);
    check(withBotLog.session.state.log.some((entry: any) => entry.player_id === bot.id), 'el estado registra las jugadas de la IA');
    await page.getByLabel('Últimas jugadas').filter({ hasText: 'IA' }).waitFor({ timeout: 12000 });
    const logText = await page.getByLabel('Últimas jugadas').innerText();
    check(logText.includes('IA'), 'el panel de últimas jugadas muestra a la IA');
    check(/pareja|no coincide/i.test(logText), 'el panel indica si acertó o falló');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/interactive-memory-ai-log.png`, fullPage: true });
    await closeFromMenu(page);
    await ctx.close();
  }

  console.log('\nErrores:', errors.length ? errors : 'ninguno');
  if (errors.length) process.exit(1);
} catch (error) {
  console.error('Errores:', errors.length ? errors : 'ninguno');
  await browser.close();
  throw error;
}
await browser.close();

async function waitForStateWithBotLog(code: string, token: string, botId: number): Promise<any> {
  const started = Date.now();
  let last: any = null;
  while (Date.now() - started < 16000) {
    last = await fetchState(code, token);
    const log: any[] = last.session?.state?.log ?? [];
    if (log.some((entry) => entry.player_id === botId)) return last;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timeout esperando una jugada de la IA (log: ${JSON.stringify(last?.session?.state?.log ?? [])})`);
}

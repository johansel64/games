/**
 * E2E de Memoria Galáctica (juego instantáneo de memoria 2D con Phaser 4):
 * búsqueda y categoría del catálogo, carga diferida del chunk, tablero 4×4,
 * pausa, reinicio, pantalla completa, resultado por tiempo agotado con marca
 * local y móvil táctil sin desbordamiento.
 * Requiere API y frontend levantados (igual que el resto de e2e-*.ts).
 */
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';

const BASE = process.env.APP_URL ?? 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'gamehub-shots');
mkdirSync(SHOTS, { recursive: true });
const CHROME_PATH = process.env.CHROME_PATH;

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ASSERT: ${message}`);
}

const browser = await chromium.launch(
  CHROME_PATH ? { executablePath: CHROME_PATH, headless: true } : { channel: 'chrome', headless: true },
);
const errors: string[] = [];

async function trackErrors(page: Page, label: string): Promise<void> {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`${label} console: ${msg.text()}`);
    }
  });
}

/** Coordenadas de una carta del tablero 4×4 dentro del canvas lógico 960×600. */
function cardPoint(col: number, row: number): { x: number; y: number } {
  return {
    x: 272 + col * 108 + 46,
    y: 58 + row * 138 + 61,
  };
}

async function clickCard(page: Page, col: number, row: number, touch = false): Promise<void> {
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  check(Boolean(box && box.width > 200 && box.height > 120), 'el canvas debe tener tamaño visible');
  const point = cardPoint(col, row);
  const x = box!.x + (box!.width * point.x) / 960;
  const y = box!.y + (box!.height * point.y) / 600;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function detailText(page: Page): Promise<string> {
  return page.locator('[data-testid="instant-score"] + p').innerText();
}

async function scoreNumber(page: Page): Promise<number> {
  return Number((await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''));
}

try {
  console.log('\n== Catálogo: búsqueda, categoría Familiares y carga diferida ==');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const page = await ctx.newPage();
  await trackErrors(page, 'desktop');
  const requestedAssets: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (/\/assets\/.*\.js(\?|$)/.test(url) || /(MemoriaGalactica|phaser)/i.test(url)) {
      requestedAssets.push(url);
    }
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Memoria Galáctica' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
    'el catálogo debe listar los 22 juegos disponibles',
  );
  const assetsOnHome = [...requestedAssets];
  check(
    !assetsOnHome.some((url) => /MemoriaGalactica|phaser/i.test(url)),
    'el chunk de Memoria Galáctica y Phaser no debe descargarse en la portada',
  );

  const search = page.getByLabel('Buscar juegos');
  await search.fill('galáctica');
  await page.getByRole('button', { name: 'Jugar Memoria Galáctica' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 1,
    'el buscador debe encontrar Memoria Galáctica por su nombre',
  );
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await page.getByRole('button', { name: 'Familiares, 4 juegos' }).click();
  await page.getByRole('button', { name: 'Jugar Memoria Galáctica' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 4,
    'la categoría Familiares debe contener los 4 juegos familiares',
  );
  await page.screenshot({ path: `${SHOTS}/memory-catalog.png` });

  console.log('\n== Memoria Galáctica: tablero, pausa, reinicio y pantalla completa ==');
  await page.getByRole('button', { name: 'Jugar Memoria Galáctica' }).click();
  await page.waitForURL(/\/jugar\/memoria-galactica$/);
  await page.locator('canvas').first().waitFor({ timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check(
    (await page.locator('canvas').count()) === 1,
    'debe existir un único canvas del juego (sin duplicados por StrictMode)',
  );
  check(
    (await page.locator('canvas').first().getAttribute('aria-label'))?.includes('Memoria Galáctica') === true,
    'el canvas debe describir el juego para lectores de pantalla',
  );
  const initialDetail = await detailText(page);
  check(/^0\/8 parejas/.test(initialDetail), 'debe empezar con 0 de 8 parejas');

  // Voltear dos cartas distintas: el resultado puede ser pareja o fallo.
  await clickCard(page, 0, 0);
  await page.waitForTimeout(240);
  await clickCard(page, 1, 0);
  await page.waitForTimeout(520);
  const afterFlipDetail = await detailText(page);
  const afterFlipScore = await scoreNumber(page);
  check(
    /1 fallo|1\/8 parejas/.test(afterFlipDetail),
    `voltear dos cartas debe registrar pareja o fallo (detalle: ${afterFlipDetail})`,
  );
  check(
    afterFlipScore === 100 || afterFlipScore === 0,
    'la puntuación tras la primera pareja debe ser 100 o 0 según coincida',
  );
  await page.screenshot({ path: `${SHOTS}/memory-playing.png` });

  await page.keyboard.press('p');
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor();
  await page.waitForTimeout(200);
  const pausedDetail = await detailText(page);
  await page.waitForTimeout(700);
  check((await detailText(page)) === pausedDetail, 'el temporizador debe detenerse durante la pausa');
  await page.screenshot({ path: `${SHOTS}/memory-pause.png` });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.waitForTimeout(450);
  check((await scoreNumber(page)) === 0, 'reiniciar debe devolver la puntuación a 0');
  check(/^0\/8 parejas/.test(await detailText(page)), 'reiniciar debe vaciar el tablero');
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check((await page.locator('canvas').count()) === 1, 'tras reiniciar debe haber un único canvas activo');

  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(350);
  const fullBox = await page.locator('section[aria-label^="Partida de"]').boundingBox();
  const viewport = page.viewportSize();
  check(
    Boolean(fullBox && viewport && fullBox.width >= viewport.width - 2 && fullBox.height >= viewport.height - 2),
    'el tablero debe ocupar todo el viewport en pantalla completa',
  );
  await page.screenshot({ path: `${SHOTS}/memory-fullscreen.png` });
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
  await page.getByRole('button', { name: 'Pantalla completa' }).waitFor({ timeout: 5000 });
  await ctx.close();

  console.log('\n== Memoria Galáctica: resultado por tiempo agotado y marca local ==');
  const rctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const resultPage = await rctx.newPage();
  await trackErrors(resultPage, 'result');
  await resultPage.clock.install();
  await resultPage.goto(`${BASE}/jugar/memoria-galactica`, { waitUntil: 'networkidle' });
  await resultPage.locator('canvas').first().waitFor({ timeout: 10000 });
  await resultPage.clock.runFor(1000);
  check(/^0\/8 parejas/.test(await detailText(resultPage)), 'el tablero debe permanecer sin parejas');
  await resultPage.clock.runFor(60500);
  const resultDialog = resultPage.getByRole('dialog', { name: '¡Se acabó el tiempo!' });
  await resultDialog.waitFor({ timeout: 10000 });
  await resultDialog.getByText(/Parejas: 0\/8/).waitFor();
  const stored = await resultPage.evaluate(() => {
    const raw = window.localStorage.getItem('gamehub.instant.scores.memoria-galactica');
    return raw ? JSON.parse(raw) : [];
  });
  check(Array.isArray(stored) && stored.length >= 1 && stored[0].score === 0, 'la marca local debe guardarse');
  await resultPage.screenshot({ path: `${SHOTS}/memory-result.png` });
  await resultPage.getByRole('button', { name: 'Jugar otra vez' }).click();
  await resultDialog.waitFor({ state: 'hidden' });
  check((await scoreNumber(resultPage)) === 0, 'jugar otra vez debe reiniciar la puntuación');
  await rctx.close();

  console.log('\n== Memoria Galáctica en móvil: táctil y sin desbordamiento ==');
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mctx.newPage();
  await trackErrors(mobile, 'mobile');
  await mobile.goto(`${BASE}/jugar/memoria-galactica`, { waitUntil: 'networkidle' });
  await mobile.locator('canvas').first().waitFor({ timeout: 10000 });
  check(
    !(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'la página del juego no debe tener scroll horizontal en móvil',
  );
  await clickCard(mobile, 2, 1, true);
  await mobile.waitForTimeout(240);
  await clickCard(mobile, 3, 1, true);
  await mobile.waitForTimeout(520);
  check(
    /1 fallo|1\/8 parejas/.test(await detailText(mobile)),
    'los toques táctiles deben voltear cartas en móvil',
  );
  await mobile.screenshot({ path: `${SHOTS}/memory-mobile.png`, fullPage: true });
  await mctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Memoria Galáctica aprobado.');

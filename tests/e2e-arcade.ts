/**
 * E2E de la plataforma modular y el primer juego Phaser 4:
 * - buscador y filtro de categoría del catálogo;
 * - apertura de Carrera Nube sin sala (carga diferida del chunk de Phaser);
 * - controles de teclado y táctiles, pausa, reinicio, resultado y récord local;
 * - sin errores de JavaScript ni scroll horizontal en móvil.
 *
 * Requiere la API y el frontend levantados (igual que el resto de e2e-*.ts).
 */
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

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

async function trackErrors(page: import('playwright-core').Page, label: string): Promise<void> {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`${label} console: ${msg.text()}`);
    }
  });
}

try {
  console.log('\n== Catálogo: buscador, categoría Arcade y carga diferida ==');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const page = await ctx.newPage();
  await trackErrors(page, 'desktop');
  const requestedAssets: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (/\/assets\/.*\.js(\?|$)/.test(url) || /\/(CarreraNube|RunnerScene|phaser)/i.test(url)) {
      requestedAssets.push(url);
    }
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Tres en raya' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
    'el catálogo debe mostrar los 22 juegos disponibles',
  );
  const assetsOnHome = [...requestedAssets];
  check(
    !assetsOnHome.some((url) => /CarreraNube/i.test(url)),
    'el chunk de Carrera Nube no debe descargarse en la portada',
  );

  const search = page.getByLabel('Buscar juegos');
  await search.fill('nubes');
  await page.getByRole('button', { name: 'Jugar Carrera Nube' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 1,
    'el buscador debe filtrar a un solo resultado',
  );
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await page.getByRole('button', { name: 'Arcade, 2 juegos' }).click();
  await page.getByRole('button', { name: 'Jugar Carrera Nube' }).waitFor();
  await page.getByRole('button', { name: 'Jugar Saltarín Estelar' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 2,
    'la categoría Arcade debe contener Carrera Nube y Saltarín Estelar',
  );
  await page.screenshot({ path: `${SHOTS}/arcade-home-catalog.png` });

  console.log('\n== Carrera Nube: carga bajo demanda y controles ==');
  await page.getByRole('button', { name: 'Jugar Carrera Nube' }).click();
  await page.waitForURL(/\/jugar\/carrera-nube$/);
  await page.locator('canvas').first().waitFor({ timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check(
    (await page.locator('canvas').count()) === 1,
    'debe existir un único canvas del juego (sin duplicados por StrictMode)',
  );
  const canvasBox = await page.locator('canvas').first().boundingBox();
  check(Boolean(canvasBox && canvasBox.width > 200 && canvasBox.height > 120), 'el canvas debe tener tamaño visible');

  await page.waitForTimeout(1000);
  const scoreBefore = Number((await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''));
  check(scoreBefore > 0, 'la puntuación debe empezar a subir con la distancia');
  await page.keyboard.press('Space');
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(280);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('p');
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor();
  await page.screenshot({ path: `${SHOTS}/arcade-pause.png` });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.waitForTimeout(400);
  const scoreAfterRestart = Number(
    (await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''),
  );
  check(scoreAfterRestart < scoreBefore + 25, 'reiniciar debe devolver la puntuación al inicio');

  const resultDialog = page.getByRole('dialog', { name: '¡Buen recorrido!' });
  try {
    await resultDialog.waitFor({ timeout: 40000 });
  } catch {
    const scoreNow = await page.getByTestId('instant-score').innerText().catch(() => 'n/d');
    const detailNow = await page
      .getByTestId('instant-score')
      .locator('xpath=following-sibling::p[1]')
      .innerText()
      .catch(() => 'n/d');
    const pauseVisible = await page.getByRole('heading', { name: 'Partida en pausa' }).count();
    await page.screenshot({ path: `${SHOTS}/arcade-result-failure.png` }).catch(() => undefined);
    throw new Error(
      `Carrera Nube no mostró el resultado tras reiniciar. Puntuación: ${scoreNow} (${detailNow}); pausa visible: ${pauseVisible}; errores JS: ${errors.join(' | ') || 'ninguno'}`,
    );
  }
  await resultDialog.getByText(/Nuevo récord local/i).waitFor();
  const stored = await page.evaluate(() => {
    const raw = window.localStorage.getItem('gamehub.instant.scores.carrera-nube');
    return raw ? JSON.parse(raw) : [];
  });
  check(Array.isArray(stored) && stored.length >= 1 && stored[0].score > 0, 'la marca local debe guardarse');
  await page.screenshot({ path: `${SHOTS}/arcade-result.png` });

  await page.getByRole('button', { name: 'Jugar otra vez' }).click();
  await page.getByRole('dialog', { name: '¡Buen recorrido!' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.waitForTimeout(300);
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check(
    (await page.locator('canvas').count()) === 1,
    'tras reiniciar debe haber un único canvas activo',
  );
  await ctx.close();

  console.log('\n== Carrera Nube en móvil: táctil y sin desbordamiento ==');
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mctx.newPage();
  await trackErrors(mobile, 'mobile');
  await mobile.goto(`${BASE}/jugar/carrera-nube`, { waitUntil: 'networkidle' });
  await mobile.locator('canvas').first().waitFor({ timeout: 10000 });
  check(
    !(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'la página del juego no debe tener scroll horizontal en móvil',
  );
  await mobile.getByRole('button', { name: 'Saltar' }).tap();
  await mobile.waitForTimeout(250);
  await mobile.getByRole('button', { name: 'Mantener para planear' }).tap();
  await mobile.waitForTimeout(400);
  const mobileScore = Number(
    (await mobile.getByTestId('instant-score').innerText()).replace(/\D/g, ''),
  );
  check(mobileScore > 0, 'el juego debe avanzar tras los controles táctiles');
  await mobile.screenshot({ path: `${SHOTS}/arcade-mobile.png`, fullPage: true });
  await mctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Carrera Nube aprobado.');

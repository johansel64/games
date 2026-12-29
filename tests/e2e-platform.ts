/**
 * E2E de Saltarín Estelar (juego instantáneo de plataformas 2D con Phaser 4):
 * catálogo de 22 juegos, Arcade con dos juegos, carga diferida del chunk,
 * salto con teclado/táctil, altura y estrella, pausa, reinicio, pantalla
 * completa, resultado por tiempo agotado con marca local y móvil sin overflow.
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

async function detailText(page: Page): Promise<string> {
  return page.locator('[data-testid="instant-score"] + p').innerText();
}

async function scoreNumber(page: Page): Promise<number> {
  return Number((await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''));
}

async function waitForCanvas(page: Page): Promise<void> {
  await page.locator('canvas').first().waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
}

try {
  console.log('\n== Catálogo: búsqueda, categoría Arcade (2 juegos) y carga diferida ==');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const page = await ctx.newPage();
  await trackErrors(page, 'desktop');
  const requestedAssets: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (/SaltarinEstelar|saltarin-estelar|SaltarinScene|phaser/i.test(url)) requestedAssets.push(url);
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Saltarín Estelar' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
    'el catálogo debe listar los 22 juegos disponibles',
  );
  check(
    !requestedAssets.some((url) => /SaltarinEstelar|saltarin-estelar|SaltarinScene|phaser/i.test(url)),
    'el chunk de Saltarín Estelar y Phaser no debe descargarse en la portada',
  );

  const search = page.getByLabel('Buscar juegos');
  await search.fill('saltarín');
  await page.getByRole('button', { name: 'Jugar Saltarín Estelar' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 1,
    'el buscador debe encontrar Saltarín Estelar',
  );
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await page.getByRole('button', { name: 'Arcade, 2 juegos' }).click();
  await page.getByRole('button', { name: 'Jugar Carrera Nube' }).waitFor();
  await page.getByRole('button', { name: 'Jugar Saltarín Estelar' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 2,
    'la categoría Arcade debe contener Carrera Nube y Saltarín Estelar',
  );
  await page.screenshot({ path: `${SHOTS}/platform-catalog.png` });

  console.log('\n== Saltarín Estelar: salto, estrella, pausa, reinicio y pantalla completa ==');
  await page.getByRole('button', { name: 'Jugar Saltarín Estelar' }).click();
  await page.waitForURL(/\/jugar\/saltarin-estelar$/);
  await waitForCanvas(page);
  check(
    requestedAssets.some((url) => /saltarin/i.test(url)),
    'el chunk de Saltarín Estelar debe cargarse al abrir la ruta',
  );
  const canvas = page.locator('canvas').first();
  check(
    (await canvas.getAttribute('aria-label'))?.includes('Saltarín Estelar') === true,
    'el canvas debe describir el juego para lectores de pantalla',
  );
  const box = await canvas.boundingBox();
  check(Boolean(box && box.width > 200 && box.height > 120), 'el canvas 2D debe tener tamaño visible');
  await page.waitForTimeout(400);
  check(/^0 m · 0 estrellas/.test(await detailText(page)), 'debe empezar a 0 m y sin estrellas');

  // Salto mantenido hasta la primera plataforma (con estrella encima). En CI
  // lentos 420 ms reales pueden ser menos tiempo simulado: mantenemos pulsado
  // hasta recoger la estrella para no depender de la tasa de fotogramas.
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction(
      () => {
        const element = document.querySelector('[data-testid="instant-score"] + p');
        return /1 estrella/.test(element?.textContent ?? '');
      },
      undefined,
      { timeout: 15000 },
    );
  } catch {
    const detailNow = await detailText(page).catch(() => 'n/d');
    await page.screenshot({ path: `${SHOTS}/platform-jump-failure.png` }).catch(() => undefined);
    throw new Error(
      `Saltarín Estelar no recogió la estrella de la primera plataforma. Detalle: ${detailNow}; errores JS: ${errors.join(' | ') || 'ninguno'}`,
    );
  } finally {
    await page.keyboard.up('Space');
  }
  await page.waitForFunction(() => {
    const element = document.querySelector('[data-testid="instant-score"] + p');
    const text = element?.textContent ?? '';
    return /[1-9]\d* m/.test(text) && /1 estrella/.test(text);
  });
  const afterJumpDetail = await detailText(page);
  check(/[1-9]\d* m/.test(afterJumpDetail), `el salto debe ganar altura (detalle: ${afterJumpDetail})`);
  check(/1 estrella/.test(afterJumpDetail), 'la estrella de la primera plataforma debe recogerse');
  check((await scoreNumber(page)) > 0, 'la puntuación debe subir con la altura y la estrella');
  await page.screenshot({ path: `${SHOTS}/platform-playing.png` });

  await page.keyboard.press('p');
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor();
  await page.waitForTimeout(200);
  const pausedDetail = await detailText(page);
  await page.waitForTimeout(700);
  check((await detailText(page)) === pausedDetail, 'el temporizador debe detenerse durante la pausa');
  await page.screenshot({ path: `${SHOTS}/platform-pause.png` });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.waitForFunction(() => {
    const element = document.querySelector('[data-testid="instant-score"] + p');
    return Boolean(element && /^0 m · 0 estrellas/.test(element.textContent ?? ''));
  });
  await page.waitForTimeout(300);
  check((await scoreNumber(page)) === 0, 'reiniciar debe devolver la puntuación a 0');
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check((await page.locator('canvas').count()) === 1, 'tras reiniciar debe haber un único canvas activo');

  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(400);
  const fullBox = await page.locator('section[aria-label^="Partida de"]').boundingBox();
  const viewport = page.viewportSize();
  check(
    Boolean(fullBox && viewport && fullBox.width >= viewport.width - 2 && fullBox.height >= viewport.height - 2),
    'el escenario de plataformas debe ocupar todo el viewport en pantalla completa',
  );
  await page.screenshot({ path: `${SHOTS}/platform-fullscreen.png` });
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
  await page.getByRole('button', { name: 'Pantalla completa' }).waitFor({ timeout: 5000 });
  await ctx.close();

  console.log('\n== Saltarín Estelar: resultado por tiempo agotado y marca local ==');
  const rctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const resultPage = await rctx.newPage();
  await trackErrors(resultPage, 'result');
  await resultPage.clock.install();
  await resultPage.goto(`${BASE}/jugar/saltarin-estelar`, { waitUntil: 'networkidle' });
  await resultPage.locator('canvas').first().waitFor({ timeout: 15000 });
  await resultPage.clock.runFor(1000);
  check(/^0 m · 0 estrellas/.test(await detailText(resultPage)), 'debe permanecer en el suelo sin saltar');
  await resultPage.clock.runFor(60500);
  const resultDialog = resultPage.getByRole('dialog', { name: '¡Se acabó el tiempo!' });
  await resultDialog.waitFor({ timeout: 15000 });
  await resultDialog.getByText(/Altura: 0 m/).waitFor();
  await resultDialog.getByText(/Estrellas: 0/).waitFor();
  const stored = await resultPage.evaluate(() => {
    const raw = window.localStorage.getItem('gamehub.instant.scores.saltarin-estelar');
    return raw ? JSON.parse(raw) : [];
  });
  check(Array.isArray(stored) && stored.length >= 1 && stored[0].score === 0, 'la marca local debe guardarse');
  await resultPage.screenshot({ path: `${SHOTS}/platform-result.png` });
  await resultPage.getByRole('button', { name: 'Jugar otra vez' }).click();
  await resultDialog.waitFor({ state: 'hidden' });
  check((await scoreNumber(resultPage)) === 0, 'jugar otra vez debe reiniciar la puntuación');
  await rctx.close();

  console.log('\n== Saltarín Estelar en móvil: táctil y sin desbordamiento ==');
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mctx.newPage();
  await trackErrors(mobile, 'mobile');
  await mobile.goto(`${BASE}/jugar/saltarin-estelar`, { waitUntil: 'networkidle' });
  await waitForCanvas(mobile);
  check(
    !(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'la página del juego no debe tener scroll horizontal en móvil',
  );
  const jumpButton = mobile.getByRole('button', { name: 'Saltar', exact: true });
  await jumpButton.waitFor();
  await jumpButton.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: 1,
  });
  await mobile.waitForTimeout(420);
  await jumpButton.dispatchEvent('pointerup', {
    pointerType: 'touch',
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: 0,
  });
  await mobile.waitForFunction(() => {
    const element = document.querySelector('[data-testid="instant-score"] + p');
    return /[1-9]\d* m/.test(element?.textContent ?? '');
  });
  check((await scoreNumber(mobile)) > 0, 'el botón táctil Saltar debe impulsar al personaje');
  await mobile.screenshot({ path: `${SHOTS}/platform-mobile.png`, fullPage: true });
  await mctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Saltarín Estelar aprobado.');

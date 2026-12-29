/**
 * E2E de Diana Cósmica 3D (juego instantáneo 3D con Three.js + Rapier):
 * catálogo de 22 juegos, Mundo 3D con dos juegos, carga diferida del chunk,
 * apuntado y lanzamiento con ratón/teclado/táctil, pausa, reinicio, pantalla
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

async function waitForReady(page: Page): Promise<void> {
  await page.locator('canvas').first().waitFor({ timeout: 15000 });
  await page.getByText('Diana 3D lista', { exact: false }).waitFor({ state: 'attached', timeout: 20000 });
}

async function detailText(page: Page): Promise<string> {
  return page.locator('[data-testid="instant-score"] + p').innerText();
}

async function scoreNumber(page: Page): Promise<number> {
  return Number((await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''));
}

try {
  console.log('\n== Catálogo: búsqueda, categoría Mundo 3D (2 juegos) y carga diferida ==');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const page = await ctx.newPage();
  await trackErrors(page, 'desktop');
  const requestedAssets: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (/DianaCosmica|diana-cosmica|dianaCosmicaEngine/i.test(url)) requestedAssets.push(url);
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Diana Cósmica 3D' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
    'el catálogo debe listar los 22 juegos disponibles',
  );
  check(
    requestedAssets.length === 0,
    'el chunk de Diana Cósmica 3D no debe descargarse en la portada',
  );

  const search = page.getByLabel('Buscar juegos');
  await search.fill('diana');
  await page.getByRole('button', { name: 'Jugar Diana Cósmica 3D' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 1,
    'el buscador debe encontrar Diana Cósmica 3D',
  );
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await page.getByRole('button', { name: 'Mundo 3D, 2 juegos' }).click();
  await page.getByRole('button', { name: 'Jugar Circuito Neón 3D' }).waitFor();
  await page.getByRole('button', { name: 'Jugar Diana Cósmica 3D' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 2,
    'la categoría Mundo 3D debe contener Circuito Neón 3D y Diana Cósmica 3D',
  );
  await page.screenshot({ path: `${SHOTS}/diana-catalog.png` });

  console.log('\n== Diana Cósmica 3D: WebGL/Rapier, disparo, pausa, reinicio y pantalla completa ==');
  await page.getByRole('button', { name: 'Jugar Diana Cósmica 3D' }).click();
  await page.waitForURL(/\/jugar\/diana-cosmica$/);
  await waitForReady(page);
  check(
    requestedAssets.some((url) => /DianaCosmica|dianaCosmicaEngine/i.test(url)),
    'el chunk de Diana Cósmica 3D debe cargarse al abrir la ruta',
  );
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check((await page.locator('canvas').count()) === 1, 'debe haber un único canvas WebGL');
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  check(Boolean(box && box.width > 200 && box.height > 120), 'el canvas 3D debe tener tamaño visible');
  check(
    (await canvas.getAttribute('aria-label'))?.includes('Diana Cósmica 3D') === true,
    'el canvas debe describir el juego para lectores de pantalla',
  );

  await page.waitForTimeout(800);
  check(/^0 dianas/.test(await detailText(page)), 'debe empezar con 0 dianas');

  // Clic de ratón: apunta y lanza en el mismo gesto.
  await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
  await page.waitForTimeout(420);
  const afterClickDetail = await detailText(page);
  check(/1 tiro/.test(afterClickDetail), `el clic debe lanzar una esfera (detalle: ${afterClickDetail})`);
  check((await scoreNumber(page)) >= 0, 'la puntuación debe ser un número no negativo');

  // Espacio lanza otra esfera tras el enfriamiento.
  await page.keyboard.press('Space');
  await page.waitForTimeout(420);
  check(/2 tiros/.test(await detailText(page)), 'Espacio debe lanzar una segunda esfera');
  await page.screenshot({ path: `${SHOTS}/diana-playing.png` });

  await page.keyboard.press('p');
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor();
  await page.waitForTimeout(200);
  const pausedDetail = await detailText(page);
  await page.waitForTimeout(700);
  check((await detailText(page)) === pausedDetail, 'el temporizador debe detenerse durante la pausa');
  await page.screenshot({ path: `${SHOTS}/diana-pause.png` });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.waitForFunction(() => {
    const element = document.querySelector('[data-testid="instant-score"] + p');
    return Boolean(element && /^0 dianas/.test(element.textContent ?? ''));
  });
  await page.waitForTimeout(300);
  check((await scoreNumber(page)) === 0, 'reiniciar debe devolver la puntuación a 0');
  check(!/tiro/.test(await detailText(page)), 'reiniciar debe limpiar el contador de tiros');
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check((await page.locator('canvas').count()) === 1, 'tras reiniciar debe haber un único canvas WebGL');

  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(450);
  const fullBox = await page.locator('section[aria-label^="Partida de"]').boundingBox();
  const viewport = page.viewportSize();
  check(
    Boolean(fullBox && viewport && fullBox.width >= viewport.width - 2 && fullBox.height >= viewport.height - 2),
    'el escenario 3D debe ocupar todo el viewport en pantalla completa',
  );
  await page.screenshot({ path: `${SHOTS}/diana-fullscreen.png` });
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
  await page.getByRole('button', { name: 'Pantalla completa' }).waitFor({ timeout: 5000 });
  await ctx.close();

  console.log('\n== Diana Cósmica 3D: resultado por tiempo agotado y marca local ==');
  const rctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const resultPage = await rctx.newPage();
  await trackErrors(resultPage, 'result');
  await resultPage.clock.install();
  await resultPage.goto(`${BASE}/jugar/diana-cosmica`, { waitUntil: 'networkidle' });
  await waitForReady(resultPage);
  await resultPage.clock.runFor(900);
  check(/^0 dianas/.test(await detailText(resultPage)), 'el tablero debe permanecer sin dianas derribadas');
  await resultPage.clock.runFor(45500);
  const resultDialog = resultPage.getByRole('dialog', { name: '¡Se acabó el tiempo!' });
  await resultDialog.waitFor({ timeout: 15000 });
  await resultDialog.getByText(/Dianas: 0/).waitFor();
  await resultDialog.getByText(/Precisión: 0 %/).waitFor();
  const stored = await resultPage.evaluate(() => {
    const raw = window.localStorage.getItem('gamehub.instant.scores.diana-cosmica');
    return raw ? JSON.parse(raw) : [];
  });
  check(Array.isArray(stored) && stored.length >= 1 && stored[0].score === 0, 'la marca local debe guardarse');
  await resultPage.screenshot({ path: `${SHOTS}/diana-result.png` });
  await resultPage.getByRole('button', { name: 'Jugar otra vez' }).click();
  await resultDialog.waitFor({ state: 'hidden' });
  check((await scoreNumber(resultPage)) === 0, 'jugar otra vez debe reiniciar la puntuación');
  await rctx.close();

  console.log('\n== Diana Cósmica 3D en móvil: táctil y sin desbordamiento ==');
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mctx.newPage();
  await trackErrors(mobile, 'mobile');
  await mobile.goto(`${BASE}/jugar/diana-cosmica`, { waitUntil: 'networkidle' });
  await waitForReady(mobile);
  check(
    !(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'la página del juego no debe tener scroll horizontal en móvil',
  );
  const mobileCanvas = mobile.locator('canvas').first();
  const mobileBox = await mobileCanvas.boundingBox();
  check(Boolean(mobileBox && mobileBox.width > 200 && mobileBox.height > 120), 'el canvas debe verse en móvil');
  await mobile.touchscreen.tap(mobileBox!.x + mobileBox!.width * 0.5, mobileBox!.y + mobileBox!.height * 0.45);
  await mobile.waitForFunction(() => {
    const element = document.querySelector('[data-testid="instant-score"] + p');
    return /1 tiro/.test(element?.textContent ?? '');
  });
  let buttonFired = false;
  for (let attempt = 0; attempt < 5 && !buttonFired; attempt++) {
    await mobile.getByRole('button', { name: 'Lanzar esfera' }).tap();
    buttonFired = await mobile
      .waitForFunction(
        () => {
          const element = document.querySelector('[data-testid="instant-score"] + p');
          return /2 tiros/.test(element?.textContent ?? '');
        },
        undefined,
        { timeout: 700 },
      )
      .then(() => true)
      .catch(() => false);
  }
  check(buttonFired, 'tocar la diana y el botón Lanzar deben disparar en móvil');
  check(/2 tiros/.test(await detailText(mobile)), 'el botón Lanzar debe registrar el segundo tiro en móvil');
  await mobile.screenshot({ path: `${SHOTS}/diana-mobile.png`, fullPage: true });
  await mctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Diana Cósmica 3D aprobado.');

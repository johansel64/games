/**
 * E2E del primer juego 3D (Three.js + Rapier): Circuito Neón 3D.
 * Cubre buscador/categoría Mundo 3D, carga diferida del chunk del motor,
 * controles de teclado y táctiles, pausa, reinicio, resultado y récord local.
 * Requiere API y frontend levantados (igual que el resto de e2e-*.ts).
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

async function waitForReady(page: import('playwright-core').Page): Promise<void> {
  await page.locator('canvas').first().waitFor({ timeout: 15000 });
  await page.getByText('Circuito 3D listo', { exact: false }).waitFor({ state: 'attached', timeout: 20000 });
}

try {
  console.log('\n== Catálogo: Mundo 3D y carga diferida del chunk de Three/Rapier ==');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const page = await ctx.newPage();
  await trackErrors(page, 'desktop');
  const requestedAssets: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (/CircuitoNeon|circuitoNeonEngine|rapier/i.test(url)) requestedAssets.push(url);
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Circuito Neón 3D' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
    'el catálogo debe listar los 22 juegos disponibles',
  );
  check(
    !requestedAssets.some((url) => /CircuitoNeon|circuitoNeonEngine/i.test(url)),
    'el motor 3D no debe descargarse en la portada',
  );

  const search = page.getByLabel('Buscar juegos');
  await search.fill('neon');
  await page.getByRole('button', { name: 'Jugar Circuito Neón 3D' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 1,
    'el buscador debe encontrar Circuito Neón 3D sin acento',
  );
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await page.getByRole('button', { name: /^Mundo 3D, 2 juegos/ }).click();
  await page.getByRole('button', { name: 'Jugar Circuito Neón 3D' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 2,
    'la categoría Mundo 3D debe contener Circuito Neón 3D y Diana Cósmica 3D',
  );
  await page.screenshot({ path: `${SHOTS}/neon-home-catalog.png` });

  console.log('\n== Circuito Neón 3D: WebGL, Rapier y controles ==');
  await page.getByRole('button', { name: 'Jugar Circuito Neón 3D' }).click();
  await page.waitForURL(/\/jugar\/circuito-neon$/);
  await waitForReady(page);
  check(
    requestedAssets.some((url) => /CircuitoNeon|circuitoNeonEngine/i.test(url)),
    'el chunk del juego 3D debe cargarse al abrir la ruta',
  );
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check((await page.locator('canvas').count()) === 1, 'debe haber un único canvas WebGL');
  const box = await page.locator('canvas').first().boundingBox();
  check(Boolean(box && box.width > 200 && box.height > 120), 'el canvas 3D debe tener tamaño visible');

  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  const fullBox = await page.locator('section[aria-label^="Partida de"]').boundingBox();
  const viewport = page.viewportSize();
  check(
    Boolean(fullBox && viewport && fullBox.width >= viewport.width - 2 && fullBox.height >= viewport.height - 2),
    'la pantalla completa debe ocupar todo el viewport',
  );
  await page.screenshot({ path: `${SHOTS}/neon-fullscreen.png` });
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
  await page.getByRole('button', { name: 'Pantalla completa' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(300);

  // La prueba de pantalla completa consume tiempo real mientras el circuito avanza:
  // reiniciamos antes de medir y pulsar controles para que el primer muro (que llega
  // a los ~4,3 s) no provoque un choque aleatorio antes de la pausa.
  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.waitForTimeout(550);
  const scoreBefore = Number((await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''));
  check(scoreBefore > 0, 'la puntuación 3D debe empezar a subir con la distancia');
  await page.screenshot({ path: `${SHOTS}/neon-playing.png` });

  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(180);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.press('p');
  try {
    await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor({ timeout: 10000 });
  } catch {
    const scoreNow = await page.getByTestId('instant-score').innerText().catch(() => 'n/d');
    const resultVisible = await page.getByRole('dialog', { name: '¡Buen circuito!' }).count();
    await page.screenshot({ path: `${SHOTS}/neon-pause-failure.png` }).catch(() => undefined);
    throw new Error(
      `Circuito Neón no mostró la pausa con la tecla P. Puntuación: ${scoreNow}; resultado visible: ${resultVisible}; errores JS: ${errors.join(' | ') || 'ninguno'}`,
    );
  }
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('heading', { name: 'Partida en pausa' }).waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: 'Reiniciar partida' }).click();
  await page.waitForTimeout(700);
  const scoreAfterRestart = Number(
    (await page.getByTestId('instant-score').innerText()).replace(/\D/g, ''),
  );
  check(scoreAfterRestart < scoreBefore + 25, 'reiniciar debe devolver la puntuación al inicio');

  const resultDialog = page.getByRole('dialog', { name: '¡Buen circuito!' });
  try {
    await resultDialog.waitFor({ timeout: 40000 });
  } catch {
    const scoreNow = await page.getByTestId('instant-score').innerText().catch(() => 'n/d');
    await page.screenshot({ path: `${SHOTS}/neon-result-failure.png` }).catch(() => undefined);
    throw new Error(
      `Circuito Neón no mostró el resultado tras reiniciar. Puntuación: ${scoreNow}; errores JS: ${errors.join(' | ') || 'ninguno'}`,
    );
  }
  await resultDialog.getByText(/Nuevo récord local/i).waitFor();
  const stored = await page.evaluate(() => {
    const raw = window.localStorage.getItem('gamehub.instant.scores.circuito-neon');
    return raw ? JSON.parse(raw) : [];
  });
  check(Array.isArray(stored) && stored.length >= 1 && stored[0].score > 0, 'la marca local 3D debe guardarse');
  await page.screenshot({ path: `${SHOTS}/neon-result.png` });

  await page.getByRole('button', { name: 'Jugar otra vez' }).click();
  await page.getByRole('dialog', { name: '¡Buen circuito!' }).waitFor({ state: 'hidden' });
  await waitForReady(page);
  await page.waitForFunction(() => document.querySelectorAll('canvas').length === 1);
  check((await page.locator('canvas').count()) === 1, 'tras reiniciar debe haber un único canvas 3D');
  await ctx.close();

  console.log('\n== Circuito Neón 3D en móvil: táctil y sin desbordamiento ==');
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mctx.newPage();
  await trackErrors(mobile, 'mobile');
  await mobile.goto(`${BASE}/jugar/circuito-neon`, { waitUntil: 'networkidle' });
  await waitForReady(mobile);
  check(
    !(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'la página 3D no debe tener scroll horizontal en móvil',
  );
  await mobile.getByRole('button', { name: 'Mover a la derecha' }).tap();
  await mobile.getByRole('button', { name: 'Saltar' }).tap();
  await mobile.waitForTimeout(600);
  const mobileScore = Number(
    (await mobile.getByTestId('instant-score').innerText()).replace(/\D/g, ''),
  );
  check(mobileScore > 0, 'el juego 3D debe avanzar tras los controles táctiles');
  await mobile.screenshot({ path: `${SHOTS}/neon-mobile.png`, fullPage: true });
  await mctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Circuito Neón 3D aprobado.');

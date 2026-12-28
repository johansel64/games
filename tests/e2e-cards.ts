/**
 * E2E de Veintiuno Familiar (juego de cartas instantáneo en React):
 * búsqueda en catálogo, partida contra la banca, cobro de sesión, marca local,
 * pantalla completa y móvil sin desbordamiento.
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

async function finishHand(page: import('playwright-core').Page): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const hitButton = page.getByRole('button', { name: 'Pedir carta' });
    if ((await hitButton.count()) === 0 || !(await hitButton.isVisible())) break;
    await hitButton.click();
    await page.waitForTimeout(120);
  }
}

try {
  console.log('\n== Catálogo: Veintiuno Familiar ==');
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  const page = await ctx.newPage();
  await trackErrors(page, 'desktop');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Veintiuno Familiar' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
    'el catálogo debe listar los 22 juegos disponibles',
  );
  const search = page.getByLabel('Buscar juegos');
  await search.fill('veintiuno');
  await page.getByRole('button', { name: 'Jugar Veintiuno Familiar' }).waitFor();
  check(
    (await page.getByRole('button', { name: /^Jugar / }).count()) === 1,
    'el buscador debe encontrar Veintiuno Familiar por su nombre',
  );
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await page.getByRole('button', { name: 'Jugar Veintiuno Familiar' }).click();
  await page.waitForURL(/\/jugar\/veintiuno-familiar$/);
  await page.getByRole('button', { name: 'Pedir carta' }).or(page.getByRole('button', { name: 'Siguiente mano' })).first().waitFor();

  console.log('\n== Veintiuno Familiar: mano, cobro y récord local ==');
  const tableAria = page.locator('section[aria-label^="Partida de"]');
  check((await tableAria.count()) === 1, 'debe existir la mesa de juego');
  await page.screenshot({ path: `${SHOTS}/cards-playing.png` });

  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(350);
  const fullBox = await page.locator('section[aria-label^="Partida de"]').boundingBox();
  const viewport = page.viewportSize();
  check(
    Boolean(fullBox && viewport && fullBox.width >= viewport.width - 2 && fullBox.height >= viewport.height - 2),
    'la mesa de cartas debe ocupar todo el viewport en pantalla completa',
  );
  await page.screenshot({ path: `${SHOTS}/cards-fullscreen.png` });
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
  await page.getByRole('button', { name: 'Pantalla completa' }).waitFor({ timeout: 5000 });

  await finishHand(page);
  await page.getByRole('button', { name: 'Cobrar y terminar' }).waitFor();
  await page.getByRole('button', { name: 'Cobrar y terminar' }).click();
  const dialog = page.getByRole('dialog', { name: '¡Sesión terminada!' });
  await dialog.waitFor({ timeout: 5000 });
  await dialog.getByText(/fichas/i).first().waitFor();
  const stored = await page.evaluate(() => {
    const raw = window.localStorage.getItem('gamehub.instant.scores.veintiuno-familiar');
    return raw ? JSON.parse(raw) : [];
  });
  check(Array.isArray(stored) && stored.length >= 1 && stored[0].score > 0, 'la marca local de cartas debe guardarse');
  await page.screenshot({ path: `${SHOTS}/cards-result.png` });
  await page.getByRole('button', { name: 'Jugar otra vez' }).click();
  await page.getByRole('dialog', { name: '¡Sesión terminada!' }).waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: 'Pedir carta' })
    .or(page.getByRole('button', { name: 'Siguiente mano' }))
    .first()
    .waitFor();
  await ctx.close();

  console.log('\n== Veintiuno Familiar en móvil ==');
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mctx.newPage();
  await trackErrors(mobile, 'mobile');
  await mobile.goto(`${BASE}/jugar/veintiuno-familiar`, { waitUntil: 'networkidle' });
  await mobile.getByRole('button', { name: 'Pedir carta' }).or(mobile.getByRole('button', { name: 'Siguiente mano' })).first().waitFor();
  check(
    !(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'Veintiuno Familiar no debe tener scroll horizontal en móvil',
  );
  const hitButton = mobile.getByRole('button', { name: 'Pedir carta' });
  if ((await hitButton.count()) > 0 && (await hitButton.isVisible())) {
    await hitButton.tap();
    await mobile.waitForTimeout(300);
  }
  await mobile.screenshot({ path: `${SHOTS}/cards-mobile.png`, fullPage: true });
  await mctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Veintiuno Familiar aprobado.');

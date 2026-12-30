/**
 * E2E de Buscaminas en solitario: al pisar una mina la partida debe terminar
 * como derrota (nunca como victoria), con mensaje y fila de resultado acordes.
 * Requiere API y frontend levantados.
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

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`console: ${msg.text()}`);
    }
  });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Jugar Buscaminas', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Tu apodo').fill('MinaSolo');
  await page.getByRole('radio', { name: 'Zorro' }).click();
  await page.getByRole('button', { name: /Crear sala y jugar/ }).click();
  await page.waitForURL(/\/sala\/[A-Z0-9]{6}$/);
  await page.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();

  await page.getByRole('button', { name: /Empezar partida/ }).click();
  const grid = page.getByRole('grid', { name: /Tablero de Buscaminas/ });
  await grid.waitFor({ timeout: 10000 });

  console.log('\n== Buscaminas en solitario: pisar una mina es derrota ==');
  const title = page.locator('#results-title');
  const enabledCells = grid.locator('button[role="gridcell"]:not([disabled])');

  // Revela casillas hasta que explote una mina (como mucho se abre todo el tablero).
  for (let step = 0; step < 260; step++) {
    if (await title.isVisible().catch(() => false)) break;
    if ((await enabledCells.count()) > 0) {
      await enabledCells.first().click({ timeout: 5000 }).catch(() => undefined);
    }
    await page.waitForTimeout(140);
  }

  await title.waitFor({ timeout: 15000 });
  const headline = (await title.innerText()).trim();
  check(/perdiste/i.test(headline), `el título debe indicar derrota (recibido: «${headline}»)`);
  check(!/ganaste/i.test(headline), `el título de derrota no puede decir «Ganaste» (recibido: «${headline}»)`);

  const dialog = page.getByRole('dialog').filter({ has: title });
  const dialogText = await dialog.innerText();
  check(/Pisaste una mina/i.test(dialogText), 'el panel debe explicar que se pisó una mina');
  check(/Perdió/i.test(dialogText), 'la fila del resultado debe indicar «Perdió»');
  check(!/Ganaste|Ganó/i.test(dialogText), 'el panel de derrota no debe contener textos de victoria');

  await page.screenshot({ path: `${SHOTS}/minesweeper-solo-loss.png`, fullPage: true });
  await ctx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de Buscaminas (derrota en solitario) aprobado.');

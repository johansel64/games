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

const browser = await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH, headless: true } : { channel: 'chrome', headless: true });
const errors: string[] = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) errors.push(`console: ${msg.text()}`);
});

console.log('1. Home: filtros y modal de creación');
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'Jugar Tres en raya' }).waitFor();
await page.screenshot({ path: `${SHOTS}/home-hero-desktop.png` });
await page.getByRole('button', { name: /^Fiesta y reuniones/ }).click();
check((await page.getByRole('button', { name: /^Jugar / }).count()) === 5, 'Filtro Fiesta y reuniones debe mostrar 5 juegos');
check((await page.getByRole('button', { name: 'Jugar Bingo familiar' }).count()) === 1, 'Bingo debe estar en Fiesta y reuniones');
check((await page.getByRole('button', { name: 'Jugar Charadas' }).count()) === 1, 'Charadas debe estar en Fiesta y reuniones');
check((await page.getByRole('button', { name: 'Jugar Tres en raya' }).count()) === 0, 'Tres en raya no debe estar en Fiesta y reuniones');
await page.getByRole('button', { name: /^Fiesta y reuniones/ }).click();
await page.getByRole('button', { name: /^Todos/ }).click();
check((await page.getByRole('button', { name: /^Jugar / }).count()) === 14, 'Todos debe mostrar 14 juegos');

await page.getByRole('button', { name: 'Crear sala', exact: true }).first().click();
const dialog = page.getByRole('dialog');
await dialog.getByRole('heading', { name: '¿A qué quieres jugar?' }).waitFor();
await page.screenshot({ path: `${SHOTS}/create-modal-step1.png` });
await dialog.getByRole('button', { name: /Tres en raya/ }).click();
await dialog.getByRole('heading', { name: 'Prepara tu sala' }).waitFor();
await dialog.getByText('Juego elegido').waitFor();
await dialog.getByRole('button', { name: 'Cambiar' }).click();
await dialog.getByRole('heading', { name: '¿A qué quieres jugar?' }).waitFor();
await dialog.getByRole('button', { name: 'Cerrar' }).click();
await dialog.waitFor({ state: 'hidden' });

console.log('2. Unirse con código manual y código inexistente');
await page.getByRole('button', { name: 'Unirme con un código' }).click();
await page.waitForURL(/\/unirse$/);
await page.getByRole('heading', { name: 'Unirme a una sala' }).waitFor();
const codeInput = page.getByLabel('Código de sala');
check(await page.getByRole('button', { name: 'Buscar sala' }).isDisabled(), 'Buscar debe estar deshabilitado con código incompleto');
await codeInput.fill('zzzzzz');
await page.getByRole('button', { name: 'Buscar sala' }).click();
await page.waitForURL(/\/unirse\/ZZZZZZ$/);
await page.getByRole('heading', { name: 'No encontramos esa sala' }).waitFor({ timeout: 6000 });
await page.screenshot({ path: `${SHOTS}/join-not-found.png` });
await page.getByRole('link', { name: 'Probar otro código' }).click();
await page.waitForURL(/\/unirse$/);
await page.screenshot({ path: `${SHOTS}/join-code-entry.png` });

console.log('3. Móvil: hero y modal');
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const m = await mctx.newPage();
m.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
await m.goto(BASE, { waitUntil: 'networkidle' });
await m.getByRole('button', { name: 'Jugar Tres en raya' }).waitFor();
const overflow = await m.evaluate(() => document.body.scrollWidth > window.innerWidth);
check(!overflow, 'Home móvil no debe tener scroll horizontal');
await m.screenshot({ path: `${SHOTS}/home-hero-mobile.png` });
await m.getByRole('button', { name: /^Jugar Cuatro en línea/ }).click();
const mDialog = m.getByRole('dialog');
await mDialog.getByRole('heading', { name: 'Prepara tu sala' }).waitFor();
await m.screenshot({ path: `${SHOTS}/create-modal-mobile.png` });
await mDialog.getByRole('button', { name: 'Cerrar' }).click();

await mctx.close();
await ctx.close();
await browser.close();
console.log('Errores:', errors.length ? errors : 'ninguno');
if (errors.length) process.exit(1);

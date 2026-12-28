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
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) errors.push(`[${label}] console: ${msg.text()}`);
  });
  return { ctx, page };
}

async function createViaUi(page: Page, gameName: string, nickname: string, avatar: string): Promise<string> {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Jugar ${gameName}`, exact: true }).click();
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

try {
  console.log('1. Invitado sale por su cuenta y el anfitrión lo ve desaparecer');
  const host = (await newPage('host')).page;
  const guest1 = (await newPage('guest1', true)).page;
  const guest2 = (await newPage('guest2')).page;
  const code = await createViaUi(host, 'Memoria', 'Olga', 'Gato');
  await joinViaUi(guest1, code, 'Paco', 'Perro');
  await host.getByText('Paco', { exact: true }).first().waitFor({ timeout: 8000 });
  await guest1.getByRole('button', { name: 'Salir', exact: true }).click();
  await guest1.getByRole('dialog').filter({ hasText: '¿Salir de la sala?' }).getByRole('button', { name: 'Salir de la sala' }).click();
  await guest1.waitForURL(`${BASE}/`, { timeout: 8000 });
  await host.getByText('Paco', { exact: true }).first().waitFor({ state: 'detached', timeout: 8000 });

  console.log('2. Anfitrión expulsa a un invitado');
  await joinViaUi(guest2, code, 'Rita', 'Rana');
  await host.getByText('Rita', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: 'Expulsar a Rita de la sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Expulsar a Rita?' }).getByRole('button', { name: 'Expulsar' }).click();
  await host.getByText('Rita', { exact: true }).first().waitFor({ state: 'detached', timeout: 8000 });
  await guest2.getByRole('heading', { name: 'Te quedaste fuera de la sala' }).waitFor({ timeout: 8000 });
  await guest2.screenshot({ path: `${SHOTS}/kicked-guest.png` });

  console.log('3. Cerrar sala desde el menú');
  await host.getByRole('button', { name: /Opciones/ }).click();
  await host.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 8000 });

  console.log('4. Reconexión tras recargar en partida y rechazo de ingreso tardío');
  const host2 = (await newPage('host2')).page;
  const guestA = (await newPage('guestA')).page;
  const late = (await newPage('late', true)).page;
  const code2 = await createViaUi(host2, 'Tres en raya', 'Sofía', 'Zorro');
  await joinViaUi(guestA, code2, 'Teo', 'Panda');
  await host2.getByText('Teo', { exact: true }).first().waitFor({ timeout: 8000 });
  await host2.getByRole('button', { name: /Empezar partida/ }).click();
  await host2.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor();
  await guestA.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor();

  // Recargar al invitado: debe reconectarse con su token y seguir en la partida.
  await guestA.reload({ waitUntil: 'networkidle' });
  await guestA.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor({ timeout: 8000 });
  check((await guestA.getByRole('button', { name: 'Salir', exact: true }).count()) === 1, 'Sigue siendo invitado tras recargar');
  await guestA.getByRole('gridcell', { name: /Casilla 1, libre/ }).waitFor();
  await guestA.screenshot({ path: `${SHOTS}/reconnect-guest-mobile.png` });

  // Un invitado nuevo no puede entrar cuando la partida ya comenzó.
  await late.goto(`${BASE}/unirse/${code2}`, { waitUntil: 'networkidle' });
  await late.getByText(/La partida ya comenzó/).first().waitFor({ timeout: 6000 });
  await late.getByLabel('Tu apodo').fill('Tarde');
  await late.getByRole('button', { name: /Volver a entrar/ }).click();
  const lateAlert = late.getByRole('alert');
  await lateAlert.waitFor({ timeout: 6000 });
  const alertText = (await lateAlert.innerText()).trim();
  check(alertText.includes('La partida ya comenzó'), `alerta de ingreso tardío: ${alertText}`);
  await late.screenshot({ path: `${SHOTS}/join-in-progress-mobile.png` });

  await host2.getByRole('button', { name: /Opciones/ }).click();
  await host2.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await host2.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host2.waitForURL(`${BASE}/`, { timeout: 8000 });
  await guestA.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });

  await host.context().close();
  await guest1.context().close();
  await guest2.context().close();
  await host2.context().close();
  await guestA.context().close();
  await late.context().close();
  console.log('\nFlujos sociales y reconexión completados.');
  console.log('Errores no esperados:', errors.length ? errors : 'ninguno');
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

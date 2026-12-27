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

function watch(page: Page, label: string) {
  page.on('pageerror', (err) => errors.push(`[${label}] pageerror: ${err.message}`));
  page.on('console', (msg) => {
    // Los 410 de "sala cerrada" son respuestas esperadas del sondeo.
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(`[${label}] console: ${msg.text()}`);
    }
  });
}

try {
  const hostCtx: BrowserContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const guestCtx: BrowserContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();
  watch(host, 'host');
  watch(guest, 'guest');

  console.log('1. Home → crear sala de tres en raya');
  await host.goto(BASE, { waitUntil: 'networkidle' });
  await host.getByRole('button', { name: 'Jugar Tres en raya' }).click();
  await host.getByRole('dialog').waitFor();
  await host.getByLabel('Tu apodo').fill('Mamá');
  await host.getByRole('radio', { name: 'Zorro' }).click();
  await host.getByRole('button', { name: /Crear sala y jugar/ }).click();
  await host.waitForURL(/\/sala\/[A-Z0-9]{6}$/);
  const code = host.url().split('/').pop()!;
  console.log('   sala:', code);
  await host.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/lobby-host.png`, fullPage: true });

  const waHref = await host.getByRole('link', { name: /Compartir por WhatsApp/ }).getAttribute('href');
  check(
    Boolean(waHref && waHref.startsWith('https://wa.me/?text=') && decodeURIComponent(waHref).includes(`/unirse/${code}`)),
    `enlace de WhatsApp inválido: ${waHref}`,
  );
  await host.getByRole('button', { name: 'Copiar enlace' }).click();
  await host.getByRole('button', { name: '¡Enlace copiado!' }).waitFor({ timeout: 4000 });
  const clipLink = await host.evaluate(() => navigator.clipboard.readText());
  check(clipLink.endsWith(`/unirse/${code}`), `portapapeles debía tener el enlace: ${clipLink}`);
  await host.getByRole('button', { name: 'Copiar código de la sala' }).click();
  await host.getByText('Código copiado.').waitFor({ timeout: 4000 });
  const clipCode = await host.evaluate(() => navigator.clipboard.readText());
  check(clipCode === code, `portapapeles debía tener el código ${code}: ${clipCode}`);

  console.log('2. Invitado entra desde enlace en móvil');
  await guest.goto(`${BASE}/unirse/${code}`, { waitUntil: 'networkidle' });
  await guest.getByLabel('Tu apodo').fill('Luis');
  await guest.getByRole('radio', { name: 'Panda' }).click();
  await guest.getByRole('button', { name: /Entrar a la sala/ }).click();
  await guest.waitForURL(new RegExp(`/sala/${code}$`));
  await guest.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor();
  await guest.screenshot({ path: `${SHOTS}/lobby-guest-mobile.png`, fullPage: true });

  await host.getByText('Luis', { exact: true }).first().waitFor({ timeout: 8000 });
  check(await host.getByRole('button', { name: /Empezar partida/ }).isEnabled(), 'Empezar partida debe habilitarse con 2 jugadores');

  console.log('3. Iniciar partida y jugar tres en raya');
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor();
  await guest.getByRole('grid', { name: 'Tablero de tres en raya' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/game-host.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/game-guest-mobile.png`, fullPage: true });

  const cell = (page: Page, name: RegExp) => page.getByRole('gridcell', { name });
  await cell(host, /Casilla 1, libre/).click();
  await cell(guest, /Casilla 1, ocupada por X/).waitFor({ timeout: 6000 });
  await cell(guest, /Casilla 4, libre/).click();
  await cell(host, /Casilla 4, ocupada por O/).waitFor({ timeout: 6000 });
  await cell(host, /Casilla 2, libre/).click();
  await cell(guest, /Casilla 2, ocupada por X/).waitFor({ timeout: 6000 });
  await cell(guest, /Casilla 5, libre/).click();
  await cell(host, /Casilla 5, ocupada por O/).waitFor({ timeout: 6000 });
  await cell(host, /Casilla 3, libre/).click();

  await host.locator('#results-title').waitFor({ timeout: 8000 });
  await guest.locator('#results-title').waitFor({ timeout: 8000 });
  const hostTitle = await host.locator('#results-title').textContent();
  const guestTitle = await guest.locator('#results-title').textContent();
  console.log('   resultado host:', hostTitle, '| guest:', guestTitle);
  check(hostTitle?.includes('Ganaste'), 'El anfitrión debe ver que ganó');
  check(guestTitle?.includes('Mamá') && guestTitle?.includes('gana'), 'El invitado debe ver que gana Mamá');
  const tttResultsText = await host.locator('[aria-labelledby="results-title"]').innerText();
  check(/tablero final/i.test(tttResultsText), 'los resultados muestran el tablero final');
  check(/casillas doradas.*línea ganadora/i.test(tttResultsText), 'los resultados explican la línea ganadora');
  await host.waitForTimeout(500);
  await host.screenshot({ path: `${SHOTS}/results-host.png`, fullPage: false });
  await guest.screenshot({ path: `${SHOTS}/results-guest-mobile.png`, fullPage: false });

  console.log('4. Revancha y vuelta a la sala');
  await host.getByRole('button', { name: 'Jugar revancha' }).click();
  await host.getByRole('gridcell', { name: /Casilla 1, libre/ }).waitFor({ timeout: 6000 });
  await guest.locator('#results-title').waitFor({ state: 'hidden', timeout: 8000 });
  await guest.getByRole('gridcell', { name: /Casilla 1, libre/ }).waitFor({ timeout: 6000 });

  await host.getByRole('button', { name: /Opciones/ }).click();
  await host.getByRole('menuitem', { name: 'Volver a la sala' }).click();
  const confirmDialog = host.getByRole('dialog');
  await confirmDialog.getByRole('button', { name: 'Volver a la sala' }).click();
  await host.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor({ timeout: 6000 });
  await guest.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor({ timeout: 8000 });

  console.log('5. Reacciones y mensajes rápidos');
  await guest.getByRole('button', { name: 'Reaccionar con 🎉' }).click();
  await host.locator('.animate-reaction-emoji').first().waitFor({ timeout: 6000 });
  const floated = await host.locator('.animate-reaction-emoji').first().textContent();
  check(floated?.includes('🎉'), 'La reacción 🎉 debe aparecer en el anfitrión');
  await guest.getByRole('button', { name: 'Enviar un mensaje rápido' }).click();
  await guest.getByRole('button', { name: '¡Vamos!' }).click();
  await host.locator('.animate-quick-bubble').first().waitFor({ timeout: 6000 });
  const bubbleText = await host.locator('.animate-quick-bubble').first().textContent();
  check(bubbleText?.includes('¡Vamos!'), 'El mensaje rápido debe aparecer en el anfitrión');
  await host.screenshot({ path: `${SHOTS}/lobby-reactions-host.png`, fullPage: false });

  console.log('6. Cerrar sala');
  await host.getByRole('button', { name: /Opciones/ }).click();
  await host.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 6000 });
  await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await guest.screenshot({ path: `${SHOTS}/closed-guest-mobile.png`, fullPage: false });

  console.log('\nFlujo tres en raya completado.');
  console.log('Errores de consola/página:', errors.length ? errors : 'ninguno');
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

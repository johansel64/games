/**
 * E2E de retos asíncronos para juegos instantáneos:
 * crear reto desde la ficha del juego, compartir enlace, unirse desde otro
 * dispositivo, jugar y enviar la marca, clasificación sincronizada por polling,
 * cierre por el anfitrión y estados de reto cerrado/inexistente.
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

async function playVeintiunoAndSubmit(page: Page): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const hitButton = page.getByRole('button', { name: 'Pedir carta' });
    if ((await hitButton.count()) === 0 || !(await hitButton.isVisible())) break;
    await hitButton.click();
    await page.waitForTimeout(120);
  }
  await page.getByRole('button', { name: 'Cobrar y terminar' }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Cobrar y terminar' }).click();
  const dialog = page.getByRole('dialog', { name: '¡Sesión terminada!' });
  await dialog.waitFor({ timeout: 5000 });
  await dialog.getByText(/Marca enviada al reto|Marca recibida/).waitFor({ timeout: 8000 });
  await dialog.getByRole('link', { name: /Ver clasificación del reto/ }).click();
  await page.waitForURL(/\/reto\/[A-Z0-9]{6}$/);
}

try {
  console.log('\n== Retos: crear desde la ficha de Veintiuno Familiar ==');
  const hostCtx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
  await hostCtx.addInitScript(() => {
    window.localStorage.setItem(
      'gamehub.profile',
      JSON.stringify({ nickname: 'RetoHost', avatar: 'zorro' }),
    );
  });
  const host = await hostCtx.newPage();
  await trackErrors(host, 'host');
  await host.goto(`${BASE}/jugar/veintiuno-familiar`, { waitUntil: 'networkidle' });
  await host.getByRole('button', { name: 'Crear reto familiar' }).waitFor();
  await host.getByRole('button', { name: 'Crear reto familiar' }).click();
  await host.waitForURL(/\/reto\/[A-Z0-9]{6}$/, { timeout: 10000 });
  const code = host.url().split('/').pop()!;
  check(/^[A-HJ-NP-Z2-9]{6}$/.test(code), 'el código del reto debe tener 6 caracteres válidos');
  await host.getByRole('heading', { name: 'Reto de Veintiuno Familiar' }).waitFor();
  await host.getByRole('heading', { name: 'Estás dentro, RetoHost' }).waitFor();
  check((await host.getByText('RetoHost').count()) >= 1, 'el anfitrión debe aparecer en el reto');
  check((await host.getByText('Pendiente').count()) >= 1, 'el anfitrión debe empezar pendiente de marca');
  const hostPlayLink = host.getByRole('link', { name: 'Jugar y enviar mi marca' });
  check(
    (await hostPlayLink.getAttribute('href')) === `/jugar/veintiuno-familiar?reto=${code}`,
    'el enlace de juego debe incluir el código del reto',
  );
  const whatsappLink = host.getByRole('link', { name: 'Compartir por WhatsApp' });
  check(
    (await whatsappLink.getAttribute('href'))?.startsWith('https://wa.me/?text=') === true,
    'debe ofrecer compartir por WhatsApp',
  );
  await host.getByRole('button', { name: 'Copiar enlace' }).waitFor();
  await host.getByRole('button', { name: 'Copiar código' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/challenge-host-created.png` });

  console.log('\n== Retos: unirse desde móvil y jugar para enviar la marca ==');
  const guestCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const guest = await guestCtx.newPage();
  await trackErrors(guest, 'guest');
  await guest.goto(`${BASE}/reto/${code}`, { waitUntil: 'networkidle' });
  await guest.getByRole('heading', { name: 'Escribe tu apodo y juega' }).waitFor();
  await guest.getByRole('textbox', { name: 'Tu apodo' }).fill('InvitadaE2E');
  await guest.getByRole('radio', { name: 'Panda' }).click();
  await guest.getByRole('button', { name: 'Unirme al reto' }).click();
  await guest.getByRole('heading', { name: 'Estás dentro, InvitadaE2E' }).waitFor({ timeout: 8000 });
  check(
    !(await guest.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
    'la página del reto no debe tener scroll horizontal en móvil',
  );
  await guest.screenshot({ path: `${SHOTS}/challenge-guest-joined-mobile.png`, fullPage: true });

  await guest.getByRole('link', { name: 'Jugar y enviar mi marca' }).click();
  await guest.waitForURL(new RegExp(`/jugar/veintiuno-familiar\\?reto=${code}$`));
  await guest.getByText(`Reto familiar`, { exact: false }).first().waitFor();
  await guest.getByRole('button', { name: 'Pedir carta' }).or(guest.getByRole('button', { name: 'Siguiente mano' })).first().waitFor();
  await playVeintiunoAndSubmit(guest);
  await guest.getByRole('heading', { name: 'Estás dentro, InvitadaE2E' }).waitFor();
  await guest.getByRole('link', { name: 'Volver a jugar' }).waitFor();
  const guestRow = guest.locator('ol li').filter({ hasText: 'InvitadaE2E' }).first();
  await guestRow.waitFor();
  check(/pts/.test(await guestRow.innerText()), 'la clasificación debe mostrar la marca de la invitada');
  await guest.screenshot({ path: `${SHOTS}/challenge-guest-scored-mobile.png`, fullPage: true });

  console.log('\n== Retos: polling del anfitrión, marca del anfitrión y cierre ==');
  await host.getByText('InvitadaE2E').first().waitFor({ timeout: 7000 });
  await host.getByRole('link', { name: 'Jugar y enviar mi marca' }).click();
  await host.waitForURL(new RegExp(`/jugar/veintiuno-familiar\\?reto=${code}$`));
  await host.getByRole('button', { name: 'Pedir carta' }).or(host.getByRole('button', { name: 'Siguiente mano' })).first().waitFor();
  await playVeintiunoAndSubmit(host);
  await host.getByRole('heading', { name: 'Estás dentro, RetoHost' }).waitFor();
  await host.getByRole('link', { name: 'Volver a jugar' }).waitFor();
  const hostRow = host.locator('ol li').filter({ hasText: 'RetoHost' }).first();
  await hostRow.waitFor();
  check(/pts/.test(await hostRow.innerText()), 'la clasificación debe mostrar la marca del anfitrión');
  const scoredGuestRow = host.locator('ol li').filter({ hasText: 'InvitadaE2E' }).first();
  check(/pts/.test(await scoredGuestRow.innerText()), 'el anfitrión debe ver la marca de la invitada');
  await host.screenshot({ path: `${SHOTS}/challenge-scored-desktop.png` });

  await host.getByRole('button', { name: 'Cerrar reto' }).click();
  await host.getByRole('button', { name: 'Sí, cerrar' }).click();
  await host.getByText('El reto está cerrado. Esta es la clasificación final.').waitFor({ timeout: 8000 });
  check((await host.getByRole('button', { name: 'Cerrar reto' }).count()) === 0, 'el botón de cerrar desaparece');
  await host.screenshot({ path: `${SHOTS}/challenge-closed-desktop.png` });

  await guest.getByText('El reto está cerrado. Esta es la clasificación final.').waitFor({ timeout: 7000 });

  console.log('\n== Retos: visitante tardío ve el reto cerrado y código inexistente ==');
  const lateCtx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const late = await lateCtx.newPage();
  await trackErrors(late, 'late');
  await late.goto(`${BASE}/reto/${code}`, { waitUntil: 'networkidle' });
  await late.getByRole('heading', { name: 'Este reto está cerrado' }).waitFor({ timeout: 8000 });
  check((await late.getByRole('textbox', { name: 'Tu apodo' }).count()) === 0, 'un reto cerrado no ofrece formulario de unión');
  check((await late.getByText('RetoHost').count()) >= 1, 'la clasificación final sigue visible');
  check((await late.getByText('InvitadaE2E').count()) >= 1, 'la clasificación final conserva a la invitada');
  await lateCtx.close();

  const missingCtx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const missing = await missingCtx.newPage();
  await trackErrors(missing, 'missing');
  await missing.goto(`${BASE}/reto/OOOOOO`, { waitUntil: 'networkidle' });
  await missing.getByRole('heading', { name: 'No encontramos ese reto' }).waitFor({ timeout: 8000 });
  await missing.getByRole('link', { name: /Ir al catálogo/ }).waitFor();
  await missingCtx.close();
  await guestCtx.close();
  await hostCtx.close();
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de retos instantáneos aprobado.');

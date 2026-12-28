/**
 * E2E de calidad continua (etapa 7):
 * - rendimiento básico de la portada en desarrollo (FCP y load);
 * - dispositivos/tableta y objetivos táctiles;
 * - orientación vertical → horizontal en pantalla completa (redimensionado real);
 * - respeto a prefers-reduced-motion;
 * - sin motores pesados en la portada ni errores de consola/overflow.
 * Requiere frontend y API levantados.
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

async function overflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}

try {
  console.log('\n== Portada: rendimiento percibido y motores diferidos ==');
  {
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 } });
    const page = await ctx.newPage();
    await trackErrors(page, 'home');
    const requestedAssets: string[] = [];
    page.on('response', (response) => {
      const url = response.url();
      if (/phaser|rapier/i.test(url)) requestedAssets.push(url);
    });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Jugar / }).first().waitFor();
    await page.waitForTimeout(150);
    const perf = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const paints = performance.getEntriesByType('paint');
      const fcp = paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null;
      return {
        fcp,
        dcl: navigation?.domContentLoadedEventEnd ?? null,
        load: navigation?.loadEventEnd ?? null,
      };
    });
    console.log(`  FCP: ${perf.fcp !== null ? Math.round(perf.fcp) : 'n/d'} ms · DOMContentLoaded: ${perf.dcl !== null ? Math.round(perf.dcl) : 'n/d'} ms · load: ${perf.load !== null ? Math.round(perf.load) : 'n/d'} ms`);
    check(perf.fcp !== null && perf.fcp < 6000, `FCP lento en portada: ${perf.fcp} ms`);
    check(perf.load !== null && perf.load < 10000, `load lento en portada: ${perf.load} ms`);
    check(
      requestedAssets.length === 0,
      `La portada no debe cargar motores pesados: ${requestedAssets.join(', ')}`,
    );
    check(
      (await page.getByRole('button', { name: /^Jugar / }).count()) === 22,
      'la portada debe mostrar los 22 juegos',
    );
    await ctx.close();
  }

  console.log('\n== Móvil: objetivos táctiles, pantalla completa y cambio de orientación ==');
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    await trackErrors(page, 'mobile-orientation');
    await page.goto(`${BASE}/jugar/saltarin-estelar`, { waitUntil: 'networkidle' });
    await page.locator('canvas').first().waitFor({ timeout: 15000 });
    check(!(await overflow(page)), 'el juego no debe tener scroll horizontal en vertical');
    for (const label of ['Mover a la izquierda', 'Mover a la derecha', 'Saltar']) {
      const button = page.getByRole('button', { name: label, exact: true });
      const box = await button.boundingBox();
      check(
        Boolean(box && box.width >= 44 && box.height >= 44),
        `el botón táctil «${label}» debe medir al menos 44×44 px`,
      );
    }
    await page.screenshot({ path: `${SHOTS}/quality-mobile-portrait.png`, fullPage: true });

    await page.getByRole('button', { name: 'Pantalla completa' }).click();
    await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(350);
    const portraitStage = await page.locator('section[aria-label^="Partida de"]').boundingBox();
    check(
      Boolean(
        portraitStage &&
          portraitStage.width >= 390 - 2 &&
          portraitStage.height >= 844 - 2,
      ),
      'la pantalla completa debe llenar el viewport vertical',
    );

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(450);
    check(!(await overflow(page)), 'el juego no debe tener scroll horizontal en horizontal');
    const landscapeStage = await page.locator('section[aria-label^="Partida de"]').boundingBox();
    check(
      Boolean(
        landscapeStage &&
          landscapeStage.width >= 844 - 2 &&
          landscapeStage.height >= 390 - 2,
      ),
      'el escenario debe adaptarse al viewport horizontal en pantalla completa',
    );
    const canvasBox = await page.locator('canvas').first().boundingBox();
    check(
      Boolean(
        canvasBox &&
          canvasBox.width > 200 &&
          canvasBox.height > 120 &&
          canvasBox.width <= 844 + 1 &&
          canvasBox.height <= 390 + 1,
      ),
      'el canvas debe redimensionarse dentro del viewport horizontal',
    );
    const jumpButton = await page.getByRole('button', { name: 'Saltar', exact: true }).boundingBox();
    check(
      Boolean(
        jumpButton &&
          jumpButton.x >= 0 &&
          jumpButton.y >= 0 &&
          jumpButton.x + jumpButton.width <= 844 + 1 &&
          jumpButton.y + jumpButton.height <= 390 + 1,
      ),
      'el botón Saltar debe quedar visible dentro del viewport horizontal',
    );
    await page.screenshot({ path: `${SHOTS}/quality-mobile-landscape.png` });
    await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
    await page.getByRole('button', { name: 'Pantalla completa' }).waitFor({ timeout: 5000 });
    await ctx.close();
  }

  console.log('\n== Tableta y móvil pequeño: catálogo y juego sin desbordamiento ==');
  {
    const tabletCtx = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const tablet = await tabletCtx.newPage();
    await trackErrors(tablet, 'tablet');
    await tablet.goto(`${BASE}/jugar/memoria-galactica`, { waitUntil: 'networkidle' });
    await tablet.locator('canvas').first().waitFor({ timeout: 15000 });
    check(!(await overflow(tablet)), 'Memoria Galáctica no debe tener scroll horizontal en tableta');
    const tabletCanvas = await tablet.locator('canvas').first().boundingBox();
    check(Boolean(tabletCanvas && tabletCanvas.width > 300 && tabletCanvas.height > 180), 'el canvas debe verse en tableta');
    await tablet.screenshot({ path: `${SHOTS}/quality-tablet.png`, fullPage: true });
    await tabletCtx.close();

    const smallCtx = await browser.newContext({
      viewport: { width: 320, height: 568 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const small = await smallCtx.newPage();
    await trackErrors(small, 'small-phone');
    await small.goto(BASE, { waitUntil: 'networkidle' });
    await small.getByRole('button', { name: /^Jugar / }).first().waitFor();
    check(!(await overflow(small)), 'la portada no debe tener scroll horizontal en 320 px');
    await small.screenshot({ path: `${SHOTS}/quality-small-phone.png`, fullPage: true });
    await smallCtx.close();
  }

  console.log('\n== Movimiento reducido: prefers-reduced-motion ==');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await trackErrors(page, 'reduced-motion');
    await page.goto(`${BASE}/jugar/memoria-galactica`, { waitUntil: 'networkidle' });
    await page.locator('canvas').first().waitFor({ timeout: 15000 });
    check(
      await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      'el contexto debe emular prefers-reduced-motion',
    );
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    check(Boolean(box && box.width > 200 && box.height > 120), 'el canvas debe verse con movimiento reducido');
    const clickCard = async (col: number, row: number) => {
      const pointX = box!.x + (box!.width * (272 + col * 108 + 46)) / 960;
      const pointY = box!.y + (box!.height * (58 + row * 138 + 61)) / 600;
      await page.mouse.click(pointX, pointY);
    };
    await clickCard(0, 0);
    await page.waitForTimeout(220);
    await clickCard(1, 0);
    await page.waitForTimeout(500);
    const detail = await page.locator('[data-testid="instant-score"] + p').innerText();
    check(/1 fallo|1\/8 parejas/.test(detail), 'el juego debe responder con movimiento reducido');
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(`\nErrores JavaScript: ${errors.length ? errors.join(' | ') : 'ninguno'}`);
if (errors.length > 0) process.exit(1);
console.log('E2E de calidad (rendimiento, dispositivos, orientación y movimiento reducido) aprobado.');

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
const allErrors: string[] = [];

async function newPage(label: string, mobile = false): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 900 } },
  );
  const page = await ctx.newPage();
  page.on('pageerror', (err) => allErrors.push(`[${label}] pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      allErrors.push(`[${label}] console: ${msg.text()}`);
    }
  });
  return { ctx, page };
}

async function createViaUi(page: Page, gameName: string, nickname: string, avatar: string): Promise<string> {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Jugar ${gameName}`, exact: true }).click();
  await page.getByRole('dialog').waitFor();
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

async function closeViaMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Opciones/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sala' }).click();
  await page.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 8000 });
}

// ---------------------------------------------------------------------------
// Cuatro en línea
// ---------------------------------------------------------------------------
{
  console.log('\n== Cuatro en línea ==');
  const host = (await newPage('c4-host')).page;
  const guest = (await newPage('c4-guest', true)).page;
  const code = await createViaUi(host, 'Cuatro en línea', 'Carla', 'Tigre');
  await joinViaUi(guest, code, 'Diego', 'Koala');
  await host.getByText('Diego', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('grid', { name: 'Tablero de cuatro en línea' }).waitFor();
  await guest.getByRole('grid', { name: 'Tablero de cuatro en línea' }).waitFor();

  const drop = async (page: Page, column: number) => {
    await page.getByRole('gridcell', { name: `Soltar ficha en columna ${column}`, exact: true }).first().click();
  };
  const waitPiece = async (page: Page, column: number, row: number, name: string) => {
    await page.getByRole('gridcell', { name: `Columna ${column}, fila ${row}, ficha de ${name}`, exact: true }).waitFor({ timeout: 7000 });
  };

  await drop(host, 1);
  await waitPiece(guest, 1, 6, 'Carla');
  await drop(guest, 2);
  await waitPiece(host, 2, 6, 'Diego');
  await host.screenshot({ path: `${SHOTS}/c4-host.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/c4-guest-mobile.png`, fullPage: true });

  await drop(host, 1);
  await waitPiece(guest, 1, 5, 'Carla');
  await drop(guest, 2);
  await waitPiece(host, 2, 5, 'Diego');
  await drop(host, 1);
  await waitPiece(guest, 1, 4, 'Carla');
  await drop(guest, 2);
  await waitPiece(host, 2, 4, 'Diego');
  await drop(host, 1);

  await host.locator('#results-title').waitFor({ timeout: 8000 });
  await guest.locator('#results-title').waitFor({ timeout: 8000 });
  const hostTitle = (await host.locator('#results-title').textContent()) ?? '';
  const guestTitle = (await guest.locator('#results-title').textContent()) ?? '';
  check(hostTitle.includes('Ganaste'), `c4 host title: ${hostTitle}`);
  check(guestTitle.includes('Carla') && guestTitle.includes('gana'), `c4 guest title: ${guestTitle}`);
  const c4ResultsText = await host.locator('[aria-labelledby="results-title"]').innerText();
  check(/tablero final/i.test(c4ResultsText), 'los resultados de Cuatro en línea muestran el tablero final');
  check(/fichas con anillo dorado.*en línea/i.test(c4ResultsText), 'se explica la línea ganadora de Cuatro en línea');
  await host.waitForTimeout(350);
  await host.screenshot({ path: `${SHOTS}/c4-results-host.png` });

  await host.locator('[aria-labelledby="results-title"]').getByRole('button', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 8000 });
  await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await guest.context().close();
  console.log('   OK');
}

// ---------------------------------------------------------------------------
// Piedra, papel o tijera (3 jugadores)
// ---------------------------------------------------------------------------
{
  console.log('\n== Piedra, papel o tijera ==');
  const host = (await newPage('rps-host')).page;
  const g1 = (await newPage('rps-g1', true)).page;
  const g2 = (await newPage('rps-g2')).page;
  const code = await createViaUi(host, 'Piedra, papel o tijera', 'Eva', 'Pulpo');
  await joinViaUi(g1, code, 'Fer', 'Rana');
  await joinViaUi(g2, code, 'Gabi', 'León');
  await host.getByText('Gabi', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await Promise.all([
    host.getByRole('heading', { name: '¿Piedra, papel o tijera?' }).waitFor(),
    g1.getByRole('heading', { name: '¿Piedra, papel o tijera?' }).waitFor(),
    g2.getByRole('heading', { name: '¿Piedra, papel o tijera?' }).waitFor(),
  ]);
  await host.screenshot({ path: `${SHOTS}/rps-host-choosing.png`, fullPage: true });
  await g1.screenshot({ path: `${SHOTS}/rps-guest-mobile-choosing.png`, fullPage: true });

  await host.getByRole('button', { name: 'Piedra', exact: true }).click();
  await host.getByText('Elegiste Piedra').waitFor();
  const g1Text = await g1.locator('body').innerText();
  check(!g1Text.includes('Elegiste Piedra'), 'La elección de Eva no debe verse en el móvil de Fer');

  await g1.getByRole('button', { name: 'Papel', exact: true }).click();
  await g1.getByText('Elegiste Papel').waitFor();
  await g2.getByRole('button', { name: 'Tijera', exact: true }).click();

  await Promise.all([
    host.getByText('Manos a la vista').waitFor({ timeout: 6000 }),
    g1.getByText('Manos a la vista').waitFor({ timeout: 6000 }),
    g2.getByText('Manos a la vista').waitFor({ timeout: 6000 }),
  ]);
  const revealText = await host.locator('main').innerText();
  check(revealText.includes('Todos ganan la ronda'), `revelado RPS inesperado: ${revealText.slice(0, 220)}`);
  await host.screenshot({ path: `${SHOTS}/rps-host-reveal.png`, fullPage: true });
  await g1.screenshot({ path: `${SHOTS}/rps-guest-mobile-reveal.png`, fullPage: true });

  await host.getByText('Ronda 2 de 5').waitFor({ timeout: 8000 });
  await g1.getByRole('heading', { name: '¿Piedra, papel o tijera?' }).waitFor({ timeout: 8000 });

  await host.getByRole('button', { name: /Opciones/ }).click();
  await host.getByRole('menuitem', { name: 'Volver a la sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Volver a la sala de espera?' }).getByRole('button', { name: 'Volver a la sala' }).click();
  await host.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor({ timeout: 7000 });
  await g1.getByRole('heading', { name: 'Jugadores en la sala' }).waitFor({ timeout: 8000 });
  await closeViaMenu(host);
  await g1.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await g1.context().close();
  await g2.context().close();
  console.log('   OK');
}

// ---------------------------------------------------------------------------
// Trivia familiar (3 jugadores + pregunta personalizada)
// ---------------------------------------------------------------------------
{
  console.log('\n== Trivia familiar ==');
  const host = (await newPage('trivia-host')).page;
  const g1 = (await newPage('trivia-g1', true)).page;
  const g2 = (await newPage('trivia-g2')).page;
  const code = await createViaUi(host, 'Trivia familiar', 'Hugo', 'Unicornio');
  await joinViaUi(g1, code, 'Iris', 'Gato');
  await joinViaUi(g2, code, 'Juan', 'Perro');
  await host.getByText('Juan', { exact: true }).first().waitFor({ timeout: 8000 });

  await host.getByRole('button', { name: 'Agregar pregunta' }).click();
  const qDialog = host.getByRole('dialog').filter({ hasText: 'Agregar una pregunta' });
  await qDialog.getByLabel('Pregunta', { exact: true }).fill('¿Cuál es el color del cielo en un día despejado?');
  await qDialog.getByLabel('Opción A', { exact: true }).fill('Azul');
  await qDialog.getByLabel('Opción B', { exact: true }).fill('Verde');
  await qDialog.getByLabel('Opción C', { exact: true }).fill('Rojo');
  await qDialog.getByRole('button', { name: 'Agregar pregunta' }).click();
  try {
    await qDialog.waitFor({ state: 'hidden', timeout: 15000 });
  } catch {
    const alertText = (await qDialog.getByRole('alert').allInnerTexts().catch(() => [])).join(' | ');
    const dialogText = await qDialog.innerText().catch(() => '');
    await host.screenshot({ path: `${SHOTS}/trivia-question-failure.png`, fullPage: true }).catch(() => undefined);
    throw new Error(
      `El diálogo de pregunta no se cerró. Alerta: ${alertText || 'ninguna'}. Texto: ${dialogText.replace(/\s+/g, ' ').slice(0, 400)}`,
    );
  }
  await host.getByText('1 de 10 preguntas').waitFor();
  await host.getByText('¿Cuál es el color del cielo en un día despejado?').waitFor();
  await g1.getByText('¿Cuál es el color del cielo en un día despejado?').waitFor({ timeout: 7000 });
  await host.screenshot({ path: `${SHOTS}/trivia-lobby-host.png`, fullPage: true });

  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.locator('button[data-option-index="0"]').waitFor();
  await g1.locator('button[data-option-index="0"]').waitFor();
  await g2.locator('button[data-option-index="0"]').waitFor();
  await host.screenshot({ path: `${SHOTS}/trivia-host-question.png`, fullPage: true });
  await g1.screenshot({ path: `${SHOTS}/trivia-guest-mobile-question.png`, fullPage: true });

  await host.locator('button[data-option-index="0"]').click();
  await host.getByText(/¡Respuesta enviada!/).waitFor();
  await g1.locator('button[data-option-index="1"]').click();
  await g1.getByText(/¡Respuesta enviada!/).waitFor();
  await g2.locator('button[data-option-index="2"]').click();

  await Promise.all([
    host.locator('[data-trivia-reveal="true"]').waitFor({ timeout: 7000 }),
    g1.locator('[data-trivia-reveal="true"]').waitFor({ timeout: 7000 }),
    g2.locator('[data-trivia-reveal="true"]').waitFor({ timeout: 7000 }),
  ]);
  const correctIndex = await host.locator('button[data-correct="true"]').getAttribute('data-option-index');
  check(correctIndex !== null, 'Debe marcarse una opción correcta en el revelado');
  const hostReveal = await host.locator('[data-trivia-reveal="true"]').innerText();
  if (correctIndex === '0') check(hostReveal.includes('Sumaste 100 puntos'), `feedback correcto inesperado: ${hostReveal}`);
  else check(hostReveal.includes('Casi'), `feedback incorrecto inesperado: ${hostReveal}`);
  await host.screenshot({ path: `${SHOTS}/trivia-host-reveal.png`, fullPage: true });
  await g1.screenshot({ path: `${SHOTS}/trivia-guest-mobile-reveal.png`, fullPage: true });

  await host.getByText('Pregunta 2 de 10').waitFor({ timeout: 9000 });
  await g1.getByText('Pregunta 2 de 10').waitFor({ timeout: 9000 });
  const stillReveal = await g1.locator('[data-trivia-reveal="true"]').count();
  check(stillReveal === 0, 'El revelado debe desaparecer en la siguiente pregunta');

  await closeViaMenu(host);
  await g1.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await g1.context().close();
  await g2.context().close();
  console.log('   OK');
}

// ---------------------------------------------------------------------------
// Memoria (partida completa con ambos jugadores)
// ---------------------------------------------------------------------------
{
  console.log('\n== Memoria ==');
  const host = (await newPage('mem-host')).page;
  const guest = (await newPage('mem-guest', true)).page;
  const code = await createViaUi(host, 'Memoria', 'Karla', 'Zorro');
  await joinViaUi(guest, code, 'Leo', 'Panda');
  await host.getByText('Leo', { exact: true }).first().waitFor({ timeout: 8000 });
  await host.getByRole('button', { name: /Empezar partida/ }).click();
  await host.getByRole('grid', { name: 'Tablero de memoria' }).waitFor();
  await guest.getByRole('grid', { name: 'Tablero de memoria' }).waitFor();
  await host.screenshot({ path: `${SHOTS}/memory-host-start.png`, fullPage: true });
  await guest.screenshot({ path: `${SHOTS}/memory-guest-mobile-start.png`, fullPage: true });

  const hostToken = await host.evaluate(() => localStorage.getItem('gamehub.guest_token'));
  const guestToken = await guest.evaluate(() => localStorage.getItem('gamehub.guest_token'));
  check(hostToken && guestToken, 'Tokens de invitados disponibles');
  const fetchState = async () => {
    const response = await fetch(`${BASE}/api/rooms/${code}/state`, { headers: { 'X-Guest-Token': hostToken! } });
    const payload = await response.json();
    if (!payload.ok) throw new Error(`estado memoria: ${JSON.stringify(payload.error)}`);
    return payload.data;
  };

  let snap = await fetchState();
  const hostPlayerId: number = snap.viewer.player_id;
  const guestPlayerId: number = snap.players.find((p: any) => !p.is_host).id;
  const pageFor = (playerId: number) => (playerId === hostPlayerId ? host : guest);
  const cardButton = (page: Page, index: number) =>
    page.getByRole('gridcell', { name: new RegExp(`^Carta ${index + 1} boca abajo`) });

  const flipAndWait = async (playerId: number, index: number) => {
    const page = pageFor(playerId);
    await cardButton(page, index).click();
    await page
      .getByRole('gridcell', { name: new RegExp(`^Carta ${index + 1} (volteada|emparejada)`) })
      .waitFor({ timeout: 6000 });
  };

  // Primeras dos cartas: Karla (anfitriona)
  await flipAndWait(hostPlayerId, 0);
  await guest.getByRole('gridcell', { name: /^Carta 1 volteada/ }).waitFor({ timeout: 6000 });
  await flipAndWait(hostPlayerId, 1);

  const known = new Map<number, string>();
  let guard = 0;
  while (guard++ < 100) {
    snap = await fetchState();
    if (snap.room.status === 'finished') break;
    const st = snap.session.state;
    const newKnown = new Map(known);
    for (let i = 0; i < st.cards.length; i++) {
      const card = st.cards[i];
      if (!card.matched && card.face_up && typeof card.icon === 'string') newKnown.set(i, card.icon);
    }
    known.clear();
    for (const [k, v] of newKnown) known.set(k, v);

    if (st.phase === 'resolve') {
      const waitMs = Math.max(0, st.resolve_at - snap.server_time + 140);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      await fetchState();
      await new Promise((resolve) => setTimeout(resolve, 180));
      continue;
    }
    if (st.phase === 'finished') break;

    const available: number[] = [];
    for (let i = 0; i < st.cards.length; i++) if (!st.cards[i].matched) available.push(i);
    const knownAvailable = available.filter((i) => known.has(i));
    let pair: [number, number] | null = null;
    for (let i = 0; i < knownAvailable.length && !pair; i++) {
      for (let j = i + 1; j < knownAvailable.length; j++) {
        if (known.get(knownAvailable[i]) === known.get(knownAvailable[j])) {
          pair = [knownAvailable[i], knownAvailable[j]];
          break;
        }
      }
    }
    let picks: [number, number];
    if (pair) picks = pair;
    else {
      const unknown = available.filter((i) => !known.has(i));
      picks = unknown.length >= 2 ? [unknown[0], unknown[1]] : [available[0], available[1]];
    }
    const actorId = st.turn_player_id as number;
    await flipAndWait(actorId, picks[0]);
    await flipAndWait(actorId, picks[1]);
  }

  snap = await fetchState();
  check(snap.room.status === 'finished', 'La partida de memoria debe terminar');
  check(snap.session.state.pairs_found === 8, 'Deben encontrarse las 8 parejas');
  await host.locator('#results-title').waitFor({ timeout: 9000 });
  await guest.locator('#results-title').waitFor({ timeout: 9000 });
  const hostResultsText = await host.locator('[aria-labelledby="results-title"]').first().innerText();
  check(hostResultsText.includes('parejas'), 'Los resultados de memoria muestran parejas');
  check(/tablero final/i.test(hostResultsText), 'los resultados de memoria muestran el tablero final');
  check(!/últimas jugadas/i.test(hostResultsText), 'los resultados de memoria no agregan un historial textual');
  await host.waitForTimeout(350);
  await host.screenshot({ path: `${SHOTS}/memory-results-host.png` });
  await guest.screenshot({ path: `${SHOTS}/memory-results-guest-mobile.png` });

  await host.locator('[aria-labelledby="results-title"]').getByRole('button', { name: 'Cerrar sala' }).click();
  await host.getByRole('dialog').filter({ hasText: '¿Cerrar la sala?' }).getByRole('button', { name: 'Cerrar sala' }).click();
  await host.waitForURL(`${BASE}/`, { timeout: 8000 });
  await guest.getByRole('heading', { name: 'Esta sala ya cerró' }).waitFor({ timeout: 8000 });
  await host.context().close();
  await guest.context().close();
  console.log('   OK (parejas: 8)');
}

await browser.close();
console.log('\nErrores no esperados:', allErrors.length ? allErrors : 'ninguno');
if (allErrors.length) process.exit(1);

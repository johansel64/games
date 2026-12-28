import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = join(import.meta.dir, '..');
const dist = join(root, 'frontend', 'dist');
const assetsDir = join(dist, 'assets');
const indexPath = join(dist, 'index.html');

const KB = 1024;
const budgets = {
  initialJsRaw: 320 * KB,
  initialJsGzip: 110 * KB,
  initialCssRaw: 320 * KB,
  initialCssGzip: 70 * KB,
  initialGzipTotal: 180 * KB,
  engineRaw: 6 * 1024 * KB,
};

function formatKB(bytes: number): string {
  return `${(bytes / KB).toFixed(1)} KB`;
}

function measure(filePath: string): { raw: number; gzip: number } {
  const content = readFileSync(filePath);
  return { raw: content.byteLength, gzip: gzipSync(content).length };
}

const failures: string[] = [];
function check(condition: unknown, message: string): void {
  if (!condition) failures.push(message);
}

if (!existsSync(indexPath) || !existsSync(assetsDir)) {
  console.error('✗ No existe frontend/dist. Ejecuta `bun run build` antes de auditar el bundle.');
  process.exit(1);
}

const html = readFileSync(indexPath, 'utf8');
const assetRefs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
const uniqueRefs = [...new Set(assetRefs)];
const initialFiles = uniqueRefs
  .map((ref) => ({ ref, name: ref.split('/').pop() ?? '', path: join(dist, ref.replace(/^\//, '')) }))
  .filter((asset) => /\.(js|css)$/.test(asset.name));

for (const asset of initialFiles) {
  check(existsSync(asset.path), `index.html referencia un asset inexistente: ${asset.ref}`);
}

const initialJs = initialFiles.filter((asset) => asset.name.endsWith('.js'));
const initialCss = initialFiles.filter((asset) => asset.name.endsWith('.css'));
check(initialJs.length > 0, 'index.html no referencia ningún JS inicial');
check(initialCss.length > 0, 'index.html no referencia ningún CSS inicial');

const jsFiles = initialJs.map((asset) => ({ name: asset.name, ...measure(asset.path) }));
const cssFiles = initialCss.map((asset) => ({ name: asset.name, ...measure(asset.path) }));
const jsRaw = jsFiles.reduce((sum, file) => sum + file.raw, 0);
const jsGzip = jsFiles.reduce((sum, file) => sum + file.gzip, 0);
const cssRaw = cssFiles.reduce((sum, file) => sum + file.raw, 0);
const cssGzip = cssFiles.reduce((sum, file) => sum + file.gzip, 0);

check(jsRaw <= budgets.initialJsRaw, `JS inicial demasiado grande: ${formatKB(jsRaw)} (máx. ${formatKB(budgets.initialJsRaw)})`);
check(jsGzip <= budgets.initialJsGzip, `JS inicial gzip demasiado grande: ${formatKB(jsGzip)} (máx. ${formatKB(budgets.initialJsGzip)})`);
check(cssRaw <= budgets.initialCssRaw, `CSS inicial demasiado grande: ${formatKB(cssRaw)} (máx. ${formatKB(budgets.initialCssRaw)})`);
check(cssGzip <= budgets.initialCssGzip, `CSS inicial gzip demasiado grande: ${formatKB(cssGzip)} (máx. ${formatKB(budgets.initialCssGzip)})`);
check(
  jsGzip + cssGzip <= budgets.initialGzipTotal,
  `Peso inicial gzip (JS + CSS) demasiado grande: ${formatKB(jsGzip + cssGzip)} (máx. ${formatKB(budgets.initialGzipTotal)})`,
);
check(
  !initialFiles.some((asset) => /phaser|rapier|three/i.test(asset.name)),
  'Un motor pesado no debe estar referenciado en index.html',
);

const allAssets = readdirSync(assetsDir)
  .filter((name) => /\.(js|css)$/.test(name))
  .map((name) => ({ name, ...measure(join(assetsDir, name)) }))
  .sort((a, b) => b.raw - a.raw);

const phaser = allAssets.find((asset) => /^phaser.*\.js$/.test(asset.name));
const rapier = allAssets.find((asset) => /^rapier.*\.js$/.test(asset.name));
check(Boolean(phaser), 'No se encontró el chunk diferido de Phaser');
check(Boolean(rapier), 'No se encontró el chunk diferido de Three.js + Rapier');
if (phaser) {
  check(phaser.raw <= budgets.engineRaw, `Chunk de Phaser demasiado grande: ${formatKB(phaser.raw)}`);
}
if (rapier) {
  check(rapier.raw <= budgets.engineRaw, `Chunk de Rapier demasiado grande: ${formatKB(rapier.raw)}`);
}

console.log('\nAuditoría de bundle (frontend/dist)');
console.log('  Assets iniciales referenciados en index.html:');
for (const asset of [...jsFiles, ...cssFiles]) {
  console.log(`    ${asset.name}: ${formatKB(asset.raw)} (${formatKB(asset.gzip)} gzip)`);
}
console.log(`  Inicial total: ${formatKB(jsRaw + cssRaw)} (${formatKB(jsGzip + cssGzip)} gzip)`);
if (phaser) {
  console.log(`  Phaser diferido: ${phaser.name}: ${formatKB(phaser.raw)} (${formatKB(phaser.gzip)} gzip)`);
}
if (rapier) {
  console.log(`  Three.js + Rapier diferido: ${rapier.name}: ${formatKB(rapier.raw)} (${formatKB(rapier.gzip)} gzip)`);
}
console.log('  Chunks más pesados:');
for (const asset of allAssets.slice(0, 8)) {
  console.log(`    ${asset.name}: ${formatKB(asset.raw)} (${formatKB(asset.gzip)} gzip)`);
}

if (failures.length > 0) {
  console.error('\n✗ Auditoría de bundle con problemas:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\n✓ Auditoría de bundle correcta: inicio ligero y motores aislados.');

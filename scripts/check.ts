import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dir, '..');
const php = process.env.PHP_BINARY || 'php';
let failures = 0;

function run(label: string, command: string[], cwd = root): void {
  console.log(`\n▶ ${label}`);
  const result = Bun.spawnSync(command, { cwd, stdout: 'inherit', stderr: 'inherit' });
  if (result.exitCode !== 0) failures++;
}

function collectPhp(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'vendor' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectPhp(full, out);
    else if (entry.isFile() && entry.name.endsWith('.php')) out.push(full);
  }
  return out;
}

let phpCheck: ReturnType<typeof Bun.spawnSync> | null = null;
try {
  phpCheck = Bun.spawnSync([php, '-r', 'echo PHP_VERSION;'], { stdout: 'pipe', stderr: 'pipe' });
} catch {
  phpCheck = null;
}
if (phpCheck !== null && phpCheck.exitCode === 0) {
  const files = collectPhp(join(root, 'backend'));
  console.log(`\n▶ Sintaxis PHP (${files.length} archivos, PHP ${phpCheck.stdout.toString().trim()})`);
  for (const file of files) {
    const result = Bun.spawnSync([php, '-l', file], { stdout: 'pipe', stderr: 'pipe' });
    if (result.exitCode !== 0) {
      failures++;
      console.error(`  ✗ ${relative(root, file)}\n${result.stderr.toString()}${result.stdout.toString()}`);
    }
  }
  if (failures === 0) console.log('  ✓ Todos los archivos PHP son válidos.');
} else {
  console.error('\n✗ No se encontró PHP (define PHP_BINARY o agrégalo al PATH).');
  failures++;
}

run('TypeScript + build de producción (Vite)', [process.execPath, 'run', '--cwd', 'frontend', 'build']);
run('Auditoría de bundle', [process.execPath, 'run', join(root, 'scripts', 'audit-bundle.ts')]);

if (failures > 0) {
  console.error(`\n✗ Comprobación fallida (${failures} problema(s)).`);
  process.exit(1);
}
console.log('\n✓ Comprobación completada: PHP, TypeScript y build están correctos.');

import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const php = process.env.PHP_BINARY || 'php';
const phpIni = process.env.PHP_INI;
const phpBaseArgs = phpIni ? ['-c', phpIni] : [];

function fail(message: string): never {
  console.error(`\n[Game Hub] ${message}\n`);
  process.exit(1);
}

if (!existsSync(join(root, 'backend/config/config.local.php'))) {
  fail(
    'Falta backend/config/config.local.php.\n' +
      'Copia backend/config/config.example.php, renómbralo y completa los datos de tu MySQL local.\n' +
      'Después crea la base con: php backend/bin/setup-database.php',
  );
}

let versionCheck: ReturnType<typeof Bun.spawnSync> | null = null;
try {
  versionCheck = Bun.spawnSync([php, ...phpBaseArgs, '-r', 'echo PHP_VERSION;'], { stdout: 'pipe', stderr: 'pipe' });
} catch {
  versionCheck = null;
}
if (versionCheck === null || versionCheck.exitCode !== 0) {
  fail(
    'No se encontró PHP. Instala PHP 8.1 o superior y agrégalo al PATH,\n' +
      'o define la variable de entorno PHP_BINARY con la ruta completa a php.exe.',
  );
}
const phpVersion = versionCheck.stdout.toString().trim();
if (!/^8\./.test(phpVersion)) {
  fail(`Se requiere PHP 8.x y se encontró PHP ${phpVersion}.`);
}

console.log(`[Game Hub] PHP ${phpVersion}`);
console.log('[Game Hub] API:  http://127.0.0.1:8000/api');
console.log('[Game Hub] Web:  http://127.0.0.1:5173  (abre esta dirección en el navegador)\n');

const sharedEnv = { ...process.env };
const api = Bun.spawn(
  [php, ...phpBaseArgs, '-S', '127.0.0.1:8000', '-t', 'backend/public', 'backend/public/router.php'],
  { cwd: root, env: sharedEnv, stdout: 'inherit', stderr: 'inherit' },
);
const web = Bun.spawn([process.execPath, 'run', '--cwd', 'frontend', 'dev'], {
  cwd: root,
  env: sharedEnv,
  stdout: 'inherit',
  stderr: 'inherit',
});

let stopping = false;
function shutdown(): void {
  if (stopping) return;
  stopping = true;
  try {
    api.kill();
  } catch {
    // ya terminó
  }
  try {
    web.kill();
  } catch {
    // ya terminó
  }
}

process.on('SIGINT', () => {
  shutdown();
  process.exit(0);
});
process.on('SIGTERM', () => {
  shutdown();
  process.exit(0);
});

const firstExit = await Promise.race([
  api.exited.then((code) => ({ name: 'API PHP', code })),
  web.exited.then((code) => ({ name: 'Vite', code })),
]);
console.error(`\n[Game Hub] ${firstExit.name} terminó (código ${firstExit.code}). Cerrando el entorno…`);
shutdown();
process.exit(firstExit.code ?? 1);

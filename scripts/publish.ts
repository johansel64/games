import { join } from 'node:path';

const root = join(import.meta.dir, '..');

function fail(message: string): never {
  console.error(`\n[Game Hub] ${message}\n`);
  process.exit(1);
}

function git(args: string[], inherit = false) {
  const result = Bun.spawnSync(['git', ...args], {
    cwd: root,
    stdout: inherit ? 'inherit' : 'pipe',
    stderr: inherit ? 'inherit' : 'pipe',
  });
  return result;
}

function text(result: ReturnType<typeof git>): string {
  return new TextDecoder().decode(result.stdout).trim();
}

const status = git(['status', '--porcelain', '--', 'hostinger/public_html']);
if (status.exitCode !== 0) {
  fail('No se pudo consultar el estado de Git en esta carpeta.');
}
if (text(status) !== '') {
  fail(
    'hostinger/public_html tiene cambios sin commitear.\n' +
      'Ejecuta `bun run build:deploy`, commitea los cambios en main y vuelve a lanzar `bun run deploy:git`.',
  );
}

const treeResult = git(['rev-parse', 'HEAD:hostinger/public_html']);
const tree = text(treeResult);
if (treeResult.exitCode !== 0 || !/^[0-9a-f]{40}$/.test(tree)) {
  fail('No se encontró hostinger/public_html en el último commit de la rama actual.');
}

let parent = '';
for (const ref of ['refs/heads/production', 'refs/remotes/origin/production']) {
  const existing = git(['rev-parse', '--verify', '--quiet', ref]);
  if (existing.exitCode === 0) {
    parent = text(existing);
    break;
  }
}

if (parent !== '') {
  const parentTree = git(['rev-parse', `${parent}^{tree}`]);
  if (parentTree.exitCode === 0 && text(parentTree) === tree) {
    console.log('✓ La rama production ya contiene exactamente el build actual. No hay nada que publicar.');
    process.exit(0);
  }
}

const mainShort = text(git(['rev-parse', '--short', 'HEAD']));
const message = `build: publicar ${mainShort} en Hostinger`;
const commitArgs = ['commit-tree', tree, '-m', message];
if (parent !== '') commitArgs.push('-p', parent);
const created = git(commitArgs);
if (created.exitCode !== 0) {
  fail('No se pudo crear el commit de producción: ' + new TextDecoder().decode(created.stderr));
}
const commit = text(created);

const branch = git(['branch', '-f', 'production', commit]);
if (branch.exitCode !== 0) {
  fail('No se pudo actualizar la rama local production.');
}

console.log(`▶ Publicando ${commit.slice(0, 7)} en origin/production (${message})…`);
const push = git(['push', 'origin', 'production'], true);
if (push.exitCode !== 0) {
  fail('git push origin production falló. Revisa el remoto y las credenciales de Git.');
}

console.log('\n✓ Rama production actualizada y subida. Hostinger desplegará el sitio automáticamente.');
console.log('  Puedes seguir el estado con hosting_get-deployment o en hPanel → Avanzado → Git.');

import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const php = process.env.PHP_BINARY || 'php';
const result = Bun.spawnSync([php, join(root, 'tests', 'checkers-engine.php')], {
  cwd: root,
  stdout: 'inherit',
  stderr: 'inherit',
});
process.exit(result.exitCode ?? 1);

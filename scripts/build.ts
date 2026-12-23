import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const result = Bun.spawnSync([process.execPath, 'run', '--cwd', 'frontend', 'build'], {
  cwd: root,
  stdout: 'inherit',
  stderr: 'inherit',
});
process.exit(result.exitCode ?? 1);

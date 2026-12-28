import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const php = process.env.PHP_BINARY || 'php';
for (const file of ['checkers-engine.php', 'board-engines.php', 'new-engines.php', 'bot-engines.php', 'bingo-engine.php']) {
  const result = Bun.spawnSync([php, join(root, 'tests', file)], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if ((result.exitCode ?? 1) !== 0) process.exit(result.exitCode ?? 1);
}
process.exit(0);

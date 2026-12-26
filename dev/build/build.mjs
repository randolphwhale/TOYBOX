// npm run build [-- --outDir DIR]: the ordinary vite build. In the Pages workflow it also prepares the result for publishing
// (publish.mjs), so a build that cannot start fails the workflow and the site stays as it was.
import { spawnSync, execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publish } from './publish.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), args = process.argv.slice(2);
const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', ...args], { cwd: ROOT, stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status || 1);
if (process.env.GITHUB_WORKFLOW === 'Pages') {
  const i = args.indexOf('--outDir'), dir = path.resolve(ROOT, i < 0 ? 'dist' : args[i + 1]);
  const id = execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  await publish({ dir, id, live: 'https://randolphwhale.github.io/TOYBOX/successor/' });
  // pages beside the game for w to look at, at /successor/compare/<name>/. One that fails never holds back the game
  const c = spawnSync(process.execPath, [path.join(ROOT, 'dev/lad/compare/build.mjs'), '--out', path.join(dir, 'compare/skirt')], { cwd: ROOT, stdio: 'inherit', timeout: 600000 });
  if (c.status !== 0) console.log('::warning::the skirt comparison did not build; the game is published without it');
}

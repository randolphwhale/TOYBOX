// Builds the before-and-after page of the skirt fixes: node dev/lad/compare/build.mjs --out <dir>
//   <dir>/index.html     the page: both versions side by side, one camera, the same move and frame
//   <dir>/after/         this checkout
//   <dir>/before/        this checkout with before/ladanim.js and before/lass.js in place of src/play/player's (as they were before
//                        the skirt fixes 724fe2cb and 286445c5), built from a temporary worktree
//   <dir>/scenes.json    the moves to choose from, out of dev/lad/scenes.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..'), i = process.argv.indexOf('--out');
if (i < 0) { console.log('node dev/lad/compare/build.mjs --out <dir>'); process.exit(1); }
const OUT = path.resolve(process.argv[i + 1]), run = (cwd, ...a) => execFileSync(a[0], a.slice(1), { cwd, stdio: 'inherit' });
const vite = (cwd, out) => run(cwd, process.execPath, path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--config', path.join(cwd, 'dev/lad/compare/vite.config.mjs'), '--outDir', out);
fs.mkdirSync(OUT, { recursive: true });
vite(ROOT, path.join(OUT, 'after'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skirt-before-'));
run(ROOT, 'git', 'worktree', 'add', '--detach', '--force', tmp, 'HEAD');
try {
  fs.cpSync(HERE, path.join(tmp, 'dev/lad/compare'), { recursive: true }); // this page as it is here, committed or not
  for (const f of ['ladanim.js', 'lass.js']) fs.copyFileSync(path.join(HERE, 'before', f), path.join(tmp, 'src/play/player', f));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'));
  vite(tmp, path.join(OUT, 'before'));
} finally { run(ROOT, 'git', 'worktree', 'remove', '--force', tmp); }
fs.copyFileSync(path.join(HERE, 'index.html'), path.join(OUT, 'index.html'));
const { SCENES } = await import('../scenes.mjs');
const MOVES = [['crawl', 'Crawling'], ['walk', 'Tiptoe walk'], ['crouchslide', 'Crouch slide'], ['slopeslide', 'Sliding down a slope'], ['crouch', 'Crouching'], ['push', 'Pushing a wall'], ['net', 'Climbing a net'], ['around_tree', 'Going round a tree'], ['updown_tree', 'Climbing a tree'], ['ladder', 'Ladder'], ['pole', 'Pole'], ['perch', 'On top of a pole'], ['pound', 'Ground pound'], ['roll', 'Roll'], ['longjump', 'Long jump'], ['backflip', 'Backflip'], ['triple', 'Triple jump'], ['jump', 'Jump'], ['run', 'Running'], ['sprint_full', 'Sprinting'], ['idle', 'Standing'], ['seat', 'Sitting'], ['hurt', 'Hurt']];
fs.writeFileSync(path.join(OUT, 'scenes.json'), JSON.stringify(MOVES.map(([id, label]) => {
  const s = SCENES[id], n = (s.keys || []).reduce((a, [k]) => a + k, 0), { views, w, h, count, every, dist, clip, probe, ...scene } = s;
  return { id, label, start: s.from || 0, end: Math.max(n, (s.from || 0) + (s.count || 8) * (s.every || 3)), scene };
})));
console.log('built ' + OUT);

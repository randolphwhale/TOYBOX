// Builds the before-and-after page of the skirt fixes: node dev/lad/compare/build.mjs --out <dir>
//   <dir>/index.html, page.js   the page: one copy of the game, with the hero's model as it is now and as it was before the
//                               skirt fixes 724fe2cb and 286445c5 (before/ladanim.js, before/lass.js); see vite.config.mjs
//   <dir>/scenes.json           the moves to choose from, out of dev/lad/scenes.mjs
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..'), i = process.argv.indexOf('--out');
if (i < 0) { console.log('node dev/lad/compare/build.mjs --out <dir>'); process.exit(1); }
const OUT = path.resolve(process.argv[i + 1]);
execFileSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--config', path.join(HERE, 'vite.config.mjs'), '--outDir', OUT], { cwd: ROOT, stdio: 'inherit' });
const { SCENES } = await import('../scenes.mjs');
export const MOVES = [['crawl', 'Crawling'], ['walk', 'Tiptoe walk'], ['crouchslide', 'Crouch slide'], ['slopeslide', 'Sliding down a slope'], ['crouch', 'Crouching'], ['push', 'Pushing a wall', [2.6, 0.25, 6.5]], ['net', 'Climbing a net'], ['around_tree', 'Going round a tree'], ['updown_tree', 'Climbing a tree'], ['ladder', 'Ladder'], ['pole', 'Pole'], ['perch', 'On top of a pole'], ['pound', 'Ground pound'], ['roll', 'Roll'], ['longjump', 'Long jump'], ['backflip', 'Backflip'], ['triple', 'Triple jump'], ['jump', 'Jump'], ['run', 'Running'], ['sprint_full', 'Sprinting'], ['idle', 'Standing'], ['seat', 'Sitting'], ['hurt', 'Hurt']];
fs.writeFileSync(path.join(OUT, 'scenes.json'), JSON.stringify(MOVES.map(([id, label, cam]) => {
  const s = SCENES[id], n = (s.keys || []).reduce((a, [k]) => a + k, 0), { views, w, h, count, every, dist, clip, probe, ...scene } = s;
  return { id, label, cam, start: s.from || 0, end: Math.max(n, (s.from || 0) + (s.count || 8) * (s.every || 3)), scene };
})));
console.log('built ' + OUT);

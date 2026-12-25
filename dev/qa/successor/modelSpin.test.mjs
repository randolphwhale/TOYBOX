// Every remade model the game uses, in every version, from 42 angles (low, level, high, steep below, top and underside), standing still and at moments of its movement: no holes, no missing
// faces and no faces turned the wrong way, undersides included, and no
// overlapping faces of two colours that would flicker (PIECE-CHECKLIST.md, section 2). The looking is done by dev/remodel/spin.mjs, which also saves the
// pictures. It can't see surfaces cutting through each other or slivers: look at the pictures for those.
//   node dev/qa/successor/modelSpin.test.mjs [id...] [--out=/tmp/shots]
import fs from 'fs'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), args = process.argv.slice(2), out = args.find((a) => a.startsWith('--out=')) || '--out=/tmp/shots/gate';
const DIRS = ['world', 'pieces', 'r3'].map((d) => path.join(ROOT, 'src/successor/models', d)), there = (id) => DIRS.some((d) => fs.existsSync(path.join(d, id + '.js')));
// _files hold the shape; the piece that shows it in the gallery has its own name
const SHOWN = { _foliage: 'tree', _bush: ['bush', 'sneak_bush_hideout'], _crate: 'base_crate', _sword: 'gear_base_wooden_sword', _ride_ball: 'ride_ball', _zoom_boots: 'pu_zoom_boots', _zoom_boots_worn: 'pu_zoom_boots', _gilded_cape: 'pu_gilded_cape', _gilded_cape_worn: 'pu_gilded_cape', _spells_paper: ['spell_scroll_fireball', 'spell_scroll_shield_bubble'], _spells_ink: 'spell_scroll_fireball' }, PARTS = new Set(['_page', '_plain']);
const js = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const live = js(path.join(ROOT, 'src')).filter((f) => !f.includes('/successor/models/')).flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/successor\/models\/(?:world|pieces)\/(\w+)\.js['"]/g)].map((m) => m[1])).filter((n) => !PARTS.has(n)).flatMap((n) => SHOWN[n] || n);
const asked = args.filter((a) => !a.startsWith('--')), ids = [...new Set(asked.length ? asked : live)].sort(), missing = ids.filter((i) => !there(i));
for (const i of missing) console.log(`FAIL ${i}: no model file shows it. Name the piece that does in SHOWN, at the top of this check`);
const r = spawnSync(process.execPath, [path.join(ROOT, 'dev/remodel/spin.mjs'), '--every', '--times=0,0.7,1.12', out, ...ids.filter(there)], { encoding: 'utf8' }), lines = r.stdout.trim().split('\n');
const bad = lines.filter((l) => /BACKS SEEN|FLICKER|EMPTY|PAGE ERROR/.test(l)); for (const l of bad) console.log('FAIL ' + l.slice(0, 400));
const failed = missing.length || bad.length || r.status || !ids.length; if (failed && !bad.length && !missing.length) console.log('FAIL the look-around did not run: ' + (r.stderr || 'no models found').slice(0, 800));
console.log(`${ids.length} models (${ids.join(', ')}), ${lines.length} sheets of 42 angles: ${failed ? 'FAULTS' : 'all clean'}`); process.exit(failed ? 1 : 0);

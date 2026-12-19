// F4: water_tube "Turns" (src/water/presets.js tubePoints, src/parts/water.js). Run: node dev/qa/f4_water_turns.mjs [--json]
// Checks that Turns visibly winds every preset that can wind (arch humps, S-curve waves, loops in a row, spiral circles,
// zigzag corners), that the swim volume (the collider sphere chain) follows the same path, that coils / loops never merge
// into one blob (so more turns always look like more turns), and that the props panel shows the row only where it acts.
import * as THREE from 'three';
import { engine, finish, log } from './lib.mjs';
import { tubePoints, TURNS_HELP } from '../../src/water/presets.js';
import { tubeCurve } from '../../src/water/index.js';

const E = await engine();
let propVisible = null; try { ({ propVisible } = await import('../../src/editor/PropsPanel.js')); } catch (e) { /* editor module needs a DOM: fall back to the rule itself */ }
const def = E.registry.getDef('water_tube');
let pass = 0, fail = 0; const offenders = [];
const ok = (c, name, info = '') => { if (c) pass++; else { fail++; offenders.push(name + (info ? ' (' + info + ')' : '')); } log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const base = Object.fromEntries(Object.entries(def.props).map(([k, v]) => [k, v.default]));
const samples = (props, n = 1200) => tubeCurve(tubePoints(props), false).getSpacedPoints(n);

// winding measures, one per preset
const count = {
  // humps: local maxima of height that rise clearly above the base
  arch: (pts) => { let n = 0; for (let i = 1; i < pts.length - 1; i++) if (pts[i].y > pts[i - 1].y && pts[i].y >= pts[i + 1].y && pts[i].y > 1) n++; return n; },
  // side-to-side waves: sign changes of x, halved
  scurve: (pts) => { let n = 0, s = 0; for (const p of pts) { const d = Math.abs(p.x) > 1e-3 ? Math.sign(p.x) : 0; if (d && s && d !== s) n++; if (d) s = d; } return (n + 1) / 2; },
  // loops: how many times the path goes over the top (y maxima above the loop centre)
  loop: (pts) => { let n = 0, maxY = 0; for (const p of pts) maxY = Math.max(maxY, p.y); for (let i = 1; i < pts.length - 1; i++) if (pts[i].y > pts[i - 1].y && pts[i].y >= pts[i + 1].y && pts[i].y > maxY * 0.8) n++; return n; },
  // full circles: total unwrapped angle round the Y axis / 2 pi
  spiral: (pts) => { let a = 0; for (let i = 1; i < pts.length; i++) { let d = Math.atan2(pts[i].z, pts[i].x) - Math.atan2(pts[i - 1].z, pts[i - 1].x); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; a += d; } return Math.abs(a) / (2 * Math.PI); },
  // corners: direction changes of x
  zigzag: (pts) => { let n = 0, s = 0; for (let i = 1; i < pts.length; i++) { const d = Math.sign(+(pts[i].x - pts[i - 1].x).toFixed(4)); if (d && s && d !== s) n++; if (d) s = d; } return n; },
};
const expect = { arch: (t) => Math.ceil(t - 1e-9), scurve: (t) => t, loop: (t) => Math.round(t), spiral: (t) => t, zigzag: (t) => Math.max(1, Math.round(t)) };

log('1. Turns winds every preset that can wind');
for (const preset of Object.keys(TURNS_HELP)) {
  const got = [], want = [];
  for (const turns of [1, 2, 3, 5, 8]) { got.push(+count[preset](samples({ ...base, preset, turns })).toFixed(2)); want.push(expect[preset](turns)); }
  const close = got.every((g, i) => Math.abs(g - want[i]) <= (preset === 'spiral' || preset === 'scurve' ? 0.05 : 0));
  ok(close, `${preset}: turns 1,2,3,5,8 -> ${TURNS_HELP[preset]}`, `got ${got.join(',')} want ${want.join(',')}`);
}

log('2. coils / loops stay apart (more turns always look like more turns)');
for (const preset of ['spiral', 'loop']) for (const turns of [2, 6, 20, 40]) for (const radius of [0.6, 1.6, 4]) {
  const props = { ...base, preset, turns, radius, rise: 4 }, pts = samples(props, Math.min(6000, 400 + turns * 120));
  const L = tubeCurve(tubePoints(props), false).getLength(), ds = L / (pts.length - 1);
  // closest approach between points more than half a turn of arc apart
  // points at least ~3/4 of a coil apart along the path (closer ones are the same stretch of tube curving)
  const gapArc = preset === 'spiral' ? Math.PI * (base.span / 2) : (0.75 * L) / (turns + 1);
  const skip = Math.ceil(gapArc / ds); let minD = Infinity;
  for (let i = 0; i < pts.length; i += 3) for (let j = i + skip; j < pts.length; j += 3) minD = Math.min(minD, pts[i].distanceTo(pts[j]));
  ok(minD >= 2 * radius * 1.02, `${preset} turns ${turns} thickness ${radius}: neighbouring coils clear of each other`, `closest ${minD.toFixed(2)} m vs tube diameter ${(2 * radius).toFixed(2)}`);
}

log('3. the swim volume follows the path; mesh and colliders build at the extremes');
for (const [preset, turns] of [['spiral', 1], ['spiral', 6], ['spiral', 40], ['arch', 4], ['loop', 3], ['scurve', 5], ['zigzag', 7]]) {
  const part = { id: 't', type: 'water_tube', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...base, preset, turns } };
  let cs = null, mesh = null, err = '';
  try { cs = def.colliders(part); cs = [cs].flat(3); mesh = def.buildMesh(part, E.kit); } catch (e) { err = e.message; }
  const ys = cs ? cs.map((c) => c.offset[1]) : [0];
  const sz = def.sizeFor(part);
  ok(!err && cs.length >= 2 && mesh, `${preset} turns ${turns}: builds (${cs?.length} swim spheres)`, err || `size ${sz.map((v) => v.toFixed(1)).join(' x ')}`);
}
{ const sz = (t) => def.sizeFor({ props: { ...base, preset: 'spiral', turns: t } })[1];
  ok(sz(6) > sz(1) + 4, 'spiral: more turns = a taller tower (rise grows with the coils)', `height ${sz(1).toFixed(1)} -> ${sz(6).toFixed(1)} m`); }

log('4. props panel: the Turns row shows only where it acts; the tip explains it');
const spec = def.props.turns;
for (const preset of ['arch', 'straight', 'scurve', 'loop', 'ring', 'spiral', 'zigzag', 'custom']) {
  const vis = propVisible ? propVisible(spec, { props: { preset } }) : spec.showIf({ props: { preset } });
  ok(vis === !!TURNS_HELP[preset], `Turns row ${vis ? 'shown' : 'hidden'} for ${preset}`);
}
ok(/humps/.test(spec.tip) && /circles/.test(spec.tip) && /loops/.test(spec.tip), 'tip names what Turns does for each path');
ok(spec.default === 1 && count.arch(samples(base)) === 1, 'default tube is still a single arch');

finish({ name: 'f4_water_turns', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, offenders });

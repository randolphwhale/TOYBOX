// The remade Wobbler in play: it fights like the legacy one, its shoes keep still on the ground they stand on, it goes flat when it is stamped on,
// the four sizes, its colours, and what becomes of the Wobblers of older levels.
import * as THREE from 'three';
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { sortPieces, textHere } = await import('../../../src/systems/pieceEra.js'); const { sizePatch, sizedName } = await import('../../../src/parts/sizes.js'); const { speciesOf } = await import('../../../src/parts/speciesRules.js');
let bad = 0, n = 0; const check = (what, ok, saw = '') => { n++; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : saw); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, rot: 0, yaw: 0, scale, props }), ground = part('g', 'terrain_block', [0, -2, 0], {}, [30, 2, 30]), def = registry.getDef('wobbler');
async function world(type, props = {}, scale, start = [0, 0.05, 25]) { const w = await makeWorld({ version: 1, settings: { pieces: { v: 99, from: 'successor' } }, parts: [part('s', 'start', start), ground, part('e', type, [0, 0, 0], props, scale)] }); setInput(w, stubInput()); return [w, w.entities.find((x) => x.part?.id === 'e')]; }
const at = (o) => o.getWorldPosition(new THREE.Vector3());

for (const s of ['s', 'm', 'l', 'xl']) {
  const { scale, props } = sizePatch(def, s), slip = [], steps = [0, 0], down = [false, false];
  const [w, e] = await world('wobbler', { patrol: 12, speed: 2, ...props }, scale); for (let i = 0; i < 60; i++) w.update(1 / 60);
  let was = e.rig.feet.map(at); const from = e.pos.clone();
  for (let i = 0; i < 150; i++) { w.update(1 / 60); e.object3D.updateMatrixWorld(true); const now = e.rig.feet.map(at); now.forEach((p, k) => { const on = p.y - e.pos.y < 0.004 * e.sc; if (on && down[k]) slip.push(Math.hypot(p.x - was[k].x, p.z - was[k].z) * 60); if (on && !down[k]) steps[k]++; down[k] = on; }); was = now; }
  const speed = e.pos.distanceTo(from) / 2.5, mean = slip.reduce((a, b) => a + b, 0) / slip.length; check(`${sizedName(def, e.part)}: walks (${speed.toFixed(1)} m/s) and takes steps with both shoes`, speed > 1.5 && steps[0] > 1 && Math.abs(steps[0] - steps[1]) <= 1, steps);
  check(`${sizedName(def, e.part)}: a shoe on the ground slides far less than it walks`, mean < speed * 0.45, `${mean.toFixed(2)} of ${speed.toFixed(2)}`);
  const leaves = e.object3D.getObjectByName('sprout'); let t = 0; leaves.traverse((o) => { if (o.isMesh) t += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); globalThis['L' + s] = t;
}
check('leaves: one, two, two, three', Ls < Lm && Lm === Ll && Ll < Lxl, [Ls, Lm, Ll, Lxl]);

for (const type of ['enemy_walker', 'wobbler']) { // the same fight, step for step
  const [w, e] = await world(type, {}, undefined, [0, 0.05, 5]), seen = new Set(), p = w.player; let hurt = 0; const h = p.hurt.bind(p); p.hurt = (...a) => { const r = h(...a); if (r) hurt ||= w.ctx.time; return r; };
  for (let i = 0; i < 300; i++) { w.update(1 / 60); seen.add(e.state); } globalThis[type] = [[...seen].join(), hurt.toFixed(2), e.pos.toArray().map((v) => v.toFixed(2)).join()];
}
check('it notices, chases and hurts like the legacy one, at the same moments', JSON.stringify(enemy_walker) === JSON.stringify(wobbler) && +wobbler[1] > 0, JSON.stringify([enemy_walker, wobbler]));

{ const [w, e] = await world('wobbler'); for (let i = 0; i < 30; i++) w.update(1 / 60); e.onStomp(w.player, w.ctx); let low = 9, wide = 0; for (let i = 0; i < 20; i++) { w.update(1 / 60); e.object3D.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(e.rig.joints.body.children.find((c) => c.isMesh)); low = Math.min(low, b.max.y - b.min.y); wide = Math.max(wide, b.max.x - b.min.x); }
  check('stamped on, the plum goes flat and wide', low < 0.4 && wide > 1.2, [low, wide]); for (let i = 0; i < 40; i++) w.update(1 / 60); check('and it is gone after that', e._removed); }
{ const [w, e] = await world('wobbler', { $hp: 5 }); e.hp = 5; for (let i = 0; i < 20; i++) w.update(1 / 60); e.onHit({ kind: 'slash', damage: 1, dir: new THREE.Vector3(0, 0, 1), from: w.player }, w.ctx); let k = 0; for (let i = 0; i < 40; i++) { w.update(1 / 60); k = Math.max(k, Math.abs(e.rig.joints.body.scale.y - 1)); } check('a blow it survives makes it wobble', !e.dead && k > 0.15, k);
  for (let i = 0; i < 120; i++) w.update(1 / 60); check('and it stands as before afterwards', Math.abs(e.rig.joints.body.scale.y - 1) < 0.1, e.rig.joints.body.scale.y); }

const look = { palette: { body: '#d03030', shoes: '#2040ff' } }, { kit } = await import('../../../src/gfx/meshkit.js'), plain = def.buildMesh(part('a', 'wobbler', [0, 0, 0]), kit), red = def.buildMesh(part('a', 'wobbler', [0, 0, 0], { $look: look }), kit);
const hue = (o) => { const m = o.getObjectByName('body').children.find((c) => c.isMesh && c.geometry.attributes.color).geometry.attributes.color; return [m.getX(9), m.getY(9), m.getZ(9)]; }; check('its colours can be changed', hue(red)[0] > hue(red)[2] * 2 && hue(plain)[2] > hue(plain)[0], [hue(plain), hue(red)].join(' | '));

const level = (from) => ({ version: 1, settings: { pieces: { v: 13, from }, species: { a: { name: 'Red', kind: 'enemy_walker', keys: ['body', 'b05cff'], orig: '#b05cff', hex: '#d03030', $lvl: 4 } } }, ext: { rules: [{ do: 'spawn', part: 'enemy_walker' }] }, parts: [part('p', 'enemy_walker', [0, 0, 0], { patrol: 3, $size: 'l', $look: { palette: { b05cff: '#d03030' } } }), part('d', 'wave_director', [0, 0, 0], { waves: 'enemy_walker*2, enemy_spiky' })] });
{ const l = sortPieces(level('successor')), p = l.parts[0]; check('a Wobbler placed in the successor becomes the new one, with its settings, size and colour', p.type === 'wobbler' && p.props.patrol === 3 && p.props.$size === 'l' && p.props.$look.palette.body === '#d03030', JSON.stringify(p));
  check('so do those in its waves and rules', l.parts[1].props.waves === 'wobbler*2, enemy_spiky' && l.ext.rules[0].part === 'wobbler'); check('and its species is still its species', speciesOf(p, l.settings.species)?.[1].$lvl === 4); check('also when the species is one of the whole game', speciesOf(p, level('successor').settings.species)?.[1].$lvl === 4); }
{ const l = sortPieces(level('legacy')), p = l.parts[0]; check('one in a legacy level stays the legacy one', p.type === 'enemy_walker' && p.props.$look.palette.b05cff && speciesOf(p, l.settings.species) && l.parts[1].props.waves === 'enemy_walker*2, enemy_spiky'); check('waves a piece brings in by itself follow the level', textHere('enemy_walker*3', l) === 'enemy_walker*3' && textHere('enemy_walker*3', sortPieces(level('successor'))) === 'wobbler*3'); }
console.log(`${n - bad} of ${n} ok`); process.exit(bad ? 1 : 0);

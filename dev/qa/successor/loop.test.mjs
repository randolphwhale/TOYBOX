// The Loop: Lad runs straight ahead from ordinary ground through it and off onto ordinary ground, on each part of the lane, at
// several sizes, still and moving. He never leaves the surface, and comes out as far from the lane's middle as he went in.
// A loop does that as it was placed, by its own gravity or by the Gravity Shape that is taken off it, and that holds him nowhere else:
// not on its outside, not under it, not on its ends. As a planet it holds him on every face, its short ends too.
//   node dev/qa/successor/loop.test.mjs [through | sides]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const only = process.argv[2], { uncouple } = await import('../../../src/play/uncouple.js');
const { planetShape, shapeGap } = await import('../../../src/play/planetShapes.js');
const V = THREE.Vector3, Q = THREE.Quaternion, part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
let bad = 0;
if (only !== 'sides') for (const [k, $motion, loose] of [[[1, 1, 1]], [[1.5, 1.6, 1.5]], [[.7, .7, .7]], [[1.4, .8, 1.3]], [[1, 1, 1], null, true], [[1, 1, 1], { kind: 'line', pts: [[0, 0, 0], [20, 6, 0]], speed: 4 }]]) for (const place of [0, -.7, .7]) {
  const size = registry.getDef('land_loop').size.map((v, i) => v * k[i]), S = planetShape('loop', size, { planet: 'ride' }), z = S.strip.at(S.strip.from).p.z, high = 2 * S.r, off = place * S.strip.half, X = size[0] / 2, m = $motion ? { $motion } : {};
  const loop = part('t', 'land_loop', [0, 0, 0], { ...m }, k), cut = loose && uncouple(loop, registry.getDef('land_loop')); if (cut) loop.props = cut.piece;
  const w = await makeWorld({ name: 'loop', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [-X - 8, high + .1, z + off]), part('in', 'terrain_block', [-X - 8, 0, z], m, [2, high, 1]),
    loop, ...(cut ? [{ ...cut.field, id: 'u' }] : []), part('out', 'terrain_block', [X + 16, 0, -z], m, [4, high, 1.5])] }, { noBatch: true });
  const p = w.player, e = w.entities.find((x) => x.part?.id === 't'), dir = new V(1, 0, 0), up = () => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q()); setInput(w, stubInput()); p.invincible = true;
  let last = null, was = null, low = 1, turn = 0, gap = 0, through = false; const at = () => p.pos.clone().sub(e.pos);
  p._wish = () => { const u = up(); if (last) dir.applyQuaternion(new Q().setFromUnitVectors(last, u)); last = u; dir.addScaledVector(u, -dir.dot(u)).normalize(); const v = dir.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
  for (let i = 0; i < 1200 && !through; i++) {
    w.update(1 / 60); const u = up(), l = at(); if (was) turn = Math.max(turn, was.angleTo(u) * 57.3); was = u; low = Math.min(low, u.y);
    if (i > 30 && Math.abs(l.x) < X - .3) gap = Math.max(gap, Math.abs(shapeGap(S, l))); through = l.x > X + 2 && low < -.95 && u.y > .999 && p.grounded; if (l.y < -5) break;
  }
  const side = at().z + z - off, good = through && gap < .05 && turn < 4 && Math.abs(side) < .25; if (!good) bad++;
  console.log(good ? '  ok  ' : '  FAIL', `${size.map((v) => +v.toFixed(1)).join(' x ')}${$motion ? ', moving' : loose ? ', its gravity taken off it' : ''}, ${place ? (place > 0 ? 'right' : 'left') + ' side' : 'middle'} of the lane`, `turns ${turn.toFixed(1)} degrees a frame at most, off the ground ${gap.toFixed(3)} m, comes out ${side.toFixed(2)} m aside`); w.dispose?.();
}
// He is put down on a spot of it, with his soles toward it, and stays there or falls
if (only !== 'through') for (const k of [[1, 1, 1], [1.5, 1.6, 1.5], [1.4, .8, 1.3]]) for (const planet of [false, true]) {
  const size = registry.getDef('land_loop').size.map((v, i) => v * k[i]), S = planetShape('loop', size, { planet: planet || 'ride' }), t = S.thick / 2, long = S.strip.segs.at(-1).s0 + S.strip.segs.at(-1).len, spot = (f, side, z = 0) => { const e = S.strip.at(long * f, z * S.strip.half), n = e.n.multiplyScalar(side); return [e.p.addScaledVector(n, t), n]; }, X = size[0] / 2, end = (x) => { const e = S.strip.at(x < 0 ? S.strip.from : S.strip.to); return [new V(x * X, S.r, e.p.z), new V(x, 0, 0)]; };
  const edge = (f, side) => { const e = S.strip.at(long * f, side * S.strip.half); return [e.p.addScaledVector(e.o, side * t), e.o.multiplyScalar(side)]; };
  const spots = { 'inside, going up': [...spot(.4, 1), true], 'inside, at the top': [...spot(.5, 1), true], 'inside, at the side of the lane': [...spot(.5, 1, .9), true], 'inside, going down': [...spot(.6, 1), true], 'outside, going up': [...spot(.4, -1), planet], 'outside, going down': [...spot(.6, -1), planet], 'under the way in': [...spot(.05, -1), planet], 'under the way out': [...spot(.95, -1), planet], 'the end it begins with': [...end(-1), planet], 'the end it stops with': [...end(1), planet], 'the edge of the ring': [...edge(.42, -1), planet], 'the other edge of the ring': [...edge(.58, 1), planet] }; const wrong = [];
  for (const [name, [at, n, holds]] of Object.entries(spots)) {
    const w = await makeWorld({ name: 'loop', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [0, 90, 0]), part('t', 'land_loop', [0, 0, 0], planet ? { planet } : {}, k)] }, { noBatch: true }), p = w.player; setInput(w, stubInput()); p.invincible = true; w.update(1 / 60); p.teleport(at.clone().addScaledVector(n, .3)); p.vel.set(0, 0, 0);
    for (let i = 0; i < 50; i++) w.update(1 / 60); const from = p.pos.clone(); for (let i = 0; i < 90; i++) w.update(1 / 60);
    const up = new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q()), on = !!p._gravityField && p.grounded && p.pos.distanceTo(at) < 1.2 && from.distanceTo(p.pos) < .25 && up.angleTo(n) < .5, free = !p._gravityField || up.y > .97 || p.pos.distanceTo(at) > 3; if (holds ? !on : !free) wrong.push(`${name}: ${holds ? 'does not hold him' : 'holds him'} (${p.pos.distanceTo(at).toFixed(1)} m away, up ${up.toArray().map((v) => v.toFixed(1))})`); w.dispose?.();
  }
  if (wrong.length) bad++; console.log(wrong.length ? '  FAIL' : '  ok  ', `${size.map((v) => +v.toFixed(1)).join(' x ')}, ${planet ? 'a planet: it holds him on every face' : 'as placed: it holds him on the inside and nowhere else'}`, wrong.join('; '));
}
// Lad runs off one face of a planet and round to the next, lengthways: out over the end, under the lane, up the outside of the ring
if (only !== 'through') { const S = planetShape('loop', registry.getDef('land_loop').size), at = S.strip.at(S.strip.to - 1); for (const [sx, sz] of [[1, 0], [1, .3], [.2, 1]]) {
  const w = await makeWorld({ name: 'loop', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [at.p.x, 2 * S.r + .1, at.p.z]), part('t', 'land_loop', [0, 0, 0], { planet: true })] }, { noBatch: true }), p = w.player, dir = new V(sx, 0, sz).normalize(), up = () => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q()); setInput(w, stubInput()); p.invincible = true; let was = null, lost = 0, gap = 0, turn = 0, air = 0; const ups = new Set();
  p._wish = () => { const u = up(); if (was) dir.applyQuaternion(new Q().setFromUnitVectors(was, u)); was = u; dir.addScaledVector(u, -dir.dot(u)).normalize(); const v = dir.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
  let last = null; for (let i = 0; i < 1400; i++) { w.update(1 / 60); if (i < 30) continue; const u = up(), g = shapeGap(S, p.pos); if (!p._gravityField) lost++; if (!p.grounded) air++; else gap = Math.max(gap, Math.abs(g)); if (last) turn = Math.max(turn, last.angleTo(u) * 57.3); last = u; ups.add(u.toArray().map(Math.round).join()); }
  const good = !lost && gap < .15 && air < 60 && ups.size >= 5 && [...ups].some((u) => Math.abs(+u.split(',')[0]) === 1); if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', `running on and on over a planet loop, ${sx}, ${sz}:`, `lost ${lost}, off the ground ${gap.toFixed(2)} m, in the air ${air} steps, turns ${turn.toFixed(1)} degrees a step at most, ${ups.size} ways up`); w.dispose?.(); } }
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);

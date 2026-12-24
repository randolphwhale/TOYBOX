// The Loop: Lad runs straight ahead from ordinary ground through it and off onto ordinary ground, on each part of the lane, at
// several sizes, still and moving. He never leaves the surface, and comes out as far from the lane's middle as he went in.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { planetShape, shapeGap } = await import('../../../src/play/planetShapes.js');
const V = THREE.Vector3, Q = THREE.Quaternion, part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
let bad = 0;
for (const [k, $motion] of [[[1, 1, 1]], [[1.5, 1.6, 1.5]], [[.7, .7, .7]], [[1.4, .8, 1.3]], [[1, 1, 1], { kind: 'line', pts: [[0, 0, 0], [20, 6, 0]], speed: 4 }]]) for (const place of [0, -.7, .7]) {
  const size = registry.getDef('land_loop').size.map((v, i) => v * k[i]), S = planetShape('loop', size), z = S.strip.at(S.strip.from).p.z, high = 2 * S.r, off = place * S.strip.half, X = size[0] / 2, m = $motion ? { $motion } : {};
  const w = await makeWorld({ name: 'loop', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', [-X - 8, high + .1, z + off]), part('in', 'terrain_block', [-X - 8, 0, z], m, [2, high, 1]),
    part('t', 'land_loop', [0, 0, 0], { planet: true, ...m }, k), part('out', 'terrain_block', [X + 16, 0, -z], m, [4, high, 1.5])] }, { noBatch: true });
  const p = w.player, e = w.entities.find((x) => x.part?.id === 't'), dir = new V(1, 0, 0), up = () => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q()); setInput(w, stubInput()); p.invincible = true;
  let last = null, was = null, low = 1, turn = 0, gap = 0, through = false; const at = () => p.pos.clone().sub(e.pos);
  p._wish = () => { const u = up(); if (last) dir.applyQuaternion(new Q().setFromUnitVectors(last, u)); last = u; dir.addScaledVector(u, -dir.dot(u)).normalize(); const v = dir.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
  for (let i = 0; i < 1200 && !through; i++) {
    w.update(1 / 60); const u = up(), l = at(); if (was) turn = Math.max(turn, was.angleTo(u) * 57.3); was = u; low = Math.min(low, u.y);
    if (i > 30 && Math.abs(l.x) < X - .3) gap = Math.max(gap, Math.abs(shapeGap(S, l))); through = l.x > X + 2 && low < -.95 && u.y > .999 && p.grounded; if (l.y < -5) break;
  }
  const side = at().z + z - off, good = through && gap < .05 && turn < 4 && Math.abs(side) < .25; if (!good) bad++;
  console.log(good ? '  ok  ' : '  FAIL', `${size.map((v) => +v.toFixed(1)).join(' x ')}${$motion ? ', moving' : ''}, ${place ? (place > 0 ? 'right' : 'left') + ' side' : 'middle'} of the lane`, `turns ${turn.toFixed(1)} degrees a frame at most, off the ground ${gap.toFixed(3)} m, comes out ${side.toFixed(2)} m aside`); w.dispose?.();
}
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);

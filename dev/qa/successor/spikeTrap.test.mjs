// The remade Spike Trap and its two ways of resizing (w: wider or deeper adds spikes of the same size, plain bigger makes them larger).
//   node dev/qa/successor/spikeTrap.test.mjs
import assert from 'node:assert/strict';
import { registry, THREE, mkWorld, P, flat } from '../../A/movement.lib.mjs';
import { clampScale } from '../../../src/terrain/index.js';
await registry.ensureAll?.();
const { kit } = await import('../../../src/gfx/meshkit.js');
const def = registry.getDef('spike_trap'), old = registry.getDef('spikes');
let n = 0; const ok = (name) => { n++; console.log('ok ' + name); }, near = (a, b, e, why) => assert(Math.abs(a - b) <= e, `${why}: ${a}, wanted ${b}`);
const part = (scale, props = {}) => ({ id: 'x', type: 'spike_trap', pos: [0, 0, 0], scale, props });
// the placed trap in metres: its box, and every spike (by its point) with the width of its foot
function placed(scale) {
  const g = def.buildMesh(part(scale), kit); g.scale.set(...scale); g.updateMatrixWorld(true);
  const v = new THREE.Vector3(), tips = new Map(), box = new THREE.Box3().setFromObject(g), node = g.getObjectByName('spikes').children.find((m) => m.isMesh), at = node.geometry.attributes.position; let y = -9, half = 0;
  for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(node.matrixWorld); y = Math.max(y, v.y); }
  for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(node.matrixWorld); if (v.y > y - 1e-4) tips.set(v.x.toFixed(3) + ',' + v.z.toFixed(3), v.clone()); }
  const t = [...tips.values()]; for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(node.matrixWorld); if (Math.hypot(v.x - t[0].x, v.z - t[0].z) < 0.2 * scale[1]) half = Math.max(half, Math.hypot(v.x - t[0].x, v.z - t[0].z)); }
  return { box, count: t.length, tall: y, thick: half };
}
const one = placed([1, 1, 1]);
{
  let last = one.count;
  for (const s of [[1.5, 1, 1], [2, 1, 1], [3, 1, 1], [3, 1, 2], [3, 1, 3], [6, 1, 6]]) {
    const p = placed(s); assert(p.count > last, `${s}: more spikes than before (${p.count}, was ${last})`); last = p.count;
    near(p.tall, one.tall, 1e-3, s + ' height of a spike'); near(p.thick, one.thick, 0.012, s + ' thickness of a spike'); near(p.box.max.x - p.box.min.x, 2 * s[0], 0.02, s + ' width'); near(p.box.max.z - p.box.min.z, 2 * s[2], 0.02, s + ' depth');
  }
  for (let x = 1, was = def.repeats.count(part([1, 1, 1])); x < 14; x += 0.25) { const c = def.repeats.count(part([x, 1, 1])); assert(c[0] >= was[0] && c[1] === was[1], `widening to ${x} never takes spikes away: ${was} then ${c}`); was = c; }
  ok('wider or deeper: more spikes of the same size');
}
for (const k of [0.5, 2, 4]) { const p = placed([k, k, k]); assert.equal(p.count, one.count); near(p.tall, one.tall * k, 0.01 * k, k + ' height'); near(p.thick, one.thick * k, 0.01 * k, k + ' thickness'); }
{ const p = placed([4, 2, 2]), q = placed([2, 1, 1]); assert.equal(p.count, q.count, 'a wide one made bigger keeps its spikes'); near(p.tall, 2 * q.tall, 0.01, 'and they are larger'); }
ok('plain bigger: the same spikes, larger');
{
  for (const [scale, from, want, why] of [[[1, 2, 1], [1, 1, 1], [2, 2, 2], 'pulled up'], [[3, 0.5, 1], [3, 1, 1], [1.5, 0.5, 0.5], 'pushed down'], [[3, 1, 1], [1, 1, 1], [3, 1, 1], 'pulled wide'], [[2, 2, 2], [1, 1, 1], [2, 2, 2], 'a corner']]) assert.deepEqual(clampScale(def, scale, from), want, why);
  const far = clampScale(def, [40, 30, 1], [40, 1, 1]); assert(far.every((v) => v <= 64)); near(far[0] / far[1], 40, 1e-6, 'it stops as a whole at the size limit'); ok('the resize handles: up makes it all larger, sideways adds spikes');
}
for (const s of [[1, 1, 1], [3, 1, 1], [0.25, 1, 1], [2, 2, 2], [0.25, 4, 3], [64, 1, 64], [64, 64, 64]]) {
  const p = placed(s), size = def.sizeFor(part(s));
  let tris = 0; def.buildMesh(part(s), kit).traverse((m) => { if (m.isMesh) tris += m.geometry.attributes.position.count / 3; }); assert(tris < 66000, `${s}: ${tris} triangles`);
  near(p.box.max.y, size[1] * s[1], 0.012 * s[1], s + ' the size the editor shows'); assert(p.count >= 4);
}
ok('from the smallest strip to the largest floor');
// in play: where he stands, and where it hurts
const play = (type, scale, props, start) => mkWorld([...flat(), P(type, [0, 0, 0], { scale, props })], start, 0);
for (const s of [[1, 1, 1], [3, 1, 1], [2, 2, 2], [0.5, 1, 1.5]]) {
  const safe = play('spike_trap', s, { mode: 'timed', onTime: 0.2, offTime: 10, phase: 0.4 }, [0, 0.31 * s[1] + 0.02, 0]); safe.settle(3); let low = 9; safe.run(120, (f, p) => { low = Math.min(low, p.pos.y); });
  const k = Math.min(s[1], s[0] / 0.45, s[2] / 0.45); near(low, 0.3 * k, 0.02, s + ' he stands on the plate while they are down'); assert.equal(safe.p.hp ?? safe.p.health, safe.p.maxHp ?? safe.p.hp ?? safe.p.health, s + ' and is not hurt');
}
{
  const hurtOf = (type, props) => { const s = play(type, [2, 1, 1], props, [0, 1.2, 0]); let hurt = 0, first = null; s.w.events?.on?.('player:hurt', () => { hurt++; }); const hp = s.p.hp; s.run(60, (f, p) => { if (first === null && (hurt || p.hp < hp || p.state === 'hurt' || p.invuln > 0)) first = f; }); return first; };
  assert(hurtOf('spike_trap', {}) !== null, 'spikes that are up hurt'); assert.equal(hurtOf('spike_trap', { mode: 'timed', onTime: 0.2, offTime: 10, phase: 0.4 }), null, 'spikes that are down do not');
  near(hurtOf('spike_trap', {}), hurtOf('spikes', {}), 1, 'as soon as the legacy ones');
}
ok('stand on the plate while they are down, hurt while they are up');
assert.deepEqual(Object.keys(def.props), Object.keys(old.props)); for (const k in old.props) assert.equal(def.props[k].default, old.props[k].default, k); ok('every setting of the legacy trap, with the same defaults');
console.log(`PASS spike trap: ${n} groups`); process.exit(0);

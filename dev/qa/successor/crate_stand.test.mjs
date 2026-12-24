// The Wooden Crate in the real World: Lad stands on it, climbs a stack, is stopped by it, pushes it, and can still pick it up.
// It breaks when the maker says so, its colours follow one main colour, and other props stay as they were.
import { engine, makeWorld } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw }), GROUND = part('block', [0, -1, 0], [40, 1, 40]);
async function play(parts, run) {
  const w = await makeWorld({ version: 1, name: 'crate', settings: { killY: -40 }, parts: [part('start', [0, 0, 0]), GROUND, ...parts] }), p = w.player, i = w.input;
  const tick = (n = 1) => { while (n-- > 0) w.update(1 / 60); };
  try { tick(20); await run({ w, p, i, tick, items: w.entities.filter((e) => e.isProp) }); } finally { w.dispose(); }
}
const drop = (p, x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); };
for (const k of [0.6, 1, 1.6, 3]) for (const yaw of [0, 0.6]) await play([part('wooden_crate', [0, 0, 4], [k, k, k], {}, yaw)], ({ p, tick }) => {
  drop(p, 0, 0.9 * k + 1, 4); let hop = 0; tick(40); for (let f = 0; f < 60; f++) { tick(); hop = Math.max(hop, Math.abs(p.pos.y - 0.9 * k)); }
  ok(`x${k}, turned ${yaw}: he stands on the lid without bouncing`, hop < 0.03 && p.body.grounded, `${p.pos.y.toFixed(3)} m, lid at ${(0.9 * k).toFixed(3)}`);
});
await play([part('wooden_crate', [0, 0, 4]), part('wooden_crate', [0, 0.9, 4])], ({ p, tick }) => { drop(p, 0, 3, 4); tick(90); ok('he stands on a stack of two', Math.abs(p.pos.y - 1.8) < 0.05 && p.body.grounded, p.pos.y.toFixed(3)); });
for (const held of [true, false]) await play([part('wooden_crate', [0, 0, 4], [1, 1, 1], held ? { $inside: { items: [{ piece: 'key' }] } } : {})], ({ w, p, i, tick, items: [c] }) => {
  const at = c.pos.clone(); drop(p, 0, 3, 4); tick(2); i.simulateKey('ShiftLeft', true); tick(4); i.simulateKey('ShiftLeft', false); tick(90); const keys = w.entities.filter((e) => e.part?.type === 'key').length;
  ok(held ? 'a ground pound from on top opens one that holds something' : 'and leaves an empty one as it was', held ? c.alive === false && keys === 1 : c.alive !== false && c.pos.distanceTo(at) < 0.05, `${keys} keys`);
});
await play([part('wooden_crate', [0, 0, 2])], ({ p, i, tick, items: [c] }) => {
  p.yaw = 0; const z0 = c.pos.z; let near = 9; i.simulateKey('KeyW', true); for (let f = 0; f < 60; f++) { tick(); near = Math.min(near, c.pos.z - p.pos.z); } i.simulateKey('KeyW', false);
  ok('running into it: he never goes inside', near > 0.75, `${near.toFixed(2)} m between their middles`); ok('and it slides ahead of him', c.pos.z - z0 > 0.5 && c.pos.z - z0 < 4 && Math.abs(c.pos.x) < 0.2, `${(c.pos.z - z0).toFixed(2)} m in a second`);
});
await play([part('wooden_crate', [0, 0, 2]), part('block', [0, 0, 3.5], [6, 4, 1])], ({ p, i, tick, items: [c] }) => {
  p.yaw = 0; i.simulateKey('KeyW', true); tick(90); i.simulateKey('KeyW', false); ok('against a wall it stops, and stops him', c.pos.z < 2.7 && p.pos.z < 2 && !p.dead, `crate ${c.pos.z.toFixed(2)}, Lad ${p.pos.z.toFixed(2)}`);
});
await play([part('wooden_crate', [0, 0, 1.3])], ({ p, i, tick, items: [c] }) => {
  p.yaw = 0; const at = p.pos.clone(); ok('he still picks it up', p.loadout.carry.pickUp(c)); tick(30); ok('and is not pushed about while he holds it', p.pos.distanceTo(at) < 0.1);
  p.loadout.carry.drop(); tick(60); ok('put down, it stays beside him', c.pos.distanceTo(p.pos) > 0.8 && c.pos.distanceTo(p.pos) < 2, c.pos.distanceTo(p.pos).toFixed(2));
});
await play([part('wooden_crate', [0, 6, 0.1])], ({ p, tick }) => { tick(120); ok('one that falls on his head does not hurt or trap him', !p.dead && Number.isFinite(p.pos.y) && p.pos.y > -0.1, p.pos.toArray().map((x) => x.toFixed(2)).join()); });
await play([part('wooden_crate', [0, 3, 4], [1, 1, 1], { impactCount: 1, impactAction: 'break', impactSpeed: 1 })], ({ w, p, tick, items: [c] }) => {
  tick(90); ok('set to break, it is gone after the fall', c.alive === false && !w.entities.includes(c)); drop(p, 0, 2, 4); tick(60); ok('and leaves nothing solid behind', Math.abs(p.pos.y) < 0.05, p.pos.y.toFixed(3));
});
const stack = (n, y = 0, z = 4) => [...Array(n)].map((_, k) => part('wooden_crate', [0, y + k * 0.9, z]));
const tower = (items, x, y, z) => Math.max(...items.map((c, k) => Math.hypot(c.pos.x - x, c.pos.y - y - k * 0.9, c.pos.z - z)));
await play(stack(5), ({ tick, items }) => { tick(300); const d = tower(items, 0, 0, 4); ok('five placed in a stack stay exactly where they were put', d < 0.02, `${d.toFixed(3)} m`); });
for (const [name, motion] of [['slides', { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], speed: 2 }], ['lifts', { kind: 'line', pts: [[0, 0, 0], [0, 4, 0]], speed: 2 }], ['turns', { kind: 'spin', period: 8 }]]) await play([part('block', [0, 0, 8], [3, 0.5, 3], { $motion: motion }), ...stack(4, 0.5, 8)], ({ w, tick, items }) => {
  let far = 0; const b = w.entities.find((e) => e.part?.props?.$motion);
  for (let f = 0; f < 480; f++) { tick(); far = Math.max(far, tower(items, items[0].pos.x, items[0].pos.y, items[0].pos.z), Math.hypot(items[0].pos.x - b.pos.x, items[0].pos.z - b.pos.z)); }
  ok(`a stack of four rides a platform that ${name}`, far < 0.1, `${far.toFixed(3)} m out of line at most`);
});
await play(stack(3, 0, 2), ({ p, i, tick, items }) => {
  tick(60); p.yaw = 0; i.simulateKey('KeyW', true); tick(60); i.simulateKey('KeyW', false); tick(60);
  ok('pushed at the bottom, the whole stack slides', items[0].pos.z > 2.5 && tower(items, items[0].pos.x, 0, items[0].pos.z) < 0.1, `moved ${(items[0].pos.z - 2).toFixed(2)} m, ${tower(items, items[0].pos.x, 0, items[0].pos.z).toFixed(3)} m out of line`);
  tick(90); p.loadout.carry.pickUp(items[0]); tick(90); ok('with the bottom one picked up, the others come down', items[1].pos.y < 0.05 && Math.abs(items[2].pos.y - 0.9) < 0.05, `${items[1].pos.y.toFixed(2)}, ${items[2].pos.y.toFixed(2)}`);
});
await play(stack(3), ({ p, tick, items }) => { tick(90); items[1].onHit({ kind: 'explosion', from: p }); tick(150); const low = items[2].pos.y - (Math.abs(items[2].pos.z - items[0].pos.z) < 0.9 ? 0.9 : 0); ok('a blast on the middle one throws it clear, and the top one comes down', items[1].pos.y < 0.05 && items[1].pos.z > 5 && Math.abs(low) < 0.05, items.map((c) => c.pos.toArray().map((v) => v.toFixed(1))).join(' | ')); });
await play([part('base_beach_ball', [0, 0, 4])], ({ p, tick }) => { drop(p, 0, 2, 4); let up = 0; for (let f = 0; f < 60; f++) { tick(); up = Math.max(up, p.vel.y); } ok('a beach ball still bounces him', up > 5, up.toFixed(1)); });
console.log(`crate ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

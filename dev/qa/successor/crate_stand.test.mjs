// The Wooden Crate in the real World: Pip stands on it, climbs a stack, is stopped by it, pushes it, and can still pick it up.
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
for (const k of [0.6, 1, 1.6, 3]) for (const yaw of [0, 0.6]) await play([part('base_crate', [0, 0, 4], [k, k, k], {}, yaw)], ({ p, tick }) => {
  drop(p, 0, 0.9 * k + 1, 4); let hop = 0; tick(40); for (let f = 0; f < 60; f++) { tick(); hop = Math.max(hop, Math.abs(p.pos.y - 0.9 * k)); }
  ok(`x${k}, turned ${yaw}: he stands on the lid without bouncing`, hop < 0.03 && p.body.grounded, `${p.pos.y.toFixed(3)} m, lid at ${(0.9 * k).toFixed(3)}`);
});
await play([part('base_crate', [0, 0, 4]), part('base_crate', [0, 0.9, 4])], ({ p, tick }) => { drop(p, 0, 3, 4); tick(90); ok('he stands on a stack of two', Math.abs(p.pos.y - 1.8) < 0.05 && p.body.grounded, p.pos.y.toFixed(3)); });
await play([part('base_crate', [0, 0, 2])], ({ p, i, tick, items: [c] }) => {
  p.yaw = 0; const z0 = c.pos.z; let near = 9; i.simulateKey('KeyW', true); for (let f = 0; f < 60; f++) { tick(); near = Math.min(near, c.pos.z - p.pos.z); } i.simulateKey('KeyW', false);
  ok('running into it: he never goes inside', near > 0.75, `${near.toFixed(2)} m between their middles`); ok('and it slides ahead of him', c.pos.z - z0 > 0.5 && c.pos.z - z0 < 4 && Math.abs(c.pos.x) < 0.2, `${(c.pos.z - z0).toFixed(2)} m in a second`);
});
await play([part('base_crate', [0, 0, 2]), part('block', [0, 0, 3.5], [6, 4, 1])], ({ p, i, tick, items: [c] }) => {
  p.yaw = 0; i.simulateKey('KeyW', true); tick(90); i.simulateKey('KeyW', false); ok('against a wall it stops, and stops him', c.pos.z < 2.7 && p.pos.z < 2 && !p.dead, `crate ${c.pos.z.toFixed(2)}, Pip ${p.pos.z.toFixed(2)}`);
});
await play([part('base_crate', [0, 0, 1.3])], ({ p, i, tick, items: [c] }) => {
  p.yaw = 0; const at = p.pos.clone(); ok('he still picks it up', p.loadout.carry.pickUp(c)); tick(30); ok('and is not pushed about while he holds it', p.pos.distanceTo(at) < 0.1);
  p.loadout.carry.drop(); tick(60); ok('put down, it stays beside him', c.pos.distanceTo(p.pos) > 0.8 && c.pos.distanceTo(p.pos) < 2, c.pos.distanceTo(p.pos).toFixed(2));
});
await play([part('base_crate', [0, 6, 0.1])], ({ p, tick }) => { tick(120); ok('one that falls on his head does not hurt or trap him', !p.dead && Number.isFinite(p.pos.y) && p.pos.y > -0.1, p.pos.toArray().map((x) => x.toFixed(2)).join()); });
await play([part('base_crate', [0, 3, 4], [1, 1, 1], { impactCount: 1, impactAction: 'break', impactSpeed: 1 })], ({ w, p, tick, items: [c] }) => {
  tick(90); ok('set to break, it is gone after the fall', c.alive === false && !w.entities.includes(c)); drop(p, 0, 2, 4); tick(60); ok('and leaves nothing solid behind', Math.abs(p.pos.y) < 0.05, p.pos.y.toFixed(3));
});
await play([part('base_beach_ball', [0, 0, 4])], ({ p, tick }) => { drop(p, 0, 2, 4); let up = 0; for (let f = 0; f < 60; f++) { tick(); up = Math.max(up, p.vel.y); } ok('a beach ball still bounces him', up > 5, up.toFixed(1)); });
console.log(`crate ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

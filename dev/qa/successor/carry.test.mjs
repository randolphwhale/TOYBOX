// Carrying in the real World (src/systems/carry.js, player/sockets.js): always in front of him (w), lifted a little over steps and up
// slopes, stopping him at a wall, never left or thrown inside a wall, throws still land where they are aimed, and levels saved with 'overhead' still work.
import * as THREE from 'three';
import { engine, makeWorld } from '../lib.mjs';
import { RIDE_GRIPS, hangsFrom } from '../../../src/play/player/ridegrips.js';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw: 0 }), _at = new THREE.Vector3(), GROUND = part('block', [0, -1, 0], [40, 1, 40]);
async function play(parts, run) {
  const w = await makeWorld({ version: 1, name: 'carry', settings: { killY: -40 }, parts: [part('start', [0, 0, 0]), GROUND, ...parts] }), p = w.player, i = w.input;
  const t = { w, p, i, tick: (n = 1) => { while (n-- > 0) w.update(1 / 60); }, item: w.entities.find((e) => e.isProp), carry: p.loadout.carry };
  t.inWall = () => { const q = t.item.pos.clone(), b = t.item.body; return !w.col.canStand(q, b.radius * 0.85, b.height * 0.9, { ignore: new Set([p, t.item]), skin: 0.03, stepClear: 0.1 }); };
  try { t.tick(20); await run(t); } finally { w.dispose(); }
}
const WALL = part('block', [0, 0, 4.5], [6, 4, 1]); // its near face is at z 3.5
for (const [id, k] of [['wooden_crate', 1], ['base_barrel', 1], ['base_bomb', 1], ['base_beach_ball', 1], ['wooden_crate', 1.6]]) {
  await play([part(id, [0, 0, 1.3], [k, k, k]), WALL], ({ p, i, tick, item, carry, inWall }) => {
    const n = `${id} x${k}`; p.yaw = 0; ok(`${n}: picked up`, carry.pickUp(item)); tick(20);
    const q = item.pos.clone().sub(p.pos); ok(`${n}: in front of him, off the floor`, q.z > 0.5 && q.y > 0.05 && carry.up === 0, q.toArray().map((x) => x.toFixed(2)).join());
    let bad = 0, step = 0, last = null, high = 0; const rel = new THREE.Vector3();
    const watch = (keys, N) => { for (const c of keys) i.simulateKey(c, true); for (let f = 0; f < N; f++) { tick(); if (inWall()) bad++; high = Math.max(high, carry.up); rel.copy(item.object3D.position).sub(p.model.root.position); if (last && last.distanceTo(rel) > step) step = last.distanceTo(rel); last = (last || new THREE.Vector3()).copy(rel); } for (const c of keys) i.simulateKey(c, false); };
    watch(['KeyW'], 70); ok(`${n}: running at a wall he stops with it in front of him`, high === 0 && bad === 0 && item.pos.z - p.pos.z > 0.5 && item.pos.z + item.body.radius > 3.25, `${bad} frames inside the wall, its front ${(3.5 - item.pos.z - item.body.radius).toFixed(2)} m from it`);
    const smooth = step, x0 = p.pos.x; watch(['KeyW', 'KeyA'], 40); ok(`${n}: slides along the wall`, Math.abs(p.pos.x - x0) > 0.8 && bad === 0, `${Math.abs(p.pos.x - x0).toFixed(2)} m, ${bad} frames inside`);
    const a0 = p.yaw; watch(['KeyS'], 6); watch(['KeyW'], 30); ok(`${n}: turning beside the wall`, bad <= 2 && Number.isFinite(a0), `${bad} frames inside`);
    ok(`${n}: moves smoothly in his arms`, smooth < 0.45, smooth.toFixed(2) + ' m in a frame');
    carry.throw(0.5); const at = item.pos.clone(); let through = 0; for (let f = 0; f < 60; f++) { tick(); if (item._goneT > 0) break; if (item.pos.z > 3.6) through++; }
    ok(`${n}: thrown at the wall it bounces off, not through`, through === 0, at.toArray().map((x) => x.toFixed(2)).join());
  });
}
await play([part('wooden_crate', [0, 0, 1.3]), WALL, part('block', [0, 1.8, 1], [6, 1, 3.4])], ({ p, i, tick, item, carry }) => {
  p.yaw = 0; carry.pickUp(item); i.simulateKey('KeyW', true); tick(70); i.simulateKey('KeyW', false); ok('under a low roof it stays at his chest', carry.up < 0.2, carry.up.toFixed(2));
  carry.throw(0); let far = 0; for (let f = 0; f < 60; f++) { tick(); far = Math.max(far, item.pos.z); } ok('and still cannot be thrown through the wall', far < 3.5 && Number.isFinite(far), far.toFixed(2));
});
await play([part('wooden_crate', [0, 0, 1.3]), WALL], ({ p, i, tick, item, carry, inWall }) => {
  p.yaw = 0; carry.pickUp(item); i.simulateKey('KeyW', true); tick(70); i.simulateKey('KeyW', false); carry.drop(); tick(60); ok('put down against a wall: not in the wall', !inWall() && item.pos.z < 3.2 && item.pos.distanceTo(p.pos) < 1.3, item.pos.toArray().map((x) => x.toFixed(2)).join());
});
// steps and slopes: he carries it up them, still in front
for (const [n, parts] of [['steps', [1, 2, 3, 4, 5, 6].map((k) => part('block', [0, 0, 2.5 + k], [4, 0.35 * k, 1]))], ['a gap as wide as he is', [part('block', [-2.65, 0, 8], [2, 4, 4]), part('block', [2.65, 0, 8], [2, 4, 4])]]]) await play([part('wooden_crate', [0, 0, 1.3]), ...parts], ({ p, i, tick, item, carry }) => {
  p.yaw = 0; carry.pickUp(item); i.simulateKey('KeyW', true); let least = 9; for (let f = 0; f < 90; f++) { tick(); least = Math.min(least, item.pos.z - p.pos.z); } i.simulateKey('KeyW', false); ok(`carries a crate through ${n}, in front all the way`, p.pos.z > 6 && least > 0.4, `got to ${p.pos.z.toFixed(1)}, height ${p.pos.y.toFixed(1)}, ahead by ${least.toFixed(2)}`);
});
// the Stairs and the Ramp at their normal size, and deeper ones: up them at a run and standing right at the foot, never through a step,
// his mittens under it, and back at his chest at the top. A wall at the head of the stairs still stops him.
const DECK = (z, h) => part('block', [0, 0, z], [4, h, 4]), hand = new THREE.Vector3();
for (const [n, parts, top] of [['the Stairs', [part('stairs', [0, 0, 5]), DECK(10, 2)], 2], ['Stairs twice as deep', [part('stairs', [0, 0, 6], [1, 1, 2]), DECK(12, 2)], 2], ['the Ramp', [part('ramp', [0, 0, 5]), DECK(10, 1)], 1]]) {
  for (const id of ['wooden_crate', 'base_barrel', 'base_bomb', 'base_beach_ball']) for (const from of [0, 3.4]) await play([part(id, [0, 0, from + 1.3]), ...(from ? parts.map((q) => ({ ...q, pos: [q.pos[0], q.pos[1], q.pos[2] + 1.3] })) : parts)], ({ p, i, tick, item, carry }) => {
    if (from) p.pos.z = from; p.yaw = 0; const got = carry.pickUp(item); tick(20); i.simulateKey('KeyW', true); let least = 9, off = 0, high = 0;
    for (let f = 0; f < 75; f++) { tick(); least = Math.min(least, item.pos.z - p.pos.z); high = Math.max(high, carry.up); p.model.root.updateMatrixWorld(true); for (const j of [0, 1]) { const h = p.model.lad.hands[j]; if (h.on) off = Math.max(off, hand.set(0, -0.124, 0).applyMatrix4(p.model.mittens[j].matrixWorld).distanceTo(_at.copy(h.pos).applyMatrix4(p.model.bodyG.matrixWorld))); } }
    i.simulateKey('KeyW', false); const y = p.pos.y; tick(60);
    ok(`${id} up ${n}${from ? ' from its foot' : ''}`, got && y > top - 0.05 && least > 0.4 && off < 0.36 && carry.up === 0, `height ${y.toFixed(2)}, ahead by ${least.toFixed(2)}, lifted ${high.toFixed(1)}, hands within ${off.toFixed(2)} m`);
  });
}
for (const S of [0.6, 1.5]) for (const id of ['wooden_crate', 'base_barrel', 'base_bomb']) await play([part(id, [0, 0, 1.3]), part('stairs', [0, 0, 5]), DECK(10, 2)], ({ p, i, tick, item, carry }) => { // a small and a big Lad
  const tune = p._computeTuning; p._computeTuning = function (...a) { const r = tune.apply(this, a); this._t.scale = S; return r; }; tick(5); p.yaw = 0; carry.pickUp(item); tick(20); i.simulateKey('KeyW', true); tick(95); i.simulateKey('KeyW', false); ok(`${id} up the Stairs at ${S} times his size`, p.scale === S && p.pos.y > 1.95, `height ${p.pos.y.toFixed(2)}`);
});
for (const id of ['wooden_crate', 'base_barrel', 'base_bomb']) await play([part(id, [0, 0, 1.3]), part('stairs', [0, 0, 5]), DECK(10, 2), part('block', [0, 2, 9], [4, 4, 1])], ({ p, i, tick, item, carry, inWall }) => {
  p.yaw = 0; carry.pickUp(item); tick(20); i.simulateKey('KeyW', true); let bad = 0; for (let f = 0; f < 110; f++) { tick(); if (item.pos.z + item.body.radius * 0.8 > 8) bad++; } i.simulateKey('KeyW', false); ok(`${id}: a wall at the head of the stairs stops him`, bad === 0 && p.pos.y > 1.9 && p.pos.z > 6, `at ${p.pos.z.toFixed(2)}, height ${p.pos.y.toFixed(2)}, ${bad} frames inside`);
});
for (const id of ['wooden_crate', 'base_barrel', 'base_bomb', 'base_beach_ball', 'base_ball']) {
  for (const run of [false, true]) await play([part(id, [0, 0, 1.3])], ({ p, i, tick, item, carry }) => {
    p.yaw = 0; carry.pickUp(item); if (run) i.simulateKey('KeyW', true); tick(30); const v = item.rec.throwSpeed; carry.throw(0); const v0 = item.body.vel.clone(); tick(8); const v1 = item.body.vel;
    ok(`${id} thrown ${run ? 'running' : 'standing'}: his own body does not knock it off course`, Math.abs(v1.x) < 0.3 && v1.z > v0.z * 0.8 && v1.z < v0.z * 1.15 + 0.1, `${v0.z.toFixed(1)} then ${v1.z.toFixed(1)} of ${v}`); i.simulateKey('KeyW', false);
  });
}
// how far a plain throw lands: levels were built when it left from over his head
for (const id of ['wooden_crate', 'base_barrel', 'base_bomb']) await play([part(id, [0, 0, 1.3])], ({ p, tick, item, carry }) => {
  p.yaw = 0; carry.pickUp(item); tick(30); const g = (item.gravity ?? 30) * item.gravityScale, sp = item.rec.throwSpeed * 0.8 / Math.sqrt(Math.max(1, item.mass * 0.7)), a = 25 * Math.PI / 180, want = Math.cos(a) * sp * (Math.sin(a) * sp + Math.sqrt((Math.sin(a) * sp) ** 2 + 2 * g * 1.72)) / g;
  carry.throw(0); let land = 0; for (let f = 0; f < 120 && !land; f++) { tick(); if (item.body.grounded || item.pos.y < p.pos.y + 0.05) land = item.pos.z - p.pos.z; } ok(`${id}: a plain throw lands as far as it always did`, Math.abs(land - want) < 0.5, `${land.toFixed(2)} m, was ${want.toFixed(2)}`);
});
for (const id of ['cannon', 'sneak_hiding_barrel']) await play([part('wooden_crate', [0, 0, 1.3]), part(id, [6, 0, 0])], ({ w, p, tick, item, carry }) => {
  const v = w.entities.find((e) => e.part?.type === id), draw = () => { p.model.update(1 / 60, p); carry.present(1 / 60); }; carry.pickUp(item); tick(5); draw(); const before = item.object3D.visible; p.pos.copy(v.pos); p.mount(v); tick(3); draw(); const inside = item.object3D.visible;
  p.dismount(); tick(2); draw(); ok(`${id}: what he holds goes out of sight with him, and comes back`, before && !inside && item.object3D.visible, [before, inside, item.object3D.visible].join()); });
for (const [say, want] of [['overhead', 'front'], ['front', 'front'], ['hand', 'hand'], [undefined, 'front']]) await play([part('wooden_crate', [0, 0, 1.3], [1, 1, 1], say ? { carry: say } : {})], ({ tick, item, carry }) => { carry.pickUp(item); tick(5); ok(`a level that says ${say || 'nothing'} carries it ${want}`, carry.mode === want, carry.mode); });
await play([part('wooden_crate', [0, 0, 1.3], [1, 1, 1], { carry: 'none' })], ({ item, carry }) => ok('none still cannot be carried', !carry.pickUp(item)));
await play([part('wooden_crate', [0, 0, 1.3]), part('enemy_walker', [0, 0, 5])], ({ p, w, tick, item, carry }) => {
  const e = w.entities.find((x) => x.isEnemy || x.part?.type === 'enemy_walker'); p.yaw = 0; carry.pickUp(item); tick(20); let hit = 0; const was = e.onHit; e.onHit = function (h, c) { hit++; return was?.call(this, h, c); }; carry.throw(0.3); for (let f = 0; f < 90; f++) tick(); ok('a crate thrown at an enemy hits it', hit > 0, hit + ' hits');
});
// hanging from a ride he keeps one mitten on it and the other on the thing; with empty arms both are on the ride
const RIDES = Object.keys(RIDE_GRIPS), mount = (w, p, id) => { const m = w.entities.find((e) => e.part?.type === id); p.pos.copy(m.pos); p.grounded = false; return p.mount(m) !== false && p.mounted === m ? m : null; };
const SIZED = [1, 0.5, 2, 3], sizable = (id) => registry.allDefs().find((d) => d.id === id)?.scaleMode === 'uniform';
for (const ride of RIDES) for (const k of SIZED) for (const id of k === 1 ? [null, 'wooden_crate', 'base_barrel', 'base_bomb', 'base_beach_ball'] : sizable(ride) ? [null, 'wooden_crate'] : []) await play([part(ride, [6, 5, 0], [k, k, k]), ...(id ? [part(id, [0, 0, 1.3])] : [])], ({ w, p, i, tick, item, carry }) => {
  p.yaw = 0; const got = !id || carry.pickUp(item); tick(20); const m = mount(w, p, ride); tick(25); i.simulateKey('KeyD', true); const want = id ? ['ride', 'carry'] : ['ride', 'ride']; let off = 0, n = 0, wrong = 0, cut = 0;
  for (let f = 0; f < 20 && p.mounted; f++) {
    tick(); n++; p.model.root.updateMatrixWorld(true);
    for (const j of [0, 1]) { const h = p.model.lad.hands[j]; if (!h.on || h.set !== want[j]) { wrong++; continue; } if (h.space === 'world') off = Math.max(off, hand.set(0, h.aim ? -0.124 : 0, 0).applyMatrix4(p.model.mittens[j].matrixWorld).distanceTo(h.last)); }
    if (id) cut = Math.max(cut, carry.up);
  }
  i.simulateKey('KeyD', false); ok(`${ride}${k === 1 ? '' : ' x' + k}, ${id ? 'one hand on it and one on ' + id : 'both hands on it'}`, got && !!m && n > 5 && !wrong && off < 0.05 && cut === 0 && (!id || carry.item === item), `${n} frames, ${off.toFixed(3)} m off its hold`);
});
{ // a ride he hangs from that is not in the list would leave his hands in the air
  const hung = []; const ids = registry.allDefs().filter((d) => d.create && /vehicle|mount|contraption|craft|climb/i.test(`${d.category} ${d.tags || ''}`)).map((d) => d.id);
  await play(ids.map((id, k) => part(id, [40 + (k % 20) * 30, 5, 40 + Math.floor(k / 20) * 30])), ({ w }) => { for (const e of w.entities) if (e.mountable && hangsFrom(e)) hung.push(e.part?.type); });
  const missing = [...new Set(hung)].filter((id) => !RIDE_GRIPS[id]); ok('every ride he hangs from says where his hands go (src/play/player/ridegrips.js)', hung.length >= 4 && !missing.length, missing.join() || `${new Set(hung).size} rides among ${ids.length} pieces`);
}
for (const id of ['wooden_crate', 'base_barrel', 'base_beach_ball']) await play([part(id, [0, 0, 1.3]), part('fun_arcade_brick_bopper', [6, 0, 0])], ({ w, p, tick, item, carry }) => {
  p.yaw = 0; carry.pickUp(item); tick(20); const m = mount(w, p, 'fun_arcade_brick_bopper'); tick(60); item.object3D.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(item.object3D);
  ok(`${id} at an arcade cabinet is beside it, not in it`, !!m && carry.item === item && box.min.z > m.pos.z + 0.55, `${(box.min.z - m.pos.z - 0.55).toFixed(2)} m in front of it`);
});
console.log(`carry ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

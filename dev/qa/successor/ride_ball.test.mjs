// The Rollabout (src/parts/ride_ball.js): getting in and out, rolling exactly as far as it turns, steering by the camera, downhill, walls, water, hits.
//   node dev/qa/successor/ride_ball.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const P = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, props, scale, yaw, rot: 0 });
const R = 1.35, floor = P('g', 'terrain_block', [0, -1, 0], {}, [16, 1, 16]);
async function play(parts, { at = [2, 0.05, 0], props = {}, ball = [0, 0.05, 0], start = [6, 0.05, 6] } = {}) {
  const w = await makeWorld({ name: 'ball', version: 1, settings: { killY: -40 }, parts: [P('s', 'start', start), P('b', 'ride_ball', ball, props), ...parts] }, { noBatch: true }), i = stubInput(); setInput(w, i);
  const p = w.player, e = w.entities.find((x) => x.part?.id === 'b'), t = { w, i, p, e };
  t.step = (n = 1, f) => { for (let k = 0; k < n; k++) { if (w.camera) w.camera.yaw = 0; w.update(1 / 60); f?.(k); } };
  t.press = (b) => { i[b].pressed = i[b].held = true; t.step(); i[b].pressed = i[b].held = false; };
  t.in = () => { p.teleport({ x: ball[0] + at[0], y: ball[1] + at[1], z: ball[2] + at[2] }); t.step(12); t.press('action'); return p.mounted === e; };
  t.step(20); return t;
}
for (const [name, at] of [['right', [2, 0, 0]], ['left', [-2, 0, 0]], ['front', [0, 0, 2]], ['back', [0, 0, -2]], ['corner', [1.5, 0, 1.4]]]) {
  const t = await play([floor], { at }); const on = t.in(); let far = 0, through = 0, was = t.p.pos.clone();
  t.step(26, () => { far = Math.max(far, t.p.pos.distanceTo(was)); was.copy(t.p.pos); const l = t.p.pos.clone().sub(t.e.pos), a = t.e.axle, side = Math.abs(l.x * Math.cos(a) - l.z * Math.sin(a)), along = Math.abs(l.x * Math.sin(a) + l.z * Math.cos(a)); if (Math.hypot(side, along) < R && along > 0.75) through++; });
  ok(on && t.p.pos.distanceTo(t.e.pos) < 0.2 && far < 0.4 && !through, `gets in from the ${name}, through the door`, `biggest step ${far.toFixed(2)}, ${through} frames through the glass`);
  t.step(20); t.press('action'); const c = t.e.pos.clone(); t.step(80); const d = Math.hypot(t.p.pos.x - c.x, t.p.pos.z - c.z); ok(!t.p.mounted && d > R && d < 5 && t.p.grounded, `hops out clear of it (${name})`, `${d.toFixed(2)} m away`); t.w.dispose?.();
}
{ const t = await play([floor]); t.in(); t.step(40);
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { t.i.move.x = x; t.i.move.z = z; t.step(70); const v = t.e.body.vel, s = Math.hypot(v.x, v.z); ok((v.x * -x + v.z * z) / s > 0.97 && s > 7, `rolls the way the stick points (${x}, ${z})`, `${s.toFixed(1)} m/s`); }
  t.i.move.x = 0; t.i.move.z = 1; t.step(90); const a = t.e.turned, p0 = t.e.pos.clone(); t.step(30); const d = t.e.pos.distanceTo(p0), turned = Math.abs(t.e.turned - a) * R; ok(Math.abs(d - turned) < 0.03 * d, 'it turns exactly as far as it goes', `${d.toFixed(2)} m, ${turned.toFixed(2)} m of tread`);
  t.i.move.z = 0; t.step(30); const s1 = t.e.spd; t.step(200); ok(s1 > 5 && t.e.spd < 0.1, 'let go, it rolls on and comes to rest', `${s1.toFixed(1)} m/s after half a second`);
  t.press('jump'); let hi = 0, y = t.e.pos.y; t.step(60, () => { hi = Math.max(hi, t.e.pos.y - y); }); ok(Math.abs(hi - 1.8) < 0.25, 'jumps as high as the setting says', hi.toFixed(2)); t.w.dispose?.(); }
{ const t = await play([floor, P('w', 'terrain_block', [0, 0, 14], {}, [8, 4, 1])]); t.in(); t.step(30); t.i.move.z = 1; let back = 0; t.step(150, () => { back = Math.min(back, t.e.body.vel.z); }); ok(back < -2 && t.p.mounted, 'a wall sends it back', back.toFixed(1)); t.w.dispose?.(); }
for (const [name, props, rolls] of [['speeds up downhill', {}, true], ['unless that is off', { downhill: false }, false]]) {
  const t = await play([P('g', 'terrain_block', [0, -1, -30], {}, [16, 1, 16]), P('h', 'shape_slope45', [0, 0, 0], {}, [6, 1.6, 6])], { props, ball: [0, 3.2, 0] }); t.in(); t.step(170); ok((t.e.pos.distanceTo(new THREE.Vector3(0, t.e.pos.y, 0)) > 3) === rolls, name, `moved to ${t.e.pos.toArray().map((v) => v.toFixed(1))}`); t.w.dispose?.(); }
{ const t = await play([P('g', 'terrain_block', [0, -9, 0], {}, [24, 1, 24]), P('q', 'water', [0, -8, 0], {}, [6, 1.5, 6]), P('d', 'terrain_block', [0, -1, -20], {}, [2, 1, 2])], { ball: [0, 0, 0] }); const q = t.w.ctx.world.waterAt?.({ x: 0, y: -7, z: 0 }); t.step(150);
  const c = t.w.ctx.world.waterAt?.(t.e.pos.clone().setY(t.e.pos.y + 0.2)); ok(c && c.surfaceY - t.e.pos.y > 0.2 && c.surfaceY - t.e.pos.y < 1, 'it floats', c ? `${(c.surfaceY - t.e.pos.y).toFixed(2)} m deep` : `no water: ${JSON.stringify(q?.surfaceY)}, at ${t.e.pos.y.toFixed(1)}`); t.w.dispose?.(); }
for (const protects of [true, false]) { const t = await play([floor], { props: { protects } }); t.in(); t.step(40); const h = t.w.game.hearts; t.p.iframes = 0; t.p.hurt(1, { from: t.e.pos.clone().add(new THREE.Vector3(2, 0, 0)) }); t.step(5); ok((t.w.game.hearts === h) === protects, protects ? 'a hit knocks the ball and costs no hearts' : 'without protection it hurts', `${h} to ${t.w.game.hearts}`); t.w.dispose?.(); }
{ const t = await play([floor, P('e', 'enemy_walker', [0, 0.05, 9])]); const e = t.w.entities.find((x) => x.part?.id === 'e'); t.in(); t.step(30); t.i.move.z = 1; t.step(120); ok(e.dead || e.dying || e.alive === false, 'it bowls a Wobbler over'); t.w.dispose?.(); }
{ const t = await play([floor, P('c', 'wooden_crate', [4, 0.05, -4])]); const c = t.w.entities.find((x) => x.part?.id === 'c'); t.p.loadout.carry.pickUp(c); const held = t.p.loadout.carry.item === c; t.in(); t.step(60); // a load stays inside the glass
  const l = t.p.pos.clone().sub(t.e.pos), back = -(l.x * Math.sin(t.e.yaw) + l.z * Math.cos(t.e.yaw)); ok(held && Math.abs(back - 0.3) < 0.03, 'carrying something, he runs further back so that it stays inside', back.toFixed(2)); t.w.dispose?.(); }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);

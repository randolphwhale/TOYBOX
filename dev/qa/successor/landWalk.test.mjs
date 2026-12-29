// Lad at the foot of steep land and at the top of a ramp.
//  - Run at a hill he cannot climb, head-on or past it, he stays at its foot or keeps to the line where it gets too steep: he never runs, slides off
//    and runs again, over and over.
//  - Where a ramp meets a block he stands on the ramp, not in the air beside the block's edge, and he goes up and down it without a stumble.
//   node dev/qa/successor/landWalk.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const part = (id, type, pos, size, props = {}, yaw = 0) => ({ id, type, pos, props, scale: size.map((v, i) => v / registry.getDef(type).size[i]), yaw, rot: 0 });
const make = async (parts) => { const w = await makeWorld({ name: 'land', version: 1, settings: { killY: -400 }, parts: [{ id: 'start', type: 'start', pos: [0, 0.05, -40], props: {}, scale: [1, 1, 1], yaw: 0, rot: 0 }, { ...part('floor', 'terrain_block', [0, -1, 0], [1, 1, 1]), scale: [14, 1, 14] }, ...parts] }, { noBatch: true });
  const p = w.player, go = { x: 0, z: 0, mag: 0 }; setInput(w, stubInput()); p.invincible = true; p._wish = () => ({ ...go }); return { w, p, go }; };
const put = (p, x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); p.airBase.set(0, 0, 0); p.setState('idle'); p.grounded = p.body.grounded = false; };
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(ok ? 'ok' : 'FAIL', t); };

for (const [name, type, size, props] of [['dome 50', 'land_hill', [12, 5, 12], { dome: 50 }], ['long dome 30', 'land_hill', [16, 7, 9], { dome: 30 }], ['tall hill', 'land_hill', [12, 8, 12], {}], ['dome 100', 'land_hill', [12, 6, 12], { dome: 100 }], ['tall ring', 'land_ring', [16, 5, 16], { band: 6, round: 80 }], ['steep slope', 'land_slope', [8, 8, 5], {}]]) {
  const { w, p, go } = await make([part('t', type, [0, 0, 0], size, props)]); let most = 0, where = '';
  for (let a = 0; a < 6; a++) for (const off of [0, 0.8, 1.2, -1]) {
    const q = a * 1.047 + 0.3; put(p, Math.cos(q) * (size[0] / 2 + 1.5), 0.02, Math.sin(q) * (size[2] / 2 + 1.5)); let n = 0, was = '';
    for (let i = 0; i < 150; i++) { const b = Math.atan2(-p.pos.z, -p.pos.x) + off; go.x = Math.cos(b); go.z = Math.sin(b); go.mag = 1; w.update(1 / 60); if (i > 20 && p.state !== was && p.state === 'slopeslide') n++; was = p.state; }
    if (n > most) { most = n; where = `from ${Math.round(q * 57.3)} degrees, ${off} aside`; } }
  say(most <= 2, `${name}: starts to slide ${most} times at most in 2.5 s ${where}`); w.dispose();
}
// The block may be cut by a Pipe (a trench, a tunnel), be round or drawn, and he may come at any speed, at a slant: he gets up every time.
for (const [name, land, cut] of [['block', ['terrain_block', {}], 0], ['block with a trench', ['terrain_block', {}], 1], ['drawn land', ['land_drawn', { poly: [[-7.5, -6], [7.5, -6], [7.5, 6], [-7.5, 6]], cornerR: 0 }], 0], ['drawn land with a trench', ['land_drawn', { poly: [[-7.5, -6], [7.5, -6], [7.5, 6], [-7.5, 6]], cornerR: 0 }], 1]]) for (const [rise, run, curve] of [[5, 5, 0], [2, 6, 0], [3, 8, 100]]) for (const yaw of [0, 30]) {
  const c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180), at = (x, z, y = 0) => [x * c + z * s, y, -x * s + z * c], b = part('b', land[0], at(0, -6), [15, rise, 12], land[1], yaw); if (land[0] === 'land_drawn') b.scale = [1, rise / 2, 1];
  const { w, p, go } = await make([b, part('s', 'land_slope', at(-5, run / 2 - 0.1), [4, rise, run], { curve }, yaw), ...(cut ? [part('t', 'land_pipe', at(0, -6, rise - 1.5), [5, 4, 13], { opening: 100, openTo: 'up', thickness: 1, corners: 20 }, yaw + 25)] : [])]); let stuck = 0, runs = 0;
  for (const mag of [1, 0.5, 0.25]) for (const x of [-6.6, -5, -3.5]) for (const t of [-0.4, 0, 0.4]) { const z0 = 1.5, x0 = x + Math.tan(t) * z0; if (Math.abs(x0 + 5) > 1.9) continue; const o = at(x0, z0), d = at(-Math.sin(t), -Math.cos(t)); put(p, o[0], rise * (1 - (z0 + 0.1) / run) + 0.6, o[2]); go.mag = 0; for (let i = 0; i < 12; i++) w.update(1 / 60); Object.assign(go, { x: d[0], z: d[2], mag }); runs++; let up = false;
    for (let i = 0; i < 90 / mag && !up; i++) { w.update(1 / 60); up = p.pos.x * s + p.pos.z * c < -0.5; } if (!up) stuck++; }
  say(!stuck, `ramp ${rise} up in ${run}${curve ? ', curved' : ''}, to ${name}, turned ${yaw}: he stops short of the top ${stuck} times in ${runs}`); w.dispose();
}
for (const [deg, rise, run, gap] of [[45, 5, 5, 0.1], [45, 5, 5, 0], [22, 2, 5, 0.1], [48, 5, 4.4, 0.1], [30, 3, 5.2, 0.05]]) {
  const { w, p, go } = await make([part('b', 'terrain_block', [0, 0, -6], [15, rise, 12]), part('s', 'land_slope', [-2, 0, run / 2 - gap], [4, rise, run])]);
  const over = () => p.pos.y - (p.pos.z < 0 ? rise : rise - (p.pos.z + gap) * rise / run); let high = 0;
  for (let z = 1.4; z > -0.6; z -= 0.05) { put(p, -2, rise - Math.max(0, z + gap) * rise / run + 0.05, z); go.mag = 0; for (let i = 0; i < 30; i++) w.update(1 / 60); high = Math.max(high, Math.abs(over())); }
  put(p, -2, 0.02, run + 2); let air = 0, jerk = 0; for (const s of [-1, 1]) { go.x = 0; go.z = s; go.mag = 0.5; for (let i = 0; i < 240; i++) { const y = p.pos.y; w.update(1 / 60); if (i > 10 && !p.grounded) air++; jerk = Math.max(jerk, Math.abs(p.pos.y - y)); if (s < 0 ? p.pos.z < -3 : p.pos.z > run + 1) break; } if (s < 0 && p.pos.y < rise - 0.01) say(false, `ramp of ${deg} degrees: does not get up`); }
  say(high < 0.03 && !air && jerk < 0.26, `ramp of ${deg} degrees, ${gap} m into the block: at most ${(high * 100).toFixed(1)} cm off it, ${air} ticks in the air, biggest rise in a tick ${jerk.toFixed(2)}`); w.dispose();
}
console.log(bad ? `FAIL ${bad}` : 'ok all'); process.exit(bad ? 1 : 0);

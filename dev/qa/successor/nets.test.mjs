// A climbing net is solid: nobody falls, jumps or runs through it, whether or not he is climbing it. Lad still turns round to its
// other side while he holds it, and climbs over its top. (w: "they should be truly impermeable (although still let you switch sides
// while climbing)".) Every piece with a net to climb is held to it, new ones included. Real World, real keys.
import * as THREE from 'three';
import { engine, makeWorld } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, props = {}, yaw = 0) => ({ id: type + pos.join(), type, pos, scale: [1, 1, 1], props, rot: 0, yaw });
const level = (parts, settings = {}) => ({ version: 1, name: 'nets', settings: { killY: -40, ...settings }, parts: [part('start', [0, 0, 8]), part('block', [0, -1, 0]), ...parts].map((p) => (p.type === 'block' ? { ...p, scale: [40, 1, 40] } : p)) });

// ---- every piece: something solid stands in the plane of each net, unless the piece is named here with its reason
const OPEN = { climb_vines: 'foliage', fern_vine_net: 'foliage', meadow_vine_curtain: 'foliage', tide_sailing_ship: 'the ratlines over its deck' };
const kindOf = (c) => c.climb || c.flags?.climb, open = [], nets = [];
for (const d of registry.allDefs()) {
  let cols; try { cols = typeof d.colliders === 'function' ? d.colliders({ id: 'x', type: d.id, pos: [0, 0, 0], scale: [1, 1, 1], yaw: 0, props: Object.fromEntries(Object.entries(d.props || {}).map(([k, p]) => [k, p?.default])) }) : d.colliders; } catch (e) { continue; }
  if (!Array.isArray(cols)) continue;
  for (const n of cols.filter((c) => kindOf(c) === 'net' && c.half)) {
    nets.push(d.id); if (n.flags?.solid !== false && !n.flags?.sensor) continue;
    const at = n.offset || [0, 0, 0], back = cols.some((c) => { if (c === n || c.flags?.solid === false || c.flags?.sensor || c.flags?.oneWay || !c.half) return false; const o = c.offset || [0, 0, 0]; return Math.abs(o[0] - at[0]) + n.half[0] <= c.half[0] + 0.15 && Math.abs(o[2] - at[2]) <= n.half[1] + c.half[1] && o[1] <= at[1] + 0.3 && o[1] + c.h >= at[1] + n.h - 0.15; });
    if (!back) open.push(d.id);
  }
}
const wrong = [...new Set(open)].filter((id) => !OPEN[id]);
ok('every net to climb is solid', nets.includes('climb_net') && !wrong.length, wrong.length ? `add netWeave() to ${wrong.join(', ')}` : `${new Set(nets).size} pieces`);
ok('no exception is out of date', Object.keys(OPEN).every((id) => open.includes(id)), Object.keys(OPEN).filter((id) => !open.includes(id)).join(', '));

// ---- play
async function stage(net, settings, extra = []) {
  const w = await makeWorld(level([net, ...extra], settings)), p = w.player, i = w.input;
  const S = { w, p, i, tick(n, each) { for (let f = 0; f < n; f++) { w.update(1 / 60); if (each?.(f) === false) break; } }, down(...k) { for (const c of k) i.simulateKey(c, true); }, up(...k) { for (const c of k) i.simulateKey(c, false); }, tap(k) { S.down(k); S.tick(3); S.up(k); },
    put(x, y, z, vx = 0, vy = 0, vz = 0, state = 'fall') { p.pos.set(x, y, z); p.vel.set(vx, vy, vz); p._apiMoved = true; p.setState(state); p.grounded = p.body.grounded = false; p.body.groundCollider = null; } };
  S.tick(20); return S;
}
const NET = (H = 6, more = {}, yaw = 0, z = 0) => part('climb_net', [0, 0, z], { width: 4, height: H, ...more }, yaw);
const NOCLIMB = { moves: { climb: false } };
const through = (S, n, each) => { const from = Math.sign(S.p.pos.z); let worst = Infinity; S.tick(n, (f) => { if (Math.abs(S.p.pos.x) < 2 && S.p.pos.y < 6) worst = Math.min(worst, S.p.pos.z * from); return each?.(f); }); return worst; };

{ // w's own way: up a very tall net, jump off, steer back into it on the way down
  const S = await stage(NET(24)); const { p } = S; S.put(0, 0, -1.2, 0, 0, 0, 'idle'); S.down('KeyW'); S.tick(60 * 9, () => p.pos.y < 21);
  ok('he climbs a very tall net', p.climb?.kind === 'net' && p.pos.y > 20, `${p.state} at ${p.pos.y.toFixed(1)} m`);
  S.up('KeyW'); S.tick(4); const side = Math.sign(p.pos.z); S.down('Space'); S.tick(4); S.up('Space'); S.tick(8); S.down('KeyW'); let worst = 9; S.tick(200, () => { worst = Math.min(worst, p.pos.z * side); }); S.up('KeyW');
  ok('jumping off and steering back never takes him through', worst > 0.2, worst.toFixed(2)); S.w.dispose();
}
for (const [name, yaw] of [['', 0], [' (turned 35 degrees)', 35]]) for (const climb of [true, false]) { // too fast to catch, and with climbing switched off
  const S = await stage(NET(6, {}, yaw), climb ? {} : NOCLIMB), a = (yaw * Math.PI) / 180; let bad = '';
  for (const side of [1, -1]) for (const [vy, v] of [[-2, 6], [-12, 9], [-30, 9], [-45, 14], [4, 9]]) {
    const d = (x, z) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)], P = d(0.3, side * 1.1), V = d(0, -side * v); S.put(P[0], 4.5, P[1], V[0], vy, V[1]); let worst = 9;
    S.tick(40, () => { if (S.p.climb) return false; S.p.vel.x = V[0]; S.p.vel.z = V[1]; worst = Math.min(worst, (S.p.pos.x * Math.sin(a) + S.p.pos.z * Math.cos(a)) * side); }); if (worst < 0.2) bad += ` ${side}:${vy},${v}:${worst.toFixed(2)}`; if (S.p.climb) S.p._leaveClimb();
  }
  ok(`falling and flying into it${climb ? '' : ', climbing switched off'}${name}`, !bad, bad); S.w.dispose();
}
{ // on foot, climbing switched off: a wall
  const S = await stage(NET(6), NOCLIMB); S.put(0, 0, -2, 0, 0, 0, 'idle'); S.down('KeyW'); const worst = through(S, 90); S.up('KeyW');
  ok('running into it with climbing switched off stops him', worst > 0.2, worst.toFixed(2)); S.w.dispose();
}
for (const what of ['turn', 'turn and drop', 'turn and jump', 'hurt while turning']) { // switching sides
  const S = await stage(NET(8)), { p } = S; S.put(0, 0, -1.2, 0, 0, 0, 'idle'); S.down('KeyW'); S.tick(80); S.up('KeyW'); S.tick(5); const from = p.climb?.side, z0 = p.pos.z;
  p.climb.turnQueued = true; S.tick(what === 'turn' ? 40 : 9);
  if (what === 'turn') { ok('he still turns round to the other side', p.climb?.side === -from && p.pos.z * z0 < 0, `${z0.toFixed(2)} to ${p.pos.z.toFixed(2)}`); S.down('KeyW'); const y = p.pos.y; S.tick(20); S.up('KeyW'); ok('and climbs on there', p.pos.y > y + 0.3); } else {
    if (what === 'turn and drop') p.climb && (S.i.simulateKey('KeyE', true), S.tick(2), S.i.simulateKey('KeyE', false)); if (what === 'turn and jump') S.tap('Space'); if (what.startsWith('hurt')) { p._leaveClimb(); p.setState('fall'); }
    let jump = 0, last = p.pos.clone(); S.tick(30, () => { jump = Math.max(jump, Math.hypot(p.pos.x - last.x, p.pos.z - last.z)); last.copy(p.pos); });
    ok(`${what}: he ends clear of the ropes, with no lurch`, Math.abs(p.pos.z) > 0.3 && jump < 0.5, `${p.state}, ${p.pos.z.toFixed(2)}, ${jump.toFixed(2)} m in a frame`);
  } S.w.dispose();
}
{ // landing on the bar
  const S = await stage(NET(4), {}), { p } = S; S.put(0, 7, 0); S.tick(90); ok('he can stand on its top bar', p.grounded && Math.abs(p.pos.y - 4.2) < 0.1, `${p.state} at ${p.pos.y.toFixed(2)}`); S.w.dispose();
}
{ // a net that moves carries him and never leaves him on the other side
  const S = await stage({ ...NET(6), props: { width: 4, height: 6, $motion: { kind: 'line', to: [0, 0, 5], speed: 3 } } }), { p } = S; const e = S.w.entities.find((x) => x.part?.type === 'climb_net'); p.pos.set(0, 0, 2.5); p._apiMoved = true; let worst = 9;
  S.tick(100, () => { worst = Math.min(worst, p.pos.z - e.object3D.getWorldPosition(new THREE.Vector3()).z); }); ok('a moving net pushes him', worst > 0.15, worst.toFixed(2)); S.w.dispose();
}
console.log(`nets ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

// Swimming up is as gradual as swimming down, and a swimmer who keeps still bobs where he is instead of floating up.
// Only after falling in does he float back up by himself. (w, 26 Dec 2026)
// Headless, with the real World and PlayerController. Run: node dev/qa/successor/swim.test.mjs
import * as THREE from 'three';
const { registry } = await import('../../../src/registry.js');
const { kit } = await import('../../../src/gfx/meshkit.js');
const { World } = await import('../../../src/play/World.js');
let pass = 0, fail = 0; const f2 = (v) => (+v).toFixed(2);
const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${m}${x ? `  (${x})` : ''}`); };
const quiet = (fn) => { const { error, warn, log } = console; console.error = console.warn = console.log = () => {}; try { return fn(); } finally { Object.assign(console, { error, warn, log }); } };
let id = 0; const P = (type, pos, scale = [1, 1, 1]) => ({ id: 'p' + id++, type, pos, rot: 0, yaw: 0, scale, props: {} });
const KEYS = ['jump', 'crouch', 'action', 'respawn', 'attack', 'spin', 'run', 'aim', 'cast', 'swap', 'drop', 'whistle', 'tiptoe'];

function swimmer(type, y) { // a 20 m deep pool with its surface at 0, or a big ball of water around 0
  const parts = [P('start', [0, 12, 40]), P('block', [0, 10, 40], [4, 1, 4]), type === 'pool' ? P('water', [0, -20, 0], [12, 20, 12]) : P('water_blob', [0, -8, 0], [6, 6, 6])];
  const w = quiet(() => new World({ version: 1, name: 'swim', settings: { killY: -60 }, parts }, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } }));
  const i = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, spellSel: -1, spellCycle: 0, poll() {}, dispose() {}, clearEdges() { for (const k of KEYS) i[k].pressed = i[k].released = false; } };
  for (const k of KEYS) i[k] = { pressed: false, held: false, released: false };
  w.input = i; w.ctx.input = i;
  const p = w.player, ys = [], key = (k, down) => { if (down === i[k].held) return; i[k].held = down; i[k][down ? 'pressed' : 'released'] = true; };
  const run = (n, fn, dt = 1 / 60) => { ys.length = 0; for (let f = 0; f < n; f++) { fn?.(f); w.camera.yaw = 0; quiet(() => w.update(dt)); ys.push(p.pos.y); } return ys; };
  run(10); p.teleport(new THREE.Vector3(0, y, 0)); p.vel.set(0, 0, 0); run(60);
  return { w, p, i, key, run };
}
const spread = (a) => Math.max(...a) - Math.min(...a);

for (const [type, y] of [['pool', -10], ['blob', -0.5]]) {
  const s = swimmer(type, y); ok(s.p.state === 'swim' && s.p.swimSub === (type === 'pool' ? 'under' : 'blob'), `${type}: he is swimming`, `${s.p.state} ${s.p.swimSub}`);
  const y0 = s.p.pos.y, ys = [...s.run(600)], drift = Math.abs(ys.slice(-120).reduce((a, b) => a + b) / 120 - y0);
  ok(drift < 0.15 && spread(ys) > 0.06 && spread(ys) < 0.3, `${type}: still for 10 s, he bobs in place`, `drift ${f2(drift)} m, bob ${f2(spread(ys))} m`);
  for (const frames of [2, 30, 60]) { // a tap, half a second, a second, then the glide to a stop; the bob that follows swings 0.12 m by itself
    const go = (k) => { const q = swimmer(type, y), a = q.p.pos.y; q.p.vel.set(0, 0, 0); q.p._swimIdleT = 0; /* from rest, not from mid-bob */ const path = [...q.run(frames + 60, (f) => q.key(k, f < frames))]; return path.map((v) => Math.abs(v - a)); };
    const up = go('jump'), down = go('crouch'), worst = Math.max(...up.map((v, n) => Math.abs(v - down[n])));
    ok(worst < 0.13 && up[frames - 1] > 0.001, `${type}: ${frames} frames of jump rise like ${frames} frames of crouch sink`, `up ${f2(up.at(-1))} m, down ${f2(down.at(-1))} m, furthest apart ${f2(worst)} m`);
  }
}
{ const s = swimmer('pool', -8), seen = new Set(); let top = -99; s.run(300, (f) => { s.key('jump', f < 260); seen.add(s.p.state); top = Math.max(top, s.p.pos.y); });
  ok(seen.size === 1 && s.p.swimSub === 'surface' && top < -0.75, 'holding jump brings him to the surface without popping out', `states ${[...seen]}, highest feet ${f2(top)}`);
  s.run(2, () => s.key('jump', false)); s.run(20, () => s.key('jump', true)); ok(s.p.state === 'jump' && s.p.vel.y > 0, 'and a new press hops out', s.p.state); }
for (const [how, act] of [['a fall', () => {}], ['a ground pound', (s, f) => s.key('crouch', f > 20 && f < 30)], ['a fall, swimming along', (s, f) => { s.i.move.z = f > 60 && f < 120 ? 1 : 0; }]]) {
  const s = swimmer('pool', 8); let low = 0; s.p.teleport(new THREE.Vector3(0, 8, 0)); s.p.vel.set(0, 0, 0); s.run(600, (f) => { act(s, f); low = Math.min(low, s.p.pos.y); });
  ok(low < -1.6 && s.p.state === 'swim' && s.p.swimSub === 'surface', `after ${how} he floats back up`, `lowest ${f2(low)}, end ${f2(s.p.pos.y)} ${s.p.swimSub}`); }
{ const s = swimmer('pool', 8); s.p.teleport(new THREE.Vector3(0, 8, 0)); s.p.vel.set(0, 0, 0); s.run(200, (f) => s.key('crouch', f > 80 && f < 140)); s.run(60); const y = s.p.pos.y; s.run(300);
  ok(y < -4 && Math.abs(s.p.pos.y - y) < 0.2, 'once he dives after the fall, he keeps his depth', `${f2(y)} then ${f2(s.p.pos.y)}`); }
for (const y of [-1.2, -1.3]) { const s = swimmer('pool', y); ok(s.p.swimSub === 'surface', `resting with his head at the surface (${-y} m deep) counts as surfaced`, s.p.swimSub); s.run(8, () => s.key('jump', true)); ok(s.p.state === 'jump', 'so jump hops out', s.p.state); }
{ const s = swimmer('pool', -10); s.run(240, (f) => { s.key('jump', f % 15 < 3); }); const taps = s.p.pos.y + 10; const h = swimmer('pool', -10); h.run(240, () => h.key('jump', true)); const y = h.p.pos.y + 10;
  ok(taps < y, 'tapping is never faster than holding', `tapping ${f2(taps)} m, holding ${f2(y)} m`); }
console.log(`\n[swim] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

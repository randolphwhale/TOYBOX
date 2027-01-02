// Steady swimming never takes Lad out into the air; a new press or a dash does. The same in every shape of water, whichever way is up. (w, 1 Jan 2027)
// Headless, with the real World and PlayerController. Run: node dev/qa/successor/swimEdges.test.mjs [only]
import * as THREE from 'three';
const { registry } = await import('../../../src/registry.js');
const { kit } = await import('../../../src/gfx/meshkit.js');
const { World } = await import('../../../src/play/World.js');
const only = process.argv[2];
let pass = 0, fail = 0; const f2 = (v) => (+v).toFixed(2), V = (x, y, z) => new THREE.Vector3(x, y, z);
const ok = (c, m, x = '') => { if (c) pass++; else fail++; if (!c || process.env.ALL) console.log(`  ${c ? 'PASS' : 'FAIL'} ${m}${x !== '' ? `  (${x})` : ''}`); };
const quiet = (fn) => { const { error, warn, log } = console; console.error = console.warn = console.log = () => {}; try { return fn(); } finally { Object.assign(console, { error, warn, log }); } };
const KEYS = ['jump', 'crouch', 'action', 'respawn', 'attack', 'spin', 'run', 'aim', 'cast', 'swap', 'drop', 'whistle', 'tiptoe'];
let id = 0; const P = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: 'p' + id++, type, pos, rot: 0, yaw: 0, scale, props });

// a swimmer in a level of his own. `chest` is where his chest starts, in the world
function swim(parts, chest, opt = {}) {
  const w = quiet(() => new World({ version: 1, name: 'swim', settings: { killY: -900 }, parts: [P('start', [0, 40, 60]), P('block', [0, 38, 60], [4, 1, 4]), ...parts] }, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } }));
  const i = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, spellSel: -1, spellCycle: 0, poll() {}, dispose() {}, clearEdges() { for (const k of KEYS) i[k].pressed = i[k].released = false; } };
  for (const k of KEYS) i[k] = { pressed: false, held: false, released: false };
  w.input = i; w.ctx.input = i;
  const p = w.player, s = { w, p, i, yaw: 0, moves: [], sounds: [] };
  const mv = p._move_; p._move_ = function (n, a) { s.moves.push(n); return mv.call(this, n, a); };
  const au = p._audio; p._audio = function (n, o) { s.sounds.push(n); return au.call(this, n, o); };
  s.up = () => V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new THREE.Quaternion());
  s.chest = () => p.pos.clone().addScaledVector(s.up(), 0.9);
  s.vel = () => p.vel.clone(); // between frames it is in the world
  s.key = (k, down) => { if (down === i[k].held) return; i[k].held = down; i[k][down ? 'pressed' : 'released'] = true; };
  s.run = (n, fn, dt = 1 / 60) => { for (let f = 0; f < n; f++) { if (fn?.(f) === false) return f; w.camera.yaw = s.yaw; quiet(() => w.update(dt)); } return n; };
  s.rest = () => { for (const k of KEYS) s.key(k, false); i.move.x = i.move.z = 0; };
  s.put = (c) => { p.teleport(c.clone().addScaledVector(s.up(), -0.9)); p.vel.set(0, 0, 0); };
  s.run(10); for (let k = 0; k < 4; k++) { s.put(chest); s.run(2); } s.put(chest); s.run(opt.settle ?? 40); return s;
}
// ---- every shape of water. inside: chest points to start from; `size` of the thing
const at = (x, y, z) => V(x, y, z);
const SHAPES = {
  ball: { parts: () => [P('water_blob', [0, 0, 0], [1.25, 1.25, 1.25])], c: at(0, 2.5, 0), r: 2.5 },
  'small ball': { parts: () => [P('water_blob', [0, 0, 0], [.5, .5, .5])], c: at(0, 1, 0), r: 1 },
  'large ball': { parts: () => [P('water_blob', [0, 0, 0], [4, 4, 4])], c: at(0, 8, 0), r: 8 },
  'flattened ball': { parts: () => [P('water_blob', [0, 0, 0], [2.5, .75, 1.5])], c: at(0, 1.5, 0), r: 1.5 },
  'pool in the air': { parts: () => [P('water', [0, 0, 0], [2, 4, 2])], c: at(0, 2, 0), r: 2 },
  'two blocks touching': { parts: () => [P('water', [-2, 0, 0], [2, 4, 2]), P('water', [2, 0, 0], [2, 4, 2])], c: at(0, 2, 0), r: 1.9 },
  tube: { parts: () => [P('water_tube', [0, 4, 0])], tube: true },
  'moving ball': { parts: () => [P('water_blob', [0, 0, 0], [1.25, 1.25, 1.25])], c: at(0, 2.5, 0), r: 2.5, move: (t) => V(Math.sin(t * 1.5) * 3, Math.sin(t * 2) * 1.5, 0) },
};
const body = (s) => s.w.ctx.water.bodies[0];
function make(name, off = V(0, 0, 0)) {
  const S = SHAPES[name]; let c = S.c;
  if (S.tube) { const q = swim(S.parts(), V(0, 4, 0), { settle: 1 }), cs = body(q).colliders, m = cs[cs.length >> 1]; c = V(m.cx, m.cy, m.cz); S.r = m.r; }
  const s = swim(S.parts(), c.clone().addScaledVector(off, S.r)); s.c = c; s.r = S.r;
  if (S.move) { const b = body(s), home = b.pos.clone(); let t = 0; const run = s.run; s.run = (n, fn) => run(n, (f) => { t += 1 / 60; b.setPose(home.clone().add(S.move(t))); return fn?.(f); }); s.run(60); }
  return s;
}
const swims = (s) => s.p.state === 'swim';
if (!only || only === 'hold') for (const name of Object.keys(SHAPES)) { // 1. holding anything for 10 s never takes him out
  for (const [what, set] of Object.entries({ nothing: () => {}, forward: (s) => { s.i.move.z = 1; }, 'left and back': (s) => { s.i.move.x = 0.7; s.i.move.z = -0.7; }, Space: (s) => s.key('jump', true), Shift: (s) => s.key('crouch', true), 'Space and forward': (s) => { s.key('jump', true); s.i.move.z = 1; }, 'Shift and right': (s) => { s.key('crouch', true); s.i.move.x = -1; } })) {
    for (const off of [V(0, 0, 0), V(0.5, 0.4, -0.3), V(-0.2, -0.6, 0.4)]) {
      const s = make(name, off); if (!swims(s)) { ok(false, `${name}: he starts in the water`, s.p.state); break; }
      let out = null, worst = 9; if (s.p.swimHop && /Space/.test(what)) continue; /* there a press is a hop */ if (s.p.swimEdge === 'under' && /Shift/.test(what)) continue; s.run(name.startsWith('moving') ? 600 : 300, (f) => { set(s); if (!swims(s)) { out = f; return false; } worst = Math.min(worst, s.p._edge?.d ?? 9); });
      ok(out === null && worst > -0.02, `${name}: holding ${what} keeps him in`, out === null ? `least depth ${f2(worst)}` : `out after ${f2(out / 60)} s, ${s.p.state}`);
    }
  }
}
if (!only || only === 'press') for (const name of Object.keys(SHAPES)) { // 2. a press of Space never sends him down
  let down = 0, hops = 0, n = 0;
  for (const off of [V(0, 0, 0), V(0, 0.85, 0), V(0, -0.85, 0), V(0.85, 0, 0), V(-0.6, -0.6, 0), V(0.6, 0.6, 0), V(0, 0.4, 0.8), V(0, -0.4, -0.8)]) for (const steer of [[0, 0], [1, 0], [0, -1]]) {
    const s = make(name, off); if (!swims(s)) continue; n++; const v0 = body(s).velW.y; s.i.move.x = steer[0]; s.i.move.z = steer[1];
    s.run(1, () => s.key('jump', true)); const y0 = s.p.pos.y; let low = 0; s.run(10, (f) => { if (f === 1) s.key('jump', false); low = Math.min(low, s.p.pos.y - y0); }); if (low < -0.12 - Math.abs(v0) * 0.3) { down++; }
    if (s.moves.includes('waterJump')) hops++;
  }
  ok(n > 10 && !down, `${name}: a press of Space never sends him down`, `${n} places, ${down} went down, ${hops} hops`);
}
if (!only || only === 'hop') { // 3. hops: the way he steers, at the speed of a jump
  for (const name of ['ball', 'large ball', 'pool in the air', 'moving ball']) for (const [where, off] of [['top', V(0, 0.95, 0)], ['side', V(0.95, 0.02, 0)]]) for (const steer of [[1, 0], [0.7, 0.7], null]) {
    const s = make(name, off); s.run(40, (f) => { if (where === 'top') { if (f > 2 && !s.p.swimHop) s.key('jump', true); } else s.i.move.x = -1; }); s.rest(); s.run(4); // camera at yaw 0: move.x = -1 is +x
    if (steer) { s.i.move.x = -steer[0]; s.i.move.z = steer[1]; }
    s.run(1); ok(s.p.swimHop, `${name}, ${where}: the hint says he can hop out`, s.p.swimEdge); const bv = body(s).velW.clone();
    s.run(2, () => s.key('jump', true)); const v = s.vel().sub(bv), h = Math.hypot(v.x, v.z);
    ok(s.p.state === 'jump' && v.y > 9 && v.y < 13 + Math.max(0, -bv.y), `${name}, ${where}: he hops out like a jump`, `${s.p.state}, ${f2(v.y)} m/s up`);
    if (steer) { const L = Math.hypot(...steer), k = (v.x * steer[0] + v.z * steer[1]) / L / h; ok(k > 0.95 && h > 4.5 && h < 9, `${name}, ${where}: he goes where he steers`, `${f2(h)} m/s, ${f2(k)} that way`); }
    else ok(h < 2.5, `${name}, ${where}: not steering, he goes straight up`, f2(h));
    const back = s.run(70, () => !swims(s)); if (!steer) ok(where === 'side' && name !== 'ball' && name !== 'large ball' || back < 70, `${name}, ${where}: and comes back into the water`);
  }
}
if (!only || only === 'under') { // 4. an underside: Shift stops there, a new press lets go
  for (const name of ['ball', 'pool in the air', 'tube']) { const s = make(name); s.run(240, () => s.key('crouch', true)); ok(swims(s) && s.p.swimEdge === 'under', `${name}: holding Shift he stops at the underside`, `${s.p.state} ${s.p.swimEdge}`);
    s.rest(); s.run(5); s.run(3, () => s.key('crouch', true)); ok(s.p.state === 'fall' && s.p.vel.y > -5, `${name}: a new press lets him drop, gently`, `${s.p.state} ${f2(s.p.vel.y)}`); s.rest(); s.run(60); ok(!swims(s), `${name}: and he is out`, s.p.state); }
}
if (!only || only === 'level') { // 5. only Space and Shift change his height; rising takes as long as sinking
  for (const name of ['ball', 'large ball', 'pool in the air']) { const s = make(name); const y0 = s.p.pos.y; let most = 0; s.run(400, (f) => { s.yaw = f / 30; s.w.camera.pitch = Math.sin(f / 20); s.i.move.z = 1; most = Math.max(most, Math.abs(s.p.pos.y - y0)); }); ok(most < 0.3, `${name}: turning the camera while he swims forward never changes his height`, `${f2(most)} m`); }
  const time = (k) => { const s = make('large ball', V(0, k === 'jump' ? -0.3 : 0.3, 0)), y = s.p.pos.y; return s.run(300, () => { s.key(k, true); return Math.abs(s.p.pos.y - y) < 4; }); };
  const up = time('jump'), dn = time('crouch'); ok(Math.abs(up - dn) <= 3, 'rising 4 m takes as long as sinking 4 m', `${up} and ${dn} frames`);
  const s = make('large ball'); s.run(60, () => { s.i.move.z = 1; }); const a = s.chest(), v = s.vel().length(); s.rest(); s.run(60); ok(v > 5.8 && v < 6.3, 'he cruises at 6 m/s', f2(v)); ok(Math.abs(s.chest().distanceTo(a) - 0.5) < 0.2, 'and glides to a stop over half a metre', `${f2(s.chest().distanceTo(a))} m`);
}
if (!only || only === 'seam') { // 6. from one water into the next, without a stop, a splash or a jump
  const pairs = { 'block to block': [[P('water', [-4, 0, 0], [4, 4, 2]), P('water', [4, 0, 0], [4, 4, 2])], V(-4, 2, 0), 4], 'ball into ball': [[P('water_blob', [-2, 0, 0], [1.5, 1.5, 1.5]), P('water_blob', [2, 0, 0], [1.5, 1.5, 1.5])], V(-2.5, 3, 0), 2.5], 'block into ball': [[P('water', [-4, 0, 0], [4, 5, 3]), P('water_blob', [2, 0, 0], [1.5, 1.5, 1.5])], V(-4, 3, 0), 3] };
  for (const [name, [parts, c, to]] of Object.entries(pairs)) { const s = swim(parts, c); s.sounds.length = 0; s.moves.length = 0; let slow = 99, out = false; const n = s.run(300, (f) => { s.i.move.x = -1; if (f > 25) slow = Math.min(slow, s.vel().x); if (!swims(s)) out = true; return s.chest().x < to; });
    ok(n < 300 && !out && slow > 5.5 && !s.sounds.includes('splash') && !s.moves.length, `${name}: he swims straight through`, `${n} frames, slowest ${f2(slow)}, ${s.sounds} ${s.moves}`);
    s.run(200, () => { s.key('jump', true); }); ok(swims(s) && s.p.swimEdge === 'top', `${name}: and up to the top`, `${s.p.state} ${s.p.swimEdge}`); }
  { const s = swim(pairs['block to block'][0], V(0, 2, 0)); s.run(200, () => s.key('jump', true)); ok(swims(s) && s.p.swimHop, 'block to block: on the seam, his head comes out at the top', s.p.swimEdge); s.rest(); s.run(5); s.run(3, () => s.key('jump', true)); ok(s.p.state === 'jump', 'block to block: and he hops out there', s.p.state); }
}
if (!only || only === 'dash') { // 7. dashes: as fast as said, steerable, out through an edge, and from ball to ball
  const reach = (gap, dy = 0, name = 'ball') => { const s = swim([P('water_blob', [0, 0, 0], [1.25, 1.25, 1.25]), P('water_blob', [5 + gap, dy, 0], [1.25, 1.25, 1.25])], V(0, 2.5, 0)); s.i.move.x = -1; let seen = false; s.run(6); s.run(200, (f) => { s.key('spin', f === 0); if (!swims(s)) seen = true; return !(seen && swims(s)) && s.p.pos.y > -12; }); return swims(s) && seen && s.chest().x > 2.6; };
  let far = 0; for (let g = 1; g <= 12; g++) if (reach(g)) far = g; else break; ok(far >= 5, 'a level dash carries him from one ball to the next', `up to ${far} m apart`); console.log(`  a level dash crosses a gap of ${far} m between two 5 m balls at one height`);
  { const s = make('ball'); s.i.move.x = -1; let v = 0, out = null; s.run(40, (f) => { s.key('spin', f === 0); if (swims(s)) v = Math.max(v, s.vel().x); else if (!out) out = s.vel(); }); ok(v > 11.5, 'a dash peaks at 12 m/s', f2(v)); ok(out && out.x > 11 && out.y > 0 && out.y < 9, 'and leaves through the side as fast, a little upwards', out && `${f2(out.x)}, ${f2(out.y)}`); }
  for (const [k, sign] of [['jump', 1], ['crouch', -1]]) { const s = make('large ball'); let out = null; s.run(90, (f) => { s.key(k, true); s.key('spin', f === 2); if (!swims(s) && !out) out = s.vel(); return !out; }); s.key(k, false); const q = s.chest().y; ok(Math.sign(q - s.c.y) === sign, `a dash with ${k} held goes ${sign > 0 ? 'up' : 'down'}`, f2(q - s.c.y)); }
  { const s = swim([P('water', [0, -20, 0], [30, 20, 30])], V(0, -10, -20)); s.i.move.z = 1; s.run(20); s.run(36, (f) => s.key('spin', f === 0)); const v = s.vel().length(); ok(v > 7 && v < 8, 'it settles into a glide of 7.5 m/s', f2(v)); }
  { const s = swim([P('water', [0, -20, 0], [20, 20, 20])], V(0, -3, 0)); s.key('jump', true); let top = -9, mv; s.run(120, (f) => { s.key('spin', f === 1); top = Math.max(top, s.p.pos.y); }); ok(top > 1.8 && s.moves.includes('breach'), 'in a pool he leaps out like a dolphin', `${f2(top)} m`); }
  { const s = swim([P('water', [0, -20, 0], [40, 20, 40])], V(0, -0.2, 0)); s.i.move.z = 1; let out = false, v = 0; s.run(60, (f) => { s.key('spin', f === 10); v = Math.max(v, s.vel().length()); out ||= !swims(s); }); ok(!out && v > 11.5, 'along the surface he skims and stays in', f2(v)); }
  { const s = make('large ball', V(0, 0.1, 0)); s.i.move.z = 1; s.run(4); s.run(20, (f) => { s.key('spin', f === 0); if (f > 1) { s.i.move.z = 0; s.i.move.x = -1; } }); const v = s.vel(); ok(v.x > 4, 'he can steer a dash', `${f2(v.x)}, ${f2(v.z)}`); }
}
if (!only || only === 'shore') { // 8. walking in and out is as it was
  const s = swim([P('block', [0, -4, 0], [6, 1, 6]), P('block', [0, -3, 10], [3, 2, 2]), P('water', [0, -3, 0], [3, 2.5, 3])], V(0, -1.5, 0)); ok(swims(s), 'he swims in the pool', s.p.state);
  s.run(200, (f) => { s.i.move.z = 1; s.key('jump', (f > 20 && f < 70) || (f > 80 && f < 90)); return !(s.p.grounded && s.p.pos.z > 6); }); ok(s.p.grounded && !swims(s) && s.p.pos.z > 5.5, 'he gets out onto the bank', `${s.p.state} ${f2(s.p.pos.z)}`);
  const q = swim([P('block', [0, -1, 0], [30, 1, 30]), P('water', [0, 0, 0], [1.5, 1.2, 1.5])], V(0, 1, 0)); q.run(70, () => { q.i.move.z = 1; }); ok(!swims(q) && q.p.grounded && q.chest().z > 4, 'out of a shallow block on the ground he walks', `${q.p.state} ${f2(q.chest().z)}`);
}
if (!only || only === 'gravity') { // 9. whichever way is up, "up" is his own
  const field = (d) => P('gravity_field', [0, -30, 0], [6, 8, 6], { direction: d }), planet = P('gravity_planetoid', [0, 0, 0], [0.4, 0.4, 0.4], { reach: 60 });
  const worlds = { down: [field('down')], up: [field('up')], left: [field('left')], front: [field('front')], 'a planet': [planet] };
  for (const [g, extra] of Object.entries(worlds)) for (const shape of g === 'a planet' ? ['ball', 'ocean'] : ['ball', 'block', 'tube']) {
    const parts = { ball: P('water_blob', [20, 0, 0], [1.5, 1.5, 1.5]), ocean: P('water_blob', [0, -6.8, 0], [5, 5, 5]), block: P('water', [20, 0, 0], [2, 6, 2]), tube: P('water_tube', [20, 0, 0]) };
    const home = { ball: V(20, 3, 0), ocean: V(6.5, 5, 0), block: V(20, 3, 0) }; if (shape === 'tube') { const q = swim([parts.tube], V(0, 9, 0), { settle: 1 }), cs = body(q).colliders, m = cs[cs.length >> 1]; home.tube = V(m.cx, m.cy, m.cz); }
    if (g === 'a planet') { home.ball = V(9, 3.5, 0); parts.ball = P('water_blob', [9.5, 0.2, 0], [1.5, 1.5, 1.5]); }
    const fresh = () => swim([...extra, parts[shape]], home[shape]), name = `gravity ${g}, ${shape}`;
    { const s = fresh(), want = { down: V(0, 1, 0), up: V(0, -1, 0) }[g]; ok(swims(s) && (!want || s.up().dot(want) > 0.99) && (g === 'down' || !!s.p.gravityFrame), `${name}: he swims, his own way up`, `${s.p.state}, up ${s.up().toArray().map(f2)}`); }
    for (const [what, set] of Object.entries({ nothing: () => {}, forward: (s) => { s.i.move.z = 1; }, right: (s) => { s.i.move.x = 1; }, Space: (s) => s.key('jump', true), Shift: (s) => s.key('crouch', true), 'Space and back': (s) => { s.key('jump', true); s.i.move.z = -1; } })) {
      const s = fresh(); if (what === 'Space' && s.p.swimHop) continue; let out = null; s.run(300, (f) => { set(s); if (!swims(s)) { out = f; return false; } }); ok(out === null, `${name}: holding ${what} keeps him in`, out === null ? '' : `out after ${f2(out / 60)} s, ${s.p.state}`);
      if (what === 'Space') { ok(s.p.swimEdge === 'top', `${name}: Space brings him to his own top`, s.p.swimEdge); s.rest(); s.run(5); const up = s.up(), c = s.chest(); s.run(3, () => s.key('jump', true)); ok(s.p.state === 'jump' && s.vel().dot(up) > 8, `${name}: and he hops away from it`, `${s.p.state} ${f2(s.vel().dot(up))}`); s.rest(); s.run(8); ok(s.chest().sub(c).dot(up) > 0.5, `${name}: up, not down`); s.run(120); ok(swims(s), `${name}: and comes back down into the water`, s.p.state); }
    }
    { const s = fresh(); s.key('jump', true); let v = 0; s.run(40, (f) => { s.key('spin', f === 1); v = Math.max(v, s.vel().dot(s.up())); }); ok(v > 11, `${name}: a dash up bursts out upwards`, f2(v)); }
  }
  // his gravity turns while he swims: no stop, no splash
  const s = swim([P('water_tube', [0, 200, 0]), P('gravity_field', [0, 0, 0], [1, 1, 1], { direction: 'up' }), P('water', [0, -2, 0], [14, 14, 14])], V(-11, 5, 0)); s.i.move.x = -1; s.sounds.length = 0; let turned = false, slow = 9, out = 0;
  s.run(200, (f) => { if (s.p.gravityFrame && s.up().y < -0.9) turned = true; if (!swims(s)) out++; if (f > 30) slow = Math.min(slow, s.vel().length()); return s.chest().x < 4; });
  ok(turned && out <= 1 && !s.sounds.includes('splash') && slow > 4, 'his gravity turns over under water and he swims on', `turned ${turned}, ${out} frames out, slowest ${f2(slow)}, ${s.sounds}`);
}
if (!only || only === 'flow') { // 10. water that runs
  const tube = (props) => { const q = swim([P('water_tube', [0, 4, 0], [1, 1, 1], props)], V(0, 4, 0), { settle: 1 }), cs = body(q).colliders, m = cs[cs.length >> 1]; return swim([P('water_tube', [0, 4, 0], [1, 1, 1], props)], V(m.cx, m.cy, m.cz), { settle: 1 }); };
  { const s = tube({ flowAlong: 6 }); const a = s.chest(); let v = null; const n = s.run(400, () => { if (!swims(s) && !v) v = s.vel(); return !v; }); ok(n < 400 && v.length() < 8 && a.distanceTo(s.chest()) > 4, 'a tube that flows carries him along and pours him out at its end, at its own speed', `${n} frames, ${v && f2(v.length())} m/s`); }
  { const s = tube({ flowAlong: 0 }); s.run(300, () => { s.i.move.z = 1; }); ok(swims(s), 'a still tube keeps him in at its open end', s.p.state); }
  for (const props of [{ flowUp: 3 }, { liquid: 'fizz' }]) { const s = swim([P('water', [0, 0, 0], [2, 5, 2], props)], V(0, 2, 0)); s.run(300, () => s.key('jump', true)); ok(swims(s) && s.p.swimEdge === 'top', `water that pushes up (${Object.keys(props)}) does not throw him out of the top`, `${s.p.state} ${s.p.swimEdge}`); }
  { const s = swim([P('water', [0, -10, 0], [10, 10, 10]), P('current', [0, -4, 0], [3, 1, 3], { speed: 4 })], V(0, -3, 0)); const a = s.chest(); s.run(60); ok(s.chest().distanceTo(a) > 1.5 && swims(s), 'a current carries him', f2(s.chest().distanceTo(a))); }
}
if (!only || only === 'rest') { // 11. air, gear, things he carries, a big and a small Lad, coming back
  for (const [name, parts, c] of [['pool', [P('water', [0, -12, 0], [6, 12, 6])], V(0, -6, 0)], ['ball', [P('water_blob', [0, 0, 0], [3, 3, 3])], V(0, 6, 0)]]) { const s = swim(parts, c); s.p.airMax = 30; s.p.airLeft = 30; s.run(120); const low = s.p.airLeft; s.run(200, () => s.key('jump', true)); ok(low < 28.5 && s.p.airLeft === 30, `${name}: the optional air runs down in the deep and comes back at the top`, `${f2(low)} then ${f2(s.p.airLeft)}`); }
  for (const k of [0.5, 2]) { const s = make('ball'); s.p.setScale(k); s.p._computeTuning = ((was) => function () { const t = was.call(this); t.scale = k; return t; })(s.p._computeTuning); s.run(30); let out = false; s.run(300, (f) => { s.key('jump', f < 150); s.i.move.z = f > 100 ? 1 : 0; out ||= !swims(s); }); ok(!out, `Lad ${k} times as big stays in the ball too`, `${s.p.state}, scale ${s.p.scale}`); }
  { const s = make('ball'); s.p.hurt?.(1, { from: V(5, 2.5, 0) }); s.run(40); ok(swims(s), 'a hit does not knock him out of his ball', s.p.state); }
  { const s = make('moving ball'); s.p.respawn(); s.run(30); ok(!swims(s) && s.p.grounded, 'he comes back on land, not in his old water', s.p.state); }
}
if (!only || only === 'free') { // 12. the move "Stop at the edge" off: he goes out where he is steered, and falls. Nothing else takes him out (w, 1 Jan 2027)
  const free = (name, off) => { const s = make(name, off); s.p.setMove('swimHold', false); return s; };
  for (const name of ['ball', 'large ball', 'flattened ball', 'pool in the air', 'two blocks touching', 'moving ball']) {
    for (const [what, set] of Object.entries({ nothing: () => {}, Space: (s) => s.key('jump', true) })) { const s = free(name, V(0.3, -0.2, 0)); s.run(300, () => { set(s); return swims(s); }); ok(swims(s), `${name}, switched off: ${what} keeps him in`, s.p.state); }
    { const s = free(name, V(0, 0, 0)); let v = null, y = 0; const bv = body(s).velW; s.run(300, () => { s.i.move.z = 1; if (!swims(s)) v = s.vel().sub(bv); return !v; }); ok(v && v.z > 4.5 && Math.abs(v.y) < 3, `${name}, switched off: swimming forward takes him out at his own speed`, v ? v.toArray().map(f2) : 'still in'); s.sounds.length = 0;
      y = s.p.pos.y; s.run(40, () => { s.i.move.z = 1; }); ok(!swims(s) && s.p.pos.y < y - 1, `${name}, switched off: and he falls`, `${s.p.state} ${f2(s.p.pos.y - y)}`); }
    { const s = free(name, V(0, 0, 0)); s.run(300, () => { s.key('crouch', true); return swims(s); }); ok(!swims(s) && s.vel().y < -2, `${name}, switched off: holding Shift he sinks out of the underside`, `${s.p.state} ${f2(s.vel().y)}`); }
  }
  { const s = swim([P('water', [0, -20, 0], [30, 20, 30])], V(0, -0.5, 0)); s.p.setMove('swimHold', false); let out = 0; s.run(240, (f) => { s.key('jump', f < 60); s.i.move.z = 1; if (!swims(s)) out++; }); ok(!out, 'switched off: the top of a pool holds him as before', `${out} frames out`); }
  { const s = make('ball'); ok(s.p.moveEnabled('swimHold'), 'it is on unless it is switched off'); s.run(200, () => { s.i.move.z = 1; }); ok(swims(s), 'switched on he stops'); s.p.setMove('swimHold', false); s.run(60, () => { s.i.move.z = 1; return swims(s); }); ok(!swims(s), 'switched off while he is held at the edge, he goes on out', s.p.state); }
  for (const d of ['up', 'left']) { const s = swim([P('gravity_field', [0, -30, 0], [6, 8, 6], { direction: d }), P('water_blob', [20, 0, 0], [1.5, 1.5, 1.5])], V(20, 3, 0)); s.p.setMove('swimHold', false); s.run(240, () => { s.i.move.z = 1; return swims(s); }); const v = s.vel(); ok(!swims(s) && Math.abs(v.dot(s.up())) < 3, `gravity ${d}, switched off: out at the side`, `${s.p.state}`); }
}
console.log(`\n[swimEdges] ${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

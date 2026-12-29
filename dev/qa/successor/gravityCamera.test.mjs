// The camera while gravity turns: flips, walls, planets, rooms, on foot, on a mount, in a kart and in first person. node gravityCamera.test.mjs [part of a name] [--list]
// Every case is played with held keys, and judged from the picture: how far the camera travels round Lad, how long the picture is
// tilted, whether something hides him, whether he stays in view, and whether the held key goes on leading the same way.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const V = THREE.Vector3, Q = THREE.Quaternion, D = 180 / Math.PI, only = process.argv.slice(2).find((a) => !a.startsWith('--')), list = process.argv.includes('--list');
let bad = 0;
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const slab = (id, [x, y, z], s) => part(id, 'ground_slab', [x, y, z], {}, [s[0] / 8, s[1], s[2] / 8]); // pos: middle of its underside
const GROUND = slab('g', [0, 0, 0], [60, 1, 60]), planet = (id, type, pos, scale) => part(id, type, pos, type === 'gravity_planet' ? {} : { planet: true }, scale);
const HANG = [GROUND, slab('c', [0, 11, 0], [12, 1, 12]), part('f', 'gravity_shape', [0, 1, 0], { shape: 'flat', toward: 'up' }, [1.5, 1.25, 1.5])]; // a platform overhead that pulls up
const W = 14, ROOM = [slab('a', [0, -1, 0], [W + 2, 1, W + 2]), slab('b', [0, W, 0], [W + 2, 1, W + 2]), slab('c', [-W / 2 - .5, 0, 0], [1, W, W + 2]), slab('d', [W / 2 + .5, 0, 0], [1, W, W + 2]), slab('e', [0, 0, -W / 2 - .5], [W, W, 1]), slab('h', [0, 0, W / 2 + .5], [W, W, 1]), part('r', 'gravity_shape', [0, 0, 0], { shape: 'block', outward: true }, [W / 8, W / 8, W / 8])];
const box = (dir) => part('b', 'gravity_field', [0, 1, 0], { direction: dir }, [1.5, 1.4, 1.4]);
const KEYS = { W: [0, 1], S: [0, -1], D: [1, 0], A: [-1, 0], WD: [.7, .7], O: [0, 0] };

async function play(parts, o) {
  const w = await makeWorld({ name: 'g', version: 1, settings: { killY: -400 }, parts: [part('start', 'start', o.from), ...parts], ...(o.view ? { ext: { view: { preset: o.view } } } : {}) }, { noBatch: true });
  const p = w.player, I = stubInput(), rig = w.camera.rig, c = w.camera.camera, look = o.look || 0; p.invincible = true; setInput(w, I); I.lookMouse = { dx: 0, dy: 0 };
  const upOf = () => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q()), tick = () => { w.update(1 / 60); I.clearEdges(); };
  for (let i = 0; i < 40; i++) tick();
  if (o.mount) { const k = w.entities.find((e) => e.part?.id === o.mount); k.yaw = look; if (k.kb) { k.kb.yaw = k.kb.camYaw = look; k.kb.fwd.set(Math.sin(look), 0, Math.cos(look)); } p.mount(k); }
  if (w.ctx.firstPerson?.active) w.ctx.firstPerson.yaw = look;
  rig.yaw = rig.inputYaw = p.yaw = look; if (o.pitch != null) rig.pitch = o.pitch; for (let i = 0; i < 40; i++) tick();
  const r = { gravity: 0, turn: 0, sweep: 0, tilted: 0, hidden: 0, close: 99, off: 0, jump: 0, lead: 0 }, leads = []; let a = null, tilt = 0;
  for (let i = 0; i < (o.secs || 3) * 60; i++) {
    const k = KEYS[typeof o.keys === 'function' ? o.keys(i) : o.keys]; I.move.x = k[0]; I.move.z = k[1]; I.jump.pressed = !!o.jumps?.includes(i); I.jump.held = !!o.jumps?.some((j) => i >= j && i < j + 18); I.lookMouse.dx = o.mouse?.(i) || 0; tick();
    const up = upOf(), m = p.pos.clone().addScaledVector(up, .8), arm = c.position.clone().sub(m), dist = arm.length(), dir = arm.clone().normalize(), s = m.clone().project(c), hit = w.col.raycast(m, dir, dist), q = c.quaternion.clone();
    const f = new V(0, 0, -1).applyQuaternion(q), want = up.clone().addScaledVector(f, -up.dot(f)).normalize(); tilt = want.angleTo(new V(0, 1, 0).applyQuaternion(q)) * D > 5 ? tilt + 1 / 60 : 0; r.tilted = Math.max(r.tilted, tilt);
    const y = rig.inputYaw - Math.atan2(k[0], k[1]), lead = new V(Math.sin(y), 0, Math.cos(y)).applyQuaternion(p.gravityFrame?.q || new Q()); leads.push(lead); r.lead = Math.max(r.lead, leads[Math.max(0, i - 6)].angleTo(lead) * D);
    if (hit && hit.dist < dist - .05) r.hidden += 1 / 60; r.close = Math.min(r.close, dist); r.off = Math.max(r.off, Math.abs(s.x), Math.abs(s.y));
    if (a) { r.gravity += a.up.angleTo(up) * D; r.turn += 2 * Math.acos(Math.min(1, Math.abs(a.q.dot(q)))) * D; r.sweep += a.dir.angleTo(dir) * D; r.jump = Math.max(r.jump, a.arm.distanceTo(arm)); }
    a = { up, q, dir, arm };
  }
  r.end = upOf(); w.dispose?.(); return r;
}

const CASES = {}, put = (name, parts, o, most) => { CASES[name] = [parts, o, most]; }, turned = (deg) => deg * Math.PI / 180;
// A half turn there and another back. Whatever the compass direction, and wherever the camera is
const FLIP = { sweep: 240, lead: 12, tilted: 1.4, hidden: .5, close: 6, off: .3, jump: .6 };
for (const deg of [0, 90, 217, 270]) for (const [n, by, keys] of [['ahead', 0, 'W'], ['toward the camera', 180, 'S'], ['to the right', 90, 'D'], ['to the left', -90, 'A'], ['askew', 45, 'WD']])
  put(`flip, running ${n}, ${deg} degrees`, HANG, { from: [-9 * Math.sin(turned(deg)), 1, -9 * Math.cos(turned(deg))], look: turned(deg + by), keys, jumps: [40] }, FLIP);
const X = { from: [9, 1, 0], look: -Math.PI / 2, keys: 'W', jumps: [40] };
put('flip, the camera is being turned', HANG, { ...X, mouse: (i) => (i > 30 && i < 90 ? -6 : 0) }, FLIP);
put('flip, standing still', HANG, { ...X, from: [7.5, 1, 0], keys: (i) => (i < 14 ? 'W' : 'O') }, { ...FLIP, sweep: 100 });
put('flip, camera low', HANG, { ...X, pitch: .05 }, FLIP); put('flip, camera high', HANG, { ...X, pitch: 1.1 }, { ...FLIP, sweep: 300, jump: .8 });
put('flip, in a kart', [...HANG, part('k', 'kart_racer', [13, 1, 0])], { ...X, from: [13, 1, 2.5], jumps: [], mount: 'k' }, { ...FLIP, close: 5.2 }); // the new driving's own view stands 5.3 off a kart at rest, before anything turns
put('flip, on a mount', [...HANG, part('k', 'travel_trotter', [12, 1, 0])], { ...X, from: [12, 1, 2.5], jumps: [], mount: 'k' }, { ...FLIP, tilted: 2.2, jump: 1.3 });
put('flip, in first person', HANG, { ...X, view: 'first' }, { turn: 380, lead: 12 });
put('old gravity box, up', [GROUND, slab('c', [0, 13.5, 0], [16, 1, 16]), box('up')], { from: [0, 1, -14], keys: 'W' }, FLIP);
// Corners and horizons: the view goes along with him
put('old gravity box, a wall ahead', [GROUND, slab('c', [0, 1, 9], [16, 14, 1]), box('front')], { from: [0, 1, -14], keys: 'W' }, { tilted: .6, hidden: .4, close: 5, jump: 1, off: .3 });
put('old gravity box, a wall at his side', [GROUND, slab('c', [9, 1, 0], [1, 14, 16]), box('right')], { from: [0, 1, -14], keys: 'W' }, { tilted: .9, hidden: .2, close: 6, jump: .5, off: .3, lead: 12 });
for (const keys of ['W', 'S', 'D']) put(`round a block planet, ${keys}`, [planet('p', 'ground_slab', [0, 0, 0], [2, 16, 2])], { from: [0, 16.1, 0], keys, secs: 8 }, { hidden: .1, close: 8, jump: .5, off: .1, lead: 20 });
put('round a ball planet', [planet('p', 'gravity_planet', [0, 0, 0])], { from: [0, 11, 0], keys: 'W', secs: 8 }, { tilted: .3, hidden: .1, close: 8, jump: .4, off: .1, lead: 12 });
// Onto planets, and from one to the next
put('jump up to a planet overhead', [GROUND, planet('p', 'land_acorn', [0, 8, 4], [3, 3, 3])], { from: [0, 1, -6], keys: 'W', jumps: [60], secs: 4 }, { tilted: 1.5, hidden: .5, close: 6, jump: .6, off: .2, lead: 60 });
put('jump up to a planet, toward the camera', [GROUND, planet('p', 'land_acorn', [0, 8, 4], [3, 3, 3])], { from: [0, 1, -6], look: Math.PI, keys: 'S', jumps: [60], secs: 4 }, { tilted: 1.5, hidden: .5, close: 6, jump: .6, off: .2, lead: 60 });
put('jump onto a planet beside him', [GROUND, planet('p', 'gravity_planet', [0, 4, 8])], { from: [0, 1, -8], keys: 'W', jumps: [45, 75], secs: 4 }, { tilted: 1.5, hidden: .8, close: 4, jump: .8, off: .2, lead: 60 });
put('from planet to planet', [planet('p', 'gravity_planet', [0, 0, 0]), planet('q', 'gravity_planet', [0, 0, 19])], { from: [0, 11, 0], keys: 'W', jumps: [50, 85], secs: 6 }, { tilted: .3, hidden: .1, close: 8, jump: .6, off: .1, lead: 60 });
for (const keys of ['W', 'S', 'D']) put(`a room whose walls all pull, ${keys}`, ROOM, { from: [0, 0, 0], keys, jumps: [60, 110, 160, 220, 280, 340], secs: 8 }, { tilted: 1.1, hidden: 1.6, close: .9, jump: .9, off: .15 });
// Bent land: up a wall, round a tunnel, through a loop from level ground to level ground, and round the edge of an arch
const BENT = { hidden: .5, close: 4, jump: 1, off: .3, lead: 38 }; // (a rim is round by a metre or so, and he is over it in a third of a second)
for (const keys of ['W', 'S', 'D']) {
  const most = { ...BENT, tilted: keys === 'D' ? 1.5 : .3 }; // running along a wall that curves away beside him, the picture rolls all the while
  put(`through a tunnel and round it, ${keys}`, [planet('p', 'land_tunnel', [0, 0, 0], [1.4, 1.4, 1.6])], { from: [0, 2.9, 0], look: Math.PI / 2, keys, secs: 8 }, most);
  put(`up the walls of a half-pipe, ${keys}`, [planet('p', 'land_half_pipe', [0, 0, 0], [1.4, 1.4, 1.6])], { from: [0, 3.2, 0], look: Math.PI / 2, keys, secs: 8 }, most);
  put(`over and under an arch, ${keys}`, [planet('p', 'land_arch', [0, 0, 0], [1.6, 1.6, 1.6])], { from: [0, 16.2, 0], look: Math.PI / 2, keys, secs: 8 }, most);
}
for (const [n, look, keys] of [['ahead', Math.PI / 2, 'W'], ['toward the camera', -Math.PI / 2, 'S']])
  put(`through a loop, running ${n}`, [slab('a', [-26, 0, -4.6], [30, 1.66, 10]), slab('b', [36, 0, 4.6], [50, 1.66, 10]), planet('p', 'land_loop', [0, 0, 0], [1, 1, 1])], { from: [-18, 1.8, -3.65], look, keys, secs: 9 }, { ...BENT, tilted: .3, lead: 12 });

for (const [name, [parts, o, most]] of Object.entries(CASES)) {
  if (only && !only.split(',').some((o) => name.includes(o))) continue;
  const r = await play(parts, o), over = Object.entries(most).filter(([k, v]) => (k === 'close' ? r[k] < v : r[k] > v)).map(([k, v]) => `${k} ${r[k].toFixed(2)}, limit ${v}`), idle = r.gravity < 80;
  if (over.length || idle) bad++;
  console.log(over.length || idle ? '  FAIL' : '  ok  ', name, over.length ? `(${over.join('; ')})` : idle ? '(gravity never turned)' : '', list ? Object.entries(r).filter(([k]) => k !== 'end').map(([k, v]) => k + ' ' + v.toFixed(2)).join(' ') : '');
}
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);

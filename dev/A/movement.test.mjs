// W7-QA movement feel harness (headless, real World + PlayerController + registry parts). Run: node dev/A/movement.test.mjs
// Each scenario builds a tiny level, drives the hero with a scripted input timeline at 60 fps and checks feel metrics
// (speed loss on seams, grounded flicker, ramp-top launches, idle slope drift, buffer / coyote windows, platform landings,
// wall / corner jitter, camera clipping). Prints PASS/FAIL lines and exits 1 on any failure. `--v` prints per-scenario detail.
import * as THREE from 'three';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const VERBOSE = process.argv.includes('--v');
let DT = 1 / 60; let JIT = 0; let _seed = 12345; const rnd = () => ((_seed = (_seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
let fails = 0, passes = 0;
const ok = (c, name, info = '') => { if (c) passes++; else fails++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const f2 = (v) => (+v).toFixed(2);

let pid = 0;
const P = (type, pos, o = {}) => ({ id: 'p' + pid++, type, pos, rot: 0, yaw: o.yaw ?? 0, scale: o.scale ?? [1, 1, 1], props: o.props ?? {} });
const btn = () => ({ pressed: false, held: false, released: false });
function mkInput() {
  const i = { move: { x: 0, z: 0 }, moveTap: { x: 0, z: 0 }, jump: btn(), crouch: btn(), action: btn(), respawn: btn(), attack: btn(), aim: btn(), cast: btn(), swap: btn(), drop: btn(), whistle: btn(), tiptoe: btn(), spellSel: -1, spellCycle: 0, look: { dx: 0, dy: 0 }, zoom: 0, usingGamepad: false, usingTouch: false };
  i.poll = () => {}; i.dispose = () => {};
  i.clearEdges = () => { for (const k of ['jump', 'crouch', 'action', 'respawn', 'attack', 'aim', 'cast', 'swap', 'drop', 'whistle', 'tiptoe']) { i[k].pressed = false; i[k].released = false; } i.moveTap.x = 0; i.moveTap.z = 0; };
  i.press = (k) => { i[k].pressed = true; i[k].held = true; };
  i.release = (k) => { i[k].held = false; i[k].released = true; };
  return i;
}
const quiet = (fn) => { const oe = console.error, ow = console.warn, ol = console.log; const errs = []; console.error = (...a) => errs.push(a.map(String).join(' ')); console.warn = () => {}; console.log = () => {}; try { return [fn(), errs]; } finally { console.error = oe; console.warn = ow; console.log = ol; } };
function world(parts, start = [0, 1, 0], yaw = 0) {
  const level = { version: 1, name: 'mv', settings: { killY: -30 }, parts: [P('start', start, { yaw }), ...parts] };
  const [w, errs] = quiet(() => new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } }));
  if (errs.length) console.log('    construct errors:', errs.slice(0, 3).join(' | ').slice(0, 300));
  const inp = mkInput(); w.input = inp; w.ctx.input = inp;
  const p = w.player; p.yaw = yaw;
  const camYaw = yaw;
  const run = (frames, fn) => { for (let f = 0; f < frames; f++) { fn?.(f, p, inp); w.camera.yaw = camYaw; const [, e] = quiet(() => w.update(DT * (1 + (JIT ? (rnd() - 0.5) * JIT : 0)))); if (e.length && !w._errShown) { w._errShown = true; console.log('    update error:', e[0].slice(0, 200)); } } };
  return { w, p, inp, run };
}
const settle = (s, n = 40) => s.run(n);

// ---------------------------------------------------------------- 1. seams between flush blocks
console.log('1. seams: run across flush, tiled and rotated blocks');
for (const [name, parts] of [
  ['2x1 blocks in a row', Array.from({ length: 12 }, (_, i) => P('block', [0, -1, i * 2]))],
  ['grass/sand/snow mix', Array.from({ length: 12 }, (_, i) => P(['grass_block', 'sand_block', 'snow_block'][i % 3], [0, -1, i * 2]))],
  ['1 mm height mismatch', Array.from({ length: 12 }, (_, i) => P('block', [0, -1 + (i % 2) * 0.001, i * 2]))],
  ['3 cm step-down/up seams', Array.from({ length: 12 }, (_, i) => P('block', [0, -1 + (i % 2) * 0.03, i * 2]))],
  ['rotated 45deg neighbours', Array.from({ length: 12 }, (_, i) => P('block', [0, -1, i * 2], { yaw: i % 2 ? Math.PI / 4 : 0, scale: [1.2, 1, 1.2] }))],
]) {
  const s = world(parts, [0, 0.05, 0]); settle(s, 20);
  let minSp = 99, flick = 0, wasG = true, maxDy = 0, lastY = s.p.pos.y, walls = 0;
  s.run(120, (f, p, i) => { i.move.z = 1; if (f > 40) { const sp = p.hSpeed; minSp = Math.min(minSp, sp); if (!p.grounded && wasG) flick++; maxDy = Math.max(maxDy, Math.abs(p.pos.y - lastY)); if (p.wallT === 0) walls++; } wasG = p.grounded; lastY = p.pos.y; });
  ok(minSp > 8 && flick === 0 && walls === 0, name, `min speed ${f2(minSp)}, air flickers ${flick}, wall hits ${walls}, max dy/frame ${f2(maxDy)}`);
}
// diagonal across a 4x4 tile grid (corner seams)
{ const parts = []; for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) parts.push(P('block', [x * 2, -1, z * 2]));
  const s = world(parts, [0.3, 0.05, 0.3], Math.PI / 4); settle(s, 20);
  let minSp = 99, walls = 0, flick = 0;
  s.run(80, (f, p, i) => { i.move.z = 1; if (f > 30) { minSp = Math.min(minSp, p.hSpeed); if (p.wallT === 0) walls++; if (!p.grounded) flick++; } });
  ok(minSp > 8 && walls === 0 && flick === 0, 'diagonal over tile corners', `min speed ${f2(minSp)}, walls ${walls}, air ${flick}`); }

// ---------------------------------------------------------------- 2. slopes and curved land
console.log('2. slopes / curved land');
for (const [name, type, scale] of [['ramp (26.6deg)', 'ramp', [1, 1, 2]], ['ramp gentle 4x', 'ramp', [1, 1, 1]], ['steep ramp (45deg)', 'ramp_steep', [1, 1, 1]]]) {
  // ramp rising toward +Z, flat block after the top
  const len = 2 * scale[2], h = (type === 'ramp_steep' ? 2 : 1) * scale[1];
  const parts = [P('block', [0, -1, 0], { scale: [3, 1, 6] }), P(type, [0, 0, 4 + len / 2], { scale: [2, scale[1], scale[2]] }), P('block', [0, h - 1, 4 + len + 4], { scale: [3, 1, 4] })];
  const s = world(parts, [0, 0.05, -2]); settle(s, 20);
  let maxVy = 0, airF = 0, maxAirH = 0, topY = h;
  s.run(150, (f, p, i) => { i.move.z = 1; if (p.pos.z > 4 + len - 0.6 && p.pos.z < 4 + len + 3) { maxVy = Math.max(maxVy, p.vel.y); if (!p.grounded) { airF++; maxAirH = Math.max(maxAirH, p.pos.y - topY); } } });
  ok(maxAirH < 0.12 && airF < 6, `${name}: run over the crest onto flat ground`, `air frames ${airF}, max air ${f2(maxAirH)} m, max vy ${f2(maxVy)}, z ${f2(s.p.pos.z)}`);
  // run down
  const s2 = world(parts, [0, h + 0.05, 4 + len + 3], Math.PI); settle(s2, 20);
  let air2 = 0, hop = 0;
  s2.run(120, (f, p, i) => { i.move.z = 1; if (p.pos.z < 4 + len + 1 && p.pos.z > 2) { if (!p.grounded) air2++; hop = Math.max(hop, p.pos.y - p.body.groundY || 0); } });
  ok(air2 < 3, `${name}: run down stays grounded`, `air frames ${air2}`);
  // stand idle on the slope
  const s3 = world(parts, [0, h * 0.5 + 0.1, 4 + len / 2]); settle(s3, 40);
  const p0 = s3.p.pos.clone(); let jit = 0, ly = s3.p.pos.y;
  s3.run(120, (f, p) => { jit = Math.max(jit, Math.abs(p.pos.y - ly)); ly = p.pos.y; });
  const drift = s3.p.pos.distanceTo(p0);
  if (type !== 'ramp_steep') ok(drift < 0.02 && jit < 0.01, `${name}: idle on slope does not slide / jitter`, `drift ${drift.toFixed(3)} m, max dy ${jit.toFixed(4)}, state ${s3.p.state}`);
}
{ // hill: walk over the top and stop on its flank
  const parts = [P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('hill', [0, 0, 0], { scale: [1.5, 1, 1.5] })];
  const s = world(parts, [0, 0.05, -7]); settle(s, 20);
  let air = 0, maxUp = 0;
  s.run(140, (f, p, i) => { i.move.z = 1; if (Math.abs(p.pos.z) < 5) { if (!p.grounded) air++; maxUp = Math.max(maxUp, p.vel.y); } });
  ok(air < 4, 'hill: run over the top stays grounded', `air frames ${air}, max vy ${f2(maxUp)}`);
  const s2 = world(parts, [0, 1.2, -2.2]); settle(s2, 60); const p0 = s2.p.pos.clone(); s2.run(120);
  ok(s2.p.pos.distanceTo(p0) < 0.03, 'hill: idle on flank stays put', `drift ${s2.p.pos.distanceTo(p0).toFixed(3)}, state ${s2.p.state}, n.y ${f2(s2.p.groundNormal.y)}`);
}
for (const type of ['curve_path', 'banked_curve', 's_curve', 'bumpy_road', 'spiral_ramp', 'half_pipe', 'arc_bridge']) {
  if (!registry.getDef(type)) continue;
  const parts = [P('block', [0, -1, 0], { scale: [12, 1, 12] }), P(type, [0, 0, 0])];
  const s = world(parts, [0, 6, 0]); settle(s, 90);
  const g0 = s.p.grounded; let flick = 0, wasG = s.p.grounded, jitter = 0, ly = s.p.pos.y, maxVy = 0;
  s.run(90, (f, p, i) => { i.move.z = 1; if (wasG && !p.grounded && p.state !== 'jump') flick++; wasG = p.grounded; maxVy = Math.max(maxVy, p.vel.y); });
  ok(flick <= 1 && maxVy < 6, `${type}: walk across`, `start grounded ${g0}, ground losses ${flick}, max vy ${f2(maxVy)}, end ${s.p.pos.toArray().map(f2)}`);
}

// ---------------------------------------------------------------- 3. walls, corners, ledges
console.log('3. walls / corners / ledges');
{ // run diagonally into a wall: slide along it smoothly
  const parts = [P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('block', [0, 0, 5], { scale: [8, 3, 0.5] })];
  const s = world(parts, [0, 0.05, 0], Math.PI / 4); settle(s, 20);
  let side = [], jit = 0; let lz = 0;
  s.run(90, (f, p, i) => { i.move.z = 1; if (p.pos.z > 4.0) { side.push(p.vel.x); jit = Math.max(jit, Math.abs(p.pos.z - lz)); } lz = p.pos.z; });
  const minSide = Math.min(...side.slice(5));
  ok(side.length > 10 && minSide > 4.5, 'diagonal into wall keeps sliding along it', `min along-wall speed ${f2(minSide)}`);
}
{ // inside corner: hold into the corner, no jitter
  const parts = [P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('block', [0, 0, 5], { scale: [8, 3, 0.5] }), P('block', [5, 0, 0], { scale: [0.5, 3, 8] })];
  const s = world(parts, [0, 0.05, 0], Math.PI / 4); settle(s, 20);
  s.run(90, (f, p, i) => { i.move.z = 1; });
  const a = s.p.pos.clone(); let mv = 0; s.run(60, (f, p, i) => { i.move.z = 1; mv = Math.max(mv, p.pos.distanceTo(a)); });
  ok(mv < 0.02 && s.p.grounded, 'pressing into an inside corner is still', `movement ${mv.toFixed(4)}, state ${s.p.state}`);
}
{ // jump at a 1.5 m ledge while holding forward: should end up on top (ledge grab + climb or clean land)
  const parts = [P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('block', [0, 0, 5], { scale: [6, 1.5, 2] })];
  const s = world(parts, [0, 0.05, 1]); settle(s, 20);
  s.run(120, (f, p, i) => { i.move.z = p.pos.z < 4 ? 1 : 0; if (f === 10) i.press('jump'); if (f === 30) i.release('jump'); });
  ok(s.p.pos.y > 1.45 && s.p.grounded, 'jump onto 1.5 m ledge while holding forward', `y ${f2(s.p.pos.y)}, state ${s.p.state}`);
}
{ // walk off an edge, turn back: no snag on the lip
  const parts = [P('block', [0, -1, 0], { scale: [3, 1, 3] }), P('block', [0, -4, 0], { scale: [10, 1, 10] })];
  const s = world(parts, [0, 0.05, 0]); settle(s, 20);
  s.run(40, (f, p, i) => { i.move.z = 1; });
  ok(s.p.pos.y < -0.5, 'walk off an edge falls (no snag on lip)', `y ${f2(s.p.pos.y)}, z ${f2(s.p.pos.z)}`);
}
{ // stairs: run up without stalling
  const parts = [P('block', [0, -1, 0], { scale: [4, 1, 6] }), P('stairs', [0, 0, 4], { scale: [1, 1, 1] }), P('block', [0, 1, 7], { scale: [2, 1, 2] })];
  const s = world(parts, [0, 0.05, -2]); settle(s, 20);
  let minSp = 99; s.run(90, (f, p, i) => { i.move.z = p.pos.z < 6.5 ? 1 : 0; if (p.pos.z > 2.5 && p.pos.z < 5) minSp = Math.min(minSp, p.hSpeed); });
  ok(s.p.pos.y > 1.9 && minSp > 6, 'run up stairs', `y ${f2(s.p.pos.y)}, min speed on stairs ${f2(minSp)}`);
}

// ---------------------------------------------------------------- 4. jump buffer / coyote
console.log('4. jump buffer / coyote / jump arcs');
{ // buffered: press jump N ms before landing
  for (const ms of [50, 100, 140]) {
    const s = world([P('block', [0, -1, 0], { scale: [6, 1, 6] })], [0, 3, 0]);
    let jumped = false, pressAt = -1;
    s.run(150, (f, p, i) => {
      // predict landing: press when time-to-ground ~ ms
      if (pressAt < 0 && !p.grounded && p.vel.y < 0) { const tt = (p.pos.y) / Math.max(0.1, -p.vel.y); if (tt * 1000 <= ms) { i.press('jump'); pressAt = f; } }
      if (pressAt >= 0 && f === pressAt + 2) i.release('jump');
      if (pressAt >= 0 && p.vel.y > 5 && f > pressAt) jumped = true;
    });
    ok(jumped, `jump pressed ~${ms} ms before landing is buffered`);
  }
}
{ // coyote: run off edge, press jump N ms later
  for (const ms of [50, 100]) {
    const s = world([P('block', [0, -1, 0], { scale: [3, 1, 3] }), P('block', [0, -6, 0], { scale: [12, 1, 12] })], [0, 0.05, 0]); settle(s, 10);
    let offAt = -1, jumped = false;
    s.run(60, (f, p, i) => { i.move.z = 1; if (offAt < 0 && !p.grounded) offAt = f; if (offAt >= 0 && f === offAt + Math.round(ms / 16.7)) i.press('jump'); if (offAt >= 0 && p.vel.y > 8) jumped = true; });
    ok(jumped, `coyote jump ${ms} ms after leaving the edge`);
  }
}
{ // jump height: tap vs held, and on 60 fps the arc is consistent
  const peak = (holdFrames) => { const s = world([P('block', [0, -1, 0], { scale: [6, 1, 6] })], [0, 0.05, 0]); settle(s, 10); let m = 0; s.run(80, (f, p, i) => { if (f === 0) i.press('jump'); if (f === holdFrames) i.release('jump'); m = Math.max(m, p.pos.y); }); return m; };
  const tap = peak(1), full = peak(60);
  ok(tap > 0.6 && tap < 1.3 && full > 2.2 && full < 3.2, 'tap vs held jump heights', `tap ${f2(tap)} m, held ${f2(full)} m`);
}
{ // jump held on landing should not auto-rejump (needs a fresh press)
  const s = world([P('block', [0, -1, 0], { scale: [6, 1, 6] })], [0, 0.05, 0]); settle(s, 10); let lands = 0, wasG = true;
  s.run(140, (f, p, i) => { if (f === 0) i.press('jump'); if (p.grounded && !wasG) lands++; wasG = p.grounded; });
  ok(lands === 1 && s.p.grounded, 'holding jump does not bunny-hop', `landings ${lands}`);
}

// ---------------------------------------------------------------- 5. moving platforms
console.log('5. moving platforms');
for (const [type, props] of [['moving_platform', { offset: [6, 0, 0], speed: 3 }], ['moving_platform', { offset: [0, 4, 0], speed: 3 }], ['elevator', {}], ['rotating_platform', {}]]) {
  if (!registry.getDef(type)) continue;
  const s = world([P('block', [0, -1, -6], { scale: [4, 1, 2] }), P(type, [0, 1, 0], { props })], [0, 0.05, -6]);
  const m = s.w.entities.find((e) => e.part?.type === type);
  // drop the hero onto the platform from 2 m above
  const g = s.w.col.groundAt(m.pos.x, m.pos.z, 100, 100);
  s.p.teleport([g?.collider?.cx ?? m.pos.x, (g?.y ?? 2) + 2, g?.collider?.cz ?? m.pos.z]);
  let landed = false, lost = 0, bounce = 0;
  s.run(200, (f, p) => { if (p.grounded && p.groundCollider?.owner === m) landed = true; else if (landed) { lost++; if (p.vel.y > 1) bounce++; } });
  ok(landed && lost < 3 && bounce === 0, `${type} ${JSON.stringify(props)}: land and ride`, `landed ${landed}, frames off after landing ${lost}, bounces ${bounce}, y ${f2(s.p.pos.y)}`);
}

// ---------------------------------------------------------------- 6. camera
console.log('6. camera clipping');
{ // run along a tall wall then turn the back to it: camera never inside a solid
  const parts = [P('block', [0, -1, 0], { scale: [10, 1, 10] }), P('block', [0, 0, -3], { scale: [10, 4, 0.5] }), P('block', [4, 2.5, 4], { scale: [2, 0.5, 2] })];
  const s = world(parts, [0, 0.05, 0]); settle(s, 20);
  let inside = 0;
  const cam = s.w.camera.camera;
  const solidAt = (pt) => s.w.col.overlapCylinder(new THREE.Vector3(pt.x, pt.y - 0.1, pt.z), 0.1, 0.2, 1).length > 0;
  s.run(240, (f, p, i) => { i.move.z = f < 120 ? -1 : 0; i.move.x = f > 60 && f < 160 ? 1 : 0; if (f > 5 && solidAt(cam.position)) { if (!inside && VERBOSE) console.log('    cam', cam.position.toArray().map(f2), 'p', p.pos.toArray().map(f2), s.w.col.overlapCylinder(new THREE.Vector3(cam.position.x, cam.position.y - 0.1, cam.position.z), 0.1, 0.2, 1).map((c) => c.owner?.part?.type + ' ' + c.minY + '..' + c.maxY)); inside++; } });
  ok(inside === 0, 'camera never inside walls while backing into one', `frames inside ${inside}`);
}
{ // under a low ceiling (tunnel)
  const parts = [P('block', [0, -1, 0], { scale: [10, 1, 10] }), P('block', [0, 2.2, 0], { scale: [1.5, 0.5, 10] }), P('block', [-2, 0, 0], { scale: [0.5, 2.2, 10] }), P('block', [2, 0, 0], { scale: [0.5, 2.2, 10] })];
  const s = world(parts, [0, 0.05, -2]); settle(s, 20);
  let inside = 0; const cam = s.w.camera.camera;
  const solidAt = (pt) => s.w.col.overlapCylinder(new THREE.Vector3(pt.x, pt.y - 0.1, pt.z), 0.1, 0.2, 1).length > 0;
  s.run(120, (f, p, i) => { i.move.z = 1; if (f > 5 && solidAt(cam.position)) inside++; });
  ok(inside === 0, 'camera stays out of the tunnel walls/ceiling', `frames inside ${inside}`);
}

console.log('7. frame-rate independence (30 / 60 / 144 fps, jittered 60)');
{ const res = [];
  for (const [dt, jit] of [[1 / 30, 0], [1 / 60, 0], [1 / 144, 0], [1 / 60, 0.8]]) {
    DT = dt; JIT = jit;
    const fr = (sec) => Math.round(sec / dt);
    const s = world([P('block', [0, -1, 0], { scale: [6, 1, 30] })], [0, 0.05, -25]); s.run(fr(0.3));
    let m = 0; s.run(fr(1.2), (f, p, i) => { if (f === 0) i.press('jump'); m = Math.max(m, p.pos.y); });
    let tapm = 0; s.run(fr(0.5)); s.run(fr(1), (f, p, i) => { if (f === 0) i.press('jump'); if (f === fr(0.1)) i.release('jump'); tapm = Math.max(tapm, p.pos.y); });
    const z0 = s.p.pos.z; s.run(fr(1), (f, p, i) => { i.move.z = 1; });
    res.push([dt, jit, m, tapm, s.p.pos.z - z0]);
  }
  DT = 1 / 60; JIT = 0;
  const hs = res.map((r) => r[2]), ts = res.map((r) => r[3]), ds = res.map((r) => r[4]);
  const spread = (a) => Math.max(...a) - Math.min(...a);
  ok(spread(hs) < 0.08, 'held jump height same at all frame rates', hs.map(f2).join(' / '));
  ok(spread(ts) < 0.25, 'tap jump height similar at all frame rates', ts.map(f2).join(' / '));
  ok(spread(ds.slice(0, 3)) < 0.1, '1 s run distance same at 30 / 60 / 144 fps', ds.map(f2).join(' / '));
}

console.log('8. more terrain cases');
{ // run DOWN stairs: stays grounded (no stair-hopping)
  const parts = [P('block', [0, -1, 0], { scale: [4, 1, 6] }), P('stairs', [0, 0, 4]), P('block', [0, 1, 7], { scale: [2, 1, 2] })];
  const s = world(parts, [0, 2.05, 7.5], Math.PI); settle(s, 20); let air = 0;
  s.run(70, (f, p, i) => { i.move.z = p.pos.z > -3 ? 1 : 0; if (p.pos.z < 5 && p.pos.z > 3 && !p.grounded) air++; });
  ok(air <= 2, 'run down stairs stays grounded', `air frames on stairs ${air}, y ${f2(s.p.pos.y)}`);
}
{ // traverse a ramp sideways (along its slope contour) and diagonally
  const parts = [P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('ramp', [0, 0, 0], { scale: [4, 1, 2] })];
  for (const [nm, yaw] of [['sideways', Math.PI / 2], ['diagonal', Math.PI / 4]]) {
    const s = world(parts, yaw === Math.PI / 2 ? [-3.6, 0.6, 0] : [-7, 0.05, -6], yaw); settle(s, 20); let air = 0, walls = 0, minSp = 99;
    s.run(110, (f, p, i) => { i.move.z = 1; if (f > 25 && Math.abs(p.pos.x) < 3.5 && Math.abs(p.pos.z) < 1.8) { if (!p.grounded) air++; if (p.wallT === 0) walls++; minSp = Math.min(minSp, p.hSpeed); } });
    ok(air <= 1 && walls === 0 && minSp > 7, `ramp traverse ${nm}`, `air ${air}, walls ${walls}, min speed ${f2(minSp)}`);
  }
}
{ // jump and land on a 45 deg ramp: no slide-off, no bounce
  const parts = [P('block', [0, -1, 0], { scale: [6, 1, 6] }), P('ramp_steep', [0, 0, 2])];
  const s = world(parts, [0, 0.05, -3]); settle(s, 20); let landedAt = null, bounce = 0;
  s.run(90, (f, p, i) => { i.move.z = f < 22 ? 1 : 0; if (f === 6) i.press('jump'); if (f === 30) i.release('jump'); if (p.grounded && p.pos.y > 0.3 && !landedAt) landedAt = p.pos.clone(); if (landedAt && p.vel.y > 1) bounce++; });
  const drift = landedAt ? s.p.pos.distanceTo(landedAt) : -1;
  ok(landedAt && bounce === 0 && drift < 0.6, 'land on a 45 deg ramp and stop', `landed ${!!landedAt}, slide ${f2(drift)} m, bounces ${bounce}, state ${s.p.state}`);
}
{ // diagonal run into a 0.3 m step: steps up without losing much speed
  const parts = [P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('block', [0, 0, 6], { scale: [8, 0.3, 3] })];
  const s = world(parts, [-3, 0.05, 0], Math.PI / 5); settle(s, 20); let minSp = 99;
  s.run(60, (f, p, i) => { i.move.z = 1; if (p.pos.z > 2.5 && p.pos.z < 4.5) minSp = Math.min(minSp, p.hSpeed); });
  ok(s.p.pos.y > 0.29 && minSp > 7.5, 'diagonal step-up 0.3 m keeps speed', `y ${f2(s.p.pos.y)}, min speed ${f2(minSp)}`);
}
{ // hill on flat ground: run across the hill foot diagonally (seam where the hill meets the floor)
  const parts = [P('block', [0, -1, 0], { scale: [10, 1, 10] }), P('hill', [0, 0, 0], { scale: [1, 0.6, 1] })];
  const s = world(parts, [-6, 0.05, -2.6], Math.PI / 2); settle(s, 20); let air = 0, walls = 0;
  s.run(100, (f, p, i) => { i.move.z = 1; if (!p.grounded) air++; if (p.wallT === 0) walls++; });
  ok(air <= 1 && walls === 0, 'skirt the foot of a hill', `air ${air}, walls ${walls}`);
}
{ // rising platform comes up under a standing hero: lifted smoothly, not launched
  const parts = [P('block', [0, -1, -4], { scale: [4, 1, 2] }), P('moving_platform', [0, -1.2, 0], { props: { offset: [0, 4, 0], speed: 4 } })];
  const s = world(parts, [0, 0.05, -4]); settle(s, 10);
  const m = s.w.entities.find((e) => e.part?.type === 'moving_platform');
  let maxVy = 0, air = 0, landed = false;
  s.p.teleport([m.pos.x, m.pos.y + 2.2, m.pos.z]);
  s.run(240, (f, p) => { if (p.grounded && p.groundCollider?.owner === m) landed = true; if (landed) { maxVy = Math.max(maxVy, p.vel.y); if (!p.grounded) air++; } });
  ok(landed && air < 3 && maxVy < 2, 'stand on a vertical mover through its turnarounds', `landed ${landed}, air ${air}, max vy ${f2(maxVy)}`);
}
{ // walk off a fast horizontal mover: inherit its momentum (no dead stop)
  const parts = [P('moving_platform', [0, 0, 0], { props: { offset: [8, 0, 0], speed: 6 } }), P('block', [0, -6, 0], { scale: [20, 1, 20] })];
  const s = world(parts, [0, 3, 0]); s.run(60);
  const m = s.w.entities.find((e) => e.part?.type === 'moving_platform');
  ok(s.p.grounded && s.p.groundCollider?.owner === m, 'ride a fast horizontal mover', `grounded ${s.p.grounded}, x ${f2(s.p.pos.x)}`);
  let jumpedVx = null; s.run(120, (f, p, i) => { if (f === 30) i.press('jump'); if (f === 31) jumpedVx = p.vel.x; if (f === 40) i.release('jump'); });
  ok(jumpedVx !== null && Math.abs(jumpedVx) > 1, 'jump off a mover keeps its momentum', `vx after jump ${f2(jumpedVx)}`);
}
{ // wall jump between two walls: consistent kick
  const parts = [P('block', [0, -1, 0], { scale: [6, 1, 6] }), P('block', [0, 0, 3], { scale: [6, 5, 0.5] })];
  const s = world(parts, [0, 0.05, 0]); settle(s, 10); let wj = false, ws = false;
  s.run(120, (f, p, i) => { i.move.z = f < 60 ? 1 : 0; if (f === 3) i.press('jump'); if (p.state === 'wallslide') ws = true; if (ws && !wj && p.state === 'wallslide' && p.stateTime > 0.05) { i.press('jump'); wj = true; } if (p.state === 'walljump') wj = 'ok'; });
  ok(ws && wj === 'ok', 'jump into a wall -> wall slide -> wall jump', `wallslide ${ws}, walljump ${wj}`);
}

console.log('9. round / convex obstacles');
for (const [nm, part, off, need] of [['round pillar, 0.3 m off-centre', P('cylinder', [0, 0, 4], { scale: [0.6, 1, 0.6] }), 0.3, 1.5], ['box corner, 0.2 m overlap', P('block', [0.7, 0, 4], { scale: [0.5, 2, 0.5] }), 0, 7.5], ['tree trunk', P('tree', [0.35, 0, 4]), 0, 3]]) {
  const s = world([P('block', [0, -1, 0], { scale: [6, 1, 10] }), part], [off, 0.05, -2]); settle(s, 10); let minSp = 99, stopF = 0;
  s.run(100, (f, p, i) => { i.move.z = 1; if (f > 20 && p.pos.z > 1.5 && p.pos.z < 6.5) { minSp = Math.min(minSp, p.hSpeed); if (p.hSpeed < 1) stopF++; } });
  ok(s.p.pos.z > 7 && stopF < 4 && minSp > need, `run past a ${nm}: slide around, no dead stop`, `z ${f2(s.p.pos.z)}, min speed ${f2(minSp)}, stopped frames ${stopF}`);
}
{ // run along a fence of posts (scraping): keep speed
  const parts = [P('block', [0, -1, 0], { scale: [4, 1, 12] })]; for (let k = 0; k < 10; k++) parts.push(P('block', [0.9, 0, -8 + k * 2], { scale: [0.15, 1, 0.15] }));
  const s = world(parts, [0.35, 0.05, -10], 0.12); settle(s, 10); let minSp = 99;
  s.run(110, (f, p, i) => { i.move.z = 1; if (f > 25 && p.pos.z < 9) minSp = Math.min(minSp, p.hSpeed); });
  ok(minSp > 6, 'scrape along a row of posts', `min speed ${f2(minSp)}, z ${f2(s.p.pos.z)}`);
}

// ---------------------------------------------------------------- 10. P1 polish: move set, traversal, mounts
console.log('10. move set / traversal / mounts (P1 polish)');
const flat = () => [P('block', [0, -1, 0], { scale: [30, 1, 30] })];
{ // held jump chain heights (apex hang keeps them in band) and a hang at the top
  const s = world(flat(), [0, 0.05, -12]); settle(s, 20); const hs = []; const kinds = [];
  s.run(240, (f, p, i) => { i.move.z = 1; if (f === 10 || (p.state === 'land' && p.stateTime < 0.02)) i.press('jump'); if (i.jump.held && !p.grounded && p.vel.y < -1) i.release('jump');
    if (!p.grounded) { if (kinds[kinds.length - 1] !== p.state && /jump/.test(p.state)) { kinds.push(p.state); hs.push(0); } if (hs.length) hs[hs.length - 1] = Math.max(hs[hs.length - 1], p.pos.y); } });
  ok(kinds.slice(0, 3).join() === 'jump,jump2,jump3' && hs[0] > 2.5 && hs[0] < 2.9 && hs[2] > 4.8 && hs[2] < 5.4, 'single / double / triple jump chain', `${kinds.slice(0, 3).join(',')} h ${hs.slice(0, 3).map(f2).join(' / ')}`); }
{ // ledge grab on a 3.2 m wall, then climb up
  const s = world([...flat(), P('block', [0, 0, 3], { scale: [6, 3.2, 2] })], [0, 0.05, 0]); settle(s, 10); let grabbed = false;
  s.run(130, (f, p, i) => { i.move.z = f < 100 && !(p.grounded && p.pos.y > 3) ? 1 : 0; if (f === 5) i.press('jump'); if (f === 40) i.release('jump'); if (p.state === 'ledge') grabbed = true; }); // V1-03: the vault exits running, so let go once on top
  ok(grabbed && s.p.grounded && s.p.pos.y > 3.1, 'ledge grab + climb onto a 3.2 m wall', `grabbed ${grabbed}, y ${f2(s.p.pos.y)}, state ${s.p.state}`); }
{ // ground pound: hang, slam, short lock, then a pound jump
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); let land = -1, pj = false;
  s.run(110, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 20) { i.release('jump'); i.press('crouch'); } if (f === 22) i.release('crouch'); if (land < 0 && p.state === 'poundLand') { land = f; i.press('jump'); } if (p.state === 'poundjump') pj = true; });
  ok(land > 20 && land - 20 < 30 && pj, 'ground pound lands fast and chains into a pound jump', `slam took ${f2((land - 20) / 60)} s, pound jump ${pj}`); }
{ // swim: fall into a pool, stroke across, jump out onto the far ledge
  const s = world([P('block', [0, -4, 0], { scale: [30, 1, 30] }), P('water', [0, -3.5, 6], { scale: [6, 3, 6] }), P('block', [0, -2, -2], { scale: [6, 1, 4] }), P('block', [0, -2, 14], { scale: [6, 1, 4] })], [0, -1.4, -2]); settle(s, 10); let swam = false;
  s.run(300, (f, p, i) => { i.move.z = p.pos.z < 15 ? 1 : 0; if (p.state === 'swim') { swam = true; if (f % 25 === 0) i.press('jump'); else i.release('jump'); } });
  ok(swam && s.p.pos.y > -1.1 && s.p.pos.z > 12, 'swim across a pool and climb out', `swam ${swam}, end y ${f2(s.p.pos.y)} z ${f2(s.p.pos.z)}`); }
for (const type of ['kart', 'fern_raptor_mount']) { // mount with E, ride, hop off with E: free, not embedded, back on foot
  const s = world([...flat(), P(type, [0, 0, 1.5])], [0, 0.05, 0]); settle(s, 10); let rode = false;
  s.run(150, (f, p, i) => { if (f === 0 || f === 100) i.press('action'); else i.release('action'); i.move.z = f > 10 && f < 70 ? 1 : 0; if (p.mounted) rode = true; });
  const emb = s.w.col.overlapCylinder(s.p.pos.clone().setY(s.p.pos.y + 0.3), 0.3, 1, 1, { out: [] }).filter((c) => !c.flags?.oneWay).length;
  ok(rode && !s.p.mounted && s.p.grounded && !emb, `${type}: get in, drive, get out`, `rode ${rode}, mounted ${!!s.p.mounted}, grounded ${s.p.grounded}, embedded ${emb}`); }
{ // swing rope: jump into it, ride, jump off far
  const s = world([...flat(), P('swing_rope', [0, 3, 4])], [0, 0.05, 0]); settle(s, 10); let grab = false;
  s.run(260, (f, p, i) => { i.move.z = f < 150 ? 1 : 0; if (f === 10 || f === 200) i.press('jump'); else if (f === 30 || f === 201) i.release('jump'); if (p.mounted) grab = true; });
  ok(grab && !s.p.mounted && s.p.pos.z > 8, 'swing rope grab and fling', `grabbed ${grab}, z ${f2(s.p.pos.z)}`); }
{ // hurt: knocked away from the source, control back within half a second; death -> respawn at the start, camera behind
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); s.p.hurt(1, { from: new THREE.Vector3(0, 0, 1) }); let back = -1;
  s.run(60, (f, p) => { if (back < 0 && p.state !== 'hurt') back = f; });
  ok(s.p.pos.z < -2 && back > 0 && back < 45, 'hurt knockback', `z ${f2(s.p.pos.z)}, control back after ${f2(back / 60)} s`);
  s.p.yaw = 1.2; s.p.kill('fall'); s.run(130);
  ok(!s.p.dead && s.p.pos.length() < 0.2 && Math.abs(s.w.camera.yaw - s.p.yaw) < 0.05, 'die -> respawn at start, camera snapped behind', `pos ${s.p.pos.toArray().map(f2)}, cam yaw ${f2(s.w.camera.yaw)} vs ${f2(s.p.yaw)}`); }

// ---------------------------------------------------------------- 11. V1-03 moveset expansion, climbing, swimming
console.log('11. v3 moves / climbing / swimming (V1-03)');
DT = 1 / 60; JIT = 0;
const tap = (i, k, f, at, len = 2) => { if (f === at) i.press(k); else if (f === at + len) i.release(k); };
const trace = (s, frames, fn) => { const seen = new Set(); let maxY = -99, maxZ = -99, minZ = 99; s.run(frames, (f, p, i) => { fn(f, p, i); seen.add(p.state); maxY = Math.max(maxY, p.pos.y); maxZ = Math.max(maxZ, p.pos.z); minZ = Math.min(minZ, p.pos.z); }); return { seen, maxY, maxZ, minZ }; };
{ // side flip: run, reverse the stick, jump inside the pivot window
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 120, (f, p, i) => { i.move.z = f < 40 ? 1 : -1; tap(i, 'jump', f, 43, 20); });
  ok(r.seen.has('sideflip') && r.maxY > 3.5, 'side flip from a run reversal', `states ${[...r.seen].join(',')}, apex ${f2(r.maxY)}`); }
{ // backflip: crouch in place + jump goes high and slightly back
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 100, (f, p, i) => { i.crouch.held = f < 30; if (f === 0) i.press('crouch'); tap(i, 'jump', f, 12, 25); });
  ok(r.seen.has('backflip') && r.maxY > 4 && r.minZ < -0.5, 'backflip from a crouch', `apex ${f2(r.maxY)}, back ${f2(r.minZ)}`); }
{ // long jump: run, crouch + jump with keys held
  const s = world(flat(), [0, 0.05, -12]); settle(s, 10); let z0 = 0;
  const r = trace(s, 120, (f, p, i) => { i.move.z = 1; if (f === 40) { i.press('crouch'); z0 = p.pos.z; } i.crouch.held = f >= 40 && f < 44; tap(i, 'jump', f, 42, 10); });
  ok(r.seen.has('longjump') && !r.seen.has('backflip'), 'long jump (crouch + jump at speed) never backflips', `states ${[...r.seen].join(',')}`); }
{ // spin attack on the ground and a once-per-air air spin that floats
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); let spun = false, air = false;
  s.run(120, (f, p, i) => { tap(i, 'attack', f, 2); if (p.isSpinning && p.grounded) spun = true; tap(i, 'jump', f, 40, 30); tap(i, 'attack', f, 60); if (p.state === 'airspin') air = true; });
  ok(spun && air, 'ground spin + air spin', `ground ${spun}, air ${air}`); }
{ // roll: crouch + action while moving, holds speed, ends upright
  const s = world(flat(), [0, 0.05, -12]); settle(s, 10); let rolled = false, sp = 0;
  s.run(110, (f, p, i) => { i.move.z = 1; i.crouch.held = f >= 30 && f < 34; if (f === 30) i.press('crouch'); tap(i, 'action', f, 31); if (p.state === 'roll') { rolled = true; sp = Math.max(sp, p.hSpeed); } });
  ok(rolled && sp > 9 && sp < 13 && !s.p.lowered, 'crouch roll', `rolled ${rolled}, top speed ${f2(sp)}, lowered ${s.p.lowered}`); }
{ // pound-cancel dive: jump, pound, action during the windup turns into a dive
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 100, (f, p, i) => { tap(i, 'jump', f, 2, 20); tap(i, 'crouch', f, 24); tap(i, 'action', f, 27); });
  ok(r.seen.has('pound') && r.seen.has('dive') && r.maxZ > 1.5, 'pound-cancel dive', `states ${[...r.seen].join(',')}, fwd ${f2(r.maxZ)}`); }
{ // crawl: crouch-walk under a 1.0 m gap without getting hurt, stand up afterwards
  const s = world([...flat(), P('block', [0, 1.0, 4], { scale: [3, 1, 1.5] })], [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 220, (f, p, i) => { i.move.z = f < 200 ? 1 : 0; i.crouch.held = f < 150; if (f === 0) i.press('crouch'); });
  ok(s.p.pos.z > 6 && !r.seen.has('hurt') && !s.p.lowered, 'crawl under a 1.0 m gap', `z ${f2(s.p.pos.z)}, states ${[...r.seen].join(',')}`); }
{ // ladder: walk into it, climb, vault over the top onto the wall
  const s = world([...flat(), P('block', [0, 0, 7], { scale: [4, 4, 2] }), P('ladder', [0, 0, 4.9], { yaw: 180, props: { length: 4 } })], [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 110, (f, p, i) => { i.move.z = 1; });
  ok(r.seen.has('ladder') && r.seen.has('climbUp') && s.p.pos.y > 3.9 && s.p.grounded, 'ladder climb + top vault', `states ${[...r.seen].join(',')}, y ${f2(s.p.pos.y)}`); }
{ // ladder top: crouch at the top climbs down onto it
  const s = world([...flat(), P('block', [0, 0, -7], { scale: [4, 4, 2] }), P('ladder', [0, 0, -4.9], { props: { length: 4 } })], [0, 4.05, -7.5]); settle(s, 10);
  let at = -1; const r = trace(s, 140, (f, p, i) => { if (at < 0) { i.move.z = p.pos.z < -6.45 ? 0.35 : 0; if (p.pos.z >= -6.45 && p.hSpeed < 0.5) { at = f; i.press('crouch'); } } else { if (f === at + 3) i.release('crouch'); i.move.z = f > at + 10 ? -1 : 0; } });
  ok(r.seen.has('ladder') && s.p.pos.y < 3, 'climb down from the ladder top', `states ${[...r.seen].join(',')}, y ${f2(s.p.pos.y)}`); }
{ // climb-flagged SOLID wall (CONTRACTS3: flags.climb on a solid desc, reported as body.climb): walk in, climb its face, vault on top
  const s = world([...flat(), P('block', [0, 0, 4], { scale: [2, 3, 0.5] })], [0, 0.05, 0]); settle(s, 5);
  const c = [...s.w.col.all].find((k) => k.owner?.part?.type === 'block' && k.maxY > 2); if (c) c.flags.climb = 'net';
  let inWall = 0; const r = trace(s, 160, (f, p, i) => { i.move.z = p.grounded && p.pos.y > 2.5 ? 0 : 1; if (p.state === 'net' && p.pos.z + p.radius > c.cz - c.hz + 0.02) inWall++; });
  ok(r.seen.has('net') && !inWall && s.p.pos.y > 2.9 && s.p.grounded, 'solid climb-flagged wall: climb + vault', `states ${[...r.seen].join(',')}, y ${f2(s.p.pos.y)}, frames in wall ${inWall}`); }
{ // pole: grab, climb to the top, perch, jump high off it
  const s = world([...flat(), P('climb_pole', [0, 0, 3], { props: { height: 5 } })], [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 260, (f, p, i) => { i.move.z = f < 200 ? 1 : 0; tap(i, 'jump', f, 200, 30); });
  ok(r.seen.has('pole') && r.seen.has('polePerch') && r.maxY > 7.5, 'pole climb, perch, top jump', `states ${[...r.seen].join(',')}, apex ${f2(r.maxY)}`); }
{ // monkey bars: jump up to catch, hand-over-hand across, drop off the far end
  const s = world([...flat(), P('monkey_bars', [0, 0, 5], { props: { length: 6 } })], [0, 0.05, 0.5]); settle(s, 10);
  const r = trace(s, 260, (f, p, i) => { i.move.z = 1; tap(i, 'jump', f, 20, 40); tap(i, 'jump', f, 200, 1); });
  ok(r.seen.has('bars') && s.p.pos.z > 10 && s.p.grounded, 'monkey bars traverse', `states ${[...r.seen].join(',')}, z ${f2(s.p.pos.z)}`); }
{ // rope: catch in the air, pump the swing, release for distance
  const s = world([...flat(), P('climb_rope', [0, 0, 4], { props: { length: 5, anchor: 7 } })], [0, 0.05, 0]); settle(s, 10); let maxTh = 0, rel = false;
  const r = trace(s, 380, (f, p, i) => { i.move.z = f < 30 ? 1 : 0; i.move.x = f > 40 && f < 200 ? 1 : 0; tap(i, 'jump', f, 8, 22); const R = p.climb?.rope; if (R) maxTh = Math.max(maxTh, Math.abs(R.th));
    if (i.jump.held && f > 30) i.release('jump'); else if (!rel && f > 200 && R && R.om > 0 && R.th > 0 && R.th < 0.25) { i.press('jump'); rel = true; } });
  ok(r.seen.has('rope') && maxTh > 0.8 && s.p.state !== 'rope' && s.p.pos.distanceTo(new THREE.Vector3(0, 0, 4)) > 5, 'rope swing pump + release', `max angle ${f2(maxTh * 57.3)} deg, end ${s.p.pos.toArray().map(f2)}`); }
{ // net: climb up and sideways, back-leap off
  const s = world([...flat(), P('climb_net', [0, 0, 3], { props: { width: 3, height: 4 } })], [0, 0.05, 0]); settle(s, 10);
  const r = trace(s, 200, (f, p, i) => { i.move.z = f < 100 ? 1 : 0; i.move.x = f > 100 && f < 140 ? 1 : 0; tap(i, 'jump', f, 160, 1); });
  ok(r.seen.has('net') && r.maxY > 2.5 && s.p.pos.z < 2.5, 'net climb + back leap', `states ${[...r.seen].join(',')}, apex ${f2(r.maxY)}, z ${f2(s.p.pos.z)}`); }
{ // pool: dive under, stroke, dash upwards and breach well above the surface
  const s = world([P('block', [0, -8, 0], { scale: [30, 1, 30] }), P('water', [0, -7, 6], { scale: [3, 7, 3] }), P('block', [0, -2, -3], { scale: [6, 1, 3] })], [0, -0.95, -2]); settle(s, 10); let under = false;
  const r = trace(s, 300, (f, p, i) => { i.move.z = f < 30 ? 1 : 0; tap(i, 'crouch', f, 60, 60); tap(i, 'jump', f, 150, 20); if (f === 200) i.press('jump'); tap(i, 'attack', f, 201); if (f === 230) i.release('jump'); if (p.swimSub === 'under') under = true; });
  ok(r.seen.has('swim') && under && r.maxY > 1.2 && !s.errs?.length, 'pool dive, swim dash, breach', `under ${under}, breach apex ${f2(r.maxY)} (surface 0)`); }
{ // blob: jump into a floating water sphere, swim through in 3D, leap out the far side
  const s = world([...flat(), P('water_blob', [0, 1.2, 6], { scale: [1.5, 1.5, 1.5] })], [0, 0.05, 0]); settle(s, 10); let blob = false, stopped = false;
  const r = trace(s, 300, (f, p, i) => {
    i.move.z = f < 60 || (f > 100 && f < 200) ? 1 : 0; tap(i, 'jump', f, 20, 30);
    if (f > 100 && f < 130) i.jump.held = true; if (f === 130) i.release('jump');
    // Steady steering stops at the edge by default. A fresh press leaps out.
    if (f === 150) stopped = p.state === 'swim' && p.swimHop;
    tap(i, 'jump', f, 150, 10);
    if (p.water?.mode === 'blob') blob = true;
  });
  ok(stopped, 'water blob stops at the edge before a new press');
  ok(blob && r.maxY > 5 && s.p.pos.z > 14 && s.p.grounded, 'water blob swim + exit leap', `blob ${blob}, apex ${f2(r.maxY)}, landed z ${f2(s.p.pos.z)}`); }
{ // wall-kick shaft: alternate wall jumps climb a 2 m wide shaft
  const s = world([...flat(), P('wallkick_shaft', [0, 0, 0], { props: { gap: 2, height: 10 } })], [0, 0.05, 0], 90); settle(s, 10);
  const r = trace(s, 300, (f, p, i) => { const fw = p.state === 'wallslide' ? 0 : 1; i.move.x = 0; i.move.z = fw; if (f === 0 || (p.state === 'wallslide' && p.stateTime > 0.05 && !i.jump.held)) i.press('jump'); else if (i.jump.held && p.vel.y < 1) i.release('jump'); });
  ok(r.maxY > 6, 'wall-kick shaft climb', `apex ${f2(r.maxY)}, states ${[...r.seen].join(',')}`); }
{ // determinism: the same scripted run twice gives identical positions
  const go = () => { const s = world(flat(), [0, 0.05, 0]); settle(s, 10); s.run(200, (f, p, i) => { i.move.z = f % 50 < 30 ? 1 : -0.5; i.move.x = f % 70 < 20 ? 1 : 0; tap(i, 'jump', f, f - (f % 37), 5); tap(i, 'attack', f, 90); tap(i, 'crouch', f, 140, 8); tap(i, 'action', f, 142); }); return s.p.pos.toArray().map((v) => v.toFixed(5)).join(','); };
  const a = go(), b = go();
  ok(a === b, 'deterministic replay', a); }

console.log('12. Wall Ledge (F4): the wall behind the shelf holds from every side and state');
{ let through = 0, clip = 0, runs = 0; const notes = [];
  for (const yaw of [0, Math.PI, 0.5]) for (const [name, start, fn] of [
    ['run at it', [0, 0.05, 5], (f, p, i) => { i.move.z = 1; }],
    ['run at it slanted', [1.2, 0.05, 5], (f, p, i) => { i.move.z = 1; i.move.x = -0.6; }],
    ['jump at it', [0, 0.05, 5], (f, p, i) => { i.move.z = 1; if (f % 24 === 6) i.press('jump'); if (f % 24 === 16) i.release('jump'); }],
    ['roll at it', [0, 0.05, 6], (f, p, i) => { i.move.z = 1; if (f === 15) { i.press('crouch'); i.press('action'); } if (f === 18) i.release('crouch'); }],
    ['run along the shelf into it', [0, 2.25, 0.95], (f, p, i) => { i.move.z = 1; }],
  ]) {
    // the ledge at the origin; the hero starts in front of its shelf (local +Z) and heads toward the wall (local -Z)
    const c = Math.cos(yaw), sn = Math.sin(yaw), wx = start[0] * c + start[2] * sn, wz = -start[0] * sn + start[2] * c;
    const s = world([P('block', [0, -1, 0], { scale: [8, 1, 8] }), P('shape_ledge', [0, 0, 0], { yaw: (yaw * 180) / Math.PI })], [wx, start[1], wz], yaw + Math.PI); // level yaw is in degrees
    s.p.pos.set(wx, start[1], wz); runs++;
    let bad = false;
    const solids = [...s.w.col.all].filter((k) => k.solid && !k.flags.oneWay && k.owner?.part?.type === 'shape_ledge');
    const inside = (x, y, z) => solids.some((k) => k.containsPoint(x, y, z));
    let ax = s.p.pos.x, az = s.p.pos.z, af = s.p.pos.y;
    const chk = (p) => { // (run() calls us before each update: check the previous frame's move)
      // embedded: the body axis inside the wall (above step height); tunnelled: the move crossed it at body height
      const H = Math.min(1.6, p.body.height || 1.6);
      if (p.state !== 'climb' && [0.42, H * 0.5, H - 0.06].some((h) => inside(p.pos.x, p.pos.y + h, p.pos.z))) { clip++; bad = true; }
      const y = Math.max(af, p.pos.y) + 0.8;
      for (let k = 1; k < 10; k++) if (p.state !== 'climb' && inside(ax + (p.pos.x - ax) * k / 10, y, az + (p.pos.z - az) * k / 10)) { through++; bad = true; break; }
      ax = p.pos.x; az = p.pos.z; af = p.pos.y;
    };
    s.run(151, (f, p, i) => { chk(p); fn(f, p, i); });
    if (bad) notes.push(`${name} yaw ${f2(yaw)}`);
  }
  ok(through === 0, 'never passes through the wall (jumping over it is fine)', `${runs} runs, frames ${through}${notes.length ? ': ' + notes.slice(0, 3).join(', ') : ''}`);
  ok(clip === 0, 'never inside it', `frames ${clip}`); }

// ---------------------------------------------------------------- 13. W3-10 hero signature moves (Lad stays exactly classic)
console.log('13. hero signature moves');
const asHero = (s, id) => { try { s.w.ctx.heroes?.set?.(id, { quiet: true }); } catch (e) {} if (s.p.heroMove !== (id === 'lad' ? null : id)) s.p.heroMove = id === 'lad' ? null : id; };
const moveLog = (s) => { const L = []; s.w.ctx.events?.on?.('playerMove', (e) => L.push(e?.name)); return L; };
{ // Lad: no signature move at all
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'lad');
  ok(s.p.heroMove === null, 'Lad has no signature move (classic feel untouched)', `heroMove ${s.p.heroMove}`); }
{ // Nova: hold jump while falling hovers (longer air time than Lad)
  const air = (id) => { const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, id); let t = 0; s.run(200, (f, p, i) => { if (f === 0) i.press('jump'); if (!p.grounded || p._isAir(p.state)) t++; }); return t; };
  const a = air('lad'), b = air('nova');
  ok(b > a + 30, 'Nova Thruster Hover: holding Jump hovers', `air frames lad ${a}, nova ${b}`); }
{ // Origa: hold jump falling = paper glide
  const s = world([P('block', [0, 5, 0], { scale: [2, 1, 2] }), ...flat()], [0, 6.05, 0]); settle(s, 10); asHero(s, 'origa');
  const r = trace(s, 160, (f, p, i) => { i.move.z = 1; if (f === 2) i.press('jump'); });
  ok(r.seen.has('glide') && r.maxZ > 12, 'Origa Paper Glide', `states ${[...r.seen].join(',')}, reach z ${f2(r.maxZ)}`); }
{ // Wisp: Action in the air blinks forward
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'wisp'); const L = moveLog(s); let z0 = 0, z1 = 0;
  s.run(60, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 12) { z0 = p.pos.z; i.press('action'); } if (f === 13) { z1 = p.pos.z; i.release('action'); } });
  ok(L.includes('hero_blinkStep') && z1 - z0 > 3, 'Wisp Blink Step', `moved ${f2(z1 - z0)} m in one frame`); }
{ // Zip: jump along a wall at speed -> wall run (camera class 'wall'), then kick off
  const s = world([...flat(), P('block', [1.6, 0, 6], { scale: [0.5, 4, 8] })], [0.6, 0.05, -6]); settle(s, 10); asHero(s, 'zip'); let cls = null, runFrames = 0;
  const r = trace(s, 140, (f, p, i) => { i.move.z = 1; i.move.x = f > 30 ? -0.35 : 0; if (f === 34) i.press('jump'); if (p.state === 'wallrun') { runFrames++; cls = p.stateClass; } });
  ok(r.seen.has('wallrun') && cls === 'wall' && runFrames > 15, 'Zip Wall Run', `wallrun frames ${runFrames}, camera class ${cls}, states ${[...r.seen].join(',')}`); }
{ // Tilly: a hit during the first 0.35 s of a flip is ignored
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'tilly'); let hit = null;
  s.run(30, (f, p, i) => { if (f === 0) i.press('crouch'); if (f === 4) i.press('jump'); if (f === 10 && p.state === 'backflip') hit = p.hurt(1, { from: new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z + 1) }); });
  ok(hit === false, 'Tilly Tumble: flips dodge hits', `hurt returned ${hit}`); }
{ // Tamsin: a hit from the front is blocked, the next one inside 6 s lands
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'tamsin'); const f = s.p.forward;
  const a = s.p.hurt(1, { from: new THREE.Vector3(s.p.pos.x + f.x * 1.5, s.p.pos.y, s.p.pos.z + f.z * 1.5) }); s.p.iframes = 0;
  const b = s.p.hurt(1, { from: new THREE.Vector3(s.p.pos.x + f.x * 1.5, s.p.pos.y, s.p.pos.z + f.z * 1.5) });
  ok(a === false && b === true, 'Tamsin Brightshield blocks one frontal hit', `first ${a}, second ${b}`); }
{ // Skye: Action standing still calls an updraft that lifts the hero
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'skye');
  const r = trace(s, 150, (f, p, i) => tap(i, 'action', f, 2));
  ok(r.maxY > 4, 'Skye Updraft Call lifts the hero', `apex ${f2(r.maxY)}`); }
{ // Rally: stomps in a row bounce higher
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'rally'); const v = [];
  s.run(40, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 10 || f === 25) { p.bounce(11); v.push(p.vel.y); } });
  ok(v.length === 2 && v[1] > v[0] * 1.1, 'Rally Rebound: chained stomps bounce higher', `bounces ${v.map(f2).join(' -> ')}`); }
{ // Muffin: dough roll lasts longer than Lad's
  const roll = (id) => { const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, id); let n = 0; s.run(90, (f, p, i) => { i.move.z = 1; if (f === 20) { i.press('crouch'); i.press('action'); } if (f === 22) { i.release('crouch'); i.release('action'); } if (p.state === 'roll') n++; }); return n; };
  const a = roll('lad'), b = roll('muffin');
  ok(b > a * 1.3, 'Muffin Dough Roll lasts longer', `roll frames lad ${a}, muffin ${b}`); }
{ // Clover: run off a ledge onto a pool and skip off the surface
  const s = world([P('block', [0, -4, 0], { scale: [30, 1, 30] }), P('water', [0, -3.5, 10], { scale: [6, 3, 8] }), P('block', [0, -2, -2], { scale: [6, 1, 6] })], [0, -1.4, -6]); settle(s, 10); asHero(s, 'clover'); const L = moveLog(s);
  s.run(160, (f, p, i) => { i.move.z = 1; });
  ok(L.includes('hero_puddleSkip'), 'Clover Puddle Skip', `skips ${L.filter((n) => n === 'hero_puddleSkip').length}`); }
{ // Pinna: running over water freezes it underfoot
  const s = world([P('block', [0, -4, 0], { scale: [30, 1, 30] }), P('water', [0, -3.5, 10], { scale: [6, 2.25, 8] }), P('block', [0, -2, -2], { scale: [6, 1, 6] }), P('block', [0, -2, 24], { scale: [6, 1, 4] })], [0, -1.4, -6]); settle(s, 10); asHero(s, 'pinna'); let swam = false;
  s.run(200, (f, p, i) => { i.move.z = 1; if (p.state === 'swim') swam = true; });
  ok(!swam && s.p.pos.z > 20, 'Pinna Frost Skate crosses a pool on ice', `swam ${swam}, z ${f2(s.p.pos.z)}`); }
{ // Sefi: hold Tiptoe still to read the sun; Bruno: pound landing quakes; Dusty: pound on soil digs a coin
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); asHero(s, 'sefi'); const L = moveLog(s);
  s.run(60, (f, p, i) => { if (f === 2) i.press('tiptoe'); });
  const pound = (id, extra) => { const t = world([...flat(), ...extra], [0, 0.05, 0]); settle(t, 10); asHero(t, id); const M = moveLog(t); t.run(80, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 20) { i.release('jump'); i.press('crouch'); } if (f === 22) i.release('crouch'); }); return M; };
  const B = pound('bruno', []), D = pound('dusty', [P('suit_soil_bed', [0, 0, 0])]);
  ok(L.includes('hero_sunRead') && B.includes('hero_bigStomp') && D.includes('hero_prospect'), 'Sefi Sun Read, Bruno Big Stomp, Dusty Prospect', `sefi ${L.includes('hero_sunRead')}, bruno ${B.includes('hero_bigStomp')}, dusty ${D.includes('hero_prospect')}`); }
{ // Kipa: Action in the air whips to a hook ring ahead and flies to it
  const s = world([...flat(), P('suit_hook_ring', [0, 2, 7], { props: { hanging: true } })], [0, 0.05, 0]); settle(s, 10); asHero(s, 'kipa'); const L = moveLog(s);
  const r = trace(s, 90, (f, p, i) => { i.move.z = 0.5; if (f === 0) i.press('jump'); if (f === 14) i.press('action'); if (f === 15) i.release('action'); });
  ok(L.includes('hero_vineWhip') && r.maxZ > 4, 'Kipa Vine Whip', `reach z ${f2(r.maxZ)}, apex ${f2(r.maxY)}`); }

// ---------------------------------------------------------------- 14. W3-10 power suits
console.log('14. power suits');
{ // classic rules: a hit takes the suit off (no heart lost), the next hit costs hearts; 2-hit suits survive the first hit
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); const hurts = []; s.w.ctx.events.on('playerHurt', (e) => hurts.push(e.amount));
  s.p.giveSuit('springtail'); const had = s.p.suit?.id;
  s.p.hurt(1, { from: new THREE.Vector3(0, 0, 1) }); const after = s.p.suit?.id || null; s.run(100); s.p.iframes = 0;
  s.p.hurt(1, { from: new THREE.Vector3(0, 0, 1) });
  s.run(100); s.p.iframes = 0; s.p.giveSuit('gecko', { hits: 2 }); s.p.hurt(1, { from: new THREE.Vector3(0, 0, 1) }); const kept = s.p.suit?.id;
  ok(had === 'springtail' && after === null && hurts[0] === 0 && hurts[1] === 1 && kept === 'gecko', 'suit lost on a hit (classic), 2-hit suits keep it once', `had ${had}, after ${after}, hurt amounts ${hurts.join(',')}, 2-hit kept ${kept}`); }
{ // Springtail: a full coil (1.4 s crouch) jumps far higher than a plain jump
  const apex = (suit) => { const s = world(flat(), [0, 0.05, 0]); settle(s, 10); if (suit) s.p.giveSuit(suit); const r = trace(s, 200, (f, p, i) => { if (suit) { if (f === 0) i.press('crouch'); if (f === 90) { i.release('crouch'); i.press('jump'); } } else if (f === 0) i.press('jump'); }); return r.maxY; };
  const a = apex(null), b = apex('springtail');
  ok(b > a * 2.4, 'Springtail tier-3 coil jump', `plain apex ${f2(a)}, coil apex ${f2(b)}`); }
{ // Gecko: run into a wall -> crawl up it (camera class 'wall')
  const s = world([...flat(), P('block', [0, 0, 5], { scale: [4, 5, 0.5] })], [0, 0.05, 0]); settle(s, 10); s.p.giveSuit('gecko'); let cls = null;
  const r = trace(s, 160, (f, p, i) => { i.move.z = 1; if (p.state === 'wallcrawl') cls = p.stateClass; });
  ok(r.seen.has('wallcrawl') && cls === 'wall' && r.maxY > 3, 'Gecko wall crawl', `apex ${f2(r.maxY)}, class ${cls}`); }
{ // Kite: off a tower, hold jump: flies much further than a plain fall
  const reach = (suit) => { const s = world([P('block', [0, 7, 0], { scale: [2, 1, 2] }), ...flat()], [0, 8.05, 0]); settle(s, 10); if (suit) s.p.giveSuit(suit); let z = null; s.run(400, (f, p, i) => { i.move.z = 1; if (f === 5) i.press('jump'); if (z === null && f > 20 && p.pos.y < 0.3) z = p.pos.z; }); return z ?? 99; };
  const a = reach(null), b = reach('kite');
  ok(b > a * 1.6, 'Kite flight', `touch-down from an 8 m tower: plain ${f2(a)} m, kite ${f2(b)} m`); }
{ // Fizzrocket: hold Action to shake, release to launch; the camera keeps up with the rocket
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); s.p.giveSuit('fizzrocket'); let camMax = 0;
  const r = trace(s, 200, (f, p, i) => { if (f === 2) i.press('action'); if (f === 50) i.release('action'); i.jump.held = f > 40 && f < 80; const cp = s.w.camera?.camera?.position || s.w.camera?.position; if (cp && f > 50) camMax = Math.max(camMax, cp.distanceTo(p.pos)); });
  ok(r.seen.has('rocket') && r.maxY > 6 && camMax < 25, 'Fizzrocket launch (camera keeps up)', `apex ${f2(r.maxY)}, max camera distance ${f2(camMax)}`); }
{ // Orbit: flip gravity under a ceiling -> walk on it
  const s = world([...flat(), P('block', [0, 4, 0], { scale: [8, 1, 8] })], [0, 0.05, 0]); settle(s, 10); s.p.giveSuit('orbit');
  const r = trace(s, 120, (f, p, i) => { tap(i, 'action', f, 4); i.move.z = f > 60 ? 1 : 0; });
  ok(r.seen.has('ceilwalk') && r.maxY > 2.2, 'Orbit flips to the ceiling', `states ${[...r.seen].join(',')}, apex ${f2(r.maxY)}`); }
{ // Pillbug: curl and roll; Nimbus: puff a cloud and stand on it in mid-air
  const s = world(flat(), [0, 0.05, 0]); settle(s, 10); s.p.giveSuit('pillbug');
  const r = trace(s, 120, (f, p, i) => { i.move.z = 1; tap(i, 'action', f, 10); });
  const t = world(flat(), [0, 0.05, 0]); settle(t, 10); t.p.giveSuit('nimbus'); let puffY = null;
  t.run(120, (f, p, i) => { if (f === 0) i.press('jump'); if (f === 24) i.press('action'); if (f === 25) i.release('action'); if (f > 60 && p.grounded && puffY === null && p.pos.y > 1) puffY = p.pos.y; });
  ok(r.seen.has('curl') && s.p.hSpeed > 5 && puffY > 1, 'Pillbug rolls, Nimbus stands on its cloud puff', `curl ${r.seen.has('curl')} speed ${f2(s.p.hSpeed)}, puff floor ${puffY === null ? '-' : f2(puffY)}`); }
{ // determinism with a suit on: the same scripted run twice gives identical positions
  const go = () => { const s = world(flat(), [0, 0.05, 0]); settle(s, 10); s.p.giveSuit('springtail'); s.run(200, (f, p, i) => { i.move.z = f % 50 < 30 ? 1 : -0.5; i.move.x = f % 70 < 20 ? 1 : 0; tap(i, 'jump', f, f - (f % 37), 5); tap(i, 'crouch', f, 140, 30); tap(i, 'action', f, 100); }); return s.p.pos.toArray().map((v) => v.toFixed(5)).join(','); };
  const a = go(), b = go();
  ok(a === b, 'deterministic replay with a suit', a); }

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);

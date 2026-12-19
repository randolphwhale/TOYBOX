// V1-07 Water stream: headless tests for src/water/*, src/parts/water.js, src/systems/tide.js (PLAN3 3.4, CONTRACTS3 section 5).
//   node dev/qa/v1_water.test.mjs [--json]
// Shapes and point queries for every water part, body.water extras (mode, inside, exitNormal, vel, current, air), zones
// (current / whirl / bubble stream / waterfall), rising / draining (API, marks, channel, rule actions), moving water carrying a
// swimmer, the legacy swim working in pools / blobs / tubes, tide hold + air refill, old levels unchanged, restart and dispose
// hygiene, geometry budgets for huge water, no console errors.
import * as THREE from 'three';
import { engine, makeWorld, silence, finish, log, stubInput, setInput } from './lib.mjs';

const E = await engine();
const { waterCollider, sampleWater } = await import('../../src/water/index.js');
const R = await import('../../src/water/render.js');
const { tubePoints, lakePoints, TUBE_PRESETS, LAKE_PRESETS } = await import('../../src/water/presets.js');
let fails = 0, passes = 0; const offenders = [];
const ok = (c, name, info = '') => { if (c) passes++; else { fails++; offenders.push(name + (info ? ' (' + info + ')' : '')); } log(`  ${c ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const near = (a, b, e = 0.05) => Math.abs(a - b) <= e;
const P = (type, pos, scale = [1, 1, 1], props = {}, yaw = 0) => ({ type, pos, rot: 0, yaw, scale, props });
const level = (parts, settings = {}) => ({ version: 1, name: 'water test', settings: { seed: 3, ...settings }, parts: parts.map((p, i) => ({ id: 'q' + i, ...p })) });
const errsAll = [];
function sim(w, secs, dt = 1 / 60, each) { const s = silence(); try { for (let t = 0; t < secs; t += dt) { each?.(t); w.update(dt); } } finally { s.restore(); errsAll.push(...s.errs); } }
async function world(parts, settings) { const s = silence(); let w; try { w = await makeWorld(level(parts, settings)); setInput(w, stubInput()); } finally { s.restore(); errsAll.push(...s.errs); } return w; }

log('collider descs');
{
  const b = waterCollider({ shape: 'box', size: [4, 1, 4] });
  ok(b.shape === 'box' && b.flags.water && b.flags.solid === false && b.flags.waterMode === 'pool' && b.half[0] === 2, 'box desc (pool, non-solid)');
  const s = waterCollider({ shape: 'sphere', radius: 2 });
  ok(s.shape === 'sphere' && s.flags.waterMode === 'blob' && s.radius === 2, 'sphere defaults to blob mode');
  const c = waterCollider({ shape: 'capsule', radius: 2, length: 8, axis: 'x' }); ok(c.shape === 'capsule' && c.axis === 'x', 'capsule (pill) desc');
  const p = waterCollider({ shape: 'poly', poly: lakePoints({ preset: 'star' }), size: [8, 2, 8] }); ok(p.shape === 'poly' && p.poly.length === 10 && p.flags.water, 'poly desc');
  const t = waterCollider({ shape: 'tube', pts: tubePoints({ preset: 'loop' }), radius: 1.5, flowAlong: 4 });
  ok(Array.isArray(t) && t.length > 10 && t.every((d) => d.shape === 'sphere' && Array.isArray(d.flags.current)), 'tube -> sphere chain with flow', t.length + ' spheres');
  const lv = waterCollider({ shape: 'box', liquid: 'lava' }); ok(lv.flags.hazard === 'lava' && !lv.flags.water, 'lava liquid is a hazard volume, not swimmable');
  const fz = waterCollider({ shape: 'box', liquid: 'fizz' }); ok(fz.flags.current?.[1] > 0, 'fizz pushes up');
  ok(TUBE_PRESETS.every((k) => tubePoints({ preset: k }).length >= 2) && LAKE_PRESETS.every((k) => lakePoints({ preset: k }).length >= 3), 'every tube / lake preset makes a shape');
  ok(Math.abs(R.polyArea(lakePoints({ preset: 'crescent' }))) > 5, 'crescent lake has area');
}

log('point queries for every water part');
const W1 = await world([
  P('start', [0, 0, 30]), P('block', [0, -1, 30], [4, 1, 4]),
  P('water', [10, 0, 0], [3, 2, 3], { name: 'pool', marks: 'low=-1, high=1.5' }),
  P('water_round', [30, 0, 0], [1, 1, 2]),
  P('water_poly', [0, -3, -20], [2, 1, 2], { preset: 'lshape', $group: 'lakes' }),
  P('water_blob', [0, 6, 10], [1, 1, 1], { $group: 'blobs' }),
  P('water_blob', [10, 6, 30], [1, 1, 1], { shape: 'pill' }),
  P('water_tube', [-20, 2, 0], [1, 1, 1], { preset: 'arch', span: 12, rise: 4, radius: 1.6, flowAlong: 4 }),
  P('water_sea', [0, -30, 0], [1, 1, 1], { name: 'sea' }),
  P('current', [10, 0, 0], [1, 1, 1], { speed: 5 }),
  P('whirl', [0, -3, -20], [1, 0.67, 1], {}),
  P('bubble_stream', [13, 0, 2], [1, 1, 1], {}),
  P('waterfall', [10, 2, -5], [1, 1, 1], {}),
  P('water', [-40, 0, 0], [1, 1, 1], { liquid: 'goo' }),
]);
const Wt = W1.ctx.water;
{
  ok(Wt.bodies.length === 8 && Wt.zones.length === 4, 'bodies and zones register', `${Wt.bodies.length} bodies, ${Wt.zones.length} zones`);
  let s = Wt.sample(V(10, 1, 0)); ok(s && s.mode === 'pool' && near(s.surfaceY, 2) && near(s.depth, 1) && s.inside, 'box pool: surface 2 (scale y 2), depth');
  ok(s && near(s.current.z, 5, 0.01), 'current zone adds its push inside the pool', JSON.stringify(s?.current));
  ok(!Wt.sample(V(10, 2.5, 0)), 'above the pool: no water');
  ok(!!Wt.sample(V(10, 2.5, 0), null, { above: 1 }), 'above tolerance option');
  ok(!!Wt.sample(V(30, 0.5, 3.5)) && !Wt.sample(V(30, 0.5, 4.5)) && !Wt.sample(V(32.2, 0.5, 0)), 'round pool scaled 1x2 is an oval');
  ok(!!Wt.sample(V(-6, -2, -26)) && !Wt.sample(V(6, -2, 6)), 'L-shaped lake: inside the L, not in the cut-out corner');
  s = Wt.sample(V(0, 6.2, 10)); ok(s && s.mode === 'blob' && s.exitNormal.y < -0.9 && s.dist < 0.3, 'blob near its bottom: exit normal points down', JSON.stringify(s?.exitNormal));
  s = Wt.sample(V(1.9, 8, 10)); ok(s && s.exitNormal.x > 0.9, 'blob side: exit normal outward');
  ok(!Wt.sample(V(0, 5.5, 10)), 'just under a floating blob: dry (no swimming from below)');
  ok(!!Wt.sample(V(13, 8, 30)) && !Wt.sample(V(15, 8, 30)), 'pill blob is 8 m long');
  const tb = Wt.bodies.find((b) => b.part.type === 'water_tube');
  const mid = tb.colliders[(tb.colliders.length / 2) | 0];
  s = Wt.sample(V(mid.cx, mid.cy, mid.cz)); ok(s && s.mode === 'blob' && near(s.dist, 1.6, 0.12), 'tube axis: 1.6 m from the wall (exact chain distance)', s?.dist?.toFixed(3));
  ok(s && Math.hypot(s.current.x, s.current.y, s.current.z) > 3.5, 'tube flow along the path', JSON.stringify(s?.current));
  s = Wt.sample(V(500, -40, -700)); ok(s && s.mode === 'pool' && near(s.surfaceY, -30), 'sea covers the whole level');
  s = Wt.sample(V(13, 1, 2)); ok(s && s.air && s.current.y > 3, 'bubble stream: lifts and gives air');
  s = Wt.sample(V(-3, -1.5, -20)); ok(s && s.current.y < 0 && Math.hypot(s.current.x, s.current.z) > 1, 'whirlpool spins and sucks down', JSON.stringify(s?.current));
  s = Wt.sample(V(-40, 0.5, 0)); ok(s && s.liquid === 'goo' && s.drag > 0.3, 'goo is draggy');
  ok(sampleWater(null, V(0, 0, 0)) === null && sampleWater(W1.ctx, null) === null, 'sampleWater never throws');
}

log('levels: API, marks, rules, channel');
{
  const pool = Wt.find('pool')[0];
  ok(!!pool && near(pool.worldSurface(), 2), 'find by name');
  ok(Wt.mark('pool', 'high', 0) === 1, 'mark high');
  sim(W1, 0.05); ok(near(pool.worldSurface(), 3.5) && near(Wt.sample(V(10, 3.4, 0))?.surfaceY ?? 0, 3.5), 'rose 1.5 m above where it was placed (collider too)');
  Wt.drain('pool', 1); sim(W1, 0.5); const midH = pool.worldSurface();
  ok(midH > 0.3 && midH < 3.2, 'drain takes its time', midH.toFixed(2));
  sim(W1, 1.0); ok(pool.isEmpty && !Wt.sample(V(10, 0.2, 0)) && pool.object3D.visible === false, 'drained: no water, hidden');
  Wt.action({ group: 'pool', value: 'fill', seconds: 0 }); sim(W1, 0.05); ok(near(pool.worldSurface(), 2) && !!Wt.sample(V(10, 1, 0)), 'rule action fill brings it back');
  Wt.action({ group: 'pool', value: -1, seconds: 0 }); sim(W1, 0.05); ok(near(pool.worldSurface(), 1), 'relative metres (value -1)');
  Wt.action({ group: 'pool', value: 'next', seconds: 0 }); sim(W1, 0.05); ok(near(pool.worldSurface(), 2), 'next mark up (low -> placed)');
  Wt.action({ group: 'pool', y: 4, seconds: 0 }); sim(W1, 0.05); ok(near(pool.worldSurface(), 4), 'absolute y');
  pool.onRuleAction('drain', { seconds: 0 }); sim(W1, 0.05); ok(pool.isEmpty, 'onRuleAction drain');
  Wt.fill('pool', 0); sim(W1, 0.05);
  ok(Wt.setLevel('lakes', -2.5, 0) === 1, 'setLevel by $group'); sim(W1, 0.05);
  ok(near(Wt.sample(V(-6, -2.8, -26))?.surfaceY ?? 0, -2.5) && !Wt.sample(V(-6, -2.2, -26)), 'lake lowered to y -2.5');
  const blob = Wt.find('blobs')[0]; Wt.drain('blobs', 0); sim(W1, 0.05);
  ok(!Wt.sample(V(0, 8, 10)), 'drained blob evaporates'); Wt.fill('blobs', 0.5); sim(W1, 0.25);
  const kHalf = blob.level; sim(W1, 0.4); ok(kHalf > 0.2 && kHalf < 0.8 && !!Wt.sample(V(0, 8, 10)) && near(blob.level, 1), 'blob refills (grows from its centre)', kHalf.toFixed(2));
  const sea = Wt.find('sea')[0]; Wt.setLevel('sea', -20, 0); sim(W1, 0.05); ok(near(Wt.sample(V(300, -25, 300))?.surfaceY ?? 0, -20), 'sea level raised by setLevel');
  // real rule card through ctx.rules (Rules stream) when available
  if (W1.ctx.rules?.compile && W1.ctx.rules?.run) {
    Wt.fill('pool', 0); sim(W1, 0.05);
    const r = W1.ctx.rules.run({ do: 'waterLevel', group: 'pool', value: 'high', seconds: 0 });
    sim(W1, 0.1); ok(near(pool.worldSurface(), 3.5), 'ctx.rules.run waterLevel -> pool high', 'run=' + r);
    W1.ctx.rules.run({ do: 'drain', group: 'pool', seconds: 0 }); sim(W1, 0.1); ok(pool.isEmpty, 'ctx.rules.run drain');
    Wt.fill('pool', 0); sim(W1, 0.05);
  }
  void sea;
}
{
  const w = await world([P('start', [0, 0, 20]), P('water', [0, 0, 0], [2, 2, 2], { channel: 'B', onLevel: 'drain', levelTime: 0.5 })]);
  const W = w.ctx.water, b = W.bodies[0];
  sim(w, 0.1); ok(near(b.worldSurface(), 2), 'channel off: as placed');
  w.signals.set('B', true); sim(w, 1); ok(b.isEmpty, 'channel on: drains');
  w.signals.set('B', false); sim(w, 1); ok(near(b.worldSurface(), 2), 'channel off again: refills');
  w.dispose();
}

log('moving water, swimming (legacy swim until swim.js), currents');
{
  const w = await world([P('start', [0, 0, 0]), P('block', [0, -1, 0], [10, 1, 10]), P('water', [0, 0, -8], [3, 1.5, 3]), P('water_blob', [20, 4, 0], [1.5, 1.5, 1.5]), P('current', [0, 0, -8], [1.5, 0.5, 1.5], { speed: 4 })]);
  const p = w.player, W = w.ctx.water;
  p.pos.set(0, 1.2, -8); p.vel.set(0, -2, 0); sim(w, 1.2);
  ok(p.state === 'swim', 'hero swims in a pool', p.state);
  ok(p.body.water && p.body.water.mode === 'pool' && p.body.water.current && 'exitNormal' in p.body.water, 'body.water carries mode / exitNormal / current');
  const z0 = p.pos.z; sim(w, 1); ok(p.pos.z - z0 > 1.5, 'current pushes the swimming hero', (p.pos.z - z0).toFixed(2));
  // blob: drop in, then move the blob sideways 3 m/s and check the hero rides along
  const blob = W.bodies.find((b) => b.part.type === 'water_blob');
  p.pos.set(20, 6, 0); p.vel.set(0, 0, 0); sim(w, 0.8);
  ok(p.state === 'swim', 'hero swims inside a floating blob', p.state);
  ok(p.body.water?.mode === 'blob', 'body.water.mode = blob');
  const x0 = p.pos.x, bx0 = blob.pos.x;
  sim(w, 1.5, 1 / 60, () => blob.setPose(V(blob.pos.x + 3 / 60, blob.pos.y, blob.pos.z)));
  const carried = p.pos.x - x0, moved = blob.pos.x - bx0;
  ok(Math.abs(carried - moved) < 0.8 && p.state === 'swim', 'moving blob carries the swimmer', `blob ${moved.toFixed(2)} hero ${carried.toFixed(2)}`);
  const s = W.sample(V(blob.pos.x, blob.pos.y + 3, blob.pos.z)); ok(s && near(s.vel.x, 3, 0.4), 'sample reports the blob velocity', s?.vel?.x?.toFixed(2));
  ok(p.body.water && near(p.body.water.vel.x, 3, 0.5), 'body.water.vel = blob velocity', p.body.water?.vel?.x?.toFixed(2));
  ok(p.water?.mode === 'blob' || p.water === undefined, 'swim.js (when installed) sees blob mode through ctx.water.sample', String(p.water?.mode));
  w.dispose();
}
{
  // blob to blob: from inside one floating blob, jump near its boundary toward the next (4 m gap) and land swimming in it
  const w = await world([P('start', [0, 0, 20]), P('water_blob', [0, 5, 0], [1, 1, 1]), P('water_blob', [8, 5, 0], [1, 1, 1])]);
  const p = w.player, inp = w.input;
  p.pos.set(0.6, 6.2, 0); p.vel.set(0, 0, 0); sim(w, 0.4);
  const inA = p.state === 'swim';
  let reached = false, maxX = 0;
  sim(w, 2.0, 1 / 60, (t) => {
    inp.move.x = -1; inp.move.z = 0; // toward +x (camera-relative in swim.js: the start camera looks along +z here)
    const near = p.pos.x > 1.2; inp.jump.pressed = near && t < 1.0 && p.pos.x < 2.2; inp.jump.held = inp.jump.pressed;
    maxX = Math.max(maxX, p.pos.x); if (p.pos.x > 6.2 && p.state === 'swim') reached = true;
  });
  inp.move.x = 0;
  ok(inA, 'starts swimming in blob A');
  ok(reached, 'leaps from blob A into blob B across a 4 m gap (swims in B)', `max x ${maxX.toFixed(2)}, state ${p.state}`);
  w.dispose();
}
{
  // $motion on water (Motion stream): a blob orbiting / sliding along a path moves its collider and carries the swimmer
  const w = await world([P('start', [0, 0, 20]), P('water_blob', [0, 5, 0], [1.2, 1.2, 1.2], { $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], mode: 'pingpong', speed: 2.5 } }),
    P('water_round', [0, 0, -20], [2, 1, 2], { $motion: { kind: 'bob', amp: 1.5, period: 4 } })]);
  const blob = w.ctx.water.bodies.find((b) => b.part.type === 'water_blob'), p = w.player;
  ok(!!blob.mover, 'water accepts $motion (mover attached)');
  p.pos.set(0, 6.4, 0); p.vel.set(0, 0, 0); sim(w, 0.3);
  const x0 = p.pos.x, b0 = blob.pos.x; sim(w, 1.5);
  const s = w.ctx.water.sample(V(blob.pos.x, blob.pos.y + 2.4, blob.pos.z));
  ok(blob.pos.x - b0 > 2.5 && s && s.vel.x > 1 && s.vel.x < 5, 'blob slides along its path (eased); sample.vel follows it', `moved ${(blob.pos.x - b0).toFixed(2)} vel ${s?.vel?.x?.toFixed(2)}`);
  ok(p.state === 'swim' && Math.abs((p.pos.x - x0) - (blob.pos.x - b0)) < 1, 'swimmer rides the moving blob', `hero ${(p.pos.x - x0).toFixed(2)}`);
  const rp = w.ctx.water.bodies.find((b) => b.part.type === 'water_round'); const y0 = rp.worldSurface(); sim(w, 1);
  ok(Math.abs(rp.worldSurface() - y0) > 0.3, 'bobbing pool: its surface moves with it', `${y0.toFixed(2)} -> ${rp.worldSurface().toFixed(2)}`);
  w.dispose();
}
{
  // tube: the hero can swim inside a floating tube
  const w = await world([P('start', [0, 0, 20]), P('water_tube', [0, 3, 0], [1, 1, 1], { preset: 'straight', span: 16, rise: 0, radius: 2 })]);
  const p = w.player; p.pos.set(0, 4, 0); p.vel.set(0, 0, 0); sim(w, 0.8);
  ok(p.state === 'swim', 'hero swims in a tube', p.state);
  w.dispose();
}

log('tide (kept working), hold, air');
{
  const w = await world([P('start', [0, 0, 0]), P('block', [0, -1, 0], [10, 1, 10]), P('bubble_stream', [6, -6, 0], [1, 2, 1])], { tide: { low: -2, high: 2, period: 20 }, air: true });
  const T = w.ctx.tide;
  ok(T.active && near(T.level, -2), 'tide active at low');
  sim(w, 5); ok(T.level > -1 && T.level < 2, 'tide rises', T.level.toFixed(2));
  T.hold(-4, 0.5); sim(w, 1); ok(near(T.level, -4, 0.05) && T.force === 'hold', 'tide.hold parks the sea', T.level.toFixed(2));
  ok(w.ctx.water.setLevel(null, 1, 0.5) >= 1, 'ctx.water.setLevel(null) drives the tide too'); sim(w, 1.5); ok(near(T.level, 1, 0.05), 'tide at 1');
  T.hold(null); sim(w, 0.5); ok(T.force == null, 'released back to its cycle');
  ok(!!w.ctx.water.sample(V(6, -3, 0))?.air, 'bubble stream under the tide gives air');
  w.dispose();
}

log('old levels, restart, dispose, budgets');
{
  const def = E.registry.getDef('water');
  const cs = def.colliders({ type: 'water', props: {}, scale: [1, 1, 1] });
  ok(cs.length === 1 && cs[0].shape === 'box' && cs[0].half[0] === 2 && cs[0].h === 1 && cs[0].flags.water, 'old "water" part: same 4x1x4 water box');
  const wf = E.registry.getDef('waterfall'); ok(!!wf && wf.size.join() === '2,4,0.6', 'old "waterfall" keeps its id and size');
  for (const id of ['water', 'water_round', 'water_blob', 'water_tube', 'water_poly', 'water_sea', 'current', 'whirl', 'bubble_stream', 'waterfall']) {
    const d = E.registry.getDef(id);
    const textOk = d && d.label && d.description && Object.values(d.props || {}).every((p) => p.label && p.tip);
    ok(!!textOk, `def ${id}: label, description, prop labels + tips`);
  }
  // huge water stays cheap to draw
  const tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n; };
  const huge = def.buildMesh({ type: 'water', props: {}, scale: [500, 4, 500], pos: [0, 0, 0] }, E.kit);
  const sea = E.registry.getDef('water_sea').buildMesh({ type: 'water_sea', props: {}, scale: [1, 1, 1] }, E.kit);
  const lake = E.registry.getDef('water_poly').buildMesh({ type: 'water_poly', props: { preset: 'star' }, scale: [80, 1, 80] }, E.kit);
  ok(tris(huge) < 40000 && tris(sea) < 20000 && tris(lake) < 40000, 'distance-capped tessellation: 2 km pool / sea / huge lake stay under budget', `${tris(huge)} / ${tris(sea)} / ${tris(lake)}`);
  const small = def.buildMesh({ type: 'water', props: {}, scale: [0.5, 1, 0.5] }, E.kit); ok(tris(small) >= 200, 'small pools still tessellated for the swell');
  // polygon surface stays inside its outline
  const pts = lakePoints({ preset: 'lshape' }), g = R.polySurface(pts, 1, 1), pa = g.attributes.position; let outside = 0;
  for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2); const cx = (pa.getX(a) + pa.getX(b) + pa.getX(c)) / 3, cz = (pa.getZ(a) + pa.getZ(b) + pa.getZ(c)) / 3; if (!R.polyContains(pts, cx, cz) && R.polyNearest(pts, cx, cz) > 0.05) outside++; }
  ok(outside === 0, 'lake surface triangles stay inside the outline', outside + ' outside');
  // restart re-registers, dispose restores the collision hook
  const hook0 = W1.col.onWater;
  const s = silence(); try { W1.restart(); } finally { s.restore(); errsAll.push(...s.errs); }
  ok(W1.ctx.water.bodies.length === 8 && W1.ctx.water.zones.length === 4 && W1.ctx.water !== Wt, 'restart: fresh water system, bodies and zones re-registered', W1.ctx.water.bodies.length + '');
  ok(W1.col.onWater !== hook0 && typeof W1.col.onWater === 'function', 'restart: hook re-installed once');
  sim(W1, 0.2);
  const s2 = silence(); try { W1.dispose(); } finally { s2.restore(); errsAll.push(...s2.errs); }
  ok(Wt.bodies.length === 0, 'dispose clears the old system');
}
ok(errsAll.length === 0, 'no console errors', errsAll.slice(0, 3).join(' | '));
log(`\n${passes} passed, ${fails} failed`);
finish({ name: 'v1_water', status: fails ? 'FAIL' : 'PASS', summary: `${passes} passed, ${fails} failed`, metrics: { passes, fails }, offenders });

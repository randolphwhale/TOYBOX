// V1-05 Motion: unit + headless World tests for src/motion/* and src/parts/motion_parts.js.
// Run: node dev/qa/v1_motion.test.mjs [--json] [filter]
import * as THREE from 'three';
import { finish, FILTER, silence, log } from './lib.mjs';
const { makePath } = await import('../../src/motion/Path.js');
const { samplePose, normalizeMotion, legacyMotion } = await import('../../src/motion/Mover.js');
const { trackPathOf } = await import('../../src/motion/tracks.js');
const s0 = silence();
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
s0.restore();

let pass = 0, fail = 0, skip = 0; const offenders = [];
const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const arr = (v) => (Array.isArray(v) ? v : [v.x, v.y, v.z]);
const fmt = (v) => arr(v).map((x) => (+x).toFixed(2)).join(',');
async function T(name, fn) {
  if (FILTER && !name.toLowerCase().includes(FILTER.toLowerCase())) return;
  const s = silence(); let r;
  try { r = await fn(); } catch (e) { r = { ok: false, msg: 'THROW ' + (e.stack || e).split('\n').slice(0, 3).join(' | ') }; }
  s.restore();
  if (r && r.skip) { skip++; log('  SKIP ' + name + '  (' + r.skip + ')'); return; }
  const ok = r === true || (r && r.ok); const msg = r && r.msg ? '  (' + r.msg + ')' : '';
  if (ok) { pass++; log('  PASS ' + name + msg); } else { fail++; offenders.push(name + msg); log('  FAIL ' + name + msg); }
}
const ok = (cond, msg) => ({ ok: !!cond, msg });

// ------------------------------------------------------------------ world helpers
const P = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props });
const FLOOR = [P('floor', 'ground_slab', [0, -1, 0], {}, { scale: [12, 1, 12] })];
function mkWorld(parts, settings = {}) {
  return new World({ version: 1, name: 'motion-test', settings: { killY: -40, ...settings }, parts: [P('s', 'start', [0, 0.2, -30]), ...FLOOR, ...parts] },
    { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } });
}
const run = (w, frames, dt = 1 / 60) => { for (let i = 0; i < frames; i++) w.update(dt); };
const posOf = (w, id) => { const e = w.byId.get(id); return e ? [e.pos.x, e.pos.y, e.pos.z] : null; };
const playerWorks = (() => { let okp = null; return () => { if (okp !== null) return okp; const s = silence(); let errs = 0; try { const w = mkWorld([]); run(w, 30); errs = s.errs.filter((e) => e.includes('[player]')).length; okp = errs === 0 && w.player && Math.abs(w.player.pos.y - 0) < 0.6; w.dispose(); } catch (e) { okp = false; } s.restore(); return okp; }; })();

log('Path');
await T('line path: exact length, node arc lengths, clamp', () => {
  const p = makePath({ pts: [[0, 0, 0], [3, 0, 0], [3, 4, 0]] });
  const a = p.at(4), b = p.at(-2), c = p.at(99);
  return ok(near(p.length, 7) && near(p.nodeS[1], 3) && near(a.y, 1) && near(b.x, 0) && near(c.y, 4) && p.segmentAt(3.5) === 1, `L=${p.length}`);
});
await T('closed path wraps and closes back to node 0', () => {
  const p = makePath({ pts: [[0, 0, 0], [4, 0, 0], [4, 0, 4], [0, 0, 4]], closed: true });
  const a = p.at(17), b = p.at(1), m = p.at(-1);
  return ok(near(p.length, 16) && near(a.x, b.x) && near(a.z, b.z) && near(m.x, 0) && near(m.z, 1) && p.nodeS.length === 4, `L=${p.length}`);
});
await T('smooth path: passes through control points, constant speed (<2% step spread)', () => {
  const pts = [[0, 0, 0], [5, 0, 2], [9, 2, -3], [14, 0, 0], [18, 1, 6]];
  const p = makePath({ pts, curve: 'smooth' });
  const thru = pts.every((q, i) => d3(arr(p.at(p.nodeS[i])), q) < 0.02);
  const n = 200; const steps = []; let prev = p.at(0);
  for (let i = 1; i <= n; i++) { const q = p.at((i / n) * p.length); steps.push(d3(arr(q), arr(prev))); prev = q; }
  const mean = steps.reduce((x, y) => x + y) / n, spread = (Math.max(...steps) - Math.min(...steps)) / mean;
  return ok(thru && spread < 0.02, `spread ${(spread * 100).toFixed(2)}%, L ${p.length.toFixed(2)}`);
});
await T('round path: fillet length = straight - 2t + r*sweep; tangents continuous', () => {
  const p = makePath({ pts: [[0, 0, 0], [10, 0, 0], [10, 0, 10]], curve: 'round', radius: 2 });
  const expect = 20 - 4 + Math.PI; let maxTurn = 0; let pt = p.tangentAt(0);
  for (let i = 1; i <= 400; i++) { const t = p.tangentAt((i / 400) * p.length); maxTurn = Math.max(maxTurn, Math.acos(Math.min(1, t.x * pt.x + t.y * pt.y + t.z * pt.z))); pt = t; }
  return ok(near(p.length, expect, 0.01) && maxTurn < 0.1, `L ${p.length.toFixed(3)} vs ${expect.toFixed(3)}, max step turn ${maxTurn.toFixed(3)}`);
});
await T('nearest / degenerate / duplicates / nodes defaults / sample / bounds', () => {
  const p = makePath({ pts: [[0, 0, 0], [0, 0, 0], [0, 0, 10]], nodes: [{ wait: 2 }, {}, { speedMul: 3, signal: 'B' }] });
  const n = p.nearest([1, 5, 4]); const one = makePath({ pts: [[1, 2, 3]] }); const s = p.sample(1); const b = p.bounds();
  return ok(near(p.length, 10) && p.nodes.length === 2 && p.nodes[0].wait === 2 && p.nodes[1].signal === 'B' && near(n.s, 4) && one.length === 0 && one.at(5).y === 2 && s.length === 11 && b.max[2] === 10, `nodes ${JSON.stringify(p.nodes)}`);
});
await T('curvature sign: left turn positive, right turn negative', () => {
  const r = makePath({ pts: [[0, 0, 0], [10, 0, 0], [10, 0, 10]], curve: 'round', radius: 3 }); // +X then +Z = right turn (seen from above, -Z up)
  const l = makePath({ pts: [[0, 0, 0], [10, 0, 0], [10, 0, -10]], curve: 'round', radius: 3 });
  return ok(r.curvatureAt(r.nodeS[1]) < 0 && l.curvatureAt(l.nodeS[1]) > 0, `${r.curvatureAt(r.nodeS[1]).toFixed(3)} / ${l.curvatureAt(l.nodeS[1]).toFixed(3)}`);
});
await T('path_track presets build valid world paths (every shape, rotated part)', () => {
  const shapes = ['circle', 'oval', 'square', 'line', 'figure8', 'zigzag', 'wave', 'helix'];
  const bad = shapes.filter((sh) => { const p = trackPathOf({ type: 'path_track', pos: [5, 1, 5], rot: 1, props: { shape: sh, length: 10, width: 6, rise: 2 } }); const a = p.at(0); return !(p.length > 5) || d3([a.x, a.y, a.z], [5, 1, 5]) > 0.05; });
  const custom = trackPathOf({ type: 'path_track', pos: [0, 0, 0], props: { shape: 'custom', closed: false, curve: 'line', $path: { pts: [[0, 0, 0], [0, 0, 8]] } } });
  return ok(!bad.length && near(custom.length, 8), bad.join(','));
});

log('Evaluator (samplePose)');
await T('line defaults: 6 m forward, smooth ping-pong, 3 m/s, 0.5 s end pauses', () => {
  const at = (t) => samplePose({ kind: 'line' }, t, { pos: [0, 0, 0], yaw: Math.PI / 2 }).pos; // facing +X
  return ok(near(at(0)[0], 0) && near(at(1)[0], 3) && near(at(2)[0], 6) && near(at(2.4)[0], 6) && near(at(3.5)[0], 3) && near(at(5)[0], 0) && near(samplePose({ kind: 'line' }, 0, {}).cycle, 5), `x(1)=${at(1)[0]}`);
});
await T('period timing: whole cycle incl. waits takes period', () => {
  const sp = { kind: 'path', pts: [[0, 0, 0], [10, 0, 0]], period: 6, pause: 1, ease: 'linear' };
  const c = samplePose(sp, 0, {}).cycle; const p1 = samplePose(sp, 2, {}).pos[0], p2 = samplePose(sp, 2.9, {}).pos[0], p3 = samplePose(sp, 4, {}).pos[0];
  return ok(near(c, 6) && near(p1, 10) && near(p2, 10) && near(p3, 5) && near(samplePose(sp, 6, {}).pos[0], 0), `cycle ${c}, x(2) ${p1} x(4) ${p3}`);
});
await T('node wait / speedMul / once clamp', () => {
  const sp = { kind: 'path', pts: [[0, 0, 0], [4, 0, 0], [8, 0, 0]], nodes: [{}, { wait: 1, speedMul: 2 }, {}], speed: 4, mode: 'once' };
  const x = (t) => samplePose(sp, t, {}).pos[0];
  return ok(near(x(1), 4) && near(x(1.9), 4) && near(x(2.25), 6) && near(x(2.5), 8) && near(x(50), 8), `x(2.25)=${x(2.25)}`);
});
await T('phase offsets a cycle; delay holds at start', () => {
  const a = samplePose({ kind: 'line', pause: 0, ease: 'linear', phase: 0.25 }, 0, {}).pos[2], b = samplePose({ kind: 'line', delay: 2, pause: 0, ease: 'linear' }, 1.5, {}).pos[2];
  return ok(near(a, 3) && near(b, 0), `${a} ${b}`);
});
await T('orbit starts on the circle (centre ahead), radius kept, period', () => {
  const ps = [0, 1, 2, 3].map((t) => samplePose({ kind: 'orbit', radius: 3, period: 4 }, t, { pos: [1, 0, 1], yaw: 0 }).pos);
  const c = [1, 0, 4]; const rOk = ps.every((p) => near(d3(p, c), 3, 1e-6));
  return ok(rOk && d3(ps[0], [1, 0, 1]) < 1e-6 && d3(ps[2], [1, 0, 7]) < 1e-6, ps.map(fmt).join(' '));
});
await T('pivot: hinge rotation moves the origin on an arc and tilts', () => {
  const r = samplePose({ kind: 'pivot', angle: 90, pivot: [0, 0, 1], time: 1, pause: 0, ease: 'linear', mode: 'once' }, 1, { pos: [0, 0, 0], yaw: 0 });
  return ok(d3(r.pos, [0, 1, 1]) < 1e-6 && r.tilt && near(Math.abs(r.tilt[0]), Math.SQRT1_2, 1e-6), fmt(r.pos));
});
await T('spin/bob/swing/wave shapes', () => {
  const sp = samplePose({ kind: 'spin', period: 4 }, 1, { yaw: 0 }); const bb = samplePose({ kind: 'bob', amp: 0.5, period: 2 }, 0.5, {});
  const sw = samplePose({ kind: 'swing', amp: 45, period: 4, radius: 3 }, 1, {}); const wv = samplePose({ kind: 'wave', amp: 1, wavelength: 4, speed: 2, ease: 'linear' }, 0.5, {});
  return ok(near(sp.yaw, Math.PI / 2) && near(bb.pos[1], 0.5) && near(sw.pos[1], 3 - 3 * Math.cos(Math.PI / 4)) && near(wv.pos[1], 1) && near(wv.pos[2], 1), `${sp.yaw.toFixed(3)} ${bb.pos[1]} ${fmt(sw.pos)} ${fmt(wv.pos)}`);
});
await T('follow orientation faces travel and turns round during end pauses', () => {
  const sp = { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], orient: 'follow' };
  const y0 = samplePose(sp, 0.5, {}).yaw, yw = samplePose(sp, 2.3, {}).yaw;
  return ok(near(y0, Math.PI / 2) && near(Math.abs(yw), Math.PI / 2) && yw < 0, `${y0.toFixed(2)} -> ${yw.toFixed(2)}`);
});
await T('normalizeMotion fills defaults, keeps unknown keys, never throws', () => {
  const a = normalizeMotion(null), b = normalizeMotion({ kind: 'nope', mode: 'x', speed: 'abc', custom: 7 }), c = normalizeMotion({ kind: 'path', pts: [[0, 0, 0], [1, 0, 0]], closed: true });
  return ok(a.kind === 'line' && a.mode === 'pingpong' && b.kind === 'line' && b.speed === 3 && b.custom === 7 && c.mode === 'loop' && normalizeMotion({ kind: 'pivot', channel: 'A' }).mode === 'onSignal');
});
await T('legacyMotion maps moving_platform / elevator / signal_platform props', () => {
  const a = legacyMotion({ type: 'moving_platform', rot: 1, props: { offset: [0, 0, 5], speed: 2, pause: 1 } });
  const b = legacyMotion({ type: 'elevator', props: {} }), c = legacyMotion({ type: 'signal_platform', props: { channel: 'C', inverted: true } });
  return ok(a.kind === 'line' && near(a.pts[1][0], 5) && a.pause === 1 && b.startOn === 'touch' && b.mode === 'once' && near(b.pts[1][1], 8) && c.mode === 'onSignal' && c.channel === 'C' && c.invert, JSON.stringify(a.pts));
});

log('World: moving things');
await T('platform (block) on a line: pose matches the evaluator, collider follows, carries collider velocity', () => {
  const w = mkWorld([P('plat', 'block', [0, 3, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], ease: 'linear', pause: 0 } })]);
  run(w, 60); const p = posOf(w, 'plat'); const e = w.byId.get('plat'); const c = e.colliders[0];
  const g = w.col.groundAt(p[0], p[2], 10, 20); const exp = samplePose({ kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], ease: 'linear', pause: 0 }, w.ctx.time, { pos: [0, 3, 0] }).pos;
  w.dispose();
  return ok(d3(p, exp) < 1e-6 && near(p[0], 3, 0.06) && g && g.collider === c && near(c.vel.x, 3, 0.05), `pos ${fmt(p)} exp ${fmt(exp)} vel ${c.vel.x.toFixed(2)}`);
});
await T('coin on an orbit moves and can still be collected', () => {
  const w = mkWorld([P('coin', 'coin', [4, 0.5, 4], { $motion: { kind: 'orbit', radius: 2, period: 4 } })]);
  run(w, 60); const p = posOf(w, 'coin'); const moved = d3(p, [4, 0.5, 4]) > 1.5;
  const pl = w.player; pl.pos.set(p[0], p[1], p[2]); if (pl.vel) pl.vel.set(0, 0, 0);
  run(w, 2); const got = w.game.coins; w.dispose();
  return ok(moved && got === 1, `pos ${fmt(p)} coins ${got}`);
});
await T('walker enemy walks a square route on the ground (rail ground, physics on, think off)', () => {
  const route = { kind: 'path', pts: [[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6]], closed: true, curve: 'line', speed: 2 };
  const w = mkWorld([P('en', 'enemy_walker', [-3, 0, -3], { $motion: route })]);
  const e = w.byId.get('en'); let maxErr = 0, minY = 9;
  for (let f = 0; f < 720; f++) { w.update(1 / 60); if (f > 60) { const t = e.mover._target; maxErr = Math.max(maxErr, Math.hypot(t[0] - e.pos.x, t[2] - e.pos.z)); minY = Math.min(minY, e.pos.y); } }
  const r = e.mover.rail; const alive = e.alive !== false; w.dispose();
  return ok(r === 'ground' && alive && maxErr < 0.6 && minY > -0.2, `rail ${r} maxErr ${maxErr.toFixed(2)} minY ${minY.toFixed(2)}`);
});
await T('enemy on a vertical route flies (kinematic, no gravity) and faces travel', () => {
  const w = mkWorld([P('en', 'enemy_spiky', [0, 1, 0], { $motion: { kind: 'path', pts: [[0, 0, 0], [0, 4, 0], [4, 4, 0]], speed: 2 } })]);
  run(w, 150); const e = w.byId.get('en'); const p = posOf(w, 'en'); const r = e.mover.rail;
  const exp = e.mover._target; w.dispose();
  return ok(r === 'fly' && d3(p, exp) < 1e-6 && p[1] > 3.5, `rail ${r} pos ${fmt(p)}`);
});
await T('enemy knocked off its route: route waits (leash) and the enemy walks back', () => {
  const w = mkWorld([P('en', 'enemy_walker', [-3, 0, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], speed: 2, rail: 'ground' } })]);
  run(w, 30); const e = w.byId.get('en'); e.pos.z += 6; w.ctx.world._refreshOwner(e); const c0 = e.mover.clock; run(w, 10); const held = near(e.mover.clock, c0, 1e-9);
  run(w, 240); const back = Math.abs(e.pos.z) < 0.6; w.dispose();
  return ok(held && back, `held ${held} z ${e.pos.z.toFixed(2)}`);
});
await T('hazard (spikes) on a line: hazard collider moves with it', () => {
  const w = mkWorld([P('sp', 'spikes', [0, 0, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 6]], speed: 3, ease: 'linear', pause: 0 } })]);
  const e = w.byId.get('sp'); const hz = e.colliders.find((c) => c.flags.hazard) || e.colliders[0]; const z0 = hz.cz;
  run(w, 60); const z1 = hz.cz; w.dispose();
  return ok(hz && near(z1 - z0, 3, 0.1), `collider z ${z0.toFixed(2)} -> ${z1.toFixed(2)}`);
});
await T('saw and other self-animating hazards compose with motion (home shifted)', () => {
  const w = mkWorld([P('saw', 'saw', [0, 0.5, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], speed: 4, ease: 'linear', pause: 0 } }), P('fb', 'fire_bar', [0, 0.5, 8], { $motion: { kind: 'bob', amp: 1, period: 2 } })]);
  run(w, 60); const s = posOf(w, 'saw'), f = posOf(w, 'fb'); run(w, 30); const f2 = posOf(w, 'fb'); w.dispose();
  return ok(near(s[0], 4, 0.1) && Math.abs(f[1] - f2[1]) > 0.5, `saw ${fmt(s)} firebar y ${f[1].toFixed(2)} -> ${f2[1].toFixed(2)}`);
});
await T('water body moves: water collider follows and reports body velocity', () => {
  const w = mkWorld([P('wat', 'water', [0, 4, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], speed: 2, ease: 'linear', pause: 0 } })]);
  const e = w.byId.get('wat'); const c = e.colliders.find((k) => k.flags.water) || e.colliders[0]; const x0 = c.cx;
  run(w, 90); const x1 = c.cx; const vx = c.vel.x; const mv = e.motionVel?.x; const bv = e.velW ? e.velW.x : vx; w.dispose();
  // body velocity: collider vel (World) or the water body's own velW (src/water/body.js shadows World's _lp; see HOOKS3) or mover.vel
  return ok(c && c.flags.water && near(x1 - x0, 3, 0.1) && (near(vx, 2, 0.05) || near(bv, 2, 0.05)) && near(mv, 2, 0.05), `water x ${x0.toFixed(2)} -> ${x1.toFixed(2)} collider vel ${vx.toFixed(2)} body vel ${(+bv).toFixed(2)} mover vel ${mv?.toFixed(2)}`);
});
await T('legacy moving_platform + $motion: $motion replaces the built-in offset motion', () => {
  const w = mkWorld([P('mp', 'moving_platform', [0, 2, 0], { offset: [0, 0, 6], $motion: { kind: 'bob', amp: 1, period: 2 } })]);
  run(w, 30); const p = posOf(w, 'mp'); w.dispose();
  return ok(near(p[2], 0, 1e-6) && near(p[1], 3, 0.02), fmt(p));
});
await T('spawned entity with props.$motion is attached', () => {
  const w = mkWorld([]); run(w, 1); const e = w.ctx.spawn('coin', { pos: [2, 1, 2], props: { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 3, 0]], ease: 'linear', pause: 0 } } });
  run(w, 31); const m = e?.mover; const y = e?.pos.y; w.dispose();
  return ok(m && y > 2, `y ${y}`);
});
await T('$hidden mover is paused until it appears', () => {
  const w = mkWorld([P('b', 'block', [0, 3, 0], { $hidden: true, $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], ease: 'linear', pause: 0, sync: false } })]);
  run(w, 60); const p0 = posOf(w, 'b'); w.setEntityActive(w.byId.get('b'), true, { fx: false }); run(w, 60); const p1 = posOf(w, 'b'); w.dispose();
  return ok(near(p0[0], 0) && near(p1[0], 3, 0.06), `${fmt(p0)} -> ${fmt(p1)}`);
});

log('World: tracks, rings, groups');
await T('path_track spawns N riders spread evenly, all riding the track', () => {
  const w = mkWorld([P('tr', 'path_track', [0, 2, 0], { name: 'Loop', shape: 'circle', length: 10, rider: 'coin', riders: 5, speed: 2 })]);
  run(w, 3); const riders = w.entities.filter((e) => e.spawned && e.part.type === 'coin'); const path = w.ctx.motion.track('Loop');
  const ss = riders.map((e) => path.nearest(e.pos).s).sort((a, b) => a - b); const gaps = ss.map((s, i) => ((ss[(i + 1) % ss.length] - s + path.length) % path.length));
  const even = gaps.every((g) => near(g, path.length / 5, 0.15)); const onTrack = riders.every((e) => path.nearest(e.pos).dist < 0.05);
  const s1 = riders.map((e) => [e.pos.x, e.pos.y, e.pos.z]); run(w, 60); const movedAll = riders.every((e, i) => d3(s1[i], [e.pos.x, e.pos.y, e.pos.z]) > 1.5);
  const grp = riders.every((e) => (e.part.props.$group || []).includes('Loop')); w.dispose();
  return ok(riders.length === 5 && even && onTrack && movedAll && grp, `n ${riders.length} gaps ${gaps.map((g) => g.toFixed(2)).join(',')}`);
});
await T('placed followers ($motion.track) are spread in placement order; track settings inherited', () => {
  const parts = [P('tr', 'path_track', [0, 1, 0], { name: 'Ring', shape: 'circle', length: 8, speed: 1.5, orient: 'follow' })];
  for (let i = 0; i < 4; i++) parts.push(P('c' + i, 'block', [i, 1, 0], { $motion: { track: 'Ring' } }));
  const w = mkWorld(parts); run(w, 2); const path = w.ctx.motion.track('Ring');
  const ss = [0, 1, 2, 3].map((i) => path.nearest(w.byId.get('c' + i).pos).s).sort((a, b) => a - b);
  const gaps = ss.map((s, i) => ((ss[(i + 1) % 4] - s + path.length) % path.length)); const sp = w.byId.get('c0').mover.spec; w.dispose();
  return ok(gaps.every((g) => near(g, path.length / 4, 0.1)) && sp.speed === 1.5 && sp.orient === 'follow' && sp.mode === 'loop', `gaps ${gaps.map((g) => g.toFixed(2)).join(',')}`);
});
await T('rider_ring: riders orbit the centre at the radius (flat and upright)', () => {
  const w = mkWorld([P('rr', 'rider_ring', [0, 0, 0], { rider: 'coin', count: 6, radius: 3, period: 6, lift: 1 }), P('rw', 'rider_ring', [0, 0, 20], { rider: 'block', count: 4, radius: 4, period: 8, layout: 'upright', lift: 0 })]);
  run(w, 2); const flat = w.entities.filter((e) => e.spawned && e.part.type === 'coin'), up = w.entities.filter((e) => e.spawned && e.part.type === 'block');
  let bad = 0; for (let f = 0; f < 120; f++) { w.update(1 / 60); for (const e of flat) if (!near(Math.hypot(e.pos.x, e.pos.z), 3, 0.02) || !near(e.pos.y, 1, 0.02)) bad++; for (const e of up) if (!near(Math.hypot(e.pos.y - 4, e.pos.z - 20), 4, 0.02)) bad++; }
  w.dispose();
  return ok(flat.length === 6 && up.length === 4 && bad === 0, `flat ${flat.length} up ${up.length} bad ${bad}`);
});
await T('group rigid mover: motion_anchor spins a group as one piece (distances kept, yaw follows)', () => {
  const w = mkWorld([P('a', 'motion_anchor', [0, 2, 0], { kind: 'spin', period: 4, $group: 'ship' }), P('b1', 'block', [3, 2, 0], { $group: 'ship' }), P('b2', 'block', [0, 2, 5], { $group: 'ship' })]);
  run(w, 60); const b1 = posOf(w, 'b1'), b2 = posOf(w, 'b2'); const y1 = w.byId.get('b1').yaw; const m = w.byId.get('a').mover; w.dispose();
  return ok(m && m.followers.length === 2 && near(Math.hypot(b1[0], b1[2]), 3, 1e-3) && near(d3(b1, b2), Math.hypot(3, 5), 1e-3) && near(y1, Math.PI / 2, 0.03) && near(b1[2], -3, 0.06), `b1 ${fmt(b1)} b2 ${fmt(b2)} yaw ${y1.toFixed(2)}`);
});
await T('group rigid convoy on a track: followers keep their offsets; own $motion composes on top', () => {
  const w = mkWorld([P('tr', 'path_track', [0, 3, 0], { name: 'Sky', shape: 'line', length: 20, speed: 2, mode: 'pingpong' }),
    P('hull', 'block', [0, 3, 0], { $group: 'conv', $motion: { track: 'Sky', rigid: true, ease: 'linear', pause: 0 } }), P('deck', 'block', [0, 4, 2], { $group: 'conv' }), P('coin', 'coin', [0, 5, 0], { $group: 'conv', $motion: { kind: 'bob', amp: 0.5, period: 1 } })]);
  run(w, 90); const h = posOf(w, 'hull'), d = posOf(w, 'deck'), c = posOf(w, 'coin'); w.dispose();
  return ok(near(h[2], 3, 0.1) && d3([d[0] - h[0], d[1] - h[1], d[2] - h[2]], [0, 1, 2]) < 1e-6 && near(c[2], h[2], 1e-6) && Math.abs(c[1] - 5) < 0.6, `hull ${fmt(h)} deck ${fmt(d)} coin ${fmt(c)}`);
});
await T('pivot kind folds a group about a hinge (crease line)', () => {
  const w = mkWorld([P('a', 'block', [0, 0, 0], { $group: 'flap', $motion: { kind: 'pivot', angle: 90, axis: 'x', pivot: [0, 0, 0], time: 1, mode: 'once', ease: 'linear', pause: 0, rigid: true } }), P('f', 'block', [0, 0, 4], { $group: 'flap' })]);
  run(w, 70); const f = posOf(w, 'f'); const tq = w.byId.get('f')._motionTilt?.quaternion.x ?? 0; w.dispose();
  return ok(d3(f, [0, -4, 0]) < 1e-3 && Math.abs(tq) > 0.6, `follower ${fmt(f)} (rotation about +X takes +Z to -Y)`);
});

log('World: control, events, determinism');
await T('startOn touch: idle until the hero stands on it', () => {
  const w = mkWorld([P('b', 'block', [0, 2, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], startOn: 'touch', ease: 'linear', pause: 0 } })]);
  run(w, 60); const p0 = posOf(w, 'b'); const e = w.byId.get('b'); const pl = w.player;
  pl.groundCollider = e.colliders[0]; pl.grounded = true; if (pl.body) { pl.body.groundCollider = e.colliders[0]; pl.body.grounded = true; }
  e.mover.update(0); pl.groundCollider = null; if (pl.body) pl.body.groundCollider = null;
  run(w, 60); const p1 = posOf(w, 'b'); w.dispose();
  return ok(near(p0[0], 0) && p1[0] > 2.5, `${fmt(p0)} -> ${fmt(p1)}`);
});
await T('onSignal: goes to the far end while the channel is ON, back while OFF; gating freezes loops', () => {
  const w = mkWorld([P('d', 'block', [0, 2, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 4, 0]], mode: 'onSignal', channel: 'B', speed: 4, pause: 0 } }), P('g', 'block', [8, 2, 0], { $motion: { kind: 'spin', period: 2, channel: 'C' } })]);
  run(w, 30); const a = posOf(w, 'd')[1]; w.signals.set('B', true); run(w, 90); const b = posOf(w, 'd')[1]; w.signals.set('B', false); run(w, 90); const c = posOf(w, 'd')[1];
  const y0 = w.byId.get('g').yaw; run(w, 30); const y1 = w.byId.get('g').yaw; w.signals.set('C', true); run(w, 30); const y2 = w.byId.get('g').yaw; w.dispose();
  return ok(near(a, 2) && near(b, 6, 0.01) && near(c, 2, 0.01) && y0 === y1 && Math.abs(y2 - y1) > 0.5, `y ${a} ${b.toFixed(2)} ${c.toFixed(2)} spin ${y1.toFixed(2)}->${y2.toFixed(2)}`);
});
await T('node signals pulse their channel and moverArrived events fire (with group)', () => {
  const w = mkWorld([P('b', 'block', [0, 2, 0], { $group: 'lift', $motion: { kind: 'path', pts: [[0, 0, 0], [0, 0, 3], [0, 0, 6]], nodes: [{}, { signal: 'D', name: 'mid' }, {}], speed: 3, mode: 'once' } })]);
  const seen = []; let pulses = 0; w.signals.subscribe((ch, on) => { if (ch === 'D' && on) pulses++; }); w.events.on?.('moverArrived', (p) => seen.push(p.name + ':' + p.group + ':' + p.end));
  run(w, 150); w.dispose();
  return ok(pulses === 1 && seen.includes('mid:lift:false') && seen.includes(':lift:true'), `pulses ${pulses} events ${seen.join(' ')}`);
});
await T('ctx.motion group ops: stop / start / reverse / setSpeed / reset return counts and act', () => {
  const mot = { kind: 'line', pts: [[0, 0, 0], [12, 0, 0]], ease: 'linear', pause: 0, speed: 2 };
  const w = mkWorld([P('a', 'block', [0, 2, 0], { $group: 'g1', $motion: mot }), P('b', 'block', [0, 2, 6], { $group: ['g1', 'g2'], $motion: mot }), P('c', 'coin', [0, 1, 9], { $motion: { kind: 'bob' } })]);
  const M = w.ctx.motion; run(w, 60);
  const n1 = M.stop('g1'); const x0 = posOf(w, 'a')[0]; run(w, 30); const x1 = posOf(w, 'a')[0];
  const n2 = M.start('g1'); M.setSpeed('g2', 2); run(w, 30); const xa = posOf(w, 'a')[0], xb = posOf(w, 'b')[0];
  const n3 = M.reverse('g2'); run(w, 30); const xb2 = posOf(w, 'b')[0]; const n4 = M.stop('#coin'); const n5 = M.reset(''); w.dispose();
  return ok(n1 === 2 && near(x0, x1) && n2 === 2 && near(xa - x1, 1, 0.05) && near(xb - x1, 2, 0.05) && n3 === 1 && xb2 < xb && n4 === 1 && n5 === 3, `a ${xa.toFixed(2)} b ${xb.toFixed(2)} -> ${xb2.toFixed(2)}`);
});
await T('rule verbs: entity.onRuleAction motionStart works for startOn rule', () => {
  const w = mkWorld([P('b', 'block', [0, 2, 0], { $group: 'bridge', $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], startOn: 'rule', ease: 'linear', pause: 0 } })]);
  run(w, 30); const p0 = posOf(w, 'b')[0]; const r = w.byId.get('b').onRuleAction('motionStart', {}, w.ctx); run(w, 30); const p1 = posOf(w, 'b')[0]; w.dispose();
  return ok(near(p0, 0) && r && near(p1, 1.5, 0.06), `${p0} -> ${p1}`);
});
await T('deterministic: same dt sequence -> identical poses; restart reproduces the run', () => {
  const parts = () => [P('a', 'block', [0, 2, 0], { $motion: { kind: 'path', pts: [[0, 0, 0], [5, 1, 0], [5, 0, 5]], curve: 'smooth', speed: 2.3, nodes: [{}, { wait: 0.4 }, {}] } }), P('en', 'enemy_walker', [-4, 0, 4], { $motion: { kind: 'line', pts: [[0, 0, 0], [5, 0, 0]] } }), P('r', 'rider_ring', [0, 0, -8], { rider: 'coin', count: 3 }), P('o', 'coin', [3, 1, -3], { $motion: { kind: 'orbit', period: 3.3, phase: 0.2 } })];
  const dts = []; for (let i = 0; i < 300; i++) dts.push(1 / 60 + ((i * 7919) % 13) / 2000);
  const snap = (w) => w.entities.filter((e) => e.mover).map((e) => fmt(e.pos)).join('|');
  const w1 = mkWorld(parts()), w2 = mkWorld(parts()); for (const d of dts) { w1.update(d); w2.update(d); } const s1 = snap(w1), s2 = snap(w2);
  w1.restart(); for (const d of dts) w1.update(d); const s3 = snap(w1); w1.dispose(); w2.dispose();
  return ok(s1 === s2 && s1 === s3 && s1.length > 20, s1 === s2 ? (s1 === s3 ? '' : 'restart differs') : 'worlds differ');
});
await T('hero rides a moving platform (carry through World collider velocity)', () => {
  if (!playerWorks()) return { skip: 'player controller currently erroring in the shared tree (not a motion file)' };
  const w = mkWorld([P('plat', 'block', [0, 3, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [8, 0, 0]], speed: 2, ease: 'linear', pause: 0 } })]);
  const e = w.byId.get('plat'); const pl = w.player; run(w, 1); const top = w.col.groundAt(e.pos.x, e.pos.z, 20, 30);
  pl.pos.set(e.pos.x, top.y + 0.02, e.pos.z); pl.vel.set(0, 0, 0); run(w, 20); const rel0 = pl.pos.x - e.pos.x; run(w, 120); const rel1 = pl.pos.x - e.pos.x; const g = pl.groundCollider?.owner === e; w.dispose();
  return ok(g && Math.abs(rel1 - rel0) < 0.1, `rel ${rel0.toFixed(2)} -> ${rel1.toFixed(2)} grounded on platform ${g}`);
});

finish({ name: 'v1_motion', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed, ${skip} skipped`, metrics: { pass, fail, skip }, offenders });

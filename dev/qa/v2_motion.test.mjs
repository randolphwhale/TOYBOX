// V2-04 Motion tool: headless tests for the editor-side motion helpers (src/editor/tools/motionTool.js) and the
// PathMover migration onto src/motion (src/parts/contraptions.js).
// Run: node dev/qa/v2_motion.test.mjs [--json] [filter]
import * as THREE from 'three';
import { finish, FILTER, silence, log } from './lib.mjs';
const s0 = silence();
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');
const MT = await import('../../src/editor/tools/motionTool.js');
const { legacyMotion } = await import('../../src/motion/Mover.js');
s0.restore();

let pass = 0, fail = 0, skip = 0; const offenders = [];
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
const def = (t) => registry.getDef(t);
const P = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: o.rot || 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props });
const withDefaults = (p) => { const d = def(p.type); const props = {}; for (const [k, s] of Object.entries(d?.props || {})) props[k] = s && typeof s === 'object' && 'default' in s ? structuredClone(s.default) : s; return { ...p, props: { ...props, ...p.props } }; };
const LVL = (parts) => ({ version: 1, name: 'v2-motion', settings: { killY: -40 }, parts: [P('s', 'start', [0, 0.2, -30]), P('floor', 'ground_slab', [0, -1, 0], {}, { scale: [12, 1, 12] }), ...parts.map(withDefaults)] });
function mkWorld(level) {
  return new World(structuredClone(level), { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} } });
}
const run = (w, frames, dt = 1 / 60) => { for (let i = 0; i < frames; i++) w.update(dt); };
const posOf = (w, id) => { const e = w.byId.get(id); return e ? [e.pos.x, e.pos.y, e.pos.z] : null; };
// apply a plan the way the editor commits it
function applyPlan(level, plan) {
  const parts = level.parts.map((p) => {
    const q = plan.patch.find((x) => x.id === p.id); if (!q) return p;
    const props = { ...p.props }; for (const [k, v] of Object.entries(q.props || {})) { if (v === undefined) delete props[k]; else props[k] = v; }
    return { ...p, props, pos: q.pos || p.pos };
  });
  let n = 0; for (const a of plan.add || []) parts.push({ ...a, id: a.id || 'add' + n++ });
  return { ...level, parts };
}
// the editor preview (evaluatorFor + poseAt at time t) vs the running game after t seconds
function previewVsGame(level, ids, t = 2.5) {
  const w = mkWorld(level); const t0 = w.ctx.time || 0; run(w, Math.round(t * 60));
  const tt = (w.ctx.time || 0) - t0; let worst = 0, who = '';
  const cache = new Map(); const layout = MT.trackLayout(level, cache);
  for (const id of ids) {
    const p = level.parts.find((q) => q.id === id); const en = MT.evaluatorFor(p, level, { cache, layout, def: def(p.type) });
    const pv = MT.poseAt(en, tt + t0, {}).pos; const g = posOf(w, id); const d = d3(pv, g);
    if (d > worst) { worst = d; who = id + ' preview ' + fmt(pv) + ' game ' + fmt(g); }
  }
  w.dispose(); return { worst, who };
}

log('Presets and kinds');
await T('every preset gives a valid spec on a platform, a coin, an enemy, a hazard and water', () => {
  const types = ['grass_block', 'coin', 'enemy_walker', 'spikes', 'water'];
  let bad = [];
  for (const type of types) for (const pr of MT.PRESETS) {
    if (pr.draw) continue; const part = withDefaults(P('x', type, [0, 0, 0]));
    const s = MT.presetSpec(pr.id, part, def(type)); if (!s || !s.kind) { bad.push(type + ':' + pr.id); continue; }
    const lvl = LVL([{ ...part, props: { ...part.props, $motion: s } }]); const info = MT.motionInfo(lvl.parts.at(-1), lvl, { def: def(type) });
    if (!info || !(info.T > 0) || !Number.isFinite(info.T) || info.traj.length < 2) bad.push(type + ':' + pr.id + ' T=' + info?.T);
  }
  return ok(bad.length === 0, bad.length ? bad.slice(0, 5).join(' ') : `${types.length} types x ${MT.PRESETS.length - 1} presets`);
});
await T('enemies walking a path face where they go; a swinging block stays level', () => {
  const a = MT.presetSpec('square', P('e', 'enemy_walker', [0, 0, 0]), def('enemy_walker'));
  const b = MT.presetSpec('swing', P('b', 'grass_block', [0, 0, 0]), def('grass_block'));
  return ok(a.orient === 'follow' && b.orient === 'keep', `walker ${a.orient}, block ${b.orient}`);
});
await T('convertKind keeps timing / starts / phase and the line keeps its ends', () => {
  const part = P('a', 'grass_block', [0, 0, 0]);
  const s = { kind: 'path', pts: [[0, 0, 0], [4, 0, 0], [4, 0, 6]], speed: 5, phase: 0.25, startOn: 'touch', delay: 1 };
  const l = MT.convertKind(s, 'line', part, def('grass_block')); const o = MT.convertKind(s, 'orbit', part, def('grass_block'));
  return ok(l.kind === 'line' && l.pts.length === 2 && d3(l.pts[1], [4, 0, 6]) < 1e-6 && l.phase === 0.25 && l.startOn === 'touch' && o.kind === 'orbit' && o.delay === 1, JSON.stringify(l));
});
await T('legacyPatch writes $motion and clears old platform props (plain parts keep theirs)', () => {
  const lp = withDefaults(P('m', 'moving_platform', [0, 0, 0])); const patch = MT.legacyPatch(lp, { kind: 'bob' });
  const cp = MT.legacyPatch(withDefaults(P('c', 'coin', [0, 0, 0], { speed: 9 })), { kind: 'bob' });
  return ok(patch.$motion.kind === 'bob' && 'offset' in patch && patch.offset === undefined && !('speed' in cp), Object.keys(patch).join(','));
});

log('Preview matches the game');
await T('preview pose == game pose for line / orbit / bob / swing / spin / path on mixed parts', () => {
  const parts = [
    P('a', 'grass_block', [0, 2, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 6]], speed: 3, pause: 0.5 } }),
    P('b', 'coin', [4, 2, 0], { $motion: { kind: 'orbit', radius: 2, period: 3 } }),
    P('c', 'spikes', [-4, 2, 0], { $motion: { kind: 'bob', amp: 1, period: 2 } }),
    P('d', 'grass_block', [0, 6, 6], { $motion: { kind: 'swing', amp: 45, period: 3, radius: 3, orient: 'keep' } }),
    P('e', 'grass_block', [6, 2, 6], { $motion: { kind: 'path', pts: [[0, 0, 0], [3, 0, 0], [3, 2, 3], [0, 0, 3]], closed: true, speed: 2.5, curve: 'smooth' } }),
  ];
  const r = previewVsGame(LVL(parts), ['a', 'b', 'c', 'd', 'e'], 2.3);
  return ok(r.worst < 0.05, `worst ${r.worst.toFixed(3)} m ${r.who}`);
});
await T('share a path: track + 3 riders, editor start poses = game positions after 0 s and 3 s', () => {
  let lvl = LVL([
    P('a', 'grass_block', [0, 2, 0], { $motion: { kind: 'path', pts: [[0, 0, 0], [8, 0, 0], [8, 0, 8], [0, 0, 8]], closed: true, speed: 3 } }),
    P('b', 'grass_block', [3, 2, 10]), P('c', 'coin', [-3, 2, 4]), P('d', 'enemy_walker', [9, 0, 9]),
  ]);
  let n = 0; const plan = MT.planShare(lvl, 'a', ['b', 'c', 'd'], { defOf: def, newId: () => 'trk' + n++ });
  if (!plan || plan.add.length !== 1) return ok(false, 'no plan');
  lvl = applyPlan(lvl, plan);
  const riders = ['a', 'b', 'c', 'd'].map((id) => lvl.parts.find((p) => p.id === id));
  const allTrack = riders.every((p) => p.props.$motion.track === plan.name);
  const phases = riders.map((p) => p.props.$motion.phase).sort();
  const r0 = previewVsGame(lvl, ['a', 'b', 'c'], 1 / 60); const r1 = previewVsGame(lvl, ['a', 'b', 'c'], 3);
  return ok(allTrack && phases.join() === '0,0.25,0.5,0.75' && r0.worst < 0.08 && r1.worst < 0.08, `phases ${phases}, worst ${r0.worst.toFixed(3)} / ${r1.worst.toFixed(3)} ${r1.who}`);
});
await T('distribute 5 along a line: one shared track, evenly spaced phases, all move', () => {
  let lvl = LVL([P('a', 'grass_block', [0, 2, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [10, 0, 0]], speed: 3 } })]);
  let n = 0; const plan = MT.planDistribute(lvl, 'a', 5, { defOf: def, newId: () => 'n' + n++ });
  lvl = applyPlan(lvl, plan);
  const riders = lvl.parts.filter((p) => p.props?.$motion?.track === plan.name);
  const xs = riders.map((p) => p.pos[0]).sort((x, y) => x - y);
  const gaps = xs.slice(1).map((x, i) => x - xs[i]); const even = Math.max(...gaps) - Math.min(...gaps) < 0.2;
  const r = previewVsGame(lvl, riders.map((p) => p.id), 1.7);
  return ok(riders.length === 5 && even && r.worst < 0.08, `riders ${riders.length}, x ${xs.map((x) => x.toFixed(1))}, worst ${r.worst.toFixed(3)}`);
});
await T('distribute 4 round an orbit: copies keep the same centre (WYSIWYG)', () => {
  let lvl = LVL([P('a', 'coin', [0, 2, 0], { $motion: { kind: 'orbit', radius: 3, period: 4 } })]);
  let n = 0; const plan = MT.planDistribute(lvl, 'a', 4, { defOf: def, newId: () => 'o' + n++ });
  lvl = applyPlan(lvl, plan);
  const ids = lvl.parts.filter((p) => p.type === 'coin').map((p) => p.id);
  const r = previewVsGame(lvl, ids, 1.1);
  return ok(ids.length === 4 && r.worst < 0.05, `coins ${ids.length}, worst ${r.worst.toFixed(3)} ${r.who}`);
});
await T('stagger fans phases left to right; evenly = i/n', () => {
  const lvl = LVL(['a', 'b', 'c', 'd'].map((id, i) => P(id, 'grass_block', [i * 4, 2, 0], { $motion: { kind: 'bob', amp: 1, period: 2 } })));
  const plan = MT.planStagger(lvl, ['c', 'a', 'd', 'b'], 1);
  const ph = ['a', 'b', 'c', 'd'].map((id) => plan.patch.find((q) => q.id === id).props.$motion.phase);
  return ok(ph.join() === '0,0.25,0.5,0.75', ph.join());
});
await T('group mover: leader carries the others rigidly in the game', () => {
  let lvl = LVL([P('a', 'grass_block', [0, 2, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], speed: 3, pause: 0 } }), P('b', 'coin', [0, 3.5, 0]), P('c', 'spikes', [1, 2.5, 0])]);
  const plan = MT.planGroupMove(lvl, ['a', 'b', 'c']); lvl = applyPlan(lvl, plan);
  const w = mkWorld(lvl); run(w, 60);
  const a = posOf(w, 'a'), b = posOf(w, 'b'), c = posOf(w, 'c'); w.dispose();
  const rel = d3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [0, 1.5, 0]) + d3([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [1, 0.5, 0]);
  return ok(plan.leader === 'a' && a[0] > 1 && rel < 0.05, `a ${fmt(a)} b ${fmt(b)} c ${fmt(c)} rel err ${rel.toFixed(3)}`);
});
await T('startOn touch / once preview loops with a rest instead of freezing', () => {
  const lvl = LVL([P('a', 'grass_block', [0, 2, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 4, 0]], speed: 4, mode: 'once' } })]);
  const en = MT.evaluatorFor(lvl.parts.at(-1), lvl, { def: def('grass_block') });
  const y = (t) => MT.poseAt(en, t, {}).pos[1];
  return ok(Math.abs(y(0) - 2) < 1e-3 && Math.abs(y(1.1) - 6) < 1e-3 && Math.abs(y(en.T + 1.2 + 0.0001) - 2) < 0.01, `T ${en.T.toFixed(2)} y ${y(0).toFixed(2)} ${y(1.1).toFixed(2)} ${y(en.T + 1.2).toFixed(2)}`);
});

log('PathMover on src/motion (old levels)');
const legacy = (type, props = {}) => LVL([P('m', type, [0, 0, 0], props)]);
await T('moving_platform pingpong: same route, waits at home first, reaches the far end', () => {
  const w = mkWorld(legacy('moving_platform', { offset: [0, 0, 6], speed: 3, pause: 0.6 }));
  run(w, 30); const early = posOf(w, 'm'); run(w, 120); const far = posOf(w, 'm'); const m = w.byId.get('m'); const hasMover = !!m.mover; w.dispose();
  return ok(hasMover && Math.abs(early[2]) < 0.01 && Math.abs(far[2] - 6) < 0.05, `0.5 s ${fmt(early)}, 2.5 s ${fmt(far)}`);
});
await T('moving_platform loop: circles through home and the offset point', () => {
  const w = mkWorld(legacy('moving_platform', { offset: [0, 0, 6], speed: 3, mode: 'loop' })); let maxZ = -9, minD = 9;
  for (let i = 0; i < 480; i++) { w.update(1 / 60); const p = posOf(w, 'm'); maxZ = Math.max(maxZ, p[2]); minD = Math.min(minD, Math.hypot(p[0], p[2])); }
  w.dispose(); return ok(Math.abs(maxZ - 6) < 0.05 && minD < 0.05, `max z ${maxZ.toFixed(2)}, min dist to home ${minD.toFixed(3)}`);
});
await T('moving_platform rotated (rot 1) keeps the offset in its own frame', () => {
  const lvl = LVL([{ ...P('m', 'moving_platform', [0, 0, 0], { offset: [0, 0, 6], speed: 6, pause: 0 }), rot: 1 }]);
  const exp = legacyMotion(lvl.parts.at(-1)).pts[1];
  const w = mkWorld(lvl); run(w, 60); const p = posOf(w, 'm'); w.dispose();
  return ok(d3(p, exp) < 0.05, `at 1 s ${fmt(p)} expected ${fmt(exp)}`);
});
await T('signal_platform moves while its channel is on and comes home when off', () => {
  const w = mkWorld(legacy('signal_platform', { channel: 'B', offset: [0, 0, 6], speed: 6 }));
  run(w, 30); const idle = posOf(w, 'm');
  w.ctx.signals.set ? w.ctx.signals.set('B', true) : w.ctx.signals.pulse('B'); run(w, 90); const on = posOf(w, 'm');
  if (w.ctx.signals.set) w.ctx.signals.set('B', false); run(w, 120); const off = posOf(w, 'm'); w.dispose();
  return ok(Math.abs(idle[2]) < 0.01 && Math.abs(on[2] - 6) < 0.05 && Math.abs(off[2]) < 0.05, `idle ${fmt(idle)} on ${fmt(on)} off ${fmt(off)}`);
});
await T('elevator: stand on it -> rides up, step off -> comes back down after a rest', () => {
  const w = mkWorld(legacy('elevator', { offset: [0, 6, 0], speed: 4 })); const m = w.byId.get('m');
  run(w, 30); const rest = posOf(w, 'm');
  m.standing = () => true; let f = 0; while (f++ < 400 && posOf(w, 'm')[1] < 5.999) w.update(1 / 60); const top = posOf(w, 'm'); const upT = f / 60;
  m.standing = () => false; run(w, 60); const wait = posOf(w, 'm'); run(w, 300); const back = posOf(w, 'm'); w.dispose();
  return ok(Math.abs(rest[1]) < 0.01 && Math.abs(top[1] - 6) < 0.05 && upT > 1.5 && upT < 2.3 && Math.abs(wait[1] - 6) < 0.05 && Math.abs(back[1]) < 0.05, `rest ${rest[1].toFixed(2)} top ${top[1].toFixed(2)} after ${upT.toFixed(2)} s idle ${wait[1].toFixed(2)} back ${back[1].toFixed(2)}`);
});
await T('moving_platform startOnStep waits until touched', () => {
  const w = mkWorld(legacy('moving_platform', { offset: [6, 0, 0], speed: 6, startOnStep: true })); const m = w.byId.get('m');
  run(w, 90); const before = posOf(w, 'm');
  const p = w.player; if (!p) { w.dispose(); return { skip: 'no player' }; }
  p.teleport ? p.teleport([0, 0.8, 0]) : p.pos.set(0, 0.8, 0); run(w, 120); const after = posOf(w, 'm'); w.dispose();
  return ok(Math.abs(before[0]) < 0.01 && after[0] > 1, `before ${fmt(before)} after ${fmt(after)}`);
});
await T('platform given a $motion by the tool moves only by it (no double motion)', () => {
  const w = mkWorld(legacy('moving_platform', { offset: [0, 0, 6], $motion: { kind: 'bob', amp: 1, period: 2 } }));
  let maxH = 0, maxY = 0; for (let i = 0; i < 180; i++) { w.update(1 / 60); const p = posOf(w, 'm'); maxH = Math.max(maxH, Math.hypot(p[0], p[2])); maxY = Math.max(maxY, p[1]); }
  w.dispose(); return ok(maxH < 1e-3 && Math.abs(maxY - 1) < 0.02, `horizontal drift ${maxH.toFixed(4)}, max y ${maxY.toFixed(2)}`);
});
await T('legacy mover visuals: gears roll while moving', () => {
  const w = mkWorld(legacy('moving_platform', { offset: [0, 0, 6], speed: 3, pause: 0 })); const m = w.byId.get('m');
  const g = (m.refs.gears || [])[0]; const r0 = g ? g.rotation.z : 0; run(w, 60); const r1 = g ? g.rotation.z : 0; w.dispose();
  return ok(g && Math.abs(r1 - r0) > 0.5 && m.moving, `gear turned ${(r1 - r0).toFixed(2)} rad`);
});

finish({ name: 'v2_motion', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed, ${skip} skipped`, metrics: { pass, fail, skip }, offenders });

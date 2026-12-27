// 2D Paths: the line's own maths; Lad on a bent, crossing path that is nothing but Path Land (he keeps to it, to his own strand at the
// crossing, and to a steady run); its two kinds of end; and pieces that stay on their path when it is bent, pulled out, turned round,
// renamed, undone. Run: node dev/qa/successor/paths2d.test.mjs
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
const { bandOf, makeBand } = await import('../../../src/motion/Band.js');
const { keepBands, poseOn } = await import('../../../src/editor/bands/keep.js');
const { LevelStore } = await import('../../../src/core/LevelStore.js');
const { PatchParts, AddParts, History, xform } = await import('../../../src/editor/History.js');
let bad = 0; const check = (name, ok, info = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (info !== '' ? '  (' + info + ')' : '')); if (!ok) bad++; };
const DEG = Math.PI / 180, part = (id, type, pos, props = {}, o = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...o });

// ---- the line
for (const [name, spec] of [['smooth', { pts: [[0, 0], [14, 0], [24, -9], [38, -9]] }], ['round', { pts: [[0, 0], [20, 0], [20, 20], [40, 20]], curve: 'round', radius: 5 }], ['joined', { pts: [[0, 0], [20, 0], [20, 20], [0, 20]], closed: true }]]) {
  const b = makeBand(spec); let worst = 0, turn = 0;
  for (let s = 0; s < b.length; s += 0.37) { const p = b.pos(s, 1.2), q = b.nearest(p.x, p.z, s, 3); worst = Math.max(worst, Math.abs(b.delta(q.s, s)), Math.abs(q.side - 1.2)); turn = Math.max(turn, Math.abs(b.heading(s + 0.2) - b.heading(s))); }
  check(`${name} line: a spot beside it is found again`, worst < 0.12, worst.toFixed(3)); check(`${name} line: its heading never jumps`, turn < 0.3, turn.toFixed(2));
}

// ---- Lad on it: out, round and back over itself at 6 m
const pts = [[0, 0], [20, 0], [34, -4], [42, -16], [34, -28], [20, -28], [12, -16], [20, -2], [34, 12], [54, 14]], path = (o = {}) => part('path', 'vw_path', [0, 0, 0], { name: 'Path', ends: 'open', $path: { pts: pts.map((p) => [p[0], 0, p[1]]) }, ...o });
const band = bandOf(path()), over = band.strands(23, 1, 6).map((q) => q.s).sort((a, b) => a - b), high = over[1] - 22;
const land = (id, s0, s1, y, rise = 0) => { const s = (s0 + s1) / 2, q = poseOn(band, { s, land: true }); return part(id, 'vw_path_land', [q.pos[0], y - 2, q.pos[1]], { rise, $band: { ...band.spec, s, path: 'Path' } }, { yaw: q.deg, scale: [(s1 - s0) / 8, 1, 1] }); };
check('the test path crosses itself', over.length === 2, over.map((s) => s.toFixed(0)).join(' and '));
const ground = [land('a', 0, high - 30, 0), land('b', high - 30, high, 0, 6), land('c', high, band.length, 6)];
async function play(o, seconds, hz = 60, more = []) {
  const w = await makeWorld({ version: 1, name: 't', settings: { killY: -20, timeLimit: 0 }, parts: [path(o), part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), ...ground, ...more] }), k = stubInput(); setInput(w, k); k.flipView ||= { pressed: false, held: false };
  const v = w.ctx.kits.view, p = w.player, r = { w, v, p, off: 0, slow: 99, back: 0, s: 0, turn: 0 }; let yaw = null;
  for (let t = 0; t < seconds * hz; t++) {
    k.move.x = 1; k.move.z = 0; w.update(1 / hz); const h = v.band.hold; if (!h) { if (r.s > band.length - 3) break; continue; }
    r.off = Math.max(r.off, Math.abs(band.nearest(p.pos.x, p.pos.z, h.s).side)); if (t > hz && h.s < band.length - 3) r.slow = Math.min(r.slow, Math.hypot(p.vel.x, p.vel.z)); r.back = Math.min(r.back, h.s - r.s); r.s = h.s;
    if (yaw != null && t > hz) r.turn = Math.max(r.turn, Math.abs(v.band.yaw - yaw) * hz / DEG); yaw = v.band.yaw;
  }
  return r;
}
for (const hz of [30, 60, 120]) {
  const r = await play({}, 22, hz); check(`${hz} Hz: he runs the whole path, over the crossing, and off its open end into 3D`, r.s > band.length - 1.5 && !r.v.band.hold, `${r.s.toFixed(0)} of ${band.length.toFixed(0)} m`);
  check(`${hz} Hz: he keeps to the line`, r.off < 0.06, r.off.toFixed(3) + ' m'); check(`${hz} Hz: no bend slows him`, r.slow > 6, r.slow.toFixed(1) + ' m/s'); check(`${hz} Hz: he never changes strand`, r.back > -0.5, r.back.toFixed(2)); check(`${hz} Hz: the camera swings, never jumps`, r.turn < 140, r.turn.toFixed(0) + ' deg/s');
}
{ const r = await play({ ends: 'wall' }, 24); check('a closed end stops him', !!r.v.band.hold && r.s > band.length - 1.5 && r.s <= band.length + 0.05 && r.p.pos.y > 5, r.s.toFixed(1)); }
{ const r = await play({}, 6, 60, [part('foe', 'enemy_walker', [band.pos(40).x, 0.1, band.pos(40).z], { patrol: 4 })]), e = r.w.entities.find((x) => x.part?.id === 'foe'); check('a foe standing on it walks along it', !!e?._band && Math.abs(band.nearest(e.pos.x, e.pos.z, e._band.s).side) < 0.3); }

// ---- he swaps to 3D, walks off beside the path and dies there: back at the checkpoint he is on the path again, and so is the camera
{
  const cp = band.pos(12), w = await makeWorld({ version: 1, name: 't', settings: { killY: -20, timeLimit: 0 }, parts: [path({ flip: true }), part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), ...ground, part('cp', 'checkpoint', [cp.x, 0, cp.z]),
    part('yard', 'terrain_block', [12, -2, 9], {}, { scale: [3, 1, 2] })] }), k = stubInput(); setInput(w, k); k.flipView ||= {};
  const v = w.ctx.kits.view, p = w.player, run = (n) => { for (let i = 0; i < n; i++) w.update(1 / 60); }, put = (x, y, z) => { p.pos.set(x, y, z); p.vel.set(0, 0, 0); }, shown = () => w.ctx.camera.rig.hints().some((h) => h.source === 'view');
  run(30); put(cp.x, 0.05, cp.z); run(30); check('the checkpoint is reached in 2D', !!w.game.checkpoint && v.state().kind === 'side' && shown());
  k.flipView.pressed = true; run(1); k.flipView.pressed = false; run(40); check('swapped to 3D', v.state().kind === 'free' && !shown());
  for (let i = 0; i < 20; i++) { p.pos.z += 0.4; run(1); } p.pos.y = -30; run(400);
  check('after dying in 3D he and the camera are back in 2D', !p.dead && v.state().kind === 'side' && !!v.band.hold && shown(), `${v.state().kind}, camera ${shown() ? '2D' : 'free'}`); w.dispose();
}

// ---- what stands behind or in front of the line can be used and picked up, whichever way he runs; off the path he has to face it
{
  const q = band.pos(12), at = (d) => { const o = band.pos(12, d); return [o.x, 0, o.z]; };
  for (const [name, d] of [['behind', -1.7], ['in front of', 1.7]]) for (const on of [true, false]) {
    const w = await makeWorld({ version: 1, name: 't', settings: { killY: -20, timeLimit: 0 }, parts: [...(on ? [path()] : []), part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), part('floor', 'terrain_block', [12, -2, 0], {}, { scale: [6, 1, 4] }),
      part('sign', 'signpost', at(d), { text: 'Hi' }), part('box', 'wooden_crate', band.pos(20, d) && [band.pos(20, d).x, 0, band.pos(20, d).z])] }), k = stubInput(); setInput(w, k); const p = w.player, run = (n) => { for (let i = 0; i < n; i++) w.update(1 / 60); };
    if (!on && !w.ctx.kits?.view) { w.dispose(); continue; }
    run(20); p.pos.set(q.x, 0.05, q.z); p.vel.set(0, 0, 0); run(20); const sign = !!w.ctx._npcHub?.near?.isSign; const c = band.pos(20); p.pos.set(c.x, 0.05, c.z); p.vel.set(0, 0, 0); run(20); const crate = !!p.loadout?.carry?.findNearby?.();
    check(`${name} the line, ${on ? 'on the path' : 'in 3D'}: a short sign and a crate are ${on ? '' : 'not '}at hand`, sign === on && crate === on, `sign ${sign}, crate ${crate}`); w.dispose();
  }
}

// ---- pulls from the gravity pieces, on a path that bends: along a ceiling, round a planet, up a wall; he never leaves the line
{
  const P = (list) => part('path', 'vw_path', [0, 0, 0], { name: 'Path', ends: 'open', flip: true, $path: { pts: list.map(([x, z]) => [x, 0, z]) } });
  const bent = P([[0, 0], [20, 0], [34, -6], [40, -20], [30, -34], [10, -36]]), round = P([[0, 0], [20, 0], [40, -6], [60, -20], [70, -40]]), line = P([[0, 0], [80, 0]]);
  const slab = (b, id, s0, s1, y) => { const s = (s0 + s1) / 2, q = poseOn(b, { s, land: true }); return part(id, 'vw_path_land', [q.pos[0], y - 2, q.pos[1]], { rise: 0, $band: { ...b.spec, s, path: 'Path' } }, { yaw: q.deg, scale: [(s1 - s0) / 8, 1, 1] }); };
  const at = (b, s, y) => { const q = b.pos(s); return [q.x, y, q.z]; };
  const go = async (p0, parts, seconds, hz, watch) => {
    const b = bandOf(p0), w = await makeWorld({ version: 1, name: 't', settings: { killY: -40, timeLimit: 0 }, parts: [p0, part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), ...parts(b)] }), k = stubInput(); setInput(w, k); k.flipView ||= {};
    const v = w.ctx.kits.view, p = w.player, o = { off: 0, w, k, v, p, b, tilt: 0 };
    for (let t = 0; t < seconds * hz; t++) { k.move.x = 1; w.update(1 / hz); k.clearEdges?.(); const h = v.band.hold; if (!h) break; o.off = Math.max(o.off, Math.abs(b.nearest(p.pos.x, p.pos.z, h.s).side)); o.tilt = h.tilt || 0; if (watch?.(o, t / hz) === false) break; }
    return o;
  };
  const up = (b) => [slab(b, 'a', 0, 20, 0), slab(b, 'c', 14, b.length, 10), part('f', 'gravity_field', [28, -1, -18], { direction: 'up', enemies: true }, { scale: [2.4, 1.2, 4] }), part('foe', 'enemy_walker', at(b, 60, 7), { patrol: 3 })];
  for (const hz of [30, 60, 120]) {
    let on = 0; const r = await go(bent, up, 7, hz, (o) => { if (o.p.grounded && o.p.pos.y > 7 && Math.cos(o.tilt) < -0.99) on = Math.max(on, o.v.band.hold.s); });
    check(`${hz} Hz: he runs along a ceiling and round its bend`, on > 45 && r.off < 0.06, `${on.toFixed(0)} m, ${r.off.toFixed(3)} m off the line`); r.w.dispose();
    let laps = 0, was = null; const g = await go(round, (b) => [slab(b, 'a', 0, 14, 0), part('p1', 'gravity_planetoid', at(b, 26, -8), { reach: 6, enemies: true }, { scale: [0.6, 0.6, 0.6] }), part('foe', 'enemy_walker', at(b, 26, 1.7), { patrol: 3 })], 9, hz, (o) => { if (was != null) laps += o.tilt - was; was = o.tilt; });
    check(`${hz} Hz: one held key takes him round a planet`, Math.abs(laps) > 7 && g.off < 0.06, `${(laps * 180 / Math.PI).toFixed(0)} degrees, ${g.off.toFixed(3)} m off the line`);
    const e = g.w.entities.find((x) => x.part?.id === 'foe'); if (e && !e.dead) { const q = g.b.nearest(e.pos.x, e.pos.z, 26), d = Math.hypot(q.s - 26, e.pos.y + 8 - 4.8); check(`${hz} Hz: a foe on that planet stays on it and on the line`, Math.abs(q.side) < 0.1 && d < 6.2, `${q.side.toFixed(2)} m aside, ${d.toFixed(1)} m from its middle`); } g.w.dispose();
    let top = 0; const c = await go(line, (b) => [slab(b, 'a', 0, 30, 0), part('w', 'terrain_block', [32, -2, 0], {}, { scale: [0.5, 15, 1] }), part('f', 'gravity_field', [27, 0, 0], { direction: 'right' }, { scale: [0.9, 3, 1] })], 6, hz, (o) => { top = Math.max(top, o.p.pos.y); });
    check(`${hz} Hz: he runs up a 13 m wall and over its top`, top > 12.9 && c.off < 0.06, `${top.toFixed(1)} m up`); c.w.dispose();
  }
  // swapped to 3D on the ceiling and back; then dying in 3D from there
  const r = await go(bent, (b) => up(b).slice(0, 3), 20, 60, (o) => !(o.p.grounded && o.p.pos.y > 7 && o.v.band.hold.s > 24)), run = (n) => { for (let i = 0; i < n; i++) { r.k.move.x = 0; r.w.update(1 / 60); r.k.flipView.pressed = false; } };
  r.k.flipView.pressed = true; run(50); const free = r.v.state().kind === 'free' && r.p.pos.y > 7; r.k.flipView.pressed = true; run(60);
  check('on a ceiling he can swap to 3D and back', free && r.v.state().kind === 'side' && Math.cos(r.v.band.hold?.tilt || 0) < -0.99 && r.p.pos.y > 7, `${r.v.state().kind}, ${r.p.pos.y.toFixed(1)} m`);
  r.k.flipView.pressed = true; run(50); r.p.pos.set(5, -60, 9); run(400);
  check('and dying there puts him back upright on the path', !r.p.dead && r.v.state().kind === 'side' && Math.abs(Math.cos(r.v.band.hold?.tilt || 0) - 1) < 0.01 && Math.abs(r.p.pos.y) < 0.2); r.w.dispose();
}

// ---- crossings: Up and Down turn off, he keeps his speed, and one press takes one turning; a path that ends on another runs on into it
{
  const mk = (id, name, pts, o = {}) => part(id, 'vw_path', [0, 0, 0], { name, ends: 'open', $path: { pts: pts.map(([x, z]) => [x, 0, z]) }, ...o }), floor = part('floor', 'terrain_block', [20, -2, 0], {}, { scale: [10, 2, 10] });
  const A = (o) => mk('a', 'A', [[0, 0], [40, 0]], o), cross = mk('b', 'B', [[20, 15], [20, -15]]), tee = mk('b', 'B', [[20, 0], [20, -15]]), knot = [[0, 0], [20, 0], [32, -8], [24, -18], [14, -8], [14, 14]];
  const go = async (paths, keys, seconds, hz = 60, more = [floor]) => {
    const w = await makeWorld({ version: 1, name: 't', settings: { killY: -20, timeLimit: 0 }, parts: [...paths, part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), ...more] }), k = stubInput(); setInput(w, k); const v = w.ctx.kits.view, p = w.player, o = { ways: 0, slow: 99, w, v, p, swing: 0, was: null };
    for (let t = 0; t < seconds * hz; t++) { const m = keys(t / hz, o, v.band.hold, p) || {}; k.move.x = m.x || 0; k.move.z = m.z || 0; w.update(1 / hz); if (v.band.ways) o.ways++; if (t > hz) o.slow = Math.min(o.slow, Math.hypot(p.vel.x, p.vel.z)); if (v.band.yaw != null) { if (o.was != null) o.swing = Math.max(o.swing, Math.abs(v.band.yaw - o.was) * hz * 57.3); o.was = v.band.yaw; } }
    o.on = v.band.hold?.path.name; o.s = v.band.hold?.s; o.turned = v.band.turned || 0; w.dispose(); return o;
  };
  for (const hz of [30, 60, 120]) {
    let r = await go([A(), cross], () => ({ x: 1 }), 3, hz); check(`${hz} Hz: at a crossing he goes straight on by himself, and is told he can turn`, r.on === 'A' && r.s > 25 && r.ways > 0, `${r.on} ${r.s?.toFixed(0)}`);
    r = await go([A(), cross], (t, o, h) => (h?.path.name === 'A' ? { x: 0.7, z: 0.7 } : { x: 0.7, z: 0.7 }), 3, hz); check(`${hz} Hz: held Up takes him into the picture at full speed`, r.on === 'B' && r.p.pos.z < -5 && r.slow > 8 && r.turned === 1, `${r.on}, z ${r.p.pos.z.toFixed(1)}, ${r.slow.toFixed(1)} m/s, ${r.turned} turn`);
    check(`${hz} Hz: the picture swings round evenly`, r.swing < 200, `${r.swing.toFixed(0)} deg/s`);
    r = await go([A(), cross], () => ({ x: 0.7, z: -0.7 }), 3, hz); check(`${hz} Hz: held Down brings him out of it`, r.on === 'B' && r.p.pos.z > 5, `${r.on}, z ${r.p.pos.z.toFixed(1)}`);
  }
  for (const [side, stop] of [['before', 17], ['past', 21.2]]) for (const hz of [30, 120]) { // he stops near it, not on it, then holds Up alone
    const r = await go([A(), cross], (t, o, h, p) => { if (h?.s > stop) o.stop = 1; if (!o.stop) return { x: 0.6 }; if (Math.hypot(p.vel.x, p.vel.z) < 0.1) { if (!o.stood) o.stood = p.pos.x; } if (h?.path.name === 'B') o.b = 1; return o.stood ? { z: 1 } : {}; }, 5, hz);
    check(`${hz} Hz: stopped just ${side} a crossing, held Up walks him to it and in`, r.b && r.p.pos.z < -3 && Math.abs(r.stood - 20) > 0.8, `stood at ${r.stood?.toFixed(1)}, z ${r.p.pos.z.toFixed(0)}`);
  }
  let r = await go([A({ cross: 'straight' }), cross], () => ({ x: 0.7, z: 0.7 }), 3); check('set to go straight on, Up does nothing', r.on === 'A' && !r.ways);
  r = await go([A(), tee], () => ({ x: 0.7, z: -0.7 }), 3); check('no way comes out of the picture: Down does nothing there', r.on === 'A' && r.s > 20);
  r = await go([A(), tee], (t, o, h, p) => (h?.path.name === 'A' && !o.b ? { x: 0.7, z: 0.7 } : p.pos.z < -6 || o.b ? (o.b = 1, h?.path.name === 'B' ? { x: -1 } : { x: 1 }) : { x: 0.7, z: 0.7 }), 5); check('back at the end of a side path he runs on along the main one', r.on === 'A' && r.s > 22, `${r.on} ${r.s?.toFixed(0)}`);
  r = await go([mk('a', 'A', knot)], (t, o, h) => (h?.s < 16 ? { x: 0.7, z: 0.7 } : { x: 0.7, z: 0.7 }), 3); check('where a path crosses itself he can turn onto the other stretch', r.turned === 1 && r.on === 'A', `${r.turned} turn`);
  const bridge = part('bridge', 'terrain_block', [20, 4, 0], {}, { scale: [0.5, 0.5, 5] }); r = await go([A(), mk('b', 'B', [[20, 15], [20, -15]])], () => ({ x: 0.7, z: 0.7 }), 3, 60, [part('strip', 'terrain_block', [20, -2, 0], {}, { scale: [6, 2, 0.5] }), bridge]); check('a path that passes over him is no crossing', r.on === 'A' && !r.ways);
}

// ---- the older 2D views as paths: played with the same keys, the level goes exactly as before; doors lead from path to path
{
  const { convertTo2dPaths, canConvert, bendable, asPathLand } = await import('../../../src/editor/bands/convert.js'), { buildSideLevel } = await import('../../../src/packs/heads/view.js');
  const trace = async (level, seconds) => {
    const w = await makeWorld(structuredClone(level)), k = stubInput(); setInput(w, k); const p = w.player, v = w.ctx.kits.view, out = [];
    for (let t = 0; t < seconds * 60; t++) { k.move.x = t % 400 < 330 ? 1 : -1; const j = t % 55; k.jump.pressed = j === 0; k.jump.held = j < 22; w.update(1 / 60); k.clearEdges?.(); if (t % 6 === 0) out.push([p.pos.x, p.pos.y, p.pos.z]); }
    const kind = v.state().kind, key = v.key; w.dispose(); return { out, kind, key };
  };
  const apart = (a, b) => a.out.reduce((m, q, i) => Math.max(m, Math.hypot(q[0] - b.out[i][0], q[1] - b.out[i][1], q[2] - b.out[i][2])), 0);
  const old = buildSideLevel({}), r = convertTo2dPaths(old), a = await trace(old, 14), b = await trace(r.level, 14);
  check('a side-scroller becomes one path for each of its layers', canConvert(old).level && r.paths.length === 2 && !canConvert(r.level).level && old.ext.view.preset === 'side', `${r.paths.map((p) => p.props.name).join(', ')}; ${r.attached} pieces on them`);
  check('and plays just as it did', apart(a, b) < 0.05 && b.key === 'pathpath1' && Math.max(...a.out.map((q) => q[0])) > 15, `${apart(a, b).toFixed(3)} m apart, over ${Math.max(...a.out.map((q) => q[0])).toFixed(0)} m`);
  const doors = r.level.parts.filter((p) => p.type === 'vw_layer_door'), names = r.paths.map((p) => p.props.name);
  { const w = await makeWorld(structuredClone(r.level)), k = stubInput(); setInput(w, k); const p = w.player, v = w.ctx.kits.view, run = (n) => { for (let i = 0; i < n; i++) w.update(1 / 60); }; run(20); const seen = [];
    const use = () => { const h = v.band.hold.path, d = v.doors.find((e) => Math.abs(h.band.nearest(e.pos.x, e.pos.z).side) < 1); p.pos.set(d.pos.x, d.pos.y + 0.05, d.pos.z); v.band.moved(p); v.band.hold.s = h.band.nearest(d.pos.x, d.pos.z).s; run(10); const ok = d.canInteract(); d.interact(); run(90); seen.push(ok && v.band.hold?.path.name, Math.abs(v.band.hold.path.band.nearest(p.pos.x, p.pos.z).side) < 0.05 && p.grounded); }; use(); use();
    check('its Layer Doors lead from path to path and back', doors.length > 1 && seen[0] === names[1] && seen[1] && seen[2] === names[0] && seen[3], seen.join(', ')); w.dispose(); }
  const zoned = { version: 1, name: 'z', settings: { killY: -20, timeLimit: 0 }, parts: [part('start', 'start', [-20, 0, 1], {}, { yaw: 90 }), part('f', 'terrain_block', [0, -2, 0], {}, { scale: [9, 2, 4] }), part('z', 'vw_view_zone', [0, 0, 0], { name: 'Cave', view: 'side', direction: 90 }, { scale: [2, 1, 1] })] }, z = convertTo2dPaths(zoned), za = await trace(zoned, 4), zb = await trace(z.level, 4);
  check('a side View Zone becomes a path he walks onto and off', canConvert(zoned).zones === 1 && z.paths[0].props.name === 'Cave' && !z.level.parts.some((p) => p.type === 'vw_view_zone') && Math.abs(bandOf(z.paths[0]).length - 32) < 0.01, `${bandOf(z.paths[0]).length.toFixed(0)} m`);
  { const w = await makeWorld(structuredClone(z.level)), k = stubInput(); setInput(w, k); const kinds = []; for (let t = 0; t < 360; t++) { const yaw = w.ctx.camera?.inputYaw ?? 0; if (w.ctx.kits.view.state().kind === 'side') k.move.x = 1, k.move.z = 0; else { k.move.x = -Math.cos(yaw); k.move.z = Math.sin(yaw); } w.update(1 / 60); const s = w.ctx.kits.view.state().kind; if (kinds.at(-1) !== s) kinds.push(s); } check('he comes in from the side of its end too', kinds.join() === 'free,side,free', kinds.join(', ')); w.dispose(); }
  const path = { name: r.paths[0].props.name, band: bandOf(r.paths[0]) }, blocks = r.level.parts.filter(bendable).filter((p) => p.props.$on.path === path.name), bent = structuredClone(r.level); bent.parts = bent.parts.map((p) => (blocks.some((q) => q.id === p.id) ? asPathLand(p, path) : p));
  const c = await trace(bent, 14); check('its ground can be made to bend, and still plays as it did', blocks.length > 4 && apart(a, c) < 0.3, `${blocks.length} blocks, ${apart(a, c).toFixed(2)} m apart`);
}

// ---- a foe laid flat ahead of him or behind his back is picked up, and thrown it goes round the bends of the path
{
  const { knockDown } = await import('../../../src/systems/brawl.js');
  for (const [name, d] of [['ahead of him', 1.1], ['behind his back', -1.1]]) {
    const at = band.pos(16), f = band.pos(16 + d * 4), w = await makeWorld({ version: 1, name: 't', settings: { killY: -20, timeLimit: 0 }, parts: [path(), part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), ...ground, part('foe', 'enemy_walker', [f.x, 0.1, f.z], { patrol: 0 })] }), k = stubInput(); setInput(w, k);
    const p = w.player, v = w.ctx.kits.view, e = w.entities.find((x) => x.part?.id === 'foe'), carry = p.loadout.carry, run = (n) => { for (let i = 0; i < n; i++) w.update(1 / 60); }; p.invincible = true;
    p.pos.set(at.x, 0.05, at.z); p.vel.set(0, 0, 0); run(20); k.move.x = 1; run(4); k.move.x = 0; run(20); knockDown(e, { x: 0, y: 0, z: 0 }, 0); for (let i = 0; i < 90 && !e.carryable; i++) run(1);
    const s = v.band.hold.s, q = band.pos(s + d); e.pos.set(q.x, e.pos.y, q.z); run(1); k.action.pressed = k.action.held = true; run(1); k.action.pressed = false; run(30); const got = carry.item === e;
    k.action.held = false; k.action.released = true; run(1); k.action.released = false; let far = 0, off = 0; for (let i = 0; i < 120 && e.alive !== false; i++) { run(1); const n = band.nearest(e.pos.x, e.pos.z, s + far, 6); far = n.s - s; off = Math.max(off, Math.abs(n.side)); }
    check(`a foe laid flat ${name} is picked up and thrown the way he faces, along the path`, got && far > 5 && off < 0.8, `${got ? 'held' : 'not held'}, thrown ${far.toFixed(1)} m, ${off.toFixed(2)} m off the line`); w.dispose();
  }
}

// ---- whatever can be given movement follows the bends of the path it stands on, and carries him along; switched off, it goes straight on
{
  const { PRESETS, presetSpec, evaluatorFor, poseAt } = await import('../../../src/editor/tools/motionTool.js');
  const s0 = 8, q0 = poseOn(band, { s: s0 }), mover = (type, motion, turn = 0) => { const q = poseOn(band, { s: s0, turn }); return part('m', type, [q.pos[0], 3, q.pos[1]], { ...(motion ? { $motion: motion } : {}), $on: { path: 'Path', s: s0, side: 0, turn } }, { yaw: q.deg }); };
  const a0 = band.heading(s0), run = { kind: 'line', pts: [[0, 0, 0], [30 * Math.sin(a0), 0, 30 * Math.cos(a0)]], speed: 6, mode: 'once' };
  for (const type of ['moving_platform', 'vw_block', 'coin', 'enemy_walker', 'signpost']) for (const bend of [true, false]) {
    const w = await makeWorld({ version: 1, name: 't', settings: { killY: -40, timeLimit: 0 }, parts: [path(), part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), land('g', 0, 50, 0), mover(type, { ...run, rail: 'fly', ...(bend ? {} : { bend: false }) })] }), k = stubInput(); setInput(w, k);
    const e = w.entities.find((x) => x.part?.id === 'm'); let off = 0, s = s0; for (let i = 0; i < 300; i++) { w.update(1 / 60); const n = band.nearest(e.pos.x, e.pos.z, s, 6); s = n.s; off = Math.max(off, Math.abs(n.side)); }
    check(`${type}: its movement ${bend ? 'follows the bend' : 'goes straight on when that is switched off'}`, bend ? off < 0.1 && Math.abs(s - s0 - 30) < 0.2 : off > 2, `${off.toFixed(2)} m off, ${(s - s0).toFixed(1)} m along`); w.dispose();
  }
  { // he stands on it and is carried round
    const w = await makeWorld({ version: 1, name: 't', settings: { killY: -40, timeLimit: 0 }, parts: [path(), part('start', 'start', [2, 0, 0], {}, { yaw: 90 }), land('g', 0, 50, 0), mover('vw_block', { ...run, delay: 1 })] }), k = stubInput(); setInput(w, k); const p = w.player, v = w.ctx.kits.view;
    for (let i = 0; i < 20; i++) w.update(1 / 60); p.pos.set(q0.pos[0], 5.05, q0.pos[1]); p.vel.set(0, 0, 0); for (let i = 0; i < 340; i++) w.update(1 / 60);
    check('he is carried round the bend on it', p.pos.y > 4.5 && Math.abs((v.band.hold?.s ?? 0) - s0 - 30) < 1, `${(v.band.hold?.s - s0).toFixed(1)} m along, ${p.pos.y.toFixed(1)} m up`); w.dispose();
  }
  const level = { parts: [path(), mover('vw_block')] };
  for (const turn of [0, -90, 180]) for (const P of PRESETS.filter((x) => x.make && !['spin', 'sweep', 'hinge'].includes(x.id))) {
    const m = mover('vw_block', null, turn), en = evaluatorFor(m, level, { spec: presetSpec(P.id, m, {}) }); let off = 0, moved = 0; for (let i = 0; i < 60; i++) { const o = poseAt(en, (en.T * i) / 60, {}).pos, n = band.nearest(o[0], o[2], s0, 20); off = Math.max(off, Math.abs(n.side)); moved = Math.max(moved, Math.hypot(n.s - s0, o[1] - 3)); }
    if (off > 0.05 || moved < 0.4) check(`preset ${P.label}, facing ${turn}: moves in the picture`, false, `${off.toFixed(2)} m aside, ${moved.toFixed(1)} m`);
  }
  check('every ready-made movement stays in the picture on a path', true);
}

// ---- pieces go with their path
const store = new LevelStore(); store.load({ version: 1, name: 't', settings: {}, parts: [path()] }); const ed = { store, ptr: null }, K = keepBands(ed), H = new History(store), id = store.parts[0].id, B = () => bandOf(store.get(id));
const stands = (p) => { const r = K.recOf(p), q = poseOn(B(), r); return Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[1]) < 0.01 && Math.abs((((p.rot * 90 + p.yaw - q.deg) % 360) + 540) % 360 - 180) < 0.02; };
K.session = { id, s: 30 }; const spot = band.pos(30);
const [coin, foe, slab] = H.push(new AddParts([part(null, 'coin', [spot.x, 3, spot.z]), part(null, 'enemy_walker', [band.pos(33, 1).x, 0, band.pos(33, 1).z]), part(null, 'vw_path_land', [spot.x, -2, spot.z])])).map((p) => p.id); K.session = null;
const all = () => [coin, foe, slab].map((i) => store.get(i)), S = () => all().map((p) => K.recOf(p).s), now = () => JSON.stringify(all()), flat = (t) => JSON.parse(t).flatMap((p) => [...p.pos, p.rot * 90 + p.yaw, K.recOf(p).s]), sameAs = (t) => flat(now()).every((v, i) => Math.abs(v - flat(t)[i]) < 0.011); // a centimetre, a hundredth of a degree
check('new pieces join the path they are built on', all().every((p) => K.recOf(p)?.path === 'Path' && stands(p)), S().map((s) => s.toFixed(1)).join(' '));
const edit = (props, pos) => { const p = store.get(id); H.push(new PatchParts([{ id, patch: xform(p) }], [{ id, patch: { ...xform(p), ...(pos ? { pos } : {}), props: { ...p.props, ...props } } }], 'Edit')); };
const was = now(), s0 = S(), P = () => store.get(id).props.$path.pts.map((p) => [...p]);
const tries = { 'bent': () => { const q = P(); q[2][2] += 9; edit({ $path: { pts: q } }); return S().every((s, i) => s === s0[i]); }, 'moved as a whole': () => { edit({}, [5, 0, 7]); return S().every((s, i) => s === s0[i]); },
  'pulled out at its start': () => { const L = B().length, q = P(); q[0][0] -= 12; edit({ $path: { pts: q } }); return Math.abs(S()[0] - s0[0] - (B().length - L)) < 0.01 && Math.hypot(store.get(coin).pos[0] - JSON.parse(was)[0].pos[0], store.get(coin).pos[2] - JSON.parse(was)[0].pos[2]) < 0.6; },
  'turned round': () => { const q = P().reverse(); edit({ $path: { pts: q } }); return Math.abs(S()[0] - (band.length - s0[0])) < 0.05; }, 'renamed': () => { edit({ name: 'Tower' }); return all().every((p) => K.recOf(p).path === 'Tower'); } };
for (const [name, go] of Object.entries(tries)) { const right = go(); check(`a path that is ${name} takes its pieces along`, right && all().every(stands)); H.undo(); check('  and undo puts them back', sameAs(was)); }
store.patchParts([{ id: coin, patch: { pos: [0, 3, 80] } }]); check('a piece dragged far away leaves the path', !K.recOf(store.get(coin)));
H.push(new AddParts([part(null, 'vw_path', [0, 0, 100], { name: 'Path' })])); check('two paths never share a name', new Set(K.paths().map((p) => p.name)).size === 2, K.paths().map((p) => p.name).join(', '));
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);

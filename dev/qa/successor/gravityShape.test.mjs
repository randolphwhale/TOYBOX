// Gravity Shape pieces and "Uncouple gravity fields". node gravityShape.test.mjs [uncouple|inside|flat|edit|fit]
// 1. An uncoupled planet plays as it did: Lad walks, runs and jumps all round it, still and moving, by the pull of the new piece.
// 2. A pull turned outward holds Lad on the inside of a room, a pipe, a ball and a ring.  3. A Flat pull goes every way and turns with its piece.
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { supportRotation } = await import('../../../src/play/surfaceMoon.js');
const { shapeGap, planetShape } = await import('../../../src/play/planetShapes.js');
const { BENDS, bentShape, lipped } = await import('../../../src/play/bends.js');
const { uncouple } = await import('../../../src/play/uncouple.js');
const V = THREE.Vector3, Q = THREE.Quaternion, only = process.argv[2] || '';
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1], yaw = 0) => ({ id, type, pos, props, scale, yaw, rot: 0 });
const upOf = (p) => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q());
async function world(parts) { const w = await makeWorld({ name: 'g', version: 1, settings: { killY: -400 }, parts }, { noBatch: true }); w.player.invincible = true; w.in = stubInput(); setInput(w, w.in); return w; }
const ent = (w, id) => w.entities.find((e) => e.part?.id === id);
const on = (e, x) => x.pos.clone().sub(e.pos).applyQuaternion(supportRotation(e).invert());
function steer(p, dir) {
  let last = null; p._wish = () => { if (!dir) return { x: 0, z: 0, mag: 0 };
    const u = upOf(p); if (last) dir.applyQuaternion(new Q().setFromUnitVectors(last, u)); last = u; dir.addScaledVector(u, -dir.dot(u)).normalize();
    const v = dir.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; if (v.length() < 1e-3) return { x: 0, z: 0, mag: 0 }; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
}
const want = (k) => !only || only === k;

if (want('uncouple')) {
  const MOTIONS = { still: null, line: { kind: 'line', pts: [[0, 0, 0], [40, 10, 0]], speed: 8 }, turn: { kind: 'spin', period: 12 }, roll: { kind: 'spin', axis: 'x', period: 9 }, bob: { kind: 'bob', amp: 2, period: 5 } };
  const PLANETS = { block: ['ground_slab', [2, 10, 2]], acorn: ['land_acorn', [4, 4, 4]], donut: ['land_donut', [2.6, 2.6, 2.6]], cone: ['land_cone', [2.5, 2.5, 2.5]], log: ['land_log', [3, 3, 3]], moon: ['gravity_planet', [1, 1, 1]], arch: ['land_arch', [1.5, 1.5, 1.5]], tunnel: ['land_tunnel', [1.5, 1.5, 1.5]], 'half-pipe': ['land_half_pipe', [1.5, 1.5, 1.5]] };
  for (const [name, [type, sc]] of Object.entries(PLANETS)) for (const [mn, $motion] of Object.entries(MOTIONS)) for (const rigid of $motion && name === 'block' ? [0, 1] : [0]) {
    const def = registry.getDef(type), S = def.size, t = part('t', type, [0, 0, 0], { ...(type === 'gravity_planet' ? {} : { planet: true }), ...($motion ? { $motion: { ...$motion, ...(rigid ? { rigid: true } : {}) } } : {}), ...(rigid ? { $group: 'Ship' } : {}) }, sc);
    if (process.env.PLANET && process.env.PLANET !== name) continue; const { piece, field } = uncouple(t, def); const x = type === 'land_donut' ? .34 * S[0] * sc[0] : .3;
    const w = await world([part('start', 'start', [x, (type === 'land_half_pipe' ? .24 : 1) * S[1] * sc[1] + .1, 0]), { ...t, props: piece }, { ...field, id: 'f' }]), p = w.player, e = ent(w, 't'), f = ent(w, 'f'), bend = def.planetKind;
    const ground = BENDS.includes(bend) ? lipped(bentShape(bend, S.map((v, i) => v * sc[i]), true), piece) : null; // bent land carries him on its earth as drawn, which lies deeper than the shape that pulls
    const gap = () => { const l = on(e, p); return f._surface?.shape ? shapeGap(ground || f._surface.shape, l) : 99; };
    let drift = 0, ref = null, off = 0, air = 0, lost = 0, low = 1, last = null, turn = 0, apart = 0, land = 0;
    steer(p, null); for (let i = 0; i < 150; i++) { w.update(1 / 60); if (i < 40) continue; const l = on(e, p); ref ??= l; drift = Math.max(drift, l.distanceTo(ref)); if (!p.grounded) air++; if (p._gravityField !== f) lost++; }
    const from = on(e, p); w.in.jump.pressed = w.in.jump.held = true; let flew = 0; for (let i = 0; i < 90; i++) { w.update(1 / 60); w.in.jump.pressed = false; if (i === 20) w.in.jump.held = false; if (!p.grounded) flew++; } land = on(e, p).distanceTo(from);
    steer(p, new V(1, 0, .4).normalize()); for (let i = 0; i < 420; i++) { w.update(1 / 60); const u = upOf(p), l = u.clone().applyQuaternion(supportRotation(e).invert()); if (last) turn = Math.max(turn, l.angleTo(last) * 57.3); last = l; low = Math.min(low, l.y); if (!p.grounded) air++; off = Math.max(off, Math.abs(gap())); if (p._gravityField !== f) lost++; apart = Math.max(apart, f.pos.distanceTo(e.pos)); }
    ok(drift < .03 && air < 4 && !lost && flew > 20 && land < .35 && off < .12 && low < (mn === 'roll' ? -.5 : -.7) && apart < 1e-3 && turn < 12, `uncoupled ${name}, ${mn}${rigid ? ' as a group' : ''}: Lad stands, jumps and runs round it as before`,
      `drift ${drift.toFixed(2)}, air ${air}, lost ${lost}, flew ${flew}, lands ${land.toFixed(2)} away, off ${off.toFixed(2)}, lowest up ${low.toFixed(2)}, turn ${turn.toFixed(1)}, apart ${apart.toFixed(2)}`); w.dispose?.();
  }
  { // with the pull moved away, the piece is ordinary land
    const t = part('t', 'land_acorn', [0, 0, 0], { planet: true }, [4, 4, 4]), { piece, field } = uncouple(t, registry.getDef('land_acorn'));
    const w = await world([part('start', 'start', [0, 30, 0]), { ...t, props: piece }, { ...field, id: 'f', pos: [200, 0, 0] }]), p = w.player; for (let i = 0; i < 200; i++) w.update(1 / 60);
    ok(p.grounded && upOf(p).y > .999 && !p._gravityField, 'an uncoupled planet has no pull of its own'); w.dispose?.();
    ok(!uncouple({ ...t, props: piece }, registry.getDef('land_acorn')) && !uncouple(part('t', 'land_acorn', [0, 0, 0]), registry.getDef('land_acorn')) && !uncouple(part('t', 'tree', [0, 0, 0], { planet: true }), registry.getDef('tree')), 'only a planet that still pulls can be uncoupled');
  }
  // An enemy stands on the side of the planet, by its own pull and by the uncoupled one, whether or not the setting was ever touched
  for (const [name, props, free, stays] of [['planet', {}, false, true], ['uncoupled planet', {}, true, true], ['uncoupled planet that spares enemies', { enemies: false }, true, false]]) {
    const t = part('t', 'land_acorn', [0, 0, 0], { planet: true, ...props }, [4, 4, 4]), cut = uncouple(t, registry.getDef('land_acorn')), size = registry.getDef('land_acorn').size.map((v) => v * 4);
    const w = await world([part('start', 'start', [0, size[1] + .1, 0]), ...(free ? [{ ...t, props: cut.piece }, { ...cut.field, id: 'f' }] : [t]), part('w', 'enemy_walker', [size[0] / 2 + .3, size[1] * .45, 0])]);
    for (let i = 0; i < 120; i++) w.update(1 / 60); const e = ent(w, 'w'), gap = shapeGap(planetShape('acorn', size), e.pos.clone());
    ok(!!e.gravityFrame === stays && Math.abs(gap) < .3 === stays, `${name}: an enemy on its side ${stays ? 'is held' : 'falls off'}`, `gap ${gap.toFixed(2)}`); w.dispose?.();
  }
}
if (want('inside')) {
  const slab = (id, c, s) => part(id, 'ground_slab', [c[0], c[1] - s[1] / 2, c[2]], {}, [s[0] / 8, s[1], s[2] / 8]);
  const room = (W, H, D) => [slab('a', [0, -.5, 0], [W + 2, 1, D + 2]), slab('b', [0, H + .5, 0], [W + 2, 1, D + 2]), slab('c', [-W / 2 - .5, H / 2, 0], [1, H, D + 2]), slab('d', [W / 2 + .5, H / 2, 0], [1, H, D + 2]), slab('e', [0, H / 2, -D / 2 - .5], [W, H, 1]), slab('f', [0, H / 2, D / 2 + .5], [W, H, 1])];
  for (const [mn, $motion] of [['still', null], ['moving', { kind: 'line', pts: [[0, 0, 0], [30, 6, 0]], speed: 5 }]]) {
    const W = 14, H = 14, m = $motion ? { $motion } : {}, w = await world([part('start', 'start', [0, .1, 0]), ...room(W, H, W).map((p) => ({ ...p, props: { ...p.props, ...m } })), part('g', 'gravity_shape', [0, 0, 0], { shape: 'block', outward: true, ...m }, [W / 8, H / 8, W / 8])]), p = w.player, g = ent(w, 'g');
    const sides = new Set(); let out = 0, stuck = 0; steer(p, new V(1, 0, .13).normalize());
    for (let i = 0; i < 1500; i++) { if (p.grounded && i % 50 === 0) w.in.jump.pressed = w.in.jump.held = true; w.update(1 / 60); w.in.jump.pressed = false; if (i % 50 === 25) w.in.jump.held = false; const l = on(g, p); if (Math.abs(l.x) > W / 2 + .1 || l.y < -.1 || l.y > H + .1 || Math.abs(l.z) > W / 2 + .1) out++; if (p.grounded) { stuck = 0; const u = upOf(p); sides.add(['x', 'y', 'z'].map((k) => Math.round(u[k])).join()); } else if (++stuck > 240) break; }
    ok(!out && sides.size >= 4 && stuck < 240, `inside a ${mn} room: he walks and jumps from wall to wall and stays in`, `${sides.size} sides, outside ${out}, in the air ${stuck}`); w.dispose?.();
  }
  { // a square tunnel, turned: he can walk in at one end, up the walls, and out at the other
    const L = 24, W = 12, box = (id, y, z, h, d) => part(id, 'ground_slab', [0, y, z], {}, [L / 8, h, d / 8]), w = await world([part('start', 'start', [-L / 2 - 6, .1, 0]), part('in', 'ground_slab', [-L / 2 - 8, -1, 0], {}, [2, 1, 3]), part('out', 'ground_slab', [L / 2 + 8, -1, 0], {}, [2, 1, 3]),
      box('a', -1, 0, 1, W + 2), box('b', W, 0, 1, W + 2), box('c', 0, -W / 2 - .5, W, 1), box('d', 0, W / 2 + .5, W, 1), part('g', 'gravity_shape', [0, 0, 0], { shape: 'block', outward: true, open: true }, [W / 8, W / 8, L / 8], 90)]), p = w.player; for (const id of 'abcd') { const e = ent(w, id); if (e && Math.abs(e.pos.y - { a: -1, b: W, c: 0, d: 0 }[id]) > .01) throw new Error('moved ' + id); }
    const hop = (i) => { w.in.jump.pressed = i % 50 === 0 && p.grounded; w.in.jump.held = i % 50 < 25; }; let fell = 0; const run = (dir, n) => { steer(p, dir); for (let i = 0; i < n; i++) { w.update(1 / 60); if (p.pos.y < -3) fell++; } };
    run(null, 30); run(new V(1, 0, 0), 150); const inside = Math.abs(p.pos.x) < L / 2; run(null, 20); const sides = new Set(); steer(p, new V(0, 0, 1)); for (let i = 0; i < 1500; i++) { hop(i); w.update(1 / 60); const u = upOf(p); if (p.grounded) sides.add(['x', 'y', 'z'].map((k) => Math.round(u[k])).join()); }
    // back to the floor, then out
    for (let i = 0; i < 700 && !(upOf(p).y > .999 && p.grounded && Math.abs(p.pos.z) < 4); i++) { hop(i); w.update(1 / 60); } w.in.jump.pressed = w.in.jump.held = false; run(null, 20); run(new V(1, 0, 0), 130);
    ok(inside && sides.size >= 4 && !fell && p.grounded && p.pos.x > L / 2 && upOf(p).y > .999, 'a square tunnel with open ends: in, jumping from wall to wall, and out', `${sides.size} sides, ends at ${p.pos.x.toFixed(1)}`); w.dispose?.();
  }
  // A real round pipe, whose walls are pieces of their own: he walks and hops up the wall and all the way round, on the wall itself
  for (const [type, k, mid, inner] of [['shape_pipe', 4, 1.5, .82], ['shape_pipe', 7, 1.5, .82], ['meadow_log_tunnel', 4, 1.3, .8], ['meadow_log_tunnel', 7, 1.3, .8]]) for (const hop of [0, 1]) {
    const R = 1.5 * k * inner, y = mid * k - R, w = await world([part('start', 'start', [0, y + .4, 0]), part('p', type, [0, 0, 0], {}, [k, k, 6]), part('g', 'gravity_shape', [0, y, 0], { shape: 'log', outward: true }, [R / 4, R / 4, 4.5])]), p = w.player;
    let seen = new Set(), worst = 0, near = 99, still = 0, was = null; steer(p, new V(1, 0, 0));
    for (let i = 0; i < 900; i++) { if (hop) { w.in.jump.pressed = i % 70 === 30; w.in.jump.held = i % 70 > 29 && i % 70 < 45; } w.update(1 / 60); const u = upOf(p), r = Math.hypot(p.pos.x, p.pos.y - mid * k); if (i > 60) { seen.add(Math.round((Math.atan2(u.x, u.y) + Math.PI) * 6 / Math.PI) % 12); if (p.grounded) { worst = Math.max(worst, r); near = Math.min(near, r); } still = was && was.distanceTo(p.pos) < .02 ? still + 1 : 0; if (still > 20) break; } was = p.pos.clone(); }
    ok(seen.size === 12 && worst - near < .25 * R / 5 + .15, `all the way round the inside of a real ${type} at ${k}x, ${hop ? 'hopping' : 'running'}`, `${seen.size} of 12 directions, ${near.toFixed(2)} to ${worst.toFixed(2)} m from the middle`); w.dispose?.();
  }
  { // The mouth of a tunnel beside a lawn (w: "the teleportation" and "bugginess, even in walking around"). Walking there he is never thrown,
    // the ground is level all the way to the wall and past its end, and jumping there never throws him either.
    const L = 24, W = 12, tun = (id, y, z, h, d) => part(id, 'ground_slab', [L / 2, y, z], {}, [L / 8, h, d / 8]), w = await world([part('start', 'start', [-6, .1, 0]), part('in', 'ground_slab', [-24, -1, 0], {}, [6, 1, 6]),
      tun('a', -1, 0, 1, W + 2), tun('b', W, 0, 1, W + 2), tun('c', 0, -W / 2 - .5, W, 1), tun('d', 0, W / 2 + .5, W, 1), part('g', 'gravity_shape', [L / 2, 0, 0], { shape: 'block', outward: true, open: true }, [W / 8, W / 8, L / 8], 90)]), p = w.player;
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, mid = () => p.pos.clone().addScaledVector(upOf(p), p.height / 2); const far = [0, 0]; let tilt = 0, n = 0, wish = new V();
    p._wish = () => { const u = upOf(p), v = wish.clone().addScaledVector(u, -wish.dot(u)), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv); v.y = 0; if (v.length() < .05) return { x: 0, z: 0, mag: 0 }; v.normalize(); return { x: v.x, z: v.z, mag: 1 }; };
    for (const hops of [0, 1]) for (let k = 0; k < 40; k++) {
      const side = k % 2 ? 6 : -6; p.pos.set(rnd() * 1.5 - .5, .05, side + (rnd() - .5) * 2.5); p.vel.set(0, 0, 0); p.gravityFrame = null; p._gravityField = null; for (let i = 0; i < 10; i++) w.update(1 / 60);
      for (let i = 0; i < 300 && p.pos.distanceTo(new V(0, 0, side)) < 9; i++) {
        if (i % 25 === 0) wish.set((rnd() - .5) * 3, 0, side + (rnd() - .5) * 3).sub(p.pos).setY(0).normalize(); w.in.jump.pressed = w.in.jump.held = !!hops && rnd() < .03;
        const a = mid(); w.update(1 / 60); n++; if (p.pos.y > -.5) far[hops] = Math.max(far[hops], mid().distanceTo(a)); if (!hops && upOf(p).y < .999) tilt++;
      }
    }
    ok(far[0] < .4 && far[1] < .8 && !tilt, 'the mouth of a tunnel: never thrown, and the ground is level up to the wall', `${n} steps, furthest in one ${far[0].toFixed(2)} m walking and ${far[1].toFixed(2)} jumping, tilted ${tilt}`); w.dispose?.();
  }
  for (const [shape, at, sc] of [['log', [0, .1, 0], [1.5, 1.5, 4]], ['ball', [0, .1, 0], [2, 2, 2]], ['donut', [.265 * 32, .1, 0], [4, 2, 4]], ['disc', [0, .1, 0], [2, 1.5, 2]], ['cone', [0, .1, 0], [2.5, 2.5, 2.5]]]) {
    // no walls stand here: the pull itself must point at the nearest wall of the shape from everywhere inside, and stop outside
    const w = await world([part('start', 'start', [0, 60, 0]), part('g', 'gravity_shape', [0, 0, 0], { shape, outward: true }, sc, 30)]), g = ent(w, 'g'), G = w.gravity, S = sc.map((v) => v * 8); let n = 0, wrong = 0, off = 0;
    const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), [W, H, D] = S, R = Math.min(W, D) / 2, side = Math.hypot(R, H);
    const box = (...d) => { const m = Math.max(...d); return m > 0 ? Math.hypot(...d.map((x) => Math.max(0, x))) : m; }; // the walls themselves, with sharp corners
    const wall = { log: (l) => box(Math.hypot(l.x, l.y - H / 2) - W / 2, Math.abs(l.z) - D / 2), disc: (l) => box(Math.hypot(l.x, l.z) - R, -l.y, l.y - H), cone: (l) => Math.max(-l.y, (l.y - H) * R / side + Math.hypot(l.x, l.z) * H / side) }[shape] || ((l) => shapeGap(planetShape(shape, S), l));
    for (let i = 0; i < 4000; i++) {
      const l = new V((rnd() - .5) * S[0], rnd() * S[1], (rnd() - .5) * S[2]), inside = wall(l); const x = l.clone().applyQuaternion(supportRotation(g)).add(g.pos), n0 = new V(...['x', 'y', 'z'].map((k) => wall(l.clone().setComponent('xyz'.indexOf(k), l[k] - .01)) - wall(l.clone().setComponent('xyz'.indexOf(k), l[k] + .01)))).normalize().applyQuaternion(supportRotation(g));
      const hit = G.sample({ pos: x, height: 1.6, gravityFrame: { q: new Q().setFromUnitVectors(new V(0, 1, 0), n0) } }); // he already stands on that wall
      if (inside > 1.5 && hit.orbit) off++; if (inside > -.05 || inside < -.6 || !hit.orbit) continue;
      if (shape === 'log' && Math.abs(l.z) > D / 2 - .7) continue; // beside an open end
      n++; if (new V(0, 1, 0).applyQuaternion(hit.q).dot(n0) < .8) wrong++;
    }
    ok(n > 60 && wrong <= n * .02 && !off, `inside a ${shape}: up leads away from the nearest wall`, `${wrong} of ${n} wrong, ${off} pulled from outside`); w.dispose?.();
  }
}
if (want('flat')) {
  for (const [toward, up] of [['down', [0, 1, 0]], ['up', [0, -1, 0]], ['left', [1, 0, 0]], ['right', [-1, 0, 0]], ['front', [0, 0, -1]], ['back', [0, 0, 1]]]) for (const yaw of [0, 90]) {
    const w = await world([part('start', 'start', [0, 6, 0]), part('g', 'gravity_shape', [0, 0, 0], { shape: 'flat', toward }, [2, 2, 2], yaw)]), p = w.player, U = new V(...up).applyAxisAngle(new V(0, 1, 0), yaw * Math.PI / 180); w.update(1 / 60);
    const inside = upOf(p).dot(U) > .999; p.pos.set(30, 6, 0); for (let i = 0; i < 4; i++) w.update(1 / 60); ok(inside && upOf(p).y > .999, `flat, toward ${toward}, turned ${yaw}°: straight pull inside, none outside`); w.dispose?.();
  }
}
if (want('fit')) { // "Fit to what it surrounds": only the field changes, and it then covers what it overlapped
  const { fitField } = await import('../../../src/play/fitField.js'), { fieldShape } = await import('../../../src/play/fieldShapes.js'), get = (t) => registry.getDef(t), near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < .01);
  const fit = (f, ...parts) => { const all = [part('f', 'gravity_shape', ...f), ...parts], was = JSON.stringify(all), r = fitField(all[0], all, get); ok(JSON.stringify(all) === was, 'fitting changes no piece by itself'); return r && { ...r, size: r.scale.map((v) => v * 8) }; };
  let r = fit([[1, 2, 1], { shape: 'acorn' }], part('a', 'land_acorn', [3, 0, 2], {}, [4, 4, 4], 30));
  ok(r && near(r.pos, [3, 0, 2]) && near(r.size, [20, 24.8, 20]) && r.yaw === 30, 'an acorn field on an acorn: exactly the acorn');
  r = fit([[0, 0, 0], { shape: 'block' }], part('b', 'terrain_block', [0, -1, 0], {}, [10, 1, 10]), part('t', 'terrain_block', [1, 0, 1], {}, [.5, 6, .5], 90));
  ok(r && near(r.size, [4, 6, 4]) && near(r.pos, [1, 0, 1]), 'a block standing on wide ground: fits the block, not the ground');
  r = fit([[0, 0, 0], { shape: 'flat' }, [1, 1, 1], 90], part('t', 'terrain_block', [1, 0, 2], {}, [1, 4, .5]));
  ok(r && near(r.size, [6, 8, 10]) && near(r.pos, [1, 0, 2]), 'a field turned a quarter fits in its own directions', JSON.stringify(r?.size));
  r = fit([[0, 1, 0], { shape: 'flat' }], part('t', 'terrain_block', [0, 0, 0], {}, [2, 2, 1]));
  ok(r && near(r.pos, [0, 0, 0]) && near(r.size, [18, 6, 10]), 'a flat field has headroom over the ground', JSON.stringify(r));
  r = fit([[0, -4, 0], { shape: 'flat', toward: 'up' }], part('t', 'terrain_block', [0, 3, 0], {}, [1, 2, 1])); ok(r && near(r.pos, [0, -1, 0]) && near(r.size, [10, 6, 10]), 'pulling up, the headroom is below', JSON.stringify(r));
  r = fit([[0, 1, 0], { shape: 'sphere' }], part('t', 'terrain_block', [0, 0, 0], {}, [2, 2, 1])); ok(r && near(r.size, [16.5, 16.5, 16.5]) && near([r.pos[1]], [1 - 8.25]), 'a ball covers the longest side, about the same middle', JSON.stringify(r));
  r = fit([[0, 0, 0], { shape: 'loop' }, [2, 2, 2]], part('t', 'land_loop', [0, 0, 0])); ok(r && near(r.size, [22, 16, 14]), 'a loop on a loop');
  // A ball round something hollow pulled Lad to the middle of the hole and swung him from side to side in there (w, 25 December). Fitted, the
  // field has the shape of the piece, and he stands and walks inside, all the way round, on foot and with nothing pressed.
  for (const [type, kind] of [['land_tunnel', 'tunnel'], ['land_arch', 'arch'], ['land_half_pipe', 'halfpipe'], ['land_loop', 'loop'], ['land_donut', 'donut']]) for (const shape of [undefined, 'ball', 'sphere', 'log', 'block']) {
    r = fit([[0, 0, 0], shape ? { shape } : {}], part('t', type, [0, 0, 0])); ok(r?.shape === (shape && shape !== 'ball' ? kind : 'ball'), `${shape || 'nothing chosen'} fitted to ${type} ${shape && shape !== 'ball' ? 'takes its shape' : 'goes on following it'}`, r?.shape);
  }
  ok(fit([[0, 0, 0], { shape: 'sphere' }], part('t', 'land_cone', [0, 0, 0]))?.shape === 'sphere' && fit([[0, 0, 0], { shape: 'flat' }], part('t', 'land_tunnel', [0, 0, 0]))?.shape === 'flat', 'a ball on a cone stays a ball, and Flat stays Flat on a tunnel');
  {
    const t = part('t', 'land_tunnel', [0, 0, 0]); r = fit([[0, 0, 0], {}], t); const H = registry.getDef('land_tunnel').size[1], f = part('f', 'gravity_shape', r.pos, { shape: r.shape }, r.scale);
    for (const [y, vx, vy] of [[.25, 0, 0], [.5, 9, 6], [.7, -9, 3], [.4, 4, -12]]) {
      const w = await world([part('start', 'start', [0, H + 1, 0]), t, f]), p = w.player; p.respawn(new V(0, H * y, 0), 0); p.grounded = false; p.vel.set(vx, vy, 0); let air = 0; for (let i = 0; i < 300; i++) { w.update(1 / 60); if (i > 120 && !p.grounded) air++; }
      ok(air < 5, `inside a tunnel with a fitted field, thrown in at ${vx}, ${vy}: he comes to rest`, `${air} of 180 steps off the ground`);
      if (y === .25) { let low = 1, off = 0, far = 0; steer(p, new V(1, 0, 0)); for (let i = 0; i < 600; i++) { w.update(1 / 60); low = Math.min(low, upOf(p).y); if (!p.grounded) off++; far = Math.max(far, Math.hypot(p.pos.x, p.pos.y - H / 2)); } ok(low < -.9 && off < 60 && far < H / 2, 'and he runs all the way round the inside', `lowest up ${low.toFixed(2)}, ${off} steps off the ground, at most ${far.toFixed(1)} m from the middle`); }
      w.dispose?.();
    }
  }
  ok(fit([[0, 0, 0], {}], part('t', 'terrain_block', [40, 0, 0])) === null && fit([[0, 0, 0], {}], part('g2', 'gravity_shape', [0, 0, 0])) === null, 'nothing solid there: nothing happens');
  // Fitted, it works: Lad walks right round a tower that had no pull
  r = fit([[0, 3, 0], { shape: 'block' }], part('t', 'terrain_block', [0, 0, 0], {}, [1.5, 12, 1.5])); const w = await world([part('start', 'start', [0, 12.3, 0]), part('t', 'terrain_block', [0, 0, 0], {}, [1.5, 12, 1.5]), { ...part('f', 'gravity_shape', r.pos, { shape: 'block' }, r.scale) }]), p = w.player; let low = 1, off = 0;
  steer(p, new V(1, 0, .1).normalize()); for (let i = 0; i < 700; i++) { w.update(1 / 60); low = Math.min(low, upOf(p).y); if (!p.grounded) off++; } ok(low < -.9 && off < 260, 'a tower with a fitted field: he runs all the way round it', `lowest up ${low.toFixed(2)}, ${off} steps off the ground`); w.dispose?.();
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);

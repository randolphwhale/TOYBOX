// Planets that move and turn. A planet takes everyone on it and in its air along, so seen from the planet
// everything must happen just as it does on a planet that stands still. node movingPlanets.test.mjs [piece,piece]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { supportRotation } = await import('../../../src/play/surfaceMoon.js');
const { shapeGap } = await import('../../../src/play/planetShapes.js');
const V = THREE.Vector3, Q = THREE.Quaternion;
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const press = (b) => { b.pressed = b.held = true; };
const upOf = (p) => new V(0, 1, 0).applyQuaternion(p.gravityFrame?.q || new Q());
async function world(parts) {
  const w = await makeWorld({ name: 'g', version: 1, settings: { killY: -400 }, parts }, { noBatch: true });
  w.player.invincible = true; w.in = stubInput(); setInput(w, w.in); return w;
}
const ent = (w, id) => w.entities.find((e) => e.part?.id === id);
const onPlanet = (e, x) => x.pos.clone().sub(e.pos).applyQuaternion(supportRotation(e).invert()); // where x is, seen from planet e
// Walk toward a direction in the world, laid flat on the ground under Lad; null stands still
function steer(p, fn) {
  p._wish = () => {
    const d = fn(); if (!d) return { x: 0, z: 0, mag: 0 };
    const v = d.clone(), f = p.ctx.worldRef.gravity?.inFrame; if (f) v.applyQuaternion(f.inv);
    v.y = 0; if (v.length() < 1e-3) return { x: 0, z: 0, mag: 0 }; v.normalize(); return { x: v.x, z: v.z, mag: 1 };
  };
}
const MOTIONS = {
  line: { kind: 'line', pts: [[0, 0, 0], [40, 10, 0]], speed: 12 }, up: { kind: 'line', pts: [[0, 0, 0], [0, 14, 0]], speed: 4 },
  orbit: { kind: 'orbit', radius: 15, period: 14 }, turn: { kind: 'spin', period: 8 }, roll: { kind: 'spin', axis: 'x', period: 5 },
  swing: { kind: 'swing', axis: 'z', period: 5, amp: 30, radius: 12 },
};
const BAY = [[-9, -6], [2, -8], [9, -3], [4, 0], [9, 6], [-2, 8], [-8, 4], [-4, 0]], BEND = { pts: [[-22, 7], [-8, -5], [8, 5], [22, -7]], closed: false, curve: 'smooth', s: 25 };
const PLANETS = {
  block: ['terrain_block', [2, 10, 2]], acorn: ['land_acorn', [4, 4, 4]], donut: ['land_donut', [2.6, 2.6, 2.6]], cone: ['land_cone', [2.5, 2.5, 2.5]],
  log: ['land_log', [3, 3, 3]], moon: ['gravity_planetoid', [1, 1, 1]], 'flat cone': ['land_cone', [4, 1.2, 4]], 'long log': ['land_log', [2, 2, 6]], 'thin donut': ['land_donut', [4, 2, 4]],
  arch: ['land_arch', [1.5, 1.5, 1.5]], tunnel: ['land_tunnel', [1.5, 1.5, 1.5]], 'half-pipe': ['land_half_pipe', [1.5, 1.5, 1.5]],
  slope: ['land_slope', [2, 4, 2], { curve: 50 }], hill: ['land_hill', [1.4, 3, 1.4], { dome: 40 }], ring: ['land_ring', [1.3, 3, 1.3], { band: 6 }], 'round ring': ['land_ring', [1.3, 3, 1.3], { band: 6, round: 100 }], 'long hill': ['land_hill', [1, 3, 2.2], { dome: 100 }],
  drawn: ['land_drawn', [1.3, 3, 1.3], { poly: BAY }], 'path land': ['vw_path_land', [3, 2, 2], { rise: 4 }], 'bent path': ['vw_path_land', [3.5, 2, 1.8], { $band: BEND, rise: -4 }],
  'square pipe': ['land_pipe', [2, 1.4, 1.5], { opening: 40, corners: 40, thickness: 3 }], 'open pipe': ['land_pipe', [1.5, 1.5, 1.5], { opening: 100, openTo: 'left', thickness: 2.5 }],
};
const only = (process.argv[2] || '').split(',').filter(Boolean);

for (const [name, [type, sc, more]] of Object.entries(PLANETS)) {
  if (only.length && !only.includes(name)) continue;
  for (const [mn, $motion] of Object.entries(MOTIONS)) for (const act of ['stand', 'run', 'jump']) {
    const size = registry.getDef(type).size, w = await world([
      part('start', 'start', [type === 'land_ring' ? size[0] * sc[0] / 2 - more.band / 2 : type === 'land_donut' ? .34 * size[0] * sc[0] : .3, size[1] * sc[1] + Math.abs(more?.rise || 0) / 2 + 1.5, 0]), part('t', type, [0, 0, 0], { planet: true, $motion, ...more }, sc)]);
    const p = w.player, e = ent(w, 't'), dir = new V(1, 0, .4).normalize(); let last = null, ref = null, from = null, drift = 0, land = 0, air = 0, gap = 0, lost = 0, jumps = 0;
    steer(p, act !== 'run' ? () => null : () => { const u = upOf(p); if (last) dir.applyQuaternion(new Q().setFromUnitVectors(last, u)); last = u; return dir.addScaledVector(u, -dir.dot(u)).normalize(); });
    for (let i = 0; i < 480; i++) {
      if (act === 'jump' && i > 60) { if (i % 110 === 70 && p.grounded) { from = onPlanet(e, p); jumps++; press(w.in.jump); } if (i % 110 === 90) w.in.jump.held = false; }
      w.update(1 / 60); w.in.jump.pressed = false; if (i < 60) continue;
      const l = onPlanet(e, p); ref ??= l; if (act === 'stand') drift = Math.max(drift, l.distanceTo(ref));
      if (!p.grounded) air++; else gap = Math.max(gap, Math.abs(e._surface?.shape ? shapeGap(e._surface.shape, l) : l.distanceTo(new V(0, 8, 0)) - 8));
      if (from && p.grounded && i % 110 > 85 || from && p.grounded && i % 110 < 60) { land = Math.max(land, l.distanceTo(from)); from = null; }
      if (p._gravityField !== e) lost++;
    }
    const good = !lost && gap < .06 && (act === 'stand' ? drift < .02 && !air : act === 'run' ? !air : jumps > 2 && air > 60 && !from && land < .3);
    if (!good || act === 'jump') ok(good, `${name}, ${mn}: ${act === 'jump' && good ? 'stands, runs and jumps as on a still planet' : act}`, good ? '' : `drift ${drift.toFixed(2)} lands ${land.toFixed(2)} away, air ${air}, gap ${gap.toFixed(2)}, lost ${lost}, jumps ${jumps}`);
    w.dispose?.();
  }
}

if (!only.length) {
  // Things built on a planet, or left lying on it, stay where they are
  for (const [mn, $motion] of Object.entries(MOTIONS)) {
    if (mn === 'swing' || mn === 'orbit') continue; const g = 'Ship', m = { $motion: { ...$motion, rigid: true }, $group: g };
    const w = await world([part('start', 'start', [0, 25.05, 5]), part('t', 'terrain_block', [0, 0, 0], { planet: true, ...m }, [3, 24, 3]), part('h', 'block', [0, 24, 5], { $group: g }, [2, 1, 2]),
      part('c', 'wooden_crate', [5, 24.05, 0]), part('s', 'wooden_crate', [12.05, 12, 0]), part('b', 'base_beach_ball', [-5, 24.05, 0])]);
    const e = ent(w, 't'), at = {}, moved = {}; steer(w.player, () => null);
    for (let i = 0; i < 400; i++) { w.update(1 / 60); if (i < 60) continue; for (const [k, x] of [['Lad on a roof', w.player], ['crate', ent(w, 'c')], ['crate on its side', ent(w, 's')], ['ball', ent(w, 'b')]]) { const l = onPlanet(e, x); at[k] ??= l; moved[k] = Math.max(moved[k] || 0, l.distanceTo(at[k])); } }
    ok(Object.values(moved).every((d) => d < .15), `${mn}: house, crates and ball stay put on the planet`, Object.entries(moved).map(([k, d]) => `${k} ${d.toFixed(2)}`).join(', ')); w.dispose?.();
  }
  // Enemies and karts do the same on a moving planet as on a still one
  for (const type of ['enemy_walker', 'enemy_turret', 'kart']) {
    let still = null; for (const [mn, $motion] of [['still', null], ['line', { ...MOTIONS.line, speed: 7 }], ['roll', { ...MOTIONS.roll, period: 9 }]]) {
      const w = await world([part('start', 'start', [0, 24.1, -6]), part('t', 'terrain_block', [0, 0, 0], { planet: true, enemies: true, ...($motion ? { $motion } : {}) }, [3, 24, 3]), part('x', type, [0, 24.05, 4], { enemies: true })]);
      const e = ent(w, 't'), a = ent(w, 'x'), path = [], shape = e._surface.shape; let off = 0, dev = 0, out = false; if (type === 'kart') w.player.mount(a);
      for (let i = 0; i < 360; i++) { if (type === 'kart') w.in.move.z = 1; w.update(1 / 60); const l = onPlanet(e, a); path.push(l); off = Math.max(off, shapeGap(shape, l)); if (type === 'kart' && w.player.mounted !== a) out = true; }
      if (still) for (let i = 0; i < 360; i++) dev = Math.max(dev, path[i].distanceTo(still[i])); else still = path;
      ok(a.alive !== false && !out && off < 1.5 && dev < .6, `${type}, ${mn}: stays on the planet and does the same`, `up to ${off.toFixed(2)} m off it, ${dev.toFixed(2)} m from the still one`); w.dispose?.();
    }
  }
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);

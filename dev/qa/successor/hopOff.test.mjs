// Hopping out of a kart or off a mount anywhere on a planet, still or moving. Lad and his ride share one sense of which way
// is down while he rides; once off, each has its own, so the ride rolling away must not turn him over or push him into the ground.
// node hopOff.test.mjs [piece,piece]
import { engine, makeWorld, stubInput, setInput } from '../lib.mjs';
const { registry, THREE } = await engine(); await registry.ensureAll();
const { supportRotation } = await import('../../../src/play/surfaceMoon.js');
const { shapeGap } = await import('../../../src/play/planetShapes.js');
const V = THREE.Vector3;
let bad = 0; const ok = (good, name, note = '') => { if (!good) bad++; console.log(good ? '  ok  ' : '  FAIL', name, note); };
const part = (id, type, pos, props = {}, scale = [1, 1, 1]) => ({ id, type, pos, props, scale, yaw: 0, rot: 0 });
const MOTIONS = { still: null, line: { kind: 'line', pts: [[0, 0, 0], [-25.5, 0, 0]], speed: 5 }, turn: { kind: 'spin', period: 14 }, roll: { kind: 'spin', axis: 'x', period: 14 } };
const BAY = [[-9, -6], [2, -8], [9, -3], [4, 0], [9, 6], [-2, 8], [-8, 4], [-4, 0]], BEND = { pts: [[-22, 7], [-8, -5], [8, 5], [22, -7]], closed: false, curve: 'smooth', s: 25 };
const PLANETS = {
  block: ['terrain_block', [1.5, 12, 1.5]], acorn: ['land_acorn', [5, 5, 5]], donut: ['land_donut', [4, 4, 4]], cone: ['land_cone', [3, 3, 3]],
  log: ['land_log', [3, 3, 3]], moon: ['gravity_planetoid', [1, 1, 1]], 'flat cone': ['land_cone', [4, 1.6, 4]], 'long log': ['land_log', [2.4, 2.4, 6]],
  slope: ['land_slope', [3, 5, 3]], hill: ['land_hill', [2, 4, 2]], ring: ['land_ring', [2, 4, 2]],
  drawn: ['land_drawn', [2, 4, 2], { poly: BAY }], 'bent path': ['vw_path_land', [5, 3, 3], { $band: BEND, rise: 6 }],
  arch: ['land_arch', [2, 2, 2]], tunnel: ['land_tunnel', [2, 2, 2]], 'half-pipe': ['land_half_pipe', [2, 2, 2]],
};
const RIDES = process.env.RIDES?.split(',') || ['kart', 'fern_raptor_mount', 'ride_ball'];
const only = (process.argv[2] || '').split(',').filter(Boolean);

for (const [name, [type, sc, more = {}]] of Object.entries(PLANETS)) {
  if (only.length && !only.includes(name)) continue;
  for (const ride of RIDES) for (const [mn, $motion] of Object.entries(MOTIONS)) {
    const size = registry.getDef(type).size, x = type === 'land_ring' ? size[0] * sc[0] / 2 - 2.25 : type === 'land_donut' ? .34 * size[0] * sc[0] : .3, top = (type === 'gravity_planetoid' ? 16 : size[1] * sc[1]) + (more.rise || 0) / 2 + .4;
    const w = await makeWorld({ name: 'g', version: 1, settings: { killY: -400 }, parts: [
      part('start', 'start', [x, top, -1]), part('t', type, [0, 0, 0], { planet: true, ...more, ...($motion ? { $motion } : {}) }, sc), part('x', ride, [x, top, 1.2])] }, { noBatch: true });
    const input = stubInput(); setInput(w, input); const p = w.player, e = w.entities.find((a) => a.part?.id === 't'), k = w.entities.find((a) => a.part?.id === 'x'); p.invincible = true;
    const gap = (a) => { const l = a.pos.clone().sub(e.pos).applyQuaternion(supportRotation(e).invert()); return e._surface?.shape ? shapeGap(e._surface.shape, l) : l.distanceTo(new V(0, 8, 0)) - 8; };
    for (let i = 0; i < 30; i++) w.update(1 / 60);
    let hops = 0, deep = 9, never = 0, off = 0, where = ''; const sides = new Set();
    for (let h = 0; h < 14; h++) {
      if (!p.mounted) { p.dismount?.(true); p.mountCooldown = 0; if (!p.mount(k)) { off++; continue; } }
      input.move.z = 1; input.move.x = [0, .35, -.3][h % 3]; for (let i = 0; i < 45 + h % 5 * 11; i++) w.update(1 / 60);
      if (p.mounted !== k || !p.gravityFrame) { off++; continue; }
      const u = new V(0, 1, 0).applyQuaternion(p.gravityFrame.q); sides.add(['x', 'y', 'z'].map((c) => Math.round(u[c])).join());
      if (h % 2) input.move.z = input.move.x = 0; // every other time he lets go of the stick as he hops off
      input.action.pressed = input.action.held = true; w.update(1 / 60); input.action.pressed = input.action.held = false;
      if (p.mounted) { off++; continue; } hops++; let landed = false, was = 9;
      for (let i = 0; i < (landed ? 110 : 300) && !p.mounted; i++) { w.update(1 / 60); const now = gap(p), g = Math.max(now, was); was = now; /* (two frames running: the ride he left can roll into him and shove him, and he is put right the next frame) */ if (g < deep) { deep = g; where = `hop ${h}`; } if (p.grounded) landed = true; }
      if (!landed) never++; input.move.x = input.move.z = 0;
    }
    ok(hops >= 12 && deep > -.12 && !never, `${name}, ${mn}, ${ride}: ${hops} hops on ${sides.size} sides`, `deepest ${deep.toFixed(2)} (${where}), never landed ${never}, not on the ride ${off}`);
    w.dispose?.();
  }
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);

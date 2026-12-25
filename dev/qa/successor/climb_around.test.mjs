// Going left and right round a pole or trunk is a move, not a slide: mittens and boots stay on their spot of the pole while he
// swings past, then shuffle on, one at a time and both ways; he looks where he is going and comes to rest when the key is let
// go. Mittens and boots stay on the surface, whatever its size. Real World, real keys.
import * as THREE from 'three';
import { engine, makeWorld } from '../lib.mjs';
import { barkOf } from '../../../src/play/player/climb.js';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw: 0 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
for (const [name, type, k, z, props] of [['thin pole', 'climb_pole', 1, 3, { height: 9 }], ['enlarged pole', 'climb_pole', 3, 3, { height: 4 }], ['tree', 'land_tree', 1, 3, { height: 8 }], ['huge trunk', 'land_tree', 4, 5, { height: 6 }]]) {
  const w = await makeWorld({ version: 1, name, settings: { killY: -40 }, parts: [part('start', [0, 0, 0]), part('block', [0, -1, 0], [60, 1, 60]), part(type, [0, 0, z], [k, k, k], props)] }), p = w.player, i = w.input, v = new THREE.Vector3();
  const go = (keys, n, each) => { for (const c of keys) i.simulateKey(c, true); for (let f = 0; f < n; f++) { w.update(1 / 60); each?.(f); } for (const c of keys) i.simulateKey(c, false); };
  // where each limb is on the pole: angle round it, height, distance from the middle
  const limbs = () => { p.model.root.updateMatrixWorld(true); const c = p.climb.collider; return [...p.model.mittens, ...p.model.boots].map((o) => { o.getWorldPosition(v); return { a: Math.atan2(v.x - c.cx, v.z - c.cz), y: v.y, r: Math.hypot(v.x - c.cx, v.z - c.cz) }; }); };
  go([], 20); go(['KeyW'], k > 3 ? 24 : 14); go(['KeyW', 'Space'], 8); go(['KeyW'], 60); go([], 20);
  if (p.state !== 'pole') { ok(`${name}: holds on`, false, p.state); w.dispose(); continue; }
  for (const key of ['KeyD', 'KeyA']) {
    const a0 = p.climb.theta, held = [0, 0, 0, 0], reached = [0, 0, 0, 0]; let was = null, th = a0, inside = 0, look = 0, cross = 1, jump = 0, snap = 0; const at = [], bent = [];
    go([key], 60, () => {
      const L = limbs(), body = Math.abs(p.climb.theta - th), R = barkOf(p.climb.collider, p.pos.y + 0.9); th = p.climb.theta;
      if (was) L.forEach((q, j) => { const m = Math.abs(wrap(q.a - was[j].a)); if (m < body * 0.6) held[j]++; else if (m > body * 1.3) reached[j]++; });
      if (R) inside = Math.max(inside, ...L.slice(0, 2).map((q) => R - q.r));
      // seen from his own body: each hand and foot keeps to its own side, no hand leaps, and no elbow snaps
      [...p.model.mittens, ...p.model.boots].forEach((o, j) => {
        o.getWorldPosition(v); p.model.root.worldToLocal(v); cross = Math.min(cross, v.x * (j % 2 ? 1 : -1)); if (j > 1) return;
        const B = p.model.limbs.arm[j].bend; if (at[j]) { jump = Math.max(jump, v.distanceTo(at[j])); snap = Math.max(snap, Math.abs(B - bent[j])); } at[j] = v.clone(); bent[j] = B;
      });
      was = L; look = p.model.head?.rotation.y ?? 0;
    });
    ok(`${name} ${key}: goes round`, p.state === 'pole' && Math.abs(p.climb.theta - a0) > 0.4, (p.climb.theta - a0).toFixed(2) + ' rad');
    ok(`${name} ${key}: hands and feet keep to their own sides`, cross > 0, cross.toFixed(2));
    ok(`${name} ${key}: no hand leaps and no elbow snaps`, jump < 0.12 && snap < 0.75, `${jump.toFixed(3)} in a frame, elbow ${snap.toFixed(2)}`);
    ok(`${name} ${key}: every limb holds its spot, then moves on`, held.every((n) => n > 20) && reached.every((n) => n > 4), `held ${held}, reaching ${reached}`);
    ok(`${name} ${key}: mittens on the surface`, inside < 0.12, inside.toFixed(2));
    let rest = 0; was = null; go([], 40, (f) => { const L = limbs(); if (was && f > 25) rest = Math.max(rest, ...L.map((q, j) => Math.hypot(wrap(q.a - was[j].a) * q.r, q.y - was[j].y))); was = L; });
    ok(`${name} ${key}: at rest soon after`, rest < 0.012, rest.toFixed(3));
  }
  if (name === 'enlarged pole') { // he hangs off its surface, and still gets to the top
    const c = p.climb.collider; ok(`${name}: body outside it`, Math.hypot(p.pos.x - c.cx, p.pos.z - c.cz) > barkOf(c) + 0.3);
    let top = false; go(['KeyW'], 420, () => { top ||= p.pos.y > c.maxY - 0.3; }); ok(`${name}: climbs to the top`, top, `${p.pos.y.toFixed(1)} of ${c.maxY.toFixed(1)}, ${p.state}`);
  }
  w.dispose();
}
// under monkey bars a held key keeps its direction: the camera may not turn by itself and steer the hero in circles
{
  const { play } = await import('../../lad/headless.mjs'), { SCENES } = await import('../../lad/scenes.mjs');
  for (const [key, axis, sign] of [['KeyW', 'z', 1], ['KeyS', 'z', -1]]) {
    let far = 0, x = 0, yaw = 0, y0 = null, from = null, hung = 0;
    await play({ level: [{ id: 'l', type: 'monkey_bars', pos: [0, 0, 3], scale: [1, 1, 1], rot: 0, yaw: 0, props: { length: 24 } }], setup: SCENES.bars.setup, keys: [[4, 'Space'], [200, 'Space ' + key]] }, (p, i, w) => {
      if (p.state !== 'bars') return; hung++; const cy = w.camera?.rig?.yaw; y0 ??= cy; from ??= p.pos[axis];
      far = (p.pos[axis] - from) * sign; x = Math.max(x, Math.abs(p.pos.x)); yaw = Math.max(yaw, Math.abs(cy - y0));
    });
    ok(`monkey bars, ${key} held: straight along the bars`, hung > 150 && far > 5 && x < 0.1 && yaw < 0.05, `${far.toFixed(1)} m, ${x.toFixed(2)} m aside, camera turned ${yaw.toFixed(2)}`);
  }
}
console.log(`climb_around ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

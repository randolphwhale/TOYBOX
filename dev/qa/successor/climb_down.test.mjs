// Climbing down looks like climbing up run the other way (LadAnim.descend / hold): his boots stay under him and his mittens in
// front of his chest instead of trailing above, he never freezes in the sliding pose, he settles once when he stops, and
// crouch still slides. Real World, real keys.
import * as THREE from 'three';
import { engine, makeWorld } from '../lib.mjs';
const { registry } = await engine(); await registry.ensureAll();
let pass = 0, fail = 0;
const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'} ${n}${d ? '  (' + d + ')' : ''}`); };
const part = (type, pos, scale = [1, 1, 1], props = {}) => ({ id: type + pos.join(), type, pos, scale, props, rot: 0, yaw: 0 });
for (const [name, type, k, props] of [['pole', 'climb_pole', 1, { height: 10 }], ['tree', 'land_tree', 1, { height: 8 }], ['big tree', 'land_tree', 2.2, {}], ['ladder', 'ladder', 1, { length: 10 }], ['net', 'climb_net', 1, { width: 4, height: 10 }]]) {
  const w = await makeWorld({ version: 1, name, settings: { killY: -40 }, parts: [part('start', [0, 0, 0]), part('block', [0, -1, 0], [40, 1, 40]), part(type, [0, 0, 3], [k, k, k], props)] }), p = w.player, i = w.input, v = new THREE.Vector3();
  const go = (keys, n, each) => { for (const c of keys) i.simulateKey(c, true); for (let f = 0; f < n; f++) { w.update(1 / 60); each?.(f); } for (const c of keys) i.simulateKey(c, false); };
  const limbs = () => { p.model.root.updateMatrixWorld(true); return [...p.model.mittens, ...p.model.boots].map((o) => o.getWorldPosition(v).y - p.pos.y); };
  go([], 20); go(['KeyW'], type === 'land_tree' ? 14 : 20); go(['KeyW', 'Space'], 8); go(['KeyW'], k > 1 || type !== 'land_tree' ? 130 : 75); go([], 20);
  const kind = p.state, y0 = p.pos.y; let boots = -9, hands = -9, still = 0, worst = 0, was = null;
  go(['KeyS'], 45, (f) => { const L = limbs(); if (f > 12) { boots = Math.max(boots, L[2], L[3]); hands = Math.max(hands, L[0], L[1]); } if (was && L.every((x, j) => Math.abs(x - was[j]) < 1e-3)) worst = Math.max(worst, ++still); else still = 0; was = L; });
  ok(`${name}: climbs down`, (kind === 'pole' || kind === 'ladder' || kind === 'net') && p.state === kind && y0 - p.pos.y > 2, `${kind}, ${(y0 - p.pos.y).toFixed(2)} m`);
  ok(`${name}: boots stay under him, mittens at his chest`, boots < 0.7 && hands < 1.45, `boots up to ${boots.toFixed(2)}, wrists up to ${hands.toFixed(2)}`);
  ok(`${name}: never freezes on the way down`, worst < 3, `${worst} still frames`);
  let back = 0, last = null; go([], 40, (f) => { const L = limbs(); if (last && f > 22) back = Math.max(back, ...L.map((x, j) => Math.abs(x - last[j]))); last = L; }); ok(`${name}: settled a third of a second after stopping`, back < 0.012, back.toFixed(3));
  if (kind === 'pole') { go(['ShiftLeft'], 8); ok(`${name}: crouch still slides`, p.climb?.slideV > 3 && p.state === 'pole', String(p.climb?.slideV)); }
  w.dispose();
}
console.log(`climb_down ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);

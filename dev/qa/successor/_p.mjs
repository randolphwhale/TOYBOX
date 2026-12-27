import * as THREE from 'three'; import { engine } from '../lib.mjs';
const { kit } = await engine(), { PlayerModel } = await import('../../../src/play/PlayerModel.js');
const ray = new THREE.Raycaster(), v = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
export function poke(st, vy, vz, extra = {}) {
  const m = new PlayerModel(kit, {}, 'lass'), p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(0, vy, vz), yaw: 0.001, state: st, stateTime: 0, grounded: !vy, scale: 1, iframes: 0, model: null, ...extra }; let hit = 0, all = 0, worst = 0;
  for (let i = 0; i < 50; i++) { p.stateTime += 1 / 60; m.update(1 / 60, p); if (i < 8 || i % 2) continue; m.root.updateMatrixWorld(true);
    const legs = []; m.legs.forEach((g) => g.traverseVisible((x) => { if (x.isMesh && !(m.lap || []).includes(x)) legs.push(x); })); const g = m.skirt.geometry, P = g.attributes.position, N = g.attributes.normal; let h = 0;
    const get = (A, c, r, u, w, out) => { out.set(0, 0, 0); for (const [dc, dr, k] of [[0, 0, (1 - u) * (1 - w)], [1, 0, u * (1 - w)], [0, 1, (1 - u) * w], [1, 1, u * w]]) out.addScaledVector(q.fromBufferAttribute(A, (c + dc) * 9 + r + dr), k); return out; };
    for (let c = 0; c < P.count / 9 - 1; c++) for (let r = 1; r < 4; r++) for (const u of [0.1, 0.5, 0.9]) for (const w of [0.1, 0.5, 0.9]) { get(P, c, r, u, w, v); get(N, c, r, u, w, n).normalize(); m.skirt.localToWorld(v); n.transformDirection(m.skirt.matrixWorld); all++; o.copy(v).addScaledVector(n, 0.15); ray.set(o, n.clone().negate()); ray.far = 0.142; if (ray.intersectObjects(legs, false).length) { hit++; h++; } } worst = Math.max(worst, h); }
  m.dispose(); return [(hit / all * 100).toFixed(1), worst];
}
if (process.argv[2]) { console.log(['run 0 9', 'run 0 4', 'run 0 13', 'tiptoe 0 2', 'jump 6 7', 'jump 6 0', 'walljump 5 5', 'fall -6 5', 'swim 0 2', 'held 0 0', 'crouch 0 0', 'crouch 0 2', 'spin 0 0'].map((s) => { const [a, b, c] = s.split(' '); return s + ': ' + poke(a, +b, +c).join('/'); }).join('  ')); process.exit(0); }

// node dev/lad/skirt.mjs [filter ...]   where a boot or a leg shows through Lass's skirt, in every scene: from 0.08 outside each part of the
// cloth, looking in, a leg must not come before the cloth. Prints the scenes and states where one does. "$" after a name: only that scene.
import * as THREE from 'three';
import { SCENES } from './scenes.mjs';
import { play } from './headless.mjs';
const ray = new THREE.Raycaster(), [v, n, o, q] = [0, 1, 2, 3].map(() => new THREE.Vector3()), ROWS = 9, OUT = 0.08; ray.far = OUT - 0.008; // close to the cloth only: a leg further out along a flared skirt's normal is the leg below the hem, not one through the cloth
const at = (A, c, r, u, w, to) => { to.set(0, 0, 0); for (const [dc, dr, k] of [[0, 0, (1 - u) * (1 - w)], [1, 0, u * (1 - w)], [0, 1, (1 - u) * w], [1, 1, u * w]]) to.addScaledVector(q.fromBufferAttribute(A, (c + dc) * ROWS + r + dr), k); return to; };
export function through(m) { // how many of the points looked at have a leg just outside them (below the waistband: the top row is part of the body, under her top)
  m.root.updateMatrixWorld(true); const legs = []; let hit = 0;
  m.legs.forEach((g) => g.traverseVisible((x) => { if (x.isMesh) legs.push(x); })); const { position: P, normal: N } = m.skirt.geometry.attributes;
  for (const x of legs) { x.geometry.computeBoundingSphere(); x.geometry.computeBoundingBox(); }
  for (let c = 0; c < P.count / ROWS - 1; c++) for (let r = 1; r < 4; r++) for (const u of [0.2, 0.7]) for (const w of [0.2, 0.7]) {
    m.skirt.localToWorld(at(P, c, r, u, w, v)); at(N, c, r, u, w, n).normalize().transformDirection(m.skirt.matrixWorld); ray.set(o.copy(v).addScaledVector(n, OUT), n.negate());
    const h = ray.intersectObjects(legs, false)[0]; if (h) hit++;
  }
  return hit;
}
if (process.argv[1]?.endsWith('skirt.mjs')) {
  const args = process.argv.slice(2), rows = [];
  for (const [name, s] of Object.entries(SCENES)) {
    if (args.length && !args.some((a) => (a.endsWith('$') ? name === a.slice(0, -1) : name.includes(a)))) continue;
    const by = {};
    try { await play({ ...s, who: 'lass' }, (p, f) => { if (f < 3 || f % 2 || !p.model.skirt?.visible) return; const b = (by[p.state] ||= { n: 0, bad: 0, max: 0 }), x = through(p.model); b.n++; if (x > 2) b.bad++; if (x > b.max) { b.max = x; b.f = f; } }); } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 200)); }
    for (const [st, b] of Object.entries(by)) if (b.bad) rows.push([b.bad / b.n, `${name.padEnd(20)} ${st.padEnd(14)} ${b.bad} of ${b.n} frames, at most ${b.max} of 320 points (f${b.f})`]);
  }
  rows.sort((a, b) => b[0] - a[0]); for (const [, t] of rows) console.log(t); process.exit(0);
}

// node dev/lad/limbs.mjs [filter ...]   how long his arms and legs get in every scene, 1 = natural. The arm counts from where the
// shoulder normally sits, so a shoulder pulled out of its socket counts too.
import * as THREE from 'three';
import { SCENES } from './scenes.mjs';
import { play } from './headless.mjs';
const _v = new THREE.Vector3();
export function limbLengths(m) { // [right arm, left arm, right leg, left leg]
  return [...[0, 1].map((j) => { const L = m.limbs.arm[j]; return L.stretch + _v.copy(m.arms[j].position).sub(m.lad.shoulder[j]).length() / L.length; }), ...[0, 1].map((j) => m.limbs.leg[j].stretch)];
}
if (process.argv[1]?.endsWith('limbs.mjs')) {
  const args = process.argv.slice(2), rows = [];
  for (const [n, o] of Object.entries(SCENES)) {
    if (args.length && !args.some((a) => n.includes(a))) continue;
    const best = {};
    try { await play(o, (p, f) => limbLengths(p.model).forEach((x, i) => { const k = (i < 2 ? 'arm ' : 'leg ') + p.state, b = (best[k] ||= { x: 0, over: 0, n: 0 }); b.n++; if (x > 1.12) b.over++; if (x > b.x) { b.x = x; b.f = f; } })); } catch (e) { console.log(n, 'FAILED', e.message.slice(0, 200)); }
    for (const [k, b] of Object.entries(best)) if (b.x > 1.12) rows.push([b.x, `${n.padEnd(20)} ${k.padEnd(18)} ${b.x.toFixed(2)} at f${b.f}  over 1.12: ${Math.round((100 * b.over) / b.n)}%`]);
  }
  rows.sort((a, b) => b[0] - a[0]); for (const [, t] of rows) console.log(t); process.exit(0);
}

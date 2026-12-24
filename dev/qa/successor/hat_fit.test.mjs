// Every hat on every head of the gallery's people, Lad included: no hair, ear or forehead comes through the hat, seen from any side.
//   node dev/qa/successor/hat_fit.test.mjs [--list]
import * as THREE from 'three';
import { engine } from '../lib.mjs';
await engine(); const say = console.warn; console.warn = (m, ...r) => /serialize Texture/.test(m) || say(m, ...r);
const blank = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getImageData' || k === 'createImageData' ? (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: blank, style: {} }) }; // faces are painted on a canvas; only shapes matter here
const { makePerson, HEADS, WARDROBE } = await import('../../../src/successor/models/people.js'), { hatShell, poke } = await import('../../../src/successor/models/wardrobe/fit.js');
const OK = 0.007, bad = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(); let n = 0;
for (const hat in WARDROBE.hat) for (const who in HEADS) {
  const { rig: P } = makePerson({ head: HEADS[who], wear: { hat: [hat] }, bake: false }), H = P.G.H, G = P.G.hat; H.updateWorldMatrix(true, true); n++;
  const inv = G.matrixWorld.clone().invert(), parts = []; G.traverse((m) => m.isMesh && parts.push({ geo: m.geometry, matrix: inv.clone().multiply(m.matrixWorld) })); const shell = hatShell(parts);
  let worst = 0, what = ''; for (const m of H.children) { if (!m.isMesh) continue; const to = inv.clone().multiply(m.matrixWorld), g = m.geometry, q = g.attributes.position, ix = g.index, N = ix ? ix.count : q.count;
    for (let i = 0; i < N; i += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(q, ix ? ix.getX(i + k) : i + k).applyMatrix4(to)); for (let u = 0; u <= 5; u++) for (let v = 0; v <= 5 - u; v++) { p.set(0, 0, 0).addScaledVector(a, u / 5).addScaledVector(b, v / 5).addScaledVector(c, 1 - (u + v) / 5); const d = poke(p, shell); if (d > worst) { worst = d; what = `${m.name || m.userData.hair || (m.userData.isHair ? 'hair' : 'ear, nose or beard')} at ${p.toArray().map((x) => x.toFixed(2))}`; } } } }
  if (worst > OK) bad.push(`${hat} on ${who}: ${(worst * 100).toFixed(1)} cm, ${what}`);
}
for (const l of bad) console.log('  FAIL ' + l);
console.log(`hat fit: ${n - bad.length} of ${n} hats and heads fit`); process.exit(bad.length ? 1 : 0);

// Check: the successor terrain block's texture keeps the same size in world metres on every block size.
// Runs the real path a placed block takes (terrainBlockMesh, then the generic tileToScale pass the editor and play apply to scaled
// parts) and measures texture density per world metre on the earth sides (down) and on the grass top (across).
// Fails if any block size differs from the 1x block. Run: npm run test:terrain
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import { tileToScale } from '../../src/terrain/index.js';
import { terrainBall } from '../../src/gfx/terrainBall.js';
import { bladesFor } from '../../src/gfx/grassBlades.js';
import defs from '../../src/parts/gravity.js';
import * as THREE from 'three';
// node has no canvas, so the painted textures are missing here: stand in a repeating texture, as the browser has
const stub = new THREE.Texture(); stub.wrapS = stub.wrapT = THREE.RepeatWrapping;

const SIZES = [[1, 1, 1], [1, 2.5, 1], [1, 10, 1], [4, 1, 1], [0.5, 1, 0.5], [3, 6, 2]];
function density(scale, sides) {
  const g = terrainBlockMesh(8 * scale[0], 1 * scale[1], 8 * scale[2], { sides, scale });
  g.traverse((m) => { if (m.isMesh) for (const mt of [].concat(m.material)) if (mt && !mt.map) mt.map = stub; });
  tileToScale(g, scale);
  const out = { side: [], top: [] };
  g.traverse((m) => {
    if (!m.isMesh || m.name === 'grass-blades') return; const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, uv = m.geometry.attributes.uv;
    const side = [], top = [];
    for (let k = 0; k < p.count; k++) { const ny = n.getY(k); if (Math.abs(ny) < 0.05) side.push(k); else if (ny > 0.99) top.push(k); }
    // least-squares slope of the texture coordinate against world position: texture tiles per world metre
    const slope = (ids, x, y) => { let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const k of ids) { const a = x(k), b = y(k); n++; sx += a; sy += b; sxx += a * a; sxy += a * b; } const d = n * sxx - sx * sx; return d > 1e-9 ? Math.abs((n * sxy - sx * sy) / d) : 0; };
    m.geometry.computeBoundingBox(); const earth = m.geometry.boundingBox.min.y * scale[1] < 0.3; // the grass is painted from above: only the earth is measured down its sides
    if (earth && side.length > 8) out.side.push(slope(side, (k) => p.getY(k) * scale[1], (k) => uv.getY(k)));
    if (top.length > 8) out.top.push(slope(top, (k) => p.getX(k) * scale[0], (k) => uv.getX(k)));
  });
  return out;
}
let fail = 0;
for (const sides of ['v1', 'v2']) {
  const ref = density([1, 1, 1], sides); const r = (a) => (a.length ? Math.max(...a) : 0);
  for (const s of SIZES) {
    const d = density(s, sides);
    for (const k of ['side', 'top']) {
      const a = r(d[k]), b = r(ref[k]); const ok = b === 0 || Math.abs(a / b - 1) < 0.03;
      if (!ok) fail++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${sides} scale ${JSON.stringify(s)} ${k}: ${a.toFixed(4)} per m (1x block ${b.toFixed(4)})`);
    }
  }
}
if (fail) { console.error(fail + ' size(s) change the texture size'); process.exit(1); }
// grass wrapped over several faces: the texture position must be in metres, whatever the block's scale
for (const s of SIZES) {
  const g = terrainBlockMesh(8 * s[0], s[1], 8 * s[2], { sides: 'v2', scale: s, grass: ['top', 'front', 'right'] }); tileToScale(g, s);
  const geo = g.children.find((c) => c.geometry.getAttribute('tbL')).geometry, p = geo.getAttribute('position'), l = geo.getAttribute('tbL'); let off = 0;
  for (let i = 0; i < p.count; i++) off = Math.max(off, Math.abs(p.getX(i) * s[0] - l.getX(i)), Math.abs(p.getY(i) * s[1] - l.getY(i)), Math.abs(p.getZ(i) * s[2] - l.getZ(i)));
  if (off > 1e-3) { console.error('FAIL wrapped grass scale ' + JSON.stringify(s) + ' off by ' + off); process.exit(1); }
}
// the Planetoid: its texture position is metres from its centre at every size, the visible ball is the collision ball, and its blades of
// grass stand on it at a fixed size in metres
const planet = defs.find((d) => d.id === 'gravity_planetoid'), size = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
const bad = (why) => { console.error('FAIL planetoid ' + why); process.exit(1); };
for (const k of [0.1, 0.3, 1, 1.625, 2, 6]) {
  const s = [k, k, k], g = planet.buildMesh({ id: 'p1', scale: s, props: {} }); tileToScale(g, s);
  const [ball, blades] = g.children, R = 8 * k, geo = ball.geometry, p = geo.getAttribute('position'), l = geo.getAttribute('tbL'), n = geo.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i).multiplyScalar(k); a.y -= R; b.fromBufferAttribute(l, i);
    if (a.distanceTo(b) > 1e-3) bad('texture at scale ' + k + ' off by ' + a.distanceTo(b)); // 1 m of ground = 1 m of texture position
    if (Math.abs(a.length() - R) > 1e-3) bad('is not round at scale ' + k); if (a.normalize().distanceTo(b.fromBufferAttribute(n, i)) > 1e-3) bad('normals at scale ' + k);
  }
  const ix = geo.index.array, E = new Set(); for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) E.add(ix[i + e] + '_' + ix[i + (e + 1) % 3]);
  for (const e of E) if (!E.has(e.split('_').reverse().join('_'))) bad('has an open edge at scale ' + k);
  let top = 0; if (blades) { const q = blades.geometry.getAttribute('position'); for (let i = 0; i < q.count; i++) { a.fromBufferAttribute(q, i).multiplyScalar(k); a.y -= R; top = Math.max(top, a.length() - R); } if (top < 0.12 || top > 0.5) bad('blades ' + top + ' m tall at scale ' + k); }
  console.log(`ok   planetoid scale ${k}: radius ${R} m, ${ix.length / 3} triangles, ${blades?.userData.tufts ?? 0} tufts (${(blades?.geometry.index.count ?? 0) / 3} triangles), tallest blade ${top.toFixed(2)} m`);
}
// blades: repeatable, seeded, and in the same places however the ground is cut into rectangles
{ const flat = (x, w) => ({ origin: [x, 1, -10], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0], w, h: 20, margin: 0 }), m = new THREE.MeshBasicMaterial(), pos = (list, seed) => { const q = bladesFor(list, { material: m, seed }).geometry.getAttribute('position').array, out = []; for (let i = 0; i < q.length; i += 30) out.push([...q.slice(i, i + 3)].map((x) => x.toFixed(3)).join()); return out.sort().join(' '); };
  const whole = pos([flat(-15, 30)], 5); if (whole !== pos([flat(-15, 30)], 5)) bad('blades are not repeatable'); if (whole === pos([flat(-15, 30)], 6)) bad('blades ignore the seed'); if (whole !== pos([flat(-15, 11.3), flat(-3.7, 18.7)], 5)) bad('blades move when a face is cut in two'); }
console.log('Terrain texture keeps its world size on every block size.');

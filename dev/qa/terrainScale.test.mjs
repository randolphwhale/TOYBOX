// Check: the successor terrain block's texture keeps the same size in world metres on every block size.
// Runs the real path a placed block takes (terrainBlockMesh, then the generic tileToScale pass the editor and play apply to scaled
// parts) and measures texture density per world metre on the earth sides (down) and on the grass top (across).
// Fails if any block size differs from the 1x block. Run: npm run test:terrain
import { terrainBlockMesh } from '../../src/gfx/terrainBlock.js';
import { tileToScale } from '../../src/terrain/index.js';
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
    if (!m.isMesh) return; const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, uv = m.geometry.attributes.uv;
    const side = [], top = [];
    for (let k = 0; k < p.count; k++) { const ny = n.getY(k); if (Math.abs(ny) < 0.05) side.push(k); else if (ny > 0.99) top.push(k); }
    // least-squares slope of the texture coordinate against world position: texture tiles per world metre
    const slope = (ids, x, y) => { let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const k of ids) { const a = x(k), b = y(k); n++; sx += a; sy += b; sxx += a * a; sxy += a * b; } const d = n * sxx - sx * sx; return d > 1e-9 ? Math.abs((n * sxy - sx * sy) / d) : 0; };
    if (side.length > 8) out.side.push(slope(side, (k) => p.getY(k) * scale[1], (k) => uv.getY(k)));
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
console.log('Terrain texture keeps its world size on every block size.');

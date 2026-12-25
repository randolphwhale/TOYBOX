import { Model, THREE, TAU, lathe, extrude } from '../worldkit.js';
// Second round, plain: a chunky toy drum whose skin shows the route. Node `drum`.
import { shine, YELLOW, RED, WHITE } from './_plain.js';
const R = 0.46, H = 0.34, BLUE2 = 0x3f6ff0;
function shell() { // twelve big triangles, red and white in turn
  const pos = [], col = [], n = 12, A = new THREE.Color(RED), B = new THREE.Color(WHITE), P = (i, y) => { const a = i / n * TAU; return [Math.sin(a) * R, y, Math.cos(a) * R]; };
  for (let i = 0; i < n; i++) { const up = i % 2, a0 = i - 1, y0 = up ? 0.36 : 0.03, y1 = up ? 0.03 : 0.36; pos.push(...(up ? [...P(i + 1, y0), ...P(i - 1, y0), ...P(i, y1)] : [...P(a0, y0), ...P(i + 1, y0), ...P(i, y1)])); for (let k = 0; k < 3; k++) col.push(...(up ? B : A).toArray()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const nr = pos.slice(); for (let i = 0; i < nr.length; i += 3) { nr[i] /= R; nr[i + 1] = 0; nr[i + 2] /= R; } g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); return g;
}
// flat strip of even width along a line of points (x, z), seen from above
function strip(pts, w) {
  const L = [], Q = []; pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], u = [x - a[0], z - a[1]], v = [b[0] - x, b[1] - z], n = ([p, q]) => { const l = Math.hypot(p, q) || 1; return [-q / l, p / l]; }, A = n(i ? u : v), B = n(i < pts.length - 1 ? v : u), k = w / (1 + A[0] * B[0] + A[1] * B[1]), X = (A[0] + B[0]) * k, Z = (A[1] + B[1]) * k; L.push([x + X, z + Z, 0.03]); Q.push([x - X, z - Z, 0.03]); });
  return extrude([...L.reverse(), ...Q], 0.05, { bevel: 0.015, bseg: 1, steps: 1 }).rotateX(Math.PI / 2);
}
const PATH = { loop: [[-0.02, 0.2], [-0.2, 0.2], [-0.2, -0.17], [0.2, -0.17], [0.2, 0.0]], circle: null, line: [[0, -0.27], [0, 0.06]], track: [[-0.13, -0.28], [-0.13, -0.1], [0.12, -0.04], [0.12, 0.1]] };
export default {
  id: 'formation', label: 'Parade', family: 'Zones and markers', size: [1, 0.4, 1],
  build(opts = {}) {
    const m = new Model(), d = m.node('drum'), shape = PATH[opts.shape] !== undefined ? opts.shape : 'loop', blue = shine(BLUE2);
    m.add(shell(), shine(0xffffff, { glow: 0 }), { in: d });
    for (const y of [0.05, H]) m.add(lathe([[R - 0.03, y - 0.05], [R + 0.04, y - 0.05], [R + 0.04, y + 0.05], [R - 0.05, y + 0.05]], { seg: 14, fillet: 0.03, steps: 1, cos: 0.1 }), shine(YELLOW), { in: d });
    m.add(lathe([[R - 0.03, H + 0.02], [0, H + 0.03]], { seg: 14, fillet: 0, steps: 1 }), shine(WHITE), { in: d });
    // the route as one fat arrow. Forward (+Z) is where a line sets off
    const y = H + 0.045, pts = shape === 'circle' ? Array.from({ length: 9 }, (_, i) => { const a = 0.9 + i / 8 * 4.6; return [Math.sin(a) * 0.21, Math.cos(a) * 0.21]; }) : PATH[shape], a = pts[pts.length - 2], b = pts[pts.length - 1];
    m.add(strip(pts, 0.055), blue, { in: d, p: [0, y, 0], ao: false });
    m.add(extrude([[-0.13, 0], [0.13, 0], [0, 0.18]], 0.05, { bevel: 0.015, bseg: 1, round: 0.02, steps: 1 }).rotateX(Math.PI / 2), blue, { in: d, p: [b[0], y, b[1]], r: [0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0], ao: false });
    return m.done({ ao: 0.3 });
  },
  animate(group, t) { // marches on the spot: left, right
    const d = group.getObjectByName('drum'), b = t * TAU / 1.2, h = Math.abs(Math.sin(b)); d.position.y = 0.09 * h; d.rotation.z = 0.12 * Math.sin(b); const k = 1 - h; d.scale.set(1 + 0.03 * k, 1 - 0.07 * k, 1 + 0.03 * k);
  },
  variants: [{ label: 'Loop', opts: { shape: 'loop' } }, { label: 'Circle', opts: { shape: 'circle' } }, { label: 'Straight line', opts: { shape: 'line' } }, { label: 'Follows a track', opts: { shape: 'track' } }],
  hitbox: [{ type: 'cylinder', size: [0.5, 0.4], pos: [0, 0, 0], sensor: true, note: 'drum, to click on in the editor; never blocks Lad' }],
  notes: 'A chunky toy marching drum. The fat arrow on its skin shows the route: loop, circle, straight line or along a track. It marches on the spot. A marker for the maker: in play only the creatures are seen.',
};

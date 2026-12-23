import { Model, M, THREE, V3, TAU, rng, clamp, ball, tube, loft, warp, sstep, paint, picture } from '../worldkit.js';
import { shine } from './_plain.js';
// One ordinary tree (same height, same crown, same trunk line), made in six different ways for w to compare.
const CY = 2.42, RX = 1.24, RY = 1.24, PIVOT = 1.5; // crown centre and radii
const crownPt = (a, p, k = 1) => V3(Math.sin(a) * Math.cos(p) * RX * k, CY - PIVOT + Math.sin(p) * RY * k * (p < 0 ? 0.72 : 1), Math.cos(a) * Math.cos(p) * RX * k); // a round, p up
const egg = (ws, hs, k = 1) => { const g = ball(1, ws, hs, RX * k, RY * k, RX * k); return warp(g, (v) => { if (v.y < 0) v.y *= 0.72; }).translate(0, CY - PIVOT, 0); };
const up = (y) => clamp((y - (CY - PIVOT) + 0.8) / 2); // 0 under the crown, 1 at its top
const roots = (g, n, amt, h = 0.5) => warp(g, (v) => { const k = 1 - sstep(0, h, v.y), c = 1 + amt * k * Math.cos(Math.atan2(v.x, v.z) * n); v.x *= c; v.z *= c; });
const trunk = (seg = 10, r = 0.25) => loft([[0, r * 2.1, r * 2.1], [0.16, r * 1.5, r * 1.5], [0.5, r * 1.1, r * 1.1], [1.7, r, r]], { seg, rings: 6, capA: false, capB: false });
const lerp = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

export const STYLES = {
  // 1. Overlapping leaf clumps, each a thick pointed pad, sunny tips over deep shade. Ridged trunk that twists.
  clumps(m, top) {
    m.add(egg(12, 8, 0.86), M(0x2c8f45, { glow: 0.05 }), { in: top, ao: false });
    const rows = [[-0.45, 9, 0x46b84c, 0.85], [-0.02, 9, 0x5ccc4c, 0.9], [0.42, 8, 0x7bde50, 0.85], [0.84, 6, 0x9deb58, 0.8], [1.2, 4, 0xb8f566, 0.75]], pad = M(0xffffff, { side: THREE.DoubleSide });
    rows.forEach(([p0, n, col, w], r) => { for (let i = 0; i < n; i++) { const a0 = (i + (r % 2) * 0.5) / n * TAU, W = TAU / n * 0.62, pos = [], c = [], idx = [], cols = 4, R = 3;
      for (let j = 0; j <= R; j++) for (let q = 0; q <= cols; q++) { const s = q / cols * 2 - 1, t = j / R, wide = [0.8, 1.05, 1.05, 0.72][j], tip = t * (1 - 0.4 * s * s), v = crownPt(a0 + s * W * wide, Math.min(1.5, p0 + 0.42 - tip * 0.86 * w), 0.88 + 0.1 * t + 0.1 * (1 - s * s) * Math.sin(Math.PI * (0.15 + t * 0.75))); pos.push(v.x, v.y, v.z);
        const k = new THREE.Color(lerp(lerp(col, 0x1f7a40, 0.45), col, sstep(0, 0.75, t))); c.push(k.r, k.g, k.b); if (j < R && q < cols) { const A = j * (cols + 1) + q; idx.push(A, A + cols + 1, A + 1, A + 1, A + cols + 1, A + cols + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); m.add(g, pad, { in: top, ao: false }); } });
    m.add(warp(roots(trunk(12, 0.27), 4, 0.3, 0.9), (v) => { const t = v.y * 0.7, x = v.x, z = v.z; v.x = x * Math.cos(t) - z * Math.sin(t); v.z = x * Math.sin(t) + z * Math.cos(t); }), M(0xa3643c));
  },
  // 2. A smooth crown whose leaves are all painted: big rounded bunches, light on their shoulders and dark between.
  painted(m, top) {
    const tex = picture('tree-painted', 1024, 512, (g, w, h) => { g.fillStyle = '#23783c'; g.fillRect(0, 0, w, h); const rowsN = 6;
      for (let r = rowsN; r >= 0; r--) { const y = (r + 0.2) * h / rowsN, n = 10, t = 1 - r / rowsN, R = 78, hue = [lerp(0x2c9046, 0x5fd048, t), lerp(0x3fae48, 0x9cea58, t), lerp(0x55c24a, 0xc6f774, t)];
        for (let i = 0; i < n; i++) for (const o of [-w, 0, w]) { const x = (i + (r % 2) * 0.5) * w / n + o; if (x < -150 || x > w + 150) continue; const lobe = (dx, dy, s, c) => { g.fillStyle = '#' + c.toString(16).padStart(6, '0'); g.beginPath(); for (const [px, py, pr] of [[-0.55, 0.1, 0.5], [0.55, 0.1, 0.5], [0, 0.3, 0.55], [0, -0.3, 0.75]]) { g.moveTo(x + dx + px * R * s + pr * R * s, y + dy + py * R * s); g.arc(x + dx + px * R * s, y + dy + py * R * s, pr * R * s, 0, TAU); } g.fill(); };
          lobe(0, 12, 1.08, 0x1f6d38); lobe(0, 0, 1, hue[0]); lobe(-8, -14, 0.72, hue[1]); lobe(-16, -26, 0.36, hue[2]); } } });
    m.add(warp(egg(18, 12), (v) => { const a = Math.atan2(v.x, v.z), k = 1 + 0.045 * Math.cos(a * 5) * Math.cos((v.y - 0.9) * 3); v.x *= k; v.z *= k; }), M(0xffffff, { tex, glow: 0.2 }), { in: top, ao: false });
    const bark = paint('bark-painted', 128, 128, 1, (g, w, h) => { g.fillStyle = '#b87646'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (const [x, y, l, c] of [[20, 10, 60, '#8a5030'], [52, 60, 56, '#8a5030'], [88, 20, 70, '#8a5030'], [34, 84, 34, '#d99a62'], [70, 8, 40, '#d99a62'], [112, 70, 44, '#d99a62']]) { g.strokeStyle = c; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y + l / 2, x, y + l); g.stroke(); } });
    m.add(roots(trunk(10), 5, 0.2), M(0xffffff, { tex: bark, glow: 0.12 }));
  },
  // 3. Soft leafy edges: a round core wrapped in cut-out sprays of leaves, all lit as one soft ball. Pale trunk with dark marks.
  feathery(m, top) {
    const tex = picture('tree-spray', 256, 256, (g, w, h) => { const R = rng(4); g.translate(w / 2, h / 2); for (let i = 0; i < 30; i++) { const k = i / 30, a = i * 2.4, q = Math.sqrt(1 - k) * 88, l = 0.78 + 0.22 * k + (R() - 0.5) * 0.08; g.save(); g.rotate(a); g.translate(q, 0); g.rotate((R() - 0.5) * 0.9); const v = Math.round(255 * Math.min(1, l)); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-32, 0); g.quadraticCurveTo(0, -32, 38, 0); g.quadraticCurveTo(0, 32, -32, 0); g.fill(); g.restore(); } });
    const mat = M(0xffffff, { tex, alphaTest: 0.5, side: THREE.DoubleSide, rim: 0.1 }), R = rng(7), N = 46, C0 = V3(0, CY - PIVOT, 0);
    const tone = (y) => new THREE.Color(lerp(0x3fb455, 0xb4f763, sstep(0.05, 0.9, up(y))));
    m.add(egg(12, 8, 0.8), M(0x2f9447), { in: top, ao: false });
    for (let i = 0; i < N; i++) { const p = Math.asin(1 - 2 * (i + 0.5) / N), a = i * 2.39996, v = crownPt(a, p, 0.88), out = v.clone().sub(C0).normalize(), g = new THREE.PlaneGeometry(1.12, 1.12, 1, 1); g.lookAt(out.clone().add(V3((R() - 0.5) * 0.7, 0.25 + (R() - 0.5) * 0.5, (R() - 0.5) * 0.7))); g.translate(v.x, v.y, v.z);
      const P = g.attributes.position, n = [], c = []; for (let q = 0; q < P.count; q++) { const d = V3().fromBufferAttribute(P, q).sub(C0).normalize(), k = tone(P.getY(q)); n.push(d.x, d.y, d.z); c.push(k.r, k.g, k.b); } g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); m.add(g, mat, { in: top, ao: false }); }
    const birch = paint('bark-birch', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fbf3e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#8b7468'; for (const [x, y, l] of [[8, 20, 34], [66, 48, 40], [20, 84, 30], [84, 108, 32]]) { g.beginPath(); g.ellipse(x + l / 2, y, l / 2, 5, 0, 0, TAU); g.fill(); } });
    m.add(roots(trunk(10, 0.22), 4, 0.12), M(0xffffff, { tex: birch, glow: 0.12 }));
  },
  // 4. A shiny inflated toy: fat glossy bubbles pressed together, candy-smooth trunk with round toes.
  toy(m, top) {
    const g0 = shine(0x4fd05a, { glow: 0.1, reflect: 0.08 }), sh = (x, y, z) => 0.72 + 0.3 * sstep(-0.7, 0.4, y);
    for (const [a, p, r] of [[0, 1.57, 0.8], ...[0, 1, 2, 3, 4].map((i) => [i / 5 * TAU + 0.35, 0.02, 0.76])]) { const v = crownPt(a, p, p > 1 ? 0.52 : 0.58); m.add(ball(r, 12, 7), g0, { in: top, p: [v.x, v.y, v.z], shade: sh, ao: false }); }
    m.add(loft([[0, 0.2, 0.2], [0.1, 0.36, 0.36], [0.35, 0.33, 0.33], [0.9, 0.24, 0.24], [1.8, 0.26, 0.26]], { seg: 12, rings: 7, capB: false }), shine(0xc27a4a));
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.8; m.add(ball(0.2, 8, 6, 1, 0.8, 1.35), shine(0xc27a4a), { p: [Math.sin(a) * 0.34, 0.1, Math.cos(a) * 0.34], r: [0, a, 0] }); }
  },
  // 5. Crisp and cut: chunky boulders of leaf with broad flat planes, each plane one clean tone. Squared trunk.
  crisp(m, top) {
    const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; }, leaf = M(0xffffff, { rim: 0 });
    for (const [x, y, z, r, s] of [[0, 1.3, 0, 0.92, 3], [-0.55, 0.62, 0.3, 0.78, 5], [0.6, 0.68, 0.12, 0.76, 9], [0, 0.6, -0.55, 0.74, 14]]) {
      const R = rng(s), jit = new Map(), g = new THREE.IcosahedronGeometry(r, 1), P = g.attributes.position, v = V3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const key = v.toArray().map((q) => Math.round(q * 50)).join(); if (!jit.has(key)) jit.set(key, 0.92 + R() * 0.18); v.multiplyScalar(jit.get(key)); P.setXYZ(i, v.x, v.y, v.z); }
      const f = flat(g), N = f.attributes.normal, c = []; for (let i = 0; i < N.count; i += 3) { const l = clamp(0.42 + N.getY(i) * 0.4 + (y + f.attributes.position.getY(i) - 0.9) * 0.18 - N.getX(i) * 0.12), k = new THREE.Color(lerp(0x2aa05a, 0xc0f55e, Math.round(l * 6) / 6)); for (let q = 0; q < 3; q++) c.push(k.r, k.g, k.b); }
      f.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); m.add(f, leaf, { in: top, p: [x, y, z], ao: false }); }
    m.add(flat(loft([[0, 0.52, 0.52], [0.45, 0.28, 0.28], [1.8, 0.24, 0.24]], { seg: 6, rings: 2, capA: false, capB: false })), M(0xc07a4a, { rim: 0 }));
  },
  // 6. Billowy and sunlit: one smooth cloud of leaf, washed from cool shade to warm light, with a few loose leaf marks.
  sunlit(m, top) {
    const tex = picture('tree-sunlit', 1024, 512, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of [[0, '#d6fb74'], [0.3, '#94e455'], [0.55, '#52c251'], [0.8, '#2a9a57'], [1, '#1f7f55']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
      const R = rng(11); for (let i = 0; i < 44; i++) { const x = (i % 11 + 0.5 + (R() - 0.5) * 0.5 + (((i / 11) | 0) % 2) * 0.5) * w / 11, y = h * (0.2 + 0.17 * ((i / 11) | 0) + (R() - 0.5) * 0.06), a = 1.2 + (R() - 0.5), s = 1.1 + R() * 0.4; for (const o of [0, -w]) { g.save(); g.translate(x + o, y); g.rotate(a); g.scale(s, s); g.fillStyle = i % 3 ? 'rgba(232,255,150,0.5)' : 'rgba(22,110,70,0.35)'; g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(0, -17, 22, 0); g.quadraticCurveTo(0, 17, -20, 0); g.fill(); g.restore(); } } });
    m.add(warp(egg(22, 14, 0.98), (v) => { const a = Math.atan2(v.x, v.z), y = v.y - (CY - PIVOT), q = Math.hypot(v.x, v.z) / RX, k = 1 + 0.1 * Math.abs(Math.sin(a * 2.5 + (y > 0.15 ? 0.6 : 0))) * q - 0.09 * Math.exp(-(((y - 0.2) / 0.16) ** 2)) * q; v.x *= k; v.z *= k; }), M(0xffffff, { tex, glow: 0.18 }), { in: top, ao: false });
    m.add(warp(roots(trunk(12), 3, 0.35, 0.6), (v) => { v.x += 0.1 * Math.sin(v.y * 1.8); }), M(0xbd7f52, { glow: 0.12 }), { shade: (x, y, z, nx) => (nx > 0.35 ? 0.74 : 1) });
  },
};
export function buildStyle(style) { const m = new Model(), top = m.node('crown', [0, PIVOT, 0]); STYLES[style](m, top); return m.done({ ao: 0.4 }); }

// Ledge Platform: a slim shelf you jump up through. Driftwood boards with a wavy front edge and daylight between them, held by two
// posts at the back with carved, curled brackets, and a garland of ivy under the front edge. The slab is only 17 cm thick, so it can
// never be mistaken for solid ground from the side. The other looks swap the material: stepping stones, enamel steel, wafer and icing.
import { Model, THREE, M, mats, paint, softBlobs, rng, TAU, V3, rbox, extrude, tube, ring, lathe, ball, spread, clamp, arrowPts, turnUV, shiftUV, css, tint } from '../worldkit.js';
import { hash } from './_sideland.js';

const T = 0.17, GAP = 0.045; // slab thickness, daylight between boards
const waferTex = () => paint('vwwafer', 128, 128, 0.5, (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = 'rgba(168,84,30,0.32)'; g.beginPath(); g.roundRect(i * 64 + 9, j * 64 + 9, 46, 46, 9); g.fill(); g.fillStyle = 'rgba(255,240,205,0.35)'; g.beginPath(); g.roundRect(i * 64 + 15, j * 64 + 17, 38, 36, 7); g.fill(); } });
const caneTex = () => paint('vwcane', 128, 64, [1, 0.5], (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff5f86'; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(0, i * h); g.lineTo(w, (i + 1) * h); g.lineTo(w, (i + 1.5) * h); g.lineTo(0, (i + 0.5) * h); g.closePath(); g.fill(); } });
const enamelTex = () => paint('vwenamel', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 3, 14, 20, 50, ['#8d96b8', '#ffffff'], 0.14); });
const lifted = (tex, emissive) => M(0xffffff, { tex, emissive, glow: 0.24 }); // warm bounce, so the shaded undersides never go muddy
const LOOKS = {
  wood: { slab: [0xffd59c, 0xf2b272, 0xffe4bc, 0xe6a25e], arrow: 0xfff6e0, mat: () => lifted('wood', 0x8a5c38), post: 0xf0b070, postMat: () => lifted('wood', 0x8a5c38), under: 'ivy' },
  stone: { slab: [0xf6ecdc, 0xd8cdee, 0xe9e0ea, 0xfff4e2], arrow: 0x9a7fe0, mat: () => lifted('stone', 0x7c6c96), post: 0xd8ccf0, postMat: () => lifted('stone', 0x7c6c96), under: 'moss' },
  metal: { slab: [0x7cc0ff, 0x68b0f8], arrow: 0xffd34a, mat: () => M(0xffffff, { tex: enamelTex(), kind: 'gloss', reflect: 0.08 }), post: 0xdce8fb, postMat: () => M(0xffffff, { tex: enamelTex(), kind: 'gloss', reflect: 0.08 }), under: 'lamps' },
  candy: { slab: [0xffcb80, 0xffd898], arrow: 0xfffaf0, mat: () => M(0xffffff, { tex: waferTex() }), post: 0xffffff, postMat: () => M(0xffffff, { tex: caneTex(), kind: 'gloss', reflect: 0.06 }), under: 'icing' },
};
const size = (o = {}) => { const s = o.size || [3, 0.4, 2]; return [Math.max(0.6, s[0]), Math.max(0.2, s[1]), Math.max(0.5, s[2])]; };
const legsOf = (o) => Math.max(0, o.legs ?? 3);
const postsAt = (w) => { const n = Math.max(2, Math.round(w / 3.4) + 1), e = w / 2 - Math.min(0.35, w * 0.16); return w < 1.2 ? [0] : Array.from({ length: n }, (_, i) => -e + 2 * e * i / (n - 1)); };
// scroll bracket in the XY plane: grows up the post from (0, -drop) and curls out under the shelf towards +x
const bracket = (reach, drop) => { const pts = [[0, -drop], [0.02, -drop * 0.62], [reach * 0.24, -drop * 0.3], [reach * 0.62, -0.13], [reach * 0.93, -0.1]]; const c = [reach * 0.93, -0.19]; for (let i = 1; i < 7; i++) { const a = Math.PI / 2 - i * 0.95, r = 0.09 - i * 0.0115; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return tube(pts.map((p) => [p[0], p[1], 0]), (v) => 0.052 - v * 0.02, (v) => 0.05 + 0.03 * Math.sin(v * Math.PI) - v * 0.022, { seg: 6, rings: 20, up: V3(1, 0, 0), square: 3 }); };
const leaf = (L) => { const w = L * 0.36; const g = new THREE.BufferGeometry(), P = [0, 0, 0, -w, -L * 0.36, 0.0, 0, -L * 0.45, L * 0.14, w, -L * 0.36, 0, 0, -L, 0.02]; g.setAttribute('position', new THREE.Float32BufferAttribute([[0, 1, 2], [0, 2, 3], [1, 4, 2], [2, 4, 3], [0, 2, 1], [0, 3, 2], [1, 2, 4], [2, 3, 4]].flat().flatMap((i) => P.slice(i * 3, i * 3 + 3)), 3)); g.computeVertexNormals(); return g; };

export default {
  id: 'vw_ledge', label: 'Ledge Platform', family: 'Side view kit', size: [3, 0.4, 2],
  build(opts = {}) {
    const m = new Model(), [w, h, d] = size(opts), legs = legsOf(opts), key = LOOKS[opts.look] ? opts.look : 'wood', K = LOOKS[key], seed = opts.seed ?? 1, R = rng(seed * 91 + 3);
    const slab = K.mat(), post = K.postMat(), trim = M(0xffffff, { kind: key === 'wood' || key === 'stone' ? 'matte' : 'gloss' }), y0 = h - T;
    // ---- the shelf: rows of boards along x, joints staggered, front row with a wavy edge that is straight again at both ends
    const rows = spread(d, key === 'wood' ? 0.5 : 0.66), piece = key === 'stone' ? 1 : key === 'candy' ? 1.25 : key === 'metal' ? 1.5 : 3.1;
    for (const { i, x: z, p } of rows) {
      const front = i === rows.length - 1, back = i === 0, n = Math.max(1, Math.round(w / piece)), cut = [-w / 2]; for (let j = 1; j < n; j++) cut.push(-w / 2 + (j + (i % 2 ? 0.2 : -0.2) * (key === 'metal' || key === 'candy' ? 0 : 1)) * w / n); cut.push(w / 2);
      const z0 = z - p / 2 + (back ? 0 : GAP / 2), z1 = z + p / 2 - (front ? 0 : GAP / 2);
      for (let j = 0; j < n; j++) { const a = cut[j] + (j ? 0.012 : 0), b = cut[j + 1] - (j < n - 1 ? 0.012 : 0), L = b - a, tone = K.slab[Math.floor(hash(i, j, seed, 2) * K.slab.length + i) % K.slab.length], dip = key === 'stone' ? hash(i, j, seed) * 0.014 : key === 'wood' ? (i % 2) * 0.008 : 0; let g;
        if (key === 'wood' && (front || back)) { const m0 = Math.max(2, Math.round(L / 0.36)), e = [], f = (x) => { const t = clamp(Math.min(x + w / 2, w / 2 - x) / 0.3); return t * (0.028 * Math.sin(x * 2.9 + seed) + 0.02 * Math.sin(x * 6.1 + seed * 2) + 0.012); };
          for (let q = 0; q <= m0; q++) { const x = a + L * q / m0; e.push([x, front ? -z1 - f(x) : -z0 + f(x)]); }
          const inner = front ? z0 : z1; const o = [...e, [b, -inner], [a, -inner]]; if (back && !front) o.reverse(); g = extrude(o, T, { bevel: 0.032, round: 0.03, steps: 1, bseg: 1 }); g.rotateX(-Math.PI / 2); turnUV(g); shiftUV(g, R() * 3, R() * 5); g.translate(0, y0 + T / 2 - dip, 0); m.add(g, slab, { tone, shade: under(h) }); continue; }
        g = rbox(L, T - dip, z1 - z0, key === 'candy' ? 0.045 : 0.035, { seg: 1 }); if (key === 'wood') turnUV(g); if (key !== 'candy') shiftUV(g, R() * 3, R() * 5); m.add(g, slab, { p: [(a + b) / 2, y0, (z0 + z1) / 2], tone, shade: (x, y, z, nx, ny) => (ny < -0.6 ? 0.78 : 1) }); }
    }
    // up arrows: on top for the high camera, on the front edge for the side view
    for (const { x } of spread(w, 1.5)) { const k = Math.min(0.62, d * 0.36); m.add(extrude(arrowPts(k * 0.95, k * 1.1, 0.42), 0.04, { bevel: 0.01, round: 0.04, steps: 2, bseg: 1 }), trim, { p: [x, h + 0.002, d / 2 - 0.3 - k * 0.3], r: [-Math.PI / 2, 0, 0], tone: K.arrow }); }
    // ---- frame underneath: a beam from back to front over every post
    const zp = -d / 2 + Math.min(0.24, d * 0.2), by = Math.min(0.15, Math.max(0.05, h - T + 0.06)), xs = postsAt(w), drop = Math.max(0.42, h - T + 0.3), tone2 = tint(K.post, -0.05), long = legs > 0.05;
    xs.forEach((x, i) => {
      const beam = key === 'candy' ? tube([[x, y0 - 0.055, -d / 2 + 0.1], [x, y0 - 0.055, 0], [x, y0 - 0.055, d / 2 - 0.12]], 0.075, 0.07, { seg: 8, rings: 1 }) : rbox(0.17, by, d - 0.22, 0.035, { seg: 1 }); m.add(key === 'wood' ? turnZ(beam) : beam, key === 'candy' ? trim : post, { p: key === 'candy' ? [0, 0, 0] : [x, y0 - by + 0.015, 0], tone: key === 'candy' ? 0xff8fbe : K.post });
      // curled brackets left and right of the post (only inwards at the ends of the shelf)
      const reach = Math.min(0.72, w * 0.26), dirs = xs.length === 1 ? [-1, 1] : i === 0 ? [1] : i === xs.length - 1 ? [-1] : [-1, 1];
      for (const s of dirs) m.add(bracket(reach, drop), key === 'metal' ? trim : key === 'candy' ? trim : post, { p: [x + s * 0.07, y0 + 0.02, zp], s: [s, 1, 1.25], tone: key === 'metal' ? 0xffcf52 : key === 'candy' ? 0xffd0e4 : tint(K.post, 0.05) });
      // the post, or a short turned pendant when the shelf floats
      const len = long ? legs + y0 - 0.01 : 0, yb = long ? -legs : y0 - drop - 0.12, L = y0 - yb, r = 0.1, prof = long ? [[0, 0], [r * 1.75, 0, 0.02], [r * 1.65, 0.12, 0.05], [r * 1.05, 0.24, 0.06], ...(L > 2 ? [[r * 0.9, L * 0.5, 0.2]] : []), [r, L - 0.05], [0, L - 0.05]] : [[0, 0], [r * 0.7, 0.05, 0.04], [r * 0.7, 0.1, 0.03], [r * 1.15, 0.16, 0.03], [r, 0.22, 0.03], [r, L - 0.05], [0, L - 0.05]];
      if (key === 'stone' && long) { const n = Math.max(1, Math.round(L / 0.55)); for (let j = 0; j < n; j++) { const q = r * (j ? 1.12 : 1.6) + hash(i, j, seed) * 0.014, H = L / n; m.add(lathe([[0, 0], [q, 0], [q * (j ? 1 : 0.85), H], [0, H]], { seg: 9, fillet: 0.04, steps: 1 }), post, { p: [x, yb + j * H, zp], r: [0, j, 0], tone: K.slab[(j + i) % 4], shade: (a, y) => (y < 0.03 || y > H - 0.03 ? 0.8 : 1) }); } }
      else m.add(lathe(prof, { seg: 9, steps: 1, fillet: 0.03, cos: 0.3 }), post, { p: [x, yb, zp], tone: K.post });
      const wrapY = y0 - drop - 0.02; if (key === 'wood') for (let j = 0; j < 3; j++) m.add(ring(wrapY + j * 0.055, r * 1.14, r * 1.14, 0.032, 0.03, { n: 8, seg: 5, rings: 10 }), mats.rope(0xffe6b8), { p: [x, 0, zp] });
      else m.add(lathe([[r * 0.8, 0], [r * 1.4, 0.02], [r * 1.4, 0.12], [r * 0.8, 0.14]], { seg: 10, fillet: 0.02, steps: 1 }), trim, { p: [x, wrapY, zp], tone: key === 'metal' ? 0xffcf52 : key === 'candy' ? 0xffffff : 0xffc866 });
    });
    under2[K.under](m, { w, h, d, y0, xs, seed, trim, R, tone2 });
    return m.done({ ao: 0, ground: false });
  },
  variants: [
    { label: 'Wood 3 x 2 m', opts: {} }, { label: 'Stone', opts: { look: 'stone' } }, { label: 'Metal', opts: { look: 'metal' } }, { label: 'Candy', opts: { look: 'candy' } },
    { label: 'Floating, no posts', opts: { legs: 0 } }, { label: 'Small 1 x 1 m', opts: { size: [1, 0.4, 1], legs: 1.5 } }, { label: 'Long 9 x 2 m', opts: { size: [9, 0.4, 2], seed: 3 } }, { label: 'Deep 5 x 4 m', opts: { size: [5, 0.4, 4], look: 'stone', legs: 2 } },
  ],
  hitbox: (opts = {}) => { const [w, h, d] = size(opts), legs = legsOf(opts); return [{ type: 'box', size: [w, T, d], pos: [0, h - T, 0], oneWay: true, note: 'jump up through it, land on top' }, ...(legs > 0.05 && d >= 1.4 ? postsAt(w).map((x) => ({ type: 'cylinder', size: [0.12, legs + h - T], pos: [x, -legs, -d / 2 + Math.min(0.24, d * 0.2)], note: 'post, at the back' })) : [])]; },
  notes: 'A slim shelf of driftwood boards with a wavy front edge, two posts at the back with curled carved brackets, and a garland of ivy with small flowers underneath. Jump up through it from below and land on top; the arrows on the boards say so. Brackets and garland are only for show. The posts are solid, except on ledges less than 1.4 m deep, where they would block the way. Posts can be any length or left out, and stone, metal and candy are the other looks.',
};
const under = () => (x, y, z, nx, ny) => (ny < -0.6 ? 0.78 : 1);
const turnZ = (g) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) + p.getY(i), p.getZ(i)); return g; };

// ---------------------------------------------------------------- what hangs under the front edge
const under2 = {
  ivy(m, { w, d, y0, seed, trim, R }) {
    const z = d / 2 - 0.09, pts = [], n = Math.max(3, Math.round(w / 0.4)), f = (x) => y0 - 0.035 - 0.055 * (1 + Math.sin(x * 3.4 + seed)) * clamp(Math.min(x + w / 2, w / 2 - x) / 0.4); for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (w - 0.24); pts.push([x, f(x), z + 0.02 * Math.sin(x * 5)]); }
    m.add(tube(pts, 0.022, 0.022, { seg: 4, rings: n * 2 }), trim, { tone: 0x4f9a34 }); const G = [0x52c63c, 0x7ed947, 0x38ad44];
    for (const { i, x, p } of spread(w - 0.3, 0.62)) { const big = hash(i, seed, 1), k = big > 0.55 ? 5 : 3, L = big > 0.55 ? 4 : 2;
      for (let s = 0; s < L; s++) for (const q of s ? [-1, 1] : [-1, 0, 1]) { if (s === L - 1 && q === 1) continue; const X = x + (big - 0.5) * p * 0.4 + q * (0.1 - s * 0.012), Y = f(x) - s * 0.105 + (q ? 0 : 0.02); m.add(leaf(0.19 + R() * 0.05 - s * 0.012), trim, { p: [X, Y, z + 0.03 + R() * 0.02], r: [-0.25 - R() * 0.3, q * 0.5, q * 0.75 + (R() - 0.5) * 0.4], tone: G[(i + s + q + 3) % 3], shade: 1 - s * 0.03 }); }
      if (k === 5) flower(m, trim, [x + (big - 0.5) * p * 0.4 + 0.07, f(x) - 0.03, z + 0.085], i % 2 ? 0xffffff : 0xff8fc4); }
  },
  moss(m, { w, d, y0, h, seed, trim }) {
    const mat = lifted('leaves', 0x5c9a3c); for (const { i, x, p } of spread(w, 0.8)) { const k = hash(i, seed, 4); if (k < 0.25) continue; const W = Math.min(p * 0.82, 0.4 + k * 0.3), o = [[-W / 2, 0.06], [W / 2, 0.06]], n = W > 0.52 ? 3 : 2; for (let j = n - 1; j >= 0; j--) { const c = (j + 0.5) / n * W - W / 2, q = W / n / 2, len = 0.1 + hash(i, j, seed) * 0.16; o.push([c + q * 0.92, 0, 0.02], [c + q * 0.85, -len, q * 0.8], [c - q * 0.85, -len, q * 0.8], [c - q * 0.92, 0, 0.02]); }
      m.add(extrude(o.reverse().map((v) => v).reverse(), 0.1, { bevel: 0.034, round: 0.03, steps: 2, bseg: 1 }), mat, { p: [x + (k - 0.6) * 0.2, h - 0.055, d / 2 + 0.012], tone: k > 0.6 ? 0xb8f05a : 0x92e050 }); if (k > 0.72) flower(m, trim, [x, h - 0.05, d / 2 + 0.07], 0xffd3ec); }
  },
  lamps(m, { w, d, y0, trim }) { // festoon of warm bulbs
    const z = d / 2 - 0.1, n = Math.max(2, Math.round(w / 0.75)), a = w - 0.24, pts = []; for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4), q = (u * n) % 1; pts.push([(u - 0.5) * a, y0 - 0.01 - 0.4 * q * (1 - q), z]); } m.add(tube(pts, 0.014, 0.014, { seg: 4, rings: n * 5 }), trim, { tone: 0x3f56a0 });
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * a, y = y0 - 0.12; m.add(lathe([[0.03, -0.05], [0.04, -0.04], [0.04, 0.02], [0, 0.03]], { seg: 8, fillet: 0.01, steps: 1 }), trim, { p: [x, y, z], tone: 0xffcf52 }); m.add(ball(0.062, 9, 7, 1, 1.15, 1), M(0xffffff, { kind: 'glow' }), { p: [x, y - 0.095, z], tone: [0xfff0a0, 0xffb8d4, 0xb4f0ff][i % 3], ao: false }); }
    for (const x of [-w / 2 + 0.09, w / 2 - 0.09]) for (const z2 of [-d / 2 + 0.09, d / 2 - 0.09]) m.add(ball(0.04, 8, 4, 1, 0.5, 1), trim, { p: [x, y0 + T, z2], tone: 0xffd65a });
  },
  icing(m, { w, h, d, seed, trim }) { // pink icing over the front edge, gumdrops along the back
    const n = Math.max(2, Math.round(w / 0.3)), p = w / n, o = [[w / 2 - 0.01, 0.0, 0.03], [-w / 2 + 0.01, 0, 0.03]]; for (let j = 0; j < n; j++) { const c = -w / 2 + (j + 0.5) * p, q = p / 2, len = 0.13 + hash(j, seed, 5) * 0.16; o.push([c - q * 0.86, -0.075, 0.02], [c - q * 0.8, -len, q * 0.78], [c + q * 0.8, -len, q * 0.78], [c + q * 0.86, -0.075, 0.02]); }
    m.add(extrude(o, 0.09, { bevel: 0.034, round: 0.03, steps: 2, bseg: 1 }), trim, { p: [0, h + 0.004, d / 2 + 0.01], tone: 0xff8fc6 }); m.add(rbox(w - 0.02, 0.05, 0.2, 0.024, { seg: 1 }), trim, { p: [0, h - 0.034, d / 2 - 0.09], tone: 0xff8fc6 });
    const cs = [0xfff27a, 0x9be8ff, 0xffffff, 0xb8f59a]; for (let i = 0; i < Math.round(w * 5); i++) m.add(new THREE.BoxGeometry(0.075, 0.022, 0.028), trim, { p: [(hash(i, seed, 1) - 0.5) * (w - 0.2), h + 0.02, d / 2 - 0.04 - hash(i, seed, 2) * 0.1], r: [0, hash(i, 3) * 6, 0], tone: cs[i % 4] });
  },
};
function flower(m, mat, p, c) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; m.add(ball(0.036, 6, 3, 1, 1, 0.5), mat, { p: [p[0] + Math.cos(a) * 0.042, p[1] + Math.sin(a) * 0.042, p[2]], tone: c }); } m.add(ball(0.028, 6, 4, 1, 1, 0.7), mat, { p: [p[0], p[1], p[2] + 0.018], tone: 0xffcf3a }); }

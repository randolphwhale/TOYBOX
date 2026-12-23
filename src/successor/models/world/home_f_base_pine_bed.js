// Pine Bed: a headboard inlaid with a moon and stars, a fat patchwork quilt hanging over both sides, one dented pillow and a tucked-in bear.
// Nodes: `mattress` (pivot on the slats, squash its scale y), and inside it `pillow` and `bear` (pivots where they rest).
// opts: state 'made' | 'up' (someone just got up: a corner of the quilt is turned back), quilt 'moon' | 'rose' | 'lilac'.
import { Model, THREE, C, V3, TAU, clamp, mix, sstep, rbox, pillow, lathe, tube, ball, extrude, starPts, smooth, paint, css, M } from '../worldkit.js';
import { pine, cloth, CREAM, landing } from './_bedroom.js';

const QUILT = {
  moon: { pale: 0xbfd8ff, a: 0x4f86f2, b: 0x9cc4ff, line: 0xbdd6ff, trim: 0x4f86f2 },
  rose: { pale: 0xffc9d6, a: 0xf5628a, b: 0xffb0c4, line: 0xffcbd8, trim: 0xf5628a },
  lilac: { pale: 0xe0d0ff, a: 0xa678f0, b: 0xd0b4ff, line: 0xe0ccff, trim: 0xa678f0 },
};
const SLAT = 0.24, TOP = 0.455, P = 0.3;             // mattress underside, top of the mattress, patch size in metres
const HALF = 0.9, LONG = 1.2, FOOT = 0.855;          // the quilt lies in cloth space: s across (6 patches), t from foot to head (4 patches)
const FLAT = 0.5, RAD = 0.16, BEND = FLAT + RAD * Math.PI / 2;

// Cloth space -> the bed: flat on top, round the edge, and a slightly flared drop down the side. h = lift off the mattress.
function lay(s, t, h = 0) {
  const a = Math.abs(s), k = s < 0 ? -1 : 1; let x, y, nx, ny;
  if (a < FLAT) { x = a; y = TOP; nx = 0; ny = 1; } else if (a < BEND) { const q = (a - FLAT) / RAD; nx = Math.sin(q); ny = Math.cos(q); x = FLAT + RAD * nx; y = TOP - RAD * (1 - ny); }
  else { const d = a - BEND; x = FLAT + RAD + 0.12 * d; y = TOP - RAD - d; nx = 1; ny = 0.12; x += Math.sin(t * 9 + k) * 0.07 * d; }
  const e = clamp(1 - t / 0.1); y -= 0.07 * (1 - Math.sqrt(1 - e * e)) * ny;  // tucked in at the foot
  return V3(k * (x + nx * h), y + ny * h, FOOT - t);
}
const puff = (s, t) => { const u = s / P - Math.floor(s / P), v = t / P - Math.floor(t / P); return 0.006 + 0.052 * Math.pow(Math.max(0, Math.sin(u * Math.PI) * Math.sin(v * Math.PI)), 0.55); };

// Rows of points -> an upward-facing sheet. f(i, j) -> [Vector3, u, v]
function sheet(nu, nv, f) {
  const pos = [], uv = [], idx = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, a, b] = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(a, b); }
  const at = (i) => V3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), tri = (a, b, c) => { const A = at(a); if (at(b).sub(A).cross(at(c).sub(A)).lengthSq() > 1e-12) idx.push(a, b, c); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; tri(a, a + 1, a + w + 1); tri(a, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, -0.2);
}

// 4 x 4 patches of 0.3 m: accent patches with a cream star or moon, cream and pale ones with dots, stripes or checks, all hand stitched.
const patchwork = (key) => { const Q = QUILT[key]; return paint('bed_quilt_' + key, 256, 256, P * 4, (g, w) => {
  const z = w / 4, cream = css(CREAM), a = css(Q.a);
  const star = (x, y, r, n = 5) => { g.beginPath(); starPts(r, r * 0.52, n).forEach(([X, Y]) => g.lineTo(x + X, y - Y)); g.closePath(); g.fill(); };
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * z, y = j * z, cx = x + z / 2, cy = y + z / 2, odd = (i + j) % 2, k = (i * 3 + j * 5) % 4;
    g.save(); g.beginPath(); g.rect(x, y, z, z); g.clip();
    if (!odd) { g.fillStyle = a; g.fillRect(x, y, z, z); g.fillStyle = cream; if (((i + j) / 2) % 2) star(cx, cy + 1, 20); else { g.beginPath(); g.arc(cx - 1, cy, 18, 0, TAU); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(cx + 8, cy - 5, 15, 0, TAU); g.fill(); } }
    else { g.fillStyle = k % 3 ? css(Q.pale) : cream; g.fillRect(x, y, z, z); g.fillStyle = k % 3 ? cream : css(Q.pale); if (k % 3) { g.fillRect(x + 11, y, 13, z); g.fillRect(x + 40, y, 13, z); } else for (const [q, w2] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) { g.beginPath(); g.arc(cx + q, cy + w2, 8, 0, TAU); g.fill(); } }
    g.restore();
    g.setLineDash([6, 5.8]); g.lineWidth = 2; g.strokeStyle = odd ? css(Q.a, 0.6) : 'rgba(255,248,230,0.85)'; g.strokeRect(x + 5, y + 5, z - 10, z - 10); g.setLineDash([]); }
}); };

// A pillow with pinched corners: two skins meeting in a piped seam. dent = how deep a head has pressed it.
const PW = 0.45, PD = 0.235, outline = (u, v) => [PW * u * (1 - 0.07 * (1 - v * v)), PD * v * (1 - 0.1 * (1 - u * u))];
function pillowSkin(up, dent) {
  return sheet(12, 8, (i, j) => { const sq = (q) => Math.sin((q * 2 - 1) * Math.PI / 2), u = sq(i), v = sq(j) * -up, [x, z] = outline(u, v);
    let y = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), 0.42) * (up > 0 ? 0.135 : 0.075); if (up > 0) y -= dent * Math.exp(-(((u + 0.2) / 0.36) ** 2) - ((v / 0.62) ** 2)) * Math.min(1, y / 0.06);
    return [V3(x, 0.08 + up * y, z), x, z]; });
}
const pillowEdge = () => { const o = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) { const q = i / 5 * 2 - 1, [u, v] = [[q, -1], [1, q], [-q, 1], [-1, -q]][k], [x, z] = outline(u, v); o.push(V3(x, 0.08, z)); } return tube(o, 0.016, 0.016, { closed: true, seg: 4, rings: 24 }); };

// An arched board between two posts, with a rounded cap rail for the inlays to sit in.
const arch = (w, lo, hi, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const x = 1 - 2 * i / n; return [x * w, lo + (hi - lo) * Math.pow(Math.cos(x * Math.PI / 2), 1.2), 0]; });
function board(m, wood, z, lo, hi, post) {
  m.add(extrude([[-0.67, 0.13, 0], [0.67, 0.13, 0], ...arch(0.67, lo, hi)], 0.07, { bevel: 0.016, round: 0, bseg: 1 }), wood, { p: [0, 0, z], ao: false, shade: 0.94 });
  m.add(tube(arch(0.68, lo, hi, 10).map(([x, y]) => V3(x, y + 0.012, z)), 0.056, 0.042, { seg: 8, rings: 14, up: V3(0, 1, 0), square: 2.6 }), wood, { tone: 0xffe6c4 });
  for (const s of [-1, 1]) m.add(lathe([[0, 0], [0.066, 0], [0.078, 0.05, 0.03], [0.05, 0.11, 0.02], [0.068, 0.15, 0.03], [0.072, post - 0.08, 0.02], [0.05, post - 0.045, 0.012], [0.05, post - 0.02, 0.01], [0.092, post + 0.055, 0.075], [0, post + 0.135, 0.06]], { seg: 10, steps: 1 }), wood, { p: [s * 0.69, 0, z], tone: 0xfff0d8 });
}
const moonPts = (cx, cy, r) => { const o = [], a0 = 0.62, n = 11; for (let i = 0; i <= n; i++) { const a = mix(a0, TAU - a0, i / n) - 0.5; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]); }
  const A = o[n], B = o[0], c = [cx + r * 0.42 * Math.cos(-0.5), cy + r * 0.42 * Math.sin(-0.5)], R = Math.hypot(A[0] - c[0], A[1] - c[1]), q0 = Math.atan2(A[1] - c[1], A[0] - c[0]); let q1 = Math.atan2(B[1] - c[1], B[0] - c[0]); while (q1 > q0) q1 -= TAU; for (let i = 1; i < 8; i++) { const a = mix(q0, q1, i / 8); o.push([c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, 0]); } return o; };
const starAt = (cx, cy, r) => starPts(r, r * 0.55).map(([x, y]) => [x + cx, y + cy, r * 0.16]);

function bear(m, B) { // asleep on its back, only its head out of the quilt, crown towards the headboard (-Z)
  const fur = cloth(), o = (p, tone, r) => ({ in: B, p, tone, r }), F = 0xe39a55, L = 0xffe3b4, ink = 0x4a2c22;
  m.add(ball(0.125, 13, 9, 1.08, 0.92, 1), fur, o([0, 0.1, 0], F));
  for (const s of [-1, 1]) { m.add(ball(0.047, 8, 5, 1, 0.7, 1), fur, o([s * 0.088, 0.115, -0.085], F)); m.add(ball(0.03, 6, 4, 1, 0.6, 1), fur, o([s * 0.086, 0.136, -0.08], L));
    m.add(tube([[-0.026, 0, 0], [0, 0.004, 0.015], [0.026, 0, 0]], 0.008, 0.008, { seg: 4, rings: 3 }), fur, o([s * 0.046, 0.197, 0.0], ink, [0.1, 0, -s * 0.2])); }
  m.add(ball(0.052, 10, 7, 1.15, 0.7, 0.9), fur, o([0, 0.186, 0.052], L)); m.add(ball(0.02, 6, 4, 1.25, 0.8, 0.9), fur, o([0, 0.222, 0.04], ink));
}

function pose(g, t) {
  const k = landing(t), M0 = g.getObjectByName('mattress'), pl = g.getObjectByName('pillow'), b = g.getObjectByName('bear'); if (!M0) return;
  M0.scale.set(1 - k * 0.03, 1 + k * 0.3, 1);
  const late = Math.max(0, landing(t - 0.14) * -1 - 0.1) * (t % 3 < 0.14 ? 0 : 1), hop = Math.max(0, landing(t - 0.12) * 0.12);
  if (pl) { pl.position.y = pl.userData.y + hop; pl.scale.set(1 - k * 0.04, 1 + k * 0.2 + hop, 1 - k * 0.04); }
  if (b) { b.position.y = b.userData.y + hop * 1.2; b.rotation.z = b.userData.rz + late * 0.1 * Math.sin(t * 14); }
}

export default {
  id: 'home_f_base_pine_bed', label: 'Pine Bed', family: 'Furniture', size: [1.5, 1.0, 2.0],
  build(opts = {}) {
    const key = QUILT[opts.quilt] ? opts.quilt : 'moon', Q = QUILT[key], up = opts.state === 'up', m = new Model(), wood = pine(), cl = cloth();
    // frame
    board(m, wood, -0.915, 0.74, 0.995, 0.82);
    for (const o of [moonPts(-0.03, 0.835, 0.115), starAt(0.175, 0.85, 0.064), starAt(-0.245, 0.815, 0.052)]) m.add(extrude(o, 0.11, { bevel: 0.014, bseg: 1, round: 0 }), cl, { p: [0, 0, -0.915], tone: CREAM, ao: false }); // inlaid right through, so they show on the back too
    board(m, wood, 0.915, 0.4, 0.55, 0.46);
    m.add(extrude(starPts(0.105, 0.058).map(([x, y]) => [x, y, 0.012]), 0.03, { bevel: 0.01, bseg: 1 }), cl, { p: [0, 0.345, 0.955], tone: Q.b });
    for (const s of [-1, 1]) m.add(rbox(0.07, 0.15, 1.8, 0.025), wood, { p: [s * 0.59, 0.12, 0], tone: 0xffe6c4 });
    // mattress, with the hollow of whoever slept there
    const X = m.node('mattress', [0, SLAT, 0]), I = { in: X }, off = { ...I, p: [0, -SLAT, 0], s: up ? [-1, 1, 1] : 1 }; // the turned corner is modelled on the right and mirrored to the left
    const hollow = (x, z) => (up ? 0.05 * Math.exp(-(((x + 0.26) / 0.24) ** 2) - (((z + 0.05) / 0.42) ** 2)) : 0);
    { const g = pillow(1.22, TOP - SLAT - 0.012, 1.72, 0.085, 0.012, up ? 8 : 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.15) p.setY(i, p.getY(i) - hollow(p.getX(i), p.getZ(i))); m.add(smooth(g, 0.2), cl, { ...I, tone: 0xfffaf0, shade: (x, y, z) => 1 - 3.2 * hollow(x, z) }); }
    for (const y of [0.05, 0.15]) m.add(tube([[-0.5, y, -0.855], [-0.6, y, -0.76], [-0.622, y, 0], [-0.6, y, 0.76]], 0.012, 0.012, { seg: 4, rings: 5, caps: false }), cl, { ...I, tone: Q.b }), m.add(tube([[0.5, y, -0.855], [0.6, y, -0.76], [0.622, y, 0], [0.6, y, 0.76]], 0.012, 0.012, { seg: 4, rings: 5, caps: false }), cl, { ...I, tone: Q.b });
    // quilt. The crease runs from A on the head edge to B on the right hem; everything past it is folded back
    const A = [-0.05, LONG], B = [HALF, 0.4], K = [HALF, LONG], dl = Math.hypot(B[0] - A[0], B[1] - A[1]), n = [(A[1] - B[1]) / dl, (B[0] - A[0]) / dl], side = (s, t) => (up ? (s - A[0]) * n[0] + (t - A[1]) * n[1] : -9); // metres past the crease
    const cover = M(0xffffff, { tex: patchwork(key), glow: 0.1, emissive: 0x9a94a8 });
    m.add(sheet(24, 16, (i, j) => { let s = mix(-HALF, HALF, i), t = j * LONG; const q = side(s, t), d = Math.max(0, q), h = 0.004 + puff(s, t) * sstep(0.01, 0.16, -q); s -= d * n[0]; t -= d * n[1]; return [lay(s, t, h), s, t]; }), cover, { ...off, shade: 1 });
    const hem = (s, t0, t1) => tube(Array.from({ length: 13 }, (_, i) => lay(s, mix(t0, t1, i / 12), 0.004)), 0.024, 0.024, { seg: 4, rings: 12 });
    m.add(hem(-HALF, 0.0, LONG), cl, { ...off, tone: Q.trim }); m.add(hem(HALF, 0.0, up ? B[1] : LONG), cl, { ...off, tone: Q.trim });
    if (up) {
      const flip = ([s, t]) => { const d = (s - A[0]) * n[0] + (t - A[1]) * n[1]; return [s - 2 * d * n[0], t - 2 * d * n[1]]; };
      const rim = (q) => flip(q < 0.5 ? [mix(A[0], K[0], q * 2), LONG] : [HALF, mix(LONG, B[1], q * 2 - 1)]), lift = (d) => 0.006 + 0.068 * (1 - Math.exp(-d / 0.035)) + 0.028 * Math.exp(-(((d - 0.07) / 0.06) ** 2)) * sstep(0, 0.03, d);
      const flap = (q, b, x = 0) => { const e = rim(q), s = mix(mix(A[0], B[0], q), e[0], b), t = mix(mix(A[1], B[1], q), e[1], b); return [lay(s, t, lift(-side(s, t)) + x), s, t]; };
      m.add(sheet(14, 7, (i, j) => flap(1 - i, j)), cl, { ...off, tone: Q.line });
      m.add(tube(Array.from({ length: 21 }, (_, i) => flap(i / 20, 1, -0.004)[0]), 0.026, 0.026, { seg: 4, rings: 24 }), cl, { ...off, tone: Q.trim });
    }
    // the sheet's edge folded over the quilt, with a ribbon sewn along it
    const s1 = up ? A[0] + 0.05 : HALF, T0 = LONG - 0.1, W = 0.21, foldAt = (s, v) => lay(s, T0 + v * W, 0.07 * Math.pow(Math.max(0, Math.sin(clamp(v, 0, 1) * Math.PI)), 0.45) - 0.002);
    m.add(sheet(up ? 14 : 24, 6, (i, j) => { const s = mix(-HALF - 0.02, s1 + (up ? 0 : 0.02), i), v = (1 - Math.cos(j * Math.PI)) / 2; return [foldAt(s, v), s, v * W]; }), cl, { ...off, tone: CREAM });
    m.add(tube(Array.from({ length: 25 }, (_, i) => foldAt(mix(-HALF, s1, i / 24), 0.3)), 0.014, 0.009, { seg: 4, rings: up ? 14 : 24 }), cl, { ...off, tone: Q.a });
    // pillow, leaning on the headboard
    const N = m.node('pillow', [0, TOP - SLAT - 0.01, -0.665], X, [0.16, up ? -0.12 : 0, 0]); N.userData.y = N.position.y;
    for (const u of [1, -1]) m.add(pillowSkin(u, up ? 0.085 : 0.06), cl, { in: N, tone: 0xfffaf0, shade: (x, y, z) => (u > 0 ? 1 - 0.2 * Math.exp(-(((x + 0.09) / 0.13) ** 2) - ((z / 0.11) ** 2)) : 0.9) }); m.add(pillowEdge(), cl, { in: N, tone: Q.a });
    const Z = m.node('bear', [0.3, TOP - SLAT + 0.085, -0.5], X, [0.62, -0.12, 0]); Z.userData.y = Z.position.y; Z.userData.rz = Z.rotation.z; bear(m, Z);
    return m.done({ ao: 0.5 });
  },
  animate: pose,
  variants: [{ label: 'Made, moonlight blue', opts: { state: 'made', quilt: 'moon' } }, { label: 'Someone just got up', opts: { state: 'up', quilt: 'moon' } }, { label: 'Made, rose', opts: { state: 'made', quilt: 'rose' } }, { label: 'Just got up, lilac', opts: { state: 'up', quilt: 'lilac' } }],
  hitbox: [
    { type: 'box', size: [1.4, 0.36, 1.74], pos: [0, 0, 0], note: 'frame' },
    { type: 'box', size: [1.4, 0.14, 1.74], pos: [0, 0.36, 0], bouncy: true, note: 'mattress: bounces Pip gently, and a ground pound bounces him much higher' },
    { type: 'box', size: [0.9, 0.12, 0.36], pos: [0, 0.5, -0.67], bouncy: true, note: 'pillow and bear: soft too' },
    { type: 'box', size: [1.5, 0.96, 0.13], pos: [0, 0, -0.915], note: 'headboard' },
    { type: 'box', size: [1.5, 0.56, 0.13], pos: [0, 0, 0.915], note: 'footboard' },
  ],
  notes: 'A chunky honey pine bed with a cream moon and stars set into the headboard, a fat patchwork quilt hanging over both sides and a small bear tucked in beside the pillow. The mattress is soft: landing on it bounces you, and a ground pound bounces you higher, while the pillow and the bear hop. The frame, headboard and footboard are solid.',
};

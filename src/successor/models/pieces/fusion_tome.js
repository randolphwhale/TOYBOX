// Fusion Tome: a fat storybook of magic lying open on two branches that twist round each other into one stem. A warm light and a
// cool light climb off the two pages, wind round each other and end in one star: the idea of spell fusion in one picture.
// The book parts (brass corners, page symbols, light ribbons) are exported and shared with the Fusion Primer, its little sibling.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

export const PAL = { cloth: '#6a2fb4', clothDark: '#43198a', brass: '#ffbe36', page: '#fbe6b8', pageEdge: '#d9ab66', wood: ['#7a3a18', '#c4702f'], ribbon: ['#b3142e', '#ee3347'], warm: '#ff7412', cool: '#1596f5', fused: '#ff5cc4' };
const rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const paintAll = (g, c) => K.tint(g, () => c);

// ---------- painted symbols, drawn in units of -1..1 with y up. Every one is a single bold shape with a lighter heart.
const star = (g, n, R, r, fill, rot = 0) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + Math.PI / 2 + i / (n * 2) * TAU, q = i % 2 ? r : R; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = fill; g.lineWidth = 0.12; g.stroke(); };
const heartP = (g, k, fill) => K.poly(g, [[0, -0.85 * k], [-1.25 * k, 0.05 * k, -0.95 * k, 1.0 * k, 0, 0.42 * k], [0.95 * k, 1.0 * k, 1.25 * k, 0.05 * k, 0, -0.85 * k]], fill);
const shieldP = (g, k, fill) => K.poly(g, [[0, 0.92 * k], [0.4 * k, 0.72 * k, 0.78 * k, 0.68 * k], [0.86 * k, -0.45 * k, 0, -0.95 * k], [-0.86 * k, -0.45 * k, -0.78 * k, 0.68 * k], [-0.4 * k, 0.72 * k, 0, 0.92 * k]], fill);
const cross = (g, a, b, w, c) => K.line(g, [a, b], c, w);
export const SYMBOLS = {
  flame(g, a, b) { K.poly(g, [[0.05, 1.0], [0.1, 0.55, 0.75, 0.3, 0.72, -0.28], [0.7, -0.78, 0.3, -0.95, 0, -0.95], [-0.42, -0.95, -0.74, -0.7, -0.72, -0.2], [-0.7, 0.12, -0.5, 0.22, -0.44, 0.46], [-0.24, 0.36, -0.2, 0.2, -0.18, 0.1], [0.12, 0.35, 0.12, 0.7, 0.05, 1.0]], a); K.poly(g, [[0.08, 0.12], [0.12, -0.12, 0.38, -0.2, 0.36, -0.5], [0.3, -0.82, -0.3, -0.82, -0.34, -0.5], [-0.34, -0.25, 0.02, -0.2, 0.08, 0.12]], b); },
  snow(g, a) { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i / 6 * TAU); cross(g, [0, 0], [0, 0.88], 0.2, a); K.line(g, [[-0.28, 0.72], [0, 0.44], [0.28, 0.72]], a, 0.16); g.restore(); } },
  drop(g, a, b) { K.poly(g, [[0, 1.0], [0.2, 0.55, 0.72, 0.15, 0.72, -0.28], [0.72, -0.72, 0.36, -0.95, 0, -0.95], [-0.36, -0.95, -0.72, -0.72, -0.72, -0.28], [-0.72, 0.15, -0.2, 0.55, 0, 1.0]], a); K.line(g, [[-0.4, -0.3], [-0.38, -0.62, -0.08, -0.66]], b, 0.18); },
  bubble(g, a, b) { K.oval(g, -0.1, -0.1, 0.8, 0.8, a); K.oval(g, -0.1, -0.1, 0.56, 0.56, b); K.oval(g, 0.7, 0.7, 0.24, 0.24, a); K.line(g, [[-0.42, -0.02], [-0.4, 0.22, -0.16, 0.24]], a, 0.15); },
  gust(g, a) { K.line(g, [[-0.9, 0.2], [0.35, 0.2], [0.85, 0.24, 0.72, 0.62], [0.55, 0.92, 0.22, 0.66]], a, 0.23); K.line(g, [[-0.6, -0.22], [0.5, -0.22], [1.0, -0.3, 0.8, -0.68], [0.6, -0.9, 0.36, -0.66]], a, 0.23); K.line(g, [[-0.9, -0.62], [-0.05, -0.62]], a, 0.23); },
  bolt(g, a) { K.poly(g, [[0.32, 1.0], [-0.68, -0.14], [-0.1, -0.14], [-0.34, -1.0], [0.7, 0.24], [0.1, 0.24]], a); g.strokeStyle = a; g.lineWidth = 0.1; g.stroke(); },
  quake(g, a, b) { K.poly(g, [[-0.95, -0.72], [-0.6, 0.35], [-0.05, 0.88], [0.55, 0.5], [0.95, -0.72]], a); g.strokeStyle = a; g.lineWidth = 0.14; g.stroke(); K.line(g, [[0.02, 0.8], [-0.16, 0.3], [0.2, 0.0], [-0.08, -0.72]], b, 0.17); },
  stars(g, a) { g.save(); g.translate(-0.12, 0.14); star(g, 5, 0.78, 0.36, a, 0.12); g.restore(); g.save(); g.translate(0.62, -0.66); star(g, 5, 0.3, 0.14, a); g.restore(); },
  heart(g, a, b) { heartP(g, 1, a); K.line(g, [[-0.55, 0.2], [-0.52, 0.42, -0.32, 0.44]], b, 0.15); },
  hourglass(g, a, b) { K.poly(g, [[-0.6, 0.78], [0.6, 0.78], [0.6, 0.3, 0.1, 0], [0.6, -0.3, 0.6, -0.78], [-0.6, -0.78], [-0.6, -0.3, -0.1, 0], [-0.6, 0.3, -0.6, 0.78]], a); K.line(g, [[-0.72, 0.84], [0.72, 0.84]], a, 0.24); K.line(g, [[-0.72, -0.84], [0.72, -0.84]], a, 0.24); K.poly(g, [[-0.36, -0.66], [0.36, -0.66], [0.2, -0.36, 0, -0.28], [-0.2, -0.36, -0.36, -0.66]], b); K.poly(g, [[-0.3, 0.44], [0.3, 0.44], [0, 0.1]], b); },
  cloud(g, a) { K.oval(g, -0.45, 0.1, 0.42, 0.38, a); K.oval(g, 0.08, 0.36, 0.5, 0.48, a); K.oval(g, 0.56, 0.08, 0.38, 0.35, a); g.fillStyle = a; g.fillRect(-0.45, -0.28, 1.0, 0.45); for (const x of [-0.4, 0.05, 0.5]) K.line(g, [[x, -0.5], [x, x === 0.05 ? -0.9 : -0.74]], a, 0.17); },
  blink(g, a) { g.save(); g.translate(0.2, 0.02); g.scale(0.78, 0.95); star(g, 4, 0.98, 0.3, a); g.restore(); for (const y of [0.42, 0, -0.42]) K.line(g, [[-0.95, y], [y ? -0.5 : -0.68, y]], a, 0.16); },
  sprite(g, a, b) { for (const s of [-1, 1]) { K.oval(g, s * 0.48, 0.28, 0.44, 0.56, a, s * -0.6); K.oval(g, s * 0.36, -0.42, 0.28, 0.36, a, s * 0.6); } K.oval(g, 0, -0.05, 0.2, 0.62, b); K.oval(g, 0, 0.45, 0.25, 0.25, b); },
  shield(g, a, b) { shieldP(g, 1, a); shieldP(g, 0.62, b); shieldP(g, 0.3, a); },
  magnet(g, a, b) { g.save(); g.rotate(0.5); g.strokeStyle = a; g.lineWidth = 0.44; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-0.52, 0.72); g.lineTo(-0.52, -0.2); g.bezierCurveTo(-0.52, -0.9, 0.52, -0.9, 0.52, -0.2); g.lineTo(0.52, 0.72); g.stroke(); g.fillStyle = b; g.fillRect(-0.76, 0.42, 0.48, 0.36); g.fillRect(0.28, 0.42, 0.48, 0.36); g.restore(); g.lineCap = 'round'; },
  nova(g, a, b) { star(g, 8, 0.92, 0.5, a); K.oval(g, 0, 0, 0.3, 0.3, b); },
  moon(g, a, b) { g.beginPath(); g.arc(-0.08, 0, 0.9, 0.95, TAU - 0.95); g.bezierCurveTo(-0.12, -0.45, -0.12, 0.45, 0.44, 0.733); g.closePath(); g.fillStyle = a; g.fill(); g.save(); g.translate(0.5, 0.08); star(g, 5, 0.34, 0.16, b); g.restore(); },
};

// ---------- shapes
export function roundRect(w, h, r, n = 4) { const o = []; for (const [cx, cy, a] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) for (let i = 0; i <= n; i++) { const b = (a + i / n) * Math.PI / 2; o.push([cx + Math.cos(b) * r, cy + Math.sin(b) * r]); } return o; }
const flatDown = (g) => K.place(g, { r: [-Math.PI / 2, 0, 0] }); // XY outline -> lies on the floor, thickness along Y

// flat ribbon-like strand of light through moving points. c(v) -> centre, w(v) -> half width, face(v) -> direction the flat side looks
export class Light {
  constructor(strands, seg = 6, rings = 24) {
    this.n = strands; this.seg = seg; this.rings = rings; const N = strands * (seg + 1) * (rings + 1), uv = [], idx = []; this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    for (let s = 0; s < strands; s++) { const b = s * (seg + 1) * (rings + 1); for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) uv.push(i / seg, j / rings); for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = b + j * (seg + 1) + i, c = a + seg + 1; idx.push(a, a + 1, c + 1, a, c + 1, c); } }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3).fill(0.577), 3));
    // the picture is a mask: white streaks slide up the strand and lift its colour toward white
    this.map = K.paint(32, 64, (q, W, H) => { q.fillStyle = '#000'; q.fillRect(0, 0, W, H); for (const [x, y, l, lw, a] of [[8, 20, 30, 5.5, 1], [23, 50, 24, 4, 0.8], [30, 14, 14, 2.5, 0.6]]) for (const oy of [-H, 0, H]) for (const ox of [-W, 0, W]) { K.line(q, [[ox + x - 2, oy + y + l / 2], [ox + x + 2, oy + y - l / 2]], `rgba(255,255,255,${a * 0.35})`, lw * 1.9); K.line(q, [[ox + x - 2, oy + y + l / 2], [ox + x + 2, oy + y - l / 2]], `rgba(255,255,255,${a * 0.8})`, lw); } }, { wrap: true });
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, map: this.map, side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'float kStreak = texture2D( map, vMapUv ).r;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.98, 0.92 ), kStreak * 0.72 );'); };
    this.mat.customProgramCacheKey = () => 'toyboxLight';
  }
  set(s, c, w, face, colour, thin = 0.42) {
    const { seg, rings } = this, b = s * (seg + 1) * (rings + 1), a0 = V3(), a1 = V3(), T = V3(), side = V3(), n = V3();
    for (let j = 0; j <= rings; j++) {
      const v = j / rings, p = c(v), W = Math.max(1e-4, w(v)), q = colour(v); a0.copy(c(Math.max(0, v - 0.01))); a1.copy(c(Math.min(1, v + 0.01))); T.copy(a1).sub(a0).normalize(); n.copy(face(v)); n.addScaledVector(T, -n.dot(T)).normalize(); side.crossVectors(T, n);
      for (let i = 0; i <= seg; i++) { const u = i / seg * TAU, cu = Math.cos(u), su = Math.sin(u), k = (b + j * (seg + 1) + i) * 3, lit = 1 + 0.14 * su; this.pos[k] = p.x + side.x * cu * W + n.x * su * W * thin; this.pos[k + 1] = p.y + side.y * cu * W + n.y * su * W * thin; this.pos[k + 2] = p.z + side.z * cu * W + n.z * su * W * thin; for (let m = 0; m < 3; m++) this.col[k + m] = q[m] * lit; }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
  done() { this.geo.boundingBox = null; this.geo.boundingSphere = null; }
}
export const sparkGeo = (R, r, d, n = 4) => { // plump star with a raised heart on both faces
  const P = [], I = [], N = n * 4; P.push(0, 0, d, 0, 0, -d); for (let i = 0; i < N; i++) { const a = i / N * TAU + Math.PI / 2, k = Math.abs(((i / 4) % 1) - 0.5) * 2, q = mix(r, R, k ** 2.2); P.push(Math.cos(a) * q, Math.sin(a) * q, 0); }
  for (let i = 0; i < N; i++) { const a = 2 + i, b = 2 + (i + 1) % N; I.push(0, a, b, 1, b, a); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
};

// ---------- the book (book space: spine along Z, reader at +Z, pages face up)
const TILT = 0.46, V = 0.17, BOOK = [0, 0.84, 0.0], BW = 0.8, BD = 1.12, BT = 0.085, HX = 0.055, PW = 0.72, PD = 0.98, TH = 0.215;
const bookM = new THREE.Matrix4().compose(V3(...BOOK), new THREE.Quaternion().setFromEuler(new THREE.Euler(TILT, 0, 0)), V3(1, 1, 1));
const toW = (x, y, z) => V3(x, y, z).applyMatrix4(bookM);
const boardY = (x) => Math.tan(V) * Math.max(0, x - HX) + BT / 2 - 0.004;
const topY = (x) => { const q = clamp(x / PW, 0, 1); return boardY(x) * 0.75 + 0.018 + TH * (1 - Math.exp(-q * 11)) * (1 - 0.3 * q * q) + 0.025 * Math.sin(Math.min(1, q * 1.35) * Math.PI); };
const PX = [0, 0.02, 0.05, 0.095, 0.16, 0.25, 0.36, 0.47, 0.58, PW - 0.02, PW];
const ART = 0.84; // the right-hand strip of each page picture holds the paper edges

function pageTex(s) { // s = -1 left (warm), 1 right (cool)
  return K.paint(128, 128, (g, w, h) => {
    const aw = w * ART, c = s < 0 ? PAL.warm : PAL.cool, lite = s < 0 ? '#ffd23c' : '#d8f6ff';
    g.fillStyle = PAL.page; g.fillRect(0, 0, w, h);
    const q = g.createLinearGradient(s < 0 ? aw : 0, 0, s < 0 ? 0 : aw, 0); q.addColorStop(0, 'rgba(176,104,40,0.75)'); q.addColorStop(0.09, 'rgba(200,130,60,0.28)'); q.addColorStop(0.28, 'rgba(230,170,90,0)'); g.fillStyle = q; g.fillRect(0, 0, aw, h);
    g.save(); g.translate(aw * (s < 0 ? 0.465 : 0.535), h * 0.5); g.scale(aw * 0.385, -h * 0.385 * (PW / PD)); g.lineCap = g.lineJoin = 'round';
    K.oval(g, 0, 0, 1.0, 1.0, c); K.oval(g, 0, 0, 0.86, 0.86, s < 0 ? '#ffe9a8' : '#e2f8ff'); g.scale(0.66, 0.66); SYMBOLS[s < 0 ? 'flame' : 'drop'](g, c, lite); g.restore();
    for (const y of [0.115, 0.885]) K.line(g, [[aw * (s < 0 ? 0.14 : 0.24), h * y], [aw * 0.5, h * (y - 0.045), aw * (s < 0 ? 0.76 : 0.86), h * y]], c, 3.4);
    for (let y = 0; y < h; y += 16) { g.fillStyle = PAL.page; g.fillRect(aw, y, w - aw, 16); g.fillStyle = PAL.pageEdge; g.fillRect(aw, y, w - aw, 6); }
  });
}
const uvx = (s, x) => ART * (s < 0 ? 1 - x / PW : x / PW) * 0.985 + 0.004;
function pageBlock(s) {
  const P = [], T = [], I = [], add = (x, y, z, u, v) => (P.push(s * x, y, z), T.push(u, v), P.length / 3 - 1), nx = PX.length;
  const Z = [-PD / 2, -PD / 2 + 0.016, PD / 2 - 0.016, PD / 2], quad = (a, b, c, d) => (s > 0 ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c));
  const drop = (i, j) => (i === nx - 1 || j === 0 || j === 3 ? 0.016 : 0), top = PX.map((x, i) => Z.map((z, j) => add(x, topY(x) - drop(i, j), z, uvx(s, x), 0.5 - z / PD)));
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < 3; j++) quad(top[i][j + 1], top[i + 1][j + 1], top[i + 1][j], top[i][j]);
  const e0 = 0.90, e1 = 0.99, bow = (k) => -0.022 * Math.sin(k * Math.PI);
  for (const j of [0, 3]) { const r = PX.map((x, i) => [add(x, topY(x) - 0.016, Z[j], mix(e0, e1, i / nx), 0.94), add(x, Math.min(topY(x) - 0.017, boardY(x) - 0.012), Z[j], mix(e0, e1, i / nx), 0.31)]); for (let i = 0; i < nx - 1; i++) j ? quad(r[i][1], r[i + 1][1], r[i + 1][0], r[i][0]) : quad(r[i + 1][1], r[i][1], r[i][0], r[i + 1][0]); }
  const yT = topY(PW) - 0.016, yB = boardY(PW) - 0.012, r = [0, 0.5, 1].map((k) => [0, 3].map((j) => add(PW + bow(k), mix(yB, yT, k), Z[j], j ? e0 : e1, mix(0.31, 0.94, k)))); for (let k = 0; k < 2; k++) quad(r[k][1], r[k][0], r[k + 1][0], r[k + 1][1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return K.smooth(g);
}
// loose leaves: they follow the curve of the right page, turn over, and come down on the curve of the left page
const LN = 11, LZ = 2, prof = (() => { // page curve by length along the paper
  const L = [[0, 0]]; for (let i = 1; i <= 80; i++) { const x = PW * i / 80; L.push([L[i - 1][0] + Math.hypot(PW / 80, topY(x) - topY(x - PW / 80)), x]); } const S = L[80][0], xAt = (s) => { let i = 1; while (i < 80 && L[i][0] < s) i++; const [a, x0] = L[i - 1], [b, x1] = L[i]; return mix(x0, x1, clamp((s - a) / (b - a), 0, 1)); };
  const s = [0, 0.03, 0.07, 0.12, 0.19, 0.28, 0.4, 0.53, 0.67, 0.83, 1].map((k) => k * S), x = s.map(xAt), y = x.map(topY); return { s, x, y, S, a: x.map((q, i) => (i ? Math.atan2(y[i] - y[i - 1], x[i] - x[i - 1]) : 0)) };
})();
class Leaves {
  constructor(n, blocks) { const C = LN * (LZ + 1); this.N = n * C * 3; this.geo = []; const mk = (s, blk) => { const uv = [], idx = []; for (let l = 0; l < n; l++) { for (let j = 0; j <= LZ; j++) for (let i = 0; i < LN; i++) uv.push(uvx(s, prof.x[i]), 1 - j / LZ); for (let j = 0; j < LZ; j++) for (let i = 0; i < LN - 1; i++) { const a = l * C + j * LN + i, b = a + 1, c = a + LN, d = c + 1; s > 0 ? idx.push(c, d, b, c, b, a) : idx.push(c, b, d, c, a, b); } } const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(this.N), 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(this.N), 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); f.setIndex(idx); const g = K.merge([f, blk]); g.userData.n0 = g.attributes.normal.array.slice(this.N); return g; }; this.geo = [mk(1, blocks[0]), mk(-1, blocks[1])]; this.P = this.geo[0].attributes.position.array; }
  // turn 0 = lying right, 1 = lying left. lift = curl of the free edge, up = resting height above the page block
  set(l, turn, lift, up) {
    for (let j = 0; j <= LZ; j++) {
      const z = PD * (j / LZ - 0.5) * 0.985, T = clamp(turn + (j / LZ - 0.5) * 0.1 * Math.sin(turn * Math.PI), 0, 1), sgn = turn < 0.5 ? 1 : -1; let x = 0, y = topY(0), k = (l * (LZ + 1) + j) * LN * 3;
      for (let i = 0; i < LN; i++) {
        const f = prof.s[i] / prof.S; if (i) { const a = prof.a[i], q = K.ease(clamp(T * 1.75 - f * 0.75, 0, 1)), ph = mix(a, Math.PI - a, q) + sgn * lift * f * f * (0.8 + 0.35 * j / LZ), ds = prof.s[i] - prof.s[i - 1]; x += Math.cos(ph) * ds; y += Math.sin(ph) * ds; }
        this.P[k++] = x * 0.985; this.P[k++] = y + up * Math.min(1, i / 2); this.P[k++] = z;
      }
    }
  }
  done() { for (const g of this.geo) { g.attributes.position.needsUpdate = true; if (g !== this.geo[0]) g.attributes.position.array.set(this.P.subarray(0, this.N)); g.computeVertexNormals(); g.attributes.normal.array.set(g.userData.n0, this.N); g.boundingBox = g.boundingSphere = null; } }
}
const capOutline = (() => { const r = 0.13, L = 0.215, o = [[0, -L], [0.0, -r]]; for (let i = 1; i < 4; i++) { const a = i / 4 * Math.PI / 2; o.push([-r + Math.cos(a) * r, -r + Math.sin(a) * r]); } o.push([-r, 0], [-L, 0], [-L * 0.74, -L * 0.42], [-L * 0.42, -L * 0.74]); return o; })();
// brass corner whose outer corner is at the origin, lying flat
export const brassCorner = (thick, k = 1) => flatDown(K.extrude(capOutline.map((q) => [q[0] * k, q[1] * k]), thick, { bevel: 0.016, bevelSeg: 1 }));

const STREAM_TOP = 1.74;
const build = () => {
  const M = new K.Model('fusion_tome'), toy = K.mat('#ffffff', { finish: 'satin' }), brass = K.mat(PAL.brass, { finish: 'metal' }), wood = PAL.wood.map(rgb), [cl0, cl1] = [PAL.clothDark, PAL.cloth].map(rgb);
  // foot: a low turned dome with a brass band
  M.add(K.gradY(K.lathe([[0, 0], [0.45, 0, 1], [0.47, 0.03], [0.45, 0.07], [0.34, 0.115], [0.24, 0.17], [0.16, 0.25], [0.0, 0.28]], { seg: 18, smoothing: 1 }), 0, 0.24, PAL.clothDark, PAL.cloth), toy);
  M.add(K.lathe([[0.40, 0.085], [0.445, 0.055], [0.485, 0.075], [0.475, 0.115], [0.42, 0.13], [0.36, 0.115]], { seg: 18, smoothing: 1 }), brass);
  // two branches wind up into one stem, part, and hold a cover each
  M.each((s) => {
    const a0 = s > 0 ? 0 : Math.PI, P = []; for (let i = 0; i <= 6; i++) { const v = i / 6, a = a0 + Math.PI * (2 * v - 0.0), r = mix(0.2, 0.085, sstep(0, 0.45, v)) + 0.05 * sstep(0.75, 1, v); P.push(V3(Math.cos(a) * r, mix(0.1, 0.68, v), -Math.sin(a) * r)); }
    P.push(toW(s * 0.33, -0.05, -0.02), toW(s * 0.45, -0.035, 0.3), toW(s * 0.5, 0.0, 0.57), toW(s * 0.52, 0.12, 0.645), toW(s * 0.5, 0.21, 0.6));
    const g = K.tube(P, (v) => mix(0.095, 0.055, sstep(0.05, 0.9, v)), (v) => mix(0.095, 0.05, sstep(0.05, 0.9, v)), { seg: 6, rings: 24, up: V3(0.02, 0.05, 1) });
    M.add(K.tint(g, (x, y, z, nx, ny) => mix3(wood[0], wood[1], sstep(0.15, 0.6, y) * 0.55 + 0.45 * sstep(-0.6, 0.6, ny))), toy); M.add(K.ball(0.068, 0.068, 0.068, 8), brass, null, { p: toW(s * 0.5, 0.215, 0.6) });
  });
  // the book
  const book = M.joint('book', null, BOOK, [TILT, 0, 0]);
  M.each((s) => {
    const g = flatDown(K.extrude(roundRect(BW, BD, 0.12, 3), BT, { bevel: 0.026, bevelSeg: 2 })), c = [s * (HX + Math.cos(V) * BW / 2), Math.sin(V) * BW / 2, 0], r = [0, 0, s * V];
    M.add(K.tint(g, (x, y) => mix3(cl0, cl1, sstep(-0.04, 0.03, y))), toy, book, { p: c, r });
    for (const e of [-1, 1]) { const q = brassCorner(BT + 0.026); K.place(q, { s: [s, 1, -e] }); K.place(q, { p: [s * (BW / 2 + 0.014), 0, e * (BD / 2 + 0.014)] }); M.add(q, brass, book, { p: c, r }); }
  });
  M.add(K.tint(K.place(K.loft([[-0.565, 0.07, 0.035], [-0.55, 0.115, 0.07], [-0.3, 0.125, 0.08], [0.3, 0.125, 0.08], [0.55, 0.115, 0.07], [0.565, 0.07, 0.035]], { seg: 12 }), { r: [Math.PI / 2, 0, 0] }), (x, y) => mix3(cl0, cl1, sstep(-0.08, 0.02, y))), toy, book, { p: [0, -0.012, 0] });
  for (const z of [-0.4, 0.4]) M.add(K.place(K.loft([[-0.045, 0.118, 0.074], [-0.03, 0.14, 0.096], [0.03, 0.14, 0.096], [0.045, 0.118, 0.074]], { seg: 10 }), { r: [Math.PI / 2, 0, 0] }), brass, book, { p: [0, -0.016, z] });
  const tex = [pageTex(1), pageTex(-1)], mats = tex.map((map) => K.mat('#ffffff', { finish: 'cloth', map, rim: 0, emissive: '#ffffff', glow: 0.12 }));
  const LV = M.leaves = new Leaves(3, [pageBlock(1), pageBlock(-1)]); M.add(LV.geo[0], mats[0], book, { name: 'pagesR' }).frustumCulled = false; M.add(LV.geo[1], mats[1], book, { name: 'pagesL' }).frustumCulled = false;
  // ribbon bookmark: down the gutter, over the front edge, swallow tail
  const rib = (g, y0) => K.tint(g, (x, y) => mix3(...PAL.ribbon.map(rgb), sstep(y0, y0 + 0.2, y)));
  M.add(rib(K.tube([V3(0, 0.05, -0.47), V3(0, 0.075, -0.2), V3(0, 0.08, 0.2), V3(0, 0.085, 0.46), V3(0, 0.06, 0.565), V3(0, 0.0, 0.6)], 0.05, 0.011, { seg: 6, rings: 9, up: V3(0, 1, 0.3) }), -0.1), toy, book);
  const tail = M.joint('ribbon', book, [0, 0.005, 0.6], [-TILT, 0, 0]);
  { const g = K.extrude([[-0.05, 0.02], [0.05, 0.02], [0.052, -0.12], [0.066, -0.33], [0, -0.265], [-0.066, -0.33], [-0.052, -0.12]].reverse(), 0.024, { bevel: 0.007, bevelSeg: 1 }); M.add(rib(g, -0.33), toy, tail, { name: 'bookmark' }); }
  // the light
  const L = M.light = new Light(2, 6, 24); M.joint('streams'); const lm = M.add(L.geo, L.mat, 'streams', { name: 'light', shadow: false, receive: false }); lm.frustumCulled = false;
  const gl = M.joint('glyph', null, [0, STREAM_TOP + 0.1, 0]), core = K.tint(sparkGeo(0.25, 0.085, 0.09), (x, y, z) => mix3([1, 1, 1], rgb(PAL.fused), clamp(Math.hypot(x, y) / 0.12, 0, 1))); const sm = new THREE.MeshBasicMaterial({ vertexColors: true }); M.add(core, sm, gl, { shadow: false, receive: false, name: 'spark' }); gl.children[0].castShadow = true;
  M.joint('orbit', null, [0, STREAM_TOP + 0.1, 0]); M.add(K.merge([PAL.warm, '#ffd23c', PAL.cool].map((c, i) => { const a = i / 3 * TAU; return paintAll(K.place(sparkGeo(0.07, 0.026, 0.028), { p: [Math.cos(a) * 0.34, 0.05 * Math.sin(a * 2 + 1), Math.sin(a) * 0.34], r: [0, -a + Math.PI / 2, 0] }), c); })), sm, 'orbit', { shadow: false, receive: false });
  M.bake(); animate(M.root, 0, { anim: 'idle' }); return M.root;
};

const PC = [-1, 1].map((s) => toW(s * 0.375, topY(0.375) + 0.004, 0)), WARM = rgb(PAL.warm), COOL = rgb(PAL.cool), WARM0 = rgb('#ffc838'), COOL0 = rgb('#7fe2ff'), FUSED = rgb(PAL.fused);
const TURNS = 1.6;
function streams(M, t, grow, fade, power) { // grow: how far up the light has climbed, fade: how far its tail has left the page
  const L = M.light, y0 = PC[0].y, zc = PC[0].z;
  for (let s = 0; s < 2; s++) {
    const a0 = s ? 0 : Math.PI, c = (v) => { const u = mix(fade, grow, v), r = 0.375 * (1 - sstep(-0.05, 0.62, u)) + 0.055 * sstep(0.25, 0.6, u) * (1 - sstep(0.9, 1, u)), a = a0 + TURNS * TAU * u ** 1.7 + Math.sin(t * 1.9 - u * 5) * 0.16 * u; return V3(Math.cos(a) * r, y0 + (STREAM_TOP - y0) * (u * 0.75 + 0.25 * u * u), zc * (1 - sstep(0, 0.9, u)) - Math.sin(a) * r * 0.85); };
    const w = (v) => { const u = mix(fade, grow, v), end = grow > 0.99 ? 1 - 0.55 * sstep(0.86, 1, u) : Math.min(1, (1 - v) * 5); return (0.034 + 0.052 * Math.sin(clamp(u * 1.1, 0, 1) * Math.PI) ** 0.7 + 0.012 * Math.sin(u * 13 - t * 6)) * end * Math.min(1, 0.25 + v * 7) * (1 + power * 0.5); };
    const col = (v) => { const u = mix(fade, grow, v); return mix3(mix3(s ? COOL0 : WARM0, s ? COOL : WARM, sstep(0, 0.3, u)), FUSED, sstep(0.5, 0.95, u)); };
    L.set(s, c, w, (v) => { const p = c(v); return V3(p.x, 0.35, p.z + 0.02); }, col, 0.72);
  }
  L.map.offset.y = -((t * 0.9) % 1); L.map.repeat.set(1, 2); L.done();
}
const LOOP = 8, bump = (x, a, b) => (x < a || x > b ? 0 : Math.sin((x - a) / (b - a) * Math.PI) ** 2);
function animate(root, t, { anim = 'idle' } = {}) {
  const M = root.userData.model, J = M.rest(), u = ((t % LOOP) + LOOP) % LOOP; let grow = 1, fade = 0, turn = 0, power = 0, br = 0;
  if (anim === 'fuse') { // a fusion was cast: the light is swallowed by the star, which bursts and settles
    const k = ((t % 2.4) + 2.4) % 2.4; power = Math.exp(-Math.max(0, k - 0.18) * 2.6) * sstep(0, 0.18, k); br = power * 0.4;
    J.glyph.scale.setScalar(1 + power * 1.0); J.glyph.position.y += power * 0.1; J.orbit.scale.setScalar(1 + power * 1.1); J.orbit.rotation.y = t * 0.8 + (1 - Math.exp(-k * 2.2)) * TAU * 1.5; J.glyph.rotation.y = -t * 1.5 - (1 - Math.exp(-k * 2.2)) * TAU;
  } else { // idle: hold the light, let go of it, turn the page, light the new pages
    fade = sstep(5.6, 6.5, u) * 0.985; turn = clamp((u - 6.05) / 1.15, 0, 1); if (u > 6.75) { fade = 0; grow = sstep(6.75, 7.9, u); } if (grow < 0.02) grow = 0.02;
    const pop = u > 7.8 ? Math.sin((u - 7.8) / 0.2 * Math.PI) * 0.25 : u < 0.0 ? 0 : 0, dim = sstep(6.3, 6.6, u) * (1 - sstep(7.3, 7.85, u)); J.glyph.scale.setScalar((1 + Math.sin(t * TAU / 2) * 0.05 + pop) * (1 - 0.45 * dim)); J.orbit.scale.setScalar(1 - 0.35 * dim);
    J.glyph.position.y += Math.sin(t * TAU / 4) * 0.015; J.orbit.position.y = J.glyph.position.y; J.orbit.rotation.y = t * TAU / LOOP; J.glyph.rotation.y = -t * TAU / LOOP * 2;
    br = 0.3 * bump(u, 0.6, 1.9) + 0.22 * bump(u, 3.0, 4.1);
  }
  const calm = 1 - sstep(5.4, 5.9, u) * (anim === 'fuse' ? 0 : 1), rip = 0.24 * calm;
  // leaf 0 turns over in the idle; 1 and 2 stay put and only curl at the free edge
  M.leaves.set(1, 0, 0.1 * sstep(5.9, 6.3, u) * (1 - sstep(7.6, 8, u)) * 0, 0.004); M.leaves.set(2, 1, rip * 0.9 + br * 0.55 * calm, 0.004); M.leaves.set(0, turn, turn > 0 ? 0.18 * Math.sin(turn * Math.PI) : rip + br * 0.9 * calm, 0.009); M.leaves.done();
  J.ribbon.rotation.x += -0.03 + Math.sin(t * TAU / 4) * 0.05; J.ribbon.rotation.z = Math.sin(t * TAU / 4 + 1) * 0.05;
  streams(M, t, grow, fade, power);
}

const HB = (() => { const L = [{ type: 'cylinder', size: [0.47, 0.13], note: 'foot' }, { type: 'cylinder', size: [0.19, 0.72], pos: [0, 0.1, 0], note: 'twisted stem' }]; for (const s of [-1, 1]) { const p = toW(s * (HX + 0.4), 0.02, 0); L.push({ type: 'box', size: [0.8, 0.26, 1.14], pos: p.toArray(), rot: [TILT, 0, s * V * 0.6], note: s < 0 ? 'left half of the book' : 'right half of the book' }); } return L; })();
export default {
  id: 'fusion_tome', label: 'Fusion Tome', family: 'Items', old: 'fusion_tome',
  blurb: 'A fat storybook held open by two branches that twist into one stem. A warm light and a cool light climb off its pages and wind into one star; every few seconds the light lets go, a page turns, and it starts again.',
  build, anims: ['idle', 'fuse'], animate, hitbox: HB,
  notes: 'Nodes the game looks up: `book`, `orbit` and `glyph` carry the same names and roles as the old refs. The book now rests on the stand, so the game must stop writing book.position.y and book.rotation.y (and the orbit and glyph spin) and call animate() instead. '
    + 'Play `fuse` once (2.4 s) when the fusion system sets flashT, then go back to `idle` (8 s loop: the light holds, lets go, a page turns, the light climbs again). `ribbon` is the bookmark tail. The meshes `light`, `pagesR` and `pagesL` are rewritten every frame (about 700 vertices): skip that when the tome is far away. '
    + 'The light uses its own small unlit material (white streaks slide along it); the kit has none like it. Exports PAL, SYMBOLS and Light, which fusion_primer.js uses.',
};

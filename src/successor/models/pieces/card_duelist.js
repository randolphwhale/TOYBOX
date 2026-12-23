// Card Duelist: the rivals of the Shelf Scuffle card game. The hero is Nan Thimble, a small, round, sly grandmother with a bun like a
// ball of wool and a card up her sleeve. Three others are characters of their own: Fandango (tall showman), Crease (folded paper) and
// Lady Topshelf (the champion). They share the skeleton (folk.js), the painted cards and the card tricks; every shape is their own.
import * as K from '../kit.js';
import { folkRig, folkPose, blink } from '../folk.js';
const { V3, TAU, THREE, clamp, mix, sstep, loft, tube, ring, lathe, extrude, ball, place, tint, merge } = K;
const PI = Math.PI, NC = 7, CW = 0.2, CH = 0.286;

// ================================================================ the cards: seven painted faces and a back, on one small picture
const PIC = { // each drawn in a box of -1..1, y down
  flower(g) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; K.oval(g, Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0.3, 0.3, '#ffd23f'); } K.oval(g, 0, 0, 0.3, 0.3, '#e8743a'); },
  boat(g) { K.poly(g, [[-0.8, 0.3], [0.8, 0.3], [0.45, 0.75], [-0.45, 0.75]], '#e2453f'); K.poly(g, [[-0.06, 0.18], [-0.06, -0.8], [-0.7, 0.18]], '#fff8e6'); K.poly(g, [[0.08, 0.18], [0.08, -0.6], [0.6, 0.18]], '#ffd23f'); },
  mouse(g) { K.oval(g, -0.45, -0.4, 0.33, 0.33, '#c3c6d8'); K.oval(g, 0.45, -0.4, 0.33, 0.33, '#c3c6d8'); K.oval(g, -0.45, -0.4, 0.18, 0.18, '#ff9fb0'); K.oval(g, 0.45, -0.4, 0.18, 0.18, '#ff9fb0'); K.oval(g, 0, 0.18, 0.6, 0.56, '#c3c6d8'); K.oval(g, -0.22, 0.08, 0.09, 0.14, '#1d1a33'); K.oval(g, 0.22, 0.08, 0.09, 0.14, '#1d1a33'); K.oval(g, 0, 0.36, 0.12, 0.09, '#ff7d92'); },
  moon(g) { K.oval(g, 0, 0, 0.72, 0.72, '#ffe9a0'); K.oval(g, 0.34, -0.2, 0.6, 0.6, '#3b3f96'); star(g, 0.42, -0.15, 0.3, '#ffffff'); },
  key(g) { K.oval(g, 0, -0.42, 0.4, 0.4, '#ffd23f'); K.oval(g, 0, -0.42, 0.17, 0.17, '#1f9d86'); g.fillStyle = '#ffd23f'; g.fillRect(-0.11, -0.1, 0.22, 0.95); g.fillRect(0, 0.4, 0.4, 0.16); g.fillRect(0, 0.68, 0.32, 0.16); },
  thimble(g) { K.poly(g, [[-0.62, 0.7], [-0.42, -0.45], [-0.3, -0.75, 0, -0.75], [0.3, -0.75, 0.42, -0.45], [0.62, 0.7]], '#dfe5f2'); g.fillStyle = '#8f9bb8'; g.fillRect(-0.68, 0.5, 1.36, 0.24); for (const [x, y] of [[-0.25, -0.35], [0.05, -0.35], [0.3, -0.2], [-0.32, 0], [0, 0], [0.32, 0.12], [-0.15, 0.26], [0.17, 0.3]]) K.oval(g, x, y, 0.075, 0.075, '#8f9bb8'); },
  crown(g) { K.poly(g, [[-0.7, 0.6], [-0.85, -0.45], [-0.38, 0.02], [0, -0.75], [0.38, 0.02], [0.85, -0.45], [0.7, 0.6]], '#ffd23f'); K.oval(g, 0, 0.25, 0.17, 0.17, '#e2453f'); },
};
const FACES = [['mouse', '#7ec8f2'], ['flower', '#5cbf62'], ['boat', '#48b4d8'], ['thimble', '#f08aa8'], ['moon', '#3b3f96'], ['key', '#1f9d86'], ['crown', '#a24fd0']];
function star(g, x, y, r, c, n = 5, q = 0.45) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * PI, k = i % 2 ? r * q : r; g.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k); } g.closePath(); g.fillStyle = c; g.fill(); }
const rr = (g, x, y, w, h, r, c) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = c; g.fill(); };
const cardTex = (b1, b2, b3) => K.paint(512, 368, (g) => {
  g.fillStyle = '#fff6df'; g.fillRect(0, 0, 512, 368); const W = 128, H = 184;
  FACES.forEach(([pic, bg], i) => {
    g.save(); g.translate((i % 4) * W, i > 3 ? H : 0); rr(g, 10, 10, W - 20, H - 20, 10, bg);                        // the picture side: big picture, name strip, two badges
    g.save(); g.beginPath(); g.rect(10, 10, W - 20, 116); g.clip(); K.oval(g, 64, 72, 47, 47, 'rgba(255,255,255,0.3)'); g.translate(64, 72); g.scale(37, 37); PIC[pic](g); g.restore();
    rr(g, 10, 132, W - 20, 42, 9, '#fff6df'); rr(g, 28, 136, W - 56, 9, 4, bg);
    K.oval(g, 30, 159, 14, 14, '#ffb52e'); star(g, 30, 160, 9.5, '#fff6df'); K.oval(g, 98, 159, 14, 14, '#ee4f5f'); K.oval(g, 94, 157, 5, 5, '#fff6df'); K.oval(g, 102, 157, 5, 5, '#fff6df'); K.poly(g, [[89.6, 159.5], [106.4, 159.5], [98, 168]], '#fff6df');
    g.restore();
  });
  g.save(); g.translate(3 * W, H); rr(g, 9, 9, W - 18, H - 18, 11, b1); g.save(); g.beginPath(); g.rect(15, 15, W - 30, H - 30); g.clip(); // the back: a lattice and a big toy button
  g.strokeStyle = b2; g.lineWidth = 7; for (let k = -6; k < 12; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + H, H); g.stroke(); g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 - H, H); g.stroke(); } g.restore();
  g.strokeStyle = b3; g.lineWidth = 3.5; g.strokeRect(16, 16, W - 32, H - 32); K.oval(g, 64, 92, 39, 39, b1); K.oval(g, 64, 92, 34, 34, b3); K.oval(g, 64, 92, 25, 25, b1); K.oval(g, 64, 92, 21, 21, b3); for (const [x, y] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) K.oval(g, 64 + x, 92 + y, 4.6, 4.6, b1);
  g.restore();
});
// one card, standing on its short edge, centred, picture toward +Z
function cardGeo(face, w = CW, h = CH, th = 0.009) {
  const o = [], r = 0.024; for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) for (let i = 0; i < 3; i++) { const a = (a0 + i / 2) * PI / 2; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const pos = [], nor = [], uv = [], idx = [], n = o.length, cell = (c, s, t) => uv.push((c % 4 + clamp(s, 0.01, 0.99)) / 4, 1 - ((c > 3 ? 1 : 0) + 1 - clamp(t, 0.01, 0.99)) / 2);
  for (const z of [1, -1]) { const b = pos.length / 3; for (const [x, y] of o) { pos.push(x, y, z * th / 2); nor.push(0, 0, z); cell(z > 0 ? face : 7, z > 0 ? x / w + 0.5 : 0.5 - x / w, y / h + 0.5); } for (let i = 1; i < n - 1; i++) z > 0 ? idx.push(b, b + i, b + i + 1) : idx.push(b, b + i + 1, b + i); }
  const b = pos.length / 3; for (let i = 0; i <= n; i++) { const [x, y] = o[i % n], l = Math.hypot(x, y); for (const z of [1, -1]) { pos.push(x, y, z * th / 2); nor.push(x / l, y / l, 0); cell(7, 0.5, 0.02); } if (i < n) { const a = b + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

// ================================================================ building tools
// everything rigid or bending goes into a few skinned meshes, one per material
function skinner(M) {
  const names = Object.keys(M.J).filter((n) => M.J[n].isBone), bags = {}; M.root.updateMatrixWorld(true);
  const put = (key, geo, color, joint, o) => {
    if (o) place(geo, o); if (color) tint(geo, () => color); if (!geo.attributes.color) tint(geo, () => 1); if (typeof joint === 'string') geo.applyMatrix4(M.J[joint].matrixWorld);
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { if (typeof joint === 'string') { si[i * 4] = names.indexOf(joint); sw[i * 4] = 1; } else joint(p.getX(i), p.getY(i), p.getZ(i)).forEach(([n, w], c) => { si[i * 4 + c] = names.indexOf(n); sw[i * 4 + c] = w; }); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bags[key] ??= []).push(geo); return geo;
  };
  return { put, bags, done(mats) { for (const k in bags) { const m = M.skin(merge(bags[k]), mats[k], names, { receive: k !== 'skin' && k !== 'cards', name: k }); m.updateWorldMatrix = function (up, down) { THREE.Object3D.prototype.updateWorldMatrix.call(this, up, down); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }; } } };
}
// a cloth sheet with a lining: at(u, v) gives the outside, u across, v down
function sheet(at, nu, nv, th, cOut, cIn) {
  const outer = K.skinGrid(nu, nv, () => V3(0, 0, 0)); outer.dispose(); const P = [], pos = [], col = [], idx = [], w = nu + 1, A = new THREE.Color(cOut), B = new THREE.Color(cIn);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i / nu, j / nv));
  const N = P.map((p, k) => { const i = k % w, j = (k / w) | 0, a = P[j * w + Math.min(nu, i + 1)].clone().sub(P[j * w + Math.max(0, i - 1)]), b = P[Math.min(nv, j + 1) * w + i].clone().sub(P[Math.max(0, j - 1) * w + i]); return b.cross(a).normalize(); });
  for (const side of [0, 1]) P.forEach((p, k) => { const q = p.clone().addScaledVector(N[k], side ? -th : 0); pos.push(q.x, q.y, q.z); const c = side ? B : A; col.push(c.r, c.g, c.b); });
  const n = P.length; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, c, b, b, c, d, n + a, n + b, n + c, n + b, n + d, n + c); }
  const rim = []; for (let i = 0; i < nu; i++) rim.push(i); for (let j = 0; j < nv; j++) rim.push(j * w + nu); for (let i = nu; i > 0; i--) rim.push(nv * w + i); for (let j = nv; j > 0; j--) rim.push(j * w);
  const base = pos.length / 3; for (const k of rim) for (const o of [0, n]) { pos.push(pos[(k + o) * 3], pos[(k + o) * 3 + 1], pos[(k + o) * 3 + 2]); col.push(B.r, B.g, B.b); }
  for (let i = 0; i < rim.length; i++) { const a = base + i * 2, b = base + ((i + 1) % rim.length) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// hair as a thick shell round the head; where(x, y, z) > 0 is hair (unit sphere), it sinks into the skin at the hairline
// drop triangles nobody can see: keep(centre) in unit-sphere coordinates of the head
const cull = (g, head, keep) => { const [a, b, c] = head.r, p = g.attributes.position, I = g.index.array, o = []; for (let i = 0; i < I.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += p.getX(I[i + k]); y += p.getY(I[i + k]); z += p.getZ(I[i + k]); } if (keep(x / 3 / a, y / 3 / b, z / 3 / c)) o.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(o); return g; };
const hairShell = (head, where, th, more = () => 0) => { const [a, b, c] = head.r, g = K.headGeo({ ...head, nose: null, soft: 0 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / a, y = p.getY(i) / b, z = p.getZ(i) / c, k = mix(0.9, 1 + th, sstep(-0.1, 0.1, where(x, y, z))) + more(x, y, z); p.setXYZ(i, x * a * k, y * b * k, z * c * k); } return cull(K.smooth(g), head, (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return where(x / l, y / l, z / l) > -0.13; }); };
const fold = (g, deg = 14) => K.crease(g, deg);
const two = (hi, lo, y0, b) => (x, y) => { const k = x < 0 ? 'L' : 'R', t = sstep(y0 + b, y0 - b, y); return [[hi + k, 1 - t], [lo + k, t]]; };
const mitten = (r = 1) => merge([loft([[-0.165, 0.02, 0.024], [-0.15, 0.05, 0.056], [-0.105, 0.07, 0.078], [-0.06, 0.068, 0.074], [-0.02, 0.05, 0.052], [0.02, 0.046, 0.048]], { seg: 10, rings: 5, capB: false }), place(loft([[-0.055, 0.012, 0.012], [-0.045, 0.026, 0.026], [0, 0.03, 0.03], [0.05, 0.02, 0.02]], { seg: 6, rings: 3, capB: false }), { p: [0, -0.075, 0.075], r: [0.55, 0, 0] })]).scale(r, r, r);
const coin = (r, d = 0.6) => place(lathe([[r * 0.9, 0], [r, r * 0.2 * d], [r * 0.86, r * 0.6 * d], [r * 0.55, r * 0.5 * d], [0, r * 0.45 * d]], { seg: 8, smoothing: 1 }), { r: [PI / 2, 0, 0] });

// ================================================================ faces: eyes and mouth painted as one picture for each expression
const EX = ['sly', 'peek', 'shut', 'happy', 'wide', 'talk', 'laugh', 'sad'], XI = Object.fromEntries(EX.map((n, i) => [n, i]));
function faceTex(F, mode) {
  return K.sticker(192, (g) => {
    const ink = '#17152b', { ex, ey, ew, eh } = F, shut = mode === 'shut' || mode === 'happy' || mode === 'laugh';
    if (F.cheek) for (const s of [-1, 1]) K.oval(g, s * F.cx, F.cy, F.cr, F.cr * 0.68, F.cheek);
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * ex, ey);
      if (shut) { K.line(g, mode === 'shut' ? [[-ew, 0.02], [0, -eh * 0.5, ew, 0.02]] : [[-ew, -eh * 0.25], [0, eh * 0.75, ew, -eh * 0.25]], ink, 0.075); if (F.lash) for (const q of [0, 1]) K.line(g, [[s * ew * (0.72 + q * 0.28), -0.04 + q * 0.04], [s * ew * (1.12 + q * 0.3), -0.1 + q * 0.12]], ink, 0.045); }
      else {
        const wide = mode === 'wide', W = ew * (wide ? 1.08 : 1), H = eh * (wide ? 1.12 : 1), k = wide ? 0.62 : 1, lx = mode === 'peek' ? -ew * 0.34 : F.look?.[0] ?? -s * ew * 0.12, ly = mode === 'peek' ? -eh * 0.22 : mode === 'sad' ? -eh * 0.2 : -eh * 0.08;
        g.save(); g.beginPath(); g.ellipse(0, 0, W, H, 0, 0, TAU); g.clip(); K.oval(g, 0, 0, W, H, '#ffffff');
        if (F.iris) K.oval(g, lx, ly, W * 0.66 * k, H * 0.66 * k, F.iris); K.oval(g, lx, ly, W * 0.56 * k, H * (F.iris ? 0.5 : 0.6) * k, ink); K.oval(g, lx + W * 0.2 * k, ly + H * 0.26 * k, W * 0.21, H * 0.18, '#ffffff'); if (F.iris) K.oval(g, lx - W * 0.2, ly - H * 0.3, W * 0.1, H * 0.08, 'rgba(255,255,255,.7)');
        if (!wide) { const lid = H * (mode === 'talk' ? F.lid + 0.12 : F.lid) + (s > 0 ? F.wry || 0 : 0), sl = mode === 'sad' ? -0.1 : F.slant ?? 0.05; K.poly(g, [[-W * 1.2, H * 1.3], [W * 1.2, H * 1.3], [W * 1.2, lid + s * sl], [-W * 1.2, lid - s * sl]], F.lidC); K.line(g, [[-W * 1.2, lid - s * sl], [W * 1.2, lid + s * sl]], F.lidL || ink, 0.055); }
        g.restore(); if (F.rim) { g.strokeStyle = F.rim; g.lineWidth = 0.03; g.beginPath(); g.ellipse(0, 0, W, H, 0, 0, TAU); g.stroke(); }
        if (F.lash) { const y = wide ? H * 0.6 : H * F.lid; for (const q of [0, 1, 2]) K.line(g, [[s * W * (0.98 - q * 0.05), y - 0.05 + q * 0.055], [s * W * (1.36 + 0.04 * q), y + q * 0.1]], ink, 0.045); }
      }
      g.restore();
    }
    F.extra?.(g, mode); g.save(); g.translate(F.mx || 0, F.my); const w = F.mw, c = F.lip || '#6b1d33', L = F.lipW || 0.06;
    if (mode === 'talk' || mode === 'laugh' || mode === 'wide') { const big = mode === 'laugh' ? 1 : mode === 'wide' ? 0.55 : 0.72, W = mode === 'wide' ? w * 0.42 : w * (0.62 + big * 0.35), H = w * big * 0.85; g.beginPath(); if (mode === 'wide') g.ellipse(0, -0.02, W, H * 0.75, 0, 0, TAU); else { g.moveTo(-W, 0.06); g.quadraticCurveTo(0, -0.02, W, 0.06); g.bezierCurveTo(W * 0.9, -H * 1.15, -W * 0.9, -H * 1.15, -W, 0.06); } g.closePath(); g.fillStyle = '#5c1730'; g.fill(); g.save(); g.clip(); K.oval(g, 0, -H * 0.95, W * 0.7, H * 0.5, '#ff7f86'); if (mode === 'laugh') { g.fillStyle = '#fff'; g.fillRect(-W, -0.02, W * 2, 0.09); } g.restore(); if (F.lip) { g.strokeStyle = c; g.lineWidth = L; g.stroke(); } }
    else if (mode === 'sad') K.line(g, [[-w * 0.6, -0.05], [-w * 0.1, 0.06, w * 0.55, -0.05]], c, L);
    else if (mode === 'happy') K.line(g, [[-w * 0.85, 0.05], [0, -0.17, w * 0.85, 0.05]], c, L);
    else { K.line(g, [[-w * 0.75, 0.0], [w * 0.2, -0.13, w * 0.88, 0.1]], c, L); K.line(g, [[w * 0.78, 0.135], [w * 0.93, 0.1, w * 1.0, 0.03]], c, L * 0.8); if (F.lip) K.oval(g, w * 0.05, -0.05, w * 0.42, 0.055, c, 0.05); }
    g.restore();
  }, F.w / F.h);
}
const glintTex = () => K.sticker(64, (g) => { K.blob(g, 0, 0, 0.5, '#ffffff', 0.7); star(g, 0, 0, 0.98, '#ffffff', 4, 0.17); });
let glintT; const cache = {};

// ================================================================ the four people
const WHO = {};

// ---------------- Nan Thimble: a low pear in a hand-knitted cardigan, the bun as big as her head
WHO.nan = {
  name: 'Nan Thimble', scale: 1.17, dims: { hip: 0.375, neck: 0.775, shX: 0.225, shY: 0.69, upper: 0.17, fore: 0.16, hipX: 0.125, thigh: 0.14, ankle: 0.1, armOut: 0.4, lean: 0.06 }, sole: [0.09, -0.11, 0.18],
  cards: ['#d8344a', '#ee5b66', '#ffd76a'], glint: [0.225, 0.29, 0.34],
  face: { w: 0.5, h: 0.4, ex: 0.5, ey: 0.32, ew: 0.27, eh: 0.36, lid: 0.3, wry: -0.05, slant: 0.045, lidC: '#c79ae6', lidL: '#51316f', my: -0.66, mx: 0.05, mw: 0.36, cheek: '#ff9c94', cx: 0.86, cy: -0.42, cr: 0.23 },
  body: () => K.paint(256, 256, (g, w, h) => { // cardigan: button band, one cream pattern round the hem, ribbing
    K.vgrad(g, w, h, [[0, '#a273ff'], [0.6, '#935ff5'], [1, '#7f4bdf']]); const cream = '#fff0d4';
    g.fillStyle = '#7a45d6'; g.fillRect(0, h * 0.9, w, h * 0.1); for (let i = 0; i < 40; i++) { g.fillStyle = '#6b39c4'; g.fillRect((i + 0.5) * w / 40, h * 0.9, 2, h * 0.1); }
    g.fillStyle = cream; g.fillRect(0, h * 0.72, w, 4); g.fillRect(0, h * 0.86, w, 4); for (let i = 0; i < 16; i++) { const x = (i + 0.5) * w / 16; K.poly(g, [[x, h * 0.75], [x + 6, h * 0.797], [x, h * 0.844], [x - 6, h * 0.797]], i % 2 ? cream : '#ffd23f'); }
    g.fillStyle = '#7a45d6'; g.fillRect(w * 0.468, 0, w * 0.064, h); g.fillStyle = '#5f2fb4'; g.fillRect(w * 0.499, 0, 2, h);
  }),
  make({ M, D, P, J, bodyGeo }) {
    const C = { top: '#9a66fa', topDk: '#7a45d6', lilac: '#c9a8ff', green: '#7ed957', greenDk: '#4fae4a', hair: '#dcdce8', skin: '#ffd2ae', nose: '#ff9d8a', gold: '#ffc83a', rose: '#ff7f9c', yellow: '#ffd23f' };
    const HC = 0.225, head = { r: [0.292, 0.258, 0.262], ws: 22, hs: 15, jaw: 0.02, cheek: 0.1, soft: 0.6 };
    J('bun', 'head', [0, HC + 0.235, -0.075]); J('thimble', 'bun', [0.035, 0.318, -0.035]); J('flower', 'bun', [0.15, 0.045, 0.165]); J('specs', 'head', [0, HC + 0.03, 0.262]); J('book', 'spine', [0.285, 0.445 - D.hip - 0.02, 0.185]); M.each((s, k) => J('brow' + k, 'head', [s * 0.112, HC + 0.142, 0.225]));
    return () => {
      bodyGeo(loft([[0.32, 0.25, 0.235], [0.282, 0.315, 0.3], [0.286, 0.345, 0.33], [0.35, 0.365, 0.352, 0.008], [0.45, 0.355, 0.348, 0.014], [0.56, 0.3, 0.293, 0.012], [0.66, 0.232, 0.222], [0.74, 0.16, 0.16], [0.79, 0.11, 0.11]], { seg: 22, rings: 9, capB: false }), 0.29, 0.41, 0.82);
      // rolled shawl collar meeting low at the front, brooch-like buttons
      P('cloth', K.lumpy(ring(0, 0.185, 0.18, 0.06, 0.05, { seg: 6, rings: 16 }), (v) => { const f = sstep(-0.05, 0.2, v.z); v.y += 0.735 - f * 0.075; v.z += f * 0.028; v.x *= 1 - f * 0.12; }), C.lilac, 'spine', { p: [0, -D.hip - 0.02, 0] });
      for (const [y, z] of [[0.6, 0.283], [0.5, 0.336], [0.4, 0.364]]) P('gloss', coin(0.03, 1), C.yellow, 'spine', { p: [0, y - D.hip - 0.02, z], r: [-0.4 + (0.6 - y) * 1.6, 0, 0] });
      M.each((s, k) => {
        const x = s * D.shX, y = D.shY, A = D.upper + D.fore;
        P('cloth', K.shadeBelow(loft([[-A + 0.01, 0.07, 0.07], [-A + 0.03, 0.093, 0.093], [-A * 0.55, 0.092, 0.095], [-0.05, 0.098, 0.1], [0.025, 0.08, 0.085], [0.06, 0.03, 0.03]], { seg: 10, rings: 5, capA: false, capB: false }).translate(x, y, 0), y - A, y - 0.12, 0.84), C.top, (px, py) => { const q = two('arm', 'fore', y - D.upper, 0.07)(px, py), w = 0.6 * sstep(-0.05, 0.06, py - y); return [[q[0][0], q[0][1] * (1 - w)], q[1], ['spine', w * q[0][1]]]; });
        P('cloth', ring(0.012, 0.085, 0.085, 0.034, 0.036, { seg: 5, rings: 12 }), C.lilac, 'hand' + k);
        P('skin', mitten(1.02), C.skin, 'hand' + k);
        const lx = s * D.hipX, kn = D.hip - D.thigh;
        P('skin', K.shadeBelow(K.shadeBelow(loft([[0.092, 0.08, 0.082], [0.105, 0.118, 0.12], [0.17, 0.134, 0.138], [0.26, 0.135, 0.14], [0.37, 0.12, 0.135]], { seg: 12, rings: 5, capA: false, capB: false }).translate(lx, 0, 0), 0.06, 0.18, 0.9), 0.36, 0.24, 0.8), C.green, two('leg', 'shin', kn, 0.05));
        P('cloth', ring(0.092 - D.ankle, 0.088, 0.09, 0.018, 0.022, { seg: 4, rings: 10 }), C.greenDk, 'foot' + k);
        // slippers with a woolly bobble
        P('cloth', loft([[-0.075, 0.09, 0.145, 0.045, 2.2], [-0.05, 0.103, 0.158, 0.047, 2.2], [-0.015, 0.098, 0.145, 0.042], [0.012, 0.078, 0.105, 0.015], [0.022, 0.06, 0.075, 0.0]], { seg: 11, rings: 4, capA: false, capB: false }), C.rose, 'foot' + k);
        P('cloth', loft([[-0.1, 0.09, 0.145, 0.045, 2.2], [-0.095, 0.103, 0.16, 0.046, 2.2], [-0.075, 0.105, 0.163, 0.047, 2.2], [-0.068, 0.094, 0.15, 0.046, 2.2]], { seg: 11, rings: 3, capB: false }), '#fff0d4', 'foot' + k);
        P('cloth', K.lumpy(ball(0.043, 0.043, 0.043, 7), (v) => v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 130) * Math.sin(v.y * 120 + 1) * Math.sin(v.z * 125))), C.yellow, 'foot' + k, { p: [0, 0.012, 0.155] });
      });
      P('cloth', loft([[-0.075, 0.12, 0.12], [-0.03, 0.24, 0.23], [0.03, 0.29, 0.275], [0.07, 0.27, 0.255]], { seg: 12, rings: 3, capB: false }), C.green, 'hips');
      // the yellow book in a knitted hip pocket
      P('cloth', K.lumpy(K.rbox(0.19, 0.16, 0.075, 0.03, 1), (v) => { v.x *= 1 - 0.1 * (0.08 - v.y) / 0.16; }), C.topDk, 'book', { p: [0, -0.075, 0.012], r: [0, 0.99, 0] }); P('cloth', K.rbox(0.202, 0.036, 0.088, 0.015, 1), C.lilac, 'book', { p: [0, 0.0, 0.012], r: [0, 0.99, 0] });
      const B = (g, c, p) => P('gloss', place(g, { p }), c, 'book', { p: [0.004, 0.055, 0.018], r: [0, 0.99, 0.13] }); B(K.rbox(0.15, 0.18, 0.05, 0.01, 1), C.yellow, [0, 0, 0]); B(K.rbox(0.135, 0.17, 0.034, 0.005, 1), '#fff6df', [0.012, 0.009, 0]); B(K.rbox(0.022, 0.182, 0.054, 0.008, 1), '#f0a51e', [-0.066, 0, 0]);
      // ---- head
      const hg = K.headGeo(head); const HL = (x, y, z) => z > -0.1 ? y - 0.52 - 0.24 * Math.exp(-((x / 0.2) ** 2)) + 0.62 * Math.max(0, Math.abs(x) - 0.55) + Math.max(0, 0.2 - z) * 1.6 : y + 0.32 + 0.3 * Math.abs(x);
      P('skin', cull(hg.clone(), head, (x, y, z) => HL(x, y, z) < 0.25), C.skin, 'head', { p: [0, HC, 0] });
      P('skin', ball(0.056, 0.05, 0.052, 10), C.nose, 'head', { p: [0, HC - 0.035, 0.272] });
      M.each((s) => { P('skin', ball(0.034, 0.056, 0.042, 7), '#ffc299', 'head', { p: [s * 0.292, HC - 0.035, 0.0] }); P('gloss', ball(0.021, 0.026, 0.021, 7), C.gold, 'head', { p: [s * 0.312, HC - 0.112, 0.012] }); });
      // hair: swept up from a soft middle parting into the bun
      const hair = hairShell(head, HL, 0.085, (x, y, z) => 0.014 * Math.cos(Math.atan2(x, z + 0.25) * 11) * sstep(0.95, 0.5, y) - (z < 0 ? 0.075 * sstep(0.15, -0.55, y) : 0));
      P('skin', tint(hair, (x, y, z) => { const c = 0.93 + 0.07 * Math.cos(Math.atan2(x / 0.29, z / 0.26 + 0.25) * 11); return [c * 0.97, c * 0.97, c]; }), C.hair, 'head', { p: [0, HC, 0] });
      // the bun: a ball of wool, wound round and round
      const coil = []; for (let i = 0; i <= 60; i++) { const f = i / 60, a = f * TAU * 3.6 + 0.6, p = mix(2.6, 0.2, Math.pow(f, 0.9)); coil.push(V3(Math.sin(a) * Math.sin(p) * 0.166, Math.cos(p) * 0.138, Math.cos(a) * Math.sin(p) * 0.16)); }
      const thick = (v) => 0.066 * Math.pow(Math.max(0.04, Math.min(1, (1 - v) * 9, v * 14 + 0.3)), 0.6), strand = tube(coil, thick, thick, { seg: 7, rings: 62 });
      tint(strand, (x, y, z) => { const l = Math.hypot(x / 0.232, y / 0.204, z / 0.226), c = mix(0.68, 1, sstep(0.78, 0.97, l)); return [c * 0.985, c * 0.98, c]; }); // darker down in the grooves
      P('skin', merge([strand, tint(ball(0.18, 0.15, 0.175, 10), () => 0.7)]), C.hair, 'bun', { p: [0, 0.165, -0.03], r: [-0.28, 0, 0] });
      P('cloth', ring(0, 0.15, 0.145, 0.034, 0.028, { seg: 5, rings: 15 }), C.top, 'bun', { r: [-0.25, 0, 0], p: [0, 0.005, 0] });
      // thimble cap with dimples, flower
      P('metal', lathe([[0.1, -0.02], [0.112, -0.012], [0.112, 0.012], [0.096, 0.022], [0.092, 0.03], [0.08, 0.1], [0.064, 0.128], [0.035, 0.14], [0, 0.142]], { seg: 11, smoothing: 1 }), '#b4bdd6', 'thimble', { r: [-0.1, 0, -0.16] });
      for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) { const a = (i + j * 0.5) / 7 * TAU; P('cloth', new THREE.CircleGeometry(0.0105, 5), '#7f8aa8', 'thimble', { p: V3(Math.sin(a) * (0.0905 - j * 0.0075), 0.052 + j * 0.034, Math.cos(a) * (0.0905 - j * 0.0075)).applyEuler(new THREE.Euler(-0.1, 0, -0.16)), r: [0, a, 0] }); }
      const fl = (g, c, o) => P('gloss', place(place(g, o), { r: [-0.2, 0.62, 0] }), c, 'flower');
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; fl(ball(0.036, 0.05, 0.02, 6), C.yellow, { p: [Math.sin(a) * 0.056, Math.cos(a) * 0.056, 0], r: [0, 0, -a] }); } fl(ball(0.034, 0.034, 0.028, 9), '#f0823a', { p: [0, 0, 0.012] });
      for (const a of [2.0, -2.2]) fl(extrude([[0, 0.05], [0.036, 0.1], [0, 0.165], [-0.036, 0.1]], 0.014, { bevel: 0.005, bevelSeg: 1, curve: true, seg: 2 }), C.green, { p: [0, 0, -0.014], r: [0, 0, a] });
      // spectacles, sitting low on the nose
      M.each((s) => { P('metal', place(new THREE.TorusGeometry(0.088, 0.0105, 4, 16), { s: [1, 0.95, 1], r: [0, s * 0.3, 0] }), C.gold, 'specs', { p: [s * 0.114, 0, 0.018] }); P('metal', tube([V3(s * 0.196, 0.02, -0.01), V3(s * 0.27, 0.025, -0.1), V3(s * 0.302, 0.01, -0.23)], 0.008, 0.008, { seg: 4, rings: 4 }), C.gold, 'specs'); P('skin', tube([V3(-0.062, -0.012, 0), V3(-0.01, 0.012, 0.012), V3(0.062, 0.0, -0.012)], (v) => 0.013 + 0.008 * Math.sin(v * PI), (v) => 0.02 * Math.sqrt(Math.max(0.05, 1 - (v * 2 - 1) ** 2)), { seg: 5, rings: 6 }), '#b9b8cc', 'brow' + (s < 0 ? 'L' : 'R'), { s: [s, 1, 1] }); });
      P('metal', tube([V3(-0.032, 0.008, 0.035), V3(0, 0.026, 0.045), V3(0.032, 0.008, 0.035)], 0.0095, 0.0095, { seg: 6, rings: 5 }), C.gold, 'specs');
      return { hg, HC };
    };
  },
};

// ---------------- The Great Fandango: a lamp-post of a showman. Tall flared hat, moustache wider than his face, cape
const uvRect = (g, u0, v0, u1, v1) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, mix(u0, u1, a.getX(i)), mix(v0, v1, a.getY(i))); return g; };
WHO.fandango = {
  name: 'The Great Fandango', scale: 1.08, head: 1.14, dims: { hip: 0.66, neck: 1.19, shX: 0.225, shY: 1.08, upper: 0.25, fore: 0.23, hipX: 0.1, thigh: 0.27, ankle: 0.11, armOut: 0.4, lean: -0.05 }, sole: [0.06, -0.09, 0.2], top: 2.5, waddle: 0.03, pace: 0.95,
  cards: ['#33246b', '#4d3a9a', '#ffd23f'], glint: [0.13, 0.34, 0.28], sleeve: { p: [0.066, 0.03, -0.03], r: [0.1, 1.2, 0.22] }, hold: { free: [0.85, 0.02, 0.42], freePole: [0.6, -1, -0.3], fan: [0.34, 0.12, 0.74], fanRot: [-0.1, 0.1, 0.26] },
  face: { w: 0.4, h: 0.4, ex: 0.42, ey: 0.42, ew: 0.23, eh: 0.36, lid: 0.32, wry: -0.05, slant: 0.09, lidC: '#c9885e', lidL: '#3a1c2a', my: -0.68, mx: 0, mw: 0.27, cheek: '#f58d72', cx: 0.72, cy: -0.12, cr: 0.17 },
  win: { fan: [0.62, 0.45, 0.62], free: [0.95, 0.42, 0.2], pole: [0.4, -1, -0.2], back: 0.16, more: (J, u, lf, t, X) => { const b = bump(1.15, 1.5, 2.0, 2.4, u); J.spine.rotation.x += b * 0.85; J.head.rotation.x += b * 0.1; X.free = lerp3(X.free, [-0.5, -0.25, 0.6], b); X.fan = lerp3(X.fan, [0.95, 0.2, -0.25], b); X.hop *= 1 - b; X.bow = b; } },
  body: () => K.paint(256, 256, (g, w, h) => { // top four fifths: the coat. Bottom fifth: the striped trousers
    K.vgrad(g, w, h * 0.8, [[0, '#ea3a4c'], [1, '#c9273d']]); const X = (x) => w * (0.5 + x), Y = (v) => h * 0.8 * (1 - v);
    const vest = (k) => { g.beginPath(); g.moveTo(X(-0.02 * k), Y(-0.1)); g.lineTo(X(-0.13 * k), Y(0.22)); g.quadraticCurveTo(X(-0.17 * k), Y(0.6), X(-0.1 * k), Y(1)); g.lineTo(X(0.1 * k), Y(1)); g.quadraticCurveTo(X(0.17 * k), Y(0.6), X(0.13 * k), Y(0.22)); g.lineTo(X(0.02 * k), Y(-0.1)); g.closePath(); };
    vest(1.28); g.fillStyle = '#ffcb3d'; g.fill(); vest(1); g.fillStyle = '#fff1d2'; g.fill(); g.strokeStyle = '#eed29a'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(0), Y(1)); g.stroke();
    for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#fff1d2' : '#4a3a94'; g.fillRect(i * w / 24, h * 0.8, w / 24 + 1, h * 0.2); }
  }),
  make({ M, D, P, J, bodyGeo }) {
    const C = { red: '#e4364a', cape: '#3a2c86', gold: '#ffc83a', skin: '#ffc79c', nose: '#ff9478', hair: '#2b2338', boot: '#2f2940', white: '#fff8ea' }, HC = 0.235, sy = D.hip + 0.02;
    const head = { r: [0.222, 0.27, 0.225], ws: 22, hs: 16, jaw: 0.22, chin: 0.1, cheek: 0.05, soft: 0.6 };
    J('hat', 'head', [0.012, HC + 0.165, -0.01]); J('stache', 'head', [0, HC - 0.062, 0.222]); J('cape', 'spine', [0, 1.12 - sy, -0.1]); J('cape2', 'cape', [0, -0.36, -0.12]); M.each((s, k) => J('brow' + k, 'head', [s * 0.085, HC + 0.142, 0.196]));
    return () => {
      bodyGeo(loft([[0.66, 0.14, 0.13], [0.6, 0.185, 0.175], [0.615, 0.205, 0.195], [0.7, 0.182, 0.17, 0.005], [0.78, 0.18, 0.165, 0.01], [0.92, 0.238, 0.215, 0.03], [1.02, 0.235, 0.2, 0.02], [1.12, 0.165, 0.14, 0.0], [1.2, 0.085, 0.085]], { seg: 20, rings: 10, capB: false }), 0.6, 0.72, 0.84, null, 0.215);
      for (const [y, z] of [[1.0, 0.222], [0.9, 0.248], [0.8, 0.196]]) P('gloss', coin(0.021, 1), C.red, 'spine', { p: [0, y - sy, z], r: [-0.3 + (1 - y) * 2.4, 0, 0] });
      M.each((s, k) => {
        const x = s * D.shX, y = D.shY, A = D.upper + D.fore, kn = D.hip - D.thigh, lx = s * D.hipX;
        P('cloth', loft([[-A + 0.02, 0.052, 0.054], [-A * 0.75, 0.056, 0.058], [-A * 0.4, 0.063, 0.066], [-0.05, 0.088, 0.09], [0.03, 0.074, 0.076], [0.055, 0.03, 0.03]], { seg: 10, rings: 7, capA: false, capB: false }).translate(x, y, 0), C.red, (px, py) => { const q = two('arm', 'fore', y - D.upper, 0.06)(px, py), w = 0.5 * sstep(-0.04, 0.05, py - y); return [[q[0][0], q[0][1] * (1 - w)], q[1], ['spine', w * q[0][1]]]; });
        P('cloth', loft([[-0.02, 0.05, 0.052], [-0.012, 0.075, 0.077], [0.05, 0.092, 0.094], [0.058, 0.07, 0.072], [0.03, 0.05, 0.05]], { seg: 12, rings: 4, capA: false, capB: false }), C.gold, 'hand' + k); P('skin', mitten(0.95), C.white, 'hand' + k);
        P('body', uvRect(loft([[0.2, 0.062, 0.066], [0.3, 0.072, 0.077], [0.4, 0.078, 0.084], [0.52, 0.092, 0.098], [0.66, 0.095, 0.105]], { seg: 12, rings: 6, capA: false, capB: false }), 0, 0.01, 1, 0.19).translate(lx, 0, 0), null, two('leg', 'shin', kn, 0.05));
        P('gloss', loft([[-0.09, 0.06, 0.13, 0.05], [-0.06, 0.075, 0.148, 0.055], [-0.02, 0.068, 0.118, 0.035], [0.03, 0.062, 0.075, 0.0], [0.12, 0.074, 0.078, 0], [0.135, 0.084, 0.088, 0], [0.15, 0.07, 0.072, 0]], { seg: 12, rings: 7, capA: false, capB: false }), C.boot, 'foot' + k); P('gloss', loft([[-0.11, 0.058, 0.13, 0.05], [-0.1, 0.075, 0.152, 0.055], [-0.082, 0.078, 0.155, 0.055], [-0.076, 0.066, 0.14, 0.053]], { seg: 12, rings: 3, capB: false }), '#1f1a2e', 'foot' + k);
        P('gloss', lathe([[0.034, -0.02], [0.03, 0.03], [0.02, 0.06], [0, 0.072]], { seg: 8, smoothing: 1 }), C.boot, 'foot' + k, { p: [0, -0.052, 0.19], r: [0.75, 0, 0] });
      });
      P('cloth', loft([[-0.07, 0.07, 0.08], [-0.03, 0.17, 0.155], [0.02, 0.185, 0.17]], { seg: 12, rings: 3, capB: false }), '#4a3a94', 'hips');
      // cape with a gold lining, and its tall collar
      const cw = (px, py) => { const t = sstep(0.98, 0.5, py); return t < 0.5 ? [['cape', 1 - t], ['cape2', t]] : [['cape2', t], ['cape', 1 - t]]; };
      P('cloth', sheet((u, v) => { const a = (u - 0.5) * 2.75, r = mix(0.215, 0.43, Math.pow(v, 0.75)) * (1 + 0.075 * v * Math.cos(a * 8)); return V3(-Math.sin(a) * r * 1.05, 1.13 - 0.86 * v + 0.05 * v * Math.cos(u * TAU * 2), -Math.cos(a) * r * 0.86 - 0.02); }, 17, 5, 0.014, C.cape, C.gold), null, cw);
      P('cloth', sheet((u, v) => { const a = (u - 0.5) * 3.5, h = 1 - v, r = mix(0.16, 0.3, Math.pow(h, 0.8)); return V3(-Math.sin(a) * r, 1.1 + h * (0.2 + 0.1 * Math.abs(u - 0.5) * 2 * (1 - sstep(0.42, 0.5, Math.abs(u - 0.5)))), -Math.cos(a) * r * 0.85 + 0.0); }, 14, 2, 0.014, C.cape, C.gold), null, () => [['spine', 1]]);
      M.each((s) => { P('gloss', ball(0.036, 0.036, 0.022, 9), C.gold, 'spine', { p: [s * 0.165, 1.105 - sy, 0.075] }); P('cloth', place(extrude([[0, 0.018], [0.075, 0.05], [0.088, 0], [0.075, -0.05], [0, -0.018]], 0.04, { bevel: 0.012, bevelSeg: 1, curve: true, seg: 2 }), { s: [s, 1, 1] }), C.cape, 'spine', { p: [0, 1.145 - sy, 0.125], r: [-0.2, 0, 0] }); }); P('gloss', ball(0.024, 0.026, 0.02, 8), C.gold, 'spine', { p: [0, 1.145 - sy, 0.148] });
      // ---- head
      const hg = K.headGeo(head), HL = (x, y, z) => Math.min(0.24 - z - Math.max(0, -0.2 - y) * 3, z > -0.1 ? 1 : y + 0.4);
      P('skin', hg.clone(), C.skin, 'head', { p: [0, HC, 0] }); P('skin', hairShell(head, HL, 0.07), C.hair, 'head', { p: [0, HC, 0] });
      P('skin', loft([[-0.02, 0.045, 0.042], [0.03, 0.044, 0.042], [0.085, 0.04, 0.038], [0.12, 0.026, 0.026], [0.133, 0.008, 0.008]], { seg: 10, rings: 5, capA: false }), C.nose, 'head', { p: [0, HC + 0.0, 0.2], r: [PI / 2 - 0.42, 0, 0] });
      M.each((s, k) => { P('skin', ball(0.028, 0.05, 0.036, 8), '#f5b488', 'head', { p: [s * 0.222, HC - 0.02, 0.0] });
        P('skin', tube([V3(-s * 0.01, -0.004, 0.006), V3(s * 0.07, 0.004, 0.022), V3(s * 0.16, -0.03, 0.0), V3(s * 0.265, -0.012, -0.03), V3(s * 0.325, 0.07, -0.045), V3(s * 0.285, 0.135, -0.04), V3(s * 0.225, 0.115, -0.03), V3(s * 0.235, 0.07, -0.028)], (v) => 0.036 * (v < 0.25 ? mix(0.75, 1, v * 4) : Math.pow(1 - (v - 0.25) / 0.76, 0.8)) + 0.004, (v) => 0.03 * (v < 0.25 ? mix(0.75, 1, v * 4) : Math.pow(1 - (v - 0.25) / 0.76, 0.8)) + 0.004, { seg: 6, rings: 16, up: V3(0, 0.2, 1) }), C.hair, 'stache');
        P('skin', tube([V3(-0.055, -0.014, 0.004), V3(-0.005, 0.016, 0.01), V3(0.06, 0.03, -0.022)], (v) => 0.013 + 0.008 * Math.sin(v * PI), (v) => 0.018 * Math.sqrt(Math.max(0.05, 1 - (v * 2 - 1) ** 2)), { seg: 6, rings: 6 }), C.hair, 'brow' + k, { s: [s, 1, 1] }); });
      P('skin', loft([[-0.1, 0.004, 0.004, 0.035], [-0.06, 0.02, 0.018, 0.025], [-0.01, 0.034, 0.028, 0.008], [0.025, 0.022, 0.016, 0]], { seg: 8, rings: 5 }), C.hair, 'head', { p: [0, HC - 0.235, 0.178] });
      // hat: flares at the top, brim curls at the sides, a card in the band
      P('gloss', K.lumpy(lathe([[0.19, 0.0], [0.29, -0.012], [0.325, 0.0], [0.322, 0.022], [0.27, 0.026], [0.2, 0.03], [0.186, 0.1], [0.186, 0.24], [0.21, 0.38], [0.246, 0.47], [0.24, 0.492], [0.19, 0.496], [0, 0.476]], { seg: 21, smoothing: 1 }), (v) => { v.y += sstep(0.2, 0.33, Math.hypot(v.x, v.z)) * (1 - sstep(0.05, 0.1, v.y)) * (Math.abs(v.x) * 0.24 - Math.abs(v.z) * 0.12); }), '#3b3160', 'hat', { r: [-0.04, 0, -0.1] });
      P('cloth', loft([[0.034, 0.19, 0.19], [0.038, 0.206, 0.206], [0.108, 0.2, 0.2], [0.112, 0.18, 0.18]], { seg: 22, rings: 3, capA: false, capB: false }), C.red, 'hat', { r: [-0.04, 0, -0.1] });
      P('cards', cardGeo(4, CW * 0.72, CH * 0.72), null, 'hat', { p: [0.135, 0.155, 0.158], r: [0, 0.65, -0.32] });
      return { hg, HC };
    };
  },
  pose: (M, J, X, t, anim) => {
    const q = X.hit, b = anim === 'bounced', st = b ? sstep(0, 0.04, X.u) * (1 - sstep(0.55, 0.68, X.u)) : 0, pop = b && X.u > 0.62 ? K.jelly(X.u - 0.62, 3.2, 6) : 0;
    J.hat.scale.set(1 + st * 0.16, 1 - st * 0.72 + pop * 0.22, 1 + st * 0.16); J.hat.position.y += (b ? 0 : X.hop * 0.1); J.hat.rotation.set(-X.browUp * 0.03, 0, X.wob * 0.05); J.hat.position.y -= (X.slip || 0) * 0.02;
    J.stache.rotation.set(0, 0, X.wob * 0.08 + Math.sin(t * 2.2) * 0.015); J.stache.position.y += X.browUp * 0.008 + (X.ex === 'laugh' || X.ex === 'talk' ? 0.02 : 0); J.stache.scale.set(1 + X.browUp * 0.05 - X.hit * 0.1, 1 - (X.sag || 0) * 0.5 + Math.max(0, q) * 0.4, 1);
    J.cape.rotation.set(0.05 + X.hop * 0.18 + (anim === 'walk' ? 0.24 : 0) + (X.bow || 0) * -0.35 + Math.max(0, q) * 0.3, 0, -X.wob * 0.05); J.cape2.rotation.set(0.05 + Math.sin(t * 2.2 - 1) * 0.04 + (anim === 'walk' ? 0.12 + Math.sin(t * 15 - 1) * 0.07 : 0) + X.hop * 0.3, 0, -X.wob * 0.09);
    J.browL.rotation.z = -X.brow * 0.5; J.browR.rotation.z = X.brow; J.browL.position.y += X.browUp * 0.012; J.browR.position.y += X.browUp * 0.03;
  },
};

// ---------------- Crease: a person folded from paper. Every edge is sharp, a blue paper crane sits on their head, paper boats for shoes
WHO.crease = {
  name: 'Crease', scale: 1.12, dims: { hip: 0.52, neck: 1.0, shX: 0.2, shY: 0.9, upper: 0.21, fore: 0.19, hipX: 0.1, thigh: 0.21, ankle: 0.09, armOut: 0.5, lean: 0 }, sole: [0.05, -0.1, 0.2], top: 2.08, stride: 0.7, waddle: 0.02, pace: 0.9,
  cards: ['#2b5fe0', '#4d86ff', '#fff3dc'], glint: [0.16, 0.36, 0.28], sleeve: false, hold: { free: [-0.05, -0.38, 0.55], freePole: [1, -0.5, 0], fan: [0.4, 0.05, 0.74], spread: 0.21, fanRot: [-0.1, 0.1, 0.28] },
  face: { w: 0.42, h: 0.34, ex: 0.56, ey: 0.12, ew: 0.23, eh: 0.4, lid: 0.3, wry: 0, slant: 0.16, lidC: '#8fb2ff', lidL: '#17256b', iris: '#2b6cff', my: -0.56, mx: 0, mw: 0.24, lipW: 0.055, extra: (g) => { for (const s of [-1, 1]) K.poly(g, [[s * 0.72, -0.4], [s * 1.0, -0.36], [s * 0.86, -0.64]], '#ff9f8c'); } },
  win: { fan: [0.55, 0.4, 0.7], free: [-0.32, -0.12, 0.62], pole: [1, -0.4, 0], back: 0.02 },
  body: () => K.paint(256, 128, (g, w, h) => { // jacket: two crossed lapels
    K.vgrad(g, w, h, [[0, '#e9bd7c'], [1, '#d6a25d']]); const X = (x) => w * (0.5 + x), Y = (v) => h * (1 - v);
    K.poly(g, [[X(-0.13), Y(1)], [X(0.13), Y(1)], [X(0), Y(0.42)]], '#fff3dc'); K.poly(g, [[X(0.2), Y(1.05)], [X(0.1), Y(1.05)], [X(-0.1), Y(0)], [X(0.03), Y(0)]], '#2b6cff'); K.poly(g, [[X(-0.2), Y(1.05)], [X(-0.1), Y(1.05)], [X(0.13), Y(0)], [X(0.0), Y(0)]], '#5a8dff');
  }),
  make({ M, D, P, J, bodyGeo }) {
    const C = { kraft: '#e3b26c', kraftDk: '#c98f49', blue: '#2b6cff', blueLt: '#6e9dff', blueDk: '#1d47c4', paper: '#fff0d6' }, HC = 0.25, sy = D.hip + 0.02;
    J('crane', 'head', [0, HC + 0.205, -0.02]); M.each((s, k) => J('wing' + k, 'crane', [s * 0.045, 0.05, 0])); J('neck', 'crane', [0, 0.03, 0.09]); J('skirt', 'hips', [0, 0.1, 0]); M.each((s, k) => J('brow' + k, 'head', [s * 0.12, HC + 0.105, 0.2]));
    return () => {
      bodyGeo(fold(loft([[0.6, 0.15, 0.145], [0.72, 0.185, 0.175, 0.005], [0.86, 0.235, 0.2, 0.015], [0.94, 0.18, 0.15], [1.01, 0.08, 0.08]], { seg: 8, rings: 4, capA: false })), 0.58, 0.7, 0.82, 'spine_');
      // pleated skirt, like a paper lampshade
      const pl = 11, pleat = (y0, y1, r0, r1, c, inner) => fold(K.skinGrid(pl * 2, 1, (u, v) => { const i = Math.round(u * pl * 2), a = (i / (pl * 2)) * TAU, z = i % 2 ? 1 : 0.8, r = mix(r1, r0, 1 - v) * z * (inner ? 0.93 : 1); return V3(-Math.sin(a) * r, mix(y0 - (i % 2 ? 0.025 : 0), y1, v), -Math.cos(a) * r); }), 8);
      P('cloth', tint(pleat(0.3, 0.63, 0.4, 0.15), (x, y, z) => mix(0.86, 1, sstep(0.3, 0.44, y))), C.kraft, () => [['skirt', 1]]); P('cloth', K.flip(pleat(0.302, 0.62, 0.4, 0.15, 0, true)), C.blueDk, () => [['skirt', 1]]);
      for (const g of [P('cloth', new THREE.BufferGeometry().copy(pleat(0.302, 0.352, 0.404, 0.37)), C.blue, () => [['skirt', 1]])]) g.computeBoundingBox();
      // sash and its folded bow behind
      P('cloth', fold(loft([[0.575, 0.165, 0.158], [0.58, 0.19, 0.183], [0.69, 0.196, 0.188], [0.695, 0.17, 0.16]], { seg: 8, rings: 3, capA: false, capB: false })), C.blue, 'spine', { p: [0, -sy, 0] });
      M.each((s) => { P('cloth', fold(sheet((u, v) => V3(s * (0.02 + u * 0.2), 0.04 + (v - 0.5) * mix(0.05, 0.26, u) + u * 0.05, -0.2 - 0.05 * Math.sin(v * PI) - u * 0.03), 1, 2, 0.02, C.blueLt, C.blueDk), 10), null, 'spine', { p: [0, 0.6 - sy, 0] }); P('cloth', fold(sheet((u, v) => V3(s * (0.015 + v * 0.1 + (u - 0.5) * 0.09), 0.02 - v * 0.27 + (u - 0.5) * s * -0.05, -0.2 - v * 0.17 - (u === 0.5 ? 0.02 : 0)), 2, 1, 0.015, C.blue, C.blueDk), 10), null, 'spine', { p: [0, 0.6 - sy, 0] }); });
      P('cloth', fold(K.rbox(0.07, 0.085, 0.06, 0.012, 1)), C.blue, 'spine', { p: [0, 0.64 - sy, -0.2] });
      M.each((s, k) => {
        const x = s * D.shX, y = D.shY, A = D.upper + D.fore, kn = D.hip - D.thigh, lx = s * D.hipX;
        // sleeves fold out to wide points
        P('cloth', fold(loft([[-D.upper, 0.082, 0.1], [-0.07, 0.076, 0.085], [0.03, 0.07, 0.075], [0.06, 0.02, 0.02]], { seg: 6, rings: 3, capB: false })), C.kraft, 'arm' + k);
        P('cloth', fold(loft([[-D.fore + 0.05, 0.05, 0.05, -0.03], [-D.fore - 0.005, 0.085, 0.16, -0.05], [-D.fore + 0.02, 0.1, 0.18, -0.055], [0.02, 0.08, 0.098]], { seg: 6, rings: 3, capB: false })), C.kraft, 'fore' + k); P('cloth', fold(loft([[-D.fore - 0.012, 0.086, 0.162, -0.05], [-D.fore - 0.01, 0.103, 0.187, -0.055], [-D.fore + 0.032, 0.102, 0.182, -0.055], [-D.fore + 0.034, 0.08, 0.15, -0.05]], { seg: 6, rings: 3, capA: false, capB: false })), C.blue, 'fore' + k);
        P('skin', fold(loft([[-0.165, 0.025, 0.035], [-0.12, 0.06, 0.072], [-0.05, 0.058, 0.068], [0.03, 0.035, 0.04]], { seg: 6, rings: 3 })), C.paper, 'hand' + k); P('skin', fold(loft([[-0.05, 0.02, 0.022], [0.0, 0.03, 0.03], [0.05, 0.005, 0.008]], { seg: 4, rings: 2 })), C.paper, 'hand' + k, { p: [0, -0.075, 0.07], r: [0.6, 0, 0] });
        P('cloth', fold(loft([[-D.thigh, 0.062, 0.062], [0.0, 0.075, 0.08]], { seg: 6, capA: false })), C.blueDk, 'leg' + k); P('cloth', fold(loft([[-0.22, 0.045, 0.045], [0.02, 0.064, 0.064]], { seg: 6 })), C.blueDk, 'shin' + k);
        // paper boats
        P('skin', fold(loft([[-0.09, 0.045, 0.1, 0.045], [0.0, 0.092, 0.215, 0.05], [0.004, 0.078, 0.19, 0.05], [-0.03, 0.04, 0.1, 0.05]], { seg: 4, rings: 3, capB: false })), C.paper, 'foot' + k); P('skin', fold(loft([[-0.04, 0.05, 0.115, 0.035], [0.085, 0.004, 0.03, 0.02]], { seg: 4 })), C.blueLt, 'foot' + k);
      });
      // ---- head: a folded gem with the crease of the paper as the nose
      const hg = fold(loft([[-0.245, 0.05, 0.07, 0.07], [-0.13, 0.205, 0.2, 0.025], [0.03, 0.262, 0.235, 0.0], [0.17, 0.225, 0.205, -0.01], [0.25, 0.1, 0.1, -0.02]], { seg: 8 }), 10);
      P('skin', hg.clone(), C.paper, 'head', { p: [0, HC, 0] }); P('skin', fold(place(new THREE.TetrahedronGeometry(0.05), { r: [0.6155, PI / 4, 0] })), '#ffb59c', 'head', { p: [0, HC - 0.035, 0.24], r: [-0.35, 0, 0], s: [0.8, 1.1, 0.95] });
      // paper hair: a cap with a zigzag fringe
      for (const inner of [0, 1]) P('skin', fold((inner ? (g) => K.flip(g).scale(0.96, 0.985, 0.96) : (g) => g)(K.skinGrid(16, 2, (u, v) => { const i = Math.round(u * 16), a = i / 16 * TAU, bk = 0.5 + 0.5 * Math.cos(a), low = mix(0.125, -0.17, sstep(0.25, 0.75, bk)) + (i % 2 ? -0.05 : 0.02), y = v === 0 ? low : v === 0.5 ? 0.17 : 0.262, r = v === 0 ? mix(0.284, 0.25, sstep(0.4, 0.8, bk)) : v === 0.5 ? 0.262 : 0.1; return V3(-Math.sin(a) * r, y, -Math.cos(a) * r * 0.92 - 0.005); }, { capB: true })), 10), inner ? '#16378f' : C.blueDk, 'head', { p: [0, HC, 0] });
      M.each((s, k) => P('skin', fold(K.rbox(0.1, 0.026, 0.02, 0.005, 1)), C.blueDk, 'brow' + k, { r: [0, s * 0.42, s * 0.18] }));
      // the crane: body, two wings that flap, neck and beak, tail
      P('skin', fold(loft([[-0.05, 0.1, 0.13], [0.03, 0.085, 0.14], [0.12, 0.004, 0.05]], { seg: 4 }), 8), C.blue, 'crane');
      M.each((s, k) => { P('skin', fold(sheet((u, v) => { const L = u; const c = (v - 0.5) * (1 - Math.pow(L, 1.3)) * 0.3; return V3(s * (0.01 + L * 0.42), 0.0 + L * 0.27 + c * 0.75 + (v === 0.5 ? 0.02 * (1 - L) : 0), 0.015 - c * 0.72 - L * 0.07); }, 3, 2, 0.013, C.blueLt, C.blue), 7), null, 'wing' + k); });
      P('skin', fold(tube([V3(0, -0.03, 0.0), V3(0, 0.12, 0.07), V3(0, 0.23, 0.11)], (v) => 0.042 * (1 - v * 0.55), (v) => 0.05 * (1 - v * 0.55), { seg: 4, rings: 2, up: V3(1, 0, 0) }), 8), C.blue, 'neck'); P('skin', fold(loft([[-0.03, 0.028, 0.032], [0.03, 0.03, 0.03], [0.13, 0.002, 0.002]], { seg: 4 }), 8), C.paper, 'neck', { p: [0, 0.232, 0.115], r: [2.0, 0, 0] });
      P('skin', fold(tube([V3(0, 0.0, -0.08), V3(0, 0.1, -0.2), V3(0, 0.24, -0.27)], (v) => 0.045 * (1 - v) + 0.002, (v) => 0.05 * (1 - v) + 0.002, { seg: 4, rings: 2, up: V3(1, 0, 0) }), 8), C.blueLt, 'crane');
      return { hg, HC };
    };
  },
  pose: (M, J, X, t, anim) => {
    const q = X.hit, fl = anim === 'win' ? Math.sin(t * 14) * 0.45 : anim === 'walk' ? Math.sin(t * 14.4) * 0.16 : Math.sin(t * 2.2 - 0.6) * 0.05, dr = (X.sag || 0) * 0.75 + Math.max(0, q) * 1.0 - X.hop * 0.35;
    J.wingL.rotation.z = -fl + dr; J.wingR.rotation.z = fl - dr; J.crane.position.y += X.hop * (anim === 'bounced' ? 0.12 : 0.05); J.neck.rotation.set((X.sag || 0) * 0.8 + X.wob * 0.12 - fl * 0.2, X.browUp * 0.2, 0);
    if (anim === 'bounced') { J.spine.scale.set(1 + q * 0.14, 1 - q * 0.3, 1 + q * 0.14); J.skirt.scale.set(1 + q * 0.28, 1 - q * 0.38, 1 + q * 0.28); J.head.scale.set(1 + q * 0.1, 1 - q * 0.24, 1 + q * 0.1); }
    J.skirt.rotation.set(X.hop * -0.03, anim === 'walk' ? X.step * 0.2 : Math.sin(t * 2.2) * 0.02, X.wob * 0.04); J.browL.rotation.z = X.brow * 0.5; J.browR.rotation.z = -X.brow * 0.5; J.browL.position.y += X.browUp * 0.018; J.browR.position.y += X.browUp * 0.018;
  },
};

// ---------------- Lady Topshelf: the champion, built like her own trophy. Golden bell gown, tower of hair, a collar of cards
const crownGeo = (r, h, n = 5, th = 0.022) => { const top = [], bot = [], m = n * 6; const o = []; for (let i = 0; i <= m; i++) { const f = (i / m * n) % 1, y = h * (0.42 + 0.58 * Math.pow(Math.abs(f - 0.5) * 2, 1.5)); top.push(y); } return merge([K.skinGrid(m, 3, (u, v) => { const i = Math.round(u * m), a = u * TAU, y = v < 0.3 || v > 0.9 ? 0 : top[i], rr2 = (v < 0.5 ? r : r - th) + y * 0.22; return V3(-Math.sin(a) * rr2, y, -Math.cos(a) * rr2); })].map((g) => K.crease(g, 45))); };
WHO.topshelf = {
  name: 'Lady Topshelf', scale: 1.08, head: 1.12, dims: { hip: 0.6, neck: 1.08, shX: 0.2, shY: 0.975, upper: 0.22, fore: 0.2, hipX: 0.09, thigh: 0.27, ankle: 0.09, armOut: 0.55, lean: -0.05 }, sole: [0.05, -0.08, 0.16], top: 2.42, waddle: 0.0, stride: 0.4, pace: 0.8,
  cards: ['#9c1f4f', '#c23a6c', '#ffd766'], glint: [0.02, 0.62, 0.22], sleeve: false, hold: { free: [0.45, -0.52, 0.1], freePole: [1, 0.05, -0.4], fan: [0.55, 0.02, 0.66], fanRot: [-0.1, 0.1, 0.42] },
  face: { w: 0.42, h: 0.36, ex: 0.47, ey: 0.14, ew: 0.25, eh: 0.36, lid: 0.22, wry: 0, slant: -0.03, lidC: '#a14fa8', lidL: '#2a1530', iris: '#e0a020', lash: true, my: -0.62, mx: 0.02, mw: 0.27, lip: '#d3265a', lipW: 0.085, cheek: '#c8623f', cx: 0.8, cy: -0.36, cr: 0.17, extra: (g) => K.oval(g, -0.52, -0.62, 0.035, 0.035, '#4a2418') },
  win: { fan: [0.75, 0.32, 0.5], free: [-0.5, 0.5, 0.52], pole: [1, -0.1, 0], back: 0.17 },
  body: () => K.paint(256, 256, (g, w, h) => { // gown: gold, a cream panel in front, a deep red hem with little cups
    K.vgrad(g, w, h, [[0, '#ffd94d'], [0.55, '#ffc72c'], [1, '#f5ab1c']]); const X = (x) => w * (0.5 + x), Y = (v) => h * (1 - v);
    g.fillStyle = '#b3234f'; g.fillRect(0, Y(0.13), w, h); g.fillStyle = '#fff0c4'; g.fillRect(0, Y(0.142), w, 4); for (let i = 0; i < 14; i++) star(g, (i + 0.5) * w / 14, Y(0.068), 6, '#ffd766');
    const pn = (k, c) => { g.beginPath(); g.moveTo(X(-0.12 * k), Y(-0.05)); g.quadraticCurveTo(X(-0.07 * k), Y(0.35), X(-0.035 * k), Y(0.58)); g.lineTo(X(0.035 * k), Y(0.58)); g.quadraticCurveTo(X(0.07 * k), Y(0.35), X(0.12 * k), Y(-0.05)); g.closePath(); g.fillStyle = c; g.fill(); }; pn(1.16, '#b3234f'); pn(1, '#fff3d6');
    for (let i = 0; i < 4; i++) star(g, X(0), Y(0.1 + i * 0.115), 13 - i * 2, i % 2 ? '#d3365f' : '#f0a81e');
    K.poly(g, [[X(-0.13), Y(1)], [X(0.13), Y(1)], [X(0), Y(0.76)]], '#b06f45');
  }),
  make({ M, D, P, J, bodyGeo }) {
    const C = { gold: '#ffc72c', goldDk: '#e89a17', red: '#b3234f', skin: '#b87648', hair: '#fff0c0', cream: '#fff3d6' }, HC = 0.235, sy = D.hip + 0.02, head = { r: [0.232, 0.24, 0.222], ws: 22, hs: 16, jaw: 0.24, cheek: 0.05, soft: 0.6 };
    J('skirt', 'hips', [0, 0.04, 0]); J('tower', 'head', [0, HC + 0.13, -0.03]); J('tower2', 'tower', [0, 0.24, -0.02]); J('tiara', 'tower2', [0, 0.205, -0.02]); M.each((s, k) => { J('curl' + k, 'head', [s * 0.232, HC + 0.03, -0.03]); J('brow' + k, 'head', [s * 0.1, HC + 0.112, 0.196]); });
    return () => {
      bodyGeo(loft([[0.09, 0.38, 0.37], [0.012, 0.42, 0.41], [0.02, 0.455, 0.445], [0.1, 0.45, 0.44], [0.24, 0.385, 0.375], [0.4, 0.285, 0.275], [0.55, 0.19, 0.18], [0.63, 0.158, 0.145], [0.73, 0.18, 0.165], [0.86, 0.225, 0.195, 0.018], [0.96, 0.195, 0.16, 0.005], [1.04, 0.1, 0.095], [1.09, 0.075, 0.075]], { seg: 27, rings: 10, capB: false, f: (u, v, y) => 1 + 0.045 * Math.cos(u * TAU * 9 + PI) * sstep(0.5, 0.05, y) }), 0.02, 0.16, 0.84, (x, y) => { const t = sstep(0.54, 0.68, y); return [['spine', t], ['skirt', 1 - t]]; });
      P('cloth', tint(ring(0, 0.165, 0.152, 0.03, 0.02, { seg: 6, rings: 20 }), () => 1), C.red, 'spine', { p: [0, 0.635 - sy, 0] }); P('gloss', ball(0.034, 0.038, 0.02, 9), '#ff4f7d', 'spine', { p: [0, 0.635 - sy, 0.17] });
      M.each((s, k) => {
        const x = s * D.shX, y = D.shY, A = D.upper + D.fore;
        P('cloth', place(loft([[-0.12, 0.05, 0.05], [-0.1, 0.085, 0.085], [-0.03, 0.118, 0.118], [0.045, 0.105, 0.105], [0.09, 0.04, 0.04]], { seg: 18, rings: 6, capA: false, f: (u) => 1 + 0.05 * Math.cos(u * TAU * 9) }), { p: [s * 0.012, 0, 0] }), C.gold, 'arm' + k); P('cloth', ring(-0.115, 0.058, 0.058, 0.014, 0.016, { seg: 5, rings: 12 }), C.red, 'arm' + k);
        P('skin', loft([[-A + 0.02, 0.042, 0.043], [-A * 0.7, 0.05, 0.052], [-A * 0.45, 0.05, 0.053], [-0.09, 0.055, 0.056]], { seg: 9, rings: 6, capA: false, capB: false }).translate(x, y, 0), C.red, two('arm', 'fore', y - D.upper, 0.05)); P('skin', mitten(0.88), C.red, 'hand' + k); P('gloss', ring(0.01, 0.05, 0.051, 0.012, 0.012, { seg: 5, rings: 12 }), C.gold, 'hand' + k);
        P('gloss', loft([[-0.09, 0.05, 0.1, 0.04], [-0.05, 0.062, 0.115, 0.045], [0.0, 0.045, 0.07, 0.01], [0.03, 0.035, 0.035, -0.01]], { seg: 10, rings: 4 }), C.red, 'foot' + k); P('skin', loft([[0.1, 0.04, 0.04], [0.33, 0.05, 0.05], [0.6, 0.075, 0.075]], { seg: 7, capA: false, capB: false }).translate(s * D.hipX, 0, 0), C.cream, two('leg', 'shin', D.hip - D.thigh, 0.05));
      });
      // collar: a hand of seven cards standing behind her head
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42; P('cards', cardGeo(i, CW * 1.35, CH * 1.35), null, 'spine', { p: V3(-Math.sin(a) * 0.43, 1.02 - sy + Math.cos(a) * 0.39, -0.2 - Math.cos(a) * 0.105 - i * 0.012), r: [-0.26, 0, a] }); }
      P('gloss', place(new THREE.TorusGeometry(0.215, 0.02, 5, 14, PI), { p: [0, 1.0 - sy, -0.2] }), C.gold, 'spine'); P('cloth', loft([[-0.06, 0.13, 0.055], [0.0, 0.225, 0.075], [0.06, 0.13, 0.055]], { seg: 12, rings: 3 }), C.red, 'spine', { p: [0, 0.99 - sy, -0.2] });
      // ---- head
      const hg = K.headGeo(head), HL = (x, y, z) => z > -0.1 ? y - 0.5 - 0.1 * Math.cos(x * 5) + 0.8 * Math.max(0, Math.abs(x) - 0.62) + Math.max(0, 0.15 - z) * 1.8 : y + 0.35;
      P('skin', cull(hg.clone(), head, (x, y, z) => HL(x, y, z) < 0.25), C.skin, 'head', { p: [0, HC, 0] }); P('skin', hairShell(head, HL, 0.1), C.hair, 'head', { p: [0, HC, 0] }); P('skin', ball(0.038, 0.034, 0.04, 9), '#d98463', 'head', { p: [0, HC - 0.03, 0.222] });
      // tower of hair: one ribbon wound upwards, leaning back a little
      const H0 = [[-0.05, 0.212, 0.205, 0.0], [0.05, 0.232, 0.222, -0.005], [0.15, 0.246, 0.235, -0.02], [0.28, 0.226, 0.216, -0.04], [0.38, 0.182, 0.175, -0.055], [0.455, 0.11, 0.11, -0.06], [0.48, 0.02, 0.02, -0.06]], wv = (u, y) => Math.abs(Math.sin(u * PI + y * 14.5));
      const tw = (px, py) => { const t = sstep(HC + D.neck + 0.2, HC + D.neck + 0.52, py); return t < 0.5 ? [['tower', 1 - t], ['tower2', t]] : [['tower2', t], ['tower', 1 - t]]; }, at = (y) => { let i = 1; while (i < H0.length - 2 && H0[i + 1][0] < y) i++; const t = clamp((y - H0[i][0]) / (H0[i + 1][0] - H0[i][0]), 0, 1); return [1, 2, 3].map((k) => mix(H0[i][k], H0[i + 1][k], t)); }, rb = []; // a red ribbon lies in the groove
      for (let i = 0; i <= 22; i++) { const y = mix(0.02, 0.4, i / 22), a = -(y * 14.5 / PI) * TAU, [rx, rz, cz] = at(y); rb.push(V3(-Math.sin(a) * rx * 0.98, y, -Math.cos(a) * rz * 0.98 + cz)); }
      P('skin', tube(rb, 0.012, 0.02, { seg: 4, rings: 34 }), C.red, tw, { p: [0, D.neck + HC + 0.13, -0.03] });
      P('skin', tint(loft(H0, { seg: 20, rings: 14, capA: false, f: (u, v, y) => 0.92 + 0.115 * Math.pow(wv(u, y), 0.6) }), (x, y, z) => { const q = wv(Math.atan2(-x, -z - 0.02) / TAU + 1, y), c = mix(0.7, 1, sstep(0.05, 0.6, q)); return [c, c * 0.95, c * 0.84]; }), C.hair, tw, { p: [0, D.neck + HC + 0.13, -0.03] });
      M.each((s, k) => { const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU * 1.9; pts.push(V3(Math.sin(a) * 0.022 * s, -i / 12 * 0.25, Math.cos(a) * 0.022)); } P('skin', tube(pts, (v) => 0.036 * (1 - v * 0.55), (v) => 0.036 * (1 - v * 0.55), { seg: 6, rings: 16, up: V3(1, 0, 0) }), C.hair, 'curl' + k); P('gloss', lathe([[0, -0.06], [0.02, -0.04], [0.012, -0.012], [0, 0]], { seg: 7, smoothing: 1 }), C.gold, 'head', { p: [s * 0.19, HC - 0.11, 0.075] });
        P('skin', tube([V3(-0.05, -0.012, 0.0), V3(0.0, 0.016, 0.012), V3(0.055, 0.014, -0.014)], (v) => 0.009 + 0.005 * Math.sin(v * PI), (v) => 0.012 * Math.sqrt(Math.max(0.05, 1 - (v * 2 - 1) ** 2)), { seg: 5, rings: 6 }), '#c99a4e', 'brow' + k, { s: [s, 1, 1] }); });
      P('metal', crownGeo(0.145, 0.175), '#ffc83a', 'tiara', { r: [-0.1, 0, 0] }); for (const a of [-1.256, 0, 1.256]) P('gloss', ball(0.022, 0.026, 0.014, 7), a ? '#4fb7ff' : '#ff3f6e', 'tiara', { p: V3(Math.sin(a) * 0.155, 0.045, Math.cos(a) * 0.155).applyEuler(new THREE.Euler(-0.1, 0, 0)), r: [0, a, 0] });
      return { hg, HC };
    };
  },
  pose: (M, J, X, t, anim) => {
    const q = X.hit, b = anim === 'bounced', sw = X.wob * 0.1 + Math.sin(t * 2.2 - 0.7) * 0.015; J.tower.scale.set(1 + q * 0.18, 1 - q * 0.34, 1 + q * 0.18); J.tower.rotation.set(X.hop * -0.06, 0, -sw * 0.6); J.tower2.rotation.set(X.hop * -0.05 + (X.sag || 0) * 0.12, 0, -sw);
    J.tiara.position.y += X.hop * (b ? 0.26 : 0.06); J.tiara.rotation.set(0, 0, X.wob * 0.12 + (X.slip || 0) * 0.3); J.curlL.rotation.set(X.hop * 0.4, 0, -X.hop * 0.5 + X.wob * 0.2); J.curlR.rotation.set(X.hop * 0.4, 0, X.hop * 0.5 + X.wob * 0.2);
    J.skirt.scale.set(1 + Math.max(0, q) * 0.16 + X.sq * 0.08, 1 - Math.max(0, q) * 0.2 - X.sq * 0.13, 1 + Math.max(0, q) * 0.16 + X.sq * 0.08); J.skirt.rotation.set(anim === 'walk' ? 0.05 : -J.spine.rotation.x * 0.1, 0, anim === 'walk' ? X.step * 0.07 : X.wob * 0.03); J.browL.rotation.z = -X.brow * 0.3; J.browR.rotation.z = X.brow * 0.8; J.browL.position.y += X.browUp * 0.012; J.browR.position.y += X.browUp * 0.026;
  },
};

function build(opts = {}) {
  const id = WHO[opts.who] ? opts.who : 'nan', W = WHO[id], M = new K.Model('duelist_' + id), D = folkRig(M, W.dims), J = (n, p, at) => M.joint(n, p, at);
  M.W = W; M.id = id; const tex = (cache[id] ??= { faces: EX.map((m) => faceTex(W.face, m)), body: W.body(), cards: cardTex(...W.cards) }); glintT ??= glintTex();
  M.root.updateMatrixWorld(true); const S0 = { current: null }, P = (...a) => S0.current.put(...a);
  const bodyGeo = (g, y0, y1, dk = 0.8, joint = null, v0 = 0) => { g.computeBoundingBox(); const { min, max } = g.boundingBox, uv = g.attributes.uv, po = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, mix(v0, 1, clamp((po.getY(i) - min.y) / (max.y - min.y), 0.004, 0.996))); K.shadeBelow(g, y0, y1, dk); P('body', g, null, joint === 'spine_' ? () => [['spine', 1]] : joint || ((x, y) => { const t = sstep(D.hip - 0.1, D.hip + 0.1, y); return [['spine', t], ['hips', 1 - t]]; })); return g; };
  const finish = W.make({ M, D, P, J, bodyGeo });
  for (let i = 0; i < NC; i++) M.joint('card' + i, null, [0, 0, 0]); M.joint('crown', null, [0, W.top || 1.95, 0]);
  S0.current = skinner(M); const { hg, HC } = finish(); M.HC = HC;
  M.parts = S0.current.bags; for (let i = 0; i < NC; i++) P('cards', cardGeo(i), null, 'card' + i);
  const F = W.face, face = M.add(K.decal(hg, { from: [0, F.y || 0, 1], w: F.w, h: F.h, nx: 12, ny: 8, lift: 0.006 }), K.stickerMat(tex.faces[0], { finish: 'skin', unique: true }), 'head', { p: [0, HC, 0], name: 'face', receive: false }); M.face = face; M.faces = tex.faces;
  if (W.sleeve !== false) P('cards', cardGeo(6, CW * 0.8, CH * 0.8), null, 'handR', W.sleeve || { p: [0.094, -0.012, -0.03], r: [0.1, 1.25, -0.1] });
  const gl = M.add(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: glintT, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'head', { p: W.glint, name: 'glint', shadow: false, receive: false, order: 5 }); gl.visible = false; M.glint = gl;
  S0.current.done({ body: K.mat('#ffffff', { finish: W.bodyFinish || 'cloth', map: tex.body }), cloth: K.mat('#ffffff', { finish: 'cloth' }), skin: K.mat('#ffffff', { finish: 'skin' }), metal: K.mat('#ffffff', { finish: 'metal', env: 0.4 }), gloss: K.mat('#ffffff', { finish: 'gloss' }), cards: K.mat('#ffffff', { finish: 'satin', map: tex.cards }) });
  // the little crown that floats over a rival you have beaten
  M.crown = M.add(crownGeo(0.15, 0.16), K.mat('#ffc83a', { finish: 'metal' }), 'crown', { name: 'crown' }); M.crown.visible = !!opts.beaten;
  M.bake(); const g = new THREE.Group(); g.name = 'card_duelist'; M.root.scale.setScalar(W.scale || 1); g.add(M.root); g.userData.model = M; g.userData.J = M.J; g.userData.npcHeight = (W.top - 0.2) * (W.scale || 1); g.userData.refs = { crown: M.crown }; return g;
}

// ================================================================ movement
const bump = (a, b, c, d, x) => sstep(a, b, x) * (1 - sstep(c, d, x)), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), mS = new THREE.Matrix4(), mR = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qF = new THREE.Quaternion(), e1 = new THREE.Euler();
const vA = V3(), vB = V3(), vC = V3(), vD = V3(), vX = V3(), PALM = 0.09;
const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
function spineM(J) { J.hips.updateMatrix(); J.spine.updateMatrix(); return mS.multiplyMatrices(J.hips.matrix, J.spine.matrix); }
// put a palm at [out, up, forward], in arm lengths from the shoulder; pole = where the elbow points
function hand(M, k, at, pole = [0.7, -0.6, -0.5]) {
  const D = M.D, J = M.J, s = k === 'L' ? -1 : 1, L = D.upper + D.fore + PALM, a = D.upper, b = D.fore + PALM; vD.set(s * at[0] * L, at[1] * L, at[2] * L); let d = clamp(vD.length(), 0.35 * L, 0.985 * L); vD.normalize();
  vA.set(s * pole[0], pole[1], pole[2]); vX.crossVectors(vD, vA).normalize(); vA.crossVectors(vX, vD).normalize(); if (vA.dot(vB.set(s * pole[0], pole[1], pole[2])) < 0) vA.negate();
  const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), up = vB.copy(vD).multiplyScalar(c).addScaledVector(vA, Math.sqrt(1 - c * c)).clone(), fo = vC.copy(vD).multiplyScalar(d).addScaledVector(up, -a).normalize().clone();
  const basis = (dir, q) => { const y = dir.clone().negate(), z = vX.clone().cross(y).normalize(); return q.setFromRotationMatrix(m1.makeBasis(vX, y, z)); };
  basis(up, q1); J['arm' + k].quaternion.copy(q1); basis(fo, q2); J['fore' + k].quaternion.copy(q1.invert().multiply(q2)); J['hand' + k].quaternion.identity();
}
const palm = (M, k, out) => { const J = M.J; m1.copy(mS); for (const n of ['arm', 'fore', 'hand']) { const b = J[n + k]; b.updateMatrix(); m1.multiply(b.matrix); } return out.set(0, -PALM, 0.01).applyMatrix4(m1); };
function ground(M) { const J = M.J, [w, b, f] = M.W.sole, A = M.D.ankle; let y = 9; for (const k of ['L', 'R']) { m1.identity(); for (const n of ['hips', 'leg' + k, 'shin' + k, 'foot' + k]) { J[n].updateMatrix(); m1.multiply(J[n].matrix); } for (const z of [b, 0.03, f]) for (const x of [-w, w]) y = Math.min(y, vA.set(x, -A, z).applyMatrix4(m1).y); } return y; }
// hands at rest (fan hand, free hand) for each person
const HOLD = { fan: [0.42, 0.02, 0.72], fanRot: [-0.12, 0.12, 0.3], free: [0.42, -0.52, 0.2], freePole: [1, 0.1, -0.5], spread: 0.2 };

function pose(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, W = M.W, H = { ...HOLD, ...W.hold }, s = Math.sin, base = ['walk', 'talk', 'bounced'].includes(anim) ? anim : 'idle', J = folkPose(M, t, base, { speed: W.pace || 1 }), D = M.D, br = s(t * 2.2);
  const X = { ex: blink(t) ? 'shut' : 'sly', glint: 0, spread: H.spread, rot: [...H.fanRot], fan: [...H.fan], free: [...H.free], pole: H.freePole, freeOn: true, brow: 0, browUp: 0, hop: 0, sq: 0, hit: 0, sway: s(t * 1.7) * 0.02, step: 0, cards: null, wob: 0, u: 0 };
  const G = (n, x = 0, y = 0, z = 0) => J[n].rotation.set(x, y, z), glintAt = (u, a, len = 0.45) => (u > a && u < a + len ? s((u - a) / len * PI) : 0);
  const legs = (q) => { for (const k of ['L', 'R']) { const o = k === 'L' ? -1 : 1; J['leg' + k].rotation.set(-q * 0.8, 0, o * q * 0.16); J['shin' + k].rotation.x = q * 1.5; J['foot' + k].rotation.x = -q * 0.7; } };
  if (anim === 'idle') { // breathes, wafts the fan; now and then a peek at the cards, a glance back at you, and a glint
    const u = X.u = t % 6.4, pk = bump(2.5, 2.85, 3.7, 3.95, u), kn = bump(4.0, 4.15, 5.0, 5.4, u);
    J.head.rotation.y = mix(J.head.rotation.y * (1 - kn), -0.42, pk) + kn * 0.12; J.head.rotation.x += pk * 0.16 - kn * 0.04; J.head.rotation.z += kn * 0.1; X.fan[1] += pk * 0.12 + br * 0.015; X.fan[0] -= pk * 0.12; X.rot[2] += s(t * 2.2 - 0.6) * 0.05; X.spread += pk * 0.035 + s(t * 2.2 - 0.9) * 0.006; X.brow = kn * 0.35; X.browUp = kn; if (pk > 0.4 && X.ex !== 'shut') X.ex = 'peek'; X.glint = glintAt(u, 4.12);
  } else if (anim === 'talk') { X.freeOn = false; const b = s(t * 7.5) * (0.5 + 0.5 * s(t * 1.9)); X.ex = X.ex === 'shut' ? 'shut' : s(t * 11) + s(t * 7.3) * 0.7 > 0.1 ? 'talk' : 'sly'; X.fan[1] += b * 0.05; X.rot[2] += b * 0.06; X.brow = b * 0.12; X.browUp = 0.3 + b * 0.4; X.wob = b * 0.4; }
  else if (anim === 'walk') { const w = t * 8 * (W.pace || 1), a = s(w), c = Math.cos(w); X.freeOn = false; J.hips.rotation.z += c * (W.waddle ?? 0.05); J.spine.rotation.z -= c * (W.waddle ?? 0.05) * 0.6; X.fan[1] += Math.abs(c) * 0.05 - 0.06; X.spread *= 0.7; X.rot[2] += a * 0.05; X.wob = s(w - 0.9) * 0.6; X.hop = Math.abs(s(w - 0.5)) * 0.12; X.step = a; if (W.stride) for (const k of ['L', 'R']) for (const n of ['leg', 'shin', 'foot']) J[n + k].rotation.x *= W.stride; }
  else if (anim === 'shuffle') { // squares the deck, springs it from hand to hand and back over the top, then snaps the fan open
    const T = 3.6, u = X.u = t % T, g = bump(0, 0.35, 2.2, 2.4, u), a = bump(0.4, 0.62, 1.25, 1.5, u), b = bump(1.3, 1.55, 2.05, 2.25, u), op = u > 2.25 ? 1 + K.jelly(u - 2.25 - 0.05, 2.6, 6) * 0.55 * sstep(2.25, 2.33, u) : 0;
    X.spread = H.spread * (u < 2.25 ? 1 - sstep(0, 0.3, u) : sstep(2.25, 2.36, u) * op); X.fan = lerp3(lerp3(X.fan, [0.05, -0.15, 0.78], g), [0.42, 0.28, 0.72], Math.max(a, b * 0.4)); X.free = lerp3(lerp3(X.free, [0.02, -0.22, 0.74], g), [0.4, -0.3, 0.74], a); X.free = lerp3(X.free, [0.5, 0.2, 0.7], b); X.pole = lerp3(H.freePole, [0.8, -0.7, -0.2], g);
    if (u > 2.25) { const p = bump(2.25, 2.4, 3.2, T, u); X.fan = lerp3(X.fan, [0.45, 0.3, 0.8], p); X.browUp = p; X.brow = p * 0.3; X.glint = glintAt(u, 2.5); J.head.rotation.z = p * 0.1; }
    X.rot = lerp3(X.rot, [-0.35, 0.25, 0.1], g); J.head.rotation.set(0.1 * g, mix(0, a * 0.12 - b * 0.12, 1), J.head.rotation.z); J.spine.rotation.y = a * 0.12 - b * 0.12; if (g > 0.5 && u < 2.2) X.ex = 'peek'; if (u > 2.45 && u < 3.05) X.ex = 'happy';
    X.cards = (i, L, R) => { const f = clamp((u - 0.55 - i * 0.085) / 0.32, 0, 1), k = clamp((u - 1.45 - (NC - 1 - i) * 0.06) / 0.34, 0, 1); return f <= 0 ? L : k >= 1 ? L : k > 0 ? arc(R, L, sstep(0, 1, k), 0.34, 1) : f < 1 ? arc(L, R, f, 0.12, 0) : R; };
  } else if (anim === 'play') { // plucks a card, winds up, flicks it out in front, lets you read it, whisks it back
    const T = 3.2, u = X.u = t % T, rc = bump(0.05, 0.35, 0.45, 0.62, u), wd = bump(0.5, 0.78, 0.86, 0.98, u), th = bump(0.9, 1.0, 1.5, 2.0, u), bk = bump(2.05, 2.3, 2.75, T, u), snap = u > 1 ? K.jelly(u - 1, 2.4, 5) : 0, IC = 5;
    X.free = lerp3(lerp3(lerp3(lerp3(X.free, [-0.78, 0.22, 0.72], rc), [0.35, 0.92, -0.05], wd), [0.12, 0.05 - snap * 0.1, 0.96], th), [-0.5, 0.15, 0.78], bk); X.pole = lerp3(H.freePole, [0.8, -0.6, -0.2], Math.max(rc, th, bk)); if (wd > 0) X.pole = lerp3(X.pole, [1, -0.2, -0.3], wd);
    J.spine.rotation.set(D.lean + rc * 0.04 - wd * 0.14 + th * 0.16, -rc * 0.18 + wd * 0.28 - th * 0.22, 0); J.head.rotation.set(-D.lean + wd * 0.06 - th * 0.12, rc * -0.2 - wd * 0.1 + th * 0.2, th * 0.06); X.sq = wd * 0.25 + Math.max(0, snap) * th * 0.35; X.ex = X.ex === 'shut' && th < 0.1 ? 'shut' : rc > 0.4 || bk > 0.5 ? 'peek' : u > 1.25 && u < 2.0 ? 'happy' : 'sly'; X.browUp = Math.max(wd, th); X.brow = th * 0.3; X.glint = glintAt(u, 0.72, 0.35); X.wob = snap * 0.8;
    const y = D.shY + 0.1, spot = { p: V3(0.14, y + s(u * 5) * 0.012, 0.95), q: new THREE.Quaternion().setFromEuler(e1.set(-0.08, 0.1, s(u * 4) * 0.04)), k: 1.25 + (u > 1.2 ? K.jelly(u - 1.2, 3, 7) * 0.25 : 0) };
    X.cards = (i, L, R) => { if (i !== IC) return L; const pk = sstep(0.4, 0.55, u), fl = sstep(0.95, 1.2, u), re = sstep(2.0, 2.3, u), pb = sstep(2.55, 2.85, u); return pb > 0 ? arc(R, L, pb, 0.03, 0) : re > 0 ? arc(spot, R, re, 0.1, 0) : fl > 0 ? (fl < 1 ? arc(R, spot, fl, 0.04, 1) : spot) : pk > 0 ? arc(L, R, pk, 0.02, 0) : L; };
    X.rot[2] += rc * 0.06;
  } else if (anim === 'win') { // turns the fan round to show the winning hand and has a good laugh about it
    const T = 3.2, u = X.u = t % T, sh = bump(0.15, 0.5, 2.6, 3.0, u), an = bump(0, 0.12, 0.15, 0.3, u), lf = bump(0.45, 0.6, 2.3, 2.7, u), ha = Math.abs(s(t * 9.8)), W2 = W.win || {};
    X.fan = lerp3(X.fan, W2.fan || [0.4, 0.42, 0.8], sh); X.rot = lerp3(X.rot, [0, PI + 0.05, 0.18], sstep(0.2, 0.5, u) * (1 - sstep(2.6, 3.0, u))); X.rot[2] += lf * s(t * 9.8) * 0.07; X.spread = H.spread * (1 + sh * 0.25 + (u > 0.5 ? K.jelly(u - 0.5, 2.5, 5) * 0.3 : 0) - an * 0.6); X.free = lerp3(X.free, W2.free || [0.1, 0.05, 0.62], sh); X.pole = lerp3(H.freePole, W2.pole || [1, -0.4, -0.2], sh);
    J.spine.rotation.x = D.lean - lf * (W2.back ?? 0.1) + lf * ha * 0.045 + an * 0.1; J.spine.rotation.z = lf * s(t * 4.9) * 0.05; J.head.rotation.set(-lf * 0.12 + lf * ha * 0.07, 0.1 * lf, lf * s(t * 4.9) * 0.08); X.hop = lf * ha * 0.35; J.hips.position.y += lf * ha * 0.02; X.sq = an * 0.4 + lf * (1 - ha) * 0.12; X.ex = lf > 0.3 ? 'laugh' : sh > 0.5 ? 'happy' : 'sly'; X.browUp = lf; X.glint = glintAt(u, 2.62); X.wob = lf * s(t * 9.8 - 0.8) * 0.5; W2.more?.(J, u, lf, t, X);
  } else if (anim === 'lose') { // the cards leap out of the hand; a stare, a sigh, then a warm nod, and the cards come home
    const T = 4.6, u = X.u = t % T, sk = bump(0.0, 0.1, 0.75, 1.1, u), jl = u > 0.08 ? K.jelly(u - 0.08, 2.4, 4) : 0, sg = bump(1.0, 1.6, 2.5, 2.9, u), nod = bump(2.7, 3.0, 4.2, T, u), nd = nod * s((u - 2.8) * 7) * sstep(2.8, 3, u) * (1 - sstep(3.7, 4, u));
    X.fan = lerp3(lerp3(lerp3(X.fan, [0.75, 0.42, 0.5], sk), [0.22, -0.72, 0.35], sg), H.fan, nod); X.free = lerp3(lerp3(X.free, [0.75, 0.45, 0.5], sk), [0.24, -0.78, 0.25], sg); X.free = lerp3(X.free, [-0.2, 0.0, 0.62], nod); X.pole = lerp3(H.freePole, [0.9, -0.5, -0.3], Math.max(sk, sg, nod));
    J.spine.rotation.x = D.lean - sk * 0.16 + sg * 0.16 + nod * 0.05 + nd * 0.03; J.head.rotation.set(-D.lean - sk * 0.05 + sg * 0.34 + nd * 0.13, 0, nod * 0.1); X.hop = Math.max(0, jl) * sk; X.sq = sg * 0.22 + Math.max(0, -jl) * 0.2; X.ex = u < 0.03 ? 'sly' : u < 1.15 ? 'wide' : u < 2.75 ? (s(u * 3) > 0.9 ? 'shut' : 'sad') : u < 4.3 ? 'happy' : 'sly'; X.brow = -sg * 0.4; X.browUp = sk * 1.4 + nod * 0.5; X.wob = jl; X.slip = bump(0.2, 0.7, 2.6, 2.9, u); X.sag = sg;
    X.cards = (i, L) => { const a = (i / (NC - 1) - 0.5) * 2.5, f = clamp((u - 0.06) / (0.95 + (i % 3) * 0.22), 0, 1), r = 0.62 + (i % 3) * 0.14, home = sstep(3.15 + i * 0.06, 3.6 + i * 0.06, u); if (f <= 0) return L; const gr = { p: V3(s(a) * r - 0.05, 0.012 + (i % 2) * 0.004, Math.cos(a) * r + 0.12), q: new THREE.Quaternion().setFromEuler(e1.set(-PI / 2, 0, a * 1.3 + i)), k: 1 }; if (home >= 1) return L; if (home > 0) return arc(gr, L, home, 0.25, 1); const o = arc(L, gr, f, 0, 0); o.p.y = mix(L.p.y, gr.p.y, f * f) + 4 * f * (1 - f) * (0.5 + (i % 2) * 0.14); o.q.multiply(q1.setFromEuler(e1.set(s(f * 9 + i) * 1.4 * (1 - f), f < 1 ? f * TAU : 0, 0))); return o; };
  } else if (anim === 'bounced') { const u = X.u = t % 1.6, q = K.jelly(u, 3.2, 3.6); X.hit = q; X.freeOn = false; X.ex = u < 0.5 ? 'wide' : u < 0.62 ? 'shut' : u < 1.35 ? 'happy' : 'sly'; X.fan = lerp3(X.fan, [0.85, 0.4, 0.4], Math.max(0, q)); X.spread = H.spread * (1 + q * 0.5); X.hop = u < 0.75 ? 4 * (u / 0.75) * (1 - u / 0.75) : 0; X.wob = q; X.browUp = Math.max(0, 1 - u * 1.4);
    X.cards = (i, L) => { const v = clamp((u - i * 0.02) / (0.62 + (i % 3) * 0.1), 0, 1); if (v <= 0 || v >= 1) return L; const h = 4 * v * (1 - v); L.p.y += h * (0.16 + (i % 3) * 0.07); L.p.x += h * (i - 3) * -0.03; L.p.z += h * 0.05; L.q.multiply(q1.setFromEuler(e1.set(0, h * (i % 2 ? 1 : -1) * 0.7, 0))); return L; }; }
  if (X.sq) { legs(X.sq); }
  if (W.head) J.head.scale.multiplyScalar(W.head);
  W.pose?.(M, J, X, t, anim, G);
  if (M.root.position.y < 0.001) J.hips.position.y -= ground(M);
  spineM(J); hand(M, 'L', X.fan, H.fanPole || [0.8, -0.8, -0.3]); if (X.freeOn) hand(M, 'R', X.free, X.pole);
  // ---- cards: every card is placed from the two palms, so they always sit in the hands
  const pL = palm(M, 'L', V3()), pR = palm(M, 'R', V3()); mR.copy(mS); mR.decompose(vA, qF, vB);
  const slot = (p, rot, i, sp, flipY) => { const a = (i - (NC - 1) / 2) * sp, q = qF.clone().multiply(q1.setFromEuler(e1.set(rot[0], rot[1], rot[2]))).multiply(q2.setFromEuler(e1.set(0, 0, a))), o = V3(0, CH * 0.5 + 0.005, -(i - 3) * 0.0125).applyQuaternion(q).add(p); return { p: o, q: q.multiply(q2.setFromEuler(e1.set(0, PI, 0))), k: 1 }; };
  for (let i = 0; i < NC; i++) { const L = slot(pL, X.rot, i, X.spread), o = X.cards ? X.cards(i, L, slot(pR, [-0.3, -0.2, -0.15], i, 0.015)) : L, c = J['card' + i]; c.position.copy(o.p); c.quaternion.copy(o.q); c.scale.setScalar(o.k ?? 1); }
  if (M.face.material.map !== M.faces[XI[X.ex]]) M.face.material.map = M.faces[XI[X.ex]];
  M.glint.visible = X.glint > 0.02; M.glint.scale.setScalar(Math.max(0.01, X.glint)); M.glint.rotation.z = X.glint * 0.8 + t * 0.6;
  J.crown.rotation.y = t * 1.5; J.crown.position.y += s(t * 2.2) * 0.02;
  return J;
}
// between two card places, on an arc, with whole turns on the way
function arc(a, b, t, h, turns) { const o = { p: a.p.clone().lerp(b.p, t), q: a.q.clone().slerp(b.q, t), k: mix(a.k ?? 1, b.k ?? 1, t) }; o.p.y += 4 * t * (1 - t) * h; o.p.z += 4 * t * (1 - t) * h * 0.25; if (turns) o.q.multiply(q1.setFromEuler(e1.set(0, 0, t * TAU * turns))); return o; }

WHO.nan.top = 1.9; WHO.nan.waddle = 0.075; WHO.nan.pace = 1.05;
WHO.nan.pose = (M, J, X, t, anim) => {
  J.bun.rotation.set(-X.hop * 0.1 + X.sag * 0.1 || 0, 0, -X.wob * 0.07 + Math.sin(t * 2.2 - 0.8) * 0.012); const q = X.hit; J.bun.scale.set(1 + q * 0.2, 1 - q * 0.42, 1 + q * 0.2); J.head.scale.y = 1 - Math.max(0, q) * 0.1;
  J.thimble.position.y += X.hop * (anim === 'bounced' ? 0.26 : 0.09); J.thimble.rotation.z = X.wob * 0.2; J.flower.rotation.z = X.wob * 0.25; J.flower.scale.setScalar(1 + X.hit * 0.15);
  J.specs.position.y += X.hop * (anim === 'bounced' ? 0.05 : 0.035) - (X.slip || 0) * 0.045 - X.browUp * 0.006; J.specs.position.z += (X.slip || 0) * 0.02; J.specs.rotation.x = -(X.slip || 0) * 0.08; J.book.rotation.set(X.hop * 0.12, 0, X.wob * 0.1);
  J.browL.rotation.z = -X.brow * 0.4; J.browR.rotation.z = X.brow; J.browL.position.y += X.browUp * 0.008; J.browR.position.y += X.browUp * 0.03;
};

const SHAPES = {
  nan: [{ type: 'cylinder', size: [0.43, 0.92], note: 'cardigan and slippers' }, { type: 'sphere', size: [0.36], pos: [0, 1.17, 0], note: 'head' }, { type: 'cylinder', size: [0.27, 0.42], pos: [0, 1.43, -0.11], bouncy: true, note: 'the bun: a springy cushion' }],
  fandango: [{ type: 'cylinder', size: [0.33, 1.3], pos: [0, 0, -0.06], note: 'legs, coat and cape' }, { type: 'capsule', size: [0.28, 0.56], pos: [0, 1.28, 0], note: 'head' }, { type: 'cylinder', size: [0.38, 0.1], pos: [0, 1.74, 0], bouncy: true, note: 'hat brim' }, { type: 'cylinder', size: [0.28, 0.56], pos: [0.03, 1.82, 0], bouncy: true, note: 'top hat: folds flat, then pops back' }],
  crease: [{ type: 'cylinder', size: [0.42, 0.45], pos: [0, 0.26, 0], note: 'pleated skirt' }, { type: 'cylinder', size: [0.28, 1.14], note: 'body and feet' }, { type: 'sphere', size: [0.32], pos: [0, 1.4, 0], note: 'head' }, { type: 'box', size: [0.84, 0.32, 0.34], pos: [0, 1.66, 0], bouncy: true, note: 'the paper crane' }],
  topshelf: [{ type: 'cylinder', size: [0.48, 0.42], note: 'foot of the gown' }, { type: 'cylinder', size: [0.33, 1.18], note: 'gown and bodice' }, { type: 'sphere', size: [0.3], pos: [0, 1.46, 0], note: 'head' }, { type: 'box', size: [1.1, 0.62, 0.12], pos: [0, 1.06, -0.32], note: 'collar of cards' }, { type: 'cylinder', size: [0.28, 0.74], pos: [0, 1.62, -0.05], bouncy: true, note: 'tower of hair and crown' }],
};
const look = (who, label) => ({ label, opts: { who }, old: 'card_duelist' });
export default {
  id: 'card_duelist', label: 'Card Duelist', family: 'Townsfolk',
  blurb: 'Nan Thimble is now a small, round, sly grandmother with gold spectacles, a bun like a ball of wool with a thimble on top, and a card sticking out of her sleeve. She keeps her grey hair, yellow flower, purple top, green trousers, yellow book and fan of cards. Three other rivals, Fandango, Crease and Lady Topshelf, now have bodies, faces and shapes of their own.',
  build, animate: pose, anims: ['idle', 'talk', 'shuffle', 'play', 'win', 'lose', 'walk', 'bounced'],
  hitbox: (o = {}) => SHAPES[o.who] || SHAPES.nan,
  variants: [look('nan', 'Nan Thimble'), look('fandango', 'The Great Fandango'), look('crease', 'Crease'), look('topshelf', 'Lady Topshelf')],
  views: [{ label: 'Ready to duel' }, { label: 'After you beat them', build: (o) => build({ ...o, beaten: true }) }],
  bounce: 'Nan: her bun squashes like a cushion, the thimble pops into the air and lands back on it, her glasses jump and the cards hop out of her hand. Fandango: his top hat folds flat, then pops up again. Crease: folds up like a concertina and springs back. Lady Topshelf: her hair wobbles and her crown jumps.',
  notes: 'opts.who picks the rival: nan (default), fandango, crease or topshelf; opts.beaten shows the small floating crown the old game puts over a rival you have beaten (also userData.refs.crown, switch .visible). userData.npcHeight is the height for the speech bubble. "win" and "lose" are the rival\'s own result, not the player\'s. Loops: idle 6.4 s, shuffle 3.6, play 3.2, win 3.2, lose 4.6, bounced 1.6; start each from t = 0. In "play" the card hangs in front of them from 1.2 s to 2.0 s: that is the moment for the sound and flash. In "lose" the cards lie on the ground from about 1.6 s to 3.2 s. The cards are joints card0 to card6 and follow the two hands by themselves. The fan is solid only to look at. The other sixteen rivals still need models.',
};

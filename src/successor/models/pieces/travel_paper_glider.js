// Paper Glider: a page from a squared exercise book, homework and all, folded into a plane big enough to ride.
// The whole plane is one sheet: every vertex is stored in "paper coordinates" (which side, how far out from the fold, how far
// along, how far off the sheet) and `flex(state)` folds and bends the sheet from there. Tape, star, string and clip ride along.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, mix, clamp, sstep, THREE } = K;

const C = { paper: '#fffaf0', grid: '#a5d3f4', margin: '#ff8f8f', edge: '#efdcb8', blue: '#3d9bf5', blueDark: '#1d6fd6', red: '#ea3b47', yellow: '#ffcf33', orange: '#ff8a2e', ink: '#2b3a8c', tape: '#ffcb42', white: '#ffffff' };

// ---------- the sheet, metres. s = distance out from the wing fold, z = along the plane (nose is +Z)
const TH = 0.032, H2 = TH / 2, SF = 1.2, SE = 1.7, ZN = 1.68, ZT = -1.45, TEAR = 0.66, FA = 1.22, SEAT_Z = -0.3;
const lead = (s) => ZN - 3.0 * Math.pow(Math.max(0, s) / SE, 1.1);
const trail = (s, sd = 1) => (s <= SF ? ZT + 0.17 * Math.pow(s / SF, 1.4) : mix(ZT + 0.17, -1.45, (s - SF) / (SE - SF))) + (sd < 0 ? 0.24 * Math.max(0, 1 - Math.abs(s - TEAR) / 0.045) : 0);
const QS = 0.92, FC = -0.62, flapEdge = (s) => mix(FC, lead(QS), Math.pow(s / QS, 0.94)); // free edge of the first fold
const wTrail = (s, z) => { const b = trail(Math.min(s, SF)); return clamp((b + 0.5 - z) / 0.5, 0, 1) ** 2 * sstep(0.02, 0.4, s); };
const wLead = (s, z) => (s > 0.02 ? clamp((z - lead(s) + 0.22) / 0.22, 0, 1) ** 2 * sstep(0, 0.25, s) : 0);
const wFlut = (s, z) => Math.min(1.25, s / SF) * (0.25 + 0.75 * clamp((trail(Math.min(s, SF)) + 1.1 - z) / 1.1, 0, 1));

// ---------- drawings
const hand = (g, pts, color, w, seed = 1, n = 3, a = 0.62) => { // a crayon line: a few wobbly passes
  const r = K.rng(seed); g.lineCap = g.lineJoin = 'round'; for (let k = 0; k < n; k++) { g.globalAlpha = k ? a * 0.7 : 0.95; g.strokeStyle = color; g.lineWidth = w * (k ? 0.55 : 1); g.beginPath(); pts.forEach((p, i) => { const x = p[0] + (r() - 0.5) * w * (k ? 1 : 0.35), y = p[1] + (r() - 0.5) * w * (k ? 1 : 0.35); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } g.globalAlpha = 1;
};
const arc = (x, y, r, a0 = 0, a1 = TAU, n = 18, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });
const scribble = (g, path, box, color, w, gap, ang, seed) => { // crayon colouring-in, clipped to a shape
  g.save(); path(); g.clip(); const r = K.rng(seed), [x, y, R] = box, c = Math.cos(ang), s = Math.sin(ang); g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = w;
  for (let d = -R; d < R; d += gap) { const e = d + (r() - 0.5) * gap; g.globalAlpha = 0.75 + r() * 0.25; g.beginPath(); g.moveTo(x - s * e - c * R, y + c * e - s * R); g.quadraticCurveTo(x - s * d + (r() - 0.5) * gap * 2, y + c * d, x - s * (e + gap * 0.5) + c * R, y + c * (e + gap * 0.5) + s * R); g.stroke(); } g.globalAlpha = 1; g.restore();
};
const PW = 3.5, PZ0 = -1.7, uvTop = (sd, s, z) => [0.5 - sd * s / PW, (z - PZ0) / PW];
const outline = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
const grid = (g, R, step, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let a = -R; a <= R; a += step) { g.moveTo(a, -R); g.lineTo(a, R); g.moveTo(-R, a); g.lineTo(R, a); } g.stroke(); };
const finPts = (sd) => [[-sd * SF, lead(SF) + 0.02], [-sd * (SE + 0.05), lead(SE) + 0.05], [-sd * (SE + 0.05), -1.6], [-sd * SF, -1.6]];
const flapPts = (sd) => [...Array.from({ length: 9 }, (_, i) => [-sd * QS * i / 8, lead(QS * i / 8) + 0.05]), ...Array.from({ length: 9 }, (_, i) => [-sd * QS * (1 - i / 8), flapEdge(QS * (1 - i / 8))])];
function paintFins(g) { for (const sd of [-1, 1]) { const p = finPts(sd); outline(g, p); g.fillStyle = C.blue; g.fill(); scribble(g, () => outline(g, p), [-sd * 1.45, -0.95, 0.9], C.blueDark, 0.026, 0.085, sd * 0.85, 5 + sd); scribble(g, () => outline(g, p), [-sd * 1.45, -0.95, 0.9], '#8fd0ff', 0.016, 0.15, sd * 0.7, 9 + sd); } }
let tex = null;
function pictures() {
  if (tex) return tex;
  const S = 512, setup = (g, z) => { g.translate(z / 2, z * (1 + PZ0 / PW)); g.scale(z / PW, -z / PW); };
  const top = K.paint(S, S, (g) => {
    g.fillStyle = C.paper; g.fillRect(0, 0, S, S); g.save(); setup(g, S);
    grid(g, 3, 0.17, C.grid, 0.0125);
    hand(g, [[1.02, -1.7], [1.02, 1.7]], C.margin, 0.02, 2, 1);
    // soft painted shade where the page folds
    const soft = (x, w, a) => { const q = g.createLinearGradient(x - w, 0, x + w, 0); q.addColorStop(0, 'rgba(120,130,190,0)'); q.addColorStop(0.5, `rgba(120,130,190,${a})`); q.addColorStop(1, 'rgba(120,130,190,0)'); g.fillStyle = q; g.fillRect(x - w, -2, w * 2, 4); };
    for (const sd of [-1, 1]) soft(sd * SF, 0.14, 0.3);
    // LEFT of the picture (+X wing): the drawing. a sun, a cloud
    const sun = [-0.62, -0.78];
    outline(g, arc(...sun, 0.2)); g.fillStyle = C.yellow; g.fill(); scribble(g, () => outline(g, arc(...sun, 0.2)), [...sun, 0.3], '#ffb01f', 0.022, 0.06, 0.6, 3); hand(g, arc(...sun, 0.2), C.orange, 0.032, 4);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; hand(g, [[sun[0] + Math.cos(a) * 0.27, sun[1] + Math.sin(a) * 0.27], [sun[0] + Math.cos(a) * 0.385, sun[1] + Math.sin(a) * 0.385]], C.orange, 0.036, 10 + i, 2); }
    for (const s of [-1, 1]) K.oval(g, sun[0] + s * 0.065, sun[1] + 0.035, 0.022, 0.034, C.ink); hand(g, arc(sun[0], sun[1] - 0.02, 0.075, Math.PI * 1.15, Math.PI * 1.85, 8), C.ink, 0.024, 7, 1);
    // RIGHT of the picture (-X wing): the homework, with the teacher's tick
    const num = (t, x, y, h, c, seed) => { const D = { 2: [[0, 0.8], [0.15, 1], [0.45, 1], [0.55, 0.75], [0.4, 0.45], [0, 0], [0.6, 0]], 3: [[0, 0.95], [0.3, 1], [0.5, 0.78], [0.22, 0.55], [0.52, 0.35], [0.45, 0.05], [0, 0.02]], 5: [[0.55, 1], [0.08, 1], [0.05, 0.6], [0.4, 0.62], [0.55, 0.3], [0.35, 0], [0, 0.06]], '+': [[0, 0.5], [0.5, 0.5], null, [0.25, 0.75], [0.25, 0.25]], '=': [[0, 0.65], [0.5, 0.65], null, [0, 0.35], [0.5, 0.35]] }[t]; let run = []; const out = (l) => hand(g, l.map((p) => [x + p[0] * h * 0.85, y + p[1] * h]), c, 0.036, seed, 2); for (const p of D) { if (p) run.push(p); else { out(run); run = []; } } out(run); };
    [...'2+3=5'].forEach((c, i) => num(c, 0.17 + i * 0.165, -0.84 + Math.sin(i * 2) * 0.014, 0.2, C.ink, 20 + i));
    // creases left over from an earlier try at folding it
    for (const l of [[[-1.12, -0.42], [-0.98, -1.28]], [[1.14, -0.62], [0.86, -1.3]], [[-0.2, -1.4], [-0.45, -0.38]]]) { g.lineCap = 'round'; g.strokeStyle = 'rgba(110,120,190,0.3)'; g.lineWidth = 0.022; g.beginPath(); g.moveTo(...l[0]); g.lineTo(...l[1]); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(l[0][0] + 0.018, l[0][1]); g.lineTo(l[1][0] + 0.018, l[1][1]); g.stroke(); }
    // the tear
    hand(g, [[TEAR, -1.16], [TEAR + 0.022, -1.1], [TEAR - 0.02, -1.04], [TEAR + 0.01, -0.98]], '#8a7a78', 0.018, 3, 1);
    // the first fold: a second layer whose squares run the other way, because the page is turned over
    for (const sd of [-1, 1]) {
      const p = flapPts(sd); g.save(); g.shadowColor = 'rgba(70,80,150,0.55)'; g.shadowBlur = 11; g.shadowOffsetY = 5; outline(g, p); g.fillStyle = '#fffdf6'; g.fill(); g.restore();
      g.save(); outline(g, p); g.clip(); g.rotate(sd * 0.56); grid(g, 3, 0.17, C.grid, 0.0125); hand(g, [[sd * 0.36, -2], [sd * 0.36, 2]], C.margin, 0.02, 2, 1); g.restore();
      hand(g, p.slice(9), '#ffffff', 0.016, 1, 1);
      // the face: two big crayon eyes, drawn the way a child would
      g.save(); g.translate(-sd * 0.25, 0.86); g.rotate(sd * 0.2); K.oval(g, 0, 0, 0.125, 0.185, '#ffffff'); hand(g, arc(0, 0, 0.125, 0, TAU, 20, 0.185), C.ink, 0.03, 30 + sd, 3); K.oval(g, sd * 0.02, 0.045, 0.072, 0.105, C.ink); K.oval(g, sd * 0.02 - 0.024, 0.085, 0.027, 0.034, '#ffffff'); g.restore();
      const ch = [-sd * 0.43, 0.6]; scribble(g, () => outline(g, arc(...ch, 0.085, 0, TAU, 16, 0.07)), [...ch, 0.1], '#ff8f9c', 0.022, 0.028, 0.5, 12);
    }
    paintFins(g);
    g.restore(); g.fillStyle = C.edge; g.fillRect(0, 0, 24, 24);
  });
  // underneath: the same page with the sun behind it. The drawing shows through faintly, the doubled part is darker
  const under = K.paint(256, 256, (g, w) => {
    g.drawImage(top.image, 0, 0, w, w); g.fillStyle = 'rgba(255,240,206,0.7)'; g.fillRect(0, 0, w, w); g.save(); setup(g, w); grid(g, 3, 0.17, 'rgba(150,196,232,0.75)', 0.016);
    for (const sd of [-1, 1]) { outline(g, flapPts(sd)); g.fillStyle = 'rgba(236,178,110,0.34)'; g.fill(); } paintFins(g); g.restore(); g.fillStyle = C.edge; g.fillRect(0, 0, 12, 12);
  });
  // the two sides of the body: u = tail to nose, v = keel to fold
  const body = K.paint(512, 96, (g, w, h) => {
    g.fillStyle = '#fff6e0'; g.fillRect(0, 0, w, h); g.save(); g.translate(0, h); g.scale(w / 3.13, -h / 0.55); g.strokeStyle = C.grid; g.lineWidth = 0.013; g.beginPath(); for (let x = 0; x < 3.2; x += 0.17) { g.moveTo(x, 0); g.lineTo(x, 0.6); } for (let y = 0.1; y < 0.6; y += 0.17) { g.moveTo(0, y); g.lineTo(3.2, y); } g.stroke();
    const wv = []; for (let i = 0; i <= 42; i++) wv.push([-0.05 + i * 0.045, 0.27 + Math.sin(i * 0.62) * 0.055]); hand(g, wv, C.blue, 0.06, 6, 3);
    hand(g, [[2.1, 0.25], [2.18, 0.14], [2.32, 0.085], [2.5, 0.08], [2.68, 0.11]], C.ink, 0.034, 8, 3); hand(g, [[2.03, 0.22], [2.09, 0.27], [2.17, 0.285]], C.ink, 0.03, 9, 2);
    g.restore(); const q = g.createLinearGradient(0, 0, 0, h * 0.35); q.addColorStop(0, 'rgba(150,120,140,0.4)'); q.addColorStop(1, 'rgba(150,120,140,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h * 0.35); g.fillStyle = C.edge; g.fillRect(0, 0, 10, 7);
  });
  return (tex = { top, under, body });
}

// ---------- the sheet's shape for a given state
const REST = { t: 0, open: 0.2, dihL: 0.1, dihR: 0.1, bendL: 0.06, bendR: 0.06, curlL: 0.08, curlR: 0.08, bow: 0, flut: 0.008, hz: 1.2, fin: 0, sink: 0 };
const _f = [0, 0, 0];
function fold(z, q) { // the line where body becomes wing, and how far the body stands open
  const v = clamp((ZN - z) / 3.13, 0, 1), L = mix(0.27, 0.54, v), a = q.open * mix(0.35, 1, v); _f[0] = TH * 0.55 + L * Math.sin(a); _f[1] = L * Math.cos(a); _f[2] = Math.PI / 2 - a; return _f;
}
const long = (z, q) => { const k = (z + 0.15) / 1.6; return q.bow * k * k; };
// kind 0 wing and fin, 1 body (s = 0 keel .. 1 fold), 2 bridge over the slot (s = signed metres across). mi 1/2: vertex sits on a fold
function embed(kind, sd, s, z, h, mi, wt, wl, wf, q, o, i) {
  if (kind === 2) { const f = fold(z, q)[0], a = Math.abs(s), sg = Math.sign(s) || 1; if (a <= f) { o[i] = s; o[i + 1] = _f[1] + h + H2 + long(z, q) - q.sink; o[i + 2] = z; return; } sd = sg; s = a - f; wt = wTrail(s, z); wl = 0; wf = wFlut(s, z); }
  fold(z, q); const xf = _f[0], yf = _f[1], ph = _f[2], y0 = long(z, q); let x, y, th, m = 1;
  const R = sd > 0, d = R ? q.dihR : q.dihL, b = (R ? q.bendR : q.bendL) || 1e-4;
  if (kind === 1) { x = mix(TH * 0.55, xf, s); y = yf * s; th = ph; if (mi === 1) { m = 1 / Math.cos((ph - d) / 2); th = (ph + d) / 2; } }
  else {
    const a = Math.min(s, SF); x = xf + (Math.sin(d + b * a) - Math.sin(d)) / b; y = yf + (Math.cos(d) - Math.cos(d + b * a)) / b; th = d + b * a;
    h += (R ? q.curlR : q.curlL) * wt - 0.028 * wl + q.flut * wf * Math.sin(z * 4.2 + s * 2.4 + q.t * TAU * q.hz + (R ? 0 : 1.9));
    if (mi === 1) { m = 1 / Math.cos((ph - d) / 2); th = (ph + d) / 2; } else if (mi === 2) { m = 1 / Math.cos(FA / 2); th += (FA + q.fin) / 2; }
    else if (s > SF) { const e = s - SF, c = -0.35, f = th + FA + q.fin; x += (Math.sin(f + c * e) - Math.sin(f)) / c; y += (Math.cos(f) - Math.cos(f + c * e)) / c; th = f + c * e; }
  }
  o[i] = (x - Math.sin(th) * h * m) * sd; o[i + 1] = y + Math.cos(th) * h * m + y0 - (q.sink || 0); o[i + 2] = z;
}

class Paper { // geometry stored in paper coordinates
  constructor() { this.d = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; }
  v(kind, sd, s, z, h, mi, uv, c = 1) { this.d.push(kind, sd, s, z, h, mi, kind ? 0 : wTrail(s, z), kind ? 0 : wLead(s, z), kind ? 0 : wFlut(s, z)); this.uv.push(...uv); typeof c === 'number' ? this.col.push(c, c, c) : this.col.push(...c); return this.n++; }
  tri(a, b, c, f) { f ? this.idx.push(a, c, b) : this.idx.push(a, b, c); }
  grid(nu, nv, fn, flip) { const b = this.n; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(...fn(i, j)); const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * W + i; this.tri(a, a + 1, a + W + 1, flip); this.tri(a, a + W + 1, a + W, flip); } }
  geo() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); this.d = new Float32Array(this.d); g.setAttribute('position', F(new Float32Array(this.n * 3), 3)); g.setAttribute('normal', F(new Float32Array(this.n * 3), 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.col, 3)); g.setIndex(this.idx); this.g = g; return g; }
  flex(q) { const D = this.d, p = this.g.attributes.position.array; for (let i = 0, k = 0; i < this.n; i++, k += 9) embed(D[k], D[k + 1], D[k + 2], D[k + 3], D[k + 4], D[k + 5], D[k + 6], D[k + 7], D[k + 8], q, p, i * 3); this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals(); this.g.boundingBox = this.g.boundingSphere = null; }
}
const EDGE_UV = [0.008, 0.97]; // a plain corner of the body picture

function buildPaper(F) {
  const top = (F.top = new Paper()), un = (F.under = new Paper()), bo = (F.body = new Paper());
  const warm = (k) => [k, k * 0.965, k * 0.93];
  for (const sd of [-1, 1]) {
    const fl = sd < 0;
    // one panel: its upper face, its lower face, and the cut edge all the way round (mask says which sides are cut)
    const panel = (A, B, kind, cols, nv, zt, zb, mitre, h, cut, uvA, uvB, cA, cB) => {
      const nu = cols.length - 1, at = (i, j, hh) => { const s = cols[i], z = mix(zt(s), zb(s), j / nv); return [kind, sd, s, z, hh(s, z, j / nv, i / nu), mitre(i, nu)]; };
      A.grid(nu, nv, (i, j) => { const q = at(i, j, (...a) => h(...a) + H2); return [...q, uvA(q[2], q[3], j / nv), cA(q[2], q[3], j / nv)]; }, fl);
      if (B) B.grid(nu, nv, (i, j) => { const q = at(i, j, (...a) => h(...a) - H2); return [...q, uvB(q[2], q[3], j / nv), cB(q[2], q[3], j / nv)]; }, !fl);
      const run = (list, f) => { let p = null; for (const [i, j] of list) { const a = bo.v(...at(i, j, (...q) => h(...q) + H2), EDGE_UV), b = bo.v(...at(i, j, (...q) => h(...q) - H2), EDGE_UV, 0.93); if (p) { bo.tri(p[0], a, b, f); bo.tri(p[0], b, p[1], f); } p = [a, b]; } };
      const I = cols.map((_, i) => i), Jn = Array.from({ length: nv + 1 }, (_, j) => j);
      if (cut.lead) run(I.map((i) => [i, 0]), !fl); if (cut.trail) run(I.map((i) => [i, nv]), fl); if (cut.outer) run(Jn.map((j) => [nu, j]), !fl); if (cut.inner) run(Jn.map((j) => [0, j]), fl);
    };
    const uvP = (s, z) => uvTop(sd, s, z), one = () => 1, none = () => 0;
    const wingCols = [0, 0.13, 0.28, 0.43, 0.56, 0.615, 0.66, 0.705, 0.8, 0.95, 1.08, SF];
    panel(top, un, 0, wingCols, 16, lead, (s) => trail(s, sd), (i, n) => (i === 0 ? 1 : i === n ? 2 : 0), () => 0, { lead: 1, trail: 1 }, uvP, uvP, one, (s) => mix(0.86, 1, sstep(0, 0.35, s)));
    panel(top, un, 0, [SF, 1.33, 1.46, 1.58, SE], 8, lead, (s) => trail(s, sd), (i) => (i === 0 ? 2 : 0), () => 0, { lead: 1, trail: 1, outer: 1 }, uvP, uvP, one, one);
    // the folded-over layer on top, its free corner lifting
    panel(top, null, 0, [0.03, 0.16, 0.3, 0.45, 0.6, 0.76, QS], 12, lead, flapEdge, () => 0, (s, z, v, u) => TH + (0.05 + 0.03 * (1 - u)) * Math.pow(v, 5) * (1 - 0.75 * u), { lead: 1, trail: 1, inner: 1 }, uvP, null, one);
    // body side: upper face looks into the slot, lower face is the outside
    const vs = [0, 0.25, 0.5, 0.75, 1], fr = (v) => mix(1.4, ZN, v), bk = (v) => mix(-1.22, ZT, v), uvB = (s, z) => [(z - ZT) / 3.13, s * mix(0.27, 0.54, (ZN - z) / 3.13) / 0.55];
    panel(bo, bo, 1, vs, 14, fr, bk, (i, n) => (i === n ? 1 : 0), none, { lead: 1, trail: 1, inner: 1 }, () => [0.02, 0.3], uvB, (s) => warm(mix(0.5, 0.88, s)), (s) => 1);
  }
}

// tape, star: thin pieces stuck on the sheet
function strip(P, { sd = 1, s, z, ang = 0, len, w, h = H2 + 0.007, kind = 0, n = 6, c, zig = true, hAt = null }) {
  const col = new THREE.Color(c), C3 = [col.r, col.g, col.b], ca = Math.cos(ang), sa = Math.sin(ang), M = 4, dn = C3.map((x) => x * 0.78);
  const at = (i, j) => { let a = (i / n - 0.5) * len; const b = (j / M - 0.5) * w; if (zig && (i === 0 || i === n)) a += (i ? -1 : 1) * (j % 2 ? 0.028 : 0); return [s + a * ca - b * sa, z + a * sa + b * ca]; };
  P.grid(n, M, (i, j) => { const [x, y] = at(i, M - j); return [kind, sd, x, y, h + (hAt ? hAt(x, y) : 0), 0, [i / n, j / M], j === 0 || j === M ? dn : C3]; }, kind === 0 && sd < 0);
}
function star(P, sd, s, z, r, rot) {
  const Y1 = [0.62, 0.03, 0.05], Y2 = [0.95, 0.09, 0.1], ring = (k, h, c) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU + rot, q = (i % 2 ? r * 0.5 : r) * k; return P.v(0, sd, s + Math.cos(a) * q, z + Math.sin(a) * q, h, 0, [0, 0], c); });
  const o = ring(1, H2 + 0.002, Y1), a = ring(0.93, H2 + 0.03, Y1), m = P.v(0, sd, s, z, H2 + 0.062, 0, [0, 0], Y2), f = sd > 0; for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; const A = P.d.slice(a[i] * 9, a[i] * 9 + 9), B = P.d.slice(a[j] * 9, a[j] * 9 + 9), Mm = P.d.slice(m * 9, m * 9 + 9), add = (d, c) => P.v(d[0], d[1], d[2], d[3], d[4], 0, [0, 0], c); const c = i % 2 ? Y2 : [0.78, 0.045, 0.065]; P.tri(add(A, c), add(B, c), add(Mm, c), f); P.tri(o[i], o[j], a[j], f); P.tri(o[i], a[j], a[i], f); }
}
// paper clip: one bent wire, big loop on one side of the nose, small loop on the other
function clipGeo() {
  const r = 0.021, X = 0.08, loop = (z0, z1, y0, y1, x) => ({ z0, z1, y0, y1, x }), a = loop(1.3, 1.9, 0.045, 0.235, X), pts = [];
  const semi = (z, y0, y1, x0, x1, dir) => { const m = (y0 + y1) / 2, R = Math.abs(y1 - y0) / 2, up = y1 > y0 ? 1 : -1; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI; pts.push(V3(mix(x0, x1, i / 6), m - Math.cos(t) * R * up, z + dir * Math.sin(t) * R)); } };
  pts.push(V3(a.x, 0.045, 1.62)); semi(1.34, 0.045, 0.235, X, X, -1); semi(1.8, 0.235, 0.05, X, -X, 1); semi(1.45, 0.05, 0.2, -X, -X, -1); pts.push(V3(-X, 0.2, 1.68));
  const g = K.tube(pts, r, r, { seg: 7, rings: 52, up: V3(1, 0, 0.001) }); return g;
}
// ---------- baker's twine: a soft tube laid along points every frame
const NS = 44, SS = 5, TW = new THREE.Color(C.orange).toArray();
function twineGeo() { const g = new THREE.BufferGeometry(), n = (NS + 1) * SS, c = [], idx = []; for (let j = 0; j <= NS; j++) for (let i = 0; i < SS; i++) { c.push(...TW); } for (let j = 0; j < NS; j++) for (let i = 0; i < SS; i++) { const a = j * SS + i, b = j * SS + (i + 1) % SS; idx.push(a, b + SS, b, a, a + SS, b + SS); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g; }
function layTwine(g, pts, r = 0.024) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), p = g.attributes.position.array, n = g.attributes.normal.array, A = V3(), T = V3(), sd = V3(), up = V3();
  for (let j = 0; j <= NS; j++) { c.getPoint(j / NS, A); c.getTangent(j / NS, T); sd.crossVectors(T, K.Y); if (sd.lengthSq() < 1e-6) sd.set(1, 0, 0); sd.normalize(); up.crossVectors(sd, T).normalize(); for (let i = 0; i < SS; i++) { const a = i / SS * TAU, cs = Math.cos(a), sn = Math.sin(a), k = (j * SS + i) * 3; for (const [e, ax] of [[0, 'x'], [1, 'y'], [2, 'z']]) { const N = sd[ax] * cs + up[ax] * sn; n[k + e] = N; p[k + e] = A[ax] + N * r; } } }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.boundingSphere = g.boundingBox = null;
}

function build() {
  const M = new K.Model('paper_glider'), F = {}, T = pictures(); M.joint('craft', null); M.joint('clip', 'craft'); M.joint('seat', 'craft', [0, 0.5, SEAT_Z]);
  buildPaper(F);
  const st = (F.stuck = new Paper()), tp = (F.tape = new Paper());
  strip(tp, { kind: 2, s: 0, z: SEAT_Z, len: 0.98, w: 0.34, n: 12, h: TH + 0.012, c: C.tape });
  strip(tp, { sd: -1, s: TEAR, z: -1.145, ang: 0.05, len: 0.46, w: 0.13, c: C.tape }); strip(tp, { sd: -1, s: TEAR + 0.01, z: -1.0, ang: -0.32, len: 0.4, w: 0.12, h: H2 + 0.013, c: C.tape });
  star(st, -1, 1.0, -0.4, 0.17, 0.3);
  const live = (g, m, name, cast) => { const q = M.add(g, m, 'craft', { name }); q.frustumCulled = false; q.castShadow = cast; return q; };
  live(F.top.geo(), K.mat('#ffffff', { finish: 'cloth', map: T.top }), 'paperTop', false);
  live(F.under.geo(), K.mat('#ffffff', { finish: 'cloth', map: T.under, emissive: '#fff0cf', glow: 0.7, unique: true }), 'paperUnder', true).material.shadowSide = THREE.DoubleSide;
  live(F.body.geo(), K.mat('#ffffff', { finish: 'cloth', map: T.body, emissive: '#ffeabc', glow: 0.4 }), 'paperBody', false);
  live(tp.geo(), K.mat('#ffffff', { finish: 'satin', transparent: true, opacity: 0.88, side: THREE.DoubleSide }), 'tape', false);
  live(st.geo(), K.mat('#ffffff', { finish: 'gloss', env: 0.1 }), 'star', false);
  M.add(clipGeo(), K.mat(C.red, { finish: 'gloss' }), 'clip');
  F.twine = twineGeo(); live(F.twine, K.mat('#ffffff', { finish: 'cloth' }), 'twine', true);
  M.root.userData.rig = F; M.root.userData.flex = (q) => flex(M.root, q); const out = M.bake(); animate(out, 0, { anim: 'idle' }); return out;
}
// a point on the paper, in the craft's own space
const _o = [0, 0, 0]; const spot = (q, sd, s, z, h = H2) => { embed(0, sd, s, z, h, 0, wTrail(s, z), wLead(s, z), wFlut(s, z), q, _o, 0); return V3(..._o); };
function flex(root, st) {
  const q = { ...REST, ...st }, F = root.userData.rig, J = root.userData.J; for (const k of ['top', 'under', 'body', 'tape', 'stuck']) F[k].flex(q);
  J.clip.position.y = long(1.5, q) - q.sink; J.clip.rotation.x = -q.bow * 1.2; J.seat.position.y = fold(SEAT_Z, q)[1] + TH + 0.03 + long(SEAT_Z, q) - q.sink; F.q = q; return q;
}
const CLIP_END = V3(0, 0.15, 1.875);
const clipEnd = (J) => CLIP_END.clone().applyEuler(J.clip.rotation).add(J.clip.position);

// ---------- movement
// how far the plane can lean before the low wing's edge meets the ground
function leanOf(q) { let a = 9; for (const [s, z] of [[SF, lead(SF)], [SF, -0.6], [SF, -0.95], [SF, trail(SF)], [1.0, -1.3], [1.0, lead(1.0)]]) { const p = spot(q, 1, s, z, -H2); a = Math.min(a, Math.atan2(p.y, p.x)); } return a; }
const ring2 = (t, hz = 2.6, d = 4.2) => (t < 0 ? 0 : Math.exp(-d * t) * Math.sin(TAU * hz * t));
const FLY_Y = 0.75, LEVEL = -0.085;
function animate(root, t, { anim = 'idle' } = {}) {
  const J = root.userData.model.rest(), S = Math.sin, c = J.craft, F = root.userData.rig, q = { ...REST, t }, fly = root.userData.fly || ['glide', 'bank', 'dive', 'flare', 'stall', 'gust'].includes(anim);
  const both = (d, b, k) => { q.dihL = q.dihR = d; q.bendL = q.bendR = b; q.curlL = q.curlR = k; };
  if (fly) {
    const u = t * TAU / 3.2; let y = FLY_Y + 0.07 * S(u), rx = LEVEL + 0.05 * Math.cos(u), rz = 0.05 * S(u * 0.5), x = 0, z = 0;
    both(0.13 + 0.03 * S(u - 0.8), 0.13 + 0.05 * S(u - 0.8), 0.085 + 0.025 * S(u * 2)); q.flut = 0.024; q.hz = 2.6; q.open = 0.17;
    if (anim === 'bank') { const k = S(t * TAU / 4.4), e = Math.sign(k) * Math.pow(Math.abs(k), 0.6), e2 = S(t * TAU / 4.4 + 0.5), a2 = Math.sign(e2) * Math.pow(Math.abs(e2), 0.6); rz = 0.62 * e; x = -0.22 * e; y -= 0.06 * Math.abs(e); rx -= 0.05 * Math.abs(e); c.rotation.y = -0.2 * e; q.curlR += 0.16 * a2; q.curlL -= 0.16 * a2; q.bendR += 0.12 * e; q.bendL -= 0.12 * e; q.flut = 0.02; }
    if (anim === 'dive') { rx = 0.52 + 0.02 * S(t * 4.4); rz = 0.05 * S(t * 2.2); both(0.24 + 0.006 * S(t * 31), 0.02, -0.03); q.flut = 0.013; q.hz = 6; q.open = 0.1; q.fin = -0.12; }
    if (anim === 'flare') { rx = -0.44 + 0.04 * S(t * 2.4); rz = 0.05 * S(t * 1.6); y += 0.05 * S(t * 2.4); both(0.2 + 0.05 * S(t * 2.4 - 0.8), 0.36 + 0.07 * S(t * 2.4 - 0.8), 0.2 + 0.02 * S(t * 9)); q.bow = 0.05; q.flut = 0.028; q.hz = 3.4; }
    if (anim === 'stall') { // the old paper-plane swoop: climbs, hangs, drops its nose, catches itself
      const v = (t / 3.4) % 1, up = sstep(0, 0.36, v) - sstep(0.42, 0.6, v), dn = sstep(0.44, 0.62, v) - sstep(0.7, 0.98, v), hang = sstep(0.24, 0.38, v) * sstep(0.56, 0.46, v);
      rx = LEVEL - 0.62 * up + 0.55 * dn; y = FLY_Y + 0.42 * sstep(0, 0.4, v) * sstep(0.74, 0.46, v) - 0.12 * sstep(0.55, 0.74, v) * sstep(1, 0.8, v); rz = 0.14 * hang * S(t * 13); both(0.13 - 0.08 * hang + 0.1 * dn, 0.14 - 0.2 * hang + 0.22 * sstep(0.62, 0.78, v) * sstep(1, 0.82, v), 0.08 + 0.1 * up); q.flut = 0.016 + 0.035 * hang; q.hz = 3; }
    if (anim === 'gust') { // the boost: a puff from behind and below
      const v = t % 1.8, g = v < 0.22 ? -0.35 * S(v / 0.22 * Math.PI) : Math.exp(-2.6 * (v - 0.22)) * sstep(0.22, 0.34, v); z = 0.5 * g; y += 0.12 * g; rx += 0.1 * ring2(v - 0.22, 1.4, 3) - 0.1 * g; q.bendL += 0.42 * g + 0.2 * ring2(v - 0.3); q.bendR = q.bendL; q.curlL = q.curlR = 0.06 + 0.14 * Math.max(0, g); q.bow = 0.08 * g; q.flut = 0.016 + 0.03 * Math.max(0, g); q.hz = 5; }
    if (anim === 'bounced') { const v = t % 1.6, k = ring2(v, 2.1, 3.4); y -= 0.26 * k; q.bow = 0.3 * k; q.bendL += 0.55 * k; q.bendR = q.bendL; q.dihL += 0.16 * ring2(v - 0.05, 2.1, 3.4); q.dihR = q.dihL; q.flut += 0.03 * Math.exp(-3 * v); q.hz = 4; q.open += 0.25 * Math.max(0, k); }
    c.position.set(x, y, z); c.rotation.set(rx, c.rotation.y, rz); flex(root, q);
  } else {
    // parked: it has fallen over on one wingtip. The wind rattles the page, then a gust nearly picks it up
    const v = (t % 4.8), g = anim === 'bounced' ? 0 : sstep(1.6, 2.3, v) * sstep(3.05, 2.75, v), land = anim === 'bounced' ? 0 : ring2(v - 3.02, 3.4, 6);
    both(0.05, -0.07, 0.1); q.bendL = 0.03 + 0.1 * g; q.bendR += 0.12 * g + 0.06 * land; q.flut = 0.01 + 0.004 * S(t * 1.3) + 0.022 * g; q.hz = 1.6; q.curlL += 0.04 * S(t * 2.6) + 0.1 * g; q.curlR += 0.03 * S(t * 2.6 + 1); q.open = 0.22 + 0.02 * S(t * 1.7);
    let lift = 0.8 * g + 0.05 * Math.max(0, -land);
    if (anim === 'bounced') { const u = t % 1.6, k = ring2(u, 2.1, 3.6), p = Math.max(0, k); q.open += 0.95 * p; q.bendL += 0.62 * k; q.bendR += 0.5 * k; q.bow = 0.3 * p; q.dihL += 0.22 * k; q.dihR += 0.1 * k; q.flut += 0.03 * Math.exp(-3 * u); q.hz = 4; lift = Math.max(0, -k) * 0.7; }
    flex(root, q); const a = leanOf(F.q); c.rotation.z = -a * (1 - lift); c.position.y = TH * 1.05 * S(Math.abs(c.rotation.z)) + (anim === 'bounced' ? Math.max(0, -ring2(t % 1.6, 2.1, 3.6)) * 0.12 : 0);
  }
  if (!root.userData.held) slack(root);
}
// nobody holding it: the twine lies in a loop on the page
function slack(root) {
  const F = root.userData.rig, q = F.q, J = root.userData.J, on = (sd, s, z) => spot(q, sd, s, z, H2 + TH + 0.028), e = clipEnd(J);
  layTwine(F.twine, [e, e.clone().add(V3(0.07, 0.13, -0.02)), on(1, 0.1, 1.42), on(1, 0.07, 1.15), on(1, 0.05, 0.85), on(1, 0.14, 0.56), on(1, 0.36, 0.42), on(1, 0.5, 0.3), on(1, 0.42, 0.17), on(1, 0.22, 0.2), on(1, 0.05, 0.33), on(-1, 0.09, 0.45), on(-1, 0.1, 0.7), on(-1, 0.05, 0.95), on(-1, 0.07, 1.2), on(-1, 0.1, 1.42), e.clone().add(V3(-0.07, 0.13, -0.02)), e]);
}

// ---------- ridden by Pip
function buildRidden(opts) {
  const g = new THREE.Group(), gl = build(opts); gl.userData.fly = true; gl.userData.held = true; g.add(gl); const pip = makePip(); gl.userData.J.craft.add(pip.root);
  g.userData = { gl, pip, model: gl.userData.model }; animateRidden(g, 0, { anim: 'glide', dt: 10 }); return g;
}
function animateRidden(g, t, { anim = 'glide', dt = 1 / 60 } = {}) {
  const { gl, pip } = g.userData, J = gl.userData.J, F = gl.userData.rig, c = J.craft, j = pip.joints, S = Math.sin; animate(gl, t, { anim }); pip.pose(t, 'ride', dt);
  const rx = c.rotation.x - LEVEL, rz = c.rotation.z, u = t % 1.6, hit = anim === 'bounced' ? ring2(u, 2.1, 3.4) : 0, dive = anim === 'dive' ? 1 : 0;
  for (const [k, s] of [['L', -1], ['R', 1]]) { j['leg' + k].rotation.set(-1.72, 0, s * 0.42); j['shin' + k].rotation.set(0.12, 0, 0); j['foot' + k].rotation.set(0.15, 0, 0); }
  pip.root.position.set(0, J.seat.position.y + 0.165 - pip.D.hip * 1.25 + 0.12 * Math.max(0, -hit), SEAT_Z - 0.04); pip.root.rotation.set(0, 0, 0);
  j.spine.rotation.x = 0.1 + dive * 0.42 + clamp(-rx, 0, 0.7) * 0.55 + 0.18 * Math.max(0, hit); j.spine.rotation.z = -rz * 0.45; j.head.rotation.x = -0.08 - dive * 0.5 - clamp(-rx, 0, 0.7) * 0.2; j.head.rotation.z = -rz * 0.3; j.head.rotation.y = anim === 'bank' ? -rz * 0.5 : S(t * 0.9) * 0.12;
  pip.rig.tails.forEach((b, i) => b.forEach((n, m) => { n.rotation.x = (m ? 0.1 : 1.0) + S(t * 10 - m * 1.1 + i) * 0.13; }));
  // hands on the reins, elbows a little apart
  g.updateMatrixWorld(true); const inv = c.matrixWorld.clone().invert(), H = {};
  for (const [k, s] of [['L', -1], ['R', 1]]) { const sh = j['arm' + k].getWorldPosition(V3(0, 0, 0)).applyMatrix4(inv); const pull = (anim === 'flare' ? 0.1 : 0) + 0.12 * s * clamp(rz, -0.6, 0.6); H[k] = sh.clone().add(V3(-s * 0.02, -0.15 + pull * 0.6, 0.27 - Math.abs(pull) * 0.4)); pip.reach(k, H[k].clone().applyMatrix4(c.matrixWorld)); }
  g.updateMatrixWorld(true); for (const k of ['L', 'R']) H[k] = pip.J['hand' + k].getWorldPosition(V3(0, 0, 0)).applyMatrix4(inv);
  const e = clipEnd(J), mid = (a, b, sag, i) => a.clone().lerp(b, 0.5).add(V3(0, -sag + S(t * 7 + i) * 0.012, 0)), P = H.R, L = H.L, m = P.clone().add(L).multiplyScalar(0.5);
  layTwine(F.twine, [e, mid(e, P, 0.0, 0).add(V3(0.05, 0.03, 0)), P, V3(P.x * 0.75, P.y - 0.14, P.z + 0.04), V3(0, m.y - 0.2, m.z + 0.07), V3(L.x * 0.75, L.y - 0.14, L.z + 0.04), L, mid(e, L, 0.0, 2).add(V3(-0.05, 0.03, 0)), e]);
}

// ---------- hitboxes: thin boxes lying in the sheet, rolled over with the parked plane
const boxes = (roll, y, pitch, z0, up = 0) => {
  const at = (x, yy, z) => { const v = V3(x, yy, z).applyEuler(new THREE.Euler(pitch, 0, roll)); return [v.x, v.y + y, v.z + z0]; };
  const tilt = 0.085;
  return [
    { type: 'box', size: [1.15, 0.16, 1.9], pos: at(0, 0.36, -0.45), rot: [pitch + tilt, 0, roll], bouncy: true, note: 'Middle of the page and the tape seat: the springboard' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.8, 0.16, 1.2], pos: at(s * 0.95, 0.42 + up * 0.75, -0.75), rot: [pitch + tilt, 0, roll + s * (0.05 + up)], bouncy: true, note: 'Wing' })),
    { type: 'box', size: [0.6, 0.14, 1.1], pos: at(0, 0.24, 0.95), rot: [pitch + tilt, 0, roll], bouncy: true, note: 'Nose' },
    { type: 'box', size: [0.26, 0.34, 3.0], pos: at(0, 0, 0.1), rot: [pitch, 0, roll], note: 'Folded body underneath' }];
};

export default {
  id: 'travel_paper_glider', label: 'Paper Glider', family: 'Vehicles', old: 'craft_travel_paper_glider',
  blurb: 'Still a big white paper plane with blue fins. It is now folded from a page of squared homework, with a drawn sun, a sum and a red star, sticky tape over a tear, and a red paper clip on the nose that holds the reins.',
  build, animate, anims: ['idle', 'glide', 'bank', 'dive', 'flare', 'stall', 'gust', 'bounced'], hitbox: boxes(-0.3, 0, 0, 0),
  views: [{ label: 'Parked', anims: ['idle', 'bounced'] }, { label: 'Ridden by Pip', build: buildRidden, animate: animateRidden, anims: ['glide', 'bank', 'dive', 'flare', 'stall', 'gust', 'bounced'], ground: 'none', hitbox: boxes(0, FLY_Y, LEVEL, 0, 0.18) }],
  bounce: 'The fold springs open and the page sags like a springboard, the wings and fins whip up, then it snaps back flat with a rattle.',
  notes: 'The whole sheet folds and bends with one call a frame: root.userData.flex({ t, open, dihL, dihR, bendL, bendR, curlL, curlR, bow, flut, hz, fin }) (animate shows good values; it rewrites five small vertex buffers and the string). L is the -X side. '
    + 'curlL and curlR lift the back edge of each wing: use them opposite ways to steer, together to brake. Joint craft holds the height and tilt, joint seat is the taped spot Pip sits on and moves with the paper. '
    + 'Set root.userData.fly = true in the air and root.userData.held = true while the reins are in his hands; then the string has to be laid from the clip to the hands, as animateRidden does. '
    + 'Parked, it leans on its +X wingtip and a gust nearly lifts it every 4.8 seconds; it can come to rest level or leaning the other way by turning joint craft. Animation gust is the jump boost and stall is what happens when it runs out of speed. '
    + 'It is paper, so rain or a splash of water could make it soggy: lower bendL and bendR to about -0.25.',
};

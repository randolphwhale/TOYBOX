// The Gilded Cape worn by Lad: standing, running, gliding. Same plain cloth, collar ring and red clasp as the pickup (_gilded_cape.js), cut for him, with one narrow gold band along the hem and front edges.
import * as K from '../kit.js';
import { ClothSkin, STRIP, FOLDS, foldAt, collarGeo, claspGeo } from './_gilded_cape.js';
const { V3, TAU, THREE, sstep, mix, clamp } = K, RAD = Math.PI / 180;

// 17 columns, evenly spread, over two valleys and three wide ridges; 9 rows. Rows 2 and 3 round the shoulder, row 7 is the inner line of the border
const COLS = Array.from({ length: 17 }, (_, i) => 0.35 + 2.3 * i / 16);
const ROWS = [0, 0.09, 0.17, 0.25, 0.38, 0.57, 0.77, 0.94, 1];
const NU = COLS.length - 1, NV = ROWS.length - 1, W = NU + 1, NK = 6, TRIM = 0.052, HALF = 0.007, EDGE = 0.0145;
// the cloth hangs as a chain of five stiff lengths from the nape to the hem. AT: the row each joint of the chain lands on; the second one is the bend at the shoulder, rounded off into rows 2 and 3
const LEN = [0.09, 0.13, 0.16, 0.16, 0.2], AT = [1, 2, 4, 5, 6, 8], OUT = ROWS.map(() => [0, 0]);
// pitch of each length, degrees below level. Then per row of AT: half width, how far the sides come forward, how far they rise, fold depth
const HANG = {
  stand: { pitch: [68, 76, 76, 74, 66], w: [0.335, 0.415, 0.452, 0.48, 0.52, 0.59], d: [0, 0, 0.268, 0.235, 0.25, 0.3], s: [0, 0, 0.03, 0.03, 0.02, 0], f: [0.008, 0.02, 0.036, 0.052, 0.07, 0.095] },
  run: { pitch: [52, 36, 20, 8, 6], w: [0.335, 0.415, 0.43, 0.455, 0.5, 0.58], d: [0, 0, 0.215, 0.205, 0.2, 0.2], s: [0, 0, 0.09, 0.09, 0.09, 0.08], f: [0.008, 0.02, 0.036, 0.05, 0.064, 0.076] },
  fall: { pitch: [45, 20, -10, -38, -55], w: [0.335, 0.415, 0.46, 0.54, 0.62, 0.7], d: [0, 0, 0.2, 0.2, 0.22, 0.26], s: [0, 0, 0.08, 0.06, 0.04, 0.02], f: [0.008, 0.02, 0.036, 0.05, 0.065, 0.08] },
};
const YOKE = [[0.9, 0.085, -0.12, 0.05], [0.795, 0.015, -0.165, 0.055]]; // the cloth on top of the shoulder and where it drops: height and depth of its front edge, depth when the arm is up, how high it rises over the shoulder
const WING = { y: [0.885, 0.79, 0.65, 0.47, 0.27, 0.02], z: [-0.325, -0.375, -0.435, -0.475, -0.485, -0.455], tau: [0, 0.14, 0.32, 0.53, 0.75, 1], f: [0.006, 0.016, 0.03, 0.046, 0.062, 0.078], scallop: -0.03, out: [0, 0.03, 0.12, 0.2, 0.28, 0.36], flat: 1.2 };
const RIPPLE = { size: 0.054, speed: TAU, along: 4.4 }; // gliding: metres at the back edge, one wave a second, radians from collar to hem
// even steps along the gliding hem: the angle for each column, measured once on a fist at (0.62, 0.98)
const EVEN = (() => {
  const at = (a) => [0.62 * Math.sin(a) + WING.out[5] * Math.sin(2 * a), mix(WING.y[5], 0.98, Math.pow(1 - Math.cos(a), WING.flat)), 0.4 * Math.pow(Math.sin(a), 2.5)], n = 200, l = [0]; let p = at(0);
  for (let i = 1; i <= n; i++) { const q = at(i / n * Math.PI / 2); l.push(l[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); p = q; }
  return (u) => { const d = u * l[n]; let i = 1; while (i < n && l[i] < d) i++; return (i - 1 + (d - l[i - 1]) / (l[i] - l[i - 1])) / n * Math.PI / 2; };
})();
const U = COLS.map((s) => (s - 1.5) / 1.15), HEM = U.map((u) => EVEN(Math.abs(u))), SOFT = [], A = V3(), B = V3(), D = V3();

export class WornCape {
  constructor(M, parent, mats) {
    this.neck = { rx: 0.292, rz: 0.292, y: 0.932, back: 0.024, front: -0.008, tight: 0.026 }; // rests round his scarf, closer at the throat so that a red roll shows below it
    const n = this.neck, ring = collarGeo(n.rx, 20), p = ring.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (z > 0) p.setZ(i, z * (1 - n.tight * z / r / n.rz)); p.setY(i, p.getY(i) * 0.85 + this.neckY(-z / r)); }
    const clasp = K.place(claspGeo(0.078), { p: [0, n.y - n.front - 0.03, n.rz - n.tight + 0.018], r: [Math.PI / 2 + 0.12, 0, 0], s: [1, 0.75, 1] });
    if (!SOFT.length) for (const s of COLS) { const f = foldAt(s); SOFT.push(1.4 * f - 0.4 * f * f * f); } // rounder ridges and valleys than a plain wave
    const K0 = this.skin = new ClothSkin(M, parent, { cols: COLS, rows: ROWS, trim: TRIM, extra: [ring, clasp], mats }); this.cloth = K0.cloth; this.gold = K0.gold;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { K0.S[j * W + i] = COLS[i]; K0.T[j * W + i] = ROWS[j]; }
    this.weld();
    this.row = Array.from({ length: NK }, () => ({ y: 0, z: 0, ty: 0, tz: 0, w: 0, d: 0, s: 0, f: 0, yaw: 0 })); this.t = null; this.q1 = this.q2 = this.v1 = this.v2 = 0;
    this.metal = K0.gg.attributes.position.array.slice(K0.L * 18); this.lift = 0; // collar and clasp at rest
    this.pose(0, { stand: 1 }, {}); this.uvs();
  }
  weld() { // every part of the surface is drawn once: no cloth under the front bands, and one band in each corner. Two layers so close would flicker
    const { cg, gg, C, E, L } = this.skin, n = C.length, keep = (g, ok) => { const I = g.index.array, o = []; for (let q = 0; q < I.length; q += 3) if (ok(I[q], I[q + 1], I[q + 2])) o.push(I[q], I[q + 1], I[q + 2]); g.setIndex(o); };
    const col = (k) => C[k % n] % W; keep(cg, (a, b, c) => { const p = col(a), q = col(b), r = col(c); return Math.max(p, q, r) > 1 && Math.min(p, q, r) < NU - 1; });
    const low = (k) => { if (k >= L * 6 || k % 6 === 2 || k % 6 === 3) return false; const [o, i] = E[(k / 6) | 0], j = (o / W) | 0; return j >= NV - 1 && j === ((i / W) | 0); }; keep(gg, (a, b, c) => !(low(a) && low(b) && low(c)));
  }
  neckY(c) { const n = this.neck; return n.y + (c > 0 ? n.back * c * c : -n.front * c * c); } // c: 1 at the nape, -1 at the throat
  uvs() {
    const { cg, gg, C: list, E, S, T, P } = this.skin, uv = cg.attributes.uv, n = list.length, gu = gg.attributes.uv, y = (st, t) => 1 - mix(STRIP[st][0] + 0.5, STRIP[st][1] - 0.5, t) / 128;
    list.forEach((o, k) => { const u = (S[o] - FOLDS[0]) / (FOLDS[1] - FOLDS[0]), v = 1 - mix(0.01, 0.99, T[o] / ROWS[NV - 1]); uv.setXY(k, mix(0.003, 0.497, u), v); uv.setXY(n + k, mix(0.503, 0.997, u), v); });
    let len = 0; E.forEach(([o], p) => { A.fromArray(P, o * 3); if (p) len += A.distanceTo(B); B.copy(A); ['trim', 'trim', 'edge', 'edge', 'trim', 'trim'].forEach((st, k) => gu.setXY(p * 6 + k, len / 0.45, y(st, k % 2))); });
  }
  // alone, without a rig: update(t, { run: 1 }, { yaw, hands }) works; wearCape() below fills in the rest from his joints.
  // t seconds, w = { stand, run, glide, fall } weights in any mix. Options, all in the cape's own space (metres, Lad upright):
  //   yaw: twist of the shoulders against the way he faces; heading: the way he faces in the world, so that turning swings the cloth
  //   lean: how far the shoulders pitch forward (the cloth still hangs straight down); hands: [left, right] fists for gliding
  //   raise: [left, right] 0 to 1, arm lifted above level (the cloth slips off that shoulder); touch: [x, y, z, r, ...] limbs to stay clear of; floor: [normal x, y, z, height along it] the cloth stays above;
  //   legs: [x, y, z, r, ...] shins and boots that kick up behind him: the cloth is lifted over them, in every pose
  update(t, w, o = {}) { this.pose(t, w, o); }
  pose(t, w, { yaw = 0, heading = 0, lean = 0, hands = null, raise = null, touch = null, floor = null, legs = null }) {
    const K0 = this.skin, P = K0.P, R = this.row, ws = w.stand || 0, wr = w.run || 0, wf = w.fall || 0, wg = w.glide || 0, hang = ws + wr + wf, g = hands ? wg / (hang + wg) : 0;
    const k0 = hang ? ws / hang : 0, k1 = hang ? wr / hang : 1, k2 = hang ? wf / hang : 0, T = 13; // 13: his stride, two steps a cycle
    // the hem follows the shoulders late: two damped springs in a row
    const face = heading + yaw, dt = this.t === null ? 9 : t - this.t; this.t = t;
    if (dt < 0 || dt > 0.25) { this.q1 = this.q2 = heading; this.v1 = this.v2 = 0; } else {
      const turn = Math.round((face - this.q1) / TAU) * TAU; this.q1 += turn; this.q2 += turn; // a heading that wraps round is not a spin
      for (let h = 0, n = Math.max(1, Math.ceil(dt * 60)), e = dt / n; h < n; h++) { this.v1 += ((face - this.q1) * 90 - this.v1 * 13) * e; this.q1 += this.v1 * e; this.v2 += ((this.q1 - this.q2) * 70 - this.v2 * 9) * e; this.q2 += this.v2 * e; }
    }
    const lim = mix(0.5, 0.62, k1), late = clamp(this.q2 - face, -lim, lim), mid = clamp(this.q1 - face, -lim, lim);
    // centre line: add up the lengths
    let y = 0.885, z = -0.325, was = 0;
    for (let k = 0; k < NK; k++) {
      const r = R[k], a0 = HANG.stand, a1 = HANG.run, a2 = HANG.fall; let ph = was;
      r.w = a0.w[k] * k0 + a1.w[k] * k1 + a2.w[k] * k2; r.d = a0.d[k] * k0 + a1.d[k] * k1 + a2.d[k] * k2; r.s = a0.s[k] * k0 + a1.s[k] * k1 + a2.s[k] * k2; r.f = a0.f[k] * k0 + a1.f[k] * k1 + a2.f[k] * k2;
      if (k < NK - 1) {
        ph = (a0.pitch[k] * k0 + a1.pitch[k] * k1 + a2.pitch[k] * k2) * RAD + lean * 0.9; ph = mix(ph, Math.min(ph, 84 * RAD), k0);
        ph += k0 * 0.013 * (k + 1) * Math.sin(2.1 * t - 0.6 * k - 0.6) + k1 * (0.04 + 0.09 * k) * Math.sin(T * t - 1.05 * k) + k2 * (0.05 + 0.05 * k) * Math.sin(17 * t - 1.1 * k);
      }
      const a = k ? (was + ph) / 2 : ph, l = LEN[k], v = k / (NK - 1); r.y = y; r.z = z; r.ty = -Math.sin(a); r.tz = -Math.cos(a);
      r.yaw = k < 2 ? 0 : mix(mid, late, (k - 2) / 3) * (0.3 + 0.7 * v) + k0 * 0.08 * v * Math.sin(1.05 * t - 2 * v); y -= Math.sin(ph) * l; z -= Math.cos(ph) * l; was = ph;
    }
    const tab = k1 + k2;
    for (let i = 0; i <= NU; i++) {
      const s = COLS[i], u = U[i], au = Math.abs(u), sg = u < 0 ? -1 : 1, f = SOFT[i], side = u < 0 ? 0 : 1, up = Math.max(raise ? raise[side] : 0, g);
      { const a = u * mix(1.95, 1.62, up), c = Math.cos(a), sn = Math.sin(a), n = this.neck, o = i * 3; P[o] = sn * (n.rx - 0.012); P[o + 1] = this.neckY(c) - 0.03; P[o + 2] = -c * (n.rz - 0.012); } // row 0 is tucked under the collar
      for (let k = 0; k < NK; k++) {
        const j = AT[k], r = R[k], v = k / (NK - 1), th = u * (k < 2 ? 1.5 : 1.42 - 0.3 * tab * v), c = 1 - Math.cos(th), sn = Math.sin(th), cs = 1 - c, ny = -r.tz, nz = r.ty, lie = 1 - 0.9 * tab * v * Math.pow(au, 2.5), n = r.f * f * lie * (0.25 + 0.75 * cs), tt = r.f * mix(0.5, 0.3, tab) * f * lie * v; // lie: running and falling, the outermost ridge lies flatter so that the corner does not hook
        let x = r.w * sn + r.f * f * sn * 0.9, yy = r.y + ny * n + r.ty * tt, zz = r.z + nz * n + r.tz * tt; // n: away from him, tt: along the cloth towards the hem
        if (k < 2) { const q = YOKE[k]; yy += (mix(q[0], q[0] + 0.05, up) - r.y) * c + q[3] * (1 - up * 0.7) * 4 * c * Math.max(0, 1 - c); zz += (mix(q[1], q[2], up) - r.z) * c; } else { yy -= (ny * r.d + r.ty * r.s) * c; zz -= (nz * r.d + r.tz * r.s) * c; }
        if (r.yaw) { const q = r.yaw, cq = Math.cos(q), sq = Math.sin(q), nx = x * cq + zz * sq; zz = -x * sq + zz * cq; x = nx; }
        if (g) { // the wing: front edges run along the arms into the fists, the hem opens into one broad scalloped curve
          const h = hands[side], tau = WING.tau[k], a = mix(au * Math.PI / 2, HEM[i], v), sa = Math.sin(a), ca = Math.cos(a), free = 1 - Math.pow(au, 6), ex = mix(0.335, Math.abs(h.x), tau), ey = mix(0.915, h.y, tau), ez = mix(-0.15, h.z, tau * tau * tau * tau), ff = WING.f[k] * f * free, sc = WING.scallop * v * v * f * (1 - Math.pow(au, 10));
          const gx = sg * (ex * sa + WING.out[k] * Math.sin(2 * a) + sc * sa) - late * 0.5 * v * ca, gy = mix(WING.y[k], ey, Math.pow(1 - ca, WING.flat)) - sc * ca, wave = Math.pow(v, 1.3) * free * RIPPLE.size * Math.sin(RIPPLE.speed * t - RIPPLE.along * v + 0.5 * u);
          const gz = mix(WING.z[k], ez, Math.pow(sa, 2.5)) - ff - wave;
          x = mix(x, gx, g); yy = mix(yy, gy, g); zz = mix(zz, gz, g);
        }
        const o = (j * W + i) * 3; P[o] = x; P[o + 1] = yy; P[o + 2] = zz;
        if (k) this.clear(o, touch, g);
      }
      // the bend at the shoulder: cut the corner into two gentle ones
      const a = (W + i) * 3, b = a + W * 3, c = b + W * 3, d = c + W * 3; for (let q = 0; q < 3; q++) { const m = P[b + q]; P[b + q] = mix(m, P[a + q], 0.34); P[c + q] = mix(m, P[d + q], 0.34); } this.clear(b, touch, g); this.clear(c, touch, g);
    }
    if (touch && g < 1) for (let q = 0; q < 2; q++) for (let j = 1; j < NV; j++) if (j !== NV - 1) for (let i = 0; i <= NU; i++) if (i < 5 || i > NU - 5) this.span((j * W + i) * 3, ((j === NV - 2 ? NV : j + 1) * W + i) * 3, touch, g); // the stretch between two points must clear his arms too
    if (legs) this.over(legs, g, dt);
    if (floor) for (let o = W * 3; o < P.length; o += 3) { const m = floor[3] - (P[o] * floor[0] + P[o + 1] * floor[1] + P[o + 2] * floor[2]); if (m > 0) for (let q = 0; q < 3; q++) P[o + q] += floor[q] * m; }
    if (g !== this.lift) { // gliding pulls the collar up under his chin
      this.lift = g; const G = K0.gg.attributes.position.array, Q = this.metal, o = K0.L * 18; for (let i = 0; i < Q.length; i += 3) { const q = Math.max(0, Q[i + 2]) / 0.3; G[o + i + 1] = Q[i + 1] + g * 0.115 * q * q; G[o + i + 2] = Q[i + 2] - g * 0.03 * q; }
    }
    this.finish();
  }
  clear(o, touch, g) { // push one point of the cloth out of his arms and legs
    if (!touch || g >= 1) return; const P = this.skin.P;
    for (let q = 0; q < touch.length; q += 4) { const dx = P[o] - touch[q], dy = P[o + 1] - touch[q + 1], dz = P[o + 2] - touch[q + 2] - 0.03, l = Math.hypot(dx, dy, dz), m = touch[q + 3] - l; if (m > 0 && l > 1e-4) { const e = m * (1 - g) / l; P[o] += dx * e; P[o + 1] += dy * e; P[o + 2] += dz * e; } }
  }
  over(legs, g, dt) { // each point goes out along the cloth's own outside until it is clear, its neighbours part of the way, so a heel makes a tent and not a spike
    const P = this.skin.P, up = this.up ||= new Float32Array(P.length / 3), want = this.goal ||= new Float32Array(P.length / 3), ease = 1 - Math.exp(-dt / 0.03);
    for (let j = 2; j <= NV; j++) {
      const r = this.row[AT.findLastIndex((a) => a <= j)], y = -r.tz * (1 - g), z = r.ty * (1 - g) - g, l = Math.hypot(y, z) || 1, ny = OUT[j][0] = y / l, nz = OUT[j][1] = z / l;
      for (let i = 0; i <= NU; i++) {
        const n = j * W + i, o = n * 3; let s = 0;
        for (let q = 0; q < legs.length; q += 4) { const dx = P[o] - legs[q], dy = P[o + 1] - legs[q + 1], dz = P[o + 2] - legs[q + 2], a = dy * ny + dz * nz, c = legs[q + 3] ** 2 - (dx * dx + dy * dy + dz * dz - a * a); if (c > 0 && a > -0.34) s = Math.max(s, Math.sqrt(c) - a); }
        want[n] = s;
      }
    }
    for (let pass = 0; pass < 2; pass++) for (let j = 2; j <= NV; j++) for (let i = 0; i <= NU; i++) { const n = j * W + i; want[n] = Math.max(want[n], 0.8 * Math.max(i ? want[n - 1] : 0, i < NU ? want[n + 1] : 0, j > 2 ? want[n - W] : 0, j < NV ? want[n + W] : 0)); }
    for (let j = 2; j <= NV; j++) for (let i = 0; i <= NU; i++) { const n = j * W + i; up[n] += (want[n] - up[n]) * (want[n] > up[n] ? 1 : ease); P[n * 3 + 1] += up[n] * OUT[j][0]; P[n * 3 + 2] += up[n] * OUT[j][1]; }
  }
  span(a, b, touch, g) {
    const P = this.skin.P, f = 1 - g;
    for (let q = 0; q < touch.length; q += 4) { const dx = (P[a] + P[b]) / 2 - touch[q], dy = (P[a + 1] + P[b + 1]) / 2 - touch[q + 1], dz = (P[a + 2] + P[b + 2]) / 2 - touch[q + 2] - 0.03, l = Math.hypot(dx, dy, dz), m = touch[q + 3] - 0.01 - l; if (m > 0 && l > 1e-4) { const e = m * f / l; P[a] += dx * e; P[b] += dx * e; P[a + 1] += dy * e; P[b + 1] += dy * e; P[a + 2] += dz * e; P[b + 2] += dz * e; } }
  }
  finish() { // place the inner line of the border, then thickness and shading
    const { P, N, C: list, E, L, cg, gg } = this.skin;
    const pull = (e, i, w) => { A.fromArray(P, e * 3); B.fromArray(P, i * 3).sub(A); const l = B.length(); return A.addScaledVector(B, Math.min(0.8, w / l)); };
    const h = NV * W, up = (NV - 2) * W;
    for (let i = 0; i <= NU; i++) pull(h + i, up + i, TRIM).toArray(P, (h - W + i) * 3);
    for (let j = 0; j <= NV; j++) { const w = TRIM * mix(0.5, 1, sstep(0, 0.3, ROWS[j])), o = j * W; pull(o, o + 2, w).toArray(P, (o + 1) * 3); pull(o + NU, o + NU - 2, w).toArray(P, (o + NU - 1) * 3); }
    if (this.lift < 1) for (const [c, i] of [[h, h + 1], [h + NU, h + NU - 1]]) { A.fromArray(P, c * 3); B.fromArray(P, i * 3).add(D.fromArray(P, (c - W) * 3)).multiplyScalar(0.5); A.lerp(B, 0.5 * (1 - this.lift)).toArray(P, c * 3); } // round the two loose corners; in his fists they stay put
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const a = (j * W + Math.min(NU, i + 1)) * 3, b = (j * W + Math.max(0, i - 1)) * 3, c = (Math.min(NV, j + 1) * W + i) * 3, d = (Math.max(0, j - 1) * W + i) * 3, o = (j * W + i) * 3;
      const ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], bx = P[c] - P[d], by = P[c + 1] - P[d + 1], bz = P[c + 2] - P[d + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
      N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
    }
    const cp = cg.attributes.position.array, cn = cg.attributes.normal.array, m = list.length * 3;
    for (let k = 0; k < list.length; k++) for (let q = 0; q < 3; q++) { const o = list[k] * 3 + q, a = k * 3 + q; cp[a] = P[o] + N[o] * HALF; cp[m + a] = P[o] - N[o] * HALF; cn[a] = N[o]; cn[m + a] = -N[o]; }
    const G = gg.attributes.position.array, H = gg.attributes.normal.array;
    for (let p = 0; p < L; p++) {
      const o = E[p][0] * 3, i = E[p][1] * 3, y = p * 18, e = mix(HALF * 0.5, EDGE, sstep(0.05, 0.16, ROWS[(E[p][0] / W) | 0])), f = i === (NV - 1) * W * 3 || i === (NV * W - 1) * 3 ? EDGE : HALF; D.set(P[o] - P[i], P[o + 1] - P[i + 1], P[o + 2] - P[i + 2]).normalize();
      for (let q = 0; q < 3; q++) {
        const a = P[o + q], b = P[i + q], n = N[o + q], k = N[i + q], u = q === 0 ? D.x : q === 1 ? D.y : D.z;
        G[y + q] = G[y + 6 + q] = a + n * e; G[y + 3 + q] = b + k * f; G[y + 9 + q] = G[y + 12 + q] = a - n * e; G[y + 15 + q] = b - k * f;
        H[y + q] = n * 0.94 + u * 0.34; H[y + 3 + q] = k; H[y + 6 + q] = H[y + 9 + q] = u; H[y + 12 + q] = -n * 0.94 + u * 0.34; H[y + 15 + q] = -k;
      }
    }
    cg.attributes.position.needsUpdate = cg.attributes.normal.needsUpdate = gg.attributes.position.needsUpdate = gg.attributes.normal.needsUpdate = true;
  }
}

// ---------- fitted to Lad's rig: reads his joints, so every pose (and every blend of poses) tells the cape where his arms and legs are
export function wearCape(M, lad) {
  const J = lad.rig.J, DD = lad.D, S = 1.25, base = DD.hip + 0.02, g = M.joint('cape'); J.spine.add(g); g.scale.setScalar(1 / S); g.position.set(0, -base, 0); g.userData.rest = null;
  for (const b of lad.rig.tails) b[0].visible = false; // the scarf tails sit where the cape hangs
  const cape = new WornCape(M, g), touch = new Float32Array(10 * 4), hands = [V3(), V3()], raise = [0, 0], v = V3(), q = new THREE.Quaternion(), qs = new THREE.Quaternion(), opt = { yaw: 0, heading: 0, lean: 0, hands, raise, touch };
  const put = (n, p, r) => { const o = n * 4; touch[o] = p.x * S; touch[o + 1] = (p.y + base) * S; touch[o + 2] = p.z * S; touch[o + 3] = r; };
  cape.follow = (t, w, { heading = 0, pitch = 0 } = {}) => {
    qs.copy(J.spine.quaternion).invert();
    for (let i = 0; i < 2; i++) {
      const k = i ? 'R' : 'L', arm = J['arm' + k], leg = J['leg' + k];
      v.set(0, -DD.a1, 0).applyQuaternion(arm.quaternion); raise[i] = sstep(-0.6, 0.15, v.y / DD.a1); v.add(arm.position); put(i * 4, v, 0.115); // elbow
      q.copy(arm.quaternion).multiply(J['fore' + k].quaternion); A.set(0, -DD.a2 - 0.1, 0).applyQuaternion(q).add(v); put(i * 4 + 1, A, 0.168); B.lerpVectors(v, A, 0.4); put(8 + i, B, 0.115); hands[i].set(A.x * S, (A.y + base) * S, A.z * S);
      q.copy(leg.quaternion); v.set(0, -DD.t1, 0).applyQuaternion(q).add(leg.position); q.multiply(J['shin' + k].quaternion); A.set(0, -0.115, 0).applyQuaternion(q).add(v); // knee, ankle, then the heel
      B.copy(A).sub(J.spine.position).applyQuaternion(qs); put(i * 4 + 2, B, 0.13); q.multiply(J['foot' + k].quaternion); A.add(v.set(0, -0.06, -0.05).applyQuaternion(q)).sub(J.spine.position).applyQuaternion(qs); put(i * 4 + 3, A, 0.16);
    }
    opt.heading = heading; opt.yaw = J.spine.rotation.y + J.hips.rotation.y; opt.lean = J.spine.rotation.x + J.hips.rotation.x + pitch; cape.update(t, w, opt);
  };
  return cape;
}

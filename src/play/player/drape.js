// Cloth that hangs from the hips: every skirt, miniskirt, dress, gown, kilt, long coat and robe, on Lass or on Lad. One rig for all of them,
// so a new garment needs no fitting of its own: model it round the hips (ladwear.js hangs whatever reaches below them and stands out from
// the legs), and it moves like cloth.
//
// How it works. Each garment gets a net over its outside: COLS columns round the body, each a chain of short links from the waist to the
// hem. The top of every column is sewn to the hips. Each link can only swing out or in, in its own column's upright plane, so the cloth
// never wraps round a leg or parts to let one through: where a leg, a boot or the floor is in the way, the link swings out just far enough
// to clear it, and the cloth beside it is drawn out too, like a tent, so the garment stays one piece. Below a lifted place a long garment
// falls back with gravity (a gown over a knee), and a short one carries on straight (a miniskirt tips up as one bell). Each link swings
// on a spring: out at once when pushed, back down with a little sway. Gravity is felt as the hips feel it: in the air, falling with the
// wearer, the cloth floats at its cut; landing, stopping and turning swing it; a flip flings it out from the middle. Near the waist the body
// under the cloth stops it swinging in. The garment's own points (an inside, a hem, pleats, a closed middle) keep their place on the net,
// so the cloth bends as one piece. Nothing in here looks at the move being played: the same cloth does a run, a crawl and a seat.
// In a stride or a jump the legs keep under the garment's hinge (ladanim.js underRoof), so a knee or a heel never rises through the waist.
//
// Adding a garment: model it, put it in the wardrobe, and that is all. Its fit comes from its own shape. No pose, move or garment may test for
// another garment to fix how it looks: if one looks wrong, fix it here, for all of them. dev/qa/successor/drape.test.mjs plays every hanging
// garment on both heroes (one piece, no tearing, no pops) and dev/lad/cloth.mjs measures any of them in any scene.
//
//   const d = new Drape(mesh, { y0, fit })   mesh: a garment in the hips' own space (its y0 above them); fit: the wearer (HER or HIS in lass.js)
//   d.update(dt, world)                      world: Body.frame() below, once a frame, after the pose is final
import * as THREE from 'three';
import { wrapAngle } from '../../core/math.js';

export const HINGE = 0.035; // above this (in the hips' space) a garment is part of the body; below it, it hangs
const COLS = 24, ROW = 0.034, MAX_ROWS = 18; // the net: columns round the body, and about how long its links are
const SPRING = 170, SWAY = 0.55; // how fast a link falls back to where it hangs, and how little it sways once there (1: not at all)
const HANG = [0.55, 1], KEEP = 0.22; // how much the cloth hangs with gravity rather than keeping its cut (at the waist, far down), and over how long a lifted link takes the next one with it
// INSIDE: a point of the garment nearer the middle than this share of the cloth's reach is inside it, not on it
const INSIDE = 0.6, STIFF = 0.13, BEND = 1.2, SPAN = 5, WEAVE = 0.35, SLOPE = 0.3; // how far below a link the cloth carries straight when it is pushed (a short skirt tips up as one piece; a gown bends further down), unless that would stand it up past BEND; SPAN: across how many columns it bridges a gap; WEAVE: how much each column moves with its neighbours, each frame; SLOPE: how much more (radians) a pushed column stands out than the next
const TENT = 0.88; // a lifted column draws its neighbours out by this share of its lift
const AIR = 0.01, FEEL = 0.08, MOST = 1.5, RISE = 0.3; // how far the air going past lifts it; over how long (seconds) it feels the hips speed up, at most how many times its weight, and at most how much of it upward (snatched down faster than she falls, as in a ground pound, it floats up a little instead of turning inside out)
const LOW = -1.1, HIGH = 2.2, WAIST = 0.09; // angular limits and depth before the full thigh radius applies
const SLIDE = 0.25; // vertical span over which a lifted waist blends back into a bodice
const V3 = THREE.Vector3, TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _a = new V3(), _b = new V3(), _c = new V3(), _q = new THREE.Quaternion();

// ---- the net and how the garment's points sit on it
function weave(pos, y0) {
  const top = HINGE - y0; let low = top;
  for (let i = 1; i < pos.length; i += 3) low = Math.min(low, pos[i]);
  const len = top - low, rows = clamp(Math.round(len / ROW), 2, MAX_ROWS) + 1, R = new Float32Array(COLS * rows).fill(-1);
  // how far out the garment reaches at each place of the net: its outside
  const dy = len / (rows - 1);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (y > top + dy) continue;
    const r = Math.hypot(x, z), f = ((Math.atan2(x, z) / TAU + 1) % 1) * COLS, g = (top - y) / dy;
    for (let c = Math.floor(f - 1); c <= Math.ceil(f + 1); c++) for (let j = Math.max(0, Math.floor(g - 1)); j <= Math.min(rows - 1, Math.ceil(g + 1)); j++) {
      if (Math.abs(c - f) > 1.01 || Math.abs(j - g) > 1.01) continue; const k = ((c % COLS) + COLS) % COLS; R[j * COLS + k] = Math.max(R[j * COLS + k], r);
    }
  }
  const has = R.map((r) => (r < 0 ? 0 : 1)); // where the garment has cloth: an open coat has none down its front
  for (let j = 0; j < rows; j++) { // fill the gaps round each row from the cloth beside them, so the net is whole
    const row = Array.from({ length: COLS }, (_, k) => R[j * COLS + k]);
    if (row.every((r) => r < 0)) { for (let k = 0; k < COLS; k++) R[j * COLS + k] = j ? R[(j - 1) * COLS + k] : 0.2; continue; }
    for (let k = 0; k < COLS; k++) if (row[k] < 0) { let a = 1, b = 1; while (row[(k - a + COLS) % COLS] < 0) a++; while (row[(k + b) % COLS] < 0) b++; R[j * COLS + k] = (row[(k - a + COLS) % COLS] * b + row[(k + b) % COLS] * a) / (a + b); }
  }
  for (let n = 0; n < 2; n++) for (let j = 0; j < rows; j++) { const row = Array.from({ length: COLS }, (_, k) => R[j * COLS + k]); for (let k = 0; k < COLS; k++) R[j * COLS + k] = Math.max(row[k], (row[(k + COLS - 1) % COLS] + 2 * row[k] + row[(k + 1) % COLS]) / 4); }
  const rest = new Float32Array(COLS * rows * 3);
  for (let j = 0; j < rows; j++) for (let k = 0; k < COLS; k++) { const a = (k / COLS) * TAU, r = R[j * COLS + k], i = (j * COLS + k) * 3; rest[i] = Math.sin(a) * r; rest[i + 1] = top - j * dy + y0; rest[i + 2] = Math.cos(a) * r; }
  return { rows, rest, has, top, dy };
}

// the frame of the net at every point of it: along the row (t), down the column (d) and out (n), each a unit vector
function frames(P, rows, F) {
  for (let j = 0; j < rows; j++) for (let k = 0; k < COLS; k++) {
    const i = (j * COLS + k) * 3, l = (j * COLS + ((k + COLS - 1) % COLS)) * 3, r = (j * COLS + ((k + 1) % COLS)) * 3, u = (Math.max(0, j - 1) * COLS + k) * 3, w = (Math.min(rows - 1, j + 1) * COLS + k) * 3, o = (j * COLS + k) * 9;
    let tx = P[r] - P[l], ty = P[r + 1] - P[l + 1], tz = P[r + 2] - P[l + 2], dx = P[w] - P[u], dy = P[w + 1] - P[u + 1], dz = P[w + 2] - P[u + 2];
    let s = Math.hypot(tx, ty, tz) || 1; tx /= s; ty /= s; tz /= s;
    let nx = dy * tz - dz * ty, ny = dz * tx - dx * tz, nz = dx * ty - dy * tx; s = Math.hypot(nx, ny, nz);
    if (s < 1e-8) { nx = P[i]; ny = 0; nz = P[i + 2]; s = Math.hypot(nx, nz) || 1; } nx /= s; ny /= s; nz /= s; // a column folded flat on itself: out from the middle
    dx = ty * nz - tz * ny; dy = tz * nx - tx * nz; dz = tx * ny - ty * nx;
    F[o] = tx; F[o + 1] = ty; F[o + 2] = tz; F[o + 3] = dx; F[o + 4] = dy; F[o + 5] = dz; F[o + 6] = nx; F[o + 7] = ny; F[o + 8] = nz;
  }
}

export class Drape {
  constructor(mesh, { y0 = 0, fit }) {
    this.mesh = mesh; this.y0 = y0; this.fit = fit; this.air = 0; // air: how much further from the legs it keeps (a coat over a skirt)
    const g = mesh.geometry, A = g.attributes; this.p0 = Float32Array.from(A.position.array); this.n0 = Float32Array.from(A.normal.array);
    A.position.setUsage(THREE.DynamicDrawUsage); A.normal.setUsage(THREE.DynamicDrawUsage); mesh.userData.noBatch = true; mesh.frustumCulled = false;
    const W = (this.net = weave(this.p0, y0)), { rows, rest, top, dy } = W, N = COLS * rows;
    this.long = top - Math.min(...Array.from({ length: this.p0.length / 3 }, (_, i) => this.p0[i * 3 + 1])); // how far below the hinge it reaches
    this.pos = Float32Array.from(rest); this.F = new Float32Array(N * 9); this.F0 = new Float32Array(N * 9); frames(rest, rows, this.F0); this.F.set(this.F0);
    // each link: its length and the angle it hangs at on the garment (0 straight down, out and up from there), in its column's plane
    this.len = new Float32Array(N); this.rest = new Float32Array(N); this.ang = new Float32Array(N); this.vel = new Float32Array(N); this.hang = new Float32Array(rows); this.keep = new Float32Array(rows); this.down = new Float32Array(rows);
    for (let j = 0; j < rows - 1; j++) for (let k = 0; k < COLS; k++) {
      const i = j * COLS + k, a = i * 3, b = a + COLS * 3, th = (k / COLS) * TAU, ex = Math.sin(th), ez = Math.cos(th), dx = rest[b] - rest[a], dyy = rest[b + 1] - rest[a + 1], dz = rest[b + 2] - rest[a + 2];
      this.len[i] = Math.hypot(dx, dyy, dz); this.rest[i] = Math.atan2(dx * ex + dz * ez, -dyy);
    }
    // the body under the top of the cloth (hips, seat, belly): the garment was cut to fit round it, so near the hinge a link turns in no further than
    // a little past where it was cut; from the bottom of the seat down (fit.body) it is free to fall in between the legs
    const deep = HINGE - (fit.body.lo - fit.body.ry); this.inner = new Float32Array(N).fill(LOW);
    for (let j = 0; j < rows - 1; j++) { const w = clamp(1 - (j * dy) / deep, 0, 1); if (w > 0) for (let k = 0; k < COLS; k++) { const i = j * COLS + k; this.inner[i] = Math.max(LOW, this.rest[i] - 0.12 - 1.6 * (1 - w)); } }
    for (let j = 0; j < rows; j++) { const d = j * dy; this.down[j] = d; this.hang[j] = HANG[0] + (HANG[1] - HANG[0]) * clamp(d / 0.3, 0, 1); this.keep[j] = Math.exp(-d / KEEP); }
    // each of the garment's points below the hinge: where it is on the net, and where it is from there in the net's frame
    const P = this.p0, Nn = this.n0, n = P.length / 3; const B = [], waist = [];
    for (let v = 0; v < n; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (y >= top) {
        if (y < top + SLIDE) {
          const f = ((Math.atan2(x, z) / TAU + 1) % 1) * COLS;
          waist.push(v * 3 + 1, Math.floor(f), f % 1, 1 - (y - top) / SLIDE);
        }
        continue;
      }
      const f = ((Math.atan2(x, z) / TAU + 1) % 1) * COLS, k = Math.floor(f) % COLS, u = f - Math.floor(f), g2 = Math.min(rows - 1 - 1e-6, (top - y) / dy), j = Math.floor(g2), w = g2 - j;
      const L = this.at(rest, this.F0, k, u, j, w, _a), Fr = this.fr, ex = x - L.x, ey = y + y0 - L.y, ez = z - L.z, rr = Math.hypot(L.x, L.z), sr = Math.hypot(x, z) / Math.max(rr, 1e-6);
      if (sr < INSIDE) { B.push(v, -1 - k, u, j, w, sr, ey, 0, Nn[v * 3], Nn[v * 3 + 1], Nn[v * 3 + 2]); continue; } // well inside the cloth (the middle of a closed hem, an inner layer): it keeps its place between the middle and the cloth
      B.push(v, k, u, j, w, ex * Fr[0] + ey * Fr[1] + ez * Fr[2], ex * Fr[3] + ey * Fr[4] + ez * Fr[5], ex * Fr[6] + ey * Fr[7] + ez * Fr[8], Nn[v * 3] * Fr[0] + Nn[v * 3 + 1] * Fr[1] + Nn[v * 3 + 2] * Fr[2], Nn[v * 3] * Fr[3] + Nn[v * 3 + 1] * Fr[4] + Nn[v * 3 + 2] * Fr[5], Nn[v * 3] * Fr[6] + Nn[v * 3 + 1] * Fr[7] + Nn[v * 3 + 2] * Fr[8]);
    }
    this.bind = Float32Array.from(B); this.waist = Float32Array.from(waist); this.was = false;
    this.thick = 0; for (let i = 7; i < B.length; i += 11) this.thick = Math.max(this.thick, -B[i]); this.thick = Math.min(this.thick, 0.015); // the cloth's inside keeps clear of the legs too
    this.free = new Float32Array(COLS); this.need = new Float32Array(COLS); this.lift = new Float32Array(COLS);
  }
  // a place on the net (column k + u, row j + w) and its frame, blended from the four points round it: into `to`, and this.fr
  at(P, F, k, u, j, w, to) {
    const k1 = (k + 1) % COLS, j1 = Math.min(j + 1, this.net.rows - 1), c = [[j * COLS + k, (1 - u) * (1 - w)], [j * COLS + k1, u * (1 - w)], [j1 * COLS + k, (1 - u) * w], [j1 * COLS + k1, u * w]], fr = (this.fr ||= new Float32Array(9));
    to.set(0, 0, 0); fr.fill(0); for (const [i, s] of c) { to.x += P[i * 3] * s; to.y += P[i * 3 + 1] * s; to.z += P[i * 3 + 2] * s; for (let q = 0; q < 9; q++) fr[q] += F[i * 9 + q] * s; }
    for (let q = 0; q < 9; q += 3) { const l = Math.hypot(fr[q], fr[q + 1], fr[q + 2]) || 1; fr[q] /= l; fr[q + 1] /= l; fr[q + 2] /= l; }
    return to;
  }
  // how far a link from (x, y, z) at angle a in column k goes into the legs, the boots and the floor (0: it is clear of them)
  clear(W, x, y, z, k, a, l, d0 = 0.1, look = l) { // d0: how far down the garment the link starts; look: how far on the cloth carries straight (stiff cloth)
    const th = (k / COLS) * TAU, ex = Math.sin(th), ez = Math.cos(th), s = Math.sin(a), c = Math.cos(a), dx = ex * s, dy = -c, dz = ez * s, extra = this.air + W.more + this.thick; let deep = 0;
    for (let e = l * 0.5; e <= look + 1e-6; e += l * 0.5) {
      const g = clamp((d0 + e) / WAIST, 0.35, 1), px = x + dx * e, py = y + dy * e, pz = z + dz * e, t = e >= look - 1e-6 ? 1 : 0;
      for (const C of W.caps) {
        const [ax, ay, az] = C.a, ux = C.b[0] - ax, uy = C.b[1] - ay, uz = C.b[2] - az, L2 = ux * ux + uy * uy + uz * uz, q = L2 > 1e-9 ? clamp(((px - ax) * ux + (py - ay) * uy + (pz - az) * uz) / L2, 0, 1) : 0, r = (C.ra + (C.rb - C.ra) * q) * (C.top ? g : 1) + extra;
        const d2 = (px - ax - ux * q) ** 2 + (py - ay - uy * q) ** 2 + (pz - az - uz * q) ** 2; if (d2 < r * r) deep += r - Math.sqrt(d2);
      }
      const f = W.floor; if (f && t === 1) { const e = (px - f.x) * f.nx + (py - f.y) * f.ny + (pz - f.z) * f.nz - 0.012; if (e < 0) deep -= e; }
    }
    return deep;
  }
  // the least angle from a, swinging out, at which the link is clear
  outFrom(W, x, y, z, k, a, l, d0, look) { // (where nothing is clear, as when a boot is up at the waist: where it goes in least)
    let d = this.clear(W, x, y, z, k, a, l, d0, look); if (!d) return a;
    let lo = a, hi = a, best = a, least = d;
    while (hi < HIGH) { lo = hi; hi = Math.min(HIGH, hi + 0.14); d = this.clear(W, x, y, z, k, hi, l, d0, look); if (!d) break; if (d < least - 1e-4) { least = d; best = hi; } }
    if (d) return Math.min(best, Math.max(a, BEND)); // lying on it is as good as it gets: standing further up off it only looks wrong
    for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; if (!this.clear(W, x, y, z, k, m, l, d0, look)) hi = m; else lo = m; }
    return hi;
  }
  update(dt, W) {
    if (!this.mesh.visible) { this.was = false; return; }
    const { rows, rest } = this.net, P = this.pos, fresh = !this.was || W.jump; this.was = true;
    if (fresh) P.set(rest);
    // The knee can rise above the seam itself. Slide the corresponding
    // portion of the waist up before solving the links that hang from it.
    for (let k = 0; k < COLS; k++) P[k * 3 + 1] = HINGE + W.knees[k];
    const Y = this.mesh.geometry.attributes.position.array, waist = this.waist;
    for (let i = 0; i < waist.length; i += 4) {
      const v = waist[i], k = waist[i + 1], t = waist[i + 2];
      Y[v] = this.p0[v] + (W.knees[k] * (1 - t) + W.knees[(k + 1) % COLS] * t) * waist[i + 3];
    }
    // gravity as the body has it: how the garment's straight down has turned
    for (let j = 0; j < rows - 1; j++) {
      for (let k = 0; k < COLS; k++) { // where each link would hang by itself: its cut, turned towards gravity, blown by the air, and carried on from a lifted link above
        const i = j * COLS + k, th = (k / COLS) * TAU, ex = Math.sin(th), ez = Math.cos(th), a0 = this.rest[i];
        // gravity as far as it lies in the column's plane: a column that gravity crosses side-on (her side, when she is on all fours) keeps its cut
        const gr = W.down.x * ex + W.down.z * ez, gy = W.down.y, m = Math.hypot(gr, gy); let a = a0 + Math.min(1, this.hang[j] * m) * wrapAngle(Math.atan2(gr, -gy) - a0);
        a += AIR * (W.wind.x * ex + W.wind.z * ez + Math.max(0, W.wind.y) * 0.8) / Math.max(0.3, Math.cos(a) + 1);
        if (j) { const up = i - COLS; a += (this.ang[up] - this.freeUp[k]) * this.keep[j]; }
        this.free[k] = clamp(a, this.inner[i], HIGH);
        const at = (j * COLS + k) * 3, look = Math.max(this.len[i], Math.min(STIFF, this.long - this.down[j]));
        let need = this.outFrom(W, P[at], P[at + 1], P[at + 2], k, this.free[k], this.len[i], this.down[j], look);
        if (need > BEND && look > this.len[i]) need = Math.min(need, Math.max(BEND, this.outFrom(W, P[at], P[at + 1], P[at + 2], k, this.free[k], this.len[i], this.down[j], this.len[i]))); // something big close under the cloth (a boot up behind her): it bends over it instead of standing up off it as one panel
        this.need[k] = need;
      }
      // a column pushed out takes the cloth either side out with it: no column stands out more than SLOPE above its neighbour
      const Nd = this.need; for (let n = 0; n < 2; n++) { for (let k = 0; k < COLS; k++) Nd[k] = Math.max(Nd[k], Nd[(k + COLS - 1) % COLS] - SLOPE); for (let k = COLS - 1; k >= 0; k--) Nd[k] = Math.max(Nd[k], Nd[(k + 1) % COLS] - SLOPE); }
      for (let k = 0; k < COLS; k++) this.lift[k] = this.need[k] - this.free[k];
      // cloth spans a gap between two things that lift it (the front of a skirt over both knees) instead of dipping into it
      const L = this.lift, G = (this.span ||= new Float32Array(COLS)); for (let k = 0; k < COLS; k++) { let l = 0, r = 0; for (let n = 1; n <= SPAN; n++) { l = Math.max(l, L[(k + COLS - n) % COLS]); r = Math.max(r, L[(k + n) % COLS]); } G[k] = Math.max(L[k], Math.min(l, r)); }
      L.set(G);
      for (let n = 0; n < 3; n++) for (let k = 0; k < COLS; k++) this.lift[k] = Math.max(this.lift[k], TENT * 0.5 * (this.lift[(k + COLS - 1) % COLS] + this.lift[(k + 1) % COLS]));
      const freeUp = (this.freeUp ||= new Float32Array(COLS)), o = j * COLS, A = this.ang, V = this.vel, D = (this.dev ||= new Float32Array(COLS)), U = (this.dvel ||= new Float32Array(COLS));
      for (let k = 0; k < COLS; k++) {
        const i = o + k, want = this.free[k] + this.lift[k];
        if (fresh) { A[i] = want; V[i] = 0; }
        else for (let n = 0, h = dt / 2; n < 2; n++) { V[i] += (SPRING * (want - A[i]) - 2 * Math.sqrt(SPRING) * SWAY * V[i]) * h; A[i] += V[i] * h; }
      }
      // the cloth between columns holds them together: each moves a little with its neighbours (no column flaps on its own)
      if (!fresh) {
        for (let k = 0; k < COLS; k++) { D[k] = A[o + k] - this.free[k]; U[k] = V[o + k]; }
        for (let k = 0; k < COLS; k++) { const l = (k + COLS - 1) % COLS, r = (k + 1) % COLS; A[o + k] = this.free[k] + D[k] + WEAVE * (0.5 * (D[l] + D[r]) - D[k]); V[o + k] = U[k] + WEAVE * (0.5 * (U[l] + U[r]) - U[k]); }
      }
      for (let k = 0; k < COLS; k++) {
        const i = o + k, at = i * 3;
        if (A[i] < this.need[k]) { A[i] = this.need[k]; if (V[i] < 0) V[i] = 0; } // never into a leg
        A[i] = clamp(A[i], this.inner[i], HIGH);
        freeUp[k] = this.free[k];
        const th = (k / COLS) * TAU, a = A[i], l = this.len[i], b = at + COLS * 3;
        P[b] = P[at] + Math.sin(th) * Math.sin(a) * l; P[b + 1] = P[at + 1] - Math.cos(a) * l; P[b + 2] = P[at + 2] + Math.cos(th) * Math.sin(a) * l;
      }
    }
    this.shape();
    // A deep fold can bring a panel against the floor nearly edge-on.
    // The links swing only radially, so settle the actual cloth surface
    // onto the contact plane where that swing cannot clear the ground.
    if (W.floor) {
      const { x, y, z, nx, ny, nz } = W.floor, pos = this.mesh.geometry.attributes.position.array;
      for (let i = 0; i < this.bind.length; i += 11) {
        const v = this.bind[i] * 3;
        const depth = (x - pos[v]) * nx + (y - this.y0 - pos[v + 1]) * ny + (z - pos[v + 2]) * nz + 0.003;
        if (depth > 0) {
          pos[v] += depth * nx; pos[v + 1] += depth * ny; pos[v + 2] += depth * nz;
        }
      }
    }
  }
  shape() { // the garment's points follow the net
    const { rows } = this.net, F = this.F; frames(this.pos, rows, F);
    const A = this.mesh.geometry.attributes, Pp = A.position.array, Nn = A.normal.array, b = this.bind, y0 = this.y0, C = (this.mid ||= new Float32Array(rows * 3)), P = this.pos;
    C.fill(0); for (let j = 0; j < rows; j++) for (let k = 0; k < COLS; k++) for (let q = 0; q < 3; q++) C[j * 3 + q] += P[(j * COLS + k) * 3 + q] / COLS; // the middle of each row
    for (let i = 0; i < b.length; i += 11) {
      if (b[i + 1] < 0) {
        const v = b[i] * 3, j = b[i + 3], w = b[i + 4], j1 = Math.min(j + 1, rows - 1), L = this.at(P, F, -1 - b[i + 1], b[i + 2], j, w, _a), s = b[i + 5];
        for (let q = 0; q < 3; q++) { const m = C[j * 3 + q] * (1 - w) + C[j1 * 3 + q] * w; Pp[v + q] = m + s * (L.getComponent(q) - m); }
        Pp[v + 1] += b[i + 6] - y0; Nn[v] = b[i + 8]; Nn[v + 1] = b[i + 9]; Nn[v + 2] = b[i + 10]; continue;
      }
      const v = b[i] * 3, L = this.at(this.pos, F, b[i + 1], b[i + 2], b[i + 3], b[i + 4], _a), f = this.fr, ot = b[i + 5], od = b[i + 6], on = b[i + 7], nt = b[i + 8], nd = b[i + 9], nn = b[i + 10];
      Pp[v] = L.x + ot * f[0] + od * f[3] + on * f[6]; Pp[v + 1] = L.y - y0 + ot * f[1] + od * f[4] + on * f[7]; Pp[v + 2] = L.z + ot * f[2] + od * f[5] + on * f[8];
      Nn[v] = nt * f[0] + nd * f[3] + nn * f[6]; Nn[v + 1] = nt * f[1] + nd * f[4] + nn * f[7]; Nn[v + 2] = nt * f[2] + nd * f[5] + nn * f[8];
    }
    A.position.needsUpdate = A.normal.needsUpdate = true;
  }
}

// ---- the body the cloth hangs on, gathered once a frame for every garment on it (all in the hips' own space: torso / S)
const pt = (o, s) => [o.x / s, o.y / s, o.z / s];
export class Body {
  constructor(pm, S, fit) { this.pm = pm; this.S = S; this.fit = fit; this.M = new THREE.Matrix4(); this.M0 = null; this.caps = null; this.root0 = new V3(); this.more = 0; }
  // the legs: a chain of capsules from the hip to the ankle, and the boot; each capsule moves from last frame's place to this one's
  legs() {
    const pm = this.pm, S = this.S, { leg, boot } = this.fit, q = _q.copy(pm.torso.quaternion).invert(), out = [];
    const toHips = (v, hip) => v.applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(q);
    for (let i = 0; i < 2; i++) {
      const limb = pm.limbs.leg[i], hip = pm.legs[i], n = limb.cy.length - 1, chain = [];
      for (const t of [0.3, 0.55, 0.8, 1]) { const j = Math.round(t * n); chain.push(pt(toHips(_a.set(0, limb.cy[j], limb.cz[j]), hip), S)); }
      const toe = pt(toHips(_a.set(0, -0.03 * S, 0.09 * S).applyQuaternion(limb.end.quaternion).add(limb.end.position), hip), S);
      const heel = pt(toHips(_a.set(0, -0.01 * S, -0.06 * S).applyQuaternion(limb.end.quaternion).add(limb.end.position), hip), S);
      for (let c = 0; c < chain.length - 1; c++) out.push({ a: chain[c], b: chain[c + 1], ra: leg[c], rb: leg[c + 1], top: c === 0 }); // top: the thigh, which goes in under the hips
      out.push({ a: heel, b: toe, ra: boot, rb: boot * 0.92, boot: true });
    }
    return out;
  }
  frame(dt, p) {
    const pm = this.pm, S = this.S; pm.torso.updateWorldMatrix(true, false);
    this.M.copy(pm.torso.matrixWorld).multiply(_n.makeScale(S, S, S)); const inv = _m.copy(this.M).invert();
    const caps = this.legs(), was = this.caps; this.caps = caps;
    for (let c = 0; c < caps.length; c++) { const o = caps[c], w = was?.[c]; o.a1 = o.a; o.b1 = o.b; o.a0 = w ? w.a1 : o.a; o.b0 = w ? w.b1 : o.b; }
    const root = pm.root.getWorldPosition(new V3()), jump = !this.M0 || dt > 0.2 || root.distanceTo(this.root0) > Math.max(1, 60 * dt) * (pm.growScale || 1); // (moved further than anyone runs in a frame: put there, not moved)
    const W = { caps, body: this.fit.body, more: this.more, jump, moved: !!this.M0 && !jump, carry: new THREE.Matrix4(), down: new V3(), wind: new V3(), floor: null };
    // Project each raised knee into the columns it supports. When the leg
    // folds up alongside it, the shin and heel support the panel too.
    const knees = W.knees = (this.knees ||= new Float32Array(COLS));
    const target = (this.target ||= new Float32Array(COLS));
    target.fill(0);
    let folded = 0;
    for (const c of caps) if (c.top) folded = Math.max(folded, clamp((c.b[1] + c.rb - HINGE + 0.04) / 0.07, 0, 1));
    for (const c of caps) {
      const [x, y, z] = c.boot ? c.a : c.b, r = Math.hypot(x, z);
      const h = y + (c.boot ? c.ra : c.rb) - HINGE;
      const lift = clamp(h + (c.top ? 0.035 : 0.05), 0, 0.206)
        * clamp((r - 0.08) / 0.08, 0, 1) * (c.top ? 1 : folded);
      if (!lift) continue;
      const angle = Math.atan2(x, z);
      for (let k = 0; k < COLS; k++) {
        const edge = Math.max(0, Math.abs(wrapAngle(k * TAU / COLS - angle)) - 0.3);
        target[k] = Math.max(target[k], lift * Math.exp(-0.95 * edge * edge));
      }
    }
    const release = Math.exp(-dt * 6);
    for (let k = 0; k < COLS; k++) knees[k] = jump ? target[k] : Math.max(target[k], knees[k] * release);
    if (W.moved) W.carry.copy(inv).multiply(this.M0); // last frame's place in the hips' space, to this frame's
    // down as the cloth feels it: gravity (as the hero has it: it may point anywhere) less how the hips speed up. Standing still it is 1 long; in the air,
    // falling with her, it is about 0 and the cloth keeps its cut; landing, stopping and turning swing it the other way
    const up = _b.set(0, 1, 0).transformDirection(pm.root.matrixWorld), hips = _a.setFromMatrixPosition(pm.torso.matrixWorld), g = (p?.vel && !p.grounded && p.vel.dot(up) > 0 ? p._t?.gravityUp : p?._t?.gravityDown) || 62;
    // (the whole hero's speeding up and the hips' own swing about her, as in a flip, apart: a snatch down faster than she falls, as in a
    // ground pound, only floats the cloth up a little (RISE) instead of turning it inside out, while a flip still flings it out from her middle)
    if (!this.M0 || jump || !(dt > 0)) { this.v0 = this.r0 = null; this.acc = new V3(); this.accR = new V3(); }
    else {
      const k = 1 - Math.exp(-dt / FEEL), v = hips.clone().sub(this.h0).divideScalar(dt), w = root.clone().sub(this.root0).divideScalar(dt);
      if (this.v0) { this.acc.lerp(v.clone().sub(this.v0).divideScalar(dt), k); this.accR.lerp(w.clone().sub(this.r0).divideScalar(dt), k); }
      this.v0 = v; this.r0 = w;
    }
    this.h0 = (this.h0 || new V3()).copy(hips);
    W.down.copy(up).negate().addScaledVector(this.accR, -1 / g); const rise = W.down.dot(up); if (rise > RISE) W.down.addScaledVector(up, RISE - rise);
    W.down.addScaledVector(_c.copy(this.acc).sub(this.accR), -1 / g); const pull = Math.min(MOST, W.down.length()); W.down.transformDirection(inv).multiplyScalar(pull);
    if (W.moved && dt > 0) { const v = _a.copy(root).sub(this.root0).divideScalar(dt); W.wind.copy(v).negate().transformDirection(inv).multiplyScalar(v.length() / this.S / (pm.growScale || 1)); } // the air goes past as she moves
    if (p?.grounded) { const f = pm.root.getWorldPosition(_a).applyMatrix4(inv), nrm = up.clone().transformDirection(inv); W.floor = { x: f.x, y: f.y, z: f.z, nx: nrm.x, ny: nrm.y, nz: nrm.z }; }
    this.M0 = (this.M0 || new THREE.Matrix4()).copy(this.M); this.root0.copy(root); this._lastW = W;
    return W;
  }
}

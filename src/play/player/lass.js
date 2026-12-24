// Lass: Lad's friend, on Lad's own skeleton. The same head, face, arms, boots and moves; these are the only things that differ:
//   her hair    a full fringe and long hair to the middle of her back (hairParts), which hangs and swings (Fall)
//   her body    Lad's bean with a waist, hips and a soft bust (figure)
//   her skirt   in the colour of his shorts, with the same shorts and light tights under it (skirt), lifted by her legs (Drape)
// ladkit.js builds her when the model says `who: 'lass'`; ladwear.js passes every garment through the same figure, so one set of clothes fits both.
import * as THREE from 'three';
import { onHead } from './ladHair.js';

const V3 = THREE.Vector3, RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- her body: Lad's bean with a narrower waist than hips and a soft, simple bust. y is measured from the hips, in the model's own units
const WAIST = 0.125, NIP = 0.33, CHEST = 0.05, BUST = [0.23, 0.092, 0.05]; // the bust: height, spread, depth
const nip = (y) => { const up = step(WAIST, 0.25, y); return 1 - NIP * step(0.01, WAIST, y) * (1 - up) - CHEST * up; };
const back = (y) => 1 - 0.2 * step(-0.06, 0.06, y) * (1 - step(0.24, 0.38, y)); // a slimmer small of the back
const bust = (x, y, z) => { const r = Math.hypot(x, z) || 1, f = z / r; return f <= 0 ? 0 : BUST[2] * Math.exp(-(((y - BUST[0]) / BUST[1]) ** 2)) * step(0, 1, f); };
export const SLIM = { arm: 0.86, hand: 0.92, foot: 0.9 }; // her sleeves, mittens and boots beside his; every garment for them follows
export const TAILS = 0.45; // her scarf's ends are short enough to stay under her hair
export const TIGHTS = 0xfff3e2; // between the skirt and her boots
export function figure(geo, y0 = 0) { // fits any shape round the body to hers; y0 = how far its origin is above the hips
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = nip(y + y0); p.setXYZ(i, x * k, y, z * k * (z < 0 ? back(y + y0) : 1) + bust(x, y + y0, z)); }
  p.needsUpdate = true; geo.computeVertexNormals(); return seam(geo);
}
// points that share a place share a normal too, unless they face different ways
function seam(g) {
  const p = g.attributes.position, n = g.attributes.normal, at = new Map(), a = new V3(), b = new V3();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2e4)).join(); (at.get(k) || at.set(k, []).get(k)).push(i); }
  const src = n.clone(); for (const l of at.values()) if (l.length > 1) for (const i of l) { a.fromBufferAttribute(src, i); const s = new V3(); for (const j of l) { b.fromBufferAttribute(src, j); if (a.dot(b) > 0.3) s.add(b); } s.normalize(); n.setXYZ(i, s.x, s.y, s.z); }
  return g;
}
function mesh(pos, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }

// ---- her skirt: short and flared. It starts under the hem of her sweater, ends above the boots, and has an inside. Origin at the hips
const BELL = [[0.045, 0.215], [0.02, 0.242], [-0.02, 0.276], [-0.06, 0.306], [-0.095, 0.326], [-0.105, 0.318], [-0.08, 0.298], [-0.02, 0.255], [0.02, 0.225]];
export function skirt(seg = 20) {
  const pos = [], idx = [], W = BELL.length;
  for (let i = 0; i <= seg; i++) { const a = (i % seg) / seg * Math.PI * 2; for (const [y, r] of BELL) pos.push(Math.sin(a) * r, y, Math.cos(a) * r * (Math.cos(a) < 0 ? 0.78 + 0.11 * step(0.02, -0.05, y) : 0.95)); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  return seam(mesh(pos, idx));
}

// does this garment (its origin y0 above the hips) hang open below the hips, like a coat or a skirt?
export function hangs(geo, y0) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) + y0 < -0.07 && Math.hypot(p.getX(i), p.getZ(i)) > 0.26) return true; return false; }

// ---- her hair, in the head's own space like Lad's. The hem: [degrees from the nape, height, how far the lock's edge stands off].
// Two entries at one angle are a step: the edge of one lock lying over the next. Above HANG it follows the skull, below it falls.
const HANG = -0.03, FRINGE = [ // parted on her left, with three broad locks swept over to the right
  [122, 0.0], [128, 0.025], [134, 0.052], [140, 0.078], [146, 0.095], [152, 0.112], [158, 0.135], [163, 0.162], [166, 0.19, -0.01],
  [166, 0.172, 0.065], [170, 0.14, 0.06], [175, 0.115, 0.05], [180, 0.104, 0.04], [185, 0.108, 0.025], [190, 0.125, 0.005], [194, 0.15, -0.01],
  [194, 0.135, 0.06], [199, 0.113, 0.055], [204, 0.1, 0.045], [209, 0.095, 0.025], [214, 0.105, -0.01],
  [214, 0.09, 0.055], [219, 0.055, 0.05], [225, 0.015, 0.045], [231, -0.015, 0.03], [238, -0.03],
];
const BACK = [ // the back and sides in layers, each lock ending in its own round tip and lying over the one behind it
  [0, -0.6], [9, -0.59], [17, -0.525, -0.005], [17, -0.5, 0.08], [24, -0.56, 0.06], [33, -0.58, 0.02], [44, -0.55], [53, -0.46, -0.005],
  [53, -0.44, 0.08], [60, -0.495, 0.06], [69, -0.515, 0.02], [78, -0.48], [86, -0.39, -0.005], [86, -0.37, 0.08], [93, -0.42, 0.05], [102, -0.43, 0.02], [112, -0.385], [118, -0.32], [122, -0.25]];
const HEM = [...FRINGE.filter(([a]) => a >= 180).map(([a, ...h]) => [a - 360, ...h]), ...BACK.map(([a, y, l]) => [-a, y, l]).reverse(), ...BACK.slice(1), ...FRINGE.filter(([a]) => a <= 180)];
const ROWS = [[0.13, 1.075], [0.27, 1.09], [0.41, 1.1], [0.55, 1.105], [0.68, 1.105], [0.8, 1.105], [0.91, 1.095], [1, 1.05]], IN = 3;
const wide = (y) => 1 + 0.06 * step(0.02, -0.2, y) - 0.2 * step(-0.26, -0.47, y) + 0.1 * step(-0.46, -0.58, y); // full by the cheeks, drawn in at the neck, the ends turning out
// each lock is round: it swells between the two valleys beside it
const LOCKS = [-122, -86, -53, -17, 17, 53, 86, 122];
const swell = (a, y) => { const i = LOCKS.findIndex((b) => a < b); return i < 1 ? 0 : 0.105 * Math.sin((a - LOCKS[i - 1]) / (LOCKS[i] - LOCKS[i - 1]) * Math.PI) * step(0.3, -0.12, y); };
function shell(pressed, low = -0.03) { // pressed: flat against the head down to the height `low`
  const pos = [0, 0.37 * (pressed ? 1.03 : 1.07), 0], idx = [], W = ROWS.length + IN, R = 0.37;
  const at = (a, y, o) => { const out = o > 1 ? o + swell(a, y) * (o - 1) * 10 : o; if (y >= HANG) return onHead(a, y, out); const p = onHead(a, HANG, out), k = wide(y); return p.set(p.x * k, y, p.z * k); };
  const column = ([a, hem, lift = 0]) => {
    const flatFrom = low + 0.15 * step(118, 150, Math.abs(a)); // the fringe keeps its shape below the brim
    const top = Math.acos(Math.max(hem, HANG) / R) * R, len = top + Math.max(0, HANG - hem);
    const put = (p) => pos.push(p.x, p.y, p.z);
    for (const [t, out] of ROWS) {
      const s = t * len, y = s <= top + 1e-9 ? R * Math.cos(s / R) : HANG - (s - top), flat = pressed ? clamp((y - flatFrom) / 0.08, 0, 1) : 0, o = out + lift * clamp((t - 0.35) / 0.45, 0, 1);
      put(at(a, y, o * (1 - flat) + Math.min(o, 1.032) * flat));
    }
    const o = ROWS[ROWS.length - 1][1]; // the underside: in from the hem, then up to the skull
    put(at(a, hem + 0.004, o - 0.05)); put(at(a, Math.max(-0.29, hem + 0.008), 0.985 - 0.4 * step(-0.05, -0.25, hem))); put(onHead(a, Math.max(hem + 0.012, -0.24), 0.95));
  };
  const strip = (a, b, top) => { if (top) idx.push(0, b, a); for (let j = 0; j < W - 1; j++) idx.push(a + j, b + j, b + j + 1, a + j, b + j + 1, a + j + 1); };
  let prev = 0;
  HEM.forEach((h, i) => {
    const n = pos.length / 3; column(h);
    if (i && HEM[i - 1][0] === h[0]) { const e = pos.length / 3; column(HEM[i - 1]); column(h); strip(e, e + W, false); } else if (i) strip(prev, n, true);
    prev = n;
  });
  const g = mesh(pos, idx), n = g.attributes.normal, s = new V3(), u = new V3(); // the first and last columns meet over the nose
  for (let j = 0; j < W; j++) { s.fromBufferAttribute(n, 1 + j).add(u.fromBufferAttribute(n, prev + j)).normalize(); n.setXYZ(1 + j, s.x, s.y, s.z); n.setXYZ(prev + j, s.x, s.y, s.z); }
  return g;
}
// The fringe lies close enough to go under every hat, so she has 'loose' (bare head), 'pressed' (any hat)
// and 'tucked' (a helmet that comes down over the ears)
export function lassHair(lock) { // lock(points, width, thickness): the same plump locks as Lad's fringe
  const L = (w, th, ...p) => lock(p.map((c) => new V3(...c)), w, th);
  // two locks frame her face and turn in under the cheeks (under a hat they start below its rim); three more are her bangs, swept over from the parting
  const side = (hat) => [-1, 1].map((s) => L(0.13, 0.075, hat ? [s * 0.34, 0.05, 0.12] : [s * 0.33, 0.2, 0.12], [s * (hat ? 0.415 : 0.445), hat ? -0.05 : 0, 0.17], [s * 0.44, -0.16, 0.17], [s * 0.35, -0.33, 0.18]));
  const bangs = [L(0.15, 0.06, [0.13, 0.33, 0.15], [0.03, 0.272, 0.32], [-0.17, 0.11, 0.41]), L(0.14, 0.055, [0.08, 0.34, 0.13], [-0.15, 0.265, 0.29], [-0.35, 0.075, 0.28]), L(0.13, 0.055, [0.14, 0.335, 0.14], [0.235, 0.255, 0.26], [0.365, 0.07, 0.25])];
  return [{ part: 'loose', geo: join([shell(false), ...side()]) }, { part: 'pressed', geo: join([shell(true), ...side(true)]) }, { part: 'tucked', geo: shell(true, -0.24) }, { part: 'fringe', geo: join(bangs) }];
}
function join(list) {
  const out = new THREE.BufferGeometry(), idx = []; let n = 0;
  for (const g of list) { for (const i of g.index.array) idx.push(i + n); n += g.attributes.position.count; }
  for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(n * size); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, size)); }
  out.setIndex(idx); for (const g of list) g.dispose(); return out;
}

// ---- what hangs from her. Both bend their own points and only when something moved, like Lad's sleeves (ladrig.js)
class Soft {
  constructor(m, reach) {
    this.mesh = m; const g = m.geometry; this.p = Float32Array.from(g.attributes.position.array); this.n = Float32Array.from(g.attributes.normal.array);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage); g.computeBoundingSphere(); g.boundingSphere.radius *= reach; g.boundingBox = new THREE.Box3().setFromCenterAndSize(g.boundingSphere.center, new V3().setScalar(g.boundingSphere.radius * 2)); m.userData.noBatch = true;
  }
  done() { const a = this.mesh.geometry.attributes; a.position.needsUpdate = a.normal.needsUpdate = true; }
}
// long hair turns about the nape: x lifts it away from the back, z swings it sideways
const PIV_Y = -0.1, PIV_Z = -0.2;
export class Fall extends Soft {
  constructor(m) { super(m, 1.5); this.x = this.z = 0; }
  set(x, z) {
    if (Math.abs(x - this.x) < 2e-3 && Math.abs(z - this.z) < 2e-3) return; this.x = x; this.z = z;
    const { p, n } = this, P = this.mesh.geometry.attributes.position.array, N = this.mesh.geometry.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      const w = step(PIV_Y + 0.08, PIV_Y - 0.5, p[i + 1]) * step(0.16, -0.2, p[i + 2]), a = x * w, b = z * w, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const y = p[i + 1] - PIV_Y, q = p[i + 2] - PIV_Z, y1 = y * ca - q * sa, z1 = y * sa + q * ca; P[i] = p[i] * cb - y1 * sb; P[i + 1] = p[i] * sb + y1 * cb + PIV_Y; P[i + 2] = z1 + PIV_Z;
      const ny = n[i + 1] * ca - n[i + 2] * sa; N[i] = n[i] * cb - ny * sb; N[i + 1] = n[i] * sb + ny * cb; N[i + 2] = n[i + 1] * sa + n[i + 2] * ca;
    }
    this.done();
  }
}
// a skirt, a coat or a robe hangs from the hips and opens wherever a leg pushes it. lift[i]: the angle at each of BINS directions round her
const BINS = 24;
export class Drape extends Soft {
  constructor(m, y0 = 0) { super(m, 1.5); this.y0 = y0; this.was = new Float32Array(BINS + 6); this.long = 0; for (let i = 1; i < this.p.length; i += 3) this.long = Math.max(this.long, HINGE - y0 - this.p[i]); }
  set(lift) { // the angles, then where the tops of the two boots are: cloth never passes through them
    let moved = false; for (let i = 0; i < BINS + 6; i++) if (Math.abs(lift[i] - this.was[i]) > 3e-3) moved = true; if (!moved) return; this.was.set(lift);
    const { p, n } = this, P = this.mesh.geometry.attributes.position.array, N = this.mesh.geometry.attributes.normal.array, top = HINGE - this.y0;
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1] - top; if (y >= 0) { P[i] = p[i]; P[i + 1] = p[i + 1]; P[i + 2] = p[i + 2]; N[i] = n[i]; N[i + 1] = n[i + 1]; N[i + 2] = n[i + 2]; continue; }
      const r = Math.hypot(p[i], p[i + 2]) || 1e-6, dx = p[i] / r, dz = p[i + 2] / r, f = (Math.atan2(dx, dz) / (Math.PI * 2) + 1) * BINS, k = Math.floor(f), u = f - k;
      const a = (lift[k % BINS] * (1 - u) + lift[(k + 1) % BINS] * u) * step(0, -0.09, y), c = Math.cos(a), s = Math.sin(a), q = r - HINGE_R, out = HINGE_R + q * c - y * s;
      P[i] = dx * out; P[i + 2] = dz * out; P[i + 1] = top + y * c + q * s;
      const nr = n[i] * dx + n[i + 2] * dz, tx = n[i] - nr * dx, tz = n[i + 2] - nr * dz, r1 = nr * c - n[i + 1] * s; N[i] = tx + r1 * dx; N[i + 2] = tz + r1 * dz; N[i + 1] = n[i + 1] * c + nr * s;
      for (let b = BINS; b < BINS + 6; b += 3) {
        const ex = P[i] - lift[b], ey = P[i + 1] + this.y0 - lift[b + 1], ez = P[i + 2] - lift[b + 2], d = ex * ex + ey * ey + ez * ez; if (d >= SHAFT * SHAFT) continue;
        const e = ex * dx + ez * dz, go = (Math.sqrt(e * e + SHAFT * SHAFT - d) - e) * step(0.01, -0.02, y) * (1 - step(0.32, 0.36, Math.hypot(lift[b], lift[b + 2])) * step(-0.07, -0.03, lift[b + 1])); P[i] += dx * go; P[i + 2] += dz * go; // straight out from her middle
      }
    }
    this.done();
  }
}
const SHAFT = 0.17; // a boot's top and a little air
const HINGE = 0.035, HINGE_R = 0.225, REST = Math.atan2(0.326 - HINGE_R, 0.1 + HINGE); // how far the bell stands out by itself

const _q = new THREE.Quaternion(), _a = new V3();
// moves her hair and whatever hangs from her hips; PlayerModel calls it once a frame when the pose is final
export class LassCloth {
  constructor(pm, S) { this.pm = pm; this.S = S; this.falls = []; this.drapes = []; this.lift = new Float32Array(BINS + 6).fill(-9, BINS); this.x = this.vx = this.z = this.vz = this.open = 0; }
  hang(m, y0 = 0) { const d = new Drape(m, y0); d.set(this.lift); this.drapes.push(d); return () => { this.drapes = this.drapes.filter((o) => o !== d); }; }
  update(dt, p, flutter) {
    const pm = this.pm, C = pm.cur, t = pm.time; dt = Math.min(dt, 1 / 30);
    // hair: it hangs down when she leans, never through her back, streams behind her at speed and lags when she turns
    const fall = clamp(-p.vel.y / 16, 0, 1), still = p.state === 'dead' ? 0 : 1;
    const want = clamp(Math.max(-C.headX, still * (flutter * 0.42 + fall * 0.5 + Math.sin(t * (4 + flutter * 7)) * (0.012 + 0.07 * flutter))), -0.12, 0.85), side = clamp(-(pm.yawRate || 0) * 0.05, -0.4, 0.4) - C.torsoZ * 0.8;
    for (let n = 2; n--;) { const h = dt / 2; this.vx += ((want - this.x) * 150 - this.vx * 15) * h; this.x += this.vx * h; this.vz += ((side - this.z) * 110 - this.vz * 11) * h; this.z += this.vz * h; }
    for (const f of this.falls) if (f.mesh.visible) f.set(this.x, this.z);
    pm.scarfTail.rotation.x = Math.min(pm.scarfTail.rotation.x, Math.max(0.1, this.x * 0.55 + C.headX)); // the scarf's ends stay under her hair
    // skirt: each direction opens as far as the nearer thigh, knee and boot top need
    if (!this.drapes.length) return;
    this.open += ((p.isSpinning ? 0.4 : fall * 0.3 + flutter * 0.05) - this.open) * (1 - Math.exp(-dt / 0.07));
    const L = this.lift, S = this.S; let long = 0; for (const d of this.drapes) if (d.mesh.visible) long = Math.max(long, d.long); _q.copy(pm.torso.quaternion).invert(); _a.set(0, -1, 0).applyQuaternion(_q);
    for (let b = 0; b < BINS; b++) { const g = b / BINS * Math.PI * 2; L[b] = this.open + clamp((_a.x * Math.sin(g) + _a.z * Math.cos(g)) * 0.8, -0.4, 0.5); } // leaning over, it still hangs down
    for (let i = 0; i < 2; i++) {
      const limb = pm.limbs.leg[i], hip = pm.legs[i];
      _a.set(0, 0.015 * S, 0.03 * S).applyQuaternion(limb.end.quaternion).add(limb.end.position).applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(_q).divideScalar(S).toArray(L, BINS + i * 3);
      for (const [at, fat] of [[0.4, 0.09], [0.75, 0.1], [1, 0.11], [2, 0.14], [3, 0.12]]) { // thigh, knee, ankle, the boot and its instep
        const j = Math.round(Math.min(1, at) * (limb.cy.length - 1)); if (at > 1) _a.set(0, -0.03 * S, (at > 2 ? 0.09 : 0.02) * S).applyQuaternion(limb.end.quaternion).add(limb.end.position); else _a.set(0, limb.cy[j], limb.cz[j]); _a.applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(_q).divideScalar(S);
        for (let b = 0; b < BINS; b++) {
          const g = b / BINS * Math.PI * 2, dx = Math.sin(g), dz = Math.cos(g), out = _a.x * dx + _a.z * dz, off = Math.abs(_a.x * dz - _a.z * dx), near = 1 - step(fat, fat * 2.4, off); if (near <= 0 || out < 0.02) continue;
          const u = out - HINGE_R, v = HINGE - _a.y, d = Math.hypot(u, v), w = near * (1 - step(long + 0.02, long + 0.14, d)), // a foot held out past the hem does not lift it
            need = Math.atan2(u, v) + Math.asin(Math.min(1, fat / Math.max(d, fat))) - REST;
          if (need * w > L[b]) L[b] = Math.min(1.35 + 0.2 * dz, need * w);
        }
      }
    }
    const a = L[0], z = L[BINS - 1]; let prev = z; for (let b = 0; b < BINS; b++) { const c = L[b], nx = b === BINS - 1 ? a : L[b + 1]; L[b] = Math.max(c, (prev + nx) / 2); prev = c; } // cloth stretches between two lifted places
    for (const d of this.drapes) if (d.mesh.visible) d.set(L);
  }
}

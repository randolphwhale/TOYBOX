// Lass: Lad's friend, on Lad's own skeleton. The same head, face, arms, boots and moves; these are the only things that differ:
//   her hair    a full fringe and long hair to the middle of her back (hairParts), which hangs and swings (Fall)
//   her body    Lad's bean with a waist, hips and a soft bust (figure)
//   her skirt   in the colour of his shorts, over bare legs and the plain black shorts everyone has on underneath (skirt), lifted by her legs (Drape)
// ladkit.js builds her when the model says `who: 'lass'`; ladwear.js passes every garment through the same figure, so one set of clothes fits both.
import * as THREE from 'three';
import { hatShell, quickShell, tuckHair } from '../../successor/models/wardrobe/fit.js';
import { onHead } from './ladHair.js';

const V3 = THREE.Vector3, RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- her body: Lad's bean with a narrower waist than hips and a soft, simple bust. y is measured from the hips, in the model's own units
const WAIST = 0.125, NIP = 0.34, CHEST = 0.05, LEAN = 0.92, BUST = [0.23, 0.092, 0.05]; // the bust: height, spread, depth
const nip = (y) => { const up = step(WAIST, 0.25, y); return LEAN * (1 - NIP * step(0.01, WAIST, y) * (1 - up) - CHEST * up); };
const back = (y) => 1 - 0.34 * step(-0.06, 0.08, y) * (1 - step(0.24, 0.38, y)); // a slimmer small of the back
const bust = (x, y, z) => { const r = Math.hypot(x, z) || 1, f = z / r; return f <= 0 ? 0 : BUST[2] * Math.exp(-(((y - BUST[0]) / BUST[1]) ** 2)) * step(0, 1, f); };
export const SLIM = { arm: 0.76, hand: 0.87, foot: 0.86 }; // her sleeves, mittens and boots beside his; every garment for them follows
export const TAILS = 0.45; // her scarf's ends are short enough to stay under her hair
export const UNDER = 0x2b2b36; // the shorts underneath
// Then a slice comes out of the middle of her: front and back (and her two sides) move towards each other, so each outline keeps its exact shape
export const CUT = { x: 0.013, front: 0.036, back: 0.032 };
const slice = (v, c, w) => v - Math.sign(v) * c * step(0, w, Math.abs(v)), held = (y) => 1 - step(0.3, 0.4, y); // none at her neck
const thin = (x, z, k = 1) => [slice(x, CUT.x * k, 0.09), slice(z, (z > 0 ? CUT.front : CUT.back) * k, 0.12)];
export function figure(geo, y0 = 0) { // fits any shape round the body to hers; y0 = how far its origin is above the hips
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = nip(y + y0); const [x1, z1] = thin(x * k, z * k * (z < 0 ? back(y + y0) : 1) + bust(x, y + y0, z), held(y + y0)); p.setXYZ(i, x1, y, z1); }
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
  for (let i = 0; i <= seg; i++) { const a = (i % seg) / seg * Math.PI * 2; for (const [y, r0] of BELL) { const r = r0 * LEAN, [x, z] = thin(Math.sin(a) * r, Math.cos(a) * r * (Math.cos(a) < 0 ? 0.66 + 0.21 * step(0.02, -0.06, y) : 0.95)); pos.push(x, y, z); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  return seam(mesh(pos, idx));
}

// a stocking or a trouser leg is narrower at the top on her, so that it stays inside a skirt or a waistband (y 0 = the hip)
export function slimLeg(geo) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - 0.36 * step(-0.12, 0, p.getY(i)); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } }

// cloth that bends needs points to bend at: every triangle below the hips is cut in four. Above them nothing moves, so no gap opens where the two meet
export function finer(geo, y0 = 0) {
  const A = geo.attributes, I = geo.index ? [...geo.index.array] : Array.from({ length: A.position.count }, (_, i) => i), low = (i) => A.position.getY(i) + y0 < HINGE, names = Object.keys(A), data = names.map((k) => [...A[k].array]), size = names.map((k) => A[k].itemSize), idx = [], made = new Map();
  const mid = (a, b) => { const key = a < b ? a + '_' + b : b + '_' + a; if (!made.has(key)) { made.set(key, data[0].length / size[0]); data.forEach((d, k) => { for (let c = 0; c < size[k]; c++) d.push((d[a * size[k] + c] + d[b * size[k] + c]) / 2); }); } return made.get(key); };
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = I.slice(t, t + 3); if (!low(a) && !low(b) && !low(c)) { idx.push(a, b, c); continue; } const p = mid(a, b), q = mid(b, c), o = mid(c, a); idx.push(a, p, o, p, b, q, o, q, c, p, q, o); }
  names.forEach((k, i) => geo.setAttribute(k, new THREE.Float32BufferAttribute(data[i], size[i]))); geo.setIndex(idx);
}

// does this garment (its origin y0 above the hips) hang open below the hips, like a coat or a skirt?
export function hangs(geo, y0) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) + y0 < -0.07 && Math.hypot(p.getX(i), p.getZ(i)) > 0.21) return true; return false; }

// ---- her hair, in the head's own space like Lad's. The hem: [degrees from the nape, height, how far the lock's edge stands off].
// Two entries at one angle are a step: the edge of one lock lying over the next. Above HANG it follows the skull, below it falls.
const HANG = -0.03, FRINGE = [ // parted over one eye: a sweep of two strands with round tips, and a soft curve at the other temple
  [122, 0.0], [128, 0.022], [134, 0.042], [140, 0.064], [146, 0.09], [151, 0.118], [156, 0.15],
  [156, 0.13, 0.05], [158, 0.112, 0.065], [161, 0.104, 0.08], [165, 0.105, 0.085], [169, 0.115, 0.08], [173, 0.132, 0.07],
  [173, 0.132, 0.085], [175, 0.118, 0.1], [177.5, 0.112, 0.108], [180, 0.115, 0.108], [184, 0.13, 0.1], [188, 0.15, 0.085], [193, 0.18, 0.055], [198, 0.212, 0.03], [203, 0.244],
  [206, 0.214, 0.015], [210, 0.168, 0.025], [214, 0.124, 0.03], [218, 0.088, 0.035], [222, 0.064, 0.04], [226, 0.05, 0.04], [230, 0.038, 0.03], [234, 0.018, 0.015], [238, -0.02],
];
const BACK = [ // the back and sides in layers, each lock ending in its own round tip and lying over the one behind it
  [0, -0.6], [9, -0.592], [17, -0.555, -0.005], [17, -0.53, 0.05], [24, -0.562, 0.04], [33, -0.572, 0.015], [44, -0.54], [53, -0.475, -0.005],
  [53, -0.45, 0.07], [60, -0.495, 0.06], [69, -0.515, 0.02], [78, -0.48], [86, -0.39, -0.005], [86, -0.37, 0.08], [93, -0.42, 0.05], [102, -0.43, 0.02], [112, -0.385], [118, -0.345], [122, -0.31]];
const HEM = [...FRINGE.filter(([a]) => a >= 180).map(([a, ...h]) => [a - 360, ...h]), ...BACK.map(([a, y, l]) => [-a, y, l]).reverse(), ...BACK.slice(1), ...FRINGE.filter(([a]) => a <= 180)];
const ROWS = [[0.13, 1.075], [0.27, 1.09], [0.41, 1.1], [0.55, 1.105], [0.68, 1.105], [0.8, 1.105], [0.91, 1.095], [1, 1.05]], IN = 3;
const wide = (y) => 1 + 0.06 * step(0.02, -0.2, y) - 0.2 * step(-0.26, -0.47, y) + 0.1 * step(-0.46, -0.58, y); // full by the cheeks, drawn in at the neck, the ends turning out
// each lock is round: it swells between the two valleys beside it
// (deep at the sides, half as deep at the back, and the bangs roll over her forehead)
const LOCKS = [-122, -86, -53, -17, 17, 53, 86, 122], BANGS = [122, 156, 173, 203, 217, 238], PART = 203;
const between = (list, a) => { const i = list.findIndex((b) => a < b); return i < 1 ? 0 : Math.sin((a - list[i - 1]) / (list[i] - list[i - 1]) * Math.PI); };
const isFront = (a) => Math.abs(a) > 122, full = (a) => (a < 0 ? a + 360 : a);
const swell = (a, y, pressed) => (isFront(a) ? (pressed ? 0.028 : 0.07) * Math.sqrt(between(BANGS, full(a))) * step(0.34, 0.2, y) : (0.05 + 0.055 * step(45, 62, Math.abs(a))) * between(LOCKS, a) * step(0.3, -0.12, y));
// the bangs spring from the parting: near the crown they lean towards it (s = how far down from the crown)
const lean = (a, s) => { if (!isFront(a)) return a; const f = full(a), k = Math.abs((f - PART) / ((f < PART ? 122 : 238) - PART)); return f + (f - PART) * (k ** 0.3 - 1) * (1 - step(0.2, 1, Math.min(1, s / 0.5))); };
function shell(pressed, low = -0.03) { // pressed: flat against the head down to the height `low`
  const pos = [0, 0.37 * (pressed ? 1.03 : 1.07), 0], idx = [], W = ROWS.length + IN, R = 0.37;
  const at = (a, y, o, lock = a) => { const out = o > 1 ? o + swell(lock, y, pressed) * (o - 1) * 10 : o; if (y >= HANG) return onHead(a, y, out); const p = onHead(a, HANG, out), k = wide(y); return p.set(p.x * k, y, p.z * k); };
  const column = ([a, hem, lift = 0]) => {
    const flatFrom = low + 0.15 * step(118, 150, Math.abs(a)); // the fringe keeps its shape below the brim
    const top = Math.acos(Math.max(hem, HANG) / R) * R, len = top + Math.max(0, HANG - hem);
    const put = (p) => pos.push(p.x, p.y, p.z);
    for (const [t, out] of ROWS) {
      const s = t * len, y = s <= top + 1e-9 ? R * Math.cos(s / R) : HANG - (s - top), flat = pressed ? clamp((y - flatFrom) / 0.08, 0, 1) : 0, o = out + lift * (pressed && isFront(a) ? 0.45 : 1) * clamp((t - 0.35) / 0.45, 0, 1);
      put(at(lean(a, s), y, o * (1 - flat) + Math.min(o, 1.032) * flat, a));
    }
    const o = ROWS[ROWS.length - 1][1]; // the underside: in from the hem, then up to the skull
    put(at(a, hem + 0.004, o - 0.05)); put(at(a, Math.max(-0.29, hem + 0.008), 0.985 - 0.4 * step(-0.05, -0.25, hem))); put(onHead(a, Math.max(hem + 0.012, -0.24), 0.95));
  };
  const strip = (a, b, top) => { if (top) idx.push(0, b, a); for (let j = 0; j < W - 1; j++) idx.push(a + j, b + j, b + j + 1, a + j, b + j + 1, a + j + 1); };
  let prev = 0;
  HEM.forEach((h, i) => {
    const n = pos.length / 3; column(h);
    if (i && HEM[i - 1][0] === h[0]) { const e = pos.length / 3; column(HEM[i - 1]); column(h); strip(e, e + W, false); idx.push(0, n, prev); } else if (i) strip(prev, n, true); // at a step (one lock over the next) the crown is closed between them too
    prev = n;
  });
  const g = mesh(pos, idx), n = g.attributes.normal, s = new V3(), u = new V3(); // the first and last columns meet over the nose
  for (let j = 0; j < W; j++) { s.fromBufferAttribute(n, 1 + j).add(u.fromBufferAttribute(n, prev + j)).normalize(); n.setXYZ(1 + j, s.x, s.y, s.z); n.setXYZ(prev + j, s.x, s.y, s.z); }
  return g;
}
// The fringe lies close enough to go under every hat, so she has 'loose' (bare head), 'pressed' (any hat)
// and 'tucked' (a helmet that comes down over the ears)
export const lassHair = () => [{ part: 'loose', geo: shell(false) }, { part: 'pressed', geo: shell(true) }, { part: 'tucked', geo: shell(true, -0.24) }];

// ---- what hangs from her. Both bend their own points and only when something moved, like Lad's sleeves (ladrig.js)
class Soft {
  constructor(m, reach) {
    this.mesh = m; const g = m.geometry; this.p = Float32Array.from(g.attributes.position.array); this.n = Float32Array.from(g.attributes.normal.array);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage); g.computeBoundingSphere(); g.boundingSphere.radius *= reach; g.boundingBox = new THREE.Box3().setFromCenterAndSize(g.boundingSphere.center, new V3().setScalar(g.boundingSphere.radius * 2)); m.userData.noBatch = true;
  }
  done() { const a = this.mesh.geometry.attributes; a.position.needsUpdate = a.normal.needsUpdate = true; }
}
// long hair turns about the nape: x lifts it away from the back, z swings it sideways, and it goes behind an arm that is raised (r on her right, l on her left)
const PIV_Y = -0.1, PIV_Z = -0.2;
export class Fall extends Soft {
  constructor(m) { super(m, 1.5); this.x = this.z = this.l = this.r = 0; }
  set(x, z, l = 0, r = 0) {
    if (Math.max(Math.abs(x - this.x), Math.abs(z - this.z), Math.abs(l - this.l), Math.abs(r - this.r)) < 2e-3) return; this.x = x; this.z = z; this.l = l; this.r = r;
    const { p, n } = this, P = this.mesh.geometry.attributes.position.array, N = this.mesh.geometry.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      const w = step(PIV_Y + 0.08, PIV_Y - 0.5, p[i + 1]) * step(0.16, -0.2, p[i + 2]), a = x * w, b = z * w, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const y = p[i + 1] - PIV_Y, q = p[i + 2] - PIV_Z, y1 = y * ca - q * sa, z1 = y * sa + q * ca; P[i] = p[i] * cb - y1 * sb; P[i + 1] = p[i] * sb + y1 * cb + PIV_Y; P[i + 2] = z1 + PIV_Z;
      const up = p[i] > 0 ? l : r; if (up) { const k = up * step(0.02, -0.22, p[i + 1]) * step(0.06, 0.2, Math.abs(p[i])); P[i] *= 1 - 0.3 * k; P[i + 2] -= 0.3 * k * step(-0.4, 0.15, p[i + 2]); }
      const ny = n[i + 1] * ca - n[i + 2] * sa; N[i] = n[i] * cb - ny * sb; N[i + 1] = n[i] * sb + ny * cb; N[i + 2] = n[i + 1] * sa + n[i + 2] * ca;
    }
    this.done();
  }
}
// a skirt, a coat or a robe hangs from the hips and opens wherever a leg pushes it. lift[i]: the angle at each of BINS directions round her
const BINS = 24, BEADS = 5, LEGS = BINS + 6, SIZE = LEGS + 2 * BEADS * 3; // after the two boots: points down each leg, hip to ankle
export class Drape extends Soft {
  constructor(m, y0 = 0, B = HER) { super(m, 1.5); this.B = B; this.y0 = y0; this.air = this.more = 0; this.was = new Float32Array(SIZE); this.long = this.right = this.left = this.rear = this.sagY = this.sagZ = 0; for (let i = 1; i < this.p.length; i += 3) this.long = Math.max(this.long, HINGE - y0 - this.p[i]); }
  set(lift, right = 0, left = 0, rear = 0, sagY = 0, sagZ = 0) { // the angles, then where the tops of the two boots are: cloth never passes through them. right, left: that leg is tucked up, and it lies close over it; rear: over her seat as well. sagY, sagZ: how far the back of a skirt drops when she crawls
    let moved = Math.abs(right - this.right) + Math.abs(left - this.left) + Math.abs(rear - this.rear) + Math.abs(sagY - this.sagY) + Math.abs(sagZ - this.sagZ) > 3e-3; for (let i = 0; i < SIZE; i++) if (Math.abs(lift[i] - this.was[i]) > 3e-3) moved = true; if (!moved) return; this.was.set(lift); this.right = right; this.left = left; this.rear = rear; this.sagY = sagY; this.sagZ = sagZ;
    const { p, n } = this, P = this.mesh.geometry.attributes.position.array, N = this.mesh.geometry.attributes.normal.array, top = HINGE - this.y0, { R, rest } = this.B, shaft = this.B.shaft + this.air + this.more, leg = this.B.leg + this.air + this.more; const side = this.y0 ? [0.05, 0.6] : [-0.5, 0.1]; if (this.y0 && this.B === HIS) rear = 0; // a top hangs over a pair of shorts, which are widest at the sides, and his behind too
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1] - top; if (y >= 0) { P[i] = p[i]; P[i + 1] = p[i + 1]; P[i + 2] = p[i + 2]; N[i] = n[i]; N[i + 1] = n[i + 1]; N[i + 2] = n[i + 2]; continue; }
      const r = Math.hypot(p[i], p[i + 2]) || 1e-6, dx = p[i] / r, dz = p[i + 2] / r, lie = Math.max(rear, step(...side, dz)), tuck = right + (left - right) * step(-0.3, 0.3, dx), fold = tuck * lie, f = (Math.atan2(dx, dz) / (Math.PI * 2) + 1) * BINS, k = Math.floor(f), u = f - k;
      const rim = step(R * 0.3, R * 0.9, r), whole = lift[k % BINS] * (1 - u) + lift[(k + 1) % BINS] * u, a = whole * step(0, -0.09, y) * rim, kick = this.B === HER ? step(0.35, 0.7, whole) * rim : 0, // rim: the middle of a closed underside stays where it is
        c = Math.cos(a), s = Math.sin(a), q = (r - R) * (1 - fold * TUCK), out = R + q * c - y * s;
      P[i] = dx * out; P[i + 2] = dz * out; P[i + 1] = top + y * c + q * s;
      if (sagY && !this.y0) { const k = step(0, -0.14, y) * step(0.2, -0.5, dz) * rim; P[i + 1] += sagY * k; P[i + 2] += sagZ * k; } // a coat is long enough as it is
      const nr = n[i] * dx + n[i + 2] * dz, tx = n[i] - nr * dx, tz = n[i + 2] - nr * dz, r1 = nr * c - n[i + 1] * s; N[i] = tx + r1 * dx; N[i + 2] = tz + r1 * dz; N[i + 1] = n[i + 1] * c + nr * s;
      for (let b = BINS; b < BINS + 6; b += 3) {
        const ex = P[i] - lift[b], ey = P[i + 1] + this.y0 - lift[b + 1], ez = P[i + 2] - lift[b + 2], d = ex * ex + ey * ey + ez * ez; if (d >= shaft * shaft) continue;
        const e = ex * dx + ez * dz, go = rim * (1 - kick) * (1 - fold) * (Math.sqrt(e * e + shaft * shaft - d) - e) * step(0.01, -0.02, y) * (1 - step(0.32, 0.36, Math.hypot(lift[b], lift[b + 2])) * step(-0.07, -0.03, lift[b + 1])); P[i] += dx * go; P[i + 2] += dz * go; // straight out from her middle
      }
      if (kick && fold < 0.99) for (let b = BINS; b < LEGS; b += 3) { // a boot that is kicked up: the cloth goes over it, not out past it
        const ex = P[i] - lift[b], ey = P[i + 1] + this.y0 - lift[b + 1], ez = P[i + 2] - lift[b + 2], d = ex * ex + ey * ey + ez * ez, r2 = BOOT + this.air; if (d >= r2 * r2) continue;
        const ux = dx * 0.5, uy = 0.866, uz = dz * 0.5, e = ex * ux + ey * uy + ez * uz, go = (1 - fold) * kick * step(0.01, -0.02, y) * (Math.sqrt(e * e + r2 * r2 - d) - e); P[i] += ux * go; P[i + 1] += uy * go; P[i + 2] += uz * go;
      }
      if (sagY && this.boots) { // the hem that hangs down behind lies on her boots: it moves up and back until it is clear of them
        const k = step(0, -0.05, y) * step(0.35, 0, dz) * rim, l = Math.hypot(sagY, sagZ), uy = (-sagY - sagZ) / l * 0.707, uz = (sagY - sagZ) / l * 0.707;
        for (let n = 0; k && n < 2; n++) for (let b = 0; b < this.boots.length; b += 4) {
          const ex = P[i] - this.boots[b], ey = P[i + 1] - this.boots[b + 1], ez = P[i + 2] - this.boots[b + 2], r2 = this.boots[b + 3], d = ex * ex + ey * ey + ez * ez; if (d >= r2 * r2) continue;
          const e = ey * uy + ez * uz, go = k * (Math.sqrt(e * e + r2 * r2 - d) - e); P[i + 1] += uy * go; P[i + 2] += uz * go;
        }
      }
      const over = step(0.15, 0.5, a); if (!over || fold > 0.99) continue; const ny = Math.sin(rest + a), nr1 = Math.cos(rest + a), nx = dx * nr1, nz = dz * nr1; // away from her, whichever side of the cloth this is // cloth thrown up by a knee lies on that leg
      for (let b = LEGS; b < SIZE; b += 3) {
        const ex = P[i] - lift[b], ey = P[i + 1] + this.y0 - lift[b + 1], ez = P[i + 2] - lift[b + 2], d = ex * ex + ey * ey + ez * ez; if (d >= leg * leg) continue;
        const e = ex * nx + ey * ny + ez * nz, go = (1 - fold) * over * (Math.sqrt(e * e + leg * leg - d) - e); P[i] += nx * go; P[i + 1] += ny * go; P[i + 2] += nz * go;
      }
    }
    this.done();
  }
}
// The front of a skirt lying over the top of one folded thigh (it bends with that leg). It ends in a hem at the knee, and it is open underneath, so
// that it never looks like a trouser leg. l: the length of the leg, k: thickness, wide: at the hip
export function lapCloth(l, k = 1, wide = 0.074) {
  const ARC = 1.95, THIN = 0.012, pos = [], idx = [], A = 14, D = 7, N = (A + 1) * 2; // rings of cloth: along the outside from one edge to the other, and back along the inside
  for (let j = 0; j <= D; j++) for (let i = 0; i < N; i++) {
    const out = i <= A, u = (out ? i : N - 1 - i) / A * 2 - 1, a = u * ARC, t = j / D, hem = 0.03 + l * (0.64 - 0.2 * Math.abs(u) ** 2.5), y = 0.03 - hem * t;
    const r = k * (wide + (0.108 - wide) * step(0, 0.55, t) + 0.012 * step(0.6, 1, t)) - (out ? 0 : THIN); pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
  }
  for (let j = 0; j < D; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N, c = a + N, d = b + N; idx.push(a, c, b, b, c, d); }
  for (let i = 0; i < A; i++) { const a = D * N + i, b = a + 1, c = D * N + N - 1 - i, d = c - 1; idx.push(a, c, b, b, c, d); } // the hem
  return mesh(pos, idx);
}
const BOOT = 0.18; // how far her skirt keeps from the top of a boot that is kicked up
const TUCK = 0.85; // how close the front of the skirt lies when her legs are folded
const HINGE = 0.035;
const SAG = 0.13; // how far the back hem drops when she crawls
const SQUAT = new Set(['crouch', 'polePerch', 'crouchslide', 'slopeslide']); // both legs are folded in front of her, however far down the hips are
// what hangs is fitted to who wears it. R: how far out it turns at the hips; rest: how far it stands out by itself; shaft, leg: a boot's top, a leg, and a
// little air; fat: how thick the leg is at the thigh, knee and ankle, then the boot, its instep and (hers only) its heel. Lad is wider and his boots are bigger
const HER = { R: 0.225 * LEAN - 0.022, shaft: 0.17, leg: 0.115, fat: [0.09, 0.1, 0.11, 0.14, 0.12, 0.13] }; HER.rest = Math.atan2(0.326 * LEAN - 0.022 - HER.R, 0.1 + HINGE);
export const HIS = { R: 0.225, rest: 0.38, shaft: 0.19, leg: 0.12, fat: [0.105, 0.115, 0.125, 0.185, 0.15] };

const TUCKED = new Map(); // hat -> her hair's points under it
const _q = new THREE.Quaternion(), _a = new V3();
// moves her hair and whatever hangs from her hips (or from Lad's, when he wears a skirt, a coat or a robe); PlayerModel calls it once a frame when the pose is final
export class LassCloth {
  constructor(pm, S, B = HER) { this.pm = pm; this.S = S; this.B = B; this.falls = []; this.drapes = []; this.lift = new Float32Array(SIZE).fill(-9, BINS); this.x = this.vx = this.z = this.vz = this.open = 0; this.fold = [0, 0]; this.boots = new Float32Array(16); }
  hang(m, y0 = 0) { const d = new Drape(m, y0, this.B); d.set(this.lift); this.drapes.push(d); return () => { this.drapes = this.drapes.filter((o) => o !== d); }; }
  // a skirt under a long coat or a robe (y0: where its mesh stands): the coat keeps a little further from her legs than the skirt. true: the coat is the longer one, and nothing of the skirt shows
  under(m, y0 = 0) { let low = 0; for (let i = 1, p = m.geometry.attributes.position.array; i < p.length; i += 3) low = Math.max(low, HINGE - y0 - p[i]); const over = this.drapes.filter((d) => d.mesh.visible), covered = over.some((d) => d.long > low - 0.03); if (!covered) for (const d of over) d.air = 0.03; return covered; }
  // press her hair in under a hat that was made for a shorter cut (hat: its group on her head, null: as it was). Worked out once per hat
  tuck(hat, key) {
    const f = this.falls.find((o) => o.mesh === this.pm.hair.pressed[0]); f.free ||= f.p; let p = f.free;
    if (hat && hat.children.length) {
      if (!TUCKED.has(key)) {
        const m = f.mesh, parts = []; hat.updateWorldMatrix(true, true); m.updateWorldMatrix(true, false); const inv = hat.matrixWorld.clone().invert();
        hat.traverseVisible((o) => { if (o.isMesh && !o.material.transparent) parts.push({ geo: o.geometry, matrix: inv.clone().multiply(o.matrixWorld) }); });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f.free.slice(), 3)); g.setIndex(m.geometry.index); const at = tuckHair(g, inv.clone().multiply(m.matrixWorld), quickShell(hatShell(parts))); const q = Float32Array.from(at.attributes.position.array), o = f.free;
        for (let i = 0; i < q.length; i += 3) { // never into her head: a hat that sits high on it leaves the hair below as it was
          const r = Math.hypot(q[i], q[i + 2]), r0 = Math.hypot(o[i], o[i + 2]); if (r >= r0 - 1e-6) continue; const front = step(0.02, 0.14, o[i + 2]), k0 = 1 - (1 - r / r0) * (1 - front); q[i] = o[i] * k0; q[i + 1] = o[i + 1]; q[i + 2] = o[i + 2] * k0; if (o[i + 1] < HANG) continue; // her fringe lies close enough already
          const n = Math.min(1, Math.abs(q[i + 1]) / 0.37), least = Math.min(r0, 1.035 * Math.sqrt(1 - n * n) / Math.hypot(o[i] / r0 / (q[i + 1] < 0 ? 0.43 : 0.4), o[i + 2] / r0 / 0.37)); if (r0 * k0 < least) { q[i] = o[i] * least / r0; q[i + 2] = o[i + 2] * least / r0; }
        }
        TUCKED.set(key, q);
      }
      p = TUCKED.get(key);
    }
    if (p !== f.p) { f.p = p; f.mesh.geometry.attributes.position.array.set(p); f.x += 1; f.set(f.x - 1, f.z, f.l, f.r); }
  }
  raised() { // how far each arm is up, 0 to 1: [on her left (+x), on her right]
    const { arms, limbs } = this.pm, up = arms.map((a, i) => step(0.03, 0.13, _a.copy(limbs.arm[i].end.position).applyQuaternion(a.quaternion).y / this.S)); return arms[0].position.x > 0 ? up : [up[1], up[0]];
  }
  update(dt, p, flutter) {
    const pm = this.pm, C = pm.cur, t = pm.time; dt = Math.min(dt, 1 / 30);
    // hair: it hangs down when she leans, never through her back, streams behind her at speed and lags when she turns
    const fall = clamp(-p.vel.y / 16, 0, 1), still = p.state === 'dead' ? 0 : 1;
    const want = clamp(Math.max(-C.headX, still * (flutter * 0.42 + fall * 0.5 + Math.sin(t * (4 + flutter * 7)) * (0.012 + 0.07 * flutter))), -0.12, 0.85), side = clamp(-(pm.yawRate || 0) * 0.05, -0.4, 0.4) - C.torsoZ * 0.8;
    for (let n = 2; n--;) { const h = dt / 2; this.vx += ((want - this.x) * 150 - this.vx * 15) * h; this.x += this.vx * h; this.vz += ((side - this.z) * 110 - this.vz * 11) * h; this.z += this.vz * h; }
    for (const f of this.falls) if (f.mesh.visible) f.set(this.x, this.z, ...this.raised());
    if (this.falls.length) pm.scarfTail.rotation.x = Math.min(pm.scarfTail.rotation.x, Math.max(0.1, this.x * 0.55 + C.headX)); // the scarf's ends stay under her hair
    // skirt: each direction opens as far as the nearer thigh, knee and boot top need
    if (!this.drapes.length) return;
    this.open += ((p.isSpinning ? 0.4 : fall * 0.3 + flutter * 0.05) - this.open) * (1 - Math.exp(-dt / 0.07));
    const L = this.lift, S = this.S, { R, rest, fat: FAT } = this.B, more = pm.powerWear?.boots?.on ? 0.03 : 0; let long = 0; for (const d of this.drapes) if (d.mesh.visible) long = Math.max(long, d.long); _q.copy(pm.torso.quaternion).invert(); _a.set(0, -1, 0).applyQuaternion(_q);
    for (let b = 0; b < BINS; b++) { const g = b / BINS * Math.PI * 2; L[b] = this.open + clamp((_a.x * Math.sin(g) + _a.z * Math.cos(g)) * 0.8, -0.4, 0.5); } // leaning over, it still hangs down
    for (let i = 0; i < 2; i++) { // more: the Zoom Boots are stouter than the shoes
      const limb = pm.limbs.leg[i], hip = pm.legs[i];
      _a.set(0, 0.015 * S, 0.03 * S).applyQuaternion(limb.end.quaternion).add(limb.end.position).applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(_q).divideScalar(S).toArray(L, BINS + i * 3);
      for (const [n, [y, z, r]] of [[0.02, -0.02, 0.15], [-0.04, 0.05, 0.155]].entries()) { const b = (i * 2 + n) * 4; _a.set(0, y * S, z * S).applyQuaternion(limb.end.quaternion).add(limb.end.position).applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(_q).divideScalar(S).toArray(this.boots, b); this.boots[b + 3] = r + more; }
      for (let n = 0; n < BEADS; n++) { const j = Math.round((n + 0.6) / BEADS * (limb.cy.length - 1)); _a.set(0, limb.cy[j], limb.cz[j]).applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(_q).divideScalar(S).toArray(L, LEGS + (i * BEADS + n) * 3); }
      for (const [n, at] of [0.4, 0.75, 1, 2, 3, 4].entries()) { if (!FAT[n] || (n === 5 && !pm.skirt?.visible)) break; const fat = FAT[n] + more + (n === 3 && this.lapMat && pm.skirt ? 0.03 : 0); // other clothes reach lower than her own skirt, over the heel of the boot
         // thigh, knee, ankle, the boot, its instep and its heel
        const j = Math.round(Math.min(1, at) * (limb.cy.length - 1)); if (at > 1) _a.set(0, -0.03 * S, [0.02, 0.09, -0.07][at - 2] * S).applyQuaternion(limb.end.quaternion).add(limb.end.position); else _a.set(0, limb.cy[j], limb.cz[j]); _a.applyQuaternion(hip.quaternion).add(hip.position).sub(pm.torso.position).applyQuaternion(_q).divideScalar(S);
        for (let b = 0; b < BINS; b++) {
          const g = b / BINS * Math.PI * 2, dx = Math.sin(g), dz = Math.cos(g), out = _a.x * dx + _a.z * dz, off = Math.abs(_a.x * dz - _a.z * dx), near = 1 - step(fat, fat * 2.4, off); if (near <= 0 || out < 0.02) continue;
          const u = out - R, v = HINGE - _a.y, d = Math.hypot(u, v), w = near * (1 - step(long + 0.02, long + 0.14, d)), // a foot held out past the hem does not lift it
            need = Math.atan2(u, v) + Math.asin(Math.min(1, fat / Math.max(d, fat))) - rest;
          if (need * w > L[b]) L[b] = Math.min(1.35 + 0.2 * dz, need * w);
        }
      }
    }
    // both knees up (crouching, crawling, a ground pound, a seat): there is no room for a bell round her boots, so it settles over her thighs
    const knee = (i) => { const l = pm.limbs.leg[i], j = (l.cy.length - 1) >> 1; return _a.set(0, l.cy[j], l.cz[j]).applyQuaternion(pm.legs[i].quaternion).add(pm.legs[i].position).sub(pm.torso.position).applyQuaternion(_q).y / S; };
    const squat = SQUAT.has(p.state), k0 = knee(0), z0 = _a.z / S, k1 = knee(1), z1 = _a.z / S, high = [k0 > -0.07 && z0 > 0.04, k1 > -0.07 && z1 > 0.04], both = squat ? 1 : step(-0.065, -0.03, Math.min(k0, k1)), F = [k0, k1].map((k, i) => { const up = squat ? 1 : Math.max(both, step(0.0, 0.05, k)) * step(-0.04, 0.02, i ? z1 : z0), v = this.fold[i] += (up - this.fold[i]) * (1 - Math.exp(-dt / 0.05)); return v < 0.01 ? 0 : v; }); // or one knee, very high. A leg that is kicked back is not folded: the cloth lies on it
    const rear = step(0.6, 0.95, pm.torso.rotation.x); if (F[0] || F[1]) for (let b = 0; b < BINS; b++) { const f = (F[0] + (F[1] - F[0]) * step(-0.3, 0.3, Math.sin(b / BINS * Math.PI * 2))) * Math.max(rear, step(-0.5, 0.1, Math.cos(b / BINS * Math.PI * 2))); L[b] = L[b] * (1 - f) + clamp(L[b], -0.3, 0.25) * f; }
    pm.lap?.forEach((o, i) => { o.visible = (F[i] > 0.3 || high[i]) && (!!pm.skirt?.visible || !!this.lapMat); o.material = this.lapMat || pm.skirt?.material || o.material; }); // high: a knee in front that comes up past the waist. lapMat: of another skirt, or of a coat
    const a = L[0], z = L[BINS - 1]; let prev = z; for (let b = 0; b < BINS; b++) { const c = L[b], nx = b === BINS - 1 ? a : L[b + 1]; L[b] = Math.max(c, (prev + nx) / 2); prev = c; } // cloth stretches between two lifted places
    _a.set(0, -1, 0).applyQuaternion(_q).multiplyScalar(p.state === 'crouch' ? SAG * step(0.55, 0.8, pm.torso.rotation.x) : 0); // on all fours the back hem hangs down behind her
    for (const d of this.drapes) if (d.mesh.visible) { if (d.more !== more) { d.more = more; d.was.fill(99); } d.boots = this.boots; d.set(L, F[0], F[1], rear, _a.y, _a.z); }
  }
}

// TOYBOX successor: Lad in the approved "Wind Waker + 3DS" look (successor/style/pip/pip-looks-v5.html, owner sign-off
// 2026-12-22). Same joints and groups as the classic model (PlayerModel._build): every animation, suit, costume, socket
// and look layer keeps working. Shapes are lofted from rings; the face is painted on a transparent shell over the head so
// skin colour stays recolourable by look layers. Polygon counts follow the 3DS variant (ROADMAP 0.4 budget: Lad <= ~1,500
// tris for the body shapes). Raise DETAIL to regenerate rounder models without re-authoring (reversibility, ROADMAP 0.3).
import { hairParts } from './ladHair.js';
import { lassHair, skirt, figure, Fall, LassCloth, HIS, SLIM, CUT, UNDER, TAILS } from './lass.js';
import * as THREE from 'three';
import { Limb } from './ladrig.js';
import { briefs } from '../../successor/models/wardrobe/parts.js';

// his own colours, by material: PlayerModel's look layers change them, the piece in the editor (ladStand.js) starts from them
export const LAD_COLORS = {
  skin: 0xffcf9e, cheek: 0xff9a8a, hair: 0x7a3f1d, hat: 0x1fbfae, hatDark: 0x11907f, stripe: 0xffffff, pom: 0xffd23f,
  shirt: 0xff8a3d, badge: 0xffd23f, shorts: 0x34449a, scarf: 0xe8434b, mitten: 0xffe066, boot: 0x8a4b2a, sole: 0x4a2a17,
};
export const LAD_STYLE = { DETAIL: 1 }; // 1 = 3DS cut; 2..3 = smoother cuts of the same design
const TAU = Math.PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

function smooth(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; (map.get(k) || map.set(k, []).get(k)).push(i); }
  const src = n.array.slice();
  for (const l of map.values()) if (l.length > 1) for (const i of l) {
    let x = 0, y = 0, z = 0; const ax = src[i * 3], ay = src[i * 3 + 1], az = src[i * 3 + 2];
    for (const j of l) { const bx = src[j * 3], by = src[j * 3 + 1], bz = src[j * 3 + 2]; if (ax * bx + ay * by + az * bz > 0.3) { x += bx; y += by; z += bz; } }
    const m = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / m, y / m, z / m);
  }
  return g;
}
function skinGrid(seg, rings, pt, { capA = false, capB = false } = {}) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const q = pt((i % seg) / seg, j / rings); pos.push(q.x, q.y, q.z); uv.push(i / seg, j / rings); }
  const w = seg + 1;
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const cap = (j, flip) => {
    const base = pos.length / 3; let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < seg; i++) { const o = (j * w + i) * 3; cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2]; }
    pos.push(cx / seg, cy / seg, cz / seg); uv.push(0.5, j / rings);
    for (let i = 0; i < seg; i++) { const o = (j * w + i) * 3; pos.push(pos[o], pos[o + 1], pos[o + 2]); uv.push(i / seg, j / rings); }
    for (let i = 0; i < seg; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % seg); flip ? idx.push(base, b, a) : idx.push(base, a, b); }
  };
  if (capA) cap(0, true); if (capB) cap(rings, false);
  let vol = 0; const A = V3(), B = V3(), C = V3();
  for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); C.fromArray(pos, idx[i + 2] * 3); vol += A.dot(B.cross(C)); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g);
}
// loft up Y through rings [y, rx, rz, cz = 0, squareness = 2, cx = 0]
export function loft(S, { seg = 24, rings = 0, capA = true, capB = true } = {}) {
  rings = rings || (S.length - 1);
  const at = (v) => {
    const x = v * (S.length - 1), i = Math.min(S.length - 2, Math.floor(x)), t = x - i, o = [];
    const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) { const D = k === 4 ? 2 : 0; o.push(cr(a[k] ?? D, b[k] ?? D, c[k] ?? D, d[k] ?? D, t)); }
    return o;
  };
  return skinGrid(seg, rings, (u, v) => {
    const [y, rx, rz, cz, e, cx] = at(v), a = u * TAU, s = -Math.sin(a), c = -Math.cos(a);
    const r = 1 / Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), 1 / e);
    return V3(cx + s * Math.max(rx, 1e-4) * r, y, cz + c * Math.max(rz, 1e-4) * r);
  }, { capA, capB });
}
export function tube(pts, w, h, { seg = 8, rings = 10, up = V3(0, 1, 0), closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const W = typeof w === 'function' ? w : () => w, H = typeof h === 'function' ? h : () => h;
  const fr = []; for (let j = 0; j <= rings; j++) { const v = j / rings, p = c.getPoint(closed ? v % 1 : v), T = c.getTangent(closed ? v % 1 : v), sd = T.clone().cross(up).normalize(), n = sd.clone().cross(T).normalize(); fr.push([p, sd, n]); }
  return skinGrid(seg, rings, (u, v) => { const [p, sd, n] = fr[Math.round(v * rings)], a = u * TAU; return p.clone().addScaledVector(sd, Math.cos(a) * W(v)).addScaledVector(n, Math.sin(a) * H(v)); }, { capA: !closed, capB: !closed });
}
export const ring = (y, rx, rz, w, h, o = {}) => { const pts = []; const n = o.n || 16; for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push(V3(Math.sin(a) * rx, y, -Math.cos(a) * rz)); } return tube(pts, w, h, { closed: true, seg: o.seg || 10, rings: o.rings || 32 }); };
const lock = (pts, w, th, o = {}) => { const m = pts[Math.floor(pts.length / 2)].clone().normalize(); const prof = (v) => Math.max(0.02, Math.pow(1 - v, o.pow || 0.7) * (0.62 + 0.75 * Math.sin(Math.min(1, v * 1.7) * Math.PI * 0.62))); return tube(pts, (v) => w * prof(v), (v) => th * prof(v), { seg: o.seg || 8, rings: o.rings || 9, up: m }); };
function headGeo(o) {
  const g = new THREE.SphereGeometry(1, o.ws, o.hs); const p = g.attributes.position, uv = g.attributes.uv, M = 1.2;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const lo = Math.max(0, -y);
    x *= 1 - (o.jaw || 0) * lo * lo;
    x += Math.sign(x) * (o.cheek || 0) * Math.exp(-(((y + 0.36) / 0.26) ** 2)) * Math.min(1, Math.abs(x) * 1.6);
    uv.setXY(i, (z < -0.12 ? (x < 0 ? -1.14 : 1.14) : x) / (2 * M) + 0.5, y / (2 * M) + 0.5); // front projection; the back maps off the face
    p.setXYZ(i, x * o.r[0], y * o.r[1], z * o.r[2]);
  }
  smooth(g);
  if (o.soft) { const n = g.attributes.normal, a = V3(), b = V3(); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(n, i); b.set(p.getX(i) * 0.9, p.getY(i) * 0.5, p.getZ(i) + o.r[2] * 0.5).normalize(); a.lerp(b, o.soft).normalize(); n.setXYZ(i, a.x, a.y, a.z); } }
  return g;
}

// ---- the original's face, painted (transparent around the features): 0 as ever, 1 blink, 2 open mouth. The idles mix others, painted
// when first needed (LadAnim sets pm.mien): eyes open, shut, wink (her left one), weary or heavy (nearly asleep); mouth flat, open or smile
// Only non-party townspeople have button eyes. Face details never change roles.
function faceTextures(style, resident, size = 256) {
  if (typeof document === 'undefined') return null;
  const make = (eyes, mouth) => {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    g.translate(size / 2, size / 2); g.scale(size / 2.4, -size / 2.4); g.lineCap = g.lineJoin = 'round';
    const oval = (x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); };
    for (const s of [-1, 1]) {
      oval(s * 0.62, -0.27, 0.165, 0.12, 'rgba(255,154,138,0.85)');
      if (style === 'freckles') for (const [x,y] of [[0.46,-0.25],[0.57,-0.2],[0.65,-0.29]]) oval(s*x,y,0.026,0.026,'#813e29');
      if (style === 'bold' && eyes === 'open') {
        g.beginPath(); g.moveTo(s*0.17,0.43); g.quadraticCurveTo(s*0.33,0.54,s*0.51,0.46);
        g.strokeStyle = '#492928'; g.lineWidth = 0.075; g.stroke();
      }
      g.save(); g.translate(s * 0.335, 0.08);
      if (style === 'round') g.scale(1.08, 0.76);
      if (style === 'bold') g.scale(0.85, 0.88);
      if (eyes === 'wink' && s === 1) { g.beginPath(); g.moveTo(-0.16, -0.05); g.quadraticCurveTo(0, 0.13, 0.16, -0.05); g.strokeStyle = '#15152a'; g.lineWidth = 0.06; g.stroke(); }
      else if (eyes === 'shut') { g.beginPath(); g.moveTo(-0.15, -0.02); g.quadraticCurveTo(0, -0.14, 0.15, -0.02); g.strokeStyle = '#15152a'; g.lineWidth = 0.055; g.stroke(); }
      else if (resident) { oval(0, 0, 0.115, 0.19, '#271c2b'); oval(0.032, 0.076, 0.042, 0.052, '#fff'); }
      else { oval(0, 0, 0.205, 0.295, '#ffffff'); oval(-s * 0.012, -0.012, 0.13, 0.19, '#15152a'); oval(-s * 0.012 + 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
      if (eyes === 'weary' || eyes === 'heavy') { const y = eyes === 'heavy' ? 0.0 : 0.13, tip = eyes === 'heavy' ? 0.07 : 0.11; g.save(); g.beginPath(); g.ellipse(0, 0, 0.215, 0.305, 0, 0, TAU); g.clip(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(-0.3, 0.4); g.lineTo(0.3, 0.4); g.lineTo(0.3, y - s * tip); g.lineTo(-0.3, y + s * tip); g.fill(); g.globalCompositeOperation = 'source-over'; g.beginPath(); g.moveTo(-0.3, y + s * tip); g.lineTo(0.3, y - s * tip); g.strokeStyle = '#15152a'; g.lineWidth = 0.045; g.stroke(); g.restore(); }
      g.restore();
    }
    if (mouth === 'smile') { g.save(); g.beginPath(); g.moveTo(-0.17, -0.45); g.quadraticCurveTo(0, -0.49, 0.17, -0.45); g.bezierCurveTo(0.15, -0.68, -0.15, -0.68, -0.17, -0.45); g.fillStyle = '#15152a'; g.fill(); g.clip(); oval(0, -0.65, 0.11, 0.07, '#ff7a72'); g.restore(); }
    else if (mouth === 'open') { oval(0, -0.54, 0.16, 0.14, '#15152a'); g.save(); g.beginPath(); g.ellipse(0, -0.54, 0.16, 0.14, 0, 0, TAU); g.clip(); oval(0, -0.66, 0.12, 0.08, '#ff7a72'); g.restore(); }
    else oval(0, -0.485, 0.155, 0.052, '#15152a');
    // A suspended tab can lose both WebGL and the backing store of a 2D
    // canvas. Keep the finished pixels for Three to upload again on restore.
    const pixels = g.getImageData(0, 0, size, size).data;
    const t = new THREE.DataTexture(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), size, size);
    t.flipY = true; // match the original canvas orientation
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.NearestFilter; // no mipmap averaging, so pupils stay crisp
    t.needsUpdate = true;
    return t;
  };
  const all = [make('open', 'flat'), make('shut', 'flat'), make('open', 'open')], more = {}; all.mix = (eyes, mouth) => (more[eyes + mouth] ||= all[all.push(make(eyes, mouth)) - 1]); return all;
}

// Build the successor Lad into a PlayerModel (`pm`): fills the same fields as the classic _build (legs, boots, torso, arms,
// mittens, sleeves, head, hat, pom, eyes, pupils, mouth, scarfRing, scarfTail) and its material table pm.M.
export function buildSuccessorLad(pm, M) {
  const q = pm.resident ? 0.55 : LAD_STYLE.DETAIL, n = (lo) => Math.max(3, Math.round(lo * 1.35 * q));
  const S = 1.25; // v5 units -> classic model units (hip height 0.43, overall height ~2.2 with the bobble, like the classic Lad)
  const D = { hip: 0.345, neck: 0.755, shX: 0.205, shY: 0.655, a1: 0.11, a2: 0.1, hipX: 0.128, ankle: 0.115, head: 0.35 }, B = 0.86;
  const inner = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(S); parent.add(g); return g; };
  const add = (geo, mat, parent, o = {}) => { const m = pm._mesh(geo, mat, parent); if (o.p) m.position.copy(o.p); if (o.r) m.rotation.set(...o.r); if (o.s) m.scale.set(...o.s); return m; };
  const lass = pm.who === 'lass', slim = lass ? SLIM : { arm: 1, hand: 1, foot: 1 }; // Lass shares his skeleton, head, arms and boots (see lass.js)
  const longHair = pm.features?.hairStyle ? pm.features.hairStyle === 'long' : lass;
  if (lass) pm.cloth = new LassCloth(pm, S);
  else if (longHair) pm.hem = new LassCloth(pm, S, HIS);
  const body = pm.bodyG, W = pm.wearParts = { hat: [], neck: [], top: [], hands: [], bottom: [], shoes: [], under: [] }; // his own clothes by slot, so that others can take their place (ladwear.js)
  const own = (slot, m) => { W[slot].push(m); return m; };
  // legs and boots (rigid segments on the classic hip pivots)
  // (each trouser leg and sleeve is a tube in its joint's own space that ladrig.js bends; the boot or mitten rides on its end)
  const soft = (geo, mat, parent, end, len, sign, k = 1) => { geo.scale(S * k, S, S * k); return new Limb(add(geo, mat, parent), end, len, sign); };
  pm.legs = []; pm.boots = []; pm.limbs = { leg: [], arm: [] };
  const legL = D.hip - D.ankle, lr = 0.092, a = D.ankle, w = 0.135;
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * D.hipX * S, D.hip * S, 0); body.add(hip);
    const trouser = loft([[-legL - 0.02, lr * (lass ? 0.7 : 0.9), lr * (lass ? 0.7 : 0.9)], [-legL * 0.7, lr * (lass ? 0.78 : 1.02), lr * (lass ? 0.78 : 1.04)], [-legL * 0.35, lr * (lass ? 0.7 : 1.02), lr * (lass ? 0.7 : 1.05)], [0.03, lr * (lass ? 0.3 : 1), lr * (lass ? 0.3 : 1)]], { seg: n(8), rings: n(6) });
    const boot = new THREE.Group(); boot.position.set(0, -(D.hip - D.ankle) * S, 0); hip.add(boot);
    const bi = inner(boot); bi.scale.set(S * slim.foot, S, S * slim.foot);
    add(loft([[-a * 0.8, w * 0.95, w * 1.3, 0.052], [-a * 0.5, w * 1.04, w * 1.42, 0.056], [-a * 0.05, w * 1.0, w * 1.3, 0.05], [a * 0.3, w * 0.86, w * 1.0, 0.026], [a * 0.58, w * 0.74, w * 0.78, 0.004], [a * 0.72, w * 0.7, w * 0.72, 0]], { seg: n(10), rings: n(5) }), M.boot, bi);
    add(loft([[-a, w * 0.98, w * 1.36, 0.054], [-a * 0.94, w * 1.05, w * 1.45, 0.056], [-a * 0.72, w * 1.05, w * 1.45, 0.056], [-a * 0.66, w * 0.98, w * 1.36, 0.054]], { seg: n(10), rings: 3 }), M.sole, bi);
    const leg = soft(trouser, lass ? M.skin : M.shorts, hip, boot, legL * S, -1); own(lass ? 'under' : 'bottom', leg.mesh);
    own('shoes', bi); pm.limbs.leg.push(leg);
    pm.legs.push(hip); pm.boots.push(boot);
  }
  // torso: one round bean over the shorts
  const torso = (pm.torso = new THREE.Group()); torso.position.y = D.hip * S; body.add(torso);
  const ti = inner(torso);
  const sc = (l, k) => l.map((r) => [r[0] * k, r[1] * B, r[2] * B]);
  const fit = (g, y0 = 0) => (lass ? figure(g, y0) : g);
  own('top', add(fit(loft(sc([[-0.012, 0.268, 0.25], [-0.004, 0.298, 0.278], [0.03, 0.307, 0.286], [0.1, 0.297, 0.275], [0.2, 0.262, 0.24], [0.31, 0.206, 0.19], [0.39, 0.135, 0.13], [0.43, 0.08, 0.08]], (D.neck - D.hip) / 0.46), { seg: n(lass ? 16 : 12), rings: n(lass ? 10 : 7) }), 0.02), M.shirt, ti, { p: V3(0, 0.02, 0) }));
  const hips = sc([[-0.165, 0.08, 0.08], [-0.15, 0.17, 0.16], [-0.09, 0.268, 0.25], [-0.02, 0.294, 0.274], [0.03, 0.275, 0.255]], 0.8);
  const seat = own(lass ? 'under' : 'bottom', add(loft(hips, { seg: n(lass ? 16 : 12), rings: n(lass ? 6 : 4) }), lass ? M.skin : M.shorts, ti)); // his shorts; her hips, with black briefs over them (BASE in wardrobe/parts.js)
  if (lass) {
    seat.geometry.scale(0.71, 0.72, 0.55);
    // Pair front and back samples at the seam. Turn the last row into
    // the seat so a raised leg never exposes a floating, paper-thin edge.
    const seg = 4 * Math.round(n(26) / 4), rings = n(7) + 1;
    const base = briefs(hips, { seg, rings, off: 1.055, lap: 0.24, top: 0.72 });
    const pos = base.attributes.position, stride = seg + 1;
    for (let i = rings * stride; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      pos.setXYZ(i - stride, x, y, z);
      pos.setXYZ(i, x * 0.78, y + 0.022, z * 0.78);
    }
    base.scale(0.71, 0.72, 0.55);
    base.computeVertexNormals();
    own('under', add(base, M.under ||= pm._mat(UNDER), ti));
  }
  if (lass) pm.cloth.hang(pm.skirt = own('bottom', add(skirt(n(16)), M.shorts, ti)));
  else pm.shortsSeat = seat;
  own('top', pm.badge = add(new THREE.SphereGeometry(0.052, n(8), n(6)), M.badge, ti, { p: V3(0, 0.19, lass ? 0.216 - CUT.front : 0.248 * B), s: [1, 1, 0.45], r: [lass ? 0.15 : -0.25, 0, 0] }));
  // scarf: a ring and two tails (the tails hang from one group the animation swings)
  const ny = D.neck - D.hip - 0.015;
  pm.scarfRing = add(ring(ny, 0.165 * B, 0.158 * B, 0.074, 0.066, { rings: n(14), seg: n(7) }), M.scarf, ti);
  own('neck', pm.scarfRing); pm.scarfTail = new THREE.Group(); own('neck', pm.scarfTail); pm.scarfTail.position.set(0.03 * S, ny * S, -0.225 * B * S); torso.add(pm.scarfTail);
  const tl = inner(pm.scarfTail); if (lass) tl.scale.y *= TAILS;
  for (const [x, len] of [[0.03, 0.34], [-0.05, 0.26]]) {
    add(loft([[-len, 0.07, 0.016, 0, 3.4], [-len * 0.6, 0.068, 0.02, 0, 3.2], [-len * 0.2, 0.056, 0.026, 0, 2.6], [0.01, 0.04, 0.03]], { seg: n(8), rings: n(4) }), M.scarf, tl, { p: V3(x, 0, 0), r: [0.12, 0, x * 2] });
    add(loft([[-len - 0.004, 0.072, 0.018, 0, 3.4], [-len * 0.84, 0.071, 0.019, 0, 3.4]], { seg: n(8), rings: 1 }), M.badge, tl, { p: V3(x, len * 0.06, 0), r: [0.12, 0, x * 2] });
  }
  // arms: a sleeve per shoulder pivot, mitten on the hand pivot
  pm.arms = []; pm.mittens = []; pm.sleeves = [];
  const L = D.a1 + D.a2, r = 0.108;
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * D.shX * S, (D.shY - D.hip) * S, 0); torso.add(sh);
    const sleeve = loft([[-L, 0.062, 0.064], [-L * 0.6, 0.07, 0.073], [-L * 0.25, 0.079, 0.083], [0.02, 0.08, 0.084], [0.07, 0.045, 0.05], [0.082, 0.01, 0.01]], { seg: n(8), rings: n(9) });
    const mit = new THREE.Group(); mit.position.set(0, -L * S, 0); sh.add(mit);
    const mi = inner(mit); mi.scale.setScalar(S * slim.hand);
    add(new THREE.SphereGeometry(r, n(9), n(7)), M.mitten, mi, { p: V3(0, -r * 0.92, 0), s: [0.9, 1.08, 1] });
    add(new THREE.SphereGeometry(r * 0.42, n(6), n(5)), M.mitten, mi, { p: V3(-s * r * 0.35, -r * 0.6, r * 0.92), s: [0.9, 1.25, 1], r: [-0.5, 0, 0] });
    add(ring(-0.005, 0.058, 0.06, 0.026, 0.026, { rings: n(9), seg: n(5) }), M.mitten, mi);
    const limb = soft(sleeve, M.shirt, sh, mit, L * S, 1, slim.arm); own('top', limb.mesh); own('hands', mi); pm.limbs.arm.push(limb); pm.sleeves.push(limb.mesh);
    pm.arms.push(sh); pm.mittens.push(mit);
  }
  // head (neck pivot) with the painted face on a shell
  const head = (pm.head = new THREE.Group()); head.position.y = (D.neck - D.hip) * S; torso.add(head);
  const H = inner(head, 0, D.head * S, 0);
  const hr = [0.4, 0.37, 0.37], k0 = hr[0] / 0.37, nr = pm.resident ? 0.095 : 0.06;
  const hg = headGeo({ r: hr, ws: n(18), hs: n(12), jaw: 0.02, cheek: 0.06, soft: 0.8 });
  add(hg, M.skin, H);
  pm.headFit = { y: D.head * S, k: hr[0] * S / 0.36 }; // for hats, hoods and glasses made for the classic head (PlayerModel._applyLook)
  const faces = faceTextures(pm.features?.faceStyle, pm.resident);
  if (faces) {
    const fm = pm._mat(0xffffff); fm.map = faces[0]; fm.transparent = true; fm.alphaTest = 0.35; fm.depthWrite = false;
    // The shell already clears the skin. A slope-dependent depth offset
    // pulls the eyes in front of the fringe at grazing angles.
    fm.polygonOffset = true; fm.polygonOffsetUnits = -1; fm.needsUpdate = true;
    // The rear UVs jump from one side of the face to the other. A triangle
    // across that jump can paint a strip of eye through the back of the hair.
    const paint = hg.clone(), indices = hg.index.array, p = hg.attributes.position, front = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      if (Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) > 0) front.push(a, b, c);
    }
    paint.setIndex(front);
    const shell = add(paint, fm, H); shell.castShadow = false; shell.scale.setScalar(1.004); shell.renderOrder = 1;
    pm._faceMat = fm; pm._faces = faces;
  }
  add(new THREE.SphereGeometry(nr, n(8), n(6)), M.cheek, H, { p: V3(0, -0.055 * k0, hr[2] * 0.985 + nr * 0.3), s: [1.12, 0.95, 0.9] });
  if (!longHair) for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.075 * k0, n(7), n(6)), M.skin, H, { p: V3(s * hr[0] * 1.02, -0.02, -0.01), s: [0.5, 1, 0.8] });
  // (Lass's ears are under her hair)
  // hair: a whole head of it (ladHair.js). PlayerModel._applyLook shows the parts that suit what he wears on his head
  pm.hair = {}; for (const { part, geo } of longHair ? lassHair() : hairParts((pts, w, th) => lock(pts, w, th, { seg: n(6), rings: n(5), pow: 0.6 }))) { const m = add(geo, M.hair, H); m.visible = part === 'pressed' || part === 'fringe'; (pm.hair[part] ||= []).push(m); if (longHair) (pm.cloth || pm.hem).falls.push(new Fall(m)); } // he starts in his bobble hat
  // beanie: tall dome tipping back, fat rolled cuff, white stripe, bobble on its own pivot
  const hat = (pm.hat = new THREE.Group()); own('hat', hat); hat.position.set(0, (D.head + 0.165 * k0) * S, -0.015 * S); hat.rotation.x = -0.17; head.add(hat);
  const hi = inner(hat);
  add(loft([[0.0, 0.365, 0.36], [0.09, 0.372, 0.366], [0.2, 0.338, 0.333, -0.012], [0.31, 0.25, 0.246, -0.05], [0.415, 0.14, 0.14, -0.1], [0.47, 0.05, 0.05, -0.135], [0.48, 0.01, 0.01, -0.14]].map((v) => v.map((x) => x * k0)), { seg: n(14), rings: n(9) }), M.hat, hi);
  add(ring(0.235 * k0, 0.302 * k0, 0.298 * k0, 0.03 * k0, 0.03 * k0, { rings: n(14), seg: n(4) }), M.stripe, hi, { p: V3(0, 0, -0.022 * k0) });
  add(ring(0.045 * k0, 0.365 * k0, 0.36 * k0, 0.066 * k0, 0.074 * k0, { rings: n(18), seg: n(7) }), M.hatDark, hi);
  pm.pom = new THREE.Group(); pm.pom.position.set(0, 0.47 * k0 * S, -0.14 * k0 * S); hat.add(pm.pom);
  add(new THREE.IcosahedronGeometry(0.128 * k0, Math.max(1, q - 1)), M.pom, inner(pm.pom), { p: V3(0, 0.128 * k0 * 0.72, 0) });
  // the animation's face handles: eye and mouth scales choose the painted face (see PlayerModel.update)
  pm.eyes = new THREE.Group(); head.add(pm.eyes); pm.pupils = [new THREE.Object3D(), new THREE.Object3D()]; pm.pupils[0].position.x = -0.12; pm.pupils[1].position.x = 0.12; pm.eyes.add(...pm.pupils);
  pm.mouth = new THREE.Object3D(); head.add(pm.mouth);
}
// called each frame after the classic eye / mouth animation: pick the painted face that matches it
export function updateSuccessorFace(pm) {
  const f = pm._faces; if (!f || !pm._faceMat) return;
  const shut = pm.eyes.scale.y < 0.5, wide = pm.mouth.scale.y > 0.75, mien = pm.mien;
  const worn = mien === 'tired' || mien === 'sleepy';
  const t = mien ? f.mix(mien === 'wink' ? 'wink' : shut ? 'shut' : mien === 'tired' ? 'weary' : mien === 'sleepy' ? 'heavy' : 'open', !worn ? 'smile' : wide ? 'open' : 'flat') : shut ? f[1] : wide ? f[2] : f[0];
  if (pm._faceMat.map !== t) { pm._faceMat.map = t; }
}

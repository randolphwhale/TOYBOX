// fold "Paperfold Kingdom": palette, washi-paper textures (small CanvasTextures, lazily made, cached) and model helpers.
// Pure builders, nothing runs at import. Every helper returns an Object3D with origin at bottom-centre, front +Z.
// The shared fkit has no 'fold' palette, so all colours come from C (fkit's F.m(hex) still gives cached toon materials).
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { boxUV } from '../../terrain/index.js';

export const C = {
  kraft: 0xc8a26b, kraftDark: 0x9c7a48, kraftLight: 0xe2c89a, card: 0xb98a52, cardDark: 0x8a6236,
  paper: 0xf7f3ea, cream: 0xfff6dc, red: 0xe8443a, blue: 0x2b6cff, yellow: 0xffc93a, green: 0x3bb273, orange: 0xff8a2e,
  pink: 0xff8fb1, purple: 0x8a5ad6, teal: 0x2ec4b6, ink: 0x1e1e26, inkBlue: 0x1d2a5c, gold: 0xffd35a, steel: 0xb8c0cc,
  steelDark: 0x6c7480, glue: 0xeef2e0, ash: 0x3a3436, flame: 0xff7a2a, wood: 0xd9a066, eraser: 0xff9fb0, lead: 0x4a4a52,
};
export const CHAN_HEX = { A: 0xff4d4d, B: 0x4d8dff, C: 0x52d06a, D: 0xffd23f, E: 0x9b6bff, F: 0xff9a2e, G: 0x2ec4b6, H: 0xff7ab8 };
export const FK = (kit) => fkit(kit, 'fold');

// ------------------------------------------------------------------ shared geometry cache
const GEO = new Map();
export function G(key, make) { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; }

// ------------------------------------------------------------------ washi textures (64x64 canvas, repeat wrap)
const TEX = new Map();
const hex = (c) => '#' + new THREE.Color(c).getHexString();
const WASHI = {
  // [base, pattern, painter]
  dots: [C.red, C.paper, (g, a, b) => { g.fillStyle = b; for (const [x, y] of [[16, 16], [48, 16], [32, 32], [16, 48], [48, 48], [0, 32], [64, 32], [32, 0], [32, 64]]) { g.beginPath(); g.arc(x, y, 5, 0, 6.3); g.fill(); } }],
  stripes: [C.blue, C.paper, (g, a, b) => { g.fillStyle = b; for (let i = -64; i < 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 6, 0); g.lineTo(i + 70, 64); g.lineTo(i + 64, 64); g.fill(); } }],
  waves: [C.inkBlue, 0x8fb4ff, (g, a, b) => { g.strokeStyle = b; g.lineWidth = 2.5; for (let y = 0; y <= 64; y += 16) for (let x = (y / 16) % 2 ? 0 : 16; x <= 64; x += 32) for (const r of [14, 9, 4]) { g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.stroke(); } }],
  checker: [C.green, 0x1f7a48, (g, a, b) => { g.fillStyle = b; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) g.fillRect(x * 16, y * 16, 16, 16); }],
  sakura: [C.pink, 0xfff0f5, (g, a, b) => { g.fillStyle = b; for (const [cx, cy] of [[18, 18], [48, 44], [52, 10]]) for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(t) * 5, cy + Math.sin(t) * 5, 4, 2.6, t, 0, 6.3); g.fill(); } g.fillStyle = '#ffd35a'; for (const [cx, cy] of [[18, 18], [48, 44], [52, 10]]) { g.beginPath(); g.arc(cx, cy, 2, 0, 6.3); g.fill(); } }],
  grid: [C.paper, 0x9fc4ff, (g, a, b) => { g.strokeStyle = b; g.lineWidth = 1; for (let i = 0; i <= 64; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); } }],
  ruled: [C.cream, 0x7fa8ff, (g, a, b) => { g.strokeStyle = b; g.lineWidth = 1.5; for (let y = 8; y < 64; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); } g.strokeStyle = '#ff8a8a'; g.beginPath(); g.moveTo(10, 0); g.lineTo(10, 64); g.stroke(); }],
  kraft: [C.kraft, 0xb08a55, (g, a, b) => { g.fillStyle = b; let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); for (let i = 0; i < 90; i++) g.fillRect(r() * 64, r() * 64, 1 + r() * 5, 1); }],
  card: [C.card, 0xa07440, (g, a, b) => { g.fillStyle = b; for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 3, 64); }],
  gold: [C.yellow, 0xffe9a0, (g, a, b) => { g.strokeStyle = b; g.lineWidth = 2; for (let i = 0; i < 64; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(0, i); g.stroke(); g.beginPath(); g.moveTo(64, i); g.lineTo(i, 64); g.stroke(); } }],
  scales: [C.red, 0xffb020, (g, a, b) => { g.strokeStyle = b; g.lineWidth = 2; for (let y = 0; y <= 64; y += 12) for (let x = (y / 12) % 2 ? 0 : 8; x <= 64; x += 16) { g.beginPath(); g.arc(x, y, 8, 0, Math.PI); g.stroke(); } }],
};
export const WASHI_NAMES = Object.keys(WASHI);
function washiTex(name) {
  if (TEX.has(name)) return TEX.get(name);
  let t = null;
  try {
    if (typeof document !== 'undefined') {
      const [base, pat, paint] = WASHI[name] || WASHI.kraft;
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
      g.fillStyle = hex(base); g.fillRect(0, 0, 64, 64); paint(g, hex(base), hex(pat));
      t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.pattern = true; // repeating pattern: kit.mesh keeps it square on every face (p1_texture)
    }
  } catch (e) { t = null; }
  TEX.set(name, t); return t;
}
// cached toon material for a washi pattern (falls back to the pattern's base colour without a DOM)
export function washi(kit, name = 'kraft', o) {
  const t = washiTex(name); const base = (WASHI[name] || WASHI.kraft)[0];
  return t ? kit.mat(0xffffff, { map: t, ...o }) : kit.mat(base, o);
}
export const M = (kit, c) => (c && c.isMaterial ? c : typeof c === 'string' ? washi(kit, c) : kit.mat(c));
export const inkMat = (kit) => kit.mat(C.ink);
export const dbl = (kit, c) => (c && c.isMaterial ? c : typeof c === 'string' ? washi(kit, c, { side: THREE.DoubleSide }) : kit.mat(c, { side: THREE.DoubleSide })); // pattern names ('dots') were magenta

// ------------------------------------------------------------------ primitives
// crisp paper slab (tiny rounding) in a colour or washi pattern
export function sheet(kit, w, h, d, c = C.paper, r = 0.03) { return kit.roundedBox(w, h, d, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01), M(kit, c)); }
// flat triangle (double-sided) in the XY plane, base on y=0 from -w/2..w/2, apex at (ax, h)
export function tri(kit, w, h, c, ax = 0) {
  const geo = G(`tri${w}_${h}_${ax}`, () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, ax, h, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([-w / 2, 0, w / 2, 0, ax, h], 2)); g.computeVertexNormals(); return g; }); // metre UVs: a washi pattern shows instead of one texel
  const m = kit.mesh(geo, dbl(kit, c)); return m;
}
// faceted origami solid (octahedron, non-indexed -> crisp facets)
export function facet(kit, r, c, sx = 1, sy = 1, sz = 1) {
  const geo = G(`oct${r}_${sx}_${sy}_${sz}`, () => { const g = new THREE.OctahedronGeometry(r, 0); g.scale(sx, sy, sz); g.translate(0, r * sy, 0); return g; });
  return kit.mesh(geo, M(kit, c));
}
export function gem(kit, r, c, detail = 0) {
  const geo = G(`ico${r}_${detail}`, () => { const g = new THREE.IcosahedronGeometry(r, detail); g.translate(0, r, 0); return g; });
  return kit.mesh(geo, M(kit, c));
}
// low-poly faceted cone/pyramid
export function pyramid(kit, r, h, c, seg = 4) {
  const geo = G(`pyr${r}_${h}_${seg}`, () => { const g = new THREE.ConeGeometry(r, h, seg, 1).toNonIndexed(); g.computeVertexNormals(); g.translate(0, h / 2, 0); boxUV(g, 1, 1, { mode: 'facet' }); return g; }); // p2_reds: metre UVs on each facet (a washi tier was one pattern smeared round the cone)
  return kit.mesh(geo, M(kit, c));
}
export function crease(kit, len, alongX = true, c = C.kraftDark) { const b = kit.box(alongX ? len : 0.025, 0.012, alongX ? 0.025 : len, c); b.castShadow = false; return b; }
export const at = (o, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
export const named = (o, n) => { o.name = n; return o; };
export const refs = (g, o) => { g.userData.refs = { ...(g.userData.refs || {}), ...o }; return g; };

// ------------------------------------------------------------------ origami figures
// origami crane: diamond body, two triangle wings (named wingL/wingR groups), neck + tail spikes
export function crane(kit, c = C.paper, s = 1, wingC) {
  const g = kit.group();
  const body = facet(kit, 0.3 * s, c, 0.8, 0.55, 1.4); body.position.y = 0.1 * s; g.add(body);
  for (const sx of [-1, 1]) {
    const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(0, 0.32 * s, 0); g.add(w);
    const t = tri(kit, 0.6 * s, 0.9 * s, wingC ?? c, 0.1 * s); t.rotation.set(-Math.PI / 2, 0, -sx * Math.PI / 2); w.add(t);
  }
  const neck = pyramid(kit, 0.06 * s, 0.7 * s, c, 3); neck.rotation.x = 0.9; neck.position.set(0, 0.3 * s, 0.25 * s); g.add(neck);
  const head = pyramid(kit, 0.05 * s, 0.22 * s, C.red, 3); head.rotation.x = 2.1; head.position.set(0, 0.78 * s, 0.68 * s); g.add(head);
  const tail = pyramid(kit, 0.06 * s, 0.65 * s, c, 3); tail.rotation.x = -0.9; tail.position.set(0, 0.3 * s, -0.25 * s); g.add(tail);
  return g;
}
// origami frog: faceted body + folded legs
export function frog(kit, c = C.green, s = 1) {
  const g = kit.group();
  const b = facet(kit, 0.5 * s, c, 1.1, 0.55, 1.2); g.add(b);
  for (const sx of [-1, 1]) {
    const leg = pyramid(kit, 0.22 * s, 0.5 * s, c, 3); leg.rotation.set(-1.2, 0, sx * 0.4); leg.position.set(sx * 0.45 * s, 0.15 * s, -0.35 * s); leg.name = sx < 0 ? 'legBL' : 'legBR'; g.add(leg);
    const fl = pyramid(kit, 0.12 * s, 0.35 * s, c, 3); fl.rotation.set(0.6, 0, sx * 0.3); fl.position.set(sx * 0.35 * s, 0.05 * s, 0.4 * s); fl.name = sx < 0 ? 'legFL' : 'legFR'; g.add(fl);
    const eye = kit.sphere(0.12 * s, C.paper); eye.position.set(sx * 0.22 * s, 0.45 * s, 0.32 * s); g.add(eye);
    const pu = kit.sphere(0.06 * s, C.ink); pu.position.set(sx * 0.22 * s, 0.5 * s, 0.42 * s); g.add(pu);
  }
  return g;
}
// paper plane (dart shape)
export function plane(kit, c = C.paper, s = 1, stripe = C.red) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const w = tri(kit, 0.9 * s, 2.0 * s, c, -sx * 0.45 * s); w.rotation.x = Math.PI / 2; w.position.set(sx * 0.45 * s, 0.25 * s, -0.9 * s); g.add(w); }
  const keel = kit.box(0.05 * s, 0.22 * s, 1.5 * s, c); keel.position.set(0, 0.04 * s, -0.3 * s); g.add(keel);
  const st = kit.box(0.06 * s, 0.02 * s, 1.6 * s, stripe); st.position.set(0, 0.26 * s, -0.1 * s); g.add(st);
  return g;
}
// paper boat
export function boat(kit, c = C.paper, s = 1) {
  const g = kit.group();
  const hull = kit.mesh(G('boatHull', () => { const sh = new THREE.Shape(); sh.moveTo(-1, 0.5); sh.lineTo(-0.6, 0); sh.lineTo(0.6, 0); sh.lineTo(1, 0.5); sh.lineTo(-1, 0.5); const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: false }); geo.translate(0, 0, -0.35); geo.rotateY(Math.PI / 2); return geo; }), M(kit, c));
  hull.scale.setScalar(s); g.add(hull);
  const sail = pyramid(kit, 0.45 * s, 0.9 * s, c, 4); sail.scale.z = 0.25;
  sail.geometry = G('sail' + s, () => kit.boxUV(sail.geometry.clone(), [1, 1, 0.25], s, { mode: 'facet' })); sail.position.y = 0.45 * s; g.add(sail);
  return g;
}
// pinwheel head (4 curled triangle blades), group named 'rotor' spinning about Z
export function pinwheel(kit, r = 0.6, cols = [C.red, C.blue, C.yellow, C.green]) {
  const g = kit.group(); const rot = kit.group(); rot.name = 'rotor'; g.add(rot);
  for (let i = 0; i < 4; i++) { const t = tri(kit, r, r, cols[i % cols.length], r / 2); t.rotation.z = (i * Math.PI) / 2; t.rotation.y = 0.35; rot.add(t); }
  const pin = kit.sphere(0.07, C.gold); pin.position.set(0, -0.07, 0.05); rot.add(pin);
  return g;
}
// pencil (lies along +Y): wood cone tip + graphite, hex body
export function pencil(kit, len = 2, r = 0.15, c = C.yellow) {
  const g = kit.group();
  const body = kit.cyl(r, r, len, c, 6); g.add(body);
  const tip = kit.cone(r, r * 2.6, C.wood, 6); tip.position.y = len; g.add(tip);
  const lead = kit.cone(r * 0.35, r * 0.9, C.lead, 6); lead.position.y = len + r * 1.7; g.add(lead);
  const band = kit.cyl(r * 1.03, r * 1.03, r * 1.1, C.steel, 10); band.position.y = -r * 1.1; g.add(band);
  const er = kit.cyl(r, r, r * 1.2, C.eraser, 10); er.position.y = -r * 2.3; g.add(er);
  return g;
}
// ink brush (handle along +Y, bristle tip at top)
export function brush(kit, len = 1, c = C.red) {
  const g = kit.group(); g.add(kit.cyl(0.045, 0.05, len, c, 8));
  const ferrule = kit.cyl(0.06, 0.05, 0.12, C.gold, 8); ferrule.position.y = len; g.add(ferrule);
  const tuft = kit.cone(0.07, 0.3, C.ink, 8); tuft.position.y = len + 0.12; g.add(tuft);
  return g;
}
// paper lantern (chochin) with ribs
export function lantern(kit, r = 0.4, h = 0.7, c = C.red, lit = true) {
  const g = kit.group();
  const body = kit.blob(r, kit.mat(c, lit ? { emissive: c, emissiveIntensity: 0.45 } : undefined), undefined, 1, h / (2 * r), 1); body.position.y = 0.06; g.add(body);
  for (let i = 1; i < 4; i++) { const rib = kit.mesh(G(`rib${r}_${i}`, () => { const t = new THREE.TorusGeometry(r * Math.sin((i / 4) * Math.PI) * 1.01, 0.012, 4, 20); t.rotateX(Math.PI / 2); return t; }), C.ink); rib.position.y = 0.06 + (i / 4) * h; g.add(rib); }
  for (const y of [0, h + 0.06]) { const cap = kit.cyl(r * 0.45, r * 0.45, 0.07, C.ink, 10); cap.position.y = y; g.add(cap); }
  return g;
}
// thin black brush-stroke rim on a box top (ink outline accent)
export function inkRim(kit, w, d, y = 0, t = 0.05) {
  const g = kit.group(); const m = inkMat(kit);
  for (const [bw, bd, x, z] of [[w, t, 0, d / 2], [w, t, 0, -d / 2], [t, d, w / 2, 0], [t, d, -w / 2, 0]]) { const b = kit.box(bw, t, bd, m); b.position.set(x, y, z); b.castShadow = false; g.add(b); }
  return g;
}
// paper-doll style body for humanoid paper foes: flat torso card + head card
export function paperDoll(kit, s = 1, body = C.blue, head = C.paper, pattern) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const leg = sheet(kit, 0.16 * s, 0.45 * s, 0.08 * s, C.ink); leg.position.x = sx * 0.13 * s; g.add(leg); }
  const torso = sheet(kit, 0.62 * s, 0.6 * s, 0.14 * s, pattern || body); torso.position.y = 0.42 * s; g.add(torso);
  const sash = kit.box(0.64 * s, 0.08 * s, 0.16 * s, C.ink); sash.position.y = 0.55 * s; g.add(sash);
  const hd = sheet(kit, 0.5 * s, 0.46 * s, 0.12 * s, head); hd.position.y = 1.02 * s; hd.name = 'head'; g.add(hd);
  return g;
}
// helper: ember/flame cone tuft (for burning visuals)
export function flameTuft(kit, s = 1) {
  const g = kit.group(); const m = kit.mat(C.flame, { emissive: C.flame, emissiveIntensity: 1 }); const m2 = kit.mat(C.yellow, { emissive: C.yellow, emissiveIntensity: 1 });
  for (let i = 0; i < 3; i++) { const f = kit.cone(0.18 * s, 0.5 * s, i ? m : m2, 5); f.position.set(Math.cos(i * 2.1) * 0.12 * s, 0, Math.sin(i * 2.1) * 0.12 * s); f.castShadow = false; g.add(f); }
  return g;
}
export const unlit = (o) => { o.traverse?.((m) => { if (m.isMesh) m.castShadow = false; }); return o; };

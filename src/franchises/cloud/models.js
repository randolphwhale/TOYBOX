// cloud "Cloudcastle Cadets": palette + shared model helpers (sky blue, canvas white, cadet red, copper, storm slate).
// Pure builders (no work at import). Every helper returns an Object3D with origin at bottom-centre, front +Z (unless stated).
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { ball, cylC, coneC, torusC } from '../../parts/enemies_models.js';

export { ball, cylC, coneC, torusC };
export const PAL = {
  base: 0xeaf4ff, dark: 0x3a4658, light: 0xffffff, accent: 0xd8342c, glow: 0x9fe8ff, trim: 0xc87a3a, metal: 0xc87a3a,
  sky: 0x8cc8f5, skyDeep: 0x4f94d8, canvas: 0xf6f2e6, canvasDark: 0xe2d9c2, cadet: 0xd8342c, cadetDark: 0x9e2420, copper: 0xc87a3a, copperDark: 0x8e5428,
  storm: 0x5a6678, stormDark: 0x3a4658, wood: 0x9a6a40, woodDark: 0x6e4a2c, woodLight: 0xc89a66, gold: 0xf2c14e, navy: 0x2a3a6a,
  grass: 0x7ccf5a, grassDark: 0x5aae42, rock: 0xa9b2c4, rockDark: 0x77809a, cloud: 0xffffff, cloudShade: 0xdbe8f7, rope: 0xd9c08a,
  iron: 0x4a5060, bolt: 0xfff36a, teal: 0x3fc0b0, pink: 0xffb0c8,
};
export const C = PAL;
// fkit with the cloud palette layered in + g(name, k) = emissive material
export function CK(kit) {
  const F = fkit(kit, 'cloud'); Object.assign(F.pal, PAL);
  F.g = (name = 'glow', k = 0.9) => { const c = typeof name === 'number' ? name : PAL[name] ?? name; return kit.mat(c, { emissive: c, emissiveIntensity: k }); };
  F.t = (name, op = 0.5) => { const c = typeof name === 'number' ? name : PAL[name] ?? name; return kit.mat(c, { transparent: true, opacity: op }); };
  return F;
}
const lazy = (fn) => { let v = null; return () => (v ||= fn()); };
// shared unit tube along +Z (for streaks)
export const streakGeo = lazy(() => { const g = new THREE.BoxGeometry(0.08, 0.04, 1); g.userData.shared = true; return g; });

// ---------- cloud puffs ----------
// a fluffy cumulus cluster (w x h x d roughly), bottom at 0. shade = flat darker underside
export function puff(kit, w = 2, h = 1, d = 2, mat, shade = true) {
  const F = CK(kit); const m = mat || F.m('cloud'); const g = kit.group();
  const n = Math.max(3, Math.round((w + d) * 1.2)); let seed = (w * 13 + d * 7 + h * 3) | 0;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5; const rr = 0.55 + rnd() * 0.25;
    const r = Math.min(w, d) * (0.22 + rnd() * 0.12); const b = kit.blob(r, m, undefined, 1.1, h / (r * 2) * 0.9, 1);
    b.position.set(Math.cos(a) * (w / 2 - r * 0.7) * rr * 1.2, 0, Math.sin(a) * (d / 2 - r * 0.7) * rr * 1.2); g.add(b);
  }
  const top = kit.blob(Math.min(w, d) * 0.36, m, undefined, w / Math.min(w, d), h / (Math.min(w, d) * 0.72), d / Math.min(w, d)); g.add(top);
  if (shade) { const s = kit.cyl(Math.min(w, d) * 0.42, Math.min(w, d) * 0.38, 0.06, F.m('cloudShade'), 14); s.scale.set(w / Math.min(w, d), 1, d / Math.min(w, d)); s.position.y = 0.02; g.add(s); }
  return g;
}
// floating sky island: grassy disc top (top surface at y = h) with a rocky stalactite underside below 0... origin at the TOP-bottom
// (bottom-centre of the solid slab; the rock cone hangs below y=0)
export function islandChunk(kit, w = 6, d = 6, h = 1, o = {}) {
  const F = CK(kit); const g = kit.group(); const r = Math.min(w, d) / 2;
  const slab = kit.cyl(r, r * 0.92, h, F.m(o.rock || 'rock'), 12); slab.scale.set(w / (2 * r), 1, d / (2 * r)); g.add(slab);
  const grass = kit.cyl(r * 1.02, r * 1.02, 0.25, F.m(o.top || 'grass'), 12); grass.scale.copy(slab.scale); grass.position.y = h - 0.18; g.add(grass);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; const lip = kit.blob(r * 0.16, F.m(o.top === 'cloud' ? 'cloudShade' : 'grassDark'), undefined, 1.2, 0.6, 1); lip.position.set(Math.cos(a) * r * 0.98 * slab.scale.x, h - 0.32, Math.sin(a) * r * 0.98 * slab.scale.z); g.add(lip); }
  const cone = kit.cone(r * 0.9, r * 1.4, F.m('rockDark'), 9); cone.rotation.x = Math.PI; cone.scale.set(slab.scale.x, 1, slab.scale.z); cone.position.y = 0; g.add(cone);
  for (let i = 0; i < 4; i++) { const a = i * 1.7; const st = kit.cone(r * 0.25, r * 0.7, F.m('rock'), 6); st.rotation.x = Math.PI; st.position.set(Math.cos(a) * r * 0.5 * slab.scale.x, 0, Math.sin(a) * r * 0.5 * slab.scale.z); g.add(st); }
  return g;
}
// wooden airship hull (length along Z), deck top at y = h. Origin bottom of keel.
export function hullMesh(kit, len = 6, wid = 2.4, h = 1.4, o = {}) {
  const F = CK(kit); const g = kit.group();
  const body = kit.blob(wid / 2, F.m(o.hull || 'wood'), undefined, 1, (h * 1.2) / wid, len / wid); body.position.y = -h * 0.35; g.add(body);
  const cap = kit.box(wid * 1.01, h * 0.62, len * 0.86, F.m(o.hull || 'wood')); cap.position.y = h * 0.38; g.add(cap);
  const band = kit.box(wid * 1.04, 0.16, len * 0.86, F.m(o.band || 'cadet')); band.position.y = h * 0.62; g.add(band);
  const deck = kit.box(wid * 0.96, 0.1, len * 0.84, F.m('woodLight')); deck.position.y = h - 0.095; g.add(deck); // top 5 mm above the hull cap: no z-fight
  for (let i = 0; i < 5; i++) { const pl = kit.box(0.03, 0.02, len * 0.84, F.m('woodDark')); pl.position.set(-wid * 0.4 + i * wid * 0.2, h + 0.004, 0); g.add(pl); }
  const bow = coneC(kit, wid * 0.36, len * 0.18, F.m(o.hull || 'wood'), 6); bow.rotation.x = Math.PI / 2; bow.position.set(0, h * 0.55, len * 0.5); bow.scale.set(1.3, 1, 0.8); g.add(bow);
  const fig = ball(kit, 0.16, F.m('gold')); fig.position.set(0, h * 0.8, len * 0.58); g.add(fig);
  return g;
}
// deck railing along X (len), posts every ~0.8m
export function railing(kit, len = 4, h = 0.8, mat = 'woodDark') {
  const F = CK(kit); const g = kit.group(); const n = Math.max(2, Math.round(len / 0.8) + 1);
  for (let i = 0; i < n; i++) { const p = kit.box(0.08, h, 0.08, F.m(mat)); p.position.x = -len / 2 + (len * i) / (n - 1); g.add(p); }
  const top = kit.box(len + 0.1, 0.08, 0.12, F.m('copper')); top.position.y = h; g.add(top); return g;
}
// striped gas balloon (centre at y = r), stripes of 'a' / 'b'
export function balloon(kit, r = 1, a = 'cadet', b = 'canvas', stretch = 1.15, solid = false) {
  const F = CK(kit); const g = kit.group(); const n = 8;
  // Keep the cap and copper rigging as distinct solid parts. Only the
  // eight sectors of the same balloon share an analytic shell.
  const panels=solid?kit.group():g;
  if(solid){
    panels.userData.solidEllipsoid={center:[0,r*stretch,0],radii:[r,r*stretch,r]};
    g.add(panels);
  }
  for (let i = 0; i < n; i++) { const geo = new THREE.SphereGeometry(r, 6, 14, (i / n) * Math.PI * 2, (Math.PI * 2) / n); geo.scale(1, stretch, 1); geo.translate(0, r * stretch, 0); panels.add(kit.mesh(geo, F.m(i % 2 ? a : b))); }
  const cap = kit.cyl(r * 0.18, r * 0.25, 0.1, F.m('copper'), 10); cap.position.y = r * stretch * 2 - 0.06; g.add(cap);
  const ring = torusC(kit, r * 0.3, 0.04, F.m('copper'), undefined, 14); ring.rotation.x = Math.PI / 2; ring.position.y = r * 0.12; g.add(ring);
  return g;
}
// propeller (spins on Z): named 'prop' group, blades in XY plane
export function propeller(kit, r = 0.6, n = 3, mat = 'woodLight') {
  const F = CK(kit); const g = kit.group(); g.name = 'prop';
  for (let i = 0; i < n; i++) { const bl = kit.box(0.14, r, 0.04, F.m(mat)); bl.geometry.translate(0, r / 2 - 0.0, 0); bl.position.y = -0; bl.rotation.z = (i / n) * Math.PI * 2; bl.position.y = 0; g.add(bl); }
  const hub = cylC(kit, 0.09, 0.09, 0.14, F.m('copper'), 10); hub.rotation.x = Math.PI / 2; g.add(hub);
  return g;
}
// canvas sail (w x h, slightly bellied): faces +Z, bottom at 0
export function sail(kit, w = 2, h = 2.4, mat = 'canvas', stripe = 'cadet') {
  const F = CK(kit); const g = kit.group();
  const geo = new THREE.PlaneGeometry(w, h, 6, 6); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2); p.setZ(i, (1 - x * x) * (1 - y * y * 0.5) * w * 0.14); }
  geo.translate(0, h / 2, 0); geo.computeVertexNormals();
  const s = kit.mesh(geo, kit.mat(F.pal[mat] ?? mat, { side: THREE.DoubleSide })); g.add(s);
  if (stripe) { const geo2 = geo.clone(); const q = geo2.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + 0.01); const st = kit.mesh(geo2, kit.mat(F.pal[stripe] ?? stripe, { side: THREE.DoubleSide })); st.scale.set(0.24, 1, 1); g.add(st); }
  return g;
}
// cadet head: round face + red cap with copper badge (for NPC-ish enemies use eyes on top)
export function tricorn(kit, s = 1, mat = 'stormDark') {
  const F = CK(kit); const g = kit.group(); const b = kit.cyl(0.32 * s, 0.34 * s, 0.06 * s, F.m(mat), 3); b.rotation.y = Math.PI; g.add(b);
  const t = kit.cyl(0.18 * s, 0.22 * s, 0.2 * s, F.m(mat), 10); g.add(t); const skull = ball(kit, 0.05 * s, F.m('canvas')); skull.position.set(0, 0.12 * s, 0.2 * s); g.add(skull); return g;
}
export function cadetCap(kit, s = 1) {
  const F = CK(kit); const g = kit.group(); const c = kit.cyl(0.22 * s, 0.24 * s, 0.16 * s, F.m('cadet'), 14); g.add(c);
  const brim = kit.box(0.3 * s, 0.03 * s, 0.16 * s, F.m('navy')); brim.position.set(0, 0.0, 0.22 * s); g.add(brim);
  const badge = ball(kit, 0.04 * s, F.m('gold')); badge.position.set(0, 0.09 * s, 0.22 * s); g.add(badge); return g;
}
// goggles band (around a head of radius r)
export function goggles(kit, r = 0.3) {
  const F = CK(kit); const g = kit.group();
  for (const sx of [-1, 1]) { const ring = torusC(kit, r * 0.28, r * 0.07, F.m('copper'), undefined, 12); ring.position.set(sx * r * 0.36, 0, r * 0.92); g.add(ring); const gl = cylC(kit, r * 0.26, r * 0.26, 0.02, F.g('glow', 0.6), 12); gl.rotation.x = Math.PI / 2; gl.position.set(sx * r * 0.36, 0, r * 0.92); g.add(gl); }
  const band = torusC(kit, r * 1.0, r * 0.06, F.m('woodDark'), undefined, 20); band.rotation.x = Math.PI / 2; g.add(band); return g;
}
// copper weather vane arrow (rotates on Y), named child 'vane'
export function vaneArrow(kit, len = 1.4) {
  const F = CK(kit); const g = kit.group(); g.name = 'vane';
  const shaft = kit.box(0.06, 0.06, len, F.m('copper')); g.add(shaft);
  const head = coneC(kit, 0.16, 0.32, F.m('copper'), 4); head.rotation.x = Math.PI / 2; head.position.set(0, 0.03, len / 2 + 0.12); g.add(head);
  const tail = kit.box(0.04, 0.36, 0.34, F.m('cadet')); tail.position.set(0, -0.12, -len / 2 + 0.1); g.add(tail); return g;
}
// lightning bolt zig-zag (in XY plane), bottom at 0
export function boltMesh(kit, h = 1, mat) {
  const F = CK(kit); const g = kit.group(); const m = mat || F.g('bolt', 1);
  const pts = [[0, h], [-0.15 * h, 0.55 * h], [0.08 * h, 0.5 * h], [-0.08 * h, 0]];
  for (let i = 0; i < 3; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const l = Math.hypot(x1 - x0, y1 - y0); const s = kit.box(0.08 * h, l, 0.05 * h, m); s.geometry.translate(0, -l / 2, 0); s.position.set(x0, y0, 0); s.rotation.z = Math.atan2(x1 - x0, -(y1 - y0)); s.castShadow = false; g.add(s); }
  return g;
}
// coil of rope (decor)
export function ropeCoil(kit, r = 0.35) { const F = CK(kit); const g = kit.group(); for (let i = 0; i < 3; i++) { const t = torusC(kit, r - i * 0.02, 0.05, F.m('rope'), undefined, 16); t.rotation.x = Math.PI / 2; t.position.y = 0.05 + i * 0.09; g.add(t); } return g; }

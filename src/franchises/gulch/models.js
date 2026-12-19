// gulch "Brasswater Gulch" shared model helpers. Rust red, sandstone, brass, steam white; chunky toon pieces.
// Everything is built lazily inside buildMesh calls (no work at import time).
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';

export const C = {
  rust: 0xb5482a, rustDark: 0x7a3a22, sand: 0xe2b27a, sandLight: 0xf3cf94, sandDark: 0xc48a52, brass: 0xd9a53a, brassDark: 0xa8782a,
  steam: 0xf5f5f0, wood: 0x8a5a2e, woodLight: 0xb57a43, woodDark: 0x5a3a22, leather: 0x7a4a2a, iron: 0x4a4f58, steel: 0x7f8a96,
  cactus: 0x5a9a4a, cactusDark: 0x3f7a36, red: 0xd8432e, cream: 0xf5ead8, black: 0x2a2228, gold: 0xffc61a, teal: 0x3aa6a0, glow: 0xffcf6e,
};
export const G = (kit) => fkit(kit, 'gulch');
export const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
export const UPV = new THREE.Vector3(0, 1, 0);

// centred sphere (kit.sphere is bottom-anchored)
export const ballC = (kit, r, c, o) => { const m = kit.sphere(r, c, o); m.geometry.translate(0, -r, 0); return m; };
// horizontal cylinder along X, centred at origin
export const cylX = (kit, r, len, c, seg = 16) => { const m = kit.cyl(r, r, len, c, seg); m.geometry.translate(0, -len / 2, 0); m.rotation.z = Math.PI / 2; return kit.group(m); };
// horizontal cylinder along Z, centred
export const cylZ = (kit, r, len, c, seg = 16) => { const m = kit.cyl(r, r, len, c, seg); m.geometry.translate(0, -len / 2, 0); m.rotation.x = Math.PI / 2; return kit.group(m); };
// rod between two points (Vector3s)
export function rod(kit, a, b, r, c, seg = 8) {
  const len = a.distanceTo(b); const m = kit.cyl(r, r, len, c, seg); m.geometry.translate(0, -len / 2, 0);
  m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(UPV, new THREE.Vector3().subVectors(b, a).normalize()); return m;
}

// upright cog (axis Z), centred
export function cog(kit, r, th, c = C.brass, teeth = 10) {
  const g = kit.group();
  const disc = kit.cyl(r * 0.8, r * 0.8, th, c, 20); disc.geometry.translate(0, -th / 2, 0); disc.rotation.x = Math.PI / 2; g.add(disc);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2; const t = kit.box(r * 0.28, r * 0.3, th, c); t.geometry.translate(0, -r * 0.15, 0);
    t.position.set(Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86, 0); t.rotation.z = -a; g.add(t);
  }
  const hub = kit.cyl(r * 0.26, r * 0.26, th * 1.4, C.brassDark, 12); hub.geometry.translate(0, -th * 0.7, 0); hub.rotation.x = Math.PI / 2; g.add(hub);
  return g;
}
// wagon wheel upright (axis X), centred
export function wagonWheel(kit, r, th = 0.12, c = C.woodDark, hubC = C.brass) {
  const g = kit.group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, th * 0.6, 6, 20), kit.mat(c)); rim.rotation.y = Math.PI / 2; rim.castShadow = true; g.add(rim);
  for (let i = 0; i < 6; i++) { const s = kit.box(th * 0.6, r * 2, th * 0.6, c); s.geometry.translate(0, -r, 0); s.rotation.x = (i / 6) * Math.PI; g.add(s); }
  const hub = cylX(kit, r * 0.2, th * 2.2, hubC, 10); g.add(hub);
  return g;
}
// barrel standing upright, bottom-centre
export function barrel(kit, r = 0.4, h = 1, c = C.wood, band = C.iron) {
  const g = kit.group();
  const b = kit.cyl(r, r * 0.88, h / 2, c, 14); b.position.y = h / 2 - 0.02; g.add(b); // halves overlap 2 cm: no coplanar caps
  const b2 = kit.cyl(r * 0.88, r, h / 2, c, 14); g.add(b2);
  for (const y of [0.12, 0.5, 0.88]) { const t = kit.cyl(r * (y === 0.5 ? 1.03 : 0.96), r * (y === 0.5 ? 1.03 : 0.96), 0.06, band, 14); t.position.y = h * y - 0.03; g.add(t); }
  const top = kit.cyl(r * 0.85, r * 0.85, 0.03, C.woodLight, 14); top.position.y = h - 0.012; g.add(top);
  return g;
}
// smokestack / pipe chimney, bottom-centre
export function stack(kit, r, h, c = C.iron, cap = C.brass) {
  const g = kit.group(); g.add(kit.cyl(r, r * 1.1, h, c, 14));
  const lip = kit.cyl(r * 1.45, r * 1.1, h * 0.12, cap, 14); lip.position.y = h; g.add(lip);
  const band = kit.cyl(r * 1.08, r * 1.08, 0.08, cap, 14); band.position.y = h * 0.4; g.add(band);
  return g;
}
// pressure gauge facing +Z: returns {g, needle}
export function gauge(kit, r = 0.22) {
  const g = kit.group();
  const rim = kit.cyl(r, r, 0.08, C.brass, 18); rim.geometry.translate(0, -0.04, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
  const face = kit.cyl(r * 0.82, r * 0.82, 0.02, C.cream, 18); face.geometry.translate(0, -0.01, 0); face.rotation.x = Math.PI / 2; face.position.z = 0.045; g.add(face);
  const red = kit.box(r * 0.35, r * 0.12, 0.01, C.red); red.position.set(r * 0.45, r * 0.42, 0.058); red.rotation.z = -0.8; g.add(red);
  const needle = kit.group(); needle.position.z = 0.06; const nm = kit.box(0.025, r * 0.75, 0.015, C.black); needle.add(nm); g.add(needle);
  return { g, needle };
}
// cowboy hat, bottom-centre
export function hat(kit, s = 1, c = C.leather, band = C.rust) {
  const g = kit.group();
  const brim = kit.cyl(0.42 * s, 0.42 * s, 0.05 * s, c, 18); brim.scale.z = 0.85; g.add(brim);
  const crown = kit.roundedBox(0.42 * s, 0.3 * s, 0.34 * s, 0.1 * s, c); crown.position.y = 0.04 * s; g.add(crown);
  const b = kit.box(0.44 * s, 0.06 * s, 0.36 * s, band); b.position.y = 0.06 * s; g.add(b);
  for (const sx of [-1, 1]) { const curl = kit.box(0.1 * s, 0.06 * s, 0.6 * s, c); curl.position.set(sx * 0.38 * s, 0.04 * s, 0); curl.rotation.z = sx * 0.6; g.add(curl); }
  return g;
}
export function topHat(kit, s = 1, c = C.black, band = C.brass) {
  const g = kit.group(); const brim = kit.cyl(0.36 * s, 0.36 * s, 0.05 * s, c, 18); g.add(brim);
  const cr = kit.cyl(0.24 * s, 0.22 * s, 0.5 * s, c, 18); cr.position.y = 0.04 * s; g.add(cr);
  const b = kit.cyl(0.235 * s, 0.235 * s, 0.09 * s, band, 18); b.position.y = 0.08 * s; g.add(b);
  return g;
}
// five-point sheriff star facing +Z, centred
export function badge(kit, r = 0.3, c = C.gold) {
  const g = kit.group(); const s = kit.star(r, 0.08, c, { emissive: c, emissiveIntensity: 0.25 }); s.position.y = -r; g.add(s);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const b = ballC(kit, r * 0.12, c); b.position.set(Math.sin(a) * r * 0.98, Math.cos(a) * r * 0.98 - 0.04, 0.03); g.add(b); }
  return g;
}
// soft steam puff cluster, bottom-centre
export function puff(kit, s = 1) {
  const m = kit.mat(C.steam, { transparent: true, opacity: 0.85 }); const g = kit.group();
  for (const [x, y, z, r] of [[0, 0.3, 0, 0.32], [0.25, 0.45, 0.05, 0.24], [-0.22, 0.42, -0.05, 0.22], [0.05, 0.65, 0, 0.2]]) { const b = kit.mesh(new THREE.SphereGeometry(r * s, 10, 8), m); b.position.set(x * s, y * s, z * s); b.castShadow = false; g.add(b); }
  return g;
}
// rivet row along X at height y on the +Z face
export function rivetRow(kit, w, y, z, n = 5, c = C.brass, r = 0.05) {
  const g = kit.group(); for (let i = 0; i < n; i++) { const b = ballC(kit, r, c); b.position.set(-w / 2 + (w / (n - 1)) * i, y, z); g.add(b); } return g;
}
// plank (bottom-centre) with darker trim
export const plank = (kit, w, h, d, c = C.woodLight) => kit.roundedBox(w, h, d, Math.min(0.03, h / 2 - 0.005), c);
// emissive lamp bulb
export const bulb = (kit, r = 0.1, c = C.glow) => { const m = kit.sphere(r, c, { emissive: c, emissiveIntensity: 1 }); m.castShadow = false; return m; };
// little bandana triangle facing +Z, centred
export function bandana(kit, w = 0.5, c = C.red) { const m = kit.cone(w * 0.5, w * 0.5, c, 3); m.rotation.x = Math.PI; m.scale.z = 0.35; return m; }
// mustache facing +Z, centred
export function stache(kit, w = 0.36, c = C.woodDark) {
  const g = kit.group(); for (const sx of [-1, 1]) { const m = ballC(kit, w * 0.22, c); m.scale.set(1.5, 0.6, 0.7); m.position.x = sx * w * 0.24; m.rotation.z = sx * -0.3; g.add(m); } return g;
}

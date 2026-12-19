// Starhopper Squadron shared model helpers: glossy navy/white hull, signal-orange trim, cyan emissive strips.
// Everything is built lazily inside buildMesh calls (no work at import time). Materials come from fkit's cache.
import { fkit } from '../_shared/fkit.js';

export const SF = (kit) => fkit(kit, 'star');
export const CYAN = 0x39e6ff, ORANGE = 0xff8a1f, NAVY = 0x1f2a5c, HULL = 0xe6ebf3, RED = 0xff4d5e, LIME = 0x8cff6a, VIOLET = 0xa77bff;

// glossy-looking hull material (toon + strong rim comes from kit.mat)
export const glowMat = (kit, c, k = 1) => kit.mat(c, { emissive: c, emissiveIntensity: k });
export const glassMat = (kit, c = 0x9feaff, o = 0.45) => kit.mat(c, { transparent: true, opacity: o, emissive: c, emissiveIntensity: 0.25, depthWrite: false });

export function at(o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }
export function noShadow(o) { o.traverse((m) => { if (m.isMesh) m.castShadow = false; }); return o; }

// riveted hull block with orange edge trim and a cyan strip on the front face
export function hullBlock(kit, w, h, d, { color = 'hull', strip = true, trim = true, r = 0.1 } = {}) {
  const F = SF(kit); const g = kit.group();
  g.add(F.panel(w, h, d, color, r));
  if (trim) for (const s of [-1, 1]) g.add(at(F.trim(w + 0.02, 0.1, 0.12, 'accent'), 0, h - 0.14, s * (d / 2 - 0.04)));
  if (strip) g.add(at(F.glowStrip(Math.max(0.3, w * 0.7), 'glow', 0.06), 0, h * 0.45, d / 2 + 0.02));
  return g;
}
// flying saucer body (radius r), origin at bottom
export function saucer(kit, r = 0.6, { dome = CYAN, body = 'hull', ring = 'accent' } = {}) {
  const F = SF(kit); const g = kit.group();
  const low = kit.cyl(r * 0.55, r, r * 0.28, F.m(body), 20); g.add(low);
  const rim = kit.cyl(r * 1.04, r * 1.04, r * 0.08, F.m(ring), 24); rim.position.y = r * 0.24; g.add(rim);
  const top = kit.cyl(r * 0.85, r * 1.0, r * 0.18, F.m('navy'), 20); top.position.y = r * 0.3; g.add(top);
  const dm = kit.sphere(r * 0.42, kit.mat(dome, { emissive: dome, emissiveIntensity: 0.35 })); dm.position.y = r * 0.32; dm.scale.y = 0.8; g.add(dm);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = kit.sphere(r * 0.07, glowMat(kit, CYAN)); l.position.set(Math.sin(a) * r * 0.93, r * 0.22, Math.cos(a) * r * 0.93); l.castShadow = false; g.add(l); }
  return g;
}
// cockpit visor face plate (glowing slit)
export function visor(kit, w = 0.5, h = 0.14, c = CYAN) { const v = kit.roundedBox(w, h, 0.08, Math.min(0.05, h / 2 - 0.01), glowMat(kit, c)); v.castShadow = false; return v; }
// little antenna with a blinking ball
export function antenna(kit, h = 0.4, c = ORANGE) { const g = kit.group(); g.add(kit.cyl(0.025, 0.025, h, 0x8d9ab0, 6)); const b = kit.sphere(0.06, glowMat(kit, c)); b.position.y = h; b.castShadow = false; b.name = 'tip'; g.add(b); return g; }
// thruster nozzle with an emissive core facing -Y (or rotate)
export function thruster(kit, r = 0.15, len = 0.25) {
  const g = kit.group(); g.add(kit.cyl(r * 0.8, r, len, 0x5a6478, 12));
  const f = kit.cone(r * 0.75, len * 1.4, glowMat(kit, ORANGE, 1), 10); f.rotation.x = Math.PI; f.position.y = 0.01; f.castShadow = false; f.name = 'flame'; g.add(f); return g;
}
// simple blaster model (hand gear)
export function blasterModel(kit, { len = 0.55, body = 'hull', barrel = 'navy', glow = CYAN, fat = 1 } = {}) {
  const F = SF(kit); const g = kit.group();
  g.add(at(F.panel(0.18 * fat, 0.2 * fat, len, body, 0.05), 0, 0, 0));
  g.add(at(kit.cyl(0.05 * fat, 0.06 * fat, len * 0.5, F.m(barrel), 10), 0, 0.1 * fat, len / 2, Math.PI / 2));
  g.add(at(F.glowStrip(len * 0.6, glow, 0.04), 0, 0.2 * fat, 0, 0, Math.PI / 2));
  g.add(at(F.panel(0.12, 0.22, 0.12, 'navy', 0.03), 0, -0.2, -len * 0.2));
  g.add(at(F.trim(0.2 * fat, 0.05, 0.08, 'accent'), 0, 0.12, -len / 2 + 0.06));
  return g;
}
// star chip emblem (5-point star disc)
export function chipMesh(kit, r = 0.35, c = CYAN) {
  const g = kit.group();
  const s = kit.star(r, r * 0.45, kit.mat(c, { emissive: c, emissiveIntensity: 0.55 })); g.add(s);
  g.add(at(kit.torus(r * 1.08, r * 0.08, kit.mat(ORANGE)), 0, -r * 0.16, 0));
  return g;
}
// space rock lump (deterministic bumpy blob from a seed)
export function rockLump(kit, r = 1, c = 'rock', seed = 1) {
  const F = SF(kit); const g = kit.group();
  const m = F.m(c);
  g.add(kit.blob(r, m, undefined, 1, 0.75, 0.95));
  for (let i = 0; i < 4; i++) {
    const a = seed * 2.3 + i * 1.7; const rr = r * (0.3 + ((seed * 7 + i * 3) % 5) * 0.06);
    const b = kit.blob(rr, m, undefined, 1, 0.7, 1); b.position.set(Math.sin(a) * r * 0.65, r * 0.15 + (i % 2) * r * 0.25, Math.cos(a) * r * 0.65); g.add(b);
  }
  for (let i = 0; i < 3; i++) { const a = seed + i * 2.1; const cr = kit.cyl(r * 0.18, r * 0.22, 0.06, F.m('dust'), 12); cr.position.set(Math.sin(a) * r * 0.4, r * 1.47 - i * 0.05, Math.cos(a) * r * 0.35); g.add(cr); }
  return g;
}
// torus lying flat in XZ, centred at the origin (kit.torus stands upright with its bottom at y=0)
export function ringFlat(kit, R, r, m) { const t = kit.torus(R, r, m); t.geometry.translate(0, -(R + r), 0); t.geometry.rotateX(Math.PI / 2); t.castShadow = false; return t; }

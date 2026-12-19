// dune "Sunscript Dunes": palette + shared model helpers (sand gold, lapis, turquoise, obsidian). Pure builders, no work at import.
// Every helper returns an Object3D with origin at bottom-centre, front +Z (unless stated).
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { ball, cylC, coneC, torusC } from '../../parts/enemies_models.js';

export { ball, cylC, coneC, torusC };
export const PAL = {
  base: 0xe2b874, dark: 0x23202a, light: 0xf4e7c8, accent: 0x2a4fa8, glow: 0xffd65a, trim: 0xf2b632, metal: 0xf2b632,
  sand: 0xedcf8e, sandDark: 0xd6a85c, stone: 0xd9a868, stoneDark: 0xb98a4e, gold: 0xf2b632, lapis: 0x2a4fa8, lapisDark: 0x1b3373,
  turq: 0x2fc6b8, obsidian: 0x23202a, clay: 0xb8743a, linen: 0xf0e6cc, red: 0xc0443a, palm: 0x4f9a3a, water: 0x3fd0d8,
};
export const C = PAL;
// fkit with the dune palette layered in (fkit's shared table has no dune entry)
export function D(kit) {
  const F = fkit(kit, 'dune'); Object.assign(F.pal, PAL);
  F.g = (name = 'glow', k = 0.9) => { const c = typeof name === 'number' ? name : PAL[name] ?? name; return kit.mat(c, { emissive: c, emissiveIntensity: k }); };
  return F;
}
const lazy = (fn) => { let v = null; return () => (v ||= fn()); };
export const beamGeo = lazy(() => { const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); g.translate(0, 0.5, 0); g.userData.shared = true; return g; });
export const beamCoreGeo = lazy(() => { const g = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); g.translate(0, 0.5, 0); g.userData.shared = true; return g; });

// ---------- glyph language ----------
// a little carved glyph (gold or lapis) on a plaque, facing +Z; kind: sun moon eye scarab wave feather loop star
export function glyph(kit, kind = 'sun', s = 0.5, colorName = 'gold') {
  const F = D(kit); const g = kit.group(); const m = typeof colorName === 'number' ? kit.mat(colorName) : F.m(colorName);
  const add = (o, x, y, rz = 0) => { o.position.set(x * s, y * s, 0); o.rotation.z = rz; g.add(o); return o; };
  const bar = (w, h) => kit.box(w * s, h * s, 0.05, m);
  switch (kind) {
    case 'sun': { const d = cylC(kit, 0.26 * s, 0.26 * s, 0.05, m, 16); d.rotation.x = Math.PI / 2; add(d, 0, 0.5); for (let i = 0; i < 8; i++) { const r = bar(0.06, 0.14); const a = (i / 8) * Math.PI * 2; add(r, Math.sin(a) * 0.36, 0.5 + Math.cos(a) * 0.36 - 0.07, -a); } break; }
    case 'moon': { const t = torusC(kit, 0.24 * s, 0.07 * s, m, undefined, 16, Math.PI * 1.2); add(t, 0, 0.5, 0.9); break; }
    case 'eye': { const e = ball(kit, 0.2 * s, m); e.scale.set(1.6, 0.8, 0.3); add(e, 0, 0.5); const p = ball(kit, 0.09 * s, F.m('obsidian')); p.scale.z = 0.3; add(p, 0, 0.5).position.z = 0.04; add(bar(0.06, 0.3), -0.12, 0.12, 0.3); add(bar(0.5, 0.05), 0, 0.72); break; }
    case 'scarab': { const b = ball(kit, 0.2 * s, m); b.scale.set(1, 1.3, 0.3); add(b, 0, 0.38); add(ball(kit, 0.1 * s, m), 0, 0.7); for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) add(bar(0.2, 0.04), sx * 0.24, 0.3 + i * 0.14, sx * (0.4 - i * 0.4)); break; }
    case 'wave': { for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) add(bar(0.16, 0.05), -0.27 + j * 0.18, 0.25 + i * 0.22 + (j % 2) * 0.05, (j % 2 ? -1 : 1) * 0.5); break; }
    case 'feather': { add(bar(0.05, 0.8), 0, 0.1); for (let i = 0; i < 5; i++) { add(bar(0.22, 0.05), -0.1, 0.25 + i * 0.13, 0.5); add(bar(0.22, 0.05), 0.1, 0.25 + i * 0.13, -0.5); } break; }
    case 'loop': { const t = torusC(kit, 0.16 * s, 0.06 * s, m, undefined, 14); t.scale.y = 1.3; add(t, 0, 0.72); add(bar(0.5, 0.08), 0, 0.5); add(bar(0.08, 0.48), 0, 0.04); break; }
    default: { for (let i = 0; i < 5; i++) { const r = bar(0.07, 0.42); add(r, 0, 0.5, (i / 5) * Math.PI); r.position.y = 0.29 * s; } }
  }
  return g;
}
export const GLYPHS = ['sun', 'moon', 'eye', 'scarab', 'wave', 'feather', 'loop', 'star'];
// row of tiny carved glyph marks (for bands / walls), along X
export function glyphBand(kit, len, h = 0.3, bg = 'lapis', fg = 'gold') {
  const F = D(kit); const g = kit.group(); const b = kit.box(len, h, 0.06, F.m(bg)); g.add(b);
  const n = Math.max(1, Math.floor(len / 0.4));
  for (let i = 0; i < n; i++) { const k = (i * 7) % 4; const x = -len / 2 + (i + 0.5) * (len / n); const w = [0.08, 0.2, 0.12, 0.06][k], hh = [0.18, 0.06, 0.12, 0.2][k];
    const mk = kit.box(w, hh, 0.04, F.m(fg)); mk.position.set(x, (h - hh) / 2, 0.04); g.add(mk); if (k === 1) { const d = kit.box(0.06, 0.06, 0.04, F.m(fg)); d.position.set(x, h * 0.62, 0.04); g.add(d); } }
  return g;
}
// sandstone column with papyrus capital + lapis bands
export function column(kit, h = 4, r = 0.4) {
  const F = D(kit); const g = kit.group();
  const base = kit.cyl(r * 1.35, r * 1.45, 0.3, F.m('stoneDark'), 12); g.add(base);
  const sh = kit.cyl(r * 0.9, r, h - 0.9, F.m('stone'), 12); sh.position.y = 0.3; g.add(sh);
  for (const y of [0.55, h * 0.45, h - 0.95]) { const b = kit.cyl(r * 1.02, r * 1.02, 0.14, F.m('lapis'), 12); b.position.y = y; g.add(b); const gb = kit.cyl(r * 1.04, r * 1.04, 0.05, F.m('gold'), 12); gb.position.y = y + 0.14; g.add(gb); }
  const cap = kit.cyl(r * 1.5, r * 0.9, 0.5, F.m('stone'), 12); cap.position.y = h - 0.6; g.add(cap);
  const top = F.panel(r * 3.2, 0.2, r * 3.2, 'stoneDark', 0.04); top.position.y = h - 0.2; g.add(top);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = kit.cone(r * 0.25, 0.5, F.m('turq'), 6); l.position.set(Math.sin(a) * r * 1.15, h - 0.75, Math.cos(a) * r * 1.15); g.add(l); }
  return g;
}
export function obelisk(kit, h = 5, w = 0.9) {
  const F = D(kit); const g = kit.group();
  const base = F.panel(w * 1.7, 0.5, w * 1.7, 'stoneDark', 0.05); g.add(base);
  const geo = new THREE.CylinderGeometry(w * 0.36, w * 0.7, h - 1.0, 4, 1); geo.rotateY(Math.PI / 4); geo.translate(0, (h - 1) / 2 + 0.5, 0);
  g.add(kit.mesh(geo, F.m('stone')));
  const tip = kit.cone(w * 0.52, 0.6, F.m('gold'), 4); tip.rotation.y = Math.PI / 4; tip.position.y = h - 0.5; g.add(tip);
  for (let i = 0; i < 4; i++) { const gl = glyph(kit, GLYPHS[i * 2], 0.5, 'lapis'); gl.position.set(0, 1.2 + i * (h - 2.2) / 4, w * (0.68 - (i / 4) * 0.3)); gl.rotation.x = -0.05; g.add(gl); }
  return g;
}
export function palmTree(kit, h = 4.5) {
  const F = D(kit); const g = kit.group(); let y = 0, x = 0;
  for (let i = 0; i < 6; i++) { const s = kit.cyl(0.17 - i * 0.01, 0.2 - i * 0.01, h / 6 + 0.02, i % 2 ? F.m('clay') : F.m('stoneDark'), 7); s.position.set(x, y, 0); s.rotation.z = -0.05 * i; g.add(s); y += h / 6; x += 0.06 * i; }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const f = kit.blob(0.9, F.m('palm'), undefined, 1.0, 0.12, 0.3); f.geometry.translate(0.8, 0, 0); f.position.set(x, y, 0); f.rotation.set(0, a, -0.35); g.add(f); }
  for (let i = 0; i < 3; i++) { const d = kit.sphere(0.12, F.m('clay')); d.position.set(x + Math.cos(i * 2) * 0.18, y - 0.25, Math.sin(i * 2) * 0.18); g.add(d); }
  return g;
}
export function sandMound(kit, r = 1, h = 0.5, name = 'sand') { return kit.blob(r, D(kit).m(name), undefined, 1, h / r, 1); }
export function sunDisc(kit, r = 0.5, k = 0.9) {
  const F = D(kit); const g = kit.group(); const d = cylC(kit, r, r, 0.12, F.g('glow', k), 24); d.rotation.x = Math.PI / 2; g.add(d);
  const rim = torusC(kit, r * 1.02, r * 0.08, F.m('gold'), undefined, 24); g.add(rim); return g;
}
// beetle body (enemy / mount / coin), origin at bottom; r = shell radius
export function scarabBody(kit, r = 0.5, shell = 'lapis', o = {}) {
  const F = D(kit); const g = kit.group();
  const sh = kit.blob(r, F.m(shell), undefined, 0.9, 0.62, 1.15); sh.position.y = r * 0.25; g.add(sh);
  const seam = kit.box(0.03, r * 0.65, r * 2.2, F.m(o.trim || 'gold')); seam.position.y = r * 0.3; g.add(seam);
  const head = kit.blob(r * 0.42, F.m('obsidian'), undefined, 1.2, 0.7, 0.9); head.position.set(0, r * 0.25, r * 1.05); g.add(head);
  for (const sx of [-1, 1]) { const h = coneC(kit, r * 0.06, r * 0.5, F.m('gold'), 5); h.position.set(sx * r * 0.18, r * 0.6, r * 1.4); h.rotation.x = 1.0; g.add(h); }
  const legs = kit.group(); legs.name = 'legs'; g.add(legs);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = kit.box(r * 0.7, r * 0.08, r * 0.08, F.m('obsidian')); l.geometry.translate(r * 0.35 * sx, 0, 0); l.position.set(sx * r * 0.6, r * 0.25, (i - 1) * r * 0.55); l.rotation.z = -sx * 0.5; l.name = 'leg' + (sx < 0 ? 'L' : 'R') + i; legs.add(l); }
  return g;
}
// bandaged humanoid body (mummy), returns {g, armL, armR, head}
export function wrapBody(kit, h = 1.6, wrap = 'linen') {
  const F = D(kit); const g = kit.group();
  const torso = kit.capsule(h * 0.18, h * 0.32, F.m(wrap)); torso.position.y = h * 0.28; g.add(torso);
  for (let i = 0; i < 5; i++) { const b = kit.torus(h * 0.19, 0.025, F.m(i % 2 ? 'sand' : 'light')); b.geometry.translate(0, -h * 0.19 - 0.025, 0); b.rotation.x = Math.PI / 2 + (i % 2 ? 0.2 : -0.2); b.position.y = h * 0.35 + i * h * 0.07; g.add(b); }
  for (const sx of [-1, 1]) { const l = kit.capsule(h * 0.07, h * 0.18, F.m(wrap)); l.position.set(sx * h * 0.09, 0, 0); g.add(l); }
  const head = kit.group(); head.position.y = h * 0.78; g.add(head);
  head.add(kit.sphere(h * 0.15, F.m(wrap)));
  const band = kit.box(h * 0.32, h * 0.05, h * 0.32, F.m('sand')); band.position.y = h * 0.14; head.add(band);
  const mk = (sx) => { const a = kit.group(); a.position.set(sx * h * 0.22, h * 0.6, 0); const arm = kit.capsule(h * 0.055, h * 0.26, F.m(wrap)); arm.rotation.x = Math.PI; arm.position.y = 0.05; a.add(arm); g.add(a); return a; };
  return { g, armL: mk(-1), armR: mk(1), head };
}
// jackal-eared head (statues / guards / costumes), facing +Z
export function jackalHead(kit, s = 1, mat = 'obsidian', trim = 'gold') {
  const F = D(kit); const g = kit.group();
  const sk = kit.roundedBox(0.5 * s, 0.45 * s, 0.5 * s, 0.12 * s, F.m(mat)); g.add(sk);
  const sn = kit.roundedBox(0.24 * s, 0.2 * s, 0.4 * s, 0.06 * s, F.m(mat)); sn.position.set(0, 0.06 * s, 0.38 * s); g.add(sn);
  for (const sx of [-1, 1]) { const e = coneC(kit, 0.1 * s, 0.42 * s, F.m(mat), 4); e.position.set(sx * 0.15 * s, 0.62 * s, -0.05 * s); g.add(e); const ei = coneC(kit, 0.05 * s, 0.3 * s, F.m(trim), 4); ei.position.set(sx * 0.15 * s, 0.6 * s, 0.0); g.add(ei); }
  const coll = kit.box(0.54 * s, 0.06 * s, 0.54 * s, F.m(trim)); coll.position.y = -0.02 * s; g.add(coll);
  return g;
}
export function urn(kit, r = 0.35, body = 'clay', band = 'lapis') {
  const F = D(kit); const g = kit.group(); const b = kit.blob(r, F.m(body), undefined, 1, 1.2, 1); g.add(b);
  const neck = kit.cyl(r * 0.45, r * 0.6, r * 0.5, F.m(body), 10); neck.position.y = r * 2.2; g.add(neck);
  const lip = kit.cyl(r * 0.6, r * 0.5, r * 0.15, F.m(body), 10); lip.position.y = r * 2.65; g.add(lip);
  const bd = kit.cyl(r * 1.01, r * 1.01, r * 0.25, F.m(band), 12); bd.position.y = r * 1.05; g.add(bd); return g;
}
// canopic jar with an animal lid; lid: 'jackal'|'bird'|'ape'|'face'
export function canopic(kit, r = 0.32, lid = 'jackal') {
  const F = D(kit); const g = kit.group(); const body = kit.cyl(r * 0.85, r, r * 2.2, F.m('linen'), 12); g.add(body);
  const bd = kit.cyl(r * 0.9, r * 0.9, r * 0.3, F.m('lapis'), 12); bd.position.y = r * 1.4; g.add(bd);
  const gl = glyph(kit, 'eye', r * 0.9, 'gold'); gl.position.set(0, r * 0.5, r * 0.98); g.add(gl);
  const L = kit.group(); L.name = 'lid'; L.position.y = r * 2.2; g.add(L);
  if (lid === 'jackal') { const j = jackalHead(kit, r * 1.3, 'obsidian'); L.add(j); }
  else { const h = kit.sphere(r * 0.7, F.m(lid === 'bird' ? 'turq' : lid === 'ape' ? 'clay' : 'gold')); L.add(h); if (lid === 'bird') { const bk = coneC(kit, r * 0.15, r * 0.5, F.m('gold'), 6); bk.rotation.x = Math.PI / 2; bk.position.set(0, r * 0.6, r * 0.7); L.add(bk); } }
  return g;
}
// sandstone block with glyph band (land building block)
export function tombBlock(kit, w, h, d, o = {}) {
  const F = D(kit); const g = kit.group(F.panel(w, h, d, o.stone || 'stone', 0.06));
  const cap = F.panel(w + 0.04, 0.12, d + 0.04, 'stoneDark', 0.03); cap.position.y = h - 0.112; g.add(cap); // cap top sits 8 mm proud of the block (no z-fight)
  if (o.band !== false && h >= 0.9) { for (const [z, ry] of [[d / 2 + 0.02, 0], [-d / 2 - 0.02, Math.PI]]) { const b = glyphBand(kit, w * 0.9, Math.min(0.3, h * 0.25)); b.position.set(0, h * 0.55, z); b.rotation.y = ry; g.add(b); } }
  return g;
}

// meadow Wave 4B (w4_meadow): shared palette, prop-spec helpers and chunky model builders for every v4 file. App chunk (meadow
// is always loaded): keep builders shared and data generated, never copy a mesh recipe twice.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const n0 = (v, d) => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? d : +v);
export const LOCAL = (yaw, lx, lz) => [lx * Math.cos(yaw) + lz * Math.sin(yaw), -lx * Math.sin(yaw) + lz * Math.cos(yaw)];

// Wobble Meadows palette: clean, readable, saturated pastoral colours (the reference world)
export const MW = {
  grass: 0x6fd44a, leaf: 0x4cb84a, deep: 0x2f8f3a, stem: 0x5aa83a, bark: 0x8a5a36, wood: 0xc98a4b, plank: 0xd8a062, dirt: 0x9a6a42,
  burrow: 0x7a5236, petal: 0xffffff, sun: 0xffd23f, honey: 0xf5b52e, red: 0xe8483c, pink: 0xff8ab8, sky: 0x7fc8ff, cream: 0xfff1d6,
  hay: 0xe8c45a, stone: 0xbfc4c8, dark: 0x2b2b3a, cap: 0xe8483c, spot: 0xfff6e8, purple: 0x9a6ad8, orange: 0xff9a2e, blue: 0x4d8dff,
  crystal: 0x9ff3ff, moss: 0x74c450,
};

// prop-spec shorthands (same vocabulary as src/parts/enemies_more.js)
export const CN = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
export const CB = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
export const CS = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
export const CT = (label, def, tip) => ({ type: 'text', label, default: def, tip });
export const CH = (label = 'Channel', def = '', tip = 'Signal channel (empty = none)') => ({ type: 'text', label, default: def, tip });

// ------------------------------------------------------------------ shared chunky builders (bottom-centre origin, +Z front)
const _g = (kit) => kit.group();
export const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
// a flower head: n petals round a disc, facing up
export function flower(kit, r = 0.5, petal = MW.petal, heart = MW.sun, n = 8) {
  const g = _g(kit);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const p = kit.blob(r * 0.42, petal, undefined, 1, 0.22, 1.7); p.position.set(Math.sin(a) * r * 0.62, 0, Math.cos(a) * r * 0.62); p.rotation.y = a; g.add(p); }
  const d = kit.blob(r * 0.34, heart, undefined, 1, 0.45, 1); d.position.y = 0.02; g.add(d); return g;
}
// leaf lying flat (long axis Z)
export const leafPad = (kit, r, c = MW.leaf) => kit.blob(r, c, undefined, 1, 0.12, 1.6);
// mushroom: stalk + cap (+ dots); total height h
export function mushroom(kit, r, h, cap = MW.cap, dots = MW.spot) {
  const g = _g(kit); g.add(kit.cyl(r * 0.32, r * 0.4, h * 0.65, MW.cream, 14));
  const c = kit.blob(r, cap, undefined, 1, 0.55, 1); c.position.y = h * 0.6; g.add(c);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; const d = kit.blob(r * 0.14, dots, undefined, 1, 0.4, 1); d.position.set(Math.sin(a) * r * 0.62, h * 0.6 + r * 0.38, Math.cos(a) * r * 0.62); g.add(d); }
  return g;
}
// trimmed hedge block w x h x d (rounded, leafy bumps on top)
export function hedge(kit, w, h, d, c = MW.deep) {
  const g = _g(kit); g.add(kit.roundedBox(w, h, d, Math.min(0.25, w * 0.2, d * 0.2), c));
  const nx = Math.max(1, Math.round(w / 0.9)), nz = Math.max(1, Math.round(d / 0.9));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if ((i + j) % 2) continue; const b = kit.blob(0.26, MW.leaf, undefined, 1, 0.5, 1); b.position.set(-w / 2 + (i + 0.5) * (w / nx), h - 0.1, -d / 2 + (j + 0.5) * (d / nz)); g.add(b); }
  return g;
}
// plank deck along Z
export function planks(kit, w, len, t = 0.16, c = MW.plank) {
  const g = _g(kit); const n = Math.max(2, Math.round(len / 0.45));
  for (let i = 0; i < n; i++) { const p = kit.box(w, t, len / n - 0.04, i % 2 ? c : MW.wood); p.position.z = -len / 2 + (i + 0.5) * (len / n); g.add(p); }
  return g;
}
// picket fence run along X, length L
export function picket(kit, L, h = 1, c = MW.cream) {
  const g = _g(kit); const n = Math.max(2, Math.round(L / 0.35));
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * (L / n); const p = kit.box(0.16, h * 0.85, 0.08, c); p.position.x = x; g.add(p); const tip = kit.cone(0.11, h * 0.15, c, 4); tip.position.set(x, h * 0.85, 0); tip.rotation.y = Math.PI / 4; g.add(tip); }
  for (const y of [0.25, 0.6]) { const r = kit.box(L, 0.08, 0.06, c); r.position.set(0, h * y, -0.07); g.add(r); }
  return g;
}
// dirt mound (burrow exits, molehills)
export function mound(kit, r, h = r * 0.5, c = MW.dirt) { const g = _g(kit); g.add(kit.blob(r, c, undefined, 1, h / r, 1)); for (let i = 0; i < 4; i++) { const a = i * 1.7; const p = kit.blob(r * 0.18, MW.burrow, undefined, 1, 0.6, 1); p.position.set(Math.sin(a) * r * 0.8, 0, Math.cos(a) * r * 0.8); g.add(p); } return g; }
// cartoon eyes (pair) facing +Z
export function eyes(kit, s = 0.1, gap = 0.12) {
  const g = _g(kit);
  for (const sx of [-1, 1]) { const w = kit.sphere(s, 0xffffff); w.position.set(sx * gap, -s, 0); g.add(w); const p = kit.sphere(s * 0.55, MW.dark); p.position.set(sx * gap, -s * 0.55, s * 0.6); g.add(p); }
  return g;
}
// wind-up key: the clockwork tell every course enemy wears (matches the meadow clockwork set)
export function windKey(kit, c = 0xffc94d) {
  const g = _g(kit); const s = kit.cyl(0.04, 0.04, 0.3, c, 8); s.rotation.x = Math.PI / 2; s.position.z = -0.15; g.add(s);
  for (const sx of [-1, 1]) { const t = kit.torus(0.09, 0.03, c); t.rotation.y = Math.PI / 2; t.position.set(sx * 0.1, -0.12, -0.32); g.add(t); }
  return g;
}
// rig wrapper for EnemyBase meshes: root > base > spin > inner (see src/parts/enemies_models.js makeRig)
export function rig(kit, h) {
  const root = new THREE.Group(), base = new THREE.Group(), spin = new THREE.Group(), inner = new THREE.Group();
  spin.position.y = h / 2; inner.position.y = -h / 2; root.add(base); base.add(spin); spin.add(inner);
  const r = { root, base, spin, inner, h }; root.userData.rig = r; return r;
}
// small helper: def with standard meadow v4 tags
export const TAGS = (...t) => ['meadow', 'wobble meadows', ...t];

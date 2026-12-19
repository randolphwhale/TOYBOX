// champ "Champions' Playground": shared model helpers (foam & vinyl toy-sports look). Pure builders, no import-time work.
// Palette (fkit 'champ'): turf, track, chalk, gold, foam + base/dark/light/accent/glow/trim/metal. Extra colours below.
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';

export const C = {
  turf: 0x3aa64a, turfDark: 0x2c8a3b, track: 0xe0453a, chalk: 0xffffff, gold: 0xffc61a, foam: 0x4d8dff,
  orange: 0xf28a2e, brown: 0x9a5a2c, leather: 0x8a4a22, navy: 0x23306b, red: 0xd8323a, yellow: 0xffe14d, lime: 0xd7f04a,
  black: 0x24262e, wood: 0xd9a066, woodDark: 0xa86d3c, clay: 0xd8743c, ice: 0xdff4ff, pink: 0xff7ab8, purple: 0x8a5cff,
  teal: 0x2ec4b6, silver: 0xc0c8d4, skin: 0xffd6a8, net: 0xf4f4f4, rubber: 0x34363d, vinyl: 0x4d8dff,
};

export const F = (kit) => fkit(kit, 'champ');

// sphere slice (for beach-ball wedges / bands), centred at origin
export function sliceSphere(kit, r, c, phi0, phiLen, th0 = 0, thLen = Math.PI) {
  const g = new THREE.SphereGeometry(r, 12, 10, phi0, phiLen, th0, thLen);
  return kit.mesh(g, c);
}
// a ring seam lying around a ball (centred at origin), tilted
export function seam(kit, r, c, rx = 0, rz = 0, t = 0.035) {
  const g = new THREE.TorusGeometry(r * 1.005, r * t, 6, 32);
  const m = kit.mesh(g, c); m.rotation.set(rx, 0, rz); m.castShadow = false; return m;
}
// spot glued onto a ball surface at a direction (centred ball)
export function spot(kit, r, c, dx, dy, dz, size = 0.28) {
  const m = kit.mesh(new THREE.SphereGeometry(r * size, 8, 6), c);
  const l = Math.hypot(dx, dy, dz) || 1; m.position.set((dx / l) * r * 0.93, (dy / l) * r * 0.93, (dz / l) * r * 0.93);
  m.scale.set(1, 1, 1); m.lookAt(0, 0, 0); m.scale.z = 0.35; m.castShadow = false; return m;
}
const ICO = [[0, 1, 0], [0, -1, 0], [1, 0.3, 0], [-1, 0.3, 0], [0.3, -0.3, 1], [-0.3, -0.3, -1], [0.6, 0.5, 0.8], [-0.6, 0.5, -0.8], [0.7, -0.5, -0.7], [-0.7, -0.5, 0.7], [0, 0.4, -1], [0, -0.4, 1]];

// Ball visuals. Returns a group whose child 'spin' sits at the ball centre (y = r) — PhysProp spins it.
export function ballMesh(kit, type, r) {
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = r;
  const add = (m) => { spin.add(m); return m; };
  const core = (c, o) => { const m = kit.mesh(new THREE.SphereGeometry(r, 22, 16), c, o); add(m); return m; };
  switch (type) {
    case 'soccer': core(C.chalk); for (const d of ICO) add(spot(kit, r, C.black, ...d, 0.3)); break;
    case 'basket': core(C.orange); add(seam(kit, r, C.black, 0, 0)); add(seam(kit, r, C.black, Math.PI / 2, 0)); add(seam(kit, r, C.black, 0, Math.PI / 2)); break;
    case 'football': case 'rugby': {
      const m = core(type === 'rugby' ? C.chalk : C.leather); m.scale.set(0.72, 0.72, 1.15);
      if (type === 'football') { for (let i = -2; i <= 2; i++) { const l = kit.box(r * 0.28, r * 0.06, r * 0.05, C.chalk); l.position.set(0, r * 0.68, i * r * 0.14); add(l); } const sp = kit.box(r * 0.05, r * 0.05, r * 0.7, C.chalk); sp.position.set(0, r * 0.68, 0); add(sp); }
      else { const b = seam(kit, r * 0.73, C.track, Math.PI / 2, 0, 0.08); b.scale.set(1, 1, 1); add(b); const b2 = seam(kit, r * 0.73, C.navy, Math.PI / 2, 0, 0.05); b2.position.z = r * 0.45; b2.scale.setScalar(0.82); add(b2); const b3 = b2.clone(); b3.position.z = -r * 0.45; add(b3); }
      break;
    }
    case 'baseball': core(C.chalk); add(seam(kit, r, C.red, 0.5, 0.3, 0.05)); add(seam(kit, r * 0.98, C.red, -0.5, 1.6, 0.04)); break;
    case 'cricket': core(0xb3262c); add(seam(kit, r, C.chalk, Math.PI / 2, 0, 0.05)); break;
    case 'tennis': core(C.lime); add(seam(kit, r, C.chalk, 0.6, 0.6, 0.05)); add(seam(kit, r, C.chalk, -0.6, 2.2, 0.05)); break;
    case 'bowling': { core(0x2a3fa8, { emissive: 0x0a1030 }); for (const [x, y] of [[-0.18, 0.5], [0.18, 0.5], [0, 0.22]]) add(spot(kit, r, C.black, x, y, 0.85, 0.14)); break; }
    case 'golf': core(C.chalk); for (const d of ICO) add(spot(kit, r, 0xdfe3ea, ...d, 0.18)); break;
    case 'volley': { for (let i = 0; i < 6; i++) add(sliceSphere(kit, r, [C.chalk, C.yellow, C.foam][i % 3], (i * Math.PI) / 3, Math.PI / 3)); break; }
    case 'beach': { for (let i = 0; i < 6; i++) add(sliceSphere(kit, r, [C.red, C.chalk, C.yellow, C.chalk, C.foam, C.chalk][i], (i * Math.PI) / 3, Math.PI / 3)); const cap = kit.mesh(new THREE.SphereGeometry(r * 1.01, 12, 4, 0, Math.PI * 2, 0, 0.35), C.chalk); add(cap); break; }
    case 'dodge': core(C.track); add(seam(kit, r, 0xb22a22, 0, 0, 0.06)); add(seam(kit, r, 0xb22a22, Math.PI / 2, 0, 0.06)); break;
    case 'kick': core(C.purple); for (const d of ICO.slice(0, 6)) add(spot(kit, r, C.chalk, ...d, 0.22)); break;
    case 'medicine': core(0x6a3b22); add(seam(kit, r, C.black, 0, 0, 0.08)); { const h = kit.torus(r * 0.25, r * 0.06, C.black); h.position.y = r * 0.82; add(h); } break;
    case 'mega': core(C.foam, { emissive: 0x0a1a40 }); add(seam(kit, r, C.gold, 0, 0, 0.03)); add(seam(kit, r, C.gold, Math.PI / 2, 0, 0.03)); for (const d of ICO.slice(0, 8)) add(spot(kit, r, C.gold, ...d, 0.15)); break;
    case 'shot': core(0x4a4f5a, { emissive: 0x0a0a10 }); break;
    case 'golden': core(C.gold, { emissive: 0x664400 }); add(seam(kit, r, C.chalk, 0.4, 0.4, 0.04)); break;
    default: core(C.chalk);
  }
  return kit.group(spin);
}

// a chalk-lined turf slab body (top at h), for courts/pitches
export function turfSlab(kit, w, h, d, top = 'turf', edge = 'track') {
  const f = F(kit); const g = kit.group();
  g.add(f.panel(w, h, d, top, 0.06));
  const e = f.trim(w + 0.02, 0.1, 0.1, edge); e.position.set(0, h - 0.12, d / 2 - 0.04); g.add(e);
  const e2 = e.clone(); e2.position.z = -d / 2 + 0.04; g.add(e2);
  return g;
}
// thin chalk line decal on top of something at height y
export function chalkLine(kit, len, y, x = 0, z = 0, rot = 0, t = 0.1, c = C.chalk) {
  const m = kit.box(len, 0.015, t, c); m.position.set(x, y, z); m.rotation.y = rot; m.castShadow = false; return m;
}
// goal-net mesh: a grid of thin white bars in a w x h rectangle (XY plane), bottom-centre at origin
export function netGrid(kit, w, h, step = 0.4, c = C.net, t = 0.03) {
  const g = kit.group();
  // A light woven backing keeps the playable net legible between its cords.
  const fabric = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshLambertMaterial({ color:c, side:THREE.DoubleSide, transparent:true, opacity:0.34, depthWrite:false }));
  fabric.position.y=h/2; g.add(fabric);
   const nx = Math.max(1, Math.round(w / step)), ny = Math.max(1, Math.round(h / step));
  for (let i = 0; i <= nx; i++) { const b = kit.box(t, h, t, c); b.position.x = -w / 2 + (w * i) / nx; b.castShadow = false; g.add(b); }
  for (let j = 0; j <= ny; j++) { const b = kit.box(w, t, t, c); b.position.y = (h * j) / ny; b.castShadow = false; g.add(b); }
  return g;
}
// striped pole (vertical, bottom at 0)
export function pole(kit, h, r = 0.06, c1 = C.chalk, c2 = C.track, bands = 4) {
  const g = kit.group(); const bh = h / bands;
  for (let i = 0; i < bands; i++) { const m = kit.cyl(r, r, bh, i % 2 ? c2 : c1, 10); m.position.y = i * bh; g.add(m); }
  return g;
}
// a little gold trophy cup (bottom-centre)
export function trophyCup(kit, s = 1, c = C.gold) {
  const g = kit.group(); const o = { emissive: 0x553300 };
  g.add(kit.cyl(0.32 * s, 0.38 * s, 0.14 * s, 0x5a3a22, 16));
  const st = kit.cyl(0.07 * s, 0.1 * s, 0.32 * s, c, 10, o); st.position.y = 0.14 * s; g.add(st);
  const cup = kit.cyl(0.36 * s, 0.14 * s, 0.42 * s, c, 18, o); cup.position.y = 0.44 * s; g.add(cup);
  for (const sx of [-1, 1]) { const h = kit.torus(0.13 * s, 0.035 * s, c, o); h.rotation.z = Math.PI / 2 * 0; h.position.set(sx * 0.38 * s, 0.5 * s, 0); h.rotation.y = Math.PI / 2; g.add(h); }
  const star = kit.star(0.1 * s, 0.04 * s, C.chalk); star.position.set(0, 0.56 * s, 0.33 * s); g.add(star);
  return g;
}
// medal (disc on ribbon), facing +Z, bottom-centre
export function medal(kit, r = 0.35, c = C.gold) {
  const g = kit.group();
  const rib = kit.box(r * 0.5, r * 1.2, r * 0.08, C.track); rib.position.y = r * 1.6; g.add(rib);
  const d = kit.cyl(r, r, r * 0.22, c, 22, { emissive: 0x553300 }); d.geometry.translate(0, -r * 0.11, 0); d.rotation.x = Math.PI / 2; d.position.y = r; g.add(d);
  const s = kit.star(r * 0.5, r * 0.15, C.chalk); s.position.set(0, r * 0.55, r * 0.12); g.add(s);
  return g;
}
// cartoon foam limb / ball-on-stick helpers
export function stick(kit, len, r, c, seg = 8) { return kit.cyl(r, r, len, c, seg); }
// big foam-finger silhouette (bottom-centre, pointing up)
export function foamFinger(kit, s = 1, c = C.foam) {
  const g = kit.group();
  g.add(kit.roundedBox(0.36 * s, 0.32 * s, 0.18 * s, 0.07 * s, c));
  const f = kit.capsule(0.07 * s, 0.32 * s, c); f.position.set(0.05 * s, 0.28 * s, 0); g.add(f);
  const th = kit.capsule(0.06 * s, 0.12 * s, c); th.rotation.z = 1.1; th.position.set(-0.18 * s, 0.2 * s, 0); g.add(th);
  const txt = kit.box(0.26 * s, 0.08 * s, 0.02 * s, C.chalk); txt.position.set(0, 0.1 * s, 0.09 * s); g.add(txt);
  return g;
}
// number stripe band (jersey) helper
export function jerseyBand(kit, r, h, c) { return kit.cyl(r, r, h, c, 16); }

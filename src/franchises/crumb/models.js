// crumb "Crumb Kingdom": palette + shared model builders (butter yellow, jam red, mint, porcelain white). You are tiny in a
// giant kitchen: everything is food and cookware at 20x scale. Pure builders, origin bottom-centre, front +Z. No import-time work.
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { ball, cylC, coneC, torusC } from '../../parts/enemies_models.js';

export const C = {
  butter: 0xf7d774, butterDark: 0xe8b84a, butterMelt: 0xffe9a0, jam: 0xd8344a, jamDark: 0x9e1f33, mint: 0x8fe3c4, mintDark: 0x4fbf9a,
  porcelain: 0xf7f4ee, shade: 0xdcd8d0, china: 0x4f7fcf, crust: 0xc98a4b, cookie: 0xd9a05b, cookieDark: 0xb07a3a, choc: 0x5a3420,
  steel: 0xc3cad4, steelDark: 0x7d8794, hob: 0x2b2b33, ember: 0xff5a2a, ice: 0xbfefff, frost: 0xe6f8ff, cream: 0xfff6e0,
  ginger: 0xb5652b, icing: 0xffffff, pink: 0xff9ec4, toast: 0xe0a556, toastDark: 0xa8682c, tea: 0x9a5a2a, pea: 0x6cc04a,
  sugar: 0xfffdf8, tomato: 0xe0452e, wood: 0xc9925a, woodDark: 0x8f5f34, pepper: 0x2e2e2e, cheese: 0xffcf4a, jelly: 0xff5f8f,
  lime: 0x9be35a, soap: 0xd6f4ff, water: 0x7fd4ff, sprinkle1: 0xff6fa8, sprinkle2: 0x6fd0ff, sprinkle3: 0xffe36f, black: 0x1d1d24,
};
const PAL = { base: C.butter, dark: C.jamDark, light: C.porcelain, accent: C.jam, glow: 0xffb347, trim: C.mint, metal: C.steel,
  butter: C.butter, jam: C.jam, mint: C.mint, porcelain: C.porcelain, cookie: C.cookie, steel: C.steel };

// fkit with the crumb palette (fkit has no crumb entry; pal is a per-call copy so this is safe)
export function K(kit) { const F = fkit(kit, 'crumb'); Object.assign(F.pal, PAL); return F; }
export { ball, cylC, coneC, torusC };
export const emis = (kit, c, k = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: k });
export const glass = (kit, c = C.ice, o = 0.55) => kit.mat(c, { transparent: true, opacity: o });
export const refs = (g, o) => { g.userData.refs = { ...(g.userData.refs || {}), ...o }; return g; };
export const named = (o, n) => { o.name = n; return o; };

// ---------- food ----------
export function cookie(kit, r = 1, h = 0.35, c = C.cookie, chips = 7) {
  const g = kit.group(); g.add(kit.cyl(r, r * 0.96, h, c, 20));
  const top = kit.cyl(r * 0.9, r * 0.9, 0.03, C.cookieDark, 20); top.position.y = h - 0.02; g.add(top);
  for (let i = 0; i < chips; i++) { const a = i * 2.39, rr = r * (0.25 + 0.55 * ((i * 37) % 10) / 10); const ch = kit.blob(r * 0.11, C.choc, undefined, 1, 0.6, 1); ch.position.set(Math.cos(a) * rr, h - 0.02, Math.sin(a) * rr); g.add(ch); }
  return g;
}
export function butterPat(kit, w = 2, h = 1, d = 1.4, melt = 0) {
  const F = K(kit); const g = kit.group(); g.add(F.panel(w, h, d, C.butter, 0.12));
  const top = F.panel(w * 0.9, 0.06, d * 0.9, C.butterMelt, 0.03); top.position.y = h - 0.02; g.add(top);
  const curl = kit.torus(w * 0.12, w * 0.04, C.butterDark); curl.rotation.x = Math.PI / 2; curl.position.set(w * 0.15, h - 0.04, 0); g.add(curl);
  return g;
}
// half-ellipsoid dome (radii rx, ry, rz) with a flat base disc, bottom-centre at origin (hills: loaf, pie)
export function dome(kit, rx, ry, rz, c) {
  const g = kit.group(); const top = new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(rx, ry, rz); g.add(kit.mesh(top, c));
  const base = new THREE.CircleGeometry(1, 22); base.rotateX(Math.PI / 2); base.scale(rx, 1, rz); const b = kit.mesh(base, c); b.castShadow = false; g.add(b);
  return g;
}
export function jellyDome(kit, r = 1, c = C.jelly, opacity = 0.75) {
  const g = kit.group(); const m = kit.mat(c, { transparent: true, opacity, emissive: c, emissiveIntensity: 0.15 });
  const tiers = [[1, 0.35], [0.82, 0.3], [0.62, 0.28]]; let y = 0;
  for (const [s, h] of tiers) { const t = kit.cyl(r * s * 0.95, r * s, h * r, m, 18); t.position.y = y; g.add(t); y += h * r; }
  const cherry = kit.sphere(r * 0.14, C.jam); cherry.position.y = y; g.add(cherry);
  return g;
}
export function toastSlice(kit, w = 1.6, h = 0.3, d = 1.6, c = C.toast) {
  const F = K(kit); const g = kit.group(); g.add(F.panel(w, h, d, C.toastDark, 0.08));
  const crumb = F.panel(w * 0.84, h + 0.02, d * 0.8, c, 0.06); crumb.position.z = -d * 0.04; g.add(crumb);
  const hump = kit.blob(w * 0.3, C.toastDark, undefined, 1.4, 0.35, 0.5); hump.position.set(0, h * 0.3, d * 0.42); g.add(hump);
  return g;
}
export function sugarCube(kit, s = 1) { const F = K(kit); const g = kit.group(F.panel(s, s, s, C.sugar, s * 0.08)); for (let i = 0; i < 5; i++) { const sp = kit.box(s * 0.08, s * 0.08, s * 0.02, C.shade); sp.position.set(((i * 37) % 9) / 10 * s - s * 0.4, ((i * 53) % 8) / 10 * s + s * 0.1, s * .504); g.add(sp); } return g; }
export function sprinkles(kit, g, r, y, n = 8) { const cs = [C.sprinkle1, C.sprinkle2, C.sprinkle3, C.mint]; for (let i = 0; i < n; i++) { const a = i * 2.4, rr = r * (0.3 + ((i * 29) % 7) / 10); const s = kit.capsule(0.03 * Math.max(1, r), 0.1 * Math.max(1, r), cs[i % 4]); s.rotation.set(Math.PI / 2, a, 0); s.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); g.add(s); } return g; }
export function cupcake(kit, s = 1) {
  const g = kit.group(); const cup = kit.cyl(0.42 * s, 0.32 * s, 0.45 * s, C.pink, 12); g.add(cup);
  for (let i = 0; i < 12; i++) { const r = kit.box(0.03 * s, 0.45 * s, 0.03 * s, 0xff7fb0); const a = (i / 12) * Math.PI * 2; r.position.set(Math.sin(a) * 0.38 * s, 0, Math.cos(a) * 0.38 * s); g.add(r); }
  const icing = kit.blob(0.44 * s, C.cream, undefined, 1, 0.55, 1); icing.position.y = 0.4 * s; g.add(icing);
  const swirl = kit.cone(0.28 * s, 0.35 * s, C.cream, 12); swirl.position.y = 0.6 * s; g.add(swirl);
  const ch = kit.sphere(0.09 * s, C.jam); ch.position.y = 0.92 * s; g.add(ch); sprinkles(kit, g, 0.3 * s, 0.62 * s, 7);
  return g;
}

// ---------- cookware ----------
export function plateMesh(kit, r = 2, h = 0.3) {
  const g = kit.group(); g.add(kit.cyl(r * 0.7, r * 0.6, h * 0.6, C.porcelain, 28));
  const rim = kit.cyl(r, r * 0.72, h * 0.4, C.porcelain, 28); rim.position.y = h * 0.6; g.add(rim);
  const band = kit.torus(r * 0.86, 0.04, C.china); band.geometry.translate(0, -(r * 0.86 + 0.04), 0); band.rotation.x = Math.PI / 2; band.position.y = h + 0.01; g.add(band);
  return g;
}
export function spoonMesh(kit, len = 4, c = C.steel) {
  const g = kit.group(); const bowl = kit.blob(len * 0.13, c, undefined, 1, 0.3, 1.4); bowl.position.z = len * 0.36; g.add(bowl);
  const h = kit.box(len * 0.05, len * 0.025, len * 0.7, c); h.position.set(0, len * 0.03, -len * 0.1); g.add(h);
  const end = kit.blob(len * 0.05, c, undefined, 1.3, 0.4, 1.6); end.position.set(0, len * 0.02, -len * 0.46); g.add(end);
  return g;
}
export function forkMesh(kit, len = 1.4, c = C.steel) {
  const g = kit.group(); const h = kit.box(len * 0.07, len * 0.55, len * 0.04, c); g.add(h);
  const neck = kit.box(len * 0.2, len * 0.06, len * 0.04, c); neck.position.y = len * 0.55; g.add(neck);
  for (let i = 0; i < 4; i++) { const t = kit.box(len * 0.035, len * 0.32, len * 0.035, c); t.position.set((i - 1.5) * len * 0.06, len * 0.6, 0); g.add(t); const tip = coneC(kit, len * 0.02, len * 0.06, c, 4); tip.position.set((i - 1.5) * len * 0.06, len * .941, 0); g.add(tip); }
  return g;
}
export function whiskMesh(kit, len = 1.2, c = C.steel) {
  const g = kit.group(); const handle = kit.cyl(len * 0.05, len * 0.06, len * 0.35, C.mint, 10); g.add(handle);
  const loops = kit.group(); loops.name = 'loops'; loops.position.y = len * 0.35; g.add(loops);
  for (let i = 0; i < 4; i++) { const t = torusC(kit, len * 0.2, len * 0.012, c, undefined, 18); t.scale.set(1, 1.9, 1); t.position.y = len * 0.36; t.rotation.y = (i * Math.PI) / 4; loops.add(t); }
  return g;
}
export function rollingPinMesh(kit, len = 3, r = 0.35) {
  const g = kit.group(); const body = cylC(kit, r, r, len * 0.7, C.wood, 16); body.rotation.z = Math.PI / 2; g.add(body);
  for (const s of [-1, 1]) { const hd = cylC(kit, r * 0.35, r * 0.35, len * 0.15, C.woodDark, 10); hd.rotation.z = Math.PI / 2; hd.position.x = s * len * 0.42; g.add(hd); const k = ball(kit, r * 0.42, C.woodDark); k.position.x = s * len * 0.5; g.add(k); }
  for (const x of [-0.2, 0.2]) { const band = cylC(kit, r * 1.02, r * 1.02, 0.05, C.jam, 16); band.rotation.z = Math.PI / 2; band.position.x = x * len; g.add(band); }
  return g; // centred on its axis (origin at axis)
}
export function hobRing(kit, r = 1, hot = false) {
  const g = kit.group(); const m = hot ? emis(kit, C.ember, 1) : kit.mat(0x3a3a44);
  for (const rr of [r, r * 0.65, r * 0.3]) { const t = kit.torus(rr, 0.06 * r, m); t.geometry.translate(0, -(rr + 0.06 * r), 0); t.rotation.x = Math.PI / 2; g.add(t); }
  return g;
}
export function mitt(kit, s = 1, c = C.jam) {
  const g = kit.group(); const palm = kit.blob(0.7 * s, c, undefined, 1, 0.55, 1.15); g.add(palm);
  const thumb = kit.blob(0.28 * s, c, undefined, 1, 0.8, 1.2); thumb.position.set(0.72 * s, 0.1 * s, 0.1 * s); thumb.rotation.z = -0.5; g.add(thumb);
  const cuff = kit.cyl(0.55 * s, 0.6 * s, 0.4 * s, C.porcelain, 16); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, 0.35 * s, -0.85 * s); g.add(cuff);
  // Quilt across the curved palm. A flat strip hovers over both sides.
  for(const z of [-.35,0,.35]){
    const seam=[];
    for(let i=-4;i<=4;i++){
      const x=i*.125,y=.385*(1+Math.sqrt(1-(x/.7)**2-(z/.805)**2));
      seam.push(new THREE.Vector3(x*s,(y-.008)*s,z*s));
    }
    const curve=new THREE.CatmullRomCurve3(seam);
    g.add(kit.mesh(new THREE.TubeGeometry(curve,8,.023*s,6),C.jamDark));
  }
  return g;
}
export function chefHat(kit, s = 1) {
  const g = kit.group(); const band = kit.cyl(0.32 * s, 0.32 * s, 0.25 * s, C.porcelain, 16); g.add(band);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = kit.sphere(0.2 * s, C.icing); p.position.set(Math.sin(a) * 0.2 * s, 0.25 * s, Math.cos(a) * 0.2 * s); g.add(p); }
  const top = kit.sphere(0.26 * s, C.icing); top.position.y = 0.35 * s; g.add(top);
  return g;
}
export function kettleMesh(kit, s = 1) {
  const g = kit.group(); const body = kit.blob(0.8 * s, C.mint, undefined, 1, 0.85, 1); g.add(body);
  const lid = kit.cyl(0.35 * s, 0.45 * s, 0.15 * s, C.mintDark, 14); lid.position.y = 1.32 * s; g.add(lid);
  const knob = kit.sphere(0.1 * s, C.butter); knob.position.y = 1.45 * s; g.add(knob);
  const spout = cylC(kit, 0.08 * s, 0.18 * s, 0.8 * s, C.mint, 10); spout.rotation.x = -0.9; spout.position.set(0, 0.75 * s, 0.85 * s); g.add(spout);
  const handle = kit.torus(0.4 * s, 0.06 * s, C.mintDark); handle.rotation.y = Math.PI / 2; handle.position.set(0, 1.0 * s, -0.3 * s); g.add(handle);
  return g;
}
export const unlit = (o) => { o.traverse?.((m) => { if (m.isMesh) m.castShadow = false; }); return o; };

// carni "Cogwork Carnival": palette + shared model helpers (candy-stripe crimson/cream, brass, midnight teal, bulb yellow).
// Trim language: scalloped awnings and rows of bulbs. Every builder is pure (no work at import), origin bottom-centre, front +Z.
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { ball, cylC, coneC, torusC, at } from '../../parts/enemies_models.js';

export { ball, cylC, coneC, torusC, at };
export const FR = 'carni';
export const PAL = {
  base: 0xf4e6cc, dark: 0x173a44, light: 0xfff6e6, accent: 0xc8283c, glow: 0xffd23a, trim: 0xc9963a, metal: 0xc9963a,
  crimson: 0xc8283c, crimsonDark: 0x8e1a2a, cream: 0xf4e6cc, brass: 0xc9963a, brassDark: 0x8a6424, teal: 0x1f5f6b, midnight: 0x1c3e4e, // deep teal-navy (was 0x10232e: read as pure black under toon shading)
  bulb: 0xffd23a, wood: 0x8a5a36, woodDark: 0x5e3a22, canvas: 0xfff0d8, pink: 0xff8fb0, mint: 0x7fd8c0, iron: 0x3a3f4a, ink: 0x1b1b24,
  white: 0xffffff, sawdust: 0xe0b878, grass: 0x5f9a48, purple: 0x6a3a8a, orange: 0xf28a2e, sky: 0x8cc8f5, red: 0xe0303a, popcorn: 0xfff4c0,
  water: 0x5fc8f0, gold: 0xffc23a, blush: 0xff9aa8,
};
export const C = PAL;
// fkit with the carni palette layered in, plus F.g(name, k) = emissive material
export function K(kit) {
  const F = fkit(kit, FR); Object.assign(F.pal, PAL);
  F.g = (name = 'bulb', k = 1) => { const c = typeof name === 'number' ? name : PAL[name] ?? name; return kit.mat(c, { emissive: c, emissiveIntensity: k }); };
  return F;
}
const GEO = new Map();
export const G = (k, fn) => { let g = GEO.get(k); if (!g) { g = fn(); g.userData.shared = true; GEO.set(k, g); } return g; };
const bulbGeo = () => G('bulb', () => new THREE.SphereGeometry(1, 10, 8));
// a single glowing bulb (radius r)
export function bulb(kit, r = 0.08, c = 'bulb') { const m = kit.mesh(bulbGeo(), K(kit).g(c, 1.1)); m.scale.setScalar(r); m.castShadow = false; return m; }
// row of bulbs along X centred on 0 (alternating colours if two given)
export function bulbRow(kit, len, n, c1 = 'bulb', c2 = null, r = 0.08) {
  const g = kit.group(); for (let i = 0; i < n; i++) { const b = bulb(kit, r, c2 && i % 2 ? c2 : c1); b.position.x = n === 1 ? 0 : -len / 2 + (len * i) / (n - 1); g.add(b); } return g;
}
// vertical candy stripes around a cylinder (big-top style); n stripes alternating c1/c2, bottom at 0
export function stripeCyl(kit, rTop, rBot, h, n = 8, c1 = 'crimson', c2 = 'cream', seg = 3) {
  const F = K(kit); const g = kit.group(); const step = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    const geo = G(`sc|${rTop}|${rBot}|${h}|${n}|${i}|${seg}`, () => { const q = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true, i * step, step); q.translate(0, h / 2, 0); return q; });
    const m = kit.mesh(geo, kit.mat(F.pal[i % 2 ? c2 : c1] ?? c1, { side: THREE.DoubleSide })); g.add(m);
  }
  return g;
}
// striped cone (tent roof); bottom at 0
export function stripeCone(kit, r, h, n = 10, c1 = 'crimson', c2 = 'cream') { return stripeCyl(kit, 0.02, r, h, n, c1, c2, 3); }
// scalloped awning: a slanted striped canopy (width w, depth d) with half-disc scallops along the front lip
export function awning(kit, w, d, c1 = 'crimson', c2 = 'cream', n = 0) {
  const F = K(kit); const g = kit.group(); n = n || Math.max(3, Math.round(w / 0.5)); const sw = w / n;
  const piv = kit.group(); piv.rotation.x = 0.35; g.add(piv);
  for (let i = 0; i < n; i++) { const s = kit.box(sw, 0.06, d, F.m(i % 2 ? c2 : c1)); s.position.set(-w / 2 + sw * (i + 0.5), 0, d / 2); piv.add(s);
    const sc = kit.mesh(G('scallop', () => { const q = new THREE.CircleGeometry(0.5, 12, Math.PI, Math.PI); return q; }), kit.mat(F.pal[i % 2 ? c2 : c1], { side: THREE.DoubleSide })); sc.scale.setScalar(sw); sc.position.set(-w / 2 + sw * (i + 0.5), 0.03, d); piv.add(sc); }
  return g;
}
// brass wind-up key: shaft along +Z from origin, butterfly bow at the far end. Spin it on Z.
export function windKey(kit, s = 1, c = 'brass') {
  const F = K(kit); const g = kit.group(); g.name = 'key';
  const sh = cylC(kit, 0.06 * s, 0.06 * s, 0.5 * s, F.m(c), 8); sh.rotation.x = Math.PI / 2; sh.position.z = 0.25 * s; g.add(sh);
  const hub = ball(kit, 0.1 * s, F.m(c), undefined, 10); hub.position.z = 0.52 * s; g.add(hub);
  for (const sx of [-1, 1]) { const loop = torusC(kit, 0.17 * s, 0.05 * s, F.m(c), undefined, 14); loop.rotation.y = Math.PI / 2; loop.position.set(sx * 0.22 * s, 0, 0.55 * s); loop.scale.set(1, 1, 0.8); g.add(loop); }
  return g;
}
// three wind pips (bulbs) in a row along X; returns group with userData.pips (meshes) for the Winder to light
export function windPips(kit, s = 1) {
  const F = K(kit); const g = kit.group(); g.name = 'pips'; const pips = [];
  const bar = F.panel(0.62 * s, 0.16 * s, 0.12 * s, 'midnight', 0.04); bar.position.y = -0.08 * s; g.add(bar);
  for (let i = 0; i < 3; i++) { const b = ball(kit, 0.07 * s, F.m('brassDark'), undefined, 10); b.position.set((i - 1) * 0.2 * s, 0, 0.05 * s); b.castShadow = false; g.add(b); pips.push(b); }
  g.userData.pips = pips; return g;
}
// clown face on a sphere head (radius r), front +Z; o: {hair, nose, face, hat}
export function clownHead(kit, r = 0.35, o = {}) {
  const F = K(kit); const g = kit.group();
  const head = ball(kit, r, F.m(o.face ?? 'cream'), undefined, 16); head.position.y = r; g.add(head);
  const nose = ball(kit, r * 0.22, F.m(o.nose ?? 'red'), undefined, 10); nose.position.set(0, r * 0.95, r * 0.95); g.add(nose);
  const e = F.eyes(o.eyes ?? 'round'); e.scale.setScalar(r * 2.2); e.position.set(0, r * 1.25, r * 0.82); g.add(e);
  const mouth = torusC(kit, r * 0.35, r * 0.06, F.m('crimson'), undefined, 12, Math.PI); mouth.rotation.z = Math.PI; mouth.position.set(0, r * 0.72, r * 0.86); g.add(mouth);
  if (o.hair !== false) for (const sx of [-1, 1]) { const h = ball(kit, r * 0.42, F.m(o.hair ?? 'orange'), undefined, 10); h.position.set(sx * r * 0.9, r * 1.2, -r * 0.1); h.scale.set(0.8, 1, 1); g.add(h); }
  if (o.hat === 'cone') { const hat = stripeCone(kit, r * 0.5, r * 1.3, 6, 'teal', 'bulb'); hat.position.y = r * 1.85; hat.rotation.z = 0.15; g.add(hat); const pom = ball(kit, r * 0.14, F.m('white'), undefined, 8); pom.position.set(-r * 0.2, r * 3.1, 0); g.add(pom); }
  if (o.hat === 'top') { const brim = kit.cyl(r * 0.8, r * 0.8, 0.04, F.m('ink'), 16); brim.position.y = r * 1.8; g.add(brim); const crown = kit.cyl(r * 0.5, r * 0.55, r * 1.1, F.m('ink'), 16); crown.position.y = r * 1.82; g.add(crown); const band = kit.cyl(r * 0.56, r * 0.56, r * 0.2, F.m('crimson'), 16); band.position.y = r * 1.86; g.add(band); }
  return g;
}
// clockwork carousel horse on a brass pole (pole from y=0 to h); body colours
export function carouselHorse(kit, o = {}) { // o.keyName: name of the wind key (default 'key')
  const F = K(kit); const g = kit.group(); const s = o.s ?? 1; const c = o.color ?? 'cream', mane = o.mane ?? 'crimson';
  const body = kit.group(); body.name = 'body'; body.position.y = 0.95 * s; g.add(body);
  const torso = kit.roundedBox(0.5 * s, 0.5 * s, 1.15 * s, 0.22 * s, F.m(c)); torso.position.y = -0.1 * s; body.add(torso);
  const neck = kit.roundedBox(0.3 * s, 0.6 * s, 0.32 * s, 0.12 * s, F.m(c)); neck.position.set(0, 0.25 * s, 0.45 * s); neck.rotation.x = 0.45; body.add(neck);
  const head = kit.group(); head.name = 'head'; head.position.set(0, 0.68 * s, 0.62 * s); body.add(head);
  const skull = kit.roundedBox(0.28 * s, 0.3 * s, 0.55 * s, 0.1 * s, F.m(c)); skull.position.set(0, -0.15 * s, 0.12 * s); head.add(skull);
  const e = F.eyes('button'); e.scale.setScalar(0.55 * s); e.position.set(0, 0.04 * s, 0.22 * s); head.add(e);
  for (const sx of [-1, 1]) { const ear = coneC(kit, 0.05 * s, 0.16 * s, F.m(c), 5); ear.position.set(sx * 0.09 * s, 0.2 * s, 0); head.add(ear); }
  const mn = kit.roundedBox(0.08 * s, 0.6 * s, 0.4 * s, 0.03 * s, F.m(mane)); mn.position.set(0, 0.2 * s, 0.32 * s); mn.rotation.x = 0.45; body.add(mn);
  const saddle = kit.roundedBox(0.54 * s, 0.12 * s, 0.4 * s, 0.05 * s, F.m(o.saddle ?? 'teal')); saddle.position.set(0, 0.14 * s, -0.05 * s); body.add(saddle);
  const trim = bulbRow(kit, 0.36 * s, 4, 'bulb', null, 0.035 * s); trim.rotation.y = Math.PI / 2; trim.position.set(0.28 * s, 0.1 * s, -0.05 * s); body.add(trim);
  const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, 0.05 * s, -0.55 * s); body.add(tail); const tm = coneC(kit, 0.09 * s, 0.5 * s, F.m(mane), 6); tm.rotation.x = -2.4; tm.position.z = -0.15 * s; tail.add(tm);
  const legs = [['legFL', 0.15, 0.4], ['legFR', -0.15, 0.4], ['legBL', 0.15, -0.4], ['legBR', -0.15, -0.4]];
  for (const [n, x, z] of legs) { const L = kit.group(); L.name = n; L.position.set(x * s, 0.8 * s, z * s); const lm = kit.cyl(0.05 * s, 0.06 * s, 0.6 * s, F.m(c), 6); lm.position.y = -0.62 * s; L.add(lm); const hoof = kit.cyl(0.07 * s, 0.07 * s, 0.08 * s, F.m('brass'), 8); hoof.position.y = -0.66 * s; L.add(hoof); L.rotation.x = z > 0 ? -0.5 : 0.5; g.add(L); }
  if (o.pole !== false) { const p = kit.cyl(0.04 * s, 0.04 * s, (o.poleH ?? 2.6) * s, F.m('brass'), 8); p.position.y = 0; g.add(p); }
  const key = windKey(kit, 0.6 * s); key.name = o.keyName ?? 'key'; key.rotation.y = Math.PI; key.position.set(0, 1.05 * s, -0.6 * s); body.add(key);
  return g;
}
// round wooden circus drum (platform), radius r, height h
export function circusDrum(kit, r = 1, h = 0.8, c = 'crimson', band = 'cream') {
  const F = K(kit); const g = kit.group(); g.add(kit.cyl(r, r, h, F.m(c), 24));
  for (const y of [-0.012, h - 0.104]) { const b = kit.cyl(r * 1.03, r * 1.03, 0.1, F.m('brass'), 24); b.position.y = y; g.add(b); } // top band ends just under the drum lid (no z-fight)
  const n = Math.max(6, Math.round(r * 8)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const z = kit.box(0.04, h * 0.85, 0.04, F.m(band)); z.position.set(Math.sin(a) * r * 1.01, 0.05, Math.cos(a) * r * 1.01); z.rotation.set(0, a, i % 2 ? 0.45 : -0.45); g.add(z); }
  const top = kit.cyl(r * 0.97, r * 0.97, 0.03, F.m('canvas'), 24); top.position.y = h; g.add(top);
  const star = kit.star(r * 0.35, 0.03, F.m('bulb')); star.rotation.x = -Math.PI / 2; star.position.set(0, h + 0.02, 0); g.add(star);
  return g;
}
// brass upright gear (axis Z) radius r
export function brassGear(kit, r = 0.5, th = 0.15, teeth = 10, c = 'brass') {
  const F = K(kit); const g = kit.group(); const disc = cylC(kit, r * 0.82, r * 0.82, th, F.m(c), 20); disc.rotation.x = Math.PI / 2; g.add(disc);
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2; const t = kit.box(r * 0.28, r * 0.3, th, F.m(c)); t.position.set(Math.sin(a) * r * 0.75, Math.cos(a) * r * 0.75, 0); t.rotation.z = -a; g.add(t); }
  const hub = cylC(kit, r * 0.25, r * 0.25, th * 1.4, F.m('brassDark'), 10); hub.rotation.x = Math.PI / 2; g.add(hub);
  return g;
}
// strongman-style dumbbell (along X)
export function dumbbell(kit, len = 1.2, r = 0.28) {
  const F = K(kit); const g = kit.group(); const bar = cylC(kit, 0.05, 0.05, len, F.m('iron'), 8); bar.rotation.z = Math.PI / 2; g.add(bar);
  for (const sx of [-1, 1]) { const b = ball(kit, r, F.m('ink'), undefined, 14); b.position.x = sx * len / 2; g.add(b); const st = kit.star(r * 0.5, 0.03, F.m('bulb')); st.rotation.y = sx * Math.PI / 2; st.position.set(sx * (len / 2 + r * 0.95), -r * 0.45, 0); g.add(st); }
  return g;
}
// juggling pin (bottom at 0, length L)
export function jugglePin(kit, L = 0.6, c = 'white', band = 'crimson') {
  const F = K(kit); const g = kit.group(); const body = kit.mesh(G('pin', () => { const pts = []; pts.push(new THREE.Vector2(0.001, 0)); for (let i = 0; i <= 16; i++) { const t = i / 16, u = 1 - t; const r = u < 0.4 ? 0.035 + u * 0.03 : 0.047 + 0.085 * Math.sin(Math.min(1, (u - 0.4) / 0.6) * Math.PI * 0.92) ** 0.8; pts.push(new THREE.Vector2(r, t)); } /* body low, handle up */ pts.push(new THREE.Vector2(0.001, 1)); const q = new THREE.LatheGeometry(pts, 10); return q; }), F.m(c)); body.scale.set(L / 0.6 * 1, L, L / 0.6); g.add(body);
  const b = cylC(kit, 0.07 * L / 0.6, 0.07 * L / 0.6, 0.06 * L, F.m(band), 10); b.position.y = L * 0.62; g.add(b);
  return g;
}
// cream pie (custard + crust), bottom at 0
export function pie(kit, r = 0.25) { const F = K(kit); const g = kit.group(); g.add(kit.cyl(r, r * 0.85, r * 0.35, F.m('wood'), 14)); const c = kit.blob(r * 0.9, F.m('white'), undefined, 1, 0.45, 1); c.position.y = r * 0.25; g.add(c); const ch = ball(kit, r * 0.18, F.m('red'), undefined, 8); ch.position.y = r * 0.72; g.add(ch); return g; }
// pennant bunting along X (len), hanging from y=0 downward
export function bunting(kit, len, n = 0, cols = ['crimson', 'bulb', 'teal', 'cream']) {
  const F = K(kit); const g = kit.group(); n = n || Math.max(3, Math.round(len / 0.5));
  const cord = kit.box(len, 0.02, 0.02, F.m('ink')); g.add(cord);
  for (let i = 0; i < n; i++) { const f = coneC(kit, 0.14, 0.32, F.m(cols[i % cols.length]), 3); f.rotation.z = Math.PI; f.scale.z = 0.25; f.position.set(-len / 2 + (len * (i + 0.5)) / n, -0.16 - Math.sin(((i + 0.5) / n) * Math.PI) * 0.15, 0); g.add(f); }
  return g;
}

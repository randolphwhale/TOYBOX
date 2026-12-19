// stomp "Big Stomp Boulevard": palette + shared model builders (toy-city pastels, hazard yellow, monster green/purple,
// Defence Corps blue). Pure builders, nothing runs at import. Origin bottom-centre, front +Z unless stated.
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { legPivot } from '../../systems/mounts.js';
import { ball, cylC, coneC, torusC } from '../../parts/enemies_models.js';

export { ball, cylC, coneC, torusC };
export const FR = 'stomp';
export const C = {
  pink: 0xffb8d2, mint: 0xa8e6cf, sky: 0xa9d6ff, lemon: 0xfff1a8, lilac: 0xd6c2ff, peach: 0xffd3b0, cream: 0xfff8ee,
  hazard: 0xffd23f, ink: 0x2b2b3a, asphalt: 0x5a5d6e, asphaltDark: 0x44465a, concrete: 0xd9d6e3, curb: 0xeceaf2, glass: 0x9fd8ff,
  green: 0x5fd35a, greenDark: 0x2f9a45, belly: 0xd8f5a0, purple: 0x8a52e0, purpleDark: 0x4a2a8a, beam: 0xb6ff4a, beamP: 0xd08cff,
  corps: 0x3f7fd8, corpsDark: 0x24508f, white: 0xf4f6fb, red: 0xe8434b, orange: 0xff8a3d, olive: 0x7f9a4a, steel: 0xb5bccb, steelDark: 0x6c7488,
  grass: 0x8fdc6a, grassDark: 0x6cbf4f, trunk: 0xb07a4a, water: 0x6fc8ff, lava: 0xff6a2a, rock: 0x8a7f95, sand: 0xf6e3a8,
  moth: 0xf0d8a0, mothWing: 0xb59cf0, crab: 0xff6a5a, slime: 0x9cf05a, gold: 0xffd23f, robotRed: 0xe8434b,
};
const PAL = { base: C.lilac, dark: 0x3b2f5a, light: C.cream, accent: C.hazard, glow: C.beam, trim: C.hazard, metal: C.steel,
  pink: C.pink, mint: C.mint, sky: C.sky, lemon: C.lemon, hazard: C.hazard, ink: C.ink, green: C.green, purple: C.purple, corps: C.corps, asphalt: C.asphalt };
// fkit with the stomp palette merged in (fkit falls back to meadow for unknown ids)
export function S(kit) { const F = fkit(kit, FR); Object.assign(F.pal, PAL); return F; }
export const shared = (g) => { g.userData.shared = true; return g; };

// ---------- small helpers
export const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
export function hazardStripes(kit, w, h, d, n = 0) {
  const g = kit.group(); const k = n || Math.max(2, Math.round(w / 0.4)); const sw = w / k;
  for (let i = 0; i < k; i++) { const b = kit.box(sw + 0.002, h, d, i % 2 ? C.ink : C.hazard); b.position.x = -w / 2 + sw * (i + 0.5); g.add(b); }
  return g;
}
// window grid on the +Z face of a w x h block (z = face position)
export function windows(kit, w, h, z, rows, cols, color = C.glass, y0 = 0.4, lit = 0) {
  const g = kit.group(); const ww = (w * 0.7) / cols, hh = (h - y0 - 0.3) / rows * 0.6;
  const m = kit.mat(color, lit ? { emissive: color, emissiveIntensity: lit } : undefined);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const b = kit.box(ww * 0.8, hh, 0.06, m); b.castShadow = false;
    b.position.set(-w * 0.35 + ww * (c + 0.5), y0 + ((h - y0 - 0.3) / rows) * r + hh * 0.2, z); g.add(b);
  }
  return g;
}
export function windowsAround(kit, w, h, d, rows, colsW, colsD, color, y0, lit) {
  const g = kit.group();
  const f = windows(kit, w, h, d / 2 + 0.02, rows, colsW, color, y0, lit); g.add(f);
  const b = windows(kit, w, h, d / 2 + 0.02, rows, colsW, color, y0, lit); b.rotation.y = Math.PI; g.add(b);
  const l = windows(kit, d, h, w / 2 + 0.02, rows, colsD, color, y0, lit); l.rotation.y = Math.PI / 2; g.add(l);
  const r = windows(kit, d, h, w / 2 + 0.02, rows, colsD, color, y0, lit); r.rotation.y = -Math.PI / 2; g.add(r);
  return g;
}
export function pitchedRoof(kit, w, d, h, color) {
  const g = kit.group();
  const geo = new THREE.BufferGeometry();
  const x = w / 2, z = d / 2;
  const v = [-x, 0, z, x, 0, z, 0, h, z, -x, 0, -z, 0, h, -z, x, 0, -z];
  const idx = [0, 1, 2, 5, 3, 4, 0, 2, 4, 0, 4, 3, 1, 5, 4, 1, 4, 2, 0, 3, 5, 0, 5, 1];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = kit.mesh(geo.toNonIndexed(), color); m.geometry.computeVertexNormals(); g.add(m);
  return g;
}
export function door(kit, w = 0.6, h = 1, color = C.red) { const g = kit.group(); const d = kit.roundedBox(w, h, 0.08, 0.04, color); g.add(d); const k = kit.sphere(0.05, C.hazard); k.position.set(w * 0.3, h * 0.45, 0.05); g.add(k); return g; }
export function awning(kit, w, d = 0.6, a = C.pink, b = C.cream) {
  const g = kit.group(); const n = Math.max(3, Math.round(w / 0.35)); const sw = w / n;
  for (let i = 0; i < n; i++) { const s = kit.box(sw, 0.06, d, i % 2 ? a : b); s.position.set(-w / 2 + sw * (i + 0.5), 0, d / 2); s.rotation.x = 0.35; g.add(s); }
  return g;
}

// ---------- toy buildings (bottom centre)
export function toyHouse(kit, w, h, d, wall = C.peach, roof = C.red) {
  const g = kit.group();
  g.add(kit.roundedBox(w, h * 0.62, d, 0.06, wall));
  const r = pitchedRoof(kit, w * 1.08, d * 1.08, h * 0.38, roof); r.position.y = h * 0.62; g.add(r);
  const dr = door(kit, w * 0.22, h * 0.36, C.ink); dr.position.set(0, 0, d / 2 + 0.01); g.add(dr);
  for (const sx of [-1, 1]) { const wn = kit.box(w * 0.18, h * 0.16, 0.05, C.glass); wn.position.set(sx * w * 0.3, h * 0.3, d / 2 + 0.02); g.add(wn); const sill = kit.box(w * 0.22, 0.05, 0.08, C.cream); sill.position.set(sx * w * 0.3, h * 0.29, d / 2 + 0.03); g.add(sill); }
  const ch = kit.box(w * 0.12, h * 0.25, w * 0.12, C.cream); ch.position.set(w * 0.25, h * 0.7, -d * 0.15); g.add(ch);
  return g;
}
export function toyShop(kit, w, h, d, wall = C.mint, aw = C.pink) {
  const g = kit.group();
  g.add(kit.roundedBox(w, h, d, 0.06, wall));
  const trim = kit.box(w * 1.02, h * 0.08, d * 1.02, C.cream); trim.position.y = h * 0.92 + 0.012; g.add(trim);
  const win = kit.box(w * 0.7, h * 0.35, 0.05, C.glass); win.position.set(0, h * 0.12, d / 2 + 0.02); g.add(win);
  const a = awning(kit, w * 0.86, 0.5, aw, C.cream); a.position.set(0, h * 0.55, d / 2); g.add(a);
  const sign = kit.roundedBox(w * 0.5, h * 0.16, 0.1, 0.04, C.hazard); sign.position.set(0, h * 0.7, d / 2 + 0.04); g.add(sign);
  return g;
}
export function toyTower(kit, w, h, d, wall = C.sky, floors = 4, lit = 0) {
  const g = kit.group();
  g.add(kit.roundedBox(w, h, d, 0.08, wall));
  const cols = Math.max(2, Math.round(w / 0.8)), colsD = Math.max(2, Math.round(d / 0.8));
  g.add(windowsAround(kit, w, h, d, floors, cols, colsD, C.glass, 0.5, lit));
  for (let i = 1; i < floors; i++) { const b = kit.box(w * 1.01, 0.08, d * 1.01, C.cream); b.position.y = (h / floors) * i; g.add(b); }
  const cap = kit.roundedBox(w * 1.06, 0.2, d * 1.06, 0.05, C.cream); cap.position.y = h; g.add(cap);
  return g;
}
export function waterTank(kit, r = 0.5) {
  const g = kit.group();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = kit.cyl(0.04, 0.04, r * 1.2, C.trunk, 5); l.position.set(x * r * 0.6, 0, z * r * 0.6); g.add(l); }
  const t = kit.cyl(r, r, r * 1.3, C.trunk, 14); t.position.y = r * 1.2; g.add(t);
  const top = kit.cone(r * 1.08, r * 0.5, C.red, 14); top.position.y = r * 2.5; g.add(top);
  return g;
}
export function toyTree(kit, s = 1, c = C.green) {
  const g = kit.group(); const t = kit.cyl(0.1 * s, 0.14 * s, 0.8 * s, C.trunk, 8); g.add(t);
  const b = kit.sphere(0.5 * s, c); b.position.y = 0.65 * s; g.add(b);
  const b2 = kit.sphere(0.32 * s, C.mint); b2.position.set(0.2 * s, 1.1 * s, 0.1 * s); g.add(b2);
  return g;
}

// ---------- Defence Corps vehicles
export function treads(kit, len, w, h, c = C.ink) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const t = kit.roundedBox(w * 0.28, h, len, h * 0.45, c); t.position.x = sx * w * 0.38; g.add(t);
    for (let i = 0; i < 3; i++) { const wh = cylC(kit, h * 0.32, h * 0.32, w * 0.3, C.steel, 10); wh.rotation.z = Math.PI / 2; wh.position.set(sx * w * 0.38, h * 0.5, -len * 0.3 + i * len * 0.3); g.add(wh); } }
  return g;
}
export function tankMesh(kit, s = 1, hull = C.corps, opts = {}) {
  const g = kit.group();
  g.add(treads(kit, 1.5 * s, 1.1 * s, 0.38 * s));
  const h = kit.roundedBox(0.9 * s, 0.35 * s, 1.35 * s, 0.1 * s, hull); h.position.y = 0.3 * s; g.add(h);
  const star = kit.box(0.25 * s, 0.02, 0.25 * s, C.white); star.position.set(0, 0.66 * s, -0.4 * s); star.rotation.y = Math.PI / 4; g.add(star);
  const tur = kit.group(); tur.name = 'turret'; tur.position.y = 0.65 * s; g.add(tur);
  const dome = ball(kit, 0.34 * s, hull); dome.scale.y = 0.65; tur.add(dome);
  const bar = kit.group(); bar.name = 'barrel'; bar.position.set(0, 0.1 * s, 0.15 * s); tur.add(bar);
  const b = cylC(kit, opts.wide ? 0.1 * s : 0.06 * s, 0.08 * s, 0.8 * s, opts.barrel ?? C.steelDark, 10); b.rotation.x = Math.PI / 2; b.position.z = 0.4 * s; bar.add(b);
  const tip = cylC(kit, 0.09 * s, 0.09 * s, 0.1 * s, C.hazard, 10); tip.rotation.x = Math.PI / 2; tip.position.z = 0.8 * s; bar.add(tip);
  const hatch = kit.cyl(0.14 * s, 0.14 * s, 0.05 * s, C.hazard, 12); hatch.position.set(0, 0.2 * s, -0.05 * s); tur.add(hatch);
  return g;
}
export function jetMesh(kit, s = 1, c = C.corps) {
  const g = kit.group();
  const f = kit.capsule(0.22 * s, 1.3 * s, c); f.rotation.x = Math.PI / 2; f.position.set(0, 0.25 * s, -0.87 * s); g.add(f);
  const nose = coneC(kit, 0.22 * s, 0.45 * s, C.white, 12); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.47 * s, 0.85 * s); g.add(nose);
  const cp = ball(kit, 0.17 * s, C.glass, { transparent: true, opacity: 0.8 }); cp.scale.set(1, 0.8, 1.8); cp.position.set(0, 0.66 * s, 0.25 * s); g.add(cp);
  const wing = kit.roundedBox(2.0 * s, 0.06 * s, 0.6 * s, 0.03, c); wing.position.set(0, 0.42 * s, -0.1 * s); g.add(wing);
  for (const sx of [-1, 1]) { const tipc = kit.box(0.2 * s, 0.07 * s, 0.6 * s, C.hazard); tipc.position.set(sx * 0.95 * s, 0.42 * s, -0.1 * s); g.add(tipc); }
  const fin = kit.roundedBox(0.06 * s, 0.45 * s, 0.4 * s, 0.02, c); fin.position.set(0, 0.6 * s, -0.75 * s); g.add(fin);
  const tail = kit.roundedBox(0.8 * s, 0.05 * s, 0.3 * s, 0.02, c); tail.position.set(0, 0.45 * s, -0.8 * s); g.add(tail);
  const ex = cylC(kit, 0.16 * s, 0.16 * s, 0.05 * s, C.orange, 10, { emissive: C.orange }); ex.rotation.x = Math.PI / 2; ex.position.set(0, 0.47 * s, -0.95 * s); g.add(ex);
  return g;
}
export function truckMesh(kit, s = 1, c = C.corps) {
  const g = kit.group();
  for (const sx of [-1, 1]) for (const z of [-0.5, 0.5]) { const w = cylC(kit, 0.2 * s, 0.2 * s, 0.16 * s, C.ink, 12); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.45 * s, 0.2 * s, z * s); g.add(w); }
  const bed = kit.roundedBox(0.95 * s, 0.25 * s, 1.6 * s, 0.06, C.steelDark); bed.position.y = 0.22 * s; g.add(bed);
  const cab = kit.roundedBox(0.9 * s, 0.55 * s, 0.55 * s, 0.1 * s, c); cab.position.set(0, 0.45 * s, 0.5 * s); g.add(cab);
  const ws = kit.box(0.7 * s, 0.22 * s, 0.04, C.glass); ws.position.set(0, 0.72 * s, 0.78 * s); g.add(ws);
  const st = hazardStripes(kit, 0.95 * s, 0.08 * s, 0.04, 6); st.position.set(0, 0.34 * s, 0.79 * s); g.add(st);
  return g;
}
export function heliMesh(kit, s = 1, c = C.corps) {
  const g = kit.group();
  const b = ball(kit, 0.45 * s, c); b.scale.set(1, 0.9, 1.3); b.position.y = 0.55 * s; g.add(b);
  const w = ball(kit, 0.3 * s, C.glass, { transparent: true, opacity: 0.85 }); w.scale.set(1, 0.8, 0.7); w.position.set(0, 0.65 * s, 0.35 * s); g.add(w);
  const tb = cylC(kit, 0.06 * s, 0.12 * s, 1.0 * s, c, 8); tb.rotation.x = Math.PI / 2; tb.position.set(0, 0.6 * s, -0.95 * s); g.add(tb);
  const tr = kit.group(); tr.name = 'tailRotor'; tr.position.set(0.08 * s, 0.65 * s, -1.4 * s); g.add(tr);
  const trb = kit.box(0.02, 0.5 * s, 0.06 * s, C.ink); trb.position.y = -0.25 * s; tr.add(trb);
  for (const sx of [-1, 1]) { const sk = kit.box(0.05 * s, 0.05 * s, 1.0 * s, C.ink); sk.position.set(sx * 0.3 * s, 0.05 * s, 0); g.add(sk); }
  const mast = kit.cyl(0.05 * s, 0.05 * s, 0.2 * s, C.ink, 6); mast.position.y = 0.95 * s; g.add(mast);
  const rot = kit.group(); rot.name = 'rotor'; rot.position.y = 1.15 * s; g.add(rot);
  for (let i = 0; i < 2; i++) { const bl = kit.box(2.2 * s, 0.03 * s, 0.14 * s, C.ink); bl.rotation.y = (i * Math.PI) / 2; rot.add(bl); }
  return g;
}
export function soldierMesh(kit, s = 1, c = C.corps) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const l = kit.cyl(0.07 * s, 0.08 * s, 0.3 * s, C.corpsDark, 6); l.position.x = sx * 0.1 * s; g.add(l); }
  const b = kit.roundedBox(0.36 * s, 0.38 * s, 0.26 * s, 0.08 * s, c); b.position.y = 0.28 * s; g.add(b);
  const belt = kit.box(0.38 * s, 0.05 * s, 0.28 * s, C.hazard); belt.position.y = 0.32 * s; g.add(belt);
  const h = ball(kit, 0.17 * s, 0xffd3b0); h.position.y = 0.82 * s; g.add(h);
  const helm = ball(kit, 0.19 * s, C.olive); helm.scale.y = 0.6; helm.position.y = 0.9 * s; g.add(helm);
  return g;
}

// ---------- the giant monster (biped kaiju rig; Mount animates legL/legR/body/head/tail)
// look: {body, dark, belly, spike, eye, horns, wings}
export function monsterRig(kit, look = {}) {
  const body = look.body ?? C.green, dark = look.dark ?? C.greenDark, belly = look.belly ?? C.belly, spike = look.spike ?? C.purple;
  const root = kit.group(); const grow = kit.group(); grow.name = 'grow'; root.add(grow);
  const legH = 0.75;
  for (const sx of [-1, 1]) {
    const L = legPivot(kit, sx < 0 ? 'legL' : 'legR', sx * 0.38, legH, 0, 0.2, dark, dark);
    const thigh = kit.blob(0.3, body, undefined, 1, 1.2, 1.1); thigh.position.set(0, -0.45, 0); L.add(thigh);
    for (let i = -1; i <= 1; i++) { const toe = coneC(kit, 0.06, 0.16, C.cream, 5); toe.rotation.x = Math.PI / 2; toe.position.set(i * 0.12, -legH + 0.06, 0.3); L.add(toe); }
    grow.add(L);
  }
  const bod = kit.group(); bod.name = 'body'; bod.position.y = legH; grow.add(bod);
  const torso = kit.blob(0.62, body, undefined, 1, 1.25, 0.95); torso.position.y = -0.15; bod.add(torso);
  const bel = kit.blob(0.45, belly, undefined, 1, 1.25, 0.6); bel.position.set(0, -0.08, 0.3); bod.add(bel);
  for (let i = 0; i < 4; i++) { const st = kit.box(0.5 - i * 0.06, 0.04, 0.05, dark); st.position.set(0, 0.1 + i * 0.22, 0.58); bod.add(st); }
  // back spikes
  for (let i = 0; i < 5; i++) { const sp = coneC(kit, 0.12 - i * 0.012, 0.36 - i * 0.03, spike, 5); sp.position.set(0, 1.25 - i * 0.24, -0.4 - i * 0.06); sp.rotation.x = -0.6; bod.add(sp); }
  // arms
  for (const sx of [-1, 1]) {
    const a = kit.group(); a.name = sx < 0 ? 'armL' : 'armR'; a.position.set(sx * 0.6, 0.85, 0.15); bod.add(a);
    const up = cylC(kit, 0.12, 0.1, 0.5, body, 8); up.position.set(0, -0.2, 0.05); up.rotation.x = -0.4; a.add(up);
    const hand = ball(kit, 0.14, body); hand.position.set(0, -0.42, 0.18); a.add(hand);
    for (let i = -1; i <= 1; i++) { const cl = coneC(kit, 0.035, 0.12, C.cream, 4); cl.rotation.x = Math.PI / 2 + 0.3; cl.position.set(i * 0.07, -0.46, 0.32); a.add(cl); }
  }
  // head
  const head = kit.group(); head.name = 'head'; head.position.set(0, 1.35, 0.2); bod.add(head);
  const skull = kit.blob(0.38, body, undefined, 1.05, 0.9, 1.15); skull.position.y = -0.1; head.add(skull);
  const snout = kit.roundedBox(0.5, 0.26, 0.4, 0.12, body); snout.position.set(0, 0.0, 0.38); head.add(snout);
  const jaw = kit.group(); jaw.name = 'jaw'; jaw.position.set(0, -0.02, 0.2); head.add(jaw);
  const jm = kit.roundedBox(0.46, 0.14, 0.42, 0.06, belly); jm.position.set(0, -0.1, 0.18); jaw.add(jm);
  for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const t = coneC(kit, 0.03, 0.08, 0xffffff, 4); t.rotation.x = Math.PI; t.position.set(sx * (0.12 + i * 0.07), 0.0, 0.55 - i * 0.08); head.add(t); }
  const mouthGlow = ball(kit, 0.1, look.beam ?? C.beam, { emissive: look.beam ?? C.beam, emissiveIntensity: 1 }); mouthGlow.name = 'mouthGlow'; mouthGlow.position.set(0, -0.06, 0.55); mouthGlow.visible = false; mouthGlow.castShadow = false; head.add(mouthGlow);
  const eyes = kit.eyes(0.1, 0.17); eyes.position.set(0, 0.22, 0.3); head.add(eyes);
  for (const sx of [-1, 1]) { const brow = kit.box(0.18, 0.05, 0.06, dark); brow.position.set(sx * 0.17, 0.36, 0.33); brow.rotation.z = -sx * 0.3; head.add(brow); }
  if (look.horns !== false) for (const sx of [-1, 1]) { const h = coneC(kit, 0.07, 0.3, spike, 6); h.position.set(sx * 0.22, 0.32, -0.05); h.rotation.set(-0.5, 0, -sx * 0.4); head.add(h); }
  if (look.wings) for (const sx of [-1, 1]) { const w = kit.group(); w.name = sx < 0 ? 'wingL' : 'wingR'; w.position.set(sx * 0.4, 1.0, -0.45); w.userData.side = sx; const m = kit.roundedBox(1.1, 0.05, 0.7, 0.03, look.wings); m.position.set(sx * 0.55, 0, 0); w.add(m); bod.add(w); }
  // tail
  const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -0.2, -0.5); bod.add(tail);
  let z = 0;
  for (let i = 0; i < 4; i++) { const r = 0.26 - i * 0.05; const seg = kit.blob(r, i % 2 ? dark : body, undefined, 1, 0.9, 1.6); seg.position.set(0, -0.15 - i * 0.06, -z - r); tail.add(seg); const sp = coneC(kit, 0.06, 0.18 - i * 0.02, spike, 4); sp.position.set(0, r * 1.6 - 0.15 - i * 0.06, -z - r); sp.rotation.x = -0.7; tail.add(sp); z += r * 1.5; }
  return root;
}

// ---------- the combining super-robot (Unity Megabot) / Titan-Bot body parts
export function robotRig(kit, o = {}) {
  const a = o.a ?? C.white, b = o.b ?? C.corps, c = o.c ?? C.robotRed, glow = o.glow ?? 0x7fe8ff;
  const root = kit.group();
  const legH = 1.0;
  for (const sx of [-1, 1]) {
    const L = legPivot(kit, sx < 0 ? 'legL' : 'legR', sx * 0.42, legH, 0, 0.2, b, C.ink);
    const shin = kit.roundedBox(0.4, 0.6, 0.5, 0.08, a); shin.position.set(0, -0.85, 0.02); L.add(shin);
    const foot = kit.roundedBox(0.46, 0.2, 0.7, 0.06, c); foot.position.set(0, -legH, 0.1); L.add(foot);
    root.add(L);
  }
  const bod = kit.group(); bod.name = 'body'; bod.position.y = legH; root.add(bod);
  const hip = kit.roundedBox(0.9, 0.3, 0.5, 0.08, C.steelDark); bod.add(hip);
  const chest = kit.roundedBox(1.2, 0.9, 0.7, 0.14, b); chest.position.y = 0.3; bod.add(chest);
  const plate = kit.roundedBox(0.8, 0.4, 0.1, 0.05, c); plate.position.set(0, 0.6, 0.35); bod.add(plate);
  const core = ball(kit, 0.14, glow, { emissive: glow, emissiveIntensity: 1 }); core.name = 'core'; core.position.set(0, 0.62, 0.42); core.castShadow = false; bod.add(core);
  const vee = kit.box(0.9, 0.08, 0.05, C.hazard); vee.position.set(0, 0.95, 0.36); bod.add(vee);
  for (const sx of [-1, 1]) {
    const sh = kit.roundedBox(0.4, 0.36, 0.5, 0.1, c); sh.position.set(sx * 0.78, 0.95, 0); bod.add(sh);
    const arm = kit.group(); arm.name = sx < 0 ? 'armL' : 'armR'; arm.position.set(sx * 0.8, 1.0, 0); bod.add(arm);
    const up = kit.roundedBox(0.26, 0.5, 0.3, 0.06, a); up.position.y = -0.55; arm.add(up);
    const fist = kit.roundedBox(0.36, 0.34, 0.36, 0.08, b); fist.position.y = -0.95; arm.add(fist);
  }
  const head = kit.group(); head.name = 'head'; head.position.set(0, 1.25, 0); bod.add(head);
  const hm = kit.roundedBox(0.5, 0.42, 0.45, 0.1, a); head.add(hm);
  const vis = kit.box(0.42, 0.1, 0.05, glow, { emissive: glow }); vis.position.set(0, 0.22, 0.23); vis.castShadow = false; head.add(vis);
  const crest = kit.box(0.6, 0.08, 0.08, C.hazard); crest.position.set(0, 0.42, 0.12); crest.rotation.z = 0; head.add(crest);
  for (const sx of [-1, 1]) { const fin = coneC(kit, 0.06, 0.32, C.hazard, 4); fin.position.set(sx * 0.3, 0.5, 0.1); fin.rotation.z = -sx * 0.7; head.add(fin); }
  return root;
}

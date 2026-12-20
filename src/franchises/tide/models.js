// tide "Brinebeard Bay": shared model helpers (teal sea, coral, bleached wood, brass). Pure builders, no work at import.
// Every helper returns an Object3D with its origin at the bottom-centre, front +Z (unless stated).
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';
import { ball, cylC, coneC, torusC } from '../../parts/enemies_models.js';

export const C = {
  iron: 0x3b4450, ironDark: 0x262c35, rope: 0xc8a96a, darkwood: 0x8a6a48, plank: 0xd8c9a8, plank2: 0xc4b28c, sash: 0xd94a3a,
  kelp: 0x3f9a5a, kelpDark: 0x2c7446, pearl: 0xf6f0ff, ghost: 0x9ff5e0, ink: 0x2a2340, shell: 0xffd1b8, gold: 0xffc94a,
  sail: 0xf3ead2, stripe: 0x2a7f9e, rock: 0x8f9aa0, rockDark: 0x6c777e, foam: 0xf4fffd, purple: 0x8a5ad6, crab: 0xf0603e,
  jelly: 0xff9ed8, eel: 0x6fbf5a, shark: 0x7b93a8, skin: 0xffd0a6, beard: 0x3a2a24, sand: 0xf2d98d, coral2: 0xff9f4a, teal: 0x1fa6a8,
};

export const T = (kit) => fkit(kit, 'tide');
export { ball, cylC, coneC, torusC };

// ---------- wood & rope ----------
export function plankDeck(kit, w, d, h = 0.3, alongX = true) {
  const F = T(kit); const g = kit.group();
  const n = Math.max(2, Math.round((alongX ? d : w) / 0.5));
  const step = (alongX ? d : w) / n;
  for (let i = 0; i < n; i++) {
    const p = F.panel(alongX ? w : step - 0.04, h, alongX ? step - 0.04 : d, i % 3 === 1 ? C.plank2 : 'wood', 0.05);
    if (alongX) p.position.z = -d / 2 + step * (i + 0.5); else p.position.x = -w / 2 + step * (i + 0.5);
    g.add(p);
  }
  return g;
}
export function rope(kit, len, r = 0.045) { return kit.cyl(r, r, len, C.rope, 6); }
export function ropeCoil(kit, R = 0.3) { const g = kit.group(); for (let i = 0; i < 3; i++) { const t = kit.torus(R - i * 0.06, 0.05, C.rope); t.geometry.translate(0, -(R - i * 0.06) - 0.05, 0); t.rotation.x = Math.PI / 2; t.position.y = 0.05 + i * 0.09; g.add(t); } return g; }
export function brassBand(kit, r, h = 0.1) { return kit.cyl(r, r, h, T(kit).m('brass'), 16); }

export function barrel(kit, r = 0.4, h = 1, wood = C.darkwood) {
  const F = T(kit); const g = kit.group();
  const body = kit.cyl(r, r, h, wood, 14); body.scale.set(1, 1, 1); g.add(body);
  const belly = kit.cyl(r * 1.06, r * 1.06, h * 0.5, wood, 14); belly.position.y = h * 0.25; g.add(belly);
  for (const y of [h * 0.12, h * 0.8]) { const b = kit.cyl(r * 1.05, r * 1.05, h * 0.07, F.m('brass'), 14); b.position.y = y; g.add(b); }
  const lid = kit.cyl(r * 0.85, r * 0.85, 0.03, C.plank2, 14); lid.position.y = h; g.add(lid);
  return g;
}
export function keg(kit, r = 0.35, lit = false) {
  const g = barrel(kit, r, r * 2.1, 0x9a5b3a);
  const label = kit.box(r * 0.9, r * 0.6, 0.04, 0x2a2340); label.position.set(0, r * 0.75, r * 1.07); g.add(label);
  const skull = kit.sphere(r * 0.16, 0xf4fffd); skull.position.set(0, r * 0.82, r * 1.1); g.add(skull);
  const fuse = kit.cyl(0.03, 0.03, 0.25, C.rope, 5); fuse.position.y = r * 2.1; fuse.rotation.z = 0.3; g.add(fuse);
  const spark = kit.sphere(0.07, 0xffc94a, { emissive: 0xff8a1f }); spark.position.set(-0.07, r * 2.1 + 0.2, 0); spark.name = 'spark'; spark.visible = lit; spark.castShadow = false; g.add(spark);
  return g;
}

// ---------- iron & brass ----------
export function cannonBarrel(kit, len = 1.2, r = 0.22) {
  const F = T(kit); const g = kit.group();
  const b = cylC(kit, r * 0.85, r, len, C.iron, 14); b.rotation.x = Math.PI / 2; b.position.z = len / 2; g.add(b);
  for (const z of [0.1, len * 0.55, len - 0.05]) { const ring = cylC(kit, r * 1.12, r * 1.12, 0.08, F.m('brass'), 14); ring.rotation.x = Math.PI / 2; ring.position.z = z; g.add(ring); }
  const knob = ball(kit, r * 0.55, C.iron); knob.position.z = -r * 0.4; g.add(knob);
  const mouth = cylC(kit, r * 0.55, r * 0.55, 0.02, 0x111118, 12); mouth.rotation.x = Math.PI / 2; mouth.position.z = len + 0.01; g.add(mouth);
  return g;
}
export function cannonOnCarriage(kit, len = 1.3) {
  const F = T(kit); const g = kit.group();
  for (const sx of [-1, 1]) { const side = F.panel(0.14, 0.5, 1.1, C.darkwood, 0.04); side.position.x = sx * 0.3; g.add(side);
    for (const z of [-0.35, 0.35]) { const wh = cylC(kit, 0.2, 0.2, 0.1, C.darkwood, 12); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.42, 0.2, z); g.add(wh); const hub = cylC(kit, 0.07, 0.07, 0.12, F.m('brass'), 8); hub.rotation.z = Math.PI / 2; hub.position.copy(wh.position); g.add(hub); } }
  const axle = F.panel(0.6, 0.12, 0.9, C.darkwood, 0.03); axle.position.y = 0.2; g.add(axle);
  const bar = cannonBarrel(kit, len, 0.24); bar.position.set(0, 0.62, -0.35); bar.name = 'barrel'; g.add(bar);
  return g;
}
export function anchor(kit, s = 1, c = C.iron) {
  const g = kit.group();
  const shank = kit.cyl(0.08 * s, 0.08 * s, 1.3 * s, c, 8); shank.position.y = 0.2 * s; g.add(shank);
  const ring = kit.torus(0.16 * s, 0.05 * s, c); ring.position.y = 1.45 * s; g.add(ring);
  const stock = kit.box(0.7 * s, 0.1 * s, 0.1 * s, c); stock.position.y = 1.25 * s; g.add(stock);
  const arm = new THREE.Mesh(new THREE.TorusGeometry(0.5 * s, 0.07 * s, 8, 18, Math.PI), kit.mat(c)); arm.rotation.z = Math.PI; arm.position.y = 0.7 * s; arm.castShadow = true; g.add(arm);
  for (const sx of [-1, 1]) { const fl = coneC(kit, 0.13 * s, 0.3 * s, c, 4); fl.position.set(sx * 0.5 * s, 0.75 * s, 0); g.add(fl); }
  return g;
}

// ---------- sea life ----------
export function shellFan(kit, r = 0.5, c = C.shell) {
  const g = kit.group(); const n = 7;
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / (n - 1)) * Math.PI; const rib = kit.box(0.12 * r * 2, r, 0.08 * r * 2, i % 2 ? c : 0xffe6d6); rib.geometry.translate(0, 0, 0); rib.position.set(0, 0, 0); rib.rotation.z = a * 0.85; g.add(rib); }
  const hinge = kit.sphere(r * 0.18, c); hinge.position.y = -r * 0.1; g.add(hinge);
  return g;
}
export function coralBranch(kit, h = 1.2, c = 'coral', seed = 1) {
  const F = T(kit); const g = kit.group();
  const m = F.m(c);
  const trunk = kit.cyl(0.08, 0.12, h * 0.55, m, 7); g.add(trunk);
  const k = [[0.35, 0.55, 0.4], [-0.4, 0.45, 0.5], [0.1, 0.7, -0.25], [-0.15, 0.85, 0.15]];
  k.forEach(([ax, y, az], i) => {
    const len = h * (0.4 + 0.12 * ((seed + i) % 3));
    const b = kit.cyl(0.05, 0.08, len, m, 6); b.position.y = h * y * 0.6; b.rotation.set(az, 0, ax); g.add(b);
    const tip = kit.sphere(0.08, m); tip.position.set(-Math.sin(ax) * len + 0, h * y * 0.6 + Math.cos(ax) * len * Math.cos(az) - 0.08, Math.sin(az) * len); g.add(tip);
  });
  return g;
}
export function kelpStrand(kit, h = 3, c = C.kelp) {
  const g = kit.group(); const n = Math.max(3, Math.round(h / 0.6));
  for (let i = 0; i < n; i++) {
    const leaf = kit.blob(0.22, i % 2 ? c : C.kelpDark, undefined, 0.55, 1.6, 0.25);
    leaf.position.set(Math.sin(i * 1.7) * 0.12, (i * h) / n, Math.cos(i * 1.3) * 0.08); leaf.rotation.set(0.2 * Math.sin(i), i * 0.9, 0.25 * Math.cos(i * 1.3)); g.add(leaf);
  }
  const bulb = kit.sphere(0.12, 0xb8d65a); bulb.position.y = h - 0.1; g.add(bulb);
  return g;
}
export function palmTree(kit, h = 4) {
  const F = T(kit); const g = kit.group(); const segs = 6; let x = 0;
  for (let i = 0; i < segs; i++) { const s = kit.cyl(0.2 - i * 0.012, 0.24 - i * 0.012, h / segs + 0.02, i % 2 ? 0xb99a6a : 0xa98a5c, 8); x += 0.06 * i; s.position.set(x, (i * h) / segs, 0); s.rotation.z = -0.04 * i; g.add(s); }
  const top = kit.group(); top.position.set(x + 0.1, h, 0); g.add(top);
  for (let i = 0; i < 7; i++) {
    const fr = kit.blob(0.32, i % 2 ? 0x3fbf6f : 0x2fa45c, undefined, 0.6, 0.18, 4.2); fr.geometry.translate(0, 0, 1.25); fr.rotation.set(0.5, (i / 7) * Math.PI * 2, 0); top.add(fr);
  }
  for (let i = 0; i < 3; i++) { const nut = kit.sphere(0.14, 0x7a5232); nut.position.set(Math.cos(i * 2.1) * 0.22, -0.25, Math.sin(i * 2.1) * 0.22); top.add(nut); }
  return g;
}
export function rockLump(kit, r = 1, c = C.rock, sx = 1, sy = 0.7, sz = 1) {
  const geo = new THREE.IcosahedronGeometry(r, 1); const p = geo.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.12 * Math.sin(v.x * 5.1 + v.z * 3.7) * Math.cos(v.y * 4.3); v.multiplyScalar(k); p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz); }
  geo.computeVertexNormals(); geo.translate(0, r * sy * 0.85, 0);
  return kit.mesh(geo, c);
}

// ---------- characters ----------
export function tricorn(kit, s = 1, c = 0x2a2340) {
  const F = T(kit); const g = kit.group();
  const crown = kit.cyl(0.22 * s, 0.26 * s, 0.22 * s, c, 12); g.add(crown);
  for (let i = 0; i < 3; i++) { const brim = kit.box(0.5 * s, 0.12 * s, 0.08 * s, c); brim.position.set(Math.sin((i * Math.PI * 2) / 3) * 0.22 * s, 0.04 * s, Math.cos((i * Math.PI * 2) / 3) * 0.22 * s); brim.rotation.set(-0.5, (i * Math.PI * 2) / 3, 0); g.add(brim); }
  const trim = kit.cyl(0.265 * s, 0.265 * s, 0.04 * s, F.m('brass'), 12); trim.position.y = 0.02 * s; g.add(trim);
  const badge = kit.sphere(0.06 * s, F.m('coral')); badge.position.set(0, 0.1 * s, 0.25 * s); g.add(badge);
  return g;
}
export function bandana(kit, s = 1, c = C.sash) { const g = kit.group(); const cap = kit.blob(0.3 * s, c, undefined, 1, 0.5, 1); g.add(cap); const knot = kit.sphere(0.07 * s, c); knot.position.set(0, 0.06 * s, -0.3 * s); g.add(knot); return g; }
export function cutlassMesh(kit, len = 0.8) {
  const F = T(kit); const g = kit.group();
  const grip = kit.cyl(0.035, 0.035, 0.18, C.darkwood, 6); g.add(grip);
  const guard = kit.torus(0.08, 0.02, F.m('brass')); guard.position.set(0, 0.1, 0); guard.rotation.y = Math.PI / 2; g.add(guard);
  const blade = kit.box(0.07, len, 0.02, 0xdfe7ee); blade.position.y = 0.2; blade.geometry.translate(0.015, 0, 0); g.add(blade);
  const tip = coneC(kit, 0.05, 0.14, 0xdfe7ee, 3); tip.position.set(0.02, 0.2 + len + 0.06, 0); tip.rotation.z = -0.3; g.add(tip);
  return g;
}
// pirate body: barrel torso, striped shirt, belt
export function sailorBody(kit, s = 1, shirt = C.stripe, belly = 0xf4fffd) {
  const F = T(kit); const g = kit.group();
  const legs = kit.group(); for (const sx of [-1, 1]) { const l = kit.cyl(0.1 * s, 0.12 * s, 0.35 * s, C.ink, 8); l.position.x = sx * 0.14 * s; legs.add(l); const b = kit.blob(0.12 * s, 0x2a1d18, undefined, 1, 0.6, 1.4); b.position.set(sx * 0.14 * s, 0, 0.04 * s); legs.add(b); }
  g.add(legs);
  const torso = kit.blob(0.34 * s, belly, undefined, 1, 1.05, 0.9); torso.position.y = 0.3 * s; g.add(torso);
  for (let i = 0; i < 3; i++) { const st = kit.cyl(0.345 * s, 0.345 * s, 0.06 * s, shirt, 14); st.position.y = (0.42 + i * 0.13) * s; st.scale.z = 0.9; g.add(st); }
  const belt = kit.cyl(0.36 * s, 0.36 * s, 0.08 * s, C.sash, 14); belt.position.y = 0.36 * s; belt.scale.z = 0.92; g.add(belt);
  const buckle = kit.box(0.1 * s, 0.08 * s, 0.04 * s, F.m('brass')); buckle.position.set(0, 0.36 * s, 0.32 * s); g.add(buckle);
  const head = kit.sphere(0.27 * s, C.skin); head.position.y = 0.92 * s; head.name = 'head'; g.add(head);
  const nose = kit.sphere(0.07 * s, 0xffb48a); nose.position.set(0, 1.08 * s, 0.25 * s); g.add(nose);
  return g;
}
export function tentacleSeg(kit, len = 3, r0 = 0.35, c = C.purple, segs = 7) {
  const g = kit.group(); const nodes = [];
  let parent = g;
  for (let i = 0; i < segs; i++) {
    const r = r0 * (1 - (i / segs) * 0.7); const node = kit.group(); node.position.y = i === 0 ? 0 : len / segs; parent.add(node);
    // The sections taper to their neighbours' radii. A rounded elbow
    // covers the join when the arm curls. Place the cups above the skin.
    const h=len/segs,next=r0*(1-(i+1)/segs*.7),mid=(r+next)*.5;
    node.add(kit.cyl(next,r,h,c,12));
    const elbow=ball(kit,next,c);elbow.position.y=h;node.add(elbow);
    const rim=kit.torus(mid*.44,mid*.106,0xffc6e8);
    rim.position.set(0,h*.5-mid*.546,mid);node.add(rim);
    const cup=ball(kit,mid*.34,0xba448e);
    cup.position.set(0,h*.5,mid*.996);cup.scale.z=.2;node.add(cup);
    nodes.push(node); parent = node;
  }
  g.userData.nodes = nodes;
  return g;
}
export function chestMesh(kit, w = 1, open = 0) {
  const F = T(kit); const g = kit.group(); const h = w * 0.55, d = w * 0.65;
  g.add(F.panel(w, h, d, C.darkwood, 0.05));
  const lid = kit.group(); lid.position.set(0, h, -d / 2); g.add(lid); lid.name = 'lid';
  const top = kit.cyl(d / 2, d / 2, w, C.darkwood, 12, undefined); top.geometry.rotateZ(Math.PI / 2); top.geometry.translate(0, -d / 2 + d / 2, d / 2); top.scale.y = 0.6; lid.add(top);
  lid.rotation.x = -open;
  for (const sx of [-0.36, 0.36]) { const band = kit.box(0.08, h + 0.02, d + 0.03, F.m('brass')); band.position.x = sx * w; g.add(band); }
  const lock = kit.box(0.16, 0.2, 0.06, F.m('brass')); lock.position.set(0, h * 0.55, d / 2); g.add(lock);
  return g;
}
export function goldHeap(kit, r = 0.6) {
  const g = kit.group(); const heap = kit.blob(r, C.gold, { emissive: 0x553300 }, 1, 0.45, 1); g.add(heap);
  for (let i = 0; i < 7; i++) { const c = kit.cyl(0.1, 0.1, 0.03, C.gold, 10, { emissive: 0x664400 }); const a = i * 2.4; c.position.set(Math.cos(a) * r * 0.6, r * 0.25 + (i % 3) * 0.06, Math.sin(a) * r * 0.6); c.rotation.set(0.6 * Math.sin(i), 0, 0.5 * Math.cos(i)); g.add(c); }
  const gem = kit.sphere(0.1, 0xff5e8a, { emissive: 0x551122 }); gem.position.set(0.1, r * 0.4, 0.05); g.add(gem);
  return g;
}
export const unlit = (o) => { o.traverse?.((m) => { if (m.isMesh) m.castShadow = false; }); return o; };

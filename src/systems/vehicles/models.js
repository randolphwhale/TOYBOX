// W3-01 Vehicles: procedural models for the 90 machines (front +Z, bottom-centre origin, ~1 unit = 1 m). One builder per class,
// each with machine variants (`o.style`) and a palette (o.c body, o.a accent, o.d dark, o.t trim). Builders name the nodes the
// VehicleEntity animates: 'vis' (attitude), wheel* (spin X), steer* (yaw), suspFL/FR/BL/BR (buggy springs), rotor, prop, turret,
// barrel, legL/legR/legFL..., flame, thrust, sail, lamp, rails (rail carts: kept static in the world). root.userData.seat = default seat.
import * as THREE from 'three';
import { railLocalPts } from './classes/rail.js';
import { makePath } from '../../motion/Path.js';

const PI = Math.PI, H = PI / 2;
const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl: (a, b, h, s = 16) => new THREE.CylinderGeometry(a, b, h, s), sph: (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h),
  cone: (r, h, s = 14) => new THREE.ConeGeometry(r, h, s), tor: (R, r, a = 8, b = 24, arc) => new THREE.TorusGeometry(R, r, a, b, arc), cap: (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12),
};
function P(k, parent, g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o) { const m = k.mesh(g, c, o); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; }
function RB(k, parent, w, h, d, r, c, x = 0, y = 0, z = 0, o) { const m = k.roundedBox(w, h, d, r, c, o); m.position.set(x, y - h / 2, z); parent.add(m); return m; }
function grp(parent, name, x = 0, y = 0, z = 0) { const g = new THREE.Group(); if (name) g.name = name; g.position.set(x, y, z); parent?.add(g); return g; }
function glow(k, c) { return k.glow ? k.glow(c) : c; }
// wheel: axis X, centred; spokes (n) for bikes
function wheel(k, parent, r, w, o = {}, name = 'wheel') {
  const g = grp(parent, name, o.x || 0, o.y ?? r, o.z || 0);
  P(k, g, G.cyl(r, r, w, 20), o.tyre ?? 0x24262c, 0, 0, 0, 0, 0, H);
  if (o.tread) for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; P(k, g, G.box(w * 1.08, r * 0.14, r * 0.22), 0x17181c, 0, Math.sin(a) * r, Math.cos(a) * r, -a); }
  P(k, g, G.cyl(r * 0.58, r * 0.58, w + 0.02, 14), o.hub ?? 0xc8d0dc, 0, 0, 0, 0, 0, H);
  P(k, g, G.cyl(r * 0.2, r * 0.2, w + 0.06, 10), o.cap ?? 0x5a606c, 0, 0, 0, 0, 0, H);
  if (o.spokes) for (let i = 0; i < o.spokes; i++) P(k, g, G.box(0.03, r * 1.9, 0.03), 0xd8dde6, 0, 0, 0, (i / o.spokes) * PI);
  return g;
}
function thinWheel(k, parent, r, o = {}, name = 'wheel') { // bike / penny-farthing: torus rim + spokes
  const g = grp(parent, name, o.x || 0, o.y ?? r, o.z || 0);
  P(k, g, G.tor(r, o.t ?? 0.06, 8, 28), o.tyre ?? 0x24262c, 0, 0, 0, 0, H);
  for (let i = 0; i < (o.spokes ?? 8); i++) P(k, g, G.box(0.025, r * 1.92, 0.025), o.spoke ?? 0xd8dde6, 0, 0, 0, (i / (o.spokes ?? 8)) * PI);
  P(k, g, G.cyl(0.07, 0.07, 0.16, 10), o.hub ?? 0x5a606c, 0, 0, 0, 0, 0, H);
  return g;
}
function tube(k, parent, a, b, r, c) { // cylinder between two points
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const m = k.mesh(G.cyl(r, r, L, 8), c); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(m); return m;
}
function seat(k, parent, x, y, z, c = 0x2a2c34, w = 0.6) { RB(k, parent, w, 0.14, 0.55, 0.05, c, x, y, z); RB(k, parent, w, 0.5, 0.14, 0.05, c, x, y + 0.28, z - 0.25); }
function lamp(k, parent, x, y, z, r = 0.09, c = 0xfff3b0) { return P(k, parent, G.sph(r, 10, 8), glow(k, c), x, y, z); }
function root(seatPos) { const r = new THREE.Group(); const vis = grp(r, 'vis'); r.userData.seat = seatPos; return [r, vis]; }

// ================================================================== 1 drift kart
export function kartModel(k, o = {}) {
  const c = o.c ?? 0xe8323c, a = o.a ?? 0xffd23f, d = o.d ?? 0x2a2c34, st = o.style || 'sprocket';
  const [r, v] = root([0, 0.5, -0.2]);
  const wheels = (fr = 0.3, rr = 0.34, wx = 0.8, wz = 0.8, opts = {}) => { for (const sx of [-1, 1]) { const s = grp(v, sx > 0 ? 'steerFL' : 'steerFR', sx * wx, 0, wz); wheel(k, s, fr, 0.28, { ...opts, y: fr }); wheel(k, v, rr, 0.36, { ...opts, x: sx * (wx + 0.02), y: rr, z: -wz }); } };
  if (st === 'box') { // folded cardboard box kart with a kite strapped on
    RB(k, v, 1.3, 0.7, 1.9, 0.04, 0xc89a5a, 0, 0.55, 0); P(k, v, G.box(1.32, 0.04, 0.3), 0xa87a3a, 0, 0.75, 0.6); P(k, v, G.box(0.6, 0.02, 0.5), 0x222222, 0, 0.91, 0.3);
    for (const sx of [-1, 1]) P(k, v, G.box(0.02, 0.3, 0.6), 0xa87a3a, sx * 0.66, 0.95, -0.7, 0.3 * sx, 0, 0);
    const kite = grp(v, 'kite', 0, 1.2, -0.75); P(k, kite, G.box(1.6, 0.03, 0.7), a, 0, 0, 0, 0.2); P(k, kite, G.box(0.05, 0.05, 0.8), d, 0, 0, 0);
    seat(k, v, 0, 0.6, -0.3, 0x8a5a2a); wheels(0.26, 0.28, 0.72, 0.7, { hub: 0xf6f3ea }); return r;
  }
  if (st === 'dodgem') { // round bumper car with a rubber ring and a contact pole
    P(k, v, G.cyl(1.0, 1.05, 0.45, 28), c, 0, 0.45, 0); P(k, v, G.tor(1.05, 0.16, 8, 32), 0x24262c, 0, 0.3, 0, H);
    RB(k, v, 1.0, 0.6, 0.6, 0.15, c, 0, 0.95, -0.35); P(k, v, G.cyl(0.04, 0.04, 2.2, 6), 0xc8d0dc, 0, 1.8, -0.7); P(k, v, G.sph(0.12, 10, 8), glow(k, a), 0, 2.9, -0.7);
    P(k, v, G.tor(0.18, 0.04, 6, 16), d, 0, 0.95, 0.35, -0.6); for (const sx of [-1, 1]) lamp(k, v, sx * 0.55, 0.55, 0.95, 0.08, a);
    seat(k, v, 0, 0.7, -0.15, d); return r;
  }
  if (st === 'tub') { // bathtub on clawed feet with a tap
    const tubM = 0xf6f3ea; P(k, v, G.cap(0.62, 1.1), tubM, 0, 0.75, 0, H); P(k, v, G.box(1.1, 0.3, 1.9), 0x7fd4ff, 0, 0.98, 0, 0, 0, 0, { transparent: true, opacity: 0.7 });
    P(k, v, G.cyl(0.05, 0.05, 0.4, 8), 0xc8d0dc, 0, 1.35, 1.05); P(k, v, G.cyl(0.04, 0.04, 0.3, 8), 0xc8d0dc, 0, 1.5, 0.92, H);
    for (const sx of [-1, 1]) for (const sz of [-0.6, 0.6]) P(k, v, G.sph(0.1, 8, 6), a, sx * 0.45, 0.28, sz);
    P(k, v, G.sph(0.18, 10, 8), 0xffd23f, 0.3, 1.1, -0.5); seat(k, v, 0, 0.85, -0.3, 0x7fd4ff); wheels(0.24, 0.26, 0.7, 0.75); return r;
  }
  if (st === 'van') { // ice cream van: tall body, hatch, cone on the roof
    RB(k, v, 1.7, 1.6, 3.0, 0.2, 0xf6f3ea, 0, 1.25, -0.1); RB(k, v, 1.72, 0.3, 3.02, 0.1, c, 0, 0.7, -0.1); RB(k, v, 1.5, 0.7, 0.8, 0.15, 0xf6f3ea, 0, 0.95, 1.55);
    P(k, v, G.box(1.4, 0.45, 0.04), 0x7fd4ff, 0, 1.6, 1.2); P(k, v, G.box(0.04, 0.6, 1.2), 0x30343c, 0.87, 1.45, -0.3); P(k, v, G.box(0.05, 0.08, 1.3), a, 0.88, 1.15, -0.3);
    P(k, v, G.cone(0.3, 0.8, 12), 0xe0a050, 0, 2.45, 0, PI); P(k, v, G.sph(0.32, 12, 10), 0xff9ad8, 0, 2.95, 0); P(k, v, G.sph(0.12, 8, 6), c, 0, 3.25, 0);
    for (const sx of [-1, 1]) lamp(k, v, sx * 0.6, 0.85, 1.96, 0.1); wheels(0.36, 0.36, 0.85, 1.0); return r;
  }
  // sprocket / pennant racer
  RB(k, v, 1.3, 0.34, 2.2, 0.12, c, 0, 0.36, 0); RB(k, v, 1.05, 0.28, 0.6, 0.1, a, 0, 0.4, 1.15); P(k, v, G.box(1.5, 0.14, 0.18), d, 0, 0.3, 1.5);
  seat(k, v, 0, 0.56, -0.45, 0x2f7bff); tube(k, v, [0, 0.5, 0.55], [0, 0.95, 0.25], 0.04, d); P(k, v, G.tor(0.2, 0.045, 6, 16), d, 0, 1.0, 0.22, -0.9);
  const spo = st === 'pennant' ? 1.7 : 1.4; P(k, v, G.box(spo, 0.07, 0.38), a, 0, st === 'pennant' ? 1.15 : 1.0, -1.05); for (const sx of [-1, 1]) { P(k, v, G.box(0.07, 0.45, 0.12), d, sx * 0.5, 0.78, -1.0); P(k, v, G.cyl(0.08, 0.1, 0.35, 8), 0xc8d0dc, sx * 0.3, 0.42, -1.2, H - 0.3); lamp(k, v, sx * 0.4, 0.44, 1.46); }
  P(k, v, G.box(0.28, 0.02, 1.3), 0xffffff, 0, 0.54, 0.55);
  if (st === 'pennant') { P(k, v, G.box(0.5, 0.36, 0.02), 0xffffff, 0, 0.62, 1.47); P(k, v, G.box(0.03, 0.6, 0.03), d, 0.55, 1.3, -1.1); P(k, v, G.box(0.02, 0.25, 0.4), a, 0.55, 1.5, -1.3); }
  wheels(0.3, 0.34, 0.78, 0.8); return r;
}

// ================================================================== 2 bike
export function bikeModel(k, o = {}) {
  const c = o.c ?? 0xff7ab8, a = o.a ?? 0x2a2c34, st = o.style || 'bmx';
  const [r, v] = root([0, 0.9, -0.15]);
  if (st === 'mono') { // giant single wheel with the seat inside
    const w = grp(v, 'wheel', 0, 1.05, 0); P(k, w, G.tor(1.0, 0.1, 10, 36), 0x24262c, 0, 0, 0, 0, H); P(k, w, G.tor(0.88, 0.04, 6, 36), c, 0, 0, 0, 0, H);
    for (let i = 0; i < 12; i++) P(k, w, G.box(0.08, 0.1, 0.05), 0x17181c, 0, Math.sin(i / 12 * PI * 2) * 1.08, Math.cos(i / 12 * PI * 2) * 1.08, -i / 12 * PI * 2);
    RB(k, v, 0.6, 0.35, 0.7, 0.1, c, 0, 0.75, 0); P(k, v, G.sph(0.22, 12, 10), glow(k, 0x4dfcff), 0, 0.45, 0.2); seat(k, v, 0, 0.95, 0, a, 0.45); r.userData.seat = [0, 0.95, 0]; return r;
  }
  if (st === 'tall') { // penny-farthing
    thinWheel(k, v, 0.85, { z: 0.35, spokes: 12, t: 0.05 }); thinWheel(k, v, 0.3, { z: -0.75, spokes: 6, t: 0.04 });
    tube(k, v, [0, 1.75, 0.3], [0, 0.6, -0.75], 0.04, c); tube(k, v, [0, 1.75, 0.3], [0, 0.85, 0.35], 0.035, a); P(k, v, G.box(0.7, 0.04, 0.04), a, 0, 1.95, 0.4);
    RB(k, v, 0.25, 0.08, 0.35, 0.04, 0x6a3a1a, 0, 1.88, 0.05); r.userData.seat = [0, 1.55, 0.05]; return r;
  }
  const fr = st === 'chopper' ? 0.36 : st === 'dirt' ? 0.4 : st === 'scooter' ? 0.2 : 0.32, rr = st === 'chopper' ? 0.42 : st === 'scooter' ? 0.2 : fr;
  const front = grp(v, 'steerF', 0, 0, st === 'chopper' ? 0.95 : 0.55);
  if (st === 'scooter') {
    wheel(k, front, fr, 0.12, { y: fr }); wheel(k, v, rr, 0.12, { y: rr, z: -0.55 });
    RB(k, v, 0.3, 0.08, 1.1, 0.03, c, 0, 0.26, 0); tube(k, front, [0, 0.25, 0], [0, 1.15, -0.05], 0.035, 0xc8d0dc); P(k, front, G.box(0.6, 0.05, 0.05), a, 0, 1.15, -0.05);
    for (const sx of [-1, 1]) P(k, front, G.sph(0.05, 8, 6), c, sx * 0.3, 1.15, -0.05); P(k, v, G.box(0.32, 0.12, 0.3), a, 0, 0.36, -0.55); r.userData.seat = [0, 0.32, -0.1]; return r;
  }
  thinWheel(k, front, fr, { spokes: st === 'dirt' ? 0 : 8, t: st === 'dirt' ? 0.1 : 0.06, y: fr }); thinWheel(k, v, rr, { z: -0.55, spokes: st === 'dirt' ? 0 : 8, t: st === 'dirt' || st === 'chopper' ? 0.11 : 0.06 });
  if (st === 'dirt') { for (const z of [0.55, -0.55]) for (let i = 0; i < 10; i++) { const an = i / 10 * PI * 2, R = z > 0 ? fr : rr; P(k, z > 0 ? front : v, G.box(0.14, 0.08, 0.08), 0x17181c, 0, (z > 0 ? 0 : 0) + R + Math.sin(an) * (R + 0.08), (z > 0 ? 0 : z) + Math.cos(an) * (R + 0.08), -an); } }
  const fy = fr + (st === 'chopper' ? 0.1 : 0.3);
  tube(k, front, [0, fr, 0], [0, fy + 0.55, st === 'chopper' ? -0.5 : -0.1], 0.04, 0xc8d0dc); P(k, front, G.box(st === 'chopper' ? 0.95 : 0.6, 0.05, 0.05), a, 0, fy + 0.6, st === 'chopper' ? -0.52 : -0.12);
  const fz = st === 'chopper' ? 0.45 : 0.45;
  tube(k, v, [0, fy + 0.45, fz], [0, rr + 0.05, -0.55], 0.05, c); tube(k, v, [0, fy + 0.45, fz], [0, 0.5, -0.05], 0.05, c); tube(k, v, [0, 0.5, -0.05], [0, rr + 0.05, -0.55], 0.045, c); tube(k, v, [0, 0.5, -0.05], [0, fy + 0.5, -0.25], 0.045, c);
  RB(k, v, 0.28, 0.08, 0.45, 0.04, a, 0, fy + 0.55, -0.3);
  if (st === 'dirt') { RB(k, v, 0.4, 0.3, 0.6, 0.08, c, 0, 0.75, 0.15); RB(k, front, 0.3, 0.06, 0.6, 0.03, c, 0, fr + 0.45, 0.1); P(k, front, G.box(0.36, 0.3, 0.02), 0xffffff, 0, fr + 0.7, 0.05); P(k, v, G.cyl(0.07, 0.08, 0.5, 8), 0xc8d0dc, 0.18, 0.6, -0.4, H - 0.4); }
  if (st === 'chopper') { RB(k, v, 0.45, 0.35, 0.6, 0.12, c, 0, 0.75, 0.1); P(k, v, G.cyl(0.18, 0.18, 0.4, 12), 0xc8d0dc, 0, 0.55, -0.05, 0, 0, H); for (const sx of [-1, 1]) P(k, v, G.cyl(0.06, 0.07, 0.9, 8), 0xc8d0dc, sx * 0.2, 0.45, -0.5, H); lamp(k, front, 0, fy + 0.45, 0.05, 0.12);
    const sc = grp(v, 'sidecar', -0.9, 0, -0.1); RB(k, sc, 0.6, 0.45, 1.1, 0.2, c, 0, 0.55, 0); wheel(k, sc, 0.26, 0.12, { x: -0.35, y: 0.26 }); tube(k, v, [-0.05, 0.4, 0], [-0.7, 0.4, 0], 0.03, 0xc8d0dc); r.userData.seat = [0, 1.0, -0.3]; }
  if (st === 'bmx') { P(k, v, G.box(0.03, 0.03, 0.2), 0xc8d0dc, 0.12, 0.3, -0.05); P(k, v, G.box(0.03, 0.03, 0.2), 0xc8d0dc, -0.12, 0.3, -0.05); for (const sx of [-1, 1]) P(k, v, G.cyl(0.04, 0.04, 0.18, 8), 0xc8d0dc, sx * 0.12, rr, -0.55, 0, 0, H); }
  return r;
}

// ================================================================== 3 buggy / truck
export function buggyModel(k, o = {}) {
  const c = o.c ?? 0xffb020, a = o.a ?? 0x2a2c34, t = o.t ?? 0xc8d0dc, st = o.style || 'dune';
  const big = st === 'monster', six = st === 'rover', wr = big ? 0.78 : st === 'rally' ? 0.34 : st === 'buffer' ? 0.3 : st === 'steam' ? 0.5 : 0.45;
  const W = big ? 1.25 : st === 'rally' ? 0.8 : 0.95, L = big ? 1.1 : six ? 1.1 : st === 'rally' ? 1.0 : 0.95, ride = big ? 1.25 : wr + 0.1;
  const [r, v] = root([0, ride + 0.25, -0.1]);
  const corners = [['FL', W, L], ['FR', -W, L], ['BL', W, -L], ['BR', -W, -L]];
  for (const [n, x, z] of corners) { const s = grp(v, 'susp' + n, 0, 0, 0); s.userData.y0 = 0; const host = n[0] === 'F' ? grp(s, 'steer' + n, x, 0, z) : grp(s, null, x, 0, z); wheel(k, host, wr, big ? 0.6 : 0.32, { y: wr, tread: big || st === 'dune' || six, hub: big ? 0xffd23f : t }); }
  if (six) for (const sx of [-1, 1]) wheel(k, v, wr, 0.32, { x: sx * W, y: wr, tread: true });
  if (st === 'monster') {
    RB(k, v, 1.7, 0.25, 2.6, 0.06, a, 0, 1.1, 0); RB(k, v, 1.9, 0.6, 1.4, 0.2, c, 0, 1.6, 0.55); RB(k, v, 1.6, 0.65, 1.1, 0.2, c, 0, 2.05, -0.25);
    P(k, v, G.box(1.5, 0.45, 0.04), 0x7fd4ff, 0, 2.1, 0.32); P(k, v, G.box(1.9, 0.35, 0.9), c, 0, 1.55, -0.85); for (const sx of [-1, 1]) { lamp(k, v, sx * 0.6, 1.65, 1.26, 0.12); P(k, v, G.cyl(0.05, 0.05, 0.6, 8), t, sx * 0.6, 0.95, 0, 0.3); } for (let i = 0; i < 4; i++) lamp(k, v, -0.45 + i * 0.3, 2.42, 0.1, 0.07, 0xffd23f);
  } else if (st === 'rally') {
    RB(k, v, 1.55, 0.55, 2.5, 0.2, c, 0, 0.72, 0); RB(k, v, 1.35, 0.5, 1.4, 0.25, c, 0, 1.2, -0.2); P(k, v, G.box(1.25, 0.38, 0.04), 0x7fd4ff, 0, 1.2, 0.48, -0.35); P(k, v, G.box(1.4, 0.06, 0.3), a, 0, 1.5, -1.05);
    for (const sx of [-1, 1]) { lamp(k, v, sx * 0.55, 0.75, 1.26); lamp(k, v, sx * 0.25, 1.55, 0.2, 0.1); } P(k, v, G.box(0.04, 0.5, 2.0), 0xffffff, 0.78, 0.8, 0); P(k, v, G.cyl(0.25, 0.25, 0.03, 16), 0xffffff, 0.79, 0.85, 0, 0, 0, H);
  } else if (st === 'rover') {
    RB(k, v, 1.5, 0.3, 2.4, 0.08, 0xe8ecf4, 0, 0.95, 0); P(k, v, G.box(1.8, 0.04, 1.3), 0x2a4ab0, 0, 1.15, -0.45); for (let i = 0; i < 6; i++) P(k, v, G.box(0.02, 0.05, 1.3), 0xc8d0dc, -0.75 + i * 0.3, 1.17, -0.45);
    RB(k, v, 1.0, 0.6, 0.8, 0.2, c, 0, 1.4, 0.65); P(k, v, G.sph(0.25, 12, 10), 0x7fd4ff, 0, 1.6, 1.0); P(k, v, G.cyl(0.02, 0.02, 0.9, 6), t, 0.5, 1.6, -0.9); P(k, v, G.cone(0.2, 0.15, 12), t, 0.5, 2.1, -0.9, PI);
    for (const sx of [-1, 1]) tube(k, v, [sx * W, wr + 0.3, L], [sx * W, wr + 0.3, -L], 0.05, a);
  } else if (st === 'steam') {
    RB(k, v, 1.6, 0.25, 2.6, 0.05, 0x8a5a2a, 0, 0.75, 0); P(k, v, G.cyl(0.45, 0.45, 1.3, 16), 0x30343c, 0, 1.3, 0.45, H); P(k, v, G.tor(0.46, 0.04, 6, 18), 0xd8a040, 0, 1.3, 0.2, 0, 0); P(k, v, G.tor(0.46, 0.04, 6, 18), 0xd8a040, 0, 1.3, 0.75, 0);
    P(k, v, G.cyl(0.14, 0.2, 0.9, 12), 0x30343c, 0, 2.1, 0.95); P(k, v, G.cyl(0.24, 0.16, 0.12, 12), 0xd8a040, 0, 2.55, 0.95); RB(k, v, 1.4, 0.6, 1.0, 0.06, 0x6a3a1a, 0, 1.15, -0.75); lamp(k, v, 0, 1.4, 1.12, 0.12, 0xffb020);
  } else if (st === 'buffer') {
    RB(k, v, 1.6, 0.9, 2.2, 0.18, 0xe8ecf4, 0, 0.75, 0); RB(k, v, 1.4, 0.6, 0.8, 0.12, c, 0, 1.45, -0.6); P(k, v, G.cyl(0.35, 0.35, 1.7, 14), 0x4dc3ff, 0, 0.35, -1.15, 0, 0, H); P(k, v, G.box(1.7, 0.1, 0.06), a, 0, 1.2, 1.12);
    P(k, v, G.tor(0.2, 0.04, 6, 16), a, 0, 1.6, 0.4, -0.9); lamp(k, v, 0, 1.9, -0.6, 0.1, 0xffb020);
  } else { // dune hopper: tube roll cage
    RB(k, v, 1.4, 0.25, 2.3, 0.06, c, 0, 0.75, 0); RB(k, v, 1.0, 0.3, 0.6, 0.1, c, 0, 0.85, 1.05); const cg = (a1, b1) => tube(k, v, a1, b1, 0.05, a);
    for (const sx of [-1, 1]) { cg([sx * 0.6, 0.85, 0.6], [sx * 0.55, 1.75, 0]); cg([sx * 0.55, 1.75, 0], [sx * 0.55, 1.7, -0.8]); cg([sx * 0.55, 1.7, -0.8], [sx * 0.6, 0.85, -1.05]); lamp(k, v, sx * 0.3, 1.8, 0.05, 0.1); }
    cg([0.55, 1.75, 0], [-0.55, 1.75, 0]); cg([0.55, 1.7, -0.8], [-0.55, 1.7, -0.8]); P(k, v, G.cyl(0.3, 0.3, 0.2, 16), a, 0, 1.0, -1.25, H); P(k, v, G.box(0.03, 1.4, 0.03), t, -0.5, 2.3, -0.9); P(k, v, G.box(0.02, 0.25, 0.4), 0xff6a3a, -0.5, 2.9, -1.1);
  }
  if (st !== 'monster') seat(k, v, st === 'steam' ? 0 : 0.0, ride + 0.05, st === 'rally' ? -0.1 : -0.2, a);
  r.userData.seat = st === 'monster' ? [0, 1.6, -0.25] : st === 'rally' ? [0, 0.6, -0.1] : st === 'steam' ? [0, ride + 0.25, -0.5] : r.userData.seat;
  return r;
}

// ================================================================== 4 hover
export function hoverModel(k, o = {}) {
  const c = o.c ?? 0x2ad0c0, a = o.a ?? 0xff7ab8, st = o.style || 'board';
  const [r, v] = root([0, 0.32, 0]);
  const pad = (x, z, rr = 0.24) => { const p = P(k, v, G.cyl(rr, rr * 0.75, 0.1, 16), glow(k, 0x6ff6ff), x, 0.05, z); p.name = 'thrust'; return p; };
  if (st === 'bike') {
    RB(k, v, 0.8, 0.45, 2.4, 0.2, c, 0, 0.6, 0); RB(k, v, 0.6, 0.25, 0.8, 0.1, a, 0, 0.92, 0.65); P(k, v, G.sph(0.3, 12, 10), 0x7fd4ff, 0, 0.95, 1.0, 0, 0, 0); seat(k, v, 0, 0.85, -0.3, 0x2a2c34, 0.5);
    for (const sx of [-1, 1]) { RB(k, v, 0.3, 0.25, 1.6, 0.1, c, sx * 0.55, 0.35, 0); P(k, v, G.box(0.05, 0.4, 0.5), a, sx * 0.4, 0.95, -1.05, 0, 0, sx * 0.3); } pad(0, 0.8, 0.3); pad(0, -0.8, 0.3);
    r.userData.seat = [0, 0.85, -0.3]; return r;
  }
  if (st === 'skimmer') { // snowmobile on skis
    RB(k, v, 1.0, 0.55, 2.0, 0.2, c, 0, 0.7, 0); RB(k, v, 0.8, 0.35, 0.7, 0.15, a, 0, 0.98, 0.55); P(k, v, G.box(0.8, 0.4, 0.04), 0x7fd4ff, 0, 1.25, 0.82, -0.5); seat(k, v, 0, 0.98, -0.35, 0x2a2c34, 0.55);
    for (const sx of [-1, 1]) { P(k, v, G.box(0.14, 0.05, 1.9), 0xc8d0dc, sx * 0.55, 0.06, 0.2); P(k, v, G.box(0.14, 0.05, 0.4), 0xc8d0dc, sx * 0.55, 0.15, 1.2, -0.5); tube(k, v, [sx * 0.55, 0.08, 0.6], [sx * 0.4, 0.45, 0.5], 0.03, 0x2a2c34); lamp(k, v, sx * 0.25, 0.75, 1.0); }
    pad(0, -0.6, 0.32); r.userData.seat = [0, 0.98, -0.35]; return r;
  }
  if (st === 'skiff') { // sand skiff: hull + mast + sail
    RB(k, v, 1.2, 0.35, 2.6, 0.15, 0xc8a070, 0, 0.45, 0); P(k, v, G.cone(0.6, 0.8, 4), 0xc8a070, 0, 0.45, 1.6, H, PI / 4); P(k, v, G.cyl(0.05, 0.05, 3.2, 8), 0x6a3a1a, 0, 2.1, 0.3);
    const sail = grp(v, 'sail', 0, 0.8, 0.3); const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 2.8); sh.lineTo(-1.5, 0.1); sh.closePath(); P(k, sail, new THREE.ShapeGeometry(sh), a, 0, 0, 0, 0, H, 0, { side: THREE.DoubleSide });
    for (const sx of [-1, 1]) P(k, v, G.box(0.1, 0.08, 2.4), 0x6a3a1a, sx * 0.62, 0.12, 0); pad(0, 0, 0.35); r.userData.seat = [0, 0.55, -0.7]; return r;
  }
  if (st === 'maglev') {
    RB(k, v, 0.7, 0.12, 1.6, 0.05, 0x30343c, 0, 0.25, 0); P(k, v, G.box(0.5, 0.03, 1.5), glow(k, 0x4dfcff), 0, 0.33, 0); for (const z of [-0.55, 0.55]) { P(k, v, G.box(0.9, 0.12, 0.25), c, 0, 0.12, z); } pad(0, 0, 0.2); return r;
  }
  if (st === 'saucer') {
    P(k, v, G.cyl(1.3, 1.5, 0.35, 28), c, 0, 0.35, 0); P(k, v, G.tor(1.45, 0.08, 6, 32), a, 0, 0.4, 0, H); P(k, v, G.sph(0.65, 18, 12), 0x7fd4ff, 0, 0.55, 0, 0, 0, 0, { transparent: true, opacity: 0.55 });
    for (let i = 0; i < 8; i++) lamp(k, v, Math.sin(i / 8 * PI * 2) * 1.35, 0.4, Math.cos(i / 8 * PI * 2) * 1.35, 0.07, i % 2 ? 0xffd23f : 0xff7ab8);
    const g = P(k, v, G.cyl(0.8, 0.6, 0.1, 20), glow(k, 0x9dff7a), 0, 0.12, 0); g.name = 'thrust'; r.userData.seat = [0, 0.45, 0]; return r;
  }
  // board
  RB(k, v, 0.8, 0.14, 1.7, 0.06, c, 0, 0.2, 0); for (const sz of [-1, 1]) { const tip = P(k, v, G.cyl(0.4, 0.4, 0.14, 20), c, 0, 0.2, sz * 0.85); tip.scale.z = 0.7; }
  P(k, v, G.box(0.18, 0.02, 2.0), a, 0, 0.28, 0); for (const sx of [-1, 1]) P(k, v, G.box(0.04, 0.25, 0.3), a, sx * 0.32, 0.38, -0.95, 0, 0, sx * 0.4); pad(0, -0.6); pad(0, 0.6); return r;
}

// ================================================================== 5 boat
export function boatModel(k, o = {}) {
  const c = o.c ?? 0xf6f3ea, a = o.a ?? 0x2f7bff, t = o.t ?? 0xff7a2a, st = o.style || 'motor';
  const [r, v] = root([0, 0.55, -0.4]);
  const hull = (w, h, l, col = c) => { RB(k, v, w, h, l, Math.min(w, h) * 0.3, col, 0, 0, -0.15); const bow = P(k, v, G.cyl(w / 2, w / 2 * 0.3, h, 16), col, 0, 0, l / 2 - 0.15); bow.scale.z = 1.4; RB(k, v, w * 1.02, h * 0.3, l * 1.01, 0.05, a, 0, -h * 0.32, -0.15); };
  if (st === 'jetski') {
    RB(k, v, 0.9, 0.45, 2.1, 0.2, c, 0, 0.1, 0); P(k, v, G.sph(0.45, 14, 10), c, 0, 0.0, 0.95, 0, 0, 0).scale.set(1, 0.5, 1.4); RB(k, v, 0.92, 0.1, 2.0, 0.04, a, 0, 0.32, -0.05); seat(k, v, 0, 0.45, -0.35, 0x2a2c34, 0.42);
    tube(k, v, [0, 0.3, 0.55], [0, 0.85, 0.35], 0.04, 0x2a2c34); P(k, v, G.box(0.6, 0.05, 0.05), 0x2a2c34, 0, 0.88, 0.35); P(k, v, G.box(0.5, 0.25, 0.04), 0x7fd4ff, 0, 0.55, 0.7, -0.5);
    r.userData.seat = [0, 0.5, -0.3]; return r;
  }
  if (st === 'row') {
    hull(1.3, 0.45, 2.6, 0x8a5a2a); P(k, v, G.box(1.1, 0.06, 0.3), 0x6a3a1a, 0, 0.18, -0.3); P(k, v, G.box(1.1, 0.06, 0.3), 0x6a3a1a, 0, 0.18, 0.7);
    for (const sx of [-1, 1]) { const oar = grp(v, sx > 0 ? 'oarL' : 'oarR', sx * 0.65, 0.25, -0.2); P(k, oar, G.cyl(0.03, 0.03, 2.0, 6), 0xc89a5a, sx * 0.8, 0, 0, 0, 0, H - sx * 0.2); P(k, oar, G.box(0.04, 0.4, 0.15), 0xc89a5a, sx * 1.75, -0.2, 0, 0, 0, sx * 0.3); }
    r.userData.seat = [0, 0.3, -0.3]; return r;
  }
  if (st === 'sloop') {
    hull(1.8, 0.8, 4.2, 0x8a5a2a); P(k, v, G.box(1.7, 0.06, 3.6), 0xc89a5a, 0, 0.4, -0.2); P(k, v, G.cyl(0.07, 0.08, 5, 8), 0x6a3a1a, 0, 2.9, 0.4);
    const sail = grp(v, 'sail', 0, 1.0, 0.4); const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 4.0); sh.lineTo(-2.2, 0.2); sh.closePath(); P(k, sail, new THREE.ShapeGeometry(sh), 0xf6f3ea, 0, 0, 0, 0, H, 0, { side: THREE.DoubleSide });
    for (const sx of [-1, 1]) for (const z of [-0.6, 0.3]) P(k, v, G.cyl(0.1, 0.12, 0.5, 10), 0x30343c, sx * 0.9, 0.55, z, 0, 0, sx * H); P(k, v, G.box(0.04, 0.5, 0.7), t, 0, 5.2, 0.4);
    r.userData.seat = [0, 0.75, -1.4]; return r;
  }
  if (st === 'airboat') {
    hull(1.8, 0.35, 3.0, 0x6a8a4a); seat(k, v, 0, 0.6, -0.2, 0x2a2c34); P(k, v, G.tor(0.85, 0.06, 6, 24), 0xc8d0dc, 0, 1.4, -1.25, 0); const fan = grp(v, 'prop', 0, 1.4, -1.25);
    for (let i = 0; i < 3; i++) P(k, fan, G.box(0.14, 1.5, 0.03), 0x2a2c34, 0, 0, 0, 0, 0, i / 3 * PI); for (const sx of [-1, 1]) tube(k, v, [sx * 0.6, 0.3, -0.9], [sx * 0.6, 1.4, -1.2], 0.04, 0xc8d0dc); P(k, v, G.box(0.04, 0.9, 0.5), t, 0, 1.4, -2.0);
    r.userData.seat = [0, 0.65, -0.2]; return r;
  }
  if (st === 'steamer') {
    hull(3.0, 1.0, 6.0, 0xf6f3ea); P(k, v, G.box(2.8, 0.08, 5.4), 0xc89a5a, 0, 0.5, -0.2); RB(k, v, 2.0, 1.4, 2.2, 0.1, 0xf6f3ea, 0, 1.25, -0.6); P(k, v, G.box(2.2, 0.12, 2.4), t, 0, 1.95, -0.6);
    for (const sx of [-1, 1]) P(k, v, G.cyl(0.25, 0.3, 2.2, 12), 0x30343c, sx * 0.5, 3.0, -0.2); for (const sx of [-1, 1]) { const w = grp(v, 'wheel' + (sx > 0 ? 'L' : 'R'), sx * 1.7, 0.4, -0.6); P(k, w, G.tor(1.0, 0.08, 6, 24), 0xc8302a, 0, 0, 0, 0, H); for (let i = 0; i < 8; i++) P(k, w, G.box(0.4, 0.1, 1.9), 0xc8302a, 0, 0, 0, i / 8 * PI); }
    r.userData.seat = [0, 1.95, 0.8]; return r;
  }
  // motorboat
  hull(1.6, 0.6, 3.0); P(k, v, G.box(1.4, 0.04, 2.0), 0xc89a5a, 0, 0.3, -0.3); for (const sx of [-1, 1]) P(k, v, G.box(0.12, 0.14, 2.6), t, sx * 0.76, 0.32, -0.3);
  P(k, v, G.box(1.2, 0.45, 0.04), 0x7fd4ff, 0, 0.55, 0.5, -0.5); seat(k, v, 0, 0.32, -0.6, 0xf6f3ea, 1.0);
  const mot = grp(v, null, 0, 0.3, -1.75); RB(k, mot, 0.45, 0.5, 0.45, 0.08, t, 0, 0.25, 0); P(k, mot, G.box(0.1, 0.7, 0.1), 0x30343c, 0, -0.35, 0); const pr = grp(mot, 'prop', 0, -0.65, -0.08); for (let i = 0; i < 3; i++) P(k, pr, G.box(0.06, 0.32, 0.03), 0xc8d0dc, 0, -0.16, 0, 0, 0, i / 3 * PI * 2);
  return r;
}

// ================================================================== 6 submarine
export function subModel(k, o = {}) {
  const c = o.c ?? 0xffd23f, a = o.a ?? 0x2a2c34, st = o.style || 'bulb';
  const [r, v] = root([0, 0.7, 0]);
  const lampCone = (z, y, rr = 0.5) => { const l = P(k, v, G.cone(rr, 2.6, 14), glow(k, 0xfff3b0), 0, y, z + 1.3, -H, 0, 0, { transparent: true, opacity: 0.18 }); l.name = 'lamp'; l.material = k.glow ? k.glow(0xfff3b0, { opacity: 0.16 }) : l.material; l.castShadow = false; return l; };
  if (st === 'fin') { // tow scooter: torpedo body with handles, hero hangs on
    P(k, v, G.cap(0.28, 0.9), c, 0, 0.45, 0, H); P(k, v, G.tor(0.32, 0.04, 6, 18), a, 0, 0.45, -0.6, 0); const pr = grp(v, 'prop', 0, 0.45, -0.75); for (let i = 0; i < 3; i++) P(k, pr, G.box(0.05, 0.5, 0.02), a, 0, 0, 0, 0, 0, i / 3 * PI);
    for (const sx of [-1, 1]) P(k, v, G.box(0.25, 0.05, 0.05), a, sx * 0.35, 0.6, 0.2); lamp(k, v, 0, 0.45, 0.72, 0.1); r.userData.seat = [0, 0.1, -0.7]; return r;
  }
  if (st === 'squid') {
    P(k, v, G.cone(0.55, 1.6, 16), c, 0, 0.6, 0.3, H); P(k, v, G.sph(0.55, 16, 12), c, 0, 0.6, -0.45); for (let i = 0; i < 6; i++) { const an = i / 6 * PI * 2; tube(k, v, [Math.cos(an) * 0.35, 0.6 + Math.sin(an) * 0.35, -0.7], [Math.cos(an) * 0.5, 0.6 + Math.sin(an) * 0.5, -1.5], 0.06, a); }
    const ey = k.eyes ? k.eyes(0.12, 0.26) : null; if (ey) { ey.position.set(0, 0.85, -0.05); ey.rotation.y = 0; v.add(ey); } P(k, v, G.sph(0.3, 12, 10), 0x7fd4ff, 0, 1.0, -0.3, 0, 0, 0, { transparent: true, opacity: 0.6 }); return r;
  }
  if (st === 'whale') {
    P(k, v, G.sph(1.3, 22, 16), c, 0, 1.2, 0).scale.set(1, 0.8, 2.0); P(k, v, G.sph(1.1, 18, 12), 0xf6f3ea, 0, 0.9, 0.2).scale.set(0.9, 0.5, 1.8);
    for (const sx of [-1, 1]) P(k, v, G.box(1.2, 0.1, 0.5), c, sx * 1.3, 0.9, 0.4, 0, sx * 0.3, sx * 0.3); P(k, v, G.box(1.8, 0.12, 0.6), c, 0, 1.3, -2.6); for (let i = 0; i < 4; i++) P(k, v, G.sph(0.18, 10, 8), 0x7fd4ff, 1.15, 1.3, 1.2 - i * 0.6);
    lampCone(2.6, 1.0, 0.8); r.userData.seat = [0, 2.2, 0.3]; return r;
  }
  // bulb / minnow / claw
  const R = st === 'minnow' ? 0.55 : 0.85;
  P(k, v, G.sph(R, 20, 14), c, 0, R + 0.1, 0).scale.set(1, 1, st === 'minnow' ? 1.8 : 1.3); P(k, v, G.sph(R * 0.62, 18, 12), 0x7fd4ff, 0, R + 0.25, R * 0.55, 0, 0, 0, { transparent: true, opacity: 0.55 });
  P(k, v, G.tor(R * 0.62, 0.05, 6, 20), 0xc8d0dc, 0, R + 0.25, R * 0.75, 0); P(k, v, G.box(0.08, R * 0.9, R * 0.8), a, 0, R * 1.6, -R * 0.6);
  for (const sx of [-1, 1]) P(k, v, G.box(R * 0.8, 0.06, R * 0.5), a, sx * R, R * 0.6, -R * 0.7);
  const pr = grp(v, 'prop', 0, R + 0.1, -R * (st === 'minnow' ? 1.8 : 1.35)); for (let i = 0; i < 3; i++) P(k, pr, G.box(0.08, R * 0.7, 0.03), 0xc8d0dc, 0, 0, 0, 0, 0, i / 3 * PI);
  if (st === 'claw') { const arm = grp(v, null, 0, 0.4, R); tube(k, arm, [0, 0, 0], [0, -0.1, 0.7], 0.06, 0xc8d0dc); for (const sx of [-1, 1]) P(k, arm, G.box(0.06, 0.06, 0.4), a, sx * 0.12, -0.1, 0.9, 0, sx * 0.4); }
  for (const sx of [-1, 1]) P(k, v, G.cyl(0.08, 0.1, 0.3, 10), a, sx * R * 0.7, 0.12, 0, 0, 0, 0);
  lampCone(R * 1.2, R + 0.15, st === 'bulb' ? 0.7 : 0.45);
  r.userData.seat = [0, R * 0.7, 0]; return r;
}

// ================================================================== 7 plane
export function planeModel(k, o = {}) {
  const c = o.c ?? 0xe8ecf4, a = o.a ?? 0xff7a2a, d = o.d ?? 0x39404e, st = o.style || 'biplane';
  const [r, v] = root([0, 0.9, -0.3]);
  const prop = (z, y = 0.75) => { const p = grp(v, 'prop', 0, y, z); P(k, p, G.box(1.5, 0.14, 0.05), d, 0, 0, 0); P(k, p, G.cone(0.16, 0.3, 10), a, 0, 0, 0.12, H); return p; };
  const gear = (y0, z0) => { for (const sx of [-1, 1]) { tube(k, v, [sx * 0.2, y0, z0], [sx * 0.55, 0.22, z0], 0.03, d); wheel(k, v, 0.22, 0.12, { x: sx * 0.55, y: 0.22, z: z0 }); } };
  if (st === 'fighter' || st === 'heavy') {
    const L = st === 'heavy' ? 3.4 : 2.8; P(k, v, G.cone(0.42, L, 10), c, 0, 0.75, -0.2, H); P(k, v, G.cyl(0.42, 0.36, 1.1, 10), c, 0, 0.75, -1.9, H);
    for (const sx of [-1, 1]) { const w = P(k, v, G.box(st === 'heavy' ? 2.0 : 1.6, 0.1, 1.1), a, sx * 1.05, 0.65, -0.9, 0, sx * 0.35, 0); P(k, v, G.box(0.1, 0.55, 0.6), c, sx * 0.4, 1.1, -2.2, 0, 0, sx * 0.3); P(k, v, G.cyl(0.05, 0.05, 0.9, 6), d, sx * 0.75, 0.62, 0.2, H);
      if (st === 'heavy') P(k, v, G.cyl(0.1, 0.1, 1.0, 8), 0xc8d0dc, sx * 1.4, 0.5, -0.8, H); }
    P(k, v, G.sph(0.32, 14, 10), 0x7fd4ff, 0, 1.08, 0.2).scale.set(0.9, 0.7, 1.7); const th = P(k, v, G.cyl(0.3, 0.22, 0.2, 12), glow(k, 0x6ff6ff), 0, 0.75, -2.5, H); th.name = 'thrust'; gear(0.5, 0.4);
    r.userData.seat = [0, 0.95, 0.15]; return r;
  }
  // propeller planes: biplane / seaplane / stunt / cargo
  const L = st === 'cargo' ? 4.4 : 2.6, R = st === 'cargo' ? 0.75 : 0.42;
  P(k, v, G.cap(R, L - R * 2), c, 0, 0.75 + (st === 'cargo' ? 0.3 : 0), -0.5, H);
  const wy = st === 'cargo' ? 1.75 : 1.2, span = st === 'stunt' ? 3.6 : st === 'cargo' ? 7.0 : 4.6;
  P(k, v, G.box(span, 0.1, st === 'cargo' ? 1.2 : 0.85), a, 0, wy, 0.1);
  if (st === 'biplane' || st === 'stunt') { P(k, v, G.box(span * 0.92, 0.1, 0.8), a, 0, 0.45, 0.15); for (const sx of [-1, 1]) for (const z of [-0.15, 0.4]) P(k, v, G.cyl(0.03, 0.03, 0.75, 6), d, sx * span * 0.32, 0.82, z); }
  const tail = st === 'cargo' ? -2.8 : -1.9; P(k, v, G.box(st === 'cargo' ? 2.6 : 1.5, 0.08, 0.55), a, 0, 0.9 + (st === 'cargo' ? 0.4 : 0), tail); P(k, v, G.box(0.08, st === 'cargo' ? 1.0 : 0.6, 0.6), a, 0, 1.2 + (st === 'cargo' ? 0.4 : 0), tail);
  if (st === 'cargo') { for (const sx of [-1, 1]) { P(k, v, G.cyl(0.28, 0.32, 0.9, 12), c, sx * 1.7, 1.55, 0.4, H); const pp = grp(v, sx > 0 ? 'prop' : 'prop2', sx * 1.7, 1.55, 0.9); P(k, pp, G.box(1.3, 0.12, 0.05), d, 0, 0, 0); } P(k, v, G.box(1.0, 0.04, 1.6), d, 0, 0.32, -0.5); gear(0.5, 0.8); r.userData.seat = [0, 1.3, 1.2]; return r; }
  prop(L / 2 - 0.4 + 0.05, 0.75); P(k, v, G.sph(0.3, 12, 8), 0x7fd4ff, 0, 1.1, 0.0).scale.set(1, 0.6, 1.2);
  if (st === 'seaplane') { for (const sx of [-1, 1]) { P(k, v, G.cap(0.2, 2.0), 0xf6f3ea, sx * 0.9, 0.2, 0, H); tube(k, v, [sx * 0.9, 0.35, 0.3], [sx * 0.4, 0.75, 0.2], 0.03, d); tube(k, v, [sx * 0.9, 0.35, -0.4], [sx * 0.4, 0.75, -0.5], 0.03, d); } }
  else gear(0.55, 0.45);
  if (st === 'stunt') { for (const sx of [-1, 1]) P(k, v, G.box(0.05, 0.3, 0.3), 0xffffff, sx * span * 0.5, wy, 0.1); P(k, v, G.cyl(0.08, 0.1, 0.4, 8), 0xc8d0dc, 0.2, 0.5, -1.0, H); }
  return r;
}

// ================================================================== 8 helicopter
export function heliModel(k, o = {}) {
  const c = o.c ?? 0xff7a2a, a = o.a ?? 0x2a2c34, st = o.style || 'classic';
  const [r, v] = root([0, 0.55, 0.15]);
  const rotor = (y, R = 1.7, n = 2, col = a) => { const ro = grp(v, 'rotor', 0, y, 0); for (let i = 0; i < n; i++) P(k, ro, G.box(R * 2, 0.05, 0.18), col, 0, 0, 0, 0, i / n * PI); P(k, ro, G.cyl(0.1, 0.1, 0.12, 10), col, 0, 0, 0); return ro; };
  if (st === 'drone') {
    RB(k, v, 1.4, 0.25, 1.4, 0.1, c, 0, 0.35, 0); for (const [x, z] of [[0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) { tube(k, v, [0, 0.35, 0], [x, 0.45, z], 0.05, a); const ro = grp(v, 'rotor_' + (x > 0 ? '0' : '1'), x, 0.55, z); P(k, ro, G.box(1.0, 0.03, 0.1), a, 0, 0, 0); P(k, v, G.tor(0.5, 0.03, 6, 20), a, x, 0.55, z, H); }
    const ro = grp(v, 'rotor', 0, 0.55, 0); P(k, ro, G.box(0.01, 0.01, 0.01), a); lamp(k, v, 0, 0.3, 0.72, 0.08, 0x4dfcff); for (const sx of [-1, 1]) P(k, v, G.box(0.05, 0.3, 1.0), a, sx * 0.5, 0.1, 0);
    r.userData.seat = [0, 0.5, 0]; return r;
  }
  if (st === 'dragonfly') {
    P(k, v, G.cap(0.28, 1.4), c, 0, 0.6, 0.1, H); P(k, v, G.cyl(0.08, 0.04, 1.8, 8), c, 0, 0.62, -1.6, H); for (const sx of [-1, 1]) P(k, v, G.sph(0.22, 12, 10), 0x30d0ff, sx * 0.2, 0.75, 1.0);
    for (const z of [0.25, -0.15]) for (const sx of [-1, 1]) { const w = grp(v, sx > 0 ? 'wingL' : 'wingR', sx * 0.2, 0.85, z); P(k, w, G.box(1.8, 0.02, 0.4), glow(k, 0xd8f6ff), sx * 0.95, 0, 0, 0, 0, 0, { transparent: true, opacity: 0.6 }); }
    for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) tube(k, v, [sx * 0.15, 0.4, 0.4 - i * 0.3], [sx * 0.45, 0.05, 0.5 - i * 0.35], 0.025, a);
    grp(v, 'rotor', 0, 1, 0); r.userData.seat = [0, 0.9, -0.2]; return r;
  }
  if (st === 'pinwheel') {
    P(k, v, G.box(0.5, 0.05, 0.9), 0xc89a5a, 0, 0.5, 0); for (const sx of [-1, 1]) P(k, v, G.box(0.05, 0.5, 0.05), 0xc89a5a, sx * 0.22, 0.25, 0); P(k, v, G.cyl(0.04, 0.04, 1.6, 6), 0xc89a5a, 0, 1.3, -0.2);
    const ro = grp(v, 'rotor', 0, 2.1, -0.2); for (let i = 0; i < 4; i++) { const bl = P(k, ro, G.box(1.1, 0.02, 0.5), [c, 0x4dc3ff, 0xffd23f, 0x7ad83a][i], 0.55, 0, 0, 0.4, 0, 0); bl.parent.remove(bl); const pv = grp(ro, null, 0, 0, 0); pv.rotation.y = i / 4 * PI * 2; pv.add(bl); }
    for (const sx of [-1, 1]) { thinWheel(k, v, 0.18, { x: sx * 0.32, z: 0.1, spokes: 4, t: 0.03 }); } r.userData.seat = [0, 0.55, 0]; return r;
  }
  const big = st === 'crane', gun = st === 'gunship';
  P(k, v, G.sph(big ? 0.9 : 0.75, 18, 12), c, 0, 0.85, big ? 0.6 : 0).scale.set(1, 0.9, 1.3); P(k, v, G.sph(0.5, 14, 10), 0x7fd4ff, 0, 1.05, big ? 1.2 : 0.55, 0, 0, 0, { transparent: true, opacity: 0.7 }).scale.set(1.1, 0.8, 0.9);
  P(k, v, G.cyl(0.1, 0.18, big ? 3 : 1.9, 8), c, 0, 1.1, big ? -1.4 : -1.2, H); P(k, v, G.box(0.08, 0.6, 0.45), a, 0, 1.35, big ? -2.9 : -2.15);
  const tr = grp(v, 'rotor_t', 0.1, 1.3, big ? -2.9 : -2.15); P(k, tr, G.box(0.03, 0.7, 0.08), a, 0, 0, 0);
  for (const sx of [-1, 1]) { P(k, v, G.box(0.08, 0.08, 1.8), a, sx * 0.6, 0.05, 0); tube(k, v, [sx * 0.6, 0.05, 0.4], [sx * 0.35, 0.5, 0.3], 0.03, a); tube(k, v, [sx * 0.6, 0.05, -0.4], [sx * 0.35, 0.5, -0.4], 0.03, a); }
  if (big) { P(k, v, G.box(0.6, 0.6, 2.0), c, 0, 1.4, -0.4); P(k, v, G.cyl(0.15, 0.15, 0.4, 10), 0x30343c, 0, 0.45, -0.3); }
  if (gun) { const t = grp(v, null, 0, 0.35, 0.95); P(k, t, G.sph(0.2, 10, 8), a); P(k, t, G.cyl(0.05, 0.05, 0.7, 6), a, 0, 0, 0.4, H); for (const sx of [-1, 1]) P(k, v, G.box(0.9, 0.06, 0.25), a, sx * 0.7, 0.75, 0); }
  P(k, v, G.cyl(0.06, 0.06, 0.4, 6), a, 0, 1.65, big ? 0.3 : 0); rotor(1.9, big ? 2.6 : 1.8, big ? 3 : 2);
  r.userData.seat = big ? [0, 0.75, 0.9] : [0, 0.55, 0.15]; return r;
}

// ================================================================== 9 glider
export function gliderModel(k, o = {}) {
  const c = o.c ?? 0xff7a2a, a = o.a ?? 0xffd23f, d = o.d ?? 0x39404e, st = o.style || 'hang';
  const [r, v] = root([0, 0, 0]);
  if (st === 'brolly') { const top = grp(v, null, 0, 2.6, 0); P(k, top, G.cone(1.3, 0.6, 12), c, 0, 0, 0); for (let i = 0; i < 12; i++) P(k, top, G.box(0.03, 0.03, 1.3), a, Math.sin(i / 12 * PI * 2) * 0.6, -0.28, Math.cos(i / 12 * PI * 2) * 0.6, 0.42, i / 12 * PI * 2); P(k, v, G.cyl(0.03, 0.03, 1.4, 6), d, 0, 1.95, 0); P(k, v, G.tor(0.12, 0.025, 6, 12, PI), d, 0.12, 1.25, 0, 0, 0, PI); return r; }
  if (st === 'wingsuit') { const s = new THREE.Shape(); s.moveTo(0, 0.8); s.lineTo(0.9, 0); s.lineTo(0.3, -0.5); s.lineTo(-0.3, -0.5); s.lineTo(-0.9, 0); s.closePath(); P(k, v, new THREE.ShapeGeometry(s), c, 0, 0.6, 0, -H, 0, 0, { side: THREE.DoubleSide }); P(k, v, G.box(1.6, 0.02, 0.1), a, 0, 0.62, 0.2); P(k, v, G.box(0.4, 0.15, 0.3), d, 0, 0.75, -0.2); return r; }
  if (st === 'kite') { const s = new THREE.Shape(); s.moveTo(0, 1.4); s.lineTo(1.0, 0.3); s.lineTo(0, -1.2); s.lineTo(-1.0, 0.3); s.closePath(); P(k, v, new THREE.ShapeGeometry(s), c, 0, 3.65, 0, -0.2, 0, 0, { side: THREE.DoubleSide }); P(k, v, G.box(0.04, 0.04, 2.6), d, 0, 3.67, -0.05, -0.2 - H + H); P(k, v, G.box(2.0, 0.04, 0.04), d, 0, 3.75, 0.3); for (let i = 0; i < 5; i++) P(k, v, G.box(0.2, 0.02, 0.1), [c, a, 0x4dc3ff, 0x7ad83a, 0xff7ab8][i], 0, 3.45 - i * 0.12, -1.3 - i * 0.3, 0, i * 0.5); P(k, v, G.box(0.6, 0.04, 0.04), d, 0, 1.4, 0.2); return r; }
  const span = st === 'paper' ? 2.4 : st === 'gull' ? 3.0 : 2.6;
  const wing = grp(v, 'wing', 0, 2.45, 0);
  const shape = new THREE.Shape(); shape.moveTo(0, 1.6); shape.lineTo(span, -0.9); shape.quadraticCurveTo(0, -0.45, -span, -0.9); shape.closePath();
  const wg = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }); wg.rotateX(-H);
  P(k, wing, wg, st === 'paper' ? 0xf6f3ea : c, 0, 0, 0, 0, 0, 0, { side: THREE.DoubleSide });
  const sg = new THREE.ShapeGeometry(shape); sg.rotateX(-H); sg.scale(0.55, 1, 0.55); sg.translate(0, 0.06, -0.15); P(k, wing, sg, st === 'paper' ? 0x4dc3ff : a, 0, 0, 0, 0, 0, 0, { side: THREE.DoubleSide });
  if (st === 'gull') for (const sx of [-1, 1]) P(k, wing, G.box(0.6, 0.04, 0.35), 0x30343c, sx * (span - 0.4), 0.02, -0.75);
  P(k, wing, G.box(0.08, 0.08, 2.6), d, 0, -0.04, 0.35); P(k, wing, G.box(span * 1.75, 0.06, 0.06), d, 0, -0.03, -0.4);
  P(k, v, G.cyl(0.04, 0.04, 1.2, 6), 0xc8d0dc, 0, 1.35, 0.25, 0, 0, H); for (const sx of [-1, 1]) P(k, v, G.cyl(0.03, 0.03, 1.15, 6), 0xc8d0dc, sx * 0.58, 1.9, 0.25, 0, 0, sx * 0.45);
  return r;
}

// ================================================================== 10 tank
export function tankModel(k, o = {}) {
  const c = o.c ?? 0x6a8a4a, a = o.a ?? 0x2a2c34, t = o.t ?? 0xffd23f, st = o.style || 'beam';
  const small = st === 'scout', huge = st === 'fort';
  const W = small ? 0.9 : huge ? 1.7 : 1.25, L = small ? 1.1 : huge ? 2.3 : 1.6;
  const [r, v] = root([0, 1.2, 0]);
  for (const sx of [-1, 1]) { RB(k, v, 0.45, 0.6, L * 2, 0.25, a, sx * W, 0.3, 0); for (let i = 0; i < 5; i++) wheel(k, v, 0.22, 0.47, { x: sx * W, y: 0.27, z: -L * 0.8 + i * L * 0.4, hub: 0x5a606c }, 'wheel'); for (let i = 0; i < 12; i++) P(k, v, G.box(0.48, 0.04, 0.12), 0x17181c, sx * W, 0.6, -L + i * L * 2 / 12); }
  RB(k, v, W * 2 - 0.2, 0.55, L * 1.9, 0.12, c, 0, 0.75, 0); P(k, v, G.box(W * 2 - 0.1, 0.06, 0.2), t, 0, 1.0, L * 0.95);
  if (st === 'dozer') { const bl = P(k, v, G.box(W * 2 + 0.4, 0.8, 0.12), t, 0, 0.45, L + 0.45); P(k, v, G.box(W * 2 + 0.4, 0.1, 0.25), a, 0, 0.1, L + 0.5); for (const sx of [-1, 1]) tube(k, v, [sx * W * 0.6, 0.7, L * 0.8], [sx * W * 0.6, 0.6, L + 0.4], 0.06, a); RB(k, v, 1.0, 0.8, 1.0, 0.1, c, 0, 1.4, -0.4); P(k, v, G.box(0.9, 0.5, 0.04), 0x7fd4ff, 0, 1.45, 0.1); return r; }
  if (huge) { RB(k, v, W * 2, 1.2, L * 1.6, 0.15, c, 0, 1.6, -0.2); for (const sx of [-1, 1]) for (const z of [-1, 0.6]) { const tw = grp(v, null, sx * (W - 0.2), 2.3, z); P(k, tw, G.cyl(0.3, 0.35, 0.4, 12), a); P(k, tw, G.cyl(0.06, 0.06, 0.8, 8), a, 0, 0.1, 0.4, H); } P(k, v, G.cyl(0.04, 0.04, 2, 6), a, 0, 3.2, -1.2); P(k, v, G.box(0.6, 0.4, 0.02), t, 0.3, 4.0, -1.2); r.userData.seat = [0, 2.3, 0]; return r; }
  const tur = grp(v, 'turret', 0, 1.0, small ? 0 : -0.1); RB(k, tur, small ? 0.9 : 1.4, small ? 0.45 : 0.6, small ? 1.0 : 1.5, 0.2, c, 0, 0.3, 0);
  const bar = grp(tur, 'barrel', 0, 0.35, small ? 0.4 : 0.6);
  if (st === 'beam') { P(k, bar, G.cyl(0.14, 0.18, 1.6, 12), a, 0, 0, 0.8, H); P(k, bar, G.tor(0.18, 0.04, 6, 16), glow(k, 0xff5ad8), 0, 0, 1.2, 0); P(k, bar, G.sph(0.12, 10, 8), glow(k, 0xff5ad8), 0, 0, 1.62); }
  else if (st === 'mortar') { P(k, bar, G.cyl(0.28, 0.32, 1.0, 12), a, 0, 0, 0.3, H); P(k, bar, G.tor(0.3, 0.05, 6, 16), t, 0, 0, 0.78, 0); }
  else if (st === 'douser') { P(k, bar, G.cyl(0.1, 0.14, 1.4, 10), 0x4dc3ff, 0, 0, 0.7, H); P(k, tur, G.sph(0.45, 14, 10), 0x4dc3ff, 0, 0.75, -0.3); }
  else P(k, bar, G.cyl(small ? 0.07 : 0.11, small ? 0.08 : 0.12, small ? 0.9 : 1.8, 10), a, 0, 0, small ? 0.45 : 0.9, H);
  P(k, tur, G.cyl(0.25, 0.25, 0.12, 12), a, 0.2, 0.66, -0.3); lamp(k, v, W * 0.6, 0.85, L * 0.96, 0.08);
  return r;
}

// ================================================================== 11 walker mech
export function mechModel(k, o = {}) {
  const c = o.c ?? 0x4d8dff, a = o.a ?? 0x2a2c34, t = o.t ?? 0xffd23f, st = o.style || 'tall';
  const s = st === 'giant' ? 1.6 : st === 'strut' ? 0.9 : st === 'crab' || st === 'spider' ? 0.9 : 1;
  const [r, v] = root([0, 2.0 * s, 0]);
  if (st === 'crab' || st === 'spider') {
    const body = grp(v, 'turret', 0, 1.1 * s, 0); P(k, body, G.sph(0.95 * s, 18, 12), c, 0, 0, 0).scale.set(1.3, 0.55, 1);
    if (st === 'crab') { for (const sx of [-1, 1]) { tube(k, body, [sx * 0.9, 0, 0.5], [sx * 1.4, 0.2, 1.3], 0.12, c); P(k, body, G.sph(0.32, 12, 10), t, sx * 1.45, 0.25, 1.45).scale.set(1, 0.6, 1.5); } const ey = k.eyes ? k.eyes(0.14, 0.3) : null; if (ey) { ey.position.set(0, 0.45, 0.7); body.add(ey); } }
    else { P(k, body, G.sph(0.4, 12, 10), 0xff4a3a, 0, 0.2, 0.85, 0, 0, 0); P(k, body, G.sph(0.5, 14, 10), 0x7fd4ff, 0, 0.35, 0.2, 0, 0, 0, { transparent: true, opacity: 0.6 }); }
    const n = st === 'crab' ? 4 : 6;
    for (let i = 0; i < n; i++) for (const sx of [-1, 1]) {
      const z = (i / (n - 1) - 0.5) * 1.6 * s; const lp = grp(v, 'leg' + (sx > 0 ? (i % 2 ? 'L' : 'R') : (i % 2 ? 'R' : 'L')), sx * 0.9 * s, 1.1 * s, z);
      tube(k, lp, [0, 0, 0], [sx * 0.9 * s, 0.5 * s, 0], 0.07 * s, a); tube(k, lp, [sx * 0.9 * s, 0.5 * s, 0], [sx * 1.4 * s, -1.08 * s, 0], 0.06 * s, a); P(k, lp, G.sph(0.1 * s, 8, 6), t, sx * 0.9 * s, 0.5 * s, 0);
    }
    r.userData.seat = [0, 1.55 * s, 0]; return r;
  }
  const hip = (st === 'strut' ? 1.9 : 1.6) * s;
  for (const sx of [-1, 1]) {
    const lp = grp(v, sx > 0 ? 'legL' : 'legR', sx * 0.55 * s, hip, 0);
    if (st === 'strut') { tube(k, lp, [0, 0, 0], [0, -0.9 * s, 0.4 * s], 0.12, a); tube(k, lp, [0, -0.9 * s, 0.4 * s], [0, -1.85 * s, -0.1 * s], 0.1, c); P(k, lp, G.box(0.35 * s, 0.1, 0.55 * s), a, 0, -1.85 * s, 0.05 * s); }
    else { RB(k, lp, 0.4 * s, hip * 0.55, 0.45 * s, 0.1, a, 0, -hip * 0.28, 0); RB(k, lp, 0.45 * s, hip * 0.5, 0.5 * s, 0.1, c, 0, -hip * 0.72, 0.05); RB(k, lp, 0.6 * s, 0.18, 0.85 * s, 0.06, a, 0, -hip + 0.09, 0.1 * s); }
  }
  const tor = grp(v, 'turret', 0, hip + 0.1, 0);
  if (st === 'strut') { RB(k, tor, 1.0, 0.7, 1.4, 0.25, c, 0, 0.35, 0); P(k, tor, G.sph(0.4, 12, 10), 0x7fd4ff, 0, 0.55, 0.55, 0, 0, 0, { transparent: true, opacity: 0.7 }); P(k, tor, G.cyl(0.05, 0.05, 0.6, 6), a, 0, 0.05, 0.85, H); r.userData.seat = [0, hip + 0.55, -0.1]; return r; }
  RB(k, tor, 1.5 * s, 1.1 * s, 1.1 * s, 0.25, c, 0, 0.55 * s, 0); P(k, tor, G.box(1.0 * s, 0.45 * s, 0.04), 0x7fd4ff, 0, 0.75 * s, 0.56 * s); P(k, tor, G.box(1.52 * s, 0.1, 0.1), t, 0, 0.12 * s, 0.56 * s);
  for (const sx of [-1, 1]) {
    const arm = grp(tor, null, sx * 0.95 * s, 0.85 * s, 0);
    if (st === 'loader') { RB(k, arm, 0.25 * s, 0.9 * s, 0.25 * s, 0.06, a, 0, -0.3 * s, 0.2 * s); P(k, arm, G.box(0.12 * s, 0.08, 1.2 * s), t, 0, -0.75 * s, 0.75 * s); }
    else { RB(k, arm, 0.4 * s, 0.9 * s, 0.4 * s, 0.1, a, 0, -0.35 * s, 0); RB(k, arm, (st === 'tall' ? 0.65 : 0.5) * s, 0.55 * s, (st === 'tall' ? 0.65 : 0.5) * s, 0.15, st === 'tall' ? t : c, 0, -0.95 * s, 0.1 * s); }
  }
  if (st === 'giant') { P(k, tor, G.cone(0.25, 0.7, 8), t, 0, 1.4 * s, 0); for (const sx of [-1, 1]) P(k, tor, G.cone(0.2, 0.5, 8), t, sx * 0.6 * s, 1.25 * s, 0, 0, 0, sx * 0.4); }
  if (st === 'tall') for (const sx of [-1, 1]) P(k, tor, G.cyl(0.14, 0.18, 0.5, 10), a, sx * 0.4, 0.4 * s, -0.65 * s, 0.2);
  r.userData.seat = [0, hip + 0.55 * s, 0]; return r;
}

// ================================================================== 12 rail cart (rails drawn from the part's rail points)
export function railModel(k, o = {}, part = null, rec = null) {
  const c = o.c ?? 0x8a5a2a, a = o.a ?? 0x30343c, t = o.t ?? 0xffd23f, st = o.style || 'mine';
  const r = new THREE.Group(); const v = grp(r, 'vis'); r.userData.seat = [0, 0.75, 0];
  if (!part?.props?.track) {
    const rails = grp(r, 'rails'); const pts = railLocalPts(part, rec);
    try {
      const path = makePath({ pts, curve: pts.length > 2 ? 'smooth' : 'line', closed: !!part?.props?.closed || !!rec?.railClosed || (part?.props?.railShape || rec?.railShape) === 'loop' });
      const hang = st === 'trolley', yOff = hang ? 2.7 : 0.05, n = Math.max(2, Math.ceil(path.length / 0.6)), side = hang ? [0] : [-0.55, 0.55];
      const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), T = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        path.at(i / n * path.length, P0); path.at((i + 1) / n * path.length, P1); path.tangentAt(i / n * path.length, T);
        const L = new THREE.Vector3(T.z, 0, -T.x).normalize(); if (L.lengthSq() < 0.5) L.set(1, 0, 0);
        for (const sx of side) tube(k, rails, [P0.x + L.x * sx, P0.y + yOff, P0.z + L.z * sx], [P1.x + L.x * sx, P1.y + yOff, P1.z + L.z * sx], 0.05, 0xb8c0cc);
        if (!hang && i % 2 === 0) { const sl = P(k, rails, G.box(1.5, 0.08, 0.24), 0x6a4a2a, P0.x, P0.y + 0.01, P0.z); sl.rotation.y = Math.atan2(T.x, T.z); }
        if (hang && i % 6 === 0) tube(k, rails, [P0.x, P0.y + yOff, P0.z], [P0.x, P0.y + yOff + 0.8, P0.z], 0.04, 0x6a4a2a);
        if (hang && i % 12 === 0) { tube(k, rails, [P0.x + L.x * 1.3, Math.min(0, P0.y), P0.z + L.z * 1.3], [P0.x + L.x * 1.3, P0.y + yOff + 0.8, P0.z + L.z * 1.3], 0.08, 0x6a4a2a); tube(k, rails, [P0.x + L.x * 1.3, P0.y + yOff + 0.8, P0.z + L.z * 1.3], [P0.x, P0.y + yOff + 0.8, P0.z], 0.06, 0x6a4a2a); }
        if (!hang && P0.y > 0.4 && i % 6 === 0) for (const sx of [-0.55, 0.55]) tube(k, rails, [P0.x + L.x * sx, 0, P0.z + L.z * sx], [P0.x + L.x * sx, P0.y, P0.z + L.z * sx], 0.07, 0x6a4a2a);
      }
      if (!path.closed) { const e = path.at(path.length, new THREE.Vector3()), te = path.tangentAt(path.length, new THREE.Vector3()); const buf = P(k, rails, G.box(1.6, 0.5, 0.3), 0xe8323c, e.x + te.x * 0.4, e.y + 0.3, e.z + te.z * 0.4); buf.rotation.y = Math.atan2(te.x, te.z); }
    } catch (e) { /* bad points: no rail drawn */ }
  }
  if (st === 'trolley') { const hook = grp(v, null, 0, 0, 0); tube(k, hook, [0, 1.5, 0], [0, 2.65, 0], 0.05, a); for (const z of [-0.2, 0.2]) wheel(k, hook, 0.12, 0.08, { y: 2.75, z }); RB(k, v, 0.9, 0.5, 1.1, 0.12, t, 0, 1.25, 0); seat(k, v, 0, 0.95, 0, a, 0.5); r.userData.seat = [0, 0.95, 0]; return r; }
  const L = st === 'loco' ? 1.6 : st === 'coaster' ? 1.2 : 1.0;
  for (const sx of [-1, 1]) for (const z of [-L * 0.6, L * 0.6]) wheel(k, v, 0.2, 0.12, { x: sx * 0.55, y: 0.2, z, hub: a });
  if (st === 'handcar') { P(k, v, G.box(1.4, 0.12, 1.8), c, 0, 0.42, 0); P(k, v, G.box(0.2, 0.8, 0.2), a, 0, 0.85, 0); const bar = grp(v, 'pump', 0, 1.3, 0); P(k, bar, G.box(0.08, 0.08, 1.6), a, 0, 0, 0); for (const z of [-0.8, 0.8]) P(k, bar, G.box(0.9, 0.06, 0.06), t, 0, 0, z); r.userData.seat = [0, 0.5, -0.5]; return r; }
  if (st === 'rocket') { RB(k, v, 1.4, 0.55, 2.0, 0.12, 0x2f7bff, 0, 0.65, 0); P(k, v, G.box(1.46, 0.1, 2.06), t, 0, 0.92, 0); seat(k, v, 0, 0.9, -0.35, 0xe8323c, 0.9); const rk = grp(v, null, 0, 0.75, -1.25); P(k, rk, G.cyl(0.3, 0.36, 0.9, 14), 0xf6f3ea, 0, 0, 0.1, H); for (const sx of [-1, 1]) P(k, rk, G.box(0.04, 0.4, 0.4), 0xe8323c, sx * 0.35, 0.1, -0.1); const fl = P(k, rk, G.cone(0.28, 1.2, 10), glow(k, 0xff7a2a), 0, 0, -0.95, -H); fl.name = 'flame'; r.userData.seat = [0, 0.9, -0.35]; return r; }
  if (st === 'coaster') { RB(k, v, 1.3, 0.75, 2.0, 0.25, 0xe8323c, 0, 0.8, 0); P(k, v, G.sph(0.65, 16, 10), 0xe8323c, 0, 0.6, 0.85).scale.set(1, 0.7, 0.6); P(k, v, G.box(1.32, 0.1, 2.02), t, 0, 1.12, 0); seat(k, v, 0, 0.75, -0.2, 0x2a2c34, 0.9); P(k, v, G.tor(0.35, 0.05, 6, 16, PI), 0xc8d0dc, 0, 1.0, 0.25, -0.3); r.userData.seat = [0, 0.8, -0.2]; return r; }
  if (st === 'loco') { RB(k, v, 1.4, 0.4, 3.0, 0.08, 0x30343c, 0, 0.55, 0); P(k, v, G.cyl(0.55, 0.55, 2.0, 16), 0x2a6a3a, 0, 1.15, 0.45, H); P(k, v, G.cyl(0.18, 0.26, 0.8, 12), 0x30343c, 0, 1.95, 1.15); P(k, v, G.sph(0.3, 12, 8), t, 0, 1.75, 0.2); RB(k, v, 1.4, 1.3, 1.0, 0.08, 0x2a6a3a, 0, 1.4, -1.0); P(k, v, G.box(1.5, 0.1, 1.2), 0xe8323c, 0, 2.1, -1.0); P(k, v, G.box(1.4, 0.3, 0.3), 0xe8323c, 0, 0.45, 1.55); lamp(k, v, 0, 1.3, 1.5, 0.15); r.userData.seat = [0, 0.95, -1.0]; return r; }
  // minecart
  P(k, v, G.cyl(0.85, 0.65, 0.8, 4), c, 0, 0.75, 0, 0, PI / 4).scale.set(1, 1, 1.3); P(k, v, G.tor(0.86, 0.05, 4, 4), a, 0, 1.14, 0, H, 0, PI / 4).scale.set(1, 1.3, 1); for (let i = 0; i < 3; i++) P(k, v, G.sph(0.18, 8, 6), 0xffd23f, (i - 1) * 0.35, 1.05, -0.4);
  return r;
}

// ================================================================== 13 sled / board
export function sledModel(k, o = {}) {
  const c = o.c ?? 0xe8323c, a = o.a ?? 0xc8d0dc, d = o.d ?? 0x2a2c34, st = o.style || 'toboggan';
  const [r, v] = root([0, 0.35, 0]);
  if (st === 'board' || st === 'skate' || st === 'surf') {
    const L = st === 'surf' ? 2.3 : st === 'skate' ? 1.0 : 1.6, W = st === 'surf' ? 0.6 : st === 'skate' ? 0.26 : 0.32;
    RB(k, v, W, 0.06, L, 0.03, c, 0, 0.12, 0); for (const sz of [-1, 1]) { const tip = P(k, v, G.cyl(W / 2, W / 2, 0.06, 16), c, 0, 0.12 + (st === 'skate' ? 0.03 : 0), sz * L / 2); tip.scale.z = st === 'surf' ? 1.8 : 0.9; }
    P(k, v, G.box(W * 0.3, 0.01, L * 0.9), o.a ?? 0xffffff, 0, 0.16, 0);
    if (st === 'skate') for (const z of [-0.32, 0.32]) { P(k, v, G.box(0.24, 0.04, 0.06), a, 0, 0.06, z); for (const sx of [-1, 1]) wheel(k, v, 0.05, 0.05, { x: sx * 0.12, y: 0.05, z, tyre: 0xf6f3ea }); }
    if (st === 'surf') P(k, v, G.box(0.02, 0.18, 0.2), d, 0, 0.05, -1.0);
    if (st === 'board') for (const z of [-0.3, 0.3]) P(k, v, G.box(0.3, 0.12, 0.16), d, 0, 0.2, z);
    r.userData.seat = [0, 0.17, 0]; return r;
  }
  if (st === 'bob') { RB(k, v, 0.95, 0.55, 2.4, 0.25, c, 0, 0.4, 0); P(k, v, G.sph(0.48, 16, 10), c, 0, 0.4, 1.15).scale.set(1, 0.55, 1.1); P(k, v, G.box(0.97, 0.08, 2.1), 0xffffff, 0, 0.7, 0); for (const sx of [-1, 1]) P(k, v, G.box(0.06, 0.06, 2.4), a, sx * 0.38, 0.04, 0); for (const sx of [-1, 1]) P(k, v, G.box(0.05, 0.4, 0.05), a, sx * 0.5, 0.75, -1.0, 0, 0, sx * 0.3); r.userData.seat = [0, 0.5, -0.1]; return r; }
  if (st === 'husky') {
    P(k, v, G.box(0.9, 0.08, 1.6), 0xc89a5a, 0, 0.35, -0.5); for (const sx of [-1, 1]) { P(k, v, G.box(0.06, 0.05, 2.0), a, sx * 0.4, 0.05, -0.4); tube(k, v, [sx * 0.4, 0.05, -0.2], [sx * 0.4, 0.35, -0.2], 0.03, a); tube(k, v, [sx * 0.4, 0.35, -1.3], [sx * 0.4, 1.0, -1.3], 0.03, a); } P(k, v, G.box(0.85, 0.05, 0.05), a, 0, 1.0, -1.3);
    for (let i = 0; i < 4; i++) { const sx = i % 2 ? 0.35 : -0.35, z = 1.0 + Math.floor(i / 2) * 1.0; const dog = grp(v, 'leg' + (i % 2 ? 'L' : 'R'), sx, 0.42, z); P(k, dog, G.cap(0.15, 0.4), 0xb8c0cc, 0, 0.0, 0, H); P(k, dog, G.sph(0.15, 10, 8), 0xb8c0cc, 0, 0.12, 0.35); P(k, dog, G.cone(0.05, 0.12, 6), 0x5a606c, 0.07, 0.28, 0.35); P(k, dog, G.cone(0.05, 0.12, 6), 0x5a606c, -0.07, 0.28, 0.35); for (const lz of [-0.15, 0.15]) P(k, dog, G.box(0.06, 0.3, 0.06), 0xb8c0cc, 0, -0.25, lz); tube(k, v, [sx, 0.42, z - 0.3], [0, 0.35, 0.3], 0.015, d); }
    r.userData.seat = [0, 0.45, -0.7]; r.userData.standSeat = true; return r;
  }
  // toboggan
  const L = 2.4; P(k, v, G.box(0.8, 0.06, L), 0xc89a5a, 0, 0.12, -0.1); const curl = P(k, v, G.tor(0.35, 0.04, 6, 16, PI), 0xc89a5a, 0, 0.47, L / 2 - 0.15, 0, H, 0); curl.scale.set(1, 1, 2.2); for (let i = 0; i < 6; i++) P(k, v, G.box(0.82, 0.02, 0.06), 0x8a5a2a, 0, 0.16, -L / 2 + i * 0.4);
  for (const sx of [-1, 1]) P(k, v, G.cyl(0.02, 0.02, L * 0.9, 6), c, sx * 0.42, 0.22, -0.1, H); RB(k, v, 0.7, 0.1, 0.8, 0.04, c, 0, 0.22, -0.3); r.userData.seat = [0, 0.3, 0.1]; return r;
}

// ================================================================== 14 airship / balloon
export function airshipModel(k, o = {}) {
  const c = o.c ?? 0xe8323c, a = o.a ?? 0xffd23f, d = o.d ?? 0x8a5a2a, st = o.style || 'balloon';
  const [r, v] = root([0, 0.2, 0]);
  if (st === 'bubble') { P(k, v, G.sph(1.3, 22, 16), 0xdff6ff, 0, 1.3, 0, 0, 0, 0, { transparent: true, opacity: 0.25, shininess: 120 }).castShadow = false; P(k, v, G.tor(1.0, 0.02, 6, 32), glow(k, 0xff9ad8), 0, 1.3, 0, H, 0, 0, { transparent: true, opacity: 0.5 }); r.userData.seat = [0, 0.45, 0]; return r; }
  if (st === 'chair') {
    seat(k, v, 0, 0.45, 0, 0x7ad83a, 0.7); for (const sx of [-1, 1]) for (const z of [-0.25, 0.25]) P(k, v, G.cyl(0.025, 0.025, 0.45, 6), 0xc8d0dc, sx * 0.33, 0.22, z);
    const cols = [0xe8323c, 0xffd23f, 0x4dc3ff, 0x7ad83a, 0xff7ab8, 0x8a4ad8, 0xff9a3a, 0xffffff, 0x4d8dff, 0xe8323c];
    for (let i = 0; i < 10; i++) { const an = i * 2.4, rr = 0.3 + (i % 3) * 0.3, x = Math.sin(an) * rr, z = Math.cos(an) * rr, y = 3.2 + (i % 4) * 0.35; const b = grp(v, 'balloon' + i, x, y, z); P(k, b, G.sph(0.35, 12, 10), cols[i], 0, 0, 0).scale.set(1, 1.2, 1); tube(k, v, [0, 0.95, -0.2], [x, y - 0.4, z], 0.008, 0xf6f3ea); }
    r.userData.seat = [0, 0.45, 0]; return r;
  }
  if (st === 'blimp' || st === 'galleon' || st === 'barge') {
    if (st === 'galleon') {
      RB(k, v, 2.4, 1.2, 6.0, 0.4, d, 0, 0.6, 0); P(k, v, G.box(2.3, 0.08, 5.6), 0xc89a5a, 0, 1.2, 0); RB(k, v, 2.2, 0.9, 1.4, 0.1, d, 0, 1.6, -2.3); P(k, v, G.cyl(0.07, 0.09, 5, 8), 0x6a3a1a, 0, 3.6, 0.6);
      const sail = grp(v, 'sail', 0, 2.2, 0.6); P(k, sail, G.box(3.0, 2.4, 0.05), 0xf6f3ea, 0, 1.2, 0); for (const sx of [-1, 1]) { P(k, v, G.box(0.1, 0.8, 4.4), a, sx * 1.22, 0.9, 0); for (const z of [-1.4, 0, 1.4]) P(k, v, G.cyl(0.12, 0.14, 0.5, 10), 0x30343c, sx * 1.25, 0.95, z, 0, 0, sx * H); }
      P(k, v, G.sph(1.8, 18, 12), c, 0, 6.8, 0).scale.set(1, 0.6, 2.2); for (const sx of [-1, 1]) tube(k, v, [sx * 1.0, 1.3, 0], [sx * 1.2, 5.9, 0], 0.03, 0xf6f3ea);
      r.userData.seat = [0, 1.25, -1.2]; return r;
    }
    const env = st === 'barge' ? 1.6 : 1.5; P(k, v, G.sph(env, 22, 14), st === 'barge' ? 0xf6e6c0 : c, 0, 3.3, 0).scale.set(1, 0.75, 2.4);
    for (const sx of [-1, 1]) P(k, v, G.box(0.06, 0.9, 0.9), a, sx * 0.9, 3.4, -3.0, 0, 0, sx * 0.5); P(k, v, G.box(0.06, 0.9, 0.9), a, 0, 4.2, -3.0);
    RB(k, v, 1.0, 0.7, 2.0, 0.2, st === 'barge' ? 0xd8a040 : 0xf6f3ea, 0, 1.75, 0.2); for (const sx of [-1, 1]) { tube(k, v, [sx * 0.4, 2.0, 0.6], [sx * 0.7, 2.7, 0.8], 0.02, 0x5a606c); tube(k, v, [sx * 0.4, 2.0, -0.4], [sx * 0.7, 2.7, -0.6], 0.02, 0x5a606c); }
    if (st === 'barge') { for (let i = 0; i < 5; i++) P(k, v, G.box(1.8, 0.04, 0.7), 0x2a4ab0, 0, 4.42, -1.4 + i * 0.7); P(k, v, G.box(2.6, 0.2, 4.6), 0xc89a5a, 0, 0.1, 0); }
    for (const sx of [-1, 1]) { P(k, v, G.cyl(0.2, 0.22, 0.6, 12), 0x5a606c, sx * 0.75, 1.6, -0.7, H); const pp = grp(v, sx > 0 ? 'prop' : 'prop2', sx * 0.75, 1.6, -1.05); P(k, pp, G.box(0.9, 0.1, 0.04), 0x2a2c34, 0, 0, 0); }
    r.userData.seat = [0, 1.45, 0.3]; return r;
  }
  // classic balloon
  const env = P(k, v, G.sph(1.7, 22, 16), c, 0, 4.0, 0); env.scale.set(1, 1.2, 1); for (let i = 0; i < 8; i++) { const an = i / 8 * PI * 2; const s = P(k, v, G.box(0.14, 3.5, 0.1), i % 2 ? a : c, Math.sin(an) * 1.55, 4.2, Math.cos(an) * 1.55, Math.cos(an) * 0.32, 0, -Math.sin(an) * 0.32); s.lookAt?.(0, 4.2, 0); }
  RB(k, v, 1.2, 0.8, 1.2, 0.1, 0xb07a40, 0, 0.4, 0); P(k, v, G.box(1.24, 0.08, 1.24), 0x6a3a1a, 0, 0.82, 0); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tube(k, v, [x * 0.55, 0.8, z * 0.55], [x * 0.7, 2.2, z * 0.7], 0.02, 0x5a606c);
  P(k, v, G.cyl(0.25, 0.2, 0.3, 10), 0x5a606c, 0, 1.8, 0); const fl = P(k, v, G.cone(0.2, 0.7, 8), glow(k, 0xffa020), 0, 2.3, 0); fl.name = 'flame';
  for (let i = 0; i < 3; i++) P(k, v, G.sph(0.12, 8, 6), 0xc8a070, 0.62, 0.6 - i * 0.18, -0.3 + i * 0.3).scale.set(1, 1.3, 1);
  r.userData.seat = [0, 0.15, 0]; return r;
}

// ================================================================== 15 rocket
export function rocketModel(k, o = {}) {
  const c = o.c ?? 0xf6f3ea, a = o.a ?? 0xe8323c, d = o.d ?? 0x30343c, st = o.style || 'pod';
  const [r, v] = root([0, 0.9, 0]);
  const flame = (y, z = 0, rr = 0.3, L = 1.2, rot = PI) => { const f = P(k, v, G.cone(rr, L, 10), glow(k, 0xff7a2a), 0, y, z, rot); f.name = 'flame'; f.castShadow = false; return f; };
  if (st === 'jetpack') { for (const sx of [-1, 1]) { P(k, v, G.cap(0.16, 0.5), c, sx * 0.2, 1.1, -0.25); P(k, v, G.cone(0.14, 0.2, 10), a, sx * 0.2, 1.55, -0.25); } P(k, v, G.box(0.5, 0.5, 0.12), d, 0, 1.1, -0.12); flame(0.55, -0.25, 0.12, 0.6); r.userData.seat = [0, 0, 0]; return r; }
  if (st === 'sledge') { RB(k, v, 0.8, 0.45, 2.6, 0.15, a, 0, 0.35, 0); P(k, v, G.cone(0.4, 0.9, 12), a, 0, 0.35, 1.7, H); for (const sx of [-1, 1]) P(k, v, G.box(0.06, 0.06, 2.8), 0xc8d0dc, sx * 0.35, 0.03, 0); P(k, v, G.cyl(0.3, 0.36, 1.0, 14), c, 0, 0.55, -1.5, H); flame(0.55, -2.55, 0.28, 1.2, -H); seat(k, v, 0, 0.45, -0.2, d, 0.5); r.userData.seat = [0, 0.5, -0.2]; return r; }
  if (st === 'lander') { P(k, v, G.sph(0.8, 16, 12), c, 0, 1.5, 0).scale.set(1, 0.8, 1); P(k, v, G.sph(0.45, 12, 10), 0x7fd4ff, 0, 1.65, 0.45, 0, 0, 0, { transparent: true, opacity: 0.7 }); for (let i = 0; i < 4; i++) { const an = i / 4 * PI * 2 + PI / 4; tube(k, v, [Math.sin(an) * 0.5, 1.2, Math.cos(an) * 0.5], [Math.sin(an) * 1.1, 0.05, Math.cos(an) * 1.1], 0.05, d); P(k, v, G.cyl(0.18, 0.2, 0.06, 10), d, Math.sin(an) * 1.1, 0.03, Math.cos(an) * 1.1); }
    P(k, v, G.cyl(0.3, 0.4, 0.4, 12), d, 0, 0.8, 0); flame(0.4, 0, 0.3, 0.9); r.userData.seat = [0, 1.3, 0]; return r; }
  if (st === 'hopper') { P(k, v, G.sph(0.6, 16, 12), c, 0, 0.9, 0); P(k, v, G.tor(0.6, 0.08, 6, 20), a, 0, 0.9, 0, H); const sp = P(k, v, G.cyl(0.25, 0.3, 0.5, 12), d, 0, 0.25, 0); for (let i = 0; i < 4; i++) P(k, v, G.tor(0.22, 0.04, 6, 14), 0xc8d0dc, 0, 0.1 + i * 0.1, 0, H); for (const sx of [-1, 1]) P(k, v, G.sph(0.14, 10, 8), glow(k, 0xffe066), sx * 0.35, 1.3, 0.35); r.userData.seat = [0, 1.4, 0]; return r; }
  // pod / firework: upright cone rocket
  const fw = st === 'firework'; const R = fw ? 0.45 : 0.75, Hh = fw ? 2.2 : 2.6;
  P(k, v, G.cyl(R, R, Hh, 16), fw ? a : c, 0, 0.4 + Hh / 2, 0); P(k, v, G.cone(R, R * 2, 16), fw ? 0xffd23f : a, 0, 0.4 + Hh + R, 0);
  for (let i = 0; i < 4; i++) { const an = i / 4 * PI * 2; const fin = P(k, v, G.box(0.06, 0.9, 0.6), fw ? 0xffd23f : a, Math.sin(an) * R, 0.65, Math.cos(an) * R); fin.rotation.y = an; }
  if (fw) { for (let i = 0; i < 6; i++) P(k, v, G.box(R * 2.02, 0.08, R * 0.3), 0xffffff, 0, 0.8 + i * 0.32, 0, 0, i * 0.5); P(k, v, G.cyl(0.02, 0.02, 0.6, 6), 0x6a3a1a, 0, 0.2, -0.2, 0.4); }
  else { P(k, v, G.sph(0.32, 12, 10), 0x7fd4ff, 0, 2.2, R - 0.05, 0, 0, 0, { transparent: true, opacity: 0.7 }); for (let i = 0; i < 4; i++) { const an = i / 4 * PI * 2 + PI / 4; const pt = grp(v, 'petal' + i, Math.sin(an) * R, 2.4, Math.cos(an) * R); P(k, pt, G.box(0.4, 0.6, 0.04), d, 0, 0, 0, 0, an, 0); } }
  P(k, v, G.cyl(R * 0.6, R * 0.8, 0.4, 14), d, 0, 0.2, 0); flame(-0.25, 0, R * 0.55, 1.2);
  r.userData.seat = fw ? [0, 1.6, 0.5] : [0, 1.5, 0]; return r;
}

export const BUILDERS = { kart: kartModel, bike: bikeModel, buggy: buggyModel, hover: hoverModel, boat: boatModel, sub: subModel, plane: planeModel, heli: heliModel, glider: gliderModel, tank: tankModel, mech: mechModel, rail: railModel, sled: sledModel, airship: airshipModel, rocket: rocketModel };

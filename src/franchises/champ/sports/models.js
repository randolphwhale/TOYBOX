// champ sports league: the static models of the three minigame stations (shared by the palette parts in league.js and by the
// minigame views in views.js, so the match is drawn exactly on the table / pitch / sheet the maker placed). Light: no game code.
// Local frames (part space, metres): Air Puck table centred on the origin, the player's end at -Z; Spot Kick: the penalty spot at
// the origin, the goal mouth at +Z; Stone Slide: the hack at the origin, the house down +Z.
import * as THREE from 'three';
import { C } from '../models.js';

export const AP = { k: 2.6, top: 1.0, W: 1.1, L: 2.0, GOAL: 0.36 }; // table metres x k = world metres
export const SK = { k: 0.82, GW: 7.32, GH: 2.44, DIST: 11 };
export const CU = { k: 0.75, W: 4.4, HOG: 21.9, TEE: 28.3, BACK: 30.13, HOUSE: 1.83, R: 0.145 };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const flat = (kit, geo, c, o) => { const m = kit.mesh(geo, c, o); m.castShadow = false; m.receiveShadow = true; return m; };
const ringMesh = (kit, r0, r1, c, y) => { const m = flat(kit, new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2), c, { side: THREE.DoubleSide }); m.position.y = y; return m; };
const lineMesh = (kit, w, d, c, y, x = 0, z = 0) => { const m = flat(kit, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c); m.position.set(x, y, z); return m; };

// ------------------------------------------------------------------ Air Puck table
export function airTableMesh(kit) {
  const g = kit.group(), k = AP.k, W = AP.W * k, L = AP.L * k, top = AP.top, rail = 0.14;
  g.add(at(kit.roundedBox(W + 0.5, top - 0.1, L + 0.5, 0.12, C.navy), 0, 0, 0));
  g.add(at(kit.box(W, 0.06, L, 0xeaf6ff), 0, top - 0.08, 0)); // the air surface
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const d = kit.cyl(0.02, 0.02, 0.005, 0xb8d4ec, 6); d.position.set((j - 1.5) * W / 4, top - 0.02, (i - 4) * L / 9); d.castShadow = false; g.add(d); } // air holes
  g.add(lineMesh(kit, W, 0.05, C.track, top - 0.015)); g.add(ringMesh(kit, 0.4, 0.46, C.track, top - 0.014));
  for (const s of [-1, 1]) { g.add(ringMesh(kit, AP.GOAL * k * 0.5 + 0.2, AP.GOAL * k * 0.5 + 0.26, s < 0 ? C.track : C.foam, top - 0.014)); g.children[g.children.length - 1].position.z = s * L / 2; }
  for (const s of [-1, 1]) { // side rails (padded) and end walls with the goal slots
    g.add(at(kit.roundedBox(rail, 0.2, L + rail * 2, 0.05, C.gold), s * (W / 2 + rail / 2), top - 0.1, 0));
    const gw = AP.GOAL * k, seg = (W - gw) / 2;
    for (const t of [-1, 1]) g.add(at(kit.roundedBox(seg, 0.2, rail, 0.05, C.gold), t * (gw / 2 + seg / 2), top - 0.1, s * (L / 2 + rail / 2)));
    const slot = kit.box(gw, 0.12, rail * 1.2, 0x14182e); slot.position.set(0, top - 0.18, s * (L / 2 + rail / 2)); g.add(slot);
    const sc = kit.roundedBox(1.2, 0.5, 0.12, 0.06, 0x14182e); sc.position.set(0, top - 0.6, s * (L / 2 + 0.3)); g.add(sc); // score box
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(kit.cyl(0.13, 0.13, 0.12, C.black, 10), sx * (W / 2 + 0.1), 0, sz * (L / 2 + 0.1)));
  return g;
}
// ------------------------------------------------------------------ Spot Kick pitch (spot at the origin, goal at +Z)
export function pitchMesh(kit) {
  const g = kit.group(), k = SK.k, GW = SK.GW * k, GH = SK.GH * k, Z = SK.DIST * k, post = 0.1;
  g.add(at(kit.box(16, 0.2, 17, C.turf), 0, -0.2, Z - 6.5));
  for (let i = 0; i < 6; i++) g.add(lineMesh(kit, 16, 1.4, C.turfDark, 0.002, 0, Z - 14 + i * 2.8 + 0.7));
  g.add(lineMesh(kit, 16, 0.1, C.chalk, 0.004, 0, Z)); // goal line
  const bw = 40.3 * k * 0.5, bd = 16.5 * k * 0.55; // a shortened penalty box
  g.add(lineMesh(kit, bw, 0.1, C.chalk, 0.004, 0, Z - bd)); for (const s of [-1, 1]) g.add(lineMesh(kit, 0.1, bd, C.chalk, 0.004, s * bw / 2, Z - bd / 2));
  g.add(lineMesh(kit, GW + 4, 0.1, C.chalk, 0.004, 0, Z - 3.6)); for (const s of [-1, 1]) g.add(lineMesh(kit, 0.1, 3.6, C.chalk, 0.004, s * (GW / 2 + 2), Z - 1.8));
  const spot = flat(kit, new THREE.CircleGeometry(0.14, 16).rotateX(-Math.PI / 2), C.chalk); spot.position.y = 0.005; g.add(spot);
  for (const s of [-1, 1]) g.add(at(kit.cyl(post, post, GH, C.chalk, 10), s * GW / 2, 0, Z));
  const bar = kit.cyl(post, post, GW + post * 2, C.chalk, 10); bar.geometry.translate(0, -(GW + post * 2) / 2, 0); bar.rotation.z = Math.PI / 2; bar.position.set(0, GH, Z); g.add(bar);
  const netM = kit.mat(0xffffff, { transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH, 12, 5), netM); back.position.set(0, GH / 2, Z + 1.6); g.add(back);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(GW, 1.6), netM); roof.rotation.x = Math.PI / 2; roof.position.set(0, GH, Z + 0.8); g.add(roof);
  for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(1.6, GH), netM); side.rotation.y = Math.PI / 2; side.position.set(s * GW / 2, GH / 2, Z + 0.8); g.add(side); }
  for (const m of [back, roof]) m.castShadow = false;
  return g;
}
// ------------------------------------------------------------------ Stone Slide sheet (hack at the origin, house down +Z)
export function sheetMesh(kit) {
  const g = kit.group(), k = CU.k, W = CU.W * k, Lz = (CU.BACK + 1.4) * k, T = CU.TEE * k;
  g.add(at(kit.box(W + 0.4, 0.16, Lz + 2, 0xbad8ec), 0, -0.16, Lz / 2 - 1.2));
  g.add(at(kit.box(W, 0.02, Lz + 1.6, C.ice), 0, -0.02, Lz / 2 - 1.1));
  for (const s of [-1, 1]) g.add(at(kit.box(0.14, 0.18, Lz + 2, C.foam), s * (W / 2 + 0.13), -0.05, Lz / 2 - 1.2));
  const H = CU.HOUSE * k; [[H, C.foam], [H * 0.66, C.chalk], [H * 0.33, C.track], [0.1, C.chalk]].forEach(([r, c], i) => { const m = flat(kit, new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), c); m.position.set(0, 0.002 + i * 0.002, T); g.add(m); });
  g.add(lineMesh(kit, W, 0.06, C.track, 0.012, 0, CU.HOG * k)); g.add(lineMesh(kit, W, 0.04, C.navy, 0.012, 0, T)); g.add(lineMesh(kit, W, 0.04, C.navy, 0.012, 0, CU.BACK * k));
  g.add(lineMesh(kit, 0.04, Lz, C.navy, 0.011, 0, Lz / 2 - 0.5));
  const hack = kit.roundedBox(0.5, 0.06, 0.3, 0.03, C.black); hack.position.set(0, 0, -0.35); g.add(hack);
  return g;
}
// a curling stone (granite body, band, handle in the team colour), bottom at y = 0, radius r
export function stoneMesh(kit, r, team) {
  const g = kit.group(); const body = kit.cyl(r * 0.92, r, r * 0.75, 0x7a7f8a, 18); g.add(body);
  const band = kit.cyl(r * 1.01, r * 1.01, r * 0.14, 0x4a4e58, 18); band.position.y = r * 0.3; g.add(band);
  const cap = kit.cyl(r * 0.7, r * 0.85, r * 0.1, team === 'player' ? C.track : C.foam, 16); cap.position.y = r * 0.75; g.add(cap);
  const h = kit.roundedBox(r * 0.25, r * 0.3, r * 1.1, r * 0.1, team === 'player' ? C.track : C.foam); h.position.set(0, r * 0.85, -r * 0.1); g.add(h);
  return g;
}
// a toy athlete stand-in for the minigames (keeper / kicker / sweeper); bottom at 0, faces +Z
export function figure(kit, h, body, trim, o = {}) {
  const g = kit.group(); const b = kit.roundedBox(h * 0.42, h * 0.45, h * 0.28, h * 0.08, body); b.position.y = h * 0.32; g.add(b);
  for (const sx of [-1, 1]) { const l = kit.cyl(h * 0.06, h * 0.06, h * 0.34, o.legs ?? C.navy, 8); l.position.set(sx * h * 0.1, 0, 0); g.add(l); }
  const head = kit.sphere(h * 0.15, C.skin); head.position.y = h * 0.76; g.add(head);
  const band = kit.cyl(h * 0.155, h * 0.155, h * 0.05, trim, 12); band.position.y = h * 0.92; g.add(band);
  const arms = kit.group(); arms.name = 'arms'; arms.position.y = h * 0.7; g.add(arms);
  for (const sx of [-1, 1]) { const a = kit.cyl(h * 0.05, h * 0.05, h * 0.36, body, 8); a.geometry.translate(0, -h * 0.18, 0); a.position.set(sx * h * 0.26, 0, 0); a.rotation.z = sx * 0.25; arms.add(a); const gl = kit.sphere(h * 0.08, o.gloves ?? trim); gl.position.set(sx * h * 0.32, -h * 0.4, 0); arms.add(gl); }
  return g;
}

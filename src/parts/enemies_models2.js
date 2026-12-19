// Stream C. Procedural models for the second wave of original enemies (same rig layout as enemies_models.js:
// root > base (squash) > spin (mid-height pivot) > inner). Front = +Z, origin at bottom-centre.
import * as THREE from 'three';
import { makeRig, M, ball, dome, cylC, coneC, torusC, at, sc, bigEyes, cheeks, alertMark, dizzyStars } from './enemies_models.js';

const TAU = Math.PI * 2;
const UPV = new THREE.Vector3(0, 1, 0);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// spikes distributed on a sphere (fibonacci), optional face gap toward +Z
function spikeBall(kit, R, n, len, col, faceGap = true, seg = 6) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2; const rad = Math.sqrt(Math.max(0, 1 - y * y)); const a = i * 2.399963;
    const dir = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad).normalize();
    if (faceGap && dir.z > 0.6 && Math.abs(dir.y) < 0.5) continue;
    const s = coneC(kit, len * 0.32, len, col, seg); s.position.copy(dir).multiplyScalar(R + len * 0.35); s.quaternion.setFromUnitVectors(UPV, dir); g.add(s);
  }
  return g;
}

// ---------- 16. Poffer: pufferfish balloon (inflates into a spiky ball) ----------
export function buildPoffer(kit) {
  const r = makeRig(kit, 0.9); const I = r.inner;
  const puff = new THREE.Group(); puff.position.y = 0.45; // scales up when inflated (centre stays put)
  puff.add(sc(ball(kit, 0.42, 0xffc94d, undefined, 20), 1, 0.95, 1.08));
  puff.add(sc(at(ball(kit, 0.32, 0xfff4d6, undefined, 16), 0, -0.12, 0.14), 1, 0.8, 0.9));
  for (const [x, y, z] of [[0.2, 0.22, -0.2], [-0.18, 0.28, -0.12], [0.05, 0.36, -0.05], [-0.28, 0.05, -0.22], [0.3, -0.02, -0.12]]) puff.add(sc(at(ball(kit, 0.06, 0xff9a2e, undefined, 8), x, y, z), 1, 1, 0.4));
  const spikes = spikeBall(kit, 0.4, 26, 0.2, 0xfff6d0, true); spikes.scale.setScalar(0.35); puff.add(spikes);
  const lips = at(torusC(kit, 0.07, 0.04, 0xff7ab8, undefined, 14), 0, -0.04, 0.44);
  const eyes = at(bigEyes(kit, 0.13, 0.17), 0, 0.12, 0.36);
  const ch = at(cheeks(kit, 0.28, 0.06), 0, -0.02, 0.38);
  const tail = new THREE.Group(); tail.position.set(0, 0, -0.44);
  tail.add(sc(at(coneC(kit, 0.2, 0.28, 0xff9a2e, 4), 0, 0, -0.1, -Math.PI / 2, 0, 0), 0.25, 1, 1));
  const fins = [-1, 1].map((sx) => { const f = new THREE.Group(); f.position.set(sx * 0.4, 0, 0.05); f.add(sc(at(ball(kit, 0.12, 0xff9a2e, undefined, 8), sx * 0.06, 0, -0.04), 0.3, 0.7, 1.2)); return f; });
  const top = sc(at(coneC(kit, 0.14, 0.22, 0xff9a2e, 4), 0, 0.44, -0.08, -0.3, 0, 0), 0.25, 1, 1);
  puff.add(lips, eyes, ch, tail, ...fins, top);
  I.add(puff);
  Object.assign(r, { puff, spikes, eyes, lips, tail, fins });
  r.alert = alertMark(kit, 1.2); r.root.add(r.alert);
  return r.root;
}

// ---------- 17. Stackle: totem of stacked carved blocks; each stomp knocks one off ----------
const TOTEM_COLS = [0xff7a5c, 0x52b4ff, 0x7bd46a, 0xffc94d, 0xb07cff];
export const TOTEM_SEG_H = 0.62, TOTEM_HEAD_H = 0.78;
export function totemSegment(kit, i) {
  const g = new THREE.Group(); const c = TOTEM_COLS[i % TOTEM_COLS.length];
  g.add(at(kit.roundedBox(0.92, TOTEM_SEG_H - 0.04, 0.92, 0.1, c), 0, 0.02, 0));
  g.add(at(kit.box(0.96, 0.08, 0.96, 0x5b3a1e), 0, 0.0, 0));
  // carved grumpy face
  for (const sx of [-1, 1]) {
    g.add(at(kit.box(0.2, 0.08, 0.05, 0x3a2414), sx * 0.2, 0.38, 0.46, 0, 0, sx * 0.25));
    g.add(at(sc(ball(kit, 0.07, 0xffffff, undefined, 8), 1, 1, 0.4), sx * 0.2, 0.27, 0.46));
    g.add(at(sc(ball(kit, 0.035, 0x221a2e, undefined, 6), 1, 1, 0.5), sx * 0.2, 0.27, 0.49));
  }
  g.add(at(kit.box(0.4, 0.08, 0.05, 0x3a2414), 0, 0.12, 0.46));
  for (const sx of [-1, 1]) g.add(at(kit.box(0.08, 0.16, 0.05, 0xffffff), sx * 0.12, 0.08, 0.47));
  for (const sx of [-1, 1]) g.add(at(sc(ball(kit, 0.12, c, undefined, 8), 0.5, 1, 1), sx * 0.48, 0.3, 0));
  return g;
}
export function buildStackle(kit, part) {
  const n = Math.max(0, Math.min(5, Math.round(num(part?.props?.segments, 3))));
  const H = n * TOTEM_SEG_H + TOTEM_HEAD_H;
  const r = makeRig(kit, H); const I = r.inner;
  const segs = [];
  for (let i = 0; i < n; i++) { const s = totemSegment(kit, i); s.position.y = i * TOTEM_SEG_H; segs.push(s); I.add(s); }
  const head = new THREE.Group(); head.position.y = n * TOTEM_SEG_H;
  head.add(at(kit.roundedBox(0.86, TOTEM_HEAD_H - 0.1, 0.86, 0.2, 0xfff1d6), 0, 0, 0));
  head.add(at(bigEyes(kit, 0.14, 0.18), 0, 0.42, 0.42));
  head.add(at(cheeks(kit, 0.3, 0.06), 0, 0.27, 0.43));
  head.add(sc(at(ball(kit, 0.07, 0x3a1030, undefined, 8), 0, 0.2, 0.43), 1.4, 0.8, 0.5));
  const crown = new THREE.Group(); crown.position.y = TOTEM_HEAD_H - 0.12;
  const fc = [0xff4d4d, 0xffd23f, 0x52d06a, 0x4d8dff, 0xff7ab8];
  for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; crown.add(sc(at(ball(kit, 0.13, fc[i], undefined, 8), Math.sin(a) * 0.3, 0.2 + Math.cos(a) * 0.12, -0.12, 0, 0, -a), 0.35, 1.3, 0.2)); }
  head.add(crown);
  const feet = [-1, 1].map((sx) => sc(at(ball(kit, 0.16, 0x8a5a2e, undefined, 10), sx * 0.26, 0.05, 0.12), 1, 0.55, 1.3));
  I.add(head, ...feet);
  Object.assign(r, { segs, head, crown, feet, eyes: head.children[1] });
  r.alert = alertMark(kit, H + 0.45); r.root.add(r.alert);
  return r.root;
}

// ---------- 18. Nimbo: storm-cloud rider that drops spiky seeds ----------
export function buildNimbo(kit) {
  const r = makeRig(kit, 1.5); const I = r.inner;
  const cloud = new THREE.Group(); cloud.position.y = 0.38;
  const puffs = [[0, 0.1, 0, 0.46], [0.5, 0.02, 0.08, 0.36], [-0.5, 0.02, -0.04, 0.38], [0.22, 0.26, -0.18, 0.32], [-0.24, 0.24, 0.16, 0.3], [0.82, -0.04, 0, 0.24], [-0.82, -0.04, 0.04, 0.24], [0, -0.06, 0.34, 0.3], [0, -0.04, -0.36, 0.3]];
  for (const [x, y, z, s] of puffs) cloud.add(sc(at(M(kit, new THREE.IcosahedronGeometry(s, 2), 0xeef2ff), x, y, z), 1, 0.82, 1));
  const belly = new THREE.Group(); // darkens before a drop
  for (const [x, z, s] of [[0, 0, 0.42], [0.42, 0.06, 0.3], [-0.42, -0.03, 0.3]]) belly.add(sc(at(M(kit, new THREE.IcosahedronGeometry(s, 2), 0x9aa6c8), x, -0.14, z), 1, 0.5, 1));
  cloud.add(belly);
  const ceyes = at(bigEyes(kit, 0.11, 0.16, { angry: true, browCol: 0x5d6673 }), 0, 0.1, 0.46); cloud.add(ceyes);
  // rider: little acorn-capped imp with a seed sack
  const rider = new THREE.Group(); rider.position.set(0, 0.82, -0.05); rider.scale.setScalar(1.55);
  rider.add(sc(at(ball(kit, 0.2, 0x7bd46a, undefined, 14), 0, 0.16, 0), 1, 1.05, 1));
  rider.add(sc(at(dome(kit, 0.22, 0x8a5a2e), 0, 0.26, 0), 1, 0.8, 1));
  rider.add(at(cylC(kit, 0.02, 0.03, 0.1, 0x5b3a1e, 6), 0, 0.46, 0));
  const reyes = at(bigEyes(kit, 0.07, 0.08, { angry: true, browCol: 0x2a3a1a }), 0, 0.18, 0.17); rider.add(reyes);
  const sack = new THREE.Group(); sack.position.set(0.26, 0.12, 0.05);
  sack.add(sc(ball(kit, 0.14, 0xd9b77e, undefined, 10), 1, 1.1, 1));
  sack.add(at(cylC(kit, 0.04, 0.06, 0.06, 0xb08850, 8), 0, 0.15, 0));
  for (let i = 0; i < 3; i++) sack.add(at(coneC(kit, 0.025, 0.07, 0x4a7a2a, 5), Math.cos(i * 2.1) * 0.06, 0.2, Math.sin(i * 2.1) * 0.06));
  rider.add(sack);
  I.add(cloud, rider);
  Object.assign(r, { cloud, belly, rider, sack, eyes: reyes, ceyes });
  r.alert = alertMark(kit, 1.85); r.root.add(r.alert);
  return r.root;
}

// ---------- 19. Rangler: boomerang-throwing armadillo sentry ----------
export function boomerangMesh(kit, s = 1) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.rotation.y = sx * 0.6;
    arm.add(at(kit.roundedBox(0.14 * s, 0.06 * s, 0.5 * s, 0.03 * s, 0xffb347), 0, -0.03 * s, 0.22 * s));
    arm.add(at(kit.box(0.15 * s, 0.065 * s, 0.1 * s, 0xff4d4d), 0, -0.032 * s, 0.42 * s));
    g.add(arm);
  }
  g.add(at(cylC(kit, 0.09 * s, 0.09 * s, 0.07 * s, 0xffb347, 10), 0, 0, 0));
  return g;
}
export function buildRangler(kit) {
  const r = makeRig(kit, 1.2); const I = r.inner;
  const body = sc(at(ball(kit, 0.44, 0xffe0b0, undefined, 18), 0, 0.55, 0.02), 1, 1.05, 0.95);
  const shell = new THREE.Group(); shell.position.set(0, 0.6, -0.08);
  shell.add(sc(at(dome(kit, 0.47, 0x2ec4b6), 0, 0, -0.02, -Math.PI / 2, 0, 0), 1.02, 1.0, 1.05));
  for (let i = 0; i < 4; i++) { const dz = -0.08 - i * 0.11; const R = Math.sqrt(Math.max(0.01, 0.47 * 0.47 - (dz + 0.02) * (dz + 0.02))) + 0.025; shell.add(at(torusC(kit, R, 0.045, i % 2 ? 0x8ff0e4 : 0x1d8f84, undefined, 18, Math.PI * 1.25), 0, 0, dz, 0, 0, -Math.PI * 0.125)); }
  const head = new THREE.Group(); head.position.set(0, 0.92, 0.12);
  head.add(sc(ball(kit, 0.27, 0xffe0b0, undefined, 16), 1, 0.95, 1));
  head.add(sc(at(ball(kit, 0.1, 0xff9ab8, undefined, 10), 0, -0.04, 0.27), 1.2, 0.9, 0.8));
  for (const sx of [-1, 1]) head.add(sc(at(ball(kit, 0.1, 0xffc6a0, undefined, 10), sx * 0.22, 0.2, -0.02), 0.6, 1.2, 0.5));
  const band = at(torusC(kit, 0.26, 0.04, 0xff4d4d), 0, 0.1, 0, Math.PI / 2 - 0.15, 0, 0); head.add(band);
  const knot = at(sc(ball(kit, 0.06, 0xff4d4d, undefined, 8), 1, 1, 1.4), 0, 0.12, -0.27); head.add(knot);
  const eyes = at(bigEyes(kit, 0.1, 0.11, { angry: true, browCol: 0x5a3a1a }), 0, 0.04, 0.22); head.add(eyes);
  const arm = new THREE.Group(); arm.position.set(0.4, 0.72, 0.05); // throwing arm (pivot at shoulder)
  arm.add(at(cylC(kit, 0.07, 0.08, 0.36, 0xffe0b0, 8), 0, 0.16, 0));
  const held = boomerangMesh(kit, 0.9); held.position.set(0, 0.38, 0); held.rotation.set(Math.PI / 2, 0, 0); arm.add(held);
  const arm2 = at(sc(ball(kit, 0.09, 0xffe0b0, undefined, 8), 1, 1.6, 1), -0.42, 0.6, 0.08, 0, 0, -0.3);
  const feet = [-1, 1].map((sx) => sc(at(ball(kit, 0.13, 0xc98a4b, undefined, 10), sx * 0.2, 0.06, 0.08), 1, 0.6, 1.4));
  const tail = at(coneC(kit, 0.08, 0.3, 0x23a094, 8), 0, 0.2, -0.45, -1.9, 0, 0);
  I.add(body, shell, head, arm, arm2, ...feet, tail);
  Object.assign(r, { body, head, arm, held, eyes, feet, shell });
  r.alert = alertMark(kit, 1.55); r.root.add(r.alert);
  return r.root;
}

// ---------- 20. Gulpcoin: a coin with teeth ----------
function halfDisc(kit, R, depth, top, col, o) {
  const g = new THREE.CylinderGeometry(R, R, depth, 24, 1, false, top ? Math.PI / 2 : -Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2);
  return M(kit, g, col, o);
}
export function buildGulpcoin(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  const coin = new THREE.Group(); coin.position.y = 0.5; // spins while disguised
  const R = 0.42, D = 0.1;
  const gold = { emissive: 0x553300 };
  const jawTop = new THREE.Group(); const jawBot = new THREE.Group();
  jawTop.add(halfDisc(kit, R, D, true, 0xffc61a, gold), halfDisc(kit, R * 0.68, D * 1.25, true, 0xffe27a, { emissive: 0x664400 }));
  jawBot.add(halfDisc(kit, R, D, false, 0xffc61a, gold), halfDisc(kit, R * 0.68, D * 1.25, false, 0xffe27a, { emissive: 0x664400 }));
  jawTop.add(at(kit.box(R * 0.16, R * 0.4, D * 1.5, 0xf0a800, { emissive: 0x442200 }), 0, 0.0, 0));
  jawBot.add(at(kit.box(R * 0.16, R * 0.4, D * 1.5, 0xf0a800, { emissive: 0x442200 }), 0, -R * 0.4, 0));
  const teethT = new THREE.Group(); const teethB = new THREE.Group();
  for (let i = 0; i < 6; i++) { const x = -0.3 + i * 0.12; teethT.add(at(coneC(kit, 0.035, 0.1, 0xffffff, 5), x, -0.04, 0, Math.PI, 0, 0)); teethB.add(at(coneC(kit, 0.035, 0.1, 0xffffff, 5), x + 0.06, 0.04, 0)); }
  jawTop.add(teethT); jawBot.add(teethB); teethT.visible = teethB.visible = false;
  const tongue = sc(at(ball(kit, 0.12, 0xff5a7a, undefined, 10), 0, 0.02, 0.02), 1.6, 0.35, 0.6); tongue.visible = false;
  const eyes = at(bigEyes(kit, 0.09, 0.12, { angry: true, browCol: 0x7a4a00 }), 0, 0.22, 0.07); eyes.visible = false; jawTop.add(eyes);
  const shine = at(sc(ball(kit, 0.05, 0xffffff, { emissive: 0xffffff }, 8), 1, 1.6, 0.4), -0.18, 0.2, 0.07); jawTop.add(shine);
  coin.add(jawTop, jawBot, tongue);
  const feet = [-1, 1].map((sx) => { const f = sc(at(ball(kit, 0.08, 0xffc61a, gold, 8), sx * 0.14, 0.04, 0), 1, 0.6, 1.4); f.visible = false; return f; });
  I.add(coin, ...feet);
  Object.assign(r, { coin, jawTop, jawBot, teethT, teethB, tongue, eyes, feet, shine });
  r.alert = alertMark(kit, 1.25); r.root.add(r.alert);
  return r.root;
}

// ---------- 21. Magnetle: beetle with a giant horseshoe magnet ----------
export function buildMagnetle(kit) {
  const r = makeRig(kit, 1.2); const I = r.inner;
  const body = sc(at(ball(kit, 0.45, 0x3a3f7a, undefined, 18), 0, 0.42, -0.05), 1, 0.72, 1.2);
  const stripe = sc(at(ball(kit, 0.46, 0x5560c0, undefined, 18), 0, 0.44, -0.05), 0.15, 0.74, 1.21);
  const head = new THREE.Group(); head.position.set(0, 0.4, 0.52);
  head.add(sc(ball(kit, 0.22, 0x2a2e5a, undefined, 14), 1.1, 0.9, 0.9));
  const eyes = at(bigEyes(kit, 0.1, 0.11), 0, 0.06, 0.14); head.add(eyes);
  for (const sx of [-1, 1]) { const a = new THREE.Group(); a.position.set(sx * 0.1, 0.16, 0.08); a.add(at(cylC(kit, 0.015, 0.015, 0.22, 0x2a2e5a, 5), 0, 0.1, 0, 0.4, 0, sx * -0.3)); a.add(at(ball(kit, 0.04, 0xff4d4d, undefined, 6), sx * 0.03, 0.2, 0.08)); head.add(a); }
  const magnet = new THREE.Group(); magnet.position.set(0, 0.72, -0.1);
  magnet.add(at(torusC(kit, 0.32, 0.12, 0xff3b3b, undefined, 20, Math.PI), 0, 0.2, 0, 0, 0, 0));
  for (const sx of [-1, 1]) { magnet.add(at(cylC(kit, 0.12, 0.12, 0.2, 0xff3b3b, 12), sx * 0.32, 0.1, 0)); magnet.add(at(cylC(kit, 0.125, 0.125, 0.16, 0xdfe6f0, 12), sx * 0.32, -0.06, 0)); }
  const field = new THREE.Group(); field.visible = false; field.position.y = 0.3; // pulsing rings while pulling
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 48), kit.glow(0xff66cc, { opacity: 0.6 })); t.rotation.x = Math.PI / 2; t.userData.k = i / 3; field.add(t); }
  const legs = [];
  for (const sx of [-1, 1]) for (const z of [-0.3, 0, 0.3]) { const l = new THREE.Group(); l.position.set(sx * 0.4, 0.22, z); l.add(at(cylC(kit, 0.03, 0.025, 0.28, 0x1b1f3a, 5), sx * 0.08, -0.08, 0, 0, 0, sx * 0.9)); legs.push(l); }
  I.add(body, stripe, head, magnet, ...legs);
  r.root.add(field);
  Object.assign(r, { body, head, eyes, magnet, field, legs });
  r.alert = alertMark(kit, 1.55); r.root.add(r.alert);
  return r.root;
}

// ---------- 22. Clanksworth: clockwork knight (weak spot: the wind-up key on its back) ----------
export function buildKnight(kit) {
  const r = makeRig(kit, 1.5); const I = r.inner;
  const steel = 0xc4cbd6, dark = 0x7d8796;
  const body = sc(at(ball(kit, 0.42, steel, undefined, 18), 0, 0.62, 0), 1, 1.05, 0.9);
  const belt = at(torusC(kit, 0.4, 0.05, 0xffc61a), 0, 0.5, 0, Math.PI / 2, 0, 0);
  const helmet = new THREE.Group(); helmet.position.y = 1.06;
  helmet.add(sc(ball(kit, 0.3, steel, undefined, 16), 1, 1.05, 1));
  helmet.add(at(kit.box(0.42, 0.06, 0.1, 0x1b1530), 0, 0.03, 0.27));
  const eyes = new THREE.Group(); eyes.position.set(0, 0.04, 0.3);
  for (const sx of [-1, 1]) eyes.add(at(sc(ball(kit, 0.04, 0xfff27a, { emissive: 0xffcc00 }, 8), 1.4, 0.8, 0.5), sx * 0.09, 0, 0));
  helmet.add(eyes);
  const plume = new THREE.Group(); plume.position.y = 0.28;
  for (let i = 0; i < 4; i++) plume.add(sc(at(ball(kit, 0.1, 0xff4d4d, undefined, 8), 0, 0.06 + i * 0.03, 0.05 - i * 0.11), 0.6, 1, 1.2));
  helmet.add(plume);
  const shield = new THREE.Group(); shield.position.set(0.05, 0.66, 0.42);
  shield.add(sc(at(cylC(kit, 0.36, 0.36, 0.08, 0x4d8dff, 20), 0, 0, 0, Math.PI / 2, 0, 0), 1, 1, 1.2));
  shield.add(at(torusC(kit, 0.36, 0.04, 0xffc61a), 0, 0, 0.0));
  shield.add(at(sc(M(kit, new THREE.OctahedronGeometry(0.14), 0xffd23f, { emissive: 0x553300 }), 1, 1.2, 0.35), 0, 0, 0.05));
  const sword = new THREE.Group(); sword.position.set(-0.44, 0.6, 0.12);
  sword.add(at(kit.box(0.07, 0.55, 0.03, 0xe8eef6), 0, 0.12, 0));
  sword.add(at(kit.box(0.22, 0.05, 0.06, 0xffc61a), 0, 0.1, 0));
  sword.add(at(cylC(kit, 0.035, 0.035, 0.14, 0x8a5a2e, 6), 0, 0.02, 0));
  const key = new THREE.Group(); key.position.set(0, 0.7, -0.42); // wind-up key, the weak point
  const gold = { emissive: 0x664400 };
  key.add(at(cylC(kit, 0.05, 0.05, 0.3, 0xffc61a, 8, gold), 0, 0, -0.12, Math.PI / 2, 0, 0));
  key.add(at(cylC(kit, 0.12, 0.12, 0.05, 0xff7ab8, 12), 0, 0, 0.0, Math.PI / 2, 0, 0));
  const bow = new THREE.Group(); bow.position.z = -0.3;
  for (const sx of [-1, 1]) bow.add(at(torusC(kit, 0.13, 0.045, 0xffc61a, gold), sx * 0.16, 0, 0));
  key.add(bow);
  const legs = [-1, 1].map((sx) => { const l = new THREE.Group(); l.position.set(sx * 0.18, 0.3, 0); l.add(at(cylC(kit, 0.08, 0.09, 0.24, dark, 8), 0, -0.12, 0)); l.add(sc(at(ball(kit, 0.12, dark, undefined, 10), 0, -0.26, 0.05), 1, 0.6, 1.4)); return l; });
  I.add(body, belt, helmet, shield, sword, key, ...legs);
  Object.assign(r, { body, helmet, shield, sword, key, bow, legs, plume, eyes });
  r.alert = alertMark(kit, 1.85); r.root.add(r.alert);
  r.dizzy = dizzyStars(kit, 1.6, 0.35); r.root.add(r.dizzy);
  return r.root;
}

// ---------- 23. Sidesnap: sideways-scuttling crab with big claws ----------
export function buildCrab(kit) {
  const r = makeRig(kit, 0.85); const I = r.inner;
  const C = 0xff5a3c, C2 = 0xffa07a;
  const body = sc(at(ball(kit, 0.45, C, undefined, 20), 0, 0.42, 0), 1.3, 0.62, 0.9);
  const belly = sc(at(ball(kit, 0.38, C2, undefined, 16), 0, 0.36, 0.1), 1.2, 0.5, 0.8);
  for (const [x, z] of [[0.25, -0.15], [-0.3, -0.1], [0, -0.3], [0.1, 0.1]]) body.add(sc(at(ball(kit, 0.08, 0xff8a6a, undefined, 8), x / 1.3, 0.38, z / 0.9), 1, 0.4, 1));
  const stalks = [-1, 1].map((sx) => { const s = new THREE.Group(); s.position.set(sx * 0.16, 0.62, 0.22); s.add(at(cylC(kit, 0.03, 0.035, 0.2, C, 6), 0, 0.1, 0)); const e = at(sc(ball(kit, 0.09, 0xffffff, undefined, 10), 1, 1.1, 1), 0, 0.24, 0); s.add(e); s.add(at(sc(ball(kit, 0.045, 0x1b1530, undefined, 8), 1, 1.1, 0.6), 0, 0.25, 0.07)); return s; });
  const mouth = sc(at(ball(kit, 0.05, 0x5a1010, undefined, 8), 0, 0.36, 0.42), 1.6, 0.6, 0.4);
  const claws = [-1, 1].map((sx) => {
    const c = new THREE.Group(); c.position.set(sx * 0.55, 0.42, 0.2); // shoulder pivot
    c.add(at(cylC(kit, 0.06, 0.07, 0.3, C, 8), sx * 0.05, 0, 0.12, Math.PI / 2 - 0.3, 0, sx * 0.3));
    const hand = new THREE.Group(); hand.position.set(sx * 0.1, 0.06, 0.36);
    hand.add(sc(ball(kit, 0.17, C, undefined, 12), 1, 0.85, 1.2));
    const pin = new THREE.Group(); pin.position.set(0, 0.06, 0.12); pin.add(sc(at(ball(kit, 0.09, C, undefined, 10), 0, 0.03, 0.12), 0.8, 0.6, 1.6)); hand.add(pin);
    hand.add(sc(at(ball(kit, 0.08, C2, undefined, 8), 0, -0.06, 0.2), 0.8, 0.5, 1.4));
    c.add(hand); c.userData.hand = hand; c.userData.pin = pin; return c;
  });
  const legs = [];
  for (const sx of [-1, 1]) for (const z of [-0.22, 0, 0.18]) { const l = new THREE.Group(); l.position.set(sx * 0.45, 0.32, z); l.add(at(cylC(kit, 0.03, 0.02, 0.36, C, 5), sx * 0.12, -0.12, 0, 0, 0, sx * 0.85)); legs.push(l); }
  I.add(body, belly, ...stalks, mouth, ...claws, ...legs);
  Object.assign(r, { body, stalks, claws, legs });
  r.alert = alertMark(kit, 1.25); r.root.add(r.alert);
  return r.root;
}

// ---------- 24. Frostmaul: ice golem mini-boss ----------
export function buildFrostmaul(kit, part) {
  const hp = Math.max(1, Math.round(num(part?.props?.hp, 4)));
  const r = makeRig(kit, 3.0); const I = r.inner;
  const ice = 0x9fdcff, iceD = 0x6fb8e8, snow = 0xf4f8ff;
  const o = { emissive: 0x0a2a44 };
  const body = new THREE.Group(); body.position.y = 0.4;
  body.add(at(kit.roundedBox(1.9, 1.55, 1.4, 0.35, ice, o), 0, 0, 0));
  body.add(at(kit.roundedBox(1.95, 0.32, 1.45, 0.15, snow), 0, 1.4, 0));
  body.add(sc(at(ball(kit, 0.5, 0xd8f2ff, o, 14), 0, 0.6, 0.55), 1.2, 1, 0.4));
  for (const [x, y, z, s, rz] of [[0.95, 1.4, -0.1, 0.42, -0.5], [-0.95, 1.4, -0.1, 0.42, 0.5], [0.6, 1.6, -0.4, 0.3, -0.2], [-0.5, 1.65, -0.45, 0.32, 0.25], [0.1, 1.7, -0.6, 0.36, 0]]) body.add(at(coneC(kit, s * 0.45, s * 1.6, 0xc8f0ff, 5, { emissive: 0x2a6a9a }), x, y, z, -0.3, 0, rz));
  const head = new THREE.Group(); head.position.set(0, 2.0, 0.15);
  head.add(at(kit.roundedBox(1.0, 0.72, 0.9, 0.2, iceD, o), 0, 0, 0));
  head.add(at(kit.box(0.84, 0.12, 0.1, 0x1b3a5a), 0, 0.45, 0.42));
  const eyes = new THREE.Group(); eyes.position.set(0, 0.36, 0.46);
  for (const sx of [-1, 1]) eyes.add(at(sc(ball(kit, 0.12, 0x7ff3ff, { emissive: 0x33ccff }, 10), 1.4, 1, 0.5), sx * 0.24, 0, 0));
  head.add(eyes);
  head.add(at(kit.box(0.5, 0.08, 0.06, 0x1b3a5a), 0, 0.16, 0.45));
  const core = new THREE.Group(); core.position.y = 0.72; // weak point on the head (glows when exposed)
  core.add(M(kit, new THREE.OctahedronGeometry(0.28), 0xb3f4ff, { emissive: 0x1a5a7a }));
  core.add(sc(M(kit, new THREE.OctahedronGeometry(0.18), 0xffffff, { emissive: 0x3399cc }), 1, 1.4, 1));
  core.scale.set(1, 1.3, 1); head.add(core);
  const arms = [-1, 1].map((sx) => {
    const a = new THREE.Group(); a.position.set(sx * 1.2, 1.85, 0); // shoulder pivot
    a.add(at(kit.roundedBox(0.6, 0.6, 0.6, 0.15, ice, o), 0, -0.3, 0));
    a.add(at(kit.roundedBox(0.5, 0.65, 0.5, 0.12, iceD, o), 0, -0.9, 0.05));
    const fist = at(kit.roundedBox(0.75, 0.6, 0.75, 0.2, snow), 0, -1.45, 0.08); a.add(fist); a.userData.fist = fist;
    return a;
  });
  const feet = [-1, 1].map((sx) => at(kit.roundedBox(0.7, 0.45, 0.9, 0.15, iceD, o), sx * 0.55, 0, 0.1));
  const rock = new THREE.Group(); rock.position.y = 3.35; rock.visible = false; // ice boulder held overhead before a throw
  rock.add(M(kit, new THREE.IcosahedronGeometry(0.5, 0), 0xc8f0ff, { emissive: 0x2a6a9a }));
  I.add(body, head, ...arms, ...feet, rock);
  const pips = new THREE.Group(); pips.position.y = 3.55; const pipList = [];
  for (let i = 0; i < hp; i++) { const p = M(kit, new THREE.OctahedronGeometry(0.16), 0x7ff3ff, { emissive: 0x1a6a8a }); p.position.x = (i - (hp - 1) / 2) * 0.42; pipList.push(p); pips.add(p); }
  r.root.add(pips);
  Object.assign(r, { body, head, eyes, core, arms, feet, rock, pips, pipList });
  r.alert = alertMark(kit, 3.3); r.root.add(r.alert);
  r.dizzy = dizzyStars(kit, 3.25, 0.7); r.root.add(r.dizzy);
  return r.root;
}

// ---------- projectiles ----------
export function buildSpikeSeed(kit) {
  const r = makeRig(kit, 0.5); const I = r.inner;
  I.add(at(ball(kit, 0.2, 0x6a8a2a, undefined, 12), 0, 0.25, 0));
  const sp = spikeBall(kit, 0.18, 14, 0.14, 0xeef8c0, false, 5); sp.position.y = 0.25; I.add(sp);
  I.add(at(sc(ball(kit, 0.06, 0x7bd46a, undefined, 8), 1, 0.4, 1.6), 0, 0.46, 0));
  Object.assign(r, { spikes: sp });
  return r.root;
}
export function buildBoomerang(kit) {
  const r = makeRig(kit, 0.3); const I = r.inner;
  const b = boomerangMesh(kit, 1.15); b.position.y = 0.15; I.add(b);
  Object.assign(r, { boom: b });
  return r.root;
}
export function buildIceball(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  I.add(at(M(kit, new THREE.IcosahedronGeometry(0.5, 0), 0xc8f0ff, { emissive: 0x2a6a9a }), 0, 0.5, 0));
  I.add(at(M(kit, new THREE.IcosahedronGeometry(0.3, 0), 0xffffff, { emissive: 0x4488aa }), 0.12, 0.62, 0.2));
  return r.root;
}

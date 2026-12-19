// Stream C. Procedural, original enemy & projectile models. Each builder returns a Group (bottom-centre origin, front = +Z)
// with root.userData.rig = { root, base, spin, inner, ...named parts } used by the Actor classes for animation.
// Rig layout: root (placed by World) > base (squash, anchored at feet) > spin (pivot at mid-height) > inner (offset back down).
import * as THREE from 'three';

const TAU = Math.PI * 2;

// ---------- small helpers ----------
export function makeRig(kit, h) {
  const root = new THREE.Group(); const base = new THREE.Group(); const spin = new THREE.Group(); const inner = new THREE.Group();
  spin.position.y = h / 2; inner.position.y = -h / 2;
  root.add(base); base.add(spin); spin.add(inner);
  const rig = { root, base, spin, inner, h };
  root.userData.rig = rig;
  return rig;
}
export const M = (kit, geo, c, o) => kit.mesh(geo, c, o);
// centred primitives (kit's are bottom-anchored)
export function ball(kit, r, c, o, seg = 18) { return M(kit, new THREE.SphereGeometry(r, seg, Math.max(8, (seg * 0.7) | 0)), c, o); }
export function dome(kit, r, c, o) { return M(kit, new THREE.SphereGeometry(r, 20, 10, 0, TAU, 0, Math.PI / 2), c, o); }
export function cylC(kit, rt, rb, h, c, seg = 16, o) { return M(kit, new THREE.CylinderGeometry(rt, rb, h, seg), c, o); }
export function coneC(kit, r, h, c, seg = 12, o) { return M(kit, new THREE.ConeGeometry(r, h, seg), c, o); }
export function torusC(kit, R, r, c, o, seg = 24, arc = TAU) { return M(kit, new THREE.TorusGeometry(R, r, 8, seg, arc), c, o); }
export function at(obj, x, y, z, rx = 0, ry = 0, rz = 0) { obj.position.set(x, y, z); obj.rotation.set(rx, ry, rz); return obj; }
export function sc(obj, x, y = x, z = x) { obj.scale.set(x, y, z); return obj; }

// Big cute eyes with a sparkle highlight. Returns group (centred, facing +Z) with userData {pupils, lids}.
export function bigEyes(kit, size = 0.16, spacing = 0.18, opts = {}) {
  const g = new THREE.Group(); const pupils = []; const whites = [];
  const pupilCol = opts.pupil ?? 0x1b1530, whiteCol = opts.white ?? 0xffffff;
  for (const sx of [-1, 1]) {
    const e = new THREE.Group(); e.position.x = sx * spacing;
    const w = sc(ball(kit, size, whiteCol, opts.whiteOpts, 16), 0.85, 1.12, 0.55);
    const p = new THREE.Group(); p.position.z = size * 0.32;
    const pd = sc(ball(kit, size * (opts.pupilScale ?? 0.58), pupilCol, opts.pupilOpts, 14), 1, 1.1, 0.5);
    p.add(pd);
    if (!opts.noShine) { const hl = at(ball(kit, size * 0.17, 0xffffff, undefined, 8), size * 0.16, size * 0.2, size * 0.2); p.add(hl); }
    e.add(w, p);
    if (opts.angry) { const brow = at(kit.box(size * 2.0, size * 0.35, size * 0.4, opts.browCol ?? 0x2a1d2e), 0, size * 0.95, size * 0.2, 0, 0, -sx * 0.45); e.add(brow); }
    g.add(e); pupils.push(p); whites.push(e);
  }
  g.userData.pupils = pupils; g.userData.eyes = whites;
  return g;
}
export function cheeks(kit, spacing, size = 0.07, c = 0xff8fb8) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) g.add(at(sc(ball(kit, size, c, undefined, 10), 1, 0.6, 0.35), sx * spacing, 0, 0));
  return g;
}
// small exclamation mark used as "noticed you!" telegraph (hidden by default)
export function alertMark(kit, y) {
  const g = new THREE.Group();
  g.add(at(kit.box(0.12, 0.32, 0.12, 0xffd23f, { emissive: 0x664400 }), 0, 0.18, 0));
  g.add(at(ball(kit, 0.07, 0xffd23f, { emissive: 0x664400 }, 8), 0, 0.06, 0));
  g.position.y = y; g.visible = false; g.name = 'alert';
  return g;
}
// ring of dizzy stars (hidden by default)
export function dizzyStars(kit, y, R = 0.4) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const s = M(kit, new THREE.OctahedronGeometry(0.1), 0xffe14d, { emissive: 0x806600 }); const a = (i / 3) * TAU; s.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); g.add(s); }
  g.position.y = y; g.visible = false; g.name = 'dizzy';
  return g;
}

// ---------- 1. Wobbler: plum blob with a leaf sprout ----------
export function buildWobbler(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  const body = sc(at(ball(kit, 0.5, 0xb05cff), 0, 0.5, 0), 1.05, 0.92, 1);
  const belly = sc(at(ball(kit, 0.32, 0xe2c2ff), 0, 0.4, 0.26), 1, 0.9, 0.55);
  const feet = [-1, 1].map((sx) => sc(at(ball(kit, 0.17, 0xff9a2e), sx * 0.24, 0.07, 0.1), 1, 0.6, 1.35));
  const eyes = at(bigEyes(kit, 0.16, 0.17), 0, 0.64, 0.4);
  const ch = at(cheeks(kit, 0.32), 0, 0.5, 0.44);
  const mouth = sc(at(ball(kit, 0.06, 0x3a1030, undefined, 8), 0, 0.47, 0.47), 1.4, 0.7, 0.5);
  const sprout = new THREE.Group(); sprout.position.y = 0.92;
  sprout.add(at(cylC(kit, 0.03, 0.04, 0.22, 0x3fbf4f, 6), 0, 0.1, 0));
  for (const sx of [-1, 1]) sprout.add(sc(at(ball(kit, 0.12, 0x52d06a, undefined, 10), sx * 0.12, 0.22, 0, 0, 0, sx * 0.6), 1, 0.35, 0.6));
  I.add(body, belly, ...feet, eyes, ch, mouth, sprout);
  Object.assign(r, { body, feet, eyes, sprout });
  r.alert = alertMark(kit, 1.35); r.root.add(r.alert);
  return r.root;
}

// ---------- 2. Ramrod: woolly charger with curled gold horns ----------
export function buildRamrod(kit) {
  const r = makeRig(kit, 1.15); const I = r.inner;
  const body = sc(at(ball(kit, 0.5, 0xfff1d6), 0, 0.62, -0.05), 1.0, 0.82, 1.25);
  const wool = new THREE.Group();
  const puffs = [[0, 0.98, -0.1], [0.28, 0.9, 0.15], [-0.28, 0.9, 0.15], [0.3, 0.88, -0.35], [-0.3, 0.88, -0.35], [0, 0.95, -0.45], [0, 1.0, 0.22]];
  for (const [x, y, z] of puffs) wool.add(at(ball(kit, 0.22, 0xffffff, undefined, 10), x, y, z));
  const legs = [];
  for (const [x, z] of [[-0.25, 0.3], [0.25, 0.3], [-0.25, -0.4], [0.25, -0.4]]) {
    const l = new THREE.Group(); l.position.set(x, 0.36, z);
    l.add(at(cylC(kit, 0.09, 0.08, 0.32, 0x4a3a5a, 8), 0, -0.16, 0)); l.add(at(cylC(kit, 0.1, 0.11, 0.08, 0x2a2233, 8), 0, -0.32, 0));
    legs.push(l);
  }
  const head = new THREE.Group(); head.position.set(0, 0.7, 0.55);
  head.add(sc(ball(kit, 0.3, 0x5a4a7a), 1, 0.95, 1.05));
  head.add(sc(at(ball(kit, 0.17, 0x7d6aa0), 0, -0.08, 0.24), 1.2, 0.8, 0.8));
  for (const sx of [-1, 1]) head.add(sc(at(ball(kit, 0.03, 0x221a2e, undefined, 6), sx * 0.07, -0.06, 0.37), 1, 1, 0.5));
  for (const sx of [-1, 1]) { const horn = at(torusC(kit, 0.17, 0.075, 0xffc61a, undefined, 16, TAU * 0.8), sx * 0.3, 0.1, -0.02, 0, Math.PI / 2, sx > 0 ? 0.3 : Math.PI - 0.3); head.add(horn); }
  const eyes = at(bigEyes(kit, 0.12, 0.14, { angry: true, browCol: 0x2a2233 }), 0, 0.1, 0.24); head.add(eyes);
  const tail = at(ball(kit, 0.12, 0xffffff, undefined, 8), 0, 0.75, -0.68);
  I.add(body, wool, ...legs, head, tail);
  Object.assign(r, { body, legs, head, eyes, wool });
  r.alert = alertMark(kit, 1.55); r.root.add(r.alert);
  r.dizzy = dizzyStars(kit, 1.3); r.root.add(r.dizzy);
  return r.root;
}

// ---------- 3. Flit: teal puffball with a spinning leaf rotor ----------
export function buildFlit(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  const body = at(ball(kit, 0.38, 0x2ec4b6), 0, 0.45, 0);
  const belly = sc(at(ball(kit, 0.26, 0xc9fff4), 0, 0.38, 0.17), 1, 0.9, 0.6);
  const beak = at(coneC(kit, 0.07, 0.16, 0xff9a2e, 8), 0, 0.42, 0.42, Math.PI / 2, 0, 0);
  const eyes = at(bigEyes(kit, 0.14, 0.15), 0, 0.56, 0.3);
  const wings = [-1, 1].map((sx) => { const w = new THREE.Group(); w.position.set(sx * 0.36, 0.5, -0.02); w.add(sc(at(ball(kit, 0.18, 0xff7ab8, undefined, 10), sx * 0.12, 0, 0), 1.1, 0.3, 0.7)); return w; });
  const rotor = new THREE.Group(); rotor.position.y = 0.82;
  rotor.add(at(cylC(kit, 0.035, 0.04, 0.16, 0x3fbf4f, 6), 0, 0, 0));
  for (const a of [0, Math.PI]) { const blade = sc(at(ball(kit, 0.22, 0x6cd24a, undefined, 10), Math.cos(a) * 0.24, 0.08, Math.sin(a) * 0.24, 0, -a, 0.15), 1.2, 0.12, 0.45); rotor.add(blade); }
  rotor.add(at(ball(kit, 0.05, 0xffd23f, undefined, 8), 0, 0.1, 0));
  const feet = [-1, 1].map((sx) => at(cylC(kit, 0.025, 0.025, 0.16, 0xff9a2e, 6), sx * 0.1, 0.05, 0));
  I.add(body, belly, beak, eyes, ...wings, rotor, ...feet);
  Object.assign(r, { body, wings, rotor, eyes });
  r.alert = alertMark(kit, 1.25); r.root.add(r.alert);
  return r.root;
}

// ---------- 4. Shellby: banded-dome roller (shell can be kicked) ----------
export function buildShellby(kit, part) {
  const pc = part?.props?.color; const color = typeof pc === 'string' ? (parseInt(pc.replace('#', ''), 16) || 0x4d8dff) : typeof pc === 'number' ? pc : 0x4d8dff;
  const r = makeRig(kit, 0.9); const I = r.inner;
  const shell = new THREE.Group();
  shell.add(sc(at(dome(kit, 0.52, color), 0, 0.12, 0), 1, 1.0, 1));
  shell.add(at(torusC(kit, 0.52, 0.07, 0xffd23f), 0, 0.12, 0, Math.PI / 2, 0, 0));
  for (const a of [-0.6, 0, 0.6]) shell.add(at(torusC(kit, 0.53, 0.035, 0x1f4fb8, undefined, 20, Math.PI), 0, 0.12, 0, a, 0, 0));
  shell.add(at(sc(ball(kit, 0.5, 0xfff0c2, undefined, 18), 1, 0.12, 1), 0, 0.12, 0));
  shell.add(at(ball(kit, 0.09, 0xffd23f, undefined, 10), 0, 0.64, 0));
  const creature = new THREE.Group();
  const head = new THREE.Group(); head.position.set(0, 0.36, 0.5);
  head.add(ball(kit, 0.23, 0xffd07a));
  const eyes = at(bigEyes(kit, 0.11, 0.11), 0, 0.07, 0.17); head.add(eyes);
  head.add(at(cheeks(kit, 0.17, 0.05), 0, -0.03, 0.19));
  const feet = [];
  for (const [x, z] of [[-0.3, 0.25], [0.3, 0.25], [-0.3, -0.25], [0.3, -0.25]]) { const f = sc(at(ball(kit, 0.12, 0xffd07a, undefined, 10), x, 0.08, z), 1, 0.8, 1.2); feet.push(f); creature.add(f); }
  creature.add(head);
  const peek = at(bigEyes(kit, 0.08, 0.1), 0, 0.22, 0.47); peek.visible = false; // eyes peeking out of the shell
  I.add(shell, creature, peek);
  Object.assign(r, { shell, creature, head, eyes, feet, peek });
  r.alert = alertMark(kit, 1.2); r.root.add(r.alert);
  return r.root;
}

// ---------- 5. Prickle: cactus ball with a flower ----------
export function buildPrickle(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  const body = at(ball(kit, 0.46, 0x3fbf4f), 0, 0.5, 0);
  const spikes = new THREE.Group(); spikes.position.y = 0.5;
  const n = 22; const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 1.45; const rad = Math.sqrt(Math.max(0, 1 - y * y)); const a = i * 2.399963;
    const dir = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad).normalize();
    if (dir.z > 0.55 && dir.y > -0.3 && dir.y < 0.55) continue; // keep the face clear
    const s = coneC(kit, 0.07, 0.26, 0xfff6d0, 6); s.position.copy(dir).multiplyScalar(0.5); s.quaternion.setFromUnitVectors(up, dir); spikes.add(s);
  }
  const flower = new THREE.Group(); flower.position.y = 0.95;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; flower.add(sc(at(ball(kit, 0.1, 0xff7ab8, undefined, 8), Math.cos(a) * 0.12, 0.04, Math.sin(a) * 0.12), 1, 0.45, 1)); }
  flower.add(at(ball(kit, 0.07, 0xffd23f, undefined, 8), 0, 0.07, 0));
  const eyes = at(bigEyes(kit, 0.14, 0.15), 0, 0.58, 0.4);
  const ch = at(cheeks(kit, 0.28, 0.06), 0, 0.45, 0.42);
  const mouth = sc(at(ball(kit, 0.05, 0x1f3a1f, undefined, 8), 0, 0.44, 0.45), 1.5, 0.6, 0.5);
  const feet = [-1, 1].map((sx) => sc(at(ball(kit, 0.13, 0xa86d36, undefined, 10), sx * 0.22, 0.06, 0.05), 1, 0.6, 1.3));
  I.add(body, spikes, flower, eyes, ch, mouth, ...feet);
  Object.assign(r, { body, spikes, flower, eyes, feet });
  r.alert = alertMark(kit, 1.4); r.root.add(r.alert);
  return r.root;
}

// ---------- 6. Spitter: potted pod plant that spits seeds ----------
export function buildSpitter(kit) {
  const r = makeRig(kit, 1.4); const I = r.inner;
  const pot = at(cylC(kit, 0.42, 0.32, 0.5, 0xd8743a, 16), 0, 0.25, 0);
  const rim = at(torusC(kit, 0.42, 0.07, 0xe8925a), 0, 0.5, 0, Math.PI / 2, 0, 0);
  const soil = at(cylC(kit, 0.38, 0.38, 0.04, 0x5b3a1e, 16), 0, 0.5, 0);
  const stalk = new THREE.Group(); stalk.position.y = 0.5;
  stalk.add(at(cylC(kit, 0.07, 0.09, 0.5, 0x3fbf4f, 8), 0, 0.25, 0));
  for (const sx of [-1, 1]) stalk.add(sc(at(ball(kit, 0.2, 0x52d06a, undefined, 10), sx * 0.2, 0.12, 0, 0, 0, sx * 0.5), 1.1, 0.25, 0.6));
  const head = new THREE.Group(); head.position.y = 1.08;
  head.add(sc(ball(kit, 0.34, 0xd94fd0), 1, 0.95, 1.1));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; head.add(sc(at(ball(kit, 0.11, 0xffd23f, undefined, 8), Math.cos(a) * 0.3, 0.06, Math.sin(a) * 0.3 - 0.05), 1, 0.4, 1)); }
  const mouth = at(torusC(kit, 0.13, 0.06, 0xffb3e6), 0, -0.04, 0.34);
  const throat = sc(at(ball(kit, 0.13, 0x3a0a2a, undefined, 10), 0, -0.04, 0.31), 1, 1, 0.4);
  const glow = sc(at(ball(kit, 0.1, 0xfff27a, { emissive: 0xffd000 }, 10), 0, -0.04, 0.33), 1, 1, 0.4); glow.visible = false;
  const eyes = at(bigEyes(kit, 0.12, 0.14, { angry: true, browCol: 0x7a1c6b }), 0, 0.19, 0.24);
  head.add(mouth, throat, glow, eyes);
  I.add(pot, rim, soil, stalk, head);
  Object.assign(r, { pot, stalk, head, mouth, glow, eyes });
  r.alert = alertMark(kit, 1.75); r.root.add(r.alert);
  return r.root;
}

// ---------- 7. Boing: jelly cube on a coil spring ----------
export function buildBoing(kit) {
  const r = makeRig(kit, 1.2); const I = r.inner;
  const spring = new THREE.Group();
  for (let i = 0; i < 4; i++) spring.add(at(torusC(kit, 0.18, 0.045, 0xb9c2cf), 0, 0.06 + i * 0.1, 0, Math.PI / 2, 0, 0));
  const foot = at(cylC(kit, 0.26, 0.3, 0.08, 0x5d6673, 16), 0, 0.04, 0);
  const cube = new THREE.Group(); cube.position.y = 0.42;
  cube.add(at(kit.roundedBox(0.8, 0.72, 0.8, 0.14, 0xff5aa8), 0, 0, 0));
  cube.add(at(sc(ball(kit, 0.1, 0xffffff, undefined, 8), 1, 0.6, 0.4), -0.26, 0.58, 0.4));
  cube.add(at(bigEyes(kit, 0.15, 0.17), 0, 0.42, 0.41));
  cube.add(at(sc(ball(kit, 0.07, 0x5a0a30, undefined, 8), 1, 1.2, 0.4), 0, 0.2, 0.41));
  cube.add(at(cheeks(kit, 0.3, 0.06, 0xffc0dd), 0, 0.27, 0.41));
  const ant = new THREE.Group(); ant.position.y = 0.72; ant.add(at(cylC(kit, 0.02, 0.02, 0.25, 0x5d6673, 6), 0, 0.12, 0)); ant.add(at(ball(kit, 0.07, 0xffd23f, undefined, 8), 0, 0.26, 0)); cube.add(ant);
  I.add(foot, spring, cube);
  Object.assign(r, { spring, cube, ant });
  r.alert = alertMark(kit, 1.55); r.root.add(r.alert);
  return r.root;
}

// ---------- 8. Shade: shy shadow wisp (only moves when you look away) ----------
export function buildShade(kit) {
  const r = makeRig(kit, 1.3); const I = r.inner;
  const floater = new THREE.Group();
  const o = { transparent: true, opacity: 0.9, depthWrite: true, emissive: 0x1a1040 };
  const C = 0x7b68ee;
  floater.add(sc(at(ball(kit, 0.48, C, o), 0, 0.85, 0), 1, 1.05, 1));
  floater.add(sc(at(ball(kit, 0.3, 0xb7a8ff, o, 14), 0, 0.78, 0.25), 1.1, 0.9, 0.6));
  const tail = new THREE.Group(); tail.position.set(0, 0.55, -0.05);
  tail.add(at(coneC(kit, 0.4, 0.6, C, 14, o), 0, -0.2, -0.1, Math.PI + 0.5, 0, 0));
  const tip = at(ball(kit, 0.09, 0xb7a8ff, o, 8), 0, -0.42, -0.42); tail.add(tip);
  floater.add(tail);
  const tails = [tail];
  const eyes = new THREE.Group(); eyes.position.set(0, 0.95, 0.4);
  for (const sx of [-1, 1]) {
    eyes.add(at(sc(ball(kit, 0.12, 0xffffcc, { emissive: 0xffe066 }, 12), 1, 1.35, 0.5), sx * 0.17, 0, 0, 0, 0, sx * -0.25));
    eyes.add(at(sc(ball(kit, 0.05, 0x2a1a5a, undefined, 8), 1, 1.4, 0.5), sx * 0.15, -0.02, 0.05));
  }
  const grin = new THREE.Group(); grin.position.set(0, 0.68, 0.43);
  grin.add(sc(ball(kit, 0.13, 0x1a1238, undefined, 10), 1.5, 0.4, 0.4));
  for (const sx of [-1, 1]) grin.add(at(coneC(kit, 0.03, 0.07, 0xffffff, 5), sx * 0.08, 0.02, 0.04, Math.PI, 0, 0));
  const hands = [-1, 1].map((sx) => sc(at(ball(kit, 0.14, 0xb7a8ff, o, 10), sx * 0.5, 0.7, 0.12), 0.9, 1.2, 0.8));
  floater.add(eyes, grin, ...hands);
  I.add(floater);
  Object.assign(r, { floater, eyes, hands, tails });
  return r.root;
}

// ---------- 9. Fizz: shaken soda capsule (explodes) ----------
export function buildFizz(kit) {
  const r = makeRig(kit, 1.1); const I = r.inner;
  const body = new THREE.Group();
  body.add(at(cylC(kit, 0.36, 0.36, 0.5, 0x52e0c4, 18), 0, 0.42, 0));
  body.add(at(sc(ball(kit, 0.36, 0x52e0c4), 1, 0.5, 1), 0, 0.17, 0));
  body.add(at(sc(ball(kit, 0.36, 0x52e0c4), 1, 0.6, 1), 0, 0.67, 0));
  body.add(at(cylC(kit, 0.375, 0.375, 0.26, 0xff4d4d, 18), 0, 0.42, 0));
  body.add(at(cylC(kit, 0.38, 0.38, 0.05, 0xffffff, 18), 0, 0.5, 0));
  const neck = at(cylC(kit, 0.12, 0.2, 0.16, 0x52e0c4, 12), 0, 0.92, 0);
  const cap = new THREE.Group(); cap.position.y = 1.0;
  cap.add(at(cylC(kit, 0.15, 0.15, 0.1, 0xffd23f, 14), 0, 0.05, 0));
  cap.add(at(torusC(kit, 0.15, 0.03, 0xffb300), 0, 0.02, 0, Math.PI / 2, 0, 0));
  const spark = new THREE.Group(); spark.position.y = 0.16;
  spark.add(M(kit, new THREE.OctahedronGeometry(0.09), 0xfff6a0, { emissive: 0xffaa00 }));
  spark.add(sc(M(kit, new THREE.OctahedronGeometry(0.07), 0xff7a1a, { emissive: 0xff5500 }), 1.6, 0.6, 0.6));
  cap.add(spark);
  const bubbles = new THREE.Group();
  for (const [x, y, z, s] of [[0.2, 0.75, 0.25, 0.05], [-0.22, 0.72, 0.24, 0.04], [0.28, 0.2, 0.18, 0.045], [-0.1, 0.18, 0.31, 0.035]]) bubbles.add(at(ball(kit, s, 0xffffff, undefined, 8), x, y, z));
  const eyes = at(bigEyes(kit, 0.12, 0.14), 0, 0.44, 0.35);
  const feet = [-1, 1].map((sx) => sc(at(ball(kit, 0.12, 0x2a2233, undefined, 10), sx * 0.18, 0.05, 0.06), 1, 0.6, 1.4));
  I.add(body, neck, cap, bubbles, eyes, ...feet);
  Object.assign(r, { body, cap, spark, bubbles, eyes, feet });
  r.alert = alertMark(kit, 1.5); r.root.add(r.alert);
  return r.root;
}

// ---------- 10. Snapper: leaping underbite fish ----------
export function buildSnapper(kit) {
  const r = makeRig(kit, 0.9); const I = r.inner;
  const body = sc(at(ball(kit, 0.45, 0xff6b4a), 0, 0.45, 0), 0.85, 0.95, 1.15);
  const belly = sc(at(ball(kit, 0.34, 0xffe2b8), 0, 0.34, 0.12), 0.8, 0.75, 1.0);
  const jaw = new THREE.Group(); jaw.position.set(0, 0.28, 0.3);
  jaw.add(sc(at(ball(kit, 0.26, 0xff8a5c, undefined, 12), 0, 0, 0.08), 1.05, 0.5, 0.9));
  for (const x of [-0.14, -0.05, 0.05, 0.14]) jaw.add(at(coneC(kit, 0.04, 0.1, 0xffffff, 6), x, 0.12, 0.27));
  const tail = new THREE.Group(); tail.position.set(0, 0.48, -0.5);
  tail.add(sc(at(coneC(kit, 0.3, 0.4, 0xffd23f, 4), 0, 0, -0.15, -Math.PI / 2, 0, 0), 0.25, 1, 1));
  const dorsal = sc(at(coneC(kit, 0.2, 0.3, 0xffd23f, 4), 0, 0.92, -0.05, -0.4, 0, 0), 0.25, 1, 1);
  const fins = [-1, 1].map((sx) => { const f = new THREE.Group(); f.position.set(sx * 0.37, 0.4, 0.05); f.add(sc(at(ball(kit, 0.14, 0xffd23f, undefined, 8), sx * 0.06, 0, -0.05), 0.3, 0.8, 1.3)); return f; });
  const eyes = at(bigEyes(kit, 0.13, 0.17, { angry: true, browCol: 0x8a1f10 }), 0, 0.66, 0.36);
  I.add(body, belly, jaw, tail, dorsal, ...fins, eyes);
  Object.assign(r, { body, jaw, tail, fins, eyes });
  return r.root;
}

// ---------- 11. Big Grumble: crowned boss bruiser ----------
export function buildGrumble(kit, part) {
  const hp = Math.max(1, Math.round(part?.props?.hp ?? 3));
  const r = makeRig(kit, 3.0); const I = r.inner;
  const C = 0x8a4fd0;
  const body = sc(at(ball(kit, 1.35, C, undefined, 24), 0, 1.45, 0), 1.08, 1, 1);
  const belly = sc(at(ball(kit, 0.9, 0xd9c2ff, undefined, 20), 0, 1.15, 0.62), 1.05, 0.95, 0.6);
  const back = new THREE.Group();
  for (let i = 0; i < 4; i++) { const a = -0.1 + i * 0.45; back.add(at(coneC(kit, 0.22, 0.5, 0xff9a2e, 8), 0, 1.45 + Math.cos(a) * 1.33, -Math.sin(a) * 1.33, -a, 0, 0)); }
  const jaw = new THREE.Group(); jaw.position.set(0, 1.05, 1.0);
  jaw.add(sc(ball(kit, 0.6, 0x7a40c0, undefined, 16), 1.2, 0.55, 0.7));
  for (const sx of [-1, 1]) jaw.add(at(coneC(kit, 0.12, 0.42, 0xffffff, 8), sx * 0.42, 0.42, 0.18, 0, 0, sx * -0.15));
  const eyes = at(bigEyes(kit, 0.3, 0.38, { angry: true, browCol: 0x3a1a5a }), 0, 2.0, 1.12);
  const arms = [-1, 1].map((sx) => { const a = new THREE.Group(); a.position.set(sx * 1.35, 1.5, 0.15); a.add(at(ball(kit, 0.45, C, undefined, 14), sx * 0.15, -0.35, 0)); a.add(sc(at(ball(kit, 0.18, 0xd9c2ff, undefined, 8), sx * 0.2, -0.65, 0.25), 1, 0.7, 1)); return a; });
  const feet = [-1, 1].map((sx) => sc(at(ball(kit, 0.42, 0x5e2f99, undefined, 14), sx * 0.65, 0.18, 0.25), 1, 0.5, 1.4));
  const crown = new THREE.Group(); crown.position.set(0, 2.72, 0);
  crown.add(at(cylC(kit, 0.55, 0.5, 0.35, 0xffc61a, 16), 0, 0.17, 0));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; crown.add(at(coneC(kit, 0.13, 0.32, 0xffc61a, 6), Math.sin(a) * 0.5, 0.5, Math.cos(a) * 0.5)); }
  crown.add(sc(at(ball(kit, 0.12, 0xff3355, { emissive: 0x550011 }, 10), 0, 0.2, 0.54), 1, 1.2, 0.6));
  const pips = new THREE.Group(); pips.position.y = 3.65; const pipList = [];
  for (let i = 0; i < hp; i++) { const p = M(kit, new THREE.OctahedronGeometry(0.16), 0xff4d6d, { emissive: 0x661122 }); p.position.x = (i - (hp - 1) / 2) * 0.42; pipList.push(p); pips.add(p); }
  I.add(body, belly, back, jaw, eyes, ...arms, ...feet, crown);
  r.root.add(pips);
  Object.assign(r, { body, jaw, eyes, arms, feet, crown, pips, pipList });
  r.dizzy = dizzyStars(kit, 3.3, 0.9); r.root.add(r.dizzy);
  return r.root;
}

// ---------- 12. Diggle: hard-hat mole that burrows ----------
export function buildDiggle(kit) {
  const r = makeRig(kit, 0.95); const I = r.inner;
  const mover = new THREE.Group(); // the part that rises/sinks
  const body = sc(at(ball(kit, 0.42, 0x8a5a2e), 0, 0.42, 0), 1, 1.05, 0.95);
  const belly = sc(at(ball(kit, 0.28, 0xe6b98a), 0, 0.36, 0.2), 1, 1, 0.6);
  const snout = at(ball(kit, 0.1, 0xff8fb8, undefined, 10), 0, 0.46, 0.44);
  const eyes = at(bigEyes(kit, 0.11, 0.13), 0, 0.6, 0.34);
  const helmet = new THREE.Group(); helmet.position.y = 0.72;
  helmet.add(sc(dome(kit, 0.36, 0xffd23f), 1, 0.8, 1));
  helmet.add(at(cylC(kit, 0.4, 0.4, 0.04, 0xffb300, 18), 0, 0.02, 0));
  helmet.add(at(cylC(kit, 0.07, 0.07, 0.08, 0xfff6c0, 10, { emissive: 0xffdd55 }), 0, 0.17, 0.32, Math.PI / 2, 0, 0));
  const claws = [-1, 1].map((sx) => { const c = new THREE.Group(); c.position.set(sx * 0.36, 0.3, 0.22); c.add(sc(ball(kit, 0.12, 0xffb3c6, undefined, 10), 1.2, 0.5, 1)); for (const k of [-1, 0, 1]) c.add(at(coneC(kit, 0.03, 0.1, 0xffffff, 5), k * 0.06, 0, 0.12, Math.PI / 2, 0, 0)); return c; });
  for (const sx of [-1, 1]) for (const k of [-1, 1]) mover.add(at(kit.box(0.22, 0.012, 0.012, 0x3a2a1a), sx * 0.2, 0.45 + k * 0.03, 0.42, 0, 0, sx * k * 0.15));
  mover.add(body, belly, snout, eyes, helmet, ...claws);
  const mound = new THREE.Group();
  mound.add(sc(dome(kit, 0.5, 0x7a5230), 1, 0.45, 1));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; mound.add(at(ball(kit, 0.08, 0x5b3a1e, undefined, 6), Math.cos(a) * 0.45, 0.04, Math.sin(a) * 0.45)); }
  I.add(mover, mound);
  Object.assign(r, { mover, mound, eyes, claws, helmet });
  r.alert = alertMark(kit, 1.25); r.root.add(r.alert);
  return r.root;
}

// ---------- 13. Whirlz: spinning top with fixed eyes ----------
export function buildWhirlz(kit) {
  const r = makeRig(kit, 1.15); const I = r.inner;
  const spinner = new THREE.Group();
  spinner.add(at(coneC(kit, 0.52, 0.56, 0xff4d4d, 18), 0, 0.31, 0, Math.PI, 0, 0));
  spinner.add(at(cylC(kit, 0.04, 0.02, 0.06, 0x5d6673, 8), 0, 0.03, 0));
  spinner.add(at(torusC(kit, 0.36, 0.035, 0xffffff), 0, 0.42, 0, Math.PI / 2, 0, 0));
  spinner.add(at(torusC(kit, 0.52, 0.065, 0xffd23f), 0, 0.59, 0, Math.PI / 2, 0, 0));
  spinner.add(sc(at(dome(kit, 0.5, 0x4d8dff), 0, 0.59, 0), 1, 0.5, 1));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; spinner.add(at(ball(kit, 0.06, i % 2 ? 0xffd23f : 0xffffff, undefined, 8), Math.cos(a) * 0.25, 0.25, Math.sin(a) * 0.25)); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; spinner.add(sc(at(ball(kit, 0.1, 0xffffff, undefined, 8), Math.cos(a) * 0.36, 0.73, Math.sin(a) * 0.36), 1, 0.4, 1)); }
  spinner.add(at(cylC(kit, 0.07, 0.07, 0.3, 0xffd23f, 8), 0, 0.95, 0));
  spinner.add(at(ball(kit, 0.1, 0xff4d4d, undefined, 10), 0, 1.1, 0));
  const eyes = at(bigEyes(kit, 0.13, 0.15), 0, 0.72, 0.38);
  I.add(spinner, eyes);
  Object.assign(r, { spinner, eyes });
  r.dizzy = dizzyStars(kit, 1.35, 0.35); r.root.add(r.dizzy);
  return r.root;
}

// ---------- 14. Rollo: snowball critter with earmuffs ----------
export function buildRollo(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  const body = at(ball(kit, 0.47, 0xf4f8ff, undefined, 20), 0, 0.5, 0);
  const lumps = new THREE.Group();
  for (const [x, y, z] of [[0.3, 0.75, -0.2], [-0.35, 0.3, -0.15], [0.2, 0.2, -0.32]]) lumps.add(at(ball(kit, 0.14, 0xe6eefc, undefined, 8), x, y, z));
  const band = at(torusC(kit, 0.48, 0.045, 0x4d8dff, undefined, 20, Math.PI), 0, 0.6, -0.05, -0.25, 0, 0);
  const muffs = [-1, 1].map((sx) => sc(at(ball(kit, 0.16, 0xff7ab8, undefined, 10), sx * 0.47, 0.6, -0.05), 0.6, 1, 1));
  const eyes = at(bigEyes(kit, 0.14, 0.16), 0, 0.62, 0.38);
  const nose = at(coneC(kit, 0.08, 0.3, 0xff9a2e, 8), 0, 0.5, 0.58, Math.PI / 2, 0, 0);
  const ch = at(cheeks(kit, 0.29, 0.065, 0xffb3d0), 0, 0.46, 0.4);
  I.add(body, lumps, band, ...muffs, eyes, nose, ch);
  Object.assign(r, { body, eyes, muffs });
  r.alert = alertMark(kit, 1.35); r.root.add(r.alert);
  return r.root;
}

// ---------- 15. Glimmer: phasing jellyfish ----------
export function buildGlimmer(kit) {
  const r = makeRig(kit, 1.4); const I = r.inner;
  const bell = new THREE.Group(); bell.position.y = 0.75;
  const o = { transparent: true, opacity: 0.8, depthWrite: true, emissive: 0x1a4a6a };
  bell.add(sc(dome(kit, 0.52, 0x7fd8ff, o), 1, 0.95, 1));
  bell.add(at(sc(ball(kit, 0.26, 0xff9ee0, { emissive: 0x802060 }, 14), 1, 0.8, 1), 0, 0.2, 0));
  bell.add(at(torusC(kit, 0.5, 0.06, 0xb3ecff, o), 0, 0.02, 0, Math.PI / 2, 0, 0));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; bell.add(at(ball(kit, 0.04, 0xffffff, { emissive: 0x88ccff }, 6), Math.cos(a) * 0.32, 0.36, Math.sin(a) * 0.32)); }
  const eyes = at(bigEyes(kit, 0.12, 0.15), 0, 0.28, 0.42); bell.add(eyes);
  const tentacles = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26; const t = new THREE.Group(); t.position.set(Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3);
    for (let k = 0; k < 3; k++) t.add(at(ball(kit, 0.06 - k * 0.012, 0xc7a0ff, { emissive: 0x402080 }, 8), 0, -0.14 - k * 0.17, 0));
    tentacles.push(t); I.add(t);
  }
  I.add(bell);
  Object.assign(r, { bell, eyes, tentacles });
  return r.root;
}

// ---------- projectiles ----------
export function buildFireball(kit) {
  const r = makeRig(kit, 0.44); const I = r.inner;
  I.add(at(ball(kit, 0.22, 0xff6a1a, { emissive: 0xff3a00 }, 12), 0, 0.22, 0));
  I.add(at(ball(kit, 0.14, 0xfff27a, { emissive: 0xffc400 }, 10), 0, 0.24, 0.1));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; I.add(sc(at(coneC(kit, 0.08, 0.2, 0xffa01a, 6, { emissive: 0xff6600 }), Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15 - 0.1, -1.2, 0, 0), 1, 1, 1)); }
  return r.root;
}
export function buildSeed(kit) {
  const r = makeRig(kit, 0.3); const I = r.inner;
  I.add(sc(at(ball(kit, 0.15, 0x8a5a2e, undefined, 12), 0, 0.15, 0), 0.85, 0.85, 1.3));
  I.add(sc(at(ball(kit, 0.07, 0x6cd24a, undefined, 8), 0, 0.26, -0.12, 0.5, 0, 0), 1, 0.4, 1.5));
  I.add(sc(at(ball(kit, 0.04, 0xd8b07a, undefined, 6), 0.05, 0.2, 0.12), 1, 1, 1));
  return r.root;
}
export function buildCannonball(kit) {
  const r = makeRig(kit, 1.0); const I = r.inner;
  I.add(at(ball(kit, 0.5, 0x2b2b3a, undefined, 20), 0, 0.5, 0));
  I.add(at(torusC(kit, 0.5, 0.05, 0x5d6673), 0, 0.5, 0));
  I.add(sc(at(ball(kit, 0.1, 0xffffff, undefined, 8), -0.2, 0.82, 0.3), 1.3, 0.7, 0.5));
  I.add(at(bigEyes(kit, 0.14, 0.17, { angry: true, browCol: 0x111118 }), 0, 0.6, 0.42));
  const fins = new THREE.Group(); fins.position.set(0, 0.5, -0.48);
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.z = (i * Math.PI) / 2; f.add(at(kit.box(0.04, 0.32, 0.26, 0xff4d4d), 0, 0.2, -0.05)); fins.add(f); }
  I.add(fins);
  return r.root;
}

// Wiggly fallback rig for any root without one (e.g. if buildMesh is replaced)
export function ensureRig(root) {
  if (root.userData.rig) return root.userData.rig;
  const base = new THREE.Group(); const spin = new THREE.Group(); const inner = new THREE.Group();
  for (const c of [...root.children]) inner.add(c);
  root.add(base); base.add(spin); spin.add(inner);
  const rig = { root, base, spin, inner, h: 1 }; root.userData.rig = rig; return rig;
}

// Ramrod: a worried cloud with horns. Plain as a real 3DS enemy (see dev/remodel/DETAIL.md): wool, head, two horns, four legs, painted face.
import * as K from '../kit.js';
const { V3, clamp, sstep, mix, ease, TAU } = K;
const PLUM = '#6a4fa0', PLUM2 = '#54408a', GOLD = '#ffc526', INK = '#241838';

// the whole face is one picture, with the look of the original: big round eyes, worried brows, an unsure mouth
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  const roll = mode.startsWith('roll') ? +mode.slice(4) / 6 * TAU : null;
  for (const s of [-1, 1]) {
    const x = s * 0.4, y = 0.26, shut = mode === 'shut' || mode === 'squeeze' || (mode === 'peek' && s < 0);
    if (mode === 'shut') K.line(g, [[x - 0.23, y], [x, y - 0.18, x + 0.23, y]], INK, 0.09);
    else if (shut) K.line(g, [[x + s * 0.2, y + 0.2], [x - s * 0.18, y], [x + s * 0.2, y - 0.2]], INK, 0.1);
    else {
      K.oval(g, x, y, 0.35, 0.41, '#ffffff'); const px = roll === null ? x - s * 0.05 : x + Math.cos(roll * s) * 0.13, py = roll === null ? y - 0.03 : y + Math.sin(roll * s) * 0.16, k = roll === null ? 1 : 0.8;
      K.oval(g, px, py, 0.18 * k, 0.23 * k, INK); K.oval(g, px + 0.05, py + 0.08, 0.055, 0.07, '#ffffff');
    }
    K.line(g, [[x - s * 0.2, 0.93], [x + s * 0.05, 0.89, x + s * 0.25, 0.72]], INK, 0.09);
  }
  if (roll !== null) K.oval(g, 0, -0.52, 0.13, 0.12, INK);
  else K.line(g, [[-0.24, -0.56], [-0.12, -0.42, 0, -0.51], [0.12, -0.6, 0.24, -0.48]], INK, 0.085);
}, 1.1);

const cache = {};
// a chunky curl: out of the crown, back, down and forward again. turn = how far round it goes
function horn(turn, fat) {
  const yaw = 0.8, N = V3(Math.cos(yaw), 0, Math.sin(yaw)), F = V3(-Math.sin(yaw), 0, Math.cos(yaw)), pts = [V3(0.1, 0.13, 0.03)], n = 10;
  for (let i = 1; i <= n; i++) { const t = i / n, a = 0.45 - t * turn * TAU, r = 0.175 * mix(1, 0.72, t); pts.push(V3(0.31, 0.06, -0.02).addScaledVector(F, Math.sin(a) * r).addScaledVector(V3(0, 1, 0), Math.cos(a) * r).addScaledVector(N, t * 0.12)); }
  const w = (v) => 0.112 * fat * Math.pow(1 - v * 0.92, 0.55);
  return K.tube(pts, w, w, { seg: 6, rings: Math.round(9 * Math.max(0.75, turn / 0.85)), up: N });
}
// one soft cloud: an even ball of 320 triangles pushed out onto a few big lumps that melt together, lit by the true round shape
const LUMPS = [[0, 0.62, -0.1, 0.4], [0, 0.85, 0.09, 0.28], [0, 0.8, -0.34, 0.26], [0.27, 0.66, -0.11, 0.255], [0.23, 0.5, 0.2, 0.25], [0.23, 0.48, -0.42, 0.25], [0, 0.6, -0.55, 0.21]].flatMap(([x, y, z, r]) => (x ? [[x, y, z, r], [-x, y, z, r]] : [[x, y, z, r]]));
function cloud(c, size, lumps, k) {
  const f = (q) => { let d = 9; for (const [x, y, z, r] of lumps) { const e = Math.hypot(q.x - x, q.y - y, q.z - z) - r, h = Math.max(k - Math.abs(e - d), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } return d; };
  let g = new K.THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = K.weld(g);
  const P = g.attributes.position, N = [], o = V3(...c), v = V3(), q = V3(), e = 0.05;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).multiply(q.set(...size)); let lo = 0, hi = 2.5; for (let j = 0; j < 16; j++) { const m = (lo + hi) / 2; f(q.copy(o).addScaledVector(v, m)) < 0 ? (lo = m) : (hi = m); }
    v.multiplyScalar(lo).add(o); P.setXYZ(i, v.x, v.y, v.z); const d = (x, y, z) => f(q.set(v.x + x, v.y + y, v.z + z)) - f(q.set(v.x - x, v.y - y, v.z - z)); N.push(...V3(d(e, 0, 0), d(0, e, 0), d(0, 0, e)).normalize().toArray());
  }
  g.setAttribute('normal', new K.THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(new Float32Array(P.count * 2), 2)); return g;
}
function shapes() {
  if (cache.wool) return cache;
  const wool = cloud([0, 0.62, -0.1], [0.45, 0.4, 0.52], LUMPS, 0.11);
  cache.wool = K.gradY(wool, 0.2, 0.75, '#e6cdb8', '#fff6e2');
  const head = K.loft([[-0.27, 0.1, 0.09, 0.13], [-0.22, 0.19, 0.18, 0.12], [-0.08, 0.235, 0.245, 0.07], [0.07, 0.275, 0.265, 0], [0.19, 0.235, 0.23, -0.02], [0.27, 0.14, 0.14, -0.02], [0.295, 0.05, 0.05, -0.02]], { seg: 12, rings: 6 });
  cache.face = K.patch(head, { cy: 0.0, w: 0.53, h: 0.48 }); cache.head = K.gradY(head, -0.28, 0.2, PLUM2, PLUM);
  cache.leg = K.gradY(K.loft([[-0.3, 0.105, 0.115, 0.01], [-0.23, 0.115, 0.125, 0.01], [0.06, 0.085, 0.085]], { seg: 6, rings: 2, capB: false }), -0.3, -0.08, '#3d2f66', PLUM2);
  return cache;
}
const LEGS = { FL: [-0.22, 0.2], FR: [0.22, 0.2], BL: [-0.22, -0.36], BR: [0.22, -0.36] }, TURN = { s: 0.45, m: 0.85, l: 0.85, xl: 0.85 };

function build({ size = 'm' } = {}) {
  const S = shapes(), M = new K.Model('ramrod'), white = K.mat('#ffffff', { finish: 'skin' }), h = (cache['horn' + size] ||= ((g) => K.merge([g, K.mirrorX(g)]))(horn(TURN[size] ?? TURN.m, size === 'xl' ? 1.3 : 1)));
  M.joint('hips', null, [0, 0.3, 0]); M.joint('body', 'hips'); M.joint('head', 'hips', [0, 0.39, 0.5]);
  M.tinted = [M.add(S.wool, white, 'body', { p: [0, -0.3, 0], name: 'wool' }), M.add(S.head, white, 'head', { name: 'skull' }), M.add(h, K.mat(GOLD, { finish: 'satin' }), 'head', { name: 'horns' })];
  for (const m of M.tinted) { const src = m.material; m.material = src.clone(); m.material.onBeforeCompile = src.onBeforeCompile; m.material.customProgramCacheKey = src.customProgramCacheKey; m.userData.base = m.material.color.clone(); }
  M.face = M.add(S.face, K.stickerMat(face('open')).clone(), 'head', { name: 'face' });
  for (const k in LEGS) { M.joint('leg' + k, null, [LEGS[k][0], 0.3, LEGS[k][1]]); M.add(S.leg, white, 'leg' + k); }
  M.socket('hatTop', 'head', [0, 0.27, -0.02]); return M.bake();
}

// ---------- motion. swing: foot forward (+) or back, lift: foot off the ground, out: splayed sideways. The foot stays on the ground
const HOT = new K.THREE.Color(1, 0.36, 0.3), _c = new K.THREE.Color();
function leg(J, k, swing = 0, lift = 0, out = 0) { const q = J['leg' + k], s = k[1] === 'L' ? -1 : 1, a = Math.abs(swing) + Math.abs(out); q.rotation.set(-swing, 0, s * out); q.position.y = 0.3 * Math.cos(Math.min(a, 1.5)) + 0.105 * Math.sin(Math.min(a, 1.5)) + lift; }
const legs = (J, fn) => { for (const k in LEGS) leg(J, k, ...fn(k)); };
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = K.wave, sq = (k) => J.body.scale.set(1 + k * 0.45, 1 - k, 1 + k * 0.45);
  let mode = (t % 3.3) < 0.12 ? 'shut' : 'open', red = 0;
  if (anim === 'walk') {
    const f = t * 1.5, p = f * TAU; J.hips.position.y += 0.025 * Math.abs(Math.sin(p)); J.hips.rotation.z = 0.06 * Math.sin(p); sq(0.03 * Math.cos(p * 2)); J.head.rotation.x = 0.07 * Math.sin(p * 2 - 0.8); J.head.rotation.z = -0.08 * Math.sin(p);
    legs(J, (k) => { const q = p + (k === 'FL' || k === 'BR' ? 0 : Math.PI); return [0.38 * Math.cos(q), 0.07 * Math.max(0, -Math.sin(q))]; });
  } else if (anim === 'windup') {
    // rocks back, drops the horns, rakes the ground with one foot, holds its breath and turns red
    const u = (t * 1.6) % 1, rake = u < 0.4 ? mix(-0.6, 0.6, ease(u / 0.4)) : mix(0.6, -0.6, ease((u - 0.4) / 0.6)); red = 0.3 + 0.3 * Math.sin(t * 20);
    J.hips.position.z = -0.12 - 0.03 * rake; J.hips.position.x = 0.006 * Math.sin(t * 60); J.hips.rotation.x = 0.16; sq(0.08 + 0.03 * Math.sin(u * TAU)); J.head.rotation.x = 0.32 + 0.05 * Math.sin(u * TAU); J.head.position.y -= 0.03;
    legs(J, (k) => (k === 'FR' ? [rake, u < 0.4 ? 0.13 * Math.sin(u / 0.4 * Math.PI) : 0] : [k[0] === 'F' ? 0.12 : -0.1])); mode = 'open';
  } else if (anim === 'charge') {
    // gallops with its eyes squeezed shut, and now and then dares one peek
    const p = t * 3 * TAU, b = Math.sin(p); J.hips.position.y += 0.06 + 0.06 * Math.sin(p + 0.9); J.hips.rotation.x = 0.1 + 0.1 * Math.sin(p - 0.6); J.body.scale.set(1 - 0.05 * b, 1 - 0.07 * b, 1 + 0.09 * b);
    J.head.rotation.x = 0.36 - 0.08 * b; J.head.position.z += 0.04 + 0.03 * b; red = 0.12;
    legs(J, (k) => { const q = p + (k[0] === 'F' ? 0 : Math.PI) + (k[1] === 'L' ? 0 : 0.5); return [0.8 * Math.cos(q), 0.03 + 0.12 * Math.max(0, -Math.sin(q))]; }); mode = (t % 1.7) > 1.3 ? 'peek' : 'squeeze';
  } else if (anim === 'dizzy') {
    // bonk: squashes against the wall, bounces off, plops down on its bottom, reels, shakes it off and stands up
    const u = t % 2.4, hit = u < 0.1 ? u / 0.1 : K.jelly(u - 0.1, 2.6, 5), back = ease(clamp((u - 0.1) / 0.35, 0, 1)) * (1 - ease(clamp((u - 1.6) / 0.2, 0, 1))), air = clamp((u - 0.1) / 0.35, 0, 1), sit = back, a = u * TAU * 1.1, shake = sstep(1.3, 1.4, u) * (1 - sstep(1.65, 1.8, u));
    const reel = sit * (1 - sstep(1.25, 1.4, u));
    J.hips.position.z = -0.12 * back + 0.06 * (u < 0.45 ? hit : 0); J.hips.position.y += 0.5 * air * (1 - air) - 0.09 * sit; J.hips.rotation.x = -0.36 * sit; J.hips.rotation.z = 0.07 * Math.sin(a) * reel;
    const pl = 0.16 * K.jelly(u - 0.45, 3, 5) * (u > 0.45 ? 1 : 0), z = u < 0.45 ? 0.3 * hit : 0; J.body.scale.set(1 + z * 0.6 + pl * 0.45, 1 + z * 0.4 - pl, 1 - z + pl * 0.45); J.head.position.z -= z * 0.4;
    J.head.rotation.set(0.24 * sit + 0.14 * Math.cos(a) * reel, 0.4 * shake * Math.sin(u * 34), 0.24 * Math.sin(a + 0.5) * reel);
    const up = 0.5 * air * (1 - air); legs(J, (k) => (k[0] === 'F' ? [0.5 * sit, up + 0.02 * sit, 0.2 * sit] : [1.15 * sit, up + 0.075 * sit, 0.3 * sit]));
    mode = u < 0.3 || shake > 0.3 ? 'squeeze' : u < 1.4 ? 'roll' + (Math.floor(u * 9) % 6) : 'open';
  } else if (anim === 'stomped') {
    const u = t % 2.4, f = sstep(0.3, 0.37, u) * (1 - sstep(2, 2.15, u)), j = 0.14 * K.jelly(u - 2.15, 4, 7); sq(0.55 * f + j); J.hips.position.y -= 0.25 * f; J.head.position.y -= 0.15 * f; J.head.position.z += 0.06 * f; J.head.rotation.x = -0.15 * f;
    legs(J, () => [0, 0, 1.45 * f]); for (const k in LEGS) { J['leg' + k].position.x *= 1 + 1.1 * f; J['leg' + k].position.z *= 1 + 0.25 * f; } if (u > 0.3 && u < 2.15) mode = 'roll' + (Math.floor(u * 7) % 6);
  } else if (anim === 'bounced') {
    const u = t % 1.6, k = u < 0.08 ? 0.42 * u / 0.08 : 0.42 * K.jelly(u - 0.08, 2.7, 4), d = Math.max(0, k); sq(k); J.hips.position.y -= 0.12 * d; J.head.position.y -= 0.1 * k; J.head.rotation.x = 0.5 * K.jelly(u - 0.12, 2.4, 3.5) * (u > 0.12 ? 1 : 0);
    legs(J, () => [0, 0, 0.7 * d]); if (u < 0.5) mode = 'squeeze';
  } else {
    // breathes, and glances nervously to one side and then the other
    const u = (t % 5) / 5, look = sstep(0.2, 0.25, u) * (1 - sstep(0.42, 0.47, u)) - sstep(0.55, 0.6, u) * (1 - sstep(0.8, 0.85, u)); sq(0.025 * W(t, 0.6)); J.head.position.y += 0.012 * W(t, 0.6, -0.1); J.head.rotation.y = 0.32 * look; J.head.rotation.z = 0.06 * look; legs(J, () => []);
  }
  for (const m of M.tinted) m.material.color.copy(m.userData.base).lerp(_c.copy(m.userData.base).multiply(HOT), red);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}
export default {
  id: 'enemy_charger', label: 'Ramrod', family: 'Enemies', old: 'enemy_charger',
  blurb: 'A worried cloud with horns: one plain woolly body, a plum head, four short legs and two golden curls. It has the round, nervous eyes of the original, and it charges with them squeezed shut, which is why it runs into walls.',
  build, animate, anims: ['idle', 'walk', 'windup', 'charge', 'dizzy', 'stomped', 'bounced'],
  hitbox: [
    { type: 'box', size: [0.96, 0.54, 1.16], pos: [0, 0.27, -0.16], bouncy: true, note: 'wool' },
    { type: 'box', size: [0.56, 0.27, 0.84], pos: [0, 0.81, -0.12], bouncy: true, note: 'top of the wool: stomp here' },
    { type: 'box', size: [0.66, 0.27, 0.8], pos: [0, 0, -0.08], note: 'legs' },
    { type: 'box', size: [0.52, 0.54, 0.4], pos: [0, 0.5, 0.63], note: 'head' },
    { type: 'box', size: [0.98, 0.5, 0.36], pos: [0, 0.6, 0.6], sensor: true, note: 'horns: hurt Lad while it charges, and notice when it rams a wall' },
  ],
  sizes: { s: { scale: 0.6, label: 'Tiny Ramrod', note: 'Short young horns.' }, l: { scale: 1.6, label: 'Big Ramrod', note: 'The same model, larger and slower.' }, xl: { scale: 2.5, label: 'Huge Ramrod', note: 'Fatter horns.' } },
  bounce: 'The wool sinks like a cushion and wobbles back up, the legs splay, the eyes squeeze shut and the head nods last.',
  notes: 'Joints: hips (whole body), body (wool, squash), head, legFL, legFR, legBL, legBR. Socket hatTop. Old states: idle, wander = walk, aim and paw = windup, dash = charge, stunned = dizzy (starts at the bonk and is standing again at 1.8 s, as now). The red flash tints this copy of the model. No dust or stars in the model: the game already makes them. "stomped" recovers at 2 s only so the gallery can loop.',
};

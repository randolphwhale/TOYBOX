// The Boss Builder's boss: a horned purple pear with huge mittens. Second round, plain as a real 3DS boss (dev/remodel/DETAIL.md):
// body, face, arms, horns, crown, feet. Modelled at the game's default boss size, 2.2, in metres.
import * as K from '../kit.js';
const { V3, THREE, TAU, mix, clamp, sstep } = K;
const BASE = 2.2, HORN = '#fff0d2', GOLD = '#ffc928', DARK = '#33204a', INK = '#24123a', RED = '#7a1838', TONGUE = '#ff7f9a';
const blend = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const sizeOf = (o = {}) => clamp((typeof o.size === 'number' ? o.size : o.bossSize) || BASE, 1, 4);

// ---------- the face: one picture for each mood. The slanted eyes only come out for attacks and low health
const FACE = { cy: 1.47, w: 1.75, h: 1.36 }, faces = {};
const face = (mode) => faces[mode] ||= K.sticker(192, (g) => {
  const cross = mode === 'dizzy' || mode === 'ouch', mad = mode === 'angry' || mode === 'roar';
  for (const s of [-1, 1]) {
    const x = s * 0.42, y = 0.42;
    if (mode === 'shut') K.line(g, [[x - 0.26, y], [x, y - 0.18, x + 0.26, y]], INK, 0.09);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.2, y + 0.2], [x + 0.2, y - 0.2]], INK, 0.11); K.line(g, [[x - 0.2, y - 0.2], [x + 0.2, y + 0.2]], INK, 0.11); }
    else if (mode === 'ouch') K.line(g, [[x + s * 0.2, y + 0.22], [x - s * 0.18, y], [x + s * 0.2, y - 0.22]], INK, 0.11);
    else {
      const a = mad ? 0.16 : 0.29, sl = mad ? 0.17 : -0.05; // the top of the eye is simply cut off: level at rest, slanted when angry
      g.save(); K.poly(g, [[x - 0.5, y - 1], [x + 0.5, y - 1], [x + 0.5, y + a + s * sl], [x - 0.5, y + a - s * sl]]); g.clip(); K.oval(g, x, y, 0.34, 0.42, '#ffffff');
      const px = x - s * 0.07, py = y - (mad ? 0.1 : 0.03); K.oval(g, px, py, 0.17, 0.24, INK); K.oval(g, px + 0.06, py + 0.1, 0.06, 0.075, '#ffffff');
      g.restore();
    }
  }
  const mouth = (w, top, bottom, cy) => { // a wide bowl: nearly flat on top, round below
    const path = () => K.poly(g, [[-w, cy + top], [0, cy - top * 0.6, w, cy + top], [w * 0.92, cy - bottom, 0, cy - bottom], [-w * 0.92, cy - bottom, -w, cy + top]], RED); path(); g.save(); g.clip(); K.oval(g, 0, cy - bottom - 0.02, w * 0.5, bottom * 0.62, TONGUE); g.restore();
  };
  if (mode === 'roar') { K.oval(g, 0, -0.47, 0.6, 0.42, RED); g.save(); g.clip(); K.oval(g, 0, -0.86, 0.38, 0.28, TONGUE); g.restore(); }
  else if (cross) K.oval(g, 0, -0.38, mode === 'ouch' ? 0.3 : 0.26, mode === 'ouch' ? 0.2 : 0.15, RED);
  else if (mode === 'angry') K.line(g, [[-0.56, -0.42], [0, -0.22, 0.56, -0.42]], INK, 0.1);
  else mouth(0.8, 0.12, 0.4, -0.3);
}, FACE.w / FACE.h);

// ---------- shapes, cut once
const cache = {};
function shapes() {
  if (cache.body) return cache;
  cache.body = K.loft([[0.15, 0.3, 0.28, -0.12], [0.2, 0.74, 0.68, -0.12], [0.46, 1.1, 1.0, -0.12], [0.85, 1.2, 1.08, -0.08], [1.25, 1.12, 1.0, 0.0], [1.65, 0.95, 0.86, 0.12], [2.0, 0.76, 0.7, 0.24], [2.27, 0.5, 0.48, 0.32], [2.38, 0.16, 0.16, 0.35]], { seg: 22, rings: 11 });
  cache.face = K.patch(cache.body, { ...FACE, lift: 0.008 });
  // the right arm, mitten and thumb in one skin; the left is its mirror
  cache.arm = K.sculpt([
    { t: 'limb', a: [0.84, 1.56, 0.06], b: [1.36, 1.16, 0.12], r: [0.31, 0.27], joint: 'armR', k: 0.05 },
    { t: 'limb', a: [1.36, 1.16, 0.12], b: [1.45, 0.86, 0.24], r: [0.27, 0.26], joint: 'foreR', k: 0.05 },
    { t: 'ball', p: [1.48, 0.47, 0.32], r: [0.43, 0.42, 0.5], joint: 'handR', k: 0.08 },
    { t: 'limb', a: [1.2, 0.68, 0.5], b: [1.08, 0.66, 0.74], r: [0.2, 0.18], joint: 'handR', k: 0.07 },
  ], { res: 12, joints: ['armR', 'foreR', 'handR'] });
  cache.horn = K.tube([V3(0.45, 1.98, 0.2), V3(0.86, 2.08, 0.18), V3(1.1, 2.32, 0.18), V3(1.08, 2.7, 0.24)], (v) => 0.23 * Math.sqrt(1 - Math.pow(v, 1.7) * 0.97), (v) => 0.23 * Math.sqrt(1 - Math.pow(v, 1.7) * 0.97), { seg: 9, rings: 7, up: V3(0, 0, 1) });
  // crown: a thick band whose top edge rises into five points
  cache.crown = K.crease(K.skinGrid(20, 4, (u, v) => { const a = u * TAU, j = Math.round(v * 4) % 4, x = u * 5, d = Math.abs(x - Math.round(x)) * 2, y = j === 1 || j === 2 ? 0.2 + 0.24 * (1 - d) : 0, r = (j > 1 ? 0.3 : 0.38) + y * 0.22; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }), 50);
  cache.foot = K.lumpy(K.ball(0.4, 0.28, 0.55, 12), (v) => { v.y = Math.max(v.y, -0.1) + 0.1; v.x *= 1 + v.z * 0.35; });
  return cache;
}

function build(o = {}) {
  const S = shapes(), M = new K.Model('boss'), color = o.color || '#8a4ad8', phase = clamp(Math.round(o.phase || 1), 1, 3), white = K.mat('#ffffff');
  M.joint('all'); M.joint('hips', 'all', [0, 0.3, 0]); M.joint('chest', 'hips', [0, 0.65, 0]); M.joint('crown', 'chest', [0, 1.29, 0.33], [0.16, 0.15, -0.1]);
  M.each((s, k) => { M.joint('arm' + k, 'chest', [s * 0.9, 0.57, 0.06]); M.joint('fore' + k, 'arm' + k, [s * 0.46, -0.36, 0.06]); M.joint('hand' + k, 'fore' + k, [s * 0.09, -0.32, 0.12]); M.joint('foot' + k, 'all', [s * 0.54, 0, 0.32], [0, s * 0.22, 0]); });
  const bend = (x, y) => { const t = sstep(0.45, 1.5, y); return { hips: 1 - t, chest: t }; }, paint = (g) => K.gradY(g, 0.1, 2.1, blend(color, '#1c0a3c', 0.42), color);
  M.skin(paint(S.body.clone()), white, ['hips', 'chest'], { weight: bend });
  const eyes = K.stickerMat(face('calm')).clone();
  M.skin(S.face.clone(), eyes, ['hips', 'chest'], { weight: bend, name: 'face' });
  M.each((s, k) => {
    M.skin(paint(s > 0 ? S.arm.clone() : K.mirrorX(S.arm)), white, ['arm' + k, 'fore' + k, 'hand' + k]);
    M.add(s > 0 ? S.horn : K.mirrorX(S.horn), K.mat(HORN), 'chest', { p: [0, -0.95, 0] });
    M.add(S.foot, K.mat(DARK), 'foot' + k); M.socket('palm' + k, 'hand' + k, [0, -0.37, 0.1]);
  });
  M.add(S.crown, K.mat(GOLD, { finish: 'satin' }), 'crown', { s: 1.18 });
  M.socket('headTop', 'crown', [0, 0.2, 0]); M.socket('mouth', 'chest', [0, 0.3, 0.9]);
  M.root.userData.boss = { eyes, rest: phase > 2 ? 'angry' : 'calm' }; M.root.scale.setScalar(sizeOf(o) / BASE); return M.bake();
}

// ---------- movement
const keys = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) return mix(l[i - 1][1], l[i][1], K.ease((t - l[i - 1][0]) / (l[i][0] - l[i - 1][0]))); return l[l.length - 1][1]; };
const _g = V3(), _i = new THREE.Matrix4(), _q = new THREE.Quaternion(), _h = new THREE.Quaternion();
// mittens rest on the floor instead of sinking into it: the shoulder gives way. press (0 to 1) also pulls them down onto it
function ground(group, J, press = 0) {
  group.updateMatrixWorld(true); _i.copy(group.matrixWorld).invert();
  for (const k of 'LR') {
    const low = _g.set(0, -0.37, 0.08).applyMatrix4(J['hand' + k].matrixWorld).applyMatrix4(_i).y - 0.43; if (low > 0 && !press) continue;
    J['arm' + k].parent.getWorldQuaternion(_h).invert(); _g.set(0, 1, 0).applyQuaternion(group.getWorldQuaternion(_q)).applyQuaternion(_h); J['arm' + k].position.addScaledVector(_g, low > 0 ? -low * press : -low);
  }
}
function animate(group, t, { anim = 'idle' } = {}) {
  const J = group.userData.model.rest(), B = group.userData.boss, W = K.wave, s = Math.sin; let mode = t % 3.7 < 0.13 ? 'shut' : B.rest, press = 0;
  const add = (j, x = 0, y = 0, z = 0) => { J[j].rotation.x += x; J[j].rotation.y += y; J[j].rotation.z += z; }, squash = (k) => J.all.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
  const arms = (x, z = 0, e = 0) => { add('armL', x, 0, -z); add('armR', x, 0, z); add('foreL', e); add('foreR', e); }, crownHop = (u, h) => { J.crown.position.y += h * Math.max(0, s(clamp(u, 0, 1) * Math.PI)); };
  if (anim === 'idle') { // heavy breathing, a slow sway, mittens swinging behind it
    const b = W(t, 0.4), q = W(t, 0.2); J.chest.scale.set(1 + 0.025 * b, 1 + 0.02 * b, 1 + 0.025 * b); add('hips', 0.02 * b, 0, 0.03 * q); add('chest', 0.02 * b, 0.05 * q, 0.03 * W(t, 0.2, -0.08)); arms(0.07 * W(t, 0.4, -0.15), 0.05 + 0.05 * W(t, 0.4, -0.1), -0.08); add('crown', 0, 0, 0.04 * W(t, 0.2, -0.15));
  } else if (anim === 'walk') { // a rolling stomp: weight goes right over the planted foot
    const w = t * TAU / 1.2, S = s(w), C = Math.cos(w), hit = Math.exp(-((w / Math.PI + 0.5) % 1) * 5); squash(0.06 * hit); J.all.position.x = -S * 0.1; add('hips', 0.08, S * 0.14, S * 0.13); add('chest', 0.04 + 0.05 * hit, -S * 0.2, -S * 0.04);
    for (const [k, q] of [['L', 1], ['R', -1]]) { J['foot' + k].position.z += q * C * 0.3; J['foot' + k].position.y += 0.2 * Math.max(0, -q * S); add('foot' + k, -0.3 * Math.max(0, -q * S) * q * -C); add('arm' + k, q * C * 0.55, 0, q * -0.08); add('fore' + k, -0.15 - 0.25 * Math.max(0, -q * C)); }
    add('crown', 0, 0, -S * 0.08);
  } else if (anim === 'slam') { // 1.1 s of warning, contact at 1.3 s
    const u = t % 3, up = keys(u, [[0.05, 0], [0.65, 1], [1.12, 1.06], [1.28, 0]]), dn = keys(u, [[1.14, 0], [1.3, 1], [2.05, 1], [2.6, 0]]), j = K.jelly(u - 1.3, 3, 4.5), hold = u > 0.65 && u < 1.12 ? 1 : 0;
    squash(-0.08 * up + 0.16 * j); add('hips', -0.14 * up + 0.28 * dn, 0, hold * s(t * 50) * 0.012); add('chest', -0.12 * up + 0.26 * dn); arms(-2.75 * up - 0.85 * dn, 0.06 * up - 0.1 * dn, -0.25 * up - 0.1 * dn);
    press = u < 1.6 ? sstep(1.22, 1.3, u) : dn; crownHop((u - 1.3) / 0.45, 0.4); add('crown', 0, 0, 0.25 * j); mode = u > 0.25 && u < 1.2 ? 'angry' : u >= 1.2 && u < 1.9 ? 'roar' : mode;
  } else if (anim === 'roar') {
    const u = t % 3, inh = keys(u, [[0, 0], [0.6, 1], [0.8, 1], [0.95, 0]]), r = keys(u, [[0.8, 0], [0.95, 1], [2.1, 1], [2.6, 0]]), sh = r * s(t * 45) * 0.02;
    squash(0.09 * inh - 0.07 * r); J.chest.scale.set(1 + 0.08 * inh, 1, 1 + 0.08 * inh); add('hips', -0.12 * inh + 0.16 * r, 0, sh); add('chest', -0.14 * inh - 0.12 * r, sh, sh); arms(0.35 * inh + 0.15 * r, 0.12 * inh + 0.95 * r + sh * 2, -0.4 * r); J.crown.position.y += 0.05 * Math.abs(s(t * 22)) * r; mode = r > 0.3 ? 'roar' : inh > 0.4 ? 'shut' : mode;
  } else if (anim === 'dizzy') { // the opening, while he takes double damage: arms limp, body rolling round
    const a = t * TAU / 2.4, q = s(a), c = Math.cos(a); add('hips', 0.06 + 0.08 * c, 0, 0.1 * q); add('chest', 0.1 + 0.09 * Math.cos(a - 0.6), 0, 0.12 * s(a - 0.6)); add('armL', -0.2 + 0.2 * s(a - 1.1), 0, 0.14 * s(a - 1)); add('armR', -0.2 - 0.2 * s(a - 1.1), 0, 0.14 * s(a - 1)); add('crown', 0, 0, -0.12 + 0.1 * s(a - 1.3)); mode = 'dizzy';
  } else if (anim === 'hurt') {
    const u = t % 1.4, k = keys(u, [[0, 0], [0.07, 1], [0.35, 0.8], [0.95, 0]]), j = K.jelly(u - 0.06, 3.5, 4.5); squash(0.12 * j); add('hips', -0.2 * k); add('chest', -0.16 * k, 0.2 * k, 0.08 * j); arms(-0.5 * k, 0.75 * k + 0.1 * j, -0.5 * k); J.all.position.z = -0.12 * k; crownHop(u / 0.55, 0.32); add('crown', 0, 0, 0.25 * j); if (k > 0.2) mode = 'ouch';
  } else if (anim === 'defeated') { // teeters, sits down with a bump, and the crown comes back down crooked
    const u = t % 5.5, back = 1 - sstep(4.7, 5.2, u), sit = keys(u, [[0.9, 0], [1.25, 1]]) * back, sl = keys(u, [[1.4, 0], [2.2, 1]]) * back, j = u > 1.25 ? K.jelly(u - 1.25, 2.6, 3.5) : 0, tt = u < 1.1 ? s(u * 9) * (1 - sit) * sstep(0, 0.25, u) : 0;
    squash(0.2 * j); J.hips.position.y -= 0.14 * sit; J.hips.position.z -= 0.2 * sit; add('hips', -0.2 * sit, 0, tt * 0.13); add('chest', 0.3 * sl - 0.1 * sit * (1 - sl), 0, tt * 0.08 + 0.12 * sl); arms(-0.1 * sl, 0.7 * (sit - sl) + Math.abs(tt) * 0.5 + 0.12 * sl, -0.1 * sl);
    for (const [k, q] of [['L', -1], ['R', 1]]) { J['foot' + k].position.y += 0.34 * sit; J['foot' + k].position.z += 0.42 * sit; J['foot' + k].position.x += q * 0.1 * sit; add('foot' + k, -1.15 * sit, q * 0.2 * sit); }
    crownHop((u - 1.25) / 0.6, 0.7); const c = sstep(1.35, 1.8, u) * back; add('crown', 0.12 * c, 0, -0.5 * c); J.crown.position.x += 0.16 * c; J.crown.position.y -= 0.1 * c; mode = u > 0.1 && u < 0.95 ? 'ouch' : u < 4.8 && u > 0.9 ? 'dizzy' : mode;
  } else if (anim === 'bounced') { // Lad lands on his head
    const u = t % 1.6, k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.5, 4); squash(0.26 * k); arms(0, 0.35 * k); crownHop((u - 0.05) / 0.5, 0.25); add('crown', 0, 0, 0.2 * K.jelly(u - 0.1, 2.4, 4)); if (u < 0.6) mode = 'ouch';
  }
  ground(group, J, press); const m = face(mode); if (B.eyes.map !== m) B.eyes.map = m;
}

export default {
  id: 'boss_core', label: 'Boss Builder', family: 'Enemies', old: 'boss_core',
  blurb: 'The big round purple boss of the original, with his cream horns, gold crown and dark feet. He now has a heavy pear shape and two huge mittens to slam with, and he only looks angry when he attacks or is nearly beaten.',
  build, animate, anims: ['idle', 'walk', 'slam', 'roar', 'dizzy', 'hurt', 'defeated', 'bounced'],
  hitbox: (o = {}) => { const k = sizeOf(o) / BASE; return [
    { type: 'cylinder', size: [1.12, 1.15], pos: [0, 0.18, -0.06], note: 'belly: solid' },
    { type: 'cylinder', size: [0.86, 0.75], pos: [0, 1.33, 0.1], note: 'shoulders and face: solid' },
    { type: 'cylinder', size: [0.6, 0.65], pos: [0, 2.08, 0.28], bouncy: true, note: 'head and crown: a stomp lands here and bounces' },
    { type: 'sphere', size: [0.46], pos: [-1.48, 0.47, 0.32], note: 'left mitten: solid, moves with the hand' },
    { type: 'sphere', size: [0.46], pos: [1.48, 0.47, 0.32], note: 'right mitten: solid, moves with the hand' },
    { type: 'box', size: [1.9, 0.3, 1.1], pos: [0, 0, 0.36], note: 'feet' },
  ].map((h) => ({ ...h, size: h.size.map((v) => +(v * k).toFixed(3)), pos: h.pos.map((v) => +(v * k).toFixed(3)) })); },
  variants: [{ label: 'Boss' }, { label: 'Nearly beaten (phase 3)', opts: { phase: 3 } }, { label: 'Another colour', opts: { color: '#2f9e8f' } }, { label: 'Smallest (size 1)', opts: { bossSize: 1 } }, { label: 'Largest (size 4)', opts: { bossSize: 4 } }],
  bounce: 'The whole body squashes and wobbles, the arms swing out and the crown hops.',
  notes: 'Boss size 1 to 4: pass size as a number, or bossSize; 2.2 is the size it was modelled at and the hitbox follows. color is the skin. phase 3 changes only the resting face, to angry. No weak-spot button: in the game the whole boss is open while "dizzy" plays, and Climb the Giant uses the head. Slam: warning until 1.1 s, contact at 1.3 s, 3 s long. Roar: the shout runs 0.95 to 2.1 s of 3 s. Hurt 1.4 s, dizzy loops at 2.4 s. "defeated" gets up at 4.7 s only so the gallery can loop: hold it before then. Horns are walk-through on purpose. Joints: all, hips, chest, crown, armL/R, foreL/R, handL/R, footL/R. Sockets: headTop, mouth, palmL, palmR.',
};

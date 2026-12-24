// Raider Fighter: a fat seed with red wings. Body, wings, tail fins, one amber window, two glowing nozzles, two plain gun stubs. No face, no pilot.
import * as K from '../kit.js';
const { V3, TAU, mix, sstep } = K;
const CY = 0.54, RED = '#ee3b34', AMBER = '#ffb52e', DARK = '#2b2d3a', HOT = '#ff8a2a'; // CY = height of the middle of the craft

// a fat rounded blade along +X, used for the wings and the fins: root and tip = [x, y, z middle, half length, half thickness]
const blade = (a, b, rings = 5, seg = 8) => K.skinGrid(seg, rings, (u, q) => {
  const v = 1 - (1 - q) ** 1.5, r = q > 0.6 ? Math.sqrt(1 - ((v - 0.747) / 0.27) ** 2) : 1, [x, y, z, w, h] = a.map((n, i) => mix(n, b[i], v)), c = Math.cos(u * TAU);
  return V3(x, y + Math.sin(u * TAU) * h * mix(1, r, 0.6), z + c * w * r);
}, { capB: true });
const cache = {};
function shapes() {
  if (cache.body) return cache; const C = cache, lie = (g) => K.place(g, { r: [Math.PI / 2, 0, 0] }); // lofts point up; lie() turns them to face +Z
  C.body = K.gradY(lie(K.loft([[-1.05, 0.42, 0.28, -0.04, 2.3], [-0.66, 0.6, 0.44, -0.02], [0, 0.71, 0.54, 0], [0.6, 0.64, 0.49, 0.02], [1.02, 0.42, 0.33, 0.05], [1.22, 0.15, 0.12, 0.07]], { seg: 14, rings: 6 })), -0.5, 0.5, '#2f3140', '#4b4e62');
  C.window = K.place(K.loft([[-0.12, 0.35, 0.41], [0.08, 0.34, 0.4], [0.23, 0.24, 0.28], [0.29, 0.09, 0.11]], { seg: 12, rings: 4, capA: false }), { p: [0, 0.35, 0.46], r: [0.34, 0, 0] });
  C.wing = blade([0.3, -0.06, 0.06, 0.7, 0.15], [1.6, 0.12, -0.4, 0.4, 0.075]);
  C.fin = blade([0, 0, 0, 0.38, 0.12], [0.76, 0, -0.3, 0.24, 0.075], 4, 6);
  C.nozzle = lie(K.loft([[-0.2, 0.25, 0.25], [-0.15, 0.265, 0.265], [0.3, 0.18, 0.18]], { seg: 8, rings: 2, capB: false }));
  C.flame = K.place(K.gradY(K.loft([[-0.42, 0.03, 0.03], [-0.22, 0.14, 0.14], [0, 0.19, 0.19]], { seg: 8, rings: 2, capB: false }), -0.4, -0.02, HOT, '#ffe27a'), { r: [Math.PI / 2, 0, 0] });
  C.gun = lie(K.loft([[-0.3, 0.02, 0.02], [0, 0.12, 0.12], [0.28, 0.1, 0.1]], { seg: 8, rings: 2, capA: false }));
  return C;
}
function build({ size = 'm', color = RED } = {}) {
  const C = shapes(), M = new K.Model('raider'), red = K.mat(color, { finish: 'satin' }), dark = K.mat(DARK, { finish: 'satin' }), fire = K.glow('#ffffff', { vertexColors: true });
  fire.vertexColors = true;
  M.joint('vis', null, [0, CY, 0]); M.add(C.body, K.mat('#ffffff', { finish: 'satin' }), 'vis');
  M.add(C.window, K.mat(AMBER, { finish: 'gloss', emissive: '#ff9a1e', glow: 0.25 }), 'vis', { s: size === 's' ? [1.18, 1.18, 1.12] : 1 });
  M.joint('thrust', 'vis', [0, 0.03, -1.255]);
  M.each((s, k) => {
    M.joint('wing' + k, 'vis', [s * 0.3, -0.06, 0]); M.add(C.wing, red, 'wing' + k, { p: [-s * 0.3, 0.06, 0], s: [s, 1, 1] });
    M.joint('fin' + k, 'vis', [s * 0.32, 0.22, -0.7], [0, 0, s * -0.38]); M.add(C.fin, red, 'fin' + k, { r: [0, 0, Math.PI / 2], s: size === 'l' ? 1.25 : 1 });
    M.add(C.nozzle, dark, 'vis', { p: [s * 0.27, 0.03, -1.06] }); M.add(C.flame, fire, 'thrust', { p: [s * 0.27, 0, 0], shadow: false });
    M.joint('gun' + k, 'wing' + k, [s * 0.56, 0.02, 0.44]); M.add(C.gun, dark, 'gun' + k);
    M.socket('muzzle' + k, 'gun' + k, [0, 0, 0.32]);
  });
  if (size === 'xl') M.add(C.fin, red, 'vis', { p: [0, 0.24, -0.7], r: [0, 0, Math.PI / 2], s: 1.2 });
  return M.bake();
}

const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t)); // up between a and b, down between c and d
function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), W = K.wave, v = J.vis; let burn = 1;
  const flap = (a, fin = 0) => M.each((s, k) => { J['wing' + k].rotation.z += s * a; J['fin' + k].rotation.z -= s * fin; });
  const life = (k) => { v.position.y += 0.05 * k * W(t, 0.5); v.rotation.z += 0.05 * k * W(t, 0.25); v.rotation.x += 0.03 * k * W(t, 0.5, 0.2); flap(0.05 * k * W(t, 0.5, -0.2)); };
  if (anim === 'attack') { // rears back, lunges, then left, right, left, right
    const u = t % 2.4, wind = bump(u, 0, 0.42, 0.46, 0.62), go = bump(u, 0.48, 0.64, 1.55, 2.15); life(0.3);
    v.position.z += -0.3 * wind + 0.26 * go; v.rotation.x += -0.24 * wind + 0.09 * go; flap(0.24 * wind - 0.08 * go); burn = 1 - 0.5 * wind + 0.8 * go;
    for (let i = 0; i < 4; i++) { const q = u - 0.66 - i * 0.24, k = i % 2 ? 'R' : 'L', s = i % 2 ? 1 : -1; if (q < 0 || q > 0.4) continue; const r = q < 0.03 ? q / 0.03 : Math.exp((0.03 - q) * 11); J['gun' + k].position.z -= 0.2 * r; v.rotation.y -= s * 0.07 * r; v.position.z -= 0.06 * r; }
  } else if (anim === 'bank') { // a small dip the wrong way, then a held lean; one side, then the other
    const u = (t % 5) / 5, side = u < 0.5 ? 1 : -1, q = (u % 0.5) * 2, lean = side * (bump(q, 0.14, 0.4, 0.68, 0.96) - 0.15 * bump(q, 0, 0.09, 0.1, 0.22)); life(0.4);
    v.rotation.z -= 0.95 * lean; v.rotation.y += 0.32 * lean; v.rotation.x -= 0.12 * Math.abs(lean); v.position.x += 0.18 * lean; flap(0.1 * Math.abs(lean)); burn = 1.1 + 0.5 * Math.abs(lean);
  } else if (anim === 'roll') { // breaking away: tips back, one quick barrel roll, overshoots and settles
    const u = t % 2.2, r = sstep(0.3, 0.95, u); life(0.4); v.rotation.z += 0.3 * bump(u, 0, 0.25, 0.3, 0.45) - TAU * r + (u > 0.9 ? -0.22 * Math.sin((u - 0.9) * 9) * Math.exp((0.9 - u) * 4) : 0); v.position.y += 0.35 * Math.sin(Math.PI * r); flap(-0.2 * bump(u, 0.3, 0.45, 0.8, 1.1)); burn = 1 + 1.1 * bump(u, 0.25, 0.4, 0.9, 1.4);
  } else if (anim === 'hit') { // knocked sideways, engines cough, wobbles level again
    const u = t % 2, sh = Math.exp(-u * 2.8), on = sstep(0, 0.06, u); life(0.3); v.rotation.z += 0.5 * sh * on * Math.cos(u * 11); v.rotation.y += 0.2 * sh * Math.sin(u * 9); v.position.y -= 0.22 * bump(u, 0, 0.2, 0.45, 1.5); v.position.z -= 0.2 * bump(u, 0, 0.06, 0.1, 0.8);
    flap(0.25 * sh * Math.sin(u * 24), 0.2 * sh * Math.sin(u * 20)); burn = 0.25 + 0.75 * sstep(0.6, 1.6, u) + 0.6 * Math.max(0, Math.sin(u * 19)) * sh;
  } else if (anim === 'bounced') { // Lad lands: the whole craft dips and squashes, wings fly up
    const u = t % 1.6, d = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.5, 3.8); life(0.3 * sstep(0.6, 1.2, u) * (1 - sstep(1.3, 1.6, u))); v.position.y -= 0.24 * d; v.scale.set(1 + 0.09 * d, 1 - 0.2 * d, 1 + 0.05 * d); flap(0.38 * d, 0.3 * d); burn = 1 - 0.4 * d;
  } else life(1);
  J.thrust.scale.set(1, 1, Math.max(0.1, burn * (1 + 0.12 * Math.sin(t * 41) + 0.06 * Math.sin(t * 67))));
}

export default {
  id: 'dogfight_raider', label: 'Raider Fighter', family: 'Enemies', build, animate, ground: 'none',
  blurb: 'A stubby toy jet: a dark body like a fat seed, broad red wings, two red tail fins, one round amber window and two glowing nozzles. The bat face, teeth and pilot are gone.',
  anims: ['idle', 'attack', 'bank', 'roll', 'hit', 'bounced'],
  hitbox: [
    { type: 'box', size: [1.24, 0.96, 2.2], pos: [0, 0.04, 0.08], bouncy: true, note: 'body' },
    { type: 'sphere', size: [0.35], pos: [0, CY + 0.32, 0.46], bouncy: true, note: 'window' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.05, 0.26, 1.1], pos: [s * 1.07, CY - 0.13, -0.2], bouncy: true, note: 'wing, with its gun' })),
    { type: 'box', size: [1.2, 0.72, 0.6], pos: [0, CY + 0.2, -0.95], note: 'tail fins' }],
  sizes: { s: { scale: 0.6, label: 'Tiny Raider', note: 'A bigger window.' }, l: { scale: 1.6, label: 'Big Raider', note: 'Taller tail fins.' }, xl: { scale: 2.5, label: 'Huge Raider', note: 'A third tail fin in the middle.' } },
  variants: [{ label: 'Red', opts: {} }, { label: 'Gold', opts: { color: '#f4b01e' } }, { label: 'Purple', opts: { color: '#a552ea' } }, { label: 'Green', opts: { color: '#3db54a' } }],
  bounce: 'The whole craft dips and squashes, and its wings and fins fly up.',
  notes: 'Origin is under the belly, as in the old model. Joint "vis" (the middle of the craft) rolls and pitches, "thrust" stretches on z to boost: both names are the ones dogfight.js already uses. wingL/R flex on z, finL/R on z, gunL/R slide back on -z. Bolts and their flash leave from sockets muzzleL and muzzleR. opts.color is the team colour: wings and fins only. The old fighter could not be stomped; "bounced" is there if Lad may now bounce off it.',
};

// Discus: a throwing toy that spins like a top. A fat rubber tyre with a domed lid set into it, three broad blades painted on the lid so
// that you can see it turn, and a button in the middle. Weapon space: origin = middle of the fist, +Z = away from the hand.
// The fist closes round the tyre. One draw call, one picture.
import * as K from '../kit.js';
import * as G from './_weapons_gear.js';
import { makeLad } from '../lad.js';
const { THREE, V3, TAU } = K;

export const RADIUS = 0.3, THICK = 0.15, HOLD = 0.2, HELD = 0.82; // of the disc; from the fist to its middle; a little smaller in the hand, so that it clears the ground as he runs
const DESIGN = { lid: '#ff6a3d', tyre: '#fff0da', blades: '#ffd23f', button: '#2fb7a6' };

// ---------- the picture
const pictures = new Map();
const picture = (picked) => G.kept(pictures, JSON.stringify(['lid', 'tyre', 'blades', 'button'].map((k) => picked?.[k])), () => paintAll(picked));
function paintAll(picked = {}) {
  const c = G.colours(DESIGN, picked), L = (s) => c('lid', s), T = (s) => c('tyre', s), B = (s) => c('blades', s), D = (s) => c('button', s);
  const A = G.atlas(256, {
    // seen from above, to the edge of the lid
    top: { at: [0, 0, 160, 160], shine: [0, 0.45], paint(g, w, h) {
      G.fill(g, w, h, L('#e84f2b')); K.oval(g, w / 2, h / 2, w * 0.47, h * 0.47, L());
      for (let i = 0; i < 3; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate(i * TAU / 3); blade(g, w * 0.5, B('#e79a1c'), 0.035); blade(g, w * 0.5, B(), 0); g.restore(); }
    } },
    tyre: { at: [160, 0, 96, 96], shine: [0, 0.12], paint(g, w, h) { G.fill(g, w, h, T()); G.fade(g, 0, h * 0.45, w, h * 0.55, T('#cfc0cf'), 0.75); } }, // up = the top of the tyre
    button: { at: [160, 96, 64, 64], shine: [0, 0.7], paint(g, w, h) { G.fill(g, w, h, D()); G.fade(g, 0, 0, w, h * 0.5, D('#1d8579'), 0.8); } },
    under: { at: [0, 160, 96, 96], shine: [0, 0.15], paint(g, w, h) { G.fill(g, w, h, L('#d9452a')); K.oval(g, w / 2, h / 2, w * 0.3, h * 0.3, L('#b8361f')); K.oval(g, w / 2, h / 2, w * 0.24, h * 0.24, L('#d9452a')); } },
  });
  return { A, mat: G.gearMat({ ...A, slant: true }) };
}
// a broad curved blade from the middle to the edge, like the ones on a paper windmill
function blade(g, R, color, drop) {
  g.save(); g.translate(R * drop, R * drop); g.beginPath(); g.moveTo(R * 0.2, -R * 0.2); g.quadraticCurveTo(R * 0.62, -R * 0.5, R * 0.86, -R * 0.12);
  g.quadraticCurveTo(R * 0.94, R * 0.14, R * 0.8, R * 0.32); g.quadraticCurveTo(R * 0.62, R * 0.02, R * 0.2, R * 0.2); g.closePath(); g.fillStyle = color; g.fill(); g.restore();
}

// ---------- the shape: turned round +Y, its middle at the origin
const LID_R = 0.212, SEG = 24;
function discGeo(A) {
  const flat = (R) => (x, y, z) => [0.5 + x / R / 2, 0.5 + z / R / 2], h = THICK / 2;
  const lid = K.lathe([[LID_R + 0.012, h * 0.62], [LID_R - 0.02, h * 0.98], [0.12, h * 1.32], [0.066, h * 1.42]], { seg: SEG, smoothing: 1 });
  const tyre = []; for (let i = 0; i <= 7; i++) { const a = -2.35 + 4.7 * i / 7; tyre.push([RADIUS - h * 0.92 + Math.cos(a) * h * 0.92 + (i === 0 || i === 7 ? -0.012 : 0), Math.sin(a) * h]); }
  const button = K.lathe([[0.076, h * 1.3], [0.074, h * 1.62], [0.056, h * 1.82], [0, h * 1.9]], { seg: 10, smoothing: 1 });
  const under = K.lathe([[0, -h * 0.5], [LID_R + 0.012, -h * 0.62]], { seg: SEG, smoothing: 1 });
  return K.merge([
    A.uv(lid, 'top', flat(LID_R + 0.012)),
    A.uv(K.lathe(tyre, { seg: SEG, smoothing: 1 }), 'tyre', (x, y) => [0.5, 0.5 + y / THICK]),
    A.uv(button, 'button', (x, y) => [0.5, (y - h * 1.3) / (h * 0.6)]),
    A.uv(under, 'under', flat(LID_R + 0.012)),
  ]);
}
let DISC;
// the disc alone, lying flat with its middle at the origin: what flies
export function disc(opts = {}) {
  const { A, mat } = picture(opts.palette), M = new K.Model('discus'), spin = M.joint('discSpin');
  M.add(DISC ??= discGeo(A), mat, spin, { name: 'discusBody' }); return M.root;
}
// the bare weapon. It stands on edge in his fist, the lid turned away from him
export function weapon(opts = {}) {
  const { A, mat } = picture(opts.palette), M = new K.Model('discus_held'), at = M.joint('disc', null, [0, 0, HOLD], [0, 0, -Math.PI / 2]);
  M.add(DISC ??= discGeo(A), mat, at, { name: 'discusBody' }); at.scale.setScalar(HELD); return M.root;
}

// ---------- 0 in the field
export function field(opts) {
  const M = new K.Model('discus_pickup'), f = M.joint('float', null, [0, 0.86, 0]), d = disc(opts); d.rotation.set(1.05, 0, 0.18); d.scale.setScalar(1.35); f.add(d); return M.root;
}
function animateField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; }

// ---------- 1 held
function onLad(opts) { const lad = makeLad(), g = new THREE.Group(), w = weapon(opts); w.rotation.x = Math.PI / 2; lad.J.handR.add(w); g.add(lad.root); Object.assign(g.userData, { lad, w }); return g; }
function animateHeld(g, t, { dt }) { g.userData.lad.pose(t, 'stand', dt); }
// ---------- 2 in the air
function flying(opts) { const M = new K.Model('discus_flying'), f = M.joint('float', null, [0, 0.95, 0]), d = disc(opts); f.add(d); M.root.userData.disc = d; return M.root; }
function animateFlying(g, t) { g.userData.model.rest().float.position.y += 0.02 * Math.sin(t * 5); g.userData.disc.getObjectByName('discSpin').rotation.y = t * 30; }

export const palette = [{ key: 'lid', label: 'Lid', design: DESIGN.lid }, { key: 'tyre', label: 'Rim', design: DESIGN.tyre }, { key: 'blades', label: 'Blades', design: DESIGN.blades }, { key: 'button', label: 'Button', design: DESIGN.button }];
export default {
  id: 'gear_discus', label: 'Discus', family: 'Weapons',
  blurb: 'A throwing toy that spins like a top: a fat cream rubber rim, an orange lid with three yellow blades, and a teal button.',
  palette,
  build: field, anims: ['idle'], animate: animateField,
  hitbox: [{ type: 'cylinder', size: [0.55, 1.6], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: onLad, animate: animateHeld, anims: ['hold'] },
    { label: 'Hovering', build: flying, animate: animateFlying, anims: ['spin'], hitbox: [{ type: 'sphere', size: [0.45], pos: [0, 0.95, 0], sensor: true, note: 'what it hits and gathers' }] },
  ],
  notes: `disc({ palette }) returns the flat disc, its middle at the origin, turning about +Y on the joint "discSpin". weapon({ palette }) is the same disc on edge in the fist. Radius ${RADIUS}, thickness ${THICK}.`,
};

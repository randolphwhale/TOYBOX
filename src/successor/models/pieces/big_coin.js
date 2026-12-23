// The big coin: same mint, same hat, richer build. A thick eight-lobed gold frame clamped round a disc of coloured enamel, which shows as the
// field on both faces and as a stripe round the edge.
import * as K from '../kit.js';
import { GOLD, goldMat, disc, relief, both, round, scaled, coin, pickupSpin } from './coin.js';
export const BIG_R = 0.7, LOBES = 8;
const ENAMEL = { red: ['#f0344a', '#c4142f'], teal: ['#16bfae', '#0b8a86'] };

export function bigCoin(M, parent, { enamel = 'red' } = {}) {
  const G = GOLD, R = BIG_R, [lit, dark] = ENAMEL[enamel];
  const shape = (t) => { const k = Math.abs(Math.cos(t * LOBES / 2)); return -0.1 * (1 - Math.pow(k, 0.8)); }, wave = { shape, shapeOf: (r) => K.sstep(R * 0.72, R * 0.93, r), seg: 48, turn: 0 };
  const zf = 0.07;
  const frame = disc([[R * 0.95, 0.036, -10, G.deep], [R, 0.066, 14, G.side], [R * 0.885, 0.135, 88, G.shine], [R * 0.745, zf - 0.004, 160, G.deep]], { ...wave, edge: false });
  const band = disc([[R * 0.962, 0.052, 0, lit]], wave), field = disc([[R * 0.775, zf, 105, dark], [0, zf - 0.008, 90, lit]], { seg: 24, edge: false });
  const crown = [[-0.45, -0.13], [-0.22, -0.17], [0, -0.182], [0.22, -0.17], [0.45, -0.13], [0.445, 0.03], [0.39, 0.18], [0.29, 0.3], [0.14, 0.38], [-0.14, 0.38], [-0.29, 0.3], [-0.39, 0.18], [-0.445, 0.03]];
  const cuff = [[-0.45, -0.47], [-0.24, -0.51], [0, -0.525], [0.24, -0.51], [0.45, -0.47], [0.54, -0.41], [0.57, -0.29], [0.56, -0.18], [0.5, -0.12], [0.25, -0.165], [0, -0.18], [-0.25, -0.165], [-0.5, -0.12], [-0.56, -0.18], [-0.57, -0.29], [-0.54, -0.41]];
  const o = { z0: zf - 0.01, z1: 0.122, inset: 0.034, base: G.pit };
  M.add(K.merge([frame, both(relief(scaled(cuff, R), { ...o, z1: 0.132, inset: 0.028, top: G.shine })), both(relief(scaled(crown, R), { ...o, top: G.face })), both(relief(round(0, 0.48 * R, 0.195 * R, 12), { ...o, inset: 0.035, z1: 0.12, dome: 0.013, top: G.shine }))]), goldMat(), parent, { p: [0, R, 0], name: 'bigCoinGold', receive: false });
  M.add(K.merge([band, field]), K.mat('#ffffff', { finish: 'gloss', vertexColors: true, env: 0.12, emissive: dark, glow: 0.25 }), parent, { p: [0, R, 0], name: 'bigCoinEnamel', receive: false });
}
export function build(o = {}) { const M = new K.Model('bigCoin'); M.joint('spin', null, [0, 0.1, 0]); bigCoin(M, 'spin', o); return M.bake(); }

export default {
  id: 'big_coin', label: 'Big Coin', family: 'Items', old: 'big_coin',
  blurb: 'Worth ten: a heavy gold frame with eight round lobes, set with bright enamel and the same bobble hat as the small coin.',
  build, anims: ['idle'],
  animate: (g, t) => { pickupSpin(g, t); },
  hitbox: [{ type: 'cylinder', size: [0.8, 1.6], sensor: true, note: 'pickup area, the same as now' }],
  variants: [{ label: 'Cherry enamel', opts: {} }, { label: 'Teal enamel', opts: { enamel: 'teal' } }],
  views: [
    { label: 'Big coin' },
    { label: 'Both coins, turning', build(o) { const M = new K.Model('mint'); for (let i = 0; i < 4; i++) { const a = M.joint('s' + i, null, [(i - 3.6) * 0.95, 0.1, 0]), b = M.joint('b' + i, null, [0.8 + i * 1.5, 0.1, 0]); a.userData.rest.r.y = b.userData.rest.r.y = i * Math.PI / 6; coin(M, a); bigCoin(M, b, o); } M.rest(); return M.root; }, animate: (g, t, { anim } = {}) => { const J = g.userData.model.rest(); if (anim === 'spin') for (const k in J) J[k].rotation.y = t * 4 - k[1] * 0.4; }, anims: ['still', 'spin'], hitbox: [] },
  ],
  notes: 'Two meshes (gold, enamel), two draw calls, no textures. Joint "spin" is the game\'s spin node, at y 0.1 as now. Uses coin.js from the same folder.',
};

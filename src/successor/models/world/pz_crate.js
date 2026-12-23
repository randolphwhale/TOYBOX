// Sokoban Crate: a padded wooden toy crate. Quilted coral cushions in a honey wood frame, with the star-in-circle badge that
// matches the goal tile. setLit(group, true) switches the badge to its "on goal" look. Nodes: starOff, starOn.
import { Model, M, rbox, pillow, warp } from '../worldkit.js';
import { T, glossMat, carved, inlay, emblemStar, emblemDisc } from './_pztoy.js';

const W = 1.92, H = 1.6, B = 0.27, PAD = 0xff6d80, HONEY = 0xffbf72, PALE = 0xffe2ae;
const litStar = () => M(0xfff07a, { kind: 'glow' });
export function setLit(g, on) { g.getObjectByName('starOff').visible = !on; g.getObjectByName('starOn').visible = !!on; }

export default {
  id: 'pz_crate', label: 'Sokoban Crate', family: 'Puzzle', size: [2, 1.6, 2],
  build(opts = {}) {
    const m = new Model(), wood = M(0xffffff, { tex: 'wood', emissive: 0xa8704a, glow: 0.24 }), gloss = glossMat(), cloth = M(0xffffff, { tex: 'cloth', emissive: 0xd86878, glow: 0.34 }), glow = litStar();
    const off = m.node('starOff'), on = m.node('starOn'), h = W / 2;
    // frame: twelve fat rails, let into eight paler corner blocks
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(rbox(B, H - 0.5, B, 0.06, { seg: 1 }), wood, { p: [sx * (h - 0.03 - B / 2), 0.25, sz * (h - 0.03 - B / 2)], tone: HONEY });
    for (const y of [0.02, H - 0.04 - B]) for (const s of [-1, 1]) {
      const gx = rbox(B, W - 0.5, B, 0.06, { seg: 1 }); gx.translate(0, -(W - 0.5) / 2, 0); gx.rotateZ(Math.PI / 2); m.add(gx, wood, { p: [0, y + B / 2, s * (h - 0.03 - B / 2)], tone: HONEY });
      const gz = rbox(B, W - 0.5, B, 0.06, { seg: 1 }); gz.translate(0, -(W - 0.5) / 2, 0); gz.rotateX(Math.PI / 2); m.add(gz, wood, { p: [s * (h - 0.03 - B / 2), y + B / 2, 0], tone: HONEY });
    }
    const K = 0.4; let n = 0;
    for (const y of [0, H - K]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { n++; const worn = n % 3 === 1 ? 0.1 : 0.03; // some corners have had a harder life
      const g = warp(carved(K, K, K, 0.12, {}, { steps: 2, bevel: 1 }), (v) => { const c = [sx, y ? 1 : -1, sz], d = v.x * c[0] + (v.y - K / 2) * c[1] + v.z * c[2], over = d - (K * 1.5 - 0.17 - worn); if (over > 0) { v.x -= c[0] * over / 3; v.y -= c[1] * over / 3; v.z -= c[2] * over / 3; } }, 0.5);
      m.add(g, wood, { p: [sx * (h - K / 2), y, sz * (h - K / 2)], tone: PALE }); }
    // cushions, each with its badge
    const side = [W - 0.5, H - 0.5], R = 0.4;
    for (let i = 0; i < 5; i++) {
      const top = i === 4, a = i * Math.PI / 2, [w, d] = top ? [W - 0.5, W - 0.5] : side, r = top ? [-Math.PI / 2, 0, 0] : [0, a, 0], dist = (top ? H : h) - 0.222, RR = top ? 0.55 : R;
      const place = (q) => (top ? [0, q, 0] : [Math.sin(a) * q, H / 2, Math.cos(a) * q]);
      const pad = pillow(w + 0.08, d + 0.08, 0.2, 0.09, 0.075, 4); pad.translate(0, -(d + 0.08) / 2, 0); m.add(pad, cloth, { p: place(dist), r, tone: PAD, ao: true });
      const f = dist + 0.137; m.add(inlay(emblemDisc(RR), 0.05, { bevel: 0.03, round: 0 }), gloss, { p: place(f), r, tone: T.cream });
      m.add(inlay(emblemDisc(RR * 0.8, 20), 0.008, { bevel: 0.004, round: 0 }), gloss, { p: place(f + 0.05), r, tone: T.plum });
      const star = () => inlay(emblemStar(RR), 0.034, { round: 0.05, bevel: 0.022, steps: 1 }); m.add(star(), gloss, { in: off, p: place(f + 0.054), r, tone: 0xffd23c }); m.add(star(), glow, { in: on, p: place(f + 0.054), r, ao: false });
      m.add(inlay(emblemDisc(RR * 0.81, 20), 0.012, { bevel: 0.004, round: 0 }), glow, { in: on, p: place(f + 0.05), r, tone: 0xffa24a, ao: false });
      m.add(inlay(emblemDisc(RR * 1.015), 0.052, { bevel: 0.032, round: 0 }), glow, { in: on, p: place(f), r, tone: 0xfff6c8, ao: false });
    }
    // bottom board, and one jade patch somebody sewed on
    m.add(rbox(W - 0.4, 0.12, W - 0.4, 0.03, { seg: 1 }), wood, { p: [0, 0.06, 0], tone: HONEY });
    for (const [q, z, tone] of [[0.13, 0.85, T.cream], [0.096, 0.87, T.jade]]) m.add(inlay([[-q, -q], [q, -q], [q, q], [-q, q]], 0.03, { round: 0.045, bevel: 0.012 }), gloss, { p: [0.475, 0.46, z], r: [0, 0, 0.2], tone, ao: false });
    const g = m.done({ ao: 0.4 }); setLit(g, opts.lit); return g;
  },
    variants: [{ label: 'Off the goal', opts: {} }, { label: 'On a goal, lit', opts: { lit: true } }],
  hitbox: [{ type: 'box', size: [W, H, W], note: 'solid, stand on it, fills one 2 m cell' }],
  notes: 'A padded toy crate: coral cushions in a honey wood frame with worn, pale corners and one sewn-on patch. The star in a circle is the same badge as the goal tile, on the top and all four sides, so the match is obvious. On a goal the whole badge lights up. It has no handles, because it can only be pushed. Solid and stackable.',
};

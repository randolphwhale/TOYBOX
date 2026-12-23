// Goal Tile (puzzle): a flat stone frame round a plum inlay with an empty star. A crate on it fills the star with light.
import { Model, TAU, starPts, rbox, lathe, sstep } from '../worldkit.js';
import { stone, enamel, brass, glow, flat, skirt, skirtMat, SAND, SAND2, PLUM, PLUM_DARK, JADE, LILAC } from './_puzzlelight.js';

const H = 0.95, B = 0.24; // half size, frame width
export function poseGoal(g, on, t = 0) { const l = g.getObjectByName('lit'), s = g.getObjectByName('skirt'); if (l) l.visible = on > 0.5; if (s) { s.visible = on > 0.02; s.scale.y = Math.max(0.01, on * (1 + Math.sin(t * 3.2) * 0.12)); } }
const fill = (t) => { const c = t % 4; return sstep(1.4, 1.7, c) * (1 - sstep(3.5, 3.8, c)); };

export default {
  id: 'pz_goal', label: 'Goal Tile', family: 'Puzzle', size: [2, 0.1, 2],
  build({ state } = {}) {
    const m = new Model(), S = stone(), E = enamel(), l = m.node('lit'), sk = m.node('skirt', [0, 0.01, 0]);
    // frame: four corner blocks and four long blocks
    const L = 2 * H - 2 * B - 0.05;
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4, s = Math.sin(a), c = Math.cos(a), q = H - B / 2;
      m.add(rbox(L, 0.07, B, 0.026), S, { p: [s * q, 0, c * q], r: [0, a, 0], tone: SAND });
      const w = B + 0.02; m.add(flat([[-w / 2, -w / 2, 0.05], [w / 2, -w / 2, 0.05], [w / 2, w / 2, 0.05], [-w / 2, w / 2, 0.05]], 0.085, { bevel: 0.026, bseg: 2, steps: 3 }), S, { p: [(s + c) * q, 0, (c - s) * q], tone: SAND2 });
      m.add(lathe([[0.062, 0], [0.05, 0.018], [0, 0.026]], { seg: 10, fillet: 0.01, steps: 1 }), brass(), { p: [(s + c) * q, 0.082, (c - s) * q], ao: false });
    }
    m.add(rbox(2 * (H - B) + 0.1, 0.034, 2 * (H - B) + 0.1, 0.01, { seg: 1 }), E, { tone: PLUM, ao: false });
    // jade leaves in the corners of the inlay
    for (let i = 0; i < 4; i++) m.add(flat([[0, -0.17, 0], [0.09, -0.02, 0.09], [0, 0.17, 0], [-0.09, -0.02, 0.09]], 0.028, { bevel: 0.01, bseg: 1, steps: 3 }), E, { p: [Math.sin((i + 0.5) * TAU / 4) * 0.79, 0.026, Math.cos((i + 0.5) * TAU / 4) * 0.79], r: [0, (i + 0.5) * TAU / 4 + TAU / 4, 0], tone: JADE, ao: false });
    // star in a circle
    m.add(lathe([[0.62, 0.03], [0.62, 0.068], [0.53, 0.068], [0.53, 0.03]], { seg: 40, fillet: 0.02, steps: 2 }), brass(), { ao: false });
    m.add(lathe([[0.54, 0.042], [0, 0.042]], { seg: 32 }), E, { tone: PLUM_DARK, ao: false });
    const star = (R, h) => flat(starPts(R, R * 0.56), h, { bevel: 0.016, bseg: 2, round: 0.05, steps: 3 });
    m.add(star(0.46, 0.04), E, { p: [0, 0.036, 0], tone: LILAC, ao: false });
    m.add(star(0.468, 0.044), glow(), { in: l, p: [0, 0.038, 0], tone: 0xffe45c, ao: false, shadow: false });
    m.add(lathe([[0.535, 0.045], [0, 0.045]], { seg: 32 }), glow(), { in: l, tone: 0xf08ad0, ao: false, shadow: false });
    m.add(skirt(0.985, 0.42), skirtMat(0xffe45c), { in: sk, ao: false, shadow: false });
    const g = m.done({ ao: 0.35 }); poseGoal(g, state === 'filled' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { poseGoal(g, state === 'filled' ? 1 : state === 'empty' ? 0 : fill(t), t); },
  variants: [{ label: 'Empty', opts: { state: 'empty' } }, { label: 'Filled (star and edge light up)', opts: { state: 'filled' } }],
  hitbox: [{ type: 'box', size: [1.92, 0.07, 1.92], sensor: true, note: 'flat floor tile: walk and push straight over it' }],
  notes: 'A flat tile with a sleeping star in a brass circle, set in plum enamel and framed with sandstone blocks. When the right block stands on it the star lights up, and because the block hides the star, a low curtain of golden light also rises round the edge of the cell.',
};

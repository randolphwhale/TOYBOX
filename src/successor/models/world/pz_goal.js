// Goal Tile, second round: a flat grape tile with a sunk star that waits for a crate. Nodes: empty, lit, skirt.
import { Model, THREE, M, rectPts, smooth } from '../worldkit.js';
import { shine, GRAPE } from './_plain.js';
import { slab, star, paintAll, CREAM } from './_p_puzzle.js';
const H = 0.95;
export function poseGoal(g, on, t = 0) { const l = g.getObjectByName('lit'), e = g.getObjectByName('empty'), s = g.getObjectByName('skirt'); if (l) l.visible = on > 0.5; if (e) e.visible = on <= 0.5; if (s) { s.visible = on > 0.02; s.scale.y = Math.max(0.01, on * (1 + Math.sin(t * Math.PI) * 0.12)); } }
const fill = (t) => { const c = t % 4; return THREE.MathUtils.smoothstep(c, 1.4, 1.7) * (1 - THREE.MathUtils.smoothstep(c, 3.5, 3.8)); };
export default {
  id: 'pz_goal', label: 'Goal Tile', family: 'Puzzle', size: [2, 0.1, 2],
  build({ state } = {}) {
    const m = new Model(), P = paintAll(), sk = m.node('skirt', [0, 0.02, 0]);
    m.add(slab(rectPts(2 * H, 2 * H).map(([x, y]) => [x, y, 0.22]), 0.06, { bevel: 0.025, steps: 2 }), P, { tone: CREAM });
    m.add(slab(rectPts(1.52, 1.52).map(([x, y]) => [x, y, 0.16]), 0.035, { bevel: 0.012, steps: 2 }), P, { p: [0, 0.045, 0], tone: GRAPE, ao: false });
    for (const on of [0, 1]) m.add(star(0.62, 0.03), on ? shine(0xffd21f, { emissive: 0xffc414, glow: 0.6 }) : shine(0xd6bcff), { in: m.node(on ? 'lit' : 'empty', [0, 0.068, 0]), ao: false, shadow: false });
    // a low curtain of light round the cell, because the crate hides the star
    const r = [[-0.98, -0.98], [0.98, -0.98], [0.98, 0.98], [-0.98, 0.98]], pos = []; for (let i = 0; i < 4; i++) { const a = r[i], b = r[(i + 1) % 4], v = (p, y) => pos.push(p[0], y, p[1]); v(a, 0); v(b, 0); v(b, 0.22); v(a, 0); v(b, 0.22); v(a, 0.22); }
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.add(smooth(g0, 0.9), M(0xffe45c, { kind: 'glow', opacity: 0.5, side: THREE.DoubleSide }), { in: sk, ao: false, shadow: false });
    const g = m.done({ ao: 0.25 }); poseGoal(g, state === 'filled' ? 1 : 0); return g;
  },
  animate(g, t, { state } = {}) { poseGoal(g, state === 'filled' ? 1 : state === 'empty' ? 0 : fill(t), t); },
  variants: [{ label: 'Empty', opts: { state: 'empty' } }, { label: 'Filled, star lit', opts: { state: 'filled' } }],
  hitbox: [{ type: 'box', size: [1.92, 0.07, 1.92], sensor: true, note: 'flat floor tile: walk and push straight over it' }],
  notes: 'A flat tile with the same star that sits on the crate lid, so the match is obvious. The star is pale while it waits and turns bright yellow when a crate stands on it. Because the crate then hides it, a low curtain of yellow light also rises round the cell.',
};

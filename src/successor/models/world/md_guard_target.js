import { Model, THREE, M, TAU, clamp, sstep, lathe, skinGrid, V3, heartPts, ball, paint, css } from '../worldkit.js';
// Second round, plain: one giant heart standing in a blue cup. The colour in the heart is the health that is left, like juice in a glass.
// Moving nodes: 'heart' (beats, turns), 'shield' (repair bubble, only in that state). opts.hp = 0..1, or a state.
import { shine, BLUE } from './_plain.js';
const HP = { healthy: 1, shield: 1, hurt: 0.5, critical: 0.2, lost: 0 }, PINK = 0xff4f7e, Y = 0.72, W = 2.15, STEPS = 16;
export const hpOf = (o = {}) => clamp(o.hp ?? HP[o.state || 'healthy'] ?? 1);
// one small picture for each sixteenth of health, shared by every heart of that colour
const juice = (hp, color) => { const k = Math.round((hp > 0 ? Math.max(1 / STEPS, hp) : 0) * STEPS), c = new THREE.Color(color).getHexString(), q = 0.16 + 0.76 * k / STEPS;
  return M(0xffffff, { kind: 'gloss', reflect: 0.06, glow: 0.14, tex: paint(`guard-${c}-${k}`, 8, 256, 0, (g, w, h) => { g.fillStyle = '#e9e4f6'; g.fillRect(0, 0, w, h); if (k) { g.fillStyle = css(color); g.fillRect(0, k === STEPS ? 0 : h * (1 - q), w, h); } }, { repeat: false }) }); };
export function setHealth(g, hp, color = PINK) { g.getObjectByName('heart').children[0].material = juice(clamp(hp), color); }
function pose(g, t, opts = {}) {
  const h = g.getObjectByName('heart'), hp = hpOf(opts); if (hp <= 0) { h.rotation.set(0, 0.3, -0.22); h.position.set(0.12, Y - 0.12, 0); return; }
  const T = hp > 0.6 ? 2 : hp > 0.3 ? 1 : 0.5, k = ((t % T) + T) % T / Math.min(T, 1), beat = Math.sin(clamp(k / 0.2) * Math.PI) + 0.6 * Math.sin(clamp((k - 0.24) / 0.2) * Math.PI);
  h.scale.set(1 + 0.05 * beat, 1 + 0.07 * beat, 1 + 0.05 * beat); h.rotation.y = 0.5 * Math.sin(t * TAU / 8);
  const s = g.getObjectByName('shield'); if (s) s.scale.setScalar(1 + 0.02 * Math.sin(t * TAU / 2));
}
export default {
  id: 'md_guard_target', label: 'Guard Core', family: 'Mode kit', size: [2.8, 3.5, 2.8], setHealth,
  build(opts = {}) {
    const m = new Model(), color = opts.color ?? PINK;
    m.add(lathe([[1.1, 0], [1.1, 0.14], [0.74, 0.32], [0.98, 0.66], [1.02, 0.86], [0.8, 0.86], [0.5, 0.6], [0, 0.55]], { seg: 14, fillet: 0.06, steps: 1, cos: 0.2 }), shine(BLUE), { shade: (x, y) => 0.86 + 0.14 * sstep(0, 0.7, y) });
    const pts = heartPts(W, 32), ys = pts.map((p) => p[1]), lo = Math.min(...ys), H = Math.max(...ys) - lo, mid = H * 0.56, L = [[0.001, 0.5], [0.45, 0.47], [0.84, 0.3], [1, 0], [0.84, -0.3], [0.45, -0.47], [0.001, -0.5]];
    const g = skinGrid(32, 6, (u, v) => { const [x, y] = pts[Math.round(u * 32) % 32], [k, z] = L[Math.round(v * 6)]; return V3(x * k, mid + (y - lo - mid) * k, z); }); // a plump pillow of a heart
    const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, 0.5, P.getY(i) / H);
    m.add(g, juice(hpOf(opts), color), { in: m.node('heart', [0, Y, 0]), ao: false });
    if (opts.state === 'shield') m.add(ball(1.55, 20, 12), M(0x8fe6ff, { kind: 'glass', opacity: 0.26 }), { in: m.node('shield', [0, 1.85, 0]), ao: false, shadow: false });
    const o = m.done({ ao: 0.35 }); pose(o, 0, opts); return o;
  },
  animate: pose,
  variants: [{ label: 'Full health', opts: {} }, { label: 'Half', opts: { state: 'hurt' } }, { label: 'Nearly lost', opts: { state: 'critical' } }, { label: 'Repaired, shield up', opts: { state: 'shield' } }, { label: 'Lost', opts: { state: 'lost' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [1.06, 0.86], pos: [0, 0, 0], note: 'solid cup' }, { type: 'cylinder', size: [0.62, 0.7], pos: [0, 0.86, 0], note: 'lower half of the heart' }, { type: 'cylinder', size: [0.98, 1.0], pos: [o.state === 'lost' ? 0.4 : 0, o.state === 'lost' ? 1.46 : 1.56, 0], note: 'upper half of the heart' },
    ...(o.state === 'shield' ? [{ type: 'sphere', size: [1.55], pos: [0, 1.85, 0], sensor: true, note: 'shield, foes cannot hurt it' }] : []),
  ],
  notes: 'One giant heart in a blue cup. The colour inside is the health that is left: it sinks as foes hurt the heart, so you can read it from any side. It beats calmly when full and fast when it is nearly lost, and an empty heart tips over.',
};

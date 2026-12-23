import { Model, THREE, lathe, clamp, mix, sstep } from '../worldkit.js';
// Second round, plain: a plump red tray and fat shiny spikes that pop out of round holes.
import { shine, plain, steel, INK } from './_plain.js';
import { slab } from './_p_hazard.js';
const TOP = 0.3, PITCH = 0.62, DOWN = { y: 0.16, sy: 0.42 }; // walkable top, spike spacing, pose of the `spikes` node when sunk into the tray
const dims = ({ size: s = [2, 0.85, 2] } = {}) => [Math.max(0.9, s[0]), Math.max(0.9, s[2])];
const row = (len) => { const n = Math.max(1, Math.round((len - 0.2) / PITCH)), p = (len - 0.2) / n; return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p); };
// ext: 1 up, 0 down (a little over 1 is a springy overshoot). shake: 0..1 warning rattle.
export function poseSpikes(g, ext, shake = 0, t = 0) {
  const s = g.getObjectByName('spikes'); s.position.set(Math.sin(t * 47) * 0.015 * shake, mix(DOWN.y, TOP - 0.02, Math.min(1, ext)), 0); s.scale.y = mix(DOWN.sy, 1, ext) + Math.abs(Math.sin(t * 26)) * 0.18 * shake;
}
function build(opts = {}) {
  const [w, d] = dims(opts), m = new Model(), S = m.node('spikes'), xs = row(w), zs = row(d), many = xs.length * zs.length > 16;
  m.add(slab(w, d, [[0.05, 0], [0, 0.06], [0.05, 0.24], [0.12, TOP]], { r: 0.3 }), shine(0xf0464f), { ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.25, y) });
  const spike = lathe(many ? [[0.215, 0], [0.1, 0.32], [0, 0.57]] : [[0.215, 0], [0.12, 0.27], [0.035, 0.53], [0, 0.57]], { seg: many ? 7 : 8, fillet: 0, cos: 0.2 }), hole = new THREE.CircleGeometry(0.25, many ? 7 : 12).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  for (const x of xs) for (const z of zs) {
    m.add(hole, plain(INK, { offset: 2 }), { p: [x, TOP + 0.006, z], ao: false, shadow: false });
    m.add(spike, steel(), { in: S, p: [x, 0, z], ao: false, shade: (a, y) => 0.72 + 0.4 * sstep(0, 0.4, y) });
  }
  const g = m.done({ ao: 0 }); poseSpikes(g, opts.state === 'down' ? 0 : 1); return g;
}
export default {
  id: 'spikes', label: 'Spike Trap', family: 'Hazards', size: [2, 0.85, 2], build,
  // the game's timing: up in 0.08 s, down in 0.3 s, half a second of rattling before they strike
  animate(g, t, opts = {}) {
    const c = ((t % 4) + 4) % 4;
    if (opts.state === 'down') { const q = c % 2; poseSpikes(g, 0, q > 1.4 ? Math.sin((q - 1.4) / 0.6 * Math.PI) : 0, t); return; }
    if (c < 2) poseSpikes(g, c < 0.08 ? c / 0.08 : 1 + Math.exp(-(c - 0.08) * 9) * Math.sin((c - 0.08) * 32) * 0.15); else { const f = clamp((c - 2) / 0.3); poseSpikes(g, 1 - f * f, c > 3.5 ? clamp((c - 3.5) / 0.12) : 0, t); }
  },
  variants: [{ label: 'Up', opts: {} }, { label: 'Down (safe for now)', opts: { state: 'down' } }, { label: 'Small 1 x 1 m', opts: { size: [1, 0.85, 1] } }, { label: 'Big 4 x 4 m', opts: { size: [4, 0.85, 4] } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, TOP, d], note: 'solid tray, stand on it when the spikes are down' }, ...(opts.state === 'down' ? [] : [{ type: 'box', size: [w - 0.1, 0.55, d - 0.1], pos: [0, TOP, 0], sensor: true, hurts: true, note: 'spikes, only while they are up' }])]; },
  notes: 'A plump red tray of fat shiny spikes. They sink into round dark holes, rattle for half a second and pop up again. The tray is always safe to stand on while they are down, and a bigger trap gets more spikes, not bigger ones.',
};

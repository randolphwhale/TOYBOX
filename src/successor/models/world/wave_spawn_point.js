import { Model, TAU, THREE, sstep, mix, lathe, extrude } from '../worldkit.js';
// Second round, plain: a round trapdoor of big teeth in one fat rim. It opens on a glowing hole.
import { shine, GRAPE, RED } from './_plain.js';
import { toy } from './_p_waves.js';
const LOOK = { small: { rim: GRAPE, pit: 0x5a2fa0, hot: 0xff7fd0 }, boss: { rim: RED, pit: 0xa81e3c, hot: 0xffb52e } };
const IN = 0.74, Z = 0.7;
// half a disc whose straight side is a zigzag; both halves mesh when shut
const jaw = (s) => { const o = [], n = 10; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; o.push([Math.cos(a) * IN, Math.sin(a) * IN, 0]); } const T = 7; for (let i = 1; i < T; i++) o.push([-IN + i / T * 2 * IN, (i % 2 ? -1 : 1) * 0.22 + 0.035, 0.02]); return s > 0 ? o : o.map(([x, y, r]) => [-x, -y, r]); };
const openAt = (t, o) => { if (o.open != null) return o.open; if (o.state === 'open') return 1; if (o.state !== 'opening') return 0; const k = (t / 3.2) % 1; return sstep(0.15, 0.25, k) * (1 - sstep(0.75, 0.88, k)) + 0.1 * Math.max(0, Math.sin(k / 0.15 * TAU * 2)) * (k < 0.15 ? 1 : 0); };
function pose(g, t, opts = {}) {
  const k = openAt(t, opts), snore = opts.state ? 0 : 0.04 * (1 + Math.sin(t * TAU / 3.2)); for (const n of ['teethTop', 'teethLow']) g.getObjectByName(n).scale.z = mix(1, 0.3, Math.max(k, snore));
  g.getObjectByName('glow').scale.setScalar(1 + 0.1 * Math.sin(t * TAU / 1.6));
}
export default {
  id: 'wave_spawn_point', label: 'Wave Spawn Point', family: 'Waves, stickers and boxes', size: [2, 0.2, 2],
  build(opts = {}) {
    const L = LOOK[opts.boss ? 'boss' : 'small'], m = new Model(), P = toy();
    m.add(lathe([[1, 0], [0.98, 0.1], [0.86, 0.19], [0.72, 0.17], [0.68, 0.02]], { seg: 20, fillet: 0.05, steps: 1, cos: 0 }), P, { tone: L.rim, ao: false, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.12, y) });
    m.add(new THREE.CircleGeometry(IN, 20).rotateX(-Math.PI / 2), P, { p: [0, 0.02, 0], tone: L.pit, ao: false });
    m.add(new THREE.CircleGeometry(0.46, 16).rotateX(-Math.PI / 2), shine(L.hot, { glow: 0.5 }), { in: m.node('glow', [0, 0.035, 0]), ao: false, shadow: false });
    for (const s of [-1, 1]) m.add(extrude(jaw(s), 0.08, { bevel: 0.03, round: 0.02, steps: 1, bseg: 1 }).rotateX(-Math.PI / 2).translate(0, 0, s * Z), P, { in: m.node(s > 0 ? 'teethTop' : 'teethLow', [0, 0.09, -s * Z]), tone: 0xfff3d6, shade: (x, y, z, nx, ny) => (ny > 0.8 ? 1.12 : 0.62), ao: false, shadow: false });
    const g = m.done({ ao: 0 }); pose(g, 0.6, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Shut', opts: {} }, { label: 'Opening', opts: { state: 'opening' } }, { label: 'Open', opts: { state: 'open' } }, { label: 'Boss, shut', opts: { boss: true } }, { label: 'Boss, open', opts: { boss: true, state: 'open' } }],
  hitbox: [{ type: 'cylinder', size: [0.98, 0.17], pos: [0, 0, 0], note: 'low enough to walk straight over, open or shut' }],
  notes: 'A round trapdoor made of two rows of big teeth. Just before enemies arrive the teeth pull apart and show a glowing hole. Ordinary points are purple and boss points are red. Pip can walk over it, open or shut.',
};

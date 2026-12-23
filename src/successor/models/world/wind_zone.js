// Gust Zone. One idea: you can SEE the wind. Painted ribbons with a full head and a thin tail race through the box, turn a loop and
// end in a snail curl; leaves tumble along with them, pennants on the corner pegs stream, and a pinwheel spins at the top.
//
// The wind blows to +Z, as in the original. dir 'up' = an upward gust. strength 1..20, mode 'gusts' | 'constant'. pow: fixes the force (0 calm .. 1).
import { frameLines } from './_zonebox.js';
import { Model, THREE, TAU, M, C, rng, clamp, mix, sstep, extrude, ball, lathe } from '../worldkit.js';
import { zone, zoneAnimate, zoneHitbox, ZDONE, ZONE, MOTIF } from './_zones.js';
import { gusts, windPath, lanes, breeze, swarm, runFx, where, hold, frac, crowd, leaf, wash, LEAF } from './_zonefx.js';

const SIZE = [4, 3, 4], CORAL = 0xff6f61, AQUA = ZONE.wind;
// floor: an arrow with two streaming tails (away from the front; the zone turns it round to +Z)
function drift(g) { g.lineWidth = 12; const L = (...p) => { g.beginPath(); g.moveTo(...p[0]); g.bezierCurveTo(...p[1], ...p[2], ...p[3]); g.stroke(); }; L([0, 32], [8, 18], [-8, 6], [0, -12]); L([-23, 30], [-16, 20], [-28, 10], [-23, 2]); L([23, 30], [30, 20], [16, 10], [23, 2]); g.lineWidth = 7; g.beginPath(); g.moveTo(0, -36); g.lineTo(24, -9); g.lineTo(-24, -9); g.closePath(); g.stroke(); g.fill(); }

function pinwheel(m, node, P) { // six folded paper sails round a coral button
  const sail = extrude([[0.0, 0.05, 0.02], [0.1, 0.0, 0.03], [0.3, 0.22, 0.12], [0.26, 0.44, 0.1], [0.03, 0.56, 0.05], [0.07, 0.3, 0.12]], 0.09, { bevel: 0.03, bseg: 1, steps: 2 });
  for (let i = 0; i < 6; i++) m.add(sail, P.toy, { in: node, r: [0, 0.32, i / 6 * TAU], order: 'ZYX', tone: i % 2 ? P.accent : 0x3fc4ee, shade: 1.15, ao: false });
  for (const s of [1, -1]) m.add(ball(0.13, 10, 6, 1, 1, 0.8), P.toy, { in: node, p: [0, 0, s * 0.06], tone: CORAL, shade: 1.15, ao: false });
}

const flowOf = (o) => breeze({ mode: o.mode, on: o.onTime ?? 2, off: o.offTime ?? 2, fixed: o.pow ?? null });
export default {
  id: 'wind_zone', label: 'Gust Zone', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE, [w, h, d] = size, up = opts.dir === 'up', force = clamp((opts.strength ?? 7) / 7, 0.2, 2.6), soft = Math.sqrt(force);
    zone(m, { size, color: AQUA, accent: CORAL, motif: up ? MOTIF.swirl : drift, turn: up ? 0 : 2, emblem: pinwheel }); frameLines(m, { size, color: 0xc4f0ff });
    const g = m.done(ZDONE), flow = flowOf(opts), R = rng(17), L = up ? h - 0.25 : d - 0.2, cw = w - 0.7, ch = up ? d - 0.7 : h - 0.95, big = clamp(Math.sqrt(Math.min(cw, ch, L) / 2.6), 1, 1.5), list = []; // big: in a huge zone the ribbons grow a little, instead of getting too many
    // ribbons: one per 3 square metres of cross-section and 4 metres of length
    const n = clamp(Math.round(cw * ch / 0.95 * Math.max(1, L / 6) * mix(0.75, 1.2, clamp(force / 2))), 4, 24), turn = up ? new THREE.Matrix4().makeRotationX(-TAU / 4) : null;
    lanes(n, cw, ch).forEach(([x, y], i) => { const k = i % 3, r = Math.min(0.36 * big, L * 0.15, ch * 0.24) * (0.85 + R() * 0.3), roll = up ? R() * TAU : (i % 2 ? 1 : -1) * (1.0 + R() * 0.55) + (y > 0.2 * ch ? (i % 2 ? 0.7 : -0.7) : 0), bend = Math.sign(Math.cos(roll)) * r;
      list.push({ path: windPath(L, { loop: k === 1 ? 0 : r, at: 0.25 + R() * 0.5, roll, curl: k === 2 ? 0 : r * 0.72, sway: 0.09 + R() * 0.05, ph: R() * 6 }), turn, c: up ? [x, h / 2, y] : [x + (k === 1 ? 0 : Math.sin(roll) * r * 0.8), 0.5 + ch / 2 + y - (k === 1 ? 0 : bend * 0.8), 0],
        len: mix(2.6, 4.2, clamp(force / 2)) * (0.85 + R() * 0.35) * big, w: 0.12 * big * mix(0.75, 1.15, clamp(force / 2)), ph: frac(i * 0.618 + 0.1), speed: 3.2 * force * (0.85 + R() * 0.3), edge: 0x4fc3f5, core: 0xffffff }); });
    // pennants on the pegs
    const top = 0.13 + clamp(h * 0.2, 0.2, 0.6) + 0.2; for (const sx of [-1, 1]) for (const sz of [-1, 1]) list.push({ flag: [sx * (w / 2 - 0.14), top + 0.08, sz * (d / 2 - 0.14) + (up ? 0 : 0.11)], len: Math.min(0.55, w * 0.22), w: 0.15, edge: CORAL, core: 0xfff6e2 });
    gusts(g, list, size, flow, { dir: up ? [0, 1, 0] : [0, 0, 1] });
    // leaves
    const N = crowd(w * h * d, 4.2, 5, 46), P = Array.from({ length: N }, (_, i) => [...where(i, 0.37), 0.8 + R() * 0.5, 1.6 + R() * 2.2, R() * TAU]);
    swarm(g, wash(leaf(0.36)), M(0xffffff, { glow: 0.16, emissive: 0xffb060 }), N, size, (i, t, o) => { const [a, b, c, s, spin, ph] = P[i], { run, pow } = flow(t), u = frac(c + run * 2.3 * force * (0.8 + a * 0.4) / L), wob = run * spin * 1.5 + ph;
      const x = (a - 0.5) * (cw - 0.3) + Math.sin(wob * 0.7) * 0.16, y = (b - 0.5) * (ch - 0.2) + Math.cos(wob * 0.9) * 0.14;
      if (up) o.p.set(x, 0.1 + u * (h - 0.3), y); else o.p.set(x, mix(0.12 + b * 0.35, 0.5 + ch / 2 + y, sstep(0, 1, pow * 0.8 + 0.2)), (u - 0.5) * L);
      o.r.set(wob, wob * 0.6 + ph, Math.sin(wob) * 0.8); o.s.setScalar(s * hold(u)); }, { tones: (i) => LEAF[i % LEAF.length], name: 'leaves' });
    g.userData.flow = flow; g.userData.force = soft; return g;
  },
  animate(group, t, opts = {}) {
    zoneAnimate(group, t, {}); runFx(group, t); const f = group.userData.flow, e = group.getObjectByName('emblem'); if (typeof f === 'function') e.rotation.z = -f(t).run * 4.2 * group.userData.force;
  },
  variants: [{ label: 'Gusts, 4 x 3 x 4 m', opts: {} }, { label: 'The lull between two gusts', opts: { pow: 0 } }, { label: 'Gentle breeze (push speed 3)', opts: { strength: 3, mode: 'constant' } }, { label: 'Gale (push speed 16)', opts: { strength: 16, mode: 'constant' } }, { label: 'Blowing upward', opts: { dir: 'up', size: [4, 5, 4], mode: 'constant' } },
    { label: 'Small, 2 x 2 x 2 m', opts: { size: [2, 2, 2] } }, { label: 'Long, 3 x 3 x 12 m', opts: { size: [3, 3, 12] } }, { label: 'Big, 14 x 6 x 10 m', opts: { size: [14, 6, 10] } }],
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, opts.dir === 'up' ? 'wind: lifts you up, touch only' : 'wind: pushes you along, touch only'),
  notes: 'You can see the wind. Painted ribbons race through the box, loop the loop and curl up at the end, and leaves tumble along with them. The pennants on the corner pegs stream the way you will be pushed, and the pinwheel spins faster in a strong wind. Between gusts the ribbons thin out, the pennants droop and the leaves sink to the ground. Nothing is solid.',
};

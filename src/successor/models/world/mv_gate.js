// Ability Gate: a sleeping moon. Its round mouth is shut by six stone petals under one big emblem. Bring the ability and it wakes:
// the eyes open and the petals swirl back into the ring like the shutter of an old observatory.
// Nodes: door (everything that goes away) > petal0..5 (pivot in the ring) and emblem; lids (both eyelids, rotation.x); awake (lit gem).
// The game calls pose(group, k), k = 0 shut .. 1 open.
import { THREE, Model, C, V3, TAU, clamp, mix, sstep, rbox, extrude, tube, ball, lathe, skinGrid } from '../worldkit.js';
import { MOON, moonstone, copper, enamel, coralGlow, emblem, emblemColor, EMBLEMS, stud } from './_moonstone.js';

const CY = 1.86, IR = 1.75, IC = 1.9, OR = 2.21, OC = 2.34, D = 0.44, N = 6, PIVOT = 1.98; // emblem height; inner circle; outer circle; half depth
const OPEN = 2.9, EYE = [0.76, 3.92];
// the crescent, from the left foot (0) over the top to the right foot (1)
const inner = (s) => { const L = 0.2; if (s < L) return [-mix(1.52, IR, sstep(0, 1, s / L) ** 0.8), IC * s / L]; if (s > 1 - L) { const [x, y] = inner(1 - s); return [-x, y]; } const a = Math.PI * (1 - (s - L) / (1 - 2 * L)); return [Math.cos(a) * IR, IC + Math.sin(a) * IR]; };
const outer = (s) => { const L = 0.2; if (s < L) return [-mix(2.06, OR, sstep(0, 1, s / L)), OC * s / L]; if (s > 1 - L) { const [x, y] = outer(1 - s); return [-x, y]; } const a = Math.PI * (1 - (s - L) / (1 - 2 * L)); return [Math.cos(a) * OR, OC + Math.sin(a) * OR]; };
const mid = (s, k = 0.5) => { const a = inner(s), b = outer(s); return [mix(a[0], b[0], k), mix(a[1], b[1], k)]; };

function frame(m, stone, metal, paint) {
  const E = 5; m.add(skinGrid(16, 28, (u, v) => { const a = u * TAU, x = Math.cos(a), z = Math.sin(a), r = 1 / (Math.abs(x) ** E + Math.abs(z) ** E) ** (1 / E), [px, py] = mid(v, 0.5 + 0.5 * x * r); return V3(px, py, z * r * D); }), stone, { tone: MOON.blue });
  // copper lip round the mouth
  m.add(tube(Array.from({ length: 15 }, (_, i) => { const [x, y] = inner(mix(0.03, 0.97, i / 14)); return [x, y, 0]; }), 0.475, 0.09, { seg: 6, rings: 24, square: 4, up: V3(1, 0, 0) }), metal);
  // copper rail over the brow, like the track of an observatory dome, with a bead at each shoulder
  m.add(tube(Array.from({ length: 17 }, (_, i) => { const [x, y] = outer(mix(0.045, 0.955, i / 16)); return [x, y, 0]; }), 0.2, 0.065, { seg: 6, rings: 22, square: 4, up: V3(1, 0, 0) }), metal);
  for (const s of [-1, 1]) { const [x, y] = outer(0.5 + s * 0.235); m.add(ball(0.17, 10, 6, 1, 1, 1.35), metal, { p: [x, y, 0] }); }
  for (const s of [-1, 1]) {
    m.add(rbox(0.74, 0.3, 1.1, 0.07, { seg: 1 }), stone, { p: [s * 1.84, 0, 0], tone: MOON.white }); m.add(rbox(0.64, 0.18, 0.98, 0.05, { seg: 1 }), stone, { p: [s * 1.83, 0.28, 0], tone: MOON.deep });
  }
  m.add(rbox(3.0, 0.05, 0.6, 0.024, { seg: 1 }), stone, { p: [0, 0, 0], tone: MOON.deep });
}

function face(m, stone, metal, paint, glow, color) {
  for (const s of [-1, 1]) {
    m.add(ball(0.32, 14, 8, 1, 0.92, 0.42), paint, { p: [s * EYE[0], EYE[1], D - 0.03], tone: C.white, ao: false });
    m.add(ball(0.18, 12, 6, 0.88, 1.1, 0.3), paint, { p: [s * (EYE[0] - 0.03), EYE[1] - 0.02, D + 0.077], tone: MOON.night, ao: false });
    m.add(ball(0.06, 7, 4, 1, 1, 0.5), paint, { p: [s * (EYE[0] - 0.03) + 0.05, EYE[1] + 0.06, D + 0.113], tone: C.white, ao: false });
    const [cx, cy] = mid(0.5 + s * 0.205, 0.5); m.add(ball(0.22, 10, 6, 1, 0.7, 0.25), stone, { p: [cx, cy, D - 0.015], tone: 0xff9a8c, ao: false });
  }
  const lids = m.node('lids', [0, EYE[1], D - 0.01]); lids.scale.z = 0.5;
  for (const s of [-1, 1]) {
    m.add(new THREE.SphereGeometry(0.36, 14, 6, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 0.94, 0.94), stone, { in: lids, p: [s * EYE[0], 0, 0], tone: 0x90c0ff });
    m.add(tube([-0.34, -0.2, 0, 0.2, 0.34].map((x) => { const y = -0.2 + x * x * 1.9; return [x, y, Math.sqrt(Math.max(0.004, 0.1296 - x * x - y * y))]; }), 0.05, 0.05, { seg: 6, rings: 10 }), paint, { in: lids, p: [s * EYE[0], 0, 0], tone: MOON.night, ao: false });
    for (const [x, y, a] of [[-0.24, -0.12, -0.75], [0, -0.21, 0], [0.24, -0.12, 0.75]]) m.add(tube([[x, y, 0.3 - Math.abs(x) * 0.5], [x + Math.sin(a) * 0.13, y - Math.cos(a) * 0.13, 0.27 - Math.abs(x) * 0.5]], (v) => 0.045 * (1 - v * 0.6), undefined, { seg: 5, rings: 1 }), paint, { in: lids, p: [s * EYE[0], 0, 0], tone: MOON.night, ao: false });
  }
  // brow gem: coral asleep, lit in the colour of the ability awake
  m.add(lathe([[0, 0], [0.24, 0], [0.24, 0.07], [0.17, 0.09], [0, 0.06]], { seg: 20, fillet: 0.03, steps: 1 }), metal, { p: [0, 4.12, D - 0.02], r: [Math.PI / 2, 0, 0] });
  m.add(stud(0.185, 0.1), paint, { p: [0, 4.12, D + 0.055], tone: MOON.white, ao: false });
  const aw = m.node('awake', [0, 4.12, D + 0.06]); m.add(stud(0.2, 0.12), glow, { in: aw, tone: color, ao: false }); aw.visible = false;
  for (const s of [-1, 1]) m.add(tube([-0.27, -0.15, 0, 0.15, 0.27].map((x) => [s * EYE[0] + x, EYE[1] - 4.12 + 0.29 - x * x * 1.7, 0.035 - x * x * 0.35]), 0.045, 0.045, { seg: 6, rings: 8 }), glow, { in: aw, tone: MOON.night, ao: false });
}

function build(opts = {}) {
  const id = opts.ability || 'double_jump', m = new Model(), stone = moonstone(), metal = copper(), paint = enamel(), glow = coralGlow();
  frame(m, stone, metal, paint); face(m, stone, metal, paint, glow, emblemColor(id));
  // moon phases down the legs, front and back, and a small constellation behind the brow
  for (const f of [1, -1]) for (const s of [-1, 1]) for (const [i, v] of [0.075, 0.135, 0.195].entries()) { const [x, y] = mid(v, 0.5), q = 0.11 + i * 0.02; m.add(i === 0 ? stud(0.13) : ball(q, 10, 5, 1, 1, 0.3), stone, { p: [s * x, y + 0.12, f * (D - 0.005)], r: [0, f > 0 ? 0 : Math.PI, 0], tone: MOON.white }); }
  const cons = [[-1.15, 3.55], [-0.66, 3.98], [-0.12, 3.95], [0.42, 4.14], [0.9, 3.72], [1.32, 3.5]];
  for (const [i, [x, y]] of cons.entries()) { m.add(stud(i % 2 ? 0.16 : 0.11), stone, { p: [x, y, -D + 0.005], r: [0, Math.PI, 0], tone: MOON.white }); if (i) { const [a, b] = cons[i - 1]; m.add(tube([[a, b, -D], [x, y, -D]], 0.022, 0.022, { seg: 5, rings: 1, caps: false }), stone, { tone: MOON.white }); } }

  const door = m.node('door'), R = (a) => { // distance from the emblem's centre to the hidden edge of the petals
    let lo = 0.5, hi = 3; for (let i = 0; i < 14; i++) { const r = (lo + hi) / 2, x = Math.cos(a) * r, y = CY + Math.sin(a) * r, inside = y < 0.05 ? false : y < IC ? Math.abs(x) < mix(1.52, IR, sstep(0, 1, y / IC) ** 0.8) + 0.1 : Math.hypot(x, y - IC) < IR + 0.1; inside ? (lo = r) : (hi = r); } return lo; };
  const TW = 0.75, edge = (a, r) => a + TW * (1 - r / 1.75) ** 1.3;
  for (let k = 0; k < N; k++) {
    const a0 = Math.PI / 2 + (k - 0.5) * TAU / N, a1 = a0 + TAU / N, ac = (a0 + a1) / 2, o = [], gap = 0.012;
    const side = (a, g, rev) => { const e = R(a), rs = [0.3, 0.65, 1.0, 1.35].filter((r) => r < e - 0.1).concat(e); const p = rs.map((r) => { const t = r < 1.75 ? edge(a, r) : a; return [Math.cos(t) * r - Math.sin(t) * g, Math.sin(t) * r + Math.cos(t) * g, 0]; }); return rev ? p.reverse() : p; };
    o.push(...side(a0, gap)); for (let i = 1; i < 4; i++) { const a = mix(a0, a1, i / 4), e = R(a); o.push([Math.cos(a) * e, Math.sin(a) * e, 0]); } o.push(...side(a1, -gap, true));
    const px = Math.cos(ac) * PIVOT, py = Math.sin(ac) * PIVOT, nd = m.node('petal' + k, [px, CY + py, 0], door);
    m.add(extrude(o, 0.34, { bevel: 0.07, round: 0, bseg: 1 }), stone, { in: nd, p: [-px, -py, 0], tone: k % 2 ? MOON.mid : MOON.white });
    for (const f of [1, -1]) { const t = edge(ac, 1.24), q = 1.24; m.add(stud(0.17, 0.07), stone, { in: nd, p: [Math.cos(t) * q - px, Math.sin(t) * q - py, f * 0.17], r: [0, f > 0 ? 0 : Math.PI, 0], tone: k % 2 ? MOON.white : MOON.deep }); }
  }
  const em = m.node('emblem', [0, CY, 0], door);
  m.add(lathe([[0.8, -0.23], [0.97, -0.23], [0.97, 0.23], [0.8, 0.23]], { seg: 24, fillet: 0.05, steps: 1 }), glow, { in: em, r: [Math.PI / 2, 0, 0], tone: MOON.coral, ao: false });
  em.scale.setScalar(1); emblem(m, id, { at: em, R: 0.84, p: [0, 0, 0.13], face: 1 }); emblem(m, id, { at: em, R: 0.84, p: [0, 0, -0.13], face: -1 });
  const g = m.done({ ao: 0.45 }); if (opts.state === 'open') pose(g, 1); return g;
}

// k: 0 shut .. 1 open. The eyes open first, the emblem spins and winks out, the petals swirl away.
export function pose(group, k) {
  const n = (s) => group.getObjectByName(s), door = n('door'); if (!door) return;
  n('lids').rotation.x = -OPEN * sstep(0, 0.3, k); n('lids').visible = k < 0.28; n('awake').visible = k > 0.2; door.visible = k < 0.995;
  const e = sstep(0.12, 0.5, k), em = n('emblem'); em.rotation.y = e * Math.PI; em.scale.setScalar(Math.max(0.001, (1 + Math.sin(clamp(k / 0.2) * Math.PI) * 0.1) * (1 - e))); em.visible = e < 0.99;
  for (let i = 0; i < N; i++) { const p = n('petal' + i), q = sstep(0.18, 1, k); p.rotation.z = -1.35 * q; p.scale.setScalar(mix(1, 0.16, q)); }
}
export default {
  id: 'mv_gate', label: 'Ability Gate', family: 'Pets, quests and exploration', size: [4.3, 4.6, 1.1], build, pose,
  animate(group, t, opts = {}) {
    if (opts.state === 'moving') { const u = t % 7; pose(group, u < 1 ? 0 : u < 2.6 ? (u - 1) / 1.6 : u < 5 ? 1 : u < 6.2 ? 1 - (u - 5) / 1.2 : 0); return; }
    if (opts.state === 'open') { pose(group, 1); const b = t % 3.4; if (b < 0.22) { const l = group.getObjectByName('lids'); l.visible = true; l.rotation.x = -OPEN * (1 - Math.sin(b / 0.22 * Math.PI)); } return; }
    pose(group, 0); const em = group.getObjectByName('emblem'); em.scale.setScalar(1 + Math.sin(t * 1.6) * 0.012); group.getObjectByName('lids').rotation.x = -0.08 - 0.08 * Math.sin(t * 1.6);
  },
  variants: [{ label: 'Shut, wants the ' + EMBLEMS.double_jump[0], opts: {} }, { label: 'Open', opts: { state: 'open' } }, { label: 'Opening', opts: { state: 'moving', ability: 'dash' } }, ...['ground_pound', 'glide', 'grapple', 'reveal'].map((ability) => ({ label: 'Wants the ' + EMBLEMS[ability][0], opts: { ability } })), { label: 'Wants a key', opts: { ability: 'key' } }],
  hitbox: (opts = {}) => [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.6, 2.95, 0.88], pos: [s * 1.93, 0, 0], note: 'side of the ring' })),
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.74, 0.46, 1.1], pos: [s * 1.84, 0, 0], note: 'foot' })),
    { type: 'box', size: [1.8, 0.86, 0.88], pos: [0, 3.65, 0], note: 'brow' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [1.25, 0.66, 0.88], pos: [s * 1.22, 3.14, 0], rot: [0, 0, -s * 0.8], note: 'shoulder' })),
    ...(opts.state === 'open' ? [] : [{ type: 'box', size: [3.3, 3.7, 0.36], pos: [0, 0, 0], note: 'petals, solid only while shut' }]),
  ],
  notes: 'A sleeping stone moon. The big emblem over its mouth is the same picture that floats on the shrine that opens it. When Pip arrives with that ability the moon wakes up, the emblem spins away and the six petals swirl back into the ring. The ring is always solid; the petals are solid only while shut. It can also ask for a key, a beaten boss, shards or a flag.',
};

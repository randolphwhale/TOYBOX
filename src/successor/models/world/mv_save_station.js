// Save Lantern: a giant lantern hung from a fern-curled crook over a round bench. A flame spirit lives in it: it dozes as a small ember,
// wakes when you come, and cheers while it saves. Moths of light keep it company.
// Nodes: lantern (pivot on the crook, swings) > spirit (flame body, posed vertex by vertex) > face; moths and sparks are one mesh each;
// halo (the ring of light on the floor), beam. opts.state: 'asleep' | 'awake' | 'saving'. Turn `spirit` about Y to make it look at the hero.
import { Model, THREE, M, V3, TAU, loft, lathe, tube, ring, extrude, starPts, heartPts, ball, picture, mix, clamp, sstep, warp } from '../worldkit.js';
import { O, stone, copper, toy, light, at, blocks, chartFloor, constellation, starPath, colorBy, swarm, poseSwarm } from './_observatory_stations.js';

const FLOOR = 0.24, HOOK = [0.06, 3.55, 0], BIG = [1.24, 1.1, 1.24], SEAT = 0.62, BR = 1.2;               // floor height, where the lantern hangs, seat top, bench radius
const POST = -1.72, P0 = at(POST, BR);                                            // the crook stands at the left end of the bench
const CROOK = [[P0[0], 0.6, P0[2]], [P0[0] - 0.06, 1.3, P0[2] + 0.0], [P0[0] - 0.02, 2.2, P0[2] + 0.03], [-1.0, 3.05, -0.12], [-0.64, 3.7, -0.06], [-0.13, 4.0, 0], [0.25, 3.95, 0], [0.41, 3.74, 0], [0.28, 3.55, 0], [0.06, 3.53, 0], [-0.04, 3.67, 0], [0.04, 3.79, 0], [0.13, 3.76, 0]];
const LOOK = {
  asleep: { outer: 0xe86a5c, mid: 0xf59a72, core: 0xffc79a, glass: 0xb4d6ff, a: 0.3, moth: 0xc9d6ff },
  awake: { outer: 0xff6a3d, mid: 0xffa92e, core: 0xffeb9a, glass: 0xfff0bd, a: 0.24, moth: 0xfff0b0 },
  saving: { outer: 0xff6a3d, mid: 0xffb52e, core: 0xfff3b4, glass: 0xfff0bd, a: 0.3, moth: 0xfff0b0 },
};
const MOTHS = 5, SPARKS = 14;

const moth = (c) => { const wing = (s) => extrude([[0.005 * s, 0.01], [0.075 * s, 0.085], [0.125 * s, 0.05], [0.09 * s, -0.005], [0.1 * s, -0.06], [0.05 * s, -0.075], [0.005 * s, -0.02]].map((q) => [...q, 0]).slice()[s > 0 ? 'reverse' : 'slice'](), 0.01, { bevel: 0, round: 0, steps: 0 }).rotateX(-Math.PI / 2); const l = [wing(1), wing(-1)]; const b = ball(0.024, 6, 5, 0.9, 0.9, 2.3); return { l, b, c }; };

function flameSkin(S) { // plump teardrop with a curling tip; colours run core -> gold -> coral up and round
  const g = loft([[0, 0.1, 0.1], [0.06, 0.2, 0.19], [0.17, 0.255, 0.235], [0.3, 0.21, 0.195], [0.42, 0.115, 0.105], [0.53, 0.05, 0.045], [0.62, 0.008, 0.008]], { seg: 14, rings: 12, capA: true });
  const core = new THREE.Color(S.core), mid = new THREE.Color(S.mid), out = new THREE.Color(S.outer), k = new THREE.Color();
  return colorBy(g, (x, y, z) => { const e = Math.hypot(x / 0.21, (y - 0.17) / 0.22), f = z > -0.02 ? e : 2; k.copy(core).lerp(mid, sstep(0.5, 0.86, f)); return k.lerp(out, sstep(0.86, 1.42, e)); });
}
function lick(S, h, r) { return colorBy(loft([[0, r * 0.6, r * 0.6], [h * 0.3, r, r * 0.9], [h * 0.7, r * 0.45, r * 0.4], [h, 0.004, 0.004]], { seg: 9, rings: 6 }), (x, y) => new THREE.Color(S.mid).lerp(new THREE.Color(S.outer), sstep(0.2, 0.7, y / h))); }

function pose(group, t, opts = {}) {
  const N = (n) => group.getObjectByName(n), st = opts.state || 'awake', sleep = st === 'asleep', save = st === 'saving', L = N('lantern'); if (!L) return;
  L.rotation.set(0.03 * Math.sin(t * TAU / 4 + 1), 0, (sleep ? 0.025 : save ? 0.075 : 0.045) * Math.sin(t * TAU / (save ? 2 : 4)));
  const sp = N('spirit'), hop = save ? Math.abs(Math.sin(t * TAU / 2)) : 0, br = Math.sin(t * TAU / (sleep ? 4 : 2)), sq = save ? 0.12 * Math.cos(t * TAU * 1) : 0;
  const s = sleep ? 0.8 : save ? 1.08 : 1; sp.position.y = -0.865 + hop * 0.07; sp.scale.set(s * (sleep ? 1.12 : 1) * (1 + 0.02 * br - sq * 0.3), s * (sleep ? 0.78 : 0.88) * (1 - 0.025 * br + sq * 0.4), s * (1 + 0.02 * br - sq * 0.3));
  sp.rotation.set(0, sleep ? 0 : 0.16 * Math.sin(t * TAU / 4), sleep ? 0.12 : 0.05 * Math.sin(t * TAU / 2));
  const b = sp.children.find((c) => c.isMesh); if (b) { const g = b.geometry, P = g.attributes.position, r = g.userData.rest || (g.userData.rest = P.array.slice()), W = t * TAU / (sleep ? 4 : 1);
    for (let i = 0; i < P.count; i++) { const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2], u = sstep(0.18, 0.62, y); P.setXYZ(i, x + u * u * (sleep ? 0.2 : 0.07) + u * (sleep ? 0.02 : 0.06) * Math.sin(W - y * 7), y - (sleep ? 0.17 * u * u : 0) + (sleep ? 0 : 0.03 * u * Math.sin(W * 2 - y * 5)), z + u * 0.025 * Math.cos(W - y * 6)); } P.needsUpdate = true; }
  const ey = N('eyes'); if (ey) { const q = (t % 4) - 3.7; ey.scale.y = q > 0 ? Math.max(0.1, Math.abs(1 - q / 0.15)) : 1; }
  const e = new THREE.Euler(), q = new THREE.Quaternion(), p = V3(), one = V3(1.35, 1.35, 1.35);
  poseSwarm(N('moths'), (i, m) => {
    if (sleep) { const rest = [[...at(1.05, BR), 0.3], [...at(1.86, BR), 1.9], [P0[0] - 0.08, 0, P0[2] + 0.17, 0.4], [-0.42, 0, -0.03, 1.2], [...at(-0.75, 1.36), -0.6]][i], y = [SEAT + 0.07, SEAT + 0.2, 0, 3.965, FLOOR + 0.03][i]; if (i === 2) m.compose(p.set(P0[0] + 0.0, 1.72, P0[2] + 0.17), q.setFromEuler(e.set(1.45, 0, 0.2)), one); else m.compose(p.set(rest[0], y, rest[2]), q.setFromEuler(e.set(0, rest[3], i === 3 ? 0.35 : 0, 'YXZ')), one); return 0.55 + 0.12 * Math.sin(t * TAU / 4 + i); }
    const dir = i % 2 ? -1 : 1, a = dir * t * TAU / (save ? 4 : 8) + i * TAU / MOTHS * dir, r = (save ? 0.95 : 0.86) + 0.1 * Math.sin(t * TAU / 4 + i * 2), y = (save ? 1.9 + 0.9 * Math.sin(t * TAU / 4 + i * 1.26) : 2.72 + 0.34 * Math.sin(t * TAU / 4 + i * 1.9));
    m.compose(p.set(Math.sin(a) * r, y, Math.cos(a) * r), q.setFromEuler(e.set(-0.35, a + dir * Math.PI / 2, dir * -0.3, 'YXZ')), one); return 0.2 + 0.75 * Math.sin(t * TAU * 3 + i * 1.7);
  });
  poseSwarm(N('sparks'), (i, m) => { const f = (t / 2 + i / SPARKS) % 1, a = i * 2.4 + f * 3.2, r = mix(1.02, 0.62, f), k = Math.sin(Math.PI * f) ** 0.5; m.compose(p.set(Math.sin(a) * r, mix(FLOOR + 0.1, 2.5, f), Math.cos(a) * r), q.setFromEuler(e.set(0, t * 2 + i, 0)), p.clone().setScalar(Math.max(0.001, k))); });
  const h = N('halo'); if (h) { const k = 1 + 0.035 * Math.sin(t * TAU / 2); h.scale.set(k, 1, k); h.rotation.y = save ? t * TAU / 40 : 0; }
}

export default {
  id: 'mv_save_station', label: 'Save Lantern', family: 'Pets, quests and exploration', size: [3.4, 4.1, 3.4],
  build(opts = {}) {
    const st = opts.state || 'awake', sleep = st === 'asleep', save = st === 'saving', LK = LOOK[st], m = new Model(), S = stone(), K = copper(), T = toy(), L = light();
    // one low round step with a night chart: easy to walk in
    blocks(m, S, { r: 1.7, y0: 0, y1: FLOOR, n: 14, per: 4, tone: O.white });
    chartFloor(m, 'lantern', 1.44, FLOOR - 0.002, (g, c, R) => { // a crescent and a flame-shaped star
      constellation(g, c, [[-0.62, 0.3, 9], [-0.4, 0.55, 12], [-0.05, 0.62, 8], [0.3, 0.6, 12], [0.58, 0.4, 9]], [[0, 1], [1, 2], [2, 3], [3, 4]]);
      g.fillStyle = '#fff3dd'; g.beginPath(); g.arc(c, c, R(0.4), 0, TAU); g.fill(); g.fillStyle = '#89a9ec'; g.beginPath(); g.arc(c, c, R(0.34), 0, TAU); g.fill(); g.fillStyle = '#ff9a86'; starPath(g, c, c, R(0.29), 8); g.fillStyle = '#fff3dd'; starPath(g, c, c, R(0.14), 4);
    });
    // bench: a carved C from the crook round the back to the right, with a rounded end
    const a0 = POST - 0.02, a1 = -(TAU - 1.22), arc = (k) => mix(a0, a1, k), B = (y, w, h, tone, sq, cap) => m.add(tube(Array.from({ length: 13 }, (_, i) => at(arc(i / 12), BR, y)), w, h, { seg: 8, rings: 18, square: sq }), S, { tone });
    B(FLOOR + 0.13, 0.17, 0.15, O.moon, 5); B(SEAT - 0.08, 0.235, 0.08, O.white, 4);
    m.add(lathe([[0.2, FLOOR - 0.01], [0.21, 0.5], [0.27, 0.52], [0.28, SEAT + 0.02], [0.12, SEAT + 0.035], [0, SEAT + 0.035]], { seg: 16, fillet: 0.03, steps: 1 }), S, { p: at(a1, BR), tone: O.white });
    // cushions, one squashed from long use, and a warm mug somebody left
    [[-2.52, 0xff8674, 1], [-3.2, O.moonDeep, 0.8], [-4.4, 0xff8674, 1.04]].forEach(([a, c, k], i) => { const p = at(a, BR, SEAT - 0.005); m.add(loft([[0, 0.17, 0.17], [0.05, 0.235, 0.235], [0.12, 0.215, 0.215], [0.15, 0.1, 0.1], [0.135, 0.02, 0.02]], { seg: 14, rings: 6, f: (u, v) => 1 + 0.03 * Math.cos(u * TAU * 7) * (1 - v) }), T, { p, r: [0, a, 0], s: [1.16, k * 1.1, 1.16], tone: c }); m.add(ball(0.035, 7, 5, 1, 0.6, 1), T, { p: [p[0], p[1] + 0.156 * k, p[2]], tone: O.cream }); });
    { const p = at(-3.84, BR - 0.02, SEAT - 0.005); m.add(lathe([[0.055, 0], [0.078, 0.02], [0.074, 0.14], [0.058, 0.14], [0.055, 0.11], [0, 0.11]], { seg: 12, fillet: 0.01, steps: 1 }), T, { p, tone: O.cream, shade: (x, y) => (y > 0.1 && Math.hypot(x) < 0.056 && y < 0.125 ? 0.62 : 1) }); m.add(tube([[0.066, 0.11, 0], [0.125, 0.1, 0], [0.12, 0.045, 0], [0.066, 0.035, 0]], 0.015, 0.015, { seg: 5, rings: 6 }), T, { p, r: [0, 0.6, 0], tone: O.cream }); }
    // plinth and crook: one confident line that curls like a fern
    m.add(lathe([[0.3, FLOOR - 0.01], [0.32, 0.3], [0.29, 0.56], [0.34, 0.6], [0.33, 0.7], [0.2, 0.78], [0.14, 0.8]], { seg: 18, fillet: 0.04, steps: 1 }), S, { p: [P0[0], 0, P0[2]], tone: O.moon });
    m.add(tube(CROOK, (v) => mix(0.15, 0.062, sstep(0, 0.95, v)), undefined, { seg: 9, rings: 46, up: V3(0, 0, 1) }), K, { tone: O.copper });
    m.add(ball(0.1, 10, 8), K, { p: [0.13, 3.76, 0], tone: O.rub });
    for (const [y, r, x, z] of [[0.8, 0.165, 0, 0], [1.98, 0.142, -0.03, 0.02]]) m.add(ring(0, r, r, 0.045, 0.05, { seg: 6, rings: 14 }), K, { p: [P0[0] + x, y, P0[2] + z], tone: O.rub });
    // two fern leaves peel off the crook
    const leaf = (p, r, s) => m.add(warp(extrude([[0, 0, 0.01], [0.09, 0.14, 0.08], [0.07, 0.3, 0.08], [0, 0.44, 0.01], [-0.07, 0.3, 0.08], [-0.09, 0.14, 0.08]], 0.045, { bevel: 0.016, bseg: 1, steps: 2 }), (v) => { v.z += v.y * v.y * 0.75; }), K, { p, r, s, tone: O.copper });
    leaf([P0[0] - 0.05, 2.02, P0[2] + 0.11], [0.3, 0.15, 0], 0.95); leaf([P0[0] - 0.05, 2.02, P0[2] - 0.08], [0.3, Math.PI, 0], 0.85); 
    // the lantern
    const Lt = m.node('lantern', HOOK); Lt.scale.set(...BIG); const I = { in: Lt };
    m.add(tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return V3(0, -0.05 + Math.cos(a) * 0.095, Math.sin(a) * 0.095); }), 0.024, 0.024, { closed: true, seg: 6, rings: 12, up: V3(1, 0, 0) }), K, { ...I, tone: O.rub });
    m.add(loft([[-0.35, 0.49, 0.49], [-0.325, 0.56, 0.56], [-0.285, 0.5, 0.5], [-0.21, 0.3, 0.3], [-0.14, 0.14, 0.14], [-0.1, 0.03, 0.03]], { seg: 32, rings: 7, f: (u, v) => 1 - 0.07 * (1 - Math.abs(Math.sin(u * TAU * 4))) * (1 - v) }), K, { ...I, tone: O.copper });
    m.add(lathe([[0.3, -1.05], [0.42, -1.0], [0.44, -0.93], [0.38, -0.88], [0, -0.875]], { seg: 20, fillet: 0.025, steps: 1 }), K, { ...I, tone: O.copper }); m.add(lathe([[0, -1.13], [0.07, -1.1], [0.09, -1.05]], { seg: 10, fillet: 0.02, steps: 1 }), K, { ...I, tone: O.rub });
    const gr = (y) => mix(0.4, 0.485, Math.sin(clamp((y + 0.9) / 0.57) * Math.PI)); // the glass swells between dish and roof
    for (const a of [1.05, 2.25, -2.25, -1.05]) { m.add(tube([-0.92, -0.8, -0.62, -0.45, -0.33].map((y) => at(a, gr(y) + 0.012, y)), 0.028, 0.02, { seg: 6, rings: 5, up: V3(...at(a, 1)) }), K, { ...I, tone: O.copper }); }
    m.add(loft([-0.89, -0.8, -0.62, -0.45, -0.335].map((y) => [y, gr(y), gr(y)]), { seg: 20, rings: 6, capA: false, capB: false }), M(LK.glass, { kind: 'glass', opacity: LK.a, reflect: 0.3 }), { ...I, ao: false });
    // the flame spirit
    const sp = m.node('spirit', [0, -0.865, 0], Lt), F = { in: sp, ao: false }; m.add(flameSkin(LK), L, F);
    if (!sleep) for (const s of [-1, 1]) m.add(lick(LK, save ? 0.24 : 0.18, 0.06), L, { ...F, p: [s * 0.2, save ? 0.17 : 0.12, 0], r: [0, 0, s * (save ? -0.85 : -0.95)] });
    const fz = (x, y) => { const k = Math.max(0, 1 - (x / 0.25) ** 2); return 0.232 * Math.sqrt(k) * (y > 0.2 ? 1 - (y - 0.2) * 1.1 : 1); }, INK = 0x6b2230, face = m.node('face', [0, 0, 0], sp), G = { in: face, ao: false };
    const stroke = (pts, w) => m.add(tube(pts.map(([x, y]) => [x, y, fz(x, y) + 0.004]), w, w, { seg: 5, rings: 6, up: V3(0, 0, 1) }), L, { ...G, tone: INK });
    if (sleep) { for (const s of [-1, 1]) stroke([[s * 0.045, 0.2], [s * 0.08, 0.178], [s * 0.115, 0.2]], 0.012); m.add(ball(0.022, 7, 5, 1, 1.1, 0.5), L, { ...G, p: [0, 0.135, fz(0, 0.135)], tone: INK }); }
    else if (save) { for (const s of [-1, 1]) stroke([[s * 0.045, 0.19], [s * 0.085, 0.225], [s * 0.125, 0.19]], 0.014); m.add(extrude([[-0.055, 0.03], [0.055, 0.03], [0.045, -0.02], [0, -0.045], [-0.045, -0.02]].reverse(), 0.02, { bevel: 0.006, bseg: 1, round: 0.015, steps: 1 }), L, { ...G, p: [0, 0.135, fz(0, 0.13)], tone: INK }); }
    else { const eyes = m.node('eyes', [0, 0.2, 0], face); for (const s of [-1, 1]) { m.add(ball(1, 9, 7, 0.032, 0.046, 0.016), L, { in: eyes, ao: false, p: [s * 0.085, 0, fz(0.085, 0.2)], r: [0, s * 0.35, 0], tone: INK }); m.add(ball(0.012, 5, 4), L, { in: eyes, ao: false, p: [s * 0.085 + 0.01, 0.018, fz(0.085, 0.2) + 0.014] }); } stroke([[-0.04, 0.135], [0, 0.115], [0.04, 0.135]], 0.011); }
    for (const s of [-1, 1]) m.add(ball(1, 7, 5, 0.03, 0.02, 0.01), L, { ...G, p: [s * 0.15, 0.145, fz(0.15, 0.145)], r: [0, s * 0.65, 0], tone: 0xff8a72 });
    // light on the floor
    if (!sleep) {
      const fade = picture('save-station-beam', 8, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,240,180,0.95)'); q.addColorStop(1, 'rgba(255,232,160,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
      const cone = loft([[FLOOR + 0.05, 0.98, 0.98], [2.42, 0.42, 0.42]], { seg: 24, rings: 2, capA: false, capB: false }), U = cone.attributes.uv, Pp = cone.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, 0.5, (Pp.getY(i) - FLOOR) / (2.42 - FLOOR));
      m.add(cone, M(0xffffff, { kind: 'glow', tex: fade, opacity: save ? 0.5 : 0.24, side: THREE.DoubleSide }), { in: m.node('beam'), ao: false, shadow: false });
    }
    if (save) { const h = m.node('halo', [0, FLOOR + 0.012, 0]); m.add(ring(0, 0.88, 0.88, 0.035, 0.014, { seg: 4, rings: 30 }), L, { in: h, tone: 0xffe58c, ao: false }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m.add(extrude(starPts(0.09, 0.045), 0.024, { bevel: 0, round: 0, steps: 0 }).rotateX(-Math.PI / 2), L, { in: h, p: at(a, 0.7), r: [0, a, 0], tone: 0xfff3c0, ao: false }); } }
    const g = m.done();
    const parts = []; for (let i = 0; i < MOTHS; i++) { const { l, b } = moth(); const geo = mergeMoth(l, b, LK.moth, sleep); parts.push({ g: geo }); }
    const mo = new THREE.Group(); mo.name = 'moths'; mo.userData.node = true; g.add(mo); swarm(mo, parts);
    if (save) { const sk = new THREE.Group(); sk.name = 'sparks'; sk.userData.node = true; g.add(sk); const star = extrude(starPts(0.09, 0.045), 0.035, { bevel: 0, round: 0, steps: 0 }), heart = extrude(heartPts(0.2, 12), 0.045, { bevel: 0, round: 0, steps: 0 }); swarm(sk, Array.from({ length: SPARKS }, (_, i) => (i % 3 === 0 ? { g: heart, color: 0xff6f7e } : { g: star, color: 0xffe27a }))); }
    pose(g, 0.9, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Awake (you are near)', opts: { state: 'awake' } }, { label: 'Asleep', opts: { state: 'asleep' } }, { label: 'Saving and healing', opts: { state: 'saving' } }],
  hitbox: [
    { type: 'cylinder', size: [1.7, FLOOR], pos: [0, 0, 0], note: 'low round step, walk in from the front' },
    { type: 'cylinder', size: [0.33, 0.5], pos: [P0[0], FLOOR, P0[2]], note: 'plinth' }, { type: 'cylinder', size: [0.16, 2.0], pos: [P0[0] - 0.03, 0.7, P0[2]], note: 'crook' }, { type: 'box', size: [0.26, 1.15, 0.26], pos: [P0[0] + 0.03, 2.68, -0.12], rot: [0, 0, -0.42], note: 'crook, leaning over' }, { type: 'box', size: [1.1, 0.24, 0.24], pos: [-0.16, 3.83, 0], note: 'top of the crook' },
    ...[-2.4, -3.0, -3.6, -4.2, -4.8].map((a) => ({ type: 'box', size: [0.76, SEAT - FLOOR, 0.44], pos: at(a, BR, FLOOR), rot: [0, a, 0], note: 'bench, hop up and sit' })),
    { type: 'cylinder', size: [0.27, SEAT - FLOOR + 0.03], pos: at(-(TAU - 1.22), BR, FLOOR), note: 'rounded end of the bench' },
    { type: 'cylinder', size: [0.6, 1.0], pos: [HOOK[0], HOOK[1] - 1.2, 0], note: 'lantern, above head height' },
  ],
  notes: 'A giant lantern hanging from a copper crook that curls like a fern, over a round bench with cushions and a mug someone left behind. The little flame spirit inside dozes as an ember until you come near, then stands up and lights the floor. When you save it cheers, and stars and hearts rise round you while moths of light spiral up. The step, bench, crook and lantern are solid; you stand under the lantern.',
};
function mergeMoth(wings, body, c, dim) {
  const list = [...wings.map((g) => [g, c]), [body, dim ? 0x9fb0e6 : 0xffb86a]], pos = [], nor = [], uv = [], col = [];
  for (const [g0, cc] of list) { const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, k = new THREE.Color(cc); for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(0, 1, 0); uv.push(0, 0); const e = 1 - 0.25 * sstep(0.07, 0.13, Math.abs(P.getX(i))); col.push(k.r * e, k.g * e, k.b * e); } }
  const o = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) o.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return o;
}

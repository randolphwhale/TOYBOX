// Umpire Chair: a lifeguard's ladder chair for the referee of the nearest Volley Court. opts.sport ('auto' | tennis | volleyball | badminton |
// tabletennis | dodgeball) picks the flag colour and the ball that sits in the holder on the arm. Nodes: flag (waves), whistle (swings), parasol (spins).
import { Model, V3, TAU, THREE, M, rbox, lathe, tube, extrude, ball, circlePts, starPts, shiftUV, mix, warp, turnUV } from '../worldkit.js';
import { P, enamel, timber, puffRing, whistle } from './_beachsports.js';

const SEAT = 2.16, FLAG = { auto: P.sun, tennis: 0xc9ee3a, volleyball: 0xfffaf0, badminton: 0xa36bf0, tabletennis: P.lagoon, dodgeball: P.red };
const PAR = [0, 3.93, -0.18], TILT = -0.16; // parasol: rim centre and lean

// a rounded board, centred, grain along its length, with its own bit of the wood
const plank = (len, w, th, { axis = 'x', seed = 1 } = {}) => { const g = shiftUV(rbox(w, len, th, 0.03, { seg: 1 }), seed * 1.37, seed * 0.71); g.translate(0, -len / 2, 0); return axis === 'x' ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2); };
function sportBall(m, sport, x, y, z) {
  const E = enamel(), at = { p: [x, y, z] }, seam = (r, col, rr) => m.add(tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * r * 0.985, Math.sin(a * 2) * r * 0.32, Math.sin(a) * r * 0.985].map((v, _, q) => v / Math.hypot(...q) * r); }), 0.014, 0.014, { closed: true, seg: 4, rings: 24 }), E, { ...at, r: rr, tone: col });
  if (sport === 'tabletennis') { // a paddle leaning in the holder
    m.add(extrude(circlePts(0.19, 20), 0.06, { bevel: 0.02, bseg: 1 }), E, { p: [x, y + 0.16, z], r: [0, 0.5, -0.25], tone: P.red }); m.add(rbox(0.075, 0.2, 0.07, 0.025, { seg: 1 }), timber(), { p: [x - 0.055, y - 0.15, z], r: [0, 0.5, -0.25] }); m.add(ball(0.06, 10, 7), E, { p: [x, SEAT + 0.405, z - 0.24], tone: 0xfffaf0 }); return; }
  if (sport === 'badminton') { // shuttlecock, cork down
    m.add(lathe([[0.06, 0], [0.17, 0.3], [0.15, 0.3], [0.05, 0.04]], { seg: 14, fillet: 0.01, steps: 1 }), E, { p: [x, y - 0.03, z], tone: 0xfffaf0 }); m.add(ball(0.085, 12, 8), E, { p: [x, y - 0.05, z], tone: P.coral }); m.add(lathe([[0.108, 0], [0.132, 0.02], [0.128, 0.05]], { seg: 14, fillet: 0 }), E, { p: [x, y + 0.08, z], tone: P.coral }); return; }
  const R = sport === 'tennis' ? 0.15 : 0.19;
  if (sport === 'tennis') { m.add(ball(R, 16, 11), E, { ...at, tone: 0xc9ee3a }); seam(R, 0xfffaf0, [0.4, 0.6, 0.3]); } else if (sport === 'dodgeball') { m.add(ball(R, 16, 11), E, { ...at, tone: P.red }); m.add(lathe([[R * 1.0, -0.03], [R * 1.03, 0], [R * 1.0, 0.03]], { seg: 18, fillet: 0 }), E, { ...at, r: [0.4, 0, 0.5], tone: 0xfffaf0 }); }
  else { const g = ball(R, 18, 12).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i += 3) { const X = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), Zz = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), k = Math.floor((Math.atan2(X, Zz) / TAU + 1 + 10 / 360) * 6) % 3; q.set([P.sun, P.lagoon, 0xfffaf0][k]); for (let j = 0; j < 3; j++) q.toArray(c, (i + j) * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.add(g, E, { ...at, r: [0.5, 0.2, 0.4] }); }
}

export default {
  id: 'volley_controller', label: 'Umpire Chair', family: 'Sports and party', size: [1.4, 3.2, 1.4],
  build(opts = {}) {
    const m = new Model(), E = enamel(), W = timber(), sport = FLAG[opts.sport] ? opts.sport : 'auto', flagC = FLAG[sport];
    // four splayed legs in white paint with coral boots. at(y) = where a leg stands at height y
    const at = (y) => mix(0.6, 0.47, y / SEAT);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const g = rbox(0.19, SEAT - 0.1, 0.19, 0.05, { seg: 1 }), a = [sx * at(0), 0, sz * at(0)], d = (at(SEAT) - at(0)) / SEAT; m.add(warp(g, (v) => { v.x += sx * d * v.y; v.z += sz * d * v.y; }, 0.6), E, { p: a, tone: P.cream });
      m.add(warp(rbox(0.29, 0.28, 0.29, 0.07, { seg: 1 }), (v) => { const k = 1 - v.y * 0.35; v.x *= k; v.z *= k; }, 0.5), E, { p: [sx * at(0.05), 0, sz * at(0.05)], tone: P.coral });
    }
    // ladder up the front: fat honey treads, spaced as before
    for (let i = 0; i < 4; i++) { const y = 0.4 + i * 0.4, w = at(y) * 2 + 0.2; m.add(plank(w, 0.2, 0.085, { seed: i + 3 }), W, { p: [0, y, at(y) + 0.07], r: [Math.PI / 2 - 0.08, 0, 0], tone: i % 2 ? 0xfff0d8 : 0xffffff }); }
    // cross braces on the sides and the back
    const brace = (p, q) => { const a = V3(...p), b = V3(...q), L = a.distanceTo(b), g = rbox(0.11, L, 0.05, 0.02, { seg: 1 }), qn = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); g.applyMatrix4(new THREE.Matrix4().compose(a, qn, V3(1, 1, 1))); return g; };
    const H0 = 0.42, H1 = 1.78; { const b0 = at(H0), b1 = at(H1); m.add(brace([-b0, H0, -b0 - 0.075], [b1, H1, -b1 - 0.075]), W); m.add(brace([b0, H0, -b0 - 0.025], [-b1, H1, -b1 - 0.025]), W, { tone: 0xf3d4a6 }); for (const s of [-1, 1]) { const g = rbox(0.05, 0.12, b1 * 2, 0.02, { seg: 1 }); m.add(turnUV(g), W, { p: [s * (at(1.1) + 0.07), 1.04, 0] }); } }
    // seat: a tray of lagoon boards with a puffy striped cushion
    m.add(rbox(1.22, 0.13, 1.18, 0.05, { seg: 1 }), E, { p: [0, SEAT - 0.17, 0], tone: 0x4bbcf8 });
    for (let i = 0; i < 5; i++) m.add(rbox(0.196, 0.085, 0.92, 0.04, { seg: 1 }), E, { p: [(i - 2) * 0.19, SEAT - 0.06, 0.06], tone: i % 2 ? 0xfffaf0 : P.coral });
    // backrest: three boards with rounded crowns leaning back, a starfish pinned in the middle
    const lean = 0.13, bz = -0.5; for (const [x, h] of [[-0.35, 0.78], [0, 0.95], [0.35, 0.78]]) m.add(extrude([[-0.165, 0, 0.02], [0.165, 0, 0.02], [0.165, h, 0.15], [-0.165, h, 0.15]], 0.09, { bevel: 0.03, bseg: 1, steps: 4 }), E, { p: [x, SEAT - 0.06, bz], r: [-lean, 0, 0], tone: 0x4bbcf8 });
    { const g = extrude(starPts(0.21, 0.1, 5).map(([a, b], k) => [a, b, k % 2 ? 0.02 : 0.06]), 0.09, { bevel: 0.035, bseg: 2, steps: 2 }); g.translate(0, 0.66, 0.05); m.add(g, E, { p: [0, SEAT - 0.06, bz], r: [-lean, 0, 0], tone: P.sun, ao: false }); }
    m.add(turnUV(rbox(1.02, 0.1, 0.07, 0.03, { seg: 1 })), W, { p: [0, SEAT + 0.18, bz - 0.09], r: [-lean, 0, 0] });
    // arms
    for (const s of [-1, 1]) { m.add(lathe([[0.055, 0], [0.045, 0.16], [0.055, 0.32]], { seg: 8, fillet: 0 }), E, { p: [s * 0.55, SEAT - 0.04, 0.4], tone: P.cream }); m.add(plank(1.0, 0.17, 0.075, { axis: 'z', seed: s + 6 }), W, { p: [s * 0.55, SEAT + 0.31, 0.0] }); }
    // parasol: a pole in a collar behind the seat, eight puffed panels with a scalloped hem
    const pole = [[0, SEAT - 0.35, -0.62], [0, SEAT + 0.9, -0.64], [0, PAR[1] - 0.3, -0.42], [0, PAR[1] + 0.27, PAR[2] - 0.05]];
    m.add(tube(pole, 0.055, 0.055, { seg: 8, rings: 10 }), E, { tone: P.cream }); for (const y of [SEAT - 0.1]) m.add(puffRing(0.095, 0.16, 10), E, { p: [0, y - 0.08, -0.62], tone: P.coral });
    const ps = m.node('parasol', PAR, null, [TILT, 0, 0]), R = 0.92, top = 0.46, canopy = (inner) => { const n = 8, sub = 4, rings = 6, list = []; for (let k = 0; k < n; k++) { const pos = [], idx = [], uv = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= sub; i++) { const v = j / rings, u = i / sub, a = (k + u) / n * TAU, puff = Math.sin(Math.PI * u), rr = R * Math.sin(v * Math.PI / 2 * 0.98) * (1 + 0.0 * puff), y = top * Math.cos(v * Math.PI / 2) + 0.055 * puff * Math.sin(v * Math.PI * 0.9) - (j === rings ? 0.1 + 0.07 * puff : 0), k2 = j === rings ? 1.0 : 1; pos.push(Math.sin(a) * rr * k2, y - (inner ? 0.02 : 0), Math.cos(a) * rr * k2); uv.push(u, v); }
        for (let j = 0; j < rings; j++) for (let i = 0; i < sub; i++) { const a = j * (sub + 1) + i, b = a + 1, c = a + sub + 1, d = c + 1; inner ? idx.push(a, d, c, a, b, d) : idx.push(a, c, d, a, d, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); list.push(g); } return list; };
    for (const inner of [false, true]) canopy(inner).forEach((g, i) => m.add(g, E, { in: ps, tone: i % 2 ? 0xfffaf0 : P.coral, shade: inner ? 0.86 : 1, ao: false }));
    m.add(lathe([[0, 0.4], [0.09, 0.44], [0.07, 0.5], [0.03, 0.53]], { seg: 10, fillet: 0.02, steps: 1 }), E, { in: ps, tone: P.cream }); m.add(ball(0.075, 10, 8), E, { in: ps, p: [0, 0.57, 0], tone: P.sun });
    // flag on the right arm, ball holder on the left, a big whistle on a cord at the front
    m.add(lathe([[0.03, 0], [0.024, 1.15], [0, 1.16]], { seg: 7, fillet: 0 }), E, { p: [0.62, SEAT + 0.2, -0.42], r: [0, 0, -0.14], tone: P.cream }); m.add(ball(0.055, 9, 7), E, { p: [0.783, SEAT + 1.37, -0.42], tone: P.sun }); m.add(puffRing(0.06, 0.12, 8), E, { p: [0.635, SEAT + 0.26, -0.42], tone: P.coral });
    const fl = m.node('flag', [0.755, SEAT + 1.15, -0.42]), F = extrude([[0, -0.17, 0.02], [0.46, -0.03, 0.05], [0.46, 0.05, 0.05], [0, 0.17, 0.02]], 0.045, { bevel: 0.018, bseg: 1, steps: 2 }); m.add(F, M(flagC, { tex: 'paint', glow: 0.4 }), { in: fl, ao: false });
    m.add(lathe([[0, 0], [0.09, 0], [0.13, 0.09], [0.15, 0.11], [0.11, 0.12]], { seg: 14, fillet: 0.02, steps: 1 }), E, { p: [-0.55, SEAT + 0.345, 0.26], tone: P.coral }); sportBall(m, sport, -0.55, SEAT + (sport === 'tennis' ? 0.56 : 0.6), 0.26);
    const wn = m.node('whistle', [0.55, SEAT + 0.28, 0.53]); m.add(tube([[-0.05, 0.05, -0.03], [-0.055, -0.1, 0], [0, -0.27, 0], [0.055, -0.1, 0], [0.05, 0.05, -0.03]], 0.016, 0.016, { seg: 5, rings: 12 }), E, { in: wn, tone: P.coral }); whistle(m, wn, { s: 0.46, d: 0.42, p: [0, -0.42, 0], r: [0, -0.15, -1.1], body: P.sun });
    return m.done({ ao: 0.42 });
  },
  animate(group, t) {
    const f = group.getObjectByName('flag'), w = group.getObjectByName('whistle'), p = group.getObjectByName('parasol'); f.rotation.y = Math.sin(t * TAU / 2) * 0.28 - 0.35; f.scale.x = 1 - 0.05 * Math.sin(t * TAU) ** 2;
    w.rotation.z = Math.sin(t * TAU / 2 + 0.6) * 0.14; w.rotation.x = Math.sin(t * TAU / 4) * 0.05; p.rotation.set(TILT + Math.sin(t * TAU / 4) * 0.02, 0, Math.cos(t * TAU / 4) * 0.02);
  },
  variants: ['tennis', 'volleyball', 'badminton', 'tabletennis', 'dodgeball'].map((sport, i) => ({ label: ['Tennis', 'Volleyball', 'Badminton', 'Table tennis', 'Dodgeball'][i], opts: { sport } })),
  hitbox: [
    { type: 'box', size: [1.3, SEAT - 0.17, 1.3], pos: [0, 0, 0], note: 'legs and ladder' }, { type: 'box', size: [1.24, 0.17, 1.2], pos: [0, SEAT - 0.17, 0], note: 'seat, stand or sit on it' },
    { type: 'box', size: [1.05, 0.85, 0.2], pos: [0, SEAT, -0.56], note: 'backrest' }, ...[-1, 1].map((s) => ({ type: 'box', size: [0.18, 0.36, 1.0], pos: [s * 0.55, SEAT, 0], note: 'arm' })),
    { type: 'cylinder', size: [0.8, 0.3], pos: [0, 3.96, -0.18], bouncy: true, oneWay: true, note: 'parasol: jump up through it, bounce on top' },
  ],
  notes: 'A lifeguard chair for the umpire, with a ladder, a striped cushion, a parasol, a flag and a big whistle on a cord. The flag colour and the ball on the arm show the sport it is set to. The flag waves and the whistle swings. It is solid, the seat is at the old height so Pip can stand or sit there, and the parasol works as a bouncy landing.',
};

// Arcade: Hop Lane. Why did the chicken cross the road? Because she IS the machine: a plump hen hugging a television, with a
// ring road for a hat and toy cars driving round her comb.
// Names the game looks up: screen (a mesh), marquee, stick, btns > btn0, btn1, arcade-panel (the wings: prize paint goes there).
import { Model, THREE, M, C, V3, TAU, loft, lathe, tube, ring, ball, rbox, cyl, extrude, rectPts, paint, picture, mix, clamp, sstep } from '../worldkit.js';

const HEN = 0xfffaf0, WING = 0xbfaaff, WING2 = 0xd9ccff, PLUM = 0x6b54cf, PLUM_D = 0x4a3aa0, ROAD = 0x66719c, LINE = 0xfffaf0, COMB = 0xf0304a, BEAK = 0xffb020, LIME = 0xa8f05a;
const SCR_W = 0.8, SCR_H = 0.8 * 0.82 / 0.96, TILT = -0.2; // same shape as the old 0.96 x 0.82 screen
const HEAD = [0, 1.86, 0.03], DECK = [0, 0.885, 0.4], DECK_R = 0.3;

// plain plumage with a few soft feather marks, white based. 0.8 m
const feathers = () => paint('hoplane-feathers', 256, 256, 0.8, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
    const x = c * 128 + (r & 1 ? 96 : 32), y = r * 64 + 26;
    g.strokeStyle = '#f7cfa4'; g.lineWidth = 9; g.beginPath(); g.arc(x, y - 6, 17, 0.35, Math.PI - 0.35); g.stroke();
  }
});
const dash = (w, d) => new THREE.BoxGeometry(w, 0.012, d); // painted line lying on a road
const wheel = () => lathe([[0, 0], [0.04, 0], [0.04, 0.19], [0, 0.19]], { seg: 8, fillet: 0 });
// what the screen shows when no game is running: the hen, a road, a river
const demo = () => picture('hoplane-demo', 192, 164, (g, w, h) => {
  g.imageSmoothingEnabled = false; const R = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
  const rows = ['#7ade5e', '#5a6390', '#5a6390', '#7ade5e', '#46b8f2', '#46b8f2', '#7ade5e'], H = h / rows.length;
  rows.forEach((c, i) => R(c, 0, h - (i + 1) * H, w, H + 1));
  for (let x = 6; x < w; x += 32) R('#fff6d8', x, h - 3 * H + H - 2, 18, 4);
  const car = (x, i, c) => { const y = h - (i + 1) * H + 4; R(c, x, y, 38, 15); R('#d8f4ff', x + 9, y + 3, 9, 9); R('#d8f4ff', x + 24, y + 3, 7, 9); }; car(18, 1, '#ff4f5e'); car(136, 1, '#ffd23f'); car(66, 2, '#ff8fc0'); car(150, 2, '#ffffff');
  for (const [x, i, l] of [[10, 4, 62], [118, 4, 50], [58, 5, 70], [160, 5, 60]]) { const y = h - (i + 1) * H + 5; R('#b87434', x, y, l, 14); R('#dfa05c', x, y, l, 5); }
  for (const [x, i] of [[14, 3], [60, 6], [160, 3], [176, 0], [128, 6], [30, 0]]) { const y = h - (i + 1) * H + 2; R('#239246', x, y, 20, 19); R('#48bb52', x, y, 20, 9); }
  const X = 86, Y = h - 4 * H - 2; R('#ffffff', X, Y + 6, 22, 16); R('#ffffff', X + 3, Y - 2, 14, 12); R('#f0304a', X + 6, Y - 8, 8, 7); R('#22213a', X + 6, Y + 2, 3, 4); R('#22213a', X + 12, Y + 2, 3, 4); R('#ffb020', X + 8, Y + 6, 5, 4);
}, { pixel: true });

function car(m, node, toy, c, a, r) {
  const p = [Math.sin(a) * r, 0.055, Math.cos(a) * r], ry = a + Math.PI / 2, at = (x, y, z) => [p[0] + Math.sin(ry) * z + Math.cos(ry) * x, p[1] + y, p[2] + Math.cos(ry) * z - Math.sin(ry) * x];
  m.add(rbox(0.16, 0.085, 0.27, 0.035, { seg: 1 }), toy, { in: node, tone: c, p: at(0, 0.022, 0), r: [0, ry, 0], ao: false, shade: 1.15 });
  m.add(loft([[0, 0.068, 0.085, 0, 4], [0.05, 0.06, 0.07, 0, 4], [0.075, 0.045, 0.05, 0, 4]], { seg: 8, rings: 2, capA: false, capB: false }), toy, { in: node, tone: 0xe6f8ff, p: at(0, 0.1, -0.02), r: [0, ry, 0], ao: false });
  m.add(loft([[0, 0.05, 0.058, 0, 4], [0.025, 0.045, 0.05, 0, 4]], { seg: 8, rings: 1, capA: false }), toy, { in: node, tone: c, p: at(0, 0.17, -0.02), r: [0, ry, 0], ao: false, shade: 1.2 });
  for (const z of [-0.08, 0.08]) m.add(wheel(), toy, { in: node, tone: 0x3c3a5c, p: at(-0.095, 0.036, z), r: [0, ry, -Math.PI / 2], ao: false, order: 'YXZ' });
}

function build() {
  const m = new Model(), hen = M(0xffffff, { tex: feathers(), rim: 0.3 }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 }), glow = M(0xffffff, { kind: 'glow' });
  // ---- plinth and feet
  m.add(loft([[0, 0.56, 0.45, -0.07, 4], [0.03, 0.6, 0.49, -0.07, 4], [0.11, 0.6, 0.49, -0.07, 4], [0.15, 0.55, 0.44, -0.07, 4]], { seg: 20, rings: 4, capA: false }), toy, { tone: PLUM });
  for (const s of [-1, 1]) for (const [a, l] of [[-0.55, 0.2], [0, 0.25], [0.55, 0.2]]) {
    const o = V3(s * 0.31, 0, 0.36), d = V3(Math.sin(a + s * 0.12), 0, Math.cos(a + s * 0.12)).multiplyScalar(l);
    m.add(tube([[o.x, 0.13, o.z], [o.x + d.x * 0.55, 0.1, o.z + d.z * 0.55], [o.x + d.x, 0.055, o.z + d.z]], (v) => mix(0.058, 0.066, v) * (v > 0.95 ? 0.6 : 1), (v) => mix(0.06, 0.055, v) * (v > 0.95 ? 0.6 : 1), { seg: 6, rings: 4 }), toy, { tone: BEAK, shade: 1.1 });
  }
  // ---- plump body
  m.add(loft([[0.13, 0.5, 0.4, -0.05, 2.5], [0.22, 0.6, 0.48, -0.05, 2.5], [0.48, 0.665, 0.53, -0.06, 2.3], [0.85, 0.63, 0.49, -0.09, 2.3], [1.2, 0.53, 0.39, -0.11, 2.3], [1.5, 0.4, 0.29, -0.09, 2.2], [1.75, 0.37, 0.3, -0.03, 2.1]], { seg: 24, rings: 10, capB: false }), hen, { tone: HEN, shade: 1.28 });
  // tail: a fan of fat feathers
  for (const [a, l, z, q] of [[-1.12, 0.33, 0.05, 0], [1.12, 0.33, 0.05, 0], [-0.58, 0.39, 0.02, 1], [0.58, 0.39, 0.02, 1], [0, 0.44, -0.015, 2]]) {
    const c = l * 0.98; m.add(ball(1, 10, 7, 0.2, l * 1.08, 0.07), toy, { tone: [WING, HEN, COMB][q], p: [Math.sin(a) * c, 0.88 + Math.cos(a) * c, -0.545 + z - Math.cos(a) * 0.03], r: [-0.03, 0, -a], shade: 1.2 });
  }
  // service hatch under the tail
  m.add(rbox(0.5, 0.36, 0.08, 0.03, { seg: 1 }), toy, { tone: PLUM, p: [0, 0.24, -0.585], r: [0.05, 0, 0] });
  for (let i = 0; i < 3; i++) m.add(new THREE.BoxGeometry(0.3, 0.035, 0.03), toy, { tone: 0xc9bdff, p: [0, 0.34 + i * 0.075, -0.63], r: [0.05, 0, 0] });
  // ---- coin door and the nest under it
  m.add(rbox(0.4, 0.3, 0.12, 0.035, { seg: 1 }), toy, { tone: PLUM, p: [0, 0.43, 0.41], r: [-0.04, 0, 0] });
  for (const s of [-1, 1]) { m.add(rbox(0.115, 0.17, 0.05, 0.022, { seg: 1 }), toy, { tone: C.gold, p: [s * 0.09, 0.515, 0.465] }); m.add(new THREE.BoxGeometry(0.03, 0.1, 0.02), glow, { tone: 0xff5a4a, p: [s * 0.09, 0.6, 0.512], ao: false }); }
  m.add(lathe([[0, 0.14], [0.1, 0.14], [0.165, 0.27], [0.15, 0.3], [0.11, 0.25], [0, 0.23]], { seg: 12, fillet: 0.02, steps: 1 }), toy, { tone: 0xc98a4a, p: [0, 0.05, 0.47] });
  m.add(ball(0.1, 10, 8, 0.9, 1.2, 0.9), toy, { tone: 0xffe3b8, p: [0, 0.38, 0.47], r: [0, 0, 0.25], shade: 1.1, ao: false });
  // ---- control deck: a stretch of road with a crossing
  const D = (x, y, z) => { const c = Math.cos(DECK_R), s = Math.sin(DECK_R); return [DECK[0] + x, DECK[1] + y * c - z * s, DECK[2] + y * s + z * c]; }, dr = [DECK_R, 0, 0];
  m.add(rbox(1.08, 0.14, 0.44, 0.055, { seg: 2 }), toy, { tone: PLUM, p: D(0, -0.14, 0), r: dr });
  m.add(new THREE.BoxGeometry(0.98, 0.03, 0.34), toy, { tone: ROAD, p: D(0, -0.001, 0), r: dr });
  for (let i = 0; i < 5; i++) m.add(dash(0.13, 0.036), toy, { tone: LINE, p: D(-0.02, 0.014, -0.12 + i * 0.06), r: dr, shade: 1.15 });
  for (const x of [-0.42]) m.add(dash(0.09, 0.03), toy, { tone: LINE, p: D(x, 0.014, 0), r: dr, shade: 1.15 });
  m.add(tube([D(-0.48, -0.07, 0.225), D(0, -0.07, 0.235), D(0.48, -0.07, 0.225)], 0.026, 0.026, { seg: 8, rings: 2 }), glow, { tone: LIME, ao: false });
  const stick = m.node('stick', D(-0.27, 0.015, 0.02), null, dr);
  m.add(ball(0.08, 12, 6, 1, 0.5, 1), toy, { tone: 0x3c3a5c, p: D(-0.27, 0.012, 0.02), r: dr });
  m.add(cyl(0.026, 0.032, 0.17, { seg: 8, bevel: 0.01 }), toy, { in: stick, tone: 0xdfe4f4 }); m.add(ball(0.085, 12, 8), toy, { in: stick, tone: COMB, p: [0, 0.2, 0], shade: 1.15, ao: false });
  const btns = m.node('btns', D(0, 0.015, 0), null, dr);
  [[0.15, 0.06, 0xffd02c], [0.34, 0.03, 0x4cc2ff]].forEach(([x, z, c], i) => {
    m.add(lathe([[0.066, 0.045], [0.092, 0.03], [0.098, 0]], { seg: 14, fillet: 0.01, steps: 1 }), toy, { tone: LINE, p: D(x, 0.01, z), r: dr });
    m.add(lathe([[0, 0], [0.074, 0], [0.072, 0.09, 0.035], [0, 0.105]], { seg: 12, steps: 1 }), toy, { in: m.node('btn' + i, [0, 0, 0], btns), tone: c, p: [x, 0, z], shade: 1.15, ao: false });
  });
  // ---- the television she hugs
  const S0 = [0, 0.96, 0.355], tv = (y, z) => [0, S0[1] + y * Math.cos(TILT) - z * Math.sin(TILT), S0[2] + y * Math.sin(TILT) + z * Math.cos(TILT)], cy = 0.4;
  m.add(extrude(rectPts(1.0, 0.82).map((p) => [...p, 0.13]), 0.36, { bevel: 0.05, steps: 2, holes: [rectPts(SCR_W - 0.02, SCR_H - 0.02).reverse().map((p) => [...p, 0.05])] }), toy, { tone: PLUM, p: tv(cy, -0.06), r: [TILT, 0, 0] });
  // ---- wings, each pivoting at the shoulder
  for (const s of [-1, 1]) {
    const w = m.node(s < 0 ? 'wingL' : 'wingR', [s * 0.44, 1.5, -0.16]), P = (x, y, z) => [s * x - s * 0.44, y - 1.5, z + 0.16];
    // three long flat feathers, layered like roof tiles, their round tips holding the front of the television
    [[1.45, 1.42, 0.125], [1.33, 1.25, 0.125], [1.21, 1.1, 0.12]].forEach(([y, e, h], i) => m.add(tube([P(0.38 + i * 0.03, y + 0.17, -0.27), P(0.545 + i * 0.012, y + 0.07, -0.04), P(0.585 + i * 0.01, y, 0.18), P(0.565, mix(y, e, 0.7), 0.4), P(0.5, e, 0.5 - i * 0.012), P(0.38, e - 0.01, 0.475 - (e - 1) * 0.16)],
      (v) => (0.045 + 0.02 * Math.sin(v * Math.PI)) * (v > 0.99 ? 0.4 : 1), (v) => h * (v < 0.72 ? 1.08 * sstep(-0.12, 0.25, v) : 1.08 * mix(1, 0.22, ((v - 0.72) / 0.28) ** 1.7)), { seg: 8, rings: 9 }), toy, { in: w, tone: i === 1 ? WING2 : WING, shade: 1.18 }));
  }
  // ---- head
  const head = m.node('head', HEAD), R = [0.48, 0.3, 0.43];
  const on = (x, y, out = 0) => [x, y, Math.sqrt(Math.max(0, 1 - (x / R[0]) ** 2 - (y / R[1]) ** 2)) * R[2] + out];
  m.add(ball(1, 20, 12, ...R), toy, { in: head, tone: HEN, shade: 1.28 });
  for (const s of [-1, 1]) m.add(ball(1, 10, 6, 0.08, 0.052, 0.03), toy, { in: head, tone: 0xffa0a0, p: on(s * 0.31, -0.08, -0.012), r: [0.15, s * 0.75, 0], ao: false });
  m.add(loft([[0, 0.115, 0.075, 0, 2.4], [0.07, 0.092, 0.06, 0, 2.2], [0.14, 0.05, 0.035, -0.012], [0.18, 0.012, 0.01, -0.02]], { seg: 12, rings: 6, capA: false }), toy, { in: head, tone: BEAK, p: on(0, -0.045, -0.035), r: [Math.PI / 2 + 0.12, 0, 0], shade: 1.12, ao: false });
  for (const s of [-1, 1]) m.add(ball(1, 8, 6, 0.045, 0.062, 0.04), toy, { in: head, tone: COMB, p: on(s * 0.047, -0.145, 0.04), r: [0, 0, s * 0.2], ao: false, shade: 1.1 });
  const eyes = m.node('eyes', [0, 0.05, 0], head);
  for (const s of [-1, 1]) { const p = on(s * 0.185, 0.05, -0.006); p[1] = 0; m.add(ball(1, 12, 8, 0.066, 0.098, 0.03), toy, { in: eyes, tone: C.ink, p, r: [-0.1, s * 0.42, 0], ao: false }); m.add(ball(0.027, 6, 5), toy, { in: eyes, tone: 0xffffff, p: [p[0] + 0.012, 0.036, p[2] + 0.018], ao: false, shade: 1.3 }); }
  // ---- the hat: a ring road (this is the marquee)
  const hat = m.node('marquee', [0, 0.185, -0.045], head, [-0.1, 0, 0]);
  m.add(lathe([[0.2, -0.05], [0.44, -0.05], [0.53, 0.0, 0.03], [0.53, 0.05, 0.02], [0.2, 0.052]], { seg: 28, fillet: 0, steps: 1 }), toy, { in: hat, tone: ROAD, shade: (x, y, z, nx, ny) => (ny < -0.3 ? 1.7 : 1.1) });
  m.add(ring(0.012, 0.54, 0.54, 0.028, 0.038, { seg: 5, rings: 28, n: 14 }), glow, { in: hat, tone: LIME, ao: false, shadow: false });
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; m.add(dash(0.1, 0.03), toy, { in: hat, tone: LINE, p: [Math.sin(a) * 0.385, 0.05, Math.cos(a) * 0.385], r: [0, a, 0], shade: 1.2, ao: false }); }
  m.add(lathe([[0.29, 0.03], [0.275, 0.08, 0.03], [0.2, 0.16, 0.05], [0, 0.18]], { seg: 14, steps: 1 }), toy, { in: hat, tone: 0x9bea6a, shade: 1.1 });
  const comb = [[-0.2, 0], [0.19, 0], [0.235, 0.13, 0.06], [0.14, 0.14, 0.02], [0.1, 0.245, 0.06], [0.01, 0.245, 0.06], [-0.02, 0.15, 0.02], [-0.07, 0.215, 0.05], [-0.15, 0.2, 0.05], [-0.16, 0.11, 0.02], [-0.25, 0.12, 0.05]];
  m.add(extrude(comb, 0.13, { bevel: 0.045, round: 0.03, steps: 1 }), toy, { in: hat, tone: COMB, p: [0, 0.13, 0], r: [0, -Math.PI / 2, 0], shade: 1.15, ao: false });
  const cars = m.node('cars', [0, 0, 0], hat);
  [[0xff5a78, 0.35], [0xffd02c, 2.35], [0x46b8ff, 4.4]].forEach(([c, a]) => car(m, cars, toy, c, a, 0.4));
  const g = m.done({ ao: 0.5 });
  // the screen stays a plain flat mesh with UV 0..1: the game swaps its material for the running picture
  const pl = new THREE.PlaneGeometry(SCR_W, SCR_H); pl.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
  const scr = new THREE.Mesh(pl, M(0xffffff, { kind: 'glow', tex: demo() })); scr.name = 'screen'; scr.position.set(...tv(cy, 0.055)); scr.rotation.x = TILT; g.add(scr);
  for (const n of ['wingL', 'wingR']) g.getObjectByName(n).traverse((o) => { if (o.isMesh) o.name = 'arcade-panel'; });
  return g;
}

function animate(g, t, opts = {}) {
  const N = (n) => g.getObjectByName(n), play = !!opts.playing, beat = (t * (play ? 2 : 0.75)) % 1, peck = Math.sin(beat * Math.PI) ** 3;
  N('cars').rotation.y = t * TAU / (play ? 3 : 6);
  const h = N('head'); h.position.set(HEAD[0], HEAD[1] + peck * 0.018, HEAD[2] + peck * 0.035); h.rotation.set(peck * 0.05, 0, Math.sin(t * TAU * 0.25) * 0.05);
  N('marquee').scale.y = 1 + Math.sin(t * 4) * 0.03;
  const q = (t % 3) - 2.8; N('eyes').scale.y = q > 0 ? Math.max(0.1, Math.abs(1 - q * 10)) : 1;
  for (const [n, s] of [['wingL', -1], ['wingR', 1]]) { const f = Math.max(0, Math.sin(t * TAU * (play ? 2 : 0.375) + s * 0.8)) * (play ? 1 : 0.7); N(n).rotation.set(0, s * f * 0.1, s * f * 0.07); }
  const a = play ? 1 : 0; N('stick').rotation.set(DECK_R + a * Math.sin(t * TAU) * 0.3, 0, a * Math.sin(t * TAU * 0.5 + 1) * 0.35);
  N('btn0').position.y = play && (t * 2) % 1 < 0.3 ? -0.03 : 0; N('btn1').position.y = play && (t * 1.5 + 0.5) % 1 < 0.25 ? -0.03 : 0;
}

export default {
  id: 'fun_arcade_hop_lane', label: 'Arcade: Hop Lane', family: 'Cards, arcade, stealth and crafting', size: [1.3, 2.3, 1.1],
  build, animate,
  variants: [{ label: 'Waiting for a player', opts: {} }, { label: 'Being played', opts: { playing: true } }],
  hitbox: [
    { type: 'box', size: [1.3, 1.7, 1.06], pos: [0, 0, -0.04], note: 'solid body, television and wings' },
    { type: 'box', size: [1.08, 0.3, 0.3], pos: [0, 0.68, 0.48], note: 'control deck' },
    { type: 'box', size: [1, 0.32, 0.2], pos: [0, 0, 0.55], note: 'feet and nest' },
    { type: 'cylinder', size: [0.54, 0.44], pos: [0, 1.7, -0.01], note: 'head and hat, you can stand on the ring road' },
  ],
  notes: 'Why did the chicken cross the road? This hen is the whole arcade machine: she hugs the screen with both wings and wears a little ring road as a hat, with toy cars driving round her comb. The controls sit on a strip of road with a crossing, and there is an egg waiting under the coin slots. The cars drive, she bobs, blinks and pats the screen; while somebody plays, the stick and the buttons move. The body, the deck and the hat are solid.',
};

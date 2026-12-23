// Stat Shrine: a jolly carved champion who flexes for you. Its belly is a six-sided drum, one toy emblem per stat; the chosen one faces front and glows.
import { Model, THREE, V3, M, TAU, mix, sstep, clamp, rbox, tube, ball, lathe, loft, ring, extrude, starPts, circlePts, heartPts, rectPts, picture, panel, css, paint, rng, tint } from '../worldkit.js';
import { dye } from './_homeyard.js';

// the game's six stats, in drum order, with the old crystal colours (a little brighter)
export const STATS = ['might', 'aim', 'spark', 'grit', 'zip', 'luck'];
const COL = { might: 0xff5a3c, aim: 0xffb21e, spark: 0x9a5cff, grit: 0x3fbf62, zip: 0x22bfe8, luck: 0xff6fb4, any: 0xfff0b0 };
const K = (h) => new THREE.Color(h), W6 = TAU / 6, AP = 0.53, DY = 0.36, DH = 0.86; // drum: distance to a face, bottom, height
// carved and painted wood: just a breath of grain, so faces and pictures stay clean. 1 x 1 m
const grain = () => paint('softgrain', 128, 128, 1, (g, w, h) => { g.fillStyle = '#fdfaf5'; g.fillRect(0, 0, w, h); const R = rng(3); for (let i = 0; i < 13; i++) { const x = R() * w, a = R() * 6, l = 3 + R() * 6; for (const o of [-w, 0, w]) { g.strokeStyle = i % 3 ? 'rgba(150,84,60,0.07)' : 'rgba(255,255,255,0.7)'; g.lineWidth = l; g.beginPath(); for (let y = 0; y <= h; y += 8) g.lineTo(x + o + Math.sin(y / h * TAU + a) * 4, y); g.stroke(); } } });
// sunburst behind the chosen emblem, in its own colour
const burst = (n, c) => picture('statburst-' + n, 128, 172, (g, w, h) => { g.fillStyle = css(tint(c, 0.12)); g.fillRect(0, 0, w, h); g.fillStyle = css(tint(c, 0.24)); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * 200, h / 2 + Math.sin(a) * 200); g.lineTo(w / 2 + Math.cos(a + TAU / 24) * 200, h / 2 + Math.sin(a + TAU / 24) * 200); g.fill(); } const q = g.createRadialGradient(w / 2, h / 2, 14, w / 2, h / 2, 84); q.addColorStop(0, 'rgba(255,255,248,1)'); q.addColorStop(0.45, 'rgba(255,255,240,0.75)'); q.addColorStop(1, 'rgba(255,255,240,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
let HI = false; // finer bevels for the emblem in front
const ex = (o, d, b, q = {}) => extrude(o, d, { bevel: b, bseg: HI ? 2 : 1, steps: HI ? 3 : 1, ...q }), box = (w, h, d, q) => rbox(w, h, d, q, { seg: 1 });
const NAVY = 0x4a51b8, SKIN = 0xffdfa6, CREAM = 0xfff6e2;

// ------------------------------------------------------------------ emblems: fat relief toys about half a metre tall, back at z = 0, facing +Z. put(geo, tone, p, r)
const EMBLEM = {
  might(put, c) { // a boxing-glove fist
    put(loft([[-0.14, 0.13, 0.075], [-0.05, 0.17, 0.09], [0.08, 0.2, 0.1], [0.17, 0.17, 0.09], [0.215, 0.06, 0.04]], { seg: 12, rings: 6, capA: false, capB: false }), c, [0.01, 0.01, 0.07]);
    put(tube([[-0.17, -0.06, 0.1], [-0.19, 0.04, 0.13], [-0.1, 0.09, 0.17], [0.0, 0.07, 0.17]], (v) => 0.062 - v * 0.008, 0.055, { seg: 6, rings: 5 }), tint(c, 0.06));
    put(box(0.29, 0.12, 0.17, 0.04), CREAM, [0.01, -0.25, 0.075]); put(box(0.3, 0.035, 0.18, 0.015), tint(c, -0.08), [0.01, -0.205, 0.075]);
  },
  aim(put, c) { // target with a dart in the middle
    for (const [r, z, q] of [[0.25, 0.09, c], [0.175, 0.115, CREAM], [0.1, 0.14, tint(c, -0.04, 0, -0.06)]]) put(lathe([[r, 0], [r, z], [0, z]], { seg: 18, fillet: 0.025, steps: 1 }), q, [0, 0, 0], [Math.PI / 2, 0, 0]);
    put(tube([[0, 0, 0.1], [0.075, 0.06, 0.22]], 0.02, 0.02, { seg: 6, rings: 1 }), 0xb9774a); for (const a of [0.7, 2.8, 4.9]) put(box(0.012, 0.09, 0.09, 0.005), 0xff5a4a, [0.08 + Math.cos(a) * 0.03, 0.02 + Math.sin(a) * 0.03, 0.225], [0.3, 0.3, a - Math.PI / 2]);
  },
  spark(put, c) { // a plump lightning bolt with two sparks
    put(ex([[0.07, 0.29], [-0.17, -0.03], [-0.03, -0.03], [-0.09, -0.29], [0.18, 0.06], [0.03, 0.06], [0.17, 0.29]], 0.15, 0.045, { round: 0.03 }), c, [0, 0, 0.07]);
    for (const [x, y, s] of [[-0.19, 0.17, 0.09], [0.2, -0.17, 0.075]]) put(ex(starPts(s, s * 0.42, 4), 0.08, 0.02, { round: 0 }), tint(c, 0.14), [x, y, 0.035]);
  },
  grit(put, c) { // a shield with a heart on it
    const sh = (k) => [[0, 0.27 * k, 0], [0.12 * k, 0.225 * k], [0.24 * k, 0.215 * k, 0.05], [0.235 * k, 0], [0.16 * k, -0.17 * k, 0.1], [0, -0.29 * k, 0.03], [-0.16 * k, -0.17 * k, 0.1], [-0.235 * k, 0], [-0.24 * k, 0.215 * k, 0.05], [-0.12 * k, 0.225 * k]];
    put(ex(sh(1).reverse(), 0.12, 0.04), CREAM, [0, 0, 0.055]); put(ex(sh(0.78).reverse(), 0.12, 0.03, { bseg: 1 }), c, [0, 0, 0.09]); put(ex(heartPts(0.25, 16), 0.07, 0.03, { round: 0 }), CREAM, [0, 0.01, 0.16]);
  },
  zip(put, c) { // a winged boot
    put(loft([[0.06, 0.09, 0.07, 0], [0.0, 0.082, 0.07, 0], [-0.07, 0.088, 0.075, 0, 2.2, 0.005], [-0.14, 0.15, 0.08, 0, 2.5, 0.07], [-0.2, 0.205, 0.085, 0, 2.7, 0.115], [-0.25, 0.2, 0.085, 0, 2.8, 0.115]].reverse(), { seg: 12, rings: 7, capA: false }), c, [-0.05, 0.01, 0.07]);
    put(box(0.43, 0.05, 0.19, 0.022), CREAM, [0.065, -0.285, 0.075]); put(box(0.24, 0.09, 0.18, 0.04), CREAM, [-0.05, 0.05, 0.07]);
    for (const [a, l, y] of [[0.95, 0.25, 0.0], [0.5, 0.23, -0.06], [0.05, 0.18, -0.12]]) put(ball(1, 8, 5, l / 2, 0.055, 0.04), tint(CREAM, 0.03), [-0.06 - Math.cos(a) * l * 0.42, y + Math.sin(a) * l * 0.42, 0.16], [0, 0, -a]);
  },
  luck(put, c) { // a four-leaf clover, stalk and all
    put(tube([[0, 0, 0.05], [0.03, -0.16, 0.06], [0.11, -0.28, 0.06]], (v) => 0.03 + v * 0.008, 0.03, { seg: 6, rings: 5 }), tint(c, -0.12)); const h = heartPts(0.28, 14).map(([x, y]) => [x, y + 0.125, 0]);
    for (let i = 0; i < 4; i++) put(ex(h, 0.12, 0.045, { round: 0 }), i % 2 ? tint(c, 0.05) : c, [0, 0.03, 0.065], [0, 0, (i + 0.5) * TAU / 4]); put(ball(0.05, 8, 6, 1, 1, 0.7), CREAM, [0, 0.03, 0.125]);
  },
};
// what the shrine gives, held up on the champion's head
const GIFT = {
  point(put) { put(extrude(starPts(0.27, 0.155), 0.17, { bevel: 0.06, round: 0.05 }), 0xffd23a, [0, 0.25, 0]); },
  skill(put) { // an open book
    for (const s of [-1, 1]) { put(rbox(0.27, 0.035, 0.34, 0.015), 0xe0409a, [s * 0.128, 0.13, 0], [1.05, 0, s * 0.26]); put(rbox(0.235, 0.06, 0.29, 0.025), 0xfffaf0, [s * 0.122, 0.155, 0.03], [1.05, 0, s * 0.26]); } put(extrude(starPts(0.075, 0.04), 0.03, { bevel: 0.01, bseg: 1, round: 0.01 }), 0xffc02e, [0.125, 0.22, 0.09], [-0.5, 0, 0.2]);
  },
  blessing(put) { // a sand timer: this gift runs out
    for (const y of [0.03, 0.45]) put(lathe([[0, 0], [0.17, 0], [0.17, 0.06], [0, 0.06]], { seg: 14, fillet: 0.025, steps: 1 }), 0xe08a3c, [0, y, 0]); put(lathe([[0, 0.09], [0.13, 0.09, 0.02], [0.13, 0.17, 0.05], [0.035, 0.27, 0.03], [0.13, 0.37, 0.05], [0.13, 0.45, 0.02], [0, 0.45]], { seg: 14, steps: 2 }), 0xe8fbff); 
    put(lathe([[0, 0.1], [0.137, 0.1, 0.01], [0.137, 0.17, 0.05], [0.09, 0.215, 0.01], [0, 0.215]], { seg: 14, steps: 1 }), 0xffc93c); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; put(tube([[Math.sin(a) * 0.145, 0.06, Math.cos(a) * 0.145], [Math.sin(a) * 0.145, 0.47, Math.cos(a) * 0.145]], 0.018, 0.018, { seg: 5, rings: 1 }), 0xffc58a); }
  },
  respec(put) { // round and back to the start
    const a0 = 1.0, a1 = TAU - 0.75, P = Array.from({ length: 9 }, (_, i) => { const a = mix(a0, a1, i / 8); return [Math.sin(a) * 0.19, 0.26 + Math.cos(a) * 0.19, 0]; }); put(tube(P, 0.055, 0.06, { seg: 7, rings: 14 }), 0x4fd65e);
    put(extrude([[-0.135, -0.05], [0.135, -0.05], [0, 0.23, 0.02]], 0.15, { bevel: 0.035, round: 0.03, bseg: 1 }), 0x4fd65e, [Math.sin(a1) * 0.19, 0.26 + Math.cos(a1) * 0.19, 0], [0, 0, -Math.atan2(Math.cos(a1), -Math.sin(a1))]);
  },
};

export default {
  id: 'rpg_stat_shrine', label: 'Stat Shrine', family: 'Pets, quests and exploration', size: [2.1, 2.6, 2.1],
  build({ stat = 'any', mode = 'point', spent = false } = {}) {
    const m = new Model(), k = K(0), hue = COL[stat] ?? COL.any, band = stat === 'any' ? 0xff6fa0 : hue, pick = STATS.indexOf(stat);
    const st = M(0xffffff, { tex: 'stone', emissive: 0xa098c0, glow: 0.2 }), wd = M(0xffffff, { tex: grain(), emissive: 0xa88a80, glow: 0.2 }), gl = M(0xffffff, { kind: 'gloss', reflect: 0.05, emissive: 0x706060, glow: 0.1 });
    // round stone step, with a paved lip
    m.add(lathe([[0, 0], [1.0, 0, 0.03], [0.97, 0.14, 0.06], [0.7, 0.15]], { seg: 26, steps: 2 }), st, { tone: 0xfff2dc }); m.add(lathe([[0.79, 0.13], [0.77, 0.25, 0.06], [0, 0.25]], { seg: 24, steps: 2 }), st, { tone: 0xcfc0f4 });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * W6; m.add(ball(1, 7, 4, 0.075, 0.045, 0.075), gl, { p: [Math.sin(a) * 0.885, 0.145, Math.cos(a) * 0.885], tone: COL[STATS[i]], ao: false }); }
    // two big planted feet peeping out under the drum
    for (const s of [-1, 1]) m.add(dye(loft([[0, 0.2, 0.24], [0.06, 0.215, 0.255], [0.15, 0.18, 0.2, -0.02], [0.2, 0.05, 0.06, -0.03]], { seg: 11, rings: 5, capA: false }), () => NAVY), gl, { p: [s * 0.3, 0.235, 0.47], r: [0, s * 0.22, 0] });
    // bearing under the drum and the shoulders above it
    m.add(lathe([[0.3, 0.24], [0.46, 0.25, 0.03], [0.46, 0.345, 0.03], [0.3, 0.355]], { seg: 18, steps: 1 }), wd, { tone: 0xffc45e });
    const drum = m.node('drum', [0, DY, 0], null, [0, pick < 0 ? 0 : -pick * W6, 0]), hex = (r) => Array.from({ length: 6 }, (_, i) => [Math.sin((i + 0.5) * W6) * r, Math.cos((i + 0.5) * W6) * r]);
    const R = AP / Math.cos(W6 / 2); m.add(extrude(hex(R).reverse(), DH, { bevel: 0.05, round: 0.06, steps: 1 }), wd, { in: drum, p: [0, DH / 2, 0], r: [Math.PI / 2, 0, 0], tone: 0x7a80e6 });
    STATS.forEach((n, i) => { const a = i * W6, f = m.node('face' + i, [Math.sin(a) * AP, DH / 2, Math.cos(a) * AP], drum, [0, a, 0]), lit = i === pick && !spent, c = COL[n];
      HI = i === Math.max(0, pick); m.add(extrude(rectPts(0.52, 0.7), 0.06, { bevel: 0.022, round: 0.05, steps: 1, bseg: 1 }), wd, { in: drum, p: [Math.sin(a) * (AP - 0.004), DH / 2, Math.cos(a) * (AP - 0.004)], r: [0, a, 0], tone: lit ? 0xffc93c : CREAM, ao: !lit });
      if (lit) m.add(panel(0.41, 0.59), M(0xffffff, { kind: 'glow', tex: burst(n, c) }), { in: f, p: [0, 0, 0.032], ao: false });
      const host = lit ? f : drum, mt = lit ? M(0xffffff, { kind: 'gloss', reflect: 0.05, emissive: tint(c, -0.1), glow: 0.4 }) : gl;
      EMBLEM[n]((g, tone, p = [0, 0, 0], r = [0, 0, 0]) => { if (lit) return m.add(g, mt, { in: host, tone, p: [p[0], p[1], p[2] + 0.03], r, ao: false }); const q = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0, AP + 0.02)).multiply(new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), V3(1, 1, 1))); const h = g.clone(); h.applyMatrix4(q).translate(0, DH / 2, 0); m.add(h, mt, { in: host, tone }); }, c); });

    const body = m.node('body', [0, DY + DH, 0]); // everything above the drum breathes together
    m.add(lathe([[0, 0.0], [0.5, 0.01, 0.03], [0.62, 0.05, 0.05], [0.58, 0.19, 0.1], [0.3, 0.31, 0.05], [0, 0.31]], { seg: 20, steps: 1 }), wd, { in: body, tone: 0x7a80e6 });
    m.add(ring(0.045, 0.6, 0.6, 0.035, 0.035, { seg: 5, rings: 20 }), wd, { in: body, tone: 0xffc45e });
    // the flexing arms: shoulder, a bun of a biceps, forearm and fist
    for (const s of [-1, 1]) { const arm = m.node(s < 0 ? 'armL' : 'armR', [s * 0.52, 0.14, 0], body, [0, 0, 0]), P = (x, y, z) => [s * x, y, z];
      m.add(ball(0.2, 10, 7), wd, { in: arm, tone: 0x7a80e6 }); m.add(tube([P(0, 0, 0), P(0.18, -0.01, 0.02), P(0.36, 0.02, 0.04)], (v) => mix(0.15, 0.125, v), 0.13, { seg: 9, rings: 3 }), wd, { in: arm, tone: SKIN });
      const bi = m.node(s < 0 ? 'bicL' : 'bicR', P(0.2, 0.07, 0.03), arm); m.add(ball(1, 10, 7, 0.155, 0.155, 0.15), wd, { in: bi, tone: SKIN });
      const el = m.node(s < 0 ? 'elbowL' : 'elbowR', P(0.36, 0.02, 0.04), arm); m.add(ball(0.13, 9, 6), wd, { in: el, tone: SKIN }); m.add(tube([[0, 0, 0], P(0.02, 0.18, 0.02), P(-0.03, 0.34, 0.04)], (v) => 0.125 - 0.03 * v, (v) => 0.125 - 0.03 * v, { seg: 9, rings: 3 }), wd, { in: el, tone: SKIN });
      m.add(ring(0, 0.1, 0.1, 0.035, 0.05, { seg: 6, rings: 10, n: 10 }), wd, { in: el, p: P(-0.02, 0.29, 0.035), tone: band });
      m.add(loft([[0, 0.09, 0.09], [0.06, 0.145, 0.14], [0.17, 0.15, 0.145], [0.24, 0.1, 0.1], [0.255, 0.02, 0.02]], { seg: 10, rings: 6, capA: false }), wd, { in: el, p: P(-0.035, 0.32, 0.04), tone: SKIN }); m.add(tube([P(-0.13, 0.4, 0.09), P(-0.12, 0.46, 0.17), P(0.02, 0.46, 0.2)], 0.045, 0.045, { seg: 7, rings: 4 }), wd, { in: el, tone: SKIN }); }

    const head = m.node('head', [0, 0.25, 0.02], body); head.scale.setScalar(1.1);
    m.add(loft([[0, 0.24, 0.22], [0.06, 0.36, 0.32], [0.22, 0.39, 0.345], [0.42, 0.355, 0.325], [0.55, 0.23, 0.21], [0.6, 0.03, 0.03]], { seg: 18, rings: 9, capA: false }), wd, { in: head, tone: SKIN });
    for (const s of [-1, 1]) m.add(ball(1, 8, 5, 0.075, 0.095, 0.075), wd, { in: head, p: [s * 0.385, 0.24, 0], tone: SKIN });
    const fz = (x, y) => Math.sqrt(Math.max(0, 1 - (x / 0.39) ** 2)) * 0.345 * (y > 0.3 ? 1 - (y - 0.3) * 0.25 : 1);
    const ink = 0x3a2c5c, stroke = (pts, w, tone = ink) => m.add(tube(pts.map(([x, y]) => [x, y, fz(x, y) + 0.002]), w, w * 0.7, { seg: 5, rings: 5 }), gl, { in: head, tone, ao: false });
    for (const s of [-1, 1]) { const d = spent ? -1 : 1; stroke([[s * 0.085, 0.265 - d * 0.018], [s * 0.145, 0.265 + d * 0.035], [s * 0.205, 0.265 - d * 0.018]], 0.021); // happy, or fast asleep
      m.add(ball(1, 8, 5, 0.055, 0.036, 0.02), gl, { in: head, p: [s * 0.235, 0.175, fz(0.235, 0.17) - 0.004], r: [0, s * 0.65, 0], tone: 0xff9a8c, ao: false }); }
    m.add(ball(1, 8, 6, 0.062, 0.05, 0.055), wd, { in: head, p: [0, 0.21, 0.36], tone: 0xffb98c, ao: false });
    for (const s of [-1, 1]) stroke([[s * 0.06, spent ? 0.335 : 0.325], [s * 0.14, 0.352], [s * 0.225, spent ? 0.31 : 0.345]], 0.026, 0x8a4a3a); // proud brows
    if (spent) m.add(ball(1, 8, 5, 0.035, 0.028, 0.02), gl, { in: head, p: [0, 0.1, 0.33], tone: ink, ao: false }); else m.add(extrude([[-0.105, 0.045], [-0.06, -0.035], [0.06, -0.035], [0.105, 0.045]], 0.04, { bevel: 0.012, round: 0.05, bseg: 1 }), gl, { in: head, p: [0, 0.105, 0.325], r: [0.18, 0, 0], tone: 0xfffaf0, ao: false });
    // sweatband with a knot and two tails behind, and a tuft of carved hair
    m.add(tube(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.sin(a) * 0.35, 0.4 + 0.02 * Math.cos(a), Math.cos(a) * 0.315]; }), 0.045, 0.06, { closed: true, seg: 6, rings: 20, square: 3 }), gl, { in: head, tone: band });
    m.add(ball(0.07, 9, 6), gl, { in: head, p: [0, 0.39, -0.35], tone: band }); for (const s of [-1, 1]) m.add(tube([[0, 0.39, -0.36], [s * 0.1, 0.33, -0.44], [s * 0.13, 0.17, -0.46]], (v) => 0.03 + v * 0.035, 0.018, { seg: 7, rings: 5, up: V3(0, 0, 1) }), gl, { in: head, tone: band });

    if (!spent) { const gift = m.node('gift', [0, 0.61, 0], head); gift.scale.setScalar(0.86); GIFT[mode]((g, tone, p = [0, 0, 0], r = [0, 0, 0]) => m.add(g, M(0xffffff, { kind: 'gloss', reflect: 0.08, emissive: 0xb08850, glow: 0.35 }), { in: gift, tone, p, r, ao: false })); }
    const g = m.done({ ao: 0.5 }); this.animate(g, 0, { stat, mode, spent }); return g;
  },
  animate(group, t, { stat = 'any', spent = false } = {}) {
    const n = (q) => group.getObjectByName(q), pick = STATS.indexOf(stat), b = n('body'), h = n('head');
    if (spent) { // worn out: arms down, dozing until the next visitor
      b.scale.setScalar(1 + Math.sin(t * 1.4) * 0.012); h.rotation.set(0.12 + Math.sin(t * 1.4) * 0.03, 0, 0.09); for (const [s, q] of [[-1, 'L'], [1, 'R']]) { n('arm' + q).rotation.set(0.1, 0, -s * 1.05); n('elbow' + q).rotation.set(0, 0, -s * 1.68); n('bic' + q).scale.setScalar(0.8); } n('drum').rotation.y = -Math.max(0, pick) * W6; return;
    }
    const T = 2.4, u = (((t / T) % 1) + 1) % 1, pump = Math.max(0, Math.sin(u * TAU)), q = Math.max(0, Math.sin(u * TAU * 2)) * (u < 0.5 ? 1 : 0.0);
    b.scale.set(1 + q * 0.02, 1 - q * 0.03 + pump * 0.02, 1 + q * 0.02); h.rotation.set(-0.03 + pump * -0.05, Math.sin(t * TAU / T / 2) * 0.08, 0);
    for (const [s, k] of [[-1, 'L'], [1, 'R']]) { n('arm' + k).rotation.set(0, 0, s * (0.12 + pump * 0.1)); n('elbow' + k).rotation.set(0, 0, s * pump * 0.28); n('bic' + k).scale.setScalar(0.95 + pump * 0.3); }
    const gift = n('gift'); gift.position.y = 0.61 + Math.sin(t * 2) * 0.025; gift.rotation.y = Math.sin(t * 1.1) * 0.45;
    // any: the belly clicks round one picture at a time. A chosen stat stays in front and pops with every flex
    if (pick < 0) { const D = 1.6, i = Math.floor(t / D), f = t / D - i, e = f < 0.7 ? 0 : (f - 0.7) / 0.3; n('drum').rotation.y = -(i + (e ? 1 - Math.pow(1 - e, 3) * Math.cos(e * 5) : 0)) * W6; }
    else { n('drum').rotation.y = -pick * W6 + Math.sin(t * 1.3) * 0.05; n('face' + pick).scale.setScalar(1 + pump * 0.1); }
  },
  variants: [
    { label: 'Any stat', opts: {} }, { label: 'Might', opts: { stat: 'might', mode: 'blessing' } }, { label: 'Aim', opts: { stat: 'aim', mode: 'blessing' } }, { label: 'Spark', opts: { stat: 'spark', mode: 'blessing' } }, { label: 'Grit', opts: { stat: 'grit', mode: 'blessing' } }, { label: 'Zip', opts: { stat: 'zip', mode: 'blessing' } }, { label: 'Luck', opts: { stat: 'luck', mode: 'blessing' } },
    { label: 'Gives a skill point', opts: { mode: 'skill' } }, { label: 'Refunds points', opts: { mode: 'respec' } }, { label: 'Used up, asleep', opts: { spent: true } },
  ],
  hitbox: ({ spent = false } = {}) => [
    { type: 'cylinder', size: [0.98, 0.15], pos: [0, 0, 0], note: 'step' }, { type: 'cylinder', size: [0.72, 1.35], pos: [0, 0.13, 0], note: 'drum and shoulders' }, { type: 'sphere', size: [0.4], pos: [0, 1.78, 0.02], note: 'head' },
    ...[-1, 1].map((s) => (spent ? { type: 'box', size: [0.38, 0.9, 0.36], pos: [s * 0.88, 0.5, 0.04], note: 'arm, hanging' } : { type: 'box', size: [0.42, 0.82, 0.38], pos: [s * 0.81, 1.22, 0.05], note: 'flexed arm' })),
  ],
  notes: 'A jolly carved champion who flexes for you. Its belly is a drum with one toy emblem for each stat: fist, target, bolt, shield, winged boot and clover. The chosen stat faces front, glows and colours the sweatband; with any stat, the drum clicks round. The toy on its head shows the gift: a star for a stat point, a book for a skill point, a sand timer for a short boost, a loop arrow for a refund. Once used it dozes off with its arms down.',
};

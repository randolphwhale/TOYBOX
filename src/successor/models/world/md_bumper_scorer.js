// Bumper Scorer: a plump pinball mushroom in a striped rubber swim ring, with a star sewn on its cap. Bump it and it squashes, screws up its
// eyes and lights up. Moving nodes: body (squash, everything soft hangs in it), cap (hops a beat later), ring (bulges), eyesOpen / eyesShut,
// lampsA / lampsB (the lit bulbs, two sets that take turns), sparks (only in the bump).
import { Model, M, V3, TAU, clamp, mix, sstep, tube, ball, lathe, extrude, starPts, circlePts, tint } from '../worldkit.js';
import { drape, sheet, normalOf } from './_drape.js';

const PINK = 0xff4d9a, CREAM = 0xfff2d2, INK = 0x35264f, INDIGO = 0x5560f0, LEMON = 0xffe23a, CY = 0.64, DOME = 0.54;
// dome of the cap, heights above the cap's node; its top is 1.26 m above the ground
const capR = (y) => 0.99 * Math.pow(Math.max(0, 1 - Math.pow(clamp((y - 0.1) / DOME), 2.3)), 1 / 2.1);
const capTop = (x, z) => { const q = Math.min(0.995, Math.hypot(x, z) / 0.99); return 0.1 + DOME * Math.pow(1 - Math.pow(q, 2.1), 1 / 2.3); };
const top = (x, y) => V3(x, capTop(x, -y), -y); // drawn from above: up = away from the front
const face = (x, y) => { const r = capR(y), a = x / 0.94; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }; // the face sits on the front of the cap

const T = 1.6; // one bump in the loop
function pose(g, t, opts = {}) {
  const N = (n) => g.getObjectByName(n), hit = opts.state === 'hit', c = t % T, B = N('body'), cap = N('cap'), R = N('ring');
  if (!hit) { const b = Math.sin(t / T * TAU); B.scale.set(1 - 0.008 * b, 1 + 0.014 * b, 1 - 0.008 * b); cap.position.y = CY - 0.14; cap.scale.set(1, 1, 1); cap.rotation.set(0, 0, 0.018 * Math.sin(t / T * TAU * 0.5)); R.scale.set(1, 1, 1); }
  else { // contact at 0.12 s, hard squash, spring back with two wobbles; the cap is late by a beat
    const e = c - 0.12, w = (q, f, k) => (q < 0 ? 0 : Math.cos(q * f) * Math.exp(-q * k)), s = c < 0.12 ? sstep(0.04, 0.12, c) : w(e, 17, 4.2), l = w(e - 0.07, 17, 3.8);
    B.scale.set(1 + 0.13 * s, 1 - 0.24 * s, 1 + 0.13 * s); cap.position.y = CY - 0.14 - 0.05 * l; cap.scale.set(1 + 0.05 * l, 1 - 0.12 * l, 1 + 0.05 * l); cap.rotation.set(0.05 * l, 0, 0.04 * l); R.scale.set(1 + 0.035 * s, 1 - 0.12 * s, 1 + 0.035 * s);
  }
  const wince = hit && c > 0.08 && c < 0.75, blink = !hit && (t % 3.2) > 3.08; N('eyesOpen').visible = !wince; N('eyesOpen').scale.y = blink ? 0.15 : 1; N('eyesShut').visible = wince; N('mouthO').visible = wince; N('smile').visible = !wince;
  const flash = hit && c > 0.1 && c < 1.0, k = Math.floor(t * (flash ? 10 : 2.5)); N('lampsA').visible = k % 2 === 0; N('lampsB').visible = flash ? k % 2 === 0 : k % 2 === 1; const gs = N('starGlow'); if (gs) gs.visible = flash && k % 2 === 0;
  const S = N('sparks'); if (S) { const q = clamp((c - 0.1) / 0.55); S.visible = q > 0 && q < 1; if (S.visible) { const o = 1 - (1 - q) ** 2; S.scale.set(0.55 + 0.5 * o, 0.7 + 0.5 * o, 0.55 + 0.5 * o); } }
}

export default {
  id: 'md_bumper_scorer', label: 'Bumper Scorer', family: 'Mode kit', size: [2.2, 1.3, 2.2],
  build(opts = {}) {
    const col = opts.color ?? PINK, m = new Model(), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.05 }), rubber = M(0xffffff, { tex: 'paint' }), glow = M(0xffffff, { kind: 'glow' });
    // turned foot, bolted down
    m.add(lathe([[0.9, 0], [0.92, 0.07, 0.04], [0.82, 0.14, 0.04], [0.6, 0.17]], { seg: 32, steps: 2 }), toy, { tone: CREAM, shade: 1.05 });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; m.add(ball(1, 8, 4, 0.065, 0.045, 0.065), toy, { p: [Math.sin(a) * 0.845, 0.125, Math.cos(a) * 0.845], tone: LEMON, ao: false }); }
    // stalk, the soft body
    const B = m.node('body', [0, 0.14, 0]), IB = { in: B, p: [0, -0.14, 0] };
    m.add(lathe([[0.7, 0.14], [0.58, 0.26, 0.05], [0.56, 0.5, 0.1], [0.68, 0.72]], { seg: 28, steps: 3 }), toy, { ...IB, tone: CREAM, shade: 1.2 });
    // striped rubber swim ring round its middle
    const R = m.node('ring', [0, 0.17, 0], B), stripes = 12;
    for (let i = 0; i < stripes; i++) { const a0 = i / stripes * TAU; m.add(sheet(3, 9, (u, v) => { const a = a0 + u * TAU / stripes, q = v * TAU - Math.PI, r = 0.79 + 0.22 * Math.cos(q), y = 0.15 * Math.sin(q); return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, { w: 0.5, h: 1 }), rubber, { in: R, tone: i % 2 ? 0xffffff : INDIGO, shade: 1.25 }); }
    m.add(tube([[0.4, 0.12, -0.7], [0.44, 0.19, -0.76], [0.47, 0.23, -0.81]], (v) => 0.05 + 0.02 * v, undefined, { seg: 7, rings: 3 }), rubber, { in: R, tone: 0xffffff }); // blow-up valve at the back
    // mushroom cap: a fat dome with a rolled brim and gills below
    const P = m.node('cap', [0, CY - 0.14, 0], B); P.position.y = CY - 0.14; const prof = [[0.55, 0.06], [0.75, 0.03], [0.9, -0.02], [0.975, 0.02], [0.99, 0.1]]; for (let i = 1; i <= 9; i++) { const y = 0.1 + DOME * Math.sin(i / 9 * Math.PI / 2); prof.push([i === 9 ? 0 : capR(y), y]); }
    m.add(lathe(prof, { seg: 36, fillet: 0, steps: 1, cos: 0.2 }), toy, { in: P, tone: col, shade: (x, y) => mix(0.98, 1.12, sstep(0, 0.5, y)) });
    // face on the front of the cap, where the game camera sees it
    const FY = 0.31, eo = m.node('eyesOpen', [0, FY, 0], P), es = m.node('eyesShut', [0, 0, 0], P), on = { p: [0, -FY, 0], ao: false }, line = (node, pts, w) => m.add(tube(pts.map(([x, y]) => face(x, y).addScaledVector(normalOf(face, x, y), 0.018)), w, w * 0.7, { seg: 6, rings: 6, up: V3(0, 0, 1) }), toy, { in: node, tone: INK, ao: false });
    for (const s of [-1, 1]) {
      m.add(drape(extrude(circlePts(0.078, 14, 0, 0, 0.12), 0.05, { bevel: 0.02, bseg: 1 }), face, { x: s * 0.2, y: FY, lift: 0.01 }), toy, { in: eo, tone: INK, ...on }); m.add(drape(extrude(circlePts(0.034, 8), 0.02, { bevel: 0.006, bseg: 1 }), face, { x: s * 0.2 + 0.022, y: FY + 0.045, lift: 0.04 }), toy, { in: eo, tone: 0xffffff, shade: 1.2, ...on });
      line(es, [[s * 0.3, FY + 0.09], [s * 0.13, FY], [s * 0.3, FY - 0.09]], 0.03);
      m.add(drape(extrude(circlePts(0.085, 12, 0, 0, 0.055), 0.02, { bevel: 0.006, bseg: 1 }), face, { x: s * 0.4, y: FY - 0.075, lift: 0.004 }), toy, { in: P, tone: tint(col, 0.17), shade: 1.15, ao: false });
    }
    line(m.node('smile', [0, 0, 0], P), [[-0.075, FY - 0.055], [0, FY - 0.095], [0.075, FY - 0.055]], 0.024); m.add(drape(extrude(circlePts(0.055, 10, 0, 0, 0.065), 0.03, { bevel: 0.01, bseg: 1 }), face, { y: FY - 0.06, lift: 0.008 }), toy, { in: m.node('mouthO', [0, 0, 0], P), tone: INK, ao: false });
    for (const [a, y, q] of [[1.25, 0.34, 0.13], [2.1, 0.42, 0.17], [2.95, 0.3, 0.12], [-2.45, 0.42, 0.16], [-1.55, 0.31, 0.14]]) { // paler freckles round the sides and back
      const S = (x, y) => { const p = face(x, y), c = Math.cos(a), s = Math.sin(a); return V3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); };
      m.add(sheet(14, 1, (u, v) => { const w = -u * TAU, k = q * v; return S(Math.cos(w) * k, y + Math.sin(w) * k * (y > 0.4 ? 0.52 : 0.75)).addScaledVector(normalOf(S, 0, y), 0.012 - 0.004 * v); }), toy, { in: P, tone: tint(col, 0.17), shade: 1.1, ao: false }); }
    // cream welt that carries the lamps
    m.add(tube(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return V3(Math.sin(a) * 0.975, 0.1, Math.cos(a) * 0.975); }), 0.05, 0.075, { closed: true, seg: 7, rings: 36 }), toy, { in: P, tone: CREAM, shade: 1.12 });
    const A = m.node('lampsA', [0, 0, 0], P), Bl = m.node('lampsB', [0, 0, 0], P);
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, p = [Math.sin(a) * 1.022, 0.1, Math.cos(a) * 1.022]; m.add(ball(0.062, 7, 4), toy, { in: P, p, tone: 0xffb52e, ao: false }); m.add(ball(0.074, 8, 5), glow, { in: i % 2 ? Bl : A, p, tone: 0xfff27a, ao: false, shadow: false }); }
    // big star laid over the dome, a small dot between its arms
    // the star is cut into a fan of small triangles, so that it follows the dome
    const fan = (R0, lift, th) => { const n = 40, rr = (u) => { const q = ((u * 5) % 1 + 1) % 1, k = Math.abs(q * 2 - 1), a = Math.PI / 5 * (1 - k), r = R0 * 0.55, dx = R0 - r * Math.cos(Math.PI / 5), dy = r * Math.sin(Math.PI / 5), e = R0 * dy / (dy * Math.cos(a) + dx * Math.sin(a)); return e * (1 - 0.1 * Math.exp(-((a / 0.12) ** 2))); };
      return sheet(n, 6, (w, v) => { const u = 1 - w, [k, h] = [[1.0, -0.03], [1.0, th * 0.6], [0.965, th], [0.75, th], [0.45, th], [0.2, th], [0.001, th]][Math.round(v * 6)], a = u * TAU, r = rr(u) * k, x = Math.sin(a) * r, y = Math.cos(a) * r; return top(x, y).addScaledVector(normalOf(top, x, y), lift + h); }); };
    m.add(fan(0.62, 0, 0.055), toy, { in: P, tone: LEMON, shade: 1.12, ao: false }); m.add(fan(0.65, 0, 0.06), glow, { in: m.node('starGlow', [0, 0, 0], P), tone: 0xfff9b8, ao: false, shadow: false });
    if (opts.state === 'hit') { const S = m.node('sparks', [0, 0.75, 0]); for (let i = 0; i < 7; i++) { const a = (i + 0.5) / 7 * TAU, hi = i % 2 === 0; m.add(extrude(starPts(hi ? 0.15 : 0.2, hi ? 0.078 : 0.105), 0.07, { bevel: 0.025, bseg: 1, round: 0.02, steps: 1 }), glow, { in: S, p: [Math.sin(a) * 1.25, hi ? 0.55 : 0.2, Math.cos(a) * 1.25], r: [-0.3, a, a], tone: hi ? 0xffffff : 0xffe55a, ao: false, shadow: false }); } }
    const g = m.done(); pose(g, 0, opts); return g;
  },
  animate: pose,
  variants: [{ label: 'Ready', opts: {} }, { label: 'Bumped (loop)', opts: { state: 'hit' } }, { label: 'Another colour', opts: { color: 0x4d9dff } }],
  hitbox: [{ type: 'cylinder', size: [1.0, 0.55], pos: [0, 0, 0], bouncy: true, note: 'rubber ring, knocks you away' }, { type: 'cylinder', size: [1.02, 0.45], pos: [0, 0.55, 0], bouncy: true, note: 'cap, bounces you up; a ground pound bounces higher' }, { type: 'cylinder', size: [0.68, 0.24], pos: [0, 1.0, 0], bouncy: true, note: 'top of the cap, same bounce' }],
  notes: 'A plump pinball mushroom in a rubber swim ring. Bump it from any side and it squashes flat, screws up its eyes, flashes its lamps and its star, and knocks you away for points. Land on the cap to bounce up; a ground pound bounces you higher. The lamps take turns while it waits, and the cap can be any colour.',
};

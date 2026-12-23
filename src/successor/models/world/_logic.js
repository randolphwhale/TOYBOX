// Logic boxes: the shared parts of the "wooden toy electronics set". Every logic piece (AND, OR, latch, timer...) is this same
// chunky wooden box with an enamel lid, plus ONE big moving symbol that acts out what the box does. No words, letters or digits.
//
//   signal runs BACK to FRONT:   hollow sockets (-Z, tipped up)  ->  symbol on the dark stage  ->  arrow  ->  pointed nose (+Z)
//   lit = LAMP.on (warm glowing yellow), unlit = LAMP.off (dusky lilac). Everything that shows a signal uses only these two.
//
// HOW TO MAKE A NEW BOX (see logic_and.js for the shortest complete one)
//   const BOX = { lid: LIDS.latch, w: 1.3, d: 1.1, inputs: 2, outputs: 1 };        // body size in metres = the old collider's w and d
//   build(o = {}) { const m = new Model(), B = logicBase(m, { ...BOX, ...o });      // o may carry invert, inColors, outColors
//     const hand = m.node('hand', [0, B.top, B.cz]);                               // your symbol stands on the stage, y = B.top
//     m.add(geo, LAMP.off(), { in: hand });                                        // glowing parts: LAMP.off() / LAMP.on() ONLY
//     m.add(geo2, paint(), { in: hand, tone: C.cream });                           // painted parts: one shared material, colour = tone
//     return m.done(); }
//   animate(g, t, o = {}) { const s = signals(t, o, { inputs: 2, fn: (v) => v[0] && v[1] }); applySignals(g, s); ...pose `hand`... }
//   hitbox: (o) => logicHitbox({ ...BOX, symbol: [w, h, d] })
//
// API
//   LIDS           enamel lid colour of all fourteen boxes, chosen as one set
//   LAMP.on/off()  the two lamp materials.  paint() white gloss, tinted per part with `tone`.  wood() honey wood
//   logicBase(m, { lid, w = 1.3, d = 1.1, inputs = 2, outputs = 1, stage = true | [w, d], arrow = true, invert, inColors, outColors })
//                  Builds body, lid, stage, sockets, noses. inColors / outColors: optional arrays of hex, colour of each collar, so
//                  it can match its signal channel. inputs may be 0. invert adds the red "flips the answer" collar on the nose.
//                  Returns { top, cz, stageW, stageD, w, d, ins: [[x, y, z]], outs: [[x, y, z]] }: top = height of the stage, cz = z of its
//                  centre, ins / outs = the mouth of each plug (where a cable would end).
//                  Lamp nodes: in0, in1... (socket bulb and its track over the lid), out0, out1... (nose bulb), arrow (only with 2+ outputs: lit by any of them).
//   setLit(group, name, on)       light or dim every lamp mesh directly in the node called `name`
//   signals(t, opts, { inputs, fn, outputs = 1, order, hold = 1.7 })  -> { in: [0..1], out: [0..1], on: [bool], lit: [bool] }
//                  in / out are eased for movement; on / lit are for lamps. fn(v) takes booleans, returns a boolean (or an array for more outputs).
//                  Inputs are read from opts.a, opts.b, opts.c, opts.d (boolean, or 0..1 if the game eases them). When none is
//                  given it plays a demo through `order` (default: every combination, one change at a time). opts.invert is applied.
//   applySignals(group, s)        lights all sockets, noses and the arrow from the result of signals()
//   logicHitbox({ w, d, inputs, outputs, symbol: [w, h, d] | null, cz })   solid body, plugs and a block for the symbol
//   block(w, d, profile, { e, seg, cap, base })   soft squarish turned shape from [[inset, y, fillet?], ...], bottom to top. cap / base close the top / bottom
//   pop(k)                        ease with a small overshoot for things that snap into place
// Budget: the bare two input box is about 3,750 triangles and 5 draws (0 inputs: 2,350 and 3), so keep a symbol near 1,200 with 2 or 3 moving nodes.
import { THREE, M, C, V3, TAU, clamp, mix, sstep, roundPath, skinGrid, lathe, tube, ball, cyl, extrude, turnUV, tint, mats } from '../worldkit.js';

export const LIDS = {
  and: 0xf02480, or: 0x0f78f0, xor: 0x7c38ea, not: 0xf52f1a,
  latch: 0xf7a800, toggle: 0x00a896, delay: 0x5466f0, pulse: 0xff74ac, timer: 0x12b0ea, counter: 0x84c810,
  random: 0xff6d0a, sequencer: 0x14a84c, relay: 0xc8d2e4, compare: 0x4fdca6,
};
export const LAMP = {
  on: () => M(0xffd21f, { kind: 'gloss', emissive: 0xffc414, glow: 0.62, rim: 0.1 }),
  off: () => M(0xb3abd8, { kind: 'gloss', reflect: 0.05, emissive: 0x8d86c0, glow: 0.16 }),
};
export const paint = () => M(0xffffff, { kind: 'gloss', reflect: 0.035, rim: 0.12 });
export const wood = () => mats.wood(0xffc676);
export const BODY = 0.29, TOP = 0.43, STAGE = 0.45; // heights: top of the wooden body, of the lid, of the stage
export const pop = (k) => { k = clamp(k); return 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * (k - 1) ** 2; };

export function block(w, d, profile, { e = 5, seg = 32, fillet = 0.04, steps = 2, cap = true, base = false } = {}) {
  const P = roundPath(profile, fillet, steps, false);
  return skinGrid(seg, P.length - 1, (u, v) => {
    const [q, y] = P[Math.round(v * (P.length - 1))], a = (u + 0.5 / seg) * TAU, s = Math.sin(a), c = Math.cos(a), r = 1 / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e);
    return V3(s * r * (w / 2 - q), y, c * r * (d / 2 - q));
  }, { capA: base, capB: cap });
}
const row = (n, w) => { const p = n > 1 ? Math.min(0.5, (w - 0.42) / (n - 1)) : 0; return { r: n > 1 ? Math.min(0.17, p * 0.46) : 0.18, x: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p) }; };
export const TRIM = 0xffe9bd; // warm cream for plugs and pegs
const TIP_IN = 0.6, TIP_OUT = 0.24; // how far sockets and noses tip up, radians

export function logicBase(m, { lid = LIDS.and, w = 1.3, d = 1.1, inputs = 2, outputs = 1, stage = true, arrow = true, invert = false, inColors = [], outColors = [] } = {}) {
  const P = paint(), W = wood(), I = row(inputs, w), O = row(outputs, w), cz = -0.06, stageW = stage[0] || w - 0.2, stageD = stage[1] || d - 0.42;
  // body: a dark foot, then a fat honey coloured block
  m.add(block(w, d, [[0.12, 0], [0.05, 0, 0.03], [0.05, 0.08, 0.02]], { cap: false, base: true, steps: 1 }), W, { tone: 0xb87a4a });
  m.add(turnUV(block(w, d, [[0.08, 0.05], [0, 0.055, 0.05], [0.0, 0.2, 0.08], [0.04, BODY + 0.02]], { cap: false })), W);
  // enamel lid with a rolled lip, and the darker stage let into it
  m.add(block(w, d, [[0.06, BODY - 0.03], [-0.035, BODY - 0.03, 0.03], [-0.03, TOP - 0.02, 0.07], [0.1, TOP, 0], [0.2, TOP]]), P, { tone: lid });
  if (stage) m.add(block(stageW, stageD, [[-0.02, TOP - 0.01], [-0.01, STAGE + 0.012, 0.012], [0.03, STAGE + 0.012, 0.012], [0.045, STAGE], [0.08, STAGE]], { e: 4, steps: 1 }), P, { p: [0, 0, cz], tone: new THREE.Color(lid).multiplyScalar(0.5) });
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(ball(0.045, 8, 4, 1, 0.6, 1), P, { p: [x * (w / 2 - 0.11), TOP - 0.005, z * (d / 2 - 0.1)], tone: TRIM });
  // sockets: fat hollow cups at the back, tipped up so their mouths show from above
  const ins = I.x.map((x, i) => {
    const r = I.r, at = [x, 0.27, -d / 2 + 0.03], rot = [-(Math.PI / 2 - TIP_IN), 0, 0], n = m.node('in' + i);
    m.add(lathe([[r * 0.8, -0.02], [r * 0.86, 0.09], [r * 1.04, 0.1], [r * 1.04, 0.2], [r * 0.7, 0.2], [r * 0.68, 0.11, 0]], { seg: 16, fillet: 0.03, steps: 2 }), P, { p: at, r: rot, tone: inColors[i] ?? TRIM });
    m.add(cyl(r * 0.72, r * 0.72, 0.02, { seg: 12, bevel: 0 }), P, { p: [x, at[1] + Math.sin(TIP_IN) * 0.115, at[2] - Math.cos(TIP_IN) * 0.115], r: rot, tone: C.navy, ao: false });
    m.add(ball(r * 0.5, 10, 7, 1, 0.9, 1), LAMP.off(), { in: n, p: [at[0], at[1] + Math.sin(TIP_IN) * 0.14, at[2] - Math.cos(TIP_IN) * 0.14], ao: false });
    m.add(tube([[x, TOP - 0.05, -d / 2 + 0.02], [x, TOP + 0.006, -d / 2 + 0.11], [x * 0.92, STAGE + 0.008, cz - stageD / 2 + 0.05], [x * 0.86, STAGE + 0.002, cz - stageD / 2 + 0.13]], 0.055, 0.032, { seg: 8, rings: 7 }), LAMP.off(), { in: n });
    return [x, at[1] + Math.sin(TIP_IN) * 0.2, at[2] - Math.cos(TIP_IN) * 0.2];
  });
  // noses: solid snouts at the front that taper to a bulb
  const outs = O.x.map((x, i) => {
    const r = O.r, at = [x, 0.215, d / 2 - 0.05], rot = [Math.PI / 2 - TIP_OUT, 0, 0], n = m.node('out' + i), f = (l) => [x, at[1] + Math.sin(TIP_OUT) * l, at[2] + Math.cos(TIP_OUT) * l];
    m.add(lathe([[r * 1.08, 0], [r * 1.08, 0.09], [r * 0.9, 0.12], [r * 0.82, 0.16], [r * 0.6, 0.16]], { seg: 14, fillet: 0.03, steps: 1 }), P, { p: at, r: rot, tone: outColors[i] ?? tint(lid, -0.1) });
    if (invert) m.add(lathe([[r * 0.8, 0.1], [r * 1.22, 0.1], [r * 1.22, 0.17], [r * 0.7, 0.17]], { seg: 16, fillet: 0.02, steps: 1 }), P, { p: at, r: rot, tone: LIDS.not });
    m.add(lathe([[r * 0.7, 0.13], [r * 0.74, 0.17], [r * 0.24, 0.285, 0.05], [0, 0.285]], { seg: 14, steps: 2, cos: 0 }), LAMP.off(), { in: n, p: at, r: rot, ao: false }); // a blunt crayon point
    return f(0.285);
  });
  if (arrow && outputs) m.add(extrude([[-0.19, -0.075, 0.025], [0.19, -0.075, 0.025], [0, 0.095, 0.02]], 0.07, { bevel: 0.02, bseg: 1, steps: 2 }), LAMP.off(), { in: outputs > 1 ? m.node('arrow') : m.root.getObjectByName('out0'), p: [0, TOP + 0.01, d / 2 - 0.175], r: [Math.PI / 2, 0, 0] });
  return { top: STAGE, cz, stageW, stageD, w, d, ins, outs };
}

export function setLit(g, name, on) {
  const n = g.getObjectByName(name); if (!n) return; const A = LAMP.on(), B = LAMP.off();
  for (const c of n.children) if (c.isMesh && (c.material === A || c.material === B)) c.material = on ? A : B;
}
const KEYS = ['a', 'b', 'c', 'd'];
const gray = (n) => Array.from({ length: 1 << n }, (_, i) => { const q = i ^ (i >> 1); return Array.from({ length: n }, (_, k) => !!(q >> k & 1)); });
export function signals(t, o = {}, { inputs = 2, fn = (v) => v[0], outputs = 1, order = null, hold = 1.7 } = {}) {
  const F = (v) => { let r = fn(v); r = Array.isArray(r) ? r : Array(outputs).fill(r); return r.map((x) => !!x !== !!o.invert); }, K = KEYS.slice(0, inputs);
  if (K.some((k) => o[k] != null)) { const v = K.map((k) => +(o[k] ?? 0)), on = v.map((x) => x > 0.5), lit = F(on); return { in: v, out: lit.map(Number), on, lit }; }
  const S = order || gray(inputs), q = t / hold, n = S.length, i = ((Math.floor(q) % n) + n) % n, f = (q - Math.floor(q)) * hold, A = S[(i + n - 1) % n], B = S[i], a = F(A), b = F(B), k = sstep(0.05, 0.5, f), j = sstep(0.4, 0.6, f);
  return { in: B.map((x, p) => mix(+A[p], +x, k)), out: b.map((x, p) => mix(+a[p], +x, j)), on: B.map((x, p) => !!(f > 0.05 ? x : A[p])), lit: b.map((x, p) => (f > 0.45 ? x : a[p])) };
}
export function applySignals(g, s) { s.on.forEach((x, i) => setLit(g, 'in' + i, x)); s.lit.forEach((x, i) => setLit(g, 'out' + i, x)); setLit(g, 'arrow', s.lit.some(Boolean)); }

export function logicHitbox({ w = 1.3, d = 1.1, inputs = 2, outputs = 1, symbol = null, cz = -0.06 } = {}) {
  const I = row(inputs, w), O = row(outputs, w), span = (q) => q.x[q.x.length - 1] - q.x[0] + q.r * 2;
  const L = [{ type: 'box', size: [w + 0.05, TOP, d + 0.05], note: 'solid box, stand on it' }];
  if (inputs) L.push({ type: 'box', size: [span(I), 0.32, 0.18], pos: [0, 0.18, -d / 2 - 0.08], note: 'sockets' });
  if (outputs) L.push({ type: 'box', size: [span(O), 0.32, 0.2], pos: [0, 0.08, d / 2 + 0.1], note: 'nose' });
  if (symbol) L.push({ type: 'box', size: symbol, pos: [0, TOP, cz], note: 'symbol, solid as one block' });
  return L;
}

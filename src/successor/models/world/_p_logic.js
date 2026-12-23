import { THREE, clamp, mix, sstep, extrude, rectPts, ball, warp } from '../worldkit.js';
import { shine } from './_plain.js';
// Shared by every logic part of the second round: one chunky painted key cap that slopes towards the maker, with
//   round lamps at the back = signals coming in,   an arrow lamp at the front = the signal going out,   one big symbol on the sloping face.
//
//   build(o = {}) { const m = new Model(), B = logicBody(m, { color: LOGIC.and, inputs: 2 });
//     B.put(extrude(outline, 0.14, ...), { p: [0, B.cy, 0.05], tone: 0xffffff });   // still painted symbol, no extra draw call
//     return m.done({ ao: 0.35 }); }
//   B.face  node lying on the sloping top: x = right, y = up the slope (away from the maker), z = out of the face. z = 0 is the surface.
//           Give moving symbols their own node: m.node('hand', [0, B.cy, 0], B.face).
//   B.cy    y of the middle of the free room for a symbol; B.fw, B.fh = its width and height in metres.
//   toy()   ONE white paint for every painted part, coloured with `tone`, so all still parts are one draw call.
//   LAMP.on() / LAMP.off()  the only two lamp looks. Lamp nodes: in0, in1..., out0, out1... Use setLit(group, name, on).
//   signals(t, opts, { inputs, fn }) reads opts.a, b, c, d (booleans or 0..1) and opts.invert, or plays a demo. applySignals lights the lamps.
//   logicBody options: color, w, d, h (back height), inputs 0..4, outputs 0..3, invert (red bead on the arrow), inColors [hex or null] (paint of a collar per input), spread (most metres between two inputs).
//   Without inputs the symbol may use the whole face. hitbox: (o) => logicHitbox({ same options, symbol: [w, h, d] })
export const LOGIC = { and: 0xf0464f, or: 0x3f9bf0, xor: 0x9a63e0, not: 0xff8a2a, latch: 0xff74ac, toggle: 0x18b8ae, delay: 0x4a6fd8, pulse: 0xf0464f, timer: 0x3f9bf0, counter: 0x5fd24a, random: 0xff8a2a, sequencer: 0x18b8ae, relay: 0xf0464f, compare: 0x9a63e0 };
export const LAMP = { on: () => shine(0xffd21f, { emissive: 0xffc414, glow: 0.6 }), off: () => shine(0xd9def2, { glow: 0.12 }) };
export const toy = () => shine(0xffffff, { glow: 0 });
export const FRONT = 0.3, BACK = 0.52, Z0 = -0.12; // heights of the sloping top; the cap sits a little back so the arrow keeps inside the old footprint
const row = (n, w, s = 0.62) => { const p = n > 1 ? Math.min(s, (w - 0.4) / (n - 1)) : 0; return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p); };

export function logicBody(m, { color = LOGIC.and, w = 1.3, d = 1, h = BACK, inputs = 2, outputs = 1, invert = false, inColors = [], spread = 0.62 } = {}) {
  const P = toy(), slope = Math.atan2(h - FRONT, d), H = (h + FRONT) / 2;
  // rounded square pushed up, flared at the foot, then its top sheared to the slope
  const g = extrude(rectPts(w, d).map(([x, y]) => [x, y, 0.2]), H, { bevel: 0.09, steps: 3, bseg: 2 }); g.rotateX(-Math.PI / 2);
  warp(g, (v) => { const k = clamp(v.y / H + 0.5), f = 0.9 + 0.1 * (1 - k) + 0.09 * (1 - sstep(0, 0.2, k)); v.x *= f; v.z *= f; v.y = k * (H - v.z * Math.tan(slope)); }, 0.45);
  const face = m.node('face', [0, H, Z0], m.root, [slope - Math.PI / 2, 0, 0]);
  // still painted parts: placed on the face, but kept in the root so they share the cap's draw call
  const put = (geo, o = {}) => { face.updateMatrix(); const e = new THREE.Object3D(); e.rotation.set(...(o.r || [0, 0, 0]), 'YXZ'); e.position.set(...(o.p || [0, 0, 0])); e.updateMatrix(); m.add(geo.clone().applyMatrix4(e.matrix).applyMatrix4(face.matrix), P, { ...o, p: undefined, r: undefined, in: m.root }); };
  m.add(g, P, { p: [0, 0, Z0], tone: color, shade: (x, y) => 0.8 + 0.2 * sstep(0, 0.3, y) });
  row(inputs, w, spread).forEach((x, i) => { // lamps half sunk in the back of the face
    if (inColors[i] != null) put(ball(0.19, 10, 6, 1, 1, 0.42), { p: [x, d * 0.3, 0], tone: inColors[i], ao: false });
    m.add(ball(0.135, 10, 6, 1, 1, 0.8), LAMP.off(), { in: m.node('in' + i, [x, d * 0.3, 0.02], face), ao: false });
  });
  row(outputs, w).forEach((x, i) => { // a fat arrow head out of the front
    const n = m.node('out' + i, [x, 0.19, Z0 + d / 2 - 0.02], m.root, [0.3, 0, 0]), k = outputs > 1 ? 0.62 : 1;
    m.add(extrude([[-0.38 * k, 0.1, 0.1], [0, -0.34, 0.07], [0.38 * k, 0.1, 0.1]], 0.2, { bevel: 0.05, steps: 2, bseg: 1 }), LAMP.off(), { in: n, r: [-Math.PI / 2, 0, 0], ao: false });
    if (invert) m.add(ball(0.13, 10, 6), P, { p: [x, 0.25, Z0 + d / 2 + 0.09], tone: 0xff3b46, ao: false }); // the maker's little bubble that means "the opposite"
  });
  return { face, put, slope, cy: inputs ? -0.12 : 0, fw: w * 0.8, fh: inputs ? 0.56 : 0.76 };
}

export function setLit(g, name, on) { const n = g.getObjectByName(name), A = LAMP.on(), B = LAMP.off(); if (n) for (const c of n.children) if (c.isMesh && (c.material === A || c.material === B)) c.material = on ? A : B; }
const gray = (n) => Array.from({ length: 1 << n }, (_, i) => Array.from({ length: n }, (_, k) => !!((i ^ (i >> 1)) >> k & 1)));
// { in: [0..1] eased for movement, on: [bool] for lamps, lit: [bool] outputs, since: seconds since the last change of the demo }
export function signals(t, o = {}, { inputs = 2, fn = (v) => v[0], outputs = 1, hold = 1.6 } = {}) {
  const K = ['a', 'b', 'c', 'd'].slice(0, inputs), F = (v) => { const r = fn(v); return (Array.isArray(r) ? r : Array(outputs).fill(r)).map((x) => !!x !== !!o.invert); };
  if (K.some((k) => o[k] != null)) { const v = K.map((k) => +(o[k] ?? 0)), on = v.map((x) => x > 0.5); return { in: v, on, lit: F(on), since: 9 }; }
  const S = gray(inputs), n = S.length, i = ((Math.floor(t / hold) % n) + n) % n, f = t - Math.floor(t / hold) * hold, A = S[(i + n - 1) % n], B = S[i], k = sstep(0, 0.28, f);
  return { in: B.map((x, p) => mix(+A[p], +x, k)), on: B, lit: F(f > 0.22 ? B : A), since: f };
}
export function applySignals(g, s) { s.on.forEach((x, i) => setLit(g, 'in' + i, x)); s.lit.forEach((x, i) => setLit(g, 'out' + i, x)); }

export function logicHitbox({ w = 1.3, d = 1, h = BACK, outputs = 1, symbol = null, cy = 0 } = {}) {
  const s = Math.atan2(h - FRONT, d), H = (h + FRONT) / 2, t = 0.2, L = [{ type: 'box', size: [w, FRONT - 0.02, d], pos: [0, 0, Z0], note: 'solid body' }];
  L.push({ type: 'box', size: [w * 0.92, t, d * 0.94], pos: [0, H - t, Z0], rot: [s, 0, 0], note: 'sloping face, stand on it' });
  if (outputs) L.push({ type: 'box', size: [outputs > 1 ? w * 0.9 : 0.6, 0.26, 0.24], pos: [0, 0.03, Z0 + d / 2 + 0.13], note: 'arrow' });
  if (symbol) L.push({ type: 'box', size: symbol, pos: [0, H + cy * Math.sin(s), Z0 - cy * Math.cos(s)], rot: [s, 0, 0], note: 'symbol' });
  return L;
}

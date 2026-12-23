import { Model, THREE, M, lathe, smooth, metreUV, clamp, mix, sstep, TAU } from '../worldkit.js';
// A plain purple slab on one band of light, with a hexagonal pad and four corner lamps in the colour of its channel, and a cogwheel below.
// OFF: pad sunk in its rim, lamps low, all of them dark. ON: pad and lamps rise and light up together with the band.
const CHANNEL = 0xff4d4d, BODY = 0xa65ff2, UNDER = 0x4a3a86, STEEL = 0xd6d2f2, GEAR = 0x7f7aa6;
const RISE = 0.17, PAD_RISE = 0.12, CUT = 0.2, IN = 0.31, PAD = 0.78;
const dims = (o = {}) => { const s = Array.isArray(o.size) ? o.size : [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };

// ------------------------------------------------------------------ channel colours
// A channel close to the purple body moves away from it: violet-magenta when lit, dark plum when not, so its lights never vanish into the deck.
const SRGB = THREE.SRGBColorSpace, hsl = (c) => new THREE.Color(c).getHSL({}, SRGB);
const nearBody = (h) => 1 - sstep(0.03, 0.09, Math.abs(h - hsl(BODY).h));
function litColor(color) { const c = new THREE.Color(color), a = hsl(color), n = nearBody(a.h); if (a.s > 0.05) c.setHSL(a.h, Math.max(a.s, 0.9), mix(a.l, 0.58, 0.7), SRGB); return c.lerp(new THREE.Color(0xee3cff), n).getHex(); }
function darkColor(color) { const c = new THREE.Color(color).lerp(new THREE.Color(0x4a0f60), 0.3).lerp(new THREE.Color(0x6e2478), nearBody(hsl(color).h)), a = hsl(c); return c.setHSL(a.h, Math.max(a.s, 0.6 * Math.min(1, hsl(color).s * 4)), a.l * 0.56, SRGB).getHex(); }
const lightMat = (color, on) => (on ? M(litColor(color), { rim: 0.1, glow: 0.5 }) : M(darkColor(color), { kind: 'gloss', reflect: 0.03, rim: 0.1 }));

// ------------------------------------------------------------------ shapes. Outlines are [x, up] counter-clockwise from above (up = -z)
const corner = (w, d) => mix(0.45, 1, clamp((Math.min(w, d) - 1.2) / 1.1)); // cut corners and lamps shrink only below 2.3 m
const slab = (w, d, i) => { const X = w / 2 - i, Z = d / 2 - i, a = CUT * corner(w, d) - i * (2 - Math.SQRT2); return [[X - a, -Z], [X, -Z + a], [X, Z - a], [X - a, Z], [-X + a, Z], [-X, Z - a], [-X, -Z + a], [-X + a, -Z]]; };
const hex = (r) => Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * TAU) * r, Math.sin(i / 6 * TAU) * r]);
// Rows [[outline, y, brightness = 1], ...] joined by flat faces, crisp at every edge. bottom / top close it; hole: an outline left open in the top.
function prism(rows, { bottom = false, top = false, hole = null } = {}) {
  const p = [], c = [], put = (q, y, k) => { p.push(q[0], y, -q[1]); c.push(k, k, k); }, n = rows[0][0].length;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, [A, ya, ka = 1] = rows[j], [B, yb, kb = 1] = rows[j + 1]; put(A[i], ya, ka); put(A[k], ya, ka); put(B[k], yb, kb); put(A[i], ya, ka); put(B[k], yb, kb); put(B[i], yb, kb); }
  const cap = ([P, y, k = 1], up, H) => { const v = (L) => L.map((q) => new THREE.Vector2(...q)), all = H ? [...P, ...H] : P; for (const f of THREE.ShapeUtils.triangulateShape(v(P), H ? [v(H)] : [])) for (const i of up ? f : [f[0], f[2], f[1]]) put(all[i], y, k); };
  if (bottom) cap(rows[0], false); if (top) cap(rows[rows.length - 1], true, hole);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return smooth(metreUV(g), 0.9);
}
const cog = (R, teeth = 8) => Array.from({ length: teeth * 4 }, (_, i) => { const a = (Math.floor(i / 4) + [0, 0.13, 0.43, 0.56][i % 4]) / teeth * TAU, r = i % 4 === 1 || i % 4 === 2 ? R : R * 0.76; return [Math.cos(a) * r, Math.sin(a) * r]; });

// ------------------------------------------------------------------ state
// k: how far the platform has woken (0 off .. 1 on, may overshoot a little). lit: lights on.
export function setSignal(g, on, { k = on ? 1 : 0, lit = on } = {}) {
  const mat = lightMat(g.userData.channelColor, lit);
  for (const n of ['lights', 'pad', 'glow']) for (const m of g.getObjectByName(n).children) m.material = mat;
  g.getObjectByName('lights').position.y = g.userData.rise * k; g.getObjectByName('pad').position.y = PAD_RISE * k;
}
export const turnGears = (g, angle) => { g.getObjectByName('gears0').rotation.z = angle; };

function build(opts = {}) {
  const [w, d] = dims(opts), color = new THREE.Color(opts.color ?? CHANNEL).getHex(), q = Math.min(1, (Math.min(w, d) - 0.5) / 2.1), cs = corner(w, d), rise = RISE * (0.5 + 0.5 * cs), R = PAD * q, H = R - 0.1 * Math.max(0.65, q), m = new Model();
  const body = M(BODY, { kind: 'gloss', reflect: 0.04, glow: 0.1 }), metal = M(0xffffff, { kind: 'metal', reflect: 0.3, glow: 0.1 }), off = lightMat(color, false);
  const glow = m.node('glow'), lights = m.node('lights'), pad = m.node('pad'), gears = m.node('gears0', [0, -0.17, 0]);
  // the slab, the band of light it sits on, a dark floor
  m.add(prism([[slab(w, d, 0.05), 0.2, 0.92], [slab(w, d, 0.05), 0.46], [slab(w, d, 0.09), 0.5, 1.12]]), body);
  m.add(prism([[slab(w, d, 0.09), 0.5]], { top: true, hole: hex(R - 0.03) }), body);
  m.add(prism([[slab(w, d, 0), 0], [slab(w, d, 0), 0.19], [slab(w, d, 0.06), 0.21]]), off, { in: glow });
  m.add(prism([[slab(w, d, 0.12), -0.04], [slab(w, d, 0), 0]], { bottom: true }), metal, { tone: UNDER });
  // the pad in its rim
  m.add(prism([[hex(R), 0.49], [hex(R), 0.525], [hex(R - 0.02), 0.545], [hex(H), 0.545], [hex(H), 0.3, 0.5]]), metal, { tone: STEEL });
  m.add(prism([[hex(H + 0.03), 0.2, 0.6], [hex(H - 0.012), 0.27, 0.7], [hex(H - 0.012), 0.4, 0.85], [hex(H - 0.04), 0.43]], { top: true }), off, { in: pad });
  // corner lamps, straight in the deck
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(lathe([[0.17, 0.3], [0.17, 0.5], [0.15, 0.56], [0.09, 0.6], [0, 0.615]], { seg: 12, fillet: 0, cos: 0.6 }), off, { in: lights, p: [x * (w / 2 - IN * cs), 0, z * (d / 2 - IN * cs)], s: [cs, 1, cs], shade: (a, y) => mix(0.72, 1.06, sstep(0.36, 0.6, y)) });
  // the cogwheel, half inside the floor
  const G = 0.52 * Math.max(0.7, q), L = Math.min(2, d * 0.55), hub = Array.from({ length: 10 }, (_, i) => [Math.cos(i / 10 * TAU) * G * 0.3, Math.sin(i / 10 * TAU) * G * 0.3]);
  m.add(prism([[cog(G), -L / 2], [cog(G), L / 2]], { bottom: true, top: true }), metal, { in: gears, r: [Math.PI / 2, 0, 0], tone: GEAR });
  m.add(prism([[hub, -L / 2 - 0.06], [hub, L / 2 + 0.06]], { bottom: true, top: true }), metal, { in: gears, r: [Math.PI / 2, 0, 0], tone: UNDER });
  const g = m.done({ ground: false, ao: 0 }); g.userData.channelColor = color; g.userData.rise = rise; setSignal(g, !!opts.on); return g;
}
export default {
  id: 'signal_platform', label: 'Signal Platform', family: 'Contraptions', size: [3, 0.5, 3], build,
  animate(g, t, opts = {}) {
    if (!opts.cycle) { setSignal(g, !!opts.on); turnGears(g, opts.on ? -t * TAU / 4 : 0); return; }
    // the signal comes at 1 s and goes at 4 s: a small dip, pad and lamps jump up past their mark and settle; they sink more slowly
    const u = ((t % 5) + 5) % 5, a = u - 1.12, k = u < 1.12 ? -0.12 * sstep(1, 1.1, u) : u < 4 ? 1 - Math.exp(-9 * a) * Math.cos(15 * a) * 1.12 : 1 - sstep(4, 4.45, u);
    setSignal(g, u > 1 && u < 4, { k }); turnGears(g, -TAU / 8 * (u < 1.2 ? 0 : u < 4 ? (u - 1.2) * 2 : 5.6 + 0.4 * sstep(4, 4.6, u)));
  },
  variants: [{ label: 'Signal off', opts: {} }, { label: 'Signal on', opts: { on: true } }, { label: 'The signal comes and goes', opts: { cycle: true } }, { label: 'Blue channel, on', opts: { on: true, color: 0x4d8dff } }, { label: 'Blue channel, off', opts: { color: 0x4d8dff } }, { label: 'Yellow channel, off', opts: { color: 0xffd23f } }, { label: 'Yellow channel, on', opts: { on: true, color: 0xffd23f } }, { label: 'Purple channel, off', opts: { color: 0x9b6bff } }, { label: 'Purple channel, on', opts: { on: true, color: 0x9b6bff } }, { label: 'Green channel, off', opts: { color: 0x3fcf5a } }, { label: 'Green channel, on', opts: { on: true, color: 0x3fcf5a } }, { label: 'Small 1.5 x 1.5 m, on', opts: { size: [1.5, 0.5, 1.5], on: true } }, { label: 'Long 7 x 2 m, off', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 4 m, on', opts: { size: [6, 0.5, 4], on: true } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it. The lamps and the gears are harmless and walk-through' }]; },
  palette: [{ key: 'body', label: 'Body', design: '#a65ff2', shades: [] }, { key: 'metal', label: 'Metal', design: '#d6d2f2', shades: ['#7f7aa6'] }, { key: 'under', label: 'Underside', design: '#4a3a86', shades: [] }],
  paletteKeeps: ['#ff4d4d'], // the channel's colour comes from its channel
  blurb: 'Waits dark and still until its signal comes. Then the pad and lamps rise and light up, and the cogwheel turns.',
  notes: 'A hovering purple slab on one band in its channel colour. While it waits, the hexagonal pad is sunk in its rim, the four corner lamps sit low and all of them are dark. When its signal comes they light up and rise together, and the cogwheel below turns. Everything Build 42 had is kept: purple deck, coloured band, hexagon, four lamps and gear.',
};

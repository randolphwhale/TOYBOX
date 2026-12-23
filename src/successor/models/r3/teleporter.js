import { M, Model, TAU, THREE, V3, lathe, mix, sstep } from '../worldkit.js';
import { crisp } from './_gates_craft.js';
import { DECK, FLOOR, R, at, floorTex, hazeTex, lampTex, ringTex, sheet } from './_gates_teleporter.js';
// Third round: a six-sided machine. Dark enamelled casing, a steel deck of six mitred plates round a lit glass floor, and three steel arms,
// each standing in a shoe that grips one side of the hexagon, each holding a glass lamp. The front side is open.
const TOP = 0.33, GLASS = 0.322, HOLE = 0.755, BODY = 0x35459c, STEEL = 0xb4c2e2, T30 = Math.PI / 6;
const POSTS = [TAU / 6, TAU / 2, -TAU / 6], LOW = 0.9, HIGH = 1.5, MEET = 1.02;
// the game's eight channels
export const CHANNELS = {
  A: [0xf0464f, 'heart'], B: [0x3f86ff, 'star'], C: [0x3fc85c, 'clover'], D: [0xffc824, 'sun'], E: [0x9a63e0, 'moon'], F: [0xff9024, 'diamond'], G: [0x22c4b4, 'drop'], H: [0xff74b4, 'flower'],
};
// loose quads -> crisp geometry
class Skin {
  p = []; t = [];
  quad(a, b, c, d, ua, ub, uc, ud) { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); this.t.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); }
  done(cos = 0.6) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.computeVertexNormals(); return crisp(g, cos); }
}
// One side of the hexagon and half of each narrow cut corner beside it. V = radius at the corner.
const CUT = 0.045, side = (V, y, f) => { const ap = V * Math.cos(T30), h = V / 2 - CUT, mid = V - CUT * Math.cos(T30), e = [Math.sin(T30) * mid, Math.cos(T30) * mid]; const [x, z] = f <= -1 ? [-e[0], e[1]] : f >= 1 ? e : [h * f / 0.9, ap]; return [x, y, z]; };
function casing() { // six equal sides, drawn from the ground up
  const k = new Skin(), F = [-1, -0.9, 0.9, 1], rows = [[0.86, 0.05, 1.06, 0.05, R.dark], [1.06, 0.05, 1.09, 0.085, R.dark], [1.09, 0.085, 1.035, 0.215, R.skirt], [1.035, 0.215, 0.985, 0.234, R.dark], [0.985, 0.234, 1.05, 0.25, R.dark], [1.05, 0.25, 1.05, 0.302, R.edge], [1.05, 0.302, 1.015, TOP, null]];
  for (const [V0, y0, V1, y1, r] of rows) for (let i = 0; i < 3; i++) { const u = (f) => (f + 1) / 2, a = F[i], b = F[i + 1], q = r || R.edge, lo = r ? 0.02 : 0.86, hi = 0.98; k.quad(side(V0, y0, a), side(V0, y0, b), side(V1, y1, b), side(V1, y1, a), at(q, u(a), lo), at(q, u(b), lo), at(q, u(b), hi), at(q, u(a), hi)); }
  const A = [-1, -0.9, 0, 0.9, 1], B = [-1, -0.5, 0, 0.5, 1], duv = ([x, , z]) => at(R.deck, (x / DECK.x + 1) / 2, (z - DECK.z0) / (DECK.z1 - DECK.z0));
  for (let i = 0; i < 4; i++) { const arc = (f, y, r = HOLE) => [Math.sin(f * T30) * r, y, Math.cos(f * T30) * r], a = B[i], b = B[i + 1], o0 = side(1.015, TOP, A[i]), o1 = side(1.015, TOP, A[i + 1]), n0 = arc(a, TOP), n1 = arc(b, TOP), d = at(R.dark, 0.5, 0.5);
    k.quad(o0, o1, n1, n0, duv(o0), duv(o1), duv(n1), duv(n0)); k.quad(n0, n1, arc(b, 0.285), arc(a, 0.285), d, d, d, d); k.quad(arc(a, 0.285), arc(b, 0.285), arc(b, 0.285, 0.69), arc(a, 0.285, 0.69), d, d, d, d); }
  const c = side(0.86, 0.05, -1), e = side(0.86, 0.05, 1), d = at(R.dark, 0.5, 0.5); k.quad([0, 0.05, 0], e, c, [0, 0.05, 0], d, d, d, d);
  return k.done();
}
// Bar with cut edges along +Y, radius along +Z: stations [y, z middle, half depth, half width, edge]; uv(face 0..7, v) -> [a0, a1]
function bar(st, uv, capTop = null) {
  const k = new Skin(), P = ([y, z, d, w, e, ty = 0]) => [[-w + e, d], [w - e, d], [w, d - e], [w, -d + e], [w - e, -d], [-w + e, -d], [-w, -d + e], [-w, d - e]].map(([x, q]) => [x, y + q * ty, z + q]);
  const rings = st.map(P), y0 = st[0][0], len = st.at(-1)[0] - y0;
  for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < 8; i++) { const n = (i + 1) % 8, v0 = (st[j][0] - y0) / len, v1 = (st[j + 1][0] - y0) / len; k.quad(rings[j][i], rings[j][n], rings[j + 1][n], rings[j + 1][i], uv(i, 0, v0), uv(i, 1, v0), uv(i, 1, v1), uv(i, 0, v1)); }
  if (capTop) { const q = rings.at(-1); for (const [a, b, c, d] of [[0, 1, 2, 7], [7, 2, 3, 6], [6, 3, 4, 5]]) k.quad(q[a], q[b], q[c], q[d], capTop, capTop, capTop, capTop); }
  return k.done(0.55);
}
const shoe = () => bar([[0, 0.945, 0.12, 0.15, 0.035], [0.4, 0.945, 0.112, 0.13, 0.035], [0.43, 0.945, 0.088, 0.105, 0.03]], (i, s, v) => (i === 0 ? at(R.shoe, s, v) : i === 4 ? at(R.shoeS, s, v) : at(R.shoeS, i % 2 ? 0.5 : s, v)), at(R.shoe, 0.1, 0.96));
// a tusk: thick where it leaves the shoe, bowing outward, then curling in under the lamp
const ARM = Array.from({ length: 7 }, (_, i) => { const v = i / 6, d = mix(0.1, 0.05, v ** 0.8); return [0.4 + 1.1 * v, 0.945 + 0.17 * v * (1 - v) * (1 + 0.4 * v) * 1.35 - 0.045 * v ** 3, d, mix(0.09, 0.047, v ** 0.8), 0.02 * (1 - 0.35 * v)]; });
const arm = () => bar(ARM, (i, s, v) => (i % 4 === 0 ? at(R.face, v, s) : i % 2 === 0 ? at(R.side, v, i === 2 ? 1 - s : s) : at(R.face, v, i === 1 || i === 7 ? 0.99 : 0.96)));
// a band strip that carries light: uv u once round, v across
function hoop(r, seg, w, cross) { const p = [], t = [], add = (a, b) => { for (let i = 0; i < seg; i++) { const q = (j, [R0, y]) => [Math.sin(j / seg * TAU) * R0, y, Math.cos(j / seg * TAU) * R0], u0 = i / seg, u1 = (i + 1) / seg; p.push(...q(i, a), ...q(i + 1, a), ...q(i + 1, b), ...q(i, a), ...q(i + 1, b), ...q(i, b)); t.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1); } };
  if (cross) { add([r, -w], [r, w]); add([r - w, 0], [r + w, 0]); } else add([r, 0], [r * w, 1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.computeVertexNormals(); return g; }
// materials whose brightness moves belong to one pad only
const own = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; };

function build(opts = {}) {
  const ch = CHANNELS[opts.channel] || CHANNELS.A, col = new THREE.Color(opts.color ?? ch[0]).getHex(), m = new Model();
  const metal = M(0xffffff, { kind: 'gloss', tex: sheet(opts.body ?? BODY, opts.steel ?? STEEL, col), glow: 0.1, reflect: 0.03 });
  const glass = own(M(0xffffff, { kind: 'gloss', tex: floorTex(col, opts.sign || ch[1]), glow: 0.3, reflect: 0.05 })), bulb = M(0xffffff, { kind: 'gloss', tex: lampTex(col), glow: 0.3, reflect: 0.12 });
  const six = casing(); for (let i = 0; i < 6; i++) m.add(six, metal, { r: [0, i * TAU / 6, 0] });
  // the glass: a flat puck with a bevelled edge, standing in a dark channel
  const puck = lathe([[0.715, 0.28], [0.715, 0.305], [0.695, GLASS], [0, GLASS]], { seg: 24, fillet: 0, cos: 0.8 }), uv = puck.attributes.uv, P = puck.attributes.position; for (let i = 0; i < P.count; i++) uv.setXY(i, 0.5 + P.getX(i) / FLOOR / 2, 0.5 - P.getZ(i) / FLOOR / 2);
  m.add(puck, glass, { in: m.node('floorGlow'), ao: false });
  const cup = lathe([[0.05, -0.03], [0.115, 0.066], [0.126, 0.075], [0.126, 0.118], [0.1, 0.132]], { seg: 9, fillet: 0, cos: 0.5 }), c = cup.attributes.uv, Q = cup.attributes.position; for (let i = 0; i < c.count; i++) c.setXY(i, ...at(R.cup, 0.5, (Q.getY(i) + 0.03) / 0.165));
  const lamp = lathe([[0.1, 0.12], [0.13, 0.215], [0.112, 0.305], [0.06, 0.366], [0, 0.382]], { seg: 12, fillet: 0, cos: -1 }), l = lamp.attributes.uv, L = lamp.attributes.position; for (let i = 0; i < l.count; i++) l.setXY(i, (i % 13) / 12, (L.getY(i) - 0.12) / 0.262);
  POSTS.forEach((a, i) => { const r = [0, a, 0], p = [Math.sin(a) * 0.9, 1.49, Math.cos(a) * 0.9], tilt = [-0.2, a, 0];
    m.add(shoe(), metal, { r }); m.add(arm(), metal, { r, tone: 0xe2e8ff }); m.add(cup, metal, { p, r: tilt }); m.add(lamp, own(bulb), { in: m.node('lamp' + i, p, m.root, [0, 0, 0]), r: tilt, ao: false }); });
  for (const i of [0, 1]) m.add(hoop([0.74, 0.66][i], 26, 0.115, true), own(M(0xffffff, { kind: 'glow', tex: ringTex(col), opacity: 1, side: THREE.DoubleSide })), { in: m.node('ring' + i, [0, LOW, 0]), ao: false, shadow: false });
  m.add(hoop(0.7, 18, 1.06, false), own(M(0xffffff, { kind: 'glow', tex: hazeTex(col), opacity: 1, side: THREE.DoubleSide })), { in: m.node('haze', [0, GLASS, 0]), ao: false, shadow: false });
  const g = m.done({ ao: 0.4 }); for (const n of ['ring0', 'ring1', 'haze']) g.getObjectByName(n).userData.passable = 'warp light'; mesh(g, 'haze').renderOrder = 1; for (const i of [0, 1]) mesh(g, 'ring' + i).renderOrder = 2; pose(g, 0); return g;
}
const mesh = (g, n) => g.getObjectByName(n)?.children[0];
// k = 0 resting .. 1 whisking somebody away. Nothing is remembered between calls, so k may rise and fall at any speed.
export function pose(g, t, k = 0) {
  const e = sstep(0, 1, k);
  for (const i of [0, 1]) { const r = g.getObjectByName('ring' + i); if (!r) return; const s = i ? -1 : 1;
    r.position.y = mix((i ? HIGH : LOW) + Math.sin(t * 2.1 + i * 2.2) * 0.07, MEET + s * -0.1, e); r.rotation.set(Math.sin(t * 1.3 + i * 2) * 0.05 * (1 - e) + s * 0.1 * e, s * (t * 1.6 + k * k * 9), 0); r.scale.setScalar(mix(1, i ? 1.02 : 0.9, e)); r.scale.y = 1 + 1.3 * e; }
  for (let i = 0; i < 3; i++) { const l = mesh(g, 'lamp' + i); if (l) l.material.emissiveIntensity = mix(0.28 + 0.2 * Math.max(0, Math.sin(t * 2.4 - i * TAU / 3)), 0.75, e); }
  const f = mesh(g, 'floorGlow'), h = g.getObjectByName('haze'); if (f) f.material.emissiveIntensity = mix(0.2 + 0.06 * Math.sin(t * 2.4), 0.5, e); if (h) { h.rotation.y = t * 0.5 + k * k * 4; h.scale.y = mix(0.36 + 0.05 * Math.sin(t * 2.4), 1.75, e); h.children[0].material.opacity = mix(0.3, 1, e); }
}
export default {
  id: 'teleporter', label: 'Teleporter Pad', family: 'Contraptions', size: [2.2, 1.9, 2.2], build, pose,
  animate(g, t, o = {}) { pose(g, t, o.charge ?? 0); },
  variants: [{ label: 'Red heart pair', opts: { channel: 'A' } }, { label: 'Blue star pair', opts: { channel: 'B' } }, { label: 'Green clover pair', opts: { channel: 'C' } }, { label: 'Yellow sun pair', opts: { channel: 'D' } }, { label: 'Purple moon pair', opts: { channel: 'E' } }],
  palette: [{ key: 'color', label: 'Light', design: '#f0464f', shades: [] }, { key: 'body', label: 'Casing', design: '#35459c', shades: [] }, { key: 'steel', label: 'Metal', design: '#b4c2e2', shades: [] }],
  hitbox: [{ type: 'cylinder', size: [1.0, TOP], pos: [0, 0, 0], note: 'pad, stand on it' }, ...POSTS.map((a) => ({ type: 'cylinder', size: [0.105, 1.55], pos: [0.955 * Math.sin(a), 0.3, 0.955 * Math.cos(a)], note: 'arm and lamp' }))],
  notes: 'A six-sided machine with a steel deck, a lit glass floor and three arms that hold glass lamps. Two pads that belong together share a colour and a picture set into the floor, such as a heart or a star. Pip can step on between any two arms; when it whisks him away the two rings of light spin up and gather round him, the lamps brighten and light climbs from the floor.',
};

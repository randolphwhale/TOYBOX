import { Model, THREE, V3, TAU, M, rbox, paint, rng, sstep, clamp, mix, smooth } from '../worldkit.js';
import { shadeOf } from './_hazards_shades.js';
// A plain timber ledge under a thick slab of snow, and five faceted icicles below it, one of them big.
// Every facet is one flat tone of ice: the cut does the work, nothing is painted on it.
const HANG = 1.55, ICE = '#3db4f0', WOOD = '#b27440';
const PALETTE = [{ key: 'ice', label: 'Ice', design: ICE }, { key: 'wood', label: 'Timber', design: WOOD }]; // painted into textures: build() reads the picked colours itself

// ---------- ice. Four tones, pale to deep, as four swatches in one small texture
const TONES = ['#bdecff', '#82d6fb', ICE, '#1c86d6'], [PALE, LIGHT, MID, DEEP] = [0, 1, 2, 3];
const iceMat = (pick) => M(0xffffff, { kind: 'gloss', tex: paint('fiIce' + (pick || ''), 64, 16, 0, (g) => TONES.forEach((c, i) => { g.fillStyle = shadeOf(c, ICE, pick); g.fillRect(i * 16, 0, 16, 16); }), { repeat: false }), glow: 0.55, rim: 0.3 });
// x, z, length, radius, sides, seed. No two touch, so none cuts through another. One hero, a second, three small ones
const SET = [[0.04, 0.02, 1.34, 0.31, 6, 3], [-0.4, 0.32, 0.94, 0.215, 5, 8], [0.44, 0.36, 0.68, 0.18, 5, 12], [0.36, -0.42, 0.76, 0.18, 5, 5], [-0.32, -0.42, 0.56, 0.16, 5, 21]];
const PROF = [[0, 1], [0.13, 0.84], [0.56, 0.42], [1, 0.015]]; // root, shoulder, waist, tip: [how far down, radius]
const CUT = [[LIGHT, PALE], null, [LIGHT, MID, PALE, MID, LIGHT, MID]], BODY = { 5: [DEEP, LIGHT, DEEP, LIGHT, MID], 6: [MID, LIGHT, MID, DEEP, LIGHT, DEEP] }; // tones of each band of facets, side by side; the deep blue sits in the middle
// Root at y = 0, tip at -len. from / to keep a piece of it, closed with pale ends
function spike({ len, r, n, seed, from = 0, to = 1 }) {
  const R = rng(seed * 97 + 5), P = [], N = [], U = [], turn = R() * TAU, ang = Array.from({ length: n }, (_, i) => turn + (i + (R() - 0.5) * 0.35) / n * TAU);
  const jit = PROF.map((_, j) => ang.map(() => (j % 3 ? (R() - 0.5) * 0.12 : 0)));
  const at = (i, s) => { i %= n; let j = 1; const S = (k) => PROF[k][0] + jit[k][i]; while (j < 3 && S(j) < s) j++; const q = r * mix(PROF[j - 1][1], PROF[j][1], clamp((s - S(j - 1)) / (S(j) - S(j - 1)))); return V3(Math.sin(ang[i]) * q, -s * len, Math.cos(ang[i]) * q); };
  const face = (pts, tone) => { // one flat facet
    const m = pts.reduce((a, b) => a.add(b), V3()).divideScalar(pts.length), nn = V3(); pts.forEach((p, i) => nn.add(p.clone().sub(m).cross(pts[(i + 1) % pts.length].clone().sub(m)))); nn.normalize();
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); U.push((tone + 0.5) / 4, 0.5); } };
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, S = (q, v) => clamp(PROF[q][0] + jit[q][v], from, to), a = S(j, i), b = S(j, k), c = S(j + 1, k), d = S(j + 1, i); if (d - a < 0.01 && c - b < 0.01) continue;
    face([at(i, a), at(i, d), at(k, c), at(k, b)], (CUT[j] || BODY[n])[i % (CUT[j] || BODY[n]).length]);
  }
  face(ang.map((_, i) => at(i, from)), PALE); if (to < 1) face(ang.map((_, i) => at(i, to)).reverse(), PALE);
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g;
}

// ---------- ledge. One sheet: a few broad bands of grain, and a white strip along the bottom for the snow
function paintLedge(g, w, h, pick, snowy) {
  const c = (q) => shadeOf(q, WOOD, pick), band = (x, y, l, k, col) => { g.fillStyle = c(col); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - k, x + l, y); g.quadraticCurveTo(x + l / 2, y + k, x, y); g.fill(); };
  g.fillStyle = c(WOOD); g.fillRect(0, 0, w, h);
  for (const [x, y, l, k, d] of [[-40, 22, 190, 9, 1], [120, 40, 190, 10, 0], [-30, 62, 170, 9, 0], [90, 78, 200, 9, 1]]) band(x, y, l, k, d ? '#a16536' : '#c1834b');
  g.fillStyle = snowy; g.fillRect(0, 100, w, 28);
}
function ledgeMat(pick) { // the self light is a second copy with blue snow, so snow in shade turns blue and never grey
  const sheet = (key, snowy) => paint(key + (pick || ''), 256, 128, 0, (g, w, h) => paintLedge(g, w, h, pick, snowy), { repeat: false });
  const m = M(0xffffff, { tex: sheet('fiLedge', '#ffffff'), glow: 0.48, rim: 0.12 }); m.emissiveMap = sheet('fiLedgeLight', '#a6d2fb'); return m; // the material belongs to this sheet alone
}
function timber() { // one squared slab with a narrow crisp bevel, grain running round its sides
  const g = rbox(1.24, 0.23, 1.24, 0.022, { seg: 1 }), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const f = i >> 4, x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv.setXY(i, 0.5 + (f < 2 ? z : x) / 1.3, f === 2 || f === 3 ? 0.62 + z / 1.9 : 0.62 + (y - 0.115) * 2.6 * (f % 2 ? 1 : -1)); } // rbox: 16 corners to a face, +x -x +y -y +z -z
  return g;
}
// Snow: a flat top to stand on, a soft shoulder, and one uneven lip that slumps in two or three broad places a side.
const LIP = [0.06, 0.15, 0.04, 0.1, 0.07, 0.03, 0.14, 0.05, 0.08, 0.13, 0.03, 0.11, 0.05, 0.14, 0.09, 0.03]; // how far it hangs, evenly round from the front left corner
function snow() {
  const n = 40, P = [], U = [], C = [], I = [], H = 0.69, low = new THREE.Color('#bfe0fb'), c = new THREE.Color();
  const out = (a) => { const s = Math.sin(a), q = Math.cos(a), k = (Math.abs(s) ** 10 + Math.abs(q) ** 10) ** (-1 / 10); return [s * k * H, q * k * H]; }; // a square with soft corners
  const lip = (t) => { const x = t * LIP.length, i = Math.floor(x), e = sstep(0, 1, x - i); return mix(LIP[i % LIP.length], LIP[(i + 1) % LIP.length], e); };
  for (const [f, y, drop, k] of [[0.9, 1.95, 0, 0], [0.975, 1.925, 0, 0], [1, 1.865, 0.1, 0.1], [1.01, 1.77, 0.9, 0.7], [0.985, 1.735, 1, 1], [0.88, 1.75, 0.8, 1]]) for (let i = 0; i < n; i++) {
    const [x, z] = out(i / n * TAU - 0.785), d = lip(i / n); P.push(x * f, y - d * drop, z * f); U.push(0.5, 0.1); c.set('#ffffff').lerp(low, k); C.push(c.r, c.g, c.b); }
  P.push(0, 1.955, 0); U.push(0.5, 0.1); C.push(1, 1, 1);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; for (let j = 0; j < 5; j++) I.push(j * n + i, j * n + n + i, j * n + n + k, j * n + i, j * n + n + k, j * n + k); I.push(6 * n, i, k); }
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); return smooth(g, -1);
}

// ---------- the broken pieces, one plain chunk to a node: where it lies, how long it flies, spin, the chunk and how it lies
const [HERO, SECOND] = SET.map(([, , len, r, n, seed]) => ({ len, r, n, seed }));
const SHARDS = [
  { at: [0.36, 0.3], fly: 0.42, spin: [2.2, 0.8, -3.4], cut: { ...HERO, from: 0.08, to: 0.36 }, lie: [1.3, 1.0, 0.3] },
  { at: [-0.36, 0.3], fly: 0.55, spin: [-3, 1.2, 2.6], cut: { ...HERO, from: 0.4, to: 1 }, lie: [1.45, 0.75, 0] },
  { at: [0.22, -0.4], fly: 0.62, spin: [-2.4, -1, -2.8], cut: { ...SECOND, from: 0.5, to: 1 }, lie: [1.42, 2.0, 0] },
  { at: [-0.4, -0.36], fly: 0.36, spin: [2.8, -1.4, 2.2], cut: { ...SECOND, from: 0.06, to: 0.42 }, lie: [1.36, -2.4, 0] },
];
function chunk({ cut, lie }) { const g = spike(cut); g.computeBoundingBox(); const c = g.boundingBox.getCenter(V3()); g.translate(-c.x, -c.y, -c.z); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...lie, 'YXZ'))); g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y - 0.012, 0); return g; }

// ---------- motion. Each pose may be called by the game on its own; s = seconds since it began
const G = 40, SHAKE = 0.45, GROW = 0.7; // legacy gravity, warning and growth
const parts = (group) => ({ drop: group.getObjectByName('drop'), sh: group.getObjectByName('shards') });
const rest = (d) => { d.visible = true; d.position.set(0, HANG, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); };
export function poseShake(group, s) { const { drop } = parts(group); rest(drop); const k = sstep(0, SHAKE * 0.7, s), slip = sstep(SHAKE - 0.09, SHAKE - 0.04, s); drop.rotation.z = Math.sin(s * 70) * 0.045 * k; drop.rotation.x = Math.cos(s * 57) * 0.022 * k; drop.position.x = Math.sin(s * 70) * 0.012 * k; drop.position.y = HANG - 0.045 * slip; } // rattles harder, then cracks loose with a short slip
export function poseShatter(group, s, life = 3.2) { // the pieces jump apart, bounce once, lie still, then sink and melt
  const { drop, sh } = parts(group); drop.visible = false; sh.visible = s < life; const melt = sstep(life - 0.6, life, s);
  SHARDS.forEach((q, i) => { const n = sh.getObjectByName('shard' + i), T = q.fly, f = clamp(s / T), b = clamp((s - T) / 0.2), out = 1 - (1 - f) ** 2.1, y0 = [0.85, 0.3, 0.6, 0.35][i], h = s < T ? y0 * (1 - f) + 4 * (0.55 + i % 2 * 0.2) * f * (1 - f) : b < 1 ? 0.2 * 4 * b * (1 - b) * 0.35 : 0;
    n.position.set(q.at[0] * mix(0.42, 0.93 + 0.07 * b, out), h - 0.05 * melt, q.at[1] * mix(0.42, 0.93 + 0.07 * b, out)); n.rotation.set(...q.spin.map((a) => a * (1 - f) + (b > 0 && b < 1 ? Math.sin(b * Math.PI) * 0.05 * Math.sign(a) : 0))); n.scale.set(mix(1, 0.6, melt), mix(1, 0.05, melt), mix(1, 0.6, melt)); });
}
export function poseGrow(group, k) { const { drop, sh } = parts(group); rest(drop); sh.visible = false; k = clamp(k); const e = 1 - (1 - k) ** 2.4, o = Math.sin(clamp((k - 0.55) / 0.45) * Math.PI) * 0.05, w = 0.6 + 0.4 * sstep(0, 0.6, k); drop.scale.set(w, Math.max(0.02, e + o), w); }

export default {
  id: 'falling_icicle', label: 'Icicle Drop', family: 'Hazards', size: [1.4, 1.95, 1.4], palette: PALETTE,
  build(opts = {}) {
    const pick = opts.palette || opts.$look?.palette || {}, m = new Model(), ice = iceMat(pick.ice), ledge = ledgeMat(pick.wood), fallen = opts.state === 'fallen';
    m.add(timber(), ledge, { p: [0, HANG, 0] }).add(snow(), ledge, { ao: false });
    const drop = m.node('drop', [0, HANG, 0]), sh = m.node('shards');
    for (const [x, z, len, r, n, seed] of SET) m.add(spike({ len, r, n, seed }), ice, { in: drop, p: [x, 0.02, z], ao: false });
    SHARDS.forEach((q, i) => m.add(chunk(q), ice, { in: m.node('shard' + i, [q.at[0], 0, q.at[1]], sh), ao: false }));
    const g = m.done({ ao: 0.4, ground: false }); drop.visible = !fallen; sh.visible = fallen;
    for (const o of [drop, sh]) o.traverse((q) => { q.receiveShadow = false; }); return g; // the ledge's shadow would cut across the clean facets
  },
  // the whole act: hang, rattle, drop, stick for a blink, shatter, melt, grow out of the ledge again
  animate(group, t, opts = {}) {
    if (opts.state === 'fallen') return; const T = ((t % 6) + 6) % 6, S = 1.2, F = S + SHAKE, D = 0.42, L = F + Math.sqrt(2 * D / G), B = L + 0.07, E = B + 3.2, { drop, sh } = parts(group);
    if (T >= B && T < E) return poseShatter(group, T - B);
    if (T >= E) return poseGrow(group, (T - E) / GROW);
    rest(drop); sh.visible = false;
    if (T >= S && T < F) poseShake(group, T - S); else if (T >= F && T < L) drop.position.y = HANG - 0.045 - G / 2 * (T - F) ** 2; else if (T >= L) { drop.position.y = HANG - 0.045 - D; drop.rotation.z = Math.sin((T - L) * 90) * 0.03; }
  },
  variants: [{ label: 'Hanging', opts: {} }, { label: 'Fallen', opts: { state: 'fallen' } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [1.4, 0.4, 1.4], pos: [0, 1.55, 0], note: 'solid, stand on the snow' },
    ...(opts.state === 'fallen' ? [] : [[[0.2, 0.72], [0.04, 0.83, 0.02], 'big icicle'], [[0.1, 0.55], [0.04, 0.28, 0.02], 'its tip'], [[0.13, 0.86], [-0.4, 0.69, 0.32], 'second icicle'], [[0.11, 0.62], [0.44, 0.93, 0.36], 'right icicle']].map(([size, pos, n]) => ({ type: 'cylinder', size, pos, hurts: true, note: n + ', moves with the falling part' })).concat({ type: 'box', size: [0.94, 0.64, 0.2], pos: [0.02, 0.91, -0.42], hurts: true, note: 'both back icicles, moves with the falling part; the gap between them is too narrow for Pip' })),
  ],
  blurb: 'A snowy timber ledge with five faceted icicles hanging under it, one of them big. The five spikes, the snow slab you can stand on and the shake, drop, shatter and regrow all come from the old model.',
  notes: 'The ice rattles, breaks off the ledge, sticks in the ground for a blink, shatters into four chunks of the same ice, melts and grows back. The snow is solid and you can stand on it. The icicles hurt, and the broken pieces are only for show.',
};

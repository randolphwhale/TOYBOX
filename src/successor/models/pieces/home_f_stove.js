// Kitchen Stove, third round, simplified: an enamel box with crisp edges, a plain steel top, a cream strip with three knobs,
// one oven door with a bar and a window, and one saucepan.
// Nodes: `lid` (rattles), `puff0`, `puff1` (steam, only while cooking). opts: state 'off' | 'cooking', color = the enamel.
import { THREE, Model, M, lathe, roundPath, rectPts, sstep, mix, smooth, paint, TAU } from '../worldkit.js';
import { atlas, lay, vgrad } from './_furniture_paint.js';
const TOP = 0.95, POT = [0.185, TOP + 0.014, 0], RIM = 0.13, LID = POT[1] + RIM - 0.0015, LR = 0.12, PER = 2.4;
const BLUE = '#0899e2', CHERRY = '#d92a35', PISTACHIO = '#74c795', CREAM = '#ffeabc', DARK = '#453f58', STEEL = '#b3bfcc';

// colours: every shade comes from the main one, dark towards plum, light towards cream
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const blend = (a, b, k) => hex(rgb(a).map((v, i) => mix(v, rgb(b)[i], k))), css = (c) => '#' + new THREE.Color(c).getHexString();
const light = (c, k) => blend(c, '#fff8e0', k), dark = (c, k) => blend(c, '#2e1440', k);

// the picture, 256 x 256: one quiet swatch per part, light above and a little darker below
const S = 256, R = { body: [0, 0, 64, 256], door: [64, 0, 64, 128], cream: [64, 128, 64, 64], seam: [64, 192, 64, 64], window: [128, 0, 64, 128], steel: [128, 128, 64, 64], knob: [128, 192, 64, 64], dark: [192, 0, 64, 64], pot: [192, 64, 64, 64], lid: [192, 128, 64, 64] };
function draw(g, E, T, P, on) {
  vgrad(g, ...R.body, [[0, dark(E, 0.42)], [0.07, dark(E, 0.05)], [0.3, E], [1, dark(E, 0.14)]]); // the soft shadow of the steel top, then plain
  vgrad(g, ...R.door, [[0, light(E, 0.08)], [0.4, E], [1, dark(E, 0.08)]]);
  vgrad(g, ...R.cream, [[0, dark(T, 0.12)], [0.3, T], [1, T]]);
  vgrad(g, ...R.seam, [[0, dark(E, 0.62)], [1, dark(E, 0.62)]]);
  vgrad(g, ...R.window, on ? [[0, '#ff8a22'], [1, '#ffc24a']] : [[0, '#2b2438'], [1, '#463c55']]);
  vgrad(g, ...R.steel, [[0, light(STEEL, 0.15)], [1, STEEL]]);
  vgrad(g, ...R.dark, [[0, light(DARK, 0.14)], [1, DARK]]);
  vgrad(g, ...R.knob, [[0, DARK], [1, DARK]]); g.fillStyle = T; g.fillRect(R.knob[0] + 28, R.knob[1] + 9, 8, 24);
  vgrad(g, ...R.pot, [[0, P], [0.4, P], [1, dark(P, 0.22)]]);
  vgrad(g, ...R.lid, [[0, light(P, 0.14)], [1, P]]);
}

// ---------------------------------------------------------------- shapes
const at = (geo, r, pick) => lay(geo, r, [S, S], pick);
const soup = (P, cos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return smooth(g, cos); };
// a box with one narrow flat bevel all round, centred
function chip(w, h, d, c = 0.006) {
  const H = [w / 2, h / 2, d / 2], P = [], pm = [1, -1], pt = (s, ax) => s.map((k, i) => k * (H[i] - (i === ax ? 0 : c)));
  const add = (...q) => { const [a, b, e] = q, u = b.map((v, i) => v - a[i]), v = e.map((x, i) => x - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (q.reduce((s, p) => s + p[0] * n[0] + p[1] * n[1] + p[2] * n[2], 0) < 0) q.reverse(); for (let i = 1; i < q.length - 1; i++) P.push(...q[0], ...q[i], ...q[i + 1]); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, e = (a + 2) % 3, mk = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[e] = z; return s; };
    for (const x of pm) { add(...[[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([y, z]) => pt(mk(x, y, z), a))); for (const y of pm) add(pt(mk(x, y, 1), a), pt(mk(x, y, -1), a), pt(mk(x, y, -1), b), pt(mk(x, y, 1), b)); } }
  for (const x of pm) for (const y of pm) for (const z of pm) add(pt([x, y, z], 0), pt([x, y, z], 1), pt([x, y, z], 2));
  return soup(P, 0.9);
}
// flat bands between outlines [points, z], all facing the front
function bands(loops) { const P = [], n = loops[0][0].length; for (let j = 0; j < loops.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, [A, za] = loops[j], [B, zb] = loops[j + 1], a = [...A[i], za], b = [...A[k], za], c = [...B[k], zb], d = [...B[i], zb]; P.push(...a, ...b, ...c, ...a, ...c, ...d); } return soup(P, 0.85); }
const sheet = ([A, z]) => soup(A.slice(1, -1).flatMap((p, i) => [...A[0], z, ...p, z, ...A[i + 2], z]), 0.9);
// leaves out the triangles whose face passes the test: sides that lie against another part and are never seen
function without(g, test) { const P = g.attributes.position, N = g.attributes.normal, keep = []; for (let i = 0; i < P.count; i += 3) { const n = [N.getX(i), N.getY(i), N.getZ(i)]; if (!test(...n)) keep.push(i, i + 1, i + 2); } const h = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) h.setAttribute(k, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from({ length: a.itemSize }, (_, j) => a.array[i * a.itemSize + j])), a.itemSize)); return h; }
const turned = (profile, seg) => smooth(lathe(profile, { seg, fillet: 0 }).toNonIndexed(), 0.7); // unshared corners first, or flat caps shade like balls

class Steam extends THREE.Sprite { raycast() {} } // never in the way of the pointer, and its copies are not either
function steamTex(i) { return paint('stoveSteam' + i, 64, 128, 0, (g) => { // one soft wisp, fading out at both ends
  g.translate(32, 0); for (let k = 0; k <= 90; k++) { const v = k / 90, y = 116 - v * 100, x = Math.sin(v * 4.4 + i * 2.4) * (4 + 11 * v), a = Math.sin(Math.min(1, v * 1.08) * Math.PI) ** 0.9, q = 7 + 11 * Math.sin(v * Math.PI * 0.85), c = g.createRadialGradient(x, y, 0, x, y, q); c.addColorStop(0, `rgba(255,255,255,${0.2 * a})`); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(x - q, y - q, q * 2, q * 2); } }, { repeat: false }); }

function pose(g, t, opts = {}) {
  // the lid tips about whichever side of its rim is lowest, so that side never leaves the pot
  const on = opts.state !== 'off', lid = g.getObjectByName('lid'), k = on ? Math.max(0, Math.sin(t * TAU / PER)) : 0;
  if (lid) { const a = 0.085 * k * Math.sin(t * TAU / PER * 5); lid.rotation.z = a; lid.position.y = LID + LR * Math.sin(Math.abs(a)); }
  for (let i = 0; i < 2; i++) { const p = g.getObjectByName('puff' + i); if (!p) continue; const q = (((t / PER + i / 2) % 1) + 1) % 1;
    p.position.set(POT[0] - 0.03 + i * 0.06 + Math.sin(q * 4 + i * 2) * 0.02, LID + 0.17 + q * 0.24, POT[2]); p.scale.set(0.75 + q * 0.5, 0.7 + q * 0.55, 1); const s = p.children[0]; if (s) s.material.opacity = 0.95 * sstep(0, 0.3, q) * (1 - sstep(0.5, 1, q)); }
}

function build(opts = {}) {
  const on = opts.state !== 'off', k = opts.colors || {}, eC = css(k.enamel ?? opts.color ?? BLUE), { h } = new THREE.Color(eC).getHSL({}), warm = h < 0.14 || h > 0.86;
  const tC = css(k.trim ?? CREAM), pC = css(k.pot ?? (warm ? '#2f6fc4' : '#f04a30'));
  const tex = atlas(['stove4', eC, tC, pC, on].join(), S, S, (g) => draw(g, eC, tC, pC, on));
  const en = M(0xffffff, { tex, kind: 'gloss', reflect: 0.04, glow: 0.28 }), me = M(0xffffff, { tex, kind: 'metal', reflect: 0.2, glow: 0.14 });
  const pane = on ? M(0x555555, { tex, glow: 10, rim: 0 }) : en; // lights itself through its emissive map
  const m = new Model(), o = { ao: false }, down = (H) => (x, y) => [0.5, y / H + 0.5];
  // body, control strip, splashback, feet
  m.add(at(without(chip(0.74, 0.84, 0.51, 0.01), (x, y) => y > 0.5), R.body, down(0.84)), en, { p: [0, 0.49, -0.02], ...o });
  m.add(at(without(chip(0.67, 0.13, 0.03, 0.005), (x, y, z) => z < -0.5), R.cream, down(0.13)), en, { p: [0, 0.822, 0.235], ...o });
  m.add(at(without(chip(0.74, 0.12, 0.035, 0.007), (x, y) => y < -0.5), R.door, down(0.12)), en, { p: [0, TOP + 0.055, -0.2725], ...o });
  const foot = new THREE.CylinderGeometry(0.062, 0.046, 0.09, 4, 1, false, Math.PI / 4).toNonIndexed(); foot.computeVertexNormals();
  for (const x of [-0.3, 0.3]) for (const z of [-0.21, 0.17]) m.add(at(foot, R.dark, down(0.09)), en, { p: [x, 0.045, z], ...o });
  // oven door: dark seam round it, bevelled slab, window let into it
  { const rect = (w, H, y, r) => roundPath(rectPts(w, H, 0, y), r, 2), Y = 0.43, WY = 0.375, F = 0.235, D = (d, z) => [rect(0.67 - 2 * d, 0.58 - 2 * d, Y, 0.018), F + z], W = (d, z) => [rect(0.46 - 2 * d, 0.27 - 2 * d, WY, 0.02), F + z];
    const v = (x, y) => [0.5, (y - 0.14) / 0.58], w = W(0.012, 0.016);
    m.add(at(bands([D(-0.008, 0.003), D(0, 0.003)]), R.seam, () => [0.5, 0.5]), en, o); m.add(at(bands([D(0, 0.003), D(0, 0.024), D(0.007, 0.03), W(0, 0.03)]), R.door, v), en, o);
    m.add(at(bands([W(0, 0.03), w]), R.seam, () => [0.5, 0.5]), en, o); m.add(at(sheet(w), R.window, (x, y) => [0.5, (y - WY) / 0.25 + 0.5]), pane, { ...o, shadow: false }); }
  // bar handle
  { const bar = turned([[0, -0.25], [0.018, -0.25], [0.018, 0.25], [0, 0.25]], 8); bar.rotateZ(Math.PI / 2); m.add(at(bar, R.steel, () => [0.5, 0.5]), me, { p: [0, 0.625, 0.31], ...o }); for (const x of [-0.2, 0.2]) m.add(at(new THREE.BoxGeometry(0.026, 0.024, 0.05), R.steel, () => [0.5, 0.3]), me, { p: [x, 0.625, 0.285], ...o }); }
  // three knobs; the right one is turned while the pan cooks
  [-0.2, 0, 0.2].forEach((x, i) => { const g = at(turned([[0.043, 0], [0.038, 0.028], [0, 0.028]], 14), R.knob, (X, Y, Z) => [0.5 + X / 0.088, 0.5 - Z / 0.088]); if (i === 2 && on) g.rotateY(-0.9); m.add(g, en, { p: [x, 0.822, 0.249], r: [Math.PI / 2, 0, 0], ...o }); });
  // steel top, flat at TOP, and two hot plates
  m.add(at(chip(0.8, 0.05, 0.58, 0.007), R.steel, (x, y, z) => [0.5, 0.5 - z / 0.58]), me, { p: [0, TOP - 0.025, -0.01], ...o });
  for (const x of [-0.185, 0.185]) m.add(at(turned([[0.13, 0], [0.125, 0.014], [0, 0.014]], 18), R.dark, (X, Y, Z) => [0.5, 0.5 - Z / 0.26]), en, { p: [x, TOP, 0], ...o });
  // saucepan, hollow and dark under the lid
  m.add(at(turned([[0.108, 0], [0.114, RIM]], 18), R.pot, (X, Y) => [0.5, Y / RIM]), en, { p: POT, ...o });
  m.add(at(turned([[0.114, RIM], [0.104, RIM], [0, RIM - 0.022]], 18), R.dark, () => [0.5, 0.1]), en, { p: POT, ...o });
  { const g = chip(0.18, 0.026, 0.034, 0.005); g.translate(0.195, RIM - 0.032, 0); m.add(at(g, R.dark, () => [0.5, 0.6]), en, { p: POT, r: [0, -0.75, 0], ...o }); }
  const L = m.node('lid', [POT[0], LID, POT[2]]);
  m.add(at(turned([[0, 0.002], [LR, 0.002], [LR, 0.012], [0.095, 0.03], [0, 0.038]], 18), R.lid, (X, Y) => [0.5, Y / 0.04]), en, { in: L, ...o });
  m.add(at(turned([[0.015, 0.034], [0.024, 0.056], [0.018, 0.066], [0, 0.066]], 8), R.dark, () => [0.5, 0.6]), en, { in: L, ...o });
  if (on) for (let i = 0; i < 2; i++) { const s = new Steam(new THREE.SpriteMaterial({ map: steamTex(i), transparent: true, depthWrite: false })); s.name = 'steam'; s.scale.set(0.2, 0.4, 1); m.node('puff' + i).add(s); }
  const g = m.done({ ao: 0 }); pose(g, 0.6, opts); return g;
}
export default {
  id: 'home_f_stove', label: 'Kitchen Stove', family: 'Furniture', size: [0.8, 1, 0.6], build, animate: pose,
  variants: [{ label: 'Blue, cooking', opts: { state: 'cooking' } }, { label: 'Cherry, cooking', opts: { state: 'cooking', color: CHERRY } }, { label: 'Pistachio, cooking', opts: { state: 'cooking', color: PISTACHIO } }, { label: 'Blue, off', opts: { state: 'off' } }],
  palette: [{ key: 'enamel', label: 'Enamel', design: BLUE }, { key: 'trim', label: 'Control strip', design: CREAM }, { key: 'pot', label: 'Saucepan', design: '#f04a30' }],
  hitbox: [{ type: 'box', size: [0.8, TOP, 0.58], pos: [0, 0, -0.01], note: 'range, flat on top at 0.95 m' }, { type: 'box', size: [0.74, 0.115, 0.035], pos: [0, TOP, -0.2725], note: 'splashback' }, { type: 'cylinder', size: [0.12, 0.2], pos: POT, note: 'saucepan' }],
  blurb: 'A plain enamel cooker with a steel top, three knobs, one oven door and a saucepan. While it cooks, the window glows, the lid rattles and a little steam rises.',
  notes: 'An enamel cooker with a flat steel top, a cream strip with three knobs, and an oven door with a bar and a window. While it cooks, the window glows, the lid rattles and steam rises. The cooker and the saucepan are solid, and the left plate is free for things to stand on.',
};

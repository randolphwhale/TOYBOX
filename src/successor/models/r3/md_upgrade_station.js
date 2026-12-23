// Third round, calmer: one painted up arrow sitting like a sleeve on one timber post, one board fixed to its front with a flat cut-out emblem and a row of level lamps, a plain round base.
// Nodes: 'arrow' (hops and leaps on the post), 'sign' (board and emblem, fixed), 'lamps', 'coin' (seen only while a level is being bought), 'body' (post and base).
import { THREE, Model, TAU, clamp, sstep, mix, lathe, extrude, tint, rectPts, circlePts, M } from '../worldkit.js';
import { plank, wood, coin, PINE } from './_scenery_craft.js';
const ID = 'md_upgrade_station', STAT = { speed: 0x2c82f5, cap: 0xe8383c, value: 0xf67a18, helper: 0x9a5cf0 }; // blue, red, orange, purple (green looked like a pine tree)
const GOLD = 0xffbf1f, CREAM = 0xfff6dc, LIT = 0xffe45c, STONE = 0xbdb9c2, CLEAN = { grain: 0.12, edge: 0.2 }, MAX = 5;
const H = 0.2, R = 0.74, POST = 0.3, ROOF = 2.2, TOP = ROOF + 0.5; // base, post, foot of the arrow, hidden top of the post
const BW = 1.46, BH = 1.14, BT = 0.1, BY = 1.53, FACE = POST / 2 + BT; // the board: width, height, thickness, middle, front face
const HEAD = 0.27, TIP = 1.2, WING = 0.74, SLEEVE = 0.25, THICK = 0.44, REST = 0.02, HIGH = 0.1;

// Edges that stay crisp: corner normals weighted by the area of their faces, so flat faces stay flat in the light and only the bevel turns.
function crisp(geo, cos = 0.5) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, n = P.count, F = [], at = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); F.push(b.clone().cross(c)); }
  for (let i = 0; i < n; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e4)).join(); (at.get(k) || at.set(k, []).get(k)).push(F[(i / 3) | 0]); }
  for (let i = 0; i < n; i++) { const f = F[(i / 3) | 0], k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 1e4)).join(); a.set(0, 0, 0); for (const q of at.get(k)) if (q.dot(f) >= cos * q.length() * f.length()) a.add(q); a.normalize().toArray(N, i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
const cut = (pts, d, bevel = 0.02) => crisp(extrude(pts, d, { bevel, round: 0, bseg: 1, steps: 1 }));
// Lay a shape on the middle of one painted board (grain along `v`), `wide` metres across.
function grain(g, col, wide, u = 'x', v = 'y') { const p = g.attributes.position, k = (a, i) => p.array[i * 3 + 'xyz'.indexOf(a)], t = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { t[i * 2] = (col * 56 + 9 + clamp(0.5 + k(u, i) / wide) * 38) / 256; t[i * 2 + 1] = k(v, i) / 1.6 + 0.13; } g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); return g; }

// Paint covers the sawn edges and ends too: move them off the bare wood strip of the sheet.
function allPainted(g) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) if (u.getX(i) > 0.876) u.setX(i, 0.11); return g; }
// ------------------------------------------------------------------ emblems: flat cut-outs about 0.66 high, centred. put(outline, colour)
const arch = (r, w, y, sy, n = 10) => { const o = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; o.push([Math.cos(a) * r, y + Math.sin(a) * r * sy]); } for (let i = n; i >= 0; i--) { const a = Math.PI * i / n; o.push([Math.cos(a) * (r - w), y + Math.sin(a) * (r * sy - w)]); } return o; };
const EMBLEM = {
  speed(put) { put([[0.1, 0.36], [-0.25, -0.05], [-0.04, -0.05], [-0.1, -0.36], [0.25, 0.07], [0.04, 0.07]]); }, // a bolt
  cap(put) { put(arch(0.25, 0.065, 0.02, 1.25)); put([[-0.23, -0.33], [0.23, -0.33], [0.36, 0.04], [-0.36, 0.04]]); }, // a basket
  value(put) { put(circlePts(0.33, 20), LIT); put(rectPts(0.095, 0.36), STAT.value, 0.02); }, // a coin
  helper(put) { put(circlePts(0.165, 16, 0, 0.165)); put([[-0.33, -0.33], [0.33, -0.33], ...arch(0.33, 0.1, -0.29, 0.92).slice(0, 11)]); }, // a person
};
// ------------------------------------------------------------------ lamps: five are always built; layLamps spreads and hides them by moving vertices
const LAMP = 0.088, LY = BY - 0.385;
const dome = (r, h) => lathe([[r, 0], [r * 0.93, h * 0.5], [r * 0.6, h * 0.9], [0, h]], { seg: 12, fillet: 0, cos: -1 }).rotateX(Math.PI / 2);
function layLamps(g, pop = null) { // pop = [index, scale] for the lamp that has just lit
  const { level, max, lamps } = g.userData.up;
  for (const { mesh, base, lit } of lamps) { const p = mesh.geometry.attributes.position, each = p.count / MAX;
    for (let i = 0; i < MAX; i++) { const s = i >= (lit ? level : max) ? 0 : pop && lit && pop[0] === i ? pop[1] : 1, x = (Math.min(i, max - 1) - (max - 1) / 2) * 0.25; for (let k = i * each; k < (i + 1) * each; k++) p.setXYZ(k, x + base[k * 3] * s, LY + base[k * 3 + 1] * s, FACE + (s ? base[k * 3 + 2] * s : -0.03)); }
    p.needsUpdate = true; }
}
const read = (o) => { const max = Math.round(clamp(o.max ?? 5, 1, MAX)); return { max, level: Math.round(clamp(o.level ?? 3, 0, max)), stat: STAT[o.stat] ? o.stat : 'speed' }; };
// Show another level without rebuilding. A golden arrow means: nothing left to buy.
export function setLevel(g, level, max = g.userData.up.max) {
  const u = g.userData.up; u.max = Math.round(clamp(max, 1, MAX)); u.level = Math.round(clamp(level, 0, u.max));
  g.getObjectByName('arrow').children[0].material = u.level >= u.max ? u.gilt : u.paint; layLamps(g); return g;
}
const pose = (g, lift, squash = 0) => { const a = g.getObjectByName('arrow'); a.position.y = ROOF + lift; a.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5); };
export const BUY_TIME = 2.2, BUY_HIT = 0.8; // seconds; at BUY_HIT the lamp lights: play the ding there
const FLY = 0.5; // the coin reaches the board
// One purchase, s seconds after paying: a coin flies from the player into the board, the arrow ducks, then leaps up its post as one more lamp lights.
export function buy(g, s, level) {
  const u = g.userData.up, hit = s >= BUY_HIT, want = hit ? level : level - 1; if (u.level !== want) setLevel(g, want);
  const e = s - BUY_HIT, end = u.level >= u.max ? HIGH : REST, c = g.getObjectByName('coin'), k = clamp(s / FLY); c.visible = s > 0 && s < FLY;
  if (c.visible) { c.position.set(0, mix(1.05, BY + 0.13, k) + 1.8 * k * (1 - k), mix(1.5, FACE - 0.05, k)); c.rotation.y = k * TAU; c.scale.setScalar(Math.min(sstep(0, 0.15, k), 1 - 0.75 * sstep(0.8, 1, k)) + 0.001); }
  const duck = sstep(FLY - 0.04, BUY_HIT - 0.05, s);
  if (!hit) pose(g, REST - 0.02 * duck, 0.2 * duck); else pose(g, end + 0.7 * Math.exp(-e * 4.2) * Math.abs(Math.cos(e * 7)) * sstep(0, 0.07, e), mix(0.2, 0, sstep(0, 0.05, e)) - 0.16 * Math.exp(-e * 7) * Math.cos(e * 18) * sstep(0, 0.05, e));
  layLamps(g, hit ? [level - 1, 1 + 0.5 * Math.exp(-e * 5) * Math.cos(e * 13)] : null);
}
const GAP = 0.5, LOOP = BUY_TIME + GAP * 2;
export default {
  id: ID, label: 'Upgrade Station', family: 'Signs and shops', size: [1.5, 3.5, 1.5],
  build(opts = {}) {
    const m = new Model(), { max, level, stat } = read(opts), c = new THREE.Color(opts.color || STAT[stat]).getHex(), soft = { grain: 0.6, edge: 0.7 };
    const timber = wood(new THREE.Color(opts.wood || PINE).getHex(), { grain: 0.8 }), paint = wood(c, soft), smooth = wood(c, CLEAN), stone = M(STONE, { tex: 'paint' }), flat = M(0xffffff, { kind: 'matte', rim: 0.12 });
    const body = m.node('body'), sign = m.node('sign', [0, BY, 0]), arrow = m.node('arrow', [0, ROOF, 0]), lamps = m.node('lamps'), money = m.node('coin', [0, BY, 0]);
    // base and post
    m.add(crisp(lathe([[0, 0], [R, 0], [R, H - 0.045], [R - 0.045, H], [0.42, H], [0, H]], { seg: 20, fillet: 0 }), 0.8), stone, { in: body });
    m.add(plank(TOP - H + 0.04, POST, POST, { seed: 3, bevel: 0.025, col: 2 }), timber, { in: body, tone: 0xc98d68, p: [0, (TOP + H - 0.04) / 2, 0] });
    // the board, its emblem and the lamps
    for (let i = 0; i < 3; i++) m.add(allPainted(plank(BW, BH / 3, BT, { axis: 'x', seed: 5 + i * 4, col: 2 - i % 2 * 2, bevel: 0.016 })), paint, { in: sign, shade: 1.1, p: [0, (i - 1) * BH / 3, FACE - BT / 2] });
    EMBLEM[stat]((pts, tone = CREAM, up = 0) => m.add(cut(pts, 0.05, 0.012), flat, { in: sign, tone, shade: 1.42, s: [1.06, 1.06, 1], ao: false, shadow: false, p: [0, 0.15, FACE + 0.005 + up] }));
    const off = dome(LAMP * 1.12, 0.03), on = dome(LAMP, 0.075), glow = M(0xffffff, { kind: 'glow' });
    for (let i = 0; i < MAX; i++) { m.add(off, flat, { in: lamps, tone: tint(c, -0.33, -0.2, 0.02), ao: false, shadow: false }); m.add(on, glow, { in: lamps, ao: false, shadow: false, tone: LIT, shade: (x, y) => mix(1.12, 0.92, sstep(0.3, 1, Math.hypot(x, y) / LAMP)) }); }
    // the arrow: one thick cut-out
    m.add(grain(cut([[-SLEEVE, 0], [SLEEVE, 0], [SLEEVE, HEAD], [WING, HEAD], [0, TIP], [-WING, HEAD], [-SLEEVE, HEAD]], THICK, 0.03), 2, 1.5), smooth, { in: arrow, shade: 1.16 });
    coin(m, 0.2, { in: money }, { seg: 16 });
    const g = m.done({ ao: 0.4 }); g.getObjectByName('coin').visible = false;
    g.userData.up = { level, max, paint: smooth, gilt: wood(GOLD, CLEAN), lamps: g.getObjectByName('lamps').children.map((mesh) => ({ mesh, lit: mesh.material === glow, base: mesh.geometry.attributes.position.array.slice() })) };
    return setLevel(g, level, max);
  },
  animate(g, t, opts = {}) {
    if (opts.buying) { const { level } = read(opts), s = ((t % LOOP) + LOOP) % LOOP - GAP; buy(g, clamp(s, 0, BUY_TIME), level + 1); return; }
    const u = g.userData.up, k = ((t % 2.4) + 2.4) % 2.4 / 2.4;
    if (u.level >= u.max) { pose(g, HIGH + 0.02 * Math.sin(t * TAU / 2.4)); return; } // held high and golden
    const h = clamp((k - 0.1) / 0.32), air = 4 * h * (1 - h); pose(g, REST + 0.09 * air, 0.05 * Math.sin(clamp(k / 0.1) * Math.PI) + 0.05 * Math.sin(clamp((k - 0.42) / 0.14) * Math.PI));
  },
  palette: [{ key: 'color', label: 'Paint (each upgrade has its own)', design: '#2c82f5' }, { key: 'wood', label: 'Timber', design: '#dea75f' }],
  variants: [{ label: 'Faster, level 3 of 5', opts: { stat: 'speed', level: 3, max: 5 } }, { label: 'Bigger, level 2 of 4', opts: { stat: 'cap', level: 2, max: 4 } }, { label: 'Worth more, level 4 of 5', opts: { stat: 'value', level: 4, max: 5 } }, { label: 'Helper, level 1 of 3', opts: { stat: 'helper', level: 1, max: 3 } }, { label: 'Top level', opts: { stat: 'speed', level: 5, max: 5 } }, { label: 'Buying a level', opts: { stat: 'cap', level: 2, max: 5, buying: true } }],
  hitbox: [
    { type: 'cylinder', size: [R, H], pos: [0, 0, 0], note: 'round base' }, { type: 'box', size: [POST, ROOF - H, POST], pos: [0, H, 0], note: 'post' }, { type: 'box', size: [BW, BH, BT], pos: [0, BY - BH / 2, FACE - BT / 2], note: 'board' },
    { type: 'box', size: [SLEEVE * 2, HEAD, THICK], pos: [0, ROOF + REST, 0], note: 'shaft of the arrow' }, { type: 'box', size: [1.3, 0.36, THICK], pos: [0, ROOF + REST + HEAD, 0], note: 'arrow head' }, { type: 'box', size: [0.48, 0.32, THICK], pos: [0, ROOF + REST + HEAD + 0.36, 0], note: 'tip of the arrow' },
  ],
  notes: 'One big up arrow on a post, with a board on the front that shows what gets better: a bolt for faster, a basket for bigger, a coin for worth more, a person for a helper. Each has its own colour. One lamp on the board lights for each level you buy. A coin flies into the board, the arrow ducks and leaps, and a new lamp comes on; at the top level the arrow is golden. The flying coin is walk-through.',
  blurb: 'A signpost where you spend coins to improve something. It is back to the old design of an arrow, a post, a board, five lamps and a round base; the pay box, hanging sign and iron fittings are gone.',
};

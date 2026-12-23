// Capture Point. One idea: a little round ship's deck with a mast. Stand on it and your flag climbs, the winch turns and the rim fills
// up tile by tile. The red crab and the blue whale of the team goals each have their own flag and their own print, so colour is never the only clue.
//
// Nodes: 'flag' (slides up the mast; its one mesh ripples), 'winch' (turns about z), 'gull' (hops when somebody owns the point).
// The game calls pose(group, t, { side: 'none' | 'red' | 'blue', k: 0..1, owned }).
import { Model, THREE, M, V3, TAU, mix, clamp, sstep, lathe, tube, ball, ring, extrude, picture, mats, mergeGeos, css, tint } from '../worldkit.js';
import { toy, lampPaint, TEAMS, markFlat, drawMark, flatUp } from './_modekit.js';

const TOP = 0.16, MAST = 3.12, FL = 1.72, FH = 1.16, LOW = 1.3, HIGH = 2.44, DARK = 0xa85f3a, CREAM = 0xfff0cf, SLEEP = 0xffe9c2;
const dims = (o = {}) => { const R = clamp(o.radius ?? 3, 1.5, 10), w = Math.min(0.56, R * 0.2); return { R, w, r1: R - 0.15, r0: R - 0.15 - w, n: Math.max(8, Math.round(TAU * (R - 0.35) / 1.04)) }; };

// one rim tile, a fat piece of arc lying flat
function tile(r0, r1, n, i) {
  const e = 0.03 / r1, a0 = i / n * TAU + e, a1 = (i + 1) / n * TAU - e, o = [], K = 2;
  for (let k = 0; k <= K; k++) { const a = mix(a0, a1, k / K); o.push([Math.sin(a) * r0, Math.cos(a) * r0, k % K ? 0 : 0.06]); } for (let k = K; k >= 0; k--) { const a = mix(a0, a1, k / K); o.push([Math.sin(a) * r1, Math.cos(a) * r1, k % K ? 0 : 0.06]); }
  return flatUp(extrude(o, 0.08, { bevel: 0.025, steps: 1, bseg: 1 }));
}
const midOf = (n, i) => Math.PI - (i + 0.5) / n * TAU; // tile 0 is at the back, then clockwise seen from above
// deck planks cut to a circle, all running towards the front
function deck(m, r) {
  const n = Math.max(4, Math.round(r * 2 / 0.56)), p = r * 2 / n, wood = mats.wood(0xffcb82);
  for (let i = 0; i < n; i++) { const x0 = -r + i * p + 0.008, x1 = x0 + p - 0.016, o = [], z = (x) => Math.sqrt(Math.max(0, r * r - x * x)), S = 3;
    for (let k = 0; k <= S; k++) { const x = mix(x0, x1, k / S); o.push([x, -z(x)]); } for (let k = S; k >= 0; k--) { const x = mix(x0, x1, k / S); if (z(x) > 0.03) o.push([x, z(x)]); }
    const g = extrude(o, 0.09, { bevel: 0.016, round: 0, bseg: 1 }), u = g.attributes.uv; for (let q = 0; q < u.count; q++) u.setXY(q, u.getX(q) * 0.6 + i * 0.37, u.getY(q) * 0.7 + i * 0.73);
    m.add(flatUp(g), wood, { p: [0, TOP - 0.045, 0], tone: [0xffffff, 0xf2d9bb, 0xfff6e4][i % 3] }); }
}
const flagTex = (side) => picture('capture-flag-' + side, 256, 176, (g, w, h) => {
  const T = TEAMS[side], none = side === 'none'; g.fillStyle = css(none ? 0xfff6e2 : T.main); g.fillRect(0, 0, w, h);
  g.fillStyle = css(none ? 0xe9b98a : T.deep); g.fillRect(0, 0, 20, h); g.lineWidth = 5; g.setLineDash([13, 9]); g.strokeStyle = css(none ? 0xe9b98a : T.pale, 0.85); g.strokeRect(30, 11, w - 42, h - 22); g.setLineDash([]);
  g.fillStyle = css(none ? 0xe08f58 : T.pale); drawMark(g, side, w / 2 + 11, h / 2, side === 'blue' ? 122 : 128); g.fill(); });
function cloth() {
  const nx = 12, ny = 2, pos = [], uv = [], idx = [], nor = [], id = (s, i, j) => (s * (nx + 1) + i) * (ny + 1) + j;
  for (const s of [1, -1]) for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = i / nx, v = j / ny; pos.push(x * FL, (v - 0.5) * FH * mix(1, 0.94, x), s * 0.032 * (i === nx || i === 0 ? 0.5 : 1)); nor.push(0, 0, s); uv.push(x, v); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = id(0, i, j), b = id(0, i + 1, j), c = id(0, i + 1, j + 1), d = id(0, i, j + 1), q = id(1, 0, 0); idx.push(a, b, c, a, c, d, q + a, q + c, q + b, q + a, q + d, q + c); }
  const q = id(1, 0, 0), rim = []; for (let i = 0; i <= nx; i++) rim.push(id(0, i, 0)); for (let j = 1; j <= ny; j++) rim.push(id(0, nx, j)); for (let i = nx - 1; i >= 0; i--) rim.push(id(0, i, ny)); for (let j = ny - 1; j >= 1; j--) rim.push(id(0, 0, j));
  rim.forEach((a, k) => { const b = rim[(k + 1) % rim.length]; idx.push(a, q + a, q + b, a, q + b, b); });
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', pos.map(() => 1), 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(idx); return g;
}
function ripple(mesh, t, wind) { // the cloth hangs in a calm curl when it is low and flies when it is up
  const p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal, h = p.count / 2;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), s = i < h ? 1 : -1, q = clamp(x / 0.5), a = 0.11 * wind * q, f = x * 5.2 - t * TAU * 0.75, z = a * Math.sin(f) + 0.02 * Math.sin(x * 9), dz = a * 5.2 * Math.cos(f), l = Math.hypot(dz, 1);
    p.setZ(i, z + s * (x > FL - 0.01 || x < 0.01 ? 0.016 : 0.032)); n.setXYZ(i, -dz * s / l, 0, s / l); }
  p.needsUpdate = n.needsUpdate = true;
}

function gull(m, n) {
  const t = toy(), add = (g, tone, p, r, s) => m.add(g, t, { in: n, tone, p, r, s });
  for (const s of [-1, 1]) add(tube([[0, 0, 0], [0, 0.09, 0]], 0.018, undefined, { seg: 5, rings: 1 }), 0xffa03c, [s * 0.05, 0, 0.01]);
  add(ball(0.17, 12, 8, 0.86, 0.82, 1.15), 0xfffdf6, [0, 0.2, -0.02], [-0.25, 0, 0]);                     // plump body
  add(ball(0.115, 10, 8), 0xfffdf6, [0, 0.36, 0.1]);
  add(extrude([[-0.035, 0], [0.035, 0], [0.028, 0.1], [0, 0.17], [-0.028, 0.1]], 0.05, { bevel: 0.015, round: 0.01, steps: 1, bseg: 1 }).rotateX(Math.PI / 2), 0xffa03c, [0, 0.35, 0.18]);
  for (const s of [-1, 1]) { add(ball(0.024, 6, 5), 0x2a2836, [s * 0.075, 0.4, 0.175]);
    add(ball(0.15, 10, 6, 0.3, 0.62, 1.25), 0x9fb4d8, [s * 0.135, 0.22, -0.07], [-0.3, s * -0.1, 0]); }
  add(ball(0.09, 8, 5, 0.75, 0.3, 1.5), 0x5a6a92, [0, 0.22, -0.23], [0.25, 0, 0]);
}

export function pose(g, t, { side = 'none', k = 0, owned = false } = {}) {
  const U = g.userData.cap; k = side === 'none' ? 0 : clamp(k); const lit = owned ? U.n : Math.round(k * U.n);
  const key = side + lit + owned; if (U.key !== key) { U.key = key; const c = U.tiles.geometry.attributes.color, off = new THREE.Color(SLEEP), on = new THREE.Color(TEAMS[side].main), per = c.count / U.n;
    for (let i = 0; i < c.count; i++) { const q = Math.floor(i / per) < lit ? on : off; c.setXYZ(i, U.ao[i * 3] * q.r, U.ao[i * 3 + 1] * q.g, U.ao[i * 3 + 2] * q.b); } c.needsUpdate = true;
    for (const s of ['none', 'red', 'blue']) { const q = U.marks[s], one = q.geometry.attributes.position.count / U.n; if (s === 'none') q.geometry.setDrawRange(lit * one, (U.n - lit) * one); else q.geometry.setDrawRange(0, s === side ? lit * one : 0); q.visible = q.geometry.drawRange.count > 0; }
    U.cloth.material = U.flags[side]; }
  const f = g.getObjectByName('flag'), y = mix(LOW, HIGH, owned ? 1 : k); f.position.y = y; f.rotation.y = 0.1 * Math.sin(t * TAU / 4); ripple(U.cloth, t, mix(0.55, 1, k));
  g.getObjectByName('winch').rotation.z = -(y - LOW) * 9;
  const b = g.getObjectByName('gull'), hop = owned ? Math.max(0, Math.sin(t * TAU)) : 0; b.position.y = U.gy + hop * 0.13; b.rotation.y = 0.45 + (owned ? 0.2 * Math.sin(t * TAU) : 0.5 * Math.sin(t * TAU / 8) ** 3); b.rotation.x = owned ? -0.12 * hop : 0;
}
// demo: blue walks on and claims it, holds it, then red takes it: 16 seconds
const cycle = (t) => { const q = t % 16; return q < 1 ? {} : q < 4 ? { side: 'blue', k: (q - 1) / 3 } : q < 7 ? { side: 'blue', k: 1, owned: true } : q < 8.5 ? { side: 'blue', k: 1 - (q - 7) / 1.5 } : q < 11.5 ? { side: 'red', k: (q - 8.5) / 3 } : q < 14.5 ? { side: 'red', k: 1, owned: true } : { side: 'red', k: 1 - (q - 14.5) / 1.5 }; };

export default {
  id: 'md_capture_point', label: 'Capture Point', family: 'Mode kit', size: [6, 3.3, 6],
  build(opts = {}) {
    const D = dims(opts), { R, r0, r1, n } = D, m = new Model(), P = toy(), rope = mats.rope(0xffe0ac), seg = Math.max(28, Math.round(R * 13));
    // hull: a low curved tray, with a rope laid round its foot
    m.add(lathe([[R - 0.07, 0.03], [R - 0.05, 0.11], [R - 0.09, TOP + 0.02], [r1 + 0.01, TOP + 0.015], [r1, 0.1]], { seg, fillet: 0.025, steps: 1 }), P, { tone: DARK, shade: 1.12 });
    m.add(ring(0.062, R - 0.01, R - 0.01, 0.062, 0.062, { n: seg, seg: 6, rings: seg }), rope, { shade: 1.12 });
    m.add(lathe([[r1 + 0.02, 0.1], [r0 - 0.06, 0.1], [0, 0.08]], { seg, fillet: 0 }), P, { tone: DARK });
    m.add(lathe([[r0 - 0.01, 0.1], [r0 - 0.015, TOP + 0.012], [r0 - 0.09, TOP + 0.012], [r0 - 0.1, 0.1]], { seg, fillet: 0.018, steps: 1 }), P, { tone: DARK, shade: 1.12 });
    deck(m, r0 - 0.1);
    for (let i = 0; i < n; i++) if (i % 4 === 0) { const a = i / n * TAU; m.add(lathe([[0, 0], [0.09, 0], [0.075, 0.05], [0, 0.06]], { seg: 10, steps: 1 }), P, { p: [Math.sin(a) * (R + 0.03), 0.064, Math.cos(a) * (R + 0.03)], r: [Math.PI / 2, a, 0], tone: 0xffc848 }); } // brass studs
    // capstan foot, mast, trucks
    m.add(lathe([[0.45, TOP - 0.02], [0.46, TOP + 0.06], [0.36, TOP + 0.12], [0.3, TOP + 0.24], [0.34, TOP + 0.3], [0.3, TOP + 0.36], [0.12, TOP + 0.38]], { seg: 18, fillet: 0.035, steps: 2 }), P, { tone: DARK, shade: 1.15 });
    for (const y of [0.17, 0.225]) m.add(lathe([[0.3, y - 0.035], [0.345, y], [0.3, y + 0.035]], { seg: 16, fillet: 0.02, steps: 1 }), rope, { p: [0, TOP, 0] });
    m.add(lathe([[0.15, TOP + 0.3], [0.125, 1.4], [0.095, MAST - 0.06], [0, MAST - 0.06]], { seg: 10, fillet: 0.02, steps: 1 }), mats.wood(0xffd392));
    for (const [y, r] of [[TOP + 0.5, 0.18], [MAST - 0.16, 0.135]]) m.add(lathe([[0.06, -0.05], [r, -0.04], [r, 0.04], [0.06, 0.05]], { seg: 12, fillet: 0.02, steps: 1 }), P, { p: [0, y, 0], tone: 0xffc848 });
    m.add(lathe([[0, 0], [0.09, 0], [0.19, 0.07], [0.19, 0.13], [0, 0.13]], { seg: 14, fillet: 0.03, steps: 2 }), P, { p: [0, MAST - 0.1, 0], tone: DARK, shade: 1.15 });
    // halyard: the rope loop the flag hangs on, from the winch to a cheek block under the cap
    const px = -0.2; m.add(tube([[px, 0.86, 0.1], [px + 0.02, 1.9, 0.08], [px + 0.06, MAST - 0.22, 0.02]], 0.02, undefined, { seg: 5, rings: 2 }), P, { tone: CREAM, ao: false });
    m.add(ball(0.075, 8, 6, 0.8, 1.1, 0.7), P, { p: [px + 0.07, MAST - 0.18, 0.02], tone: 0xffc848 });
    m.add(tube([[-0.05, 0.84, 0], [px - 0.03, 0.84, 0.05]], 0.05, undefined, { seg: 7, rings: 1 }), P, { tone: DARK });
    const w = m.node('winch', [px, 0.84, 0.12]); // a little ship's wheel
    m.add(extrude(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0]; }), 0.055, { bevel: 0.018, bseg: 1, holes: [Array.from({ length: 12 }, (_, i) => { const a = -i / 12 * TAU; return [Math.cos(a) * 0.135, Math.sin(a) * 0.135, 0]; })] }), P, { in: w, tone: 0xffc848 });
    for (let i = 0; i < 3; i++) m.add(tube([[-0.28, 0, 0], [0.28, 0, 0]], 0.024, undefined, { seg: 5, rings: 1 }), P, { in: w, r: [0, 0, i / 3 * Math.PI], tone: DARK, shade: 1.2 }); m.add(ball(0.06, 8, 5, 1, 1, 0.8), P, { in: w, p: [0, 0, 0.02], tone: 0xffc848 });
    // a coil of spare rope on the deck beside the mast
    const fl = m.node('flag', [0.12, LOW, 0]); for (const s of [-1, 1]) m.add(ball(0.05, 7, 5), P, { in: fl, p: [0.0, s * (FH / 2 - 0.07), 0], tone: 0xffc848 });
    gull(m, m.node('gull', [0, MAST + 0.03, 0])); m.root.children.find((c) => c.name === 'gull').scale.setScalar(1.12);
    for (let i = 0; i < n; i++) m.add(tile(r0, r1, n, i), lampPaint(0.32), { p: [0, TOP - 0.03, 0] });
    const g = m.done({ ao: 0.45 }), mesh = (geo, mat, parent = g) => { const q = new THREE.Mesh(geo, mat); q.receiveShadow = true; parent.add(q); return q; };
    const U = g.userData.cap = { n, gy: MAST + 0.03, marks: {}, flags: {} }; U.tiles = g.children.find((c) => c.isMesh && c.material === lampPaint(0.32)); U.ao = U.tiles.geometry.attributes.color.array.slice();
    const ms = Math.min(0.43, D.w * 0.8); for (const s of ['none', 'red', 'blue']) U.marks[s] = mesh(mergeGeos(Array.from({ length: n }, (_, i) => { const a = midOf(n, i), r = (r0 + r1) / 2, q = markFlat(s, s === 'blue' ? ms * 1.05 : ms); q.rotateX(-Math.PI / 2); q.rotateY(a); q.translate(Math.sin(a) * r, TOP + 0.0165, Math.cos(a) * r); const c = new THREE.Color(s === 'none' ? 0xe2a669 : TEAMS[s].pale), k = new Float32Array(q.attributes.position.count * 3); for (let j = 0; j < k.length; j += 3) c.toArray(k, j); q.setAttribute('color', new THREE.BufferAttribute(k, 3)); return q; })), lampPaint(0.32));
    for (const s of ['none', 'red', 'blue']) U.flags[s] = M(0xffffff, { tex: flagTex(s), glow: 0.22 });
    U.cloth = mesh(cloth(), U.flags.none, fl); U.cloth.castShadow = true;
    pose(g, 0, opts.side ? opts : {}); return g;
  },
  pose,
  animate(g, t, opts = {}) { pose(g, t, opts.side ? opts : cycle(t)); },
  variants: [{ label: 'Nobody has it yet', opts: { side: 'none' } }, { label: 'Blue is half way', opts: { side: 'blue', k: 0.5 } }, { label: 'Blue owns it', opts: { side: 'blue', k: 1, owned: true } }, { label: 'Red owns it', opts: { side: 'red', k: 1, owned: true } }, { label: 'Small (3 m)', opts: { radius: 1.5, side: 'red', k: 0.6 } }, { label: 'Big (12 m)', opts: { radius: 6, side: 'blue', k: 0.7 } }],
  hitbox: (opts = {}) => { const { R } = dims(opts); return [{ type: 'cylinder', size: [R, TOP + 0.01], pos: [0, 0, 0], note: 'deck, flat to walk on' }, { type: 'cylinder', size: [0.42, 0.37], pos: [0, TOP, 0], note: 'foot of the mast' }, { type: 'cylinder', size: [0.13, MAST - 0.5], pos: [0, 0.53, 0], note: 'mast' }, { type: 'cylinder', size: [R, 3], pos: [0, TOP, 0], sensor: true, note: 'stand here to claim it' }]; },
  notes: 'A round ship deck with a mast. While you stand on it your flag climbs, the little wheel turns and the tiles round the rim fill with your colour. Red has a crab claw, blue has a whale tail and nobody has a plain star, on the flag and on every tile. The gull on top hops when somebody owns the point. The deck is flat and solid, the mast is solid, the flag is only cloth. A bigger radius gets more tiles and more planks.',
};

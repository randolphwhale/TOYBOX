// Score Zone. One idea: a very wide, very hungry hippo with piano keys for teeth. Throw or carry things into its mouth: it chomps, the keys
// play a run and one more lamp lights on its lip. A ribbon and a crest over its head carry the team's colour and mark.
//
// Nodes: 'head' (squashes from the ground up when it chomps), 'keysUp' / 'keysDown' (each one mesh; keys move one by one), 'ear0' / 'ear1',
// 'open' / 'happy' (the two eye poses), 'tongue'. The game calls pose(group, t, { lit, s }): lit = lamps on, s = seconds since the last score.
import { Model, THREE, V3, TAU, mix, clamp, sstep, spread, lathe, tube, ball, rbox, loft, extrude, circlePts, rectPts, smooth, metreUV } from '../worldkit.js';
import { toy, lampPaint, TEAMS, markSolid, flatUp } from './_modekit.js';

const SIZE = [6, 2.6, 1.6], BODY = 0xc48cf2, BODY2 = 0xd9b0fa, LIP = 0xe3bffc, MOUTH = 0xd6447c, TONGUE = 0xff8fb0, KEY = 0xfffbf0, INK = 0x4a3272, LAMPS = 5, OFF = 0x9a68c8, ON = 0xffe04a;
const TEAM = { ...TEAMS, none: { main: 0xffc62e, deep: 0xe0941e, pale: 0xfffbea } };
const dims = (o = {}) => { const w = clamp(o.width ?? 6, 2, 20), h = clamp(o.height ?? 2.6, 1.6, 8), A = w / 2, k = clamp(Math.min(w / 6, h / 2.6), 0.62, 1.25); return { w, h, A, k, ex: Math.min(1.5 * k, A * 0.5), nx: 0.55 * k, teeth: spread(Math.min(w - 1.75 * Math.min(1, w / 4), w * Math.pow(1 - Math.pow((h - 0.34) / (h - 0.04), 3.7), 1 / 3.7) - 0.25), 0.315) }; }; // the keyboard stops where the lip curves down

// The body is one arch swept through these rings: [how far inside the outline, z, bulge]. q runs over the arch, right foot to left foot.
const OUTER = [[0.26, 0.77, 1], [0.13, 0.8, 1], [0.01, 0.71, 1], [-0.02, 0.55, 0.9], [0.06, 0.34, 0.35], [0.05, 0.1, 0], [0.03, -0.22, 0], [0.12, -0.5, 0], [0.38, -0.71, 0], [0.85, -0.81, 0], [3, -0.85, 0]];
const INNER = [[0.26, 0.77, 1], [0.36, 0.7, 0.8], [0.41, 0.52, 0.3], [0.42, 0.1, 0], [0.47, -0.32, 0], [0.62, -0.5, 0], [1.1, -0.56, 0], [3, -0.58, 0]];
function archAt(D, q, [ins, z, bulge]) {
  const a = q * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 2 / 3.7, A = D.A - ins * 1.05, B = D.h - 0.04 - ins; let y = Math.max(0, B) * Math.pow(Math.max(0, s), e), x = Math.sign(c) * Math.max(0, A) * Math.pow(Math.abs(c), e);
  z += 0.05 * Math.sin(Math.PI * q) ** 3 * bulge; return V3(x, y, z);
}
function skin(D, rings, seg, flip) {
  const pos = [], idx = []; for (const r of rings) for (let i = 0; i <= seg; i++) { const p = archAt(D, i / seg, r); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; flip ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); metreUV(g); return smooth(g, -0.2);
}
// ribbon over the head, hugging the skin
function ribbon(D, z, w, seg) {
  const rows = [[0.075, z + w], [-0.02, z + w * 0.8], [-0.02, z - w * 0.8], [0.08, z - w]]; return skin(D, rows.map(([i, q]) => [i, q, 0]), seg, false);
}
// a key: chamfered round its front face (or its top, when `flat`), standing on y = 0
const key = (w, h, d, r, flat = false) => (flat ? flatUp(extrude(rectPts(w, d), h, { bevel: r, round: 0, bseg: 1 })) : extrude(rectPts(w, h), d, { bevel: r, round: 0, bseg: 1 })).translate(0, h / 2, 0);
function moveKeys(node, fn) { // slide every key of a row by fn(its place 0..1)
  const mesh = node.children[0], u = node.userData, p = mesh.geometry.attributes.position; u.rest = u.rest || p.array.slice(); let i = 0;
  for (const [n, q] of u.keys) { const dy = fn(q); for (let e = i + n; i < e; i++) p.setY(i, u.rest[i * 3 + 1] + dy); } p.needsUpdate = true;
}

export function pose(g, t, { lit = 0, s = 99 } = {}) {
  const H = (n) => g.getObjectByName(n), U = g.userData.hippo, eat = s < 1.5;
  // chomp, chew, chew: quick down, springy up
  const bite = eat ? Math.max(0, Math.sin(clamp(s / 0.34) * Math.PI)) * 0.2 + (s > 0.4 ? Math.max(0, Math.sin((s - 0.4) / 0.28 * Math.PI)) * 0.075 * sstep(1.4, 0.9, s) : 0) : 0, br = Math.sin(t * TAU / 3) * 0.007;
  H('head').scale.set(1 + bite * 0.16 - br * 0.3, 1 - bite + br, 1 + bite * 0.12);
  const happy = eat, blink = !eat && (t % 4) > 3.82; H('open').visible = !happy && !blink; H('happy').visible = happy || blink;
  for (const i of [0, 1]) { const f = (t + i * 0.35) % 4, w = f > 2.3 && f < 2.8 ? Math.sin((f - 2.3) / 0.5 * TAU * 2) * 0.16 : 0; H('ear' + i).rotation.z = (i ? 1 : -1) * ((eat ? 0.25 * Math.abs(Math.sin(s * 14)) * sstep(1.5, 0.6, s) : 0) + w); }
  const run = (dir) => (q) => { if (!eat) return 0; const x = ((dir > 0 ? q : 1 - q) * 0.75 + 0.1), d = s - x; return d > 0 && d < 0.3 ? -0.085 * Math.sin(d / 0.3 * Math.PI) : 0; };
  if (eat || U.moved) { moveKeys(H('keysUp'), run(1)); moveKeys(H('keysDown'), (q) => run(-1)(q) * 0.6); } U.moved = eat;
  H('tongue').scale.set(1, 1, 1 + (eat ? 0.08 * Math.sin(s * 9) * sstep(1.5, 0.8, s) : 0));
  const full = lit > 0 && lit % LAMPS === 0, on = full ? LAMPS : lit % LAMPS, blinkAll = eat && (full || s < 0.5) ? Math.floor(s * 9) % 2 : -1, k = on + '/' + (full ? blinkAll : eat && s < 0.6 ? blinkAll : -1);
  if (U.key !== k) { U.key = k; const m = U.lamps, c = m.geometry.attributes.color, per = c.count / LAMPS, a = new THREE.Color(ON), b = new THREE.Color(OFF); for (let i = 0; i < c.count; i++) { const n = Math.floor(i / per), hot = n < on && !(blinkAll === 1 && (full || n === on - 1)), q = hot ? a : b; c.setXYZ(i, U.ao[i * 3] * q.r, U.ao[i * 3 + 1] * q.g, U.ao[i * 3 + 2] * q.b); } c.needsUpdate = true; }
}

export default {
  id: 'md_score_zone', label: 'Score Zone', family: 'Mode kit', size: SIZE,
  build(opts = {}) {
    const D = dims(opts), { A, h, k, ex, nx, teeth } = D, m = new Model(), P = lampPaint(0.13), T = TEAM[opts.team || 'none'], head = m.node('head'), seg = Math.max(28, Math.round((A * 2 + h * 2) * 3)), H = { in: head };
    m.add(skin(D, OUTER, seg, false), P, { ...H, tone: BODY, shade: (x, y, z) => (z < 0 ? mix(1, 1.22, sstep(-0.3, -0.7, z)) : mix(0.98, 1.2, sstep(0.3, 0.72, z))) });
    m.add(skin(D, INNER, seg, true), lampPaint(0.34), { ...H, tone: MOUTH, shade: (x, y, z) => mix(0.9, 1.1, sstep(-0.6, 0.7, z)) });
    // the muzzle: one big soft cushion on the upper lip, with two nostrils on top
    const mw = 1.3 * k, mz = 0.42, md = 0.55; m.add(loft([[-0.5, 0.5, 0.2, -0.02, 2.4], [-0.43, 0.86, 0.38, 0, 2.6], [-0.2, 1.0, 1, 0, 2.6], [0.08, 0.93, 0.98, 0, 2.5], [0.27, 0.72, 0.78, -0.03, 2.4], [0.36, 0.4, 0.4, -0.06, 2.2]].map(([y, a, b, c, e]) => [y * k, a * mw, b * md, c, e]), { seg: 22, rings: 9 }), P, { ...H, p: [0, h, mz], tone: LIP });
    for (const s of [-1, 1]) { m.add(ball(0.3 * k, 12, 6, 1.1, 0.72, 0.95), P, { ...H, p: [s * nx, h + 0.24 * k, mz + 0.12], tone: LIP }); m.add(ball(0.125 * k, 10, 5, 0.85, 1.15, 0.45), P, { ...H, p: [s * nx, h + 0.355 * k, mz + 0.12 + 0.2 * k], r: [-0.85, s * 0.2, s * 0.25], tone: 0x7a3f9e }); }
    // eyes sit high on their own bumps
    const open = m.node('open', [0, 0, 0], head), happy = m.node('happy', [0, 0, 0], head), ey = h + 0.4 * k, R = 0.35 * k, EZ = -0.1;
    for (const s of [-1, 1]) { const x = s * ex;
      m.add(ball(R, 12, 8, 1.12, 1.1, 1.05), P, { ...H, p: [x, ey, EZ], tone: BODY });
      m.add(loft([[0, 0.42, 0.34, 0, 2.2], [0.25, 0.34, 0.3, 0, 2], [0.45, 0.24, 0.24, 0, 2]].map((q) => q.map((v, i) => (i < 4 ? v * k : v))), { seg: 12, rings: 2, capA: false, capB: false }), P, { ...H, p: [x, h - 0.08, EZ], tone: BODY });
      m.add(ball(R * 0.86, 12, 6, 1, 1.05, 0.62), P, { in: open, p: [x, ey + 0.015, EZ + R * 0.55], tone: 0xffffff });
      m.add(ball(R * 0.52, 10, 6, 0.92, 1.18, 0.5), P, { in: open, p: [x - s * R * 0.12, ey - 0.02, EZ + R * 0.98], tone: 0x2b2140 }); m.add(ball(R * 0.15, 6, 4, 1, 1, 0.6), P, { in: open, p: [x - s * R * 0.12 + R * 0.16, ey + R * 0.25, EZ + R * 1.19], tone: 0xffffff, ao: false });
      m.add(ball(R * 0.98, 12, 5, 1.02, 0.5, 0.8), P, { in: open, p: [x, ey + R * 0.86, EZ + R * 0.42], r: [0.2, 0, s * -0.1], tone: BODY2 }); // sleepy lid
      m.add(tube([[-0.62, -0.18, 1.02], [-0.32, 0.2, 1.13], [0, 0.34, 1.13], [0.32, 0.2, 1.13], [0.62, -0.18, 1.02]].map(([a, b, c]) => [a * R, b * R, c * R]), 0.045 * k, undefined, { seg: 6, rings: 8, up: V3(0, 0, 1) }), P, { in: happy, p: [x, ey, EZ], tone: 0x2b2140 });
      // small round ears
      const er = m.node(s < 0 ? 'ear0' : 'ear1', [s * (ex + 0.36 * k), h + 0.5 * k, -0.24], head, [0, 0, 0]), g = [s * 0.1 * k, 0.17 * k, 0];
      m.add(ball(0.2 * k, 10, 6, 0.85, 1.1, 0.5), P, { in: er, p: g, r: [0, 0, s * -0.45], tone: BODY }); m.add(ball(0.125 * k, 8, 4, 0.85, 1.1, 0.35), P, { in: er, p: [g[0], g[1] + 0.01, 0.07 * k], r: [0, 0, s * -0.45], tone: TONGUE });
      // front feet with three toenails, they are the goal posts
      m.add(ball(0.42, 12, 6, 0.95, 0.72, 0.9), P, { ...H, p: [s * (A - 0.3), 0.13, 0.48], tone: BODY2 }); for (const [a, q] of [[-0.55, 0.36], [0, 0.4], [0.55, 0.36]]) m.add(ball(0.1, 7, 4, 1, 0.9, 0.6), P, { ...H, p: [s * (A - 0.3) + Math.sin(a) * q, 0.12, 0.48 + Math.cos(a) * q * 0.93], r: [0, a, 0], tone: KEY });
      // back feet and haunches
      m.add(ball(0.36, 10, 5, 1.15, 0.6, 0.72), P, { ...H, p: [s * (A - 0.62), 0.12, -0.84], tone: BODY2 });
    }
    for (const q of [0.215, 0.785]) { const c = archAt(D, q, [0.17, 0.78, 1]); m.add(ball(1, 10, 4, 0.2 * k, 0.15 * k, 0.05), P, { ...H, p: [c.x, c.y, c.z + 0.02], r: [0, 0, (q < 0.5 ? -1 : 1) * 0.75], tone: TONGUE }); } // rosy cheeks
    // tail with a tuft
    const ty = h * 0.48; m.add(tube([[-0.05, ty, -0.8], [0.02, ty + 0.1, -0.98], [0.26, ty + 0.12, -1.02], [0.3, ty + 0.38, -0.98], [0.08, ty + 0.44, -0.97]], (v) => mix(0.13, 0.07, v), undefined, { seg: 8, rings: 8 }), P, { ...H, tone: BODY2 }); m.add(ball(0.15, 9, 6, 1.2, 1, 0.8), P, { ...H, p: [0.0, ty + 0.45, -0.96], tone: 0x9a5fd0 });
    for (const [x, y, q] of [[-0.62, 0.66, 0.24], [-0.74, 0.52, 0.13], [0.66, 0.3, 0.27], [0.52, 0.48, 0.14], [0.78, 0.55, 0.12]]) m.add(ball(q * k, 10, 4, 1.15, 1, 0.12), P, { ...H, p: [x * A, y * h, -0.835], tone: LIP }); // speckled rump
    // team ribbon and crest
    m.add(ribbon(D, -0.3, 0.17, seg), P, { ...H, tone: T.main });
    const cy = h + 0.6 * k, cr = 0.36 * k; m.add(loft([[0, 0.3, 0.16, 0, 3], [0.12, 0.13, 0.1, 0, 2.4], [0.38, 0.14, 0.08, 0, 2.4]].map((q) => q.map((v, i) => (i < 3 ? v * k : v))), { seg: 12, rings: 4 }), P, { ...H, p: [0, h - 0.04, -0.3], tone: T.deep }); m.add(extrude(circlePts(cr, 20), 0.15, { bevel: 0.045, round: 0, bseg: 1 }), P, { ...H, p: [0, cy, -0.3], tone: T.main }); for (const f of [1, -1]) { const q = markSolid(opts.team || 'none', cr * 1.22, 0.05, { steps: 1 }); m.add(q, P, { ...H, p: [0, cy, -0.3 + f * 0.085], r: [0, f > 0 ? 0 : Math.PI, 0], tone: T.pale }); }
    // teeth: a real keyboard, five black keys to every seven white ones
    const up = m.node('keysUp', [0, 0, 0], head), dn = m.node('keysDown'), y0 = h - 0.83, black = (i) => [0, 1, 3, 4, 5].includes((i + 70) % 7); up.userData.keys = []; dn.userData.keys = [];
    const put = (node, g, o, q) => { const n = g.index ? g.index.count : g.attributes.position.count; node.userData.keys.push([n, q]); m.add(g, P, { in: node, ...o }); };
    for (const { i, n, p, x } of teeth) put(up, key(p - 0.022, 0.44, 0.17, 0.04), { p: [x, y0, 0.6], tone: KEY }, i / n); for (const { i, n, p, x } of teeth) if (i < n - 1 && black(i)) put(up, key(p * 0.52, 0.26, 0.12, 0.03), { p: [x + p / 2, y0 + 0.19, 0.68], tone: INK, shade: 1.1 }, (i + 0.5) / n);
    for (const { i, n, p, x } of teeth) put(dn, key(p - 0.022, 0.085, 0.42, 0.028, true), { p: [x, 0.03, 0.66], tone: KEY }, i / n); for (const { i, n, p, x } of teeth) if (i < n - 1 && black(i)) put(dn, key(p * 0.52, 0.045, 0.25, 0.018, true), { p: [x + p / 2, 0.105, 0.575], tone: INK, shade: 1.1 }, (i + 0.5) / n);
    // lower jaw: a thin lip under the keys, a floor and a tongue that lolls towards you
    const J = A - 0.4; m.add(flatUp(extrude([[-J, 0.46, 0.05], [-J, -0.7, 0.1], [-J + 0.35, -0.97, 0.3], [J - 0.35, -0.97, 0.3], [J, -0.7, 0.1], [J, 0.46, 0.05]], 0.07, { bevel: 0.03, bseg: 1 })), P, { p: [0, 0.03, 0], tone: 0xe0588c });
    const tn = m.node('tongue', [0, 0.05, -0.4]), tw = Math.min(1.35, A * 0.45); m.add(flatUp(extrude([[-tw, 0, 0.1], [tw, 0, 0.1], [tw * 1.02, -0.82, 0.4], [-tw * 1.02, -0.82, 0.4]].reverse(), 0.09, { bevel: 0.04, bseg: 1, steps: 4 })), P, { in: tn, p: [0, 0.03, 0], tone: TONGUE }); m.add(rbox(0.07, 0.03, 0.55, 0.014, { seg: 1 }), P, { in: tn, p: [0, 0.062, 0.36], tone: 0xe8608f });
    // counter lamps in a row on the upper lip
    const lp = lampPaint(0.45), at = (i) => { const x = (i - 2) * 0.47 * k, z = mz + md * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / mw), 2.6)), 1 / 2.6), a = Math.asin(clamp(x / mw)) * 0.55; return [x, z, a]; };
    for (let i = 0; i < LAMPS; i++) { const [x, z, a] = at(i); m.add(lathe([[0.135, -0.04], [0.135, 0.03], [0.09, 0.045]], { seg: 10, fillet: 0, steps: 1 }), P, { ...H, p: [x, h - 0.16 * k, z], r: [Math.PI / 2, 0, 0], tone: 0x8d52c4, s: k }); }
    for (let i = 0; i < LAMPS; i++) { const [x, z, a] = at(i); m.add(ball(0.098 * k, 8, 6), lp, { ...H, p: [x + Math.sin(a) * 0.02, h - 0.16 * k, z + 0.035] }); }
    const g = m.done({ ao: 0.42 }), lamps = head.children.find((c) => c.isMesh && c.material === lp); g.userData.hippo = { lamps, ao: lamps.geometry.attributes.color.array.slice() };
    pose(g, 0, { lit: opts.lit ?? 0, s: opts.s }); return g;
  },
  pose,
  animate(g, t, opts = {}) { if (opts.hold) return pose(g, t, { lit: opts.lit, s: opts.s }); const c = t % 18, n = Math.floor(c / 3); pose(g, t, { lit: n, s: n ? c % 3 : 99 }); }, // demo: it eats something every three seconds
  variants: [{ label: 'Hungry, no lamps yet', opts: { hold: true, lit: 0 } }, { label: 'Chomp! Third point', opts: { hold: true, lit: 3, s: 0.26 } }, { label: 'Red side', opts: { hold: true, team: 'red', lit: 2 } }, { label: 'Blue side', opts: { hold: true, team: 'blue', lit: 4 } }, { label: 'Small (3 x 2 m)', opts: { hold: true, width: 3, height: 2, lit: 1 } }, { label: 'Extra wide (10 x 3 m)', opts: { hold: true, width: 10, height: 3, lit: 5 } }],
  hitbox: (opts = {}) => { const { A, h, k, ex } = dims(opts); return [
    ...[-1, 1].map((s) => ({ type: 'box', size: [0.5, h - 0.2, 1.55], pos: [s * (A - 0.24), 0, 0], note: 'cheek and foot' })),
    { type: 'box', size: [A * 2 - 0.5, 0.5, 1.55], pos: [0, h - 0.5, 0.02], note: 'top of the head, stand on it' }, { type: 'box', size: [A * 2 - 0.9, 0.3, 0.2], pos: [0, h - 0.79, 0.55], note: 'upper teeth' },
    { type: 'box', size: [A * 2 - 0.8, h - 0.4, 0.3], pos: [0, 0, -0.68], note: 'back' }, ...[-1, 1].map((s) => ({ type: 'sphere', size: [0.36 * k], pos: [s * ex, h + 0.4 * k, -0.08], note: 'eye' })), { type: 'box', size: [2.6 * k, 0.75 * k, 0.95], pos: [0, h - 0.42 * k, 0.43], note: 'muzzle' }, { type: 'cylinder', size: [0.3 * k, 0.94 * k], pos: [0, h, -0.3], note: 'crest' },
    { type: 'box', size: [A * 2 - 0.9, h - 0.8, 0.95], pos: [0, 0, -0.03], sensor: true, note: 'mouth: things in here score' }]; },
  notes: 'A very wide, very hungry hippo with piano keys for teeth. Throw a ball or carry something into its mouth: it chomps, the keys play a run and one more lamp lights on its lip; five lamps flash together. The ribbon and the crest show whose it is: a crab claw for red, a whale tail for blue, a star for everyone. The head, cheeks and back are solid, the mouth is open. Any width or height works, with more keys on a wider one.',
};

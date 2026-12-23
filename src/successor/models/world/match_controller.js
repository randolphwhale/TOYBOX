// Match Controller: a stadium scoreboard on two padded posts. A crab guards the red number, a whale the blue one, and a giant whistle rocks on top.
// setBoard(group, { red, blue, time, total, lamps, flip }) shows a state; the game calls it when something changes.
import { Model, V3, TAU, THREE, M, lathe, tube, extrude, rectPts, ball, warp, mergeGeos, clamp, mix, loft, roundPath } from '../worldkit.js';
import { P, enamel, timber, padding, whistle, paintV, figures, clipY, disc, strip, put, noBack } from './_beachsports.js';

const CX = 1.03, CY = 4.42, CW = 1.0, CH = 1.2, Z = 0.235, KY = 4.74, TY = 4.06, LY = 3.55, LAMPS = [-1.2, -0.6, 0, 0.6, 1.2], INK = 0x3b3566;
const TEAM = { red: { x: -CX, col: P.red }, blue: { x: CX, col: P.blue } };
let CM; const cardMat = () => { if (CM) return CM; const b = enamel(); CM = b.clone(); CM.emissive.set(0xffffff); CM.emissiveIntensity = 0.22; CM.onBeforeCompile = (s, r) => { b.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); }; CM.customProgramCacheKey = () => 'tbMatchCard'; return CM; };

const HALF = new Map(), noBackColor = (g) => { const n = g.attributes.normal, keep = []; for (let i = 0; i < n.count; i += 3) if (n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) > -2.2) keep.push(i); const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(keep.flatMap((i) => Array.from(a.array.slice(i * a.itemSize, (i + 3) * a.itemSize)))), a.itemSize)); return o; };
// half a card with its half of the number, front at z = 0; side 1 = upper
function half(n, side, col) {
  const key = [n, side, col].join(); if (HALF.has(key)) return HALF.get(key);
  const x = CW / 2, y = CH / 2, g = 0.012, o = [[-x, g, 0.015], [x, g, 0.015], [x, y, 0.1], [-x, y, 0.1]].map(([a, b, c]) => [a, b * side, c]); if (side < 0) o.reverse();
  const card = extrude(o, 0.05, { bevel: 0.014, bseg: 1, steps: 2 }); card.translate(0, 0, -0.025); const c = new THREE.Color(col), k = new THREE.Color();
  paintV(card, (a, b) => k.copy(c).multiplyScalar(side > 0 ? mix(0.92, 1.06, b / y) : mix(0.84, 1, clamp(-b / (y * 0.4)))).getHex());
  const s = String(n), num = clipY(s.length > 1 ? figures(s, 0.86, 0.075, { squeeze: 0.74, gap: 0.08 }) : figures(s, 0.98, 0.098, { squeeze: 1.14 }), side); num.translate(0, 0, 0.004);
  const out = mergeGeos([noBackColor(card), paintV(num, () => 0xfffaf0)]); HALF.set(key, out); return out;
}
const setGeo = (mesh, list) => { mesh.geometry.dispose(); mesh.geometry = mergeGeos(list); };
const both = (g, x, y, z) => [put(g, x, y, z), put(g, -x, y, z, Math.PI)]; // the same picture on the front and on the back, each team on its own side

function setBoard(group, o = {}) {
  const u = group.userData.board, s = Object.assign(u.s, o), k = clamp(s.flip ?? 1), low = (v) => clamp(Math.round(+v || 0), 0, 99), R = low(s.red), B = low(s.blue), a = { red: k < 1 ? low(s.red0 ?? R) : R, blue: k < 1 ? low(s.blue0 ?? B) : B }, b = { red: R, blue: B };
  const key = [a.red, a.blue, R, B].join(); if (u.key !== key) { u.key = key; const L = [];
    for (const t of ['red', 'blue']) { const T = TEAM[t]; L.push(...both(half(b[t], 1, T.col), T.x, CY, Z), ...both(half(a[t], -1, T.col), T.x, CY, Z)); const f = group.getObjectByName('flap_' + t); f.userData.on = a[t] !== b[t]; if (f.userData.on) { const back = half(b[t], -1, T.col).clone(); back.rotateX(Math.PI); back.translate(0, 0, -0.05); const g = mergeGeos([half(a[t], 1, T.col), back]); for (const c of f.children) c.children[0].geometry = g; } }
    setGeo(u.cards, L); }
  for (const t of ['red', 'blue']) { const f = group.getObjectByName('flap_' + t); f.visible = f.userData.on && k < 1; for (const c of f.children) c.children[0].rotation.x = Math.PI * k * k * (3 - 2 * k); }
  const total = Math.max(1, s.total ?? 120), time = clamp(Math.ceil(s.time ?? total), 0, 5999), ck = time + '/' + total; if (u.ck !== ck) { u.ck = ck; const f = clamp(time / total), L = [], add = (g, c, y, z) => L.push(...both(paintV(g, () => c), 0, y, z)), an = f * TAU, dir = [Math.sin(an), Math.cos(an)];
    if (f > 0) add(disc(0.255, 0, an), f < 0.25 ? P.coral : P.sun, KY, 0.35); // what is left of the match
    add(strip([-dir[0] * 0.05, -dir[1] * 0.05], [dir[0] * 0.225, dir[1] * 0.225], 0.03), INK, KY, 0.365); add(disc(0.055, 0, TAU, 12), INK, KY, 0.37);
    add(figures(`${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`, 0.2, 0.022, { gap: 0.13 }), INK, TY, 0.334); setGeo(u.clock, L); }
  const lit = s.lamps ?? 31; if (u.lit !== lit) { u.lit = lit; const c = u.lamps.geometry.attributes.color, q = new THREE.Color(), per = c.count / LAMPS.length; for (let i = 0; i < c.count; i++) { const j = Math.floor(i / per); q.set(lit >> j & 1 ? 0xffe45a : 0xc98f52).toArray(c.array, i * 3); } c.needsUpdate = true; }
}

function claw(m, node, s) { // a fat crab pincer standing on its wrist, opening to the sky; s = which way the thumb points
  const E = enamel(), t = { in: node, tone: P.red };
  m.add(tube([[0, -0.12, 0], [0.02 * s, 0.06, 0], [0, 0.16, 0]], (v) => mix(0.075, 0.09, v), undefined, { seg: 7, rings: 2 }), E, { ...t, tone: P.coralDark });
  m.add(ball(0.17, 10, 7, 1.05, 0.92, 0.82), E, { ...t, p: [0, 0.27, 0] });
  m.add(tube([[-0.09 * s, 0.28, 0], [-0.17 * s, 0.44, 0], [-0.12 * s, 0.6, 0], [0.03 * s, 0.67, 0]], (v) => 0.1 * Math.pow(1 - v, 0.55) + 0.012, (v) => 0.095 * Math.pow(1 - v, 0.55) + 0.012, { seg: 7, rings: 7, up: V3(0, 0, 1) }), E, t);
  m.add(tube([[0.09 * s, 0.3, 0], [0.16 * s, 0.42, 0], [0.13 * s, 0.55, 0]], (v) => 0.075 * Math.pow(1 - v, 0.55) + 0.01, undefined, { seg: 6, rings: 5, up: V3(0, 0, 1) }), E, t);
}

export default {
  id: 'match_controller', label: 'Match Controller', family: 'Sports and party', size: [3.4, 5.6, 1.2],
  build(opts = {}) {
    const m = new Model(), E = enamel(), W = timber();
    // posts: padded in team colours, on wide mint skids
    for (const [s, col] of [[-1, P.red], [1, P.blue]]) {
      const x = s * 1.2;
      m.add(loft([[0, 0.25, 0.5, 0, 5], [0.05, 0.28, 0.54, 0, 5], [0.16, 0.26, 0.5, 0, 4], [0.26, 0.21, 0.3, 0, 3], [0.36, 0.22, 0.22, 0, 2.2]], { seg: 14, rings: 5 }), E, { p: [x, 0, 0], tone: P.mint });
      for (const z of [-1, 1]) m.add(ball(0.07, 8, 4, 1, 0.6, 1), E, { p: [x, 0.17, z * 0.38], tone: P.cream });
      padding(m, x, 0, 0.3, 2.0, 0.26, [col, P.cream], { pitch: 0.34 });
      m.add(lathe([[0.22, 0], [0.235, 0.05], [0.16, 0.13]], { seg: 12, fillet: 0.03, steps: 1 }), E, { p: [x, 1.99, 0], tone: P.mint });
      m.add(lathe([[0.17, 2.0], [0.155, 2.6], [0.175, 3.3]], { seg: 12, fillet: 0 }), W, { p: [x, 0, 0] });
      m.add(lathe([[0.17, 0], [0.23, 0.04], [0.26, 0.2]], { seg: 14, fillet: 0.03, steps: 1 }), E, { p: [x, 3.14, 0], tone: P.mint });
      m.add(tube([[s * 1.13, 2.55, 0], [s * 0.98, 2.98, 0], [s * 0.5, 3.36, 0]], (v) => mix(0.085, 0.1, v), 0.11, { seg: 6, rings: 5, up: V3(0, 0, 1), square: 3 }), W);
    }
    // the board: cream face inside a mint band, top edge swelling in the middle to carry the whistle
    const half0 = [[1.58, 3.34, 0.22], [1.66, 4.3, 0.8], [1.6, 5.2, 0.26], [0.78, 5.18, 0.3], [0.42, 5.4, 0.2]], out = (k) => { const h = half0.map(([x, y, r]) => [x + k * (x > 1 ? 1 : 0.5), y + (y > 4.8 ? k : y < 3.5 ? -k : 0), r]); return [...h, ...h.map(([x, y, r]) => [-x, y, r]).reverse()]; };
    m.add(extrude(out(0.045), 0.32, { bevel: 0.05, bseg: 1, steps: 4 }), E, { tone: P.mint });
    m.add(extrude(out(-0.045), 0.42, { bevel: 0.05, bseg: 1, steps: 4 }), E, { tone: P.cream });
    for (const t of ['red', 'blue']) for (const f of [1, -1]) {
      const T = TEAM[t]; m.add(noBack(extrude(rectPts(CW + 0.2, CH + 0.18).map((q) => [...q, 0.17]), 0.17, { bevel: 0.045, bseg: 1, steps: 3, holes: [rectPts(CW + 0.03, CH + 0.03).map((q) => [...q, 0.1])] })), E, { p: [T.x, CY, f * 0.25], r: [0, f > 0 ? 0 : Math.PI, 0], tone: t === 'red' ? 0xc92a30 : 0x2360cf });
      m.add(new THREE.PlaneGeometry(CW + 0.06, CH + 0.06), E, { p: [T.x, CY, f * 0.214], r: [0, f > 0 ? 0 : Math.PI, 0], tone: P.plum, ao: false });
      for (const s of [-1, 1]) m.add(ball(0.05, 6, 3), E, { p: [T.x + s * (CW / 2 + 0.055), CY, f * 0.33], tone: P.sun });
    }
    for (const f of [1, -1]) {
      const r = [f > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0];
      m.add(lathe([[0.38, 0], [0.38, 0.14], [0.3, 0.17], [0.285, 0.12]], { seg: 20, fillet: 0.035, steps: 1 }), E, { p: [0, KY, f * 0.205], r, tone: P.mint });
      m.add(put(disc(0.3, 0, TAU, 24)), E, { p: [0, KY, f * 0.335], r: [0, f > 0 ? 0 : Math.PI, 0], tone: 0xfffaf0, ao: false });
      m.add(noBack(extrude(rectPts(0.78, 0.36).map((q) => [...q, 0.12]), 0.12, { bevel: 0.035, bseg: 1, steps: 2 })), E, { p: [0, TY, f * 0.24], r: [0, f > 0 ? 0 : Math.PI, 0], tone: P.mint });
      m.add(new THREE.ShapeGeometry(new THREE.Shape(roundPath(rectPts(0.68, 0.27), 0.08, 2).map((q) => new THREE.Vector2(...q)))), E, { p: [0, TY, f * 0.306], r: [0, f > 0 ? 0 : Math.PI, 0], tone: 0xfffaf0, ao: false });
      for (const x of LAMPS) m.add(lathe([[0.13, 0], [0.12, 0.04], [0.07, 0.045]], { seg: 10, fillet: 0 }), E, { p: [x, LY, f * 0.2], r, tone: P.mint });
    }
    // crab: two eyes on stalks peep over the edge between a pair of raised claws
    for (const s of [-1, 1]) { const x = -1.12 + s * 0.13; m.add(tube([[x, 5.14, 0], [x + s * 0.02, 5.28, 0], [x + s * 0.03, 5.38, 0]], 0.042, undefined, { seg: 7, rings: 3 }), E, { tone: P.red }); m.add(ball(0.105, 10, 7), E, { p: [x + s * 0.03, 5.44, 0], tone: 0xffffff }); for (const f of [1, -1]) m.add(ball(0.055, 7, 3, 1, 1.2, 0.6), E, { p: [x + s * 0.02, 5.45, f * 0.085], tone: P.plum }); }
    m.add(ball(0.4, 12, 6, 1, 0.42, 0.42), E, { p: [-1.12, 5.18, 0], tone: P.red });
    claw(m, m.node('claw_l', [-1.52, 5.16, 0], null, [0, 0, 0.04]), 1); claw(m, m.node('claw_r', [-0.72, 5.14, 0], null, [0, 0, -0.06]), -1);
    // whale: the tail stands up out of a splash
    const tail = m.node('tail', [1.2, 5.16, 0]);
    m.add(tube([[0, -0.1, 0], [0.02, 0.12, 0], [0, 0.32, 0], [0, 0.46, 0]], (v) => mix(0.24, 0.075, Math.pow(v, 0.7)), (v) => mix(0.17, 0.065, v), { seg: 12, rings: 7, up: V3(0, 0, 1) }), E, { in: tail, tone: P.blue });
    const fl = [[0, 0.32, 0.05], [0.16, 0.42, 0.1], [0.4, 0.5, 0.1], [0.53, 0.72, 0.05], [0.27, 0.72, 0.12], [0.07, 0.63, 0.06], [0, 0.55, 0.05]], g = extrude([...fl, ...fl.slice(1, -1).map(([x, y, r]) => [-x, y, r]).reverse()], 0.15, { bevel: 0.06, bseg: 1, steps: 2 });
    m.add(warp(g, (v) => { v.x *= 0.88; v.z += Math.abs(v.x) ** 2 * 0.35; v.z *= 1 - Math.abs(v.x) * 0.5; }, 0.3), E, { in: tail, tone: P.blue });
    for (const [x, r] of [[-0.26, 0.1], [-0.1, 0.13], [0.09, 0.12], [0.26, 0.1]]) m.add(ball(r, 8, 5, 1.1, 0.85, 1.5), E, { p: [1.2 + x, 5.23, 0], tone: 0xeafaff });
    // whistle on its cradle
    for (const f of [1, -1]) m.add(extrude([[-0.17, 5.32, 0.05], [0.17, 5.32, 0.05], [0.07, 5.67, 0.07], [-0.07, 5.67, 0.07]], 0.07, { bevel: 0.025, bseg: 1, steps: 2 }), E, { p: [-0.05, 0, f * 0.27], tone: P.mint });
    const wh = m.node('whistle', [-0.05, 5.64, 0], null, [0, 0, 0.2]); whistle(m, wh, { d: 0.4, s: 0.98, p: [0, 0.03, 0], body: P.sun, lip: P.cream });
    const fr = m.node('flap_red', [-CX, CY, 0]), fb = m.node('flap_blue', [CX, CY, 0]), root = m.done({ ao: 0.36 });
    const mesh = (parent, mat, shadow = false) => { const q = new THREE.Mesh(mergeGeos([]), mat); q.castShadow = shadow; q.receiveShadow = true; parent.add(q); return q; };
    for (const f of [fr, fb]) { f.visible = false; for (const s of [1, -1]) { const h = new THREE.Group(); h.rotation.y = s > 0 ? 0 : Math.PI; f.add(h); const q = mesh(h, cardMat(), true); q.position.z = Z + 0.055; } }
    const lampG = LAMPS.map((x) => mergeGeos([1, -1].map((f) => { const b = ball(0.088, 8, 3, 1, 1, 0.75); b.translate(x, LY, f * 0.25); return b.toNonIndexed(); })));
    const lamps = mesh(root, M(0xffffff, { kind: 'glow' })); setGeo(lamps, lampG);
    root.userData.board = { cards: mesh(root, cardMat()), clock: mesh(root, cardMat()), lamps, s: { red: 0, blue: 0, total: 120 }, key: null };
    setBoard(root, { red: opts.red ?? 0, blue: opts.blue ?? 0, time: opts.time ?? 120, total: opts.total ?? Math.max(120, opts.time ?? 120), flip: 1 }); return root;
  },
  setBoard,
  // demo: eight seconds of a match. Kick-off whistle, red scores (the crab snaps), blue scores (the tail slaps), back to the start.
  animate(group, t, opts = {}) {
    const q = t % 8, r = opts.red ?? 0, b = opts.blue ?? 0, T = opts.time ?? 120, total = opts.total ?? Math.max(120, T), F = 0.5, k = (a) => clamp((q - a) / F);
    const st = q < 2 ? [r, b, r, b, 1] : q < 4.5 ? [r, b, r + 1, b, k(2)] : q < 7 ? [r + 1, b, r + 1, b + 1, k(4.5)] : [r + 1, b + 1, r, b, k(7)], on = Math.floor(t * 3) % 5, party = (q > 2 && q < 3.4) || (q > 4.5 && q < 5.9);
    setBoard(group, { red0: st[0], blue0: st[1], red: st[2], blue: st[3], flip: st[4], time: Math.max(0, T - Math.floor(q)), total, lamps: party ? (Math.floor(t * 8) % 2 ? 21 : 10) : 31 & ~(1 << on) });
    const env = (a, d) => (q > a && q < a + d ? Math.sin((q - a) / d * Math.PI) : 0), blow = env(0, 1.2), snap = env(2, 1.6), slap = env(4.5, 1.6), idle = Math.sin(t * TAU / 4);
    const w = group.getObjectByName('whistle'); w.rotation.z = 0.2 + idle * 0.05 + blow * (0.22 + Math.sin(t * 38) * 0.05); w.position.y = 5.64 + blow * 0.03;
    group.getObjectByName('claw_l').rotation.z = 0.04 + idle * 0.05 + snap * Math.sin(q * 16) * 0.22; group.getObjectByName('claw_r').rotation.z = -0.06 - idle * 0.05 - snap * Math.sin(q * 16) * 0.22;
    const tl = group.getObjectByName('tail'); tl.rotation.x = idle * 0.05 + slap * Math.sin(q * 11) * 0.3; tl.rotation.z = Math.sin(t * TAU / 8) * 0.05;
  },
  variants: [{ label: '3 to 2, last seconds', opts: { red: 3, blue: 2, time: 19, total: 120 } }, { label: '12 to 9, half time', opts: { red: 12, blue: 9, time: 60, total: 120 } }],
  hitbox: [
    ...[-1, 1].flatMap((s) => [{ type: 'cylinder', size: [0.26, 3.34], pos: [s * 1.2, 0, 0], note: 'padded post' }, { type: 'box', size: [0.54, 0.24, 1.04], pos: [s * 1.2, 0, 0], note: 'foot' }]),
    { type: 'box', size: [3.36, 1.92, 0.6], pos: [0, 3.3, 0], note: 'board, stand on it' }, { type: 'cylinder', size: [0.36, 0.78], pos: [-0.05, 5.2, 0], note: 'whistle' },
  ],
  notes: 'A stadium scoreboard on two padded posts. A crab guards the red number and a whale guards the blue one; the crab waves its claws when red scores and the tail slaps when blue scores. The numbers are thick cards that flip, the clock empties as the match runs, the lamps blink and the whistle rocks at kick-off. Scores show on both sides. Posts, board and whistle are solid, and Pip can walk between the posts.',
};

// Second round, plain: a big yellow scoreboard on two stout legs. Red number, blue number, clock.
// setBoard(group, { red, blue, time }) shows a state; the game calls it when something changes.
import { Model, THREE, lathe, extrude, clamp, rectPts, roundPath } from '../worldkit.js';
import { shine, YELLOW } from './_plain.js';
const css = { red: '#f0464f', blue: '#4a6fd8', ink: '#4a3b52' }, FW = 2.86, FH = 1.5, FY = 4.33;
// Plump figures drawn as one thick round stroke, in a box 1 wide and 1.5 high (x, y down). Curves: [cx, cy, x, y]; an ellipse: { e }.
const FIG = {
  0: [{ e: [0.5, 0.75, 0.5, 0.75] }], 1: [[0.18, 0.3], [0.58, 0], [0.58, 1.5]], 2: [[0.03, 0.42], [0.05, 0, 0.5, 0], [0.97, 0, 0.97, 0.42], [0.97, 0.75, 0.02, 1.5], [1, 1.5]],
  3: [[0.06, 0], [0.94, 0], [0.48, 0.6], [1, 0.6, 1, 1.05], [1, 1.5, 0.5, 1.5], [0.12, 1.5, 0, 1.24]], 4: [[0.72, 1.5], [0.72, 0], [0, 1.02], [1, 1.02]], 5: [[0.92, 0], [0.16, 0], [0.08, 0.66], [0.98, 0.4, 0.98, 1], [0.98, 1.5, 0.48, 1.5], [0.14, 1.5, 0, 1.28]],
  6: [[0.8, 0], [0.1, 0.5, 0.02, 1.02], { e: [0.5, 1.02, 0.48, 0.48] }], 7: [[0, 0], [1, 0], [0.36, 1.5]], 8: [{ e: [0.5, 0.36, 0.4, 0.36] }, { e: [0.5, 1.1, 0.49, 0.4] }], 9: [[0.2, 1.5], [0.9, 1, 0.98, 0.48], { e: [0.5, 0.48, 0.48, 0.48] }],
};
function figures(g, text, cx, cy, h, lw, col = '#ffffff') {
  const w = h / 1.5, gap = lw * 1.55, list = [...text], wide = (c) => (c === ':' ? 0 : w), total = list.reduce((s, c) => s + wide(c), 0) + gap * (list.length - 1); let x = cx - total / 2; const y = cy - h / 2, P = (a, b) => [x + a * w, y + b * w];
  g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col;
  for (const c of list) {
    g.beginPath(); if (c === ':') for (const q of [0.45, 1.05]) { g.moveTo(...P(0, q)); g.lineTo(...P(0.001, q)); }
    else FIG[c].forEach((q, i) => { if (q.e) { const [a, b, rx, ry] = q.e, [X, Y] = P(a, b); g.moveTo(X + rx * w, Y); g.ellipse(X, Y, rx * w, ry * w, 0, 0, Math.PI * 2); } else if (!i) g.moveTo(...P(...q)); else if (q.length > 2) g.quadraticCurveTo(...P(q[0], q[1]), ...P(q[2], q[3])); else g.lineTo(...P(...q)); });
    g.stroke(); x += wide(c) + gap;
  }
}
function setBoard(group, o = {}) {
  const u = group.userData.board; if (!u) return; const s = Object.assign(u.s, o), num = (v) => String(clamp(Math.round(+v || 0), 0, 99)), t = Math.max(0, Math.ceil(+s.time || 0)), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, key = [num(s.red), num(s.blue), clock].join('|');
  if (key === u.key || !u.g) return; u.key = key; const { g, tex } = u, W = 512, H = 268;
  g.fillStyle = css.red; g.fillRect(0, 0, W / 2, H); g.fillStyle = css.blue; g.fillRect(W / 2, 0, W / 2, H); g.fillStyle = '#ffffff'; g.fillRect(0, 190, W, H - 190);
  figures(g, num(s.red), W / 4, 95, 112, 25); figures(g, num(s.blue), W * 3 / 4, 95, 112, 25); figures(g, clock, W / 2, 229, 42, 11, css.ink); tex.needsUpdate = true;
}
export default {
  id: 'match_controller', label: 'Match Controller', family: 'Sports and party', size: [3.4, 5.5, 0.9], setBoard,
  build(opts = {}) {
    const m = new Model(), paintIt = shine(YELLOW), top = m.node('board', [0, 3.3, 0]);
    for (const s of [-1, 1]) m.add(lathe([[0.42, 0], [0.4, 0.12], [0.22, 0.34, 0.15], [0.18, 1.6], [0.21, 3.5]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.2 }), paintIt, { p: [s * 1.2, 0, 0] });
    const arc = Array.from({ length: 7 }, (_, i) => { const x = 1 - i / 3; return [x * 1.7, 2.16 - 0.2 * x * x, i % 6 ? 0 : 0.26]; });
    m.add(extrude([[-1.6, 0, 0.22], [1.6, 0, 0.22], ...arc], 0.56, { bevel: 0.12, steps: 2, bseg: 2 }), paintIt, { in: top });
    const c = typeof document !== 'undefined' ? document.createElement('canvas') : null; let tex = null; if (c) { c.width = 512; c.height = 268; tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
    const face = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }); // its own picture, so two boards can show two scores
    const panel = new THREE.ShapeGeometry(new THREE.Shape(roundPath(rectPts(FW, FH), 0.16, 3).map((p) => new THREE.Vector2(...p)))), uv = panel.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / FW + 0.5, uv.getY(i) / FH + 0.5);
    for (const s of [1, -1]) m.add(panel, face, { in: top, p: [0, FY - 3.3, s * 0.286], r: [0, s > 0 ? 0 : Math.PI, 0], ao: false, shadow: false });
    const root = m.done({ ao: 0.35 }); root.userData.board = { g: c?.getContext('2d'), tex, s: { red: 0, blue: 0, time: 120 }, key: null };
    setBoard(root, { red: opts.red ?? 0, blue: opts.blue ?? 0, time: opts.time ?? 120 }); return root;
  },
  // demo: red scores, blue scores, back to the start; the board hops at every goal
  animate(group, t, opts = {}) {
    const q = t % 8, r = opts.red ?? 0, b = opts.blue ?? 0; setBoard(group, { red: r + (q > 2 && q < 7 ? 1 : 0), blue: b + (q > 4.5 && q < 7 ? 1 : 0), time: (opts.time ?? 120) - Math.floor(q) });
    let k = 0; for (const a of [2, 4.5]) if (q > a && q < a + 1.4) k = Math.sin((q - a) * 13) * Math.exp(-(q - a) * 3.6); group.getObjectByName('board').scale.set(1 - k * 0.04, 1 + k * 0.08, 1);
  },
  variants: [{ label: '3 to 2, last seconds', opts: { red: 3, blue: 2, time: 19 } }, { label: '12 to 9, half time', opts: { red: 12, blue: 9, time: 60 } }],
  hitbox: [...[-1, 1].map((s) => ({ type: 'cylinder', size: [0.24, 3.34], pos: [s * 1.2, 0, 0], note: 'leg' })), { type: 'box', size: [3.36, 2.1, 0.56], pos: [0, 3.3, 0], note: 'board, stand on it' }],
  notes: 'A big yellow scoreboard on two stout legs. Red points on red, blue points on blue, the clock below, and the same on the back. The board hops when somebody scores. Lad can walk between the legs and stand on top.',
};

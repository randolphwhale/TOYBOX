// Puzzle Room: a sunken temple built from toy blocks, laid out exactly on the puzzle kit's grid (src/kits/puzzle/model.js).
// The walkable floor is y = 0 and the footing reaches down to y = -0.5, as in the old piece. Inner wall faces stand on the grid edge.
// opts (same names as the part's props): cols, rows, cell, wallHeight, entrance / exit 'N|E|S|W|none', entranceAt, exitAt, lockExit,
//   holes (Set or array of cell indices without floor), solved. The entrance side is always the low one, because the camera looks in over it.
// Nodes: exitDoor (sinks: position.y 0 to -3.4, then hide), exitLids (scale.y 1 asleep, 0.03 awake). setSolved(group, k) with k 0..1 poses both.
import { THREE, Model, TAU, ball, lathe, roundPath, smooth, paint, M, clamp, mix, sstep, rbox } from '../worldkit.js';
import { T, stoneMat, glossMat, brassMat, carved, inlay, emblemStar, emblemDisc, guardian } from './_pztoy.js';

const WT = 0.5, FOOT = -0.5, LOW = 1.0, BAND = 0.44, DEPTH = 0.05;
const num = (v, d, a, b) => clamp(Math.round(Number.isFinite(+v) && v != null && v !== '' ? +v : d), a, b);
const YAW = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 };

function read(o = {}) {
  const cols = num(o.cols, 6, 1, 24), rows = num(o.rows, 6, 1, 24), cell = clamp(+o.cell || 2, 1.5, 4), lv = num(o.wallHeight, 2, 1, 4), doors = [];
  for (const [side, at, exit] of [[o.entrance ?? 'S', o.entranceAt, false], [o.exit ?? 'N', o.exitAt, true]]) {
    if (!(side in YAW)) continue; const n = side === 'E' || side === 'W' ? rows : cols; let k = Math.round(+(at ?? -1)); if (!(k >= 0 && k < n)) k = Math.floor((n - 1) / 2);
    if (!doors.some((d) => d.side === side && d.k === k)) doors.push({ side, k, exit });
  }
  const low = (o.entrance ?? 'S') in YAW ? (o.entrance ?? 'S') : 'S';
  return { cols, rows, cell, hx: cols * cell / 2, hz: rows * cell / 2, high: 0.1 + 0.8 * lv, low, doors, holes: new Set(o.holes || []), lock: o.lockExit !== false };
}
// A side in its own frame: s runs along the wall (right as seen from outside), n points outwards from the grid edge. dir: +1 if cell k grows with s.
const sideOf = (c, side) => { const x = side === 'N' || side === 'S', n = x ? c.cols : c.rows, R = x ? c.hz : c.hx, dir = side === 'S' || side === 'W' ? 1 : -1; return { side, n, R, yaw: YAW[side], dir, len: n * c.cell, h: side === c.low ? Math.min(LOW, c.high) : c.high, sOf: (k) => dir * (k + 0.5 - n / 2) * c.cell }; };
const world = (w, s, y, n) => { const a = w.yaw, z = w.R + n; return [s * Math.cos(a) + z * Math.sin(a), y, -s * Math.sin(a) + z * Math.cos(a)]; };
const runs = (w, doors) => { const gaps = doors.map((d) => d.k), out = []; let a = 0; for (let k = 0; k <= w.n; k++) if (k === w.n || gaps.includes(k)) { if (k > a) out.push([a, k]); a = k + 1; } return out; };

// wave scroll of the carved frieze: jade on plum between cream edges. One wave per metre.
const frieze = () => paint('pz_frieze', 256, 112, [1, BAND], (g, w, h) => {
  g.fillStyle = '#9440b4'; g.fillRect(0, 0, w, h); const wave = (dy, col, lw) => { g.fillStyle = col; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round';
    for (const x of [-w, 0, w]) { g.save(); g.translate(x, dy); g.beginPath(); g.moveTo(-10, h + 20); g.lineTo(-10, 88); g.bezierCurveTo(70, 92, 78, 20, 146, 20); g.bezierCurveTo(196, 20, 206, 74, 166, 76); g.bezierCurveTo(140, 77, 138, 50, 160, 50); g.bezierCurveTo(140, 40, 116, 62, 134, 80); g.bezierCurveTo(156, 100, 220, 92, 266, 88); g.lineTo(266, h + 20); g.closePath(); g.fill(); if (lw) g.stroke(); g.restore(); } };
  wave(5, '#5d2380', 8); wave(0, '#37d891', 5); wave(12, '#8df0bd', 0); wave(18, '#37d891', 0);
  g.fillStyle = '#ffd98c'; for (const x of [28, 60]) { g.beginPath(); g.arc(x, 32 + (x > 40 ? 14 : 0), x > 40 ? 6 : 9, 0, TAU); g.fill(); }
});

export function setSolved(g, k) { const d = g.getObjectByName('exitDoor'), l = g.getObjectByName('exitLids'); if (d) { d.position.y = -sstep(0, 1, k) * 3.4; d.visible = k < 0.999; } if (l) l.scale.y = mix(1, 0.03, clamp(k * 3)); }

export default {
  id: 'pz_room', label: 'Puzzle Room', family: 'Puzzle', size: [14, 3.6, 14],
  build(opts = {}) {
    const c = read(opts), { cell, hx, hz } = c, m = new Model(), stone = stoneMat(), gloss = glossMat(), brass = brassMat(), band = M(0xffffff, { tex: frieze(), glow: 0.28 }), tones = [0xffffff, 0xfff4e2, 0xffeccf];
    // ---- floor: one soft-edged tile per cell, a small inlaid diamond wherever four tiles meet
    { const pos = [], uv = [], col = [], nor = [], K = new THREE.Color(), v = (x, y, z, nx = 0, nz = 0) => { pos.push(x, y, z); { const l = Math.hypot(nx, 1, nz); nor.push(nx / l, 1 / l, nz / l); } uv.push(x, -z); col.push(K.r, K.g, K.b); }, quad = (a, b, d, e) => { for (const p of [a, b, d, a, d, e]) v(...p); };
      for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) {
        if (c.holes.has(j * c.cols + i)) continue; const x = -hx + (i + 0.5) * cell, z = -hz + (j + 0.5) * cell, H = cell / 2;
        K.set(0xc98d6e); quad([x - H, -DEPTH, z + H], [x + H, -DEPTH, z + H], [x + H, -DEPTH, z - H], [x - H, -DEPTH, z - H]);
        const ring = (g, r) => roundPath([[-H + g, -H + g], [H - g, -H + g], [H - g, H - g], [-H + g, H - g]], r, 2).map(([a, b]) => [x + a, z - b]); const A = ring(0.028, 0.24), B = ring(0.075, 0.2), N = A.length;
        K.set((i + j) % 2 ? 0xffdc9f : 0xfff0cc); for (let k = 0; k < N; k++) { const q = (k + 1) % N; const nn = (p) => { const l = Math.hypot(p[0] - x, p[1] - z); return [(p[0] - x) / l, (p[1] - z) / l]; }, a = nn(A[k]), b = nn(A[q]); quad([A[k][0], -DEPTH, A[k][1], ...a], [A[q][0], -DEPTH, A[q][1], ...b], [B[q][0], 0, B[q][1]], [B[k][0], 0, B[k][1]]); v(x, 0, z); v(B[k][0], 0, B[k][1]); v(B[q][0], 0, B[q][1]); }
      }
      const g = new THREE.BufferGeometry(); for (const [k, l, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(l, s)); m.add(g, stone, { ao: false });
      for (let j = 1; j < c.rows; j++) for (let i = 1; i < c.cols; i++) { const q = [[-1, -1], [-1, 0], [0, -1], [0, 0]]; if (q.some(([a, b]) => c.holes.has((j + b) * c.cols + i + a))) continue; m.add(inlay([[0, -0.15], [0.15, 0], [0, 0.15], [-0.15, 0]], DEPTH - 0.002, { round: 0, bevel: 0.02 }), gloss, { p: [-hx + i * cell, -DEPTH, -hz + j * cell], r: [-Math.PI / 2, 0, 0], tone: (i + j) % 2 ? T.jade : T.plum, ao: false }); }
      if (!c.holes.size) { const u = new THREE.PlaneGeometry(2 * hx + 1, 2 * hz + 1); u.rotateX(Math.PI / 2); m.add(u, stone, { p: [0, FOOT + 0.01, 0], tone: T.sandDeep, ao: false }); } }
    // ---- walls: one toy block per cell, so the joints line up with the grid
    for (const side of Object.keys(YAW)) {
      const w = sideOf(c, side), doors = c.doors.filter((d) => d.side === side), put = (g, mat, s, y, n, o = {}) => m.add(g, mat, { ...o, p: world(w, s, y, n), r: [o.tilt || 0, w.yaw + (o.turn || 0), 0] }); let n = 0;
      for (const [a, b] of runs(w, doors)) for (let k = a; k < b; k++) wallBlock(w, put, w.sOf(k), tones[(n++ * 2 + (w.yaw > 0 ? 1 : 0)) % 3], [k === (w.dir > 0 ? a : b - 1), k === (w.dir > 0 ? b - 1 : a)]);
      for (const d of doors) d.exit ? gate(w, put, w.sOf(d.k)) : welcome(w, put, w.sOf(d.k));
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const front = { S: sz > 0, N: sz < 0, E: sx > 0, W: sx < 0 }[c.low]; column(sx * (hx + 0.46), sz * (hz + 0.46), front ? 1.45 : c.high + 0.75); }
    // two starfish that stayed when the water left
    { const w = sideOf(c, c.low), b = sideOf(c, { S: 'E', E: 'N', N: 'W', W: 'S' }[c.low]); for (const [q, s, y, n, up, r, turn] of [[w, -w.len / 2 + 0.95, w.h - 0.005, 0.3, 1, 0.24, 0.4], [b, b.len / 2 - 1.3, 0.35, 0.545, 0, 0.27, 0.2]]) { if (c.doors.some((d) => d.side === q.side && Math.abs(q.sOf(d.k) - s) < cell / 2 + 1.1)) continue; const a = q.yaw, f = inlay(emblemStar(r / 0.7), 0.05, { round: 0.06, bevel: 0.045, dome: 0.05 }); f.rotateZ(turn); m.add(f, gloss, { p: world(q, s, y, n), r: [up ? -Math.PI / 2 : 0, a, 0], tone: T.coral }); } }
    const g = m.done({ ao: 0.4, reach: 0.5 }); setSolved(g, opts.solved || !c.lock ? 1 : 0); return g;

    function wallBlock(w, put, s, tone, ends) {
      const h = w.h, L = cell, y1 = h - 0.3, y0 = y1 - BAND, tall = y0 > 0.4, lo = tall ? 0.1 : y0 - 0.06;
      // section, n across (0 = grid edge) and y up, walked round the block; a recessed channel holds the frieze on both faces
      const prof = [[0, -0.07], [0, y0 - 0.05], [0.05, y0], [0.05, y1], [0, y1 + 0.05], [0, h - 0.1], [0.08, h], [0.52, h], [0.6, h - 0.1], [0.6, y1 + 0.06], [0.5, y1], [0.5, y0], [0.55, y0 - 0.05], [0.55, -0.16], [0.64, -0.24], [0.64, FOOT]];
      const rows = [[-L / 2, 0.045, 0.7], [-L / 2 + 0.05, 0, 1], [L / 2 - 0.05, 0, 1], [L / 2, 0.045, 0.7]], pos = [], uv = [], col = [];
      const P = rows.map(([x, inn, sh]) => prof.map(([a, y], i) => [x, y > h - 0.12 ? y - inn : y, clamp(a, inn, a > 0.3 ? a - inn : 9), sh])); const per = [0]; prof.forEach((p, i) => { if (i) per.push(per[i - 1] + Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1])); });
      const v = (p, i) => { pos.push(p[0], p[1], p[2]); uv.push(p[0] + s, per[i]); col.push(p[3], p[3], p[3]); };
      for (let r = 0; r < 3; r++) for (let i = 0; i < prof.length - 1; i++) { const a = P[r][i], b = P[r + 1][i], d = P[r + 1][i + 1], e = P[r][i + 1]; v(a, i); v(d, i + 1); v(b, i); v(a, i); v(e, i + 1); v(d, i + 1); }
      const caps = THREE.ShapeUtils.triangulateShape(prof.map((p) => new THREE.Vector2(p[0], p[1])), []); // only the free ends of a run are closed
      for (const e of [0, 1]) if (ends[e]) for (const t of caps) { const P0 = P[e * 3], q = t.map((i) => P0[i]), ar = (q[1][2] - q[0][2]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][2] - q[0][2]); for (const i of (ar > 0) === (e === 0) ? [0, 1, 2] : [0, 2, 1]) v(q[i], t[i]); }
      const g = new THREE.BufferGeometry(); for (const [q, l, z] of [['position', pos, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(q, new THREE.Float32BufferAttribute(l, z)); put(smooth(g, 0.55), stone, s, 0, 0, { tone: new THREE.Color(T.cream).multiply(new THREE.Color(tone)).getHex() });
      for (const f of [1, -1]) { const q = new THREE.PlaneGeometry(L - 0.02, BAND), u = q.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * Math.round(L), u.getY(i) * BAND); put(q, band, s, (y0 + y1) / 2, f > 0 ? 0.504 : 0.046, { turn: f > 0 ? 0 : Math.PI, shade: f > 0 ? 1 : 1 }); }
    }
    function column(x, z, h) {
      m.add(carved(0.6, Math.min(LOW, c.high) - 0.06 - FOOT, 0.6, 0.04, {}, { steps: 2, bevel: 1, skip: ['y-'] }), stone, { p: [x - Math.sign(x) * 0.16, FOOT, z - Math.sign(z) * 0.16], tone: T.sand });
      m.add(carved(0.92, 0.75, 0.92, 0.09, {}, { steps: 2, bevel: 1, skip: ['y-'] }), stone, { p: [x, FOOT, z], tone: T.sand });
      m.add(lathe([[0.45, 0.22, 0], [0.45, 0.3], [0.4, 0.4, 0], [0.36, h - 0.34, 0], [0.48, h - 0.2], [0.48, h - 0.04], [0.3, h, 0]], { seg: 12, fillet: 0.03, steps: 1 }), stone, { p: [x, 0, z], tone: T.cream });
      m.add(lathe([[0.36, h - 0.54, 0], [0.41, h - 0.51, 0], [0.41, h - 0.37, 0], [0.35, h - 0.34, 0]], { seg: 12 }), gloss, { p: [x, 0, z], tone: T.plum });
      m.add(lathe([[0.31, h - 0.02, 0], [0.31, h + 0.05, 0], [0.2, h + 0.1, 0]], { seg: 12 }), brass, { p: [x, 0, z] }); m.add(ball(0.25, 12, 7), gloss, { p: [x, h + 0.27, z], tone: T.jade });
    }
    function threshold(put, s, mat, slot) { // floor of the gap (with a slot for the door to sink into) and a half-moon step outside
      for (const [n, d] of slot ? [[0.1, 0.2], [0.64, 0.24]] : [[0.38, 0.76]]) put(carved(cell - 0.04, 0.5, d, 0.03, {}, { steps: 2, bevel: 1, skip: ['y-'] }), stone, s, FOOT, n, { tone: mat });
      if (slot) put(rbox(cell - 0.04, 0.3, 0.38, 0.02, { seg: 1 }), stone, s, FOOT, 0.36, { tone: 0x9a6a8a });
      const half = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [Math.cos(a) * (cell / 2 + 0.25), -Math.sin(a) * 0.36, 0]; }); // seen from above, flat side to the wall
      put(inlay(half, 0.25, { round: 0, bevel: 0.05 }).rotateX(-Math.PI / 2), stone, s, FOOT, 0.68, { tone: T.sand });
    }
    function welcome(w, put, s) {
      threshold(put, s, T.sand, false);
      // doormat: two arrows that say come in
      const flat = { tilt: -Math.PI / 2, ao: false }; put(inlay([[-0.72, -0.2], [0.72, -0.2], [0.72, 0.2], [-0.72, 0.2]], 0.012, { round: 0.08, bevel: 0.01, steps: 1 }), gloss, s, -0.004, 0.38, { ...flat, tone: T.plum });
      for (const x of [-0.4, 0, 0.4]) put(inlay([[-0.13, -0.1], [0, -0.02], [0.13, -0.1], [0, 0.14]], 0.012, { round: 0.02, bevel: 0.008, steps: 1 }), gloss, s + x, 0.004, 0.38, { ...flat, tone: T.jadeLight });
      const h = Math.max(1.15, w.h + 0.2);
      for (const k of [-1, 1]) { const x = s + k * (cell / 2 + 0.4);
        put(carved(0.84, h - FOOT, 0.94, 0.1, {}, { steps: 2, bevel: 1 }), stone, x, FOOT, 0.45, { tone: T.cream });
        put(carved(0.9, 0.18, 0.98, 0.06, {}, { steps: 2, bevel: 1 }), brass, x, h - 0.04, 0.45);
        for (const f of [0, Math.PI]) put(shell(0.46), gloss, x, h + 0.12, 0.45, { turn: f, tone: T.jade }); }
    }
    function gate(w, put, s) {
      threshold(put, s, T.sand, true);
      const R = cell / 2, spring = 1.75, rise = 0.95, D = 0.98, N = 0.46;
      for (const k of [-1, 1]) { const x = s + k * (R + 0.35); put(carved(0.86, 0.75, D, 0.08, {}, { steps: 2, bevel: 1 }), stone, x + k * 0.06, FOOT, N, { tone: T.sand }); put(carved(0.74, spring - 0.25, D, 0.08, { 'z+': [[0.13, 0.08, 0], [0.16, 0.07, 0.02, T.plum]], 'z-': [[0.13, 0.08, 0], [0.16, 0.07, 0.02, T.plum]] }, { steps: 2, bevel: 1 }), stone, x, 0.25, N, { tone: T.cream }); }
      // toy arch blocks
      const at = (a, q) => [Math.cos(a) * (R + q), spring + Math.sin(a) * (rise + q * 0.98)]; const V = 6;
      for (let i = 0; i < V; i++) { if (i === 2 || i === 3) continue; const a0 = Math.PI * i / V, a1 = Math.PI * (i + 1) / V, am = (a0 + a1) / 2, o = [at(a0 + 0.015, 0), at(a0 + 0.015, 0.7), at(am, 0.72), at(a1 - 0.015, 0.7), at(a1 - 0.015, 0), at(am, 0)];
        for (const f of [0, Math.PI]) put(inlay(f ? o.map(([x, y]) => [-x, y]) : o, D / 2, { round: 0.05, bevel: 0.06, steps: 1 }), stone, s, 0, N, { turn: f, tone: i % 2 ? T.sand : T.cream }); }
      // the sleeping guardian is the keystone: a big domed head whose face looks into the room
      const ky = spring + rise - 0.1, Z = D / 2 + 0.03, head = [[-0.72, 0, 0.1], [0.72, 0, 0.1], [1.0, 0.36, 0.2], [0.9, 0.82, 0.25], [0.5, 1.12, 0.3], [-0.5, 1.12, 0.3], [-0.9, 0.82, 0.25], [-1.0, 0.36, 0.2]];
      for (const f of [0, Math.PI]) put(inlay(head, Z, { bevel: 0.1, steps: 2 }), stone, s, ky, N, { turn: f, tone: T.cream });
      const face = m.node('exitFace', world(w, s, ky + 0.4, N - Z)); face.rotation.y = w.yaw + Math.PI;
      guardian(m, { node: face, lidName: 'exitLids', stone, gloss, tone: 0xffe2b0, lid: 1, brow: false, lash: true });
      m.add(ball(0.12, 10, 7, 1.15, 0.9, 0.9), stone, { in: face, p: [0, 0, 0.02], tone: 0xffe2b0 }); m.add(inlay([[-0.3, 0.09], [-0.16, -0.06], [0.16, -0.06], [0.3, 0.09], [0, 0.02]], 0.03, { round: 0.04, bevel: 0.015, steps: 1 }), gloss, { in: face, p: [0, -0.23, 0], tone: T.plumDeep });
      for (const f of [0, Math.PI]) { put(inlay([[-0.76, 0.74], [0.76, 0.74], [0.62, 0.9], [0.42, 0.98], [-0.42, 0.98], [-0.62, 0.9]], 0.05, { round: 0.03, bevel: 0.025, steps: 1 }), gloss, s, ky, f ? N - Z : N + Z, { turn: f, tone: T.plum }); put(shell(0.29), gloss, s, ky + 0.7, (f ? N - Z - 0.03 : N + Z + 0.03), { turn: f, tone: T.jade }); }
      put(inlay(emblemDisc(0.3, 16), 0.05, { round: 0, bevel: 0.03 }), brass, s, ky + 0.42, N + Z); put(inlay(emblemStar(0.36), 0.05, { round: 0, bevel: 0.03 }), gloss, s, ky + 0.42, N + Z + 0.045, { tone: T.jade });
      // the door: a plum slab with the star badge, both sides
      const door = m.node('exitDoor', world(w, s, 0, 0)); const dn = m.node('slab', [0, 0, 0], door, [0, w.yaw, 0]), out = [[-R + 0.01, -0.12, 0.02], [R - 0.01, -0.12, 0.02], [R - 0.01, spring - 0.05, 0], ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (i + 1) / 10; return [Math.cos(a) * R, spring + Math.sin(a) * rise, 0]; }), [-R + 0.01, spring - 0.05, 0]];
      for (const f of [0, Math.PI]) { const z = f ? -1 : 1, q = (g, mat, x, y, d, tone) => m.add(g, mat, { in: dn, p: [x * z, y, N - 0.1 + d * z], r: [0, f, 0], tone });
        q(inlay(out, 0.11, { round: 0.02, bevel: 0.04 }), gloss, 0, 0, 0, T.plum);
        for (const x of [-0.66, 0.66]) q(inlay([[-0.1, -0.02], [0.1, -0.02], [0.1, 1.9], [-0.1, 1.9]], 0.05, { round: 0.06, bevel: 0.03 }), gloss, x * R, 0.1, 0.11, T.jade);
        q(inlay(emblemDisc(0.56), 0.07, { round: 0, bevel: 0.03 }), brass, 0, 1.2, 0.11, 0xffffff); q(inlay(emblemDisc(0.45, 20), 0.01, { round: 0, bevel: 0.005 }), gloss, 0, 1.2, 0.18, T.plumDeep); q(inlay(emblemStar(0.56), 0.05, { round: 0.05, bevel: 0.03, steps: 1 }), gloss, 0, 1.2, 0.185, 0xffd640); }
    }
    function shell(r) { // fat scallop fan, standing on y = 0
      const n = 5, o = [[r * 0.3, 0, 0.02]]; for (let i = 0; i < n; i++) for (const [t, q] of [[0, 0.88], [0.27, 1.03], [0.73, 1.03]]) { const a = mix(0.12, Math.PI - 0.12, (i + t) / n); o.push([Math.cos(a) * r * q, 0.06 + Math.sin(a) * r * q * 1.05, 0]); } o.push([-r * 0.3, 0, 0.02]); return inlay(o, 0.09, { round: 0, bevel: 0.07, dome: 0.05 });
    }
  },
  animate(g, t, opts = {}) { const c = read(opts); if (opts.solved || !c.lock) setSolved(g, 1); else setSolved(g, 0); },
  variants: [{ label: 'Exit locked', opts: {} }, { label: 'Solved, exit open', opts: { solved: true } }, { label: 'Small room, 4 x 3 cells, doors at the sides', opts: { cols: 4, rows: 3, entrance: 'W', exit: 'E' } }],
  hitbox(opts = {}) {
    const c = read(opts), out = [], { cell } = c;
    for (let j = 0; j < c.rows; j++) { let s = -1; for (let i = 0; i <= c.cols; i++) { const hole = i === c.cols || c.holes.has(j * c.cols + i); if (!hole && s < 0) s = i; if (hole && s >= 0) { out.push({ type: 'box', size: [(i - s) * cell, 0.5, cell], pos: [-c.hx + (s + i) / 2 * cell, FOOT, -c.hz + (j + 0.5) * cell], note: 'floor' }); s = -1; } } }
    for (const side of Object.keys(YAW)) {
      const w = sideOf(c, side), x = side === 'N' || side === 'S', box = (s, len, y, h, n, d, e = {}) => out.push({ type: 'box', size: x ? [len, h, d] : [d, h, len], pos: world(w, s, y, n), ...e }), doors = c.doors.filter((d) => d.side === side);
      for (const [a, b] of runs(w, doors)) box((w.sOf(a) + w.sOf(b - 1)) / 2, (b - a) * cell, FOOT, w.h - FOOT, 0.3, 0.6, { note: 'wall' });
      for (const d of doors) { const s = w.sOf(d.k); box(s, cell, FOOT, 0.5, 0.38, 0.76, { note: 'threshold' }); box(s, cell * 0.85, FOOT, 0.25, 0.86, 0.26, { note: 'step' });
        const h = d.exit ? 2.45 : Math.max(1.15, w.h + 0.2) + 0.1; for (const k of [-1, 1]) box(s + k * (cell / 2 + (d.exit ? 0.35 : 0.4)), d.exit ? 0.7 : 0.8, FOOT, h - FOOT, 0.46, 0.96, { note: 'gate post' });
        if (d.exit) { box(s, 1.9, 2.6, 1.12, 0.46, 1.0, { note: 'keystone' }); if (c.lock && !opts.solved) box(s, cell, 0, 2.65, 0.36, 0.34, { tag: 'pz_exit', note: 'door, off once solved' }); } }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const front = { S: sz > 0, N: sz < 0, E: sx > 0, W: sx < 0 }[c.low], h = front ? 1.45 : c.high + 0.75; out.push({ type: 'cylinder', size: [0.45, h - FOOT], pos: [sx * (c.hx + 0.46), FOOT, sz * (c.hz + 0.46)], note: 'column' }); }
    return out;
  },
  notes: 'A sunken temple made of toy blocks, on the same grid as before: 2 m tiles with a jade or plum diamond where four meet, and one wall block per cell so you can count along the edge. The wall on the entrance side is always low, so the high camera sees every cell. The stone face over the exit sleeps while the door is locked; when the puzzle is solved it opens its eyes and the star door sinks into the floor. Floor, walls, columns and the locked door are solid, and both doorways are a full 2 m wide.',
};

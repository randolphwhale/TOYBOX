// Puzzle Room, second round: a sunken checker courtyard with softly humped walls and one star door, exactly on the puzzle grid (src/kits/puzzle).
// The walkable floor is y = 0 and the footing reaches down to y = -0.5. Inner wall faces stand on the grid edge.
// opts (same names as the part's props): cols, rows, cell, wallHeight, entrance / exit 'N|E|S|W|none', entranceAt, exitAt, lockExit,
//   holes (Set or array of cell indices without floor), solved. The entrance side is always the low one, because the camera looks in over it.
// Node: exitDoor (sinks: position.y 0 to -3.4, then hide). setSolved(group, k) with k 0..1 poses it.
import { THREE, Model, extrude, lathe, smooth, clamp, sstep } from '../worldkit.js';
import { GRAPE } from './_plain.js';
import { paintAll, star, CREAM } from './_p_puzzle.js';

const FOOT = -0.5, LOW = 1.0, HUMP = 0.24, OPEN_H = 2.55;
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
// leaves out what nobody can see: the underside of a wall and the ends inside the corner posts
const open = (g, x0, x1) => { const p = g.attributes.position, keep = [], all = (i, f) => f(i) && f(i + 1) && f(i + 2); for (let i = 0; i < p.count; i += 3) if (!all(i, (k) => p.getY(k) < FOOT + 0.01) && !all(i, (k) => p.getX(k) < x0 + 0.14) && !all(i, (k) => p.getX(k) > x1 - 0.14)) keep.push(i, i + 1, i + 2); g.setIndex(keep); return g; };
const world = (w, s, y, n) => { const a = w.yaw, z = w.R + n; return [s * Math.cos(a) + z * Math.sin(a), y, -s * Math.sin(a) + z * Math.cos(a)]; };
const runs = (w, doors) => { const gaps = doors.map((d) => d.k), out = []; let a = 0; for (let k = 0; k <= w.n; k++) if (k === w.n || gaps.includes(k)) { if (k > a) out.push([a, k]); a = k + 1; } return out; };

export function setSolved(g, k) { const d = g.getObjectByName('exitDoor'); if (d) { d.position.y = -sstep(0, 1, k) * 3.4; d.visible = k < 0.999; } }

export default {
  id: 'pz_room', label: 'Puzzle Room', family: 'Puzzle', size: [14, 3.6, 14],
  build(opts = {}) {
    const c = read(opts), { cell, hx, hz } = c, m = new Model(), P = paintAll();
    // floor: one broad flat tile per cell in two warm tones
    for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) if (!c.holes.has(j * c.cols + i)) m.add(new THREE.PlaneGeometry(cell, cell).rotateX(-Math.PI / 2), P, { p: [-hx + (i + 0.5) * cell, 0, -hz + (j + 0.5) * cell], tone: (i + j) % 2 ? CREAM : 0xffc87c, ao: false });
    if (!c.holes.size) m.add(new THREE.PlaneGeometry(2 * hx + 1, 2 * hz + 1).rotateX(Math.PI / 2), P, { p: [0, FOOT + 0.01, 0], tone: 0xe0a060, ao: false });
    // walls: one gentle hump per cell, so the grid can be counted along the edge
    for (const side of Object.keys(YAW)) {
      const w = sideOf(c, side), doors = c.doors.filter((d) => d.side === side);
      for (const [a, b] of runs(w, doors)) {
        const s0 = Math.min(w.sOf(a), w.sOf(b - 1)) - cell / 2, s1 = s0 + (b - a) * cell, e0 = s0 < -w.len / 2 + 0.01 ? 0.3 : 0, e1 = s1 > w.len / 2 - 0.01 ? 0.3 : 0, top = []; // ends run on into the corner posts
        for (let k = b - a - 1; k >= 0; k--) for (const q of [1, 0.7, 0.3]) top.push([s0 + (k + q) * cell, w.h - HUMP * (2 * q - 1) ** 2, 0]);
        top.push([s0, w.h - HUMP, 0]); if (e1) top.unshift([s1 + e1, w.h - HUMP, 0]); else top[0][2] = 0.15; if (e0) top.push([s0 - e0, w.h - HUMP, 0]); else top[top.length - 1][2] = 0.15;
        m.add(open(extrude([[s0 - e0, FOOT, 0], [s1 + e1, FOOT, 0], ...top], 0.6, { bevel: 0.13, steps: 1, bseg: 1 }), e0 ? s0 - e0 : -99, e1 ? s1 + e1 : 99), P, { p: world(w, 0, 0, 0.3), r: [0, w.yaw, 0], tone: 0xffe6b8, shade: (x, y) => 0.86 + 0.14 * sstep(0, w.h, y) });
      }
      for (const d of doors) {
        const s = w.sOf(d.k), at = world(w, s, 0, 0.36); m.add(new THREE.BoxGeometry(cell, 0.5, 0.78).translate(0, 0.25, 0), P, { p: [at[0], FOOT, at[2]], r: [0, w.yaw, 0], tone: 0xffcf8a });
        if (d.exit) gate(w, s);
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const front = { S: sz > 0, N: sz < 0, E: sx > 0, W: sx < 0 }[c.low], h = front ? 1.45 : c.high + 0.75;
      m.add(lathe([[0.54, FOOT], [0.42, h - 0.6], [0.54, h - 0.42], [0.46, h - 0.12], [0, h]], { seg: 8, fillet: 0, cos: 0 }), P, { p: [sx * (hx + 0.46), 0, sz * (hz + 0.46)], tone: GRAPE }); }
    const g = m.done({ ao: 0.35, reach: 0.5 }); setSolved(g, opts.solved || !c.lock ? 1 : 0); return g;

    function gate(w, s) { // a bowed grape arch and the star door; the opening is one full cell wide
      const R = cell / 2, F = 0.5, arc = (half, y, r) => Array.from({ length: 5 }, (_, i) => { const x = -1 + i / 2; return [x * half, y - 0.25 * x * x, i % 4 ? 0 : r]; }), p = world(w, s, 0, 0.46);
      m.add(open(smooth(extrude([[-R - F, FOOT, 0], [-R, FOOT, 0], ...arc(R, OPEN_H, 0.12), [R, FOOT, 0], [R + F, FOOT, 0], ...arc(R + F - 0.05, OPEN_H + F, 0.35).reverse()], 0.96, { bevel: 0.13, steps: 1, bseg: 1 }), 0.5), -99, 99), P, { p, r: [0, w.yaw, 0], tone: GRAPE });
      const dn = m.node('slab', [0, 0, 0], m.node('exitDoor', world(w, s, 0, 0.36)), [0, w.yaw, 0]);
      m.add(new THREE.BoxGeometry(cell - 0.04, OPEN_H - 0.02, 0.3).translate(0, OPEN_H / 2 - 0.01, 0), P, { in: dn, tone: 0x18b8ae, shade: (x, y) => 0.84 + 0.16 * sstep(0, 1.6, y) });
      m.add(star(0.62, 0.16).rotateX(Math.PI / 2), P, { in: dn, p: [0, 1.25, -0.12], r: [0, Math.PI, 0], tone: 0xffc824 }); // looks into the room
    }
  },
  animate(g, t, opts = {}) { const c = read(opts); if (opts.solved || !c.lock) setSolved(g, 1); else setSolved(g, 0); },
  variants: [{ label: 'Exit locked', opts: {} }, { label: 'Solved, exit open', opts: { solved: true } }, { label: 'Small room, 4 x 3 cells, doors at the sides', opts: { cols: 4, rows: 3, entrance: 'W', exit: 'E' } }],
  hitbox(opts = {}) {
    const c = read(opts), out = [], { cell } = c;
    for (let j = 0; j < c.rows; j++) { let s = -1; for (let i = 0; i <= c.cols; i++) { const hole = i === c.cols || c.holes.has(j * c.cols + i); if (!hole && s < 0) s = i; if (hole && s >= 0) { out.push({ type: 'box', size: [(i - s) * cell, 0.5, cell], pos: [-c.hx + (s + i) / 2 * cell, FOOT, -c.hz + (j + 0.5) * cell], note: 'floor' }); s = -1; } } }
    for (const side of Object.keys(YAW)) {
      const w = sideOf(c, side), x = side === 'N' || side === 'S', box = (s, len, y, h, n, d, e = {}) => out.push({ type: 'box', size: x ? [len, h, d] : [d, h, len], pos: world(w, s, y, n), ...e }), doors = c.doors.filter((d) => d.side === side);
      for (const [a, b] of runs(w, doors)) box((w.sOf(a) + w.sOf(b - 1)) / 2, (b - a) * cell, FOOT, w.h - 0.08 - FOOT, 0.3, 0.6, { note: 'wall' });
      for (const d of doors) { const s = w.sOf(d.k); box(s, cell, FOOT, 0.5, 0.36, 0.78, { note: 'threshold' }); if (!d.exit) continue;
        for (const k of [-1, 1]) box(s + k * (cell / 2 + 0.25), 0.5, FOOT, OPEN_H + 0.6, 0.46, 0.96, { note: 'side of the exit arch' });
        box(s, cell + 1, OPEN_H - 0.05, 0.5, 0.46, 0.96, { note: 'top of the exit arch' }); if (c.lock && !opts.solved) box(s, cell, 0, OPEN_H, 0.36, 0.3, { tag: 'pz_exit', note: 'door, off once solved' }); }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const front = { S: sz > 0, N: sz < 0, E: sx > 0, W: sx < 0 }[c.low], h = front ? 1.45 : c.high + 0.75; out.push({ type: 'cylinder', size: [0.5, h - FOOT], pos: [sx * (c.hx + 0.46), FOOT, sz * (c.hz + 0.46)], note: 'column' }); }
    return out;
  },
  notes: 'A sunken checker floor with thick cream walls. Every tile and every hump of the wall is one 2 m cell, so the grid can be counted at a glance. The wall on the entrance side is always low, so the high camera sees every cell. The star door in the purple arch sinks into the floor when the puzzle is solved.',
};

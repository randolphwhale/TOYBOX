// Second round, plain: an open toy house. One smooth ribbon of wall that swoops down to a low front, one fat white rail along its top, a doorway.
// opts: size [w, h, d] (h = wall height above the floor), door 'front|back|left|right|none', cutaway, wall, floor (finish ids), windows, outside (colour name), curtain (doormat colour).
// The wallpaper and floor meshes carry userData.fin = 'wall' | 'floor': set their .material = finish(id) to redecorate without rebuilding.
import { THREE, Model, V3, skinGrid, extrude, lathe, rectPts, clamp, sstep, spread, TAU } from '../worldkit.js';
import { plain, shine, WHITE } from './_plain.js';
import { finish, finishInfo } from './_p_home.js';
const T = 0.2, FLOOR = 0.2, LOW = 0.7, DW = 1.4, DH = 2.2, G = DW / 2 + 0.2, RC = 0.35, RAIL = 0.15;
const OUT = { rose: [0xff8f8f, 0x4a6fd8], butter: [0xffd45c, 0xf0464f], sky: [0x7fbcff, 0xffc824], mint: [0x7fdca0, 0xf0464f], lilac: [0xb795f0, 0xffc824] }, PANE = 0xbfe9ff;
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), num = (v, d, a, b) => (Number.isFinite(+v) && v != null ? clamp(+v, a, b) : d);
function read(o = {}) {
  const s = o.size || [], W = num(o.w ?? s[0], 8, 4, 24), H = num(o.h ?? s[1], 3, 2.4, 8), D = num(o.d ?? s[2], 6, 4, 24), wall = o.wall || 'wall_clover';
  return { W, H, D, door: o.door || 'front', cut: o.cutaway !== false, wall, floor: o.floor || 'floor_pine', windows: o.windows !== false, outside: OUT[o.outside] || OUT.rose, cloth: o.curtain ?? finishInfo(wall).curtain, rx: Math.min(2, D * 0.36, o.door === 'left' || o.door === 'right' ? D / 2 - T / 2 - RC * 0.5 - G - 0.15 : 9) };
}
// the four sides as seen from above: middle of the wall, the way we walk along it, the way out, its length
const SIDES = (c) => [['front', 0, c.D / 2 - T / 2, 1, 0, c.W], ['right', c.W / 2 - T / 2, 0, 0, -1, c.D], ['back', 0, -c.D / 2 + T / 2, -1, 0, c.W], ['left', -c.W / 2 + T / 2, 0, 0, 1, c.D]].map(([side, x, z, dx, dz, len]) => ({ side, x, z, dx, dz, nx: -dz, nz: dx, e: len / 2 - T / 2, yaw: Math.atan2(-dz, dx) }));
const height = (c, z) => (c.cut ? c.H - (c.H - LOW) * sstep(0, 1, (z - (c.D / 2 - T / 2 - RC * 0.5 - c.rx)) / c.rx) : c.H); // height of the wall top above the floor
// every post of the ribbon: x, z, way out, length walked, lower edge and top edge
function ribbon(c) {
  const P = [], put = (x, z, nx, nz, lo = 0) => { const q = P[P.length - 1]; P.push({ x, z, nx, nz, lo, hi: height(c, z), u: q ? q.u + Math.hypot(x - q.x, z - q.z) : 0 }); };
  for (const s of SIDES(c)) {
    const cuts = new Set([-s.e + RC, s.e - RC]), hole = c.door === s.side; if (s.side === 'front') cuts.add(0);
    if (c.cut && s.dz) for (let i = 0; i <= 6; i++) { const z = c.D / 2 - T / 2 - RC * 0.5 - c.rx * (i / 6), k = z * s.dz; if (k > -s.e + RC && k < s.e - RC) cuts.add(k); }
    const at = (k, lo) => put(s.x + s.dx * k, s.z + s.dz * k, s.nx, s.nz, lo), top = height(c, s.z) > DH ? DH + 0.12 : 99, L = [...cuts].filter((k) => !hole || Math.abs(k) > G).map((k) => [k, 0]); if (hole) L.push([-G, 0], [-G + 1e-4, top], [G - 1e-4, top], [G, 0]); if (hole && s.side === 'front') L.push([0, top]);
    for (const [k, lo] of L.sort((a, b) => a[0] - b[0])) at(k, lo);
    for (let i = 1; i < 3; i++) { const a = i / 3 * TAU / 4, C = s.e - RC, nx = s.nx * Math.cos(a) + s.dx * Math.sin(a), nz = s.nz * Math.cos(a) + s.dz * Math.sin(a); put(s.x + s.dx * C - s.nx * RC + nx * RC, s.z + s.dz * C - s.nz * RC + nz * RC, nx, nz); }
  }
  const k = P.findIndex((p) => p.x > -1e-6 && p.lo !== 0 && c.door === 'front' || (Math.abs(p.x) < 1e-6 && p.nz > 0.9)), R = [...P.slice(k), ...P.slice(0, k)]; R.push({ ...R[0] }); // start in the middle of the front
  R.forEach((p, i) => { const q = R[i - 1]; p.u = i ? q.u + Math.hypot(p.x - q.x, p.z - q.z) : 0; }); return R;
}
function strip(P, off, base) { // one face of the ribbon
  const pos = [], nor = [], uv = [], v = (p, y) => { const o = Math.sign(off); pos.push(p.x + p.nx * off, FLOOR + y, p.z + p.nz * off); nor.push(p.nx * o, 0, p.nz * o); uv.push(-p.u * o, y); };
  for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], la = Math.max(base, a.lo || base), lb = Math.max(base, b.lo || base); if (a.lo !== b.lo || la >= a.hi) continue; for (const [p, y] of off > 0 ? [[a, la], [b, lb], [b, b.hi], [a, la], [b, b.hi], [a, a.hi]] : [[a, la], [b, b.hi], [b, lb], [a, la], [a, a.hi], [b, b.hi]]) v(p, y); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
function rail(P, closed) { // a fat round bar along the top
  const pts = P.filter((p, i) => !i || Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z) > 1e-3), n = pts.length - 1;
  const at = pts.map((p) => V3(p.x, FLOOR + p.hi, p.z)), g = (i) => { const a = at[i > 0 ? i - 1 : closed ? n - 1 : 0], b = at[i < n ? i + 1 : closed ? 1 : n], t = b.clone().sub(a).normalize(), o = V3(pts[i].nx, 0, pts[i].nz); return [o, V3().crossVectors(t, o).multiplyScalar(-1).normalize()]; };
  return skinGrid(6, n, (u, v) => { const i = Math.round(v * n), [o, up] = g(i), a = u * TAU; return at[i].clone().addScaledVector(o, Math.sin(a) * (RAIL + 0.02)).addScaledVector(up, Math.cos(a) * RAIL); }, { capA: !closed, capB: !closed });
}
const holesOf = (c, s) => { // window places along one wall
  if (!c.windows || (s.side === 'front' && c.cut)) return []; const door = c.door === s.side, out = [];
  let a = -s.e + 0.3, b = s.e - 0.3; if (c.cut && s.dz) { const e = s.e - c.rx * 0.62; s.dz > 0 ? b = e : a = -e; }
  for (const [p, q] of door ? [[a, -G - 0.1], [G + 0.1, b]] : [[a, b]]) if (q - p > 1.9) for (const { x } of spread(q - p, 5)) out.push((p + q) / 2 + x); return out;
};
export default {
  id: 'home_room', label: 'Room', family: 'Furniture', size: [8, 3, 6],
  build(opts = {}) {
    const c = read(opts), { W, D, H } = c, m = new Model(), toy = shine(WHITE, { glow: 0 }), paper = finish(c.wall), boards = finish(c.floor), [skin, accent] = c.outside, P = ribbon(c), lowDoor = c.door === 'front' && c.cut, o = { ao: false };
    m.add(strip(P, -T / 2, 0), paper, { ...o, shade: (x, y) => 0.86 + 0.14 * sstep(FLOOR, FLOOR + 1.6, y) });
    m.add(strip(P, T / 2, -FLOOR), plain(skin), { ...o, shade: (x, y) => 0.84 + 0.18 * sstep(0, 1.2, y) });
    const f = new THREE.PlaneGeometry(W - T - 0.1, D - T - 0.1).rotateX(-Math.PI / 2), u = f.attributes.uv, q = f.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i), -q.getZ(i)); m.add(f, boards, { ...o, p: [0, FLOOR, 0] });
    m.add(rail(lowDoor ? P.filter((p) => p.lo < 9) : P, !lowDoor), toy, { ...o, tone: 0xfffaf0, shade: (x, y, z, nx, ny) => 0.88 + 0.12 * ny });
    for (const s of SIDES(c)) {
      const put = (g, k, y, n, tone, e = {}) => m.add(g, toy, { ...o, p: [s.x + s.dx * k + s.nx * n, y, s.z + s.dz * k + s.nz * n], r: [0, s.yaw, 0], tone, ...e });
      for (const k of holesOf(c, s)) { const w = 1.5, h = Math.min(1.5, H - 1.2), y = FLOOR + 0.75; // one fat arched frame with a cross, and a pane on both faces of the wall
        const arch = (q) => { const a = w / 2 - q, y0 = q, r = 0.42; return [[-a, y0, 0], [a, y0, 0], ...[0, 1, 2, 3, 4].map((i) => [Math.cos(i * TAU / 8) * a, h - q - r + Math.sin(i * TAU / 8) * r, 0])]; };
        put(extrude(arch(0), 0.36, { bevel: 0.05, round: 0, bseg: 1, holes: [arch(0.18)] }), k, y, 0, 0xfffaf0); put(extrude(arch(0.12), T + 0.04, { bevel: 0, round: 0 }), k, y, 0, PANE);
        put(box(0.12, h - 0.2, T + 0.12), k, y + h / 2, 0, 0xfffaf0); put(box(w - 0.2, 0.12, T + 0.12), k, y + h * 0.46, 0, 0xfffaf0); }
      if (c.door !== s.side) continue;
      if (lowDoor) for (const e of [-1, 1]) put(lathe([[0.22, 0], [0.17, 0.2], [0.17, 0.98], [0.25, 1.09], [0.23, 1.23], [0.13, 1.33], [0, 1.36]], { seg: 9, fillet: 0, steps: 1, cos: 0.2 }), e * G, 0, 0, accent);
      else { const a = DW / 2, t = Math.min(0.3, H - DH + 0.1); put(extrude([[-a - 0.3, 0, 0], [-a, 0, 0], [-a, DH, 0.1], [a, DH, 0.1], [a, 0, 0], [a + 0.3, 0, 0], [a + 0.3, DH + t, 0.25], [-a - 0.3, DH + t, 0.25]], 0.42, { bevel: 0.06, steps: 2, bseg: 1 }), 0, FLOOR, 0, accent); }
      put(box(DW + (lowDoor ? 0.3 : 0.54), FLOOR + 0.015, 0.4), 0, (FLOOR + 0.015) / 2, 0, accent); // the step
      put(extrude(rectPts(1.3, 0.8), 0.08, { bevel: 0.03, round: 0.12, steps: 1, bseg: 1 }).rotateX(-TAU / 4), 0, FLOOR + 0.03, -0.75, c.cloth); // doormat
    }
    const g = m.done({ ao: 0 });
    g.traverse((x) => { if (x.isMesh) x.userData.fin = x.material === paper ? 'wall' : x.material === boards ? 'floor' : undefined; });
    g.userData.roomInner = { W: W - 2 * T, D: D - 2 * T, H, floorY: FLOOR }; return g;
  },
  variants: [
    { label: 'Daisy paper and pine', opts: {} },
    { label: 'Candy stripe and whitewash', opts: { wall: 'wall_stripe', floor: 'floor_white', outside: 'mint' } },
    { label: 'Starry night and blue carpet', opts: { wall: 'wall_star', floor: 'floor_carpet_blue', outside: 'butter' } },
    { label: 'Small, 4 x 4 m, four full walls, door at the side', opts: { size: [4, 2.6, 4], door: 'right', cutaway: false, wall: 'wall_cream', floor: 'floor_tile', outside: 'lilac' } },
    { label: 'Big hall, 14 x 9 m', opts: { size: [14, 3.6, 9], wall: 'wall_sky', floor: 'floor_checker', outside: 'sky' } },
  ],
  hitbox(opts = {}) {
    const c = read(opts), out = [{ type: 'box', size: [c.W, FLOOR, c.D], pos: [0, 0, 0], note: 'floor, stand on it' }];
    for (const s of SIDES(c)) {
      const add = (a, b, y0, y1, note = 'wall') => { if (b - a > 0.02 && y1 - y0 > 0.02) out.push({ type: 'box', size: s.dx ? [b - a, y1 - y0, T] : [T, y1 - y0, b - a], pos: [s.x + s.dx * (a + b) / 2, y0, s.z + s.dz * (a + b) / 2], note }); };
      const cuts = [-s.e - T / 2, s.e + T / 2]; if (c.door === s.side) cuts.push(-DW / 2, DW / 2); if (c.cut && s.dz) for (const k of [0.3, 0.5, 0.7]) cuts.push(s.dz * (c.D / 2 - T / 2 - RC * 0.5 - c.rx * (1 - k))); cuts.sort((a, b) => a - b); // the swoop goes down in three steps
      for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2, top = FLOOR + RAIL * 0.8 + (s.dz && c.cut && b - a > 1 && mid * s.dz < c.D / 2 - c.rx ? c.H : height(c, s.dz ? clamp(s.dz * mid, -s.e, s.e) : s.z)), hole = c.door === s.side && Math.abs(mid) < DW / 2; if (!hole) add(a, b, FLOOR, top); else if (height(c, s.z) > DH) add(a, b, FLOOR + DH, top, 'above the door'); }
      if (c.door === s.side && c.cut && s.side === 'front') for (const e of [-1, 1]) out.push({ type: 'cylinder', size: [0.19, 1.34], pos: [e * G, 0, s.z], note: 'gate post' });
    }
    return out;
  },
  notes: 'An open toy house: one smooth wall that swoops down to a low front, with a fat white rail along the top, so you can always see in. All 30 wallpapers and 30 floors are still there, now as calm colours with at most one simple pattern. Walls are solid and the doorway is a real gap, 1.4 m wide.',
};

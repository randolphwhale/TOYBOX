// Wooden crate, design B: a classic platformer crate with one broad diagonal per side. One mesh, one 128 px painted texture, one draw call.
import * as K from '../kit.js';
const { V3, mix } = K;
const H = 0.45, R = 0.08, O = H - R, I = 0.31, S = 0.03, DEEP = 0.036, W = 0.15; // half size, edge radius, flat part, frame opening, lip slope, recess, brace width
const ARC = R * Math.PI / 4, PX = 128 / 0.9;                                     // one grain size everywhere: 142 pixels a metre
const SA = [0, 19], SB = [19, 41], BOARDS = 41;                                  // rows of the texture: frame strip, brace strip, boards
const FRAME = '#b0783e', BOARD = '#dea75f', DARK = '#6b3a17', LIGHT = '#ffdf9c';

// ---------- the painted wood
function paintWood(g) {
  const r = K.rng(12);
  // long soft strokes that follow the board, x along it, y across it
  const grain = (len, y0, h, n, k = 1) => {
    for (let i = 0; i < n; i++) {
      const y = y0 + h * (i + 0.5 + (r() - 0.5) * 0.5) / n, a = -14 + r() * len * 0.4, b = a + len * (0.65 + r() * 0.5), w = (r() - 0.5) * 2.5, c = i % 2 ? LIGHT : DARK;
      for (const [lw, al] of [[4.6, 0.06], [3, 0.08], [1.6, 0.08]]) K.poly(g, [[a, y], [mix(a, b, 0.4), y + w - lw, b, y], [mix(a, b, 0.6), y + w + lw, a, y]], K.hex(c, al * k)); // a long lens, so both ends fade to a point
    }
  };
  const band = (y, h, c) => { g.save(); g.beginPath(); g.rect(0, y, 128, h); g.clip(); g.fillStyle = c; g.fillRect(0, y, 128, h); };
  g.lineCap = 'round';
  // frame: row 0 is the inner lip, the last row the cube's edge. A mitre is painted across each end
  band(SA[0], SA[1], FRAME); grain(128, 1, 17, 3);
  g.fillStyle = K.hex(LIGHT, 0.22); g.fillRect(0, 0, 128, 1.5); g.fillStyle = K.hex(LIGHT, 0.12); g.fillRect(0, 13, 128, 6);
  for (const s of [-1, 1]) {
    const at = (d, o = 0) => [64 + s * ((I + d) * PX + o), d * PX];
    K.line(g, [at(-0.02), at(0.16)], K.hex(DARK, 0.16), 5); K.line(g, [at(-0.02), at(0.16)], K.hex(DARK, 0.5), 1.6); K.line(g, [at(-0.02, -2), at(0.16, -2)], K.hex(LIGHT, 0.12), 1.4);
  }
  g.restore();
  band(SB[0], SB[1] - SB[0], K.hex(FRAME)); grain(128, SB[0] + 1, 20, 4); g.fillStyle = K.hex(LIGHT, 0.22); g.fillRect(0, SB[0], 128, 1.5); g.fillRect(0, SB[1] - 1.5, 128, 1.5);
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const tip = 64 + s * I * Math.SQRT2 * PX, m = (SB[0] + SB[1]) / 2, L = [[tip, m], [tip - s * 14, m + e * 14]]; K.line(g, L, K.hex(DARK, 0.16), 5); K.line(g, L, K.hex(DARK, 0.5), 2); } // where it butts against the frame
  g.restore();
  // three broad boards, lying on their side in the texture
  band(BOARDS, 128 - BOARDS, BOARD);
  const c = BOARDS + 43.5, bw = 27;
  for (let i = -1; i <= 1; i++) { const y = c + i * bw - bw / 2; g.fillStyle = K.hex(i === 0 ? LIGHT : DARK, i === 0 ? 0.12 : i > 0 ? 0.06 : 0); g.fillRect(0, y, 128, bw); grain(100, y + 2, bw - 4, 5); }
  for (const s of [-0.5, 0.5]) { const y = c + s * bw; K.line(g, [[-4, y], [132, y]], K.hex(DARK, 0.2), 5); K.line(g, [[-4, y], [132, y]], K.hex(DARK, 0.6), 1.8); K.line(g, [[-4, y + 2], [132, y + 2]], K.hex(LIGHT, 0.4), 1.1); }
  g.restore();
}
const uv = (x, y) => [x / 128, 1 - y / 128];

// ---------- the shape: polygons are given round their rim and turned to face `out`. A corner is { p, n, t: [u, v], c: brightness }
function crateGeo() {
  const P = [], N = [], T = [], C = [], v = V3(), w = V3();
  const face = (q, out) => {
    const ccw = v.copy(q[1].p).sub(q[0].p).cross(w.copy(q[2].p).sub(q[0].p)).dot(out) > 0;
    for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { const o = q[k], c = o.c ?? 1; P.push(o.p.x, o.p.y + H, o.p.z); N.push(o.n.x, o.n.y, o.n.z); T.push(...o.t); C.push(c, c * mix(0.8, 1, c), c * mix(0.6, 1, c)); }
  };
  const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (a) => a.clone().negate();
  [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]].forEach(([n, a, b], f) => {
    const side = f < 4, bottom = f === 5, at = (x, y, d) => V3(0, 0, 0).addScaledVector(a, x).addScaledVector(b, y).addScaledVector(n, d);
    // frame: four sides, each [along, outward]. d = distance outward from the opening
    for (let k = 0; k < 4; k++) {
      const c = Math.round(Math.cos(k * Math.PI / 2)), s = Math.round(Math.sin(k * Math.PI / 2)), xy = (u, d) => [u * c - d * s, u * s + d * c];
      const t = (u, d) => uv(64 + u * PX, SA[0] + (d - I) * PX), flat = (u, d) => ({ p: at(...xy(u, d), H), n, t: t(u, d) });
      const e = side ? I - W * Math.SQRT1_2 : null, mid = !side ? [] : k % 2 ? [[-e, I]] : [[e, I]]; // where the brace runs into this side
      const inner = [flat(I, I), ...mid.map((q) => flat(...q)), flat(-I, I)];
      if (!mid.length) face([flat(-O, O), flat(O, O), ...inner], n);
      else { face([flat(O, O), inner[0], inner[1]], n); face([flat(O, O), inner[1], flat(-O, O)], n); face([flat(-O, O), inner[1], inner[2]], n); }
      // rounded edge: this face owns it up to 45 degrees. i, j = steps round the corner, along and outward
      const rim = (sg, i, j) => { const [dx, dy] = xy(sg * Math.tan(i * Math.PI / 8), Math.tan(j * Math.PI / 8)), m = at(dx, dy, 1).normalize(), [cx, cy] = xy(sg * O, O); return { p: at(cx, cy, O).addScaledVector(m, R), n: m, t: t(sg * (O + i * ARC / 2), O + j * ARC / 2) }; };
      for (let j = 0; j < 2; j++) {
        const o = at(...xy(0, 1), 1);
        face([rim(-1, 0, j), rim(1, 0, j), rim(1, 0, j + 1), rim(-1, 0, j + 1)], o);
        for (const sg of [-1, 1]) for (let i = 0; i <= j; i++) face(i === j ? [rim(sg, i, j), rim(sg, i, j + 1), rim(sg, i + 1, j + 1)] : [rim(sg, i, j), rim(sg, i + 1, j), rim(sg, i + 1, j + 1), rim(sg, i, j + 1)], o);
      }
    }
    const boards = (x, y) => (side ? uv(64 + y * PX, BOARDS + 43.5 + (f % 2 ? -x : x) * PX) : uv(64 + x * PX, BOARDS + 43.5 + y * PX));
    if (bottom) { face([[-I, -I], [I, -I], [I, I], [-I, I]].map(([x, y]) => ({ p: at(x, y, H), n, t: boards(x, y), c: 0.85 })), n); return; }
    // openings: one square on the lid, two triangles beside the brace on a side
    const bt = (x, y) => uv(64 + (x + y) * Math.SQRT1_2 * PX, (SB[0] + SB[1]) / 2 + (y - x) * Math.SQRT1_2 * PX);
    const e = I - W * Math.SQRT1_2;
    if (side) face([[-I, -I], [-e, -I], [I, e], [I, I], [e, I], [-I, -e]].map(([x, y]) => ({ p: at(x, y, H), n, t: bt(x, y) })), n);
    for (const hole of side ? [[[-I, -e], [e, I], [-I, I]], [[-e, -I], [I, -I], [I, e]]] : [[[-I, -I], [I, -I], [I, I], [-I, I]]]) {
      const inset = (d) => hole.map((q, i) => { // move every wall inwards by d (corners run anticlockwise)
        const l = hole.length, p0 = hole[(i + l - 1) % l], p1 = hole[(i + 1) % l], g = (A, B) => { const x = B[0] - A[0], y = B[1] - A[1], m = Math.hypot(x, y); return [-y / m, x / m]; };
        const a1 = g(p0, q), b1 = g(q, p1), k = d / (1 + a1[0] * b1[0] + a1[1] * b1[1]); return [q[0] + (a1[0] + b1[0]) * k, q[1] + (a1[1] + b1[1]) * k];
      });
      const foot = inset(S), calm = inset(S + 0.055), fl = ([x, y], c) => ({ p: at(x, y, H - DEEP), n, t: boards(x, y), c });
      hole.forEach((q, i) => {
        const j = (i + 1) % hole.length, q1 = hole[j], dx = q1[0] - q[0], dy = q1[1] - q[1], m = Math.hypot(dx, dy), nx = -dy / m, ny = dx / m, wall = at(nx * 0.85, ny * 0.85, 0.52).normalize(), soft = at(nx * 0.3, ny * 0.3, 1).normalize();
        // the wall folds the wood of its frame piece or brace over the lip
        const diag = Math.abs(dx) > 0.01 && Math.abs(dy) > 0.01, len = Math.hypot(S, DEEP), tw = ([x, y], down) => (diag ? uv(64 + (x + y) * Math.SQRT1_2 * PX, (y > x ? SB[1] - down * len * PX : SB[0] + down * len * PX)) : uv(64 + (Math.abs(dx) > 0.01 ? x : y) * PX * (I - 0.02) / I, SA[0] + down * len * PX));
        face([{ p: at(...q, H), n: soft, t: tw(q, 0) }, { p: at(...q1, H), n: soft, t: tw(q1, 0) }, { p: at(...foot[j], H - DEEP), n: wall, t: tw(foot[j], 1), c: 0.82 }, { p: at(...foot[i], H - DEEP), n: wall, t: tw(foot[i], 1), c: 0.82 }], wall);
        face([fl(foot[i], 0.76), fl(foot[j], 0.76), fl(calm[j], 1), fl(calm[i], 1)], n);
      });
      face(calm.map((q) => fl(q, 1)), n);
    }
  });
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setAttribute('color', new F(C, 3)); return K.weld(g);
}
let GEO = null, MAT = null, CAST = null;
// the crate casts its shadow as if a tenth smaller, so the shallow recesses never get ragged shadows from their own frame
const caster = () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.9, ${H} + (position.y - ${H}) * 0.9, position.z * 0.9);`); }; m.customProgramCacheKey = () => 'crate_b_shadow'; return m; };
export function crate() {
  const M = new K.Model('crate_b'); M.joint('sway');
  MAT ??= K.mat('#ffffff', { finish: 'matte', map: K.paint(128, 128, paintWood), vertexColors: true, rim: 0, spec: 0.05, emissive: '#ffa060', glow: 0.12 });
  M.add(GEO ??= crateGeo(), MAT, 'sway', { name: 'crate' }).customDepthMaterial = CAST ??= caster(); return M;
}
function idle(g, t) { // now and then it settles
  const J = g.userData.model.rest(), u = (t % 4.2) - 2.6; if (u > 0 && u < 0.9) K.squash(J.sway, 0.05 * Math.exp(-u * 5) * Math.sin(u * 26));
}
const build = () => crate().bake();
export default {
  id: '_crate_b', label: 'Wooden Crate B', family: 'Props', old: 'base_crate',
  blurb: 'A classic platformer crate: a thick rounded frame and one broad diagonal on each side.',
  build, animate: idle, anims: ['idle'], hitbox: [{ type: 'box', size: [0.9, 0.9, 0.9], pos: [0, 0, 0], note: 'solid: stand on it, stack it' }],
  views: [{ label: 'On the ground', build, animate: idle, anims: ['idle'] }],
  notes: '0.9 m cube, origin at the bottom centre. Joint `sway` is free for a landing squash. The mesh carries a customDepthMaterial (slightly smaller shadow): keep it when swapping materials or instancing.',
};

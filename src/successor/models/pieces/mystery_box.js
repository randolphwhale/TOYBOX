// Surprise box: a chunky rounded orange cube with blue panels and one big raised "?" on each side.
// One vertex-coloured mesh with one small painted texture, one draw call. The spent box is the same mesh, dull and without the mark.
import * as K from '../kit.js';
import { makeLad } from '../lad.js';
import coin from './coin.js';
const { V3 } = K;

const H = 0.5, R = 0.15, O = H - R, N = 3;               // half size, edge radius, flat part, steps round an edge
const I = 0.335, S = 0.03, DEEP = 0.045;    // panel opening, slope of the lip, recess
const MARK_Z = H - 0.004;                                // the mark stands almost level with the frame, so the box stays a 1 m cube
const LOOK = {
  full: { hi: '#ff8a1c', lo: '#ee6412', lip: '#c44a0a', panel: '#1f92e0', mark: '#fff4d8', side: '#e6d2a4' },
  used: { hi: '#b09a86', lo: '#94806f', lip: '#75645a', panel: '#85766b' },
};

// ---------- the question mark: one even stroke, plus a square dot
const STROKE = 0.05, ARC = [184, 150, 114, 78, 42, 6, -28].map((d) => [Math.cos(d * Math.PI / 180) * 0.124, 0.108 + Math.sin(d * Math.PI / 180) * 0.118]);
const LINE = [...ARC, [0, -0.035], [0, -0.108]], DOT = [[-0.053, -0.262], [0.053, -0.262], [0.053, -0.158], [-0.053, -0.158]];
const SIDES = (() => { // the two edges of the stroke
  const dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], m = Math.hypot(x, y); return [x / m, y / m]; }, l = [], r = [];
  LINE.forEach((p, i) => { const a = dir(LINE[Math.max(0, i - 1)], LINE[Math.max(1, i)]), b = i < LINE.length - 1 ? dir(p, LINE[i + 1]) : a, k = STROKE / (1 + a[0] * b[0] + a[1] * b[1]), x = -(a[1] + b[1]) * k, y = (a[0] + b[0]) * k; l.push([p[0] + x, p[1] + y]); r.push([p[0] - x, p[1] - y]); });
  return [l, r];
})();
const OUTLINE = [...SIDES[1], ...SIDES[0].slice().reverse()];

// ---------- paint, 128 px: left half the panel with the mark's soft shade, right half the plain panel (top), a white corner for the rest
const PW = 60, WHITE = [0.5, 0.1];
const panelUV = (x, y, plain) => [(plain ? 96 : 32) / 128 + x / (2 * I) * PW / 128, 1 - (32 - y / (2 * I) * PW) / 128];
const picture = () => K.paint(128, 128, (g) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  for (const x of [0, 64]) {
    g.save(); g.beginPath(); g.rect(x, 0, 64, 64); g.clip();
    g.shadowColor = 'rgba(10,40,90,0.42)'; g.shadowBlur = 11; g.lineWidth = 8; g.strokeStyle = 'rgba(40,80,130,0.5)'; g.strokeRect(x - 1, -1, 66, 66);
    if (!x) { const k = PW / (2 * I), at = ([a, b]) => [32 + a * k, 33.5 - b * k]; g.shadowBlur = 6; for (const q of [OUTLINE, DOT]) K.poly(g, q.map(at), 'rgba(30,70,120,0.55)'); }
    g.restore();
  }
});

// ---------- shape. A corner is [point, normal, colour, uv]; every polygon is turned to face `out`
function boxGeo(C, marked) {
  const P = [], M = [], T = [], L = [], col = new K.THREE.Color(), a = V3(), b = V3();
  const face = (q, out) => { const ccw = a.copy(q[1][0]).sub(q[0][0]).cross(b.copy(q[2][0]).sub(q[0][0])).dot(out) > 0; for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { const [p, n, c, t = WHITE] = q[k]; P.push(p.x, p.y + H, p.z); M.push(n.x, n.y, n.z); T.push(...t); col.set(c); L.push(col.r, col.g, col.b); } };
  const lo = new K.THREE.Color(C.lo), hi = new K.THREE.Color(C.hi), skin = (y) => lo.clone().lerp(hi, K.sstep(-0.5, 0.35, y)), v = (p, n) => [p, n, skin(p.y)];
  const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (q) => q.clone().negate();
  // twelve round edges, eight round corners
  const arc = (p, q, i) => p.clone().multiplyScalar(Math.cos(i / N * Math.PI / 2)).addScaledVector(q, Math.sin(i / N * Math.PI / 2)).normalize();
  for (const [p, q, w] of [[X, Y, Z], [Y, Z, X], [Z, X, Y]]) for (const s of [1, -1]) for (const u of [1, -1]) for (let i = 0; i < N; i++) {
    const A = p.clone().multiplyScalar(s), B = q.clone().multiplyScalar(u), at = (j, e) => { const n = arc(A, B, j); return v(A.clone().add(B).multiplyScalar(O).addScaledVector(w, e * O).addScaledVector(n, R), n); };
    face([at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)], A.clone().add(B));
  }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    const c = V3(x, y, z), at = (i, j) => { const k = N - i - j, t = [i, j, k].map((m) => Math.sin(m / N * Math.PI / 2)), n = V3(t[0] * x, t[1] * y, t[2] * z).normalize(); return v(c.clone().multiplyScalar(O).addScaledVector(n, R), n); };
    for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) { face([at(i, j), at(i + 1, j), at(i, j + 1)], c); if (i + j < N - 1) face([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], c); }
  }
  [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]].forEach(([n, r, u], f) => {
    const at = (x, y, d) => V3().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, d), flat = (x, y) => v(at(x, y, H), n);
    const sq = [[1, 1], [-1, 1], [-1, -1], [1, -1]], outer = sq.map(([x, y]) => flat(x * O, y * O));
    if (f === 5) { face(outer, n); return; }
    const plain = f === 4 || !marked, lip = sq.map(([x, y]) => [x * I, y * I]), foot = sq.map(([x, y]) => [x * (I - S), y * (I - S)]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, w = at(-(sq[i][0] + sq[j][0]) / 2, -(sq[i][1] + sq[j][1]) / 2, 0), top = n.clone().addScaledVector(w, 0.35).normalize(), low = n.clone().multiplyScalar(0.4).add(w).normalize(), edge = (q) => { const p = at(...q, H); return [p, top, skin(p.y)]; };
      face([outer[i], flat(...lip[i]), flat(...lip[j]), outer[j]], n);
      face([edge(lip[i]), edge(lip[j]), [at(...foot[j], H - DEEP), low, C.lip], [at(...foot[i], H - DEEP), low, C.lip]], n);
    }
    face(foot.map((q) => [at(...q, H - DEEP), n, C.panel, panelUV(...q, plain)]), n);
    if (plain) return;
    const top = (q) => [at(...q, MARK_Z), n, C.mark], wall = (l) => { // smooth along the curve, crisp at the ends
      const o = l.map((q, i) => { const w = l[(i + 1) % l.length]; return at(w[1] - q[1], q[0] - w[0], 0).normalize(); }), c = l.length;
      l.forEach((q, i) => { const w = l[(i + 1) % c], join = (m) => (m.dot(o[i]) > 0.6 ? m.clone().add(o[i]).normalize() : o[i]), n0 = join(o[(i + c - 1) % c]), n1 = join(o[(i + 1) % c]); face([[at(...q, MARK_Z), n0, C.side], [at(...w, MARK_Z), n1, C.side], [at(...w, H - DEEP), n1, C.side], [at(...q, H - DEEP), n0, C.side]], o[i]); });
    };
    const [l, k] = SIDES; for (let i = 0; i < l.length - 1; i++) face([top(k[i]), top(k[i + 1]), top(l[i + 1]), top(l[i])], n);
    face(DOT.map(top), n); wall(OUTLINE); wall(DOT);
  });
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(M, 3)); g.setAttribute('uv', new F(T, 2)); g.setAttribute('color', new F(L, 3)); return K.weld(g);
}
const GEO = {}; const geo = (used) => (used ? (GEO.used ??= boxGeo(LOOK.used, false)) : (GEO.full ??= boxGeo(LOOK.full, true)));
let MAT = null, CAST = null;
// it casts its shadow as if a little smaller, so the panels never get ragged shadows from their own frame
const caster = () => { const m = new K.THREE.MeshDepthMaterial({ depthPacking: K.THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * 0.8, ${H} + (position.y - ${H}) * 0.86, position.z * 0.8);`); }; m.customProgramCacheKey = () => 'mystery_box_shadow'; return m; };

export function build(o = {}) {
  const M = new K.Model('mystery_box'), body = M.joint('body');
  MAT ??= K.mat('#ffffff', { finish: 'satin', map: picture(), vertexColors: true, spec: 0.2, sharp: 26, env: 0.03, rim: 0.05, emissive: '#a08878', glow: 0.09 });
  M.box = M.add(geo(o.used), MAT, body, { name: 'box' }); M.box.customDepthMaterial = CAST ??= caster();
  M.joint('placeholder', M.joint('stage', body, [0, 0.2, 0]), [0, 0.15, 0]); // empty: the game's own prize holders
  M.used = !!o.used; return M.bake();
}

const LOOP = 2.4, HIT_AT = 0.3, UP = 0.3; // seconds in one loop of `hit`, when the bump lands, how high it jumps
export function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), h = t % LOOP - HIT_AT, hit = anim === 'hit';
  M.box.geometry = geo(M.used || (hit && h > 0.13));
  if (!hit) { if (!M.used) K.squash(J.body, Math.sin(t * 2) * 0.008); return; }
  if (h < 0) return;
  const k = M.used ? 0.25 : 1, u = h / 0.3; // a spent box only nudges
  if (u < 1) { J.body.position.y = Math.sin(u * Math.PI) * UP * k; K.squash(J.body, (0.24 * Math.exp(-(((h - 0.03) / 0.035) ** 2)) - 0.12 * Math.sin(u * Math.PI)) * k); }
  else K.squash(J.body, 0.16 * K.jelly(h - 0.3, 3.6, 8) * k);
}

// ---------- in use: Lad jumps, his bobble bumps the box, a coin pops out
const HANG = 3.3, REACH = 0.36; // REACH: what his own jump lacks to touch the box
function buildUse() {
  const g = new K.THREE.Group(), lad = makeLad(), box = build(), prize = coin.build(); box.position.y = HANG; g.add(lad.root, box, prize); lad.pose(0, 'stand', 10); prize.position.y = HANG + 1.2; prize.visible = false;
  Object.assign(g.userData, { lad, box, prize }); return g;
}
function animateUse(g, t, { anim = 'idle', dt = 1 / 60 } = {}) {
  const { lad, box, prize } = g.userData, h = t % LOOP - HIT_AT, air = anim === 'hit' ? K.clamp((h + 0.28) / 0.56, 0, 1) : 0, up = air > 0 && air < 1;
  animate(box, t, { anim }); lad.pose(up ? 1.5 * (0.16 + 0.56 * air) : t, up ? 'jump' : 'stand', dt); lad.root.position.y = 4 * air * (1 - air) * REACH;
  const f = anim === 'hit' ? (h - 0.08) / 0.75 : -1; prize.visible = f > 0 && f < 1; if (prize.visible) { prize.position.y = HANG + 0.4 + Math.sin(Math.min(1, f * 1.15) * Math.PI * 0.62) * 0.8; prize.rotation.y = f * 9; }
}

export default {
  id: 'mystery_box', label: 'Surprise box', family: 'Items', old: 'mystery_box',
  blurb: 'A chunky orange box with blue panels and a big question mark on each side; once hit, it turns dull and blank.',
  build, animate, anims: ['idle', 'hit'],
  variants: [{ label: 'Full', opts: {} }, { label: 'Used', opts: { used: true } }],
  views: [{ label: 'On its own' }, { label: 'Hit by Lad', build: buildUse, animate: animateUse, anims: ['hit', 'idle'], hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, HANG, 0], note: 'solid' }] }],
  notes: 'Same origin and 1 m size as before. Nodes the game looks up: `body` (hop and squash; when used, take the contents of build({ used: true })\'s body), `stage` and `placeholder` (empty). '
    + 'The box is closed, so prizes put on `stage` are hidden inside: to keep "you get what is showing", raise `stage` to about y 1.05 so they float above the lid. Keep the mesh\'s customDepthMaterial.',
  hitbox: [{ type: 'box', size: [1, 1, 1], pos: [0, 0, 0], note: 'solid: stand on it, bump it from below' }],
};

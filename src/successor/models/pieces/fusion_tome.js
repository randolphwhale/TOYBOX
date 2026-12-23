// The Fusion Tome: a fat, floating storybook with a rounded spine. On its cover a yellow disc and a blue disc overlap, and where they overlap
// they are green: two become one. Also home of storybook(), which the Fusion Primer uses for its thinner book.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
export const DISCS = ['#ffcf33', '#3fb4f4', '#4cc456'];
const PAGE = '#fff0cd';

// ---------- one painted picture for every part (128 x 128): cover cloth on the left, then plain white, the two open pages, and the page edges
let map = null;
const AT = { cover: [1, 0, 54, 88], white: [28, 124, 0, 0], artL: [63, 2, 62, 60], artR: [63, 66, 62, 60], edge: [2, 94, 52, 18] };
const uvAt = (k, u, v) => { const [x, y, w, h] = AT[k]; return [(x + u * w) / 128, 1 - (y + (1 - v) * h) / 128]; };
const picture = () => map ??= K.paint(128, 128, (g) => {
  g.lineCap = 'round'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  // cloth: a gentle fall-off to the edges and a few broad, soft strokes
  g.save(); g.beginPath(); g.rect(0, 0, 57, 90); g.clip(); g.fillStyle = '#f0eaee'; g.fillRect(0, 0, 57, 90); g.filter = 'blur(4px)';
  for (const [x, y, l, w, c] of [[22, 18, 22, 8, '#ffffff'], [30, 38, 24, 7, '#e2d8df'], [18, 57, 24, 8, '#fffdfb'], [32, 74, 18, 7, '#e5dbe2']]) K.line(g, [[x, y + 3], [x + l, y - 3]], c, w);
  g.filter = 'blur(3px)'; g.strokeStyle = '#c4b4c0'; g.lineWidth = 5; g.strokeRect(-1, -1, 58, 90); g.restore();
  // pages: cream, a warm shade down the gutter, one plain disc each
  g.fillStyle = PAGE; g.fillRect(60, 0, 68, 128); g.fillRect(0, 91, 58, 24);
  [['artL', 1], ['artR', 0]].forEach(([k, left], i) => {
    const [x, y, w, h] = AT[k], q = g.createLinearGradient(left ? x + w : x, 0, left ? x : x + w, 0); q.addColorStop(0, '#c08a50'); q.addColorStop(0.07, '#e3bd84'); q.addColorStop(0.3, PAGE); g.fillStyle = q; g.fillRect(x - 2, y - 1, w + 4, h + 2);
    g.filter = 'blur(0.6px)'; K.oval(g, x + w * (left ? 0.45 : 0.55), y + h / 2, w * 0.27, w * 0.27 * 0.86, DISCS[i]); g.filter = 'none';
  });
  const [x, y, w, h] = AT.edge; g.filter = 'blur(0.7px)'; g.fillStyle = '#e8c897'; for (let i = 0; i < 4; i++) g.fillRect(x - 2, y + (i + 0.32) * h / 4, w + 4, h / 12); g.filter = 'none';
});

// ---------- a little mesh builder: every triangle is turned to face the way its corners' normals point
class Build {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  v(p, n, uv, c) { const l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.t.push(...uv); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  tri(a, b, d) {
    const P = (i) => V3().fromArray(this.p, i * 3), A = P(a), N = P(b).sub(A).cross(P(d).sub(A)); if (N.lengthSq() < 1e-16) return;
    const m = [a, b, d].reduce((s, i) => s.add(V3().fromArray(this.n, i * 3)), V3()); N.dot(m) > 0 ? this.i.push(a, b, d) : this.i.push(a, d, b);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  fan(l) { for (let i = 1; i < l.length - 1; i++) this.tri(l[0], l[i], l[i + 1]); }
  done() { const F = (a, s) => new THREE.Float32BufferAttribute(a, s), g = new THREE.BufferGeometry(); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.t, 2)); g.setAttribute('color', F(this.c, 3)); g.setIndex(this.i); return g; }
}
const col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

// Half a book, hinged at the outermost line of its spine (the origin), lying toward +X, cover facing side * +Z, pages meeting at z 0.
function half(o, side) {
  const { w, h, thick, board: b, round: r, spine, lip, bevel, arcs, corner, soft } = o, B = new Build(), T = thick / 2, H = h / 2, cover = col(o.color), dark = col(o.color, 0.7);
  // columns across the cover: a point on the outer face and its direction, and how far the fore-edge corner has turned (0..90 degrees)
  const C = []; for (let i = 0; i <= arcs; i++) { const a = i / arcs * TAU / 4, c = Math.cos(a), s = Math.sin(a); C.push({ x: spine * (1 - c), z: i ? T * s : -0.003, nx: -c / spine, nz: s / T, turn: 0 }); }
  if (o.groove) { C[arcs].nx = 0.25; C[arcs].nz = 1; C.push({ x: spine + 0.045, z: T - o.groove, nx: 0, nz: 1, turn: 0 }, { x: spine + 0.09, z: T, nx: -0.2, nz: 1, turn: 0 }); }
  for (let i = 0; i <= corner; i++) C.push({ x: w - r, z: T, nx: 0, nz: 1, turn: i / corner * TAU / 4, end: 1 });
  let s = 0; C.forEach((q, i) => { const l = Math.hypot(q.nx, q.nz); q.nx /= l; q.nz /= l; if (i) s += Math.hypot(q.x - C[i - 1].x, q.z - C[i - 1].z); q.s = s; }); const S = s + r;
  // the rim: rings from the inner edge, round the outer edge, onto the face. [depth below the face, inset, how much it faces outward, how much along the face direction]
  const rings = soft ? [[b, 0, 1, 0], [b * 0.55, 0, 1, 0.12], [b * 0.17, bevel * 0.3, 0.7, 0.7], [0, bevel, 0, 1]] : [[b, 0, 1, 0], [b * 0.5, 0, 1, 0.25], [0, bevel, 0, 1]];
  const at = (q, up, d, inset, out, along, c, inner) => {
    const cs = q.end ? Math.sin(q.turn) : 0, sn = q.end ? Math.cos(q.turn) : 1, R = r - inset, y = q.end ? H - r + sn * R : H - inset, x = q.x + cs * R, nz = inner ? -q.nz : q.nz, nx = inner ? -q.nx : q.nx;
    return B.v([x - q.nx * d, up * y, side * (q.z - q.nz * d)], [cs * out + nx * along, up * sn * out, side * nz * along], uvAt('cover', clamp((q.s + cs * R) / S, 0, 1), 0.5 + up * y / h), c);
  };
  const R = rings.map(([d, inset, out, along], i) => { const c = i ? cover : dark; return [-1, 1].map((up) => C.map((q) => at(q, up, d, inset, out, along, c))); }), n = C.length;
  for (let k = 0; k < R.length - 1; k++) { for (const e of [0, 1]) for (let i = 0; i < n - 1; i++) B.quad(R[k][e][i], R[k][e][i + 1], R[k + 1][e][i + 1], R[k + 1][e][i]); B.quad(R[k][0][n - 1], R[k][1][n - 1], R[k + 1][1][n - 1], R[k + 1][0][n - 1]); }
  const F = R[R.length - 1]; for (let i = 0; i < n - 1; i++) B.quad(F[0][i], F[0][i + 1], F[1][i + 1], F[1][i]);
  const I = [-1, 1].map((up) => C.map((q, i) => at(i ? q : { ...q, z: -0.002 }, up, b, 0, 0, 1, dark, 1))); for (let i = 0; i < I[0].length - 1; i++) B.quad(I[0][i], I[0][i + 1], I[1][i + 1], I[1][i]); // inside of the cover, seen past the pages
  for (const up of [-1, 1]) B.quad(...[[0.004, H - lip - 0.006], [b, H - lip - 0.006], [b, H], [0.004, H - bevel]].map(([x, y]) => B.v([x, up * y, 0], [0, 0, -side], uvAt('white', 0, 0), dark))); // the cut through the spine, seen past the pages of an open book
  // pages: each half reaches a little past the middle, so no gap shows, shut or open
  const white = col('#ffffff'), shade = col('#f1dfc4'), py = H - lip, px = w - lip, zt = T - b, hollow = o.hollow, in0 = -0.03, P = [[0.011, in0]]; for (let i = 1; i <= arcs; i++) { const q = C[i]; P.push([Math.max(b * 0.9, q.x - q.nx * b * 0.9), Math.min(zt, q.z - q.nz * b * 0.9)]); }
  P.push([px, zt + 0.002], [px - hollow, in0]);
  for (const up of [-1, 1]) B.fan(P.map(([x, z]) => B.v([x, up * py, side * z], [0, up, 0], uvAt('edge', x / w, 0.5 + side * z / zt * 0.5), up > 0 ? white : shade)));
  B.quad(...[[zt + 0.002, -1], [in0, -1], [in0, 1], [zt + 0.002, 1]].map(([z, up]) => B.v([px - (z > 0 ? 0 : hollow), up * py, side * z], [1, 0, z > 0 ? -side * 0.25 : 0], uvAt('edge', 0.5 + up * 0.5, 0.5 + side * z / zt * 0.5), white)));
  B.quad(...[[0.011, -1], [px - hollow, -1], [px - hollow, 1], [0.011, 1]].map(([x, up]) => { const u = x < 0.02 ? 0 : 1; return B.v([x, up * py, side * in0], [0, 0, -side], uvAt(side > 0 ? 'artL' : 'artR', side > 0 ? 1 - u : u, 0.5 + up * 0.5), white); }));
  if (side > 0) emblem(B, o, (spine + w) / 2 - 0.01, T);
  return B.done();
}
// two raised discs that overlap
function emblem(B, { disc: R, apart: d, raise, sides: [N, n] }, cx, z) {
  const a = Math.acos(d / R), arc = (x, a0, a1, k) => Array.from({ length: k + 1 }, (_, i) => { const q = mix(a0, a1, i / k); return [x + Math.cos(q) * R, Math.sin(q) * R]; });
  const outL = arc(-d, a, TAU - a, N), outR = arc(d, Math.PI + a, 3 * Math.PI - a, N), inR = arc(-d, -a, a, n), inL = arc(d, Math.PI - a, Math.PI + a, n), uv = uvAt('white', 0, 0); // inL and inR: the two sides of the overlap
  const face = (l, c) => { const q = col(c), id = l.map(([x, y]) => B.v([cx + x, y, z + raise], [x * 0.25, y * 0.25, 1], uv, q)); for (const t of THREE.ShapeUtils.triangulateShape(l.map((e) => new THREE.Vector2(...e)), [])) B.tri(...t.map((i) => id[i])); };
  face([...outL, ...inL.slice(1, -1).reverse()], DISCS[0]); face([...outR, ...inR.slice(1, -1).reverse()], DISCS[1]); face([...inR, ...inL.slice(1, -1)], DISCS[2]);
  [[outL, -d, 0], [outR, d, 1]].forEach(([l, x0, k]) => { const c = col(DISCS[k], 0.72), g = l.map(([x, y]) => [raise, -0.004].map((q) => B.v([cx + x, y, z + q], [x - x0, y, 0.03], uv, c))); for (let i = 0; i < N; i++) B.quad(g[i][0], g[i + 1][0], g[i + 1][1], g[i][1]); });
}

// ---------- the soft light of the open pages: one round shape that always faces the camera
let haloMap = null, haloGeo = null;
function halo(size, mid) {
  haloMap ??= K.paint(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 1], [0.35, 0.72], [0.7, 0.22], [1, 0]]) q.addColorStop(t, `rgba(255,240,176,${a})`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  haloGeo ??= (() => { const g = new THREE.CircleGeometry(1, 8); g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 1); g.boundingBox = new THREE.Box3(V3(-0.1, -0.1, -0.1), V3(0.1, 0.1, 0.1)); return g; })();
  const m = new THREE.MeshBasicMaterial({ map: haloMap, transparent: true, opacity: 0, depthWrite: false });
  m.onBeforeCompile = (s) => { s.vertexShader = 'varying float vUp;\n' + s.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float kS = length(modelMatrix[1].xyz); mvPosition.xy += transformed.xy * kS * 1.1; mvPosition.z -= kS * 0.5; vUp = dot(viewMatrix[1].xyz, mvPosition.xyz - viewMatrix[3].xyz) - modelMatrix[3].y + ${mid.toFixed(2)} * kS / ${size.toFixed(3)}; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = 'varying float vUp;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= smoothstep( 0.0, 0.8, vUp );'); // fades out before it meets the ground
  };
  m.customProgramCacheKey = () => 'storyglow' + mid + size; const h = new THREE.Mesh(haloGeo, m); h.name = 'glow'; h.scale.setScalar(size); h.raycast = () => {}; h.visible = false; return h;
}

// joints: `top` (named by the piece: the game turns and bobs it) > lean > back (rear half, slides so an open book stays centred) > cover (front half)
export function storybook(o) {
  const M = new K.Model(o.id), m = K.mat('#ffffff', { finish: 'satin', map: picture(), vertexColors: true, emissive: '#ffffff', glow: 0.14, spec: 0.1, sharp: 16, env: 0, rim: 0.05, unique: true }), kit = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { kit(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor;'); }; m.customProgramCacheKey = () => 'storybook'; // each part glows a little in its own colour, so shade stays clean
  M.joint(o.top, null, [0, o.mid, 0]); M.joint('lean', o.top, [0, 0, 0], o.lean); M.joint('back', 'lean', [-o.w / 2, 0, 0]); M.joint('cover', 'back');
  M.add(half(o, -1), m, 'back', { name: 'bookBack', receive: false }); M.add(half(o, 1), m, 'cover', { name: 'bookFront', receive: false });
  M.joint('light', 'back', [0, 0, 0]).add(halo(o.w * 1.4, o.mid)); M.book = o; setOpen(M, 0); return M.root;
}
// k 0 shut .. 1 wide open, facing the reader; lit 0..1 = the light on the pages
export function setOpen(M, k, lit = k, wide = 2.72) {
  const J = M.J, o = M.book, a = k * wide, g = J.light.children[0]; J.cover.rotation.y = -a; J.cover.position.x = 0.012 * clamp(k, 0, 1); J.back.position.x = mix(-o.w / 2, 0, clamp(k, 0, 1)); J.back.rotation.y = -(Math.PI - a) / 2 * sstep(0, 1, k);
  g.material.opacity = 0.75 * lit; g.visible = lit > 0.01; J.cover.children[0].material.emissiveIntensity = mix(0.14, 0.2, lit);
}
// opens, holds, closes: a 4 second loop starting and ending shut
export function openCycle(M, t, len = 4) {
  const u = ((t % len) + len) % len, up = clamp((u - 0.25) / 0.75, 0, 1), dn = clamp((u - 2.9) / 0.6, 0, 1), b = up - 1, k = up <= 0 ? 0 : (1 + 2.1 * b * b * b + 1.1 * b * b) * (1 - dn * dn * (3 - 2 * dn));
  const J = M.J, face = clamp(k, 0, 1); for (const q of ['x', 'y', 'z']) J.lean.rotation[q] = mix(J.lean.rotation[q], q === 'x' ? -0.32 : 0, face);
  setOpen(M, k, sstep(0.3, 1, k)); K.squash(J.lean, 0.05 * K.jelly(u - 3.5, 3.2, 8) * (u > 3.5 ? 1 : 0) + 0.04 * Math.sin(clamp(u / 0.25, 0, 1) * Math.PI)); return k;
}

const MID = 1.0, BOOK = { id: 'fusion_tome', top: 'book', color: '#7630cc', w: 0.98, h: 1.16, thick: 0.46, board: 0.068, round: 0.14, spine: 0.14, lip: 0.055, bevel: 0.034, hollow: 0.03, arcs: 4, corner: 3, soft: true, groove: 0.02,
  disc: 0.176, apart: 0.105, raise: 0.024, sides: [15, 5], mid: MID, lean: [-0.16, 0.32, -0.1] };
const build = () => storybook(BOOK);
function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, J = M.rest(); setOpen(M, 0); J.book.position.y += Math.sin(t * 2) * 0.06;
  if (anim === 'open') openCycle(M, t); else J.book.rotation.y = Math.sin(t * 0.7) * 0.25;
}
const HIT = (w, d) => [{ type: 'box', size: [w, 1.2, d], pos: [0, MID - 0.6, 0], note: 'solid, the book itself' }];

export default {
  id: 'fusion_tome', label: 'Fusion Tome', family: 'Items', old: 'fusion_tome',
  blurb: 'A fat purple storybook with two discs that overlap and make a third colour.',
  build, anims: ['idle', 'open'], animate, hitbox: HIT(0.98, 0.48),
  views: [{ label: 'Floating' }, {
    label: 'Open', anims: ['read', 'open'], hitbox: HIT(1.75, 0.5),
    build: () => { const g = build(); g.userData.model.rest(); hold(g); return g; }, animate: (g, t, { anim } = {}) => { if (anim === 'open') return animate(g, t, { anim }); const J = g.userData.model.rest(); J.book.position.y += Math.sin(t * 2) * 0.06; hold(g); },
  }],
  notes: 'Joint `book` is what the game bobs and turns: rest height 1.0, so its fixed 1.25 becomes 1.0. `orbit`, `glyph` and the pedestal are gone. Call setOpen(model, k) while Pip is inside the read distance (k 0 to 1); `open` is a 4 s loop. '
    + 'The solid box now follows the floating book instead of the old pedestal.',
};
function hold(g) { const M = g.userData.model; M.J.lean.rotation.set(-0.32, 0, 0); setOpen(M, 1); }

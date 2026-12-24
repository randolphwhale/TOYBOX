import { Model, M, THREE, TAU, extrude, roundPath, metreUV, turnUV, tube, paint, picture, mix, clamp, sstep } from '../worldkit.js';
// Changing Room: a booth with one idea, a giant wooden coat hanger. Its shoulders are the head of the doorway and its bar is
// the curtain rail. One curtain on the left, which stops above the floor as in a shop; a mirror inside; no roof.
import { woodIn, gold, HONEY } from './_plain.js';
export const COLOURS = { curtain: '#f0464f', walls: '#84d8d2', wood: HONEY.timber };
const LOOKS = { berry: [COLOURS.curtain, COLOURS.walls], sunny: ['#ffd23c', '#7fb2f0'], grape: ['#9a63e0', '#ffe6b0'] }; // curtain, walls
// W, D: outside of the posts. POST: their thickness. IN: half the clear doorway. BAR: middle of the rail. HANG: the curtain's top and bottom
const W = 2.2, D = 1.96, POST = 0.18, FLOOR = 0.1, IN = W / 2 - POST, PX = W / 2 - POST / 2, PZ = D / 2 - POST / 2, WALL = 2.36, BAR = 2.55, HANG = [2.63, 0.34];
const GATHERED = 0.38, FULL = IN * 2 - 0.02, PLEATS = 5, PER = 8, ROWS = 3, CLOTH = 0.46; // widths of the curtain open and closed; CLOTH: metres of cloth in one pleat

// Normals weighted by area: flat faces stay flat and only the narrow bevel catches the light.
function crisp(geo, cos = 0.5) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), F = [], at = new Map();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); F.push(b.clone().cross(c)); for (let j = i; j < i + 3; j++) { const k = [p.getX(j), p.getY(j), p.getZ(j)].map((x) => Math.round(x * 1e4)).join(); (at.get(k) || at.set(k, []).get(k)).push(j); } }
  for (const l of at.values()) for (const i of l) { const f = F[(i / 3) | 0], u = f.clone().normalize(); a.set(0, 0, 0); for (const j of l) { const q = F[(j / 3) | 0]; if (q.dot(u) > cos * q.length()) a.add(q); } a.normalize().toArray(n, i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
const SOFT = 0.022;
// a sawn beam: a box with one narrow bevel on every edge, 44 triangles, standing on y = 0
function beam(w, h, d, b = SOFT) {
  const H = [w / 2, h / 2, d / 2], p = [], S = [-1, 1], v = (s, ax) => H.map((x, i) => s[i] * (i === ax ? x : x - b)); // the corner s of the face across ax
  const poly = (q) => { const o = q.reduce((a, c) => a.map((x, i) => x + c[i]), [0, 0, 0]), [A, B, C] = q, e = B.map((x, i) => x - A[i]), f = C.map((x, i) => x - A[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) q.reverse(); for (let i = 1; i < q.length - 1; i++) p.push(...q[0], ...q[i], ...q[i + 1]); };
  for (let a = 0; a < 3; a++) { const at = (x, y, z) => { const s = [0, 0, 0]; s[a] = x; s[(a + 1) % 3] = y; s[(a + 2) % 3] = z; return s; }, c = (a + 1) % 3;
    for (const s of S) { poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, z]) => v(at(s, y, z), a))); for (const t of S) poly([v(at(s, t, -1), a), v(at(s, t, 1), a), v(at(s, t, 1), c), v(at(s, t, -1), c)]); } }
  for (const x of S) for (const y of S) for (const z of S) poly([0, 1, 2].map((a) => v([x, y, z], a)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.translate(0, h / 2, 0); return crisp(metreUV(g));
}
// painted boards: broad, almost flat, one soft seam each. White, so any colour goes over it
const painted = () => paint('roomBoards', 128, 64, [0.74, 0.37], (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (const x of [0, w / 2, w]) { for (const [k, al] of [[5, 0.1], [2, 0.35]]) { g.fillStyle = `rgba(150,96,70,${al})`; g.fillRect(x - k / 2, 0, k, h); } } });
const glass = () => picture('roomMirror', 64, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#d9f2ff'); q.addColorStop(1, '#8fc8ea'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.moveTo(-4, 74); g.lineTo(68, 20); g.lineTo(68, 44); g.lineTo(-4, 98); g.fill(); });

// the hanger's shoulders: height of the middle line and half its thickness at x
const top = (x) => 2.93 - 0.42 * Math.pow(Math.abs(x) / 1.3, 1.7), half = (x) => mix(0.13, 0.095, Math.abs(x) / 1.3);
// One bar of sawn wood bent along that line: a bevelled section carried from tip to tip, so light and grain run along the bend.
function shoulders() {
  const pos = [], uv = [], e = 0.035, X = [-1.33, ...Array.from({ length: 11 }, (_, i) => (i - 5) / 5 * 1.29), 1.33], rings = X.map((x, i) => {
    const tip = i === 0 || i === X.length - 1 ? 0.04 : 0, h = half(x) - tip, d = 0.12 - tip * 0.6, slope = Math.atan((top(x + 0.01) - top(x - 0.01)) / 0.02);
    return [[d - e, h], [d, h - e], [d, e - h], [d - e, -h], [e - d, -h], [-d, e - h], [-d, h - e], [e - d, h]].map(([z, r]) => [x - Math.sin(slope) * r, top(x) + Math.cos(slope) * r, z, r, x]);
  });
  const put = (...q) => q.forEach((v) => { pos.push(v[0], v[1], v[2]); uv.push(v[3] + 0.16, v[4] * 0.8 + 0.62); });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < 8; j++) { const A = rings[i], B = rings[i + 1], k = (j + 1) % 8; put(A[j], A[k], B[k], A[j], B[k], B[j]); }
  for (const [r, flip] of [[rings[0], true], [rings[rings.length - 1], false]]) for (let i = 1; i < 7; i++) flip ? put(r[0], r[i + 1], r[i]) : put(r[0], r[i], r[i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g);
}

function build({ color = 'berry', curtain, walls, wood, closed = 0 } = {}) {
  const look = LOOKS[color] || LOOKS.berry; curtain ||= look[0]; walls ||= look[1];
  const m = new Model(), timber = woodIn('timber', wood), boards = woodIn('boards', wood), wall = M(walls, { tex: painted(), glow: 0.16 }), post = M(walls, { glow: 0.16 });
  const floor = turnUV(beam(W + 0.12, FLOOR, D + 0.12)), fn = floor.attributes.normal, fu = floor.attributes.uv; for (let i = 0; i < fn.count; i++) if (Math.abs(fn.getY(i)) < 0.9) fu.setXY(i, 0.35, 0.02); // boards from side to side; the edge is plain wood
  m.add(floor, boards.mat, { tone: boards.tone });
  // posts, sunk a little into the floor and the hanger; panels between them, set back; one plain rail along each top
  for (const s of [-1, 1]) { m.add(beam(POST, 2.62 - FLOOR + 0.02, POST), post, { p: [s * PX, FLOOR - 0.02, PZ] }); m.add(beam(POST, WALL + 0.06 - FLOOR + 0.02, POST), post, { p: [s * PX, FLOOR - 0.02, -PZ] }); }
  const panel = (len) => new THREE.BoxGeometry(len, WALL - 0.06 - FLOOR, 0.08, 1, 2, 1).translate(0, (WALL - 0.06 + FLOOR) / 2, 0), L = PZ * 2 - 0.1, B = PX * 2 - 0.1;
  for (const [len, p, r] of [[L, [-PX, 0, 0], Math.PI / 2], [L, [PX, 0, 0], Math.PI / 2], [B, [0, 0, -PZ], 0]]) {
    m.add(panel(len), wall, { p, r: [0, r, 0] }); m.add(new THREE.BoxGeometry(len, 0.14, 0.14).translate(0, 0.07, 0), post, { p: [p[0], WALL - 0.14, p[2]], r: [0, r, 0] });
  }
  // the hanger
  m.add(shoulders(), timber.mat, { p: [0, 0, PZ], tone: timber.tone, ao: false, shade: (x, y) => 0.9 + 0.12 * sstep(-0.12, 0.09, y - top(x)) });
  m.add(tube([[-IN - 0.08, BAR, 0], [IN + 0.08, BAR, 0]], 0.042, 0.042, { seg: 6, rings: 1, caps: false }), timber.mat, { p: [0, 0, PZ], tone: timber.tone });
  const R = 0.17, y = 3.36, hook = [[0, 3, 0], [0, 3.13, 0], [0.09, y - 0.17, 0], ...[-0.55, 0.15, 0.9, 1.65, 2.4, 3.1].map((a) => [Math.cos(a) * R, y + Math.sin(a) * R, 0])];
  m.add(tube(hook, 0.056, 0.056, { seg: 6, rings: 9, up: new THREE.Vector3(0, 0, 1) }), gold(), { p: [0, 0, PZ], ao: false });
  // the mirror: a plain wooden frame round one pane
  const oval = (w, h, r) => roundPath([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, 2), plate = crisp(extrude(oval(0.84, 1.6, 0.2).map((p) => [...p, 0]), 0.07, { bevel: 0.015, bseg: 1, steps: 0 }));
  plate.attributes.uv.array.fill(0.3); m.add(plate, timber.mat, { p: [0, 1.3, -PZ + 0.07], tone: timber.tone });
  const pane = new THREE.ShapeGeometry(new THREE.Shape(oval(0.68, 1.44, 0.13).map((p) => new THREE.Vector2(...p)))), pp = pane.attributes.position; for (let i = 0; i < pp.count; i++) pane.attributes.uv.setXY(i, pp.getX(i) / 0.68 + 0.5, pp.getY(i) / 1.44 + 0.5);
  m.add(pane, M(0xffffff, { tex: glass(), glow: 0.25 }), { p: [0, 1.3, -PZ + 0.115], ao: false, shadow: false });
  const root = m.done({ ao: 0.4 }), node = new THREE.Group(); node.name = 'curtain'; node.position.set(-IN, 0, PZ); node.userData.node = true; root.add(node);
  const mesh = new THREE.Mesh(cloth(), M(curtain, { side: THREE.DoubleSide, glow: 0.22 })); mesh.name = 'cloth'; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.noBatch = true; node.add(mesh);
  setClosed(root, closed); return root;
}

// ---------- the curtain: one pleated sheet whose top weaves round the rail. Its cloth keeps its length: the narrower it is, the deeper the folds.
function cloth() {
  const n = PLEATS * PER, g = new THREE.BufferGeometry(), c = [], idx = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= n; i++) { const k = 0.86 + 0.14 * Math.sin(i / PER * TAU); c.push(k, k * mix(0.9, 1, k), k); }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, d = a + n + 1; idx.push(a, b, d + 1, a, d + 1, d); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * (ROWS + 1) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 1) * (ROWS + 1) * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g;
}
// k: 0 open, 1 closed. pull: how fast it is being drawn, -1 (opening) to 1 (closing); the hem then trails behind the rail
export function setClosed(group, k, pull = 0) {
  const mesh = group.getObjectByName('cloth'); if (!mesh) return; k = clamp(k);
  const g = mesh.geometry, P = g.attributes.position, n = PLEATS * PER, w = mix(GATHERED, FULL, k), pitch = w / PLEATS, A = Math.sqrt(Math.max(0, CLOTH * CLOTH - pitch * pitch)) / 4, trail = Math.min(-0.16 * clamp(pull, -1, 1), FULL - w); // never through the post
  for (let j = 0, q = 0; j <= ROWS; j++) {
    const v = j / ROWS, y = mix(HANG[1], HANG[0], v), low = 1 - v;
    for (let i = 0; i <= n; i++, q++) {
      const u = i / n, a = i / PER * TAU, f = i / PER;
      const deep = A * (1 - (0.12 + 0.2 * (1 - k)) * (0.5 + 0.5 * Math.sin(f * 2.3 + 1))), x = 0.01 + w * u - Math.sin(a * 2) * pitch * mix(0.075, 0.03, k) + (0.05 * low * (1 - k) + trail * low * low) * u * u + Math.sin(f * 1.9 + 0.6) * mix(0.022, 0.012, k) * Math.sin(u * Math.PI);
      P.setXYZ(q, x, y, Math.sin(a) * deep);
    }
  }
  P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
}

export default {
  id: 'changing_room', label: 'Changing Room', family: 'Contraptions', size: [2.66, 3.58, 2.08], build,
  animate(g, t) { const T = 4.8, u = ((t % T) + T) % T, k = u < 2.4 ? sstep(0.8, 1.6, u) : 1 - sstep(3.2, 4, u), e = 0.02, k2 = u + e < 2.4 ? sstep(0.8, 1.6, u + e) : 1 - sstep(3.2, 4, u + e); setClosed(g, k, clamp((k2 - k) / e * 0.6, -1, 1)); },
  variants: [{ label: 'Berry', opts: { color: 'berry' } }, { label: 'Sunny', opts: { color: 'sunny' } }, { label: 'Grape', opts: { color: 'grape' } }],
  // The doorway is open: 1.84 m between the posts, 1.4 m beside the drawn curtain, 2.5 m high. The curtain is never solid.
  hitbox: () => [
    { type: 'box', size: [W + 0.12, FLOOR, D + 0.12], pos: [0, 0, 0], note: 'floor, a low step' },
    ...[-1, 1].map((s) => ({ type: 'box', size: [POST, WALL + 0.06 - FLOOR, D], pos: [s * PX, FLOOR, 0], note: 'side wall with its posts' })),
    { type: 'box', size: [IN * 2, WALL + 0.06 - FLOOR, POST], pos: [0, FLOOR, -PZ], note: 'back wall' },
    { type: 'box', size: [2.66, 0.5, 0.24], pos: [0, 2.51, PZ], note: 'the hanger and its rail' },
    { type: 'box', size: [0.46, 0.55, 0.12], pos: [0, 3.01, PZ], note: 'its hook' },
  ],
  notes: 'A booth under one giant wooden coat hanger: its shoulders are the head of the doorway, its bar is the curtain rail. Painted board walls, a wooden floor, a mirror, no roof. The game draws the curtain with setClosed(group, k, pull). Node `curtain` hangs on the rail; its mesh `cloth` changes shape, so it is never batched. The curtain stops 24 cm above the floor, so Pip\'s boots show while he changes. Colours: curtain, walls, wood.',
};

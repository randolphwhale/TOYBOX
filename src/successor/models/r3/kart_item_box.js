// The item box: a see-through pink cube with one thick white question mark on each side. Two colours, no texture.
// The twelve edges are square beams of solid pink with a narrow bevel; the six sides between them are clear pink glass.
// Two draw calls: `frame` (beams and marks) and `glass`. While it breaks, `shards` and `flash` take the place of `glass` and the beams.
import * as K from '../kit.js';
const { THREE, V3, clamp, mix, sstep } = K;

const PINK = '#ff5fa2', WHITE = '#ffffff';              // the two main colours; every shade below comes from them
const MID = 1.2, H = 0.56, BAND = 0.088, BEV = 0.028;    // height of the middle, half the cube, width of the solid edge, its bevel
const I = H - BAND, F = H - BEV, PANE = H - 0.012;       // half the window, where the flat face ends, the glass
const THICK = 0.055;                                     // how far a mark stands out

// turn() makes a shade: hue in degrees, times saturation, plus lightness
const turn = (c, deg = 0, s = 1, l = 0) => { const q = new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace); return new THREE.Color().setHSL((q.h + deg / 360 + 1) % 1, clamp(q.s * s, 0, 1), clamp(q.l + l, 0, 1), THREE.SRGBColorSpace); };
const EDGE = turn(PINK, 0, 0.85, -0.03), EDGE_IN = turn(PINK, 0, 0.8, -0.03), EDGE_HI = turn(PINK, 0, 1, 0.08); // beam, its inside, its bevel
const GLASS = turn(PINK, 1, 0.35, -0.116), SHARD = turn(PINK, 0, 1, 0.03), MARK = new THREE.Color(WHITE), MARK_SIDE = turn(PINK, 0, 1, 0.2);

// ---------- shape: flat polygons, each on one joint and turned to face `out`
class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.j = []; this.m = []; }
  face(q, out, joint, c, a = 1, mark = [0, 0, 0]) { // a: fourth colour value (0 marks a far pane), mark: outward direction of the side a mark stands on
    const n = V3().crossVectors(q[1].clone().sub(q[0]), q[2].clone().sub(q[0])).normalize(), ccw = n.dot(out) > 0; if (!ccw) n.negate();
    for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { this.p.push(...q[k]); this.n.push(...n); this.c.push(c.r, c.g, c.b, a); this.j.push(joint, 0, 0, 0); this.m.push(...mark); }
  }
  geo() {
    const g = new THREE.BufferGeometry(), A = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('color', A(this.c, 4)); g.setAttribute('pane', A(this.m, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.j, 4)); g.setAttribute('skinWeight', A(this.j.map((_, i) => (i % 4 ? 0 : 1)), 4)); return K.weld(g);
  }
}
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (a) => a.clone().negate();
const FACES = [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]]; // outward, right, up. The first four carry a mark
const on = ([n, a, b]) => (x, y, d) => V3().addScaledVector(a, x).addScaledVector(b, y).addScaledVector(n, d);
const CASE = 0, SHARD0 = 1, MARK0 = 9;                   // joint numbers

// the question mark: one even stroke, cut square at both ends, over a square dot
const HALF = 0.09, N = 14, ARC = [...Array(N)].map((_, i) => (184 - i * 232 / (N - 1)) * Math.PI / 180).map((d) => [Math.cos(d) * 0.168, 0.135 + Math.sin(d) * 0.14]);
const LINE = [...ARC, [0, -0.042], [0, -0.148]], DOT = [[-0.09, -0.375], [0.09, -0.375], [0.09, -0.205], [-0.09, -0.205]];
const STROKE = (() => { // both edges of the stroke as one outline, anticlockwise
  const dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], m = Math.hypot(x, y); return [x / m, y / m]; }, l = [], r = [];
  LINE.forEach((p, i) => { const a = dir(LINE[Math.max(0, i - 1)], LINE[Math.max(1, i)]), b = i < LINE.length - 1 ? dir(p, LINE[i + 1]) : a, k = HALF / (1 + a[0] * b[0] + a[1] * b[1]), x = -(a[1] + b[1]) * k, y = (a[0] + b[0]) * k; l.push([p[0] + x, p[1] + y]); r.push([p[0] - x, p[1] - y]); });
  return [...l, ...r.reverse()].reverse();
})();

// the break: each side becomes two flat pieces, cut on a slant. [outline of one, outline of the other], slant and direction differ by side
const CUTS = [[0.4, 0], [-0.3, 1], [-0.42, 0], [0.32, 1]].map(([s, tip]) => [[[-H, -H], [-s, -H], [s, H], [-H, H]], [[-s, -H], [H, -H], [H, H], [s, H]]].map((l) => (tip ? l.map(([x, y]) => [y, x]) : l)));
const centre = (l) => [0, 1].map((k) => l.reduce((s, q) => s + q[k], 0) / l.length);
const PIECES = CUTS.flatMap((c, f) => c.map((l) => { const m = centre(l); return { f, l, at: on(FACES[f])(m[0], m[1], H) }; }));

function prism(B, at, l, d0, d1, n, joint, front, side, back, mark, strip, see = 1) { // see: how solid the front and back are
  const m = l.length, c = centre(l);
  l.forEach((p, i) => { const q = l[(i + 1) % m]; let ex = q[1] - p[1], ey = p[0] - q[0]; const area = l.reduce((s, a, k) => { const b = l[(k + 1) % m]; return s + a[0] * b[1] - a[1] * b[0]; }, 0); if (area < 0) { ex = -ex; ey = -ey; } B.face([at(...p, d0), at(...q, d0), at(...q, d1), at(...p, d1)], at(ex, ey, 0), joint, side, 1, mark); });
  const cut = strip ? [...Array(m / 2 - 1)].map((_, i) => [i, i + 1, m - 2 - i, m - 1 - i]) : [l.map((_, i) => i)];
  for (const s of cut) { B.face(s.map((i) => at(...l[i], d1)), n, joint, front, see, mark); if (back) B.face(s.map((i) => at(...l[i], d0)), neg(n), joint, back, see, mark); }
}
function buildGeo() {
  const B = new Buf(), G = new Buf(), S = new Buf();
  FACES.forEach((f, i) => {
    const at = on(f), n = f[0], out = [[-F, -F], [F, -F], [F, F], [-F, F]], win = [[-I, -I], [I, -I], [I, I], [-I, I]];
    for (let k = 0; k < 4; k++) {
      const q = (k + 1) % 4, mid = at(win[k][0] + win[q][0], win[k][1] + win[q][1], 0);
      B.face([at(...out[k], H), at(...out[q], H), at(...win[q], H), at(...win[k], H)], n, CASE, EDGE);
      B.face([at(...win[k], H), at(...win[q], H), at(...win[q], I), at(...win[k], I)], neg(mid), CASE, EDGE_IN);
    }
    const pane = win.map((q) => at(...q, PANE)); G.face(pane, neg(n), CASE, GLASS, 0); // seen from inside, so it is a far pane
    if (i > 3) return;
    for (const l of [STROKE, DOT]) prism(B, at, l, PANE + 0.001, H + THICK, n, MARK0 + i, MARK, MARK_SIDE, null, n, l === STROKE);
  });
  FACES.forEach((f) => G.face([[-I, -I], [I, -I], [I, I], [-I, I]].map((q) => on(f)(...q, PANE)), f[0], CASE, GLASS, 1)); // near panes after far ones: one draw always blends in the right order
  for (const [a, b, c] of [[X, Y, Z], [Y, Z, X], [Z, X, Y]]) for (const s of [-1, 1]) for (const t of [-1, 1]) { // the bevels along the edges
    const at = (x, y, z) => V3().addScaledVector(a, x * s).addScaledVector(b, y * t).addScaledVector(c, z); B.face([at(H, F, -F), at(F, H, -F), at(F, H, F), at(H, F, F)], at(1, 1, 0), CASE, EDGE_HI);
  }
  for (let i = 0; i < 8; i++) { const v = V3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1); B.face([V3(H, F, F).multiply(v), V3(F, H, F).multiply(v), V3(F, F, H).multiply(v)], v, CASE, EDGE_HI); }
  PIECES.forEach(({ f, l }, i) => prism(S, on(FACES[f]), l, H - 0.045, H, FACES[f][0], SHARD0 + i, SHARD, EDGE, SHARD, [0, 0, 0], false, 0.42));
  const p = [], ix = [], n = 36; for (let i = 0; i < n; i++) { const a = i / n * K.TAU; p.push(Math.sin(a), Math.cos(a), 0, Math.sin(a), Math.cos(a), 1); const k = i * 2, q = (k + 2) % (n * 2); ix.push(k, k + 1, q, q, k + 1, q + 1); }
  const flash = new THREE.BufferGeometry(); flash.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); flash.setIndex(ix);
  return { frame: B.geo(), glass: G.geo(), shards: S.geo(), flash };
}

// ---------- materials
let SOLID = null, CLEAR = null, FLASH = null, PIECE = null;
const pieceMat = () => PIECE ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }); // the flying glass: clear pink with a solid edge
function solidMat() {
  if (SOLID) return SOLID;
  const m = SOLID = K.mat('#ffffff', { finish: 'satin', vertexColors: true, unique: true, rim: 0, spec: 0.1, env: 0.04 }), kit = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    kit(s, r);
    s.vertexShader = 'attribute vec3 pane; varying float vMark;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vMark = dot(pane, pane);
      #ifdef USE_SKINNING
      if (vMark > 0.5) { // a mark that faces away from the camera is folded up, so nobody ever sees a mirrored one through the glass
        mat4 kM = modelViewMatrix * bindMatrixInverse * boneMatX * bindMatrix; vec3 kP = (kM * vec4(pane * ${PANE.toFixed(3)}, 1.0)).xyz, kD = mat3(kM) * pane;
        if (dot(kD, kP) > 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }
      #endif`);
    s.fragmentShader = 'varying float vMark;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = max(outgoingLight, diffuseColor.rgb * (vMark > 0.5 ? vec3(0.97) : vec3(0.80, 0.70, 0.78))); // the marks stay plain white; the pink never goes grey in shade
        if (vMark > 0.5) outgoingLight = min(outgoingLight, diffuseColor.rgb);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'kart_item_box_solid'; return m;
}
function clearMat() {
  if (CLEAR) return CLEAR;
  const m = CLEAR = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // tinted glass: colour * (what is behind + alpha). Grass turns rose, never mud
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor = vec4(vColor.rgb, vColor.a > 0.5 ? 0.68 : 0.5);'); };
  m.customProgramCacheKey = () => 'kart_item_box_clear'; return m;
}
// the pop: a plain thin white ring that faces the camera, widens and closes. x scale: its size, y: the hole
function flashMat() {
  if (FLASH) return FLASH;
  const m = FLASH = new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.DoubleSide, depthWrite: false, depthTest: false, transparent: true });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xy += transformed.xy * (transformed.z > 0.5 ? length(modelMatrix[1]) : length(modelMatrix[0])); gl_Position = projectionMatrix * mvPosition;`); };
  m.customProgramCacheKey = () => 'kart_item_box_flash'; return m;
}

// ---------- one box. All its meshes hang under `spin`, so hiding or scaling `spin` is enough
let GEO = null;
const SHARDS = PIECES.map((_, i) => 'shard' + i), MARKS = [0, 1, 2, 3].map((i) => 'mark' + i);
function box(M, x = 0, z = 0, tag = '') {
  GEO ??= buildGeo();
  const spin = M.joint('spin' + tag, null, [x, MID, z]); M.joint('cube' + tag, 'spin' + tag);
  M.joint('case' + tag, 'cube' + tag); PIECES.forEach((q, i) => M.joint(SHARDS[i] + tag, 'cube' + tag, q.at.toArray())); MARKS.forEach((n, i) => M.joint(n + tag, 'cube' + tag, FACES[i][0].clone().multiplyScalar(H).toArray()));
  const skeleton = new THREE.Skeleton(['case', ...SHARDS, ...MARKS].map((n) => M.J[n + tag]));
  M.root.updateMatrixWorld(true); skeleton.calculateInverses();
  const skin = (geo, mat, name, order) => { const m = new THREE.SkinnedMesh(geo, mat); m.name = name + tag; m.renderOrder = order; m.boundingSphere = new THREE.Sphere(V3(), 2.8); spin.add(m); m.receiveShadow = false; m.castShadow = true; m.updateMatrixWorld(true); m.bind(skeleton, m.matrixWorld); return m; };
  skin(GEO.frame, solidMat(), 'frame', 0); skin(GEO.glass, clearMat(), 'glass', 1); // the glass casts too: a clean solid shadow shows a driver where the box hangs
  skin(GEO.shards, pieceMat(), 'shards', 1).visible = false;
  const f = new THREE.Mesh(GEO.flash, flashMat()); f.name = 'flash' + tag; f.visible = false; f.frustumCulled = false; f.renderOrder = 2; spin.add(f);
}

// ---------- motion
const AX = V3(), HIT = 0.35, BACK = 1.6, LOOP = 2.95;
const spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-9 * x) * Math.cos(x * 13));
function pose(g, J, t, anim, tag = '', ph = 0) {
  const spin = J['spin' + tag], cube = J['cube' + tag], T2 = t + ph, part = (n) => spin.children.find((c) => c.name === n + tag), flash = part('flash'), shards = part('shards'), glass = part('glass');
  spin.position.y += Math.sin(T2 * 2.4) * 0.07; cube.rotation.set(0.06 + Math.sin(T2 * 1.3) * 0.08, 0.35 - T2 * 1.1, Math.cos(T2 * 1.1) * 0.06); // it turns upright, with a gentle nod
  flash.visible = shards.visible = false; glass.visible = true; if (anim !== 'break') return;
  const u = t % LOOP - HIT; if (u < 0) return;
  if (u < BACK - HIT) {
    glass.visible = false; shards.visible = u < 0.6; J['case' + tag].scale.setScalar(1e-3);
    const f = clamp(u / 0.6, 0, 1), out = 1 - (1 - f) ** 2.4, size = Math.max(1e-3, 1 - sstep(0.55, 1, f));
    PIECES.forEach((q, i) => { const s = J[SHARDS[i] + tag], a = q.at; s.position.set(a.x * (1 + 1.35 * out), a.y * (1 + 1.2 * out) + (i % 2 ? 0.55 : 0.1) * out - 0.95 * f * f, a.z * (1 + 1.35 * out)); s.quaternion.setFromAxisAngle(AX.set(a.z, a.x * 0.4, -a.x).normalize(), out * (1.1 + (i * 3 % 8) * 0.16)); s.scale.setScalar(size * (1 - 0.22 * out)); });
    MARKS.forEach((n, i) => { const s = J[n + tag], k = clamp(u / 0.5, 0, 1); s.position.addScaledVector(FACES[i][0], 0.55 * (1 - (1 - k) ** 3)); s.position.y += 0.5 * k; s.scale.setScalar(Math.max(1e-3, 1 - sstep(0.5, 1, k))); });
    const k = u / 0.15; if (k < 1) { flash.visible = true; const r = 0.55 + 0.55 * (1 - (1 - k) ** 2); flash.scale.set(r, Math.max(0.001, r * mix(0.8, 1, k)), 1); }
  } else { const w = u - (BACK - HIT), s = Math.max(1e-3, spring(w)), q = Math.exp(-6 * w) * Math.sin(w * 15) * 0.16; spin.scale.set(s * (1 - q), s * (1 + q), s * (1 - q)); cube.rotation.y -= 5 * Math.exp(-4 * w); }
}

const build = ({ twin = false } = {}) => { const M = new K.Model('kart_item_box'); if (twin) { box(M, -0.85); box(M, 0.85, 0, '_b'); } else box(M); return M.bake(); };
const animate = (g, t, { anim = 'idle' } = {}) => { const J = g.userData.model.rest(); pose(g, J, t, anim); if (J.spin_b) pose(g, J, t, anim, '_b', anim === 'idle' ? 1.3 : 0); };
const hit = (x = 0, z = 0) => ({ type: 'cylinder', size: [0.8, 2.0], pos: [x, 0, z], sensor: true, note: 'drive through to collect' });
const ROW = [-1, 0, 1];

export default {
  id: 'kart_item_box', label: 'Item box', family: 'Items', old: 'kart_item_box',
  blurb: 'A see-through pink cube with a big white question mark on every side; it breaks when a kart drives through, then springs back.',
  build, anims: ['idle', 'break'], animate,
  hitbox: (o) => (o?.twin ? [hit(-0.85), hit(0.85)] : [hit()]),
  variants: [{ label: 'Item box', opts: {} }, { label: 'Double', opts: { twin: true } }],
  views: [{ label: 'Item box' }, {
    label: 'Across the track', ground: 'grass',
    build() {
      const M = new K.Model('row'); M.add(K.rbox(8.4, 0.12, 8, 0.05, 1), K.mat('#666c80', { finish: 'matte' }), null, { p: [0, 0, 0] });
      ROW.forEach((i) => box(M, i * 2.6, 0, '_' + (i + 1))); return M.bake();
    },
    hitbox: ROW.map((i) => hit(i * 2.6, 0)),
    animate(g, t, { anim = 'idle' } = {}) { const J = g.userData.model.rest(); ROW.forEach((i) => pose(g, J, t, i ? 'idle' : anim, '_' + (i + 1), i || anim === 'idle' ? i * 1.3 : 0)); },
  }],
  notes: 'Joint `spin` is the game\'s spin node (y 1.2, as now). The meshes `frame`, `glass`, `shards` and `flash` hang under it, so the present code works unchanged: hiding, turning or scaling `spin` moves the whole box. '
    + 'Joint `cube` does the slow turn; `case` carries the beams and the glass, `mark0..3` the question marks, `shard0..7` the flat pieces of the break (two for each side). `glass` and the marks need the materials made here; the glass tints what is behind it (its own blending, no fog). '
    + 'Drop the old colour cycling (it looks for meshes named `cube` and now finds only a joint): the box keeps its own colours. '
    + 'In `break` the hit is at 0.35 s, the flash lasts 0.15 s, the shards are gone 0.6 s after the hit and the growing back starts at 1.6 s: play them apart, with the respawn time between. From the hit until it grows back `case` is scaled to nothing and `glass` hidden; keep `shards` and `flash` hidden at all other times. '
    + 'Two draw calls a box, three during the pop; all boxes share geometry and materials, and there is no texture. Build one per box, or clear userData and clone with SkeletonUtils. The game collects within 1.9 m, wider than this hitbox.',
};

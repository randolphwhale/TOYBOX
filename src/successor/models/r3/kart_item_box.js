// The item box: a jewel case. A crisp enamel frame with cut corners holds six panes of pink see-through glass, each set in a
// thin gold bezel, and a thick white question mark stands on each side pane.
// It breaks where it is built: eight frame corners fly off, each with pointed teeth of glass, and the marks jump out.
// Two draw calls (frame with marks, glass) and one 128 px painted texture. The flash of the break is a third, for a moment.
import * as K from '../kit.js';
const { THREE, V3, clamp, sstep } = K;

const MID = 1.2, H = 0.56;                               // height of the middle, half the cube
const O = 0.52, L = 0.435, I = 0.42, CUT = 0.13;        // where the flat face ends, where the cut corner starts, half the window, its cut corners
const S = 0.03, DEEP = 0.065, T = H - DEEP;              // slope and depth of the window's lip. T: the glass, and the inside of the frame
const I2 = I - S, CUT2 = CUT - S * 0.586, LAP = -0.0015; // LAP: neighbouring corners overlap by a hair, so no crack shows
const ENAMEL = '#fff1de', PINK = '#ff5fa2', GOLD = '#ffc53d', MARK = '#fffaf0';

// ---------- colour: four main ones. turn() makes every shade: hue in degrees, times saturation, plus lightness
const turn = (c, deg = 0, s = 1, l = 0) => { const q = new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace); return new THREE.Color().setHSL((q.h + deg / 360 + 1) % 1, clamp(q.s * s, 0, 1), clamp(q.l + l, 0, 1), THREE.SRGBColorSpace); };
const to = (a, b, k) => new THREE.Color(a).lerp(b instanceof THREE.Color ? b : new THREE.Color(b), k), DUSK = turn(PINK, -52, 0.62, -0.16); // DUSK: the pink turned to plum, the shade that white enamel takes
const E_TOP = to(ENAMEL, DUSK, 0.055), E_LOW = to(ENAMEL, DUSK, 0.26), E_HI = turn(ENAMEL, 6, 1, 0.04), E_DEEP = to(ENAMEL, DUSK, 0.92);
const G_TOP = turn(PINK, 14, 1, 0.05), G_LOW = turn(PINK, -2, 1, 0.03), G_HI = turn(PINK, 0, 1, 0.24), B_HI = turn(GOLD, 6, 1, 0.12), B_LO = turn(GOLD, -14, 1, -0.12);
const down = (a, b, p) => a.clone().lerp(b, sstep(H, -H, p.y)), enamel = (p) => down(E_TOP, E_LOW, p), pinkGlass = (p) => down(G_TOP, G_LOW, p);
const MARKTOP = new THREE.Color(MARK), MARKLOW = turn(PINK, 6, 1, 0.27), BEVEL = turn(PINK, 6, 1, 0.2), SIDE1 = turn(PINK, -34, 0.8, -0.27), SIDE2 = turn(PINK, -44, 0.8, -0.4);
const glsl = (c) => `vec3(${c.toArray().map((x) => x.toFixed(4)).join(', ')})`;

// ---------- the painted quarter of a face, 128 px. (0, 0) is the middle of the face, (1, 1) the corner of the cube.
// red: shade (the shader turns it towards the deep shade of the enamel), green: painted light, blue: how solid the glass is
function paintFace(g) {
  const P = 128 / H, oct = (i, k) => [[-9, i * P], [(i - k) * P, i * P], [i * P, (i - k) * P], [i * P, -9]], area = (i, k) => [[-9, -9], ...oct(i, k)];
  const channel = (n, fn) => { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); q.lineCap = 'butt'; q.lineJoin = 'miter'; fn(q); const src = q.getImageData(0, 0, 128, 128).data, im = g.getImageData(0, 0, 128, 128); for (let i = 0; i < src.length; i += 4) { im.data[i + n] = src[i]; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); };
  const W = (a) => `rgba(255,255,255,${a})`, B = (a) => `rgba(0,0,0,${a})`, all = (q, c) => { q.fillStyle = c; q.fillRect(0, 0, 128, 128); };
  const soft = (q, l, c, a, w) => { for (let i = 1; i <= 16; i++) K.line(q, l, c(a), w * i / 16); }, within = (q, i, k, fn) => { q.save(); K.poly(q, area(i, k)); q.clip(); fn(); q.restore(); };
  channel(0, (q) => { // shade
    all(q, '#fff');
    soft(q, oct(I + 0.004, CUT), B, 0.012, 26);                // the enamel darkens towards the window
    K.line(q, oct(I + 0.004, CUT), B(0.75), 3);             // the seam between enamel and gold
    within(q, I, CUT, () => { all(q, '#fff'); });                                                                    // the lip
    within(q, I2, CUT2, () => { all(q, '#fff'); soft(q, oct(I2, CUT2), B, 0.035, 40); }); // the glass is deepest in colour at its rim
  });
  channel(1, (q) => { // light
    all(q, '#000');
    within(q, I2, CUT2, () => { all(q, '#000'); K.line(q, oct(I2 - 0.01, CUT2 - 0.005), W(0.5), 2.6); });                 // and the ground edge of the glass
  });
  channel(2, (q) => { all(q, '#fff'); within(q, I2, CUT2, () => { all(q, '#4c4c4c'); soft(q, oct(I2, CUT2), W, 0.055, 80); K.line(q, oct(I2, CUT2), W(0.35), 7); }); });
}
let TEX = null; const faceTex = () => { if (!TEX) { TEX = K.paint(128, 128, paintFace); TEX.colorSpace = THREE.NoColorSpace; TEX.flipY = false; TEX.wrapS = TEX.wrapT = THREE.ClampToEdgeWrapping; } return TEX; };

// ---------- shape. Every polygon belongs to one joint and is turned to face `out`
class Buf {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.j = []; this.m = []; this.e = []; }
  // o: { uv: per corner, c: colour or per corner, a: fourth colour value, move and edge: per corner, for the teeth of the broken glass, mark: outward direction of the pane a mark stands on, n: per corner normals }
  face(q, out, joint, { uv = null, c = null, a = 1, mark = null, move = null, edge = null } = {}) {
    const n = V3().crossVectors(q[1].clone().sub(q[0]), q[2].clone().sub(q[0])).normalize(), ccw = n.dot(out) > 0; if (!ccw) n.negate();
    for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) {
      const h = Array.isArray(c) ? c[k] : c || enamel(q[k]);
      this.p.push(...q[k]); this.n.push(...n); this.c.push(h.r, h.g, h.b, a); this.t.push(...(uv ? uv[k] : [0, 0])); this.j.push(joint, 0, 0, 0); this.m.push(...(move ? move[k] : mark || [0, 0, 0])); this.e.push(...(edge ? edge[k] : [0, 0]));
    }
  }
  geo() {
    const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 4)); g.setAttribute('uv', F(this.t, 2)); g.setAttribute('pane', F(this.m, 3)); if (this.e.some((x) => x)) g.setAttribute('edge', F(this.e, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.j, 4)); g.setAttribute('skinWeight', F(this.j.map((_, i) => (i % 4 ? 0 : 1)), 4)); return K.weld(g);
  }
}
const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1), neg = (a) => a.clone().negate();
const FACES = [[Z, X, Y], [X, neg(Z), Y], [neg(Z), neg(X), Y], [neg(X), Z, Y], [Y, X, neg(Z)], [neg(Y), X, Z]]; // outward, right, up. The first four carry a mark
const CRACK = [[0.1, 0.06], [-0.08, 0.1], [0.07, -0.1], [-0.1, -0.05], [0.09, 0.08], [-0.09, 0.07]];               // where the cracks of each pane meet
const corner = (p) => (p.x > 0 ? 1 : 0) + (p.y > 0 ? 2 : 0) + (p.z > 0 ? 4 : 0);
const CORNERS = [...Array(8)].map((_, i) => V3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1));

// ---------- the question mark: one even stroke, cut square at both ends, over a square dot
const HALF = 0.09, ARC = [...Array(12)].map((_, i) => (184 - i * 20.5) * Math.PI / 180).map((d) => [Math.cos(d) * 0.168, 0.126 + Math.sin(d) * 0.147]);
const LINE = [...ARC, ...[0.36, 0.7, 1].map((t) => [ARC[11][0] * (1 - t) ** 2, ARC[11][1] * (1 - t) ** 2 - 0.036 * 2 * t * (1 - t) - 0.092 * t * t]), [0, -0.13]], DOT = [[-0.09, -0.36], [0.09, -0.36], [0.09, -0.19], [-0.09, -0.19]];
const STROKE = (() => { // the two edges of the stroke, as one outline running anticlockwise
  const dir = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], m = Math.hypot(x, y); return [x / m, y / m]; }, l = [], r = [];
  LINE.forEach((p, i) => { const a = dir(LINE[Math.max(0, i - 1)], LINE[Math.max(1, i)]), b = i < LINE.length - 1 ? dir(p, LINE[i + 1]) : a, k = HALF / (1 + a[0] * b[0] + a[1] * b[1]), x = -(a[1] + b[1]) * k, y = (a[0] + b[0]) * k; l.push([p[0] + x, p[1] + y]); r.push([p[0] - x, p[1] - y]); });
  return [...l.reverse(), ...r].reverse();
})();
const inset = (l, d) => l.map((q, i) => { const n = l.length, p0 = l[(i + n - 1) % n], p1 = l[(i + 1) % n], g = (A, B) => { const x = B[0] - A[0], y = B[1] - A[1], m = Math.hypot(x, y); return [-y / m, x / m]; }, a = g(p0, q), b = g(q, p1), k = d / (1 + a[0] * b[0] + a[1] * b[1]); return [q[0] + (a[0] + b[0]) * k, q[1] + (a[1] + b[1]) * k]; });
const area2 = (l) => l.reduce((s, q, i) => { const n = l[(i + 1) % l.length]; return s + q[0] * n[1] - q[1] * n[0]; }, 0);

function buildGeo() {
  const F = new Buf(), far = new Buf(), near = new Buf(), glass = new Buf();
  FACES.forEach(([n, a, b], f) => {
    const at = (x, y, d) => V3(0, 0, 0).addScaledVector(a, x).addScaledVector(b, y).addScaledVector(n, d), inn = neg(n);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // a quarter of the face belongs to one frame corner
      const j = corner(at(sx, sy, 1)), to = (l, d) => l.map(([x, y]) => at(x * sx, y * sy, d)), uv = (l) => l.map(([x, y]) => [x * sx / H, y * sy / H]);
      const oct = (i, k, m = 0) => [[i, m], [i, i - k], [i - k, i], [m, i]], rim = oct(O, O - L, LAP), win = oct(I, CUT, LAP), foot = oct(I2, CUT2, LAP), box = [[T, LAP], [T, T], [T, T], [LAP, T]];
      for (let i = 0; i < 3; i++) {
        const q = [win[i], rim[i], rim[i + 1], win[i + 1]]; F.face(to(q, H), n, j, { uv: uv(q) });
        const wall = [...to([win[i], win[i + 1]], H), ...to([foot[i + 1], foot[i]], T)]; F.face(wall, at(-(win[i][0] + win[i + 1][0]) * sx, -(win[i][1] + win[i + 1][1]) * sy, 0.4), j, { uv: uv([win[i], win[i + 1], foot[i + 1], foot[i]].map(([x, y], k) => (k < 2 ? [x - 0.012, y - 0.012] : [x + 0.012, y + 0.012]))), c: [B_HI, B_HI, B_LO, B_LO] }); // the gold bezel
        const s = i === 1 ? [foot[1], box[1], foot[2]] : [foot[i], box[i], box[i + 1], foot[i + 1]]; F.face(to(s, T), inn, j, { c: to(s, T).map((p) => enamel(p).lerp(E_DEEP, 0.5)) }); // the inside of the frame
      }
      // the glass: teeth that stand in the frame and meet at the crack point. When the box breaks each point draws back by its own amount
      const C = [CRACK[f][0] * sx, CRACK[f][1] * sy], e = oct(I2, CUT2), mid = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], e2 = f % 2 ? [e[0], e[1], e[2], e[3]] : [e[0], mid(e[0], e[1], 0.8), mid(e[2], e[3], 0.2), e[3]];
      for (let i = 0; i < 3; i++) {
        const A = e2[i], B = e2[i + 1], k = [0.42, 0.08, 0.28, 0.5, 0.18][(i * 2 + f + j * 3) % 5], M = mid(mid(A, B, [0.25, 0.7, 0.5, 0.8, 0.35][(i + j + f) % 5]), C, 1 - k), g = i === 1 && !(f % 2) ? [C, A, e[1], e[2], B] : [C, A, B], mv = V3().subVectors(at(M[0] * sx, M[1] * sy, 0), at(C[0] * sx, C[1] * sy, 0));
        const o = { uv: uv(g), c: to(g, T).map(pinkGlass), move: g.map((_, q) => (q ? [0, 0, 0] : mv.toArray())), edge: g.map((_, q) => (q ? [1 - 2 * (q - 1) / (g.length - 2), 1] : [0, 0])) };
        near.face(to(g, T), n, j, o); far.face(to(g, T), inn, j, { ...o, a: 0 });
      }
    }
    if (f > 3) return;
    const base = T + 0.002, top = H + 0.022, bev = 0.011;
    for (const l0 of [STROKE, DOT]) { // deep pink sides, a narrow bevel, a white face
      const l = area2(l0) > 0 ? l0 : l0.slice().reverse(), l1 = inset(l, bev), m = l.length, joint = 8 + f, o = { mark: n };
      const low = (p) => MARKTOP.clone().lerp(MARKLOW, sstep(0.1, -0.36, p));
      for (let i = 0; i < m; i++) {
        const k = (i + 1) % m, p = l[i], q = l[k], dx = q[0] - p[0], dy = q[1] - p[1], out = at(dy, -dx, 0);
        F.face([at(...p, base), at(...q, base), at(...q, top - bev), at(...p, top - bev)], out, joint, { ...o, c: [SIDE2, SIDE2, SIDE1, SIDE1] });
        F.face([at(...p, top - bev), at(...q, top - bev), at(...l1[k], top), at(...l1[i], top)], out.clone().normalize().add(n), joint, { ...o, c: BEVEL });
      }
      const strip = m === 4 ? [[0, 1, 2, 3]] : [...Array(m / 2 - 1)].map((_, i) => [i, i + 1, m - 2 - i, m - 1 - i]);
      for (const s of strip) F.face(s.map((i) => at(...l1[i], top)), n, joint, { ...o, c: s.map((i) => low(l1[i][1])) });
    }
  });
  for (const v of CORNERS) { // the bevels along the edges, the six-sided facet of each corner, and the cut ends of the beams
    const j = corner(v), at = (a, b, c) => V3(a * v.x, b * v.y, c * v.z), put = (l, out, w) => F.face(l, out, j, { c: l.map((p) => enamel(p).lerp(E_HI, w)) });
    put([at(O, L, H), at(L, O, H), at(L, H, O), at(O, H, L), at(H, O, L), at(H, L, O)], v, 1);
    put([at(LAP, O, H), at(L, O, H), at(L, H, O), at(LAP, H, O)], at(0, 1, 1), 0.7); put([at(O, LAP, H), at(O, L, H), at(H, L, O), at(H, LAP, O)], at(1, 0, 1), 0.7); put([at(O, H, LAP), at(O, H, L), at(H, O, L), at(H, O, LAP)], at(1, 1, 0), 0.7);
    const end = [[T + 0.008, T + 0.008], [I2 + 0.012, T + 0.008], [I + 0.012, H - 0.01], [O - 0.004, H - 0.01], [H - 0.01, O - 0.004], [H - 0.01, I + 0.012], [T + 0.008, I2 + 0.012]], c = E_DEEP.clone().lerp(E_LOW, 0.35);
    F.face(end.map(([p, q]) => at(0.018, p, q)), at(-1, 0, 0), j, { c, mark: [0.5, 0, 0] }); F.face(end.map(([p, q]) => at(p, 0.018, q)), at(0, -1, 0), j, { c, mark: [0.5, 0, 0] }); F.face(end.map(([p, q]) => at(p, q, 0.018)), at(0, 0, -1), j, { c, mark: [0.5, 0, 0] });
  }
  for (const k in glass) glass[k] = [...far[k], ...near[k]];  // far panes first, near panes last: one draw always blends in the right order
  return { frame: F.geo(), glass: glass.geo() };
}
// ---------- light. The enamel has the kit's gloss. Only the glass carries a painted reflection: one pane of soft light with one clear side, that slides as the box turns
const DEEP_IN = `vec3 deepen(vec3 c, vec3 t) { return mix(mix(${glsl(E_DEEP)}, c, t.r), vec3(1.0, 0.97, 0.93), t.g); }\n`;
const SHINE = 'float shine(vec2 p, vec3 n) { float d = p.x * 0.5 + p.y * 0.85 - n.x * 1.0 - 0.12, w = fwidth(d) + 0.015; return smoothstep(-w, w, d) * (1.0 - smoothstep(0.0, 0.75, d)); }\n';
let FRAME = null, GLASS = null, FLASH = null;
function frameMat() {
  if (FRAME) return FRAME;
  const m = FRAME = K.mat('#ffffff', { finish: 'gloss', vertexColors: true, map: faceTex(), unique: true, env: 0.16, rim: 0.1, spec: 0.42, sharp: 40 }), kit = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    kit(s, r);
    s.vertexShader = 'attribute vec3 pane; varying float vMark;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vMark = dot(pane, pane);
      #ifdef USE_SKINNING
      if (vMark > 0.1 && vMark < 0.5) { // the cut end of a beam only exists while its corner has left the opposite corner
        vec4 kO = bindMatrix * vec4(0.0, 0.0, 0.0, 1.0); if (distance((boneMatX * kO).xyz, (getBoneMatrix(7.0 - skinIndex.x) * kO).xyz) < 0.002) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }
      if (vMark > 0.5) { // a mark that faces away from the camera is folded up, so nobody ever sees a mirrored one through the glass
        mat4 kM = modelViewMatrix * bindMatrixInverse * boneMatX * bindMatrix; vec3 kP = (kM * vec4(pane * ${T.toFixed(3)}, 1.0)).xyz, kD = mat3(kM) * pane;
        if (dot(kD, kP) > 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }
      #endif`);
    s.fragmentShader = 'varying float vMark;\n' + DEEP_IN + s.fragmentShader
      .replace('#include <map_fragment>', '').replace('#include <color_fragment>', 'diffuseColor.rgb = deepen(vColor.rgb, vMark > 0.5 ? vec3(1.0, 0.0, 0.0) : texture2D(map, abs(vMapUv)).rgb);')
      .replace('#include <opaque_fragment>', `if (dot(vMapUv, vMapUv) < 1e-6 && abs(dot(normalize(vNormal), normalize(vViewPosition))) < 0.025) discard; // the same for the inner faces of the frame
        outgoingLight = mix(outgoingLight, diffuseColor.rgb, vMark > 0.5 ? 0.92 : 0.28); if (vMark > 0.5) outgoingLight = min(outgoingLight, diffuseColor.rgb * 1.06); // the marks are plain enamel: no sky on their sides, so they stay one clear shape
         outgoingLight = max(outgoingLight, diffuseColor.rgb * (vMark > 0.5 ? vec3(0.95, 0.80, 0.88) : vec3(0.84, 0.74, 0.90))); // it glows a little of its own, and its shade turns in hue, never grey
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'kart_item_box_frame'; return m;
}
function glassMat() {
  if (GLASS) return GLASS;
  const m = GLASS = new THREE.MeshBasicMaterial({ vertexColors: true, map: faceTex(), transparent: true, depthWrite: false, fog: false });
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // true tinted glass: colour * (what is behind + alpha). Grass turns rose, never mud
  m.onBeforeCompile = (s) => {
    const V = 'varying vec3 vN2; varying vec3 vP2; varying vec2 vEdge; varying float vBroke;\n';
    s.vertexShader = 'attribute vec3 pane; attribute vec2 edge;\n' + V + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vBroke = 0.0; vEdge = edge;
      #ifdef USE_SKINNING
      { mat4 kA = getBoneMatrix(skinIndex.x), kB = getBoneMatrix(7.0 - skinIndex.x); vec4 kO = bindMatrix * vec4(0.0, 0.0, 0.0, 1.0); vBroke = smoothstep(0.002, 0.2, distance((kA * kO).xyz, (kB * kO).xyz)); transformed += pane * vBroke; } // the panes come apart into teeth as the corners part
      #endif`).replace('#include <project_vertex>', `#include <project_vertex>
      vec3 kN = normal;
      #ifdef USE_SKINNING
      kN = mat3(bindMatrixInverse * getBoneMatrix(skinIndex.x) * bindMatrix) * kN;
      #endif
      vN2 = normalMatrix * kN; vP2 = -mvPosition.xyz;`);
    s.fragmentShader = V + SHINE + s.fragmentShader
      .replace('#include <map_fragment>', '').replace('#include <color_fragment>', `
        vec3 kT = texture2D(map, abs(vMapUv)).rgb, kN = normalize(vN2); float kF = 1.0 - abs(dot(kN, normalize(vP2))); if (kF > 0.975) discard; // a pane seen exactly edge on would show as stray dots
        float kCut = vBroke * (1.0 - smoothstep(0.05, 0.13, vEdge.y - abs(vEdge.x))); // the fresh edges of the teeth catch the light
        vec3 kC = vColor.rgb; float kA = 0.24 + 0.3 * vBroke, kS = 0.0; kC *= mix(vec3(1.0), vec3(1.0, 0.65, 0.9), vBroke);
        if (vColor.a > 0.5) { kA = 0.34 + 0.2 * vBroke + 0.2 * kT.b * kT.b + 0.2 * kF * kF; kS = max(0.32 * shine(vMapUv, kN), kT.g * 0.6); } // a near pane: clear in the middle, stronger at its rim, with the reflection on it
        kS = max(kS, kCut * 0.8); diffuseColor = vec4(mix(kC, vec3(1.0), kS), kA + kS * 0.7); diffuseColor = mix(diffuseColor, vec4(1.0, 1.0, 1.0, 0.0), vBroke * smoothstep(0.72, 0.9, kF)); // a splinter seen edge on is gone, not a dotted line`);
  };
  m.customProgramCacheKey = () => 'kart_item_box_glass'; return m;
}
// the flash: a flat burst that always faces the camera. Its x scale is the size of the points, y the hole that eats it from inside, z how solid it is
function flashGeo() {
  const p = [], ix = [], n = 16, RAY = [1, 0.3, 0.5, 0.3]; for (let i = 0; i < n; i++) { const a = i / n * K.TAU + 0.2, r = RAY[i % 4]; p.push(Math.sin(a) * r, Math.cos(a) * r, 0, Math.sin(a), Math.cos(a), 1); const k = i * 2, q = (i * 2 + 2) % (n * 2); ix.push(k, k + 1, q, q, k + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
function flashMat() {
  if (FLASH) return FLASH;
  const m = FLASH = new THREE.MeshBasicMaterial({ color: turn(GOLD, 0, 1, 0.1), side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying float vR; varying float vA;\n' + s.vertexShader.replace('#include <project_vertex>', `vR = transformed.z > 0.5 ? 1.0 : 0.0; float kIn = length(modelMatrix[1]), kOut = length(modelMatrix[0]); vA = length(modelMatrix[2]);
      vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xyz += normalize(-mvPosition.xyz) * 0.9; mvPosition.xy += transformed.xy * (transformed.z > 0.5 ? min(kIn, kOut * 0.36) : kOut); gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = 'varying float vR; varying float vA;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.05, 0.45, vR)); diffuseColor.a = min(1.0, vA);');
  };
  m.customProgramCacheKey = () => 'kart_item_box_flash'; return m;
}

// ---------- one box. All its meshes hang under `spin`, so hiding or scaling `spin` is enough
let GEO = null;
const SHARDS = CORNERS.map((_, i) => 'shard' + i), MARKS = [0, 1, 2, 3].map((i) => 'mark' + i);
function box(M, x = 0, z = 0, tag = '') {
  GEO ??= { ...buildGeo(), flash: flashGeo() };
  const spin = M.joint('spin' + tag, null, [x, MID, z]); M.joint('cube' + tag, 'spin' + tag);
  const names = [...SHARDS, ...MARKS].map((n) => { M.joint(n + tag, 'cube' + tag); return n + tag; }), skeleton = new THREE.Skeleton(names.map((n) => M.J[n]));
  M.root.updateMatrixWorld(true); skeleton.calculateInverses();
  const skin = (geo, mat, name, order) => { const m = new THREE.SkinnedMesh(geo, mat); m.name = name + tag; m.renderOrder = order; m.boundingSphere = new THREE.Sphere(V3(), 2.8); spin.add(m); m.receiveShadow = false; m.updateMatrixWorld(true); m.bind(skeleton, m.matrixWorld); return m; };
  skin(GEO.frame, frameMat(), 'frame', 0).castShadow = true; skin(GEO.glass, glassMat(), 'glass', 1).castShadow = true; // a clean solid shadow shows a driver where the box hangs
  const f = new THREE.Mesh(GEO.flash, flashMat()); f.name = 'flash' + tag; f.visible = false; f.frustumCulled = false; f.renderOrder = 2; spin.add(f);
}

// ---------- motion
const AX = V3(), HIT = 0.35, BACK = 1.6, LOOP = 2.95;
const spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-9 * x) * Math.cos(x * 13));
function pose(g, J, t, anim, tag = '', ph = 0) {
  const spin = J['spin' + tag], cube = J['cube' + tag], T2 = t + ph, flash = spin.children.find((c) => c.name === 'flash' + tag);
  spin.position.y += Math.sin(T2 * 2.4) * 0.07; cube.rotation.set(0.1 + Math.sin(T2 * 1.3) * 0.13, 0.35 - T2 * 1.1, Math.cos(T2 * 1.1) * 0.1); // it turns upright, with a gentle nod
  const pane = spin.children.find((c) => c.name === 'glass' + tag); pane.castShadow = true; // the splinters throw no shadow, only the frame does
  flash.visible = false; if (anim !== 'break') return;
  const u = t % LOOP - HIT; if (u < 0) return;
  if (u < BACK - HIT) {
    pane.castShadow = u < 0.06;
    const f = clamp(u / 0.6, 0, 1), out = 1 - (1 - f) ** 2.6, size = Math.max(1e-3, 1 - sstep(0.6, 1, f));
    CORNERS.forEach((v, i) => { const s = J[SHARDS[i] + tag], far = 0.85 + (i * 5 % 8) * 0.05; s.position.copy(v).multiplyScalar(far * out).setY(v.y * far * out * 0.8 + 0.25 * out - 0.9 * f * f); s.quaternion.setFromAxisAngle(AX.set(v.z, v.x * 0.5, -v.x).normalize(), out * (2 + (i * 3 % 8) * 0.22)); s.scale.setScalar(size); });
    MARKS.forEach((n, i) => { const s = J[n + tag], N = FACES[i][0], k = clamp(u / 0.5, 0, 1); s.position.copy(N).multiplyScalar(0.55 * (1 - (1 - k) ** 3)); s.position.y += 0.5 * k; s.scale.setScalar(Math.max(1e-3, (1 + 0.35 * Math.sin(k * Math.PI)) * (1 - sstep(0.55, 1, k)))); });
    const k = u / 0.15; if (k < 1) { flash.visible = true; flash.scale.set(Math.max(0.001, (0.35 + 0.4 * (1 - (1 - k) ** 2)) * (1 - sstep(0.6, 1, k))), Math.max(0.001, 0.24 * Math.max(0, k - 0.3)), 1); }
  } else { const w = u - (BACK - HIT), s = Math.max(1e-3, spring(w)), q = Math.exp(-6 * w) * Math.sin(w * 15) * 0.16; spin.scale.set(s * (1 - q), s * (1 + q), s * (1 - q)); cube.rotation.y -= 5 * Math.exp(-4 * w); }
}

const build = ({ twin = false } = {}) => { const M = new K.Model('kart_item_box'); if (twin) { box(M, -0.85); box(M, 0.85, 0, '_b'); } else box(M); return M.bake(); };
const animate = (g, t, { anim = 'idle' } = {}) => { const J = g.userData.model.rest(); pose(g, J, t, anim); if (J.spin_b) pose(g, J, t, anim, '_b', anim === 'idle' ? 1.3 : 0); };
const hit = (x = 0, z = 0) => ({ type: 'cylinder', size: [0.8, 2.0], pos: [x, 0, z], sensor: true, note: 'drive through to collect' });
const ROW = [-1, 0, 1];

export default {
  id: 'kart_item_box', label: 'Item box', family: 'Items', old: 'kart_item_box',
  blurb: 'A jewel case of pink see-through glass in an enamel frame, with a thick white question mark on every side; it shatters when a kart drives through, then springs back.',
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
  notes: 'Joint `spin` is the game\'s spin node (y 1.2, as now). The meshes `frame`, `glass` and `flash` hang under it, so the present code works unchanged: hiding, turning or scaling `spin` moves the whole box. '
    + 'Joint `cube` does the slow turn; `shard0..7` are the eight frame corners with their glass, `mark0..3` the question marks (the old joint `star` is gone). `glass` and the marks need the materials made here; the glass tints what is behind it (its own blending, no fog). '
    + 'Drop the old colour cycling (it looks for meshes named `cube` and now finds only a joint): the box keeps its own colours. '
    + 'In `break` the hit is at 0.35 s, the flash lasts 0.15 s, the shards are gone 0.6 s after the hit and the growing back starts at 1.6 s: play them apart, with the respawn time between. Keep `flash` hidden otherwise, and let `glass` cast no shadow while the box is broken. '
    + 'Two draw calls a box, three during the flash; all boxes share geometry, texture and materials. Build one per box, or clear userData and clone with SkeletonUtils. The game collects within 1.9 m, wider than this hitbox.',
};

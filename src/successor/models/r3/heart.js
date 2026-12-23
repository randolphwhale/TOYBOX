// The heart: a cut and polished piece. A slim frame of bright rose, rounded at the side and with one crisp bevel, holds a full dome of red
// glass; light gathers low inside it, and one soft oval of light sits on its upper left lobe and slides a little as it turns.
// One mesh, one draw call, one small painted reflection, one small map of the glass, ready for gfx/instancing.js. Every curve comes from one drawn outline.
import * as K from '../kit.js';
import { shine } from './_pickups_shine.js';
const { mix, THREE } = K;

// red is the glass, frame the rose around it; deep, hot, shade and glint are shades of these two
const C = { red: '#f2163a', deep: '#a80634', hot: '#ff6a4a', frame: '#ff4a6b', edge: '#ff5e7c', wall: '#f0325a', shade: '#c0265a', glint: '#ffe2e0' };
const SPIN_Y = 0.15, MID = 0.4;                  // the game's spin node; middle of the heart above it
const SIDES = 18;                                // points along half the outline, closest where it bends most
// the section, from the edge inward: [how far in, how far out from the middle]
const S = { wall: [0, 0.028], side: [0.022, 0.08], bevel: [0.037, 0.1], seat: [0.054, 0.09], swell: 0.092 }; // the glass rises by swell above its seat

// ---------- the outline: right half, cleft to point. Both ends meet their mirror image in a clean corner
const HALF = new THREE.CurvePath();
for (const q of [
  [[0, 0.56], [0.055, 0.635], [0.115, 0.7], [0.205, 0.7]],
  [[0.205, 0.7], [0.32, 0.7], [0.4, 0.61], [0.4, 0.485]],
  [[0.4, 0.485], [0.4, 0.31], [0.2, 0.185], [0, 0]],
]) HALF.add(new THREE.CubicBezierCurve(...q.map((a) => new THREE.Vector2(...a))));
HALF.arcLengthDivisions = 600;
const TIP = 0.68; // sine of half the angle at the point
// the point at k (0 cleft, 1 point), moved inward by w, with the outline's outward normal. The two corners move along the mirror line
function edge(k, w = 0) {
  const p = HALF.getPointAt(k), t = HALF.getTangentAt(k), nx = -t.y, ny = t.x;
  return k === 0 || k === 1 ? { x: 0, y: p.y - w / ny, nx, ny } : p.x - nx * w > 0 ? { x: p.x - nx * w, y: p.y - ny * w, nx, ny } : { x: 0, y: w / TIP, nx, ny };
}
function stops() {
  const N = 600, sum = [0], out = [0]; let a = edge(0), j = 0;
  for (let i = 1; i <= N; i++) { const b = edge(i / N); sum.push(sum[i - 1] + 1.25 / N + Math.acos(Math.min(1, a.nx * b.nx + a.ny * b.ny))); a = b; }
  for (let i = 1; i < SIDES; i++) { while (sum[j] < sum[N] * i / SIDES) j++; out.push(j / N); }
  return [...out, 1];
}

// ---------- the glass: how deep a spot lies inside its own edge, as one smooth sum over the whole line. It is 0 on the line and has no
// ridges, so the lobes and the valley between them come out of the outline by themselves
function innerLine(w) { // the glass's edge in 240 even steps, right into both corners
  const p = Array.from({ length: 401 }, (_, i) => edge(i / 400, w)).filter((q, i) => q.x > 0 || i === 0 || i === 400), len = [0], out = [];
  for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
  for (let k = 0, i = 1; k < 240; k++) { const d = len.at(-1) * (k + 0.5) / 240; while (len[i] < d) i++; const a = p[i - 1], b = p[i], t = (d - len[i - 1]) / (len[i] - len[i - 1]); out.push({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), nx: mix(a.nx, b.nx, t), ny: mix(a.ny, b.ny, t) }); }
  return out;
}
const CY = 0.42;
let made = null; const GLASS = () => (made ??= glass(S));
function glass({ seat, swell }) {
  const line = innerLine(seat[0]);
  const depth = (x, y) => { let s = 0; for (const q of line) { const v = (y - q.y) ** 2 + 1e-9, a = (x - q.x) ** 2 + v, b = (x + q.x) ** 2 + v; s += 1 / (a * Math.sqrt(a)) + 1 / (b * Math.sqrt(b)); } return Math.sqrt(240 / s); };
  let most = 0; for (let x = 0; x < 0.3; x += 0.02) for (let y = 0.3; y < 0.6; y += 0.02) most = Math.max(most, depth(x, y));
  const deep = (x, y) => Math.min(1, depth(x, y) / most);
  return { line, deep, rise: (x, y) => seat[1] + swell * (1 - (1 - deep(x, y)) ** 1.9) };
}
// A small picture of the glass seen from the front: red and green hold the way it faces, blue how deep a spot lies inside the edge.
// It faces outward like one shallow lens, so a reflection crosses it in one piece, and rolls over a little more close to the edge, but not beside the cleft, where that would show the window twice
const NW = 128, NH = 128, NX = 0.4, NY = 0.72; // covers x from -NX to NX, y from 0 to NY
function glassMap({ line, deep }) {
  let A = new Float32Array(NW * NH * 3);
  for (let j = 0; j < NH; j++) for (let i = NW / 2; i < NW; i++) {
    const x = ((i + 0.5) / NW * 2 - 1) * NX, y = (j + 0.5) / NH * NY; let q = line[0], d = 9; for (const e of line) { const l = Math.hypot(e.x - x, e.y - y); if (l < d) { d = l; q = e; } }
    const inside = (x - q.x) * q.nx + (y - q.y) * q.ny < 0, roll = 0.3 * (y > CY ? 1 - Math.exp(-((x / 0.14) ** 2)) : 1) * Math.exp(-(((inside ? d : 0) / 0.03) ** 2)), a = x * 1.6 + q.nx * roll, b = (y - CY) * 1.5 + q.ny * roll;
    for (const [k, s] of [[(j * NW + i) * 3, 1], [(j * NW + NW - 1 - i) * 3, -1]]) { A[k] = a * s; A[k + 1] = b; A[k + 2] = inside ? deep(x, y) : 0; }
  }
  for (let pass = 0; pass < 4; pass++) { // three-tap blur, across then up
    const B = new Float32Array(A.length), step = pass % 2 ? NW : 1;
    for (let k = 0; k < NW * NH; k++) { const a = Math.max(0, k - step), b = Math.min(NW * NH - 1, k + step); for (const c of [0, 1, 2]) B[k * 3 + c] = (A[a * 3 + c] + A[k * 3 + c] * 2 + A[b * 3 + c]) / 4; } A = B;
  }
  const H = new Uint16Array(NW * NH * 4); for (let k = 0; k < NW * NH; k++) for (const c of [0, 1, 2]) H[k * 4 + c] = THREE.DataUtils.toHalfFloat(A[k * 3 + c]);
  const t = new THREE.DataTexture(H, NW, NH, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

function heart() {
  const P = [], N = [], K3 = [], T = [], idx = [], ks = stops(), col = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, new THREE.Color(v)])), G = GLASS();
  const put = (x, y, z, nx, ny, nz, c, glass) => { const l = Math.hypot(nx, ny, nz); P.push(x, y, z); N.push(nx / l, ny / l, nz / l); K3.push(c.r, c.g, c.b); T.push(...(glass ? [x / NX / 2 + 0.5 + (z < 0 ? 2 : 0), y / NY] : [c === col.wall ? -2 : -1, -1])); return P.length / 3 - 1; };
  for (const sx of [1, -1]) { // each half keeps its own points on the mirror line, so the cleft and the point are true creases
    const wall = {};
    for (const sz of [1, -1]) {
      const tri = (a, b, c) => (sx * sz < 0 ? idx.push(a, c, b) : idx.push(a, b, c));
      const strip = (A, B) => { for (let i = 0; i < A.length - 1; i++) { tri(A[i], B[i], B[i + 1]); tri(A[i], B[i + 1], A[i + 1]); } };
      const halve = (A, B) => { for (let i = 0; i < B.length - 1; i++) { const a = i * 2; tri(A[a], B[i], A[a + 1]); tri(A[a + 1], B[i], B[i + 1]); tri(A[a + 1], B[i + 1], A[a + 2]); } };
      const loop = ([w, z], out, up, c, glass) => ks.map((k) => { const q = edge(k, w); return put(q.x * sx, q.y, z * sz, q.nx * out * sx, q.ny * out, up * sz, col[c], glass); });
      const ring = (r, step) => ks.filter((_, i) => i % step === 0).map((k) => { const q = edge(k, S.seat[0]), x = q.x * r, y = CY + (q.y - CY) * r; return put(x * sx, y, G.rise(x, y) * sz, x * 0.4 * sx, (y - CY) * 0.4, sz, col.red, 1); });
      // the side turns softly into the bevel; the bevel has its own flat direction, so it alone catches the light
      const w = wall[sz] = loop(S.wall, 1, 0.2, 'wall'); strip(w, loop(S.side, 1, 1, 'wall'));
      strip(loop(S.side, 0.9, 0.9, 'edge'), loop(S.bevel, 0.6, 1, 'edge')); strip(loop(S.bevel, 0.05, 1, 'frame'), loop(S.seat, -0.25, 1, 'frame'));
      const g = [loop(S.seat, 0.4, 1, 'red', 1), ring(0.91, 1), ring(0.73, 1), ring(0.42, 2)], mid = put(0, CY, G.rise(0, CY) * sz, 0, 0, sz, col.red, 1);
      strip(g[0], g[1]); strip(g[1], g[2]); halve(g[2], g[3]); for (let i = 0; i < g[3].length - 1; i++) tri(g[3][i], mid, g[3][i + 1]);
    }
    for (let i = 0; i < SIDES; i++) { const [a, b, c, d] = [wall[-1][i], wall[1][i], wall[1][i + 1], wall[-1][i + 1]]; sx > 0 ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); }
  }
  const g = new THREE.BufferGeometry(), f = THREE.Float32BufferAttribute;
  g.setAttribute('position', new f(P, 3)); g.setAttribute('normal', new f(N, 3)); g.setAttribute('color', new f(K3, 3)); g.setAttribute('uv', new f(T, 2)); g.setIndex(idx); return g;
}

// ---------- the surface: the shared polished one with its own reflection picture, and with what glass does added on the face
// the picture: a calm room, bright overhead, a darker floor, and a glow coming back from below
const room = () => {
  const t = K.paint(64, 64, (g, w, h) => K.vgrad(g, w, h, [[0, 190], [0.12, 225], [0.24, 190], [0.36, 160], [0.52, 136], [0.62, 126], [0.76, 100], [0.86, 84], [0.93, 112], [1, 135]].map(([k, v]) => [k, `rgb(${v},${v},${v})`])));
  t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; return t;
};
function glaze() {
  const base = shine('#ffffff', { env: 'glass', vertexColors: true, low: C.shade, high: C.glint, shade: 0.42, glint: 0.65, fill: 0.8, spec: 0, rim: 0.012 }), pic = { value: room() }, bumps = { value: glassMap(GLASS()) };
  const wire = (m) => {
    const polish = m.onBeforeCompile, copy = m.clone;
    m.onBeforeCompile = (s, r) => {
      s.vertexShader = 'varying vec2 hUv; varying mat3 hAxes;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      hUv = uv; hAxes = normalMatrix;
      #ifdef USE_INSTANCING
        hAxes = normalMatrix * mat3(instanceMatrix);
      #endif`);
      // the glass is deeper red where it is thin under the frame, most of all under its top edge, and lit from inside low down
      s.fragmentShader = 'varying vec2 hUv; varying mat3 hAxes; uniform sampler2D hMap; uniform vec3 hDeep; uniform vec3 hHot; uniform vec3 hGlint;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `
      float hGlass = step(-0.5, hUv.x), hIn = 1.0, hSpot = 0.0;
      if (hGlass > 0.5) { float hB = step(1.5, hUv.x); vec3 hQ = texture2D(hMap, hUv - vec2(hB * 2.0, 0.0)).xyz; hIn = hQ.z; normal = normalize(hAxes * vec3(hQ.xy, 1.0 - 2.0 * hB)); }`).replace('#include <opaque_fragment>', `if (hGlass > 0.5) {
      float hY = hUv.y, hE = (1.0 - smoothstep(0.0, 0.3, hIn)) * mix(0.12, 0.7, smoothstep(0.35, 0.9, hY));
      float hG = exp(-pow((hIn - 0.36) / 0.24, 2.0)) * (1.0 - smoothstep(0.2, 0.66, hY));
      // the highlight is placed on the glass itself, so it is always whole: on the lobe to the viewer's left, sliding a little toward the viewer
      float hS = 1.0 - 2.0 * step(1.5, hUv.x); vec3 hV = normalize(normalize(vViewPosition) * hAxes);
      vec2 hP = vec2(((hUv.x - 1.0 + hS) - 0.5) * ${(NX * 2).toFixed(2)} * hS, hUv.y * ${NY.toFixed(2)}) - vec2(-0.215 + 0.06 * hV.x * hS, 0.505 + 0.04 * hV.y);
      hP = vec2(dot(hP, vec2(0.84, 0.54)), dot(hP, vec2(-0.54, 0.84))) / vec2(0.1, 0.06);
      float hD = dot(hP, hP); hSpot = min(0.96, 0.95 * (1.0 - smoothstep(0.0, 1.0, hD)) + 0.05 * exp(-hD * 0.4)) * smoothstep(-0.08, 0.16, hV.z * hS); // and gone from the side that faces away
      vec3 hC = mix(vec3(1.0), hDeep / max(diffuseColor.rgb, vec3(0.02)), min(hE, 1.0)), hL = hHot * hG * 0.5;
      outgoingLight = outgoingLight * hC + hL; diffuseColor.rgb = diffuseColor.rgb * hC + hL;
      outgoingLight = mix(outgoingLight, hGlint, hSpot); diffuseColor.rgb = mix(diffuseColor.rgb, hGlint, hSpot);
    }
    #include <opaque_fragment>`);
      polish(s, r); s.fragmentShader = s.fragmentShader.replace('outgoingLight = outgoingLight * (1.0 - sK.z)', 'sE = min(sE, hGlass > 0.5 ? 0.56 : mix(1.0, 0.7, clamp(-1.0 - hUv.x, 0.0, 1.0))); $&'); // the glass has its own highlight and the side is satin, so the bright ceiling stays on the bevel
      Object.assign(s.uniforms, { sEnv: pic, hMap: bumps, hDeep: { value: new THREE.Color(C.deep) }, hHot: { value: new THREE.Color(C.hot) }, hGlint: { value: new THREE.Color(C.glint) } });
    };
    m.customProgramCacheKey = () => 'pickupHeart'; m.clone = () => wire(copy()); return m; // the game's faded copies keep the glass
  };
  return wire(base.clone());
}

let shared = null; // every heart in a level uses the same shape and the same material
const parts = () => (shared ??= [heart(), glaze()]);

const TURN = Math.PI, swell = (u, c, w) => Math.exp(-(((u - c) / w) ** 2)); // one turn at the game's 2 rad/s
export default {
  id: 'heart', label: 'Heart', family: 'Items', old: 'heart',
  blurb: 'A full dome of red glass in a slim bevelled frame of bright rose, with light gathered low inside and one soft highlight that slides as it turns.',
  build() {
    const M = new K.Model('heart'); M.joint('spin', null, [0, SPIN_Y, 0]); M.joint('beat', 'spin', [0, MID, 0]);
    M.add(...parts(), 'beat', { p: [0, -MID, 0], name: 'heartMesh', receive: false });
    return M.bake();
  },
  anims: ['idle'],
  animate(group, t) {
    const J = group.userData.model.rest(); J.spin.rotation.y = t * 2; J.spin.position.y += 0.06 * Math.sin(t * 2);
    const u = (t / (TURN / 2)) % 1, b = swell(u, 0.3, 0.09) + 0.55 * swell(u, 0.55, 0.1);
    J.beat.scale.set(1 + 0.06 * b, 1 + 0.045 * b, 1 + 0.08 * b);
  },
  hitbox: [{ type: 'cylinder', size: [0.5, 1], sensor: true, note: 'pickup area, the same as now' }],
  views: [{ label: 'Heart' }],
  notes: 'One vertex-coloured mesh, one 64 px reflection picture and one 128 px map of the glass, one draw call; shape and material are shared by all hearts, so do not dispose them with a single heart. uv places the glass on that map (back + 2) and marks the frame (-1 polished, -2 satin). Joint "spin" is the game\'s spin node, at y 0.15 as now. Joint "beat" inside it carries the heartbeat; instanced hearts follow only "spin", so put the beat scale there in the game.',
};

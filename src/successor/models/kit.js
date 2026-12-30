// Successor modelling kit. Every remodelled piece (src/successor/models/pieces/*.js) is built with this and `three` only: nothing
// from the game is imported, so a piece can be reviewed on the gallery page and dropped into the game unchanged.
// First half: Lad's own tools (successor/style/pip/pip-looks-v5.html), so everything shares his shapes. Second half: materials with
// soft 3DS-style shading, sculpted organic bodies, hard-surface shapes, decals, joints and baking. Guide: dev/remodel/README.md
import * as THREE from 'three';
export const TAU = Math.PI * 2;
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// Average normals of vertices that share a position, so texture seams don't show. Hard edges (caps) stay hard.
export function smooth(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; (map.get(k) || map.set(k, []).get(k)).push(i); }
  const src = n.array.slice();
  for (const l of map.values()) if (l.length > 1) for (const i of l) {
    let x = 0, y = 0, z = 0; const ax = src[i * 3], ay = src[i * 3 + 1], az = src[i * 3 + 2];
    for (const j of l) { const bx = src[j * 3], by = src[j * 3 + 1], bz = src[j * 3 + 2]; if (ax * bx + ay * by + az * bz > 0.3) { x += bx; y += by; z += bz; } }
    const m = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / m, y / m, z / m);
  }
  return g;
}
// Grid of rings -> geometry. pt(u, v) returns a point; u goes around, v goes bottom to top.
export function skinGrid(seg, rings, pt, { capA = false, capB = false, vOf = (v) => v } = {}) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const q = pt((i % seg) / seg, j / rings); pos.push(q.x, q.y, q.z); uv.push(i / seg, vOf(j / rings)); }
  const w = seg + 1;
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, d, a, d, c); }
  const cap = (j, flip) => {
    const base = pos.length / 3; let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < seg; i++) { const o = (j * w + i) * 3; cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2]; }
    pos.push(cx / seg, cy / seg, cz / seg); uv.push(0.5, vOf(j / rings));
    for (let i = 0; i < seg; i++) { const o = (j * w + i) * 3; pos.push(pos[o], pos[o + 1], pos[o + 2]); uv.push(i / seg, vOf(j / rings)); }
    for (let i = 0; i < seg; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % seg); flip ? idx.push(base, b, a) : idx.push(base, a, b); }
  };
  if (capA) cap(0, true); if (capB) cap(rings, false);
  // make sure the surface faces outward
  let vol = 0; const A = V3(), B = V3(), C = V3();
  for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); C.fromArray(pos, idx[i + 2] * 3); vol += A.dot(B.cross(C)); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return smooth(g);
}
// Loft up the Y axis through rings [y, rx, rz, cz = 0, squareness = 2, cx = 0]. The front (+Z) sits in the middle of the texture.
export function loft(S, { seg = 24, rings = 0, capA = true, capB = true, f = null } = {}) {
  rings = rings || (S.length - 1);
  const at = (v) => {
    const x = v * (S.length - 1), i = Math.min(S.length - 2, Math.floor(x)), t = x - i, o = [];
    const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) { const D = k === 4 ? 2 : 0; o.push(cr(a[k] ?? D, b[k] ?? D, c[k] ?? D, d[k] ?? D, t)); }
    return o;
  };
  const y0 = S[0][0], y1 = S[S.length - 1][0];
  return skinGrid(seg, rings, (u, v) => {
    const [y, rx, rz, cz, e, cx] = at(v), a = u * TAU, s = -Math.sin(a), c = -Math.cos(a);
    let r = 1 / Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), 1 / e); if (f) r *= f(u, v, y);
    return V3(cx + s * Math.max(rx, 1e-4) * r, y, cz + c * Math.max(rz, 1e-4) * r);
  }, { capA, capB, vOf: (v) => (at(v)[0] - y0) / (y1 - y0) });
}
// Tube along points. w(v) = half width (sideways), h(v) = half thickness (along `up`).
export function tube(pts, w, h, { seg = 8, rings = 10, up = V3(0, 1, 0), closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const W = typeof w === 'function' ? w : () => w, H = typeof h === 'function' ? h : () => h;
  const fr = []; for (let j = 0; j <= rings; j++) { const v = j / rings, p = c.getPoint(closed ? v % 1 : v), T = c.getTangent(closed ? v % 1 : v), sd = T.clone().cross(up).normalize(), n = sd.clone().cross(T).normalize(); fr.push([p, sd, n]); }
  return skinGrid(seg, rings, (u, v) => { const [p, sd, n] = fr[Math.round(v * rings)], a = u * TAU; return p.clone().addScaledVector(sd, Math.cos(a) * W(v)).addScaledVector(n, Math.sin(a) * H(v)); }, { capA: !closed, capB: !closed, vOf: closed ? () => 0.55 : (v) => v });
}
export const ring = (y, rx, rz, w, h, o = {}) => { const pts = []; const n = o.n || 16; for (let i = 0; i < n; i++) { const a = i / n * TAU; pts.push(V3(Math.sin(a) * rx, y + (o.wob ? Math.sin(a * 2 + (o.ph || 0)) * o.wob : 0) + Math.cos(a) * (o.tilt || 0), -Math.cos(a) * rz + (o.cz || 0))); } return tube(pts, w, h, { closed: true, seg: o.seg || 10, rings: o.rings || 32, up: V3(0, 1, 0) }); };
// Tapered lock of hair: wide in the middle, pointed at the tip
export const lock = (pts, w, th, o = {}) => { const m = pts[Math.floor(pts.length / 2)].clone().sub(o.c || V3(0, 0, 0)).normalize(); const prof = (v) => Math.max(0.02, Math.pow(1 - v, o.pow || 0.7) * (0.62 + 0.75 * Math.sin(Math.min(1, v * 1.7) * Math.PI * 0.62))); return tube(pts, (v) => w * prof(v), (v) => th * prof(v), { seg: o.seg || 8, rings: o.rings || 9, up: m }); };
export function lumpy(g, fn) { const p = g.attributes.position, v = V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } return smooth(g); }

// Head: a sphere pushed around into a jaw, cheeks and nose. Its texture is projected from the front like a mask.
export function headGeo(o) {
  const g = new THREE.SphereGeometry(1, o.ws || 40, o.hs || 32); const p = g.attributes.position, uv = g.attributes.uv, M = 1.2;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const lo = Math.max(0, -y), fr = Math.max(0, z);
    x *= 1 - (o.jaw || 0) * Math.pow(lo, o.jawP || 2); z *= 1 - (o.jawZ || 0) * lo * lo;
    x += Math.sign(x) * (o.cheek || 0) * Math.exp(-(((y + 0.36) / 0.26) ** 2)) * Math.min(1, Math.abs(x) * 1.6) ;
    z *= z > 0 ? 1 - (o.flat || 0) * fr : 1;
    if (o.chin) { const k = Math.exp(-((x / 0.3) ** 2)) * sstep(0.55, 1, lo) * (z > -0.2 ? 1 : 0); z += o.chin * k; y -= o.chinY ? o.chinY * k : 0; }
    if (o.sock) z -= o.sock * fr * Math.exp(-(((Math.abs(x) - 0.36) / 0.22) ** 2) - (((y - 0.02) / 0.2) ** 2));
    if (o.nose && z > 0) { const n = o.nose, dy = y - n.y; z += n.a * Math.exp(-((x / n.sx) ** 2) - ((dy / (dy < 0 ? n.sy * 0.55 : n.sy)) ** 2)); }
    uv.setXY(i, (p.getZ(i) < -0.12 ? (x < 0 ? -1.14 : 1.14) : x) / (2 * M) + 0.5, y / (2 * M) + 0.5); // the back of the head uses plain skin
    p.setXYZ(i, x * o.r[0], y * o.r[1], z * o.r[2]);
  }
  smooth(g);
  if (o.soft) { // bend face normals outward from behind, so light falls across the face in one clean shape
    const n = g.attributes.normal, a = V3(), b = V3();
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(n, i); b.set(p.getX(i) * 0.9, p.getY(i) * 0.5, p.getZ(i) + o.r[2] * 0.5).normalize(); a.lerp(b, o.soft).normalize(); n.setXYZ(i, a.x, a.y, a.z); }
  }
  return g;
}

// ---------- painted textures
let texels = 0, texCount = 0;
export function paint(w, h, fn, { wrap = false } = {}) {
  if (typeof document === 'undefined') return null; // the tests that run without a browser
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; if (wrap) t.wrapT = THREE.RepeatWrapping; texels += w * h; texCount++; return t;
}
// face canvas: centre is the middle of the head, x right, y up, 1 unit = head radius
export const facePaint = (size, fn) => paint(size, size, (g) => { g.translate(size / 2, size / 2); g.scale(size / 2.4, -size / 2.4); g.lineCap = g.lineJoin = 'round'; fn(g); });
export const hex = (c, a = 1) => { const n = new THREE.Color(c); return `rgba(${Math.round(255 * n.clone().convertLinearToSRGB().r)},${Math.round(255 * n.clone().convertLinearToSRGB().g)},${Math.round(255 * n.clone().convertLinearToSRGB().b)},${a})`; };
export function poly(g, pts, fill, close = true) { g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) { const q = pts[i]; q.length === 2 ? g.lineTo(...q) : q.length === 4 ? g.quadraticCurveTo(...q) : g.bezierCurveTo(...q); } if (close) g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }
export function line(g, pts, color, w) { poly(g, pts, null, false); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
export const oval = (g, x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fillStyle = fill; g.fill(); };
export function blob(g, x, y, r, color, a) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, hex(color, a)); q.addColorStop(1, hex(color, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
export function mottled(g, w, h, amt, seed = 3, blobs = 60, br = 0.12) { // hand-painted unevenness
  const r = rng(seed); for (let i = 0; i < blobs; i++) { const x = r() * w, y = r() * h, q = (0.4 + r()) * br * w, d = r() < 0.5; for (const ox of [-w, 0, w]) blob(g, x + ox, y, q, d ? '#3a1408' : '#fff0c8', amt * r()); }
  const im = g.getImageData(0, 0, w, h), a = im.data; for (let i = 0; i < a.length; i += 4) { const k = 1 + (r() - 0.5) * amt * 0.9; a[i] *= k; a[i + 1] *= k; a[i + 2] *= k; } g.putImageData(im, 0, 0);
}
export function vgrad(g, w, h, stops) { const q = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h); }


// ===================================================================
// Second half: materials, sculpting, hard surfaces, decals, joints
// ===================================================================
export { THREE };
export const Y = V3(0, 1, 0);

// ---------- materials: Lad's two-tone shading with a softer edge, plus the small touches a 3DS game has (rim light, a painted
// highlight, a fake sky reflection). One extra texture read at most and no post effects, so it stays cheap.
const rampTex = (a, b) => { const w = 128, d = new Uint8Array(w); for (let i = 0; i < w; i++) d[i] = Math.round(255 * sstep(a, b, i / (w - 1))); const t = new THREE.DataTexture(d, w, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const ramps = {}; const rampOf = (k, a, b) => (ramps[k] ??= rampTex(a, b));
// finish:  [ramp, rim strength, spec strength, spec sharpness, sky reflection, sheen]
export const FINISH = {
  crisp: ['crisp', 0.0, 0, 20, 0],        // exactly Lad's cloth and skin
  skin: ['soft', 0.10, 0, 20, 0],         // bodies, faces, creatures
  cloth: ['soft', 0.14, 0, 20, 0],        // soft fuzzy edge
  matte: ['soft', 0.05, 0.05, 10, 0],     // wood, clay, stone
  satin: ['soft', 0.10, 0.13, 22, 0.05],  // painted toys, leather, beaks, hooves
  gloss: ['soft', 0.12, 0.5, 70, 0.2],  // car paint, shells, wet things
  metal: ['wide', 0.10, 0.65, 40, 0.75],  // chrome, brass, steel (colour the reflection with the base colour)
  rubber: ['wide', 0.08, 0.10, 12, 0.02],
};
const matCache = new Map();
// mat('#ff8a3d', { finish, map, side, transparent, opacity, emissive, glow, rim, spec, alphaTest })
export function mat(color = '#ffffff', o = {}) {
  const key = o.map || o.unique ? null : JSON.stringify([color, o]);
  if (key && matCache.has(key)) return matCache.get(key);
  const f = FINISH[o.finish || 'skin'] || FINISH.skin;
  const gm = f[0] === 'crisp' ? rampOf('crisp', 0.4, 0.44) : f[0] === 'wide' ? rampOf('wide', 0.28, 0.78) : rampOf('soft', 0.36, 0.58);
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), map: o.map || null, gradientMap: gm, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent || (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, alphaTest: o.alphaTest || 0, vertexColors: !!o.vertexColors });
  if (o.emissive || o.glow) { m.emissive = new THREE.Color(o.emissive || color); m.emissiveIntensity = o.glow ?? 1; if (o.map && o.glowMap !== false) m.emissiveMap = o.map; }
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset; }
  if (o.depthWrite === false) m.depthWrite = false;
  const u = { kRim: { value: o.rim ?? f[1] }, kSpec: { value: new THREE.Vector2(o.spec ?? f[2], o.sharp ?? f[3]) }, kEnv: { value: o.env ?? f[4] }, kMetal: { value: (o.finish === 'metal' ? 1 : 0) } };
  m.userData = { opts: { color, ...o }, u };
  if (u.kRim.value || u.kSpec.value.x || u.kEnv.value) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = 'uniform float kRim; uniform vec2 kSpec; uniform float kEnv; uniform float kMetal;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{
        vec3 kN = normalize(normal), kV = normalize(vViewPosition); float kF = 1.0 - clamp(dot(kN, kV), 0.0, 1.0);
        vec3 kNw = inverseTransformDirection(kN, viewMatrix);
        vec3 kTint = mix(vec3(1.0), diffuseColor.rgb * 1.5 + 0.06, kMetal);
        outgoingLight += (diffuseColor.rgb * 0.6 + 0.4) * kRim * pow(kF, 2.6) * (0.55 + 0.45 * kNw.y) * 1.6;
        #if NUM_DIR_LIGHTS > 0
          vec3 kH = normalize(directionalLights[0].direction + kV); float kS = pow(max(dot(kN, kH), 0.0), kSpec.y);
          outgoingLight += kTint * kSpec.x * smoothstep(0.12, 0.88, kS);
        #endif
        vec3 kR = inverseTransformDirection(reflect(-kV, kN), viewMatrix);
        vec3 kSky = mix(vec3(0.42, 0.40, 0.36), mix(vec3(0.78, 0.90, 1.0), vec3(0.55, 0.76, 1.0), clamp(kR.y, 0.0, 1.0)), smoothstep(-0.12, 0.10, kR.y));
        outgoingLight = mix(outgoingLight, kSky * kTint, kEnv * mix(0.05 + 0.95 * pow(kF, 2.2), 0.7 + 0.3 * kF, kMetal));
      }
      #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'kit3ds';
  }
  if (key) matCache.set(key, m); return m;
}
// a glowing, unlit colour (lamps, magic, engine flames)
export const glow = (color, o = {}) => { const k = 'G' + JSON.stringify([color, { ...o, map: 0 }]); if (!o.map && matCache.has(k)) return matCache.get(k); const m = new THREE.MeshBasicMaterial({ color, map: o.map || null, transparent: (o.opacity ?? 1) < 1 || !!o.additive || !!o.transparent, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, depthWrite: o.depthWrite ?? !((o.opacity ?? 1) < 1 || o.additive), blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending }); if (!o.map) matCache.set(k, m); return m; };
const vcs = new WeakMap(); // kept off userData, so any material can still be cloned
const vcMat = (m) => { let c = vcs.get(m); if (!c) { c = m.clone(); c.vertexColors = true; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData }; vcs.set(m, c); vcs.set(c, c); } return c; };

// ---------- vertex colour: painted-in shading. fn(x, y, z, nx, ny, nz) returns a brightness, or [r, g, b] multipliers, or a colour string
const _c = new THREE.Color();
export function tint(g, fn) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, old = g.attributes.color, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let q = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); if (typeof q === 'number') q = [q, q, q]; else if (typeof q === 'string') { _c.set(q); q = [_c.r, _c.g, _c.b]; }
    for (let k = 0; k < 3; k++) a[i * 3 + k] = q[k] * (old ? old.array[i * 3 + k] : 1);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
// soft contact darkening toward the bottom of a shape: y0 (dark) to y1 (clear). warm keeps the shade from going grey
export const shadeBelow = (g, y0, y1, dark = 0.72, warm = 0.06) => tint(g, (x, y) => { const k = mix(dark, 1, sstep(y0, y1, y)); return [k + (1 - k) * warm * 3, k, k + (1 - k) * warm]; });
// vertical gradient between two colours (use with a white material)
export const gradY = (g, y0, y1, c0, c1) => { const A = new THREE.Color(c0), B = new THREE.Color(c1); return tint(g, (x, y) => { const t = sstep(y0, y1, y); return [mix(A.r, B.r, t), mix(A.g, B.g, t), mix(A.b, B.b, t)]; }); };

// ---------- simple solids (all smooth shaded, centred on the origin unless noted)
export const ball = (rx, ry = rx, rz = rx, seg = 20) => { const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))); g.scale(rx, ry, rz); return smooth(g); };
// box with rounded edges; seg = how finely the rounding is cut (2 to 4)
export function rbox(w, h, d, r = 0.05, seg = 2) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4); const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(), p = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv, q = V3(), c = V3(), H = [w / 2, h / 2, d / 2];
  const f = (t, half) => { const k = Math.round((t + 0.5) * n), i = k <= seg ? k : k - 1; return k <= seg ? -half + (i / seg) * r : half - r + ((i - seg) / seg) * r; };
  for (let i = 0; i < p.count; i++) {
    q.set(f(p.getX(i), H[0]), f(p.getY(i), H[1]), f(p.getZ(i), H[2]));
    c.set(clamp(q.x, -H[0] + r, H[0] - r), clamp(q.y, -H[1] + r, H[1] - r), clamp(q.z, -H[2] + r, H[2] - r)); q.sub(c);
    // cube-sphere spacing keeps the corner facets even
    if (q.lengthSq() > 1e-12) { q.set(Math.tan(q.x / r * Math.PI / 4), Math.tan(q.y / r * Math.PI / 4), Math.tan(q.z / r * Math.PI / 4)).normalize(); } else q.set(N.getX(i), N.getY(i), N.getZ(i));
    N.setXYZ(i, q.x, q.y, q.z); p.setXYZ(i, c.x + q.x * r, c.y + q.y * r, c.z + q.z * r);
    const ax = Math.abs(q.x), ay = Math.abs(q.y), az = Math.abs(q.z); // world-metre box UVs
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), p.getZ(i)); else if (ax >= az) uv.setXY(i, p.getZ(i), p.getY(i)); else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return weld(g);
}
// merge identical vertices (position, normal and uv all equal)
export function weld(g) {
  const names = Object.keys(g.attributes), P = g.attributes.position, map = new Map(), idx = [], keep = [];
  const src = g.index; const n = src ? src.count : P.count;
  for (let k = 0; k < n; k++) { const i = src ? src.getX(k) : k; let key = ''; for (const nm of names) { const a = g.attributes[nm]; for (let c = 0; c < a.itemSize; c++) key += Math.round(a.array[i * a.itemSize + c] * 1e4) + ','; } let j = map.get(key); if (j === undefined) { j = keep.length; map.set(key, j); keep.push(i); } idx.push(j); }
  const out = new THREE.BufferGeometry(); for (const nm of names) { const a = g.attributes[nm], s = a.itemSize, d = new a.array.constructor(keep.length * s); keep.forEach((i, j) => { for (let c = 0; c < s; c++) d[j * s + c] = a.array[i * s + c]; }); out.setAttribute(nm, new THREE.BufferAttribute(d, s, a.normalized)); }
  const tri = []; for (let i = 0; i < idx.length; i += 3) if (idx[i] !== idx[i + 1] && idx[i + 1] !== idx[i + 2] && idx[i] !== idx[i + 2]) tri.push(idx[i], idx[i + 1], idx[i + 2]);
  out.setIndex(tri); return out;
}
// turned shape: profile [[radius, y], ...] from bottom to top. A third value of 1 marks a hard edge
export function lathe(prof, { seg = 24, smoothing = 3 } = {}) {
  const parts = []; let run = [prof[0]]; for (let i = 1; i < prof.length; i++) { run.push(prof[i]); if (prof[i][2] && i < prof.length - 1) { parts.push(run); run = [prof[i]]; } } parts.push(run);
  return merge(parts.map((r) => { const pts = r.map((q) => new THREE.Vector2(Math.max(0, q[0]), q[1])); const P = r.length > 2 && smoothing > 1 ? new THREE.SplineCurve(pts).getPoints((r.length - 1) * smoothing) : pts; for (const q of P) q.x = Math.max(0, q.x); return new THREE.LatheGeometry(P, seg); }));
}
// flat outline [[x, y], ...] pulled to a depth along Z with a rounded edge, centred on Z. holes: list of outlines. curve: smooth the outline
export function extrude(pts, depth, { bevel = 0.02, bevelSeg = 2, holes = [], curve = false, seg = 8 } = {}) {
  const path = (l, C) => { const s = new C(); if (curve) { const c = new THREE.CatmullRomCurve3(l.map((q) => V3(q[0], q[1], 0)), true, 'centripetal').getPoints(l.length * seg); c.pop(); s.setFromPoints(c.map((q) => new THREE.Vector2(q.x, q.y))); } else s.setFromPoints(l.map((q) => new THREE.Vector2(q[0], q[1]))); return s; };
  const s = path(pts, THREE.Shape); s.holes = holes.map((h) => path(h, THREE.Path));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bevelSeg, curveSegments: seg, steps: 1 }); g.translate(0, 0, -depth / 2 + bevel); return crease(g, 40);
}
// smooth normals everywhere except across edges sharper than `deg`
export function crease(g, deg = 40) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, F = [], map = new Map(), A = V3(), B = V3(), C = V3(), cos = Math.cos(deg * Math.PI / 180), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); F.push(B.clone().cross(C)); }
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < n; i++) { const k = key(i); (map.get(k) || map.set(k, []).get(k)).push((i / 3) | 0); }
  const U = F.map((f) => f.clone().normalize());
  for (let i = 0; i < n; i++) { const f = (i / 3) | 0; A.set(0, 0, 0); for (const j of map.get(key(i))) if (U[j].dot(U[f]) > cos) A.add(F[j]); A.normalize(); N.set([A.x, A.y, A.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return weld(g);
}

// ---------- transform and combine
export const place = (g, { p, r, s } = {}) => { const m = new THREE.Matrix4().compose(p ? (p.isVector3 ? p : V3(...p)) : V3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))), s ? (typeof s === 'number' ? V3(s, s, s) : V3(...s)) : V3(1, 1, 1)); g.applyMatrix4(m); if (m.determinant() < 0) flip(g); return g; };
export const flip = (g) => { if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } return g; };
export const mirrorX = (g) => { const c = g.clone(); c.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); return flip(c); };
export function merge(list) {
  list = list.filter(Boolean); const hasC = list.some((g) => g.attributes.color), hasS = list.some((g) => g.attributes.skinIndex); const P = [], N = [], T = [], C = [], SI = [], SW = [], I = [];
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals(); const b = P.length / 3, n = g.attributes.position.count; const cp = (a, o, size, d) => { if (a) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) o.push(a.getComponent(i, k)); else for (let i = 0; i < n * size; i++) o.push(typeof d === 'function' ? d(i) : d); };
    cp(g.attributes.position, P, 3); cp(g.attributes.normal, N, 3); cp(g.attributes.uv, T, 2, 0); if (hasC) cp(g.attributes.color, C, 3, 1); if (hasS) { cp(g.attributes.skinIndex, SI, 4, 0); cp(g.attributes.skinWeight, SW, 4, (i) => (i % 4 ? 0 : 1)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < n; i++) I.push(b + i);
  }
  const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2)); if (hasC) g.setAttribute('color', F(C, 3)); if (hasS) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', F(SW, 4)); } g.setIndex(I); return g;
}
// flat front projection: UV 0..1 covers the rectangle (cx, cy, w, h) seen from +Z. Points facing backwards get the corner texel (plain colour)
export function projectFront(g, { cx = 0, cy = 0, w = 1, h = w, back = 0 } = {}) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const b = n.getZ(i) < back; uv[i * 2] = b ? 0.004 : clamp((p.getX(i) - cx) / w + 0.5, 0.004, 0.996); uv[i * 2 + 1] = b ? 0.004 : clamp((p.getY(i) - cy) / h + 0.5, 0.004, 0.996); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// ---------- sculpt: organic bodies as one continuous skin. Blobs melt into each other (k = how softly), like clay, instead of
// balls stuck through balls. Each part may carry a colour (blended across the join) and a joint (so the skin bends with it).
//   { t: 'ball', p: [x,y,z], r: 0.3 | [rx,ry,rz], rot: [x,y,z] }      { t: 'limb', a: [..], b: [..], r: 0.1 | [ra, rb] }
//   { t: 'path', pts: [[x,y,z,r], ...] }   (a chain of limbs)          { t: 'box', p, s: [w,h,d], round: 0.05, rot }
//   { t: 'ring', p, r: [R, tube], rot }    common: k (0.05), color, joint, cut: true (carves away)
// opts: res (cells along the longest side, 24 to 48), color, mirror: true (copies every part with x != 0 to the other side; joint
// names ending in L/R swap), sharp (0..1, how crisp colour borders are)
export function sculpt(parts, { res = 32, color = '#ffffff', mirror = false, sharp = 0.6, k = 0.05, joints = null, pad = 0.02 } = {}) {
  const swap = (n) => (typeof n === 'string' ? n.replace(/L$/, '#').replace(/R$/, 'L').replace(/#$/, 'R') : n), L = [];
  const add = (q) => {
    if (q.t === 'path') { for (let i = 0; i < q.pts.length - 1; i++) { const a = q.pts[i], b = q.pts[i + 1]; L.push({ ...q, t: 'limb', a: a.slice(0, 3), b: b.slice(0, 3), r: [a[3], b[3]], k: i ? Math.max(0.002, Math.min(a[3], 0.02)) : q.k, joint: Array.isArray(q.joint) ? q.joint[Math.min(i, q.joint.length - 1)] : q.joint }); } } else L.push({ ...q });
  };
  for (const q of parts) {
    add(q);
    const m3 = (a) => a && [-a[0], ...a.slice(1)], off = q.t === 'path' ? q.pts.some((a) => Math.abs(a[0]) > 1e-4) : Math.abs((q.p || q.a)[0]) > 1e-4 || (q.b && Math.abs(q.b[0]) > 1e-4);
    if (mirror && off && q.mirror !== false) add({ ...q, p: m3(q.p), a: m3(q.a), b: m3(q.b), pts: q.pts && q.pts.map(m3), rot: q.rot && [q.rot[0], -q.rot[1], -q.rot[2]], joint: Array.isArray(q.joint) ? q.joint.map(swap) : swap(q.joint) });
  }
  const box = new THREE.Box3(), base = new THREE.Color(color);
  for (const q of L) {
    q.k = q.k ?? k; q.c = q.color ? new THREE.Color(q.color) : base; if (q.rot) q.inv = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...q.rot)).invert().elements;
    const R = q.t === 'limb' ? null : q.t === 'box' ? Math.hypot(...q.s) / 2 : q.t === 'ring' ? q.r[0] + q.r[1] : Math.max(...[].concat(q.r)); if (q.t === 'ball' && typeof q.r === 'number') q.r = [q.r, q.r, q.r];
    if (q.cut) continue;
    if (q.t === 'limb') { if (typeof q.r === 'number') q.r = [q.r, q.r]; box.expandByPoint(V3(...q.a).addScalar(q.r[0])).expandByPoint(V3(...q.a).addScalar(-q.r[0])).expandByPoint(V3(...q.b).addScalar(q.r[1])).expandByPoint(V3(...q.b).addScalar(-q.r[1])); }
    else if (q.t === 'ball' && !q.rot) { box.expandByPoint(V3(q.p[0] - q.r[0], q.p[1] - q.r[1], q.p[2] - q.r[2])); box.expandByPoint(V3(q.p[0] + q.r[0], q.p[1] + q.r[1], q.p[2] + q.r[2])); }
    else { box.expandByPoint(V3(...q.p).addScalar(R)); box.expandByPoint(V3(...q.p).addScalar(-R)); }
  }
  for (const q of L) if (q.cut && q.t === 'limb' && typeof q.r === 'number') q.r = [q.r, q.r];
  const one = (q, x, y, z) => {
    if (q.t === 'limb') { const [ax, ay, az] = q.a, bx = q.b[0] - ax, by = q.b[1] - ay, bz = q.b[2] - az; const h = clamp(((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz + 1e-9), 0, 1); return Math.hypot(x - ax - h * bx, y - ay - h * by, z - az - h * bz) - mix(q.r[0], q.r[1], h); }
    x -= q.p[0]; y -= q.p[1]; z -= q.p[2]; if (q.inv) { const e = q.inv, X = e[0] * x + e[4] * y + e[8] * z, Y2 = e[1] * x + e[5] * y + e[9] * z; z = e[2] * x + e[6] * y + e[10] * z; x = X; y = Y2; }
    if (q.t === 'box') { const r = q.round ?? 0.05, a = Math.abs(x) - q.s[0] / 2 + r, b = Math.abs(y) - q.s[1] / 2 + r, c = Math.abs(z) - q.s[2] / 2 + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; }
    if (q.t === 'ring') return Math.hypot(Math.hypot(x, z) - q.r[0], y) - q.r[1];
    const [a, b, c] = q.r, k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
  };
  const f = (x, y, z) => { let d = 1e3; for (const q of L) { const e = one(q, x, y, z); if (q.cut) { const h = Math.max(q.k - Math.abs(-e - d), 0) / Math.max(q.k, 1e-6); d = Math.max(d, -e) + h * h * q.k * 0.25; } else { const h = Math.max(q.k - Math.abs(e - d), 0) / Math.max(q.k, 1e-6); d = Math.min(d, e) - h * h * q.k * 0.25; } } return d; };
  const size = box.getSize(V3()), cell = Math.max(size.x, size.y, size.z) / res; box.expandByScalar(cell * 1.5 + pad); if (mirror) { const m = Math.max(-box.min.x, box.max.x); box.min.x = -m; box.max.x = m; } const S = box.getSize(V3());
  let nx = Math.ceil(S.x / cell); if (mirror && nx % 2) nx++; const ny = Math.ceil(S.y / cell), nz = Math.ceil(S.z / cell), ox = box.min.x - (nx * cell - S.x) / 2, oy = box.min.y, oz = box.min.z; const gx = nx + 1, gy = ny + 1, gz = nz + 1, D = new Float32Array(gx * gy * gz);
  for (let k2 = 0, i = 0; k2 < gz; k2++) for (let j = 0; j < gy; j++) for (let a = 0; a < gx; a++, i++) D[i] = f(ox + a * cell, oy + j * cell, oz + k2 * cell);
  const id = (a, b, c) => a + gx * (b + gy * c), vert = new Int32Array(D.length).fill(-1), pos = [], idx = [], n3 = V3();
  const grad = (x, y, z) => { const e = cell * 0.35; return n3.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)); };
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { // one vertex per crossed cell, then pulled onto the surface
    let m = 0, sx = 0, sy = 0, sz = 0, n = 0; const v = []; for (let q = 0; q < 8; q++) { const d = D[id(a + (q & 1), b + ((q >> 1) & 1), c + (q >> 2))]; v.push(d); if (d < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) { if (q & bit) continue; const w = q | bit; if ((v[q] < 0) === (v[w] < 0)) continue; const t = v[q] / (v[q] - v[w]); sx += (q & 1) + (bit === 1 ? t : 0); sy += ((q >> 1) & 1) + (bit === 2 ? t : 0); sz += (q >> 2) + (bit === 4 ? t : 0); n++; }
    let x = ox + (a + sx / n) * cell, y = oy + (b + sy / n) * cell, z = oz + (c + sz / n) * cell;
    for (let it = 0; it < 3; it++) { const d = f(x, y, z), g = grad(x, y, z), l = g.length() || 1, st = clamp(d, -cell * 0.5, cell * 0.5); x -= (g.x / l) * st; y -= (g.y / l) * st; z -= (g.z / l) * st; }
    vert[id(a, b, c)] = pos.length / 3; pos.push(x, y, z);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], ds = (i, j) => { const A = P(i), B = P(j); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); }; const t = ds(a, c) <= ds(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]; if (fl) t.reverse(); idx.push(...t); };
  for (let c = 1; c < nz; c++) for (let b = 1; b < ny; b++) for (let a = 1; a < nx; a++) {
    const d = D[id(a, b, c)] < 0;
    if (d !== D[id(a + 1, b, c)] < 0) quad(vert[id(a, b - 1, c - 1)], vert[id(a, b, c - 1)], vert[id(a, b, c)], vert[id(a, b - 1, c)], !d);
    if (d !== D[id(a, b + 1, c)] < 0) quad(vert[id(a - 1, b, c - 1)], vert[id(a - 1, b, c)], vert[id(a, b, c)], vert[id(a, b, c - 1)], !d);
    if (d !== D[id(a, b, c + 1)] < 0) quad(vert[id(a - 1, b - 1, c)], vert[id(a, b - 1, c)], vert[id(a, b, c)], vert[id(a - 1, b, c)], !d);
  }
  const N = [], C = [], T = [], SI = [], SW = [], anyC = L.some((q) => q.color), jl = joints && joints.map((j) => j.name ?? j);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2]; const g = grad(x, y, z).normalize(); N.push(g.x, g.y, g.z); T.push(x, y);
    const ds = L.filter((q) => !q.cut).map((q) => [one(q, x, y, z), q]).sort((a, b) => a[0] - b[0]), d0 = ds[0][0];
    if (anyC) { let r = 0, gg = 0, b = 0, w = 0; for (const [d, q] of ds) { const sp = Math.max(1e-3, q.k * (1.05 - sharp) * 0.5), e = Math.exp(-(d - d0) / sp) * (q.paint ?? 1); if (e < 1e-3) continue; r += q.c.r * e; gg += q.c.g * e; b += q.c.b * e; w += e; } C.push(r / w, gg / w, b / w); }
    if (jl) { const W = new Map(); for (const [d, q] of ds) { const e = Math.exp(-(d - d0) / Math.max(0.004, q.k * 0.45)); if (e > 1e-3 && q.joint != null) { const j = jl.indexOf(q.joint); if (j >= 0) W.set(j, (W.get(j) || 0) + e); } } const l = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0) || 1; for (let c = 0; c < 4; c++) { SI.push(l[c]?.[0] ?? 0); SW.push(l[c] ? l[c][1] / s : c || l.length ? 0 : 1); } }
  }
  const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2)); if (anyC) g.setAttribute('color', F(C, 3)); if (jl) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', F(SW, 4)); }
  g.setIndex(idx); let vol = 0; const A = V3(), B = V3(), E = V3(); for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); E.fromArray(pos, idx[i + 2] * 3); vol += A.dot(B.cross(E)); } if (vol < 0) flip(g); return g;
}

// ---------- decal: a painted picture laid on a curved surface (eyes, mouths, badges, numbers). Shoots a small grid at `target`
// (a geometry, or a list of them) from `from` toward `dir` and lifts it by `lift`. Returns a geometry with UV 0..1
export function decal(target, { from = [0, 0, 1], dir = [0, 0, -1], w = 0.2, h = w, roll = 0, nx = 8, ny = 8, lift = 0.004 } = {}) {
  const list = [].concat(target).map((g) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true); return m; }), d = V3(...dir).normalize(), o = V3(...from), rc = new THREE.Raycaster();
  const up0 = Math.abs(d.y) > 0.95 ? V3(0, 0, d.y > 0 ? 1 : -1) : V3(0, 1, 0), sd = d.clone().cross(up0).normalize(), up = sd.clone().cross(d).normalize(); sd.applyAxisAngle(d, roll); up.applyAxisAngle(d, roll);
  const pos = [], nor = [], uv = [], ok = [], idx = [], fall = V3(), p = V3();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny; p.copy(o).addScaledVector(sd, (u - 0.5) * w).addScaledVector(up, (v - 0.5) * h); rc.set(p, d); const hit = rc.intersectObjects(list, false)[0]; uv.push(u, v);
    if (hit) { const a = hit.object.geometry.attributes.normal, f = hit.face, n = V3().fromBufferAttribute(a, f.a), n2 = V3().fromBufferAttribute(a, f.b), n3 = V3().fromBufferAttribute(a, f.c), bc = THREE.Triangle.getBarycoord(hit.point, ...['a', 'b', 'c'].map((q) => V3().fromBufferAttribute(hit.object.geometry.attributes.position, f[q])), V3()); if (bc) { n.multiplyScalar(bc.x).addScaledVector(n2, bc.y).addScaledVector(n3, bc.z).normalize(); } if (n.dot(d) > 0) n.negate(); fall.copy(hit.point); pos.push(hit.point.x + n.x * lift, hit.point.y + n.y * lift, hit.point.z + n.z * lift); nor.push(n.x, n.y, n.z); ok.push(1); } else { pos.push(p.x, p.y, p.z); nor.push(-d.x, -d.y, -d.z); ok.push(0); }
  }
  const W = nx + 1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, b = a + 1, c = a + W, e = c + 1; if (ok[a] && ok[b] && ok[e]) idx.push(a, b, e); if (ok[a] && ok[e] && ok[c]) idx.push(a, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// The cheap way to put a picture on a plain body: a copy of the body's own front triangles, so it always fits, with the picture centred on
// (cx, cy) and w by h metres. For low-triangle models; use it with sticker() and stickerMat()
export function patch(geo, { cx = 0, cy = 0, w = 1, h = w, lift = 0.004 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, pos = [], nor = [], uv = [];
  for (let i = 0; i < P.count; i += 3) {
    const k = [i, i + 1, i + 2], us = k.map((q) => (P.getX(q) - cx) / w + 0.5), vs = k.map((q) => (P.getY(q) - cy) / h + 0.5);
    if (k.some((q) => N.getZ(q) < 0.02) || Math.max(...us) < 0 || Math.min(...us) > 1 || Math.max(...vs) < 0 || Math.min(...vs) > 1) continue;
    k.forEach((q, j) => { pos.push(P.getX(q) + N.getX(q) * lift, P.getY(q) + N.getY(q) * lift, P.getZ(q) + N.getZ(q) * lift); nor.push(N.getX(q), N.getY(q), N.getZ(q)); uv.push(us[j], vs[j]); });
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return o;
}
// picture for a decal: transparent canvas, drawn in units where (0,0) is the middle, x right, y up, and the edges are at -1 and 1
export const sticker = (size, fn, aspect = 1) => paint(Math.round(size * aspect), size, (g, w, h) => { g.translate(w / 2, h / 2); g.scale(h / 2, -h / 2); g.lineCap = g.lineJoin = 'round'; fn(g); });
// material for a decal: lit like the surface under it, never fights with it
export const stickerMat = (map, o = {}) => { const m = mat('#ffffff', { finish: o.finish || 'crisp', map, transparent: true, depthWrite: false, offset: 2, ...o }); m.alphaTest = 0.02; return m; };
// Lad-family eye, drawn into a sticker: open (0), shut (1), happy (2), angry (3), dizzy (4), wide (5). s = -1 left, 1 right (as seen from the front, x right)
export function eye(g, { s = 1, mode = 0, iris = '#15152a', white = '#ffffff', shine = '#ffffff', w = 0.62, h = 0.9, pupil = 0.64, look = [0, 0], lid = null, lidC = '#000000' } = {}) {
  if (mode === 1) return line(g, [[-w, -0.05], [0, -0.45, w, -0.05]], iris, 0.17);
  if (mode === 2) return line(g, [[-w, -0.25], [0, 0.6, w, -0.25]], iris, 0.19);
  if (mode === 4) { g.strokeStyle = iris; g.lineWidth = 0.13; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 2.2 * s, r = 0.06 + i / 40 * w; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); return undefined; }
  const pw = w * pupil * (mode === 5 ? 0.62 : 1), ph = h * pupil * (mode === 5 ? 0.62 : 1), px = -s * 0.04 + look[0], py = -0.04 + look[1];
  g.save(); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, TAU); g.clip(); oval(g, 0, 0, w, h, white); oval(g, px, py, pw, ph, iris); oval(g, px + pw * 0.28, py + ph * 0.4, pw * 0.38, ph * 0.32, shine);
  if (mode === 3 || lid != null) { const t = lid ?? 0.35; poly(g, [[-1.2, 1.2], [1.2, 1.2], [s * 1.2 > 0 ? 1.2 : 1.2, h * (1 - t) + (mode === 3 ? s * 0.42 : 0)], [-1.2, h * (1 - t) - (mode === 3 ? s * 0.42 : 0)]], lidC); }
  g.restore(); return undefined;
}

// ---------- model: joints, meshes and sockets
// const M = new Model('wobbler'); const body = M.joint('body', null, [0, 0.3, 0]); M.add(geo, material, body, { p, r, s });
export class Model {
  constructor(name = 'model') { this.root = new THREE.Group(); this.root.name = name; this.J = {}; this.root.userData.model = this; this.root.userData.J = this.J; }
  joint(name, parent = null, p = [0, 0, 0], r = null) { const b = new THREE.Bone(); b.name = name; b.position.set(...p); if (r) b.rotation.set(...r); (parent ? this.at(parent) : this.root).add(b); this.J[name] = b; b.userData.rest = { p: b.position.clone(), r: b.rotation.clone(), s: b.scale.clone() }; return b; }
  at(j) { return typeof j === 'string' ? this.J[j] : j || this.root; }
  add(geo, material, parent = null, { p, r, s, shadow = true, receive = true, keep = false, name = '', order = 0 } = {}) {
    if (!geo.attributes.normal) geo.computeVertexNormals(); const m = new THREE.Mesh(geo, geo.attributes.color && material.isMeshToonMaterial ? vcMat(material) : material);
    if (p) m.position.set(...(p.isVector3 ? p.toArray() : p)); if (r) m.rotation.set(...r); if (s) typeof s === 'number' ? m.scale.setScalar(s) : m.scale.set(...s);
    const see = material.transparent; m.castShadow = shadow && !see; m.receiveShadow = receive; m.name = name; m.renderOrder = order; m.userData.keep = keep || !!name; this.at(parent).add(m); return m;
  }
  // both sides at once: fn(side, 'L' | 'R'). L is -X, as on Lad: the left side of the picture when it faces you
  each(fn) { fn(-1, 'L'); fn(1, 'R'); }
  // bendy mesh: geo in root space (at rest), joints = names. Weights come from sculpt({ joints }) or from weight(x, y, z) -> { joint: w }
  skin(geo, material, joints, { weight = null, ...o } = {}) {
    if (weight) { const p = geo.attributes.position, si = [], sw = []; for (let i = 0; i < p.count; i++) { const w = Object.entries(weight(p.getX(i), p.getY(i), p.getZ(i))).filter((q) => q[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((a, b) => a + b[1], 0) || 1; for (let c = 0; c < 4; c++) { si.push(w[c] ? Math.max(0, joints.indexOf(w[c][0])) : 0); sw.push(w[c] ? w[c][1] / t : 0); } } geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
    const m = new THREE.SkinnedMesh(geo, geo.attributes.color ? vcMat(material) : material); m.castShadow = o.shadow !== false && !material.transparent; m.receiveShadow = o.receive !== false; m.name = o.name || ''; m.frustumCulled = false; this.root.add(m); this.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(joints.map((n) => this.J[n])), m.matrixWorld); return m;
  }
  socket(name, parent, p = [0, 0, 0], r = [0, 0, 0]) { const o = new THREE.Object3D(); o.name = name; o.position.set(...p); o.rotation.set(...r); this.at(parent).add(o); this.J[name] = o; return o; }
  // put every joint back to rest; call first in animate(), then set only what moves
  rest() { for (const k in this.J) { const b = this.J[k], q = b.userData.rest; if (q) { b.position.copy(q.p); b.rotation.copy(q.r); b.scale.copy(q.s); } } return this.J; }
  // merge the still meshes under each joint by material: fewer draw calls. Call last in build()
  bake() {
    const visit = (o) => {
      const by = new Map(); for (const c of [...o.children]) { if (c.isMesh && !c.isSkinnedMesh && !c.userData.keep && !c.children.length) { const k = c.material.uuid + c.castShadow + c.receiveShadow + c.renderOrder; (by.get(k) || by.set(k, []).get(k)).push(c); } else visit(c); }
      for (const l of by.values()) if (l.length > 1) { const g = merge(l.map((m) => { m.updateMatrix(); const q = m.geometry.clone().applyMatrix4(m.matrix); return m.matrix.determinant() < 0 ? flip(q) : q; })), m = new THREE.Mesh(g, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; m.renderOrder = l[0].renderOrder; l.forEach((q) => o.remove(q)); o.add(m); }
    }; visit(this.root); return this.root;
  }
}
// triangles, draw calls and textures of a finished model
export function stats(root) { let tris = 0, draws = 0; const tex = new Set(); root.traverse((o) => { if (!o.isMesh || !o.visible) return; draws++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; for (const m of [].concat(o.material)) if (m.map) tex.add(m.map); }); return { tris: Math.round(tris), draws, textures: tex.size }; }

// ---------- animation helpers
export const wave = (t, hz = 1, ph = 0) => Math.sin((t * hz + ph) * TAU);
export const ease = (t) => t * t * (3 - 2 * t);
// a hop cycle: returns { y: 0..1 height, squash: -1 (stretched) .. 1 (squashed) } for a phase 0..1
export function hop(u, crouch = 0.22) { u = ((u % 1) + 1) % 1; if (u < crouch) { const k = u / crouch; return { y: 0, squash: Math.sin(k * Math.PI) }; } const k = (u - crouch) / (1 - crouch); return { y: 4 * k * (1 - k), squash: -0.55 * Math.abs(1 - 2 * k) }; }
// damped wobble after a hit at time 0 (use for bounce reactions): 1 at the start, ringing down to 0
export const jelly = (t, hz = 5, damp = 5) => (t < 0 ? 0 : Math.exp(-t * damp) * Math.cos(t * hz * TAU));
export const squash = (o, k) => { o.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); return o; };

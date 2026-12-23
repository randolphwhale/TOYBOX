// Water that MOVES: the falling sheet, the whirlpool and everything that drifts (foam puffs, spray, swooshes). Used by waterfall.js,
// current.js and whirl.js. It takes its colours, light and clock from _water.js, so tickWater(t) is all it takes to animate them.
//
//   fallMat(speed)                falling water: painted streaks sliding down, foam at the lip and at the foot. Needs the attribute aA.
//   whirlMat({ R, arms, ... })    a turning funnel: the spiral swells and the foam bands on them move together.
//   motes(list, look)             ONE mesh holding many small bodies which each travel along their own line, for ever, in the shader.
//   leafGeo(size)                 a curled leaf that floats along.
import { THREE, V3, TAU, rng, mix, smooth, warp, extrude } from '../worldkit.js';
import { WATER } from './_water.js';

const HEAD = 'uniform float uT; uniform vec3 uShal, uMid, uDeep, uSkyC, uSun;\n';
const WHITE = 'vec3(0.97, 1.0, 1.0)';
const MATS = new Map();
function make(key, vert, frag, { decl = '', uniforms = {}, vdecl = '', transparent = true, side = THREE.FrontSide } = {}) {
  const id = key + JSON.stringify(uniforms, (k, v) => (v && v.isTexture ? 0 : v)); if (MATS.has(id)) return MATS.get(id);
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent, side }); m.depthWrite = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WATER, uniforms);
    s.vertexShader = HEAD + decl + vdecl + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + vert[0]).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert[1]);
    s.fragmentShader = HEAD + decl + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 lit = sqrt(sqrt(max(outgoingLight, 0.0))); vec3 col; float al = 1.0;\n${frag}\n outgoingLight = col * lit; diffuseColor.a = al; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'tbFlow' + key; m.userData.water = true; MATS.set(id, m); return m;
}

// ------------------------------------------------------------------ the streak picture: 2 m wide, 4 m long, tiles both ways
// R narrow bright strokes   G broad light ribbons   B broad deep ribbons. Kept soft here and cut to a clean painted edge in the shader.
let STREAK;
function streakTex() {
  if (STREAK) return STREAK; const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), out = g.createImageData(W, H);
  // strokes sit one to a column, so they never crowd or cross
  const lay = (ch, n, seed, w0, w1, l0, l1, blur) => {
    const R = rng(seed); g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.filter = `blur(${blur}px)`;
    for (let i = 0; i < n; i++) { const x = (i + 0.5 + (R() - 0.5) * 0.5) * W / n, y = ((i * 0.618 + R() * 0.15) % 1) * H, w = mix(w0, w1, R()), l = mix(l0, l1, R());
      for (const a of [-W, 0, W]) for (const b of [-H, 0, H]) { if (x + a < -w || x + a > W + w || y + b < -l || y + b > H + l) continue; g.beginPath(); g.moveTo(x + a, y + b - l / 2); g.bezierCurveTo(x + a + w * 0.3, y + b - l * 0.2, x + a + w / 2, y + b + l * 0.2, x + a + w / 2, y + b + l / 2 - w / 2); g.arc(x + a, y + b + l / 2 - w / 2, w / 2, 0, Math.PI); g.bezierCurveTo(x + a - w / 2, y + b + l * 0.2, x + a - w * 0.3, y + b - l * 0.2, x + a, y + b - l / 2); g.fill(); } }
    const d = g.getImageData(0, 0, W, H).data; for (let i = 0; i < d.length; i += 4) { out.data[i + ch] = d[i]; out.data[i + 3] = 255; }
  };
  lay(0, 8, 4, 4, 7.5, 35, 105, 0.9); lay(1, 6, 9, 9, 15, 85, 165, 1.5); lay(2, 5, 31, 10, 17, 100, 190, 2.5);
  g.filter = 'none'; g.putImageData(out, 0, 0); const t = STREAK = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.flipY = false; return t;
}

// ------------------------------------------------------------------ falling water. aA = [metres across, metres along the path (0 = where it tips over), metres above the foot, 0 valley .. 1 crest of a strand]
export const fallMat = (speed = 2.6) => make('fall', ['', 'vA = aA; vNw = normalize(mat3(modelMatrix) * objectNormal);'], `
  float up = normalize(vNw).y; vec2 p = vA.xy, q = vec2(p.x + 0.05 * sin(p.y * 1.7 + p.x * 2.0), p.y);
  vec3 s1 = texture2D(uTex, vec2(q.x * 0.5, (q.y - uT * uV) * 0.25)).rgb, s2 = texture2D(uTex, vec2(q.x * 0.5 + 0.43, (q.y - uT * uV * 1.28) * 0.25 + 0.31)).rgb;
  float aw = fwidth(p.x) * 6.0, w = 0.1 + min(aw, 0.3);
  col = mix(uMid, uShal, 0.12 + 0.5 * vA.w); col = mix(col, uDeep, 0.34 * (1.0 - vA.w) * (1.0 - vA.w));
  col = mix(col, uDeep, 0.3 * smoothstep(0.3, 0.7, s1.b));
  col = mix(col, mix(uShal, uSkyC, 0.55), 0.62 * smoothstep(0.5 - w, 0.5 + w, s2.g));
  float calm = sin(p.x * 1.15 + 2.0 + 1.6 * sin(p.x * 0.43)); // now and then a quieter, bluer stretch, so a wide fall has big shapes as well as small
  float st = max(smoothstep(0.5 - w, 0.5 + w, s1.r), 0.75 * smoothstep(0.5 - w, 0.5 + w, s2.r + min(0.0, calm + 0.35))); col = mix(col, uDeep, 0.16 * smoothstep(0.1, 0.9, -calm));
  // the lip: rounded fingers of foam that reach down, breathe, and break into the streaks
  float c = p.x / 0.37, i = floor(c), f = fract(c) - 0.5, h1 = fract(sin(i * 12.99) * 43758.5), reach = 0.12 + 0.34 * h1 + 0.14 * calm + 0.05 * sin(uT * 2.3 + i * 2.1);
  float lip = p.y - reach + 1.5 * f * f, la = 0.02 + fwidth(lip);
  float foam = (1.0 - smoothstep(-la, la, lip)) * smoothstep(-la, la, p.y + 0.2 - 0.5 * abs(fract(p.x / 0.5 + 0.3) - 0.5));
  // the foot: scallops that climb and sink again where the water lands
  float d = p.x / 0.45 + 0.27, j = floor(d), e = fract(d) - 0.5, h2 = fract(sin(j * 78.2) * 24634.6), rise = 0.36 + 0.2 * h2 + 0.09 * calm + 0.07 * sin(uT * 3.1 + j * 1.7);
  float ft = vA.z - rise + 1.3 * e * e, fa = 0.02 + fwidth(ft); foam = max(foam, 1.0 - smoothstep(-fa, fa, ft));
  float wash = max(1.0 - smoothstep(0.0, 0.16, ft), (1.0 - smoothstep(0.0, 0.14, lip)) * step(0.0, p.y)) * 0.4;
  col = mix(col, ${WHITE}, max(max(st * 0.95, foam), wash)); al = mix(0.9, 1.0, max(st, foam)); if (vA.w < -0.5) { col = mix(uMid, uShal, 0.45); al = 1.0; }
  lit *= mix(0.97, 1.05, up * 0.5 + 0.5);`, {
  decl: 'varying vec4 vA; varying vec3 vNw; uniform float uV; uniform sampler2D uTex;\n', vdecl: 'attribute vec4 aA;\n', uniforms: { uV: { value: speed }, uTex: { value: streakTex() } } });

// ------------------------------------------------------------------ the funnel. aA = [0 inside .. 1 outer shell, 0..1 on the foam lip, how strongly it swells (metres), depth 0 top .. 1 bottom]
// Both the swells and the foam follow one spiral: angle - twist * ln(radius) - turn * time. It winds inward as it turns.
const SPIRAL = `
varying vec4 vA; varying vec3 vP, vNw; uniform float uR, uArms, uTwist, uTurn, uDir, uLobes;
float ang(vec2 p) { return atan(p.y * uDir, p.x); }
float phase(vec2 p) { return ang(p) - uTwist * log(max(length(p), 0.05) / uR) - uT * uTurn; }
`;
export const whirlMat = ({ R, arms = 3, twist = 1.9, turn = 1.1, dir = 1 }) => make('whirl', [`
  { vec2 q = position.xz; float r = max(length(q), 0.05), ph = phase(q) * uArms, g = -sin(ph) * aA.z * uArms; vec3 T = vec3(-q.y, 0.0, q.x) / r, B = cross(objectNormal, T);
    float slope = sqrt(max(0.0, 1.0 - B.y * B.y)) * sign(dot(B.xz, q)); objectNormal = normalize(objectNormal - T * g * uDir / r + B * g * uTwist * slope / r); }`, `
  vA = aA; vP = position; vNw = normalize(mat3(modelMatrix) * objectNormal);
  transformed += normal * aA.z * cos(phase(position.xz) * uArms);
  { float lo = abs(cos((ang(position.xz) - uT * uTurn * 0.5) * uLobes * 0.5)); transformed += normal * aA.y * (0.1 * lo - 0.03 + 0.02 * sin(uT * 2.0 + ang(position.xz) * 3.0)); }`], `
  vec2 q = vP.xz; float r = length(q), a = ang(q), L = -log(max(r, 0.05) / uR), ph = phase(q), up = normalize(vNw).y;
  float dp = clamp(vA.w, 0.0, 1.0), aw = 0.03 + min(0.4, fwidth(r) * 1.5 / max(r, 0.05) * uArms), wave = cos(ph * uArms);
  col = mix(mix(uShal, uMid, smoothstep(0.0, 0.42, dp)), uDeep, smoothstep(0.3, 0.92, dp));
  col = mix(col, uDeep * 0.55, smoothstep(0.86, 1.0, dp) * (1.0 - vA.x));
  col = mix(col, mix(uShal, uSkyC, 0.3), 0.3 * smoothstep(-0.2, 0.9, wave) * (1.0 - 0.6 * dp)); col = mix(col, uDeep, 0.22 * smoothstep(0.1, 1.0, -wave));
  // the foam bands: one on the crest of every swell, scalloped on the side that trails, thinning towards the eye
  float bump = abs(sin(L * uR * 1.9 + uT * uTurn * 1.4));
  float wid = mix(0.3, 0.17, smoothstep(0.0, 1.0, dp)), sd = asin(clamp(sin((ph * uArms) * 0.5), -1.0, 1.0)) / 3.14159;
  float lead = sd + wid * 0.5, trail = wid * 0.5 * (0.62 + 0.42 * bump) - sd, band = min(lead, trail), ba = 0.008 + fwidth(band) * 0.8; ba = min(ba, 0.08);
  float foam = smoothstep(-ba, ba, band) * (1.0 - vA.x), thinb = smoothstep(-ba, ba, 0.03 - abs(fract((ph * uArms + 1.9) / 6.28318 + 0.5) - 0.5)) * smoothstep(0.02, 0.2, dp);
  float shell = smoothstep(-ba, ba, wid * 0.36 - abs(sd));
  col = mix(col, mix(uShal, uSkyC, 0.6), thinb * 0.6 * (1.0 - vA.x)); col = mix(col, mix(uShal, uSkyC, 0.6), shell * vA.x * 0.8);
  // the lip
  float lo = abs(cos((a - uT * uTurn * 0.5) * uLobes * 0.5)), rim = vA.y - 0.5 + 0.26 * lo, ra = 0.03 + fwidth(rim) * 0.7; foam = max(foam, smoothstep(-ra, ra, rim)); col = mix(col, uSkyC, 0.45 * smoothstep(-0.19, -0.13, rim) * smoothstep(0.02, 0.2, vA.y));
  col = mix(col, ${WHITE}, foam * 0.97); lit *= mix(0.94, 1.05, up * 0.5 + 0.5);`, {
  decl: SPIRAL, vdecl: 'attribute vec4 aA;\n', uniforms: { uR: { value: R }, uArms: { value: arms }, uTwist: { value: twist }, uTurn: { value: turn }, uDir: { value: dir }, uLobes: { value: Math.max(6, Math.round(TAU * R / (R > 5 ? 1.1 : 0.8))) } } });

// ------------------------------------------------------------------ motes: { geo, c: [x,y,z] start, v: [x,y,z] metres per second, life: seconds (0 = stays, only breathes), ph: 0..1, g: gravity, tint: 0 white .. 1 aqua (or fn), a: opacity (or fn), sway: metres }
const MOTE = ['', `
  { float k = aB.w > 0.0 ? fract(uT / aB.w + aA.w) : 0.0, tt = k * aB.w, s = aB.w > 0.0 ? smoothstep(0.0, aC.y, k) * (1.0 - smoothstep(1.0 - aC.y, 1.0, k)) : 1.0 + 0.06 * sin(uT * 3.3 + aA.w * 40.0);
    transformed = transformed * s + aA.xyz + aB.xyz * tt; transformed.y -= 0.5 * aC.x * tt * tt; float ws = aA.w * 50.0 + uT * 1.7; transformed.xy += vec2(sin(ws), cos(ws * 0.83)) * aC.z; }
  vS = aS; vNw = normalize(mat3(modelMatrix) * objectNormal);`];
const moteMat = (solid) => make('mote' + solid, MOTE, `
  float up = normalize(vNw).y * 0.5 + 0.5; col = mix(mix(uMid, uSkyC, 0.62), ${WHITE}, smoothstep(0.12, 0.62, up)); col = mix(col, mix(uShal, uSkyC, 0.25), vS.x); al = vS.y; lit = mix(lit, vec3(1.0), 0.35);`, {
  decl: 'varying vec2 vS; varying vec3 vNw;\n', vdecl: 'attribute vec4 aA, aB; attribute vec3 aC; attribute vec2 aS;\n', transparent: !solid });
export function motes(list, { name = 'foam', solid = true, order = 0 } = {}) {
  const P = [], N = [], A = [], B = [], C = [], S = [], box = new THREE.Box3(), v = V3(), f = (x, p, d) => (typeof x === 'function' ? x(p) : x ?? d);
  for (const { geo, c, v: vel = [0, 0, 0], life = 0, ph = 0, g = 0, tint = 0, a = 1, sway = 0, ease = 0.2 } of list) { const G = geo.index ? geo.toNonIndexed() : geo, p = G.attributes.position, n = G.attributes.normal; G.computeBoundingBox();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); P.push(v.x, v.y, v.z); N.push(n.getX(i), n.getY(i), n.getZ(i)); A.push(...c, ph); B.push(...vel, life); C.push(g, ease, sway); S.push(f(tint, v, 0), f(a, v, 1)); }
    for (const k of life ? [0.12, 0.5, 0.88] : [0]) { const t = k * life, b = G.boundingBox.clone(); b.translate(v.set(c[0] + vel[0] * t, c[1] + vel[1] * t - g * t * t / 2, c[2] + vel[2] * t)); box.union(b); } }
  const o = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['aA', A, 4], ['aB', B, 4], ['aC', C, 3], ['aS', S, 2]]) o.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  o.boundingBox = box; o.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); o.userData.worldUV = true;
  const m = new THREE.Mesh(o, moteMat(solid)); m.name = name; m.renderOrder = order; m.castShadow = false; m.receiveShadow = false; return m;
}
// a puff of foam: a slightly squashed ball without the part that is under the ground
export const puff = (r, { seg = 10, cut = 0.66, sq = 0.86 } = {}) => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.6), 0, TAU, 0, Math.PI * cut); g.scale(1, sq, 1); return smooth(g, -1); };
export const drop = (r) => { const g = new THREE.IcosahedronGeometry(r, r < 0.075 ? 0 : 1); return smooth(g, -1); };
export const ribbonGeo = (attrs, idx) => { const g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); g.userData.worldUV = true; return g; };

// a plump leaf, lying flat, tip towards +X, curled up like a little boat
export function leafGeo(L = 0.6) {
  const o = [], n = 9; for (let i = 0; i <= n; i++) { const u = i / n; o.push([(u - 0.42) * L, -Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.9) * L * 0.3, 0]); } for (let i = n - 1; i > 0; i--) { const u = i / n; o.push([(u - 0.42) * L, Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.9) * L * 0.3, 0]); }
  const g = extrude(o, 0.05, { bevel: 0.02, round: 0, bseg: 1 }); g.rotateX(-Math.PI / 2); return warp(g, (v) => { v.y += (v.x * v.x) * 0.55 / L + (v.z * v.z) * 0.9 / L; }, 0.5);
}


// The faint body of a current. aA = [streak columns round the tube, metres along, metres to the nearer end, 0]
export const streamMat = (speed = 3) => { const m = make('stream', ['', 'vA = aA; vNw = normalize(mat3(modelMatrix) * objectNormal); vW = (modelMatrix * vec4(transformed, 1.0)).xyz;'], `
  float fade = smoothstep(0.0, 1.3, vA.z), face = abs(dot(normalize(vNw), normalize(cameraPosition - vW))), edge = pow(1.0 - face, 2.0);
  vec2 q = vec2(vA.x * 0.5 + 0.06 * sin(vA.y * 1.3 + vA.x * 3.14159), (vA.y - uT * uV) * 0.25);
  vec3 s = texture2D(uTex, vec2(q.x, q.y)).rgb; float st = smoothstep(0.35, 0.65, s.r), ba = smoothstep(0.3, 0.7, s.g);
  col = mix(mix(uMid, uShal, 0.7), uSkyC, max(max(edge * 0.6, ba * 0.5), st)); al = fade * max(max(0.2 + 0.36 * edge, ba * 0.3), st * 0.7); lit = mix(lit, vec3(1.0), 0.5);`, {
  decl: 'varying vec4 vA; varying vec3 vNw, vW; uniform float uV; uniform sampler2D uTex;\n', vdecl: 'attribute vec4 aA;\n', uniforms: { uV: { value: speed }, uTex: { value: streakTex() } }, side: THREE.DoubleSide }); m.depthWrite = false; return m; };

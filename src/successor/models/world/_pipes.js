// The glass pipe kit, shared by glass_mouth, glass_tube, glass_bend and glass_fork.
// Fixed by src/parts/glassPipes.js (never change): the axis runs 1.18 m above the ground, the glass is 0.99 m in radius and
// the sockets sit 2 m from the centre: back = -Z, forward = +Z, right = +X, left = -X. Each piece owns half of a joint.
// Glass = two shells only: the far side is drawn first, then whatever rides inside is seen through the near side.
import { THREE, M, C, V3, TAU, clamp, mix, sstep, smooth, lathe, extrude, ball, tint, tube } from '../worldkit.js';

export const AX = 1.18, R = 0.99, HALF = 2;
export const DIR = { back: [0, 0, -1], forward: [0, 0, 1], left: [-1, 0, 0], right: [1, 0, 0] };
const TONES = { // band, its shade, clear middle of the glass, tinted edge of the glass
  berry: [0xff4274, 0xc92c62, 0xd2f3ff, 0x2492f2], iris: [0x9468f5, 0x6a42cf, 0xffe6f6, 0xff5fb4], honey: [0xffa81c, 0xe07c10, 0xdcfff4, 0x12bba6],
  lagoon: [0x1cc4b4, 0x0f9488, 0xfff6d8, 0xffa23c], sky: [0x3f97f2, 0x2a6bcd, 0xf0eaff, 0x8a6cf2],
};
export const tones = (color = 'berry') => { const t = TONES[color] || (typeof color === 'number' ? [color, tint(color, -0.12), 0xd2f3ff, 0x2492f2] : TONES.berry); return { band: t[0], dark: t[1], core: t[2], edge: t[3], cream: 0xfff3d6, ice: tint(t[3], 0.27) }; };

// One glossy paint for every solid part. Colour is in the vertices and glows a little in itself, so shaded sides stay clean candy.
let TOY; export function toy() { if (TOY) return TOY; const b = M(0xffffff, { kind: 'gloss', tex: 'paint', emissive: 0xffffff, glow: 0.24 }); TOY = b.clone(); TOY.userData = { ...b.userData };
  TOY.onBeforeCompile = (s, q) => { b.onBeforeCompile(s, q); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); }; TOY.customProgramCacheKey = () => 'tbPipeToy'; return TOY; }
const shine = () => M(0xffffff, { kind: 'glow', opacity: 0.78 });
const GL = new Map();
// Vertex colour carries the pipe's direction (0.5 grey = none). The wall is judged across the pipe, so it looks equally thick from
// every angle: clear in the middle, a bright inner line, a deep tinted edge. A shorter vector = more dye in the glass (the horn).
function glassMat(T, back) {
  const key = T.core + '|' + T.edge + back; if (GL.has(key)) return GL.get(key);
  const m = M(0xffffff, { kind: 'glass', side: back ? THREE.BackSide : THREE.FrontSide }).clone(), u = { gCore: { value: new THREE.Color(T.core) }, gEdge: { value: new THREE.Color(T.edge) } };
  m.color.set(0xffffff); m.reflectivity = 0; m.envMap = null; m.depthWrite = false;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.fragmentShader = 'uniform vec3 gCore, gEdge; uniform mat3 normalMatrix;\n' + s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <opaque_fragment>', `{
      vec3 n = normalize(normal), V = normalize(vViewPosition), ax = normalMatrix * (vColor.rgb * 2.0 - 1.0); float al = length(ax);
      float dye = al > 0.3 ? clamp((1.0 - al) * 2.0, 0.0, 1.0) : 0.0; if (al > 0.3) { ax /= al; V = normalize(V - ax * dot(V, ax)); }
      float s = sqrt(max(0.0, 1.0 - pow(clamp(dot(n, V), 0.0, 1.0), 2.0)));
      float wall = smoothstep(0.83, 0.96, s), line = smoothstep(0.74, 0.83, s) * (1.0 - smoothstep(0.83, 0.90, s));
      float lum = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.3333)), 0.0, 1.0); lum = mix(0.35, 1.0, sqrt(lum));
      float up = (vec4(n, 0.0) * viewMatrix).y;
      vec3 c = mix(gCore, gEdge, smoothstep(0.35, 0.95, s)); c = mix(c, vec3(1.0), line * 0.7); c = mix(c, gEdge, dye * 0.8);
      diffuseColor.a = ${back ? 'mix(0.10, 0.34, wall)' : 'mix(0.10 + 0.16 * smoothstep(0.3, 0.8, s), 0.80, wall) + line * 0.22 + 0.10 * smoothstep(0.6, 1.0, up)'};
      diffuseColor.a = max(diffuseColor.a, dye * ${back ? '0.62' : '0.55'});
      outgoingLight = c * lum + ${back ? 'vec3(0.0)' : 'reflectedLight.directSpecular * 0.6'}; }
      #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'tbPipeGlass' + back; GL.set(key, m); return m;
}

// ---- pipe paths. surf(u, a, off) = a point on the glass: u 0..1 along, a = angle from the top towards the pipe's side.
const upv = V3(0, 1, 0);
function path(p, dir, len, rad = null) {
  const at = (u) => { const T = dir(u).normalize(); return { p: p(u), T, side: upv.clone().cross(T) }; };
  const surf = (u, a, off = 0) => { const f = at(u), q = rad ? rad(u, a) : [R, R, 0]; return f.p.addScaledVector(f.side, Math.sin(a) * (q[0] + off)).addScaledVector(upv, Math.cos(a) * (q[1] + off) + q[2]); };
  return { at, surf, len };
}
export const line = (A, B, rad) => { const a = V3(...A), b = V3(...B), d = b.clone().sub(a); return path((u) => a.clone().addScaledVector(d, u), () => d.clone(), d.length(), rad); };
export const elbow = (A, B) => { const c = new THREE.QuadraticBezierCurve3(V3(...A), V3(0, AX, 0), V3(...B)); return path((u) => c.getPoint(u), (u) => c.getTangent(u), 3.25); };
export const socket = (n, half = HALF) => [DIR[n][0] * half, AX, DIR[n][2] * half];

function grid(nu, na, pt, axis) {
  const pos = [], col = [], idx = [], w = na + 1;
  for (let j = 0; j <= nu; j++) for (let i = 0; i <= na; i++) { const q = pt(j / nu, i / na); pos.push(q.x, q.y, q.z); if (axis) { const T = axis(j / nu); col.push(T.x / 2 + 0.5, T.y / 2 + 0.5, T.z / 2 + 0.5); } }
  for (let j = 0; j < nu; j++) for (let i = 0; i < na; i++) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); smooth(g, -1);
  if (axis) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
export function shells(m, T, g) { for (const back of [true, false]) m.add(g, glassMat(T, back), { ao: false, shadow: false }); }
export function glass(m, T, P, { u0 = 0, u1 = 1, rings = 1, seg = 30, start = null, dye = null } = {}) {
  shells(m, T, grid(rings, seg, (v, i) => { const a = (i % 1) * TAU, s = start ? start(a) : u0; return P.surf(mix(s, u1, v), a); }, (v) => { const u = mix(u0, u1, v); return P.at(u).T.multiplyScalar(dye ? 1 - 0.5 * dye(u) : 1); }));
}
// Painted sky reflection: a long round-ended dab on each shoulder and a short one after it.
export function streaks(m, P, { u0 = 0.2, u1 = 0.8, rings = 10, sides = [-1, 1], w = 0.08, a = 0.8 } = {}) {
  const dab = (s, a0, b0, wd, n) => m.add(grid(n, 2, (v, i) => { const L = (b0 - a0) * P.len, k = Math.min(0.48, wd / L), x = v * n, c = 3, f = x < c ? k * (1 - Math.cos(x / c * Math.PI / 2)) : x > n - c ? 1 - k * (1 - Math.cos((n - x) / c * Math.PI / 2)) : mix(k, 1 - k, (x - c) / (n - 2 * c)), u = mix(a0, b0, f), e = x < c ? wd * Math.sin(x / c * Math.PI / 2) : x > n - c ? wd * Math.sin((n - x) / c * Math.PI / 2) : wd; return P.surf(u, s * a + (i * 2 - 1) * e, 0.012); }), shine(), { ao: false, shadow: false });
  for (const s of sides) { const L = u1 - u0; dab(s, u0, u0 + L * 0.74, w, rings); dab(s, u0 + L * 0.82, u1, w, 7); }
}
export const dabs = (m, P) => streaks(m, P, { u0: 0, u1: 1, sides: [1], w: 0.09 }); // one pair, on any surface
// Half a joint at socket n: thick glass lip, rubber gasket, bolted collar.
const turned = (pr, seg, fillet, steps = 1) => lathe([...pr, pr[0]], { seg, fillet, steps });
export function orient(g, d) { return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(upv, V3(...d))); }
export function joint(m, T, n, { half = HALF, foot = true, nuts = 8 } = {}) {
  const d = DIR[n], inw = d.map((x) => -x), p = [d[0] * half, AX, d[2] * half], o = (tone, q = {}) => ({ p, tone, ...q });
  m.add(orient(lathe([[0.99, 0.15], [0.89, 0.15], [0.89, 0], [0.995, 0]], { seg: 28, fillet: 0.025, steps: 1 }), inw), toy(), o(T.ice, { ao: false }));
  m.add(orient(lathe([[0.985, 0], [1.085, 0], [1.085, 0.07]], { seg: 28, fillet: 0.03, steps: 1 }), inw), toy(), o(T.cream));
  m.add(orient(turned([[0.98, 0.04, 0], [1.135, 0.04, 0.06], [1.135, 0.36, 0.06], [0.98, 0.42, 0]], 28, 0.05, 2), inw), toy(), o(T.band));
  bolts(m, T, p, inw, 0.2, 1.13, nuts);
  if (foot) saddle(m, T, p, d, 0.2);
}
export function bolts(m, T, p, inw, at, r = 1.13, n = 8) { const g = ball(0.085, 7, 4, 1, 0.62, 1), side = V3(...inw).cross(upv);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, k = V3().addScaledVector(side, Math.sin(a)).addScaledVector(upv, Math.cos(a)); m.add(orient(g.clone(), k.toArray()), toy(), { p: [p[0] + inw[0] * at + k.x * r, p[1] + k.y * r, p[2] + inw[2] * at + k.z * r], tone: T.cream }); } }
// Slim strap for the middle of long pipes
export function strap(m, T, p, d) { m.add(orient(turned([[0.98, -0.11], [1.06, -0.11, 0.05], [1.06, 0.11, 0.05], [0.98, 0.11]], 32, 0.03, 2), d), toy(), { p, tone: T.band }); saddle(m, T, p, d, 0, 1.05, 0.3); }
// Saddle foot: a squat block with splayed toes, hollowed to cradle the pipe.
export function saddle(m, T, p, d, at, rr = 1.11, deep = 0.36) {
  const o = [[-0.8, 0], [0.8, 0], [0.8, 0.1], [0.66, AX - Math.sqrt(rr * rr - 0.66 * 0.66), 0.03]]; for (const x of [0.4, 0, -0.4]) o.push([x, AX - Math.sqrt(rr * rr - x * x), 0]); o.push([-0.66, AX - Math.sqrt(rr * rr - 0.66 * 0.66), 0.03], [-0.8, 0.1]);
  m.add(extrude(o, deep, { bevel: 0.04, round: 0.05, steps: 1, bseg: 1 }), toy(), { p: [p[0] - d[0] * at, p[1] - AX, p[2] - d[2] * at], r: [0, d[0] ? Math.PI / 2 : 0, 0], tone: T.dark });
}
// Chevron lying on the glass floor, pointing along the path
const CHEV = [[0, 0.27], [-0.44, -0.04], [-0.44, -0.27], [0, 0.03], [0.44, -0.27], [0.44, -0.04]];
export function chevron(m, T, P, u, tone = T.cream, s = 1) {
  const g = extrude(CHEV.map(([x, y]) => [x * s, y * s]), 0.07, { bevel: 0.022, round: 0.03, steps: 1, bseg: 1 }), q = g.attributes.position, f = P.at(u);
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), a = Math.PI + x / 0.92, r = 0.92 - q.getZ(i), v = f.p.clone().addScaledVector(f.T, q.getY(i)).addScaledVector(f.side, Math.sin(a) * r).addScaledVector(upv, Math.cos(a) * r); q.setXYZ(i, v.x, v.y, v.z); }
  m.add(smooth(g, 0.5), toy(), { tone, ao: false, shadow: false });
}
// Fizz: little clusters of bubbles that drift along the pipe
const FIZZ = [[[0, 0, 0, 0.13], [0.2, 0.13, -0.18, 0.075], [-0.1, 0.2, -0.3, 0.05]], [[0, 0, 0, 0.075], [-0.2, -0.06, 0.14, 0.12], [0.06, 0.16, 0.2, 0.05]]];
export function fizz(m, T, n) { for (let i = 0; i < n; i++) { const b = m.node('fizz' + i, [0, AX, 0]); for (const [x, y, z, r] of FIZZ[i % 2]) m.add(ball(r, 8, 6), M(0xffffff, { kind: 'gloss', glow: 0.45 }), { in: b, p: [x, y, z], ao: false, shadow: false, tone: T.ice }); } }
export function drift(g, t, paths, n, speed = 1.5) { for (let i = 0; i < n; i++) { const b = g.getObjectByName('fizz' + i); if (!b) continue; const P = paths[i % paths.length], u = ((t * speed / P.len + i / n) % 1 + 1) % 1, f = P.at(u), h = Math.sin(i * 2.4 + t * 1.1) * 0.3;
  b.position.copy(f.p).addScaledVector(f.side, h).addScaledVector(upv, 0.42 + Math.cos(i * 1.7 + t * 1.4) * 0.12); b.rotation.y = Math.atan2(f.T.x, f.T.z); b.scale.setScalar(Math.max(0.001, sstep(0, 0.14, u) * (1 - sstep(0.86, 1, u)))); } }
// Draw order: solid things, far glass, near glass, painted shine
export function finish(root) { root.traverse((o) => { if (!o.isMesh || !o.material.transparent) return; o.renderOrder = o.material.type === 'MeshBasicMaterial' ? 3 : o.material.side === THREE.BackSide ? 1 : 2; }); return root; }
// Lying cylinder collider from socket point A along d
export const lying = (n, from, len, r = 1.05) => { const d = DIR[n]; return { type: 'cylinder', size: [r, len], pos: [d[0] * from, AX, d[2] * from], rot: d[0] ? [0, 0, -d[0] * Math.PI / 2] : [d[2] * Math.PI / 2, 0, 0] }; };
export const COLOURS = [{ label: 'Grape and pink glass', opts: { color: 'iris' } }, { label: 'Honey and mint glass', opts: { color: 'honey' } }];
export { V3, TAU, C, clamp, mix, sstep, lathe, extrude, ball, tube, THREE };

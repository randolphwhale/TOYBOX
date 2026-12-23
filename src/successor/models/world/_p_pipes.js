// The travel pipe kit, second round: pale blue glass between fat candy collars. Shared by glass_mouth, glass_tube, glass_bend, glass_fork.
// Fixed by src/parts/glassPipes.js: the axis runs 1.18 m up, the glass is 0.99 m in radius at a joint, and sockets sit 2 m from the
// centre: back = -Z, forward = +Z, right = +X, left = -X. Every piece owns half of a joint, so two halves make one fat ring.
import { THREE, M, V3, TAU, mix, sstep, smooth, lathe, ball } from '../worldkit.js';
import { shine } from './_plain.js';

export const AX = 1.18, R = 0.99, SEG = 20, FAT = 1.18;
export const DIR = { back: [0, 0, -1], forward: [0, 0, 1], left: [-1, 0, 0], right: [1, 0, 0] };
const TONES = { berry: [0xf0464f, 0xffd23c], honey: [0xffb52e, 0xf0464f], iris: [0x9a63e0, 0xffd23c], lagoon: [0x1fbfc4, 0xffd23c], sky: [0x3f7bf0, 0xffd23c] };
export const tones = (c = 'berry') => { const [band, door] = TONES[c] || (typeof c === 'number' ? [c, 0xffd23c] : TONES.berry); return { band, door }; };
export const COLOURS = [{ label: 'Honey yellow collars', opts: { color: 'honey' } }, { label: 'Grape collars', opts: { color: 'iris' } }];
export const glassMat = () => M(0x62acff, { kind: 'glass', opacity: 0.45, side: THREE.DoubleSide, reflect: 0.06, glow: 0.5, rim: 0.7 });
const gleamMat = () => M(0xffffff, { kind: 'glow', opacity: 0.85 });

// A path along the pipe. surf(u, a, off) = point on the glass: u 0..1 along, a = angle from the top towards the pipe's side.
const UP = V3(0, 1, 0);
function path(p, dir, len, rad = () => R) {
  const at = (u) => { const T = dir(u).normalize(); return { p: p(u), T, side: UP.clone().cross(T) }; };
  return { at, len, surf: (u, a, off = 0) => { const f = at(u), r = rad(u) + off; return f.p.addScaledVector(f.side, Math.sin(a) * r).addScaledVector(UP, Math.cos(a) * r); } };
}
export const plump = (k) => (u) => R + k * Math.sin(u * Math.PI); // the glass swells a little between two collars
export const line = (A, B, rad) => { const a = V3(...A), d = V3(...B).sub(a); return path((u) => a.clone().addScaledVector(d, u), () => d.clone(), d.length(), rad); };
export const elbow = (A, B, rad) => { const c = new THREE.QuadraticBezierCurve3(V3(...A), V3(0, AX, 0), V3(...B)); return path((u) => c.getPoint(u), (u) => c.getTangent(u), 3.25, rad); };
export const socket = (n) => [DIR[n][0] * 2, AX, DIR[n][2] * 2];

function grid(nu, na, pt) {
  const pos = [], idx = [], w = na + 1;
  for (let j = 0; j <= nu; j++) for (let i = 0; i <= na; i++) pos.push(...pt(j / nu, i / na).toArray());
  for (let j = 0; j < nu; j++) for (let i = 0; i < na; i++) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return smooth(g, -1);
}
export const addGlass = (m, g) => m.add(g, glassMat(), { ao: false, shadow: false });
export const pipe = (m, P, { u0 = 0, u1 = 1, rings = 3, start = null } = {}) => addGlass(m, grid(rings, 16, (v, i) => { const a = (i % 1) * TAU; return P.surf(mix(start ? start(a) : u0, u1, v), a); }));
// The one painted mark: a long round-ended gleam on the shoulder of the glass.
export const gleam = (m, P, u0, u1, { a = 0.72, w = 0.1, n = 1 } = {}) => m.add(grid(n + 6, 1, (v, i) => {
  const k = w / ((u1 - u0) * P.len), j = Math.round(v * (n + 6)), END = [[0, 0.35], [0.2, 0.68], [0.55, 0.92], [1, 1]], back = n + 6 - j, [c, e] = j < 3 ? [END[j][0] * k, END[j][1] * w] : back < 3 ? [1 - END[back][0] * k, END[back][1] * w] : [mix(k, 1 - k, (j - 3) / n), w];
  return P.surf(mix(u0, u1, c), a + (i * 2 - 1) * e, 0.015); }), gleamMat(), { ao: false, shadow: false });
const orient = (g, d) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V3(...d)));
// Half of a joint: one fat rounded band that stands on the ground and closes flat against its neighbour.
const HALFRING = [[0.9, 0], [1.13, 0], [FAT, 0.07], [1.15, 0.34], [0.9, 0.46], [0.9, 0]];
export function collar(m, T, p, inward) { m.add(orient(lathe(HALFRING, { seg: SEG, fillet: 0, cos: 0.4 }), inward), shine(T.band), { p, ao: false }); }
export const joint = (m, T, n) => collar(m, T, socket(n), DIR[n].map((x) => -x));
// Puff: one little cluster of bubbles that floats along the pipe and shows which way it runs.
export function puff(m, name = 'puff') { const b = m.node(name, [0, AX, 0]); for (const [x, y, z, r] of [[0, 0, 0.1, 0.2], [0.24, 0.16, -0.22, 0.12]]) m.add(ball(r, r > 0.15 ? 8 : 7, r > 0.15 ? 5 : 4), shine(0xffffff, { glow: 0.4 }), { in: b, p: [x, y, z], ao: false, shadow: false }); }
export function drift(g, t, P, name = 'puff', speed = 1.5) { const b = g.getObjectByName(name); if (!b) return; const u = ((t * speed / P.len) % 1 + 1) % 1, f = P.at(u), s = Math.max(0.001, sstep(0.02, 0.2, u) * (1 - sstep(0.8, 0.98, u))), q = Math.sin(t * 5) * 0.08;
  b.position.copy(f.p); b.position.y += 0.1 + Math.sin(t * 2.3) * 0.12; b.rotation.y = Math.atan2(f.T.x, f.T.z); b.scale.set(s * (1 - q), s * (1 - q), s * (1 + q)); }
// Draw order: solid parts, glass, then the painted gleam.
export function finish(root) { root.traverse((o) => { if (o.isMesh && o.material.transparent) o.renderOrder = o.material.type === 'MeshBasicMaterial' ? 2 : 1; }); return root; }
// Lying cylinder collider that starts `from` metres along direction n.
export const lying = (n, from, len, r = 1.08) => { const d = DIR[n]; return { type: 'cylinder', size: [r, len], pos: [d[0] * from, AX, d[2] * from], rot: d[0] ? [0, 0, -d[0] * Math.PI / 2] : [d[2] * Math.PI / 2, 0, 0] }; };

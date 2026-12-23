// Old observatory in the hills: what the Map Lectern and the Save Lantern share. Moonstone-blue and warm white carved stone, verdigris
// copper, engraved star charts, coral light. Also two small helpers for meshes that are posed on the CPU (no extra draw calls).
import { THREE, M, V3, TAU, loft, ring, picture, paint, softBlobs, starPts, mergeGeos } from '../worldkit.js';

export const O = { moon: 0xb9d6ff, moonDeep: 0x93bbff, white: 0xfff6e4, copper: 0x6fe0ae, copperDeep: 0x37a37f, rub: 0xf0a878, coral: 0xff6f5e, coralDeep: 0xee4f4a, peach: 0xffc9a4, cream: 0xfff4d8, ink: 0x3a4478 };
// smooth old limestone: a few wide pale clouds and hardly any specks. 2 m
const carved = () => paint('observatory-stone', 256, 256, 2, (g, w, h) => { g.fillStyle = '#fbfaf7'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 14, 20, 30, 70, ['#a7a6c4', '#ffffff', '#e0cdb4'], 0.17); softBlobs(g, w, h, 9, 22, 4, 9, ['#a7a4b8', '#ffffff'], 0.2); });
export const stone = () => M(0xffffff, { tex: carved(), glow: 0.13, emissive: 0xe8ecff });
export const copper = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.08, glow: 0.12, emissive: 0xc8f4e4 });
export const toy = () => M(0xffffff, { tex: 'paint', glow: 0.05, emissive: 0xffffff });
export const light = () => M(0xffffff, { kind: 'glow' });
export const at = (a, r, y = 0) => [Math.sin(a) * r, y, Math.cos(a) * r]; // a = 0 is the front

// Ring of big carved blocks, y0..y1. The grooves between the `n` stones are pressed in and shaded.
export function blocks(m, mat, { r, y0, y1, n = 12, per = 5, tone, out = 0.05 }) {
  const seg = n * per, groove = (u) => Math.round(u * seg) % per === 0, h = y1 - y0, b = Math.min(0.05, h * 0.3);
  const g = loft([[y0, r - 0.02, r - 0.02], [y0 + b * 0.8, r, r], [y1 - b, r - out * 0.3, r - out * 0.3], [y1, r - out * 0.3 - b * 1.2, r - out * 0.3 - b * 1.2], [y1, r - 0.3, r - 0.3]], { seg, rings: 5, capA: false, capB: false, f: (u, v) => (groove(u) && v < 0.75 ? 1 - 0.028 / r : 1) });
  m.add(g, mat, { tone, shade: (x, y, z) => (Math.hypot(x, z) > r - 0.2 && Math.round((Math.atan2(x, z) / TAU + 1) * seg) % per === 0 ? 0.74 : 1.06) });
}

// round floor with an engraved star chart; UV 0..1
export function chartFloor(m, key, r, y, paintMore) {
  const tex = picture('observatory-' + key, 256, 256, (g, w) => {
    const c = w / 2, R = (k) => k * c; g.fillStyle = '#a9c3f4'; g.fillRect(0, 0, w, w); g.lineCap = g.lineJoin = 'round';
    const q = g.createRadialGradient(c, c, 0, c, c, c); q.addColorStop(0, 'rgba(255,255,255,0.35)'); q.addColorStop(1, 'rgba(120,150,225,0.22)'); g.fillStyle = q; g.fillRect(0, 0, w, w);
    g.strokeStyle = '#fff3dd'; g.lineWidth = 4; for (const k of [0.93, 0.76]) { g.beginPath(); g.arc(c, c, R(k), 0, TAU); g.stroke(); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.lineWidth = i % 6 ? 3.5 : 6; g.beginPath(); g.moveTo(c + Math.sin(a) * R(i % 2 ? 0.86 : 0.79), c + Math.cos(a) * R(i % 2 ? 0.86 : 0.79)); g.lineTo(c + Math.sin(a) * R(0.93), c + Math.cos(a) * R(0.93)); g.stroke(); }
    paintMore(g, c, R);
  });
  const d = new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2); m.add(d, M(0xffffff, { tex, glow: 0.08, emissive: 0xffffff }), { p: [0, y, 0], shadow: false });
}
// constellations for the chart: list of [x, y, size] in -1..1 and index pairs
export function constellation(g, c, stars, lines) {
  g.strokeStyle = '#7291dc'; g.lineWidth = 3.5; for (const [a, b] of lines) { g.beginPath(); g.moveTo(c + stars[a][0] * c, c + stars[a][1] * c); g.lineTo(c + stars[b][0] * c, c + stars[b][1] * c); g.stroke(); }
  g.fillStyle = '#fff6e2'; for (const [x, y, s] of stars) starPath(g, c + x * c, c + y * c, s);
}
export function starPath(g, x, y, s, n = 4) { g.beginPath(); starPts(s, s * (n === 4 ? 0.42 : 0.52), n).forEach(([a, b], i) => (i ? g.lineTo(x + a, y - b) : g.moveTo(x + a, y - b))); g.closePath(); g.fill(); }

export const colorBy = (g, fn) => { const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { k.set(fn(p.getX(i), p.getY(i), p.getZ(i))).toArray(c, i * 3); } o.setAttribute('color', new THREE.BufferAttribute(c, 3)); return o; };
// one flat colour per triangle (clean edges), chosen by the triangle's middle
export const colorTri = (g, fn) => { const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(), q = (f, i) => (p[f](i) + p[f](i + 1) + p[f](i + 2)) / 3; for (let i = 0; i < p.count; i += 3) { k.set(fn(q('getX', i), q('getY', i), q('getZ', i))); for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); } o.setAttribute('color', new THREE.BufferAttribute(c, 3)); return o; };

// Swarm: many small things in ONE mesh, each placed by its own matrix every frame. parts = [{ g, color }] (g may carry vertex colours).
export function swarm(node, parts, mat = light()) {
  const list = parts.map(({ g, color }) => { const o = (g.index ? g.toNonIndexed() : g.clone()); if (!o.attributes.color) { const k = new THREE.Color(color ?? 0xffffff), n = o.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(c, i * 3); o.setAttribute('color', new THREE.BufferAttribute(c, 3)); } return o; });
  const g = mergeGeos(list), mesh = new THREE.Mesh(g, mat); let s = 0; g.userData.swarm = { src: g.attributes.position.array.slice(), span: list.map((q) => [s, s += q.attributes.position.count]) }; g.userData.worldUV = true;
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; node.add(mesh); return mesh;
}
const v = V3();
export function poseSwarm(node, fn) { // fn(i, matrix, flap) edits the matrix; returned number = extra scale of |x| (wing flap)
  const mesh = node && node.children.find((c) => c.isMesh); if (!mesh) return; const g = mesh.geometry, { src, span } = g.userData.swarm, P = g.attributes.position, mt = new THREE.Matrix4();
  span.forEach(([a, b], i) => { mt.identity(); const fold = fn(i, mt) ?? 0, c = Math.cos(fold), s = Math.sin(fold); for (let j = a; j < b; j++) { const x = src[j * 3], y = src[j * 3 + 1]; v.set(x * c, y + Math.abs(x) * s, src[j * 3 + 2]).applyMatrix4(mt); P.setXYZ(j, v.x, v.y, v.z); } });
  P.needsUpdate = true; if (!g.boundingSphere) g.computeBoundingSphere();
}
export const band = (y, r, w, h, rings = 32) => ring(y, r, r, w, h, { seg: 8, rings, square: 3 });

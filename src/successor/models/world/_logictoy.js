// Shared bits of the wooden toy electronics set (bulb, buzzer, number display): honey wood, one enamel paint, brass terminals.
import { THREE, M, mats, TAU, lathe, paint, roundPath, smooth, rng } from '../worldkit.js';
export const CREAM = 0xfff3d6, WARM = 0xffcf21;
// honey wood: sanded and varnished, a few wide soft bands of grain along V. 1 x 2 m
export const honey = () => M(0xffffff, { tex: paint('logic_honey', 128, 256, [1, 2], (g, w, h) => { g.fillStyle = '#ffc76c'; g.fillRect(0, 0, w, h); const R = rng(8); g.filter = 'blur(1.5px)'; g.lineCap = 'round';
  for (let i = 0; i < 15; i++) { const x = (i + R() * 0.7) * w / 15, a = R() * 6.28, amp = 2 + R() * 3; g.strokeStyle = i % 2 ? `rgba(226,140,58,${0.3 + R() * 0.2})` : 'rgba(255,228,164,0.75)'; g.lineWidth = 3 + R() * 4; for (const k of [-w, 0, w]) { g.beginPath(); for (let y = -8; y <= h + 8; y += 8) g.lineTo(x + k + Math.sin(y / h * TAU + a) * amp, y); g.stroke(); } } g.filter = 'none'; }), emissive: 0xff9a3a, glow: 0.07 });
export const enamel = () => M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.04 });        // colour every part with `tone`
export const brass = () => mats.gold();
// Screw terminal: a fat brass thumb nut on a washer. Stands on y = 0, about 0.13 wide and 0.13 tall.
export function terminal(m, p, o = {}) {
  m.add(lathe([[0, 0], [0.075, 0], [0.075, 0.025], [0.05, 0.03], [0.05, 0.05], [0.066, 0.055], [0.066, 0.11], [0.03, 0.125], [0, 0.125]], { seg: 10, fillet: 0.012, steps: 1 }), brass(), { p, ...o });
}
// Puffy applique lying on a flat face that looks along +Z: outline pillowed h high.
export function puff(outline, h, { round = 0.02, steps = 1 } = {}) {
  const O = roundPath(outline, round, steps), n = O.length, pos = [], uv = [], R = [[0, 1], [0.7, 0.9], [0.93, 0.5], [1, -0.4]];
  let cx = 0, cy = 0; for (const p of O) { cx += p[0] / n; cy += p[1] / n; }
  const at = (i, j) => { const [k, z] = R[j], p = O[i % n]; return [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k, z * h]; };
  const tri = (...l) => { for (const v of l) { pos.push(...v); uv.push(v[0], v[1]); } };
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (j) tri(a, c, b); tri(b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return smooth(g, 0.2);
}
const haloTex = () => paint('logic_halo', 128, 128, 0, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [t, a] of [[0, 1], [0.4, 0.8], [0.62, 0.36], [0.82, 0.1], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`); g.fillStyle = q; g.fillRect(0, 0, w, w); }, { repeat: false });
// Soft round light that always faces the camera.
export function halo(parent, p, size, color, opacity = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color, transparent: true, depthWrite: false, opacity })); s.name = 'halo'; s.position.set(...p); s.scale.setScalar(size); s.renderOrder = -1; s.userData.size = size; s.raycast = () => {}; parent.add(s); return s;
}
export const pale = (c, k = 0.5) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();
export const deep = (c, k = 0.3) => new THREE.Color(c).lerp(new THREE.Color(0x3a1a50), k).getHex();
// Turn a skin inside out (skinGrid cannot know which side of an open sheet is the front).
export function flip(g) { const i = g.index.array, n = g.attributes.normal; for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } for (let k = 0; k < n.array.length; k++) n.array[k] *= -1; return g; }
// Paint vertices: fn(x, y, z) -> hex colour.
export function dye(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { q.set(fn(p.getX(i), p.getY(i), p.getZ(i))).toArray(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
export const blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

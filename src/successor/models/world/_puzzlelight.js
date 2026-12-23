// Sunken toy temple, light and floor pieces (plate, goal, lantern, mirror, moon-flower): shared stone, enamel, brass and the beam.
// Grid facts from src/kits/puzzle: cell 2 m, level 1.6 m, beams run through cell centres at BEAM_Y = 0.8 m above the cell's floor.
import { THREE, M, TAU, V3, clamp, mix, paint, picture, softBlobs, extrude, skinGrid, smooth } from '../worldkit.js';

export const BEAM_Y = 0.8, CELL = 2;
export const SAND = 0xfff0cc, SAND2 = 0xf8dfae, SAND3 = 0xedca90, PLUM = 0xb457b4, PLUM_DARK = 0x6d3078, JADE = 0x3fc290, JADE_DARK = 0x2aa67c, JADE_PALE = 0xa6ecc6, LILAC = 0xe4b8f4, BRASS = 0xf6bc4a, INKY = 0x43234f, ROSE = 0xff8f86;
export const PZ = { white: 0xffe88c, red: 0xff4d5a, blue: 0x4d8dff, green: 0x52d06a, yellow: 0xffc61a, purple: 0xa970ff };

// quiet sandstone: warm mottling and a few broad soft layers. 2 m, white based so `tone` gives the colour
const sand = () => paint('pz_sandstone', 256, 256, 2, (g, w, h) => {
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, w, h);
  softBlobs(g, w, h, 14, 26, 20, 56, ['#d8a868', '#ffffff', '#ecc89a'], 0.2); softBlobs(g, w, h, 31, 60, 3, 8, ['#c08c50', '#ffffff'], 0.24);
});
export const stone = () => M(0xffffff, { tex: sand(), emissive: 0xffc890, glow: 0.1 }); // a breath of warmth so shaded sides stay sunny
export const enamel = () => M(0xffffff, { kind: 'gloss', reflect: 0.04, emissive: 0xa888b8, glow: 0.13 });
export const sunny = () => M(0xffffff, { kind: 'gloss', reflect: 0.03, emissive: 0xffa21a, glow: 0.24 }); // golden enamel that never goes mustard in the shade
export const brass = () => M(BRASS, { kind: 'metal', reflect: 0.35 });
export const glow = () => M(0xffffff, { kind: 'glow' });

// Curved toy block: a slice of a ring between radii r0 and r1, from angle a0 to a1, lying on y = 0
export function arcBlock(r0, r1, h, a0, a1, { bevel = 0.025, n = 4, round = 0.03, bseg = 2 } = {}) {
  const o = [], at = (r, a, q) => o.push([Math.sin(a) * r, -Math.cos(a) * r, q]);
  for (let i = 0; i <= n; i++) at(r1, mix(a0, a1, i / n), i % n ? 0 : round); for (let i = n; i >= 0; i--) at(r0, mix(a0, a1, i / n), i % n ? 0 : round);
  return extrude(o, h, { bevel, bseg, steps: 2 }).rotateX(-Math.PI / 2).translate(0, h / 2, 0);
}
export const flat = (outline, h, o) => extrude(outline, h, o).rotateX(-Math.PI / 2).translate(0, h / 2, 0); // outline lying on y = 0, its top towards -z
export const mirrorX = (pts) => pts.map(([x, y, r]) => [-x, y, r]).reverse();
export const crescentPts = (R = 0.12, n = 9) => { const o = []; for (let i = 0; i <= n; i++) { const a = 0.75 + i / n * (TAU - 1.5); o.push([Math.cos(a) * R, Math.sin(a) * R, i % n ? 0 : 0.004]); } const c = 0.42 * R, q = [R * Math.cos(0.75) - c, R * Math.sin(0.75)], r = Math.hypot(...q), b = Math.atan2(q[1], q[0]); for (let i = n - 1; i > 0; i--) { const a = b + i / n * (TAU - 2 * b); o.push([c + Math.cos(a) * r, Math.sin(a) * r, 0]); } return o; };

// Rounded square turned up Y from rings of [y, half width, corner radius = 0.17]: corners stay truly round, flat sides cost nothing
export function plinth(S, { n = 5, cz = 0, capB = true } = {}) {
  const at = (h, c, k) => { const q = Math.floor(k / (n + 1)), a = (q + (k % (n + 1)) / n) * TAU / 4, r = Math.min(c, h), sx = [1, 1, -1, -1][q], sz = [1, -1, -1, 1][q]; return [sx * (h - r) + Math.sin(a) * r, sz * (h - r) + Math.cos(a) * r]; };
  return skinGrid(4 * (n + 1), S.length - 1, (u, v) => { const [y, h, c = 0.17] = S[Math.round(v * (S.length - 1))], [x, z] = at(h, c, Math.round(u * 4 * (n + 1)) % (4 * (n + 1))); return V3(x, y - S[0][0], z); }, { capA: true, capB }).translate(0, S[0][0], cz); // always closed below, or the shadow has holes; built at the origin so skinGrid finds the outside
}

// ---- the beam, as thick as the game draws it (core 6 cm, halo 17 cm radius), along +Z from z0 to z1 in its node
const alongZ = (r, z0, z1, seg) => new THREE.CylinderGeometry(r, r, z1 - z0, seg, 1, true).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
const fade = () => picture('pz_beamfade', 8, 64, (g, w, h) => { const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.7, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
export function addBeam(m, node, color, z0, z1, h0 = z0) { // h0: where the halo starts. The far end fades away: in a level the beam runs on
  m.add(alongZ(0.06, z0, z1, 10), M(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.65).getHex(), { kind: 'glow', opacity: 0.99, tex: fade() }), { in: node, ao: false, shadow: false });
  m.add(alongZ(0.17, h0, z1, 14), M(color, { kind: 'glow', opacity: 0.5, tex: fade() }), { in: node, ao: false, shadow: false });
}
// four-pointed sparkle facing +Z
export const sparkle = (R = 0.16) => extrude(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU, q = i % 2 ? R * 0.24 : R; return [Math.cos(a) * q, Math.sin(a) * q, 0]; }), 0.03, { bevel: 0.01, bseg: 1 });
// light rising from a square or round outline and fading out: an open skirt with an alpha picture
export function skirt(half, h, { e = 40, seg = 48, flare = 0.03 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a), r = (half + j * flare) / Math.pow(Math.abs(s) ** e + Math.abs(c) ** e, 1 / e); pos.push(s * r, j * h, c * r); uv.push(i / seg, j); }
  for (let i = 0; i < seg; i++) { const a = i, b = i + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g);
}
export const skirtMat = (color) => M(color, { kind: 'glow', opacity: 0.9, side: THREE.DoubleSide, tex: picture('pz_skirt', 8, 64, (g, w, h) => { const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.35, 'rgba(255,255,255,0.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }) });
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
// colour vertices one by one: fn(x, y, z, nx, ny, nz) -> hex
export function dye(g, fn) { const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, N = q.attributes.normal, c = new Float32Array(P.count * 3), k = new THREE.Color(); for (let i = 0; i < P.count; i++) { k.set(fn(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i))); c.set([k.r, k.g, k.b], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q; }

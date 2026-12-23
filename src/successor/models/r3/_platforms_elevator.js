// Parts of the Elevator: painted sheet (hazard band + plain enamel), the one-piece frame, and small geometry helpers.
import { THREE, M, paint, clamp } from '../worldkit.js';
export const YEL = '#ffc914', AMB = '#ffb52e', INK = '#2a2342', STEEL = '#8d96ad', DARK = '#4b5474';
// One sheet for everything painted: the lower half is the hazard band (one dark and one yellow stripe across the tile),
// the upper half is plain enamel that takes its colour from the vertex tone and is a touch deeper at the foot.
const sheet = () => paint('elev-sheet4', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h / 2);
  const q = g.createLinearGradient(0, 0, 0, h / 2); q.addColorStop(0, 'rgba(120,80,150,0)'); q.addColorStop(1, 'rgba(120,80,150,0.12)'); g.fillStyle = q; g.fillRect(0, 0, w, h / 2);
  g.fillStyle = YEL; g.fillRect(0, h / 2, w, h / 2); g.fillStyle = INK;
  for (let i = -2; i < 2; i++) { const x = (i + 0.25) * w; g.beginPath(); g.moveTo(x, h); g.lineTo(x + w / 2, h); g.lineTo(x + w * 1.4, h / 2); g.lineTo(x + w * 0.9, h / 2); g.fill(); }
});
// Faces seen almost edge-on under the deck have so steep a depth that single antialiased pixels of them come through the deck as dark
// specks. A slope-scaled depth offset pushes just such faces back. Every solid material here has it, so they keep their order.
export const PUSH = -1;
export const enamel = () => M(0xffffff, { kind: 'gloss', tex: sheet(), reflect: 0.05, offset: PUSH });
export const steel = () => M(STEEL, { kind: 'metal', reflect: 0.3, offset: PUSH });
const K = new THREE.Color();
// Colour a geometry by hand: fn(x, y, z, nx, ny, nz) -> hex.
export function dye(g0, fn, gain = 1.12) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { K.set(fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i))); a.set([K.r * gain, K.g * gain, K.b * gain], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// Put a geometry on the plain half of the sheet: v runs with its height, so the enamel is a touch deeper at the foot.
export function plain(g) { g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv, H = Math.max(0.3, max.y - min.y); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + p.getZ(i), 0.55 + 0.4 * clamp((p.getY(i) - min.y) / H)); return g; }
// The whole frame in one piece: a profile [[inward, y], ...] swept round a rectangle with cut corners. The front and back runs between the
// inner corners carry the hazard band, folded over the top and the face; all the rest is plain. Flat faces and narrow flat bevels.
export function frame(w, d, f, prof, turns) {
  const hw = w / 2, hd = d / 2, cut = f * 0.586, path = [], P = [], U = [], len = [0]; // with this cut the inner corner stays square
  for (let i = 1; i < prof.length; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
    const c = [[hw - f, hd], [hw - cut, hd], [hw, hd - cut], [hw, hd - f]].map(([x, z]) => [[x * sx, z * sz], [(hw - f) * sx, (hd - f) * sz]]); path.push(...(sx * sz > 0 ? c : c.reverse()));
  }
  const at = ([o, i], [t, y]) => [o[0] + (i[0] - o[0]) * t / f, y, o[1] + (i[1] - o[1]) * t / f];
  path.forEach((a, k) => {
    const b = path[(k + 1) % path.length], hazard = k === 3 || k === 11;
    for (let i = 0; i < prof.length - 1; i++) for (const [e, j] of [[0, i], [0, i + 1], [1, i + 1], [0, i], [1, i + 1], [1, i]]) {
      P.push(...at(e ? b : a, prof[j])); U.push(hazard ? e * turns : 0.5, hazard ? clamp(0.49 - len[j] * 0.6, 0.01, 0.49) : 0.55 + 0.4 * clamp(prof[j][1] / 0.5));
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
  g.userData.hazard = (i) => { const k = Math.floor(i / ((prof.length - 1) * 6)); return k === 3 || k === 11; }; return g;
}
// Flat plate in the xz plane at height y, facing up or down.
export const sheetPlate = (w, d, y, up = true) => plain(new THREE.PlaneGeometry(w, d, 2, 2).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0));
// Lift-indicator triangle: half width b, height h, standing on y = base, pulled in by t on all three sides.
export function tri(b, h, base, t = 0) { const L = Math.hypot(b, h), r = b * h / (b + L), k = (r - t) / r, c = base + r; return [[-b * k, c - r * k], [b * k, c - r * k], [0, c + (h - r) * k]]; }

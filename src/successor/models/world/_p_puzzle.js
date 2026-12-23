// Shared by the puzzle pieces of the second round. Grid facts from src/kits/puzzle: cell 2 m, block 1.92 x 1.6 m, beams run through the
// cell centres 0.8 m above the floor.
import { THREE, M, V3, extrude, rectPts, starPts, warp, lathe, sstep, clamp, smooth, rbox, roundPath, metreUV } from '../worldkit.js';
import { shine } from './_plain.js';
export const BEAM_Y = 0.8, BLOCK_W = 1.92, BLOCK_H = 1.6, FOOT_H = 0.26;
export const FOOT_BLUE = 0x4a6fd8, CREAM = 0xfff0d2;
export const LIGHT = { white: 0xffe88c, red: 0xff4d5a, blue: 0x4d8dff, green: 0x52d06a, yellow: 0xffc61a, purple: 0xa970ff };
export const paintAll = () => shine(0xffffff, { glow: 0 }); // one white paint for all still painted parts: colour them with `tone`
// Lying geometry: an outline drawn as seen from above (y = away from the viewer) becomes a slab on y = 0 with straight foot and rounded top.
// The underside is left out unless `under` is set.
export const slab = (outline, h, { under = false, bevel = 0.04, ...o } = {}) => {
  const g = extrude(outline, h + bevel, { steps: 1, bseg: 1, bevel, ...o }); g.rotateX(-Math.PI / 2); g.translate(0, (h - bevel) / 2, 0);
  const p = g.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) { const low = [0, 1, 2].every((k) => p.getY(i + k) < 1e-4), cap = [0, 1, 2].every((k) => p.getY(i + k) < 1e-4 - bevel); if (!low || (under && cap)) for (let k = 0; k < 3; k++) keep.push(p.getX(i + k), Math.max(0, p.getY(i + k)), p.getZ(i + k)); }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); return smooth(metreUV(r), 0.5);
};
// The fat star that marks a crate and its goal.
export const star = (R = 0.5, h = 0.1) => slab(starPts(R, R * 0.58).map(([x, y]) => [x, y, 0]), h, { bevel: 0.035 });
// The rounded square foot under everything that handles light.
export const foot = (m, mat = shine(FOOT_BLUE), o = {}) => m.add(warp(slab(rectPts(1.24, 1.24).map(([x, y]) => [x, y, 0.3]), FOOT_H, { bevel: 0.08, steps: 2 }), (v) => { const k = 1 - 0.14 * sstep(0.05, FOOT_H, v.y); v.x *= k; v.z *= k; }, 0.5), mat, { shade: (x, y) => 0.84 + 0.16 * sstep(0, 0.16, y), ...o });
// A straight beam along +Z of `node`, from z0 to z1.
export function addBeam(m, node, color, z0, z1) {
  const rod = (r, mat) => m.add(lathe([[r, z0], [r, z1]], { seg: 8 }).rotateX(Math.PI / 2), mat, { in: node, ao: false, shadow: false });
  rod(0.07, M(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.7).getHex(), { kind: 'glow' })); rod(0.16, M(color, { kind: 'glow', opacity: 0.4 }));
}
// A box whose sides are fat rounded frames round a sunk field. Returns { frame, fields }; each field bulges in `n` plump boards.
export function framedBox(w, h, d, { r = 0.14, rim = 0.24, deep = 0.05, boards = 3, puff = 0.09 } = {}) {
  const core = rbox(w, h, d, r, { seg: 1 }), n = core.attributes.normal, idx = core.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) { const flat = [0, 1, 2].some((ax) => [0, 1, 2].every((k) => Math.abs(n.getComponent(idx[i + k], ax)) > 0.999) && n.getComponent(idx[i], 1) > -0.9); if (!flat) keep.push(idx[i], idx[i + 1], idx[i + 2]); }
  core.setIndex(keep); const frame = [core], fields = [], faces = [[w, d, h, -Math.PI / 2, 0], [w, h, d, 0, 0], [d, h, w, 0, Math.PI / 2], [w, h, d, 0, Math.PI], [d, h, w, 0, -Math.PI / 2]];
  for (const [a, b, c, rx, ry] of faces) {
    const place = (g) => { g.rotateX(rx); g.rotateY(ry); g.translate(0, h / 2, 0); return g; }, loop = (e) => roundPath(rectPts(a - 2 * (rim + e), b - 2 * (rim + e)), 0.14, 2);
    const sh = new THREE.Shape(rectPts(a - 2 * r, b - 2 * r).map((p) => new THREE.Vector2(...p))); sh.holes.push(new THREE.Path(loop(0).map((p) => new THREE.Vector2(...p))));
    const top = new THREE.ShapeGeometry(sh); top.translate(0, 0, c / 2); frame.push(place(top));
    const L = [[0, 0], [0.025, -0.02], [0.035, -deep - puff]].map(([e, z]) => loop(e).map((p) => V3(p[0], p[1], c / 2 + z))), pos = [], uv = []; // the inner wall of the frame
    for (let j = 0; j < 2; j++) for (let i = 0; i < L[0].length; i++) { const q = (i + 1) % L[0].length, A = L[j][i], B = L[j][q], C = L[j + 1][q], D = L[j + 1][i]; for (const p of [A, B, C, A, C, D]) { pos.push(p.x, p.y, p.z); uv.push(p.x, p.y); } }
    const wall = new THREE.BufferGeometry(); wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); frame.push(place(smooth(wall, 0.3)));
    const W = a - 2 * rim, seg = 4, f = new THREE.PlaneGeometry(W, b - 2 * rim, boards * seg, 1), P = f.attributes.position, U = f.attributes.uv; // seams of the board paint fall between the boards
    for (let i = 0; i < P.count; i++) { const q = (P.getX(i) / W + 0.5) * boards, k = Math.round(q * seg) % seg / seg; P.setZ(i, c / 2 - deep + puff * (Math.sqrt(clamp(4 * k * (1 - k))) - 1)); U.setXY(i, q * 0.5, P.getY(i) + ry); }
    fields.push(place(smooth(f, 0.7)));
  }
  return { frame, fields };
}

// Second round, shared by the game lanes and stands: one shiny paint coloured by the vertices, and flat painted marks.
import { M, THREE, V2, roundPath } from '../worldkit.js';
export const toy = () => M(0xffffff, { kind: 'gloss', reflect: 0.06 }); // give every part a tone; few draws
export const markMat = () => M(0xffffff, { offset: 2 });                 // paint lying on a floor
// Flat outline [[x, z, cornerRadius?], ...] lying on a floor, seen from above. Lay it 5 mm up with markMat.
export function flat(pts, r = 0) { const g = new THREE.ShapeGeometry(new THREE.Shape(roundPath(pts.map(([x, z, q]) => [x, -z, q]), r, 2).map(([x, y]) => V2(x, y)))); return g.rotateX(-Math.PI / 2); }
export const strip = (w, d) => flat([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]);
// A fat arrow head pointing along +Z.
export const chevron = (w, l, t) => flat([[-w / 2, -l / 2], [0, l / 2 - t], [w / 2, -l / 2], [w / 2, -l / 2 + t], [0, l / 2], [-w / 2, -l / 2 + t]]);
// Paint whole faces: fn(x, y, z of the face's middle) -> hex.
export function dye(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) { const m = [0, 1, 2].map((a) => (p.array[i * 3 + a] + p.array[i * 3 + 3 + a] + p.array[i * 3 + 6 + a]) / 3); k.set(fn(...m)); for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

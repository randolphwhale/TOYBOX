// A ball of terrain (the Planetoid): the terrain blocks' own grass all the way round, plus the occasional blade of grass.
// Built in metres and divided by the part scale, so the texture and the blades keep their size at any scale.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { terrainGrass } from './terrainBlock.js';
import { bladesFor } from './grassBlades.js';

// Even triangles (a subdivided icosahedron, no pinched poles), fine enough that the outline never cuts more than about 4 mm into the
// true ball: radius 1 m = 1,280 triangles, 8 m = 6,480, 16 m = 12,500, about 35 m and up = 25,920.
export function ballGeometry(r) {
  const n = Math.min(36, Math.max(8, Math.ceil(1.107 / (2 * Math.acos(1 - 0.004 / Math.max(r, 0.1))))));
  let g = new THREE.IcosahedronGeometry(1, n - 1); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, p.getX(i) / l, p.getY(i) / l, p.getZ(i) / l); }
  return g;
}
// radius: metres; centre height: metres above the part's origin
export function terrainBall(radius, height, { scale = [1, 1, 1], palette, style = 'grass', seed = 0 } = {}) {
  const grass = terrainGrass(palette, style), grp = new THREE.Group(), g = ballGeometry(radius), p = g.attributes.position, c = p.count;
  const nor = new Float32Array(c * 3), at = new Float32Array(c * 3), uv = new Float32Array(c * 2);
  for (let i = 0; i < c; i++) {
    const d = [p.getX(i), p.getY(i), p.getZ(i)], l = Math.hypot(d[0] * scale[0], d[1] * scale[1], d[2] * scale[2]);
    for (let k = 0; k < 3; k++) { at[i * 3 + k] = d[k] * radius; nor[i * 3 + k] = d[k] * scale[k] / l; }
    p.setXYZ(i, d[0] * radius / scale[0], (d[1] * radius + height) / scale[1], d[2] * radius / scale[2]);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('tbL', new THREE.BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); // uv unused by the ball mapping
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c * 3).fill(1), 3)); g.userData.worldUV = true; g.computeBoundingBox(); g.computeBoundingSphere();
  const ball = new THREE.Mesh(g, grass.ball()); ball.castShadow = ball.receiveShadow = true; grp.add(ball);
  const blades = bladesFor([{ sphere: { c: [0, height, 0], r: radius } }], { grass, seed, scale, density: 0.1 }); if (blades) grp.add(blades);
  return grp;
}

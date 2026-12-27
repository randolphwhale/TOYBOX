// Draws only the parts of a big merged shape that matter, without changing a pixel.
// Merging many blocks into one mesh saves draw calls, but then the whole mesh is drawn as soon as one corner of it is in view, and the
// sun's shadow pass draws all of it again. Here a merged mesh keeps its triangles sorted into cells of a few metres. When it is drawn,
// only the cells in view go to the graphics card, in as few runs as possible. In the shadow pass a cell also has to lie where its shadow
// can fall on something the camera sees.
//   sortCells(geometry, size) -> geometry   sorts the index in place and remembers the cells; for shapes that never change
//   installDrawCells(renderer)              once per renderer. Afterwards renderer.tbCells = { on, show(root, test) }
//     on = false draws everything, as before (for comparing pictures).
//     show(root, test): of every sorted mesh under root, draw only the cells for which test(x, y, z) (the cell's middle) says so
import * as THREE from 'three';

const MIN = 24; // triangles: nothing to gain below this
const spread = (v) => { v &= 1023; v = (v | (v << 16)) & 0x030000ff; v = (v | (v << 8)) & 0x0300f00f; v = (v | (v << 4)) & 0x030c30c3; return (v | (v << 2)) & 0x09249249; };

export function sortCells(g, size = 6) {
  const I = g.index?.array, P = g.attributes.position?.array, tris = I ? I.length / 3 : 0;
  if (tris < MIN || g.groups.length || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return g;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min } = g.boundingBox, key = new Uint32Array(tris), n = new Map();
  for (let t = 0; t < tris; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, at = (k, m) => Math.floor(((P[a + k] + P[b + k] + P[c + k]) / 3 - m) / size);
    const k = (spread(at(0, min.x)) | (spread(at(2, min.z)) << 1) | (spread(at(1, min.y)) << 2)) >>> 0; key[t] = k; n.set(k, (n.get(k) || 0) + 1); }
  if (n.size < 2) return g;
  // neighbours in space are neighbours in the list (Morton order); inside a cell the triangles keep their order
  const keys = [...n.keys()].sort((a, b) => a - b), start = new Int32Array(keys.length), count = new Int32Array(keys.length), box = new Float32Array(keys.length * 6), slot = new Map(), fill = new Int32Array(keys.length);
  let from = 0; keys.forEach((k, i) => { slot.set(k, i); start[i] = fill[i] = from; count[i] = n.get(k) * 3; from += count[i]; });
  for (let i = 0; i < keys.length; i++) for (let k = 0; k < 3; k++) { box[i * 6 + k] = Infinity; box[i * 6 + 3 + k] = -Infinity; }
  const out = new I.constructor(I.length);
  for (let t = 0; t < tris; t++) { const i = slot.get(key[t]); for (let v = 0; v < 3; v++) { const q = I[t * 3 + v]; out[fill[i]++] = q; for (let k = 0; k < 3; k++) { const x = P[q * 3 + k]; if (x < box[i * 6 + k]) box[i * 6 + k] = x; if (x > box[i * 6 + 3 + k]) box[i * 6 + 3 + k] = x; } } }
  I.set(out); g.index.needsUpdate = true;
  g.tbCells = { n: keys.length, start, count, box, off: null };
  return g;
}

// ---- what a pass can see ----
const corners = Array.from({ length: 8 }, () => new THREE.Vector3()), M = new THREE.Matrix4(), frustum = new THREE.Frustum(), V = new THREE.Vector3(), S = new THREE.Sphere();
// the six sides of a camera's view as 24 numbers
function sides(camera) { M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(M); return frustum.planes.flatMap((p) => [p.normal.x, p.normal.y, p.normal.z, p.constant]); }
// Where a shadow caster has to be to matter: over the ground the camera sees, looked at from the sun. The view is a pyramid; seen from the
// sun it is an outline with at most eight corners. Returned as upright walls round that outline (they all run along the sunlight).
const SPARE = 0.6; // metres: soft shadow edges, and the small steps that shadows are shifted by
export function shadowSides(view, light) {
  const far = 2 * Math.max(light.right - light.left, light.top - light.bottom, light.far - light.near) + V.setFromMatrixPosition(light.matrixWorld).distanceTo(corners[0].setFromMatrixPosition(view.matrixWorld)); // no shadow reaches further
  M.copy(view.projectionMatrix).invert();
  let i = 0; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const p = corners[i++].set(x, y, z).applyMatrix4(M); if (z > 0 && view.isPerspectiveCamera && -p.z > far) p.multiplyScalar(far / -p.z); p.applyMatrix4(view.matrixWorld).applyMatrix4(light.matrixWorldInverse); }
  const pts = corners.map((p) => [p.x, p.y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  const ring = [...half(pts), ...half([...pts].reverse())], e = light.matrixWorld.elements, out = []; if (ring.length < 3) return out;
  ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return; const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; // inwards
    const x = nx * e[0] + ny * e[4], y = nx * e[1] + ny * e[5], z = nx * e[2] + ny * e[6]; out.push(x, y, z, SPARE - (nx * a[0] + ny * a[1]) - (x * e[12] + y * e[13] + z * e[14])); });
  return out;
}
const boxIn = (P, b, o) => { for (let i = 0; i < P.length; i += 4) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x * b[o + (x > 0 ? 3 : 0)] + y * b[o + (y > 0 ? 4 : 1)] + z * b[o + (z > 0 ? 5 : 2)] + P[i + 3] < 0) return false; } return true; };
const ballIn = (P, s) => { for (let i = 0; i < P.length; i += 4) if (P[i] * s.center.x + P[i + 1] * s.center.y + P[i + 2] * s.center.z + P[i + 3] < -s.radius) return false; return true; };

export function installDrawCells(renderer) {
  if (!renderer || renderer.tbCells) return;
  const draw = renderer.renderBufferDirect, shadow = renderer.shadowMap.render, plain = new THREE.Matrix4();
  let view = null, pass = null, passCam = null, passSides = null, passStamp = null; const known = new Map(); // known: this frame's cameras
  const state = renderer.tbCells = { on: true, show(root, test) { root.traverse((o) => { const c = o.geometry?.tbCells; if (!c) return; let all = true; const off = new Uint8Array(c.n); for (let i = 0; i < c.n; i++) { const b = c.box, q = i * 6; if (!test((b[q] + b[q + 3]) / 2, (b[q + 1] + b[q + 4]) / 2, (b[q + 2] + b[q + 5]) / 2)) { off[i] = 1; all = false; } } c.off = all ? null : off; }); } };
  renderer.shadowMap.render = function (lights, scene, camera) { view = camera; known.clear(); try { return shadow.call(this, lights, scene, camera); } finally { view = null; known.clear(); } };
  const sidesFor = (camera) => {
    if (view && !camera.isOrthographicCamera) return sides(camera); // a lamp turns one camera to six sides in turn
    if (view) { let p = known.get(camera); if (!p) known.set(camera, p = view.isPerspectiveCamera || view.isOrthographicCamera ? [...sides(camera), ...shadowSides(view, camera)] : sides(camera)); return p; }
    M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); // the picture itself: worked out again only when the camera has moved
    if (passCam !== camera || !passStamp?.equals(M)) { passCam = camera; (passStamp ||= new THREE.Matrix4()).copy(M); passSides = sides(camera); }
    return passSides;
  };
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (!state.on || !camera || camera.isArrayCamera) return draw.apply(this, arguments);
    const c = geometry.tbCells;
    if (!c || group || !object.isMesh || object.isInstancedMesh || !object.matrixWorld.equals(plain)) {
      // anything else: in the shadow pass, left out when its shadow can only fall where nobody looks
      if (view && object.frustumCulled && object.isMesh && !object.isInstancedMesh && !object.isSkinnedMesh && !object.isBatchedMesh && geometry.boundingSphere && !ballIn(sidesFor(camera), S.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld))) return;
      return draw.apply(this, arguments);
    }
    const P = sidesFor(camera), { n, start, count, box, off } = c, R = geometry.drawRange; let from = -1, to = 0;
    try {
      for (let i = 0; i < n; i++) { const gone = off !== null && off[i] === 1, yes = !gone && boxIn(P, box, i * 6); if (yes) { if (from < 0) from = start[i]; to = start[i] + count[i]; }
        else if (from >= 0 && (gone || start[i] + count[i] - to > 1500)) { R.start = from; R.count = to - from; draw.call(this, camera, scene, geometry, material, object, null); from = -1; } } // 500 triangles or fewer are cheaper drawn than skipped
      if (from >= 0) { R.start = from; R.count = to - from; draw.call(this, camera, scene, geometry, material, object, null); }
    } finally { R.start = 0; R.count = Infinity; }
  };
}

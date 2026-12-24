// The key: a chubby gold key. A thick round ring, a short stout shaft with one collar, two big square teeth.
// One vertex-coloured mesh, one draw call, ready for gfx/instancing.js.
import * as K from '../kit.js';

const TAU = Math.PI * 2, SPIN_Y = 0.12;
const GOLD = '#ffd21f', DEEP = '#f9ab12'; // the coin's two golds
const BOW = { y: 0.76, r: 0.215, sides: 15, w: 0.097, d: 0.108 }; // middle of the ring's bar, half its width, half its thickness

function keyGeo() {
  const p = [], n = [], c = [], idx = [], col = new K.THREE.Color();
  const v = (P, N, hex) => { const l = Math.hypot(...N); col.set(hex); p.push(...P); n.push(...N.map((q) => q / l)); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
  // skin between two rings of vertices, `a` first, each counter-clockwise seen from the end `b` lies toward
  const band = (a, b) => a.forEach((_, i) => { const j = (i + 1) % a.length; idx.push(a[i], a[j], b[j], a[i], b[j], b[i]); });
  const cap = (l) => { for (let i = 1; i < l.length - 1; i++) idx.push(l[0], l[i], l[i + 1]); };

  // round off the end of an eight-sided bar `e` into a flat four-sided face `f`
  const end = (e, f) => { cap(f); for (let i = 0; i < 4; i++) { const s = e[i * 2], t = e[i * 2 + 1], w = e[(i * 2 + 2) % 8], q = f[i], u = f[(i + 1) % 4]; idx.push(t, w, u, s, t, u, s, u, q); } };

  // ---- ring: a five-sided bar whose normals are those of a round one, so light rolls over it. Deep gold inside the hole
  const bar = [36, 108, 180, 252, 324].map((q) => q / 360 * TAU);
  const loops = Array.from({ length: BOW.sides }, (_, i) => { const a = i / BOW.sides * TAU, sx = Math.sin(a), cy = Math.cos(a);
    return bar.map((b) => { const out = Math.cos(b), z = Math.sin(b), r = BOW.r + out * BOW.w; return v([sx * r, BOW.y + cy * r, z * BOW.d / 0.951], [sx * out, cy * out, z], out < -0.5 ? DEEP : GOLD); }); });
  loops.forEach((l, i) => band(loops[(i + 1) % loops.length], l));

  // ---- shaft and collar, turned: [radius, height, normal out, normal up, colour]
  const S = 8, turn = ([r, y, no, nu, hex]) => Array.from({ length: S }, (_, i) => { const a = -(i + 0.5) / S * TAU; return v([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * no, nu, Math.sin(a) * no], hex); });
  const [foot, low, top] = [[0.066, 0, 0.1, -1, GOLD], [0.1, 0.038, 1, -0.1, GOLD], [0.1, 0.42, 1, 0, GOLD]].map(turn);
  band(low, top); cap(foot); band(foot, low);
  const [under, c0, c1, over] = [[0.146, 0.398, 0.6, -1, DEEP], [0.146, 0.398, 1, -0.5, GOLD], [0.162, 0.458, 1, 0.15, GOLD], [0.128, 0.49, 0.35, 1, GOLD]].map(turn);
  cap(under); band(c0, c1); band(c1, over); cap(over);

  // ---- teeth: blocks with every edge rounded off
  const tooth = (y0, y1, x1, hz) => {
    const b = 0.035, y = (y0 + y1) / 2, hy = (y1 - y0) / 2;
    const side = [[1, 0, 1, -1], [1, 0, 1, 1], [0, 1, 1, 1], [0, 1, -1, 1], [-1, 0, -1, 1], [-1, 0, -1, -1], [0, -1, -1, -1], [0, -1, 1, -1]]; // normal y, z, then the corner
    const loop = (x) => side.map(([ny, nz, cy, cz]) => v([x, y + cy * (hy - (ny ? 0 : b)), cz * (hz - (nz ? 0 : b))], [0, ny, nz], GOLD));
    const a = loop(0.05), e = loop(x1 - b), f = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([cy, cz]) => v([x1, y + cy * (hy - b), cz * (hz - b)], [1, 0, 0], GOLD));
    band(a, e); end(e, f);
  };
  tooth(0.03, 0.17, 0.295, 0.074); tooth(0.228, 0.35, 0.24, 0.074);
  const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry();
  g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx);
  // face every triangle the way its normals point
  for (let i = 0, V = (k, a = p) => K.V3(...a.slice(idx[k] * 3, idx[k] * 3 + 3)); i < idx.length; i += 3) if (V(i + 1).sub(V(i)).cross(V(i + 2).sub(V(i))).dot(V(i, n).add(V(i + 1, n)).add(V(i + 2, n))) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx); return g;
}
// the coin's gold
const goldMat = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.07, vertexColors: true, emissive: '#d08400', glow: 0.42 });

function build() {
  const M = new K.Model('key'); M.joint('spin', null, [0, SPIN_Y, 0]);
  M.add(keyGeo(), goldMat(), 'spin', { name: 'keyMesh', receive: false });
  return M.bake();
}

export default {
  id: 'key', label: 'Key', family: 'Items', old: 'key',
  blurb: 'A chubby gold key with a round ring and two big teeth.',
  build, anims: ['idle'],
  animate(g, t) { const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.2; J.spin.position.y += Math.sin(t * 2.2) * 0.06; },
  hitbox: [{ type: 'cylinder', size: [0.5, 1.2], sensor: true, note: 'pickup area' }],
  views: [{ label: 'Key' }],
  notes: 'One vertex-coloured mesh, one draw call. Joint "spin" is the game\'s spin node. The game only counts keys: Lad never holds one and it does not follow him, and there are no key colours, so there is no carried view and no variant.',
};

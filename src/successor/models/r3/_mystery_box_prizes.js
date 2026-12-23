// The prizes shown in the Mystery Box on the gallery page, and the two helpers that show any prize well: `fit` and `face`.
// Boots and cape are the finished powerups. Coin, heart and gem are plain copies, so nothing here depends on another piece's file layout.
import * as K from '../kit.js';
import boots from './pu_boots.js';
import cape from './pu_cape.js';
const { THREE, V3, TAU, mix, sstep } = K;

// ---------- fit: any model, whatever its size, origin or pose, is centred and scaled by its bounding box to fill the case.
// Returns a group with the prize's middle at its origin. Limits in metres: height, width seen from the front, and the widest it gets while turning
// yaw: turns a prize to its best side first
export const ROOM = { h: 0.66, w: 0.7, round: 0.86 };
export function fit(model, yaw = 0, room = ROOM) {
  const spin = new THREE.Group(); spin.add(model); model.position.set(0, 0, 0); model.rotation.y = yaw; model.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(model, true), s = b.getSize(V3()), k = Math.min(room.h / Math.max(s.y, 1e-3), room.w / Math.max(s.x, 1e-3), room.round / Math.max(Math.hypot(s.x, s.z), 1e-3));
  model.scale.multiplyScalar(k); model.position.copy(b.getCenter(V3()).multiplyScalar(-k)); model.traverse((m) => { m.castShadow = m.receiveShadow = false; }); // the case shades its own inside
  const holder = new THREE.Group(); holder.add(spin); holder.userData.turn = spin; holder.userData.half = s.x * k / 2; face(holder); return holder; // turn: rotate this for the slow swing. half: half its width
}
// ---------- face: the holder's front always looks at whichever camera is drawing it (and leans half way up or down to it), so a flat coin is never seen edge-on. Works with split screens.
// Seen at a corner post, the prize also steps aside and stays 0.1 m to the right of the post, so the post does not hide its middle. userData.aside (0..1) fades that out once it has left the box
const CORNER = Math.PI / 4, step = (a) => { const q = ((a % (2 * CORNER)) + 2 * CORNER) % (2 * CORNER); return Math.max(0, 0.105 + Math.SQRT1_2 * Math.sin(CORNER - q)) * sstep(0.6, 0.67, q); };
const eye = V3();
export function face(holder) {
  const look = (r, s, cam) => { if (!holder.parent) return; eye.setFromMatrixPosition(cam.matrixWorld); holder.parent.worldToLocal(eye).sub(holder.position); const a = Math.atan2(eye.x, eye.z), x = step(a) * (holder.userData.aside ?? 1), turn = holder.userData.turn, e = -0.55 * Math.atan2(eye.y, Math.hypot(eye.x, eye.z)); if (Math.abs(a - holder.rotation.y) + Math.abs(e - holder.rotation.x) + Math.abs(x - turn.position.x) > 1e-5) { turn.position.x = x; holder.rotation.set(e, a, 0, 'YXZ'); holder.updateMatrixWorld(true); } };
  holder.traverse((m) => { if (m.isMesh) m.onBeforeRender = look; });
}

// ---------- coin: its 1 is one straight bar
const Coin = (() => {
  const SIDES = 18, R = 0.4;
  const GOLD = '#ffd21f', DEEP = '#f9ab12';
  const RIM = { r: 0.3, z: 0.1 }, EDGE_Z = 0.052, DISH_Z = 0.088; // crest of the rim, half the edge band, middle of the dish
  const ONE = [[-0.058, -0.2], [0.058, -0.2], [0.058, 0.2], [-0.058, 0.2]], ONE_Z = 0.116, PALE = '#ffec5c', SIDE = '#d98a0a';
  function coin() {
    const p = [], n = [], c = [], idx = [], col = new K.THREE.Color();
    const v = (x, y, z, nx, ny, nz, hex) => { const l = Math.hypot(nx, ny, nz); col.set(hex); p.push(x, y, z); n.push(nx / l, ny / l, nz / l); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
    const ring = (r, z, out, up, hex) => Array.from({ length: SIDES }, (_, i) => { const a = (i + 0.5) / SIDES * TAU, x = Math.sin(a), y = Math.cos(a); return v(x * r, y * r, z, x * out, y * out, up, hex); });
    const edge = [];
    for (const s of [1, -1]) {
      const tri = (a, b, d) => (s > 0 ? idx.push(a, b, d) : idx.push(a, d, b));
      const outer = ring(R, EDGE_Z * s, 1, 0.35 * s, GOLD), crest = ring(RIM.r, RIM.z * s, 0.25, s, GOLD), lip = ring(RIM.r, RIM.z * s, 0, s, DEEP);
      const mid = v(0, 0, DISH_Z * s, 0, 0, s, DEEP);
      for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES; tri(outer[j], outer[i], crest[i]); tri(outer[j], crest[i], crest[j]); tri(lip[j], lip[i], mid); }
      // the mark: a raised 1, the right way round on both sides
      const at = ([x, y], z, nx, ny, nz, hex) => v(x * s, y, z * s, nx * s, ny, nz * s, hex), top = ONE.map((q) => at(q, ONE_Z, 0, 0, 1, PALE));
      for (const [a, b, d] of K.THREE.ShapeUtils.triangulateShape(ONE.map((q) => new K.THREE.Vector2(...q)), [])) idx.push(top[a], top[b], top[d]);
      ONE.forEach((q, i) => { const w = ONE[(i + 1) % ONE.length], nx = w[1] - q[1], ny = q[0] - w[0], [a, b, d, e] = [[q, ONE_Z], [w, ONE_Z], [q, 0.08], [w, 0.08]].map(([k, z]) => at(k, z, nx, ny, 0, SIDE)); idx.push(a, d, b, b, d, e); });
      edge.push(outer);
    }
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, [a, b] = edge; idx.push(a[i], a[j], b[i], b[i], a[j], b[j]); }
    const F = K.THREE.Float32BufferAttribute, g = new K.THREE.BufferGeometry();
    g.setAttribute('position', new F(p, 3)); g.setAttribute('normal', new F(n, 3)); g.setAttribute('color', new F(c, 3)); g.setIndex(idx);
    return g;
  }
  // a warm glow keeps the shaded side golden instead of brown
  const gold = () => K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.07, vertexColors: true, emissive: '#d08400', glow: 0.42 });
  return () => new THREE.Mesh(coin(), gold());
})();

// ---------- heart
const Heart = (() => {
  const MID = 0.36;
  const DEPTH = 0.24;                           // half the thickness in the middle
  // points along the outline from cleft (0) to point (1), closest where it curves most; the left side mirrors them
  const STOPS = [0, 0.09, 0.185, 0.275, 0.365, 0.46, 0.575, 0.71, 0.845, 0.935], AROUND = [...STOPS, 1, ...STOPS.slice(1).reverse().map((k) => 2 - k)];
  const RINGS = [24, 50, 72, 90, 108, 130, 156]; // front to back, 90 is the outline
  // right half of the outline, cleft to point
  const HALF = new K.THREE.CurvePath();
  for (const q of [
    [[0, 0.585], [0.04, 0.655], [0.11, 0.7], [0.195, 0.7]],
    [[0.195, 0.7], [0.32, 0.7], [0.4, 0.605], [0.4, 0.485]],
    [[0.4, 0.485], [0.4, 0.29], [0.25, 0.155], [0.11, 0.05]],
    [[0.11, 0.05], [0.07, 0.016], [0.04, 0], [0, 0]],
  ]) HALF.add(new K.THREE.CubicBezierCurve(...q.map((a) => new K.THREE.Vector2(...a))));
  HALF.arcLengthDivisions = 400;
  // 0 = cleft, 1 = point, 2 = cleft again by the left side
  const edge = (k) => { k = ((k % 2) + 2) % 2; const p = HALF.getPointAt(k > 1 ? 2 - k : k); return k > 1 ? p.setX(-p.x) : p; };
  // u runs from the middle of the front (0) over the outline (90 degrees) to the middle of the back (180)
  function skin(k, u) {
    const e = edge(k), s = Math.sin(u), q = s * s, dx = e.x, dy = e.y - MID, l = Math.hypot(dx, dy), r = mix(0.33, l, q) / l * s; // rings turn from round to heart-shaped, so the crease fades out
    const x = dx * r, y = MID + dy * r;
    const fat = mix(0.68, 1, sstep(-0.02, 0.42, y)) * (1 - 0.12 * Math.exp(-((x / 0.09) ** 2)) * sstep(0.36, 0.6, y)) + 0.17 * Math.exp(-(((Math.abs(x) - 0.2) / 0.17) ** 2) - (((y - 0.5) / 0.2) ** 2)); // the last term is the ball of each lobe
    return V3(x, y, Math.sign(Math.cos(u)) * DEPTH * Math.pow(Math.abs(Math.cos(u)), 0.76) * fat);
  }
  // true normal, eased toward that of a plain egg, so the light rolls over the crease in one sweep
  function normalAt(k, u) {
    const e = 0.02, a = skin(k + e, u).sub(skin(k - e, u)), b = skin(k, u + e * 2).sub(skin(k, u - e * 2)), p = skin(k, u);
    return a.cross(b).normalize().addScaledVector(V3(p.x / 0.16, (p.y - MID) / 0.13, p.z / 0.06).normalize(), 0.6).normalize();
  }
  function heart() {
    const P = [], N = [], C = [], idx = [], low = new K.THREE.Color('#d81226'), top = new K.THREE.Color('#ff4650'), c = new K.THREE.Color();
    const put = (p, n) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); c.lerpColors(low, top, sstep(0.05, 0.66, p.y)); C.push(c.r, c.g, c.b); return P.length / 3 - 1; };
    const n = AROUND.length, half = n / 2, rings = RINGS.map((d) => AROUND.map((k) => put(skin(k, d * Math.PI / 180), normalAt(k, d * Math.PI / 180))));
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = rings[r][i], b = rings[r][j], d = rings[r + 1][i], e = rings[r + 1][j];
      if ((i < half) === (r < 3)) idx.push(a, d, e, a, e, b); else idx.push(a, d, b, b, d, e); // diagonals mirror left to right and front to back
    }
    const front = put(skin(0, 0), V3(0, 0, 1)), back = put(skin(0, Math.PI), V3(0, 0, -1)), F = rings[0], B = rings[rings.length - 1];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(front, F[i], F[j], back, B[j], B[i]); }
    const g = new K.THREE.BufferGeometry(), f = K.THREE.Float32BufferAttribute;
    g.setAttribute('position', new f(P, 3)); g.setAttribute('normal', new f(N, 3)); g.setAttribute('color', new f(C, 3)); g.setIndex(idx);
    return K.flip(g);
  }
  const sweet = () => K.mat('#ffffff', { finish: 'rubber', env: 0.05, spec: 0.42, sharp: 40, rim: 0.1, vertexColors: true, emissive: '#c00b1e', glow: 0.4 });
  return () => new THREE.Mesh(heart(), sweet());
})();

// ---------- gem
const Gem = (() => {
  // deep: shaded end of a facet, body: main colour, hot: the light gathered in the point, edge: soft bevels and the top
  const RUBY = { deep: '#a00038', body: '#ec1038', hot: '#ff4c58', edge: '#ff8a94' };
  const N = 6, TOP = { r: 0.265, y: 0.31 }, WAIST = { r: 0.43, y: 0.08 }, POINT = -0.5, BEVEL = 0.026, PUFF = 0.3;
  // The cut as planes. Facets are pulled in by the bevel, then joined by strips and corner pieces.
  function facets() {
    const at = (i, r, y) => { const a = i / N * K.TAU; return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, out = [];
    out.push({ kind: 'top', i: 0, v: Array.from({ length: N }, (_, i) => at(i, TOP.r, TOP.y)) });
    for (let i = 0; i < N; i++) out.push({ kind: 'crown', i, v: [at(i, WAIST.r, WAIST.y), at(i + 1, WAIST.r, WAIST.y), at(i + 1, TOP.r, TOP.y), at(i, TOP.r, TOP.y)] });
    for (let i = 0; i < N; i++) out.push({ kind: 'point', i, v: [V3(0, POINT, 0), at(i + 1, WAIST.r, WAIST.y), at(i, WAIST.r, WAIST.y)] });
    return out;
  }
  function gemGeo(pal) {
    const C = Object.fromEntries(Object.entries(pal).map(([k, h]) => [k, new THREE.Color(h)])), F = facets(), key = (q) => q.toArray().map((x) => Math.round(x * 1e4)).join();
    const p = [], n = [], c = [], idx = [], corners = new Map(), edges = new Map();
    F.forEach((f) => {
      f.n = f.v[1].clone().sub(f.v[0]).cross(f.v[2].clone().sub(f.v[0])).normalize(); f.c = f.v.reduce((s, q) => s.add(q), V3(0, 0, 0)).divideScalar(f.v.length);
      f.v.forEach((q) => { const k = key(q); (corners.get(k) || corners.set(k, { q, f: [] }).get(k)).f.push(f); });
    });
    // the inner corner for each gem corner: where its facets meet once all are moved in by the bevel
    for (const o of corners.values()) { const [a, b, d] = o.f, m = new THREE.Matrix3().set(...a.n.toArray(), ...b.n.toArray(), ...d.n.toArray()); o.in = V3(...[a, b, d].map((f) => f.n.dot(o.q) - BEVEL)).applyMatrix3(m.invert()); }
    const tri = (a, b, d) => { const v = [a, b, d].map((i) => V3().fromArray(p, i * 3)); const x = v[1].sub(v[0]).cross(v[2].sub(v[0])); x.dot(V3().fromArray(n, a * 3)) < 0 ? idx.push(a, d, b) : idx.push(a, b, d); };
    const vert = (q, nn, col) => { p.push(...q.toArray()); n.push(...nn.toArray()); c.push(col.r, col.g, col.b); return p.length / 3 - 1; };
    const paint = (f, q) => {
      if (f.kind === 'top') return C.body.clone().lerp(C.edge, 0.42);
      const low = q.y < (f.kind === 'crown' ? 0.15 : -0.2), odd = f.i % 2;
      if (f.kind === 'crown') return C.body.clone().lerp(low ? C.deep : C.edge, low ? 0.25 + 0.3 * odd : 0.1);
      return low ? C.hot.clone().multiplyScalar(1.35) : C.deep.clone().lerp(C.body, odd ? 0.05 : 0.8);
    };
    for (const f of F) {
      const ids = f.v.map((q) => {
        const o = corners.get(key(q)), s = o.in.clone().addScaledVector(f.n, BEVEL), nn = f.n.clone().addScaledVector(s.clone().sub(f.c).normalize(), PUFF).normalize();
        const e = vert(s, nn, q.y === POINT ? C.hot.clone().multiplyScalar(1.45) : paint(f, s).lerp(C.edge, f.kind === 'point' ? 0.14 : 0.26)); (o.ring ??= []).push([f, e]); return { e, k: key(q), face: vert(s, nn, paint(f, s)) };
      });
      for (let i = 1; i < ids.length - 1; i++) tri(ids[0].face, ids[i].face, ids[i + 1].face);
      ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length], k = [a.k, b.k].sort().join('|'), l = edges.get(k) || edges.set(k, []).get(k); l.push(a.k < b.k ? [a.e, b.e] : [b.e, a.e]); });
    }
    for (const [[a, b], [d, e]] of edges.values()) { tri(a, b, e); tri(a, e, d); }
    for (const o of corners.values()) {
      const m = o.q.clone().normalize(), u = V3(0.3, 0.7, 0.6).cross(m).normalize(), w = m.clone().cross(u), ang = ([, i]) => { const q = V3().fromArray(p, i * 3).sub(o.in); return Math.atan2(q.dot(w), q.dot(u)); };
      const l = o.ring.sort((x, y) => ang(x) - ang(y)); for (let i = 1; i < l.length - 1; i++) tri(l[0][1], l[i][1], l[i + 1][1]);
    }
    const A = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
    g.setAttribute('position', new A(p, 3)); g.setAttribute('normal', new A(n, 3)); g.setAttribute('color', new A(c, 3)); g.setIndex(idx); return g;
  }
  // Glass is lit from inside: the painted colours also glow, so the shaded side stays clear and bright.
  function glassMat() {
    const m = K.mat('#c4c4c4', { finish: 'gloss', env: 0, spec: 0.75, sharp: 90, rim: 0.1, vertexColors: true, emissive: '#ffffff', glow: 0.6, unique: true }), kit = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { kit(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;'); };
    m.customProgramCacheKey = () => 'gemGlass'; return m;
  }
  return () => new THREE.Mesh(gemGeo(RUBY), glassMat());
})();

// always in this order; neighbours differ as much as they can in shape and colour
export const PRIZES = [['coin', Coin], ['heart', Heart], ['cape', () => cape.build(), -0.25], ['gem', Gem], ['boots', () => boots.build(), -1.3]];
export const prizes = () => PRIZES.map(([name, make, yaw]) => { const o = fit(make(), yaw); o.name = 'prize_' + name; return o; });
export const reveal = (holder, on) => { holder.visible = on; holder.traverse((m) => { if (m.isMesh) m.visible = on; }); };

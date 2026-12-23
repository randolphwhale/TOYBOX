// The Goal Star: a fat, puffy gold star with round points, in the coin's gold, with a soft glow behind it.
// Also home of plumpStar(), which the Bonus Star borrows.
import * as K from '../kit.js';
const { THREE, TAU } = K;

// A plump five-pointed star, centred on the origin, facing +Z. The form is five fat tapering arms and a round body melted together like dough.
// Only one twentieth of it is worked out (half an arm, one face); the rest is that piece mirrored and turned, so the symmetry is exact. The shading
// comes from the true form, not from the light mesh laid over it. 460 triangles.
//   R reach, tip / belly = arm thickness at the point and in the middle, body = radius of the round body, melt = how softly it all joins,
//   deep = front-to-back scale, dome = how far the shading follows one even dome, main, shade: body colour and the soft darkening between the arms
export function plumpStar({ R = 0.95, tip = 0.2, belly = 0.36, body = 0.47, melt = 0.12, deep = 0.84, dome = 0.62, main = '#ffd21f', shade = '#f9ab12' } = {}) {
  const L = R - tip, arms = Array.from({ length: 5 }, (_, i) => [Math.sin(i / 5 * TAU), Math.cos(i / 5 * TAU)]), v = TAU / 10, e = 1e-3;
  const f = (x, y, z) => { let s = Math.exp(-(Math.hypot(x, y, z) - body) / melt); for (const [ax, ay] of arms) { const h = K.clamp((x * ax + y * ay) / L, 0, 1); s += Math.exp(-(Math.hypot(x - ax * h * L, y - ay * h * L, z) - K.mix(belly, tip, h * h * (3 - 2 * h))) / melt); } return -melt * Math.log(s); };
  const A = new THREE.Color(main), B = new THREE.Color(shade), c = new THREE.Color(), D = K.V3();
  // where a line from the point (0, o) on the arm's axis, heading (dx, dy, dz), leaves the form
  const hit = (o, dx, dy, dz) => {
    let a = 0, b = 2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(dx * m, o + dy * m, dz * m) < 0) a = m; else b = m; }
    const x = dx * a, y = o + dy * a, z = dz * a, n = K.V3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), (f(x, y, z + e) - f(x, y, z - e)) / deep).normalize();
    n.lerp(D.set(x, y, z * 1.5).normalize(), dome).normalize();
    return { x, y, z: z * deep, n };
  };
  // rows of points from the ridge of the arm (first) round to the outline (last): the valley, the arm, its shoulder, then the round end
  const row = (o, turn, lift, n, o2 = o) => Array.from({ length: n + 1 }, (_, j) => { const q = j / n * TAU / 4, s = Math.sin(q); return hit(K.mix(o, o2, j / n), s * Math.sin(turn) * Math.cos(lift), s * Math.cos(turn) * Math.cos(lift) + Math.sin(lift), Math.cos(q) * Math.cos(lift)); });
  const neck = hit(0, Math.sin(v * 0.78), Math.cos(v * 0.78), 0).y;
  const rows = [row(0, v, 0, 3), row(L * 0.5, TAU / 4, 0, 3, neck), row(L * 0.93, TAU / 4, 0, 3), row(L, TAU / 4, 0.5, 2), row(L, TAU / 4, 1.02, 2), [hit(L, 0, 1, 0)]];
  const valley = Math.hypot(rows[0][3].x, rows[0][3].y), tris = [], off = (a, b) => Math.abs(f((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 / deep));
  for (let k = 0; k < 5; k++) { // sew neighbouring rows together, always along the edge that lies closest to the true form
    const O = rows[k], I = rows[k + 1]; let o = 0, i = 0;
    while (o < O.length - 1 || i < I.length - 1) {
      const stepO = i === I.length - 1 || (o < O.length - 1 && (O.length === I.length && o !== i ? o < i : O.length !== I.length ? (o + 1) / (O.length - 1) <= (i + 1) / (I.length - 1) : off(O[o + 1], I[i]) <= off(O[o], I[i + 1])));
      if (stepO) { tris.push([O[o], O[o + 1], I[i]]); o++; } else { tris.push([O[o], I[i + 1], I[i]]); i++; }
    }
  }
  const pos = [], nor = [], col = [], idx = [], seen = new Map(), clean = (n) => (Math.abs(n) < 1e-5 ? 0 : n);
  for (const [ax, ay] of arms) for (const mx of [1, -1]) for (const mz of [1, -1]) {
    const put = (p) => {
      const turn = (x, y) => [clean(x * mx * ay + y * ax), clean(y * ay - x * mx * ax)], [x, y] = turn(p.x, p.y), z = clean(p.z) * mz, key = [x, y, z].map((q) => Math.round(q * 1e4) + 0).join();
      if (seen.has(key)) return seen.get(key);
      const [nx, ny] = turn(p.n.x, p.n.y), r = Math.hypot(x, y), low = (0.5 - 0.5 * Math.cos(Math.atan2(p.x, p.y) * 5)) * K.sstep(valley * 0.3, valley, r); c.copy(A).lerp(B, low);
      pos.push(x, y, z); nor.push(nx, ny, clean(p.n.z) * mz); col.push(c.r, c.g, c.b); seen.set(key, pos.length / 3 - 1); return pos.length / 3 - 1;
    };
    for (const [a, b, d] of tris) mx * mz < 0 ? idx.push(put(a), put(d), put(b)) : idx.push(put(a), put(b), put(d));
  }
  const F = THREE.Float32BufferAttribute, g = new THREE.BufferGeometry();
  g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('color', new F(col, 3)); g.setIndex(idx); return g;
}

// One soft round light that always faces the camera. It is a shallow cone, open toward the camera: the middle lies behind the star, the edge stays
// clear of the ground.
let haloGeo = null, haloMat = null;
function softGlow() {
  if (!haloMat) {
    const map = K.paint(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 1], [0.45, 0.8], [0.6, 0.45], [0.73, 0.12], [0.86, 0]]) q.addColorStop(t, `rgba(255,246,190,${a})`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
    haloMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    haloMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xyz += transformed * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * mvPosition;'); };
    haloGeo = new THREE.CircleGeometry(1.45, 8); haloGeo.attributes.position.setZ(0, -1.1); haloGeo.boundingSphere = new THREE.Sphere(K.V3(0, 0, 0), 2); haloGeo.boundingBox = new THREE.Box3(K.V3(-0.5, -0.5, -0.3), K.V3(0.5, 0.5, 0.3)); // the light does not count toward the star's size
  }
  const m = new THREE.Mesh(haloGeo, haloMat); m.name = 'glow'; m.raycast = () => {}; return m;
}

export const MID = 0.95;
function build() {
  const M = new K.Model('goal_star'); M.joint('spin', null, [0, MID, 0]); M.joint('goalHalo', 'spin', [0, 0.12, 0]);
  M.add(plumpStar(), K.mat('#ffffff', { finish: 'metal', env: 0.1, spec: 0.5, sharp: 26, rim: 0.07, vertexColors: true, emissive: '#d08400', glow: 0.42 }), 'spin', { name: 'star', receive: false });
  const g = M.bake(); g.getObjectByName('goalHalo').add(softGlow()); return g;
}
function animate(g, t) {
  const J = g.userData.model.rest(); J.spin.position.y = MID + Math.sin(t * 2) * 0.12; J.spin.rotation.y = t * 1.6; J.goalHalo.scale.setScalar(1 + Math.sin(t * 2) * 0.05);
}
export default {
  id: 'goal_star', label: 'Goal Star', family: 'Items', old: 'goal_star',
  blurb: 'A fat, puffy gold star with round points and a soft glow.',
  build, animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.9, 2], sensor: true, note: 'touch to win, the same as now' }],
  views: [{ label: 'Goal Star' }],
  notes: 'Joint "spin" is what the game turns and bobs. Joint "goalHalo" is the soft glow (always faces the camera) and hides with it.',
};

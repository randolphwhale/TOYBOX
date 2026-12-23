// The Goal Star: a fat, puffy gold star with round points, in the coin's gold, with a soft glow behind it.
// Also home of plumpStar(), which the Bonus Star borrows.
import * as K from '../kit.js';
const { THREE, TAU } = K;

// A plump five-pointed star, centred on the origin, facing +Z. The form is five fat tapering arms melted together like dough; a light mesh is laid
// over it and takes its shading from the true form, so it stays smooth.
//   R reach, tip / belly = arm thickness at the point and in the middle, melt = how softly the arms join, deep = front-to-back scale
//   main, shade: colours of the body and of the soft darkening between the arms
export function plumpStar({ R = 0.95, tip = 0.2, belly = 0.41, melt = 0.1, deep = 0.84, main = '#ffd21f', shade = '#f9ab12' } = {}) {
  const L = R - tip, arms = Array.from({ length: 5 }, (_, i) => [Math.sin(i / 5 * TAU), Math.cos(i / 5 * TAU)]);
  const f = (x, y, z) => { let s = 0; for (const [ax, ay] of arms) { const h = K.clamp((x * ax + y * ay) / L, 0, 1); s += Math.exp(-(Math.hypot(x - ax * h * L, y - ay * h * L, z) - K.mix(belly, tip, h)) / melt); } return -melt * Math.log(s); };
  const solve = (g) => { let a = 0, b = 2; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (g(m) < 0) a = m; else b = m; } return a; };
  const pos = [], nor = [], col = [], idx = [], A = new THREE.Color(main), B = new THREE.Color(shade), c = new THREE.Color(), e = 1e-3;
  const valley = solve((r) => f(r * Math.sin(TAU / 10), r * Math.cos(TAU / 10), 0));
  const put = (x, y, z) => {
    const n = K.V3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), (f(x, y, z + e) - f(x, y, z - e)) / deep).normalize();
    pos.push(x, y, z * deep); nor.push(n.x, n.y, n.z);
    const a = Math.atan2(x, y), r = Math.hypot(x, y), low = Math.pow(0.5 - 0.5 * Math.cos(a * 5), 1.5) * K.sstep(valley * 0.45, valley, r); c.copy(A).lerp(B, low); col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  // rings of points: angles round one arm, and how far out from the middle (1 = the outline)
  const ring = (angles, s, side) => arms.flatMap((_, i) => angles.map((q) => { const a = i / 5 * TAU + q, sx = Math.sin(a), sy = Math.cos(a), r = solve((t) => f(t * sx, t * sy, 0)) * s, x = sx * r, y = sy * r; return { a, i: put(x, y, side ? solve((z) => f(x, y, z)) * side : 0) }; }));
  const v = TAU / 10, rim = ring([-0.38, -0.17, -0.062, 0.062, 0.17, 0.38, v], 1, 0);
  for (const side of [1, -1]) {
    const tri = (a, b, d) => (side > 0 ? idx.push(a, b, d) : idx.push(a, d, b));
    const rings = [rim, ring([-0.33, -0.1, 0.1, 0.33, v], 0.9, side), ring([-0.24, 0, 0.24, v], 0.66, side), ring([0, v], 0.36, side)], mid = put(0, 0, solve((z) => f(0, 0, z)) * side);
    for (let k = 0; k < 3; k++) { // zip two rings together, always taking the nearer next point
      const O = rings[k], I = rings[k + 1]; let o = 0, i = 0; const at = (l, j) => l[j % l.length].i, an = (l, j) => l[j % l.length].a + (j >= l.length ? TAU : 0);
      while (o < O.length || i < I.length) { if (i >= I.length || (o < O.length && an(O, o + 1) + an(O, o) <= an(I, i + 1) + an(I, i))) { tri(at(O, o + 1), at(O, o), at(I, i)); o++; } else { tri(at(O, o), at(I, i), at(I, i + 1)); i++; } }
    }
    const I = rings[3]; I.forEach((q, j) => tri(I[(j + 1) % I.length].i, q.i, mid));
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

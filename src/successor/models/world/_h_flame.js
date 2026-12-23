// The one flame of the hazards: a designed cartoon fire of licking tongues. One mesh, one draw, however many flames share the node.
//   addFlame(m, { name, p, r, h, full, at, turn, parent, ... }) -> the named node (r, h = widest radius and height in metres, foot at p)
//   flicker(node, t, across, up)      pose one flame at time t; across / up scale its width and height. The tongues are laid out again
//                                     for the new height, so a sputter is a proper small flame and not a squashed big one
//   flickerRow(node, t, across, up)   the same for a node that holds several flames; every foot stays in place
// Everything loops in 2.4 s and depends only on t: no clock, no random. Instances share the material and the painted texture;
// each has its own vertices, so a piece shifts its phase by adding to t.
//
// How it works. Every lick (the body and each tongue) has a SKIN turned inside out, so only its far side is drawn, and a HEART in
// front of it. From any side that gives a pale heart inside an orange body with red tips, crisp edged and fully opaque: nothing to sort.
// The picture is painted with u = foot to tip (left half heart, right half skin) and v = round the flame, and it slides round and up.
import { THREE, TAU, clamp, mix, sstep, paint } from '../worldkit.js';
import { shadeOf } from '../../../gfx/paletteShades.js';

export const FLAME = '#ff7a12'; // the main colour; the shades below follow it
export const FLAME_SHADES = ['#fff7b8', '#ffdb3c', '#ffb01f', '#f4500f', '#d92a10'];
export const FLAME_LOOP = 2.4;
const LOOKS = new Map();
function look(colour) {
  const key = '#' + new THREE.Color(colour).getHexString(); if (LOOKS.has(key)) return LOOKS.get(key);
  const [pale, yellow, amber, red, deep] = FLAME_SHADES.map((c) => shadeOf(c, FLAME, key)), S = 128;
  const tex = paint('flame:' + key, S * 2, S, 0, (g) => {
    // bands of colour, each ending in a row of leaning licks: [colour, where the band starts, how long its licks are, licks round, shift]
    const bands = (x0, base, list) => { g.save(); g.beginPath(); g.rect(x0, 0, S, S); g.clip(); g.fillStyle = base; g.fillRect(x0, 0, S, S);
      for (const [c, end, len, n, sh] of list) { g.fillStyle = c; const w = S / n;
        for (let k = -1; k <= n; k++) { const y = (k + sh) * w, L = len * [1, 0.6, 0.82][(k + n) % n % 3] * S, e = x0 + end * S;
          g.beginPath(); g.moveTo(x0 - 2, y - 1); g.lineTo(e, y - 1); g.bezierCurveTo(e + L * 0.45, y + w * 0.1, e + L * 0.6, y + w * 0.62, e + L, y + w * 0.98); g.bezierCurveTo(e + L * 0.5, y + w * 0.98, e + L * 0.12, y + w * 0.86, e, y + w + 1); g.lineTo(x0 - 2, y + w + 1); g.fill(); } }
      g.restore(); };
    bands(0, amber, [[yellow, 0.42, 0.44, 3, 0.3], [pale, 0.1, 0.42, 3, 0.7]]);
    bands(S, deep, [[red, 0.56, 0.3, 3, 0.2], [key, 0.26, 0.34, 3, 0.6], [amber, 0.02, 0.14, 3, 0.1]]);
  }, { repeat: false });
  if (tex) { tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true; }
  // Lit by itself alone: black paint, all colour in the emissive map. Lambert and not Basic, because the game's shader patch needs its varyings.
  const m = new THREE.MeshLambertMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex }); m.userData.rim = 0; m.userData.noBatch = true;
  LOOKS.set(key, m); return m;
}

// ---- the shape. A lick is rows of rings; row 0 may be open (the body's foot) or closed (tongues), the last row is always a point.
const plan = (f) => { const L = [{ seg: f.seg, rows: f.rings, heart: false }, { seg: f.seg - 1, rows: f.rings - (f.rings > 8 ? 3 : 2), heart: true }];
  for (let i = 0; i < f.tongues; i++) L.push({ seg: 5, rows: 5, heart: false, i }, { seg: 4, rows: 3, heart: true, i }); return L; };
function shell(f) {
  const idx = []; let base = 0;
  for (const _ of f.at) for (const { seg, rows, heart, i } of plan(f)) { const w = seg + 1;
    for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) { const a = base + j * w + k, b = a + 1, c = a + w, d = c + 1, tri = [];
      if (j || i == null) tri.push([a, b, d]); if (j < rows - 1) tri.push([a, d, c]); // the last row is a point: one triangle there
      if (j === rows - 1) { tri.length = 0; tri.push([a, b, c]); }
      for (const q of tri) idx.push(...(heart ? q : [q[0], q[2], q[1]])); }
    base += w * (rows + 1); }
  const g = new THREE.BufferGeometry(), dyn = (n) => new THREE.BufferAttribute(new Float32Array(base * n), n).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', dyn(3)); g.setAttribute('uv', dyn(2)); g.setIndex(idx);
  const N = dyn(3); for (let i = 0; i < base; i++) N.setXYZ(i, 0, 1, 0); g.setAttribute('normal', N); return g;
}
// radius of the body at s (0 foot .. 1 tip), as a share of r: full = 0 a drop, 1 a column
const girth = (s, full) => { const x = Math.max(0, 1 - s); return (0.6 + 0.4 * sstep(-0.12, 0.36, s)) * (x * (1.05 - 0.05 * x) * (1 - 0.45 * sstep(0.45, 1, s)) + mix(0.2, 0.42, full) * Math.sin(Math.PI * Math.pow(s, 0.9)) * (1 - s)) * 1.06; };
function pose(g, f, t, across, up) {
  const P = g.attributes.position.array, U = g.attributes.uv.array, w = t / FLAME_LOOP * TAU, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let v = 0;
  const put = (x, y, z, a, b) => { P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; U[v * 2] = a; U[v * 2 + 1] = b; v++;
    if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; };
  f.at.forEach(([ox, oz, sc = 1], n) => {
    const H = Math.max(0.001, f.h * up * sc), R = Math.min(f.r * across * sc, H * 0.6), tall = sstep(2.4, 5, H / R), full = f.full * tall, ph = f.turn + ox * 2 + n * 2.1, B = H * mix(0.94, 0.9, tall) * (1 + 0.07 * Math.sin(w * f.beats + ph));
    const wave = f.waves, k1 = mix(0.7, 1.25, tall);
    const cx = (s) => R * mix(0.44, 0.42, tall) * Math.pow(s, 1.4) * Math.sin(TAU * k1 * s - w * wave + ph), cz = (s) => R * 0.3 * Math.pow(s, 1.4) * Math.sin(TAU * k1 * s - w * wave + ph + 1.9);
    const swell = (s) => 1 + mix(0.08, 0.13, tall) * sstep(0, 0.4, s) * Math.sin(TAU * (k1 + 0.15) * s - w * wave + ph + 0.8);
    for (const { seg, rows, heart, i } of plan(f)) {
      if (i == null) { // the body
        const top = heart ? 0.74 : 1, fat = heart ? 0.66 : 1;
        for (let j = 0; j <= rows; j++) { const q0 = j / rows, q = q0 - 0.045 * Math.sin(q0 * TAU), s = q * top, x = ox + cx(s), z = oz + cz(s), r = j === rows ? 0 : R * fat * swell(s) * (heart ? girth(q, full) : girth(s, full));
          for (let k = 0; k <= seg; k++) { const a = (k % seg) / seg * TAU, e = r * (1 + 0.12 * sstep(0, 0.2, s) * Math.sin(2 * a + s * 5 - w * wave + ph)); put(x + Math.sin(a) * e, s * B, z + Math.cos(a) * e, (heart ? 0 : 0.5) + 0.004 + 0.492 * clamp(q + 0.07 * q0 * Math.sin(TAU * q0 - w * wave)), k / seg + s * 0.5 - t / FLAME_LOOP * f.turns + n * 0.37); } }
        continue;
      }
      // a tongue: born low on the body, climbs, leans out, lets go and shrinks away; it is nothing at both ends of its life, so the restart never shows
      const life = (((t / FLAME_LOOP * f.beats + i / f.tongues + n * 0.29) % 1) + 1) % 1, size = sstep(0, 0.32, life) * (1 - sstep(0.6, 1, life)), free = sstep(0.45, 0.9, life), hot = heart ? 1 : sstep(0, 0.4, life); // a newborn tongue is still amber all over, so it swells out of the heart unseen
      const dir = ph + i * 2.4 + life * 0.7, y0 = H * mix(mix(0.02, 0.46, life), mix(0.06, 0.74, life), tall), s0 = clamp(y0 / B), rim = R * girth(s0, full) * swell(s0);
      const len = H * mix(0.52, 0.38, tall) * size, fat = R * mix(0.44, 0.46, tall) * size * (heart ? 0.58 : 1), out = rim * mix(0.15, 0.62, sstep(0.04, 0.4, life)) + R * 0.28 * free, dx = Math.sin(dir), dz = Math.cos(dir), bx = ox + cx(s0), bz = oz + cz(s0), a0 = heart ? 0.12 : 0, a1 = heart ? 0.76 : 1;
      for (let j = 0; j <= rows; j++) { const q = j / rows, s = mix(a0, a1, q), lean = out + R * size * (0.5 * Math.sin(s * 2.2) - 0.34 * s * s * s), side = R * 0.3 * Math.sin(s * 3.6 - w * f.beats + i) * s * size, r = fat * (j === 0 || j === rows ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(q, 0.56)), 1.15));
        const x = bx + dx * lean + dz * side, z = bz + dz * lean - dx * side, y = y0 + len * s;
        for (let k = 0; k <= seg; k++) { const a = (k % seg) / seg * TAU + dir; put(x + Math.sin(a) * r, y, z + Math.cos(a) * r, (heart ? 0 : 0.5) + 0.004 + 0.492 * clamp(s * hot + 0.3 * free * (1 - s)), k / seg + s * 0.5 + i * 0.3); } }
    }
  });
  g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true;
  (g.boundingBox ||= new THREE.Box3()).set(new THREE.Vector3(...lo), new THREE.Vector3(...hi)); g.boundingBox.getBoundingSphere(g.boundingSphere ||= new THREE.Sphere());
}

// seg, rings: the body's own grid. tongues: how many peel off (default by shape). colour: the main colour ('#rrggbb'), shades follow.
export function addFlame(m, { name = 'flame', p = [0, 0, 0], r = 0.4, h = 1, seg = 8, turn = 0, full = 0, rings = 8, at = [[0, 0, 1]], parent, tongues, colour = FLAME } = {}) {
  const n = m.node(name, p, parent || m.root), tall = h / r > 4, crowd = at.length > 4; // a crowd of small flames: fewer facets and one tongue each
  const f = { r, h, full, turn, at: at.map((q) => [...q]), seg: tall ? 9 : crowd ? 6 : clamp(seg, 6, 8), rings: crowd ? 5 : clamp(rings, 5, tall ? 10 : 7), tongues: tongues ?? (tall ? 5 : crowd ? 1 : at.length > 1 ? 2 : 4), waves: tall ? 4 : 3, turns: tall ? 2 : 1, beats: tall ? 3 : 2 };
  const o = new THREE.Mesh(shell(f), look(colour)); o.name = 'fire'; o.castShadow = o.receiveShadow = false; o.userData.noBatch = true; // its vertices move: never bake it into a batch
  o.geometry.userData = { fire: o.uuid }; n.userData.fire = f; n.add(o); pose(o.geometry, f, 0.6, 1, 1); return n;
}
export function flicker(n, t, across = 1, up = 1) {
  const o = n?.getObjectByName('fire'), f = n?.userData.fire; if (!o || !f) return;
  if (o.geometry.userData.fire !== o.uuid) { o.geometry = o.geometry.clone(); o.geometry.userData = { fire: o.uuid }; } // a cloned model gets vertices of its own
  pose(o.geometry, f, t, across, up);
}
export const flickerRow = flicker;

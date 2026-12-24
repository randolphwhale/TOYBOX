// Fire, the baseline for the whole game: a cone like the legacy one, in three solid colours that get brighter towards the middle.
//   addFire(m, { name, p, r, h, colours, cones, drops, seed, parent }) -> the named node (r, h = widest radius and height in metres, foot at p)
//   burn(node, t, { h, r })   pose it at time t; h and r scale its height and width, so a sputter or a flame that shoots up is the same flame
// It loops in LOOP seconds and depends only on t: no clock, no random. Another seed burns out of step with the first.
//
// How the colours nest from every side: the two outer cones show only their inside, the far half, and the pale one in the middle shows its outside.
// The material draws back faces, so the heart and the drops are wound the other way round.
// So yellow always stands inside orange and pale inside yellow, seen level, from high up or from below, with no trick towards the camera.
import { THREE, TAU, mix, sstep } from '../worldkit.js';

export const FIRE = ['#ff6a12', '#ffc21f', '#fff3b0']; // outside, inside, heart
export const LOOP = 2.4;
const SEG = 24, ROWS = 22, FOOT_ROWS = 8, NEST = [[1, 1, 0], [0.66, 0.7, 0.035], [0.35, 0.4, 0.07]]; // each colour: height, radius and how far its foot is lifted, of the whole
// the side of the cone: a round foot, a soft shoulder, then straight up to a point
// foot = how much of the height the round foot takes, flat = how wide its flat bottom is: 0 is a ball, for a fireball
const SOFT = 0.12, side = (s, { foot, flat }) => (s < foot ? flat + (1 - flat) * Math.sqrt(1 - (1 - s / foot) ** 2) : 1 - (Math.hypot((s - foot) / (1 - foot), SOFT) - SOFT) / (Math.hypot(1, SOFT) - SOFT));
const rowAt = (j, { foot }) => (j < FOOT_ROWS ? (1 - Math.cos(j / FOOT_ROWS * TAU / 4)) * foot : mix(foot, 1, (j - FOOT_ROWS) / (ROWS - 1 - FOOT_ROWS)));
const DROP = Array.from({ length: 15 }, (_, j) => { const a = j / 8 * TAU / 4, u = (j - 8) / 6; return j < 8 ? [0.86 * Math.sin(a), -0.86 * Math.cos(a)] : [0.86 * (1 - (Math.hypot(u, 0.3) - 0.3) / (Math.hypot(1, 0.3) - 0.3)), 1.7 * u]; }), DROP_SEG = 16;

const mats = new Map(), solid = () => { if (!mats.has('fire')) { const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.BackSide }); m.userData.rim = 0; m.userData.noBatch = true; mats.set('fire', m); } return mats.get('fire'); };

function shell(f) {
  const idx = [], col = [], c = new THREE.Color(); let v = 0;
  const lathe = (rows, seg, flip, colour) => { c.set(colour); for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { col.push(c.r, c.g, c.b); if (j < rows - 1) { const a = v + j * seg + i, b = v + j * seg + (i + 1) % seg; idx.push(...(!flip ? [a, b + seg, b, a, a + seg, b + seg] : [a, b, b + seg, a, b + seg, a + seg])); } } v += rows * seg; };
  const close = (seg, flip) => { const s = v; for (let i = 1; i < seg - 1; i++) idx.push(...(!flip ? [s, s + i, s + i + 1] : [s, s + i + 1, s + i])); };
  for (const cone of f.cones) NEST.forEach((_, k) => { close(SEG, k < 2); lathe(ROWS, SEG, k < 2, f.colours[k]); });
  for (let q = 0; q < f.drops; q++) lathe(DROP.length, DROP_SEG, false, f.colours[0]);
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const n = new Float32Array(v * 3); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
function pose(g, f, t, kh, kr) {
  const P = g.attributes.position.array, w = t / LOOP * TAU, box = (g.boundingBox ||= new THREE.Box3()).makeEmpty(), q3 = new THREE.Vector3(); let v = 0;
  const put = (x, y, z) => { P[v++] = x; P[v++] = y; P[v++] = z; box.expandByPoint(q3.set(x, y, z)); };
  // the tip stretches, lets go of a drop and springs back
  // two drops go at uneven times, and every second stretch is weaker, so it never ticks like a clock
  const age = Array.from({ length: f.drops }, (_, q) => (((t / LOOP * 2 + f.seed * 0.13 + (f.drops === 2 ? q * 0.42 : q / f.drops)) % 1) + 1) % 1), force = (q) => (q % 2 ? 0.65 : 1);
  const last = age.indexOf(Math.min(...age)), next = age.indexOf(Math.max(...age)), c = f.drops ? age[last] / (age[last] + 1 - age[next]) : 0;
  const pull = c < 0.16 ? force(last) * (1 - sstep(0, 0.16, c)) : force(next) * sstep(0.16, 1, c);
  f.cones.forEach(([cx, cz, sc, lean], n) => {
    const H = f.h * kh * sc, R = f.r * kr * sc, ph = f.seed * 1.7 + n * 2.1;
    NEST.forEach(([a, b, lift], k) => {
      const beat = 1 + f.beat * (k ? 0.6 * Math.sin(w * 7 + ph - k * 0.9) + 0.4 * Math.sin(w * 11 + ph * 2 - k) : f.drops ? 1.9 * pull - 0.9 : Math.sin(w * 7 + ph)), tall = H * a * (k ? mix(1, beat, 1.3) : beat), wide = R * b * (1 - 0.4 * (beat - 1)), y0 = H * lift;
      for (let j = 0; j < ROWS; j++) { const s = rowAt(j, f), y = y0 + (tall - y0) * s, up = y / H, sway = R * f.sway * up * up, ox = cx + lean * cx * up + Math.sin(w * 3 - up * 2 + ph) * sway, oz = cz + lean * cz * up + Math.cos(w * 2 - up * 2 + ph) * sway;
        const r = wide * side(s, f) * (1 + f.swell * sstep(0.02, 0.25, up) * Math.sin(up * f.waves * TAU - w * f.rise + ph)); for (let i = 0; i < SEG; i++) { const u = i / SEG * TAU; put(ox + Math.sin(u) * r, y, oz + Math.cos(u) * r); } }
    });
  });
  for (let q = 0; q < f.drops; q++) { const k = age[q], turn = q * 2.4 + f.seed, size = f.r * kr * 0.26 * sstep(0, 0.07, k) * (1 - k) ** 0.6, y = f.h * kh * (1 + f.beat * (1.9 * force(q) - 0.9)) + f.r * kr * 1.8 * (1 - (1 - k) ** 2) - size * 1.2, out = f.r * kr * 0.18 * k;
    for (const [r, y1] of DROP) for (let i = 0; i < DROP_SEG; i++) { const u = i / DROP_SEG * TAU; put(Math.sin(turn) * out + Math.sin(u) * r * size, y + y1 * size, Math.cos(turn) * out + Math.cos(u) * r * size); } }
  g.attributes.position.needsUpdate = true; box.getBoundingSphere(g.boundingSphere ||= new THREE.Sphere());
}
export function addFire(m, { name = 'fire', p = [0, 0, 0], r = 0.36, h = 1.5, colours = FIRE, cones = [[0, 0, 1, 0]], drops = 2, seed = 0, foot = 0.2, flat = 0.5, beat = 0.07, sway = 0.16, swell = 0.09, waves = 1.5, rise = 5, parent } = {}) {
  const n = m.node(name, p, parent || m.root), f = { r, h, colours, cones, drops, seed, foot, flat, beat, sway, swell, waves, rise }, o = new THREE.Mesh(shell(f), solid());
  o.name = 'blaze'; o.castShadow = o.receiveShadow = false; o.userData.noBatch = true; o.geometry.userData = { own: o.uuid }; n.userData.fire = f; n.add(o); pose(o.geometry, f, 0.6, 1, 1); return n;
}
export function burn(n, t, { h = 1, r = 1 } = {}) {
  const o = n?.getObjectByName('blaze'), f = n?.userData.fire; if (!o || !f) return;
  if (o.geometry.userData.own !== o.uuid) { o.geometry = o.geometry.clone(); o.geometry.userData = { own: o.uuid }; } // a cloned model gets vertices of its own
  pose(o.geometry, f, t, h, r);
}

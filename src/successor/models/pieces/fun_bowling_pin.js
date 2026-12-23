// Bowling pin: the classic one. Plump cream belly, slim neck with two red bands, round head. One turned skin and one small picture: a single draw call.
import * as K from '../kit.js';
const { V3, TAU, clamp, mix, sstep } = K;
export const PIN_H = 0.75, MID = 0.37; // MID: the height of the game's `spin` node
const SEG = 14, RED = '#e23a34';
// the turned outline [radius, height], foot to crown
export const PROF = [[0.09, 0], [0.1344, 0.07], [0.16, 0.142], [0.1684, 0.213], [0.153, 0.3], [0.0746, 0.47], [0.0682, 0.526], [0.0992, 0.655], [0.0884, 0.707], [0.058, 0.7386], [0, PIN_H]];
const NRM = [[0.82, -0.57], [0.9, -0.44], [0.973, -0.231], [1, 0.045], [0.953, 0.302], [0.961, 0.278], [1, -0.064], [1, -0.024], [0.888, 0.459], [0.441, 0.898], [0, 1]]; // which way the surface faces at each ring

// ---------- the picture: a soft cream blend and the two bands. The neck gets most of the rows, so the bands have crisp edges
const ROW = [[0, 0], [0.3, 0.12], [0.47, 0.5], [0.526, 0.66], [0.655, 0.9], [PIN_H, 1]]; // knots sit on rings of the outline
const rowOf = (y) => { let i = 1; while (i < ROW.length - 1 && ROW[i][0] < y) i++; const [a, b] = [ROW[i - 1], ROW[i]]; return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0])); };
let TEX = null, GEO = null, MAT = null;
const picture = () => { if (TEX) return TEX; TEX = K.paint(8, 128, (g, w, h) => {
  const q = g.createLinearGradient(0, h, 0, 0); for (const [y, c] of [[0, '#efd6b2'], [0.12, '#f8e8d0'], [0.24, '#fff4e4'], [0.4, '#fff1de'], [0.55, '#faead2'], [0.64, '#fff5e6'], [PIN_H, '#fffaf0']]) q.addColorStop(rowOf(y), c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = RED; for (const [a, b] of [[0.424, 0.461], [0.493, 0.53]]) g.fillRect(0, h - rowOf(b) * h, w, (rowOf(b) - rowOf(a)) * h);
}); TEX.wrapT = K.THREE.ClampToEdgeWrapping; return TEX; };
function geometry() {
  if (GEO) return GEO; const P = [], N = [], T = [], I = [], n = PROF.length - 1;
  const v = (r, y, a, nr, ny) => { const l = Math.hypot(nr, ny); P.push(Math.sin(a) * r, y, Math.cos(a) * r); N.push(Math.sin(a) * nr / l, ny / l, Math.cos(a) * nr / l); T.push(0.5, rowOf(y)); return P.length / 3 - 1; };
  const rows = PROF.map(([r, y], j) => Array.from({ length: j < n ? SEG : 1 }, (_, i) => v(r, y, i / SEG * TAU, ...NRM[j])));
  for (let j = 0; j < n; j++) for (let i = 0; i < SEG; i++) { const k = (i + 1) % SEG, [a, b] = [rows[j], rows[j + 1]]; if (j < n - 1) I.push(a[i], a[k], b[k], a[i], b[k], b[i]); else I.push(a[i], a[k], b[0]); }
  const foot = Array.from({ length: SEG }, (_, i) => v(PROF[0][0], 0, i / SEG * TAU, 0, -1)); for (let i = 1; i < SEG - 1; i++) I.push(foot[0], foot[i + 1], foot[i]);
  const g = new K.THREE.BufferGeometry(), F = (a, s) => new K.THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2)); g.setIndex(I); return GEO = g;
}
const material = () => { if (!MAT) { MAT = K.mat('#ffffff', { finish: 'rubber', map: picture(), spec: 0.34, sharp: 34, env: 0.04, rim: 0.05, emissive: '#ffffff', glow: 0.12 }); MAT.shadowSide = K.THREE.FrontSide; } return MAT; }; // shadowSide: no lit gap under the foot
// put a pin on a joint that stands MID above the floor
export const addBowlingPin = (M, at, turn = 0) => M.add(geometry(), material(), at, { p: [0, -MID, 0], r: [0, turn, 0], name: 'pinBody', receive: false });

// ---------- laying a pin down without putting it through the floor
// tilt: 0 upright, LIE = resting on its belly and head. How far the foot's centre must be lifted so the lowest point touches the floor
const BELLY = PROF[3], HEAD = PROF[7], SLOPE = (BELLY[0] - HEAD[0]) / (HEAD[1] - BELLY[1]);
const LIE = Math.PI / 2 + Math.atan(SLOPE), APEX = BELLY[1] + BELLY[0] / SLOPE; // APEX: a lying pin rolls round this point on its axis
const liftOf = (tilt) => { const c = Math.cos(tilt), s = Math.abs(Math.sin(tilt)); let m = 1e9; for (const [r, y] of PROF) m = Math.min(m, y * c - r * s); return -m; };
const q1 = new K.THREE.Quaternion(), q2 = new K.THREE.Quaternion(), X = V3(1, 0, 0), UP = V3(0, 1, 0);
// foot at (x, z), leaning `tilt` toward heading `dir` (0 = +Z), turned `turn` about its own axis, `up` metres clear of the floor
const pose = (j, x, z, dir, tilt, turn = 0, up = 0) => { j.position.set(x, liftOf(tilt) + up, z); j.quaternion.setFromAxisAngle(UP, dir).multiply(q1.setFromAxisAngle(X, tilt)).multiply(q2.setFromAxisAngle(UP, turn - dir)); };

// ---------- 0: one pin. joints: move (gallery) > spin (the game turns this)
function build() { const M = new K.Model('bowling_pin'); M.joint('move'); M.joint('spin', 'move', [0, MID, 0]); addBowlingPin(M, 'spin'); return M.bake(); }
const FOOT = PROF[0][0], FALL = 1.75, SLIP = 0.3; // heading it falls toward, and how far its foot skids the other way
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest(), j = J.move, lean = (dir, tilt, turn = 0) => { const s = FOOT * (1 - Math.cos(tilt)); pose(j, Math.sin(dir) * s, Math.cos(dir) * s, dir, tilt, turn); };
  if (anim !== 'fall') { // stands level, then now and then rocks on the edge of its foot and settles
    const u = t % 3.2 - 1.2; if (u > 0) { const k = Math.exp(-u * 2.6) * Math.sin(u * 11) * 0.15; lean(k > 0 ? 1.2 : 1.2 + Math.PI, Math.abs(k)); } return;
  }
  const u = t % 5.2; if (u < 0.35) return;
  if (u < 1.55) { const k = (u - 0.35) / 1.2, dir = FALL - TAU * 2 * (1 - Math.pow(k, 0.8)); lean(dir, mix(0.05, 0.33, k * k) * sstep(0, 0.12, k)); return; } // the foot rattles round, wider each time
  const drop = 0.46, sx = -Math.sin(FALL) * SLIP, sz = -Math.cos(FALL) * SLIP;
  if (u < 1.55 + drop) { const k = (u - 1.55) / drop; lean(FALL, mix(0.33, LIE, Math.pow(k, 1.9) * 0.8 + k * 0.2)); j.position.x += sx * k * k; j.position.z += sz * k * k; return; }
  // lying: it rolls in an arc round the point its cone comes to, rocks back and settles
  const lie = (v) => { const e = Math.exp(-v * 1.5), arc = -0.26 * (1 - e * Math.cos(v * 4.2)), s = FOOT * (1 - Math.cos(LIE)), ax = Math.sin(FALL) * (s + APEX) + sx, az = Math.cos(FALL) * (s + APEX) + sz, dir = FALL + arc; return [ax - Math.sin(dir) * APEX, az - Math.cos(dir) * APEX, dir, -arc * (APEX - BELLY[1]) / BELLY[0]]; };
  const v = u - 1.55 - drop, up = 4.35;
  if (u < up) { const [x, z, d, turn] = lie(v); pose(j, x, z, d, LIE, turn, v < 0.16 ? Math.sin(v / 0.16 * Math.PI) * 0.035 : 0); return; }
  // up again: one hop and a small squash
  const [x, z, d, turn] = lie(up - 1.55 - drop), k = clamp((u - up) / 0.5, 0, 1), e = K.ease(k); if (k < 1) pose(j, x * (1 - e), z * (1 - e), d, LIE * (1 - e), turn * (1 - e), 4 * k * (1 - k) * 0.42);
  const s = u - up - 0.5; if (s > 0 && s < 0.35) K.squash(j, 0.14 * Math.exp(-s * 9) * Math.sin(s / 0.35 * TAU));
}

// ---------- 1: the full set, on the lane's own spots (fun.js PIN_SPOTS). The front pin faces you
export const SPOTS = [[0, 0], [-0.3, 0.5], [0.3, 0.5], [-0.6, 1], [0, 1], [0.6, 1], [-0.9, 1.5], [-0.3, 1.5], [0.3, 1.5], [0.9, 1.5]].map(([x, z]) => [x, 0.75 - z]);
function buildSet() { const M = new K.Model('bowling_set'); SPOTS.forEach(([x, z], i) => { M.joint('pin' + i, null, [x, MID, z]); addBowlingPin(M, 'pin' + i); }); return M.bake(); }

const hitbox = [
  { type: 'cylinder', size: [0.13, 0.08], note: 'foot' }, { type: 'cylinder', size: [0.165, 0.24], pos: [0, 0.08, 0], note: 'belly' }, { type: 'cylinder', size: [0.11, 0.1], pos: [0, 0.32, 0], note: 'shoulder' },
  { type: 'cylinder', size: [0.075, 0.16], pos: [0, 0.42, 0], note: 'neck' }, { type: 'cylinder', size: [0.095, 0.17], pos: [0, 0.58, 0], note: 'head' }];
export default {
  id: 'fun_bowling_pin', label: 'Bowling pin', family: 'Fun',
  blurb: 'A classic bowling pin: plump and cream, with two red bands round its neck.',
  build, animate, anims: ['idle', 'fall'], hitbox,
  views: [
    { label: 'Standing', build, animate, anims: ['idle', 'fall'] },
    { label: 'Set of ten', build: buildSet, animate: (g) => { g.userData.model.rest(); }, anims: ['idle'], hitbox: SPOTS.flatMap(([x, z]) => hitbox.map((h) => ({ ...h, pos: [x, h.pos?.[1] || 0, z] }))) },
  ],
  notes: 'Node `spin` (y 0.37) is the one props.js turns (getObjectByName("spin")) and resetPins() sets back to zero. `move` is only for the gallery. All pins share one geometry and one material, so ten can be instanced. The set uses the lane\'s own spots.',
};

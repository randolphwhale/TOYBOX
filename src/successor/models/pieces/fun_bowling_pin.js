// Bowling pin: a turned wooden toy skittle. One skin and one painted picture, so each pin is a single draw call.
import * as K from '../kit.js';
import { addBowlingBall, R as BALL } from './fun_bowling_ball.js';
const { V3, TAU, clamp, mix, sstep } = K;
const H = 0.75, MID = 0.37; // MID: the height of the game's `spin` node
const C = { red: '#e5322f', teal: '#12a596', yellow: '#ffc72e', wood: '#d79a58', woodD: '#a9682f', navy: '#33449f', skin: '#ffcf9e' };
// the turned profile, [radius, height]: bevelled foot, a groove, full low belly, long swept neck, a fat round bead, round head
const PROF = [[0.082, 0], [0.093, 0.01], [0.092, 0.045], [0.084, 0.064], [0.109, 0.09], [0.137, 0.128], [0.158, 0.174], [0.1675, 0.224], [0.1635, 0.276], [0.148, 0.326], [0.125, 0.374], [0.101, 0.416], [0.083, 0.452], [0.077, 0.474], [0.097, 0.479], [0.107, 0.491], [0.107, 0.506], [0.097, 0.518], [0.077, 0.524], [0.083, 0.549], [0.0985, 0.58], [0.111, 0.613], [0.113, 0.647], [0.1035, 0.683], [0.084, 0.713], [0.056, 0.7355], [0.028, 0.747], [0, 0.75]];
const SEG = 20;
// the picture's rows are shared out by need: many for the emblem and collar, few for the plain foot and head
const ROWS = PROF.reduce((o, [, y], i) => { if (i) { const m = (y + PROF[i - 1][1]) / 2; o.push(o[i - 1] + (y - PROF[i - 1][1]) * (m < 0.08 ? 0.7 : m > 0.53 ? 0.95 : 1.4)); } else o.push(0); return o; }, []).map((v, i, a) => v / a[a.length - 1]);
const rowOf = (y) => { let i = 1; while (i < PROF.length - 1 && PROF[i][1] < y) i++; return mix(ROWS[i - 1], ROWS[i], (y - PROF[i - 1][1]) / (PROF[i][1] - PROF[i - 1][1])); };

// the cream pin's picture goes round three times (so the emblem shows from every side and stays sharp); the guard's goes round once
function picture(guard) {
  const T = K.paint(128, 128, (g, w, h) => {
    const Y = (y) => h - rowOf(y) * h, band = (y0, y1, c) => { g.fillStyle = c; g.fillRect(0, Y(y1), w, Y(y0) - Y(y1)); }, r = K.rng(5);
    // soft painted shade: light on top of the head and belly, warm honey where each form turns under
    const q = g.createLinearGradient(0, h, 0, 0); for (const [y, c] of [[0.06, '#e2a565'], [0.1, '#efbf83'], [0.17, '#fadcab'], [0.27, '#fff1d3'], [0.42, '#fffaea'], [0.52, '#e9b57c'], [0.55, '#f3cb95'], [0.6, '#fdeac6'], [0.68, '#fffaea'], [0.75, '#fffdf4']]) q.addColorStop(rowOf(y), c); g.fillStyle = q; g.fillRect(0, 0, w, h);
    if (guard) {
      band(0.2, 0.475, C.red); band(0.066, 0.2, C.navy); band(0.195, 0.228, C.yellow); band(0.655, H, C.navy); band(0.63, 0.66, C.yellow); band(0.524, 0.632, C.skin);
      for (const y of [0.275, 0.335, 0.392]) K.oval(g, w / 2, Y(y), 4.4, 5.6, C.yellow);
    } else {
      // shapes in metres on the surface: x round the belly from the middle of the picture, y up
      let big = 1; const at = (x, y) => [w / 2 + x * big / (TAU * 0.165 / 3) * w, Y(0.238 + (y - 0.238) * big)], shape = (pts, c) => K.poly(g, pts.map(([x, y]) => at(x, y)), c);
      const curve = (f, c, n = 40) => { const o = []; for (let i = 0; i <= n; i++) o.push(f(i / n)); shape(o, c); };
      const L = TAU * 0.165 / 3, scallop = (drop, c) => { const o = [[-L, 0.474]]; for (let i = 0; i <= 160; i++) { const u = i / 160 * 8 % 1; o.push([mix(-L, L, i / 160), 0.4 - drop - 0.036 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2))]); } o.push([L, 0.474]); shape(o, c); };
      scallop(0.013, C.yellow); scallop(0, C.teal);
      // the emblem: a folk-art tulip, two leaves and a stem
      big = 1.28; const cy = 0.238, leaf = (s) => curve((t) => { const k = t * 2, up = k < 1 ? k : 2 - k, bow = k < 1 ? 0.034 : 0.008; return [s * (0.002 + up * 0.05 + bow * Math.sin(up * Math.PI) * 0.6), cy - 0.062 + up * 0.06 - (k < 1 ? 0.012 : -0.008) * Math.sin(up * Math.PI)]; }, C.teal);
      leaf(1); leaf(-1); shape([[-0.0045, cy - 0.06], [0.0045, cy - 0.06], [0.0045, cy], [-0.0045, cy]], C.teal);
      const cup = (k, c, top) => curve((t) => { const a = t * TAU, x = Math.sin(a), y = -Math.cos(a); return [x * 0.036 * k * (y > 0 ? 1 - 0.1 * y : 1), cy + 0.022 + (y > 0 ? 0 : y * 0.034 * k)]; }, c);
      cup(1, C.red); shape([[-0.036, cy + 0.02], [-0.037, cy + 0.062], [-0.017, cy + 0.038], [0, cy + 0.068], [0.017, cy + 0.038], [0.037, cy + 0.062], [0.036, cy + 0.02]], C.red);
      curve((t) => { const a = t * TAU; return [Math.sin(a) * 0.0135 * (1 - 0.35 * Math.cos(a)), cy + 0.018 + Math.cos(a) * 0.02]; }, C.yellow);
      // a red crown on the head and a yellow line round the bottom of the belly
      band(0.7135, H, C.red); band(0.116, 0.133, C.yellow);
    }
    band(0.474, 0.524, guard ? C.yellow : C.red); if (!guard) band(0.459, 0.4745, C.yellow);
    // bare wood: the foot
    band(0, 0.066, C.wood); g.save(); g.beginPath(); g.rect(0, Y(0.064), w, h); g.clip(); const n = guard ? 9 : 4; for (let i = 0; i < n; i++) { g.strokeStyle = i % 2 ? '#e9b673' : '#c5854a'; g.lineWidth = (3 + r() * 3) * (guard ? 0.7 : 1.6); const x = (i + 0.3 + r() * 0.3) / n * w; g.beginPath(); g.moveTo(x, Y(0.07)); g.quadraticCurveTo(x + 4, Y(0.04), x - 1, h); g.stroke(); } g.restore();
    band(0.0615, 0.067, C.woodD);
  });
  T.repeat.x = guard ? 1 : 3; return T;
}
// the top ring is a single point: keep only the triangles that have an area, and the cap under the foot
const tip = (g, n) => { const a = g.index.array, p = g.attributes.position, o = [], A = V3(), B = V3(), D = V3(); for (let i = (n - 1) * SEG * 6; i < a.length; i += 3) { A.fromBufferAttribute(p, a[i]); B.fromBufferAttribute(p, a[i + 1]).sub(A); D.fromBufferAttribute(p, a[i + 2]).sub(A); if (B.cross(D).length() > 1e-7) o.push(a[i], a[i + 1], a[i + 2]); } return o; };
let GEO = null; const MATS = {};
function geometry() {
  if (GEO) return GEO; const n = PROF.length - 1;
  const g = K.skinGrid(SEG, n, (u, v) => { const [r, y] = PROF[Math.round(v * n)], a = u * TAU; return V3(-Math.sin(a) * r, y, -Math.cos(a) * r); }, { capA: true, vOf: (v) => ROWS[Math.round(v * n)] });
  g.setIndex([...g.index.array].slice(0, (n - 1) * SEG * 6).concat(tip(g, n))); return GEO = g;
}
const material = (guard) => MATS[+!!guard] ??= K.mat('#ffffff', { finish: 'gloss', map: picture(guard), spec: 2.2, sharp: 75, env: 0.08, rim: 0.05 });
const addPin = (M, at, guard, turn = 0) => M.add(geometry(), material(guard), at, { p: [0, -MID, 0], r: [0, turn, 0], name: 'pinBody' });

// ---------- laying a pin down without putting it through the floor
// tilt: 0 upright, LIE = resting on its belly and head. How far the foot's centre must be lifted so the lowest point touches the floor
const BELLY = [0.1675, 0.224], HEAD = [0.113, 0.647], SLOPE = (BELLY[0] - HEAD[0]) / (HEAD[1] - BELLY[1]);
const LIE = Math.PI / 2 + Math.asin(SLOPE), APEX = BELLY[1] + BELLY[0] / SLOPE; // APEX: a lying pin rolls round this point on its axis
const liftOf = (tilt) => { const c = Math.cos(tilt), s = Math.abs(Math.sin(tilt)); let m = 1e9; for (const [r, y] of PROF) m = Math.min(m, y * c - r * s); return -m; };
const q1 = new K.THREE.Quaternion(), q2 = new K.THREE.Quaternion(), X = V3(1, 0, 0), UP = V3(0, 1, 0);
// foot at (x, z), leaning `tilt` toward heading `dir` (0 = +Z), turned `turn` about its own axis, `up` metres clear of the floor
const pose = (j, x, z, dir, tilt, turn = 0, up = 0) => { j.position.set(x, liftOf(tilt) + up, z); j.quaternion.setFromAxisAngle(UP, dir).multiply(q1.setFromAxisAngle(X, tilt)).multiply(q2.setFromAxisAngle(UP, turn - dir)); };

// ---------- 0: one pin
function build({ guard } = {}) { const M = new K.Model('bowling_pin'); M.joint('move'); M.joint('spin', 'move', [0, MID, 0]); addPin(M, 'spin', guard); return M.bake(); }
const FALL = 1.75, SLIP = 0.46; // heading it finally falls toward, and how far its foot skids the other way
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest(), j = J.move, foot = 0.09;
  if (anim !== 'knocked') { const k = K.wave(t, 0.4) * 0.022; pose(j, 0, 0, k > 0 ? 1.2 : 1.2 + Math.PI, Math.abs(k)); return; }
  const u = t % 5.2, lean = (dir, tilt, turn = 0) => { const s = foot * (1 - Math.cos(tilt)); pose(j, Math.sin(dir) * s, Math.cos(dir) * s, dir, tilt, turn); };
  if (u < 0.35) return;
  if (u < 1.55) { // the rim of the foot rattles round, wider each time
    const k = (u - 0.35) / 1.2, dir = FALL - TAU * 2 * (1 - Math.pow(k, 0.8)); lean(dir, mix(0.05, 0.33, k * k) * sstep(0, 0.12, k)); return;
  }
  const drop = 0.46, sx = -Math.sin(FALL) * SLIP, sz = -Math.cos(FALL) * SLIP;
  if (u < 1.55 + drop) { const k = (u - 1.55) / drop; lean(FALL, mix(0.33, LIE, Math.pow(k, 1.9) * 0.8 + k * 0.2)); j.position.x += sx * k * k; j.position.z += sz * k * k; return; }
  // lying: it rolls in an arc round the point its cone comes to, rocks back and settles
  const lie = (v) => { const e = Math.exp(-v * 1.5), arc = -0.26 * (1 - e * Math.cos(v * 4.2)), s = foot * (1 - Math.cos(LIE)); const ax = Math.sin(FALL) * (s + APEX) + sx, az = Math.cos(FALL) * (s + APEX) + sz, dir = FALL + arc; return [ax - Math.sin(dir) * APEX, az - Math.cos(dir) * APEX, dir, -arc * (APEX - BELLY[1]) / 0.17]; };
  const v = u - 1.55 - drop, up = 4.35;
  if (u < up) { const [x, z, d, turn] = lie(v), b = v < 0.16 ? Math.sin(v / 0.16 * Math.PI) * 0.035 : 0; pose(j, x, z, d, LIE, turn, b); return; }
  // up again: a hop, a half turn, a squash on landing
  const [x, z, d, turn] = lie(up - 1.55 - drop), k = clamp((u - up) / 0.5, 0, 1), e = K.ease(k); if (k < 1) pose(j, x * (1 - e), z * (1 - e), d, LIE * (1 - e), turn * (1 - e), 4 * k * (1 - k) * 0.42);
  const s = u - up - 0.5; if (s > 0) K.squash(j, 0.16 * Math.exp(-s * 9) * Math.sin(Math.min(1, s / 0.35) * TAU) * (s < 0.35 ? 1 : 0));
}

// ---------- 1: the rack, set out as on the game's lane. The front pin faces you and the ball comes from your side
const SPOTS = [[0, 0], [-0.3, 0.5], [0.3, 0.5], [-0.6, 1], [0, 1], [0.6, 1], [-0.9, 1.5], [-0.3, 1.5], [0.3, 1.5], [0.9, 1.5]].map(([x, z]) => [x, 0.75 - z]);
// each one's throw: [end x, end z, heading, somersaults, hop height, time it is hit, time it hops home, height of that hop].
// These numbers were searched for together: no pin touches another or the ball at any moment, and each one goes just as the ball or a
// flying pin reaches it. Changing one means checking them all again.
const ENDS = [
  [-2.462, -0.769, -0.804, 0, 0.16, 0.482, 4.683, 0.259],
  [-0.678, -1.177, -2.003, 1, 0.837, 0.505, 4.936, 0.713],
  [2.186, 0.376, 1.061, 1, 0.16, 0.583, 5.077, 0.481],
  [-2.278, -0.141, -1.691, 0, 0.188, 1.073, 4.465, 1.228],
  [-0.518, -1.733, -2.955, 1, 0.501, 0.554, 5.137, 0.415],
  [1.739, -0.347, 1.169, 1, 0.283, 0.656, 4.325, 0.324],
  [-1.903, -1.336, -2.549, 0, 0.369, 0.776, 4.966, 0.257],
  [-1.768, -1.958, -2.509, 1, 0.192, 0.743, 5.15, 0.615],
  [0.929, -1.308, 1.878, 0, 0.684, 0.645, 4.635, 0.508],
  [1.493, -2.129, -3.109, 1, 0.721, 1.3, 4.039, 0.277]];
const LOOP = 6, START = 2.05, STOP = -2.35, GO = 0.3, BACK = 3.7, LINE = 0.1; // LINE: the ball comes in a little to one side, into the pocket
// ball: rolls in, is slowed by the pins, stops behind them; later rolls back and the pins hop up behind it
const ballZ = (u) => { if (u < GO) return START; if (u < BACK) { const k = clamp((u - GO) / 1.9, 0, 1); return mix(START, STOP, 1 - Math.pow(1 - k, 2.1)); } const k = clamp((u - BACK) / 1.6, 0, 1); return mix(STOP, START, K.ease(k)); };
// like pose(), but (x, z) is where the pin's middle is, so it tumbles about its middle
const poseMid = (j, x, z, dir, tilt, turn, up) => { const s = Math.sin(tilt) * MID; pose(j, x - Math.sin(dir) * s, z - Math.cos(dir) * s, dir, tilt, turn, up); };
function buildRack({ guard } = {}) {
  const M = new K.Model('bowling_rack'); SPOTS.forEach(([x, z], i) => { M.joint('pin' + i, null, [x, 0, z]); M.joint('spin' + i, 'pin' + i, [0, MID, 0]); addPin(M, 'spin' + i, guard, i * 2.4); });
  M.joint('ball', null, [LINE, BALL, START]); M.joint('ballSpin', 'ball'); addBowlingBall(M, 'ballSpin'); return M.bake();
}
function animateRack(g, t) {
  const J = g.userData.model.rest(), u = t % LOOP, bz = ballZ(u); J.ball.position.z = bz; J.ballSpin.rotation.x = (bz - START) / BALL;
  SPOTS.forEach(([x, z], i) => {
    const j = J['pin' + i], [ex, ez, dir, flips, hop, hit, rise, home] = ENDS[i], v = u - hit, r = u - rise; if (v <= 0) return;
    const full = LIE + flips * TAU, fly = 2 * Math.sqrt(2 * hop / 9.8), slide = 0.55;
    if (r <= 0) { // flight, then a skid that rolls it to a stop
      const k = clamp(v / fly, 0, 1), m = clamp((v - fly) / slide, 0, 1), go = 0.72 * k + 0.28 * (1 - (1 - m) * (1 - m)), b = v - fly, bounce = b > 0 && b < 0.2 ? Math.sin(b / 0.2 * Math.PI) * 0.06 : 0, swing = (1 - m) * (1 - m) * 0.5 * (i % 2 ? 1 : -1);
      poseMid(j, mix(x, ex, go), mix(z, ez, go), dir + swing, full * (1 - Math.pow(1 - k, 1.15)), k * 1.5 + m * 1.6, 4 * k * (1 - k) * hop + bounce); return;
    }
    const k = clamp(r / 0.55, 0, 1), e = K.ease(k); if (k < 1) poseMid(j, mix(ex, x, e), mix(ez, z, e), dir, LIE * (1 - e), 3.1 * (1 - e), 4 * k * (1 - k) * home); else { const s = r - 0.55; if (s < 0.3) K.squash(j, 0.16 * Math.sin(s / 0.3 * TAU) * (1 - s / 0.3)); }
  });
}

// two cylinders and a capsule up the profile, all inside the game's radius of 0.17
const hitbox = [{ type: 'cylinder', size: [0.1, 0.1], note: 'foot' }, { type: 'capsule', size: [0.17, 0.4], pos: [0, 0.05, 0], note: 'belly' }, { type: 'capsule', size: [0.125, 0.31], pos: [0, 0.44, 0], note: 'neck and head' }];
export default {
  id: 'fun_bowling_pin', label: 'Bowling pin', family: 'Fun',
  blurb: 'A turned wooden skittle with a round head, a slim neck and a full belly. Glossy cream paint, a red bead and crown, a teal scalloped collar piped in yellow, and a painted tulip that shows from every side.',
  build, animate, anims: ['idle', 'knocked'], hitbox,
  variants: [{ label: 'Painted collar', opts: {} }, { label: 'Toy guard', opts: { guard: true } }],
  views: [
    { label: 'Standing', build, animate, anims: ['idle', 'knocked'] },
    { label: 'Rack of ten', build: buildRack, animate: animateRack, anims: ['strike'], hitbox: SPOTS.flatMap(([x, z]) => hitbox.map((h) => ({ ...h, pos: [x, h.pos?.[1] || 0, z] }))) },
  ],
  notes: 'Node `spin` (y 0.37) is the one props.js turns (getObjectByName("spin")) and resetPins() sets back to zero. `move` is only for the gallery. All pins share one geometry and one material, so ten can be instanced. The picture repeats three times round the pin (texture.repeat). The rack uses the lane\'s own spots.',
};

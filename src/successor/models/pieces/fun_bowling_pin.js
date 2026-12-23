// Bowling pin: a turned wooden toy skittle. One skin and one painted picture, so each pin is a single draw call.
import * as K from '../kit.js';
import { addBowlingBall, R as BALL } from './fun_bowling_ball.js';
const { V3, TAU, clamp, mix, sstep } = K;
const H = 0.75, MID = 0.37; // MID: the height of the game's `spin` node
const C = { cream: '#fff4da', warm: '#f6dcae', red: '#e5322f', teal: '#12a596', yellow: '#ffc72e', wood: '#d79a58', woodD: '#a9682f', navy: '#33449f', skin: '#ffcf9e' };
// the turned profile, [radius, height]: small foot, full low belly, narrow neck with a fat bead, big round head
const PROF = [[0.088, 0], [0.102, 0.03], [0.088, 0.074], [0.132, 0.116], [0.159, 0.165], [0.17, 0.217], [0.168, 0.267], [0.152, 0.322], [0.125, 0.376], [0.094, 0.428], [0.077, 0.464], [0.102, 0.482], [0.102, 0.512], [0.082, 0.537], [0.116, 0.59], [0.126, 0.636], [0.115, 0.681], [0.087, 0.718], [0.047, 0.742], [0, 0.75]];
const SEG = 13;
const NICK = { a: 0.673, y: 0.24 }; // where the paint is chipped: angle from the front, height

function picture(guard) {
  return K.paint(128, 128, (g, w, h) => {
    const Y = (y) => h - y / H * h, band = (y0, y1, c) => { g.fillStyle = c; g.fillRect(0, Y(y1), w, Y(y0) - Y(y1)); }, r = K.rng(5);
    const q = g.createLinearGradient(0, Y(H), 0, Y(0.08)); for (const [t, c] of [[0, C.cream], [0.28, C.cream], [0.3, C.warm], [0.42, C.cream], [0.72, C.cream], [1, C.warm]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const scallops = (y, d, c, n = 8) => { g.fillStyle = c; for (let i = 0; i <= n; i++) { g.beginPath(); g.ellipse(i / n * w, Y(y), w / n * 0.5, d / H * h, 0, 0, TAU); g.fill(); } };
    if (guard) {
      band(0.2, 0.475, C.red); band(0.08, 0.2, C.navy); band(0.195, 0.23, C.yellow); band(0.655, H, C.navy); band(0.63, 0.662, C.yellow); band(0.53, 0.632, C.skin);
      for (const y of [0.275, 0.335, 0.392]) K.oval(g, w / 2, Y(y), 4.6, 3.4, C.yellow);
    } else { band(0.4, 0.475, C.teal); scallops(0.402, 0.036, C.teal); band(0.088, 0.108, C.yellow); }
    band(0.47, 0.527, guard ? C.yellow : C.red);
    // bare wood: the foot and the chip
    band(-0.1, 0.08, C.wood); g.save(); g.beginPath(); g.rect(0, Y(0.08), w, h); g.clip(); for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#e9b673' : '#bd7d3f'; g.lineWidth = 2 + r() * 2.5; const x = (i + r() * 0.5) / 9 * w; g.beginPath(); g.moveTo(x, Y(0.09)); g.quadraticCurveTo(x + 5, Y(0.05), x - 1, h); g.stroke(); } g.restore();
    band(0.074, 0.082, C.woodD);
    // the chip: a bite out of the paint, darker where its top edge throws a shadow, with a pale torn rim below
    g.save(); g.translate(w * (0.5 + NICK.a / TAU), Y(NICK.y));
    const bite = (dy, k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(-6 * k, -1 + dy); g.quadraticCurveTo(-4 * k, -5.5 * k + dy, 0, -4 * k + dy); g.quadraticCurveTo(4 * k, -6.5 * k + dy, 6 * k, -1 + dy); g.quadraticCurveTo(6.5 * k, 3 * k + dy, 2 * k, 4 * k + dy); g.quadraticCurveTo(-4 * k, 6 * k + dy, -6 * k, -1 + dy); g.fill(); };
    bite(1.2, 1.1, '#fffdf2'); bite(0, 1, '#9a5c2b'); g.clip(); bite(2, 1, '#e0a765'); g.restore();
  });
}
// the top ring is a single point: keep only the triangles that have an area, and the cap under the foot
const tip = (g, n) => { const a = g.index.array, p = g.attributes.position, o = [], A = V3(), B = V3(), D = V3(); for (let i = (n - 1) * SEG * 6; i < a.length; i += 3) { A.fromBufferAttribute(p, a[i]); B.fromBufferAttribute(p, a[i + 1]).sub(A); D.fromBufferAttribute(p, a[i + 2]).sub(A); if (B.cross(D).length() > 1e-7) o.push(a[i], a[i + 1], a[i + 2]); } return o; };
let GEO = null; const MATS = {};
function geometry() {
  if (GEO) return GEO; const n = PROF.length - 1, chip = V3(Math.sin(NICK.a), 0, Math.cos(NICK.a));
  const g = K.skinGrid(SEG, n, (u, v) => { const [r, y] = PROF[Math.round(v * n)], a = u * TAU, x = -Math.sin(a), z = -Math.cos(a), near = Math.exp(-(((Math.acos(clamp(x * chip.x + z * chip.z, -1, 1)) * 0.16) / 0.03) ** 2) - (((y - NICK.y) / 0.035) ** 2)), k = r - 0.022 * near; return V3(x * k, y, z * k); }, { capA: true, vOf: (v) => PROF[Math.round(v * n)][1] / H });
  g.setIndex([...g.index.array].slice(0, (n - 1) * SEG * 6).concat(tip(g, n))); return GEO = g;
}
const material = (guard) => MATS[+!!guard] ??= K.mat('#ffffff', { finish: 'gloss', map: picture(guard), spec: 0.55, sharp: 60, env: 0.1, rim: 0.06 });
const addPin = (M, at, guard, turn = 0) => M.add(geometry(), material(guard), at, { p: [0, -MID, 0], r: [0, turn, 0], name: 'pinBody' });

// ---------- laying a pin down without putting it through the floor
// tilt: 0 upright, LIE = resting on its belly and head. How far the foot's centre must be lifted so the lowest point touches the floor
const BELLY = [0.17, 0.225], HEAD = [0.126, 0.636], SLOPE = (BELLY[0] - HEAD[0]) / (HEAD[1] - BELLY[1]);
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
// where each one ends up: [x, z, heading, somersaults, hop height, delay after the ball reaches its row]
const ENDS = [[-1.05, 0.5, -2.2, 1, 1.25, -0.02], [-1.5, -0.2, -1.9, 0, 0.35, 0.02], [1.15, 0.25, 1.9, 1, 0.55, -0.02], [-1.95, -0.95, -1.4, 0, 0.3, 0.06], [0.8, -1.8, 2.7, 1, 1.35, -0.02], [1.75, -0.5, 1.3, 1, 0.4, 0.05], [-1.6, -1.65, -2.5, 0, 0.22, 0.1], [-0.75, -1.9, -2.9, 1, 0.7, 0], [1.3, -1.0, 2.1, 1, 0.9, -0.05], [2.2, -1.55, 1.9, 0, 0.25, -0.12]];
const LOOP = 6, START = 2.05, STOP = -1.95, GO = 0.45, BACK = 3.7;
// ball: rolls in, is slowed by the pins, stops behind them; later rolls back and the pins hop up behind it
const ballZ = (u) => { if (u < GO) return START; if (u < BACK) { const k = clamp((u - GO) / 1.9, 0, 1); return mix(START, STOP, 1 - Math.pow(1 - k, 2.1)); } const k = clamp((u - BACK) / 1.6, 0, 1); return mix(STOP, START, K.ease(k)); };
const when = (z, a, b) => { for (let i = 0; i < 40; i++) { const m = (a + b) / 2; ((ballZ(m) - z) * (a < BACK ? 1 : -1) > 0) ? a = m : b = m; } return a; };
const HIT = SPOTS.map(([, z], i) => when(z + 0.42, GO, BACK - 0.01) + ENDS[i][5]), RISE = SPOTS.map(([, z]) => when(z, BACK, LOOP));
function buildRack({ guard } = {}) {
  const M = new K.Model('bowling_rack'); SPOTS.forEach(([x, z], i) => { M.joint('pin' + i, null, [x, 0, z]); M.joint('spin' + i, 'pin' + i, [0, MID, 0]); addPin(M, 'spin' + i, guard, i * 2.4); });
  M.joint('ball', null, [0, BALL, START]); M.joint('ballSpin', 'ball'); addBowlingBall(M, 'ballSpin'); return M.bake();
}
function animateRack(g, t) {
  const J = g.userData.model.rest(), u = t % LOOP, bz = ballZ(u); J.ball.position.z = bz; J.ballSpin.rotation.x = (bz - START) / BALL;
  SPOTS.forEach(([x, z], i) => {
    const j = J['pin' + i], [ex, ez, dir, flips, hop] = ENDS[i], v = u - HIT[i], r = u - RISE[i]; if (v <= 0) return;
    const full = LIE + flips * TAU, fly = 2 * Math.sqrt(2 * hop / 9.8), slide = 0.55;
    if (r <= 0) { // flight, then a skid that rolls it to a stop
      const k = clamp(v / fly, 0, 1), m = clamp((v - fly) / slide, 0, 1), go = 0.72 * k + 0.28 * (1 - (1 - m) * (1 - m)), b = v - fly, bounce = b > 0 && b < 0.2 ? Math.sin(b / 0.2 * Math.PI) * 0.06 : 0, swing = (1 - m) * (1 - m) * 0.5 * (i % 2 ? 1 : -1);
      pose(j, mix(x, ex, go), mix(z, ez, go), dir + swing, full * (1 - Math.pow(1 - k, 1.15)), k * 1.5 + m * 1.6, 4 * k * (1 - k) * hop + bounce); return;
    }
    const k = clamp(r / 0.5, 0, 1), e = K.ease(k); if (k < 1) pose(j, mix(ex, x, e), mix(ez, z, e), dir, LIE * (1 - e), 3.1 * (1 - e), 4 * k * (1 - k) * (0.6 + hop * 0.5)); else { const s = r - 0.5; if (s < 0.3) K.squash(j, 0.16 * Math.sin(s / 0.3 * TAU) * (1 - s / 0.3)); }
  });
}

// two cylinders and a capsule up the profile, all inside the game's radius of 0.17
const hitbox = [{ type: 'cylinder', size: [0.1, 0.1], note: 'foot' }, { type: 'capsule', size: [0.17, 0.4], pos: [0, 0.05, 0], note: 'belly' }, { type: 'capsule', size: [0.125, 0.31], pos: [0, 0.44, 0], note: 'neck and head' }];
export default {
  id: 'fun_bowling_pin', label: 'Bowling pin', family: 'Fun',
  blurb: 'A chunky turned wooden skittle: big round head, narrow neck, full belly. Glossy cream paint with a fat red bead and a teal scalloped collar, bare wood at the foot, and one well-earned chip.',
  build, animate, anims: ['idle', 'knocked'], hitbox,
  variants: [{ label: 'Painted collar', opts: {} }, { label: 'Toy guard', opts: { guard: true } }],
  views: [
    { label: 'Standing', build, animate, anims: ['idle', 'knocked'] },
    { label: 'Rack of ten', build: buildRack, animate: animateRack, anims: ['strike'], hitbox: SPOTS.flatMap(([x, z]) => hitbox.map((h) => ({ ...h, pos: [x, h.pos?.[1] || 0, z] }))) },
  ],
  notes: 'Node `spin` (y 0.37) is the one props.js turns (getObjectByName("spin")) and resetPins() sets back to zero. `move` is only for the gallery. All pins share one geometry and one material, so ten can be instanced. The rack uses the lane\'s own spots.',
};

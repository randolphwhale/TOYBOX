// Ball form, two separate jobs in one file:
//   view 0, the PICKUP: a glossy toy ball in Pip's colours on a tilted rolling axis (section "0: THE PICKUP").
//   views 1 and 2, Pip himself as a ball and changing into it: his hat, face and shirt painted on one ball (sections 1 and 2).
// Exports for whoever works on views 1 and 2:
//   C        the main colours, Pip's own.  SHADE  their lit and shaded tones (teal goes to blue, orange to red, yellow to orange)
//   turn()   turned solids with crisp edges between runs and a row of a picture for each run;  arc() makes its rounded profiles
//   glossMat() goldMat() woolMat()   the three painted materials; the picture rows of each are listed beside it
//   shiny(m) adds the round highlight and the grass bounce light to a kit material that has a finish other than "crisp"
//   bobbleGeo(radius, up, from)      Pip's yarn bobble, for woolMat()
// The game uses BALL_R (rolling radius) and pressStubs() (the bobble gives where the ball meets the floor).
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep } = K;
export const BALL_R = 0.55; // the radius the game rolls with (systems/shapeshift.js)
const RAD = Math.PI / 180, POM_R = 0.125;
// pip.js COL
export const C = { skin: '#ffcf9e', nose: '#ff9f86', cheek: '#ff9a8a', hat: '#1fc4b2', cuff: '#12978a', white: '#fffaf0', pom: '#ffd23f', shirt: '#ff8a3d', hair: '#8a4820', ink: '#15152a' };

// ---------- the face: pip.js's own numbers, 1 unit = F.s metres, laid flat on the front of the ball
const F = { s: 0.4, y: 0.002, w: 0.72, lo: -0.33, hi: 0.27, top: 18 }; // the top 18 rows of the picture hold the plain band colours
const SWATCH = [C.hat, C.white, C.cuff, C.shirt, C.hair];
let ART = null;
const art = () => ART ??= [0, 1].map((shut) => {
  const t = K.paint(128, 128, (g, n) => {
    SWATCH.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * n / 5, 0, n / 5 + 1, n); }); g.fillStyle = C.skin; g.fillRect(0, F.top, n, n);
    g.setTransform(n / F.w * F.s, 0, 0, -(n - F.top) / (F.hi - F.lo) * F.s, n / 2, n + F.lo * (n - F.top) / (F.hi - F.lo) - F.y * (n - F.top) / (F.hi - F.lo)); g.lineCap = 'round';
    for (const s of [-1, 1]) {
      K.oval(g, s * 0.62, -0.27, 0.165, 0.12, C.cheek); g.save(); g.translate(s * 0.335, 0.08);
      if (shut) K.line(g, [[-0.15, -0.02], [0, -0.14, 0.15, -0.02]], C.ink, 0.055);
      else { K.oval(g, 0, 0, 0.205, 0.295, '#ffffff'); K.oval(g, -s * 0.012, -0.012, 0.13, 0.19, C.ink); K.oval(g, -s * 0.012 + 0.036, 0.065, 0.05, 0.06, '#ffffff'); }
      g.restore();
    }
    K.oval(g, 0, -0.2, 0.105, 0.085, C.nose); K.oval(g, 0, -0.485, 0.155, 0.052, C.ink);
  });
  t.wrapS = K.THREE.ClampToEdgeWrapping; return t;
});

// ---------- the ball: rings at these latitudes, a colour between each pair
const RINGS = [90, 69, 50, 37, 23, 5, -12, -28, -49, -70, -90];
const BANDS = [C.hat, C.hat, C.white, C.cuff, null, null, null, C.shirt, C.shirt, C.shirt]; // null = face in front, hair behind
function ballGeo(seg) {
  const P = [], N = [], T = [], I = [];
  for (let j = 0; j < BANDS.length; j++) for (let i = 0; i < seg; i++) {
    const mid = Math.abs(((i + 0.5) / seg) * 360 - 180), face = !BANDS[j] && mid > 180 - 102, b = P.length / 3;
    for (const [r, k] of [[j, i], [j, i + 1], [j + 1, i], [j + 1, i + 1]]) {
      const la = RINGS[r] * RAD, a = k / seg * TAU, x = Math.cos(la) * Math.sin(a), y = Math.sin(la), z = Math.cos(la) * Math.cos(a);
      P.push(x * BALL_R, y * BALL_R, z * BALL_R); N.push(x, y, z);
      if (face) T.push((z < 0 ? Math.sign(x) * BALL_R : x * BALL_R) / F.w + 0.5, (y * BALL_R - F.lo) / (F.hi - F.lo) * (1 - F.top / 128)); else T.push((SWATCH.indexOf(BANDS[j] || C.hair) + 0.5) / 5, 1 - 5 / 128);
    }
    if (j < BANDS.length - 1) I.push(b, b + 2, b + 3); if (j) I.push(b, b + 3, b + 1);
  }
  const g = new K.THREE.BufferGeometry(), A = (q, s) => new K.THREE.Float32BufferAttribute(q, s);
  g.setAttribute('position', A(P, 3)); g.setAttribute('normal', A(N, 3)); g.setAttribute('uv', A(T, 2)); g.setIndex(I); return K.weld(g);
}
const look = { finish: 'satin', spec: 0.24, sharp: 38, env: 0.02 };
function addBall(M, at, seg) {
  // a little glow in its own colours keeps the shaded side orange instead of brown
  const skin = K.mat('#efefef', { ...look, map: art()[0], emissive: '#ffffff', glow: 0.15 }); skin.shadowSide = K.THREE.FrontSide;
  M.add(ballGeo(seg), skin, at, { name: 'ballBody', receive: false });
  M.joint('bobble', at, [0, BALL_R * 0.945, 0]);
  M.add(K.smooth(new K.THREE.IcosahedronGeometry(POM_R, 1)), K.mat(C.pom, look), 'bobble', { p: [0, POM_C, 0], name: 'bobbleMesh', receive: false });
}
const POM_C = 0.08;
// The bobble is soft: it presses flat where the ball meets the floor. Call after setting roll.rotation.x
export function pressStubs(J, roll, soft = 0) {
  const down = -Math.cos(roll), side = Math.sqrt(Math.max(0, 1 - down * down)); let k = 1;
  if (down > 0) while (k > 0.06 && (BALL_R * 0.945 + POM_C * k) * down + Math.hypot(POM_R * k * down, POM_R * side) > BALL_R + 0.003) k -= 0.02;
  k *= 1 - soft; J.bobble.scale.set(1 + (1 - k) * 0.25, k, 1 + (1 - k) * 0.25);
}
const blinkAt = (t) => (t % 3.7 > 2.9 && t % 3.7 < 3.02 ? 1 : 0);
const eyes = (g, shut) => g.traverse((o) => { if (o.name === 'ballBody') o.material.map = o.material.emissiveMap = art()[shut]; });

// ---------- 1: Pip as a ball. joints: move (path) > squash (at the floor) > roll (centre)
function ballModel() {
  const M = new K.Model('shapeForm'); M.joint('move'); M.joint('squash', 'move'); M.joint('roll', 'squash', [0, BALL_R, 0]); addBall(M, 'roll', 22); return M;
}
const REST = -8 * RAD; // at rest he looks up a little
function animateBall(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest();
  if (anim === 'roll') { // round a circle: the turn of the ball is the distance travelled divided by its radius
    const path = 0.6, d = 2.6 * t, a = d / path; J.move.position.set(-Math.cos(a) * path, 0, Math.sin(a) * path); J.move.rotation.y = a; J.roll.rotation.x = d / BALL_R; pressStubs(J, J.roll.rotation.x); eyes(g, 0); return;
  }
  const b = K.wave(t, 0.36), sway = K.wave(t, 0.18) * 0.07; // breathing, and a slow rock that rolls rather than slides
  K.squash(J.squash, b * 0.014 + 0.01); J.move.position.z = sway * BALL_R; J.roll.rotation.x = REST + sway; pressStubs(J, J.roll.rotation.x, b * 0.03); eyes(g, blinkAt(t));
}

// ===================================================================
// 0: THE PICKUP. A glossy toy ball in Pip's colours on a tilted rolling axis. Hat half: teal with his white stripe and his knitted
// bobble; then a gold belt with arrowheads cut into it, all pointing the way it rolls; then an orange half with a gold cap.
// ===================================================================
// the main colours are C.hat, C.white, C.shirt and C.pom; these are their shades
export const SHADE = {
  hatLit: '#35dcc7', hatLow: '#15a39c', hatDeep: '#07677a',        // teal turns to blue in the dark
  whiteSoft: '#f4e6d2', whiteLow: '#e8b48c', shirtLit: '#ff9f55', shirtLow: '#f0682a', shirtDeep: '#c23a22', // orange turns to red
  pomLit: '#fff0a0', pomLow: '#ffb91f', pomDeep: '#e58714', pomShade: '#b8520f', // yellow turns to orange
};
// Points on a circle of radius r from latitude a0 to a1 (degrees), for turn(). `up` lifts the centre
export const arc = (r, a0, a1, n, up = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n) * RAD; return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r + up]; });
// Turned solid round the Y axis. runs: [{ p: [[radius, y], ...] from the bottom up, rows: [first, last] }]. Smooth inside a run, a crisp
// edge between runs. `rows` are pixel rows of the texture (H high, 0 at the top); it repeats `rep` times round.
export function turn(runs, seg, { H = 128, rep = 1 } = {}) {
  const P = [], N = [], T = [], I = [];
  for (const { p, rows = [0, 0] } of runs) {
    const nrm = p.map((q, i) => { let x = 0, y = 0; for (const [a, b] of [[p[i - 1], q], [q, p[i + 1]]]) if (a && b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; x += (b[1] - a[1]) / l; y -= (b[0] - a[0]) / l; } const l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
    const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const o = P.length / 3, w = seg + 1;
    p.forEach(([r, y], j) => { const v = 1 - (mix(rows[0], rows[1], L[j] / L.at(-1)) + 0.5) / H; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, s = Math.sin(a), c = Math.cos(a); P.push(s * r, y, c * r); N.push(s * nrm[j][0], nrm[j][1], c * nrm[j][0]); T.push((i + (r < 1e-5 ? 0.5 : 0)) / seg * rep, v); } });
    for (let j = 0; j < p.length - 1; j++) for (let i = 0; i < seg; i++) { const a = o + j * w + i, c = a + w; if (p[j][0] > 1e-5) I.push(a, a + 1, c + 1); if (p[j + 1][0] > 1e-5) I.push(a, c + 1, c); }
  }
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setIndex(I); return g;
}
const rowsGrad = (g, y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, y0, g.canvas.width, y1 - y0); };

// ---------- three materials: gloss paint, gold, knitted wool. Rows of each picture are listed so that other geometry can use them
const memo = {}, once = (k, f) => () => memo[k] ??= f();
// Shiny toy plastic: one clean round highlight at the upper left and light thrown back up from the grass along the lower edge, in its own colour
export function shiny(m, light = 0.92, bounce = 0.5) {
  const kit = m.onBeforeCompile; m.onBeforeCompile = (s) => {
    kit(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{
      vec3 sN = normalize(normal); float rim = 1.0 - sN.z;
      outgoingLight = mix(outgoingLight, vec3(1.0, 1.0, 0.98), ${light.toFixed(3)} * (1.0 - smoothstep(0.095, 0.15, length((sN.xy - vec2(-0.33, 0.45)) * vec2(0.9, 1.1)))));
      outgoingLight += diffuseColor.rgb * ${bounce.toFixed(3)} * smoothstep(0.2, 0.95, dot(sN.xy, vec2(0.45, -0.89))) * smoothstep(0.12, 0.6, rim);
    }
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ballShiny' + light + ',' + bounce; return m;
}
// GLOSS rows (128): teal pole 0..46, teal low 47..63, white stripe 65..79, orange 81..127 (low latitudes first)
export const glossMat = once('gloss', () => shiny(K.mat('#ffffff', { finish: 'gloss', env: 0.06, spec: 0.0001, rim: 0.1, emissive: '#ffffff', glow: 0.27, map: K.paint(16, 128, (g) => {
  rowsGrad(g, 0, 64, [[0, SHADE.hatDeep], [0.1, SHADE.hatLow], [0.24, C.hat], [0.45, SHADE.hatLit], [0.72, C.hat], [0.78, C.hat], [0.9, SHADE.hatLow], [1, SHADE.hatDeep]]);
  rowsGrad(g, 64, 80, [[0, SHADE.whiteLow], [0.2, SHADE.whiteSoft], [0.55, C.white], [0.8, SHADE.whiteSoft], [1, SHADE.whiteLow]]);
  rowsGrad(g, 80, 128, [[0, SHADE.shirtDeep], [0.14, SHADE.shirtLow], [0.36, C.shirt], [0.62, SHADE.shirtLit], [0.85, C.shirt], [1, SHADE.shirtDeep]]);
}) })));
// GOLD rows (64): sunk side 0..3 dark, bevel 5..11 bright, face 12..63 with arrowheads (repeats three times round)
export const goldMat = once('gold', () => K.mat('#ffffff', { finish: 'metal', env: 0.16, spec: 0.7, sharp: 40, rim: 0.07, emissive: '#ea7a00', glow: 0.46, map: K.paint(128, 64, (g) => {
  rowsGrad(g, 0, 5, [[0, SHADE.pomDeep], [1, SHADE.pomDeep]]); rowsGrad(g, 5, 12, [[0, C.pom], [0.5, SHADE.pomLit], [1, C.pom]]); rowsGrad(g, 12, 64, [[0, SHADE.pomLit], [0.14, C.pom], [0.6, C.pom], [1, SHADE.pomLow]]);
  g.lineJoin = 'miter'; g.lineCap = 'butt';
  // arrowheads: a dark upper lip, a warm floor and a bright lower lip, so they look cut into the metal
  for (let i = -1; i < 4; i++) { const x = i * 128 / 3 + 11, v = (q, d, c, w) => K.line(g, [[x + q, 20 + d], [x + 17 + q, 38 + d], [x + q, 56 + d]], c, w); v(1.2, 1.6, SHADE.pomLit, 13); v(0, 0, SHADE.pomShade, 12.5); v(1.2, 1.6, SHADE.pomDeep, 9); }
}) }));
// WOOL (64 high): short soft tufts of yarn, the pole at row 0
export const woolMat = once('wool', () => K.mat('#ffffff', { finish: 'cloth', emissive: SHADE.pomDeep, glow: 0.2, map: K.paint(128, 64, (g) => {
  rowsGrad(g, 0, 64, [[0, SHADE.pomLit], [0.3, C.pom], [0.7, SHADE.pomLow], [1, SHADE.pomDeep]]);
  const r = K.rng(5); // soft strands that lie from the pole outward, no outlines
  for (let k = 0; k < 90; k++) { const x = r() * 128, y = r() * 56 - 6, l = 12 + r() * 8, q = (r() - 0.5) * 6; for (const o of [-128, 0, 128]) K.poly(g, [[x + o, y], [x + o + q + 3.4, y + l * 0.5, x + o + q, y + l], [x + o + q - 3.4, y + l * 0.5, x + o, y]], K.hex(k % 3 ? SHADE.pomLit : SHADE.pomDeep, k % 3 ? 0.42 : 0.3)); }
}) }));
// Pip's bobble in yarn, its centre `up` above the origin and open underneath from latitude `from`. Every second point stands out a little: tufts
const BUMP = 0.012;
export const bobbleGeo = (r = 0.115, up = 0, from = -60, seg = 16) => {
  const g = turn([{ p: arc(r, from, 90, 6, up), rows: [62, 1] }], seg, { H: 64 }), P = g.attributes.position;
  for (let j = 1; j < 6; j++) for (let i = 0; i <= seg; i++) { const n = j * (seg + 1) + i, k = 1 + ((i + j) % 2 ? BUMP : -BUMP); P.setXYZ(n, P.getX(n) * k, up + (P.getY(n) - up) * k, P.getZ(n) * k); }
  return K.smooth(g);
};

const PB = { R: 0.35, seg: 30, tilt: -0.72, belt: 13, stripe: [30, 44] }; // latitudes in degrees from the belt's middle
function pickupBall(M, joint) {
  const { R, seg, belt, stripe: [s0, s1] } = PB, hw = R * Math.sin(belt * RAD), inn = R * Math.cos(belt * RAD) - 0.012, out = R + 0.03, up = R + 0.008, at = (r, a) => arc(r, a, a, 1)[0];
  const wide = [
    { p: arc(R, -80, -belt, 6), rows: [126, 82] }, { p: arc(R, belt, s0, 1), rows: [63, 47] }, { p: arc(R, s1, 80, 3), rows: [46, 1] },
    { p: [at(R - 0.002, s0), at(up, s0 + 1.3)], rows: [78, 77] }, { p: arc(up, s0 + 1.3, s1 - 1.3, 1), rows: [76, 68] }, { p: [at(up, s1 - 1.3), at(R - 0.002, s1)], rows: [67, 66] },
  ];
  M.add(turn(wide, seg), glossMat(), joint, { name: 'pickupShell', receive: false });
  const b = 0.016, gold = turn([
    { p: [[inn, -hw], [out - b, -hw]], rows: [0, 3] }, { p: [[out - b, -hw], [out, b - hw]], rows: [6, 10] }, { p: [[out, b - hw], [out, hw - b]], rows: [63, 13] },
    { p: [[out, hw - b], [out - b, hw]], rows: [10, 6] }, { p: [[out - b, hw], [inn, hw]], rows: [3, 0] },
  ], seg, { H: 64, rep: 3 });
  const y = R + 0.012, cap = K.place(turn([{ p: [[0.1, R - 0.03], [0.1, y - 0.012]], rows: [1, 3] }, { p: [[0.1, y - 0.012], [0.086, y]], rows: [10, 6] }, { p: [[0.086, y], [0.066, y]], rows: [15, 17] }, { p: [[0.066, y], [0.056, y - 0.01]], rows: [1, 4] }, { p: [[0.056, y - 0.01], [0, y - 0.004]], rows: [13, 13] }], 16, { H: 64 }), { r: [Math.PI, 0, 0] });
  M.add(K.merge([gold, cap]), goldMat(), joint, { name: 'pickupBelt', receive: false });
  M.add(bobbleGeo(0.115, R + 0.078), woolMat(), joint, { name: 'pickupBobble', receive: false });
}
function buildPickup() {
  const M = new K.Model('ball_pickup'); M.joint('spin', null, [0, 0.5, 0]); M.joint('icon', 'spin', [0, 0.16, 0], [0, 0, Math.PI / 2 + PB.tilt]); M.joint('ballRoll', 'icon'); pickupBall(M, 'ballRoll'); return M.bake();
}
function animatePickup(g, t) { // spin 2.4 rad/s and a 0.15 m bob, as in the game; the ball also rolls on its own axis, so the arrowheads run
  const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.4; J.spin.position.y = 0.5 + Math.sin(t * 2.6) * 0.15; J.ballRoll.rotation.y = t * 3;
}

// ---------- 2: changing. He squashes down, pops out as a ball, and later the same the other way
function buildChange() { const M = ballModel(), pip = makePip(); M.joint('pip'); M.J.pip.add(pip.root); M.root.userData.pip = pip; return M.root; }
function animateChange(g, t, { dt = 1 / 60 } = {}) {
  const J = g.userData.model.rest(), pip = g.userData.pip, u = t % 3.6, isBall = u >= 1 && u < 2.8;
  J.pip.visible = !isBall; J.move.visible = isBall;
  const ring = (s) => Math.exp(-s * 7) * Math.cos(s * 20); // the jelly after a pop
  if (isBall) {
    const s = u - 1, out = sstep(2.62, 2.8, u), hop = clamp(s / 0.36, 0, 1), k = s < 0.36 ? mix(0.3, -0.12, sstep(0, 0.14, s)) : 0.2 * Math.exp(-(s - 0.36) * 7) * Math.sin((s - 0.36) * 20);
    J.move.position.y = 4 * hop * (1 - hop) * 0.3; K.squash(J.squash, k + out * 0.3); J.roll.rotation.x = REST; pressStubs(J, 0, clamp(k, 0, 0.4)); eyes(g, k + out * 0.3 > 0.12 ? 1 : 0);
  } else {
    pip.pose(t, u > 0.7 && u < 3 ? 'crouch' : 'stand', dt); const s = u - 2.8;
    const y = s >= 0 ? 1 - 0.42 * ring(s) : mix(1, 0.52, sstep(0.76, 1, u)); J.pip.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y));
  }
}

const BALL_BOX = [{ type: 'sphere', size: [BALL_R], pos: [0, BALL_R, 0], note: 'the radius the game rolls with' }];
export default {
  id: 'fun_shape_ball', label: 'Ball form', family: 'Powers',
  blurb: "A shiny ball in Pip's hat and shirt colours, with a gold belt of arrowheads and his bobble on top; touch it to become a ball and roll.",
  build: buildPickup, animate: animatePickup, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.55, 1.3], sensor: true, note: 'touch to become a ball (same as now)' }],
  views: [
    { label: 'In the field', build: buildPickup, animate: animatePickup, anims: ['idle'] },
    { label: 'Pip as a ball', build: () => ballModel().bake(), animate: animateBall, anims: ['idle', 'roll'], hitbox: BALL_BOX },
    { label: 'Changing', build: buildChange, animate: animateChange, anims: ['change'], hitbox: BALL_BOX },
  ],
  notes: 'Pickup: joint `spin` (y 0.5) is the node Collectible spins and bobs; `ballRoll` turns the ball on its own axis (rotation.y = t * 3, the way the arrowheads point), and `icon` holds the tilt. Form: root `shapeForm`, and `roll` (y 0.55) takes roll.rotation.x += h * dt / 0.55 unchanged; then call pressStubs(joints, roll.rotation.x) so the bobble presses flat on the floor. The face rolls with the ball: when he stops, ease roll.rotation.x to the nearest full turn minus 0.14 to bring it up. `squash` (at the floor) is for landings, `move` is only for the gallery.',
};

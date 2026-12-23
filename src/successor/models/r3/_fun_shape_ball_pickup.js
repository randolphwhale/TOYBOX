// Ball form, the PICKUP: a glossy teal ball with one gold band let into it that swings from side to side as it goes round, the way
// the seam of a tennis ball does. It rolls as it floats. Kept from the old one: teal ball, yellow band set in it.
// Built like the real thing: two teal shells with a cut edge, a dark channel between them, and a bevelled gold strip standing in it.
import * as K from '../kit.js';
const { V3, TAU, mix } = K, RAD = Math.PI / 180;

// ---------- colours: two main ones, Pip's hat and bobble, each followed by its own shades
const TEAL = '#1fc4b2', TEAL_HI = '#3fe3cd', TEAL_LO = '#12959c', TEAL_DEEP = '#075a72';     // teal turns to blue in the dark
const GOLD = '#ffd23f', GOLD_HI = '#fff0a0', GOLD_LO = '#f7a81c', GOLD_DEEP = '#b8520f';     // yellow turns to orange

// ---------- measures
const R = 0.38;                                  // the ball
const OUT = R + 0.009, LOW = R - 0.012;                 // top of the band, floor of the channel
const SWING = 0.25;                                     // 0 = a plain belt, 0.36 = the two loops nearly touch
const FACE = 11.2, FOOT = 13.2, CUT = 13, EDGE = 14.9;  // degrees from the band's middle: its face, its foot, the shell's cut, the shell's edge
const LONG = 52, TURN = 0.45, SPINE = 112; // (LONG must divide by 4) pieces round the band, how much closer they sit in tight turns; how far each shell's middle line runs from its centre

// ---------- the line of the band, on a ball of radius 1
const lineAt = (t) => { const b = SWING, a = 1 - b; return V3(a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), 2 * Math.sqrt(a * b) * Math.sin(2 * t)); };
const LINE = (() => { // points along it, closer together where it turns tightly, each with the direction across the band
  const n = 1440, P = [], L = [0]; for (let i = 0; i <= n; i++) P.push(lineAt(i / n * TAU));
  for (let i = 1; i <= n; i++) { const a = P[i].clone().sub(P[i - 1]), b = P[i % n + 1].clone().sub(P[i % n]), turn = a.clone().cross(b).dot(P[i]) / a.length() / b.length(); L.push(L[i - 1] + a.length() + TURN * Math.abs(turn)); }
  const out = []; for (let k = 0, i = 0; k <= LONG; k++) { const d = L[n] * (k % LONG) / LONG; if (k === LONG) i = 0; while (L[i + 1] < d) i++; const t = (i + (d - L[i]) / (L[i + 1] - L[i])) / n * TAU, c = lineAt(t).normalize(), g = lineAt(t + 1e-3).sub(lineAt(t - 1e-3)); out.push({ c, n: c.clone().cross(g).normalize() }); }
  return out;
})();
const off = (q, deg) => q.c.clone().multiplyScalar(Math.cos(deg * RAD)).addScaledVector(q.n, Math.sin(deg * RAD));
const slerp = (a, b, t) => { const w = Math.acos(K.clamp(a.dot(b), -1, 1)), s = Math.sin(w); return s < 1e-4 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(b, Math.sin(t * w) / s); };

// rows: [{ at(q) -> unit direction, r, up(q) -> normal (default: outward), v }]. Joins neighbouring rows; `side` turns the faces outward
function skin(rows, side, uRep) {
  const P = [], N = [], T = [], I = [], w = LONG + 1;
  for (const { at, r, up, v } of rows) LINE.forEach((q, i) => { const d = at(q), n = up ? up(q) : d; P.push(d.x * r, d.y * r, d.z * r); N.push(n.x, n.y, n.z); T.push(i / LONG * uRep, 1 - v); });
  for (let j = 0; j < rows.length - 1; j++) { if (rows[j].end) continue; for (let i = 0; i < LONG; i++) { const a = j * w + i, c = a + w; side > 0 ? I.push(a, a + 1, c + 1, a, c + 1, c) : I.push(a, c + 1, a + 1, a, c, c + 1); } }
  const g = new K.THREE.BufferGeometry(), F = K.THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N, 3)); g.setAttribute('uv', new F(T, 2)); g.setIndex(I); return g;
}
// normal tipped away from (+) or toward (-) the middle of the band
const tip = (s, deg, k) => (q) => { const a = s * deg * RAD, o = off(q, s * deg), ac = q.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(q.c, -Math.sin(a)); return o.multiplyScalar(Math.cos(k * RAD)).addScaledVector(ac, s * Math.sin(k * RAD)).normalize(); };

// v in the shell picture: 0 = channel, then the cut edge, then across to the middle line
function shell(s) {
  const pole = V3(0, 0, s), dir = V3(1, -s, 0).normalize();
  // the two sides of a shell are mirror images: averaging each point with its twin makes them meet exactly on the middle line
  const F = LINE.map((q) => { const p = off(q, s * EDGE); return Math.atan2(p.dot(dir), p.dot(pole)) * SPINE / 160; }), twin = (k) => ((s > 0 ? 3 : 1) * LONG / 4 - k + LONG) % LONG;
  const spine = (q) => { const k = LINE.indexOf(q) % LONG, f = (F[k] + F[twin(k)]) / 2; return pole.clone().multiplyScalar(Math.cos(f)).addScaledVector(dir, Math.sin(f)); };
  const e = (q) => off(q, s * EDGE), row = (t) => ({ at: (q) => slerp(e(q), spine(q), t), r: R, v: mix(20 / 128, 1, t) });
  return skin([{ at: (q) => off(q, s * CUT), r: LOW, up: tip(s, CUT, -55), v: 0.02 }, { at: e, r: R, up: tip(s, EDGE, -40), v: 14 / 128, end: true }, row(0), row(0.27), row(0.6), row(1)], s, 1);
}
function band() {
  const rows = [], add = (deg, r, k, v, end) => rows.push({ at: (q) => off(q, deg), r, up: k ? tip(Math.sign(deg), Math.abs(deg), k) : null, v, end });
  add(-FOOT, LOW, 58, 0.01); add(-FACE, OUT, 50, 0.13, true); add(-FACE, OUT, 0, 0.16); add(0, OUT + 0.0015, 0, 0.5); add(FACE, OUT, 0, 0.84, true); add(FACE, OUT, 50, 0.87); add(FOOT, LOW, 58, 0.99);
  return skin(rows, 1, 4);
}

// ---------- paint
const strip = (g, w, y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, y0, w, y1 - y0); };
function paintShell(g) { // 0..11 the cut, 12..17 light along the edge, a soft shade behind it, then the open shell
  strip(g, 16, 0, 12, [[0, TEAL_DEEP], [0.55, TEAL_LO], [1, TEAL]]); strip(g, 16, 12, 17, [[0, TEAL_HI], [1, TEAL_HI]]);
  strip(g, 16, 17, 128, [[0, TEAL_HI], [0.025, '#19aca8'], [0.2, TEAL], [1, TEAL]]);
}
function paintBand(g) {
  strip(g, 16, 0, 9, [[0, GOLD_DEEP], [1, GOLD_LO]]); strip(g, 16, 55, 64, [[0, GOLD_LO], [1, GOLD_DEEP]]);
  strip(g, 16, 9, 55, [[0, GOLD_HI], [0.07, GOLD_HI], [0.13, GOLD], [0.5, GOLD], [0.87, GOLD], [0.93, GOLD_HI], [1, GOLD_HI]]);
}
// extra light, in the space of the picture: N = the way the surface faces you, x right, y up
const light = (m, key, code) => { const kit = m.onBeforeCompile; m.onBeforeCompile = (s) => { kit(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 N = normalize(normal); float rim = 1.0 - N.z; ${code} }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => key; return m; };
const SPOT = 'smoothstep(0.095, 0.15, length((N.xy - vec2(-0.33, 0.45)) * vec2(0.9, 1.1)))';
let mats = null;
const materials = () => mats ??= {
  // gloss paint: one clean highlight, and light thrown back up from the grass along the lower edge
  shell: light(K.mat('#ffffff', { finish: 'gloss', env: 0.06, spec: 0.0001, rim: 0.1, emissive: '#ffffff', glow: 0.25, map: K.paint(16, 128, paintShell) }), 'ballShell', `
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.25 + vec3(0.10, 0.13, 0.12), 0.45 * smoothstep(0.15, 0.95, dot(N.xy, vec2(-0.35, 0.94))));
    outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.55, 0.86, 1.22), smoothstep(0.1, 0.9, dot(N.xy, vec2(0.45, -0.89))));
    outgoingLight = mix(outgoingLight, vec3(1.0, 1.0, 0.98), 0.92 * step(vMapUv.y, 0.893) * (1.0 - ${SPOT}));
    outgoingLight += diffuseColor.rgb * 0.5 * smoothstep(0.2, 0.95, dot(N.xy, vec2(0.45, -0.89))) * smoothstep(0.12, 0.6, rim);`),
  // polished gold: a bright sky band, a darker horizon under it, warm light from below
  band: light(K.mat('#ffffff', { finish: 'metal', env: 0, spec: 0.0001, rim: 0.02, emissive: '#ff8c10', glow: 0.62, map: K.paint(16, 64, paintBand) }), 'ballBand', `
    float h = N.y + N.x * -0.25, face = step(0.145, vMapUv.y) * step(vMapUv.y, 0.855); // the bevels keep their painted light
    outgoingLight = mix(outgoingLight, vec3(1.0, 0.96, 0.62), 0.7 * face * smoothstep(0.42, 0.48, h) * (1.0 - smoothstep(0.62, 0.68, h)));
    outgoingLight *= mix(vec3(1.0), vec3(1.06, 0.84, 0.5), smoothstep(-0.1, -0.3, h) * (1.0 - smoothstep(-0.5, -0.9, h)));
    outgoingLight = mix(outgoingLight, vec3(1.0, 1.0, 0.92), 0.92 * face * (1.0 - ${SPOT}));`),
};

export function buildPickup() {
  const M = new K.Model('ball_pickup'), m = materials(); M.joint('spin', null, [0, 0.5, 0]); M.joint('icon', 'spin', [0, 0.16, 0]); M.joint('ballRoll', 'icon');
  const lay = [0, -0.6, 0];
  M.add(K.place(K.merge([shell(1), shell(-1)]), { r: lay }), m.shell, 'ballRoll', { name: 'pickupShell', receive: false });
  M.add(K.place(band(), { r: lay }), m.band, 'ballRoll', { name: 'pickupBand', receive: false });
  return M.bake();
}
export function animatePickup(g, t) { // spin 2.4 rad/s and a 0.15 m bob, as in the game; the ball rolls forward as it goes
  const J = g.userData.model.rest(); J.spin.rotation.y = t * 2.4; J.spin.position.y = 0.5 + Math.sin(t * 2.6) * 0.15; J.ballRoll.rotation.x = t * 5;
}

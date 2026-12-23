// Weather Machine. One idea: a giant teapot that brews the weather. The spout opens into a horn and puffs out plump clouds,
// the big dial on its belly says what is brewing, and a wind cup mast with a weathercock grows out of its shoulder.
//
// Nodes: `pointer` (rotation.z, see ANGLE), `cups` (spin on y), `cock` (turn on y), `lid` (rattles), `puff0..1` (clouds on their way up).
import { Model, M, C, V3, TAU, loft, lathe, tube, extrude, ball, heartPts, circlePts, picture, css, sstep, mix } from '../worldkit.js';
import { PAINT, BRASS, FLUFF, dye, cloud, drop, drum, flake, sunRays } from './_skytoys.js';

const ROSE = 0xff5c80, CREAM = 0xfff2d6, BLUE = 0x6c86f2, SUN = 0xffc81e, RAIN = 0x2f8cf0;
const X = 0.1;                                   // the pot stands a little right of centre: the horn needs the room
const DIAL = [X, 1.05, 0.73], TILT = -0.24;      // dial centre and backward lean, so the high camera reads it
const MAST = [X + 0.42, -0.34];
const MOUTH = [-0.66, 2.02, 0.06];
const ANGLE = { sun: 45, cloud: -45, rain: -135, snow: 135 }; // degrees for pointer.rotation.z (0 = up, positive = to the left)
const kindOf = (o) => (ANGLE[o.weather] != null ? o.weather : 'sun');

// enamel of the belly: rose with a cream icing of soft scallops round the shoulder
const enamel = () => M(0xffffff, { kind: 'gloss', glow: 0.2, tex: picture('weather_pot', 256, 128, (g, w, h) => {
  g.fillStyle = css(ROSE); g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, h, 0, h * 0.4); q.addColorStop(0, 'rgba(214,40,110,0.22)'); q.addColorStop(1, 'rgba(214,40,110,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const n = 9; const wave = (y, r, c) => { g.fillStyle = c; g.fillRect(0, 0, w, y); for (let i = 0; i <= n; i++) { g.beginPath(); g.ellipse(i / n * w, y, w / n / 2 + 0.6, r, 0, 0, TAU); g.fill(); } };
  wave(26, 17, 'rgba(190,30,90,0.35)'); wave(24, 15, css(CREAM));
}) });

function pot(m, paint, brass) {
  // stove
  m.add(lathe([[0, 0.12], [0.5, 0.12], [0.66, 0.15, 0.05], [0.65, 0.28, 0.05], [0.55, 0.31], [0.55, 0.42], [0.67, 0.44, 0.04], [0.66, 0.54, 0.04], [0.4, 0.55]], { seg: 22, fillet: 0.03, steps: 1 }), paint, { p: [X, 0, 0], tone: BLUE });
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; m.add(loft([[0, 0.12, 0.13, 0.05], [0.06, 0.13, 0.14, 0.05], [0.14, 0.08, 0.09, 0.0], [0.26, 0.09, 0.08, -0.03]], { seg: 8, rings: 4, capA: false, capB: false }), brass, { p: [X + Math.sin(a) * 0.58, 0, Math.cos(a) * 0.58], r: [0, a, 0] }); }
  // stove door with a heart window that glows
  m.add(extrude([[-0.2, 0], [0.2, 0], [0.2, 0.26, 0.1], [-0.2, 0.26, 0.1]], 0.12, { bevel: 0.03, bseg: 1, steps: 2, holes: [heartPts(0.17, 14).map(([x, y]) => [x, y + 0.14, 0])] }), brass, { p: [X, 0.14, 0.62] });
  m.add(extrude(heartPts(0.19, 14), 0.03, { bevel: 0 }), M(0xffc53a, { kind: 'glow' }), { p: [X, 0.28, 0.65], ao: false, shadow: false });
  // belly
  const g = loft([[0.48, 0.5, 0.5], [0.62, 0.68, 0.68], [0.92, 0.77, 0.77], [1.2, 0.73, 0.73], [1.42, 0.57, 0.57], [1.56, 0.42, 0.42]], { seg: 24, rings: 9, capA: false, capB: false });
  { const p = g.attributes.position, u = g.attributes.uv, w = 25; for (let i = 0; i < p.count; i++) u.setXY(i, (i % w) / 24, Math.floor(i / w) / 9); }
  m.add(g, enamel(), { p: [X, 0, 0] });
  m.add(lathe([[0.38, 1.5], [0.48, 1.51, 0.04], [0.47, 1.62, 0.04], [0.36, 1.62]], { seg: 22, fillet: 0.03, steps: 1 }), brass, { p: [X, 0, 0] });
  // handle: two brass sockets and a fat cream grip
  const H = [[X + 0.62, 1.34, 0], [X + 0.86, 1.4, 0], [X + 0.95, 1.18, 0], [X + 0.9, 0.9, 0], [X + 0.68, 0.72, 0]];
  m.add(tube(H, 0.085, 0.085, { seg: 8, rings: 10, up: V3(0, 0, 1), caps: false }), paint, { tone: BLUE });
  for (const [x, y] of [[0.66, 1.33], [0.74, 0.76]]) m.add(ball(0.13, 8, 5, 0.8, 1, 1), brass, { p: [X + x - 0.03, y, 0] });
}

function horn(m, paint, brass, fluff, rainy) {
  const S = [[X - 0.55, 0.78, 0], [X - 0.84, 0.92, 0.01], [X - 0.93, 1.25, 0.03], [X - 0.83, 1.55, 0.05], [MOUTH[0], 1.72, MOUTH[2]]];
  const sp = tube(S, (v) => mix(0.24, 0.11, sstep(0, 0.75, v)), undefined, { seg: 12, rings: 10, up: V3(0, 0, 1), caps: false }); { const u = sp.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, 0.45); } m.add(sp, enamel());
  // flower bell: outside, rolled lip, inside
  const bell = lathe([[0.1, -0.37], [0.165, -0.36], [0.16, -0.28], [0.125, -0.27], [0.18, -0.12], [0.27, 0.02], [0.38, 0.09], [0.38, 0.13], [0.32, 0.12], [0.18, 0.0], [0.001, -0.12]], { seg: 24, fillet: 0, cos: 0 });
  const p = bell.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), k = 1 + 0.075 * sstep(0.18, 0.36, r) * Math.cos(Math.atan2(x, z) * 6); p.setX(i, x * k); p.setZ(i, z * k); }
  m.add(bell, brass, { p: MOUTH, r: [0.34, 0, 0.14] });
  m.add(cloud(0.68, 2), fluff, { tone: rainy ? 0xa9bdf0 : 0xffffff, p: [MOUTH[0], MOUTH[1] + 0.13, MOUTH[2] + 0.02], r: [0.15, 0.4, 0.1], ao: false });
}

function dial(m, paint, brass) {
  const tilt = { r: [TILT, 0, 0] }, at = (x, y, z) => { const v = V3(x, y, z).applyAxisAngle(V3(1, 0, 0), TILT); return [DIAL[0] + v.x, DIAL[1] + v.y, DIAL[2] + v.z]; };
  const put = (g, mat, x, y, z, o = {}) => m.add(g, mat, { ...tilt, p: at(x, y, z), ...o });
  const R = 0.53, turned = (pr, seg = 26) => lathe(pr, { seg, fillet: 0.03, steps: 1 }).rotateX(TAU / 4);
  put(turned([[0.4, -0.22], [0.46, 0.0], [R + 0.06, 0.02, 0.05], [R + 0.05, 0.16, 0.05], [R - 0.05, 0.15, 0.04], [R - 0.06, 0.08]]), brass, 0, 0, 0);
  // four coloured fields
  const face = lathe([[0.001, 0.09], [0.24, 0.09], [R - 0.04, 0.09]], { seg: 28, fillet: 0 }).rotateX(TAU / 4); { const n = face.attributes.normal; const flip = n.getZ(5) < 0; if (flip) { const ix = face.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } }
  put(dye(face, (v) => (v.x < 0 ? (v.y > 0 ? 0xffe9a8 : 0x8a7cf0) : v.y > 0 ? 0x6fcbff : 0xcfe6ff)), paint, 0, 0, 0);
  for (const a of [0, 1]) put(tube([[0, -0.48, 0], [0, 0.48, 0]], 0.018, 0.018, { seg: 6, rings: 1, caps: false, up: V3(0, 0, 1) }), brass, 0, 0, 0.1, { r: [TILT, 0, a * TAU / 4], order: 'XYZ' });
  const q = 0.235, z = 0.1;
  put(sunRays(0.17, 8, 0.05), paint, -q, q, z + 0.02, { tone: 0xff9a1a }); put(ball(0.095, 10, 5, 1, 1, 0.5), paint, -q, q, z + 0.05, { tone: SUN });
  put(cloud(0.38, 2), paint, q, q - 0.01, z + 0.02, { s: [1, 1, 0.6], tone: 0xffffff });
  for (const [x, y] of [[-0.085, 0.03], [0.02, -0.06], [0.1, 0.06]]) put(drop(0.055, 8), paint, q + x, -q + y - 0.02, z + 0.02, { s: [1, 1, 0.7], tone: RAIN });
  put(flake(0.17, 0.07, 0.018), paint, -q, -q, z + 0.02, { tone: 0xffffff });
  return at(0, 0, 0.17);
}

function wind(m, paint, brass) {
  const [x, z] = MAST;
  m.add(tube([[x, 1.2, z], [x, 2.62, z]], 0.045, 0.045, { seg: 8, rings: 1, up: V3(0, 0, 1) }), brass);
  m.add(drum(0.1, 0.13, 0.14), brass, { p: [x, 1.32, z] }); m.add(ball(0.09, 10, 7), paint, { p: [x, 1.98, z], tone: BLUE });
  // three cups
  const cups = m.node('cups', [x, 2.24, z]), bowl = lathe([[0, -0.13], [0.1, -0.1], [0.15, 0.03], [0.12, 0.03], [0.075, -0.06], [0, -0.08]], { seg: 10, fillet: 0, cos: -0.2 }).rotateX(TAU / 4);
  m.add(drum(0.085, 0.085, 0.12), paint, { in: cups, p: [0, -0.06, 0], tone: SUN });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, r = 0.36; m.add(tube([[0, 0, 0], [Math.cos(a) * r * 0.75, 0, -Math.sin(a) * r * 0.75]], 0.028, 0.028, { seg: 6, rings: 1, caps: false }), paint, { in: cups, tone: SUN }); m.add(bowl, paint, { in: cups, p: [Math.cos(a) * r, 0, -Math.sin(a) * r], r: [0, a, 0], tone: i ? CREAM : ROSE }); }
  // weathercock
  const cock = m.node('cock', [x, 2.52, z]), I = { in: cock }, body = [[0, -0.17, 0.08], [0.15, -0.13, 0.06], [0.2, 0.02, 0.05], [0.19, 0.2, 0.06], [0.06, 0.2, 0.05], [0.03, 0.05, 0.06], [-0.1, 0.0, 0.05], [-0.13, 0.13, 0.03], [-0.24, 0.23, 0.05], [-0.33, 0.1, 0.06], [-0.27, -0.07, 0.07], [-0.13, -0.17, 0.07]];
  m.add(ball(0.075, 10, 6), paint, { ...I, p: [0, 0.03, 0], tone: BLUE });
  m.add(tube([[-0.3, 0.05, 0], [0.3, 0.05, 0]], 0.026, 0.026, { seg: 6, rings: 1 }), paint, { ...I, tone: SUN }); m.add(extrude([[0.27, -0.09], [0.44, 0], [0.27, 0.09]], 0.07, { bevel: 0.02, round: 0.02, steps: 1, bseg: 1 }), paint, { ...I, p: [0, 0.05, 0], tone: SUN });
  m.add(extrude(body, 0.17, { bevel: 0.05, steps: 1, bseg: 1 }), paint, { ...I, p: [0.02, 0.27, 0], tone: ROSE });
  m.add(extrude([[0.05, 0.17, 0], [0.2, 0.17, 0], [0.22, 0.25, 0.03], [0.165, 0.235, 0], [0.13, 0.295, 0.03], [0.095, 0.24, 0], [0.04, 0.26, 0.03]], 0.07, { bevel: 0.02, bseg: 1, steps: 2 }), paint, { ...I, p: [0.02, 0.27, 0], tone: SUN });
  m.add(extrude([[0.17, 0.07], [0.29, 0.1], [0.17, 0.16]], 0.07, { bevel: 0.02, round: 0.02, bseg: 1, steps: 1 }), paint, { ...I, p: [0.02, 0.27, 0], tone: SUN });
  for (const s of [-1, 1]) { m.add(ball(0.022, 6, 4), paint, { ...I, p: [0.145, 0.41, s * 0.082], tone: C.ink }); m.add(extrude([[-0.09, 0.03, 0.03], [-0.02, -0.07, 0.04], [0.09, -0.02, 0.05], [0.06, 0.05, 0.03]], 0.05, { bevel: 0.02, bseg: 1, steps: 2 }), paint, { ...I, p: [0, 0.2, s * 0.085], tone: CREAM }); }
}

function plumbing(m, paint, brass) { // the back: a swan-neck pipe with a valve wheel
  const p = [[X - 0.2, 0.3, -0.5], [X - 0.2, 0.34, -0.86], [X - 0.2, 0.62, -0.9], [X - 0.2, 1.05, -0.9], [X - 0.2, 1.34, -0.8], [X - 0.2, 1.36, -0.5]];
  m.add(tube(p, 0.075, 0.075, { seg: 8, rings: 10, up: V3(1, 0, 0), caps: false }), brass);
  m.add(drum(0.12, 0.12, 0.1), brass, { p: [X - 0.2, 0.55, -0.9] }); m.add(drum(0.12, 0.12, 0.1), brass, { p: [X - 0.2, 1.02, -0.9] });
  const w = [X - 0.2, 0.84, -1.0];
  m.add(tube(circlePts(0.15, 8).map(([x, y]) => [x, y, 0]), 0.035, 0.035, { closed: true, seg: 5, rings: 12, up: V3(0, 0, 1) }), paint, { p: w, tone: BLUE });
  for (const a of [0, 1]) m.add(tube([[0, -0.14, 0], [0, 0.14, 0]], 0.028, 0.028, { seg: 6, rings: 1, caps: false, up: V3(0, 0, 1) }), paint, { p: w, r: [0, 0, a * TAU / 4 + 0.4], tone: BLUE });
  m.add(ball(0.055, 8, 6), brass, { p: [w[0], w[1], w[2] - 0.01] });
}

export function pose(group, t, opts = {}) {
  const N = (n) => group.getObjectByName(n), k = kindOf(opts);
  N('cups').rotation.y = t * TAU / 2; // one turn in two seconds
  N('cock').rotation.y = -0.2 + Math.sin(t * TAU / 8) * 0.5 + Math.sin(t * TAU / 4) * 0.12;
  N('pointer').rotation.z = ANGLE[k] * TAU / 360 + Math.sin(t * TAU / 0.8) * 0.02 + Math.sin(t * TAU / 4) * 0.07;
  const T = 4.8, beat = ((t / T * 2 + 0.6) % 1 + 1) % 1, hop = beat < 0.35 ? Math.sin(beat / 0.35 * Math.PI) : 0; // the lid jumps with every puff
  N('lid').position.y = 1.6 + hop * 0.06; N('lid').rotation.z = hop * Math.sin(beat * 60) * 0.05;
  for (let i = 0; i < 2; i++) {
    const u = ((t / T + i / 2 + 0.3) % 1 + 1) % 1, o = N('puff' + i), s = mix(0.35, 1, sstep(0, 0.45, u)) * (1 - sstep(0.8, 1, u)) * sstep(-0.02, 0.06, u);
    o.position.set(MOUTH[0] - 0.04 - 0.14 * u + Math.sin(u * TAU + i * 2) * 0.05, MOUTH[1] + 0.12 + u * 1.05, MOUTH[2] + 0.04 + u * 0.12); o.scale.setScalar(Math.max(s, 0.001)); o.rotation.y = i * -0.35 + Math.sin(u * 5) * 0.25;
  }
}

export default {
  id: 'weather_machine', label: 'Weather Machine', family: 'World effects', size: [2, 3, 2],
  build(opts = {}) {
    const m = new Model(), paint = PAINT(), brass = BRASS(), fluff = FLUFF(), kind = kindOf(opts);
    pot(m, paint, brass); horn(m, paint, brass, fluff, kind === 'rain'); wind(m, paint, brass); plumbing(m, paint, brass);
    const lid = m.node('lid', [X, 1.6, 0]);
    m.add(lathe([[0.3, 0.0], [0.43, 0.01], [0.42, 0.07], [0.3, 0.17, 0.06], [0, 0.22]], { seg: 20, fillet: 0.04, steps: 1, cos: 0.2 }), paint, { in: lid, tone: BLUE });
    m.add(ball(0.12, 11, 7, 1, 0.9, 1), paint, { in: lid, p: [0, 0.29, 0], tone: SUN });
    const pt = m.node('pointer', dial(m, paint, brass), m.root, [TILT, 0, 0]);
    m.add(extrude([[-0.06, -0.17, 0.03], [0.06, -0.17, 0.03], [0.045, 0.1, 0], [0.135, 0.1, 0.02], [0, 0.31, 0.02], [-0.135, 0.1, 0.02], [-0.045, 0.1, 0]], 0.07, { bevel: 0.022, steps: 1, bseg: 1 }), paint, { in: pt, tone: 0xf02f4e, ao: false });
    m.add(ball(0.075, 10, 5, 1, 1, 0.7), paint, { in: pt, p: [0, 0, 0.03], tone: CREAM, ao: false });
    for (let i = 0; i < 2; i++) {
      const n = m.node('puff' + i), o = { in: n, ao: false, shadow: false };
      m.add(cloud([0.8, 0.7][i], 3), fluff, { ...o, tone: kind === 'rain' ? 0xa9bdf0 : 0xffffff });
      if (kind === 'sun') { m.add(sunRays(0.3, 8, 0.1), fluff, { ...o, p: [0.15, 0.2, -0.1], tone: 0xffa51c }); m.add(ball(0.19, 10, 6, 1, 1, 0.6), fluff, { ...o, p: [0.15, 0.2, -0.08], tone: 0xffdc38 }); }
      if (kind === 'rain') for (const [x, y, z] of [[-0.19, -0.23, 0.03], [0.02, -0.32, 0.08], [0.2, -0.22, -0.02]]) m.add(drop(0.062), fluff, { ...o, p: [x, y, z], tone: RAIN });
      if (kind === 'snow') for (const [x, y, z, r] of [[-0.16, -0.24, 0.05, 0.3], [0.13, -0.28, 0.09, 0]]) m.add(flake(0.115, 0.05), fluff, { ...o, p: [x, y, z], r: [0, 0, r] });
    }
    const g = m.done(); pose(g, 0, opts); return g;
  },
  pose,
  animate: pose,
  variants: [{ label: 'Sunshine', opts: { weather: 'sun' } }, { label: 'Rain', opts: { weather: 'rain' } }, { label: 'Snow', opts: { weather: 'snow' } }],
  hitbox: [
    { type: 'cylinder', size: [0.8, 1.65], pos: [X, 0, 0], note: 'pot, stove and pipe' },
    { type: 'box', size: [0.62, 1.55, 0.5], pos: [-0.72, 0.65, 0.05], note: 'spout and horn' },
    { type: 'box', size: [0.3, 0.85, 0.24], pos: [X + 0.86, 0.65, 0], note: 'handle' },
    { type: 'box', size: [1.1, 1.15, 0.3], pos: [X, 0.48, 0.78], note: 'dial' },
    { type: 'box', size: [0.34, 1.2, 0.3], pos: [X - 0.2, 0.25, -0.88], note: 'pipe and valve' },
    { type: 'cylinder', size: [0.2, 1.3], pos: [MAST[0], 1.6, MAST[1]], note: 'mast' },
    { type: 'cylinder', size: [0.42, 0.4], pos: [X, 1.6, 0], note: 'lid' },
  ],
  notes: 'A giant teapot that brews the weather: the spout is a horn that puffs out clouds, and the big dial shows what is brewing. The pointer, clouds, lid, wind cups and weathercock all move, and the clouds bring little suns, raindrops or snowflakes to match. The pot, horn, handle, dial and mast are solid; the clouds are not.',
};

// Heximp: a small orange imp whose tail ends in a six-sided loop. It uses the loop like a bubble wand: it blows through it and
// out comes a hex, a six-sided smoke ring. Horns, hands, feet and loop are all dipped in the same plum.
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
const EMBER = { top: '#ff9a35', body: '#ff7d22', deep: '#e2541c', plum: '#6b3391', plumHi: '#9250b8', plumLo: '#472066', cream: '#ffe9b4', creamLo: '#ffc777', nose: '#d9481f', magic: '#c77bff', ink: '#2a1236', iris: '#8a3fd0', tongue: '#ff7a8a', mouth: '#6d1838', blush: '#ff5a4e' };
// the rare shimmer: ash white, dipped in teal
const ASH = { ...EMBER, top: '#fffaf0', body: '#f3e6d2', deep: '#cdae98', plum: '#168f96', plumHi: '#35c0bd', plumLo: '#0c5c70', cream: '#ffd9a0', creamLo: '#f0b173', nose: '#e0705c', magic: '#6ff0de', iris: '#12a09c', ink: '#12303f', blush: '#ff8f86' };
let C = EMBER; // colours of the one being built

// ---------- joints. Everything hangs from `hop`; arms, legs and tail are solved every frame from where hands, feet and loop should be
const NT = 7, TJ = Array.from({ length: NT }, (_, i) => 'tail' + i);
const JN = ['hop', 'body', 'head', 'cheekL', 'cheekR', ...['L', 'R'].flatMap((k) => ['horn', 'tip', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].map((n) => n + k)), ...TJ, 'loop'];
const PIVOT = V3(0, 0.1, 0), NECK = V3(0, 0.42, -0.005), CHEEK = V3(0.15, 0.545, 0.13);
const ARM = { a: V3(0.115, 0.365, 0.0), b: V3(0.2, 0.305, 0.0), c: V3(0.245, 0.235, 0.045), pole: V3(0.8, -0.3, -0.7) };
const LEG = { a: V3(0.075, 0.175, 0.0), b: V3(0.09, 0.12, 0.025), c: V3(0.092, 0.07, 0.0), pole: V3(0.25, 0, 1) };
const HORN = V3(0.17, 0.75, -0.01), TIP = V3(0.305, 0.9, -0.02), TAIL0 = V3(0, 0.2, -0.13);
const R = 0.148, RT = 0.036; // the loop: corner radius and thickness
const mx = (v, s) => V3(v.x * s, v.y, v.z);

// loop poses: centre, turn (euler), and the point the tail passes on its way there
const TP = {
  rest: { c: [0.5, 0.58, -0.17], r: [0, -0.12, -0.16], m: [0.4, -0.02, -0.4] },
  cast: { c: [0.02, 0.56, 0.5], r: [0.05, 0, 0.5], m: [0.98, 0.06, 0.0] },
  wind: { c: [0.42, 0.78, -0.36], r: [-0.3, -0.35, -0.2], m: [0.34, 0.1, -0.5] },
  high: { c: [0.3, 1.02, -0.3], r: [0, -0.05, 0.1], m: [0.38, 0.12, -0.5] },
  drag: { c: [0.34, 0.05, -0.42], r: [-1.45, 0, 0.9], m: [0.2, 0.04, -0.4] },
  sleep: { c: [0.42, 0.5, 0.14], r: [0, -0.2, 0.18], m: [0.62, -0.02, -0.4] },
};
const blendT = (a, b, k) => ({ c: a.c.map((v, i) => mix(v, b.c[i], k)), r: a.r.map((v, i) => mix(v, b.r[i], k)), m: a.m.map((v, i) => mix(v, b.m[i], k)) });
const eul = new THREE.Euler();
class Bez extends THREE.Curve { constructor(p) { super(); this.p = p; } getPoint(t, o = V3()) { const u = 1 - t, w = [u ** 4, 4 * u ** 3 * t, 6 * u * u * t * t, 4 * u * t ** 3, t ** 4]; o.set(0, 0, 0); this.p.forEach((q, i) => o.addScaledVector(q, w[i])); return o; } }
function tailCurve(T, root, out) { // -> curve and loop turn
  const q = new THREE.Quaternion().setFromEuler(eul.set(...T.r, 'YXZ')), c = V3(...T.c), up = V3(0, 1, 0).applyQuaternion(q), end = c.clone().addScaledVector(up, -R * 0.96), pre = end.clone().addScaledVector(up, -0.2), m = V3(...T.m);
  return { q, c, curve: new Bez([root.clone(), root.clone().add(out), m, pre, end]) };
}
const OUT = V3(0.01, -0.05, -0.2);

// ---------- skin helpers
const setSkin = (g, a, w) => { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); return g; };
const soft = (g, fn) => { const p = g.attributes.position, a = [], w = []; for (let i = 0; i < p.count; i++) { const l = Object.entries(fn(p.getX(i), p.getY(i), p.getZ(i), i)).filter((q) => q[1] > 0.002).sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0); for (let c = 0; c < 4; c++) { a.push(l[c] ? JN.indexOf(l[c][0]) : 0); w.push(l[c] ? l[c][1] / s : 0); } } return setSkin(g, a, w); };
const rigid = (g, j) => soft(g, () => ({ [j]: 1 }));
const _a = new THREE.Color(), _b = new THREE.Color();
const lerpC = (x, y, t) => { _a.set(x); _b.set(y); _a.lerp(_b, clamp(t, 0, 1)); return [_a.r, _a.g, _a.b]; };
const headW = (x, y, z) => {
  const s = x < 0 ? 'L' : 'R', ax = Math.abs(x), h = sstep(0.1, 0.24, ax) * sstep(0.7, 0.82, y), t = sstep(0.87, 0.95, y), c = 0.85 * (1 - h) * Math.exp(-(((ax - 0.15) / 0.075) ** 2) - (((y - 0.535) / 0.07) ** 2)) * sstep(0.0, 0.12, z);
  return { head: (1 - h) * 1 - c, ['horn' + s]: h * (1 - t), ['tip' + s]: h * t, ['cheek' + s]: c };
};
const plumTone = (y0, y1) => (x, y, z, nx, ny) => { const t = clamp(sstep(y0, y1, y) * 0.6 + ny * 0.35 + 0.15, 0, 1); return t < 0.5 ? lerpC(C.plumLo, C.plum, t * 2) : lerpC(C.plum, C.plumHi, (t - 0.5) * 2); };

// six-sided ring with softly rounded corners, a corner pointing down
function hexRing(r, th, seg = 6, bump = 0) { const pts = []; for (let i = 0; i < 6; i++) { const at = (j) => { const a = -PI / 2 + j / 6 * TAU; return V3(cos(a) * r, sin(a) * r, 0); }, c = at(i), a = c.clone().lerp(at(i - 1), 0.17), b = c.clone().lerp(at(i + 1), 0.17); pts.push(a, a.clone().add(b).multiplyScalar(0.5).lerp(c, 0.62), b); } return K.tube(pts, (v) => th * (1 + bump * Math.abs(sin(v * 18 * PI / 3))), (v) => th * 1.1, { closed: true, seg, rings: 18, up: V3(0, 0, 1) }); }

// the belly patch: a six-sided pad laid on the skin
function pad(target, cx, cy, r, lift) {
  const m = new THREE.Mesh(target, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true); const rc = new THREE.Raycaster(), L = [[1, -0.006], [0.94, lift * 0.85], [0.6, lift], [0.001, lift]];
  const g = K.skinGrid(18, 3, (u, v) => { const [k, h] = L[Math.round(v * 3)], a = -u * TAU + PI / 2, f = (((a - PI / 2) / (PI / 3) + 0.5) % 1 + 1) % 1 - 0.5, hexR = cos(PI / 6) / cos((Math.abs(f) - 0) * PI / 3 - PI / 6), q = mix(hexR, 0.93, 0.12) * r * k; rc.set(V3(cx + cos(a) * q, cy + sin(a) * q * 1.08, 1), V3(0, 0, -1)); const hit = rc.intersectObject(m, false)[0]; return hit ? hit.point.clone().addScaledVector(hit.face.normal, h) : V3(cx, cy, 0); });
  return g;
}

// ---------- the painted face. One picture for eyes, brows, cheeks and mouth, so a look is a single swap
const FW = 0.52, FH = 0.37, FY = 0.605; // metres the picture covers
const FACES = new Map(); // one set of pictures per colouring, shared by every copy
function faces() {
  if (FACES.has(C)) return FACES.get(C);
  const draw = (o) => { const t = K.paint(512, 368, (g, w, h) => {
    g.translate(w / 2, h / 2); g.scale(w / FW / 100, -w / FW / 100); g.lineCap = g.lineJoin = 'round'; // units: centimetres
    for (const s of [-1, 1]) {
      K.oval(g, s * 16.4, -7.0, 3.3, 2.3, K.hex(C.blush, 0.75));
      g.save(); g.translate(s * 9.9, 1.2); g.scale(1.28, 1.28); const e = [].concat(o.eye), m = e.length > 1 && s > 0 ? e[1] : e[0];
      if (m === 'shut') K.line(g, [[-4.4, -0.4], [0, -3.6, 4.4, -0.4]], C.ink, 1.25);
      else if (m === 'happy') K.line(g, [[-4.4, -1.8], [0, 5.4, 4.4, -1.8]], C.ink, 1.4);
      else if (m === 'tight') K.line(g, [[-s * -3.6, 3.2], [s * -2.6, 0], [s * 3.6, -3.2]], C.ink, 1.4);
      else if (m === 'dizzy') { K.oval(g, 0, 0, 5, 6, '#ffffff'); g.strokeStyle = C.ink; g.lineWidth = 0.85; g.beginPath(); for (let i = 0; i <= 50; i++) { const a = i / 50 * TAU * 2.3 * s, r = 0.3 + i / 50 * 3.7; g.lineTo(cos(a) * r, sin(a) * r * 1.15); } g.stroke(); }
      else {
        const lid = o.lid ?? 0.2, wide = m === 'wide', H = wide ? 7 : 6.5, W = wide ? 5.6 : 5.3; g.beginPath(); g.ellipse(0, 0, W, H, 0, 0, TAU); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(-9, -9, 18, 18);
        const px = -s * 0.7 + (o.look?.[0] || 0), py = -0.5 + (o.look?.[1] || 0), k = wide ? 0.62 : 1; K.oval(g, px, py, 3.75 * k, 4.9 * k, C.ink); K.oval(g, px, py - 1.5 * k, 2.9 * k, 3.1 * k, C.iris); K.oval(g, px, py - 0.2 * k, 1.9 * k, 2.8 * k, C.ink); K.oval(g, px + 1.15 * k, py + 2.1 * k, 1.35 * k, 1.6 * k, '#ffffff'); K.oval(g, px - 1.2 * k, py - 2.4 * k, 0.6 * k, 0.6 * k, '#ffffff');
        if (lid > 0) { const y = H * (1 - lid * 2), tl = (o.slant ?? 0.75) * -s; K.poly(g, [[-9, 9], [9, 9], [9, y + tl * -1.6], [-9, y + tl * 1.6]], C.body); K.line(g, [[-9, y + tl * 1.6], [9, y - tl * 1.6]], C.ink, 0.9); }
      }
      g.restore();
      const b = (o.brow || [0, 0])[s < 0 ? 0 : 1], r = (o.tilt || [0.2, 0.2])[s < 0 ? 0 : 1]; g.save(); g.translate(s * 10, 12.4 + b); g.rotate(s * r); K.poly(g, [[-s * 4.2, -0.9], [-s * 1, 1.9, s * 4.6, 0.8], [s * 0.4, 0.2, -s * 4.2, -0.9]], C.plumLo); K.line(g, [[-s * 4.0, -0.7], [-s * 0.6, 1.0, s * 4.3, 0.7]], C.plumLo, 1.5); g.restore();
    }
    g.translate(0, -10); const open = (pts, tongue) => { K.poly(g, pts, C.mouth); g.save(); K.poly(g, pts); g.clip(); K.oval(g, tongue[0], tongue[1], tongue[2], tongue[3], C.tongue); g.restore(); K.poly(g, pts); g.strokeStyle = C.ink; g.lineWidth = 0.7; g.stroke(); };
    const fang = (x, y, k = 1) => K.poly(g, [[x - 1.1 * k, y + 0.25], [x + 1.1 * k, y + 0.35], [x + 0.1, y - 2.3 * k]], '#ffffff');
    if (o.mouth === 'smirk') { K.line(g, [[-5.6, 0.2], [-1.5, -3.6, 4.2, -1.2], [6, 0, 7, 2.2]], C.ink, 0.95); fang(3.4, -1.7); }
    else if (o.mouth === 'grin') { open([[-6.6, 1.4], [0, -0.9, 6.8, 1.9], [5.6, -6, 0, -6], [-5.2, -5.8, -6.6, 1.4]], [0.4, -5.6, 3.4, 2.4]); fang(4, 0.7, 1.05); }
    else if (o.mouth === 'puff') { K.line(g, [[-1.5, -0.9], [0, -0.1, 1.5, -0.9]], C.ink, 1.1); }
    else if (o.mouth === 'blow') { K.oval(g, 0, -1.2, 2.0, 2.3, C.ink); K.oval(g, 0, -1.6, 1.2, 1.4, C.mouth); }
    else if (o.mouth === 'ow') { open([[-3.6, -3.2], [-3.4, 0.9, 0.2, 0.7], [3.6, 0.9, 3.8, -3.2], [0, -1.8, -3.6, -3.2]], [0, -3, 2, 1.2]); fang(2.2, -0.1, 0.8); }
    else if (o.mouth === 'woozy') { K.line(g, [[-4.6, -1.6], [-3, 0.6, -1.5, -1.3], [0, -3, 1.4, -1.3], [2.8, 0.5, 4.6, -1.4]], C.ink, 0.95); }
    else if (o.mouth === 'nap') { K.line(g, [[-2.8, -0.6], [0, -2.6, 2.8, -0.6]], C.ink, 0.9); fang(1.3, -1.2, 0.75); }
  }); t.wrapS = THREE.ClampToEdgeWrapping; return t; };
  const set = {
    idle: draw({ eye: 'open', mouth: 'smirk', brow: [-0.8, 1.4], tilt: [0.1, -0.04], lid: 0.08 }),
    peek: draw({ eye: 'open', mouth: 'smirk', brow: [-0.8, 1.4], tilt: [0.1, -0.04], lid: 0.08, look: [1.3, 0.2] }),
    blink: draw({ eye: 'shut', mouth: 'smirk', brow: [-1.4, 0.3], tilt: [0.1, -0.04] }),
    happy: draw({ eye: 'happy', mouth: 'grin', brow: [1.0, 1.6], tilt: [0.05, 0.0] }),
    puff: draw({ eye: 'open', mouth: 'puff', brow: [-1.6, -1.2], tilt: [0.4, 0.4], lid: 0.24, slant: 1.4, look: [0, -0.4] }),
    blow: draw({ eye: ['open'], mouth: 'blow', brow: [-1.6, -1.2], tilt: [0.42, 0.42], lid: 0.26, slant: 1.4 }),
    hurt: draw({ eye: 'tight', mouth: 'ow', brow: [0.4, 0.4], tilt: [-0.35, -0.35] }),
    wide: draw({ eye: 'wide', mouth: 'blow', brow: [2, 2], tilt: [0, 0], lid: 0 }),
    dizzy: draw({ eye: 'dizzy', mouth: 'woozy', brow: [1.0, 1.0], tilt: [-0.3, -0.3] }),
    nap: draw({ eye: 'shut', mouth: 'nap', brow: [-0.8, -0.8], tilt: [-0.05, -0.05] }),
  };
  FACES.set(C, set); return set;
}

// ---------- build
const HEAD = [
  { t: 'ball', p: [0, 0.632, -0.008], r: [0.238, 0.188, 0.218], k: 0.05 },
  { t: 'ball', p: [0.132, 0.572, 0.04], r: [0.16, 0.112, 0.155], k: 0.12 },
  { t: 'ball', p: [0, 0.52, 0.165], r: [0.1, 0.055, 0.062], k: 0.09 },
  { t: 'ball', p: [0, 0.468, 0.075], r: [0.075, 0.06, 0.075], k: 0.1 },
  { t: 'path', pts: [[0.07, 0.7, -0.005, 0.11], [0.175, 0.775, -0.012, 0.097], [0.256, 0.84, -0.018, 0.074], [0.292, 0.88, -0.02, 0.06], [0.308, 0.908, -0.02, 0.028]], k: 0.09 },
];
const BODY = [
  { t: 'ball', p: [0, 0.25, 0], r: [0.158, 0.135, 0.142], k: 0.05, joint: 'body' },
  { t: 'ball', p: [0, 0.37, -0.004], r: [0.105, 0.11, 0.1], k: 0.1, joint: 'body' },
  { t: 'ball', p: [0, 0.2, -0.12], r: [0.05, 0.045, 0.06], k: 0.07, joint: 'body' },
  { t: 'path', pts: [[0.1, 0.372, 0, 0.044], [0.2, 0.305, 0, 0.037], [0.245, 0.235, 0.045, 0.034]], k: 0.05, joint: ['armR', 'foreR'] },
  { t: 'path', pts: [[0.075, 0.175, 0, 0.075], [0.09, 0.12, 0.018, 0.058], [0.092, 0.07, 0, 0.045]], k: 0.05, joint: ['thighR', 'shinR'] },
];

function build(opts = {}) {
  C = opts.shimmer ? ASH : EMBER;
  const M = new K.Model('heximp'); M.joint('hop'); const J = (n, p, at, from = V3()) => M.joint(n, p, [at.x - from.x, at.y - from.y, at.z - from.z]);
  J('body', 'hop', PIVOT); J('head', 'body', NECK, PIVOT);
  M.each((s, k) => { J('cheek' + k, 'head', mx(CHEEK, s), NECK); J('horn' + k, 'head', mx(HORN, s), NECK); J('tip' + k, 'horn' + k, mx(TIP, s), mx(HORN, s)); for (const [n, l] of [[['arm', 'fore', 'hand'], ARM], [['thigh', 'shin', 'foot'], LEG]]) { J(n[0] + k, 'hop', mx(l.a, s)); J(n[1] + k, 'hop', mx(l.b, s)); J(n[2] + k, 'hop', mx(l.c, s)); } });
  const rest = tailCurve(TP.rest, TAIL0, OUT), pts = TJ.map((_, i) => rest.curve.getPoint(i / (NT - 1))); TJ.forEach((n, i) => J(n, 'hop', pts[i])); J('loop', 'hop', rest.c);

  const S = []; 
  const orange = (y0, y1) => (x, y, z, nx, ny) => { const t = clamp(sstep(y0, y1, y) * 0.75 + ny * 0.28 + 0.08, 0, 1); return t < 0.45 ? lerpC(C.deep, C.body, t / 0.45) : lerpC(C.body, C.top, (t - 0.45) / 0.55); };
  const head = K.sculpt(HEAD, { res: 15, mirror: true }); S.push(soft(K.tint(head, orange(0.4, 0.9)), headW));
  const bodyG = K.sculpt(BODY, { res: 14, mirror: true, joints: JN }); S.push(K.tint(bodyG, orange(0.02, 0.62)));
  S.push(rigid(K.gradY(pad(bodyG, 0, 0.262, 0.108, 0.007), 0.16, 0.3, C.creamLo, C.cream), 'body'));
  // nose: a small upturned point
  S.push(rigid(K.tint(K.place(K.ball(0.026, 0.02, 0.026, 8), { p: [0, 0.557, 0.24], r: [-0.4, 0, 0] }), () => C.nose), 'head'));
  M.each((s, k) => {
    const N = (g) => (s < 0 ? K.mirrorX(g) : g);
    // horn tips. Its left one sweeps to a clean point, the other got bent in some accident with a spell
    const hp = s > 0 ? [[0.292, 0.878, -0.019], [0.332, 0.945, -0.02], [0.352, 1.04, -0.028], [0.325, 1.155, -0.05]] : [[0.292, 0.878, -0.019], [0.338, 0.955, -0.02], [0.385, 1.05, -0.02], [0.465, 1.065, -0.01], [0.515, 0.985, 0.005]];
    const hw = (v) => 0.066 * Math.pow(Math.max(0, 1 - v), 0.72) + (v < 0.01 ? 0.013 : 0.004), h = K.tube(hp.map((q) => V3(...q)), hw, hw, { seg: 9, rings: 10, up: V3(0, 0, 1) });
    S.push(rigid(K.tint(N(h), plumTone(0.86, 1.12)), 'tip' + k));
    // mitts
    const c = ARM.c, hand = K.merge([K.place(K.ball(0.047, 0.064, 0.052, 10), { p: [0, -0.044, 0.008] }), K.place(K.ball(0.02, 0.036, 0.022, 6), { p: [-0.03, -0.036, 0.042], r: [-0.7, 0, -0.5] })]), cuff = K.ring(0.004, 0.034, 0.034, 0.015, 0.017, { seg: 4, rings: 9, n: 8 });
    S.push(rigid(K.tint(N(K.place(K.merge([hand, cuff]), { p: c, r: [-0.35, 0, 0.35] })), plumTone(0.1, 0.26)), 'hand' + k));
    // pointed feet, toes curling up
    const w = (v) => 0.062 * Math.pow(Math.max(0, sin(PI * Math.pow(mix(0.06, 1, v), 0.62))), 0.62) + 0.006, foot = K.tube([V3(0, 0.045, -0.075), V3(0, 0.05, -0.02), V3(0, 0.05, 0.05), V3(0, 0.05, 0.115), V3(0, 0.1, 0.165)], (v) => w(v) * 1.08, (v) => w(v) * 0.95, { seg: 9, rings: 9, up: V3(0, 1, 0) });
    const fp = foot.attributes.position; for (let i = 0; i < fp.count; i++) if (fp.getY(i) < 0.004) fp.setY(i, 0); K.smooth(foot);
    S.push(rigid(K.tint(N(K.place(K.merge([foot, K.ring(0.094, 0.047, 0.047, 0.017, 0.018, { seg: 4, rings: 10, n: 8 })]), { p: [LEG.c.x, 0, LEG.c.z], r: [0, 0.3, 0] })), plumTone(0, 0.12)), 'foot' + k));
  });
  // tail: orange, thinning, then a plum sleeve that opens into the loop
  const tw = (v) => mix(0.05, 0.026, sstep(0, 0.75, v)), tg = K.tube([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => rest.curve.getPoint(i / 10 * 0.8)), tw, tw, { seg: 7, rings: 15, up: V3(0.3, 0, 1) });
  const near = (x, y, z) => { let b = 0, d = 9; for (let i = 0; i <= 60; i++) { const q = rest.curve.getPoint(i / 60), e = (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; b = i / 60; } } return b; };
  const tailW = (x, y, z) => { const u = near(x, y, z) * (NT - 1), i = Math.min(NT - 2, Math.floor(u)); return { [TJ[i]]: 1 - (u - i), [TJ[i + 1]]: u - i }; };
  S.push(soft(K.tint(tg, orange(0.0, 0.6)), tailW));
  const sleeve = K.tube([0.76, 0.85, 0.93, 1].map((u) => rest.curve.getPoint(u)), (v) => 0.036 - 0.002 * v, (v) => 0.036 - 0.002 * v, { seg: 7, rings: 4, up: V3(0.3, 0, 1) }); S.push(soft(K.tint(sleeve, plumTone(0.3, 0.7)), tailW));
  S.push(rigid(K.tint(K.place(hexRing(R, RT, 7), { r: [0, 0, 0] }).applyQuaternion(rest.q).translate(rest.c.x, rest.c.y, rest.c.z), plumTone(0.42, 0.7)), 'loop'));
  M.skin(K.merge(S), K.mat('#ffffff', { finish: 'skin', spec: 0.05, sharp: 16 }), JN, { name: 'skin' });

  // face, laid over the head and moving with the cheeks
  const F = faces(), fg = K.decal(head, { from: [0, FY, 1], w: FW, h: FH, nx: 12, ny: 9, lift: 0.004 }), fm = K.stickerMat(F.idle, { unique: true });
  const face = M.skin(soft(fg, headW), fm, JN, { name: 'face', shadow: false }); face.renderOrder = 1;

  // magic: a shimmering skin in the loop, and three hex smoke rings
  const hexShape = new THREE.CircleGeometry(R * 0.93, 6, -PI / 2), film = M.add(hexShape, new THREE.MeshBasicMaterial({ color: '#f0c4ff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), 'loop', { name: 'film', shadow: false, receive: false }); film.quaternion.copy(rest.q); film.visible = false;
  const rg = hexRing(1, 0.2, 6), rings = [0, 1, 2].map((i) => { const m = M.add(rg, new THREE.MeshBasicMaterial({ color: C.magic, transparent: true, opacity: 0, depthWrite: false }), null, { name: 'puff' + i, shadow: false, receive: false, order: 2 }); m.visible = false; return m; });
  M.socket('mouth', 'head', [0, 0.52 - NECK.y, 0.24]); M.socket('hat', 'head', [0, 0.82 - NECK.y, 0]);

  M.rig = {}; for (const [l, names] of [[ARM, ['arm', 'fore', 'hand']], [LEG, ['thigh', 'shin', 'foot']]]) M.each((s, k) => { const A = mx(l.a, s), B = mx(l.b, s), Q = mx(l.c, s), pole = mx(l.pole, s).normalize(); M.rig[names[2] + k] = { n: names.map((q) => q + k), A, B, Q, l1: A.distanceTo(B), l2: B.distanceTo(Q), pole, f1: frame(B.clone().sub(A), pole).invert(), f2: frame(Q.clone().sub(B), pole).invert() }; });
  M.tail = { q: rest.q.clone().invert(), f: frames(rest.curve).map((q) => q.invert()) }; M.fx = { F, face, film, rings, C };
  return M.bake();
}
function frame(dir, ref) { const y = dir.clone().normalize(), x = ref.clone().addScaledVector(y, -ref.dot(y)).normalize(), z = x.clone().cross(y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
function frames(curve) { let ref = V3(1, 0, 0); return TJ.map((_, i) => { const t = curve.getTangent(clamp(i / (NT - 1), 0.001, 0.999)), y = t.normalize(); ref = ref.clone().addScaledVector(y, -ref.dot(y)).normalize(); return frame(y, ref); }); }

// ---------- pose: plain numbers in, joints out. hands and feet are offsets [outward, up, forward] from standing
const REST = () => ({ y: 0, x: 0, z: 0, yaw: 0, pitch: 0, roll: 0, sink: 0, lean: 0, tilt: 0, twist: 0, sq: 0, nod: 0, turn: 0, cock: 0, neck: 0, cheek: 0, horn: 0, hornX: 0, face: 'idle', hands: [[0, 0, 0], [0, 0, 0]], feet: [[0, 0, 0, 0], [0, 0, 0, 0]], tail: TP.rest, film: 0, rings: [] });
function apply(M, P) {
  const J = M.rest(); J.hop.position.set(P.x, P.y, P.z); J.hop.rotation.set(P.pitch, P.yaw, P.roll);
  const w = 1 + P.sq * 0.5; J.body.position.y += P.sink; J.body.rotation.set(P.lean, P.twist, P.tilt); J.body.scale.set(w, 1 - P.sq, w);
  J.head.position.y += P.neck; J.head.rotation.set(P.nod - P.lean * 0.6, P.turn, P.cock - P.tilt * 0.5); const hq = P.sq * 0.35; J.head.scale.set((1 + hq * 0.5) / Math.sqrt(w), (1 - hq) / (1 - P.sq * 0.6), (1 + hq * 0.5) / Math.sqrt(w));
  for (const [k, s] of [['L', -1], ['R', 1]]) { J['cheek' + k].scale.setScalar(1 + P.cheek * 0.34); J['horn' + k].rotation.set(P.hornX * 0.5, 0, s * P.horn * 0.45); J['tip' + k].rotation.set(P.hornX, 0, s * P.horn * (s < 0 ? 1.5 : 0.9)); }
  J.body.updateMatrix(); const at = (v) => v.clone().sub(PIVOT).applyMatrix4(J.body.matrix);
  for (const [i, k, s] of [[0, 'L', -1], [1, 'R', 1]]) {
    for (const [r, o, foot] of [[M.rig['hand' + k], P.hands[i], false], [M.rig['foot' + k], P.feet[i], true]]) {
      const A = at(r.A), Q = r.Q.clone().add(V3(s * o[0], o[1], o[2])); if (!foot) Q.copy(at(Q)); else { const p = o[3] || 0, low = Math.min(...[[-0.07, -0.082], [-0.07, 0.1], [-0.045, 0.135], [0.0, 0.16]].map(([y, z]) => y * cos(p) - z * sin(p))); Q.y = Math.max(Q.y, -P.y - low); } // soles never go through the floor
      const d = Q.clone().sub(A), max = (r.l1 + r.l2) * 0.995; let len = d.length(); d.normalize(); const st = foot ? 1 : Math.max(1, Math.min(1.25, len / max)); // arms may stretch a little
      if (!foot && len > max * st) { len = max * st; Q.copy(A).addScaledVector(d, len); } const l1 = Math.max(r.l1 * st, 0), l2 = r.l2 * st, L = Math.min(len, (l1 + l2) * 0.995), a = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const pole = r.pole.clone().addScaledVector(d, -r.pole.dot(d)).normalize(), B = A.clone().addScaledVector(d, a * (len / L)).addScaledVector(pole, h), q1 = frame(B.clone().sub(A), r.pole).multiply(r.f1), q2 = frame(Q.clone().sub(B), r.pole).multiply(r.f2);
      const [a1, b1, c1] = r.n.map((n) => J[n]); a1.position.copy(A); a1.quaternion.copy(q1); b1.position.copy(B); b1.quaternion.copy(q2); c1.position.copy(Q); if (foot) c1.rotation.set(o[3] || 0, s * (o[4] || 0), 0, 'YXZ'); else c1.quaternion.copy(q2);
    }
  }
  const t = tailCurve(P.tail, at(TAIL0), OUT.clone().applyQuaternion(J.body.quaternion)), f = frames(t.curve); TJ.forEach((n, i) => { J[n].position.copy(t.curve.getPoint(i / (NT - 1))); J[n].quaternion.copy(f[i]).multiply(M.tail.f[i]); }); J.loop.position.copy(t.c); J.loop.quaternion.copy(t.q).multiply(M.tail.q);
  const { F, face, film, rings } = M.fx; face.material.map = F[P.face]; film.visible = P.film > 0.02; film.material.opacity = P.film * 0.7;
  rings.forEach((m, i) => { const q = P.rings[i]; m.visible = !!q && q.a > 0.02; if (!m.visible) return; m.position.set(...q.p); m.rotation.set(...(q.r || [0, 0, 0])); m.scale.setScalar(q.s); m.material.opacity = q.a; m.material.color.set(q.c || M.fx.C.magic); });
}
const mod = (t, T) => ((t % T) + T) % T, hump = (u, a, b) => sin(clamp((u - a) / (b - a), 0, 1) * PI) ** 2, arc = (u, a, b) => { const x = clamp((u - a) / (b - a), 0, 1); return 4 * x * (1 - x); }, span = (u, a, b, c, d) => sstep(a, b, u) * (1 - sstep(c, d, u));
const sway = (T, t, k = 1, sp = 1) => ({ c: [T.c[0] + 0.02 * k * sin(t * 2.1 * sp), T.c[1] + 0.02 * k * sin(t * 2.1 * sp - 0.9), T.c[2] + 0.015 * k * cos(t * 2.1 * sp)], r: [T.r[0], T.r[1] + 0.1 * k * sin(t * 2.1 * sp - 0.6), T.r[2] + 0.12 * k * sin(t * 2.1 * sp - 1.2)], m: [T.m[0] + 0.025 * k * sin(t * 2.1 * sp + 0.9), T.m[1], T.m[2]] });
const smoke = '#e9d2ff';

function pose(t, anim) {
  const P = REST(), blink = mod(t + 1.1, 3.3) < 0.12;
  if (anim === 'walk') { // a skipping sneak: high knees, toes pointed, arms pumping
    const T = 0.62, u = mod(t, T) / T, w = u * TAU, V = 0.13; P.y = Math.abs(sin(w)) * 0.045; P.sink = -0.012 - 0.012 * cos(2 * w); P.sq = 0.05 * cos(2 * w); P.lean = 0.12; P.twist = -0.2 * cos(w); P.tilt = 0.07 * sin(w); P.nod = 0.03 * sin(2 * w - 0.8); P.cock = -0.06 * sin(w - 0.4); P.turn = 0.12 * cos(w); P.neck = 0.006 * sin(2 * w - 1);
    for (const i of [0, 1]) { const v = mod(u + i * 0.5, 1), up = v < 0.5 ? sin(v / 0.5 * PI) : 0, z = v < 0.5 ? mix(-V, V, K.ease(v / 0.5)) : mix(V, -V, (v - 0.5) / 0.5); P.feet[i] = [-0.02, up * 0.075 - (v >= 0.5 ? P.y : 0), z, v < 0.5 ? mix(0.75, -0.45, v / 0.5) : v > 0.8 ? (v - 0.8) * 2.4 : -0.45 * Math.max(0, 1 - (v - 0.5) * 9)]; P.hands[i] = [0.03, 0.05 + 0.03 * sin(w * 1 + i * PI), -z * 1.0 + 0.03]; }
    P.tail = sway({ c: [0.44, 0.62 + 0.025 * sin(2 * w - 1.4), -0.28], r: [-0.15, -0.2, -0.15 + 0.16 * sin(w - 0.8)], m: [0.36, 0.05, -0.5] }, t, 0.5); P.face = blink ? 'blink' : 'idle';
  } else if (anim === 'happy') { // two gleeful hops, tail twirling, then a wiggle
    const T = 1.8, u = mod(t, T), h1 = arc(u, 0.2, 0.58), h2 = arc(u, 0.76, 1.16), air = Math.max(h1, h2), sqs = hump(u, 0.0, 0.24) * 0.6 + hump(u, 0.55, 0.8) + hump(u, 1.12, 1.42) * 0.9; P.y = h1 * 0.19 + h2 * 0.3; P.sq = sqs * 0.17 - (hump(u, 0.16, 0.42) + hump(u, 0.74, 0.98)) * 0.1; P.sink = -sqs * 0.02; P.yaw = K.ease(clamp((u - 0.76) / 0.4, 0, 1)) * TAU; const wig = sstep(1.3, 1.42, u) * (1 - sstep(1.68, 1.8, u)); P.tilt = wig * 0.13 * sin(u * 26); P.cock = -wig * 0.1 * sin(u * 26 - 0.7) + 0.05 * sin(u * TAU / T); P.nod = -0.12 * air + sqs * 0.08; P.face = 'happy'; P.cheek = 0.15 * sqs;
    const up = span(u, 0.08, 0.26, 1.2, 1.5); for (const i of [0, 1]) { P.hands[i] = [0.05 * up, 0.24 * up + 0.02 * sin(t * 30 + i) * air, 0.05 * (1 - up) + 0.02]; P.feet[i] = [0.03 * air, 0.03 * air, -0.05 * h1 + 0.02 * h2, air * 0.55]; }
    P.tail = sway(blendT(TP.rest, TP.high, 0.55 * span(u, 0.1, 0.35, 1.2, 1.55)), t, 1, 2.2); P.tail.c[1] -= 0.09 * air - 0.07 * sqs;
  } else if (anim === 'attack') { // the hex: tail whips round in front, big breath, blow, and a six-sided ring sails off
    const T = 2.2, u = mod(t, T), wind = hump(u, 0.0, 0.42), on = span(u, 0.2, 0.46, 1.3, 1.62), breath = span(u, 0.42, 0.78, 0.84, 0.9), blow = span(u, 0.84, 0.9, 1.12, 1.3), proud = span(u, 1.4, 1.55, 1.98, 2.15);
    P.lean = -0.1 * wind - 0.2 * breath + 0.26 * blow; P.sq = 0.07 * wind - 0.08 * breath + 0.12 * blow; P.sink = -0.01 * wind + 0.012 * breath - 0.012 * blow; P.nod = -0.1 * breath + 0.05 * blow - 0.12 * proud; P.cheek = breath * 1.25 + blow * 0.25; P.neck = 0.012 * breath; P.z = -0.03 * blow; P.cock = 0.1 * proud * (1 + 0.3 * sin(t * 12)); P.twist = -0.3 * wind;
    for (const i of [0, 1]) { const o = i ? 1 : -1; P.hands[i] = [0.02 * breath - 0.09 * on * (1 - blow) + 0.04 * blow - 0.02 * proud, 0.09 * on + 0.03 * blow + 0.03 * proud, 0.13 * on - 0.16 * blow - 0.02 * proud]; P.feet[i] = [0.02, 0, -o * 0.035 * on + 0.03 * blow, 0]; }
    P.tail = blendT(blendT(sway(TP.rest, t, 1 - on), TP.wind, wind * (1 - on)), TP.cast, on); P.tail.c[2] += 0.05 * blow - 0.03 * breath; P.tail.c[1] += 0.004 * sin(t * 40) * breath; P.film = breath * (0.65 + 0.35 * sin(t * 30)) + 0.35 * on * (1 - blow);
    P.face = u > 0.42 && u < 0.84 ? 'puff' : u >= 0.84 && u < 1.3 ? 'blow' : u >= 1.42 && u < 2.12 ? 'happy' : 'idle';
    const fly = (d, k) => { const v = (u - 0.88 - d) / 0.95; if (v <= 0 || v >= 1) return null; const e = 1 - (1 - v) ** 1.7; return { p: [0.02, 0.56 + 0.05 * sin(v * 3), 0.52 + e * 1.55], r: [0, 0, 0.5 + v * 2.4], s: mix(0.09, 0.27, e) * k, a: 0.95 * (1 - sstep(0.62, 1, v)) * sstep(0, 0.06, v), c: [null, '#ffb35a', '#ff86c8'][Math.round(d * 10)] }; };
    P.rings = [fly(0, 1), fly(0.1, 0.72), fly(0.2, 0.5)];
  } else if (anim === 'hurt') { // knocked back, horns whip, shakes it off
    const T = 1.4, u = mod(t, T), hit = span(u, 0.02, 0.08, 0.3, 0.62), hop = arc(u, 0.04, 0.32), shake = span(u, 0.55, 0.65, 0.85, 1.0), j = u < 0.32 ? 0 : K.jelly(u - 0.32, 2.8, 6); P.y = hop * 0.1; P.z = -0.12 * sstep(0.03, 0.3, u) * (1 - sstep(1.0, 1.36, u)); P.lean = -0.38 * hit; P.nod = 0.3 * hit; P.sq = -0.08 * hop + 0.16 * j; P.cock = 0.2 * hit + shake * 0.0; P.turn = shake * 0.42 * sin(u * 34);
    for (const i of [0, 1]) { P.hands[i] = [0.07 * hit - 0.05 * shake, 0.17 * hit + 0.12 * shake, 0.06 * hit + 0.1 * shake]; P.feet[i] = [0.03 * hit, 0, (i ? 0.05 : 0.02) * hit, -0.5 * hop]; }
    P.tail = blendT(sway(TP.rest, t, 1), { c: [0.4, 0.42, 0.06], r: [0.5, -0.5, -0.5], m: [0.5, 0.0, -0.42] }, hit); P.horn = -0.4 * j * 0.5; P.hornX = 0.5 * hit; P.face = u < 0.66 ? 'hurt' : u < 1.02 ? 'blink' : 'idle';
  } else if (anim === 'faint') { // wobbles, sits down with a bump, and the tail loop drops over a horn like a ring toss
    const T = 4.2, u = mod(t, T), wob = span(u, 0.05, 0.3, 0.62, 0.85), sit = sstep(0.62, 0.86, u) * (1 - sstep(3.7, 4.05, u)), land = u > 0.86 && sit > 0.9 ? K.jelly(u - 0.86, 2.6, 5) : 0, drop = span(u, 1.15, 1.42, 3.45, 3.8), dj = u > 1.42 ? K.jelly(u - 1.42, 3, 5) * drop : 0;
    P.tilt = 0.24 * wob * sin(u * 15) + sit * 0.05 * sin(t * 1.9); P.sink = -0.105 * sit; P.sq = 0.24 * land + 0.05 * sit + 0.05 * dj; P.lean = -0.1 * sit; P.nod = 0.2 * sit + 0.06 * sin(t * 1.9 + 1) * sit; P.cock = -0.13 * sit + 0.1 * dj + sit * 0.09 * sin(t * 1.9 - 0.6); P.horn = -0.12 * sit - 0.2 * land;
    for (const i of [0, 1]) { P.hands[i] = [0.05 * wob + 0.04 * sit, 0.12 * wob - 0.015 * sit, 0.03 * sit]; P.feet[i] = [0.055 * sit, 0.0 * sit, 0.115 * sit, -1.0 * sit, 0.3 * sit]; P.feet[i][1] = 0.0 * sit; }
    P.dropOn = drop; P.tail = blendT(sway(TP.rest, t, 0.6), TP.high, span(u, 0.7, 1.0, 1.05, 1.5) + sstep(3.4, 3.6, u) * (1 - sstep(3.8, 4.1, u)) * 0.5); P.face = u < 0.12 || u > 4.0 ? 'blink' : u > 0.8 && u < 1.0 ? 'hurt' : 'dizzy';
  } else if (anim === 'sleep') { // sits curled over its own knees; each snore puffs a small hex out of the loop
    const T = 3.6, u = mod(t, T) / T, br = 0.5 - 0.5 * cos(u * TAU); P.sink = -0.1 + 0.006 * br; P.sq = 0.09 - 0.07 * br; P.lean = 0.16 - 0.04 * br; P.nod = 0.3 - 0.1 * br; P.cock = 0.2; P.horn = -0.1 - 0.05 * br; P.cheek = 0.25 * br; P.face = 'nap'; P.tilt = -0.03;
    for (const i of [0, 1]) { P.hands[i] = [-0.055, 0.0, 0.1]; P.feet[i] = [0.045, 0, 0.115, -0.95, 0.12]; }
    P.tail = sway(TP.sleep, t, 0.25); P.film = 0.45 * span(u, 0.3, 0.55, 0.6, 0.66);
    const p = (d) => { const v = mod(u - 0.6 - d, 1) / 0.8; return v < 1 ? { p: [0.42 + 0.05 * sin(v * 5), 0.52 + v * 0.6, 0.17 + v * 0.1], r: [0, -0.2, v * 1.5], s: mix(0.07, 0.13, Math.sqrt(v)), a: 0.8 * (1 - sstep(0.5, 1, v)) * sstep(0, 0.08, v), c: smoke } : null; }; P.rings = [p(0)];
  } else if (anim === 'bounced') { // squashed under Pip's boots: the horns splay flat, then flick up and ring
    const u = mod(t, 1.6), on = sstep(0, 0.06, u), j = (d, hz, dp) => (u < d ? 0 : sstep(0, 0.06, u - d) * K.jelly(Math.max(0, u - d - 0.07), hz, dp)), q = j(0, 2.6, 3.0) * (1 - sstep(1.3, 1.6, u)); P.sq = q * 0.36; P.sink = -Math.max(0, q) * 0.025; P.nod = 0.12 * j(0.04, 2.6, 4); P.neck = -0.03 * Math.max(0, q); P.horn = -1.0 * j(0.04, 2.9, 2.6) * (1 - sstep(1.3, 1.6, u)); P.cheek = 1.1 * Math.max(-0.4, j(0.05, 3.2, 3));
    for (const i of [0, 1]) { P.hands[i] = [0.05 * Math.max(0, q), 0.12 * j(0.05, 2.6, 3), 0.02]; P.feet[i] = [0.03 * Math.max(0, q), 0, 0, 0, 0.35 * Math.max(0, q)]; }
    P.tail = sway(TP.rest, t, 0.4); const k = j(0.09, 2.6, 2.6) * (1 - sstep(1.3, 1.6, u)); P.tail.c[1] += 0.17 * k; P.tail.r[2] -= 0.4 * k; P.face = u < 0.4 ? 'hurt' : u < 0.85 ? 'wide' : 'idle';
    const v = (u - 0.1) / 0.8; if (v > 0 && v < 1) P.rings = [{ p: [0.52, 0.66 + 0.5 * Math.sqrt(v), -0.17], r: [0.3 * v, 0, v], s: mix(0.08, 0.15, v), a: 0.8 * (1 - sstep(0.4, 1, v)), c: smoke }];
  } else { // idle: weight shifting, a look around, a sly glance at its tail, one smoke ring
    const T = 6, u = mod(t, T), br = sin(t * TAU / 2), look = span(u, 2.2, 2.45, 3.9, 4.15), puff = hump(u, 2.7, 3.4); P.sq = -0.018 * br - 0.02 * puff; P.sink = 0.003 * br; P.tilt = 0.035 * sin(t * TAU / 3); P.cock = -0.05 * sin(t * TAU / 3 - 0.5) - 0.12 * look; P.turn = 0.45 * look - 0.12 * hump(u, 0.4, 2.0); P.nod = -0.02 + 0.02 * br; P.hornX = 0.03 * br;
    for (const i of [0, 1]) { P.hands[i] = [0.005 * br, 0.008 * br, 0.01]; P.feet[i] = [0, 0, 0, 0]; } P.hands[0] = [-0.06, 0.02 + 0.006 * br, -0.02]; const tap = u > 4.3 && u < 5.5 ? Math.max(0, sin((u - 4.3) / 0.3 * TAU)) : 0; P.feet[1] = [0.01, 0, 0.015, -0.32 * tap];
    P.tail = sway(TP.rest, t * TAU / 6 / 2.1 * 2, 1); P.tail.c[1] += 0.05 * puff; P.face = blink ? 'blink' : look > 0.5 ? 'peek' : 'idle'; P.film = 0.4 * hump(u, 2.5, 3.1);
    const v = (u - 3.0) / 1.9; if (v > 0 && v < 1) P.rings = [{ p: [0.51 + 0.04 * sin(v * 6), 0.6 + 0.62 * v, -0.12 + 0.1 * sin(v * 3)], r: [0, -0.12, v * 1.2], s: mix(0.08, 0.17, Math.sqrt(v)), a: 0.8 * (1 - sstep(0.45, 1, v)) * sstep(0, 0.1, v), c: smoke }];
  }
  return P;
}
const hv = V3(), hq = new THREE.Quaternion(), hm = new THREE.Matrix4();
function animate(g, t, { anim = 'idle' } = {}) {
  const M = g.userData.model, P = pose(t, anim), v = (P.y - pose(t - 0.05, anim).y) / 0.05; if (anim !== 'bounced') P.horn += clamp(-v * 0.16, -0.35, 0.35); // horns drag behind every hop
  apply(M, P);
  if (P.dropOn > 0) { // hang the loop on its left horn
    M.root.updateWorldMatrix(true, true); hm.copy(M.J.hop.matrixWorld).invert().multiply(M.J.tipR.matrixWorld); hv.set(0.02, 0.055, -0.004).applyMatrix4(hm); const k = P.dropOn, T = P.tail; const on = { c: [hv.x, hv.y, hv.z], r: [-1.3, 0.2, 0.95], m: [0.7, 0.05, -0.4] }; P.tail = blendT(T, on, K.ease(k)); P.tail.c[1] += 0.12 * sin(k * PI); apply(M, P);
  }
}

export default {
  id: 'pet_heximp', label: 'Heximp', family: 'Pets', old: 'pet_heximp',
  blurb: 'Still a small orange imp on two legs with horns. Its tail now ends in a six-sided loop that it blows through like a bubble wand, so its hexes are six-sided smoke rings.',
  build, variants: [{ label: 'Heximp' }, { label: 'Rare shimmer', opts: { shimmer: true } }], anims: ['idle', 'walk', 'happy', 'attack', 'hurt', 'faint', 'sleep', 'bounced'], animate,
  hitbox: [
    { type: 'capsule', size: [0.17, 0.45], note: 'body and legs' },
    { type: 'sphere', size: [0.27], pos: [0, 0.62, 0], bouncy: true, note: 'head: landing here bounces Pip' },
    { type: 'box', size: [0.86, 0.26, 0.14], pos: [0, 0.82, -0.02], bouncy: true, note: 'horns: also springy' },
  ],
  bounce: 'It squashes flat, the horns splay out and flick back up, and the tail pops out a surprised smoke ring.',
  notes: 'Pose is a list of plain numbers from pose(t, anim); apply() solves arms, legs and tail from where hands, feet and loop should be, so the game can blend in real ground speed and jump height. Joints: hop (whole body), body, head, hornL, hornR, tipL, tipR, cheekL, cheekR, handL, handR, footL, footR, tail0 to tail6, loop. Sockets: mouth, hat. Attack starts at t = 0, the hex leaves the loop at 0.9 s and the rings fly 1.5 m; aim the real shot from the loop at that moment and hide puff0 to puff2 if the game draws its own. Faint starts at t = 0, it is sitting by 0.86 s, the loop is on the horn by 1.45 s and it gets up at 3.45 s: hold any time from 1.8 to 3.4 to keep it down. Walk matches about 0.85 m a second on the ground: scale the clock with real speed. The tail and loop have no collision. opts.shimmer gives the rare white and teal colouring. Later forms are not modelled.',
};

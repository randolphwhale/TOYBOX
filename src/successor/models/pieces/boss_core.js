// The Boss Builder's boss: a toy tyrant with a nutcracker jaw, bull shoulders, tiny legs and a push-button belly button (the weak spot).
// One body; head, horns, hands, back and belly are swappable parts, so a maker can mix looks. Modelled at boss size 2.2, in metres.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, clamp, sstep } = K;
const BASE = 2.2;
const LOOKS = {
  king: { head: 'crown', horns: 'bull', hands: 'royal', back: 'cape', belly: 'royal', jaw: 'plain' },
  brute: { head: 'stones', horns: 'ram', hands: 'stone', back: 'rocks', belly: 'warpaint', jaw: 'plain' },
  machine: { head: 'cog', horns: 'pipes', hands: 'iron', back: 'engine', belly: 'panel', jaw: 'iron' },
};
// a set jewel (flat back at z = 0) and a cheap round knob
const gem = (w, h, d, seg = 6) => K.place(K.lathe([[1, 0], [0.8, 0.6], [0, 1]], { seg, smoothing: 1 }), { r: [Math.PI / 2, 0, 0], s: 1 }).scale(w, h, d);
const knob = (q) => K.weld(K.smooth(new THREE.OctahedronGeometry(q, 1)));
const lerpC = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const resolve = (o = {}) => {
  const n = typeof o.size === 'number' ? o.size : o.bossSize;
  return { color: '#8a4ad8', cape: '#d42f4c', ...(LOOKS[o.look] || LOOKS.king), ...Object.fromEntries(Object.entries(o).filter((q) => q[1] != null)), phase: clamp(Math.round(o.phase || 1), 1, 3), n: clamp(n || BASE, 1, 4) };
};

// ---------- joints (x, y, z in the standing pose; none is turned at rest)
const JOINTS = [
  ['all', null, 0, 0, 0], ['hips', 'all', 0, 0.46, 0], ['chest', 'hips', 0, 1.15, -0.02], ['head', 'chest', 0, 1.8, 0.2], ['jaw', 'head', 0, 1.8, 0.26], ['crown', 'head', 0, 2.5, 0.26],
  ['stars', 'head', 0, 2.83, 0.26], ['weak', 'hips', 0, 0.93, 0.74], ['cape1', 'chest', 0, 1.72, -0.5], ['cape2', 'cape1', 0, 1.2, -0.78], ['cape3', 'cape2', 0, 0.68, -0.9], ['key', 'chest', 0, 1.42, -1.2],
];
for (const [s, k] of [[-1, 'L'], [1, 'R']]) JOINTS.push(['arm' + k, 'chest', s * 0.9, 1.66, -0.02], ['fore' + k, 'arm' + k, s * 1.28, 1.24, 0], ['hand' + k, 'fore' + k, s * 1.36, 0.84, 0.14], ['leg' + k, 'hips', s * 0.36, 0.44, 0], ['foot' + k, 'leg' + k, s * 0.4, 0.17, 0.02], ['brow' + k, 'head', s * 0.26, 2.4, 0.8]);
const AT = Object.fromEntries(JOINTS.map((j) => [j[0], j.slice(2)])), NAMES = JOINTS.map((j) => j[0]);

// ---------- the parts every look shares, cut once and kept
const cache = {}, once = (k, fn) => (cache[k] ??= fn());
const bodyGeo = () => once('body', () => K.sculpt([
  { t: 'ball', p: [0, 0.92, 0.06], r: [0.76, 0.6, 0.66], joint: 'hips', k: 0.2 },
  { t: 'ball', p: [0, 1.5, -0.1], r: [1.0, 0.56, 0.64], joint: 'chest', k: 0.3 },
  { t: 'ball', p: [0.86, 1.68, -0.06], r: [0.44, 0.42, 0.42], joint: 'armR', k: 0.2 },
  { t: 'limb', a: [0.92, 1.62, -0.02], b: [1.28, 1.24, 0], r: [0.34, 0.24], joint: 'armR', k: 0.1 },
  { t: 'limb', a: [1.28, 1.24, 0], b: [1.36, 0.82, 0.14], r: [0.24, 0.27], joint: 'foreR', k: 0.06 },
  { t: 'ball', p: [0, 2.09, 0.32], r: [0.62, 0.48, 0.52], joint: 'head', k: 0.16 },
  { t: 'ball', p: [0, 1.93, 0.58], r: [0.54, 0.17, 0.32], joint: 'head', k: 0.14 },
  { t: 'ball', p: [0.25, 2.36, 0.62], r: [0.26, 0.1, 0.16], rot: [0, 0.3, 0.12], joint: 'head', k: 0.1 },
], { res: 20, mirror: true, joints: NAMES }));
const jawGeo = () => once('jaw', () => K.sculpt([
  { t: 'box', p: [0, 1.65, 0.52], s: [1.26, 0.4, 0.84], round: 0.18, k: 0.05 },
  { t: 'ball', p: [0, 1.6, 0.86], r: [0.42, 0.2, 0.19], k: 0.14 },
  { t: 'ball', p: [0.52, 1.68, 0.5], r: [0.2, 0.22, 0.3], k: 0.12 },
  { t: 'box', p: [0, 1.88, 0.52], s: [0.98, 0.3, 0.7], round: 0.12, cut: true, k: 0.05 },
], { res: 12, mirror: true }));
const handGeo = () => once('hand', () => K.sculpt([ // a right hand: wrist at 0, fingers down, thumb on the inside
  { t: 'limb', a: [0, 0.02, 0], b: [0, -0.2, 0.02], r: [0.2, 0.27], k: 0.06 },
  { t: 'box', p: [0.01, -0.34, 0.02], s: [0.64, 0.42, 0.44], round: 0.2, k: 0.12 },
  ...[-0.22, 0.01, 0.24].map((x, i) => ({ t: 'path', pts: [[x, -0.46, 0.1, 0.12], [x * 1.04, -0.62, 0.17, 0.125], [x * 1.0, -0.7, 0.03, 0.115], [x * 0.95, -0.62, -0.09, 0.1]].map((q) => [q[0], q[1] + (i === 1 ? -0.015 : 0.01), q[2], q[3]]), k: 0.045 })),
  { t: 'path', pts: [[-0.24, -0.2, 0.12, 0.13], [-0.32, -0.36, 0.28, 0.125], [-0.24, -0.5, 0.36, 0.11]], k: 0.07 },
], { res: 10 }));

// ---------- pictures
const texOf = (key, fn) => (cache[key] ??= fn());
const RECT = { cx: 0, cy: 0.98, w: 1.5, h: 1.2 };
const bellyTex = (o) => texOf('belly' + o.belly + o.color, () => K.paint(320, 256, (g, w, h) => {
  g.fillStyle = o.color; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.scale(w / RECT.w, -h / RECT.h); g.lineCap = g.lineJoin = 'round';
  const cream = '#ffeecb', iron = '#aab6c8', cy = -0.05;
  const shape = (k) => { g.beginPath(); g.ellipse(0, cy - 0.03, 0.56 * k, 0.5 * k, 0, 0, TAU); };
  shape(1.09); g.fillStyle = lerpC(o.color, '#1c0a3c', 0.5); g.fill(); shape(1); g.fillStyle = o.belly === 'panel' ? iron : cream; g.fill(); g.save(); g.clip();
  if (o.belly === 'royal') { // sun rays round the button
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, d = TAU / 56; K.poly(g, [[Math.cos(a - d) * 0.29, cy + Math.sin(a - d) * 0.29], [Math.cos(a) * 0.47, cy + Math.sin(a) * 0.45], [Math.cos(a + d) * 0.29, cy + Math.sin(a + d) * 0.29]], '#f2a93b'); }
  } else if (o.belly === 'warpaint') {
    for (const y of [0.27, -0.32]) { const p = []; for (let i = 0; i <= 10; i++) p.push([-0.6 + i * 0.12, cy + y + (i % 2 ? 0.05 : -0.05)]); K.line(g, p, '#d9482f', 0.06); }
    for (const s of [-1, 1]) for (const y of [-0.1, 0.02, 0.14]) K.line(g, [[s * 0.33, cy + y], [s * 0.46, cy + y + 0.03]], '#d9482f', 0.05);
  } else {
    g.strokeStyle = '#6b7690'; g.lineWidth = 0.02; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, 1); g.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.13; K.oval(g, Math.cos(a) * 0.48, cy - 0.03 + Math.sin(a) * 0.425, 0.025, 0.025, '#5d6883'); }
    for (const s of [-1, 1]) for (const y of [-0.08, 0, 0.08]) K.line(g, [[s * 0.3, cy + y], [s * 0.4, cy + y]], '#4a5470', 0.03);
  }
  g.restore();
}));
const INK = '#1b1230';
// both eyes in one picture. mode: calm, angry, fury, shut, dizzy, ouch
const eyeTex = (mode, lid) => texOf('eye' + mode + lid, () => K.paint(256, 128, (g) => {
  for (const s of [-1, 1]) {
    g.save(); g.beginPath(); g.rect(s < 0 ? 0 : 128, 0, 128, 128); g.clip(); g.translate(s < 0 ? 64 : 192, 64); g.scale(62, -62); g.lineCap = g.lineJoin = 'round';
    if (mode === 'shut') K.line(g, [[-0.62, 0], [0, -0.45, 0.62, 0]], INK, 0.2);
    else if (mode === 'ouch') K.line(g, [[s * 0.55, 0.42], [-s * 0.4, 0], [s * 0.55, -0.42]], INK, 0.22);
    else if (mode === 'dizzy') { K.oval(g, 0, 0, 0.78, 0.92, '#ffffff'); K.eye(g, { s, mode: 4, w: 0.6, iris: INK }); }
    else {
      g.beginPath(); g.ellipse(0, 0, 0.78, 0.94, 0, 0, TAU); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(-1, -1, 2, 2);
      const k = mode === 'fury' ? 0.62 : 1, x = -s * 0.14, y = mode === 'calm' ? -0.16 : -0.1;
      K.oval(g, x, y, 0.46 * k, 0.6 * k, '#f2a52b'); K.oval(g, x, y, 0.32 * k, 0.45 * k, INK); K.oval(g, x + 0.13 * k, y + 0.22 * k, 0.14, 0.15, '#ffffff');
      const a = mode === 'calm' ? 0.36 : mode === 'angry' ? 0.42 : 0.72, sl = mode === 'calm' ? 0.02 : mode === 'angry' ? 0.3 : 0.2; // lid: outer edge high, inner edge low
      K.poly(g, [[-1.2, 1.3], [1.2, 1.3], [1.2, a + s * sl], [-1.2, a - s * sl]], lid); K.line(g, [[-1.2, a - s * sl], [1.2, a + s * sl]], INK, 0.09);
    }
    g.restore();
  }
}));

// ---------- crown wall: a solid ring whose top edge rises into points. phase bends one point, then snaps one off
function crownWall(phase) {
  const N = 5, prof = [[0, 0.02], [1, 0.02], [1, 0.5], [1, 0.97], [0, 0.97], [0, 0.45]];
  return K.crease(K.skinGrid(30, 6, (u, v) => {
    const a = u * TAU, x = u * N, i = Math.round(x) % N, d = Math.abs(x - Math.round(x)) * 2; // point 0 is at the front
    let tip = 0.44 * Math.pow(1 - d, 1.25); if (phase > 2 && i === 1) tip = 0.13 + 0.05 * Math.sin(u * 90); const top = 0.2 + tip;
    const q = prof[Math.round(v * 6) % 6], y = q[1] * top, th = mix(0.055, 0.035, y / 0.6), fl = 0.4 + 0.13 * Math.pow(y / 0.62, 1.4);
    let r = fl - (1 - q[0]) * th; if (phase > 1 && i === 4) r += 0.2 * Math.pow(Math.max(0, y - 0.2) / 0.44, 1.5); if (phase > 1) r -= 0.05 * Math.exp(-(((u - 0.12) / 0.05) ** 2));
    return V3(Math.sin(a) * r, y, Math.cos(a) * r);
  }), 50);
}

function build(opts) {
  const o = resolve(opts), M = new K.Model('boss'), P = o.phase; for (const [n, p, ...a] of JOINTS) M.joint(n, p, p ? a.map((v, i) => v - AT[p][i]) : a);
  const dark = lerpC(o.color, '#1c0a3c', 0.52), light = lerpC(o.color, '#ffffff', 0.3), HORN = '#fff0d2', GOLD = '#ffc928', IRON = '#9fb0c8', DKIRON = '#5c6a86', STONE = '#969db3', BRASS = '#e8a63c', INKC = '#2c1640';
  // Everything rides on the skeleton as one mesh per surface finish. put(finish, geo, joint, colour, { p, r, s, local })
  const bins = {}, put = (fin, geo, joint, color, { local = false, weights = null, ...at } = {}) => {
    let g = geo.clone(); if (at.p || at.r || at.s) g = K.place(g, at); if (local) g.translate(...AT[joint]);
    if (color) K.tint(g, () => color); const n = g.attributes.position.count, si = [], sw = [];
    for (let i = 0; i < n; i++) { const w = weights ? weights(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : [[joint, 1]]; for (let c = 0; c < 4; c++) { si.push(w[c] ? NAMES.indexOf(w[c][0]) : 0); sw.push(w[c] ? w[c][1] : 0); } }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); (bins[fin] ??= []).push(g); return g;
  };
  const both = (fn) => M.each(fn), side = (g, s) => (s > 0 ? g : K.mirrorX(g));

  // ---- body: one skin from fists to brow, belly painted on
  const body = bodyGeo(), painted = K.projectFront(body.clone(), { ...RECT, back: -9 });
  { const p = painted.attributes.position, n = painted.attributes.normal, uv = painted.attributes.uv; for (let i = 0; i < p.count; i++) if (n.getZ(i) < 0.02) uv.setY(i, p.getY(i) > 1.5 ? 0.996 : 0.004); }
  K.tint(painted, (x, y, z, nx, ny) => { let k = mix(0.7, 1, sstep(0.3, 0.95, y)); if (Math.abs(x) > 0.98) k = mix(0.62, 1, sstep(0.75, 1.45, y)); if (y > 1.75 && Math.abs(x) < 0.7) k *= mix(0.8, 1.06, sstep(1.85, 2.1, y)); else if (y > 1.35) k *= mix(0.84, 1, sstep(0.25, 0.9, z + Math.abs(x) * 0.8)); return [k, k * 0.98, Math.min(1.05, k + 0.03)]; });
  M.skin(painted, K.mat('#ffffff', { map: bellyTex(o), finish: 'skin' }), NAMES);

  // ---- legs and shoes: tiny, dark, a little too fancy
  both((s, k) => {
    put('satin', K.shadeBelow(K.loft([[0.14, 0.17, 0.17, 0.02], [0.3, 0.2, 0.2, 0.01], [0.5, 0.25, 0.25, 0]], { seg: 8, rings: 2 }), 0.1, 0.6, 0.6), 'leg' + k, o.color, { p: [s * 0.38, 0, 0] });
    put('satin', K.loft([[0.035, 0.2, 0.3, 0.12, 2.3], [0.1, 0.215, 0.32, 0.13, 2.3], [0.19, 0.195, 0.27, 0.1], [0.26, 0.165, 0.17, 0.02], [0.3, 0.16, 0.16, 0]], { seg: 10, rings: 4 }), 'foot' + k, INKC, { p: [s * 0.4, 0, 0], r: [0, s * 0.22, 0] });
    put('satin', K.loft([[0, 0.205, 0.315, 0.13, 2.4], [0.02, 0.222, 0.335, 0.13, 2.4], [0.055, 0.22, 0.332, 0.13, 2.4]], { seg: 10, rings: 2 }), 'foot' + k, lerpC(INKC, '#ffffff', 0.22), { p: [s * 0.4, 0, 0], r: [0, s * 0.22, 0] });
  });

  // ---- jaw: a nutcracker's drawer, too big for the head
  const iron = o.jaw === 'iron'; put(iron ? 'iron' : 'satin', K.tint(jawGeo().clone(), (x, y) => { const c = new THREE.Color(iron ? IRON : o.color), k = mix(0.72, 1.1, sstep(1.42, 1.78, y)); return [c.r * k, c.g * k, c.b * k]; }), 'jaw');
  if (iron) both((s) => { put('metal', K.place(K.lathe([[0.19, 0], [0.19, 0.06], [0.13, 0.1], [0, 0.11]], { seg: 12, smoothing: 1 }), { r: [0, 0, -s * Math.PI / 2], p: [s * 0.66, 1.78, 0.3] }), 'jaw', BRASS); for (const x of [0.16, 0.42]) put('metal', K.ball(0.045, 0.045, 0.03, 6), 'jaw', BRASS, { p: [s * x, 1.62, 1.045 - x * x * 0.55], r: [0, s * x, 0] }); });
  put('satin', new THREE.BoxGeometry(0.94, 0.05, 0.64), 'jaw', '#4a0f2c', { p: [0, 1.755, 0.52] });
  put('satin', K.ball(0.26, 0.07, 0.26, 8), 'jaw', '#f0667a', { p: [0, 1.775, 0.6] });
  put('satin', K.ball(0.44, 0.085, 0.36, 9), 'head', '#4a0f2c', { p: [0, 1.82, 0.46] });
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.165; if (!(P > 2 && i === 1)) put('satin', K.loft([[-0.09, 0.075, 0.045, 0, 4], [0.05, 0.072, 0.042, 0, 4], [0.09, 0.05, 0.025, 0, 3]], { seg: 8, rings: 2 }), 'jaw', '#fff6e0', { p: [x, 1.86, 0.895 - x * x * 0.45], r: [0.05, x * 0.8, 0] }); }
  both((s, k) => put('satin', K.tube([V3(s * 0.47, 1.74, 0.76), V3(s * 0.52, 1.9, 0.84), V3(s * 0.57, 2.0, 0.83), V3(s * 0.58, P > 1 && s > 0 ? 2.02 : 2.1, 0.79)], (v) => 0.095 * (P > 1 && s > 0 ? 1 - v * 0.45 : Math.sqrt(1 - v * v * 0.97)), (v) => 0.09 * (P > 1 && s > 0 ? 1 - v * 0.45 : Math.sqrt(1 - v * v * 0.97)), { seg: 7, rings: 5, up: V3(0, 0, 1) }), 'jaw', HORN));

  // ---- face
  put('satin', K.lumpy(K.ball(0.2, 0.12, 0.13, 10), (v) => { v.y -= v.x * v.x * 0.8; }), 'head', lerpC(o.color, '#ff7f9c', 0.55), { p: [0, 2.0, 0.93] });
  both((s, k) => put('satin', K.tube([V3(-s * 0.2, -0.075, 0.075), V3(-s * 0.04, 0.0, 0.07), V3(s * 0.15, 0.05, 0.0), V3(s * 0.32, 0.16, -0.14)], (v) => 0.085 * Math.min(1, 0.45 + v * 4) * Math.sqrt(Math.max(0.03, 1 - Math.pow(v, 3))) * (0.75 + 0.5 * Math.sin(v * 3)), (v) => 0.065 * Math.min(1, 0.45 + v * 4) * Math.sqrt(Math.max(0.03, 1 - Math.pow(v, 3))), { seg: 6, rings: 7 }), 'brow' + k, INKC, { local: true }));
  const eyes = []; both((s) => { const d = K.decal(body, { from: [s * 0.225, 2.205, 2], w: 0.38, h: 0.42, nx: 5, ny: 5, lift: 0.007 }), uv = d.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (s > 0 ? 0.5 : 0)); eyes.push(d); });
  const calm = ['calm', 'angry', 'fury'][P - 1], lid = lerpC(o.color, '#1c0a3c', 0.6), maps = { base: eyeTex(calm, lid), angry: eyeTex(P > 2 ? 'fury' : 'angry', lid), shut: eyeTex('shut', lid), dizzy: eyeTex('dizzy', lid), ouch: eyeTex('ouch', lid) };
  eyes.forEach((e) => put('eyes', e, 'head'));

  // the tuft nobody is meant to see: only shows when the crown comes off
  for (const [x, h, z] of [[-0.13, 0.24, 0.02], [0.02, 0.33, 0.04], [0.15, 0.22, 0]]) put('satin', K.tube([V3(0, -0.06, 0), V3(x * 0.4, h * 0.5, z), V3(x, h, z * 2 + 0.05)], (v) => 0.075 * (1 - v * 0.85), (v) => 0.075 * (1 - v * 0.85), { seg: 5, rings: 3, up: V3(0, 0, 1) }), 'head', INKC, { p: [0, 2.53, 0.26] });

  // ---- weak spot: the belly button, a real push button
  const wz = 0.7; put('metal', K.lathe([[0.17, -0.05], [0.235, -0.03], [0.25, 0.02], [0.225, 0.06], [0.18, 0.055], [0.175, 0]], { seg: 14, smoothing: 1 }), 'hips', o.back === 'engine' ? BRASS : GOLD, { p: [0, 0.93, wz], r: [Math.PI / 2, 0, 0] });
  put('button', K.lathe([[0.165, -0.26], [0.165, 0.05], [0.15, 0.1], [0.09, 0.135], [0, 0.145]], { seg: 14, smoothing: 1 }), 'weak', null, { p: [0, 0.93, wz], r: [Math.PI / 2, 0, 0] });
  const halo = new THREE.CircleGeometry(0.62, 20); put('halo', halo, 'weak', null, { p: [0, 0.93, wz + 0.05] });

  // ---- horns
  both((s, k) => {
    const snapped = P > 2 && s > 0;
    if (o.horns === 'bull') {
      const pts = [V3(0.45, 2.26, 0.2), V3(0.76, 2.29, 0.16), V3(1.06, 2.44, 0.14), V3(1.17, 2.72, 0.2), V3(1.08, 2.98, 0.32)], cut = snapped ? 0.72 : 1;
      const g = K.tube(snapped ? pts.slice(0, 4) : pts, (v) => 0.175 * Math.sqrt(1 - Math.pow(v * cut, 1.6) * 0.985), (v) => 0.17 * Math.sqrt(1 - Math.pow(v * cut, 1.6) * 0.985), { seg: 8, rings: 8, up: V3(0, 0, 1) });
      put('satin', side(K.tint(g, (x, y) => { const A = new THREE.Color('#c98a4e'), B = new THREE.Color(HORN), t = sstep(0.6, 1.05, x + Math.max(0, y - 2.4) * 0.8); return [mix(A.r, B.r, t), mix(A.g, B.g, t), mix(A.b, B.b, t)]; }), s), 'head');
      put('satin', K.ring(0, 0.19, 0.185, 0.055, 0.055, { seg: 4, rings: 10 }), 'head', dark, { p: [s * 0.59, 2.265, 0.18], r: [0, 0, -s * 1.38] });
    } else if (o.horns === 'ram') {
      const pts = [V3(0.4, 2.42, 0.14)], n = snapped ? 6 : 10; for (let i = 0; i <= n; i++) { const a = (125 - i * 37) * Math.PI / 180, q = 0.3 - i * 0.014; pts.push(V3(0.84 + Math.cos(a) * q + i * 0.008, 2.36 + Math.sin(a) * q, 0.12 + i * 0.032)); }
      const th = (v) => 0.165 * (1 - Math.pow(v, 1.5) * (snapped ? 0.3 : 0.85)) * (1 + 0.1 * Math.cos(v * (snapped ? 8 : 12) * TAU));
      put('satin', side(K.tint(K.tube(pts, th, th, { seg: 8, rings: snapped ? 17 : 25, up: V3(0, 0, 1) }), (x, y, z) => { const A = new THREE.Color('#b98a52'), B = new THREE.Color('#f4dfb4'), t = sstep(0.12, 0.36, z); return [mix(A.r, B.r, t), mix(A.g, B.g, t), mix(A.b, B.b, t)]; }), s), 'head');
    } else if (o.horns === 'pipes') { // chimney horns
      const pts = [V3(0.45, 2.24, 0.2), V3(0.8, 2.25, 0.16), V3(0.98, 2.42, 0.14), V3(1.0, snapped ? 2.55 : 2.72, 0.14)], top = pts[3];
      put('iron', side(K.tube(pts, 0.13, 0.13, { seg: 10, rings: 7, up: V3(0, 0, 1) }), s), 'head', DKIRON);
      put('metal', K.lathe([[0.14, -0.08], [0.2, -0.06], [0.21, 0.02], [0.24, 0.12], [0.19, 0.13], [0.12, 0.02], [0, 0.01]], { seg: 12, smoothing: 1 }), 'head', BRASS, { p: [s * top.x, top.y, top.z], r: [0, 0, snapped ? 0.35 : 0] });
      put('metal', K.lathe([[0.2, 0], [0.24, 0.03], [0.24, 0.1], [0.15, 0.13]], { seg: 6, smoothing: 1 }), 'head', BRASS, { p: [s * 0.55, 2.245, 0.19], r: [0, 0, -s * Math.PI / 2] });
    }
  });

  // ---- head piece
  const cr = (fin, g, c, at) => put(fin, g, 'crown', c, { local: true, ...at });
  if (o.head === 'crown') {
    cr('metal', crownWall(P), GOLD); for (const [y, r, w] of [[0.04, 0.405, 0.055]]) cr('metal', K.ring(y, r, r, w, w, { seg: 5, rings: 16 }), GOLD);
    cr('cloth', K.loft([[0.06, 0.3, 0.3], [0.2, 0.31, 0.31], [0.34, 0.27, 0.27], [0.4, 0.1, 0.1]], { seg: 14, rings: 3 }), o.cape);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, gone = P > 2 && i === 1, bent = P > 1 && i === 4 ? 0.2 : 0; if (!gone) cr('metal', knob(0.075), GOLD, { p: [Math.sin(a) * (0.515 + bent), 0.665, Math.cos(a) * (0.515 + bent)] }); cr('gloss', gem(i ? 0.06 : 0.09, i ? 0.065 : 0.12, 0.05, i ? 6 : 8), i ? '#39c6e8' : '#ff3f6a', { p: [Math.sin(a) * 0.45, i ? 0.27 : 0.3, Math.cos(a) * 0.45], r: [0, a, 0] }); }
  } else if (o.head === 'stones') {
    cr('satin', K.ring(0.07, 0.42, 0.42, 0.09, 0.08, { seg: 6, rings: 20, wob: 0.012 }), '#a8713c');
    [0.5, 0.36, 0.44, 0.44, 0.36].forEach((h, i) => { const a = (i / 5) * TAU, fall = P > 1 && i === 1 ? 0.5 : 0, sn = P > 2 && (i === 4 || !i) ? (i ? 0.5 : 0.72) : 1, w = i ? 0.19 : 0.24; const g = K.extrude([[-w, 0], [w, 0], [w * 1.05, h * 0.5 * sn], ...(sn < 1 ? [[w * 0.2, h * 0.4], [-w * 0.4, h * 0.62], [-w, h * 0.5]] : [[w * 0.62, h * 0.95], [-w * 0.1, h * 1.12], [-w * 0.95, h * 0.62]])], 0.16, { bevel: 0.035, bevelSeg: 1 }); cr('matte', K.shadeBelow(g, 0, 0.4, 0.72), i % 2 ? STONE : lerpC(STONE, '#ffffff', 0.2), { p: [Math.sin(a) * (0.37 + fall * 0.12), 0.08, Math.cos(a) * (0.37 + fall * 0.12)], r: [0, a, fall * 0.8] }); });
    cr('gloss', gem(0.1, 0.13, 0.07, 7), '#ff8a2a', { p: [0, P > 2 ? 0.24 : 0.33, 0.45], r: [0, 0, P > 2 ? 0.4 : 0] });
  } else if (o.head === 'cog') {
    const pts = []; for (let i = 0; i < 9; i++) for (const [d, r] of [[-0.3, 0.42], [-0.19, 0.56], [0.19, 0.56], [0.3, 0.42]]) { const a = ((i + d) / 9) * TAU, q = P > 2 && i === 1 ? 0.42 : P > 1 && i === 8 ? Math.min(r, 0.48) : r; pts.push([Math.sin(a) * q, Math.cos(a) * q]); }
    cr('metal', K.extrude(pts, 0.2, { bevel: 0.03, bevelSeg: 1 }), BRASS, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] });
    cr('iron', K.lathe([[0.42, 0], [0.42, 0.1, 1], [0.36, 0.1], [0.36, 0.34, 1], [0.34, 0.38], [0.22, 0.43], [0.17, 0.44]], { seg: 16, smoothing: 1 }), IRON);
    cr('gloss', K.lathe([[0.14, 0.42], [0.17, 0.5], [0.17, 0.6], [0.11, 0.71], [0, 0.74]], { seg: 10, smoothing: 1 }), P > 2 ? '#ff4a3a' : '#ffd84a'); if (P < 3) for (const y of [0.55]) cr('metal', K.ring(y, 0.185, 0.185, 0.018, 0.018, { seg: 4, rings: 12 }), BRASS);
  }

  // ---- hands
  both((s, k) => {
    const h = (fin, g, c, at) => put(fin, side(g, s), 'hand' + k, c, { local: true, ...at });
    if (o.hands === 'stone') {
      const rock = (w, hh, d, tp, p, r, c) => h('matte', K.shadeBelow(K.place(K.crease(K.lumpy(K.rbox(w, hh, d, 0.09, 1), (v) => { const q = 1 + tp * (v.y / hh); v.x *= q; v.z *= q; }), 35), { p, r }), -0.75, -0.05, 0.66), c);
      rock(0.72, 0.3, 0.66, -0.12, [0, 0.06, 0], [0, 0.12, 0.04], lerpC(STONE, '#ffffff', 0.24)); rock(0.86, 0.46, 0.7, 0.1, [0, -0.33, 0.02], [0, 0, 0], STONE);
      for (const x of [-0.27, 0, 0.27]) rock(0.26, 0.3, 0.52, 0.08, [x, -0.6, 0.12], [0, 0, 0], lerpC(STONE, '#ffffff', 0.24)); rock(0.22, 0.36, 0.26, 0.1, [-0.46, -0.36, 0.26], [0.35, 0, 0.2], lerpC(STONE, '#ffffff', 0.12));
      h('satin', K.ring(-0.1, 0.4, 0.37, 0.055, 0.055, { seg: 6, rings: 14 }), '#a8713c');
    } else if (o.hands === 'iron') {
      h('metal', K.lathe([[0.2, 0.22], [0.35, 0.22], [0.38, 0.16], [0.38, 0.0], [0.34, -0.08], [0.24, -0.1]].reverse(), { seg: 13, smoothing: 1 }), BRASS);
      h('iron', K.shadeBelow(K.rbox(0.78, 0.44, 0.64, 0.14, 1), -0.3, 0.2, 0.75), IRON, { p: [0, -0.3, 0.02] });
      for (const x of [-0.24, 0, 0.24]) h('iron', K.rbox(0.235, 0.3, 0.42, 0.08, 1), DKIRON, { p: [x, -0.6, 0.08] }); h('iron', K.rbox(0.2, 0.36, 0.24, 0.08, 1), DKIRON, { p: [-s * 0.4, -0.36, 0.24], r: [0.35, 0, s * 0.2] });
      for (const x of [-0.24, 0, 0.24]) h('metal', K.ball(0.05, 0.05, 0.03, 6), BRASS, { p: [x, -0.24, 0.34] });
    } else {
      h('satin', K.shadeBelow(handGeo().clone(), -0.8, -0.1, 0.72), lerpC(o.color, '#1c0a3c', 0.12));
      h('metal', K.lathe([[0.2, 0.25], [0.34, 0.27], [0.365, 0.2], [0.325, 0.12], [0.325, 0.02], [0.35, -0.06], [0.2, -0.1]].reverse(), { seg: 12, smoothing: 1 }), GOLD);
      if (s > 0) { h('metal', K.ring(0, 0.135, 0.145, 0.03, 0.035, { seg: 4, rings: 10 }), GOLD, { p: [0.01, -0.58, 0.14], r: [0.3, 0, 0] }); h('gloss', gem(0.085, 0.085, 0.07), '#39e08a', { p: [0.01, -0.54, 0.3] }); }
    }
  });

  // ---- back
  if (o.back === 'cape') {
    const wrap = (y) => { const t = clamp((1.8 - y) / 1.55, 0, 1); return { w: mix(0.86, 1.42, Math.pow(t, 0.8)), z: mix(-0.79, -1.12, Math.pow(t, 0.8)), d: mix(0.5, 0.75, t), f: 0.08 * t }; };
    const sheet = K.skinGrid(28, 4, (u, v) => { const y = mix(0.27, 1.95, v), W = wrap(y), out = u < 0.5, q = out ? u * 2 : 2 - u * 2, a = (q - 0.5) * 2, bulge = Math.cos(a * 1.35); const th = (v < 0.01 || v > 0.99 ? 0.02 : 1) * (out ? -0.022 : 0.022) * Math.sin(Math.PI * clamp(q, 0.02, 0.98)); return V3(a * W.w, y + (1 - Math.abs(Math.cos(a * 8))) * 0.05 * (1 - v), W.z + (1 - bulge) * W.d + th + Math.cos(a * 15) * W.f); });
    const w4 = (x, y) => { const t = sstep(1.35, 1.05, y), q = sstep(0.85, 0.55, y); return [['cape1', 1 - t], ['cape2', t * (1 - q)], ['cape3', t * q]]; };
    const A = new THREE.Color(o.cape), B = new THREE.Color(lerpC(o.cape, '#3a0620', 0.4)); put('cloth', K.tint(sheet, (x, y, z, nx, ny, nz) => { const t = sstep(0.3, 1.7, y); return [mix(B.r, A.r, t), mix(B.g, A.g, t), mix(B.b, A.b, t)]; }), 'cape1', null, { weights: w4 });
    const hem = []; for (let i = 0; i <= 18; i++) { const a = (i / 18 - 0.5) * 2, W = wrap(0.27); hem.push(V3(a * W.w, 0.27 + (1 - Math.abs(Math.cos(a * 8))) * 0.05, W.z + (1 - Math.cos(a * 1.35)) * W.d + Math.cos(a * 15) * W.f)); } put('cloth', K.tube(hem, 0.075, 0.085, { seg: 4, rings: 18 }), 'cape3', '#fff4e2', { weights: w4 });
    const fur = [[0.42, 1.93, 0.22], [0.76, 2.09, -0.02], [0.72, 2.12, -0.42], [0.4, 2.08, -0.68], [0, 2.06, -0.79]], line = [...fur.map((q) => V3(-q[0], q[1], q[2])), ...fur.slice(0, -1).reverse().map((q) => V3(...q))];
    put('cloth', K.tube(line, (v) => 0.19 * (1 + 0.06 * Math.sin(v * 60)), 0.14, { seg: 6, rings: 18, up: V3(0, 0.6, -1).normalize() }), 'chest', '#fff4e2');
    const c3 = new THREE.CatmullRomCurve3(line, false, 'centripetal'); for (let i = 0; i < 6; i++) { const p = c3.getPoint(0.2 + i * 0.12), q = V3(p.x * 0.7, 0.25, p.z + 0.1).normalize(); p.addScaledVector(q, 0.15); put('cloth', K.ball(0.045, 0.075, 0.045, 4), 'chest', INKC, { p }); }
    both((s, k) => { // epaulettes, as on a toy soldier
      const at = { p: [s * 0.99, 1.85, -0.04], r: [0.04, 0, -s * 0.52] };
      put('cloth', K.loft([[0.1, 0.4, 0.38], [0.2, 0.33, 0.31], [0.27, 0.19, 0.18], [0.29, 0.04, 0.04]], { seg: 12, rings: 3 }), 'arm' + k, o.cape, at);
      put('metal', K.skinGrid(32, 3, (u, v) => { const a = u * TAU, w = [0, 0.75, 1, 0.75][Math.round(u * 32) % 4], q = [[0.37, 0.15], [0.43, 0.17], [0.49, -0.02 - 0.1 * w], [0.41, 0.02]][Math.round(v * 3)]; return V3(Math.sin(a) * q[0], q[1], Math.cos(a) * q[0] * 0.95); }), 'arm' + k, GOLD, at);
      put('metal', knob(0.07), 'arm' + k, GOLD, { p: [s * (0.99 + 0.145), 1.85 + 0.25, -0.04] });
    });
    const hi = K.skinGrid(24, 4, (u, v1) => { const v = [0, 0.5, 0.93, 0.935, 1][Math.round(v1 * 4)]; const out = u < 0.5, q = out ? u * 2 : 2 - u * 2, a = (q - 0.5) * 2.5, h = 0.8 * Math.pow(Math.max(0.05, Math.cos(a * 0.98)), 0.55), r = 0.7 + 0.42 * v, e = (out ? 0.03 : -0.03) * (v1 > 0.99 ? 0.02 : 1) * Math.sin(Math.PI * clamp(q, 0.03, 0.97)); return V3(Math.sin(a) * (r + e), 1.98 + v * h, -Math.cos(a) * (r * 0.72 + e) - 0.12); });
    const C = [o.cape, lerpC(o.cape, '#3a0620', 0.45), '#ffc928'].map((c) => new THREE.Color(c)); hi.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: hi.attributes.position.count }, (_, n) => { const c = n >= 75 ? C[2] : n % 25 <= 12 ? C[0] : C[1]; return [c.r, c.g, c.b]; }).flat(), 3)); put('cloth', hi, 'chest');
  } else if (o.back === 'rocks') {
    const slab = (w, h, d) => K.crease(K.loft([[-0.14, w, d, 0, 2.6], [h * 0.4, w * 0.95, d * 0.95, 0, 2.6], [h * 0.8, w * 0.55, d * 0.6, -d * 0.2, 2.4], [h, w * 0.12, d * 0.2, -d * 0.4]], { seg: 6, rings: 3 }), 20);
    [[2.0, -0.42, 0.46, -0.45, 0.24], [1.62, -0.66, 0.62, -0.95, 0.32], [1.15, -0.68, 0.5, -1.35, 0.26], [0.8, -0.56, 0.32, -1.8, 0.18]].forEach(([y, z, h, r, w], i) => put('matte', K.shadeBelow(slab(w, h, w * 0.8), -0.1, h * 0.7, 0.7), i > 1 ? 'hips' : 'chest', i % 2 ? STONE : lerpC(STONE, '#ffffff', 0.2), { p: [0, y, z], r: [r, 0, 0] }));
    for (const [s, y, x, h] of [[-1, 1.42, 0.5, 0.3], [1, 1.42, 0.5, 0.3]]) put('matte', K.shadeBelow(slab(0.19, h, 0.16), -0.1, h * 0.7, 0.7), 'chest', STONE, { p: [s * x, y, -0.6], r: [-1.1, 0, -s * 0.45] });
    both((s, k) => {
      const at = { p: [s * 0.99, 1.83, -0.04], r: [0.04, 0, -s * 0.52] };
      put('matte', K.shadeBelow(K.crease(K.loft([[-0.03, 0.5, 0.48, 0, 2.4], [0.08, 0.52, 0.5, 0, 2.4], [0.23, 0.38, 0.36, 0, 2.3], [0.31, 0.2, 0.2, 0, 2]], { seg: 9, rings: 3 }), 24), -0.05, 0.2, 0.7), 'arm' + k, STONE, at);
      put('matte', K.crease(K.loft([[0.24, 0.17, 0.17], [0.42, 0.13, 0.13], [0.62, 0.02, 0.02]], { seg: 6, rings: 2 }), 20), 'arm' + k, lerpC(STONE, '#ffffff', 0.3), at);
    });
  } else if (o.back === 'engine') {
    put('iron', K.shadeBelow(K.place(K.lathe([[0.3, -0.42], [0.47, -0.36], [0.5, -0.26], [0.5, 0.26], [0.47, 0.36], [0.3, 0.42], [0, 0.44]], { seg: 18, smoothing: 1 }), { p: [0, 1.42, -0.78] }), 1.0, 1.5, 0.7), 'chest', IRON);
    for (const y of [1.17, 1.67]) put('metal', K.ring(y, 0.5, 0.5, 0.035, 0.05, { seg: 4, rings: 18, cz: -0.78 }), 'chest', BRASS);
    both((s) => { put('metal', K.lathe([[0.14, 0], [0.145, 0.05], [0.09, 0.08], [0, 0.085]], { seg: 6, smoothing: 1 }), 'chest', BRASS, { p: [s * 0.8, 1.68, 0.42], r: [1.25, 0, -s * 0.45] }); put('iron', K.tube([V3(s * 0.4, 1.0, -0.62), V3(s * 0.8, 1.35, -0.6), V3(s * 0.88, 1.95, -0.42), V3(s * 0.9, 2.13, -0.05), V3(s * 0.86, 1.9, 0.33), V3(s * 0.8, 1.66, 0.38)], 0.08, 0.045, { seg: 5, rings: 14, up: V3(s, 0.3, 0) }), 'chest', DKIRON); for (const y of [1.3, 1.42, 1.54]) put('gloss', new THREE.BoxGeometry(0.24, 0.06, 0.05), 'chest', '#ff7a2a', { p: [s * 0.31, y, -1.19], r: [0, Math.PI + s * -0.66, 0] }); });
    // wind-up key: spins on 'key' (its axis is Z)
    put('metal', K.place(K.lathe([[0.08, 0], [0.08, 0.34], [0, 0.35]], { seg: 8, smoothing: 1 }), { r: [-Math.PI / 2, 0, 0], p: [0, 0, 0.12] }), 'key', DKIRON, { local: true });
    both((s) => put('metal', K.ring(0, 0.22, 0.17, 0.07, 0.05, { seg: 6, rings: 14 }), 'key', BRASS, { local: true, p: [s * 0.24, 0, -0.24], r: [Math.PI / 2, 0, 0] }));
  }

  // ---- damage shared by every look: plasters
  if (P > 1) { const pl = (x, y, z, r) => { for (const q of [0.6, -0.6]) put('satin', new THREE.BoxGeometry(0.27, 0.09, 0.03), 'head', '#ffd9a8', { p: [x, y, z], r: [0, r, q] }); }; pl(0.55, 2.06, 0.66, 0.95); }
  // ---- stars for the dizzy spell
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, pos = [], T = []; for (let j = 0; j < 10; j++) { const b = (j / 10) * TAU, r = j % 2 ? 0.08 : 0.17; pos.push(Math.sin(b) * r, Math.cos(b) * r, 0); T.push(10, (j + 1) % 10, j, 11, j, (j + 1) % 10); } pos.push(0, 0, 0.06, 0, 0, -0.06); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(24).fill(0), 2)); g.setIndex(T); put('gloss', K.crease(g, 10), 'stars', '#ffe14d', { local: true, p: [Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86], r: [0, a, 0] }); }

  const btn = K.mat('#e23a3a', { finish: 'gloss', emissive: '#ffb52e', glow: 0, unique: true }), hm = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: texOf('halo', () => K.paint(64, 64, (g) => K.blob(g, 32, 32, 32, '#ffc850', 1))) });
  const mats = { satin: K.mat('#ffffff', { finish: 'satin' }), cloth: K.mat('#ffffff', { finish: 'cloth' }), metal: K.mat('#ffffff', { finish: 'metal' }), gloss: K.mat('#ffffff', { finish: 'gloss' }), matte: K.mat('#ffffff', { finish: 'matte' }), iron: K.mat('#ffffff', { finish: 'metal', env: 0.28, spec: 0.4 }), eyes: K.stickerMat(maps.base), button: btn, halo: hm }, mesh = {};
  for (const f in bins) mesh[f] = M.skin(K.merge(bins[f]), mats[f], NAMES, { name: f, shadow: f !== 'halo' && f !== 'eyes', receive: f !== 'eyes' });
  mesh.halo.renderOrder = 2; M.socket('weakPoint', 'weak', [0, 0, 0.15]); M.socket('headTop', 'crown', [0, 0.6, 0]); M.socket('mouth', 'jaw', [0, 0.05, 0.75]); both((s, k) => M.socket('palm' + k, 'hand' + k, [0, -0.4, 0]));
  M.root.userData.boss = { mesh, maps, btn, hm, phase: P, look: o }; M.root.scale.setScalar(o.n / BASE); return M.bake();
}

// ---------- movement
const keys = (t, l) => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t < l[i][0]) return mix(l[i - 1][1], l[i][1], K.ease((t - l[i - 1][0]) / (l[i][0] - l[i - 1][0]))); return l[l.length - 1][1]; };
const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V3(), _s = V3(), START = [0.05, 2.35, 0.55], LAND = [0.55, 0, 1.75];
// fists and shoes never sink into the floor: shoulders, elbows and legs give way instead
const TIPS = { hand: [[-0.3, -0.79, 0.22], [0.3, -0.79, 0.22], [-0.3, -0.79, -0.1], [0.3, -0.79, -0.1]], foot: [[-0.2, -0.17, 0.42], [0.2, -0.17, 0.42], [-0.2, -0.17, -0.18], [0.2, -0.17, -0.18]] }, _g = V3(), _i = new THREE.Matrix4(), _h = new THREE.Quaternion();
function ground(group, J) {
  group.updateMatrixWorld(true); _i.copy(group.matrixWorld).invert();
  for (const [tip, chain] of [['handL', ['armL', 'foreL']], ['handR', ['armR', 'foreR']], ['footL', ['legL']], ['footR', ['legR']]]) {
    let low = 0; for (const p of TIPS[tip.slice(0, 4)]) low = Math.min(low, _g.set(...p).applyMatrix4(J[tip].matrixWorld).applyMatrix4(_i).y); if (low > -0.002) continue;
    for (const c of chain) { J[c].parent.getWorldQuaternion(_h).invert(); _g.set(0, 1, 0).applyQuaternion(group.getWorldQuaternion(_q)).applyQuaternion(_h); J[c].position.addScaledVector(_g, -low / chain.length); }
  }
}
// the crown leaves the head, bounces once and settles on its rim like a dropped coin. T seconds after it slips
function fallCrown(group, J, T) {
  const f = 0.55, h = 0.4; let y, k = clamp(T / (f + h), 0, 1); const tilt = T < f + h ? 0.9 * Math.sin(Math.min(1, T / f) * 1.4) : 0.62 * Math.exp(-(T - f - h) * 1.7), a = T * 9 + Math.max(0, T - f - h) * 7;
  if (T < f) y = START[1] + 1.1 * T - (START[1] + 1.1 * f) / (f * f) * T * T; else if (T < f + h) { const q = (T - f) / h; y = 4 * 0.45 * q * (1 - q); } else y = 0;
  _q.setFromEuler(_e.set(Math.cos(a) * tilt, 0, Math.sin(a) * tilt)); _p.set(mix(START[0], LAND[0], k), Math.max(0, y) + 0.46 * Math.sin(Math.abs(tilt)) * (T < f ? T / f : 1), mix(START[2], LAND[2], k)); _t.compose(_p, _q, _s.set(1, 1, 1));
  J.head.updateWorldMatrix(true, false); _m.copy(J.head.matrixWorld).invert().multiply(group.matrixWorld).multiply(_t); _m.decompose(J.crown.position, J.crown.quaternion, J.crown.scale);
}
function animate(group, t, { anim = 'idle' } = {}) {
  const J = group.userData.model.rest(), B = group.userData.boss, P = B.phase, s = Math.sin, W = K.wave; let eye = 'base', open = 0, pop = 0, stars = 0.0001;
  const add = (j, x = 0, y = 0, z = 0) => { J[j].rotation.x += x; J[j].rotation.y += y; J[j].rotation.z += z; }, arms = (x, z, e = 0) => { add('armL', x, 0, -z); add('armR', x, 0, z); add('foreL', e); add('foreR', e); }, squash = (k) => J.all.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
  const brows = (dy, dz) => { J.browL.position.y += dy; J.browR.position.y += dy; add('browL', 0, 0, -dz); add('browR', 0, 0, dz); }, capeK = (a, b, c) => { add('cape1', a); add('cape2', b); add('cape3', c); };
  // resting face of each phase: haughty (one brow up), angry, furious
  if (P === 1) { brows(0, -0.16); J.browR.position.y += 0.07; add('browR', 0, 0, 0.1); } else if (P === 2) brows(-0.03, 0.22); else { brows(0.0, 0.34); J.jaw.rotation.x = 0.1; }
  const br = W(t, 0.3), rage = (P - 1) * 0.5; capeK(0.03 * br, 0.05 * W(t, 0.3, -0.12), 0.07 * W(t, 0.3, -0.24)); J.key.rotation.z = t * 1.6;
  const breathe = (k) => { J.chest.scale.set(1 + 0.018 * k * br, 1 + 0.028 * k * br, 1 + 0.03 * k * br); J.crown.position.y += 0.018 * k * W(t, 0.3, -0.1); add('crown', 0.025 * k * W(t, 0.3, -0.15), 0, 0.03 * k * W(t, 0.15)); };
  if (anim === 'idle') {
    breathe(1 + rage); const u = t % 6, h = keys(u, [[3.2, 0], [3.6, 1], [4.8, 1], [5.3, 0]]); // now and then: chin up, eyes shut, hmph
    J.hips.position.y -= 0.012 * (1 - br); add('head', -0.05 + 0.03 * br - 0.16 * h, 0.12 * W(t, 1 / 6) * (1 - h), 0.05 * h); arms(0.04 * W(t, 0.3, -0.1) + 0.1, 0.05 * W(t, 0.3, -0.08) + 0.04 * h, -0.12); add('jaw', 0.03 + 0.03 * br + 0.1 * Math.max(0, W(u, 2)) * (u > 3.7 && u < 4.7 ? 1 : 0));
    brows(0.03 * h, 0); if ((h > 0.6 && P === 1) || t % 3.1 < 0.12) eye = 'shut';
  } else if (anim === 'walk') {
    const w = t * TAU / 1.1, S = s(w), C = Math.cos(w), foot = Math.abs(C), hit = Math.exp(-((w / Math.PI + 0.5) % 1) * 5);
    J.all.position.y = 0.05 * (1 - hit) * foot; squash(0.05 * hit); J.all.position.x = -S * 0.07; add('hips', 0.06, S * 0.1, S * 0.085); add('chest', 0.05, -S * 0.2, -S * 0.05); add('head', -0.05 + 0.07 * hit, S * 0.12, -S * 0.05); add('jaw', 0.12 * hit);
    for (const [k, q] of [['L', 1], ['R', -1]]) { const sw = q * C; add('leg' + k, sw * 0.6); add('foot' + k, -sw * 0.45); J['leg' + k].position.y += 0.11 * Math.max(0, -q * S); add('arm' + k, -sw * 0.55 + 0.05, 0, q * -0.06); add('fore' + k, -0.25 - 0.2 * Math.max(0, sw)); }
    J.crown.position.y += 0.07 * Math.sin(clamp(((w / Math.PI + 0.5) % 1) * 2, 0, 1) * Math.PI); add('crown', 0, 0, -S * 0.07); capeK(0.16 + 0.05 * hit, 0.12 + 0.08 * s(w * 2 - 0.8), 0.1 + 0.12 * s(w * 2 - 1.6)); if (t % 2.9 < 0.1) eye = 'shut';
  } else if (anim === 'roar') {
    const u = t % 3, inh = keys(u, [[0, 0], [0.65, 1], [0.8, 1], [0.95, 0]]), r = keys(u, [[0.78, 0], [0.95, 1], [2.1, 1], [2.6, 0]]), sh = r * s(t * 47) * 0.02; breathe(1 - r); squash(-0.05 * inh + 0.05 * r);
    J.chest.scale.multiplyScalar(1 + 0.08 * inh); add('hips', -0.14 * inh + 0.2 * r, 0, sh); add('chest', -0.12 * inh + 0.04 * r); add('head', -0.1 * inh - 0.42 * r + sh, sh * 2, sh); add('jaw', -0.03 * inh + 0.72 * r + r * s(t * 31) * 0.05); J.jaw.position.y -= 0.09 * r; arms(0.45 * inh + 0.3 * r, 0.1 * inh + 0.75 * r + sh, -0.5 * inh - 0.5 * r);
    brows(0.05 * r, 0.3 * (inh + r)); capeK(0.42 * inh + 0.25 * r, 0.25 * r + 0.1 * s(t * 14) * r, 0.2 * r + 0.16 * s(t * 14 - 1) * r); J.crown.position.y += 0.05 * r + 0.03 * Math.abs(s(t * 23)) * r; add('crown', -0.1 * r); eye = inh > 0.5 ? 'shut' : r > 0.2 ? 'angry' : 'base'; add('legL', 0, 0, -0.12 * r); add('legR', 0, 0, 0.12 * r);
  } else if (anim === 'slam') { // 1.15 s of warning, then down; the hit is at 1.3 s
    const u = t % 3, up = keys(u, [[0.05, 0], [0.7, 1], [1.16, 1.06], [1.3, 0]]), dn = keys(u, [[1.17, 0], [1.3, 1], [2.0, 1], [2.55, 0]]), hold = u > 0.7 && u < 1.16 ? 1 : 0, j = K.jelly(u - 1.3, 3.2, 5), sh = hold * s(t * 55) * 0.012;
    J.all.position.y = 0.0; squash(-0.07 * up + 0.13 * (u > 1.3 ? j : 0)); add('hips', -0.17 * up + 0.42 * dn, 0, sh); add('chest', -0.12 * up + 0.4 * dn); add('head', 0.12 * up - 0.62 * dn - 0.12 * j, sh, 0); add('jaw', 0.25 * up * (hold ? 1 : 0.6) + 0.2 * dn * Math.max(0, j));
    arms(-2.75 * up - 0.95 * dn, 0.1 * up - 0.12 * dn, -0.35 * up - 0.1 * dn); brows(-0.02 * up, 0.3 * Math.max(up, dn)); eye = u > 0.3 && u < 2.3 ? 'angry' : 'base'; J.crown.position.y += u > 1.3 ? 0.35 * Math.max(0, s(clamp((u - 1.3) / 0.42, 0, 1) * Math.PI)) : 0.03 * up; add('crown', 0, 0, 0.25 * j); capeK(0.18 * up - 0.3 * dn, 0.12 * up + 0.2 * dn + 0.2 * j, 0.3 * dn + 0.4 * j);
  } else if (anim === 'dizzy') { // the opening: arms limp, belly out, button popped and glowing
    const a = t * TAU / 2.4, c = Math.cos(a), q = s(a); open = 1; pop = 1; stars = 1; eye = 'dizzy';
    J.all.position.x = 0.05 * q; add('hips', -0.13 + 0.05 * c, 0, 0.075 * q); add('chest', 0.05 * c + 0.03, 0.05 * q, 0.055 * s(a - 0.5)); add('head', 0.06 + 0.12 * Math.cos(a - 0.8), 0, 0.2 * s(a - 0.8)); add('jaw', 0.3 + 0.07 * s(a * 2)); arms(0.1, 0, 0.0); add('armL', 0.18 * s(a - 0.9), 0, 0.1 * s(a - 0.9) - 0.12); add('armR', -0.18 * s(a - 0.9), 0, 0.1 * s(a - 0.9) + 0.12); add('foreL', -0.3); add('foreR', -0.3); brows(0.09, -0.35);
    J.crown.position.y -= 0.03; J.crown.position.x += 0.17; J.crown.position.y -= 0.05; add('crown', 0.16 + 0.05 * c, 0, -0.42 + 0.09 * s(a - 1.4)); J.stars.rotation.y = -t * 3.4; J.stars.position.y += 0.2 + 0.06 * s(a); add('legL', 0, 0, 0.12); add('legR', 0, 0, -0.12); capeK(0.05 * c, 0.08 * c, 0.1 * c);
  } else if (anim === 'hurt') {
    const u = t % 1.4, k = keys(u, [[0, 0], [0.07, 1], [0.35, 0.8], [0.95, 0]]), j = K.jelly(u - 0.05, 4, 4.5); squash(0.12 * j); add('hips', -0.24 * k); add('chest', -0.12 * k, 0.25 * k); add('head', -0.2 * k + 0.12 * j, 0.2 * j, 0.12 * j); add('jaw', 0.5 * k); J.jaw.position.y -= 0.05 * k; arms(-0.55 * k, 0.55 * k + 0.1 * j, -0.7 * k); brows(0.08 * k, -0.3 * k);
    J.crown.position.y += 0.34 * Math.max(0, s(clamp(u / 0.55, 0, 1) * Math.PI)); add('crown', -0.2 * k, 0, 0.3 * j); capeK(0.62 * k, 0.25 * k + 0.12 * j, 0.45 * k + 0.2 * j); eye = k > 0.25 ? 'ouch' : 'base'; J.all.position.z = -0.12 * k;
  } else if (anim === 'defeated') { // staggers, sits down with a bump, crown drops off and spins to rest
    const u = t % 6, st = u < 1.1 ? 1 : 0, sit = keys(u, [[1.0, 0], [1.4, 1]]), j = K.jelly(u - 1.4, 2.8, 4), slump = keys(u, [[1.5, 0], [2.3, 1]]), q = st * s(u * 9) * (1 - sit);
    J.all.position.y = -0.17 * sit; squash(u > 1.4 ? 0.14 * j : 0); add('hips', -0.18 * sit + 0.1 * slump, 0, q * 0.12); add('chest', 0.22 * slump, 0, q * 0.06); add('head', 0.3 * slump - 0.15 * (1 - slump) + 0.1 * j, 0, 0.16 * slump); add('jaw', 0.4 + 0.02 * s(t * 2));
    for (const [k, g] of [['L', -1], ['R', 1]]) { add('leg' + k, -1.38 * sit, g * 0.5 * sit, 0); J['leg' + k].position.z += 0.34 * sit; J['leg' + k].position.x += g * 0.1 * sit; add('arm' + k, 0.1 + q * 0.3 - 0.3 * slump, 0, g * (0.5 * (1 - sit) + 0.12 * sit)); add('fore' + k, -0.2 * slump); } brows(0.08, -0.4); eye = u > 0.9 ? 'ouch' : 'dizzy'; capeK(0.1 * sit, 0.35 * sit, 0.75 * sit);
    if (u > 1.5) { ground(group, J); fallCrown(group, J, u - 1.5); }
  }
  ground(group, J);
  for (const [k, q] of [['weak', pop]]) { const b = 0.5 + 0.5 * s(t * 8); J[k].position.z += 0.13 * q + 0.025 * q * b; J[k].scale.setScalar(1 + 0.1 * q * b); B.btn.emissiveIntensity = open * (0.75 + 0.6 * b); B.hm.opacity = open * (0.45 + 0.35 * b); }
  B.mesh.halo.visible = open > 0; J.stars.scale.setScalar(stars); const m = B.maps[eye]; if (B.mesh.eyes.material.map !== m) B.mesh.eyes.material.map = m;
}

export default {
  id: 'boss_core', label: 'Boss Builder', family: 'Enemies', old: 'boss_core',
  blurb: 'Still the big purple bruiser with horns and a gold crown, now a pompous toy tyrant with a huge jaw, slamming fists and tiny legs. His head, horns, hands, back and belly are parts you can swap: King, Brute and Machine are three ready-made looks. The red belly button is his weak spot, and it pops out and glows when he is dizzy.',
  build, animate, anims: ['idle', 'walk', 'roar', 'slam', 'dizzy', 'hurt', 'defeated'],
  hitbox: (o = {}) => { const k = resolve(o).n / BASE, q = (h) => ({ ...h, size: h.size.map((v) => +(v * k).toFixed(3)), pos: h.pos.map((v) => +(v * k).toFixed(3)) }); return [
    { type: 'capsule', size: [0.86, 1.95], pos: [0, 0.1, -0.03], note: 'body: solid' },
    { type: 'box', size: [1.3, 0.72, 1.1], pos: [0, 1.5, 0.38], note: 'head and jaw: solid' },
    { type: 'cylinder', size: [0.52, 0.8], pos: [0, 2.2, 0.26], bouncy: true, note: 'top of the head and crown: a stomp lands here and bounces' },
    { type: 'capsule', size: [0.42, 2.0], pos: [-1.18, 0.05, 0.06], note: 'left arm and fist: solid, moves with the arm' },
    { type: 'capsule', size: [0.42, 2.0], pos: [1.18, 0.05, 0.06], note: 'right arm and fist: solid, moves with the arm' },
    { type: 'sphere', size: [0.32], pos: [0, 0.93, 0.82], sensor: true, note: 'weak spot, the belly button: only switched on during the opening' },
  ].map(q); },

  variants: [
    { label: 'King', opts: { look: 'king' } }, { label: 'Brute', opts: { look: 'brute' } }, { label: 'Machine', opts: { look: 'machine' } },
    { label: 'King, phase 2', opts: { look: 'king', phase: 2 } }, { label: 'King, phase 3', opts: { look: 'king', phase: 3 } },
    { label: 'Brute, phase 3', opts: { look: 'brute', phase: 3 } }, { label: 'Machine, phase 3', opts: { look: 'machine', phase: 3 } },
    { label: 'Mixed parts: green, ram horns, engine', opts: { look: 'king', horns: 'ram', back: 'engine', color: '#2f9e8f' } }, { label: 'Mixed parts: red, iron fists, cape', opts: { look: 'king', head: 'cog', hands: 'iron', color: '#d8503a', cape: '#2f4fb8' } },
    { label: 'Smallest (size 1)', opts: { look: 'king', bossSize: 1 } }, { label: 'Largest (size 4)', opts: { look: 'king', bossSize: 4 } },
  ],
  bounce: 'A stomp on the head: play hurt. The crown hops, the jaw drops, the arms fly out and the cape flaps. In the opening, landing on him works the same way.',
  notes: [
    "Looks: opts.look 'king' | 'brute' | 'machine' sets every part; any part can be overridden on its own.",
    "Parts: head 'crown' | 'stones' | 'cog' | 'none'; horns 'bull' | 'ram' | 'pipes' | 'none'; hands 'royal' | 'stone' | 'iron'; back 'cape' | 'rocks' | 'engine' | 'none'; belly 'royal' | 'warpaint' | 'panel'; jaw 'plain' | 'iron'. color is the skin, cape the cloth.",
    'Boss size 1 to 4: pass size as a number, or bossSize (the gallery uses size for S to XL). 2.2 is the size it was modelled at; the hitbox follows it.',
    'Phase: opts.phase 1 to 3. 1 haughty; 2 angry, a bent crown point, a blunted tusk, a plaster; 3 furious with small pupils, a crown point, a tooth and a horn tip gone. Rebuild on a phase change (the slow shapes are kept, so it is quick), ideally hidden by the roar.',
    'Animations loop. Lengths: roar 3 s (the shout runs 0.95 to 2.1 s), slam 3 s (arms up 0.7 s, hit at 1.3 s: start the shock ring there), dizzy 2.4 s, hurt 1.4 s, defeated 6 s (hold at the end instead of looping). To match a longer wind-up, slow the clock during the first 1.15 s.',
    'Joints code may drive: head, jaw, armL/R, foreL/R, handL/R, crown, weak, key (wind-up key, turns about Z), cape1 to cape3. Sockets: weakPoint, headTop, mouth (shots and roar puffs), palmL, palmR.',
    'Weak spot: animate() lights and pops the button only in dizzy. The hitbox marked as a sensor should count only then. Climb the Giant may use headTop instead.',
    'animate() keeps fists and shoes above a flat floor by itself.',
  ].join(' '),
};

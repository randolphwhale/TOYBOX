// Toy Blaster: a tin toy ray gun. Two pressed orange shell halves are crimped over a cream centre plate; the same plate loops down as the
// trigger guard and carries the glowing glass fin. Navy cooling discs on the barrel, a glass bulb in the muzzle, a round glass window in each side.
// Bare weapon: origin in the middle of the fist, shoots along +Z, metres.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { gearMat, atlas, fill, fade, crisp, colours, shineOf } from './_weapons_gear.js';
const { V3, THREE, mix, sstep, clamp } = K;
const AXIS = 0.275, S = 1.13;                // height of the barrel line over the fist; everything above the grip is this much bigger than a mitten-sized gun would be
export const MUZZLE = [0, AXIS, 0.432];      // front of the bulb

// ---------- colours
export const palette = [
  { key: 'shell', label: 'Body', design: '#ff8f1c' },
  { key: 'navy', label: 'Barrel and grip', design: '#3a4fb8' },
  { key: 'glow', label: 'Glow', design: '#25d3f5' },
  { key: 'trim', label: 'Trim', design: '#ffedb4' },
];
const DESIGN = Object.fromEntries(palette.map((q) => [q.key, q.design]));

// ---------- shapes. Every one leaves uv 0..1 inside its own cell of the picture
// turned along +Z round the barrel line: profile [[z, radius], ...]. u = how far along the profile (each step the same width), v = 0 under, 1 on top
function turn(prof, seg = 16, y = AXIS) {
  const pos = [], uv = [], n = prof.length - 1, at = (i, j) => { const a = j / seg * Math.PI * 2, [z, r] = prof[i]; return [[Math.sin(a) * r, y - Math.cos(a) * r, z], [i / n, 1 - Math.abs(1 - 2 * j / seg)]]; };
  const tri = (...q) => { for (const [p, t] of q) { pos.push(...p); uv.push(...t); } };
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1); if (prof[i][1] > 0) tri(a, b, prof[i + 1][1] > 0 ? d : c); if (prof[i + 1][1] > 0) tri(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return crisp(g, 34);
}
// a flat plate cut to a side outline [[z, y], ...], `w` thick
const plate = (pts, w, bevel, holes = []) => K.extrude(pts, w, { bevel, bevelSeg: 1, holes }).rotateY(-Math.PI / 2);

const sized = (pts) => pts.map(([a, b]) => [a * S, b * S]);
const BODY = sized([[-0.228, 0.058], [-0.208, 0.085], [-0.163, 0.119], [-0.1, 0.139], [-0.03, 0.137], [0.045, 0.111], [0.115, 0.074]]);
// one navy mass that steps down to the glass: a big disc, a deep neck, a small disc, a small bell
const DISC = [[0.108, 0.092], [0.116, 0.137], [0.15, 0.137], [0.158, 0.054], [0.222, 0.05], [0.229, 0.098], [0.257, 0.098], [0.264, 0.05], [0.3, 0.05]];
const BELL = [[0.292, 0.052], [0.316, 0.083], [0.344, 0.09], [0.349, 0.068]];
const BULB = sized([[0.306, 0.064], [0.336, 0.061], [0.361, 0.046], [0.3765, 0.024], [0.3823, 0]]);
const TAIL = sized([[-0.284, 0], [-0.279, 0.025], [-0.246, 0.03], [-0.24, 0.058], [-0.222, 0.071]]);
const WIN = { z: -0.068, r: 0.063 };
const FIN = sized([[0.026, 0.124], [-0.05, 0.146], [-0.112, 0.152], [-0.166, 0.136], [-0.2, 0.114], [-0.232, 0.139], [-0.262, 0.194], [-0.272, 0.232], [-0.25, 0.244], [-0.17, 0.232], [-0.09, 0.202], [-0.03, 0.166]]).map(([z, y]) => [z, y + AXIS]);
const FINBOX = [-0.316, 0.034, 0.403, 0.555];
const bodyR = (z) => { let i = 0; while (i < BODY.length - 2 && z > BODY[i + 1][0]) i++; const [a, b] = [BODY[i], BODY[i + 1]]; return mix(a[1], b[1], (z - a[0]) / (b[0] - a[0])); };
// the centre plate's side outline: under the tail, through the grip, round the trigger as a guard, up into the barrel's neck, back over the body as a raised saddle.
// The guard stays clear of a closed mitten: a ball of radius 0.135 round the origin
const LOW = [-0.25, -0.205, -0.113, -0.05].map((z) => [z, AXIS - bodyR(z) - 0.019]);
const GUARD = [[0.02, 0.126], [0.062, 0.124], [0.1, 0.1], [0.134, 0.084], [0.176, 0.085], [0.207, 0.105], [0.22, 0.14], [0.22, 0.25], [0.16, 0.262]];
const TOP = [[-0.226, 0.063], [-0.206, 0.109], [-0.166, 0.145], [-0.1, 0.165], [-0.03, 0.159], [0.05, 0.127], [0.104, 0.087]].map(([z, y]) => [z * S, AXIS + y * S]);
const HOLE = [[0.05, 0.19], [0.08, 0.142], [0.11, 0.122], [0.139, 0.109], [0.171, 0.11], [0.189, 0.123], [0.197, 0.146], [0.197, 0.236], [0.158, 0.236]];
const SIDE = [-0.27, 0.22, 0.07, 0.48];      // the part of the side view its picture covers: z0, z1, y0, y1

// leave out triangles that lie wholly inside the body, the big disc or the plate's saddle, where nobody can see them
const topY = (z) => { let i = 0; while (i < TOP.length - 2 && z > TOP[i + 1][0]) i++; return mix(TOP[i][1], TOP[i + 1][1], (z - TOP[i][0]) / (TOP[i + 1][0] - TOP[i][0])); };
function unburied(g, saddle = false) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, keep = [], inside = (i) => { const z = p.getZ(i), d = Math.hypot(p.getX(i), p.getY(i) - AXIS);
    return (z > BODY[0][0] && z < 0.115 && d < bodyR(z) - 0.007) || (z > 0.1 && z < 0.152 && d < 0.085) || (z > 0.15 && z < 0.26 && d < 0.044) || (saddle && Math.abs(p.getX(i)) < 0.017 && z > TOP[0][0] && z < TOP[6][0] && p.getY(i) < topY(z) - 0.004); };
  for (let i = 0; i < p.count; i += 3) if (!(inside(i) && inside(i + 1) && inside(i + 2))) keep.push(i, i + 1, i + 2);
  for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, out = new Float32Array(keep.length * n); keep.forEach((v, j) => { for (let q = 0; q < n; q++) out[j * n + q] = a.array[v * n + q]; }); g.setAttribute(k, new THREE.BufferAttribute(out, n)); }
  return g;
}

function partsOf() {
  const centre = unburied(plate([...LOW, ...GUARD, ...[...TOP].reverse()], 0.046, 0.007, [HOLE]));
  const window = (s, prof, seg) => turn(prof, seg, 0).rotateY(s * Math.PI / 2).translate(0, AXIS + 0.004, WIN.z), both = (prof, seg) => [window(1, prof, seg), window(-1, prof, seg)], r = WIN.r;
  return {
    body: [turn(BODY, 18)], barrel: [turn(DISC)], bell: [turn(BELL)], tail: [turn(TAIL, 10)],
    centre: [centre],
    bezel: both([[0.13, r + 0.01], [0.162, r + 0.007], [0.17, r - 0.003], [0.158, r - 0.013]], 16),
    grip: [unburied(K.loft([[-0.152, 0.05, 0.073, -0.052, 3], [-0.122, 0.052, 0.075, -0.048, 3], [-0.118, 0.045, 0.064, -0.046, 3], [-0.03, 0.049, 0.061, -0.026, 3], [0.07, 0.051, 0.07, -0.014, 3], [0.165, 0.056, 0.1, -0.01, 3]], { seg: 12, capB: false }))],
    trigger: [unburied(plate([[0.15, 0.23], [0.18, 0.23], [0.173, 0.165], [0.184, 0.128], [0.16, 0.122], [0.149, 0.16]], 0.034, 0))],
    bulb: [turn(BULB, 14)], lens: both([[0.16, r - 0.01], [0.175, 0]], 12),
    fin: [unburied(plate(FIN, 0.03, 0.01), true)],
  };
}

// ---------- the painted picture
const LOOKS = new Map(); // one set of geometry and materials per palette, shared by every copy
function look(picked) {
  const key = JSON.stringify(palette.map((q) => picked?.[q.key] || 0)); if (LOOKS.has(key)) return LOOKS.get(key);
  const c = colours(DESIGN, picked);
  const under = (g, w, h, col, a) => fade(g, 0, h * 0.5, w, h * 0.5, col, a, 'down');
  const metalFaces = (g, w, h, kinds) => { // one column for each step of a turned part
    const cw = w / kinds.length; kinds.forEach((k, i) => { const x = i * cw, [base, line] = { core: [c('navy', '#1d2468')], face: [c('navy', '#2a3892')], rim: [c('navy', '#4a63d4'), c('navy', '#9db2ff')], lip: [c('navy', '#3a4fb8'), c('navy', '#7f97f2')] }[k]; g.fillStyle = base; g.fillRect(x, 0, cw + 0.5, h); if (line) { g.fillStyle = K.hex(line, 0.8); g.fillRect(x, 0, 1.3, h); g.fillRect(x + cw - 1.3, 0, 1.3, h); } });
  };
  const rimShine = (n, on) => (g, w, h) => { g.fillStyle = shineOf(0, 0.15); g.fillRect(0, 0, w, h); g.fillStyle = shineOf(0.12, 0.8); for (const i of on) g.fillRect(i / n * w, 0, w / n, h); }; // only the turned rims catch the light, not the hollows
  const A = atlas(256, {
    body: { at: [0, 0, 176, 112], shine: [0, 0.9], paint(g, w, h) {
      const X = (z) => { let i = 0; while (i < BODY.length - 2 && z > BODY[i + 1][0]) i++; return (i + (z - BODY[i][0]) / (BODY[i + 1][0] - BODY[i][0])) / (BODY.length - 1) * w; };
      fill(g, w, h, c('shell')); fade(g, 0, 0, w, h * 0.45, c('shell', '#ffb92e'), 0.75, 'up');
      // the belly is a deeper red orange, parted from the top by one sweeping line
      const sweep = [[0, h * 0.62], [w * 0.45, h * 0.66, w * 0.62, h * 0.66], [w * 0.82, h * 0.66, w, h * 0.5]];
      K.poly(g, [...sweep, [w, h], [0, h]], c('shell', '#ec5a17')); K.line(g, sweep, c('trim', '#ffe2a6'), 3); K.line(g, sweep.map((q) => q.map((v, i) => (i % 2 ? v + 2.6 : v))), K.hex(c('shell', '#a8300f'), 0.5), 1.6);
      under(g, w, h, c('shell', '#d23a14'), 0.4);
      // where it is crimped into the plate, and the shadow round each window
      fade(g, 0, 0, w, 9, c('shell', '#d8520f'), 0.75, 'up'); fade(g, 0, h - 8, w, 8, c('shell', '#8f1f0c'), 0.6, 'down');
      g.save(); g.translate(X(WIN.z), h * 0.53); g.scale(1, h / w * 0.95); K.blob(g, 0, 0, w * 0.215, c('shell', '#b83208'), 0.95); g.restore();
      fade(g, w * 0.86, 0, w * 0.14, h, c('shell', '#a8300f'), 0.55, 'right'); fade(g, 0, 0, w * 0.12, h, c('shell', '#a8300f'), 0.4, 'left');
    } },
    barrel: { at: [0, 112, 128, 40], shine: rimShine(DISC.length - 1, [0, 1, 5]), paint(g, w, h) { metalFaces(g, w, h, ['lip', 'rim', 'face', 'core', 'face', 'rim', 'face', 'core']); under(g, w, h, c('navy', '#171a5c'), 0.5); } },
    bell: { at: [128, 112, 64, 40], shine: rimShine(3, [0, 1]), paint(g, w, h) { fill(g, w, h, c('navy', '#4257c6')); under(g, w, h, c('navy', '#171a5c'), 0.5); g.fillStyle = c('trim'); g.fillRect(w * 0.42, 0, w * 0.28, h); g.fillStyle = c('navy', '#1d2468'); g.fillRect(w * 0.7, 0, w, h); } },
    tail: { at: [192, 112, 64, 40], shine: [0.18, 0.8], paint(g, w, h) { fill(g, w, h, c('navy')); under(g, w, h, c('navy', '#171a5c'), 0.6); } },
    centre: { at: [0, 152, 96, 104], shine: [0, 0.6], paint(g, w, h) {
      // cream enamel with a deep gold lower edge, so the strip keeps its thickness in the shade
      const at = ([z, y]) => [(z - SIDE[0]) / (SIDE[1] - SIDE[0]) * w, h - (y - SIDE[2]) / (SIDE[3] - SIDE[2]) * h];
      fill(g, w, h, c('trim')); fade(g, 0, h * 0.45, w, h * 0.55, c('trim', '#ffd27a'), 0.8, 'down'); g.lineJoin = g.lineCap = 'round';
      for (const [pts, lw, a] of [[LOW, 9, 1], [GUARD.slice(0, 7), 6, 1], [HOLE.slice(5, 8), 2, 0.7]]) K.line(g, pts.map(at), K.hex(c('trim', '#e08a2c'), a), lw);
      // a navy collar where the guard runs into the grip
      const [x0, y0] = at([-0.03, 0.17]), [x1, y1] = at([0.094, 0.08]); g.fillStyle = c('navy', '#2f41a4'); g.fillRect(x0, y0, x1 - x0, y1 - y0); g.fillStyle = c('navy', '#7f97f2'); g.fillRect(x1 - 1.5, y0, 1.5, y1 - y0);
    } },
    bezel: { at: [96, 152, 32, 32], shine: rimShine(3, [0, 1]), paint(g, w, h) { metalFaces(g, w, h, ['face', 'rim', 'core']); } },
    grip: { at: [128, 152, 64, 104], shine: [0, 0.12], paint(g, w, h) {
      // a smooth frame with a ribbed panel let into each side (the front of the grip is the middle of the cell)
      fill(g, w, h, c('navy', '#3c51bd'));
      for (const x of [w * 0.12, w * 0.62]) {
        const pw = w * 0.26, y0 = h * 0.28, y1 = h * 0.84; g.fillStyle = c('navy', '#27318a'); g.fillRect(x, y0, pw, y1 - y0);
        for (let y = y0 + 3; y < y1 - 4; y += 8) { g.fillStyle = c('navy', '#4a63d4'); g.fillRect(x + 1.5, y, pw - 3, 4); g.fillStyle = c('navy', '#7f97f2'); g.fillRect(x + 1.5, y, pw - 3, 1.4); }
        g.strokeStyle = K.hex(c('navy', '#171a5c'), 0.7); g.lineWidth = 1.6; g.strokeRect(x, y0, pw, y1 - y0);
      }
      fade(g, 0, 0, w, h * 0.26, c('navy', '#171a5c'), 0.7, 'up');
    } },
    bolt: { at: [96, 216, 32, 40], shine: [0, 0], paint(g, w, h) { const q = g.createLinearGradient(0, 0, w, 0); [[0, '#0a62cf'], [0.25, '#14b4ee'], [0.55, '#3fe2fb'], [0.8, '#a8f8ff'], [1, '#ffffff']].forEach(([t, k]) => q.addColorStop(t, c('glow', k))); g.fillStyle = q; g.fillRect(0, 0, w, h); } },
    trigger: { at: [96, 184, 32, 32], shine: [0, 0.2], paint(g, w, h) { fill(g, w, h, c('shell', '#ff6f1c')); fade(g, 0, 0, w, h * 0.6, c('shell', '#a8300f'), 0.9, 'up'); } },
    bulb: { at: [192, 152, 64, 32], shine: [0, 0.6], paint(g, w, h) { const q = g.createLinearGradient(0, 0, w, 0); [[0, '#0a62cf'], [0.28, '#0f9fe6'], [0.55, '#25d3f5'], [0.78, '#8bf4ff'], [0.95, '#f2ffff'], [1, '#ffffff']].forEach(([t, k]) => q.addColorStop(t, c('glow', k))); g.fillStyle = q; g.fillRect(0, 0, w, h); } },
    fin: { at: [192, 184, 64, 72], shine: [0, 0.55], paint(g, w, h) {
      // a slab of glass with the light inside it: deep edge, clear blue, a bright streak low down where it plugs into the plate
      const P = FIN.map(([z, y]) => [(z - FINBOX[0]) / (FINBOX[1] - FINBOX[0]) * w, h - (y - FINBOX[2]) / (FINBOX[3] - FINBOX[2]) * h]); fill(g, w, h, c('glow', '#0a7fdb'));
      g.save(); g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.clip();
      fill(g, w, h, c('glow', '#19bdf0')); K.blob(g, w * 0.42, h * 0.62, w * 0.46, c('glow', '#6ff0ff'), 0.9); K.blob(g, w * 0.44, h * 0.68, w * 0.22, '#e8ffff', 0.85);
      g.restore(); g.lineJoin = 'round'; g.strokeStyle = c('glow', '#0a7fdb'); g.lineWidth = 7; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.stroke();
      K.line(g, P.slice(7).map((p) => [p[0], p[1] + 6]), K.hex('#e6ffff', 0.75), 1.8);
    } },
  });
  const P = partsOf(), own = (g, name) => { const u = g.attributes.uv; return A.uv(g, name, (x, y, z, nx, ny, nz, i) => [u.getX(i), u.getY(i)]); };
  const flat = (g, name, [z0, z1, y0, y1]) => A.uv(g, name, (x, y, z) => [(z - z0) / (z1 - z0), (y - y0) / (y1 - y0)]);
  const shell = K.merge([...P.body.map((g) => own(g, 'body')), ...P.barrel.map((g) => own(g, 'barrel')), ...P.bell.map((g) => own(g, 'bell')), ...P.tail.map((g) => own(g, 'tail')), ...P.bezel.map((g) => own(g, 'bezel')), ...P.grip.map((g) => own(g, 'grip')), ...P.centre.map((g) => flat(g, 'centre', SIDE)), ...P.trigger.map((g) => flat(g, 'trigger', [0.148, 0.185, 0.12, 0.23]))]);
  const glow = K.merge([...P.bulb.map((g) => own(g, 'bulb')), ...P.lens.map((g) => own(g, 'bulb')), ...P.fin.map((g) => flat(g, 'fin', FINBOX))]);
  const ownGlass = () => glassMat(A, c('glow', '#0a4fc4'), c('glow', '#00c8ff')), L = { shell, glow, bolt: own(turn(BOLT, 10, 0), 'bolt'), mat: shellMat(A), glass: ownGlass(), ownGlass }; LOOKS.set(key, L); return L;
}
// the shared material, with richer colour in the shade: cream turns gold, not grey, and navy stays blue
function shellMat(A) {
  const m = gearMat(A), base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 sD = diffuseColor.rgb; float sHi = max(sD.r, max(sD.g, sD.b)), sPale = smoothstep(0.75, 0.45, (sHi - min(sD.r, min(sD.g, sD.b))) / max(0.01, sHi)), sL = dot(outgoingLight, vec3(0.333)), sK = smoothstep(0.85, 0.3, sL / max(0.05, dot(diffuseColor.rgb, vec3(0.333)))); outgoingLight = max(vec3(0.0), mix(vec3(sL), outgoingLight, 1.0 + sK * (0.08 + 0.38 * sPale))) * (1.0 + sK * (0.1 + 0.3 * sPale)); outgoingLight *= mix(vec3(1.0), vec3(1.5, 1.08, 0.55), sK * smoothstep(0.2, 0.55, sD.g) * step(sD.b, sD.r)); }
    #include <opaque_fragment>`); base(s, r); };
  m.customProgramCacheKey = () => 'gear3ds-shell'; return m;
}
// lit from inside: the painted colour at full strength whatever the sun does, a deeper edge where the glass turns away, then the shared gloss
function glassMat(A, deep, hot, power = { value: 0 }) {
  const m = gearMat(A), base = m.onBeforeCompile, edge = { value: new THREE.Color(deep) }, lit = { value: new THREE.Color(hot) };
  m.onBeforeCompile = (s, r) => {
    s.uniforms.gDeep = edge; s.uniforms.gHot = lit; s.uniforms.gPower = power;
    s.fragmentShader = 'uniform vec3 gDeep; uniform vec3 gHot; uniform float gPower;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ float gE = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      // a shot drives it to pure strong colour with a white heart; the painted dark edge and the turned-away edge stay dark
      float gLum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)); vec3 gFire = mix(gHot, vec3(1.0), smoothstep(0.58, 0.88, gLum));
      outgoingLight = mix(mix(diffuseColor.rgb, gFire, gPower * smoothstep(0.24, 0.42, gLum)), gDeep, 0.75 * smoothstep(0.45, 1.0, gE)); }
    #include <opaque_fragment>`); base(s, r);
  };
  m.customProgramCacheKey = () => 'gear3ds-glass'; m.userData.power = power; return m;
}

export function weapon({ palette: picked } = {}) {
  const M = new K.Model('toy_blaster'), L = look(picked);
  M.add(L.shell, L.mat, null, { name: 'blasterShell' }); M.add(L.glow, L.glass, null, { name: 'blasterGlow' });
  M.look = L; M.socket('muzzle', null, MUZZLE); return M.root;
}
// The shot: a short dart of light, white hot at the front and deep blue at its tail. Origin in its middle, flies along +Z
const BOLT = [[-0.21, 0], [-0.1, 0.044], [0.0, 0.066], [0.08, 0.062], [0.145, 0.036], [0.175, 0]];
export function shot({ palette: picked } = {}) {
  const M = new K.Model('toyLaser'), L = look(picked); M.add(L.bolt, L.glass, null, { shadow: false, receive: false, name: 'shotBolt' }); return M.root;
}
// One soft puff of light at the muzzle; k = 0..1 through its life
function puff(picked) {
  const c = colours(DESIGN, picked);
  const map = K.paint(64, 64, (g) => { K.blob(g, 32, 32, 32, c('glow', '#00b4ff'), 1); K.blob(g, 32, 32, 26, c('glow', '#5cecff'), 0.9); K.blob(g, 32, 32, 17, '#ffffff', 1); K.blob(g, 32, 32, 12, '#ffffff', 1); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); s.visible = false; return s;
}
const openPuff = (s, k) => { s.visible = k >= 0 && k < 1; s.scale.setScalar(0.2 + 0.2 * Math.sqrt(Math.max(0, k))); s.material.opacity = 0.9 * (1 - k) ** 1.3; };

// ---------- motion: one shot every 1.2 s
const LOOP = 1.2, FIRE = 0.3;
function firing(t) {
  const u = ((t % LOOP) + LOOP) % LOOP - FIRE; return { age: u, kick: u < 0 ? 0 : sstep(0, 0.035, u) * (1 - sstep(0.06, 0.28, u)), puff: u / 0.18, charge: 0.5 * sstep(-0.2, 0, u) * (u < 0 ? 1 : 0) };
}
const fly = (s, at, age, speed) => { s.visible = age >= 0 && age < 0.55; if (s.visible) { s.position.copy(at); s.position.z += 0.08 + age * speed; s.scale.setScalar(sstep(-0.02, 0.05, age) * (1 - sstep(0.45, 0.55, age)) + 0.01); } };

// 0: in the field
const LEAN = -0.22, SHOW = 1.2;
function field(opts) {
  const M = new K.Model('gear_base_toy_blaster'), f = M.joint('float', null, [0, 0.72, 0]), w = weapon(opts);
  w.rotation.x = LEAN; w.scale.setScalar(SHOW); w.position.set(0, -0.12, -0.05).applyEuler(w.rotation); f.add(w); return M.root;
}
function animateField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1 - 0.7; }

// 1: held. His arm straight out, wrist turned so the thumb closes on the near side of the grip
const _q = new THREE.Quaternion(), _k = new THREE.Quaternion(), _e = new THREE.Euler(), DOWN = V3(0, -1, 0);
function held(opts) {
  const g = new THREE.Group(), pip = makePip(), w = weapon(opts), s = shot(opts), p = puff(opts?.palette), glow = w.getObjectByName('blasterGlow'); glow.material = w.userData.model.look.ownGlass(); pip.J.handR.add(w); g.add(pip.root, s, p); g.userData = { pip, w, s, p, power: glow.material.userData.power }; return g;
}
function animateHeld(g, t, { dt = 1 / 60 } = {}) {
  const { pip, w, s, p, power } = g.userData, F = firing(t), k = F.kick, R = pip.rig.J; pip.pose(t, 'stand', dt);
  // side on: the gun shoulder leads, the arm reaches out past his cheek, the head turns back to look down the barrel
  R.hips.rotation.y = -0.14; R.spine.rotation.set(0.05 - k * 0.07, -0.26, -0.07); R.head.rotation.set(-0.02 + k * 0.03, 0.36, 0.07); R.foreR.rotation.set(0, 0, 0);
  R.armL.rotation.set(0.25, 0, -0.5); R.foreL.rotation.set(-0.55, 0, 0);
  g.updateWorldMatrix(true, true); R.armR.parent.getWorldQuaternion(_q).invert().multiply(g.getWorldQuaternion(_k));
  R.armR.quaternion.setFromUnitVectors(DOWN, V3(1, -0.1 + k * 0.12, 0.26 - k * 0.1).normalize().applyQuaternion(_q)); R.handR.rotation.set(0, 0.1, 0); power.value = Math.max(F.kick, F.charge);
  // the blaster points where Pip faces, whatever the wrist does
  g.updateWorldMatrix(true, true); pip.J.handR.getWorldQuaternion(_q).invert(); g.getWorldQuaternion(w.quaternion).multiply(_k.setFromEuler(_e.set(-k * 0.16, 0, -0.14))).premultiply(_q); w.updateWorldMatrix(true, true);
  const at = g.worldToLocal(w.userData.model.J.muzzle.getWorldPosition(V3())); p.position.copy(at); p.position.z += 0.15; openPuff(p, F.puff); fly(s, at, F.age, 4.5);
}

const PIP_BOX = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged" }];
export default {
  id: 'gear_base_toy_blaster', label: 'Toy Blaster', family: 'Weapons', old: 'weapon_base_toy_blaster',
  blurb: 'A tin toy ray gun: an orange shell crimped round a cream plate, a navy barrel with cooling discs, a glowing glass fin, windows and bulb.',
  build: field, anims: ['idle'], animate: animateField, palette,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.4], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Held', build: held, animate: animateHeld, anims: ['shoot'], hitbox: PIP_BOX },
  ],
  notes: `weapon() is the bare blaster: origin in the middle of the fist, shoots along +Z. Muzzle, also an empty node "muzzle": (${MUZZLE.join(', ')}). shot() is the projectile, flying along +Z. In the game it flies much faster than in this view. Mesh "blasterGlow" holds the glass; its material.userData.power.value, 0 to 1, brightens it for a shot (shared by every copy: give the held one model.look.ownGlass()).`,
};

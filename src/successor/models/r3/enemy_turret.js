// Spitter: a ripe seed pod in a flower pot. The head is five pod segments held by a green calyx at the back; at the front their tips
// peel open and show a pink lining, and that is the mouth. The seams between the segments have split a little over the yellow seeds.
// So the spit follows from the build: a seed climbs the stem, the segments balloon, the lips pinch, the seed pops out.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, sstep, clamp } = K;
const MAGENTA = '#d146c6', PINK = '#ff9fd0', GREEN = '#45b83f', CLAY = '#d9753f', SOIL = '#6b3d22', SEED = '#ffcf33'; // the six main colours
const INK = '#2a1238', BROW = '#74186a', THROAT = '#4d0f45';
const shade = (c, h, s, l) => '#' + new THREE.Color(c).offsetHSL(h, s, l).getHexString(); // a close relative of a main colour
const GORES = 5, HEAD = [0, 1.07, 0], NECK = [0, 0.97, -0.3], SNOUT = [0, -0.16, 0.28];

// ---------- the head: rings from the calyx, over the body, out along the lips and back down the throat
//        z      r     cy   lobe  v in the picture
const RINGS = [
  [-0.405, 0.05, -0.11, 0, 0], [-0.37, 0.13, -0.09, 0, 0.06], [-0.27, 0.25, -0.045, 0, 0.16], [-0.14, 0.357, -0.005, 0, 0.27], [-0.075, 0.386, 0.003, 0, 0.32], [-0.01, 0.402, 0.008, 0, 0.37],
  [0.09, 0.402, 0.008, 0, 0.44], [0.133, 0.388, 0.003, 0, 0.47], [0.17, 0.366, -0.005, 0, 0.5], [0.23, 0.29, -0.045, 0, 0.56], [0.275, 0.2, -0.105, 0, 0.62], [0.33, 0.146, -0.15, 0, 0.68],
  [0.395, 0.138, -0.16, 0.012, 0.73], [0.416, 0.155, -0.16, 0.05, 0.775], [0.424, 0.168, -0.16, 0.06, 0.81], [0.45, 0.156, -0.16, 0.05, 0.85], [0.462, 0.114, -0.16, 0.022, 0.9], [0.425, 0.08, -0.16, 0, 1]];
const HIDDEN = 1, FACE = [5, 11];                        // the ring under the calyx is left out; the face lies between these two
const ACROSS = [0, 0.06, 0.15, 0.26, 0.38, 0.5, 0.62, 0.74, 0.85, 0.94]; // columns of one segment, closer together beside the seams
const bulge = (f) => Math.sin(Math.PI * f) ** 0.62;     // 0 on a seam, 1 in the middle of a segment
function podPoint([z, r, cy, lobe], u, wide = 1, lift = 0) {
  const m = bulge((u * GORES) % 1), a = u * TAU, tuck = 0.13 * sstep(0.04, 0.24, r) * (z > 0.3 ? 0 : 1), brow = 1 - 0.55 * sstep(0.02, 0.14, z) * sstep(0.7, 0.95, Math.cos(a)), R = r * (1 - tuck * brow * (1 - m)) + lobe * wide * m + lift;
  return V3(Math.sin(a) * R, cy + Math.cos(a) * R, z);
}
// one segment, painted once and used five times round
const podSkin = () => K.paint(128, 128, (g, w, h) => {
  const y = (v) => (1 - v) * h, A = shade(MAGENTA, -0.035, -0.02, -0.17), B = shade(MAGENTA, 0.008, 0.04, 0.07);
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, A], [0.1, shade(MAGENTA, -0.02, 0, -0.07)], [0.3, MAGENTA], [0.5, B], [0.7, MAGENTA], [0.9, shade(MAGENTA, -0.02, 0, -0.07)], [1, A]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  const calm = g.createLinearGradient(0, y(0.44), 0, y(0.58)); calm.addColorStop(0, K.hex(MAGENTA, 0)); calm.addColorStop(1, K.hex(MAGENTA, 0.5)); g.fillStyle = calm; g.fillRect(0, 0, w, y(0.44)); // calmer round the face
  K.poly(g, [[0, y(0.76)], [w, y(0.76)], [w, y(0.8)], [w / 2, y(0.8), 0, y(0.8)]], shade(PINK, 0, 0, 0.05)); // the cut edge of the skin
  const l = g.createLinearGradient(0, y(0.79), 0, 0); for (const [t, c] of [[0, shade(PINK, 0.01, 0, 0.05)], [0.3, PINK], [0.58, shade(PINK, -0.02, 0, -0.13)], [0.76, shade(MAGENTA, 0, 0, -0.14)], [0.86, THROAT]]) l.addColorStop(t, c); g.fillStyle = l; g.fillRect(0, 0, w, y(0.795));
  const f = g.createLinearGradient(0, h, 0, y(0.62)); for (const [t, a] of [[0, 1], [0.6, 0.9], [1, 0.15]]) f.addColorStop(t, K.hex(shade(MAGENTA, -0.05, 0, -0.22), a)); K.line(g, [[0, h], [0, 0]], f, 4); K.line(g, [[w, h], [w, 0]], f, 4); // the seam, fading before it reaches the face
  for (const x of [0, w]) K.poly(g, [[x, y(0.25)], [x + 8, y(0.38), x, y(0.49)], [x - 8, y(0.38), x, y(0.25)]], THROAT); // the seam has cracked: narrow, pointed at both ends, filled by the seed
});

// ---------- the pot: [radius, y, v in the picture]. Thrown clay: straight walls, a thick square-cut collar, an inner wall, soil below the rim
const POT = [[0, 0.02, 0], [0.205, 0.02, 0.06], [0.222, 0, 0.08], [0.268, 0, 0.1], [0.284, 0.014, 0.12], [0.362, 0.35, 0.5], [0.424, 0.342, 0.54], [0.437, 0.354, 0.56], [0.456, 0.487, 0.7], [0.444, 0.502, 0.72], [0.392, 0.502, 0.78], [0.378, 0.488, 0.8], [0.366, 0.41, 0.88], [0, 0.45, 1]];
const potSkin = () => K.paint(128, 128, (g, w, h) => {
  const y = (v) => (1 - v) * h, band = (v0, v1, stops) => { const q = g.createLinearGradient(0, y(v0), 0, y(v1)); stops.forEach(([t, c]) => q.addColorStop(t, c)); g.fillStyle = q; g.fillRect(0, y(v1), w, y(v0) - y(v1) + 1); };
  const lo = shade(CLAY, -0.025, 0.02, -0.17), mid = CLAY, hi = shade(CLAY, 0.012, -0.02, 0.11);
  band(0, 0.12, [[0, '#3a1712'], [0.12, '#3a1712'], [0.14, lo], [1, lo]]); // the drain hole is painted on
  band(0.12, 0.5, [[0, shade(CLAY, -0.02, 0, -0.1)], [0.35, mid], [0.78, mid], [0.9, lo], [1, lo]]);
  g.globalAlpha = 0.35; for (const v of [0.2, 0.29, 0.37]) { K.line(g, [[0, y(v)], [w, y(v)]], shade(CLAY, -0.015, 0, -0.1), 1.6); K.line(g, [[0, y(v) - 2], [w, y(v) - 2]], hi, 1.6); } g.globalAlpha = 1; // finger lines from the wheel
  band(0.5, 0.56, [[0, lo], [1, shade(CLAY, -0.01, 0, -0.08)]]); band(0.56, 0.7, [[0, shade(CLAY, -0.005, 0, -0.03)], [0.3, shade(CLAY, 0.008, 0, 0.03)], [1, shade(CLAY, 0.01, -0.02, 0.07)]]);
  band(0.7, 0.72, [[0, shade(hi, 0.01, 0, 0.09)], [1, shade(hi, 0.01, 0, 0.09)]]); band(0.72, 0.8, [[0, hi], [1, hi]]);
  band(0.8, 0.88, [[0, shade(CLAY, -0.01, 0, -0.07)], [1, shade(lo, 0, 0, -0.08)]]);
  band(0.88, 1, [[0, shade(SOIL, 0, 0, -0.09)], [0.45, SOIL], [1, shade(SOIL, 0, 0, -0.05)]]);
});

// ---------- leaves: a folded blade with a real thickness, a sunk midrib and a tip that hangs over the rim
const leafSkin = () => K.paint(64, 128, (g, w, h) => {
  K.vgrad(g, w, h, [[0, shade(GREEN, -0.035, 0.05, 0.09)], [0.55, GREEN], [1, shade(GREEN, 0.05, 0, -0.14)]]);
  g.globalAlpha = 0.5; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) K.line(g, [[w / 2, h * (0.92 - i * 0.17)], [w / 2 + s * w * 0.25, h * (0.86 - i * 0.17), w / 2 + s * w * 0.42, h * (0.72 - i * 0.17)]], shade(GREEN, 0.03, 0, -0.1), 2.2); g.globalAlpha = 1;
  K.line(g, [[w / 2, h], [w / 2, 0]], shade(GREEN, -0.06, 0.05, 0.2), 5);
});
function leafGeo(pts, wide) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = 11, X = [-1, -0.5, 0, 0.5, 1, 0.5, 0, -0.5], Up = [0.3, 0.2, 0, 0.2, 0.3, 0.06, -0.16, 0.06];
  const g = K.skinGrid(8, n, (u, v) => {
    const i = Math.round(u * 8) % 8, p = c.getPoint(v), T = c.getTangent(v), side = V3(-T.z, 0, T.x).normalize().applyAxisAngle(T, 0.4 * v), up = side.clone().cross(T).normalize(); if (up.y < 0) up.negate();
    const W = wide * (0.16 + 0.95 * Math.sin(Math.PI * v ** 0.85) ** 0.8) * (1 - v ** 7 * 0.7); return p.addScaledVector(side, X[i] * W).addScaledVector(up, Up[i] * W * 1.1 + (Up[i] < 0.1 ? -0.006 : 0.008));
  }, { capA: true, capB: true });
  const uv = g.attributes.uv; for (let i = 0; i < 9 * (n + 1); i++) uv.setX(i, (X[(i % 9) % 8] + 1) / 2);
  return K.tint(K.crease(g, 42), (x, y, z, nx, ny) => (ny < -0.1 ? [0.72, 0.86, 0.8] : 1));
}

// ---------- the painted face: Wobbler's eyes, with the worried brows of the original. Each eye sits on its own segment
const faces = {};
const face = (mode) => faces[mode] ||= K.sticker(128, (g) => {
  const up = mode === 'wide' ? 0.07 : mode === 'strain' ? -0.12 : 0;
  for (const s of [-1, 1]) {
    const x = s * 0.47, y = -0.2;
    if (mode === 'shut') K.line(g, [[x - 0.26, y], [x, y - 0.26, x + 0.26, y]], INK, 0.11);
    else if (mode === 'strain') K.line(g, [[x + s * 0.24, y + 0.3], [x - s * 0.22, y], [x + s * 0.24, y - 0.3]], INK, 0.12);
    else if (mode === 'dizzy') { K.line(g, [[x - 0.21, y + 0.24], [x + 0.21, y - 0.24]], INK, 0.12); K.line(g, [[x - 0.21, y - 0.24], [x + 0.21, y + 0.24]], INK, 0.12); }
    else { const k = mode === 'wide' ? 0.72 : 1; K.oval(g, x, y, 0.4, 0.5, '#ffffff'); K.oval(g, x - s * 0.06, y - 0.05, 0.23 * k, 0.34 * k, INK); K.oval(g, x - s * 0.06 + 0.08 * k, y + 0.09 * k, 0.085 * k, 0.115 * k, '#ffffff'); }
    K.poly(g, [[s * 0.2, 0.7 + up], [s * 0.52, 0.76 + up, s * 0.88, 0.38 + up], [s * 0.92, 0.3 + up, s * 0.82, 0.32 + up], [s * 0.5, 0.54 + up, s * 0.22, 0.48 + up], [s * 0.08, 0.58 + up, s * 0.2, 0.7 + up]], BROW); // thick inside, thin outside
  }
}, 1.5);

const STEM = [V3(0, 0.4, 0.02), V3(0, 0.56, -0.05), V3(0, 0.72, -0.2), V3(0, 0.84, -0.34), V3(0, 0.92, -0.395), V3(0, 0.97, -0.35)];
const LUMPS = [0.2, 0.4, 0.6, 0.8]; // where along the stem
const cache = {};
function shapes(wide = 1) {
  const S = cache[wide] ||= {}; if (S.head) return S;
  const cols = GORES * ACROSS.length, col = (u) => { const i = Math.round(u * cols) % cols; return (Math.floor(i / ACROSS.length) + ACROSS[i % ACROSS.length]) / GORES; };
  const head = K.skinGrid(cols, RINGS.length - 1, (u, v) => podPoint(RINGS[Math.round(v * (RINGS.length - 1))], col(u), wide));
  const uv = head.attributes.uv; for (let i = 0; i < uv.count; i++) { const j = Math.floor(i / (cols + 1)), k = i % (cols + 1); uv.setXY(i, k === cols ? GORES : col(k / cols) * GORES, RINGS[j][4]); }
  const front = head.clone(); front.setIndex([...head.index.array].filter((q, i, a) => { const t = i - (i % 3); return [0, 1, 2].every((n) => { const j = Math.floor(a[t + n] / (cols + 1)); return j >= FACE[0] && j <= FACE[1]; }); }));
  S.face = K.patch(front, { cy: 0.205, w: 0.67, h: 0.45 }).translate(...HEAD);
  S.head = K.tint(head, (x, y, z) => { const k = sstep(-0.42, 0.12, y + (z > 0.3 ? 0.25 : 0)); return [mix(0.66, 1, k), mix(0.52, 1, k), mix(0.84, 1, k)]; }).translate(...HEAD);
  head.setIndex([...head.index.array].slice(cols * 6 * HIDDEN));
  S.throat = K.tint(K.crease(K.flip(K.place(K.lathe([[0, -0.13], [0.06, -0.13], [0.0815, 0]], { seg: 16, smoothing: 1 }), { r: [Math.PI / 2, 0, 0] })), 60), (x, y, z) => mix(0.45, 1, sstep(-0.13, 0, z)));
  // the calyx: five pointed sepals out of one cup, lying on the segments, tips lifted
  const body = (z) => { let i = 0; while (i < 8 && RINGS[i + 1][0] < z) i++; const a = RINGS[i], b = RINGS[i + 1], t = (z - a[0]) / (b[0] - a[0]); return a.map((q, k) => mix(q, b[k], t)); };
  const cup = K.skinGrid(20, 5, (u, v) => { const m = 1 - Math.abs(((u * GORES) % 1) * 2 - 1), j = Math.round(v * 5), L = mix(0.1, 0.31, m ** 1.2), d = [0, 0.3, 0.65, 1, 0.7, 0.3][j]; return podPoint(body(-0.415 + d * L), u, 1, [0.02, 0.046, 0.044, 0.024 + 0.018 * m, 0.004, -0.02][j]); }, { capA: true });
  S.cup = K.tint(cup, (x, y, z) => { const c = new THREE.Color(shade(GREEN, 0.045, 0, -0.12)).lerp(new THREE.Color(shade(GREEN, -0.03, 0.04, 0.07)), sstep(-0.42, -0.14, z)), k = mix(0.7, 1, sstep(-0.35, 0.1, y)) * mix(0.84, 1.12, bulge((Math.atan2(x, y + 0.05) / TAU + 1) * GORES % 1)); return [c.r * k, c.g * k, c.b * k]; });
  S.seed = K.place(K.ball(0.04, 0.044, 0.078, 10), { p: [0, 0.36, 0.005] }); { const a = S.seed.index.array, P = S.seed.attributes.position, top = []; for (let i = 0; i < a.length; i += 3) if (Math.max(P.getY(a[i]), P.getY(a[i + 1]), P.getY(a[i + 2])) > 0.362) top.push(a[i], a[i + 1], a[i + 2]); S.seed.setIndex(top); } // only the half that shows
  const knot = (v) => 0.018 * Math.exp(-(((v - 0.27) / 0.045) ** 2)) + 0.018 * Math.exp(-(((v - 0.6) / 0.045) ** 2));
  const stalk = (lump) => { const w = (v) => 0.066 - 0.014 * v + knot(v) + (lump == null ? 0 : mix(0.066, 0.022, sstep(0.25, 0.78, lump)) * Math.exp(-(((v - lump) / 0.115) ** 2))); return K.tube(STEM, w, w, { seg: 8, rings: 15, up: V3(1, 0, 0) }); };
  S.stem = K.tint(stalk(), (x, y) => { const c = new THREE.Color(shade(GREEN, 0.05, 0, -0.15)).lerp(new THREE.Color(GREEN), sstep(0.42, 0.75, y)); return [c.r, c.g, c.b]; });
  const lumps = LUMPS.map((v) => stalk(v)); S.stem.morphAttributes = { position: lumps.map((g) => g.attributes.position), normal: lumps.map((g) => g.attributes.normal) }; // the seed on its way up, at four places
  const turned = K.lathe(POT.map((q) => [q[0], q[1]]), { seg: 28, smoothing: 1 }), t = turned.attributes.uv; for (let i = 0; i < t.count; i++) t.setY(i, POT[i % POT.length][2]); S.pot = K.crease(turned, 32);
  S.leaf = leafGeo([V3(0.02, 0.43, 0.02), V3(0.16, 0.62, 0.05), V3(0.36, 0.7, 0.09), V3(0.55, 0.62, 0.13), V3(0.66, 0.47, 0.15)], 0.16);
  // the ring of breath: a soft skin round a denser core, five shallow scallops, one for each petal. The second shape is thin
  const breath = (k) => K.merge([[1, 6, 40], [0.55, 4, 40]].map(([q, seg, rings]) => { const w = (v) => k * q * (0.04 + 0.007 * Math.cos(v * GORES * TAU)); return K.tube(Array.from({ length: 20 }, (_, i) => V3(Math.sin(i / 20 * TAU) * 0.13, Math.cos(i / 20 * TAU) * 0.13, 0)), w, w, { seg, rings, closed: true, up: V3(0, 0, 1) }); }));
  S.puff = breath(1); S.puff.morphAttributes = { position: [breath(0.25).attributes.position] };
  S.shot = K.loft([[-0.13, 0.03, 0.03], [-0.09, 0.09, 0.09], [0.0, 0.115, 0.115], [0.09, 0.085, 0.085], [0.17, 0.012, 0.012]], { seg: 12, rings: 8 });
  return S;
}
let skins; const pictures = () => (skins ||= { pod: podSkin(), pot: potSkin(), leaf: leafSkin() });

function build({ size = 'm' } = {}) {
  const S = shapes({ s: 0.55, xl: 1.55 }[size] || 1), T = pictures(), M = new K.Model('spitter');
  M.joint('pot'); M.joint('turn', 'pot', [0, 0.43, 0]);
  M.joint('stem1', 'turn'); M.joint('stem2', 'stem1', [0, 0.29, -0.2]);
  M.joint('aim', 'stem2', [0, NECK[1] - 0.72, NECK[2] + 0.2]); M.joint('head', 'aim', [0, HEAD[1] - NECK[1], HEAD[2] - NECK[2]]);
  M.joint('snout', 'head', SNOUT); M.joint('lips', 'snout', [0, 0, 0.11]); M.joint('shot', 'snout', [0, 0, 0.06], [Math.PI / 2, 0, 0]); M.socket('ember', 'lips', [0, 0, 0.06]); M.joint('puff', 'aim');
  M.add(S.pot, K.mat('#ffffff', { finish: 'matte', map: T.pot }), 'pot');
  const leaf = K.mat('#ffffff', { finish: 'matte', spec: 0, map: T.leaf }); if (size === 'l' || size === 'xl') { M.joint('leafB', 'turn', [0, 0.03, 0], [0, 2.3, 0]); M.add(S.leaf, leaf, 'leafB', { p: [0, -0.46, 0], s: [0.95, 1, 0.95] }); }
  const names = ['turn', 'stem1', 'stem2', 'head'], at = [0.43, 0.54, 0.76, 0.92];
  M.stem = M.skin(S.stem.clone(), K.mat('#ffffff'), names, { name: 'stem', weight: (x, y) => { let i = 0; while (i < 2 && y > at[i + 1]) i++; const f = sstep(at[i], at[i + 1], y); return { [names[i]]: 1 - f, [names[i + 1]]: f }; } });
  M.each((s, k) => { M.joint('leaf' + k, 'turn', [0, 0.03, 0]); if (size !== 's' || s > 0) M.add(s < 0 ? K.mirrorX(S.leaf) : S.leaf, leaf, 'leaf' + k, { p: [0, -0.46, 0] }); });
  const weight = (x, y, z) => { const a = sstep(0.2, 0.33, z), b = sstep(0.34, 0.4, z); return { head: 1 - a, snout: a * (1 - b), lips: a * b }; }, soft = ['head', 'snout', 'lips'];
  M.skin(S.head.clone(), K.mat('#ffffff', { finish: 'satin', spec: 0.07, rim: 0.05, env: 0, map: T.pod }), soft, { name: 'pod', weight });
  M.face = M.skin(S.face.clone(), K.stickerMat(face('open')), soft, { name: 'face', weight });
  M.throat = M.add(S.throat, K.mat(THROAT, { finish: 'crisp', unique: true }), 'lips', { p: [0, 0, 0.036], name: 'throat', shadow: false });
  M.add(S.cup, K.mat('#ffffff'), 'head');
  for (let i = 0; i < GORES; i++) M.add(S.seed, K.mat(SEED, { finish: 'gloss' }), 'head', { r: [0, 0, i / GORES * TAU] });
  M.shot = M.add(S.shot, K.mat(SEED, { finish: 'gloss', emissive: SEED, glow: 0.45 }), 'shot', { name: 'shot', shadow: false }); M.shot.visible = false;
  M.puff = M.add(S.puff, K.glow('#fff3fa', { opacity: 0.5 }).clone(), 'puff', { name: 'puff', shadow: false }); M.puff.visible = false;
  return M.bake();
}

// ---------- movement
const back = (x) => { const c = 1.9; x = clamp(x, 0, 1) - 1; return 1 + (c + 1) * x * x * x + c * x * x; }; // eases in with a little overshoot
const bump = (x, w) => Math.exp(-((x / w) ** 2));
const sq = (o, k) => o.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
const bend = (J, k) => { J.stem1.rotation.x += k * 0.45; J.stem2.rotation.x += k * 0.6; J.head.rotation.x -= k * 0.7; }; // + leans forward; the head stays nearly level
const third = (J, k) => { if (J.leafB) J.leafB.rotation.z += k; };                                                         // the leaf behind, on the big ones
const leaves = (J, k) => { J.leafL.rotation.z -= k; J.leafR.rotation.z += k; third(J, k); }; // + lifts them
const press = (J, k) => { leaves(J, -0.08 * k); third(J, -0.14 * k); for (const q of [J.leafL, J.leafR, J.leafB]) if (q) q.scale.set(1, 1 - 0.65 * k, 1 - 0.25 * k); };                     // flat over the rim, out of the way of the falling head
const rock = (J, a) => { const z = a < 0 ? -0.268 : 0.268; J.pot.rotation.x = a; J.pot.position.set(0, Math.sin(a) * z, z * (1 - Math.cos(a))); }; // tips on the edge of the foot
const gulp = (M, J, u) => { // the head ducks for a seed and lifts with its lips apart, while the seed climbs the stem and pops in
  const duck = sstep(0, 0.07, u) * (1 - sstep(0.08, 0.17, u)), lift = sstep(0.1, 0.2, u) * (1 - sstep(0.27, 0.42, u)), v = u / 0.3;
  J.aim.position.y += 0.035 * bump(u - 0.33, 0.06) - 0.045 * duck + 0.05 * lift; J.head.rotation.x += 0.16 * duck - 0.06 * lift; sq(J.head, 0.07 * duck - 0.05 * lift); J.lips.scale.addScalar(0.13 * lift - 0.1 * duck); leaves(J, 0.12 * lift - 0.06 * duck);
  if (v < 1.25) LUMPS.forEach((at, i) => (M.stem.morphTargetInfluences[i] = clamp(1 - Math.abs(v - at) / 0.2, 0, 1)));
};
const swell = (J, k) => J.head.scale.multiply(V3(1 + 0.2 * k, 1 + 0.11 * k, 1 + 0.06 * k));                                       // the segments balloon
const purse = (J, k) => { J.lips.scale.multiply(V3(1 - 0.36 * k, 1 - 0.36 * k, 1 + 0.25 * k)); };                                 // the petals close round the seed
const DARK = new THREE.Color(THROAT), LIT = new THREE.Color('#ffb52e');
const FIRE = 0.6;

function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), w = K.wave; let mode = 'open', glow = 0, cork = 0; M.puff.visible = false; M.stem.morphTargetInfluences.fill(0);
  if (anim === 'aim') { // the head snaps round to each target, the leaves arrive late
    const Q = [[0, 0], [0.75, -0.35], [-0.7, 0.12], [-0.2, -0.5]], i = Math.floor(t / 1.2) % 4, k = t % 1.2, A = Q[i], B = Q[(i + 1) % 4], f = back((k - 0.15) / 0.36), v = bump(k - 0.32, 0.12), dy = B[0] - A[0];
    J.turn.rotation.y = mix(A[0], B[0], f); J.aim.rotation.x = mix(A[1], B[1], f); J.head.rotation.z = dy * 0.18 * v; J.leafL.rotation.y = J.leafR.rotation.y = -dy * 0.3 * v; leaves(J, -0.15 * v); if (k > 0.18 && k < 0.32) mode = 'shut';
  } else if (anim === 'charge') { // swallows a seed up the stem, then holds it behind its lips, trembling, leaves pressed on the rim
    const u = t % 2, off = 1 - sstep(1.7, 1.95, u), k = sstep(0.27, 0.7, u) * off, sh = k * Math.sin(t * 56);
    gulp(M, J, u); bend(J, -0.45 * k); swell(J, k * (1 + 0.12 * w(t, 2.5))); purse(J, k); J.head.position.x += sh * 0.009; J.head.rotation.z = sh * 0.02; leaves(J, -0.1 * k + sh * 0.03); third(J, -0.2 * k); cork = sstep(0.4, 0.75, u) * off; glow = k * (0.75 + 0.25 * w(t, 4)); if (k > 0.45) mode = 'strain';
  } else if (anim === 'spit') { // the shot leaves at FIRE
    const u = t % 2, a = u - FIRE, held = 1 - sstep(-0.03, 0.01, a), k = sstep(0.25, 0.5, u) * held, go = a > -0.06 ? bump(a - 0.025, 0.055) : 0;
    const kick = a > 0.05 ? sstep(0.05, 0.13, a) * Math.exp(-(a - 0.05) * 3.4) * Math.cos((a - 0.13) * TAU * 1.6) * (1 - sstep(1.1, 1.3, a)) : 0; // 1 = thrown back
    gulp(M, J, u); bend(J, -0.45 * k + 0.55 * go - (kick > 0 ? 1.05 : 0.6) * kick); J.head.rotation.x += 0.06 * Math.max(0, kick) - 0.26 * go; J.snout.position.y -= 0.03 * Math.max(0, kick); third(J, -0.2 * k - 0.34 * Math.max(0, kick)); swell(J, k);
    if (a > -0.04) { J.head.scale.set(1 - 0.13 * go + 0.05 * kick, 1 - 0.13 * go + 0.05 * kick, 1 + 0.14 * go - 0.07 * kick); }
    J.snout.scale.set(1 + 0.3 * bump(a + 0.13, 0.07), 1 + 0.3 * bump(a + 0.13, 0.07), 1 + 0.4 * go - 0.22 * kick); purse(J, k); if (a > -0.03) J.lips.scale.addScalar(0.42 * go - 0.06 * kick);
    leaves(J, -0.1 * k - 0.3 * go - 0.1 * kick); J.leafL.rotation.y += 0.45 * go - 0.35 * kick; J.leafR.rotation.y -= 0.45 * go - 0.35 * kick; rock(J, -0.17 * kick); cork = sstep(-0.24, -0.04, a) * (a < 0 ? 1 : 0); glow = k; mode = k > 0.4 || (a > -0.05 && a < 0.09) ? 'strain' : a >= 0.09 && a < 0.75 ? 'wide' : 'open';
    if (a > 0.045 && a < 0.5) { // a ring of breath flies straight on while the plant rocks back, so the bend of the stem is taken out of it
      const p = a / 0.5, m = new THREE.Matrix4(); J.pot.updateMatrix(); m.copy(J.pot.matrix).multiply(new THREE.Matrix4().setPosition(J.turn.position)); for (const j of [J.stem1, J.stem2]) { j.updateMatrix(); m.multiply(j.matrix); } m.multiply(new THREE.Matrix4().setPosition(J.aim.position)).invert();
      J.puff.position.set(0, 0.91, 0.7 + 0.5 * Math.sqrt(p)).applyMatrix4(m); J.puff.quaternion.setFromRotationMatrix(m); J.puff.scale.setScalar(0.7 + 1.1 * Math.sqrt(p)); M.puff.visible = true; M.puff.morphTargetInfluences[0] = Math.sqrt(p); M.puff.material.opacity = 0.5 * (1 - sstep(0.2, 1, p));
    }
  } else if (anim === 'bounced') { // Pip lands on the head: it dips, springs up and wobbles; the breath is knocked out of the lips
    const u = t % 1.6, k = u < 0.08 ? u / 0.08 : K.jelly(u - 0.08, 2.6, 4); sq(J.head, k > 0 ? 0.36 * k : 0.2 * k); J.aim.position.y -= 0.1 * k; J.lips.scale.setScalar(1 + 0.22 * k); J.head.rotation.z = 0.12 * K.jelly(u - 0.2, 2, 3); leaves(J, -0.16 * k); sq(J.pot, 0.04 * k); if (u < 0.5) mode = 'shut';
  } else if (anim === 'stomped') { // plops down into its own pot, sits there dizzy, then pops up again
    const u = t % 2.6, dn = back(u / 0.16) * (1 - back((u - 1.85) / 0.4)), hit = u > 0.1 ? K.jelly(u - 0.1, 3, 5) : 0, dz = sstep(0.2, 0.4, u) * (1 - sstep(1.7, 1.85, u));
    J.stem2.position.y -= 0.13 * dn; J.aim.position.y -= 0.125 * dn; J.head.rotation.x = -0.36 * dn; sq(J.head, 0.2 * dn + 0.16 * hit); J.head.rotation.z = 0.12 * Math.sin(u * 7) * dz; J.head.rotation.y = 0.15 * Math.cos(u * 7) * dz; press(J, sstep(0, 0.03, u) * (1 - back((u - 1.93) / 0.4))); leaves(J, -0.04 * hit); sq(J.pot, 0.06 * hit); if (u > 0.05 && u < 1.85) mode = 'dizzy';
  } else { // breathes, and takes a nervous look to each side
    const u = t % 5, look = 0.35 * (back((u - 0.9) / 0.4) - 2 * back((u - 2.3) / 0.5) + back((u - 3.9) / 0.4)), br = w(t, 0.4);
    J.head.rotation.y = look; J.stem1.rotation.z = 0.05 * w(t, 0.2) - look * 0.12; J.head.rotation.z = -look * 0.15; sq(J.head, 0.022 * br); J.lips.scale.setScalar(1 - 0.05 * w(t, 0.4, -0.12)); leaves(J, 0.06 * w(t, 0.4, -0.15) - 0.03); if ((u > 0.88 && u < 1.02) || (u > 2.3 && u < 2.44) || (u > 4.5 && u < 4.62)) mode = 'shut';
  }
  M.shot.visible = cork > 0.01; J.shot.scale.setScalar(0.35 + 0.45 * cork); J.shot.position.z = mix(-0.02, 0.1, cork); M.throat.material.color.lerpColors(DARK, LIT, glow);
  const m = face(mode); if (M.face.material.map !== m) M.face.material.map = m;
}

// what it spits: one of its own seeds
export function buildSeed() { const M = new K.Model('spitter_seed'); M.joint('spin', null, [0, 0.12, 0], [Math.PI / 2, 0, 0]); M.add(shapes().shot, K.mat(SEED, { finish: 'gloss' }), 'spin'); return M.bake(); }
const wholeShot = {
  build(o) { const g = new THREE.Group(), a = build(o), b = buildSeed(); g.add(a, b); g.userData = { a, b, model: a.userData.model }; return g; },
  animate(g, t) { const { a, b } = g.userData, f = t % 2 - FIRE; animate(a, t, { anim: 'spit' }); b.visible = f > 0 && f < 0.7; b.position.set(0, 0.77 - 0.9 * f * f, 0.84 + 3.6 * Math.max(0, f)); b.rotation.x = 0.5 * f; },
};
const hitbox = ({ size = 'm' } = {}) => [
  { type: 'cylinder', size: [0.33, 0.35], note: 'the pot' }, { type: 'cylinder', size: [0.456, 0.16], pos: [0, 0.342, 0], note: 'the collar' }, { type: 'cylinder', size: [0.1, 0.3], pos: [0, 0.48, -0.16], note: 'the stem' },
  { type: 'sphere', size: [0.4], pos: [0, 1.07, 0], bouncy: true, note: 'the head: landing here bounces Pip. Moves with the joint "head"' },
  { type: 'box', size: size === 'xl' ? [0.5, 0.5, 0.17] : [0.42, 0.42, 0.17], pos: [0, size === 'xl' ? 0.66 : 0.7, 0.38], note: 'the mouth: turns with the head' },
];
export default {
  id: 'enemy_turret', label: 'Spitter', family: 'Enemies',
  blurb: 'A ripe seed pod in a real clay pot. Five segments peel open into a pink mouth, and its yellow seeds show through the split seams, where the original had its studs. The worried brows are kept.',
  build, animate, anims: ['idle', 'aim', 'charge', 'spit', 'bounced', 'stomped'], hitbox,
  sizes: { s: { scale: 0.6, label: 'Tiny Spitter', note: 'A young pod: one leaf and small lips.' }, l: { scale: 1.6, label: 'Big Spitter', note: 'A third leaf behind.' }, xl: { scale: 2.5, label: 'Huge Spitter', note: 'A third leaf, and large petals round the mouth.' } },
  views: [{ label: 'Spitter' }, { label: 'A whole shot', ...wholeShot, anims: ['spit'] }],
  bounce: 'The head squashes and dips on its stem, springs up and wobbles, and the leaves flap.',
  notes: 'Main colours: MAGENTA pod, PINK lips, GREEN plant, CLAY pot, SOIL, SEED; every other shade is derived from them, except the face. After animate, set joint "turn" (rotation.y) to face Pip and "aim" (rotation.x, minus is up) to tilt. In "spit" the shot leaves at 0.6 s from the socket "ember". The seed is the exported buildSeed(). Leaves are walk-through. "stomped" recovers only so the gallery can loop.',
};

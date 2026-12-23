// Kart Rival. Four drivers who race Pip in the Racing Kart: Metronome Mabel (a haughty goose, the default), Bash Brannigan (a rhino),
// Flash Fenna (a fennec with enormous ears) and Deadeye Dot (a chameleon with one goggle on each turret eye). The kart is the finished
// one from kart_racer.js; this file adds the driver, the driver's own aerial on the tail, and the movement of both together.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { buildKart, poseKart, seatPip, drivePip, BOUNCE_LOOP } from './_r1_kart_racer.js';
const { V3, THREE, TAU, mix, clamp, sstep } = K;
const INK = '#1b1c2e', NAVY = '#2c2f42', BRASS = '#ffc83a', STEEL = '#d3dae6', MOUTH = '#6b1f35', TONGUE = '#ff7d8e';

// who is who. `kart` goes straight to buildKart; the rest dresses the driver
export const RIVALS = {
  mabel: { name: 'Metronome Mabel', personality: 'pacer', kart: { color: '#2f7df0', number: 4 }, lid: '#ffb24a', skin: '#fffcf2', suit: '#2456c4', trim: '#fff2d6', shX: .2, belly: 1, hand: '#fffcf2' },
  brannigan: { name: 'Bash Brannigan', personality: 'bully', kart: { color: '#ff7d1c', number: 88 }, lid: '#7484b0', skin: '#93a5cf', suit: '#3a3d58', trim: '#ffcb2e', shX: .29, belly: 1.32, hand: '#ffcb2e' },
  fenna: { name: 'Flash Fenna', personality: 'rabbit', kart: { color: '#ffd23f', number: 2 }, lid: '#e08a45', skin: '#f6b06a', suit: '#fff6e4', trim: '#ee3f35', shX: .17, belly: .84, hand: '#ee3f35' },
  dot: { name: 'Deadeye Dot', personality: 'sniper', kart: { color: '#1fc2a8', number: 10 }, lid: '#8a4fe0', skin: '#a566f2', suit: '#ffe04a', trim: '#ff6a2e', shX: .18, belly: .9, hand: '#a566f2' },
};
const SIZE = 1.14; // drivers are drawn at 1 and seated a little bigger
const who = (o) => RIVALS[o?.driver] ? o.driver : 'mabel';

// ---------- the face sheet: two lenses on top, mouth bottom left, a pattern or badge bottom right. One sheet per expression
function lens(g, s, mode, lid) {
  g.fillStyle = '#eef8ff'; g.fillRect(-1.1, -1.1, 2.2, 2.2);
  if (mode === 'dizzy') { g.strokeStyle = INK; g.lineWidth = .17; g.beginPath(); for (let i = 0; i <= 50; i++) { const a = i / 50 * TAU * 2.3 * s, r = .04 + i / 50 * .68; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  else if (mode === 'shut' || mode === 'happy') { g.fillStyle = lid; g.fillRect(-1.1, -1.1, 2.2, 2.2); K.line(g, mode === 'shut' ? [[-.62, .02], [0, -.5, .62, .02]] : [[-.62, -.25], [0, .62, .62, -.25]], INK, .2); }
  else {
    const wide = mode === 'wide', lx = { left: -.34, right: .34 }[mode] ?? -s * .12, ly = mode === 'up' ? .2 : -.12, k = wide ? .62 : 1;
    K.oval(g, lx, wide ? 0 : ly, .4 * k, .54 * k, INK); K.oval(g, lx + .13 * k, (wide ? 0 : ly) + .2 * k, .15 * k, .17 * k, '#fff');
    if (!wide) { const y = mode === 'angry' ? .3 : .27, d = mode === 'angry' ? .42 : .1; K.poly(g, [[-1.1, 1.1], [1.1, 1.1], [1.1, y + s * d], [-1.1, y - s * d]], lid); K.line(g, [[-1.1, y - s * d], [1.1, y + s * d]], INK, .13); }
  }
  g.globalAlpha = .5; K.poly(g, [[.3, 1.1], [.62, 1.1], [1.1, .5], [1.1, .12]], '#fff'); g.globalAlpha = 1;
}
function mouth(g, mode, kind) {
  if (kind === 'mabel') return;
  if (mode === 'smirk') { K.poly(g, [[-.62, .0], [-.1, -.42, .5, -.2], [.72, -.02, .8, .34], [.3, .02, -.62, .0]], MOUTH); K.poly(g, [[-.3, -.03], [.2, -.0, .66, .16], [.56, -.06, .36, -.14], [.0, -.2, -.3, -.03]], '#fff'); K.line(g, [[-.7, .04], [.3, .02, .82, .38]], INK, .1); K.line(g, [[.7, .44], [.88, .4, .92, .24]], INK, .09); }
  else if (mode === 'grin') { const m = [[-.82, .42], [0, .16, .82, .42], [.8, -.74, 0, -.78], [-.8, -.74, -.82, .42]]; K.poly(g, m, MOUTH); g.save(); K.poly(g, m); g.clip(); K.oval(g, .05, -.72, .48, .34, TONGUE); K.poly(g, [[-.9, .5], [.9, .5], [.9, .16], [0, -.08, -.9, .16]], '#fff'); g.restore(); K.line(g, m, INK, .09); }
  else if (mode === 'flat') K.line(g, [[-.66, -.22], [-.4, .1, -.16, -.04], [.1, -.2, .3, -.02], [.5, .1, .68, -.24]], INK, .13);
  else { K.oval(g, 0, -.1, .34, .42, INK); K.oval(g, 0, -.28, .22, .18, TONGUE); }
}
function badge(g, kind) {
  if (kind === 'dot') for (const [r, c] of [[.96, '#ff4b3e'], [.68, '#fffaf0'], [.4, '#ff4b3e'], [.16, '#fffaf0']]) K.oval(g, 0, 0, r, r, c);
  if (kind === 'fenna') { K.oval(g, 0, 0, .96, .96, '#fffaf0'); K.poly(g, [[.2, .82], [-.5, -.12], [-.05, -.12], [-.22, -.82], [.5, .16], [.04, .16]], '#ffb300'); }
  if (kind === 'brannigan') { K.oval(g, 0, 0, .96, .96, '#ffcb2e'); K.poly(g, [[-.55, -.5], [-.3, .2, .42, .72], [.3, 0, .55, -.5], [0, -.72, -.55, -.5]], INK); }
}
const sheets = new Map();
function sheet(kind, eyes, m) {
  const key = kind + eyes + m; if (sheets.has(key)) return sheets.get(key); const [eL, eR] = eyes.includes('/') ? eyes.split('/') : [eyes, eyes];
  const t = K.paint(256, 256, (g) => { const at = (x, y, fn) => { g.save(); g.beginPath(); g.rect(x, y, 128, 128); g.clip(); g.translate(x + 64, y + 64); g.scale(64, -64); g.lineCap = g.lineJoin = 'round'; fn(); g.restore(); }; const lid = RIVALS[kind].lid; at(0, 0, () => lens(g, -1, eL, lid)); at(128, 0, () => lens(g, 1, eR, lid)); at(0, 128, () => mouth(g, m, kind)); at(128, 128, () => badge(g, kind)); });
  sheets.set(key, t); return t;
}
const QUAD = { lensL: [0, .5], lensR: [.5, .5], mouth: [0, 0], badge: [.5, 0] };
const cell = (geo, name) => { const [a, b] = QUAD[name], u = geo.attributes.uv, e = .006; for (let i = 0; i < u.count; i++) u.setXY(i, a + mix(e, .5 - e, u.getX(i)), b + mix(e, .5 - e, u.getY(i))); return geo; };

// ---------- collecting parts: rigid or bending, merged into one skinned mesh per finish
class Bag {
  constructor(D) { this.D = D; this.by = {}; this.names = Object.keys(D.J); D.root.updateWorldMatrix(true, true); this.inv = D.root.matrixWorld.clone().invert(); }
  // joint: a name (geo in that joint's space) or fn(x, y, z) -> [[name, weight], ...] with geo in `space`'s space
  put(finish, joint, geo, color = '#ffffff', at = null, space = null) {
    if (at) K.place(geo, at); if (color) K.tint(geo, () => color); const p = geo.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) (typeof joint === 'string' ? [[joint, 1]] : joint(p.getX(i), p.getY(i), p.getZ(i))).forEach(([k, w], c) => { si[i * 4 + c] = this.names.indexOf(k); sw[i * 4 + c] = w; });
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.inv, this.D.J[space || joint].matrixWorld)); (this.by[finish] ??= []).push(geo); return geo;
  }
  done(kind) {
    for (const f in this.by) { const g = K.merge(this.by[f]); if (f === 'face') { g.deleteAttribute('color'); const m = K.mat('#ffffff', { finish: 'satin', map: sheet(kind, 'cocky', 'smirk'), alphaTest: .5, spec: .35, sharp: 60 }); this.D.face = this.D.skin(g, m, this.names, { name: 'face' }); } else this.D.skin(g, K.mat('#ffffff', { finish: f }), this.names, { name: f }); }
  }
}
const toZ = (g, at) => { K.place(g, { r: [Math.PI / 2, 0, 0] }); return at ? K.place(g, at) : g; }; // things drawn up +Y now point +Z
// part of an egg from the top down to lim(a) (a = 0 is the front, angle from the top in radians), with a rolled edge. Helmets
function cap(r, lim, { seg = 24, rings = 6, lip = .022, back = 0 } = {}) {
  const P = [], I = [], rows = rings + 3; const at = (a, th, k) => { const s = Math.sin(th) * k, z = Math.cos(a) * s; return [Math.sin(a) * s * r[0], Math.cos(th) * k * r[1], z * r[2] - (z < 0 ? back * z * z : 0)]; };
  for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) { const a = i / seg * TAU, L = lim(a > Math.PI ? a - TAU : a), m = lip / r[0]; P.push(...(j <= rings ? at(a, L * Math.max(.0001, j / rings), 1) : j === rings + 1 ? at(a, L + m * .6, 1 + m * .5) : j === rings + 2 ? at(a, L + m * .7, 1 - m * .6) : at(a, L - m, 1 - m * 1.6))); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; I.push(a, a + seg, b, b, a + seg, b + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I); return K.smooth(g);
}
const egg = (r, fn, seg = 20, rows = 14) => { const g = new THREE.SphereGeometry(1, seg, rows); K.lumpy(g, (v) => { v.set(v.x * r[0], v.y * r[1], v.z * r[2]); fn?.(v); }); return g; };
function goggle(B, joint, side, r, frame, at) { // one eyepiece: padded cup, bright rim, big lens with the eye on it
  B.put('satin', joint, toZ(K.lathe([[r * 1.12, -r * .55], [r * 1.2, -r * .2], [r * 1.14, 0]], { seg: 14, smoothing: 1 })), NAVY, at);
  B.put('metal', joint, toZ(K.lathe([[r * 1.13, -r * .08], [r * 1.26, r * .02], [r * 1.24, r * .2], [r * 1.05, r * .26], [r * .96, r * .12]], { seg: 16, smoothing: 1 })), frame, at);
  const P = [0, 0, r * .34], U = [.5, .5], I = [], S = 16; for (let j = 1; j <= 3; j++) for (let i = 0; i < S; i++) { const a = i / S * TAU, q = j / 3; P.push(Math.cos(a) * r * q, Math.sin(a) * r * q, r * (.12 + .22 * (1 - q * q))); U.push(.5 + Math.cos(a) * q * .49, .5 + Math.sin(a) * q * .49); const i2 = (i + 1) % S; if (j === 1) I.push(0, 1 + i, 1 + i2); else { const b = 1 + (j - 2) * S, c = 1 + (j - 1) * S; I.push(b + i, c + i, c + i2, b + i, c + i2, b + i2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); B.put('face', joint, cell(g, side < 0 ? 'lensL' : 'lensR'), null, at);
}
const strap = (B, joint, y, r, color, o = {}) => { const P = [], A = o.from ?? .95; for (let i = 0; i <= 10; i++) { const a = mix(A, TAU - A, i / 10); P.push(V3(Math.sin(a) * r[0], y + (o.tilt || 0) * Math.cos(a), Math.cos(a) * r[1] + (o.cz || 0))); } B.put('satin', joint, K.tube(P, .012, .028, { seg: 5, rings: 18 }), color); };
const sticker = (B, joint, target, name, o) => { const g = K.decal(target, { nx: 6, ny: 6, lift: .005, ...o }), used = new Set(g.index.array); if (used.size) B.put('face', joint, cell(compact(g), name), null); };
function compact(g) { const map = new Map(), idx = [...g.index.array].map((i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i); }), out = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) { const a = g.attributes[n], d = new Float32Array(map.size * a.itemSize); for (const [i, j] of map) for (let c = 0; c < a.itemSize; c++) d[j * a.itemSize + c] = a.getComponent(i, c); out.setAttribute(n, new THREE.BufferAttribute(d, a.itemSize)); } out.setIndex(idx); return out; }

// ---------- body: everyone shares the skeleton, nobody shares a head. Space: the seat is the origin, +Z ahead
const UP = .21, FORE = .2;
function body(B, W, kind) {
  const b = W.belly, sx = W.shX;
  B.put('cloth', 'spine', K.shadeBelow(K.loft([[-.13, .13 * b, .12 * b, .01], [-.06, .19 * b, .16 * b, .01], [.08, .2 * b, .175 * b, .02], [.24, .19 * b + .01, .155 * b, .01], [.34, sx * .95, .125 * b, 0], [.4, .12, .1, 0], [.42, .07, .07, 0]], { seg: 16, rings: 7, capB: false }), -.1, .2, .74), W.suit);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const thick = kind === 'brannigan' ? 1.4 : kind === 'fenna' ? .9 : 1, bend = (x, y) => { const t = sstep(.045, -.045, y + UP); return [['arm' + k, 1 - t], ['fore' + k, t]]; }, end = -(UP + FORE);
    // sleeve bends at the elbow; legs only show when they stand up, so they stay simple
    B.put(kind === 'dot' ? 'skin' : 'cloth', bend, K.loft([[end + .0, .05 * thick, .05 * thick], [end + .05, .056 * thick, .056 * thick], [-UP, .062 * thick, .062 * thick], [-.06, .074 * thick, .074 * thick], [.03, .07 * thick, .07 * thick], [.07, .03 * thick, .03 * thick]], { seg: 10, rings: 8, capA: false }), kind === 'brannigan' || kind === 'dot' ? W.skin : W.suit, null, 'arm' + k);
    if (kind === 'brannigan' || kind === 'dot') B.put('cloth', 'arm' + k, K.loft([[-.1, .096 * thick, .096 * thick], [-.08, .108 * thick, .108 * thick], [-.02, .1 * thick, .1 * thick], [.05, .08 * thick, .085 * thick], [.09, .03, .03]], { seg: 10, rings: 4 }), W.suit);
    B.put('cloth', 'hips', K.tube([V3(s * .07 * b, 0, .02), V3(s * .12, .01, .2), V3(s * .13, -.05, .29), V3(s * .13, -.22, .32)], (v) => mix(.09, .06, v), (v) => mix(.09, .06, v), { seg: 7, rings: 6 }), W.suit); B.put('satin', 'hips', K.ball(.07, .055, .11, 6), INK, { p: [s * .13, -.255, .36] });
    if (kind === 'mabel') { // wing tips: three fat feathers and a thumb, tucked like fingers
      for (const [x, l, r] of [[-.036, .13, .2], [0, .155, 0], [.036, .125, -.2]]) B.put('skin', 'hand' + k, K.loft([[-l, .008, .01], [-l * .8, .024, .022], [-l * .35, .032, .03], [.02, .028, .028]], { seg: 7, rings: 4 }), W.hand, { p: [x * .9, 0, 0], r: [-.35, 0, -r] });
      B.put('skin', 'hand' + k, K.loft([[-.08, .008, .008], [-.05, .022, .02], [0, .024, .022]], { seg: 6, rings: 3 }), W.hand, { p: [-s * .035, -.005, -.02], r: [.5, 0, -s * .5] });
      B.put('cloth', 'fore' + k, K.loft([[-FORE - .025, .05, .05], [-FORE - .03, .074, .074], [-FORE + .02, .084, .084], [-FORE + .07, .074, .074], [-FORE + .075, .05, .05]], { seg: 12, rings: 5 }), W.trim);
    } else {
      const h = kind === 'brannigan' ? 1.35 : kind === 'dot' ? .95 : 1.12;
      B.put(kind === 'dot' ? 'skin' : 'satin', 'hand' + k, K.loft([[-.115, .02, .02], [-.1, .045, .042], [-.055, .058, .054], [-.01, .05, .048], [.02, .044, .044]], { seg: 10, rings: 5 }), W.hand, { s: h }); B.put(kind === 'dot' ? 'skin' : 'satin', 'hand' + k, K.ball(.022, .042, .024, 6), W.hand, { p: [-s * .05 * h, -.045 * h, -.02], r: [.3, 0, -s * .5], s: h });
      for (const x of [-.026, .026]) B.put(kind === 'dot' ? 'skin' : 'satin', 'hand' + k, K.ball(.024, .034, .03, 6), W.hand, { p: [x * h, -.09 * h, -.028 * h], s: h });
      if (kind !== 'dot') B.put('satin', 'hand' + k, K.lathe([[.045, -.01], [.066, .0], [.072, .05], [.05, .056]], { seg: 12, smoothing: 1 }), kind === 'brannigan' ? INK : W.trim, { s: h });
    }
  }
}

// ---------- the four heads
const HEADS = {
  mabel(B, W) {
    // sheepskin collar, checkered-flag scarf, long neck
    B.put('cloth', 'spine', K.ring(.355, .125, .115, .062, .05, { seg: 7, rings: 18, tilt: -.02 }), W.trim); B.put('metal', 'spine', K.rbox(.018, .3, .02, .008, 1), BRASS, { p: [0, .16, .192], r: [-.06, 0, 0] });
    const nk = (x, y) => { const a = sstep(.12, .24, y), b = sstep(.3, .42, y); return [['neck1', 1 - a], ['neck2', a * (1 - b)], ['head', a * b]]; };
    B.put('skin', nk, K.loft([[-.06, .12, .115], [.02, .112, .106], [.1, .098, .094], [.2, .088, .086], [.3, .09, .088], [.4, .11, .106], [.48, .125, .12]], { seg: 13, rings: 9, capB: false }), W.skin, null, 'neck1');
    B.put('cloth', 'neck1', flag(K.ring(.035, .128, .12, .04, .056, { seg: 8, rings: 24, tilt: .014 }), 8, 24, 2, 2), null);
    for (const [n, L] of [['a', .68], ['b', .56]]) { const lay = (x, y) => { const a = sstep(.2, .3, y), b = sstep(.4, .52, y); return [['sc1' + n, 1 - a], ['sc2' + n, a * (1 - b)], ['sc3' + n, a * b]]; }; B.put('cloth', lay, checked(L), null, { r: [0, n === 'a' ? .75 : -.75, 0] }, 'sc1' + n); }
    // head: an egg with full cheeks, tuft at the back
    B.put('skin', 'head', egg([.178, .19, .195], (v) => { const c = Math.exp(-(((v.y + .06) / .09) ** 2)); v.x *= 1 + .1 * c; v.z += .02 * c * (v.z > 0 ? 1 : 0); }).translate(0, .15, 0), W.skin);
    const beak = (S) => toZ(K.loft(S, { seg: 14, rings: 9 }));
    B.put('gloss', 'head', beak([[-.05, .085, .07, 0], [.03, .092, .066, -.0], [.1, .078, .044, .012], [.18, .072, .03, .02], [.25, .066, .026, .012], [.285, .04, .018, .008], [.295, .012, .008, .006]]), '#ff9a26', { p: [0, .112, .17], r: [.08, 0, 0] });
    B.put('gloss', 'jaw', beak([[-.04, .07, .03, 0], [.04, .074, .03, 0], [.13, .06, .022, -.006], [.2, .054, .016, -.012], [.235, .03, .01, -.014], [.24, .01, .006, -.014]]), '#f07c1a'); B.put('satin', 'jaw', K.ball(.045, .014, .085, 9), TONGUE, { p: [0, .024, .1] });
    for (const s of [-1, 1]) B.put('satin', 'head', K.ball(.009, .016, .008, 6), '#a94a10', { p: [s * .032, .128, .3], r: [-1.2, s * .3, 0] });
    // flying helmet: soft cap with ear flaps, a cream racing stripe, goggles
    B.put('satin', 'helm', cap([.206, .212, .222], (a) => { const q = Math.abs(a); return mix(.92, 2.15, sstep(.72, 1.3, q)) - .3 * sstep(1.9, 2.8, q); }, { seg: 22, rings: 6 }), '#2f7df0');
    B.put('satin', 'helm', K.tube([-.9, -.45, 0, .45, .9, 1.35, 1.7].map((a) => V3(0, Math.cos(a) * .216, -Math.sin(a) * .226)), .04, .012, { seg: 5, rings: 10, up: V3(0, 1, .3) }), W.trim);
    for (const s of [-1, 1]) { B.put('metal', 'helm', K.lathe([[.045, 0], [.04, .014], [0, .02]], { seg: 10, smoothing: 1 }), BRASS, { p: [s * .204, -.02, -.02], r: [0, 0, -s * Math.PI / 2] }); }
    for (const [x, l] of [[-.05, .13], [0, .19], [.05, .13]]) B.put('skin', 'helm', K.lock([V3(x * .5, .1, -.17), V3(x, .13, -.24), V3(x * 1.7, .16 + l * .2, -.24 - l * .8)], .034, .026, { seg: 6, rings: 5 }), W.skin);
    strap(B, 'helm', .025, [.21, .226], NAVY, { tilt: .02 });
    for (const [k, s] of [['L', -1], ['R', 1]]) goggle(B, 'eye' + k, s, .098, BRASS); B.put('metal', 'head', K.tube([V3(-.03, .226, .206), V3(0, .236, .21), V3(.03, .226, .206)], .014, .014, { seg: 6, rings: 2 }), BRASS);
  },
  brannigan(B, W) {
    // studded collar, a head like an anvil
    B.put('satin', 'spine', K.ring(.375, .17, .15, .04, .04, { seg: 6, rings: 16 }), INK); for (let i = 0; i < 7; i++) { const a = (i - 3) * .5; B.put('metal', 'spine', K.lathe([[.026, 0], [.018, .025], [0, .055]], { seg: 6, smoothing: 1 }), STEEL, { p: [Math.sin(a) * .2, .375, Math.cos(a) * .18], r: [Math.PI / 2 * Math.cos(a), 0, -Math.PI / 2 * Math.sin(a)] }); }
    B.put('skin', 'head', K.loft([[-.12, .15, .14], [.1, .16, .15]], { seg: 14, rings: 2, capA: false, capB: false }), W.skin);
    const h = K.sculpt([{ t: 'ball', p: [0, .2, -.02], r: [.235, .2, .22] }, { t: 'ball', p: [0, .1, .22], r: [.185, .13, .17], k: .1 }, { t: 'ball', p: [.13, .06, .12], r: [.1, .09, .12], k: .08 }, { t: 'ball', p: [0, .17, .32], r: [.1, .07, .08], k: .06 }], { res: 13, mirror: true });
    B.put('skin', 'head', K.tint(h.clone(), (x, y, z) => { const k = mix(.8, 1.04, sstep(-.04, .2, y)); return [k, k, k + (1 - k) * .3]; }), W.skin);
    sticker(B, 'head', h, 'mouth', { from: [0, .06, 1], dir: [0, 0, -1], w: .27, h: .15, nx: 9 });
    for (const s of [-1, 1]) B.put('satin', 'head', K.ball(.02, .015, .012, 7), '#4a5686', { p: [s * .075, .165, .39], r: [0, s * .5, s * .5] });
    const horn = (p, r) => K.tube(p, (v) => r * Math.pow(1 - v, .72) + .004, (v) => r * Math.pow(1 - v, .72) + .004, { seg: 8, rings: 7, up: V3(1, 0, 0) });
    B.put('gloss', 'head', K.gradY(horn([V3(0, .17, .35), V3(0, .22, .42), V3(0, .285, .465), V3(0, .36, .465)], .06), .17, .33, '#f0c98c', '#fffaf0'), '#ffffff'); B.put('gloss', 'head', K.tint(horn([V3(0, .19, .25), V3(0, .235, .285), V3(0, .275, .29)], .032), () => '#f6dcab'), '#ffffff');
    for (const [k, s] of [['L', -1], ['R', 1]]) { goggle(B, 'eye' + k, s, .09, '#ffcb2e'); // little ears poke out of the helmet
      B.put('skin', 'ear' + k, K.loft([[-.03, .03, .03], [.05, .056, .035], [.11, .045, .025], [.16, .008, .008]], { seg: 9, rings: 6 }), W.skin); B.put('skin', 'ear' + k, K.loft([[0, .015, .01], [.05, .034, .012], [.1, .026, .008], [.13, .004, .004]], { seg: 7, rings: 5 }), '#d9829a', { p: [0, .0, .028] }); }
    B.put('metal', 'head', K.tube([V3(-.04, .295, .232), V3(0, .3, .238), V3(.04, .295, .232)], .014, .014, { seg: 6, rings: 2 }), '#ffcb2e');
    const hl = cap([.262, .235, .25], (a) => { const q = Math.abs(a); return mix(.8, 1.95, sstep(.75, 1.3, q)); }, { seg: 20, rings: 5, lip: .03 }); B.put('gloss', 'helm', hl.clone(), '#2f3148');
    // a stiff yellow brush over the top: a wall of colour from in front, behind and the side
    { const P = [], I = [], N = 16; for (let i = 0; i <= N; i++) { const u = i / N, a = mix(-.72, 2.1, u), h = .03 + .125 * Math.pow(S(Math.PI * (.12 + .82 * Math.pow(u, .8))), .7), c = Math.cos(a), z = -S(a), w = .042; for (const [x, r] of [[-w * .8, .0], [-w, h * .55], [-w * 1.1, h * .92], [0, h + .012], [w * 1.1, h * .92], [w, h * .55], [w * .8, .0]]) P.push(x, c * (.228 + r), z * (.243 + r)); }
      for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) { const a = i * 7 + k; I.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); } for (const e of [0, N * 7]) for (let k = 1; k < 6; k++) e ? I.push(e, e + k, e + k + 1) : I.push(e, e + k + 1, e + k);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I); let q = K.crease(K.flip(g), 50); // bristles: every other slice a shade deeper
      B.put('cloth', 'crest', K.tint(q, (x, y, zz) => { const a = Math.atan2(-zz, y), r = Math.hypot(y, zz); return r < .275 ? '#e8902a' : Math.floor((a + .72) / .176) % 2 ? '#ffb81e' : '#ffd84a'; }), null); }
    B.put('gloss', 'helm', K.tube([-.85, -.4, .1, .6, 1.1, 1.6, 2.05].map((a) => V3(0, Math.cos(a) * .238, -Math.sin(a) * .254)), .055, .014, { seg: 6, rings: 12, up: V3(0, 1, .3) }), '#ff5a2e');
    strap(B, 'helm', .045, [.266, .254], '#ff5a2e', { tilt: .015 });
    for (const s of [-1, 1]) sticker(B, 'helm', hl, 'badge', { from: [s, -.01, -.1], dir: [-s, 0, 0], w: .15, h: .15, nx: 5, ny: 5 });
  },
  fenna(B, W) {
    B.put('cloth', 'spine', K.ring(.365, .105, .1, .045, .045, { seg: 8, rings: 16, tilt: -.015 }), W.trim); B.put('satin', 'spine', K.tube([V3(-.15, .3, .1), V3(-.05, .15, .175), V3(.1, .02, .175)], .03, .008, { seg: 5, rings: 5, up: V3(0, .3, 1) }), W.trim);
    const CREAM = '#fff4dc', h = egg([.205, .18, .19], (v) => { const c = Math.exp(-(((v.y + .045) / .07) ** 2)); v.x *= 1 + .2 * c * sstep(.02, .15, Math.abs(v.x)); v.x *= 1 - .25 * sstep(-.05, -.18, v.y); }, 22, 14).translate(0, .16, 0);
    B.put('skin', 'head', K.loft([[-.06, .07, .07], [.06, .075, .075]], { seg: 10, rings: 1, capA: false, capB: false }), W.skin);
    B.put('skin', 'head', h.clone(), W.skin);
    const mz = toZ(K.loft([[-.06, .125, .092, .01], [.04, .1, .07, .0], [.11, .062, .046, -.008], [.16, .034, .028, -.014], [.175, .012, .012, -.014]], { seg: 14, rings: 9 }), { p: [0, .098, .14] }); B.put('skin', 'head', mz.clone(), CREAM);
    B.put('gloss', 'head', K.ball(.033, .024, .024, 9), INK, { p: [0, .122, .31] });
    sticker(B, 'head', mz, 'mouth', { from: [0, -.42, .8], dir: [0, .52, -.58], w: .17, h: .11, nx: 9 });
    for (const s of [-1, 1]) for (const [y, l] of [[.12, .1], [.07, .085]]) B.put('skin', 'head', K.lock([V3(s * .17, y, .03), V3(s * .22, y - .005, .015), V3(s * (.2 + l), y - .035, -.015)], .034, .03, { seg: 6, rings: 5 }), CREAM);
    // the ears: as tall as the rest of the head twice over
    for (const [k, s] of [['L', -1], ['R', 1]]) {
      goggle(B, 'eye' + k, s, .088, W.trim); const w = (x, y) => { const a = sstep(.2, .34, y); return [['ear' + k, 1 - a], ['tip' + k, a]]; };
      const E = [[-.05, .05, .045, 0], [.03, .078, .052, 0], [.14, .13, .05, -.005], [.26, .14, .042, -.012], [.38, .102, .032, -.012], [.48, .045, .02, -.002], [.53, .006, .006, .01]];
      B.put('skin', w, K.tint(K.loft(E, { seg: 12, rings: 10 }), (x, y) => (y > .43 ? .62 : 1)), W.skin, null, 'ear' + k);
      B.put('skin', w, K.loft([[.03, .03, .012, .044], [.14, .094, .016, .036], [.26, .1, .014, .024], [.36, .068, .01, .016], [.43, .012, .004, .014]], { seg: 8, rings: 8 }), '#ff9fa6', null, 'ear' + k);
    }
    B.put('metal', 'head', K.tube([V3(-.03, .214, .2), V3(0, .22, .206), V3(.03, .214, .2)], .014, .014, { seg: 6, rings: 2 }), W.trim);
    const hl = cap([.222, .205, .218], (a) => { const q = Math.abs(a); return mix(.82, 1.6, sstep(.72, 1.35, q)); }, { seg: 22, rings: 6, lip: .026 }); B.put('gloss', 'helm', hl.clone(), W.trim);
    B.put('gloss', 'helm', K.tube([-.9, -.4, .1, .6, 1.1, 1.75].map((a) => V3(0, Math.cos(a) * .209, -Math.sin(a) * .222)), .038, .012, { seg: 6, rings: 12, up: V3(0, 1, .3) }), CREAM);
    for (const s of [-1, 1]) B.put('satin', 'helm', K.lathe([[.1, -.02], [.102, .012], [.082, .022], [.07, .0]], { seg: 14, smoothing: 1 }), INK, { p: [s * .125, .145, -.01], r: [0, 0, -s * .62], s: [1, 1, .72] });
    strap(B, 'helm', .02, [.226, .224], INK, { tilt: .015 }); sticker(B, 'helm', hl, 'badge', { from: [0, .0, -1], dir: [0, 0, 1], w: .17, h: .17, nx: 5, ny: 5 });
  },
  dot(B, W) {
    B.put('cloth', 'spine', K.ring(.36, .11, .1, .036, .04, { seg: 8, rings: 18 }), W.trim);
    B.put('skin', 'head', K.loft([[-.08, .085, .085], [.02, .08, .085], [.1, .09, .1]], { seg: 12, rings: 3, capA: false, capB: false }), W.skin);
    const h = K.sculpt([{ t: 'ball', p: [0, .16, .0], r: [.17, .15, .19] }, { t: 'ball', p: [0, .1, .17], r: [.12, .085, .13], k: .09 }, { t: 'ball', p: [.13, .2, .05], r: [.085, .09, .09], k: .05 }], { res: 14, mirror: true });
    B.put('skin', 'head', K.tint(h.clone(), (x, y) => { const t = sstep(.09, .05, y); return [mix(1, 1.25, t), mix(1, 1.75, t), mix(1, .92, t)]; }), W.skin);
    sticker(B, 'head', h, 'mouth', { from: [0, .085, 1], dir: [0, 0, -1], w: .23, h: .13, nx: 9 });
    for (const s of [-1, 1]) B.put('satin', 'head', K.ball(.009, .009, .008, 6), '#5a2a9c', { p: [s * .035, .15, .288] });
    // turret eyes, each with its own goggle
    for (const [k, s] of [['L', -1], ['R', 1]]) { B.put('skin', 'eye' + k, toZ(K.lathe([[.115, -.07], [.118, -.02], [.108, .03], [.095, .06]], { seg: 14, smoothing: 1 })), W.skin); goggle(B, 'eye' + k, s, .082, W.trim, { p: [0, 0, .085] }); }
    // teardrop helmet over the crest: from behind it is one big orange drop
    const hl = cap([.17, .19, .2], (a) => { const q = Math.abs(a); return mix(.95, 1.62, sstep(.5, 1.5, q)); }, { seg: 20, rings: 8, lip: .024 }); const drop = (v) => { const k = sstep(.06, -.2, v.z); v.z -= .3 * k * k; v.y += .19 * k * k; v.x *= 1 - .45 * k * k; const e = sstep(-.3, -.52, v.z); v.x *= 1 - .75 * e; v.y = mix(v.y, .235, .7 * e); v.z -= .05 * e; }; K.lumpy(hl, drop); const crest = egg([.155, .172, .185], null, 12, 8); K.lumpy(crest, (v) => { v.y = Math.max(v.y, -.03); drop(v); v.y -= .012; v.z *= .95; }); B.put('skin', 'helm', crest, W.skin);
    B.put('gloss', 'helm', hl.clone(), W.trim); B.put('gloss', 'helm', K.tube([V3(0, .15, .13), V3(0, .196, .03), V3(0, .215, -.08), V3(0, .252, -.24), V3(0, .262, -.4)], (v) => .034 * (1 - .6 * v), .014, { seg: 6, rings: 10 }), '#fff6e4');
    strap(B, 'head', .235, [.155, .19], INK, { tilt: 0, cz: -.02 });
    for (const s of [-1, 1]) sticker(B, 'helm', hl, 'badge', { from: [s, .09, -.13], dir: [-s, 0, 0], w: .13, h: .13, nx: 5, ny: 5 });
    B.put('satin', 'tongue', toZ(K.loft([[0, .022, .014], [.8, .018, .012], [.9, .045, .035], [1, .05, .042], [1.06, .015, .015]], { seg: 8, rings: 10 })), TONGUE);
    // tail: over the side of the seat, then a proud coil
    const T = [V3(0, -.1, 0), V3(.03, .06, -.01), V3(.07, .2, -.01)]; for (let i = 0; i <= 14; i++) { const u = i / 14, a = Math.PI + .1 - u * 8.4, r = mix(.17, .045, u); T.push(V3(.27 + Math.cos(a) * r, .33 - Math.sin(a) * -r * 1, -.01)); }
    B.put('skin', 'tail', K.tint(K.tube(T, (v) => mix(.062, .02, v), (v) => mix(.055, .02, v), { seg: 8, rings: 26, up: V3(0, 0, 1) }), () => 1), W.skin);
  },
};
// racing-flag squares on a tube or loft: one flat colour per patch of the grid
function flag(g, seg, rings, a, b) { const q = g.toNonIndexed(), n = q.attributes.position.count, c = new Float32Array(n * 3), A = new THREE.Color('#fffaf0'), D = new THREE.Color('#23253a'); for (let i = 0; i < n; i++) { const f = Math.floor(i / 6), j = Math.min(rings - 1, Math.floor(f / seg)), o = (Math.floor((f % seg) / a) + Math.floor(j / b)) % 2 ? D : A; c.set([o.r, o.g, o.b], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return K.weld(q); }
const checked = (L) => flag(K.loft([[0, .03, .02], [.05, .055, .022], [L * .5, .066, .018], [L - .02, .084, .016], [L, .08, .01]], { seg: 8, rings: 12 }), 8, 12, 1, 2);

// ---------- the driver's own aerial on the tail: Mabel's is a metronome, Brannigan's a boxing glove, Fenna's a bolt, Dot's a target
function aerial(B, kind) {
  B.put('satin', 'whip', K.lathe([[.05, -.05], [.055, .02], [.035, .05], [.02, .1]], { seg: 10, smoothing: 1 }), NAVY); const w = (x, y) => { const a = sstep(.25, .55, y); return [['whip', 1 - a], ['whip2', a]]; };
  B.put('metal', w, K.loft([[.05, .013, .013], [.3, .012, .012], [.6, .01, .01], [.92, .008, .008]], { seg: 6, rings: 6 }), STEEL, null, 'whip');
  const top = { p: [0, .5, 0] };
  if (kind === 'mabel') { B.put('metal', 'whip2', K.extrude([[-.045, -.07], [.045, -.07], [.085, .07], [-.085, .07]], .07, { bevel: .014, bevelSeg: 1 }), BRASS, { p: [0, .3, 0] }); B.put('gloss', 'whip2', K.ball(.034, .034, .034, 9), '#ff5a4e', { p: [0, .54, 0] }); }
  if (kind === 'brannigan') { B.put('gloss', 'whip2', K.merge([K.loft([[-.01, .05, .05], [.03, .074, .07], [.1, .094, .088], [.17, .078, .072], [.205, .03, .03]], { seg: 12, rings: 7 }), K.ball(.034, .058, .04, 8).translate(-.088, .075, .025)]), '#ee3f35', top); B.put('satin', 'whip2', K.lathe([[.05, -.05], [.064, -.04], [.064, .02], [.05, .03]], { seg: 10, smoothing: 1 }), '#fff6e4', top); }
  if (kind === 'fenna') B.put('gloss', 'whip2', K.extrude([[.05, .2], [-.09, -.01], [-.01, -.01], [-.05, -.16], [.09, .06], [.01, .06]].map(([x, y]) => [x, y]), .045, { bevel: .01, bevelSeg: 1 }), '#ee3f35', { p: [0, .55, 0], s: 1.15 });
  if (kind === 'dot') { B.put('gloss', 'whip2', toZ(K.lathe([[0, -.02], [.12, -.02], [.13, 0], [.12, .02], [0, .02]], { seg: 18, smoothing: 1 })), '#fffaf0', top); for (const s of [-1, 1]) { const c = new THREE.CircleGeometry(.112, 16); if (s < 0) c.rotateY(Math.PI); c.translate(0, 0, s * .0215); B.put('face', 'whip2', cell(c, 'badge'), null, top); } }
}

// ---------- the whole racer
export function buildRival(opts = {}) {
  const kind = who(opts), W = RIVALS[kind], M = buildKart({ ...W.kart, ...(opts.color ? { color: opts.color } : {}), ...(opts.number != null ? { number: opts.number } : {}) }), D = new K.Model('driver'), g = new THREE.Group(); g.name = 'kart_rival'; g.add(M.root); M.J.seat.add(D.root); D.root.scale.setScalar(SIZE); const HK = { mabel: 1.58, brannigan: 1.28, fenna: 1.44, dot: 1.46 }[kind];
  const J = (n, p, at, r) => D.joint(n, p, at, r); J('hips', null, [0, 0, 0]); J('spine', 'hips', [0, .06, -.03]);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J('arm' + k, 'spine', [s * W.shX, .31, 0]); J('fore' + k, 'arm' + k, [0, -UP, 0]); J('hand' + k, 'fore' + k, [0, -FORE, 0]); }
  if (kind === 'mabel') { J('neck1', 'spine', [0, .37, 0]); J('neck2', 'neck1', [0, .18, 0]); J('head', 'neck2', [0, .19, 0]); J('jaw', 'head', [0, .07, .165], [.1, 0, 0]); for (const [n, s] of [['a', -1], ['b', 1]]) { J('sc1' + n, 'neck1', [s * .045, .05, -.1], [-Math.PI / 2, 0, s * .0]); J('sc2' + n, 'sc1' + n, [0, .25, 0]); J('sc3' + n, 'sc2' + n, [0, .2, 0]); } }
  else J('head', 'spine', [0, kind === 'brannigan' ? .4 : .41, kind === 'brannigan' ? .02 : 0]);
  { const h = D.J.head; h.scale.setScalar(HK); h.userData.rest.s.setScalar(HK); }
  const E = { mabel: [.104, .218, .165, .3, -.06, .15], brannigan: [.118, .285, .205, .24, -.08, .2], fenna: [.1, .212, .158, .3, -.04, .16], dot: [.145, .215, .075, .62, -.1, .16] }[kind]; J('helm', 'head', [0, E[5], kind === 'brannigan' ? -.02 : 0]);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J('eye' + k, 'head', [s * E[0], E[1], E[2]], [E[4], s * E[3], 0]); if (kind === 'brannigan') J('ear' + k, 'helm', [s * .19, .15, -.03], [0, s * .3, -s * .5]); if (kind === 'fenna') { J('ear' + k, 'head', [s * .135, .32, -.01], [-.08, s * .22, -s * .5]); J('tip' + k, 'ear' + k, [0, .27, 0]); } }
  if (kind === 'brannigan') J('crest', 'helm', [0, 0, 0]); if (kind === 'dot') { J('tongue', 'head', [0, .075, .24]).userData.rest.s.set(.01, .01, .01); J('tail', 'hips', [.3, .3, -.42]); }
  D.joint('whip', M.J.body, [-.74, .68, -.86]); D.joint('whip2', 'whip', [0, .4, 0]);
  g.updateMatrixWorld(true); const B = new Bag(D); body(B, W, kind); HEADS[kind](B, W); aerial(B, kind); B.done(kind); D.root.name = 'driver';
  const R = { kind, W, M, D, group: g, name: W.name }; g.userData.model = R; g.userData.rival = R; return R;
}

// ---------- movement
const S = Math.sin, bump = (u, a, b) => (u <= a || u >= b ? 0 : S((u - a) / (b - a) * Math.PI)), hold = (u, a, b, f = .12) => sstep(a, a + f, u) * (1 - sstep(b - f, b, u));
const DOWN = V3(0, -1, 0), vA = V3(), vB = V3(), vC = V3(), vD = V3(), qA = new THREE.Quaternion();
// arm to a point given in the spine's space: elbow falls out and down
function arm(D, k, T, out = .7) {
  const s = k === 'L' ? -1 : 1, a = D.J['arm' + k], f = D.J['fore' + k], P = a.position, b = FORE + .05; vA.copy(T).sub(P); const d = clamp(vA.length(), .12, (UP + b) * .995); vA.normalize();
  const c = (UP * UP + d * d - b * b) / (2 * UP * d), h = Math.sqrt(Math.max(0, 1 - c * c)) * UP; vB.set(s * out, -1, -.25); vB.addScaledVector(vA, -vB.dot(vA)).normalize(); // elbow direction
  vC.copy(vA).multiplyScalar(c * UP).addScaledVector(vB, h); vD.copy(vA).multiplyScalar(d).sub(vC).normalize(); a.quaternion.setFromUnitVectors(DOWN, vC.normalize()); qA.copy(a.quaternion).invert(); f.quaternion.setFromUnitVectors(DOWN, vD.applyQuaternion(qA));
}
const KART_CLIP = { idle: 'idle', drive: 'drive', turn: 'drift', boost: 'boost', taunt: 'drive', spinout: 'idle', win: 'idle', bounced: 'bounced' };
export const RIVAL_ANIMS = ['idle', 'drive', 'turn', 'boost', 'taunt', 'spinout', 'win', 'bounced'];
export function poseRival(R, t, anim = 'idle') {
  const { M, D, kind } = R, kj = poseKart(M, t, KART_CLIP[anim] || 'idle'), J = D.rest(), root = M.root, mabel = kind === 'mabel';
  root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  // what the moment asks for; the shared part below turns it into joints
  const P = { lean: .04, side: 0, twist: 0, rise: 0, yaw: 0, nod: 0, tilt: 0, sq: 0, wind: .15, jaw: 0, ears: 0, eyes: 'cocky', mouth: 'smirk', L: null, R: null, wL: 0, wR: 0, hL: null, hR: null, helm: 0, tongue: 0, turL: 0, turR: 0, whip: 0, breath: S(t * 2.4) };
  const beat = S(t / 1.6 * TAU), G = (x, y, z) => V3(x, y, z); // Mabel's tempo: one swing each way in 1.6 s
  const roll = t % 3.2;
  if (anim === 'idle') { // on the grid: revs, drums the wheel, sizes you up
    const blip = bump(roll, 2.15, 2.6) + .7 * bump(roll, 2.6, 2.95), look = hold(roll, .35, 1.75, .25), drum = hold(roll, .3, 1.9, .2); P.yaw = .75 * look; P.tilt = .12 * look; P.nod = -.1 * look + .2 * blip; P.lean = .02 + .2 * blip; P.side = .05 * look; P.eyes = blip > .15 ? 'angry' : look > .5 ? (roll > 1.0 && roll < 1.12 ? 'shut' : 'right') : (roll < .1 ? 'shut' : 'cocky'); P.mouth = blip > .15 ? 'grin' : 'smirk'; P.ears = -.25 * blip + .06 * S(t * 14) * look;
    if (mabel) { P.tilt += .3 * beat * (1 - blip * .7) * (1 - look * .4); P.side += .05 * beat; } P.dR = .035 * Math.abs(S(t * 15)) * drum; P.whip = .1 * S(t * 25) * (.3 + blip); P.turL = .5 * S(t * 1.3); P.turR = -.6 * S(t * 1.7 + 1);
  } else if (anim === 'drive') {
    const st = kj.steerL.rotation.y, u = t % 4.2, peek = hold(u, 2.6, 3.5, .2); P.lean = .14; P.side = -st * .35; P.yaw = st * .7 + .55 * peek; P.tilt = -st * .5; P.nod = -.02 + .03 * S(t * 11.1); P.wind = 1; P.eyes = peek > .5 ? 'right' : u < .1 ? 'shut' : 'cocky'; P.ears = -.45; P.whip = -.25 + .06 * S(t * 11); P.turR = .5 * peek;
  } else if (anim === 'turn') { // throws the whole body into the corner, chin on the apex
    const u = (t % 3.2) / 3.2, sd = u < .5 ? 1 : -1, q = (u * 2) % 1, k = sstep(0, .22, q) * (1 - sstep(.84, 1, q)); P.lean = .14; P.side = sd * -.42 * k; P.yaw = sd * -.5 * k; P.tilt = sd * .3 * k; P.wind = 1; P.windSide = sd * .55 * k; P.eyes = k > .5 ? 'angry' : 'cocky'; P.mouth = k > .5 ? 'grin' : 'smirk'; P.ears = -.45; P.earSide = sd * .3 * k; P.whip = -.2; P.whipSide = sd * .3 * k + .05 * S(t * 30) * k; P.jaw = .22 * k;
  } else if (anim === 'boost') {
    const u = (t % 2.2) / 2.2, k = sstep(.13, .2, u) * (1 - sstep(.84, .97, u)), pre = bump(u, 0, .2); P.lean = .12 + .16 * pre - .2 * k; P.nod = .1 * pre - .1 * k + .02 * S(t * 50) * k; P.wind = .5 + 1.0 * k; P.eyes = k > .5 ? 'wide' : 'angry'; P.mouth = k > .5 ? 'grin' : 'smirk'; P.ears = -.5 - .35 * k; P.whip = -.2 - .4 * k + .05 * S(t * 45) * k; P.jaw = .5 * k; P.sq = -.05 * k;
  } else if (anim === 'taunt') { // alongside and past you: turns, gives you the business, turns back
    const u = t % 2.4, k = hold(u, .15, 2.1, .28), chat = Math.abs(S(u * 11)); root.position.x = .06 * S(t / 2.4 * TAU * 2) ; root.rotation.y = .05 * S(t / 2.4 * TAU * 2 + 1); P.lean = .06; P.wind = .9; P.yaw = 1.0 * k; P.twist = .35 * k; P.side = .16 * k; P.tilt = .14 * k * S(u * 8); P.eyes = k > .6 ? (u > 1.0 && u < 1.75 ? 'happy' : 'right') : 'cocky'; P.mouth = k > .5 ? 'grin' : 'smirk'; P.jaw = k * (.15 + .4 * chat); P.ears = -.3; P.wR = k; P.whip = -.2 + .08 * S(t * 11);
    if (mabel) { const w = S(u * TAU * 1.9); P.R = G(.42 + .1 * w, .62, .16); P.hR = [0, 0, .5 * w]; P.tilt = -.2 * w * k; } // tut, tut, tut: the wing keeps time
    else if (kind === 'brannigan') { const w = Math.abs(S(u * 9)); P.R = G(.54, .4 + .18 * w, .16); P.nod = .22 * (1 - w) * k; } // shakes a fist
    else if (kind === 'fenna') { const w = S(u * 17); P.R = G(.46 + .05 * w, .56, .08); P.hR = [0, 0, .7 * w]; P.earSide = .28 * S(u * 13) * k; P.ears = -.05; } // toodle-oo
    else { P.R = G(.36, .3, .24); P.turL = 1.1 * S(u * 7) * k; P.turR = 1.1 * S(u * 7 + 2) * k; P.tongue = 1.0 * (bump(u, .55, .85) + bump(u, 1.15, 1.5)); P.mouth = P.tongue > .02 ? 'oh' : P.mouth; } // the tongue comes out
  } else if (anim === 'spinout') { // three times round, then the world goes on turning for a while
    const L = 3.6, u = t % L, q = clamp(u / 1.7, 0, 1), e = 1 - (1 - q) ** 2.2, v = 1 - q, dz = hold(u, .25, 2.75, .2), after = hold(u, 1.6, 2.8, .25), shake = hold(u, 2.75, 3.25, .1); root.rotation.y = e * TAU * 3; root.position.y = .16 * bump(u, 0, .3); kj.body.rotation.z = -.14 * v * (u < 1.7 ? 1 : 0) * sstep(0, .15, u) + .09 * S((u - 1.7) * 15) * Math.exp(-(u - 1.7) * 4) * (u > 1.7 ? 1 : 0); for (const k of 'LR') { kj['steer' + k].rotation.y = .5 * hold(u, 0, 2.2, .3); kj['wheelF' + k].rotation.x = kj['wheelR' + k].rotation.x = -e * 5; }
    P.side = .4 * v * sstep(0, .15, u) * (u < 1.7 ? 1 : 0) + .16 * S(u * 5) * after; P.tilt = .3 * v * dz + .32 * S(u * 5 - .7) * after; P.nod = .12 * S(u * 5 + 1) * after + .1 * shake; P.yaw = .4 * S(u * 30) * shake; P.eyes = u < .25 ? 'wide' : dz > .2 ? 'dizzy' : 'angry'; P.mouth = u < 1.7 ? 'oh' : 'flat'; P.jaw = .5 * v + .1 * after; P.wind = .2 + .6 * v; P.windSide = 1.1 * v * dz; P.ears = -.2 * v; P.earSide = .4 * v * dz + .2 * S(u * 5) * after; P.whipSide = .5 * v * dz + .25 * S((u - 1.7) * 13) * Math.exp(-(u - 1.7) * 2.5) * (u > 1.7 ? 1 : 0); P.wL = hold(u, .05, 1.6, .2); P.L = G(-.42, .56 + .05 * S(u * 23), .05); P.helm = .02 * after; P.turL = 2 * S(u * 6) * after; P.turR = -2 * S(u * 5) * after;
  } else if (anim === 'win') { // up out of the seat, front wheels in the air, both arms to the crowd
    const L = 2.4, u = (t % L) / L, two = (u * 2) % 1, up = bump(two, .12, .92), pre = bump(two, 0, .16) - .5 * bump(two, .9, 1), a = .2 * up - .03 * pre, rr = M.kart.rr; root.rotation.x = -a; root.position.set(0, rr - (rr * Math.cos(a) - .8 * S(a)), -.8 + (.8 * Math.cos(a) + rr * S(a))); for (const k of 'LR') kj['wheelF' + k].rotation.x = t * 9;
    P.rise = .13 + .1 * up - .05 * pre; P.lean = -.02 + .14 * a; P.yaw = .5 * S(t / L * TAU); P.tilt = .14 * S(t / L * TAU * 2); P.nod = -.14 * up + a * .5; P.eyes = u > .45 && u < .95 ? 'happy' : 'cocky'; P.mouth = 'grin'; P.jaw = .3 + .3 * up; P.wL = P.wR = 1; const pump = .1 * up; const X = R.W.shX + .25; P.L = G(-X - .04 * S(t * 15), .6 + pump, .05); P.R = G(X + .04 * S(t * 15 + 1), .6 + pump, .05); P.ears = .1 + .15 * up; P.wind = .2 + .3 * up; P.whip = .3 * S(t * 11); P.sq = -.06 * up + .08 * pre; if (kind === 'dot') { P.turL = P.turR = .4 * S(t * 5); }
  } else if (anim === 'bounced') { // Pip lands 0.12 s in: flattened, boing, then furious
    const h = (t % BOUNCE_LOOP) - .12, sq = h < 0 ? 0 : h < .09 ? K.ease(h / .09) : K.jelly(h - .09, 2.9, 3.8), cross = hold(h, .5, 1.36, .14), late = (d, hz, dm) => (h < d ? 0 : Math.exp(-(h - d) * dm) * S((h - d) * hz * TAU)); P.sq = .75 * sq; P.lean = .04 + .1 * Math.max(0, sq); P.nod = .16 * sq - .14 * cross; P.yaw = .5 * cross; P.tilt = .09 * late(.1, 4, 3) + .05 * S(h * 26) * cross; P.eyes = h < 0 ? 'cocky' : h < .17 ? 'shut' : h < .48 ? 'wide' : h < 1.36 ? 'angry' : 'cocky'; P.mouth = h < 0 ? 'smirk' : h < .48 ? 'oh' : h < 1.36 ? 'flat' : 'smirk'; P.jaw = .6 * bump(h, .1, .5) + .32 * cross * Math.abs(S(h * 20)); P.helm = -.03 * Math.max(0, sq) + .13 * bump(h, .14, .46) + .02 * bump(h, .46, .6); P.helmTilt = .22 * late(.2, 3.2, 4); P.wR = cross; P.R = G(R.W.shX + .24, .47 + .1 * S(h * 30), .16); P.ears = -.5 * Math.max(0, sq) + .3 * late(.05, 4, 3.4); P.earSide = 0; P.earOut = .7 * Math.max(0, sq); P.whip = .5 * late(.02, 4, 3); P.wind = .15 + .4 * Math.max(0, -sq) + .5 * bump(h, .1, .5); P.turL = .8 * late(.1, 3, 2.4); P.turR = -.9 * late(.1, 3.6, 2.4);
  }
  // ---- body
  J.hips.position.y += P.rise; J.spine.rotation.set(P.lean, P.twist, -P.side); J.spine.scale.set(1 + .1 * P.sq, 1 - .16 * P.sq, 1 + .1 * P.sq); J.spine.position.y += .004 * P.breath;
  const HS = [1 + .14 * P.sq, 1 - .2 * P.sq, 1 + .14 * P.sq];
  if (mabel) { // a proud S; squashed, the neck folds like a spring
    const f = Math.max(-.25, P.sq); J.neck1.rotation.set(-.26 - .75 * f - P.lean * .4, P.yaw * .25, -P.tilt * .5 + P.side * .4); J.neck2.rotation.set(.42 + 1.45 * f, P.yaw * .35, -P.tilt * .35); J.head.rotation.set(-.2 - .7 * f + P.nod - P.lean * .4, P.yaw * .5, -P.tilt * .3 + P.side * .3); J.jaw.rotation.x += P.jaw * .75 - .02;
    for (const [n, s, ph] of [['a', -1, 0], ['b', 1, 1.1]]) { const w = clamp(P.wind, 0, 1.4), fl = .1 + .16 * w, sp = 5 + 9 * w, sd = (P.windSide || 0) * .5; J['sc1' + n].rotation.set(-Math.PI / 2 + .1 + .44 * Math.min(1, w) + .4 * fl * S(t * sp + ph), 0, s * .16 + sd + .5 * fl * S(t * sp * .7 + ph)); J['sc2' + n].rotation.set(-1.45 * (1 - Math.min(1, w)) + fl * S(t * sp - 1.1 + ph), 0, sd + .4 * fl * S(t * sp * .7 - 1 + ph)); J['sc3' + n].rotation.set(1.4 * fl * S(t * sp - 2.2 + ph), 0, sd * .6); }
  } else J.head.rotation.set(P.nod - P.lean * .7, P.yaw, -P.tilt + P.side * .7);
  J.head.scale.set(J.head.scale.x * HS[0], J.head.scale.y * HS[1], J.head.scale.z * HS[2]); J.helm.position.y += P.helm; J.helm.rotation.z = P.helmTilt || 0; J.helm.rotation.x = -(P.helmTilt || 0) * .5;
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    if (J['ear' + k]) { const fl = kind === 'fenna' ? 1 : .6, e = J['ear' + k], fli = anim === 'idle' && s < 0 ? .35 * bump(t % 2.7, 1.2, 1.38) : 0; e.rotation.x += P.ears * fl + .03 * S(t * 3 + s) + fli; e.rotation.z += -(P.earSide || 0) - s * (P.earOut || 0) * fl; if (J['tip' + k]) J['tip' + k].rotation.set(P.ears * .8 + P.wind * .1 * S(t * 19 + s) + .05 * S(t * 3 - .8 + s) - .3 * Math.max(0, P.sq), 0, -(P.earSide || 0) * .8 - s * .5 * (P.earOut || 0)); }
    if (kind === 'dot') { const o = P['tur' + k]; J['eye' + k].rotation.y += s * -.2 + .35 * o * .8; J['eye' + k].rotation.x += .3 * S(o * 2 + t * 1.1); }
    J['eye' + k].scale.setScalar(P.eyes === 'wide' ? 1.1 : 1);
  }
  if (J.crest) { J.crest.rotation.x = P.wind * -.02 + .06 * P.sq; J.crest.scale.y = 1 - .12 * P.sq + .02 * S(t * 13) * P.wind; }
  if (J.tongue && P.tongue > .02) { J.tongue.scale.set(1, 1, .62 * P.tongue); J.tongue.rotation.x = -.08; } if (J.tail) { J.tail.rotation.z = .08 * S(t * 2.6) + (P.whipSide || 0) * .5; J.tail.rotation.x = .3 * P.whip; J.tail.scale.setScalar(1 + .03 * S(t * 2.6 + 1)); }
  // the aerial whips late behind everything the kart does; Mabel's keeps the beat
  J.whip.rotation.set(P.whip * .35, 0, (P.whipSide || 0) * .4 + (mabel ? .16 * beat : .02 * S(t * 7))); J.whip2.rotation.set(P.whip * .8 + .03 * S(t * 9), 0, (P.whipSide || 0) * .7 + (mabel ? .2 * S(t / 1.6 * TAU - .5) : .03 * S(t * 7 - .8)));
  // ---- hands: on the wheel unless the moment says otherwise
  R.group.updateMatrixWorld(true); const inv = J.spine.matrixWorld.clone().invert();
  for (const [k, s] of [['L', -1], ['R', 1]]) { const T = M.J['grip' + k].getWorldPosition(V3()).applyMatrix4(inv); T.y += .02 + (k === 'R' ? P.dR || 0 : 0); const w = P['w' + k]; if (w && P[k]) { T.lerp(P[k], w); T.z += .1 * S(w * Math.PI); } arm(D, k, T, mix(.8, 1.4, w)); const e = P['h' + k]; J['hand' + k].rotation.set(w ? -.1 : -.35, 0, e ? e[2] * w : 0); }
  const want = sheet(kind, P.eyes, P.mouth); if (D.face.material.map !== want) D.face.material.map = want;
  return R;
}

export default {
  id: 'kart_rival', label: 'Kart Rival', family: 'Karts',
  blurb: 'The rival used to be a kart with a plain helmet in it. Now each rival is somebody: Metronome Mabel the haughty goose, Bash Brannigan the rhino, Flash Fenna the big-eared fox and Deadeye Dot the chameleon, each in their own colours and with their own way of teasing you.',
  build: (o) => buildRival(o).group, anims: RIVAL_ANIMS, animate: (g, t, { anim }) => poseRival(g.userData.rival, t, anim),
  variants: Object.entries(RIVALS).map(([driver, w]) => ({ label: w.name, opts: { driver } })),
  views: [
    { label: 'On the grid' },
    { label: 'Behind the rival', anims: ['drive', 'turn', 'boost', 'taunt', 'spinout', 'win', 'idle', 'bounced'], build: (o) => { const R = buildRival(o); R.group.rotation.y = Math.PI; return R.group; } },
    { label: 'Racing Pip', anims: ['drive', 'taunt', 'turn', 'boost', 'idle'], hitbox: [], build: (o) => { const g = new THREE.Group(), R = buildRival(o), P = buildKart({}); P.pip = seatPip(P, makePip()); R.group.position.set(-1.3, 0, .35); P.root.position.set(1.3, 0, -.35); g.add(R.group, P.root); g.userData.rival = R; g.userData.pipKart = P; g.userData.model = R; return g; },
      animate: (g, t, { anim, dt }) => { const P = g.userData.pipKart, clip = KART_CLIP[anim] || 'drive'; poseRival(g.userData.rival, t, anim); poseKart(P, t + (clip === 'drift' ? 0 : .7), clip); drivePip(P, P.pip, t + (clip === 'drift' ? 0 : .7), clip, dt); } },
  ],
  hitbox: (o) => { const h = { mabel: [.32, 1.24], brannigan: [.4, 1.06], fenna: [.34, .96], dot: [.36, .9] }[who(o)]; return [
    { type: 'box', size: [1.7, .64, 1.2], pos: [0, .24, 1.03], bouncy: true, note: 'bonnet and bumper' }, { type: 'box', size: [2.0, .8, 2.4], pos: [0, 0, 0], bouncy: true, note: 'wheels and cockpit' }, { type: 'box', size: [1.86, .72, .98], pos: [0, .28, -1.03], bouncy: true, note: 'rear and engine' },
    { type: 'box', size: [1.62, .16, .5], pos: [0, 1.16, -1.27], bouncy: true, note: 'wing' }, { type: 'capsule', size: h, pos: [0, .82, -.08], bouncy: true, note: 'the driver, head and helmet' }]; },
  bounce: 'Pip lands on the driver\'s head: the kart sinks on its springs and honks, the bonnet flies open, the driver is squashed flat with eyes shut, pops up again as the helmet jumps off and settles, then glares and shakes a fist. Mabel\'s neck folds like a spring; Fenna\'s ears fly out sideways.',
  notes: [
    'buildRival({ driver, color, number }) returns { group, M (the kart), D (the driver), kind, name }; poseRival(R, t, anim) moves both. driver is mabel, brannigan, fenna or dot; RIVALS lists their names, old personality ids (pacer, bully, rabbit, sniper), paint and number. color and number override the kart paint and race number, for the other personalities or a custom rival.',
    'idle is for the starting grid. turn slides one way and then the other; for a steady corner use the drive clip and add steer (kart joints steerL, steerR, wheel) and lean the driver (driver joint spine, rotation z).',
    'spinout spins the kart three times inside the clip and lasts 3.6 s, win rears up on the back wheels: play them without turning the group in code. taunt (2.4 s) is aimed at a racer on the +X side; mirror the group\'s x scale to taunt the other side only if a reversed race number is acceptable.',
    'Expressions are one shared picture per driver, eyes and mouth: R.D.face.material.map. Driver joints: spine, head, helm, eyeL, eyeR, arms, whip and whip2 (the aerial), Mabel neck1 neck2 jaw, Fenna earL earR, Dot tongue tail. Dot\'s tongue sticks out about 0.8 m and is only for show.',
    'bounced lands at 0.12 s, like the empty kart, with the honks at 0.12 s and 0.48 s.',
  ].join(' '),
};

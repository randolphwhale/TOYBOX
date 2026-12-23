// Racing Kart. One toy racer in three bodies: Sprocket (default), Bathtub and Wind-Up Mouse. `buildKart(opts)` returns the Model so
// that other pieces (rival drivers) can put someone in the seat; `poseKart(M, t, anim)` moves it.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, mix, clamp, sstep } = K;

export const KART_PAINTS = { red: '#ee3f35', blue: '#2f7df0', green: '#25b85a', yellow: '#ffc21a', purple: '#8f5cf0', orange: '#ff8420', pink: '#ff6fae', teal: '#1fbcb4', white: '#f6f3ea', black: '#343748' };
const CREAM = '#fff2d6', NAVY = '#2c2f42', TYRE = '#34374a', STEEL = '#d3dae6', BRASS = '#ffc83a';

// ---------- collecting parts: everything is one skinned mesh per finish, so a kart with 20 moving parts is a handful of draw calls
class Parts {
  constructor(M) { this.M = M; this.by = {}; }
  // geo in the joint's own space; color multiplies any shading already painted on
  put(finish, joint, geo, color = '#ffffff', at = null, world = false) {
    { const u = new Set(geo.index ? geo.index.array : []); if (geo.index && u.size < geo.attributes.position.count) geo = compact(geo); } // decals leave unused corners behind
    if (at) K.place(geo, at); K.tint(geo, () => color);
    this.M.root.updateMatrixWorld(true); if (!world) geo.applyMatrix4(this.M.at(joint).matrixWorld);
    const n = geo.attributes.position.count, names = this.names ??= Object.keys(this.M.J), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), k = names.indexOf(joint);
    for (let i = 0; i < n; i++) { si[i * 4] = k; sw[i * 4] = 1; } geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    (this.by[finish] ??= []).push(geo); return geo;
  }
  // the same, for a shape already drawn where it belongs in the whole kart
  set(finish, joint, geo, color) { return this.put(finish, joint, geo, color, null, true); }
  done(atlas) {
    for (const f in this.by) {
      const list = this.by[f], g = K.merge(list), used = this.names;
      if (f === 'decal') { g.deleteAttribute('color'); const m = this.M.skin(g, K.stickerMat(atlas, { finish: 'satin' }), used, { shadow: false, name: 'decals' }); m.renderOrder = 1; } else this.M.skin(g, K.mat('#ffffff', { finish: f }), used, { name: f });
    }
  }
}
function compact(g) { const map = new Map(), idx = [...g.index.array].map((i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i); }), out = new THREE.BufferGeometry(); for (const n in g.attributes) { const a = g.attributes[n], d = new Float32Array(map.size * a.itemSize); for (const [i, j] of map) for (let c = 0; c < a.itemSize; c++) d[j * a.itemSize + c] = a.getComponent(i, c); out.setAttribute(n, new THREE.BufferAttribute(d, a.itemSize)); } out.setIndex(idx); return out; }
// smooth curve through [x, value] keys, no overshoot
function curve(keys) {
  keys = [...keys].sort((a, b) => a[0] - b[0]); const n = keys.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => { if (x <= keys[0][0]) return keys[0][1]; if (x >= keys[n - 1][0]) return keys[n - 1][1]; let i = 0; while (x > keys[i + 1][0]) i++; const h = keys[i + 1][0] - keys[i][0], t = (x - keys[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
const geoOf = (pos, idx, nor = null, uv = null) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Array(pos.length / 3 * 2).fill(0), 2)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; };
const aimZ = (g, at) => K.place(K.place(g, { r: [Math.PI / 2, 0, 0] }), at); // lathe axis Y -> +Z
const aimX = (g, s = 1) => K.place(g, { r: [0, 0, -s * Math.PI / 2] }); // lathe axis Y -> outward X

// ---------- pictures: number roundel, headlamp lens, number plate. One small shared sheet
const DIGIT = { 0: [[[-.3, .3], [-.3, .62, 0, .62], [.3, .62, .3, .3], [.3, -.3], [.3, -.62, 0, -.62], [-.3, -.62, -.3, -.3], [-.3, .3]]], 1: [[[-.2, .38], [.06, .6], [.06, -.6]]], 2: [[[-.3, .3], [-.3, .62, 0, .62], [.32, .62, .32, .28], [.32, .02, -.32, -.58], [.34, -.58]]], 3: [[[-.28, .6], [.3, .6], [-.02, .12], [.34, .12, .34, -.24], [.34, -.62, -.02, -.62], [-.24, -.62, -.32, -.42]]], 4: [[[.14, -.6], [.14, .6], [-.36, -.24], [.36, -.24]]], 5: [[[.28, .6], [-.24, .6], [-.28, .08], [-.12, .18, .02, .18], [.34, .18, .34, -.22], [.34, -.62, -.02, -.62], [-.24, -.62, -.32, -.44]]], 6: [[[.24, .56], [-.3, .3, -.3, -.22], [-.3, -.62, .02, -.62], [.34, -.62, .34, -.24], [.34, .1, .02, .1], [-.3, .1, -.3, -.22]]], 7: [[[-.32, .6], [.34, .6], [.06, .1, -.08, -.6]]], 8: [[[0, .08], [-.28, .08, -.28, .34], [-.28, .62, 0, .62], [.28, .62, .28, .34], [.28, .08, 0, .08], [-.34, .08, -.34, -.26], [-.34, -.62, 0, -.62], [.34, -.62, .34, -.26], [.34, .08, 0, .08]]], 9: [[[-.24, -.56], [.3, -.3, .3, .22], [.3, .62, -.02, .62], [-.34, .62, -.34, .24], [-.34, -.1, -.02, -.1], [.3, -.1, .3, .22]]] };
function drawNumber(g, n, x, y, s, color, w = 0.26) { const t = String(n); [...t].forEach((c, i) => { g.save(); g.translate(x + (i - (t.length - 1) / 2) * s * 0.98, y); g.scale(s, s); for (const l of DIGIT[c] || []) K.line(g, l, color, w); g.restore(); }); }
const CELL = { roundel: [0, 0, .5, 1], lens: [.5, .5, .75, 1], plate: [.5, 0, 1, .5], mouth: [.75, .5, 1, 1] };
const cell = (geo, name) => { const [a, b, c, d] = CELL[name], u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, mix(a, c, u.getX(i)), mix(b, d, u.getY(i))); return geo; };
function sheet(C, number) {
  return K.paint(512, 256, (g) => {
    const at = (name, fn) => { const [a, b, c, d] = CELL[name], w = (c - a) * 512, h = (d - b) * 256; g.save(); g.beginPath(); g.rect(a * 512, (1 - d) * 256, w, h); g.clip(); g.translate((a + c) * 256, (1 - (b + d) / 2) * 256); g.scale(h / 2, -h / 2); g.lineCap = g.lineJoin = 'round'; fn(); g.restore(); };
    at('roundel', () => { // a cog: this kart is the Sprocket
      const p = []; for (let i = 0; i < 12; i++) for (const [o, r] of [[-.3, .84], [-.17, .97], [.17, .97], [.3, .84]]) { const a = (i + o) / 12 * TAU; p.push([Math.sin(a) * r, Math.cos(a) * r]); }
      K.poly(g, p, C.badge); K.oval(g, 0, 0, .76, .76, '#fffaf0'); if (number) drawNumber(g, number, 0, 0, String(number).length > 1 ? .66 : .86, NAVY);
    });
    at('lens', () => { K.oval(g, 0, 0, .98, .98, '#fff6cf'); K.oval(g, 0, -.03, .66, .66, '#ffd95a'); K.oval(g, 0, -.05, .45, .45, '#3a2f3c'); K.oval(g, .2, .24, .24, .2, '#ffffff'); K.oval(g, -.24, -.3, .1, .09, '#ffe9a0'); });
    at('plate', () => { K.poly(g, [[-1.9, -.86], [1.9, -.86], [1.9, .86], [-1.9, .86]], '#fffaf0'); if (number) drawNumber(g, number, 0, 0, 1.0, NAVY, .25); });
    at('mouth', () => { K.poly(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]], '#262838'); for (let i = -4; i <= 4; i++) K.line(g, [[i * .2, 1], [i * .2, -1]], '#c3ccdb', .075); });
    void (() => { const m = [[-.95, .62], [-.6, .86, 0, .86], [.6, .86, .95, .62], [.98, .1, .62, -.45], [.35, -.86, 0, -.86], [-.35, -.86, -.62, -.45], [-.98, .1, -.95, .62]]; K.poly(g, m, '#262838'); g.save(); K.poly(g, m, null); g.clip(); for (let i = -4; i <= 4; i++) K.line(g, [[i * .21, 1], [i * .19, -1]], '#aeb8cc', .055); g.restore(); K.line(g, m, C.gline, .1); });
  });
}

// ---------- wheels: fat tyre with chunky staggered tread and a sprocket hubcap
function lug(w, h, d) { const a = w / 2, b = d / 2, q = .72, P = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-a * q, h, -b * q], [a * q, h, -b * q], [a * q, h, b * q], [-a * q, h, b * q]], F = [[4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], pos = [], idx = []; for (const f of F) { const n = pos.length / 3; for (const i of f) pos.push(...P[i]); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); } const g = geoOf(pos, idx); g.computeVertexNormals(); return g; }
function cog(p) { // flat toothed plate, front and rim only (its back sits on the wheel)
  const n = p.length, at = (k, z) => p.map((q) => [q[0] * k, q[1] * k, z]), P = [...at(1, -.035), ...at(1, .022), ...at(.94, .035)].flat(), I = [], tri = THREE.ShapeUtils.triangulateShape(at(.94, 0).map((q) => new THREE.Vector2(q[0], q[1])), []);
  for (let i = 0; i < n; i++) for (const o of [0, n]) { const a = o + i, b = o + (i + 1) % n; I.push(a, a + n, b, b, a + n, b + n); } for (const f of tri) I.push(...f.map((i) => i + 2 * n)); const g = K.crease(geoOf(P, I), 40); return g;
}
function wheel(A, joint, s, r, w, C, o = {}) {
  const h = w / 2, t = .035, R = r - t, n = o.lugs || 8;
  A.put('satin', joint, aimX(K.lathe([[r * .6, -h], [R * .94, -h * .95], [R, -h * .78], [R, h * .78], [R * .94, h * .95], [r * .62, h]], { seg: 18, smoothing: 1 }), s), o.tyre || TYRE);
  for (const q of [-1, 1]) for (let i = 0; i < n; i++) { const a = (i + (q > 0 ? .5 : 0)) / n * TAU, g = lug(h * .86, t + .026, TAU * R / n * .62); K.place(g, { r: [0, q * .32, 0] }); K.place(g, { p: [q * h * .43, R - .026, 0] }); K.place(g, { r: [a, 0, 0] }); A.put('satin', joint, g, o.tread || '#444860'); }
  // hub: a dished cream plate, then the cog standing proud of the tyre
  A.put('gloss', joint, aimX(K.lathe([[r * .64, h * .9], [r * .6, h * 1.0], [r * .53, h * 1.03], [r * .46, h * .9], [0, h * .87]], { seg: 16, smoothing: 1 }), s), C.rim);
  const teeth = 7, p = []; for (let i = 0; i < teeth; i++) for (const [q, k] of [[-.27, .31], [-.15, .43], [.15, .43], [.27, .31]]) { const a = (i + q) / teeth * TAU; p.push([Math.sin(a) * r * k, Math.cos(a) * r * k]); }
  A.put('gloss', joint, K.place(cog(p), { p: [s * h * .98, 0, 0], r: [0, s * Math.PI / 2, 0] }), C.accent);
  A.put('gloss', joint, aimX(K.lathe([[r * .17, h * 1.0], [r * .16, h * 1.2], [0, h * 1.33]], { seg: 9, smoothing: 1 }), s), C.main);
}

// ---------- shared cockpit furniture
function steering(A, C, tilt) {
  A.put('satin', 'wheel', K.place(new THREE.TorusGeometry(.185, .034, 6, 18), {}), NAVY);
  for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) A.put('satin', 'wheel', K.tube([V3(0, 0, -.02), V3(Math.cos(a) * .1, Math.sin(a) * .1, -.012), V3(Math.cos(a) * .18, Math.sin(a) * .18, 0)], .022, .012, { seg: 4, rings: 1, up: V3(0, 0, 1) }), STEEL);
  A.put('gloss', 'wheel', K.ball(.065, .065, .04, 9), C.accent, { p: [0, 0, -.022] });

}
function horn(A, C) { // brass trumpet with a rubber bulb: this is what honks
  A.put('metal', 'horn', K.lathe([[.018, 0], [.022, .1], [.034, .17], [.062, .22], [.098, .25], [.104, .262], [.09, .262], [.05, .225], [0, .16]], { seg: 15, smoothing: 1 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)), BRASS);
  A.put('metal', 'horn', K.lathe([[.034, -.03], [.03, .02], [.02, .04]], { seg: 10, smoothing: 1 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)), BRASS);
  A.put('metal', 'horn', K.tube([V3(0, -.01, .08), V3(0, -.06, .08), V3(0, -.11, .07)], .014, .014, { seg: 6, rings: 2, up: V3(0, 0, 1) }), BRASS);
  A.put('satin', 'hornBulb', aimZ(K.lathe([[0, -.15], [.045, -.14], [.07, -.09], [.058, -.035], [.028, 0]], { seg: 11, smoothing: 1 }), {}), C.bulb);
}
function lamp(A, joint, s, r, C, brow = .1) {
  A.put('gloss', joint, aimZ(K.lathe([[0, -r * 1.35], [r * .42, -r * 1.2], [r * .85, -r * .6], [r * 1.02, -r * .1], [r * 1.05, r * .12]], { seg: 16, smoothing: 1 }), {}), C.main);
  A.put('metal', joint, aimZ(K.lathe([[r * 1.04, r * .06], [r * 1.12, r * .14], [r * 1.1, r * .28], [r * .96, r * .3], [r * .92, r * .2]], { seg: 20, smoothing: 1 }), {}), STEEL);
  const dome = (k, z) => { const pos = [0, 0, z + r * .3 * k], uv = [.5, .5], idx = [], S = 20; for (let j = 1; j <= 3; j++) for (let i = 0; i < S; i++) { const a = i / S * TAU, q = j / 3; pos.push(Math.cos(a) * r * .95 * q, Math.sin(a) * r * .95 * q, z + r * .3 * k * (1 - q * q)); uv.push(.5 + Math.cos(a) * q * .49, .5 + Math.sin(a) * q * .49); if (j === 1) idx.push(0, i + 1, (i + 1) % S + 1); else { const b = (j - 2) * S + 1, c = (j - 1) * S + 1, i2 = (i + 1) % S; idx.push(b + i, c + i, c + i2, b + i, c + i2, b + i2); } } const g = geoOf(pos, idx, null, uv); g.computeVertexNormals(); return g; };
  A.put('gloss', joint, K.place(new THREE.CircleGeometry(r * .94, 12), { p: [0, 0, r * .2] }), '#fff6cf'); const d = cell(dome(1, r * .2 + .004), 'lens'); A.put('decal', joint, d);
  // the brow: a hood over the top of the lamp, dipping toward the nose. It is what makes the face look keen
  const hood = new THREE.SphereGeometry(1, 16, 3, 0, TAU, 0, .92); K.lumpy(hood, (v) => v); const outer = hood.clone(); outer.scale(r * 1.2, r * 1.2, r * 1.0); const inner = K.flip(hood.clone()); inner.scale(r * 1.13, r * 1.13, r * .93);
  for (const g of [outer, K.smooth(inner)]) A.put('gloss', joint, g, C.main, { p: [0, r * .03, r * .02], r: [-.2, 0, s * brow] });
}
function exhaust(A, joint, s, pts, r) {
  A.put('metal', joint, K.tube(pts, (v) => r * (v < .78 ? 1 : mix(1, 1.45, (v - .78) / .22)), (v) => r * (v < .78 ? 1 : mix(1, 1.45, (v - .78) / .22)), { seg: 7, rings: 9, up: V3(s, .2, 0) }), STEEL);
  const e = pts.at(-1), d = e.clone().sub(pts.at(-2)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d); const lip = K.lathe([[r * 1.35, -.02], [r * 1.66, 0], [r * 1.6, .03], [r * 1.2, .032], [r * 1.05, -.0]], { seg: 10, smoothing: 1 }), hole = K.lathe([[r * 1.2, .0], [0, .004]], { seg: 10, smoothing: 1 });
  for (const [g, c, f] of [[lip, STEEL, 'metal'], [hole, '#1c1d28', 'satin']]) { g.applyQuaternion(q); g.translate(e.x, e.y, e.z); A.put(f, joint, g, c); }
  return { p: e.clone(), q };
}

// ===================================================================
// Sprocket: a pontoon-fendered toy racer. The shell is one flowing surface: every cross-section along the length has a bonnet, a
// valley, a fat fender and a sill that arches over the wheels
// ===================================================================
const FX = .79, FZ = .8, FR = .36, FW = .34, RX = .79, RZ = -.8, RR = .42, RW = .42, FA = .425, RA = .485;
const CK = { z: -.08, l: .5, w: .46 };
const RACER = { // heights and widths along the length: bonnet line, fender crest, half width, where the crest is, where the valley is
  H: curve([[-1.5, .6], [-1.2, .7], [-.8, .74], [-.6, .84], [-.4, .82], [-.05, .75], [.3, .85], [.45, .9], [.75, .87], [1.05, .77], [1.3, .64], [1.45, .56]]),
  F: curve([[-1.5, .84], [-1.25, .94], [-.82, 1.03], [-.5, .95], [-.12, .75], [.12, .73], [.42, .84], [.78, .93], [1.08, .87], [1.3, .74], [1.45, .66]]),
  W: curve([[-1.5, .86], [-1.2, .96], [-.8, .985], [-.35, .87], [0, .79], [.35, .84], [.8, .95], [1.15, .92], [1.4, .84]]),
  C: curve([[-1.4, .7], [-.8, .76], [-.3, .69], [.1, .65], [.42, .68], [.8, .73], [1.2, .69], [1.4, .62]]),
  V: curve([[-1.4, .36], [-.8, .4], [-.55, .5], [-.3, .58], [0, .56], [.35, .52], [.5, .48], [.8, .46], [1.1, .4], [1.4, .3]]),
  wells: true, dip: .07, drop: .06, bow: [.62, .52, .3],
};
// the wind-up mouse: a tin egg with a pointed snout, no fenders, wheels out in the open
const MOUSE = {
  H: curve([[-1.5, .55], [-1.25, .86], [-.95, 1.0], [-.6, 1.0], [-.3, .92], [0, .87], [.35, .92], [.5, .95], [.8, .89], [1.1, .74], [1.4, .56]]),
  F: curve([[-1.5, .52], [-1.25, .76], [-.95, .88], [-.6, .89], [-.3, .84], [0, .81], [.35, .84], [.5, .85], [.8, .78], [1.1, .65], [1.4, .52]]),
  W: curve([[-1.5, .4], [-1.2, .53], [-.8, .61], [0, .645], [.5, .6], [.8, .52], [1.1, .41], [1.4, .28]]), C: curve([[-1.4, .32], [-.8, .5], [0, .59], [.5, .49], [.8, .41], [1.1, .3], [1.4, .18]]), V: curve([[-1.4, .22], [-.8, .36], [0, .535], [.45, .38], [.8, .28], [1.1, .2], [1.4, .1]]),
  wells: false, dip: .045, drop: .1, bow: [.56, .46, .3],
};
const archAt = (z, za, y, r) => { const d = Math.abs(z - za); return d < r ? y + Math.sqrt(r * r - d * d) : 0; };
const sill = (z, G) => (G.wells ? Math.max(mix(.2, .29, Math.max(sstep(1.2, 1.3, z), sstep(-1.25, -1.35, z))), archAt(z, FZ, FR, FA), archAt(z, RZ, RR, RA)) : mix(.22, .32, sstep(.7, 1.35, Math.abs(z))));
const rimX = (z) => { const d = Math.abs(z - CK.z) / CK.l; return d >= 1 ? 0 : CK.w * Math.pow(1 - Math.pow(d, 2.6), 1 / 2.6); };
const ENDS = { front: 1.235, fl: .2, back: -1.295, bl: .17 };
function section(z, k, G) { // k: 1 along the car, 0 at the very tip, where left and right meet in a rounded bow
  const xi = rimX(z), H = G.H(z), F = G.F(z), W = G.W(z), xv = Math.max(G.V(z), xi + .03), xc = Math.max(G.C(z), xv + .015), S = sill(z, G), mid = Math.abs(z - CK.z) < CK.l + .1 ? 1 : 0, V = (G.wells ? Math.min(H, F) : mix(H, F, .4)) - mix(G.wells ? .07 : 0, .0, mid * sstep(.62, .3, Math.abs(z - CK.z)));
  const P = [[xi, H], [mix(xi, xv, .55), mix(H, V, G.wells ? .06 : .3)], [xv, V], [mix(xv, xc, .5), mix(V, F, .72)], [xc, F], [W - .045, mix(S, F, .74)], [W, mix(S, F, .4)], [W - .012, S], [W - .075, S + .012]];
  return (t) => { const i = Math.min(P.length - 2, Math.floor(t)), u = t - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], x = K.cr(a[0], b[0], c[0], d[0], u) * k, kk = k * k * (3 - 2 * k), y = mix(t < 5.2 ? mix(G.bow[0], G.bow[1], t / 5.2) : mix(G.bow[1], G.bow[2], Math.min(1, (t - 5.2) / 1.8)), K.cr(a[1], b[1], c[1], d[1], u), kk); return V3(x, y, z + .1 * sstep(.7, 1.3, z) * (1 - (x / .85) ** 2) - .07 * sstep(-.9, -1.3, z) * (1 - (x / .85) ** 2)); };
}
const TS = [0, 1, 2, 2.6, 3.2, 3.7, 4.2, 4.7, 5.2, 6, 7, 8], SPLIT = 8, BEDGE = 2;
function shell(G) {
  let Z = []; if (!G.wells) for (let z = -1.2; z < 1.21; z += .15) Z.push(z); else for (const [c, r] of [[FZ, FA], [RZ, RA]]) { for (let a = 0; a <= 180; a += 22.5) Z.push(c + Math.cos(a / 180 * Math.PI) * r); Z.push(c + r + .012, c - r - .012); }
  for (const d of [1, .98, .9, .72, .4]) Z.push(CK.z + d * CK.l, CK.z - d * CK.l); Z.push(CK.z, .435);
  Z = Z.filter((z) => z < ENDS.front && z > ENDS.back).sort((a, b) => a - b); Z = Z.filter((z, i) => !i || z - Z[i - 1] > .008); const st = Z.map((z) => [z, 1]);
  for (const e of [0, .2, .4, .6, .77, .9, .975, 1]) { const a = e * Math.PI / 2; st.push([ENDS.front + Math.sin(a) * ENDS.fl, Math.pow(Math.cos(a), .62)]); st.unshift([ENDS.back - Math.sin(a) * ENDS.bl, Math.pow(Math.cos(a), .5)]); }
  const n = TS.length, pos = [], idx = []; for (const s of [-1, 1]) for (const [z, k] of st) { const f = section(z, k, G); for (const t of TS) { const p = f(t); pos.push(s * p.x, p.y, p.z); } }
  const half = st.length * n, id = (s, j, i) => (s > 0 ? half : 0) + j * n + i; for (const s of [-1, 1]) for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = id(s, j, i), b = id(s, j, i + 1), c = id(s, j + 1, i), d = id(s, j + 1, i + 1); s > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  const full = K.smooth(geoOf(pos, idx)), N = full.attributes.normal.array;
  const cut = (keep, off = 0, flip = false) => { const map = new Map(), P = [], Q = [], I = []; const v = (o) => { if (!map.has(o)) { map.set(o, P.length / 3); for (let c = 0; c < 3; c++) { P.push(pos[o * 3 + c] + N[o * 3 + c] * off); Q.push(N[o * 3 + c]); } } return map.get(o); }; for (const s of [-1, 1]) for (let j = 0; j < st.length - 1; j++) for (let i = 0; i < n - 1; i++) if (keep(j, i, (st[j][0] + st[j + 1][0]) / 2)) { const k = (((s > 0 ? st.length - 1 : 0) + j) * (n - 1) + i) * 6; for (let c = 0; c < 6; c++) I.push(v(idx[k + c])); } const g = geoOf(P, I, Q); return flip ? K.flip(g) : g; };
  return { st, cut, pos, N, id, n };
}
function moulded(A, C, G) {
  const S = shell(G), B0 = .45, B1 = 1.17, isB = (j, i, z) => z > B0 && z < B1 && i < BEDGE;
  // paint: main colour above the trim line, second colour below; deeper toward the sill
  A.set('gloss', 'body', S.cut((j, i, z) => i < SPLIT && !isB(j, i, z)), C.main); A.set('gloss', 'body', K.shadeBelow(S.cut((j, i) => i >= SPLIT), .18, .42, .78), C.second);
  // trim line
  for (const s of [-1, 1]) { const P = [], I = []; const a = V3(), nn = V3(), b = V3(), tn = V3(); S.st.forEach(([z, k], j) => { const o = S.id(s, j, SPLIT), q = S.id(s, j, SPLIT + 1); a.fromArray(S.pos, o * 3); b.fromArray(S.pos, q * 3); nn.fromArray(S.N, o * 3); tn.copy(b).sub(a).normalize(); const w = .02 * Math.min(1, k * 1.6); for (const [e, l] of [[-1, -.004], [0, .017], [1, -.004]]) P.push(a.x + tn.x * e * w + nn.x * l, a.y + tn.y * e * w + nn.y * l, a.z + tn.z * e * w + nn.z * l); if (j) for (let e = 0; e < 2; e++) { const u = (j - 1) * 3 + e, v = j * 3 + e; s > 0 ? I.push(u, v, u + 1, u + 1, v, v + 1) : I.push(u, u + 1, v, u + 1, v + 1, v); } }); A.set('gloss', 'body', K.smooth(geoOf(P, I)), C.accent); }
  // bonnet: a real lid with a rolled edge, and what is under it (a dark tray and one big silly spring)
  const loop = []; const js = S.st.map((q, j) => j).filter((j) => S.st[j][0] > B0 && S.st[j][0] < B1 + .001), j0 = js[0] - 1, j1 = js.at(-1) + (S.st[js.at(-1)][0] >= B1 ? 0 : 1); void j1;
  const inB = S.st.slice(0, -1).map((q, j) => j).filter((j) => isB(j, 0, (S.st[j][0] + S.st[j + 1][0]) / 2)), ja = inB[0], jb = inB.at(-1) + 1; void j0;
  for (let j = ja; j <= jb; j++) loop.push(S.id(1, j, BEDGE)); for (let i = BEDGE - 1; i > 0; i--) loop.push(S.id(1, jb, i)); loop.push(S.id(1, jb, 0)); for (let i = 1; i < BEDGE; i++) loop.push(S.id(-1, jb, i)); for (let j = jb; j >= ja; j--) loop.push(S.id(-1, j, BEDGE)); for (let i = BEDGE - 1; i > 0; i--) loop.push(S.id(-1, ja, i)); loop.push(S.id(1, ja, 0)); for (let i = 1; i < BEDGE; i++) loop.push(S.id(1, ja, i));
  const zm = (S.st[ja][0] + S.st[jb][0]) / 2, band = (rows, flip) => { const P = [], I = [], n = loop.length; for (const [inn, dy] of rows) for (const o of loop) { const x = S.pos[o * 3], y = S.pos[o * 3 + 1], z = S.pos[o * 3 + 2], l = Math.hypot(x, z - zm) || 1; P.push(x - x / l * inn, y + dy, z - (z - zm) / l * inn); } for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; I.push(a, a + n, b, b, a + n, b + n); } const g = geoOf(P, I); return K.smooth(flip ? K.flip(g) : g); };
  const lid = S.cut(isB, 0); K.place(lid, { p: [0, .012, zm * (1 - .982)], s: [.975, 1, .982] }); A.set('gloss', 'bonnet', lid, C.main);
  A.set('gloss', 'bonnet', band([[.012, .012], [.014, -.02], [.03, -.045]], false), C.main); A.set('satin', 'bonnet', S.cut(isB, -.035, true), C.second);
  A.set('satin', 'body', band([[0, 0], [.004, -.12]], true), NAVY); A.set('satin', 'body', S.cut(isB, -.11), '#1f2130');
  { const p = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU * 4; p.push(V3(Math.cos(a) * .1, i / 24 * .34, Math.sin(a) * .1)); } A.put('gloss', 'spring', K.tube(p, .022, .022, { seg: 4, rings: 24 }), C.accent); A.put('gloss', 'spring', K.lathe([[0, .33], [.12, .335], [.12, .37], [0, .385]], { seg: 12, smoothing: 1 }), CREAM); }
  const top = S.cut(isB, 0), dz = .79; const rd = K.decal(top, { from: [0, 2, dz], dir: [0, -1, 0], w: .5, h: .5, nx: 6, ny: 6, lift: .008 }); rd.translate(0, .012, 0); A.set('decal', 'bonnet', cell(rd, 'roundel'));

  // chassis and wheel wells: dark, so nothing shines through under the arches
  A.set('satin', 'body', K.place(K.rbox(G.wells ? .98 : .7, .3, G.wells ? 2.3 : 1.9, .06, 1), { p: [0, G.wells ? .31 : .36, 0] }), '#24263a');
  if (!G.wells) return S;
  for (const s of [-1, 1]) for (const [z, y, r] of [[FZ, FR, FA], [RZ, RR, RA]]) { const P = [], I = [], x0 = s * (z > 0 ? .5 : .59); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI, c = z + Math.cos(a) * r, h = y + Math.sin(a) * r; P.push(s * (G.W(c) - .07), h - .004, c, x0, h - .004, c, x0, y - .12, c); if (i) { const q = (i - 1) * 3; for (const [a1, b1] of [[0, 1], [1, 2]]) { const f = [q + a1, q + 3 + a1, q + b1, q + b1, q + 3 + a1, q + 3 + b1]; s < 0 ? I.push(...f) : I.push(...f.reverse()); } } } const g = geoOf(P, I); A.set('satin', 'body', K.crease(g, 40), '#24263a'); }
  return S;
}
function nose(A, C, at) { // the grille is a nose: a barred oval in a bright frame, fixed through the trim line
  const f = (k, dz) => { const p = []; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, x = Math.sin(a), y = Math.cos(a); p.push(V3(x * .25 * k * (1 + .1 * y), y * .115 * k, dz - .05 * (x * k) ** 2)); } return p; };
  A.put('gloss', 'body', K.tube(f(1, .0), .026, .03, { closed: true, seg: 6, rings: 22, up: V3(0, 0, 1) }), C.accent, at);
  const p = f(1, .0), P = [0, 0, .035], U = [.5, .5], I = []; p.forEach((q, i) => { P.push(q.x, q.y, q.z); U.push(.5 + q.x / .56, .5 + q.y / .24); I.push(0, 1 + (i + 1) % 20, 1 + i); }); const g = geoOf(P, I, null, U); g.computeVertexNormals(); A.put('satin', 'body', g.clone(), '#262838', at); g.translate(0, 0, .004); A.put('decal', 'body', cell(g, 'mouth'), '#fff', at);
}
function tail(A, C, plate, lamps) { // number plate and two round tail lamps
  A.put('gloss', 'body', K.rbox(.5, .24, .05, .03, 1), C.accent, plate); const q = new THREE.PlaneGeometry(.44, .19); q.translate(0, 0, .028); A.put('decal', 'body', cell(q, 'plate'), '#fff', plate);
  if (lamps) for (const s of [-1, 1]) A.put('gloss', 'body', aimZ(K.lathe([[.1, -.05], [.1, .02], [.075, .025], [.06, .05], [0, .062]], { seg: 14, smoothing: 1 }), {}), '#ff4b3e', { p: [s * lamps[0], lamps[1], lamps[2]], r: [0, Math.PI + s * -.45, 0] });
}
function cockpit(A, C, G) { // padded rim, dark tub, bucket seat, wheel, horn
  const n = 30, P = [], I = [], O = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), z = CK.z + CK.l * Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.6), x = CK.w * Math.sign(s) * Math.pow(Math.abs(s), 2 / 2.6); O.push([x, z]); }
  for (const [k, dy, y] of [[1, .0, 0], [.985, -.1, 0], [.94, 0, .24], [.88, 0, .2], [0, 0, .2]]) for (const [x, z] of O) P.push(x * k, y || G.H(z) + dy, CK.z + (z - CK.z) * k); for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } A.set('satin', 'body', K.smooth(geoOf(P, I)), '#343852');
  A.set('satin', 'body', K.tube(O.map(([x, z]) => V3(x * 1.005, G.H(z) + .012, CK.z + (z - CK.z) * 1.005)), .04, .04, { closed: true, seg: 5, rings: 26 }), NAVY);
  seat(A, C);
  A.put('satin', 'body', K.tube([V3(0, .455, .27), V3(0, .4, .36), V3(0, .33, .5)], .03, .03, { seg: 7, rings: 2 }), NAVY);
  steering(A, C); horn(A, C);
}
function seat(A, C) {
  const back = K.loft([[0, .2, .05, .02, 3.4], [.03, .26, .07, .01, 3.2], [.2, .31, .078, -.02, 3.2], [.42, .33, .075, -.05, 3], [.53, .3, .065, -.065, 2.8], [.575, .23, .035, -.07, 2.6], [.58, .1, .01, -.07]], { seg: 24, rings: 6 });
  K.lumpy(back, (v) => { const k = sstep(.06, .2, v.y) * sstep(.58, .46, v.y); if (v.z > -.05 * v.y / .3 + .02) v.z += .02 * k * Math.cos(v.x * TAU / .125) + .5 * k * v.x * v.x; if (v.y > .4) v.y -= .05 * Math.exp(-((v.x / .12) ** 2)) * sstep(.4, .57, v.y); });
  A.put('satin', 'chair', K.shadeBelow(back, 0, .3, .8), C.seat);
  A.put('satin', 'chair', K.shadeBelow(K.rbox(.64, .16, .46, .07, 1), -.08, .06, .8), C.seat, { p: [0, .015, .24], r: [-.08, 0, 0] });
}
function engine(A, C) { // a little V-twin with cooling fins, sitting proud of the tail
  A.put('satin', 'engine', K.rbox(.44, .2, .34, .06, 1), NAVY, { p: [0, .06, 0] });
  for (const s of [-1, 1]) { const at = { p: [s * .08, .1, 0], r: [0, 0, -s * .5] };
    A.put('metal', 'engine', K.lathe([[.1, .02, 1], [.1, .05, 1], [.15, .06, 1], [.15, .1, 1], [.1, .11, 1], [.1, .14, 1], [.15, .15, 1], [.15, .19, 1], [.1, .2, 1], [.1, .23]], { seg: 11, smoothing: 1 }), STEEL, at);
    A.put('gloss', 'engine', K.lathe([[.12, .225], [.135, .25], [.125, .3], [.07, .33], [0, .335]], { seg: 13, smoothing: 1 }), C.accent, at); A.put('metal', 'engine', K.lathe([[.035, .32], [.035, .37], [.02, .385], [0, .385]], { seg: 8, smoothing: 1 }), STEEL, at); }
  A.put('metal', 'engine', aimZ(K.lathe([[.0, 0], [.12, 0], [.13, .02], [.12, .04], [.04, .05], [0, .05]], { seg: 16, smoothing: 1 }), { p: [0, .08, -.22], r: [0, Math.PI, 0] }), STEEL);
}
function wing(A, C) {
  const span = .78, pts = [-1, -.6, -.2, .2, .6, 1].map((x) => V3(x * span, .5 + .07 * x * x, -.06)), f = [];
  const foil = [[.2, .0], [.17, .028], [.06, .036], [-.08, .028], [-.2, .052], [-.215, .042], [-.1, -.004], [.06, -.018], [.17, -.016]];
  const R = 8, P = [], I = [], m = foil.length; for (let j = 0; j <= R; j++) { const x = mix(-1, 1, j / R); for (const [z, y] of foil) P.push(x * span, .5 + .06 * x * x + y, z - .06 - .03 * x * x); if (j) for (let i = 0; i < m; i++) { const a = (j - 1) * m + i, b = (j - 1) * m + (i + 1) % m; I.push(a, a + m, b, b, a + m, b + m); } }
  A.put('gloss', 'wing', K.crease(geoOf(P, I), 50), C.accent);
  for (const s of [-1, 1]) {
    A.put('gloss', 'wing', K.place(K.extrude([[-.27, -.06], [.1, -.1], [.25, -.03], [.23, .06], [-.08, .13], [-.27, .16]], .05, { bevel: .018, bevelSeg: 1, curve: true, seg: 3 }), { r: [0, -Math.PI / 2, 0] }), C.main, { p: [s * span, .57, -.09] });
    A.put('metal', 'wing', K.tube([V3(s * .3, -.12, .06), V3(s * .31, .18, .0), V3(s * .33, .5, -.05)], .018, .045, { seg: 7, rings: 4, up: V3(1, 0, 0) }), STEEL);
  }
}
function bumper(A, C) { // one fat smiling bar on two stubby springs
  const pts = [[-.66, .12, -.21], [-.6, .05, -.1], [-.36, -.02, .05], [0, -.05, .11], [.36, -.02, .05], [.6, .05, -.1], [.66, .12, -.21]].map((q) => V3(...q));
  A.put('satin', 'bumper', K.tube(pts, .068, .078, { seg: 8, rings: 16 }), C.bump);
  for (const s of [-1, 1]) { A.put('satin', 'bumper', K.lathe([[0, -.13], [.1, -.1], [.125, 0], [.1, .1], [0, .13]], { seg: 10, smoothing: 1 }), C.accent, { p: [s * .69, .12, -.19] }); A.put('metal', 'bumper', aimZ(K.lathe([[.05, 0], [.068, .04], [.05, .08], [.068, .12], [.05, .16]], { seg: 8, smoothing: 1 }), { p: [s * .26, 0, -.1] }), STEEL); }
}

function sprocket(A, C) {
  moulded(A, C, RACER); cockpit(A, C, RACER); nose(A, C, { p: [0, .25, 1.575], r: [-.1, 0, 0] }); tail(A, C, { p: [0, .05, -1.578], r: [0, Math.PI, 0] }, [.62, .2, -1.47]);
  lamp(A, 'lampL', -1, .2, C); lamp(A, 'lampR', 1, .2, C); bumper(A, C); engine(A, C); wing(A, C);
}

// ===================================================================
// Bathtub: a roll-top slipper bath on brass axles. Foam, a rubber duck on a spring, a tap for a nose, a boiler for an engine
// ===================================================================
function bathtub(A, C) {
  const rise = (z) => .16 * Math.pow(sstep(.1, -1, z), 1.4) + .05 * sstep(.6, 1.1, z), prof = [[.0, .30, .55], [.06, .41, .78], [.2, .5, .92], [.4, .565, 1.0], [.6, .6, 1.05]];
  const wall = (off, flip) => { const g = K.loft(prof.map(([y, x, z]) => [y + .32, x - off, z - off, .08, 2.25]), { seg: 30, rings: 6, capA: !flip, capB: false }); K.lumpy(g, (v) => { const q = (v.y - .32) / .6; v.y += rise(v.z) * q; v.z -= .1 * q * sstep(0, -1, v.z); }); return flip ? K.flip(g) : g; };
  A.set('gloss', 'body', K.shadeBelow(wall(0, false), .3, .62, .74), C.main); A.set('gloss', 'body', wall(.035, true), CREAM);
  const rim = []; for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.25, x = .6 * Math.sign(s) * Math.pow(Math.abs(s), e); let z = .08 + 1.05 * Math.sign(c) * Math.pow(Math.abs(c), e); const y = .92 + rise(z); z -= .1 * sstep(0, -1, z); rim.push(V3(x, y, z)); }
  A.set('gloss', 'body', K.tube(rim, .06, .052, { closed: true, seg: 8, rings: 34 }), CREAM);
  // foam: a frothy lid of bubbles around the driver
  { const P = [0, .8, .1], I = []; const S = 24, R = 4; for (let r = 1; r <= R; r++) for (let i = 0; i < S; i++) { const a = i / S * TAU, q = r / R, x = Math.sin(a) * .55 * q, z = .08 + Math.cos(a) * .98 * q; P.push(x, .79 + .035 * Math.sin(x * 17 + 1) * Math.sin(z * 13) + .03 * (1 - q) + rise(z) * .3, z); const i2 = (i + 1) % S; if (r === 1) I.push(0, 1 + i, 1 + i2); else { const b = 1 + (r - 2) * S, c = 1 + (r - 1) * S; I.push(b + i, c + i, c + i2, b + i, c + i2, b + i2); } } A.set('satin', 'body', K.smooth(geoOf(P, I)), '#fbfdff'); }
  for (const [x, y, z, r, c] of [[-.4, .83, .55, .13], [-.27, .84, .74, .1], [.42, .84, .45, .12], [.3, .85, .66, .15], [.46, .84, -.3, .12], [-.45, .85, -.25, .14], [.2, .86, .85, .08], [-.62, .93, .52, .1], [-.66, .84, .6, .075], [.64, .95, -.42, .11], [.67, .82, -.36, .07]]) A.set('satin', 'body', K.lumpy(new THREE.IcosahedronGeometry(r, 1), () => {}), c || '#f3faff').translate(x, y, z);
  A.set('satin', 'body', K.place(K.rbox(.62, .16, 2.52, .06, 1), { p: [0, .27, 0] }), '#24263a');
  // brass legs reach out and grip the axles
  for (const s of [-1, 1]) for (const [z, y] of [[FZ, FR], [RZ, RR]]) { A.set('metal', 'body', K.tube([V3(s * .38, .56, z * .9), V3(s * .56, .6, z), V3(s * .56, .47, z), V3(s * .5, y, z)], (v) => mix(.1, .05, v), (v) => mix(.05, .045, v), { seg: 7, rings: 6, up: V3(0, 1, .3) }), BRASS); A.set('metal', 'body', K.place(aimX(K.lathe([[.085, -.1], [.1, 0], [.08, .1], [0, .11]], { seg: 10, smoothing: 1 }), s), { p: [s * .53, y, z] }), BRASS); }
  // the tap: a long brass nose between the lamps, with two cross handles like raised eyebrows
  A.set('metal', 'body', K.tube([V3(0, .5, 1.02), V3(0, .72, 1.22), V3(0, .83, 1.36), V3(0, .78, 1.53), V3(0, .66, 1.56)], (v) => (v > .85 ? .078 : .06), (v) => (v > .85 ? .078 : .06), { seg: 9, rings: 12, up: V3(1, 0, 0) }), BRASS);
  A.set('satin', 'body', K.place(new THREE.CircleGeometry(.055, 10), { p: [0, .655, 1.561], r: [Math.PI / 2 + .2, 0, 0] }), '#3a2f2a');
  for (const s of [-1, 1]) A.set('metal', 'body', K.tube([V3(0, .56, 1.08), V3(s * .2, .58, 1.17), V3(s * .36, .74, 1.12)], .036, .036, { seg: 7, rings: 6, up: V3(0, 0, 1) }), BRASS);
  for (const [k, s] of [['L', -1], ['R', 1]]) { lamp(A, 'lamp' + k, s, .18, { ...C, main: BRASS }, .05); const at = { p: [0, .25, -.06], r: [0, .4 * s, 0] }; for (const q of [0, Math.PI / 2]) A.put('metal', 'lamp' + k, K.tube([V3(-.1, 0, 0), V3(-.05, .0, 0), V3(.05, 0, 0), V3(.1, 0, 0)], (v) => .018 + .018 * Math.abs(v * 2 - 1), (v) => .018 + .018 * Math.abs(v * 2 - 1), { seg: 6, rings: 4 }).rotateY(q), BRASS, at); A.put('gloss', 'lamp' + k, K.ball(.036, .028, .036, 9), s < 0 ? '#ff5a4e' : '#4aa8ff', { p: [0, .275, -.06] }); }
  // the duck, on a spring
  const D = K.sculpt([{ t: 'ball', p: [0, .1, 0], r: [.125, .1, .16], k: .05 }, { t: 'ball', p: [0, .15, -.15], r: [.05, .05, .07], rot: [.7, 0, 0], k: .08 }, { t: 'ball', p: [0, .26, .06], r: .1, k: .04 }], { res: 17 }); A.put('gloss', 'bonnet', D, '#ffd02e');
  A.put('gloss', 'bonnet', K.lathe([[0, -.03], [.055, -.012], [.055, .012], [0, .035]], { seg: 10, smoothing: 1 }), '#ff7a22', { p: [0, .245, .155], s: [1, 1, 1.1] });
  for (const s of [-1, 1]) { A.put('satin', 'bonnet', K.ball(.02, .028, .016, 8), '#1d1f2c', { p: [s * .055, .285, .138] }); A.put('gloss', 'bonnet', K.ball(.03, .06, .09, 9), '#ffbe14', { p: [s * .118, .12, -.02], r: [-.4, 0, 0] }); }
  { const p = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU * 3; p.push(V3(Math.cos(a) * .09, i / 20 * .34, Math.sin(a) * .09)); } A.put('metal', 'spring', K.tube(p, .02, .02, { seg: 4, rings: 22 }), STEEL); } A.set('metal', 'body', K.lathe([[.13, 0], [.14, .02], [.12, .04], [0, .045]], { seg: 12, smoothing: 1 }), BRASS).translate(0, .93, 1.0);
  A.set('metal', 'body', K.tube([V3(0, .92, .24), V3(0, .84, .42), V3(0, .74, .7)], .03, .03, { seg: 7, rings: 2 }), BRASS); steering(A, C); horn(A, C);
  bumper(A, { ...C, bump: '#ffd34a', accent: '#ff8f3c' }); tail(A, C, { p: [0, .06, -1.42], r: [0, Math.PI, 0] }, [.33, .06, -1.36]);
  // copper boiler with brass bands, scrubbing brush for a wing
  A.put('metal', 'engine', K.lathe([[.17, 0, 1], [.2, .04], [.2, .42], [.17, .52], [.1, .58], [.05, .6]], { seg: 16, smoothing: 1 }), '#e08a55'); for (const y of [.1, .38]) A.put('metal', 'engine', K.lathe([[.2, y], [.216, y + .012], [.216, y + .04], [.2, y + .052]], { seg: 16, smoothing: 1 }), BRASS); A.put('gloss', 'engine', K.lathe([[.05, .58], [.055, .64], [.075, .66], [.05, .7], [0, .71]], { seg: 10, smoothing: 1 }), '#ff5a4e');
  A.put('satin', 'wing', K.rbox(1.12, .075, .26, .035, 2), '#c98448', { p: [0, .5, -.06] }); A.put('satin', 'wing', K.gradY(K.rbox(1.0, .12, .2, .03, 1), -.06, .05, '#fffaf0', '#e8d9b8'), '#ffffff', { p: [0, .41, -.06] });
  for (const s of [-1, 1]) { A.put('gloss', 'wing', K.ball(.075, .06, .15, 10), C.main, { p: [s * .58, .5, -.06] }); A.put('metal', 'wing', K.tube([V3(s * .24, -.3, .06), V3(s * .3, .05, .0), V3(s * .3, .42, -.05)], .028, .028, { seg: 7, rings: 4, up: V3(1, 0, 0) }), BRASS); }
  for (const s of [-1, 1]) { const w = wall(.0, false); const g = K.decal(w, { from: [s * 2, .7, .02], dir: [-s, 0, 0], w: .4, h: .4, nx: 5, ny: 5, lift: .008 }); A.set('decal', 'body', cell(g, 'roundel')); }
}

// ===================================================================
// Wind-Up Mouse: a tin clockwork toy with a big key in its back, dish ears, whiskers and a curly tail
// ===================================================================
function windup(A, C) {
  moulded(A, C, MOUSE); cockpit(A, C, MOUSE); const PINK = '#ff9fb4';
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    lamp(A, 'lamp' + k, s, .15, C, .06);
    A.put('gloss', 'ear' + k, aimZ(K.lathe([[0, -.05], [.2, -.045], [.3, 0], [.315, .03], [.29, .05], [.25, .03]], { seg: 20, smoothing: 1 }), {}), C.main, { p: [0, .27, 0] }); A.put('satin', 'ear' + k, aimZ(K.lathe([[.262, .036], [.2, .012], [0, -.01]], { seg: 20, smoothing: 1 }), {}), PINK, { p: [0, .27, 0] });
    // open axles: arms from the belly to the wheels
    for (const [z, y] of [[FZ, .3], [RZ, .345]]) A.set('metal', 'body', K.tube([V3(s * .3, .4, z), V3(s * .5, y + .03, z), V3(s * .66, y, z)], .06, .06, { seg: 8, rings: 3 }), STEEL);
    for (const [y, q] of [[.02, .16], [-.03, -.1]]) A.put('satin', 'bumper', K.tube([V3(s * .1, y - .02, -.05), V3(s * .3, y + q * .4 - .02, .0), V3(s * .5, y + q - .04, -.08)], (v) => mix(.016, .008, v), (v) => mix(.016, .008, v), { seg: 5, rings: 5 }), NAVY);
    A.put('gloss', 'bumper', K.rbox(.065, .1, .035, .015, 1), '#ffffff', { p: [s * .036, -.17, -.03] });
  }
  A.put('gloss', 'bumper', K.lathe([[0, -.085], [.075, -.06], [.115, .0], [.085, .07], [0, .095]], { seg: 14, smoothing: 2 }), PINK, { p: [0, .06, .03] }); A.put('satin', 'bumper', K.tube([V3(-.14, -.08, -.06), V3(-.07, -.12, -.015), V3(0, -.09, .0), V3(.07, -.12, -.015), V3(.14, -.08, -.06)], .015, .015, { seg: 5, rings: 10 }), NAVY);
  // key: collar on the engine joint, the turning part on `key`
  A.put('metal', 'engine', K.lathe([[.15, -.1], [.15, .02], [.11, .05], [.06, .06]], { seg: 14, smoothing: 1 }), BRASS); A.put('metal', 'key', K.lathe([[.045, 0], [.045, .28]], { seg: 9, smoothing: 1 }), BRASS);
  const wingK = (s) => { const o = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; o.push([s * .19 + Math.cos(a) * .17, .4 + Math.sin(a) * .15]); } const h = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; h.push([s * .2 + Math.cos(a) * .075, .4 + Math.sin(a) * .065]); } return K.extrude(o, .07, { bevel: .018, bevelSeg: 1, holes: [h] }); }; for (const s of [-1, 1]) A.put('metal', 'key', wingK(s), BRASS); A.put('metal', 'key', K.ball(.07, .09, .055, 10), BRASS, { p: [0, .36, 0] });
  // tail: curls up behind
  const T = []; for (let i = 0; i <= 14; i++) { const u = i / 14, a = -.6 + u * 5.2, r = mix(.3, .1, u); T.push(V3(.05 * Math.sin(u * 5), .28 + Math.sin(a - 1.2) * r + .1 * u, -.02 - .22 * Math.min(1, u * 2.2) - Math.cos(a - 1.2) * r * .55)); } T.unshift(V3(0, .02, .06)); A.put('satin', 'wing', K.tube(T, (v) => mix(.045, .02, v), (v) => mix(.045, .02, v), { seg: 7, rings: 24, up: V3(1, 0, 0) }), PINK);
  tail(A, C, { p: [0, .02, -1.57], r: [0, Math.PI, 0], s: .8 }, null);
}

function flameGeo(r, l) { const g = K.lathe([[r * .5, 0], [r, l * .18], [r * .95, l * .38], [r * .55, l * .7], [0, l]], { seg: 10, smoothing: 2 }), a = new THREE.Color('#fffbd0'), b = new THREE.Color('#ffd02e'), c = new THREE.Color('#ff6a1c'); K.tint(g, (x, y) => { const t = y / l, u = t < .35 ? a.clone().lerp(b, t / .35) : b.clone().lerp(c, (t - .35) / .65); return [u.r, u.g, u.b]; }); return g; }

// opts: body 'sprocket' | 'bathtub' | 'windup', color (paint name or '#hex'), number 0..99 (0 = no number)
export function buildKart(opts = {}) {
  const M = new K.Model('kart'), body = ['bathtub', 'windup'].includes(opts.body) ? opts.body : 'sprocket', main = KART_PAINTS[opts.color] || opts.color || KART_PAINTS.red, number = opts.number ?? 7;
  const h = {}; new THREE.Color(main).getHSL(h, THREE.SRGBColorSpace); const yellowish = h.s > .3 && h.h > .08 && h.h < .2, pale = h.l > .8 || h.s < .15 && h.l > .6;
  const C = { main, second: pale ? '#ee3f35' : CREAM, accent: yellowish ? '#ee3f35' : '#ffc928', rim: CREAM, seat: '#fff0d2', bulb: '#ee3f35', bump: '#4a4f6a', badge: yellowish ? '#ee3f35' : '#ffc928', gline: '#fff2d6' };
  const J = (n, p, at, r) => M.joint(n, p, at, r);
  const tub = body === 'bathtub', mouse = body === 'windup', fr = mouse ? .3 : FR, rr = mouse ? .345 : RR;
  J('body', null, [0, .3, 0]);
  for (const [k, s] of [['L', -1], ['R', 1]]) { J('steer' + k, null, [s * FX, fr, FZ]); J('wheelF' + k, 'steer' + k); J('axle' + k, null, [s * RX, rr, RZ]); J('wheelR' + k, 'axle' + k); }
  J('bonnet', 'body', tub ? [0, .72, 1.0] : mouse ? [0, .65, .46] : [0, .59, .46]); J('spring', 'body', tub ? [0, .66, 1.0] : mouse ? [0, .47, .78] : [0, .43, .85]).userData.rest.s.y = .12; J('bumper', 'body', mouse ? [0, .2, 1.5] : tub ? [0, -.02, 1.32] : [0, 0, 1.52]); for (const [k, s] of [['L', -1], ['R', 1]]) J('lamp' + k, 'body', mouse ? [s * .3, .48, 1.21] : tub ? [s * .36, .5, 1.24] : [s * .49, .425, 1.43]);
  J('chair', 'body', [0, .05, -.47]); J('wheel', 'body', [0, tub ? .63 : .52, .22], [.32, 0, 0]); J('horn', 'body', mouse ? [-.66, .5, .1] : tub ? [-.64, .8, .08] : [-.38, .72, .5], [-.1, -.12, 0]); J('hornBulb', 'horn', [0, 0, -.03]);
  J('engine', 'body', mouse ? [0, .62, -1.1] : tub ? [0, .06, -1.16] : [0, .4, -.88], mouse ? [-.55, 0, 0] : null); J('key', 'engine'); J('wing', 'body', mouse ? [0, .2, -1.42] : tub ? [0, .4, -1.25] : [0, .4, -1.18]);
  if (mouse) for (const [k, s] of [['L', -1], ['R', 1]]) J('ear' + k, 'body', [s * .44, .47, .57], [-.12, s * -.25, s * -.2]);
  const xp = (s) => tub || mouse ? [V3(s * .2, -.1, .0), V3(s * .32, -.1, -.14), V3(s * .36, -.12, -.36), V3(s * .36, -.08, -.52), V3(s * .36, -.01, -.62)] : [V3(s * .16, .06, .0), V3(s * .3, .07, -.12), V3(s * .36, .02, -.32), V3(s * .37, .05, -.5), V3(s * .37, .12, -.62)]; for (const k of ['L', 'R']) J('exhaust' + k, 'body', [0, tub || mouse ? .2 : .4, -.93]);
  const A = new Parts(M);
  for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R'; const e = exhaust(A, 'exhaust' + k, s, xp(s), .055); const f = M.joint('flame' + k, 'exhaust' + k, e.p.toArray()); f.quaternion.copy(e.q); f.userData.rest.r.copy(f.rotation); }
  M.each((s, k) => { wheel(A, 'wheelF' + k, s, fr, mouse ? .3 : FW, C); wheel(A, 'wheelR' + k, s, rr, mouse ? .34 : RW, C); });
  if (tub) bathtub(A, C); else if (mouse) windup(A, C); else sprocket(A, C);
  A.done(sheet(C, number));
  M.socket('seat', 'body', [0, tub ? .36 : .25, -.14]); M.socket('gripL', 'wheel', [-.185, .02, 0]); M.socket('gripR', 'wheel', [.185, .02, 0]);
  const fm = K.glow('#ffffff').clone(); fm.vertexColors = true; for (const k of ['L', 'R']) M.add(flameGeo(.1, .55), fm, 'flame' + k, { name: 'flame', shadow: false }).visible = false;
  M.bake(); M.kart = { body, fr, rr }; return M;
}

// ---------- movement
// drive values a game can feed straight in: roll (wheel turn in radians), steer (-1..1), lean, plus the looping clips below
const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin((u - a) / (b - a) * Math.PI));
// (kept for games that want one landing only: play t from 0 to BOUNCE_LOOP once)
export const BOUNCE_LOOP = 1.6;
export function poseKart(M, t, anim = 'idle') {
  const J = M.rest(), FR = M.kart.fr, RR = M.kart.rr, W = K.wave, S = Math.sin, each = (f) => { f(-1, 'L'); f(1, 'R'); }, bodyY = (d) => { J.body.position.y += d; };
  const roll = (v) => { const d = t * v; each((s, k) => { J['wheelF' + k].rotation.x = d / FR; J['wheelR' + k].rotation.x = d / RR; }); };
  const steer = (a) => { J.steerL.rotation.y = J.steerR.rotation.y = a; J.wheel.rotation.z -= a * 2.1; };
  // the engine never sits still: cylinders shiver, pipes tremble, the whole car hums
  const purr = (k, hz = 9) => { J.engine.position.y += .007 * k * S(t * hz * TAU); J.engine.rotation.z += .02 * k * S(t * hz * TAU * .5); each((s, q) => { J['exhaust' + q].rotation.x += .018 * k * S(t * hz * TAU + s); J['lamp' + q].rotation.z += .006 * k * S(t * hz * TAU + s * 2); }); J.wing.rotation.x += .006 * k * S(t * hz * TAU * .5 + 1); J.hornBulb.rotation.x += .03 * k * S(t * hz * TAU * .5); };
  if (J.key) J.key.rotation.y = t * ({ idle: 1.2, drive: 7, drift: 5, boost: 22, bounced: 0 }[anim] ?? 1.2);
  const flame = (k) => { M.root.traverse((o) => { if (o.name === 'flame') o.visible = k > .02; }); each((s, q) => { const f = 1 + .18 * S(t * 47 + s) + .12 * S(t * 31 + s * 2); J['flame' + q].scale.set(k * (1.12 - .12 * f), Math.max(.01, k * f), k * (1.12 - .12 * f)); }); };
  flame(0);
  if (anim === 'drive') {
    const v = 7, a = S(t * 1.15 * 1.3) * .3; roll(v); steer(a); purr(.7, 13);
    const b = Math.abs(S(t * 7.3)) * .5 + .5 * S(t * 11.1); bodyY(.016 * b); J.body.rotation.set(-.018 + .012 * S(t * 7.3), 0, a * .22); J.bonnet.rotation.x = -.012 * Math.max(0, S(t * 11.1)); J.bumper.rotation.x = .02 * S(t * 11.1 - .7);
    J.wing.rotation.x -= .02 * S(t * 7.3 - .8); J.horn.rotation.z += .03 * S(t * 11.1); each((s, k) => { const h = Math.max(0, S(t * 9 + s * 1.7)) * .018; J['steer' + k].position.y += h; J['axle' + k].position.y += Math.max(0, S(t * 9 + s * 1.7 - 1.2)) * .018; });
  } else if (anim === 'drift') {
    // one long slide each way: tail out, front wheels steered into it, body rolled over the outside wheels
    const L = 3.2, u = (t % L) / L, side = u < .5 ? 1 : -1, q = (u * 2) % 1, k = sstep(0, .22, q) * (1 - sstep(.84, 1, q)), hop = bump(q, 0, .2); roll(6); purr(1, 14);
    steer(-side * .5 * k); J.body.rotation.set(-.03 * k, 0, side * (.13 * k + .012 * k * S(t * 34))); J.body.position.y += .1 * hop - .015 * k; J.body.position.x += side * .05 * k;
    const yaw = side * .42 * k; for (const n of ['body', 'steerL', 'steerR', 'axleL', 'axleR']) { const o = J[n], x = o.position.x, z = o.position.z, c = Math.cos(yaw), d = S(yaw); o.position.x = x * c + z * d; o.position.z = -x * d + z * c; }
    J.body.rotation.order = 'YXZ'; J.body.rotation.y = yaw; each((s, w) => { J['steer' + w].rotation.order = J['axle' + w].rotation.order = 'YXZ'; J['steer' + w].rotation.y += yaw; J['axle' + w].rotation.y = yaw; J['steer' + w].position.y += .09 * hop; J['axle' + w].position.y += .09 * hop; const out = s === side ? 1 : 0; J['steer' + w].rotation.z = -side * .06 * k; J['axle' + w].rotation.z = -side * .07 * k; J['axle' + w].scale.y = 1 - .03 * out * k; });
    J.wing.rotation.z = -side * .05 * k; J.horn.rotation.z += side * .12 * k; J.bumper.rotation.z = -side * .04 * k; J.chair.rotation.z = side * .05 * k;
  } else if (anim === 'boost') {
    // squat, then the flames catch and the nose lifts
    const L = 2.2, u = (t % L) / L, pre = bump(u, 0, .2), k = sstep(.13, .2, u) * (1 - sstep(.84, .97, u)), kick = u > .15 ? K.jelly((u - .15) * L, 2.6, 3.2) : 0;
    roll(9); purr(1 + 1.4 * k, 15); flame(k * (1 + .5 * bump(u, .13, .34))); J.body.rotation.x = .06 * pre - .075 * k - .05 * kick * k + .035 * bump(u, .86, 1); bodyY(-.035 * pre + .012 * S(t * 60) * k); J.body.position.z += -.05 * pre + .05 * k;
    J.wing.rotation.x += .16 * k + .02 * S(t * 41) * k; J.bonnet.rotation.x = -(.05 * k + .025 * k * Math.abs(S(t * 37))); J.spring.scale.y = .12 + .2 * k; J.chair.rotation.x = -.09 * k; each((s, q) => { J['exhaust' + q].scale.set(1 + .1 * k, 1 + .1 * k, 1 + .04 * S(t * 50) * k); J['lamp' + q].scale.setScalar(1 + .05 * k); J['axle' + q].scale.y = 1 - .05 * k; J['axle' + q].position.y -= RR * .05 * k; J['steer' + q].position.y += .05 * k * Math.max(0, .4 + kick); }); J.horn.rotation.x -= .14 * k;
  } else if (anim === 'bounced') {
    // Pip lands at 0.12 s into the loop. h = seconds since the hit
    const h = (t % BOUNCE_LOOP) - .12, sq = h < 0 ? 0 : h < .09 ? K.ease(h / .09) : K.jelly(h - .09, 2.9, 3.6), late = (d, hz, dm) => (h < d ? 0 : Math.exp(-(h - d) * dm) * S((h - d) * hz * TAU)); purr(.5 + 1.5 * Math.max(0, 1 - Math.max(0, h)) * (h > 0 ? 1 : 0), 10);
    const dip = Math.max(-.62, sq); // + down, - springing back up
    J.body.position.y -= .125 * dip; J.body.scale.set(1 + .055 * dip, 1 - .13 * dip, 1 + .035 * dip); J.body.rotation.x = .035 * late(.1, 2.9, 3.4); J.body.rotation.z = .03 * late(.12, 3.6, 3);
    each((s, k) => { // wheels splay under the load, then toe back in; tyres bulge
      const sp = Math.max(-.35, dip); for (const [n, r] of [['steer', FR], ['axle', RR]]) { const o = J[n + k]; o.rotation.z = s * .26 * sp; o.position.x += s * .075 * sp; const c = .16 * Math.max(0, sp); o.scale.set(1 + c * .8, 1 - c, 1 + c * .3); o.position.y += -r * c + Math.abs(S(.3 * sp)) * .13 + (n === 'steer' ? .06 : .045) * bump(h, .2, .42); } J['steer' + k].rotation.y = s * .16 * sp; });
    // the bonnet flies open like a laugh, the spring boings out, it claps shut and rattles
    const open = h < .19 ? 0 : h < .72 ? Math.pow(S(clamp((h - .19) / .53, 0, 1) * Math.PI), .75) : .2 * Math.abs(S((h - .72) * 17)) * Math.exp(-(h - .72) * 6.5); J.bonnet.rotation.x = -.72 * open - .02 * Math.max(0, dip); J.spring.scale.y = .12 + .95 * open * (1 + .25 * late(.18, 8, 2)); J.spring.rotation.z = .22 * late(.1, 5, 2.6) * open; J.spring.rotation.x = -.25 * open;
    each((s, k) => { J['lamp' + k].rotation.set(.34 * late(.05, 5.2, 4), s * .16 * late(.07, 6.1, 4), s * .14 * late(.05, 7, 4)); J['lamp' + k].scale.setScalar(1 + .16 * bump(h, .02, .4) + .05 * late(.4, 5, 5)); J['exhaust' + k].rotation.set(.3 * late(.03, 5.5, 3.6), s * .14 * late(.06, 6.5, 3.6), 0); });
    J.bumper.rotation.z = .13 * late(.04, 5, 3.4); J.bumper.position.y += -.05 * late(.02, 4.4, 4); J.bumper.rotation.x = .16 * late(.05, 4, 4);
    J.wing.rotation.x = .3 * late(.05, 4.1, 3.2); J.wing.rotation.z = .09 * late(.09, 6, 3.4); J.wing.position.y -= .04 * late(.02, 5, 4); J.engine.position.y += .07 * bump(h, .1, .34); J.engine.rotation.z += .16 * late(.08, 7, 4); J.wheel.rotation.z = .5 * late(.05, 2.4, 3); J.chair.scale.y = 1 - .14 * dip; J.chair.rotation.x = -.14 * late(.04, 3.4, 3.5);
    // honk! the bulb is squeezed flat, the brass bell swells: once long, once short
    const honk = Math.max(bump(h, 0, .3), .7 * bump(h, .36, .56)); J.hornBulb.scale.set(1 - .25 * honk, 1 - .55 * honk, 1 - .3 * honk); J.horn.scale.set(1 + .42 * honk, 1 + .42 * honk, 1 + .22 * honk); J.horn.rotation.x += -.35 * honk + .2 * late(.3, 5, 4); J.horn.rotation.z += .1 * S(t * 90) * honk;
  } else { // idle: engine purring, with a blip of the throttle every few seconds
    const u = t % 3.2, blip = bump(u, 2.2, 2.55) + .7 * bump(u, 2.6, 2.85); purr(1 + 1.6 * blip, 8); bodyY(.004 * S(t * 16 * Math.PI)); J.body.rotation.z = .006 * S(t * 8 * Math.PI) + .028 * blip; J.body.rotation.x = -.012 * blip; J.bonnet.rotation.x = -.008 * (1 + S(t * 16 * Math.PI)) - .04 * blip; J.hornBulb.scale.setScalar(1 + .03 * W(t, .6)); each((s, k) => { J['exhaust' + k].scale.setScalar(1 + .07 * blip); });
  }
  if (anim === 'bounced' && M.kart.body !== 'sprocket') { const h = (t % BOUNCE_LOOP) - .12, o = J.spring.scale.y - .12; if (M.kart.body === 'bathtub') { J.bonnet.rotation.x *= -.35; J.bonnet.position.y += .34 * o; J.bonnet.rotation.y = h > 0 ? .9 * Math.sin(h * 14) * Math.exp(-h * 3) : 0; } else { const w = h > 0 ? Math.exp(-h * 3.2) * Math.sin(h * 30) : 0; J.earL.rotation.z += .45 * w; J.earR.rotation.z -= .45 * w; J.key.rotation.y = h > 0 ? 9 * (1 - Math.exp(-h * 3)) * (1 - sstep(1.2, 1.48, h)) : 0; } } else if (J.earL) { const w = .05 * S(t * 11); J.earL.rotation.x -= (anim === 'boost' ? .35 : anim === 'drive' ? .15 : 0) + w; J.earR.rotation.x -= (anim === 'boost' ? .35 : anim === 'drive' ? .15 : 0) - w; J.wing.rotation.z += .12 * S(t * 5); }
  return J;
}
// Pip at the wheel. Knees over the seat edge, boots on the floor, both hands on the rim wherever it turns
export function seatPip(M, pip) { pip.root.position.set(0, -.345 * 1.25, 0); M.J.seat.add(pip.root); return pip; }
export function drivePip(M, pip, t, anim, dt = 1 / 60) {
  const R = pip.joints, w = V3(); pip.pose(t, 'drive', dt);
  for (const [k, s] of [['L', -1], ['R', 1]]) { R['leg' + k].rotation.set(-1.3, 0, s * .1); R['shin' + k].rotation.x = .95; R['foot' + k].rotation.set(.1, s * .1, 0); }
  const h = (t % BOUNCE_LOOP) - .12, sq = anim === 'bounced' && h > 0 ? (h < .09 ? K.ease(h / .09) : K.jelly(h - .09, 2.9, 3.6)) : 0, st = M.J.wheel.rotation.z;
  R.spine.rotation.set(.05 + .16 * sq - (anim === 'boost' ? .08 : 0), 0, -M.J.body.rotation.z * .9 - st * .05); R.head.rotation.x += .14 * sq; R.head.rotation.y = R.head.rotation.y * .4 - st * .28; R.head.rotation.z = -M.J.body.rotation.z * .6; R.head.scale.set(1 + .06 * sq, 1 - .1 * sq, 1 + .06 * sq); R.pom.scale.setScalar(1); R.pom.rotation.x += -.9 * sq; R.hips.position.y += .1 * (h > .2 && anim === 'bounced' ? bump(h, .2, .5) : 0);
  for (const [i, b] of pip.rig.tails.entries()) b.forEach((n, j) => { n.rotation.x = j ? -.16 + .16 * Math.sin(t * 9 - j * 1.2 + i) : 1.72 + .1 * Math.sin(t * 7 + i); });
  M.root.updateMatrixWorld(true); for (const k of ['L', 'R']) pip.reach(k, M.J['grip' + k].getWorldPosition(w));
}
export default {
  id: 'kart_racer', label: 'Racing Kart', family: 'Karts', blurb: 'The kart is now a glossy toy racer with fat fenders, big headlamp eyes, a smiling bumper, a little engine and a brass horn. It is still the red kart with the yellow wing, and the Bathtub and Wind-Up Mouse karts have proper bodies of their own.',
  build: (o) => buildKart(o).root, anims: ['idle', 'drive', 'drift', 'boost', 'bounced'], animate: (g, t, { anim }) => poseKart(g.userData.model, t, anim),
  views: [{ label: 'Parked' }, { label: 'Driven by Pip', build: (o) => { const M = buildKart(o); M.pip = seatPip(M, makePip()); return M.root; }, animate: (g, t, { anim, dt }) => { const M = g.userData.model; poseKart(M, t, anim); drivePip(M, M.pip, t, anim, dt); } },
    { label: 'Pip bouncing on it', anims: ['bounced'], build: (o) => { const M = buildKart(o), g = new THREE.Group(); M.pip = makePip(); g.add(M.root, M.pip.root); g.userData.model = M; return g; }, animate: (g, t, { dt }) => { const M = g.userData.model, h = (t % BOUNCE_LOOP) - .12, top = M.kart.body === 'windup' ? .92 : M.kart.body === 'bathtub' ? .8 : .88; poseKart(M, t, 'bounced'); const down = h < 0 || h > .17 ? 0 : K.ease(clamp(h / .09, 0, 1)), u = h > .17 ? (h - .17) / 1.43 : h < 0 ? (h + 1.43) / 1.43 : 0; M.pip.pose(t, down || u > .95 ? 'crouch' : u < .55 ? 'cheer' : 'fall', dt); M.pip.root.position.set(0, top - .16 * (h > .17 ? 1 - Math.min(1, u * 12) : down) + 1.15 * 4 * u * (1 - u), M.kart.body === 'bathtub' ? -.1 : .72); } }],
  variants: [{ label: 'Standard Sprocket', opts: {} }, { label: 'Sprocket, blue 3', opts: { color: 'blue', number: 3 } }, { label: 'Sprocket, yellow 12', opts: { color: 'yellow', number: 12 } }, { label: 'Sprocket, green 8', opts: { color: 'green', number: 8 } }, { label: 'Bathtub', opts: { body: 'bathtub', color: 'teal', number: 5 } }, { label: 'Wind-Up Mouse', opts: { body: 'windup', color: '#8fa6d8', number: 2 } }],
  hitbox: ({ body } = {}) => (body === 'windup' ? [
    { type: 'box', size: [.95, .56, 1.1], pos: [0, .28, 1.0], bouncy: true, note: 'snout and bonnet' }, { type: 'box', size: [1.15, .62, .95], pos: [0, .24, -.05], bouncy: true, note: 'cockpit' }, { type: 'box', size: [1.1, .72, .95], pos: [0, .28, -1.0], bouncy: true, note: 'round back, with the key' },
    { type: 'box', size: [1.92, .6, .6], pos: [0, 0, .8], bouncy: true, note: 'front wheels' }, { type: 'box', size: [1.96, .69, .69], pos: [0, 0, -.8], bouncy: true, note: 'back wheels' }]
    : body === 'bathtub' ? [
      { type: 'box', size: [1.2, .65, 1.0], pos: [0, .3, .72], bouncy: true, note: 'front of the tub and the lamps' }, { type: 'box', size: [1.3, .68, 1.2], pos: [0, .3, -.38], bouncy: true, note: 'tub and foam' }, { type: 'box', size: [1.3, .96, .5], pos: [0, .3, -1.2], bouncy: true, note: 'boiler and brush' },
      { type: 'box', size: [2.0, .72, .72], pos: [0, 0, .8], bouncy: true, note: 'front wheels' }, { type: 'box', size: [2.04, .84, .84], pos: [0, 0, -.8], bouncy: true, note: 'back wheels' }]
      : [{ type: 'box', size: [1.7, .64, 1.2], pos: [0, .24, 1.03], bouncy: true, note: 'bonnet and bumper' }, { type: 'box', size: [1.56, .58, .95], pos: [0, .2, -.05], bouncy: true, note: 'cockpit' }, { type: 'box', size: [1.86, .72, .98], pos: [0, .28, -1.03], bouncy: true, note: 'rear and engine' },
        { type: 'box', size: [1.62, .16, .5], pos: [0, 1.16, -1.27], bouncy: true, note: 'wing' }, { type: 'box', size: [2.0, .72, .72], pos: [0, 0, .8], bouncy: true, note: 'front wheels' }, { type: 'box', size: [2.04, .84, .84], pos: [0, 0, -.8], bouncy: true, note: 'back wheels' }]),
  bounce: 'The suspension squashes, the wheels splay out, the bonnet flies open on a big yellow spring, and the lamps, bumper, wing and exhausts rattle. The horn honks twice as its rubber bulb is squeezed. On the Bathtub the rubber duck jumps up on its spring; on the Wind-Up Mouse the ears flap and the key whirls. A ground pound can play the same clip a little stronger.',
  notes: [
    "Other pieces: import { buildKart, poseKart, seatPip, drivePip } from './kart_racer.js'. buildKart({ body: 'sprocket' | 'bathtub' | 'windup', color: paint name or '#hex', number: 0 to 999, 0 for none }) returns the Model; its .root is the group.",
    'Joints to drive: wheelFL wheelFR wheelRL wheelRR (spin, rotation.x), steerL steerR (rotation.y), wheel (steering wheel, rotation.z), body (suspension), bonnet (rotation.x, negative opens), horn and hornBulb, wing, bumper, lampL lampR, engine, exhaustL exhaustR. Mouse only: key (rotation.y), earL earR.',
    'Sockets: seat (put the hips here), gripL gripR (hands on the steering wheel), flameL flameR (exhaust tips, +Y points out; good for smoke and flames).',
    'drift turns the whole kart about its middle inside the clip; if the game already turns the kart, use steer and body roll alone. In drive, drift and boost the kart stays in place.',
    'Honk sound at 0.12 s and again, shorter, at 0.48 s of bounced.',
  ].join(' '),
};

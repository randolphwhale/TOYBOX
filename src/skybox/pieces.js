// Skybox pieces: the decorative scenery around a level (hills, clouds, castles...). Plain models made in code, vertex colours only.
// They have no hitbox and no shadow. scene.js draws them; the skybox editor lists them.
//
// A piece: { id, label, blurb, group, y, d, s, cloud?, colours: [{ id, label, swatch, ...palette }], build(sculpt, palette) }
//   y, d, s : default height above the meadow (m), distance (m) and size when placed
//   build   : adds shapes in metres at size 1. The base sits at y = 0 and the front faces +Z (towards the level).
// To add a piece: write one entry in LIST. pieceGeometry() builds each id + colour once and every copy shares it.
import * as THREE from 'three';

// ------------------------------------------------------------------ sculpting helpers
const TAU = Math.PI * 2;
const rnd = (seed) => { let x = (seed * 7919) % 2147483647 || 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); };
const _c = new THREE.Color(), _d = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const M = (x = 0, y = 0, z = 0, o = {}) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));

// Vertex channels: position, normal, color (linear) and aux = (window glow, kind, band pattern).
//   kind 0 land, 1 cloud (whiter, hazes less), 2 light (rainbow: blends into the sky)
//   band pattern > 0: the surface shows soft lighter bands where fract(pattern) < 0.5
class Sculpt {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.aux = []; this.idx = []; }
  // shape: { pos, nor, idx, pat? }. paint: hex, or [bottom, top] = gradient over the shape's own height
  add(shape, paint, m = null, o = {}) {
    const base = this.pos.length / 3, n = shape.pos.length / 3, flip = m && m.determinant() < 0; if (m) _nm.getNormalMatrix(m);
    let y0 = Infinity, y1 = -Infinity; const ys = [];
    for (let i = 0; i < n; i++) {
      _v.fromArray(shape.pos, i * 3); _n.fromArray(shape.nor, i * 3); if (m) { _v.applyMatrix4(m); _n.applyMatrix3(_nm).normalize(); }
      if (o.floor != null && _v.y < o.floor) { _v.y = o.floor; _n.set(0, -1, 0); }
      this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z); ys.push(_v.y); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
      this.aux.push(o.glow || 0, o.kind || 0, shape.pat && o.bands ? 1 + shape.pat[i] : 0);
    }
    for (let i = 0; i < n; i++) {
      if (Array.isArray(paint)) _c.set(paint[0]).lerp(_d.set(paint[1]), y1 > y0 ? (ys[i] - y0) / (y1 - y0) : 0); else _c.set(paint);
      this.col.push(_c.r, _c.g, _c.b);
    }
    for (let i = 0; i < shape.idx.length; i += 3) { const [a, b, c] = [shape.idx[i], shape.idx[i + 1], shape.idx[i + 2]]; this.idx.push(base + a, base + (flip ? c : b), base + (flip ? b : c)); }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 3));
    g.setIndex(this.idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const normals = (pos, idx) => {
  const nor = new Array(pos.length).fill(0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    const [i0, i1, i2] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    a.fromArray(pos, i0); b.fromArray(pos, i1).sub(a); c.fromArray(pos, i2).sub(a); b.cross(c);
    for (const k of [i0, i1, i2]) { nor[k] += b.x; nor[k + 1] += b.y; nor[k + 2] += b.z; }
  }
  return nor;
};
const unit = (nor) => { for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; } return nor; };
// profile spun around Y: [[radius, y], ...] from bottom to top. wob(angle, t) scales the radius, pat(angle01, t) sets the band pattern.
function spin(profile, seg = 16, { wob = null, pat = null, lift = null } = {}) {
  const pos = [], idx = [], pt = [], R = profile.length, W = seg + 1;
  for (let j = 0; j < R; j++) for (let i = 0; i <= seg; i++) {
    const a = ((i % seg) / seg) * TAU, t = j / (R - 1), k = wob ? wob(a, t) : 1, r = profile[j][0] * k;
    pos.push(Math.sin(a) * r, profile[j][1] + (lift ? lift(a, t) : 0), Math.cos(a) * r); if (pat) pt.push(pat(i / seg, t));
  }
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (profile[j][0] > 1e-6) idx.push(a, b, d); if (profile[j + 1][0] > 1e-6) idx.push(a, d, c);
  }
  const nor = normals(pos, idx);
  for (let j = 0; j < R; j++) { // close the seam, and give each pole one shared normal
    const a = j * W * 3, b = a + seg * 3; for (let k = 0; k < 3; k++) { const s = nor[a + k] + nor[b + k]; nor[a + k] = nor[b + k] = s; }
    if (profile[j][0] <= 1e-6) { const s = [0, 0, 0]; for (let i = 0; i < seg; i++) for (let k = 0; k < 3; k++) s[k] += nor[a + i * 3 + k]; for (let i = 0; i <= seg; i++) for (let k = 0; k < 3; k++) nor[a + i * 3 + k] = s[k]; }
  }
  return { pos, nor: unit(nor), idx, pat: pat ? pt : null };
}
const fromGeo = (g) => { const s = { pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], idx: g.index ? [...g.index.array] : [...Array(g.attributes.position.count).keys()] }; g.dispose(); return s; };
const BOX = fromGeo(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
const box = (w, h, d, x = 0, y = 0, z = 0, o = {}) => [BOX, M(x, y, z, { ...o, sx: w, sy: h, sz: d })];
const BALL = (seg = 12, rings = 7) => spin(Array.from({ length: rings + 1 }, (_, j) => { const p = (j / rings) * Math.PI; return [j === 0 || j === rings ? 0 : Math.sin(p), -Math.cos(p)]; }), seg);
const ball = BALL(), ballLow = BALL(9, 5), tuft = BALL(7, 4);
const cyl = (r0, r1, h, seg = 10) => spin([[r0, 0], [r1, h]], seg);
const disc = (r, y = 0, seg = 16) => spin([[r, y], [0, y]], seg);
const cone = (r, h, seg = 10) => spin([[0, 0], [r, 0], [r * 0.52, h * 0.44], [0, h]], seg);
const join = (a, b) => { const n = a.pos.length / 3; return { pos: [...a.pos, ...b.pos], nor: [...a.nor, ...b.nor], idx: [...a.idx, ...b.idx.map((i) => i + n)], pat: a.pat ? [...a.pat, ...(b.pat || Array(b.pos.length / 3).fill(0))] : null }; };
// a hill: full = roundness of the shoulders (1 = half ball, lower = pointier, higher = blockier)
function mound(r, h, { seg = 20, rings = 7, full = 1, seed = 1, rough = 0.07, foot = 0.12, pat = null } = {}) {
  const R = rnd(seed), a1 = R() * TAU, a2 = R() * TAU, a3 = R() * TAU;
  const prof = [];
  for (let j = 0; j <= rings; j++) { const t = j / rings, p = (t * Math.PI) / 2; prof.push([j === rings ? 0 : r * (Math.pow(Math.cos(p), full) + foot * (1 - t) ** 3), h * Math.pow(Math.sin(p), 1.15)]); }
  const wob = (a) => 1 + rough * (Math.sin(a * 2 + a1) + 0.6 * Math.sin(a * 3 + a2) + 0.4 * Math.sin(a * 5 + a3));
  return join(spin(prof, seg, { wob, pat }), spin([[0, 0], [prof[0][0], 0]], seg, { wob })); // closed below, so a hill lifted off the ground still looks whole
}
const contour = (n, w = 0.16) => (a, t) => t * n + w * Math.sin(a * TAU * 3) + w * 0.6 * Math.sin(a * TAU * 5 + 1);

// ------------------------------------------------------------------ parts shared by several pieces
const tree = (S, p, x, y, z, s, kind = 0) => {
  if (kind) { S.add(cone(3.1, 5.6, 7), [p.pineLo, p.pine], M(x, y + 1.4 * s, z, { s })); S.add(cone(2.3, 4.6, 7), [p.pineLo, p.pine], M(x, y + 4.6 * s, z, { s })); }
  else { S.add(ballLow, [p.leafLo, p.leaf], M(x, y + 4.4 * s, z, { sx: 3.3 * s, sy: 3.5 * s, sz: 3.3 * s })); }
  S.add(cyl(0.75, 0.6, 2.4, 5), p.bark, M(x, y, z, { s }));
};
const bush = (S, hex, x, y, z, s) => S.add(tuft, hex, M(x, y, z, { sx: 3.4 * s, sy: 2.5 * s, sz: 3 * s }));
const puff = (S, p, x, y, z, r, sq = 0.8, floor = 0) => S.add(r > 12 ? ball : ballLow, [p.lo, p.hi], M(x, y, z, { sx: r, sy: r * sq, sz: r * 0.8 }), { kind: 1, floor });
const tower = (S, p, x, y, z, r, h, roof, { win = 2, flag = false, seg = 10 } = {}) => {
  S.add(spin([[r * 1.12, 0], [r, h * 0.12], [r * 0.96, h * 0.84], [r * 1.22, h * 0.9], [r * 1.22, h]], seg), [p.wallLo, p.wall], M(x, y, z));
  S.add(cone(r * 1.55, roof, seg), [p.roofLo, p.roof], M(x, y + h * 0.985, z));
  for (let i = 0; i < win; i++) { const a = win === 1 ? 0 : (i / (win - 1) - 0.5) * 1.3, wy = y + h * (0.68 - 0.24 * (i % 2)); S.add(...box(r * 0.4, r * 0.8, r * 0.3, x + Math.sin(a) * r * 0.92, wy, z + Math.cos(a) * r * 0.92, { ry: a }), p.glass, { glow: 1 }); }
  if (flag) { const top = y + h + roof * 0.95; S.add(cyl(r * 0.07, r * 0.07, r * 1.7, 4), p.wall, M(x, top, z)); S.add(...box(r * 1.25, r * 0.65, r * 0.08, x + r * 0.62, top + r * 0.95, z), p.flag); }
};
{ const add = Sculpt.prototype.add; Sculpt.prototype.add = function (shape, a, b, c) { return a?.isMatrix4 ? add.call(this, shape, b, a, c) : add.call(this, shape, a, b, c); }; } // box() gives [shape, matrix] first

// ------------------------------------------------------------------ palettes
const TREES = { leaf: 0x74d251, leafLo: 0x38a052, pine: 0x4bb26c, pineLo: 0x2a8a5c, bark: 0x9a6b45 };
const GREEN = { id: 'spring', label: 'Spring green', swatch: '#7ed454', lo: 0x4fb84c, hi: 0xa8ea52, bush: 0x5cc04f, ...TREES };
const DEEP = { id: 'deep', label: 'Deep green', swatch: '#3fae62', lo: 0x35995a, hi: 0x78d763, bush: 0x3aa556, ...TREES };
const BLUEG = { id: 'far', label: 'Far away', swatch: '#8ccfc0', lo: 0x5fb4b0, hi: 0xa4dcb8, bush: 0x6fbfae, leaf: 0x7ccaa8, leafLo: 0x55a99c, pine: 0x62b49e, pineLo: 0x4a9c98, bark: 0x8f8a7c };
const GOLD = { id: 'autumn', label: 'Autumn gold', swatch: '#efb84a', lo: 0xc98a3c, hi: 0xf7d46a, bush: 0xe08a3f, leaf: 0xf2a23e, leafLo: 0xcf6a34, pine: 0xc9a040, pineLo: 0x94743a, bark: 0x86563a };
const CLOUDS = [
  { id: 'white', label: 'White', swatch: '#ffffff', lo: 0xdcebfa, hi: 0xffffff },
  { id: 'peach', label: 'Peach', swatch: '#ffd9c2', lo: 0xf0b8b4, hi: 0xffeedd },
  { id: 'lilac', label: 'Lilac', swatch: '#d9cdf6', lo: 0xb4a8e0, hi: 0xf1eaff },
  { id: 'rain', label: 'Rain grey', swatch: '#a9b6c8', lo: 0x7f8ea6, hi: 0xc4cfdd },
];
const CASTLES = [
  { id: 'coral', label: 'Coral roofs', swatch: '#f0705c', wall: 0xfff3dc, wallLo: 0xdcc6b0, roof: 0xf57a62, roofLo: 0xcf4a4c, flag: 0xffd049, glass: 0x5a86b8, door: 0x9b6842 },
  { id: 'azure', label: 'Blue roofs', swatch: '#4f8fe6', wall: 0xf7f6ff, wallLo: 0xc6cfe6, roof: 0x5f9cf0, roofLo: 0x3568c4, flag: 0xff8a5c, glass: 0x55709e, door: 0x86614a },
  { id: 'plum', label: 'Plum roofs', swatch: '#9a6fd0', wall: 0xf3ead8, wallLo: 0xc9b8b8, roof: 0xa77fdc, roofLo: 0x7450ac, flag: 0x7fe0c0, glass: 0x5c6a9c, door: 0x7c5a4c },
  { id: 'moss', label: 'Old stone', swatch: '#86a878', wall: 0xcfd3c2, wallLo: 0x93a092, roof: 0x8fb87c, roofLo: 0x5c8a68, flag: 0xf0d070, glass: 0x4a5e6e, door: 0x6a5442 },
];

// ------------------------------------------------------------------ the pieces
export const SKYBOX_GROUPS = [{ id: 'land', label: 'Hills' }, { id: 'sky', label: 'Clouds' }, { id: 'place', label: 'Places' }];
const LIST = [
  { id: 'hill', label: 'Rolling hill', blurb: 'A long, soft hill with bushes on its side.', group: 'land', y: 0, d: 250, s: 1, colours: [GREEN, DEEP, BLUEG, GOLD],
    build(S, p) {
      S.add(mound(62, 36, { seg: 20, rings: 6, seed: 3, full: 1.15, pat: contour(3.4) }), [p.lo, p.hi], null, { bands: 1 });
      S.add(mound(40, 22, { seg: 14, rings: 5, seed: 5, full: 1.1, pat: contour(2.4) }), [p.lo, p.hi], M(44, 0, 12), { bands: 1 });
      for (const [x, y, z, s] of [[-26, 14, 44, 1.5], [-20, 12, 47, 1.1], [18, 24, 34, 1.3], [58, 10, 38, 1.4], [2, 35.4, 4, 1.4], [6, 35, 7, 1]]) bush(S, p.bush, x, y, z, s);
    } },
  { id: 'hill_tall', label: 'Tall round hill', blurb: 'Stands up like a thumb. Good in groups of different sizes.', group: 'land', y: 0, d: 260, s: 1, colours: [GREEN, DEEP, BLUEG, GOLD],
    build(S, p) {
      S.add(mound(34, 74, { seg: 20, rings: 8, full: 0.62, rough: 0.035, foot: 0.22, seed: 8, pat: (a, t) => a * 7 + t * 1.6 }), [p.lo, p.hi], null, { bands: 1 });
      bush(S, p.bush, -20, 3, 34, 1.6); bush(S, p.bush, -13, 2, 37, 1.1); bush(S, p.bush, 26, 3, 28, 1.5);
    } },
  { id: 'hill_steps', label: 'Terraced hill', blurb: 'Flat green steps with sandy sides, and a tree on top.', group: 'land', y: 0, d: 230, s: 1,
    colours: [{ ...GREEN, side: 0xf0d49a, sideLo: 0xc99a68 }, { ...DEEP, side: 0xd8b48a, sideLo: 0xa57b5c }, { ...BLUEG, side: 0xcfe0cc, sideLo: 0x9cc4bc }, { ...GOLD, side: 0xf0d0a8, sideLo: 0xb98060 }],
    build(S, p) {
      let y = 0; const lay = [[48, 14, 1], [35, 15, 2], [21, 16, 3]];
      lay.forEach(([r, h, k], i) => {
        const w = (a) => 1 + 0.06 * Math.sin(a * 3 + k * 2) + 0.04 * Math.sin(a * 5 + k), m = M(i * 3, y, -i * 4), hi = i / 2;
        const top = '#' + new THREE.Color(p.lo).lerp(new THREE.Color(p.hi), 0.55 + 0.45 * hi).getHexString();
        S.add(spin([[r * 1.05, 0], [r, h * 0.85]], 20, { wob: w }), [p.sideLo, p.side], m);
        S.add(spin([[r * 1.0, h * 0.62], [r * 1.07, h * 0.78], [r * 1.02, h], [r * 0.6, h * 1.04], [0, h * 1.05]], 20, { wob: w, pat: (a) => a * 1 }), top, m); y += h;
      });
      tree(S, p, 8, y, -8, 1.9); tree(S, p, -26, 14, 22, 1.4); tree(S, p, -20, 14, 27, 1.1, 1); tree(S, p, 30, 29, 2, 1.1, 1); bush(S, p.bush, 34, 14, 24, 1.3);
    } },
  { id: 'ridge', label: 'Mountain range', blurb: 'Far-off peaks. Put it behind everything else.', group: 'land', y: 0, d: 330, s: 1,
    colours: [{ id: 'blue', label: 'Blue, snowy', swatch: '#8fb6e6', lo: 0x7fbfc4, hi: 0x86a6e0, cap: 0xffffff, capLo: 0xd6e8fa }, { id: 'green', label: 'Green', swatch: '#6fbf94', lo: 0x5cb07a, hi: 0x86cfa0, cap: 0xb8e6a8, capLo: 0x92d49c }, { id: 'rose', label: 'Rose', swatch: '#dba0b4', lo: 0xb890b8, hi: 0xe6a8b0, cap: 0xffe6dc, capLo: 0xf4c6c4 }],
    build(S, p) {
      for (const [x, z, r, h, k] of [[-78, 6, 48, 66, 1], [-34, -8, 56, 104, 2], [22, -4, 52, 86, 3], [66, 4, 50, 70, 4], [104, 10, 38, 44, 5], [-112, 12, 34, 40, 6]]) {
        const w = (a, t) => 1 + (1 - t * 0.4) * (0.1 * Math.sin(a * 3 + k * 1.7) + 0.09 * Math.sin(a * 5 + k)), m = M(x, 0, z), prof = [[r * 1.15, 0], [r * 0.86, h * 0.2], [r * 0.6, h * 0.42], [r * 0.36, h * 0.66]];
        S.add(spin(prof, 13, { wob: w }), [p.lo, p.hi], m);
        S.add(spin([[r * 0.4, h * 0.62], [r * 0.2, h * 0.84], [r * 0.09, h * 0.97], [0, h]], 13, { wob: w, lift: (a, t) => (t < 0.05 ? Math.sin(a * 6 + k) * h * 0.035 : 0) }), [p.capLo, p.cap], m);
      }
    } },
  { id: 'grove', label: 'Grove', blurb: 'A clump of round and pointed trees.', group: 'land', y: 0, d: 190, s: 1, colours: [GREEN, DEEP, BLUEG, GOLD],
    build(S, p) {
      const R = rnd(21); S.add(mound(27, 3.4, { seg: 16, rings: 3, seed: 2 }), [p.lo, p.bush]);
      for (let i = 0; i < 10; i++) { const a = i * 2.4, d = 4 + 17 * Math.sqrt(i / 10); tree(S, p, Math.sin(a) * d * 1.15, 1.6, Math.cos(a) * d * 0.8, 1.7 + R() * 1.0, i % 3 === 1 ? 1 : 0); }
    } },
  { id: 'cloud', label: 'Puffy cloud', blurb: 'A small flat-bottomed cloud.', group: 'sky', cloud: true, y: 95, d: 260, s: 1, colours: CLOUDS,
    build(S, p) { for (const [x, y, z, r] of [[0, 4, 0, 12.5], [-12, 2, 1, 8.5], [12, 2, 2, 9], [5, 9, -1, 8.5], [-22, 0.6, 1, 5], [22, 0.6, 1, 5.4]]) puff(S, p, x, y, z, r); } },
  { id: 'cloud_bank', label: 'Cloud bank', blurb: 'A big pile of cloud. Low ones sit on the horizon.', group: 'sky', cloud: true, y: 40, d: 320, s: 1, colours: CLOUDS,
    build(S, p) { for (const [x, y, z, r] of [[-6, 13, 0, 26], [-34, 6, 2, 19], [22, 8, 2, 22], [47, 4, 3, 15], [-57, 3, 3, 13], [6, 30, -2, 18], [-18, 25, -1, 15], [36, 17, 0, 13], [64, 1, 3, 8.5], [-72, 0, 3, 7.5], [2, 4, 14, 13], [-22, 2, 12, 10]]) puff(S, p, x, y, z, r); } },
  { id: 'cloud_curl', label: 'Curly cloud', blurb: 'A breezy cloud with a curl at one end.', group: 'sky', cloud: true, y: 110, d: 270, s: 1, colours: CLOUDS,
    build(S, p) {
      // a flat ribbon that thins out along the wind and rolls up at the front
      const pts = [], N = 34; for (let i = 0; i <= N; i++) { const t = i / N; if (t < 0.45) { const u = t / 0.45; pts.push([-46 + u * 58, 2 + 3 * u * u, 0.5 + 4.2 * Math.sin((u * Math.PI) / 2)]); } else { const u = (t - 0.45) / 0.55, a = -Math.PI / 2 + u * TAU * 1.35, r = 14 * (1 - u * 0.78); pts.push([12 + Math.cos(a) * r, 19 + Math.sin(a) * r, 4.7 * (1 - u * 0.55)]); } }
      const pos = [], idx = [], K = 7;
      pts.forEach(([x, y, r], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let k = 0; k < K; k++) { const q = (k / K) * TAU; pos.push(x + nx * Math.cos(q) * r, y + ny * Math.cos(q) * r, Math.sin(q) * r * 1.1); } });
      for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + ((k + 1) % K), c = a + K, d = b + K; idx.push(a, b, d, a, d, c); }
      for (const e of [0, N]) { const c = pos.length / 3; pos.push(pts[e][0], pts[e][1], 0); for (let k = 0; k < K; k++) { const a = e * K + k, b = e * K + ((k + 1) % K); if (e) idx.push(c, a, b); else idx.push(c, b, a); } }
      S.add({ pos, nor: unit(normals(pos, idx)), idx }, [p.lo, p.hi], null, { kind: 1 });
      for (const [x, y, z, r] of [[-4, 2, 0, 8.5], [-16, 1.4, 1, 7], [9, 1.4, 1, 6.5], [-28, 1, 0, 4.6]]) puff(S, p, x, y, z, r, 0.8, -3);
    } },
  { id: 'spire', label: 'Castle spire', blurb: 'One tall tower with a pointed roof. The windows light up at night.', group: 'place', y: 0, d: 240, s: 1, colours: CASTLES,
    build(S, p) { tower(S, p, 0, 0, 0, 7.5, 58, 24, { win: 3, flag: true, seg: 12 }); tower(S, p, 9.5, 0, 3, 4.2, 34, 13, { win: 1 }); S.add(cyl(13, 12, 7, 12), [p.wallLo, p.wall], M(2, 0, 1)); S.add(disc(12, 7, 12), p.wallLo, M(2, 0, 1)); S.add(...box(6, 9, 2, 1, 0, 12.4), p.door); } },
  { id: 'castle', label: 'Castle', blurb: 'A castle with many spires. The windows light up at night.', group: 'place', y: 0, d: 300, s: 1, colours: CASTLES,
    build(S, p) {
      S.add(cyl(35, 33, 17, 16), [p.wallLo, p.wall]); S.add(disc(33, 17, 16), p.wallLo);
      for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; S.add(...box(6.4, 4, 2.4, Math.sin(a) * 32.4, 17, Math.cos(a) * 32.4, { ry: a }), p.wall); }
      S.add(spin([[20, 0], [19, 26], [21, 29], [21, 33], [0, 33]], 12), [p.wallLo, p.wall], M(0, 12, -5));
      tower(S, p, 0, 40, -6, 9, 40, 32, { win: 3, flag: true, seg: 12 }); tower(S, p, -17, 26, -3, 6, 34, 21, { win: 2, seg: 10 }); tower(S, p, 17, 22, -4, 6.6, 48, 24, { win: 3, seg: 10, flag: true });
      tower(S, p, -31, 0, 12, 7, 38, 19, { win: 1 }); tower(S, p, 31, 0, 12, 7, 32, 17, { win: 1 }); tower(S, p, 9, 38, 9, 4.2, 18, 13, { win: 1 }); tower(S, p, -12, 0, 32, 5, 25, 12, { win: 1, seg: 8 }); tower(S, p, 12, 0, 32, 5, 25, 12, { win: 1, seg: 8 });
      S.add(...box(12, 14, 3, 0, 0, 33.2), p.door); for (const x of [-10, -3.4, 3.4, 10]) S.add(...box(2.6, 5, 1.5, x, 31, 13.8 - Math.abs(x) * 0.28), p.glass, { glow: 1 });
    } },
  { id: 'windmill', label: 'Windmill', blurb: 'A little mill with four big sails.', group: 'place', y: 0, d: 200, s: 1,
    colours: [{ id: 'red', label: 'Red cap', swatch: '#ee6a5a', wall: 0xfff4e0, wallLo: 0xe0c8ae, roof: 0xf07862, roofLo: 0xc84c4a, sail: 0xffffff, arm: 0xa87650, glass: 0x5a86b8, door: 0x9b6842, bush: 0x4fb355 }, { id: 'blue', label: 'Blue cap', swatch: '#5a94ea', wall: 0xfaf7ee, wallLo: 0xc9cfdc, roof: 0x5f9cf0, roofLo: 0x3b6cc6, sail: 0xfff0c8, arm: 0x8a6a56, glass: 0x55709e, door: 0x86614a, bush: 0x4fb355 }, { id: 'yellow', label: 'Yellow cap', swatch: '#f5c348', wall: 0xf3e3cc, wallLo: 0xc7a88c, roof: 0xf8cf58, roofLo: 0xdb9836, sail: 0xffffff, arm: 0x94664a, glass: 0x5c7a9c, door: 0x7c5a4c, bush: 0x4fb355 }],
    build(S, p) {
      S.add(spin([[12.5, 0], [9.6, 14], [8, 30], [8.8, 31.5], [8.8, 33]], 12), [p.wallLo, p.wall]); S.add(spin([[9.8, 0], [8.8, 5], [5, 10], [0, 12]], 12), [p.roofLo, p.roof], M(0, 32.5, 0));
      S.add(...box(4.6, 7.5, 2, 0, 0, 11.6), p.door); S.add(...box(2.8, 3.6, 1.6, 0, 18, 8.5), p.glass, { glow: 1 }); S.add(...box(2, 2, 7, 0, 33, 9), p.arm);
      for (let i = 0; i < 4; i++) { const a = 0.42 + (i / 4) * TAU, m = (x, w, l, y, z) => new THREE.Matrix4().makeTranslation(0, 34, 12.4 + z).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(M(x, y, 0, { sx: w, sy: l, sz: 0.7 })); S.add(BOX, m(0, 1.2, 24, 0, 0), p.arm); S.add(BOX, m(2.9, 4.8, 18, 5.5, 0.1), p.sail); }
      for (const [x, z, s] of [[-13, 9, 1.4], [-18, 5, 1], [15, 7, 1.3]]) bush(S, p.bush, x, 0.5, z, s);
    } },
  { id: 'isle', label: 'Floating island', blurb: 'A scrap of meadow hanging in the air.', group: 'place', y: 80, d: 230, s: 1, colours: [{ ...GREEN, rock: 0xd9ab78, rockLo: 0x8e6a62 }, { ...DEEP, rock: 0xb9bccb, rockLo: 0x6f7896 }, { ...GOLD, rock: 0xd79a78, rockLo: 0x8a5a5e }],
    build(S, p) {
      const w = (a, t) => 1 + 0.08 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5) + (1 - t) * 0.12 * Math.sin(a * 4 + 2);
      S.add(spin([[0, -30], [3, -25], [7.5, -16], [14, -8], [18, -1.5], [19, 1]], 15, { wob: w }), [p.rockLo, p.rock]);
      S.add(spin([[18, -1.5], [20.6, 0.4], [19.6, 3.2], [12, 4.8], [0, 6]], 15, { wob: w, pat: contour(2) }), [p.lo, p.hi], null, { bands: 1 });
      S.add(spin([[0, -10], [2.4, -7], [4.6, -2], [5, 0]], 8), [p.rockLo, p.rock], M(24, -10, 3)); S.add(spin([[4.6, -0.8], [5.6, 0], [5, 1.2], [0, 1.8]], 8), p.hi, M(24, -10, 3));
      tree(S, p, -6, 4.6, 1, 1.7); tree(S, p, 4, 4.8, -5, 1.4, 1); tree(S, p, 9, 3.8, 4, 1.15); bush(S, p.bush, -13, 3.4, 5, 0.9); bush(S, p.bush, 2, 4.6, 9, 0.8);
    } },
  { id: 'rainbow', label: 'Rainbow', blurb: 'A big soft arch of colour.', group: 'sky', y: -20, d: 310, s: 1, light: true,
    colours: [{ id: 'bright', label: 'Bright', swatch: '#ff9a6a', bands: [0xff7a76, 0xffb35c, 0xffe873, 0x8fe07c, 0x6cc4ff, 0xa794f5] }, { id: 'soft', label: 'Soft', swatch: '#f3b8d8', bands: [0xffb3c0, 0xffd6b0, 0xfff3bd, 0xc6f0c4, 0xb8e2ff, 0xd3c8fb] }],
    build(S, p) {
      const N = 26; p.bands.forEach((hex, b) => { const r1 = 112 - b * 4.6, r0 = r1 - 4.6, pos = [], idx = [], nor = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; for (const r of [r0, r1]) { pos.push(-Math.cos(a) * r, Math.sin(a) * r, 0); nor.push(0, 0.6, 0.8); } if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const back = idx.map((v) => v); for (let i = 0; i < idx.length; i += 3) { [back[i + 1], back[i + 2]] = [idx[i + 2], idx[i + 1]]; } S.add({ pos, nor, idx: [...idx, ...back] }, hex, null, { kind: 2 }); });
    } },
  { id: 'lake', label: 'Lake with an island', blurb: 'Bright water with a sandy shore and an island in the middle.', group: 'land', y: 0, d: 170, s: 1, colours: [{ ...GREEN, water: 0x4cc8f0, deep: 0x2f9fe0, foam: 0xd8f8ff, sand: 0xf8e4b0 }, { ...DEEP, water: 0x4fd6c8, deep: 0x2aa6b0, foam: 0xdcfff4, sand: 0xf0e0b8 }, { ...GOLD, water: 0x6fb8e8, deep: 0x4a86c8, foam: 0xe6f6ff, sand: 0xf0d6a0 }],
    build(S, p) {
      const w = (a) => 1 + 0.09 * Math.sin(a * 2 + 1) + 0.06 * Math.sin(a * 3) + 0.03 * Math.sin(a * 5 + 2), W = { wob: w };
      S.add(spin([[45, 0], [43, 1.3], [38, 1.6]], 26, W), p.sand); S.add(spin([[38.4, 1.7], [36, 1.8]], 26, W), p.foam); S.add(spin([[36, 1.8], [26, 1.8]], 26, W), p.water); S.add(spin([[26, 1.8], [0, 1.8]], 26, W), p.deep);
      S.add(disc(14.5, 2.0, 14), p.foam, M(6, 0, -4)); S.add(mound(12.6, 3.2, { seg: 14, rings: 3, seed: 4 }), p.sand, M(6, 1.8, -4)); S.add(mound(9.6, 7, { seg: 14, rings: 4, seed: 6 }), [p.lo, p.hi], M(6, 3, -4));
      tree(S, p, 5, 9, -4, 1.5); tree(S, p, 11, 6.5, -2, 1.1, 1); tree(S, p, -36, 1.5, 22, 1.5); tree(S, p, -42, 1.4, 14, 1.2, 1); bush(S, p.bush, 33, 1.5, 28, 1.3); bush(S, p.bush, 39, 1.5, 22, 1);
    } },
];

export const SKYBOX_PIECES = LIST;
const BY_ID = new Map(LIST.map((d) => [d.id, d]));
export const skyboxPiece = (id) => BY_ID.get(id) || null;
export const pieceColour = (def, c = 0) => def.colours[Math.max(0, Math.min(def.colours.length - 1, c | 0))];

// the parts of a piece that have a colour: [[key, name, '#rrggbb']]. `col` in a level's piece gives any of them another one.
// What a piece uses is found by building it once and noting what it asks for. The bands of a rainbow are b0, b1, ...
const PARTS = { lo: 'Bottom', hi: 'Top', bush: 'Bushes', leaf: 'Round trees', pine: 'Pointed trees', bark: 'Trunks', side: 'Sides', cap: 'Peaks', wall: 'Walls', roof: 'Roofs', flag: 'Flags', glass: 'Windows', door: 'Door', sail: 'Sails', arm: 'Sail arms', rock: 'Rock', water: 'Water', deep: 'Deep water', foam: 'Foam', sand: 'Sand' };
const partName = (k) => PARTS[k] || (k.endsWith('Lo') ? `${PARTS[k.slice(0, -2)]}, shade` : k), asks = new Map(), hexOf = (n) => '#' + n.toString(16).padStart(6, '0');
export function pieceSlots(def, c = 0) {
  if (!asks.has(def.id)) { const seen = new Set(); def.build(new Sculpt(), new Proxy(def.colours[0], { get: (o, k) => { seen.add(k); return o[k]; } })); asks.set(def.id, seen); }
  const pal = pieceColour(def, c), used = asks.get(def.id);
  return Object.keys(pal).filter((k) => used.has(k)).flatMap((k) => (k === 'bands' ? pal.bands.map((v, i) => ['b' + i, `Band ${i + 1}`, hexOf(v)]) : typeof pal[k] === 'number' ? [[k, partName(k), hexOf(pal[k])]] : []));
}
const withOwn = (pal, col) => { const out = { ...pal }; for (const [k, v] of Object.entries(col)) { const n = parseInt(v.slice(1), 16), b = /^b(\d)$/.exec(k); if (b && pal.bands?.[b[1]] != null) { if (out.bands === pal.bands) out.bands = [...pal.bands]; out.bands[b[1]] = n; } else if (typeof pal[k] === 'number') out[k] = n; } return out; };

// one geometry per id + colours, shared by every copy. Those with colours of their own make room for newer ones (a level holds up to 200 pieces)
const cache = new Map(), own = new Map(), OWN_MOST = 240;
export function pieceGeometry(id, c = 0, col = null) {
  const def = BY_ID.get(id); if (!def) return null; const pal = pieceColour(def, c), key = id + ':' + pal.id + (col ? JSON.stringify(col) : ''), from = col ? own : cache;
  let g = from.get(key); if (!g) { const S = new Sculpt(); def.build(S, col ? withOwn(pal, col) : pal); g = S.geometry(); g.name = 'skybox:' + key; }
  if (col) { own.delete(key); own.set(key, g); if (own.size > OWN_MOST) { const [k, old] = own.entries().next().value; own.delete(k); old.dispose(); } } else cache.set(key, g);
  return g;
}
export function freePieceGeometry() { for (const m of [cache, own]) { for (const g of m.values()) g.dispose(); m.clear(); } }

import { Model, M, THREE, TAU, paint, mix, sstep, clamp } from '../worldkit.js';
// Third round, fourth pass (less detail): two plain steel side plates stand on the ground and hold two rollers; a thick rubber belt
// with large yellow chevrons wraps round them. Each plate end has one yellow block and one black stripe. Nothing else.
// Moving parts: node `belt` (the belt's own texture scrolls, nothing in it moves) and nodes `rollerF`, `rollerB` (turn about X).
// The game calls  drive(group, metres)  with the distance travelled so far (speed x time); animate() does the same.
const SIZE = [2.3, 0.6, 4], TOP = 0.6, R = 0.24, CY = TOP - R; // belt surface: its top is the walkable height
const TH = 0.05, PLATE = 0.2, GAP = 0.05, LIP = 0.035, BEV = 0.018; // rubber thickness; side plate thickness; plate to belt; plate above belt; crisp edge
const PITCH = 1, HALF = 0.8; // the belt picture: metres along the belt, metres each side of the centre line (both grow with `z`)
const YEL = '#ffc91c', RUB = '#232236', STEEL = '#d9e0ee', DISC = '#a9b2cc', DARK = '#3a3b5e';
const rgb = (c) => new THREE.Color(c).toArray();

function plan(o = {}) {
  const s = Array.isArray(o.size) ? o.size : SIZE, w = Math.max(1, s[0]), d = Math.max(1, s[2]), speed = o.speed ?? 3, bw = w - 2 * (PLATE + GAP), cols = Math.max(1, Math.floor(bw / 4));
  const z = clamp(Math.min(bw / cols / 1.76, d / 2.2), 0.5, 2); // chevron size: large on big belts, small on narrow ones
  return { w, d, speed, dir: speed < 0 ? -1 : 1, run: d - 2 * R - 0.004, bw, cols, z, pitch: PITCH * z };
}
// Half of one chevron (u = distance from the centre line, mirrored by the mesh; v = along the belt, tip towards +v) on plain rubber
const beltTex = () => paint('conveyor6_belt', 256, 256, 0, (g, w, h) => {
  g.fillStyle = RUB; g.fillRect(0, 0, w, h); g.fillStyle = YEL;
  g.beginPath(); g.moveTo(0, 22); g.lineTo(206, 126); g.lineTo(206, 230); g.lineTo(0, 126); g.closePath(); g.fill();
});
// ---------------------------------------------------------------- shapes
function geoOf(tri) { // tri: list of [pos, normal, uv, shade]
  const g = new THREE.BufferGeometry(); for (const [k, i, n] of [['position', 0, 3], ['normal', 1, 3], ['uv', 2, 2], ['color', 3, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(tri.flatMap((v) => v[i]), n)); return g;
}
const quad = (o, a, b, c, d) => o.push(a, b, c, a, c, d);
// Belt loop. Everything on the top and round both ends is laid out at true size in metres; only the hidden return run takes up
// the difference that makes a whole number of chevrons, so the picture closes without a seam at any length.
function beltGeo({ bw, run, dir, pitch, cols, z }) {
  const K = 8, e = Math.PI * R, n = Math.max(Math.ceil((run + 2 * e + 0.1) / pitch), Math.round((2 * run + 2 * e) / pitch)), low = n * pitch - run - 2 * e, path = [];
  path.push([CY + R, -run / 2, -run / 2, 1, 0]); // y, z, metres along, normal y, normal z
  for (let i = 0; i <= K; i++) { const a = i / K * Math.PI, c = Math.cos(a), s = Math.sin(a); path.push([CY + c * R, run / 2 + s * R, run / 2 + a * R, c, s]); }
  for (let i = 0; i <= K; i++) { const a = i / K * Math.PI, c = -Math.cos(a), s = -Math.sin(a); path.push([CY + c * R, -run / 2 + s * R, run / 2 + e + low + a * R, c, s]); }
  const t = [], cw = bw / cols, lit = (y) => { const k = sstep(0.1, 0.5, y); return [mix(0.55, 1, k), mix(0.53, 1, k), mix(0.68, 1, k)]; };
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], v = (p, x, u) => [[x, p[0], p[1]], [0, p[3], p[4]], [u / HALF / z, dir * p[2] / pitch], lit(p[0])];
    for (let c = 0; c < cols; c++) { const x = -bw / 2 + c * cw, m = x + cw / 2; quad(t, v(a, x, cw / 2), v(b, x, cw / 2), v(b, m, 0), v(a, m, 0)); quad(t, v(a, m, 0), v(b, m, 0), v(b, x + cw, cw / 2), v(a, x + cw, cw / 2)); }
    for (const s of [-1, 1]) { const q = (p, k) => [[s * bw / 2, p[0] - p[3] * k, p[1] - p[4] * k], [s, 0, 0], [0.99, dir * p[2] / pitch], lit(p[0]).map((x) => x * 1.7)]; s < 0 ? quad(t, q(a, 0), q(a, TH), q(b, TH), q(b, 0)) : quad(t, q(a, 0), q(b, 0), q(b, TH), q(a, TH)); } // cut edge of the rubber
  }
  return geoOf(t);
}
// Side plate: one thick sheet, flat on the ground, with rounded top corners and one crisp bevel. The paint is vertex colour and
// changes exactly on an edge of the mesh, so it stays clean at any distance.
function plateGeo({ d }) {
  const K = 5, top = TOP + LIP, r = 0.3, E = d / 2, h = PLATE / 2, st = rgb(STEEL), ye = rgb(YEL), bl = rgb(RUB), t = [];
  const y2 = Math.min(0.1, (E - r) * 0.4), y3 = Math.min(0.24, (E - r) * 0.7), half = [[E, 0, 1, 0, ye]]; // z, y, normal z, normal y, paint up to the next point
  for (let i = 0; i <= K; i++) { const a = i / K * Math.PI / 2; half.push([E - r + Math.cos(a) * r, top - r + Math.sin(a) * r, Math.cos(a), Math.sin(a), ye]); }
  half.push([E - r - y2, top, 0, 1, bl], [E - r - y3, top, 0, 1, st]);
  const P = [...half, ...half.slice().reverse().map((p, i, l) => [-p[0], p[1], -p[2], p[3], (l[i + 1] || p)[4]])];
  const lo = (y) => mix(0.8, 1, y / top), V = (p, x, k, n, c) => { const y = p[1] - p[3] * k, s = lo(y); return [[x, y, p[0] - p[2] * k], n, [p[0], x], [c[0] * s, c[1] * s, c[2] * mix(s, 1, 0.2)]]; };
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], c = a[4] === st ? st.map((k) => k * 0.86) : a[4], N = (p) => [0, p[3], p[2]];
    quad(t, V(a, h - BEV, 0, N(a), c), V(b, h - BEV, 0, N(b), c), V(b, BEV - h, 0, N(b), c), V(a, BEV - h, 0, N(a), c));
    for (const s of [-1, 1]) {
      const B = (p) => [s * 0.41, p[3] * 0.91, p[2] * 0.91], q = [V(a, s * h, BEV, B(a), c), V(b, s * h, BEV, B(b), c), V(b, s * (h - BEV), 0, B(b), c), V(a, s * (h - BEV), 0, B(a), c)]; s > 0 ? quad(t, ...q) : quad(t, q[3], q[2], q[1], q[0]);
      const F = [s, 0, 0], O = V([0, 0, 0, 0], s * h, 0, F, st), f = [O, V(b, s * h, BEV, F, st), V(a, s * h, BEV, F, st)]; s > 0 ? t.push(...f) : t.push(O, f[2], f[1]);
    }
  }
  const D = [0, -1, 0], u = (x, z) => [[x, 0, z], D, [z, x], st.map((k) => k * 0.6)]; quad(t, u(-h, -E), u(h, -E), u(h, E), u(-h, E));
  return geoOf(t);
}
// Roller, about X: a dark drum that carries the belt, and one plain steel disc on the outside of each plate
function rollerGeo({ w }) {
  const t = [], n = 14, band = (r0, x0, r1, x1, col) => { const l = Math.hypot(r1 - r0, x1 - x0), nx = (r0 - r1) / l, nr = (x1 - x0) / l, c = rgb(col), v = (r, x, i) => { const a = i / n * TAU, C = Math.cos(a), S = Math.sin(a); return [[x, C * r, S * r], [nx, C * nr, S * nr], [0, 0], c]; };
    for (let i = 0; i < n; i++) { if (r0) t.push(v(r0, x0, i), v(r0, x0, i + 1), v(r1, x1, i + 1)); if (r1 || !r0) t.push(v(r0, x0, i), v(r1, x1, i + 1), v(r1, x1, i)); else t[t.length - 1] = v(0, x1, i); } };
  const X = w / 2, q = 0.17, o = 0.04, e = 0.012;
  const D = X - PLATE + 0.01; band(R - TH, -D, R - TH, D, DARK); // ends just inside the plates
  band(q, X - 0.01, q, X + o - e, DISC); band(q, X + o - e, q - e, X + o, DISC); band(q - e, X + o, 0, X + o, DISC);
  band(0, -X - o, q - e, -X - o, DISC); band(q - e, -X - o, q, e - X - o, DISC); band(q, e - X - o, q, 0.01 - X, DISC);
  return geoOf(t);
}
// Painted steel: the kit's metal with a quiet highlight and a little blue sky light of its own, so the shaded side stays pale and does not go grey
let STEELM; const steelMat = () => { if (!STEELM) { const b = M(0xffffff, { kind: 'metal', reflect: 0.3 }); STEELM = b.clone(); STEELM.specular.set(0x34363e); STEELM.shininess = 24;
  STEELM.onBeforeCompile = (s, r) => { b.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.10, 0.13, 0.20);\n#include <opaque_fragment>'); }; STEELM.customProgramCacheKey = () => b.customProgramCacheKey() + 'conveyor'; } return STEELM; };
function build(opts = {}) {
  const q = plan(opts), { w, run } = q, pic = beltTex(), m = new Model(), steel = steelMat();
  // belt, with a material and texture of its own so that every machine scrolls by itself (the picture itself is shared)
  const base = M(0xffffff, { tex: pic, glow: 0.1 }), mat = base.clone(); mat.onBeforeCompile = base.onBeforeCompile; mat.customProgramCacheKey = base.customProgramCacheKey;
  const tex = pic && pic.clone(); if (tex) { tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1); tex.anisotropy = 8; tex.needsUpdate = true; } mat.map = mat.emissiveMap = tex;
  m.add(beltGeo(q), mat, { in: m.node('belt') });
  // Bed under the belt; it closes the inside. Its hidden end faces are left out: seen edge-on they showed as dark specks on the plates
  const bed = new THREE.BoxGeometry(w - 2 * PLATE + 0.02, 0.36, run); bed.setIndex([...bed.index.array].slice(12)); m.add(bed, steel, { p: [0, CY, 0], tone: DARK });
  const plate = plateGeo(q), roller = rollerGeo(q);
  for (const s of [-1, 1]) m.add(plate, steel, { p: [s * (w - PLATE) / 2, 0, 0] });
  for (const [s, name] of [[1, 'rollerF'], [-1, 'rollerB']]) m.add(roller, steel, { in: m.node(name, [0, CY, s * run / 2]) });
  const g = m.done({ ao: 0 }); g.userData.conveyor = { map: tex, pitch: q.pitch, dir: q.dir, radius: R }; return g;
}
// Move the belt to `metres` travelled (positive = towards +Z). Belt picture and drums go exactly this far, at any size.
function drive(g, metres) {
  const c = g.userData.conveyor; if (c.map) c.map.offset.y = (((-c.dir * metres / c.pitch) % 1) + 1) % 1;
  for (const n of ['rollerF', 'rollerB']) { const r = g.getObjectByName(n); if (r) r.rotation.x = (metres / c.radius) % TAU; }
}
export default {
  id: 'conveyor', label: 'Conveyor Belt', family: 'Contraptions', size: SIZE, build, drive,
  animate(g, t, opts = {}) { drive(g, plan(opts).speed * t); },
  variants: [
    { label: 'Forward', opts: { speed: 3 } }, { label: 'Reversed', opts: { speed: -3 } },
    { label: 'Short', opts: { size: [2.3, 0.6, 2], speed: 3 } }, { label: 'Long and wide', opts: { size: [5.2, 0.6, 9], speed: 3 } },
  ],
  hitbox: (opts = {}) => { const { w, d, speed } = plan(opts); return [{ type: 'box', size: [w, TOP, d], pos: [0, 0, 0], conveyor: [0, speed], note: 'solid, carries you the way the chevrons point' }]; },
  palette: [
    { key: 'marks', label: 'Chevrons and end blocks', design: '#ffc91c', shades: [] }, { key: 'frame', label: 'Frame', design: '#d9e0ee', shades: ['#a9b2cc'] },
  ],
  paletteKeeps: ['#232236', '#3a3b5e'],
  blurb: 'The belt carries whoever stands on it. It turns at the speed the maker sets, and it can be made any size.',
  notes: 'A thick dark rubber belt with large yellow chevrons, running round two rollers between two plain steel sides. The chevrons move at the real belt speed and point the way you are carried. Build 42\'s dark belt, yellow chevrons, metal sides, rollers and yellow and black paint are kept, with the paint now only on the ends of the sides. Nothing stretches when it is resized.',
};

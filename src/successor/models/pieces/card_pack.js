// The Card Pack: a fat foil pillow, a plain flat band along the top and bottom, one big plump star on each side.
// Closed it is one vertex-coloured mesh. `open` lifts the top band off and shows the three cards (a second mesh).
import * as K from '../kit.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

// ---------- the pack lines: [name, pack colour, star and band colour]
const CREAM = '#fff1d2', GOLD = '#ffcf33';
export const LINES = {
  basics: ['Shelf Basics', '#ff8f1f', CREAM], any: ['Toybox Booster', '#8a55e2', GOLD], critter: ['Critter', '#35ad55', GOLD], workshop: ['Workshop', '#e8662a', GOLD],
  postcard: ['Postcard', '#35a3e6', CREAM], lucky: ['Lucky Dip', '#f55c9f', CREAM], boss: ['Boss', '#d42f44', GOLD], deluxe: ['Deluxe', '#f7bd22', '#8a48d8'],
  meadow: ['Wobble Meadows', '#5fc23f', CREAM], star: ['Starhopper', '#34499f', GOLD], realm: ['Emberhold', '#7a48b8', '#ff9340'], tide: ['Brinebeard Bay', '#1fa9ab', CREAM],
  gulch: ['Brasswater Gulch', '#bb5230', '#f0c065'], gloom: ['Gloomwick', '#553890', '#ff9a30'], fern: ['Thunderfern', '#2c8a48', '#f0a050'], volt: ['Voltage City', '#e8369a', '#5fe0ea'],
  champ: ["Champions'", '#e0483a', CREAM], crumb: ['Crumb Kingdom', '#f3c44a', '#e0485a'], frost: ['Frostfiddle', '#7cc4ee', '#ffffff'], fold: ['Paperfold', '#cfa365', '#3f74e8'],
  dune: ['Sunscript', '#e0ab42', '#2a93a8'], stomp: ['Big Stomp', '#7549cc', '#ff8fc0'], carni: ['Cogwork Carnival', '#cc3044', CREAM], cloud: ['Cloudcastle', '#5a9fe4', '#ffffff'],
};
const shade = (c, k) => new THREE.Color(c).lerp(new THREE.Color('#5a1040'), k);

// ---------- shape, centred on the pack
const PW = 0.36, PH = 0.385, PD = 0.19, BAND = 0.1, THICK = 0.02; // half width, half height between the bands, half depth, band height, band half thickness
const SEG = 12, ROWS = 6, TIP = 3;
const puff = (v) => Math.pow(Math.max(0, 1 - Math.abs(2 * v - 1) ** 2.2), 0.62);
const halfW = (v) => PW - 0.012 + 0.012 * puff(v), halfD = (v) => mix(THICK - 0.006, PD, puff(v));
const surf = (x, y) => { const v = y / PH / 2 + 0.5, u = clamp(Math.abs(x) / halfW(v), 0, 1); return halfD(v) * Math.pow(1 - u ** 2.4, 1 / 2.1); };
const BONES = ['pack', 'top', 'mouthF', 'mouthB'];
const geoOf = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g; };
const rig = (g, fn) => { const p = g.attributes.position, I = [], W = []; for (let i = 0; i < p.count; i++) { const [b, w] = fn(p.getX(i), p.getY(i), p.getZ(i)); I.push(0, b, 0, 0); W.push(1 - w, w, 0, 0); } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return g; };
const flat = (g, c) => { const q = new THREE.Color(c).multiplyScalar(0.84); return K.tint(g, () => [q.r, q.g, q.b]); };

function pillow(C) {
  const pos = [], idx = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < SEG; i++) {
    const s = j / ROWS, v = mix(s, 0.5 - 0.5 * Math.cos(s * Math.PI), 0.55), a = i / SEG * TAU, c = Math.cos(a), x = halfW(v) * Math.sign(c) * Math.abs(c) ** 0.86, y = (v * 2 - 1) * PH;
    pos.push(x, y, Math.sign(Math.round(Math.sin(a) * 1e6)) * surf(x, y));
  }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEG; i++) {
    const a = j * SEG + i, b = j * SEG + (i + 1) % SEG, c = a + SEG, d = b + SEG, out = Math.abs(pos[b * 3]) > Math.abs(pos[a * 3]) + 1e-6; // the diagonal never runs into a corner, so the light stays round there
    if (out === (j < ROWS / 2)) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
  }
  const g = K.smooth(geoOf(pos, idx)), lo = shade(C, 0.1), hi = new THREE.Color(C);
  K.tint(g, (x, y) => { const c = lo.clone().lerp(hi, sstep(-PH, PH * 0.2, y)); return [c.r, c.g, c.b]; });
  return rig(g, (x, y, z) => { const u = x / PW; return [z >= 0 ? 2 : 3, sstep(PH * 0.79, PH, y) * Math.max(0, 1 - u * u)]; });
}
function band(sd, C) { // a flat strip with its two outer corners rounded off
  const X = PW + 0.012, y0 = PH - 0.012, y1 = PH + BAND, r = 0.026, o = [[-X, y0], [X, y0], [X, y1 - r], [X - r, y1], [-X + r, y1], [-X, y1 - r]].map(([x, y]) => [x, sd * y]); if (sd < 0) o.reverse();
  const pos = [], idx = [], n = o.length; for (const z of [THICK, -THICK]) for (const [x, y] of o) pos.push(x, y, z);
  for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, n, n + i + 1, n + i);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, n + i, j, j, n + i, n + j); }
  return rig(flat(K.crease(geoOf(pos, idx), 50), C), () => [1, sd > 0 ? 1 : 0]);
}
// outline of the fat star: one point in each valley, a round tip
const starLine = (R, r, round, tip = TIP) => { const l = []; for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + k * TAU / 5, v = a - TAU / 10; l.push([Math.cos(v) * r, Math.sin(v) * r]); for (let i = 0; i < tip; i++) { const b = a + (i / (tip - 1) - 0.5) * 2, q = round * (tip === 3 && i === 1 ? 1.12 : 1); l.push([Math.cos(a) * (R - round) + Math.cos(b) * q, Math.sin(a) * (R - round) + Math.sin(b) * q]); } } return l; };
const STAR = { R: 0.245, r: 0.146, round: 0.054 }, LIFT = 0.024;
function star(C) {
  const o = starLine(STAR.R, STAR.r, STAR.round), n = o.length, pos = [], idx = [], S = TIP + 1;
  for (const [k, up] of [[0.92, LIFT], [1.02, -0.004]]) for (const [x, y] of o) pos.push(x * k, y * k, surf(x * k, y * k) + up);
  idx.push(0, S, 2 * S, 0, 2 * S, 3 * S, 0, 3 * S, 4 * S);
  for (let k = 0; k < 5; k++) { const a = k * S, b = ((k + 1) % 5) * S; idx.push(a, a + 1, a + 2, a, a + 2, b, a + 2, a + 3, b); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, n + i, j, j, n + i, n + j); }
  const g = K.crease(geoOf(pos, idx), 38), b = K.place(g.clone(), { r: [0, Math.PI, 0] }); return [g, b].map((q) => rig(flat(q, C), () => [0, 0]));
}

// ---------- the cards: round-cornered, cream border, the same star on both sides
const CW = 0.48, CH = 0.64, CT = 0.026;
const picture = (L) => K.paint(96, 128, (g, w, h) => {
  g.fillStyle = CREAM; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, L[1]); q.addColorStop(1, '#' + shade(L[1], 0.14).getHexString());
  g.beginPath(); g.roundRect(11, 11, w - 22, h - 22, 9); g.fillStyle = q; g.fill();
  g.lineJoin = 'round'; K.poly(g, starLine(30, 17.5, 6, 7).map(([x, y]) => [w / 2 + x, h / 2 + 2 - y]), L[2]);
});
function cardGeo(b) {
  const o = [], r = 0.075, pos = [], uv = [], idx = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], q) => { for (let i = 0; i < 3; i++) { const a = (q + i / 2) * Math.PI / 2; o.push([x * (CW / 2 - r) + Math.cos(a) * r, y * (CH / 2 - r) + Math.sin(a) * r]); } });
  const n = o.length; for (const s of [1, -1]) for (const [x, y] of o) { pos.push(x, y, s * CT / 2); uv.push(0.5 + s * x / CW, 0.5 + y / CH); }
  for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, n, n + i + 1, n + i); for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, n + i, j, j, n + i, n + j); }
  const g = geoOf(pos, idx); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return rig(K.crease(g, 50), () => [b, 1]);
}

// ---------- the pickup
// soft gloss, with a little light of its own in each part's own colour, so the shaded side never goes muddy
function foil() {
  const m = K.mat('#ffffff', { finish: 'gloss', unique: true, vertexColors: true, side: THREE.DoubleSide, spec: 0.28, sharp: 16, env: 0.05, rim: 0.1, emissive: '#ffffff', glow: 0.2 }), base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
  m.customProgramCacheKey = () => 'kit3ds-card-pack'; return m;
}
const BASE = 0.35, MID = 0.5, looks = new Map();
function look(id) { // made once per line and shared by every pack of that line
  if (!LINES[id]) id = 'basics'; if (looks.has(id)) return looks.get(id); const L = LINES[id];
  const q = { wrapper: K.merge([pillow(L[1]), band(1, L[2]), band(-1, L[2]), ...star(L[2])]), cards: K.merge([1, 2, 3].map(cardGeo)),
    foil: foil(), paper: K.mat('#ffffff', { finish: 'satin', map: picture(L), env: 0.02, spec: 0.06 }) };
  looks.set(id, q); return q;
}
const boxed = (m) => { m.computeBoundingBox = function () { this.updateMatrixWorld(true); THREE.SkinnedMesh.prototype.computeBoundingBox.call(this); }; return m; };
export function build(o = {}) {
  const M = new K.Model('card_pack'), q = look(o.line); M.joint('spin'); M.joint('pack', 'spin');
  M.joint('top', 'pack'); M.joint('mouthF', 'pack'); M.joint('mouthB', 'pack'); for (let i = 0; i < 3; i++) M.joint('card' + i, 'pack');
  // the meshes hang on `pack`, so they are bound with every joint at the origin and the rest pose is set afterwards
  M.wrapper = boxed(M.skin(q.wrapper, q.foil, BONES, { name: 'wrapper', receive: false })); M.cards = boxed(M.skin(q.cards, q.paper, ['pack', 'card0', 'card1', 'card2'], { name: 'cards' })); M.cards.visible = false;
  const rest = (n, y) => { M.J[n].position.y = y; M.J[n].userData.rest.p.y = y; }; rest('spin', BASE); rest('pack', MID);
  M.root.updateMatrixWorld(true); return M.bake();
}

const LOOP = 5, LEAN = -0.13, FAN = [[-0.035, 0.46], [0.035, -0.46], [0, 0]]; // sideways, lean; the last one stands in front
const glide = (a, b, x) => K.ease(clamp((x - a) / (b - a), 0, 1));
export function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), open = anim === 'open'; M.cards.visible = false; J.spin.position.y = BASE + 0.05 + Math.sin(t * 2.4) * 0.05; J.pack.rotation.z = LEAN;
  if (!open) { J.spin.rotation.y = t * 1.8; return; }
  const u = t % LOOP, off = clamp((u - 0.5) / 0.55, 0, 1), on = glide(3.95, 4.3, u), gape = glide(0.5, 0.75, u) * (1 - glide(4.0, 4.28, u));
  J.pack.rotation.z = LEAN * (1 - glide(0, 0.4, u) + glide(4.4, 4.9, u));
  K.squash(J.pack, 0.09 * Math.exp(-(((u - 0.42) / 0.09) ** 2)) - 0.07 * K.jelly(u - 0.55, 3, 6) + 0.08 * K.jelly(u - 4.3, 3, 6));
  J.mouthF.position.z = 0.1 * gape; J.mouthB.position.z = -0.1 * gape;
  // the top hops off backwards, waits out of sight, and drops back on
  if (u < 3.95) { J.top.position.set(-0.55 * off, 1.15 * off - 0.55 * off * off, -0.35 * off); J.top.rotation.z = 1.5 * off; J.top.scale.setScalar(Math.max(0.001, 1 - glide(0.6, 1, off))); }
  else { J.top.position.y = 0.4 * (1 - on); J.top.scale.setScalar(Math.max(0.001, glide(3.95, 4.12, u))); }
  M.cards.visible = u > 0.5 && u < 4.2; if (!M.cards.visible) return;
  FAN.forEach(([x, lean], i) => {
    const up = glide(0.7 + i * 0.07, 1.25 + i * 0.07, u) * (1 - glide(3.45, 3.95, u)), out = glide(1.2, 1.6, u) * (1 - glide(3.1, 3.5, u)), a = lean * out + Math.sin(t * 2.4 + i) * 0.02 * out, y0 = mix(-0.3, PH - 0.05, up); // y0: the foot of the card
    J['card' + i].position.set(x * out - Math.sin(a) * CH / 2, y0 + Math.cos(a) * CH / 2, (i - 1) * 0.034); J['card' + i].rotation.z = a;
  });
}

const showOpen = (g, t) => animate(g, t + 2, { anim: 'open' }); // the gallery starts on the open pack, so its camera leaves room for the cards

export default {
  id: 'card_pack', label: 'Card Pack', family: 'Items', old: 'card_pack',
  blurb: 'A fat foil pack of cards with one big star, in a different colour for each kind of pack.',
  build, animate, anims: ['idle', 'open'],
  variants: Object.entries(LINES).map(([line, L]) => ({ label: L[0], opts: { line } })),
  views: [{ label: 'In the field', build, animate, anims: ['idle'], ground: 'grass' }, { label: 'Opening', build: (o) => { const g = build(o); showOpen(g, 0); return g; }, animate: showOpen, anims: ['open'], ground: 'grass' }],
  hitbox: [{ type: 'cylinder', size: [0.6, 1.4], sensor: true, note: 'pick-up area, same as the old pack' }],
  notes: 'build({ line }) takes the `line` prop; an unknown one gives basics. Node `spin` (y 0.35) is the one Pack.step turns and lifts; put it and an empty `halo` in userData.refs. '
    + '`wrapper` (joints `pack`, `top`, `mouthF`, `mouthB`) and `cards` (joints `card0` to `card2`, shown only while open) are skinned meshes: copy the piece with build(), not clone(). '
    + 'OPEN is a 5 s loop facing +Z: top off at 0.5 s, cards fanned from 1.6 to 3.1 s, shut again at 4.3 s. Always shows one pack, whatever `count` says.',
};

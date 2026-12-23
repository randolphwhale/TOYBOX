// The Fusion Primer Pad: one low five-sided slab of violet stone, a cream ring, and inside it a lighter round plate that presses down. The mark
// on the plate, two flat discs that overlap, says "fusion". Five small spell scrolls circle above and turn towards the camera; they are the
// feature, so the stone stays calm. Step on: the scrolls make way, the plate sinks, and they go into Pip one after another.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { scroll } from './_spells_scroll.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;

export const COLORS = { stone: '#6b50a6', ring: '#f6e6c4', lit: '#ffc93c' };
// school and type come from SPELL_META in systems/spells.js
export const SPELLS = {
  fireball: ['ember', 'bolt'], ice_bolt: ['rime', 'bolt'], bubble_trap: ['tide', 'charm'], gust: ['tempest', 'bolt'], chain_lightning: ['tempest', 'bolt'],
  quake: ['grove', 'zone'], star_rain: ['dawn', 'zone'], heal: ['dawn', 'ward'], time_slow: ['clockwork', 'charm'], levitate: ['clockwork', 'move'],
  blink: ['dusk', 'move'], summon_sprite: ['dawn', 'summon'], shield_bubble: ['dawn', 'ward'], treasure_magnet: ['clockwork', 'trick'], sparkle_nova: ['dawn', 'bolt'],
};
// same ids and order as PRIMER_PRESETS in franchises/_base/w6_fusion.js
export const PRESETS = {
  elements: { label: 'Elements', spells: ['fireball', 'ice_bolt', 'bubble_trap', 'gust', 'chain_lightning'] }, wild: { label: 'Wild Magic', spells: ['quake', 'star_rain', 'heal', 'time_slow', 'levitate'] },
  trickster: { label: 'Trickster', spells: ['blink', 'summon_sprite', 'shield_bubble', 'treasure_magnet', 'sparkle_nova'] }, guardian: { label: 'Guardian', spells: ['fireball', 'quake', 'shield_bubble', 'heal', 'time_slow'] },
};
// Places round the pad: the deck keeps its order, but scrolls of one colour (one school) are kept apart. Three of a colour (Trickster) leave one pair.
const perms = (l) => (l.length < 2 ? [l] : l.flatMap((q, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((k) => [q, ...k])));
export function ringOrder(list) { const school = (id) => (SPELLS[id] || ['clockwork'])[0], cost = (l) => l.filter((q, i) => school(q) === school(l[(i + 1) % l.length])).length; return perms(list.slice(1)).map((l) => [list[0], ...l]).reduce((a, b) => (cost(b) < cost(a) ? b : a)); }

// ---------- colours: every shade is worked out from a main colour
const toward = (c, d, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(d), k).getHexString();
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

// ---------- polygon soup: position, uv, colour per corner; normals from K.crease, so the narrow bevels stay crisp and the flats stay flat
const normalOf = (q) => { const a = V3(...q[0]), n = V3(...q[1]).sub(a).cross(V3(...q[2]).sub(a)); return n.normalize().toArray(); };
class Soup {
  constructor() { this.P = []; this.T = []; this.C = []; }
  // N = roughly where the face looks; the corners are put in the right order for it. c = colour, or one for each corner
  put(q, N, c, uv = () => [0, 0]) {
    const m = normalOf(q); if (m[0] * N[0] + m[1] * N[1] + m[2] * N[2] < 0) { q = [...q].reverse(); if (Array.isArray(c)) c = [...c].reverse(); }
    for (let i = 1; i < q.length - 1; i++) for (const k of [0, i, i + 1]) { this.P.push(...q[k]); this.T.push(...uv(q[k])); this.C.push(...new THREE.Color(Array.isArray(c) ? c[k] : c).toArray()); } return this;
  }
  done(deg) { const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(this.P, 3)); g.setAttribute('uv', F(this.T, 2)); g.setAttribute('color', F(this.C, 3)); g.setAttribute('normal', F(new Float32Array(this.P.length), 3)); return K.crease(g, deg); }
}

// ---------- measures. Angle 0 = +Z (the front); a flat side faces the front, a corner under each scroll
const SIDE = 1.02, CUT = 0.18, TOP = 0.13, PLATE = 0.586, PTOP = 0.2, DIP = 0.052, SEG = 22;
const BA = [0, 1, 2, 3, 4].map((i) => (i + 0.5) * TAU / 5);
const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];

// ---------- the slab: one five-sided stone with its corners cut off and one clean bevel
const outline = (d) => { const s = SIDE - d, half = s * Math.tan(TAU / 10) - CUT; return [0, 1, 2, 3, 4].flatMap((i) => { const a = i * TAU / 5, c = Math.cos(a), n = Math.sin(a); return [-half, half].map((u) => [n * s + c * u, c * s - n * u]); }); };
const SPAN = 1.2, flatUV = ([x, , z]) => [0.5 + x / SPAN / 2, 0.5 - z / SPAN / 2];
// a few broad soft patches, and shade where the slab meets the ring
const slabTex = () => once('slab', () => K.paint(128, 128, (g, w) => {
  g.fillStyle = '#f1eef6'; g.fillRect(0, 0, w, w); for (const [x, y, r, c, a] of [[30, 24, 46, '#ffffff', 0.9], [104, 40, 40, '#a997d2', 0.9], [92, 106, 44, '#ffffff', 0.8], [22, 92, 42, '#a997d2', 0.9]]) K.blob(g, x, y, r, c, a);
  const m = w / 2, k = m / SPAN, q = g.createRadialGradient(m, m, 0.66 * k, m, m, 0.8 * k); q.addColorStop(0, K.hex('#8a78bc', 0.5)); q.addColorStop(1, K.hex('#8a78bc', 0)); g.fillStyle = q; g.fillRect(0, 0, w, w);
}));
function slabGeo(c) {
  const S = new Soup(), rows = [[0, 0], [0.014, TOP - 0.032], [0.046, TOP]].map(([d, y]) => outline(d).map(([x, z]) => [x, y, z])), n = 10, low = toward(c, '#1c0f52', 0.5), side = toward(c, '#24126a', 0.2), edge = toward(c, '#e2d2ff', 0.3);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n, [a, b, t] = rows, N = [a[i][0] + a[k][0], 0, a[i][2] + a[k][2]]; S.put([a[i], a[k], b[k], b[i]], N, [low, low, side, side]); S.put([b[i], b[k], t[k], t[i]], [N[0], 1, N[2]], edge); }
  S.put(rows[2], [0, 1, 0], c, flatUV); S.put(rows[0], [0, -1, 0], low); return S.done(25);
}
// turned parts: prof = [radius, height, colour of the band that starts here]
function turned(prof, cap) {
  const S = new Soup(), p = ([r, y], i) => polar(i / SEG * TAU, r, y);
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < SEG; i++) { const a = prof[j], b = prof[j + 1], m = (i + 0.5) / SEG * TAU, nr = b[1] - a[1], ny = a[0] - b[0]; S.put([p(a, i), p(a, i + 1), p(b, i + 1), p(b, i)], [Math.sin(m) * nr, ny, Math.cos(m) * nr], a[2], () => [0.03, 0.97]); }
  if (cap) S.put(Array.from({ length: SEG }, (_, i) => p(prof.at(-1), i)), [0, 1, 0], '#ffffff', cap); return S.done(28);
}
// the plate's top: calm stone with a flat print, a cream and a deep violet disc, lilac where they overlap (two cream ones looked like an eye)
const PX = 256, plateUV = ([x, , z]) => [0.5 + x / 1.2, 0.5 - z / 1.2];
const plateTex = (c) => once('plate' + JSON.stringify(c), () => K.paint(PX, PX, (g) => {
  const base = toward(c.stone, '#cdb8ff', 0.4), deep = toward(c.stone, '#2a1a70', 0.3); g.fillStyle = base; g.fillRect(0, 0, PX, PX); K.blob(g, 90, 80, 120, '#ffffff', 0.09); K.blob(g, 180, 200, 110, c.stone, 0.22);
  const R = 45, O = 31, both = '#c9a6e8', disc = (s) => { const p = new Path2D(); p.arc(PX / 2 + s * O, PX / 2, R, 0, TAU); return p; }; g.fillStyle = deep; g.fill(disc(1)); g.fillStyle = c.ring; g.fill(disc(-1)); g.save(); g.clip(disc(-1)); g.fillStyle = both; g.fill(disc(1)); g.restore();
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 24, 24); // the sides look here: they bring their own colour
}));

// ---------- the five scrolls as one skinned mesh with one picture: the sheets of the small scrolls of _spells_scroll.js, side by side
const CELL = 264, COLS = 3;
function scrollSet(list) {
  const one = list.map((id) => { const [school = 'clockwork', type = 'bolt'] = SPELLS[id] || []; return scroll({ id, school, type, size: 'mini' }).children[0]; }), AW = CELL * COLS, AH = CELL * 2, at = (i) => [(i % COLS) * CELL + 4, Math.floor(i / COLS) * CELL + 4];
  const look = once('scrolls' + list, () => { const map = K.paint(AW, AH, (g) => { one.forEach((m, i) => { const [x, y] = at(i), im = m.material.map.image; g.drawImage(im, x - 4, y - 4, CELL, CELL); g.drawImage(im, x, y, 256, 256); }); }); return facing(K.mat('#ffffff', { ...one[0].material.userData.opts, color: undefined, map, unique: true, vertexColors: !!one[0].geometry.attributes.color })); });
  const geo = one.map((m, i) => { const g = m.geometry.clone(), t = g.attributes.uv, [x, y] = at(i); for (let k = 0; k < t.count; k++) t.setXY(k, (x + t.getX(k) * 256) / AW, 1 - (y + (1 - t.getY(k)) * 256) / AH); return g; });
  return { geo, look };
}
// Seen edge-on a scroll says nothing, so each one turns about its own middle towards the camera, but only partly: it keeps up to TURN of its
// place in the ring. This uses the direction the camera looks in, not where the eye is, so both eyes of a stereo picture see the same solid thing.
const TURN = 0.55;
function facing(m) {
  m.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec3 aMid, aOut;\n' + s.vertexShader.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
    vec3 fMid = (skinMatrix * vec4(aMid, 1.0)).xyz, fOut = (skinMatrix * vec4(aOut, 0.0)).xyz; mat3 fCam = transpose(mat3(modelViewMatrix)); vec3 fTo = normalize(fCam[2]); fTo -= normalize(fCam[1]) * max(fTo.y, 0.0);
    float fD = atan(fTo.x, fTo.z) - atan(fOut.x, fOut.z); fD -= ${TURN.toFixed(2)} * sin(fD); float fS = sin(fD), fC = cos(fD); mat3 fRot = mat3(fC, 0.0, -fS, 0.0, 1.0, 0.0, fS, 0.0, fC); objectNormal = fRot * objectNormal;`)
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n transformed = fMid + fRot * (transformed - fMid);'); };
  m.customProgramCacheKey = () => 'primer-facing'; return m;
}

const MATTE = { finish: 'matte', vertexColors: true, rim: 0.03, spec: 0 };
const join = (l, names) => { const g = K.merge(l); for (const n of names) g.setAttribute(n, new THREE.Float32BufferAttribute(l.flatMap((q) => [...q.attributes[n].array]), 3)); return g; }; // K.merge drops attributes it does not know
const ORBIT = 1.04, HOVER = 1.08, SIZE = 1.12, LEAN = 0.3, CARDS = 1.0; // the scrolls: how far out, how high, how big, how far back they lean; CARDS = the height the game gives `cards`
const WIDE = 1.26, LOW = 0.42; // the same ring while Pip is on the pad: out of his way
export function build(o = {}) {
  const c = { ...COLORS, ...o.colors }, list = ringOrder(o.spells || (PRESETS[o.preset] || PRESETS.elements).spells), M = new K.Model('fusion_primer'); Object.assign(M, { wide: 0, near: 0, part: 0, dir: 0, lag: 0, order: list });
  M.add(slabGeo(c.stone), once('slabmat', () => K.mat('#ffffff', { ...MATTE, map: slabTex() })), null, { name: 'slab' });
  // the ring keeps its place while the plate sinks inside it. Its colour is this pad's own, because it changes for a moment
  const dim = '#b9a5b4'; M.ring = M.add(turned([[0.694, TOP - 0.004, '#d9cbd0'], [0.68, TOP + 0.026, '#ffffff'], [0.606, TOP + 0.026, dim], [0.598, TOP - 0.004]]), K.mat(c.ring, { ...MATTE, unique: true }), null, { name: 'ring', shadow: false }).material; M.ringColors = [new THREE.Color(c.ring), new THREE.Color(c.lit)];
  // the plate Pip stands on
  const base = toward(c.stone, '#cdb8ff', 0.4); M.joint('plate');
  M.add(turned([[PLATE, TOP - 0.02, toward(c.stone, '#24126a', 0.15)], [PLATE, PTOP - 0.02, toward(base, '#ffffff', 0.22)], [PLATE - 0.022, PTOP]], plateUV), once('platemat' + JSON.stringify(c), () => K.mat('#ffffff', { ...MATTE, map: plateTex(c) })), 'plate', { name: 'plate' });
  // five scrolls. `cards` is the name the game knows; card0 to card4 carry one scroll each
  M.joint('cards', null, [0, CARDS, 0]); M.cards = list.map((id, i) => { const j = M.joint('card' + i, 'cards', polar(BA[i], ORBIT, HOVER - CARDS), [0, BA[i], 0]); j.rotation.order = j.userData.rest.r.order = 'YXZ'; j.userData.rest.r.x = j.rotation.x = -LEAN; j.userData.rest.s.setScalar(SIZE); j.scale.setScalar(SIZE); return j; });
  M.root.updateMatrixWorld(true); const { geo, look } = scrollSet(list), three = (g, n, v) => { const k = g.attributes.position.count, a = new Float32Array(k * 3); for (let i = 0; i < k; i++) a.set(v, i * 3); g.setAttribute(n, new THREE.BufferAttribute(a, 3)); };
  geo.forEach((g, i) => { g.applyMatrix4(M.cards[i].matrixWorld); const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let k = 0; k < n; k++) { si[k * 4] = i; sw[k * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); three(g, 'aMid', polar(BA[i], ORBIT, HOVER)); three(g, 'aOut', polar(BA[i], 1, 0)); });
  const sm = new THREE.SkinnedMesh(join(geo, ['aMid', 'aOut']), look); sm.name = 'scrolls'; sm.userData.keep = true; sm.receiveShadow = false; sm.raycast = () => {}; M.root.add(sm); sm.bind(new THREE.Skeleton(M.cards), new THREE.Matrix4()); sm.boundingSphere = new THREE.Sphere(V3(0, 0.8, 0), 1.9);
  return M.root;
}

// ---------- motion
export const STEP = 1.5; // seconds
const back = (u, k = 1.9) => { const q = u - 1; return 1 + (k + 1) * q * q * q + k * q * q; };
const ringLight = (M, k) => M.ring.color.lerpColors(...M.ringColors, k);
// the ring of scrolls opens out and sinks, 0 = as it floats alone, 1 = Pip has room. Call after the joints are set for the frame
const angle = (M, i) => { const a = BA[i] + M.lag; return a + PART * M.part * Math.sin(a + M.J.cards.rotation.y - M.dir); }; // each scroll's place in the ring, pushed away from Pip's side
const home = (M, i, k, o) => o.set(...polar(angle(M, i), mix(ORBIT, WIDE, k), mix(HOVER, LOW, k) - CARDS));
export function spread(M, k) { M.wide = k; M.cards.forEach((j, i) => { home(M, i, k, j.position); j.position.y += M.bob ? M.bob[i] : 0; j.rotation.y = angle(M, i); }); }
// Pip is coming: dist = metres from the pad's middle, dir = atan2(x, z) of where he is, both in the pad's own frame. From NEAR metres the ring sinks
// and opens, slows, and turns until a gap faces him; its two neighbours lean away. Once he is on the plate the ring closes evenly round him.
export const NEAR = 3.5; const PART = 0.38, wrap = (a, n = TAU) => a - Math.round(a / n) * n;
export function approach(M, dist, dir, dt = 1 / 60) {
  const turn = M.J.cards.rotation.y, was = M.part; M.near = 1 - sstep(2.25, NEAR, dist); M.part = M.near * sstep(0.35, 0.9, dist); if (dist > 0.1) M.dir = dir;
  if (M.turn !== undefined) M.lag -= wrap(turn - M.turn) * M.part; M.turn = turn;
  const shut = Math.max(1 - Math.exp(-14 * M.part * dt), M.part > was ? (M.part - was) / (1 - was) : 0); M.lag = wrap(M.lag + wrap(M.dir - turn - M.lag, TAU / 5) * shut); spread(M, M.near); // BA is half a step off, so 0 is a gap
}
// call every frame after Pip steps on, when `cards` has been set for the frame: u = seconds since. hold = he is still on the plate
const w1 = V3();
export function step(M, u, { hold = true, wide = Math.max(M.near, hold ? sstep(0, 0.3, u) : 0), target = [0, 0.95, 0] } = {}) {
  const J = M.J; if (u < 0) { if (wide) spread(M, wide); return 0; } M.wide = wide; const end = u >= STEP, down = u < 0.1 ? K.ease(u / 0.1) * 1.15 : 1 + 0.15 * Math.exp(-(u - 0.1) * 9) * Math.cos((u - 0.1) * 26); J.plate.position.y = -DIP * (hold ? down : down * (1 - back(clamp((u - 1.2) / 0.3, 0, 1)))); if (end) { ringLight(M, 0); spread(M, wide); return 0; }
  let flash = 0; J.cards.updateMatrix();
  M.cards.forEach((j, i) => { // wind up outward, swoop round and in, vanish; then spring back out
    const q = j.userData.rest, p0 = home(M, i, wide, w1), a0 = angle(M, i), r0 = mix(ORBIT, WIDE, wide), bob = M.bob ? M.bob[i] : 0, t0 = 0.24 + i * 0.09, wind = sstep(0.06 + i * 0.05, t0, u), go = clamp((u - t0) / 0.3, 0, 1), k = go * go * (1.6 - 0.6 * go), come = clamp((u - 1.06 - i * 0.045) / 0.26, 0, 1); if (go >= 1) flash = Math.max(flash, Math.exp(-(u - t0 - 0.3) * 11));
    p0.y += bob; if (come > 0) { const b = back(come); j.position.set(p0.x * b, p0.y - 0.12 * (1 - b), p0.z * b); j.scale.setScalar(SIZE * Math.max(0.001, b)); j.rotation.y = a0 - (1 - K.ease(come)) * 1.6; return; }
    const a = a0 + k * 1.9, r = r0 * (1 + 0.1 * wind) * (1 - k), y = mix(p0.y + 0.1 * wind, target[1] - J.cards.position.y, k) + Math.sin(go * Math.PI) * 0.16; j.position.set(Math.sin(a) * r + target[0] * k, y, Math.cos(a) * r + target[2] * k); j.rotation.y = a; j.rotation.x = q.r.x - 0.35 * wind * (1 - go); j.scale.setScalar(go >= 1 ? 0.001 : SIZE * (1 + 0.08 * wind) * (1 - 0.82 * Math.pow(go, 1.7)));
  });
  ringLight(M, sstep(0.45, 0.6, u) * (1 - sstep(1.0, 1.35, u))); return flash;
}
function idle(M, t, turn = t * 0.9) {
  const J = M.rest(); J.cards.rotation.y = turn; M.bob = M.cards.map((_, i) => Math.sin(t * 2 - i * TAU / 5 * 2) * 0.03); spread(M, 0); M.cards.forEach((j, i) => { j.rotation.z = Math.sin(t * 1.6 - i * 1.7) * 0.04; }); ringLight(M, 0);
}
export function animate(g, t, { anim = 'idle' } = {}) { const M = g.userData.model; idle(M, t); if (anim === 'step') step(M, (t % 2.2) - 0.1, { hold: false }); }

// ---------- Pip walks onto it from behind and takes the five spells in
const LOOP = 4.25, ON = 1.45, FAR = 4, PH = 0.7;
function used(o) { const g = new THREE.Group(), pip = makePip(), pad = build(o); g.add(pad, pip.root); Object.assign(g.userData, { pip, pad }); pip.pose(0, 'stand', 9); pip.root.position.y = PTOP - DIP; return g; }
function use(g, t, anim, dt) {
  const { pip, pad } = g.userData, M = pad.userData.model, R = pip.root; if (t < 0.01) M.lag = 0; idle(M, t);
  if (anim === 'stand') { pip.pose(t, 'stand', dt); spread(M, 1); M.J.plate.position.y = -DIP; R.position.set(0, PTOP - DIP, 0); return; }
  const u = t % LOOP, s = u - ON; // walk on, step, small cheer, stand
  pip.pose(t, u < ON - 0.04 ? 'run' : s > 0.72 && s < 1.6 ? 'cheer' : s > 0 && s < 0.16 ? 'crouch' : 'stand', dt); const z = -FAR * (1 - clamp(u / ON, 0, 1)), r = Math.abs(z); approach(M, r, Math.PI, dt); const f = step(M, s, { target: [0, PH + 0.2, 0] });
  if (s < 0) M.J.plate.position.y = 0; R.position.set(0, mix(0, TOP, sstep(1.12, 0.98, r)) + (PTOP - TOP) * sstep(0.66, 0.52, r) + (s >= 0 ? M.J.plate.position.y : 0), z); const p = 1 + 0.05 * f; R.scale.set(p, 1 + 0.03 * f, p);
}

const HIT = [{ type: 'cylinder', size: [1.1, TOP], note: 'solid stone slab, a low step' }, { type: 'cylinder', size: [PLATE, PTOP], note: 'solid plate, the same 0.2 m as before' }, { type: 'cylinder', size: [1.15, 1.6], sensor: true, note: 'trigger: swaps the deck' }];
export default {
  id: 'fusion_primer', label: 'Fusion Primer Pad', family: 'Items', old: 'fusion_primer',
  blurb: 'A low stone pad with five small spell scrolls circling above it. Step on the plate and the five spells become your deck.',
  build, animate, anims: ['idle', 'step'], hitbox: HIT, variants: Object.entries(PRESETS).map(([preset, p]) => ({ label: p.label, opts: { preset } })),
  views: [{ label: 'In the field' }, { label: 'Pip steps on it', build: used, anims: ['stand', 'step on'], hitbox: HIT, animate: (g, t, { anim = 'stand', dt = 1 / 60 } = {}) => use(g, t, anim, dt) }],
  palette: [{ key: 'stone', label: 'Stone', design: COLORS.stone }, { key: 'ring', label: 'Ring', design: COLORS.ring }, { key: 'lit', label: 'Ring when it works', design: COLORS.lit }],
  notes: 'Joint `cards` keeps its name and the old lines that spin and bob it (rotation.y, position.y = 1.0 + ...) still work. Each scroll turns itself towards the camera in its shader; nothing has to be passed in. '
    + 'While Pip is near, call approach(model, dist, dir, dt) each frame after setting `cards`: dist = metres from the middle of the pad, dir = atan2(x, z) of where he is, both in the pad\'s own frame. Within 3.5 m the scrolls sink, open and turn a gap towards him, from any side; keep calling until he is farther than that. '
    + 'When he steps on, also call step(model, u, { hold }) each frame after approach: u = seconds since, 1.5 s long, hold = he is still on the plate. While he is there the scrolls float wider and lower, clear of his body; approach raises them again as he leaves. step returns a short pulse, 0 to 1, as each spell goes in. Keep calling it while he stands there. '
    + 'The plate (joint `plate`) sinks 5 cm: lower its solid shape by plate.position.y as well, or his boots will stand 5 cm above it. '
    + 'opts.preset picks the deck, opts.spells = [ids] sets any five (model.order = which spell card0 to card4 carry: scrolls of one colour are kept apart), opts.colors = { stone, ring, lit }. A spell that is not in SPELLS needs its school and type added there. '
    + 'Walk-through on purpose: the scrolls. The scrolls cast no shadow, so the plate stays clear.',
};

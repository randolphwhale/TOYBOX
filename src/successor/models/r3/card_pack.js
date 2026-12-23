// The Card Pack: a foil booster. A pouch of foil stretched over a stack of cards, crimped flat along the top and bottom with a saw-tooth
// edge, a folded seam down the back, and a printed cover for each pack line (the art is in _card_pack_art.js).
// Closed it is one skinned mesh with one 512 x 256 picture. `open` tears the top strip off and shows the three cards (a second mesh).
import * as K from '../kit.js';
import { LINES, SHEET, sheet } from './_card_pack_art.js';
const { THREE, clamp, mix, sstep } = K;
export { LINES };

// ---------- the pouch, centred on the pack. The foil is a flat sheet of half width L wrapped round the stack, so it draws in at the
// middle and flares out to its full width at the seals
const L = 0.37, SEAM = 0.43, SEAL = 0.09, TEETH = 15, FLAT = 0.011, DEPTH = 0.082, CROWN = 0.024, PX = 246; // pixels a metre
const COLS = [-0.37, -0.325, -0.2935, -0.262, -0.14, 0, 0.14, 0.262, 0.2935, 0.325, 0.37];
const ROWS = [0.43, 0.385, 0.338, 0.306, 0.12, -0.12, -0.326, -0.354, -0.39, -0.43], PLEAT = { 1: 0.009, 8: 0.008 };
const full = (y) => { const e = y > 0 ? (SEAM - y) / 0.124 : (y + SEAM) / 0.104; return e >= 1 ? 1 : e > 0.72 ? mix(0.86, 1, 1 - ((1 - e) / 0.28) ** 2) : e / 0.72 * 0.86; };
// where the point f metres from the middle line of the flat sheet ends up. s = 1 front, -1 back
function foilAt(f, y, s) {
  const k = full(y), d = mix(FLAT, DEPTH, k), r = Math.min(0.04, d), a = L - d + 0.43 * r, q = Math.abs(f), arc = r * Math.PI / 2; let x, z;
  if (q <= a - r) { x = q; z = d; } else if (q < a - r + arc) { const t = (q - a + r) / r; x = a - r + Math.sin(t) * r; z = d - r + Math.cos(t) * r; } else { x = a; z = Math.max(0, d - r - (q - a + r - arc)); }
  if (q >= L - 1e-6) { x = a; z = 0; }
  z += CROWN * k * Math.max(0, 1 - (x / a) ** 2) * (1 - (y / 0.5) ** 2); return [Math.sign(f) * x, z * s];
}
const uvOf = (f, y, s) => [((s > 0 ? SHEET.front + f * PX : SHEET.back - f * PX)) / SHEET.w, 0.5 + y * PX / SHEET.h];
const BONES = ['pack', 'top', 'top1', 'top2', 'mouthF', 'mouthB'];
const tear = (f) => (COLS.indexOf(f) % 2 ? 0.007 : -0.007) * (Math.abs(f) < L ? 1 : 0); // the torn edge is a little ragged
const mesh = (pos, uv, idx, skin) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('uv', new F(uv, 2)); if (skin) { const I = [], W = []; for (const l of skin) for (let c = 0; c < 4; c++) { I.push(l[c]?.[0] ?? 0); W.push(l[c]?.[1] ?? 0); } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new F(W, 4)); } g.setIndex(idx); return g; };
const gape = (f, y, s) => { const w = sstep(SEAM - 0.17, SEAM, y) * Math.max(0, 1 - (f / L) ** 4); return [[0, 1 - w], [s > 0 ? 4 : 5, w]]; };

function pouch() {
  const list = [];
  for (const s of [1, -1]) {
    const pos = [], uv = [], idx = [], sk = [], n = COLS.length;
    ROWS.forEach((y0, j) => COLS.forEach((f, i) => {
      const y = y0 + (j ? 0 : tear(f)); let [x, z] = foilAt(f, y0, s); if (PLEAT[j] && Math.abs(f) < 0.2) z += s * PLEAT[j] * (i % 2 ? -1 : 1);
      pos.push(x, y, z); uv.push(...uvOf(f, y, s)); sk.push(gape(f, y0, s));
    }));
    for (let j = 0; j < ROWS.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1, t = (i < n / 2 - 0.5) === (j < 5) ? [a, c, b, b, c, d] : [a, c, d, a, d, b]; idx.push(...(s > 0 ? t : t.reverse())); }
    list.push(mesh(pos, uv, idx, sk));
  }
  return K.smooth(K.merge(list));
}
// a crimped strip: flat, a touch wavy, running out to a thin saw-tooth edge
function seal(e) {
  const wave = (x, k) => 0.011 * Math.sin(x * 10 + e) * k, list = [];
  for (const s of [1, -1]) {
    const pos = [], uv = [], idx = [], sk = [], add = (f, y, x, z) => { pos.push(x, y, z); uv.push(...uvOf(f, y, s)); const t = clamp((L - x) / (2 * L) * 3 - 0.5, 0, 2), i = Math.min(1, Math.floor(t)); sk.push(e < 0 ? [[0, 1]] : [[1 + i, 1 - (t - i)], [2 + i, t - i]]); };
    COLS.forEach((f) => { const [x, z] = foilAt(f, SEAM * e, s); add(f, SEAM * e + (e > 0 ? tear(f) : 0), x, z); });
    const n = COLS.length, m = TEETH * 2 + 1; for (let i = 0; i < m; i++) { const f = mix(-L, L, i / (m - 1)); add(f, e * (SEAM + SEAL - (i % 2 ? 0 : 0.02)), f, wave(f, 1)); }
    let a = 0, b = 0; while (a < n - 1 || b < m - 1) { const goA = b === m - 1 || (a < n - 1 && (COLS[a] + COLS[a + 1]) / 2 <= mix(-L, L, (b + 1) / (m - 1))); const t = goA ? [a, a + 1, n + b] : [a, n + b + 1, n + b]; if ((s > 0) !== (e > 0)) t.reverse(); idx.push(...t); goA ? a++ : b++; }
    list.push(mesh(pos, uv, idx, sk));
  }
  return K.smooth(K.merge(list));
}
// the seam down the back: two layers folded over to one side, one edge lying flat and one standing a little proud
function seam() {
  const P = [[-0.041, -0.004], [-0.034, 0.012], [0.036, 0.015], [0.039, -0.004]], pos = [], uv = [], idx = [], sk = [], n = P.length;
  ROWS.forEach((y, j) => { const end = j === 0 || j === ROWS.length - 1; for (const [f, h] of P) { const [, z] = foilAt(f, y, -1); pos.push(-f, y + (j ? 0 : -0.007), z - (end ? Math.min(h, 0.004) : h)); uv.push(...uvOf(-f, y, -1)); sk.push(gape(f, y, -1)); } });
  for (let j = 0; j < ROWS.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  return K.crease(mesh(pos, uv, idx, sk), 45);
}

// ---------- the cards: rounded corners, real thickness. The printed back faces +Z
const CW = 0.53, CH = 0.66, CT = 0.02;
function cardGeo(b) {
  const o = [], r = 0.05, pos = [], uv = [], idx = [], sk = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], q) => { for (let i = 0; i < 4; i++) { const a = (q + i / 3) * Math.PI / 2; o.push([x * (CW / 2 - r) + Math.cos(a) * r, y * (CH / 2 - r) + Math.sin(a) * r]); } });
  const n = o.length; for (const [s, k] of [[1, 1], [-1, -1], [1, 1], [1, -1]]) for (const [x, y] of o) { const [X, Y, W, H] = s > 0 ? SHEET.card : SHEET.face; pos.push(x, y, k * CT / 2); uv.push((X + W / 2 + y / CH * W * 0.975) / SHEET.w, 1 - (Y + H / 2 + s * x / CW * H * 0.97) / SHEET.h); sk.push([[b, 1]]); }
  for (let i = 1; i < n - 1; i++) idx.push(0, i, i + 1, n, n + i + 1, n + i); for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(2 * n + i, 3 * n + i, 2 * n + j, 2 * n + j, 3 * n + i, 3 * n + j); } // the last two rings are the cut edge, in the border's cream
  return K.crease(mesh(pos, uv, idx, sk), 50);
}

// ---------- foil. A second picture says how much each spot shines: ink a little, bare foil a lot. Two bright streaks and a dark one lie at
// fixed angles, so they slide across the pack as it turns; the bare inside of the wrapper is silver
function foil(map, shine) {
  const m = K.mat('#ffffff', { finish: 'gloss', unique: true, map, side: THREE.DoubleSide, spec: 0, env: 0, rim: 0.06, emissive: '#ffffff', glow: 0.24 }), base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.fShineMap = { value: shine };
    s.fragmentShader = 'uniform sampler2D fShineMap;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float fShine = texture2D(fShineMap, vMapUv).r; if (!gl_FrontFacing) { if (opacity < 0.99) discard; diffuseColor.rgb = vec3(0.50, 0.52, 0.60); fShine = 0.6; } // a faded pack shows only its near side`)
      .replace('#include <opaque_fragment>', `{
        vec3 fV = normalize(vViewPosition), fR = reflect(-fV, normalize(normal)); float q = fR.y * 0.62 - fR.x * 0.78;
        float hi = smoothstep(0.12, 0.25, q) * (1.0 - smoothstep(0.33, 0.46, q)) + 0.4 * smoothstep(0.56, 0.68, q) * (1.0 - smoothstep(0.78, 0.92, q)), lo = smoothstep(-0.12, -0.55, q);
        vec3 deep = diffuseColor.rgb * mix(vec3(0.62, 0.42, 0.62), vec3(1.0), 0.25);
        outgoingLight = mix(outgoingLight, deep, lo * 0.55 * fShine); outgoingLight = mix(outgoingLight, max(outgoingLight, diffuseColor.rgb * 1.7 + vec3(0.12, 0.17, 0.05) * fShine), hi * 0.7 * fShine);
      }
      #include <opaque_fragment>`);
  };
  m.forceSinglePass = true; m.customProgramCacheKey = () => 'kit3ds-card-pack-4';
  // Pack.markGhost clones the material, and three's own clone drops the shader. The copy always writes depth: the near side is drawn first, so it hides the seam and the far side
  m.clone = () => { const c = foil(map, shine); c.color.copy(m.color); c.opacity = m.opacity; c.transparent = m.transparent; Object.defineProperty(c, 'depthWrite', { get: () => true, set() {} }); return c; };
  return m;
}
const BASE = 0.35, MID = 0.5, looks = new Map(), GEO = {}, MOST = 3; let one = null, cards = null;
// where pack i of n stands: side, depth, lean. Fanned like a hand of cards, about the foot of the packs, each behind the last
const spot = (i, n) => { const k = i - (n - 1) / 2; return [k * 0.2, ((n - 1) / 2 - i) * 0.2, n > 1 ? k * -0.2 : 0]; };
function look(id, n) { // the picture is made once a line, the shape once a count; every pack shares them
  if (!LINES[id]) id = 'basics'; one ??= K.merge([pouch(), seal(1), seal(-1), seam()]); cards ??= K.merge([1, 2, 3].map(cardGeo));
  if (!looks.has(id)) { const p = sheet(id); looks.set(id, foil(p.map, p.shine)); }
  GEO[n] ??= K.merge([one, ...[...Array(n - 1)].map((_, i) => { const g = one.clone(), a = g.attributes, c = a.position.count; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([...Array(c)].flatMap(() => [BONES.length + i, 0, 0, 0]), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([...Array(c)].flatMap(() => [1, 0, 0, 0]), 4)); return g; })]);
  return { wrapper: GEO[n], cards, foil: looks.get(id) };
}
const boxed = (m) => { m.computeBoundingBox = function () { this.updateMatrixWorld(true); THREE.SkinnedMesh.prototype.computeBoundingBox.call(this); }; return m; };
export function build(o = {}) {
  const n = clamp(Math.round(+o.count || 1), 1, MOST), M = new K.Model('card_pack'), q = look(o.line, n), more = [...Array(n - 1)].map((_, i) => 'pack' + (i + 1)); M.count = n; M.joint('spin'); M.joint('pack', 'spin');
  M.joint('top', 'pack', [L, SEAM, 0]); M.joint('top1', 'top', [-L * 0.67, 0, 0]); M.joint('top2', 'top1', [-L * 0.67, 0, 0]); M.joint('mouthF', 'pack'); M.joint('mouthB', 'pack'); for (let i = 0; i < 3; i++) M.joint('card' + i, 'pack'); for (const k of more) M.joint(k, 'spin');
  // the meshes hang on `pack`, so they are bound with spin and pack at the origin and the rest pose is set afterwards
  M.wrapper = boxed(M.skin(q.wrapper, q.foil, [...BONES, ...more], { name: 'wrapper', receive: false })); M.cards = boxed(M.skin(q.cards, q.foil, ['pack', 'card0', 'card1', 'card2'], { name: 'cards', receive: false })); M.cards.visible = false;
  const rest = (k, x, y, z, a) => { M.J[k].position.set(x, y, z); M.J[k].rotation.z = a; const r = M.J[k].userData.rest; r.p.set(x, y, z); r.r.z = a; }; rest('spin', 0, BASE, 0, 0);
  ['pack', ...more].forEach((k, i) => { const [x, z, a] = spot(i, n); rest(k, x - Math.sin(a) * MID, Math.cos(a) * MID, z, a); });
  M.root.updateMatrixWorld(true); return M.bake();
}

const LOOP = 5.4, LEAN = -0.1, FAN = [[0.05, 0.3], [-0.05, -0.3], [0, 0]]; // sideways, lean; the last one stands in front and turns over
const glide = (a, b, x) => K.ease(clamp((x - a) / (b - a), 0, 1)), back = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1) - 1; return 1 + 2.4 * k ** 3 + 1.4 * k * k; };
export function animate(group, t, { anim = 'idle' } = {}) {
  const M = group.userData.model, J = M.rest(), open = anim === 'open'; M.cards.visible = false; J.spin.position.y = BASE + 0.05 + Math.sin(t * 2.4) * 0.05; const lean = M.count > 1 ? J.pack.rotation.z : LEAN; J.pack.rotation.z = lean;
  if (!open) { J.spin.rotation.y = t * 1.8; return; }
  const u = ((t % LOOP) + LOOP) % LOOP, shut = glide(4.45, 4.75, u);
  // wind-up: it straightens and crouches, then strains upward while the strip tears across from its left end
  const up0 = 1 - glide(0, 0.35, u) + glide(4.9, 5.3, u); J.pack.rotation.z = lean * up0; if (M.count > 1) { J.pack.position.x *= up0; J.pack.position.y = mix(MID, J.pack.position.y, up0); } J.pack.rotation.z += 0.05 * Math.sin(glide(0.6, 1.15, u) * Math.PI);
  K.squash(J.pack, 0.09 * glide(0.2, 0.45, u) * (1 - glide(0.5, 0.62, u)) - 0.05 * glide(0.55, 0.7, u) * (1 - glide(1.0, 1.15, u)) + (u > 1.15 && u < 3 ? 0.06 * K.jelly(u - 1.15, 3, 6) * glide(1.15, 1.2, u) : 0) + (u > 4.75 ? 0.07 * K.jelly(u - 4.75, 3, 6) : 0));
  const wide = glide(1.0, 1.3, u) * (1 - glide(4.4, 4.7, u)); J.mouthF.position.z = 0.075 * wide; J.mouthB.position.z = -0.075 * wide;
  if (u < 4.2) {
    ['top2', 'top1', 'top'].forEach((n, i) => { const k = glide(0.6 + i * 0.16, 0.85 + i * 0.16, u); J[n].rotation.set(0, 0.45 * k, -0.5 * k); });
    const f = clamp((u - 1.15) / 0.6, 0, 1); J.top.position.set(L + 0.55 * f, SEAM + 0.75 * f - 1.0 * f * f, -0.25 * f); J.top.rotation.z -= 2.6 * f; J.top.scale.setScalar(Math.max(0.001, 1 - glide(0.55, 1, f)));
  } else { J.top.position.y = SEAM + 0.35 * (1 - shut); J.top.scale.setScalar(Math.max(0.001, glide(4.4, 4.55, u))); }
  M.cards.visible = u > 0.62 && u < 4.7; if (!M.cards.visible) return;
  const turn = glide(2.2, 2.62, u) * (1 - glide(3.75, 4.0, u)), hopUp = glide(1.98, 2.2, u) * (1 - glide(2.66, 2.9, u)) + glide(3.6, 3.74, u) * (1 - glide(4.0, 4.12, u));
  FAN.forEach(([x, lean], i) => {
    const up = back(1.2 + i * 0.07, 1.65 + i * 0.07, u) * (1 - glide(4.08, 4.42, u)), out = glide(1.6, 1.95, u) * (1 - glide(3.8, 4.08, u)), a = lean * out + Math.sin(t * 2.4 + i) * 0.015 * out, y0 = mix(-0.345, i === 2 ? 0.36 : 0.33, up); // y0: the foot of the card
    const c = J['card' + i], h = i === 2 ? hopUp : 0; c.position.set(x * out - Math.sin(a) * CH / 2, y0 + Math.cos(a) * CH / 2 + 0.24 * h, (i - 1) * 0.024 + 0.3 * h); c.rotation.set(0, i === 2 ? Math.PI * turn : 0, a);
  });
}

const showOpen = (g, t) => animate(g, t + 2.7, { anim: 'open' }); // the gallery starts on the open pack, so its camera leaves room for the cards

const found = (g) => g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); Object.assign(o.material, { transparent: true, opacity: 0.3, depthWrite: false }); o.castShadow = false; } }); // what Pack.markGhost does

export default {
  id: 'card_pack', label: 'Card Pack', family: 'Items', old: 'card_pack',
  blurb: 'A foil booster pack stretched over its cards, with crimped ends and its own printed cover for each kind of pack.',
  build, animate, anims: ['idle', 'open'],
  variants: Object.entries(LINES).map(([line, l]) => ({ label: l[0], opts: { line } })),
  views: [{ label: 'In the field', build, animate, anims: ['idle'], ground: 'grass' }, { label: 'Opening', build: (o) => { const g = build(o); showOpen(g, 0); return g; }, animate: showOpen, anims: ['open'], ground: 'grass' }, { label: 'Three packs', opts: { count: 3 }, build, animate, anims: ['idle', 'open'], ground: 'grass' }, { label: 'Two packs', opts: { count: 2 }, build, animate, anims: ['idle', 'open'], ground: 'grass' }, { label: 'Already found', build: (o) => { const g = build(o); found(g); return g; }, animate, anims: ['idle'], ground: 'grass' }],
  hitbox: [{ type: 'cylinder', size: [0.6, 1.45], sensor: true, note: 'pick-up area, same as the old pack' }],
  notes: 'build({ line, count }) takes both props: an unknown line gives basics, and count shows 1 to 3 packs, fanned (more packs show 3). Node `spin` (y 0.35) is the one Pack.step turns and lifts; put it and an empty `halo` in userData.refs. '
    + '`wrapper` (joints `pack`, `pack1`, `pack2` for the packs behind, `top`, `top1`, `top2`, `mouthF`, `mouthB`) and `cards` (joints `card0` to `card2`, shown only while open) are skinned meshes: copy the piece with build(), not clone(). '
    + 'Pack.markGhost works as it is: the material keeps its shader when cloned, and a faded pack shows only its near side. '
    + 'OPEN is a 5.4 s loop facing +Z: tears from 0.6 to 1.15 s, cards fanned by 1.95 s, the front one turns over by 2.62 s, shut again at 4.75 s. In a fan only the front pack opens.',
};

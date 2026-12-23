// Fusion Primer: the Fusion Tome's little sibling, a round storybook lying open on the floor. Five spell cards pop up from the back of
// its pages in a fan, like a hand of cards held out to you. Step on: the pages sink, the cards whirl round you and jump into your deck.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { PAL, SYMBOLS, Light, paintAll, roundRect } from './fusion_tome.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
const rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// same preset ids and spells as PRIMER_PRESETS in w6_fusion.js
export const PRESETS = {
  elements: { label: 'Elements', c: '#ff7412', dark: '#d9480a', lite: '#ffd95a', emblem: 'flame', spells: ['fireball', 'ice_bolt', 'bubble_trap', 'gust', 'chain_lightning'] },
  wild: { label: 'Wild Magic', c: '#0fb39a', dark: '#08806f', lite: '#ffe25a', emblem: 'stars', spells: ['quake', 'star_rain', 'heal', 'time_slow', 'levitate'] },
  trickster: { label: 'Trickster', c: '#ee3d92', dark: '#b81c69', lite: '#ffe07a', emblem: 'moon', spells: ['blink', 'summon_sprite', 'shield_bubble', 'treasure_magnet', 'sparkle_nova'] },
  guardian: { label: 'Guardian', c: '#2b7cf0', dark: '#1753bd', lite: '#bfe6ff', emblem: 'shield', spells: ['fireball', 'quake', 'shield_bubble', 'heal', 'time_slow'] },
};
const SPELL = { fireball: ['flame', '#f2561a', '#ffd23c'], ice_bolt: ['snow', '#2fa9ee'], bubble_trap: ['bubble', '#2a6fe0', '#2a6fe0'], gust: ['gust', '#18b184'], chain_lightning: ['bolt', '#8a4be0', '#fff'], quake: ['quake', '#a3602c', '#a3602c'], star_rain: ['stars', '#f0a010'], heal: ['heart', '#35b84a', '#35b84a'], time_slow: ['hourglass', '#d98a1e', '#d98a1e'], levitate: ['cloud', '#5aa6f0'], blink: ['blink', '#a052e8'], summon_sprite: ['sprite', '#eeb01c', '#a05a08'], shield_bubble: ['shield', '#1f8fd8', '#1f8fd8'], treasure_magnet: ['magnet', '#e8404a', '#ffd23c'], sparkle_nova: ['nova', '#ea4fb4', '#ea4fb4'] };

const R = 1.215, RP = 1.075, CT = 0.075, TH = 0.125;           // cover radius, page radius, cover thickness, page thickness
// each half is a D whose corners round off at the spine, so the outline has a nick front and back like a real open book
const nick = (sx) => 1 - 0.1 * Math.exp(-Math.max(0, sx) / 0.085);
const topY = (x, z) => { const e = clamp(Math.hypot(x, z) / RP, 0, 1); return CT + 0.012 + TH * (1 - Math.exp(-Math.abs(x) / 0.075)) - 0.02 * e * e; };

function pageTex(s, P) { // one half of the round picture; the empty corner of the canvas holds the paper-edge stripes
  return K.paint(128, 128, (g, w, h) => {
    g.fillStyle = PAL.page; g.fillRect(0, 0, w, h);
    const X = (x) => (s > 0 ? x : 1 + x); g.save(); g.translate(s > 0 ? 0 : w, h / 2); g.scale(w / RP, -h / (2 * RP)); g.lineCap = g.lineJoin = 'round';
    // a D-shaped panel in the preset's colour, and its emblem on a light disc: once per page, so the gutter never cuts the picture
    const panel = (o, c) => { const r = 0.8 + o, x = 0.17 - o, rc = 0.1, z = Math.sqrt(r * r - x * x) * 0.93; g.beginPath(); g.moveTo(s * x, -z + rc); g.quadraticCurveTo(s * x, -z, s * (x + rc), -z * 1.0); for (let i = 0; i <= 24; i++) { const a = mix(-1, 1, i / 24) * 1.13; g.lineTo(s * Math.cos(a) * r, Math.sin(a) * r); } g.lineTo(s * (x + rc), z); g.quadraticCurveTo(s * x, z, s * x, z - rc); g.closePath(); g.fillStyle = c; g.fill(); };
    panel(0.028, P.dark); panel(0, P.c); const ex = s * 0.455, ez = -0.06;
    K.oval(g, ex, ez, 0.285, 0.3, P.dark); K.oval(g, ex, ez, 0.262, 0.277, '#fff4d6');
    g.save(); g.translate(ex, ez); g.scale(0.185, 0.195); SYMBOLS[P.emblem](g, P.c, P.emblem === 'shield' ? '#fff4d6' : P.lite2 || P.lite); g.restore();
    const q = g.createLinearGradient(0, 0, s * 0.26, 0); q.addColorStop(0, 'rgba(120,50,30,0.6)'); q.addColorStop(0.3, 'rgba(150,80,40,0.22)'); q.addColorStop(1, 'rgba(200,130,60,0)'); g.fillStyle = q; g.fillRect(s > 0 ? 0 : -0.3, -RP, 0.3, RP * 2); g.restore();
    const x0 = X(0) === 0 ? w - 14 : 0; for (let i = 0; i < 4; i++) { g.fillStyle = PAL.pageEdge; g.fillRect(x0, i * 4, 14, 1.6); g.fillStyle = PAL.page; g.fillRect(x0, i * 4 + 1.6, 14, 2.4); }
  });
}
function pageHalf(s) {
  const A = [0, 1.2, 3, 5.5, 9, 15, 23, 32, 41, 50, 60, 70, 80, 90].map((d) => d * Math.PI / 180), N = 6, pos = [], uv = [], idx = [], add = (x, y, z, u, v) => (pos.push(s * x, y, z), uv.push(u, v), pos.length / 3 - 1);
  const quad = (a, b, c, d) => (s > 0 ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c)), U = (x) => (s > 0 ? x / RP : 1 - x / RP) * 0.985 + 0.0075, rT = RP - 0.022;
  const top = A.map((a) => { const x = Math.sin(a) * rT, z = Math.cos(a) * rT * nick(Math.sin(a)), o = []; for (let j = 0; j <= N; j++) { const q = z * (1 - 2 * j / N); o.push(add(x, topY(x, q), q, U(x), 0.5 - q / (2 * RP))); } return o; });
  for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < N; j++) quad(top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]);
  const ang = [...A, ...A.slice(0, -1).map((a) => Math.PI - a).reverse()], u0 = s > 0 ? 0.91 : 0.01, u1 = s > 0 ? 0.99 : 0.09;
  const rows = ang.map((a, i) => { const S = Math.sin(a), C = Math.cos(a) * nick(Math.sin(a)), y = topY(S * rT, C * rT), k = mix(u0, u1, i % 2); return [add(S * rT, y, C * rT, U(S * rT), 0.5 - C * rT / (2 * RP)), add(S * RP, y - 0.018, C * RP, k, 0.995), add(S * (RP - 0.006), CT - 0.01, C * (RP - 0.006), k, 0.885)]; });
  const rows2 = rows.map((r) => add(s * pos[r[1] * 3], pos[r[1] * 3 + 1], pos[r[1] * 3 + 2], U(s * pos[r[1] * 3]), clamp(0.5 - pos[r[1] * 3 + 2] / (2 * RP), 0.01, 0.99)));
  for (let i = 0; i < rows.length - 1; i++) { const a = rows[i], b = rows[i + 1]; quad(a[0], rows2[i], rows2[i + 1], b[0]); quad(a[1], a[2], b[2], b[1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return K.smooth(g);
}
// ---------- the five cards: one picture sheet (3 x 2), one skinned mesh
const CW = 0.43, CH = 0.65, CELL = [42, 64];
function cardTex(P) {
  return K.paint(128, 128, (g) => {
    g.fillStyle = '#fff2d0'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 6; i++) {
      const [w, h] = CELL; g.save(); g.translate((i % 3) * w + w / 2, Math.floor(i / 3) * h + h / 2); g.lineCap = g.lineJoin = 'round'; const back = i === 5, q = back ? null : SPELL[P.spells[i]], c = back ? PAL.cloth : q[1];
      g.fillStyle = c; g.beginPath(); g.roundRect(-w / 2 + 4.5, -h / 2 + 5, w - 9, h - 10, 5); g.fill();
      if (back) { g.scale(12, -12); g.strokeStyle = PAL.brass; g.lineWidth = 0.2; g.beginPath(); g.ellipse(0, 0, 0.98, 1.4, 0, 0, TAU); g.stroke(); g.scale(0.62, 0.62); SYMBOLS[P.emblem](g, PAL.brass, PAL.cloth); }
      else { if (i < 4) g.translate(-3, -4); g.scale(12.5, -12.5); SYMBOLS[q[0]](g, '#fffaea', q[2] || c); }
      g.restore();
    }
  });
}
function cardGeo(i, jointIndex) {
  const g = K.extrude(roundRect(CW, CH, 0.06, 2), 0.036, { bevel: 0.01, bevelSeg: 1 }), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, [cw, ch] = CELL;
  for (let k = 0; k < p.count; k++) { const nz = n.getZ(k); if (Math.abs(nz) < 0.9) { uv.setXY(k, 1 / 128, 1 - 1 / 128); continue; } const c = nz > 0 ? i : 5, u = (nz > 0 ? 1 : -1) * p.getX(k) / CW + 0.5, v = p.getY(k) / CH + 0.5; uv.setXY(k, ((c % 3) + clamp(u, 0.02, 0.98)) * cw / 128, 1 - (Math.floor(c / 3) + 1 - clamp(v, 0.02, 0.98)) * ch / 128); }
  const N = p.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4); for (let k = 0; k < N; k++) { si[k * 4] = jointIndex; sw[k * 4] = 1; } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
const FAN = V3(0, -0.035, -0.5), LEAN = -0.18, SPREAD = 0.45, REACH = 0.64;

const flat = (g) => K.place(g, { r: [-Math.PI / 2, 0, 0] });
const build = (o = {}) => {
  const P = PRESETS[o.preset] || PRESETS.elements, M = new K.Model('fusion_primer'), toy = K.mat('#ffffff', { finish: 'satin' }), brass = K.mat(PAL.brass, { finish: 'metal' }), [cl0, cl1] = [PAL.clothDark, PAL.cloth].map(rgb);
  M.each((s) => {
    const pts = []; for (const d of [-88, -84.5, -80, -73, -62, -51, -40, -30, -20, -10, 0, 10, 20, 30, 40, 51, 62, 73, 80, 84.5, 88]) { const a = d * Math.PI / 180, x = Math.cos(a); pts.push([x * R, Math.sin(a) * R * nick(x)]); } const g = K.place(flat(K.extrude(pts, CT, { bevel: 0.026, bevelSeg: 2 })), { p: [0, CT / 2, 0], s: [s, 1, 1] });
    M.add(K.tint(g, (x, y) => mix3(cl0, cl1, sstep(0, 0.05, y))), toy);
    for (const e of [-1, 1]) { // brass clips on the rim
      const r0 = 1.105, r1 = 1.24, w = 0.2, c = []; for (let i = 0; i <= 4; i++) { const a = mix(-w, w, i / 4); c.push([Math.cos(a) * r1, Math.sin(a) * r1]); } c.push([r0 + 0.03, Math.sin(w) * r0], [r0, Math.sin(w * 0.6) * r0], [r0, -Math.sin(w * 0.6) * r0], [r0 + 0.03, -Math.sin(w) * r0]);
      M.add(K.place(flat(K.extrude(c, CT + 0.034, { bevel: 0.026, bevelSeg: 2 })), { p: [0, (CT + 0.034) / 2 + 0.006, 0], r: [0, e * 0.72 + (s < 0 ? Math.PI : 0), 0] }), brass);
    }
  });
  // spine: a soft roll between the covers, with a brass band at each end
  const roll = (l, r, h) => K.tint(K.place(K.loft([[-l, r * 0.55, h * 0.5], [-l + 0.02, r, h], [l - 0.02, r, h], [l, r * 0.55, h * 0.5]], { seg: 10 }), { r: [Math.PI / 2, 0, 0] }), (x, y) => mix3(cl0, cl1, sstep(-0.03, 0.03, y)));
  M.add(roll(1.15, 0.1, 0.05), toy, null, { p: [0, 0.05, 0] }); for (const z of [-1.06, 1.06]) M.add(K.place(K.loft([[-0.05, 0.1, 0.048], [-0.035, 0.118, 0.062], [0.035, 0.118, 0.062], [0.05, 0.1, 0.048]], { seg: 10 }), { r: [Math.PI / 2, 0, 0] }), brass, null, { p: [0, 0.062, z] });
  // pages: they sink when stepped on
  M.joint('pages', null, [0, CT, 0]); for (const s of [1, -1]) M.add(K.place(pageHalf(s), { p: [0, -CT, 0] }), K.mat('#ffffff', { finish: 'cloth', map: pageTex(s, P), rim: 0, emissive: '#ffffff', glow: 0.12 }), 'pages', { name: s > 0 ? 'pageR' : 'pageL' });
  // ribbon bookmark, out over the front edge and onto the grass
  M.add(K.tint(K.tube([V3(0, 0.08, 0.3), V3(0, 0.1, 0.7), V3(0, 0.11, 0.95), V3(0, 0.138, 1.06), V3(0.004, 0.1, 1.165), V3(0.012, 0.03, 1.215), V3(0.035, 0.016, 1.33)], 0.05, 0.011, { seg: 6, rings: 12, up: V3(0, 1, 0.3) }), (x, y) => mix3(...PAL.ribbon.map(rgb), sstep(0, 0.09, y))), toy);
  // cards
  M.joint('cards', null, FAN.toArray(), [LEAN, 0, 0]); const jn = []; for (let i = 0; i < 5; i++) { jn.push('card' + i); M.joint('card' + i, 'cards'); }
  const cards = M.skin(K.merge(P.spells.map((_, i) => cardGeo(i, i))), K.mat('#ffffff', { finish: 'satin', map: cardTex(P), emissive: '#ffffff', glow: 0.14 }), jn, { name: 'cardMesh' });
  // geometry is made round each card's own middle, so bind at the joints' zero
  cards.bind(new THREE.Skeleton(jn.map((n) => M.J[n]), jn.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  const L = M.light = new Light(2, 6, 22), lm = M.add(L.geo, L.mat, null, { name: 'light', shadow: false, receive: false }); lm.frustumCulled = false;
  M.bake(); animate(M.root, 0, {}); return M.root;
};

const WARM = rgb(PAL.warm), COOL = rgb(PAL.cool), WARM0 = rgb('#ffc838'), COOL0 = rgb('#7fe2ff'), FUSED = rgb(PAL.fused), PRESS = 3.2;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e0 = new THREE.Euler();
const sink = (k) => sstep(0, 0.14, k) * (1 - sstep(2.55, 2.85, k)); // how far the pages are pushed down
function animate(root, t, { anim = 'idle' } = {}) {
  const M = root.userData.model, J = M.rest(), on = anim === 'pressed', k = ((t % PRESS) + PRESS) % PRESS, down = on ? sink(k) : 0;
  J.pages.scale.y = 1 - 0.32 * down + (on ? K.jelly(k - 2.8, 3, 6) * (k > 2.8 ? 0.08 : 0) : 0);
  // cards: resting fan -> whirl round the player -> one by one into the player's chest -> a new hand pops up
  const inv = new THREE.Matrix4(); J.cards.updateMatrix(); inv.copy(J.cards.matrix).invert(); const cq = J.cards.quaternion.clone().invert();
  for (let i = 0; i < 5; i++) {
    const c = J['card' + i], f = i - 2, a = -f * SPREAD, rise = Math.max(0, Math.sin(t * TAU / 3.4 - i * 0.62)) ** 3 * 0.055, r = REACH + rise - [-0.045, 0.045, 0.085][2 - Math.abs(f)];
    c.position.set(-Math.sin(a) * r, Math.cos(a) * r, f * 0.045); c.rotation.set(0, Math.sin(t * TAU / 3.4 - i * 0.62) * 0.05, a);
    if (!on) continue;
    const go = sstep(0.05 + i * 0.05, 0.5 + i * 0.05, k), eat = sstep(1.45 + i * 0.13, 1.85 + i * 0.13, k), back = k > 2.6 ? clamp((k - 2.6 - i * 0.05) / 0.3, 0, 1) : 0;
    if (back > 0) { const b = back - 1, s = 1 + 2.7 * b * b * b + 1.7 * b * b; c.position.multiplyScalar(mix(0.35, 1, s)); c.scale.setScalar(clamp(s, 0.001, 1.15)); continue; }
    const w = (i / 5) * TAU + Math.PI + 0.2 - (k * 2.6 + k * k * 0.5) * 1.0, rr = 0.88 * (1 - eat), P = V3(Math.sin(w) * rr, 1.12 + Math.sin(k * 5 + i) * 0.05 * (1 - eat) + 0.25 * Math.sin(eat * Math.PI), Math.cos(w) * rr);
    q0.setFromEuler(c.rotation); P.applyMatrix4(inv); c.position.lerp(P, go); q1.setFromEuler(e0.set(0, w, 0)).premultiply(cq); c.quaternion.copy(q0.slerp(q1, go)); c.scale.setScalar(Math.max(0.001, 1 - eat * 0.98)); if (eat >= 1) c.scale.setScalar(0.0001);
  }
  // light: two comets chase each other round the pages; when pressed they climb round the player and join
  const L = M.light, up = on ? sstep(0.05, 1.5, k) : 0, gone = on ? sstep(1.75, 2.3, k) * (1 - sstep(2.6, 3.1, k)) : 0, re = on && k > 2.45, spin = -t * TAU / 6.8 - (on ? 0 : 0);
  for (let s = 0; s < 2; s++) {
    const c = (v) => { const H = re ? 0 : up, a = spin + s * Math.PI + v * -(1.9 + 2.6 * H) - H * 3, rad = 0.925 - 0.07 * H - 0.42 * H * sstep(0.45, 1, v); return V3(Math.sin(a) * rad, 0.255 + 0.03 * Math.sin(a * 3 + t * 2) + H * (0.15 + 1.75 * v), Math.cos(a) * rad); };
    const w = (v) => (1 + 0.7 * (re ? 0 : up)) * (0.012 + 0.05 * Math.sin(Math.min(1, v * 1.12) * Math.PI * 0.9) ** 0.8) * Math.min(1, v * 6 + 0.02) * Math.min(1, (1 - v) * 7 + 0.02) * (1 - gone * 0.999);
    L.set(s, c, w, (v) => { const p = c(v); return V3(p.x * 0.6, 0.6, p.z * 0.6); }, (v) => mix3(mix3(s ? COOL : WARM, s ? COOL0 : WARM0, sstep(0.55, 1, v)), FUSED, (re ? 0 : up) * sstep(0.45, 0.95, v)), 0.6);
  }
  L.map.repeat.set(1, 2); L.map.offset.y = -((t * 0.8) % 1); L.done();
}

export default {
  id: 'fusion_primer', label: 'Fusion Primer (practice deck pad)', family: 'Items', old: 'fusion_primer',
  blurb: 'The tome’s little sibling: a round storybook lying open on the floor, with your five practice spells popping up as a fan of cards. Step on it and the cards whirl round you and jump into your deck.',
  build, anims: ['idle', 'pressed'], animate,
  hitbox: [{ type: 'cylinder', size: [1.23, 0.075], note: 'cover: first low step' }, { type: 'cylinder', size: [1.07, 0.185], note: 'pages: second low step' }, { type: 'cylinder', size: [1.15, 1.6], sensor: true, note: 'step on to get the deck' }],
  variants: Object.entries(PRESETS).map(([preset, p]) => ({ label: p.label, opts: { preset } })),
  views: [{ label: 'On the grass' }, {
    label: 'Pip steps on', anims: ['pressed', 'idle'],
    build(o) { const g = new THREE.Group(), pip = makePip(), pad = build(o); g.add(pad, pip.root); g.userData = { pad, pip }; return g; },
    animate(g, t, { anim = 'pressed', dt = 1 / 60 } = {}) { const { pad, pip } = g.userData, k = ((t % PRESS) + PRESS) % PRESS; animate(pad, t, { anim }); pip.pose(t, anim === 'pressed' && k > 1.5 && k < 2.7 ? 'cheer' : 'stand', dt); pip.root.position.set(0, 0.19 - (anim === 'pressed' ? sink(k) * 0.03 : 0), 0.05); },
  }],
  notes: 'Presets are chosen with opts.preset (elements, wild, trickster, guardian), the same ids as PRIMER_PRESETS; each changes the page colour, the emblem, the card backs and the five cards. Node `cards` takes the role of the old refs.cards, but the game must NOT set its height or spin it as it does now: call animate() instead. '
    + '`card0`..`card4` are the cards in deck order, `pages` is what sinks (scale y), `light` is a mesh rewritten every frame. Play `pressed` once (3.2 s) from apply(), then go back to `idle`; the deck changes hands at about 1.9 s in the animation, so either accept that or play it faster. '
    + 'If a franchise swaps a preset spell for one not in the SPELL table, add a symbol for it there. The cards and the ribbon are not solid. Imports the book parts from fusion_tome.js. Pip is lifted by the pages: standing height is 0.19 m, 0.16 m when pressed.',
};

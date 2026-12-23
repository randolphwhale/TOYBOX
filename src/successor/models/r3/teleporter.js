import { M, Model, TAU, THREE, css, lathe, mix, picture, ring, sstep, starPts } from '../worldkit.js';
import { crisp, hue, blend } from './_gates_craft.js';
// A six-sided metal base, a round floor in the pair's colour with its picture, three plain posts with a round lamp on each, two rings of light.
// The base has three long sides, where Pip steps on, and three short ones, where the posts stand. A long side faces the front.
const TOP = 0.33, FLOOR = 0.67, POST = 0.83, HEAD = 1.6, LAMP = 0.165, RING = 0.62, LOW = 0.86, HIGH = 1.36, BODY = 0x27488c, STEEL = 0xbccbe8;
const POSTS = [TAU / 6, TAU / 2, -TAU / 6], LONG = 0.88, SHORT = 1.03;
// the game's eight channels
export const CHANNELS = {
  A: [0xe5182b, 'heart'], B: [0x2468f0, 'star'], C: [0x36bd2c, 'clover'], D: [0xffc824, 'sun'], E: [0x9a63e0, 'moon'], F: [0xff9024, 'diamond'], G: [0x22c4b4, 'drop'], H: [0xff74b4, 'flower'],
};
// The eight pictures as one flat shape each, about 1 unit from middle to edge, y down.
const heart = (g, k = 1) => { g.moveTo(0, 0.88 * k); for (const s of [-1, 1]) { const p = [[0.5, 0.5, 1.02, 0.1, 0.95, -0.38], [0.88, -0.88, 0.22, -0.96, 0, -0.45]]; if (s < 0) for (const q of p) g.bezierCurveTo(-q[0] * k, q[1] * k, -q[2] * k, q[3] * k, -q[4] * k, q[5] * k); else { g.bezierCurveTo(0.22 * k, -0.96 * k, 0.88 * k, -0.88 * k, 0.95 * k, -0.38 * k); g.bezierCurveTo(1.02 * k, 0.1 * k, 0.5 * k, 0.5 * k, 0, 0.88 * k); } } };
const poly = (g, p) => { p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const PICTURES = {
  heart: (g) => heart(g),
  star: (g) => poly(g, starPts(1, 0.5).map(([x, y]) => [x, 0.06 - y])),
  clover: (g) => { for (let i = 0; i < 4; i++) { g.save(); g.rotate((i + 0.5) * TAU / 4); g.translate(0, -0.56); heart(g, 0.47); g.restore(); } poly(g, [[-0.05, 0], [0.09, 0], [0.42, 0.88], [0.26, 0.98]]); },
  sun: (g) => { g.arc(0, 0, 0.52, 0, TAU); for (let i = 0; i < 8; i++) { const p = (r, o) => [Math.cos(i / 8 * TAU + o) * r, Math.sin(i / 8 * TAU + o) * r]; poly(g, [p(0.68, -0.25), p(1, 0), p(0.68, 0.25)]); } },
  moon: (g) => { const a = 0.95, x = 0.94 * Math.cos(a) - 0.4, y = 0.94 * Math.sin(a), b = Math.atan2(y, x); g.arc(0, 0, 0.94, a, TAU - a); g.arc(0.4, 0, Math.hypot(x, y), TAU - b, b, true); },
  diamond: (g) => poly(g, [[-0.52, -0.74], [0.52, -0.74], [0.98, -0.2], [0, 0.96], [-0.98, -0.2]]),
  drop: (g) => { g.moveTo(0, -1); g.bezierCurveTo(0.14, -0.6, 0.7, -0.14, 0.7, 0.3); g.bezierCurveTo(0.7, 0.72, 0.38, 0.98, 0, 0.98); g.bezierCurveTo(-0.38, 0.98, -0.7, 0.72, -0.7, 0.3); g.bezierCurveTo(-0.7, -0.14, -0.14, -0.6, 0, -1); },
  flower: (g) => { for (let i = 0; i < 5; i++) { const a = (i / 5 - 0.25) * TAU, x = Math.cos(a) * 0.56, y = Math.sin(a) * 0.56; g.moveTo(x + 0.41, y); g.arc(x, y, 0.41, 0, TAU); } g.moveTo(0.4, 0); g.arc(0, 0, 0.4, 0, TAU); g.moveTo(0.22, 0); g.arc(0, 0, 0.22, 0, TAU, true); },
};
// The floor: the colour, and the picture in white. The corner of the sheet is plain colour, for the lamps.
const floorTex = (col, sign) => picture(`teleporter-${col}-${sign}`, 256, 256, (g) => {
  g.fillStyle = css(col); g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.scale(80, 80); g.lineJoin = 'round'; g.lineWidth = 0.08; g.fillStyle = g.strokeStyle = '#fffaf0';
  g.beginPath(); (PICTURES[sign] || PICTURES.heart)(g); g.fill(); if (sign !== 'flower' && sign !== 'clover') g.stroke();
});
const fadeTex = (col) => picture('teleporter-light-' + col, 4, 64, (g) => { const q = g.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, css(blend(col, 0xffffff, 0.9), 0)); q.addColorStop(1, css(blend(col, 0xffffff, 0.9), 1)); g.fillStyle = q; g.fillRect(0, 0, 4, 64); });
function base() { // sides lean in a little, then one chamfer
  const at = (s, y) => Array.from({ length: 6 }, (_, i) => { const a = i * TAU / 6, [p, q] = i % 2 ? [SHORT, LONG] : [LONG, SHORT], e = (2 * q - p) / Math.sqrt(3); return [(Math.sin(a) * p + Math.cos(a) * e) * s, y, (Math.cos(a) * p - Math.sin(a) * e) * s]; });
  const rows = [at(1, 0), at(0.97, TOP - 0.075), at(0.905, TOP)], p = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { const n = (i + 1) % 6, [a, b, c, d] = [rows[j][i], rows[j][n], rows[j + 1][n], rows[j + 1][i]]; p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  for (let i = 0; i < 6; i++) p.push(0, TOP, 0, ...rows[2][i], ...rows[2][(i + 1) % 6]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return crisp(g, 0.95);
}
const own = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }; // brightness moves on one pad only
const sheen = (m, c, n) => { const o = own(m); o.specular.set(c); o.shininess = n; return o; }; // the broad soft light of brushed metal
const setUV = (g, fn) => { const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, ...fn(p.getX(i), p.getZ(i))); return g; };

function build(opts = {}) {
  const ch = CHANNELS[opts.channel] || CHANNELS.A, col = new THREE.Color(opts.color ?? ch[0]).getHex(), m = new Model();
  const body = sheen(M(opts.body ?? BODY, { kind: 'gloss', reflect: 0.05, glow: 0.22, rim: 0.1 }), 0x3c4a66, 14), steel = sheen(M(opts.steel ?? STEEL, { kind: 'gloss', reflect: 0.05, glow: 0.12 }), 0xd8d4c4, 9), lit = own(M(0xffffff, { kind: 'gloss', tex: floorTex(col, opts.sign || ch[1]), glow: 0.2, reflect: 0.01, rim: 0.08 }));
  m.add(base(), body);
  const post = crisp(lathe([[0.13, 0], [0.085, HEAD - TOP], [0, HEAD - TOP]], { seg: 12, fillet: 0 }), 0.6), glow = m.node('glow');
  const lamp = setUV(new THREE.SphereGeometry(LAMP, 14, 7, 0, TAU, 0, Math.PI * 0.86), () => [0.02, 0.02]), disc = setUV(crisp(lathe([[FLOOR, 0], [FLOOR - 0.015, 0.015], [0, 0.015]], { seg: 32, fillet: 0 }), 0.9), (x, z) => [0.5 + x / FLOOR / 2, 0.5 - z / FLOOR / 2]);
  m.add(disc, lit, { p: [0, TOP, 0], in: glow, ao: false });
  POSTS.forEach((a, i) => { const x = Math.sin(a) * POST, z = Math.cos(a) * POST; m.add(post, steel, { p: [x, TOP, z] }); m.add(lamp, lit, { p: [x, HEAD + LAMP * 0.8, z], in: glow, ao: false }); m.node('lamp' + i, [x, HEAD + LAMP * 0.8, z]); });
  const band = hue(ring(0, RING, RING, 0.034, 0.034, { seg: 4, rings: 28 }), (p, n) => blend(0xffffff, col, 0.1 + 0.35 * Math.max(0, 0.45 - n.y)));
  for (const i of [0, 1]) m.add(band, M(0xffffff, { kind: 'glow' }), { in: m.node('ring' + i, [0, i ? HIGH : LOW, 0]), ao: false, shadow: false });
  const wall = new THREE.CylinderGeometry(RING, RING, 1, 24, 1, true); wall.translate(0, 0.5, 0);
  m.add(wall, own(M(0xffffff, { kind: 'glow', tex: fadeTex(col), opacity: 0.5, side: THREE.DoubleSide })), { in: m.node('light', [0, TOP + 0.02, 0]), ao: false, shadow: false });
  const g = m.done({ ao: 0.4 }); for (const n of ['ring0', 'ring1', 'light']) g.getObjectByName(n).userData.passable = 'warp light'; pose(g, 0); return g;
}
// k = 0 resting .. 1 whisking somebody away. Nothing is remembered between calls. The rings gather at his feet, then sweep up past his hat.
export function pose(g, t, k = 0) {
  const e = sstep(0, 1, k), down = sstep(0, 0.35, k);
  for (const i of [0, 1]) { const r = g.getObjectByName('ring' + i); if (!r) return; r.position.y = mix(mix((i ? HIGH : LOW) + Math.sin(t * 2 + i * 1.6) * 0.07, i ? 0.62 : 0.5, down), i ? 2.9 : 2.55, sstep(i ? 0.3 : 0.4, 1, k)); }
  const f = g.getObjectByName('glow')?.children[0], l = g.getObjectByName('light'); if (f) f.material.emissiveIntensity = mix(0.2, 0.42, e);
  if (l) { l.visible = k > 0.001; l.scale.y = g.getObjectByName('ring1').position.y - TOP - 0.02; l.children[0].material.opacity = 0.4 * e; }
}
export default {
  id: 'teleporter', label: 'Teleporter Pad', family: 'Contraptions', size: [2.2, 1.9, 1.9], build, pose,
  animate(g, t, o = {}) { pose(g, t, o.charge ?? 0); },
  variants: [{ label: 'Red heart pair', opts: { channel: 'A' } }, { label: 'Blue star pair', opts: { channel: 'B' } }, { label: 'Green clover pair', opts: { channel: 'C' } }, { label: 'Yellow sun pair', opts: { channel: 'D' } }, { label: 'Purple moon pair', opts: { channel: 'E' } }],
  palette: [{ key: 'color', label: 'Light', design: '#e5182b', shades: [] }, { key: 'body', label: 'Base', design: '#27488c', shades: [] }, { key: 'steel', label: 'Posts', design: '#bccbe8', shades: [] }],
  hitbox: [{ type: 'cylinder', size: [LONG, TOP], pos: [0, 0, 0], note: 'pad, stand on it' }, ...POSTS.map((a) => ({ type: 'box', size: [0.84, TOP, SHORT], pos: [Math.sin(a) * SHORT / 2, 0, Math.cos(a) * SHORT / 2], rot: [0, a, 0], note: 'pad, under a post' })), ...POSTS.flatMap((a) => [{ type: 'cylinder', size: [0.12, HEAD - TOP], pos: [POST * Math.sin(a), TOP, POST * Math.cos(a)], note: 'post' }, { type: 'sphere', size: [LAMP], pos: [POST * Math.sin(a), HEAD + LAMP * 0.8, POST * Math.cos(a)], note: 'lamp' }])],
  notes: 'A chunky six-sided metal base with a round coloured floor, three plain posts with a round lamp on each, and two rings of light. Two pads that belong together share a colour and a picture on the floor, such as a heart or a star. Pip steps on between any two posts. When it whisks him away the rings gather at his feet and sweep up past his hat while the lamps and floor brighten.',
  blurb: 'The old pad, cleaned up: the same base, posts, lamps and rings, now in blue metal, with a picture on the floor that shows which pad is its partner.',
};

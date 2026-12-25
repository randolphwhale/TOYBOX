import { M, Model, TAU, THREE, css, mix, picture, sstep } from '../worldkit.js';
import { crisp, blend } from './_gates_craft.js';
// Only the platform: an eight-sided blue base with one cut edge, and a floor in the pair's colour with one quiet swirl. A flat side faces the front.
// Nothing stands on it. A soft light comes up out of the floor only while somebody is being whisked away.
const TOP = 0.33, R = 1, FLOOR = 0.7, BODY = 0x27488c, N = 8;
// the game's eight channels: two pads of one colour belong together
export const CHANNELS = { A: 0xe5182b, B: 0x35b4ff, C: 0x36bd2c, D: 0xffc824, E: 0x9a63e0, F: 0xff9024, G: 0x22c4b4, H: 0xff74b4 };
// The floor's one mark: a single slow swirl, a shade lighter than the floor, so it is there when you look and quiet when you don't.
const floorTex = (col) => picture('teleporter-swirl-' + col, 256, 256, (g) => {
  g.fillStyle = css(col); g.fillRect(0, 0, 256, 256); g.strokeStyle = css(blend(col, 0xffffff, 0.32)); g.lineWidth = 14; g.lineCap = g.lineJoin = 'round'; g.beginPath();
  for (let i = 0; i <= 90; i++) { const u = i / 90, a = u * TAU * 1.75 - 0.6, r = 6 + 68 * u; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.stroke();
});
const fadeTex = (col) => picture('teleporter-light-' + col, 4, 64, (g) => { const q = g.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, css(blend(col, 0xffffff, 0.9), 0)); q.addColorStop(1, css(blend(col, 0xffffff, 0.9), 1)); g.fillStyle = q; g.fillRect(0, 0, 4, 64); });
// rows of [distance from the middle to a flat side, height], closed on top
function slab(rows) {
  const at = ([r, y]) => Array.from({ length: N }, (_, i) => { const a = (i + 0.5) / N * TAU, q = r / Math.cos(TAU / N / 2); return [Math.sin(a) * q, y, Math.cos(a) * q]; }), L = rows.map(at), p = [], top = L[L.length - 1];
  for (let j = 0; j + 1 < L.length; j++) for (let i = 0; i < N; i++) { const n = (i + 1) % N, [a, b, c, d] = [L[j][i], L[j][n], L[j + 1][n], L[j + 1][i]]; p.push(...a, ...b, ...c, ...a, ...c, ...d); }
  for (let i = 0; i < N; i++) p.push(0, top[0][1], 0, ...top[i], ...top[(i + 1) % N]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return crisp(g, 0.95);
}
const own = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }; // brightness moves on one pad only
const sheen = (m, c, n) => { const o = own(m); o.specular.set(c); o.shininess = n; return o; }; // the broad soft light of brushed metal
function build(o = {}) {
  const col = new THREE.Color(o.color ?? CHANNELS[o.channel] ?? CHANNELS.A).getHex(), m = new Model();
  m.add(slab([[R, 0], [R * 0.97, TOP - 0.075], [R * 0.905, TOP]]), sheen(M(o.body ?? BODY, { kind: 'gloss', reflect: 0.05, glow: 0.22, rim: 0.1 }), 0x3c4a66, 14));
  const floor = slab([[FLOOR, 0], [FLOOR - 0.02, 0.02]]), P = floor.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) uv.set([0.5 + P.getX(i) / 1.6, 0.5 - P.getZ(i) / 1.6], i * 2); floor.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.add(floor, own(M(0xffffff, { kind: 'gloss', tex: floorTex(col), glow: 0.2, reflect: 0.01, rim: 0.08 })), { p: [0, TOP, 0], in: m.node('glow'), ao: false });
  const wall = new THREE.CylinderGeometry(1, 1, 1, N, 1, true, TAU / N / 2); wall.scale((FLOOR - 0.03) / Math.cos(TAU / N / 2), 1, (FLOOR - 0.03) / Math.cos(TAU / N / 2)); wall.translate(0, 0.5, 0);
  m.add(wall, own(M(0xffffff, { kind: 'glow', tex: fadeTex(col), opacity: 0.5, side: THREE.DoubleSide })), { in: m.node('light', [0, TOP + 0.022, 0]), ao: false, shadow: false });
  const g = m.done({ ao: 0.4 }); g.getObjectByName('light').userData.passable = 'warp light'; pose(g, 0); return g;
}
// k = 0 resting .. 1 whisking somebody away. Nothing is remembered between calls.
export function pose(g, t, k = 0) {
  const e = sstep(0, 1, k), f = g.getObjectByName('glow')?.children[0], l = g.getObjectByName('light'); if (f) f.material.emissiveIntensity = mix(0.2, 0.55, e);
  if (l) { l.visible = k > 0.001; l.scale.y = mix(0.2, 2.5, e); l.children[0].material.opacity = 0.45 * e; }
}
export default {
  id: 'teleporter', label: 'Teleporter Pad', family: 'Contraptions', size: [2.1, 0.36, 2.1], build, pose,
  animate(g, t, o = {}) { if (o.state === 'used') { const u = t % 2.6; return pose(g, t, u < 0.9 ? u / 0.9 : Math.max(0, 1 - (u - 1.1) / 0.5)); } pose(g, t, o.charge ?? 0); },
  variants: [{ label: 'Red pair', opts: { channel: 'A' } }, { label: 'Whisking Lad away', opts: { channel: 'A', state: 'used' } }, { label: 'Light blue pair', opts: { channel: 'B' } }, { label: 'Green pair', opts: { channel: 'C' } }, { label: 'Yellow pair', opts: { channel: 'D' } }, { label: 'Purple pair', opts: { channel: 'E' } }],
  palette: [{ key: 'color', label: 'Floor', design: '#e5182b', shades: [] }, { key: 'body', label: 'Base', design: '#27488c', shades: [] }],
  hitbox: [{ type: 'box', size: [R * 2, TOP, R * 2 * Math.tan(TAU / N / 2)], pos: [0, 0, 0], note: 'pad, stand on it' }, ...[1, 2, 3].map((i) => ({ type: 'box', size: [R * 2, TOP, R * 2 * Math.tan(TAU / N / 2)], pos: [0, 0, 0], rot: [0, i * TAU / N, 0], note: 'pad, stand on it' }))],
  blurb: 'Just the platform now: an eight-sided blue base with a red floor and one quiet swirl on it. Pads that belong together share a floor colour.',
  notes: 'An eight-sided blue base with one cut edge and a flat coloured floor, with one swirl a shade lighter than the floor. No posts, lamps, rings or heart. Two pads of the same floor colour are a pair. While somebody is whisked away, the floor brightens and a soft light comes up out of it for a moment.',
};

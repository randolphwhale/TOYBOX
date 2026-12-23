// Side Block: toy ground made in a craft box. A patchwork quilt is tucked over a pile of boards, cork and corrugated card, its hem hanging
// over the edge in scallops, and here and there a button, a cog or a shell got caught between the layers.
// Joins: scallops start and end at every corner, layers are counted down from the top, and the quilt rolls down to a seam at the edge, so
// blocks set side by side read as one longer quilt. Everything is laid out in metres; a bigger block gets more patches, layers and finds.
import { Model, THREE, M, paint, softBlobs, rng, TAU, lathe, extrude, gearPts, starPts, heartPts, tube, ball, warp, clamp, css, tint } from '../worldkit.js';
import { outline, cornerCuts, wrap, sheet, hash, faces } from './_sideland.js';

// ---------------------------------------------------------------- paint. Quilt and hem are painted per style in their final colours (cream thread, white daisies); the pile is white based.
const CELL = 1.4;
const quiltTex = (key, st) => paint('vwquilt' + key, 768, 512, [CELL * 3, CELL * 2], (g, W, H) => {
  const S = W / 3, px = S / CELL, R = rng(8);
  const poly = (x, y, P, k, c) => { g.fillStyle = c; g.beginPath(); P.forEach(([a, b], i) => (i ? g.lineTo(x + a * k, y - b * k) : g.moveTo(x + a * k, y - b * k))); g.closePath(); g.fill(); };
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const grid = (p, f) => { p *= px; const n = Math.ceil(S / p / 2) + 1; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) f(S / 2 + i * p + (j & 1 ? p / 2 : 0), S / 2 + j * p, i, j); };
  const draw = (motif, col) => {
    const D = css(tint(col, -0.09, 0, -0.01), 0.75), L = css(tint(col, 0.13, 0.05), 0.85), W1 = '#fffaf0', line = (w, c) => { g.lineWidth = w * px; g.strokeStyle = c; g.lineCap = 'round'; }, bars = (w, p, c, v) => { g.fillStyle = c; for (let x = -5; x <= 5; x++) v ? g.fillRect(0, S / 2 + (x * p - w / 2) * px, S, w * px) : g.fillRect(S / 2 + (x * p - w / 2) * px, 0, w * px, S); };
    ({ plain() {}, dots: () => grid(0.27, (x, y) => dot(x, y, 0.05 * px, L)), stripe: () => bars(0.12, 0.25, L), gingham: () => { g.globalAlpha = 0.6; bars(0.125, 0.25, L); bars(0.125, 0.25, L, 1); g.globalAlpha = 1; },
      daisy: () => grid(0.4, (x, y) => { for (let k = 0; k < 5; k++) dot(x + Math.cos(k / 5 * TAU) * 0.05 * px, y + Math.sin(k / 5 * TAU) * 0.05 * px, 0.037 * px, W1); dot(x, y, 0.032 * px, '#ffc53a'); }),
      waves: () => { for (let j = -6; j <= 6; j++) { line(0.055, j & 1 ? D : L); g.beginPath(); for (let x = 0; x <= S; x += 4) g.lineTo(x, S / 2 + (j * 0.16 + Math.sin(x / px * TAU / 0.5) * 0.035) * px); g.stroke(); } },
      brick: () => { line(0.04, '#fff0d2'); for (let j = -4; j <= 4; j++) { const y = S / 2 + j * 0.25 * px; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); for (let i = -4; i <= 3; i++) { const x = S / 2 + (i + (j & 1) / 2) * 0.5 * px; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 0.25 * px); g.stroke(); } } },
      tile: () => { const c = st.ink || D; for (const [dx, dy] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5]]) { line(0.05, c); g.beginPath(); g.arc(S / 2 + dx * px, S / 2 + dy * px, 0.2 * px, 0, TAU); g.stroke(); } poly(S / 2, S / 2, starPts(1, 0.42, 4), 0.24 * px, c); dot(S / 2, S / 2, 0.05 * px, W1); },
      rivet: () => { g.fillStyle = L; for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) { dot(S / 2 + x * 0.68 * px + 2, S / 2 + y * 0.68 * px + 3, 0.05 * px, D); dot(S / 2 + x * 0.68 * px, S / 2 + y * 0.68 * px, 0.045 * px, W1); } line(0.05, L); for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(S / 2 + (i * 0.2 - 0.1) * px, S / 2 - 0.12 * px); g.lineTo(S / 2 + (i * 0.2 + 0.1) * px, S / 2 + 0.12 * px); g.stroke(); } },
      grain: () => { for (let i = 0; i < 12; i++) { const x = R() * S, a = R() * 6; line(0.015 + R() * 0.025, i % 3 ? D : L); g.beginPath(); for (let y = 0; y <= S; y += 8) g.lineTo(x + Math.sin(y / S * 5 + a) * 6, y); g.stroke(); } },
      heart: () => grid(0.36, (x, y) => poly(x, y, heartPts(1, 18), 0.17 * px, W1)), star: () => grid(0.4, (x, y) => poly(x, y, starPts(1, 0.5), 0.09 * px, W1)),
      wool: () => { for (let i = 0; i < 170; i++) { const x = R() * S, y = R() * S, r = 6 + R() * 7; dot(x + 1, y + 2, r, css(tint(col, -0.08), 0.35)); dot(x, y, r, css(tint(col, 0.05), 0.55)); } },
      cobble: () => { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = (i + 0.5 + (j & 1) * 0.5 - 0.25) * S / 5 + (R() - 0.5) * 6, y = (j + 0.5) * S / 5; g.fillStyle = i + j & 1 ? L : D; g.beginPath(); g.ellipse(x, y, S * 0.084, S * 0.076, R(), 0, TAU); g.fill(); } },
      frost: () => grid(0.5, (x, y) => { line(0.032, W1); for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(x - Math.cos(a) * 0.11 * px, y - Math.sin(a) * 0.11 * px); g.lineTo(x + Math.cos(a) * 0.11 * px, y + Math.sin(a) * 0.11 * px); g.stroke(); } }),
      sprinkle: () => { const cs = ['#ffe84a', '#6fdcff', '#ffffff', '#a6f27c']; for (let i = 0; i < 30; i++) { const x = R() * S, y = R() * S, a = R() * 6; line(0.036, cs[i % 4]); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 0.075 * px, y + Math.sin(a) * 0.075 * px); g.stroke(); } } })[motif]();
  };
  for (let i = 0; i < 6; i++) { const [mo, col] = st.patches[i % st.patches.length]; g.save(); g.beginPath(); g.rect((i % 3) * S, (i / 3 | 0) * S, S, S); g.clip(); g.translate((i % 3) * S, (i / 3 | 0) * S); g.fillStyle = css(col); g.fillRect(0, 0, S, S); softBlobs(g, S, S, i + 3, 10, 24, 70, [tint(col, -0.12), tint(col, 0.14)], 0.22); draw(mo, col); g.restore(); }
});
// hem of the quilt; V counts up from the edge of the cloth, so the piping and stitches follow every scallop. 1 x 0.6 m
const hemTex = (key, st) => paint('vwhem' + key, 256, 154, [1, 0.6], (g, w, h) => {
  const c = st.hem, y = (m) => h - m / 0.6 * h, thread = st.thread || '#fff6dc'; g.fillStyle = css(c); g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 16, 14, 40, [tint(c, -0.12), tint(c, 0.12)], 0.2);
  if (st.trim === 'stitch') { g.fillStyle = css(tint(c, 0.1, 0.05)); g.fillRect(0, y(0.035), w, h); g.strokeStyle = thread; g.lineWidth = 6.5; g.lineCap = 'round'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 32 + 8, y(0.085)); g.lineTo(i * 32 + 23, y(0.085)); g.stroke(); } }
  if (st.trim === 'rivet') for (let i = 0; i < 4; i++) { g.fillStyle = css(tint(c, -0.2)); g.beginPath(); g.arc(i * 64 + 33, y(0.09) + 3, 9, 0, TAU); g.fill(); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(i * 64 + 32, y(0.09), 8, 0, TAU); g.fill(); }
  if (st.trim === 'plain') { g.fillStyle = css(tint(c, 0.07)); g.fillRect(0, y(0.05), w, h); }
});
// the pile: four strips of 0.5 m, 4 m long. Strip 0 board, 1 corrugated card, 2 cork, 3 felt
const STRIP = { board: 0, card: 1, cork: 2, felt: 3 };
const pileTex = () => paint('vwpile', 512, 512, [4, 2], (g, W) => {
  const S = W / 4, X = W / 4, Y = S / 0.5, R = rng(12); g.fillStyle = '#f7f3ec'; g.fillRect(0, 0, W, W);
  const strip = (i, f) => { g.save(); g.beginPath(); g.rect(0, W - (i + 1) * S, W, S); g.clip(); g.translate(0, W - (i + 1) * S); f(); g.restore(); }, wrapX = (f) => { for (const o of [-W, 0, W]) { g.save(); g.translate(o, 0); f(); g.restore(); } };
  strip(0, () => { for (let i = 0; i < 26; i++) { const y = R() * S, a = R() * 6, b = 2 + R() * 4; g.strokeStyle = R() < 0.6 ? `rgba(140,76,34,${0.12 + R() * 0.14})` : 'rgba(255,255,255,0.6)'; g.lineWidth = 2 + R() * 5; g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin(x / W * TAU * 2 + a) * b); g.stroke(); } for (const [x, y] of [[90, 50], [330, 88]]) for (let k = 3; k > 0; k--) { g.strokeStyle = `rgba(130,66,28,${0.5 - k * 0.1})`; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, k * 6, k * 8, 0, 0, TAU); g.stroke(); } });
  strip(1, () => { g.fillStyle = 'rgba(120,70,40,0.5)'; g.fillRect(0, 0, W, S); g.strokeStyle = '#fffaf0'; const r = 0.17 * Y; for (let i = -1; i < 2; i++) { const y0 = S / 2 + i * r; g.lineWidth = 0.032 * Y; g.beginPath(); for (let x = -4; x <= W + 4; x += 2) g.lineTo(x, y0 + Math.sin(x / X * TAU * 5) * r * 0.36); g.stroke(); g.fillStyle = '#fffaf0'; g.fillRect(0, y0 - r / 2 - 3, W, 6); g.fillRect(0, y0 + r / 2 - 3, W, 6); } });
  strip(2, () => { for (let i = 0; i < 300; i++) { const x = R() * W, y = R() * S, a = 3 + R() * 6, b = a * (1.3 + R()), c = R(); g.fillStyle = c < 0.4 ? 'rgba(160,96,50,0.15)' : c < 0.8 ? 'rgba(255,255,255,0.5)' : 'rgba(130,70,34,0.24)'; wrapX(() => { g.beginPath(); g.ellipse(x, y, a * 0.7, b * 0.8, R() * 0.01 + i, 0, TAU); g.fill(); }); } });
  strip(3, () => { softBlobs(g, W, S, 6, 26, 14, 40, ['#8a84a8', '#ffffff'], 0.16); });
});

// ---------------------------------------------------------------- styles. patches: [motif, colour], hem: colour, edge: shape of the hem, pile: [material, metres, colour] counted from the top
const S = (o) => ({ edge: 'scallop', trim: 'stitch', finds: ['button', 'gear', 'shell'], ...o });
const WOODY = [['cork', 0.44, 0xe8ac6a], ['card', 0.17, 0xffe2b0], ['board', 0.46, 0xd99250], ['felt', 0.12, 0xff8a70], ['cork', 0.4, 0xd9925c], ['board', 0.3, 0xf0b774], ['card', 0.17, 0xffe2b0], ['board', 0.44, 0xc67e48]];
const STYLE = {
  grass: S({ label: 'Grass', hem: 0x55cc3a, patches: [['plain', 0x5ccf3e], ['daisy', 0x46bd42], ['dots', 0x7ed648], ['plain', 0x3fb648], ['gingham', 0x74d83c], ['stripe', 0x55c840]], pile: WOODY }),
  dirt: S({ label: 'Dirt', edge: 'soft', hem: 0xd58d55, patches: [['wool', 0xdc9658], ['plain', 0xcf8850], ['waves', 0xe2a468], ['gingham', 0xd58d55]], pile: [['cork', 0.46, 0xd98f58], ['cork', 0.34, 0xc27848], ['card', 0.17, 0xf5cf98], ['cork', 0.42, 0xe0a068], ['felt', 0.12, 0xa8d060]] }),
  stone: S({ label: 'Stone', hem: 0xf0e8d8, thread: '#9a8fd0', patches: [['plain', 0xf0e8d8], ['wool', 0xc6c0e2], ['cobble', 0xe2dad2], ['plain', 0xb4aedb]], pile: [['felt', 0.46, 0xb9b1de], ['card', 0.17, 0xfff0d6], ['felt', 0.42, 0xece2d0], ['felt', 0.12, 0xffb95c], ['felt', 0.46, 0xa49bd4]], finds: ['shell', 'gear', 'star'] }),
  brick: S({ label: 'Brick', edge: 'tab', hem: 0xff8a78, patches: [['brick', 0xff8576], ['brick', 0xfb7a70], ['plain', 0xffa184], ['brick', 0xff9480]], pile: [['felt', 0.3, 0xff8d80], ['felt', 0.09, 0xfff0d2], ['felt', 0.3, 0xf4766c], ['felt', 0.09, 0xfff0d2], ['felt', 0.3, 0xffa084], ['felt', 0.09, 0xfff0d2]] }),
  castle: S({ label: 'Castle', ink: '#a98be0', edge: 'tab', hem: 0xf2e6dc, patches: [['plain', 0xf4e9de], ['tile', 0xded2f0], ['plain', 0xe9dcea], ['star', 0xc9b6ee]], pile: [['felt', 0.46, 0xe4d8ee], ['felt', 0.12, 0xa98be0], ['felt', 0.46, 0xf3e7dc], ['felt', 0.12, 0xffcf6a], ['felt', 0.46, 0xd3c6ea]], finds: ['star', 'heart', 'button'] }),
  sand: S({ label: 'Sand', edge: 'soft', hem: 0xffdc82, patches: [['waves', 0xffde88], ['waves', 0xffd674], ['plain', 0xffe59c], ['dots', 0xfbd078]], pile: [['cork', 0.42, 0xffd283], ['card', 0.17, 0xfff0c4], ['cork', 0.46, 0xf6b968], ['felt', 0.12, 0x6fd8d0], ['cork', 0.4, 0xffc977]], finds: ['shell', 'star', 'shell', 'button'] }),
  snow: S({ label: 'Snow', edge: 'drip', trim: 'plain', hem: 0xfcfdff, patches: [['plain', 0xffffff], ['wool', 0xf4f8ff], ['plain', 0xf8fbff], ['frost', 0xd8e9ff]], pile: [['felt', 0.44, 0x9fc6f4], ['card', 0.17, 0xfff6ea], ['board', 0.44, 0xb8a2e0], ['felt', 0.12, 0xff8f9c], ['felt', 0.42, 0x86b4ee]], finds: ['button', 'star', 'heart'] }),
  candy: S({ label: 'Candy', edge: 'drip', trim: 'icing', gloss: true, hem: 0xff8fc6, patches: [['sprinkle', 0xff97ca], ['plain', 0xff9fd0], ['heart', 0xff86c0], ['sprinkle', 0xffa8d4]], pile: [['cork', 0.44, 0xffd08a], ['felt', 0.16, 0xfff4e8], ['cork', 0.4, 0xffbf78], ['felt', 0.14, 0xff6f96], ['card', 0.22, 0xffd9a0], ['felt', 0.12, 0xfff4e8]], finds: ['heart', 'button', 'star'] }),
  tiles: S({ label: 'Tiles', ink: '#4f9df0', edge: 'tab', trim: 'plain', gloss: true, hem: 0xfff3e2, patches: [['tile', 0xfff6ea], ['plain', 0x8fc4f4], ['tile', 0xfff2e0], ['plain', 0xffc27e]], pile: [['felt', 0.44, 0x7db4ee], ['felt', 0.1, 0xfff6e6], ['felt', 0.44, 0xffbe7c], ['felt', 0.1, 0xfff6e6], ['felt', 0.44, 0xf3e8dc], ['felt', 0.1, 0xfff6e6]], finds: ['star', 'heart', 'shell'] }),
  checker: S({ label: 'Checker', edge: 'point', trim: 'stitch', checks: true, hem: 0xff6b6e, patches: [['plain', 0xfff6e8], ['plain', 0xff7a78]], pile: [['board', 0.44, 0xf4bd78], ['felt', 0.12, 0xfff6e8], ['board', 0.46, 0xdf9a58], ['felt', 0.12, 0xff7a78]] }),
  metal: S({ label: 'Metal', edge: 'tab', trim: 'rivet', gloss: true, hem: 0xffcb52, patches: [['rivet', 0xc9dcf4], ['rivet', 0x9dbdec], ['plain', 0xdce9f8], ['stripe', 0xb0cbf0]], pile: [['felt', 0.46, 0x8fa9d8], ['felt', 0.12, 0xffc24e], ['felt', 0.46, 0xb4c6e6], ['card', 0.17, 0xdde8f6], ['felt', 0.44, 0x7f9bd0]], finds: ['gear', 'gear', 'button'] }),
  wood: S({ label: 'Wood', edge: 'soft', trim: 'plain', hem: 0xe9ad68, patches: [['grain', 0xf2b974], ['grain', 0xe6a660], ['grain', 0xf8c888], ['grain', 0xdc9854]], pile: [['board', 0.4, 0xd48f50], ['board', 0.44, 0xefb878], ['board', 0.3, 0xc47c46], ['card', 0.17, 0xffe0ac], ['board', 0.46, 0xdea062]] }),
  moss: S({ label: 'Moss', edge: 'drip', hem: 0xa4cc3c, trim: 'plain', patches: [['wool', 0xaed444], ['wool', 0x93c23e], ['wool', 0xc0de56], ['dots', 0x86b840]], pile: [['felt', 0.46, 0xb4b0d2], ['cork', 0.3, 0xa58ec4], ['card', 0.17, 0xeae6d8], ['felt', 0.44, 0x9c9ac8], ['felt', 0.12, 0xc6dc70]], finds: ['shell', 'button', 'gear'] }),
  ice: S({ label: 'Ice', edge: 'point', trim: 'plain', gloss: true, hem: 0xbdf0ff, patches: [['frost', 0xb4ecff], ['plain', 0xcdf5ff], ['frost', 0x9fe0fb], ['plain', 0xe0faff]], pile: [['felt', 0.46, 0x84d2f8], ['felt', 0.1, 0xf4fdff], ['felt', 0.4, 0xa4b8fa], ['felt', 0.1, 0xf4fdff], ['felt', 0.46, 0x9ce4f6]], finds: ['star', 'shell', 'heart'] }),
};

// ---------------------------------------------------------------- the quilt's hem
const EDGE = { // q across one scallop -> how far it hangs 0..1, and where to put the points
  scallop: { q: [0, 0.05, 0.22, 0.5, 0.78, 0.95], f: (q) => Math.pow(1 - (2 * q - 1) ** 2, 0.5) },
  drip: { q: [0, 0.07, 0.25, 0.5, 0.75, 0.93], f: (q, a) => Math.pow(1 - (2 * q - 1) ** 2, 0.5) * (0.5 + a * 0.9) },
  tab: { q: [0, 0.09, 0.15, 0.85, 0.91], f: (q) => (q < 0.1 || q > 0.9 ? 0.1 : q < 0.16 || q > 0.84 ? 0.93 : 1) },
  point: { q: [0, 0.25, 0.45, 0.55, 0.75], f: (q) => 1.1 - Math.abs(2 * q - 1) * 1.05 },
  soft: { q: [0, 0.25, 0.5, 0.75], f: (q, a) => 0.5 + 0.22 * Math.sin(q * TAU) * (a > 0.5 ? 1 : -1) },
};
const R0 = 0.11, OVER = 0.045; // corner radius of the block, overhang of the quilt
function hem(w, h, d, st, seed) {
  const E = EDGE[st.edge], r = Math.min(R0, w * 0.2, d * 0.2), big = w + d > 7, pitch = st.edge === 'soft' ? 0.8 : 0.5, num = (L) => Math.max(1, Math.round(L / pitch)), k = clamp(h / 1.1, 0.25, 1);
  const cuts = (L) => { const n = num(L), o = []; for (let i = 0; i < n; i++) for (const q of E.q) if (!(big && E.q.length > 5 && (q === 0.05 || q === 0.95))) o.push((i + q) * L / n); return o; };
  const P = outline(w, d, r, cuts), U = Math.round(P.total * 4) / 4 / P.total;
  return { r, g: wrap(P, (p) => { const n = num(p.L), t = p.u / p.L * n, i = Math.floor(t + 1e-6), y1 = h - (0.13 + 0.21 * E.f(clamp(t - i), hash(p.side, i, seed))) * k, y = (f) => y1 + f;
    return [{ o: -0.02, y: y(0.02), v: 0.01, k: 0.6 }, { o: OVER * 0.95, y: y(0.004), v: 0.006, k: 0.93 }, { o: OVER * 0.9, y: h - 0.075, v: h - 0.075 - y1 }, { o: OVER * 0.25, y: h - 0.024, v: h - 0.01 - y1, k: 1.04 }, { o: -r, y: h - 0.014, v: Math.min(0.55, h + 0.1 - y1), k: 0.94 }]; }, { uv: (s, v) => [s * U, v], cos: 0.1 }) };
}
function quilt(m, w, h, d, r, st, seed, mat) {
  const W = w - 2 * r, D = d - 2 * r, nx = Math.max(1, Math.round(w)), nz = Math.max(1, Math.round(d)), cut = nx * nz > 12 ? [0, 0.14, 0.86, 1] : [0, 0.1, 0.36, 0.64, 0.9, 1]; let last = [];
  const xs = (i, n, L, T) => { const a = i ? -T / 2 + i * T / n : -L / 2, b = i < n - 1 ? -T / 2 + (i + 1) * T / n : L / 2; return [a, b]; };
  for (let j = 0; j < nz; j++) { const row = []; for (let i = 0; i < nx; i++) {
    const [x0, x1] = xs(i, nx, W, w), [z0, z1] = xs(j, nz, D, d); let c = Math.floor(hash(i, j, seed, 5) * st.patches.length);
    if (st.checks) c = (i + j) % 2; else for (let g = 0; g < 4 && (c === row[i - 1] || c === last[i]); g++) c = (c + 1) % st.patches.length;
    row.push(c); const mo = st.patches[c][0], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, id = c, u0 = (id % 3 + 0.5) * CELL, v0 = (id < 3 ? 1.5 : 0.5) * CELL, f = (t) => Math.pow(Math.max(0, 1 - Math.abs(2 * t - 1) ** 3), 0.6), turn = !st.checks && hash(i, j, 9) > 0.5 && mo !== 'daisy' && mo !== 'heart' && mo !== 'star';
    m.add(sheet(cut.map((t) => x0 + (x1 - x0) * t), cut.map((t) => z0 + (z1 - z0) * t), (x, z) => { const a = f((x - x0) / (x1 - x0)) * f((z - z0) / (z1 - z0)); return [h - 0.014 + 0.03 * a, 0.74 + 0.3 * Math.min(1, a * 2.2)]; }, (x, z) => (turn ? [u0 + z - cz, v0 + x - cx] : [u0 + x - cx, v0 - z + cz])), mat, { shade: 0.97 + hash(i, j, seed) * 0.08 });
  } last = row; }
}

// ---------------------------------------------------------------- the pile
function layers(h, pile) { // from the top down: y0 < y1 of every layer
  const o = []; let y = h - 0.05, i = 0; while (y > 0.001) { let [kind, t, col] = pile[i % pile.length]; if (i > 5 && t < 0.25 && hash(i, 77) > 0.45) { i++; continue; } if (i > 5 && t > 0.25) t = Math.min(0.49, t + 0.1 * hash(i, 3)); let y0 = y - t; if (y0 < 0.12) { y0 = y - t < -0.001 || y0 < 0.12 ? 0 : y0; } if (y - y0 > 0.499) y0 = y - 0.3; o.push({ kind, col, y0: Math.max(0, y0), y1: y, i }); y = Math.max(0, y0); i++; } return o;
}
const OUT = { board: -0.004, card: -0.034, cork: -0.012, felt: -0.002 };
function stack(m, w, h, d, st, L, seed, mat) {
  const r = Math.min(R0, w * 0.2, d * 0.2), P = outline(w, d, r, cornerCuts(r, 2)), core = -0.055;
  for (const l of L) { const t = l.y1 - l.y0, b = Math.min(0.045, t * 0.3), o = OUT[l.kind], base = STRIP[l.kind] * 0.5 + (0.5 - t) / 2, u0 = hash(l.i, seed, 3) * 4, bottom = l.y0 < 0.001, U = 4 * Math.max(1, Math.round(P.total / 0.5)) / 8 / P.total;
    m.add(wrap(P, () => [...(bottom ? [{ o: -r, y: 0, k: 0.6 }] : []), { o: bottom ? o - 0.03 : core, y: l.y0, k: 0.62 }, { o, y: l.y0 + b, k: 0.96 }, { o, y: l.y1 - b, k: 1 }, { o: core, y: l.y1, k: 0.78 }], { uv: (s, y) => [u0 + s * U, base + y - l.y0], cos: 0.6 }), mat, { tone: l.col });
  }
  // boards across the bottom, for blocks that float
  const n = Math.max(1, Math.round(d / 0.46)), W = w / 2 - r, D = d - 2 * r;
  for (let i = 0; i < n; i++) { const z0 = -D / 2 + i * D / n, z1 = z0 + D / n; m.add(sheet([-W, W], [z0, z0 + 0.02, z1 - 0.02, z1], (x, z) => [0, z > z0 + 0.01 && z < z1 - 0.01 ? 0.92 : 0.6], (x, z) => [x + i * 1.3, 0.02 + clamp(z - z0, 0, 0.46)], { down: true }), mat, { tone: i % 2 ? 0xe0a062 : 0xd39254 }); }
}
// finds: each about 0.16 m in radius, looking along +Z, half sunk in the pile
const FIND = {
  button: (add, r, c) => { add(lathe([[0, 0], [r, 0], [r, 0.05], [r * 0.78, 0.065], [r * 0.7, 0.04], [0, 0.04]], { seg: 14, fillet: 0.015, steps: 1 }), [0xff6f61, 0x5aa9ff, 0xffcf4a, 0xb48cf0][c % 4], 1); for (const s of [-1, 1]) add(ball(r * 0.17, 6, 4, 1, 1, 0.5), 0x5a3a52, 0, [s * r * 0.3, 0, 0.04]); add(tube([[-r * 0.3, 0, 0.045], [0, 0, 0.066], [r * 0.3, 0, 0.045]], 0.016, 0.012, { seg: 5, rings: 4, caps: false }), 0xfff6e4); },
  gear: (add, r, c) => { add(extrude(gearPts(r * 1.08, 7, r * 0.26), 0.09, { bevel: 0.018, round: 0.012, steps: 1, bseg: 1, holes: [Array.from({ length: 8 }, (_, i) => [Math.cos(-i / 8 * TAU) * r * 0.36, Math.sin(-i / 8 * TAU) * r * 0.36, 0])] }), c % 2 ? 0xffc93f : 0x9db8e4, 0, [0, 0, 0.015]); },
  shell: (add, r, c) => { const n = 5, o = [[-r * 0.28, -r * 0.8]]; for (let i = 0; i <= n * 2; i++) { const a = Math.PI * (1.02 - i / (n * 2) * 1.04), q = r * (i % 2 ? 1.12 : 0.98); o.push([Math.cos(a) * q, Math.sin(a) * q * 0.95 + r * 0.1]); } o.push([r * 0.28, -r * 0.8]); const g = extrude(o.reverse(), 0.08, { bevel: 0.03, round: 0.03, steps: 1, bseg: 1 }); add(g, [0xff9a84, 0xffc27a, 0xff8fb8][c % 3], 0, [0, 0, 0.02]); for (let i = 0; i < 4; i++) { const a = Math.PI * (0.2 + i * 0.2); add(tube([[Math.cos(a) * r * 0.12, -r * 0.5, 0.055], [Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85 + r * 0.06, 0.055]], (v) => 0.012 + v * 0.012, 0.016, { seg: 4, rings: 1, caps: false }), 0xfff8ee); } },
  star: (add, r, c) => add(warp(extrude(starPts(r * 1.15, r * 0.62), 0.1, { bevel: 0.035, round: 0.03, steps: 1, bseg: 1 }), (v) => { if (v.z > 0.04) v.z += 0.03 * Math.max(0, 1 - Math.hypot(v.x, v.y) / r); }), c % 2 ? 0xffd34a : 0xff9a7a, 0, [0, 0, 0.015]),
  heart: (add, r, c) => add(extrude(heartPts(r * 2.1, 18), 0.1, { bevel: 0.035, round: 0, bseg: 1 }), c % 2 ? 0xff6f8e : 0xffd34a, 0, [0, 0, 0.015]),
};
function finds(m, w, h, d, st, L, seed, mat) {
  const hang = 0.36 * clamp(h / 1.1, 0.25, 1); let count = 0; const all = [];
  faces(w, d, (at, len, k) => { const n = Math.max(1, Math.round(len / 2.4)); let got = 0;
    for (let i = 0; i < n; i++) { const wide = L.filter((l) => l.kind !== 'card' && l.y1 - l.y0 > 0.28 && (l.y0 + l.y1) / 2 + 0.16 < h - hang); if (!wide.length || len < 0.7) return;
      const want = Math.max(1, Math.round(wide.length / 3.4)); for (let j = 0; j < want; j++) { if (hash(k, i, j, seed, 1) > 0.5 && (got || k)) continue; const l = wide[Math.floor(hash(k, i, j, seed, 2) * wide.length)], r = Math.min(0.165, (l.y1 - l.y0) * 0.42), slot = len / n, room = Math.max(0, slot / 2 - 0.3);
        const x = -len / 2 + (i + 0.5) * slot + (hash(k, i, j, seed, 4) * 2 - 1) * room, q = at(x, (l.y0 + l.y1) / 2, OUT[l.kind]), c = Math.floor(hash(k, i, j, seed, 6) * 12), at0 = q.p; if (count > 13 || all.some((a) => Math.hypot(a[0] - at0[0], a[1] - at0[1], a[2] - at0[2]) < 1.1)) continue; all.push(at0); const tilt = (hash(k, i, seed, 7) - 0.5) * 0.9, kind = st.finds[(count++ + Math.floor(hash(k, i, j, 8) * 2) + seed + 2) % st.finds.length], e = new THREE.Euler(q.r[0], q.r[1], 0, 'YXZ'); got++;
        const put = (g, tone, flat, p = [0, 0, 0]) => { if (flat) g.rotateX(Math.PI / 2); g.translate(...p); g.rotateZ(tilt); m.add(g, mat, { p: q.p, r: [e.x, e.y, e.z], tone }); };
        const socket = new THREE.CircleGeometry(r * 1.22, 14); put(socket, tint(l.col, -0.22, -0.05), 0, [0, 0, 0.004]); FIND[kind](put, r, c); } } });
}
const size = (o = {}) => { const s = o.size || [2, 2, 3]; return s.map((x) => Math.max(0.4, x)); };

export default {
  id: 'vw_block', label: 'Side Block', family: 'Side view kit', size: [2, 2, 3],
  build(opts = {}) {
    const m = new Model(), [w, h, d] = size(opts), key = STYLE[opts.style] ? opts.style : 'grass', st = STYLE[key], seed = opts.seed ?? 1, kind = st.gloss ? 'gloss' : 'matte', o = st.gloss ? { kind, reflect: 0.06 } : {};
    const pile = M(0xffffff, { tex: pileTex(), emissive: 0x8a6048, glow: 0.27 }), L = layers(h, st.pile); stack(m, w, h, d, st, L, seed, pile);
    const { g, r } = hem(w, h, d, st, seed); m.add(g, M(0xffffff, { tex: hemTex(key, st), ...o })); quilt(m, w, h, d, r, st, seed, M(0xffffff, { tex: quiltTex(key, st), ...o }));
    finds(m, w, h, d, st, L, seed, M(0xffffff, { kind: 'gloss', reflect: 0.05 }));
    return m.done({ ao: 0 });
  },
  variants: [
    { label: 'Grass 2 x 2 x 3 m', opts: {} },
    ...Object.entries(STYLE).slice(1).map(([style, s]) => ({ label: s.label, opts: { style } })),
    { label: 'Small step 1 x 0.5 x 1 m', opts: { size: [1, 0.5, 1] } },
    { label: 'Long floor 12 x 1 x 3 m', opts: { size: [12, 1, 3], seed: 2 } },
    { label: 'Tall pillar 1.5 x 6 x 2 m', opts: { size: [1.5, 6, 2], seed: 3 } },
    { label: 'Big hill 9 x 5 x 6 m', opts: { size: [9, 5, 6], seed: 4 } },
  ],
  hitbox: (opts = {}) => { const [w, h, d] = size(opts); return [{ type: 'box', size: [w, h, d], note: 'solid ground' }]; },
  notes: 'Toy ground from a craft box: a patchwork quilt tucked over layers of wood, cork and corrugated card, with a stitched hem hanging down in scallops. Now and then a button, a cog or a shell is caught between the layers. Blocks side by side join into one longer quilt with their layers in line, and a bigger block gets more patches and layers, never stretched ones. It is solid; all fourteen surface styles are kept, each with its own cloth, hem and filling.',
};

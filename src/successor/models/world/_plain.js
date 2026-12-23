import { M, paint, softBlobs } from '../worldkit.js';
// Shared surfaces of the second round, so every piece looks like one game. Three finishes: shiny toy paint, broad boards, soft stone.
export const shine = (c, o) => M(c, { kind: 'gloss', reflect: 0.06, glow: 0.12, ...o }); // painted toy, plastic, ceramic, gold (0xffc824, reflect 0.1, glow 0.2)
export const plain = (c, o) => M(c, { glow: 0.1, ...o }); // cloth, rubber, earth, anything matt
export const GOLD = 0xffc824, STEEL = 0xc4cfe8, RED = 0xf0464f, BLUE = 0x4a6fd8, YELLOW = 0xffd23c, WHITE = 0xffffff, INK = 0x4a3b52, GRAPE = 0x9a63e0, GREEN = 0x5fd24a, SKY = 0x3f9bf0;
export const gold = () => shine(GOLD, { reflect: 0.1, glow: 0.2 }), steel = () => shine(STEEL, { reflect: 0.15 });
// Broad honey boards running along V, two to a metre: light rounded edge, dark seam, a few big soft grain strokes. turnUV() for lying boards.
export const boards = () => paint('boards2', 256, 512, [1, 2], (g, w, h) => {
  for (let i = 0; i < 2; i++) { const x = i * w / 2, q = g.createLinearGradient(x, 0, x + w / 2, 0); for (const [t, c] of [[0, '#8f5426'], [0.05, '#c98544'], [0.13, '#ffcf8c'], [0.3, '#f0b066'], [0.8, '#e6a259'], [0.94, '#c07a3c'], [1, '#8f5426']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, 0, w / 2 + 1, h); }
  grain(g, [[52, 60, 150, 6], [84, 300, 130, 5], [180, 180, 170, 6], [214, 400, 90, 5]]);
});
// The same honey wood without seams: posts, beams, rails, seats, frames.
export const timber = () => paint('timber2', 256, 512, [1, 2], (g, w, h) => { g.fillStyle = '#eeb06a'; g.fillRect(0, 0, w, h); grain(g, [[40, 40, 170, 7], [110, 250, 150, 6], [170, 90, 130, 6], [222, 330, 140, 7]]); });
function grain(g, list) { g.lineCap = 'round'; g.strokeStyle = 'rgba(176,104,46,0.5)'; for (const [x, y, l, k] of list) { g.lineWidth = k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 9, y + l / 2, x, y + l); g.stroke(); } }
export const boardMat = (c = WHITE) => M(c, { tex: boards(), glow: 0.18 }), woodMat = (c = WHITE) => M(c, { tex: timber(), glow: 0.16 }); // c tints the wood
// Soft stone: a few very large pale patches, nothing speckled.
export const stoneMat = (c = 0xc9c3d6) => M(c, { tex: paint('stone2', 128, 128, 2, (g, w, h) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 9, 22, 40, ['#c9c4d4', '#ffffff'], 0.4); }), glow: 0.1 });

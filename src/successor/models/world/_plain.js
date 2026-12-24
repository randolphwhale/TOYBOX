import { M, THREE, paint, softBlobs } from '../worldkit.js';
// Shared surfaces of the second round, so every piece looks like one game. Three finishes: shiny toy paint, broad boards, soft stone.
export const shine = (c, o) => M(c, { kind: 'gloss', reflect: 0.06, glow: 0.12, ...o }); // painted toy, plastic, ceramic, gold (0xffc824, reflect 0.1, glow 0.2)
export const plain = (c, o) => M(c, { glow: 0.1, ...o }); // cloth, rubber, earth, anything matt
export const GOLD = 0xffc824, STEEL = 0xc4cfe8, RED = 0xf0464f, BLUE = 0x4a6fd8, YELLOW = 0xffd23c, WHITE = 0xffffff, INK = 0x4a3b52, GRAPE = 0x9a63e0, GREEN = 0x5fd24a, SKY = 0x3f9bf0;
export const gold = () => shine(GOLD, { reflect: 0.1, glow: 0.2 }), steel = () => shine(STEEL, { reflect: 0.15 });
// Broad honey boards running along V, two to a metre: light rounded edge, dark seam, a few big soft grain strokes. turnUV() for lying boards.
const drawBoards = (g, w, h) => {
  for (let i = 0; i < 2; i++) { const x = i * w / 2, q = g.createLinearGradient(x, 0, x + w / 2, 0); for (const [t, c] of [[0, '#8f5426'], [0.05, '#c98544'], [0.13, '#ffcf8c'], [0.3, '#f0b066'], [0.8, '#e6a259'], [0.94, '#c07a3c'], [1, '#8f5426']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, 0, w / 2 + 1, h); }
  grain(g, [[52, 60, 150, 6], [84, 300, 130, 5], [180, 180, 170, 6], [214, 400, 90, 5]]);
};
export const boards = () => paint('boards2', 256, 512, [1, 2], drawBoards);
// Boards for a door: the grain is long, straight, thin and only a shade darker than the board, and each board has its own tone.
const drawDoor = (g, w, h) => {
  for (let i = 0; i < 2; i++) { const x = i * w / 2, q = g.createLinearGradient(x, 0, x + w / 2, 0); for (const [t, c] of [[0, '#a5662f'], [0.045, '#cf8f4d'], [0.1, '#f6c07c'], [0.24, i ? '#e6a660' : '#edb06a'], [0.86, i ? '#e0a05a' : '#e8a963'], [0.96, '#c98544'], [1, '#a5662f']]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(x, 0, w / 2 + 1, h); }
  for (const [x, y, l, k, a] of [[34, 0, 512, 9, 0.16], [66, 40, 330, 5, 0.22], [92, 250, 240, 7, 0.16], [160, 0, 512, 7, 0.15], [190, 180, 300, 9, 0.17], [222, 20, 260, 5, 0.2]]) {
    const q = g.createLinearGradient(0, y, 0, y + l), full = l >= h; for (const [t, o] of [[0, full ? a : 0], [0.3, a], [0.7, a], [1, full ? a : 0]]) q.addColorStop(t, `rgba(176,104,46,${o})`); g.fillStyle = q; g.fillRect(x - k / 2, y, k, l); }
};
// The same honey wood without seams: posts, beams, rails, seats, frames.
const drawTimber = (g, w, h) => { g.fillStyle = '#eeb06a'; g.fillRect(0, 0, w, h); grain(g, [[40, 40, 170, 7], [110, 250, 150, 6], [170, 90, 130, 6], [222, 330, 140, 7]]); };
export const timber = () => paint('timber2', 256, 512, [1, 2], drawTimber);
function grain(g, list) { g.lineCap = 'round'; g.strokeStyle = 'rgba(176,104,46,0.5)'; for (const [x, y, l, k] of list) { g.lineWidth = k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 9, y + l / 2, x, y + l); g.stroke(); } }
export const boardMat = (c = WHITE) => M(c, { tex: boards(), glow: 0.18 }), woodMat = (c = WHITE) => M(c, { tex: timber(), glow: 0.16 }); // c tints the wood
// Wood in a colour the maker picked. One pale copy of each texture serves every colour, which is baked into the vertices.
//   const w = woodIn('boards' | 'timber', '#rrggbb' or nothing for honey);  m.add(geo, w.mat, { tone: w.tone })
export const HONEY = { boards: '#d9954f', door: '#d9954f', timber: '#eeb06a' };
const PALE = 0.8; // how bright the plain face of a board is in the pale copy, so its light edge has room to be lighter
const DRAW = { boards: drawBoards, door: drawDoor, timber: drawTimber };
const pale = (kind) => paint(kind + 'Pale', 256, 512, [1, 2], (g, w, h) => {
  DRAW[kind](g, w, h); const im = g.getImageData(0, 0, w, h), d = im.data, lum = (r, k, b) => r * 0.3 + k * 0.59 + b * 0.11, c = new THREE.Color(HONEY[kind]).getHex(), base = lum(c >> 16, (c >> 8) & 255, c & 255);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.min(255, lum(d[i], d[i + 1], d[i + 2]) / base * PALE * 255); g.putImageData(im, 0, 0);
});
export function woodIn(kind, picked) {
  if (!/^#[0-9a-f]{6}$/i.test(picked || '')) return { mat: kind === 'door' ? M(WHITE, { tex: paint('door', 256, 512, [1, 2], drawDoor), glow: 0.18 }) : kind === 'boards' ? boardMat() : woodMat() };
  return { mat: M(WHITE, { tex: pale(kind) }), tone: new THREE.Color(picked).multiplyScalar(1.15 / Math.pow(PALE, 2.2)) }; // 1.15 stands in for the honey wood's own glow
}
// Soft stone: a few very large pale patches, nothing speckled.
export const stoneMat = (c = 0xc9c3d6) => M(c, { tex: paint('stone2', 128, 128, 2, (g, w, h) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); softBlobs(g, w, h, 4, 9, 22, 40, ['#c9c4d4', '#ffffff'], 0.4); }), glow: 0.1 });

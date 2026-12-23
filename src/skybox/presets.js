// Base skyboxes: the arrangement a level gets when it has no pieces of its own (settings.skybox.pieces absent).
// Rows are [piece id, azimuth, distance, height, size, turn, colour, mirrored, drift]. Azimuth 0 = +Z, 90 = +X.
// Drawn from the back to the front: mountains, far hills, middle hills, near things, then clouds.
export const BASES = {
  grass: { label: 'Grass world', blurb: 'Green hills all around, mountains behind them and a castle far away.', floor: 1 },
  none: { label: 'Empty sky', blurb: 'Only the sky. Place every piece yourself.', floor: 0 },
};

const GRASS = [
  // far mountains, in three separate groups with open sky between them
  ['ridge', 232, 372, 0, 1.15, 0, 0], ['ridge', 262, 380, 0, 0.8, 8, 0, 1],
  ['ridge', 338, 378, 0, 0.95, 0, 0, 1], ['ridge', 74, 372, 0, 1.05, -6, 0], ['ridge', 112, 385, 0, 0.75, 0, 0, 1],
  // far hills, pale with distance
  ['hill', 8, 336, 0, 1.25, 0, 2], ['hill_tall', 27, 340, 0, 1.0, 40, 2], ['hill', 48, 330, 0, 1.1, 20, 2, 1], ['hill', 95, 338, 0, 1.3, 0, 2], ['hill_tall', 132, 338, 0, 1.1, 0, 2],
  ['hill', 150, 332, 0, 1.35, 12, 2, 1], ['hill', 183, 342, 0, 1.15, 0, 2], ['hill_tall', 218, 336, 0, 0.95, 90, 2], ['hill', 247, 330, 0, 1.2, -10, 2], ['hill', 282, 338, 0, 1.4, 0, 2, 1],
  ['hill_tall', 303, 332, 0, 1.15, 15, 2], ['hill', 322, 336, 0, 1.15, 0, 2],
  // the castle on its own hill, and a lone spire on the other side
  ['hill', 203, 300, 0, 0.95, 0, 0], ['castle', 203, 292, 22, 0.78, 0, 2], ['spire', 18, 296, 16, 0.85, -14, 0], ['hill', 18, 300, 0, 0.75, 30, 0, 1],
  // middle hills
  ['hill_tall', 172, 262, 0, 1.0, 0, 0], ['hill_tall', 163, 246, 0, 0.62, 60, 1], ['hill_steps', 226, 248, 0, 1.0, -8, 0], ['hill', 252, 256, 0, 0.95, 0, 1], ['hill_tall', 273, 250, 0, 0.85, 30, 0],
  ['hill_tall', 281, 236, 0, 0.5, 0, 1], ['hill', 312, 254, 0, 1.0, 0, 0, 1], ['hill_steps', 344, 250, 0, 0.8, 24, 0], ['hill_tall', 356, 262, 0, 0.92, 0, 1], ['hill', 40, 250, 0, 0.9, -12, 1],
  ['hill_tall', 63, 256, 0, 1.1, 0, 0], ['hill_tall', 72, 240, 0, 0.58, 20, 1], ['hill_steps', 104, 246, 0, 0.95, 0, 1, 1], ['hill', 126, 252, 0, 0.9, 10, 0], ['hill', 146, 258, 0, 0.8, 0, 1, 1],
  // near and low: seen when looking down past the level
  ['lake', 236, 158, 0, 0.95, 0, 0], ['windmill', 186, 176, 0, 0.95, 8, 0], ['grove', 178, 186, 0, 0.9, 0, 0], ['grove', 208, 138, 0, 0.6, 40, 1], ['grove', 262, 186, 0, 0.95, 0, 1], ['hill', 292, 172, 0, 0.42, 0, 0],
  ['grove', 304, 152, 0, 0.7, 20, 0], ['windmill', 330, 188, 0, 0.8, -6, 2], ['grove', 338, 194, 0, 0.8, 0, 1], ['hill', 6, 166, 0, 0.4, 0, 1, 1], ['grove', 24, 176, 0, 0.9, 0, 0], ['lake', 58, 172, 0, 0.8, 130, 0, 1],
  ['grove', 84, 150, 0, 0.65, 0, 1], ['grove', 96, 190, 0, 0.95, 70, 0], ['hill', 118, 168, 0, 0.45, 20, 0], ['grove', 140, 172, 0, 0.85, 0, 0], ['grove', 156, 132, 0, 0.55, 0, 1],
  // clouds: piles sitting on the horizon, small ones higher up
  ['cloud_bank', 214, 392, 44, 1.15, 0, 0], ['cloud_bank', 164, 390, 36, 1.0, 0, 0, 1], ['cloud_bank', 300, 392, 40, 1.2, 0, 0], ['cloud_bank', 2, 390, 38, 1.05, 0, 0, 1], ['cloud_bank', 52, 394, 46, 1.2, 0, 0], ['cloud_bank', 130, 392, 42, 0.85, 0, 0],
  ['cloud', 190, 300, 126, 1.15, 0, 0, 0, 1.2], ['cloud', 222, 270, 152, 0.8, 0, 0, 1, 1.6], ['cloud_curl', 176, 310, 164, 1.0, 0, 0, 0, 1.4], ['cloud', 256, 310, 134, 1.3, 0, 0, 0, 1.0], ['cloud_curl', 290, 300, 150, 0.9, 0, 0, 1, 1.3],
  ['cloud', 318, 280, 128, 0.9, 0, 0, 0, 1.5], ['cloud', 346, 306, 158, 1.2, 0, 0, 1, 1.1], ['cloud', 30, 290, 132, 1.0, 0, 0, 0, 1.4], ['cloud_curl', 66, 312, 156, 1.05, 0, 0, 0, 1.2], ['cloud', 98, 296, 130, 1.2, 0, 0, 1, 1.0],
  ['cloud', 124, 280, 160, 0.8, 0, 0, 0, 1.7], ['cloud', 150, 304, 122, 1.0, 0, 0, 0, 1.3],
];
const toPiece = ([k, a, d, y, s, r, c, f, m]) => { const o = { k, a, d, y, s }; if (r) o.r = (r + 360) % 360; if (c) o.c = c; if (f) o.f = 1; if (m) o.m = m; return o; };
const PIECES = { grass: GRASS.map(toPiece), none: [] };
export const basePieces = (base) => PIECES[base] || PIECES.grass;

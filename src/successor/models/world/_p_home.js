// Second round: calm wallpapers and floors for rooms. Same 60 ids and names as before, each a flat colour with at most one very simple pattern.
// finish(id) -> cached material painted at a fixed size in METRES (walls: u along, v up; floors: u = x, v = -z). finishInfo(id) -> { id, name, base, curtain }.
import { M, paint, css } from '../worldkit.js';
// [id, name, colour, pattern, pattern colour, cloth colour]
const LIST = [
  ['wall_cream', 'Cream Plain', 0xfff0cc, '', 0, 0xf0464f], ['wall_mint', 'Mint Plain', 0xbff0d0, '', 0, 0xff9a8a], ['wall_sky', 'Sky Plain', 0xbce2ff, '', 0, 0xffd23c],
  ['wall_blush', 'Blush Plain', 0xffd0d4, '', 0, 0x9a63e0], ['wall_lemon', 'Lemon Plain', 0xfff0a0, '', 0, 0x3f9bf0], ['wall_slate', 'Slate Plain', 0xa9b8d8, '', 0, 0xffd23c],
  ['wall_stripe', 'Candy Stripe', 0xfff4e4, 'stripe', 0xffbcc6, 0xf0464f], ['wall_gingham', 'Gingham', 0xffffff, 'check', 0xb4d8fa, 0x4a6fd8], ['wall_polka', 'Polka Dot', 0xfff0cc, 'dot', 0xffb070, 0xff8a3c],
  ['wall_brick', 'Red Brick', 0xe8876a, 'brick', 0xf8c4a4, 0xfff0cf], ['wall_timber', 'Half Timber', 0xfff0d0, 'post', 0xd89a5c, 0xf0464f], ['wall_tile', 'Kitchen Tile', 0xffffff, 'grid', 0xb8e0f4, 0x3f9bf0],
  ['wall_stone', 'Stone Wall', 0xd8d0de, 'brick', 0xbcb2c6, 0xf0464f], ['wall_clover', 'Daisy Paper', 0xc6ee9e, 'dot', 0xffffff, 0xff7f98], ['wall_bunk9', 'Hull Panels', 0xe0eaf6, 'grid', 0xb4c6e0, 0x4a6fd8],
  ['wall_ember', 'Castle Blocks', 0xb0a6c4, 'brick', 0x9288aa, 0xf0464f], ['wall_cabin', 'Ship Planks', 0xe6bc84, 'lap', 0xc8965c, 0x4a6fd8], ['wall_brass', 'Copper Pipes', 0xd88c64, 'stripe', 0xe8a67c, 0x3fa89a],
  ['wall_manor', 'Velvet Damask', 0x8a62ae, 'stripe', 0x9a74be, 0xffc824], ['wall_canopy', 'Bamboo Wall', 0xf0dc90, 'board', 0xd0b460, 0x5fd24a], ['wall_neon', 'Neon Grid', 0x44427a, 'grid', 0xff70cc, 0xff58c6],
  ['wall_club', 'Locker Stripes', 0x5a84d4, 'board', 0x4a70bc, 0xffc824], ['wall_nook', 'Biscuit Tiles', 0xffecc8, 'grid', 0xf0c080, 0xf0464f], ['wall_chalet', 'Log Cabin', 0xe8b070, 'lap', 0xc08448, 0xf0464f],
  ['wall_studio', 'Shoji Grid', 0xfffaf0, 'grid', 0xc49a78, 0xff8fb0], ['wall_suite', 'Glyph Sandstone', 0xf8dca4, 'brick', 0xe4be78, 0x3f9bf0], ['wall_tinytown', 'Skyline Print', 0xccebff, 'post', 0xa4cdf0, 0xff8a5c],
  ['wall_bigtop', 'Big Top Stripes', 0xfffaf0, 'wide', 0xf8707c, 0xffc824], ['wall_cadet', 'Cloud Paper', 0xa4d4ff, 'dot', 0xffffff, 0xffd23c], ['wall_star', 'Starry Night', 0x4c66b0, 'star', 0xffe070, 0xffc824],
  ['floor_pine', 'Pine Planks', 0xf6c078, 'board', 0xd89a50], ['floor_oak', 'Oak Planks', 0xe8ae6a, 'board', 0xc68644], ['floor_walnut', 'Walnut Planks', 0xb87c50, 'board', 0x986038],
  ['floor_white', 'Whitewash Planks', 0xfaf2e4, 'board', 0xdccfb8], ['floor_carpet_red', 'Red Carpet', 0xe85a5e, ''], ['floor_carpet_blue', 'Blue Carpet', 0x5f8ce8, ''],
  ['floor_carpet_green', 'Moss Carpet', 0x84c468, ''], ['floor_carpet_cream', 'Cream Carpet', 0xf8ead0, ''], ['floor_checker', 'Checker Tile', 0xffffff, 'check2', 0x6a80c0],
  ['floor_tile', 'Terracotta Tile', 0xf09c6c, 'grid2', 0xd47c4c], ['floor_stone', 'Flagstone', 0xd0c8d6, 'grid2', 0xb0a6ba], ['floor_weave', 'Woven Mat', 0xf0dc9c, 'check2', 0xe4cc84],
  ['floor_grass', 'Lawn', 0x7cd456, ''], ['floor_sand', 'Sand', 0xfce8b0, ''], ['floor_clover', 'Meadow Boards', 0xe4f0b8, 'board', 0xb4d48c], ['floor_bunk9', 'Deck Plating', 0xb4c6e0, 'grid2', 0x90a6c8],
  ['floor_ember', 'Great Hall Stone', 0xa49ab8, 'grid2', 0x867c9c], ['floor_cabin', 'Deck Boards', 0xd8a870, 'board', 0xb48248], ['floor_brass', 'Parlour Parquet', 0xd8955c, 'check2', 0xcc8850],
  ['floor_manor', 'Haunted Boards', 0x8468a0, 'board', 0x6a5086], ['floor_canopy', 'Leaf Litter', 0xa4c45c, 'dot', 0xe8b04c], ['floor_neon', 'Light-up Tiles', 0x44427a, 'grid2', 0x62ecff],
  ['floor_club', 'Court Floor', 0xf4c480, 'wide', 0xecb86e], ['floor_nook', 'Gingerbread Tile', 0xe8a868, 'grid2', 0xfff0d8], ['floor_chalet', 'Snowy Rug Boards', 0xf0cc98, 'board', 0xfffaf0],
  ['floor_studio', 'Tatami Weave', 0xe4e0a0, 'grid2', 0x84a868], ['floor_suite', 'Sun Mosaic', 0xf8dfa8, 'check2', 0xf8cc60], ['floor_tinytown', 'Road Map', 0x8c90ac, 'dash', 0xffffff], ['floor_bigtop', 'Sawdust Ring', 0xf6d8a0, ''],
  ['floor_cadet', 'Cloud Carpet', 0xb8dcff, 'dot', 0xffffff],
];
const BY = new Map(LIST.map((f) => [f[0], f])), pick = (id) => BY.get(id) || BY.get(String(id).startsWith('floor') ? 'floor_oak' : 'wall_cream');
export const WALL_IDS = LIST.map((f) => f[0]).filter((i) => i.startsWith('wall')), FLOOR_IDS = LIST.map((f) => f[0]).filter((i) => i.startsWith('floor'));
export const finishInfo = (id) => { const f = pick(id); return { id: f[0], name: f[1], base: f[2], curtain: f[5] || 0xf0464f }; };
export function finish(id) {
  const [key, , a, pat, b] = pick(id), o = { glow: key[0] === 'w' ? 0.2 : 0.12 }; if (!pat) return M(a, { ...o, tex: paint('p_plain', 8, 8, 1, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); }) });
  return M(0xffffff, { ...o, tex: paint('p_' + key, 128, 128, 2, (g, w) => { g.fillStyle = css(a); g.fillRect(0, 0, w, w); g.fillStyle = css(b); DRAW[pat](g, (x, y, p, q) => g.fillRect(x * w, y * w, p * w, q * w), w); }) });
}
// one tile is 2 x 2 m; r(x, y, w, h) in shares of the tile
const dots = (at) => { for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) at(x, y); }, L = 0.03;
const DRAW = {
  stripe: (g, r) => { for (let i = 0; i < 4; i++) r(i / 4, 0, 1 / 8, 1); }, wide: (g, r) => r(0, 0, 0.5, 1), post: (g, r) => r(0.44, 0, 0.12, 1), dash: (g, r) => r(0.46, 0.2, 0.08, 0.6),
  board: (g, r) => { for (let i = 0; i < 4; i++) r(i / 4, 0, L, 1); }, lap: (g, r) => { for (let i = 0; i < 4; i++) r(0, i / 4, 1, L); },
  grid: (g, r) => { for (let i = 0; i < 4; i++) { r(i / 4, 0, L * 0.8, 1); r(0, i / 4, 1, L * 0.8); } }, grid2: (g, r) => { for (let i = 0; i < 2; i++) { r(i / 2, 0, L, 1); r(0, i / 2, 1, L); } },
  check: (g, r) => { for (let i = 0; i < 4; i++) for (let j = i % 2; j < 4; j += 2) r(i / 4, j / 4, 1 / 4, 1 / 4); }, check2: (g, r) => { r(0, 0, 0.5, 0.5); r(0.5, 0.5, 0.5, 0.5); },
  brick: (g, r) => { for (let j = 0; j < 4; j++) { r(0, j / 4, 1, L); for (let i = 0; i < 2; i++) r(i / 2 + (j % 2) / 4, j / 4, L, 1 / 4); } },
  dot: (g, r, w) => dots((x, y) => { g.beginPath(); g.arc(x * w, y * w, w * 0.075, 0, 7); g.fill(); }),
  star: (g, r, w) => dots((x, y) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = w * (i % 2 ? 0.055 : 0.1); g.lineTo(x * w + Math.cos(a) * q, y * w + Math.sin(a) * q); } g.fill(); }),
};

// W3-07 Home kit: 60 wall and floor finishes (30 wallpapers, 30 floors) drawn procedurally on canvas and tiled in WORLD metres
// (a 10 m room shows ten repeats of a 1 m pattern; nothing stretches with room size). Headless (no canvas) they fall back to
// flat toon colours. finishMat(id) -> cached material; FINISHES list; finishInfo(id).
import * as THREE from 'three';
import { mat } from '../../gfx/materials.js';

// [id, name, pattern, c1, c2, c3, metres per tile]
const W = [
  ['wall_cream', 'Cream Plain', 'plain', 0xf4ead4], ['wall_mint', 'Mint Plain', 'plain', 0xcfe8d4], ['wall_sky', 'Sky Plain', 'plain', 0xcfe2f2],
  ['wall_blush', 'Blush Plain', 'plain', 0xf2d4d8], ['wall_lemon', 'Lemon Plain', 'plain', 0xf4ecb8], ['wall_slate', 'Slate Plain', 'plain', 0x8a94a4],
  ['wall_stripe', 'Candy Stripe', 'stripe', 0xf8f0e4, 0xf0b8c0], ['wall_gingham', 'Gingham', 'gingham', 0xffffff, 0x9ac4e8], ['wall_polka', 'Polka Dot', 'polka', 0xfff4d8, 0xf0a060],
  ['wall_brick', 'Red Brick', 'brick', 0xb85a3a, 0xe8d8c0], ['wall_timber', 'Half Timber', 'timber', 0xf2ead8, 0x6a4a2a], ['wall_tile', 'Kitchen Tile', 'tile', 0xf8f8f8, 0xb8d8e8],
  ['wall_stone', 'Stone Wall', 'stone', 0xb8b0a4, 0x8a847a],
  ['wall_clover', 'Daisy Paper', 'daisy', 0xe8f4d8, 0xffffff, 0xffd23f], ['wall_bunk9', 'Hull Panels', 'panels', 0xd8e0ea, 0x8fa0b8, 0x5aa8ff], ['wall_ember', 'Castle Blocks', 'brick', 0x7a7480, 0x4a4450, 1.5],
  ['wall_cabin', 'Ship Planks', 'hplanks', 0xb89a78, 0x8a7258], ['wall_brass', 'Copper Pipes', 'pipes', 0x6a3a2a, 0xd8a040], ['wall_manor', 'Velvet Damask', 'damask', 0x4a2a5a, 0x7a4a9a],
  ['wall_canopy', 'Bamboo Wall', 'bamboo', 0xd8c078, 0xa89048], ['wall_neon', 'Neon Grid', 'grid', 0x1e1e2e, 0xff3fbf, 0x5af0ff], ['wall_club', 'Locker Stripes', 'hstripe', 0x2a4a8a, 0xffb020],
  ['wall_nook', 'Biscuit Tiles', 'biscuit', 0xf8e8d0, 0xd89a5a], ['wall_chalet', 'Log Cabin', 'logs', 0xc8945a, 0x8a5a32], ['wall_studio', 'Shoji Grid', 'shoji', 0xf8f4ec, 0x3a3a3a],
  ['wall_suite', 'Glyph Sandstone', 'glyph', 0xe8c890, 0xb08a4a], ['wall_tinytown', 'Skyline Print', 'skyline', 0xcfe8ff, 0x8a9ab0, 0xffd23f], ['wall_bigtop', 'Big Top Stripes', 'stripe', 0xffffff, 0xe83a5a, 0, 0.8],
  ['wall_cadet', 'Cloud Paper', 'clouds', 0xa8ccff, 0xffffff], ['wall_star', 'Starry Night', 'stars', 0x1a2a4a, 0xfff0b0],
];
const F = [
  ['floor_pine', 'Pine Planks', 'planks', 0xe8c890, 0xc8a060], ['floor_oak', 'Oak Planks', 'planks', 0xc8945a, 0x9a6a3e], ['floor_walnut', 'Walnut Planks', 'planks', 0x7a4a2a, 0x5a3420],
  ['floor_white', 'Whitewash Planks', 'planks', 0xf2ece0, 0xd8d0c0], ['floor_carpet_red', 'Red Carpet', 'carpet', 0xb83a3a, 0x9a2a2a], ['floor_carpet_blue', 'Blue Carpet', 'carpet', 0x3a5aa8, 0x2a4a8a],
  ['floor_carpet_green', 'Moss Carpet', 'carpet', 0x5a8a4a, 0x4a7a3a], ['floor_carpet_cream', 'Cream Carpet', 'carpet', 0xe8dcc8, 0xd8ccb8], ['floor_checker', 'Checker Tile', 'checker', 0xf8f8f8, 0x2a2a3a],
  ['floor_tile', 'Terracotta Tile', 'tile', 0xd8784a, 0xb85a3a], ['floor_stone', 'Flagstone', 'stone', 0xa8a49a, 0x7a766e], ['floor_weave', 'Woven Mat', 'weave', 0xd8c890, 0xb8a870],
  ['floor_grass', 'Lawn', 'grass', 0x6ab84a, 0x5aa83a], ['floor_sand', 'Sand', 'sand', 0xf2dca0, 0xe0c888],
  ['floor_clover', 'Meadow Boards', 'planks', 0xf3e6c8, 0x9fc77a], ['floor_bunk9', 'Deck Plating', 'plate', 0x8fa0b8, 0x6a7a90], ['floor_ember', 'Great Hall Stone', 'stone', 0x6a6470, 0x4a4450, 1.5],
  ['floor_cabin', 'Deck Boards', 'planks', 0xa8845a, 0x7a5a3a], ['floor_brass', 'Parlour Parquet', 'herring', 0x8a5a32, 0x6a3a22], ['floor_manor', 'Haunted Boards', 'planks', 0x3a2a3a, 0x2a1e2a],
  ['floor_canopy', 'Leaf Litter', 'leaves', 0x6a8a3a, 0xb88a3a], ['floor_neon', 'Light-up Tiles', 'grid', 0x1e1e2e, 0x5af0ff, 0xff3fbf], ['floor_club', 'Court Floor', 'court', 0xd8a868, 0xffffff],
  ['floor_nook', 'Gingerbread Tile', 'biscuit', 0xc8844a, 0xf8e8d0], ['floor_chalet', 'Snowy Rug Boards', 'planks', 0xd8b07a, 0xf2f2f2], ['floor_studio', 'Tatami Weave', 'tatami', 0xd8d098, 0x4a6a3a],
  ['floor_suite', 'Sun Mosaic', 'mosaic', 0xe8c890, 0x2a5ab8, 0xe8b840], ['floor_tinytown', 'Road Map', 'road', 0x5a5a6a, 0xffffff, 0x7ac85a], ['floor_bigtop', 'Sawdust Ring', 'sand', 0xe8c890, 0xc8a060],
  ['floor_cadet', 'Cloud Carpet', 'clouds', 0xe8f0ff, 0xffffff],
];
export const FINISHES = [
  ...W.map(([id, name, pat, c1, c2, c3, m]) => ({ id, name, kind: 'wall', pat, c: [c1, c2 ?? c1, c3 ?? c2 ?? c1], m: m || 1, price: 300 + (c2 ? 150 : 0) + (c3 ? 150 : 0) })),
  ...F.map(([id, name, pat, c1, c2, c3, m]) => ({ id, name, kind: 'floor', pat, c: [c1, c2 ?? c1, c3 ?? c2 ?? c1], m: m || 1, price: 350 + (c3 ? 200 : 0) })),
];
const BY = new Map(FINISHES.map((f) => [f.id, f]));
export const finishInfo = (id) => BY.get(id) || null;
export const WALLS = FINISHES.filter((f) => f.kind === 'wall'), FLOORS = FINISHES.filter((f) => f.kind === 'floor');

const hasCanvas = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const css = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
function draw(g, f, S) {
  const [a, b, c] = f.c.map(css); const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  R(0, 0, S, S, a);
  const s = S;
  switch (f.pat) {
    case 'plain': for (let i = 0; i < 200; i++) { g.fillStyle = 'rgba(0,0,0,0.025)'; g.fillRect((i * 53) % s, (i * 97) % s, 3, 3); } break;
    case 'stripe': for (let i = 0; i < 4; i++) R(i * s / 4, 0, s / 8, s, b); break;
    case 'hstripe': for (let i = 0; i < 4; i++) R(0, i * s / 4, s, s / 10, b); break;
    case 'gingham': g.globalAlpha = 0.5; for (let i = 0; i < 4; i++) { R(i * s / 4, 0, s / 8, s, b); R(0, i * s / 4, s, s / 8, b); } g.globalAlpha = 1; break;
    case 'polka': g.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc((i + (j % 2) * 0.5) * s / 4 + s / 8, j * s / 4 + s / 8, s / 22, 0, 7); g.fill(); } break;
    case 'brick': case 'logs': { const rows = f.pat === 'logs' ? 4 : 6; for (let r = 0; r < rows; r++) { const off = r % 2 ? s / 4 : 0; R(0, r * s / rows, s, 3, b); for (let x = off; x < s + s / 2; x += s / 2) R(x % s, r * s / rows, 3, s / rows, b); if (f.pat === 'logs') { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, r * s / rows + 5, s, 5); } } break; }
    case 'timber': R(0, 0, 10, s, b); R(0, s - 10, s, 10, b); g.strokeStyle = b; g.lineWidth = 9; g.beginPath(); g.moveTo(0, s); g.lineTo(s / 2, 0); g.moveTo(s / 2, 0); g.lineTo(s, s); g.stroke(); break;
    case 'tile': case 'plate': for (let i = 0; i <= 4; i++) { R(i * s / 4 - 1, 0, 3, s, b); R(0, i * s / 4 - 1, s, 3, b); } if (f.pat === 'plate') { g.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(i * s / 4 + 8, j * s / 4 + 8, 2.5, 0, 7); g.fill(); } } break;
    case 'stone': g.fillStyle = b; for (let i = 0; i < 9; i++) { const x = (i % 3) * s / 3, y = Math.floor(i / 3) * s / 3; g.globalAlpha = 0.35 + (i % 3) * 0.15; g.fillRect(x + 4, y + 4, s / 3 - 8, s / 3 - 8); } g.globalAlpha = 1; break;
    case 'planks': case 'hplanks': { const n = 4; for (let i = 0; i < n; i++) { if (f.pat === 'planks') { R(i * s / n, 0, 3, s, b); R(i * s / n, ((i * 37) % 4) * s / 4, s / n, 3, b); } else { R(0, i * s / n, s, 3, b); R(((i * 37) % 4) * s / 4, i * s / n, 3, s / n, b); } } g.fillStyle = 'rgba(0,0,0,0.06)'; for (let i = 0; i < 30; i++) g.fillRect((i * 41) % s, (i * 67) % s, 12, 2); break; }
    case 'carpet': for (let i = 0; i < 600; i++) { g.fillStyle = i % 2 ? b : 'rgba(255,255,255,0.08)'; g.fillRect((i * 37) % s, (i * 71 + (i >> 3)) % s, 2, 2); } break;
    case 'checker': for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) R(i * s / 2, j * s / 2, s / 2, s / 2, b); break;
    case 'weave': case 'tatami': for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) R(i * s / 8, j * s / 8, s / 8, s / 8, f.pat === 'tatami' ? 'rgba(0,0,0,0.08)' : b); if (f.pat === 'tatami') { R(0, 0, s, 5, b); R(0, s / 2, s, 5, b); } break;
    case 'grass': for (let i = 0; i < 400; i++) { g.fillStyle = i % 3 ? b : 'rgba(255,255,255,0.15)'; g.fillRect((i * 37) % s, (i * 59) % s, 2, 6); } break;
    case 'sand': for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? b : 'rgba(255,255,255,0.2)'; g.fillRect((i * 43) % s, (i * 61) % s, 2, 2); } break;
    case 'daisy': for (let i = 0; i < 4; i++) { const x = ((i % 2) + 0.5) * s / 2 + (i > 1 ? s / 4 : 0), y = (Math.floor(i / 2) + 0.5) * s / 2; g.fillStyle = b; for (let p = 0; p < 6; p++) { g.beginPath(); g.arc(x + Math.cos(p) * 9, y + Math.sin(p) * 9, 6, 0, 7); g.fill(); } g.fillStyle = c; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } break;
    case 'panels': R(0, 0, s, 4, b); R(0, 0, 4, s, b); R(0, s / 2, s, 3, b); g.fillStyle = c; g.fillRect(s * 0.7, s * 0.2, s * 0.15, 6); g.fillStyle = b; for (const [x, y] of [[10, 10], [s - 12, 10], [10, s / 2 + 8], [s - 12, s / 2 + 8]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } break;
    case 'pipes': for (let i = 0; i < 3; i++) { R(i * s / 3 + s / 8, 0, 12, s, b); R(i * s / 3 + s / 8 - 3, s * 0.3, 18, 8, b); } break;
    case 'damask': g.fillStyle = b; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = i * s / 2 + s / 4, y = j * s / 2 + s / 4; g.beginPath(); g.moveTo(x, y - s / 6); g.lineTo(x + s / 9, y); g.lineTo(x, y + s / 6); g.lineTo(x - s / 9, y); g.closePath(); g.fill(); } break;
    case 'bamboo': for (let i = 0; i < 5; i++) { R(i * s / 5, 0, s / 5 - 4, s, i % 2 ? b : a); R(i * s / 5, ((i * 29) % 4) * s / 4 + 10, s / 5 - 4, 4, b); } break;
    case 'grid': for (let i = 0; i <= 4; i++) { R(i * s / 4 - 1, 0, 2, s, b); R(0, i * s / 4 - 1, s, 2, c); } break;
    case 'biscuit': for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = i * s / 2, y = j * s / 2; g.fillStyle = b; g.fillRect(x + 4, y + 4, s / 2 - 8, s / 2 - 8); g.fillStyle = a; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + 14 + (k % 2) * 30, y + 14 + Math.floor(k / 2) * 30, 3, 0, 7); g.fill(); } } break;
    case 'shoji': R(0, 0, s, 4, b); R(0, 0, 4, s, b); R(s / 2, 0, 3, s, b); for (let j = 1; j < 4; j++) R(0, j * s / 4, s, 2, b); break;
    case 'glyph': g.fillStyle = b; for (let i = 0; i < 9; i++) { const x = (i % 3) * s / 3 + 10, y = Math.floor(i / 3) * s / 3 + 10; if (i % 3 === 0) { g.beginPath(); g.arc(x + 10, y + 10, 8, 0, 7); g.fill(); } else if (i % 3 === 1) g.fillRect(x + 4, y, 6, 22); else { g.beginPath(); g.moveTo(x, y + 20); g.lineTo(x + 10, y); g.lineTo(x + 20, y + 20); g.fill(); } } break;
    case 'skyline': g.fillStyle = b; for (let i = 0; i < 6; i++) { const h = 30 + ((i * 47) % 50); g.fillRect(i * s / 6, s - h, s / 6 - 3, h); } g.fillStyle = c; for (let i = 0; i < 12; i++) g.fillRect(((i * 23) % s), s - 20 - ((i * 13) % 30), 3, 4); break;
    case 'clouds': g.fillStyle = b; for (const [x, y] of [[s * 0.25, s * 0.3], [s * 0.75, s * 0.75]]) for (const [dx, dy, r] of [[0, 0, 14], [14, 4, 11], [-14, 4, 11], [6, -8, 10]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } break;
    case 'stars': g.fillStyle = b; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc((i * 47) % s, (i * 83) % s, 1 + (i % 3), 0, 7); g.fill(); } break;
    case 'herring': g.fillStyle = b; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.save(); g.translate(i * s / 4 + s / 8, j * s / 4 + s / 8); g.rotate((i + j) % 2 ? 0.785 : -0.785); g.fillRect(-s / 7, -3, s / 3.5, 3); g.restore(); } break;
    case 'leaves': for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? b : 'rgba(80,120,40,0.7)'; g.beginPath(); g.ellipse((i * 37) % s, (i * 71) % s, 7, 3, i, 0, 7); g.fill(); } break;
    case 'court': R(0, s / 2 - 2, s, 4, b); g.strokeStyle = b; g.lineWidth = 4; g.beginPath(); g.arc(s / 2, s / 2, s / 5, 0, 7); g.stroke(); for (let i = 0; i < 6; i++) R(i * s / 6, 0, 1, s, 'rgba(0,0,0,0.08)'); break;
    case 'mosaic': for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) R(i * s / 8 + 1, j * s / 8 + 1, s / 8 - 2, s / 8 - 2, (i * 3 + j * 5) % 7 === 0 ? c : (i + j) % 3 === 0 ? b : a); break;
    case 'road': R(0, s * 0.35, s, s * 0.3, b === '#ffffff' ? '#3a3a42' : b); for (let x = 0; x < s; x += s / 4) R(x + 4, s / 2 - 2, s / 8, 4, b); R(0, 0, s, s * 0.3, c); R(0, s * 0.7, s, s * 0.3, c); break;
    default: break;
  }
}
const cache = new Map();
export function finishMat(id) {
  const f = finishInfo(id) || finishInfo(id && String(id).startsWith('floor') ? 'floor_oak' : 'wall_cream');
  if (cache.has(f.id)) return cache.get(f.id);
  let m;
  if (hasCanvas()) {
    const S = 128; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
    if (g) { draw(g, f, S); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; m = mat(0xffffff, { map: t }); }
  }
  if (!m) m = mat(f.c[0]);
  m.userData.metres = f.m; m.userData.finish = f.id;
  cache.set(f.id, m); return m;
}
// world-metre UVs for a plane-like box face: call on a geometry built at world size
export function metreUV(geo, metres = 1, axes = 'xz') {
  const p = geo.attributes.position, n = geo.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    let u, v; if (ny > 0.5) { u = x; v = z; } else if (nx > 0.5) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / metres; uv[i * 2 + 1] = v / metres;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
// a swatch canvas (data URL) for menus; '' headless
export function finishSwatch(id, size = 48) {
  const f = finishInfo(id); if (!f || !hasCanvas()) return '';
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'); if (!g) return '';
  const big = document.createElement('canvas'); big.width = big.height = 128; const bg = big.getContext('2d'); draw(bg, f, 128);
  g.drawImage(big, 0, 0, size, size); try { return cv.toDataURL(); } catch (e) { return ''; }
}

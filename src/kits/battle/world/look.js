// W3-05 battle world: shared look tables for the 16 pet types (UI chips, VFX colours, procedural pet features, arena dressing).
// Pure data + tiny helpers, no THREE. Type ids are the engine's lower-case ids (docs/design/battle.md section 4).
export const TYPE_IDS = ['bloom', 'ember', 'brine', 'spark', 'frost', 'gale', 'sand', 'gear', 'gloam', 'primal', 'grit', 'sugar', 'paper', 'titan', 'trick', 'astral'];
// base colour, light (belly / chip text bg), dark (outline / chip text), particle kind, sfx, glyph
export const TYPE_LOOK = {
  bloom: { label: 'Bloom', c: 0x5ccf5a, light: 0xd8f7c8, dark: 0x2f7a2c, fx: 'leaf', sfx: 'whoosh', glyph: '\u2740', sky: 0xc8f0b0 },
  ember: { label: 'Ember', c: 0xff7a2a, light: 0xffe0c0, dark: 0xa83a0a, fx: 'fire', sfx: 'fire', glyph: '\u2668', sky: 0xffc890 },
  brine: { label: 'Brine', c: 0x3d9bff, light: 0xcfe6ff, dark: 0x1a4f9a, fx: 'splash', sfx: 'splash', glyph: '\u224b', sky: 0xa8d4ff },
  spark: { label: 'Spark', c: 0xffd23f, light: 0xfff4c0, dark: 0x9a7a00, fx: 'lightning', sfx: 'shoot', glyph: '\u03df', sky: 0xfff0a0 },
  frost: { label: 'Frost', c: 0x8fe3ff, light: 0xe8faff, dark: 0x2a7a9a, fx: 'snowpuff', sfx: 'key', glyph: '\u2744', sky: 0xe0f6ff },
  gale: { label: 'Gale', c: 0x9fd6d0, light: 0xe8fbf8, dark: 0x3a7a72, fx: 'wind', sfx: 'whoosh', glyph: '\u224e', sky: 0xd8f4ff },
  sand: { label: 'Sand', c: 0xe0b86a, light: 0xf8ecd0, dark: 0x8a6a2a, fx: 'dust', sfx: 'crumble', glyph: '\u2234', sky: 0xf2dcae },
  gear: { label: 'Gear', c: 0xa3a9b6, light: 0xe6e9ef, dark: 0x4a505c, fx: 'debris', sfx: 'switch', glyph: '\u2699', sky: 0xd0d6e0 },
  gloam: { label: 'Gloam', c: 0x7a5ab8, light: 0xe2d8f6, dark: 0x3a2266, fx: 'smoke', sfx: 'whoosh', glyph: '\u263e', sky: 0x9a8ac8 },
  primal: { label: 'Primal', c: 0xb5653a, light: 0xf2dccc, dark: 0x6a3418, fx: 'debris', sfx: 'kick', glyph: '\u2620', sky: 0xe0b898 },
  grit: { label: 'Grit', c: 0xe0553d, light: 0xfcd8d0, dark: 0x8a2416, fx: 'star', sfx: 'kick', glyph: '\u270a', sky: 0xf8c0b0 },
  sugar: { label: 'Sugar', c: 0xff8fc8, light: 0xffe4f2, dark: 0xa83a78, fx: 'confetti', sfx: 'pop', glyph: '\u2665', sky: 0xffd0e8 },
  paper: { label: 'Paper', c: 0xefe4c8, light: 0xfffaf0, dark: 0x7a6a48, fx: 'confetti', sfx: 'whoosh', glyph: '\u2709', sky: 0xf6f0e0 },
  titan: { label: 'Titan', c: 0x8a7a6a, light: 0xe0d8cf, dark: 0x3a322a, fx: 'dust', sfx: 'pound', glyph: '\u25b2', sky: 0xc8bcb0 },
  trick: { label: 'Trick', c: 0xc25bff, light: 0xf2dcff, dark: 0x6a1aa8, fx: 'confetti', sfx: 'squeak', glyph: '\u2605', sky: 0xe0c0ff },
  astral: { label: 'Astral', c: 0x5a6aff, light: 0xdcdfff, dark: 0x1a2288, fx: 'sparkle', sfx: 'star', glyph: '\u2726', sky: 0xb0b8ff },
};
export const typeLook = (t) => TYPE_LOOK[String(t || '').toLowerCase()] || TYPE_LOOK.paper;
export const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
export const STATUS_LOOK = {
  singed: { label: 'Singed', short: 'SNG', c: 0xff6a2a }, chilled: { label: 'Chilled', short: 'CHL', c: 0x6ad6ff }, jolted: { label: 'Jolted', short: 'JLT', c: 0xf0c000 },
  dozing: { label: 'Dozing', short: 'ZZZ', c: 0x8a8aa8 }, blighted: { label: 'Blighted', short: 'BLT', c: 0x9a4ad0 }, dizzy: { label: 'Dizzy', short: 'DZY', c: 0xff8fc8 },
  rattled: { label: 'Rattled', short: 'RTL', c: 0xe0553d }, snared: { label: 'Snared', short: 'SNR', c: 0xb08a4a }, leeched: { label: 'Leeched', short: 'LCH', c: 0x5ccf5a },
  marked: { label: 'Marked', short: 'MRK', c: 0xc25bff },
};
export const statusLook = (s) => STATUS_LOOK[String(s || '').toLowerCase()] || { label: String(s || '?'), short: String(s || '?').slice(0, 3).toUpperCase(), c: 0x8a8fa8 };
export function statChange(old,next) {
  return Object.keys(next).filter(k=>old[k]!==next[k]).map(k=>
    (STAT_NAMES[k]||k)+' '+old[k]+' → '+next[k]).join(' · ') || 'No stat change';
}
export const STAT_NAMES = { hp: 'Heart', mgt: 'Might', grd: 'Guard', flr: 'Flair', wil: 'Will', zip: 'Zip', acc: 'Accuracy', eva: 'Evasion' };
export const CAT_LOOK = { S: { label: 'Strike', glyph: '\u2694' }, F: { label: 'Flair', glyph: '\u2738' }, U: { label: 'Support', glyph: '\u271a' } };
// small deterministic hash -> [0,1) stream (for procedural looks; never used for gameplay)
export function hashStr(s) { let h = 0x811c9dc5; s = String(s ?? ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
export function hashRand(seed) {
  let a = hashStr(seed) || 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// colour maths (0xRRGGBB): mix, lighten, hue shift (shimmer variants)
export function mix(a, b, k) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k);
}
export function hueShift(c, deg) {
  let r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  h = (h + deg / 360 + 1) % 1;
  const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  if (s === 0) { r = g = b = l; } else { const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3); }
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}
// arena dressing per surface (encounter zone `surface`, auto arena)
export const SURFACE_LOOK = {
  grass: { pad: 0x8fd46a, rim: 0x5aa83a, deco: 'flowers', sky: null },
  sand: { pad: 0xf0d6a0, rim: 0xc8a060, deco: 'rocks', sky: 'duststorm' },
  water: { pad: 0x8ac8f0, rim: 0x3d8bd0, deco: 'reeds', sky: null },
  cave: { pad: 0x9a8f88, rim: 0x5a524c, deco: 'crystals', sky: null },
  snow: { pad: 0xf2f8ff, rim: 0xb8d0e8, deco: 'ice', sky: 'whiteout' },
  sky: { pad: 0xf6fbff, rim: 0xc8dcf4, deco: 'clouds', sky: null },
};

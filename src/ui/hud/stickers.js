// W6-08 Sticker Book UI: procedural SVG sticker art, the book overlay (two-page spreads with a 3D page turn, colour tabs,
// an index page) and unlock toasts ("slap-on" stickers). Self-mounting under #ui (falls back to document.body); every export
// is a no-op without a DOM (node smoke tests).
// API:
//   stickerSVG(featOrPage, {locked, size}) -> svg markup string (also used for page emblems)
//   openStickerBook({page, ctx, onClose}) -> controller {next(), prev(), goto(i), close(), isOpen} (or null without a DOM).
//       Mouse: corner arrows, tabs, index rows, X. Keys (when opened from the editor; in play the lectern's npc panel drives it):
//       Left/Right/A/D/W/S/Q/R/PageUp/PageDown turn (shared MenuNav timing), Home index, Esc/E/Enter close.
//   closeStickerBook(), isStickerBookOpen()
//   showStickerToast(feat) — queued "New sticker!" slap-on card.
import { FEATS, PAGES, FR_ICON, getFeat, store } from '../../systems/stickers.js';
import { collection } from '../../core/Collection.js';
import { panelNav, manualKeys, domLoop, hintHTML, MENU_ACTIONS, menuCodes, registerPanelOpener } from './menunav.js';

const INK = '#2a2238';
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
const mix = (a, b, t) => { const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255; return ((ar + (br - ar) * t) << 16) | ((ag + (bg - ag) * t) << 8) | (ab + (bb - ab) * t); };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------------ die-cut shapes (100x100 box)
const poly = (pts) => 'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join(' L') + ' Z';
const starPts = (n, R, r, rot = -Math.PI / 2, cx = 50, cy = 50) => { const o = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r : R; o.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } return o; };
const SHAPES = {
  circle: 'M6 50 A44 44 0 1 0 94 50 A44 44 0 1 0 6 50 Z',
  star: poly(starPts(5, 48, 26)),
  burst: poly(starPts(14, 47, 39)),
  scallop: (() => { let d = ''; const n = 12; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, x = 50 + Math.cos(a) * 40, y = 50 + Math.sin(a) * 40; if (!i) { d += `M${f1(x)} ${f1(y)}`; continue; } const m = a - Math.PI / n; d += ` Q${f1(50 + Math.cos(m) * 54)} ${f1(50 + Math.sin(m) * 54)} ${f1(x)} ${f1(y)}`; } return d + ' Z'; })(),
  shield: 'M50 5 L89 17 V47 C89 72 71 88 50 96 C29 88 11 72 11 47 V17 Z',
  hex: poly(starPts(3, 47, 47, -Math.PI / 6)),
  heart: 'M50 92 C20 72 5 54 5 34 C5 18 17 7 31 7 C40 7 46 12 50 19 C54 12 60 7 69 7 C83 7 95 18 95 34 C95 54 80 72 50 92 Z',
  cloud: 'M27 80 C11 80 4 67 9 57 C2 47 10 31 25 33 C27 18 42 10 55 17 C65 6 84 12 84 29 C96 33 98 52 90 60 C96 73 85 84 72 80 Z',
  diamond: 'M50 4 L94 50 L50 96 L6 50 Z',
  ticket: 'M12 16 H88 V39 A11 11 0 0 0 88 61 V84 H12 V61 A11 11 0 0 0 12 39 Z',
};

// ------------------------------------------------------------------ icons (centred on 50,50, ~52 px)
const sw = `stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;
const P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${sw} ${x}/>`;
const Ci = (cx, cy, r, fill, x = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${sw} ${x}/>`;
const Rc = (x, y, w, h, rx, fill, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${sw} ${ex}/>`;
const L = (d, w = 3.2, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const HL = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>`;
const GOLD = '#ffd23f', W = '#fff';
const ICONS = {
  coin: (a) => Ci(50, 50, 21, GOLD) + `<circle cx="50" cy="50" r="14" fill="none" stroke="#e09a00" stroke-width="3"/>` + Rc(46, 40, 8, 20, 4, '#ffe680') + HL('M37 41 A15 15 0 0 1 45 33'),
  boot: (a) => P('M33 27 H52 V50 H63 C71 50 75 55 75 62 V67 H33 Z', a) + Rc(30, 66, 48, 8, 4, INK) + L('M38 38 H47 M38 45 H47') + HL('M37 31 V44'),
  foe: (a) => P('M28 70 C26 44 36 30 50 30 C64 30 74 44 72 70 Z', a) + P('M30 70 L33 76 L38 70 L43 76 L48 70 L53 76 L58 70 L63 76 L68 70', 'none') + L('M38 45 L45 52 M45 45 L38 52 M55 45 L62 52 M62 45 L55 52') + P('M44 60 Q50 65 56 60', 'none') + HL('M36 40 Q40 34 46 33'),
  crown: (a) => P('M27 66 L27 36 L39 49 L50 30 L61 49 L73 36 L73 66 Z', GOLD) + Rc(25, 63, 50, 9, 3, a) + Ci(50, 55, 4, '#ff4d6d') + Ci(37, 57, 3, '#4dd2ff') + Ci(63, 57, 3, '#52d06a') + Ci(27, 34, 3.5, W) + Ci(50, 28, 3.5, W) + Ci(73, 34, 3.5, W),
  star: (a) => P(poly(starPts(5, 24, 11, -Math.PI / 2, 50, 51)), GOLD) + `<circle cx="45" cy="50" r="2.4" fill="${INK}"/><circle cx="55" cy="50" r="2.4" fill="${INK}"/>` + L('M46 56 Q50 59 54 56', 2.4) + HL('M42 36 L46 30'),
  sword: (a) => `<g transform="rotate(45 50 50)">${P('M46 20 L50 14 L54 20 V58 H46 Z', '#e8f0ff')}${Rc(36, 57, 28, 6, 3, a)}${Rc(46.5, 63, 7, 13, 3, '#8a5a2e')}${Ci(50, 80, 4.5, GOLD)}${HL('M49 22 V52')}</g>`,
  swirl: (a) => L('M50 52 C50 48 56 48 56 52 C56 58 46 59 44 52 C41 43 54 39 61 45 C69 53 63 68 50 69 C35 70 28 57 31 46 C34 34 47 27 58 30', 5.5, INK) + L('M50 52 C50 48 56 48 56 52 C56 58 46 59 44 52 C41 43 54 39 61 45 C69 53 63 68 50 69 C35 70 28 57 31 46 C34 34 47 27 58 30', 2.6, W) + P(poly(starPts(4, 7, 2.5, 0, 70, 30)), GOLD) + P(poly(starPts(4, 5, 2, 0, 29, 70)), GOLD),
  wings: (a) => P('M48 46 C40 30 24 28 18 34 C26 36 28 40 24 44 C32 44 32 50 28 54 C36 54 42 56 48 52 Z', W) + P('M52 46 C60 30 76 28 82 34 C74 36 72 40 76 44 C68 44 68 50 72 54 C64 54 58 56 52 52 Z', W) + Ci(50, 50, 6, a),
  heart: (a) => P('M50 72 C34 61 25 52 25 42 C25 34 31 29 38 29 C43 29 47 32 50 36 C53 32 57 29 62 29 C69 29 75 34 75 42 C75 52 66 61 50 72 Z', '#ff5a7a') + HL('M33 38 Q34 33 39 33'),
  map: (a) => P('M26 32 L40 27 L60 33 L74 28 V68 L60 73 L40 67 L26 72 Z', '#f6e3b4') + L('M40 27 V67 M60 33 V73', 2.2) + `<path d="M31 62 Q38 50 46 54 T58 44" fill="none" stroke="#c0392b" stroke-width="2.6" stroke-dasharray="3 3.5" stroke-linecap="round"/>` + L('M61 39 L69 47 M69 39 L61 47', 3.6, '#c0392b'),
  anchor: (a) => Ci(50, 27, 5.5, 'none') + L('M50 33 V73 M41 40 H59', 4.5) + L('M30 56 C32 68 40 73 50 73 C60 73 68 68 70 56', 4.5) + P('M26 58 L30 52 L35 58 Z', INK) + P('M65 58 L70 52 L74 58 Z', INK),
  gear: (a) => { const o = []; for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2, r = i % 2 ? 17 : 24; o.push([50 + Math.cos(t - 0.12) * r, 50 + Math.sin(t - 0.12) * r], [50 + Math.cos(t + 0.12) * r, 50 + Math.sin(t + 0.12) * r]); } return P(poly(o), '#d9a53a') + Ci(50, 50, 7, a) + HL('M36 40 Q40 34 46 32'); },
  ghost: (a) => P('M30 72 V46 C30 33 39 26 50 26 C61 26 70 33 70 46 V72 L63 67 L57 73 L50 67 L43 73 L37 67 Z', W) + `<ellipse cx="43" cy="46" rx="3.4" ry="5" fill="${INK}"/><ellipse cx="57" cy="46" rx="3.4" ry="5" fill="${INK}"/>` + `<ellipse cx="50" cy="57" rx="3.6" ry="3" fill="${INK}"/>` + `<circle cx="37" cy="53" r="3" fill="#ff9ab0" opacity=".8"/><circle cx="63" cy="53" r="3" fill="#ff9ab0" opacity=".8"/>`,
  idol: (a) => Rc(33, 26, 34, 48, 10, GOLD) + Rc(38, 38, 9, 7, 2, INK) + Rc(53, 38, 9, 7, 2, INK) + Rc(41, 54, 18, 9, 3, '#e09a00') + L('M44 54 V63 M50 54 V63 M56 54 V63', 2) + L('M33 32 H67', 2.4) + HL('M38 30 V48'),
  footprint: (a) => P('M50 74 C38 74 37 62 41 55 L35 33 C34 29 39 27 41 31 L48 50 L49 27 C49 23 54 23 54 27 L54 50 L62 32 C64 28 69 30 68 34 L60 56 C64 63 62 74 50 74 Z', a) + HL('M45 66 Q46 60 50 58'),
  bolt: (a) => P('M56 22 L32 54 H48 L42 78 L68 44 H52 Z', GOLD) + HL('M52 30 L42 46'),
  ball: (a) => Ci(50, 50, 22, W) + P('M50 40 L59 46 L56 57 H44 L41 46 Z', INK) + L('M50 40 V29 M59 46 L70 42 M56 57 L63 67 M44 57 L37 67 M41 46 L30 42', 2.6),
  cupcake: (a) => P('M33 52 H67 L62 74 H38 Z', '#ffb3c7') + L('M42 54 L44 72 M50 54 V72 M58 54 L56 72', 2.2) + P('M30 52 C26 44 34 36 40 38 C42 30 58 30 60 38 C66 36 74 44 70 52 Z', '#fff4e0') + Ci(50, 30, 5, '#e0384f') + `<circle cx="40" cy="45" r="1.8" fill="#4dd2ff"/><circle cx="56" cy="43" r="1.8" fill="#52d06a"/><circle cx="62" cy="48" r="1.8" fill="#ffd23f"/>`,
  snowflake: (a) => { let s = ''; for (let i = 0; i < 6; i++) { const t = (i * Math.PI) / 3; s += `<g transform="rotate(${(t * 180) / Math.PI} 50 50)">${L('M50 50 V24 M50 32 L44 27 M50 32 L56 27 M50 41 L43 36 M50 41 L57 36', 7, INK)}${L('M50 50 V24 M50 32 L44 27 M50 32 L56 27 M50 41 L43 36 M50 41 L57 36', 3.4, W)}</g>`; } return s + Ci(50, 50, 4, W); },
  crane: (a) => P('M20 56 L44 50 L50 30 L58 50 L82 42 L64 60 L42 66 Z', W) + P('M44 50 L50 30 L58 50 L50 58 Z', a) + P('M64 60 L74 70 L66 70 Z', W) + L('M20 56 L32 52', 2.6),
  pyramid: (a) => Ci(64, 34, 10, '#ffb020') + P('M22 72 L50 30 L78 72 Z', '#f2d98d') + P('M50 30 L78 72 H54 Z', '#d9a53a') + L('M36 51 H64 M29 62 H71', 2),
  monster: (a) => P('M28 74 V46 C28 33 38 26 50 26 C62 26 72 33 72 46 V74 Z', a) + P('M36 28 L40 18 L45 27 M48 25 L52 14 L56 25 M58 27 L63 18 L65 30', GOLD) + Ci(41, 45, 6, W) + Ci(59, 45, 6, W) + `<circle cx="42" cy="46" r="2.8" fill="${INK}"/><circle cx="60" cy="46" r="2.8" fill="${INK}"/>` + P('M36 58 H64 V64 C64 68 36 68 36 64 Z', INK) + `<path d="M40 58 L43 62 L46 58 M54 58 L57 62 L60 58" fill="#fff"/>`,
  camera: (a) => Rc(24, 36, 52, 34, 7, a) + Rc(38, 29, 16, 9, 3, a) + Ci(50, 53, 12, W) + Ci(50, 53, 6, INK) + `<circle cx="47.5" cy="50.5" r="2" fill="#fff"/>` + Rc(64, 41, 7, 5, 2, GOLD),
  flag: (a) => L('M32 24 V78', 4.5) + P('M33 27 C44 22 50 34 60 30 C66 28 70 26 72 26 V50 C64 54 58 52 52 54 C44 57 40 50 33 52 Z', a) + Ci(32, 23, 3.5, GOLD),
  trophy: (a) => P('M36 26 H64 V42 C64 52 57 58 50 58 C43 58 36 52 36 42 Z', GOLD) + L('M36 32 C26 32 26 46 38 48 M64 32 C74 32 74 46 62 48', 3.6) + Rc(46, 57, 8, 9, 2, GOLD) + Rc(37, 66, 26, 8, 3, a) + HL('M41 31 V43'),
  eye: (a) => P('M22 50 C30 36 40 32 50 32 C60 32 70 36 78 50 C70 64 60 68 50 68 C40 68 30 64 22 50 Z', W) + Ci(50, 50, 11, a) + `<circle cx="50" cy="50" r="5.5" fill="${INK}"/><circle cx="46" cy="46" r="2.6" fill="#fff"/>`,
  key: (a) => Ci(36, 50, 11, GOLD) + `<circle cx="36" cy="50" r="4.5" fill="none" stroke="${INK}" stroke-width="3"/>` + P('M47 46 H78 V54 H74 V62 H67 V54 H62 V60 H56 V54 H47 Z', GOLD),
  moon: (a) => P('M58 24 C42 26 32 38 32 52 C32 66 44 77 58 76 C49 70 44 61 44 50 C44 39 50 29 58 24 Z', '#ffe680') + P(poly(starPts(5, 6, 2.6, -Math.PI / 2, 66, 40)), W) + P(poly(starPts(4, 4.5, 1.8, 0, 62, 62)), W),
  note: (a) => L('M38 66 V32 L66 26 V60', 4) + `<ellipse cx="33" cy="67" rx="7" ry="5.5" fill="${INK}" transform="rotate(-20 33 67)"/><ellipse cx="61" cy="61" rx="7" ry="5.5" fill="${INK}" transform="rotate(-20 61 61)"/>` + L('M38 38 L66 32', 4),
  cloudbolt: (a) => P('M54 54 L44 68 H52 L46 80 L62 62 H54 L60 54 Z', GOLD) + P('M30 54 C22 54 20 44 27 41 C27 32 37 29 42 34 C46 25 60 25 63 34 C72 32 78 40 74 47 C78 52 74 56 70 56 H30 Z', '#e6ecf5'),
  mountain: (a) => P('M18 74 L40 36 L52 54 L60 44 L82 74 Z', '#8d96a3') + P('M40 36 L48 50 L44 48 L40 52 L35 46 Z', W) + L('M60 44 V24', 2.6) + P('M60 25 L72 29 L60 33 Z', '#ff4d4d'),
  clock: (a) => Ci(50, 54, 21, W) + Rc(45, 25, 10, 6, 2, a) + L('M50 54 V42 M50 54 L58 59', 3.6) + L('M66 36 L70 32', 3.6),
  steps: (a) => `<g transform="rotate(-18 40 56)">${P('M34 46 C34 36 46 36 46 46 C46 56 42 62 40 62 C37 62 34 56 34 46 Z', a)}${Rc(35, 64, 10, 9, 4, a)}</g><g transform="rotate(14 62 42)">${P('M56 32 C56 22 68 22 68 32 C68 42 64 48 62 48 C59 48 56 42 56 32 Z', a)}${Rc(57, 50, 10, 9, 4, a)}</g>`,
  paw: (a) => P('M50 52 C40 52 32 60 34 67 C36 74 45 72 50 72 C55 72 64 74 66 67 C68 60 60 52 50 52 Z', a) + Ci(34, 44, 6, a) + Ci(44, 34, 6, a) + Ci(56, 34, 6, a) + Ci(66, 44, 6, a),
  horseshoe: (a) => L('M34 30 V48 C34 62 41 70 50 70 C59 70 66 62 66 48 V30', 13, INK) + L('M34 30 V48 C34 62 41 70 50 70 C59 70 66 62 66 48 V30', 7.5, '#c9ced8') + `<circle cx="34" cy="38" r="1.6" fill="${INK}"/><circle cx="66" cy="38" r="1.6" fill="${INK}"/><circle cx="37" cy="54" r="1.6" fill="${INK}"/><circle cx="63" cy="54" r="1.6" fill="${INK}"/>`,
  rocket: (a) => P('M44 70 L50 84 L56 70 Z', '#ff9a2e') + P('M50 16 C60 24 62 40 60 66 H40 C38 40 40 24 50 16 Z', W) + P('M40 52 L30 66 L40 66 Z M60 52 L70 66 L60 66 Z', a) + Ci(50, 40, 6, '#4dd2ff') + HL('M44 28 Q46 22 50 20'),
  bag: (a) => P('M34 44 C28 54 28 74 50 74 C72 74 72 54 66 44 Z', '#d9a066') + P('M38 44 L34 32 L42 36 L50 30 L58 36 L66 32 L62 44 Z', '#c98a4b') + L('M37 44 H63', 3.6) + Ci(50, 59, 7, GOLD),
  list: (a) => Rc(30, 26, 40, 50, 5, W) + Rc(42, 22, 16, 8, 3, a) + L('M37 42 L40 45 L45 39 M37 54 L40 57 L45 51 M37 66 L40 69 L45 63', 2.8, '#2ea84a') + L('M50 42 H62 M50 54 H62 M50 66 H60', 2.6),
  bandage: (a) => `<g transform="rotate(-35 50 50)">${Rc(22, 41, 56, 18, 9, '#ffd6a8')}${Rc(41, 41, 18, 18, 3, '#f2c08d')}<circle cx="46" cy="46" r="1.4" fill="${INK}"/><circle cx="54" cy="46" r="1.4" fill="${INK}"/><circle cx="46" cy="54" r="1.4" fill="${INK}"/><circle cx="54" cy="54" r="1.4" fill="${INK}"/></g>` + P(poly(starPts(4, 6, 2.4, 0, 72, 30)), GOLD),
  drop: (a) => Ci(50, 30, 9, '#ffd6a8') + P('M42 40 H58 L60 58 H40 Z', a) + L('M42 44 L32 34 M58 44 L68 34', 4) + L('M30 64 V76 M42 66 V80 M58 66 V80 M70 64 V76', 2.6),
  token: (a) => P(poly((() => { const o = []; for (let i = 0; i < 6; i++) { const t = (i * Math.PI) / 3; o.push([50 + Math.cos(t) * 23, 50 + Math.sin(t) * 23]); } return o; })()), a) + P(poly(starPts(5, 13, 6, -Math.PI / 2, 50, 51)), GOLD) + HL('M36 38 L42 32'),
  globe: (a) => Ci(50, 50, 22, '#4dd2ff') + P('M38 34 C44 36 46 44 40 48 C36 52 40 58 34 62 C30 56 28 44 38 34 Z M56 30 C64 32 68 40 62 44 C58 46 62 54 70 52 C70 62 62 70 54 70 C58 62 52 58 54 50 C56 42 50 38 56 30 Z', '#52d06a') + L('M28 50 H72', 2) + HL('M36 36 Q40 31 46 30'),
  flower: (a) => { let s = ''; for (let i = 0; i < 6; i++) { const t = (i * Math.PI) / 3; s += Ci(f1(50 + Math.cos(t) * 14), f1(50 + Math.sin(t) * 14), 9.5, '#ff8fb8'); } return s + Ci(50, 50, 9, GOLD) + `<circle cx="47" cy="49" r="1.6" fill="${INK}"/><circle cx="53" cy="49" r="1.6" fill="${INK}"/>`; },
  castle: (a) => P('M26 74 V40 H32 V35 H37 V40 H42 V35 H47 V44 H53 V35 H58 V40 H63 V35 H68 V40 H74 V74 Z', '#d8d2e8') + P('M44 74 V62 C44 56 56 56 56 62 V74 Z', a) + Rc(30, 48, 7, 9, 3, INK) + Rc(63, 48, 7, 9, 3, INK) + L('M50 35 V22', 2.6) + P('M50 23 L60 26 L50 30 Z', '#ff7a2a'),
};
export const ICON_IDS = Object.keys(ICONS);

let UID = 0;
// feat: {id, icon, shape, color, accent} or a page record ({icon, color, accent}); opts.locked draws the grey outline version
export function stickerSVG(feat, opts = {}) {
  const id = 'stk' + (++UID), locked = !!opts.locked, size = opts.size || 96;
  const base = feat?.color ?? 0x9b6bff, acc = feat?.accent ?? 0xffd23f;
  const shape = SHAPES[feat?.shape] || SHAPES.circle;
  const icon = (ICONS[feat?.icon] || ICONS.star)(hex(acc), hex(base));
  const h = hash(String(feat?.id || feat?.icon || 'x'));
  const light = hex(mix(base, 0xffffff, 0.45)), mid = hex(base), dark = hex(mix(base, 0x000000, 0.25));
  const pat = (() => {
    const k = h % 4, c = 'rgba(255,255,255,.2)';
    if (k === 0) { let s = ''; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s += `<path d="M50 50 L${f1(50 + Math.cos(a) * 80)} ${f1(50 + Math.sin(a) * 80)} L${f1(50 + Math.cos(a + 0.22) * 80)} ${f1(50 + Math.sin(a + 0.22) * 80)} Z" fill="${c}"/>`; } return s; }
    if (k === 1) { let s = ''; for (let y = 4; y < 100; y += 12) for (let x = (y / 12) % 2 ? 10 : 4; x < 100; x += 12) s += `<circle cx="${x}" cy="${y}" r="2.4" fill="${c}"/>`; return s; }
    if (k === 2) { let s = ''; for (let i = -100; i < 100; i += 14) s += `<path d="M${i} 0 L${i + 7} 0 L${i + 107} 100 L${i + 100} 100 Z" fill="${c}"/>`; return s; }
    return `<circle cx="50" cy="50" r="36" fill="none" stroke="${c}" stroke-width="5"/><circle cx="50" cy="50" r="24" fill="none" stroke="${c}" stroke-width="4"/>`;
  })();
  if (locked) {
    return `<svg class="stk-svg locked" width="${size}" height="${size}" viewBox="-8 -8 116 116" aria-hidden="true">
<path d="${shape}" fill="#efe8d8" stroke="#c9bfa8" stroke-width="3" stroke-dasharray="6 5" stroke-linejoin="round"/>
<g class="ic" opacity=".9">${icon}</g></svg>`;
  }
  return `<svg class="stk-svg" width="${size}" height="${size}" viewBox="-8 -8 116 116" aria-hidden="true"><defs>
<radialGradient id="${id}g" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="${light}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".4" stop-color="#fff" stop-opacity=".55"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="${id}c"><path d="${shape}"/></clipPath></defs>
<path d="${shape}" fill="rgba(40,20,10,.28)" stroke="rgba(40,20,10,.28)" stroke-width="11" stroke-linejoin="round" transform="translate(1.5 3.5)"/>
<path d="${shape}" fill="#fff" stroke="#fff" stroke-width="11" stroke-linejoin="round"/>
<path d="${shape}" fill="url(#${id}g)"/>
<g clip-path="url(#${id}c)">${pat}<circle cx="50" cy="50" r="30" fill="${hex(acc)}" opacity=".22"/></g>
<g class="ic">${icon}</g>
<rect class="shine" x="-20" y="-20" width="140" height="140" fill="url(#${id}s)" clip-path="url(#${id}c)"/>
</svg>`;
}

// ------------------------------------------------------------------ CSS
const CSS = `
.stkb{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(30,20,50,.55),rgba(10,8,20,.82));font-family:var(--font,system-ui,sans-serif);opacity:0;transition:opacity .25s;pointer-events:auto;user-select:none}
.stkb.on{opacity:1}
.stkb .book{position:relative;width:min(1040px,94vw);height:min(660px,86vh);perspective:2400px;transform:scale(.82) rotateX(8deg);transition:transform .45s cubic-bezier(.2,1.4,.4,1)}
.stkb.on .book{transform:scale(1) rotateX(0)}
.stkb .cover{position:absolute;inset:-14px -16px -18px -16px;border-radius:22px;background:linear-gradient(135deg,#7a3fd8,#4b2a9a);box-shadow:0 30px 60px rgba(0,0,0,.5),inset 0 0 0 4px rgba(255,255,255,.12),inset 0 -8px 0 rgba(0,0,0,.25)}
.stkb .cover::after{content:'';position:absolute;left:50%;top:0;bottom:0;width:30px;transform:translateX(-50%);background:linear-gradient(90deg,rgba(0,0,0,.25),rgba(255,255,255,.08),rgba(0,0,0,.25))}
.stkb .pg{position:absolute;top:0;bottom:0;width:50%;box-sizing:border-box;padding:28px 30px 44px;overflow:hidden;background:#fffaf0;background-image:radial-gradient(rgba(150,120,80,.08) 1px,transparent 1.2px);background-size:14px 14px}
.stkb .pg.l{left:0;border-radius:14px 4px 4px 14px;box-shadow:inset -26px 0 30px -18px rgba(90,60,30,.35)}
.stkb .pg.r{right:0;border-radius:4px 14px 14px 4px;box-shadow:inset 26px 0 30px -18px rgba(90,60,30,.35)}
.stkb .edge{position:absolute;top:6px;bottom:6px;width:8px;background:repeating-linear-gradient(90deg,#efe6d2 0 1px,#fffaf0 1px 3px)}
.stkb .edge.l{left:-7px;border-radius:6px 0 0 6px}.stkb .edge.r{right:-7px;border-radius:0 6px 6px 0}
.stkb .leaf{position:absolute;top:0;bottom:0;width:50%;transform-style:preserve-3d;z-index:5;transition:transform .62s cubic-bezier(.45,.05,.3,1)}
.stkb .leaf.fwd{left:50%;transform-origin:left center}.stkb .leaf.back{left:0;transform-origin:right center}
.stkb .leaf .pg{width:100%;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.stkb .leaf .pg.bk{transform:rotateY(180deg)}
.stkb .leaf.fwd .pg.fr{left:0}.stkb .leaf.fwd .pg.bk{left:0}
.stkb .leaf.back .pg.fr{right:0;left:auto}.stkb .leaf.back .pg.bk{right:0;left:auto}
.stkb .leaf .shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(0,0,0,.0),rgba(0,0,0,.18));opacity:0;transition:opacity .62s}
.stkb .leaf.turning .shade{opacity:1}
.stkb .hd{display:flex;align-items:center;gap:12px;margin-bottom:10px}
.stkb .hd .em{flex:none;width:62px;height:62px;filter:drop-shadow(0 3px 0 rgba(0,0,0,.12))}
.stkb .hd b{display:block;font-weight:900;font-size:clamp(18px,2.1vw,26px);color:#2a2238;line-height:1.05}
.stkb .hd i{display:block;font-style:normal;font-weight:700;font-size:12.5px;color:#7a6d5a;margin-top:3px;line-height:1.25}
.stkb .bar{height:12px;border-radius:9px;background:#eadfc8;overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.08);margin:2px 0 12px}
.stkb .bar i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,var(--c,#ff7a59),var(--a,#ffd23f));transition:width .5s}
.stkb .cnt{font-weight:900;font-size:12px;color:#7a6d5a;letter-spacing:.04em;text-transform:uppercase;display:flex;justify-content:space-between}
.stkb .grid{display:grid;gap:8px 10px;grid-template-columns:repeat(var(--cols,4),1fr)}
.stkb .cell{position:relative;text-align:center;padding:4px 2px 2px;border-radius:12px}
.stkb .cell .art{display:block;margin:0 auto;width:var(--sz,78px);height:var(--sz,78px);transform:rotate(var(--rot,0deg));transition:transform .2s}
.stkb .cell .art svg{width:100%;height:100%;display:block;filter:drop-shadow(0 2px 1px rgba(0,0,0,.12))}
.stkb .cell:not(.lk):hover .art{transform:rotate(0deg) scale(1.08)}
.stkb .cell .shine{transform:translateX(-60%);transition:transform .8s}
.stkb .cell:hover .shine,.stkb .cell.new .shine{transform:translateX(60%)}
.stkb .cell.new .art{animation:stkwig 1.2s ease-in-out 2}
.stkb .cell.new::after{content:'NEW';position:absolute;top:2px;right:6px;background:#ff4d6d;color:#fff;font-weight:900;font-size:10px;padding:2px 6px;border-radius:9px;box-shadow:0 2px 0 rgba(0,0,0,.2)}
.stkb .cell b{display:block;font-weight:900;font-size:12.5px;color:#2a2238;margin-top:3px;line-height:1.1}
.stkb .grid.gbig{gap:22px 14px;margin-top:14px}
.stkb .cell em{display:block;font-style:normal;font-weight:600;font-size:10.5px;color:#8a7c66;line-height:1.2;margin-top:2px;min-height:2.4em}
.stkb .cell.lk b{color:#a39782}
.stkb .lk .ic *{fill:#ddd3bf!important;stroke:#d2c7b0!important}
.stkb .cell .pr{height:5px;width:60%;margin:3px auto 0;border-radius:4px;background:#eadfc8;overflow:hidden}.stkb .cell .pr i{display:block;height:100%;background:#c9b48a}
.stkb .idx{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}
.stkb .row{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:10px;cursor:pointer}
.stkb .row:hover{background:rgba(0,0,0,.05)}
.stkb .row .mi{flex:none;width:34px;height:34px}.stkb .row .mi svg{width:100%;height:100%}
.stkb .row b{flex:1;font-weight:800;font-size:12.5px;color:#2a2238;line-height:1.1}
.stkb .row span{font-weight:900;font-size:11.5px;color:#7a6d5a}
.stkb .row .done{color:#2ea84a}
.stkb .title{font-weight:900;font-size:clamp(28px,3.6vw,46px);color:#2a2238;text-align:center;margin:8px 0 2px;letter-spacing:.01em;text-shadow:0 3px 0 #f3d36b}
.stkb .tsub{text-align:center;font-weight:800;color:#8a7c66;font-size:13px;margin-bottom:14px}
.stkb .endp{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;opacity:.75}
.stkb .endp b{font-weight:900;font-size:20px;color:#2a2238}.stkb .endp i{font-style:normal;font-weight:700;font-size:13px;color:#8a7c66;max-width:70%}
.stkb .pno{position:absolute;bottom:14px;left:0;right:0;text-align:center;font-weight:900;font-size:11px;color:#b5a78c;letter-spacing:.1em}
.stkb .nav{position:absolute;bottom:-4px;width:52px;height:52px;border-radius:50%;border:0;background:#ffd23f;color:#2a2238;font-size:24px;font-weight:900;cursor:pointer;box-shadow:0 4px 0 #c99a00;z-index:9;display:flex;align-items:center;justify-content:center}
.stkb .nav:hover{transform:translateY(-2px)}.stkb .nav:disabled{opacity:.35;cursor:default;transform:none}
.stkb .nav.p{left:-26px}.stkb .nav.n{right:-26px}
.stkb .x{position:absolute;top:-30px;right:-30px;width:44px;height:44px;border-radius:50%;border:0;background:#ff4d6d;color:#fff;font-size:22px;font-weight:900;cursor:pointer;box-shadow:0 4px 0 #b8283f;z-index:9}
.stkb .tabs{position:absolute;right:-44px;top:20px;bottom:20px;display:flex;flex-direction:column;gap:3px;z-index:1}
.stkb .tab{flex:1 1 0;min-height:0;max-height:34px;width:40px;border:0;border-radius:0 10px 10px 0;cursor:pointer;padding:0 0 0 12px;display:flex;align-items:center;box-shadow:inset 3px 0 0 rgba(0,0,0,.15);transition:width .15s}
.stkb .tab:hover,.stkb .tab.on{width:50px}
.stkb .tab svg{width:min(22px,2.6vh);height:min(22px,2.6vh)}
.stkb .hint{position:absolute;bottom:-46px;left:0;right:0;text-align:center;color:#fffc;font-weight:800;font-size:13px;text-shadow:0 2px 0 #0008}
@media (max-height:800px){.stkb .idx{gap:2px 12px}.stkb .row{padding:2px 6px}.stkb .row .mi{width:28px;height:28px}.stkb .title{font-size:clamp(26px,3.2vw,40px);margin-top:2px}.stkb .tsub{margin-bottom:8px}.stkb .pg{padding:22px 26px 40px}}
.stkb .hint kbd{background:#fff2;border-radius:5px;padding:1px 6px;font-family:inherit}
@keyframes stkwig{0%,100%{transform:rotate(var(--rot,0deg))}25%{transform:rotate(calc(var(--rot,0deg) - 8deg)) scale(1.1)}75%{transform:rotate(calc(var(--rot,0deg) + 8deg)) scale(1.1)}}
.stkt{position:fixed;right:18px;top:96px;z-index:70;display:flex;flex-direction:column;gap:10px;pointer-events:none;font-family:var(--font,system-ui,sans-serif)}
.stkt .t{display:flex;align-items:center;gap:10px;background:#fffaf0;border-radius:16px;padding:8px 16px 8px 8px;box-shadow:0 6px 0 rgba(0,0,0,.18),0 10px 30px rgba(0,0,0,.25);box-sizing:border-box;max-width:min(360px,calc(100vw - 36px));overflow-wrap:anywhere;animation:stkenter .38s cubic-bezier(.2,1.5,.4,1);transition:opacity .4s;border:3px solid #fff}
@keyframes stkenter{from{opacity:0;transform:translateY(-10px) scale(.96)}to{opacity:1;transform:none}}
.stkt .t.off{opacity:0}
@media(prefers-reduced-motion:reduce){.stkt .t,.stkt .t .art,.stkt .t .shine{animation:none!important}}
.stkt .t .art{width:66px;height:66px;flex:none;animation:stkslap .7s cubic-bezier(.2,1.6,.4,1) both}
.stkt .t .art svg{width:100%;height:100%}
.stkt .t .shine{animation:stkshine 1.4s .5s ease-out both}
.stkt .t small{display:block;font-weight:900;font-size:11px;letter-spacing:.12em;color:#ff4d6d;text-transform:uppercase}
.stkt .t b{display:block;font-weight:900;font-size:18px;color:#2a2238;line-height:1.1}
.stkt .t i{display:block;font-style:normal;font-weight:700;font-size:12px;color:#8a7c66}
@keyframes stkslap{0%{transform:scale(2.6) rotate(-40deg);opacity:0}60%{transform:scale(.9) rotate(6deg);opacity:1}100%{transform:scale(1) rotate(-4deg)}}
@keyframes stkshine{0%{transform:translateX(-70%)}100%{transform:translateX(70%)}}
`;
const doc = () => globalThis.document;
function ensureCss() { const d = doc(); if (!d?.head || d.getElementById('stk-style')) return; const s = d.createElement('style'); s.id = 'stk-style'; s.textContent = CSS; d.head.appendChild(s); }
const host = () => doc().getElementById('ui') || doc().body;
let audioCtx = null; // tiny local page-flip / pop sounds (the editor has no ctx.audio)
function chirp(kind, ctx) {
  try { if (ctx?.audio?.play) { ctx.audio.play(kind === 'flip' ? 'ui' : 'unlock', { pitch: kind === 'flip' ? 0.7 : 1.2, volume: 0.5 }); return; } } catch (e) {}
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    audioCtx ||= new AC(); const a = audioCtx, t = a.currentTime;
    if (kind === 'flip') {
      const len = 0.18, buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) { const k = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * k) * 0.35; }
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'bandpass'; f.frequency.value = 1800; s.buffer = buf; g.gain.value = 0.5; s.connect(f).connect(g).connect(a.destination); s.start(t);
    } else {
      for (const [i, fr] of [[0, 660], [1, 990], [2, 1320]]) { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = fr; g.gain.setValueAtTime(0, t + i * 0.07); g.gain.linearRampToValueAtTime(0.12, t + i * 0.07 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.25); o.connect(g).connect(a.destination); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.3); }
    }
  } catch (e) {}
}

// ------------------------------------------------------------------ page content
const BOOK_PAGES = () => [{ id: 'index', kind: 'index', label: 'Contents' }, ...PAGES];
const fmtProg = (f, cur, goal) => {
  if (f.stat === 'dist') return `${(cur / 1000).toFixed(1)} / ${goal / 1000} km`;
  if (f.stat === 'playSec') return `${Math.floor(cur / 60)} / ${goal / 60} min`;
  if (f.stat === 'maxAir10') return `${(cur / 10).toFixed(1)} / ${goal / 10} s`;
  if (f.stat === 'maxAlt') return `${Math.floor(cur)} / ${goal} m`;
  return goal > 1 ? `${cur} / ${goal}` : '';
};
function pageHTML(page, n, total) {
  const S = store();
  if (!page) return `<div class="endp">${stickerSVG({ id: 'end', icon: 'star', shape: 'burst', color: 0xffd23f, accent: 0xff7a59 }, { size: 120 })}<b>More worlds coming soon!</b><i>Keep exploring the toy box: every world hides new stickers.</i></div>`;
  if (page.kind === 'index') {
    const got = S.count(), all = S.total();
    const rows = PAGES.map((p, i) => { const pp = S.pageProgress(p); return `<div class="row" data-go="${i + 1}"><span class="mi">${stickerSVG({ id: p.id, icon: p.icon, shape: 'circle', color: p.color, accent: p.accent }, { size: 34 })}</span><b>${esc(p.label)}</b><span class="${pp.got === pp.total ? 'done' : ''}">${pp.got}/${pp.total}</span></div>`; }).join('');
    return `<div class="title">Sticker Book</div><div class="tsub">${got} of ${all} stickers collected</div>
<div class="bar" style="--c:#ff7a59;--a:#ffd23f"><i style="width:${((got / all) * 100).toFixed(1)}%"></i></div>
<div class="idx">${rows}</div><div class="pno">CONTENTS</div>`;
  }
  const pp = S.pageProgress(page), fr = page.kind === 'franchise';
  const feats = page.feats.map(getFeat).filter(Boolean);
  const big = feats.length <= 6, cols = big ? 3 : 4, sz = big ? 'min(124px,15vh)' : 'min(70px,8vh)';
  const cells = feats.map((f) => {
    const has = S.has(f.id), pr = S.progress(f), rot = ((hash(f.id) % 13) - 6) * 0.9;
    const prog = !has ? fmtProg(f, pr.cur, pr.goal) : '';
    return `<div class="cell ${has ? '' : 'lk'} ${has && S.isFresh(f.id) ? 'new' : ''}" style="--rot:${has ? rot.toFixed(1) : 0}deg" title="${esc(f.label)}: ${esc(f.desc)}">
<span class="art">${stickerSVG(f, { locked: !has })}</span>
<b>${esc(f.label)}</b><em>${esc(prog || f.desc)}</em>${!has && pr.goal > 1 ? `<div class="pr"><i style="width:${(pr.frac * 100).toFixed(0)}%"></i></div>` : ''}</div>`;
  }).join('');
  let extra = '';
  if (fr) {
    try { const t = collection().progress(page.fr); extra = `<span>Tokens ${t.tokens}${t.nextAt != null ? '/' + t.nextAt : ' (max)'}</span>`; } catch (e) {}
  }
  return `<div class="hd"><span class="em">${stickerSVG({ id: page.id + 'em', icon: page.icon, shape: fr ? 'scallop' : 'burst', color: page.color, accent: page.accent }, { size: 62 })}</span><div><b>${esc(page.label)}</b><i>${esc(page.sub || '')}</i></div></div>
<div class="cnt"><span>${pp.got} / ${pp.total} stickers</span>${extra}</div>
<div class="bar" style="--c:${page.css};--a:${page.cssAccent}"><i style="width:${((pp.got / Math.max(1, pp.total)) * 100).toFixed(1)}%"></i></div>
<div class="grid ${big ? 'gbig' : ''}" style="--cols:${cols};--sz:${sz}">${cells}</div><div class="pno">PAGE ${n} OF ${total}</div>`;
}

// ------------------------------------------------------------------ the book
let BOOK = null;
export const isStickerBookOpen = () => !!BOOK;
export function closeStickerBook() { BOOK?.close(); }
export function openStickerBook(opts = {}) {
  const d = doc(); if (!d?.createElement) return null;
  if (BOOK) { if (opts.page != null) BOOK.goto(opts.page); return BOOK; }
  ensureCss();
  const pages = BOOK_PAGES(), total = pages.length, spreads = Math.ceil(total / 2);
  const ctx = opts.ctx || null;
  let sp = 0;
  if (typeof opts.page === 'string') { const i = pages.findIndex((p) => p.id === opts.page || p.fr === opts.page); if (i >= 0) sp = Math.floor(i / 2); }
  else if (Number.isFinite(opts.page)) sp = Math.max(0, Math.min(spreads - 1, Math.floor(opts.page / 2)));
  const el = d.createElement('div'); el.className = 'stkb';
  el.innerHTML = `<div class="book"><div class="cover"></div><div class="tabs"></div><div class="edge l"></div><div class="edge r"></div>
<div class="pg l"></div><div class="pg r"></div>
<button class="nav p" aria-label="Previous page">&#8249;</button><button class="nav n" aria-label="Next page">&#8250;</button><button class="x" aria-label="Close">&#10005;</button>
<div class="hint">${opts.ctx ? hintHTML([[['left', 'right'], 'turn pages'], ['#1-9', 'jump'], ['confirm', 'close']]) : hintHTML([[['left', 'right'], 'turn pages'], ['back', 'close']])}</div></div>`;
  const book = el.querySelector('.book'), L = el.querySelector('.pg.l'), R = el.querySelector('.pg.r'), tabs = el.querySelector('.tabs');
  const bp = el.querySelector('.nav.p'), bn = el.querySelector('.nav.n');
  tabs.innerHTML = PAGES.map((p, i) => `<button class="tab" data-go="${i + 1}" title="${esc(p.label)}" style="background:${p.css}">${stickerSVG({ id: 't' + p.id, icon: p.icon, shape: 'circle', color: p.color, accent: p.accent }, { size: 22 })}</button>`).join('');
  const render = () => {
    L.innerHTML = pageHTML(pages[sp * 2], sp * 2, total - 1); R.innerHTML = pageHTML(pages[sp * 2 + 1], sp * 2 + 1, total - 1);
    bp.disabled = sp <= 0; bn.disabled = sp >= spreads - 1;
    tabs.querySelectorAll('.tab').forEach((t) => { const g = +t.dataset.go; t.classList.toggle('on', Math.floor(g / 2) === sp); });
  };
  let busy = false;
  const turn = (to) => {
    to = Math.max(0, Math.min(spreads - 1, to)); if (to === sp || busy) return;
    const fwd = to > sp; busy = true; chirp('flip', ctx);
    const leaf = d.createElement('div'); leaf.className = 'leaf ' + (fwd ? 'fwd' : 'back');
    const front = fwd ? pages[sp * 2 + 1] : pages[sp * 2], back = fwd ? pages[to * 2] : pages[to * 2 + 1];
    leaf.innerHTML = `<div class="pg ${fwd ? 'r' : 'l'} fr">${pageHTML(front, fwd ? sp * 2 + 1 : sp * 2, total - 1)}</div><div class="pg ${fwd ? 'l' : 'r'} bk">${pageHTML(back, fwd ? to * 2 : to * 2 + 1, total - 1)}</div><div class="shade"></div>`;
    // the page under the leaf shows the destination; the other side keeps the old page until the leaf lands
    if (fwd) R.innerHTML = pageHTML(pages[to * 2 + 1], to * 2 + 1, total - 1); else L.innerHTML = pageHTML(pages[to * 2], to * 2, total - 1);
    book.appendChild(leaf);
    void leaf.offsetWidth; leaf.classList.add('turning'); leaf.style.transform = `rotateY(${fwd ? -180 : 180}deg)`;
    const done = () => { if (!leaf.parentNode) return; leaf.remove(); sp = to; render(); busy = false; };
    leaf.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform') done(); });
    setTimeout(done, 900);
  };
  const onClick = (e) => {
    const t = e.target;
    if (t.closest?.('.x')) return api.close();
    if (t.closest?.('.nav.p')) return api.prev();
    if (t.closest?.('.nav.n')) return api.next();
    const g = t.closest?.('[data-go]'); if (g) return api.goto(+g.dataset.go);
    if (t === el) api.close();
  };
  // V1-12: in play the npc panel feeds us through the shared MenuNav (A/D, W/S, Q/R, 1-9, E / Enter / Space / Esc). In the editor the
  // book runs its own MenuNav (manual key state fed here, ticked by domLoop): tap = one page, hold = 320 ms then a page every 110 ms
  // (the flip animation sets the real pace). F2: either way the book is a modal of src/input/uiStack.js (the npc hub's panel in play,
  // this panelNav in the editor): the stack frees the pointer, routes Esc to it (never to the pause menu) and restores the pointer.
  let navMoves = 0;
  const mk = opts.ctx ? null : manualKeys(), mnav = mk ? panelNav({ keys: mk, id: 'stickerBook', el }) : null;
  const navLoop = mnav ? domLoop((dt) => {
    const k = mnav.update(dt); if (!k.any) return;
    if (k.back || k.confirm) { api.close(); return; }
    if (k.dx > 0 || k.dy > 0 || k.tabNext) { navMoves++; api.next(); } else if (k.dx < 0 || k.dy < 0 || k.tabPrev) { navMoves++; api.prev(); }
  }) : null;
  mnav?.open();
  if (navLoop) navLoop.rec.info = () => ({ index: sp, n: spreads, moves: navMoves, label: 'spread ' + sp });
  const NAVK = new Set(MENU_ACTIONS.flatMap((a) => menuCodes(a)));
  const onKey = (e) => {
    if (opts.ctx) return; // in play the npc hub's MenuNav reads the keys
    if (e.code === 'Home') { api.goto(0); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!NAVK.has(e.code)) return;
    if (!e.repeat) mk.set(e.code, true);
    e.preventDefault(); e.stopImmediatePropagation();
  };
  const onKeyUp = (e) => { if (mk && NAVK.has(e.code)) mk.set(e.code, false); };
  el.addEventListener('click', onClick);
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);
  // P3: a book opened in play never outlives its play session (restart, exit, level travel)
  let watch = 0; const born = Date.now();
  if (opts.ctx) {
    watch = setInterval(() => {
      const app = globalThis.app, hub = ctx?._npcHub;
      const gone = (app && (app.mode !== 'play' || !app.world || app.world.ctx !== ctx)) || (Date.now() - born > 600 && hub && hub.panel?.kind !== 'stickers');
      if (gone) api.close();
    }, 250);
  }
  const onWheel = (e) => { if (Math.abs(e.deltaY) > 20) { e.deltaY > 0 ? api.next() : api.prev(); } };
  el.addEventListener('wheel', onWheel, { passive: true });
  const api = {
    get isOpen() { return BOOK === api; },
    get spread() { return sp; },
    next() { turn(sp + 1); }, prev() { turn(sp - 1); },
    goto(i) { turn(Math.floor((+i || 0) / 2)); },
    close() {
      if (BOOK !== api) return; BOOK = null;
      removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true); el.classList.remove('on');
      try { navLoop?.stop(); mnav?.dispose(); } catch (e) {}
      if (watch) { clearInterval(watch); watch = 0; }
      chirp('flip', ctx); store().clearFresh();
      setTimeout(() => el.remove(), 260);
      try { opts.onClose?.(); } catch (e) { console.error(e); }
    },
  };
  BOOK = api;
  render(); (opts.ctx ? host() : d.body).appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  chirp('flip', ctx);
  return api;
}

// ------------------------------------------------------------------ unlock toasts
let TOASTS = null; const queue = []; let showing = 0;
export function showStickerToast(feat, ctx = null) {
  const d = doc(); if (!d?.createElement || !feat) return;
  ensureCss();
  if (!TOASTS || !TOASTS.isConnected) { TOASTS = d.createElement('div'); TOASTS.className = 'stkt'; host().appendChild(TOASTS); }
  if (TOASTS.parentNode !== host()) host().appendChild(TOASTS);
  queue.push({ feat, ctx }); pump();
}
function pump() {
  if (showing >= 3 || !queue.length) return;
  const { feat, ctx } = queue.shift(); showing++;
  const d = doc(), page = PAGES.find((p) => p.id === feat.page);
  const t = d.createElement('div'); t.className = 't';
  t.innerHTML = `<span class="art">${stickerSVG(feat)}</span><div><small>New sticker!</small><b>${esc(feat.label)}</b><i>${esc(page?.label || '')} &middot; ${store().count()}/${store().total()}</i></div>`;
  TOASTS.appendChild(t); chirp('pop', ctx);

  setTimeout(() => { t.classList.add('off'); setTimeout(() => { t.remove(); showing--; pump(); }, 420); }, 3400);
  setTimeout(pump, 650); // stagger several unlocks
}
export const _all = { FEATS, PAGES, FR_ICON };
registerPanelOpener('stickerBook', openStickerBook); // V1-12: dev/qa/menu.nav.mjs opens it in the browser

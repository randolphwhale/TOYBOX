// TOYBOX lettering: the game's own rounded alphabet, drawn as strokes so that it can be made bold, outlined or enlarged without an
// outside font. One unit is one picture pixel at size 1. Capitals and digits are 14 high (y 0 to 14), small letters start at y 4, tails
// reach y 18. The strokes are laid out for a weight of 3 with their centre lines on half
// pixels; finish.js makes them thinner (2) and moves them half a pixel, so the stems stay crisp in the Handheld picture.
//   textWidth(str, o)                 width in units; o = { size = 1, gap = 0 }
//   drawText(g, str, x, y, o)         y is the top of the capitals. o = { size, gap, weight = 3, color, outline, outlineWidth, align }
//   wrapText, fitText(str, width, o)  lines that fit; one line cut to fit
// Accented letters are put together from the letter and its accent. Anything else a maker types (emoji, other scripts) falls back to the
// system's type at the same size, so no text is ever lost.
import { LETTERS as FINE } from './finish.js';
const R = '3 3.5 0 1 0', bowl = (x) => `M${x + 6} 9A${R} ${x} 9A${R} ${x + 6} 9`; // the round of a b d g p q
// letter: [width of the drawn letter, path]
const G = {
  a: [9, bowl(1.5) + 'M7.5 5.5V12.5'], b: [9, bowl(1.5) + 'M1.5 1.5V12.5'], c: [8, 'M6.9 6.4A3.3 3.5 0 1 0 6.9 11.6'], d: [9, bowl(1.5) + 'M7.5 1.5V12.5'],
  e: [9, 'M1.9 9.5L7.5 8.7A3.05 3.5 0 1 0 6.9 11.8'], f: [7, 'M6 1.7A2.6 2.6 0 0 0 3 4.3V12.5M1.2 6H5.8'], g: [9, bowl(1.5) + 'M7.5 5.5V13.2A3 3.3 0 0 1 2 15.4'],
  h: [9, 'M1.5 1.5V12.5M1.5 8.5A3 3 0 0 1 7.5 8.5V12.5'], i: [3, 'M1.5 5.5V12.5M1.5 1.4V1.5'], j: [5, 'M3.5 5.5V13.8A2.5 2.7 0 0 1 1 16.4M3.5 1.4V1.5'],
  k: [9, 'M1.5 1.5V12.5M7 5.5L2.2 9.3M4 8.3L7.5 12.5'], l: [5, 'M1.5 1.5V10.3A2.1 2.1 0 0 0 3.7 12.5'],
  m: [13, 'M1.5 5.5V12.5M1.5 8A2.5 2.5 0 0 1 6.5 8V12.5M6.5 8A2.5 2.5 0 0 1 11.5 8V12.5'], n: [9, 'M1.5 5.5V12.5M1.5 8.5A3 3 0 0 1 7.5 8.5V12.5'],
  o: [9, bowl(1.5)], p: [9, bowl(1.5) + 'M1.5 5.5V16.5'], q: [9, bowl(1.5) + 'M7.5 5.5V16.5'], r: [7, 'M1.5 5.5V12.5M1.5 8.9A3.4 3.4 0 0 1 5.6 5.6'],
  s: [8, 'M6.4 6.3C5 5.1 1.6 5.2 1.6 7.2C1.6 9.3 6.5 8.7 6.5 10.8C6.5 13 2.8 12.8 1.5 11.6'], t: [7, 'M3 2.4V10.2A2.2 2.2 0 0 0 5.7 12.4M1.3 5.6H5.6'],
  u: [9, 'M1.5 5.5V9.5A3 3 0 0 0 7.5 9.5M7.5 5.5V12.5'], v: [9, 'M1.5 5.5L4.5 12.3L7.5 5.5'], w: [13, 'M1.5 5.5L4 12.3L6.5 6.6L9 12.3L11.5 5.5'],
  x: [9, 'M1.6 5.5L7.4 12.5M7.4 5.5L1.6 12.5'], y: [9, 'M1.5 5.5L4.6 12M7.6 5.5L4.4 13.4C3.8 15.2 3 16.4 1.4 16.4'], z: [8, 'M1.6 5.5H6.4L1.6 12.5H6.5'],
  A: [11, 'M1.5 12.5L5.5 1.5L9.5 12.5M2.9 9H8.1'], B: [10, 'M1.5 1.5V12.5M1.5 1.5H5A2.6 2.6 0 0 1 5 6.7H1.5M5 6.7H5.6A2.9 2.9 0 0 1 5.6 12.5H1.5'], C: [11, 'M9.2 3.4A5 5.5 0 1 0 9.2 10.6'],
  D: [11, 'M1.5 1.5V12.5H4A5.5 5.5 0 0 0 4 1.5Z'], E: [9, 'M7.3 1.5H1.5V12.5H7.4M1.5 6.8H6.4'], F: [9, 'M7.4 1.5H1.5V12.5M1.5 7H6.3'], G: [11, 'M9 3.2A5 5.5 0 1 0 9.5 8.5V7.8H6.6'],
  H: [10, 'M1.5 1.5V12.5M8.5 1.5V12.5M1.5 7H8.5'], I: [3, 'M1.5 1.5V12.5'], J: [8, 'M6.5 1.5V9.5A2.6 3 0 0 1 1.5 10.4'], K: [10, 'M1.5 1.5V12.5M8.2 1.5L2 7.6M4.2 5.8L8.5 12.5'], L: [8, 'M1.5 1.5V12.5H6.6'],
  M: [13, 'M1.5 12.5V1.5L6.5 8.6L11.5 1.5V12.5'], N: [10, 'M1.5 12.5V1.5L8.5 12.5V1.5'], O: [12, 'M10.5 7A4.5 5.5 0 1 0 1.5 7A4.5 5.5 0 1 0 10.5 7'], P: [10, 'M1.5 12.5V1.5H5.2A3.2 3.2 0 0 1 5.2 7.9H1.5'],
  Q: [12, 'M10.5 7A4.5 5.5 0 1 0 1.5 7A4.5 5.5 0 1 0 10.5 7M7.2 9.4L10.3 12.8'], R: [10, 'M1.5 12.5V1.5H5.2A3 3 0 0 1 5.2 7.5H1.5M4.8 7.5L8.4 12.5'], S: [10, 'M8 3C6.6 1.1 1.7 1 1.7 4.1C1.7 7.4 8.3 6.4 8.3 9.8C8.3 13.2 3 13.1 1.5 10.9'],
  T: [10, 'M1.5 1.5H8.5M5 1.5V12.5'], U: [10, 'M1.5 1.5V9A3.5 3.5 0 0 0 8.5 9V1.5'], V: [10, 'M1.5 1.5L5 12.4L8.5 1.5'], W: [14, 'M1.5 1.5L4.3 12.4L7 3.4L9.7 12.4L12.5 1.5'], X: [10, 'M1.6 1.5L8.4 12.5M8.4 1.5L1.6 12.5'],
  Y: [10, 'M1.5 1.5L5 7.2L8.5 1.5M5 7.2V12.5'], Z: [10, 'M1.6 1.5H8.2L1.6 12.5H8.4'],
  0: [10, 'M8.5 7A3.5 5.5 0 1 0 1.5 7A3.5 5.5 0 1 0 8.5 7'], 1: [10, 'M2.6 3.8L5.6 1.5V12.5'], 2: [10, 'M1.8 4.3C1.9 .5 8 .6 8 4.4C8 7.2 3.2 9.4 1.7 12.5H8.3'], 3: [10, 'M2 1.5H7.6L4.6 5.8C9.6 5.8 9.4 12.5 4.8 12.5C3.2 12.5 2 11.9 1.5 10.8'],
  4: [10, 'M6.3 12.5V1.5L1.5 9.4H8.5'], 5: [10, 'M7.7 1.5H2.7L2.2 6.4C4 5.2 8.4 5.4 8.4 9C8.4 13 3 13.3 1.5 11'], 6: [10, 'M7 1.6C3.4 2.6 1.5 5.4 1.5 9A3.5 3.5 0 1 0 5 5.5C3.4 5.5 2 6.6 1.6 8.2'], 7: [10, 'M1.5 1.5H8.3L4 12.5'],
  8: [10, 'M5 6.6A2.7 2.55 0 1 0 5 1.5A2.7 2.55 0 1 0 5 6.6A3.4 2.95 0 1 0 5 12.5A3.4 2.95 0 1 0 5 6.6'], 9: [10, 'M3 12.4C6.6 11.4 8.5 8.6 8.5 5A3.5 3.5 0 1 0 5 8.5C6.6 8.5 8 7.4 8.4 5.8'],
  '.': [3, 'M1.5 12.4V12.5'], ',': [3, 'M1.8 12.3L1.3 14.6'], '!': [3, 'M1.5 1.5V8M1.5 12.4V12.5'], '?': [8, 'M1.5 3.6C1.9 .7 6.5 .8 6.5 4.1C6.5 6.5 3.9 6.4 3.9 8.6M3.9 12.4V12.5'], ':': [3, 'M1.5 6.4V6.5M1.5 12.4V12.5'], ';': [3, 'M1.5 6.4V6.5M1.8 12.3L1.3 14.6'],
  "'": [3, 'M1.7 1.5L1.4 4'], '"': [7, 'M1.7 1.5L1.5 4M5.5 1.5L5.3 4'], '-': [7, 'M1.5 8.5H5.5'], '+': [9, 'M4.5 5V12M1 8.5H8'], '/': [8, 'M6.5 1.5L1.5 12.5'], '(': [5, 'M3.6 .8C.8 4 .8 10 3.6 13.4'], ')': [5, 'M1.4 .8C4.2 4 4.2 10 1.4 13.4'],
  '<': [8, 'M6.3 4.5L1.7 8.5L6.3 12.5'], '>': [8, 'M1.7 4.5L6.3 8.5L1.7 12.5'], '#': [11, 'M4.4 2L3 12M8 2L6.6 12M1.8 5.2H9.4M1.2 8.8H8.8'], '$': [10, 'M8 3.6C6.6 1.9 1.9 1.9 1.9 4.6C1.9 7.4 8.1 6.6 8.1 9.4C8.1 12.2 3 12.2 1.6 10.4M5 .6V13.4'],
  '[': [5, 'M3.8 1H1.5V13H3.8'], ']': [5, 'M1.2 1H3.5V13H1.2'], '_': [9, 'M1.5 13.5H7.5'], '|': [3, 'M1.5 .5V14'], '~': [9, 'M1.5 9C2.8 6.8 4.2 7.6 5 8.4C6 9.4 7 9.2 7.6 7.6'], '^': [8, 'M1.5 4.5L4 1.6L6.5 4.5'], '\\': [8, 'M1.5 1.5L6.5 12.5'], '`': [4, 'M1.4 1.4L2.6 3'],
  '@': [13, 'M9 9.4A2.6 2.6 0 1 1 9 6.6V8.6A1.4 1.4 0 0 0 11.6 8.4A5.2 5.6 0 1 0 9.4 12'], '\u00b7': [3, 'M1.5 7.5V7.6'], '\u2022': [4, 'M2 7.4V7.6M2 7.4H2.1'], '\u00b0': [5, 'M4 3A1.4 1.4 0 1 0 1.2 3A1.4 1.4 0 1 0 4 3'], '\u00bf': [8, 'M6.5 14.4C6.1 17.3 1.5 17.2 1.5 13.9C1.5 11.5 4.1 11.6 4.1 9.4M4.1 5.6V5.5'], '\u00a1': [3, 'M1.5 16V9.5M1.5 5.6V5.5'],
  '\u2190': [12, 'M10.5 7.5H1.8M5.4 3.6L1.5 7.5L5.4 11.4'], '\u2192': [12, 'M1.5 7.5H10.2M6.6 3.6L10.5 7.5L6.6 11.4'], '\u2191': [10, 'M5 12.5V2M1.3 5.6L5 1.7L8.7 5.6'], '\u2193': [10, 'M5 1.5V12M1.3 8.4L5 12.3L8.7 8.4'], '\u2713': [11, 'M1.5 8L4.4 11.6L9.5 3'],
  '\u263a': [13, 'M4 3.4V4.9M9 3.4V4.9M1.8 7.8A4.9 4.6 0 0 0 11.2 7.8'], '\u266a': [9, 'M3.4 11.2A1.2 1 0 1 0 3.3 11.8M4 11V1.8C5.4 3.6 7.4 3.4 7.4 6.4'], '\u2665': [12, 'M6 12.2L1.9 7.4A2.6 2.8 0 0 1 6 4.2A2.6 2.8 0 0 1 10.1 7.4ZM6 9V6.5M4 6.8H8'], '\u2605': [13, 'M6.5 1.8L8 5.6L12 5.9L8.9 8.5L9.9 12.4L6.5 10.2L3.1 12.4L4.1 8.5L1 5.9L5 5.6ZM6.5 5V9M4.6 7H8.4'], '\u25b6': [9, 'M2 3L7 7L2 11ZM3.4 6V8'], '\u25c0': [9, 'M7 3L2 7L7 11ZM5.6 6V8'],
  '\u00df': [9, 'M1.5 12.5V4.4A3 3 0 0 1 7 3.6C7 6 4.6 5.8 5 7.4C5.4 8.8 7.6 8.8 7.6 10.6C7.6 12.8 5 12.8 4 12'], '\u00e6': [14, bowl(1.5) + 'M7.5 9V9.4M7.4 9.4L12.4 8.7A2.6 3.5 0 1 0 11.8 11.8'], '\u0153': [15, bowl(1.5) + 'M7.5 9.5L13.2 8.7A2.9 3.5 0 1 0 12.6 11.8'], '\u00f8': [9, bowl(1.5) + 'M1.4 13.2L7.6 4.8'], '\u00d8': [12, 'M10.5 7A4.5 5.5 0 1 0 1.5 7A4.5 5.5 0 1 0 10.5 7M2 13.2L10 .8'], '\u0131': [3, 'M1.5 5.5V12.5'],
  '&': [11, 'M9.3 12.5L3.3 4.8C1.8 2.6 3.2 1.4 4.6 1.4C6.8 1.4 6.8 4.2 4.8 5.4C.6 7.8 1 12.5 4.6 12.5C7 12.5 8.6 10.6 8.9 7.6'], '%': [12, 'M10 1.5L2 12.5M2.4 2.8V2.9M9.6 11.2V11.3'], '\u00d7': [8, 'M1.8 6L6.2 11M6.2 6L1.8 11'], '=': [8, 'M1.5 6.5H6.5M1.5 10.5H6.5'], '*': [7, 'M3.5 2V6M1.7 3L5.3 5M5.3 3L1.7 5'],
};
const ALIAS = { '\u2019': "'", '\u2018': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u00a0': ' ', '\u2764': '\u2665', '\u266b': '\u266a', '\u2714': '\u2713', '\u00ab': '"', '\u00bb': '"' };
// accents, drawn over the letter's middle: capitals keep them just above the line of capitals
const MARK = { '\u0300': 'M-1.8 -2L.8 0', '\u0301': 'M1.8 -2L-.8 0', '\u0302': 'M-2 0L0 -2L2 0', '\u0303': 'M-2.4 -.4C-1 -2.4 .8 .6 2.4 -1.4', '\u0304': 'M-2 -1H2', '\u0306': 'M-2 -2C-1.6 .2 1.6 .2 2 -2', '\u0307': 'M0 -1V-.9', '\u0308': 'M-2 -1V-.9M2 -1V-.9', '\u030a': 'M1.3 -1.2A1.3 1.3 0 1 0 -1.3 -1.2A1.3 1.3 0 1 0 1.3 -1.2', '\u030b': 'M-.4 -2L-1.8 0M2.6 -2L1.2 0', '\u030c': 'M-2 -2L0 0L2 -2', '\u0327': 'M0 13.4C1.8 13.8 1.4 16 -.8 15.6', '\u0328': 'M1 12.6C-.6 14 .2 15.8 2 15.2' };
const SPACE = 5.5, paths = new Map(), made = new Map();
// a letter is { w, d } (drawn), or { w, type } when the alphabet does not have it and the system's own rounded type stands in (at the same size)
let pen = null; const TYPE = '700 14px "Nunito", "Arial Rounded MT Bold", system-ui, sans-serif';
function measure(c) { try { pen ??= document.createElement('canvas').getContext('2d'); pen.font = TYPE; return Math.ceil(pen.measureText(c).width); } catch (e) { return 14; } }
// a whole word in the system's own type, for scripts whose letters join: its width at size 1, and drawn with the capitals' top at y
export const typeWidth = (s) => measure(s) + 1;
export function drawType(g, s, x, y, { size = 1, color = '#fff', rtl = false } = {}) { g.save(); g.translate(Math.round(x), Math.round(y)); g.scale(size, size); g.font = TYPE; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.direction = rtl ? 'rtl' : 'ltr'; g.fillStyle = color; g.fillText(s, 0, 13); g.restore(); }
function letter(c) {
  let l = made.get(c); if (l !== undefined) return l;
  const k = G[c] ? c : ALIAS[c];
  if (/^\s$/.test(c) || k === ' ') l = null;
  else if (G[k]) l = { w: G[k][0], d: G[k][1] };
  else {
    const [base, ...marks] = c.normalize('NFD'), b = G[base === 'i' || base === 'j' ? (marks.length ? '\u0131' : base) : base];
    if (/^[\u0300-\u036f\u200d\ufe0e\ufe0f]+$/.test(c)) l = { w: -1, d: '' }; // stray marks and joiners take no room
    else if (b && marks.length && marks.every((m) => MARK[m])) l = { w: b[0], d: b[1], marks: marks.map((m) => [MARK[m], b[0] / 2, /[\u0327\u0328]/.test(m) ? 0 : /[A-Z]/.test(base) ? -1.5 : 3.2]) };
    else l = { w: measure(c), type: c };
  }
  made.set(c, l); return l;
}
export const glyphs = (list) => list.map((c) => [c, letter(c)]).filter(([, l]) => l && !l.type && l.w > 0); // for dev/build/lettersFont.py
const pathOf = (d) => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };
const parts = globalThis.Intl?.Segmenter ? new Intl.Segmenter() : null;
export const chars = (s) => { s = String(s).replace(/\u2026/g, '...').normalize('NFC'); return parts && /[^\x20-\u024f\u2010-\u2027]/.test(s) ? [...parts.segment(s)].map((x) => x.segment) : [...s]; };
export const LETTERS = Object.keys(G);
export const canWrite = (s) => chars(s).every((c) => !letter(c)?.type);
export function textWidth(str, { size = 1, gap = 0 } = {}) {
  let x = 0; for (const c of chars(str)) x += (letter(c)?.w ?? SPACE) + 1 + gap; return Math.max(0, x - 1 - gap) * size;
}
export function drawText(g, str, x, y, { size = 1, gap = 0, weight = 3, color = '#fff', outline = null, outlineWidth = 2, align = 'left', drop = 0 } = {}) {
  weight *= FINE.weight * (size > 1 ? size ** -FINE.big : 1);
  const w = textWidth(str, { size, gap }), list = chars(str); if (align === 'center') x -= w / 2; else if (align === 'right') x -= w;
  x = Math.round(x); y = Math.round(y);
  const pass = (style, width, dy) => {
    g.strokeStyle = g.fillStyle = style; g.lineWidth = width; let cx = 0;
    for (const c of list) {
      const l = letter(c);
      if (l) {
        g.save(); g.translate(x + Math.round(cx * size), y + dy); g.scale(size, size); g.translate(-FINE.shift, -FINE.shift);
        if (l.type) { g.font = TYPE; g.textBaseline = 'alphabetic'; if (width > weight) { g.lineWidth = width - weight; g.strokeText(l.type, 0, 13); } g.fillText(l.type, 0, 13); }
        else if (l.d) g.stroke(pathOf(l.d));
        for (const [d, mx, my] of l.marks || []) { g.save(); g.translate(mx, my); g.lineWidth = Math.min(width, 2.2 * FINE.weight + (width - weight)); g.stroke(pathOf(d)); g.restore(); }
        g.restore();
      }
      cx += (l?.w ?? SPACE) + 1 + gap;
    }
  };
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  if (outline) { const o = weight + (2 * outlineWidth) / size; for (let d = drop; d >= 0; d--) pass(outline, o, d); }
  pass(color, weight, 0); g.restore(); return w;
}
// lines that fit the width; a word longer than a line is broken
export function wrapText(str, width, o) {
  const out = []; let line = '';
  for (let w of String(str).split(/\s+/).filter(Boolean)) {
    const t = line ? line + ' ' + w : w; if (textWidth(t, o) <= width) { line = t; continue; }
    if (line) out.push(line); line = '';
    while (textWidth(w, o) > width && w.length > 1) { let n = w.length - 1; while (n > 1 && textWidth(w.slice(0, n), o) > width) n--; out.push(w.slice(0, n)); w = w.slice(n); }
    line = w;
  }
  if (line) out.push(line); return out;
}
// one line cut to the width with dots
export function fitText(str, width, o) { str = String(str); if (textWidth(str, o) <= width) return str; const l = chars(str); while (l.length > 1 && textWidth(l.join('') + '...', o) > width) l.pop(); return l.join('').trimEnd() + '...'; }

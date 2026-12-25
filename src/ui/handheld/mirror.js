// Menus that are laid out as a page (lists that scroll, text fields, long texts) drawn like the rest of the interface: on the picture's own
// pixels, in our lettering and with the shared finish. The page elements stay where they are and keep doing all the work (mouse, focus,
// scrolling, screen readers); they are invisible, and what they say and hold is drawn on one canvas behind them.
// A part that is drawn by itself (a Pane in it) takes the class hh-keep: it is left as it is.
//   hud: a play display, which follows Settings > HUD size (a sheet inside it that should not: --u:var(--u0))
//   const m = mirror(root, { hud }) -> { pane, paint(), dirty(), stop() }        root: the element that fills the screen
// In the style sheet of the screen:
//   sizes      var(--u) is one unit (pane.js): font-size: calc(var(--u) * 18) is size 1 of the lettering. grid('hh') helpers: units() below: 12u
//   surfaces   --hh: <name> <arguments> | <name>...   what is drawn behind an element (SURFACES below); it is not inherited
//              bg and ink as an argument: the background colour or the text colour of the element itself
//   words      take their colour, size and weight (800 and up is bold) from the page; --hh-text: bare for a dark rim (over the world), rim <colour> for a rim in a deeper tone of the patch below, none for none
// Pictures (img, canvas, svg) are drawn where they lie. A list that scrolls gets the golden slider. Animations of the page are followed.
import { Pane, grid } from './pane.js';
import { C, FINISH, calm, fill, flat, face, sunk, under, edges, material, dashes, tone, rr, disc, poly, clipped, scallops, star, bare, heart } from './style.js';
import { LETTERS } from './finish.js';
import { shownHandle } from './shown.js';
import { drawText, textWidth, canWrite, drawType, typeWidth } from './letters.js';
import { cloth, dome, pom, brim, band, badge, slider, button, counterIcon, PAGES } from './clothes.js';
import { sheet } from './paper.js';
import { FAMILY, FONT } from './font.js';

export const units = (css) => css.replace(/(?<![\w#.-])(-?\d*\.?\d+)u\b/g, 'calc(var(--u) * $1)'); // 12u in a style sheet: twelve units
const CSS = `@font-face{font-family:"${FAMILY}";src:url(${FONT}) format("woff2")}
.hh-mirror{--font:"${FAMILY}",system-ui,sans-serif;--ink:${C.ink};--ink2:${C.soft};--ink3:${C.soft};font-family:var(--font);}
:where(.hh-mirror){color:${C.ink};font-size:calc(var(--u) * 18);line-height:1}
.hh-mirror>:not(.hh-pane,.hh-keep){-webkit-mask:linear-gradient(#0000,#0000)!important;mask:linear-gradient(#0000,#0000)!important}
.hh-mirror>.hh-pane{position:absolute;pointer-events:none;z-index:0}
.hh-mirror *{text-shadow:none;letter-spacing:0;scrollbar-width:none} .hh-mirror ::-webkit-scrollbar{display:none}
${units(`.hh-mirror .tb-key.tb-key{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:3u;min-width:18u;height:19u;padding:0 5u 2u;margin:0 1u;color:#fff;font-size:14u;white-space:nowrap;--hh:key;--hh-text:plain} .hh-mirror .tb-key.tb-key svg{width:11u;height:11u}
.hh-mirror .tb-key.tb-key-mouse{--hh:none;color:${C.mark};min-width:15u;padding:0} .hh-mirror .tb-key.tb-key.tb-key-mouse.tb-key-mouse svg{width:15u;height:19u} .hh-mirror .tb-key.tb-key.tb-key-shifted.tb-key-shifted svg{width:20u} .hh-mirror .tb-key-say{display:none}
.hh-mirror .tb-hintbar{all:unset;display:flex;flex-wrap:wrap;justify-content:center;gap:4u 14u;font-size:14u} .hh-mirror .tb-hintbar>span{all:unset;display:inline-flex;align-items:center;gap:3u}`)}
:where(.hh-mirror) :where(button,input,select,textarea){font-family:var(--font);font-size:inherit;color:inherit}`;
let ready = false;
function setup() {
  if (ready) return; ready = true; const s = document.createElement('style'); s.id = 'hh-mirror-css'; s.textContent = CSS; document.head.append(s);
  for (const name of ['--hh', '--hh-text', '--hh-v']) try { CSS_.registerProperty({ name, syntax: '*', inherits: false }); } catch (e) { /* already there */ }
  document.fonts?.load?.(`18px "${FAMILY}"`).catch(() => {});
  new MutationObserver(() => { for (const m of shown) m.dirty(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] }); // hud/layout.js moves displays with variables on the page itself
}
const CSS_ = globalThis.CSS ?? {};
const color = (v, d = C.cream) => C[v] ?? (/^#[0-9a-f]{6}$/i.test(v || '') ? v : v ? hexOf(v) ?? d : d);
const seen = new Map(); // any colour the page may give, as #rrggbb and how solid it is
function rgb(v) { let r = seen.get(v); if (r) return r; const m = /rgba?\(([^)]+)\)/.exec(v), p = m ? m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat) : /color\(srgb/.test(v) ? v.replace(/color\(srgb|\)/g, '').split(/[ /]+/).filter(Boolean).map((x, i) => (i < 3 ? parseFloat(x) * 255 : parseFloat(x))) : /^#[0-9a-f]{6}/i.test(v) ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) : [0, 0, 0, 0]; r = { hex: '#' + p.slice(0, 3).map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join(''), a: p[3] ?? 1 }; if (seen.size > 500) seen.clear(); seen.set(v, r); return r; }
const hexOf = (v) => { const r = rgb(v); return r.a ? r.hex : null; };
const hash = (e) => { let i = 0; while ((e = e.previousElementSibling)) i++; return i; };
// what can stand behind an element. b = { x, y, w, h } in whole units, a = the arguments, S = { drift, bob, el, v }
export const SURFACES = {
  cloth: (g, b, [page = 'main'], S) => cloth(g, b.x, b.y, b.w, b.h, 16, PAGES[page] ? page : 'main', S.drift), // Lad's cloth, in the colours of a page
  hat: (g, b) => { const mid = b.x + b.w / 2; dome(g, Math.round(mid), b.y + 6, b.w - 34, 30); pom(g, Math.round(mid), b.y - 29, 10); brim(g, b.x, b.y, b.w, b.h); }, // a heading on the brim of his hat
  brim: (g, b) => brim(g, b.x, b.y, b.w, b.h),
  sheet: (g, b, [back = 'goldMid', motif = 'paper', tilt = '0.006'], S) => sheet(g, b.x + 5, b.y + 4, b.w - 10, b.h - 9, +tilt, { back: color(back), motif, drift: S.drift }), // paper on a scalloped sheet
  strip: (g, b, [back = 'creamDark']) => { const s = (d) => poly([b.x + 1, b.y + 1], [b.x + b.w - 1, b.y], [b.x + b.w, b.y + b.h - 4 + d], [b.x, b.y + b.h - 3 + d]); under(g, s(2)); fill(g, color(back), s(2)); face(g, C.cream, s(0), 'paper'); },
  band: (g, b, a, S) => band(g, b.x, b.y + S.bob, b.w - 11, b.h), // the chosen line: the end of his scarf
  ribbon: (g, b, [c = 'red']) => { const s = poly([b.x, b.y], [b.x + b.w, b.y], [b.x + b.w - 8, b.y + b.h / 2], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]), k = color(c); under(g, s); fill(g, tone(k, -0.25), s); clipped(g, s, () => fill(g, k, (q) => q.rect(b.x, b.y, b.w, b.h - 3))); edges(g, s); },
  btn: (g, b, [c = 'teal', r = '7', mat = ''], S) => { const k = color(c), R = +r, up = S.pressed ? 1 : 0; under(g, rr(b.x, b.y, b.w, b.h, R), 1, 3); fill(g, tone(k, -0.3), rr(b.x, b.y, b.w, b.h, R)); face(g, k, rr(b.x, b.y + up, b.w, b.h - 3, R), mat); }, // a wool button to press
  patch: (g, b, [c = 'teal', motif = 'knit', r = '9'], S) => { const k = color(c), s = rr(b.x, b.y + S.bob, b.w, b.h - 4, +r); under(g, s, 2, 4); fill(g, tone(k, -0.32), rr(b.x, b.y + S.bob, b.w, b.h, +r)); face(g, k, s, 'knit'); if (motif !== 'knit') material(g, s, motif, S.drift, k); g.save(); g.setLineDash([4, 4]); g.lineCap = 'round'; g.lineWidth = 1.5; g.strokeStyle = tone(k, 0.45); g.beginPath(); rr(b.x + 4.5, b.y + 4.5 + S.bob, b.w - 9, b.h - 13, +r - 3)(g); g.stroke(); g.restore(); }, // a sewn patch, for big choices
  card: (g, b, [c = '#ffffff', mat = 'paper', r = '6']) => { const k = color(c), s = rr(b.x, b.y, b.w, b.h - 3, +r); under(g, s, 1, 3); fill(g, tone(k, -0.14), rr(b.x, b.y, b.w, b.h, +r)); face(g, k, s, mat); },
  tab: (g, b, [c = 'teal', on = ''], S) => { const k = color(c), up = on ? 0 : 5, s = (q) => { q.moveTo(b.x, b.y + b.h); q.lineTo(b.x + 2, b.y + up + 8); q.quadraticCurveTo(b.x + 3, b.y + up, b.x + 11, b.y + up); q.lineTo(b.x + b.w - 11, b.y + up); q.quadraticCurveTo(b.x + b.w - 3, b.y + up, b.x + b.w - 2, b.y + up + 8); q.lineTo(b.x + b.w, b.y + b.h); q.closePath(); }; face(g, on ? k : tone(k, -0.12), s, 'knit', { low: 0 }); },
  sunk: (g, b, [c = '#efdcb4', r = '6']) => sunk(g, color(c), rr(b.x, b.y, b.w, b.h, +r)),
  badge: (g, b, [c = '#6fd3c9', motif = ''], S) => { const r = Math.min(b.w, b.h) / 2; badge(g, b.x + b.w / 2, b.y + b.h / 2 + S.bob, r, color(c), { motif }); },
  hollow: (g, b) => badge(g, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) / 2, '#f0dcb0', { empty: true }),
  chosen: (g, b, [c = 'gold', r = '8']) => { g.save(); g.strokeStyle = color(c); g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); rr(b.x - 1.5, b.y - 1.5, b.w + 3, b.h + 1, +r + 1.5)(g); g.stroke(); g.restore(); },
  key: (g, b) => { fill(g, C.tealDark, rr(b.x, b.y, b.w, b.h, 5)); face(g, C.teal, rr(b.x, b.y, b.w, b.h - 2, 5)); },
  photo: (g, b) => { const s = rr(b.x, b.y, b.w, b.h, 3); under(g, s, 1, 3); face(g, '#ffffff', s, 'paper'); }, // a print with a white border
  field: (g, b, [c = 'teal', motif = 'dots'], S) => { const k = color(c), s = (q) => q.rect(b.x, b.y, b.w, b.h); fill(g, k, s); material(g, s, motif, S.drift, k); }, // cloth that fills the screen
  lock: (g, b) => { const h = b.h * 0.58, y = b.y + b.h - h; g.save(); g.lineWidth = b.w * 0.2; g.strokeStyle = C.goldDark; g.beginPath(); g.arc(b.x + b.w / 2, y, b.w * 0.29, Math.PI, 0); g.stroke(); g.restore(); fill(g, C.goldDark, rr(b.x, y, b.w, h, b.w * 0.18)); face(g, C.gold, rr(b.x, y, b.w, h - 1.5, b.w * 0.18)); flat(g, '#8a4b00', disc(b.x + b.w / 2, y + h * 0.42, b.w * 0.12)); },
  bit: (g, b, [kind, c, n = '0'], S) => { const x = b.x + b.w / 2, y = b.y + b.h / 2, r = b.w / 2, k = color(c), a = ((S.drift + +n * 3) % 12) / 12 * 6.2832; if (kind === 'snow') flat(g, k, disc(x, y, r * 0.55)); else if (kind === 'bubble') { g.save(); g.lineWidth = 1.5; g.strokeStyle = k; g.beginPath(); disc(x, y, r * 0.8)(g); g.stroke(); flat(g, k, disc(x - r * 0.3, y - r * 0.3, r * 0.2)); g.restore(); } else if (kind === 'star') face(g, k, star(x, y, r * 0.8)); else { g.save(); g.translate(x, y); g.rotate(a); face(g, k, kind === 'leaf' ? (q) => { q.moveTo(-r, 0); q.quadraticCurveTo(0, -r, r, 0); q.quadraticCurveTo(0, r, -r, 0); } : (q) => q.rect(-r * 0.6, -r * 0.35, r * 1.2, r * 0.7), kind === 'leaf' ? '' : 'paper'); g.restore(); } }, // things that drift over a title
  letter: (g, b, [c = 'red', c2 = '', style = 'chunky'], S) => { // one letter cut from felt: a border, a lip, and stitches in its own colour. The borders of a word go down before its letters
    const [face0, rim] = style === 'big' ? [6.6, 10.4] : [3.6, 7], one = (el, box, border) => {
      const t = el.textContent, size = (box.h - 12) / 14, { k, border: edge, lip } = LETTER[style]?.(color(c), color(c2 || c)) ?? LETTER.chunky(color(c), color(c2 || c)), x = box.x + (box.w - textWidth(t, { size, weight: 0 })) / 2, y = box.y + 5, W = (n) => (n * size ** LETTERS.big) / LETTERS.weight;
      const draw = (col, w, dy) => drawText(g, t, x, y + dy, { size, color: col, weight: W(w) });
      if (border) { g.save(); g.globalAlpha *= 0.26; draw('#2a1a3a', rim, 6); g.restore(); draw(lip, rim, 3); draw(edge, rim, 0); } else { draw(tone(k, -0.3), face0 + (style === 'big' ? 0 : 0.5), 1); draw(tone(k, -0.3), face0, 2); draw(k, face0, 0); draw(tone(k, 0.2), face0 * 0.36, -1); draw(k, face0 * 0.26, 0.4); }
    };
    if (!S.el.previousElementSibling) for (const e of S.el.parentElement.children) one(e, S.box(e.getBoundingClientRect()), true); one(S.el, b, false);
  },
  house: (g, b) => { const x = b.x + b.w / 2, y = b.y + b.h / 2; fill(g, '#fffaf0', rr(x - 8, y - 2, 16, 11, 1.5)); fill(g, C.red, poly([x - 12, y], [x, y - 11], [x + 12, y])); fill(g, C.teal, rr(x - 2.5, y + 2, 5, 7, 1)); },
  mouse: (g, b, [c], S) => { const p = S.box(S.el.parentElement.getBoundingClientRect()), s = rr(p.x, p.y, p.w, p.h - 2, p.w * 0.44), k = color(c), cut = (d) => (q) => q.rect(b.x + (b.x > p.x ? 0.75 : 0), b.y + (b.y > p.y ? 0.75 : -3), b.w - (b.w < p.w ? 0.75 : 0), b.h + (b.y > p.y ? 6 : 2.25) + d); clipped(g, cut(0), () => { fill(g, tone(k, -0.3), rr(p.x, p.y, p.w, p.h, p.w * 0.44)); face(g, k, s); }); }, // one part of a mouse: the outline is that of the element around it
  scene: (g, b, a, S) => { g.save(); g.filter = getComputedStyle(S.el).filter; clipped(g, rr(b.x, b.y, b.w, b.h, 4), () => { flat(g, '#8fd2f7', (q) => q.rect(b.x, b.y, b.w, b.h)); flat(g, '#dff5ff', (q) => q.rect(b.x, b.y + b.h * 0.4, b.w, b.h)); flat(g, C.gold, disc(b.x + b.w * 0.8, b.y + b.h * 0.26, b.h * 0.16)); flat(g, '#6cc24a', disc(b.x + b.w * 0.25, b.y + b.h * 1.5, b.h)); flat(g, '#4fae3e', disc(b.x + b.w * 0.8, b.y + b.h * 1.55, b.h)); }); g.restore(); edges(g, rr(b.x, b.y, b.w, b.h, 4)); }, // a tiny landscape, seen through the filter of its element
  page: (g, b, [side = 'l'], S) => { const s = side === 'l' ? (q) => { q.moveTo(b.x + 8, b.y); q.lineTo(b.x + b.w, b.y + 1); q.lineTo(b.x + b.w, b.y + b.h); q.lineTo(b.x + 6, b.y + b.h - 2); q.quadraticCurveTo(b.x, b.y + b.h - 2, b.x, b.y + b.h - 9); q.lineTo(b.x + 1, b.y + 8); q.quadraticCurveTo(b.x + 1, b.y, b.x + 8, b.y); } : (q) => { q.moveTo(b.x, b.y + 1); q.lineTo(b.x + b.w - 8, b.y); q.quadraticCurveTo(b.x + b.w - 1, b.y, b.x + b.w - 1, b.y + 8); q.lineTo(b.x + b.w, b.y + b.h - 9); q.quadraticCurveTo(b.x + b.w, b.y + b.h - 2, b.x + b.w - 6, b.y + b.h - 2); q.lineTo(b.x, b.y + b.h); q.closePath(); }; face(g, C.cream, s, 'paper'); clipped(g, s, () => { for (let i = 0; i < 5; i++) { g.save(); g.globalAlpha *= 0.07; flat(g, '#5b3a2b', (q) => q.rect(side === 'l' ? b.x + b.w - 4 - i * 4 : b.x, b.y, 4 + i * 4, b.h)); g.restore(); } }); }, // one page of an open book, darker towards the fold
  stamp: (g, b, [c = 'red']) => { const s = scallops(b.x + 2, b.y + 2, b.w - 4, b.h - 4, 3); under(g, s); face(g, color(c), s, 'paper'); }, // cut out with a wavy edge
  bar: (g, b, [c = 'teal'], S) => { sunk(g, '#ecd8ae', rr(b.x, b.y, b.w, b.h, b.h / 2)); if (S.v > 0) face(g, color(c), rr(b.x, b.y, Math.max(b.h, b.w * Math.min(1, S.v)), b.h, b.h / 2), 'knit'); }, // --hh-v: how full
  arrow: (g, b, [c = 'gold'], S) => { const x = b.x + b.w / 2, y = b.y + b.h / 2, r = Math.min(b.w, b.h) / 2; g.save(); g.translate(x, y); g.rotate(S.v * Math.PI / 180); fill(g, C.ink, poly([r + 1, 0], [-r * 0.8, -r - 1], [-r * 0.8, r + 1])); face(g, color(c), poly([r - 2, 0], [-r * 0.6, -r * 0.7], [-r * 0.6, r * 0.7])); g.restore(); }, // --hh-v: the angle in degrees, 0 to the right
  aim: (g, b, [c = '#ffffff']) => { const x = b.x + b.w / 2, y = b.y + b.h / 2, r = Math.min(b.w, b.h) / 2 - 2; g.save(); for (const [w, k] of [[4.5, C.ink], [2, color(c)]]) { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); disc(x, y, r)(g); g.stroke(); fill(g, k, disc(x, y, w * 0.8)); } g.restore(); }, // a ring to aim with
  corners: (g, b, [c = 'gold']) => { const l = Math.min(b.w, b.h) * 0.3, x = b.x, y = b.y, X = b.x + b.w, Y = b.y + b.h; g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; for (const [w, k] of [[5.5, C.ink], [2.5, color(c)]]) { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); for (const [p, q, dx, dy] of [[x, y, l, l], [X, y, -l, l], [x, Y, l, -l], [X, Y, -l, -l]]) { g.moveTo(p + dx, q); g.lineTo(p, q); g.lineTo(p, q + dy); } g.stroke(); } g.restore(); }, // four corners round what is aimed at
  egg: (g, b, [c = 'cream', c2 = 'red'], S) => { const x = b.x + b.w / 2, y = b.y + b.h / 2 + S.bob, r = b.w / 2 - 2, s = (q) => { q.moveTo(x, y - r * 1.25); q.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r, y - r * 0.1, x + r, y + r * 0.25); q.bezierCurveTo(x + r, y + r * 1.3, x - r, y + r * 1.3, x - r, y + r * 0.25); q.bezierCurveTo(x - r, y - r * 0.1, x - r * 0.8, y - r * 1.25, x, y - r * 1.25); }; under(g, s, 1, 3); face(g, color(c), s); clipped(g, s, () => { for (const [dx, dy, q] of [[-0.45, -0.35, 0.3], [0.5, 0.1, 0.34], [-0.25, 0.65, 0.26]]) flat(g, color(c2), disc(x + dx * r, y + dy * r, q * r)); }); }, // a spotted egg
  splat: (g, b, [c = 'cream', seed = '1']) => { // a splash on the glass: a lumpy pool with a few drops round it
    const x = b.x + b.w / 2, y = b.y + b.h / 2, r = b.w * 0.36, k = color(c), at = (i) => (i % 2 ? 1.2 : 0.84) + 0.16 * Math.sin(i * 2.1 + +seed * 5), s = (q) => { const n = 14, P = (i) => { const a = (i / n) * 6.2832, d = r * at(i % n); return [x + Math.cos(a) * d, y + Math.sin(a) * d * (b.h / b.w)]; }; let p = P(0), e = P(1); q.moveTo((p[0] + e[0]) / 2, (p[1] + e[1]) / 2); for (let i = 1; i <= n; i++) { p = P(i); e = P(i + 1); q.quadraticCurveTo(p[0], p[1], (p[0] + e[0]) / 2, (p[1] + e[1]) / 2); } for (let i = 0; i < 4; i++) { const a = i * 1.7 + +seed, d = r * 1.32, z = r * (0.09 + 0.05 * (i % 3)); q.moveTo(x + Math.cos(a) * d + z, y + Math.sin(a) * d * (b.h / b.w)); q.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * (b.h / b.w), z, 0, 6.2832); } };
    under(g, s, 1, 3); face(g, k, s); },
  ring: (g, b, [c = 'gold'], S) => { const x = b.x + b.w / 2, y = b.y + b.h / 2, r = Math.min(b.w, b.h) / 2; sunk(g, '#ecd8ae', disc(x, y, r)); if (S.v > 0) face(g, color(c), (q) => { q.moveTo(x, y); q.arc(x, y, r - 1, -Math.PI / 2, -Math.PI / 2 + Math.min(1, S.v) * 6.2832); q.closePath(); }); fill(g, C.cream, disc(x, y, r * 0.42)); }, // --hh-v: how far round
  line: (g, b, [c = '#d9b98a']) => dashes(g, b.x + 1, b.y + b.h - 1.5, b.w - 2, color(c)), // a sewn line below
  toggle: (g, b, [on = ''], S) => button(g, b.x + b.w - 11, b.y + b.h / 2 - 1, on === 'on', S.lit ? C.redDark : C.grey),
  icon: (g, b, [kind = 'coin']) => { g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); const k = Math.min(b.w, b.h) / 30; g.scale(k, k); if (kind === 'heart') { fill(g, C.redDark, heart(0, 1.2, 24)); face(g, C.red, heart(0, 0, 24)); } else counterIcon(g, kind, 0, 0); g.restore(); },
  star: (g, b, [on = '']) => { const x = b.x + b.w / 2, y = b.y + b.h / 2, r = Math.min(b.w, b.h) / 2 - 1; if (on === 'on') { fill(g, C.goldDark, star(x, y + 1.5, r)); face(g, C.gold, star(x, y, r)); } else fill(g, '#e2c998', star(x, y, r)); },
  veil: (g, b, [c = '#1c2450', a = '0.5']) => { g.save(); g.globalAlpha *= +a; flat(g, color(c), (q) => q.rect(b.x, b.y, b.w, b.h)); g.restore(); },
  plain: (g, b, [c = 'cream', r = '0']) => fill(g, color(c), rr(b.x, b.y, b.w, b.h, +r)),
};
const MOVING = new Set(['cloth', 'sheet', 'band', 'patch', 'field', 'bit', 'badge']); // these move a little by themselves: drawn again four times a second while one shows
// the maker's styles for a game's name: the felt of the letter, its border and the border's lower edge
const LETTER = {
  chunky: (a, b) => ({ k: a, border: '#fffdf6', lip: tone(b, -0.3) }), rounded: (a, b) => ({ k: '#fffdf6', border: a, lip: tone(b, -0.2) }), big: (a) => ({ k: a, border: '#fffdf6', lip: tone(a, -0.45) }), neon: (a, b) => ({ k: a, border: '#2b2250', lip: b }), carved: (a) => ({ k: '#c98f52', border: '#fff0d0', lip: tone(a, -0.35) }),
  paper: (a, b) => ({ k: a, border: '#ffffff', lip: b }), stencil: (a, b) => ({ k: a, border: b, lip: tone(b, -0.4) }), storybook: (a, b) => ({ k: '#fff3d0', border: a, lip: tone(b, -0.25) }), pixel: (a, b) => ({ k: a, border: tone(b, -0.55), lip: tone(b, -0.75) }),
};
// ---- pictures: a line picture of the page (svg) becomes an image once
const pics = new Map();
function svgImage(el, tint, again) {
  const id = el.outerHTML.length > 6000 ? (el._hhid ??= Math.random() + '') : el.outerHTML + tint; let p = pics.get(id); if (p) return p.ok ? p.img : null; p = { img: new Image(), ok: false }; if (pics.size > 400) pics.clear(); pics.set(id, p);
  const c = el.cloneNode(true), r = el.getBoundingClientRect(); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); if (!c.getAttribute('viewBox')) c.setAttribute('viewBox', `0 0 ${el.clientWidth || r.width} ${el.clientHeight || r.height}`); c.setAttribute('width', Math.ceil(r.width * 2)); c.setAttribute('height', Math.ceil(r.height * 2)); c.style.color = tint;
  const from = [el, ...el.querySelectorAll('*')], to = [c, ...c.querySelectorAll('*')]; from.forEach((e, i) => { const cs = getComputedStyle(e); for (const k of ['fill', 'stroke']) if (/var\(|currentColor/.test(e.getAttribute(k) || e.style?.[k] || '')) to[i].setAttribute(k, cs[k]); });
  p.img.onload = () => { p.ok = true; again(); }; p.img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(c).replace(/currentColor/g, tint)); return null;
}
const TRI = { '\u25c0': [[0.1, 0.5], [0.9, 0], [0.9, 1]], '\u25b6': [[0.9, 0.5], [0.1, 0], [0.1, 1]], '\u25b2': [[0.5, 0.1], [1, 0.9], [0, 0.9]], '\u25bc': [[0.5, 0.9], [1, 0.1], [0, 0.1]] }; // arrows
const shown = new Set(), KEEP = /^(SCRIPT|STYLE|TEMPLATE|OPTION)$/;
// ---- one page
export function mirror(root, { hud = false, under: back = null } = {}) {
  if (typeof MutationObserver === 'undefined') return shownHandle({ pane: null, paint() {}, dirty() {}, stopped: false, stop() { this.stopped = true; } }); // no page to draw (node checks)
  setup(); const pane = new Pane('hh-mirrored', hud); root.classList.add('hh-mirror'); if (hud) root.classList.add('play-only'); root.prepend(pane.el);
  let raf = 0, stopped = false, lively = false, need = true, last = 0, tick = -1, hot = null, down = null, G = null; const dirty = () => { need = true; };
  const units = () => { G = grid(pane.hud = hud && !root.closest('.hud') ? 'own' : hud); if (root._u !== G.u) { root.style.setProperty('--u0', grid().u + 'px'); root._u = G.u; root.style.setProperty('--u', G.u + 'px'); } root.classList.toggle('tight', G.W < 559); }; units();
  const paint = () => {
    if (stopped || !root.isConnected) return; units(); last = performance.now(); need = false; lively = !!back; const base = root.getBoundingClientRect(), z = pane.hud === true ? base.width / (root.offsetWidth || base.width) : 1, u = G.u * z, ox = base.left + G.ox * z, oy = base.top + G.oy * z, k = calm() ? 0 : Math.floor(last / 260), still = calm();
    const box = (r) => { const x = Math.round((r.left - ox) / u), y = Math.round((r.top - oy) / u); return { x, y, w: Math.round((r.right - ox) / u) - x, h: Math.round((r.bottom - oy) / u) - y }; };
    pane.el.style.left = G.ox + 'px'; pane.el.style.top = G.oy + 'px'; pane.redraw();
    let any = !!back; // a page with nothing to show leaves nothing over the game
    pane.draw(G.W, G.H, 'm', (g) => {
      const words = (node, cs, kind) => {
        const t = node.data; if (!/\S/.test(t)) return; if (g.globalAlpha > 0) any = true; const size = parseFloat(cs.fontSize) / (18 * G.u), c = rgb(cs.color), bold = +cs.fontWeight >= 800, up = cs.textTransform === 'uppercase', o = { size, weight: bold ? 3.5 : 3, color: c.hex }, range = document.createRange(); g.globalAlpha *= c.a;
        for (const m of t.matchAll(/\S+/g)) {
          let from = m.index; const end = m.index + m[0].length; range.setStart(node, from); range.setEnd(node, end); const rects = range.getClientRects(); if (!rects.length) continue; if (rects[0].bottom < base.top - 40 || rects[0].top > base.bottom + 40) continue;
          for (let i = 0; i < rects.length; i++) { // a word broken over lines
            let to = end; if (i < rects.length - 1) { to = from + 1; while (to < end) { range.setStart(node, to); range.setEnd(node, to + 1); if (range.getBoundingClientRect().top > rects[i].top + 2) break; to++; } } const r = rects[i], s = up ? t.slice(from, to).toUpperCase() : t.slice(from, to), x = (r.left - ox) / u, y = Math.round((r.top - oy) / u + ((r.height / u) - 18 * size) / 2 + size); from = to;
            if (s === '\u2605') { fill(g, C.goldDark, star(x + 7 * size, y + 8.5 * size, 7.5 * size)); face(g, C.gold, star(x + 7 * size, y + 7 * size, 7.5 * size)); } else if (s === '\u2726') { g.save(); g.translate(x + 8 * size, y + 7.5 * size); g.scale(size * 0.62, size * 0.62); counterIcon(g, 'spark', 0, 0); g.restore(); } else if (/^[\u2665\u2661]{2,}$/.test(s)) { const n = [...s], step = r.width / u / n.length, h = 14 * size; n.forEach((v, i2) => { const X = x + (i2 + 0.5) * step; if (v === '\u2665') { fill(g, C.redDark, heart(X, y + 7.6 * size, h)); face(g, C.red, heart(X, y + 6.8 * size, h)); } else fill(g, '#e2c998', heart(X, y + 7 * size, h)); }); } else if (TRI[s]) { const [a, b1, c1] = TRI[s], P = ([p, q]) => [x + p * 13 * size, y + 1 + q * 13 * size]; fill(g, c.hex, poly(P(a), P(b1), P(c1))); } else if (s === '\u2665') { const h = 17 * size; if (c.hex === '#d1335b') fill(g, C.redDark, heart(x + h / 2, y + 7.6 * size, h)); face(g, c.hex, heart(x + h / 2, y + 6.8 * size, h)); } else if (/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(s)) drawType(g, s, x, y, { size, color: c.hex, rtl: true }); else if (kind === 'bare') bare(g, s, x, y, o); else if (kind.startsWith('rim')) drawText(g, s, x, y, { ...o, outline: tone(color(kind.slice(4).trim()), -0.42), outlineWidth: 1.6, drop: 1 }); else drawText(g, s, x, y, o);
          }
        }
      };
      const S = { box, drift: k, bob: 0, el: null, v: 0, lit: false, pressed: false };
      const surfaces = (el, cs, r, b, inside) => {
        const spec = cs.getPropertyValue('--hh').trim(), lit = inside || el.matches('.nav-focus,.tb-navfocus,.sel,.on'); if (!spec || r.width <= 0.5 || r.bottom <= base.top || r.top >= base.bottom) return lit;
        for (const one of spec.split('|')) { const [name, ...a] = one.trim().split(/\s+/).map((v) => (v === 'bg' ? hexOf(cs.backgroundColor) || C.cream : v === 'ink' ? hexOf(cs.color) || C.ink : v)); if (!SURFACES[name]) continue; if (g.globalAlpha > 0) any = true; if (MOVING.has(name)) lively = true; S.el = el; S.lit = lit; S.v = parseFloat(cs.getPropertyValue('--hh-v')) || 0; S.pressed = down === el; S.bob = !still && el.matches('.nav-focus,.tb-navfocus,.sel') ? [0, -1, -1, 0][k % 4] : 0; SURFACES[name](g, b, a, S); }
        return lit;
      };
      const visit = (el, inside, late = null) => { // late: what lies above its neighbours is drawn after them
        if (el === pane.el || KEEP.test(el.tagName) || el.classList.contains('hh-text') || el.classList.contains('hh-keep')) return; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return; if (late && +cs.zIndex > 0 && cs.position !== 'static') { late.push(el); return; } const alpha = +cs.opacity; if (alpha < 0.02) return;
        const r = el.getBoundingClientRect(), b = box(r); g.save(); g.globalAlpha *= alpha; const bar = el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(cs.overflowY), cut = cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
        const lit = surfaces(el, cs, r, b, inside);
        const tag = el.tagName, y0 = Math.max(b.y, -4); if (b.w > 0 && g.globalAlpha > 0 && /^(IMG|CANVAS|svg|INPUT|TEXTAREA|SELECT)$/.test(tag)) any = true;
        if (cut) { g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); }
        if (tag === 'IMG') { if (el.complete && el.naturalWidth) picture(g, el, el.naturalWidth, el.naturalHeight, b, cs.objectFit); else if (!el._hh) { el._hh = 1; el.addEventListener('load', dirty); } } else if (tag === 'CANVAS') { if (el.width && el.height) { g.save(); g.imageSmoothingEnabled = !el.hasAttribute('data-pixels'); picture(g, el, el.width, el.height, b, 'contain'); g.restore(); } }
        else if (tag === 'svg') { const p = svgImage(el, hexOf(cs.color) || C.ink, dirty); if (p && b.w > 0) g.drawImage(p, b.x, b.y, b.w, b.h); g.restore(); return; }
        else if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') field(g, el, b, cs, G); else { const top = []; for (const n of el.childNodes) if (n.nodeType === 3) { let kind = cs.getPropertyValue('--hh-text').trim(); if (kind !== 'none') { if (kind === 'rim bg') kind = 'rim ' + (hexOf(cs.backgroundColor) || C.teal); g.save(); words(n, cs, kind); g.restore(); } } else if (n.nodeType === 1) visit(n, lit, top); for (const n of top.length > 1 ? top.sort((p, q) => getComputedStyle(p).zIndex - getComputedStyle(q).zIndex) : top) visit(n, lit); }
        g.restore(); if (bar) { const H = b.h - 14, part = el.scrollTop / (el.scrollHeight - el.clientHeight), x = b.x + b.w - 5; g.save(); sunk(g, '#cfa873', rr(x - 2, y0 + 7, 4, H, 2)); const y = y0 + 14 + (H - 14) * part; under(g, rr(x - 5, y - 8, 10, 16, 5), 0, 2); fill(g, C.goldDark, rr(x - 5, y - 8, 10, 17, 5)); face(g, C.goldMid, rr(x - 5, y - 8, 10, 15, 5)); g.restore(); }
      };
      back?.(g, G, k); surfaces(root, getComputedStyle(root), base, box(base), false); for (const el of [...root.children].filter((e) => e !== pane.el).map((e) => [+getComputedStyle(e).zIndex || 0, e]).sort((p, q) => p[0] - q[0])) visit(el[1], false);
    });
    const see = any ? '' : 'hidden'; if (pane.el.style.visibility !== see) pane.el.style.visibility = see;
  };
  const loop = (now) => {
    if (stopped) return; raf = requestAnimationFrame(loop); if (!root.isConnected || !root.getClientRects().length) return; const G2 = grid(pane.hud); if (G2 !== G || G2.key !== root._k) { root._k = G2.key; units(); need = true; }
    if (!need) { const t = Math.floor(now / (calm() ? 600 : 260)); if (t !== tick) { tick = t; if (lively || document.activeElement?.tagName === 'INPUT') need = true; } } if (!need && now - last > 30 && root.querySelector('canvas[data-live]')) need = true; if (!need && now - last > 30 && root.getAnimations?.({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.target !== pane.el)) need = true; if (need) paint();
  };
  const over = (e) => { const t = e.target.closest?.('button,[data-nav]'); if (t !== hot) { hot = t; dirty(); } }, press = (e) => { down = e.type === 'pointerdown' ? e.target.closest?.('button') : null; dirty(); };
  const mo = new MutationObserver((l) => { if (pane.el.parentNode !== root) root.prepend(pane.el); if (l.some((m) => m.target !== pane.el && m.target !== root || m.type === 'childList' || m.attributeName === 'class')) dirty(); }); mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  root.addEventListener('scroll', dirty, true); root.addEventListener('pointermove', over); root.addEventListener('pointerdown', press); addEventListener('pointerup', press); root.addEventListener('input', dirty, true); root.addEventListener('focusin', dirty); document.fonts?.addEventListener?.('loadingdone', dirty);
  raf = requestAnimationFrame(loop); const m = shownHandle({ pane, paint, dirty, get stopped() { return stopped; }, stop() { if (stopped) return; stopped = true; cancelAnimationFrame(raf); mo.disconnect(); removeEventListener('pointerup', press); document.fonts?.removeEventListener?.('loadingdone', dirty); root.removeEventListener('scroll', dirty, true); root.removeEventListener('pointermove', over); root.removeEventListener('pointerdown', press); root.removeEventListener('input', dirty, true); root.removeEventListener('focusin', dirty); shown.delete(m); root.classList.remove('hh-mirror'); pane.el.remove(); } }); shown.add(m); return m;
}
function picture(g, img, w, h, b, fit) { const k = (fit === 'cover' ? Math.max : fit === 'fill' ? () => 0 : Math.min)(b.w / w, b.h / h); g.save(); if (fit === 'cover') { g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); } const W = k ? w * k : b.w, H = k ? h * k : b.h; g.imageSmoothingQuality = 'high'; try { g.drawImage(img, b.x + (b.w - W) / 2, b.y + (b.h - H) / 2, W, H); } catch (e) { /* a picture that failed to load */ } g.restore(); }
function field(g, el, b, cs, G) { // a text field, a slider, a tick box, a list to choose from
  const type = el.type; if (type === 'range') { const v = (el.value - el.min) / ((el.max || 100) - el.min || 1); slider(g, b.x, Math.round(b.y + b.h / 2), b.w, v, el.matches('.nav-focus,.tb-navfocus,:focus')); return; }
  if (type === 'checkbox' || type === 'radio') { button(g, b.x + b.w / 2, b.y + b.h / 2, el.checked, C.greyDark); return; }
  if (type === 'color') { fill(g, C.greyDark, rr(b.x, b.y, b.w, b.h, 4)); face(g, el.value, rr(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3, 3)); return; }
  if (!cs.getPropertyValue('--hh').trim()) sunk(g, '#ffffff', rr(b.x, b.y, b.w, b.h, 5)); const size = parseFloat(cs.fontSize) / (18 * G.u), text = el.tagName === 'SELECT' ? el.selectedOptions[0]?.text || '' : type === 'password' ? '\u2022'.repeat(el.value.length) : el.value, o = { size, color: text ? hexOf(cs.color) || C.ink : C.soft }, s = text || el.placeholder || '', pad = parseFloat(cs.paddingLeft) / G.u || 6;
  g.save(); g.beginPath(); g.rect(b.x + 2, b.y, b.w - 4, b.h); g.clip(); const lines = el.tagName === 'TEXTAREA' ? s.split('\n') : [s], at = el.selectionStart ?? 0, focus = document.activeElement === el; const w = (t) => (canWrite(t) ? textWidth(t, { size }) : typeWidth(t) * size), shift = lines.length < 2 && focus ? Math.max(0, w(s.slice(0, at)) - b.w + pad * 2 + 4) : 0;
  lines.forEach((t, i) => drawText(g, t, b.x + pad - shift, el.tagName === 'TEXTAREA' ? b.y + 5 + i * 18 * size - el.scrollTop / G.u : b.y + (b.h - 14 * size) / 2, o)); if (focus && text !== undefined && el.tagName === 'INPUT' && Math.floor(performance.now() / 520) % 2) flat(g, C.red, rr(b.x + pad - shift + w(text.slice(0, at)) + 1, b.y + b.h / 2 - 8, 2, 16, 1)); g.restore();
  if (el.tagName === 'SELECT') fill(g, C.teal, poly([b.x + b.w - 15, b.y + b.h / 2 - 3], [b.x + b.w - 5, b.y + b.h / 2 - 3], [b.x + b.w - 10, b.y + b.h / 2 + 4]));
}

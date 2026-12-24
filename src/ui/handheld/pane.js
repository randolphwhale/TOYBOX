// The play interface is drawn on small canvases at the size of the game's own picture, then enlarged by the same whole number, so one pixel
// of a heart is exactly one pixel of the world behind it. In Console the same drawings are made at full resolution.
//   picture.source = () => ({ w, h, size })   App: canvas size in screen pixels and how much the picture is enlarged (0 = Console)
//   grid(hud)   { K, u, px, W, H, ox, oy, sharp } K: canvas pixels per unit, u: CSS pixels per unit, px: CSS pixels per canvas pixel, W x H: the
//               screen in units, ox, oy: CSS position of unit 0, 0 (the picture is cropped evenly on both sides). hud: inside .hud, which
//               Settings > HUD size enlarges: the drawings grow with it but stay on the picture's own pixels. 'own': a play display
//               outside .hud, which the page does not enlarge: its units grow instead
//   new Pane(cls, hud).draw(w, h, sig, fn)     a w x h drawing; fn(g) runs only when sig or the screen changed
//   settle(root)                               every .hh-fix drawing below root onto the picture's own pixels, wherever the layout put it
//   snap(px, offset, hud)                      a CSS position moved onto the picture's own pixels
// One unit is one picture pixel at the Fine setting. The interface is laid out for about 640 x 360 units and always gets at least
// MIN_W x MIN_H: in a small window, or with the chunkier pixel settings, it keeps smaller pixels than the picture and stays readable.
import { FINISH } from './finish.js';
export const MIN_W = 440, MIN_H = 288, CONSOLE_H = 360, CONSOLE_W = 560;
export const picture = { source: null };
export const narrow = () => grid(true).W < 600; // a screen of few units: the play screen leaves out what it can
const cache = [{}, {}, {}];
export function hudScale() { const d = globalThis.document?.documentElement; return d?.dataset?.tbHudScale != null ? parseFloat(d.style.getPropertyValue('--tb-hud-scale')) || 1 : 1; }
export function grid(hud = false) {
  const win = globalThis.window, cssW = win?.innerWidth || 1280, cssH = win?.innerHeight || 720, own = hud === 'own', z = hud ? hudScale() : 1, page = own ? 1 : z, slot = cache[own ? 2 : hud ? 1 : 0];
  const s = picture.source?.() || { w: cssW, h: cssH, size: 0 }, key = s.w + 'x' + s.h + '@' + s.size + '/' + cssW + '*' + z; if (key === slot.key) return slot;
  const ratio = s.w / cssW || 1; let size = s.size, K = 1;
  if (size) while (size > 1 && (s.h / size < MIN_H || s.w / size < MIN_W)) size--; else { size = 1; K = Math.min(s.h / CONSOLE_H, s.w / CONSOLE_W); }
  K *= z; const px = size / ratio / page, over = (n, f) => f((Math.ceil(n / size) * size - n) / 2) / ratio / page; // whole screen pixels, rounded the way the enlarged picture falls
  return Object.assign(slot, { key, K, px, u: K * px, W: Math.ceil(s.w / size) / K, H: Math.ceil(s.h / size) / K, ox: -over(s.w, Math.ceil) || 0, oy: -over(s.h, Math.floor) || 0, sharp: !!s.size });
}
export const snap = (v, o = 0, hud = false) => { const { px } = grid(hud); return o + Math.round((v - o) / px) * px; };
// drawings that stand where the page layout puts them (hud/layout.js): moves each by the fraction of a pixel that is missing
export function settle(root, hud = true) {
  const G = grid(hud), z = hud ? hudScale() : 1, p = G.px * z, fix = (v, o) => (o + Math.round((v - o) / p) * p - v) / z;
  for (const c of root?.querySelectorAll('.hh-fix') || []) {
    const r = c.getBoundingClientRect(); if (!r.width) continue; const [a, b] = c._off || [0, 0], x = fix(r.left - a * z, G.ox * z), y = fix(r.top - b * z, G.oy * z);
    if (Math.abs(x - a) > 0.02 || Math.abs(y - b) > 0.02) { c._off = [x, y]; c.style.translate = `${x}px ${y}px`; }
  }
}
export class Pane {
  constructor(cls = '', hud = false) { this.el = document.createElement('canvas'); this.el.className = ('hh-pane ' + cls).trim(); this.hud = hud; this.sig = null; this.el.pane = this; }
  draw(w, h, sig, fn) {
    this.last = [w, h, sig, fn]; const G = grid(this.hud), s = G.key + FINISH.key + '|' + w + 'x' + h + '|' + sig; if (s === this.sig) return false; this.sig = s;
    const c = this.el, W = Math.max(1, Math.ceil(w * G.K)), H = Math.max(1, Math.ceil(h * G.K)); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    c.style.width = W * G.px + 'px'; c.style.height = H * G.px + 'px'; c.style.imageRendering = G.sharp ? 'pixelated' : 'auto';
    const g = this.g ??= c.getContext?.('2d'); if (!g?.setTransform) return true;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(G.K, 0, 0, G.K, 0, 0); fn(g, G); return true;
  }
  redraw() { this.sig = null; }
  again() { this.sig = null; if (this.last) this.draw(...this.last); } // the window or the pixel size changed, or a picture has loaded
}

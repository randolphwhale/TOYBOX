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
// Every screen is laid out for ROOM_W x ROOM_H units and always gets at least that much, in any window, look and pixel setting. One unit is
// one picture pixel where the picture has that many. A picture with fewer lines (a window 940 pixels high is drawn with 313) makes the units
// a little smaller, never the room. Below SMALLEST the interface takes smaller pixels than the picture instead. A window
// under about 544 x 306 (a phone held upright) has less room: a unit never gets smaller than READABLE screen pixels.
import { FINISH } from './finish.js';
export const ROOM_W = 640, ROOM_H = 360, SMALLEST = 0.75, READABLE = 0.85;
export const PIXEL_LINES = { off: 0, fine: 360, medium: 225, chunky: 160 }; // how many lines the picture has, about: Settings > Display
export const pixelSize = (h, pixel) => { const lines = PIXEL_LINES[pixel] || 0; return lines && h > lines ? Math.max(2, Math.round(h / lines)) : 0; };
// menu: the main menu is open. It keeps one size from its first frame, whatever is still loading behind it
// times: goes up when the graphics card was reset and every drawing has to be made anew (gfx/keepPictures.js)
export const picture = { source: null, menu: false, times: 0 };
// before the game itself has started: what it is going to say, from the saved settings
let saved = null;
function early(cssW, cssH) {
  if (!saved) { try { saved = JSON.parse(globalThis.localStorage?.getItem('toybox.settings.v1') || '{}')?.display || {}; } catch (e) { saved = {}; } }
  const k = Math.min(globalThis.devicePixelRatio || 1, 2), w = Math.floor(cssW * k), h = Math.floor(cssH * k); return { w, h, size: picture.menu && saved.look !== 'console' ? pixelSize(h, saved.pixel in PIXEL_LINES ? saved.pixel : 'fine') : 0 };
}
export const narrow = () => grid(true).W < 600; // a screen of few units: the play screen leaves out what it can
const cache = [{}, {}, {}];
export function hudScale() { const d = globalThis.document?.documentElement; return d?.dataset?.tbHudScale != null ? parseFloat(d.style.getPropertyValue('--tb-hud-scale')) || 1 : 1; }
export function grid(hud = false) {
  const win = globalThis.window, cssW = win?.innerWidth || 1280, cssH = win?.innerHeight || 720, own = hud === 'own', z = hud ? hudScale() : 1, page = own ? 1 : z, slot = cache[own ? 2 : hud ? 1 : 0];
  const s = picture.source?.() || early(cssW, cssH), key = s.w + 'x' + s.h + '@' + s.size + '/' + cssW + '*' + z + '#' + picture.times; if (key === slot.key) return slot;
  const ratio = s.w / cssW || 1; let size = s.size, K = 1;
  const fit = (n) => Math.min(s.h / n / ROOM_H, s.w / n / ROOM_W); // canvas pixels per unit that give a screen its room
  if (size) { while (size > 1 && fit(size) < SMALLEST) size--; K = size === s.size ? Math.min(1, fit(size)) : fit(size); } else { size = 1; K = fit(1); }
  K = Math.max(K, (READABLE * ratio) / size);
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

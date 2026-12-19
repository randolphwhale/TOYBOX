// W5a-INFRA (V3_WAVE5 1.3): generated game covers. No bitmaps ship: a cover is drawn on a canvas from the game's colours, its title
// and a few shapes, and stored as a data URL (game.cover). Node / no canvas -> null (the Library falls back to its colour card).
//   drawCover({ title, color, color2, style = 'chunky', motif = 'stars' | 'boxes' | 'track' | 'rings' | 'gears' | 'leaves' | 'cabinets',
//               w = 320, h = 180, seed = 1 }) -> 'data:image/png;base64,...' | null
//   withCover(game, o?) -> game   (sets game.cover when a canvas is available; o overrides the colours / motif)
import { rng } from './build.js';

const hex = (c) => '#' + ((+c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
function canvas(w, h) {
  try { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); } catch (e) {}
  try { if (typeof document !== 'undefined' && !document.__qaStub) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; } } catch (e) {}
  return null;
}
export function drawCover(o = {}) {
  const w = o.w || 320, h = o.h || 180; const cv = canvas(w, h); if (!cv) return null;
  const g = cv.getContext('2d'); if (!g) return null;
  const R = rng(o.seed || 1); const c1 = hex(o.color ?? 0xffc61a), c2 = hex(o.color2 ?? 0xff5a7a);
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, c1); grd.addColorStop(1, c2); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.22; g.fillStyle = '#ffffff';
  const motif = o.motif || 'stars';
  for (let i = 0; i < 14; i++) {
    const x = R() * w, y = R() * h, s = 6 + R() * 18; g.beginPath();
    if (motif === 'boxes' || motif === 'cabinets') g.rect(x - s / 2, y - s / 2, s, motif === 'cabinets' ? s * 1.6 : s);
    else if (motif === 'rings' || motif === 'gears') { g.arc(x, y, s / 2, 0, Math.PI * 2); g.arc(x, y, s / 4, 0, Math.PI * 2, true); }
    else if (motif === 'track') { g.ellipse(x, y, s, s / 3, R() * Math.PI, 0, Math.PI * 2); }
    else if (motif === 'leaves') { g.ellipse(x, y, s / 2, s / 5, R() * Math.PI, 0, Math.PI * 2); }
    else for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? s / 4 : s / 2; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.fill();
  }
  g.globalAlpha = 1;
  const title = String(o.title || 'Toybox'); let fs = Math.min(42, (w * 1.6) / Math.max(6, title.length));
  g.font = `${o.style === 'pixel' ? '' : '900 '}${fs | 0}px ${o.style === 'storybook' ? 'Georgia, serif' : 'system-ui, sans-serif'}`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = Math.max(3, fs / 6); g.strokeStyle = 'rgba(20,24,40,0.85)';
  g.strokeText(title, w / 2, h / 2); g.fillStyle = '#ffffff'; g.fillText(title, w / 2, h / 2);
  try { if (cv.toDataURL) return cv.toDataURL('image/png'); } catch (e) {}
  return null;
}
export function withCover(game, o = {}) {
  const ts = game.titleScreen || {}; const url = drawCover({ title: ts.logo || game.title, color: ts.color, color2: ts.color2, style: ts.style, ...o });
  if (url) game.cover = url; return game;
}

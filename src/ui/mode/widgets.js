// k2_mode: one renderer for the five HUD widget parts, used by the play HUD (live values) and the HUD layout panel (preview values).
//   widgetHTML(type, spec, read) -> {html, cls, key}   read(name) -> counter value; spec = the part's props with def defaults filled
//   placeStyle(spec, W, H, k) -> {left, top, transform}   anchor point + offset (reference px of a 1280 x 720 screen, scaled by k)
import { mdIconSVG, anchorXY, fmtClock } from '../../packs/heads/mode.js';
import { actionKbd } from '../hud/menunav.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const SIZE_K = { s: 0.8, m: 1, l: 1.35 };
export const cssColor = (v, d = '#ffd23f') => (typeof v === 'number' ? '#' + (v >>> 0).toString(16).padStart(6, '0').slice(-6) : typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v.trim()) ? (v.trim()[0] === '#' ? v.trim() : '#' + v.trim()) : d);
const fmtN = (v) => { v = +v || 0; return Math.abs(v) >= 10000 ? (v / 1000).toFixed(1) + 'k' : String(Math.round(v)); };
// a name is written only when no picture says it already
const named = (s, icon) => (s.label && !icon ? `<span class="lb">${esc(s.label)}</span>` : '');
// "[Score] points, press {jump}" -> counters and key glyphs
export function messageHTML(text, read) {
  return esc(text).replace(/\[([A-Za-z0-9_ ]{1,24})\]/g, (m, n) => esc(fmtN(read(n.trim())))).replace(/\{(\w+)\}/g, (m, a) => { try { return actionKbd(a); } catch (e) { return a; } });
}
export function testVar(v, op, x) { v = +v || 0; x = +x || 0; switch (op) { case '<=': return v <= x; case '==': return v === x; case '>': return v > x; case '<': return v < x; case '!=': return v !== x; default: return v >= x; } }
export function widgetHTML(type, s, read, o = {}) {
  const col = cssColor(s.color); const lb = s.label ? `<span class="lb">${esc(s.label)}</span>` : '';
  switch (type) {
    case 'md_hud_checklist': {
      const rows = Array.isArray(s.rows) ? s.rows : String(s.rows || '').split(';').map(line => {
        const [label, name, target] = line.split('|').map(x => x.trim());
        return {label, var: name, target};
      });
      const lines = rows.filter(r => r?.var).slice(0,8).map(r => {
        const n = +read(r.var) || 0, goal = Math.max(1,+r.target || 1);
        return '<div style="text-align:left;line-height:1.5;color:' + (n >= goal ? col : '#fff') + '">' +
          (n >= goal ? '✓ ' : '○ ') + esc(r.label || r.var) + '  ' + fmtN(n) + ' / ' + fmtN(goal) + '</div>';
      });
      const html = lb + lines.join('');
      return {cls:'counter checklist', key:html, html};
    }
    case 'md_hud_counter': {
      const v = read(s.var || 'Score'), t = +s.target || 0;
      const bar = t > 0 ? `<span class="mb"><i style="width:${Math.min(100, (100 * v) / t).toFixed(1)}%;background:${col}"></i></span>` : '';
      return { cls: 'counter', key: v + '|' + t, html: `${named(s, s.icon)}<span class="v">${mdIconSVG(s.icon || 'star', 22, col)}<span>${fmtN(v)}</span>${t > 0 ? `<small>/ ${fmtN(t)}</small>` : ''}</span>${bar}` };
    }
    case 'md_hud_timer': {
      const secs = s.source === 'var' ? read(s.var || 'Time') : (o.clock ? o.clock() : read('Time'));
      const warn = +s.warn > 0 && o.counting !== false && secs <= +s.warn && secs > 0;
      const txt = fmtClock(secs);
      return { cls: 'timer' + (warn ? ' warn' : ''), key: txt + warn, html: `<span class="v">${mdIconSVG('clock', 20, warn ? '#ff8a8a' : col)}<span>${txt}</span></span>` };
    }
    case 'md_hud_bar': {
      const v = read(s.var || 'CoreHP'); const max = Math.max(1, s.maxVar ? read(s.maxVar) || +s.max || 1 : +s.max || 1); const f = Math.max(0, Math.min(1, v / max));
      const c = f < 0.3 ? '#ff5d73' : col;
      return { cls: 'bar', key: v + '|' + max, html: `${named(s, s.icon)}<span class="v">${s.icon ? mdIconSVG(s.icon, 12, col) : ''}<span class="track"><i style="width:${(f * 100).toFixed(1)}%;--c:${c};background:${c}"></i></span></span>` };
    }
    case 'md_hud_icon_row': {
      const v = Math.max(0, Math.round(read(s.var || 'Lives'))); const max = Math.max(1, Math.min(12, Math.round(+s.max || 3)));
      let row = ''; for (let i = 0; i < max; i++) row += `<span class="${i < v ? '' : 'off'}">${mdIconSVG(s.icon || 'heart', 22, col)}</span>`;
      return { cls: 'icons', key: String(Math.min(v, max)), html: `${named(s, true)}<span class="row">${row}</span>${v > max ? `<small>+${v - max}</small>` : ''}` };
    }
    case 'md_hud_message': {
      const html = messageHTML(s.text || '', read);
      return { cls: 'msg ' + (s.style || 'chip'), key: html, html: `<span style="color:${s.style === 'banner' || s.style === 'plain' ? col : '#fff'}">${html}</span>` };
    }
    default: return { cls: '', key: '', html: '' };
  }
}
export function placeStyle(s, W, H, k) {
  const [ax, ay] = anchorXY(s.anchor || 'tc'); const sk = SIZE_K[s.size] || 1;
  const left = ax * W + (+s.x || 0) * k, top = ay * H + (+s.y || 0) * k;
  return { left, top, tf: `translate(${-ax * 100}%, ${-ay * 100}%) scale(${(sk * k).toFixed(3)})`, origin: `${ax * 100}% ${ay * 100}%` };
}

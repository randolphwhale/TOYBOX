// W7-01 Attic / Level Links overlay. Self-mounting under #ui (falls back to body). Safe in node (no DOM = no-ops).
//   hubUI().prompt(info|null)  bottom card for the nearest hub_portal / link_door: {title, sub, tag, color, glyph, closed}
//   curtain(): travel curtain used by App.travel: cover({title, sub, color, carry}) -> Promise (resolves once opaque), reveal()
//   tripBadge(text|null): small "Esc: back to the Attic" pill while on an Attic trip
import { mirror, units } from '../handheld/mirror.js';
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w7hub{position:absolute;inset:0;pointer-events:none;z-index:32} .w7hub *,.w7cur *{box-sizing:border-box}
.w7hub .pr{position:absolute;left:50%;bottom:34u;transform:translateX(-50%);opacity:0;transition:opacity .18s;display:flex;align-items:center;gap:9u;padding:6u 18u 10u 8u;max-width:min(420u,94vw);--hh:strip var(--c)} .w7hub .pr.on{opacity:1}
.w7hub .pr i{font-style:normal;flex:none;width:34u;height:34u;display:grid;place-items:center;font-size:20u;color:#fff;--hh:badge var(--c);--hh-text:rim var(--c)} .w7hub .pr b{display:block;font-weight:800;font-size:19u;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .w7hub .pr small{display:block;font-size:15u;color:#8f6d5b;margin-top:2u}
.w7hub .pr em{font-style:normal;flex:none;margin-left:4u;font-size:15u;color:#fff;padding:5u 10u 8u;--hh:btn red 7} .w7hub .pr.closed em{--hh:btn #b7a68c 7}
.w7hub .trip{position:absolute;right:10u;top:42u;font-size:16u;color:#fff;display:none;--hh-text:bare} .w7hub .trip.on{display:block}
.w7cur{position:fixed;inset:0;z-index:80;pointer-events:none;display:grid;place-items:center;opacity:0;transition:opacity .28s ease;--hh:field var(--c) stars} .w7cur.on{opacity:1;pointer-events:auto}
.w7cur .in{text-align:center;color:#fff;display:flex;flex-direction:column;align-items:center;gap:8u} .w7cur .box{width:74u;height:74u;--hh:badge #fff3d0 stars;animation:w7curb .7s ease-in-out infinite alternate}
.w7cur b{font-weight:800;font-size:34u;--hh-text:rim var(--c)} .w7cur small{font-size:19u;--hh-text:rim var(--c)} .w7cur .cr{font-size:16u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip gold}
@keyframes w7curb{from{transform:translateY(0)}to{transform:translateY(-5u)}}
`;
const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
const hex = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#ffb21a');
function css() { if (document.getElementById('w7hub-css')) return; const s = document.createElement('style'); s.id = 'w7hub-css'; s.textContent = units(CSS); document.head.append(s); }
const root = () => document.getElementById('ui') || document.body;
const el = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let inst = null;
const NOOP = { prompt() {}, trip() {}, hide() {} };
export function hubUI() {
  if (!hasDom()) return NOOP;
  if (inst && inst.wrap.isConnected) return inst;
  css();
  const wrap = el('w7hub'); const pr = el('pr'); const trip = el('trip');
  wrap.append(pr, trip); root().append(wrap); mirror(wrap, { hud: true });
  let lastKey = '';
  inst = {
    wrap,
    prompt(info) {
      if (!info) { pr.classList.remove('on'); lastKey = ''; return; }
      const key = info.title + '|' + info.sub + '|' + info.tag + '|' + info.closed;
      if (key !== lastKey) {
        lastKey = key; pr.style.setProperty('--c', hex(info.color));
        pr.classList.toggle('closed', !!info.closed);
        pr.innerHTML = `<i>${esc(info.glyph || '✦')}</i><div style="min-width:0"><b>${esc(info.title)}</b><small>${esc(info.sub || '')}</small></div><em>${esc(info.tag || 'Walk in!')}</em>`;
      }
      pr.classList.add('on');
    },
    trip(text) { trip.textContent = text || ''; trip.classList.toggle('on', !!text); },
    hide() { pr.classList.remove('on'); trip.classList.remove('on'); },
  };
  return inst;
}

let cur = null;
export function curtain() {
  if (!hasDom()) return { cover: () => Promise.resolve(), reveal() {}, get on() { return false; } };
  if (!cur || !cur.isConnected) { css(); cur = el('w7cur', '<div class="in"><div class="box"></div><b></b><small></small><span class="cr"></span></div>'); document.body.append(cur); mirror(cur); }
  const c = cur;
  return {
    get on() { return c.classList.contains('on'); },
    cover(o = {}) {
      c.style.setProperty('--c', hex(o.color));
      c.querySelector('b').textContent = o.title || 'Off we go!';
      c.querySelector('small').textContent = o.sub || '';
      const cr = c.querySelector('.cr'); cr.textContent = o.carry ? 'Bringing: ' + o.carry : ''; cr.style.display = o.carry ? '' : 'none';
      void c.offsetWidth; c.classList.add('on');
      return new Promise((res) => setTimeout(res, o.fast ? 120 : 340));
    },
    reveal(delay = 140) { setTimeout(() => c.classList.remove('on'), delay); },
  };
}

// W7-01 Attic / Level Links overlay. Self-mounting under #ui (falls back to body). Safe in node (no DOM = no-ops).
//   hubUI().prompt(info|null)  bottom card for the nearest hub_portal / link_door: {title, sub, tag, color, glyph, closed}
//   curtain(): travel curtain used by App.travel: cover({title, sub, color, carry}) -> Promise (resolves once opaque), reveal()
//   tripBadge(text|null): small "Esc: back to the Attic" pill while on an Attic trip
const CSS = `
.w7hub{position:absolute;inset:0;pointer-events:none;z-index:32;font-family:var(--font,system-ui,sans-serif);color:#fff}
.w7hub .pr{position:absolute;left:50%;bottom:118px;transform:translateX(-50%) translateY(14px) scale(.96);opacity:0;transition:opacity .18s,transform .22s cubic-bezier(.2,1.5,.4,1);
  display:flex;align-items:center;gap:12px;background:#2b1e16ee;border:3px solid var(--c,#ffb21a);border-radius:18px;padding:9px 16px 10px 10px;box-shadow:0 6px 0 #0007;max-width:min(560px,90vw)}
.w7hub .pr.on{opacity:1;transform:translateX(-50%)}
.w7hub .pr i{font-style:normal;flex:none;width:44px;height:44px;border-radius:13px;display:grid;place-items:center;font-size:24px;background:var(--c,#ffb21a);box-shadow:inset 0 -4px 0 #0003;text-shadow:0 2px 0 #0004}
.w7hub .pr b{display:block;font-weight:900;font-size:17px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w7hub .pr small{display:block;font-weight:800;font-size:12px;color:#ffdcae;margin-top:2px}
.w7hub .pr em{font-style:normal;flex:none;margin-left:6px;font-weight:900;font-size:12px;background:#ffffff22;border-radius:999px;padding:4px 10px;animation:w7hubp 1.1s ease-in-out infinite}
.w7hub .pr.closed em{animation:none;opacity:.6}
.w7hub .trip{position:absolute;right:14px;top:62px;font-weight:900;font-size:12px;background:#2b1e16cc;border:2px solid #ffb21a;border-radius:999px;padding:4px 12px;display:none}
.w7hub .trip.on{display:block}
@keyframes w7hubp{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.w7cur{position:fixed;inset:0;z-index:80;pointer-events:none;display:grid;place-items:center;opacity:0;transition:opacity .28s ease;font-family:var(--font,system-ui,sans-serif);
  background:radial-gradient(circle at 50% 45%,color-mix(in srgb,var(--c,#ffb21a) 55%,#2b1e16) 0,#1a120c 70%)}
.w7cur.on{opacity:1;pointer-events:auto}
.w7cur .in{text-align:center;color:#fff;transform:scale(.9);transition:transform .35s cubic-bezier(.2,1.5,.4,1)}
.w7cur.on .in{transform:none}
.w7cur .box{width:84px;height:70px;margin:0 auto 14px;border-radius:14px;background:var(--c,#ffb21a);box-shadow:inset 0 -8px 0 #0003,0 6px 0 #0006;position:relative;animation:w7curb .7s ease-in-out infinite alternate}
.w7cur .box:before{content:'';position:absolute;left:-6px;right:-6px;top:-14px;height:18px;border-radius:8px;background:color-mix(in srgb,var(--c,#ffb21a) 70%,#fff);transform-origin:10% 100%;animation:w7curl .7s ease-in-out infinite alternate;box-shadow:0 3px 0 #0004}
.w7cur .box:after{content:'';position:absolute;left:50%;top:-30px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#fff6c0;box-shadow:0 0 18px 8px #fff3a0,-26px 8px 0 -2px #fff6c0,24px 2px 0 -3px #fff6c0;animation:w7curs .7s ease-in-out infinite alternate}
.w7cur b{display:block;font-weight:900;font-size:clamp(24px,4vw,40px);text-shadow:0 4px 0 #0007}
.w7cur small{display:block;font-weight:800;font-size:15px;color:#ffdcae;margin-top:4px}
.w7cur .cr{display:inline-block;margin-top:10px;font-weight:900;font-size:13px;background:#ffffff1f;border-radius:999px;padding:4px 12px}
@keyframes w7curb{from{transform:translateY(0)}to{transform:translateY(-6px)}}
@keyframes w7curl{from{transform:rotate(0)}to{transform:rotate(-24deg)}}
@keyframes w7curs{from{opacity:.4;transform:translateY(4px)}to{opacity:1;transform:translateY(-6px)}}
`;
const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
const hex = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#ffb21a');
function css() { if (document.getElementById('w7hub-css')) return; const s = document.createElement('style'); s.id = 'w7hub-css'; s.textContent = CSS; document.head.append(s); }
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
  wrap.append(pr, trip); root().append(wrap);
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
  if (!cur || !cur.isConnected) { css(); cur = el('w7cur', '<div class="in"><div class="box"></div><b></b><small></small><span class="cr"></span></div>'); document.body.append(cur); }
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

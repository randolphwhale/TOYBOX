// W6-06 Style meter HUD: corner badge (rank letter + name), draining meter, sparks multiplier chip and a gain feed.
// Self-mounting under #ui (falls back to document.body); every method is a no-op without a DOM (node smoke tests).
// API (singleton): const h = styleHud(); h.show(state) (once per frame: {points, rank, frac, holdLeft, cfg, mult, combo})
//   h.feed(label, pts, color)  h.rankUp(rank, bonusSparks)  h.drop(rank)  h.hide()
import { RANKS as RANKS_UI } from '../../systems/style.js'; // circular but only read at call time

let inst = null;
const CSS = `
.w6sty{position:absolute;right:16px;top:132px;width:210px;pointer-events:none;z-index:31;font-family:var(--font,system-ui,sans-serif);opacity:0;transform:translateX(30px);transition:opacity .25s,transform .3s cubic-bezier(.2,1.4,.4,1)}
.w6sty.on{opacity:1;transform:none}
.w6sty .top{display:flex;align-items:center;gap:10px}
.w6sty .badge{position:relative;width:64px;height:70px;flex:none}
.w6sty .badge .sh{position:absolute;inset:0;background:var(--rc,#9aa3b8);clip-path:polygon(50% 0,100% 18%,92% 78%,50% 100%,8% 78%,0 18%);box-shadow:0 0 0 3px #0003;transform:rotate(-6deg)}
.w6sty .badge .in{position:absolute;inset:5px;background:#1c2033;clip-path:polygon(50% 0,100% 18%,92% 78%,50% 100%,8% 78%,0 18%);transform:rotate(-6deg)}
.w6sty .badge b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:40px;color:var(--rc,#fff);text-shadow:0 3px 0 #0008,0 0 14px var(--rc,#fff);transform:rotate(-6deg)}
.w6sty .badge.pop{animation:w6stypop .55s cubic-bezier(.2,1.8,.4,1)}
.w6sty .badge.shk{animation:w6styshk .35s}
.w6sty .nm{flex:1;min-width:0}
.w6sty .nm b{display:block;color:#fff;font-weight:900;font-size:20px;letter-spacing:.02em;text-shadow:0 2px 0 #000a;white-space:nowrap}
.w6sty .nm i{display:inline-block;margin-top:3px;font-style:normal;font-weight:900;font-size:12px;color:#1a1a2a;background:var(--rc,#9aa3b8);padding:2px 8px;border-radius:999px;box-shadow:0 2px 0 #0005;white-space:nowrap}
.w6sty .bar{margin-top:6px;height:10px;border-radius:9px;background:#0007;box-shadow:inset 0 0 0 2px #fff2;overflow:hidden;position:relative}
.w6sty .bar u{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(90deg,var(--rc,#9aa3b8),#fff);transform-origin:left;transform:scaleX(0)}
.w6sty .bar s{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#fff;transform-origin:left;transform:scaleX(0);opacity:.85}
.w6sty .bar.drain u{animation:w6styblink .5s infinite alternate}
.w6sty .feed{margin-top:6px;display:flex;flex-direction:column;align-items:flex-end;gap:2px}
.w6sty .feed div{font-weight:900;font-size:14px;color:var(--fc,#ffe27a);text-shadow:0 2px 0 #000c;animation:w6styin .25s ease-out;transition:opacity .4s}
.w6sty .feed div em{font-style:normal;color:#fff;margin-left:6px}
.w6sty .feed div.old{opacity:0}
.w6sty .burst{position:absolute;right:0;top:-24px;font-weight:900;font-size:15px;color:#fff;background:var(--rc,#ff4dc4);padding:3px 10px;border-radius:999px;box-shadow:0 3px 0 #0005;opacity:0;white-space:nowrap}
.w6sty .burst.on{animation:w6styburst 1.8s ease-out}
@keyframes w6stypop{0%{transform:scale(.3)}100%{transform:scale(1)}}
@keyframes w6styshk{0%,100%{transform:none}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
@keyframes w6styblink{from{opacity:1}to{opacity:.55}}
@keyframes w6styin{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}
@keyframes w6styburst{0%{opacity:0;transform:translateY(10px) scale(.6)}15%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}
`;
const noop = () => {};
const NOOP = { show: noop, feed: noop, rankUp: noop, drop: noop, hide: noop, get mounted() { return false; } };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w6sty-style')) { const s = el('', 'style'); s.id = 'w6sty-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w6sty');
  const top = el('top'), badge = el('badge'), sh = el('sh'), inn = el('in'), letter = el('', 'b');
  badge.append(sh, inn, letter);
  const nm = el('nm'), name = el('', 'b'), chip = el('', 'i'); nm.append(name, chip);
  top.append(badge, nm);
  const bar = el('bar'), fill = el('', 'u'), hold = el('', 's'); bar.append(fill, hold);
  const feed = el('feed'), burst = el('burst');
  root.append(burst, top, bar, feed);
  const host = () => doc.getElementById('ui') || doc.body;
  const mount = () => { const h = host(); if (h && root.parentNode !== h) h.appendChild(root); };
  let sig = '', visible = false, lastFill = -1, lastHold = -1, drain = null;
  const replay = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
  const api = {
    get mounted() { return !!root.parentNode; },
    show(S) {
      mount();
      const r = S.rank | 0, info = RANKS_UI[r];
      const vis = S.points > 0 || r > 0;
      if (vis !== visible) { visible = vis; root.classList.toggle('on', vis); }
      if (!vis) return;
      const s2 = r + '|' + S.combo;
      if (s2 !== sig) {
        sig = s2; root.style.setProperty('--rc', info.color);
        letter.textContent = info.id || '-';
        name.textContent = info.name || 'Warming up';
        chip.textContent = (r > 0 ? 'x' + info.mult + ' sparks · ' : '') + S.combo + ' hits';
      }
      const f = Math.round(S.frac * 200) / 200; if (f !== lastFill) { lastFill = f; fill.style.transform = 'scaleX(' + f + ')'; }
      const h = Math.round(Math.max(0, S.holdLeft / (S.cfg?.hold || 3)) * 100) / 100; if (h !== lastHold) { lastHold = h; hold.style.transform = 'scaleX(' + h + ')'; }
      const d = S.holdLeft <= 0; if (d !== drain) { drain = d; bar.classList.toggle('drain', d); }
    },
    feed(label, pts, color) {
      mount();
      const row = el(''); row.style.setProperty('--fc', color || '#ffe27a'); row.textContent = label; const em = el('', 'em'); em.textContent = '+' + pts; row.append(em);
      feed.prepend(row);
      while (feed.children.length > 4) feed.lastChild.remove();
      setTimeout(() => row.classList.add('old'), 1400);
      setTimeout(() => row.remove(), 1900);
    },
    rankUp(r, bonus) {
      mount(); replay(badge, 'pop');
      const info = RANKS_UI[r];
      root.style.setProperty('--rc', info.color);
      burst.textContent = info.name + '!' + (bonus > 0 ? '  +' + bonus + ' sparks' : '');
      replay(burst, 'on');
    },
    drop() { mount(); replay(badge, 'shk'); },
    hide() { visible = false; sig = ''; root.classList.remove('on'); feed.textContent = ''; root.parentNode?.removeChild(root); },
  };
  return api;
}
export function styleHud() {
  if (inst) return inst;
  inst = build() || NOOP;
  return inst;
}

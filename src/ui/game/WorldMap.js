// V1-09 World map / level select (PLAN3 3.7, editor_ux 12.3). One page per world (Q / E or the tabs), level nodes on a winding
// trail drawn from the world's order, locked nodes show what they need, an info card shows the selected level's record.
//   openWorldMap({ game, worlds: [WorldView], world: index, focus: levelId, onPlay(levelId), onBack(), backLabel }) -> { el, close() }
//   WorldView = { id, name, color, unlocked, lockText, style, nodes: [{ id, name, x, y (0..1, optional), hub?, unlocked, lockText, cleared,
//                 stars, starsMax, best (s), got, gotMax, + W5a: blurb, starList [{label, got}], kinds [{label, icon, got, max}] }] }
// Keys: arrows / WASD move to the nearest node in that direction · Enter plays · Q / E change world · Esc back.
import { glyph } from '../../input/glyphs.js';
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex, starsHTML, fmtTime } from './common.js';

const CSS = `
.tbg.map{display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:26u;--hh:field var(--wc) gems}
.tbg.map .choice{font-size:14u;padding:5u 9u 8u;color:#5b3a2b;font-weight:400;--hh:btn cream 7 paper} .tbg.map .choice kbd{--hh:key;color:#fff}
.tbg.map .top{display:flex;align-items:flex-end;gap:4u;margin-bottom:6u} .tbg.map .top:empty{display:none}
.tbg.map .tab{padding:6u 13u 9u;font-size:15u;color:#5b3a2b;--hh:btn #efe0c0 8 paper} .tbg.map .tab.on{color:#fffaf0;--hh:btn red 8 knit} .tbg.map .tab.lk{opacity:.7}
.tbg.map h1{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:7u;font-size:22u;font-weight:800;margin-bottom:7u;--hh-text:bare}
.tbg.map h1:empty{display:none} .tbg.map .board{position:relative;width:min(600u,96vw);height:min(206u,54vh);--hh:sheet cream dots 0}
.tbg.map svg{position:absolute;inset:0;width:100%;height:100%}
.tbg.map .node{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:3u;cursor:pointer;color:#5b3a2b}
.tbg.map .node .dot{position:relative;width:36u;height:36u;display:grid;place-items:center;font-size:18u;font-weight:800;color:#fff;--hh:badge var(--wc)}
.tbg.map .node.island .dot{--hh:badge var(--wc) leaves} .tbg.map .node.planet .dot{--hh:badge var(--wc) stars}
.tbg.map .node.hub .dot{width:42u;height:42u;--hh:badge #ff8fb8 | house;--hh-text:none} .tbg.map .node.done .dot{--hh:badge leaf} .tbg.map .node.locked .dot{--hh:hollow}
.tbg.map .node.sel .dot{width:44u;height:44u}
.tbg.map .node .nm{font-size:14u;white-space:nowrap;max-width:120u;overflow:hidden;text-overflow:ellipsis} .tbg.map .node.sel .nm{font-weight:800}
.tbg.map .hero{position:absolute;width:30u;height:26u;margin:-54u 0 0 -15u;pointer-events:none;animation:tbgBob .9s ease-in-out infinite;--hh:icon lives}
.tbg.map .info{display:flex;align-items:center;gap:12u;width:min(600u,96vw);margin-top:8u;padding:9u 14u 12u}
.tbg.map .info .nm{flex:1;min-width:0} .tbg.map .info .nm b{display:block;font-size:20u;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .tbg.map .info .nm small{display:block;font-size:14u;line-height:1.1;color:#8f6d5b;margin-top:3u}
.tbg.map .info .st{display:flex;flex-direction:column;align-items:center;gap:4u;min-width:58u;padding:6u 8u;--hh:sunk #f6e6c4 7} .tbg.map .info .st b{font-size:17u;font-weight:400} .tbg.map .info .st small{font-size:13u;color:#8f6d5b}
.tbg.map .info .go{padding:8u 13u 12u;font-size:18u;font-weight:800;color:#fff;white-space:nowrap;--hh:btn leaf 9} .tbg.map .info .go.lk{--hh:btn grey 9}
.tbg.map .wlock{position:absolute;inset:5u;display:grid;place-items:center;font-size:19u;text-align:center;--hh:veil #2a2140 .6} .tbg.map .wlock i{display:block;margin:0 auto 9u;width:max-content}
.tbg .lock{position:relative;display:inline-block;width:13u;height:17u;vertical-align:middle;--hh:lock} .tbg .lock.sm{width:10u;height:13u} .tbg .lock.big{width:34u;height:44u}
.tbg.tight.map .info{flex-wrap:wrap} .tbg.tight.map .info .nm{flex-basis:100%}
`;

const autoPos = (i, n) => { const t = n > 1 ? i / (n - 1) : 0.5; return [0.09 + 0.82 * t, 0.52 + 0.24 * Math.sin(i * 1.25 + 0.6) * (n > 2 ? 1 : 0.4)]; };

export function openWorldMap(o = {}) {
  if (!hasDom()) return INERT;
  addCss('tbg-map-css', CSS);
  const worlds = (o.worlds || []).filter((w) => w.nodes?.length);
  if (!worlds.length) return INERT;
  const el = mountScreen('map');
  let wi = Math.max(0, Math.min(worlds.length - 1, o.world | 0)), sel = 0, closed = false;
  const W = () => worlds[wi];
  const focusOn = (id) => { const k = W().nodes.findIndex((n) => n.id === id); sel = k >= 0 ? k : Math.max(0, W().nodes.findIndex((n) => n.unlocked && !n.cleared && !n.hub)); if (sel < 0) sel = 0; };
  if (o.focus) { const k = worlds.findIndex((w) => w.nodes.some((n) => n.id === o.focus)); if (k >= 0) wi = k; }
  focusOn(o.focus);
  const pos = (w) => w.nodes.map((n, i) => (Number.isFinite(n.x) && Number.isFinite(n.y) ? [n.x, n.y] : autoPos(i, w.nodes.length)));
  const render = () => {
    const w = W(); const P = pos(w); const style = w.style || 'dot';
    el.style.setProperty('--wc', hex(w.color, '#4fb4ff'));
    let path = ''; for (let i = 1; i < P.length; i++) {
      const [x0, y0] = P[i - 1], [x1, y1] = P[i]; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - 0.08;
      const open = w.nodes[i].unlocked;
      path += `<path d="M${x0 * 1000} ${y0 * 400} Q${mx * 1000} ${my * 400} ${x1 * 1000} ${y1 * 400}" stroke="${open ? '#dcae6e' : '#ead6ae'}" stroke-width="${open ? 9 : 7}" stroke-linecap="round" stroke-dasharray="${open ? '2 18' : '1 14'}" fill="none" opacity=".9"/>`;
    }
    const nodes = w.nodes.map((n, i) => {
      const [x, y] = P[i]; const cls = ['node', style, n.hub ? 'hub' : '', n.cleared ? 'done' : '', n.unlocked ? '' : 'locked', i === sel ? 'sel' : ''].join(' ');
      const face = n.hub ? '⌂' : !n.unlocked ? '<span class="lock"></span>' : n.medal ? '<span title="' + esc(n.medal) + '" style="color:' + ({ Maker: '#76ffe8', Gold: '#ffd22f', Silver: '#d9e4ee', Bronze: '#e99a68' }[n.medal] || '#fff') + ';text-shadow:0 1px 3px #131727">★</span>' : n.cleared ? '✔' : String(w.nodes.filter((m, k) => !m.hub && k <= i).length);
      return `<div class="${cls}" data-i="${i}" style="left:${x * 100}%;top:${y * 100}%"><div class="dot">${face}</div><div class="nm">${esc(n.name)}</div>${!n.hub && n.unlocked ? starsHTML(n.stars, n.starsMax) : ''}</div>`;
    }).join('');
    const n = w.nodes[sel] || w.nodes[0]; const [hx, hy] = P[sel] || P[0];
    const tabs = worlds.length > 1 ? `<div class="top">${worlds.map((x, k) => `<button class="tab${k === wi ? ' on' : ''}${x.unlocked ? '' : ' lk'}" data-w="${k}">${x.unlocked ? '' : '<span class="lock sm"></span> '}${esc(x.name)}</button>`).join('')}</div>` : '<div class="top"></div>';
    const playable = w.unlocked && n.unlocked;
    // W5a I4 / I5: the level's mission line and its named stars ('???' while a hidden one is missing); I3: typed collectibles
    const starNames = (n.starList || []).length ? `<small class="sl">${n.starList.map((x) => `${x.got ? '★' : '☆'} ${esc(x.label)}`).join(' · ')}</small>` : '';
    const description = o.toggles?.[0]?.describe?.(n.id) || n.blurb;
    const blurb = description && n.unlocked ? `<small class="bl">${esc(description)}</small>` : '';
    const info = `<div class="info panel"><div class="nm"><b>${esc(n.name)}</b><small>${esc(!w.unlocked ? w.lockText : !n.unlocked ? n.lockText : n.hub ? 'Hub: walk to the doors to pick a level' : n.cleared ? 'Cleared! Play again to find what is left' : 'Not cleared yet')}</small>${blurb}${starNames}</div>
      ${n.hub ? '' : `<div class="st">${starsHTML(n.stars, n.starsMax)}<small>Stars</small></div><div class="st"><b>${fmtTime(n.best)}</b><small>${n.medal ? esc(n.medal) : 'Best time'}</small>${n.medals?.gold ? '<small>Gold ' + fmtTime(n.medals.gold) + '</small>' : ''}${n.medals?.maker ? '<small>Maker ' + fmtTime(n.medals.maker) + '</small>' : ''}</div>${n.gotMax ? `<div class="st"><b>${n.got} / ${n.gotMax}</b><small>Treasures</small></div>` : ''}${(n.kinds || []).filter((k) => k.max).map((k) => `<div class="st"><b>${esc(k.icon)} ${k.got} / ${k.max}</b><small>${esc(k.label)}</small></div>`).join('')}`}
      <button class="go${playable ? '' : ' lk'}">${playable ? (n.hub ? 'Enter hub' : 'Play') : 'Locked'} <kbd>Enter</kbd></button></div>`;
    const choices = (o.toggles || []).map((t,i) => `<button class="choice" data-choice="${i}"><kbd>${esc(glyph(i===3?'pagePrev':i===2?'pageNext':'alt'+(i+1),{context:'menu'}))}</kbd> ${esc(t.value[1])}</button>`).join(' ');
    el.innerHTML = `${tabs}<h1>${worlds.length > 1 ? '' : esc(w.name)}${choices ? ' ' + choices : ''}</h1><div class="board"><svg viewBox="0 0 1000 400" preserveAspectRatio="none">${path}</svg>${nodes}<div class="hero" style="left:${hx * 100}%;top:${hy * 100}%"></div>${w.unlocked ? '' : `<div class="wlock"><div><i><span class="lock big"></span></i>${esc(w.lockText || 'Locked')}</div></div>`}</div>${info}
      <div class="hints"><span><kbd>←</kbd><kbd>→</kbd> move</span>${worlds.length > 1 ? '<span><kbd>' + esc(glyph('tabPrev', { context: 'menu' })) + '</kbd><kbd>' + esc(glyph('tabNext', { context: 'menu' })) + '</kbd> world</span>' : ''}<span><kbd>Enter</kbd> play</span><span><kbd>Esc</kbd> ${esc(o.backLabel || 'title screen')}</span></div>`;
    el.querySelectorAll('.node').forEach((d) => { d.onmouseenter = () => { const i = +d.dataset.i; if (i !== sel) { sel = i; uiSound('blip'); render(); } }; d.onclick = () => { sel = +d.dataset.i; play(); }; });
    el.querySelectorAll('.tab').forEach((t) => { t.onclick = () => switchWorld(+t.dataset.w - wi); });
    el.querySelectorAll('[data-choice]').forEach(btn => { btn.onclick = () => cycle(+btn.dataset.choice); });
    el.querySelector('.go').onclick = () => play();
  };
  const cycle = (i,delta=1) => { if (o.toggles?.[i]) { o.toggles[i].next(delta); uiSound('blip'); render(); } };
  const shake = () => { uiSound('empty'); const d = el.querySelector('.node.sel .dot') || el.querySelector('.go'); if (d) { d.parentElement.classList.remove('shake'); void d.offsetWidth; d.parentElement.classList.add('shake'); } };
  const play = () => { const w = W(), n = w.nodes[sel]; if (!n) return; if (!w.unlocked || !n.unlocked) { shake(); return; } uiSound('powerup', 1.2); o.onPlay?.(n.id); };
  const switchWorld = (d) => { if (!d) return; const nw = Math.max(0, Math.min(worlds.length - 1, wi + d)); if (nw === wi) { uiSound('empty', 1.3, 0.5); return; } wi = nw; focusOn(null); uiSound('whoosh', 1.3, 0.6); render(); };
  const move = (dx, dy) => {
    const P = pos(W()); const [x0, y0] = P[sel]; let best = -1, bs = Infinity;
    P.forEach(([x, y], i) => {
      if (i === sel) return; const vx = (x - x0) * 2.5, vy = y - y0; const d = Math.hypot(vx, vy) || 1e-6; const dot = (vx * dx + vy * dy) / d;
      if (dot < 0.35) return; const score = d / dot; if (score < bs) { bs = score; best = i; }
    });
    if (best < 0) best = Math.max(0, Math.min(P.length - 1, sel + (dx + dy > 0 ? 1 : -1)));
    if (best !== sel) { sel = best; uiSound('blip', 1 + sel * 0.03); render(); }
  };
  render();
  let arm = 0.25;
  const stop = navLoop((n, dt) => {
    if (closed) return; if (arm > 0) { arm -= dt; return; }
    if(n.pagePrev)cycle(3);else if(n.pageNext)cycle(2);
    if (n.alt1 || n.alt2) cycle(n.alt1 ? 0 : 1);
    if (n.dx || n.dy) move(n.dx, n.dy);
    if (n.tabPrev) switchWorld(-1); else if (n.tabNext) switchWorld(1);
    if (n.confirm) play(); else if (n.back) { uiSound('ui', 0.8); o.onBack?.(); }
  }, { el, id: 'game-worldmap' });
  return { el, get open() { return !closed; }, close() { if (closed) return; closed = true; stop(); el.style.transition = 'opacity .22s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 240); } };
}

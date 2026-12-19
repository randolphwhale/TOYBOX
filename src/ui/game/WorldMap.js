// V1-09 World map / level select (PLAN3 3.7, editor_ux 12.3). One page per world (Q / E or the tabs), level nodes on a winding
// trail drawn from the world's order, locked nodes show what they need, an info card shows the selected level's record.
//   openWorldMap({ game, worlds: [WorldView], world: index, focus: levelId, onPlay(levelId), onBack(), backLabel }) -> { el, close() }
//   WorldView = { id, name, color, unlocked, lockText, style, nodes: [{ id, name, x, y (0..1, optional), hub?, unlocked, lockText, cleared,
//                 stars, starsMax, best (s), got, gotMax, + W5a: blurb, starList [{label, got}], kinds [{label, icon, got, max}] }] }
// Keys: arrows / WASD move to the nearest node in that direction · Enter plays · Q / E change world · Esc back.
import { glyph } from '../../input/glyphs.js';
import { mountScreen, navLoop, esc, uiSound, addCss, hasDom, INERT, hex, starsHTML, fmtTime } from './common.js';

const CSS = `
.tbg.map{display:flex;flex-direction:column;align-items:center;background:radial-gradient(ellipse at 50% 40%,color-mix(in srgb,var(--wc) 40%,#1a0f2e) 0,#0e0820 80%);transition:background .4s}
.tbg.map .choice{background:#352860;color:#fff;border-radius:16px;padding:8px 12px;font:800 14px var(--font,system-ui);cursor:pointer}
.tbg.map .choice:hover{background:#5742a2}
.tbg.map .top{display:flex;align-items:center;gap:14px;margin-top:22px}
.tbg.map .tab{padding:7px 16px;border-radius:999px;font:900 15px var(--font,system-ui);background:#ffffff14;color:#ffffffb0;box-shadow:inset 0 0 0 2px #ffffff1a;cursor:pointer;transition:all .15s}
.tbg.map .tab.on{background:var(--wc);color:#1b0f2c;box-shadow:0 4px 0 #0006,0 0 0 3px #fff;transform:scale(1.08)}
.tbg.map .tab.lk{opacity:.55}
.tbg.map h1{margin:14px 0 0;font:900 clamp(28px,3.4vw,44px) var(--font,system-ui);text-shadow:0 4px 0 #0008;animation:tbgPop .4s cubic-bezier(.2,1.4,.4,1) backwards}
.tbg.map .board{position:relative;width:min(1080px,92vw);height:min(400px,52vh);margin-top:10px;border-radius:34px;overflow:hidden;
  background:radial-gradient(circle at 20% 30%,#ffffff14 0,transparent 30%),radial-gradient(circle at 80% 70%,#ffffff10 0,transparent 35%),linear-gradient(180deg,color-mix(in srgb,var(--wc) 55%,#20123a),color-mix(in srgb,var(--wc) 25%,#120a24));
  box-shadow:0 0 0 5px #ffffff26,0 14px 0 #0007,inset 0 -40px 80px #0004}
.tbg.map .board:before{content:'';position:absolute;inset:0;background-image:radial-gradient(#ffffff22 1.5px,transparent 1.6px);background-size:26px 26px;opacity:.5}
.tbg.map svg{position:absolute;inset:0;width:100%;height:100%}
.tbg.map .node{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer}
.tbg.map .node .dot{position:relative;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;font:900 20px var(--font,system-ui);color:#2b1636;
  background:radial-gradient(circle at 35% 30%,#fff 0,#fff6 18%,transparent 19%),linear-gradient(180deg,#fff7c2,var(--wc));box-shadow:0 6px 0 #0007,inset 0 -6px 0 #0003;transition:transform .18s cubic-bezier(.2,1.6,.4,1)}
.tbg.map .node.flag .dot{border-radius:16px 16px 50% 50%}
.tbg.map .node.island .dot{border-radius:46% 54% 42% 58%;width:70px;height:52px;background:radial-gradient(ellipse at 50% 35%,#9be36a 0,#52c76a 45%,#c9a46a 47%,#a77b48 100%)}
.tbg.map .node.planet .dot{background:radial-gradient(circle at 30% 30%,#fff 0,var(--wc) 40%,#2b1636 100%)}
.tbg.map .node.planet .dot:after{content:'';position:absolute;inset:22px -12px;border-radius:50%;border:4px solid #ffffffaa;transform:rotate(-18deg)}
.tbg.map .node.hub .dot{width:72px;height:72px;font-size:30px;background:linear-gradient(180deg,#ffd6e6,#ff7aa8)}
.tbg.map .node.done .dot{background:radial-gradient(circle at 35% 30%,#fff 0,#fff6 18%,transparent 19%),linear-gradient(180deg,#d8ffd0,#52c76a)}
.tbg.map .node.locked .dot{background:linear-gradient(180deg,#8d86a6,#4c4466);color:#ffffffc0;box-shadow:0 6px 0 #0007,inset 0 -6px 0 #0003}
.tbg.map .node.sel .dot{transform:scale(1.22) translateY(-6px);box-shadow:0 0 0 5px #fff,0 0 30px 8px color-mix(in srgb,var(--wc) 70%,#fff),0 12px 0 #0006}
.tbg.map .node .nm{font:900 13px var(--font,system-ui);text-shadow:0 2px 0 #000a;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis}
.tbg.map .node .stars{font-size:13px}
.tbg.map .hero{position:absolute;width:34px;height:40px;margin:-96px 0 0 -17px;transition:left .32s cubic-bezier(.3,1.3,.5,1),top .32s cubic-bezier(.3,1.3,.5,1);pointer-events:none;animation:tbgBob .9s ease-in-out infinite}
.tbg.map .hero:before{content:'';position:absolute;left:5px;top:0;width:24px;height:24px;border-radius:50%;background:#ffd9b0;box-shadow:inset 0 -3px 0 #0002,0 0 0 3px #2b1636}
.tbg.map .hero:after{content:'';position:absolute;left:3px;top:20px;width:28px;height:18px;border-radius:10px 10px 6px 6px;background:#ff5a5a;box-shadow:0 0 0 3px #2b1636}
.tbg.map .info{display:flex;align-items:center;gap:22px;width:min(1080px,92vw);margin-top:18px;padding:16px 24px;animation:tbgFade .3s both}
.tbg.map .info .nm{flex:1;min-width:0}
.tbg.map .info .nm b{display:block;font:900 26px var(--font,system-ui);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 3px 0 #0007}
.tbg.map .info .nm small{display:block;font:800 14px var(--font,system-ui);color:#ffdcae;margin-top:3px}
.tbg.map .info .st{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:92px;padding:6px 10px;border-radius:14px;background:#ffffff12}
.tbg.map .info .st b{font:900 18px var(--font,system-ui)}
.tbg.map .info .st small{font:800 11px var(--font,system-ui);color:#ffffff99;text-transform:uppercase;letter-spacing:.05em}
.tbg.map .info .stars{font-size:22px}
.tbg.map .info .go{padding:12px 22px;border-radius:999px;font:900 18px var(--font,system-ui);background:linear-gradient(180deg,#fff7c2,var(--wc));color:#2b1636;box-shadow:0 5px 0 #0007;white-space:nowrap}
.tbg.map .info .go.lk{background:#5b5374;color:#ffffffb0}
.tbg.map .wlock{position:absolute;inset:0;display:grid;place-items:center;background:#0a0618b0;font:900 24px var(--font,system-ui);text-align:center;backdrop-filter:blur(3px)}
.tbg.map .wlock i{display:block;font-style:normal;margin:0 auto 14px;width:max-content}
.tbg .lock{position:relative;display:inline-block;width:18px;height:14px;margin-top:8px;border-radius:4px;background:#ffd23f;box-shadow:inset 0 -3px 0 #0003;vertical-align:middle}
.tbg .lock:before{content:'';position:absolute;left:3px;top:-9px;width:8px;height:9px;border:3px solid #ffd23f;border-bottom:0;border-radius:8px 8px 0 0}
.tbg .lock:after{content:'';position:absolute;left:7px;top:4px;width:4px;height:5px;border-radius:2px;background:#5a3200}
.tbg .lock.sm{transform:scale(.7);margin:0 -2px 0 -3px}
.tbg .lock.big{transform:scale(2.6);margin:24px 20px 6px}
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
      path += `<path d="M${x0 * 1000} ${y0 * 400} Q${mx * 1000} ${my * 400} ${x1 * 1000} ${y1 * 400}" stroke="${open ? '#fff' : '#ffffff55'}" stroke-width="${open ? 9 : 6}" stroke-linecap="round" stroke-dasharray="${open ? '2 18' : '1 14'}" fill="none" opacity=".9"/>`;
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
    el.innerHTML = `<div class="vig"></div>${tabs}<h1>${esc(w.name)} ${choices}</h1><div class="board"><svg viewBox="0 0 1000 400" preserveAspectRatio="none">${path}</svg>${nodes}<div class="hero" style="left:${hx * 100}%;top:${hy * 100}%"></div>${w.unlocked ? '' : `<div class="wlock"><div><i><span class="lock big"></span></i>${esc(w.lockText || 'Locked')}</div></div>`}</div>${info}
      <div class="hints"><span><kbd>←</kbd><kbd>→</kbd> move</span>${worlds.length > 1 ? '<span><kbd>Q</kbd><kbd>E</kbd> world</span>' : ''}<span><kbd>Enter</kbd> play</span><span><kbd>Esc</kbd> ${esc(o.backLabel || 'title screen')}</span></div>`;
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

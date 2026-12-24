// k2_mode results screen: a uiStack modal (domNav: arrows / WASD move, confirm chooses, back = the secondary button) shown when a mode
// game ends. Won: Continue (then the normal Level Clear) or Play again. Lost: Try again or Quit. Rows: time, score vs target / rival,
// rounds, best combo, defeated, beat grades, best score. Returns null without a DOM (the runtime then proceeds on its own).
import { domNav, hintHTML } from '../hud/menunav.js';
import { mirror } from '../handheld/mirror.js';
import { ensureModeCss } from './css.js';
import { fmtClock, mdIconSVG } from '../../packs/heads/mode.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MEDAL = { gold: '#ffd84a', silver: '#d9e2f2', bronze: '#e5a06a' };
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub && !!document.body;

export function resultRows(M, r, o = {}) { // big: the card shows the score in large figures already
  const cfg = M.cfg; const rows = [];
  rows.push(['Time', fmtClock(r.time)]);
  if (M.scoring || cfg.win === 'score' || cfg.win === 'best' || cfg.win === 'versus') {
    const tgt = cfg.win === 'score' || cfg.win === 'versus' ? ` / ${cfg.target}` : '';
    if (!o.big) rows.push([cfg.scoreVar === 'Score' ? 'Score' : cfg.scoreVar, r.score + tgt]);
  }
  if (M.usesRival) rows.push(['Rival', String(r.rival)]);
  if (cfg.rounds > 1) rows.push(['Rounds', `${r.wins.player} - ${r.wins.rival}`]);
  if (cfg.lives > 0) rows.push(['Lives left', String(r.lives)]);
  if (r.stats.defeated) rows.push(['Defeated', String(r.stats.defeated)]);
  if (cfg.combo.on && r.stats.bestCombo > 1) rows.push(['Best combo', 'x' + Math.min(cfg.combo.max, r.stats.bestCombo)]);
  const b = r.stats.beats || {}; if (cfg.beat.on && (b.perfect || b.good || b.miss)) rows.push(['Beats', `${b.perfect || 0} perfect · ${b.good || 0} good · ${b.miss || 0} miss`]);
  if (r.stats.earned) rows.push(['Earned', String(r.stats.earned)]);
  for (const row of r.stats.stations || []) rows.push(row);
  if (M.scoring && !(o.big && r.newBest)) rows.push(['Best', String(r.best)]);
  return rows;
}

export function openModeResults(ctx, M, o = {}) {
  if (!hasDom()) return null;
  ensureModeCss();
  const r = M.result; const won = r.won;
  const back = document.createElement('div'); back.className = 'md-res-back';
  const medal = r.medal ? `<div class="medal" style="--c:${MEDAL[r.medal]}">${mdIconSVG('crown', 18, '#1d2240')} ${r.medal[0].toUpperCase() + r.medal.slice(1)} medal</div>` : '';
  const big = M.scoring || M.cfg.win === 'best' || M.cfg.win === 'score' ? `<div class="big">${r.score}</div>` : '';
  back.innerHTML = `<div class="md-res" role="dialog" aria-label="Results">
    <h2 class="${won ? 'win' : 'lose'}">${won ? 'You win!' : 'Game over'}</h2><div class="why">${esc(r.reason)}</div>${big}${medal}
    ${r.newBest ? '<div class="nb">New best!</div>' : ''}
    <div class="rows">${resultRows(M, r, { big: !!big }).map(([a, b]) => `<span>${esc(a)}</span><b>${esc(b)}</b>`).join('')}</div>
    <div class="btns">${won ? '<button class="pri" data-a="continue">Continue</button><button data-a="retry">Play again</button>' : '<button class="pri" data-a="retry">Try again</button><button data-a="quit">Quit</button>'}</div>
    <div class="hint"></div></div>`;
  (document.getElementById('ui') || document.body).appendChild(back); const drawn = mirror(back);
  back.querySelector('.hint').innerHTML = hintHTML([[['left', 'right'], 'move'], ['confirm', 'choose'], ['back', won ? 'play again' : 'quit']]);
  let open = true, nav = null;
  const close = () => { if (!open) return; open = false; try { nav?.stop(); } catch (e) {} drawn.stop(); back.remove(); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); };
  const act = (a) => { if (!open) return; close(); if (a === 'continue') o.onContinue?.(); else if (a === 'retry') o.onRetry?.(); else o.onQuit?.(); };
  back.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b) act(b.dataset.a); });
  const onKey = (e) => { if (!open) return; if (nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopPropagation(); } };
  nav = domNav(back, { id: 'mode-results', pause: true, selector: 'button', onBack: () => act(won ? 'retry' : 'quit'), start: () => back.querySelector('button.pri') });
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  try { ctx.audio?.play?.(won ? 'win' : 'switch', { volume: 0.6 }); } catch (e) {}
  return { el: back, close, get open() { return open; } };
}

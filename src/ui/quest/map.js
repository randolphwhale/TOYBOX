// w4_quest map screen + warp menu. Both are uiStack modals through domNav (keyboard-only or mouse; the world waits underneath).
// Map: the auto-map canvas (drag to pan, wheel to zoom), the area list (choose an area to fly the map to it: that is the keyboard way
// to look around), the completion %, the ability tracker (every ability the level holds: owned in colour, the rest "?"), the item
// tracker (hearts, energy cells, key items, shards per area) and a two-press "Reset progress". Keys: arrows / WASD move the focus,
// E / Enter choose, Q / R zoom out / in, F centre on the hero, Esc / Backspace close.
import { mirror } from '../handheld/mirror.js';
import { domNav, hintHTML } from '../hud/menunav.js';
import { ensureQuestCss } from './css.js';
import { drawQuestMap, knownBounds } from './draw.js';
import { questIconSVG, hexCss, ABILITIES, KEY_ITEMS, MV_COLORS, areaColor } from '../../parts/kit_quest.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function openQuestMap(ctx, Q, o = {}) {
  ensureQuestCss();
  const back = document.createElement('div'); back.className = 'mvq-back';
  back.innerHTML = `<div class="mvq-map" role="dialog" aria-label="Map"><header><h2>${questIconSVG('map', 24, '#a8702a')} Map</h2><span class="lv"></span><div class="pct"><i><b></b></i><span></span></div></header>
    <div class="cv"><canvas data-live></canvas><div class="zoom"><button data-z="1" title="Zoom in">+</button><button data-z="-1" title="Zoom out">&minus;</button><button data-c="1" title="Centre on you">${questIconSVG('move', 14, '#5b3a2b')}</button></div></div>
    <aside><h3>Areas</h3><div class="areas"></div><h3>Abilities</h3><div class="grid abil"></div><h3>Items</h3><div class="tally"></div><div class="info"></div></aside>
    <footer><span class="keys"></span><button class="danger" data-reset="1">Reset progress</button><button data-close="1">Close</button></footer></div>`;
  (document.getElementById('ui') || document.body).appendChild(back); const drawn = mirror(back);
  const $ = (s) => back.querySelector(s);
  const cvWrap = $('.cv'), cv = $('.cv canvas'); const view = { cx: 0, cz: 0, scale: 4, w: 800, h: 500 }; let focusArea = o.area && o.area !== 'all' ? o.area : null; let open = true; let t = 0; let resetArm = 0;
  const step = () => 1.6 / (parseFloat(back.style.getPropertyValue('--u')) || 2); // the map is drawn at 1.6 steps to a unit
  const fit = (area) => { const b = knownBounds(Q, area); const r = cvWrap.getBoundingClientRect(), k = step(); view.w = cv.width = Math.max(200, Math.round(r.width * k)); view.h = cv.height = Math.max(160, Math.round(r.height * k));
    view.cx = (b.x0 + b.x1) / 2; view.cz = (b.z0 + b.z1) / 2; view.scale = Math.max(0.6, Math.min(14, Math.min(view.w / (b.x1 - b.x0 + 16), view.h / (b.z1 - b.z0 + 16)))); };
  const centreHero = () => { const p = Q.player; if (p) { view.cx = p.pos.x; view.cz = p.pos.z; view.scale = Math.max(view.scale, 5); } };
  const zoom = (d) => { view.scale = Math.max(0.6, Math.min(16, view.scale * (d > 0 ? 1.25 : 0.8))); draw(); };
  function info(html) { $('.info').innerHTML = html; }
  function renderSide() {
    const pct = Q.pct(); $('.pct b').style.width = pct + '%'; $('.pct span').textContent = pct + '%'; $('.lv').textContent = ctx.level?.name || '';
    $('.areas').innerHTML = Q.areas().map((a) => { const s = Q.areaStats(a); const known = Q.rooms.some((r) => r.area === a && Q.isMapped(r.id));
      return `<button class="area${Q.area === a ? ' here' : ''}" data-area="${esc(a)}" style="--c:${hexCss(areaColor(a))}"><span class="t"><span>${known ? esc(Q.areaName(a)) : '???'}</span><span>${s.seen}/${s.rooms}</span></span><small>${s.got}/${s.items} items${s.shards ? ` · ${s.shardsGot}/${s.shards} shards` : ''}</small></button>`; }).join('');
    // ability tracker: every ability placed in the level (+ owned ones)
    const placed = [...new Set([...Q.markers.filter((m) => m.kind === 'ability').map((m) => m.ability), ...Q.owned()])].filter((id) => ABILITIES[id]);
    $('.abil').innerHTML = placed.map((id) => { const d = ABILITIES[id]; const own = Q.has(id); return `<span class="${own ? '' : 'off'}" data-ab="${id}" title="${own ? esc(d.label) : 'Not found yet'}" style="background:${hexCss(d.color)}">${questIconSVG(d.icon, 18, '#fff')}</span>`; }).join('') || '<small>No abilities in this level</small>';
    const count = (k) => { const l = Q.markers.filter((m) => m.kind === k); return [l.filter((m) => Q.isGot(m.id)).length, l.length]; };
    const [hg, ht] = count('heart'), [eg, et] = count('energy'), [sg, st] = count('shard');
    const keys = Q.items().filter((k) => KEY_ITEMS[k]).map((k) => `<div style="color:${hexCss(KEY_ITEMS[k].color)}">${questIconSVG(KEY_ITEMS[k].icon || 'key', 16, hexCss(KEY_ITEMS[k].color))}${esc(KEY_ITEMS[k].label)}</div>`).join('');
    $('.tally').innerHTML = `<div>${questIconSVG('heart', 16, hexCss(MV_COLORS.heart))} Hearts ${hg}/${ht}</div><div>${questIconSVG('energy', 16, hexCss(MV_COLORS.energy))} Cells ${eg}/${et}</div>`
      + (st ? `<div>${questIconSVG('shard', 16, '#7fe3ff')} Shards ${sg}/${st}</div>` : '') + `<div>${questIconSVG('boss', 16, hexCss(MV_COLORS.boss))} Bosses ${Q.markers.filter((m) => m.kind === 'boss' && (Q.isBossDown(m.name))).length}/${Q.markers.filter((m) => m.kind === 'boss').length}</div>` + keys;
    if (!$('.info').innerHTML) info(Q.room ? `You are in <b>${esc(Q.room.name)}</b> (${esc(Q.areaName(Q.room.area))}).` : 'Explore to fill in the map.');
  }
  function draw() { const g = cv.getContext('2d'); if (g) drawQuestMap(g, Q, view, { t, focusArea }); }
  function renderFoot() { $('.keys').innerHTML = hintHTML([[['up', 'down', 'left', 'right'], 'move'], ['confirm', 'choose'], [['tabPrev', 'tabNext'], 'zoom'], ['alt1', 'centre on you'], ['back', 'close']]); }
  function close() { if (!open) return; open = false; nav?.stop(); drawn.stop(); back.remove(); try { ctx.audio?.play?.('switch', { pitch: 0.9, volume: 0.5 }); } catch (e) {} o.onClose?.(); }
  back.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.close) return close();
    if (b.dataset.z) return zoom(+b.dataset.z);
    if (b.dataset.c) { centreHero(); draw(); return; }
    if (b.dataset.reset) { if (resetArm > 0) { close(); Q.reset(); return; } resetArm = 3; b.textContent = 'Press again to wipe it'; return; }
    if (b.dataset.area) { focusArea = b.dataset.area; fit(focusArea); draw(); const s = Q.areaStats(focusArea); info(`<b>${esc(Q.areaName(focusArea))}</b>: ${s.seen} of ${s.rooms} rooms explored, ${s.got} of ${s.items} items found${s.shards ? `, ${s.shardsGot} of ${s.shards} shards` : ''}.`); return; }
    if (b.dataset.ab) { const d = ABILITIES[b.dataset.ab]; info(Q.has(d.id) ? `<b>${esc(d.label)}</b>: ${esc(d.blurb)}` : 'An ability you have not found yet. Look for its shrine.'); }
  });
  // mouse: drag to pan, wheel to zoom
  let drag = null;
  cvWrap.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz }; cvWrap.setPointerCapture?.(e.pointerId); });
  cvWrap.addEventListener('pointermove', (e) => { if (!drag) return; view.cx = drag.cx + (e.clientX - drag.x) * step() / view.scale; view.cz = drag.cz + (e.clientY - drag.y) * step() / view.scale; draw(); });
  cvWrap.addEventListener('pointerup', () => { drag = null; });
  cvWrap.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  let nav = null;
  const onKey = (e) => { if (!open) return; if (e.code === 'KeyF' && e.type === 'keydown') { centreHero(); draw(); e.preventDefault(); e.stopPropagation(); return; } if (nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopPropagation(); } };
  nav = domNav(back, { id: 'quest-map', pause: true, selector: 'button', onBack: () => close(), onTab: (d) => zoom(d), start: () => back.querySelector('.area.here') || back.querySelector('.area') || back.querySelector('[data-close]') });
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  const origClose = close;
  renderSide(); renderFoot();
  requestAnimationFrame(() => { if (!open) return; fit(focusArea); if (!focusArea) centreHero(); draw(); });
  try { ctx.audio?.play?.('switch', { pitch: 1.2, volume: 0.6 }); } catch (e) {}
  const loop = () => { if (!open) { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); return; } t += 1 / 60; if (resetArm > 0) { resetArm -= 1 / 60; if (resetArm <= 0) { const b = back.querySelector('[data-reset]'); if (b) b.textContent = 'Reset progress'; } } draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return { el: back, close: origClose, view, get open() { return open; }, focus: (a) => { focusArea = a; fit(a); draw(); } };
}

export function openWarpMenu(ctx, Q, from) {
  ensureQuestCss();
  const list = Q.warpList();
  const back = document.createElement('div'); back.className = 'mvq-back';
  back.innerHTML = `<div class="mvq-warp" role="dialog" aria-label="Warp"><h2>${questIconSVG('warp', 24, hexCss(MV_COLORS.warp))} Warp to...</h2>
    ${list.map((w) => { const r = Q.rooms.find((x) => x.id === Q.markers.find((m) => m.id === w.qid)?.room); return `<button data-w="${esc(w.qid)}"${w === from ? ' disabled' : ''}>${questIconSVG('warp', 18, hexCss(MV_COLORS.warp))}${esc(w.name())}<small>${w === from ? 'you are here' : esc(w.area || r?.area || '')}</small></button>`; }).join('')}
    <button data-x="1">Stay here</button><footer></footer></div>`;
  (document.getElementById('ui') || document.body).appendChild(back); const drawn = mirror(back);
  back.querySelector('footer').innerHTML = hintHTML([[['up', 'down'], 'move'], ['confirm', 'warp'], ['back', 'cancel']]);
  let open = true, nav = null;
  const close = () => { if (!open) return; open = false; nav?.stop(); drawn.stop(); back.remove(); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); };
  back.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.x) return close(); const w = list.find((x) => x.qid === b.dataset.w); close(); if (w) Q.warpTo(w); });
  const onKey = (e) => { if (open && nav?.onKey(e, e.type === 'keydown')) { e.preventDefault(); e.stopPropagation(); } };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true);
  nav = domNav(back, { id: 'quest-warp', pause: true, selector: 'button:not([disabled])', onBack: close, start: () => back.querySelector('button:not([disabled])') });
  return { el: back, close };
}

// w4_quest HUD: ability chips + energy pips + map key (top-left, under the hearts), the "Needs ..." hint chip (bottom centre), toasts,
// the big ability banner (how to use it, with the player's own key glyphs), area name banners and a corner minimap.
// The map opens on the Journal key (Bindings action 'journal') when the level has no RPG journal; see HOOKS3 for a 'map' action.
import { mirror } from '../handheld/mirror.js';
import { ensureQuestCss } from './css.js';
import { drawQuestMap } from './draw.js';
import { questIconSVG, hexCss, ABILITIES, getAbility } from '../../parts/kit_quest.js';
import { HudLayout } from '../hud/layout.js';
import { getBindings } from '../../input/Bindings.js';
import { codeHTML, keyLabel } from '../../input/glyphs.js';
import { actionKbd } from '../hud/menunav.js';
import { anyOpen } from '../../input/uiStack.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// "{jump}" -> the player's key glyph for that action
export const verbHTML = (s) => esc(s).replace(/\{(\w+)\}/g, (m, a) => { try { return actionKbd(a); } catch (e) { return a; } });
export function mapCodes() { try { const c = getBindings()?.codesFor?.('map', 'foot'); if (Array.isArray(c) && c.length) return c; } catch (e) {} try { const c = getBindings()?.codesFor?.('journal', 'foot'); if (Array.isArray(c) && c.length) return c; } catch (e) {} return ['KeyG']; }
export function mapKeyHTML() { const c = mapCodes()[0]; try { return codeHTML(c, { size: 'inline' }); } catch (e) { return '<kbd>' + esc(keyLabel(c)) + '</kbd>'; } }
let regs = null;
function registerLayout() {
  if (regs) return; regs = [];
  try { regs.push(HudLayout.register?.('tl', 'mvbar', '.mvq-hud .mvq-bar')); } catch (e) {}
  try { regs.push(HudLayout.register?.('bc', 'mvhint', '.mvq-hud .mvq-hint.on')); } catch (e) {}
  try { regs.push(HudLayout.register?.('br', 'mvmini', '.mvq-hud .mvq-mini')); } catch (e) {}
}
export function createQuestHud(ctx, Q) {
  ensureQuestCss(); registerLayout();
  const host = document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'mvq-hud';
  root.innerHTML = `<div class="mvq-bar"><div class="mvq-row mvq-abs"></div><div class="mvq-row mvq-mk"><span class="mvq-mapk"></span></div></div>
    <div class="mvq-hint"><span class="ic"></span><span class="tx"></span><span class="pr"><b></b></span></div><div class="mvq-flash"></div>
    <div class="mvq-banner"><div class="ring"></div><small></small><b></b><p></p></div><div class="mvq-area"><b></b><span></span></div><canvas class="mvq-mini" width="150" height="118"></canvas>`;
  host.appendChild(root); const drawn = mirror(root, { hud: true });
  const $ = (s) => root.querySelector(s);
  const el = { abs: $('.mvq-abs'), mk: $('.mvq-mapk'), hint: $('.mvq-hint'), hic: $('.mvq-hint .ic'), htx: $('.mvq-hint .tx'), hpr: $('.mvq-hint .pr'), hprb: $('.mvq-hint .pr b'), flash: $('.mvq-flash'), ban: $('.mvq-banner'), area: $('.mvq-area'), mini: $('.mvq-mini') };
  const mapOn = Q.cfg.map !== false; const rpgOwnsKey = () => !!ctx.kits?.rpg && !(getBindings()?.codesFor?.('map', 'foot') || []).length;
  let ver = -1, hintKey = '', mapT = 0, t = 0; const banQ = [];
  let banT = 0;
  function renderBar() {
    const owned = Q.owned(); const energyNeeded = owned.some((id) => (ABILITIES[id]?.cost || 0) > 0);
    el.abs.innerHTML = owned.map((id) => { const d = ABILITIES[id]; return `<span class="mvq-ab${Q._newAb === id ? ' new' : ''}" title="${esc(d.label)}" style="background:${hexCss(d.color)}">${questIconSVG(d.icon, 16, '#fff')}</span>`; }).join('')
      + (energyNeeded ? `<span class="mvq-en">${Array.from({ length: Q.energy.max }, () => '<i><b></b></i>').join('')}</span>` : '');
    el.abs.style.display = owned.length ? '' : 'none';
    el.mk.innerHTML = mapOn && !rpgOwnsKey() ? `${mapKeyHTML()}${questIconSVG('map', 16, '#a8702a')} ${Q.pct()}%` : `${questIconSVG('map', 16, '#a8702a')} ${Q.pct()}%`;
    Q._newAb = null;
  }
  function energyFrame() {
    const pips = el.abs.querySelectorAll('.mvq-en i b'); const c = Q.energy.cur;
    pips.forEach((b, i) => { b.style.height = Math.round(Math.max(0, Math.min(1, c - i)) * 100) + '%'; });
  }
  function showBanner(o) { banQ.push(o); if (banT <= 0) nextBanner(); }
  function nextBanner() {
    const o = banQ.shift(); if (!o) return; banT = o.dur || 4.6;
    el.ban.style.setProperty('--c', hexCss(o.color)); el.ban.style.setProperty('--dur', banT + 's');
    el.ban.querySelector('.ring').innerHTML = questIconSVG(o.icon, 52, '#fff'); el.ban.querySelector('small').textContent = o.kicker || '';
    el.ban.querySelector('b').textContent = o.title; const p = el.ban.querySelector('p'); p.innerHTML = o.html || esc(o.sub || ''); p.style.display = o.html || o.sub ? '' : 'none';
    el.ban.classList.remove('on'); void el.ban.offsetWidth; el.ban.classList.add('on');
  }
  function flash(text, color, icon) {
    const d = document.createElement('div'); d.style.setProperty('--c', hexCss(color ?? 0xffffff)); d.innerHTML = questIconSVG(icon || 'move', 18, hexCss(color ?? 0xffffff)) + '<span>' + text + '</span>';
    el.flash.appendChild(d); while (el.flash.children.length > 3) el.flash.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3100);
  }
  const onKey = (e) => {
    if (!mapOn || e.repeat || anyOpen() || ctx.journal?.has?.('map')) return; // the journal hears the key itself
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
    if (!mapCodes().includes(e.code) || rpgOwnsKey()) return;
    if (!ctx.player || ctx.player.dead) return;
    e.preventDefault(); Q.openMap();
  };
  addEventListener('keydown', onKey);
  const api = {
    root,
    gained(def) {
      Q._newAb = def.id;
      showBanner({ kicker: 'New ability', title: def.label, html: verbHTML(def.verb || def.blurb), color: def.color, icon: def.icon, dur: 5.2 });
    },
    gotItem(label, color, icon, sub) { showBanner({ kicker: 'Found', title: label, sub, color: color ?? 0xf0b429, icon: icon || 'key', dur: 3.4 }); },
    shard(area, n, of, color) { flash(`${esc(area)} shard ${n} / ${of}`, color, 'shard'); },
    banner(title, sub, color, icon) { showBanner({ kicker: '', title, sub, color, icon, dur: 3.2 }); },
    area(name, color, st) { el.area.style.setProperty('--c', hexCss(color)); el.area.querySelector('b').textContent = name; el.area.querySelector('span').textContent = `${st.seen} / ${st.rooms} rooms · ${st.got} / ${st.items} items`; el.area.classList.remove('on'); void el.area.offsetWidth; el.area.classList.add('on'); },
    flash(text, color, icon) { flash(esc(text).replace(/&lt;(\/?)kbd([^&]*)&gt;/g, '<$1kbd$2>'), color, icon); },
    noEnergy() { const e = el.abs.querySelector('.mvq-en'); if (e) { e.classList.remove('empty'); void e.offsetWidth; e.classList.add('empty'); } },
    frame(dt) {
      t += dt;
      if (Q.version !== ver) { ver = Q.version; renderBar(); }
      energyFrame();
      if (banT > 0) { banT -= dt; if (banT <= 0) nextBanner(); }
      // hint chip
      const h = Q.hint; const sh = Q.shrinkHold > 0 ? Q.shrinkHold : 0;
      const key = h ? h.text + h.color : '';
      if (key !== hintKey) { hintKey = key; if (h) { el.hint.style.setProperty('--c', hexCss(h.color ?? 0x8b95a8)); el.hic.innerHTML = questIconSVG(h.icon || 'lock', 18, '#fff'); el.htx.innerHTML = h.text; } el.hint.classList.toggle('on', !!h); }
      el.hpr.style.display = sh > 0 ? '' : 'none'; if (sh > 0) el.hprb.style.width = Math.round(sh * 100) + '%';
      // minimap (10 fps)
      mapT -= dt; if (mapT <= 0 && el.mini) {
        mapT = 0.1; const show = Q.rooms.length > 1 && Q.rooms.some((r) => !r.auto) && !anyOpen(); el.mini.style.display = show ? '' : 'none';
        const p = Q.player; if (show && p) { const g = el.mini.getContext('2d'); if (g) drawQuestMap(g, Q, { cx: p.pos.x, cz: p.pos.z, scale: 1.6, w: el.mini.width, h: el.mini.height }, { mini: true, t }); drawn.dirty(); }
      }
    },
    dispose() { removeEventListener('keydown', onKey); drawn.stop(); root.remove(); },
  };
  return api;
}

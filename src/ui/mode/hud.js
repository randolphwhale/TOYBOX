// k2_mode play HUD: the level's md_hud_* widgets (anchored DOM, values read from rule counters each frame, redrawn only on change), an
// automatic mode bar when the level has no widgets (clock, score vs target / rival, lives, round pips; stacked top-centre by HudLayout),
// banners (intro / waves / rounds), the 3-2-1 count, combo and beat pops, floating "+N" over the world, a small toast. Inert without a DOM.
import * as THREE from 'three';
import { ensureModeCss } from './css.js';
import { widgetHTML, placeStyle, testVar, cssColor, SIZE_K } from './widgets.js';
import { mdIconSVG, fmtClock } from '../../packs/heads/mode.js';
import { mirror } from '../handheld/mirror.js';
import { HudLayout } from '../hud/layout.js';
import { hudScale } from '../handheld/pane.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub && !!document.body;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOOP = { frame() {}, banner() {}, count() {}, pop() {}, beatPop() {}, scorePop() {}, worldPop() {}, toast() {}, over() {}, dispose() {} };
const _p = new THREE.Vector3();

export function createModeHud(ctx, M) {
  if (!hasDom()) return { ...NOOP, toast: (t) => { try { ctx.game?.toast?.(t); } catch (e) {} } };
  ensureModeCss();
  const host = document.querySelector('.hud') || document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'md-hud'; host.append(root); const drawn = mirror(root, { hud: host.classList.contains('hud') });
  const mk = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; root.append(d); return d; };
  const cfg = M.cfg; const V = M.V;
  const auto = !M.hasHudParts && (cfg.on || M.scoring) ? mk('md-auto') : null;
  const unreg = auto ? (HudLayout.register?.('tc', 'mdauto', '.md-hud .md-auto') || (() => {})) : () => {};
  const banner = mk('md-banner', '<b></b><span></span>'), count = mk('md-count'), pop = mk('md-pop'), toastEl = mk('md-toast');
  const beat = cfg.beat.on ? mk('md-beat', '<div class="ring"></div><div class="g"></div>') : null;
  const widgets = new Map(); // entity -> {el, key, type}
  // how far down the maker's own top-centre widgets reach, so that messages wait below them
  const reach = M.hasHudParts ? mk('md-reach') : null, unreach = reach ? (HudLayout.register?.('tc', 'mdreach', '.md-hud .md-reach') || (() => {})) : () => {};
  let banT = 0, toastT = 0, reachH = -1; const flies = []; let tick = 0, lastW = 0, lastH = 0, lastScore = null;
  const read = (n) => V.get(n);
  const clock = () => (cfg.time > 0 ? Math.max(0, cfg.time - M.clock) : M.clock);
  // corner widgets keep out of the core HUD's reserved areas (HudLayout.reserved, W4K): a top corner widget moves below the core stack,
  // a bottom corner widget above it, when it would start inside that region's box
  function keepOut(pl, a, res) {
    const box = res.find((r) => r.region === a); if (!box) return pl;
    const left = a === 'tl' || a === 'bl', top = a === 'tl' || a === 'tr';
    const hx = left ? pl.left < box.l + box.w : pl.left > box.l; if (!hx) return pl;
    if (top && pl.top < box.t + box.h + 6) return { ...pl, top: Math.round(box.t + box.h + 6) };
    if (!top && pl.top > box.t - 6) return { ...pl, top: Math.round(box.t - 6) };
    return pl;
  }
  // the lettering itself is made larger or smaller (--s), so that it stays sharp
  function put(w, pl, size) {
    const key = `${pl.left}|${pl.top}|${pl.tf}`; if (key === w.place) return; const tf = pl.tf.replace(/ scale.*/, '');
    w.place = key; Object.assign(w.el.style, { left: pl.left + 'px', top: pl.top + 'px', transform: tf, transformOrigin: pl.origin }); w.el.style.setProperty('--tf', tf); w.el.style.setProperty('--s', SIZE_K[size] || 1);
  }
  function syncWidgets(W, H, k, force) {
    let res = null; const stacks = [];
    for (const e of M.hudParts) {
      let w = widgets.get(e);
      if (!w) { const el = document.createElement('div'); el.className = 'md-w'; root.append(el); w = { el, key: null, type: e.part.type, place: '' }; widgets.set(e, w); }
      const s = e.spec();
      let show = !e.inactive;
      if (show && w.type === 'md_hud_message') {
        if (s.show === 'signal') show = !!ctx.signals?.get?.(s.channel || 'A');
        else if (s.show === 'var') show = testVar(read(s.var || 'Score'), s.op, s.value);
        else if (s.show === 'start') show = (ctx.time || 0) < 6;
      }
      if (w.el.style.display !== (show ? '' : 'none')) w.el.style.display = show ? '' : 'none';
      if (!show) continue;
      const r = widgetHTML(w.type, s, read, { clock, counting: cfg.time > 0 });
      if (r.key !== w.key || force) {
        const bump = w.key != null && w.type === 'md_hud_counter' && r.key !== w.key;
        w.key = r.key; w.el.className = 'md-w ' + r.cls; w.el.innerHTML = r.html;
        if (bump) { w.el.classList.remove('bump'); void w.el.offsetWidth; w.el.classList.add('bump'); }
      }
      let pl = placeStyle(s, W, H, k); const an = s.anchor || 'tc';
      const edge = /^[tb]/.test(an), side = /[lr]$/.test(an);
      if (!edge) { put(w, pl, s.size); continue; }
      const was = pl.top; if (side) { if (!res) { try { res = HudLayout.reserved(W, H); } catch (err) { res = []; } } pl = keepOut(pl, an, res); }
      stacks.push({ w, an, size: s.size, was, pl });
    }
    // the ones below a widget that moved out of the way, or that is larger than the space left for it, make room for it, with the space
    // between them as the maker left it. Two in the same place (shown in turn) stay there
    for (const an of new Set(stacks.map((c) => c.an))) {
      const dir = an[0] === 't' ? 1 : -1, list = stacks.filter((c) => c.an === an).sort((a, b) => (a.was - b.was) * dir);
      for (const c of list) { c.h = c.w.el.offsetHeight; c.wide = c.w.el.offsetWidth; }
      list.forEach((c, i) => {
        for (const p of list.slice(0, i)) {
          const apart = Math.abs(p.pl.left - c.pl.left), beside = an[1] === 'c' ? apart >= (p.wide + c.wide) / 2 : apart >= ((p.pl.left < c.pl.left) === (an[1] === 'l') ? p.wide : c.wide);
          if (!p.h || !c.h || beside || (c.was - p.was) * dir < 20 * k) continue;
          const least = p.pl.top + dir * p.h; if ((c.pl.top - least) * dir >= 0) continue;
          const kept = c.was + p.pl.top - p.was; c.pl = { ...c.pl, top: Math.round(dir > 0 ? Math.max(kept, least) : Math.min(kept, least)) };
        }
        put(c.w, c.pl, c.size);
      });
    }
    for (const [e, w] of widgets) if (!M.hudParts.has(e)) { w.el.remove(); widgets.delete(e); }
  }
  let autoKey = '';
  function syncAuto() {
    if (!auto) return;
    const parts = [];
    if (cfg.time > 0 || cfg.on) { const t = clock(); const warn = cfg.time > 0 && t <= 10 && M.running; parts.push(`<div class="md-chip${warn ? ' warn' : ''}">${mdIconSVG('clock', 18, warn ? '#ff8a8a' : '#fff')}${M.sudden ? 'SUDDEN DEATH' : fmtClock(t)}</div>`); }
    const sc = M.score('player');
    if (cfg.win === 'collect') parts.push(`<div class="md-chip">${mdIconSVG(cfg.what === 'star' ? 'star' : cfg.what === 'key' ? 'flag' : 'coin', 18, '#ffd23f')}${M.stats.collected}<small>/ ${cfg.target}</small></div>`);
    else if (M.scoring || cfg.win === 'score' || cfg.win === 'best' || cfg.win === 'versus') {
      const tgt = cfg.win === 'score' ? `<small>/ ${cfg.target}</small>` : cfg.win === 'best' ? `<small>${sc >= cfg.medals[2] ? 'gold!' : 'next ' + (cfg.medals.find((m) => sc < m) ?? '')}</small>` : '';
      const rv = M.usesRival ? `<span class="vs">:</span><span class="rv">${M.score('rival')}</span>` : '';
      parts.push(`<div class="md-chip">${mdIconSVG(cfg.scoreVar === 'Gold' ? 'coin' : 'star', 18, '#ffd23f')}${sc}${rv}${tgt}</div>`);
    }
    if (cfg.win === 'survive' || cfg.win === 'last') { const d = V.get('Defeated'); if (d) parts.push(`<div class="md-chip">${mdIconSVG('skull', 18, '#ffd23f')}${d}</div>`); }
    if (cfg.lives > 0) { let h = ''; for (let i = 0; i < cfg.lives; i++) h += `<span style="opacity:${i < M.lives ? 1 : 0.25}">${mdIconSVG('heart', 17, '#ff5d73')}</span>`; parts.push(`<div class="md-chip">${h}</div>`); }
    if (cfg.rounds > 1) { let h = ''; for (const r of M.rounds) h += `<span class="pip ${r.won ? 'w' : r.won === false ? 'l' : ''}"></span>`; for (let i = M.rounds.length; i < cfg.rounds; i++) h += '<span class="pip"></span>'; parts.push(`<div class="md-chip"><small>Round ${M.round}</small>${h}</div>`); }
    if (cfg.combo.on && M.combo.n >= 2) parts.push(`<div class="md-chip" style="color:#ff9a2e">x${Math.min(cfg.combo.max, M.combo.n)}</div>`);
    const k = parts.join(''); if (k !== autoKey) { autoKey = k; auto.innerHTML = k; }
    if (lastScore !== null && sc > lastScore) { const c = auto.children[cfg.time > 0 || cfg.on ? 1 : 0]; if (c) { c.classList.remove('bump'); c.animate?.([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); } }
    lastScore = sc;
  }
  const cam = () => ctx.camera?.camera || null;
  const api = {
    frame(dt) {
      const k = Math.max(0.6, Math.min(1.6, Math.min(innerWidth / 1280, innerHeight / 720))), z = hudScale(), W = innerWidth / z, H = innerHeight / z; // Settings > HUD size enlarges everything in here, so places are given in its own units
      syncWidgets(W, H, k, W !== lastW || H !== lastH); lastW = W; lastH = H;
      syncAuto();
      if (banT > 0) { banT -= dt; if (banT <= 0) banner.classList.remove('on'); }
      if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.classList.remove('on'); }
      if (beat && ctx.beat) { const ph = ctx.beat.phase; const r = beat.firstChild; const s = 1 + Math.max(0, 1 - ph * 4) * 0.35; r.style.transform = `scale(${s.toFixed(3)})`; r.classList.toggle('beat', ph < 0.12 || ph > 0.9); }
      const c = cam();
      for (let i = flies.length - 1; i >= 0; i--) {
        const f = flies[i]; f.t += dt; const a = f.t / f.life;
        if (a >= 1 || !c) { f.el.remove(); flies.splice(i, 1); continue; }
        _p.copy(f.pos); _p.y += a * 1.2; _p.project(c);
        if (_p.z > 1) { f.el.style.opacity = '0'; continue; }
        f.el.style.left = ((_p.x * 0.5 + 0.5) * W).toFixed(1) + 'px'; f.el.style.top = ((-_p.y * 0.5 + 0.5) * H).toFixed(1) + 'px';
        f.el.style.opacity = String(a < 0.15 ? a / 0.15 : 1 - Math.max(0, (a - 0.6) / 0.4)); f.el.style.transform = `translate(-50%,-50%) scale(${(1 + Math.max(0, 0.25 - a) * 1.6).toFixed(2)})`;
      }
    },
    banner(title, sub = '', color = '#ffd23f', secs = 1.6) { banner.firstChild.textContent = title; banner.firstChild.style.color = color; banner.lastChild.textContent = sub; banner.lastChild.style.display = sub ? '' : 'none'; banner.classList.add('on'); banT = secs; },
    count(n) { count.textContent = String(n); count.style.color = n === 'GO!' ? '#ffd23f' : '#fff'; count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); },
    pop(text, color = '#fff') { pop.textContent = text; pop.style.color = color; pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go'); },
    beatPop(grade) { if (!beat) return; const g = beat.lastChild; g.textContent = grade === 'perfect' ? 'Perfect!' : grade === 'good' ? 'Good' : 'Miss'; g.style.color = grade === 'perfect' ? '#ffd23f' : grade === 'good' ? '#7dff9a' : '#ff8a8a'; g.classList.remove('go'); void g.offsetWidth; g.classList.add('go'); },
    worldPop(text, color, pos) { if (!pos || flies.length > 10) return; const el = document.createElement('div'); el.className = 'md-fly'; el.textContent = text; el.style.color = color || '#fff'; el.style.opacity = '0'; root.append(el); flies.push({ el, pos: pos.clone ? pos.clone() : new THREE.Vector3(pos[0], pos[1], pos[2]), t: 0, life: 1.1 }); },
    scorePop(team, pts, pos) { if (pos) api.worldPop((pts > 0 ? '+' : '') + pts, team === 'rival' ? '#ff8a8a' : '#ffd23f', pos); },
    toast(text) { toastEl.innerHTML = esc(text); toastEl.classList.add('on'); toastT = 1.8; },
    over() { banner.classList.remove('on'); },
    dispose() { try { unreg(); unreach(); } catch (e) {} drawn.stop(); root.remove(); widgets.clear(); flies.length = 0; },
  };
  void cssColor;
  return api;
}

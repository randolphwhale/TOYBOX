// W3-08 RPG HUD: status card (level, HP, XP, buffs, unspent points, journal key), tracked quest with a direction arrow, loot feed,
// banners (level up / quest / party / big loot), floating damage numbers, enemy level badges and the optional minimap.
// createRpgHud(ctx, rpg) -> { frame(dt), openBook(tab), dispose() } ; DOM only (node: returns a no-op).
// Placement goes through ui/hud/layout.js (HudLayout.register: 'tl' slot rpg, 'tr' slot rpgq, 'bl' slot rpgfeed, 'br' slot rpgmini).
// The journal opens on the 'journal' action when Bindings has one (requested in HOOKS3), else on G; its keycap comes from the glyph
// helpers either way.
import { mirror } from '../handheld/mirror.js';
import * as THREE from 'three';
import { ensureRpgCss } from './css.js';
import { icon } from './icons.js';
import { openBook } from './book.js';
import { HudLayout } from '../hud/layout.js';
import { getBindings } from '../../input/Bindings.js';
import { glyph, keyLabel, codeHTML } from '../../input/glyphs.js';
import { anyOpen } from '../../input/uiStack.js';
import { STATS, xpToNext, RARITY } from '../../kits/rpg/data/stats.js';
import { stepSentence } from '../../kits/rpg/data/quests.js';
import { CONSUMABLE } from '../../kits/rpg/data/items.js';

const NOOP = { frame() {}, openBook() { return null; }, dispose() {}, el: null };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const _p = new THREE.Vector3();
// a colour light enough to read on the dark edge that lettering over the picture has
const light = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return '#fff'; const n = parseInt(m[1], 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * 0.6).toString(16).padStart(2, '0')).join(''); };
export function journalCodes() {
  try { const c = getBindings()?.codesFor?.('journal', 'foot'); if (Array.isArray(c) && c.length) return c; } catch (e) {}
  return ['KeyG'];
}
export function journalKeyHTML() {
  try { const g = glyph('journal'); if (g && g !== '?') return codeHTML(journalCodes()[0], { size: 'inline' }); } catch (e) {}
  try { return codeHTML(journalCodes()[0], { size: 'inline' }); } catch (e) { return '<kbd>' + esc(keyLabel(journalCodes()[0])) + '</kbd>'; }
}
let regs = null;
function registerLayout() {
  if (regs) return;
  regs = [];
  try { regs.push(HudLayout.register?.('tl', 'rpg', '.rpg-hud .rpg-card')); } catch (e) {}
  try { regs.push(HudLayout.register?.('tr', 'rpgq', '.rpg-hud .rpg-quest:not(.hide)')); } catch (e) {}
  try { regs.push(HudLayout.register?.('bl', 'rpgfeed', '.rpg-hud .rpg-feed', { test: (el) => el.childElementCount > 0 })); } catch (e) {}
  try { regs.push(HudLayout.register?.('br', 'rpgmini', '.rpg-hud .rpg-mini')); } catch (e) {}
}

export function createRpgHud(ctx, rpg) {
  if (typeof document === 'undefined' || !document.body || document.__qaStub) return NOOP;
  ensureRpgCss(); registerLayout();
  const host = document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'rpg-hud';
  root.innerHTML = `
    <div class="rpg-card"><div class="rpg-lv"><small>LV</small><b>1</b><i></i></div>
      <div class="rpg-bars"><div class="rpg-hp"><div class="t"></div><div class="f"></div><span></span></div><div class="rpg-xp"><div class="f"></div></div>
      <div class="rpg-row"><div class="rpg-buffs"></div><span class="kh"></span></div></div></div>
    <div class="rpg-quest hide"><h4>${icon('flag', 14)}<span class="qn"></span><i class="arr"></i></h4><p></p><div class="pr"><div class="bar"><i></i></div><span class="pn"></span><span class="d"></span></div></div>
    <div class="rpg-feed"></div><div class="rpg-banner"><b></b><span></span></div><div class="rpg-float hh-keep"><div class="rpg-nums"></div><div class="rpg-badges"></div></div>`;
  host.appendChild(root); const float = root.querySelector('.rpg-float'), drawn = mirror(root, { hud: true }), over = mirror(float, { hud: true }); // what follows the figures moves on every picture, so it is drawn by itself
  const $ = (s) => root.querySelector(s);
  const el = { lv: $('.rpg-lv'), lvN: $('.rpg-lv b'), pts: $('.rpg-lv i'), hp: $('.rpg-hp'), hpF: $('.rpg-hp .f'), hpT: $('.rpg-hp .t'), hpS: $('.rpg-hp span'), xpF: $('.rpg-xp .f'),
    buffs: $('.rpg-buffs'), kh: $('.rpg-row .kh'), q: $('.rpg-quest'), qn: $('.rpg-quest .qn'), qp: $('.rpg-quest p'), qbar: $('.rpg-quest .bar i'), qpn: $('.rpg-quest .pn'), qd: $('.rpg-quest .d'), arr: $('.rpg-quest .arr'),
    feed: $('.rpg-feed'), ban: $('.rpg-banner'), banB: $('.rpg-banner b'), banS: $('.rpg-banner span'), nums: $('.rpg-nums'), badges: $('.rpg-badges') };
  let mini = null;
  if (rpg.cfg.minimap) { mini = document.createElement('canvas'); mini.className = 'rpg-mini'; mini.width = 150; mini.height = 150; float.appendChild(mini); }
  el.kh.innerHTML = journalKeyHTML() + icon('book', 16);
  const S = rpg.state, R = rpg.R;
  let lastLv = S.lvl, lastKey = '', banT = 0, bookOpen = null;
  const numPool = [], badgePool = new Map();
  // journal key (keydown on window; never while a modal / text field has the keys)
  const onKey = (e) => {
    if (e.repeat || bookOpen || anyOpen()) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!journalCodes().includes(e.code)) return;
    if (!ctx.player || ctx.player.dead) return;
    e.preventDefault(); api.openBook();
  };
  addEventListener('keydown', onKey);
  function statusFrame() {
    const hp = rpg.hp, max = rpg.maxHp; const f = max ? Math.max(0, Math.min(1, hp / max)) : 1;
    el.hpF.style.transform = `scaleX(${f})`; el.hpT.style.transform = `scaleX(${f})`; el.hpS.textContent = `${Math.ceil(hp)} / ${max}`;
    el.hp.classList.toggle('low', f > 0 && f <= 0.25);
    const need = xpToNext(S.lvl); el.xpF.style.transform = `scaleX(${S.lvl >= rpg.cfg.cap ? 1 : Math.min(1, S.xp / need)})`;
    if (S.lvl !== lastLv) { el.lvN.textContent = S.lvl; el.lv.classList.remove('pop'); void el.lv.offsetWidth; el.lv.classList.add('pop'); lastLv = S.lvl; }
    else if (el.lvN.textContent !== String(S.lvl)) el.lvN.textContent = S.lvl;
    const pts = S.pts + S.skillPts; el.pts.textContent = pts; el.pts.classList.toggle('on', pts > 0);
    const bk = R.buffs.map((b) => b.id + Math.ceil(b.left)).join(',');
    if (bk !== lastKey) { lastKey = bk; el.buffs.innerHTML = R.buffs.slice(0, 5).map((b) => `<span title="${esc(b.label || b.id)}">${icon(b.meal ? 'meal' : 'brew', 12)}${Math.ceil(b.left)}s</span>`).join(''); }
  }
  let lastQ = '';
  function questFrame() {
    const id = S.tracked; const s = id && rpg.curStep(id); const def = id && rpg.quests.get(id);
    if (!s || !def) { el.q.classList.add('hide'); lastQ = ''; return; }
    el.q.classList.remove('hide');
    const q = S.quests[id]; const need = +s.n || 0; const key = id + ':' + q.i + ':' + q.n + ':' + Math.floor(q.t || 0);
    if (key !== lastQ) {
      if (lastQ && lastQ.split(':')[1] !== String(q.i) && lastQ.split(':')[0] === id) { el.q.classList.remove('flash'); void el.q.offsetWidth; el.q.classList.add('flash'); }
      lastQ = key; el.qn.textContent = def.name; el.qp.innerHTML = md(stepSentence(s));
      let frac = null, txt = '';
      if (['collect', 'defeat', 'make', 'catch', 'win', 'photo', 'donate', 'decorate'].includes(s.type) && need > 1) { frac = q.n / need; txt = `${q.n} / ${need}`; }
      if (s.type === 'survive') { frac = (q.t || 0) / (+s.time || 30); txt = `${Math.floor(q.t || 0)} / ${s.time || 30} s`; }
      if (s.type === 'goto' && +s.time > 0) { frac = 1 - (q.t || 0) / +s.time; txt = `${Math.max(0, Math.ceil(+s.time - (q.t || 0)))} s left`; }
      el.qbar.parentElement.style.display = frac == null ? 'none' : ''; if (frac != null) el.qbar.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
      el.qpn.textContent = txt;
    }
    const tgt = rpg.stepTarget(s); const p = ctx.player; const cam = ctx.camera;
    if (tgt?.pos && p) {
      const dx = tgt.pos.x - p.pos.x, dz = tgt.pos.z - p.pos.z; const d = Math.hypot(dx, dz);
      let fx = Math.sin(p.yaw || 0), fz = Math.cos(p.yaw || 0);
      const c3 = cam?.camera; if (c3?.getWorldDirection) { c3.getWorldDirection(_p); const l = Math.hypot(_p.x, _p.z); if (l > 1e-4) { fx = _p.x / l; fz = _p.z / l; } }
      const a = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz); // clockwise from straight ahead (screen up)
      el.arr.style.display = ''; el.arr.style.setProperty('--hh-v', Math.round((a * 36) / Math.PI) * 5 - 90); el.qd.textContent = d > 2 ? Math.round(d) + ' m' : 'here';
    } else { el.arr.style.display = 'none'; el.qd.textContent = ''; }
  }
  function feedFrame(dt) {
    while (R.feed.length) { const f = R.feed.shift(); const d = document.createElement('div'); d.textContent = f.text; d.style.color = light(f.color); d._t = 0; el.feed.prepend(d); while (el.feed.childElementCount > 6) el.feed.lastChild.remove(); }
    for (const d of [...el.feed.children]) { d._t = (d._t || 0) + dt; if (d._t > 3.2 && !d.classList.contains('out')) d.classList.add('out'); if (d._t > 3.7) d.remove(); }
  }
  function bannerFrame(dt) {
    if (banT > 0) { banT -= dt; return; }
    const b = R.banners.shift(); if (!b) return;
    el.banB.textContent = b.title; el.banS.textContent = b.sub || ''; el.banS.style.display = b.sub ? '' : 'none';
    el.ban.className = 'rpg-banner k-' + (b.kind || 'level'); void el.ban.offsetWidth; el.ban.classList.add('on'); banT = 2.2;
  }
  const W = () => innerWidth, H = () => innerHeight;
  function project(v) { const cam = ctx.camera?.camera; if (!cam) return null; _p.copy(v).project(cam); if (_p.z > 1 || _p.z < -1) return null; return { x: (_p.x * 0.5 + 0.5) * W(), y: (-_p.y * 0.5 + 0.5) * H() }; }
  function numsFrame(dt) {
    while (R.nums.length) {
      const n = R.nums.shift(); let s = numPool.find((x) => !x._on);
      if (!s) { if (numPool.length > 40) continue; s = document.createElement('div'); s.className = 'rpg-num'; el.nums.appendChild(s); numPool.push(s); }
      s._on = true; s._t = 0; s._p = n.pos; s._dx = (Math.random() - 0.5) * 40; s.textContent = n.text; s.className = 'rpg-num ' + (n.kind || ''); s.style.display = '';
    }
    for (const s of numPool) {
      if (!s._on) continue; s._t += dt; const life = s.classList.contains('crit') ? 1.1 : 0.85;
      if (s._t > life) { s._on = false; s.style.display = 'none'; continue; }
      const q = project(s._p); if (!q) { s.style.opacity = 0; continue; }
      const k = s._t / life; const pop = s._t < 0.12 ? 0.6 + (s._t / 0.12) * 0.7 : 1.3 - Math.min(0.3, (s._t - 0.12) * 1.2);
      s.style.opacity = String(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
      s.style.transform = `translate(${q.x + s._dx * k - 20}px,${q.y - 40 * k - 50 * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5)}px) scale(${pop})`;
    }
  }
  function badgesFrame() {
    if (!rpg.cfg.badges) return;
    const p = ctx.player; const seen = new Set();
    if (p) for (const [e, info] of R.enemies) {
      if (e.dead || e.dying || e.inactive || e.alive === false) continue;
      if (e.pos.distanceToSquared(p.pos) > 24 * 24) continue;
      const h = (e.body?.height ?? 1.2) * (e.scale?.y || 1);
      const q = project(_p.set(e.pos.x, e.pos.y + h + 0.45, e.pos.z).clone()); if (!q) continue;
      let b = badgePool.get(e);
      if (!b) { b = document.createElement('div'); b.className = 'rpg-badge'; b.innerHTML = '<span class="lv"></span><span class="hb"><i></i></span>'; el.badges.appendChild(b); badgePool.set(e, b); b._k = ''; }
      seen.add(e);
      const danger = info.lvl >= rpg.level + 5; const frac = Math.max(0, Math.min(1, (e.hp || 0) / (info.maxHp || 1)));
      const k = info.lvl + info.rank + danger + Math.round(frac * 40);
      if (k !== b._k) { b._k = k; b.className = 'rpg-badge ' + info.rank + (danger ? ' danger' : ''); b.firstChild.innerHTML = (danger ? icon('skull', 11) : info.rank === 'boss' ? icon('skull', 11) : '') + (info.rank === 'elite' ? '★ ' : '') + 'Lv ' + info.lvl; b.lastChild.classList.toggle('full', frac >= 0.999); b.lastChild.firstChild.style.width = Math.round(frac * 100) + '%'; }
      const d = Math.sqrt(e.pos.distanceToSquared(p.pos)); const sc = Math.max(0.7, Math.min(1.1, 14 / Math.max(6, d)));
      b.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-100%) scale(${sc})`; b.style.display = '';
    }
    for (const [e, b] of badgePool) if (!seen.has(e)) { if (e.dead || e.alive === false || !R.enemies.has(e)) { b.remove(); badgePool.delete(e); } else b.style.display = 'none'; }
  }
  function miniFrame() {
    if (!mini) return; const g = mini.getContext('2d'); const p = ctx.player; if (!g || !p) return;
    const M = rpg.map; const sc = 150 / 60; g.clearRect(0, 0, 150, 150); g.save(); g.fillStyle = '#5b3a2b'; g.beginPath(); g.arc(75, 75, 74, 0, 7); g.fill(); g.fillStyle = '#fff8e6'; g.beginPath(); g.arc(75, 75, 71, 0, 7); g.fill(); g.fillStyle = '#8fc6e8'; g.beginPath(); g.arc(75, 75, 64, 0, 7); g.fill(); g.clip(); g.translate(75, 75);
    const toS = (x, z) => [(x - p.pos.x) * sc, (z - p.pos.z) * sc];
    const fog = rpg.fog(); g.fillStyle = '#6cc24a';
    for (let cz = 0; cz < M.nz; cz++) for (let cx = 0; cx < M.nx; cx++) { if (rpg.cfg.fog && !fog[cz * M.nx + cx]) continue; const [x, y] = toS(M.x0 + cx * M.cell, M.z0 + cz * M.cell); if (x > 80 || y > 80 || x < -80 - M.cell * sc || y < -80 - M.cell * sc) continue; g.fillRect(x, y, M.cell * sc + 0.5, M.cell * sc + 0.5); }
    for (const pin of rpg.pins()) { const [x, y] = toS(pin.pos.x, pin.pos.z); if (Math.hypot(x, y) > 72) continue; g.fillStyle = pin.kind === 'quest' || pin.kind === 'ready' ? '#7dff9a' : pin.kind === 'giver' ? '#ffd23f' : pin.kind === 'chest' ? '#ffb02e' : '#9fe6ff'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    g.rotate(-(p.yaw || 0) + Math.PI); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(-5, 6); g.closePath(); g.fill(); g.restore();
  }
  const api = {
    el: root,
    frame(dt) {
      if (!root.isConnected) host.appendChild(root);
      try { statusFrame(); questFrame(); feedFrame(dt); bannerFrame(dt); numsFrame(dt); badgesFrame(); miniFrame(); } catch (e) { console.error('[rpg hud]', e); }
      if (bookOpen?.refresh) bookOpen.refresh(dt);
    },
    openBook(tab) {
      if (bookOpen) return bookOpen;
      bookOpen = openBook(ctx, rpg, { tab, onClose: () => { bookOpen = null; } });
      return bookOpen;
    },
    get book() { return bookOpen; },
    dispose() { removeEventListener('keydown', onKey); try { bookOpen?.close?.(); } catch (e) {} over.stop(); drawn.stop(); root.remove(); },
  };
  return api;
}
export { RARITY, STATS, CONSUMABLE };

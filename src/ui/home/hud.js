// W3-07 Home: the cosy HUD. createHomeHud(H) -> { dirty(), frame(dt), toast(text), banner(title, sub), fade(cb), catchCard(o),
//   fishing(F | null), fishingCue(name), timingGame({title, rounds, onDone(score)}), dispose() }
// Status pill (day, time, weather, sparks), the interact prompt ('{action} Talk to Pippa', glyphs from the player's bindings),
// tool hints, villager speech bubbles over heads, the fishing meters (cast power, bite flash, tension + catch progress, fight cues),
// the catch card, toasts, the day banner, the sleep fade and the arcade / hoop timing game. Headless (no DOM): a quiet stub with
// the same API (fade runs its callback at once, timing games score 0).
import { mirror } from '../handheld/mirror.js';
import { promptWord } from '../../input/pressPrompt.js';
import { HudLayout } from '../hud/layout.js';
import { Flag } from '../handheld/flag.js';
import * as THREE from 'three';
import { actionKbd, panelNav, hintHTML } from '../hud/menunav.js';
import { ensureHomeCss } from './decorui.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WX = { clear: ['sun', 'Sunny'], rain: ['rain', 'Rain'], storm: ['storm', 'Storm'], snow: ['snow', 'Snow'], fog: ['fog', 'Fog'], wind: ['wind', 'Breezy'] };
// the weather as a little picture
const WXP = { sun: '<circle cx="12" cy="12" r="5" fill="#ffc02e"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="#ff9a1e" stroke-width="2.4" stroke-linecap="round"/>', rain: '<path d="M7 13a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10 1 3.5 3.5 0 0 1 0 7z" fill="#a9b8cc"/><path d="M8 16l-1 4M12.500 16l-1 4M17 16l-1 4" stroke="#3f8cff" stroke-width="2.2" stroke-linecap="round"/>', storm: '<path d="M7 13a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10 1 3.5 3.5 0 0 1 0 7z" fill="#7f8aa8"/><path d="M13 12l-4 6h3l-1 4 5-6h-3l2-4z" fill="#ffc02e"/>', snow: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9" stroke="#58b8e8" stroke-width="2.6" stroke-linecap="round"/>', fog: '<path d="M4 8h16M4 12.500h16M4 17h16" stroke="#9aa8bc" stroke-width="2.8" stroke-linecap="round"/>', wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3" stroke="#4fb0a8" stroke-width="2.6" stroke-linecap="round" fill="none"/>' };
const WXI = (id) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none">${WXP[id]}</svg>`;
const CUE = { bite: 'Bite!', hook: 'Hooked!', run: 'It\'s running! Steer against it', leap: 'It leaps! Press now!', yank: 'Yank!', flip: 'Zig! Steer the other way', rest: 'It rests: reel now!', pull: 'It pulls hard: ease off!' };
const TOOL_HINT = { rod: ['attack', 'Cast'], net: ['attack', 'Swing'], shovel: ['attack', 'Dig'], can: ['attack', 'Water'] };
globalThis.__hmExtraCss = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.hm-hud{position:fixed;inset:0;pointer-events:none;z-index:30;color:#5b3a2b;font-size:15u} .hm-hud .hh-keep{z-index:1} .hm-stat{position:absolute;top:var(--hz-hmday,8u);left:50%;transform:translateX(-50%);white-space:nowrap;padding:4u 10u 8u;display:flex;gap:9u;align-items:center;font-size:15u;--hh:card #fffaf0 paper 8} .hm-stat span{display:flex;gap:3u;align-items:center} .hm-stat b{font-weight:400} .hm-stat svg{width:16u;height:16u}
html:has(.hud .hn-dlg:not(.tb-hidden)) .hm-hud :is(.hm-tool,.hm-prompt){display:none!important}
.hm-prompt{position:absolute;left:50%;bottom:var(--hz-homeAction,112px);transform:translateX(-50%);display:none} .hm-tool{position:absolute;left:50%;bottom:var(--hz-homeTool,76px);transform:translateX(-50%);color:#fff;font-size:15u;display:none;align-items:center;gap:4u;white-space:nowrap;--hh-text:bare}
.hm-toasts{position:absolute;left:0;right:0;bottom:var(--hz-homeMessages,160px);display:flex;flex-direction:column;gap:4u;align-items:center} .hm-toast{padding:4u 12u 8u;animation:hmIn .25s ease-out;max-width:80vw;text-align:center;font-size:15.5u;--hh:card #fffaf0 paper 8} @keyframes hmIn{from{transform:translateY(8u);opacity:0}}
.hm-bubs{position:absolute;inset:0;z-index:-1} .hm-bubble{position:absolute;transform:translate(-50%,-100%);padding:3u 9u 7u;font-size:14u;white-space:nowrap;--hh:card #fffaf0 paper 8} .hm-banner{position:absolute;left:0;right:0;top:22%;text-align:center;color:#fff;display:none} .hm-banner *{--hh-text:bare} .hm-banner .t{font-size:38u;font-weight:800} .hm-banner .s{font-size:19u;margin-top:7u}
.hm-fade{position:absolute;inset:0;opacity:0;transition:opacity .5s;z-index:5;--hh:veil #120a1a 1}
.hm-card{--u:var(--u0);position:absolute;left:50%;top:86u;transform:translateX(-50%);width:max-content;min-width:170u;max-width:260u;padding:14u 20u 16u;text-align:center;display:none;animation:hmIn .3s ease-out;--hh:sheet gold stars 0} .hm-card .nm{font-size:23u;font-weight:800;margin-bottom:4u} .hm-card .tg{display:inline-block;padding:2u 7u 5u;margin:2u;font-size:13.5u;color:#fff;--hh:btn bg 5} .hm-card .fx{font-size:14u;line-height:1.1;color:#8f6d5b;margin-top:5u}
.hm-fish{position:absolute;left:0;right:0;margin:0 auto;bottom:62u;width:190u;display:none;text-align:center} .hm-bar{height:13u;margin:4u 0;--hh:sunk #ecd8ae 7} .hm-bar i{display:block;height:100%;width:0;--hh:plain leaf 7} .hm-bar.t i{--hh:plain red 7} .hm-fish .lb{color:#fff;font-size:15u;white-space:nowrap;--hh-text:bare} .hm-fish .lb>*{--hh-text:plain} .hm-fish .cue{font-size:25u;font-weight:800;color:#ffd84a;min-height:29u;--hh-text:bare}
.hm-tg{--u:var(--u0);position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);width:280u;padding:15u 21u 17u;text-align:center;display:none;pointer-events:auto;--hh:sheet teal stars 0} .hm-tg .hd{font-size:21u;font-weight:800;margin-bottom:4u} .hm-tg .rs{min-height:19u;font-size:17u;font-weight:800;color:#c4283f} .hm-tg .trk{position:relative;height:19u;margin:9u 0;--hh:sunk #ecd8ae 9} .hm-tg .zn{position:absolute;top:0;bottom:0;--hh:plain leaf 9} .hm-tg .mk{position:absolute;top:-3u;width:6u;height:26u;margin-left:-3u;--hh:btn red 3}
`;

export function createHomeHud(H) {
  const ctx = H.ctx; const { RARITY_LABEL = {}, PATTERNS = {} } = H.data || {};
  if (!hasDom()) {
    return { headless: true, toasts: [], cards: [], cues: [], dirty() {}, frame() {}, toast(t) { this.toasts.push(t); if (this.toasts.length > 50) this.toasts.shift(); }, banner() {}, fade(cb) { try { cb?.(); } catch (e) { console.error(e); } },
      catchCard(o) { this.cards.push(o); if (this.cards.length > 50) this.cards.shift(); }, fishing() {}, fishingCue(c) { this.cues.push(c); if (this.cues.length > 50) this.cues.shift(); }, timingGame(o) { try { o?.onDone?.(0); } catch (e) {} }, dispose() {} };
  }
  const d = document; ensureHomeCss(d);
  const root = d.createElement('div'); root.className = 'hm-hud'; root.setAttribute('data-home', 'hud');
  root.innerHTML = `<div class="hm-stat"></div><div class="hm-toasts"></div><div class="hm-tool"></div><div class="hm-prompt hh-keep"></div><div class="hm-banner"><div class="t"></div><div class="s"></div></div>
    <div class="hm-card"></div><div class="hm-fish"><div class="cue"></div><div class="lb a"></div><div class="hm-bar p"><i></i></div><div class="lb b"></div><div class="hm-bar t"><i></i></div></div><div class="hm-tg"></div><div class="hm-fade"></div><div class="hm-bubs"></div>`;
  (d.getElementById('ui') || d.body).appendChild(root); const drawn = mirror(root, { hud: true }); let off = null; try { off = HudLayout.register('tc', 'hmday', '.hm-hud .hm-stat'); } catch (e) {}
  const $ = (s) => root.querySelector(s);
  const stat = $('.hm-stat'), prompt = $('.hm-prompt'), flag = new Flag(), tool = $('.hm-tool'), toasts = $('.hm-toasts'), banner = $('.hm-banner'), card = $('.hm-card'), fish = $('.hm-fish'), fade = $('.hm-fade'), bubs = $('.hm-bubs'), tg = $('.hm-tg');
  prompt.append(flag.el);
  let dirty = true, statT = 0, cardT = 0, bannerT = 0, cueT = 0, lastPrompt = '', lastTool = '', toolT = 0, F = null;
  const bubbleEls = new Map();
  const _p = new THREE.Vector3();
  const hud = {
    dirty() { dirty = true; },
    toast(t) { const el = d.createElement('div'); el.className = 'hm-toast'; el.textContent = t; toasts.appendChild(el); while (toasts.children.length > 3) toasts.firstChild.remove(); setTimeout(() => el.remove(), 2800); },
    banner(t, s = '') { banner.querySelector('.t').textContent = t; banner.querySelector('.s').textContent = s; banner.style.display = 'block'; bannerT = 2.6; },
    fade(cb) { fade.style.opacity = '1'; setTimeout(() => { try { cb?.(); } catch (e) { console.error(e); } setTimeout(() => { fade.style.opacity = '0'; }, 250); }, 520); },
    catchCard(o) {
      const col = { common: '#8a9a7a', uncommon: '#4a9ac8', rare: '#9a5ac8', legend: '#e8a020' }[o.rarity] || '#c48a52';
      const kindL = { fish: 'Fish', bug: 'Bug', find: 'Find', crop: 'Harvest', junk: 'Junk' }[o.kind] || '';
      card.innerHTML = `<div class="nm">${esc(o.name)}</div>
        ${kindL ? `<span class="tg" style="background:#c48a52">${kindL}</span>` : ''}${o.rarity ? `<span class="tg" style="background:${col}">${RARITY_LABEL[o.rarity] || o.rarity}</span>` : ''}
        ${o.size ? `<span class="tg" style="background:#5a8a6a">${o.size} cm${o.best ? ' (record!)' : ''}</span>` : ''}${o.isNew ? '<span class="tg" style="background:#e84a4a">New!</span>' : ''}
        ${o.fact ? `<div class="fx">${esc(o.fact)}</div>` : ''}${o.value ? `<div class="fx">Sells for ✦ ${o.value}</div>` : ''}`;
      card.style.display = 'block'; card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; cardT = 3.6;
    },
    fishing(f) { F = f; },
    fishingCue(c) { const el = fish.querySelector('.cue'); el.textContent = CUE[c] || ''; cueT = c === 'bite' ? 0.9 : 1.4; },
    timingGame: (o) => startTiming(o),
    frame(dt) {
      // status pill (4x a second)
      statT -= dt; if (dirty || statT <= 0) { statT = 0.25; dirty = false; const h = H.hour; const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 6) * 10; const wx = WX[H.weatherKind] || WX.clear;
        if (ctx.hud) ctx.hud.showSparks = true; /* the gem counter under the hearts shows them */ const own = !!H.ctx?.sky?.owns; stat.style.display = own ? 'none' : ''; stat.innerHTML = `${own ? '' : `<span><b>Day ${H.day}</b></span><span>${hh}:${String(mm).padStart(2, '0')}</span><span>${WXI(wx[0])}</span>`}`; }
      // prompt
      const busy = H.busy?.() && !H.act?.locked?.();
      const near = !busy && !F && !H.panelOpen && !H.decor?.active ? H.near : null;
      let ptxt = ''; if (near?.interact) { try { ptxt = promptWord(near.interact.label()); } catch (e) { ptxt = ''; } }
      if (ptxt !== lastPrompt) { lastPrompt = ptxt; if (ptxt) { prompt.style.display = 'block'; flag.set(ptxt); } else prompt.style.display = 'none'; }
      // tool hint
      let ttxt = ''; const t = H.act?.tool?.(); if (t && !busy && !H.panelOpen && !H.decor?.active && !F) { const [a, l] = TOOL_HINT[t] || []; if (a) ttxt = `${actionKbd(a)} ${l}`; }
      if (ttxt !== lastTool) { lastTool = ttxt; tool.innerHTML = ttxt; toolT = 6; }
      if (toolT > 0) toolT -= dt; tool.style.display = ttxt && toolT > 0 ? 'flex' : 'none'; // the key is a reminder, not a fixture
      // fishing meters
      if (F && !H.decor?.active) {
        fish.style.display = 'block'; const a = fish.querySelector('.lb.a'), b = fish.querySelector('.lb.b'); const bp = fish.querySelector('.p i'), bt = fish.querySelector('.t i'); const tb = fish.querySelector('.hm-bar.t'), pb = fish.querySelector('.hm-bar.p');
        if (F.st === 'charge') { a.textContent = 'Cast power'; bp.style.width = Math.round(F.charge * 100) + '%'; pb.style.display = 'block'; tb.style.display = 'none'; b.textContent = ''; }
        else if (F.st === 'reel') { a.textContent = `${PATTERNS[F.f?.pat] || 'Fish'}`; bp.style.width = Math.round(Math.max(0, Math.min(1, F.prog)) * 100) + '%'; pb.style.display = 'block'; tb.style.display = 'block'; bt.style.width = Math.round(Math.min(1, F.ten) * 100) + '%'; b.innerHTML = `${actionKbd('attack')} hold to reel, let go to ease`; }
        else if (F.st === 'wait' || F.st === 'nibble') { a.innerHTML = `Wait for the float to dip, then ${actionKbd('attack')}`; pb.style.display = 'none'; tb.style.display = 'none'; b.textContent = ''; }
        else if (F.st === 'bite') { a.innerHTML = `${actionKbd('attack')} Now!`; pb.style.display = 'none'; tb.style.display = 'none'; }
        else { a.textContent = ''; pb.style.display = 'none'; tb.style.display = 'none'; b.textContent = ''; }
      } else fish.style.display = 'none';
      if (cueT > 0) { cueT -= dt; if (cueT <= 0) fish.querySelector('.cue').textContent = ''; }
      if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.style.display = 'none'; }
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) banner.style.display = 'none'; }
      // villager bubbles
      const cam = ctx.camera?.camera; const seen = new Set();
      if (cam && !H.decor?.active) {
        const W = window.innerWidth, Hh = window.innerHeight;
        for (const c of H.list('villager')) {
          if (!c.bubble || !c.ent.object3D?.visible) continue;
          _p.set(c.ent.pos.x, c.ent.pos.y + 2.2 * (c.ent.scale?.y || 1), c.ent.pos.z).project(cam); if (_p.z > 1 || Math.abs(_p.x) > 1.1 || Math.abs(_p.y) > 1.1) continue;
          let el = bubbleEls.get(c); if (!el) { el = d.createElement('div'); el.className = 'hm-bubble'; bubs.appendChild(el); bubbleEls.set(c, el); }
          if (el.textContent !== c.bubble) el.textContent = c.bubble; el.style.left = ((_p.x + 1) / 2 * W) + 'px'; el.style.top = ((1 - _p.y) / 2 * Hh) + 'px'; seen.add(c);
        }
      }
      for (const [c, el] of bubbleEls) if (!seen.has(c)) { el.remove(); bubbleEls.delete(c); }
      tgFrame(dt);
    },
    dispose() { off?.(); tgStop(); drawn.stop(); root.remove(); },
  };
  // ---- timing game (arcade cabinet, mini hoop): a marker sweeps, stop it in the green
  let G = null;
  function startTiming(o = {}) {
    if (G || H.panelOpen) return;
    const nav = panelNav({ input: () => ctx.input, id: 'homeTiming', pointer: false, pause: false }); nav.open({ pointer: false });
    G = { o, nav, round: 0, rounds: o.rounds || 5, score: 0, t: 0, x: 0, dir: 1, zone: 0.4, w: 0.22, pause: 0, res: '' }; H.panelOpen = 'timing'; newRound(); tg.style.display = 'block'; drawTiming();
  }
  function newRound() { G.zone = 0.15 + Math.random() * 0.6; G.w = Math.max(0.08, 0.24 - G.round * 0.03); G.speed = 0.9 + G.round * 0.3; G.x = 0; G.dir = 1; }
  function drawTiming() { if (!G) return; tg.innerHTML = `<div class="hd">${esc(G.o.title || 'Timing')}</div><div>Round ${Math.min(G.round + 1, G.rounds)} / ${G.rounds} · Score ${G.score}</div>
      <div class="trk"><div class="zn" style="left:${G.zone * 100}%;width:${G.w * 100}%"></div><div class="mk" style="left:${G.x * 100}%"></div></div><div class="rs">${esc(G.res)}</div>
      <div>${hintHTML([['confirm', 'stop the marker'], ['back', 'quit']])}</div>`; }
  function tgFrame(dt) {
    if (!G) return; const k = G.nav.update(dt) || {};
    if (k.back) { finish(); return; }
    if (G.pause > 0) { G.pause -= dt; if (G.pause <= 0) { G.round++; G.res = ''; if (G.round >= G.rounds) { finish(); return; } newRound(); } drawTiming(); return; }
    G.x += G.dir * G.speed * dt; if (G.x > 1) { G.x = 1; G.dir = -1; } if (G.x < 0) { G.x = 0; G.dir = 1; }
    if (k.confirm) { const hit = G.x >= G.zone && G.x <= G.zone + G.w; if (hit) { G.score++; G.res = 'Nice!'; H.sfx?.('coin'); } else { G.res = 'Missed'; H.sfx?.('ui', { pitch: 0.6 }); } G.pause = 0.7; }
    const mk = tg.querySelector('.mk'); if (mk) mk.style.left = (G.x * 100) + '%';
  }
  function finish() { const g = G; tgStop(); try { g.o.onDone?.(g.score); } catch (e) { console.error(e); } }
  function tgStop() { if (!G) return; try { G.nav.close(); G.nav.dispose?.(); } catch (e) {} G = null; tg.style.display = 'none'; if (H.panelOpen === 'timing') H.panelOpen = null; }
  return hud;
}

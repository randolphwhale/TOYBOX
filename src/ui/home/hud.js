// W3-07 Home: the cosy HUD. createHomeHud(H) -> { dirty(), frame(dt), toast(text), banner(title, sub), fade(cb), catchCard(o),
//   fishing(F | null), fishingCue(name), timingGame({title, rounds, onDone(score)}), dispose() }
// Status pill (day, time, weather, sparks), the interact prompt ('{action} Talk to Pippa', glyphs from the player's bindings),
// tool hints, villager speech bubbles over heads, the fishing meters (cast power, bite flash, tension + catch progress, fight cues),
// the catch card, toasts, the day banner, the sleep fade and the arcade / hoop timing game. Headless (no DOM): a quiet stub with
// the same API (fade runs its callback at once, timing games score 0).
import * as THREE from 'three';
import { actionKbd, panelNav, hintHTML } from '../hud/menunav.js';
import { HudLayout } from '../hud/layout.js';
import { ensureHomeCss } from './decorui.js';

const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WX = { clear: ['☀', 'Sunny'], rain: ['☂', 'Rain'], storm: ['⚡', 'Storm'], snow: ['❄', 'Snow'], fog: ['☁', 'Fog'], wind: ['≋', 'Breezy'] };
const PH = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };
const CUE = { bite: 'BITE!', hook: 'Hooked!', run: 'It\'s running! Steer against it', leap: 'It leaps! Press now!', yank: 'Yank!', flip: 'Zig! Steer the other way', rest: 'It rests: reel now!', pull: 'It pulls hard: ease off!' };
const TOOL_HINT = { rod: ['attack', 'hold to cast, release to throw'], net: ['attack', 'swing the net (walk up slowly)'], shovel: ['attack', 'dig (try the star cracks)'], can: ['attack', 'water the plants in front of you'] };
globalThis.__hmExtraCss = `
.hm-hud{position:fixed;inset:0;pointer-events:none;z-index:30;font:700 14px/1.25 system-ui,sans-serif;color:#4a3020}
.hm-stat{position:absolute;top:var(--hz-homeStatus,16px);right:var(--hz-edge,12px);max-width:46vw;box-sizing:border-box;flex-wrap:wrap;justify-content:center;background:#fff8eae6;border:2px solid #c48a52;border-radius:999px;padding:4px 12px;display:flex;gap:10px;align-items:center;box-shadow:0 3px 10px #0003}
.hm-hud :is(.hm-tool,.hm-prompt){max-width:min(90vw,560px);white-space:normal;overflow-wrap:anywhere;text-align:center}
html:has(.hud .hn-dlg:not(.tb-hidden)) .hm-hud :is(.hm-tool,.hm-prompt){display:none!important}
.hm-stat b{color:#7a4a20}
.hm-stat span{white-space:nowrap}
@media(max-width:860px){.hm-stat{gap:4px 7px;padding:4px 9px;font-size:12px;border-radius:14px}}
.hm-prompt{position:absolute;left:50%;bottom:var(--hz-homeAction,112px);transform:translateX(-50%);background:#fff8eaf0;border:2px solid #c48a52;border-radius:14px;padding:6px 14px;box-shadow:0 3px 12px #0004;white-space:nowrap;display:none}
.hm-tool{position:absolute;left:50%;bottom:var(--hz-homeTool,76px);transform:translateX(-50%);background:#2a1a10aa;color:#fff8ea;border-radius:12px;padding:3px 12px;font-size:13px;display:none;white-space:nowrap}
.hm-toasts{position:absolute;left:50%;bottom:var(--hz-homeMessages,160px);transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center}
.hm-toast{background:#4a3020e8;color:#fff8ea;border-radius:12px;padding:6px 14px;box-shadow:0 3px 10px #0004;animation:hmIn .25s ease-out;max-width:70vw;text-align:center}
@keyframes hmIn{from{transform:translateY(10px);opacity:0}to{transform:none;opacity:1}}
.hm-bubble{position:absolute;transform:translate(-50%,-100%);background:#fffdf6;border:2px solid #c48a52;border-radius:12px;padding:3px 9px;font-size:12px;white-space:nowrap;box-shadow:0 2px 6px #0003}
.hm-bubble:after{content:'';position:absolute;left:50%;bottom:-8px;margin-left:-6px;border:6px solid transparent;border-top-color:#c48a52}
.hm-banner{position:absolute;left:50%;top:22%;transform:translateX(-50%);text-align:center;color:#fff8ea;text-shadow:0 3px 0 #7a4a20,0 6px 18px #0008;display:none}
.hm-banner .t{font:900 54px system-ui}.hm-banner .s{font:800 20px system-ui;margin-top:4px}
.hm-fade{position:absolute;inset:0;background:#120a1a;opacity:0;transition:opacity .5s}
.hm-card{position:absolute;left:50%;top:13%;transform:translateX(-50%);min-width:280px;max-width:420px;background:#fffdf6;border:3px solid #c48a52;border-radius:18px;padding:10px 16px;text-align:center;box-shadow:0 8px 24px #0005;display:none;animation:hmIn .3s ease-out}
.hm-card .nm{font:900 22px system-ui;color:#7a4a20}.hm-card .tg{display:inline-block;border-radius:999px;padding:1px 9px;margin:4px 3px;font-size:12px;color:#fff}
.hm-card .fx{font-weight:600;color:#6a4a30;margin-top:4px}
.hm-fish{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);width:340px;display:none;text-align:center}
.hm-bar{height:14px;background:#2a1a10aa;border-radius:999px;overflow:hidden;margin:4px 0;border:2px solid #fff8ea}
.hm-bar i{display:block;height:100%;width:0;background:#7fc65a;border-radius:999px}
.hm-bar.t i{background:linear-gradient(90deg,#7fc65a,#ffc61a 60%,#e84a4a)}
.hm-fish .lb{color:#fff8ea;text-shadow:0 2px 4px #000a;font-size:13px}
.hm-fish .cue{font:900 26px system-ui;color:#fff;text-shadow:0 3px 0 #b04030,0 6px 14px #0008;min-height:32px}
.hm-tg{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);width:420px;background:#fff8eaf4;border:3px solid #c48a52;border-radius:18px;padding:12px 16px;text-align:center;display:none;pointer-events:auto}
.hm-tg .trk{position:relative;height:26px;background:#ead8b8;border-radius:999px;margin:10px 0}
.hm-tg .zn{position:absolute;top:0;bottom:0;background:#7fc65a;border-radius:999px}
.hm-tg .mk{position:absolute;top:-4px;width:6px;height:34px;background:#4a3020;border-radius:3px;margin-left:-3px}
`;

export function createHomeHud(H) {
  const ctx = H.ctx; const { RARITY_LABEL = {}, PATTERNS = {} } = H.data || {};
  if (!hasDom()) {
    return { headless: true, toasts: [], cards: [], cues: [], dirty() {}, frame() {}, toast(t) { this.toasts.push(t); if (this.toasts.length > 50) this.toasts.shift(); }, banner() {}, fade(cb) { try { cb?.(); } catch (e) { console.error(e); } },
      catchCard(o) { this.cards.push(o); if (this.cards.length > 50) this.cards.shift(); }, fishing() {}, fishingCue(c) { this.cues.push(c); if (this.cues.length > 50) this.cues.shift(); }, timingGame(o) { try { o?.onDone?.(0); } catch (e) {} }, dispose() {} };
  }
  const d = document; ensureHomeCss(d);
  const root = d.createElement('div'); root.className = 'hm-hud'; root.setAttribute('data-home', 'hud');
  root.innerHTML = `<div class="hm-stat"></div><div class="hm-toasts"></div><div class="hm-tool"></div><div class="hm-prompt"></div><div class="hm-banner"><div class="t"></div><div class="s"></div></div>
    <div class="hm-card"></div><div class="hm-fish"><div class="cue"></div><div class="lb a"></div><div class="hm-bar p"><i></i></div><div class="lb b"></div><div class="hm-bar t"><i></i></div></div><div class="hm-tg"></div><div class="hm-fade"></div><div class="hm-bubs"></div>`;
  (d.getElementById('ui') || d.body).appendChild(root);
  // Reserve space ahead of goals and sticker alerts in the shared column.
  const removeStatus=HudLayout.register('tr','homeStatus','.hm-hud .hm-stat',{before:'right'});
  const $ = (s) => root.querySelector(s);
  const stat = $('.hm-stat'), prompt = $('.hm-prompt'), tool = $('.hm-tool'), toasts = $('.hm-toasts'), banner = $('.hm-banner'), card = $('.hm-card'), fish = $('.hm-fish'), fade = $('.hm-fade'), bubs = $('.hm-bubs'), tg = $('.hm-tg');
  let dirty = true, statT = 0, cardT = 0, bannerT = 0, cueT = 0, lastStat = '', lastPrompt = '', lastTool = '', F = null;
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
      card.innerHTML = `<div style="font-size:13px;color:#8a6a4a">You got...</div><div class="nm">${esc(o.name)}</div>
        ${kindL ? `<span class="tg" style="background:#c48a52">${kindL}</span>` : ''}${o.rarity ? `<span class="tg" style="background:${col}">${RARITY_LABEL[o.rarity] || o.rarity}</span>` : ''}
        ${o.size ? `<span class="tg" style="background:#5a8a6a">${o.size} cm${o.best ? ' (record!)' : ''}</span>` : ''}${o.isNew ? '<span class="tg" style="background:#e84a4a">NEW!</span>' : ''}
        ${o.fact ? `<div class="fx">${esc(o.fact)}</div>` : ''}${o.value ? `<div class="fx" style="font-size:12px">Sells for ${o.value} sparks</div>` : ''}`;
      card.style.display = 'block'; card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; cardT = 3.6;
    },
    fishing(f) { F = f; },
    fishingCue(c) { const el = fish.querySelector('.cue'); el.textContent = CUE[c] || ''; cueT = c === 'bite' ? 0.9 : 1.4; },
    timingGame: (o) => startTiming(o),
    frame(dt) {
      // status pill (4x a second)
      statT-=dt;
      if(dirty||statT<=0){
        statT=.25;dirty=false;
        const minutes=Math.floor(H.hour*60+1e-7)%1440;
        const hh=String(Math.floor(minutes/60)).padStart(2,'0'),mm=String(minutes%60).padStart(2,'0');
        const wx=WX[H.weatherKind]||WX.clear;
        const phase=H.phase==='day'?'':(PH[H.phase]||'')+' ';
        const status='<span><b>Day '+esc(H.day)+'</b></span><span>'+phase+hh+':'+mm+
          '</span><span>'+wx[0]+' '+wx[1]+'</span><span>✦ <b>'+Math.round(H.sparks||0)+'</b></span>';
        if(status!==lastStat){stat.innerHTML=status;lastStat=status;}
      }
      // prompt
      const busy = H.busy?.() && !H.act?.locked?.();
      const near = !busy && !F && !H.panelOpen && !H.decor?.active ? H.near : null;
      let ptxt = ''; if (near?.interact) { try { ptxt = near.interact.label(); } catch (e) { ptxt = ''; } }
      if (ptxt !== lastPrompt) { lastPrompt = ptxt; if (ptxt) { prompt.innerHTML = `${actionKbd('action')} ${esc(ptxt)}`; prompt.style.display = 'block'; } else prompt.style.display = 'none'; }
      // tool hint
      let ttxt = ''; const t = H.act?.tool?.(); if (t && !busy && !H.panelOpen && !H.decor?.active && !F) { const [a, l] = TOOL_HINT[t] || []; if(a)ttxt=actionKbd(a)+' '+(t==='can'&&H.home.rainCan?'rainwater ready · water a 3 × 3 patch':l); }
      if (ttxt !== lastTool) { lastTool = ttxt; tool.innerHTML = ttxt; tool.style.display = ttxt ? 'block' : 'none'; }
      // fishing meters
      if (F && !H.decor?.active) {
        fish.style.display = 'block'; const a = fish.querySelector('.lb.a'), b = fish.querySelector('.lb.b'); const bp = fish.querySelector('.p i'), bt = fish.querySelector('.t i'); const tb = fish.querySelector('.hm-bar.t'), pb = fish.querySelector('.hm-bar.p');
        if (F.st === 'charge') { a.textContent = 'Cast power'; bp.style.width = Math.round(F.charge * 100) + '%'; pb.style.display = 'block'; tb.style.display = 'none'; b.textContent = ''; }
        else if (F.st === 'reel') { a.textContent = `Reeling in... (${PATTERNS[F.f?.pat] || 'Fish'})`; bp.style.width = Math.round(Math.max(0, Math.min(1, F.prog)) * 100) + '%'; pb.style.display = 'block'; tb.style.display = 'block'; bt.style.width = Math.round(Math.min(1, F.ten) * 100) + '%'; b.innerHTML = `${actionKbd('attack')} hold to reel, let go to ease the line`; }
        else if (F.st === 'wait' || F.st === 'nibble') { a.innerHTML = `Wait for the float to dip, then ${actionKbd('attack')}`; pb.style.display = 'none'; tb.style.display = 'none'; b.textContent = ''; }
        else if (F.st === 'bite') { a.innerHTML = `${actionKbd('attack')} NOW!`; pb.style.display = 'none'; tb.style.display = 'none'; }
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
    dispose() { removeStatus();tgStop();root.remove(); },
  };
  // ---- timing game (arcade cabinet, mini hoop): a marker sweeps, stop it in the green
  let G = null;
  function startTiming(o = {}) {
    if (G || H.panelOpen) return;
    const nav = panelNav({ input: () => ctx.input, id: 'homeTiming', pointer: false, pause: false }); nav.open({ pointer: false });
    G = { o, nav, round: 0, rounds: o.rounds || 5, score: 0, t: 0, x: 0, dir: 1, zone: 0.4, w: 0.22, pause: 0, res: '' }; H.panelOpen = 'timing'; newRound(); tg.style.display = 'block'; drawTiming();
  }
  function newRound() { G.zone = 0.15 + Math.random() * 0.6; G.w = Math.max(0.08, 0.24 - G.round * 0.03); G.speed = 0.9 + G.round * 0.3; G.x = 0; G.dir = 1; }
  function drawTiming() { if (!G) return; tg.innerHTML = `<div style="font:900 22px system-ui;color:#7a4a20">${esc(G.o.title || 'Timing')}</div><div>Round ${Math.min(G.round + 1, G.rounds)} / ${G.rounds} · Score ${G.score}</div>
      <div class="trk"><div class="zn" style="left:${G.zone * 100}%;width:${G.w * 100}%"></div><div class="mk" style="left:${G.x * 100}%"></div></div><div style="min-height:20px;font-weight:900;color:#b04030">${esc(G.res)}</div>
      <div style="font-size:12px">${hintHTML([['confirm', 'stop the marker'], ['back', 'quit']])}</div>`; }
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

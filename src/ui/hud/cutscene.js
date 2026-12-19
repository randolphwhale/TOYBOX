// W3-logic, polished for v3 by V2-09 Story. Cinematic + logic HUD layer: letterbox bars, title cards, speaker captions (name plate,
// typewriter, "press to continue"), legacy captions, fades / flashes, hold-to-skip ring, wave banner / countdown, mutator chips.
// Self-mounting: the first call creates <div class="w3cs"> under #ui (falls back to document.body); no Hud.js edit needed.
// While the letterbox is up the root gets class 'w3cs-on', which fades out the other HUD children.
// API (singleton, safe in node: every method is a no-op without a DOM):
//   const ui = cutsceneUI();
//   ui.letterbox(on) ui.title(text, sub = '', sec = 2.6, color) ui.caption(text|null) ui.skipHint(on) ui.skipProgress(0..1)
//   ui.say({who, text, color, wait, shown}) | ui.say(null)    speaker line (typewriter; shown: Infinity = complete now)
//   ui.fade(alpha 0..1, color = '#000')
//   ui.wave({label, sub, frac}) | ui.wave(null) ui.countdown(n|null) ui.banner(text, sub, color, sec) ui.chips([{label, color}]) ui.reset()
import { glyphHTML } from '../../input/glyphs.js';

let inst = null;
const CSS = `
.w3cs{position:absolute;inset:0;pointer-events:none;z-index:40;font-family:var(--font,system-ui,sans-serif)}
.w3cs .bar{position:absolute;left:0;right:0;height:11vh;background:#07080d;transform:scaleY(0);transition:transform .5s cubic-bezier(.2,.8,.2,1)}
.w3cs .bar.t{top:0;transform-origin:top;box-shadow:0 1px 0 #ffffff10}.w3cs .bar.b{bottom:0;transform-origin:bottom;box-shadow:0 -1px 0 #ffffff10}
.w3cs.lb .bar{transform:scaleY(1)}
.w3cs .fadeov{position:absolute;inset:0;opacity:0;background:#000;will-change:opacity}
.w3cs .card{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%) scale(.9);opacity:0;text-align:center;transition:opacity .35s,transform .35s;color:#fff}
.w3cs .card.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.w3cs .card b{display:block;font-weight:900;font-size:clamp(28px,5.2vw,68px);letter-spacing:.02em;text-shadow:0 4px 0 rgba(0,0,0,.35),0 0 24px var(--cc,#ffd23f);-webkit-text-stroke:2px rgba(0,0,0,.25)}
.w3cs .card i{display:inline-block;margin-top:8px;font-style:normal;font-weight:800;font-size:clamp(14px,1.8vw,22px);background:var(--cc,#ffd23f);color:#1a1a2a;padding:4px 14px;border-radius:999px;box-shadow:0 3px 0 rgba(0,0,0,.25)}
.w3cs .cap{position:absolute;left:50%;bottom:calc(11vh + 18px);transform:translateX(-50%);max-width:70vw;color:#fff;font-weight:800;font-size:clamp(14px,1.7vw,21px);text-align:center;text-shadow:0 2px 0 #000;opacity:0;transition:opacity .3s}
.w3cs .cap.on{opacity:1}
.w3cs .say{position:absolute;left:50%;bottom:calc(11vh + 14px);transform:translate(-50%,10px);width:min(760px,80vw);opacity:0;transition:opacity .25s,transform .25s;text-align:center}
.w3cs .say.on{opacity:1;transform:translate(-50%,0)}
.w3cs .say .who{display:inline-block;margin-bottom:6px;padding:3px 14px;border-radius:999px;background:var(--sc,#4d8dff);color:#fff;font-weight:900;font-size:14px;letter-spacing:.02em;box-shadow:0 3px 0 rgba(0,0,0,.3)}
.w3cs .say .who:empty{display:none}
.w3cs .say .tx{color:#fff;font-weight:800;font-size:clamp(16px,1.85vw,23px);line-height:1.35;text-shadow:0 2px 0 #000,0 0 12px #0008}
.w3cs .say .tx .gh{opacity:0}
.w3cs .say .nx{display:inline-block;margin-left:8px;color:var(--sc,#ffd23f);animation:w3csbob .55s infinite alternate;opacity:0}
.w3cs .say.wait .nx{opacity:1}
.w3cs .skip{position:absolute;right:22px;bottom:calc(11vh - 34px);display:flex;align-items:center;gap:8px;color:#fffb;font-weight:800;font-size:13px;opacity:0;transition:opacity .3s}
.w3cs.lb .skip{bottom:calc(11vh / 2 - 13px)}
.w3cs .skip.on{opacity:1}
.w3cs .skip .ring{width:22px;height:22px;border-radius:50%;background:conic-gradient(#ffd23f calc(var(--p,0)*1turn),#ffffff33 0);display:grid;place-items:center}
.w3cs .skip .ring::after{content:'';width:14px;height:14px;border-radius:50%;background:#07080d}
.w3cs .skip kbd{background:#fff;color:#1a1a2a;border-radius:6px;padding:1px 6px;font:900 11px var(--font,system-ui);box-shadow:0 2px 0 #0006}
.w3cs .wave{position:absolute;left:50%;top:74px;transform:translateX(-50%);display:none;align-items:center;gap:10px;background:#1c2033e6;color:#fff;border-radius:999px;padding:6px 16px 6px 8px;box-shadow:0 4px 0 #0005;font-weight:900;font-size:15px}
.w3cs .wave.on{display:flex}
.w3cs .wave .n{background:#ff4d4d;border-radius:999px;padding:3px 10px;font-size:13px}
.w3cs .wave .s{font-weight:700;color:#cfd6ff;font-size:13px}
.w3cs .wave .m{width:90px;height:8px;border-radius:9px;background:#fff2;overflow:hidden}.w3cs .wave .m i{display:block;height:100%;background:#52d06a;transform-origin:left;transition:transform .25s}
.w3cs .cd{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);color:#fff;font-weight:900;font-size:clamp(60px,10vw,140px);text-shadow:0 6px 0 #0006;opacity:0}
.w3cs .cd.pop{animation:w3cspop .9s ease-out}
.w3cs .ban{position:absolute;left:50%;top:22%;transform:translate(-50%,-50%);text-align:center;color:#fff;opacity:0;transition:opacity .25s}
.w3cs .ban.on{opacity:1;animation:w3csban .5s cubic-bezier(.2,1.6,.4,1)}
.w3cs .ban b{display:block;font-weight:900;font-size:clamp(30px,5vw,64px);text-shadow:0 4px 0 #0006,0 0 20px var(--bc,#ff4d4d)}
.w3cs .ban i{font-style:normal;font-weight:800;font-size:16px;color:#fffc;text-shadow:0 2px 0 #0008}
.w3cs .chips{position:absolute;left:12px;bottom:58px;display:flex;flex-wrap:wrap;gap:6px;max-width:50vw}
.w3cs .chips span{background:var(--c,#9b6bff);color:#fff;font-weight:900;font-size:12px;padding:4px 10px;border-radius:999px;box-shadow:0 3px 0 #0004}
@keyframes w3cspop{0%{opacity:0;transform:translate(-50%,-50%) scale(2.2)}25%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.8)}}
@keyframes w3csban{0%{transform:translate(-50%,-50%) scale(.3)}100%{transform:translate(-50%,-50%) scale(1)}}
@keyframes w3csbob{from{transform:translateY(0)}to{transform:translateY(4px)}}
#ui.w3cs-on>*:not(.w3cs){opacity:0!important;transition:opacity .3s}
`;
const noop = () => {};
const NOOP = { letterbox: noop, title: noop, caption: noop, say: noop, fade: noop, skipHint: noop, skipProgress: noop, wave: noop, countdown: noop, banner: noop, chips: noop, reset: noop, get mounted() { return false; } };
const hexCss = (c, d) => (typeof c === 'string' ? c : Number.isFinite(+c) && c != null ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const key = (a) => { try { return glyphHTML(a, { size: 'inline', noUnboundNote: true }); } catch (e) { return `<kbd>${a}</kbd>`; } };

function build() {
  const doc = globalThis.document; if (!doc?.createElement) return null;
  const el = (cls, tag = 'div') => { const e = doc.createElement(tag); if (cls) e.className = cls; return e; };
  if (!doc.getElementById('w3cs-style')) { const s = el('', 'style'); s.id = 'w3cs-style'; s.textContent = CSS; doc.head?.appendChild(s); }
  const root = el('w3cs');
  const bt = el('bar t'), bb = el('bar b'), card = el('card'), cardB = el('', 'b'), cardI = el('', 'i'), cap = el('cap'), skip = el('skip'), fadeov = el('fadeov');
  card.append(cardB, cardI);
  const ring = el('ring'), skipT = el('', 'span'); skip.append(ring, skipT);
  const say = el('say'), sayWho = el('who'), sayTx = el('tx'), sayIn = el('', 'span'), sayNx = el('nx', 'span'); sayNx.textContent = '▼'; sayTx.append(sayIn, sayNx); say.append(sayWho, el('', 'br'), sayTx);
  const wave = el('wave'), wn = el('n'), wl = el('l', 'span'), ws = el('s', 'span'), wm = el('m'), wmi = el('', 'i'); wm.append(wmi); wave.append(wn, wl, ws, wm);
  const cd = el('cd'), ban = el('ban'), banB = el('', 'b'), banI = el('', 'i'); ban.append(banB, banI);
  const chips = el('chips');
  root.append(fadeov, bt, bb, wave, chips, cd, ban, card, cap, say, skip);
  let titleT = 0, banT = 0, lastChips = '', lastCd = null, lastWave = '', sayRaf = 0, sayCur = null, lastFade = -1, lastP = -1;
  const host = () => doc.getElementById('ui') || doc.body;
  const mount = () => { const h = host(); if (h && root.parentNode !== h) h.appendChild(root); return h; };
  const renderSay = () => {
    sayRaf = 0; const s = sayCur; if (!s) return;
    const now = performance.now(); const n = s.text.length;
    const shown = s.complete ? n : Math.min(n, Math.floor((now - s.t0) / 1000 * 48));
    if (shown !== s.shown) { s.shown = shown; sayIn.innerHTML = esc(s.text.slice(0, shown)) + `<span class="gh">${esc(s.text.slice(shown))}</span>`; }
    say.classList.toggle('wait', !!s.wait && shown >= n);
    if (shown < n && typeof requestAnimationFrame === 'function') sayRaf = requestAnimationFrame(renderSay);
  };
  const api = {
    get mounted() { return !!root.parentNode; },
    letterbox(on) { const h = mount(); root.classList.toggle('lb', !!on); if (h?.id === 'ui') h.classList.toggle('w3cs-on', !!on); },
    title(text, sub = '', sec = 2.6, color) {
      mount(); clearTimeout(titleT);
      if (!text) { card.classList.remove('on'); return; }
      cardB.textContent = String(text); cardI.textContent = sub ? String(sub) : ''; cardI.style.display = sub ? '' : 'none';
      card.style.setProperty('--cc', hexCss(color, '#ffd23f')); card.classList.add('on');
      titleT = setTimeout(() => card.classList.remove('on'), Math.max(0.5, sec) * 1000);
    },
    caption(text) { mount(); if (text) { cap.textContent = String(text); cap.classList.add('on'); } else cap.classList.remove('on'); },
    say(o) {
      mount();
      if (!o || !o.text) { sayCur = null; say.classList.remove('on', 'wait'); return; }
      const same = sayCur && sayCur.text === o.text && sayCur.who === (o.who || '');
      if (!same) { sayCur = { text: String(o.text), who: o.who || '', t0: performance.now(), shown: -1, wait: !!o.wait, complete: o.shown === Infinity }; sayWho.textContent = sayCur.who; say.style.setProperty('--sc', hexCss(o.color, '#4d8dff')); }
      else { sayCur.wait = !!o.wait; if (o.shown === Infinity) sayCur.complete = true; }
      say.classList.add('on');
      if (!sayRaf) renderSay();
    },
    fade(a = 0, color = '#000') { mount(); const v = Math.max(0, Math.min(1, +a || 0)); if (Math.abs(v - lastFade) < 0.003 && fadeov.style.background === color) return; lastFade = v; fadeov.style.opacity = v.toFixed(3); fadeov.style.background = color; },
    skipHint(on) { mount(); if (on) skipT.innerHTML = `Hold ${key('jump')} to skip`; skip.classList.toggle('on', !!on); },
    skipProgress(p) { const v = Math.max(0, Math.min(1, +p || 0)); if (Math.abs(v - lastP) < 0.01) return; lastP = v; ring.style.setProperty('--p', v.toFixed(3)); },
    wave(o) {
      mount();
      if (!o) { if (lastWave) { wave.classList.remove('on'); lastWave = ''; } return; }
      const k = o.label + '|' + (o.sub || '') + '|' + Math.round((o.frac ?? 0) * 50);
      if (k === lastWave) return; lastWave = k;
      wave.classList.add('on'); wn.textContent = o.badge || 'WAVE'; wl.textContent = o.label; ws.textContent = o.sub || '';
      wm.style.display = o.frac == null ? 'none' : ''; wmi.style.transform = `scaleX(${Math.max(0, Math.min(1, o.frac ?? 0))})`;
    },
    countdown(n) {
      mount(); if (n === lastCd) return; lastCd = n;
      if (n == null) return;
      cd.textContent = String(n); cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop');
    },
    banner(text, sub = '', color = '#ff4d4d', sec = 2) {
      mount(); clearTimeout(banT);
      banB.textContent = String(text || ''); banI.textContent = String(sub || ''); ban.style.setProperty('--bc', hexCss(color, '#ff4d4d'));
      ban.classList.remove('on'); void ban.offsetWidth; ban.classList.add('on');
      banT = setTimeout(() => ban.classList.remove('on'), sec * 1000);
    },
    chips(list) {
      const k = (list || []).map((c) => c.label + c.color).join('|'); if (k === lastChips) return; lastChips = k; mount();
      chips.replaceChildren(...(list || []).map((c) => { const s = el('', 'span'); s.textContent = c.label; s.style.setProperty('--c', hexCss(c.color, '#9b6bff')); return s; }));
    },
    reset() {
      clearTimeout(titleT); clearTimeout(banT); lastChips = ''; lastCd = null; lastWave = ''; sayCur = null; lastFade = -1; lastP = -1;
      if (sayRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(sayRaf); sayRaf = 0;
      root.classList.remove('lb'); card.classList.remove('on'); cap.classList.remove('on'); skip.classList.remove('on'); say.classList.remove('on', 'wait'); wave.classList.remove('on'); ban.classList.remove('on'); cd.classList.remove('pop'); chips.replaceChildren();
      fadeov.style.opacity = '0'; ring.style.setProperty('--p', '0');
      const h = root.parentNode; if (h?.classList) h.classList.remove('w3cs-on');
      root.remove();
    },
  };
  return api;
}
export function cutsceneUI() {
  if (inst) return inst;
  try { inst = build() || NOOP; } catch (e) { console.error('[cutscene ui]', e); inst = NOOP; }
  return inst;
}

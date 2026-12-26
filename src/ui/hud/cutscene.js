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
import { mirror, units } from '../handheld/mirror.js';

let inst = null;
const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w3cs{position:absolute;inset:0;pointer-events:none;z-index:40;color:#fff} .w3cs *{box-sizing:border-box}
.w3cs .bar{position:absolute;left:0;right:0;height:11vh;background:#07080d;transform:scaleY(0);transition:transform .5s cubic-bezier(.2,.8,.2,1)} .w3cs .bar.t{top:0;transform-origin:top} .w3cs .bar.b{bottom:0;transform-origin:bottom} .w3cs.lb .bar{transform:scaleY(1)}
.w3cs .hh-keep{z-index:-1} .w3cs .fadeov{position:absolute;inset:0;opacity:0;background:#000;will-change:opacity}
.w3cs .card{position:absolute;left:50%;top:36%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:7u;opacity:0;text-align:center;transition:opacity .35s;width:max-content;max-width:90vw} .w3cs .card.on{opacity:1}
.w3cs .card b{font-weight:800;font-size:38u;--hh-text:bare} .w3cs .card i{font-style:normal;font-size:18u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip var(--cc)}
.w3cs .cap{position:absolute;left:50%;bottom:calc(11vh + 6u);transform:translateX(-50%);max-width:min(480u,86vw);font-size:18u;line-height:1.15;text-align:center;opacity:0;transition:opacity .3s;color:#5b3a2b;padding:6u 16u 10u;--hh:strip teal} .w3cs .cap.on{opacity:1}
.w3cs .say{position:absolute;left:50%;bottom:calc(11vh + 6u);transform:translateX(-50%);width:min(470u,92vw);opacity:0;transition:opacity .25s;color:#5b3a2b;padding:14u 20u 15u;--hh:sheet var(--sc) paper 0} .w3cs .say.on{opacity:1} .w3cs .say br{display:none}
.w3cs .say .who{position:absolute;left:14u;top:-13u;padding:5u 18u 7u 11u;color:#fff;font-weight:800;font-size:17u;--hh:ribbon var(--sc);--hh-text:rim var(--sc)} .w3cs .say .who:empty{display:none}
.w3cs .say .tx{font-size:18u;line-height:1.15;min-height:41u} .w3cs .say .tx .gh{opacity:0} .w3cs .say .nx{display:inline-block;margin-left:6u;color:#d1335b;animation:w3csbob .55s infinite alternate steps(2);opacity:0} .w3cs .say.wait .nx{opacity:1}
.w3cs .skip{position:absolute;right:12u;bottom:12u;display:flex;align-items:center;gap:6u;font-size:15u;opacity:0;transition:opacity .3s;--hh-text:bare} .w3cs .skip *{--hh-text:bare} .w3cs .skip .tb-key{--hh-text:plain} .w3cs.lb .skip{bottom:calc(11vh / 2 - 10u)} .w3cs .skip.on{opacity:1} .w3cs .skip .ring{width:20u;height:20u;--hh-v:var(--p,0);--hh:ring gold}
.w3cs .wave{position:absolute;left:50%;top:40u;transform:translateX(-50%);display:none;align-items:center;gap:8u;font-size:20u;font-weight:800;white-space:nowrap} .w3cs .wave.on{display:flex} .w3cs .wave>*{--hh-text:bare} .w3cs .wave .n{color:#ffe08a} .w3cs .wave .s{font-size:16u;font-weight:400}
.w3cs .wave .m{width:80u;height:10u;--hh:sunk #ecd8ae 5} .w3cs .wave .m i{display:block;height:100%;transform-origin:left;transition:transform .25s;--hh:plain leaf 5}
.w3cs .cd{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);font-weight:800;font-size:70u;opacity:0;--hh-text:bare} .w3cs .cd.pop{animation:w3cspop .9s ease-out}
.w3cs .ban{position:absolute;left:50%;top:24%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6u;text-align:center;opacity:0;transition:opacity .25s} .w3cs .ban.on{opacity:1;animation:w3csban .3s ease-out} .w3cs .ban b{font-weight:800;font-size:36u;--hh-text:bare} .w3cs .ban i{font-style:normal;font-size:17u;color:#5b3a2b;padding:5u 14u 9u;--hh:strip var(--bc)} .w3cs .ban i:empty{display:none}
.w3cs .chips{position:absolute;left:8u;bottom:8u;display:flex;flex-wrap:wrap;gap:5u;max-width:50vw} .w3cs .chips span{color:#fff;font-size:15u;padding:4u 14u 5u 9u;--hh:ribbon var(--c);--hh-text:rim var(--c)}
@keyframes w3cspop{0%{opacity:0;transform:translate(-50%,-62%)}25%{opacity:1;transform:translate(-50%,-50%)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%)}}
@keyframes w3csban{0%{transform:translate(-50%,-90%)}100%{transform:translate(-50%,-50%)}}
@keyframes w3csbob{from{transform:translateY(0)}to{transform:translateY(3u)}}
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
  if (!doc.getElementById('w3cs-style')) { const s = el('', 'style'); s.id = 'w3cs-style'; s.textContent = units(CSS); doc.head?.appendChild(s); }
  const root = el('w3cs');
  const bt = el('bar t hh-keep'), bb = el('bar b hh-keep'), card = el('card'), cardB = el('', 'b'), cardI = el('', 'i'), cap = el('cap'), skip = el('skip'), fadeov = el('fadeov hh-keep');
  card.append(cardB, cardI);
  const ring = el('ring'), skipT = el('', 'span'); skip.append(ring, skipT);
  const say = el('say'), sayWho = el('who'), sayTx = el('tx'), sayIn = el('', 'span'), sayNx = el('nx', 'span'); sayNx.textContent = '▼'; sayTx.append(sayIn, sayNx); say.append(sayWho, el('', 'br'), sayTx);
  const wave = el('wave'), wn = el('n'), wl = el('l', 'span'), ws = el('s', 'span'), wm = el('m'), wmi = el('', 'i'); wm.append(wmi); wave.append(wn, wl, ws, wm);
  const cd = el('cd'), ban = el('ban'), banB = el('', 'b'), banI = el('', 'i'); ban.append(banB, banI);
  const chips = el('chips');
  root.append(fadeov, bt, bb, wave, chips, cd, ban, card, cap, say, skip); root.classList.add('play-only'); mirror(root);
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

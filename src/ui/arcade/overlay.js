// W3-fun (W3-14). The 2D arcade overlay: a chunky bezel in the middle of the screen that shows the active cabinet's
// canvas scaled up (pixelated). Singleton, created lazily on first open, never at import time.
// openArcade(machine, {title, color, target, onBack}) / closeArcade() / arcadeOpen()
// F2: while open the overlay is a modal of src/input/uiStack.js that keeps the pointer lock and the play input (the cabinet reads the
// hero's keys as its joystick: pointer:false, block:false); Esc leaves the cabinet (onBack) instead of pausing under it.
import { openModal } from '../../input/uiStack.js';
import { glyphHTML, glyphText, onGlyphChange } from '../../input/glyphs.js';
const S = { el: null, slot: null, title: null, goal: null, machine: null, style: null, modal: null };

function build() {
  if (S.el || typeof document === 'undefined') return;
  const st = document.createElement('style');
  st.textContent = `
.tbx-arcade{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;pointer-events:none;background:radial-gradient(ellipse at center,rgba(10,4,30,.35),rgba(10,4,30,.75));opacity:0;transition:opacity .18s}
.tbx-arcade.on{opacity:1}
.tbx-arcade .bez{position:relative;padding:14px 18px 12px;border-radius:22px;background:linear-gradient(180deg,var(--c,#ff9a2e),#2a1850 70%);box-shadow:0 0 0 4px #140c2e,0 14px 40px rgba(0,0,0,.55),inset 0 3px 0 rgba(255,255,255,.35);transform:scale(.92);transition:transform .18s cubic-bezier(.3,1.6,.5,1)}
.tbx-arcade.on .bez{transform:scale(1)}
.tbx-arcade .mq{font:900 20px/1 var(--font,system-ui),sans-serif;letter-spacing:3px;color:#fff;text-align:center;text-shadow:0 2px 0 #140c2e,0 0 12px var(--c,#ff9a2e);margin:0 0 10px}
.tbx-arcade .scr{width:min(70vw,calc(66vh * 160 / 144));aspect-ratio:160/144;border-radius:10px;overflow:hidden;background:#000;box-shadow:0 0 0 4px #0a0618,0 0 24px rgba(120,200,255,.35) inset}
.tbx-arcade .scr canvas{width:100%;height:100%;display:block;image-rendering:pixelated;image-rendering:crisp-edges}
.tbx-arcade .ft{display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin-top:9px;font:800 12px/1 var(--font,system-ui),sans-serif;color:#e8e0ff}
.tbx-arcade .ft span{display:inline-flex;align-items:center;gap:2px}.tbx-arcade .ft .tb-key{margin-right:2px}
.tbx-arcade .goal{position:absolute;top:-12px;right:18px;padding:5px 10px;border-radius:12px;background:#140c2e;color:#7dff6a;font:900 12px/1 var(--font,system-ui),sans-serif;box-shadow:0 3px 0 rgba(0,0,0,.4)}
.tbx-arcade .goal:empty{display:none}`;
  document.head.appendChild(st); S.style = st;
  const el = document.createElement('div'); el.className = 'tbx-arcade';
  el.innerHTML = '<div class="bez"><div class="goal"></div><div class="mq"></div><div class="scr"></div><div class="ft"></div></div>';
  el.style.display = 'none';
  document.body.appendChild(el);
  S.el = el; S.slot = el.querySelector('.scr'); S.title = el.querySelector('.mq'); S.goal = el.querySelector('.goal'); S.ft = el.querySelector('.ft');
  footHints(); onGlyphChange(() => footHints());
}
// S4 sweep: the footer shows the player's own keys (the cabinet reads the riding hero's input: move / jump / crouch / action),
// so it stays right after rebinding and in the two-hands scheme (it used to say WASD / SPACE / SHIFT / E whatever the keys were)
const key = (a) => glyphHTML(a, { context: 'vehicle', size: 'inline', noUnboundNote: true });
function footHints() {
  if (!S.ft) return;
  try { S.ft.innerHTML = `<span>${['up', 'left', 'down', 'right'].map(key).join('')}move</span><span>${key('jump')}button</span><span>${key('crouch')}alt</span><span>${key('action')}leave</span>`; } catch (e) { S.ft.textContent = ''; }
}
export const arcadeHintText = () => glyphText('{vehicle:up}{vehicle:left}{vehicle:down}{vehicle:right}: joystick, {vehicle:jump}: button, {vehicle:action}: leave', { html: false });

export function openArcade(machine, { title = 'ARCADE', color = '#ff9a2e', target = 0, onBack = null, standalone=false } = {}) {
  build(); if (!S.el || !machine?.canvas) return false;
  S.machine = machine;
  S.el.style.zIndex=standalone?'100002':'';
  S.slot.innerHTML = ''; S.slot.appendChild(machine.canvas);
  S.title.textContent = title; S.el.style.setProperty('--c', color);
  S.goal.textContent = target > 0 ? `GOAL ${target}` : ''; footHints();
  S.el.style.display = 'flex'; requestAnimationFrame(() => S.el?.classList.add('on'));
  const leave=()=>{if(onBack)onBack();else closeArcade(machine)};
  S.modal = openModal('arcade', {pointer:standalone,block:standalone,pause:standalone,
    back:leave,close:standalone?leave:()=>closeArcade(machine)});
  return true;
}
export function setArcadeTitle(title, color) { if (!S.el) return; S.title.textContent = title; if (color) S.el.style.setProperty('--c', color); }
export function closeArcade(machine) {
  if (!S.el || (machine && S.machine !== machine)) return;
  S.machine = null; S.el.classList.remove('on'); S.el.style.display = 'none'; S.slot.innerHTML = '';
  const m = S.modal; S.modal = null; m?.close();
}
export const arcadeOpen = () => !!S.machine;
// hide the overlay while another modal (the pause card...) sits on top of it, show it again after
export function syncArcade() {
  if (!S.el || !S.machine || typeof document === 'undefined') return;
  const m = S.machine;
  const label = m.practice ? 'PRACTICE ' + Math.round(m.practiceRate * 100) + '%' : m.target > 0 ? 'GOAL ' + m.target : '';
  if (S.goal.textContent !== label) S.goal.textContent = label;
  const hide = !!S.modal && S.modal.open && !S.modal.isTop;
  const want = hide ? 'none' : 'flex';
  if (S.el.style.display !== want) S.el.style.display = want;
}

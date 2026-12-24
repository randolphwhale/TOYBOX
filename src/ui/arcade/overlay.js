// W3-fun (W3-14). The 2D arcade overlay: a chunky bezel in the middle of the screen that shows the active cabinet's
// canvas scaled up (pixelated). Singleton, created lazily on first open, never at import time.
// openArcade(machine, {title, color, target, onBack}) / closeArcade() / arcadeOpen()
// F2: while open the overlay is a modal of src/input/uiStack.js that keeps the pointer lock and the play input (the cabinet reads the
// hero's keys as its joystick: pointer:false, block:false); Esc leaves the cabinet (onBack) instead of pausing under it.
import { mirror, units } from '../handheld/mirror.js';
import { openModal } from '../../input/uiStack.js';
import { glyphHTML, glyphText, onGlyphChange } from '../../input/glyphs.js';
const S = { el: null, slot: null, title: null, goal: null, machine: null, style: null, modal: null };

function build() {
  if (S.el || typeof document === 'undefined') return;
  const st = document.createElement('style');
  st.textContent = units(`
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.tbx-arcade{position:fixed;inset:0;z-index:60;display:grid;place-items:center;pointer-events:none;color:#fff;opacity:0;transition:opacity .18s;--hh:veil #1c1040 .6} .tbx-arcade.on{opacity:1} .tbx-arcade .bez{position:relative;padding:6u 13u 6u;background:var(--c,#ff9a2e);--hh:patch bg stars 14} .tbx-arcade .mq{font-size:19u;font-weight:800;text-align:center;margin:0 0 6u;background:var(--c,#ff9a2e);--hh-text:rim bg}
.tbx-arcade .scr{width:min(320u,calc(78vh*160/144));aspect-ratio:160/144;margin:0 auto;outline:0;--hh:sunk #140c2e 5} .tbx-arcade .scr canvas{width:100%;height:100%;display:block} .tbx-arcade .ft{display:flex;gap:2u 12u;justify-content:center;flex-wrap:wrap;margin-top:5u;padding-bottom:5u;font-size:14u} .tbx-arcade .ft>span{display:inline-flex;align-items:center;gap:1u;background:var(--c,#ff9a2e);--hh-text:rim bg}
.tbx-arcade .goal{position:absolute;top:5u;right:14u;padding:1u 8u 4u;color:#5b3a2b;font-size:14u;--hh:card #fffaf0 paper 6} .tbx-arcade .goal:empty{display:none}`);
  document.head.appendChild(st); S.style = st;
  const el = document.createElement('div'); el.className = 'tbx-arcade';
  el.innerHTML = '<div class="bez"><div class="goal"></div><div class="mq"></div><div class="scr"></div><div class="ft"></div></div>';
  el.style.display = 'none';
  document.body.appendChild(el); mirror(el);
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
const named = (t) => String(t).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
export const arcadeHintText = () => glyphText('{vehicle:up}{vehicle:left}{vehicle:down}{vehicle:right}: joystick, {vehicle:jump}: button, {vehicle:action}: leave', { html: false });

export function openArcade(machine, { title = 'ARCADE', color = '#ff9a2e', target = 0, onBack = null } = {}) {
  build(); if (!S.el || !machine?.canvas) return false;
  S.machine = machine;
  S.slot.innerHTML = ''; machine.canvas.setAttribute('data-live', ''); machine.canvas.setAttribute('data-pixels', ''); S.slot.appendChild(machine.canvas);
  S.title.textContent = named(title); S.el.style.setProperty('--c', color);
  S.goal.textContent = target > 0 ? `Goal ${target}` : ''; footHints();
  S.el.style.display = 'grid'; void S.el.offsetWidth; S.el.classList.add('on'); // measured once in between, so that it fades in
  S.modal = openModal('arcade', { pointer: false, block: false, back: () => { if (onBack) onBack(); else closeArcade(machine); }, close: () => closeArcade(machine) });
  return true;
}
export function setArcadeTitle(title, color) { if (!S.el) return; S.title.textContent = named(title); if (color) S.el.style.setProperty('--c', color); }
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
  const label = m.practice ? 'Practice ' + Math.round(m.practiceRate * 100) + '%' : m.target > 0 ? 'Goal ' + m.target : '';
  if (S.goal.textContent !== label) S.goal.textContent = label;
  const hide = !!S.modal && S.modal.open && !S.modal.isTop;
  const want = hide ? 'none' : 'grid';
  if (S.el.style.display !== want) S.el.style.display = want;
}

// W3-11 mixer controls: a small self-styled DOM block (Master / Music / Effects / Interface sliders + mute) for any pause or
// settings panel. mixerControls({compact=false}) -> HTMLElement (or null without a DOM). Arrow keys on a focused slider step
// by 5 %; changes persist through core.mixer; a soft blip previews the Effects / Interface level.
import { mixer } from './core.js';

const CSS = `.tb-mixer{display:flex;flex-direction:column;gap:8px;min-width:240px;font:600 13px/1.2 system-ui,sans-serif;color:inherit}
.tb-mixer .mx-row{display:grid;grid-template-columns:84px 1fr 38px;align-items:center;gap:10px}
.tb-mixer .mx-row label{opacity:.85}
.tb-mixer input[type=range]{width:100%;accent-color:#ffc61a;height:22px;cursor:pointer}
.tb-mixer .mx-val{text-align:right;font-variant-numeric:tabular-nums;opacity:.8}
.tb-mixer .mx-mute{align-self:flex-start;border:0;border-radius:10px;padding:6px 12px;font:inherit;cursor:pointer;background:color-mix(in srgb,currentColor 14%,transparent);color:inherit}
.tb-mixer .mx-mute.on{background:#e0453a;color:#fff}
.tb-mixer.compact{gap:4px;min-width:200px}.tb-mixer.compact .mx-row{grid-template-columns:70px 1fr 34px}`;
let styled = false;
const ROWS = [['master', 'Master'], ['music', 'Music'], ['sfx', 'Effects'], ['ui', 'Interface']];

export function mixerControls({ compact = false } = {}) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  if (!styled) { styled = true; try { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); } catch (e) {} }
  const root = document.createElement('div'); root.className = 'tb-mixer' + (compact ? ' compact' : '');
  const vals = {};
  for (const [k, label] of ROWS) {
    const row = document.createElement('div'); row.className = 'mx-row';
    const lb = document.createElement('label'); lb.textContent = label;
    const inp = document.createElement('input'); inp.type = 'range'; inp.min = '0'; inp.max = '100'; inp.step = '5'; inp.value = String(Math.round(mixer[k] * 100));
    inp.setAttribute('aria-label', label + ' volume'); inp.dataset.tip = label + ' volume';
    const val = document.createElement('span'); val.className = 'mx-val'; val.textContent = inp.value + '%'; vals[k] = { inp, val };
    let blipT = 0;
    inp.addEventListener('input', () => {
      mixer.set(k, +inp.value / 100); val.textContent = inp.value + '%';
      const t = Date.now(); if ((k === 'sfx' || k === 'ui') && t - blipT > 120) { blipT = t; import('./Sfx.js').then((m) => m.sfx.play(k === 'ui' ? 'ui_slider' : 'pickup', { bus: k === 'ui' ? 'ui' : 'sfx' })).catch(() => {}); }
    });
    lb.addEventListener('click', () => inp.focus());
    row.append(lb, inp, val); root.appendChild(row);
  }
  const mute = document.createElement('button'); mute.type = 'button'; mute.className = 'mx-mute';
  const paint = () => { mute.classList.toggle('on', mixer.muted); mute.textContent = mixer.muted ? 'Sound off' : 'Sound on'; };
  mute.addEventListener('click', () => { mixer.set('muted', !mixer.muted); paint(); }); paint();
  root.appendChild(mute);
  const off = mixer.onChange((lv) => { for (const [k] of ROWS) { const v = Math.round(lv[k] * 100); if (+vals[k].inp.value !== v) { vals[k].inp.value = String(v); vals[k].val.textContent = v + '%'; } } paint(); });
  root.dispose = off;
  return root;
}

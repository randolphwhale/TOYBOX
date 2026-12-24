// W3-01 Vehicles: the HUD card (speed, class gauge, fuel). The hull is the meter at the foot of the screen (hud/extras.js) and the keys are in the strip on the left.
// Self-mounting overlay under #ui (falls back to body); VehicleEntity calls vehicleHud(state) while ridden (about 10 times a second)
// and the card hides itself 0.4 s after updates stop (dismount, wreck, world disposed). No-op without a DOM (node tests).
import { mirror, units } from '../../ui/handheld/mirror.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w3vh-all{position:fixed;inset:0;pointer-events:none;z-index:31} .w3vh{position:absolute;right:9u;bottom:var(--hz-vhud,9u);width:132u;color:#5b3a2b;padding:5u 9u 10u;font-size:14u;opacity:0;transition:opacity .2s;--hh:card #fffaf0 paper 9} .w3vh.on{opacity:1} .w3vh .hd{display:none} .w3vh .sp{display:flex;align-items:center;gap:5u} .w3vh .sp .n{font-weight:800;font-size:24u;min-width:27u;text-align:right} .w3vh .sp .u{display:none} .w3vh .bar{position:relative;flex:1;height:10u;--hh:bar} .w3vh .bar i{position:absolute;inset:0;transform-origin:left;transform:scaleX(var(--w,0));transition:transform .12s;background:var(--c,#6cc24a);--hh:plain bg 5} .w3vh .boost .bar i{background:#ff9a2e}
.w3vh .g{display:flex;align-items:center;gap:6u;margin-top:3u} .w3vh .g .l{min-width:27u;white-space:nowrap} .w3vh .g.warn .l{color:#c4283f;animation:w3vhb .5s steps(2) infinite} @keyframes w3vhb{50%{opacity:.35}}
`;
let el = null, parts = null, hideT = null, lastSig = '';
const hex = (c, d) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : typeof c === 'string' ? c : d);

function mount() {
  if (el || typeof document === 'undefined' || !document.createElement) return !!el;
  try {
    const st = document.createElement('style'); st.textContent = units(CSS); (document.head || document.body).appendChild(st);
    el = document.createElement('div'); el.className = 'w3vh';
    el.innerHTML = '<div class="hd"><b></b><i></i></div><div class="sp"><span class="n">0</span><span class="u">m/s</span><div class="bar"><i></i></div></div>'
      + '<div class="g"><span class="l"></span><div class="bar"><i></i></div></div><div class="g fu"><span class="l">Fuel</span><div class="bar"><i></i></div></div>';
    const all = document.createElement('div'); all.className = 'w3vh-all'; all.append(el); (document.getElementById('ui') || document.body).appendChild(all); mirror(all, { hud: true });
    const q = (s) => el.querySelector(s);
    parts = { name: q('.hd b'), cls: q('.hd i'), n: q('.sp .n'), sp: q('.sp'), spBar: q('.sp .bar i'), g: q('.g'), gl: q('.g .l'), gBar: q('.g .bar i'), fu: q('.g.fu'), fuBar: q('.g.fu .bar i') };
  } catch (e) { el = null; }
  return !!el;
}
export function hideVehicleHud() { if (el) { el.classList.remove('on'); } }
// state = VehicleEntity.hudState(): {label, cls, speed, top, hull, maxHull, gauge:{label, value, color, warn}, fuel, hints:[[action, label]], boost}
export function vehicleHud(s) {
  if (!s || !mount()) return;
  const P = parts; el.classList.add('on');
  clearTimeout(hideT); hideT = setTimeout(hideVehicleHud, 400);
  const sig = s.label + '|' + s.cls; if (sig !== lastSig) { lastSig = sig; P.name.textContent = s.label; P.cls.textContent = s.cls; }
  P.n.textContent = String(Math.round(s.speed || 0));
  P.spBar.style.setProperty('--w', Math.min(1, (s.speed || 0) / Math.max(1, s.top || 1)).toFixed(3)); P.sp.classList.toggle('boost', !!s.boost);
  const g = s.gauge; P.g.style.display = g ? '' : 'none';
  if (g) { P.gl.textContent = g.label || ''; P.gBar.style.setProperty('--w', Math.max(0, Math.min(1, +g.value || 0)).toFixed(3)); P.gBar.style.setProperty('--c', hex(g.color, '#4dc3ff')); P.g.classList.toggle('warn', !!g.warn); }
  P.fu.style.display = s.fuel == null ? 'none' : ''; if (s.fuel != null) { P.fuBar.style.setProperty('--w', Math.max(0, Math.min(1, s.fuel)).toFixed(3)); P.fuBar.style.setProperty('--c', s.fuel < 0.2 ? '#ff5a5a' : '#ffd23f'); }
}

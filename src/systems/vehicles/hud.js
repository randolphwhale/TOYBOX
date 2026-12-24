// W3-01 Vehicles: the HUD card (mech_vehicles.md section 2: speedo, class gauge, hull pips, fuel, control hints).
// Self-mounting overlay under #ui (falls back to body); VehicleEntity calls vehicleHud(state) while ridden (about 10 times a second)
// and the card hides itself 0.4 s after updates stop (dismount, wreck, world disposed). No-op without a DOM (node tests).
// Keys always come from the glyph helpers (scheme + rebinding aware, 'vehicle' context): never hard-coded.
import { mirror, units } from '../../ui/handheld/mirror.js';
import { glyphHTML } from '../../input/glyphs.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.w3vh-all{position:fixed;inset:0;pointer-events:none;z-index:31} .w3vh{position:absolute;right:9u;bottom:9u;width:132u;color:#5b3a2b;padding:5u 9u 10u;font-size:14u;opacity:0;transition:opacity .2s;--hh:card #fffaf0 paper 9} .w3vh.on{opacity:1} .w3vh .hd{display:none} .w3vh .sp{display:flex;align-items:center;gap:5u} .w3vh .sp .n{font-weight:800;font-size:24u;min-width:27u;text-align:right} .w3vh .sp .u{display:none} .w3vh .bar{position:relative;flex:1;height:10u;--hh:bar} .w3vh .bar i{position:absolute;inset:0;transform-origin:left;transform:scaleX(var(--w,0));transition:transform .12s;background:var(--c,#6cc24a);--hh:plain bg 5} .w3vh .boost .bar i{background:#ff9a2e}
.w3vh .g{display:flex;align-items:center;gap:6u;margin-top:3u} .w3vh .g .l{min-width:27u;white-space:nowrap} .w3vh .g.warn .l{color:#c4283f;animation:w3vhb .5s steps(2) infinite} @keyframes w3vhb{50%{opacity:.35}} .w3vh .pips{display:flex;gap:2u;margin-top:4u;flex-wrap:wrap} .w3vh .pips:empty{display:none} .w3vh .pips i{width:12u;height:11u;--hh:plain #e2c998 4} .w3vh .pips i.on{--hh:icon heart}
.w3vh .ht{position:absolute;right:0;bottom:calc(100% + 5u);display:flex;flex-direction:column;align-items:flex-end;gap:3u;color:#fff;font-size:14.5u;transition:opacity .4s} .w3vh .ht span{white-space:nowrap;--hh-text:bare} .w3vh .ht .tb-key{--hh-text:plain} .w3vh.told .ht{opacity:0}
`;
let el = null, parts = null, hideT = null, toldT = null, // the keys are shown for a few seconds after getting in
   lastSig = '', lastHints = '';
const hex = (c, d) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : typeof c === 'string' ? c : d);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const G = (a) => { try { return glyphHTML(a, { context: 'vehicle', size: 'inline', noUnboundNote: true }); } catch (e) { return ''; } };

function mount() {
  if (el || typeof document === 'undefined' || !document.createElement) return !!el;
  try {
    const st = document.createElement('style'); st.textContent = units(CSS); (document.head || document.body).appendChild(st);
    el = document.createElement('div'); el.className = 'w3vh';
    el.innerHTML = '<div class="hd"><b></b><i></i></div><div class="sp"><span class="n">0</span><span class="u">m/s</span><div class="bar"><i></i></div></div>'
      + '<div class="g"><span class="l"></span><div class="bar"><i></i></div></div><div class="g fu"><span class="l">Fuel</span><div class="bar"><i></i></div></div><div class="pips"></div><div class="ht"></div>';
    const all = document.createElement('div'); all.className = 'w3vh-all'; all.append(el); (document.getElementById('ui') || document.body).appendChild(all); mirror(all, { hud: true });
    const q = (s) => el.querySelector(s);
    parts = { name: q('.hd b'), cls: q('.hd i'), n: q('.sp .n'), sp: q('.sp'), spBar: q('.sp .bar i'), g: q('.g'), gl: q('.g .l'), gBar: q('.g .bar i'), fu: q('.g.fu'), fuBar: q('.g.fu .bar i'), pips: q('.pips'), ht: q('.ht') };
  } catch (e) { el = null; }
  return !!el;
}
export function hideVehicleHud() { if (el) { el.classList.remove('on'); delete el.dataset.in; } }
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
  const max = Math.min(20, Math.max(0, s.maxHull | 0)), cur = Math.max(0, Math.ceil(s.hull ?? max));
  const pk = cur + '/' + max; if (P.pips.dataset.k !== pk) { P.pips.dataset.k = pk; P.pips.innerHTML = Array.from({ length: max }, (_, i) => `<i class="${i < cur ? 'on' : ''}"></i>`).join(''); }
  const hk = (s.hints || []).map((h) => h.join(':')).join('|');
  if (hk !== lastHints || !el.dataset.in) { lastHints = hk; el.dataset.in = 1; el.classList.remove('told'); clearTimeout(toldT); toldT = setTimeout(() => el.classList.add('told'), 9000); P.ht.innerHTML = (s.hints || []).slice(0, 7).map(([a, l]) => `<span>${G(a)} ${esc(l)}</span>`).join(''); }
}

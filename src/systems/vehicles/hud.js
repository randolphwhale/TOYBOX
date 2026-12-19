// W3-01 Vehicles: the HUD card (mech_vehicles.md section 2: speedo, class gauge, hull pips, fuel, control hints).
// Self-mounting overlay under #ui (falls back to body); VehicleEntity calls vehicleHud(state) while ridden (about 10 times a second)
// and the card hides itself 0.4 s after updates stop (dismount, wreck, world disposed). No-op without a DOM (node tests).
// Keys always come from the glyph helpers (scheme + rebinding aware, 'vehicle' context): never hard-coded.
import { glyphHTML } from '../../input/glyphs.js';

const CSS = `
.w3vh{position:absolute;right:18px;bottom:104px;width:236px;pointer-events:none;z-index:31;font-family:var(--font,system-ui,sans-serif);color:#fff;
 background:linear-gradient(180deg,#232a3aee,#161b27ee);border:3px solid #ffc61a;border-radius:18px;padding:9px 12px 8px;box-shadow:0 6px 0 #0005;
 opacity:0;transform:translateY(14px) scale(.96);transition:opacity .2s,transform .25s cubic-bezier(.2,1.5,.4,1)}
.w3vh.on{opacity:1;transform:none}
.w3vh .hd{display:flex;align-items:baseline;gap:6px;margin-bottom:4px}
.w3vh .hd b{flex:1;font-weight:900;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w3vh .hd i{font-style:normal;font-size:10px;font-weight:900;color:#ffd98a;text-transform:uppercase;letter-spacing:.06em}
.w3vh .sp{display:flex;align-items:center;gap:8px}
.w3vh .sp .n{font-weight:900;font-size:26px;width:58px;text-align:right;font-variant-numeric:tabular-nums;line-height:1}
.w3vh .sp .u{font-size:10px;color:#fff9;font-weight:800;width:22px}
.w3vh .bar{flex:1;height:10px;border-radius:6px;background:#ffffff1c;overflow:hidden;position:relative}
.w3vh .bar i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:var(--c,#52d06a);transform-origin:left;transform:scaleX(var(--w,0));width:100%;transition:transform .12s}
.w3vh .boost .bar i{background:linear-gradient(90deg,#ff8a2a,#ffd23f)}
.w3vh .g{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:11px;font-weight:900}
.w3vh .g .l{width:82px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e6ecff}
.w3vh .g.warn .l{color:#ff7a6a;animation:w3vhb .5s steps(2) infinite}
@keyframes w3vhb{50%{opacity:.35}}
.w3vh .pips{display:flex;gap:3px;margin-top:6px;flex-wrap:wrap}
.w3vh .pips i{width:12px;height:8px;border-radius:3px;background:#ffffff22}
.w3vh .pips i.on{background:#ff5a5a;box-shadow:0 0 4px #ff5a5a88}
.w3vh .ht{margin-top:7px;display:flex;flex-wrap:wrap;gap:3px 9px;font-size:11px;font-weight:700;color:#dfe8ff}
.w3vh .ht span{white-space:nowrap}
`;
let el = null, parts = null, hideT = null, lastSig = '', lastHints = '';
const hex = (c, d) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : typeof c === 'string' ? c : d);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const G = (a) => { try { return glyphHTML(a, { context: 'vehicle', size: 'inline', noUnboundNote: true }); } catch (e) { return ''; } };

function mount() {
  if (el || typeof document === 'undefined' || !document.createElement) return !!el;
  try {
    const st = document.createElement('style'); st.textContent = CSS; (document.head || document.body).appendChild(st);
    el = document.createElement('div'); el.className = 'w3vh';
    el.innerHTML = '<div class="hd"><b></b><i></i></div><div class="sp"><span class="n">0</span><span class="u">m/s</span><div class="bar"><i></i></div></div>'
      + '<div class="g"><span class="l"></span><div class="bar"><i></i></div></div><div class="g fu"><span class="l">Fuel</span><div class="bar"><i></i></div></div><div class="pips"></div><div class="ht"></div>';
    (document.getElementById('ui') || document.body).appendChild(el);
    const q = (s) => el.querySelector(s);
    parts = { name: q('.hd b'), cls: q('.hd i'), n: q('.sp .n'), sp: q('.sp'), spBar: q('.sp .bar i'), g: q('.g'), gl: q('.g .l'), gBar: q('.g .bar i'), fu: q('.g.fu'), fuBar: q('.g.fu .bar i'), pips: q('.pips'), ht: q('.ht') };
  } catch (e) { el = null; }
  return !!el;
}
export function hideVehicleHud() { if (el) el.classList.remove('on'); }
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
  if (hk !== lastHints) { lastHints = hk; P.ht.innerHTML = (s.hints || []).slice(0, 7).map(([a, l]) => `<span>${G(a)} ${esc(l)}</span>`).join(''); }
}

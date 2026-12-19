// k1_view HUD (kit chunk; imported only by src/kits/view/runtime.js): the screen flip between fixed rooms, the room name banner,
// the depth-layer chip of a side-scroller with layers, and a short controls tip when a view starts (keys through the Bindings glyphs,
// so both control schemes read their own keys). Headless (no document): every method is a no-op.
import { glyphText, getFamily } from '../../input/glyphs.js';
import { HudLayout } from '../hud/layout.js';

const CSS = `.vw-hud{position:absolute;inset:0;pointer-events:none;z-index:6;font-family:inherit}
.vw-flash{position:absolute;inset:0;background:#0b0a14;opacity:0;transition:opacity .1s linear}
.vw-tip{position:absolute;left:50%;bottom:92px;transform:translate(-50%,12px);opacity:0;transition:opacity .3s,transform .3s;background:rgba(18,16,34,.82);color:#fff;
  padding:8px 16px;border-radius:14px;font-size:15px;font-weight:700;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.35)}
.vw-tip.on{opacity:1;transform:translate(-50%,0)} .vw-tip .sep{opacity:.45;margin:0 8px}
.vw-room{position:absolute;left:50%;top:84px;transform:translateX(-50%);opacity:0;transition:opacity .35s;color:#fff;font-size:22px;font-weight:800;letter-spacing:.04em;
  text-shadow:0 2px 0 #3a2a5a,0 0 14px rgba(0,0,0,.5)} .vw-room.on{opacity:1}
.vw-layer{position:absolute;right:18px;top:120px;display:flex;gap:5px;opacity:0;transition:opacity .3s} .vw-layer.on{opacity:1}
.vw-layer i{width:26px;height:8px;border-radius:4px;background:rgba(255,255,255,.3);box-shadow:0 1px 0 rgba(0,0,0,.35)} .vw-layer i.cur{background:#8fd0ff}`;
let cssDone = false;
const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
const TIPS = {
  side: () => '{left} {right} Run<span class="sep">·</span>{jump} Jump<span class="sep">·</span>Jump at a wall, {jump} again to kick off',
  sideFlip: () => '{flipView} Flip into 3D',
  explore: () => '{flipView} Return to your 2D lane',
  sideDoor: () => '{action} or {up} at a Layer Door: change path',
  top: (o) => (o.jump ? '{jump} Jump<span class="sep">·</span>' : '') + '{attack} Attack<span class="sep">·</span>' + (getFamily() === 'th' ? 'Aim with {lookLeft} {lookUp} {lookDown} {lookRight}' : 'Aim with the mouse'),
};
export function createViewHud(ctx) {
  const api = { flash() {}, tip() {}, room() {}, layer() {}, update() {}, dispose() {} };
  if (!hasDom()) return api;
  if (!cssDone) { cssDone = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const host = document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'vw-hud';
  root.innerHTML = '<div class="vw-flash"></div><div class="vw-tip"></div><div class="vw-room"></div><div class="vw-layer"></div>';
  host.appendChild(root);
  const $ = (s) => root.querySelector(s); const el = { flash: $('.vw-flash'), tip: $('.vw-tip'), room: $('.vw-room'), layer: $('.vw-layer') };
  let reg = null; try { reg = HudLayout.register?.('bc', 'vwtip', '.vw-hud .vw-tip.on'); } catch (e) { reg = null; }
  const shown = new Set(); let tipT = 0, roomT = 0, flashT = 0;
  api.flash = (sec = 0.28) => { flashT = sec; el.flash.style.transition = 'opacity .08s linear'; el.flash.style.opacity = '1'; };
  const queue = [];
  let curKind = '', pendingTip;
  const showTip = (kind, o) => { curKind = kind; try { el.tip.innerHTML = glyphText(TIPS[kind](o)); } catch (e) { return; } el.tip.classList.add('on'); tipT = o.seconds || 6; };
  api.tip = (kind, o = {}) => {
    if(kind==='explore'||kind==='sideFlip'){
      clearTimeout(pendingTip);
      for(const [k] of queue)shown.delete(k);
      queue.length=0;
      showTip(kind,{seconds:3.5});
      return;
    }
    if(curKind==='explore'&&kind!=='explore'){
      el.tip.classList.remove('on');tipT=0;curKind='';
    }
    // a new view drops queued tips meant for another view (eg the side-door tip once a top-down zone starts)
    const fam = (k) => (k.startsWith('side') ? 'side' : 'top');
    for (let i = queue.length - 1; i >= 0; i--) if (fam(queue[i][0]) !== fam(kind)) { shown.delete(queue[i][0]); queue.splice(i, 1); }
    if (shown.has(kind) || !TIPS[kind]) return; shown.add(kind);
    if (tipT > 0.4 && curKind && fam(curKind) !== fam(kind)) tipT = 0.4;
    if (tipT > 0) queue.push([kind, o]); else showTip(kind, o);
  };
  api.room = (name) => { if (!name) return; el.room.textContent = name; el.room.classList.add('on'); roomT = 2.2; };
  api.layer = (cur, n) => { if (!(n > 1)) { el.layer.classList.remove('on'); return; } el.layer.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === cur ? 'cur' : ''}"></i>`).join(''); el.layer.classList.add('on'); };
  api.update = (dt) => {
    if (tipT > 0 && (tipT -= dt) <= 0) { el.tip.classList.remove('on'); if (queue.length) { const [k, o] = queue.shift(); pendingTip=setTimeout(() => showTip(k, o), 350); } }
    if (roomT > 0 && (roomT -= dt) <= 0) el.room.classList.remove('on');
    if (flashT > 0 && (flashT -= dt) <= 0) { el.flash.style.transition = 'opacity .2s linear'; el.flash.style.opacity = '0'; }
  };
  api.dispose = () => { clearTimeout(pendingTip); try { root.remove(); } catch (e) {} try { reg?.(); } catch (e) {} };
  return api;
}

// k1_view HUD (kit chunk; imported only by src/kits/view/runtime.js): the screen flip between fixed rooms, the room name banner,
// the depth-layer chip of a side-scroller with layers, and a short controls tip when a view starts (keys through the Bindings glyphs,
// so both control schemes read their own keys). Headless (no document): every method is a no-op.
import { mirror, units } from '../handheld/mirror.js';
import { glyphText, glyphInfo, getFamily, onGlyphChange } from '../../input/glyphs.js';
import { HudLayout } from '../hud/layout.js';

const CSS = `
/* laid out in units (12u), drawn by handheld/mirror.js: --hh names what stands behind an element */
.vw-hud{position:fixed;inset:0;pointer-events:none;z-index:6;color:#5b3a2b} .vw-flash{position:absolute;inset:0;opacity:0;transition:opacity .1s linear;z-index:-1;--hh:veil #0b0a14 1} .vw-tip{position:absolute;left:50%;bottom:var(--hz-vwtip,92px);transform:translate(-50%,3u);opacity:0;transition:opacity .3s,transform .3s;padding:4u 12u 8u;font-size:15u;width:max-content;max-width:min(330u,64vw);text-align:center;box-sizing:border-box;line-height:1.25;--hh:card #fffaf0 paper 9} .vw-tip.on{opacity:1;transform:translate(-50%,0)} .vw-tip .sep{margin:0 5u;color:#8f6d5b}
.vw-tip.return{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:2u 8u} .vw-tip.return.north{top:var(--hz-vwreturn,18px);bottom:auto;max-width:min(330u,var(--hz-tc-w,62vw),80vw)} .vw-tip .vw-result{font-size:14u;color:#1f7a72} .vw-tip .vw-result.alt{color:#a8702a} .vw-tip .vw-result.warn{color:#c4283f} .vw-tip .vw-time{padding:1u 5u 3u;--hh:sunk #ecd8ae 5}
@media (prefers-reduced-motion:reduce){.vw-tip,.vw-layer,.vw-room{transition:none}} .vw-room{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;top:var(--hz-vwroom,44u);opacity:0;transition:opacity .35s;color:#fff;font-size:25u;font-weight:800;--hh-text:bare} .vw-room.on{opacity:1} .vw-layer{position:absolute;right:9u;top:62u;display:flex;gap:3u;opacity:0;transition:opacity .3s} .vw-layer.on{opacity:1} .vw-layer i{width:15u;height:9u;--hh:sunk #ecd8ae 4} .vw-layer i.cur{--hh:btn teal 4}`;
let cssDone = false;
const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
const TIPS = {
  side: () => '{left} {right} Run<span class="sep">·</span>{jump} Jump<span class="sep">·</span>Jump at a wall, {jump} again to kick off',
  sideFlip: () => '{flipView} Flip into 3D',
  sideDoor: () => '{action} or {up} to change paths at a Layer Door',
  top: (o) => (o.jump ? '{jump} Jump<span class="sep">·</span>' : '') + '{attack} Attack<span class="sep">·</span>' + (getFamily() === 'th' ? 'Aim with {lookLeft} {lookUp} {lookDown} {lookRight}' : 'Aim with the mouse'),
};
export function createViewHud(ctx) {
  const api = { flash() {}, tip() {}, clearTips() {}, returnGuide() {}, room() {}, layer() {}, cross() {}, update() {}, dispose() {} };
  if (!hasDom()) return api;
  if (!cssDone) { cssDone = true; const st = document.createElement('style'); st.textContent = units(CSS); document.head.appendChild(st); }
  const host = document.getElementById('ui') || document.body;
  const root = document.createElement('div'); root.className = 'vw-hud';
  root.innerHTML = '<div class="vw-flash"></div><div class="vw-tip" role="status" aria-live="polite"></div><div class="vw-room"></div><div class="vw-layer"></div>';
  host.appendChild(root); const drawn = mirror(root, { hud: true });
  const $ = (s) => root.querySelector(s); const el = { flash: $('.vw-flash'), tip: $('.vw-tip'), room: $('.vw-room'), layer: $('.vw-layer') };
  const below=HudLayout.register('bc','vwtip','.vw-hud .vw-tip.on:not(.north)');
  const above=HudLayout.register('tc','vwreturn','.vw-hud .vw-tip.on.north');
  const title=HudLayout.register('tc','vwroom','.vw-hud .vw-room.on'); // the room's name and messages take turns down the screen
  const shown = new Set(); let tipT = 0, roomT = 0, flashT = 0;
  api.flash = (sec = 0.28) => { flashT = sec; el.flash.style.transition = 'opacity .08s linear'; el.flash.style.opacity = '1'; };
  const queue = [];
  let curKind='', gap=0, guideKey='', canFlip=true, seated=false;
  const keyOptions = mounted => ({
    context:mounted ? 'vehicle' : 'foot',
    bindings:ctx.input?.bindings,
  });
  function flipKey(mounted,verb) {
    const opts=keyOptions(mounted);
    if (glyphInfo('flipView',opts).unbound) return 'Bind Flip in Controls';
    return glyphText('{flipView} '+verb,opts);
  }
  function showTip(kind,o) {
    curKind=kind;
    seated=!!ctx.player?.mounted;
    el.tip.innerHTML=kind==='sideFlip'
      ? (seated&&!canFlip ? 'Dismount to flip into 3D' : flipKey(seated,'Flip into 3D'))
      : glyphText(TIPS[kind](o));
    el.tip.classList.add('on');
    tipT=o.seconds || 6;
  }
  api.clearTips=()=>{
    for (const [k] of queue) shown.delete(k);
    queue.length=0;
    gap=tipT=0;curKind=guideKey='';
    el.tip.classList.remove('on','return','north');
    el.tip.textContent='';
  };
  api.tip=(kind,o={})=>{
    if (kind==='sideFlip') {
      api.clearTips();
      showTip(kind,{seconds:3.5});
      return;
    }
    if (shown.has(kind) || !TIPS[kind]) return;
    shown.add(kind);
    if (tipT>0 || gap>0) queue.push([kind,o]);else showTip(kind,o);
  };
  api.returnGuide=(result,seconds,mounted,{north=false,off=''}={})=>{
    if (!result) {
      if (curKind==='explore') api.clearTips();
      return;
    }
    const {status,airborne}=result, countdown=Math.ceil(seconds||0);
    const key=[status,airborne,countdown,mounted,north,off,getFamily()].join('|');
    if (key===guideKey) return;
    // All strings come from the fixed labels here or the escaped input glyph.
    const elsewhere=status==='origin' ? 'Back to start' : status==='nearby' ? 'Nearby' : '';
    const statusText=status==='blocked' ? 'Lane blocked' : airborne ? (elsewhere ? elsewhere+' · In air' : 'In air') : elsewhere;
    const style=status==='blocked'||airborne ? 'warn' : 'alt';
    const label=status==='blocked' ? 'Move along the lane' : flipKey(mounted,'Return to your 2D lane');
    const note=statusText ? ' <span class="vw-result '+style+'">'+statusText+'</span>' : '';
    const where=off && status!=='blocked' ? ' <span class="vw-result">'+off+'</span>' : '';
    const clock=countdown ? ' <span class="vw-time">'+countdown+' s</span>' : '';
    curKind='explore';guideKey=key;
    el.tip.innerHTML='<span>'+label+'</span>'+note+where+clock;
    el.tip.classList.toggle('north',north);
    el.tip.classList.add('on','return');
  };
  // At a crossing: which key turns off there. It comes and goes with the crossing, and never pushes another message away.
  let crossing='';
  api.cross=ways=>{
    const key=ways ? (ways.up ? '{up} ' : '')+(ways.down ? '{down} ' : '')+'Turn here' : '';
    if (key===crossing && (!key || curKind==='cross')) return;
    if (key && tipT>0 && curKind!=='cross' && curKind!=='sideFlip') return;
    if (key && curKind==='sideFlip') tipT=0;
    crossing=key;
    if (key) {curKind='cross';el.tip.innerHTML=glyphText(key,keyOptions(false));el.tip.classList.add('on');}
    else if (curKind==='cross') {curKind='';el.tip.classList.remove('on');}
  };
  // World input is attached after the HUD. Subscribe once the actual
  // Bindings instance is available, and follow scheme/layout changes too.
  let bound=null, unbind;
  const refresh=()=>{
    guideKey='';
    if (curKind==='sideFlip' && tipT>0) showTip(curKind,{seconds:tipT});
  };
  const unwatch=onGlyphChange(refresh);
  api.room = (name) => { if (!name) return; el.room.textContent = name; el.room.classList.add('on'); roomT = 2.2; };
  api.layer = (cur, n) => { if (!(n > 1)) { el.layer.classList.remove('on'); return; } el.layer.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === cur ? 'cur' : ''}"></i>`).join(''); el.layer.classList.add('on'); };
  api.update = (dt,allowed=true) => {
    if (ctx.input?.bindings!==bound) {
      unbind?.();
      bound=ctx.input?.bindings;
      unbind=bound?.onChange?.(refresh);
      refresh();
    }
    if (curKind==='sideFlip' && (allowed!==canFlip || !!ctx.player?.mounted!==seated)) {
      canFlip=allowed;
      refresh();
    }
    if (tipT>0 && (tipT-=dt)<=0) {el.tip.classList.remove('on');gap=queue.length ? .35 : 0;}
    else if (gap>0 && (gap-=dt)<=0 && queue.length) showTip(...queue.shift());
    if (roomT > 0 && (roomT -= dt) <= 0) el.room.classList.remove('on');
    if (flashT > 0 && (flashT -= dt) <= 0) { el.flash.style.transition = 'opacity .2s linear'; el.flash.style.opacity = '0'; }
  };
  api.dispose = () => { unwatch(); unbind?.(); try { drawn.stop(); root.remove(); } catch (e) {} below(); above(); title(); };
  return api;
}

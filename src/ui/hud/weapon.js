// S2. Weapon & ammo widget (bottom right) and the aim / flight reticle (screen centre).
// Reads ctx.equipment (S1: active, list, back, ammo(id), clip(id)) + ctx.player.loadout (reloadT, charge, fuel) and listens to
// 'equip' / 'ammo' / 'enemyDied' (hit marker). Everything is feature-detected so the widget never throws.
// F3 crosshair: the reticle is placed in CSS px at the exact crosshair point of the aim service (systems/aim.js reticle()):
// the canvas centre (canvas getBoundingClientRect, so devicePixelRatio / letterboxing / HUD-root offsets cannot shift it)
// while aiming, the craft guns' convergence point while flying. Hot = an enemy under it (or soft-assisted), blocked ring =
// the muzzle line hits something before the target, hit / kill markers from ProjectileEntity -> aim.markHit.
import { h } from '../../editor/dom.js';
import {glyphHTML,onGlyphChange} from '../../input/glyphs.js';
import { getFranchise } from '../../core/constants.js';
import { getWeapon } from '../../systems/api.js';
import { getAim, crosshairCss } from '../../systems/aim.js';
import { weaponCharge } from '../../systems/weaponMotion.js';

const hex = (c, d) => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const KIND_GLYPH = { melee: '⚔', ranged: '➶', tool: '⚒' };
const TOOL_GLYPH = { grapple: '⚓', jetpack: '✈', glider: '☂', pickaxe: '⛏', shield: '⛨' };
const glyphOf = (rec) => (typeof rec?.icon === 'string' && rec.icon.length <= 3 ? rec.icon : TOOL_GLYPH[rec?.tool] || KIND_GLYPH[rec?.kind] || '✦');
const colorOf = (rec) => hex(rec?.color, null) || hex(getFranchise(rec?.franchise)?.color, '#ff8a1f');
// Silhouettes remain distinguishable in the small reserve slots, where
// the equipped name and its era colour are absent.
const galleryIcons={
  gallery_flint:'M5 13h6L8 8l4-1 3 6h15v4H15l-3 2-5 7-4-3 5-7H5Z',
  gallery_musket:'M1 16l11-3-1-4 3 1 1 3h16v3H14l-4 4-9 2Z',
  gallery_blunder:'M2 15h9l-2-5 4 1 1 4h4l11-6v14l-11-5h-5L3 23Z',
  gallery_six:'M4 13h4v-2h9v2h13v4H17v3H9l-3 6-4-2 4-7H4ZM11 13v5h3v-5Z',
  gallery_pistol:'M5 10h23v6H16v3h-5l-2 7H4l3-10H5Z',
  gallery_smg:'M2 12h5v2h4v-3h14v2h5v4h-7l2 7h-5l-2-7h-3l-2 6H9l1-6H2Z',
  gallery_carbine:'M2 13h9V9h9v4h6v2h5v2h-9v5h-5v-5h-3l-2 5H8l1-5-7 3Z',
  gallery_pump:'M1 16l10-3h20v3h-6v4h-9v-3h-5l-9 5Z',
  gallery_scope:'M1 14h10v-2H8V8h13v4h-5v2h15v3h-8l3 5-3 1-4-6h-6l-2 5H8l1-5-8 3Z',
  gallery_prism:'M2 14h9l5-8 6 8h8v4H18l-4 5h-4l1-5-9 2ZM16 11l-2 4h4Z',
  gallery_comet:'M2 14h10a8 8 0 1 1 0 4h-1l-3 5H5l1-5-4 2ZM16 14v4h8v-4Z',
  gallery_wisp:'M2 15h10l-3-7 14 4 7-2-4 6 4 6-7-2-14 5 3-7H2Z',
  gallery_rail:'M1 12h12V9h6v3h12v3H17v2h14v3H13l-3 4H6l1-5H1Z'
};
function setGlyph(el,rec){
  const path=galleryIcons[rec?.id];
  if(typeof path!=='string'){el.textContent=glyphOf(rec);return}
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),shape=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('aria-hidden','true');
  shape.setAttribute('d',path);shape.setAttribute('transform','rotate(-24 16 16)');
  shape.setAttribute('fill-rule','evenodd');svg.append(shape);el.replaceChildren(svg);
}

export class WeaponWidget {
  constructor(root) {
    this.ico = h('div', { class: 'hx-wico' }); this.wname = h('div', { class: 'hx-wname' }); this.ammo = h('div', { class: 'hx-ammo hx-num' });
    this.reloadI = h('i'); this.reload = h('div', { class: 'hx-reload' }, this.reloadI);
    this.main = h('div', { class: 'hx-wmain hx-panel' }, h('div', { class: 'hx-wtxt' }, this.wname, this.ammo, this.reload), this.ico);
    this.chargeI = h('i'); this.charge = h('div', { class: 'hx-charge' }, this.chargeI);
    this.slots = h('div', { class: 'hx-slots' });
    this.el = h('div', { class: 'hx-weapon empty' }, this.charge, this.main, this.slots);
    root.append(this.el);
    this.ret = h('div', { class: 'hx-reticle' }, h('i'), h('i'), h('i'), h('i'), h('b'));
    this.hit = h('div', { class: 'hx-hitmark' });
    this.blk = h('div', { class: 'hx-aimblock' });
    this.batKey=h('span');this.batText=h('b');
    this.bat=h('div',{class:'hx-bat-cue'},this.batKey,this.batText);
    this.bat.hidden=true;
    root.append(this.ret, this.blk, this.hit,this.bat);
    this.root = root; this.ctx = null; this.L = {}; this.rayT = 0; this.hot = false; this.pos = { x: NaN, y: NaN }; this.hitAt = -1; this.shotAt = -1;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.L = {}; this.sig = '';
    this._offBat?.();this._offBat=onGlyphChange(()=>{this.L.bat=null;});
    on('equip', () => { this.sig = ''; });
    on('ammo', (p) => { if (p?.id && p.id === this.ctx?.equipment?.active) { this.ammo.classList.remove('bump'); void this.ammo.offsetWidth; this.ammo.classList.add('bump'); } });
    on('enemyDied', (p) => { const pl = this.ctx?.player; if (!pl || !p?.pos || p.pos.distanceTo?.(pl.pos) > 40) return; if (this.ctx?.aim?.hitT > 0) return; this.flashHit('kill'); });
  }
  detach() {
    this.ctx=null;this.ret.classList.remove('show');this.blk.classList.remove('show');
    this._offBat?.();this._offBat=null;this.bat.hidden=true;
    this.root.classList.remove('in-hand-view');
  }
  flashHit(kind) { const el = this.hit; el.classList.remove('show'); el.classList.toggle('kill', kind === 'kill'); void el.offsetWidth; el.classList.add('show'); }
  // canvas rect -> crosshair css point inside the HUD root
  _frame(ctx) {
    let cv = null; try { cv = ctx.worldRef?.deps?.dom || ctx.worldRef?.deps?.renderer?.domElement || null; } catch (e) { cv = null; }
    const rr = this.root?.getBoundingClientRect?.(); const cr = cv?.getBoundingClientRect?.() || rr;
    if (!cr || !(cr.width > 0)) return null;
    const c = crosshairCss(cr, rr || { left: 0, top: 0 }, globalThis.devicePixelRatio || 1);
    return { cx: c.x, cy: c.y, w: cr.width, h: cr.height };
  }
  _place(el, x, y) { el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px'; }
  update(dt) {
    const ctx = this.ctx; if (!ctx) return;
    const eq = ctx.equipment, pl = ctx.player, lo = pl?.loadout;
    const list = Array.isArray(eq?.list) ? eq.list : [], back = eq?.back ?? null, act = eq?.active ?? null;
    const sig = list.join(',') + '|' + back + '|' + act;
    if (sig !== this.sig) {
      this.sig = sig;
      const rec = act ? getWeapon(act) : back ? getWeapon(back) : null;
      this.el.classList.toggle('empty', !rec);
      if (rec) { setGlyph(this.ico,rec); this.ico.style.setProperty('--c', colorOf(rec)); this.wname.textContent = rec.label || act; }
      this.slots.replaceChildren(...list.map((id) => { const r = getWeapon(id),el=h('div', { class: 'hx-slot' + (id === act ? ' on' : ''), title: r?.label || id, style: { '--c': colorOf(r) } });setGlyph(el,r);return el; }),
        ...(back ? [(() => { const r = getWeapon(back); return h('div', { class: 'hx-slot back', title: (r?.label || back) + ' (back)' }, glyphOf(r)); })()] : []));
      this.slots.style.display = list.length + (back ? 1 : 0) > 1 ? '' : 'none';
      this.L = {};
    }
    const id = act || back, rec = id ? eq.record?.(id)??getWeapon(id) : null;
    // ammo
    let txt = '', out = false;
    if (rec) {
      const res = typeof eq.ammo === 'function' ? eq.ammo(id) : Infinity;
      const clip = typeof eq.clip === 'function' ? eq.clip(id) : 0;
      if (rec.tool === 'jetpack' && lo && Number.isFinite(lo.fuel)) txt = `${Math.round((lo.fuel / (lo.fuelMax || 1)) * 100)}<small>% fuel</small>`;
      else if (rec.kind === 'ranged' || rec.projectile) {
        if (rec.clip > 0) { txt = `${clip}<small>/ ${Number.isFinite(res) ? res : '∞'}</small>`; out = clip <= 0 && !(res > 0); }
        else if (Number.isFinite(res)) { txt = String(res); out = res <= 0; }
        else txt = '∞';
      } else txt = rec.kind === 'melee' ? '<small>melee</small>' : '<small>tool</small>';
    }
    if (this.L.txt !== txt) { this.ammo.innerHTML = txt; this.L.txt = txt; }
    if (this.L.out !== out) { this.ammo.classList.toggle('out', out); this.L.out = out; }
    const rl = lo && lo.reloadT > 0 && rec?.reload ? Math.max(0, Math.min(1, 1 - lo.reloadT / rec.reload)) : -1;
    if (this.L.rl !== rl) { this.reload.style.display = rl >= 0 ? '' : 'none'; if (rl >= 0) this.reloadI.style.transform = `scaleX(${rl})`; this.L.rl = rl; }
    const power=weaponCharge(pl,rec);
    const ch = power > 0.02 ? Math.min(1, power) : 0;
    if (this.L.ch !== ch) { this.charge.style.visibility = ch ? 'visible' : 'hidden'; this.chargeI.style.transform = `scaleX(${ch})`; this.L.ch = ch; }
    // reticle: aiming (S1 loadout / ctx.aim) or flying a craft
    const m = pl?.mounted; const flight = !!(m && (m.isCraft || m.rec?.model)) || ctx.camera?.activeMode === 'flight';
    const aiming = !!(ctx.firstPerson?.active || lo?.aiming || pl?.aiming || ctx.aim?.active) || ctx.camera?.activeMode === 'aim';
    let rt = null; if (!pl?.dead && (aiming || flight)) { try { rt = getAim(ctx)?.reticle?.() || null; } catch (e) { rt = null; } }
    // flying: only an armed craft shows the gun reticle (at its convergence point)
    const show = !pl?.dead && (aiming || (flight && rt?.mode === 'flight'));
    if (this.L.show !== show) { this.ret.classList.toggle('show', show); this.L.show = show; }
    if (this.L.fl !== flight) { this.ret.classList.toggle('flight', flight); this.L.fl = flight; }
    const fp=ctx.firstPerson;
    // Keep the ammunition and charge meter on the opposite side from
    // the hand, including melee poses, bowstrings and reload animations.
    const left=!!(fp?.active&&!ctx.borrow?.host);
    if(this.L.left!==left){
      this.root.classList.toggle('in-hand-view',left);
      this.el.classList.toggle('hx-hand-view',left);this.L.left=left;
    }
    const cue=pl?.dead||m||ctx.borrow?.host||lo?.carry?.item?'':lo?.batCue||'';
    if(cue!==this.L.bat){
      this.L.bat=cue;this.bat.hidden=!cue;
      if(cue){
        this.bat.dataset.phase=cue;
        this.batKey.hidden=cue!=='swing';
        if(cue==='swing')this.batKey.innerHTML=glyphHTML('attack',{context:'foot',size:'inline'});
        this.batText.textContent=cue==='incoming'?'Incoming':cue==='swing'?'Swing!':'Return!';
      }
    }
    const sight=!!(show&&fp?.active&&!ctx.borrow?.host&&rec?.kind==='ranged');
    if(this.L.sight!==sight){
      this.ret.classList.toggle('sight',sight);this.L.sight=sight;
      this.rayT=0;this.direct=false;
    }
    const draw=sight?Math.round(ch*100):0;
    if(this.L.draw!==draw){
      this.ret.classList.toggle('draw',draw>0);
      this.ret.classList.toggle('full',draw===100);
      if(draw)this.ret.style.setProperty('--pull',draw+'%');
      this.L.draw=draw;
    }
    if (show) {
      const fr = this._frame(ctx);
      if (fr) {
        const x = fr.cx + (rt?.ndcX || 0) * fr.w * 0.5, y = fr.cy - (rt?.ndcY || 0) * fr.h * 0.5;
        if (!(Math.abs(x - this.pos.x) <= 0.05 && Math.abs(y - this.pos.y) <= 0.05)) { /* NaN at start: placed once */ this.pos.x = x; this.pos.y = y; this._place(this.ret, x, y); this._place(this.hit, x, y); }
        if(sight){
          // Accuracy cue only. Keep the dot on the eye ray even when the
          // weapon's maximum spread would extend off the screen.
          const half=(lo?.shotSpread?.(rec)??rec.spread)*Math.PI/360;
          const lens=Math.tan((ctx.camera?.camera?.fov||76)*Math.PI/360);
          const gap=Math.round(Math.min(21,fr.h*.5*Math.tan(Math.min(.65,half))/lens))-4;
          if(gap!==this.L.gap){
            this.ret.style.setProperty('--gap-x',gap+'px');
            this.ret.style.setProperty('--gap-y',Math.round(gap*.6)+'px');
            this.L.gap=gap;
          }
          if((this.rayT-=dt)<=0){
            this.rayT=.08;
            const tr=getAim(ctx)?.trace?.();
            this.direct=!!(tr?.entity&&!tr.assisted&&!tr.entity.dead);
          }
        }
        const b = rt?.blocked || (sight&&fp.cover!=null&&fp.cover<.7?{ndcX:0,ndcY:0}:null);
        if (b) this._place(this.blk, fr.cx + b.ndcX * fr.w * 0.5, fr.cy - b.ndcY * fr.h * 0.5);
        if (this.L.blk !== !!b) { this.blk.classList.toggle('show', !!b); this.L.blk = !!b; }
      }
      const hot = sight?this.direct:!!rt?.hot;
      if (hot !== this.hot) { this.hot = hot; this.ret.classList.toggle('hot', hot); }
      if (this.L.as !== !!rt?.assisted) { this.ret.classList.toggle('assist', !!rt?.assisted); this.L.as = !!rt?.assisted; }
      // shot pulse + hit / kill markers (aim service)
      const svc = ctx.aim; const st = sight?fp.shotAt:svc?.service?.lastShot?.t ?? svc?.lastShot?.t;
      const ha = svc?.service?.hitAt ?? -1, hk = svc?.service?.hitKind;
      if (ha !== this.hitAt && (svc?.service?.hitT || 0) > 0) { this.hitAt = ha; this.flashHit(hk); }
      if (st != null && st !== this.shotAt) { this.shotAt = st; this.ret.classList.remove('pulse'); void this.ret.offsetWidth; this.ret.classList.add('pulse'); }
    } else if (this.L.blk) { this.blk.classList.remove('show'); this.L.blk = false; }
  }
}

// S2. Weapon & ammo widget (bottom right) and the aim / flight reticle (screen centre).
// Reads ctx.equipment (S1: active, list, back, ammo(id), clip(id)) + ctx.player.loadout (reloadT, charge, fuel) and listens to
// 'equip' / 'ammo' / 'enemyDied' (hit marker). Everything is feature-detected so the widget never throws.
// F3 crosshair: the reticle is placed in CSS px at the exact crosshair point of the aim service (systems/aim.js reticle()):
// the canvas centre (canvas getBoundingClientRect, so devicePixelRatio / letterboxing / HUD-root offsets cannot shift it)
// while aiming, the craft guns' convergence point while flying. Hot = an enemy under it (or soft-assisted), blocked ring =
// the muzzle line hits something before the target, hit / kill markers from ProjectileEntity -> aim.markHit.
import { h } from '../../editor/dom.js';
import { getFranchise } from '../../core/constants.js';
import { getWeapon } from '../../systems/api.js';
import { getAim, crosshairCss } from '../../systems/aim.js';

const hex = (c, d) => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const KIND_GLYPH = { melee: '⚔', ranged: '➶', tool: '⚒' };
const TOOL_GLYPH = { grapple: '⚓', jetpack: '✈', glider: '☂', pickaxe: '⛏', shield: '⛨' };
const glyphOf = (rec) => (typeof rec?.icon === 'string' && rec.icon.length <= 3 ? rec.icon : TOOL_GLYPH[rec?.tool] || KIND_GLYPH[rec?.kind] || '✦');
const colorOf = (rec) => hex(rec?.color, null) || hex(getFranchise(rec?.franchise)?.color, '#ff8a1f');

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
    root.append(this.ret, this.blk, this.hit);
    this.root = root; this.ctx = null; this.L = {}; this.rayT = 0; this.hot = false; this.pos = { x: NaN, y: NaN }; this.hitAt = -1; this.shotAt = -1;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.L = {}; this.sig = '';
    on('equip', () => { this.sig = ''; });
    on('ammo', (p) => { if (p?.id && p.id === this.ctx?.equipment?.active) { this.ammo.classList.remove('bump'); void this.ammo.offsetWidth; this.ammo.classList.add('bump'); } });
    on('enemyDied', (p) => { const pl = this.ctx?.player; if (!pl || !p?.pos || p.pos.distanceTo?.(pl.pos) > 40) return; if (this.ctx?.aim?.hitT > 0) return; this.flashHit('kill'); });
  }
  detach() { this.ctx = null; this.ret.classList.remove('show'); this.blk.classList.remove('show'); }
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
      if (rec) { this.ico.textContent = glyphOf(rec); this.ico.style.setProperty('--c', colorOf(rec)); this.wname.textContent = rec.label || act; }
      this.slots.replaceChildren(...list.map((id) => { const r = getWeapon(id); return h('div', { class: 'hx-slot' + (id === act ? ' on' : ''), title: r?.label || id, style: { '--c': colorOf(r) } }, glyphOf(r)); }),
        ...(back ? [(() => { const r = getWeapon(back); return h('div', { class: 'hx-slot back', title: (r?.label || back) + ' (back)' }, glyphOf(r)); })()] : []));
      this.slots.style.display = list.length + (back ? 1 : 0) > 1 ? '' : 'none';
      this.L = {};
    }
    const id = act || back, rec = id ? getWeapon(id) : null;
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
    const ch = lo && lo.charge > 0.02 ? Math.min(1, lo.charge) : 0;
    if (this.L.ch !== ch) { this.charge.style.visibility = ch ? 'visible' : 'hidden'; this.chargeI.style.transform = `scaleX(${ch})`; this.L.ch = ch; }
    // reticle: aiming (S1 loadout / ctx.aim) or flying a craft
    const m = pl?.mounted; const flight = !!(m && (m.isCraft || m.rec?.model)) || ctx.camera?.activeMode === 'flight';
    const aiming = !!(ctx.firstPerson?.active || lo?.aiming || pl?.aiming || ctx.aim?.active) || ctx.camera?.activeMode === 'aim';
    let rt = null; if (!pl?.dead && (aiming || flight)) { try { rt = getAim(ctx)?.reticle?.() || null; } catch (e) { rt = null; } }
    // flying: only an armed craft shows the gun reticle (at its convergence point)
    const show = !pl?.dead && (aiming || (flight && rt?.mode === 'flight'));
    if (this.L.show !== show) { this.ret.classList.toggle('show', show); this.L.show = show; }
    if (this.L.fl !== flight) { this.ret.classList.toggle('flight', flight); this.L.fl = flight; }
    if (show) {
      const fr = this._frame(ctx);
      if (fr) {
        const x = fr.cx + (rt?.ndcX || 0) * fr.w * 0.5, y = fr.cy - (rt?.ndcY || 0) * fr.h * 0.5;
        if (!(Math.abs(x - this.pos.x) <= 0.05 && Math.abs(y - this.pos.y) <= 0.05)) { /* NaN at start: placed once */ this.pos.x = x; this.pos.y = y; this._place(this.ret, x, y); this._place(this.hit, x, y); }
        const b = rt?.blocked;
        if (b) this._place(this.blk, fr.cx + b.ndcX * fr.w * 0.5, fr.cy - b.ndcY * fr.h * 0.5);
        if (this.L.blk !== !!b) { this.blk.classList.toggle('show', !!b); this.L.blk = !!b; }
      }
      const hot = !!rt?.hot;
      if (hot !== this.hot) { this.hot = hot; this.ret.classList.toggle('hot', hot); }
      if (this.L.as !== !!rt?.assisted) { this.ret.classList.toggle('assist', !!rt?.assisted); this.L.as = !!rt?.assisted; }
      // shot pulse + hit / kill markers (aim service)
      const svc = ctx.aim; const st = svc?.service?.lastShot?.t ?? svc?.lastShot?.t;
      const ha = svc?.service?.hitAt ?? -1, hk = svc?.service?.hitKind;
      if (ha !== this.hitAt && (svc?.service?.hitT || 0) > 0) { this.hitAt = ha; this.flashHit(hk); }
      if (st != null && st !== this.shotAt) { this.shotAt = st; this.ret.classList.remove('pulse'); void this.ret.offsetWidth; this.ret.classList.add('pulse'); }
    } else if (this.L.blk) { this.blk.classList.remove('show'); this.L.blk = false; }
  }
}

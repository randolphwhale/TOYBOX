// S2. Weapon & ammo widget (bottom right) and the aim / flight reticle (screen centre).
// Reads ctx.equipment (S1: active, list, back, ammo(id), clip(id)) + ctx.player.loadout (reloadT, charge, fuel) and listens to
// 'equip' / 'ammo'. Everything is feature-detected so the widget never throws.
// F3 crosshair: the reticle is placed in CSS px at the exact crosshair point of the aim service (systems/aim.js reticle()):
// the canvas centre (canvas getBoundingClientRect, so devicePixelRatio / letterboxing / HUD-root offsets cannot shift it)
// while aiming, the craft guns' convergence point while flying. Hot = an enemy under it (or soft-assisted), blocked ring =
// the muzzle line hits something before the target, hit marker from ProjectileEntity -> aim.markHit.
import { h } from '../../editor/dom.js';
import { getFranchise } from '../../core/constants.js';
import { getWeapon } from '../../systems/api.js';
import { getAim, crosshairCss } from '../../systems/aim.js';

import { Pane, narrow } from '../handheld/pane.js';
import { Sign } from '../handheld/sign.js';
import { gear, gearSize, gearSpot, ring, inRing } from '../handheld/gear.js';
import { gearPicture, cutout } from '../handheld/gearPicture.js';
import { drawText } from '../handheld/letters.js';
import { C, fill } from '../handheld/style.js';

const hex = (c, d) => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);
const KIND_GLYPH = { melee: '⚔', ranged: '➶', tool: '⚒' };
const TOOL_GLYPH = { grapple: '⚓', jetpack: '✈', glider: '☂', pickaxe: '⛏', shield: '⛨' };
const glyphOf = (rec) => (typeof rec?.icon === 'string' && rec.icon.length <= 3 ? rec.icon : TOOL_GLYPH[rec?.tool] || KIND_GLYPH[rec?.kind] || '✦');
const colorOf = (rec) => hex(rec?.color, null) || hex(getFranchise(rec?.franchise)?.color, '#ff8a1f');

// the sight, the mark of a hit and the "something is in the way" sign, on the picture's own pixels: white with a dark rim
const both = (g, w, fn) => { g.lineCap = 'round'; for (const [c, d] of [[C.ink, w + 3], [C.white, w]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = d; fn(d, c); } };
function sight(g, m, o = {}) {
  const near = o.hot ? 4 : o.pulse ? 9 : 6, far = near + (o.flight ? 3 : 5), white = o.hot ? '#ff6a78' : C.white; g.lineCap = 'round';
  for (const [c, d] of [[C.ink, 5], [white, 2.4]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = d; g.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(m + x * near, m + y * near); g.lineTo(m + x * far, m + y * far); } g.stroke(); if (o.flight || o.assist) { g.beginPath(); g.arc(m, m, o.flight ? 13 : 4.5, 0, 7); g.lineWidth = d - (d > 3 ? 1 : 0.6); g.stroke(); } g.beginPath(); g.arc(m, m, d > 3 ? 2.8 : 1.5, 0, 7); g.fill(); }
}
const cross = (g, m) => both(g, 2.6, () => { g.beginPath(); for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(m + x * 3, m + y * 3); g.lineTo(m + x * 7, m + y * 7); } g.stroke(); });
const no = (g, m) => both(g, 1.8, () => { g.beginPath(); g.arc(m, m, 4.6, 0, 7); g.moveTo(m - 3, m + 3); g.lineTo(m + 3, m - 3); g.stroke(); });

export class WeaponWidget {
  constructor(root) {
    this.sign = new Sign('hx-weapon empty'); this.el = this.sign.el;
    root.append(this.el);
    const mk = (cls, size, fn) => { const el = h('div', { class: cls }), pane = new Pane('hh-fix', true); el.append(pane.el); el.paint = (sig = '') => pane.draw(size, size, sig, (g) => fn(g, size / 2)); el.paint(); return el; };
    this.ret = mk('hx-reticle', 34, (g, m) => sight(g, m, this.look)); this.hit = mk('hx-hitmark', 22, (g, m) => cross(g, m)); this.blk = mk('hx-aimblock', 14, (g, m) => no(g, m));
    root.append(this.ret, this.blk, this.hit);
    this.root = root; this.ctx = null; this.L = {}; this.rayT = 0; this.hot = false; this.pos = { x: NaN, y: NaN }; this.hitAt = -1; this.shotAt = -1;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.L = {}; this.sig = '';
    on('equip', () => { this.sig = ''; });
  }
  detach() { this.ctx = null; this.ret.classList.remove('show'); this.blk.classList.remove('show'); }
  // a small white mark when a shot hits. A kill shows none: the enemy going down says it
  flashHit(kind) { const el = this.hit; el.classList.remove('show'); if (kind === 'kill') return; void el.offsetWidth; el.classList.add('show'); }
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
    const sig = list.join(',') + '|' + back + '|' + act + '|' + (eq?.looks?.size ? JSON.stringify([...eq.looks]) : '');
    if (sig !== this.sig) {
      this.sig = sig; const old = this.order || [];
      const rec = act || back ? getWeapon(act || back) : null;
      this.el.classList.toggle('empty', !rec); const first = act || back; this.order = [first, ...list, back].filter((x, i, a) => x && a.indexOf(x) === i); // in hand first, then what is small beside it
      this.was = old[0] && old[0] !== this.order[0] ? old : null; this.swapAt = performance.now(); this.pics = {};
      for (const id of this.order) gearPicture(getWeapon(id), (img) => { if (this.pics) this.pics[id] = img; this.sign.pane.redraw(); }, eq.looks?.get(id));
      this.L = {};
    }
    const id = act || back, rec = id ? getWeapon(id) : null;
    // ammo
    let txt = '', more = '', out = false;
    if (rec) {
      const res = typeof eq.ammo === 'function' ? eq.ammo(id) : Infinity, clip = typeof eq.clip === 'function' ? eq.clip(id) : 0;
      if (rec.tool === 'jetpack') {} // its fuel is a meter of its own (hud/extras.js)
      else if (rec.kind === 'ranged' || rec.projectile) {
        if (rec.clip > 0) { txt = String(clip); more = Number.isFinite(res) ? `/${res}` : ''; out = clip <= 0 && !(res > 0); }
        else if (Number.isFinite(res)) { txt = String(res); out = res <= 0; } // gear that never runs out has no number to show
      }
      // changing gear: the two trade places and sizes in a few steps
      const step = this.was ? Math.min(1, Math.ceil((performance.now() - this.swapAt) / 32) / 5) : 1; if (step >= 1) this.was = null;
      const load = lo && lo.reloadT > 0 && rec.reload, charge = lo && lo.charge > 0.02;
      const left = eq.usesLeft?.(id) ?? Infinity, rings = this.order.map((q) => { const n = eq.usesLeft?.(q) ?? Infinity; return n < Infinity ? n / eq.usesOf(q) : -1; }); // weapons that wear out: how much of each is left
      const o = { ammo: txt, more, out, part: load ? Math.round(Math.max(0, Math.min(1, 1 - lo.reloadT / rec.reload)) * 46) / 46 : charge ? Math.round(Math.min(1, lo.charge) * 46) / 46 : -1, color: load ? C.gold : '#ff8a1f', rings, n: this.order.length - 1, small: narrow() }, s = gearSize(o);
      this.sign.draw(s.w, s.h, JSON.stringify([o, this.order, step]), (g) => gear(g, o, (c) => {
        const spots = this.order.map((at, i) => { const b = gearSpot(o, i), j = this.was ? this.was.indexOf(at) : -1, a = j < 0 ? b : gearSpot(o, j), k = (q) => a[q] + (b[q] - a[q]) * step; return { at, part: rings[i], x: k('x'), y: k('y'), size: k('size') }; });
        for (const { at, part, x, y, size: all } of spots.sort((a, b) => a.size - b.size)) { const img = this.pics[at], size = part >= 0 ? inRing(img, all) : all; if (part >= 0) ring(c, x, y, all, part); const r = getWeapon(at); if (img) cutout(c, img, x, y, size); else if (img === null) { fill(c, C.white, (q) => q.arc(x, y, size * 0.4, 0, 7)); fill(c, colorOf(r), (q) => q.arc(x, y, size * 0.34, 0, 7)); drawText(c, glyphOf(r), x, y - (size > 30 ? 10 : 7), { size: size > 30 ? 1.4 : 0.9, align: 'center', color: C.cream }); } }
      }), `${rec.label || id} ${txt} ${more}${left < Infinity ? ` ${left} uses left` : ''}`.trim());
    }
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
      // shot pulse + hit marker (aim service)
      const svc = ctx.aim; const st = svc?.service?.lastShot?.t ?? svc?.lastShot?.t;
      const ha = svc?.service?.hitAt ?? -1, hk = svc?.service?.hitKind;
      if (ha !== this.hitAt && (svc?.service?.hitT || 0) > 0) { this.hitAt = ha; this.flashHit(hk); }
      if (st != null && st !== this.shotAt) { this.shotAt = st; this.pulseAt = performance.now(); }
      this.look = { hot: this.hot, flight, assist: !!rt?.assisted, pulse: performance.now() - (this.pulseAt || 0) < 90 }; const key = JSON.stringify(this.look); this.ret.paint(key); this.ret.firstChild.pane.last[2] = key;
    } else if (this.L.blk) { this.blk.classList.remove('show'); this.L.blk = false; }
  }
}

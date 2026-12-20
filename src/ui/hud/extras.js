// S2. Mount / craft meters, context-sensitive control hints, "New toys!" unlock card, token progress chip, slow-time tint.
import { h } from '../../editor/dom.js';
import { icon } from '../../editor/icons.js';
import { getFranchise } from '../../core/constants.js';
import { TIER_NAMES } from '../../core/Collection.js';
import { blocksInput } from '../../input/uiStack.js';
import { glyphHTML, glyphInfo, glyphText } from '../../input/glyphs.js';

const hex = (c, d = '#6cd24a') => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);

// ---------------------------------------------------------------- meters
export class Meters {
  constructor(root) { this.el = h('div', { class: 'hx-meters' }); root.append(this.el); this.items = new Map(); this.ctx = null; }
  attach(ctx) { this.ctx = ctx; this.el.replaceChildren(); this.items.clear(); this.extern = new Map(); }
  // external meters from systems (Hud.setMeter): {label, value 0..1, pips?, color}
  ext(id, spec) { if (!spec) { this.extern?.delete(id); return; } (this.extern ||= new Map()).set(id, { spec, at: performance.now() }); }
  detach() { this.ctx = null; }
  _get(key, ic, color, label, segs = 0) {
    let it = this.items.get(key);
    if (!it) {
      const fill = h('i'), lb = h('span', { class: 'lb' });
      const bar = segs ? h('div', { class: 'segs' }) : h('div', { class: 'bar' }, fill);
      const el = h('div', { class: 'hx-meter', style: { '--mc': color } }, h('span', { class: 'ic', html: ic }), bar, lb);
      this.el.append(el); it = { el, fill, lb, bar, last: {} }; this.items.set(key, it);
    }
    it.seen = true; if (it.last.label !== label) { it.lb.textContent = label; it.last.label = label; }
    return it;
  }
  _set(it, f, warn) { f = Math.max(0, Math.min(1, f)); const q = Math.round(f * 200) / 200; if (it.last.f !== q) { it.fill.style.transform = `scaleX(${q})`; it.last.f = q; } if (it.last.w !== warn) { it.el.classList.toggle('warn', !!warn); it.last.w = warn; } }
  _segs(it, n, max) { const k = n + '/' + max; if (it.last.s === k) return; it.last.s = k; it.bar.replaceChildren(...Array.from({ length: Math.min(12, max) }, (_, i) => h('i', { class: i < n ? 'on' : '' }))); }
  update() {
    const ctx = this.ctx; if (!ctx) return; for (const it of this.items.values()) it.seen = false;
    const p = ctx.player, m = p?.mounted, lo = p?.loadout;
    if (m && !p.dead) {
      if (Number.isFinite(m.stamina) && (m.maxStamina ?? 0) > 0) { const it = this._get('st', icon('mounts', 16), m.exhausted ? '#ff9a2e' : '#34c768', m.exhausted ? 'Tired!' : m.sprinting ? 'Gallop!' : m.rec?.label || 'Stamina'); this._set(it, m.stamina / m.maxStamina, m.exhausted); }
      const maxH = m.maxHull ?? (m.isCraft ? m.rec?.hull : 0);
      if (maxH > 0) { const cur = Math.max(0, Math.ceil(m.hull ?? m.hp ?? maxH)); const it = this._get('hull', icon('vehicles', 16), '#ff5a5a', m.rec?.label || 'Hull', 1); if (maxH <= 12) this._segs(it, cur, maxH); }
      if (Number.isFinite(m.fuel) && m.maxFuel > 0) { const it = this._get('fuel', icon('gauge', 16), '#ffd23f', m.boosting ? 'Boost!' : 'Boost fuel'); this._set(it, m.fuel / m.maxFuel, m.fuel / m.maxFuel < 0.2); }
    }
    const back = ctx.equipment?.back, brec = back ? ctx.registry?.getWeapon?.(back) : null;
    if (brec?.tool === 'jetpack' && lo && Number.isFinite(lo.fuel) && lo.fuel < (lo.fuelMax || 1) - 0.001 && !m) { const it = this._get('jet', icon('wings', 16), '#7fc8ff', 'Jetpack'); this._set(it, lo.fuel / (lo.fuelMax || 1), lo.fuel / (lo.fuelMax || 1) < 0.2); }
    const ci = lo?.carry?.item; if (ci && (lo.charge ?? 0) > 0.02) { const it = this._get('throw', icon('up', 16), '#ff8a1f', 'Throw power'); this._set(it, lo.charge, false); }
    if (this.extern?.size) {
      const now = performance.now();
      for (const [id, x] of this.extern) {
        const S = x.spec || {}; const v = +S.value || 0;
        if (now - x.at > 600 || v <= 0) { this.extern.delete(id); continue; }
        const col = typeof S.color === 'string' ? S.color : hex(S.color, '#ff2fa8');
        const it = this._get('x:' + id, icon('gauge', 16), col, String(S.label || id) + (S.pips ? ` ×${S.pips}` : ''));
        this._set(it, v, false); it.el.classList.toggle('max', v >= 0.999);
      }
    }
    for (const [k, it] of this.items) if (!it.seen) { it.el.remove(); this.items.delete(k); }
  }
}

// ---------------------------------------------------------------- hints (context strip, controls.md 7)
// Bottom-left glyph + verb pairs for the current context. A strip appears when the context changes (mounting, climbing, swimming,
// carrying, a new weapon, a spell deck) and fades 4.5 s later; the pause card always lists the same verbs. A ride prompt next to a mount stays
// while you stand there (it is a prompt, not a reminder). Every key comes from input/glyphs.js (scheme + rebinding aware).
const STRIP_SECS = 4.5;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const bound = (a, context = 'foot') => { try { return !glyphInfo(a, { context }).unbound; } catch (e) { return true; } };
const G = (a, context = 'foot') => { try { return glyphHTML(a, { context, size: 'inline', noUnboundNote: true }); } catch (e) { return ''; } };
const DOT = ' <span class="dot">·</span> ';
export class Hints {
  constructor(root) { this.el = h('div', { class: 'hx-hints' }); root.append(this.el); this.ctx = null; this.seen = new Map(); }
  attach(ctx) { this.ctx = ctx; this.sig = ''; this.t = 0; this.nearMount = null; this.scanT = 0; this.seen = new Map(); this.el.replaceChildren(); }
  detach() { this.ctx = null; }
  rows() {
    const ctx = this.ctx; const p = ctx?.player; const rows = []; if (!p || p.dead) return rows;
    const m = p.mounted, lo = p.loadout, eq = ctx.equipment, S = ctx.spells;
    if (m) {
      if (typeof m.rideHint === 'function') { const hs = m.rideHint(); if (hs?.length) { rows.push(['ride', 'class:' + (m.vclass || ''), hs.slice(0, 6).map(([a, l]) => `${G(a, 'vehicle')} ${l}`).join(DOT)]); return rows; } } // W3-01 class vehicles
      if (m.isCraft) rows.push(['ride', 'craft', `${G('jump', 'vehicle')} up / boost${DOT}${G('crouch', 'vehicle')} down / brake${DOT}${G('attack', 'vehicle')} fire${DOT}${G('action', 'vehicle')} get out`]);
      else rows.push(['ride', 'mount', `${G('crouch', 'vehicle')} ${Number.isFinite(m.stamina) ? 'gallop' : 'crouch'}${DOT}${G('jump', 'vehicle')} jump${m.usesAttack ? `${DOT}${G('attack', 'vehicle')} ${glyphText(m.rec?.abilityLabel || 'ability')}` : ''}${DOT}${G('action', 'vehicle')} hop off`]);
      return rows;
    }
    if (p.state==='ledge') {
      const hints=[['jump','pull up'],['action','let go'],['crouch','drop']];
      const html=hints.filter(([a])=>bound(a,'climb') && (a!=='jump' || p.moveEnabled?.('jump')!==false))
        .map(([a,label])=>G(a,'climb')+' '+label).join(DOT);
      if (html) rows.push(['','ledge',html]);
      return rows;
    }
    if (p.isClimbing) {
      const C=p.climb, k=C?.kind || '', bars=/bar|grate|ceiling|hang/.test(k);
      const perch=p.state==='polePerch', over=p.state==='climbUp';
      const hints=[];
      if (p.moveEnabled?.('climbLeap')!==false && (!over || (C?.top?.pole && !C.top.down)))
        hints.push(['jump',bars ? 'swing off' : perch || over ? 'pole jump' : 'jump off']);
      if (!bars && !over) hints.push(['crouch','slide down']);
      hints.push(['action','let go']);
      if (k==='net' && !over && p.moveEnabled?.('spin')!==false)
        hints.push(['attack',C?.crossable ? 'spin through' : 'spin']);
      const html=hints.filter(([a])=>bound(a,'climb')).map(([a,label])=>G(a,'climb')+' '+label).join(DOT);
      if (html) rows.push(['','climb:'+k,html]);
      return rows;
    }
    if (p.stateClass === 'swim' || p.isSwimming) {
      const sub = p.swimSub || 'surface';
      rows.push(['', 'swim:' + sub, sub === 'surface' ? `${G('jump', 'swim')} hop out${DOT}${G('crouch', 'swim')} dive under${DOT}${G('attack', 'swim')} splash` : `${G('jump', 'swim')} rise${DOT}${G('crouch', 'swim')} sink${DOT}${G('attack', 'swim')} swim dash`]);
    }
    if (this.nearMount) rows.push(['ride persist', 'near', `${G('action')} ${this.nearMount.isCraft ? 'Fly' : 'Ride'} ${this.nearMount.rec?.label || this.nearMount.def?.label || ''}`.trim()]);
    if (lo?.carry?.item) rows.push(['', 'carry', `${G('attack')} throw (hold: far)${DOT}${G('action')} put down`]);
    else if (eq?.active) {
      const rec = eq.activeRec || ctx.registry?.getWeapon?.(eq.active);
      const use = rec?.tool === 'lasso' ? 'lasso and reel' : rec?.kind === 'ranged' ? (rec.charge > 0 ? 'hold to charge' : 'fire') : rec?.tool === 'grapple' ? 'grapple' : rec?.tool === 'shield' ? 'block' : 'attack';
      rows.push(['', 'gear', `${G('attack')} ${use}${DOT}${G('aim')} aim${eq.list?.length > 1 ? `${DOT}${G('swap')} swap` : ''}${bound('drop') ? `${DOT}${G('drop')} drop` : ''}`]);
    }
    if (S?.deck?.length) rows.push(['', 'spells', `${G('cast')} cast${DOT}${G('spell1')}–${G('spell' + Math.min(5, S.deck.length))} pick`]);
    return rows;
  }
  update(dt, controlsVisible) {
    const ctx = this.ctx; if (!ctx) return; const p = ctx.player; if (!p) return;
    this.t += dt; this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = 0.25; this.nearMount = null; if (!p.mounted && !p.dead) { try { const l = ctx.world?.entitiesInRadius?.(p.pos, 2.6, (e) => e.mountable && e.alive !== false && e !== p) || []; this.nearMount = l[0] || null; } catch (e) {} } }
    const t = now(); const rows = this.rows(); const live = new Set();
    const shown = [];
    for (const [cls, key, html] of rows) {
      const k = key + '|' + html; live.add(k);
      if (!this.seen.has(k)) this.seen.set(k, t);
      if (cls.includes('persist') || t - this.seen.get(k) < STRIP_SECS) shown.push([cls, html]);
    }
    for (const k of [...this.seen.keys()]) if (!live.has(k)) this.seen.delete(k);
    // (S4 sweep) a panel that takes the play keys (garage, shop, bench...) shows its own key bar: the ride / gear strip would
    // list keys that do nothing right now, under it
    let blocked = false; try { blocked = blocksInput(); } catch (e) {}
    const off = controlsVisible || blocked;
    const sig = off ? 'hidden' : shown.map((r) => r[1]).join('|');
    if (sig === this.sig) return; this.sig = sig;
    this.el.replaceChildren(...(off ? [] : shown.map(([cls, html]) => h('div', { class: 'hx-hint ' + cls, html }))));
  }
}

// ---------------------------------------------------------------- unlocks, tokens, slow time
export class Unlocks {
  constructor(root) {
    this.el = h('div', { class: 'hx-unlock' }); this.tok = h('div', { class: 'hx-token hide' }); this.slow = h('div', { class: 'hx-slowmo' });
    root.append(this.slow, this.el, this.tok); this.ctx = null; this.queue = []; this.tokT = 0;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.queue = []; this.el.replaceChildren(); this.tok.classList.add('hide'); this.cardT = 0;
    on('unlock', (p) => this.queue.push(p));
    on('token', (p) => this.showToken(p));
  }
  detach() { this.ctx = null; this.slow.classList.remove('show'); }
  showToken(p) {
    const f = getFranchise(p?.franchise); if (!f) return; const col = this.ctx?.collection; const pr = col?.progress?.(f.id);
    const frac = pr ? pr.frac : 0, txt = pr ? (pr.nextAt != null ? `${pr.tokens} / ${pr.nextAt}` : `${pr.tokens} ★ all`) : '';
    this.tok.style.setProperty('--c', hex(f.color)); this.tok.style.setProperty('--a', hex(f.accent, '#ffd23f'));
    this.tok.replaceChildren(h('span', { class: 'gl' }, f.glyph), h('div', {}, h('div', { class: 't' }, `${f.label}`), h('div', { class: 'bar' }, h('i', { style: { transform: `scaleX(${Math.max(0.02, frac)})` } }))), h('span', { class: 't hx-num' }, txt));
    this.tok.classList.remove('hide'); this.tokT = 3;
  }
  _card(p) {
    const f = getFranchise(p.franchise) || { label: p.franchise, glyph: '★', color: 0x6cd24a, accent: 0xffd23f };
    let n = 0; try { n = (this.ctx?.registry?.query?.({ franchise: p.franchise }) || []).filter((d) => d.tier > (p.prevTier ?? 0) && d.tier <= p.tier).length; } catch (e) {}
    const card = h('div', { class: 'hx-ucard', style: { '--c': hex(f.color), '--a': hex(f.accent, '#ffd23f') } },
      h('div', { class: 'gl' }, f.glyph), h('div', {}, h('h3', {}, 'New toys!'), h('p', {}, `${f.label}`, h('span', { class: 'tier' }, `${TIER_NAMES[p.tier] || 'Tier ' + p.tier} tier`)), h('p', {}, n ? `${n} new part${n === 1 ? '' : 's'} in the editor palette` : 'More parts unlocked in the editor')));
    this.el.replaceChildren(card); this.cardT = 4.2;
    try { this.ctx?.audio?.play('unlock'); this.ctx?.audio?.play('cheer', { volume: 0.5 }); } catch (e) {}
  }
  update(dt) {
    const ctx = this.ctx; if (!ctx) return;
    if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0.4 && !this.el.firstChild?.classList.contains('out')) this.el.firstChild?.classList.add('out'); if (this.cardT <= 0) this.el.replaceChildren(); }
    else if (this.queue.length) this._card(this.queue.shift());
    if (this.tokT > 0) { this.tokT -= dt; if (this.tokT <= 0) this.tok.classList.add('hide'); }
    const slow = !!ctx.spells?.timeSlow || (ctx.timeScale ?? 1) < 0.9 && ctx.spells?.hasEffect?.('timeslow');
    if (this._slow !== slow) { this.slow.classList.toggle('show', slow); this._slow = slow; }
  }
}

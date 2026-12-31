import { pressHere } from '../../input/pressPrompt.js';
import { movementGuide } from './movementGuide.js';
// S2. Mount / craft meters, context-sensitive control hints, "New toys!" unlock card, token progress chip, slow-time tint.
import { h } from '../../editor/dom.js';
import { pic } from '../handheld/icons.js';
import { Sign, say, plain, inset } from '../handheld/sign.js';
import { C } from '../handheld/style.js';
import { drawText, textWidth } from '../handheld/letters.js';
import { strip, stripSize, badge, badgeSize } from '../handheld/notices.js';
import { meter, meterSize } from '../handheld/gear.js';
import { grid, narrow } from '../handheld/pane.js';
import { visible } from './layout.js';
import { getFranchise } from '../../core/constants.js';
import { TIER_NAMES } from '../../core/Collection.js';
import { blocksInput } from '../../input/uiStack.js';
import { glyphInfo, glyphSegs } from '../../input/glyphs.js';

const hex = (c, d = '#6cd24a') => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);

// ---------------------------------------------------------------- meters
export class Meters {
  constructor(root) { this.el = h('div', { class: 'hx-meters' }); root.append(this.el); this.items = new Map(); this.ctx = null; }
  attach(ctx) { this.ctx = ctx; this.el.replaceChildren(); this.items.clear(); this.extern = new Map(); }
  // external meters from systems (Hud.setMeter): {label, value 0..1, pips?, color}
  ext(id, spec) { if (!spec) { this.extern?.delete(id); return; } (this.extern ||= new Map()).set(id, { spec, at: performance.now() }); }
  detach() { this.ctx = null; }
  _get(key, ic, color, label) {
    let it = this.items.get(key); if (!it) { it = new Sign('hx-meter'); this.el.append(it.el); this.items.set(key, it); }
    it.seen = true; it.say = label; it.o = { label: ic === 'gauge' && key !== 'fuel' ? label : '', color, part: 0, pips: null, warn: false }; it.ic = ic; return it;
  }
  _set(it, f, warn) { it.o.part = Math.round(Math.max(0, Math.min(1, f)) * 90) / 90; it.o.warn = !!warn && now() % 0.6 < 0.4; it.el.classList.toggle('warn', !!warn); }
  _segs(it, n, max) { it.o.pips = [n, max]; }
  update() {
    const ctx = this.ctx; if (!ctx) return; for (const it of this.items.values()) it.seen = false;
    const p = ctx.player, m = p?.mounted, lo = p?.loadout;
    if (m && !p.dead) {
      if (Number.isFinite(m.stamina) && (m.maxStamina ?? 0) > 0) { const it = this._get('st', 'mounts', m.exhausted ? '#ff9a2e' : '#34c768', m.exhausted ? 'Tired!' : m.sprinting ? (m.hop ? 'Far hops!' : 'Gallop!') : m.rec?.label || 'Stamina'); this._set(it, m.stamina / m.maxStamina, m.exhausted); }
      const maxH = m.maxHull ?? (m.isCraft ? m.rec?.hull : 0);
      if (maxH > 0) { const cur = Math.max(0, Math.ceil(m.hull ?? m.hp ?? maxH)); const it = this._get('hull', 'vehicles', '#ff5a5a', m.rec?.label || 'Hull'); if (maxH <= 12) this._segs(it, cur, maxH); else this._set(it, cur / maxH, cur / maxH < 0.25); }
      if (Number.isFinite(m.fuel) && m.maxFuel > 0) { const it = this._get('fuel', 'gauge', '#ffd23f', m.boosting ? 'Boost!' : 'Boost fuel'); this._set(it, m.fuel / m.maxFuel, m.fuel / m.maxFuel < 0.2); }
    }
    const back = ctx.equipment?.back, brec = back ? ctx.registry?.getWeapon?.(back) : null;
    if (brec?.tool === 'jetpack' && lo && Number.isFinite(lo.fuel) && lo.fuel < (lo.fuelMax || 1) - 0.001 && !m) { const it = this._get('jet', 'wings', '#7fc8ff', 'Jetpack'); this._set(it, lo.fuel / (lo.fuelMax || 1), lo.fuel / (lo.fuelMax || 1) < 0.2); }
    const ci = lo?.carry?.item; if (ci && (lo.charge ?? 0) > 0.02) { const it = this._get('throw', 'up', '#ff8a1f', 'Throw power'); this._set(it, lo.charge, false); }
    if (this.extern?.size) {
      const now = performance.now();
      for (const [id, x] of this.extern) {
        const S = x.spec || {}; const v = +S.value || 0;
        if (now - x.at > 600 || v <= 0) { this.extern.delete(id); continue; }
        const col = typeof S.color === 'string' ? S.color : hex(S.color, '#ff2fa8');
        const it = this._get('x:' + id, 'gauge', col, String(S.label || id) + (S.pips ? ` ×${S.pips}` : ''));
        this._set(it, v, false); it.el.classList.toggle('max', v >= 0.999);
      }
    }
    for (const [k, it] of this.items) if (!it.seen) { it.el.remove(); this.items.delete(k); } else { const s = meterSize(it.o); it.draw(s.w, s.h, JSON.stringify(it.o), (g) => meter(g, it.o, (c, x, y) => { const p = pic(it.ic, () => it.pane.redraw(), C.redDark); if (p) c.drawImage(p, x - 8, y - 8, 16, 16); }), it.say); }
  }
}

// ---------------------------------------------------------------- hints (context strip, controls.md 7)
// Bottom-left glyph + verb pairs for the current context. A strip appears when the context changes (mounting, climbing, swimming,
// carrying, a new weapon, a spell deck) and fades 4.5 s later. Each is shown once in a visit to a level; the pause card always lists the same verbs. The Ride prompt next to a mount
// stands over the mount like every other prompt (input/pressPrompt.js). Every key comes from input/glyphs.js (scheme + rebinding aware).
const STRIP_SECS = 4.5;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const bound = (a, context = 'foot') => { try { return !glyphInfo(a, { context }).unbound; } catch (e) { return true; } };
const G = (a, context = 'foot') => `{${context}:${a}}`, DOT = '\u0001'; // a strip is written with {action} tokens; DOT parts its items
export class Hints {
  constructor(root) { this.el = h('div', { class: 'hx-hints' }); root.append(this.el); this.ctx = null; this.seen = new Map(); }
  attach(ctx) { this.ctx = ctx; this.sig = ''; this.t = 0; this.nearMount = null; this.scanT = 0; this.seen = new Map(); this.el.replaceChildren(); }
  detach() { this.ctx = null; }
  rows() {
    const ctx = this.ctx; const p = ctx?.player; const rows = []; if (!p || p.dead) return rows;
    const m = p.mounted, lo = p.loadout, eq = ctx.equipment, S = ctx.spells;
    if (m) {
      if (typeof m.rideHint === 'function') { const hs = m.rideHint(); if (m.isSeat && !hs?.length) return rows; if (hs?.length) { rows.push(['ride', 'class:' + (m.vclass || ''), hs.slice(0, 6).map(([a, l]) => `${a.includes(':') ? `{${a}}` : G(a, m.isSeat ? 'foot' : 'vehicle')} ${l}`).join(DOT)]); return rows; } } // W3-01 class vehicles
      if (m.isCraft) rows.push(['ride', 'craft', `${G('jump', 'vehicle')} up / boost${DOT}${G('crouch', 'vehicle')} down / brake${DOT}${G('attack', 'vehicle')} fire${DOT}${G('action', 'vehicle')} get out`]);
      else rows.push(['ride', 'mount', `${G('crouch', 'vehicle')} ${m.hop ? 'far hops' : Number.isFinite(m.stamina) ? 'gallop' : 'crouch'}${DOT}${G('jump', 'vehicle')} ${m.hop ? 'leap' : 'jump'}${m.usesAttack ? `${DOT}${G('attack', 'vehicle')} ${m.rec?.abilityLabel || 'ability'}` : ''}${DOT}${G('action', 'vehicle')} hop off`]);
      return rows;
    }
    const guide = movementGuide(p);
    if (guide) {
      const html=guide.hints.map(([a,label])=>G(a,guide.context)+' '+label).join(DOT);
      // Let go and Pull up stay visible for the entire hang, however long
      // the player takes to line up a jump or shimmy past an obstruction.
      if (html) rows.push([p.state === 'ledge' ? 'persist' : '',guide.context+':'+guide.title,html]);
      if (guide.context === 'climb') return rows;
    }
    const gameContext=guide?.context || 'foot';
    const key=a=>G(a,gameContext);
    if (lo?.carry?.item) rows.push(['', lo.carry.byHand ? 'carry' : 'carried', !lo.carry.byHand ? `${key('action')} hold, then let go to throw${DOT}${key('attack')} put down` : `Let go of ${key('action')} to throw${DOT}${key('attack')} put down`]);
    else if (eq?.active) {
      const rec = eq.activeRec || ctx.registry?.getWeapon?.(eq.active);
      const use = rec?.tool === 'lasso' ? 'lasso and reel' : rec?.kind === 'ranged' ? (rec.charge > 0 ? 'hold to charge' : 'fire') : rec?.tool === 'grapple' ? 'grapple' : rec?.tool === 'shield' ? 'block' : 'attack';
      rows.push(['', 'gear', `${key('attack')} ${use}${guide?.context==='swim' ? '' : DOT+key('aim')+' aim'}${eq.list?.length > 1 ? `${DOT}${key('swap')} swap` : ''}${bound('drop',gameContext) ? `${DOT}${key('drop')} drop` : ''}`]);
    }
    if (S?.deck?.length) rows.push(S.armed ? ['', 'spells', `${key('attack')} cast (hold: overcast)${DOT}${key('spell' + (S.selected + 1))} put away`] : p.castsWithAttack?.() ? ['', 'spells', `${key('attack')} cast (hold: overcast)`] : ['', 'spells', `${key('spell1')}${S.deck.length > 1 ? '–' + key('spell' + Math.min(5, S.deck.length)) : ''} pick${DOT}${key('cast')} quick cast`]);
    return rows;
  }
  update(dt, controlsVisible) {
    const ctx = this.ctx; if (!ctx) return; const p = ctx.player; if (!p) return;
    this.t += dt; this.scanT -= dt;
    if (this.scanT <= 0) { this.scanT = 0.25; this.nearMount = p.rideInReach?.() || null; }
    if (this.nearMount && !p.mounted && !p.dead) pressHere(ctx, this.nearMount, this.nearMount.rideWord || (this.nearMount.isCraft ? 'Fly' : 'Ride'), this.nearMount.bubbleY ?? (this.nearMount.body?.height || 1.4) + 0.5);
    const t = now(); const rows = this.rows();
    const shown = [];
    for (const [cls, key, html] of rows) {
      const k = key + '|' + html;
      if (!this.seen.has(k)) this.seen.set(k, t);
      if (cls.includes('persist') || t - this.seen.get(k) < STRIP_SECS) shown.push([cls, html]);
    }
    if (narrow()) shown.splice(0, shown.length - 1);
    // (S4 sweep) a panel that takes the play keys (garage, shop, bench...) shows its own key bar: the ride / gear strip would
    // list keys that do nothing right now, under it
    let blocked = false; try { blocked = blocksInput(); } catch (e) {}
    const off = controlsVisible || blocked || (narrow() && visible(document.querySelector('#ui .kh .kh-hint'))); // a small screen has room for one strip: the race's own
    const sig = off ? 'hidden' : grid(true).key + shown.map((r) => r[1] + glyphSegs(r[1]).map((q) => q.key?.label).join()).join('|');
    if (sig === this.sig) return; this.sig = sig;
    this.el.replaceChildren(...(off ? [] : shown.map(([cls, text]) => {
      const sign = new Sign('hx-hint ' + cls), segs = text.split(DOT).map((t) => glyphSegs(t)), words = segs.map((q) => say(q)), size = stripSize(words, ctx.spells?.deck?.length ? (grid(true).W - (narrow() ? 150 : 206)) / 2 - 36 : Math.min(430, grid(true).W * 0.62));
      sign.draw(size.w, size.h, text, (g) => strip(g, words, size, cls.includes('ride') ? C.teal : undefined), segs.map(plain).join(' \u00b7 ')); return sign.el;
    })));
  }
}

// ---------------------------------------------------------------- unlocks, tokens, slow time
const disc = (g, x, y, color, glyph) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); drawText(g, glyph, x, y - 7, { align: 'center', color: C.cream }); };
export class Unlocks {
  constructor(root) {
    this.el = h('div', { class: 'hx-unlock' }); this.token = new Sign('hx-token hide'); this.tok = this.token.el; this.slow = h('div', { class: 'hx-slowmo' });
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
    const words = say(f.label), W = Math.max(words.w, 90) + textWidth(txt) + 62, size = { w: W, h: 44 };
    this.token.draw(W, 44, f.id + txt, (g) => { strip(g, [], { ...size, at: [] }, hex(f.color)); disc(g, 19, 18, hex(f.color), f.glyph); drawText(g, f.label, 36, 6, { color: C.ink }); g.fillStyle = C.creamDark; g.fillRect(36, 25, W - 62 - textWidth(txt), 5); g.fillStyle = C.teal; g.fillRect(36, 25, Math.max(3, (W - 62 - textWidth(txt)) * frac), 5); drawText(g, txt, W - 14, 11, { align: 'right', color: C.redDark }); }, `${f.label} ${txt}`);
    this.tok.classList.remove('hide'); this.tokT = 3;
  }
  _card(p) {
    const f = getFranchise(p.franchise) || { label: p.franchise, glyph: '★', color: 0x6cd24a, accent: 0xffd23f };
    let n = 0; try { n = (this.ctx?.registry?.query?.({ franchise: p.franchise }) || []).filter((d) => d.tier > (p.prevTier ?? 0) && d.tier <= p.tier).length; } catch (e) {}
    const sign = new Sign('hx-ucard'), card = sign.el, tier = `${TIER_NAMES[p.tier] || 'Tier ' + p.tier} tier`, how = n ? `${n} new part${n === 1 ? '' : 's'} in the editor palette` : 'More parts unlocked in the editor', words = say(how), title = `${f.label}: ${tier}`, size = badgeSize('New toys!', title, words);
    sign.draw(size.w, size.h, title + how, (g) => badge(g, 'New toys!', title, words, { color: C.red, dark: C.redDark }), `New toys! ${title}. ${how}`);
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

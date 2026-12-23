// S2. Spell deck bar: 5 cards (franchise-colour border, spell-colour face, glyph, key, level pips, mana cost, cooldown sweep,
// outline while a card is armed (attack casts it), a small marker on the last one picked otherwise, cast flash / fail shake) + mana bar with the selected card's cost preview + buff chips (shield, slow time).
import { h, esc } from '../../editor/dom.js';
import { getFranchise } from '../../core/constants.js';
import { getSpell } from '../../systems/api.js';

const FAIL_TXT = { mana: 'Not enough mana!', cooldown: 'Recharging...', fizzle: 'Nothing to target!' };
const hex = (c, d = '#9b6bff') => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d);

export class SpellBar {
  constructor(root) {
    this.el = h('div', { class: 'hx-spells empty' });
    this.buffs = h('div', { class: 'hx-buffs' });
    this.name = h('div', { class: 'hx-cardname' });
    this.cards = h('div', { class: 'hx-cards' });
    this.manaF = h('i', { class: 'f' }); this.cost = h('i', { class: 'cost' }); this.manaT = h('span', { class: 't hx-num' });
    this.mana = h('div', { class: 'hx-mana' }, this.manaF, this.cost, this.manaT);
    this.el.append(this.buffs, this.name, this.cards, this.mana);
    root.append(this.el);
    this.slots = []; this.sig = ''; this.ctx = null;
  }
  attach(ctx, on) {
    this.ctx = ctx; this.sig = ''; this.failT = 0; this.failMsg = ''; this.lastCastT = -1; this.lastFailT = -1; this.buffSig = '';
    on('spell', (p) => {
      if (!p) return;
      if (p.fail && p.index != null) { this._anim(p.index, 'fail'); this.failMsg = FAIL_TXT[p.fail] || ''; this.failT = this.failMsg ? 1.1 : 0; }
      if (p.fail === 'mana') { this.mana.classList.remove('low'); void this.mana.offsetWidth; this.mana.classList.add('low'); }
      if (p.cast) this._anim(p.selected, 'cast');
    });
  }
  detach() { this.ctx = null; }
  _anim(i, cls) { const s = this.slots[i]; if (!s) return; s.el.classList.remove(cls); void s.el.offsetWidth; s.el.classList.add(cls); }
  _build(S) {
    this.cards.replaceChildren(); this.slots = [];
    S.deck.forEach((d, i) => {
      const rec = getSpell(d.id); if (!rec) return;
      const fr = getFranchise(rec.franchise);
      const g = h('span', { class: 'g' }, rec.glyph || '*');
      const lv = h('span', { class: 'lv' }, h('i'), h('i'), h('i'));
      const sweep = h('span', { class: 'sweep' }), cdt = h('span', { class: 'cdt hx-num' });
      const el = h('div', { class: 'hx-card', title: rec.label, style: { '--c': hex(rec.color), '--fr': fr ? hex(fr.accent ?? fr.color, '#fff') : '#ffffff' } },
        g, h('span', { class: 'k' }, String(i + 1)), h('span', { class: 'mc hx-num' }, String(Math.round(rec.mana))), sweep, cdt, lv);
      this.cards.append(el);
      this.slots.push({ el, lv: [...lv.children], sweep, cdt, rec, d, last: {} });
    });
    for (let i = S.deck.length; i < 5; i++) this.cards.append(h('div', { class: 'hx-card slot' }));
  }
  update(dt) {
    const ctx = this.ctx, S = ctx?.spells; if (!S || !Array.isArray(S.deck)) { this.el.classList.add('empty'); return; }
    const sig = S.deck.map((d) => d.id).join(',');
    if (sig !== this.sig) { const prev = this.sig.split(','); this._build(S); this.slots.forEach((s, i) => { if (!prev.includes(s.d.id)) s.el.classList.add('newc'); }); this.sig = sig; }
    const bar = S.deck.length > 0 || (!S.free && (S.mana ?? 0) < (S.maxMana || 100) - 0.5); // a staff uses mana too, with no spell in the deck
    this.el.classList.toggle('empty', !bar); this.cards.style.display = S.deck.length ? '' : 'none'; this.el.classList.toggle('free', !!S.free);
    if (!bar) return;
    const mana = S.mana ?? 0, max = S.maxMana || 100;
    this.slots.forEach((s, i) => {
      const d = S.deck[i]; if (!d) return; s.d = d; const L = s.last;
      const sel = i === S.selected, arm = sel && !!S.armed; if (L.sel !== sel) { s.el.classList.toggle('sel', sel); L.sel = sel; } if (L.arm !== arm) { s.el.classList.toggle('armed', arm); L.arm = arm; }
      if (L.level !== d.level) { s.lv.forEach((e, k) => e.classList.toggle('on', k < d.level)); if (L.level != null) { s.el.classList.remove('newc'); void s.el.offsetWidth; s.el.classList.add('newc'); } L.level = d.level; }
      const cdk = s.rec.cooldown > 0 ? Math.max(0, Math.min(1, d.cd / s.rec.cooldown)) : 0;
      const cdq = Math.round(cdk * 60) / 60; if (L.cd !== cdq) { s.sweep.style.setProperty('--cd', String(cdq)); L.cd = cdq; }
      const cdtxt = d.cd > 0.95 ? String(Math.ceil(d.cd)) : ''; if (L.cdt !== cdtxt) { s.cdt.textContent = cdtxt; L.cdt = cdtxt; }
      const nm = !S.free && mana < s.rec.mana; if (L.nm !== nm) { s.el.classList.toggle('nomana', nm); L.nm = nm; }
    });
    const cur = S.deck[S.selected], crec = cur && getSpell(cur.id);
    if (this.failT > 0) this.failT -= dt;
    const fl = this.failT > 0;
    const nm = fl ? this.failMsg : crec && S.armed ? `${crec.label}${cur.level > 1 ? ' · Lv ' + cur.level : ''}` : ''; if (this._nm !== nm) { this.name.textContent = nm; this._nm = nm; this.name.classList.toggle('fail', fl); }
    const f = Math.max(0, Math.min(1, mana / max)), fq = Math.round(f * 300) / 300;
    if (this._mf !== fq) { this.manaF.style.transform = `scaleX(${fq})`; this._mf = fq; }
    const c = crec && S.armed && !S.free ? Math.min(1, crec.mana / max) : 0, cl = Math.max(0, f - c);
    const ck = `${Math.round(cl * 300)}|${Math.round(c * 300)}|${crec && mana >= crec.mana}`; if (this._ck !== ck) { this._ck = ck; this.cost.style.left = (cl * 100).toFixed(1) + '%'; this.cost.style.width = (Math.min(c, f) * 100).toFixed(1) + '%'; this.cost.style.display = crec && mana >= crec.mana ? '' : 'none'; }
    const mt = `${Math.floor(mana)} / ${max}`; if (this._mt !== mt) { this.manaT.textContent = mt; this._mt = mt; }
    // buffs
    const sh = S.shield && S.shield.hits > 0 ? S.shield.hits : 0, ts = S.timeSlow ? Math.ceil(S.timeSlow.dur - S.timeSlow.t) : 0;
    const bs = `${sh}|${ts}|${S.summons | 0}`;
    if (bs !== this.buffSig) {
      this.buffSig = bs; const out = [];
      if (sh) out.push(h('span', { class: 'hx-buff', style: { '--bc': '#7fd8ff' } }, h('b', {}, '○'), `Shield ×${sh}`));
      if (ts) out.push(h('span', { class: 'hx-buff', style: { '--bc': '#ffb84d' } }, h('b', {}, '⌛'), `Slow ${ts}s`));
      if (S.summons > 0) out.push(h('span', { class: 'hx-buff', style: { '--bc': '#ffd23f' } }, h('b', {}, '✧'), `Helpers ×${S.summons}`));
      this.buffs.replaceChildren(...out);
    }
  }
}
export { esc };

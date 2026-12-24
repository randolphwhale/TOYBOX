// S2. Spell deck bar in Lad's wool (drawing: ui/handheld/gear.js spells): up to 5 patches with their key, level and cooldown, a gold rim while a
// card is armed (attack casts it), a small marker under the last one picked otherwise, a flash on casting, a shake when it fails; the mana
// strand with the armed card's cost lifted out; above them the armed spell's name, why a cast failed, or what is still at work (shield, slow time).
import { getSpell } from '../../systems/api.js';
import { narrow } from '../handheld/pane.js';
import { Sign } from '../handheld/sign.js';
import { spells, spellsSize } from '../handheld/gear.js';

const FAIL_TXT = { mana: 'Not enough mana!', cooldown: 'Recharging...', fizzle: 'Nothing to target!' };
const hex = (c, d = '#9b6bff') => (Number.isFinite(+c) ? '#' + (+c >>> 0).toString(16).padStart(6, '0').slice(-6) : d), now = () => performance.now() / 1000;

export class SpellBar {
  constructor(root) { this.sign = new Sign('hx-spells empty'); this.el = this.sign.el; root.append(this.el); this.ctx = null; }
  attach(ctx, on) {
    this.ctx = ctx; this.fail = { i: -1, at: -9, text: '', mana: false }; this.done = { i: -1, at: -9 };
    on('spell', (p) => { if (!p) return; if (p.fail && p.index != null) this.fail = { i: p.index, at: now(), text: FAIL_TXT[p.fail] || '', mana: p.fail === 'mana' }; if (p.cast) this.done = { i: p.selected, at: now() }; });
  }
  detach() { this.ctx = null; }
  update() {
    const S = this.ctx?.spells; if (!S || !Array.isArray(S.deck)) { this.el.classList.add('empty'); return; }
    const mana = S.mana ?? 0, max = S.maxMana || 100, bar = S.deck.length > 0 || (!S.free && mana < max - 0.5); // a staff uses mana too, with no spell in the deck
    this.el.classList.toggle('empty', !bar); if (!bar) return;
    const t = now(), bad = t - this.fail.at, cast = t - this.done.at, cur = S.deck[S.selected], rec = cur && S.armed ? getSpell(cur.id) : null, buffs = [];
    if (S.shield?.hits > 0) buffs.push({ text: `Shield \u00d7${S.shield.hits}`, color: '#7fd8ff' }); if (S.timeSlow) buffs.push({ text: `Slow ${Math.ceil(S.timeSlow.dur - S.timeSlow.t)}s`, color: '#ffb84d' }); if (S.summons > 0) buffs.push({ text: `Helpers \u00d7${S.summons}`, color: '#ffd23f' });
    const cards = S.deck.slice(0, 5).map((d, i) => {
      const r = getSpell(d.id); if (!r) return null; const cool = r.cooldown > 0 ? Math.ceil(Math.max(0, Math.min(1, d.cd / r.cooldown)) * 36) / 36 : 0;
      return { color: hex(r.color), glyph: r.glyph || '*', key: String(i + 1), level: Math.min(3, d.level || 1), cool, wait: d.cd > 0.95 ? String(Math.ceil(d.cd)) : '', poor: !S.free && mana < r.mana, armed: i === S.selected && !!S.armed, last: i === S.selected, flash: this.done.i === i && cast < 0.1, shake: this.fail.i === i && bad < 0.3 ? [-3, 3, -2, 2][Math.floor(bad * 13) % 4] : 0 };
    });
    const line = bad < 1.1 && this.fail.text ? this.fail.text : rec ? `${rec.label}${cur.level > 1 ? ' ' + cur.level : ''}${S.free ? '' : ` \u00b7 ${Math.round(rec.mana)} mana`}` : '', part = Math.round(Math.max(0, Math.min(1, mana / max)) * 120) / 120;
    const o = { cards, line, bad: bad < 1.1 && !!this.fail.text, buffs, mana: part, cost: rec && !S.free && mana >= rec.mana ? Math.round((rec.mana / max) * 120) / 120 : 0, dry: this.fail.mana && bad < 0.4, text: String(Math.floor(mana)), free: !!S.free, small: narrow() }, s = spellsSize(o);
    this.sign.draw(s.w, s.h, JSON.stringify(o), (g) => spells(g, o), S.deck.map((d, i) => `${i + 1} ${getSpell(d.id)?.label || d.id}`).join(', ') + (S.free ? '' : ` Mana ${Math.floor(mana)} / ${max}`) + (line ? ' ' + line : ''));
  }
}

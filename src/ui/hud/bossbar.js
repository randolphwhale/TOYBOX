// W5 / V2-10. Boss HP bar widget: renders ctx.events 'bossbar' {visible, name, hp, max, frac?, color?, hit?, heal?, subtitle?,
// phases?, defeated?} (emitted by play/bossBar.js). Top-centre region (HudLayout slot 'boss').
// Polish (V2-10): the bar charges up from empty when a boss first appears (name card drops in), a lagging cream "damage" trail
// catches up after each hit, a green trail on heals, gold phase notches that flash + shake when crossed, pips for small HP
// pools (<= 12), a red pulse under 25 %, and a "Defeated!" stamp while the bar drains and fades.
import { h, esc } from '../../editor/dom.js';
import { sfx } from '../../audio/Sfx.js';

const SKULL = '<svg width="22" height="22" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.9 2 3 5.6 3 10.3c0 2.7 1.3 4.9 3.3 6.3V19a1 1 0 0 0 1 1h1.4v-1.6h1.6V20h3.4v-1.6h1.6V20H17a1 1 0 0 0 1-1v-2.4c2-1.4 3-3.6 3-6.3C21 5.6 17.1 2 12 2zm-3.4 11.6a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2zm6.8 0a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2z"/></svg>';
const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

export class BossBarHud {
  constructor(root) {
    this.name = h('b', { class: 'hb-name' });
    this.num = h('span', { class: 'hb-num hx-num' });
    this.sub = h('small', { class: 'hb-sub' });
    this.fill = h('i', { class: 'hb-fill' }); this.trail = h('i', { class: 'hb-trail' }); this.pips = h('span', { class: 'hb-pips' }); this.notches = h('span', { class: 'hb-notches' });
    this.stamp = h('span', { class: 'hb-stamp' }, 'Defeated!');
    this.el = h('div', { class: 'hx-boss', 'aria-live': 'polite' },
      h('div', { class: 'hb-head' }, h('span', { class: 'hb-ico', html: SKULL }), this.name, this.num),
      this.sub,
      h('div', { class: 'hb-bar' }, this.trail, this.fill, this.pips, this.notches, h('i', { class: 'hb-shine' })),
      this.stamp);
    root.append(this.el);
    this.trailF = 1; this.f = 1; this.shownF = 1; this.hold = 0; this.st = null; this.intro = 0;
  }
  attach(ctx, on) {
    this.reset();
    on('bossbar', (p) => this.set(p));
    // a boss bar that was already up before the HUD attached (restart)
    try { const s = ctx?.bossBar?.state; if (s?.visible) this.set({ ...s }); } catch (e) {}
  }
  reset() { this.st = null; this.el.classList.remove('on', 'hit', 'dead', 'low', 'heal', 'phase', 'intro'); this.f = this.trailF = this.shownF = 1; this.hold = 0; this.intro = 0; this.lastPips = -1; this.lastPh = ''; }
  set(p) {
    if (!p) return;
    if (!p.visible) { this.el.classList.remove('on'); this.st = null; return; }
    const max = Math.max(1, +p.max || 1), hp = Math.max(0, Math.min(max, +p.hp || 0));
    const f = p.frac != null ? Math.max(0, Math.min(1, +p.frac)) : hp / max;
    const fresh = !this.st || this.st.name !== p.name;
    const phases = Array.isArray(p.phases) ? p.phases.filter((x) => x > 0 && x < 1) : [];
    if (fresh) {
      // entrance: the bar charges up from empty while the name card drops in
      this.el.classList.remove('dead', 'heal', 'phase'); this.shownF = 0; this.trailF = 0; this.intro = 0.75; this.introTo = f;
      this.fill.style.transform = 'scaleX(0)'; this.trail.style.transform = 'scaleX(0)';
      restart(this.el, 'intro'); try { sfx.play('whoosh', { pitch: 0.8, volume: 0.5 }); } catch (e) {}
    } else {
      if (f < this.f) this.hold = 0.45; // trail waits a moment, then catches up
      // a phase notch crossed downwards: flash + shake
      if (phases.some((x) => this.f > x && f <= x)) { restart(this.el, 'phase'); try { sfx.play('crack', { volume: 0.6 }); } catch (e) {} }
      if (f > this.f + 0.001 || p.heal) { restart(this.el, 'heal'); this.trailF = Math.min(this.trailF, this.shownF); }
    }
    this.f = f; this.st = { name: p.name, hp, max };
    this.name.textContent = p.name || 'Boss';
    const sub = String(p.subtitle || ''); if (this.sub.textContent !== sub) this.sub.textContent = sub; this.el.classList.toggle('has-sub', !!sub);
    this.num.textContent = max <= 99 ? `${Math.ceil(hp)} / ${max}` : `${Math.round(f * 100)}%`;
    if (p.color) this.el.style.setProperty('--hb', p.color); else this.el.style.removeProperty('--hb');
    if (!this.intro) { this.shownF = f; this.fill.style.transform = `scaleX(${f})`; }
    const pips = max <= 12 ? max - 1 : 0;
    if (pips !== this.lastPips) { this.lastPips = pips; this.pips.innerHTML = pips ? Array.from({ length: pips }, (_, i) => `<i style="left:${((i + 1) / max) * 100}%"></i>`).join('') : ''; }
    const phk = phases.join(','); if (phk !== this.lastPh) { this.lastPh = phk; this.notches.innerHTML = phases.map((x) => `<i style="left:${esc((x * 100).toFixed(2))}%"></i>`).join(''); }
    this.notches.querySelectorAll('i').forEach((n, i) => n.classList.toggle('past', f <= phases[i]));
    const dead = hp <= 0 || !!p.defeated;
    if (dead && !this.el.classList.contains('dead')) { try { sfx.play('win', { pitch: 1.2, volume: 0.45 }); } catch (e) {} }
    this.el.classList.toggle('dead', dead);
    this.el.classList.toggle('low', !dead && f <= 0.25);
    this.el.classList.add('on');
    if (!fresh && (p.hit || hp < (this._lastHp ?? hp))) restart(this.el, 'hit');
    this._lastHp = hp;
  }
  update(dt) {
    if (!this.st) return;
    if (this.intro > 0) {
      this.intro = Math.max(0, this.intro - dt); const k = 1 - this.intro / 0.75; const e = 1 - Math.pow(1 - k, 3);
      this.shownF = this.f * e; this.trailF = this.shownF;
      this.fill.style.transform = `scaleX(${this.shownF})`; this.trail.style.transform = `scaleX(${this.shownF})`;
      if (!this.intro) this.el.classList.remove('intro');
      return;
    }
    if (this.hold > 0) { this.hold -= dt; return; }
    if (this.trailF > this.f + 0.001) { this.trailF = Math.max(this.f, this.trailF - dt * 0.6); this.trail.style.transform = `scaleX(${this.trailF})`; }
    else if (this.trailF < this.f) { this.trailF = this.f; this.trail.style.transform = `scaleX(${this.f})`; }
  }
  detach() { this.reset(); }
}

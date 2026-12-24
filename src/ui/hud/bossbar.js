// W5 / V2-10. Boss health in cut paper (ui/handheld/notices.js): a strip that is torn away as the boss is hurt, its name on a ribbon.
// Renders ctx.events 'bossbar' {visible, name, hp, max, frac?, color?, hit?, heal?, subtitle?, phases?, defeated?} (emitted by
// play/bossBar.js). Top-centre region (HudLayout slot 'boss').
// The strip rolls out when a boss first appears; what a hit takes shows cream for a moment before it goes, what it wins back green; gold
// flags mark its phases (crossing one flashes and shakes the strip), thin cuts the hits of a small one (<= 12), and under a quarter it pulses.
import { sfx } from '../../audio/Sfx.js';
import { Sign } from '../handheld/sign.js';
import { grid } from '../handheld/pane.js';
import { C } from '../handheld/style.js';
import { fitText } from '../handheld/letters.js';
import { boss, bossSize } from '../handheld/notices.js';
import { tone } from '../handheld/gear.js';

// the hint under the strip: as many whole parts of it as fit, never a word broken off if one part does
const whole = (t, w) => { const parts = t.split(/(?<=[;,.])\s+/); for (let n = parts.length; n > 0; n--) { const s = parts.slice(0, n).join(' ').replace(/[;,]$/, ''); if (fitText(s, w) === s) return s; } return fitText(t, w); };

export class BossBarHud {
  constructor(root) { this.sign = new Sign('hx-boss'); this.el = this.sign.el; this.el.setAttribute('aria-live', 'polite'); root.append(this.el); this.reset(); }
  attach(ctx, on) {
    this.reset();
    on('bossbar', (p) => this.set(p));
    // a boss bar that was already up before the HUD attached (restart)
    try { const s = ctx?.bossBar?.state; if (s?.visible) this.set({ ...s }); } catch (e) {}
  }
  reset() { this.st = null; this.el.classList.remove('on', 'dead', 'low', 'phase'); this.f = this.trail = this.shown = 1; this.hold = this.intro = this.hitT = this.shakeT = this.clock = 0; this.healing = false; }
  set(p) {
    if (!p) return;
    if (!p.visible) { this.el.classList.remove('on'); this.st = null; return; }
    const max = Math.max(1, +p.max || 1), hp = Math.max(0, Math.min(max, +p.hp || 0)), f = p.frac != null ? Math.max(0, Math.min(1, +p.frac)) : hp / max;
    const fresh = !this.st || this.st.name !== p.name, phases = Array.isArray(p.phases) ? p.phases.filter((x) => x > 0 && x < 1) : [], dead = hp <= 0 || !!p.defeated;
    this.el.classList.remove('phase');
    if (fresh) { this.shown = this.trail = 0; this.intro = 0.6; this.hitT = 0; this.el.classList.remove('dead'); try { sfx.play('whoosh', { pitch: 0.8, volume: 0.5 }); } catch (e) {} } else {
      if (f < this.f) { this.hold = 0.45; this.healing = false; } // what was lost waits a moment, then goes
      if (phases.some((x) => this.f > x && f <= x)) { this.shakeT = 0.5; this.el.classList.add('phase'); try { sfx.play('crack', { volume: 0.6 }); } catch (e) {} }
      if (f > this.f + 0.001 || p.heal) { this.healing = true; this.trail = f; this.hold = 0.45; } else if (p.hit || hp < this.st.hp) this.hitT = 0.12;
      if (dead && !this.el.classList.contains('dead')) { try { sfx.play('win', { pitch: 1.2, volume: 0.45 }); } catch (e) {} }
    }
    this.f = f; if (!this.intro && !this.healing) this.shown = f;
    this.st = { name: p.name || 'Boss', sub: String(p.subtitle || ''), hp, max, phases, color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : C.red };
    this.el.classList.toggle('dead', dead); this.el.classList.toggle('low', !dead && f <= 0.25); this.el.classList.add('on'); this.draw();
  }
  update(dt) {
    if (!this.st) return; this.clock += dt; this.hitT = Math.max(0, this.hitT - dt); if (this.shakeT > 0 && (this.shakeT -= dt) <= 0) { this.shakeT = 0; this.el.classList.remove('phase'); }
    if (this.intro > 0) { this.intro = Math.max(0, this.intro - dt); const k = 1 - this.intro / 0.6; this.shown = this.trail = this.f * (1 - (1 - k) ** 3); }
    else if (this.hold > 0) this.hold -= dt; else if (this.healing) { this.shown = Math.min(this.f, this.shown + dt * 0.8); if (this.shown >= this.f) this.healing = false; } else this.trail = Math.max(this.f, this.trail - dt * 0.6);
    this.draw();
  }
  draw() {
    const S = this.st, w = Math.min(220, Math.round(grid(true).W * 0.4)), px = (v) => Math.round(v * w) / w, low = this.el.classList.contains('low') && Math.floor(this.clock * 3) % 2;
    const o = { w, name: fitText(S.name, w - 70), sub: whole(S.sub, w - 10), color: low ? tone(S.color, 0.3) : S.color, dark: tone(S.color, -0.28), part: px(this.shown), trail: px(this.trail), trailColor: this.healing ? '#7be08c' : '#ffe9a8', pips: S.max <= 12 ? S.max : 0, marks: S.phases, flash: this.hitT > 0 }, z = bossSize(o), dx = this.shakeT > 0 ? (Math.floor(this.shakeT * 18) % 2 ? 2 : -2) : 0;
    this.sign.draw(z.w, z.h, JSON.stringify(o) + dx, (g) => { g.translate(dx, 0); boss(g, o); }, `${S.name} ${S.sub} ${this.el.classList.contains('dead') ? 'Defeated!' : S.max <= 99 ? `${Math.ceil(S.hp)} / ${S.max}` : `${Math.round(this.f * 100)}%`}`);
  }
  detach() { this.reset(); }
}

// The speedometer of a kart with the new driving: a round dial with the speed in the middle, a strand round its rim that fills with
// speed (hot while a boost runs), and three patches above it that light red, blue and violet as a drift builds its boost.
import { Sign } from '../handheld/sign.js';
import { HudLayout } from './layout.js';
import { C, disc, under, face, fill, sunk, tone } from '../handheld/style.js';
import { drawText } from '../handheld/letters.js';

const W = 92, H = 92, X = 45, Y0 = 48, SPARK = ['#ff4438', '#3d9dff', '#b558ff'], FROM = Math.PI * 0.75, SWEEP = Math.PI * 1.5, STEPS = 60;
export function speedo(g, o) { // o = { kmh, part 0..STEPS, boost, tier 0..3 (-1: not drifting) }
  const arc = (r, a, b, color, w, cap = 'round') => { g.beginPath(); g.arc(X, Y0, r, a, b); g.strokeStyle = color; g.lineWidth = w; g.lineCap = cap; g.stroke(); };
  under(g, disc(X, Y0, 40)); fill(g, C.tealDark, disc(X, Y0 + 2, 40)); face(g, o.boost ? C.orange : C.teal, disc(X, Y0, 40), 'knit'); fill(g, C.cream, disc(X, Y0, 35.5));
  arc(29.5, FROM, FROM + SWEEP, '#4a4270', 8); for (let i = 0; i <= 6; i++) arc(23.5, FROM + (SWEEP * i) / 6 - 0.03, FROM + (SWEEP * i) / 6 + 0.03, C.greyDark, 3, 'butt');
  if (o.part > 0) { const end = FROM + (SWEEP * o.part) / STEPS, c = o.boost ? C.red : o.part > 50 ? C.orange : C.gold; arc(29.5, FROM, end, tone(c, -0.25), 6); arc(29.2, FROM, end, c, 4.4); }
  drawText(g, String(o.kmh), X, Y0 - 15, { size: 1.5, weight: 3.6, color: o.boost ? C.redDark : C.ink, align: 'center' }); drawText(g, 'km/h', X, Y0 + 10, { size: 0.62, color: C.soft, align: 'center' });
  { const a = Math.PI / 2 - o.steer * 0.07, x = X + Math.cos(a) * 29.5, y = Y0 + Math.sin(a) * 29.5; under(g, disc(x, y, 4)); fill(g, C.teal, disc(x, y, 4)); } // the wheel: straight on at the bottom
  if (o.set != null) { const a = FROM + (SWEEP * o.set) / STEPS, at = (r, w) => [X + Math.cos(a + w) * r, Y0 + Math.sin(a + w) * r]; fill(g, C.tealDark, (p) => { p.moveTo(...at(24.5, 0)); p.lineTo(...at(17, 0.2)); p.lineTo(...at(17, -0.2)); p.closePath(); }); } // the speed the mouse is set to
  if (o.tier >= 0) SPARK.forEach((c, i) => { const a = -Math.PI / 2 + (i - 1) * 0.5, x = X + Math.cos(a) * 39, y = Y0 + Math.sin(a) * 39; if (o.tier > i) { under(g, disc(x, y, 8)); face(g, c, disc(x, y, 8)); fill(g, '#ffffffcc', disc(x - 2, y - 2.5, 2)); } else { face(g, C.cream, disc(x, y, 6.5)); sunk(g, tone(c, 0.35), disc(x, y, 4.5)); } });
}
let placed = false;
export class Speedo {
  constructor(root) { this.sign = new Sign('hx-speedo empty'); this.el = this.sign.el; root.append(this.el); this.ctx = null; if (!placed) { placed = true; HudLayout.register('br', 'speedo', '.hud .hx-speedo:not(.empty)', { before: 'vhud' }); } }
  attach(ctx) { this.ctx = ctx; } detach() { this.ctx = null; this.el.classList.add('empty'); }
  update() {
    const k = this.ctx?.player?.mounted?.kb, on = !!k?.drive; this.el.classList.toggle('empty', !on); if (!on) return;
    const v = k.airborne ? Math.max(k.fly || 0, Math.hypot(k.speed, k.lat)) : Math.hypot(k.speed, k.lat), o = { kmh: Math.round(v * 3.6), part: Math.min(STEPS, Math.round((v / (k.topBase() * 1.36)) * STEPS)), boost: k.boostT > 0, steer: Math.round(k.st * 10), set: k.pedal == null ? null : Math.round((k.pedal / 1.36) * STEPS), tier: k.driftDir ? k.tier : -1 };
    this.sign.draw(W, H, JSON.stringify(o), (g) => speedo(g, o), `${o.kmh} km/h`);
  }
}

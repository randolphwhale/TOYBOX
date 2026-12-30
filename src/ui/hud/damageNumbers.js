// Pop-up damage numbers: what each hit takes from Lad or from an enemy, and what he gets back, rising from where it happened. A display of its
// own (Systems & displays: "Damage numbers", off until a maker or a rule turns it on), whatever Lad's health looks like. One engine damage on an
// enemy is one ordinary hit: 1 where Lad has hearts, as many points as a hit takes where he has points (core/health.js).
// The RPG kit pops its own numbers, with its own sums, so these keep quiet while it runs.
//   const d = new DamageNumbers(); d.el; d.attach(ctx, on); d.update(dt); d.detach()
import * as THREE from 'three';
import { h } from '../../editor/dom.js';
import { Pane, grid, hudScale } from '../handheld/pane.js';
import { bare } from '../handheld/style.js';
import { textWidth } from '../handheld/letters.js';

const LOOK = { dealt: ['#fff6e0', 1.2], hurt: ['#ff8a94', 1.5], heal: ['#a9f08a', 1.3] }, LIFE = 0.9, MOST = 24, v = new THREE.Vector3();
const alive = (e) => (e.dead || e.dying || e.alive === false ? 0 : Math.max(0, e.hp));
export class DamageNumbers {
  constructor() {
    this.el = h('div', { class: 'hud-dmg', 'aria-hidden': 'true', style: { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none' } }); this.list = []; this.spare = [];
    this.hook = { name: 'damageNumbers', pre: (e) => (e.isEnemy && !e.isPal && !e.friendly && Number.isFinite(e.hp) ? { data: { hp: alive(e) } } : undefined),
      post: (e, hit, data) => { const n = data ? data.hp - alive(e) : 0, k = this.ctx?.game?.healthKind; if (n > 0) this.pop(e, String(k?.points ? Math.max(1, Math.round(n * k.hit)) : Math.round(n * 10) / 10), 'dealt'); } };
  }
  attach(ctx, on) { this.detach(); this.ctx = ctx; on('health', (p) => { if (this.on) this.pop(ctx.player, (p.change < 0 ? '\u2212' : '+') + Math.round(Math.abs(p.change) * 10) / 10, p.change < 0 ? 'hurt' : 'heal'); }); this.listen(); }
  detach() { this._hook(false); for (const n of this.list) n.pane.el.remove(); this.list = []; this.ctx = null; this.on = false; }
  // hits are only watched while the numbers are on
  listen() { this.on = !!this.ctx && !this.ctx.kits?.rpg && !!this.ctx.displays?.visible('damage'); this._hook(this.on); }
  _hook(on) { const l = this.ctx?.hitHooks, i = Array.isArray(l) ? l.indexOf(this.hook) : -1; if (on && Array.isArray(l) && i < 0) l.push(this.hook); else if (!on && i >= 0) l.splice(i, 1); }
  pop(e, text, look) {
    if (!e?.pos) return; if (this.list.length >= MOST) this._drop(0);
    const [color, size] = LOOK[look], pane = this.spare.pop() || new Pane('', true), w = Math.ceil(textWidth(text, { size })) + 8, tall = Math.ceil(16 * size) + 6; pane.el.style.cssText = 'position:absolute;left:0;top:0;opacity:0';
    pane.draw(w, tall, look + text, (g) => bare(g, text, 3, 2, { size, weight: 3.4, color })); this.el.append(pane.el);
    const up = (e.body?.height ?? e.height ?? 1.4) * (e.scale?.y || 1), young = this.list.filter((x) => x.e === e && x.t < 0.45); // several at once stand on top of each other
    this.list.push({ e, pane, w, tall, t: 0, text, look, at: new THREE.Vector3(e.pos.x, e.pos.y + up + 0.25, e.pos.z), lift: young.reduce((m, x) => Math.max(m, x.lift + x.tall - 4), 0) });
  }
  _drop(i) { const [n] = this.list.splice(i, 1); n.pane.el.remove(); if (this.spare.length < MOST) this.spare.push(n.pane); }
  update(dt) {
    this.listen(); if (!this.list.length) return; const cam = this.ctx?.camera?.camera, G = grid(true), z = hudScale(), W = innerWidth / z, H = innerHeight / z; if (!cam?.isCamera) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i]; n.t += dt; if (n.t > LIFE) { this._drop(i); continue; } v.copy(n.at).project(cam); const s = n.pane.el.style; if (v.z > 1) { s.opacity = '0'; continue; }
      const rise = 26 * (1 - (1 - n.t / LIFE) ** 2), at = (p, o) => o + Math.round((p - o) / G.px) * G.px; // on the picture's own pixels
      s.opacity = String(n.t < LIFE * 0.7 ? 1 : (LIFE - n.t) / (LIFE * 0.3)); s.transform = `translate(${at(((v.x + 1) / 2) * W - (n.w / 2) * G.u, G.ox)}px, ${at(((1 - v.y) / 2) * H - (rise + n.lift + n.tall) * G.u, G.oy)}px)`;
    }
  }
}

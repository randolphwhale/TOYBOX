// W3-23 Mutator Dice (W3-logic stream). Level-wide gameplay twists, each a small function over World / player hooks.
// Sources: settings.mutators = ['lowGrav', ...] (applied at world start) + 'mutator_dice' parts (fixed, rolled or channel).
// API: mutators(ctx) -> { active:Set, has(id), enable(id, {quiet}), disable(id), toggle(id), set(ids), roll(n=1) -> ids, tick(dt),
//   start() (applies settings.mutators), reset() }
// MUTATORS = [{id, label, color, blurb}] (for menus: a PauseOverlay toggle list can call mutators(ctx).toggle(id)).
// World registers it as a system in every level (ctx.mutators, phase 'pre': update = tick, dispose = reset) and calls start()
// once the level is built. The logic parts' own tick calls are harmless no-ops. Player tweaks (tiny / speedy) go through the
// official PlayerController.tuningMods hook.
import { cutsceneUI } from '../ui/hud/cutscene.js';

export const MUTATORS = [
  { id: 'lowGrav', label: 'Low Gravity', color: 0x4d8dff, blurb: 'Everything floats: gravity x0.5' },
  { id: 'bigHeads', label: 'Big Heads', color: 0xff7ab8, blurb: 'Huge noggin mode' },
  { id: 'bouncy', label: 'Bouncy', color: 0x52d06a, blurb: 'Hard landings bounce you back up; props bounce more' },
  { id: 'oneHit', label: 'One Hit', color: 0xff4d4d, blurb: 'One heart for you, one HP for every foe' },
  { id: 'mirror', label: 'Mirror World', color: 0x9b6bff, blurb: 'The screen is flipped left to right' },
  { id: 'coinsplosion', label: 'Coinsplosion', color: 0xffd23f, blurb: 'Defeated enemies burst into coins' },
  { id: 'giantEnemies', label: 'Giant Foes', color: 0xff9a2e, blurb: 'Regular enemies are 1.7x bigger' },
  { id: 'tinyPlayer', label: 'Tiny Hero', color: 0x2ec4b6, blurb: 'You shrink to half size' },
  { id: 'tinyEnemies', label: 'Tiny Foes', color: 0x8fd14f, blurb: 'Regular enemies shrink' },
  { id: 'turbo', label: 'Turbo Foes', color: 0xe0465e, blurb: 'Enemies move and think 40% faster' },
  { id: 'speedy', label: 'Speedy', color: 0x39e6ff, blurb: 'You run 35% faster' },
];
export const MUTATOR_IDS = MUTATORS.map((m) => m.id);
const byId = new Map(MUTATORS.map((m) => [m.id, m]));
const isFoe = (e) => e && e.isEnemy && e.alive !== false && !e.dead && !e.isBoss && !e.def?.boss && !(e.def?.tags || []).includes('boss');
const sys = new WeakMap();

function resizeActor(e, k) {
  e.scale.multiplyScalar(k);
  if (e.body) { e.body.radius = (e.body.radius ?? 0.5) * k; e.body.height = (e.body.height ?? 1) * k; }
}
function canvasOf(ctx) { return ctx.worldRef?.deps?.renderer?.domElement || globalThis.document?.querySelector?.('#app canvas') || null; }

class Mutators {
  constructor(ctx) { this.ctx = ctx; this.active = new Set(); this._lastT = -1; this._init = false; this._touched = new Set(); this._g0 = null; this._wasG = true; this._vy = 0; }
  has(id) { return this.active.has(id); }
  // World system hooks
  update(dt) { this.tick(dt); }
  dispose() { this.reset(); try { cutsceneUI().reset(); } catch (e) {} } // like the logic hub's last-part cleanup: unmount the overlay
  start() { if (this._init) return; this._init = true; const s = this.ctx.settings?.mutators; if (Array.isArray(s)) for (const id of s) this.enable(id, { quiet: true }); this._chips(); }
  enable(id, o = {}) {
    if (!byId.has(id) || this.active.has(id)) return false;
    this.active.add(id); this._apply(id, true);
    if (!o.quiet) { const m = byId.get(id); try { cutsceneUI().banner(m.label + '!', m.blurb, m.color, 2.2); this.ctx.audio?.play?.('powerup', { pitch: 1.2 }); } catch (e) {} }
    this._chips(); return true;
  }
  disable(id) { if (!this.active.has(id)) return false; this.active.delete(id); this._apply(id, false); this._chips(); return true; }
  toggle(id) { return this.active.has(id) ? (this.disable(id), false) : this.enable(id); }
  set(ids) { const want = new Set((ids || []).filter((x) => byId.has(x))); for (const id of [...this.active]) if (!want.has(id)) this.disable(id); for (const id of want) this.enable(id, { quiet: true }); }
  roll(n = 1, pool = MUTATOR_IDS) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const free = pool.filter((id) => byId.has(id) && !this.active.has(id) && !(id === 'giantEnemies' && this.active.has('tinyEnemies')) && !(id === 'tinyEnemies' && this.active.has('giantEnemies')));
      if (!free.length) break;
      const id = free[(Math.random() * free.length) | 0]; this.enable(id); out.push(id);
    }
    return out;
  }
  _chips() { try { cutsceneUI().chips([...this.active].map((id) => ({ label: byId.get(id).label, color: byId.get(id).color }))); } catch (e) {} }
  _hookPlayer() {
    const p = this.ctx.player; if (!p || this._modP === p || !p.tuningMods) return;
    this._unhookPlayer();
    const self = this;
    this._mod = (t) => {
      const m = sys.get(self.ctx) || self;
      if (m.active.size) {
        if (m.active.has('tinyPlayer')) t.scale *= 0.55;
        if (m.active.has('speedy')) { t.runSpeed *= 1.35; if (t.groundAccel) t.groundAccel *= 1.2; }
      }
    };
    p.tuningMods.add(this._mod); this._modP = p;
  }
  _unhookPlayer() { if (this._modP && this._mod) this._modP.tuningMods?.delete(this._mod); this._modP = null; this._mod = null; }
  _apply(id, on) {
    const ctx = this.ctx, w = ctx.worldRef, g = ctx.game, p = ctx.player;
    switch (id) {
      case 'lowGrav': if (w) { if (on) { this._g0 = w.gravityScale ?? 1; w.gravityScale = this._g0 * 0.5; } else if (this._g0 != null) { w.gravityScale = this._g0; this._g0 = null; } } break;
      case 'mirror': { const c = canvasOf(ctx); if (c?.style) c.style.transform = on ? 'scaleX(-1)' : ''; break; }
      case 'oneHit': if (g && on) { g.maxHearts = 1; g.hearts = Math.min(1, g.hearts); } else if (g && !on) { g.maxHearts = Math.max(3, g.maxHearts); } break;
      case 'bigHeads': if (!on) { const h = p?.model?.head; if (h) h.scale.setScalar(1); } break;
      case 'coinsplosion': if (on && !ctx.__w3coins) {
        ctx.__w3coins = true; // one listener per ctx (events survive restarts); it checks the live system each time
        ctx.events?.on?.('enemyDied', (pl) => {
          const m = sys.get(ctx); if (!m?.active.has('coinsplosion') || !pl?.pos) return;
          const n = pl.entity?.isBoss || pl.entity?.def?.boss ? 16 : 6;
          for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = 1.1 + (i % 2) * 0.6; try { ctx.spawn('coin', { pos: [pl.pos.x + Math.sin(a) * r, pl.pos.y + 0.6 + (i % 3) * 0.3, pl.pos.z + Math.cos(a) * r] }); } catch (e) {} }
          try { ctx.particles?.burst?.('confetti', pl.pos.clone().setY(pl.pos.y + 1), { count: 20 }); ctx.audio?.play?.('coin', { pitch: 1.4 }); } catch (e) {}
        });
      } break;
      case 'giantEnemies': case 'tinyEnemies': case 'turbo': case 'bouncy':
        if (!on) for (const e of this._touched) { if (e.alive === false) continue; const r = e.__w3mut; if (!r) continue;
          if (id in r) { if (id === 'turbo') { if (r.turbo === undefined) delete e.timeScale; else e.timeScale = r.turbo; } else if (id === 'bouncy') e.restitution = r.bouncy; else resizeActor(e, 1 / r[id]); delete r[id]; } }
        break;
      default: break;
    }
  }
  tick(dt) {
    const ctx = this.ctx, now = ctx.time;
    if (now < this._lastT) this.reset();
    if (now === this._lastT) return; this._lastT = now;
    if (!this._init) this.start();
    if (!this.active.size) return;
    this._hookPlayer();
    const p = ctx.player, A = this.active, g = ctx.game;
    if (A.has('bigHeads')) { const h = p?.model?.head; if (h && h.scale.x !== 2.1) h.scale.setScalar(2.1); }
    if (A.has('oneHit') && g && g.maxHearts > 1) { g.maxHearts = 1; g.hearts = Math.min(1, g.hearts); }
    if (A.has('bouncy') && p && !p.dead && !p.mounted) {
      if (!p.grounded) this._vy = p.vel?.y ?? 0;
      else if (!this._wasG && this._vy < -8) { try { p.bounce?.(Math.min(17, -this._vy * 0.7)); ctx.audio?.play?.('bounce', { pitch: 1.3 }); } catch (e) {} this._vy = 0; }
      this._wasG = !!p.grounded;
    }
    if ((this._scanT = (this._scanT || 0) - dt) > 0) return;
    this._scanT = 0.25; // enemy scan (spawned enemies get picked up within 0.25 s)
    const big = A.has('giantEnemies'), tiny = A.has('tinyEnemies'), turbo = A.has('turbo'), oneHit = A.has('oneHit'), bouncy = A.has('bouncy');
    for (const e of ctx.entities) {
      if (bouncy && Number.isFinite(e.restitution) && e.isActor && !e.isEnemy) { const r = (e.__w3mut ||= {}); if (r.bouncy == null) { r.bouncy = e.restitution; e.restitution = Math.max(e.restitution, 0.85); this._touched.add(e); } }
      if (!e.isEnemy || e.alive === false || e.dead) continue;
      if (oneHit && Number.isFinite(e.hp) && e.hp > 1) e.hp = 1;
      if (!isFoe(e)) continue;
      const r = (e.__w3mut ||= {});
      if (big && r.giantEnemies == null) { r.giantEnemies = 1.7; resizeActor(e, 1.7); this._touched.add(e); }
      if (tiny && r.tinyEnemies == null) { r.tinyEnemies = 0.55; resizeActor(e, 0.55); this._touched.add(e); }
      if (turbo && !('turbo' in r)) { r.turbo = e.timeScale; e.timeScale = (Number.isFinite(e.timeScale) ? e.timeScale : 1) * 1.4; this._touched.add(e); }
    }
  }
  reset() {
    for (const id of [...this.active]) { try { this.disable(id); } catch (e) { console.error(e); } }
    this.active.clear(); this._touched.clear(); this._init = false; this._lastT = -1; this._g0 = null; this._unhookPlayer();
    try { cutsceneUI().chips([]); } catch (e) {}
  }
}

export function mutators(ctx) {
  if (!ctx) return null;
  let m = sys.get(ctx); if (!m) { m = new Mutators(ctx); sys.set(ctx, m); }
  return m;
}
export const mutatorInfo = (id) => byId.get(id) || null;

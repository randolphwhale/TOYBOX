// fold hero status effects, ticked by one hidden `fold_status` entity spawned on demand (removes itself when idle):
//  - glued (Glue Slug gobs, Tape Mummy strips): movement dragged to ~45% for a few seconds
//  - FOLD FLAT (spell / Origami Ninja costume trick): the hero becomes a paper-thin cut-out: slips through Slit Walls, falls
//    slowly like a sheet of paper (catches wind: big lift in Pinwheel Fan updrafts).
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { rewindTable } from '../../play/rewindOrder.js';

const _v = new THREE.Vector3();
let live = rewindTable(new WeakMap());
export function ensureStatus(ctx) {
  const e = live.get(ctx);
  if (e && e.alive !== false && !e._removed) return e;
  try { const n = ctx.spawn?.('fold_status', { pos: [0, -500, 0], props: {} }); if (n) live.set(ctx, n); return n; } catch (err) { return null; }
}
export function slowPlayer(ctx, t = 2) { const p = ctx?.player; if (!p || p.invincible) return; p._foldSlowT = Math.max(p._foldSlowT || 0, t); ensureStatus(ctx); try { ctx.game?.toast?.('Stuck! Sticky stuff slows you down...'); } catch (e) {} }
export function foldFlat(ctx, t = 8) { const s = (ctx._foldFlat ||= { t: 0 }); s.t = Math.max(s.t, t); ensureStatus(ctx); }

class FoldStatus extends Entity {
  constructor(part, ctx) { super(part, ctx); this.idle = 0; this.fxT = 0; this.wasFlat = false; }
  update(dt, ctx) {
    const p = ctx.player; let busy = false;
    if (p && !p.dead) {
      if (p._foldSlowT > 0) { p._foldSlowT -= dt; busy = true; if (!p.mounted) { try { p.addExternalVelocity?.(_v.set(-p.vel.x * 0.55, 0, -p.vel.z * 0.55)); } catch (e) {} } if ((this.fxT -= dt) <= 0) { this.fxT = 0.3; try { ctx.particles?.burst('splash', p.pos.clone(), { count: 1, color: 0xeef2e0, size: 0.6 }); } catch (e) {} } }
      const f = ctx._foldFlat;
      if (f && f.t > 0) {
        f.t -= dt; busy = true; this.setThin(p, true);
        if (!p.grounded && !p.mounted && p.vel.y < -2.2) p.vel.y = -2.2; // drift down like a sheet of paper
        if ((this.fxT -= dt) <= 0) { this.fxT = 0.25; try { ctx.particles?.burst('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 1, color: 0xffffff, size: 0.5 }); } catch (e) {} }
        if (f.t <= 0) { this.setThin(p, false); try { ctx.particles?.burst('poof', p.pos.clone().setY(p.pos.y + 0.8), { count: 8 }); ctx.audio?.play?.('whoosh', { pitch: 0.8 }); } catch (e) {} }
      } else if (this.wasFlat) this.setThin(p, false);
    }
    if (busy) this.idle = 0; else if ((this.idle += dt) > 1) this.destroy();
  }
  setThin(p, on) { this.wasFlat = on; const g = p.model?.leanG; if (g) g.scale.set(on ? 1.15 : 1, 1, on ? 0.14 : 1); }
  dispose() { const p = this.ctx.player; if (p) { this.setThin(p, false); p._foldSlowT = 0; } if (this.ctx._foldFlat) this.ctx._foldFlat.t = 0; }
}
export const statusDef = { id: 'fold_status', category: 'items', label: 'Paper Status', hidden: true, size: [0.2, 0.2, 0.2], scaleMode: 'none', props: {}, tags: [],
  buildMesh: (part, kit) => kit.group(), create: (part, ctx) => new FoldStatus(part, ctx) };

// W4-editor. Field Guide sighting scan (HUD-side tick, no World edit). Every ~0.4 s during play, parts within 20 m of the
// player that are inside the camera frustum are marked seen in the Collection (core/Collection.js markSeenMany).
// Sources: live entities (ctx.entities: enemies / props that move) + the level's static parts (ctx.level.parts, by
// position and footprint). Work per tick is bounded (round-robin, at most ~600 checks) and allocation-free.
// A small coalesced chip ("Field Guide +3: Name") appears in the toast stack for new discoveries.
import * as THREE from 'three';
import { collection } from '../../core/Collection.js';

const RANGE = 20, PERIOD = 0.4, BUDGET = 600;
const _fr = new THREE.Frustum(), _m = new THREE.Matrix4(), _sph = new THREE.Sphere(), _v = new THREE.Vector3();

export class FieldGuideScan {
  constructor(root) { this.root = root; this.ctx = null; this.t = 0; this.i = 0; this.j = 0; this.pending = []; this.chipT = 0; this.toastFn = null; }
  attach(ctx, on) {
    this.ctx = ctx; this.t = 0.2; this.i = 0; this.j = 0; this.pending.length = 0; this.chipT = 4; // first chip after the intro settles
    try { this.col = collection(); } catch (e) { this.col = null; }
    this.found = new Set();
  }
  detach() { try { if (this.pending.length) this.col?.markSeenMany(this.pending); } catch (e) {} this.pending.length = 0; this.ctx = null; }
  isNew(id) { return id && !this.found.has(id) && !this.col.isSeen(id); }
  consider(def, x, y, z, r, px, py, pz) {
    if (!def || def.hidden || !def.id || !this.isNew(def.id)) return;
    const dx = x - px, dy = y - py, dz = z - pz; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    if (d > RANGE) return;
    _sph.center.set(x, y, z); _sph.radius = Math.max(0.5, r);
    if (!_fr.intersectsSphere(_sph)) return;
    this.found.add(def.id); this.pending.push(def.id);
  }
  update(dt) {
    const ctx = this.ctx; if (!ctx || !this.col) return;
    this.t -= dt; if (this.chipT > 0) this.chipT -= dt;
    if (this.t > 0) return; this.t = PERIOD;
    const cam = ctx.camera?.camera; const pl = ctx.player; if (!cam?.isCamera || !pl?.pos) return;
    cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_m);
    const px = pl.pos.x, py = pl.pos.y + 1, pz = pl.pos.z;
    const reg = ctx.registry; let budget = BUDGET;
    // entities (things that move)
    const ents = ctx.entities || [];
    const nE = ents.length; let k = 0;
    while (k < nE && budget-- > 0) {
      if (this.i >= nE) this.i = 0;
      const e = ents[this.i++]; k++;
      if (!e || e === pl || !e.pos || e.dead) continue;
      const def = e.def || reg?.getDef?.(e.part?.type); if (!def) continue;
      const s = def.size || [1, 1, 1]; const r = 0.5 * Math.max(s[0] || 1, s[1] || 1, s[2] || 1) * Math.max(e.scale?.x || 1, e.scale?.y || 1, e.scale?.z || 1);
      this.consider(def, e.pos.x, e.pos.y + (s[1] || 1) * 0.5, e.pos.z, r, px, py, pz);
    }
    // static level parts
    const parts = ctx.level?.parts || []; const nP = parts.length; k = 0;
    while (k < nP && budget-- > 0) {
      if (this.j >= nP) this.j = 0;
      const p = parts[this.j++]; k++;
      if (!p || !Array.isArray(p.pos)) continue;
      const def = reg?.getDef?.(p.type); if (!def || !this.isNew(def.id)) continue;
      const s = def.size || [1, 1, 1], sc = Array.isArray(p.scale) ? p.scale : [1, 1, 1];
      const hx = (s[0] || 1) * (+sc[0] || 1) * 0.5, hy = (s[1] || 1) * (+sc[1] || 1) * 0.5, hz = (s[2] || 1) * (+sc[2] || 1) * 0.5;
      this.consider(def, +p.pos[0] || 0, (+p.pos[1] || 0) + hy, +p.pos[2] || 0, Math.sqrt(hx * hx + hy * hy + hz * hz), px, py, pz);
    }
    if (this.pending.length && this.chipT <= 0) {
      const fresh = this.col.markSeenMany(this.pending); this.pending.length = 0;
      if (fresh.length) {
        this.chipT = 2.6;
        const first = reg?.getDef?.(fresh[0]); const name = first?.label || fresh[0];
        const text = fresh.length === 1 ? `Field Guide +1: ${name}` : `Field Guide +${fresh.length}: ${name} and more`;
        try { ctx.events?.emit?.('fieldguide', { ids: fresh }); } catch (e) {}
        try { if (!ctx.hud?.toasts && ctx.events?.emit) ctx.events.emit('toast', { text }); else ctx.hud.toasts.show(text, 'info guide', 1800); } catch (e) {}
      }
    }
  }
}

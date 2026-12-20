import {terrainOptions} from '../parts/makerOptions.js';
import { coreScenery } from '../collision/coreScenery.js';
import { fitScenery, fitSolids } from '../collision/scenery.js';
import * as THREE from 'three';
import { partYaw } from '../core/math.js';
// Stream A owns. Frozen public API (see PLAN.md "Entity / Actor").
// An Entity is one live thing in play mode. World creates one per level part (def.create(part, ctx) or a static default).
// Notes:
// - Default colliders (opts.colliders or def.colliders(part)) are registered in the constructor, so this.colliders[i]
//   (runtime handles, same order as this.colliderDescs) is usable right after super(). World re-places them after create().
// - Colliders follow pos/yaw/scale automatically every substep (also when pos is mutated directly); setPose() is the
//   preferred way to move because it also refreshes colliders immediately.
// - this.visScale (Vector3, default 1) multiplies the rendered scale only (squash effects), not the colliders.
export class Entity {
  // part: level part (or a synthetic {type,pos,rot,yaw,scale,props} for spawned things)
  // opts.object3D: visual (defaults to def.buildMesh(part, ctx.kit)); opts.colliders: ColliderDesc[] (defaults to def.colliders(part))
  constructor(part, ctx, opts = {}) {
    this.ctx = ctx; this.part = part; this.def = ctx.registry?.getDef?.(part.type); this.id = part.id || null;
    const p = Array.isArray(part.pos) ? part.pos : [0, 0, 0];
    this.pos = new THREE.Vector3(+p[0] || 0, +p[1] || 0, +p[2] || 0); this.yaw = partYaw(part);
    const s = Array.isArray(part.scale) ? part.scale : [1, 1, 1];
    this.scale = new THREE.Vector3(+s[0] || 1, +s[1] || 1, +s[2] || 1);
    this.visScale = new THREE.Vector3(1, 1, 1);
    let obj = opts.object3D;
    if (!obj && this.def?.buildMesh) { try { if (this.def.repeatMesh && ctx.worldRef && !ctx.settings?.noBatch) {
        // Only author-declared, immutable shapes. A part's transforms and
        // colliders remain unique. Scale affects corner rounding and UVs.
        const cache = ctx.worldRef._templates ||= new Map();
        const key = JSON.stringify([part.type,part.scale,part.props]);
        const template = cache.get(key);
        if (template) obj = template.clone();
        else {
          obj = this.def.buildMesh(part, ctx.kit);
          if (obj && cache.size < 1024) {
            // Claim only private shapes. The kit can supply externally
            // managed geometry alongside shapes built for this template.
            const shapes = ctx.worldRef._templateShapes ||= new Set();
            obj.traverse(m => {
              if (!m.geometry || m.geometry.userData.shared || m.userData?.sharedGeo) return;
              shapes.add(m.geometry);
              m.geometry.userData.shared = true;
            });
            cache.set(key,obj.clone());
          }
        }
      } else obj = this.def.buildMesh(part, ctx.kit); } catch (e) { console.error('[buildMesh ' + part.type + ']', e); } }
    this.object3D = obj || new THREE.Group();
    let descs = opts.colliders;
    if (!descs && this.def?.colliders) { try { descs = this.def.colliders(part); } catch (e) { console.error('[colliders ' + part.type + ']', e); } }
    if (!opts.colliders && !this.def?.create) descs = fitScenery(part.type, this.object3D, descs);
    descs = coreScenery(part, this.object3D, descs);
    const fit = this.object3D.userData?.fitSolids || this.def?.fitSolids;
    if (fit) {
      const rigid = fitSolids(this.object3D);
      if (rigid.length) descs = fit === 'append' ? [...(descs || []), ...rigid] : rigid;
    }
    if(this.def?.props?.footing)descs=terrainOptions(part,descs);
    this.colliderDescs = Array.isArray(descs) ? descs.filter(Boolean) : [];
    this.colliders = []; // runtime collider handles
    this.alive = true;
    if (ctx.world?.addCollider) for (const d of this.colliderDescs) { try { ctx.world.addCollider(d, this); } catch (e) { console.error(e); } }
    this._collidersRegistered = true;
  }
  // Optional hooks (define in subclasses): update(dt, ctx), onPlayerContact(player, contact, ctx), onHit(hit, ctx), onSignal(channel, on, ctx), dispose()
  // v3 optional hooks: onActiveChange(on, ctx); onRuleAction(verb, args, ctx) -> true when handled (logic/Rules.js; def.accepts lists verbs,
  // def.emits lists triggers the part raises through ctx.rules.fire). this.mover is set by ctx.motion.attach for $motion parts.
  // Move the entity (and its colliders). World derives collider velocities from the delta so riders are carried.
  setPose(pos, yaw = this.yaw) {
    if (pos) { if (pos.isVector3) this.pos.copy(pos); else if (Array.isArray(pos)) this.pos.set(+pos[0] || 0, +pos[1] || 0, +pos[2] || 0); }
    if (Number.isFinite(yaw)) this.yaw = yaw;
    this.ctx.world?._refreshOwner?.(this);
  }
  addCollider(desc) { return this.ctx.world.addCollider(desc, this); }
  removeCollider(handle) { this.ctx.world.removeCollider(handle); }
  setCollidersEnabled(on) { for (const c of this.colliders) c.enabled = on; }
  // v3 (CONTRACTS3.md section 2): generic appear / vanish. off = mesh hidden (+ poof fx unless {fx:false}), colliders disabled,
  // update() / contacts / movers paused; this.inactive === true while off. Parts with props.$hidden start off. Returns true on change.
  // Override onActiveChange(on, ctx) to react (e.g. reset a timer); call super.setActive if you override setActive itself.
  setActive(on, opts = {}) {
    const w = this.ctx?.worldRef; if (w?.setEntityActive) return w.setEntityActive(this, on, opts);
    on = !!on; if (!this.inactive === on) return false;
    this.inactive = !on; if (this.object3D) this.object3D.visible = on; this.setCollidersEnabled(on); return true;
  }
  get isActive() { return this.alive !== false && !this.inactive; }
  destroy() { if (this.alive) this.ctx.despawn(this); }
}

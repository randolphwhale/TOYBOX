// V1-07 Water. WaterBody: the shared play-mode entity behind every water part (pools, blobs, tubes, lakes, seas).
//
// new WaterBody(part, ctx, cfg) (extends Entity)  cfg = {
//   kind: 'box'|'round'|'blob'|'tube'|'poly'|'sea', mode: 'pool'|'blob', levelKind: 'height'|'fill'|'offset',
//   full: number   ('height': surface height in unscaled part units; 'fill': 1; 'offset': 0),
//   surfaces: Object3D[] (moved to the surface height), sides: Object3D[] (scaled 0..level), fills: Object3D[] (scaled by fill k
//   about cfg.fillCentre), radius (world m, 'fill' bodies: how a metre maps onto the fill fraction) }
// Level control (rule actions waterLevel / drain go through ctx.water to these):
//   setLevelWorld(y, seconds)   surface to world height y ('fill' bodies: below their bottom = drain, otherwise fill)
//   setLevelRel(m, seconds)     surface m metres above (+) / below (-) where it was placed (0 = as placed)
//   setLevelMark(name, s)       a named mark from props.marks ("low=-2, high=3": metres relative to the placed surface);
//                               'drain' / 'empty', 'fill' / 'full' / 'reset' are always available
//   drain(s) / fill(s), level (current), target, worldSurface() -> y | null, isEmpty
//   props.channel: while that channel is ON the water sits at props.onLevel (relative metres, or a mark name / 'drain')
//   props.levelTime: default seconds for level moves (3)
// Every body exposes this.water = {kind, mode, liquid, name, groups}, registers with ctx.water (bodies[]) and tracks its own
// velocity (this.velW, world m/s) from pose deltas so moving water ($motion) carries swimmers even before collider vel exists.
// def.accepts: ['waterLevel', 'appear', 'vanish', 'toggle']; onRuleAction('waterLevel', {value, seconds}) is handled here.
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { partGroups } from '../core/LevelStore.js';

const fin = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const MIN_LEVEL = 0.02;

// editor-only helpers (arrows, outlines) carry userData.editorOnly and are hidden in play
export function hideEditorOnly(obj) { obj?.traverse?.((o) => { if (o.userData?.editorOnly) o.visible = false; }); }

export function parseMarks(s) {
  const out = {};
  if (s && typeof s === 'object' && !Array.isArray(s)) { for (const [k, v] of Object.entries(s)) if (Number.isFinite(+v)) out[String(k).trim().toLowerCase()] = +v; return out; }
  if (typeof s !== 'string') return out;
  for (const tok of s.split(/[,;\n]+/)) {
    const m = tok.match(/^\s*([^=:]+?)\s*[=:]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) out[m[1].trim().toLowerCase()] = +m[2];
  }
  return out;
}

export class WaterBody extends Entity {
  constructor(part, ctx, cfg = {}) {
    super(part, ctx, cfg.entityOpts || {});
    const P = part.props || {};
    this.isWater = true;
    const ud = this.object3D?.userData?.water || {};
    cfg = { ...ud, ...cfg }; // buildMesh tags its surfaces / sides / fills in object3D.userData.water
    this.cfg = cfg;
    hideEditorOnly(this.object3D);
    if (ud.tint) this.tintColor = ud.tint; if (ud.deep) this.deepColor = ud.deep;
    this.levelKind = cfg.levelKind || 'height';
    this.full = fin(cfg.full, this.levelKind === 'fill' ? 1 : this.levelKind === 'offset' ? 0 : 1);
    this.level = this.full; this.target = this.full; this.rate = 0;
    this.marks = parseMarks(P.marks);
    this.levelTime = Math.max(0, fin(P.levelTime, 3));
    this.channel = typeof P.channel === 'string' ? P.channel : '';
    this._chOn = null;
    this.water = { kind: cfg.kind || 'box', mode: cfg.mode || 'pool', liquid: P.liquid || 'water', name: typeof P.name === 'string' ? P.name.trim() : '', groups: partGroups(part) };
    this.velW = new THREE.Vector3(); this._wlp = this.pos.clone(); this._vt = 0;
    this._empty = false; this._applied = NaN;
    this._baseDescs = this.colliders.map((c) => ({ h: c.desc.h, radius: c.desc.radius, radii: Array.isArray(c.desc.radii) ? [...c.desc.radii] : null, off: Array.isArray(c.desc.offset) ? [...c.desc.offset] : [0, 0, 0] }));
    try { ctx.water?.add?.(this); } catch (e) { /* no water system (editor previews) */ }
  }
  // ---- level API
  get sy() { return Math.abs(this.scale?.y || 1) || 1; }
  get isEmpty() { return this.level <= MIN_LEVEL * (this.levelKind === 'fill' ? 1 : 1 / this.sy) && this.levelKind !== 'offset'; }
  worldSurface() {
    if (this.levelKind === 'height') return this.pos.y + this.level * this.sy;
    if (this.levelKind === 'offset') return this.pos.y + this.level;
    return null;
  }
  _go(target, seconds) {
    const s = seconds == null || !Number.isFinite(+seconds) ? this.levelTime : Math.max(0, +seconds);
    this.target = target;
    this.rate = s <= 0 ? Infinity : Math.abs(target - this.level) / s;
    if (this.rate === 0) this.rate = Infinity;
    return true;
  }
  _relToTarget(m) {
    if (this.levelKind === 'height') return Math.max(0, this.full + m / this.sy);
    if (this.levelKind === 'offset') return m;
    const R = Math.max(0.25, fin(this.cfg.radius, 2));
    return Math.max(0, Math.min(1, 1 + m / R));
  }
  setLevelRel(m, seconds) { return this._go(this._relToTarget(fin(m, 0)), seconds); }
  setLevelWorld(y, seconds) {
    y = fin(y, NaN); if (!Number.isFinite(y)) return false;
    if (this.levelKind === 'height') return this._go(Math.max(0, (y - this.pos.y) / this.sy), seconds);
    if (this.levelKind === 'offset') return this._go(y - this.pos.y, seconds);
    return this._go(y <= this.pos.y ? 0 : 1, seconds);
  }
  setLevelMark(name, seconds) {
    const k = String(name ?? '').trim().toLowerCase();
    if (k === 'drain' || k === 'empty' || k === 'down') return this.drain(seconds);
    if (k === 'fill' || k === 'full' || k === 'reset' || k === 'placed') return this.fill(seconds);
    if (k === 'next' || k === 'up' || k === 'prev') return this.stepMark(k === 'prev' ? -1 : 1, seconds);
    if (k in this.marks) return this.setLevelRel(this.marks[k], seconds);
    if (/^[+-]\d/.test(k)) return this.setLevelRel(this.currentRel() + +k, seconds);
    if (Number.isFinite(+k) && k !== '') return this.setLevelRel(+k, seconds);
    return false;
  }
  currentRel() {
    if (this.levelKind === 'height') return (this.target - this.full) * this.sy;
    if (this.levelKind === 'offset') return this.target;
    return (this.target - 1) * Math.max(0.25, fin(this.cfg.radius, 2));
  }
  // cycle through the marks (sorted by height, 0 = as placed is always one of them): rule default "next mark up"
  stepMark(dir = 1, seconds) {
    const hs = [...new Set([0, ...Object.values(this.marks)])].sort((a, b) => a - b), cur = this.currentRel();
    let pick = null;
    if (dir > 0) pick = hs.find((h) => h > cur + 1e-3) ?? hs[0];
    else pick = [...hs].reverse().find((h) => h < cur - 1e-3) ?? hs[hs.length - 1];
    return this.setLevelRel(pick, seconds);
  }
  drain(seconds) {
    if (this.levelKind === 'offset') return this._go(this.marks.low ?? this.marks.drain ?? -Math.max(4, fin(this.cfg.drainDepth, 12)), seconds);
    return this._go(0, seconds);
  }
  fill(seconds) { return this._go(this.full, seconds); }
  // rules: {value: number (relative m) | 'drain' | 'fill' | mark | '+2', seconds|time|over, y (absolute world)}
  onRuleAction(verb, args = {}, ctx) {
    if (verb !== 'waterLevel' && verb !== 'drain') return false;
    const sec = args.seconds ?? args.time ?? args.over ?? args.duration;
    if (verb === 'drain') return this.drain(sec);
    if (args.y != null && Number.isFinite(+args.y)) return this.setLevelWorld(+args.y, sec);
    const v = args.value ?? args.level ?? args.mark ?? args.text;
    if (v == null || v === '') return this.stepMark(1, sec);
    if (typeof v === 'number') return this.setLevelRel(v, sec);
    return this.setLevelMark(v, sec);
  }
  // ---- per substep
  update(dt, ctx) {
    // velocity from pose deltas (movers move us through setPose), averaged over the time since the pose last changed so a
    // pose set once per render frame (several substeps) still reads as a steady velocity
    if (dt > 0) {
      // A channel can hold a pool at a nonzero path or spin phase. The
      // authored origin is not a previous physical water pose.
      this._waterSetup=this._waterSetupTick!=null&&this._waterSetupTick===ctx.tick;
      if(this._waterSetup)this._wlp.copy(this.pos);
      this._waterStep=dt;
      this._vt += dt;
      const dx = this.pos.x - this._wlp.x, dy = this.pos.y - this._wlp.y, dz = this.pos.z - this._wlp.z;
      if (dx !== 0 || dy !== 0 || dz !== 0) {
        const vx = dx / this._vt, vy = dy / this._vt, vz = dz / this._vt;
        if (Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 400) this.velW.set(vx, vy, vz); else this.velW.set(0, 0, 0); // teleports are not velocity
        this._wlp.copy(this.pos); this._vt = 0;
      } else if (this._vt > 0.06) this.velW.set(0, 0, 0);
    }
    // channel-driven level
    if (this.channel && ctx?.signals?.get) {
      let on = false; try { on = !!ctx.signals.get(this.channel); } catch (e) { on = false; }
      if (on !== this._chOn) {
        const first = this._chOn === null; this._chOn = on;
        const P = this.part.props || {}, lv = P.onLevel ?? 'drain';
        const sec = first ? 0 : undefined;
        if (on) { if (typeof lv === 'number' || Number.isFinite(+lv)) this.setLevelRel(+lv, sec); else this.setLevelMark(lv, sec); }
        else if (!first) this.fill();
      }
    }
    if (this.level !== this.target) {
      const step = this.rate === Infinity ? Infinity : this.rate * dt;
      const d = this.target - this.level;
      this.level = Math.abs(d) <= step ? this.target : this.level + Math.sign(d) * step;
    }
    this.tick?.(dt, ctx);
    // Apply a tide and a commanded level together. Near the crest the
    // wave may stand still for several ticks while a rule moves its base.
    if (this.level !== this._applied || this.wave !== this._appliedWave) this._applyLevel();
  }
  _applyLevel() {
    const changed = !Number.isNaN(this._applied) && this.level !== this._applied;
    this._applied = this.level;
    this._appliedWave = this.wave;
    const L = this.level + (this.wave ?? 0), cfg = this.cfg;
    const empty = this.levelKind !== 'offset' && L <= MIN_LEVEL / (this.levelKind === 'fill' ? 1 : this.sy);
    // colliders
    this.colliders.forEach((c, i) => {
      const b = this._baseDescs[i]; if (!b || c.desc.flags?.levelFixed) return;
      if (this.levelKind === 'height') { if (b.h != null) c.desc.h = Math.max(0.001, L); }
      else if (this.levelKind === 'offset') { c.desc.offset = [b.off[0], b.off[1] + L, b.off[2]]; }
      else { // fill: shrink spheres about their centres
        const k = Math.max(0.001, L);
        if (b.radius != null) { c.desc.radius = b.radius * k; c.desc.offset = [b.off[0], b.off[1] + b.radius * (1 - k), b.off[2]]; }
        if (b.radii) { c.desc.radii = b.radii.map((r) => r * k); c.desc.offset = [b.off[0], b.off[1] + b.radii[1] * (1 - k), b.off[2]]; }
      }
    });
    if (empty !== this._empty) {
      this._empty = empty;
      if (!this.inactive) for (const c of this.colliders) c.enabled = !empty;
      if (this.object3D) this.object3D.visible = !empty && !this.inactive;
    }
    try { this.ctx.world?._refreshOwner?.(this); } catch (e) { /* */ }
    // visuals (unit-space children of object3D, which carries the part scale)
    if (this.levelKind === 'height') {
      for (const s of cfg.surfaces || []) s.position.y = L;
      for (const s of cfg.sides || []) s.scale.y = Math.max(0.001, L);
    } else if (this.levelKind === 'offset') {
      for (const s of cfg.surfaces || []) s.position.y = L;
    } else {
      const k = Math.max(0.001, L), c = cfg.fillCentre || [0, 0, 0];
      for (const s of cfg.fills || []) { s.scale.setScalar(k); s.position.set(c[0] * (1 - k), c[1] * (1 - k), c[2] * (1 - k)); }
    }
    if (changed) this.onLevel?.(this.level);
  }
  // tubes (sphere chains): exact distance to the swept capsule chain (the chain's own spheres give a bumpy normal near the
  // axis). Writes {dist (inside depth to the wall), n {x,y,z} outward} into out; false when not inside.
  chainSample(x, y, z, out) {
    const cs = this.colliders; if (!this.cfg.chain || cs.length < 2) return false;
    // Every bead belongs to the same body. Transform the probe once
    // instead of reorienting all the centreline segments at each sample.
    const tilted=cs[0]._tb&&cs[0];
    if(tilted)[x,y,z]=tilted._waterPoint(x,y,z);
    let best = Infinity, bx = 0, by = 0, bz = 0, br = 1;
    const n = cs.length, segs = this.cfg.closedChain ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      if(!cs[i].enabled)continue;
      const a=tilted?cs[i]._tbase:cs[i],j=(i+1)%n,b=tilted?cs[j]._tbase:cs[j];
      const ax = a.cx, ay = a.cy, az = a.cz, ex = b.cx - ax, ey = b.cy - ay, ez = b.cz - az, L = ex * ex + ey * ey + ez * ez;
      let t = L > 1e-12 ? ((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t, qy = ay + ey * t, qz = az + ez * t, d = Math.hypot(x - qx, y - qy, z - qz);
      const r = a.r + (b.r - a.r) * t;
      if (d - r < best) { best = d - r; bx = qx; by = qy; bz = qz; br = r; }
    }
    if (!(best < 0)) return false;
    const dx = x - bx, dy = y - by, dz = z - bz, l = Math.hypot(dx, dy, dz);
    out.dist = -best;
    if (l > 1e-6) { out.n.x = dx / l; out.n.y = dy / l; out.n.z = dz / l; } else { out.n.x = 0; out.n.y = 1; out.n.z = 0; }
    if(tilted)tilted._waterDirection(out.n.x,out.n.y,out.n.z,out.n);
    void br; return true;
  }
  onActiveChange(on) { if (on && this._empty) { for (const c of this.colliders) c.enabled = false; if (this.object3D) this.object3D.visible = false; } }
  dispose() { try { this.ctx.water?.remove?.(this); } catch (e) { /* */ } }
}

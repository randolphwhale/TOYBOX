// w4_quest: runtime for every mv_ part of src/parts/kit_quest.js (meshes, colliders and props live there; franchise defs made by
// mvGate / mvPickup / mvBreakable run as their built-in base type, def.questBase). Q = ctx.kits.quest (runtime.js).
// House rules: every gate reads its need through Q.meets() and shows it (emblem + a hint chip near it); opened / broken / collected
// state persists through Q (save data); detection is geometric against the hero capsule (never a hidden trigger the player can't read).
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { Mech, toLocal, toWorld } from '../../parts/mech_util.js';
import { npcHub } from '../../systems/npc.js';
import { actionGlyph } from '../../ui/hud/menunav.js';
import { anyOpen } from '../../input/uiStack.js';
import { ABILITIES, KEY_ITEMS, getAbility, needColor, needIcon, needLabel, termColor, anchorPoint, norm, areaColor } from '../../parts/kit_quest.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// A prop the level leaves out falls back to the part's OWN def default (a franchise mv_<fr>_* def made by mvGate / mvPickup carries
// its need / style / ability / item there), then to the base default given here. createPart() records each part's def props.
const OWN = new WeakMap();
const prop = (part, k) => { const v = part?.props?.[k]; return v == null ? OWN.get(part)?.[k]?.default : v; };
const num = (part, k, d) => { const v = prop(part, k); return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d) => { const v = prop(part, k); return typeof v === 'string' ? v : d; };
const bool = (part, k, d) => { const v = prop(part, k); return v == null ? d : !!v; };
const _a = new THREE.Vector3(), _l = new THREE.Vector3();

class QPart extends Mech {
  constructor(part, ctx, Q) { super(part, ctx); this.Q = Q; this.pp = part.props || {}; this.qid = String(part.id ?? part.type); Q.entities.add(this); this.noSlow = true; }
  n(k, d, a = -1e9, b = 1e9) { return clamp(num(this.part, k, d), a, b); }
  s(k, d) { return str(this.part, k, d); }
  b(k, d) { return bool(this.part, k, d); }
  get hero() { return this.Q.player; }
  local() { const p = this.hero; return p ? toLocal(this, p.pos, _l) : null; }
  fireRule(trigger, payload = {}) { try { this.ctx.rules?.fire?.(trigger, { entity: this, ...payload }); } catch (e) {} }
  dispose() { this.Q.entities.delete(this); super.dispose?.(); }
}

// ===================================================================================================================== pickups
class Pickup extends QPart {
  constructor(part, ctx, Q, kind) {
    super(part, ctx, Q); this.kind = kind; this.taken = false; this.collected=false; this.persist = this.b('persist', true); this.speed=this.n('motionSpeed',1,0,3);
    this.r = .5 + (kind === 'ability' ? 1 : .6)*this.scale.x + this.n('pickupReach',0,0,5); this.y0 = this.refs.float?.position.y ?? 1.2;
    if (this.persist && Q.isGot(this.qid)) this.setTaken(true);
    else if (kind === 'ability' && Q.has(this.ability())) this.setTaken(true);
  }
  ability() { return norm(this.s('ability', 'double_jump')); }
  setTaken(quiet) {
    this.taken = this.collected = true;
    if (this.kind === 'ability') { if (this.refs.float) this.refs.float.visible = false; } else this.object3D.visible = false;
    if (!quiet) this.Q.markGot(this.qid);
  }
  step(dt) {
    if (this.taken) return;
    const f = this.refs.float; if (f) { f.position.y = this.y0 + Math.sin(this.t * 2.2*this.speed) * 0.12; } if (this.refs.spin) this.refs.spin.rotation.y += dt * this.speed * (this.kind === 'ability' ? 1.2 : 2.4);
    const p = this.hero; if (!p) return;
    const fy = this.pos.y + (f ? f.position.y : 1)*this.scale.y;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dy = fy - (p.pos.y + (p.height || 1.6) * 0.5);
    if (dx * dx + dz * dz < this.r * this.r && dy < Math.max(1.6,fy-this.pos.y+.1) && dy > -(.8+.8*this.scale.y)) this.collect();
  }
  collect() {
    if(this.taken)return;
    const Q = this.Q; const at = this.pos.clone().add(_a.set(0, this.y0*this.scale.y, 0));
    // Include the pickup in the same save commit as its reward.
    this.setTaken(!this.persist);
    switch (this.kind) {
      case 'ability': Q.grant(this.ability(), { from: 'shrine', entity: this }); this.burst('sparkle', at, { count: 40, color: ABILITIES[this.ability()]?.color }); break;
      case 'item': Q.giveItem(this.s('item', 'brass_key')); this.sfx('coin', { pitch: 0.8 }); this.burst('sparkle', at, { count: 24, color: KEY_ITEMS[norm(this.s('item', 'brass_key'))]?.color }); break;
      case 'heart': Q.addHeart(); this.sfx('oneup'); this.burst('sparkle', at, { count: 30, color: 0xff5d73 }); break;
      case 'energy': Q.addEnergy(); this.sfx('powerup'); this.burst('sparkle', at, { count: 30, color: 0x5ad8ff }); break;
      case 'shard': { const r = Q.rooms.find((x) => x.id === Q.markers.find((m) => m.id === this.qid)?.room); Q.addShard(this.s('area', '').trim() || r?.area || 'Area', this.qid); this.sfx('coin', { pitch: 1.4 }); this.burst('sparkle', at, { count: 16, color: areaColor(this.s('area', '') || r?.area) }); break; }
      default:
    }
    try { this.ctx.rules?.groups?.markCollected?.(this); } catch (e) {}
  }
}

// ===================================================================================================================== gates
// shared gate behaviour: need, hint, open / close animation, rules, persistence
class GateBase extends QPart {
  constructor(part, ctx, Q, need) {
    super(part, ctx, Q); Q.gates.add(this);
    this.need = need; this.open = false; this.openT = 0; this.locked = false; this.remember = this.b('remember', true); this.gName = this.s('name', '').trim();
    this.chk = (this.qid.length % 5) * 0.04; this.doorCol = -1;
    this._restore = this.remember && Q.isOpened(this.qid);
    // 'need' on a gate that is not an Ability Gate (cracked floor, rush panel, veil, mini tunnel, undertow): also required
    this.extra = this.constructor === Gate || this.constructor === OneWay ? '' : str(part, 'need', '').trim();
  }
  extraOk() { return !this.extra || this.Q.meets(this.extra).ok; }
  hintExtra() { const m = this.Q.meets(this.extra); if (!m.ok) this.Q.hintAt(m.text, needColor(this.extra), needIcon(this.extra)); }
  init() { if (this._restore) this.setOpen(true, true, true); return this; }
  get isOpen() { return this.open; }
  label() { return needLabel(this.need); }
  // the hero in front of / behind the gate plane, close enough to read it
  near(range = 3.4, padX = 1) { const l = this.local(); if (!l) return false; const w = this.n('width', 3) / 2 + padX; return Math.abs(l.x) < w && Math.abs(l.z) < range && l.y > -2 && l.y < this.n('height', 4) + 1; }
  hint() { const m = this.Q.meets(this.need); if (!m.ok) this.Q.hintAt(m.text, needColor(this.need), needIcon(this.need)); }
  setOpen(on, instant = false, quiet = false) {
    if (this.open === on) return; this.open = on;
    if (this.doorCol >= 0) this.setColEnabled(this.doorCol, !on);
    if (instant) { this.openT = on ? 1 : 0; this.pose(this.openT); }
    if (on && !instant && !quiet) this.opened();
  }
  opened() {
    const Q = this.Q; this.sfx('door', { pitch: 0.8 }); this.burst('sparkle', this.pos.clone().add(_a.set(0, 1.5, 0)), { count: 24, color: needColor(this.need) });
    try { this.ctx.camera?.shake?.(0.15, 250); } catch (e) {}
    if (this.remember) Q.markOpened(this.qid);
    this.fireRule('gateOpened', { group: this.gName || this.need });
    const ch = this.s('channel', ''); if (ch) { try { this.ctx.signals?.set?.(ch, true); } catch (e) {} }
    try { this.ctx.events?.emit?.('quest', { kind: 'gate', id: this.qid, need: this.need }); } catch (e) {}
  }
  pose() {}
  step(dt) {
    const target = this.open ? 1 : 0;
    if (this.openT !== target) { this.openT = clamp(this.openT + (this.open ? dt / (this.openTime||0.9) : -dt / 0.6), 0, 1); this.pose(ease(this.openT)); }
    if (this.open || this.locked) return;
    this.chk -= dt; if (this.chk > 0) return; this.chk = 0.15;
    const near = this.near(this.openRange||9, 3);
    if (this.autoOpens() && (near || this.ruleDriven())) { if (this.Q.meets(this.need).ok) { this.setOpen(true); return; } }
    if (this.near() && !this.silent) this.hint();
  }
  autoOpens() { return true; }
  ruleDriven() { return !/ability:|item:|suit:|move:/.test(this.need); }
  onRuleAction(verb) {
    switch (verb) {
      case 'open': case 'unlock': this.locked = false; this.setOpen(true); return true;
      case 'close': this.setOpen(false); return true;
      case 'lock': this.locked = true; this.setOpen(false); return true;
      case 'toggle': this.setOpen(!this.open); return true;
      default: return false;
    }
  }
}
class Gate extends GateBase {
  constructor(part, ctx, Q) {
    super(part, ctx, Q, str(part, 'need', 'ability:double_jump'));
    this.silent=['none','emblem'].includes(this.s('hintStyle','emblem and text'));
    this.openTime=this.n('openTime',.9,.1,4); this.openRange=this.n('openRange',9,1,25);
    this.look = this.s('look', 'door'); this.h = this.n('height', 3.6, 2, 12); this.doorCol = 3; this.init();
  }
  pose(e) {
    const d = this.refs.door; if (!d) return;
    if (this.look === 'barrier') { d.scale.y = Math.max(0.001, 1 - e); d.visible = e < 0.999; return; }
    if (this.look === 'portcullis') { d.position.y = e * this.h * 0.92; d.visible = e < 0.999; return; }
    if (this.look === 'seal') { d.position.y = -e * this.h; d.rotation.z = e * 1.2; d.visible = e < 0.999; return; }
    d.position.y = -e * (this.h + 0.05); d.visible = e < 0.999;
  }
  step(dt) { super.step(dt); if (!this.open && this.look === 'barrier' && this.refs.door) { const f = this.refs.door.getObjectByName('field'); if (f?.material) f.material.opacity = 0.36 + Math.sin(this.t * 4) * 0.08; } }
}
// one-way shortcut door: opens from its front only
class OneWay extends GateBase {
  constructor(part, ctx, Q) { super(part, ctx, Q, ''); this.h = this.n('height', 3.6, 2, 10); this.doorCol = 3; this.init(); }
  autoOpens() { return false; }
  pose(e) { const d = this.refs.door; if (d) { d.position.y = -e * (this.h + 0.05); d.visible = e < 0.999; } }
  step(dt) {
    super.step(dt); if (this.open || this.locked) return;
    const l = this.local(); if (!l) return; const w = this.n('width', 3) / 2 + 0.6;
    if (Math.abs(l.x) < w && l.y > -1 && l.y < this.h) {
      if (l.z > 0 && l.z < 2.4) this.setOpen(true);
      else if (l.z < 0 && l.z > -3) this.Q.hintAt('Opens from the other side', 0x8b95a8, 'oneway');
    }
  }
  opened() { super.opened(); this.Q.hud?.flash('Shortcut opened', 0x6fe0a0, 'oneway'); }
}
// breakables: cracked floor (pound), rush panel (dash), secret wall (spin / pound / dash / any / fake)
class Breakable extends GateBase {
  constructor(part, ctx, Q, need, by) { super(part, ctx, Q, need); this.by = by; this.doorCol = 0; }
  autoOpens() { return false; }
  setOpen(on, instant, quiet) { super.setOpen(on, instant, quiet); this.object3D.visible = !on; }
  opened() {
    super.opened();
    const c = this.pos.clone().add(_a.set(0, this.n('height', 0.6) * 0.5, 0));
    this.burst('debris', c, { count: 26, color: this.debrisColor?.() ?? 0x9a9184, speed: 6 }); this.burst('dust', c, { count: 16, size: 0.8 });
    this.sfx('crash', { pitch: 0.9 });
  }
  hitBy(kind) {
    if (this.open || this.locked) return false;
    if (!this.extraOk()) { this.hintExtra(); return false; }
    if (this.by === 'any' ? ['spin', 'pound', 'dash', 'dive', 'roll', 'head', 'crush', 'explode'].includes(kind) : this.by === kind || (this.by === 'pound' && kind === 'crush')) { this.setOpen(true); return true; }
    return false;
  }
  onHit(hit) { return this.hitBy(hit?.kind === 'stomp' ? 'pound' : hit?.kind); }
  // geometric checks against the hero's own moves (spin / pound / dash have no hit object for non-actors)
  heroChecks(hx, hy0, hy1, hz) {
    const p = this.hero; if (!p) return; const l = this.local(); if (!l) return;
    const inside = (m) => Math.abs(l.x) < hx + m && Math.abs(l.z) < hz + m && l.y > hy0 - m - 1.6 && l.y < hy1 + m;
    if (this.Q.dashing && inside(0.9)) this.hitBy('dash');
    else if (p.isSpinning && inside(0.9)) this.hitBy('spin');
    else if ((p.state === 'poundLand' || p.state === 'pound') && inside(p.state === 'pound' ? 0.4 : 1.6)) { if (p.state === 'poundLand' || l.y < hy1 + 0.5) this.hitBy('pound'); }
    else if (p.isDiving && inside(0.6)) this.hitBy(p.state === 'roll' ? 'roll' : 'dive');
  }
}
class CrackFloor extends Breakable {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'ability:ground_pound', 'pound'); this.w = this.n('width', 4, 1, 16); this.d = this.n('depth', 4, 1, 16); this.init(); }
  debrisColor() { return 0x9a9184; }
  step(dt) {
    super.step(dt); if (this.open) return; const p = this.hero; if (!p) return;
    const l = this.local(); if (!l) return; const on = Math.abs(l.x) < this.w / 2 + 0.3 && Math.abs(l.z) < this.d / 2 + 0.3 && l.y > 0.3 && l.y < 1.4;
    if (on && (p.state === 'poundLand' || (p.state === 'pound' && p.poundPhase > 0))) this.hitBy('pound');
    else if (on && p.grounded) this.hint();
  }
}
class RushPanel extends Breakable {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'ability:dash', 'dash'); this.w = this.n('width', 3, 1, 14); this.hh = this.n('height', 3.5, 1, 12); this.init(); }
  debrisColor() { return ABILITIES.dash.color; }
  step(dt) { super.step(dt); if (this.open) return; const l = this.local(); if (!l) return; if (this.Q.dashing && Math.abs(l.x) < this.w / 2 + 0.6 && Math.abs(l.z) < 1.3 && l.y > -1.4 && l.y < this.hh) this.hitBy('dash'); else if (this.near(2.6, 0.5)) this.hint(); }
  opened() { super.opened(); this.burst('sparkle', this.pos.clone().add(_a.set(0, this.hh / 2, 0)), { count: 30, color: 0xffd23f }); }
}
class SecretWall extends Breakable {
  constructor(part, ctx, Q) {
    const by = str(part, 'by', 'any'); super(part, ctx, Q, by === 'fake' ? '' : 'secret', by);
    this.w = this.n('width', 3, 0.5, 20); this.hh = this.n('height', 3, 0.5, 20); this.d = this.n('depth', 1, 0.3, 20);
    this.isSecretWall = true;
    if (by === 'fake') { this.setColEnabled(0, false); if (this._restore) this._found = true; } else this.init();
  }
  label() { return 'Secret wall'; }
  hint() {}
  step(dt) {
    super.step(dt); if (this.open) return;
    const rv = this.refs.reveal; const lit = this.Q.has('reveal'); if (rv) { rv.visible = lit; if (lit && rv.material) rv.material.opacity = 0.5 + Math.sin(this.t * 3) * 0.3; }
    if (this.by === 'fake') { const l = this.local(); const inside = l && Math.abs(l.x) < this.w / 2 + 0.2 && Math.abs(l.z) < this.d / 2 + 0.2 && l.y > -1.5 && l.y < this.hh; if (inside && !this._found) { this._found = true; this.Q.hud?.flash('A secret passage!', 0xffd23f, 'reveal'); this.sfx('chime'); if (this.remember) this.Q.markOpened(this.qid); this.fireRule('gateOpened', { group: this.gName || 'secret' }); } return; }
    this.heroChecks(this.w / 2, 0, this.hh, this.d / 2);
  }
  setOpen(on, instant, quiet) { if (this.by === 'fake') return; super.setOpen(on, instant, quiet); }
  opened() { super.opened(); this.Q.hud?.flash('A secret!', 0xffd23f, 'reveal'); }
}
class PhaseVeil extends GateBase {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'ability:phase'); this.remember = false; this.doorCol = 3; this.pass = null; }
  autoOpens() { return false; }
  step(dt) {
    const pass = this.extra ? this.Q.has('phase') && this.extraOk() : this.Q.has('phase');
    if (pass !== this.pass) { this.pass = pass; this.setColEnabled(3, !pass); }
    const v = this.refs.veil; if (v?.material) { v.material.opacity = (pass ? 0.22 : 0.5) + Math.sin(this.t * 3) * 0.06; v.position.z = Math.sin(this.t * 1.7) * 0.03; }
    if (!pass && this.near(2.4, 0)) { if (this.Q.has('phase')) this.hintExtra(); else this.hint(); }
    const l = this.local(); const inside = pass && l && Math.abs(l.z) < 0.5 && Math.abs(l.x) < this.n('width', 3) / 2;
    if (inside && !this._in) { this.sfx('whoosh', { pitch: 0.7 }); this.burst('sparkle', this.hero.pos.clone().add(_a.set(0, 1, 0)), { count: 12, color: ABILITIES.phase.color }); }
    this._in = !!inside;
  }
}
class MiniTunnel extends GateBase {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'ability:shrink'); this.remember = false; Q.tunnels.add(this); this.w = this.n('width', 4, 2, 16); this.hh = this.n('height', 3, 1.5, 10); this.d = this.n('depth', 1.2, 0.4, 6); }
  autoOpens() { return false; }
  blocksGrowth(pos) { const l = toLocal(this, pos, _l); return Math.abs(l.x) < 0.8 && Math.abs(l.z) < this.d / 2 + 0.45 && l.y < 1.8 && l.y > -0.5; }
  step(dt) {
    const p = this.hero; if (!p) return; const l = this.local(); if (!l) return;
    if (Math.abs(l.x) < 1.4 && Math.abs(l.z) < this.d / 2 + 1.6 && l.y > -0.5 && l.y < 2 && (p.scale ?? 1) > 0.6) {
      if (!this.Q.has('shrink')) this.hint(); else if (!this.extraOk()) this.hintExtra(); else this.Q.hintAt('Stand still and hold ' + actionGlyph('crouch') + ' to shrink', 0xff7ab8, 'shrink');
    }
  }
}
class Undertow extends GateBase {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'ability:swim'); this.remember = false; Q.undertows.add(this); this.w = this.n('width', 6, 2, 40); this.dp = this.n('deep', 4, 1, 30); this.L = this.n('length', 8, 2, 60); }
  autoOpens() { return false; }
  contains(pos) { const l = toLocal(this, pos, _l); return Math.abs(l.x) < this.w / 2 && Math.abs(l.z) < this.L / 2 && l.y < this.dp + 0.2 && l.y > -0.5; }
  step(dt) {
    const s = this.refs.surf; if (s) s.position.y = Math.sin(this.t * 1.6) * 0.05;
    let i = 0; this.object3D.traverse((o) => { if (o.name === 'swirl') { o.rotation.z += dt * (i++ % 2 ? 1.2 : -0.9); } });
    const p = this.hero; if (!p || this.Q.has('swim')) return; const l = this.local(); if (l && Math.abs(l.x) < this.w / 2 + 1.5 && Math.abs(l.z) < this.L / 2 + 1.5 && l.y > -1 && l.y < this.dp + 2.5) this.hint();
  }
  dispose() { this.Q.undertows.delete(this); super.dispose(); }
}
class HiddenLedge extends QPart {
  constructor(part, ctx, Q) { super(part, ctx, Q); this.shown = null; this.fade = 0; this.apply(Q.has('reveal'), true); }
  apply(on, instant) { this.shown = on; this.setColEnabled(0, on); if (instant) { this.fade = on ? 1 : 0; this.object3D.visible = on; } else if (on) { this.object3D.visible = true; this.burst('sparkle', this.pos.clone().add(_a.set(0, 0.5, 0)), { count: 16, color: 0xffd23f }); } }
  step(dt) {
    const on = this.Q.has('reveal'); if (on !== this.shown) this.apply(on, false);
    this.fade = clamp(this.fade + (on ? dt * 2 : -dt * 3), 0, 1); if (!on && this.fade <= 0) this.object3D.visible = false;
    const s = this.refs.slab; if (s?.material) s.material.opacity = 0.45 * this.fade + Math.sin(this.t * 2.5) * 0.06 * this.fade;
  }
}

// ===================================================================================================================== helpers
class HookAnchor extends QPart {
  constructor(part, ctx, Q) { super(part, ctx, Q); Q.anchors.add(this); this.reach = this.n('reach', 11, 4, 24); this.ap = anchorPoint(part); this._w = new THREE.Vector3(); }
  ringWorld() { return toWorld(this, _a.set(this.ap[0], this.ap[1], this.ap[2]), this._w); }
  step(dt) {
    const r = this.refs.ring; const p = this.hero; if (!r || !p) return;
    const can = this.Q.has('grapple'); const rw = this.ringWorld(); const d = p.pos.distanceTo(rw);
    const hot = can && d <= this.reach;
    const k = hot ? 1.2 + Math.sin(this.t * 8) * 0.4 : 0.6; if (r.material?.emissiveIntensity !== undefined) { if (!r.material._mvOwn) { r.material = r.material.clone(); r.material._mvOwn = true; } r.material.emissiveIntensity = k; }
    this.refs.inner && (this.refs.inner.rotation.y += dt * (hot ? 4 : 1));
    if (hot && d < this.reach && this.Q.zip == null && !p.grounded && d < 7) this.Q.hintAt(actionGlyph('action') + ' Snaplash', 0x52d06a, 'grapple');
    else if (!can && d < 4) this.Q.hintAt(needLabel('ability:grapple'), 0x52d06a, 'grapple');
  }
  dispose() { this.Q.anchors.delete(this); super.dispose(); }
}
class Updraft extends QPart {
  constructor(part, ctx, Q) { super(part, ctx, Q); this.r = this.n('radius', 1.5, 0.5, 8); this.h = this.n('height', 10, 2, 60); this.lift = this.n('strength', 9, 3, 20); }
  step(dt) {
    const st = this.refs.streaks; if (st) for (const s of st.children) { s.position.y += dt * (this.lift * 0.8); if (s.position.y > this.h) s.position.y = 0.6; }
    const p = this.hero; if (!p) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; const y = p.pos.y - this.pos.y;
    if (dx * dx + dz * dz > this.r * this.r || y < -0.5 || y > this.h + 0.5) return;
    if (p.state === 'glide') { const top = clamp((this.h - y) / 1.5, 0, 1); const v = this.lift * top; if (p.vel.y < v) p.vel.y = Math.min(v, p.vel.y + 40 * dt); }
    else if (!p.grounded && p.vel.y < 6) { p.vel.y += 4 * dt; if (!this.Q.has('glide') && y > 0.5) this.Q.hintAt(needLabel('ability:glide'), ABILITIES.glide.color, 'glide'); else if (this.Q.has('glide') && p.vel.y < 0) this.Q.hintAt('Hold ' + actionGlyph('jump') + ' to glide up', ABILITIES.glide.color, 'glide'); }
  }
}
class Lift extends QPart {
  constructor(part, ctx, Q) {
    super(part, ctx, Q); this.rise = this.n('rise', 8, 1, 80); this.speed = this.n('speed', 4, 1, 16); this.w = this.n('width', 3, 1.5, 10);
    this.y = this.b('startTop', false) ? this.rise : 0; this.target = this.y; this.waitT = 0; this.onT = 0; this.place();
  }
  place() { const d = this.refs.deck; if (d) d.position.y = this.y; this.moveCol(0, this.y); }
  moveCol(i, y) { const d = this.colliderDescs?.[i]; if (!d) return; d.offset = [d.offset?.[0] || 0, y, d.offset?.[2] || 0]; try { this.ctx.world?._refreshOwner?.(this); } catch (e) {} }
  step(dt) {
    const p = this.hero; const moving = this.y !== this.target;
    if (moving) { const dir = Math.sign(this.target - this.y); this.y += dir * Math.min(Math.abs(this.target - this.y), this.speed * dt); this.place(); if (this.y === this.target) { this.waitT = 0.8; this.sfx('clank', { pitch: 0.9 }); } return; }
    if (this.waitT > 0) { this.waitT -= dt; return; }
    if (!p) return; const l = this.local(); if (!l) return;
    const onDeck = Math.abs(l.x) < this.w / 2 + 0.1 && Math.abs(l.z) < this.w / 2 + 0.1 && Math.abs(l.y - (this.y + 0.4)) < 0.35 && p.grounded;
    if (onDeck && this.rode) return; // just arrived with the hero aboard: step off first, so it never ping-pongs
    this.rode = false;
    if (onDeck) { this.onT += dt; if (this.onT > 0.35) { this.rode = true; this.onT = 0; this.target = this.y > 0 ? 0 : this.rise; this.sfx('switch', { pitch: 0.8 }); } return; }
    this.onT = 0;
    // call: the hero waits at the other end
    const other = this.y > 0 ? 0 : this.rise; const hx = Math.abs(l.x) < this.w / 2 + 3.5 && Math.abs(l.z) < this.w / 2 + 3.5;
    if (hx && Math.abs(l.y - other) < 1.6 && p.grounded) { this.target = other; this.sfx('switch', { pitch: 1.1 }); }
  }
}
// interactable stations (save, warp, map): the npc hub shows the prompt bubble and routes the action press
class Station extends QPart {
  constructor(part, ctx, Q, verb, range = 2.6) { super(part, ctx, Q); this.talkRange = range; this.bubbleY = 3.4; this.verbText = verb; this.bubble = null; this.hub = npcHub(ctx); this.hub.add(this); }
  canInteract() { return !anyOpen(); }
  frontPoint() { const f = toWorld(this, new THREE.Vector3(0, 0.6, 2.4)); return { pos: f, yaw: this.yaw + Math.PI }; }
  name() { return this.s('name', '').trim() || (this.Q.rooms.find((r) => r.id === this.Q.markers.find((m) => m.id === this.qid)?.room)?.name) || this.def?.label || 'Station'; }
  step(dt) { const hub = npcHub(this.ctx); if (hub !== this.hub) { this.hub = hub; hub.add(this); } hub.tick(dt); this.bubble = hub.near === this && !hub.panel ? actionGlyph('action') + '  ' + this.verbText : null; this.anim?.(dt); }
  interact() { if (anyOpen()) return; try { this.use(); } catch (e) { console.error('[quest station]', e); } }
  dispose() { try { this.hub?.remove(this); } catch (e) {} super.dispose(); }
}
class SaveStation extends Station {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'Rest and save'); this.isSave = true; }
  anim() { const l = this.refs.lamp; if (l) { l.rotation.y += 0.02; l.position.y = 2.05 + Math.sin(this.t * 1.8) * 0.06; } }
  use() { this.Q.saveAt(this); this.burst('sparkle', this.pos.clone().add(_a.set(0, 2, 0)), { count: 30, color: 0x6fe0a0 }); }
}
class WarpGate extends Station {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'Warp'); this.isWarp = true; this.warpId = this.qid; this.found = (Q.S.warps[Q.levelKey] || []).includes(this.qid); }
  anim(dt) { const s = this.refs.swirl; if (s) s.rotation.z -= dt * (this.found ? 3 : 0.6); const d = this.refs.disc; if (d?.material) d.material.opacity = this.found ? 0.5 + Math.sin(this.t * 3) * 0.1 : 0.15;
    const p = this.hero; if (!this.found && p && p.pos.distanceTo(this.pos) < 3.2) { this.found = true; if (this.Q.findWarp(this.qid)) { this.Q.hud?.flash('Warp Ring found: ' + this.name(), 0xb58cff, 'warp'); this.sfx('chime', { pitch: 1.2 }); } } }
  use() { if (!this.found) { this.found = true; this.Q.findWarp(this.qid); } if (this.Q.warpList().length < 2) { this.Q.hud?.flash('Find another Warp Ring to travel between them', 0xb58cff, 'warp'); return; } this.Q.openWarps(this); }
}
class MapStation extends Station {
  constructor(part, ctx, Q) { super(part, ctx, Q, 'Copy the map'); }
  use() {
    const Q = this.Q; let area = this.s('area', '').trim(); if (!area) area = Q.rooms.find((r) => r.id === Q.markers.find((m) => m.id === this.qid)?.room)?.area || 'all';
    const n = Q.revealArea(area); this.sfx('chime', { pitch: 0.9 });
    Q.hud?.flash(n ? `Map of ${area === 'all' ? 'the whole level' : area} copied (${n} rooms)` : 'You already have this map', 0xf3c86b, 'map');
    if (n) Q.openMap({ area });
  }
}
class Room extends Entity {
  constructor(part, ctx) { super(part, ctx, { object3D: new THREE.Group(), colliders: [] }); this.isRoom = true; }
}

// ===================================================================================================================== factory
const CLASSES = {
  mv_ability_shrine: (p, c, Q) => new Pickup(p, c, Q, 'ability'), mv_key_item: (p, c, Q) => new Pickup(p, c, Q, 'item'), mv_heart_vessel: (p, c, Q) => new Pickup(p, c, Q, 'heart'),
  mv_energy_cell: (p, c, Q) => new Pickup(p, c, Q, 'energy'), mv_shard: (p, c, Q) => new Pickup(p, c, Q, 'shard'),
  mv_gate: (p, c, Q) => new Gate(p, c, Q), mv_oneway_door: (p, c, Q) => new OneWay(p, c, Q), mv_crack_floor: (p, c, Q) => new CrackFloor(p, c, Q), mv_rush_panel: (p, c, Q) => new RushPanel(p, c, Q),
  mv_secret_wall: (p, c, Q) => new SecretWall(p, c, Q), mv_phase_veil: (p, c, Q) => new PhaseVeil(p, c, Q), mv_mini_tunnel: (p, c, Q) => new MiniTunnel(p, c, Q), mv_undertow: (p, c, Q) => new Undertow(p, c, Q),
  mv_hidden_ledge: (p, c, Q) => new HiddenLedge(p, c, Q), mv_hook_anchor: (p, c, Q) => new HookAnchor(p, c, Q), mv_updraft: (p, c, Q) => new Updraft(p, c, Q), mv_elevator: (p, c, Q) => new Lift(p, c, Q),
  mv_save_station: (p, c, Q) => new SaveStation(p, c, Q), mv_warp_gate: (p, c, Q) => new WarpGate(p, c, Q), mv_map_station: (p, c, Q) => new MapStation(p, c, Q), mv_room: (p, c) => new Room(p, c),
};
export const QUEST_CLASSES = Object.keys(CLASSES);
export function createPart(part, ctx, Q) {
  const def = ctx.registry?.getDef?.(part.type); const base = def?.questBase || part.type;
  if (def?.props && part && typeof part === 'object') OWN.set(part, def.props);
  const f = CLASSES[base]; return f ? f(part, ctx, Q) : undefined;
}

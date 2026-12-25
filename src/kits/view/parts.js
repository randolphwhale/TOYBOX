// k1_view: runtime entities of the vw_ parts (meshes / props / colliders live in src/parts/kit_view.js). V = ctx.kits.view (runtime.js).
// Volumes (vw_view_zone, vw_room_zone) are invisible in play and only report geometry to V; doors and shutters are live contraptions.
import * as THREE from 'three';
import { intoBody } from '../../play/actorFrame.js';
import { Entity } from '../../play/Entity.js';
import { bandOf, bandName } from '../../motion/Band.js';
import { npcHub } from '../../systems/npc.js';
import { anyOpen } from '../../input/uiStack.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d, allowed) => { const v = part?.props?.[k]; if (typeof v !== 'string') return d; return allowed && !allowed.includes(v) ? d : v; };
const ZONE = [16, 10, 16], ROOM = [20, 8, 14];

// an oriented box volume (bottom-centre origin, yaw) -> fast point tests in its local frame
class VolumeBase extends Entity {
  constructor(part, ctx, V, size) {
    super(part, ctx, { object3D: new THREE.Group(), colliders: [] });
    this.V = V; this.noSlow = true; this.alwaysActive = true;
    const s = this.scale; this.hx = (size[0] * Math.abs(s.x || 1)) / 2; this.h = size[1] * Math.abs(s.y || 1); this.hz = (size[2] * Math.abs(s.z || 1)) / 2;
    this.name = str(part, 'name', '').trim();
  }
  // A motion path can rotate a camera volume after creation.
  get c() { return Math.cos(this.yaw); }
  get s() { return Math.sin(this.yaw); }
  // local coords of a world point: lx along the part's +X, lz along its +Z
  local(p, out) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z; out.x = dx * this.c - dz * this.s; out.z = dx * this.s + dz * this.c; out.y = p.y - this.pos.y; return out; }
  contains(p, pad = 0) { const l = this.local(p, _l); return Math.abs(l.x) <= this.hx + pad && Math.abs(l.z) <= this.hz + pad && l.y >= -1.5 - pad && l.y <= this.h + pad; }
  get volume() { return this.hx * this.hz * this.h * 4; }
  get enabled() { return !this.inactive && this.alive !== false; }
  // world point from local (x along +X, z along +Z)
  world(lx, lz, out) { out.x = this.pos.x + lx * this.c + lz * this.s; out.z = this.pos.z - lx * this.s + lz * this.c; return out; }
  dispose() { this.V.forget(this); }
}
const _l = { x: 0, y: 0, z: 0 };
export class ViewZone extends VolumeBase {
  constructor(part, ctx, V) {
    super(part, ctx, V, ZONE); this.isViewZone = true;
    this.view = str(part, 'view', 'side', ['side', 'top', 'free','first']); this.blend = clamp(num(part, 'blend', 0.8), 0, 3);
    this.priority = num(part, 'priority', 1); this.dir = num(part, 'direction', 90) * DEG; this.dist = num(part, 'dist', 0);
    V.zones.push(this);
  }
}
// the 2D Path: its line, and what bandPlay.js does with it
export class PathBand extends Entity {
  constructor(part, ctx, V) {
    super(part, ctx, { object3D: new THREE.Group(), colliders: [] });
    this.V = V; this.noSlow = true; this.alwaysActive = true; this.band = bandOf(part); this.name = bandName(part);
    this.dist = clamp(num(part, 'dist', 15), 6, 40); this.height = clamp(num(part, 'height', 1.8), -4, 8); this.ahead = clamp(num(part, 'ahead', 2.6), 0, 8);
    this.ends = str(part, 'ends', 'open', ['open', 'wall']); this.flip = part?.props?.flip === true; this.turns = part?.props?.turns === 'roll'; this.gate = clamp(num(part, 'gate', 4.8), 1, 40) / 2; this.choose = part?.props?.cross !== 'straight'; this.clear = part?.props?.front !== 'keep';
    V.bands.push(this);
  }
  get enabled() { return !this.inactive && this.alive !== false; }
  dispose() { this.V.forget(this); }
}
export class RoomZone extends VolumeBase {
  constructor(part, ctx, V) {
    super(part, ctx, V, ROOM); this.isViewRoom = true;
    this.cam = str(part, 'camera', 'level', ['level', 'angled', 'top', 'side', 'follow']); this.transition = str(part, 'transition', 'level', ['level', 'scroll', 'flip', 'cut']);
    this.lock = str(part, 'lock', 'off', ['off', 'clear']); this.reset = str(part, 'reset', 'level', ['level', 'yes', 'no']);
    this.key = this.name || 'room' + (part.id ?? V.rooms.length); this.enemies = new Set(); this.cleared = false;
    V.rooms.push(this);
  }
}

// ---------------------------------------------------------------------------------------------------------------- Layer Door
export class LayerDoor extends Entity {
  constructor(part, ctx, V) {
    super(part, ctx); this.V = V; this.noSlow = true; this.isLayerDoor = true; this._range=new THREE.Vector3();
    this.to = str(part, 'to', 'next', ['next', '1', '2', '3']); this.path = str(part, 'path', '').trim(); this.name = str(part, 'name', '').trim(); this.locked = false;
    this.talkRange = 1.7; this.bubbleY = 3.8; this.bubble = null; this.prompt = 'Enter'; this.t = 0; this.pane = this.object3D.userData?.refs?.pane || null;
    this.hub = npcHub(ctx); this.hub.add(this); V.doors.push(this);
  }
  acceptsCarry() { return true; }
  canInteract() { return !anyOpen() && !this.locked && this.V.canUseDoor(this); }
  frontPoint() { return { pos: this.pos.clone(), yaw: this.yaw }; }
  interact() { if (this.canInteract()) this.V.useDoor(this); }
  onRuleAction(verb) { if (verb === 'lock') { this.locked = true; return true; } if (verb === 'unlock') { this.locked = false; return true; } return false; }
  update(dt) {
    this.t += dt; const hub = npcHub(this.ctx); if (hub !== this.hub) { this.hub = hub; hub.add(this); } hub.tick(dt);
    if (this.pane?.material) this.pane.material.opacity = this.locked ? 0.15 : 0.45 + Math.sin(this.t * 3) * 0.12;
    // Up in front of the door also steps through (side-scroller habit)
    const p = this.ctx.player, inp = this.ctx.input;
    const up = (+inp?.move?.z || 0) > .6 && Math.abs(+inp?.move?.x || 0) < .4;
    // Record the gesture even while the paired door is unreachable. Holding
    // Up through a transition must not bounce straight back on arrival.
    if (up && !this._upHeld && p?.grounded && this.canInteract()) {
      const d=intoBody(this.ctx,p,this._range.subVectors(p.pos,this.pos));
      if (Math.hypot(d.x,d.z)<1.1 && Math.abs(d.y)<1.2) this.V.useDoor(this);
    }
    this._upHeld = up;
  }
  dispose() { try { this.hub?.remove(this); } catch (e) {} this.V.forget(this); }
}

// ---------------------------------------------------------------------------------------------------------------- Room Shutter
export class Shutter extends Entity {
  constructor(part, ctx, V) {
    super(part, ctx); this.V = V; this.noSlow = true; this.alwaysActive = true; this.isShutter = true;
    this.mode = str(part, 'mode', 'clear', ['clear', 'channel']); this.roomName = str(part, 'name', '').trim(); this.channel = str(part, 'channel', 'A') || 'A';
    const r = this.object3D.userData?.refs || {}; this.bars = r.bars || null; this.lamp = r.lamp || null;
    this.closed = false; this.k = 0; this.forced = null; V.shutters.push(this);
    this.setCollidersEnabled(false); this.pose();
  }
  pose() { if (this.bars) { this.bars.position.y = -3.05 * (1 - this.k); this.bars.visible = this.k > 0.02; } if (this.lamp?.material?.emissive) this.lamp.material.emissive.setHex(this.closed ? 0xff2a1a : 0x1aff6a); if (this.lamp?.material?.color) this.lamp.material.color.setHex(this.closed ? 0xff5a4d : 0x5aff8a); }
  want() {
    if (this.forced != null) return this.forced;
    if (this.mode === 'channel') { let on = false; try { on = !!this.ctx.signals?.get?.(this.channel); } catch (e) {} return !on; }
    return this.V.roomLocked(this);
  }
  onSignal() {}
  onRuleAction(verb) { if (verb === 'open') { this.forced = false; return true; } if (verb === 'close') { this.forced = true; return true; } if (verb === 'toggle') { this.forced = !(this.forced ?? this.closed); return true; } return false; }
  update(dt) {
    const w = this.want();
    if (w !== this.closed) {
      // never shut on the hero: wait until they are clear of the doorway
      const p = this.ctx.player; const near = p && Math.abs(p.pos.y - this.pos.y) < 3 && this.localDist(p.pos) < 1.0;
      if (!(w && near)) { this.closed = w; this.setCollidersEnabled(w); try { this.ctx.audio?.play?.(w ? 'thud' : 'switch', { pos: this.pos.clone(), volume: 0.7, pitch: w ? 0.8 : 1.2 }); } catch (e) {} if (w) try { this.ctx.camera?.shake?.(0.12, 160); } catch (e) {} }
    }
    const tgt = this.closed ? 1 : 0; if (this.k !== tgt) { this.k = clamp(this.k + (tgt ? dt / 0.18 : -dt / 0.5), 0, 1); this.pose(); }
  }
  // distance from a point to the shutter's doorway slab (in its local frame)
  localDist(p) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z; const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.max(0, Math.abs(lz) - 0.3) + Math.max(0, Math.abs(lx) - 2.2); }
  dispose() { this.V.forget(this); }
}

// ---------------------------------------------------------------------------------------------------------------- Backdrop
export class Backdrop extends Entity {
  constructor(part, ctx, V) { super(part, ctx); this.V = V; this.noSlow = true; this.alwaysActive = true; this.k = clamp(num(part, 'parallax', 0.4), 0, 0.9); this.x0 = this.pos.clone(); this.cam0 = null; V.backdrops.push(this); }
  // slide with the camera along the panel's own X axis (frameUpdate from the kit, after the camera moved)
  follow(camPos) {
    if (!this.k || !camPos) return;
    if (!this.cam0) this.cam0 = camPos.clone();
    const ax = Math.cos(this.yaw), az = -Math.sin(this.yaw), d = (camPos.x - this.cam0.x) * ax + (camPos.z - this.cam0.z) * az;
    this.pos.set(this.x0.x + ax * d * this.k, this.x0.y + (camPos.y - this.cam0.y) * this.k * 0.5, this.x0.z + az * d * this.k); this.object3D.position.copy(this.pos);
  }
  dispose() { this.V.forget(this); }
}

export function createPart(part, ctx, V) {
  switch (part?.type) {
    case 'vw_move_zone':
    case 'vw_view_zone': return new ViewZone(part, ctx, V);
    case 'vw_path': return new PathBand(part, ctx, V);
    case 'vw_room_zone': return new RoomZone(part, ctx, V);
    case 'vw_layer_door': return new LayerDoor(part, ctx, V);
    case 'vw_shutter': return new Shutter(part, ctx, V);
    case 'vw_backdrop': return new Backdrop(part, ctx, V);
    default: return undefined;
  }
}

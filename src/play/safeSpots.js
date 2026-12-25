import * as THREE from 'three';
// The last safe places something stood on, for whoever has to put it back (the kart's claw). Kept in the world's own coordinates:
// near a planet "pos" is measured along that planet's down, and the same three numbers mean a point in empty space under another.
// A place counts only with ground under all of it, is looked at again before it is used (the ground may have gone), and is dropped
// when putting him there led straight to the next fall. A platform that moves is no such place, not even while it waits: it would
// have left before he is set down.
const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), NONE = new Q();
const KEEP = 14, APART = 1.5, AGAIN = 7;
const ownerOf = (c) => { const o = (c?.original || c)?.owner; return o?.pos?.isVector3 ? o : null; };
export class SafeSpots {
  constructor(ctx, radius = 0.8) { this.ctx = ctx; this.r = radius; this.list = []; this.used = null; this.usedT = -99; this.t = 0; this.movers = new WeakSet(); }
  get frame() { return this.ctx.worldRef?.gravity?.inFrame || null; }
  toWorld(v, out = new V()) { out.copy(v); const f = this.frame; return f ? out.applyQuaternion(f.q) : out; }
  toHere(v, out = new V()) { out.copy(v); const f = this.frame; return f ? out.applyQuaternion(f.inv) : out; }
  // how far round the middle there is level enough ground: 2 = wide, 1 = just wide enough to stand, 0 = part of it hangs over nothing
  _room(pos, up) {
    const col = this.ctx.worldRef?.col; if (!col?.raycast) return 1;
    const q = new Q().setFromUnitVectors(UP, up), down = up.clone().negate(), at = new V();
    const ground = (x, z) => {
      at.set(x, 0.7, z).applyQuaternion(q).add(pos); const h = col.raycast(at, down, 1.6);
      return !!h && !h.collider?.flags?.hazard && h.normal.dot(up) > 0.7 && !col.raycast(at, up, 0.8); // (and room for him above it)
    };
    if (!ground(0, 0)) return 0;
    for (const [k, room] of [[1, 0], [2.6, 1]]) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (!ground(Math.cos(a) * this.r * k, Math.sin(a) * this.r * k)) return room; }
    return 2;
  }
  // the ground (a collider) it stands on is moving. (A planet that turns under him still has ground at the same spot.)
  moves(ground) { const o = ownerOf(ground); if (o && this.frame?.field !== o) this.movers.add(o); }
  _left(s) { return !!s.on && (this.movers.has(s.on) || s.on.pos.distanceToSquared(s.onAt) > 0.01); }
  // called while it stands or drives on good ground; pos and fwd as the caller has them, dt since the last call, ground: the collider under it
  note(pos, fwd, dt, ground = null) {
    this.t += dt; const p = this.toWorld(pos), last = this.list[this.list.length - 1];
    const on = ownerOf(ground); if (on && this.movers.has(on)) return;
    if (last && last.pos.distanceTo(p) < APART) return;
    const f = this.frame, up = UP.clone().applyQuaternion(f?.q || NONE), room = this._room(p, up); if (!room) return;
    this.list.push({ pos: p, up, fwd: this.toWorld(fwd), room, on, onAt: on?.pos.clone() }); if (this.list.length > KEEP) this.list.shift();
  }
  // the best place to go back to, in world coordinates: { pos, up, fwd }, or null when none is left. from: where he got stuck,
  // which is no place to be put back to
  pick(from = null) {
    if (this.used && this.t - this.usedT < AGAIN) this.list = this.list.filter((s) => s !== this.used && s.pos.distanceTo(this.used.pos) > APART);
    this.list = this.list.filter((s) => !this._left(s) && (s.room = this._room(s.pos, s.up)));
    const clear = from ? this.list.filter((s) => s.pos.distanceTo(from) > 4) : this.list;
    let s = null; for (const x of clear.length ? clear : this.list) if (!s || x.room >= s.room) s = x; // the newest of the roomiest
    this.used = s; this.usedT = this.t; return s;
  }
}

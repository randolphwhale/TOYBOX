// cloud SIGNATURE MECHANIC: WIND LANES. Visible ribbon currents along a curved path (length, bend, rise) that carry the player,
// gliders, ridden mounts/craft, airships and light props at speed. Lanes are bent by Wind Vanes (shared vane channel), blocked by
// Storm Sails (a deployed sail cuts the current where it crosses), reversed or powered by channels (Spark Coils / any logic) and
// can ride the level wind (weather system windVec projected on the lane). Also: Updraft Column, Gust Bellows, Weathercock
// Station (turns the level wind), Spark Coil (lightning rod that powers a channel when struck).
import * as THREE from 'three';
import { box, cyl } from '../../collision/shapes.js';
import { fitSolids } from '../../collision/scenery.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { CK, C, vaneArrow, sail, boltMesh, puff, ball, cylC, coneC, torusC } from './models.js';
import { mech, sig, setSig, toast, CH, CH0, NUM, BOOL, SEL, struckBy, linkInteract, unlinkInteract, skyState, levelWind } from './common.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Vector3(), _e = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const COLORS = { sky: 0xbfeeff, gold: 0xffe28a, cadet: 0xffb0a8, storm: 0xc8b8ff };

// ---------------------------------------------------------------- path maths (local space: starts at origin heading +Z)
// bend (rad) = total turn over the length (positive = turns toward +X), rise = height gained (eased S curve)
export function lanePath(L, bend, rise, out = [], tan = []) {
  const n = Math.max(2, Math.min(96, Math.ceil(L / 0.8) + 1)); out.length = 0; tan.length = 0;
  const k = Math.abs(bend) > 1e-3 ? bend / L : 0;
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * L, u = s / L; const th = k * s;
    const x = k ? (1 - Math.cos(th)) / k : 0, z = k ? Math.sin(th) / k : s;
    out.push(new THREE.Vector3(x, rise * (3 * u * u - 2 * u * u * u), z));
  }
  for (let i = 0; i < n; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(n - 1, i + 1)]; tan.push(new THREE.Vector3().subVectors(b, a).normalize()); }
  return out;
}
// ribbon geometry: 3 twisting ribbons around the path + a faint core strip
function ribbonGeo(pts, tan, width) {
  const pos = [], idx = []; const N = new THREE.Vector3(), B = new THREE.Vector3(), o = new THREE.Vector3(), sd = new THREE.Vector3();
  const R = 3, n = pts.length; let s = 0;
  for (let j = 0; j < R; j++) {
    const base = pos.length / 3; s = 0;
    for (let i = 0; i < n; i++) {
      if (i) s += pts[i].distanceTo(pts[i - 1]);
      const T = tan[i]; N.crossVectors(T, Math.abs(T.y) > 0.95 ? _e.set(1, 0, 0) : UP).normalize(); B.crossVectors(N, T).normalize();
      const a = (j / R) * Math.PI * 2 + s * 0.32; const r = width * (0.5 + 0.08 * Math.sin(s * 0.7 + j));
      o.copy(N).multiplyScalar(Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
      sd.copy(N).multiplyScalar(-Math.sin(a)).addScaledVector(B, Math.cos(a)).multiplyScalar(0.16);
      const p = pts[i]; pos.push(p.x + o.x + sd.x, p.y + o.y + sd.y, p.z + o.z + sd.z, p.x + o.x - sd.x, p.y + o.y - sd.y, p.z + o.z - sd.z);
      if (i < n - 1) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function laneVisual(kit, pts, tan, width, color) {
  const g = kit.group(); g.name = 'ribbons';
  const m = kit.mat(color, { transparent: true, opacity: 0.42, emissive: color, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  const rb = kit.mesh(ribbonGeo(pts, tan, width), m); rb.userData.passable = 'wind stream'; rb.castShadow = false; rb.receiveShadow = false; g.add(rb);
  // Fit each arch separately. A single hoop projects to several layers
  // when tilted and a vertical collision column can bridge its opening.
  for (const i of [0, pts.length - 1]) {
    const rim = kit.group(); rim.position.copy(pts[i]); rim.lookAt(_v.copy(pts[i]).add(tan[i]));
    for (const roll of [0, Math.PI]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(width + 1, 0.06, 8, 12, Math.PI), kit.mat(0xc87a3a));
      arc.rotation.z = roll; rim.add(arc);
    }
    g.add(rim);
  }
  return g;
}
const propsOf = (part) => ({ L: Math.max(2, num(part, 'length', 16)), bend: (num(part, 'bend', 0) * Math.PI) / 180, rise: num(part, 'rise', 0), width: Math.max(0.6, num(part, 'width', 1.6)) });

// ============================================================ WIND LANE
const STREAKS = 18;
class WindLane extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.isWindLane = true; this.pl = []; this.tl = []; this.pw = []; this.tw = []; this.vaneK = null; this.block = -1; this.blockT = 0;
    this.color = COLORS[str(part, 'color', 'sky')] || COLORS.sky; this.streaks = []; this.sOff = 0; this.on = true; this.inside = false; this.rev = false;
    this.rebuild(0, true);
    const sm = ctx.kit.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1, transparent: true, opacity: 0.85 });
    const sg = new THREE.Group(); sg.name = 'streaks'; sg.userData.passable = 'wind streaks'; this.object3D.add(sg);
    for (let i = 0; i < STREAKS; i++) { const m = new THREE.Mesh(this._streakGeo(), sm); m.castShadow = false; m.frustumCulled = false; sg.add(m); this.streaks.push({ m, u: i / STREAKS, j: i % 3 }); }
    skyState(ctx).lanes.add(this);
  }
  _streakGeo() { if (!WindLane.SG) { WindLane.SG = new THREE.BoxGeometry(0.07, 0.07, 1.2); WindLane.SG.userData.shared = true; } return WindLane.SG; }
  rebuild(vk, first) {
    const P = propsOf(this.part); const vb = (num(this.part, 'vaneBend', 60) * Math.PI) / 180;
    this.L = P.L; this.width = P.width; lanePath(P.L, P.bend + vk * vb, P.rise, this.pl, this.tl);
    this.cum = [0]; for (let i = 1; i < this.pl.length; i++) this.cum.push(this.cum[i - 1] + this.pl[i].distanceTo(this.pl[i - 1])); this.len = this.cum[this.cum.length - 1];
    this.pw = this.pl.map((p) => this.world(p.x, p.y, p.z)); this.tw = this.tl.map((t) => { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return new THREE.Vector3(t.x * c + t.z * s, t.y, -t.x * s + t.z * c); });
    const mid = this.pw[this.pw.length >> 1]; this.ctr = mid.clone(); this.bound = 0; for (const p of this.pw) this.bound = Math.max(this.bound, p.distanceTo(mid)); this.bound += this.width + 1;
    if (!first) { // swap the ribbon mesh (only when a vane turns)
      const old = this.object3D.getObjectByName('ribbons'); if (old) { old.parent.remove(old); old.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); }
      // Re-fit only the two copper hoops when the vane moves the outlet.
      // Fit in part coordinates before parenting to the posed object.
      const fresh = laneVisual(this.ctx.kit, this.pl, this.tl, this.width, this.color);
      const descs = fitSolids(fresh);
      for (const c of [...this.colliders]) this.removeCollider(c);
      this.colliderDescs = descs;
      for (const d of descs) this.addCollider(d);
      this.object3D.add(fresh);
      this.burst('sparkle', this.pw[0].clone(), { count: 10, color: this.color });
    }
    this.vaneK = vk;
  }
  // closest point on the (world) polyline: returns dist, fills _q (point) _t (tangent), sets this._ci
  closest(p) {
    let best = Infinity, bi = 0, bk = 0; const pw = this.pw;
    for (let i = 0; i < pw.length - 1; i++) {
      const a = pw[i], b = pw[i + 1]; _v.subVectors(b, a); const l2 = _v.lengthSq() || 1; let k = ((p.x - a.x) * _v.x + (p.y - a.y) * _v.y + (p.z - a.z) * _v.z) / l2; k = Math.max(0, Math.min(1, k));
      const dx = a.x + _v.x * k - p.x, dy = a.y + _v.y * k - p.y, dz = a.z + _v.z * k - p.z; const d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; bi = i; bk = k; }
    }
    _q.copy(pw[bi]).lerp(pw[bi + 1], bk); _t.copy(this.tw[bi]).lerp(this.tw[bi + 1], bk).normalize(); this._ci = bi + bk; return Math.sqrt(best);
  }
  speedNow(ctx) {
    let sp = num(this.part, 'speed', 12);
    if (bool(this.part, 'weather', true)) { const w = levelWind(ctx); const t = this.tw[this.tw.length >> 1]; sp += (w.x * t.x + w.z * t.z) * (this.rev ? -1 : 1) * num(this.part, 'weatherGain', 0.6); }
    if (skyState(ctx).tailwindT > 0) sp *= 1.35;
    return Math.max(2, sp);
  }
  // is position index ci downstream of a block (no carry)?
  blocked(ci) { if (this.block < 0) return false; return this.rev ? ci <= this.block : ci >= this.block; }
  step(dt, ctx) {
    const S = skyState(ctx);
    const vch = str(this.part, 'vaneChannel', ''); const vk = vch ? (S.vanes.get(vch) ?? 0) : 0; if (vk !== this.vaneK) this.rebuild(vk);
    const pch = str(this.part, 'powerChannel', ''); this.on = pch ? sig(ctx, pch) !== bool(this.part, 'invert', false) : true;
    const rch = str(this.part, 'reverseChannel', ''); const rev = (rch ? sig(ctx, rch) : false) !== bool(this.part, 'reversed', false);
    if (rev !== this.rev) { this.rev = rev; if (this.t > 0.2) { this.sfx('whoosh', { pitch: 0.6 }); this.burst('sparkle', this.pw[rev ? this.pw.length - 1 : 0].clone(), { count: 8, color: 0xfff36a }); } }
    // sails crossing the lane
    if ((this.blockT -= dt) <= 0) { this.blockT = 0.2; this.block = -1;
      if (S.sails.size) { const n = this.pw.length; for (let k = 0; k < n; k++) { const i = this.rev ? n - 1 - k : k; let hit = false; for (const s of S.sails) if (s.blocks?.(this.pw[i], this.width)) { hit = true; break; } if (hit) { this.block = i; break; } } } }
    const sp = this.on ? this.speedNow(ctx) : 0; const dir = this.rev ? -1 : 1;
    this._animate(dt, sp, dir);
    if (!this.on) { this.inside = false; return; }
    const p = ctx.player; const W = this.width;
    if (p && !p.dead) {
      const e = p.mounted;
      if (!e) {
        _w.set(p.pos.x, p.pos.y + 0.8, p.pos.z);
        if (_w.distanceTo(this.ctr) < this.bound && this.closest(_w) < W && !this.blocked(this._ci)) {
          const glide = p.state === 'glide' ? 1.25 : 1; const v = sp * glide * dir;
          _v.copy(_t).multiplyScalar(v); _e.subVectors(_q, _w); _e.addScaledVector(_t, -_e.dot(_t)).multiplyScalar(5); // pull toward the centre line (sideways only)
          const vy = _v.y + _e.y;
          p.addExternalVelocity?.(_w.set(_v.x + _e.x, vy > 0 ? vy + 0.6 : 0.6, _v.z + _e.z));
          if (vy < 0 && p.vel) p.vel.y = Math.max(p.vel.y, vy - 0.5);
          if (!this.inside) { this.inside = true; this.sfx('whoosh', { pitch: 1.2 }); this.burst('poof', p.pos.clone(), { count: 5, color: 0xffffff }); try { ctx.events?.emit('cloudLane', { lane: this, on: true }); } catch (er) {} }
          if (Math.random() < dt * 8) this.burst('sparkle', _w.set(p.pos.x, p.pos.y + 0.6, p.pos.z), { count: 1, color: this.color });
          this._lastCi = this._ci;
        } else if (this.inside) {
          this.inside = false; const n = this.pw.length; const end = dir > 0 ? this._lastCi > n - 2.6 : this._lastCi < 1.6;
          if (end && bool(this.part, 'fling', true)) { const i = dir > 0 ? n - 1 : 0; const T = this.tw[i]; p.launch?.(_w.set(T.x * sp * dir * 0.55, Math.max(3.5, T.y * sp * dir + 3), T.z * sp * dir * 0.55), { lockMs: 160 }); this.burst('poof', p.pos.clone(), { count: 8, color: 0xffffff }); }
        }
      } else if ((e.isCraft || e.isMount) && e.pos) {
        if (e.pos.distanceTo(this.ctr) < this.bound && this.closest(_w.set(e.pos.x, e.pos.y + 0.5, e.pos.z)) < W + 0.8 && !this.blocked(this._ci)) {
          const k = sp * dir * 0.85 * dt; e.pos.x += _t.x * k; e.pos.z += _t.z * k; e.pos.y += (_t.y * sp * dir * 0.85 + (_q.y - _w.y) * 3) * dt;
          if (e.body?.vel && e.body.vel.y < 0) e.body.vel.y *= 0.5;
          if (!this.inside) { this.inside = true; this.sfx('whoosh', { pitch: 0.9 }); }
        } else this.inside = false;
      }
    }
    // light props, airships and wind-borne foes
    if ((this._scanT = (this._scanT ?? 0) - dt) <= 0) { this._scanT = 0.3; this._near = ctx.world?.entitiesInRadius?.(this.ctr, this.bound, (x) => (x.isProp && (x.mass ?? 1) <= 2) || x.windborne || x.isGalleon) || []; }
    for (const x of this._near || []) {
      if (x.alive === false || x.carriedBy || x.dead) continue;
      if (this.closest(_w.set(x.pos.x, x.pos.y + 0.3, x.pos.z)) > W + (x.isGalleon ? 3 : 0.3) || this.blocked(this._ci)) continue;
      if (x.isGalleon) { x.windPush?.(_t, sp * dir * 0.45, dt); continue; }
      const b = x.body; if (!b?.vel) continue; const k = Math.min(1, dt * 4);
      b.vel.x += (_t.x * sp * dir - b.vel.x) * k; b.vel.z += (_t.z * sp * dir - b.vel.z) * k; b.vel.y += (_t.y * sp * dir + (_q.y - _w.y) * 4 + 1 - b.vel.y) * k; if (b.grounded) b.grounded = false;
      x.wake?.();
    }
  }
  _animate(dt, sp, dir) {
    const sg = this.object3D.getObjectByName('streaks'); if (!sg) return; const len = this.len || 1; this.sOff = (this.sOff + (sp * dir * dt) / len + 1) % 1;
    const pl = this.pl, n = pl.length;
    for (const s of this.streaks) {
      let u = (s.u + this.sOff) % 1; const f = u * (n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i;
      const ci = i + k; const vis = this.on && !this.blocked(ci); s.m.visible = vis; if (!vis) continue;
      _v.copy(pl[i]).lerp(pl[i + 1], k); const T = _t.copy(this.tl[i]).lerp(this.tl[i + 1], k).normalize();
      const a = s.j * 2.1 + u * len * 0.32; _e.crossVectors(T, Math.abs(T.y) > 0.95 ? _w.set(1, 0, 0) : UP).normalize(); _w.crossVectors(_e, T);
      const r = this.width * 0.5; s.m.position.set(_v.x + (_e.x * Math.cos(a) + _w.x * Math.sin(a)) * r, _v.y + (_e.y * Math.cos(a) + _w.y * Math.sin(a)) * r, _v.z + (_e.z * Math.cos(a) + _w.z * Math.sin(a)) * r);
      s.m.lookAt(_w.copy(s.m.position).add(T)); s.m.scale.z = 0.6 + Math.min(1.6, sp / 12);
    }
  }
  dispose() { try { skyState(this.ctx).lanes.delete(this); } catch (e) {} }
}
export const windLane = mech('cloud_wind_lane', 'Wind Lane', 'WIND LANES: a ribbon current in the air. Step (or glide, fly, sail) into it and it carries you along at speed; also carries light props and airships. Bend it with Wind Vanes (vane channel), block it with Storm Sails, reverse it with a channel (Spark Coil)', [3.2, 3.2, 16],
  { tags: ['wind', 'lane', 'current', 'rail', 'conveyor', 'signature', 'air', 'transport'], tier: 0,
    props: { length: NUM('Length (m)', 16, 3, 70, 1), bend: NUM('Bend (deg, + = right)', 0, -270, 270, 5), rise: NUM('Rise (m)', 0, -30, 30, 0.5), width: NUM('Radius (m)', 1.6, 0.6, 5, 0.1), speed: NUM('Speed (m/s)', 12, 2, 40, 1),
      vaneChannel: { type: 'channel', label: 'Wind Vane channel (empty = none)', default: '' }, vaneBend: NUM('Bend per vane notch (deg)', 60, 0, 180, 5),
      reverseChannel: { type: 'channel', label: 'Reverse when channel on', default: '' }, reversed: BOOL('Flows backwards', false), powerChannel: { type: 'channel', label: 'Only blows while channel on', default: '' }, invert: BOOL('Invert power channel', false),
      weather: BOOL('Rides the level wind', true), fling: BOOL('Flings you out of the end', true), weatherGain: NUM('Level wind gain', 0.6, 0, 3, 0.1), color: SEL('Colour', ['sky', 'gold', 'cadet', 'storm'], 'sky') } },
  (part, kit) => { const P = propsOf(part); const pl = [], tl = []; lanePath(P.L, P.bend, P.rise, pl, tl); const g = kit.group(); g.userData.fitSolids = 'replace'; g.add(laneVisual(kit, pl, tl, P.width, COLORS[part?.props?.color] || COLORS.sky));
    const F = CK(kit); const arrow = coneC(kit, 0.3, 0.6, F.g('glow', 0.8), 6); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0, 0.6); arrow.userData.passable = 'wind direction light'; arrow.castShadow = false; g.add(arrow); return g; },
  undefined, WindLane);

// ============================================================ WIND VANE (bends lanes on its channel: left / straight / right)
class WindVane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.idx = Math.round(num(part, 'start', 0)); this.vane = this.object3D.getObjectByName('vane'); this.ang = this.idx * 0.9; this.talkRange = 2.2; this.bubbleY = 3.2; this.cd = 0; this.isWindVane = true; this.hittable = true; this.publish(); }
  publish() { const ch = str(this.part, 'channel', 'A'); skyState(this.ctx).vanes.set(ch, this.idx); }
  get prompt() { return 'Turn the vane'; }
  interact() { this.turn(); }
  onHit() { if (this.cd <= 0) this.turn(); }
  turn() {
    if (this.cd > 0) return; this.cd = 0.35; const n = bool(this.part, 'twoWay', false) ? [-1, 1] : [-1, 0, 1];
    const i = n.indexOf(this.idx); this.idx = n[(i + 1) % n.length]; this.publish(); this.sfx('switch', { pitch: 1.2 }); this.burst('sparkle', this.world(0, 2.6, 0), { count: 10, color: 0xc87a3a });
    toast(this.ctx, ['Vane: lanes bend LEFT', 'Vane: lanes run STRAIGHT', 'Vane: lanes bend RIGHT'][this.idx + 1]);
  }
  step(dt, ctx) { if (this.cd > 0) this.cd -= dt; linkInteract(this, ctx, dt, 'E: turn vane'); const tgt = -this.idx * 0.9; this.ang += (tgt - this.ang) * Math.min(1, dt * 6); if (this.vane) this.vane.rotation.y = this.ang + Math.sin(this.t * 3) * 0.04; }
  dispose() { unlinkInteract(this); }
}
export const windVane = mech('cloud_wind_vane', 'Copper Wind Vane', 'Copper vane on a post: press Action (or strike it) to swing it left / straight / right. Every Wind Lane with the same Vane channel bends to match', [1.2, 3, 1.2],
  { tags: ['wind', 'vane', 'switch', 'lever', 'puzzle', 'lane'], props: { channel: CH, start: NUM('Start notch (-1 left, 0, 1 right)', 0, -1, 1, 1), twoWay: BOOL('Only left / right', false) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); g.add(F.panel(1, 0.3, 1, 'storm', 0.08)); const post = kit.cyl(0.07, 0.09, 2.2, F.m('copperDark'), 8); post.position.y = 0.3; g.add(post);
    const ball0 = ball(kit, 0.14, F.m('gold')); ball0.position.y = 2.5; g.add(ball0); const v = vaneArrow(kit, 1.5); v.position.y = 2.65; g.add(v);
    for (const [x, z, l] of [[0, 0.45, 'N'], [0.45, 0, 'E']]) { const m = kit.box(0.1, 0.1, 0.1, F.m('cadet')); m.position.set(x, 2.2, z); g.add(m); } return g; },
  () => [cyl(0.5, 0.3), cyl(0.12, 2.5)], WindVane);

// ============================================================ STORM SAIL (deployable sail wall: blocks lanes, burns from flares)
class StormSail extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 1; this.burnT = 0; this.sailO = this.object3D.getObjectByName('sailcloth'); this.talkRange = 2.4; this.bubbleY = 3; this.manual = null; this.hittable = true; skyState(ctx).sails.add(this); this.isSail = true; }
  get deployed() { return this.k > 0.6 && this.burnT <= 0; }
  get prompt() { return 'Reef / raise sail'; }
  interact() { if (!bool(this.part, 'manual', true)) return; this.manual = !(this.manual ?? this.want); this.sfx('whoosh', { pitch: 0.8 }); }
  blocks(p, r = 0) { if (!this.deployed) return false; const w = num(this.part, 'width', 4); const l = this._loc || (this._loc = new THREE.Vector3()); const s = this.scale; const c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw); const dx = p.x - this.pos.x, dz = p.z - this.pos.z; l.set(dx * c + dz * sn, p.y - this.pos.y, -dx * sn + dz * c); return Math.abs(l.x) < w / 2 + r * 0.3 && Math.abs(l.z) < 0.6 + r * 0.5 && l.y > 0.3 - r && l.y < num(this.part, 'height', 4) + r; }
  onHit(hit) { if (hit?.kind === 'fire' || hit?.element === 'fire') this.ignite(); }
  ignite() { if (this.burnT > 0 || this.k < 0.3) return; this.burnT = num(this.part, 'regrow', 8); this.sfx('fire'); this.burst('fire', this.world(0, 2, 0), { count: 20 }); toast(this.ctx, 'The sail burns away!'); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); this.want = ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : true;
    const want = this.manual ?? this.want; if (ch && this._lastSig !== this.want) { this.manual = null; this._lastSig = this.want; }
    if (this.burnT > 0) { this.burnT -= dt; if (Math.random() < dt * 12) this.burst('smoke', this.world((Math.random() - 0.5) * 3, 1 + Math.random() * 2, 0), { count: 1 }); }
    this.k += ((want && this.burnT <= 0 ? 1 : 0) - this.k) * Math.min(1, dt * 4);
    if (this.sailO) { this.sailO.scale.y = Math.max(0.05, this.k); this.sailO.visible = this.k > 0.06 && this.burnT <= 0; this.sailO.position.z = Math.sin(this.t * 2) * 0.03; }
    this.setColEnabled(2, this.deployed);
    if (bool(this.part, 'manual', true)) linkInteract(this, ctx, dt, this.deployed ? 'E: reef sail' : 'E: raise sail');
  }
  dispose() { unlinkInteract(this); try { skyState(this.ctx).sails.delete(this); } catch (e) {} }
}
export const stormSail = mech('cloud_storm_sail', 'Storm Sail', 'A canvas sail on a copper frame. Raised, it is a wall that BLOCKS any Wind Lane crossing it; reefed (E, or its channel), the wind flows again. Flare shots burn it away for a while', [4.4, 4.4, 0.8],
  { tags: ['sail', 'wall', 'block', 'wind', 'lane', 'door', 'puzzle'], props: { width: NUM('Width (m)', 4, 2, 4, 0.5), height: NUM('Height (m)', 4, 2, 4, 0.5), channel: CH0, invert: BOOL('Raised when channel OFF', false), manual: BOOL('E toggles it', true), regrow: NUM('Re-rigged after burning (s)', 8, 1, 60, 1) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.09, 0.11, 4.3, F.m('copper'), 8); p.position.x = sx * 2.1; g.add(p); const cap = ball(kit, 0.14, F.m('gold')); cap.position.set(sx * 2.1, 4.35, 0); g.add(cap); }
    const top = cylC(kit, 0.06, 0.06, 4.2, F.m('woodDark'), 6); top.rotation.z = Math.PI / 2; top.position.y = 4.1; g.add(top);
    const s = kit.group(); s.name = 'sailcloth'; s.position.y = 4.05; g.add(s); const sc = sail(kit, 3.9, 3.8, 'canvas', 'cadet'); sc.rotation.x = Math.PI; s.add(sc); // hangs from the yard (scales from the top)
    return g; },
  () => [cyl(0.15, 4.3, [-2.1, 0, 0]), cyl(0.15, 4.3, [2.1, 0, 0]), box(4, 3.8, 0.3, [0, 0.25, 0])], StormSail);

// ============================================================ UPDRAFT COLUMN
class Updraft extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spin = this.object3D.getObjectByName('spiral'); this.puffs = []; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); const on = ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : (num(this.part, 'period', 0) > 0 ? (this.t % num(this.part, 'period', 0)) < num(this.part, 'period', 0) * 0.6 : true);
    const H = num(this.part, 'height', 10), R = num(this.part, 'radius', 1.6), S = num(this.part, 'strength', 11) * (skyState(ctx).tailwindT > 0 ? 1.2 : 1);
    if (this.spin) { this.spin.visible = on; this.spin.rotation.y += dt * 3; }
    if (!on) return;
    const p = ctx.player; if (p && !p.dead) {
      const e = p.mounted;
      const tgt = e && (e.isCraft || e.isMount) ? e : (e ? null : p);
      if (tgt) { const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z, dy = tgt.pos.y - this.pos.y;
        if (dx * dx + dz * dz < R * R && dy > -0.5 && dy < H) { const k = dy > H - 1.5 ? (H - dy) / 1.5 : 1;
          if (tgt === p) p.addExternalVelocity?.(_v.set(0, S * (p.state === 'glide' ? 1.15 : 1) * Math.max(0.2, k), 0)); else { tgt.pos.y += S * 0.6 * k * dt; if (tgt.body?.vel && tgt.body.vel.y < 0) tgt.body.vel.y *= 0.4; } } }
    }
    if ((this._scanT = (this._scanT ?? 0) - dt) <= 0) { this._scanT = 0.3; this._near = ctx.world?.entitiesInRadius?.(this.world(0, H / 2, 0), H / 2 + R, (x) => x.isProp && (x.mass ?? 1) <= 2) || []; }
    for (const x of this._near || []) { if (x.alive === false || x.carriedBy) continue; const dx = x.pos.x - this.pos.x, dz = x.pos.z - this.pos.z, dy = x.pos.y - this.pos.y; if (dx * dx + dz * dz < R * R && dy > -0.5 && dy < H) { x.body.vel.y += (S * 0.8 - x.body.vel.y) * Math.min(1, dt * 3); x.body.grounded = false; x.wake?.(); } }
    if (Math.random() < dt * 6) this.burst('poof', this.world((Math.random() - 0.5) * R, Math.random() * H * 0.5, (Math.random() - 0.5) * R), { count: 1, color: 0xffffff, speed: 2 });
  }
}
export const updraft = mech('cloud_updraft', 'Updraft Column', 'A spiralling column of rising air from a vent puff: lifts you (and gliders, light props, craft) up to its height. Pulse it with a channel or a period', [3.4, 10, 3.4],
  { tags: ['wind', 'updraft', 'lift', 'fan', 'air', 'jump'], props: { height: NUM('Height (m)', 10, 2, 40, 0.5), radius: NUM('Radius (m)', 1.6, 0.6, 5, 0.1), strength: NUM('Lift (m/s)', 11, 3, 30, 0.5), channel: CH0, invert: BOOL('Invert channel', false), period: NUM('Pulse period (s, 0 = steady)', 0, 0, 20, 0.5) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const H = num(part, 'height', 10), R = num(part, 'radius', 1.6);
    const ring = puff(kit, R * 2.2, 0.7, R * 2.2); g.add(ring); const vent = kit.cyl(R * 0.55, R * 0.7, 0.5, F.m('copper'), 14); g.add(vent); const grate = kit.cyl(R * 0.5, R * 0.5, 0.06, F.m('iron'), 14); grate.position.y = 0.5; g.add(grate);
    const sp = kit.group(); sp.name = 'spiral'; g.add(sp); const m = kit.mat(0xdff6ff, { transparent: true, opacity: 0.35, emissive: 0x9fe8ff, emissiveIntensity: 0.4 });
    const n = Math.max(3, Math.round(H / 2)); for (let i = 0; i < n; i++) { const t = torusC(kit, R * (0.75 + 0.1 * (i % 2)), 0.05, m, undefined, 16, Math.PI * 1.3); t.rotation.set(Math.PI / 2, 0, i * 1.4); t.position.y = 0.8 + (i * (H - 1)) / n; t.castShadow = false; sp.add(t); } return g; },
  (part) => [cyl(num(part, 'radius', 1.6) * 0.7, 0.5)], Updraft);

// ============================================================ GUST BELLOWS (periodic blast along +Z)
class GustBellows extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = num(part, 'delay', 0); this.blowT = 0; this.bel = this.object3D.getObjectByName('bellows'); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); const per = num(this.part, 'period', 3); const on = ch ? sig(ctx, ch) : true;
    if (ch) { if (on && !this._prev) this.fire(); this._prev = on; } else if ((this.cd -= dt) <= 0) { this.cd = per; this.fire(); }
    if (this.bel) this.bel.scale.z = this.blowT > 0 ? 0.6 + (0.6 - this.blowT) * 0.6 : Math.min(1, (this.bel.scale.z || 1) + dt);
    if (this.blowT > 0) {
      this.blowT -= dt; const R = num(this.part, 'range', 12), F = num(this.part, 'force', 16);
      const p = ctx.player; const tgt = p && !p.dead ? (p.mounted ? ((p.mounted.isCraft || p.mounted.isMount) ? p.mounted : null) : p) : null;
      if (tgt) { const l = _v.set(tgt.pos.x - this.pos.x, tgt.pos.y - this.pos.y, tgt.pos.z - this.pos.z); const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); const lx = l.x * c + l.z * s, lz = -l.x * s + l.z * c;
        if (lz > 0 && lz < R && Math.abs(lx) < 1.6 && l.y > -1 && l.y < 3) { const f = Math.sin(this.yaw), fc = Math.cos(this.yaw); if (tgt === p) p.addExternalVelocity?.(_w.set(f * F, 3, fc * F)); else { tgt.pos.x += f * F * dt; tgt.pos.z += fc * F * dt; } } }
      for (const x of this._near || []) { if (x.alive === false || x.carriedBy || !x.body) continue; x.body.vel.x += Math.sin(this.yaw) * F * dt * 3; x.body.vel.z += Math.cos(this.yaw) * F * dt * 3; x.wake?.(); }
      for (const e of this._foes || []) if (e.body && !e.isBoss && !e.dead) { e.body.vel.x += Math.sin(this.yaw) * F * dt * 2; e.body.vel.z += Math.cos(this.yaw) * F * dt * 2; }
    }
  }
  fire() {
    this.blowT = 0.6; this.sfx('whoosh', { pitch: 0.5 }); const R = num(this.part, 'range', 12);
    for (let i = 1; i < 5; i++) this.burst('poof', this.world(0, 1, (i * R) / 5), { count: 3, color: 0xffffff, speed: 4 });
    const c = this.world(0, 1, R / 2); this._near = this.ctx.world?.entitiesInRadius?.(c, R / 2 + 1, (x) => x.isProp) || []; this._foes = this.ctx.world?.entitiesInRadius?.(c, R / 2 + 1, (x) => x.isEnemy) || [];
  }
}
export const gustBellows = mech('cloud_gust_bellows', 'Gust Bellows', 'Big copper-and-leather bellows: every few seconds (or on a channel pulse) it blasts a gust down +Z that shoves you, props and foes', [2, 2, 2.4],
  { tags: ['wind', 'fan', 'push', 'gust', 'hazard', 'launcher'], props: { period: NUM('Period (s)', 3, 0.5, 20, 0.5), delay: NUM('First delay (s)', 0, 0, 20, 0.5), range: NUM('Range (m)', 12, 3, 40, 1), force: NUM('Force (m/s)', 16, 2, 40, 1), channel: CH0 } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); g.add(F.panel(1.6, 0.4, 2, 'woodDark', 0.06)); const b = kit.group(); b.name = 'bellows'; b.position.set(0, 1.0, -0.6); g.add(b);
    for (let i = 0; i < 4; i++) { const r = kit.box(1.4 - i * 0.05, 1.0 - i * 0.05, 0.25, F.m(i % 2 ? 'woodLight' : 'copperDark')); r.position.set(0, -0.5, i * 0.28); b.add(r); }
    const noz = coneC(kit, 0.4, 0.9, F.m('copper'), 10); noz.rotation.x = -Math.PI / 2; noz.position.set(0, 1.0, 0.9); g.add(noz); const mouth = cylC(kit, 0.18, 0.18, 0.1, F.m('iron'), 10); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 1.0, 1.36); g.add(mouth); return g; },
  () => [box(1.6, 0.4, 2), box(1.36, 1.1, 1.05, [0, 0.4, -0.2]), box(0.66, 0.55, 0.9, [0, 1.5, 0.17])], GustBellows);

// ============================================================ WEATHERCOCK STATION (turns the level wind)
class Weathercock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.dir = num(part, 'dir', 0); this.cock = this.object3D.getObjectByName('cock'); this.talkRange = 2.6; this.bubbleY = 4.4; this.hittable = true; this.cd = 0; this._applied = false; }
  get prompt() { return 'Turn the weathercock'; }
  interact() { this.turnBy(num(this.part, 'step', 90)); }
  onHit() { if (this.cd <= 0) this.turnBy(num(this.part, 'step', 90)); }
  turnBy(d) { this.cd = 0.4; this.dir = (this.dir + d + 360) % 360; this.apply(); this.sfx('switch', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 4, 0), { count: 14, color: 0xf2c14e }); toast(this.ctx, 'The wind now blows ' + ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(this.dir / 45) % 8] + '!'); }
  apply() { const W = this.ctx.weather; if (!W?.set) return; try { const kind = W.kind === 'clear' ? 'wind' : W.kind; W.set(kind, { windDir: this.dir, windSpeed: num(this.part, 'speed', 8), intensity: W.intensity ?? 1 }); } catch (e) {} }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (!this._applied && this.t > 0.1) { this._applied = true; if (bool(this.part, 'applyOnStart', true)) this.apply(); }
    const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on && !this._prev) this.turnBy(num(this.part, 'step', 90)); this._prev = on; }
    if (this.cock) { const tgt = (this.dir * Math.PI) / 180 - this.yaw; let d = tgt - this.cock.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.cock.rotation.y += d * Math.min(1, dt * 4) + Math.sin(this.t * 2.3) * 0.002; }
    linkInteract(this, ctx, dt, 'E: turn the wind');
  }
  dispose() { unlinkInteract(this); }
}
export const weathercock = mech('cloud_weathercock', 'Weathercock Station', 'Academy weather tower with a giant copper rooster: press Action (or strike / pulse it) to turn the LEVEL WIND by 90 deg. Gliders drift with it and Wind Lanes set to "ride the level wind" speed up or slow down', [2.4, 5, 2.4],
  { tags: ['wind', 'weather', 'switch', 'tower', 'puzzle', 'lane'], tier: 1, props: { dir: NUM('Wind toward (deg, 0 = +Z)', 0, 0, 359, 15), step: NUM('Turn step (deg)', 90, 15, 180, 15), speed: NUM('Wind speed (m/s)', 8, 0, 30, 1), applyOnStart: BOOL('Set the wind at start', true), channel: CH0 } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); const base = kit.cyl(1.1, 1.2, 0.5, F.m('rock'), 10); g.add(base); const tw = kit.cyl(0.6, 0.85, 2.6, F.m('canvas'), 10); tw.position.y = 0.5; g.add(tw);
    const band = kit.cyl(0.62, 0.62, 0.2, F.m('cadet'), 10); band.position.y = 2.2; g.add(band); const roof = kit.cone(0.95, 0.9, F.m('navy'), 10); roof.position.y = 3.1; g.add(roof); const pole = kit.cyl(0.04, 0.05, 0.9, F.m('copper'), 6); pole.position.y = 3.9; g.add(pole);
    const cock = kit.group(); cock.name = 'cock'; cock.position.y = 4.5; g.add(cock); const bd = kit.blob(0.22, F.m('copper'), undefined, 0.6, 1, 1.4); bd.position.y = -0.1; cock.add(bd); const tail = coneC(kit, 0.25, 0.5, F.m('copper'), 5); tail.position.set(0, 0.25, -0.4); tail.rotation.x = -0.6; tail.scale.x = 0.3; cock.add(tail);
    const head = ball(kit, 0.12, F.m('copper')); head.position.set(0, 0.38, 0.3); cock.add(head); const comb = kit.box(0.04, 0.14, 0.14, F.m('cadet')); comb.position.set(0, 0.5, 0.3); cock.add(comb); const beak = coneC(kit, 0.04, 0.1, F.m('gold'), 4); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.38, 0.45); cock.add(beak);
    const arr = vaneArrow(kit, 1.2); arr.position.y = -0.3; arr.name = ''; cock.add(arr); const door = kit.box(0.5, 0.9, 0.05, F.m('woodDark')); door.position.set(0, 0.5, 0.82); g.add(door); return g; },
  () => [cyl(1.15, 0.5), cyl(0.8, 3.1)], Weathercock);

// ============================================================ SPARK COIL (lightning rod: struck -> channel on for a while)
class SparkCoil extends Mech {
  constructor(part, ctx) { super(part, ctx); this.charge = 0; this.hittable = true; this.coil = this.object3D.getObjectByName('coil'); this.arc = this.object3D.getObjectByName('arc'); this.wasOn = false; }
  onHit(hit) { const k = hit?.kind; if (k === 'shock' || hit?.element === 'shock' || hit?.element === 'lightning' || hit?.kind === 'magic' || bool(this.part, 'anyHit', true)) this.zap(); }
  zap() { const ch = str(this.part, 'channel', 'A'); if (this.charge <= 0) { this.sfx('zap'); this.burst('shock', this.world(0, 2.6, 0), { count: 14, color: 0xfff36a }); } this.charge = num(this.part, 'time', 6); setSig(this.ctx, ch, !bool(this.part, 'invert', false)); }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', 'A');
    if (struckBy(this, ctx, 1.4, 1.8)) this.zap();
    if (this.charge > 0) { this.charge -= dt; if (this.charge <= 0 && !bool(this.part, 'latch', false)) { setSig(ctx, ch, bool(this.part, 'invert', false)); this.sfx('switch', { pitch: 0.6 }); } if (Math.random() < dt * 10) this.burst('shock', this.world((Math.random() - 0.5) * 0.4, 1 + Math.random() * 1.8, (Math.random() - 0.5) * 0.4), { count: 1, color: 0xfff36a }); }
    const on = this.charge > 0; if (this.arc) { this.arc.visible = on; this.arc.rotation.y += dt * 9; } if (this.coil) this.coil.rotation.y += dt * (on ? 6 : 0.4);
  }
}
export const sparkCoil = mech('cloud_spark_coil', 'Spark Coil', 'Copper lightning rod coil (Sparkwire): strike it, zap it with a Storm Bottle or lightning, and it powers its channel for a few seconds. Wire it to a Wind Lane\'s Reverse channel to flip the current!', [1.2, 3, 1.2],
  { tags: ['switch', 'lightning', 'electric', 'signal', 'button', 'timer', 'sparkwire'], props: { channel: CH, time: NUM('Powered for (s)', 6, 0.5, 60, 0.5), latch: BOOL('Stays on', false), invert: BOOL('Invert', false), anyHit: BOOL('Any hit charges it', true) } },
  (part, kit) => { const F = CK(kit); const g = kit.group(); g.add(F.panel(1.1, 0.35, 1.1, 'stormDark', 0.06)); const rod = kit.cyl(0.05, 0.07, 2.6, F.m('copper'), 8); rod.position.y = 0.35; g.add(rod);
    const coil = kit.group(); coil.name = 'coil'; g.add(coil); for (let i = 0; i < 7; i++) { const t = torusC(kit, 0.28 - i * 0.02, 0.045, F.m(i % 2 ? 'copper' : 'copperDark'), undefined, 14); t.rotation.x = Math.PI / 2; t.position.y = 0.7 + i * 0.22; coil.add(t); }
    const top = ball(kit, 0.18, F.m('gold')); top.position.y = 2.95; g.add(top); const arc = kit.group(); arc.name = 'arc'; arc.visible = false; arc.position.y = 2.2; g.add(arc); for (let i = 0; i < 3; i++) { const b = boltMesh(kit, 0.8); b.rotation.y = i * 2.1; b.position.x = 0.3; arc.add(b); } return g; },
  () => [box(1.1, 0.35, 1.1), cyl(0.3, 3)], SparkCoil);

export const LANES = [windLane, windVane, stormSail, updraft, gustBellows, weathercock, sparkCoil];

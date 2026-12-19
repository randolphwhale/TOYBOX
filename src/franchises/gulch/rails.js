// gulch rail network: rail pieces (scenery exposing railPaths), switch lever, bumper, and the rideable Minecart / Handcar.
// Rail pieces declare `railPaths(part) -> [{pts:[[x,y,z]...], branch?}]` in local space. Carts (and the Minecart Bandit)
// build a per-ctx RailNet lazily from ctx.entities, then roll along polylines and hop to any rail end within 0.8 m.
import { consumePress, hintOnce } from '../../play/Input.js';
import * as THREE from 'three';
import { rand } from '../../parts/enemies_base.js';
import { box, ramp, cyl, sensorCyl } from '../../collision/shapes.js';
import { Mech, num, str, chan, toWorld, V3, chanColor, sfx, burst } from '../../parts/mech_util.js';
import { C, G, at, rod, wagonWheel, barrel, bulb, cylX, ballC, cog } from './models.js';

const RAIL_Y = 0.18; // rail top above the piece origin
const GAUGE = 0.62; // half distance between the two rails
const chProp = { type: 'channel', label: 'Channel', default: 'A' };

// ------------------------------------------------------------------ path builders (local)
const straightPts = (L, y0 = 0, y1 = 0) => { const n = Math.max(2, Math.ceil(L / 2) + 1); const out = []; for (let i = 0; i < n; i++) { const t = i / (n - 1); out.push([0, RAIL_Y + y0 + (y1 - y0) * t, -L / 2 + L * t]); } return out; };
// quarter curve from (x0,z0) heading +Z, turning toward +X (sx=1) or -X (sx=-1)
const curvePts = (R, sx = 1, x0 = 0, z0 = 0, deg = 90) => { const out = []; const n = 12; const A = (deg * Math.PI) / 180; for (let i = 0; i <= n; i++) { const a = (i / n) * A; out.push([x0 + sx * (R - R * Math.cos(a)), RAIL_Y, z0 + R * Math.sin(a)]); } return out; };

// visual: sleepers + two rails along a local polyline
function railTrack(kit, pts, opts = {}) {
  const g = kit.group(); const P = pts.map((p) => V3(p[0], p[1], p[2]));
  const sleeperM = kit.mat(opts.sleeper ?? C.woodDark), railM = kit.mat(opts.rail ?? C.steel);
  let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1]; const d = V3().subVectors(b, a); const len = d.length(); if (len < 1e-4) continue;
    const yaw = Math.atan2(d.x, d.z); const side = V3(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const s of [-1, 1]) { const a2 = a.clone().addScaledVector(side, s * GAUGE), b2 = b.clone().addScaledVector(side, s * GAUGE); const r = rod(kit, a2, b2, 0.05, railM, 6); r.position.y -= 0.02; g.add(r); }
    // sleepers every ~0.7 m
    for (let t = (0.35 - acc % 0.7 + 0.7) % 0.7; t < len; t += 0.7) {
      const p = a.clone().lerp(b, t / len); const sl = kit.box(1.7, 0.09, 0.32, sleeperM); sl.position.set(p.x, p.y - RAIL_Y + 0.02, p.z); sl.rotation.y = yaw; sl.rotation.x = -Math.atan2(d.y, Math.hypot(d.x, d.z)); g.add(sl);
    }
    acc += len;
  }
  return g;
}
const railLen = (part) => Math.max(2, Math.min(32, num(part, 'length', 8)));
const curveR = (part) => Math.max(3, Math.min(16, num(part, 'radius', 6)));
const turnSx = (part) => (str(part, 'turn', 'left', ['left', 'right']) === 'left' ? 1 : -1);
const lenProp = { type: 'number', label: 'Length (m)', default: 8, min: 2, max: 32, step: 1 };
const railDef = (o) => ({ category: 'land', scaleMode: 'none', tier: 0, ...o, tags: ['rail', 'minecart', 'track', ...(o.tags || [])] });

export const railStraight = railDef({
  id: 'gulch_rail_straight', label: 'Rail Straight', description: 'Minecart track. Line rail ends up (within ~0.8 m) and carts roll from piece to piece', size: [2, 0.3, 8],
  props: { length: lenProp },
  railPaths: (part) => [{ pts: straightPts(railLen(part)) }],
  buildMesh: (part, kit) => railTrack(kit, straightPts(railLen(part))),
});
export const railCurve = railDef({
  id: 'gulch_rail_curve', label: 'Rail Curve', description: 'Quarter-circle minecart track (starts heading +Z at the back edge)', size: [6, 0.3, 6],
  props: { radius: { type: 'number', label: 'Radius', default: 6, min: 3, max: 16, step: 1 }, turn: { type: 'select', label: 'Turn', options: ['left', 'right'], default: 'left' } },
  railPaths: (part) => { const R = curveR(part), sx = turnSx(part); return [{ pts: curvePts(R, sx, -sx * R / 2, -R / 2) }]; },
  buildMesh: (part, kit) => { const R = curveR(part), sx = turnSx(part); return railTrack(kit, curvePts(R, sx, -sx * R / 2, -R / 2)); },
});
export const railSlope = railDef({
  id: 'gulch_rail_slope', label: 'Rail Slope', description: 'Track climbing 2 m over 8 m on a timber ramp; carts speed up going down', size: [2.2, 2.3, 8],
  props: { rise: { type: 'number', label: 'Rise', default: 2, min: 0.5, max: 6, step: 0.5 } },
  railPaths: (part) => [{ pts: straightPts(8, 0, num(part, 'rise', 2)) }],
  buildMesh: (part, kit) => {
    const H = num(part, 'rise', 2); const g = railTrack(kit, straightPts(8, 0, H));
    const w = kit.wedge(2.0, H, 8, C.sandDark); g.add(w);
    for (const z of [-2, 0, 2, 3.9]) { const h = (H * (z + 4)) / 8; if (h > 0.2) for (const sx of [-1, 1]) g.add(at(kit.box(0.14, h, 0.14, C.woodDark), sx * 1.02, 0, z)); }
    return g;
  },
  colliders: (part) => [ramp(2.0, num(part, 'rise', 2), 8)],
});
export const trestle = railDef({
  id: 'gulch_trestle_bridge', label: 'Trestle Bridge', description: 'Raised timber trestle carrying track (walkable deck)', size: [2.6, 4.3, 8],
  props: { height: { type: 'number', label: 'Height', default: 4, min: 1, max: 12, step: 0.5 }, length: lenProp },
  railPaths: (part) => { const H = num(part, 'height', 4); return [{ pts: straightPts(railLen(part), H, H) }]; },
  buildMesh: (part, kit) => {
    const H = num(part, 'height', 4), L = railLen(part); const g = railTrack(kit, straightPts(L, H, H));
    g.add(at(kit.box(2.4, 0.2, L, C.wood), 0, H - 0.2, 0));
    const n = Math.max(2, Math.round(L / 3) + 1);
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + 0.3 + ((L - 0.6) * i) / (n - 1);
      for (const sx of [-1, 1]) { const l = kit.box(0.2, H, 0.2, C.woodDark); l.rotation.z = sx * 0.12; g.add(at(l, sx * (1.0 + H * 0.06), 0, z)); l.rotation.z = -sx * 0.12; }
      for (let y = 1; y < H - 0.3; y += 1.6) { const xb = kit.box(2.6 + (H - y) * 0.12, 0.12, 0.12, C.wood); g.add(at(xb, 0, y, z)); const d = kit.box(0.1, 1.9, 0.1, C.wood); d.rotation.z = 0.9; g.add(at(d, 0, y, z)); }
    }
    g.userData.fitSolids = 'replace'; return g;
  },
  colliders: (part) => { const H = num(part, 'height', 4), L = railLen(part); return [box(2.4, 0.2, L, [0, H - 0.2, 0]), box(0.5, H - 0.2, 0.5, [0, 0, -L / 2 + 0.3]), box(0.5, H - 0.2, 0.5, [0, 0, L / 2 - 0.3])]; },
});
export const railSwitch = railDef({
  id: 'gulch_rail_switch', label: 'Rail Switch', description: 'Junction: straight (channel off) or curving branch (channel on). Flip it with a Switch Lever', size: [8, 0.4, 8], linkGroup: 'switch',
  props: { channel: chProp, turn: { type: 'select', label: 'Branch side', options: ['left', 'right'], default: 'left' } },
  railPaths: (part) => { const sx = turnSx(part); return [{ pts: straightPts(8), branch: 'main' }, { pts: curvePts(8, sx, 0, -4), branch: 'side' }]; },
  buildMesh: (part, kit) => {
    const sx = turnSx(part); const g = kit.group(); g.add(railTrack(kit, straightPts(8))); g.add(railTrack(kit, curvePts(8, sx, 0, -4)));
    const lamp = bulb(kit, 0.16, chanColor(chan(part))); g.add(at(lamp, -sx * 1.3, 0.9, -3.3)); g.add(at(kit.cyl(0.05, 0.05, 0.75, C.iron, 6), -sx * 1.3, 0, -3.3));
    return g;
  },
});
export const bumper = railDef({
  id: 'gulch_rail_bumper', label: 'Buffer Stop', description: 'End-of-track buffer: carts bounce back here', size: [2, 1.2, 1],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(at(kit.roundedBox(1.8, 0.9, 0.6, 0.1, C.woodDark), 0, 0, -0.2)); for (const sx of [-1, 1]) { const b = cylX(kit, 0.2, 0.3, C.red, 12); b.rotation.y = Math.PI / 2; g.add(at(b, sx * 0.6, 0.55, 0.2)); } g.add(at(kit.box(1.9, 0.12, 0.62, C.brass), 0, 0.9, -0.2)); return g; },
  colliders: () => [box(1.8, 0.9, 0.6, [0, 0, -0.2])],
});

// ------------------------------------------------------------------ network
const nets = new WeakMap();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Vector3();
export function railNet(ctx) {
  let net = nets.get(ctx);
  const now = ctx.time ?? 0;
  if (net && now >= net.t && net.rails.every((r) => r.ent.alive !== false)) return net;
  const rails = [];
  for (const e of ctx.entities || []) {
    const d = e.def || ctx.registry?.getDef?.(e.part?.type); if (!d || typeof d.railPaths !== 'function' || e.alive === false) continue;
    let paths = []; try { paths = d.railPaths(e.part) || []; } catch (err) { continue; }
    for (const p of paths) {
      const pts = p.pts.map((l) => toWorld(e, V3(l[0], l[1], l[2])));
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      rails.push({ ent: e, pts, cum, len: cum[cum.length - 1], branch: p.branch || null, ch: p.branch ? chan(e.part) : null });
    }
  }
  net = { rails, t: now }; nets.set(ctx, net); return net;
}
// position + unit tangent at distance s
export function railSample(r, s, outP, outT) {
  s = Math.max(0, Math.min(r.len, s)); const c = r.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++;
  const a = r.pts[i - 1], b = r.pts[i]; const seg = Math.max(1e-6, c[i] - c[i - 1]); const t = (s - c[i - 1]) / seg;
  outP.copy(a).lerp(b, t); if (outT) outT.subVectors(b, a).divideScalar(seg); return outP;
}
// Rides one polyline at a time; advance() hops onto connected rails
export class RailRunner {
  constructor(ctx) { this.ctx = ctx; this.rail = null; this.s = 0; this.dir = 1; this.pos = new THREE.Vector3(); this.tan = new THREE.Vector3(0, 0, 1); }
  attach(p, maxD = 2.5) {
    const net = railNet(this.ctx); let best = null, bd = maxD;
    for (const r of net.rails) {
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i]; _a.subVectors(b, a); const L2 = _a.lengthSq(); if (L2 < 1e-8) continue;
        const t = Math.max(0, Math.min(1, _b.subVectors(p, a).dot(_a) / L2)); _q.copy(a).addScaledVector(_a, t);
        const d = Math.hypot(_q.x - p.x, _q.z - p.z) + Math.abs(_q.y - p.y) * 0.5 - (r.branch === 'side' ? -0.05 : 0);
        if (d < bd) { bd = d; best = { r, s: r.cum[i - 1] + Math.sqrt(L2) * t }; }
      }
    }
    if (!best) { this.rail = null; return false; }
    this.rail = best.r; this.s = best.s; this.sample(); return true;
  }
  sample() { if (this.rail) railSample(this.rail, this.s, this.pos, this.tan); return this.pos; }
  get yaw() { return Math.atan2(this.tan.x * this.dir, this.tan.z * this.dir); }
  get slope() { return this.tan.y * this.dir; } // + = climbing
  // move by dist along the current direction; returns 'ok' | 'end' | 'hop'
  advance(dist) {
    if (!this.rail) return 'end';
    this.s += dist * this.dir; let res = 'ok'; let guard = 4;
    while (this.rail && (this.s > this.rail.len || this.s < 0) && guard-- > 0) {
      const over = this.s > this.rail.len ? this.s - this.rail.len : -this.s;
      const endP = this.s > this.rail.len ? this.rail.pts[this.rail.pts.length - 1] : this.rail.pts[0];
      const nx = this.next(endP);
      if (!nx) { this.s = Math.max(0, Math.min(this.rail.len, this.s)); res = 'end'; break; }
      this.rail = nx.r; if (nx.atStart) { this.s = over; this.dir = 1; } else { this.s = nx.r.len - over; this.dir = -1; } res = 'hop';
    }
    this.sample(); return res;
  }
  next(endP) {
    const net = railNet(this.ctx); const cands = [];
    for (const r of net.rails) {
      if (r.ent === this.rail.ent) continue;
      const ds = r.pts[0].distanceTo(endP), de = r.pts[r.pts.length - 1].distanceTo(endP);
      if (ds < 0.8) cands.push({ r, atStart: true, d: ds }); else if (de < 0.8) cands.push({ r, atStart: false, d: de });
    }
    if (cands.length <= 1) return cands[0] || null;
    // switch junction: pick the branch its channel selects
    for (const c of cands) if (c.r.branch) { const on = !!this.ctx.signals?.get?.(c.r.ch); if ((c.r.branch === 'side') === on) return c; }
    cands.sort((a, b) => a.d - b.d); return cands[0];
  }
}

// ------------------------------------------------------------------ switch lever (flips a channel; hit it, pound it, or press action next to it)
class LeverEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.on = !!ctx.signals?.get?.(this.ch); this.cd = 0; this.ang = this.on ? 0.6 : -0.6; }
  onSignal(ch, on) { if (ch === this.ch) this.on = !!on; }
  flip() { if (this.cd > 0) return; this.cd = 0.4; const S = this.ctx.signals; if (S?.toggle) S.toggle(this.ch); else this.on = !this.on; this.on = S ? !!S.get(this.ch) : this.on; this.sfx('switch'); this.burst('sparkle', this.world(0, 1.2, 0), { count: 8, color: chanColor(this.ch) }); }
  onHit() { this.flip(); return true; }
  step(dt, ctx) {
    this.cd -= dt; const p = this.player;
    const nr = p && p.pos.distanceTo(this.pos) < 1.8; if (nr) hintOnce(ctx, 'gulch_switch_lever', 'Switch Lever: press {action} to throw it'); if (nr && consumePress(ctx.input)) this.flip();
    if (this.standing({ hx: 0.6, hz: 0.6, top: 0.3 }) && !this._st) this.flip(); this._st = this.standing({ hx: 0.6, hz: 0.6, top: 0.3 });
    this.ang += ((this.on ? 0.6 : -0.6) - this.ang) * Math.min(1, dt * 12);
    if (this.refs.arm) this.refs.arm.rotation.x = this.ang;
  }
}
export const switchLever = {
  id: 'gulch_switch_lever', category: 'contraptions', label: 'Switch Lever', description: 'Throw the lever (hit it, step on its plate or press action beside it) to toggle a channel: rail switches, valves, doors', size: [1.2, 1.6, 1.2], scaleMode: 'none', tier: 0, tags: ['switch', 'rail', 'signal'], linkGroup: 'switch',
  props: { channel: chProp },
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.roundedBox(1.2, 0.3, 1.2, 0.06, C.iron)); g.add(at(kit.box(1.24, 0.08, 1.24, chanColor(chan(part))), 0, 0.24));
    const arm = kit.group(); arm.position.y = 0.3; g.add(arm); arm.add(kit.cyl(0.05, 0.05, 1.1, C.steel, 8)); arm.add(at(ballC(kit, 0.13, C.red), 0, 1.15));
    for (const sx of [-1, 1]) g.add(at(kit.box(0.08, 0.3, 0.4, C.brass), sx * 0.12, 0.3, 0));
    g.userData.refs = { arm }; return g;
  },
  colliders: () => [box(1.2, 0.3, 1.2)],
  create: (part, ctx) => new LeverEnt(part, ctx),
};

// ------------------------------------------------------------------ minecart / handcar
function cartMesh(kit, handcar) {
  const g = kit.group(); const vis = kit.group(); vis.name = 'vis'; g.add(vis);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = wagonWheel(kit, 0.22, 0.08, C.iron, C.brass); w.position.set(sx * GAUGE, 0.22, sz * 0.55); vis.add(w); }
  if (handcar) {
    vis.add(at(kit.roundedBox(1.6, 0.2, 2.0, 0.05, C.woodLight), 0, 0.3));
    vis.add(at(kit.box(0.3, 0.9, 0.3, C.iron), 0, 0.5, 0)); const beam = kit.group(); beam.position.y = 1.45; vis.add(beam);
    beam.add(at(kit.box(0.12, 0.12, 1.8, C.rust), 0, -0.06)); for (const sz of [-1, 1]) beam.add(at(cylX(kit, 0.05, 1.1, C.brass, 8), 0, 0, sz * 0.9));
    vis.add(at(cog(kit, 0.25, 0.08), 0.2, 0.55, 0));
    g.userData.refs = { vis, beam };
  } else {
    const F = G(kit);
    vis.add(at(F.panel(1.5, 0.8, 1.6, 'rust', 0.1), 0, 0.3));
    vis.add(at(kit.box(1.3, 0.05, 1.4, C.black), 0, 1.06));
    for (const sz of [-1, 1]) vis.add(at(F.trim(1.56, 0.1, 0.1, 'brass'), 0, 1.0, sz * 0.8));
    for (const sx of [-1, 1]) vis.add(at(F.trim(0.1, 0.1, 1.66, 'brass'), sx * 0.77, 1.0, 0));
    vis.add(at(F.trim(1.56, 0.1, 1.66, C.rustDark), 0, 0.55));
    vis.add(at(bulb(kit, 0.12), 0, 0.85, 0.84));
    g.userData.refs = { vis };
  }
  return g;
}
class CartEnt extends Mech {
  constructor(part, ctx, handcar) {
    super(part, ctx); this.handcar = handcar; this.run = new RailRunner(ctx); this.v = 0; this.cruise = num(part, 'speed', handcar ? 9 : 12);
    this.mountable = true; this.usesJump = true; this.allowLoadout = true; this.riderPose = handcar ? 'stand' : 'sit'; this.seatOffset = [0, handcar ? 0.42 : 0.5, 0]; this.vel = new THREE.Vector3();
    this.hop = 0; this.hopV = 0; this.inp = null; this.ready = false; this.sndT = 0; this.sparkT = 0; this.hitCd = 0; this.home0 = this.pos.clone(); this.yawHome = this.yaw; this.pump = 0;
    this._w = new THREE.Vector3();
  }
  get ridden() { const p = this.player; return !!p && p.mounted === this; }
  drive(input) { this.inp = input; }
  onMount() { this.sfx('land', { pitch: 0.7 }); this.sfx('engine', { pitch: 0.6, volume: 0.4 }); if (!this.run.rail) try { this.ctx.game?.toast?.('This cart needs rails under it!'); } catch (e) {} if (!this.handcar && this.v < 3) this.v = 3; }
  onDismount() { this.inp = null; this.hop = 0; }
  setup() {
    this.ready = true;
    if (this.run.attach(this.pos, 2.5)) { const f = Math.sin(this.yaw) * this.run.tan.x + Math.cos(this.yaw) * this.run.tan.z; this.run.dir = f >= 0 ? 1 : -1; this.place(); }
  }
  place() { this.setPose(this.run.pos, this.run.yaw); }
  step(dt, ctx) {
    if (!this.ready) this.setup();
    this.hitCd -= dt;
    const vis = this.refs.vis; const ridden = this.ridden; const inp = ridden ? this.inp || ctx.input : null;
    if (!this.run.rail) { this.vel.set(0, 0, 0); return; }
    // input: wish direction along the track (camera relative)
    let along = 0;
    if (inp) {
      const m = inp.move || { x: 0, z: 0 }; const mag = Math.min(1, Math.hypot(m.x || 0, m.z || 0));
      if (mag > 0.15) { const cy = ctx.camera?.yaw ?? this.yaw, fx = Math.sin(cy), fz = Math.cos(cy); const wx = -fz * m.x + fx * m.z, wz = fx * m.x + fz * m.z; along = (wx * this.run.tan.x + wz * this.run.tan.z) * this.run.dir; }
      if (inp.jump?.pressed && this.hop <= 0.001) { this.hopV = 7.5; this.sfx('jump', { pitch: 0.8 }); }
    }
    const slope = this.run.slope;
    if (this.handcar) {
      if (inp && Math.abs(along) > 0.3) { if (along < 0 && this.v < 0.5) { this.run.dir *= -1; this.v = 0.6; } else this.v += Math.sign(along) * 10 * dt; this.pump += dt * (4 + this.v * 0.6); }
      this.v -= (1.2 + slope * 18) * dt;
    } else if (ridden) {
      if (along < -0.5) { this.v -= 16 * dt; if (this.v <= 0.3) { this.run.dir *= -1; this.v = 2; } }
      else this.v += (this.v < this.cruise ? 7 : -2) * dt;
      if (inp?.crouch?.held) this.v -= 18 * dt;
      this.v -= slope * 22 * dt;
    } else { this.v -= (2.5 + slope * 22) * dt; }
    if (this.v < 0) { if (slope < -0.05 || this.v < -0.5) { this.run.dir *= -1; this.v = Math.abs(this.v); } else this.v = 0; }
    this.v = Math.min(this.v, 24);
    const res = this.run.advance(this.v * dt);
    if (res === 'end') { if (this.v > 1) { this.sfx('clang', { pitch: 0.8 }); this.sfx('stomp', { pitch: 0.6 }); this.burst('sparkle', this.run.pos.clone().setY(this.run.pos.y + 0.4), { count: 10, color: 0xffd23f, speed: 5 }); try { ctx.camera?.shake?.(0.2, 160); } catch (e) {} } this.run.dir *= -1; this.v *= 0.35; }
    this.place(); this.vel.copy(this.run.tan).multiplyScalar(this.v * this.run.dir);
    // hop + tilt + pump visuals
    if (this.hop > 0 || this.hopV > 0) { this.hopV -= 26 * dt; this.hop = Math.max(0, this.hop + this.hopV * dt); if (this.hop <= 0) { this.hopV = 0; if (ridden) this.sfx('land', { pitch: 0.7 }); } }
    this.seatOffset[1] = (this.handcar ? 0.42 : 0.5) + this.hop;
    if (vis) { vis.position.y = this.hop; vis.rotation.x = -Math.asin(Math.max(-1, Math.min(1, slope))); vis.rotation.z = Math.sin(this.t * 30) * 0.01 * Math.min(1, this.v / 6); }
    if (this.refs.beam) this.refs.beam.rotation.x = Math.sin(this.pump) * 0.35;
    if (this.v > 2) {
      if ((this.sndT -= dt) <= 0) { this.sndT = 0.16; this.sfx('engine', { pitch: 0.7 + this.v * 0.04, volume: 0.12 }); }
      if (this.v > 9 && (this.sparkT -= dt) <= 0) { this.sparkT = 0.05; this.burst('sparkle', this.world(GAUGE * (rand() < 0.5 ? -1 : 1), 0.1, -0.5), { count: 1, color: 0xffb020, speed: 3 }); }
      // ram things on the track
      if (this.hitCd <= 0 && this.hop < 0.4) {
        const c = this._w.copy(this.pos).addScaledVector(this.vel, 0.05); c.y += 0.5;
        for (const e of ctx.world?.entitiesInRadius?.(c, 1.3, (x) => x.isActor && x !== this && !x.dead && !x.dying && !x.isProjectile && x !== ctx.player) || []) {
          try { e.onHit?.({ kind: this.v > 6 ? 'crush' : 'blunt', damage: 2, knock: 6, from: this, dir: this.vel.clone().normalize(), pos: e.pos.clone() }, ctx); } catch (err) {}
          this.hitCd = 0.25; this.sfx('kick', { pitch: 0.7 });
        }
      }
    }
  }
}
const cartProps = (sp) => ({ speed: { type: 'number', label: 'Cruise speed', default: sp, min: 3, max: 22, step: 1 } });
export const minecart = {
  id: 'gulch_minecart', category: 'vehicles', label: 'Minecart', description: 'Place on a rail and press action to ride: rolls along connected track, hold back to brake/reverse, jump to hop, ram outlaws off the line', size: [1.6, 1.2, 1.8], scaleMode: 'none', tier: 0, tags: ['rail', 'ride', 'vehicle', 'minecart'],
  props: cartProps(12),
  buildMesh: (part, kit) => cartMesh(kit, false),
  colliders: () => [box(1.5, 1.0, 1.6, [0, 0.1, 0])],
  create: (part, ctx) => new CartEnt(part, ctx, false),
};
export const handcar = {
  id: 'gulch_handcar', category: 'vehicles', label: 'Handcar', description: 'Pump-it-yourself rail car: hold a direction along the track to pump, the other way to reverse', size: [1.6, 1.6, 2], scaleMode: 'none', tier: 1, tags: ['rail', 'ride', 'vehicle'],
  props: cartProps(9),
  buildMesh: (part, kit) => cartMesh(kit, true),
  colliders: () => [box(1.6, 0.4, 2.0, [0, 0.1, 0])],
  create: (part, ctx) => new CartEnt(part, ctx, true),
};

export const railDefs = [railStraight, railCurve, railSlope, trestle, railSwitch, bumper, switchLever, minecart, handcar];

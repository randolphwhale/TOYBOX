// Starhopper Squadron: Wave 4 mechanisms (the "which way is down" half of the franchise and the station timing pieces).
//   Zero-G Zone (sig)       box where gravity switches off: you drift, hold Jump to rise, Crouch to sink; props float
//   Tether Post (sig)       hold Jump near it in mid-air to clip on and swing round it; let go to fling off at speed
//   Slingshot Star (sig)    touch it to be caught in orbit; press Jump to launch along the glowing aim line (auto after N orbits)
//   Hologrid Floor (sig)    hard-light tiles that exist in a marching pattern (rows, checker, snake, wave) on the beat
//   Fuse Socket (sig)       holds a Fuse Cell: powers its channel while a cell sits in it (one cell, many sockets: a routing puzzle)
//   Launch Tube (sig)       glass pneumatic tube: step into its mouth and you are whisked up and along to the exit
//   Blast Door Row          row of doors that open in a travelling wave: run with the wave
// Everything timed reads ctx.time (deterministic); beat options read the level tempo.
import * as THREE from 'three';
import { Mech, num, bool, str, chan, liveSet, chanColor } from '../../parts/mech_util.js';
import { box, cyl, sensor, sensorCyl, surface } from '../../collision/shapes.js';
import { defineProp } from '../../systems/api.js';
import { makePath } from '../../motion/Path.js';
import { levelBpm } from '../../systems/behaviors.js';
import { SF, glowMat, glassMat, at, ringFlat, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';

const TAU = Math.PI * 2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const CH = (label = 'Channel', d = 'A') => ({ type: 'channel', label, default: d });
const M = (id, label, description, size, buildMesh, colliders, Cls, o = {}) => ({
  id: 'star_' + id, category: o.category || 'contraptions', label, description, size, scaleMode: o.scaleMode || 'none', tier: o.tier ?? 1, franchise: 'star',
  tags: ['star', 'space', ...(o.tags || [])], props: o.props || {}, buildMesh, colliders, create: Cls ? (part, ctx) => new Cls(part, ctx) : undefined, ...(o.def || {}),
});
const P = (ctx) => { const p = ctx?.player; return p && !p.dead && p.pos ? p : null; };
const G_UP = 38, G_DOWN = 62;
const inp = (p) => p?._lastInput || {};
const sig = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const near = (ctx, pos, r, f) => { try { return ctx.world?.entitiesInRadius?.(pos, r, f) || []; } catch (e) { return []; } };
const refs = (g, o) => { g.userData.refs = { ...(g.userData.refs || {}), ...o }; return g; };

// ================================================================== Zero-G Zone
function bZeroG(part, kit) {
  const w = num(part, 'width', 8), h = num(part, 'height', 6), d = num(part, 'depth', 8); const g = kit.group();
  const shell = kit.box(w, h, d, kit.mat(0xa77bff, { transparent: true, opacity: 0.07, depthWrite: false })); shell.castShadow = false; g.add(shell);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0xc8a6ff, transparent: true, opacity: 0.6 })); edges.position.y = h / 2; edges.userData.editorOnly = true; g.add(edges);
  const motes = kit.group(); for (let i = 0; i < 18; i++) { const m = kit.sphere(0.06, glowMat(kit, 0xe6dcff, 1)); m.castShadow = false; m.position.set(((i * 37) % 100 / 100 - 0.5) * w * 0.9, ((i * 53) % 100) / 100 * h, ((i * 71) % 100 / 100 - 0.5) * d * 0.9); motes.add(m); } g.add(motes);
  return refs(g, { motes });
}
class ZeroGZone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.w = num(part, 'width', 8); this.h = num(part, 'height', 6); this.d = num(part, 'depth', 8); this.drag = num(part, 'drag', 1.2); this.lift = num(part, 'lift', 5); this.inside = false; }
  has(l, m = 0) { return l && Math.abs(l.x) < this.w / 2 + m && Math.abs(l.z) < this.d / 2 + m && l.y > -0.2 && l.y < this.h; }
  step(dt, ctx) {
    const mo = this.refs.motes; if (mo) { mo.rotation.y += dt * 0.05; mo.children.forEach((m, i) => { m.position.y = ((i * 53) % 100) / 100 * this.h + Math.sin(this.t * 0.6 + i) * 0.3; }); }
    const p = P(ctx); const l = this.playerLocal(); const inside = !!p && this.has(l) && !p.mounted;
    if (inside !== this.inside) { this.inside = inside; if (inside) { this.sfx('warp', { pitch: 1.6, volume: 0.3 }); try { ctx.events?.emit?.('playerMove', { name: 'zeroG' }); } catch (e) {} } }
    if (inside && !p.grounded) {
      const gs = ctx.gravityScale ?? 1; p.vel.y += (p.vel.y > 0 ? G_UP : G_DOWN) * gs * dt; // gravity off
      const I = inp(p), want = I.jump?.held ? this.lift : I.crouch?.held ? -this.lift : p.vel.y * Math.max(0, 1 - this.drag * dt);
      p.vel.y += (want - p.vel.y) * Math.min(1, dt * 3);
    }
    for (const e of near(ctx, this.world(0, this.h / 2, 0), Math.max(this.w, this.d, this.h), (e) => e.isProp && !e.carriedBy)) {
      const pl = this.toLocalPt(e.pos); if (!this.has(pl)) continue;
      const b = e.body; b.vel.y += 30 * (e.gravityScale ?? 1) * dt; b.vel.multiplyScalar(Math.max(0, 1 - this.drag * 0.3 * dt)); if (b.vel.y < 0.4 && b.grounded) b.vel.y = 0.6; b.grounded = false;
    }
  }
  toLocalPt(w) { const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), dx = w.x - this.pos.x, dz = w.z - this.pos.z; return { x: dx * c + dz * s, y: w.y - this.pos.y, z: -dx * s + dz * c }; }
}

// ================================================================== Tether Post
function bTether(part, kit) {
  const F = SF(kit); const g = kit.group(); const h = num(part, 'height', 3);
  g.add(F.panel(1, 0.3, 1, 'navy', 0.08)); g.add(at(kit.cyl(0.12, 0.18, h, F.m('hull'), 10), 0, 0.3, 0));
  const ring = ringFlat(kit, 0.4, 0.07, glowMat(kit, LIME, 1)); ring.position.y = h + 0.35; g.add(ring);
  const ball = kit.sphere(0.2, glowMat(kit, LIME, 1)); ball.position.y = h + 0.15; ball.castShadow = false; g.add(ball);
  const reach = ringFlat(kit, num(part, 'length', 5), 0.03, kit.mat(LIME, { transparent: true, opacity: 0.25 })); reach.position.y = 0.32; g.add(reach);
  return refs(g, { ring, reach });
}
class TetherPost extends Mech {
  constructor(part, ctx) { super(part, ctx); this.len = num(part, 'length', 5); this.h = num(part, 'height', 3); this.speed = num(part, 'speed', 11); this.on = false; this.cool = 0; this.line = null; }
  anchor() { return this.world(0, this.h + 0.35, 0); }
  step(dt, ctx) {
    if (this.refs.ring) this.refs.ring.rotation.z += dt * 2;
    const p = P(ctx); if (this.cool > 0) this.cool -= dt;
    if (!p) return this.release(false);
    const A = this.anchor(), dx = p.pos.x - A.x, dz = p.pos.z - A.z, d = Math.hypot(dx, dz), held = !!inp(p).jump?.held;
    if (!this.on) {
      if (this.cool <= 0 && !p.grounded && held && d < this.len && d > 0.8 && Math.abs(p.pos.y + 1 - A.y) < 3 && !p.mounted) {
        this.on = true; this.r = Math.max(1.2, d); this.dir = Math.sign((p.vel.x * -dz + p.vel.z * dx)) || 1; this.sfx('swing', { pitch: 1.2 });
        try { ctx.events?.emit?.('playerMove', { name: 'tether' }); } catch (e) {}
      }
      if (this.line) this.line.visible = false; return;
    }
    if (!held || p.grounded) return this.release(true);
    // tangential swing round the post at the clip radius, height held near the anchor
    const tx = -dz / (d || 1) * this.dir, tz = dx / (d || 1) * this.dir, corr = (this.r - d) * 6;
    p.vel.x = tx * this.speed + dx / (d || 1) * corr; p.vel.z = tz * this.speed + dz / (d || 1) * corr;
    const gs = ctx.gravityScale ?? 1; p.vel.y += (p.vel.y > 0 ? G_UP : G_DOWN) * gs * dt; p.vel.y += ((A.y - 1.2) - p.pos.y) * dt * 6 - p.vel.y * dt * 3;
    p.yaw = Math.atan2(tx, tz);
    this.drawLine(A, p);
  }
  drawLine(A, p) {
    if (!this.line) { const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]); this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: LIME })); this.line.frustumCulled = false; (this.ctx.root || this.ctx.scene)?.add(this.line); }
    const a = this.line.geometry.attributes.position; a.setXYZ(0, A.x, A.y, A.z); a.setXYZ(1, p.pos.x, p.pos.y + 1.2, p.pos.z); a.needsUpdate = true; this.line.visible = true;
  }
  release(fling) {
    if (!this.on) return; this.on = false; this.cool = 0.4; if (this.line) this.line.visible = false;
    const p = P(this.ctx); if (p && fling) { p.vel.y = Math.max(p.vel.y, 7); p.vel.x *= 1.15; p.vel.z *= 1.15; this.sfx('whoosh', { pitch: 1.3 }); }
  }
  dispose() { this.line?.parent?.remove(this.line); this.line?.geometry?.dispose?.(); }
}

// ================================================================== Slingshot Star
function bSling(part, kit) {
  const g = kit.group(); const s = kit.star(0.6, 0.3, glowMat(kit, 0xfff2a0, 1.2)); s.position.y = 1.4; s.castShadow = false; g.add(s);
  const orbit = ringFlat(kit, num(part, 'radius', 2.5), 0.04, kit.mat(0xfff2a0, { transparent: true, opacity: 0.4 })); orbit.position.y = 1.7; g.add(orbit);
  const aim = kit.group(); for (let i = 1; i <= 8; i++) { const d = kit.sphere(0.09, glowMat(kit, ORANGE, 1)); d.castShadow = false; d.position.set(0, 1.6 + i * 0.5 - i * i * 0.03, i * 1.1); aim.add(d); } g.add(aim);
  return refs(g, { star: s, aim, orbit });
}
class SlingshotStar extends Mech {
  constructor(part, ctx) { super(part, ctx); this.R = num(part, 'radius', 2.5); this.power = num(part, 'power', 22); this.orbits = num(part, 'orbits', 2); this.lap = Math.max(0.6, num(part, 'lapTime', 1.2)); this.cap = false; this.cool = 0; }
  step(dt, ctx) {
    const s = this.refs.star; if (s) s.rotation.y += dt * (this.cap ? 8 : 1.5);
    const aim = this.refs.aim; if (aim) aim.visible = this.cap || !!ctx.editing;
    const p = P(ctx); if (this.cool > 0) this.cool -= dt; if (!p) { this.cap = false; return; }
    const c = this.world(0, 1.7, 0);
    if (!this.cap) {
      if (this.cool <= 0 && !p.mounted && _a.set(p.pos.x - c.x, p.pos.y + 0.8 - c.y, p.pos.z - c.z).length() < this.R + 0.4) { this.cap = true; this.th = Math.atan2(p.pos.x - c.x, p.pos.z - c.z); this.T = 0; this.sfx('warp', { pitch: 1.8, volume: 0.5 }); this.jumpWas = !!inp(p).jump?.held; }
      return;
    }
    this.T += dt; this.th += TAU / this.lap * dt;
    const tx = c.x + Math.sin(this.th) * this.R, tz = c.z + Math.cos(this.th) * this.R, ty = c.y - 0.8;
    p.vel.set((tx - p.pos.x) / Math.max(dt, 1e-3) * 0.5, (ty - p.pos.y) / Math.max(dt, 1e-3) * 0.5, (tz - p.pos.z) / Math.max(dt, 1e-3) * 0.5); p.grounded = false; p.controlLock = Math.max(p.controlLock || 0, 0.1);
    const jump = !!inp(p).jump?.held, press = jump && !this.jumpWas; this.jumpWas = jump;
    // aim line points along the part's facing; release when the hero passes the launch side or on Jump
    if (press || this.T > this.orbits * this.lap) this.launch(p);
  }
  launch(p) {
    this.cap = false; this.cool = 0.8; const f = _b.set(Math.sin(this.yaw), 0.35, Math.cos(this.yaw)).normalize();
    p.vel.set(f.x * this.power, f.y * this.power, f.z * this.power); p.controlLock = 0.35; this.sfx('cannon', { pitch: 1.5 }); this.burst('ring', this.world(0, 1.7, 0), { color: 0xfff2a0, size: 2 });
  }
}

// ================================================================== Hologrid Floor
const PATTERNS = ['rows', 'checker', 'snake', 'wave', 'blink'];
function gridDims(part) { return { nx: Math.max(1, Math.min(12, Math.round(num(part, 'cols', 4)))), nz: Math.max(1, Math.min(12, Math.round(num(part, 'rows', 4)))), t: num(part, 'tile', 2) }; }
function tilePos(part, i, j) { const { nx, nz, t } = gridDims(part); return [(i - (nx - 1) / 2) * t, (j - (nz - 1) / 2) * t]; }
function bHolo(part, kit) {
  const { nx, nz, t } = gridDims(part); const g = kit.group(); const tiles = [];
  const frame = kit.box(nx * t + 0.2, 0.1, nz * t + 0.2, kit.mat(NAVY, { transparent: true, opacity: 0.35 })); frame.castShadow = false; g.add(frame);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const [x, z] = tilePos(part, i, j); const m = kit.box(t - 0.12, 0.25, t - 0.12, kit.mat(CYAN, { transparent: true, opacity: 0.6, emissive: CYAN, emissiveIntensity: 0.6, depthWrite: false })); m.position.set(x, 0.1, z); m.castShadow = false; g.add(m); tiles.push(m); }
  return refs(g, { tiles });
}
function holoOn(pattern, i, j, nx, nz, k) { // k = step index
  switch (pattern) {
    case 'rows': return (j + k) % 2 === 0;
    case 'checker': return (i + j + k) % 2 === 0;
    case 'snake': { const idx = j * nx + (j % 2 ? nx - 1 - i : i), n = nx * nz, len = Math.max(2, Math.round(n / 3)); return ((k - idx) % n + n) % n < len; }
    case 'wave': return ((i - k) % 4 + 4) % 4 < 2;
    default: return k % 2 === 0;
  }
}
class HoloGrid extends Mech {
  constructor(part, ctx) { super(part, ctx); const d = gridDims(part); Object.assign(this, d); this.pattern = str(part, 'pattern', 'rows', PATTERNS); this.beats = num(part, 'beats', 2); this.phase = num(part, 'phase', 0); this.warnS = num(part, 'warn', 0.4); this.state = []; }
  stepLen() { return this.beats * 60 / levelBpm(this.ctx); }
  step(dt, ctx) {
    const L = this.stepLen(), T = (ctx.time || 0) / L + this.phase, k = Math.floor(T), f = (T - k) * L;
    const tiles = this.refs.tiles || [];
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const idx = j * this.nx + i, on = holoOn(this.pattern, i, j, this.nx, this.nz, k), next = holoOn(this.pattern, i, j, this.nx, this.nz, k + 1);
      if (this.state[idx] !== on) { this.setColEnabled(idx, on); this.state[idx] = on; }
      const m = tiles[idx]; if (!m) continue; m.visible = on || (next && f > L - this.warnS);
      const blink = on && !next && f > L - this.warnS; m.material.opacity = on ? (blink ? (Math.sin(f * 40) > 0 ? 0.25 : 0.6) : 0.6) : 0.18;
    }
    if (k !== this._k) { this._k = k; this.sfx('beat_block', { volume: 0.25 }); }
  }
}

// ================================================================== Fuse Cell + Fuse Socket
export const FUSE_CELL = defineProp({ id: 'star_fuse_cell', franchise: 'star', label: 'Fuse Cell', description: 'Glowing power cell: carry it to a Fuse Socket to power that socket\'s channel. Take it out and the power goes with it', category: 'items', shape: 'box', radius: 0.32, mass: 1, bounce: 0.2, roll: false, carry: 'overhead', tags: ['fuse', 'power', 'battery', 'puzzle', 'carry'],
  buildMesh: (kit) => { const F = SF(kit); const s = kit.group(); s.name = 'spin'; s.position.y = 0.36; const c = kit.cyl(0.24, 0.24, 0.5, kit.mat(ORANGE, { emissive: ORANGE, emissiveIntensity: 0.7, transparent: true, opacity: 0.9 }), 12); c.position.y = -0.3; s.add(c); for (const y of [-0.36, 0.16]) s.add(at(F.panel(0.6, 0.12, 0.6, 'navy', 0.04), 0, y, 0)); return kit.group(s); } });
function bSocket(part, kit) {
  const F = SF(kit); const g = kit.group(); const c = chanColor(chan(part)); g.add(F.panel(1.2, 0.5, 1.2, 'hull', 0.1));
  g.add(at(kit.cyl(0.36, 0.36, 0.06, kit.mat(0x14182c), 16), 0, 0.5, 0)); const lamp = kit.sphere(0.12, glowMat(kit, c, 1)); lamp.position.set(0, 0.35, 0.62); lamp.castShadow = false; g.add(lamp);
  const ring = ringFlat(kit, 0.45, 0.04, glowMat(kit, c, 0.8)); ring.position.y = 0.53; g.add(ring);
  return refs(g, { lamp, ring });
}
class FuseSocket extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.cell = null; this.inv = bool(part, 'invert', false); liveSet(ctx, 'star_sockets').add(this); setSig(ctx, this.ch, this.inv); }
  step(dt, ctx) {
    const top = this.world(0, 0.56, 0);
    if (this.cell && (this.cell.carriedBy || this.cell.alive === false || this.cell.pos.distanceTo(top) > 1.2)) { this.cell = null; this.power(false); }
    if (!this.cell) {
      for (const e of near(ctx, top, 1.1, (e) => e.isProp && !e.carriedBy && e.rec?.id === 'star_fuse_cell')) {
        let taken = false; for (const s of liveSet(ctx, 'star_sockets')) if (s !== this && s.cell === e) taken = true; if (taken) continue;
        this.cell = e; this.power(true); break;
      }
    }
    if (this.cell) { this.cell.pos.copy(top); this.cell.body?.vel?.set(0, 0, 0); if (this.cell.body) this.cell.body.grounded = true; }
    if (this.refs.ring) this.refs.ring.rotation.z += dt * (this.cell ? 4 : 0.3);
  }
  power(on) { setSig(this.ctx, this.ch, on !== this.inv); this.sfx(on ? 'unlock' : 'switch', { pitch: on ? 1.2 : 0.8 }); if (on) this.burst('sparkle', this.world(0, 0.8, 0), { color: ORANGE, count: 10 }); }
  dispose() { liveSet(this.ctx, 'star_sockets').delete(this); }
}

// ================================================================== Launch Tube
// The elbow is a quarter of a torus joining two straight pipes. Sample the
// same centre line for the glass and the ride. A vertical ray sees two
// shells, with a clear bore in the middle and an open intake at the bottom.
const TUBE_R = 1.35, TUBE_BORE = 1.16, TUBE_START = 0.9, INTAKE = 2.25;
function tubeDims(part) {
  const rise = num(part, 'rise', 6), len = num(part, 'length', 12);
  return { rise, len, bend: Math.min(3, rise * 0.5, len * 0.5) };
}
function tubePath(part) {
  const { rise, len, bend } = tubeDims(part);
  return makePath({ pts: [[0, TUBE_START, 0], [0, TUBE_START + rise, 0], [0, TUBE_START + rise, len]], curve: 'round', radius: bend });
}
function tubeShell(part) {
  const { rise, len, bend } = tubeDims(part);
  const high = TUBE_START + rise, crown = high + TUBE_R, depth = len + TUBE_R;
  function height(u, v, inner, lower) {
    const x = u * TUBE_R, z = (v + 1) * depth / 2 - TUBE_R;
    const r = inner ? TUBE_BORE : TUBE_R;
    // At fixed x the bend is an annulus of radii bend +/- span in YZ.
    const span = Math.sqrt(Math.max(0, r * r - x * x));
    const R = bend + (lower ? -span : span);
    const d = Math.max(0, bend - z);
    if (d === 0 && z > TUBE_R) return (high + (lower ? -span : span)) / crown;
    if (Math.abs(x) > r || R < d) return INTAKE / crown;
    const h = high - bend + Math.sqrt(Math.max(0, R * R - d * d));
    // Short tubes need the whole intake open until the path turns outward.
    return Math.max(lower && z > TUBE_R ? 0 : INTAKE, h) / crown;
  }
  const shell = lower => surface(2 * TUBE_R, crown, depth,
    (u, v) => height(u, v, lower, lower), [0, 0, (len - TUBE_R) / 2], {},
    (u, v) => height(u, v, !lower, lower));
  return [box(2.2, 0.3, 2.2), shell(false), shell(true)];
}
function bTube(part, kit) {
  const F = SF(kit), g = kit.group(), path = tubePath(part);
  const start = Math.min(INTAKE - TUBE_START, path.length / 2);
  const curve = new THREE.Curve();
  curve.getPoint = (t, out = new THREE.Vector3()) => {
    const p = path.at(start + (path.length - start) * t, {});
    return out.set(p.x, p.y, p.z);
  };
  const glass = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(path.length * 3), TUBE_R, 24, false), glassMat(kit, 0x9feaff, 0.36));
  glass.castShadow = false; g.add(glass);
  const n = Math.max(1, Math.round((path.length - start) / 2.4));
  for (let i = 0; i <= n; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(TUBE_R, 0.06, 6, 24), F.m('accent'));
    curve.getPoint(i / n, r.position);
    r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangent(i / n)); g.add(r);
  }
  g.add(F.panel(2.2, 0.3, 2.2, 'navy', 0.1));
  const mouth = ringFlat(kit, 1.0, 0.08, glowMat(kit, CYAN, 1)); mouth.position.y = 0.32; g.add(mouth);
  return refs(g, { mouth });
}
class LaunchTube extends Mech {
  constructor(part, ctx) { super(part, ctx); this.path = tubePath(part); this.speed = num(part, 'speed', 18); this.ride = null; this.cool = 0; }
  step(dt, ctx) {
    const p = P(ctx); if (this.cool > 0) this.cool -= dt; if (!p || p.dead || p.mounted) { this.ride = null; return; }
    if (!this.ride) { const l = this.playerLocal(); if (this.cool <= 0 && l && Math.hypot(l.x, l.z) < 0.9 && l.y > 0 && l.y < 1.2 && !p.mounted) { this.ride = { s: 0 }; this.sfx('whoosh', { pitch: 0.8 }); try { ctx.events?.emit?.('playerMove', { name: 'launchTube' }); } catch (e) {} } return; }
    const r = this.ride;
    r.s += this.speed * dt;
    // Ground friction, step-up and velocity limits can leave the body behind
    // the requested path distance. Carry it clear of the lip before release.
    const end = this.path.length;
    const q = this.path.at(Math.min(r.s, end), _a);
    if (r.s >= end) {
      const l = this.playerLocal();
      if ((l && l.z >= q.z + p.radius) || r.s > end + this.speed * 1.5) {
        p.vel.set(Math.sin(this.yaw) * this.speed * 0.6, 6, Math.cos(this.yaw) * this.speed * 0.6);
        this.ride = null; this.cool = 1; this.sfx('cannon', { pitch: 1.4 }); return;
      }
      q.z += Math.min(p.radius + 0.35, r.s - end);
    }
    const w = this.world(q.x, q.y - p.height / 2, q.z);
    p.vel.subVectors(w, p.pos).divideScalar(Math.max(dt, 1e-3)).clampLength(0, this.speed * 1.4); p.grounded = false; p.controlLock = Math.max(p.controlLock || 0, 0.1);
  }
}

// ================================================================== Blast Door Row
function bDoors(part, kit) {
  const F = SF(kit); const n = Math.max(1, Math.min(12, Math.round(num(part, 'count', 4)))), gap = num(part, 'gap', 4); const g = kit.group(); const doors = [];
  for (let i = 0; i < n; i++) {
    const z = i * gap; for (const s of [-1, 1]) g.add(at(F.panel(0.6, 3.6, 1, 'hull', 0.08), s * 2.1, 0, z)); g.add(at(F.panel(4.84, 0.5, 1.06, 'navy', 0.08), 0, 3.6, z));
    const d = kit.group(); d.add(F.panel(3.56, 3.6, 0.5, 'accent', 0.06)); for (let k = 0; k < 4; k++) d.add(at(F.trim(3.54, 0.2, 0.55, k % 2 ? 'navy' : 'accent'), 0, 0.4 + k * 0.8, 0)); d.position.z = z; g.add(d); doors.push(d);
  }
  return refs(g, { doors });
}
class BlastDoors extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = Math.max(1, Math.min(12, Math.round(num(part, 'count', 4)))); this.period = Math.max(1, num(part, 'period', 4)); this.wave = num(part, 'wave', 0.15); this.open = num(part, 'open', 0.45); this.k = []; }
  step(dt, ctx) {
    const T = (ctx.time || 0) / this.period;
    for (let i = 0; i < this.n; i++) {
      const ph = ((T - i * this.wave) % 1 + 1) % 1, want = ph < this.open ? 1 : 0;
      const k = this.k[i] = (this.k[i] ?? want) + Math.sign(want - (this.k[i] ?? want)) * Math.min(Math.abs(want - (this.k[i] ?? want)), dt * 5);
      const d = this.refs.doors?.[i]; if (d) { d.position.y = k * 3.2; d.scale.y = (3.6-d.position.y)/3.6; }
      const panel=this.handle(i*4+3);
      if(panel && panel.desc.offset[1]!==k*3.2){
        panel.desc.offset[1]=k*3.2; panel.desc.h=3.6-k*3.2;
        ctx.worldRef.col.refresh(panel);
      }
      if(k>=.6 && !this['open'+i])this.sfx('door',{pitch:1.3,volume:.3});
      this['open'+i]=k>=.6;
    }
  }
}

export const GRAVITY = [
  M('zero_g_zone', 'Zero-G Zone', 'Box of space with no gravity: you drift, hold Jump to rise and Crouch to sink; crates and balls float. Size it with the props', [8, 6, 8], bZeroG, () => [], ZeroGZone,
    { category: 'contraptions', props: { width: N('Width (m)', 8, 2, 64, 0.5), height: N('Height (m)', 6, 2, 64, 0.5), depth: N('Depth (m)', 8, 2, 64, 0.5), drag: N('Drift drag', 1.2, 0, 5, 0.1, 'How quickly you stop drifting up or down'), lift: N('Rise speed', 5, 1, 12, 0.5, 'Speed when holding Jump / Crouch') }, tags: ['zero g', 'gravity', 'float', 'signature', 'volume'] }),
  M('tether_post', 'Tether Post', 'Hold Jump in mid-air near the post to clip on a cable and swing round it; let go to fling off fast. Chain posts to cross gaps', [1, 3.6, 1], bTether, (part) => [cyl(0.2, num(part, 'height', 3) + 0.3)], TetherPost,
    { props: { length: N('Reach (m)', 5, 2, 12, 0.5, 'How close you must be to clip on'), height: N('Height (m)', 3, 1, 10, 0.5), speed: N('Swing speed', 11, 5, 20, 0.5) }, tags: ['tether', 'swing', 'grapple', 'signature'] }),
  M('slingshot_star', 'Slingshot Star', 'A little star that catches you in orbit. Press Jump to launch along its glowing aim line (it fires on its own after a few laps). Turn it to aim', [5, 3, 5], bSling, () => [], SlingshotStar,
    { props: { radius: N('Orbit radius (m)', 2.5, 1, 8, 0.25), power: N('Launch power', 22, 8, 40, 1), orbits: N('Auto-launch after laps', 2, 0.5, 10, 0.5), lapTime: N('Lap time (s)', 1.2, 0.6, 4, 0.1) }, tags: ['slingshot', 'orbit', 'launch', 'star', 'signature'] }),
  M('hologrid', 'Hologrid Floor', 'Hard-light floor tiles that appear and vanish in a marching pattern on the beat (rows, checker, snake, wave, blink). Tiles about to vanish flicker', [8, 0.4, 8], bHolo, (part) => { const { nx, nz, t } = gridDims(part); const out = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const [x, z] = tilePos(part, i, j); out.push(box(t - 0.12, 0.35, t - 0.12, [x, 0, z])); } return out; }, HoloGrid,
    { props: { cols: N('Columns', 4, 1, 12), rows: N('Rows', 4, 1, 12), tile: N('Tile size (m)', 2, 1, 6, 0.5), pattern: SEL('Pattern', PATTERNS, 'rows', 'Which tiles exist on each step'), beats: N('Beats per step', 2, 0.5, 16, 0.5, 'Steps follow the level tempo'), phase: N('Phase', 0, 0, 1, 0.05), warn: N('Flicker warning (s)', 0.4, 0, 1.5, 0.05) }, tags: ['hologram', 'tiles', 'beat', 'rhythm', 'floor', 'signature'] }),
  M('fuse_socket', 'Fuse Socket', 'Drop a Fuse Cell into it to power its channel; carry the cell away and the power goes off. One cell, many sockets: route the power', [1.2, 0.6, 1.2], bSocket, () => [box(1.2, 0.5, 1.2)], FuseSocket,
    { props: { channel: CH(), invert: B('Invert', false, 'On: the channel is on while the socket is EMPTY') }, tags: ['fuse', 'power', 'socket', 'puzzle', 'switch', 'signature'], def: { emits: ['channel'] } }),
  M('launch_tube', 'Launch Tube', 'Glass pneumatic tube: step into its glowing mouth and you are whisked up and along to its exit', [2.8, 8.3, 13.4], bTube, tubeShell, LaunchTube,
    { props: { rise: N('Rise (m)', 6, 1, 40, 0.5), length: N('Length (m)', 12, 2, 64, 0.5), speed: N('Speed', 18, 6, 40, 1) }, tags: ['tube', 'pneumatic', 'transport', 'launch', 'signature'] }),
  M('blast_doors', 'Blast Door Row', 'Row of blast doors that open in a travelling wave: run through with the wave or get shut out', [4.8, 4.1, 13], bDoors, (part) => { const n = Math.max(1, Math.min(12, Math.round(num(part, 'count', 4)))), gap = num(part, 'gap', 4), out = []; for (let i = 0; i < n; i++) { const z = i * gap; out.push(box(0.6, 3.6, 1, [-2.1, 0, z]), box(0.6, 3.6, 1, [2.1, 0, z]), box(4.8, 0.5, 1, [0, 3.6, z]), box(3.6, 3.6, 0.5, [0, 0, z])); } return out; }, BlastDoors,
    { props: { count: N('Doors', 4, 1, 12), gap: N('Gap (m)', 4, 2, 16, 0.5), period: N('Cycle (s)', 4, 1, 20, 0.5), wave: N('Wave delay', 0.15, 0, 0.5, 0.01, 'Fraction of a cycle each door lags behind the one before'), open: N('Open share', 0.45, 0.1, 0.9, 0.05, 'Fraction of each cycle a door stays open') }, tags: ['door', 'timing', 'wave', 'gate'] }),
  FUSE_CELL,
];

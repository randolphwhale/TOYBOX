// volt Wave 4 SIGNATURE mechanisms (PLAN4 section 3 "volt": grind rails, wall-run towers, beat-synced hazards). Original designs.
//   volt_grind_ribbon     curved grind rail (line / arc / S-curve / helix / wave / drop) that AUTO-JOINS neighbours: when you reach its end,
//                         a ribbon whose start is within 1.5 m takes you over at full speed. Two ribbons starting at the same end = a
//                         junction: lean left / right to pick (no lean: the Switch channel picks the right-hand branch while ON)
//   volt_launch_kicker    end-of-rail kicker ramp: turns your speed into height
//   volt_wallrun_tower    a square tower whose four faces are wall-run surfaces; running carries you round the corners and climbs
//                         (chain runs from ledge ring to ledge ring); {jump} kicks off the wall
//   volt_uprun_strip      a vertical run strip: jump at it to sprint straight up, then {jump} to kick off backwards
//   volt_ad_drum          a spinning cylinder of ads: wall-run on it and it carries you round with its spin
//   volt_flow_gate        a door that stays open only while your Flow has enough pips (speed is the key)
//   volt_data_stream      a light column that lifts you while your Flow has enough pips
//   volt_beat_lasers      laser beams across a corridor that fire on a step pattern locked to the music
//   volt_beat_tiles       a row of floor tiles in two colours that swap solid / ghost on the beat
// Flow: src/franchises/volt/flow.js (grinds, runs, speed add Flow; idling drains it). Beat: the level music clock (beatsOf).
import * as THREE from 'three';
import { box, cyl, oneWay } from '../../collision/shapes.js';
import { Mech, num, str, bool, chan, toWorld } from '../../parts/mech_util.js';
import { makePath } from '../../motion/Path.js';
import { levelBpm } from '../../systems/behaviors.js';
import { VF, C, glowM, ghostM, neonBar, neonEdges, neonOf, neonRing, texPlane, adTex, windowTex, basicMat } from './models.js';
import { addFlow, tickFlow, flowPips } from './flow.js';
import { beatsOf } from './cw.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 1, franchise: 'volt', ...o, tags: ['mechanism', 'neon', 'volt', 'signature', ...(o.tags || [])], props: o.props || {} });
const sigGet = (ctx, ch) => { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } };
const live = (p) => p && p.pos && !p.dead;
function launchPlayer(p, v, lockMs = 160) { try { if (p.launch) p.launch(v, { lockMs }); else { p.dismount?.(true); p.vel?.copy?.(v); } } catch (e) { console.error(e); } }
const boosted = (p, ctx, key) => p?.suit?.id === 'volt_circuit' && key === 'voltGripUntil' || (p?.[key] ?? -1) > (ctx?.time ?? 0);

// =====================================================================================================================
// Grind Ribbon
// =====================================================================================================================
const RAIL_Y = 1;
// local polyline (0.5 m steps) of a ribbon: turtle from the origin heading +Z (positive turn = left)
export function ribbonPts(pp = {}) {
  const shape = ['line', 'arc', 's-curve', 'helix', 'wave', 'drop'].includes(pp.shape) ? pp.shape : 'arc';
  const L = clamp(num({ props: pp }, 'length', 12), 2, 120), R = clamp(num({ props: pp }, 'radius', 8), 2, 60), A = clamp(num({ props: pp }, 'turn', 90), -720, 720);
  const rise = clamp(num({ props: pp }, 'rise', 0), -40, 40), turns = clamp(num({ props: pp }, 'turns', 1), 0.25, 6);
  const out = [[0, RAIL_Y, 0]]; let x = 0, y = RAIL_Y, z = 0, yaw = 0;
  const seg = (len, dyaw, dy) => { const n = Math.max(1, Math.ceil(len / 0.5)); for (let i = 0; i < n; i++) { yaw += dyaw / n / 2; x += Math.sin(yaw) * (len / n); z += Math.cos(yaw) * (len / n); yaw += dyaw / n / 2; y += dy / n; out.push([x, y, z]); } };
  if (shape === 'line') seg(L, 0, rise);
  else if (shape === 'arc') { const a = (A * Math.PI) / 180; seg(Math.abs(a) * R, a, rise); }
  else if (shape === 's-curve') { const a = (A * Math.PI) / 180 / 2; seg(Math.abs(a) * R, a, rise / 2); seg(Math.abs(a) * R, -a, rise / 2); }
  else if (shape === 'helix') { const a = turns * TAU * (A < 0 ? -1 : 1); seg(Math.abs(a) * R, a, rise || turns * 4); }
  else if (shape === 'wave') { const n = Math.max(2, Math.ceil(L / 0.5)), amp = Math.max(0.3, Math.abs(rise) || 1.2); for (let i = 1; i <= n; i++) { z = (i / n) * L; out.push([0, RAIL_Y + Math.sin((i / n) * TAU * 2) * amp * 0.5 * (1 - Math.cos((i / n) * TAU)) * 0.5, z]); } }
  else if (shape === 'drop') { const n = Math.max(2, Math.ceil(L / 0.5)), d = rise || -6; for (let i = 1; i <= n; i++) { const t = i / n; out.push([0, RAIL_Y + d * (t * t * (3 - 2 * t)), t * L]); } }
  return out;
}
function ribbonMesh(part, kit) {
  const F = VF(kit); const g = kit.group(); const pts = ribbonPts(part.props || {}); const V3s = pts.map((p) => V(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(V3s); const segs = Math.min(400, Math.max(8, V3s.length * 2));
  const tube = kit.mesh(new THREE.TubeGeometry(curve, segs, 0.1, 8, false), glowM(kit, neonOf(part.props?.neon, 'cyan'), 0.9)); tube.castShadow = false; g.add(tube);
  const core = kit.mesh(new THREE.TubeGeometry(curve, segs, 0.045, 6, false), glowM(kit, 'white', 1)); core.castShadow = false; core.position.y = 0.02; g.add(core);
  // posts every ~4 m down to the part's base (or to 0.6 m below the rail when the rail climbs high)
  const step = Math.max(1, Math.round(4 / 0.5)); const minY = Math.min(...pts.map((p) => p[1]));
  for (let i = 0; i < pts.length; i += step) { const [x, y, z] = pts[i]; const base = y - minY > 6 ? y - 1.2 : Math.min(0, minY - RAIL_Y); const h = Math.max(0.3, y - 0.08 - base); const post = F.panel(0.22, h, 0.22, 'asphalt', 0.04); post.position.set(x, base, z); g.add(post); const cap = kit.box(0.26, 0.08, 0.26, glowM(kit, 'magenta')); cap.position.set(x, y - 0.16, z); cap.castShadow = false; g.add(cap); }
  for (const [x, y, z] of [pts[0], pts[pts.length - 1]]) { const c = kit.sphere(0.16, glowM(kit, 'acid', 1.2)); c.position.set(x, y - 0.16, z); c.castShadow = false; g.add(c); }
  if (part.props?.oneWay) for (let i = step >> 1; i < pts.length - 1; i += step) { const [x, y, z] = pts[i], [x2, , z2] = pts[i + 1]; const a = kit.cone(0.14, 0.3, glowM(kit, 'acid'), 3); a.rotation.set(Math.PI / 2, 0, 0); const h = kit.group(); h.add(a); h.position.set(x, y + 0.22, z); h.rotation.y = Math.atan2(x2 - x, z2 - z); g.add(h); }
  return g;
}
class Ribbon extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.isVoltRail = true; this.mountable = true; this.usesJump = true; this.seatOffset = [0, RAIL_Y, 0]; this.seatYaw = 0;
    const pts = ribbonPts(part.props || {}); this.path = makePath({ pts, curve: 'line' }); this.L = Math.max(0.5, this.path.length);
    this.minV = clamp(num(part, 'speed', 10), 4, 30); this.oneWay = bool(part, 'oneWay', false); this.sw = str(part, 'switch', '');
    this.s = 0; this.sgn = 1; this.v = 0; this.cd = 0; this.vel = new THREE.Vector3(); this._grab = false; this._q = new THREE.Vector3(); this._t = new THREE.Vector3(); this.sparkT = 0;
    this.samples = []; for (let s = 0; s <= this.L + 1e-6; s += 0.5) { const q = this.path.at(Math.min(s, this.L), new THREE.Vector3()); this.samples.push({ s: Math.min(s, this.L), q }); }
  }
  get riding() { const p = this.player; return !!p && p.mounted === this; }
  // world point + unit tangent (local path tangent rotated by the part yaw) at s
  worldAt(s, out = _a) { return toWorld(this, this.path.at(clamp(s, 0, this.L), this._q), out); }
  worldTan(s, out = _b) { const t = this.path.tangentAt(clamp(s, 0, this.L), this._t); const c = Math.cos(this.yaw), sn = Math.sin(this.yaw); return out.set(t.x * c + t.z * sn, t.y, -t.x * sn + t.z * c); }
  seat() { const q = this.path.at(clamp(this.s, 0, this.L), this._q); this.seatOffset[0] = q.x; this.seatOffset[1] = q.y + 0.05; this.seatOffset[2] = q.z; const t = this.path.tangentAt(clamp(this.s, 0, this.L), this._t); this.seatYaw = Math.atan2(t.x * this.sgn, t.z * this.sgn); }
  drive() { /* slides by itself */ }
  takeOver(p, atStart, v) { this.s = atStart ? 0.05 : this.L - 0.05; this.sgn = atStart ? 1 : -1; this.v = Math.max(this.minV, v); this._grab = true; this.cd = 0; try { p.mount(this); } catch (e) { console.error(e); } }
  onMount(p) { if (!this._grab) { const a = this.worldAt(0, _c).distanceTo(p.pos), b = this.worldAt(this.L, _a).distanceTo(p.pos); this.s = a < b ? 0.05 : this.L - 0.05; this.sgn = a < b || this.oneWay ? 1 : -1; this.v = this.minV; }
    this._grab = false; this.seat(); this.sfx('land', { pitch: 1.6 }); addFlow(this.ctx, 12, 'grind'); }
  onDismount() { this.cd = 0.4; this.vel.set(0, 0, 0); }
  // the next rail at our end (lean picks a branch; else the Switch channel / the straightest)
  nextRail(endS) {
    const E = this.worldAt(endS, new THREE.Vector3()); const T = this.worldTan(endS, new THREE.Vector3()).multiplyScalar(this.sgn); const cands = [];
    for (const e of this.ctx.world?.entities || []) {
      if (!e?.isVoltRail || e === this || e.alive === false) continue;
      for (const atStart of [true, false]) { if (!atStart && e.oneWay) continue; const s = atStart ? 0 : e.L; const P = e.worldAt(s, new THREE.Vector3()); if (P.distanceTo(E) > 1.5) continue; const t = e.worldTan(s, new THREE.Vector3()).multiplyScalar(atStart ? 1 : -1); if (t.x * T.x + t.z * T.z < -0.2) continue; cands.push({ e, atStart, t }); }
    }
    if (!cands.length) return null; if (cands.length === 1) return cands[0];
    const right = (c) => c.t.x * -T.z + c.t.z * T.x; const lean = this.ctx.input?.move?.x ?? 0;
    cands.sort((a, b) => right(a) - right(b));
    if (Math.abs(lean) > 0.3) return lean > 0 ? cands[cands.length - 1] : cands[0];
    if (this.sw) return sigGet(this.ctx, this.sw) ? cands[cands.length - 1] : cands[0];
    return cands.reduce((b, c) => (c.t.x * T.x + c.t.z * T.z > b.t.x * T.x + b.t.z * T.z ? c : b));
  }
  step(dt) {
    tickFlow(this.ctx, dt); const p = this.player; this.cd -= dt;
    if (!this.riding) {
      if (!live(p) || this.cd > 0 || p.mounted || p.grounded || (p.vel?.y ?? 0) > 1 || !p.mount) return;
      const l = this.playerLocal(); if (!l) return; let best = null, bd = 1e9;
      for (const sm of this.samples) { const d = (sm.q.x - l.x) ** 2 + (sm.q.z - l.z) ** 2; if (d < bd) { bd = d; best = sm; } }
      if (!best || bd > 0.8 * 0.8) return; const dy = l.y - best.q.y; if (dy < -0.5 || dy > 0.75) return;
      if (best.s < 0.1 || best.s > this.L - 0.1) return;
      const t = this.worldTan(best.s); const along = (p.vel?.x ?? 0) * t.x + (p.vel?.z ?? 0) * t.z;
      this.sgn = this.oneWay ? 1 : Math.abs(along) > 1 ? Math.sign(along) : Math.sin(p.yaw ?? 0) * t.x + Math.cos(p.yaw ?? 0) * t.z >= 0 ? 1 : -1;
      if (this.oneWay && along < -2) return;
      this.v = Math.max(this.minV, Math.abs(along) * 1.1); this.s = best.s; this._grab = true;
      try { p.mount(this); } catch (e) { console.error(e); }
      this.burst('sparkle', this.worldAt(best.s, _c).clone(), { count: 10, color: C.cyan, speed: 4 });
      return;
    }
    const t = this.worldTan(this.s); const slope = -t.y * this.sgn; const wax = boosted(p, this.ctx, 'voltWaxUntil') ? 1.3 : 1; this.v = clamp(this.v + slope * 26 * dt - 0.3 * dt, 4 * wax, 32 * wax); if (wax > 1 && this.v < this.minV * wax) this.v = this.minV * wax;
    this.s += this.sgn * this.v * dt; this.vel.copy(t).multiplyScalar(this.v * this.sgn);
    const end = this.s >= this.L || this.s <= 0; this.s = clamp(this.s, 0, this.L); this.seat();
    if ((this.sparkT -= dt) <= 0) { this.sparkT = 0.035; this.burst('sparkle', this.worldAt(this.s, _c).clone(), { count: 1, color: (Math.floor(this.t * 30) % 2) ? C.cyan : C.magenta, speed: 4 }); }
    const jump = this.ctx.input?.jump?.pressed;
    if (end && !jump) { const nx = this.nextRail(this.sgn > 0 ? this.L : 0); if (nx) { const v = this.v; this.cd = 0.3; try { p.dismount(true); } catch (e) { /* */ } nx.e.takeOver(p, nx.atStart, v); addFlow(this.ctx, 4, 'grind'); return; } }
    if (jump || end) { const v = this.vel.clone(); v.y = Math.max(0, v.y) + (jump ? 13 : 6); launchPlayer(p, v); this.cd = 0.45; this.sfx(jump ? 'jump2' : 'jump', { pitch: 1.2 }); addFlow(this.ctx, 6, 'grind'); }
  }
}
const grindRibbon = M({ id: 'volt_grind_ribbon', fitSolids: 'replace', label: 'Grind Ribbon', size: [6, 1.4, 12], tags: ['grind', 'rail', 'flow', 'curve', 'network', 'junction'],
  description: 'A neon grind rail of any shape (arc, S-curve, helix, wave, drop). Land on it to grind; speed builds downhill. At its end it hands you to any ribbon starting within 1.5 m: chain them into networks, loops and junctions (lean left / right at a fork). {jump} launches off',
  props: { shape: SEL('Shape', ['line', 'arc', 's-curve', 'helix', 'wave', 'drop'], 'arc', 'Path shape (starts at the part, heading local +Z)'), length: N('Length (m)', 12, 2, 120, 0.5, 'Line / wave / drop length'), turn: N('Turn (deg)', 90, -720, 720, 5, 'Arc / S-curve / helix turn; positive turns left'),
    radius: N('Radius (m)', 8, 2, 60, 0.5, 'Arc / helix radius'), rise: N('Rise (m)', 0, -40, 40, 0.25, 'Height gained (helix: total climb; wave: bump height; drop: height lost)'), turns: N('Helix turns', 1, 0.25, 6, 0.25, 'Full turns of a helix'),
    speed: N('Min speed (m/s)', 10, 4, 30, 1, 'Slowest grind speed'), oneWay: { type: 'bool', label: 'One way', default: false, tip: 'Only rideable toward its end (arrows)' }, switch: { type: 'channel', label: 'Switch channel', default: '', tip: 'At a fork with no lean: ON takes the right branch, OFF the left' },
    neon: SEL('Neon', ['cyan', 'magenta', 'acid', 'violet'], 'cyan', 'Glow colour') },
  colliders: () => [cyl(0.2, 0.9, [0, 0, 0])], buildMesh: ribbonMesh, create: (p, c) => new Ribbon(p, c),
  editorGizmo: (part) => { const pts = ribbonPts(part.props || {}).map((q) => new THREE.Vector3(q[0], q[1] + 0.2, q[2])); return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe8ff3a, depthTest: false })); } });

// =====================================================================================================================
// Launch Kicker: a ramp at the end of a rail line; arrive fast and it throws you up by ratio x your speed
// =====================================================================================================================
class Kicker extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ratio = clamp(num(part, 'ratio', 0.9), 0.2, 2); this.min = clamp(num(part, 'min', 7), 2, 30); this.cd = 0; }
  step(dt) {
    tickFlow(this.ctx, dt); this.cd -= dt; const p = this.player; const l = this.playerLocal(); if (!live(p) || !l || this.cd > 0) return;
    if (Math.abs(l.x) > 1.5 || l.z < 0.6 || l.z > 3.2 || l.y < -0.2 || l.y > 1.8) return;
    const f = _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const sp = (p.mounted?.vel ? p.mounted.vel.x * f.x + p.mounted.vel.z * f.z : (p.vel?.x ?? 0) * f.x + (p.vel?.z ?? 0) * f.z);
    if (sp < this.min) return; this.cd = 0.8; const up = clamp(sp * this.ratio, 9, 30);
    launchPlayer(p, V(f.x * sp * 0.8, up, f.z * sp * 0.8), 260); this.sfx('spring', { pitch: 1.2 }); this.burst('sparkle', p.pos.clone(), { count: 14, color: C.acid }); addFlow(this.ctx, 10, 'kick');
  }
}
const kicker = M({ id: 'volt_launch_kicker', label: 'Launch Kicker', size: [3, 1.4, 3.4], tags: ['ramp', 'kicker', 'launch', 'flow', 'speed'],
  description: 'A neon kicker ramp. Hit it fast (running, grinding off a rail, on a board) and it throws you up: the faster you come, the higher you fly',
  props: { ratio: N('Height per speed', 0.9, 0.2, 2, 0.05, 'Launch speed up = your speed x this'), min: N('Min speed (m/s)', 7, 2, 30, 0.5, 'Slower than this rolls up it like a ramp') },
  buildMesh(part, kit) { const g = kit.group(); const F = VF(kit); const w = kit.wedge ? kit.wedge(3, 1.4, 3.4, C.asphalt) : F.panel(3, 1.4, 3.4, 'asphalt'); g.add(w); g.add(neonBar(kit, V(-1.5, 0.02, -1.7), V(-1.5, 1.42, 1.7), 'acid', 0.07)); g.add(neonBar(kit, V(1.5, 0.02, -1.7), V(1.5, 1.42, 1.7), 'acid', 0.07));
    for (let i = 0; i < 4; i++) { const z = -1.2 + i * 0.8; const y = ((z + 1.7) / 3.4) * 1.4 + 0.03; const c = kit.box(1.6, 0.03, 0.12, glowM(kit, i % 2 ? 'magenta' : 'cyan')); c.position.set(0, y, z); c.rotation.x = -Math.atan2(1.4, 3.4); c.castShadow = false; g.add(c); } return g; },
  colliders: () => [{ shape: 'surface', offset: [0, 0, 0], half: [1.5, 1.7], h: 1.4, top: (u, v) => (v + 1) / 2, flags: {} }], create: (p, c) => new Kicker(p, c) });

// =====================================================================================================================
// Wall-Run Tower: four wall-run faces, corner carry, climbing runs, ledge rings every `ledges` floors, kick off with {jump}
// =====================================================================================================================
const towerDims = (part) => ({ W: clamp(num(part, 'width', 6), 3, 20), F: clamp(Math.round(num(part, 'floors', 6)), 2, 30), every: clamp(Math.round(num(part, 'ledges', 2)), 1, 30) });
class Tower extends Mech {
  constructor(part, ctx) { super(part, ctx); const d = towerDims(part); this.W = d.W; this.H = d.F * 4; this.climb = clamp(num(part, 'climb', 2.6), 0, 8); this.maxT = clamp(num(part, 'runTime', 3), 0.5, 10); this.runT = 0; this.on = false; this.ext = new THREE.Vector3(); this.kickCd = 0; }
  step(dt) {
    tickFlow(this.ctx, dt); const p = this.player; this.kickCd -= dt; if (!live(p) || p.mounted) { this.on = false; return; }
    if (p.grounded) this.runT = 0;
    const l = this.playerLocal(); const h = this.W / 2; let face = -1; let run = false;
    if (l && l.y > -0.5 && l.y < this.H + 0.5 && !p.grounded) {
      const ax = Math.abs(l.x), az = Math.abs(l.z);
      if (az >= h && az < h + 1.2 && ax <= h + 0.3) face = l.z > 0 ? 0 : 2; else if (ax >= h && ax < h + 1.2 && az <= h + 0.3) face = l.x > 0 ? 1 : 3;
    }
    if (face >= 0) {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const lvx = (p.vel?.x ?? 0) * c - (p.vel?.z ?? 0) * s, lvz = (p.vel?.x ?? 0) * s + (p.vel?.z ?? 0) * c; // local velocity
      const alongX = face % 2 === 0; const along = alongX ? lvx : lvz; const suitK = boosted(p, this.ctx, 'voltGripUntil') ? 2 : 1;
      if (Math.abs(along) > 3 && this.runT < this.maxT * suitK) {
        run = true; this.runT += dt; const sg = Math.sign(along);
        // corner carry: reaching the end of this face while running round it puts you on the next face, same speed
        const pos = alongX ? l.x : l.z; if (Math.abs(pos) > h - 0.15 && Math.sign(pos) === sg) {
          const out = face === 0 || face === 1 ? 1 : -1; const sp = Math.max(6, Math.abs(along)); let nx, nz, vx, vz;
          if (alongX) { nx = sg * (h + 0.55); nz = out * (h - 0.4); vx = 0; vz = -out * sp; } else { nz = sg * (h + 0.55); nx = out * (h - 0.4); vz = 0; vx = -out * sp; }
          const w = toWorld(this, V(nx, l.y, nz)); p.pos.x = w.x; p.pos.z = w.z; p._apiMoved = true; p.vel.x = vx * c + vz * s; p.vel.z = -vx * s + vz * c; this.sfx('whoosh', { pitch: 1.5 }); addFlow(this.ctx, 6, 'wallrun');
        } else {
          const fx = alongX ? sg : 0, fz = alongX ? 0 : sg; const wx = fx * c + fz * s, wz = -fx * s + fz * c; p.addExternalVelocity?.(this.ext.set(wx * 3, 0, wz * 3));
          // hug the wall slightly so the run does not drift off
          const nX = face === 1 ? 1 : face === 3 ? -1 : 0, nZ = face === 0 ? 1 : face === 2 ? -1 : 0; const d = (alongX ? Math.abs(l.z) : Math.abs(l.x)) - h - 0.5; if (d > 0.1) p.addExternalVelocity?.(this.ext.set(-(nX * c + nZ * s) * 2, 0, -(-nX * s + nZ * c) * 2));
        }
        if ((p.vel?.y ?? 0) < this.climb) p.vel.y = this.climb;
        if (this.ctx.input?.jump?.pressed && this.kickCd <= 0) { this.kickCd = 0.4; const nX = face === 1 ? 1 : face === 3 ? -1 : 0, nZ = face === 0 ? 1 : face === 2 ? -1 : 0; launchPlayer(p, V((nX * c + nZ * s) * 7, 12, (-nX * s + nZ * c) * 7), 220); this.sfx('jump2'); run = false; }
        if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.06; this.burst('sparkle', p.pos.clone().setY(p.pos.y + 0.8), { count: 1, color: C.cyan }); }
      }
    }
    if (run && !this.on) { addFlow(this.ctx, 10, 'wallrun'); this.sfx('whoosh', { pitch: 1.3 }); }
    this.on = run;
  }
}
function towerMesh(part, kit) {
  const { W, F: floors, every } = towerDims(part); const H = floors * 4; const F = VF(kit); const g = kit.group();
  const core = F.panel(W, H, W, 'asphalt', 0.08); g.add(core);
  const win = windowTex(); const lo = glowM(kit, 'magenta', 0.5), hi = glowM(kit, 'acid', 1.1);
  for (let f = 0; f < 4; f++) { const s = kit.group(); s.rotation.y = (f * Math.PI) / 2; g.add(s);
    if (win) { const m = texPlane(kit, W - 0.6, H - 0.6, win); m.material = basicMat(win, { color: 0x9aa0c0 }); m.position.set(0, H / 2, W / 2 + 0.02); s.add(m); }
    for (let fl = 0; fl < floors; fl++) for (let i = 0; i < 3; i++) { const a = kit.box(0.55, 0.1, 0.05, (fl + i) % 2 ? lo : hi); a.position.set(-W / 3 + i * (W / 3), fl * 4 + 2, W / 2 + 0.05); a.rotation.z = 0.5; a.castShadow = false; s.add(a); const b = a.clone(); b.rotation.z = -0.5; b.position.y -= 0.22; s.add(b); }
    s.add(neonBar(kit, V(-W / 2, 0, W / 2 + 0.03), V(-W / 2, H, W / 2 + 0.03), 'cyan', 0.08)); }
  for (let fl = every; fl < floors; fl += every) { const y = fl * 4; for (let f = 0; f < 4; f++) { const s = kit.group(); s.rotation.y = (f * Math.PI) / 2; const L = kit.box(W + 2.4, 0.25, 1.2, C.mid); L.position.set(0, y - 0.25, W / 2 + 0.6); s.add(L); const e = kit.box(W + 2.4, 0.06, 0.06, glowM(kit, 'cyan')); e.position.set(0, y - 0.02, W / 2 + 1.2); e.castShadow = false; s.add(e); g.add(s); } }
  const roof = kit.box(W + 0.6, 0.3, W + 0.6, C.dark); roof.position.y = H; g.add(roof); const rim = neonEdges(kit, W + 0.62, 0.32, W + 0.62, 'magenta', 0.06, { verts: false }); rim.position.y = H; g.add(rim);
  return g;
}
const wallrunTower = M({ id: 'volt_wallrun_tower', label: 'Wall-Run Tower', size: [6, 24, 6], tags: ['wall run', 'tower', 'climb', 'flow', 'parkour', 'building'],
  description: 'A neon tower whose four faces are wall-run surfaces: jump alongside while running and you run along it AND climb, carried round every corner. Rest on the ledge rings, then chain the next run. {jump} kicks off the wall. The Circuit Suit doubles the run time',
  props: { width: N('Width (m)', 6, 3, 20, 0.5, 'Side length'), floors: N('Floors', 6, 2, 30, 1, '4 m each'), ledges: N('Ledge ring every (floors)', 2, 1, 30, 1, 'A rest ledge round the tower'), climb: N('Climb (m/s)', 2.6, 0, 8, 0.1, 'Upward speed while running'), runTime: N('Run time (s)', 3, 0.5, 10, 0.25, 'Longest run before you must land') },
  sizeFor: (part) => { const d = towerDims(part); return [d.W, d.F * 4, d.W]; },
  colliders: (part) => { const { W, F: floors, every } = towerDims(part); const out = [box(W, floors * 4 + 0.3, W)]; for (let fl = every; fl < floors; fl += every) { const y = fl * 4 - 0.25; out.push(oneWay(W + 2.4, 0.25, 1.2, [0, y, W / 2 + 0.6]), oneWay(W + 2.4, 0.25, 1.2, [0, y, -W / 2 - 0.6]), oneWay(1.2, 0.25, W, [W / 2 + 0.6, y, 0]), oneWay(1.2, 0.25, W, [-W / 2 - 0.6, y, 0])); } return out; },
  buildMesh: towerMesh, create: (p, c) => new Tower(p, c) });

// =====================================================================================================================
// Up-Run Strip: jump into it and you sprint straight up its face for `runTime` s; {jump} kicks you off backwards
// =====================================================================================================================
class UpRun extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = clamp(num(part, 'height', 8), 2, 40); this.maxT = clamp(num(part, 'runTime', 1.1), 0.2, 5); this.speed = clamp(num(part, 'speed', 9), 3, 20); this.runT = 0; this.used = false; this.on = false; }
  step(dt) {
    tickFlow(this.ctx, dt); const p = this.player; if (!live(p) || p.mounted) return; if (p.grounded) { this.used = false; this.runT = 0; }
    const l = this.playerLocal(); const suitK = boosted(p, this.ctx, 'voltGripUntil') ? 2 : 1;
    const by = l && Math.abs(l.x) < 1.1 && l.z > 0.15 && l.z < 1.1 && l.y > -0.5 && l.y < this.H - 0.6 && !p.grounded;
    let run = false; if (by && !this.used && this.runT < this.maxT * suitK) { run = true; this.runT += dt; p.vel.y = Math.max(p.vel.y, this.speed); const c = Math.cos(this.yaw), s = Math.sin(this.yaw); p.vel.x = -s * 0.8; p.vel.z = -c * 0.8; p.yaw = this.yaw + Math.PI;
      if (this.ctx.input?.jump?.pressed) { this.used = true; launchPlayer(p, V(s * 8, 11, c * 8), 240); this.sfx('jump2'); addFlow(this.ctx, 8, 'wallkick'); run = false; }
      if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.05; this.burst('sparkle', p.pos.clone(), { count: 1, color: C.acid }); } }
    else if (this.on && !this.used) this.used = true;
    if (run && !this.on) { addFlow(this.ctx, 8, 'uprun'); this.sfx('whoosh', { pitch: 1.6 }); }
    this.on = run;
  }
}
const uprun = M({ id: 'volt_uprun_strip', label: 'Up-Run Strip', size: [2.2, 8, 0.4], tags: ['wall run', 'vertical', 'climb', 'wall kick', 'flow'],
  description: 'A tall striped strip on a wall: jump into it and you sprint straight UP its face for a moment; press {jump} to kick off backwards (great between two facing strips). Once per jump',
  props: { height: N('Height (m)', 8, 2, 40, 0.5, 'Strip height'), runTime: N('Run time (s)', 1.1, 0.2, 5, 0.1, 'How long the up-run lasts'), speed: N('Run speed (m/s)', 9, 3, 20, 0.5, 'Upward speed') },
  sizeFor: (part) => [2.2, clamp(num(part, 'height', 8), 2, 40), 0.4],
  buildMesh(part, kit) { const H = clamp(num(part, 'height', 8), 2, 40); const g = kit.group(); g.add(VF(kit).panel(2.2, H, 0.4, 'asphalt', 0.05)); const n = Math.floor(H / 0.8);
    for (let i = 0; i < n; i++) { for (const sx of [-1, 1]) { const a = kit.box(0.7, 0.1, 0.05, glowM(kit, i % 2 ? 'magenta' : 'acid', 0.9)); a.position.set(sx * 0.3, 0.4 + i * 0.8, 0.22); a.rotation.z = sx * 0.6; a.castShadow = false; g.add(a); } }
    g.add(neonEdges(kit, 2.22, H, 0.42, 'cyan', 0.05, { bottom: false })); return g; },
  colliders: (part) => [box(2.2, clamp(num(part, 'height', 8), 2, 40), 0.4)], create: (p, c) => new UpRun(p, c) });

// =====================================================================================================================
// Ad Drum: a spinning drum of ads; wall-run on it and its spin carries you round (run against it to hold your place)
// =====================================================================================================================
class Drum extends Mech {
  constructor(part, ctx) { super(part, ctx); this.R = clamp(num(part, 'radius', 3), 1.5, 12); this.H = clamp(num(part, 'height', 6), 2, 30); this.rpm = clamp(num(part, 'rpm', 6), -40, 40); this.ext = new THREE.Vector3(); this.on = false; this.spin = this.refs.spin; }
  step(dt) {
    tickFlow(this.ctx, dt); const w = (this.rpm * TAU) / 60; if (this.spin) this.spin.rotation.y = (this.ctx.time ?? this.t) * w;
    const p = this.player; const l = this.playerLocal(); let run = false;
    if (live(p) && l && !p.mounted && !p.grounded && l.y > -0.5 && l.y < this.H) {
      const r = Math.hypot(l.x, l.z); if (r > this.R && r < this.R + 1.1) {
        const tx = -l.z / r, tz = l.x / r; const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const wtx = tx * c + tz * s, wtz = -tx * s + tz * c;
        const along = (p.vel?.x ?? 0) * wtx + (p.vel?.z ?? 0) * wtz;
        if (Math.abs(along) > 2.5) { run = true; const carry = w * this.R; p.addExternalVelocity?.(this.ext.set(wtx * (carry + Math.sign(along) * 3), 0, wtz * (carry + Math.sign(along) * 3))); if ((p.vel?.y ?? 0) < 0) p.vel.y = Math.max(p.vel.y, -1); }
      }
    }
    if (run && !this.on) { addFlow(this.ctx, 8, 'wallrun'); this.sfx('whoosh', { pitch: 1.2 }); }
    this.on = run;
  }
}
const adDrum = M({ id: 'volt_ad_drum', label: 'Rotating Ad Drum', size: [6, 6, 6], tags: ['wall run', 'spinning', 'billboard', 'drum', 'flow'],
  description: 'A spinning cylinder wrapped in glowing ads. Wall-run on it (jump alongside while running): its spin carries you round with it, or run against it to hold your place. Negative rpm spins the other way',
  props: { radius: N('Radius (m)', 3, 1.5, 12, 0.25, 'Drum radius'), height: N('Height (m)', 6, 2, 30, 0.5, 'Drum height'), rpm: N('Spin (rpm)', 6, -40, 40, 1, 'Turns per minute') },
  sizeFor: (part) => { const R = clamp(num(part, 'radius', 3), 1.5, 12); return [2 * R, clamp(num(part, 'height', 6), 2, 30), 2 * R]; },
  buildMesh(part, kit) { const R = clamp(num(part, 'radius', 3), 1.5, 12), H = clamp(num(part, 'height', 6), 2, 30); const g = kit.group(); const spin = kit.group(); g.add(spin);
    spin.add(kit.cyl(R, R, H, C.asphalt, 28)); const n = Math.max(4, Math.round((TAU * R) / 3));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const tex = adTex(i); const pl = tex ? texPlane(kit, (TAU * R) / n * 0.86, Math.min(H - 1, 3), tex) : kit.box(2, 2, 0.05, C.magenta); pl.position.set(Math.sin(a) * (R + 0.03), H / 2, Math.cos(a) * (R + 0.03)); pl.rotation.y = a; spin.add(pl); }
    for (const y of [0.15, H - 0.15]) { const ring = neonRing(kit, R + 0.04, 0.06, y < 1 ? 'cyan' : 'magenta', 40); ring.position.y = y; g.add(ring); }
    g.add(kit.cyl(R * 0.4, R * 0.5, 0.4, C.dark, 16)); g.userData.refs = { spin }; return g; },
  colliders: (part) => [cyl(clamp(num(part, 'radius', 3), 1.5, 12), clamp(num(part, 'height', 6), 2, 30))], create: (p, c) => new Drum(p, c) });

// =====================================================================================================================
// Flow Gate: open only while your Flow has `need` pips (speed is the key); Data Stream: a lift column that needs Flow
// =====================================================================================================================
class FlowGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = clamp(Math.round(num(part, 'need', 3)), 1, 5); this.open = null; this.k = 0; }
  step(dt) {
    tickFlow(this.ctx, dt); const pips = flowPips(this.ctx); const o = pips >= this.need; if (o !== this.open) { this.open = o; this.setColEnabled(0, !o); if (this.t > 0.1) this.sfx(o ? 'door' : 'switch', { pitch: o ? 1.4 : 0.7 }); }
    this.k += ((o ? 1 : 0) - this.k) * Math.min(1, dt * 10); const { door, pips: P } = this.refs; if (door) { door.position.y = this.k * 3.4; door.visible = this.k < 0.98; }
    if (P) P.children.forEach((m, i) => { m.visible = i < this.need; m.material = i < pips ? this.refs.on : this.refs.off; });
  }
}
const flowGate = M({ id: 'volt_flow_gate', label: 'Flow Gate', size: [4, 4.4, 0.8], tags: ['door', 'gate', 'flow', 'speed', 'key'],
  description: 'A neon shutter that is open ONLY while your Flow meter has enough pips (shown on its frame). Grind, wall-run and keep moving to build Flow, then blast through before it drains. Flow is the key',
  props: { need: N('Flow pips needed', 3, 1, 5, 1, 'Pips of Flow (each is 20 Flow)') },
  buildMesh(part, kit) { const need = clamp(Math.round(num(part, 'need', 3)), 1, 5); const F = VF(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const post = F.panel(0.5, 4.4, 0.8, 'asphalt', 0.06); post.position.x = sx * 1.75; g.add(post); }
    const top = F.panel(4, 0.6, 0.8, 'asphalt', 0.06); top.position.y = 3.8; g.add(top);
    const door = kit.group(); const d = kit.box(3, 3.4, 0.12, ghostM(kit, 'magenta', 0.5)); door.add(d); for (let i = 0; i < 6; i++) { const s = kit.box(3, 0.05, 0.14, glowM(kit, 'magenta')); s.position.y = 0.3 + i * 0.55; s.castShadow = false; door.add(s); } g.add(door);
    const on = glowM(kit, 'acid', 1.3), off = glowM(kit, 'mid', 0.2); const pips = kit.group(); for (let i = 0; i < 5; i++) { const m = kit.box(0.45, 0.22, 0.05, i < need ? off : off); m.position.set(-1.1 + i * 0.55, 4.05, 0.43); m.visible = i < need; m.castShadow = false; pips.add(m); } g.add(pips);
    g.userData.refs = { door, pips, on, off }; return g; },
  colliders: () => [box(3, 3.4, 0.3), box(0.5, 4.4, 0.8, [-1.75, 0, 0]), box(0.5, 4.4, 0.8, [1.75, 0, 0]), box(4, 0.6, 0.8, [0, 3.8, 0])], create: (p, c) => new FlowGate(p, c) });

class DataStream extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = clamp(Math.round(num(part, 'need', 2)), 0, 5); this.H = clamp(num(part, 'height', 14), 3, 60); this.up = clamp(num(part, 'speed', 12), 4, 30); }
  step(dt) {
    tickFlow(this.ctx, dt); const on = flowPips(this.ctx) >= this.need || this.player?.suit?.id === 'volt_circuit'; const { col, rings } = this.refs; if (col) col.material = on ? this.refs.hi : this.refs.lo;
    if (rings) rings.children.forEach((r, i) => { r.position.y = ((this.t * (on ? 6 : 1.5) + i * (this.H / rings.children.length)) % this.H); });
    const p = this.player; const l = this.playerLocal(); if (!on || !live(p) || !l || p.mounted) return;
    if (Math.hypot(l.x, l.z) < 1.1 && l.y > -0.3 && l.y < this.H) { p.vel.y = Math.max(p.vel.y, l.y > this.H - 1.5 ? 6 : this.up); if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.05; this.burst('sparkle', p.pos.clone(), { count: 2, color: C.cyan }); } if (!this._in) addFlow(this.ctx, 5, 'stream'); this._in = true; } else this._in = false;
  }
}
const dataStream = M({ id: 'volt_data_stream', label: 'Data Stream', size: [2.4, 14, 2.4], tags: ['lift', 'column', 'flow', 'updraft'],
  description: 'A column of streaming light. While your Flow has enough pips (or you wear the Circuit Suit) it lifts you straight up as a digital streak; without the Flow it is just pretty',
  props: { need: N('Flow pips needed', 2, 0, 5, 1, '0 = always on'), height: N('Height (m)', 14, 3, 60, 0.5, 'Column height'), speed: N('Lift (m/s)', 12, 4, 30, 0.5, 'Rise speed') },
  sizeFor: (part) => [2.4, clamp(num(part, 'height', 14), 3, 60), 2.4],
  buildMesh(part, kit) { const H = clamp(num(part, 'height', 14), 3, 60); const g = kit.group(); const lo = ghostM(kit, 'cyan', 0.12), hi = ghostM(kit, 'cyan', 0.32);
    const col = kit.cyl(1.1, 1.1, H, lo, 20); col.castShadow = false; g.add(col); g.add(VF(kit).panel(2.6, 0.3, 2.6, 'asphalt', 0.08)); const base = neonRing(kit, 1.15, 0.05, 'cyan'); base.position.y = 0.32; g.add(base);
    const rings = kit.group(); for (let i = 0; i < 5; i++) { const r = neonRing(kit, 1.05, 0.03, i % 2 ? 'cyan' : 'acid', 24); rings.add(r); } g.add(rings); g.userData.refs = { col, rings, lo, hi }; return g; },
  colliders: () => [box(2.6, 0.3, 2.6)], create: (p, c) => new DataStream(p, c) });

// =====================================================================================================================
// Beat Lasers: `beams` beams across a corridor (along local +Z), lit by a step pattern on the music (digit = that beam, a = all)
// =====================================================================================================================
const lasPat = (s) => { const t = String(s ?? '0.1.2.3.').toLowerCase().replace(/[^0-9a.\-]/g, '').replace(/-/g, '.').slice(0, 32); return t.length ? t : '0.1.2.3.'; };
class BeatLasers extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = clamp(Math.round(num(part, 'beams', 4)), 1, 10); this.gap = clamp(num(part, 'spacing', 2), 0.8, 8); this.W = clamp(num(part, 'width', 5), 1, 20); this.pat = lasPat(part.props?.pattern); this.spb = clamp(Math.round(num(part, 'stepsPerBeat', 1)), 1, 4); this.cd = 0; this.lit = []; }
  litAt(step) { const c = this.pat[step % this.pat.length]; const out = new Array(this.n).fill(false); if (c === 'a') out.fill(true); else if (c >= '0' && c <= '9' && +c < this.n) out[+c] = true; return out; }
  step(dt) {
    const st = beatsOf(this.ctx) * this.spb; const i = Math.floor(st), f = st - i; const now = this.litAt(i), next = this.litAt(i + 1); this.lit = now; this.cd -= dt;
    (this.refs.beams || []).forEach((b, k) => { const on = now[k] && f < 0.8; b.material = on ? this.refs.hot : next[k] && f > 0.5 ? this.refs.warm : this.refs.cold; b.scale.y = on ? 1 : 0.4; });
    const l = this.playerLocal(); if (!l || this.cd > 0 || !live(this.player)) return;
    for (let k = 0; k < this.n; k++) { if (!now[k] || f >= 0.8) continue; const z = k * this.gap; if (Math.abs(l.z - z) < 0.35 && Math.abs(l.x) < this.W / 2 && l.y < 1.25 && l.y > -1.4) { this.cd = 1; try { this.player.hurt?.(1, { from: this.world(l.x, 1, z - 1) }); } catch (e) { /* */ } this.sfx('zap'); break; } }
  }
}
const beatLasers = M({ id: 'volt_beat_lasers', label: 'Beat Lasers', size: [6, 2, 8], tags: ['laser', 'beat', 'music', 'rhythm', 'hazard'],
  description: 'A row of laser beams across a corridor (one every few metres along local +Z), each firing at hip height on its steps of a drum pattern locked to the level music (digits = that beam, a = all, . = rest). The next beam glows dim first. Hop them on the beat',
  props: { beams: N('Beams', 4, 1, 10, 1, 'Number of beams'), spacing: N('Spacing (m)', 2, 0.8, 8, 0.25, 'Distance between beams'), width: N('Width (m)', 5, 1, 20, 0.5, 'Corridor width'), pattern: { type: 'text', label: 'Pattern', default: '0.1.2.3.', tip: 'One character per step: 0-9 fires that beam, a fires all, . rests' }, stepsPerBeat: N('Steps per beat', 1, 1, 4, 1, 'Pattern speed') },
  sizeFor: (part) => [clamp(num(part, 'width', 5), 1, 20) + 1, 2, clamp(Math.round(num(part, 'beams', 4)), 1, 10) * clamp(num(part, 'spacing', 2), 0.8, 8)],
  buildMesh(part, kit) { const n = clamp(Math.round(num(part, 'beams', 4)), 1, 10), gap = clamp(num(part, 'spacing', 2), 0.8, 8), W = clamp(num(part, 'width', 5), 1, 20); const g = kit.group(); const beams = [];
    const hot = glowM(kit, 'red', 1.8), warm = ghostM(kit, 'red', 0.35), cold = ghostM(kit, 'red', 0.08);
    for (let k = 0; k < n; k++) { const z = k * gap; for (const sx of [-1, 1]) { const e = VF(kit).panel(0.4, 1.6, 0.4, 'asphalt', 0.06); e.position.set(sx * (W / 2 + 0.2), 0, z); g.add(e); const lens = kit.box(0.1, 0.18, 0.18, glowM(kit, 'red')); lens.position.set(sx * (W / 2), 0.85, z); g.add(lens); }
      const b = kit.box(W, 0.07, 0.07, cold); b.position.set(0, 0.9, z); b.castShadow = false; g.add(b); beams.push(b); }
    g.userData.refs = { beams, hot, warm, cold }; return g; },
  colliders: (part) => { const n = clamp(Math.round(num(part, 'beams', 4)), 1, 10), gap = clamp(num(part, 'spacing', 2), 0.8, 8), W = clamp(num(part, 'width', 5), 1, 20); const out = []; for (let k = 0; k < n; k++) for (const sx of [-1, 1]) out.push(box(0.4, 1.6, 0.4, [sx * (W / 2 + 0.2), 0, k * gap])); return out; },
  create: (p, c) => new BeatLasers(p, c) });

// =====================================================================================================================
// Beat Tiles: a row of floor tiles along local +Z in two colours; cyan tiles are solid on even beats, magenta on odd ones
// =====================================================================================================================
class BeatTiles extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = clamp(Math.round(num(part, 'tiles', 6)), 2, 24); this.every = clamp(num(part, 'beats', 1), 0.5, 8); this.solid = []; }
  step(dt) {
    tickFlow(this.ctx, dt); const b = beatsOf(this.ctx) / this.every, k = Math.floor(b), f = b - k;
    for (let i = 0; i < this.n; i++) { const on = (i + k) % 2 === 0; if (this.solid[i] !== on) { this.solid[i] = on; this.setColEnabled(i, on); }
      const m = this.refs.tiles?.[i]; if (m) { m.material = on ? (f > 0.75 ? (Math.floor(f * 16) % 2 ? this.refs.solid[i % 2] : this.refs.ghost[i % 2]) : this.refs.solid[i % 2]) : this.refs.ghost[i % 2]; } }
  }
}
const beatTiles = M({ id: 'volt_beat_tiles', label: 'Beat Tiles', size: [3, 0.4, 12], tags: ['beat', 'platform', 'music', 'rhythm', 'tiles', 'bridge'],
  description: 'A row of glowing floor tiles along local +Z in two colours. Every beat (or every few) they swap: one colour is solid, the other a ghost you fall through. Solid tiles blink just before they go. Hop across in time with the music',
  props: { tiles: N('Tiles', 6, 2, 24, 1, 'Number of tiles (2 m each)'), beats: N('Swap every (beats)', 1, 0.5, 8, 0.5, 'Beats between swaps') },
  sizeFor: (part) => [3, 0.4, clamp(Math.round(num(part, 'tiles', 6)), 2, 24) * 2],
  buildMesh(part, kit) { const n = clamp(Math.round(num(part, 'tiles', 6)), 2, 24); const g = kit.group(); const tiles = [];
    const solid = [glowM(kit, 'cyan', 0.8), glowM(kit, 'magenta', 0.8)], ghost = [ghostM(kit, 'cyan', 0.12), ghostM(kit, 'magenta', 0.12)];
    for (let i = 0; i < n; i++) { const t = kit.box(2.9, 0.35, 1.9, solid[i % 2]); t.position.set(0, -0.35, i * 2 + 1); t.castShadow = false; g.add(t); tiles.push(t); }
    for (const sx of [-1, 1]) g.add(neonBar(kit, V(sx * 1.5, -0.05, 0), V(sx * 1.5, -0.05, n * 2), 'mid', 0.05));
    g.userData.refs = { tiles, solid, ghost }; return g; },
  colliders: (part) => { const n = clamp(Math.round(num(part, 'tiles', 6)), 2, 24); const out = []; for (let i = 0; i < n; i++) out.push(box(2.9, 0.35, 1.9, [0, -0.35, i * 2 + 1])); return out; },
  create: (p, c) => new BeatTiles(p, c) });

export const RAILS = [grindRibbon, kicker, wallrunTower, uprun, adDrum, flowGate, dataStream, beatLasers, beatTiles];
void levelBpm; void chan; void _c;

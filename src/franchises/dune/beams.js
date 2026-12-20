// dune SIGNATURE MECHANIC part 1: LIGHT BEAMS. Sun altars emit sunbeams that are raycast against solid colliders and drawn as
// glowing segments; whatever they hit decides what happens next (entity.beamHit(info) -> continuation beams):
//   Sun Mirror (rotate with E / hit: reflects), Sun Prism (splits), Sun Lens (focus = power 2, tint), Glyph Receiver
//   (sets a channel while lit; all receivers sharing a channel must be lit = AND), Sunlight Bridge (solid while lit),
//   Glass-Sand Wall (melts under a focused beam), Sun Brazier (catches fire), Eclipse Disc (beams fail on a timer).
// Beams burn enemies (light/fire damage; mummies hate it) and are reflected by a player blocking with the Mirror Shield.
import * as THREE from 'three';
import { box, cyl } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, hurtPlayer, liveSet, chanColor, toLocal } from '../../parts/mech_util.js';
import { MASK } from '../../core/constants.js';
import { D, C, beamGeo, beamCoreGeo, glyph, sunDisc, ball, cylC, coneC, torusC, glyphBand } from './models.js';
import { mech, sig, setSig, toast, CH, CH0, NUM, BOOL, SEL, struckBy, linkInteract, unlinkInteract, eclipse, setEclipse } from './common.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
export const BEAM_COLORS = { gold: 0xffd65a, lapis: 0x4f7cff, turq: 0x3ff0dc, red: 0xff5a4a };
const TINTS = ['gold', 'lapis', 'turq', 'red'];
const MAX_SEGS = 14, MAX_LEN = 60;

// ---------------------------------------------------------------- shared beam materials (lazy, never disposed)
const MATS = new Map();
function beamMat(color, core) {
  const k = color + (core ? ':c' : ':g'); let m = MATS.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: core ? 0xfffbe8 : BEAM_COLORS[color] ?? 0xffd65a, transparent: true, opacity: core ? 0.95 : 0.42, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); MATS.set(k, m); }
  return m;
}
let sparkGeo = null;
const spark = () => { if (!sparkGeo) { sparkGeo = new THREE.SphereGeometry(1, 10, 8); sparkGeo.userData.shared = true; } return sparkGeo; };

// Beam renderer: a pool of glow+core cylinders and end sparks living under ctx.root
export class BeamDraw {
  constructor(ctx) { this.ctx = ctx; this.root = new THREE.Group(); this.root.name = 'dune_beams'; (ctx.root || ctx.scene)?.add(this.root); this.segs = []; this.n = 0; }
  _seg(i) {
    let s = this.segs[i];
    if (!s) {
      const glow = new THREE.Mesh(beamGeo(), beamMat('gold', false)); const core = new THREE.Mesh(beamCoreGeo(), beamMat('gold', true)); const sp = new THREE.Mesh(spark(), beamMat('gold', false));
      for (const m of [glow, core, sp]) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; this.root.add(m); }
      s = this.segs[i] = { glow, core, sp };
    }
    return s;
  }
  begin() {
    this.n = 0;
    // Every segment in this pool is expressed in the same raycast frame.
    // Detached meshes need that frame even when it rotates between ticks.
    const frame=this.ctx.worldRef?.gravity?.inFrame;
    if(frame)this.root.quaternion.copy(frame.q);else this.root.quaternion.identity();
  }
  add(a, b, color = 'gold', power = 1, t = 0) {
    if (this.n >= MAX_SEGS) return; const s = this._seg(this.n++);
    _v.subVectors(b, a); const len = _v.length(); if (len < 1e-3) { s.glow.visible = s.core.visible = s.sp.visible = false; return; }
    _v.divideScalar(len); _q.setFromUnitVectors(UP, _v);
    const r = (power > 1 ? 0.2 : 0.13) * (1 + Math.sin(t * 30 + this.n) * 0.08);
    for (const [m, rr] of [[s.glow, r], [s.core, r * 0.38]]) { m.visible = true; m.position.copy(a); m.quaternion.copy(_q); m.scale.set(rr, len, rr); }
    s.glow.material = beamMat(color, false); s.sp.material = beamMat(color, false);
    s.sp.visible = true; s.sp.position.copy(b); s.sp.scale.setScalar(r * 2.2 * (1 + Math.sin(t * 20) * 0.2));
  }
  end() { for (let i = this.n; i < this.segs.length; i++) { const s = this.segs[i]; s.glow.visible = s.core.visible = s.sp.visible = false; } }
  hide() { this.begin(); this.end(); }
  dispose() { this.root.parent?.remove(this.root); this.segs.length = 0; } // geometry/materials are shared
}

// ---------------------------------------------------------------- tracing
const segDist = (a, b, p, outT) => { _u.subVectors(b, a); const L2 = _u.lengthSq() || 1; let t = ((p.x - a.x) * _u.x + (p.y - a.y) * _u.y + (p.z - a.z) * _u.z) / L2; t = Math.max(0, Math.min(1, t)); outT.t = t; return Math.hypot(a.x + _u.x * t - p.x, a.y + _u.y * t - p.y, a.z + _u.z * t - p.z); };
const _tt = { t: 0 };
const burnCd = new WeakMap();
const beamTarget=e=>e.isEnemy&&e.alive!==false&&!e.inactive&&!e.dead&&!e.dying&&!e.isProjectile;
function beamCenter(ctx,e,out,height){
  const gravity=ctx.worldRef?.gravity;
  if(gravity?.aimPoint&&(gravity.inFrame||e.gravityFrame))return gravity.aimPoint(e,height??(e.body?.height??0)*.5,out);
  if(height===undefined&&e.center)return e.center(out);
  return out.copy(e.pos).addScaledVector(UP,height??0);
}
function playerAxes(ctx,p,yaw){
  const heading=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),normal=UP.clone();
  const frame=ctx.worldRef?.gravity?.inFrame;
  for(const a of [heading,normal]){
    if(p.gravityFrame)a.applyQuaternion(p.gravityFrame.q);
    if(frame)a.applyQuaternion(frame.inv);
  }
  return {heading,normal};
}
// Trace one emitter's beam tree. out: BeamDraw. src: emitter entity. Returns number of segments.
export function traceBeams(ctx, src, origin, dir, color, power, draw, opts = {}) {
  const queue = [{ o: origin.clone(), d: dir.clone().normalize(), color, power, ignore: src }]; let n = 0; const t = ctx.time || 0;
  const hitThisTick = opts.hits || null;
  while (queue.length && n < MAX_SEGS) {
    const b = queue.shift(); n++;
    let hit = null; try { hit = ctx.world?.raycast?.(b.o, b.d, MAX_LEN, MASK.SOLID, { ignore: b.ignore }); } catch (e) { hit = null; }
    let end = hit ? hit.point : _w.copy(b.o).addScaledVector(b.d, MAX_LEN).clone(); let dist = hit ? hit.dist : MAX_LEN;
    // player in the way?
    const p = ctx.player; let byPlayer = false;
    if (p && !p.dead && b.ignore !== p) {
      const chest = beamCenter(ctx,p,_w,.9); const d = segDist(b.o, end, chest, _tt);
      if (d < 0.6 && _tt.t * dist > 0.3) { dist = _tt.t * dist; end = b.o.clone().addScaledVector(b.d, dist); byPlayer = true; }
    }
    // enemy in the way? (closest along the segment)
    let foe = null;
    if (opts.foes !== false) {
      const mid = _w.copy(b.o).add(end).multiplyScalar(0.5);
      for (const e of ctx.world?.entitiesInRadius?.(mid, dist / 2 + 1.5, (e) => e!==b.ignore&&beamTarget(e)) || []) {
        const c = beamCenter(ctx,e,new THREE.Vector3()); const rr = (e.body?.radius ?? 0.5) + 0.15; const d = segDist(b.o, end, c, _tt);
        if (d < rr && _tt.t * dist < dist - 0.01 && _tt.t * dist > 0.2) { dist = _tt.t * dist; end = b.o.clone().addScaledVector(b.d, dist); foe = e; byPlayer=false; }
      }
    }
    draw?.add(b.o, end, b.color, b.power, t);
    if (byPlayer) {
      const lo = p.loadout; const shield = lo?.blocking && ctx.equipment?.active === 'dune_mirror_shield';
      if (shield || p._duneMirror > 0) {
        const {heading:nd,normal}=playerAxes(ctx,p,lo?.faceLock??p.yaw);
        // soft auto-aim: bend the reflection toward the nearest foe within 30 deg of where you face (flying bosses!)
        let best = null, bd = 30;
        for (const e of ctx.world?.entitiesInRadius?.(end, 30, beamTarget) || []) {
          const c=beamCenter(ctx,e,new THREE.Vector3());
          const rel=c.clone().sub(end).projectOnPlane(normal),dh=rel.length();
          if(dh<.5||dh>bd||rel.dot(nd)/dh<.86)continue;
          bd=dh;best=c;
        }
        if (best) nd.set(best.x - end.x, best.y - end.y, best.z - end.z).normalize();
        queue.push({ o: end.clone().addScaledVector(nd, 0.6), d: nd, color: b.color, power: b.power, ignore: p });
        if (Math.random() < 0.1) fxSpark(ctx, end, b.color);
      } else if (opts.scorch && (src._scorchCd ?? 0) <= 0) { src._scorchCd = 1; hurtPlayer(ctx, end); }
      continue;
    }
    if (foe) {
      const cd = burnCd.get(foe) ?? 0;
      if (t >= cd) {
        burnCd.set(foe, t + 0.45);
        try { if (typeof foe.onBeam === 'function') foe.onBeam(b, ctx); else foe.onHit?.({ kind: 'fire', element: 'light', damage: b.power, knock: 1, from: ctx.player, dir: b.d.clone(), pos: end.clone() }, ctx); } catch (e) { console.error(e); }
        fxSpark(ctx, end, b.color);
      }
      if (foe.beamThrough) queue.push({ o: end.clone().addScaledVector(b.d, 0.8), d: b.d.clone(), color: b.color, power: b.power, ignore: foe });
      continue;
    }
    if (!hit) continue;
    const owner = hit.collider?.owner;
    if (owner && typeof owner.beamHit === 'function') {
      let next = null; try { next = owner.beamHit({ o: b.o, d: b.d, point: end, normal: hit.normal, color: b.color, power: b.power, src, collider: hit.collider }, ctx); } catch (e) { console.error(e); }
      hitThisTick?.add(owner);
      if (next) for (const nb of next) queue.push({ o: nb.o, d: nb.d.normalize(), color: nb.color ?? b.color, power: nb.power ?? b.power, ignore: owner });
    }
  }
  return n;
}
function fxSpark(ctx, pos, color) { try { ctx.particles?.burst('sparkle', pos.clone(), { count: 3, color: BEAM_COLORS[color] ?? 0xffd65a }); } catch (e) {} }

// ================================================================ SUN ALTAR (emitter)
class SunAltar extends Mech {
  constructor(part, ctx) { super(part, ctx); liveSet(ctx, 'dune_emitter').add(this); this.draw = null; this.acc = 1; this.on = false; this.disc = this.object3D.getObjectByName('disc'); this.cover = this.object3D.getObjectByName('cover'); this.k = 0; }
  emitting(ctx) {
    const ch = str(this.part, 'channel', ''); let on = ch ? sig(ctx, ch) !== bool(this.part, 'invert', false) : true;
    if (on && bool(this.part, 'eclipse', true) && eclipse(ctx).on) on = false;
    const per = num(this.part, 'pulse', 0); if (on && per > 0) on = (this.t % per) < per * 0.6;
    return on;
  }
  step(dt, ctx) {
    if (this._scorchCd > 0) this._scorchCd -= dt;
    const on = this.emitting(ctx); this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 6);
    if (this.disc) { this.disc.rotation.z += dt * (0.5 + this.k * 2); this.disc.scale.setScalar(0.75 + this.k * 0.25); }
    if (this.cover) this.cover.visible = this.k < 0.5;
    if (!on) { if (this.on) { this.draw?.hide(); this.on = false; } return; }
    this.on = true; if (!this.draw) this.draw = new BeamDraw(ctx);
    this.acc += dt; if (this.acc < 1 / 30) return; this.acc = 0;
    const tilt = (num(this.part, 'tilt', 0) * Math.PI) / 180; const yaw = this.yaw;
    const o = this.world(0, 1.45, 0.55); const d = _v.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
    this.draw.begin(); traceBeams(ctx, this, o, d, str(this.part, 'color', 'gold', TINTS), Math.round(num(this.part, 'power', 1)), this.draw, { scorch: bool(this.part, 'scorch', false) }); this.draw.end();
  }
  dispose() { this.draw?.dispose(); liveSet(this.ctx, 'dune_emitter').delete(this); }
}
export const sunAltar = mech('dune_sun_altar', 'Sun Altar', 'SUNBEAM source: a golden disc that shoots a beam where it faces. Route it with mirrors, prisms and lenses to Glyph Receivers', [1.6, 2.2, 1.6],
  { tier: 0, tags: ['light', 'beam', 'laser', 'sun', 'emitter', 'puzzle'], props: { channel: { ...CH0, label: 'Only while channel on (empty = always)' }, invert: BOOL('Invert channel', false), color: SEL('Beam colour', TINTS, 'gold'), power: NUM('Power (2 = focused)', 1, 1, 2), tilt: NUM('Tilt (deg)', 0, -80, 80, 5), pulse: NUM('Pulse period (s, 0 = steady)', 0, 0, 10, 0.5), eclipse: BOOL('Fades during an eclipse', true), scorch: BOOL('Beam hurts the player', false) } },
  (part, kit) => { const F = D(kit); const g = kit.group();
    g.add(F.panel(1.5, 0.35, 1.5, 'stoneDark', 0.06)); const ped = F.panel(1.0, 0.9, 1.0, 'stone', 0.06); ped.position.y = 0.35; g.add(ped);
    const band = glyphBand(kit, 0.9, 0.2); band.position.set(0, 0.7, 0.51); g.add(band);
    for (const sx of [-1, 1]) { const horn = kit.cyl(0.07, 0.1, 1.1, F.m('gold'), 8); horn.position.set(sx * 0.62, 1.0, 0); horn.rotation.z = sx * 0.35; g.add(horn); }
    const d = sunDisc(kit, 0.42); d.name = 'disc'; d.position.set(0, 1.45, 0.1); g.add(d);
    const ap = kit.cyl(0.16, 0.2, 0.35, F.m('obsidian'), 12); ap.rotation.x = Math.PI / 2; ap.position.set(0, 1.45, 0.25); g.add(ap);
    const lensM = cylC(kit, 0.13, 0.13, 0.06, kit.mat(BEAM_COLORS[str(part, 'color', 'gold', TINTS)], { emissive: BEAM_COLORS[str(part, 'color', 'gold', TINTS)] }), 12); lensM.rotation.x = Math.PI / 2; lensM.position.set(0, 1.45, 0.43); g.add(lensM);
    const cover = cylC(kit, 0.47, 0.47, 0.05, F.m('obsidian'), 24); cover.rotation.x = Math.PI / 2; cover.name = 'cover'; cover.position.set(0, 1.45, 0.18); cover.visible = false; g.add(cover);
    return g; },
  () => [box(1.5, 0.35, 1.5), box(1.0, 0.9, 1.0, [0, 0.35, 0]), cyl(0.45, 0.9, [0, 1.0, 0])], SunAltar); // stepped: low slab + pedestal + disc

// ================================================================ rotatable optics base (mirror / prism / lens)
class Optic extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.head = this.object3D.getObjectByName('head'); this.steps = 0; this.cur = 0; this.cd = 0; this.prevCh = false;
    this.base = (num(part, 'angle', 0) * Math.PI) / 180; this.stepA = (num(part, 'step', 45) * Math.PI) / 180; this.talkRange = 1.9; this.bubbleY = 2.4; this.glowT = 0;
    this.cur = this.base; // start AT the authored angle (sweeping in from 0 lit/latched receivers on frame 1)
  }
  get angle() { return this.base + this.steps * this.stepA * (bool(this.part, 'reverse', false) ? -1 : 1); }
  canInteract() { return !bool(this.part, 'locked', false); }
  interact() { this.turn(); }
  turn() { if (this.cd > 0 || bool(this.part, 'locked', false)) return; this.cd = 0.3; this.steps++; this.sfx('switch', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 1.4, 0), { count: 5, color: 0xffd65a }); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; if (this.glowT > 0) this.glowT -= dt;
    if (!bool(this.part, 'locked', false)) { linkInteract(this, ctx, dt, '↻ Rotate'); if (this.cd <= 0 && struckBy(this, ctx, 1.3, 1.2)) this.turn(); }
    const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on && !this.prevCh) { this.cd = 0; this.turn(); } this.prevCh = on; }
    const spin = num(this.part, 'spin', 0); if (spin) this.base += (spin * Math.PI / 180) * dt;
    const tgt = this.angle; this.cur += (tgt - this.cur) * Math.min(1, dt * 10); if (Math.abs(tgt - this.cur) < 1e-3) this.cur = tgt;
    if (this.head) this.head.rotation.y = this.cur;
  }
  onContact(player, c, ctx) { if (c?.kind === 'side' && player.isDiving) this.turn(); }
  facingYaw() { return this.yaw + this.cur; }
  dispose() { unlinkInteract(this); }
}

// ---- Sun Mirror
class SunMirror extends Optic {
  beamHit(b) {
    const tilt = (num(this.part, 'tilt', 0) * Math.PI) / 180; const a = this.facingYaw(); this.glowT = 0.1;
    const n = _v.set(Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt));
    const dn = b.d.dot(n); if (dn >= 0 && !bool(this.part, 'twoSided', false)) return null; // hit the back
    const r = b.d.clone().addScaledVector(n, -2 * dn);
    const o = this.world(0, 1.25, 0); o.y = b.point.y; return [{ o: o.addScaledVector(r, 0.55), d: r }];
  }
}
const opticProps = (extra = {}) => ({ angle: NUM('Facing (deg)', 0, -180, 180, 15), step: NUM('Turn step (deg)', 45, 15, 180, 15), reverse: BOOL('Turn the other way', false), locked: BOOL('Locked (cannot turn)', false), channel: { ...CH0, label: 'Turns on channel pulse' }, spin: NUM('Auto-spin (deg/s)', 0, -90, 90, 5), ...extra });
function opticBase(kit, F) { const g = kit.group(); g.add(kit.cyl(0.55, 0.65, 0.3, F.m('stoneDark'), 10)); const post = kit.cyl(0.14, 0.18, 0.75, F.m('gold'), 8); post.position.y = 0.3; g.add(post);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const st = kit.box(0.12, 0.06, 0.24, F.m('lapis')); st.position.set(Math.sin(a) * 0.52, 0.3, Math.cos(a) * 0.52); st.rotation.y = a; g.add(st); } return g; }
export const sunMirror = mech('dune_sun_mirror', 'Sun Mirror', 'Polished bronze mirror on a turntable: reflects sunbeams. Press Action (or hit it) to rotate it 45 degrees', [1.3, 2.2, 1.3],
  { tags: ['light', 'beam', 'mirror', 'reflect', 'puzzle', 'rotate'], props: opticProps({ tilt: NUM('Tilt up/down (deg)', 0, -60, 60, 15), twoSided: BOOL('Two-sided', false) }) },
  (part, kit) => { const F = D(kit); const g = opticBase(kit, F); const head = kit.group(); head.name = 'head'; head.position.y = 1.0; head.rotation.y = (num(part, 'angle', 0) * Math.PI) / 180; g.add(head);
    const frame = kit.torus(0.5, 0.07, F.m('gold')); frame.geometry.translate(0, -0.57, 0); frame.position.y = 0.6; const tilt = (num(part, 'tilt', 0) * Math.PI) / 180; const fr = kit.group(frame); fr.rotation.x = -tilt; fr.position.y = 0; head.add(fr);
    const glass = cylC(kit, 0.48, 0.48, 0.06, kit.mat(0xfff4d0, { emissive: 0x8a7a40, metalness: 0.2 }), 24); glass.rotation.x = Math.PI / 2; glass.position.y = 0.6; frame.parent.add(glass);
    const back = cylC(kit, 0.5, 0.5, 0.05, F.m('lapisDark'), 24); back.rotation.x = Math.PI / 2; back.position.set(0, 0.6, -0.06); frame.parent.add(back);
    const arrow = coneC(kit, 0.09, 0.22, F.m('turq'), 4); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.0, 0.45); head.add(arrow);
    for (const sx of [-1, 1]) { const arm = kit.box(0.06, 0.7, 0.06, F.m('gold')); arm.position.set(sx * 0.6, 0.2, 0); head.add(arm); }
    return g; },
  () => [cyl(0.55, 1.95)], SunMirror);

// ---- Sun Prism: light in from anywhere leaves through its glowing faces
class SunPrism extends Optic {
  beamHit(b) {
    const a = this.facingYaw(); const mode = str(this.part, 'mode', 'split'); this.glowT = 0.1;
    const angs = mode === 'turn' ? [Math.PI / 2] : mode === 'fan' ? [-Math.PI / 3, 0, Math.PI / 3] : mode === 'straight' ? [0] : [-Math.PI / 4, Math.PI / 4];
    const c = this.world(0, 1.3, 0); c.y = b.point.y; const tint = str(this.part, 'tint', 'none'); const out = [];
    for (const da of angs) { const d = new THREE.Vector3(Math.sin(a + da), 0, Math.cos(a + da)); out.push({ o: c.clone().addScaledVector(d, 0.7), d, color: tint !== 'none' ? tint : b.color, power: b.power }); }
    return out;
  }
}
export const sunPrism = mech('dune_sun_prism', 'Sun Prism', 'Turquoise crystal prism: catches a beam from any side and sends it out of its faces (split / turn / fan). E or hit to rotate', [1.3, 2.4, 1.3],
  { tags: ['light', 'beam', 'prism', 'split', 'crystal', 'puzzle'], props: opticProps({ mode: SEL('Mode', ['split', 'turn', 'fan', 'straight'], 'split'), tint: SEL('Tint output', ['none', ...TINTS], 'none') }) },
  (part, kit) => { const F = D(kit); const g = opticBase(kit, F); const head = kit.group(); head.name = 'head'; head.position.y = 1.0; head.rotation.y = (num(part, 'angle', 0) * Math.PI) / 180; g.add(head);
    const tint = str(part, 'tint', 'none'); const col = tint === 'none' ? 0x6ff6e8 : BEAM_COLORS[tint];
    const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.9, 3); geo.translate(0, 0.45 + 0.05, 0); const pr = kit.mesh(geo, kit.mat(col, { emissive: col, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 })); pr.rotation.y = Math.PI; head.add(pr);
    const cap = kit.cyl(0.25, 0.3, 0.12, F.m('gold'), 3); cap.rotation.y = Math.PI; cap.position.y = 0.97; head.add(cap);
    const mode = str(part, 'mode', 'split'); const angs = mode === 'turn' ? [Math.PI / 2] : mode === 'fan' ? [-Math.PI / 3, 0, Math.PI / 3] : mode === 'straight' ? [0] : [-Math.PI / 4, Math.PI / 4];
    for (const a of angs) { const ar = coneC(kit, 0.07, 0.2, F.m('gold'), 4); ar.rotation.set(Math.PI / 2, 0, 0); const w = kit.group(ar); ar.position.z = 0.62; w.rotation.y = a; w.position.y = 0.05; head.add(w); }
    return g; },
  () => [cyl(0.5, 2.0)], SunPrism);

// ---- Sun Lens: passes the beam straight through, focused (power 2) and/or tinted
class SunLens extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ring = this.object3D.getObjectByName('ring'); this.lit = 0; }
  beamHit(b) {
    this.lit = 0.1; const c = this.world(0, 1.3, 0); c.y = b.point.y; const tint = str(this.part, 'tint', 'none');
    return [{ o: c.addScaledVector(b.d, 0.5), d: b.d.clone(), color: tint !== 'none' ? tint : b.color, power: bool(this.part, 'focus', true) ? 2 : b.power }];
  }
  step(dt) { if (this.lit > 0) this.lit -= dt; if (this.ring) this.ring.rotation.z += dt * (this.lit > 0 ? 4 : 0.3); }
}
export const sunLens = mech('dune_sun_lens', 'Sun Lens', 'Crystal lens: beams pass straight through FOCUSED (power 2: melts glass-sand, burns hard foes) and optionally tinted lapis / turquoise / red', [1.2, 2.2, 0.8],
  { tags: ['light', 'beam', 'lens', 'focus', 'colour', 'puzzle'], props: { focus: BOOL('Focus (power 2)', true), tint: SEL('Tint', ['none', ...TINTS], 'none') } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(1.1, 0.3, 0.7, 'stoneDark', 0.05)); for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.1, 1.3, F.m('gold'), 8); p.position.set(sx * 0.5, 0.3, 0); g.add(p); }
    const tint = str(part, 'tint', 'none'); const col = tint === 'none' ? 0xdff8ff : BEAM_COLORS[tint];
    const ring = kit.group(); ring.name = 'ring'; ring.position.y = 1.3; g.add(ring); const t = torusC(kit, 0.45, 0.07, F.m('gold')); ring.add(t);
    for (let i = 0; i < 4; i++) { const k = kit.box(0.1, 0.1, 0.12, F.m('lapis')); k.position.set(Math.sin(i * Math.PI / 2) * 0.45, Math.cos(i * Math.PI / 2) * 0.45, 0); ring.add(k); }
    const gl = ball(kit, 0.42, kit.mat(col, { transparent: true, opacity: 0.55, emissive: col, emissiveIntensity: 0.25 })); gl.scale.z = 0.25; gl.position.y = 1.3; g.add(gl); return g; },
  () => [box(1.1, 0.3, 0.7), cyl(0.1, 1.6, [-0.5, 0, 0]), cyl(0.1, 1.6, [0.5, 0, 0]), cyl(0.42, 0.84, [0, 0.88, 0])], SunLens); // round gold posts

// ================================================================ GLYPH RECEIVER (sets a channel)
class GlyphReceiver extends Mech {
  constructor(part, ctx) {
    super(part, ctx); liveSet(ctx, 'dune_receiver').add(this); this.litAt = -9; this.holdT = 0; this.lit = false; this.k = 0; this.latched = false;
    this.eye = this.object3D.getObjectByName('eye'); this.rays = this.object3D.getObjectByName('rays');
  }
  wantsColor() { return str(this.part, 'needColor', 'any'); }
  beamHit(b, ctx) {
    const need = this.wantsColor(); if (need !== 'any' && b.color !== need) { if (Math.random() < 0.05) this.burst('sparkle', b.point.clone(), { count: 2, color: 0x888888 }); return null; }
    if (b.power < num(this.part, 'needPower', 1)) return null;
    this.litAt = ctx.time; return bool(this.part, 'passThrough', false) ? [{ o: b.point.clone().addScaledVector(b.d, 1.2), d: b.d.clone() }] : null;
  }
  solarFlare(t) { this.litAt = this.ctx.time + t; }
  get isLit() { return this.lit; }
  step(dt, ctx) {
    const hold = num(this.part, 'hold', 0.25); const now = ctx.time;
    const raw = now - this.litAt < 0.12 || this.litAt > now; if (raw) this.holdT = hold; else if (this.holdT > 0) this.holdT -= dt;
    const lit = raw || this.holdT > 0 || this.latched; if (lit && bool(this.part, 'latch', false)) this.latched = true;
    if (lit !== this.lit) { this.lit = lit; this.sfx(lit ? 'unlock' : 'switch', { pitch: lit ? 1.2 : 0.7 }); if (lit) this.burst('sparkle', this.world(0, 1.4, 0.3), { count: 12, color: 0xffd65a }); this.publish(ctx); }
    this.k += ((lit ? 1 : 0) - this.k) * Math.min(1, dt * 6);
    if (this.eye) this.eye.scale.setScalar(0.6 + this.k * 0.5); if (this.rays) { this.rays.visible = this.k > 0.05; this.rays.rotation.z += dt * 2; this.rays.scale.setScalar(0.5 + this.k * 0.6); }
  }
  // Receivers sharing a channel: ON when at least one is lit AND every receiver set to 'Needs all' is lit. Default ('any')
  // = OR, so extra receivers never block each other; set every receiver to 'all' for the classic all-lit (AND) puzzle.
  publish(ctx) {
    const ch = chan(this.part); let any = false, req = true;
    for (const r of liveSet(ctx, 'dune_receiver')) { if (chan(r.part) !== ch) continue; if (r.lit) any = true; else if (str(r.part, 'combine', 'any') === 'all') req = false; }
    const all = any && req;
    setSig(ctx, ch, bool(this.part, 'invert', false) ? !all : all);
    if (all && !this._told) { this._told = true; if (bool(this.part, 'announce', true)) toast(ctx, 'The glyph blazes with sunlight!'); }
    if (!all) this._told = false;
  }
  dispose() { liveSet(this.ctx, 'dune_receiver').delete(this); }
}
export const glyphReceiver = mech('dune_glyph_receiver', 'Glyph Receiver', 'Carved sun-eye that turns its channel ON while a sunbeam hits it. Receivers sharing a channel: any lit one works, unless set to "Needs all" (then every such receiver must be lit). Optional colour / focus requirement', [1.4, 2.4, 0.8],
  { tags: ['light', 'beam', 'receiver', 'switch', 'signal', 'target', 'puzzle'], props: { channel: CH, combine: SEL('Same-channel receivers', ['any', 'all'], 'any'), needColor: SEL('Needs colour', ['any', ...TINTS], 'any'), needPower: NUM('Needs power', 1, 1, 2), hold: NUM('Stay lit (s)', 0.5, 0, 30, 0.25), latch: BOOL('Stay on forever', false), invert: BOOL('Invert', false), passThrough: BOOL('Beam continues through', false), announce: BOOL('Toast when lit', true) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const slab = F.panel(1.3, 2.3, 0.6, 'stone', 0.08); g.add(slab); const cap = F.panel(1.45, 0.2, 0.7, 'stoneDark', 0.05); cap.position.y = 2.2; g.add(cap);
    const need = str(part, 'needColor', 'any'); const ringC = need === 'any' ? chanColor(chan(part)) : BEAM_COLORS[need];
    const ring = torusC(kit, 0.42, 0.06, kit.mat(ringC, { emissive: ringC, emissiveIntensity: 0.6 })); ring.position.set(0, 1.4, 0.31); g.add(ring);
    const eyeW = ball(kit, 0.3, F.m('light')); eyeW.scale.set(1.3, 0.75, 0.3); eyeW.position.set(0, 1.4, 0.3); g.add(eyeW);
    const eye = kit.group(); eye.name = 'eye'; eye.position.set(0, 1.4, 0.38); g.add(eye); const pu = ball(kit, 0.17, F.g('glow', 1)); pu.scale.z = 0.4; eye.add(pu);
    const rays = kit.group(); rays.name = 'rays'; rays.position.set(0, 1.4, 0.36); rays.visible = false; g.add(rays);
    for (let i = 0; i < 10; i++) { const r = kit.box(0.06, 0.32, 0.03, F.g('glow', 1)); r.geometry.translate(0, 0.62, 0); r.rotation.z = (i / 10) * Math.PI * 2; rays.add(r); }
    if (num(part, 'needPower', 1) > 1) { const l = glyph(kit, 'star', 0.4, 'red'); l.position.set(0, 0.35, 0.31); g.add(l); } else { const l = glyph(kit, 'sun', 0.4, 'gold'); l.position.set(0, 0.35, 0.31); g.add(l); }
    return g; },
  () => [box(1.3, 2.4, 0.6)], GlyphReceiver);

// ================================================================ SUNLIGHT BRIDGE (solid while its crystal is lit or channel on)
class SunBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.litAt = -9; this.k = 0; this.deck = this.object3D.getObjectByName('deck'); this.on = null; }
  beamHit(b, ctx) { this.litAt = ctx.time; return null; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); const lit = ctx.time - this.litAt < 0.15 || (ch && sig(ctx, ch)) || false;
    const hold = num(this.part, 'hold', 1.5); if (lit) this.holdT = hold; else if (this.holdT > 0) this.holdT -= dt;
    const on = lit || this.holdT > 0;
    if (on !== this.on) { this.on = on; this.setColEnabled(1, on); this.sfx(on ? 'magic' : 'switch', { pitch: on ? 1.3 : 0.6 }); }
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 5);
    if (this.deck) { this.deck.visible = this.k > 0.03; this.deck.scale.set(1, 1, Math.max(0.01, this.k)); const blink = !on && this.holdT > 0 && this.holdT < 0.6 ? (Math.sin(this.t * 40) > 0 ? 1 : 0.3) : 1; this.deck.children.forEach((c) => { if (c.material) c.visible = blink > 0.5 || this.k > 0.9; }); }
  }
}
export const sunBridge = mech('dune_sunlight_bridge', 'Sunlight Bridge', 'A crystal node at the near end: hit it with a sunbeam (or power its channel) and a solid bridge of golden light extends; fades a moment after the beam leaves', [2.4, 1.2, 10],
  { tags: ['light', 'beam', 'bridge', 'platform', 'hardlight', 'puzzle'], props: { channel: CH0, hold: NUM('Linger (s)', 1.5, 0, 20, 0.5) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const ped = F.panel(1.2, 0.8, 1.2, 'stoneDark', 0.06); ped.position.z = -4.4; g.add(ped);
    const cr = coneC(kit, 0.35, 0.9, kit.mat(0x6ff6e8, { emissive: 0x2fc6b8, emissiveIntensity: 0.5, transparent: true, opacity: 0.85 }), 6); cr.position.set(0, 1.25, -4.4); g.add(cr); const cr2 = cr.clone(); cr2.rotation.x = Math.PI; cr2.position.y = 1.25; g.add(cr2);
    const deck = kit.group(); deck.name = 'deck'; deck.position.set(0, 0.8, -4.0); g.add(deck);
    const pl = kit.box(2.2, 0.16, 9, kit.mat(0xffd65a, { emissive: 0xffb020, emissiveIntensity: 0.7, transparent: true, opacity: 0.6 })); pl.geometry.translate(0, 0, 4.5); pl.castShadow = false; deck.add(pl);
    for (const sx of [-1, 1]) { const e = kit.box(0.08, 0.08, 9, F.g('glow', 1)); e.geometry.translate(0, 0, 4.5); e.position.set(sx * 1.08, 0.14, 0); deck.add(e); }
    for (let i = 0; i < 6; i++) { const r = kit.box(2.0, 0.03, 0.12, F.g('glow', 1)); r.position.set(0, 0.17, 0.8 + i * 1.5); deck.add(r); }
    const anchor = F.panel(1.2, 0.8, 0.9, 'stoneDark', 0.06); anchor.position.z = 4.55; g.add(anchor); return g; },
  () => [box(1.2, 1.7, 1.2, [0, 0, -4.4]), box(2.2, 0.16, 9, [0, 0.72, 0.5]), box(1.2, 0.8, 0.9, [0, 0, 4.55])], SunBridge);

// ================================================================ GLASS-SAND WALL (melts under a focused beam)
class GlassWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heat = 0; this.gone = false; this.rt = 0; this.vis = this.object3D.getObjectByName('vis'); this.hitAt = -9; }
  beamHit(b, ctx) { if (this.gone) return null; if (b.power >= num(this.part, 'needPower', 2)) this.hitAt = ctx.time; else if (Math.random() < 0.1) this.burst('sparkle', b.point.clone(), { count: 2, color: 0xffffff }); return null; }
  onHit(hit) { if (!this.gone && (hit?.kind === 'fire' || hit?.element === 'light')) this.heat += 0.35; return true; }
  step(dt, ctx) {
    if (this.gone) { if (this.rt > 0 && (this.rt -= dt) <= 0) { this.gone = false; this.heat = 0; this.setColEnabled(0, true); if (this.vis) { this.vis.visible = true; this.vis.scale.set(1, 1, 1); } } return; }
    if (ctx.time - this.hitAt < 0.12) { this.heat += dt / Math.max(0.2, num(this.part, 'melt', 1.2)); if (Math.random() < dt * 12) this.burst('ember', this.world((Math.random() - 0.5) * 2, Math.random() * 2.5, 0.3), { count: 1, color: 0xffa040 }); }
    else this.heat = Math.max(0, this.heat - dt * 0.3);
    if (this.vis) { const s = 1 - Math.min(0.15, this.heat * 0.15); this.vis.scale.set(1, 1, s); }
    if (this.heat >= 1) { this.gone = true; this.setColEnabled(0, false); if (this.vis) this.vis.visible = false; this.sfx('break', { pitch: 1.3 }); this.burst('sparkle', this.world(0, 1.4, 0), { count: 26, color: 0xffd65a }); this.burst('dust', this.world(0, 0.5, 0), { count: 14, color: 0xedcf8e }); const r = num(this.part, 'respawn', 0); this.rt = r > 0 ? r : 0; }
  }
}
export const glassWall = mech('dune_glass_sand_wall', 'Glass-Sand Wall', 'Sand fused into amber glass: a FOCUSED sunbeam (through a Sun Lens) melts it away. Fire attacks warm it too', [3, 3, 0.8],
  { scaleMode: 'xyz', tags: ['wall', 'breakable', 'light', 'beam', 'glass', 'puzzle'], props: { needPower: NUM('Needs power', 2, 1, 2), melt: NUM('Melt time (s)', 1.2, 0.2, 10, 0.2), respawn: NUM('Re-forms after (s, 0 = never)', 0, 0, 60, 1) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const vis = kit.group(); vis.name = 'vis'; g.add(vis);
    vis.add(kit.box(3, 3, 0.7, kit.mat(0xf2b14a, { transparent: true, opacity: 0.72, emissive: 0x7a4a10, emissiveIntensity: 0.3 })));
    for (let i = 0; i < 6; i++) { const b = kit.blob(0.3 + (i % 3) * 0.12, kit.mat(0xffd98a, { transparent: true, opacity: 0.8 }), undefined, 1, 0.6, 0.4); b.position.set(-1.1 + (i % 3) * 1.1, 0.4 + Math.floor(i / 3) * 1.4, 0.3); vis.add(b); }
    for (const sx of [-1, 1]) { const fr = F.panel(0.3, 3.2, 0.9, 'stoneDark', 0.05); fr.position.x = sx * 1.6; g.add(fr); } return g; },
  () => [box(3, 3, 0.7)], GlassWall);

// ================================================================ SUN BRAZIER (lit by a beam or fire -> channel; burns foes standing on top)
class SunBrazier extends Mech {
  constructor(part, ctx) { super(part, ctx); this.lit = bool(part, 'startLit', false); this.flame = this.object3D.getObjectByName('flame'); this.ft = 0; this.pub = null; this.burnT = 0; }
  beamHit(b) { this.ignite(); return bool(this.part, 'relay', false) ? [{ o: this.world(0, 2.4, 0), d: new THREE.Vector3(0, 1, 0) }] : null; }
  onHit(hit) { if (hit?.kind === 'fire' || hit?.element === 'fire' || hit?.element === 'light') this.ignite(); else if (hit?.kind === 'water' || hit?.kind === 'ice') this.douse(); return true; }
  ignite() { if (this.lit) { this.burnT = num(this.part, 'burn', 0); return; } this.lit = true; this.burnT = num(this.part, 'burn', 0); this.sfx('fire'); this.burst('ember', this.world(0, 1.4, 0), { count: 12 }); }
  douse() { if (!this.lit) return; this.lit = false; this.sfx('splash'); this.burst('smoke', this.world(0, 1.4, 0), { count: 8 }); }
  step(dt, ctx) {
    if (this.lit && num(this.part, 'burn', 0) > 0 && (this.burnT -= dt) <= 0) this.douse();
    if (this.pub !== this.lit) { this.pub = this.lit; setSig(ctx, str(this.part, 'channel', ''), this.lit); }
    if (this.flame) { this.flame.visible = this.lit; if (this.lit) { this.flame.scale.set(1 + Math.sin(this.t * 13) * 0.1, 1 + Math.sin(this.t * 17) * 0.15, 1); if ((this.ft -= dt) <= 0) { this.ft = 0.25; this.burst('ember', this.world(0, 1.5, 0), { count: 1 }); } } }
  }
}
export const sunBrazier = mech('dune_sun_brazier', 'Sun Brazier', 'Bronze fire bowl: a sunbeam or fire lights it (channel on); water douses it. Can relay the light skyward', [1.2, 1.8, 1.2],
  { tags: ['fire', 'torch', 'light', 'switch', 'beam', 'signal'], props: { channel: CH0, startLit: BOOL('Starts lit', false), burn: NUM('Burns for (s, 0 = forever)', 0, 0, 60, 1), relay: BOOL('Relay beam upward', false) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(kit.cyl(0.4, 0.55, 0.25, F.m('stoneDark'), 10)); const st = kit.cyl(0.12, 0.18, 0.9, F.m('gold'), 8); st.position.y = 0.25; g.add(st);
    const bowl = kit.cyl(0.6, 0.3, 0.4, F.m('gold'), 14); bowl.position.y = 1.1; g.add(bowl); const rim = kit.cyl(0.62, 0.62, 0.06, F.m('lapis'), 14); rim.position.y = 1.48; g.add(rim);
    const fl = kit.group(); fl.name = 'flame'; fl.position.y = 1.45; fl.visible = bool(part, 'startLit', false); g.add(fl);
    fl.add(kit.cone(0.4, 0.9, kit.mat(0xff8a2a, { emissive: 0xff6a10, emissiveIntensity: 0.9 }), 8)); const inner = kit.cone(0.22, 0.6, kit.mat(0xffe08a, { emissive: 0xffd65a, emissiveIntensity: 1 }), 8); inner.position.y = 0.05; fl.add(inner); return g; },
  () => [cyl(0.6, 1.5)], SunBrazier);

// ================================================================ ECLIPSE DISC (beams fail on a timer / by channel)
class EclipseDisc extends Mech {
  constructor(part, ctx) { super(part, ctx); this.moon = this.object3D.getObjectByName('moon'); this.on = false; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); let on;
    if (ch) on = sig(ctx, ch); else { const per = Math.max(2, num(this.part, 'period', 12)), dur = Math.min(per - 0.5, num(this.part, 'duration', 4)); on = ((this.t + num(this.part, 'offset', 0)) % per) > per - dur; }
    if (on !== this.on) { this.on = on; setEclipse(ctx, this, on); this.sfx(on ? 'whoosh' : 'magic', { pitch: on ? 0.5 : 1.2 }); }
    if (this.moon) { const k = on ? 0 : 0.95; this.moon.position.x += (k - this.moon.position.x) * Math.min(1, dt * 3); }
  }
  dispose() { setEclipse(this.ctx, this, false); }
}
export const eclipseDisc = mech('dune_eclipse_disc', 'Eclipse Disc', 'An obsidian moon slides across a sun relief: while eclipsed, every Sun Altar with "fades during an eclipse" goes dark (timer or channel)', [2.4, 3.6, 0.8],
  { tags: ['light', 'eclipse', 'timer', 'beam', 'moon', 'sun'], props: { period: NUM('Cycle (s)', 12, 2, 60, 1), duration: NUM('Eclipse length (s)', 4, 0.5, 30, 0.5), offset: NUM('Offset (s)', 0, 0, 30, 0.5), channel: { ...CH0, label: 'Eclipse while channel on (overrides timer)' } } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(2.4, 0.4, 0.8, 'stoneDark', 0.05)); const back = F.panel(2.2, 3.0, 0.4, 'stone', 0.08); back.position.set(0, 0.4, -0.15); g.add(back);
    const s = sunDisc(kit, 0.8, 1); s.position.set(0, 2.0, 0.1); g.add(s); const moon = kit.group(); moon.name = 'moon'; moon.position.set(0.95, 2.0, 0.22); g.add(moon); const m = cylC(kit, 0.82, 0.82, 0.08, F.m('obsidian'), 24); m.rotation.x = Math.PI / 2; m.position.y = 0; moon.add(m);
    const ring = torusC(kit, 0.84, 0.04, F.m('turq')); moon.add(ring); const b = glyphBand(kit, 2.0, 0.25); b.position.set(0, 0.6, 0.06); g.add(b); return g; },
  () => [box(2.4, 0.4, 0.8), box(2.2, 3.0, 0.45, [0, 0.4, -0.125])], EclipseDisc); // plinth + relief slab (discs sit on its face)

export const BEAMS = [sunAltar, sunMirror, sunPrism, sunLens, glyphReceiver, sunBridge, glassWall, sunBrazier, eclipseDisc];

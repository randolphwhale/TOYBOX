import {travelVia,targetOptions} from '../systems/hub.js';
// Stream E: contraptions (moving/rotating platforms, springs, cannons, switches, doors, fans, teleporters, ...).
import * as THREE from 'three';
import { box, cyl, poly, surface } from '../collision/shapes.js';
import { clamp, lerp, damp, DEG } from '../core/math.js';
import { Entity } from '../play/Entity.js';
import { bounceOn, poundNow } from '../play/bouncy.js';
import { springMesh, springSize, SPRING_PALETTE, lockedDoorMesh, doorSize, DOOR_PALETTE } from '../gfx/remade.js';
import { pose as springPose } from '../successor/models/world/spring.js';
import { FAN_PALETTE, SPIN, SPIN_LIFT, driveWind, ownWind, updraftFanMesh, CRUMBLE_PALETTE, crumbleBlockMesh, crumblePose } from '../gfx/contraptionModels.js';
import { leaves, swing, rattle, OPEN } from '../successor/models/world/locked_door.js';
import {
  Mech, strokeStep, V3, num, bool, str, vec3, chan, toWorld, dirWorld, getPlayer, hurtPlayer, sfx, burst, shake, toast,
  glow, setMat, gear, gearUpright, lamp, rivets, stripes, arrowMesh, chanColor, liveSet, spawnPart, despawn,
} from './mech_util.js';
import { line, dashed, arc, arrowHead, ghost, unscaled, track, channelLinks } from './mech_gizmo.js';
import moreParts from './mech_more.js';
import { legacyMotion, attachMover } from '../motion/Mover.js';

const smooth = (t) => t * t * (3 - 2 * t);
const OFF = 0x4a4f5c;
const chProp = { type: 'channel', label: 'Channel', default: 'A' };
const isCrouching = (ctx, p) => !!(ctx?.input?.crouch?.held || p?.isPounding || /crouch|pound/i.test(p?.state || ''));
const playerPound = (p) => !!(p?.isPounding || /pound/i.test(p?.state || ''));
function sigGet(ctx, ch) { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } }
function blink(arr, on, kit, c) { const m = on ? glow(kit, c) : kit.mat(OFF); for (const l of arr || []) setMat(l, m); }

// =====================================================================================
// Moving platforms (moving_platform / elevator / signal_platform share PathMover)
// =====================================================================================
const PLAT = { move: ['teal', 'yellow'], elev: ['metal', 'yellow'], signal: ['purple', 'white'] };
function platformMesh(part, kit, style = 'move') {
  const [c0, c1] = PLAT[style]; const g = kit.group();
  const deck = kit.roundedBox(3, 0.45, 3, 0.12, c0); deck.position.y = 0.05; g.add(deck);
  const trim = kit.box(3.12, 0.14, 3.12, style === 'signal' ? chanColor(chan(part)) : c1); g.add(trim);
  if (style === 'elev') {
    const s1 = stripes(kit, 3, 0.06, 0.35, 8); s1.position.set(0, 0.5, 1.3); const s2 = s1.clone(); s2.position.z = -1.3; g.add(s1, s2);
    const ar = kit.cone(0.45, 0.6, 'yellow', 3); ar.rotation.x = -Math.PI / 2; ar.position.set(0, 0.52, 0.3); ar.scale.set(1, 1, 0.15); g.add(ar);
  } else if (style === 'signal') {
    const pad = kit.cyl(0.55, 0.6, 0.12, chanColor(chan(part)), 6); pad.position.y = 0.5; g.add(pad);
  } else {
    for (const z of [-0.6, 0.4]) { const ch = kit.box(1.2, 0.06, 0.3, c1); ch.position.set(0, 0.5, z); ch.rotation.y = 0; g.add(ch); }
  }
  const gr = gearUpright(kit, 0.42, 0.2, 'metalDark', 8); gr.position.set(0, -0.15, 1.2); const gr2 = gearUpright(kit, 0.42, 0.2, 'metalDark', 8); gr2.position.set(0, -0.15, -1.2);
  const axle = kit.box(0.16, 0.16, 2.4, 'metal'); axle.position.y = -0.23; g.add(gr, gr2, axle);
  const lamps = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = lamp(kit, style === 'signal' ? chanColor(chan(part)) : 'orange', 0.11); l.position.set(sx * 1.32, 0.48, sz * 1.32); g.add(l); lamps.push(l); }
  g.userData.refs = { gears: [gr, gr2], lamps };
  return g;
}

// PathMover (v3): the motion itself runs on src/motion (ctx.motion). Legacy props (offset / speed / pause / easing / mode /
// startOnStep / channel / inverted) are converted by legacyMotion(part) at build time, so old levels move exactly as before;
// parts that carry their own $motion (Motion tool) are attached by World and this class only animates gears / lamps.
// Elevator: a 'once' line ride whose direction this class flips (stand 0.35 s at an end -> go; empty at the top 3 s -> return).
class PathMover extends Mech {
  constructor(part, ctx, defMode) {
    super(part, ctx);
    this.kind = defMode; this.speed = Math.max(0.2, num(part, 'speed', 3));
    this.own = !!(part.props && part.props.$motion && typeof part.props.$motion === 'object');
    this.standT = 0; this.idleT = 0; this.moving = false; this._last = this.pos.clone(); this.spin = 1; this._solo = false;
    if (!this.own) {
      const spec = legacyMotion(part);
      if (defMode === 'elevator') { delete spec.startOn; spec.sync = false; }
      else if (spec.startOn === 'touch') spec.delay = 0.25; // short settle after the step, as before
      else if (spec.mode === 'pingpong') spec.delay = spec.pause; // v2 movers waited at home first
      let m = null;
      try { m = ctx?.motion?.attach ? ctx.motion.attach(this, spec) : null; } catch (e) { m = null; }
      if (!m) { try { m = attachMover(this, spec, ctx || {}); this._solo = true; this.mover = m; } catch (e) { console.error('[PathMover] motion', e); } }
      if (m && defMode === 'elevator') { m.clock = 0; m.dir = -1; }
    }
  }
  step(dt) {
    const m = this.mover; if (this._solo && m) m.update(dt);
    if (m && this.kind === 'elevator' && !this.own) {
      const st = this.standing({ hx: 1.5, hz: 1.5, top: 0.5 });
      const end = m.cycle || 0, top = m.clock >= end - 1e-4, bottom = m.clock <= 1e-4;
      const atEnd = (m.dir > 0 && top) || (m.dir < 0 && bottom);
      if (atEnd) {
        this.standT = st ? this.standT + dt : 0; this.idleT = st ? 0 : this.idleT + dt;
        if (this.standT > 0.35) { m.dir = -m.dir; m.done = false; m.playing = true; this.standT = 0; this.idleT = 0; sfx(this.ctx, 'switch', this.pos.clone(), { pitch: 0.8 }); }
        else if (m.dir > 0 && this.idleT > 3) { m.dir = -1; m.done = false; this.idleT = 0; }
      } else { this.standT = 0; this.idleT = 0; }
    }
    // visuals: gears roll, lamps chase while moving (speed from the actual displacement, so any $motion drives them)
    const d = dt > 0 ? this._last.distanceTo(this.pos) / dt : 0; this._last.copy(this.pos);
    this.moving = d > 0.05;
    if (this.moving) { const v = m?.vel; this.spin = v && Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) > 0 ? ((v.x + v.y + v.z) >= 0 ? 1 : -1) : 1; }
    for (const g of this.refs.gears || []) if (this.moving) g.rotation.z -= dt * Math.min(d, 14) * 2.2 * this.spin;
    const ls = this.refs.lamps || []; const k = Math.floor(this.t * 6) % 4;
    ls.forEach((l, i) => { l.visible = !this.moving || i === k || i === (k + 2) % 4 ? true : (this.t * 6) % 1 < 0.5; l.scale.setScalar(this.moving && i === k ? 1.35 : 1); });
  }
}
function pathGizmo(part, kit, build, defOffset, color = 0x7ff3ff) {
  const g = kit.group();
  if (part.props && part.props.$motion && typeof part.props.$motion === 'object') return unscaled(g); // the Motion tool draws $motion routes
  const o = vec3(part, 'offset', defOffset); const end = V3(...o);
  const mode = str(part, 'mode', 'pingpong');
  if (mode === 'loop') {
    const h = Math.hypot(o[0], o[2]); const side = h > 0.01 ? V3(-o[2] / h, 0, o[0] / h) : V3(1, 0, 0); const R = end.length() / 2; const pts = [];
    for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; pts.push(end.clone().multiplyScalar(0.5 - 0.5 * Math.cos(a)).addScaledVector(side, Math.sin(a) * R).add(V3(0, 0.3, 0))); }
    g.add(line(pts, color));
  } else { g.add(line([V3(0, 0.3, 0), end.clone().add(V3(0, 0.3, 0))], color)); if (end.length() > 0.5) g.add(arrowHead(kit, end.clone().add(V3(0, 0.3, 0)), end.clone().normalize(), color)); }
  const gh = ghost(kit, build(), color, 0.3); gh.position.copy(end); g.add(gh);
  return unscaled(g);
}
// once a part has its own $motion (Motion tool, M) these legacy travel props are ignored: the props panel hides them (spec.hideIf)
const ownMotion = (part) => !!(part?.props?.$motion && typeof part.props.$motion === 'object');
const legacy = (o) => { for (const k in o) o[k] = { ...o[k], hideIf: ownMotion }; return o; };
const pathProps = (defOffset, modes, defMode, extra = {}) => legacy({
  offset: { type: 'vec3', label: 'Travel offset', default: defOffset },
  speed: { type: 'number', label: 'Speed', default: 3, min: 0.5, max: 12, step: 0.5 },
  pause: { type: 'number', label: 'Pause (s)', default: 0.6, min: 0, max: 5, step: 0.1 },
  easing: { type: 'select', label: 'Easing', options: ['smooth', 'linear'], default: 'smooth' },
  mode: { type: 'select', label: 'Mode', options: modes, default: defMode },
  ...extra,
});

const movingPlatform = {
  id: 'moving_platform', category: 'contraptions', label: 'Moving Platform', description: 'Glides back and forth along a path (or loops a circle)',
  size: [3, 0.5, 3], scaleMode: 'xz', linkGroup: null,
  props: pathProps([0, 0, 6], ['pingpong', 'loop', 'once'], 'pingpong', { startOnStep: { type: 'bool', label: 'Start when stepped on', default: false } }),
  buildMesh: (part, kit) => platformMesh(part, kit, 'move'),
  colliders: () => [box(3, 0.5, 3)],
  create: (part, ctx) => new PathMover(part, ctx, 'pingpong'),
  editorGizmo: (part, kit) => pathGizmo(part, kit, () => platformMesh(part, kit, 'move'), [0, 0, 6]),
};
const elevator = {
  id: 'elevator', category: 'contraptions', label: 'Elevator', description: 'Rides up (or down) when you stand on it, returns when empty',
  size: [3, 0.5, 3], scaleMode: 'xz',
  props: { offset: { type: 'vec3', label: 'Travel offset', default: [0, 8, 0] }, speed: { type: 'number', label: 'Speed', default: 3, min: 0.5, max: 12, step: 0.5 } },
  buildMesh: (part, kit) => platformMesh(part, kit, 'elev'),
  colliders: () => [box(3, 0.5, 3)],
  create: (part, ctx) => new PathMover(part, ctx, 'elevator'),
  editorGizmo: (part, kit) => pathGizmo(part, kit, () => platformMesh(part, kit, 'elev'), [0, 8, 0], 0xffe066),
};
const signalPlatform = {
  id: 'signal_platform', category: 'contraptions', label: 'Signal Platform', description: 'Moves to its offset while its channel is ON',
  size: [3, 0.5, 3], scaleMode: 'xz', linkGroup: 'receiver',
  props: { channel: chProp, inverted: { type: 'bool', label: 'Inverted', default: false }, offset: { type: 'vec3', label: 'Travel offset', default: [0, 0, 6] }, speed: { type: 'number', label: 'Speed', default: 3, min: 0.5, max: 12, step: 0.5 } },
  buildMesh: (part, kit) => { const g = platformMesh(part, kit, 'signal'); track(part, g.children[0], 'receiver'); return g; },
  colliders: () => [box(3, 0.5, 3)],
  create: (part, ctx) => new PathMover(part, ctx, 'signal'),
  editorGizmo: (part, kit) => { const g = pathGizmo(part, kit, () => platformMesh(part, kit, 'signal'), [0, 0, 6], chanColor(chan(part))); g.add(channelLinks(part, ['switch'])); return g; },
};

// =====================================================================================
// Rotating platform
// =====================================================================================
function rotorMesh(part, kit) {
  const shape = str(part, 'shape', 'cross'); const g = kit.group(); const lamps = [];
  const finish=str(part,'deck','orange'), stripe=str(part,'stripe','yellow');
  // Four butt joints around the hub keep the long top faces disjoint.
  const arm = (ry) => {
    for(const sx of [-1,1]){
      const end=kit.group();end.rotation.y=ry;g.add(end);
      const plate=kit.roundedBox(2.2,.5,1.6,.085,finish);plate.position.x=sx*1.9;end.add(plate);
      const sash=kit.box(1.71,.035,.36,stripe);sash.position.set(sx*1.79,.51,0);end.add(kit.trim(sash,2));
      const l=lamp(kit,'red',.13);l.position.set(sx*2.75,.55,0);end.add(l);lamps.push(l);
    }
  };
  if (shape === 'disc') {
    g.add(kit.disc(3, 0.5, finish)); for (let i = 0; i < 6; i++) { const s = kit.box(0.35, 0.04, 2.1, i % 2 ? stripe : 'white'); s.position.set(Math.sin((i * Math.PI) / 3) * 1.82, 0.51, Math.cos((i * Math.PI) / 3) * 1.82); s.rotation.y = (i * Math.PI) / 3; g.add(kit.trim(s,2)); }
    for (let i = 0; i < 8; i++) { const l = lamp(kit, 'red', 0.12); l.position.set(Math.sin((i * Math.PI) / 4) * 2.75, 0.52, Math.cos((i * Math.PI) / 4) * 2.75); g.add(l); lamps.push(l); }
  } else { g.add(kit.roundedBox(1.6,.5,1.6,.085,finish));arm(0); if (shape === 'cross') arm(Math.PI / 2); }
  const hub = kit.cyl(0.65, 0.8, 0.35, 'metal', 16); hub.position.y=.5;g.add(kit.trim(hub,2));
  const outline=new THREE.Shape();
  for(let j=0;j<10;j++)for(const [t,r] of [[-.49,.60],[-.26,.60],[-.2,.75],[.2,.75],[.26,.60]]){
    const a=(j+t)*Math.PI/5;
    outline[j===0&&t===-.49?'moveTo':'lineTo'](Math.cos(a)*r,Math.sin(a)*r);
  }
  outline.closePath();
  const gr=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.18,bevelEnabled:false}).rotateX(-Math.PI/2),kit.mat('yellow'));
  gr.position.y = 0.86; g.add(kit.trim(gr,3));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.25,20,10,0,Math.PI*2,0,Math.PI*.5),kit.mat('red')); cap.position.y = 1.04; g.add(kit.trim(cap,4));
  g.userData.refs = { gear: gr, lamps };
  return g;
}
class Rotor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 45) * DEG; this.ang = 0; this.pause = num(part, 'stepPause', 0); this.increment=clamp(num(part,'turnDegrees',90),15,360)*DEG; }
  step(dt) {
    let w = this.speed;
    if (this.pause > 0) { const per = this.increment / Math.max(0.01, Math.abs(this.speed)); const angle=t=>Math.floor(t/(per+this.pause))*per+per*(.5-.5*Math.cos(Math.PI*Math.min(1,(t%(per+this.pause))/per)));
      w=dt>0?this.speed*(angle(this.t)-angle(Math.max(0,this.t-dt)))/dt:0; }
    this.ang += w * dt; this.setPose(this.home, this.yaw0 + this.ang);
    if (this.refs.gear) this.refs.gear.rotation.y -= w * dt * 3;
    const on = Math.floor(this.t * 3) % 2 === 0; (this.refs.lamps || []).forEach((l, i) => { l.visible = (i % 2 === 0) === on; });
  }
}
const rotatingPlatform = {
  id: 'rotating_platform', category: 'contraptions', label: 'Spinner Platform', description: 'Spins around its hub and carries you along',
  size: [6, 0.9, 6], scaleMode: 'xz',
  props: {
    speed: { type: 'number', label: 'Speed (deg/s)', default: 45, min: -180, max: 180, step: 5 },
    shape: { type: 'select', label: 'Shape', options: ['cross', 'bar', 'disc'], default: 'cross' },
    deck:{type:'select',label:'Deck',options:['orange','teal','purple','metal','red'],default:'orange'},
    stripe:{type:'select',label:'Stripe',options:['yellow','white','red','teal'],default:'yellow'},
    turnDegrees:{type:'number',label:'Turn before pause (°)',min:15,max:360,step:15,default:90},
    stepPause: { type: 'number', label: 'Pause between turns (s)', default: 0, min: 0, max: 4, step: 0.25 },
  },
  buildMesh: rotorMesh,
  colliders: (part) => { const s = str(part, 'shape', 'cross'); const footprint=(r,h)=>Math.abs((part.scale?.[0]??1)-(part.scale?.[2]??1))<1e-5?cyl(r,h):surface(2*r,h,2*r,(x,z)=>x*x+z*z<=1?1:0);
    const hub = footprint(.6,.85); return s === 'disc' ? [footprint(3,.5),hub] : s === 'bar' ? [box(6, 0.5, 1.6), hub] : [box(6, 0.5, 1.6), box(1.6, 0.5, 6), hub]; },
  create: (part, ctx) => new Rotor(part, ctx),
  editorGizmo: (part, kit) => { const sp = num(part, 'speed', 45); const sg = Math.sign(sp) || 1; const g = kit.group(); g.add(arc([0, 0.9, 0], 3.5, 0, sg * 1.6, 'xz', 0xffe066));
    const a = sg * 1.6; g.add(arrowHead(kit, V3(Math.sin(a) * 3.5, 0.9, Math.cos(a) * 3.5), V3(Math.cos(a) * sg, 0, -Math.sin(a) * sg), 0xffe066)); return unscaled(g); },
};

// =====================================================================================
// Ferris wheel (spawns hidden mech_carriage entities that it poses every step)
// =====================================================================================
function carriageMesh(kit, c = 'yellow') {
  const g = kit.group(); const p = kit.roundedBox(2.2, 0.35, 1.6, 0.1, c); g.add(p);
  for (const sx of [-1, 1]) { const r = kit.cyl(0.05, 0.05, 1.1, 'metalDark', 6); r.position.set(sx * 0.9, 0.35, 0); g.add(r); const k = kit.box(0.1, 0.25, 1.6, 'white'); k.position.set(sx * 1.05, 0.35, 0); g.add(k); }
  const bar = kit.box(1.9, 0.08, 0.08, 'metalDark'); bar.position.y = 1.4; g.add(bar);
  return g;
}
const ferrisR = (part) => clamp(num(part, 'radius', 3.5), 2.5, 6);
function ferrisMesh(part, kit) {
  const R = ferrisR(part), n = Math.round(clamp(num(part, 'cars', 4), 2, 8)), hubY = R + 1.6; const g = kit.group();
  for (const sx of [-1, 1]) { const leg = kit.box(0.35, hubY + 0.6, 0.35, 'purple'); leg.position.set(sx * 1.3, 0, -1.3); leg.rotation.z = sx * 0.28; leg.position.x = sx * (1.3 + Math.tan(0.28) * (hubY / 2)); g.add(leg); }
  const base = kit.roundedBox(4.6, 0.4, 1.4, 0.1, 'metalDark'); base.position.z = -1.3; g.add(base);
  const wheel = kit.group(); wheel.position.set(0, hubY, -0.7); g.add(wheel);
  const rim = kit.mesh(new THREE.TorusGeometry(R, 0.14, 8, 48), 'pink'); wheel.add(rim);
  const rim2 = kit.mesh(new THREE.TorusGeometry(R * 0.55, 0.08, 6, 36), 'white'); wheel.add(rim2);
  const lamps = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2; const sp = kit.box(0.12, R, 0.12, 'white'); sp.rotation.z = -a; wheel.add(sp);
    const l = lamp(kit, i % 2 ? 'yellow' : 'teal', 0.13); l.position.set(Math.sin(a) * R, Math.cos(a) * R, 0.12); wheel.add(l); lamps.push(l); }
  const hub = gearUpright(kit, 0.7, 0.4, 'yellow', 10); wheel.add(hub);
  const axle = kit.cyl(0.18, 0.18, 1.6, 'metal', 10); axle.rotation.x = Math.PI / 2; axle.position.set(0, hubY, -1.2); g.add(axle);
  const cars = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const c = carriageMesh(kit, ['yellow', 'teal', 'orange', 'green'][i % 4]); c.position.set(Math.sin(a) * R, hubY + Math.cos(a) * R - 1.45, 0.3); g.add(c); cars.push(c);
    const pin = kit.cyl(0.07, 0.07, 1.0, 'metalDark', 6); pin.rotation.x = Math.PI / 2; pin.position.set(Math.sin(a) * R, Math.cos(a) * R, 0); wheel.add(pin); }
  g.userData.refs = { wheel, cars, lamps, hubY, R, n };
  return g;
}
class Ferris extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.speed = num(part, 'speed', 25) * DEG; this.th = 0; this.kids = []; this._w = new THREE.Vector3();
    const { cars = [] } = this.refs; for (const c of cars) c.visible = false;
  }
  step(dt) {
    const { wheel, R = 3.5, n = 4, hubY = 5, lamps = [] } = this.refs;
    if (!this.kids.length && !this._spawned) { this._spawned = true; for (let i = 0; i < n; i++) { const k = spawnPart(this.ctx, 'mech_carriage', this.pos, this.yaw, { color: i % 4 }); if (k) this.kids.push(k); } if (!this.kids.length) for (const c of this.refs.cars || []) c.visible = true; }
    this.th += this.speed * dt; if (wheel) wheel.rotation.z = -this.th;
    this.kids.forEach((k, i) => { const a = this.th + (i / n) * Math.PI * 2; toWorld(this, V3(Math.sin(a) * R, hubY + Math.cos(a) * R - 1.45, 0.3), this._w); k.setPose?.(this._w, this.yaw); });
    if (!this.kids.length) (this.refs.cars || []).forEach((c, i) => { const a = this.th + (i / n) * Math.PI * 2; c.position.set(Math.sin(a) * R, hubY + Math.cos(a) * R - 1.45, 0.3); });
    const k = Math.floor(this.t * 8); lamps.forEach((l, i) => { l.visible = (i + k) % 3 !== 0; });
  }
  dispose() { for (const k of this.kids) despawn(this.ctx, k); this.kids = []; }
}
const ferrisWheel = {
  id: 'ferris_wheel', category: 'contraptions', label: 'Ferris Wheel', description: 'Big wheel with swinging platforms that stay level',
  size: [8, 9, 3], scaleMode: 'uniform',
  props: { speed: { type: 'number', label: 'Speed (deg/s)', default: 25, min: -90, max: 90, step: 5 }, cars: { type: 'number', label: 'Cars', default: 4, min: 2, max: 8, step: 1 }, radius: { type: 'number', label: 'Radius', default: 3.5, min: 2.5, max: 6, step: 0.5 } },
  buildMesh: ferrisMesh,
  colliders: () => [box(4.6, 0.4, 1.4, [0, 0, -1.3])],
  create: (part, ctx) => new Ferris(part, ctx),
  editorGizmo: (part, kit) => { const R = ferrisR(part); const g = kit.group(); const sg = Math.sign(num(part, 'speed', 25)) || 1; g.add(arc([0, R + 1.6, 0.3], R, Math.PI, Math.PI + sg * 2.2, 'xy', 0xffe066)); return unscaled(g); },
};
const carriage = {
  id: 'mech_carriage', category: 'contraptions', label: 'Carriage', hidden: true, size: [2.2, 1.5, 1.6], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => carriageMesh(kit, ['yellow', 'teal', 'orange', 'green'][num(part, 'color', 0) % 4]),
  colliders: () => [box(2.2, 0.35, 1.6)],
  create: (part, ctx) => new Mech(part, ctx),
};

// =====================================================================================
// Seesaw + tilting platform (surface collider whose top tilts with theta)
// =====================================================================================
class TiltPlank extends Mech {
  constructor(part, ctx, cfg) {
    const S = { theta: 0 }; const descs = tiltColliders(cfg, S);
    super(part, ctx, { colliders: descs }); this.S = S; this.cfg = cfg; this.w = 0; this.maxT = cfg.max * DEG;
    this.period = Math.max(0.5, num(part, 'period', 4));
  }
  step(dt) {
    const c = this.cfg; let target = 0;
    if (c.mode === 'weight') {
      const L = c.len / 2;
      if (this.standing()) { const l = this.playerLocal(); if (l) target = -clamp(l.x / (L * 0.8), -1, 1) * this.maxT; }
      this.w += (22 * (target - this.S.theta) - 5 * this.w) * dt; this.S.theta = clamp(this.S.theta + this.w * dt, -this.maxT, this.maxT);
      if (Math.abs(this.S.theta) >= this.maxT - 1e-4 && Math.abs(this.w) > 1.2) { sfx(this.ctx, 'land', this.pos.clone(), { pitch: 0.6, volume: 0.5 }); this.w = -this.w * 0.15; }
    } else this.S.theta = this.maxT * Math.sin((this.t / this.period) * Math.PI * 2);
    if (this.refs.plank) this.refs.plank.rotation.z = this.S.theta;
    if (this.refs.gear) this.refs.gear.rotation.z = this.S.theta * 3;
  }
}
function tiltColliders(c, S) {
  const L = c.len / 2, t = c.th, pc = c.pivotY + t / 2, A = L * Math.tan(c.max * DEG), h = 2 * A + t;
  const tf = (u) => (A + clamp(u, -1, 1) * L * Math.tan(S.theta) + t) / h;
  const bf = (u) => (A + clamp(u, -1, 1) * L * Math.tan(S.theta)) / h;
  return [surface(c.len, h, c.w, tf, [0, pc - A - t / 2, 0], {}, bf), box(0.6, c.pivotY - 0.05, c.w * 0.5)];
}
const SEESAW = { len: 7, th: 0.4, w: 2, pivotY: 1.0, max: 20, mode: 'weight' };
const TILT = { len: 6, th: 0.4, w: 2.4, pivotY: 1.2, max: 18, mode: 'time' };
function tiltMesh(part, kit, c, seesaw) {
  const g = kit.group();
  for (const sx of [-1, 1]) { const w = kit.wedge(c.w * 0.6, c.pivotY, 0.8, seesaw ? 'wood' : 'metal'); w.rotation.y = sx * Math.PI / 2; w.position.x = -sx * 0.4; g.add(w); }
  const plank = kit.group(); plank.position.y = c.pivotY + c.th / 2; g.add(plank);
  const b = kit.roundedBox(c.len, c.th, c.w, 0.1, seesaw ? 'red' : 'teal'); b.position.y = -c.th / 2; plank.add(b);
  if (seesaw) {
    for (const sx of [-1, 1]) { const hd = kit.box(0.15, 0.6, 1.2, 'yellow'); hd.position.set(sx * (c.len / 2 - 0.9), c.th / 2, 0); plank.add(hd); const s = kit.box(1.2, 0.05, c.w * 0.9, 'white'); s.position.set(sx * (c.len / 2 - 0.4), c.th / 2, 0); plank.add(s); }
  } else { const st = stripes(kit, c.len * 0.9, 0.05, 0.5, 10); st.position.y = c.th / 2; plank.add(st); }
  const gr = gearUpright(kit, 0.45, 0.2, 'yellow', 8); gr.position.set(0, c.pivotY + c.th / 2 - 0.05, c.w / 2 + 0.05); g.add(gr);
  const gr2 = gr.clone(); gr2.position.z = -c.w / 2 - 0.05; g.add(gr2);
  g.userData.refs = { plank, gear: gr };
  return g;
}
const seesaw = {
  id: 'seesaw', category: 'contraptions', label: 'Seesaw', description: 'Tips toward whichever side you stand on',
  size: [7, 1.6, 2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => tiltMesh(part, kit, SEESAW, true),
  colliders: () => tiltColliders(SEESAW, { theta: 0 }),
  create: (part, ctx) => new TiltPlank(part, ctx, SEESAW),
};
const tiltPlatform = {
  id: 'tilt_platform', category: 'contraptions', label: 'Tilting Platform', description: 'Rocks side to side on a timer',
  size: [6, 1.8, 2.4], scaleMode: 'none',
  props: { period: { type: 'number', label: 'Period (s)', default: 4, min: 1, max: 12, step: 0.5 } },
  buildMesh: (part, kit) => tiltMesh(part, kit, TILT, false),
  colliders: () => tiltColliders(TILT, { theta: 0 }),
  create: (part, ctx) => new TiltPlank(part, ctx, TILT),
  editorGizmo: (part, kit) => { const g = kit.group(); g.add(arc([0, TILT.pivotY, 1.4], 3.2, Math.PI / 2 - 0.32, Math.PI / 2 + 0.32, 'xy', 0xffe066)); return unscaled(g); },
};

// =====================================================================================
// Spring + trampoline
// =====================================================================================
const springCols = (part) => { // foot, coil, cushion: only the cushion throws Lad
  const P = springSize(part), { sr, sh } = P;
  return [cyl(P.footR / sr, P.foot / sh), cyl((P.coilR + P.wire) / sr, P.span / sh, [0, P.foot / sh, 0]), cyl(P.r / sr, P.cushion / sh, [0, (P.foot + P.span) / sh, 0])];
};
class SpringEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.cd = 0; this.sq = 0; this.sv = 0; this.power = num(part, 'power', 24);
    this.size = springSize(part); this.coil = this.object3D.getObjectByName('coil'); this.top = this.object3D.getObjectByName('top');
  }
  fire() {
    if (this.cd > 0) return; const p = this.player; if (!p) return;
    const pound = poundNow(p); // asked first: the bounce ends the pound
    this.cd = 0.25; this.sq = pound ? -0.65 : -0.55; this.sv = 0;
    try { bounceOn(p, this, this.power); } catch (e) { console.error(e); }
    this.sfx('spring', { pitch: (pound ? 0.75 : 0.9) + (24 / this.power) * 0.2 }); this.burst('ring', this.world(0, 0.8, 0), { color: 0xffd23f, count: pound ? 18 : 10 });
  }
  onCushion(p) { const c = p?.groundCollider, l = c?.owner === this && this.playerLocal(); return l ? c === this.handle(2) || l.y > 0.6 : null; }
  onContact(p, c) { if ((c?.kind === 'ground' || c?.kind === 'stomp') && (c.collider ? c.collider === this.handle(2) : true)) this.fire(); }
  step(dt) {
    this.cd -= dt; const p = this.ctx.borrow?.subject || this.player, on = p?.grounded ? this.onCushion(p) : null;
    if (on ?? this.near()) this.fire();
    this.sv += (-180 * this.sq - 10 * this.sv) * dt; this.sq += this.sv * dt;
    if (this.coil && this.top) springPose(this.coil, this.top, this.sq, this.size);
  }
  near() { const p = this.ctx.borrow?.subject || this.player, l = p && p.grounded !== false && (p.vel?.y ?? 0) <= 0.5 && this.playerLocal(); return !!l && Math.hypot(l.x, l.z) <= 0.8 && Math.abs(l.y - 0.83) <= 0.2; }
}
const spring = {
  id: 'spring_pad', category: 'contraptions', fitsInside: true, label: 'Spring Pad', description: 'Bounces you high (hold jump for extra height, ground pound for more)',
  size: [1.6, 0.83, 1.6], scaleMode: 'radial', palette: SPRING_PALETTE,
  props: { power: { type: 'number', label: 'Bounce', default: 24, min: 8, max: 40, step: 1 } },
  buildMesh: springMesh, colliders: springCols,
  create: (part, ctx) => new SpringEnt(part, ctx),
};
// The legacy Spring Pad, for old levels and the legacy library (systems/pieceEra.js). It bounces like everything bouncy does now.
function oldSpringMesh(part, kit) {
  const g = kit.group(); g.add(kit.cyl(0.8, 0.85, 0.18, 'metalDark', 20));
  const coil = kit.group(); coil.position.y = 0.18; g.add(coil);
  for (let i = 0; i < 4; i++) { const t = kit.mesh(new THREE.TorusGeometry(0.45, 0.07, 8, 20), i % 2 ? 'metal' : 'white'); t.rotation.x = Math.PI / 2; t.position.y = 0.06 + i * 0.12; coil.add(t); }
  const top = kit.group(); top.position.y = 0.6; g.add(top);
  top.add(kit.cyl(0.78, 0.72, 0.14, 'red', 24)); const st = kit.cyl(0.35, 0.35, 0.03, 'yellow', 5); st.position.y = 0.14; top.add(st);
  g.userData.refs = { coil, top };
  return g;
}
class OldSpringEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.sq = 0; this.sv = 0; this.power = num(part, 'power', 24); }
  fire() {
    if (this.cd > 0) return; const p = this.player; if (!p) return;
    const pound = poundNow(p); this.cd = 0.25; this.sq = pound ? -0.65 : -0.6; this.sv = 0;
    try { bounceOn(p, this, this.power); } catch (e) { console.error(e); }
    this.sfx('spring', { pitch: 0.9 + (24 / this.power) * 0.2 }); this.burst('ring', this.world(0, 0.8, 0), { color: 0xffd23f, count: 10 });
  }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.fire(); }
  step(dt) {
    this.cd -= dt; if (this.standing({ hx: 0.8, hz: 0.8, top: 0.75 })) this.fire();
    this.sv += (-180 * this.sq - 10 * this.sv) * dt; this.sq += this.sv * dt;
    const s = clamp(1 + this.sq, 0.35, 1.8); const { coil, top } = this.refs;
    if (coil) coil.scale.set(1 - this.sq * 0.15, s, 1 - this.sq * 0.15); if (top) top.position.y = 0.18 + 0.42 * s;
  }
}
const oldSpring = {
  id: 'spring', category: 'contraptions', label: 'Spring Pad', description: 'Bounces you high (hold jump for extra height)',
  size: [1.6, 0.75, 1.6], scaleMode: 'radial',
  props: { power: { type: 'number', label: 'Bounce', default: 24, min: 8, max: 40, step: 1 } },
  buildMesh: oldSpringMesh, colliders: () => [cyl(0.8, 0.75)],
  create: (part, ctx) => new OldSpringEnt(part, ctx),
};
function trampMesh(part, kit) {
  const g = kit.group(); const lamps = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const leg = kit.cyl(0.09, 0.09, 0.8, 'metalDark', 8); leg.position.set(Math.sin(a) * 1.3, 0, Math.cos(a) * 1.3); leg.rotation.z = 0.1; g.add(leg); }
  const ring = kit.mesh(new THREE.TorusGeometry(1.45, 0.16, 10, 36), 'blue'); ring.rotation.x = Math.PI / 2; ring.position.y = 0.82; g.add(ring);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const p = kit.box(0.3, 0.06, 0.18, i % 2 ? 'yellow' : 'red'); p.position.set(Math.sin(a) * 1.45, 0.97, Math.cos(a) * 1.45); p.rotation.y = a; g.add(p); }
  const mat = kit.group(); mat.position.y = 0.78; g.add(mat);
  const m = kit.cyl(1.3, 1.3, 0.06, 'black', 28); mat.add(m); const dot = kit.cyl(0.45, 0.45, 0.02, 'pink', 20); dot.position.y = 0.06; mat.add(kit.trim(dot,2));
  g.userData.refs = { mat, lamps };
  return g;
}
class TrampEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.combo = 0; this.lastT = -9; this.dip = 0; this.dv = 0; this.base = num(part, 'power', 18); }
  fire() {
    if (this.cd > 0 || !this.player) return; this.cd = 0.25;
    this.combo = this.t - this.lastT < 1.2 ? Math.min(this.combo + 1, 3) : 0; this.lastT = this.t;
    const v = this.base + this.combo * 5; try { this.player.bounce?.(v); } catch (e) { console.error(e); }
    this.dip = -0.45; this.dv = 0; this.sfx('spring', { pitch: 0.7 + this.combo * 0.15 }); this.burst('star', this.world(0, 1, 0), { count: 4 + this.combo * 3 });
  }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.fire(); }
  step(dt) {
    this.cd -= dt; if (this.standing({ hx: 1.3, hz: 1.3, top: 0.85 })) this.fire();
    this.dv += (-150 * this.dip - 6 * this.dv) * dt; this.dip += this.dv * dt; if (this.refs.mat) { this.refs.mat.position.y = 0.78 + this.dip * 0.6; this.refs.mat.scale.set(1 - this.dip * 0.05, 1, 1 - this.dip * 0.05); }
  }
}
const trampoline = {
  id: 'trampoline', category: 'contraptions', label: 'Trampoline', description: 'Each bounce in a row goes higher',
  size: [3, 1, 3], scaleMode: 'xz',
  props: { power: { type: 'number', label: 'Base bounce', default: 18, min: 10, max: 30, step: 1 } },
  buildMesh: trampMesh, colliders: () => [cyl(1.45, 0.85)],
  create: (part, ctx) => new TrampEnt(part, ctx),
};

// =====================================================================================
// Conveyor (flags.conveyor; chevrons slide)
// =====================================================================================
function conveyorMesh(part, kit) {
  const g = kit.group(); const sp = num(part, 'speed', 3);
  for (const sx of [-1, 1]) { const rail = kit.box(0.2, 0.6, 4, 'metal'); rail.position.x = sx * 1.05; g.add(rail); const st = stripes(kit, 4, 0.08, 0.22, 10); st.rotation.y = Math.PI / 2; st.position.set(sx * 1.05, 0.6, 0); g.add(st); }
  const belt = kit.box(1.9, 0.5, 4, 'black'); g.add(belt);
  const rollers = [];
  for (const z of [-1.8, 1.8]) { const r = kit.cyl(0.25, 0.25, 1.86, 'metalDark', 12); r.rotation.z = Math.PI / 2; r.position.set(0.93, 0.25, z); const w = kit.group(r); g.add(w); rollers.push(w); }
  const chev = kit.group(); chev.position.y = 0.5; g.add(chev); const items = [];
  for (let i = 0; i < 5; i++) { const c = kit.group(); for (const sx of [-1, 1]) { const b = kit.box(0.75, 0.04, 0.18, 'yellow'); b.position.set(sx * 0.3, 0, 0); b.rotation.y = sx * 0.6 * Math.sign(sp || 1); c.add(b); } c.position.z = -1.6 + i * 0.8; chev.add(c); items.push(c); }
  g.userData.refs = { items, rollers };
  return g;
}
class ConveyorEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 3); }
  step(dt) {
    const d = (this.speed * dt) / (this.scale?.z || 1);
    for (const c of this.refs.items || []) { c.position.z += d; if (c.position.z > 1.8) c.position.z -= 4; if (c.position.z < -2.2) c.position.z += 4; c.visible = Math.abs(c.position.z) < 1.85; }
    for (const r of this.refs.rollers || []) r.children[0].rotation.x += (this.speed * dt) / 0.25;
  }
}
const conveyor = {
  id: 'conveyor', category: 'contraptions', label: 'Conveyor Belt', description: 'Carries you along its arrows (negative speed reverses)',
  size: [2.3, 0.6, 4], scaleMode: 'xz',
  props: { speed: { type: 'number', label: 'Speed', default: 3, min: -10, max: 10, step: 0.5 } },
  buildMesh: conveyorMesh, colliders: (part) => [box(2.3, 0.6, 4, [0, 0, 0], { conveyor: [0, num(part, 'speed', 3)] })],
  create: (part, ctx) => new ConveyorEnt(part, ctx),
};

// =====================================================================================
// Cannon: step in, it aims along yaw + pitch, charges, then launches you
// =====================================================================================
const PIVOT_Y = 1.45, BARREL = 2.4;
function cannonMesh(part, kit) {
  const pitch = clamp(num(part, 'pitch', 45), 5, 85) * DEG; const g = kit.group(); const lamps = [];
  g.add(kit.cyl(1.2, 1.35, 0.5, 'metalDark', 16)); const ring = kit.cyl(1.05, 1.05, 0.3, 'yellow', 16); ring.position.y = 0.5; g.add(ring);
  const turret = kit.group(); turret.position.y = 0.8; g.add(turret);
  for (const sx of [-1, 1]) { const ch = kit.roundedBox(0.3, 1.0, 1.2, 0.08, 'red'); ch.position.set(sx * 0.75, 0, 0); turret.add(ch); const b = kit.sphere(0.09, 'yellow'); b.position.set(sx * 0.92, 0.55, 0); turret.add(b); }
  for (let i = 0; i < 4; i++) { const l = lamp(kit, 'yellow', 0.1); const a = (i / 4) * Math.PI * 2 + 0.4; l.position.set(Math.sin(a) * 1.0, 0.82, Math.cos(a) * 1.0); g.add(l); lamps.push(l); }
  const pivot = kit.group(); pivot.position.y = PIVOT_Y; pivot.rotation.x = Math.PI / 2 - pitch; g.add(pivot);
  const barrel = kit.group(); pivot.add(barrel);
  const tube = kit.cyl(0.55, 0.7, BARREL, 'blue', 20); tube.position.y = -0.6; barrel.add(tube);
  const breech = kit.sphere(0.72, 'blue'); breech.position.y = -1.3; barrel.add(breech);
  for (const y of [0.1, 0.9]) { const b = kit.cyl(0.66 - y * 0.06, 0.66 - y * 0.06, 0.2, 'yellow', 20); b.position.y = y; barrel.add(b); }
  const lip = kit.mesh(new THREE.TorusGeometry(0.55, 0.13, 8, 24), 'yellow'); lip.rotation.x = Math.PI / 2; lip.position.y = BARREL - 0.6; barrel.add(lip);
  const hole = kit.cyl(0.45, 0.45, 0.05, 'black', 20); hole.position.y = BARREL - 0.62; barrel.add(hole);
  const axle = kit.cyl(0.2, 0.2, 1.7, 'metal', 10); axle.rotation.z = Math.PI / 2; axle.position.y = PIVOT_Y; axle.position.x = 0; const ax = kit.group(axle); ax.position.y = 0; g.add(ax);
  g.userData.refs = { barrel, pivot, lamps };
  return g;
}
class CannonEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.pitch = clamp(num(part, 'pitch', 45), 5, 85) * DEG; this.power = num(part, 'power', 26); this.charge = Math.max(0.2, num(part, 'charge', 0.8));
    this.state = 'idle'; this.timer = 0; this.armed = true; this.recoil = 0;
    const d = V3(0, Math.sin(this.pitch), Math.cos(this.pitch)); this.dirL = d; this.muzzleL = V3(0, PIVOT_Y, 0).addScaledVector(d, BARREL - 0.4);
    // Mountable contract: the player "rides" the cannon while it charges (hidden, protected, jump does not eject).
    this.mountable = true; this.hidePlayer = true; this.usesJump = true; this.protectsPlayer = true; this.seatOffset = [0, PIVOT_Y - 0.6, 0];
  }
  drive() { /* charging is automatic */ }
  onMount() { if (this.state !== 'charge') this.load(); }
  onDismount() { if (this.state === 'charge') { this.state = 'cool'; this.timer = 0.6; } }
  load() { this.state = 'charge'; this.timer = 0; this.armed = false; this.sfx('pound', { pitch: 1.4 }); this.burst('poof', this.world(0, 1.6, 0), { count: 6 }); }
  step(dt) {
    const p = this.player; const l = this.playerLocal(); const { barrel, lamps = [] } = this.refs;
    if (p && l) {
      const d = Math.hypot(l.x, l.z); const near = d < 1.25 + (p.radius ?? 0.4) + 0.2 && l.y > -0.3 && l.y < 2.6;
      if (!near && d > 2.4) this.armed = true;
      if (this.state === 'idle' && this.armed && near && !p.mounted && (p.vel?.y ?? 0) <= 0.5) {
        let ok = false; try { ok = p.mount ? p.mount(this) !== false && p.mounted === this : false; } catch (e) { ok = false; }
        if (!ok) { this.load(); this.hid = p; if (p.object3D) p.object3D.visible = false; }
      }
    }
    if (this.state === 'charge') {
      this.timer += dt; const k = this.timer / this.charge;
      if (p && p.mounted !== this) { toWorld(this, V3(0, PIVOT_Y - 0.6, 0), p.pos); p.vel?.set?.(0, 0, 0); if (this.hid && p.object3D) p.object3D.visible = false; }
      if (barrel) { barrel.position.x = Math.sin(this.t * 70) * 0.05 * k; barrel.scale.set(1 + k * 0.12, 1 - k * 0.08, 1 + k * 0.12); }
      lamps.forEach((lp, i) => { lp.visible = Math.floor(this.timer * (6 + k * 14)) % lamps.length !== i; });
      if (Math.floor(this.timer * 8) !== Math.floor((this.timer - dt) * 8)) this.sfx('switch', { pitch: 1 + k, volume: 0.4 });
      if (this.timer >= this.charge || !p) this.fire(p);
    }
    if (this.state === 'cool') { this.timer -= dt; if (this.timer <= 0) this.state = 'idle'; }
    this.recoil = damp(this.recoil, 0, 0.12, dt);
    if (barrel && this.state !== 'charge') { barrel.position.set(0, -this.recoil, 0); barrel.scale.set(1 + this.recoil * 0.2, 1 - this.recoil * 0.1, 1 + this.recoil * 0.2); }
    if (this.state === 'idle') lamps.forEach((lp, i) => { lp.visible = Math.floor(this.t * 2) % 4 === i || this.armed; });
  }
  fire(p) {
    this.state = 'cool'; this.timer = 1.0; this.recoil = 0.6;
    const m = toWorld(this, this.muzzleL); const d = dirWorld(this.yaw, this.dirL.x, this.dirL.y, this.dirL.z);
    if (p) {
      if (this.hid && p.object3D) p.object3D.visible = true; this.hid = null;
      if (p.mounted === this) { try { p.dismount?.(true); } catch (e) { /* */ } }
      p.pos.copy(m); p.yaw = this.yaw;
      // lock steering for (almost) the whole ballistic flight so the arc matches the editor preview; then air control returns
      const vy = d.y * this.power, tUp = Math.max(0, vy) / 38, hUp = (Math.max(0, vy) ** 2) / 76, tDown = Math.sqrt((2 * (hUp + 1.5)) / 62);
      const lockMs = clamp((tUp + tDown) * 1000 * 0.9, 350, 3000);
      try { if (p.launch) p.launch(d.clone().multiplyScalar(this.power), { lockMs }); else p.vel?.copy?.(d.clone().multiplyScalar(this.power)); } catch (e) { console.error(e); }
    }
    this.sfx('cannon'); shake(this.ctx, 0.35, 250);
    this.burst('smoke', m, { count: 16, speed: 4, size: 1.2 }); this.burst('fire', m, { count: 8 });
  }
  dispose() { if (this.hid?.object3D) this.hid.object3D.visible = true; }
}
function trajectory(pitchDeg, power) {
  const p = clamp(pitchDeg, 5, 85) * DEG; const d = V3(0, Math.sin(p), Math.cos(p)); const pos = V3(0, PIVOT_Y, 0).addScaledVector(d, BARREL - 0.4);
  const vel = d.clone().multiplyScalar(power); const pts = [pos.clone()];
  for (let i = 0; i < 160 && pos.y > -8; i++) { const dt = 0.03; vel.y -= (vel.y > 0 ? 38 : 62) * dt; pos.addScaledVector(vel, dt); pts.push(pos.clone()); }
  return pts;
}
const cannon = {
  id: 'cannon', category: 'contraptions', label: 'Launch Cannon', description: 'Hop in: it charges up and fires you along its aim',
  size: [2.6, 3.5, 2.6], scaleMode: 'none',
  props: {
    pitch: { type: 'number', label: 'Aim pitch (deg)', default: 45, min: 5, max: 85, step: 5 },
    power: { type: 'number', label: 'Power', default: 26, min: 10, max: 50, step: 1 },
    charge: { type: 'number', label: 'Charge time (s)', default: 0.8, min: 0.2, max: 3, step: 0.1 },
  },
  buildMesh: cannonMesh, colliders: () => [cyl(1.25, 0.8)],
  create: (part, ctx) => new CannonEnt(part, ctx),
  editorGizmo: (part, kit) => {
    const g = kit.group(); const pts = trajectory(num(part, 'pitch', 45), num(part, 'power', 26));
    g.add(line(pts, 0xffb347)); const a = pts[Math.min(8, pts.length - 1)], b = pts[Math.min(9, pts.length - 1)]; g.add(arrowHead(kit, a, b.clone().sub(a), 0xff6a3d, 0.5));
    return unscaled(g);
  },
};

// =====================================================================================
// Switch (step or pound; toggle / timed / once)
// =====================================================================================
function switchMesh(part, kit) {
  const c = chanColor(chan(part)); const g = kit.group();
  g.add(kit.roundedBox(1.6, 0.3, 1.6, 0.08, 'metalDark'));
  const ring = kit.mesh(new THREE.TorusGeometry(.665,.055,8,32),OFF); ring.rotation.x=Math.PI/2; ring.position.y=.35; g.add(ring);
  const btn = kit.group(); btn.position.y = 0.308; g.add(btn);
  const b = kit.cyl(0.55, 0.6, 0.28, c, 24); btn.add(b); const sh = kit.cyl(0.38, 0.38, 0.04, 'white', 20); sh.position.y = 0.28; btn.add(kit.trim(sh,2));
  if (str(part, 'trigger', 'step') === 'pound') { const ar = kit.cone(0.22, 0.25, 'white', 4); ar.rotation.x = Math.PI; ar.position.y = 0.56; btn.add(ar); }
  rivets(kit, g, 1.6, 1.6, 0.36);
  track(part, b, 'switch');
  g.userData.refs = { btn, ring, color: c };
  return g;
}
class SwitchEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.channel = chan(part); this.mode = str(part, 'mode', 'toggle', ['toggle', 'timed', 'once']); this.trig = str(part, 'trigger', 'step', ['step', 'pound']);
    this.dur = Math.max(0.5, num(part, 'time', 5)); this.on = sigGet(ctx, this.channel); this.wasOn = false; this.timer = 0; this.used = false; this.press = 0;
  }
  onSignal(ch, on) { if (ch === this.channel) this.on = !!on; }
  saveTravel(){return {used:this.used,timer:this.timer}}
  loadTravel(v){this.used=!!v.used;this.timer=Math.max(0,Math.min(this.dur,+v.timer||0))}
  onHit(hit) { if (hit?.kind === 'pound') { this.activate(); this.wasOn = true; } }
  activate() {
    if (this.used) return; const S = this.ctx.signals; this.press = 1; this.burst('star', this.world(0, 0.6, 0), { count: 6, color: this.refs.color });
    this.sfx('switch');
    if (this.mode === 'toggle') { if (S?.toggle) S.toggle(this.channel); else S?.set?.(this.channel, !this.on); this.on = S ? sigGet(this.ctx, this.channel) : !this.on; }
    else { S?.set?.(this.channel, true); this.on = true; if (this.mode === 'once') this.used = true; else this.timer = this.dur; }
  }
  step(dt) {
    const p = this.player; const st = this.standing({ hx: 0.7, hz: 0.7, top: 0.55 });
    const ok = st && (this.trig === 'step' || playerPound(p));
    if (ok && !this.wasOn) this.activate();
    this.wasOn = st;
    if (this.mode === 'timed' && this.timer > 0) {
      const prev = this.timer; this.timer -= dt; const rate = this.timer < 1.5 ? 8 : 2;
      if (Math.floor(prev * rate) !== Math.floor(this.timer * rate)) this.sfx('switch', { pitch: 1.8, volume: 0.25 });
      if (this.timer <= 0) { this.ctx.signals?.set?.(this.channel, false); this.on = false; this.sfx('switch', { pitch: 0.6 }); }
    }
    this.press = damp(this.press, 0, 0.15, dt);
    const down = this.used || this.on ? 0.6 : 0; const { btn, ring, color } = this.refs;
    if (btn) btn.scale.y = clamp(1 - Math.max(down, this.press) * 0.75, 0.2, 1);
    const lit = this.on && !(this.mode === 'timed' && this.timer < 1.5 && Math.floor(this.timer * 8) % 2 === 0);
    if (ring && this._lit !== lit) { this._lit = lit; setMat(ring, lit ? glow(this.ctx.kit, color) : this.ctx.kit.mat(OFF)); }
  }
}
const switchDef = {
  id: 'switch', category: 'contraptions', label: 'Switch', description: 'Step on (or ground-pound) to send a signal on its channel',
  size: [1.6, 0.6, 1.6], scaleMode: 'xz', linkGroup: 'switch',
  props: {
    channel: chProp,
    mode: { type: 'select', label: 'Mode', options: ['toggle', 'timed', 'once'], default: 'toggle' },
    trigger: { type: 'select', label: 'Trigger', options: ['step', 'pound'], default: 'step', tip: 'Step allows walking or jumping onto the switch. Pound requires a ground pound.' },
    time: { type: 'number', label: 'Timed duration (s)', default: 5, min: 1, max: 30, step: 0.5 },
  },
  buildMesh: switchMesh, colliders: () => [box(1.6, 0.5, 1.6)],
  create: (part, ctx) => new SwitchEnt(part, ctx),
  editorGizmo: (part) => channelLinks(part, ['receiver']),
};

// =====================================================================================
// Door (signal) + locked door (key)
// =====================================================================================
function doorMesh(part, kit, locked) {
  const g = kit.group(); const fc = locked ? 'gold' : 'metal';
  for (const sx of [-1, 1]) { const p = kit.roundedBox(0.5, 3.5, 0.7, 0.08, fc); p.position.x = sx * 1.25; g.add(p); }
  const lin = kit.roundedBox(3, 0.5, 0.7, 0.08, fc); lin.position.y = 3; g.add(lin);
  const anchor = kit.group(); anchor.position.y = 3; g.add(anchor);
  const panel = kit.group(); panel.position.y = -3; anchor.add(panel);
  panel.add(kit.box(2, 3, 0.3, locked ? 'wood' : 'stone'));
  for (let i = 1; i < 6; i++) { const sl = kit.box(2.02, 0.06, 0.34, locked ? 'woodDark' : 'stoneDark'); sl.position.y = i * 0.5; panel.add(sl); }
  let lock = null, lampM = null;
  if (locked) {
    lock = kit.group(); lock.position.set(0, 1.3, 0.2); panel.add(lock);
    lock.add(kit.roundedBox(0.7, 0.6, 0.2, 0.06, 'gold')); const sh = kit.mesh(new THREE.TorusGeometry(0.22, 0.07, 8, 16, Math.PI), 'metal'); sh.position.y = 0.6; lock.add(sh);
    const kh = kit.cyl(0.07, 0.07, 0.05, 'black', 10); kh.rotation.x = Math.PI / 2; kh.position.set(0, 0.32, 0.11); lock.add(kh);
    const lock2 = lock.clone(); lock2.position.z = -0.2; lock2.rotation.y = Math.PI; panel.add(lock2); lock.userData.twin = lock2;
  } else {
    lampM = lamp(kit, chanColor(chan(part)), 0.16); lampM.position.set(0, 3.25, 0.38); g.add(lampM);
    const l2 = lampM.clone(); l2.position.z = -0.38; g.add(l2); lampM.userData.twin = l2;
    const mark = kit.box(0.6, 0.6, 0.04, chanColor(chan(part))); mark.position.set(0, 1.5, 0.16); mark.rotation.z = Math.PI / 4; panel.add(mark);
  }
  if (!locked) track(part, lin, 'receiver');
  g.userData.refs = { anchor, lock, lamp: lampM };
  return g;
}
const doorColliders = () => [box(0.5, 3.5, 0.7, [-1.25, 0, 0]), box(0.5, 3.5, 0.7, [1.25, 0, 0]), box(3, 0.5, 0.7, [0, 3, 0]), box(2, 3, 0.4)];
class DoorEnt extends Mech {
  constructor(part, ctx, locked) {
    super(part, ctx); this.locked = locked; this.channel = chan(part); this.inv = bool(part, 'inverted', false);
    this.sig = sigGet(ctx, this.channel); this.open = this.wantOpen() ? 1 : 0; this.unlocked = false; this.msgT = 0; this.lockFall = 0; this._pl = null;
  }
  saveTravel(){return {unlocked:this.unlocked}}
  loadTravel(v){if(this.locked&&v.unlocked){this.unlocked=true;this.open=1;this.lockFall=2;this._first=undefined;this.step(0)}}
  wantOpen() { return this.locked ? this.unlocked : this.sig !== this.inv; }
  onSignal(ch, on) { if (!this.locked && ch === this.channel) { const was = this.wantOpen(); this.sig = !!on; if (was !== this.wantOpen()) { this.sfx('door'); shake(this.ctx, 0.08, 150); } } }
  step(dt) {
    if (this.locked && !this.unlocked) {
      const l = this.playerLocal(); this.msgT -= dt;
      if (l && Math.abs(l.x) < 1.6 && Math.abs(l.z) < 2.2 && l.y > -0.5 && l.y < 2.5) {
        let ok = false; try { ok = !!this.ctx.game?.useKey?.(); } catch (e) { ok = false; }
        if (ok) { this.unlocked = true; this.sfx('key'); this.sfx('door'); this.burst('sparkle', this.world(0, 1.5, 0.4), { count: 20, color: 0xffd23f }); this.burst('sparkle', this.world(0, 1.5, -0.4), { count: 20, color: 0xffd23f }); }
        else if (this.msgT <= 0) { this.msgT = 3; toast(this.ctx, 'Locked! Find a key.'); this.sfx('ui', { pitch: 0.6 }); }
      }
    }
    const tgt = this.wantOpen() ? 1 : 0; const prev = this.open;
    this.open = tgt ? Math.min(1, this.open + dt / 0.8) : Math.max(0, this.open - dt / 0.6);
    if (this.open !== prev || this._first === undefined) {
      this._first = 1; const e = smooth(this.open); const { anchor } = this.refs;
      if (anchor) anchor.scale.y = 1 - e * 0.94;
      if (tgt === 0 && this.open < 0.5) this.setColEnabled(3, true); else if (this.open > 0.5) this.setColEnabled(3, false);
      if (tgt === 0 && prev > 0 && this.open < 0.25) this.crushCheck();
    }
    if (this.locked && this.unlocked && this.refs.lock) {
      this.lockFall += dt; const k = this.lockFall; for (const L of [this.refs.lock, this.refs.lock.userData.twin]) if (L) { L.visible = k < 1; L.position.y = 1.3 + 2.5 * k - 9 * k * k; L.rotation.z = k * 8; }
    }
    if (this.refs.lamp) { const lit = this.wantOpen(); if (this._lit !== lit) { this._lit = lit; const m = lit ? glow(this.ctx.kit, chanColor(this.channel)) : this.ctx.kit.mat(OFF); setMat(this.refs.lamp, m); setMat(this.refs.lamp.userData.twin, m); } }
  }
  crushCheck() { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1 && Math.abs(l.z) < 0.4 + 0.4 && l.y < 3) { const p = this.player; const s = l.z >= 0 ? 1 : -1; p.pos.copy(toWorld(this, V3(l.x, l.y, s * 0.85))); } }
}
// The way through is blocked flush with the frame, so Lad stops clear of the padlock and there is nothing to climb on.
const lockedCols = (part) => {
  const { W, H, F, w, d, s: [x, y, z] } = doorSize(part), post = (k) => box(F / x, H / y, d / z, [k * (w - F) / 2 / x, 0, 0]);
  return [post(-1), post(1), box(w / x, F / y, d / z, [0, H / y, 0]), box(W / x, H / y, d / z)];
};
class LockedDoorEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.unlocked = false; this.open = 0; this.side = 1; this.msgT = 0; this.shakeT = 0; this.fall = 0; this.swung = null; // side: which way it swings, away from whoever unlocked it
    this.size = doorSize(part); const n = (k) => this.object3D.getObjectByName(k);
    this.leaves = leaves(this.size).map((l) => ({ ...l, node: n(l.name) })); this.locks = [n('lock'), n('lock2')].filter(Boolean); this.lockY = this.locks[0]?.position.y || 0;
  }
  saveTravel() { return { unlocked: this.unlocked, side: this.side }; }
  loadTravel(v) { if (!v.unlocked) return; this.unlocked = true; this.side = v.side || 1; this.open = 1; this.fall = 2; this.step(0); }
  step(dt) {
    this.msgT -= dt; this.shakeT += dt;
    if (!this.unlocked) this.tryKey();
    if (this.unlocked) { this.open = Math.min(1, this.open + dt / 0.8); this.fall += dt; }
    this.setColEnabled(3, this.open < 0.4);
    if (this.open === 1 && !this.swung) this.addSwung();
    this.pose();
  }
  tryKey() {
    const l = this.playerLocal(); if (!l || Math.abs(l.x) >= 1.6 || Math.abs(l.z) >= 2.2 || l.y <= -0.5 || l.y >= 2.5) return;
    let ok = false; try { ok = !!this.ctx.game?.useKey?.(); } catch (e) { ok = false; }
    if (ok) {
      this.unlocked = true; this.side = l.z > 0 ? -1 : 1; this.sfx('key'); this.sfx('door');
      for (const z of [0.4, -0.4]) this.burst('sparkle', this.world(0, 1.5, z), { count: 20, color: 0xffd23f });
    } else if (this.msgT <= 0) { this.msgT = 3; this.shakeT = 0; toast(this.ctx, 'Locked! Find a key.'); this.sfx('ui', { pitch: 0.6 }); }
  }
  pose() {
    const k = this.open, e = smooth(k) + Math.sin(Math.min(1, k) * Math.PI) * 0.06 * k; // starts slowly and swings a touch too far
    for (const l of this.leaves) if (l.node) swing(l.node, l, this.size, e, this.side);
    const f = this.fall; // the padlock hops off and drops
    this.locks.forEach((L, i) => { L.visible = !this.unlocked || f < 1; L.position.y = this.lockY + 2.5 * f - 9 * f * f; L.rotation.set(0, i ? Math.PI : 0, this.unlocked ? f * 8 : rattle(Math.min(this.shakeT, this.t % 3))); }); // all three: a copied node may write a half turn another way
  }
  // the open doors are solid too, once nobody stands where they stop
  addSwung() {
    const { d, H, thick, s: [x, y, z] } = this.size, c = Math.cos(OPEN), n = Math.sin(OPEN), t = thick / 2, pl = this.playerLocal(), quads = this.leaves.map((l) => {
      const at = (u, v) => [(l.x + l.s * (c * u - n * v)) / x, this.side * (d / 2 + n * u + c * v) / z]; return [at(0, -t), at(l.w, -t), at(l.w, t), at(0, t)]; });
    if (pl && pl.y < 3.5 && quads.some((q) => { const X = q.map((a) => a[0] * x), Z = q.map((a) => a[1] * z), a = pl.x * x, b = pl.z * z; return a > Math.min(...X) - 0.5 && a < Math.max(...X) + 0.5 && b > Math.min(...Z) - 0.5 && b < Math.max(...Z) + 0.5; })) return;
    this.swung = quads.map((q) => this.addCollider(poly(q, H / y)));
  }
}
const door = {
  id: 'door', category: 'contraptions', label: 'Signal Door', description: 'Rolls open while its channel is ON (or OFF if inverted)',
  size: [3, 3.5, 0.7], scaleMode: 'xyz', linkGroup: 'receiver',
  props: { channel: chProp, inverted: { type: 'bool', label: 'Inverted', default: false } },
  buildMesh: (part, kit) => doorMesh(part, kit, false), colliders: doorColliders,
  create: (part, ctx) => new DoorEnt(part, ctx, false),
  editorGizmo: (part) => channelLinks(part, ['switch'], 1.8),
};
const oldLockedDoor = { // legacy: the Build 42 door, which rolls up. The remade one is padlock_door
  id: 'locked_door', category: 'contraptions', label: 'Locked Door', description: 'Walk up with a key to unlock it',
  size: [3, 3.5, 0.7], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => doorMesh(part, kit, true), colliders: doorColliders,
  create: (part, ctx) => new DoorEnt(part, ctx, true),
};
const lockedDoor = {
  id: 'padlock_door', category: 'contraptions', label: 'Locked Door', description: 'Walk up with a key to unlock it',
  size: [3, 3.5, 0.7], scaleMode: 'xyz', props: {}, palette: DOOR_PALETTE, paletteKeeps: ['#c4cfe8', '#4a3b52'], // the shackle and the keyhole
  buildMesh: lockedDoorMesh, colliders: lockedCols,
  create: (part, ctx) => new LockedDoorEnt(part, ctx),
};

// =====================================================================================
// Crumble platform
// =====================================================================================
function crumbleMesh(part, kit) {
  const g = kit.group(); const pieces = [];
  const cols = ['sand', 0xe8c873, 0xf0d58a, 0xdcb960];
  for (let i = 0; i < 4; i++) { const sx = i % 2 ? 1 : -1, sz = i < 2 ? -1 : 1; const p = kit.group(); p.position.set(sx * 0.5, 0, sz * 0.5); const b = kit.roundedBox(0.96, 0.5, 0.96, 0.08, cols[i]); p.add(b);
    const cr = kit.box(0.5, 0.03, 0.06, 'dirtDark'); cr.position.set(-sx * 0.1, 0.5, sz * 0.15); cr.rotation.y = 0.5 * sx; p.add(cr); g.add(p); pieces.push(p); }
  g.userData.refs = { pieces };
  return g;
}
class CrumbleEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = 'idle'; this.timer = 0; this.vel = [0, 0, 0, 0]; this.delay = num(part, 'delay', 0.6); this.respawn = num(part, 'respawn', 3); }
  step(dt) {
    const pcs = this.refs.pieces || [];
    if (this.state === 'idle' && this.standing({ hx: 1, hz: 1, top: 0.5 })) { this.state = 'shake'; this.timer = 0; this.sfx('break', { pitch: 1.6, volume: 0.4 }); }
    if (this.state === 'shake') {
      this.timer += dt; const k = this.timer / this.delay;
      pcs.forEach((p, i) => { p.position.y = Math.sin(this.t * 60 + i * 2) * 0.04 * (0.5 + k); p.rotation.z = Math.sin(this.t * 45 + i) * 0.04 * k; });
      if (Math.random() < dt * 12) this.burst('dust', this.world((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2), { count: 2 });
      if (this.timer >= this.delay) { this.state = 'fall'; this.timer = 0; this.setColEnabled(0, false); this.sfx('break'); this.burst('debris', this.world(0, 0.3, 0), { count: 12, color: 0xe8c873 }); this.vel = pcs.map(() => -Math.random() * 2); }
    } else if (this.state === 'fall') {
      this.timer += dt;
      pcs.forEach((p, i) => { this.vel[i] -= 30 * dt; p.position.y += this.vel[i] * dt; p.rotation.x += dt * (i - 1.5) * 2; p.rotation.z += dt * (1.5 - i); p.visible = this.timer < 1.6; });
      if (this.timer >= this.respawn) { this.state = 'grow'; this.timer = 0; pcs.forEach((p, i) => { p.position.y = 0; p.rotation.set(0, 0, 0); p.visible = true; p.scale.setScalar(0.01); }); }
    } else if (this.state === 'grow') {
      this.timer += dt; const k = Math.min(1, this.timer / 0.35); const s = 1 + Math.sin(k * Math.PI) * 0.15 * (1 - k) + (k - 1) * 0.0;
      pcs.forEach((p) => p.scale.setScalar(Math.max(0.01, k * s)));
      if (k >= 1) { this.state = 'idle'; this.setColEnabled(0, true); pcs.forEach((p) => p.scale.setScalar(1)); this.burst('poof', this.world(0, 0.3, 0), { count: 5 }); }
    }
  }
}
// the remade one: a cracked slab whose own pieces lean, fall and climb back (src/successor/models/pieces/crumble_block.js). Same times, same solid
const T_FALL = 1.8, NEAR = 60 * 60;
class CrumbleBlock extends CrumbleEnt {
  constructor(part, ctx) { super(part, ctx); this.slab = this.object3D.getObjectByName('slab'); this.whole = this.slab?.getObjectByName('whole'); this.at = [0, 0]; }
  step(dt) {
    const g = this.slab, m = crumblePose; if (!g) return;
    if (this.state === 'idle') {
      if (this.standing({ hx: 1, hz: 1, top: 0.5 })) { this.state = 'shake'; this.timer = 0; this.sfx('break', { pitch: 1.6, volume: 0.4 }); }
      else { const p = this.player?.pos; if (!this.whole.visible || (p && p.distanceToSquared(this.pos) < NEAR)) m.poseIdle(g, this.t); return; }
    }
    this.timer += dt; const sx = this.scale.x, sz = this.scale.z;
    if (this.state === 'shake') {
      const l = this.playerLocal(); if (l) this.at = [clamp(l.x, -1, 1) * sx, clamp(l.z, -1, 1) * sz]; // the pieces under him go first
      m.poseShake(g, Math.min(1, this.timer / this.delay), this.t);
      { const n = Math.floor(this.timer * 12); if (n !== Math.floor((this.timer - dt) * 12)) this.burst('dust', this.world(Math.sin(n * 7.3), 0, Math.cos(n * 4.1)), { count: 2 }); }
      if (this.timer >= this.delay) { this.state = 'fall'; this.timer = 0; this.setColEnabled(0, false); this.sfx('break'); this.burst('dust', this.world(0, 0.3, 0), { count: 8 }); }
    } else if (this.state === 'fall') {
      if (this.timer < T_FALL) m.poseFall(g, this.timer, this.at); else m.poseGone(g);
      if (this.timer >= this.respawn) { this.state = 'grow'; this.timer = 0; }
    } else {
      m.poseRegrow(g, Math.min(1, this.timer / m.times.regrow));
      if (this.timer >= m.times.regrow) { this.state = 'idle'; this.setColEnabled(0, true); this.burst('dust', this.world(0, 0.1, 0), { count: 5 }); }
    }
  }
}
const crumble = {
  id: 'crumble_platform', category: 'contraptions', label: 'Crumble Block', description: 'Shakes then falls when stood on, regrows later',
  size: [2, 0.5, 2], scaleMode: 'xz',
  props: { delay: { type: 'number', label: 'Shake time (s)', default: 0.6, min: 0.1, max: 3, step: 0.1 }, respawn: { type: 'number', label: 'Respawn (s)', default: 3, min: 1, max: 15, step: 0.5 } },
  buildMesh: crumbleMesh, colliders: () => [box(2, 0.5, 2)],
  create: (part, ctx) => new CrumbleEnt(part, ctx),
};
const crumbleBlock = { ...crumble, id: 'crumble_block', description: 'Cracked stone: it shakes and falls apart when stood on, and grows back later. A larger one has more pieces',
  palette: CRUMBLE_PALETTE, hideWash: true, buildMesh: crumbleBlockMesh, create: (part, ctx) => new CrumbleBlock(part, ctx) };

// =====================================================================================
// Fan (wind column)
// =====================================================================================
function fanMesh(part, kit) {
  const g = kit.group(); g.add(kit.cyl(1.2, 1.3, 0.45, 'metalDark', 24));
  const rim = kit.mesh(new THREE.TorusGeometry(1.05, 0.12, 8, 32), 'teal'); rim.rotation.x = Math.PI / 2; rim.position.y = 0.55; g.add(rim);
  const blades = kit.group(); blades.position.y = 0.45; g.add(blades);
  for (let i = 0; i < 5; i++) { const b = kit.box(0.34, 0.06, 0.95, 'white'); b.position.z = 0.5; b.rotation.z = 0.35; const w = kit.group(b); w.rotation.y = (i / 5) * Math.PI * 2; blades.add(w); }
  const cap = kit.sphere(0.2, 'teal'); cap.position.y = 0.4; blades.add(cap);
  for (let i = 0; i < 6; i++) { const gr = kit.box(2.1, 0.04, 0.05, 'metal'); gr.position.set(0, 0.62, -0.9 + i * 0.36); gr.scale.x = Math.sqrt(Math.max(0.05, 1 - ((-0.9 + i * 0.36) / 1.1) ** 2)); g.add(gr); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const sb = kit.box(0.3, 0.12, 0.06, i % 2 ? 'black' : 'yellow'); sb.position.set(Math.sin(a) * 1.27, 0.15, Math.cos(a) * 1.27); sb.rotation.y = a; g.add(sb); }
  g.userData.refs = { blades };
  return g;
}
class FanEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.height = num(part, 'height', 8); this.strength = num(part, 'strength', 12); this.r = 1.3; this.spin = 0; this._up = new THREE.Vector3(); this.streaksFor(ctx.kit);
  }
  streaksFor(kit) {
    this.streaks = []; const m = kit.mat(0xffffff, { transparent: true, opacity: 0.45 });
    this.sg = new THREE.BoxGeometry(0.05, 1.2, 0.05);
    for (let i = 0; i < 14; i++) { const s = new THREE.Mesh(this.sg, m); const a = Math.random() * Math.PI * 2, r = Math.random() * 1.1; s.position.set(Math.sin(a) * r, 0.6 + Math.random() * this.height, Math.cos(a) * r); s.userData.v = 0.7 + Math.random() * 0.6; this.object3D.add(s); this.streaks.push(s); }
  }
  step(dt, ctx) {
    const p = this.player; const l = this.playerLocal(); let inCol = false;
    if (p && l && !p.mounted && Math.hypot(l.x, l.z) < this.r && l.y > -0.3 && l.y < this.height) {
      inCol = true; const f = clamp(l.y / this.height, 0, 1); const target = this.strength * (1 - f * f);
      // updraft through the controller API (ungrounds the player and eases vel.y toward target); fallback: direct
      if (p.addExternalVelocity) { if (target > 0.05) p.addExternalVelocity(this._up.set(0, target, 0)); } else if (p.vel && p.vel.y < target) p.vel.y += Math.min(target - p.vel.y, 70 * dt);
      if (Math.random() < dt * 3) this.sfx('whoosh', { volume: 0.25, pitch: 0.8 + Math.random() * 0.3 });
    }
    this.show(dt, inCol);
  }
  show(dt, lifting) {
    this.spin = damp(this.spin, lifting ? 30 : 18, 0.3, dt);
    if (this.refs.blades) this.refs.blades.rotation.y += this.spin * dt;
    for (const s of this.streaks) { s.position.y += this.strength * s.userData.v * dt; if (s.position.y > this.height) s.position.y = 0.6; s.scale.y = 0.6 + (1 - s.position.y / this.height) * 0.8; }
  }
  dispose() { this.sg?.dispose(); }
}
// the remade one: the same lift, with its own blades and strokes of air (src/successor/models/pieces/updraft_fan.js)
class UpdraftFan extends FanEnt {
  constructor(part, ctx) { super(part, ctx); this.freeWind = ownWind(this.object3D); this.air = Math.abs(this.pos.x * 1.7 + this.pos.z * 0.9) % 9; }
  show(dt, lifting) {
    this.spin = damp(this.spin, lifting ? SPIN_LIFT : SPIN, 0.3, dt); this.air += dt * this.strength / 12;
    const p = this.ctx.player?.pos; if (p && p.distanceToSquared(this.pos) > 80 * 80) return;
    this.refs.blades.rotation.y = (this.refs.blades.rotation.y + this.spin * dt) % (Math.PI * 2); driveWind(this.object3D, this.air);
  }
  streaksFor() {}
  dispose() { this.freeWind(); }
}
const fan = {
  id: 'fan', category: 'contraptions', label: 'Updraft Fan', description: 'Blows a column of wind that lifts you up',
  size: [2.6, 0.7, 2.6], scaleMode: 'none',
  props: { strength: { type: 'number', label: 'Lift speed', default: 12, min: 4, max: 24, step: 1 }, height: { type: 'number', label: 'Column height', default: 8, min: 2, max: 24, step: 1 } },
  buildMesh: fanMesh, colliders: () => [cyl(1.25, 0.6)],
  create: (part, ctx) => new FanEnt(part, ctx),
  editorGizmo: (part, kit) => { const h = num(part, 'height', 8); const g = kit.group(); for (const y of [0.7, h / 2, h]) g.add(arc([0, y, 0], 1.3, 0, Math.PI * 2, 'xz', 0xbff6ff, 32)); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; g.add(dashed(V3(Math.sin(a) * 1.3, 0.7, Math.cos(a) * 1.3), V3(Math.sin(a) * 1.3, h, Math.cos(a) * 1.3), 0xbff6ff)); } g.add(arrowHead(kit, V3(0, h, 0), V3(0, 1, 0), 0xbff6ff, 0.6)); return unscaled(g); },
};
const updraftFan = { ...fan, id: 'updraft_fan', description: 'Blows a column of air that lifts Lad up. The pale strokes show how high it reaches', size: [2.6, 8, 2.6], measures: { y: 'height' },
  palette: FAN_PALETTE, buildMesh: updraftFanMesh, colliders: () => [cyl(1.29, 0.6)], create: (part, ctx) => new UpdraftFan(part, ctx) };

// =====================================================================================
// Teleporter pads + warp tubes (pair by channel)
// =====================================================================================
function teleMesh(part, kit) {
  const c = chanColor(chan(part)); const g = kit.group();
  const base = kit.cyl(1.0, 1.1, 0.3, 'metalDark', 6); g.add(base);
  const pad = kit.cyl(0.8, 0.8, 0.06, c, 24, { emissive: c }); pad.position.y = 0.3; g.add(pad);
  const rings = [];
  for (let i = 0; i < 2; i++) { const r = kit.mesh(new THREE.TorusGeometry(0.75 - i * 0.15, 0.05, 6, 32), 'white', { emissive: c }); r.rotation.x = Math.PI / 2; r.position.y = 0.9 + i * 0.6; g.add(r); rings.push(r); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const pst = kit.cyl(0.1, 0.12, 1.4, 'metal', 8); pst.position.set(Math.sin(a) * 0.95, 0.3, Math.cos(a) * 0.95); g.add(pst); const tip = lamp(kit, c, 0.12); tip.position.set(Math.sin(a) * 0.95, 1.75, Math.cos(a) * 0.95); g.add(tip); }
  track(part, base, 'teleporter');
  g.userData.refs = { rings, pad }; rings.forEach(r=>{r.userData.passable="warp light";});
  return g;
}
function tubeMesh(part, kit) {
  const c = chanColor(chan(part)); const g = kit.group();
  g.add(kit.cyl(1.0, 1.05, 1.2, 'purple', 6));
  const band = kit.cyl(1.06, 1.06, 0.18, 'gold', 6); band.position.y = 0.35; g.add(band);
  const lip = kit.cyl(1.15, 1.1, 0.3, 'gold', 6); lip.position.y = 1.2; g.add(lip);
  const swirl = kit.group(); swirl.position.y = 1.50; g.add(swirl);
  swirl.add(kit.trim(kit.cyl(0.88, 0.88, 0.03, 'black', 6),1));
  for (let i = 0; i < 3; i++) { const arm = kit.box(0.14, 0.03, 0.75, c, { emissive: c }); arm.position.z = 0.32; arm.rotation.y = 0.5; const w = kit.group(arm); w.rotation.y = (i / 3) * Math.PI * 2; w.position.y = 0.03; swirl.add(w); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; const b = kit.sphere(0.07, 'gold'); b.position.set(Math.sin(a) * 0.95, 0.7, Math.cos(a) * 0.95); g.add(b); }
  track(part, lip, 'warp_tube');
  g.userData.refs = { swirl };
  return g;
}
const warpTarget={type:'select',label:'Leads to',default:'',hidden:true};
Object.defineProperty(warpTarget,'options',{get:()=>targetOptions({game:true,blank:'Its pair'})});
class WarpEnt extends Mech {
  constructor(part, ctx, kind) {
    super(part, ctx); this.kind = kind; this.channel = chan(part); this.armed = true; this.state = 'idle'; this.timer = 0;
    this.topY = kind === 'tube' ? 1.5 : 0.36; this.set = liveSet(ctx, kind); this.set.add(this); this.msgT = 0;
  }
  arrived() { this.armed = false; this.state = 'idle'; }
  partner() {
    const list = [...this.set].filter((e) => e.alive !== false && e.channel === this.channel).sort((a, b) => String(a.id).localeCompare(String(b.id)) || a.pos.x - b.pos.x);
    if (list.length < 2) return null; const i = list.indexOf(this); return list[(i + 1) % list.length];
  }
  step(dt) {
    const p = this.player; const l = this.playerLocal(); this.msgT -= dt;
    const on = p && l && Math.hypot(l.x, l.z) < 0.85 && l.y > this.topY - 0.3 && l.y < this.topY + 1.3;
    // re-arm once the player walks away, or stands on top without crouching (so arriving with crouch held doesn't bounce you straight back)
    if (!(l && Math.hypot(l.x, l.z) < 1.4) || (this.kind === 'tube' && on && p?.grounded && !isCrouching(this.ctx, p))) this.armed = true;
    if (this.state === 'idle' && on && this.armed && !p.mounted && (this.kind === 'tele' || isCrouching(this.ctx, p))) {
      const dst = this.part.props?.target||this.partner();
      if (!dst) { if (this.msgT <= 0) { this.msgT = 3; toast(this.ctx, 'No partner on channel ' + this.channel); } }
      else { this.state = 'charge'; this.timer = 0; this.dst = dst; this.sfx(this.kind === 'tube' ? 'pound' : 'whoosh', { pitch: 1.3 }); }
    }
    if (this.state === 'charge') {
      this.timer += dt; const dur = this.kind === 'tube' ? 0.45 : 0.35; const k = this.timer / dur;
      if (p) { toWorld(this, V3(0, this.topY - (this.kind === 'tube' ? k * 1.4 : 0), 0), p.pos); p.vel?.set?.(0, 0, 0); }
      if (this.kind === 'tele' && Math.random() < dt * 30) this.burst('sparkle', this.world((Math.random() - 0.5) * 1.4, Math.random() * 2, (Math.random() - 0.5) * 1.4), { count: 1, color: chanColor(this.channel) });
      if (k >= 1) {
        this.state = 'idle'; this.armed = false; const d = this.dst;
        if(typeof d==='string'){
          const went=travelVia(this.ctx,d,{entrance:this.part.props.entrance?.trim()});
          if(!went){
            p?.teleport?.(this.world(0,this.topY+.1,0));
          }
          return;
        }
        d.armed = false;
        if (p && d) {
          const dest = toWorld(d, V3(0, d.topY + 0.05, 0));
          try { if (p.teleport) p.teleport(dest); else p.pos.copy(dest); } catch (e) { p.pos.copy(dest); }
          if (this.kind === 'tube' && p.vel) p.vel.set(0, 13, 0);
          d.pulse = 1; sfx(this.ctx, 'whoosh', dest.clone(), { pitch: 1.6 }); burst(this.ctx, 'sparkle', dest.clone().add(V3(0, 1, 0)), { count: 24, color: chanColor(this.channel) });
          this.burst('sparkle', this.world(0, 1, 0), { count: 16, color: chanColor(this.channel) });
        }
      }
    }
    this.pulse = Math.max(0, (this.pulse || 0) - dt * 2);
    const sp = (this.state === 'charge' ? 14 : 2) + this.pulse * 10;
    (this.refs.rings || []).forEach((r, i) => { r.rotation.z += (i ? -sp : sp) * dt; r.position.y = 0.9 + i * 0.6 + Math.sin(this.t * 3 + i) * 0.12; r.scale.setScalar(1 + this.pulse * 0.3); });
    if (this.refs.swirl) { this.refs.swirl.rotation.y += sp * dt; this.refs.swirl.scale.setScalar(1 + Math.sin(this.t * 4) * 0.04 + this.pulse * 0.2); }
  }
  dispose() { this.set.delete(this); }
}
const teleporter = {
  id: 'teleporter', category: 'contraptions', label: 'Teleporter Pad', description: 'Beams you to the next pad on the same channel',
  size: [2.2, 1.9, 2.2], scaleMode: 'radial', linkGroup: 'teleporter', doorway: { top: 0.36, blank: 'Its pair' },
  props: { channel: chProp, target:warpTarget, entrance:{type:'text',label:'Arrive at',default:'',hidden:true} },
  buildMesh: teleMesh, colliders: () => [cyl(1.0, 0.33), ...[0,1,2].map(i=>cyl(.105,1.4,[.95*Math.sin(i*2*Math.PI/3),.3,.95*Math.cos(i*2*Math.PI/3)]))],
  create: (part, ctx) => new WarpEnt(part, ctx, 'tele'),
  editorGizmo: (part) => channelLinks(part, ['teleporter'], 1.0),
};
const warpTube = {
  id: 'warp_tube', category: 'contraptions', label: 'Warp Tube', description: 'Crouch or ground-pound on top to zip to its partner tube',
  size: [2.3, 1.5, 2.3], scaleMode: 'radial', linkGroup: 'warp_tube', doorway: { top: 1.5, blank: 'Its pair' },
  props: { channel: chProp, target:warpTarget, entrance:{type:'text',label:'Arrive at',default:'',hidden:true} },
  buildMesh: tubeMesh, colliders: () => [cyl(1.1, 1.5)],
  create: (part, ctx) => new WarpEnt(part, ctx, 'tube'),
  editorGizmo: (part) => channelLinks(part, ['warp_tube'], 1.6),
};

// =====================================================================================
// Timed blocks (global beat)
// =====================================================================================
const beatThrottle = new WeakMap();
function timedMesh(part, kit) {
  const red = str(part, 'phase', 'red') === 'red'; const c = red ? 'red' : 'blue'; const g = kit.group();
  const solid = kit.group(); g.add(solid);
  solid.add(kit.roundedBox(2, 2, 2, 0.15, c));
  for (let i = 0; i < 4; i++) {
    const sym = red ? kit.cyl(0.45, 0.45, 0.05, 'white', 20) : kit.box(0.8, 0.8, 0.05, 'white');
    if (red) { sym.rotation.x = Math.PI / 2; sym.position.z = 1.0; } else sym.position.set(0, -0.4, 1.0);
    const w = kit.group(sym); w.rotation.y = (i * Math.PI) / 2; w.position.y = 1; solid.add(w);
  }
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2)), new THREE.LineBasicMaterial({ color: kit.col(c) }));
  edges.position.y = 1; edges.visible = false; g.add(edges);
  g.userData.refs = { solid, edges };
  return g;
}
class TimedEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.red = str(part, 'phase', 'red') === 'red'; this.period = Math.max(0.5, num(part, 'period', 2)); this.on = null; }
  step() {
    const T = Number.isFinite(this.ctx.time) ? this.ctx.time : this.t; const beat = Math.floor(T / this.period); const on = (beat % 2 === 0) === this.red;
    const rem = this.period - (T % this.period); const { solid, edges } = this.refs;
    if (on !== this.on) {
      this.on = on; this.setColEnabled(0, on);
      if (solid) solid.visible = on; if (edges) edges.visible = !on;
      const p = this.player; const last = beatThrottle.get(this.ctx) ?? -1;
      if (p && last !== beat && p.pos.distanceTo(this.pos) < 20) { beatThrottle.set(this.ctx, beat); sfx(this.ctx, 'switch', this.pos.clone(), { pitch: on ? 1.2 : 0.8, volume: 0.35 }); }
      if (on) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.2 && Math.abs(l.z) < 1.2 && l.y > -1.5 && l.y < 2) { this.player.pos.y = this.pos.y + 2 * (this.scale?.y || 1) + 0.01; } }
    }
    if (solid && on) { const warn = rem < 0.6; solid.visible = !warn || Math.floor(rem * 12) % 2 === 0; solid.scale.setScalar(warn ? 0.97 : 1); solid.position.y = warn ? 0.03 : 0; }
  }
}
const timedBlocks = {
  id: 'timed_blocks', category: 'contraptions', label: 'Beat Block', description: 'Red and blue blocks swap solid/ghost on a shared beat',
  size: [2, 2, 2], scaleMode: 'xyz',
  props: { phase: { type: 'select', label: 'Colour', options: ['red', 'blue'], default: 'red' }, period: { type: 'number', label: 'Beat (s)', default: 2, min: 0.5, max: 8, step: 0.5 } },
  buildMesh: timedMesh, colliders: () => [box(2, 2, 2)],
  create: (part, ctx) => new TimedEnt(part, ctx),
};

// =====================================================================================
// Bumper (pinball)
// =====================================================================================
function bumperMesh(part, kit) {
  const g = kit.group(); g.add(kit.cyl(1.0, 1.05, 0.25, 'metalDark', 24));
  const body = kit.group(); body.position.y = 0.25; g.add(body);
  body.add(kit.cyl(0.85, 0.85, 0.7, 'pink', 24)); const band = kit.cyl(0.9, 0.9, 0.18, 'white', 24); band.position.y = 0.26; body.add(band);
  const cap = kit.cyl(0.75, 0.95, 0.22, 'yellow', 24); cap.position.y = 0.7; body.add(cap);
  const star = kit.cyl(0.4, 0.4, 0.05, 'red', 5); star.position.y = 0.92; body.add(star);
  const lamps = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = lamp(kit, i % 2 ? 'yellow' : 'red', 0.09); l.position.set(Math.sin(a) * 0.9, 0.6, Math.cos(a) * 0.9); body.add(l); lamps.push(l); }
  g.userData.refs = { body, lamps };
  return g;
}
class BumperEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.sq = 0; this.sv = 0; this.power = num(part, 'power', 14); }
  step(dt) {
    this.cd -= dt; const p = this.player; const l = this.playerLocal();
    if (p && l && this.cd <= 0 && !p.mounted) {
      const d = Math.hypot(l.x, l.z); const R = 0.95 + (p.radius ?? 0.4) + 0.1;
      if (d < R && l.y > -1.4 && l.y < 1.1) {
        this.cd = 0.3; const dir = dirWorld(this.yaw, d > 0.01 ? l.x / d : 0, 0, d > 0.01 ? l.z / d : 1).normalize();
        const v = dir.multiplyScalar(this.power); v.y = 7;
        try { if (p.launch) p.launch(v, { lockMs: 300 }); else p.vel?.copy?.(v); } catch (e) { console.error(e); }
        this.sq = 0.35; this.sv = 0; this.flash = 0.4; this.sfx('spring', { pitch: 1.7 }); this.sfx('kick', { volume: 0.6 }); this.burst('star', this.world(l.x * 0.5, 0.8, l.z * 0.5), { count: 6 });
      } else if (d < 0.95 && Math.abs(l.y - 1.17) < 0.25 && (p.vel?.y ?? 0) <= 0.5) { this.cd = 0.3; try { p.bounce?.(15); } catch (e) { /* */ } this.sq = -0.3; this.sfx('spring', { pitch: 1.4 }); }
    }
    this.sv += (-260 * this.sq - 12 * this.sv) * dt; this.sq += this.sv * dt; this.flash = Math.max(0, (this.flash || 0) - dt);
    if (this.refs.body) this.refs.body.scale.set(1 + this.sq * 0.5, 1 - this.sq * 0.6, 1 + this.sq * 0.5);
    const k = Math.floor(this.t * (this.flash > 0 ? 20 : 4)); (this.refs.lamps || []).forEach((lp, i) => { lp.visible = this.flash > 0 ? k % 2 === 0 : (i + k) % 2 === 0; });
  }
}
const bumper = {
  id: 'bumper', category: 'contraptions', label: 'Bumper', description: 'Pinball bumper that bonks you away',
  size: [2.1, 1.2, 2.1], scaleMode: 'none',
  props: { power: { type: 'number', label: 'Knock power', default: 14, min: 6, max: 30, step: 1 } },
  buildMesh: bumperMesh, colliders: () => [cyl(0.95, 1.17)],
  create: (part, ctx) => new BumperEnt(part, ctx),
};

// =====================================================================================
// Bridge (extends plank by plank while its channel is ON)
// =====================================================================================
const bridgeCount = part => clamp(Math.round(num(part,'plankCount',8)),1,32);
function bridgeMesh(part, kit) {
  const count=bridgeCount(part);
  const g = kit.group(); const c = chanColor(chan(part));
  const anc = kit.roundedBox(2.6, 0.7, 0.8, 0.08, 'metalDark'); anc.position.set(0, -0.2, -count/2-.4); g.add(anc);
  const lp = lamp(kit, c, 0.15); lp.position.set(0, 0.55, -count/2-.4); g.add(lp);
  const planks = [];
  for (let i = 0; i < count; i++) { const p = kit.group(); p.position.set(0, 0, -count/2 + i + 0.5); const b = kit.roundedBox(2.2, 0.35, 0.92, 0.06, i % 2 ? 'wood' : 0xc98d50); b.position.z = -0.5; const w = kit.group(b); w.position.z = 0.5; p.add(w);
    for (const sx of [-1, 1]) { const n = kit.sphere(0.06, 'metal'); n.position.set(sx * 0.9, 0.35, 0); p.add(n); } g.add(p); planks.push(p); }
  track(part, anc, 'receiver');
  g.userData.refs = { planks, lamp: lp, color: c };
  return g;
}
class BridgeEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.inv = bool(part, 'inverted', false); this.sig = sigGet(ctx, this.channel); this.prog = this.want() ? 1 : 0; this._init = false;
    this.extend=clamp(num(part,'extendTime',1.2),.2,20);
    this.retract=clamp(num(part,'retractTime',.8),.2,20);
    this.reverse=bool(part,'reverseOrder',false);
    this.step(0); }
  want() { return this.sig !== this.inv; }
  onSignal(ch, on) { if (ch === this.channel) { const w = this.want(); this.sig = !!on; if (w !== this.want()) this.sfx('door', { pitch: 1.2 }); } }
  step(dt) {
    const tgt = this.want() ? 1 : 0; const prev = this.prog; this.prog = strokeStep(prev,tgt,dt,this.extend,this.retract);
    if (prev === this.prog && this._init) return; this._init = true;
    const count=this.refs.planks?.length||0;
    (this.refs.planks || []).forEach((p, i) => {
      const order=this.reverse?count-1-i:i;
      const k = clamp(this.prog * count - order, 0, 1); p.visible = k > 0.01; p.scale.set(1, 1, Math.max(0.01, k)); p.position.y = (1 - k) * -0.1;
      const d=this.colliderDescs[i+1];
      if(d){d.offset[1]=p.position.y;d.half[1]=.5*Math.max(.01,k);}
      this.setColEnabled(i + 1, k > 0.01);
      if (Math.floor(prev * count - order) < 0 && k > 0 && tgt) this.sfx('land', { pitch: 1.5 + i * 0.05, volume: 0.3 });
    });
    const lit = this.want(); if (this._lit !== lit && this.refs.lamp) { this._lit = lit; setMat(this.refs.lamp, lit ? glow(this.ctx.kit, this.refs.color) : this.ctx.kit.mat(OFF)); }
  }
}
const bridge = {
  id: 'bridge', category: 'contraptions', label: 'Pop-out Bridge', description: 'Planks slide out while its channel is ON',
  size: [2.6, 0.5, 9.6], sizeFor:part=>[2.6,.7,bridgeCount(part)+1.6], scaleMode:'xyz', scaleLimits:[.5,5], linkGroup: 'receiver',
  props: { channel: chProp, inverted: { type: 'bool', label: 'Inverted', default: false },
    plankCount:{type:'number',label:'Planks',default:8,min:1,max:32,step:1,tip:'Each plank adds one unit of length before scaling.'},
    reverseOrder:{type:'bool',label:'Start at far end',default:false,tip:'Extend toward the signal lamp and retract away from it.'},
    extendTime:{type:'number',label:'Extend (s)',default:1.2,min:.2,max:20,step:.1,tip:'Time for the entire deck to appear.'},
    retractTime:{type:'number',label:'Retract (s)',default:.8,min:.2,max:20,step:.1,tip:'Time for the entire deck to disappear.'} },
  buildMesh: bridgeMesh,
  colliders: part => {const count=bridgeCount(part);return [box(2.6, 0.7, 0.8, [0, -0.2, -count/2-.4]), ...Array.from({ length: count }, (_, i) => box(2.2, 0.35, 1, [0, 0, -count/2 + i + 0.5]))];},
  create: (part, ctx) => new BridgeEnt(part, ctx),
  editorGizmo: (part) => channelLinks(part, ['switch'], 0.5),
};

// =====================================================================================
// Zipline (grab the handle, ride the cable)
// =====================================================================================
const ZIP_TOP = 3.6;
function zipEnd(part) { const o = vec3(part, 'offset', [0, -2, 12]); return V3(o[0], o[1], o[2]); }
function zipMesh(part, kit) {
  const g = kit.group(); const end = zipEnd(part);
  const post = (x, y, z, c) => { const p = kit.group(); p.position.set(x, y, z); p.add(kit.cyl(0.18, 0.24, ZIP_TOP + 0.3, c, 10)); const cap = kit.sphere(0.25, 'yellow'); cap.position.y = ZIP_TOP + 0.15; p.add(cap); const ft = kit.cyl(0.5, 0.55, 0.2, 'metalDark', 12); p.add(ft); return p; };
  g.add(post(0, 0, 0, 'red'), post(end.x, end.y, end.z, 'blue'));
  const a = V3(0, ZIP_TOP, 0), b = end.clone().add(V3(0, ZIP_TOP, 0)); const len = a.distanceTo(b);
  const cable = kit.cyl(0.035, 0.035, len, 'black', 6); cable.geometry.translate(0, -len / 2, 0);
  cable.position.copy(a).lerp(b, 0.5); cable.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); g.add(cable);
  const trolley = kit.group(); trolley.position.copy(a).lerp(b, 0.04); g.add(trolley);
  const wheelBox = kit.roundedBox(0.3, 0.25, 0.5, 0.06, 'yellow'); wheelBox.position.y = -0.1; trolley.add(wheelBox);
  const rod = kit.cyl(0.04, 0.04, 0.8, 'metal', 6); rod.position.y = -0.9; trolley.add(rod);
  const bar = kit.cyl(0.06, 0.06, 0.8, 'red', 8); bar.rotation.z = Math.PI / 2; bar.position.set(0.4, -0.95, 0); trolley.add(bar);
  g.userData.refs = { trolley, a, b };
  return g;
}
class ZipEnt extends Mech {
  constructor(part, ctx) {
    super(part, ctx); const { a, b } = this.refs; this.aL = a || V3(0, ZIP_TOP, 0); this.bL = b || V3(0, ZIP_TOP, 12);
    this.s = 0.04; this.v = 0; this.cd = 0; this.maxV = num(part, 'speed', 16); this._q = new THREE.Vector3(); this._w = new THREE.Vector3(); this._h = new THREE.Vector3();
    // Mountable: hanging from the trolley uses the player's mount API (jump lets go with a hop, action drops straight off).
    this.mountable = true; this.usesJump = true; this.seatOffset = [0, 0, 0]; this.vel = new THREE.Vector3(); this.rider = null;
  }
  get riding() { const p = this.player; return !!p && p.mounted === this; }
  pt(s, out) { return toWorld(this, this._q.copy(this.aL).lerp(this.bL, s), out); }
  // keep the seat (feet) HANG below the trolley in local, unrotated coords
  seatAt(s) { const q = this._q.copy(this.aL).lerp(this.bL, s); this.seatOffset[0] = q.x; this.seatOffset[1] = q.y - HANG; this.seatOffset[2] = q.z; }
  drive() { /* motion is gravity-driven in step() */ }
  onMount(p) {
    // grabbed via action near the start post, or by our own grab check (which already set s)
    if (!this._grabS) { this.s = Math.max(this.s, 0.04); this.v = Math.max(5, Math.hypot(p?.vel?.x ?? 0, p?.vel?.z ?? 0)); }
    this._grabS = false; this.seatAt(this.s); this.sfx('whoosh'); this.sfx('kick', { pitch: 1.4, volume: 0.5 });
  }
  onDismount() { this.cd = 0.6; this.vel.set(0, 0, 0); }
  step(dt) {
    const p = this.player; this.cd -= dt; const A = toWorld(this, this.aL), B = toWorld(this, this.bL); const len = Math.max(0.1, A.distanceTo(B)); const dir = B.clone().sub(A).divideScalar(len);
    if (!this.riding) {
      if (this.s > 0.04) this.s = Math.max(0.04, this.s - (dt * 4) / len);
      // grab anywhere along the cable: project the player's hands onto the cable segment
      if (p && this.cd <= 0 && !p.mounted && !p.grounded && p.mount) {
        const hand = this._h.copy(p.pos); hand.y += HANG;
        const t = clamp(hand.clone().sub(A).dot(dir) / len, 0, 1); const onCable = A.clone().lerp(B, t);
        if (t < 0.93 && hand.distanceTo(onCable) < 1.0) {
          this.s = Math.max(0.02, t); this.v = clamp(Math.max(5, Math.abs((p.vel?.x ?? 0) * dir.x + (p.vel?.z ?? 0) * dir.z)), 5, this.maxV); this._grabS = true;
          try { p.mount(this); } catch (e) { console.error(e); }
        }
      }
    }
    if (this.riding) {
      this.v = clamp(this.v + (-dir.y * 30 + 4) * dt, 4, this.maxV); this.s += (this.v * dt) / len;
      this.seatAt(Math.min(1, this.s)); this.vel.copy(dir).multiplyScalar(this.v);
      const h = this.pt(Math.min(1, this.s), this._w);
      if (Math.random() < dt * 20) this.burst('sparkle', h.clone(), { count: 1, color: 0xffd23f, speed: 2 });
      const jump = this.ctx.input?.jump?.pressed;
      if (this.s >= 0.97 || jump) {
        this.s = Math.min(this.s, 0.97);
        const v = dir.clone().multiplyScalar(this.v * 0.8); v.y = Math.max(v.y, 0) + (jump ? 11 : 5);
        try { if (p.launch) p.launch(v, { lockMs: 150 }); else { p.dismount?.(true); p.vel?.copy?.(v); } } catch (e) { console.error(e); }
        this.cd = 0.8; this.sfx('jump');
      }
    }
    if (this.refs.trolley) this.refs.trolley.position.copy(this.aL).lerp(this.bL, this.s);
  }
}
const HANG = 1.95;
const zipline = {
  id: 'zipline', category: 'contraptions', label: 'Zipline', description: 'Jump up to the cable (or press action at the start post) to slide down; jump to let go',
  size: [1, 4, 1], scaleMode: 'none',
  props: { offset: { type: 'vec3', label: 'End post offset', default: [0, -2, 12] }, speed: { type: 'number', label: 'Max speed', default: 16, min: 6, max: 30, step: 1 } },
  buildMesh: zipMesh,
  colliders: (part) => { const e = zipEnd(part); return [cyl(0.25, ZIP_TOP + 0.4), cyl(0.3, 0.9, [e.x, e.y, e.z])]; }, // end post: only its footing is solid so riders fly off past it
  create: (part, ctx) => new ZipEnt(part, ctx),
  editorGizmo: (part, kit) => { const e = zipEnd(part); const g = kit.group(); g.add(dashed(V3(0, 0.1, 0), V3(e.x, e.y + 0.1, e.z), 0xffe066)); return unscaled(g); },
};

export default [
  movingPlatform, elevator, signalPlatform, rotatingPlatform, ferrisWheel, tiltPlatform, seesaw, spring, oldSpring, trampoline, conveyor, cannon,
  switchDef, door, lockedDoor, oldLockedDoor, bridge, crumble, crumbleBlock, fan, updraftFan, teleporter, warpTube, timedBlocks, bumper, zipline, carriage,
  ...moreParts,
];

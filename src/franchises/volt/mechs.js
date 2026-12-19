// volt mechanisms. Some reuse proven meadow behaviours (grind rail, elevator, fan, door, warp tube) with Voltage City
// meshes; the rest are new Mechs. Volt Mechs tick the Flow meter (flow.js) and expose `hackable` where it makes sense.
import * as THREE from 'three';
import { box, cyl, sensor } from '../../collision/shapes.js';
import { Mech, V3, num, bool, str, chan, toWorld, getPlayer, hurtPlayer, capsuleHitsPlayer, spawnPart, toast, shake } from '../../parts/mech_util.js';
import contraptions from '../../parts/contraptions.js';
import mechMore from '../../parts/mech_more.js';
import { VF, C, glowM, ghostM, neonBar, neonEdges, neonOf, neonRing, textTex, texPlane, hazardTex, botHead } from './models.js';
import { addFlow, tickFlow } from './flow.js';
import { keycardMesh } from './items.js';

const base = (id) => [...contraptions, ...mechMore].find((d) => d && d.id === id) || null;
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 0, tags: ['mechanism', 'neon'], props: {}, ...o });
const chProp = (d = 'A', label = 'Channel') => ({ type: 'channel', label, default: d });
const sigGet = (ctx, ch) => { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } };
const sigSet = (ctx, ch, on) => { try { ctx?.signals?.set?.(ch, on); } catch (e) {} };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3();
// wrap a meadow def: new id/label/mesh, optional entity patch
function reskin(id, o, patch) {
  const b = base(id); if (!b) { console.warn('[volt] missing base def', id); return null; }
  return { ...b, linkGroup: b.linkGroup, ...o, tags: ['mechanism', 'neon', ...(o.tags || [])], tier: o.tier ?? 0,
    create: (part, ctx) => {
      // Legacy motion otherwise treats reskinned elevators as forward
      // ping-pong platforms. Preserve custom travel and motion tracks.
      if (id === 'elevator' && !part.props?.$motion) {
        const offset = o.props?.offset?.default || b.props.offset.default;
        part = { ...part, props: { mode: 'once', pause: 0, offset, ...part.props } };
      }
      const e = b.create(part, ctx); if (patch) try { patch(e, ctx); } catch (err) { console.error(err); } const up = e.update.bind(e); e.update = (dt, c) => { up(dt, c); tickFlow(c || ctx, dt); }; return e; } };
}

// ================================================================= grind cable (meadow grind rail + Flow)
const UPV = new THREE.Vector3(0, 1, 0);
function cableMesh(part, kit) {
  const F = VF(kit); const g = kit.group(); const e = part.props?.offset || [0, 0, 10]; const A = V(0, 1, 0), B = V(+e[0] || 0, (+e[1] || 0) + 1, +e[2] || 10);
  g.add(neonBar(kit, A, B, neonOf(part.props?.neon, 'cyan'), 0.12));
  const core = neonBar(kit, A, B, 'magenta', 0.05); g.add(core);
  for (const P of [A, B]) { const post = F.panel(0.4, 1.1, 0.4, 'asphalt', 0.06); post.position.set(P.x, P.y - 1, P.z); g.add(post); const cap = kit.sphere(0.16, glowM(kit, 'acid')); cap.position.set(P.x, P.y - 0.05, P.z); g.add(cap); }
  return g;
}
export const grindCable = reskin('grind_rail', { id: 'volt_grind_cable', fitSolids: 'replace', label: 'Grind Cable', description: 'Neon power cable: land on it to grind (builds Flow); jump to launch off',
  props: { ...base('grind_rail')?.props, neon: { type: 'select', label: 'Neon', options: ['cyan', 'magenta', 'acid'], default: 'cyan' } }, buildMesh: cableMesh, tags: ['grind', 'rail', 'flow'] },
(e, ctx) => { const om = e.onMount?.bind(e); e.onMount = (p) => { om?.(p); addFlow(ctx, 12, 'grind'); }; const od = e.onDismount?.bind(e); e.onDismount = (p) => { od?.(p); addFlow(ctx, 6, 'grind'); }; });

// ================================================================= elevator pod (meadow elevator)
function podMesh(part, kit) {
  const F = VF(kit); const g = kit.group(); g.add(F.panel(3, 0.5, 3, 'asphalt', 0.08));
  g.add(neonEdges(kit, 3.02, 0.5, 3.02, 'cyan', 0.05, { verts: false }));
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) { const p = kit.box(0.1, 2.4, 0.1, 'metal'); p.position.set(x, 0.5, z); g.add(p); }
  const roof = kit.box(3, 0.12, 3, ghostM(kit, 'magenta', 0.3)); roof.position.y = 2.9; g.add(roof);
  for (const z of [-1.45, 1.45]) { const gl = kit.box(2.7, 2.3, 0.04, ghostM(kit, 'cyan', 0.36)); gl.position.set(0, 0.55, z); if (z < 0) g.add(gl); }
  const arrow = kit.cone(0.3, 0.4, glowM(kit, 'acid'), 3); arrow.position.set(0, 0.5, 1.2); g.add(arrow);
  return g;
}
export const elevatorPod = reskin('elevator', { id: 'volt_elevator_pod', fitSolids: 'replace', label: 'Elevator Pod', description: 'Glass lift pod: rides up when you stand in it', buildMesh: podMesh, tags: ['lift'] });

export const washerLift = reskin('elevator', { id: 'volt_window_washer', fitSolids: 'replace', label: 'Window-Washer Lift', description: 'Rickety cradle that climbs a tower face', tier: 1,
  props: { ...base('elevator')?.props, offset: { type: 'vec3', label: 'Travel offset', default: [0, 12, 0] } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(3, 0.3, 1.4, 'metal', 0.04));
    for (const z of [-0.65, 0.65]) { const r = F.trim(3, 0.08, 0.08, 'acid'); r.position.set(0, 1.1, z); g.add(r); }
    for (const x of [-1.45, 1.45]) { const p = kit.box(0.08, 1.1, 1.4, 'metal'); p.position.set(x, 0.3, 0); g.add(p); g.add(neonBar(kit, V(x, 1.1, 0), V(x, 6, 0), 'dark', 0.03)); }
    const bucket = kit.cyl(0.2, 0.16, 0.3, C.cyan, 10); bucket.position.set(1, 0.3, 0.3); g.add(bucket);
    return g;
  }, colliders: () => [box(3, 0.3, 1.4), box(3, 1.1, 0.1, [0, 0, 0.65]), box(3, 1.1, 0.1, [0, 0, -0.65])] });

// ================================================================= fan vent (meadow fan)
export const fanVent = reskin('fan', { id: 'volt_fan_vent', label: 'Fan Vent', description: 'Rooftop exhaust vent: its updraft lifts you skyward',
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(2.6, 0.5, 2.6, 'asphalt', 0.08));
    const ring = neonRing(kit, 1.15, 0.06, 'cyan'); ring.position.y = 0.55; g.add(ring);
    const blades = kit.group(); blades.position.y = 0.4; g.add(blades);
    for (let i = 0; i < 5; i++) { const b = kit.box(0.25, 0.04, 1.0, 'metal'); b.position.z = 0.5; const w = kit.group(b); w.rotation.y = (i / 5) * Math.PI * 2; b.rotation.z = 0.4; blades.add(w); }
    const hub = kit.cyl(0.2, 0.2, 0.15, glowM(kit, 'magenta'), 10); hub.position.y = 0.4; g.add(hub);
    const grate = kit.box(2.2, 0.04, 0.06, VF(kit).m('dark')); grate.position.y = 0.6; g.add(grate); const g2 = grate.clone(); g2.rotation.y = Math.PI / 2; g.add(g2);
    for (const [x, z] of [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]]) { const s = kit.box(0.25, 0.08, 0.25, glowM(kit, 'acid')); s.position.set(x, 0.5, z); g.add(s); }
    g.userData.refs = { blades };
    return g;
  }, tags: ['updraft', 'wind'] }, (e, ctx) => { let was = false; const st = e.step.bind(e); e.step = (dt, c) => { st(dt, c); const l = e.playerLocal(); const inn = !!l && Math.hypot(l.x, l.z) < 1.3 && l.y > 0 && l.y < e.height; if (inn && !was) addFlow(ctx, 6, 'vent'); was = inn; }; });

// ================================================================= pneumatic tube (meadow warp tube)
export const pneuTube = reskin('warp_tube', { id: 'volt_pneumatic_tube', label: 'Pneumatic Tube', description: 'Crouch or ground-pound on the hatch to shoot through the city to the partner tube (same channel)', tier: 1,
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group();
    g.add(kit.cyl(1.0, 1.1, 1.5, ghostM(kit, 'cyan', 0.35), 20));
    const ringB = kit.cyl(1.15, 1.15, 0.25, F.m('asphalt'), 20); g.add(ringB);
    const ringT = kit.cyl(1.15, 1.15, 0.22, F.m('asphalt'), 20); ringT.position.y = 1.32; g.add(ringT);
    const hatch = kit.cyl(0.85, 0.85, 0.06, glowM(kit, 'magenta', 0.8), 20); hatch.position.y = 1.5; g.add(hatch);
    const swirl = kit.group(); swirl.position.y = 1.56; g.add(swirl);
    for (let i = 0; i < 3; i++) { const s = kit.box(1.4, 0.02, 0.12, glowM(kit, 'acid')); s.rotation.y = (i * Math.PI) / 3; swirl.add(s); }
    const capsule = kit.capsule(0.25, 0.5, F.m('light')); capsule.position.set(0, 0.3, 0); g.add(capsule);
    g.userData.refs = { swirl };
    return g;
  }, tags: ['transport', 'warp'] });

// ================================================================= security door (meadow signal door) + keycard + hack
function secDoorMesh(part, kit) {
  const F = VF(kit); const g = kit.group();
  for (const sx of [-1, 1]) { const p = F.panel(0.5, 3.5, 0.7, 'asphalt', 0.06); p.position.x = sx * 1.25; g.add(p); g.add(neonBar(kit, V(sx * 1.0, 0, 0.36), V(sx * 1.0, 3.5, 0.36), 'magenta', 0.05)); }
  const lin = F.panel(3, 0.5, 0.7, 'asphalt', 0.06); lin.position.y = 3; g.add(lin);
  const anchor = kit.group(); anchor.position.y = 3; g.add(anchor);
  const panel = kit.group(); panel.position.y = -3; anchor.add(panel);
  const ht = hazardTex(); panel.add(kit.box(2, 3, 0.3, ht ? kit.mat(0xffffff, { map: ht }) : F.m('acid')));
  const slab = kit.box(1.6, 2.2, 0.34, F.m('dark')); slab.position.y = 0.4; panel.add(slab);
  const slot = kit.box(0.5, 0.14, 0.36, glowM(kit, 'cyan')); slot.position.y = 1.5; panel.add(slot);
  const lampM = kit.sphere(0.16, glowM(kit, 'red')); lampM.position.set(0, 3.25, 0.38); g.add(lampM);
  const l2 = lampM.clone(); l2.position.z = -0.38; g.add(l2); lampM.userData.twin = l2;
  g.userData.refs = { anchor, lamp: lampM };
  return g;
}
export const securityDoor = reskin('door', { id: 'volt_security_door', label: 'Security Door', description: 'Opens on its channel, with a keycard, or when hacked', buildMesh: secDoorMesh, tags: ['door', 'hackable', 'key'] },
  (e, ctx) => {
    e.hackable = { label: 'Security Door', onHack: () => { e.sig = !e.inv; e.sfx('door'); } };
    const st = e.step.bind(e); let msgT = 0;
    e.step = (dt, c) => {
      st(dt, c); msgT -= dt;
      if (e.wantOpen()) return;
      const l = e.playerLocal();
      if (l && Math.abs(l.x) < 1.6 && Math.abs(l.z) < 1.6 && l.y > -0.5 && l.y < 2.5) {
        let ok = false; try { ok = !!ctx.game?.keys && ctx.game.useKey?.(); } catch (err) {}
        if (ok) { e.sig = !e.inv; e.hackable.done = true; e.sfx('key'); e.sfx('door'); e.burst('sparkle', e.world(0, 1.5, 0.4), { count: 20, color: C.cyan }); }
        else if (msgT <= 0) { msgT = 3; toast(ctx, 'Security door: keycard, switch or Hack Glove'); }
      }
    };
  });

// ================================================================= bounce awning
class Awning extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 20); this.cd = 0; this.sq = 0; this.sv = 0; }
  fire() { if (this.cd > 0 || !this.player) return; this.cd = 0.25; try { this.player.bounce?.(this.power); } catch (e) {} this.sv = -6; this.sfx('bounce', { pitch: 1.2 }); this.burst('sparkle', this.world(0, 2.6, 0), { count: 8, color: C.magenta }); addFlow(this.ctx, 8, 'bounce'); }
  onContact(p, c) { if (c?.kind === 'ground' || c?.kind === 'stomp') this.fire(); }
  step(dt) {
    this.cd -= dt; tickFlow(this.ctx, dt);
    this.sv += (-160 * this.sq - 8 * this.sv) * dt; this.sq += this.sv * dt;
    if (this.refs.canopy) { this.refs.canopy.scale.y = 1 + this.sq * 0.6; this.refs.canopy.position.y = 2.2 + this.sq * 0.2; }
  }
}
export const awning = M({ id: 'volt_bounce_awning', label: 'Bounce Awning', description: 'Springy shop awning: land on it to bounce high', size: [3, 2.6, 1.8], tags: ['bounce', 'spring'],
  props: { power: { type: 'number', label: 'Bounce', default: 20, min: 10, max: 34, step: 1 }, neon: { type: 'select', label: 'Stripe', options: ['magenta', 'cyan', 'acid'], default: 'magenta' } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); const n = neonOf(part.props?.neon);
    for (const x of [-1.4, 1.4]) { const p = kit.cyl(0.06, 0.06, 2.2, 'metal', 6); p.position.set(x, 0, 0.8); g.add(p); }
    const back = F.panel(3.2, 2.6, 0.2, 'asphalt', 0.05); back.position.z = -0.9; g.add(back);
    const canopy = kit.group(); canopy.position.y = 2.2; g.add(canopy);
    for (let i = 0; i < 6; i++) { const s = kit.box(0.5, 0.25, 1.8, i % 2 ? F.m('light') : glowM(kit, n, 0.5)); s.position.set(-1.25 + i * 0.5, 0, 0); s.rotation.x = 0.12; canopy.add(s); }
    const valance = kit.box(3, 0.2, 0.06, glowM(kit, 'acid')); valance.position.set(0, 2.05, 0.92); g.add(valance);
    const sign = texPlane(kit, 2.4, 0.6, textTex('BOING', n)); sign.position.set(0, 1.5, -0.79); g.add(sign);
    g.userData.refs = { canopy };
    return g;
  }, colliders: () => [box(3, 0.35, 1.8, [0, 2.1, 0]), box(3.2, 2.0, 0.2, [0, 0, -0.9])], create: (p, c) => new Awning(p, c) });

// ================================================================= speed strip (conveyor flag + Flow)
class SpeedStrip extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; }
  step(dt) {
    tickFlow(this.ctx, dt);
    if (this.refs.chev) { this.k = (this.k + dt * 3) % 1; this.refs.chev.forEach((c, i) => { c.position.z = -1.6 + ((i / 4 + this.k) % 1) * 3.6; }); }
    if (this.standing({ hx: 1.2, hz: 2, top: 0.15 })) { if (!this._on) { this._on = true; addFlow(this.ctx, 8, 'speed'); this.sfx('whoosh', { pitch: 1.5 }); } } else this._on = false;
  }
}
export const speedStrip = M({ id: 'volt_speed_strip', label: 'Speed Strip', description: 'Glowing chevrons fling you forward at high speed', size: [2.4, 0.15, 4], tags: ['boost', 'conveyor', 'flow'],
  props: { speed: { type: 'number', label: 'Push speed', default: 12, min: 4, max: 24, step: 1 } },
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.box(2.4, 0.12, 4, VF(kit).m('dark'))); const chev = [];
    for (let i = 0; i < 4; i++) { const c = kit.group(); for (const sx of [-1, 1]) { const b = kit.box(0.9, 0.04, 0.2, glowM(kit, i % 2 ? 'cyan' : 'acid')); b.position.set(sx * 0.35, 0.12, 0); b.rotation.y = sx * 0.6; c.add(b); } c.position.z = -1.5 + i; g.add(c); chev.push(c); }
    for (const x of [-1.2, 1.2]) g.add(neonBar(kit, V(x, 0.12, -2), V(x, 0.12, 2), 'magenta', 0.05));
    g.userData.refs = { chev }; return g;
  }, colliders: (part) => [box(2.4, 0.15, 4, [0, 0, 0], { conveyor: [0, num(part, 'speed', 12)] })], create: (p, c) => new SpeedStrip(p, c) });

// ================================================================= wall-run panel
class WallRun extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.t2 = 0; this.ext = new THREE.Vector3(); }
  step(dt) {
    tickFlow(this.ctx, dt);
    const p = this.player; const l = this.playerLocal(); let on = false;
    if (p && l && !p.mounted && !p.grounded && Math.abs(l.x) < 2.6 && l.y > -0.8 && l.y < 3.6 && Math.abs(l.z) < 1.1 && Math.abs(l.z) > 0.15) {
      const ax = Math.cos(this.yaw), az = -Math.sin(this.yaw); // local +X in world
      const along = (p.vel?.x ?? 0) * ax + (p.vel?.z ?? 0) * az;
      if (Math.abs(along) > 3) {
        on = true; const s = Math.sign(along);
        p.addExternalVelocity?.(this.ext.set(ax * s * 4, (p.vel?.y ?? 0) < 0 ? 1.5 : 0.2, az * s * 4));
        if ((this.t2 -= dt) <= 0) { this.t2 = 0.06; this.burst('sparkle', p.pos.clone().setY(p.pos.y + 0.8), { count: 1, color: C.cyan }); }
      }
    }
    if (on && !this.on) { addFlow(this.ctx, 10, 'wallrun'); this.sfx('whoosh', { pitch: 1.3 }); }
    this.on = on;
    if (this.refs.arrows) { const k = (this.t * 2) % 1; this.refs.arrows.forEach((a, i) => { a.material = (Math.floor(this.t * 6) + i) % 3 === 0 ? this.refs.hi : this.refs.lo; }); void k; }
  }
}
export const wallRun = M({ id: 'volt_wall_run_panel', label: 'Wall-Run Panel', description: 'Marked wall: jump alongside it while running to wall-run (builds Flow)', size: [5, 4, 0.4], scaleMode: 'none', tags: ['wall', 'run', 'flow', 'parkour'],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(5, 4, 0.4, 'asphalt', 0.06));
    const lo = glowM(kit, 'magenta', 0.35), hi = glowM(kit, 'acid', 1.3); const arrows = [];
    for (const side of [1, -1]) for (let i = 0; i < 5; i++) { const a = kit.box(0.5, 0.12, 0.04, lo); a.position.set(-2 + i * 1, 1.9, side * 0.21); a.rotation.z = 0.5; g.add(a); arrows.push(a); const b = kit.box(0.5, 0.12, 0.04, lo); b.position.set(-2 + i * 1, 1.7, side * 0.21); b.rotation.z = -0.5; g.add(b); arrows.push(b); }
    g.add(neonEdges(kit, 5.02, 4, 0.42, 'cyan', 0.06, { bottom: false }));
    g.userData.refs = { arrows, lo, hi }; return g;
  }, colliders: () => [box(5, 4, 0.4)], create: (p, c) => new WallRun(p, c) });

// ================================================================= laser tripwire (alarm or zap; power channel)
class Tripwire extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.len = num(part, 'width', 4); this.mode = str(part, 'mode', 'alarm', ['alarm', 'zap']); this.ch = chan(part); this.power = str(part, 'power', '');
    this.hold = num(part, 'alarmTime', 6); this.alarmT = 0; this.lit = true; this.cd = 0;
    this.hackable = { label: 'Laser Tripwire', once: true, onHack: () => { this.hacked = true; } };
  }
  powered() { if (this.hacked) return false; if (!this.power) return true; return sigGet(this.ctx, this.power); }
  step(dt) {
    tickFlow(this.ctx, dt); this.cd -= dt;
    const on = this.powered() && (this.mode === 'alarm' || Math.floor(this.t / 1.5) % 2 === 0);
    if (on !== this.lit) { this.lit = on; for (const b of this.refs.beams || []) b.visible = on; }
    if (this.alarmT > 0) { this.alarmT -= dt; if (this.alarmT <= 0) sigSet(this.ctx, this.ch, false); if (this.refs.siren) this.refs.siren.rotation.y += dt * 12; }
    if (!on) return;
    for (const b of this.refs.beams || []) b.scale.y = 1 + Math.sin(this.t * 40) * 0.2;
    for (const y of [0.5, 1.2]) {
      toWorld(this, V3(-this.len / 2, y, 0), _a); toWorld(this, V3(this.len / 2, y, 0), _b);
      if (capsuleHitsPlayer(this.ctx, _a, _b, 0.06)) {
        if (this.mode === 'zap') { if (hurtPlayer(this.ctx, this.pos, { knockback: true })) this.burst('shock', this.player.pos.clone().setY(this.player.pos.y + 1), { count: 10, color: C.red }); }
        else if (this.alarmT <= 0 && this.cd <= 0) { this.alarmT = this.hold; this.cd = 1; sigSet(this.ctx, this.ch, true); this.sfx('alarm'); toast(this.ctx, 'ALARM! Security alerted'); shake(this.ctx, 0.15, 200); }
        break;
      }
    }
  }
}
export const tripwire = M({ id: 'volt_laser_tripwire', label: 'Neon Laser Tripwire', description: 'Twin red beams: alarm mode sets its channel ON (doors lock, drones wake); zap mode hurts. Cut its power channel or hack it',
  size: [4, 1.6, 0.4], linkGroup: 'switch', tags: ['laser', 'alarm', 'hackable', 'trap'],
  props: { width: { type: 'number', label: 'Width', default: 4, min: 2, max: 12, step: 0.5 }, mode: { type: 'select', label: 'Mode', options: ['alarm', 'zap'], default: 'alarm' }, channel: chProp('A', 'Alarm channel'),
    alarmTime: { type: 'number', label: 'Alarm time (s)', default: 6, min: 1, max: 30, step: 1 }, power: { type: 'text', label: 'Power channel (blank = always on)', default: '' } },
  buildMesh(part, kit) {
    const F = VF(kit); const w = num(part, 'width', 4); const g = kit.group(); const beams = [];
    for (const x of [-w / 2, w / 2]) { const p = F.panel(0.3, 1.6, 0.3, 'asphalt', 0.05); p.position.x = x; g.add(p); const e = kit.sphere(0.07, glowM(kit, 'red')); e.position.set(x, 1.55, 0); g.add(e); }
    for (const y of [0.5, 1.2]) { const b = kit.box(w - 0.2, 0.05, 0.05, glowM(kit, 'red', 2)); b.position.y = y - 0.025; b.castShadow = false; g.add(b); beams.push(b); }
    const siren = kit.group(); siren.position.set(-w / 2, 1.6, 0); g.add(siren); const sr = kit.box(0.24, 0.18, 0.06, glowM(kit, 'orange')); sr.position.z = 0.12; siren.add(kit.cyl(0.12, 0.12, 0.2, ghostM(kit, 'red', 0.5), 10), sr);
    g.userData.refs = { beams, siren }; return g;
  }, colliders: (part) => { const w = num(part, 'width', 4); return [box(0.3, 1.6, 0.3, [-w / 2, 0, 0]), box(0.3, 1.6, 0.3, [w / 2, 0, 0])]; }, create: (p, c) => new Tripwire(p, c) });

// ================================================================= holo-bridge (channel or beat)
class HoloBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.inv = bool(part, 'inverted', false); this.beat = num(part, 'beat', 0); this.phase = str(part, 'phase', 'A', ['A', 'B']); this.solid = null; this.fade = 1; }
  want() { if (this.beat > 0) { const T = this.ctx.time ?? this.t; return (Math.floor(T / this.beat) % 2 === 0) === (this.phase === 'A'); } return sigGet(this.ctx, this.ch) !== this.inv; }
  step(dt) {
    tickFlow(this.ctx, dt);
    const w = this.want(); if (w !== this.solid) { this.solid = w; this.setColEnabled(0, w); this.sfx('switch', { pitch: w ? 1.4 : 0.8, volume: 0.3 }); }
    let vis = w; if (w && this.beat > 0) { const T = this.ctx.time ?? this.t; const rem = this.beat - (T % this.beat); if (rem < 0.5) vis = Math.floor(rem * 14) % 2 === 0; }
    const { deck, ghost } = this.refs; if (deck) deck.visible = vis; if (ghost) ghost.visible = !w;
  }
}
export const holoBridge = M({ id: 'volt_holo_bridge', label: 'Holo-Bridge', description: 'Hard-light walkway: solid while its channel is ON, or phases on a beat (beat > 0)', size: [3, 0.3, 8], linkGroup: 'receiver', tags: ['bridge', 'hologram', 'beat'],
  props: { channel: chProp(), inverted: { type: 'bool', label: 'Inverted', default: false }, beat: { type: 'number', label: 'Beat (s, 0 = channel)', default: 0, min: 0, max: 8, step: 0.5 }, phase: { type: 'select', label: 'Beat phase', options: ['A', 'B'], default: 'A' } },
  buildMesh(part, kit) {
    const g = kit.group(); const ph = (part.props?.phase || 'A') === 'A' ? 'cyan' : 'magenta';
    for (const z of [-4, 4]) { const e = VF(kit).panel(3.2, 0.4, 0.5, 'asphalt', 0.06); e.position.set(0, -0.1, z); g.add(e); const l = kit.box(3, 0.06, 0.1, glowM(kit, ph)); l.position.set(0, 0.3, z); g.add(l); }
    const deck = kit.group(); g.add(deck);
    deck.add(kit.box(3, 0.25, 8, ghostM(kit, ph, 0.45)));
    for (let i = 0; i < 8; i++) { const s = kit.box(2.8, 0.02, 0.08, glowM(kit, ph)); s.position.set(0, 0.26, -3.5 + i); deck.add(s); }
    for (const x of [-1.5, 1.5]) deck.add(neonBar(kit, V(x, 0.26, -4), V(x, 0.26, 4), ph, 0.06));
    const ghost = kit.group(); g.add(ghost); for (const x of [-1.5, 1.5]) ghost.add(neonBar(kit, V(x, 0.1, -4), V(x, 0.1, 4), ph, 0.02)); ghost.visible = false;
    g.userData.refs = { deck, ghost }; return g;
  }, colliders: () => [box(3, 0.3, 8)], create: (p, c) => new HoloBridge(p, c) });

// ================================================================= hack terminal
class Terminal extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.ch = chan(part); this.mode = str(part, 'mode', 'toggle', ['toggle', 'on', 'off']); this.prog = 0; this.done = false; this.ring = null;
    this.hackable = { label: 'Hack Terminal', once: this.mode !== 'toggle', onHack: () => this.trigger() };
  }
  trigger() {
    if (this.mode === 'toggle') { try { this.ctx.signals?.toggle?.(this.ch); } catch (e) {} } else sigSet(this.ctx, this.ch, this.mode === 'on');
    this.done = this.mode !== 'toggle'; this.flash = 1; this.sfx('unlock'); this.burst('shock', this.world(0, 1.6, 0.3), { count: 16, color: C.cyan }); addFlow(this.ctx, 10, 'hack');
    try { this.ctx.objectives?.report?.('score', { tag: 'volt_hack' }); } catch (e) {}
  }
  onHackProgress(k) { this.prog = Math.max(this.prog, k); }
  step(dt) {
    tickFlow(this.ctx, dt); this.flash = Math.max(0, (this.flash || 0) - dt);
    const l = this.playerLocal(); const near = l && Math.abs(l.x) < 1 && l.z > 0.2 && l.z < 2 && Math.abs(l.y) < 1.2;
    if (near && !(this.done)) { this.prog += dt / 1.5; if (this.prog >= 1) { this.prog = 0; this.trigger(); this.cool = 1.5; } }
    else this.prog = Math.max(0, this.prog - dt * 0.8);
    if (this.cool > 0) { this.cool -= dt; this.prog = 0; }
    const { bar, scr } = this.refs; if (bar) { bar.scale.x = Math.max(0.01, this.prog); bar.position.x = -0.35 + 0.35 * this.prog; }
    if (scr) scr.material = this.done || this.flash > 0 || sigGet(this.ctx, this.ch) ? this.refs.on : this.refs.off;
  }
}
export const terminal = M({ id: 'volt_hack_terminal', label: 'Hack Terminal', description: 'Stand at the screen for 1.5 s (or use the Hack Glove from afar) to flip its channel', size: [1.2, 2, 1], linkGroup: 'switch', tags: ['switch', 'hackable', 'terminal'],
  props: { channel: chProp(), mode: { type: 'select', label: 'Mode', options: ['toggle', 'on', 'off'], default: 'toggle' } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(1, 1.1, 0.6, 'asphalt', 0.06));
    const head = F.panel(1.2, 0.9, 0.5, 'dark', 0.08); head.position.set(0, 1.1, -0.05); head.rotation.x = -0.25; g.add(head);
    const off = glowM(kit, 'magenta', 0.6), on = glowM(kit, 'cyan', 1.2);
    const scr = kit.box(0.95, 0.6, 0.04, off); scr.position.set(0, 1.25, 0.22); scr.rotation.x = -0.25; g.add(scr);
    const barBg = kit.box(0.7, 0.08, 0.04, VF(kit).m('dark')); barBg.position.set(0, 0.95, 0.31); g.add(barBg);
    const bar = kit.box(0.7, 0.08, 0.05, glowM(kit, 'acid')); bar.position.set(-0.35, 0.95, 0.32); bar.scale.x = 0.01; g.add(bar);
    const kb = kit.box(0.8, 0.06, 0.3, 'metal'); kb.position.set(0, 1.0, 0.3); kb.rotation.x = 0.3; g.add(kb);
    const pad = kit.box(1, 0.04, 1, glowM(kit, 'cyan', 0.4)); pad.position.set(0, 0, 1.1); g.add(pad);
    g.userData.refs = { bar, scr, on, off }; return g;
  }, colliders: () => [box(1, 1.1, 0.6), box(1.2, 0.9, 0.5, [0, 1.1, -0.05])], create: (p, c) => new Terminal(p, c) });

// ================================================================= power substation (cuts a channel when smashed/hacked)
class Substation extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.ch = chan(part, 'channel', 'P'); this.hp = 3; this.cut = false; this.sparkT = 0;
    if (bool(part, 'startOn', true)) sigSet(ctx, this.ch, true);
    this.hackable = { label: 'Substation', onHack: () => this.toggle() };
  }
  toggle() { this.cut = !this.cut; sigSet(this.ctx, this.ch, !this.cut); this.sfx(this.cut ? 'zap' : 'switch'); this.burst('shock', this.world(0, 2, 0), { count: 24, color: this.cut ? C.red : C.acid }); shake(this.ctx, 0.2, 250); toast(this.ctx, this.cut ? 'Power cut! Block ' + this.ch + ' goes dark' : 'Power restored'); this.hackable.done = false; }
  onContact(p, c) { if (c?.kind === 'stomp' && p.isPounding) this.toggle(); }
  onHit(hit) { if (--this.hp <= 0) { this.hp = 3; this.toggle(); } else this.sfx('clang'); }
  step(dt) {
    tickFlow(this.ctx, dt);
    const { coils, lamp } = this.refs; if (coils) coils.forEach((c, i) => { c.visible = !this.cut; c.rotation.y += dt * (2 + i); });
    if (lamp) lamp.material = this.cut ? this.refs.off : this.refs.on;
    if (!this.cut && (this.sparkT -= dt) <= 0) { this.sparkT = 0.4 + Math.random(); this.burst('shock', this.world((Math.random() - 0.5) * 1.6, 2.3, 0), { count: 2, color: C.cyan }); }
  }
}
export const substation = M({ id: 'volt_power_substation', label: 'Power Substation', description: 'Holds its power channel ON; ground-pound it, hit it 3x or hack it to cut the power (lights, lasers, holo-bridges on that channel)',
  size: [2.4, 2.6, 1.6], linkGroup: 'switch', tier: 1, tags: ['switch', 'power', 'hackable'],
  props: { channel: chProp('P', 'Power channel'), startOn: { type: 'bool', label: 'Powered at start', default: true } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(2.4, 1.6, 1.6, 'metal', 0.08));
    const ht = hazardTex(); const strip = kit.box(2.42, 0.25, 1.62, ht ? kit.mat(0xffffff, { map: ht }) : F.m('acid')); strip.position.y = 0.2; g.add(strip);
    const coils = [];
    for (const x of [-0.7, 0, 0.7]) { const c = kit.cyl(0.18, 0.18, 0.9, VF(kit).m('light'), 10); c.position.set(x, 1.6, 0); g.add(c); for (let k = 0; k < 3; k++) { const r = neonRing(kit, 0.24, 0.03, 'cyan', 14); r.position.set(x, 1.8 + k * 0.25, 0); g.add(r); coils.push(r); } }
    const lampM = kit.sphere(0.15, glowM(kit, 'acid')); lampM.position.set(0, 1.1, 0.8); g.add(lampM);
    const zap = texPlane(kit, 1.2, 0.3, textTex('HIGH VOLT', 'acid')); zap.position.set(0, 0.7, 0.81); g.add(zap);
    g.userData.refs = { coils, lamp: lampM, on: glowM(kit, 'acid'), off: kit.mat(0x333344) }; return g;
  }, colliders: () => [box(2.4, 1.6, 1.6), cyl(0.25, 2.5, [-0.7, 0, 0]), cyl(0.25, 2.5, [0.7, 0, 0])], create: (p, c) => new Substation(p, c) });

// ================================================================= security camera (alarm channel; hackable)
class Camera extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.sweep = num(part, 'sweep', 60) * Math.PI / 180; this.range = num(part, 'range', 14); this.alarmT = 0; this.spot = 0;
    this.hackable = { label: 'Security Camera', once: true, onHack: () => { this.off = true; this.sfx('zap'); } }; }
  step(dt) {
    tickFlow(this.ctx, dt);
    const head = this.refs.head; if (!head) return;
    if (this.off) { head.rotation.x = 0.6; if (this.refs.cone) this.refs.cone.visible = false; return; }
    const a = Math.sin(this.t * 0.8) * this.sweep / 2; head.rotation.y = a;
    const p = this.player; let seen = false;
    if (p) { const l = this.playerLocal(); const d = Math.hypot(l.x, l.z); const ang = Math.atan2(l.x, l.z); if (d < this.range && l.y < 1 && l.y > -12 && Math.abs(ang - a) < 0.3) seen = true; }
    if (seen) { this.spot += dt; if (this.spot > 0.5 && this.alarmT <= 0) { this.alarmT = 5; sigSet(this.ctx, this.ch, true); this.sfx('alarm'); toast(this.ctx, 'Spotted by a camera!'); } } else this.spot = 0;
    if (this.alarmT > 0) { this.alarmT -= dt; if (this.alarmT <= 0) sigSet(this.ctx, this.ch, false); }
    if (this.refs.cone) this.refs.cone.material = this.spot > 0 || this.alarmT > 0 ? this.refs.red : this.refs.cyan;
  }
}
export const camera = M({ id: 'volt_security_camera', label: 'Security Camera', description: 'Sweeping camera on a wall bracket: spot the player -> its channel goes ON for 5 s. Hack it to blind it', size: [0.8, 3.2, 1.2], linkGroup: 'switch', tier: 1, tags: ['alarm', 'stealth', 'hackable'],
  props: { channel: chProp(), sweep: { type: 'number', label: 'Sweep (deg)', default: 60, min: 0, max: 160, step: 5 }, range: { type: 'number', label: 'Range', default: 14, min: 4, max: 30, step: 1 } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(kit.cyl(0.08, 0.1, 3, 'metal', 8));
    const head = kit.group(); head.position.y = 3; g.add(head);
    const body = F.panel(0.4, 0.35, 0.8, 'light', 0.08); body.position.z = 0.2; head.add(body);
    const lens = kit.cyl(0.12, 0.12, 0.05, glowM(kit, 'red', 1.5), 10); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.17, 0.62); head.add(lens);
    const red = ghostM(kit, 'red', 0.18), cyan = ghostM(kit, 'cyan', 0.12); const cg = new THREE.ConeGeometry(2.2, 8, 12, 1, true); cg.rotateX(-Math.PI / 2); cg.translate(0, 0, 4.6);
    const cone = new THREE.Mesh(cg, cyan); cone.position.y = 0.17; cone.rotation.x = 0.35; cone.castShadow = false; head.add(cone);
    g.userData.refs = { head, cone, red, cyan }; return g;
  }, colliders: () => [cyl(0.15, 3)], create: (p, c) => new Camera(p, c) });

// ================================================================= magnet crane (rotating arm carrying a hanging platform)
class Crane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 20) * Math.PI / 180; this.ang = 0; this.pause = num(part, 'pause', 1.5); }
  step(dt) {
    tickFlow(this.ctx, dt);
    const per = Math.PI / Math.max(0.01, Math.abs(this.speed)); const cyc = this.t % (per + this.pause);
    const w = cyc < per ? this.speed * (1 - Math.cos((cyc / per) * Math.PI * 2)) : 0;
    this.ang += w * dt; this.setPose(this.home, this.yaw0 + this.ang);
    if (this.refs.mag) this.refs.mag.rotation.y = Math.sin(this.t * 2) * 0.1;
  }
}
export const crane = M({ id: 'volt_magnet_crane', fitSolids: 'replace', label: 'Magnet Crane', description: 'Rooftop crane swings a magnet platform between rooftops (ride the slab)', size: [2, 9, 9], tier: 1, tags: ['crane', 'platform', 'moving'],
  props: { speed: { type: 'number', label: 'Swing (deg/s)', default: 20, min: -90, max: 90, step: 5 }, pause: { type: 'number', label: 'Pause (s)', default: 1.5, min: 0, max: 6, step: 0.5 } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(2, 0.6, 2, 'asphalt', 0.08));
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) g.add(neonBar(kit, V(x, 0.6, z), V(x * 0.6, 8, z * 0.6), 'acid', 0.1));
    const cab = F.panel(1.4, 1, 1.4, 'acid', 0.1); cab.position.y = 7.6; g.add(cab);
    const jib = F.trim(0.4, 0.4, 9, 'acid'); jib.position.set(0, 8.4, 3.5); g.add(jib);
    const counter = F.panel(1.2, 1, 1.2, 'dark', 0.08); counter.position.set(0, 8, -1.4); g.add(counter);
    g.add(neonBar(kit, V(0, 8.4, 7.2), V(0, 3.2, 7.2), 'dark', 0.04));
    const mag = kit.group(); mag.position.set(0, 2.6, 7.2); g.add(mag);
    const disc = kit.cyl(1.0, 1.0, 0.5, F.m('magenta'), 16); mag.add(disc);
    const slab = F.panel(3, 0.4, 3, 'metal', 0.06); slab.position.y = -0.4; g.add(slab); slab.position.set(0, 2.2, 7.2);
    { const _e = neonEdges(kit, 3.02, 0.4, 3.02, 'cyan', 0.05, { verts: false }); _e.position.set(0, 2.2, 7.2); g.add(_e); }
    g.userData.refs = { mag }; return g;
  }, colliders: () => [box(2, 0.6, 2), cyl(0.6, 8), box(3, 0.4, 3, [0, 2.2, 7.2])], create: (p, c) => new Crane(p, c) });

// ================================================================= neon piano crossing
class Piano extends Mech {
  constructor(part, ctx) { super(part, ctx); this.last = -1; this.lit = new Float32Array(8); }
  step(dt) {
    tickFlow(this.ctx, dt);
    const l = this.playerLocal(); const p = this.player; let k = -1;
    if (p && l && p.grounded && Math.abs(l.z) < 1.5 && Math.abs(l.x) < 4 && l.y > -0.2 && l.y < 0.6) k = Math.min(7, Math.max(0, Math.floor(l.x + 4)));
    if (k >= 0 && k !== this.last) { const scale = [0, 2, 4, 5, 7, 9, 11, 12]; this.sfx('ui', { pitch: Math.pow(2, scale[k] / 12), volume: 0.6 }); this.lit[k] = 1; addFlow(this.ctx, 2, 'piano'); this.burst('sparkle', this.world(k - 3.5, 0.3, 0), { count: 4, color: k % 2 ? C.cyan : C.magenta }); }
    this.last = k;
    (this.refs.keys || []).forEach((m, i) => { this.lit[i] = Math.max(0, this.lit[i] - dt * 2); m.position.y = 0.12 - this.lit[i] * 0.06; m.material = this.lit[i] > 0.05 ? this.refs.hot[i % 3] : this.refs.cold[i % 2]; });
  }
}
export const piano = M({ id: 'volt_neon_piano', label: 'Neon Piano Crossing', description: 'Crosswalk keys that light up and play notes as you run over them', size: [8, 0.2, 3], tags: ['music', 'crosswalk', 'toy'],
  buildMesh(part, kit) {
    const g = kit.group(); g.add(kit.box(8.2, 0.1, 3.2, VF(kit).m('dark'))); const keys = [];
    const cold = [kit.mat(C.light), kit.mat(0x2b2b3a)], hot = [glowM(kit, 'magenta', 1.3), glowM(kit, 'cyan', 1.3), glowM(kit, 'acid', 1.3)];
    for (let i = 0; i < 8; i++) { const k = kit.box(0.9, 0.08, 3, cold[i % 2]); k.position.set(-3.5 + i, 0.12, 0); g.add(k); keys.push(k); }
    g.userData.refs = { keys, cold, hot }; return g;
  }, colliders: () => [box(8.2, 0.2, 3.2)], create: (p, c) => new Piano(p, c) });

// ================================================================= drone delivery pad (drops batteries / coins)
class DronePad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.every = num(part, 'every', 8); this.what = str(part, 'drop', 'volt_battery', ['volt_battery', 'volt_chip_coin', 'volt_zap_cola']); this.cd = 2; this.drone = 0; this.child = null; }
  step(dt) {
    tickFlow(this.ctx, dt);
    if (this.child && (this.child._gone || this.child.alive === false || this.child.collected)) this.child = null;
    if (!this.child) { this.cd -= dt; if (this.cd < 1.2) this.drone = Math.min(1, this.drone + dt); if (this.cd <= 0) { this.cd = this.every; this.child = spawnPart(this.ctx, this.what, this.world(0, 0.3, 0), this.yaw); this.sfx('pickup', { pitch: 1.5 }); } }
    else this.drone = Math.max(0, this.drone - dt * 0.6);
    const d = this.refs.drone; if (d) { d.position.y = 2 + (1 - this.drone) * 6; d.visible = this.drone > 0.02; d.rotation.y += dt * 4; }
    for (const r of this.refs.rotors || []) r.rotation.y += dt * 30;
  }
}
export const dronePad = M({ id: 'volt_drone_pad', label: 'Drone Delivery Pad', description: 'A courier drone drops a battery (or coin, or cola) here every few seconds', size: [2.4, 0.3, 2.4], tier: 1, tags: ['spawner', 'drone', 'ammo'],
  props: { every: { type: 'number', label: 'Every (s)', default: 8, min: 3, max: 60, step: 1 }, drop: { type: 'select', label: 'Drops', options: ['volt_battery', 'volt_chip_coin', 'volt_zap_cola'], default: 'volt_battery' } },
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(kit.cyl(1.2, 1.2, 0.25, F.m('asphalt'), 20)); const r = neonRing(kit, 1.0, 0.05, 'acid'); r.position.y = 0.26; g.add(r);
    const x = kit.box(1.4, 0.02, 0.15, glowM(kit, 'magenta')); x.position.y = 0.26; x.rotation.y = 0.785; g.add(x); const x2 = x.clone(); x2.rotation.y = -0.785; g.add(x2);
    const drone = kit.group(); g.add(drone); drone.add(F.panel(0.7, 0.25, 0.7, 'light', 0.08)); const rotors = [];
    for (const [a, b] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { const ro = kit.box(0.5, 0.02, 0.06, VF(kit).m('dark')); ro.position.set(a, 0.3, b); drone.add(ro); rotors.push(ro); }
    const eye = kit.sphere(0.08, glowM(kit, 'cyan')); eye.position.set(0, 0.02, 0.35); drone.add(eye); drone.visible = false;
    g.userData.refs = { drone, rotors }; return g;
  }, colliders: () => [cyl(1.2, 0.25)], create: (p, c) => new DronePad(p, c) });

// ================================================================= holo pedestrians (non-solid ambience)
class Crowd extends Mech {
  step(dt) { tickFlow(this.ctx, dt); (this.refs.peds || []).forEach((p, i) => { const s = p.userData.s; p.position.z = Math.sin(this.t * s + i * 2) * 3; p.rotation.y = Math.cos(this.t * s + i * 2) > 0 ? 0 : Math.PI; p.position.y = Math.abs(Math.sin(this.t * 8 + i)) * 0.06; }); }
}
export const crowd = M({ id: 'volt_holo_crowd', label: 'Holo-Pedestrians', description: 'Flickering hologram commuters strolling the sidewalk (walk right through them)', size: [3, 2, 7], tags: ['ambience', 'hologram'],
  buildMesh(part, kit) {
    const g = kit.group(); const peds = [];
    for (let i = 0; i < 4; i++) { const p = kit.group(); const c = ['cyan', 'magenta', 'violet', 'cyan'][i]; const b = kit.capsule(0.22, 0.7, ghostM(kit, c, 0.4)); p.add(b); const h = kit.sphere(0.2, ghostM(kit, c, 0.5)); h.position.y = 1.2; p.add(h); p.position.x = -1.2 + i * 0.8; p.userData.s = 0.5 + i * 0.17; g.add(p); peds.push(p); }
    g.userData.refs = { peds }; return g;
  }, colliders: () => [], create: (p, c) => new Crowd(p, c) });

// ================================================================= save booth (checkpoint)
class Booth extends Mech {
  step(dt) { tickFlow(this.ctx, dt); const l = this.playerLocal(); if (!this.used && l && Math.abs(l.x) < 1 && Math.abs(l.z) < 1 && l.y > -0.3 && l.y < 2) { this.used = true; try { this.ctx.game?.setCheckpoint?.(this.pos.clone().setY(this.pos.y + 0.2), this.yaw); } catch (e) {} this.sfx('checkpoint'); this.burst('sparkle', this.world(0, 1.5, 0), { count: 24, color: C.acid }); toast(this.ctx, 'Progress saved to the cloud'); }
    if (this.refs.lamp) this.refs.lamp.material = this.used ? this.refs.on : this.refs.off; if (this.refs.ring) this.refs.ring.rotation.y += dt * (this.used ? 3 : 1); }
}
export const booth = M({ id: 'volt_save_booth', fitSolids: 'replace', label: 'Upload Booth', description: 'Neon phone booth checkpoint: step inside to save progress', size: [1.8, 2.8, 1.8], tags: ['checkpoint'],
  buildMesh(part, kit) {
    const F = VF(kit); const g = kit.group(); g.add(F.panel(1.8, 0.2, 1.8, 'asphalt', 0.05));
    for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) { const p = kit.box(0.1, 2.5, 0.1, 'metal'); p.position.set(x, 0.2, z); g.add(p); }
    const back = kit.box(1.7, 2.4, 0.05, ghostM(kit, 'cyan', 0.36)); back.position.set(0, 0.2, -0.85); g.add(back);
    const roof = F.panel(1.9, 0.3, 1.9, 'magenta', 0.06); roof.position.y = 2.7; g.add(roof);
    const ring = neonRing(kit, 0.6, 0.04, 'acid'); ring.position.y = 0.3; g.add(ring);
    const lamp = kit.sphere(0.15, glowM(kit, 'magenta')); lamp.position.y = 3.0; g.add(lamp);
    const sign = texPlane(kit, 1.6, 0.4, textTex('UPLOAD', 'cyan')); sign.position.set(0, 2.85, 0.96); g.add(sign);
    g.userData.refs = { lamp, ring, on: glowM(kit, 'acid', 1.5), off: glowM(kit, 'magenta') }; return g;
  }, colliders: () => [box(1.8, 0.2, 1.8), box(1.9, 0.3, 1.9, [0, 2.7, 0])], create: (p, c) => new Booth(p, c) });

// ================================================================= kunai rope cable (temporary, spawned by the Kunai Rope gear; hidden)
export const kunaiCable = reskin('grind_rail', { id: 'volt_kunai_cable', label: 'Kunai Cable', hidden: true, buildMesh(part, kit) { const e = part.props?.offset || [0, 0, 10]; return kit.group(neonBar(kit, V(0, 1, 0), V(+e[0] || 0, (+e[1] || 0) + 1, +e[2] || 10), 'acid', 0.07)); }, colliders: () => [] },
  (e, ctx) => { const om = e.onMount?.bind(e); e.onMount = (p) => { om?.(p); addFlow(ctx, 10, 'grind'); }; const st = e.step.bind(e); e.life = 12; e.step = (dt, c) => { st(dt, c); if ((e.life -= dt) <= 0 && !e.riding) { try { ctx.despawn?.(e); } catch (err) {} } }; });

// ================================================================= paint pad (spawned by Paint Blaster; hidden, fades after 8 s)
class PaintPad extends Mech {
  step(dt) { tickFlow(this.ctx, dt); const life = 8; if (this.t > life) { try { this.ctx.despawn?.(this); } catch (e) {} return; } const k = this.t < 0.2 ? this.t / 0.2 : this.t > life - 1 ? (Math.floor(this.t * 10) % 2 ? 1 : 0.2) : 1; this.object3D.scale.setScalar(Math.max(0.01, k)); }
}
export const paintPad = M({ id: 'volt_paint_pad', label: 'Paint Splat', hidden: true, size: [2.2, 0.3, 2.2], buildMesh(part, kit) { const g = kit.group(kit.cyl(1.1, 1.2, 0.3, glowM(kit, 'acid', 0.7), 14)); const r = neonRing(kit, 1.0, 0.04, 'magenta', 14); r.position.y = 0.26; g.add(r); return g; }, colliders: () => [cyl(1.1, 0.3)], create: (p, c) => new PaintPad(p, c) });

export default [paintPad, grindCable, elevatorPod, washerLift, fanVent, pneuTube, securityDoor, awning, speedStrip, wallRun, tripwire, holoBridge, terminal, substation, camera, crane, piano, dronePad, crowd, booth, kunaiCable].filter(Boolean);

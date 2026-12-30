// Wave 3 pre-wired part list (imported by src/franchises/meadow/index.js). Owner: W3-01 Vehicles (docs/V3_WAVE3.md).
// Parts: the 90 class machines (src/systems/vehicles/roster.js; 15 classes x 6, category 'vehicles'), their 8 projectiles (hidden),
// the drop-bay Supply Crate, and a vehicle playset: Thermal (rising air for gliders / balloons / planes), Service Pad (repairs and
// refuels any machine parked on it), Wind Sock (sets the level wind for sails, balloons and kites).
// Showcase: `showcase()` (Motor Meadow: an island with a car park of every land class, a snow and ice field, two rail loops, an
// airfield with thermals and a tower launch, and a harbour of boats and subs). Starter template: `starterTemplate()`.
import * as THREE from 'three';
import { Mech, num, getPlayer, burst, sfx } from './mech_util.js';
import { VEHICLE_DEFS, VEHICLE_PROJECTILES, SUPPLY_CRATE } from '../systems/vehicles/roster.js';

const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });

// ------------------------------------------------------------------ Thermal: a column of rising air (env.lift reads liftAt)
class Thermal extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.H = num(part, 'height', 24); this.R = num(part, 'radius', 3.5); this.str = num(part, 'strength', 7);
    (ctx._vhLifts ||= new Set()).add(this);
  }
  liftAt(p) {
    const dy = p.y - this.pos.y; if (dy < -1 || dy > this.H + 6) return 0;
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); if (d > this.R * 1.4) return 0;
    return this.str * Math.min(1, 1.4 - d / this.R) * (dy > this.H ? Math.max(0, 1 - (dy - this.H) / 6) : 1);
  }
  step(dt) {
    const s = this.refs.spin; if (s) s.rotation.y += dt * 0.8;
    const rings = this.refs.rings; if (rings) for (const r of rings) { r.position.y = (r.position.y + dt * this.str * 0.5) % this.H; r.material.opacity = 0.12 + 0.18 * Math.sin((r.position.y / this.H) * Math.PI); }
  }
  dispose() { this.ctx._vhLifts?.delete(this); super.dispose?.(); }
}
function thermalMesh(part, kit) {
  const g = kit.group(), H = num(part, 'height', 24), R = num(part, 'radius', 3.5); const refs = {}; g.userData.refs = refs;
  const base = kit.mesh(new THREE.CylinderGeometry(R * 0.9, R, 0.25, 28), 0xd8b25a); base.position.y = 0.125; g.add(base);
  const vent = kit.mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.7, 0.35, 20), 0xff8a2a, { emissive: 0x7a2a00 }); vent.position.y = 0.3; g.add(vent);
  const spin = new THREE.Group(); g.add(spin); refs.spin = spin; refs.rings = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * (0.65 + 0.06 * i), 0.06, 6, 36), m); ring.rotation.x = Math.PI / 2; ring.position.y = (i / 6) * H; spin.add(ring); refs.rings.push(ring);
  }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const f = kit.mesh(new THREE.ConeGeometry(0.22, 0.5, 8), 0xfff1c0, { emissive: 0x8a6a20 }); f.position.set(Math.cos(a) * R * 0.75, 0.6, Math.sin(a) * R * 0.75); g.add(f); }
  return g;
}
// ------------------------------------------------------------------ Service Pad: repairs + refuels any class vehicle resting on it
class ServicePad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.R = 3; }
  step(dt) {
    if (this.cd > 0) { this.cd -= dt; return; }
    const list = this.ctx.world?.entitiesInRadius?.(this.pos, this.R + 0.5, (e) => e.isClassVehicle) || [];
    for (const e of list) {
      if (Math.abs(e.pos.y - this.pos.y) > 1.5 || Math.hypot(e.body.vel.x, e.body.vel.z) > 3) continue;
      const hurt = e.hp < e.maxHull, dry = e.fuel < e.fuelMax;
      if (!hurt && !dry && e._padded === this) continue;
      e.repair?.(); if (e.fuelMax < Infinity) e.fuel = e.fuelMax; e.burn = e.S?.burn ?? e.burn; e._padded = this;
      burst(this.ctx, 'sparkle', e.pos.clone().add(new THREE.Vector3(0, 1, 0)), { count: 16, color: 0x7dff9a }); sfx(this.ctx, 'heal', e.pos);
      try { e._ruleFire?.('docked'); this.ctx.events?.emit('vehicle', { kind: 'docked', entity: e, pad: this }); } catch (er) {}
      if (hurt || dry) { try { this.ctx.game?.toast?.(`${e.rec?.label || 'Vehicle'}: repaired and refuelled`); } catch (er) {} }
      this.cd = 0.5;
    }
  }
}
function padMesh(part, kit) {
  const g = kit.group();
  const base = kit.mesh(new THREE.CylinderGeometry(3, 3.15, 0.2, 32), 0x30343c); base.position.y = 0.1; g.add(base);
  const ring = kit.mesh(new THREE.TorusGeometry(2.6, 0.12, 8, 40), 0x7dff9a, { emissive: 0x1f6a2a }); ring.rotation.x = Math.PI / 2; ring.position.y = 0.22; g.add(ring);
  const cross = kit.mesh(new THREE.BoxGeometry(2.2, 0.06, 0.6), 0xffffff); cross.position.y = 0.23; g.add(cross);
  const cross2 = kit.mesh(new THREE.BoxGeometry(0.6, 0.06, 2.2), 0xffffff); cross2.position.y = 0.23; g.add(cross2);
  for (const sx of [-1, 1]) { const pump = kit.roundedBox(0.5, 1.3, 0.5, 0.1, 0xe8323c); pump.position.set(sx * 3.4, 0, 0); g.add(pump); const lampM = kit.mesh(new THREE.SphereGeometry(0.12, 10, 8), 0x7dff9a, { emissive: 0x2a8a3a }); lampM.position.set(sx * 3.4, 1.42, 0); g.add(lampM); }
  return g;
}
// ------------------------------------------------------------------ Wind Sock: the level wind (direction = where the sock points)
class WindSock extends Mech {
  constructor(part, ctx) { super(part, ctx); const s = num(part, 'strength', 5); ctx._vhWind = [Math.sin(this.yaw) * s, Math.cos(this.yaw) * s]; }
  step(dt) { const s = this.refs.sock; if (s) s.rotation.z = Math.sin(this.t * 3.1) * 0.08; }
}
function sockMesh(part, kit) {
  const g = kit.group(); const refs = {}; g.userData.refs = refs;
  const pole = kit.mesh(new THREE.CylinderGeometry(0.06, 0.08, 4, 8), 0xc8d0dc); pole.position.y = 2; g.add(pole);
  const sock = new THREE.Group(); sock.position.set(0, 3.8, 0); g.add(sock); refs.sock = sock;
  for (let i = 0; i < 4; i++) { const r0 = 0.34 - i * 0.06; const seg = kit.mesh(new THREE.CylinderGeometry(r0 - 0.06, r0, 0.45, 14, 1, true), i % 2 ? 0xffffff : 0xff6a2a, { side: THREE.DoubleSide }); seg.rotation.x = Math.PI / 2; seg.position.z = 0.25 + i * 0.44; sock.add(seg); }
  return g;
}

const PLAYSET = [
  { id: 'vh_thermal', category: 'vehicles', label: 'Thermal', size: [7, 24, 7], scaleMode: 'none', tags: ['vehicle', 'thermal', 'updraft', 'lift', 'glider', 'wind'],
    description: 'A column of rising warm air: gliders, balloons and planes climb inside it (circle in it to gain height)',
    props: { height: N('Height', 24, 4, 80, 1, 'How high the rising air reaches (m)'), radius: N('Radius', 3.5, 1.5, 10, 0.5, 'Width of the column (m)'), strength: N('Strength', 7, 2, 16, 0.5, 'Climb rate at the centre (m/s)') },
    buildMesh: (part, kit) => thermalMesh(part, kit), create: (part, ctx) => new Thermal(part, ctx) },
  { id: 'vh_service_pad', category: 'vehicles', label: 'Service Pad', size: [6.8, 1.5, 6.3], scaleMode: 'none', tags: ['vehicle', 'repair', 'fuel', 'pad', 'garage', 'dock'],
    description: 'Park any vehicle on it to repair its hull and refill its fuel (fires the vehicle\'s "docked" rule trigger)',
    props: {}, emits: ['docked'],
    buildMesh: (part, kit) => padMesh(part, kit), create: (part, ctx) => new ServicePad(part, ctx) },
  { id: 'vh_wind_sock', category: 'vehicles', label: 'Wind Sock', size: [1, 4.2, 2], scaleMode: 'none', tags: ['vehicle', 'wind', 'sail', 'weather', 'balloon'],
    description: 'Sets the level wind: it blows the way the sock points. Sails, balloons, kites and gliders feel it (higher air turns a little)',
    props: { strength: N('Wind speed', 5, 0, 14, 0.5, 'Wind speed in m/s') },
    buildMesh: (part, kit) => sockMesh(part, kit), create: (part, ctx) => new WindSock(part, ctx) },
];

// ------------------------------------------------------------------ showcase: Motor Meadow
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'vhs' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; P.push(p); return p; };
  add('block', [0, -12, 0], { scale: [110, 1, 110], props: { color: '#d8c79a', pattern: 'plain' } }); // sea bed
  add('water_sea', [0, 0.5, 0]);
  add('ground_slab', [0, 0, 0], { scale: [10, 1, 12] }); // island: x -40..40, z -48..48, top y 1
  add('start', [0, 1, 42], { yaw: 180 });
  add('signpost', [3, 1, 40], { props: { text: 'Motor Meadow: 90 machines, 15 ways to drive. Walk up to anything and press Interact to get in!' } });
  // car park: one of each land class (and a few favourites)
  const park = ['vh_sprocket', 'vh_bumper_dodgem', 'vh_ice_cream_van', 'vh_bmx', 'vh_chopper_hog', 'vh_mono_wheel', 'vh_dune_hopper', 'vh_big_stomper', 'vh_gravel_gremlin', 'vh_moon_mule', 'vh_hoverbike', 'vh_wobble_saucer', 'vh_beam_tank', 'vh_pod_popper', 'vh_tall_order', 'vh_strutbot'];
  park.forEach((id, i) => add(id, [-36 + i * 4.8, 1, 30], { yaw: 180 }));
  add('signpost', [-38, 1, 34], { props: { text: 'Car park: karts drift, bikes lean, buggies bounce, hovers slide, tanks aim with the camera, walkers stride.' } });
  add('garage_bay', [-30, 1, 14], { yaw: 90 });
  add('vh_service_pad', [-18, 1, 14]);
  // snow and ice field for sleds and boards
  add('ice_floor', [22, 1, 14], { scale: [4, 1, 3] });
  for (const [id, x] of [['vh_toboggan', 12], ['vh_bobsled', 16], ['vh_powder_plank', 20], ['vh_kerb_hopper', 24], ['vh_husky_sled', 30]]) add(id, [x, 1.5, 10], { yaw: 180 });
  add('snow_ramp', [22, 1, 2], { scale: [3, 1.5, 2], yaw: 180 });
  add('signpost', [34, 1, 16], { props: { text: 'Ice field: sleds glide here. Crouch to tuck, carve clean turns to keep your speed.' } });
  // rail loops
  add('vh_minecart', [-36, 1, 2], { yaw: 180, props: { railShape: 'hill', railLength: 34 } });
  add('vh_loop_coaster', [-24, 1, -2], { yaw: 180, props: { railShape: 'loop', railLength: 60 } });
  add('vh_handcar', [-12, 1, 2], { yaw: 180, props: { railShape: 'wiggle', railLength: 30 } });
  // airfield: runway, planes, helis, a launch tower for gliders, thermals and a wind sock
  add('block', [8, 0.55, -28], { scale: [4, 0.5, 18], props: { color: '#5a606c', pattern: 'plain' } });
  for (const [id, z] of [['vh_puddlejumper', -12], ['vh_loop_looper', -20], ['vh_comet_dart', -28]]) add(id, [8, 1.1, z], { yaw: 180 });
  for (const [id, x, z] of [['vh_whirlybee', -6, -18], ['vh_parcel_drone', -10, -24], ['vh_giant_dragonfly', -6, -30], ['vh_driftbloom', -14, -38], ['vh_rocket_pod', 0, -42], ['vh_fizz_pack', -4, -42]]) add(id, [x, 1, z], { yaw: 180 });
  add('tower', [28, 1, -32], { scale: [1.2, 1.4, 1.2] });
  add('vh_hang_glider', [28, 9.5, -32], { yaw: 180 });
  add('vh_paper_glider', [30, 9.5, -31], { yaw: 180 });
  add('vh_thermal', [22, 1, -42], { props: { height: 30, strength: 8 } });
  add('vh_thermal', [34, 1, -18], { props: { height: 22, strength: 6 } });
  add('vh_wind_sock', [16, 1, -14], { yaw: 200 });
  add('signpost', [12, 1, -8], { props: { text: 'Airfield: hold Jump for throttle on the runway. Climb the tower for the gliders; circle in a thermal to climb.' } });
  // harbour (east shore): boats and subs on the sea
  for (const [id, z] of [['vh_motorboat', 22], ['vh_wave_zipper', 12], ['vh_rowboat', 2], ['vh_fan_skimmer', -8], ['vh_bathy_bulb', -18], ['vh_squirt_squid', -26], ['vh_sloop', -38]]) add(id, [46, 0.6, z], { yaw: 90 });
  add('vh_wave_dancer', [44, 0.6, 30], { yaw: 90 });
  add('signpost', [38, 1, 26], { props: { text: 'Harbour: boats plane at speed, subs dive with Crouch. Swim out and climb aboard.' } });
  // coins: a little reason to use everything
  const coins = [[0, 2, 20], [-30, 2, 0], [-24, 3, -14], [22, 2.5, 2], [28, 12, -32], [22, 26, -42], [8, 2, -40], [56, 1.5, 0], [52, 1.5, -30], [-20, 2, -30], [30, 2, 40], [-36, 2, 40]];
  for (const c of coins) add('coin', c);
  return {
    version: 1, name: 'Motor Meadow: the Vehicle Showcase', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, wind: [3, 1], objectives: [{ type: 'collect', tag: 'coin', count: 0, label: 'Collect every coin (you will need wheels, wings and a hull)', optional: false }], objectiveMode: 'all' },
    parts: P,
  };
}
// one-click starter: a meadow with a kart, a buggy, a boat on a pond-side sea and a service pad: a blank page for a driving game
function buildStarter() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { P.push({ id: 'vht' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  add('block', [0, -8, 0], { scale: [60, 1, 60] }); add('water_sea', [0, 0.5, 0]); add('ground_slab', [0, 0, 0], { scale: [6, 1, 6] });
  add('start', [0, 1, 18], { yaw: 180 });
  add('vh_sprocket', [-6, 1, 10], { yaw: 180 }); add('vh_dune_hopper', [0, 1, 10], { yaw: 180 }); add('vh_hoverbike', [6, 1, 10], { yaw: 180 });
  add('vh_service_pad', [0, 1, -6]); add('vh_motorboat', [28, 0.6, 0], { yaw: 90 }); add('vh_wind_sock', [-10, 1, -10]);
  add('signpost', [3, 1, 16], { props: { text: 'Your driving game starts here: add karts from the Karts tab and machines from the Rides tab, then a path_track for NPC drivers.' } });
  return { version: 1, name: 'Starter: Driving Meadow', franchise: 'meadow', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1 }, parts: P };
}
let _sc = null;
export const showcase = () => (_sc ||= buildShowcase());
export const vehicleShowcase = showcase;
export const starterTemplate = () => buildStarter();

export default [...VEHICLE_DEFS, ...PLAYSET, ...VEHICLE_PROJECTILES, SUPPLY_CRATE].filter(Boolean);

// W7-03 Garage parts (runtime in systems/garage.js; HUD in ui/hud/garage.js).
//   garage_bay                 drive any vehicle in: it parks on the turntable and the Garage overlay opens (paint, wheels, engine,
//                              exhaust, horn, nitro; live preview, stat bars). Props: floor (false = open dock for boats), spin.
//   garage_paint_<key>         paint cans (chrome / galaxy / gold / pearl are kit-only finds that then appear in every Garage)
//   garage_wheels_<key>        wheel kits (flame rims / neon skids / daisy hubcaps are kit-only)
//   garage_engine_<key>        engine kits (rocket heart / gyro core / clockwork spring are kit-only)
//   garage_nitro_tank          installs a nitro tank (Trick while driving: a burst of speed, refills over time)
//   garage_tyre_wall, garage_traffic_cone   track dressing
// Every kit fits the vehicle you are driving, or (picked up on foot) the next vehicle you drive; setups persist per vehicle type.
// Export garageShowcase: a test track with the garage, a dockside garage for the motorboat, parked rides and kits to find.
import * as THREE from 'three';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { Mech, num, bool, stripes } from '../../parts/mech_util.js';
import { box, cyl } from '../../collision/shapes.js';
import { ensureGarage, PAINTS, WHEELS, ENGINES } from '../../systems/garage.js';

const sys = (ctx) => { try { return ensureGarage(ctx); } catch (e) { console.error('[garage]', e); return null; } };
const CONCRETE = 0x8a909c, WALL = 0xece4d0, RED = 0xd8463a, YEL = 0xffc61a, DARK = 0x262a33, STEEL = 0xaab4c2;
const W = 6.4, D = 6.4, H = 5;

// ------------------------------------------------------------------ garage bay
class Bay extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.sys = sys(ctx); this.spin = bool(part, 'spin', true); this._in = false; this._hintT = -9;
    const n = (k) => this.object3D.getObjectByName(k);
    this.door = n('gaDoor'); this.table = n('gaTable'); this.beacon = n('gaBeacon'); this.ring = n('gaRing'); this.sign = n('gaSign');
    this.doorT = 1; this._p = new THREE.Vector3();
  }
  parkPoint() { return this.world(0, 0, 0.1); }
  get open() { return this.sys?.panel?.bay === this; }
  onClosed() { this.sfx('door', { pitch: 1.1 }); this.burst('sparkle', this.world(0, 3.4, 3.2), { count: 12, color: YEL }); }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed || ctx.garage !== this.sys) this.sys = sys(ctx);
    const S = this.sys; if (!S) return;
    const p = this.player; const l = this.playerLocal();
    const near = !!l && Math.abs(l.x) < 9 && l.z > -4 && l.z < 12;
    const inside = !!l && Math.abs(l.x) < 2.75 && l.z > -2.9 && l.z < 2.9 && l.y > -2 && l.y < 3.4;
    const m = p?.mounted || null;
    if (!inside) { this._in = false; this._foot = false; }
    else if (m && !this._in) {
      this._in = true;
      if (!S.panel) {
        if (!m._ga && !m._gaNo) S.attach(m);
        if (m._ga) S.openPanel(this, m);
        else try { ctx.game?.toast?.(m.isMount ? 'Garages tune vehicles: mounts love the Stable!' : 'This ride cannot be tuned'); } catch (e) {}
      }
    } else if (!m && !this._foot) { this._foot = true; this._in = false; if (this._hintT < this.t - 6) { this._hintT = this.t; try { ctx.game?.toast?.('Drive a vehicle in here to tune it up!'); } catch (e) {} } }
    // door rolls up when someone comes near; turntable and beacon spin while tuning
    const want = near || this.open ? 1 : 0.35; this.doorT += (want - this.doorT) * Math.min(1, dt * 3);
    if (this.door) { this.door.scale.y = Math.max(0.05, 1 - this.doorT * 0.95); }
    if (this.table && this.open && this.spin) this.table.rotation.y += dt * 0.55;
    if (this.beacon) { this.beacon.visible = this.open; if (this.open) this.beacon.rotation.y += dt * 8; }
    if (this.ring) { const s = 1 + Math.sin(this.t * (this.open ? 6 : 2)) * 0.04; this.ring.scale.set(s, 1, s); }
    if (this.sign) this.sign.rotation.z = Math.sin(this.t * 1.5) * 0.06;
  }
}
const GEO = new Map();
const sg = (key, make) => { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; };
const meshOf = (kit, geo, c) => { const m = new THREE.Mesh(geo, c && c.isMaterial ? c : kit.mat(c)); m.castShadow = true; m.receiveShadow = true; return m; };
// flat tyre lying on the ground (bottom at y=0)
function tyre(kit, r = 0.42, w = 0.3, c = 0x1f2126) {
  const geo = sg(`ty${r}_${w}`, () => { const g = new THREE.TorusGeometry(r * 0.72, r * 0.3, 8, 20); g.rotateX(Math.PI / 2); g.scale(1, w / (r * 0.6), 1); g.translate(0, w / 2, 0); return g; });
  return kit.group(meshOf(kit, geo, c));
}
// centred ring in the XY plane (facing +Z)
function ring(kit, R, r, c) { return meshOf(kit, sg(`rg${R}_${r}`, () => new THREE.TorusGeometry(R, r, 8, 24)), c); }
function wrenchIcon(kit, c) {
  const g = kit.group();
  const h = kit.box(0.16, 0.9, 0.06, c); h.position.y = -0.45; g.add(h);
  const head = kit.torus(0.17, 0.06, c); head.position.y = 0.32; g.add(head);
  return g;
}
const bay = {
  id: 'garage_bay', category: 'vehicles', label: 'Garage Bay', tier: 0, tags: ['garage', 'tune', 'paint', 'custom', 'vehicle', 'kart', 'workshop', 'upgrade'],
  description: 'Drive any vehicle in to open the Garage: paint, wheels, engine (speed / acceleration / handling / boost), exhaust trail, horn and nitro. Saved per vehicle type. Turn the floor off for a boat dock',
  size: [W + 0.6, H + 0.4, D + 0.6], scaleMode: 'none', props: { floor: { type: 'bool', label: 'Floor (off = boat dock)', default: true }, spin: { type: 'bool', label: 'Turntable spin', default: true } },
  palette: [
    { key: 'walls', label: 'Walls', design: '#d8463a', shades: ['#e8323c'] },
    { key: 'inside', label: 'Inside', design: '#ece4d0', shades: ['#ffffff'] },
    { key: 'trim', label: 'Trim', design: '#ffc61a', shades: ['#ffd23f', '#ffb020'] },
    { key: 'roof', label: 'Roof', design: '#3a3f4a', shades: ['#262a33', '#222233', '#1f2126'] },
    { key: 'metal', label: 'Floor & door', design: '#8a909c', shades: ['#6b717d', '#aab4c2', '#b8c0cc', '#c9d0da', '#dfe4ec'] },
    { key: 'wood', label: 'Wood', design: '#c9a26b', shades: ['#9a6234', '#6b4122'] },
  ],
  paletteKeeps: ['#fff2c0', '#ff8a1a', '#ffd23f'], // the lamps and the beacon
  buildMesh: (part, kit) => {
    const g = kit.group(); const floor = bool(part, 'floor', true);
    if (floor) {
      const f = kit.box(W - 0.04, 0.08, D - 0.04, CONCRETE); g.add(f);
      const st = stripes(kit, W, 0.02, 0.4, 12); st.position.set(0, 0.08, D / 2 - 0.2); g.add(st);
      const lip = kit.wedge(W, 0.08, 0.5, CONCRETE); lip.rotation.y = Math.PI; lip.position.set(0, 0, D / 2 + 0.25); g.add(lip);
    } else {
      for (const sx of [-1, 1]) { const b = kit.box(0.5, 0.25, D, 0x9a6234); b.position.set(sx * (W / 2 - 0.25), 0.75, 0); g.add(b); }
      for (const sx of [-1, 1]) for (const z of [-2.6, 0, 2.6]) { const p = kit.cyl(0.14, 0.14, 1.2, 0x6b4122, 8); p.position.set(sx * (W / 2 - 0.25), -0.2, z); g.add(p); }
    }
    // turntable + glowing ring
    const table = kit.group(); table.name = 'gaTable'; table.position.y = floor ? 0.08 : 0.9;
    if (floor) {
      const disc = kit.cyl(2.3, 2.3, 0.03, 0x6b717d, 40); table.add(disc);
      for (let i = 0; i < 4; i++) { const a = kit.box(0.18, 0.012, 1.7, YEL); a.position.set(Math.sin(i * Math.PI / 2) * 1.2, 0.03, Math.cos(i * Math.PI / 2) * 1.2); a.rotation.y = i * Math.PI / 2; table.add(a); }
    }
    g.add(table);
    const glowRing = new THREE.Mesh(sg('bayRing', () => new THREE.TorusGeometry(2.35, 0.05, 6, 48)), kit.glow(0x4dfcff, { opacity: 0.8 })); glowRing.rotation.x = Math.PI / 2; glowRing.position.y = (floor ? 0.12 : 0.95); glowRing.name = 'gaRing'; glowRing.castShadow = false; g.add(glowRing);
    // walls
    const back = kit.box(W - 0.04, H, 0.25, WALL); back.position.set(0, 0, -D / 2 + 0.125); g.add(back);
    const peg = kit.box(3.2, 1.6, 0.06, 0xc9a26b); peg.position.set(0, 1.4, -D / 2 + 0.28); g.add(peg);
    for (let i = 0; i < 5; i++) { const w = wrenchIcon(kit, [STEEL, RED, STEEL, YEL, STEEL][i]); w.scale.setScalar(0.7); w.position.set(-1.2 + i * 0.6, 2.3, -D / 2 + 0.34); w.rotation.z = (i - 2) * 0.12; g.add(w); }
    for (const sx of [-1, 1]) {
      const side = kit.box(0.25, H, D, RED); side.position.set(sx * (W / 2 - 0.125), 0, 0); g.add(side);
      const band = kit.box(0.27, 0.3, D + 0.02, 0xffffff); band.position.set(sx * (W / 2 - 0.125), 2.6, 0); g.add(band);
      const post = kit.box(0.4, H, 0.4, YEL); post.position.set(sx * (W / 2 - 0.18), 0, D / 2 - 0.18); g.add(post);
      const lampA = kit.cyl(0.25, 0.4, 0.25, DARK, 12); lampA.position.set(sx * 1.4, H - 0.6, 0); g.add(lampA);
      const bulb = kit.sphere(0.16, kit.glow(0xfff2c0)); bulb.position.set(sx * 1.4, H - 0.78, 0); bulb.castShadow = false; g.add(bulb);
      const cord = kit.cyl(0.02, 0.02, 0.35, DARK, 4); cord.position.set(sx * 1.4, H - 0.35, 0); g.add(cord);
    }
    const roof = kit.box(W + 0.5, 0.3, D + 0.5, 0x3a3f4a); roof.position.y = H; g.add(roof);
    const trim = kit.box(W + 0.6, 0.12, D + 0.6, YEL); trim.position.y = H + 0.3; g.add(trim);
    // header with the sign and the rolled-up door
    const header = kit.box(W, 0.9, 0.3, DARK); header.position.set(0, H - 0.9, D / 2 - 0.16); g.add(header);
    const sign = kit.group(); sign.name = 'gaSign'; sign.position.set(0, H - 0.45, D / 2 + 0.05);
    const plate = kit.roundedBox(2.6, 0.7, 0.1, 0.08, YEL); plate.position.y = -0.35; sign.add(plate);
    const w1 = wrenchIcon(kit, DARK); w1.scale.setScalar(0.55); w1.rotation.z = 0.8; w1.position.set(-0.85, 0, 0.08); sign.add(w1);
    const gear = ring(kit, 0.2, 0.07, RED); gear.position.set(0.85, 0, 0.08); sign.add(gear);
    for (let i = 0; i < 6; i++) { const t = kit.box(0.09, 0.1, 0.06, RED); const a = (i / 6) * Math.PI * 2; t.position.set(0.85 + Math.sin(a) * 0.27, Math.cos(a) * 0.27 - 0.05, 0.08); t.rotation.z = -a; sign.add(t); }
    for (let i = 0; i < 5; i++) { const b = kit.box(0.18, 0.36, 0.05, i % 2 ? 0xffffff : DARK); b.position.set(-0.4 + i * 0.2, -0.18, 0.07); sign.add(b); }
    g.add(sign);
    const door = kit.group(); door.name = 'gaDoor'; door.position.set(0, H - 0.9, D / 2 - 0.35);
    for (let i = 0; i < 9; i++) { const sl = kit.box(W - 0.8, 0.4, 0.06, i % 2 ? 0xdfe4ec : 0xc9d0da); sl.position.y = -0.4 - i * 0.41; sl.castShadow = false; door.add(sl); }
    g.add(door);
    const roll = kit.cyl(0.32, 0.32, W - 0.8, 0xb8c0cc, 16); roll.rotation.z = Math.PI / 2; roll.position.set((W - 0.8) / 2, H - 0.75, D / 2 - 0.35); g.add(roll);
    // beacon (spins while tuning)
    const beacon = kit.group(); beacon.name = 'gaBeacon'; beacon.position.set(0, H + 0.42, 0); beacon.visible = false;
    const bb = kit.sphere(0.22, kit.glow(0xff8a1a)); beacon.add(bb);
    const fin = kit.box(0.6, 0.1, 0.05, kit.glow(0xffd23f)); fin.position.y = 0.17; beacon.add(fin);
    g.add(beacon);
    // decor: tool chest, tyre stack, paint shelf
    const chest = kit.roundedBox(0.9, 1.1, 0.55, 0.05, RED); chest.position.set(-2.4, floor ? 0.08 : 1, -2.6); g.add(chest);
    for (let i = 0; i < 4; i++) { const dr = kit.box(0.8, 0.03, 0.02, STEEL); dr.position.set(-2.4, (floor ? 0.08 : 1) + 0.22 + i * 0.24, -2.31); g.add(dr); }
    for (let i = 0; i < 3; i++) { const t = tyre(kit); t.position.set(2.45, (floor ? 0.08 : 1) + i * 0.3, -2.55); t.rotation.y = i * 0.6; g.add(t); }
    const shelf = kit.box(1.5, 0.06, 0.4, 0x9a6234); shelf.position.set(2.2, 2.2, -2.85); g.add(shelf);
    [0xe8323c, 0x2f7bff, 0x7ad83a, 0xffb020].forEach((c, i) => { const can = kit.cyl(0.13, 0.13, 0.3, STEEL, 10); can.position.set(1.65 + i * 0.37, 2.26, -2.85); g.add(can); const lid = kit.cyl(0.135, 0.135, 0.08, c, 10); lid.position.set(1.65 + i * 0.37, 2.5, -2.85); g.add(lid); });
    return g;
  },
  colliders: (part) => {
    const floor = bool(part, 'floor', true);
    const c = [box(W, 0.25, D - 0.5, [0, H - 0.25 + 0.3, 0]), box(W, H, 0.25, [0, 0, -D / 2 + 0.125]), box(0.25, H, D, [-(W / 2 - 0.125), 0, 0]), box(0.25, H, D, [W / 2 - 0.125, 0, 0])];
    if (floor) c.push(box(W - 0.5, 0.08, D, [0, 0, 0]));
    return c;
  },
  create: (part, ctx) => new Bay(part, ctx),
};

// ------------------------------------------------------------------ kit pickups
class KitPickup extends Collectible {
  constructor(part, ctx, kind, key, color) { super(part, ctx, { spinRate: 1.5, bobAmp: 0.1, radius: 0.9, centerY: 0.8 }); this.kind = kind; this.key = key; this.color = color; }
  onCollect(ctx) {
    const S = sys(ctx); S?.giveKit(this.kind, this.key);
    burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.9), { count: 18, color: this.color ?? YEL });
    burst(ctx, 'star', this.pos.clone().setY(this.pos.y + 0.6), { count: 5 });
    sound(ctx, 'equip', { pos: this.pos }); sound(ctx, 'pickup', { pos: this.pos, pitch: 1.15 });
  }
}
function pedestal(kit, c) {
  const g = kit.group();
  const base = tyre(kit, 0.62, 0.28, 0x2a2c33); g.add(base);
  const top = kit.cyl(0.42, 0.42, 0.05, c, 20); top.position.y = 0.22; g.add(top);
  for (let i = 0; i < 8; i++) { const s = kit.box(0.14, 0.06, 0.05, i % 2 ? YEL : DARK); const a = (i / 8) * Math.PI * 2; s.position.set(Math.sin(a) * 0.43, 0.2, Math.cos(a) * 0.43); s.rotation.y = a; g.add(s); }
  return g;
}
const sensor = () => [cyl(0.8, 1.5, [0, 0, 0], { solid: false, sensor: true })];
function paintCan(kit, color, emissive) {
  const g = kit.group();
  const can = kit.cyl(0.27, 0.27, 0.5, STEEL, 16); g.add(can);
  const band = kit.cyl(0.28, 0.28, 0.22, emissive ? kit.mat(color, { emissive }) : color, 16); band.position.y = 0.12; g.add(band);
  const lid = kit.cyl(0.25, 0.25, 0.04, color, 16); lid.position.y = 0.5; g.add(lid);
  const drip = kit.blob(0.07, color, undefined, 1, 1.7, 1); drip.position.set(0.26, 0.32, 0); g.add(drip);
  const handle = kit.torus(0.22, 0.02, 0x6b7280); handle.position.y = 0.38; handle.rotation.y = Math.PI / 2; g.add(handle);
  return g;
}
const paints = Object.keys(PAINTS).filter((k) => k !== 'stock').map((key) => {
  const P = PAINTS[key];
  return {
    id: 'garage_paint_' + key, category: 'vehicles', label: P.label + ' Paint', tier: P.kit ? 2 : 0, tags: ['garage', 'paint', 'colour', 'color', 'custom', 'vehicle', key, ...(P.kit ? ['kit', 'rare'] : [])],
    description: `Paints the vehicle you drive ${P.label}${P.kit ? ' (rare: once found, it is in every Garage)' : ''}; on foot it fits your next ride`,
    size: [1.3, 1.5, 1.3], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => { const g = pedestal(kit, P.color); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.3; spin.add(paintCan(kit, P.color, P.emissive)); if (P.kit) { const s = kit.star?.(0.12, 0.05, kit.glow(0xffffff)); if (s) { s.position.set(0, 0.62, 0); spin.add(s); } } g.add(spin); return g; },
    colliders: sensor, create: (part, ctx) => new KitPickup(part, ctx, 'paint', key, P.color),
  };
});
function wheelPreview(kit, key) {
  const g = kit.group();
  if (key === 'neon') {
    const run = kit.box(0.14, 0.1, 1.1, kit.glow(0x4dfcff)); run.position.y = 0.2; g.add(run);
    for (const z of [-0.55, 0.55]) { const t = kit.sphere(0.09, kit.glow(0xff4dd8)); t.position.set(0, 0.16, z); g.add(t); }
    for (const z of [-0.3, 0.3]) { const s = kit.box(0.06, 0.3, 0.06, 0x3a3f4a); s.position.set(0, 0.3, z); g.add(s); }
    return g;
  }
  const r = 0.36, w = 0.24;
  const up = kit.group(); up.position.y = r + 0.02; g.add(up);
  const tc = { chunky: 0x222428, whitewall: 0x1c1d22, slicks: 0x15161a, flame: 0x1c1d22, daisy: 0x2a2b30 }[key] ?? 0x222428;
  const t = kit.cyl(key === 'chunky' ? r * 1.12 : r, key === 'chunky' ? r * 1.12 : r, key === 'slicks' ? w * 1.4 : w, tc, 18); t.geometry.translate(0, -(key === 'slicks' ? w * 1.4 : w) / 2, 0); t.rotation.z = Math.PI / 2; up.add(t);
  const hubC = { chunky: YEL, whitewall: 0xf6f3ea, slicks: RED, flame: 0xff7a1a, daisy: 0xffffff }[key] ?? STEEL;
  const hub = kit.cyl(r * 0.6, r * 0.6, w + 0.04, key === 'flame' ? kit.glow(hubC) : hubC, 14); hub.geometry.translate(0, -(w + 0.04) / 2, 0); hub.rotation.z = Math.PI / 2; up.add(hub);
  if (key === 'daisy') for (let i = 0; i < 6; i++) { const p = kit.sphere(0.07, 0xffffff); const a = (i / 6) * Math.PI * 2; p.position.set(w * 0.55, Math.sin(a) * 0.15 - 0.07, Math.cos(a) * 0.15); up.add(p); }
  if (key === 'daisy') { const c = kit.sphere(0.07, YEL); c.position.set(w * 0.6, -0.07, 0); up.add(c); }
  if (key === 'flame') for (let i = 0; i < 5; i++) { const f = kit.cone(0.05, 0.18, kit.glow(0xffd23f), 6); const a = (i / 5) * Math.PI * 2; f.position.set(w * 0.6, Math.sin(a) * 0.2, Math.cos(a) * 0.2); f.rotation.x = a; up.add(f); }
  if (key === 'chunky') for (let i = 0; i < 8; i++) { const lug = kit.box(w * 1.1, 0.07, 0.1, 0x1a1b1e); const a = (i / 8) * Math.PI * 2; lug.position.set(0, Math.sin(a) * r * 1.1 - 0.035, Math.cos(a) * r * 1.1); lug.rotation.x = -a; up.add(lug); }
  return g;
}
const wheels = Object.keys(WHEELS).filter((k) => k !== 'stock').map((key) => {
  const Wd = WHEELS[key];
  return {
    id: 'garage_wheels_' + key, category: 'vehicles', label: Wd.label + ' Kit', tier: Wd.kit ? 2 : 1, tags: ['garage', 'wheels', 'tyres', 'tires', 'custom', 'vehicle', key, ...(Wd.kit ? ['kit', 'rare'] : [])],
    description: `${Wd.label} (${Wd.blurb}): fits the vehicle you drive${Wd.kit ? '; rare: once found, it is in every Garage' : ''}`,
    size: [1.3, 1.5, 1.3], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => { const g = pedestal(kit, 0x3a3f4a); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.26; spin.add(wheelPreview(kit, key)); g.add(spin); return g; },
    colliders: sensor, create: (part, ctx) => new KitPickup(part, ctx, 'wheels', key, 0x4dfcff),
  };
});
const ENGINE_COL = { torque: 0x52d06a, turbo: 0x2f7bff, purr: 0xff7ab8, rocket: 0xff6a1a, gyro: 0x4dfcff, clockwork: 0xd9a53a };
function engineBlock(kit, key) {
  const c = ENGINE_COL[key] ?? RED; const g = kit.group();
  const blk = kit.roundedBox(0.6, 0.36, 0.44, 0.06, c); g.add(blk);
  for (const x of [-0.18, 0, 0.18]) { const p = kit.cyl(0.07, 0.07, 0.2, STEEL, 10); p.position.set(x, 0.36, 0); g.add(p); const cap = kit.sphere(0.06, DARK); cap.position.set(x, 0.5, 0); g.add(cap); }
  for (const sx of [-1, 1]) { const pipe = kit.cyl(0.05, 0.05, 0.4, STEEL, 8); pipe.rotation.x = Math.PI / 2; pipe.position.set(sx * 0.33, 0.12, -0.2); g.add(pipe); }
  if (key === 'rocket') { const n = kit.cone(0.16, 0.3, kit.glow(0xffd23f), 10); n.rotation.x = -Math.PI / 2; n.position.set(0, 0.18, -0.25); g.add(n); }
  if (key === 'gyro') { const r = ring(kit, 0.42, 0.03, kit.glow(0x4dfcff)); r.rotation.x = Math.PI / 2; r.position.y = 0.18; g.add(r); }
  if (key === 'clockwork') { const k = kit.box(0.04, 0.3, 0.3, 0xd9a53a); k.position.set(0, 0.55, -0.1); g.add(k); const k2 = k.clone(); k2.rotation.y = Math.PI / 2; g.add(k2); }
  if (key === 'turbo') for (const sx of [-1, 1]) { const tb = kit.cyl(0.12, 0.12, 0.12, STEEL, 12); tb.rotation.z = Math.PI / 2; tb.position.set(sx * 0.36, 0.2, 0.1); g.add(tb); }
  return g;
}
const engines = Object.keys(ENGINES).filter((k) => k !== 'stock').map((key) => {
  const E = ENGINES[key]; const s = E.stats; const pct = (v) => (v == null || v === 1 ? '' : (v > 1 ? '+' : '') + Math.round((v - 1) * 100) + '%');
  const bits = [['speed', s.top], ['accel', s.accel], ['handling', s.handling], ['boost', s.boost]].filter(([, v]) => v != null && v !== 1).map(([n, v]) => `${n} ${pct(v)}`).join(', ');
  return {
    id: 'garage_engine_' + key, category: 'vehicles', label: E.label + ' Engine Kit', tier: E.kit ? 2 : 1, tags: ['garage', 'engine', 'motor', 'upgrade', 'speed', 'custom', 'vehicle', key, ...(E.kit ? ['kit', 'rare'] : [])],
    description: `${E.label}: ${E.blurb} (${bits}). Fits the vehicle you drive${E.kit ? '; rare: once found, it is in every Garage' : ''}`,
    size: [1.3, 1.6, 1.3], scaleMode: 'none', props: {},
    buildMesh: (part, kit) => { const g = pedestal(kit, ENGINE_COL[key] ?? RED); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.32; spin.add(engineBlock(kit, key)); g.add(spin); return g; },
    colliders: sensor, create: (part, ctx) => new KitPickup(part, ctx, 'engine', key, ENGINE_COL[key]),
  };
});
const nitro = {
  id: 'garage_nitro_tank', category: 'vehicles', label: 'Nitro Tank', tier: 2, tags: ['garage', 'nitro', 'boost', 'turbo', 'speed', 'custom', 'vehicle', 'kit'],
  description: 'Bolts a nitro tank onto the vehicle you drive: press Trick for a burst of speed; it refills over time. Once found, every Garage can fit one',
  size: [1.3, 1.6, 1.3], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = pedestal(kit, 0x2f7bff); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.3;
    const body = kit.cyl(0.22, 0.22, 0.75, 0x2f7bff, 16); body.rotation.z = Math.PI / 2; body.position.set(0.375, 0.24, 0); spin.add(body);
    for (const sx of [-1, 1]) { const cap = kit.sphere(0.22, STEEL); cap.scale.set(0.5, 1, 1); cap.position.set(sx * 0.37, 0.02, 0); spin.add(cap); }
    const valve = kit.cyl(0.05, 0.05, 0.16, STEEL, 8); valve.position.set(0, 0.44, 0); spin.add(valve);
    const knob = ring(kit, 0.07, 0.02, RED); knob.position.set(0, 0.62, 0); knob.rotation.x = Math.PI / 2; spin.add(knob);
    const bolt = kit.box(0.08, 0.26, 0.02, kit.glow(0x4dfcff)); bolt.position.set(0, 0.12, 0.22); bolt.rotation.z = 0.4; spin.add(bolt);
    const band = ring(kit, 0.235, 0.025, kit.glow(0x4dfcff)); band.rotation.y = Math.PI / 2; band.position.set(0.2, 0.24, 0); spin.add(band);
    g.add(spin); return g;
  },
  colliders: sensor, create: (part, ctx) => new KitPickup(part, ctx, 'nitro', 'on', 0x4dfcff),
};

// ------------------------------------------------------------------ track dressing
const tyreWall = {
  id: 'garage_tyre_wall', category: 'vehicles', label: 'Tyre Wall', tier: 0, tags: ['garage', 'tyre', 'tire', 'barrier', 'track', 'race', 'wall'],
  description: 'Stacked tyre barrier (3 m) for lining a test track', size: [3, 1, 0.7], scaleMode: 'xyz', props: {},
  buildMesh: (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const t = tyre(kit, 0.4, 0.3, (i + j) % 2 ? 0x1f2126 : 0xe8323c); t.position.set(-1.1 + i * 0.74 + (j % 2) * 0.12, j * 0.31, 0); g.add(t); } return g; },
  colliders: () => [box(3, 0.95, 0.7)],
};
const cone = {
  id: 'garage_traffic_cone', category: 'vehicles', label: 'Traffic Cone', tier: 0, tags: ['garage', 'cone', 'track', 'race', 'slalom', 'marker'],
  description: 'Bright traffic cone for slaloms', size: [0.6, 0.8, 0.6], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.box(0.6, 0.06, 0.6, 0xff6a1a); g.add(b); const c = kit.cone(0.24, 0.74, 0xff6a1a, 14); c.position.y = 0.06; g.add(c); const s = kit.cyl(0.15, 0.17, 0.14, 0xffffff, 14); s.position.y = 0.36; g.add(s); return g; },
  colliders: () => [cyl(0.25, 0.8)],
};

// ------------------------------------------------------------------ showcase
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'gar' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  add('ground_slab', [0, 0, 0], { scale: [11, 1, 11] });
  add('start', [0, 1, -3], { yaw: 180 });
  add('signpost', [-1.8, 1, -5.4], { props: { text: 'Drive a ride into the Garage!' } }); // R2-C first-time hint
  add('garage_bay', [0, 1, -16], { yaw: 0 });
  // parked rides
  add('kart', [-3.5, 1, -7], { yaw: 180 });
  add('hoverboard', [3.5, 1, -7], { yaw: 180 });
  add('champ_race_kart', [-7, 1, -4], { yaw: 200 });
  add('volt_hoverbike', [7.5, 1.2, -4], { yaw: 160 });
  add('stomp_toy_scooter', [-10.5, 1, -7], { yaw: 180 });
  add('rocket_cart', [11, 1, -20], { yaw: 0, props: { offset: [0, 0, 30], speed: 26, launch: false } });
  // kits to grab: common ones by the start, rare ones out on the track
  [['garage_paint_cherry', -9, -10], ['garage_paint_ocean', -7.5, -11.5], ['garage_wheels_chunky', -6, -13], ['garage_engine_turbo', 6, -13], ['garage_engine_torque', 7.5, -11.5], ['garage_wheels_slicks', 9, -10]].forEach(([t, x, z]) => add(t, [x, 1, z]));
  add('garage_nitro_tank', [0, 1, 8]);
  for (const [t, x, z] of [['garage_paint_chrome', -30, -10], ['garage_paint_galaxy', 30, 10], ['garage_paint_gold', 0, 32], ['garage_paint_pearl', -26, 26], ['garage_wheels_flame', 26, -26], ['garage_wheels_neon', -30, 14], ['garage_wheels_daisy', 18, 30], ['garage_engine_rocket', 31, -4], ['garage_engine_gyro', -14, 31], ['garage_engine_clockwork', -32, -28]]) add(t, [x, 1, z]);
  // oval test track: tyre walls round the outside, cone slalom, ramps and boost rings
  const R = 36;
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; add('garage_tyre_wall', [Math.sin(a) * R, 1, Math.cos(a) * R], { yaw: (a * 180) / Math.PI + 90 }); }
  for (let i = 0; i < 7; i++) add('garage_traffic_cone', [-20 + (i % 2) * 3, 1, -4 + i * 4.5]);
  for (let i = 0; i < 6; i++) add('garage_traffic_cone', [20 - (i % 2) * 3, 1, 4 - i * 4.5]);
  add('ramp', [-24, 1, 20], { yaw: 45, scale: [2, 1, 2] }); add('ramp', [24, 1, -20], { yaw: 225, scale: [2, 1, 2] });
  add('boost_ring', [0, 1, 24], { yaw: 90 }); add('boost_ring', [0, 1, -28], { yaw: 270 });
  // boat dock: a pond with a dockside garage (floor off) and the motorboat
  add('water', [-24, 1, 4], { scale: [3, 1, 3] }); add('garage_bay', [-24, 1, 1], { yaw: 0, props: { floor: false } }); add('boat', [-24, 1.6, 8], { yaw: 180 });
  for (const [x, z] of [[-34, -34], [34, 34], [-38, 0], [38, 0], [12, -36], [-12, 36]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-6, -12], [6, -12], [-12, 8], [12, 8]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: 'Toybox Motors: Garage & Test Track',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'garage', count: 1, label: 'Drive a ride into the Garage and tune it up' }], objectiveMode: 'all' },


    parts: P,
  };
}
let _sc = null;
export const garageShowcase = () => (_sc ||= buildShowcase());

export default [bay, ...paints, ...wheels, ...engines, nitro, tyreWall, cone].filter(Boolean);

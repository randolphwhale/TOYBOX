import { cyl, ellipsoid } from '../../collision/shapes.js';
import { beam, place } from '../../collision/trackSolids.js';
// gloom Wave 4 racing layer (docs/V3_WAVE4.md): three rides (defineVehicle), eight REAL ribbon track pieces (registerTrackPiece:
// the road comes with its machine) plus a start grid, and the full track "Midnight Manor".
//   Rides: Hearse Hot-Rod "Creeper" (kart), Possessed Armchair (a hopping armchair walker: mech class, the gloom's class-unique
//          ride), Coffin Sled (sled down the graveyard hill).
//   Pieces: Hallway of Doors (doors slam across the lanes in turn: spin), Grand Staircase Descent (a long bumpy drop down the
//           stair runner), Graveyard Chicane (grabbing hands rise from the graves at the apexes: spin), Ballroom Floor (a waltzing pair
//           sweeps a circle across the floor: tumble), Dark Tunnel (unlit tunnel: only the candles mark the line), Crooked Bridge (a
//           humped, wonky S-bridge with open edges), Library Spiral (a spiral climb round towering bookshelves), Hedge Bend (banked
//           topiary turn).
// Hazard pieces set def.hazard and answer kartHit(local, kart) in the piece's frame (kart kit physics/_hazardStep).
import { defineVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { registerTrackPiece, layChain, closeChain, pieceGeom, localToWorld, dirToWorld, DECK_Y } from '../../parts/kit_kart_track.js';
import { Mech } from '../../parts/mech_util.js';
import { GL } from './models.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const num = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const glow = (kit, r, c = GL.flame) => { const m = kit.sphere(r, kit.mat(c, { emissive: c, emissiveIntensity: 1 })); m.castShadow = false; return m; };

// ================================================================== rides
const creeperRec = { id: 'gloom_vh_creeper', label: 'Hearse Hot-Rod "Creeper"', class: 'kart', franchise: 'gloom', model: { style: 'sprocket', c: 0x241638, a: GL.pumpkin, d: GL.iron },
  stats: { top: 20, acc: 2.8, turn: 2.0, mass: 4, hull: 5 }, traits: [], tier: 1, tags: ['gloom', 'kart', 'hearse', 'racer', 'spooky'],
  description: 'Creeper: a stubby black hearse hot-rod with violet curtains, pumpkin headlamps and exhaust that puffs little ghosts. Hop and hold Jump while steering to drift. Press {action} next to it to get in' };
export const creeper = defineVehicle({ ...creeperRec, buildMesh: (kit, part) => {
  const o = BUILDERS.kart(kit, creeperRec.model, part, creeperRec);
  const cab = kit.roundedBox(1.1, 0.55, 1.0, 0.12, 0x241638); cab.position.set(0, 0.75, -0.6); o.add(cab);
  for (const sx of [-1, 1]) { o.add(at(kit.box(0.02, 0.32, 0.6, GL.plum), sx * 0.56, 0.86, -0.6)); o.add(at(glow(kit, 0.1, GL.pumpkin), sx * 0.4, 0.45, 1.15)); }
  for (const sx of [-1, 1]) { const ex = kit.cyl(0.07, 0.09, 0.5, GL.iron, 8); at(ex, sx * 0.35, 0.4, -1.2, -1.2); o.add(ex); }
  o.add(at(kit.blob(0.14, kit.mat(GL.ghost, { transparent: true, opacity: 0.7 }), undefined, 1, 1.3, 1), 0.35, 0.9, -1.6)); return o; } });
const chairRec = { id: 'gloom_vh_possessed_armchair', label: 'Possessed Armchair', class: 'mech', franchise: 'gloom', model: { style: 'squat', c: GL.plum, a: GL.gold, t: GL.wood },
  stats: { top: 8, acc: 1.8, turn: 2.2, mass: 5, hull: 8, step: 1.2, jets: 1 }, traits: ['stomp'], tier: 2, tags: ['gloom', 'mech', 'walker', 'armchair', 'haunted', 'class unique'], body: { radius: 1.0, height: 2.4, step: 1.2 },
  description: 'Possessed Armchair: a velvet wingback that walks on its carved claw feet and hops over banisters (one jet hop). Stomps small spooks flat and creaks so loudly every watcher hears it coming. The gloom class-unique ride. Press {action} next to it to sit down' };
export const possessedArmchair = defineVehicle({ ...chairRec, buildMesh: (kit, part) => {
  const o = BUILDERS.mech(kit, chairRec.model, part, chairRec);
  const g = kit.group(); g.position.set(0, 1.1, 0); o.add(g);
  g.add(kit.roundedBox(1.4, 0.35, 1.2, 0.12, GL.plum)); g.add(at(kit.roundedBox(1.4, 1.3, 0.3, 0.12, GL.plum), 0, 0.3, -0.5));
  for (const sx of [-1, 1]) { g.add(at(kit.roundedBox(0.25, 0.45, 1.1, 0.1, GL.violet), sx * 0.65, 0.3, 0)); g.add(at(kit.roundedBox(0.35, 0.6, 0.25, 0.1, GL.plum), sx * 0.6, 1.2, -0.45)); }
  g.add(at(kit.box(0.5, 0.4, 0.02, GL.bone), 0, 1.0, -0.34)); for (const sx of [-1, 1]) g.add(at(glow(kit, 0.07, GL.slime), sx * 0.25, 1.25, -0.33));
  return o; } });
const sledRec = { id: 'gloom_vh_coffin_sled', label: 'Coffin Sled', class: 'sled', franchise: 'gloom', model: { style: 'toboggan', c: GL.woodDark, a: GL.bone },
  stats: { top: 18, acc: 2.6, turn: 1.7, mass: 2, hull: 3 }, traits: [], tier: 1, tags: ['gloom', 'sled', 'coffin', 'toboggan', 'graveyard'],
  description: 'Coffin Sled: a coffin lid on bone runners. Ideal for the frosty graveyard hill, mist and wet grass alike. Press {action} next to it to lie down and go' };
export const coffinSled = defineVehicle({ ...sledRec, buildMesh: (kit, part) => {
  const o = BUILDERS.sled(kit, sledRec.model, part, sledRec);
  const lid = kit.roundedBox(0.9, 0.18, 2.0, 0.06, GL.woodDark); lid.position.set(0, 0.35, 0); o.add(lid);
  o.add(at(kit.box(0.1, 0.02, 0.6, GL.gold), 0, 0.45, 0.2)); o.add(at(kit.box(0.4, 0.02, 0.1, GL.gold), 0, 0.45, 0.35)); return o; } });
export const RIDES2 = [creeper, possessedArmchair, coffinSled].filter(Boolean);

// ================================================================== track pieces
const segAt = (geom, f, si = 0) => { const s = geom?.segs?.[si]; if (!s) return null; const i = Math.max(0, Math.min(s.n - 1, Math.round(f * (s.n - 1)))); return { p: s.P[i], t: s.T[i], l: s.L[i], w: s.W?.[i] ?? 12, yaw: Math.atan2(s.T[i][0], s.T[i][2]) }; };
const put = (o, k, lat = 0, dy = 0, dyaw = 0) => { o.position.set(k.p[0] + k.l[0] * lat, k.p[1] + k.l[1] * lat + dy, k.p[2] + k.l[2] * lat); o.rotation.y = k.yaw + dyaw; return o; };
const candleStick = (kit, h = 1.6) => { const g = kit.group(); g.add(kit.cyl(0.18, 0.22, 0.08, GL.iron, 8)); g.add(kit.cyl(0.05, 0.05, h, GL.iron, 6)); g.add(at(kit.cyl(0.08, 0.08, 0.3, GL.candle, 8), 0, h)); g.add(at(glow(kit, 0.09), 0, h + 0.38)); return g; };
const hedge = (kit, w, h, d) => kit.roundedBox(w, h, d, 0.25, GL.moss);
const kp = (o) => registerTrackPiece({ franchise: 'gloom', theme: 'castle', ...o, tags: ['gloom', 'spooky', 'track piece', ...(o.tags || [])], extraDef: { franchise: 'gloom', tier: 1, w4: true, kartPiece: true, ...(o.extraDef || {}) } });

class GloomRib extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kartPiece = true; this.alwaysActive = true; this.deco = this.object3D.getObjectByName('gkDeco')?.userData?.refs || {}; this.period = Math.max(0.6, num(part, 'period', 3)); this.phase = num(part, 'phase', 0); this._hurtT = 0; }
  get cycle() { const t = (this.ctx.time ?? this.t) / this.period + this.phase; return t - Math.floor(t); }
  step(dt) { this._hurtT -= dt; this.anim?.(dt, this.cycle); const p = this.playerLocal(); if (p && this._hurtT <= 0 && this.footHit?.(p, this.cycle)) { this._hurtT = 1.2; try { this.player?.hurt?.(1, { from: this.world(p.x, p.y, p.z - 1) }); } catch (e) { /* */ } } }
}
const RHYTHM = { period: N('Period (s)', 3, 0.8, 12, 0.1, 'Length of one cycle'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle (0-1)') };

// 1. Hallway of Doors: four door pairs along a corridor slam shut across alternating halves of the road
class HallDoors extends GloomRib {
  shut(i, q) { const f = (q * 2 + i * 0.5) % 1; return f < 0.35 ? 0 : f < 0.45 ? (f - 0.35) / 0.1 : f < 0.8 ? 1 : f < 0.9 ? 1 - (f - 0.8) / 0.1 : 0; }
  anim(dt, q) { (this.deco.doors || []).forEach((d, i) => { const s = this.shut(i, q); d.rotation.y = d.userData.base + d.userData.side * (1 - s) * 1.45; }); }
  hitAt(l, q, r) { const L = num(this.part, 'length', 30), W = num(this.part, 'width', 12); for (let i = 0; i < 4; i++) { if (this.shut(i, q) < 0.7) continue; const z = L * (0.2 + i * 0.2), side = i % 2 ? 1 : -1; if (Math.abs(l.z - z) < r && l.x * side > -0.5 && Math.abs(l.x) < W / 2 + 0.5 && l.y < 3.5) return true; } return false; }
  kartHit(l) { return this.hitAt(l, this.cycle, 1.4) ? 'spin' : null; }
  footHit(p, q) { return this.hitAt(p, q, 0.8); }
}
const hallDoors = kp({ id: 'gloom_kt_hallway_doors', fam: 'hazards', label: 'Hallway of Doors', surface: 'cobble', width: 12, edgeL: 'wall', edgeR: 'wall', desc: 'A long manor corridor: four doors swing shut across one half of the road in turn. Weave left and right through the open halves or spin out.',
  props: { length: N('Length', 30, 16, 60, 1, 'Length (m)'), ...RHYTHM }, ops: (p, O) => [O.line(p.length)], tags: ['doors', 'hallway', 'hazards', 'manor'], extraDef: { hazard: 'gloom_hall_doors' },
  create: (part, ctx) => new HallDoors(part, ctx),
  decorColliders: (part,g)=>{
    const out=[];
    for(let i=0;i<4;i++){
      const k=segAt(g,0.2+i*0.2);
      for(const sx of [-1,1])out.push(beam(0.4,4,0.5,place(k.p,k.l,sx*(k.w/2+0.2)),k.yaw));
      out.push(beam(k.w+1,0.5,0.5,place(k.p,k.l,0,3.8),k.yaw));
    }
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const doors = [], moving=kit.group(); g.add(moving);
    for (let i = 0; i < 4; i++) { const k = segAt(geom, 0.2 + i * 0.2); if (!k) continue; const side = i % 2 ? 1 : -1; const W = k.w;
      const hinge = kit.group(); put(hinge, k, side * (W / 2), 0); const leaf = kit.box(W / 2 + 0.2, 3.2, 0.2, GL.woodDark); leaf.position.x = -side * (W / 4 + 0.1); hinge.add(leaf);
      const knob = kit.sphere(0.12, GL.gold); knob.position.set(-side * (W / 2 - 0.3), 1.4, 0.15); hinge.add(knob); hinge.userData.base = hinge.rotation.y; hinge.userData.side = side; moving.add(hinge); doors.push(hinge);
      for (const sx of [-1, 1]) { const post = kit.box(0.4, 4, 0.5, GL.wood); put(post, k, sx * (W / 2 + 0.2), 0); g.add(post); } const lint = kit.box(W + 1, 0.5, 0.5, GL.wood); put(lint, k, 0, 3.8); g.add(lint); }
    for (const f of [0.1, 0.5, 0.9]) { const k = segAt(geom, f); if (k) { const c = candleStick(kit, 1.4); put(c, k, k.w / 2 + 0.6, 0); g.add(c); } }
    g.userData.refs = { doors, moving }; return g; } });

// 2. Grand Staircase Descent: a long drop down the stair runner with step rollers
const stairDescent = kp({ id: 'gloom_kt_grand_stair', fam: 'elevation', label: 'Grand Staircase Descent', desc: 'Race straight down the grand staircase on its red runner: a steep drop with step-rollers to pump, banisters both sides.',
  props: { length: N('Length', 30, 12, 60, 1, 'Length (m)'), drop: N('Drop', 8, 2, 20, 0.5, 'Height lost (m)'), steps: N('Rollers', 4, 1, 10, 1, 'Step humps') }, surface: 'cobble', edgeL: 'rail', edgeR: 'rail',
  ops: (p, O) => [O.line(p.length, { rise: -p.drop }), O.line(6, { rise: 0.3, shape: 'waves', waves: p.steps })], tags: ['stairs', 'descent', 'manor'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const n = 8;
    for (let i = 0; i <= n; i++) { const k = segAt(geom, i / n); if (!k) continue; for (const sx of [-1, 1]) { const post = kit.cyl(0.12, 0.14, 1.4, GL.wood, 8); put(post, k, sx * (k.w / 2 + 0.4), 0); g.add(post); const ball = kit.sphere(0.18, GL.wood); put(ball, k, sx * (k.w / 2 + 0.4), 1.5); g.add(ball); } }
    const k = segAt(geom, 0); if (k) { const portrait = kit.box(3, 4, 0.2, GL.gold); put(portrait, k, 0, 6); g.add(portrait); const in2 = kit.box(2.6, 3.6, 0.22, 0x4a2a5a); put(in2, k, 0, 6.2); g.add(in2); }
    return g; } });

// 3. Graveyard Chicane: an S of gravestones; grabbing hands rise at the two apexes in turn
class GraveChicane extends GloomRib {
  up(i, q) { const f = (q + i * 0.5) % 1; return f < 0.55 ? 0 : f < 0.65 ? (f - 0.55) / 0.1 : f < 0.9 ? 1 : (1 - f) / 0.1; }
  anim(dt, q) { (this.deco.hands || []).forEach((h, i) => { h.position.y = (h.userData.y0 ?? 0) - 1.4 + this.up(i, q) * 1.6; }); }
  hitAt(l, q, r) { for (let i = 0; i < 2; i++) { if (this.up(i, q) < 0.6) continue; const s = this.deco.spots?.[i]; if (s && Math.hypot(l.x - s[0], l.z - s[2]) < r && l.y < 3) return true; } return false; }
  kartHit(l) { return this.hitAt(l, this.cycle, 2.4) ? 'spin' : null; }
  footHit(p, q) { return this.hitAt(p, q, 1.3); }
}
const chicane = kp({ id: 'gloom_kt_graveyard_chicane', fam: 'hazards', label: 'Graveyard Chicane', surface: 'cobble', theme: 'stone', desc: 'An S-bend between leaning gravestones. Bony hands burst up from the soil at each apex in turn: take the wide line when they rise.',
  props: { radius: N('Radius', 18, 10, 40, 0.5, 'Bend radius (m)'), angle: N('Angle', 35, 15, 60, 1, 'Swing (deg)'), ...RHYTHM },
  ops: (p, O) => [O.turn(p.angle, p.radius), O.turn(-2 * p.angle, p.radius), O.turn(p.angle, p.radius)], tags: ['graveyard', 'chicane', 'hazards', 'hands'], extraDef: { hazard: 'gloom_grave_hands' },
  create: (part, ctx) => new GraveChicane(part, ctx),
  decorColliders: (part,g)=>{
    const out=[];
    for(let i=0;i<10;i++){
      const k=segAt(g,(i+0.5)/10),side=i%2?1:-1;
      out.push(beam(1,1.4,0.3,place(k.p,k.l,side*(k.w/2+1.1+i%3*0.6)),k.yaw+side*0.2));
    }
    for(const [f,side] of [[0.33,1],[0.66,-1]]){
      const k=segAt(g,f);
      out.push(ellipsoid(1.1,0.132,1.1,place(k.p,k.l,side*k.w*0.22)));
    }
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const hands = [], spots = [];
    for (const [f, lat] of [[0.33, 1], [0.66, -1]]) { const k = segAt(geom, f); if (!k) continue; const x = lat * k.w * 0.22; const h = kit.group(); put(h, k, x, 0); h.userData.y0 = h.position.y;
      h.add(kit.cyl(0.18, 0.22, 1.2, GL.bone, 8)); for (let i = 0; i < 4; i++) h.add(at(kit.cyl(0.05, 0.06, 0.5, GL.bone, 6), -0.15 + i * 0.1, 1.2, 0, 0, 0, (i - 1.5) * 0.25));
      const dirt = kit.blob(1.1, 0x3a2a26, undefined, 1, 0.12, 1); put(dirt, k, x, 0); g.add(dirt); g.add(h); hands.push(h);
      spots.push([k.p[0] + k.l[0] * x, k.p[1], k.p[2] + k.l[2] * x]); }
    for (let i = 0; i < 10; i++) { const k = segAt(geom, (i + 0.5) / 10); if (!k) continue; const side = i % 2 ? 1 : -1; const st = kit.roundedBox(1.0, 1.4, 0.3, 0.2, GL.stone); put(st, k, side * (k.w / 2 + 1.2 + (i % 3) * 0.6), 0, 0.2 * side); st.rotation.z = 0.15 * side; g.add(st); }
    g.userData.refs = { hands, spots }; return g; } });

// 4. Ballroom Floor: a wide checker floor; a waltzing ghost pair sweeps a big circle across it
class Ballroom extends GloomRib {
  pairAt(q) { const L = num(this.part, 'length', 28), W = num(this.part, 'width', 20); const a = q * Math.PI * 2; return [Math.cos(a) * W * 0.3, L / 2 + Math.sin(a) * L * 0.25]; }
  anim(dt, q) { const p = this.deco.pair; if (!p) return; const [x, z] = this.pairAt(q); p.position.x = x; p.position.z = z; p.rotation.y = q * Math.PI * 12; }
  hitAt(l, q, r) { const [x, z] = this.pairAt(q); return Math.hypot(l.x - x, l.z - z) < r && l.y < 3; }
  kartHit(l) { return this.hitAt(l, this.cycle, 2.4) ? 'tumble' : null; }
  footHit(p, q) { return this.hitAt(p, q, 1.4); }
}
const ballroom = kp({ id: 'gloom_kt_ballroom_floor', fam: 'hazards', label: 'Ballroom Floor', width: 20, surface: 'glass', edgeL: 'wall', edgeR: 'wall', desc: 'A wide polished ballroom under chandeliers. A waltzing ghost couple sweeps a great circle across the floor: cut inside or outside their dance.',
  props: { length: N('Length', 28, 16, 50, 1, 'Length (m)'), ...RHYTHM, period: N('Period (s)', 5, 2, 12, 0.1, 'Time for one lap of the waltz') }, ops: (p, O) => [O.line(p.length)], tags: ['ballroom', 'waltz', 'hazards', 'ghost'], extraDef: { hazard: 'gloom_ballroom' },
  create: (part, ctx) => new Ballroom(part, ctx),
  decorColliders: (part,g)=>{
    const out=[];
    for(const f of [0.25,0.75]){
      const k=segAt(g,f);
      out.push(cyl(1.4,0.12,place(k.p,k.l,0,7)));
    }
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const k0 = segAt(geom, 0); const holder = kit.group(); if (k0) put(holder, k0, 0, 0.05); g.add(holder);
    const pair = kit.group(); holder.add(pair); const gm = kit.mat(GL.ghost, { transparent: true, opacity: 0.75, emissive: 0x6a5aa8, emissiveIntensity: 0.3 });
    for (const sx of [-1, 1]) { const b = kit.blob(0.6, gm, undefined, 1, 2.2, 1); b.position.x = sx * 0.6; pair.add(b); const hd = kit.sphere(0.4, gm); hd.position.set(sx * 0.6, 2.4, 0); pair.add(hd); }
    pair.add(at(kit.cone(0.9, 1.4, kit.mat(GL.plum, { transparent: true, opacity: 0.7 }), 10), 0.6, 0));
    for (const f of [0.25, 0.75]) { const k = segAt(geom, f); if (!k) continue; const ch = kit.group(); ch.add(kit.cyl(1.4, 1.4, 0.12, GL.gold, 20)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ch.add(at(glow(kit, 0.12), Math.cos(a) * 1.4, 0.2, Math.sin(a) * 1.4)); } put(ch, k, 0, 7); g.add(ch); }
    g.userData.refs = { pair }; return g; } });

// 5. Dark Tunnel: an unlit cellar tunnel; only candles along the racing line light the way
const darkTunnel = kp({ id: 'gloom_kt_dark_tunnel', fam: 'scenery', label: 'Dark Tunnel', theme: 'stone', surface: 'cobble', width: 11, edgeL: 'wall', edgeR: 'wall', desc: 'A pitch-black cellar tunnel with a gentle bend. A trail of candles on the floor marks the racing line: follow the light.',
  props: { length: N('Length', 30, 12, 80, 1, 'Length (m)'), bend: N('Bend', 25, -60, 60, 1, 'Curve (deg)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(6), O.turn(p.bend, Math.max(10, (p.length - 12) / Math.max(0.3, Math.abs(p.bend) * Math.PI / 180))), O.line(6)] }], extras: [{ kind: 'tunnel' }] }), tags: ['tunnel', 'dark', 'cellar'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const n = 10;
    for (let i = 0; i <= n; i++) { const k = segAt(geom, i / n); if (!k) continue; const c = kit.group(); c.add(kit.cyl(0.1, 0.1, 0.35, GL.candle, 8)); c.add(at(glow(kit, 0.08), 0, 0.42)); put(c, k, Math.sin(i * 0.9) * k.w * 0.3, 0.05); g.add(c); }
    for (const f of [0, 1]) { const k = segAt(geom, f); if (!k) continue; const arch = kit.torus(k.w / 2 + 0.8, 0.6, GL.stone); put(arch, k, 0, -(k.w / 2 + 1.4) + 1); g.add(arch); }
    return g; } });

// 6. Crooked Bridge: a humped, wonky S-bridge over the moat with no walls
const crookedBridge = kp({ id: 'gloom_kt_crooked_bridge', fam: 'elevation', label: 'Crooked Bridge', theme: 'wood', desc: 'A rickety humped bridge that wanders left then right over the misty moat, no walls at all. Small steering, big nerves.',
  props: { radius: N('Radius', 30, 14, 60, 0.5, 'Wobble radius (m)'), height: N('Hump', 2.5, 0, 6, 0.1, 'Height at the middle (m)'), drop: N('Moat depth', 8, 2, 20, 0.5, 'How far the posts reach down (m)') }, surface: 'cobble', edgeL: 'open', edgeR: 'open', width: 10,
  ops: (p, O) => [O.turn(25, p.radius, { rise: p.height }), O.turn(-25, p.radius, { rise: -p.height })], tags: ['bridge', 'crooked', 'moat'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const D = num(part, 'drop', 8);
    for (let i = 0; i <= 8; i++) { const k = segAt(geom, i / 8); if (!k) continue; for (const sx of [-1, 1]) { const post = kit.box(0.3, D + 1.4, 0.3, GL.woodDark); put(post, k, sx * (k.w / 2 + 0.2), -D, 0.1 * sx); post.rotation.z = 0.06 * sx * (i % 2 ? 1 : -1); g.add(post); } }
    for (let i = 1; i < 8; i += 2) { const k = segAt(geom, i / 8); if (k) { const l = kit.group(); l.add(kit.cyl(0.04, 0.04, 1.4, GL.iron, 6)); l.add(at(glow(kit, 0.12, GL.slime), 0, 1.5)); put(l, k, (i % 4 === 1 ? 1 : -1) * (k.w / 2 + 0.2), 0); g.add(l); } }
    const mid = segAt(geom, 0.5); if (mid) { const fog = kit.blob(10, kit.mat(0xb8b0d8, { transparent: true, opacity: 0.25 }), undefined, 1.4, 0.08, 1); put(fog, mid, 0, -D + 0.5); g.add(fog); }
    return g; } });

// 7. Library Spiral: a climbing spiral round a tower of bookshelves
const spiral = kp({ id: 'gloom_kt_library_spiral', fam: 'elevation', label: 'Library Spiral', theme: 'wood', desc: 'Spiral up round a towering column of bookshelves, flying books orbiting the middle. Banked: keep your foot down.',
  props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Spiral direction' }, turns: N('Turns', 1, 0.5, 3, 0.25, 'Full turns'), radius: N('Radius', 18, 10, 40, 0.5, 'Radius (m)'), rise: N('Rise per turn', 7, 2, 14, 0.5, 'Height gained per turn (m)') },
  surface: 'cobble', edgeL: 'rail', edgeR: 'rail', ops: (p, O) => { const s = p.dir === 'right' ? -1 : 1; return [O.turn(s * 360 * p.turns, p.radius, { rise: p.rise * p.turns, bank: s * 10 })]; }, tags: ['spiral', 'library', 'books', 'climb'],
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const R = num(part, 'radius', 18), s = part.props?.dir === 'right' ? -1 : 1, T = num(part, 'turns', 1), H = num(part, 'rise', 7) * T;
    const col = kit.group(); col.position.set(s * R, 0, 0); g.add(col); const cr = Math.max(3, R - 9);
    col.add(at(kit.cyl(cr, cr, H + 8, GL.woodDark, 16), 0, -3)); const cols = [GL.red, GL.plum, 0x2a4a4a, GL.gold, GL.moss];
    for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; const y = -2 + (i % 6) * ((H + 6) / 6); col.add(at(kit.box(0.4, 1.2, 0.5, cols[i % 5]), Math.cos(a) * (cr + 0.1), y, Math.sin(a) * (cr + 0.1), 0, -a)); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; col.add(at(kit.box(0.9, 0.15, 0.6, cols[i % 5]), Math.cos(a) * (cr + 2.5), H * (i / 6) + 3, Math.sin(a) * (cr + 2.5), 0.2, a)); }
    return g; } });

// 8. Hedge Bend: banked topiary turn
const hedgeBend = kp({ id: 'gloom_kt_hedge_bend', fam: 'banks', label: 'Hedge Bend', theme: 'jungle', surface: 'tarmac', desc: 'A banked turn through the manor\'s topiary garden: clipped hedge walls, a bat-shaped topiary and pumpkin lamps on the apex.',
  props: { dir: { type: 'select', label: 'Turns', options: ['left', 'right'], default: 'left', tip: 'Which way it bends' }, radius: N('Radius', 22, 10, 60, 0.5, 'Radius (m)'), bank: N('Bank', 16, 0, 40, 1, 'Banking (deg)'), angle: N('Angle', 90, 30, 180, 5, 'Turn angle (deg)') },
  edgeL: 'wall', edgeR: 'wall', ops: (p, O) => { const s = p.dir === 'right' ? -1 : 1; return [O.turn(s * p.angle, p.radius, { bank: s * p.bank })]; }, tags: ['hedge', 'topiary', 'garden', 'bank'],
  decorColliders: (part,g)=>{
    const out=[];
    for(let i=0;i<=6;i++) {
      const k=segAt(g,i/6);
      for(const sx of [-1,1])out.push(beam(1.4,2.2,3.4,place(k.p,k.l,sx*(k.w/2+0.9),-0.2),k.yaw));
    }
    const s=part.props?.dir==='right'?-1:1,k=segAt(g,0.5),lat=s*(k.w/2+3.5);
    out.push(ellipsoid(1,1.2,0.8,place(k.p,k.l,lat,1)));
    for(const sx of [-1,1])out.push(ellipsoid(1.8,0.72,0.48,place(k.p,k.l,lat+sx*1.6,1.8)));
    for(const f of [0.3,0.7]){
      const q=segAt(g,f);
      out.push(ellipsoid(0.6,0.425,0.6,place(q.p,q.l,s*(q.w/2+0.9),2.1)));
    }
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const s = part.props?.dir === 'right' ? -1 : 1;
    for (let i = 0; i <= 6; i++) { const k = segAt(geom, i / 6); if (!k) continue; for (const sx of [-1, 1]) { const h = hedge(kit, 1.4, 2.2, 3.4); put(h, k, sx * (k.w / 2 + 0.9), -0.2); g.add(h); } }
    const k = segAt(geom, 0.5); if (k) { const bat = kit.group(); bat.add(kit.blob(1, GL.moss, undefined, 1, 1.2, 0.8)); for (const sx of [-1, 1]) bat.add(at(kit.blob(1.2, GL.moss, undefined, 1.5, 0.6, 0.4), sx * 1.6, 0.8)); put(bat, k, s * (k.w / 2 + 3.5), 1); g.add(bat);
      for (const f of [0.3, 0.7]) { const q = segAt(geom, f); if (q) { const pmp = kit.blob(0.5, GL.pumpkin, undefined, 1.2, 0.85, 1.2); put(pmp, q, s * (q.w / 2 + 0.9), 2.1); g.add(pmp); const gl = glow(kit, 0.15); put(gl, q, s * (q.w / 2 + 0.9) - s * 0.5, 2.4); g.add(gl); } } }
    return g; } });

// Manor Gate Grid: start / finish straight before the iron manor gates
const grid = kp({ id: 'gloom_kt_manor_grid', fam: 'basics', label: 'Manor Gate Grid', width: 14, desc: 'The start / finish straight before the wrought-iron gates of Gloomwick Manor: grid slots, gate pillars topped with jack-o\'-lanterns and a chequered bat banner.',
  props: { gridSlots: N('Grid slots', 8, 2, 12, 1, 'Starting boxes'), length: N('Length', 34, 16, 80, 1, 'Length (m)') },
  geom: (p, O) => ({ segs: [{ ops: [O.line(p.length, { tags: { grid: 1 } })] }], extras: [{ kind: 'grid', slots: p.gridSlots, stagger: 3, s: p.length - 4 }] }), tags: ['start', 'finish', 'grid', 'gate'],
  decorColliders: (part,g)=>{
    const out=[];
    const k=segAt(g,0.82);
    for(const sx of [-1,1]){
      const lat=sx*(k.w/2+0.9);
      out.push(beam(1.2,6.5,1.2,place(k.p,k.l,lat),k.yaw),ellipsoid(0.72,0.51,0.72,place(k.p,k.l,lat,6.5)));
    }
    out.push(beam(k.w+1.4,1.2,0.2,place(k.p,k.l,0,5.4),k.yaw));
    return out;
  },
  decorate: (part, kit, geom) => { const g = kit.group(); g.name = 'gkDeco'; const k = segAt(geom, 0.82); if (!k) return g; const W = k.w;
    for (const sx of [-1, 1]) { const pil = kit.box(1.2, 6.5, 1.2, GL.stone); put(pil, k, sx * (W / 2 + 0.9), 0); g.add(pil); const pm = kit.blob(0.6, GL.pumpkin, undefined, 1.2, 0.85, 1.2); put(pm, k, sx * (W / 2 + 0.9), 6.5); g.add(pm); const e = glow(kit, 0.12); put(e, k, sx * (W / 2 + 0.9), 6.9); g.add(e); }
    const ban = kit.box(W + 1.4, 1.2, 0.2, GL.violet); put(ban, k, 0, 5.4); g.add(ban); for (let i = 0; i < Math.floor(W); i++) { const c = kit.box(0.5, 0.5, 0.22, i % 2 ? GL.bone : 0x120a1c); put(c, k, -W / 2 + 0.5 + i, 5.75); g.add(c); }
    return g; } });

export const KART_PIECES = [hallDoors, stairDescent, chicane, ballroom, darkTunnel, crookedBridge, spiral, hedgeBend, grid].filter(Boolean);

// ================================================================== full track: Midnight Manor
// gate grid -> hedge bend -> graveyard chicane -> crooked bridge over the moat -> library spiral up -> hallway of doors ->
// ballroom -> grand staircase descent -> dark cellar tunnel -> sweep home. The loop is closed by closeChain.
export function midnightManor() {
  const R = { surface: 'tarmac', theme: 'castle' };
  const list = [
    ['gloom_kt_manor_grid', { ...R, length: 34, gridSlots: 8, edgeL: 'rail', edgeR: 'rail' }], ['gloom_kt_hedge_bend', { radius: 26, bank: 12, angle: 90 }],
    ['gloom_kt_graveyard_chicane', { radius: 20, angle: 30, period: 3.5 }], ['kt_straight', { ...R, length: 12 }], ['gloom_kt_crooked_bridge', { radius: 30, height: 2 }],
    ['kt_curve_90_wide', { ...R, radius: 28, bank: 6 }], ['gloom_kt_library_spiral', { turns: 0.75, radius: 20, rise: 8 }], ['gloom_kt_hallway_doors', { length: 30, period: 3 }],
    ['kt_curve_90', { ...R, radius: 22 }], ['gloom_kt_ballroom_floor', { length: 28, period: 5 }], ['gloom_kt_grand_stair', { length: 30, drop: 6, steps: 4 }],
    ['gloom_kt_dark_tunnel', { length: 30, bend: 30 }], ['kt_curve_90_wide', { ...R, radius: 30, bank: 6 }],
  ];
  const { parts, lastOut } = layChain(list, { pos: [0, 4, 0], yaw: 0 }, 'mm');
  const close = closeChain(parts, lastOut, 'mm_close'); if (close) { close.props = { ...close.props, ...R }; parts.push(close); }
  const out = [...parts]; let n = 0;
  const add = (type, pos, o = {}) => { out.push({ id: 'mmx' + ++n, type, pos: pos.map(r3), rot: 0, yaw: r3(o.yaw || 0), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const on = (idx, f, lat = 0, seg = 0) => { const p = parts[idx]; const s = pieceGeom(p)?.segs?.[seg]; if (!s) return null; const i = Math.round(f * (s.n - 1)); const q = [s.P[i][0] + s.L[i][0] * lat, s.P[i][1] + s.L[i][1] * lat, s.P[i][2] + s.L[i][2] * lat]; const t = dirToWorld(p, s.T[i]); return { pos: localToWorld(p, q), yaw: (Math.atan2(t[0], t[2]) * 180) / Math.PI }; };
  const gk = on(0, 0.88); if (gk) add('kart_race_controller', gk.pos, { yaw: gk.yaw, props: { trackName: 'Midnight Manor', laps: 3, racers: 8, width: 16, rival: 'closer' } });
  for (const [i, f] of [[3, 0.5], [9, 0.15]]) { const q = on(i, f, 0); if (q) add('kart_item_row', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw + 90, props: { count: 4, spacing: 2.6 } }); }
  { const q = on(5, 0.5, 0); if (q) add('kart_coin_line', [q.pos[0], q.pos[1] + 0.6, q.pos[2]], { yaw: q.yaw, props: { count: 5, shape: 'zigzag' } }); }
  // scenery: graveyard ground below, dead trees and gravestones, the manor by the grid
  let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity], lo = Infinity;
  for (const p of parts) for (const s of pieceGeom(p)?.segs || []) for (let i = 0; i < s.n; i += 4) { const w = localToWorld(p, s.P[i]); mn = [Math.min(mn[0], w[0]), Math.min(mn[1], w[2])]; mx = [Math.max(mx[0], w[0]), Math.max(mx[1], w[2])]; lo = Math.min(lo, w[1]); }
  const cx = (mn[0] + mx[0]) / 2, cz = (mn[1] + mx[1]) / 2, sx = mx[0] - mn[0] + 80, sz = mx[1] - mn[1] + 80; const gy = Math.min(-2, lo - 4);
  add('gloom_grave_ground', [cx, gy, cz], { scale: [r3(sx / 8), 1, r3(sz / 8)] });
  let seed = 13; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 24; i++) { const x = mn[0] - 30 + rnd() * (sx - 20), z = mn[1] - 30 + rnd() * (sz - 20); let near = false; for (const p of parts) { if (Math.hypot(p.pos[0] - x, p.pos[2] - z) < 24) { near = true; break; } } if (!near) add(['gloom_dead_tree', 'gloom_gravestone', 'gloom_willow', 'gloom_grave_cross'][i % 4], [x, gy, z], { scale: [1.4, 1.4, 1.4] }); }
  { const k = on(0, 0.4, -18); if (k) { add('gloom_crooked_house', [k.pos[0], gy, k.pos[2]], { yaw: k.yaw + 90, scale: [1.6, 1.6, 1.6] }); add('kart_grandstand', [k.pos[0] + 4, k.pos[1] - DECK_Y, k.pos[2] - 8], { yaw: k.yaw + 90, props: { length: 18 } }); } }
  { const k = on(0, 0.3, 0); if (k) add('start', [k.pos[0], k.pos[1] + 0.5, k.pos[2]], { yaw: k.yaw }); }
  return {
    version: 1, name: 'Gloomwick Hollow: Midnight Manor', franchise: 'gloom',
    settings: { sky: 'night', killY: gy - 20, timeLimit: 0, gravity: 1, kits: { kart: true }, objectives: [{ type: 'race', label: 'Finish the Midnight Manor race in the top 3' }], objectiveMode: 'all' },
    ext: { v: 3, kart: { track: { name: 'Midnight Manor' } } }, parts: out,
  };
}

// champ Wave 4 land / decor: the stadium layer (static unless noted). Each is a walkable, climbable or rideable piece of a venue.
//   Velodrome Bank (banked track wall: run or ride along the slope), Grandstand Tier (big stepped stand with an aisle stair and a roof
//   you can reach), Long-Jump Pit (sand pit: it measures every landing and pulses its channel past the record line), Diving Tower
//   (ladder + 3 / 5 / 7.5 m platforms), Floodlight Mast, Press Box (booth on stilts, walkable roof), Dugout (team shelter, roof
//   ledge), Goal Frame (posts and crossbar you can stand on, a real net behind).
import * as THREE from 'three';
import { box, surface, stairs, climbVolume, sensor } from '../../collision/shapes.js';
import { Mech, num, chan, toast } from '../../parts/mech_util.js';
import { C, F, chalkLine, netGrid, pole } from './models.js';
import { hype, hypeTick } from './hype.js';

const S = (o) => ({ franchise: 'champ', category: 'land', scaleMode: 'xyz', tier: 0, props: {}, w4: true, ...o, tags: ['scenery', 'sports', 'stadium', ...(o.tags || [])] });
const NUM = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
const FANS = [C.track, C.foam, C.gold, C.chalk, C.purple, C.orange, C.teal];

export const velodromeBank = S({ id: 'champ_velodrome_bank', label: 'Velodrome Bank', description: 'A 40-degree banked wooden track wall (8 m long): run along the slope, wall-jump off the top rail, or ride it in a kart or on a bike.', size: [4, 3.2, 8], tags: ['track', 'bank', 'slope', 'cycling', 'ramp'],
  buildMesh(part, kit) { const g = kit.group(); const geo = new THREE.BufferGeometry(); const W = 4, H = 3.2, D = 8;
    const v = [-W / 2, 0, -D / 2, W / 2, H, -D / 2, W / 2, H, D / 2, -W / 2, 0, D / 2, W / 2, 0, -D / 2, W / 2, 0, D / 2]; geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 3, 5, 2]); geo.computeVertexNormals(); g.add(kit.mesh(geo, C.wood));
    for (const [u, c] of [[0.2, C.chalk], [0.5, C.track], [0.8, C.foam]]) { const s = kit.box(0.12, 0.03, D, c); s.position.set(-W / 2 + W * u, H * u + 0.02, 0); s.rotation.z = Math.atan2(H, W); g.add(s); }
    const rail = kit.box(0.12, 0.9, D, C.silver); rail.position.set(W / 2, H, 0); g.add(rail); return g; },
  colliders: () => [surface(4, 3.2, 8, (u) => (u + 1) / 2), box(0.12, 0.9, 8, [2, 3.2, 0])] });

export const grandstand = S({ id: 'champ_grandstand', label: 'Grandstand Tier', description: 'A big stepped stand (6 tiers) with a stair aisle up the middle, a crowd that fills with your Hype and a roof canopy you can jump onto from the top row.', size: [10, 5.6, 6], tags: ['stands', 'crowd', 'seats', 'stairs', 'roof'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); const n = 6, W = 10, D = 6, h = 0.6;
    for (let i = 0; i < n; i++) { const t = f.panel(W, h * (i + 1), D / n, i % 2 ? 'chalk' : 'base', 0.04); t.position.set(0, 0, -D / 2 + (D / n) * (i + 0.5)); g.add(t);
      for (let k = 0; k < 8; k++) { const x = -W / 2 + 0.8 + k * 1.2; if (Math.abs(x) < 0.7) continue; const seat = kit.box(0.7, 0.15, 0.4, FANS[(i + k) % FANS.length]); seat.position.set(x, h * (i + 1), -D / 2 + (D / n) * (i + 0.5) + 0.1); g.add(seat); if ((i * 3 + k) % 3 === 0) { const fan = kit.sphere(0.25, FANS[(i * 2 + k) % FANS.length]); fan.position.set(x, h * (i + 1) + 0.25, -D / 2 + (D / n) * (i + 0.5) - 0.05); g.add(fan); } } }
    for (const sx of [-1, 1]) { const p = kit.cyl(0.1, 0.1, 5.4, C.silver, 8); p.position.set(sx * (W / 2 - 0.3), 0, D / 2 - 0.3); g.add(p); }
    const roof = kit.box(W, 0.2, 3, C.navy); roof.position.set(0, 5.4, D / 2 - 1.2); g.add(roof); const aisle = kit.box(1.2, 0.02, D, C.track); aisle.position.y = 0.01; g.add(aisle); return g; },
  colliders: () => [...stairs(10, 3.6, 6, 6, [0, 0, 0]), box(10, 0.2, 3, [0, 5.4, 1.8]), box(0.2, 5.4, 0.2, [-4.7, 0, 2.7]), box(0.2, 5.4, 0.2, [4.7, 0, 2.7])] });

class LongJump extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rec = num(part, 'record', 6); this.best = 0; this.air = false; this.from = null; this.offT = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt); if (this.offT > 0) { this.offT -= dt; if (this.offT <= 0) try { ctx.signals.set(chan(this.part), false); } catch (e) {} }
    const p = this.player, l = this.playerLocal(); if (!p || !l) return;
    if (p.grounded && Math.abs(l.x) < 1.6 && l.z < -4 && l.z > -13.2) { this.from = null; this.air = false; } // run-up lane
    if (!p.grounded && !this.air && Math.abs(l.x) < 1.6 && l.z > -4.6 && l.z < -3.4) { this.air = true; this.from = l.z; }
    if (this.air && p.grounded) { this.air = false; if (Math.abs(l.x) < 1.6 && l.z > -3.5 && l.z < 4.2 && this.from != null) {
      const d = Math.max(0, l.z + 4); const dist = Math.round(d * 100) / 100; p.vel.x *= 0.1; p.vel.z *= 0.1; this.burst('poof', p.pos.clone(), { count: 12, color: 0xe8cf8a }); this.sfx('stomp', { pitch: 0.7 });
      const mk = this.refs.mark; if (mk) { mk.visible = true; mk.position.z = l.z; }
      if (dist > this.best) this.best = dist; if (dist >= this.rec) { toast(ctx, `${dist.toFixed(2)} m: a new record!`); hype(ctx, 12, 'Record jump'); try { ctx.signals.set(chan(this.part), true); } catch (e) {} this.offT = 2; this.sfx('cheer'); } else toast(ctx, `${dist.toFixed(2)} m (record ${this.rec} m)`); }
      this.from = null; }
  }
}
export const longJumpPit = S({ id: 'champ_long_jump_pit', label: 'Long-Jump Pit', description: 'Run up the lane, take off from the white board and land in the sand: it measures the jump (you stick the landing) and pulses its channel when you beat the record line.', size: [4, 0.6, 18], scaleMode: 'none', tier: 1,
  props: { record: NUM('Record (m)', 6, 2, 14, 0.25, 'Distance from the board that counts as a record'), channel: { type: 'channel', label: 'Pulses channel', default: 'A' } }, tags: ['sand', 'jump', 'challenge', 'athletics', 'soft'],
  buildMesh(part, kit) { const g = kit.group(); const lane = kit.box(1.6, 0.3, 9, C.track); lane.position.z = -8.6; g.add(lane); const board = kit.box(1.6, 0.31, 0.3, C.chalk); board.position.z = -4; g.add(board);
    const rim = kit.box(4, 0.3, 8, C.wood); rim.position.z = 0.4; g.add(rim); const sand = kit.box(3.6, 0.32, 7.6, 0xe8cf8a); sand.position.z = 0.4; g.add(sand);
    const rec = num(part, 'record', 6); const rl = kit.box(3.8, 0.04, 0.1, C.gold); rl.position.set(0, 0.34, -4 + rec); rl.visible = rec < 8.3; g.add(rl); for (let m = 1; m <= 8; m++) { const t = kit.box(0.08, 0.2, 0.08, C.chalk); t.position.set(2.1, 0.3, -4 + m); g.add(t); }
    const mark = kit.cyl(0.3, 0.3, 0.05, C.track, 12); mark.position.set(0, 0.33, 0); mark.visible = false; g.add(mark); g.userData.refs = { mark }; return g; },
  colliders: () => [box(1.6, 0.3, 9, [0, 0, -8.6]), box(4, 0.3, 8, [0, 0, 0.4], { tag: 'soft', tags: ['soft', 'soil', 'sand'] })], create: (part, ctx) => new LongJump(part, ctx) });

export const divingTower = S({ id: 'champ_diving_tower', label: 'Diving Tower', description: 'A white diving tower: climb the ladder at the back to platforms at 3, 5 and 7.5 m, each poking further forward (+Z). Put water below for a dive, or use it as a lookout.', size: [3, 8.4, 5], tags: ['pool', 'dive', 'tower', 'ladder', 'high'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); g.add(f.panel(2, 7.3, 2, 'chalk', 0.06));
    for (const [y, z, len] of [[3, 1.4, 2.8], [5, 1.9, 3.8], [7.5, 2.4, 4.8]]) { const pl = kit.box(2.4, 0.2, len, C.foam); pl.position.set(0, y - 0.2, z - len / 2 + 1); g.add(pl); const st = kit.box(2.42, 0.06, 0.3, C.track); st.position.set(0, y - 0.02, z + 1 - 0.15); g.add(st); }
    for (const sx of [-1, 1]) { const r = kit.cyl(0.04, 0.04, 8, C.silver, 6); r.position.set(sx * 0.4, 0, -1.15); g.add(r); } for (let i = 0; i < 16; i++) { const rung = kit.box(0.8, 0.05, 0.05, C.silver); rung.position.set(0, 0.4 + i * 0.48, -1.15); g.add(rung); }
    const rail = kit.box(2.4, 0.8, 0.08, C.silver); rail.position.set(0, 7.5, -1); g.add(rail); return g; },
  colliders: () => [box(2, 7.3, 2), box(2.4, 0.2, 2.8, [0, 2.8, 1]), box(2.4, 0.2, 3.8, [0, 4.8, 1]), box(2.4, 0.2, 4.8, [0, 7.3, 1]), climbVolume('ladder', 0.9, 7.6, 0.3, [0, 0, -1.2])] });

export const floodlightMast = S({ id: 'champ_floodlight_mast', label: 'Floodlight Mast', description: 'A 14 m stadium floodlight: a lattice mast with a ladder and a bank of glowing lamps at the top (a landmark you can see across the level).', size: [2.6, 15, 1.2], tags: ['light', 'lamp', 'tall', 'landmark'],
  buildMesh(part, kit) { const g = kit.group(); for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const leg = kit.cyl(0.06, 0.09, 13.4, C.silver, 6); leg.position.set(x, 0, z); g.add(leg); }
    for (let i = 0; i < 9; i++) { const b = kit.box(0.7, 0.05, 0.05, C.silver); b.position.set(0, 1 + i * 1.5, 0.3); b.rotation.z = i % 2 ? 0.5 : -0.5; g.add(b); }
    const head = kit.box(2.6, 1.6, 0.4, C.black); head.position.set(0, 13.4, 0.2); g.add(head); for (let i = 0; i < 8; i++) { const l = kit.box(0.5, 0.5, 0.06, 0xfff8d0, { emissive: 0xfff8d0, emissiveIntensity: 1.3 }); l.position.set(-0.9 + (i % 4) * 0.6, 13.6 + Math.floor(i / 4) * 0.7, 0.42); g.add(l); } return g; },
  colliders: () => [box(0.8, 13.4, 0.8), box(2.6, 1.6, 0.4, [0, 13.4, 0.2]), climbVolume('ladder', 0.7, 13.4, 0.3, [0, 0, 0.55])] });

export const pressBox = S({ id: 'champ_press_box', label: 'Press Box', description: 'The commentators\' booth on stilts (floor at 4 m): a stair up the side, a desk with microphones and a flat roof to climb onto for the best view in the house.', size: [6, 7, 4], tags: ['booth', 'commentary', 'stairs', 'roof', 'high'],
  buildMesh(part, kit) { const f = F(kit); const g = kit.group(); for (const [x, z] of [[-2.7, -1.7], [2.7, -1.7], [-2.7, 1.7], [2.7, 1.7]]) { const s = kit.cyl(0.15, 0.15, 4, C.silver, 8); s.position.set(x, 0, z); g.add(s); }
    g.add(at(f.panel(6, 0.3, 4, 'base', 0.05), 0, 4, 0)); g.add(at(kit.box(6, 2.4, 0.2, C.chalk), 0, 4.3, -1.9)); for (const sx of [-1, 1]) g.add(at(kit.box(0.2, 2.4, 4, C.chalk), sx * 2.9, 4.3, 0));
    g.add(at(kit.box(6, 0.9, 0.15, C.navy), 0, 4.3, 1.92)); const glass = kit.box(5.6, 1.4, 0.05, kit.mat(0x9fd8ff, { transparent: true, opacity: 0.35 })); glass.position.set(0, 5.2, 1.92); glass.castShadow = false; g.add(glass);
    g.add(at(kit.box(6.2, 0.3, 4.2, C.track), 0, 6.7, 0)); g.add(at(kit.box(4, 0.8, 0.8, C.woodDark), 0, 4.3, 1.2)); for (const x of [-1.2, 0, 1.2]) { g.add(at(kit.cyl(0.02, 0.02, 0.35, C.black, 6), x, 5.1, 1.3)); g.add(at(kit.sphere(0.07, C.silver), x, 5.4, 1.3)); }
    for (let i = 0; i < 8; i++) g.add(at(kit.box(1.2, 0.1, 0.44, C.silver), 3.7, 0.5 * (i + 1) - 0.1, -1.6 + i * 0.45)); return g; },
  colliders: () => [box(6, 0.3, 4, [0, 4, 0]), box(6, 2.4, 0.2, [0, 4.3, -1.9]), box(0.2, 2.4, 4, [-2.9, 4.3, 0]), box(0.2, 2.4, 4, [2.9, 4.3, 0]), box(6, 0.9, 0.15, [0, 4.3, 1.92]), box(6.2, 0.3, 4.2, [0, 6.7, 0]), box(4, 0.8, 0.8, [0, 4.3, 1.2]),
    ...Array.from({ length: 8 }, (_, i) => box(1.2, 0.5 * (i + 1), 0.45, [3.7, 0, -1.6 + i * 0.45]))] });

export const dugout = S({ id: 'champ_dugout', label: 'Dugout', description: 'The team shelter: a bench under a curved roof with a back wall. Duck in out of the rain of balls, or hop up on the roof ledge.', size: [6, 2.6, 2.2], tags: ['bench', 'shelter', 'cover', 'roof'],
  buildMesh(part, kit) { const g = kit.group(); g.add(at(kit.box(6, 2.4, 0.2, C.navy), 0, 0, -1)); for (const sx of [-1, 1]) g.add(at(kit.box(0.2, 2.4, 2.2, C.navy), sx * 2.9, 0, 0)); g.add(at(kit.roundedBox(6.2, 0.25, 2.4, 0.1, kit.mat(0x9fd8ff, { transparent: true, opacity: 0.55 })), 0, 2.4, 0.1));
    g.add(at(kit.box(5.4, 0.45, 0.6, C.woodDark), 0, 0, -0.6)); for (let i = 0; i < 5; i++) { const t = kit.box(0.4, 0.5, 0.2, FANS[i]); t.position.set(-2 + i, 0.6, -0.8); g.add(t); } const b = kit.cyl(0.18, 0.18, 0.4, C.lime, 10); b.position.set(2.3, 0, 0.5); g.add(b); return g; },
  colliders: () => [box(6, 2.4, 0.2, [0, 0, -1]), box(0.2, 2.4, 2.2, [-2.9, 0, 0]), box(0.2, 2.4, 2.2, [2.9, 0, 0]), box(6.2, 0.25, 2.4, [0, 2.4, 0.1]), box(5.4, 0.45, 0.6, [0, 0, -0.6])] });

export const goalFrame = S({ id: 'champ_goal_frame', label: 'Goal Frame', description: 'A full-size football goal: posts and a crossbar you can balance on, and a real net behind that stops balls (and heroes).', size: [7.6, 2.6, 2.4], tags: ['goal', 'football', 'net', 'beam'],
  buildMesh(part, kit) { const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.cyl(0.1, 0.1, 2.44, C.chalk, 10), sx * 3.66, 0, 0)); const bar = kit.box(7.52, 0.2, 0.2, C.chalk); bar.position.y = 2.34; g.add(bar);
    const back = netGrid(kit, 7.3, 2.3, 0.35); back.position.z = -2; g.add(back); const roof = netGrid(kit, 7.3, 2, 0.35); roof.rotation.x = Math.PI / 2; roof.position.set(0, 2.3, 0); g.add(roof);
    for (const sx of [-1, 1]) { const side = netGrid(kit, 2, 2.3, 0.35); side.rotation.y = Math.PI / 2; side.position.set(sx * 3.65, 0, -1); g.add(side); } g.add(chalkLine(kit, 7.4, 0.02, 0, 0, 0, 0.12)); return g; },
  colliders: () => [box(0.2, 2.44, 0.2, [-3.66, 0, 0]), box(0.2, 2.44, 0.2, [3.66, 0, 0]), box(7.52, 0.2, 0.2, [0, 2.34, 0]), box(7.4, 2.4, 0.1, [0, 0, -2]), box(0.1, 2.4, 2, [-3.66, 0, -1]), box(0.1, 2.4, 2, [3.66, 0, -1])] });

export const LAND2 = [velodromeBank, grandstand, longJumpPit, divingTower, floodlightMast, pressBox, dugout, goalFrame];
void sensor; void pole;

// gulch Wave 4 signature mechanisms: TRAINS AS MOVING LEVELS, rail signals and the freight-tycoon trio.
//   Steam Train (gulch_steam_train)  a locomotive that rolls along any connected gulch rail and pulls a string of cars (prop `cars`,
//        one letter per car: T tender, B boxcar, F flatcar, P passenger coach, S strongbox car). Every car is solid and walkable: the
//        hero (and outlaws, via followPlatform) ride its decks and roofs. Ends of the line: the whole train reverses after a wait.
//        Channels: `run` (empty = always runs; else runs while on), `stop` (brakes to a stand while on). `crew` = comma list of
//        enemy ids placed on the cars at the start (outlaws riding the roofs). Freight cars (B / F) carry cargo crates for the tycoon.
//   Strongbox car: hit the safe 3 times or blast it once: it bursts open (gold bars + nuggets), sets the flag `gulch_heist`, fires
//        ctx.events 'gulchHeist' and turns its channel on (train prop `heist`).
//   Block Signal (gulch_block_signal)  a railway signal showing its channel (red = on = trains with that stop channel halt); with
//        Cycle > 0 it flips its own channel on a timer (a level crossing rhythm); hit it to flip it by hand.
//   Freight tycoon (plain rule counters `cash` / `cargo`; a level whose mode card has scoreVar 'cash' wins through the mode kit, which
//   re-checks the score on every cash change and adopts the three stations through def.modeRole (CONTRACTS3 22)):
//     Ore Mine (gulch_ore_mine)          producer: makes a crate every N s (stock shown on its pallet, max 6). Walk in: crates go to
//                                        your wagon (rule var `cargo`, up to `cargoMax`); a freight car passing by takes them too.
//     Freight Depot (gulch_freight_depot) seller: walk in (or roll a loaded freight car through): every crate pays `price` into `cash`.
//     Company Office (gulch_company_office) upgrade station: press Interact at the counter to buy its upgrade (wagon / mine / price /
//                                        train); the cost grows each level. 'train' turns its channel on (hire a train: Steam
//                                        Train with that run channel).
import { pressHere } from '../../input/pressPrompt.js';
import * as THREE from 'three';
import { box, cyl, sensor, surface } from '../../collision/shapes.js';
import { Mech, num, str, chan, chanColor, spawnPart } from '../../parts/mech_util.js';
import { consumePress, hintOnce } from '../../play/Input.js';
import { C, G, at, cog, barrel, stack, bulb, cylX, cylZ, ballC, wagonWheel, puff, rivetRow, gauge } from './models.js';
import { RailRunner } from './rails.js';

const TAU = Math.PI * 2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const CH = (label, d = '', tip) => ({ type: 'channel', label, default: d, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const sig = (ctx, ch) => !!ch && !!ctx.signals?.get?.(ch);
const setSig = (ctx, ch, on) => { if (ch) try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const vars = (ctx) => ctx.rules?.vars || null;
const vget = (ctx, n, d = 0) => { const V = vars(ctx); if (!V) return d; const v = V.get(n); return Number.isFinite(v) ? v : d; };
const vadd = (ctx, n, d) => { const V = vars(ctx); if (V) V.add(n, d); };
const HUD = { cash: { value: 0, hud: { label: 'Cash', icon: 'coin' } }, cargo: { value: 0, hud: { label: 'Crates', icon: 'items' } } };
// declareTycoon: rule counters for the freight trio (cash has no HUD pill when the mode kit scores on it: it draws its own)
function declareTycoon(ctx) { const V = vars(ctx); if (!V?.declare) return; const modeCash = (ctx.level || ctx.world?.level)?.ext?.mode?.scoreVar === 'cash'; V.declare('cash', modeCash ? { value: 0 } : HUD.cash); V.declare('cargo', HUD.cargo); V.declare('cargoMax', { value: 3 }); V.declare('mineRate', { value: 0 }); V.declare('priceBonus', { value: 0 }); }

// ================================================================== car meshes
const CAR_LEN = { L: 6, T: 4, B: 5.2, F: 5.2, P: 5.6, S: 5.2 };
const GAP = 0.9;
function bogies(kit, g, len) { for (const z of [-len / 2 + 0.9, len / 2 - 0.9]) { for (const sx of [-1, 1]) { const w = wagonWheel(kit, 0.36, 0.08, C.iron, C.brass); w.position.set(sx * 0.62, 0.36, z); g.add(w); } g.add(at(kit.box(1.3, 0.16, 1.2, C.black), 0, 0.45, z)); } }
function crates(kit, g, y, n = 4) { const c = kit.group(); c.name = 'crates'; for (let i = 0; i < n; i++) { const k = kit.roundedBox(0.8, 0.7, 0.8, 0.05, C.woodLight); k.name = 'crate' + i; k.position.set((i % 2 ? 0.45 : -0.45), y, (i < 2 ? -0.8 : 0.8)); k.visible = false; c.add(k); k.add(at(kit.box(0.82, 0.08, 0.82, C.woodDark), 0, 0.35, 0)); } g.add(c); return c; }
function carMesh(kit, kind) {
  const g = kit.group(); const L = CAR_LEN[kind] || 5; bogies(kit, g, L); const F = G(kit);
  if (kind === 'T') { g.add(at(F.panel(2.2, 1.4, L, 'rust', 0.08), 0, 0.55)); for (let i = 0; i < 7; i++) g.add(at(kit.blob(0.45, C.black, undefined, 1.4, 0.5, 1.2), ((i * 37) % 3 - 1) * 0.5, 1.9, -L / 2 + 0.6 + i * 0.45)); g.add(at(barrel(kit, 0.4, 0.8, C.iron, C.brass), 0, 1.95, -L / 2 + 0.5)); }
  else if (kind === 'B') { g.add(at(F.panel(2.4, 2.4, L, 'rust', 0.08), 0, 0.55)); g.add(at(kit.box(2.5, 0.12, L + 0.1, C.rustDark), 0, 2.95)); for (const sx of [-1, 1]) { g.add(at(kit.box(0.05, 1.8, 1.6, C.woodDark), sx * 1.22, 0.8, 0)); g.add(at(kit.box(0.06, 0.08, 1.8, C.iron), sx * 1.24, 2.4, 0)); } g.add(at(kit.box(2.42, 0.4, 0.06, C.cream), 0, 2.2, L / 2 + 0.01)); crates(kit, g, 3.07); }
  else if (kind === 'F' || kind === 'S') { g.add(at(kit.landBlock ? kit.landBlock(2.4, 0.3, L, 'gulch_boardwalk', {}) : kit.box(2.4, 0.3, L, C.woodLight), 0, 0.8)); for (const sx of [-1, 1]) for (let z = -L / 2 + 0.3; z < L / 2; z += 1.15) g.add(at(kit.box(0.08, 0.45, 0.08, C.iron), sx * 1.15, 1.1, z));
    if (kind === 'S') { const safe = kit.group(); safe.name = 'safe'; safe.position.set(0, 1.1, 0); g.add(safe); safe.add(F.panel(1.4, 1.4, 1.4, C.iron, 0.08)); const door = kit.group(); door.name = 'door'; door.position.set(-0.6, 0, 0.71); safe.add(door); door.add(at(kit.box(1.2, 1.2, 0.08, C.steel), 0.6, 0.1, 0)); const dial = gauge(kit, 0.2); dial.g.position.set(0.85, 0.75, 0.06); door.add(dial.g); door.add(at(kit.box(0.08, 0.4, 0.1, C.brass), 0.35, 0.55, 0.06)); const gold = kit.group(); gold.name = 'gold'; for (let i = 0; i < 6; i++) gold.add(at(kit.roundedBox(0.32, 0.14, 0.18, 0.03, C.gold, { emissive: C.gold, emissiveIntensity: 0.3 }), -0.3 + (i % 3) * 0.32, 0.15 + Math.floor(i / 3) * 0.15, 0)); safe.add(gold); }
    else crates(kit, g, 1.1); }
  else if (kind === 'P') { g.add(at(F.panel(2.4, 2.2, L, 0x2f5f4f, 0.1), 0, 0.55)); g.add(at(kit.box(2.6, 0.14, L + 0.3, C.black), 0, 2.75)); for (const sx of [-1, 1]) for (let z = -L / 2 + 0.9; z < L / 2 - 0.5; z += 1.1) g.add(at(kit.box(0.04, 0.6, 0.7, 0xf3d98a, { emissive: 0xffc66e, emissiveIntensity: 0.4 }), sx * 1.21, 1.6, z)); g.add(at(kit.box(2.42, 0.1, L, C.brass), 0, 1.25)); }
  g.add(at(cylZ(kit, 0.12, 0.5, C.iron, 8), 0, 0.75, L / 2 + 0.15)); g.add(at(cylZ(kit, 0.12, 0.5, C.iron, 8), 0, 0.75, -L / 2 - 0.15));
  return g;
}
function carColliders(kind) {
  const L = CAR_LEN[kind] || 5;
  if (kind === 'T') return [box(2.2, 1.65, L, [0, 0.55, 0])];
  if (kind === 'B') return [box(2.5, 2.52, L, [0, 0.55, 0])];
  if (kind === 'P') return [box(2.6, 2.34, L, [0, 0.55, 0])];
  if (kind === 'S') return [box(2.4, 0.5, L, [0, 0.6, 0]), box(1.4, 1.4, 1.4, [0, 1.1, 0])];
  return [box(2.4, 0.5, L, [0, 0.6, 0])];
}
function locoMesh(kit) {
  const g = kit.group(); const F = G(kit); const L = CAR_LEN.L; bogies(kit, g, L);
  for (const z of [-0.6, 0.6]) for (const sx of [-1, 1]) { const w = wagonWheel(kit, 0.6, 0.1, C.red, C.brass); w.position.set(sx * 0.72, 0.6, z); g.add(w); }
  g.add(at(kit.box(2.2, 0.3, L, C.black), 0, 0.7));
  const boiler = cylZ(kit, 0.85, 3.6, C.black, 18); boiler.position.set(0, 1.85, 0.9); g.add(boiler); for (const z of [-0.3, 0.9, 2.1]) g.add(at(cylZ(kit, 0.88, 0.12, C.brass, 18), 0, 1.85, z));
  g.add(at(cylZ(kit, 0.86, 0.1, C.iron, 18), 0, 1.85, 2.72)); g.add(at(bulb(kit, 0.2, 0xfff0b0), 0, 2.2, 2.85)); g.add(at(stack(kit, 0.3, 1.0, C.black, C.brass), 0, 2.6, 2.0)); g.add(at(kit.cyl(0.3, 0.3, 0.5, C.brass, 12), 0, 2.6, 0.9));
  const cab = F.panel(2.4, 2.3, 1.9, 'rust', 0.08); cab.position.set(0, 1.0, -1.9); g.add(cab); g.add(at(kit.box(2.7, 0.14, 2.3, C.black), 0, 3.3, -1.9)); for (const sx of [-1, 1]) g.add(at(kit.box(0.04, 0.7, 0.8, 0xf3d98a), sx * 1.21, 2.3, -1.9));
  const cc = kit.wedge(2.0, 0.6, 0.9, C.red); cc.rotation.y = Math.PI; cc.position.set(0, 0.35, 3.3); g.add(cc); g.add(rivetRow(kit, 2, 1.0, 3.0, 6)); g.add(at(cog(kit, 0.4, 0.12), 0, 1.6, -0.95));
  return g;
}
// A moving locomotive needs only one rolling profile per wheel, never a
// separate moving body for each spoke. The boiler is round along its length.
const chord = x => Math.sqrt(Math.max(0, 1 - x * x));
const wheelPair = (z, x, r, width) => [-x, x].map(side =>
  surface(width, r * 2, r * 2, (_, v) => (1 + chord(v)) / 2, [side, 0, z], {}, (_, v) => (1 - chord(v)) / 2));
const locoColliders = () => [
  box(2.2, 0.3, CAR_LEN.L, [0, 0.7, 0]),
  surface(1.72, 1.72, 3.68, u => (1 + chord(u)) / 2, [0, 0.99, 0.94], {}, u => (1 - chord(u)) / 2),
  box(2.4, 2.3, 1.9, [0, 1, -1.9]), box(2.7, 0.14, 2.3, [0, 3.3, -1.9]),
  cyl(0.32, 1, [0, 2.6, 2]), cyl(0.435, 0.12, [0, 3.6, 2]), cyl(0.3, 0.5, [0, 2.6, 0.9]),
  surface(2, 0.6, 0.9, (_, v) => (1 - v) / 2, [0, 0.35, 3.3]),
  ...[-2.1, 2.1].flatMap(z => [box(1.3, 0.16, 1.2, [0, 0.45, z]), ...wheelPair(z, 0.62, 0.36, 0.1)]),
  ...[-0.6, 0.6].flatMap(z => wheelPair(z, 0.72, 0.6, 0.12)),
];

const LOCO_ID = 'gulch_steam_train', CAR_ID = 'gulch_train_car';
class TrainUnit extends Mech {
  constructor(part, ctx) { super(part, ctx); this.run = new RailRunner(ctx); this.visYaw = this.yaw; this.cargo = 0; this.isTrainCar = true; this.alwaysActive = true; this.kind = str(part, 'kind', 'L'); }
  move(d) { return this.run.rail ? this.run.advance(d) : 'end'; }
  pose() {
    if (!this.run.rail) return; let y = this.run.yaw; let dy = y - this.visYaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
    if (Math.abs(dy) > Math.PI / 2) { y += Math.PI; dy = y - this.visYaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; } this.visYaw += dy;
    this.setPose(_a.copy(this.run.pos).setY(this.run.pos.y - 0.18), this.visYaw);
  }
  showCargo() { const c = this.object3D.getObjectByName('crates'); if (!c) return; c.children.forEach((k, i) => { k.visible = i < this.cargo; }); }
  freight() { return this.kind === 'B' || this.kind === 'F'; }
}
class TrainCar extends TrainUnit {
  constructor(part, ctx) { super(part, ctx); this.hits = 0; this.cracked = false; if(this.kind==='S'){this.spinnable=true; this.spinContactRadius=.7; this.height=2.5;} }
  onHit(hit) {
    if (this.kind !== 'S' || this.cracked || !hit) return false; const p = hit.pos || hit.from?.pos; if (p && p.distanceTo?.(this.world(0, 1.8, 0)) > 2.4 && hit.kind !== 'explosion') return false;
    this.hits += hit.kind === 'explosion' || hit.kind === 'crush' ? 3 : 1; this.sfx('clang', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 1.8, 0.8), { count: 8, color: C.brass });
    if (this.hits >= 3) this.crack(); return true;
  }
  crack() {
    this.cracked = true; this.spinnable=false; const d = this.object3D.getObjectByName('door'); if (d) d.rotation.y = -1.8; this.sfx('coin', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 2, 0), { count: 30, color: C.gold });
    for (let i = 0; i < 5; i++) spawnPart(this.ctx, 'gulch_nugget', this.world(((i % 3) - 1) * 0.5, 2.6, 0.9), 0, {}, _b.set(((i % 3) - 1) * 1.5, 5 + i * 0.4, 2.5));
    spawnPart(this.ctx, 'gulch_gold_bar', this.world(0, 2.2, 0), 0, {});
    try { this.ctx.rules?.flags?.set?.('gulch_heist', true); } catch (e) {} try { this.ctx.events?.emit?.('gulchHeist', { entity: this }); } catch (e) {} setSig(this.ctx, this.heistCh, true);
    try { this.ctx.game?.toast?.('The strongbox bursts open!'); } catch (e) {}
  }
}
class SteamTrain extends TrainUnit {
  constructor(part, ctx) { super(part, ctx); this.kind = 'L'; this.cars = []; this.v = 0; this.wait = 0; this.ready = false; this.rev = false; this.smokeT = 0; this.cruise = num(part, 'speed', 6); }
  setup() {
    this.ready = true; if (!this.run.attach(this.pos, 3)) { try { this.ctx.game?.toast?.('A Steam Train needs rails under it!'); } catch (e) {} return; }
    const f = Math.sin(this.yaw) * this.run.tan.x + Math.cos(this.yaw) * this.run.tan.z; this.run.dir = f >= 0 ? 1 : -1; this.visYaw = this.run.yaw; this.pose();
    const kinds = String(str(this.part, 'cars', 'TBF')).toUpperCase().replace(/[^TBFPS]/g, '').slice(0, 8);
    const crew = String(str(this.part, 'crew', '')).split(/[ ,]+/).filter(Boolean); let back = CAR_LEN.L / 2;
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i], L = CAR_LEN[k]; back += GAP + L / 2;
      const tmp = new RailRunner(this.ctx); tmp.rail = this.run.rail; tmp.s = this.run.s; tmp.dir = -this.run.dir; if (tmp.advance(back) === 'end') break;
      const car = spawnPart(this.ctx, CAR_ID, tmp.pos, tmp.yaw + Math.PI, { kind: k }); back += L / 2; if (!car) continue;
      car.run.rail = tmp.rail; car.run.s = tmp.s; car.run.dir = -tmp.dir; car.run.sample(); car.visYaw = car.run.yaw; car.heistCh = str(this.part, 'heist', ''); car.pose(); this.cars.push(car);
      const who = crew[i]; if (who && who !== '-') { const top = k === 'B' ? 3.2 : k === 'P' ? 3.0 : k === 'T' ? 2.3 : 1.2; spawnPart(this.ctx, who, car.world(0, top + 0.1, k === 'S' ? -1.6 : 0), car.visYaw, {}); }
    }
  }
  units() { return [this, ...this.cars.filter((c) => c && c.alive !== false)]; }
  step(dt, ctx) {
    if (!this.ready) this.setup(); if (!this.run.rail) return;
    const runCh = str(this.part, 'run', ''), stopCh = str(this.part, 'stop', '');
    const go = (!runCh || sig(ctx, runCh)) && !sig(ctx, stopCh); if (this.wait > 0) this.wait -= dt;
    const tgt = go && this.wait <= 0 ? this.cruise : 0; this.v += Math.sign(tgt - this.v) * Math.min(Math.abs(tgt - this.v), (tgt > this.v ? 2.5 : 6) * dt);
    if (this.v > 0.001) {
      const d = this.v * dt; let end = false; for (const u of this.units()) if (u.move(d) === 'end') end = true;
      if (end) { for (const u of this.units()) u.run.dir *= -1; this.rev = !this.rev; this.v = 0; this.wait = num(this.part, 'wait', 2); this.sfx('whistle', { pitch: 0.55, volume: 0.6 }); }
    }
    for (const u of this.units()) u.pose();
    if ((this.smokeT -= dt) <= 0) { this.smokeT = this.v > 1 ? 0.18 : 0.6; this.burst('smoke', this.world(0, 3.7, 2.0), { count: this.v > 1 ? 3 : 1, color: 0xe8e4dc, size: 1.4 }); if (this.v > 1) this.sfx('engine', { pitch: 0.5 + this.v * 0.03, volume: 0.15 }); }
    if (go && this.v < 0.3 && this.wait <= 0 && !this._tooted) { this._tooted = true; this.sfx('whistle', { pitch: 0.5, volume: 0.7 }); } if (this.v > 2) this._tooted = false;
    // the front of the train shoves the hero off the line (unless riding it) and flattens outlaws on the track
    if (this.v > 1.5) {
      const front = this.rev ? this.cars[this.cars.length - 1] || this : this; const fz = (front === this ? CAR_LEN.L : CAR_LEN[front.kind] || 5) / 2 + 0.6; const sgn = front.run.dir === (front === this ? this.run.dir : front.run.dir) ? 1 : 1;
      const fd = _b.set(front.run.tan.x * front.run.dir, 0, front.run.tan.z * front.run.dir).normalize(); const c = _a.copy(front.pos).addScaledVector(fd, fz * sgn); c.y += 0.8;
      const p = this.player; const riding = p && p.groundCollider && this.units().includes(p.groundCollider.owner);
      if (p && !riding && !p.dead && p.pos.distanceTo(c) < 1.4) { try { p.hurt?.(1, { from: c.clone().addScaledVector(fd, -2), knockback: 12 }); } catch (e) {} }
      for (const e of ctx.world?.entitiesInRadius?.(c, 1.4, (x) => x.isActor && x.isEnemy && !x.dead && !x.dying && !x.isBoss) || []) { try { e.onHit?.({ kind: 'crush', damage: 3, knock: 10, from: this, dir: fd.clone(), pos: e.pos.clone() }, ctx); } catch (err) {} }
    }
  }
}
const trainProps = {
  cars: T('Cars', 'TBF', 'One letter per car behind the engine: T tender, B boxcar, F flatcar, P passenger coach, S strongbox car (max 8)'),
  speed: N('Speed (m/s)', 6, 1, 20, 0.5, 'Cruising speed'), wait: N('Wait at line ends (s)', 2, 0, 30, 0.5, 'Pause before reversing at a buffer or the end of the rails'),
  run: CH('Runs while channel', '', 'Empty = always runs; else it only moves while this channel is on'), stop: CH('Stops while channel', '', 'Brakes to a stand while this channel is on (Block Signals, levers)'),
  crew: T('Crew (enemy ids)', '', 'Comma list of enemies placed on the cars in order at the start (- = none), e.g. gulch_clank_deputy, -, gulch_lasso_lad'),
  heist: CH('Strongbox channel', '', 'Turned on when a strongbox car is cracked'),
};
export const steamTrain = {
  id: LOCO_ID, category: 'contraptions', label: 'Steam Train', franchise: 'gulch', tier: 1, scaleMode: 'none', size: [2.6, 3.8, 6.6], tags: ['train', 'rail', 'locomotive', 'moving level', 'ride', 'signature', 'western'], linkGroup: 'switch',
  description: 'A steam locomotive that pulls a string of cars along connected gulch rails (switches, curves, trestles). Every car is a solid, walkable moving level: ride the decks and roofs, fight outlaws on top, crack the strongbox car. Reverses at the end of the line. Set it on a rail facing the way it should go.',
  props: trainProps, buildMesh: (part, kit) => locoMesh(kit), colliders: locoColliders, create: (part, ctx) => new SteamTrain(part, ctx),
};
export const trainCar = {
  id: CAR_ID, category: 'contraptions', label: 'Train Car', franchise: 'gulch', hidden: true, tier: 1, scaleMode: 'none', size: [2.6, 3, 5.4], tags: ['train', 'rail', 'car'],
  description: 'One car of a Steam Train (spawned by the engine).', props: { kind: S('Kind', ['T', 'B', 'F', 'P', 'S'], 'F') },
  buildMesh: (part, kit) => carMesh(kit, str(part, 'kind', 'F')), colliders: (part) => carColliders(str(part, 'kind', 'F')), create: (part, ctx) => new TrainCar(part, ctx),
};

// ================================================================== Block Signal
class BlockSignal extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part, 'channel', 'S'); this.cd = 0; }
  onHit() { if (this.cd > 0) return true; this.cd = 0.4; setSig(this.ctx, this.ch, !sig(this.ctx, this.ch)); this.sfx('switch'); return true; }
  step(dt, ctx) {
    this.cd -= dt; const cyc = num(this.part, 'cycle', 0);
    if (cyc > 0) { const red = num(this.part, 'red', 0.4); const t = (((ctx.time ?? this.t) / cyc + num(this.part, 'phase', 0)) % 1 + 1) % 1; const want = t < red; if (want !== sig(ctx, this.ch)) { setSig(ctx, this.ch, want); if (want) this.sfx('blip', { pitch: 0.7 }); } }
    const on = sig(ctx, this.ch); const r = this.refs; if (r.red) r.red.visible = on; if (r.green) r.green.visible = !on; if (r.arm) r.arm.rotation.z += ((on ? 0 : 0.8) - r.arm.rotation.z) * Math.min(1, dt * 8);
  }
}
export const blockSignal = {
  id: 'gulch_block_signal', category: 'contraptions', label: 'Block Signal', franchise: 'gulch', tier: 1, scaleMode: 'none', size: [1, 4.2, 1], tags: ['signal', 'rail', 'train', 'timer', 'channel', 'signature'], linkGroup: 'switch',
  description: 'A railway signal mast. Red (channel on) halts every Steam Train whose Stop channel matches; green lets them roll. Give it a Cycle and it flips itself like a level crossing; hit it to flip it by hand.',
  props: { channel: CH('Channel', 'S', 'On = red (stop)'), cycle: N('Cycle (s)', 0, 0, 120, 0.5, '0 = only levers / hits flip it; else one red + green cycle every N seconds'), red: N('Red share', 0.4, 0.05, 0.95, 0.05, 'Fraction of the cycle it shows red'), phase: N('Phase', 0, 0, 1, 0.05, 'Offset in the cycle') },
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.cyl(0.1, 0.13, 4, C.iron, 8)); g.add(at(kit.roundedBox(0.7, 0.25, 0.7, 0.05, C.black), 0, 0, 0)); const head = kit.roundedBox(0.6, 1.2, 0.4, 0.1, C.black); head.position.set(0, 2.9, 0.1); g.add(head);
    const red = bulb(kit, 0.17, 0xff3b2e); red.position.set(0, 3.7, 0.32); red.name = 'red'; g.add(red); const green = bulb(kit, 0.17, 0x3ddc84); green.position.set(0, 3.2, 0.32); green.name = 'green'; g.add(green);
    const arm = kit.group(); arm.position.set(0.3, 3.9, 0.1); const a = kit.box(1.4, 0.18, 0.06, C.red); a.geometry.translate(0.7, 0, 0); arm.add(a); arm.add(at(kit.box(0.2, 0.2, 0.07, C.cream), 1.1, 0, 0)); g.add(arm);
    g.add(at(kit.box(0.08, 0.3, 0.42, chanColor(chan(part, 'channel', 'S'))), 0.32, 2.4, 0.1)); g.userData.refs = { red, green, arm }; return g; },
  colliders: () => [box(0.4, 4, 0.4)], create: (part, ctx) => new BlockSignal(part, ctx),
};

// ================================================================== freight tycoon
const crateRow = (kit, n, y = 0.35) => { const g = kit.group(); g.name = 'stock'; for (let i = 0; i < n; i++) { const k = kit.roundedBox(0.7, 0.6, 0.7, 0.05, C.woodLight); k.position.set(-0.8 + (i % 3) * 0.8, y + Math.floor(i / 3) * 0.62, 1.2); k.visible = false; g.add(k); } return g; };
const inZone = (e, p, hx, hz) => { const l = e.playerLocal?.() || null; if (!l) return false; return Math.abs(l.x) < hx && l.z > hz[0] && l.z < hz[1] && Math.abs(l.y) < 2; };
const carsNear = (ctx, pos, r) => { try { return ctx.world?.entitiesInRadius?.(pos, r, (e) => e?.isTrainCar && e.freight?.()) || []; } catch (e) { return []; } };
class OreMine extends Mech {
  constructor(part, ctx) { super(part, ctx); this.stock = num(part, 'start', 1); this.t0 = 0; this.cd = 0; declareTycoon(ctx); }
  step(dt, ctx) {
    const every = Math.max(0.5, num(this.part, 'every', 4) / (1 + 0.35 * vget(ctx, 'mineRate'))); this.t0 += dt;
    if (this.t0 >= every) { this.t0 = 0; if (this.stock < 6) { this.stock++; this.mined = (this.mined || 0) + 1; this.burst('dust', this.world(0, 1, 1.2), { count: 4 }); } }
    this.cd -= dt; if (this.cd <= 0 && this.stock > 0) {
      if (inZone(this, null, 1.8, [0.4, 3.2])) { const room = Math.max(0, vget(ctx, 'cargoMax', 3) - vget(ctx, 'cargo')); const n = Math.min(room, this.stock); if (n > 0) { this.stock -= n; vadd(ctx, 'cargo', n); this.sfx('pickup', { pitch: 0.8 }); this.cd = 0.3; } else if (!this._full) { this._full = true; hintOnce(ctx, 'gulch_wagon_full', 'Your wagon is full: sell the crates at a Freight Depot'); } }
      for (const car of carsNear(ctx, this.world(0, 0, 2.6), 4)) { if (this.stock <= 0) break; const n = Math.min(4 - car.cargo, this.stock); if (n > 0) { car.cargo += n; this.stock -= n; car.showCargo(); this.sfx('pickup', { pitch: 0.6 }); this.cd = 0.6; } }
    }
    const st = this.refs.stock; if (st) st.children.forEach((k, i) => { k.visible = i < this.stock; }); if (this.refs.wheel) this.refs.wheel.rotation.z += dt * (0.6 + 0.2 * vget(ctx, 'mineRate'));
  }
  // mode kit adoption (def.modeRole, CONTRACTS3 22): the wagon counter is the product; results row
  modeProduct() { return { name: 'cargo', value: 25 }; }
  modeStat() { return this.mined ? ['Ore mined', this.mined + ' crates'] : null; }
}
export const oreMine = {
  id: 'gulch_ore_mine', category: 'contraptions', label: 'Ore Mine', franchise: 'gulch', tier: 1, scaleMode: 'none', modeRole: 'producer', size: [4, 5, 4], tags: ['tycoon', 'producer', 'mine', 'ore', 'cargo', 'delivery', 'signature'],
  description: 'Producer: the head-frame wheel turns and a crate of ore lands on the pallet every few seconds (6 at most). Walk onto the pallet to load crates into your wagon (rule counter cargo, up to cargoMax); freight cars of a Steam Train passing in front load up by themselves.',
  props: { every: N('Crate every (s)', 4, 0.5, 60, 0.5, 'Production time (faster with Mine upgrades)'), start: N('Starting crates', 1, 0, 6, 1) },
  buildMesh(part, kit) { const g = kit.group(); for (const sx of [-1, 1]) { const l = kit.box(0.25, 4.6, 0.25, C.woodDark); l.position.set(sx * 1.2, 0, -0.8); l.rotation.z = sx * -0.12; g.add(l); }
    g.add(at(kit.box(2.8, 0.25, 0.3, C.wood), 0, 4.3, -0.8)); const wheel = kit.group(); wheel.position.set(0, 4.6, -0.8); wheel.add(cylZ(kit, 0.06, 0.4, C.iron, 6)); const ww = wagonWheel(kit, 0.8, 0.1, C.iron, C.brass); ww.rotation.y = Math.PI / 2; wheel.add(ww); g.add(wheel);
    const mouth = kit.roundedBox(3, 2.4, 1.2, 0.1, C.rustDark); mouth.position.z = -1.6; g.add(mouth); g.add(at(kit.box(1.6, 1.8, 0.05, C.black), 0, 0, -0.99)); g.add(at(kit.box(1.9, 0.3, 0.2, C.woodDark), 0, 1.8, -0.95));
    g.add(at(kit.box(3, 0.2, 2.6, C.woodLight), 0, 0, 1.6)); g.add(crateRow(kit, 6, 0.2)); g.add(at(bulb(kit, 0.14), 1.2, 2.2, -0.9)); g.userData.refs = { stock: g.getObjectByName('stock'), wheel }; g.userData.fitSolids = 'replace'; return g; },
  colliders: () => [box(3, 2.4, 1.2, [0, 0, -1.6]), box(3, 0.2, 2.6, [0, 0, 1.6])], create: (part, ctx) => new OreMine(part, ctx),
};
class FreightDepot extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.flash = 0; declareTycoon(ctx); }
  pay(n) { const ctx = this.ctx; const each = Math.round(num(this.part, 'price', 25) * (1 + 0.25 * vget(ctx, 'priceBonus'))); vadd(ctx, 'cash', n * each); this.sold = (this.sold || 0) + n; this.sfx('coin', { pitch: 1.1 }); this.burst('sparkle', this.world(0, 2.5, 0), { count: 10 + n * 3, color: C.gold }); this.flash = 0.6; try { ctx.events?.emit?.('gulchSale', { entity: this, crates: n, cash: n * each }); } catch (e) {} }
  step(dt, ctx) {
    this.cd -= dt; this.flash = Math.max(0, this.flash - dt); if (this.refs.flag) this.refs.flag.rotation.y = Math.sin(this.t * 3) * 0.2 + (this.flash > 0 ? Math.sin(this.t * 30) * 0.3 : 0);
    if (this.cd > 0) return;
    const n = vget(ctx, 'cargo'); if (n > 0 && inZone(this, null, 2.6, [-1.5, 2.5])) { vars(ctx)?.set?.('cargo', 0); this.pay(n); this.cd = 0.5; }
    for (const car of carsNear(ctx, this.world(0, 0, 2.6), 4)) if (car.cargo > 0) { const k = car.cargo; car.cargo = 0; car.showCargo(); this.pay(k); this.cd = 0.5; }
  }
  modeStat() { return this.sold ? ['Crates sold', String(this.sold)] : null; }
}
export const freightDepot = {
  id: 'gulch_freight_depot', category: 'contraptions', label: 'Freight Depot', franchise: 'gulch', tier: 1, scaleMode: 'none', modeRole: 'seller', size: [6, 4.5, 4], tags: ['tycoon', 'seller', 'depot', 'cargo', 'delivery', 'cash', 'signature'],
  description: 'Seller: step onto the loading dock (or roll a loaded freight car past its front) and every crate pays its Price into the rule counter cash (Price upgrades pay more). Fires the gulchSale event.',
  props: { price: N('Price per crate', 25, 1, 1000, 1) },
  buildMesh(part, kit) { const g = kit.group(); g.add(at(kit.box(6, 0.8, 3.5, C.woodLight), 0, 0, 0)); g.add(rivetRow(kit, 5.6, 0.7, 1.76, 8));
    const shed = kit.roundedBox(4, 2.6, 1.6, 0.08, C.rust); shed.position.set(0, 0.8, -0.9); g.add(shed); g.add(at(kit.box(4.4, 0.15, 2, C.black), 0, 3.4, -0.9)); g.add(at(kit.box(3, 0.6, 0.06, C.cream), 0, 2.5, -0.08)); g.add(at(kit.box(2.6, 0.1, 0.07, C.rust), 0, 2.5, -0.04));
    const flag = kit.group(); flag.position.set(2.6, 0.8, 1.2); flag.add(kit.cyl(0.05, 0.05, 3, C.iron, 6)); flag.add(at(kit.box(0.04, 0.6, 0.9, C.gold), 0, 2.6, 0.45)); g.add(flag);
    g.add(at(kit.box(0.4, 1.1, 0.3, C.iron), -2.6, 0.8, 1.3)); g.add(at(gauge(kit, 0.2).g, -2.6, 1.6, 1.46)); g.userData.refs = { flag }; return g; },
  colliders: () => [box(6, 0.8, 3.5), box(4, 2.6, 1.6, [0, 0.8, -0.9])], create: (part, ctx) => new FreightDepot(part, ctx),
};
const UPG = { wagon: ['Bigger Wagon', 'cargoMax', 2], mine: ['Faster Mines', 'mineRate', 1], price: ['Better Prices', 'priceBonus', 1], train: ['Hire a Train', null, 0] };
class CompanyOffice extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kind = str(part, 'upgrade', 'wagon', Object.keys(UPG)); this.cd = 0; declareTycoon(ctx); }
  cost() { return Math.round(num(this.part, 'cost', 60) * Math.pow(num(this.part, 'grow', 2), vget(this.ctx, 'upg_' + this.kind))); }
  step(dt, ctx) {
    this.cd -= dt; const lvl = vget(ctx, 'upg_' + this.kind), max = num(this.part, 'max', this.kind === 'train' ? 1 : 3), done = lvl >= max;
    if (this.refs.bell) this.refs.bell.rotation.z = Math.sin(this.t * 20) * Math.max(0, this.cd) * 0.5;
    const p = this.player; if (!p || done) return; const l = this.playerLocal(); const nr = l && Math.abs(l.x) < 1.6 && l.z > 0 && l.z < 2.6 && Math.abs(l.y) < 2;
    if (!nr) return; const [lab] = UPG[this.kind]; hintOnce(ctx, 'gulch_office_' + this.kind, `${lab}: ${this.cost()} cash`); pressHere(ctx, this, 'Buy', 2.6);
    if (this.cd <= 0 && consumePress(ctx.input)) {
      this.cd = 0.5; const c = this.cost(); if (vget(ctx, 'cash') < c) { this.sfx('error'); try { ctx.game?.toast?.(`${lab} costs ${c} cash`); } catch (e) {} return; }
      vadd(ctx, 'cash', -c); this.bought = (this.bought || 0) + 1; vars(ctx)?.set?.('upg_' + this.kind, lvl + 1); const [, v, d] = UPG[this.kind]; if (v) vadd(ctx, v, d); if (this.kind === 'train') setSig(ctx, chan(this.part, 'channel', 'T'), true);
      this.sfx('powerup'); this.burst('confetti', this.world(0, 2.4, 0.8), { count: 20 }); try { ctx.game?.toast?.(`${lab}! (level ${lvl + 1})`); ctx.events?.emit?.('gulchUpgrade', { kind: this.kind, level: lvl + 1 }); } catch (e) {}
    }
  }
  modeStat() { return this.bought ? [UPG[this.kind][0], 'level ' + vget(this.ctx, 'upg_' + this.kind)] : null; }
}
export const companyOffice = {
  id: 'gulch_company_office', category: 'contraptions', label: 'Company Office', franchise: 'gulch', tier: 1, scaleMode: 'none', modeRole: 'upgrade', size: [3, 3.6, 3], tags: ['tycoon', 'upgrade', 'shop', 'office', 'cash', 'signature'],
  description: 'Upgrade station: press Interact at the counter to buy its upgrade with cash. Bigger Wagon (+2 crates carried), Faster Mines, Better Prices (+25 %), or Hire a Train (turns its channel on: give a Steam Train that Run channel). Each level costs more.',
  props: { upgrade: S('Upgrade', Object.keys(UPG), 'wagon', 'What this counter sells'), cost: N('First cost', 60, 1, 100000, 1), grow: N('Cost growth', 2, 1, 5, 0.1, 'Each level costs this many times the last'), max: N('Max level', 3, 1, 10, 1), channel: CH('Train channel', 'T', 'Hire a Train turns this channel on') },
  buildMesh(part, kit) { const g = kit.group(); const k = str(part, 'upgrade', 'wagon'); const col = { wagon: C.woodLight, mine: C.rust, price: C.gold, train: C.teal }[k] || C.woodLight;
    g.add(at(kit.roundedBox(2.6, 2.6, 1.6, 0.08, C.wood), 0, 0, -0.6)); g.add(at(kit.box(3, 0.14, 2.2, col), 0, 2.9, -0.4)); g.add(at(kit.box(2.6, 1.1, 0.5, C.woodLight), 0, 0, 0.45)); g.add(at(kit.box(2.7, 0.08, 0.6, C.brass), 0, 1.1, 0.45));
    g.add(at(kit.box(2, 0.5, 0.06, C.cream), 0, 2.3, 0.21)); g.add(at(kit.box(1.8, 0.1, 0.07, col), 0, 2.3, 0.25)); const bell = kit.group(); bell.position.set(0.8, 1.18, 0.45); bell.add(kit.cone(0.15, 0.2, C.brass, 10)); bell.add(at(ballC(kit, 0.04, C.black), 0, 0.22, 0)); g.add(bell);
    const icon = k === 'train' ? stack(kit, 0.15, 0.5) : k === 'mine' ? cog(kit, 0.25, 0.08) : k === 'price' ? kit.roundedBox(0.4, 0.2, 0.25, 0.04, C.gold) : barrel(kit, 0.2, 0.45); icon.position.set(-0.7, 1.18, 0.45); g.add(icon);
    g.userData.refs = { bell }; g.userData.fitSolids = 'replace'; return g; },
  colliders: () => [box(2.6, 2.6, 1.6, [0, 0, -0.6]), box(2.6, 1.1, 0.5, [0, 0, 0.45])], create: (part, ctx) => new CompanyOffice(part, ctx),
};

// ================================================================== Water Crane: refills a stopped train's boiler (speed boost) / sprays the hero
class WaterCrane extends Mech {
  step(dt, ctx) { this.cd = (this.cd || 0) - dt; const arm = this.refs.arm; const near = carsNear(ctx, this.world(0, 0, 2), 3).length > 0 || (ctx.world?.entitiesInRadius?.(this.world(0, 0, 2), 3.5, (e) => e instanceof SteamTrain) || []).length > 0; if (arm) arm.rotation.y += ((near ? 0 : -1.2) - arm.rotation.y) * Math.min(1, dt * 3);
    if (near && this.cd <= 0) { this.cd = 0.2; this.burst('splash', this.world(0, 2.5, 2.2), { count: 3 }); for (const t of ctx.world?.entitiesInRadius?.(this.world(0, 0, 2), 4, (e) => e instanceof SteamTrain) || []) t.cruise = Math.min(14, num(t.part, 'speed', 6) * 1.5); } }
}
export const waterCrane = {
  id: 'gulch_water_crane', category: 'contraptions', label: 'Water Crane', franchise: 'gulch', tier: 1, scaleMode: 'none', size: [1.2, 4, 3], tags: ['rail', 'train', 'water', 'boost', 'signature'],
  description: 'A trackside water crane. When a Steam Train passes its front, the arm swings over and tops up the boiler: that train runs 50 % faster from then on.',
  buildMesh(part, kit) { const g = kit.group(); g.add(kit.cyl(0.25, 0.3, 3.2, C.iron, 10)); g.add(at(kit.cyl(0.4, 0.4, 0.2, C.brass, 12), 0, 3.0, 0)); const arm = kit.group(); arm.position.y = 3.1; const pipe = cylZ(kit, 0.16, 2.6, C.iron, 8); pipe.position.z = 1.3; arm.add(pipe); arm.add(at(kit.cyl(0.18, 0.12, 0.8, C.leather, 8), 0, -0.8, 2.5)); g.add(arm); g.userData.refs = { arm }; return g; },
  colliders: () => [box(0.6, 3.2, 0.6)], create: (part, ctx) => new WaterCrane(part, ctx),
};

export const TRAIN_DEFS = [steamTrain, trainCar, blockSignal, oreMine, freightDepot, companyOffice, waterCrane];

// ================================================================== rail laying helper for levels (a turtle over gulch rail pieces)
// railTurtle(add, {x, y, z, yaw}) -> {straight(L), curve(dir 'left'|'right', R), pos()}; add(type, pos, {yaw (deg), props})
export function railTurtle(add, start) {
  let x = start.x, z = start.z, h = ((start.yaw || 0) * Math.PI) / 180; const y = start.y;
  const rot = (lx, lz) => [lx * Math.cos(h) + lz * Math.sin(h), -lx * Math.sin(h) + lz * Math.cos(h)];
  const deg = (r) => Math.round(((r * 180) / Math.PI) * 1000) / 1000, r3 = (v) => Math.round(v * 1000) / 1000;
  return {
    straight(L, type = 'gulch_rail_straight', props = {}) { const [dx, dz] = rot(0, L / 2); add(type, [r3(x + dx), y, r3(z + dz)], { yaw: deg(h), props: { length: L, ...props } }); const [ex, ez] = rot(0, L); x += ex; z += ez; return this; },
    curve(dir = 'left', R = 8) { const sx = dir === 'left' ? 1 : -1; const [cx, cz] = rot(sx * R / 2, R / 2); add('gulch_rail_curve', [r3(x + cx), y, r3(z + cz)], { yaw: deg(h), props: { radius: R, turn: dir } }); const [ex, ez] = rot(sx * R, R); x += ex; z += ez; h = Math.atan2(...rot(sx, 0)); return this; },
    pos() { return { x, y, z, yaw: deg(h) }; },
  };
}

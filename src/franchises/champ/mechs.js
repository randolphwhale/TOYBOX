// champ mechanisms: pitching machine, ball dispenser, trampoline wall, treadmill, starting gate + finish arch, checkpoint ring,
// golf tee, ski-jump, mini-golf windmill / loop / volcano, foosball rod, starting pistol, ball cannon, hurdle, trampoline.
import * as THREE from 'three';
import { Mech, num, bool, str, chan, sfx, burst, toast, shake, getPlayer, spawnPart, despawn, toLocal, chanColor } from '../../parts/mech_util.js';
import { box, cyl, ramp, sensor, quarterPipe, surface } from '../../collision/shapes.js';
import { C, F, pole, ballMesh, netGrid, chalkLine } from './models.js';
import { hype, hypeTick, hypeScore } from './hype.js';
import { champScore } from './goals.js';
import { rewindTable } from '../../play/rewindOrder.js';

const _l = new THREE.Vector3(), _v = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const BALLS = ['champ_soccer_ball', 'champ_basketball', 'champ_football', 'champ_baseball', 'champ_tennis_ball', 'champ_bowling_ball', 'champ_golf_ball', 'champ_volleyball', 'champ_beach_ball', 'champ_dodgeball', 'champ_kickball', 'champ_hockey_puck', 'champ_frisbee', 'champ_rugby_ball', 'champ_cricket_ball', 'champ_medicine_ball', 'champ_shuttlecock', 'champ_curling_stone'];
const M = (o) => ({ franchise: 'champ', category: 'contraptions', scaleMode: 'none', tier: 0, ...o, tags: ['sports', 'mechanism', ...(o.tags || [])] });
// spawned-ball bookkeeping: keep at most `max` alive, despawn the oldest
function keepMax(list, max, ctx) { for (let i = list.length - 1; i >= 0; i--) if (!list[i] || list[i].alive === false) list.splice(i, 1); while (list.length > max) despawn(ctx, list.shift()); }

// ------------------------------------------------------------------ pitching machine: lobs real balls toward +Z
class Pitcher extends Mech {
  constructor(part, ctx) { super(part, ctx); this.every = Math.max(0.6, num(part, 'interval', 3)); this.cd = 1; this.speed = num(part, 'speed', 16); this.type = str(part, 'ball', 'champ_baseball'); this.balls = []; this.ch = str(part, 'channel', ''); this.max = Math.max(1, num(part, 'max', 4) | 0); }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const w = this.refs.wheels; if (w) for (const x of w) x.rotation.x += dt * 20;
    if (this.ch && !ctx.signals?.get?.(this.ch)) return;
    if (this.pl) this.pl.rotation.x = -Math.min(1, Math.max(0, (this.cd) / 0.4)) * 0.0;
    if ((this.cd -= dt) > 0) return; this.cd = this.every;
    const p = this.world(0, 1.25, 0.9); const sp = this.speed;
    const e = spawnPart(ctx, this.type, { x: p.x, y: p.y - 0.15, z: p.z }, this.yaw, {}, { x: Math.sin(this.yaw) * sp, y: 2.5, z: Math.cos(this.yaw) * sp });
    if (e) { if (e.body) { e.body.vel.set(Math.sin(this.yaw) * sp, 2.5, Math.cos(this.yaw) * sp); e.body.grounded = false; } this.balls.push(e); keepMax(this.balls, this.max, ctx); }
    sfx(ctx, 'cannon', p, { volume: 0.4, pitch: 1.6 }); burst(ctx, 'smoke', p, { count: 3 });
  }
}
export const pitcher = M({ id: 'champ_pitching_machine', label: 'Pitching Machine', description: 'Fires real balls toward +Z every few seconds: swing a bat at them!',
  size: [1.2, 1.6, 1.6], props: { ball: { type: 'parttype', category: 'sports', label: 'Ball', default: 'champ_baseball' }, interval: { type: 'number', label: 'Pitch every (s)', default: 3, min: 0.6, max: 10, step: 0.2 }, speed: { type: 'number', label: 'Pitch speed', default: 16, min: 4, max: 40, step: 1 }, max: { type: 'number', label: 'Max balls out', default: 4, min: 1, max: 12, step: 1 }, channel: { type: 'text', label: 'Only pitch while channel is on (blank = always)', default: '' } }, tags: ['baseball', 'batting', 'launcher'],
  buildMesh: (part, kit) => {
    const f = F(kit); const g = kit.group();
    for (const [x, z] of [[-0.45, -0.5], [0.45, -0.5], [0, 0.5]]) { const l = kit.cyl(0.04, 0.05, 0.9, C.silver, 6); l.position.set(x, 0, z); g.add(l); }
    const body = f.panel(1, 0.6, 1.2, 'foam', 0.12); body.position.y = 0.85; g.add(body);
    const wheels = []; for (const sx of [-1, 1]) { const wh = kit.cyl(0.28, 0.28, 0.12, C.rubber, 16); wh.geometry.translate(0, -0.06, 0); wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.22, 1.25, 0.6); g.add(wh); wheels.push(wh); }
    const chute = kit.cyl(0.14, 0.18, 0.5, C.gold, 10); chute.position.set(0, 1.45, -0.3); g.add(chute);
    const hop = kit.cyl(0.32, 0.16, 0.4, C.chalk, 12); hop.position.set(0, 1.9, -0.3); g.add(hop);
    for (let i = 0; i < 3; i++) { const b = kit.sphere(0.1, C.chalk); b.position.set(-0.12 + i * 0.12, 2.22, -0.3); g.add(b); }
    const lamp = kit.sphere(0.07, C.lime, { emissive: C.lime }); lamp.position.set(0.35, 1.47, 0.5); g.add(lamp);
    g.userData.refs = { wheels }; return g;
  },
  colliders: () => [box(1, 1.45, 1.2, [0, 0, -0.05])], create: (part, ctx) => new Pitcher(part, ctx) });

// ------------------------------------------------------------------ ball dispenser: walk up to it to get a ball
class Dispenser extends Mech {
  constructor(part, ctx) { super(part, ctx); this.type = str(part, 'ball', 'champ_soccer_ball'); this.cd = 0; this.balls = []; this.max = Math.max(1, num(part, 'max', 3) | 0); }
  step(dt, ctx) {
    hypeTick(ctx, dt); if (this.cd > 0) this.cd -= dt;
    const d = this.refs.drum; if (d) d.rotation.y += dt * (this.cd > 0 ? 8 : 0.6);
    if (this.cd > 0) return;
    const l = this.playerLocal(); if (!l || Math.abs(l.x) > 1.1 || l.z < 0.4 || l.z > 2.2 || Math.abs(l.y) > 1.5) return;
    keepMax(this.balls, this.max - 1, ctx); this.cd = 2;
    let type = this.type; if (type === 'random') type = BALLS[(Math.random() * BALLS.length) | 0];
    const p = this.world(0, 1.0, 0.75); const e = spawnPart(ctx, type, p, this.yaw, {}, { x: Math.sin(this.yaw) * 2, y: 3, z: Math.cos(this.yaw) * 2 });
    if (e) { if (e.body) e.body.vel.set(Math.sin(this.yaw) * 2, 3, Math.cos(this.yaw) * 2); this.balls.push(e); }
    sfx(ctx, 'pickup', p); burst(ctx, 'sparkle', p, { count: 8, color: C.gold });
  }
}
export const dispenser = M({ id: 'champ_ball_dispenser', label: 'Ball Dispenser', description: 'Gumball-style ball machine: step in front of it (+Z) to pop out a ball. Prop ball (any ball id, or "random").',
  size: [1.4, 2.4, 1.4], props: { ball: { type: 'parttype', category: 'sports', label: 'Ball', default: 'champ_soccer_ball' }, max: { type: 'number', label: 'Max balls out', default: 3, min: 1, max: 12, step: 1 } }, tags: ['balls', 'spawner', 'vending'],
  buildMesh: (part, kit) => {
    const f = F(kit); const g = kit.group(); g.add(f.panel(1.2, 1.0, 1.2, 'track', 0.12));
    const tray = kit.box(0.6, 0.1, 0.4, C.silver); tray.position.set(0, 0.5, 0.7); g.add(tray);
    const dome = kit.sphere(0.6, 0xbfe8ff, { transparent: true, opacity: 0.4 }); dome.position.y = 1.0; dome.castShadow = false; g.add(dome);
    const drum = kit.group(); const types = ['soccer', 'basket', 'tennis', 'beach', 'dodge', 'volley', 'baseball']; for (let i = 0; i < 7; i++) { const b = ballMesh(kit, types[i], 0.16); const a = i * 0.9; b.position.set(Math.cos(a) * 0.3, 1.05 + (i % 3) * 0.2, Math.sin(a) * 0.3); drum.add(b); } g.add(drum);
    const cap = kit.cyl(0.25, 0.3, 0.2, C.gold, 14); cap.position.y = 2.1; g.add(cap);
    const knob = kit.cyl(0.15, 0.15, 0.08, C.chalk, 12); knob.rotation.x = Math.PI / 2; knob.position.set(0, 0.75, 0.62); g.add(knob);
    g.userData.refs = { drum }; return g;
  },
  colliders: () => [box(1.2, 1.0, 1.2), cyl(0.6, 1.3, [0, 1.0, 0])], create: (part, ctx) => new Dispenser(part, ctx) });

// ------------------------------------------------------------------ trampoline wall (side bounce) & floor trampoline
class TrampWall extends Mech {
  onContact(player, c, ctx) {
    if (c?.kind !== 'side' || (this.cd || 0) > this.t) return; this.cd = this.t + 0.25;
    const n = c.normal; const nx = n ? -n.x : Math.sin(this.yaw), nz = n ? -n.z : Math.cos(this.yaw);
    const l = Math.hypot(nx, nz) || 1; const k = 14;
    safe(() => player.addExternalVelocity?.(_v.set((nx / l) * k * 6, 0, (nz / l) * k * 6))); safe(() => player.bounce?.(11));
    sfx(ctx, 'bounce', player.pos); this.wob = 1; hype(ctx, 2, 'Rebound');
  }
  step(dt, ctx) { hypeTick(ctx, dt); this.wob = Math.max(0, (this.wob || 0) - dt * 3); const m = this.refs.pad; if (m) m.scale.z = 1 - Math.sin(this.wob * 20) * 0.3 * this.wob; }
}
export const trampWall = M({ id: 'champ_trampoline_wall', label: 'Trampoline Wall', description: 'Springy vertical pad: run into it to get flung back and up.', size: [3, 3, 0.5], scaleMode: 'xyz', tags: ['bounce', 'wall', 'spring'],
  buildMesh: (part, kit) => { const f = F(kit); const g = kit.group(); const fr = f.panel(3, 3, 0.3, 'foam', 0.1); fr.position.z = -0.1; g.add(fr); const pad = kit.group(kit.roundedBox(2.5, 2.5, 0.12, 0.06, 0x1f2330)); pad.position.set(0, 0.25, 0.08); g.add(pad); for (let i = 0; i < 8; i++) { const s = kit.cyl(0.03, 0.03, 0.12, C.silver, 6); const a = (i / 8) * Math.PI * 2; s.position.set(Math.cos(a) * 1.35, 1.5 + Math.sin(a) * 1.35, 0.05); g.add(s); } const tag = kit.star(0.35, 0.06, C.gold); tag.position.set(0, 1.2, 0.2); pad.add(tag); g.userData.refs = { pad }; return g; },
  colliders: () => [box(3, 3, 0.4)], create: (part, ctx) => new TrampWall(part, ctx) });
export const trampoline = M({ id: 'champ_trampoline', label: 'Gym Trampoline', description: 'Big round trampoline: boing! (stacks with jump for height).', size: [3, 0.8, 3], scaleMode: 'uniform', tags: ['bounce', 'spring', 'gym'],
  buildMesh: (part, kit) => { const g = kit.group(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = kit.cyl(0.04, 0.04, 0.7, C.silver, 6); l.position.set(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35); g.add(l); } const pad = kit.torus(1.4, 0.12, C.foam); pad.geometry.translate(0, -1.52, 0); pad.rotation.x = Math.PI / 2; pad.position.y = 0.7; g.add(pad); const mat = kit.cyl(1.3, 1.3, 0.04, 0x1f2330, 28); mat.position.y = 0.62; g.add(mat); const st = kit.star(0.4, 0.02, C.gold); st.rotation.x = -Math.PI / 2; st.position.set(0, 0.67, 0.4); g.add(st); return g; },
  colliders: () => [cyl(1.4, 0.68, [0, 0, 0], { bouncy: 20 })] });

// ------------------------------------------------------------------ treadmill (conveyor along +Z)
class Treadmill extends Mech {
  step(dt, ctx) { const b = this.refs.belt; if (b) { b.position.z = ((b.position.z + dt * this.sp * 0.5) % 0.5 + 0.5) % 0.5 - 0.25; } const l = this.refs.lamp; if (l) l.visible = Math.sin(this.t * 6) > 0; }
}
export const treadmill = M({ id: 'champ_treadmill', label: 'Treadmill', description: 'Moving running belt that pushes you along +Z (prop speed; negative = backwards). Great for "run against it" challenges.', size: [2, 1.4, 5], scaleMode: 'xyz', props: { speed: { type: 'number', label: 'Belt speed (negative = backwards)', default: -4, min: -12, max: 12, step: 0.5 } }, tags: ['conveyor', 'gym', 'run'],
  buildMesh: (part, kit) => {
    const f = F(kit); const g = kit.group(); g.add(f.panel(2, 0.3, 5, 'dark', 0.06));
    const belt = kit.group(); for (let i = -6; i <= 6; i++) { const s = kit.box(1.6, 0.02, 0.18, i % 2 ? C.rubber : 0x3a3d47); s.position.set(0, 0.3, i * 0.38); belt.add(s); } g.add(belt);
    for (const sx of [-1, 1]) { const r = kit.box(0.18, 0.4, 5, C.track); r.position.x = sx * 0.95; g.add(r); const h = kit.cyl(0.04, 0.04, 1.1, C.silver, 6); h.position.set(sx * 0.95, 0.3, 2.2); g.add(h); }
    const bar = kit.cyl(0.05, 0.05, 1.9, C.silver, 8); bar.rotation.z = Math.PI / 2; bar.position.set(0.95, 1.4, 2.2); g.add(bar);
    const con = f.panel(1.2, 0.5, 0.2, 'foam', 0.05); con.position.set(0, 1.1, 2.3); con.rotation.x = -0.4; g.add(con);
    const lamp = kit.sphere(0.06, C.lime, { emissive: C.lime }); lamp.position.set(0, 1.35, 2.25); g.add(lamp);
    g.userData.refs = { belt, lamp }; return g;
  },
  colliders: (part) => { const sp = num(part, 'speed', -4); return [box(1.9, 0.1, 0.1, [0,1.35,2.2]), box(1.2, 0.5, 0.32, [0,1.1,2.2]), ...[-0.95,0.95].map(x => cyl(0.04,1.1,[x,0.3,2.2])), box(1.6, 0.3, 5, [0, 0, 0], { conveyor: [0, sp] }), box(0.18, 0.4, 5, [-0.95, 0, 0]), box(0.18, 0.4, 5, [0.95, 0, 0])]; },
  create: (part, ctx) => { const e = new Treadmill(part, ctx); e.sp = num(part, 'speed', -4); return e; } });

// ------------------------------------------------------------------ race: starting gate + finish arch + checkpoint ring
const raceState = rewindTable(new WeakMap()); // ctx -> {t0, running, best}
const raceOf = (ctx) => { let r = raceState.get(ctx); if (!r) { r = { t0: 0, running: false, best: null }; raceState.set(ctx, r); } return r; };
class StartGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = 0; this.state = 'wait'; this.countT = 0; this.ch = str(part, 'channel', ''); }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const bars = this.refs.bars, lights = this.refs.lights || [];
    if (this.state === 'wait') {
      const l = this.playerLocal(); const near = l && Math.abs(l.x) < 2.2 && l.z < 0.2 && l.z > -3 && Math.abs(l.y) < 2;
      if (near || (this.ch && ctx.signals?.get?.(this.ch))) { this.state = 'count'; this.countT = 0; toast(ctx, 'Ready...'); }
    } else if (this.state === 'count') {
      const before = Math.floor(this.countT); this.countT += dt; const now = Math.floor(this.countT);
      if (now !== before && now < 3) sfx(ctx, 'switch', this.pos, { pitch: 1 + now * 0.1 });
      lights.forEach((m, i) => { m.visible = this.countT > i; });
      if (this.countT >= 3) { this.state = 'go'; sfx(ctx, 'whistle', this.pos); toast(ctx, 'GO!'); const r = raceOf(ctx); r.running = true; r.t0 = ctx.time; this.setColEnabled(1, false); burst(ctx, 'confetti', this.world(0, 2.5, 0), { count: 20 }); }
    } else if (this.state === 'go') { this.open = Math.min(1, this.open + dt * 4); if (this.countT > 0) { this.countT += dt; if (this.countT > 10 && !raceOf(ctx).running) { this.state = 'wait'; this.open = 0; this.setColEnabled(1, true); lights.forEach((m) => (m.visible = false)); } } }
    if (bars) bars.rotation.x = -this.open * 1.4;
  }
}
export const startGate = M({ id: 'champ_starting_gate', label: 'Starting Gate', description: 'Step up behind it (-Z side): 3-2-1 lights, the gate swings open and the race clock starts. Finish at a Finish Arch.', size: [4.4, 2.8, 0.8], props: { channel: { type: 'text', label: 'Also starts when channel turns on (A-H, blank = none)', default: '' } }, tags: ['race', 'start', 'sprint', 'timer'],
  buildMesh: (part, kit) => {
    const f = F(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const p = f.panel(0.3, 2.6, 0.5, 'chalk', 0.06); p.position.x = sx * 2.05; g.add(p); }
    const top = f.panel(4.4, 0.4, 0.5, 'track', 0.08); top.position.y = 2.4; g.add(top);
    const lights = []; for (let i = 0; i < 3; i++) { const h = kit.cyl(0.14, 0.14, 0.06, 0x30343c, 12); h.rotation.x = Math.PI / 2; h.position.set(-0.5 + i * 0.5, 2.6, 0.27); g.add(h); const l = kit.sphere(0.12, i < 2 ? C.track : C.lime, { emissive: i < 2 ? C.track : C.lime }); l.position.set(-0.5 + i * 0.5, 2.48, 0.28); l.visible = false; l.castShadow = false; g.add(l); lights.push(l); }
    const piv = kit.group(); const bar = kit.box(3.8, 0.14, 0.1, C.gold); bar.position.set(0, -0.15, 0); piv.add(bar); for (let i = 0; i < 6; i++) { const s = kit.box(0.08, 0.9, 0.08, i % 2 ? C.chalk : C.track); s.position.set(-1.6 + i * 0.64, -1.0, 0); piv.add(s); } piv.position.set(0, 1.2, 0); g.add(piv);
    g.userData.refs = { bars: piv, lights }; return g;
  },
  colliders: () => [box(4.4, 0.4, 0.5, [0, 2.4, 0]), box(3.8, 1.2, 0.2, [0, 0, 0]), box(0.3, 2.4, 0.5, [-2.05, 0, 0]), box(0.3, 2.4, 0.5, [2.05, 0, 0])],
  create: (part, ctx) => new StartGate(part, ctx) });
class FinishArch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.side = 0; this.cool = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const fl = this.refs.flags; if (fl) for (let i = 0; i < fl.length; i++) fl[i].rotation.y = Math.sin(this.t * 5 + i) * 0.35;
    const l = this.playerLocal(); if (!l) return;
    const s = l.z > 0 ? 1 : -1;
    if (this.side === -1 && s === 1 && Math.abs(l.x) < 2.6 && l.y > -0.5 && l.y < 4 && this.t > this.cool) {
      this.cool = this.t + 3; const r = raceOf(ctx); const tm = r.running ? ctx.time - r.t0 : null; r.running = false;
      const ob = ctx.objectives; let handled = false;
      if (ob?.race && typeof ob.finishPassed === 'function') handled = safe(() => ob.finishPassed()) || false;
      if (!handled) safe(() => ob?.report?.('race', { n: 1, tag: str(this.part, 'tag', 'race') }));
      const best = r.best == null || (tm != null && tm < r.best); if (tm != null && best) r.best = tm;
      champScore(ctx, this, { tag: str(this.part, 'tag', 'race'), pts: 1, label: tm != null ? `FINISH! ${tm.toFixed(2)}s${best ? ' (best!)' : ''}` : 'FINISH!', hypeN: 15, objective: 'race_finish', pos: this.world(0, 2, 0) });
    }
    this.side = s;
  }
}
export const finishArch = M({ id: 'champ_finish_arch', label: 'Finish Arch', description: 'Chequered arch: run through it (from -Z to +Z) to finish a race. Shows your time.', size: [5.6, 4.4, 0.8], props: { tag: { type: 'text', label: 'Finish tag', default: 'race' } }, tags: ['race', 'finish', 'goal'],
  buildMesh: (part, kit) => {
    const f = F(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const p = pole(kit, 4, 0.2, C.chalk, C.track, 6); p.position.x = sx * 2.7; g.add(p); }
    const banner = kit.group(); for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const s = kit.box(0.46, 0.35, 0.12, (i + j) % 2 ? C.black : C.chalk); s.position.set(-2.53 + i * 0.46, 3.7 + j * 0.35, 0); banner.add(s); } g.add(banner);
    const word = f.panel(2.4, 0.4, 0.2, 'gold', 0.06); word.position.set(0, 4.4, 0); g.add(word);
    const flags = []; for (const sx of [-1, 1]) { const fl = kit.group(kit.at(kit.box(0.6, 0.4, 0.03, C.gold), 0.3, 0, 0)); fl.position.set(sx * 2.7, 4.2, 0); g.add(fl); flags.push(fl); }
    g.add(chalkLine(kit, 5.4, 0.02, 0, 0, 0, 0.2));
    g.userData.refs = { flags }; return g;
  },
  colliders: () => [cyl(0.22, 4, [-2.7, 0, 0]), cyl(0.22, 4, [2.7, 0, 0]), box(5.6, 0.7, 0.14, [0, 3.7, 0])], create: (part, ctx) => new FinishArch(part, ctx) });
class CheckRing extends Mech {
  constructor(part, ctx) { super(part, ctx); this.side = 0; this.hit = false; }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const r = this.refs.ring; if (r) { r.rotation.z += dt * (this.hit ? 0.5 : 2); }
    const l = this.playerLocal(); if (!l) return; const s = l.z > 0 ? 1 : -1;
    if (this.side && s !== this.side && Math.hypot(l.x, l.y + 0.8 - 1.8) < 1.5 && !this.hit) {
      this.hit = true; sfx(ctx, 'checkpoint', this.pos); burst(ctx, 'ring', this.world(0, 1.8, 0), { size: 2, color: C.gold }); burst(ctx, 'sparkle', this.world(0, 1.8, 0), { count: 14, color: C.gold });
      safe(() => ctx.game?.setCheckpoint?.(this.pos.clone(), this.yaw)); hype(ctx, 4, 'Checkpoint'); toast(ctx, 'Checkpoint!');
      const m = this.refs.mat; if (m) m.material = ctx.kit.mat(C.lime, { emissive: 0x335500 });
    }
    this.side = s;
  }
}
export const checkRing = M({ id: 'champ_checkpoint_ring', label: 'Checkpoint Ring', description: 'Floating gold ring (centre 1.8 m up): pass through to save your respawn point.', size: [3.2, 3.6, 0.4], tags: ['checkpoint', 'race', 'ring'],
  buildMesh: (part, kit) => { const g = kit.group(); const ring = kit.group(); const t = kit.torus(1.4, 0.13, C.gold, { emissive: 0x553300 }); t.geometry.translate(0, -1.53, 0); ring.add(t); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = kit.box(0.3, 0.3, 0.3, i % 2 ? C.track : C.chalk); s.position.set(Math.cos(a) * 1.4, Math.sin(a) * 1.4 - 0.15, 0); ring.add(s); } ring.position.y = 1.8; g.add(ring); const flag = kit.box(0.05, 0.5, 0.7, C.track); flag.position.set(0, 3.25, 0); g.add(flag); g.userData.refs = { ring, mat: t }; return g; },
  colliders: () => [], create: (part, ctx) => new CheckRing(part, ctx) });

// ------------------------------------------------------------------ golf tee: keeps a golf ball ready
class Tee extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ball = null; this.wait = 0.2; this.type = str(part, 'ball', 'champ_golf_ball'); }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    if (this.ball && this.ball.alive !== false && this.ball.pos.distanceTo(this.pos) < 25) { this.wait = 4; return; }
    if (this.ball && this.ball.alive !== false && (this.wait -= dt) > 0) return;
    if (!this.ball || this.ball.alive === false || this.wait <= 0) {
      if (this.ball && this.ball.alive !== false) despawn(ctx, this.ball);
      const p = this.world(0, 0.32, 0); this.ball = spawnPart(ctx, this.type, p, this.yaw); this.wait = 4;
      burst(ctx, 'sparkle', p, { count: 6 });
    }
  }
}
export const tee = M({ id: 'champ_golf_tee', label: 'Golf Tee Box', description: 'Tee mat that keeps a golf ball ready (respawns it if it is lost). Prop ball.', size: [1.6, 0.4, 1.6], props: { ball: { type: 'parttype', category: 'sports', label: 'Ball', default: 'champ_golf_ball' } }, tags: ['golf', 'tee', 'minigolf', 'spawner'],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.roundedBox(1.6, 0.1, 1.6, 0.04, 0x55d46a)); const t = kit.cyl(0.03, 0.015, 0.22, C.chalk, 8); t.position.y = 0.1; g.add(t); for (const sx of [-1, 1]) { const m = kit.sphere(0.1, C.track); m.position.set(sx * 0.6, 0.08, 0.6); g.add(m); } return g; },
  colliders: () => [box(1.6, 0.1, 1.6)], create: (part, ctx) => new Tee(part, ctx) });

// ------------------------------------------------------------------ ski-jump: launch ramp that adds air + Hype when you fly off the lip
class SkiJump extends Mech {
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const p = this.player; if (!p) return; const l = this.playerLocal();
    if (Math.abs(l.x) < 1.6 && l.z > 2.4 && l.z < 4.4 && l.y > 1.7 && l.y < 3.6 && this.t > (this.cd || 0)) {
      const fz = Math.cos(this.yaw), fx = Math.sin(this.yaw); const sp = (p.vel?.x ?? 0) * fx + (p.vel?.z ?? 0) * fz;
      if (sp > 4) { this.cd = this.t + 1.2; safe(() => p.bounce?.(16)); safe(() => p.addExternalVelocity?.(_v.set(fx * 40, 0, fz * 40))); sfx(ctx, 'whoosh', p.pos); burst(ctx, 'sparkle', p.pos.clone(), { count: 14, color: C.ice }); hype(ctx, 8, 'Ski Jump'); }
    }
  }
}
export const skiJump = M({ id: 'champ_ski_jump', label: 'Ski-Jump Ramp', description: 'Run up the snowy ramp (toward +Z) and get launched off the lip for huge air.', size: [3.4, 3, 9], tags: ['ski', 'snow', 'jump', 'ramp', 'trick', 'launch'],
  buildMesh: (part, kit) => { const g = kit.group(); const r = kit.wedge(3, 2.2, 6, 0xf4f8ff); r.position.z = -1.5; g.add(r); const lip = kit.wedge(3, 0.8, 1.5, 0xe3f1ff); lip.position.set(0, 2.2, 2.25); g.add(lip); const top = F(kit).panel(3, 2.2, 1.5, 'foam', 0.04); top.position.z = 2.25; g.add(top); for (const sx of [-1, 1]) { const rail = kit.box(0.1, 0.5, 9, C.track); rail.position.set(sx * 1.55, 0, 0); g.add(rail); } const flag = pole(kit, 1.5, 0.04); flag.position.set(1.5, 3, 3); g.add(flag); return g; },
  colliders: () => [ramp(3, 2.2, 6, [0, 0, -1.5]), box(3, 2.2, 1.5, [0, 0, 2.25]), ramp(3, 0.8, 1.5, [0, 2.2, 2.25])], create: (part, ctx) => new SkiJump(part, ctx) });

// ------------------------------------------------------------------ mini-golf: windmill (spinning blades block the tunnel), loop, volcano hole
class Windmill extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.blk = false;
    this.setColEnabled(3, false);
  }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const b = this.refs.blades; if (b) b.rotation.z += dt * 1.6;
    const blocked = Math.abs(Math.sin((b?.rotation.z ?? 0) * 2)) < 0.38; // a blade passes the doorway
    if (blocked !== this.blk) { this.blk = blocked; this.setColEnabled(3, blocked); }
  }
}
export const windmill = M({ id: 'champ_minigolf_windmill', label: 'Toy Mini-Golf Windmill', description: 'Classic windmill obstacle: time your putt through the doorway between the turning blades.', size: [3, 4.6, 2.4], tags: ['minigolf', 'golf', 'windmill', 'obstacle'],
  buildMesh: (part, kit) => {
    const f = F(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const w = f.panel(1, 2.2, 2, 'chalk', 0.06); w.position.x = sx * 0.95; g.add(w); }
    const roof = kit.cone(1.8, 1.4, C.track, 4); roof.rotation.y = Math.PI / 4; roof.position.y = 2.2; g.add(roof);
    const hub = kit.cyl(0.2, 0.2, 0.3, C.gold, 12); hub.rotation.x = Math.PI / 2; hub.position.set(0, 2.6, 1.15); g.add(hub);
    const blades = kit.group(); for (let i = 0; i < 4; i++) { const arm = kit.group(); const bl = kit.box(0.5, 2.31, 0.06, i % 2 ? C.foam : C.chalk); bl.position.y = 0.2; arm.add(bl); arm.rotation.z = (i * Math.PI) / 2; blades.add(arm); } blades.position.set(0, 2.6, 1.3); g.add(blades);
    blades.rotation.z = Math.PI / 4;
    // Leave the tunnel floor flush with the course. A raised lip stops golf balls.
    g.userData.refs = { blades }; return g;
  },
  colliders: () => [surface(2.55,1.4,2.55,(u,v)=>1-Math.max(Math.abs(u),Math.abs(v)),[0,2.2,0]), box(1, 2.2, 2, [-0.95, 0, 0]), box(1, 2.2, 2, [0.95, 0, 0]), box(0.9, 1.2, 0.1, [0, 0, 1.3])], create: (part, ctx) => new Windmill(part, ctx) });
export const golfLoop = M({ id: 'champ_minigolf_loop', label: 'Mini-Golf Loop Ramp', description: 'Curvy bank ramp with a decorative loop: putt hard to ride up and over the hump.', size: [2, 2.6, 6], scaleMode: 'xyz', tags: ['minigolf', 'golf', 'ramp', 'loop'],
  buildMesh: (part, kit) => {
    const g = kit.group(); // Mount the loop on the rail so a straight putt clears the crest.
    const geo = new THREE.TorusGeometry(1.1, 0.12, 8, 30); const loop = kit.mesh(geo, C.track); loop.rotation.y = Math.PI / 2; loop.position.set(0.9, 1.4, 0); g.add(loop);
    const geo2 = new THREE.TorusGeometry(1.1, 0.05, 6, 30); const inner = kit.mesh(geo2, C.gold); inner.rotation.y = Math.PI / 2; inner.position.set(0.77, 1.4, 0); g.add(inner);
    const base = kit.box(2, 0.08, 6, 0x55d46a); g.add(base);
    for (const s of [-1, 1]) { const w = kit.wedge(2, 0.6, 2.4, 0x55d46a); w.rotation.y = s > 0 ? Math.PI : 0; w.position.z = s * 1.6; g.add(w); }
    const top = kit.box(2, 0.6, 0.8, 0x55d46a); g.add(top); // flat crest between the ramps (the collider has it)
    for (const sx of [-1, 1]) { const r = kit.box(0.12, 0.25, 6, C.chalk); r.position.x = sx * 0.95; g.add(r); }
    return g;
  },
  colliders: () => [...Array.from({length: 20}, (_,i)=>{const a=i*Math.PI/10; return box(0.3,0.34,0.28,[0.87,1.23+1.1*Math.cos(a),1.1*Math.sin(a)])}), box(2, 0.08, 6), ramp(2, 0.6, 2.4, [0, 0, -1.6]), surface(2, 0.6, 2.4, (u, v) => (1 - v) / 2, [0, 0, 1.6]), box(2, 0.6, 0.8, [0, 0, 0]), box(0.12, 0.33, 6, [-0.95, 0, 0]), box(0.12, 0.33, 6, [0.95, 0, 0])] });
class Volcano extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cool = new WeakMap(); this.erupt = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    if ((this.st = (this.st || 0) - dt) <= 0) { this.st = 0.4; burst(ctx, 'smoke', this.world(0, 2.4, 0), { count: 1, size: 0.6 }); }
    if (this.erupt > 0) { this.erupt -= dt; const l = this.refs.lava; if (l) l.scale.y = 1 + this.erupt * 2; }
    const c = this.world(0, 2.0, 0);
    for (const e of ctx.world?.entitiesInRadius?.(c, 0.8, (e) => e.isProp && !e.carriedBy) || []) {
      if ((this.cool.get(e) ?? -1) > this.t) continue; this.cool.set(e, this.t + 3);
      champScore(ctx, this, { tag: str(this.part, 'tag', 'golf'), pts: 2, label: 'VOLCANO HOLE!', hypeN: 18, pos: c });
      e.body.vel.set((Math.random() - 0.5) * 6, 16, (Math.random() - 0.5) * 6); e.body.grounded = false; this.erupt = 1;
      burst(ctx, 'fire', c, { count: 20, speed: 6 }); sfx(ctx, 'explode', c, { volume: 0.5 }); shake(ctx, 0.2, 200);
    }
  }
}
export const volcanoHole = M({ id: 'champ_minigolf_volcano', label: 'Mini-Golf Volcano', description: 'Putt up the slope into the crater: it erupts and scores 2! (Ramps rise from -Z.)', size: [5, 2.4, 5], scaleMode: 'uniform', props: { tag: { type: 'text', label: 'Score tag', default: 'golf' } }, tags: ['minigolf', 'golf', 'hole', 'volcano', 'goal'],
  buildMesh: (part, kit) => { const g = kit.group(); const cone = kit.cyl(0.9, 2.4, 2.1, 0x8a5a3c, 14); g.add(cone); const lava = kit.cyl(0.65, 0.65, 0.12, C.orange, 14, { emissive: 0xcc4400 }); lava.position.y = 2.0; g.add(lava); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const d = kit.box(0.2, 0.9, 0.12, C.orange, { emissive: 0x993300 }); d.position.set(Math.cos(a) * 1.35, 0.9, Math.sin(a) * 1.35); d.rotation.y = -a; d.rotation.z = 0.5; g.add(d); } const path = kit.wedge(1.2, 2.0, 3.6, 0x55d46a); path.position.set(0, 0, -2.0); g.add(path); g.userData.refs = { lava }; return g; },
  colliders: () => [surface(4.8, 2.1, 4.8, (u,v) => Math.max(0,Math.min(1,(1-Math.hypot(u,v))*1.6))), ramp(1.2, 2.0, 3.6, [0, 0, -2.0])], create: (part, ctx) => new Volcano(part, ctx) });

// ------------------------------------------------------------------ giant foosball rod: men spin and kick props along +Z
class Foosball extends Mech {
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const sp = num(this.part, 'spin', 4); const r = this.refs.rod; if (r) r.rotation.x += dt * sp;
    const s = this.refs.slide; if (s) s.position.x = Math.sin(this.t * 0.9) * 0.8;
    if ((this.kt = (this.kt || 0) - dt) > 0) return; this.kt = 0.1;
    const kick = Math.sin(r?.rotation.x ?? 0) > 0.6; if (!kick) return;
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 4, (e) => e.isProp && !e.carriedBy) || []) {
      toLocal(this, e.pos, _l); if (Math.abs(_l.z) > 0.8 || Math.abs(_l.x) > 3.2 || _l.y > 1.2) continue;
      const fz = Math.cos(this.yaw), fx = Math.sin(this.yaw); e.body.vel.set(fx * 14, 3, fz * 14); e.body.grounded = false; e.lastTouch = this; sfx(ctx, 'kick', e.pos);
    }
    const l = this.playerLocal(); if (l && Math.abs(l.z) < 0.6 && Math.abs(l.x) < 3 && l.y < 1.2) { const p = this.player; safe(() => p.addExternalVelocity?.(_v.set(Math.sin(this.yaw) * 60, 0, Math.cos(this.yaw) * 60))); safe(() => p.bounce?.(8)); }
  }
}
export const foosball = M({ id: 'champ_foosball_rod', label: 'Giant Foosball Rod', description: 'A spinning row of foos-players that kicks balls (and you!) toward +Z.', size: [7, 2.4, 1.4], props: { spin: { type: 'number', label: 'Spin speed', default: 4, min: 0, max: 12, step: 0.5 } }, tags: ['foosball', 'table', 'kicker', 'hazard'],
  buildMesh: (part, kit) => {
    const g = kit.group(); for (const sx of [-1, 1]) { const p = F(kit).panel(0.4, 2, 0.6, 'dark', 0.06); p.position.x = sx * 3.3; g.add(p); }
    const rod = kit.group(); const bar = kit.cyl(0.07, 0.07, 6.4, C.silver, 10); bar.rotation.z = Math.PI / 2; bar.geometry.translate(0, 0, 0); bar.position.x = 3.2; rod.add(bar);
    const slide = kit.group(); for (let i = 0; i < 3; i++) { const man = kit.group(); const b = kit.roundedBox(0.4, 1.1, 0.3, 0.12, i === 1 ? C.track : C.foam); b.position.y = -1.0; man.add(b); const h = kit.sphere(0.2, C.skin); h.position.y = 0.05 - 0.05; man.add(h); const foot = kit.box(0.35, 0.25, 0.5, C.black); foot.position.set(0, -1.25, 0.05); man.add(foot); man.position.x = -1.6 + i * 1.6; slide.add(man); } rod.add(slide);
    rod.position.y = 1.7; g.add(rod);
    const crank = kit.cyl(0.05, 0.05, 0.6, C.black, 8); crank.rotation.z = Math.PI / 2; crank.position.set(3.8, 1.7, 0); g.add(crank);
    g.userData.refs = { rod, slide }; return g;
  },
  colliders: () => [box(0.4, 2, 0.6, [-3.3, 0, 0]), box(0.4, 2, 0.6, [3.3, 0, 0])], create: (part, ctx) => new Foosball(part, ctx) });

// ------------------------------------------------------------------ starting pistol: touch/attack -> pulses its channel
class Pistol extends Mech {
  step(dt, ctx) {
    hypeTick(ctx, dt); if (this.offT > 0) { this.offT -= dt; if (this.offT <= 0) safe(() => ctx.signals.set(chan(this.part), false)); }
    const l = this.playerLocal(); if (!l || Math.hypot(l.x, l.z) > 1.1 || Math.abs(l.y) > 1.5 || (this.cd || 0) > this.t) return;
    this.cd = this.t + 3; this.offT = num(this.part, 'pulse', 1); safe(() => ctx.signals.set(chan(this.part), true));
    sfx(ctx, 'cannon', this.pos, { pitch: 2, volume: 0.5 }); burst(ctx, 'smoke', this.world(0, 1.3, 0.3), { count: 6 }); toast(ctx, 'BANG! And they\'re off!');
  }
}
export const pistol = M({ id: 'champ_starting_pistol', label: 'Starting Pistol', description: 'Pedestal popgun: touch it to pulse its signal channel (start machines, open gates, launch pitchers).', size: [0.8, 1.4, 0.8], props: { channel: { type: 'channel', label: 'Signal channel', default: 'A' }, pulse: { type: 'number', label: 'Pulse length (s)', default: 1, min: 0.2, max: 10, step: 0.2 } }, tags: ['signal', 'switch', 'race', 'start'],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(F(kit).panel(0.6, 0.9, 0.6, 'chalk', 0.08)); const band = kit.box(0.62, 0.12, 0.62, chanColor(chan(part))); band.position.y = 0.6; g.add(band); const gun = kit.group(); const b = kit.roundedBox(0.14, 0.14, 0.5, 0.05, C.track); b.position.z = 0.1; gun.add(b); const gr = kit.box(0.1, 0.25, 0.12, C.black); gr.position.set(0, -0.2, -0.05); gun.add(gr); gun.position.y = 1.1; gun.rotation.x = -0.6; g.add(gun); const flag = kit.box(0.02, 0.18, 0.28, C.gold); flag.position.set(0, 1.3, 0.38); g.add(flag); g.userData.fitSolids = 'replace'; return g; },
  colliders: () => [box(0.6, 0.9, 0.6)], create: (part, ctx) => new Pistol(part, ctx) });

// ------------------------------------------------------------------ ball cannon: any prop dropped in the hopper is fired far toward +Z
class BallCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cool = new WeakMap(); this.kick = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt); this.kick = Math.max(0, this.kick - dt * 3); const b = this.refs.barrel; if (b) b.scale.set(1 + this.kick * 0.2, 1 - this.kick * 0.15, 1 + this.kick * 0.2);
    const c = this.world(0, 1.6, -0.5);
    for (const e of ctx.world?.entitiesInRadius?.(c, 1.0, (e) => e.isProp && !e.carriedBy) || []) {
      if ((this.cool.get(e) ?? -1) > this.t) continue; this.cool.set(e, this.t + 1.5);
      const pw = num(this.part, 'power', 22), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      e.setPose(this.world(0, 2.4, 1.0)); e.body.vel.set(fx * pw, pw * 0.6, fz * pw); e.body.grounded = false; e.lastTouch = 'player'; this.kick = 1;
      sfx(ctx, 'cannon', this.pos); burst(ctx, 'smoke', this.world(0, 2.4, 1.2), { count: 10 }); burst(ctx, 'confetti', this.world(0, 2.4, 1.2), { count: 14 }); hype(ctx, 4, 'Cannonball');
    }
  }
}
export const ballCannon = M({ id: 'champ_ball_cannon', label: 'Ball Cannon', description: 'Drop or throw any ball into the hopper (back) and it blasts it high toward +Z. Prop power.', size: [1.8, 2.6, 2.4], props: { power: { type: 'number', label: 'Launch power', default: 22, min: 8, max: 40, step: 1 } }, tags: ['cannon', 'launcher', 'balls'],
  buildMesh: (part, kit) => { const f = F(kit); const g = kit.group(); g.add(f.panel(1.6, 0.8, 1.8, 'track', 0.12)); for (const sx of [-1, 1]) { const w = kit.cyl(0.4, 0.4, 0.15, C.gold, 14); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.85, 0.4 - 0, 0); w.geometry.translate(0, -0.075, 0); g.add(w); } const barrel = kit.group(); const t = kit.cyl(0.45, 0.55, 1.6, C.foam, 16); t.rotation.x = 1.0; t.position.set(0, 0.0, -0.2); barrel.add(t); for (let i = 0; i < 2; i++) { const r = kit.cyl(0.5, 0.5, 0.1, C.chalk, 16); r.rotation.x = 1.0; r.position.set(0, 0.3 + i * 0.5, 0.0 + i * 0.35); barrel.add(r); } barrel.position.y = 0.8; g.add(barrel); const hop = kit.cyl(0.6, 0.35, 0.5, C.chalk, 14); hop.position.set(0, 1.3, -0.6); g.add(hop); g.userData.refs = { barrel }; return g; },
  colliders: () => [cyl(0.54,0.5,[0,1.3,-0.6]), box(1.6, 0.8, 1.8)], create: (part, ctx) => new BallCannon(part, ctx) });

// ------------------------------------------------------------------ hurdle: topples if you run through it; clean jumps over give Hype
class Hurdle extends Mech {
  constructor(part, ctx) { super(part, ctx); this.side = 0; this.down = 0; }
  onContact(player, c) { if (c?.kind === 'side' && this.down <= 0) { this.down = 3; this.setColEnabled(0, false); sfx(this.ctx, 'clang', this.pos, { pitch: 1.3 }); } }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const piv = this.refs.piv; if (this.down > 0) { this.down -= dt; if (piv) piv.rotation.x = Math.min(1.5, (piv.rotation.x || 0) + dt * 8); if (this.down <= 0) { this.setColEnabled(0, true); if (piv) piv.rotation.x = 0; } }
    const l = this.playerLocal(); if (!l) return; const s = l.z > 0 ? 1 : -1;
    if (this.side && s !== this.side && Math.abs(l.x) < 1 && l.y > 0.6 && l.y < 3 && this.down <= 0) { hype(ctx, 3, 'Clean Hurdle'); burst(ctx, 'sparkle', this.world(0, 1.2, 0), { count: 6, color: C.gold }); }
    this.side = Math.abs(l.x) < 1.5 && Math.abs(l.z) < 3 ? s : 0;
  }
}
export const hurdle = M({ id: 'champ_hurdle', label: 'Track Hurdle', description: 'Jump it cleanly for Hype; run into it and it topples over.', size: [1.8, 0.9, 0.6], scaleMode: 'xyz', tags: ['athletics', 'track', 'obstacle', 'jump'],
  buildMesh: (part, kit) => { const g = kit.group(); const piv = kit.group(); const b = kit.box(1.7, 0.15, 0.06, C.chalk); b.position.y = 0.75; piv.add(b); const s = kit.box(1.7, 0.06, 0.07, C.black); s.position.y = 0.8; piv.add(s); for (const sx of [-0.8, 0.8]) { const l = kit.box(0.06, 0.8, 0.06, C.silver); l.position.x = sx; piv.add(l); } piv.position.z = 0.1; g.add(piv); for (const sx of [-0.8, 0.8]) { const f = kit.box(0.08, 0.05, 0.6, C.track); f.position.set(sx, 0, -0.1); g.add(f); } g.userData.refs = { piv }; return g; },
  colliders: () => [box(1.7, 0.9, 0.12, [0, 0, 0.1])], create: (part, ctx) => new Hurdle(part, ctx) });

// ------------------------------------------------------------------ sprint strip: boost pad
class Sprint extends Mech {
  step(dt, ctx) { hypeTick(ctx, dt); const a = this.refs.arrows; if (a) for (let i = 0; i < a.length; i++) a[i].visible = ((this.t * 6 - i) % 3 + 3) % 3 < 1.5; }
  onContact(player, c) { if (c?.kind !== 'ground') return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); safe(() => player.addExternalVelocity?.(_v.set(fx * 14, 0, fz * 14))); if ((this.hy || 0) < this.t) { this.hy = this.t + 2; hype(this.ctx, 2, 'Speed Boost'); sfx(this.ctx, 'whoosh', player.pos); } }
}
export const sprintStrip = M({ id: 'champ_sprint_strip', label: 'Sprint Strip', description: 'Glowing track pad: zooms you along +Z.', size: [2, 0.12, 4], scaleMode: 'xyz', tags: ['boost', 'speed', 'track', 'race'],
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.roundedBox(2, 0.12, 4, 0.04, C.track)); const arrows = []; for (let i = 0; i < 3; i++) { const a = kit.cone(0.5, 0.8, C.gold, 3, { emissive: 0x996600 }); a.rotation.x = Math.PI / 2; a.position.set(0, 0.13, -1.2 + i * 1.1); a.scale.z = 0.035; a.castShadow = false; g.add(a); arrows.push(a); } g.userData.refs = { arrows }; return g; },
  colliders: () => [box(2, 0.12, 4)], create: (part, ctx) => new Sprint(part, ctx) });

export const MECHS = [pitcher, dispenser, trampWall, trampoline, treadmill, startGate, finishArch, checkRing, tee, skiJump, windmill, golfLoop, volcanoHole, foosball, pistol, ballCannon, hurdle, sprintStrip];

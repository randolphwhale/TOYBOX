// champ goals & scoring parts. Each owns its own detection (local-box scan for PhysProps / projectiles / the player)
// and reports through ctx.objectives.report('score'|'pins', {tag}) + ctx.game.score?.add(team, n, tag), feeds Hype,
// pops confetti and (optionally) pulses a signal channel (props.channel). Works with or without systems/sports.js.
import * as THREE from 'three';
import { Mech, num, bool, str, toLocal, sfx, burst, toast, chanColor } from '../../parts/mech_util.js';
import { rollOffRim } from '../../systems/sports.js';
import { box, cyl, rim, ramp, surface, sensor, sensorCyl, waterVolume } from '../../collision/shapes.js';
import { C, F, netGrid, pole, chalkLine, trophyCup } from './models.js';
import { hypeTick, hypeScore, isGolden } from './hype.js';
import { rewindTable } from '../../play/rewindOrder.js';

const _l = new THREE.Vector3(), _w = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };

// ------------------------------------------------------------------ scoring helper (exported for mechs/enemies)
export function champScore(ctx, ent, { tag = 'goal', pts = 1, label = 'GOAL!', team = 'player', pos = null, hypeN = 12, objective = 'score' } = {}) {
  const p = pos || ent?.pos;
  if (team === 'player') {
    safe(() => ctx.objectives?.report?.(objective, { tag, n: 1, by: ent }));
    if (objective !== 'score') safe(() => ctx.objectives?.report?.('score', { tag, n: 1, by: ent }));
  }
  let used = false;
  if (ctx.game?.score?.add) { safe(() => ctx.game.score.add(team, pts, tag)); used = true; }
  if (!used) { const g = ctx.game; if (g) { g._champScore = g._champScore || { player: 0, rival: 0 }; g._champScore[team] = (g._champScore[team] | 0) + pts; } }
  if (team === 'player') hypeScore(ctx, hypeN, label.replace(/!+$/, ''));
  if (p) {
    const c = new THREE.Vector3(p.x, p.y + 1.5, p.z);
    burst(ctx, 'confetti', c, { count: 40, speed: 7 }); burst(ctx, 'sparkle', c, { count: 16, color: C.gold }); burst(ctx, 'ring', c, { size: 2.5, color: team === 'player' ? C.gold : C.track });
  }
  sfx(ctx, 'cheer', p); sfx(ctx, 'whistle', p, { volume: 0.5 });
  toast(ctx, team === 'player' ? label : `Rival ${label.toLowerCase()}`);
  try { ctx.events?.emit('champScore', { tag, pts, team, entity: ent }); } catch (e) {}
}

// ------------------------------------------------------------------ Goal base: local-box scan for props
class Goal extends Mech {
  constructor(part, ctx, cfg) {
    super(part, ctx);
    this.cfg = cfg; this.cool = new WeakMap(); this.resets = []; this.scanT = Math.random() * 0.05; this.celebT = 0; this.sigT = 0;
    this.tag = str(part, 'tag', cfg.tag || 'goal'); this.side = str(part, 'side', 'player', ['player', 'rival']);
    this.channel = str(part, 'channel', ''); this.resetBall = bool(part, 'resetBall', cfg.resetBall ?? true);
    this.points = num(part, 'points', cfg.pts ?? 1); this.isGoal = true;
    const z = cfg.zone; this.zr = Math.hypot(z.hx * this.scale.x, z.hz * this.scale.z) + 1.5;
  }
  zoneCenter(out) { const z = this.cfg.zone; return this.world(z.x || 0, (z.y0 || 0) + z.hy, z.z || 0); }
  inZone(e, z = this.cfg.zone) {
    toLocal(this, e.pos, _l); const ly = _l.y + (e.rec?.radius ?? e.body?.radius ?? 0.2);
    return Math.abs(_l.x - (z.x || 0)) <= z.hx && Math.abs(_l.z - (z.z || 0)) <= z.hz && ly >= (z.y0 || 0) && ly <= (z.y0 || 0) + z.hy * 2;
  }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    if (this.celebT > 0) this.celebT -= dt;
    if (this.sigT > 0) { this.sigT -= dt; if (this.sigT <= 0 && this.channel) safe(() => ctx.signals.set(this.channel, false)); }
    for (let i = this.resets.length - 1; i >= 0; i--) { const r = this.resets[i]; r.t -= dt; if (r.t <= 0) { this.resets.splice(i, 1); this.resetProp(r.e); } }
    this.animate?.(dt, ctx);
    if ((this.scanT -= dt) > 0) return; this.scanT = 0.04;
    const c = this.zoneCenter(_w);
    // Score only when a prop ENTERS the zone: a ball left resting inside (or carried in and dropped, for end zones)
    // must not re-score every cooldown. inside: prop -> last scan time it was seen in the zone.
    const trackCarried = !!this.cfg.trackCarried;
    const list = ctx.world?.entitiesInRadius?.(c, this.zr, (e) => e.isProp && (trackCarried || !e.carriedBy) && e.alive !== false) || [];
    const ins = this.inside || (this.inside = new WeakMap());
    for (const e of list) {
      if (!this.inZone(e)) continue;
      const was = (ins.get(e) ?? -9) >= this.t - 0.25; ins.set(e, this.t);
      if (was || e.carriedBy || this.t < 0.3) continue; // already inside / still carried / resting there at level start
      if ((this.cool.get(e) ?? -1) > this.t) continue;
      if (this.cfg.accept && !this.cfg.accept(e, this)) { ins.delete(e); continue; } // not a valid entry yet (e.g. rising through a rim)
      this.cool.set(e, this.t + 2.5);
      this.scoreProp(e, ctx);
    }
  }
  scoreProp(e, ctx) {
    const golden = e.rec?.id === 'champ_golden_ball' || isGolden(ctx);
    this.fire(ctx, this.points * (golden ? 2 : 1), this.cfg.label || 'GOAL!');
    if (this.resetBall && e.part?.pos) this.resets.push({ e, t: 1.6 });
  }
  fire(ctx, pts, label) {
    champScore(ctx, this, { tag: this.tag, pts, label, team: this.side, hypeN: this.cfg.hypeN ?? 12 });
    this.celebT = 1.2; if (this.channel) { safe(() => ctx.signals.set(this.channel, true)); this.sigT = 0.6; }
  }
  resetProp(e) {
    if (!e || e.alive === false || e.carriedBy) return;
    const p = e.part.pos; e.body.vel.set(0, 0, 0); e.setPose(new THREE.Vector3(+p[0] || 0, (+p[1] || 0) + 0.6, +p[2] || 0));
    burst(this.ctx, 'poof', e.pos.clone(), { count: 8 });
  }
}
// goal prop schemas ({type, default, label}); goalDef passes plain default values through these
const GOAL_PROPS = {
  tag: (d) => ({ type: 'text', label: 'Score tag', default: d }),
  side: (d) => ({ type: 'select', label: 'Scores for', options: ['player', 'rival'], default: d }),
  channel: (d) => ({ type: 'text', label: 'Signal channel on score (A-H, blank = none)', default: d }),
  resetBall: (d) => ({ type: 'bool', label: 'Return ball after goal', default: d }),
  points: (d) => ({ type: 'number', label: 'Points', default: d, min: 1, max: 10, step: 1 }),
  fire: (d) => ({ type: 'bool', label: 'Ring on fire', default: d }),
};
const goalProps = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, GOAL_PROPS[k] ? GOAL_PROPS[k](v) : v]));
const goalDef = (o) => ({ franchise: 'champ', scaleMode: 'xyz', tier: 0, ...o, tags: ['goal', 'score', 'sports', ...(o.tags || [])],
  props: goalProps({ tag: o.defaultTag || 'goal', side: 'player', channel: '', resetBall: true, ...(o.props || {}) }) });

// ------------------------------------------------------------------ soccer goal (mouth faces +Z)
function goalFrame(kit, w, h, d, postC, netStep = 0.35) {
  const g = kit.group(); const f = F(kit);
  for (const sx of [-1, 1]) { const p = kit.cyl(0.09, 0.09, h, postC, 12); p.position.set(sx * (w / 2), 0, d / 2); g.add(p); const b = kit.cyl(0.05, 0.05, h * 0.9, C.silver, 8); b.position.set(sx * (w / 2), 0, -d / 2); g.add(b); }
  const bar = kit.cyl(0.09, 0.09, w + 0.18, postC, 12); bar.rotation.z = Math.PI / 2; bar.position.set(w / 2 + 0.09, h - 0.09, d / 2); g.add(bar);
  const back = netGrid(kit, w, h * 0.9, netStep); back.position.z = -d / 2; g.add(back);
  for (const sx of [-1, 1]) { const s = netGrid(kit, d, h * 0.9, netStep); s.rotation.y = Math.PI / 2; s.position.x = sx * (w / 2); g.add(s); }
  const top = netGrid(kit, w, d, netStep); top.rotation.x = -Math.PI / 2; top.position.set(0, h * 0.9, d / 2); g.add(top);
  const base = f.trim(w, 0.04, 0.12, 'chalk'); base.position.set(0, 0.01, d / 2); g.add(base);
  return g;
}
export const soccerGoal = goalDef({
  id: 'champ_soccer_goal', category: 'sports', label: 'Soccer Goal', description: 'Kick or throw a ball into the net to score (the mouth faces +Z).',
  size: [5, 2.4, 2], defaultTag: 'soccer', tags: ['soccer', 'net'],
  buildMesh: (part, kit) => goalFrame(kit, 5, 2.4, 2, C.chalk),
  colliders: () => [cyl(0.12, 2.4, [-2.5, 0, 1]), cyl(0.12, 2.4, [2.5, 0, 1]), box(5.18, 0.18, 0.18, [0, 2.22, 1]), box(5, 0.04, 2, [0, 2.14, 0]), box(5, 2.2, 0.1, [0, 0, -1.05]), box(0.1, 2.2, 2, [-2.55, 0, 0]), box(0.1, 2.2, 2, [2.55, 0, 0])],
  create: (part, ctx) => new Goal(part, ctx, { tag: 'soccer', label: 'GOAL!', zone: { x: 0, z: -0.1, hx: 2.4, hz: 0.85, y0: 0, hy: 1.12 } }),
});
export const hockeyNet = goalDef({
  id: 'champ_hockey_net', category: 'sports', label: 'Hockey Net', description: 'Small red-framed net: slap a puck (or anything) in. Mouth faces +Z.',
  size: [2, 1.3, 1.2], defaultTag: 'hockey', tags: ['hockey', 'puck', 'ice'],
  buildMesh: (part, kit) => goalFrame(kit, 1.9, 1.25, 1.1, C.track, 0.25),
  colliders: () => [box(2.1, 1.25, 0.1, [0, 0, -0.6]), box(0.1, 1.25, 1.1, [-1.0, 0, 0]), box(0.1, 1.25, 1.1, [1.0, 0, 0]), box(1.9, 0.04, 1.1, [0, 1.105, 0]), box(2.08, 0.18, 0.18, [0, 1.07, 0.55])],
  create: (part, ctx) => new Goal(part, ctx, { tag: 'hockey', label: 'SCORES!', zone: { x: 0, z: 0, hx: 0.9, hz: 0.5, y0: 0, hy: 0.6 } }),
});

// ------------------------------------------------------------------ basketball hoop (rim at 3.05 m, opens toward +Z)
const RIM = { r: 0.65, y: 3.09, z: 0.75, board: 3.95 };
class Hoop extends Goal {
  // shot assist: a ball the player throws roughly toward the hoop (within 10 m) gets a lob that drops through the rim.
  // Plain carry throws are flat line drives that can never reach a 3 m rim, so without this basketball could not score.
  step(dt, ctx) {
    super.step(dt, ctx); rollOffRim(this, RIM, ctx);
    if ((this.assistT = (this.assistT ?? 0) - dt) > 0) return; this.assistT = 0.03;
    const rim = this.world(0, 3.2, 0.75);
    const list = ctx.world?.entitiesInRadius?.(rim, 11, (e) => e.isProp && !e.carriedBy && e.thrownT > 1.2 && !((e._hoopShotAt ?? -9) > (ctx.time ?? 0) - 1.5) && (e.lastTouch === 'player' || e.lastTouch === ctx.player)) || [];
    for (const e of list) {
      const b = e.body; const dx = rim.x - e.pos.x, dz = rim.z - e.pos.z, d = Math.hypot(dx, dz), h = Math.hypot(b.vel.x, b.vel.z);
      e._hoopShotAt = ctx.time ?? 0; // once per throw
      if (d < 0.6 || d > 10 || h < 2 || (b.vel.x * dx + b.vel.z * dz) / (h * d) < 0.72 || (e.rec?.radius ?? 0.3) > 0.6) continue;
      const g = (e.gravity ?? 30) * (e.gravityScale ?? 1), T = 0.5 + d * 0.085, dy = rim.y - (e.pos.y + (e.rec?.radius ?? 0.3));
      b.vel.set(dx / T, (dy + 0.5 * g * T * T) / T, dz / T); b.grounded = false;
      safe(() => ctx.particles.burst('sparkle', e.pos.clone(), { count: 6, color: C.orange }));
    }
  }
  animate(dt) { const n = this.refs.net; if (n) { const k = this.celebT > 0 ? Math.sin(this.celebT * 30) * 0.15 * this.celebT : 0; n.scale.set(1 - k, 1 + k, 1 - k); } }
}
export const hoop = goalDef({
  id: 'champ_basketball_hoop', category: 'sports', label: 'Basketball Hoop', description: 'Throw a ball down through the rim for 2 points (swish!). Rim faces +Z.',
  size: [1.8, 3.95, 2.4], defaultTag: 'hoop', tags: ['basketball', 'dunk'], props: { points: 2, resetBall: false },
  buildMesh: (part, kit) => {
    const g = kit.group(); const f = F(kit);
    g.add(f.panel(0.9, 0.3, 0.9, 'dark', 0.1));
    const pl = kit.cyl(0.1, 0.12, 3.5, C.silver, 12); pl.position.z = -0.6; g.add(pl);
    const arm = kit.box(0.14, 0.14, 0.6, C.silver); arm.position.set(0, 3.2, -0.35); g.add(arm);
    const bb = kit.roundedBox(1.8, 1.1, 0.08, 0.04, C.chalk); bb.position.set(0, 2.85, 0); g.add(bb);
    const sq = kit.box(0.6, 0.45, 0.02, C.track); sq.position.set(0, 3.0, 0.05); g.add(sq); const sq2 = kit.box(0.5, 0.35, 0.03, C.chalk); sq2.position.set(0, 3.05, 0.05); g.add(sq2);
    const hoopRim = kit.torus(0.65, 0.04, C.orange); hoopRim.geometry.translate(0, -0.69, 0); hoopRim.rotation.x = Math.PI / 2; hoopRim.position.set(0, 3.05, 0.75); g.add(hoopRim);
    const net = kit.cyl(0.62, 0.45, 0.5, C.net, 12, { transparent: true, opacity: 0.55 }); net.geometry.translate(0, -0.5, 0); net.position.set(0, 3.05, 0.75); net.castShadow = false; g.add(net);
    g.userData.refs = { net }; return g;
  },
  colliders: () => [box(0.9, 0.3, 0.9), cyl(0.12, 3.5, [0, 0, -0.6]), box(1.8, 1.1, 0.12, [0, 2.85, 0]), ...rim(0.65, 0.08, 0.08, [0, 3.01, 0.75])],
  create: (part, ctx) => new Hoop(part, ctx, { tag: 'hoop', label: 'SWISH!', pts: 2, resetBall: false, zone: { x: 0, z: 0.75, hx: 0.5, hz: 0.5, y0: 2.6, hy: 0.32 }, accept: (e) => e.body.vel.y < 0.5 }),
});

// ------------------------------------------------------------------ end zone (walkable painted slab; carry or land a ball inside)
class EndZone extends Goal {
  step(dt, ctx) {
    super.step(dt, ctx);
    const p = this.player; if (!p || (this.pcool ?? 0) > this.t) return;
    toLocal(this, p.pos, _l); const z = this.cfg.zone;
    if (Math.abs(_l.x) > z.hx || Math.abs(_l.z) > z.hz || _l.y < -0.3 || _l.y > 3) return;
    const item = p.loadout?.carry?.item || p.carrying || null;
    let carrying = !!(item && item.isProp);
    if (!carrying) { const near = ctx.world?.entitiesInRadius?.(p.pos, 3, (e) => e.isProp && e.carriedBy && e.carriedBy !== null && (e.carriedBy === p || e.carriedBy?.isPlayer || e.carriedBy === p.loadout?.carry)) || []; carrying = near.length > 0; }
    if (carrying) { this.pcool = this.t + 4; this.fire(ctx, this.points, 'TOUCHDOWN!'); }
  }
}
export const endZone = goalDef({
  id: 'champ_end_zone', category: 'sports', label: 'End Zone', description: 'Carry a ball in (or land one) for a TOUCHDOWN worth 6. Walkable slab.',
  size: [8, 0.2, 4], defaultTag: 'touchdown', tags: ['football', 'touchdown', 'rugby'], props: { points: 6, resetBall: true },
  buildMesh: (part, kit) => {
    const g = kit.group(); const f = F(kit); g.add(f.panel(8, 0.2, 4, 'track', 0.04));
    for (let i = -3; i <= 3; i += 2) { const s = kit.box(0.9, 0.02, 3.4, i % 4 === 1 ? C.gold : C.chalk); s.position.set(i, 0.2, 0); s.castShadow = false; g.add(s); }
    g.add(chalkLine(kit, 8, 0.205, 0, 1.95, 0, 0.12)); g.add(chalkLine(kit, 8, 0.205, 0, -1.95, 0, 0.12));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = kit.roundedBox(0.2, 0.6, 0.2, 0.05, C.orange); p.position.set(sx * 3.9, 0.2, sz * 1.9); g.add(p); }
    return g;
  },
  colliders: () => [box(8, 0.2, 4)],
  create: (part, ctx) => new EndZone(part, ctx, { tag: 'touchdown', label: 'TOUCHDOWN!', pts: 6, hypeN: 16, trackCarried: true, zone: { x: 0, z: 0, hx: 4, hz: 2, y0: 0.1, hy: 1.5 } }),
});

// ------------------------------------------------------------------ bases + home plate (touch bases 1-2-3 in order, then home)
const runState = rewindTable(new WeakMap()); // ctx -> {next}
const runOf = (ctx) => { let r = runState.get(ctx); if (!r) { r = { next: 1 }; runState.set(ctx, r); } return r; };
class Base extends Mech {
  constructor(part, ctx) { super(part, ctx); this.order = Math.max(1, Math.min(3, num(part, 'order', 1) | 0)); this.lit = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    if (this.lit > 0) this.lit -= dt;
    const b = this.refs.bag; if (b) b.position.y = this.lit > 0 ? Math.abs(Math.sin(this.lit * 12)) * 0.08 : 0;
    const p = this.player; if (!p) return; const l = this.playerLocal();
    if (Math.abs(l.x) > 0.6 || Math.abs(l.z) > 0.6 || l.y < -0.3 || l.y > 1) return;
    const r = runOf(ctx);
    if (r.next === this.order) { r.next++; this.lit = 1; sfx(ctx, 'coin', this.pos, { pitch: 0.8 + this.order * 0.15 }); toast(ctx, ['', 'First base!', 'Second base!', 'Third base! Run home!'][this.order]); hypeScore(ctx, 3, ['', 'Safe', 'Safe', 'Triple'][this.order]); burst(ctx, 'sparkle', this.world(0, 0.5, 0), { count: 10, color: C.gold }); }
  }
}
export const base = { id: 'champ_base', category: 'sports', label: 'Base Bag', description: 'Touch bases in order (prop order 1, 2, 3), then step on Home Plate to score a run.', franchise: 'champ', tier: 0, tags: ['baseball', 'kickball', 'run', 'sports'],
  size: [1, 0.15, 1], scaleMode: 'none', props: { order: { type: 'number', label: 'Base number (1st, 2nd, 3rd...)', default: 1, min: 1, max: 9, step: 1 } },
  buildMesh: (part, kit) => { const g = kit.group(); const bag = kit.roundedBox(0.8, 0.15, 0.8, 0.06, C.chalk); bag.rotation.y = Math.PI / 4; const w = kit.group(bag); g.add(w); const n = num(part, 'order', 1); for (let i = 0; i < n; i++) { const d = kit.sphere(0.06, C.track); d.position.set((i - (n - 1) / 2) * 0.18, 0.13, 0); w.add(d); } g.userData.refs = { bag: w }; return g; },
  colliders: () => [box(0.8, 0.15, 0.8)], create: (part, ctx) => new Base(part, ctx) };
class HomePlate extends Mech {
  step(dt, ctx) {
    hypeTick(ctx, dt);
    const p = this.player; if (!p) return; const l = this.playerLocal();
    if (Math.abs(l.x) > 0.7 || Math.abs(l.z) > 0.7 || l.y < -0.3 || l.y > 1) return;
    const r = runOf(ctx); if (r.next !== 4) return; r.next = 1;
    champScore(ctx, this, { tag: str(this.part, 'tag', 'run'), pts: 1, label: 'HOME RUN!', hypeN: 18 });
  }
}
export const homePlate = { id: 'champ_home_plate', category: 'sports', label: 'Home Plate', description: 'After touching bases 1-2-3, step here to score a run.', franchise: 'champ', tier: 0, tags: ['baseball', 'run', 'sports', 'goal'],
  size: [1.2, 0.1, 1.2], scaleMode: 'none', props: { tag: { type: 'text', label: 'Score tag', default: 'run' } },
  buildMesh: (part, kit) => { const s = new THREE.Shape(); s.moveTo(-0.5, 0.3); s.lineTo(0.5, 0.3); s.lineTo(0.5, -0.1); s.lineTo(0, -0.5); s.lineTo(-0.5, -0.1); s.closePath(); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const m = kit.mesh(geo, C.chalk); const g = kit.group(m); const dirt = kit.cyl(1.1, 1.1, 0.03, C.clay, 24); dirt.position.y = -0.02; g.add(dirt); return g; },
  colliders: () => [box(1, 0.08, 1)], create: (part, ctx) => new HomePlate(part, ctx) };

// ------------------------------------------------------------------ bowling pin rack (spawns 10 pin props; counts falls; resets)
const PIN_SPOTS = (() => { const out = []; let row = 0; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) out.push([(i - r / 2) * 0.42, r * 0.38]); void row; return out; })();
class PinRack extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pins = []; this.spawned = false; this.downN = 0; this.firstDownT = -1; this.resetT = -1; this.resetDelay = num(part, 'resetDelay', 4); }
  spawnPins(ctx) {
    this.spawned = true;
    for (const [x, z] of PIN_SPOTS) {
      const w = this.world(x, 0.2, z + 0.4);
      const e = safe(() => ctx.spawn('champ_bowling_pin', { pos: [w.x, w.y, w.z], yawRad: this.yaw }));
      if (e) this.pins.push({ e, home: w.clone(), down: false });
    }
  }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    if (!this.spawned) { this.spawnPins(ctx); return; }
    this.knock(ctx);
    let newly = 0, moving = false;
    for (const s of this.pins) {
      const e = s.e; if (!e || e.alive === false) continue;
      const sp = e.body ? Math.hypot(e.body.vel.x, e.body.vel.z) : 0; if (sp > 0.3 || e.carriedBy) moving = true;
      if (!s.down) {
        const d = Math.hypot(e.pos.x - s.home.x, e.pos.z - s.home.z);
        if (d > 0.3 || e.pos.y < s.home.y - 0.5 || e.carriedBy) { s.down = true; newly++; const n = e.spinNode; if (n) { n.rotation.x = Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1); n.position.y = 0.16; } }
      }
    }
    if (newly) {
      if (this.firstDownT < 0) this.firstDownT = this.t;
      this.downN += newly; safe(() => ctx.objectives?.report?.('pins', { tag: str(this.part, 'tag', 'pins'), n: newly, by: this }));
      sfx(ctx, 'clang', this.pos, { pitch: 1.6, volume: 0.6 }); burst(ctx, 'star', this.world(0, 0.6, 0.9), { count: 4 * newly });
      safe(() => ctx.game?.score?.add?.('player', newly, 'pins'));
    }
    if (this.firstDownT >= 0 && this.resetT < 0 && (!moving || this.t - this.firstDownT > 6) && this.t - this.firstDownT > 1.2) {
      const all = this.downN >= this.pins.length && this.t - this.firstDownT < 4.5;
      if (all) champScore(ctx, this, { tag: 'strike', pts: 0, label: 'STRIKE!', hypeN: 25, objective: 'pins_strike', pos: this.world(0, 0.5, 0.8) });
      else if (this.downN > 0) { toast(ctx, `${this.downN} pin${this.downN > 1 ? 's' : ''}!`); hypeScore(ctx, this.downN, 'Pins'); }
      this.resetT = this.t + this.resetDelay;
    }
    if (this.resetT >= 0 && this.t >= this.resetT) this.resetPins();
    const sw = this.refs.sweep; if (sw) sw.position.y = this.resetT >= 0 ? 0.9 + Math.max(0, (this.resetT - this.t) / this.resetDelay) * 0.6 : 1.5;
  }
  // props don't collide with each other, so the rack resolves ball -> pin and pin -> pin hits itself
  knock(ctx) {
    const c = this.world(0, 0.4, 0);
    const movers = ctx.world?.entitiesInRadius?.(c, 3, (e) => e.isProp && !e.carriedBy && e.body && (e.body.vel.x * e.body.vel.x + e.body.vel.z * e.body.vel.z) > 2) || [];
    for (const m of movers) {
      const mr = m.rec?.radius ?? 0.3, mv = m.body.vel, sp = Math.hypot(mv.x, mv.z), pin = m.rec?.id === 'champ_bowling_pin';
      for (const s of this.pins) {
        const e = s.e; if (!e || e === m || e.alive === false || e.carriedBy) continue;
        const dx = e.pos.x - m.pos.x, dz = e.pos.z - m.pos.z, d = Math.hypot(dx, dz);
        if (d > mr + 0.17 || Math.abs(e.pos.y - m.pos.y) > 0.8 || (e._knockBy === m && e._knockT > this.t)) continue;
        e._knockBy = m; e._knockT = this.t + 0.4;
        const nx = d > 1e-3 ? dx / d : mv.x / sp, nz = d > 1e-3 ? dz / d : mv.z / sp, k = Math.min(9, sp * (pin ? 0.7 : 1.1));
        e.body.vel.set(nx * k * 0.6 + mv.x / sp * k * 0.5, 2 + k * 0.25, nz * k * 0.6 + mv.z / sp * k * 0.5); e.body.grounded = false; e.wake?.(); e.sleepT = 0; e.lastTouch = m.lastTouch;
        if (!pin) { const keep = Math.max(0.7, 1 - 0.25 / Math.max(1, (m.mass ?? 1))); mv.x *= keep; mv.z *= keep; } else { mv.x *= 0.6; mv.z *= 0.6; }
      }
    }
  }
  resetPins() {
    this.resetT = -1; this.firstDownT = -1; this.downN = 0;
    for (const s of this.pins) {
      const e = s.e; if (!e || e.alive === false || e.carriedBy) continue;
      s.down = false; e.body.vel.set(0, 0, 0); e.setPose(s.home.clone()); const n = e.spinNode; if (n) { n.rotation.set(0, 0, 0); n.position.y = 0.05; }
    }
    sfx(this.ctx, 'switch', this.pos);
  }
}
export const pinRack = { id: 'champ_pin_rack', category: 'sports', label: 'Bowling Pin Rack', description: 'Sets up 10 bowling pins in play. Knocked pins count for "pins" objectives; resets itself. Faces -Z toward the bowler.', franchise: 'champ', tier: 0, tags: ['bowling', 'pins', 'strike', 'goal', 'sports'],
  size: [2.4, 2.2, 2.4], scaleMode: 'none', props: { tag: { type: 'text', label: 'Score tag', default: 'pins' }, resetDelay: { type: 'number', label: 'Reset pins after (s)', default: 4, min: 1, max: 20, step: 0.5 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const f = F(kit);
    g.add(f.panel(2.4, 0.2, 2.4, 'wood', 0.04));
    const lip = kit.wedge(2.4, 0.2, 0.8, C.wood); lip.position.z = -1.6; g.add(lip);
    for (const [x, z] of PIN_SPOTS) { const d = kit.cyl(0.12, 0.12, 0.02, C.track, 12); d.position.set(x, 0.2, z + 0.4 - 1.2 + 0.6); g.add(d); }
    for (const sx of [-1, 1]) { const p = f.panel(0.2, 2.2, 2.4, 'dark', 0.05); p.position.x = sx * 1.3; g.add(p); }
    const back = f.panel(2.8, 2.2, 0.2, 'dark', 0.05); back.position.z = 1.3; g.add(back);
    const sweep = kit.group(f.panel(2.4, 0.5, 0.1, 'gold', 0.04)); sweep.position.set(0, 1.5, -1.1); g.add(sweep);
    const sign = f.panel(2.8, 0.5, 0.15, 'track', 0.05); sign.position.set(0, 2.2, 1.2); g.add(sign);
    for (let i = 0; i < 5; i++) { const b = kit.sphere(0.07, C.gold, { emissive: 0x664400 }); b.position.set(-1 + i * 0.5, 2.35, 1.1); g.add(b); }
    g.userData.refs = { sweep }; return g;
  },
  // the low lip ramp in front lets rolled balls climb the 0.2 m deck instead of bouncing off its edge
  colliders: () => [box(2.4, 0.2, 2.4), ramp(2.4, 0.2, 0.8, [0, 0, -1.6]), box(0.2, 2.2, 2.4, [-1.3, 0, 0]), box(0.2, 2.2, 2.4, [1.3, 0, 0]), box(2.8, 2.2, 0.2, [0, 0, 1.3])],
  create: (part, ctx) => new PinRack(part, ctx) };

// ------------------------------------------------------------------ golf hole + flag
class GolfHole extends Goal {
  scoreProp(e, ctx) {
    const strokes = e._champStrokes | 0;
    this.fire(ctx, this.points, strokes <= 1 ? 'HOLE IN ONE!' : 'IN THE CUP!');
    if (strokes <= 1) hypeScore(ctx, 20, 'Hole in One');
    e._champStrokes = 0;
    e.body.vel.set(0, 0, 0); e.setPose(this.world(0, -0.15, 0));
    this.resets.push({ e, t: 1.4 });
  }
  animate(dt) { const fl = this.refs.flag; if (fl) fl.rotation.y = Math.sin(this.t * 3) * 0.25 + (this.celebT > 0 ? this.celebT * 6 : 0); }
}
export const golfHole = goalDef({
  id: 'champ_golf_hole', category: 'sports', label: 'Golf Hole', description: 'Putting green with cup and flag. Roll a ball in slowly to sink it.',
  size: [3, 2.2, 3], defaultTag: 'golf', tags: ['golf', 'putt', 'minigolf'], props: { resetBall: true },
  buildMesh: (part, kit) => {
    const g = kit.group(); const gr = kit.cyl(1.5, 1.55, 0.12, 0x4fc95c, 32); g.add(gr);
    const fr = kit.cyl(1.56, 1.6, 0.1, C.turfDark, 32); g.add(fr);
    const cup = kit.cyl(0.17, 0.17, 0.02, C.black, 18); cup.position.y = 0.12; g.add(cup);
    const ring = kit.torus(0.17, 0.02, C.chalk); ring.rotation.x = Math.PI / 2; ring.geometry.translate(0, -0.19, 0); ring.position.y = 0.13; g.add(ring);
    const pl = pole(kit, 2.1, 0.025, C.chalk, C.chalk, 1); pl.position.y = 0.1; g.add(pl);
    const flag = kit.group(); const cloth = kit.box(0.6, 0.38, 0.02, C.track); cloth.position.set(0.3, 0, 0); flag.add(cloth); const n = kit.box(0.14, 0.14, 0.03, C.chalk); n.position.set(0.3, 0.12, 0); flag.add(n); flag.position.y = 1.75; g.add(flag);
    g.userData.refs = { flag }; return g;
  },
  // round green whose rim slopes down to the ground, so putted balls (radius 0.1) roll up onto it instead of bouncing off a 12 cm step
  colliders: () => [cyl(0.025, 2.1, [0, 0.1, 0]), surface(3.1, 0.12, 3.1, (u, v) => Math.max(0, Math.min(1, (1 - Math.hypot(u, v)) / 0.16)))],
  create: (part, ctx) => new GolfHole(part, ctx, { tag: 'golf', label: 'IN THE CUP!', resetBall: true, hypeN: 12, zone: { x: 0, z: 0, hx: 0.24, hz: 0.24, y0: 0, hy: 0.4 }, accept: (e) => Math.hypot(e.body.vel.x, e.body.vel.z) < 7 && (e.rec?.radius ?? 1) < 0.5 }),
});

// ------------------------------------------------------------------ archery target (arrows / projectiles / props through the face)
class Target extends Goal {
  step(dt, ctx) {
    super.step(dt, ctx);
    const wb = this.refs.board; if (wb) wb.rotation.x = this.celebT > 0 ? Math.sin(this.celebT * 25) * 0.05 * this.celebT : 0;
    const c = this.world(0, 1.5, 0);
    const list = ctx.world?.entitiesInRadius?.(c, 2.2, (e) => (e.isProjectile && e.fromPlayer) && e.alive !== false && !e._champScored) || [];
    for (const e of list) {
      toLocal(this, e.pos, _l); const ly = _l.y + (e.rec?.radius ?? 0.1) - 1.5;
      if (Math.abs(_l.z) > 0.45) continue; const r = Math.hypot(_l.x, ly); if (r > 1.0) continue;
      e._champScored = true; const ring = r < 0.2 ? 10 : r < 0.4 ? 8 : r < 0.6 ? 6 : r < 0.8 ? 4 : 2;
      this.fire(ctx, ring, ring === 10 ? 'BULLSEYE!' : `${ring} points!`);
      if (ring === 10) hypeScore(ctx, 10, 'Bullseye');
      safe(() => e.impact?.(this, e.pos.clone(), null));
    }
  }
}
export const archeryTarget = goalDef({
  id: 'champ_archery_target', category: 'sports', label: 'Archery Target', description: 'Ringed target (faces +Z). Arrows and shots score by ring: 10 for a bullseye. Balls through the face score 2.',
  size: [2.2, 2.6, 1], defaultTag: 'target', tags: ['archery', 'bullseye'], props: { resetBall: false },
  buildMesh: (part, kit) => {
    const g = kit.group(); for (const sx of [-1, 1]) { const l = kit.cyl(0.06, 0.06, 2.6, C.wood, 8); l.rotation.x = -0.15; l.position.set(sx * 0.7, 0, -0.25); g.add(l); }
    const board = kit.group(); const cols = [C.chalk, C.black, C.foam, C.track, C.gold];
    for (let i = 0; i < 5; i++) { const r = 1.0 - i * 0.2; const d = kit.cyl(r, r, 0.12 + i * 0.02, cols[i], 28); d.geometry.translate(0, -(0.12 + i * 0.02) / 2, 0); d.rotation.x = Math.PI / 2; d.position.z = 0.02 * i; board.add(d); }
    board.position.y = 1.5; g.add(board); g.userData.refs = { board }; return g;
  },
  colliders: () => [cyl(0.08, 2.4, [-0.7, 0, -0.3]), cyl(0.08, 2.4, [0.7, 0, -0.3])],
  create: (part, ctx) => new Target(part, ctx, { tag: 'target', label: 'ON TARGET!', resetBall: false, pts: 2, zone: { x: 0, z: 0, hx: 0.75, hz: 0.25, y0: 0.8, hy: 0.7 } }),
});

// ------------------------------------------------------------------ dunk tank (hit the bullseye arm -> the dummy splashes)
class DunkTank extends Mech {
  constructor(part, ctx) { super(part, ctx); this.dropT = 0; this.cool = 0; }
  step(dt, ctx) {
    hypeTick(ctx, dt);
    if (this.cool > 0) this.cool -= dt;
    const seat = this.refs.seat, dummy = this.refs.dummy;
    if (this.dropT > 0) { this.dropT -= dt; const k = Math.min(1, (3 - this.dropT) * 4); if (seat) seat.rotation.x = -k * 1.3; if (dummy) dummy.position.y = 2.1 - k * 1.5; if (this.dropT <= 0) { if (seat) seat.rotation.x = 0; if (dummy) dummy.position.y = 2.1; this.setColEnabled(4, true); } return; }
    if (dummy) dummy.rotation.z = Math.sin(this.t * 3) * 0.15; // taunting wobble
    if (this.cool > 0) return;
    const c = this.world(1.7, 1.6, 0.4);
    const list = ctx.world?.entitiesInRadius?.(c, 0.9, (e) => ((e.isProjectile && e.fromPlayer) || (e.isProp && !e.carriedBy)) && e.alive !== false) || [];
    if (!list.length) return;
    const e = list[0]; if (e.isProp && Math.hypot(e.body.vel.x, e.body.vel.y, e.body.vel.z) < 3) return;
    if (e.isProjectile) safe(() => e.impact?.(this, e.pos.clone(), null));
    this.dropT = 3; this.cool = 4; this.setColEnabled(4, false);
    burst(ctx, 'splash', this.world(0, 1.4, 0), { count: 30, speed: 6 }); sfx(ctx, 'splash', this.pos);
    champScore(ctx, this, { tag: str(this.part, 'tag', 'dunk'), pts: 1, label: 'DUNKED!', hypeN: 14, pos: this.world(0, 1, 0) });
  }
}
export const dunkTank = { id: 'champ_dunk_tank', category: 'sports', label: 'Dunk Tank', description: 'Hit the bullseye on the side arm (ball or shot) to drop the dummy into the water. Stand on the seat yourself if you dare!', franchise: 'champ', tier: 1, tags: ['dunk', 'target', 'carnival', 'sports', 'goal'],
  size: [3.6, 2.8, 2.2], scaleMode: 'none', props: { tag: { type: 'text', label: 'Score tag', default: 'dunk' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const f = F(kit);
    const glass = kit.box(2.2, 1.4, 2.0, 0x7fd0ff, { transparent: true, opacity: 0.35 }); glass.castShadow = false; g.add(glass);
    const water = kit.box(2.1, 1.1, 1.9, 0x3aa0ff, { transparent: true, opacity: 0.6 }); water.castShadow = false; g.add(water);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = f.panel(0.14, 1.5, 0.14, 'track', 0.04); p.position.set(sx * 1.08, 0, sz * 0.98); g.add(p); }
    const top = f.trim(2.3, 0.1, 0.1, 'gold'); top.position.set(0, 1.45, 1.0); g.add(top); const top2 = top.clone(); top2.position.z = -1.0; g.add(top2);
    const seatPiv = kit.group(); const seat = f.panel(1.0, 0.12, 0.6, 'foam', 0.04); seat.position.z = 0.3; seatPiv.add(seat); seatPiv.position.set(0, 2.0, -0.3); g.add(seatPiv);
    const cage = kit.group(); for (const sx of [-1, 1]) { const b = kit.cyl(0.03, 0.03, 1.4, C.silver, 6); b.position.set(sx * 0.6, 1.5, -0.6); cage.add(b); } const cb = kit.cyl(0.03, 0.03, 1.2, C.silver, 6); cb.rotation.z = Math.PI / 2; cb.position.set(0.6, 2.9, -0.6); cage.add(cb); g.add(cage);
    const dummy = kit.group(); const body = kit.capsule(0.26, 0.35, C.yellow); dummy.add(body); const head = kit.sphere(0.24, C.skin); head.position.y = 0.8; dummy.add(head); const e = kit.eyes(0.07, 0.09); e.position.set(0, 1.04, 0.2); dummy.add(e); const hat = kit.cyl(0.2, 0.24, 0.12, C.track, 12); hat.position.y = 1.18; dummy.add(hat);
    dummy.position.set(0, 2.1, 0); g.add(dummy);
    const arm = kit.box(0.9, 0.08, 0.08, C.silver); arm.position.set(1.4, 1.6, 0.4); g.add(arm);
    const tgt = kit.group(); for (let i = 0; i < 3; i++) { const r = 0.45 - i * 0.14; const d = kit.cyl(r, r, 0.06 + i * 0.02, [C.chalk, C.track, C.gold][i], 20); d.rotation.x = Math.PI / 2; d.position.z = i * 0.02; tgt.add(d); } tgt.position.set(1.85, 1.6, 0.4); g.add(tgt);
    g.userData.refs = { seat: seatPiv, dummy }; return g;
  },
  colliders: () => [box(2.2, 0.2, 2.0), box(0.1, 1.4, 2.0, [-1.1, 0, 0]), box(0.1, 1.4, 2.0, [1.1, 0, 0]), box(2.2, 1.4, 0.1, [0, 0, -1.0]), box(1.0, 0.12, 0.6, [0, 2.0, 0]), waterVolume(2.0, 1.2, 1.8, [0, 0.2, 0]), box(2.2, 1.4, 0.1, [0, 0, 1.0])],
  create: (part, ctx) => new DunkTank(part, ctx) };

// ------------------------------------------------------------------ volleyball net (props over the top score "Over!")
class VolleyNet extends Goal {
  step(dt, ctx) {
    super.step(dt, ctx);
    const list = ctx.world?.entitiesInRadius?.(this.pos, 8 * this.scale.x, (e) => e.isProp && !e.carriedBy) || [];
    this.sides = this.sides || new WeakMap();
    for (const e of list) {
      toLocal(this, e.pos, _l); if (Math.abs(_l.x) > 4.2) continue;
      const s = _l.z > 0 ? 1 : -1, prev = this.sides.get(e); this.sides.set(e, s);
      if (prev === -1 && s === 1 && _l.y > 2.0 && (e.lastTouch === 'player' || e.lastTouch === ctx.player)) { this.fire(ctx, 1, 'OVER THE NET!'); }
    }
  }
}
export const volleyNet = goalDef({
  id: 'champ_volleyball_net', category: 'sports', label: 'Volleyball Net', description: 'Net between two poles. Knock a ball over it from the -Z side to score. Blocks props below 2.4 m.',
  size: [8.4, 2.6, 0.4], defaultTag: 'volley', tags: ['volleyball', 'net', 'beach'], props: { resetBall: false },
  buildMesh: (part, kit) => {
    const g = kit.group(); for (const sx of [-1, 1]) { const p = pole(kit, 2.6, 0.07, C.chalk, C.foam, 5); p.position.x = sx * 4.1; g.add(p); const b = kit.cyl(0.25, 0.3, 0.12, C.navy, 12); b.position.x = sx * 4.1; g.add(b); }
    const n = netGrid(kit, 8.2, 0.9, 0.22, C.net, 0.02); n.position.y = 1.5; g.add(n);
    const tape = kit.box(8.2, 0.1, 0.04, C.chalk); tape.position.y = 2.38; g.add(tape); const tb = kit.box(8.2, 0.06, 0.04, C.chalk); tb.position.y = 1.5; g.add(tb);
    return g;
  },
  colliders: () => [cyl(0.1, 2.6, [-4.1, 0, 0]), cyl(0.1, 2.6, [4.1, 0, 0]), box(8.2, 0.9, 0.1, [0, 1.5, 0])],
  create: (part, ctx) => new VolleyNet(part, ctx, { tag: 'volley', label: 'OVER!', resetBall: false, zone: { x: 0, z: 0, hx: 0.01, hz: 0.01, y0: -9, hy: 0 } }),
});

// ------------------------------------------------------------------ cricket wickets
class Wickets extends Goal {
  scoreProp(e, ctx) { this.fire(ctx, this.points, 'HOWZAT!'); this.fallT = 3; }
  animate(dt) {
    const b = this.refs.bails; if (!b) return;
    if (this.fallT > 0) { this.fallT -= dt; const k = Math.min(1, (3 - this.fallT) * 3); b.position.y = 0.82 + Math.sin(k * Math.PI) * 0.5; b.rotation.z = k * 2; b.position.x = k * 0.4; }
    else { b.position.set(0, 0.82, 0); b.rotation.z = 0; }
  }
}
export const wickets = goalDef({
  id: 'champ_cricket_wickets', category: 'sports', label: 'Cricket Wickets', description: 'Three stumps and two bails. Hit them with a ball: HOWZAT!',
  size: [0.8, 1, 0.4], defaultTag: 'wicket', tags: ['cricket', 'stumps'], props: { resetBall: false },
  buildMesh: (part, kit) => { const g = kit.group(); for (const x of [-0.14, 0, 0.14]) { const s = kit.cyl(0.03, 0.03, 0.8, 0xf0d6a8, 8); s.position.x = x; g.add(s); } const bails = kit.group(); for (const x of [-0.07, 0.07]) { const b = kit.cyl(0.018, 0.018, 0.13, C.wood, 6); b.rotation.z = Math.PI / 2; b.position.set(x + 0.065, 0, 0); bails.add(b); } bails.position.y = 0.82; g.add(bails); g.userData.refs = { bails }; return g; },
  colliders: () => [box(0.36, 0.84, 0.08)],
  create: (part, ctx) => new Wickets(part, ctx, { tag: 'wicket', label: 'HOWZAT!', resetBall: false, zone: { x: 0, z: 0, hx: 0.4, hz: 0.35, y0: 0, hy: 0.5 } }),
});

// ------------------------------------------------------------------ curling house (stones resting inside score by ring)
class House extends Goal {
  step(dt, ctx) {
    hypeTick(ctx, dt); this.t2 = (this.t2 || 0) + dt; if (this.t2 < 0.25) return; this.t2 = 0;
    const list = ctx.world?.entitiesInRadius?.(this.pos, 2.2 * this.scale.x, (e) => e.isProp && !e.carriedBy && e.alive !== false) || [];
    for (const e of list) {
      const sp = Math.hypot(e.body.vel.x, e.body.vel.z); if (sp > 0.2) { this.cool.delete(e); continue; }
      if (this.cool.has(e)) continue; this.cool.set(e, 1);
      const r = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) / this.scale.x; if (r > 1.9) continue;
      const pts = r < 0.35 ? 3 : r < 1.1 ? 2 : 1; this.fire(ctx, pts, pts === 3 ? 'BUTTON!' : 'IN THE HOUSE!');
    }
  }
}
export const curlingHouse = goalDef({
  id: 'champ_curling_house', category: 'sports', label: 'Curling House', description: 'Ice target rings. Props (curling stones!) that come to rest inside score 1-3 by ring.',
  size: [4, 0.1, 4], defaultTag: 'curling', tags: ['curling', 'ice', 'target'], props: { resetBall: false },
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(2, 2, 0.06, C.ice, 32)); for (const [i, [r, c]] of [[1.85, C.foam], [1.3, C.chalk], [0.75, C.track], [0.3, C.chalk]].entries()) { const d = kit.cyl(r, r, 0.02, c, 32); d.position.y = 0.06 + i * 0.006; /* stepped: no z-fight */ d.castShadow = false; g.add(d); } return g; },
  colliders: () => [cyl(2, 0.06, [0, 0, 0], { ice: true })],
  create: (part, ctx) => new House(part, ctx, { tag: 'curling', resetBall: false, zone: { x: 0, z: 0, hx: 2, hz: 2, y0: 0, hy: 0.5 } }),
});

// ------------------------------------------------------------------ trick ring of fire (player or props through the ring)
class TrickRing extends Goal {
  constructor(part, ctx, cfg) { super(part, ctx, cfg); this.pside = 0; this.pcool = 0; this.fireRing = bool(part, 'fire', true); }
  step(dt, ctx) {
    super.step(dt, ctx);
    const r = this.refs.ring; if (r) r.rotation.z += dt * 0.8;
    if (this.fireRing && ((this.ft = (this.ft || 0) - dt) <= 0)) { this.ft = 0.12; const a = this.t * 5; burst(ctx, 'ember', this.world(Math.cos(a) * 1.5, 2.2 + Math.sin(a) * 1.5, 0), { count: 1, size: 0.6 }); }
    const p = this.player; if (!p) return; const l = this.playerLocal();
    const s = l.z > 0 ? 1 : -1; const rr = Math.hypot(l.x, l.y + 0.8 - 2.2);
    if (this.pside && s !== this.pside && rr < 1.35 && this.t > this.pcool) { this.pcool = this.t + 1; this.fire(ctx, this.points, this.fireRing ? 'RING OF FIRE!' : 'THREADED IT!'); hypeScore(ctx, 8, 'Trick'); }
    this.pside = s;
  }
}
export const trickRing = goalDef({
  id: 'champ_trick_ring', category: 'sports', label: 'Trick Ring of Fire', description: 'Floating ring (centre 2.2 m up). Jump, launch or throw through it to score a trick + Hype. Prop fire=false for a plain hoop.',
  size: [3.4, 3.8, 0.4], defaultTag: 'trick', tags: ['trick', 'stunt', 'hype', 'fire'], props: { fire: true, resetBall: false },
  buildMesh: (part, kit) => {
    const g = kit.group(); const fire = bool(part, 'fire', true);
    const ring = kit.group(); const t = kit.torus(1.5, 0.12, fire ? C.orange : C.gold, { emissive: fire ? 0xa03000 : 0x664400 }); t.geometry.translate(0, -1.62, 0); ring.add(t);
    if (fire) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const fl = kit.cone(0.13, 0.4, C.yellow, 6, { emissive: 0xff8800 }); fl.position.set(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0); fl.rotation.z = a - Math.PI / 2; fl.castShadow = false; ring.add(fl); }
    ring.position.y = 2.2; g.add(ring);
    const post = kit.cyl(0.08, 0.1, 0.65, C.silver, 8); g.add(post); const foot = kit.cyl(0.4, 0.45, 0.1, C.dark ?? C.black, 14); g.add(foot);
    g.userData.refs = { ring }; return g;
  },
  colliders: () => [cyl(0.1, 0.65)],
  create: (part, ctx) => new TrickRing(part, ctx, { tag: 'trick', label: 'TRICK!', resetBall: false, hypeN: 10, zone: { x: 0, z: 0, hx: 1.0, hz: 0.25, y0: 1.2, hy: 1.0 } }),
});

// ------------------------------------------------------------------ confetti cannon (fires on any score, or on its channel)
class Confetti extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.ch = str(part, 'channel', ''); this.off = null; try { this.off = ctx.events?.on?.('score', () => this.pop()); this.off2 = ctx.events?.on?.('champScore', () => this.pop()); } catch (e) {} }
  onSignal(ch, on) { if (on && ch === this.ch) this.pop(); }
  pop() {
    if (this.cd > 0 || !this.alive) return; this.cd = 0.8; this.kick = 1;
    const p = this.world(0, 1.6, 0.3); burst(this.ctx, 'confetti', p, { count: 50, speed: 9 }); burst(this.ctx, 'sparkle', p, { count: 12, color: C.gold }); sfx(this.ctx, 'cannon', p, { volume: 0.5 });
  }
  step(dt) { hypeTick(this.ctx, dt); if (this.cd > 0) this.cd -= dt; const b = this.refs.barrel; if (b) { this.kick = Math.max(0, (this.kick || 0) - dt * 4); b.position.y = 0.5 - this.kick * 0.15; } }
  dispose() { try { this.off?.(); this.off2?.(); } catch (e) {} }
}
export const confettiCannon = { id: 'champ_confetti_cannon', category: 'sports', label: 'Goal Confetti Cannon', description: 'Party popper that blasts confetti whenever anyone scores (or on its signal channel).', franchise: 'champ', tier: 0, tags: ['party', 'celebrate', 'score', 'sports'],
  size: [1, 1.8, 1], scaleMode: 'uniform', props: { channel: { type: 'text', label: 'Also pops when channel turns on (A-H, blank = none)', default: '' } },
  buildMesh: (part, kit) => { const g = kit.group(); const f = F(kit); g.add(f.panel(0.9, 0.5, 0.9, 'dark', 0.12)); const b = kit.group(); const t = kit.cyl(0.25, 0.32, 1.1, C.gold, 14, { emissive: 0x442200 }); t.rotation.x = -0.35; b.add(t); for (let i = 0; i < 3; i++) { const s = kit.cyl(0.33 - i * 0.02, 0.33 - i * 0.02, 0.06, [C.track, C.foam, C.chalk][i], 14); s.rotation.x = -0.35; s.position.set(0, 0.25 + i * 0.3, 0.09 + i * 0.1); b.add(s); } b.position.y = 0.5; g.add(b); g.userData.refs = { barrel: b }; return g; },
  colliders: () => [box(0.9, 0.5, 0.9)], create: (part, ctx) => new Confetti(part, ctx) };

export const GOALS = [soccerGoal, hockeyNet, hoop, endZone, base, homePlate, pinRack, golfHole, archeryTarget, dunkTank, volleyNet, wickets, curlingHouse, trickRing, confettiCannon];

// fern Wave 4 bosses (franchises_A.md 7.3): Queen Carnivine (mini-boss: three mouths take turns, climb her vine to the bud)
// and Mount Thunder (boss: a grumpy volcano; dodge marked lava bombs and plug its three vents with Round Boulders).
// Both are rooted set-pieces (Mech), so their attacks run on a fixed clock: the same fight every attempt.
import * as THREE from 'three';
import { Mech, num, bool, str, sfx, burst, toast, shake, getPlayer, spawnPart, hurtPlayer, despawn, toLocal } from '../../parts/mech_util.js';
import { cyl, box, sensorCyl } from '../../collision/shapes.js';
import { FERN, F_, frond } from './models.js';
import { roar } from './pecking.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const NP = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const BP = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const TP = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const climbRope = (r, h, offset) => ({ shape: 'cyl', offset, radius: r, h, climb: 'rope', flags: { solid: false, sensor: true, climb: 'rope', camIgnore: true } });

function bar(ctx, ent, show) {
  try {
    if (show) ctx.bossBar?.show?.(ent.bossName, Math.max(0, ent.hp), ent.maxHp, { entity: ent, color: '#7fd34a', subtitle: ent.bossSubtitle, phases: ent.bossPhases });
    else ctx.bossBar?.update?.(Math.max(0, ent.hp), ent.maxHp);
  } catch (e) { /* no HUD headless */ }
  try { ctx.events?.emit?.('boss', { entity: ent, label: ent.bossName, hp: Math.max(0, ent.hp), maxHp: ent.maxHp }); } catch (e) { /* ignore */ }
}
function setFlag(ctx, part, d) { const f = str(part, 'flag', d); if (!f) return; try { ctx.rules?.flags?.set?.(f, true); } catch (e) { /* ignore */ } }
function reward(ctx, p, n = 8, star = true) {
  burst(ctx, 'confetti', p.clone().setY(p.y + 2), { count: 40 });
  if (star) spawnPart(ctx, 'goal_star', p.clone().setY(p.y + 1), 0, { pop: true });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; spawnPart(ctx, 'fern_amber_coin', p.clone().setY(p.y + 1.5), 0, {}, [Math.sin(a) * 4, 9, Math.cos(a) * 4]); }
}
// player falling onto a point (stomp test for parts that are not actors)
function stompOn(p, pt, r = 1, h = 1.3) {
  if (!p) return false; const dy = p.pos.y - pt.y;
  return (p.vel?.y ?? 0) < 0.5 && dy > -0.1 && dy < h && Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z) < r;
}

// ================================================================== MINI-BOSS: Queen Carnivine
// Three mouths on long necks ring her trunk. One at a time a mouth rears (glows), locks your spot and lunges; a mouth that misses
// is stuck in the dirt for a moment: stomp its head to wilt it. With all three wilted her crown bud opens: climb the side vine
// to the leaf crown and stomp the bud.
const QUEEN_R = 2.4, CROWN_Y = 6.2, MOUTHS = 3;
class QueenCarnivine extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.bossName = 'Queen Carnivine'; this.bossSubtitle = 'Mother of the Snapping Garden'; this.bossPhases = 2;
    this.maxHp = MOUTHS + 1; this.hp = this.maxHp; this.awake = false; this.done = false;
    this.mouths = Array.from({ length: MOUTHS }, (_, i) => ({ i, alive: true, state: 'idle', t: 0, tgt: new THREE.Vector3(), cur: new THREE.Vector3(), wilt: 0 }));
    this.turn = 0; this.cd = 1.6; this.bud = 0;
    for (const m of this.mouths) this.rest(m, m.cur);
  }
  rest(m, out) { const a = (m.i / MOUTHS) * TAU + this.yaw; return out.set(this.pos.x + Math.sin(a) * QUEEN_R, this.pos.y + 2.4, this.pos.z + Math.cos(a) * QUEEN_R); }
  get pace() { const alive = this.mouths.filter((m) => m.alive).length; return alive >= 3 ? 1 : alive === 2 ? 1.25 : 1.55; }
  step(dt) {
    const ctx = this.ctx, p = getPlayer(ctx);
    if (this.done) { this.bud = Math.min(1, this.bud + dt); this.pose(dt); return; }
    if (!this.awake) { if (p && p.pos.distanceTo(this.pos) < num(this.part, 'arena', 14)) { this.awake = true; bar(ctx, this, true); toast(ctx, 'Queen Carnivine: stomp a mouth when it misses!'); sfx(ctx, 'roar', this.pos.clone(), { pitch: 1.4 }); } this.pose(dt); return; }
    const alive = this.mouths.filter((m) => m.alive);
    // pick the next mouth on the clock
    if (alive.length && !alive.some((m) => m.state !== 'idle')) {
      if ((this.cd -= dt) <= 0) { const m = alive[this.turn++ % alive.length]; m.state = 'rear'; m.t = 0; this.cd = 1.2 / this.pace; }
    }
    for (const m of this.mouths) {
      m.t += dt * this.pace; const home = this.rest(m, _b);
      if (!m.alive) { m.wilt = Math.min(1, m.wilt + dt); m.cur.lerp(_a.copy(home).setY(this.pos.y + 0.6), Math.min(1, dt * 3)); continue; }
      switch (m.state) {
        case 'rear':
          m.cur.lerp(_a.copy(home).setY(this.pos.y + 3.6), Math.min(1, dt * 5));
          if (p) { m.tgt.set(p.pos.x, this.pos.y + 0.55, p.pos.z); _a.subVectors(m.tgt, this.pos).setY(0); const d = _a.length(); if (d > 6) _a.multiplyScalar(6 / d); if (d < 1.6) _a.setLength(1.6); m.tgt.set(this.pos.x + _a.x, this.pos.y + 0.55, this.pos.z + _a.z); }
          if (m.t > 0.9) { m.state = 'snap'; m.t = 0; sfx(ctx, 'crusher', m.cur.clone(), { pitch: 1.3 }); }
          break;
        case 'snap':
          m.cur.lerp(m.tgt, Math.min(1, dt * 14));
          if (p && m.t < 0.35 && Math.hypot(p.pos.x - m.cur.x, p.pos.z - m.cur.z) < 1.1 && Math.abs(p.pos.y - m.cur.y) < 1.4) hurtPlayer(ctx, m.cur, { knockback: 9 });
          if (m.t > 0.35) { m.state = 'stuck'; m.t = 0; burst(ctx, 'dust', m.cur.clone(), { count: 10 }); }
          break;
        case 'stuck':
          if (stompOn(p, _a.copy(m.cur).setY(m.cur.y + 0.35), 1.1)) {
            try { p.bounce?.(13); } catch (e) { /* ignore */ }
            m.alive = false; m.state = 'idle'; this.hp -= 1; sfx(ctx, 'pound', m.cur.clone()); burst(ctx, 'leaf', m.cur.clone(), { count: 18 }); shake(ctx, 0.3, 250); bar(ctx, this, false);
            if (this.hp === 1) { toast(ctx, 'Her crown bud opens! Climb the vine and stomp it!'); sfx(ctx, 'secret', this.pos.clone()); }
            break;
          }
          if (m.t > 1.7) { m.state = 'back'; m.t = 0; }
          break;
        case 'back': m.cur.lerp(home, Math.min(1, dt * 4)); if (m.t > 0.6) { m.state = 'idle'; m.t = 0; } break;
        default: m.cur.lerp(_a.copy(home).setY(home.y + Math.sin(this.t * 2 + m.i * 2) * 0.25), Math.min(1, dt * 3));
      }
    }
    // the bud
    const open = this.hp <= 1; this.bud += ((open ? 1 : 0) - this.bud) * Math.min(1, dt * 2);
    if (open && this.bud > 0.6 && stompOn(p, _a.copy(this.pos).setY(this.pos.y + CROWN_Y + 0.15), 0.95, 1.2)) {
      try { p.bounce?.(14); } catch (e) { /* ignore */ }
      this.hp = 0; this.done = true; bar(ctx, this, false); try { ctx.bossBar?.hide?.(); } catch (e) { /* ignore */ }
      sfx(ctx, 'powerup', this.pos.clone()); shake(ctx, 0.5, 400); reward(ctx, this.world(0, 0, QUEEN_R + 2.5), 8, bool(this.part, 'goalStar', true));
      toast(ctx, 'Queen Carnivine bows... the garden is calm.'); setFlag(ctx, this.part, 'queen_carnivine_calm'); try { ctx.events?.emit?.('defeated', { entity: this, type: this.part.type }); } catch (e) { /* ignore */ }
    }
    // a thorn ring on the crown while the bud is shut keeps campers honest
    if (!open && p && p.pos.y > this.pos.y + CROWN_Y - 0.2 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.9) hurtPlayer(ctx, this.pos.clone().setY(this.pos.y + CROWN_Y), { knockback: 7 });
    this.pose(dt);
  }
  pose() {
    const R = this.refs; if (!R.necks) return;
    for (const m of this.mouths) {
      const n = R.necks[m.i]; if (!n) continue; const l = toLocal(this, m.cur, _a);
      n.head.position.copy(l); n.head.lookAt(_b.set(0, l.y, 0).lerp(l, 2));
      const glow = m.state === 'rear' ? 0.5 + 0.5 * Math.sin(this.t * 30) : 0; n.head.scale.setScalar(m.alive ? 1 + glow * 0.12 : 0.75);
      n.jaw.rotation.x = !m.alive ? 0.1 : m.state === 'rear' ? -0.9 : m.state === 'stuck' ? -0.15 : m.state === 'snap' ? -0.05 : -0.35 - Math.sin(this.t * 3 + m.i) * 0.12;
      n.head.rotation.z = m.alive ? 0 : 0.9 * m.wilt;
      // neck: segments along a curve trunk -> head
      const base = n.base, s = n.segs.length;
      for (let k = 0; k < s; k++) { const t = (k + 1) / (s + 1); const seg = n.segs[k]; seg.position.set(base.x + (l.x - base.x) * t, base.y + (l.y - base.y) * t + Math.sin(t * Math.PI) * 0.9, base.z + (l.z - base.z) * t); }
    }
    if (R.petals) { const o = this.bud; R.petals.forEach((pt, i) => { pt.rotation.x = -0.15 - o * 1.25; }); if (R.core) R.core.scale.setScalar(0.4 + o * 0.6); }
  }
}
export const queenCarnivine = {
  id: 'fern_queen_carnivine', category: 'enemies', label: 'Queen Carnivine', tier: 2, scaleMode: 'none', size: [7, 7.4, 7],
  description: 'MINI-BOSS (4 HP): a giant mother plant. Her three mouths take turns: one glows, locks your spot and lunges. Jump clear, then stomp the head while it is stuck in the dirt. With all three wilted her crown bud opens: climb her side vine and stomp it. Fixed clock: the same fight every attempt',
  tags: ['fern', 'jungle', 'miniboss', 'boss', 'plant', 'carnivine', 'climb'], emits: ['defeated'],
  props: { arena: NP('Wakes within (m)', 14, 6, 40, 1, 'She wakes when the hero comes this close'), goalStar: BP('Drops the Goal Star', true, 'Off: she drops only amber (use in levels with their own goal)'), flag: TP('Sets flag', 'queen_carnivine_calm', 'Game flag switched on when she is beaten (rules, RPG quest steps)') },
  buildMesh: (part, kit) => {
    const F = F_(kit); const g = kit.group();
    const pad = kit.cyl(3.2, 3.4, 0.35, FERN.moss, 20); g.add(pad);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const fr = frond(kit, 1.3, i % 2 ? FERN.jungle : FERN.leaf, 5); fr.position.set(Math.sin(a) * 2.7, 0.3, Math.cos(a) * 2.7); fr.rotation.y = a; g.add(fr); }
    const trunk = kit.cyl(0.55, 0.85, CROWN_Y, FERN.jungle, 12); g.add(trunk);
    for (let i = 0; i < 6; i++) { const r = kit.cyl(0.62 - i * 0.03, 0.66 - i * 0.03, 0.12, FERN.moss, 12); r.position.y = 0.8 + i * 0.9; g.add(r); }
    // leaf crown platform + bud
    const crown = kit.group(); crown.position.y = CROWN_Y - 0.15; g.add(crown);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const lf = kit.blob(0.95, i % 2 ? FERN.leaf : FERN.jungle, undefined, 0.7, 0.12, 1.5); lf.position.set(Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9); lf.rotation.y = a; crown.add(lf); }
    const petals = []; const budG = kit.group(); budG.position.y = 0.15; crown.add(budG);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const piv = kit.group(); piv.rotation.y = a; budG.add(piv); const pt = kit.group(); piv.add(pt); const leaf = kit.blob(0.32, FERN.berry, undefined, 0.6, 1.3, 0.2); leaf.position.set(0, 0.38, 0.1); pt.add(leaf); petals.push(pt); }
    const core = kit.sphere(0.3, 0xffd84a, { emissive: 0xffb400, emissiveIntensity: 0.5 }); core.position.y = 0.3; budG.add(core);
    // the side vine (climb) hangs from a leaf arm
    const arm = kit.cyl(0.14, 0.18, 1.6, FERN.jungle, 6); arm.rotation.z = Math.PI / 2; arm.position.set(1.6, CROWN_Y - 0.3, 0); g.add(arm);
    const vine = kit.cyl(0.07, 0.07, CROWN_Y - 0.3, FERN.moss, 6); vine.position.set(1.6, 0, 0); g.add(vine);
    for (let k = 0; k < 9; k++) { const l = kit.blob(0.13, k % 2 ? FERN.leaf : FERN.moss, undefined, 1, 0.25, 1.8); l.position.set(1.6 + Math.sin(k * 2.3) * 0.14, 0.4 + k * 0.62, Math.cos(k * 2.3) * 0.14); l.rotation.y = k * 2.3; l.castShadow = false; g.add(l); }
    // three mouths on necks (posed every frame by the entity)
    const necks = [];
    for (let i = 0; i < MOUTHS; i++) {
      const a = (i / MOUTHS) * TAU; const base = new THREE.Vector3(Math.sin(a) * 0.6, 1.2, Math.cos(a) * 0.6);
      const segs = []; for (let k = 0; k < 4; k++) { const s = kit.sphere(0.24 - k * 0.02, k % 2 ? FERN.jungle : FERN.moss); s.position.copy(base); g.add(s); segs.push(s); }
      const head = kit.group(); head.position.set(Math.sin(a) * QUEEN_R, 2.4, Math.cos(a) * QUEEN_R); g.add(head);
      const top = kit.blob(0.55, FERN.berry, undefined, 1, 0.55, 1.1); top.position.y = 0.1; head.add(top);
      for (let k = 0; k < 7; k++) { const sp = kit.sphere(0.07, 0xfff0a0); const b = (k / 7) * TAU; sp.position.set(Math.sin(b) * 0.4, 0.38, Math.cos(b) * 0.4); head.add(sp); }
      for (let k = 0; k < 6; k++) { const t = kit.cone(0.06, 0.18, FERN.bone, 5); t.rotation.x = Math.PI; t.position.set(-0.3 + k * 0.12, 0.05, 0.45); head.add(t); }
      const jaw = kit.group(); jaw.position.set(0, 0, -0.35); head.add(jaw); const jb = kit.blob(0.5, 0xa82c42, undefined, 1, 0.42, 1.05); jb.position.set(0, -0.32, 0.38); jaw.add(jb);
      for (let k = 0; k < 6; k++) { const t = kit.cone(0.06, 0.18, FERN.bone, 5); t.position.set(-0.3 + k * 0.12, -0.08, 0.78); jaw.add(t); }
      const eyes = F.eyes('angry'); eyes.position.set(0, 0.45, 0.35); head.add(eyes);
      necks.push({ head, jaw, segs, base });
    }
    g.userData.refs = { necks, petals, core };
    return g;
  },
  colliders: () => [cyl(3.3, 0.35), cyl(0.75, CROWN_Y - 0.2), box(2.4, 0.3, 2.4, [0, CROWN_Y - 0.35, 0]), climbRope(0.32, CROWN_Y - 0.3, [1.6, 0, 0])],
  editorGizmo: (part, kit) => { const g = kit.group(); const r = kit.ring?.(6, 6.1, 0xff6b4a); if (r) { r.rotation.x = -Math.PI / 2; r.position.y = 0.4; g.add(r); } return g; },
  create: (part, ctx) => new QueenCarnivine(part, ctx),
};

// ================================================================== BOSS: Mount Thunder
// A grumpy volcano with a face. On a fixed clock it marks the ground (glowing rings) and lobs lava bombs at the marks; its three
// vents (on the ground ring around it) erupt in turn. Push or carry a Round Boulder into a vent while it is NOT erupting to plug
// it (an erupting vent spits the boulder back out). Each plug costs it a heart; at 2 hearts it switches its Lava channel on
// (wire a Lava Flow in the arena to it for rising lava). Plug all three to put it to sleep.
const VENT_R = 8.5;
class MountThunder extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.bossName = 'Mount Thunder'; this.bossSubtitle = 'The Grumbling Peak'; this.bossPhases = 3;
    this.maxHp = 3; this.hp = 3; this.awake = false; this.done = false; this.vol = 0; this.marks = []; this.bombT = 2.5; this.ventT = 0; this.ventTurn = 0;
    this.vents = [0, 1, 2].map((i) => ({ i, plugged: false, erupt: 0, warn: 0, pos: this.world(Math.sin((i / 3) * TAU + Math.PI / 3) * VENT_R, 0, Math.cos((i / 3) * TAU + Math.PI / 3) * VENT_R) }));
    this.refillT = 6;
  }
  get speed() { return [1, 1, 1.3, 1.65][this.maxHp - this.hp] ?? 1.65; }
  step(dt) {
    const ctx = this.ctx, p = getPlayer(ctx);
    if (this.done) { this.vol = Math.max(0, this.vol - dt * 0.5); this.pose(); return; }
    if (!this.awake) {
      if (p && p.pos.distanceTo(this.pos) < num(this.part, 'arena', 22)) { this.awake = true; bar(ctx, this, true); toast(ctx, 'Mount Thunder rumbles! Plug its vents with boulders.'); sfx(ctx, 'roar', this.pos.clone(), { pitch: 0.45 }); shake(ctx, 0.6, 600); this.supply(true); }
      this.pose(); return;
    }
    const sp = this.speed;
    this.vol = Math.min(1, this.vol + dt);
    // lava bombs: mark rings first, then lob
    if ((this.bombT -= dt * sp) <= 0 && p) {
      this.bombT = 4.2; const n = 1 + this.maxHp - this.hp + 2; // 3, 4, 5
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + this.t * 0.7; const r = k === 0 ? 0 : 2.2 + (k % 2) * 1.2;
        const tgt = new THREE.Vector3(p.pos.x + Math.sin(a) * r, p.pos.y, p.pos.z + Math.cos(a) * r);
        this.marks.push({ pos: tgt, t: 0.9 + k * 0.12 });
        burst(ctx, 'ring', tgt.clone().setY(tgt.y + 0.1), { size: 1.4, color: 0xff5a1f });
      }
      sfx(ctx, 'roar', this.pos.clone(), { pitch: 0.5 }); shake(ctx, 0.2, 300);
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]; m.t -= dt;
      if (m.t <= 0) { this.marks.splice(i, 1); this.lob(m.pos); }
    }
    // vents erupt in turn
    if ((this.ventT -= dt * sp) <= 0) {
      const open = this.vents.filter((v) => !v.plugged); if (open.length) { const v = open[this.ventTurn++ % open.length]; v.warn = 1.0; }
      this.ventT = 3.4;
    }
    for (const v of this.vents) {
      if (v.plugged) continue;
      if (v.warn > 0) { v.warn -= dt; if (Math.random() < dt * 12) burst(ctx, 'smoke', v.pos.clone().setY(v.pos.y + 0.5), { count: 1 }); if (v.warn <= 0) { v.erupt = 1.6; sfx(ctx, 'fire', v.pos.clone(), { pitch: 0.6 }); } }
      if (v.erupt > 0) {
        v.erupt -= dt; if (Math.random() < dt * 20) burst(ctx, 'fire', v.pos.clone().setY(v.pos.y + 0.5 + Math.random() * 3), { count: 2 });
        if (p && Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) < 1.3 && p.pos.y - v.pos.y < 4.5) { hurtPlayer(ctx, v.pos, { knockback: 10 }); try { p.addExternalVelocity?.({ x: 0, y: 14, z: 0 }); } catch (e) { /* ignore */ } }
      }
      // boulder in the vent?
      const rocks = ctx.world?.entitiesInRadius?.(v.pos, 1.4, (e) => e.isProp && e.rec?.id === 'fern_boulder' && !e.carriedBy) || [];
      if (rocks.length) {
        const rock = rocks[0];
        if (v.erupt > 0 || v.warn > 0) { try { rock.body?.vel?.set?.((Math.random() - 0.5) * 4, 13, (Math.random() - 0.5) * 4); rock.vel?.set?.(0, 13, 0); } catch (e) { /* ignore */ } continue; }
        v.plugged = true; despawn(ctx, rock); this.hp -= 1; bar(ctx, this, false);
        sfx(ctx, 'pound', v.pos.clone()); burst(ctx, 'debris', v.pos.clone().setY(v.pos.y + 0.6), { count: 14, color: FERN.stone }); burst(ctx, 'steam', v.pos.clone().setY(v.pos.y + 0.8), { count: 12 }); shake(ctx, 0.6, 500);
        roar(ctx, this.pos, 5, 18, { owner: this, pitch: 0.45 });
        if (this.hp === 2) { const ch = str(this.part, 'lavaChannel', ''); if (ch) try { ctx.signals?.set?.(ch, true); } catch (e) { /* ignore */ } toast(ctx, 'Mount Thunder boils over: the lava is rising!'); }
        if (this.hp === 1) toast(ctx, 'One vent left! It is throwing everything now.');
        if (this.hp <= 0) this.sleep();
      }
    }
    if ((this.refillT -= dt) <= 0) { this.refillT = 8; this.supply(false); }
    this.pose();
  }
  supply(first) { // keep one boulder per open vent in the arena
    if (!bool(this.part, 'boulders', true)) return; const ctx = this.ctx;
    const have = (ctx.world?.entitiesInRadius?.(this.pos, 30, (e) => e.isProp && e.rec?.id === 'fern_boulder') || []).length;
    const need = this.vents.filter((v) => !v.plugged).length - have;
    let k = 0; for (const v of this.vents) { if (v.plugged || k >= need) continue; k++; _a.subVectors(v.pos, this.pos).setY(0).setLength(VENT_R + 3.5).add(this.pos); spawnPart(ctx, 'fern_boulder', _a.clone().setY(this.pos.y + (first ? 0.6 : 6)), 0, { pop: !first }); }
  }
  lob(tgt) {
    const from = this.world(0, 9.2, 0); const dx = tgt.x - from.x, dz = tgt.z - from.z, x = Math.hypot(dx, dz), dy = tgt.y - from.y;
    const v = Math.sqrt(Math.max(4, (22 * x * x) / Math.max(0.5, x - dy))); // 45 degree shot under gravity 22
    const dir = new THREE.Vector3(dx / (x || 1), 1, dz / (x || 1)).normalize();
    try { this.ctx.combat?.fire?.('fern_lava_rock', { from, dir, owner: this, speedMul: v / 14 }); } catch (e) { /* ignore */ }
    burst(this.ctx, 'fire', from, { count: 4 });
  }
  sleep() {
    this.done = true; const ctx = this.ctx; try { ctx.bossBar?.hide?.(); } catch (e) { /* ignore */ }
    const ch = str(this.part, 'lavaChannel', ''); if (ch) try { ctx.signals?.set?.(ch, false); } catch (e) { /* ignore */ }
    toast(ctx, 'Mount Thunder yawns... and falls fast asleep.'); setFlag(ctx, this.part, 'mount_thunder_asleep'); sfx(ctx, 'powerup', this.pos.clone()); shake(ctx, 0.8, 700);
    reward(ctx, this.world(0, 0, VENT_R + 2), 12, bool(this.part, 'goalStar', true));
    try { ctx.events?.emit?.('defeated', { entity: this, type: this.part.type }); } catch (e) { /* ignore */ }
  }
  pose() {
    const R = this.refs; if (!R.face) return; const v = this.vol, k = this.done ? 1 : 0;
    R.lid.forEach((l) => { l.scale.y = this.done ? 1 : this.awake ? 0.25 + 0.1 * Math.sin(this.t * 3) : 0.85; });
    R.brow.forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * (this.done ? -0.1 : 0.35 + 0.1 * v); });
    if (R.glow) R.glow.scale.setScalar(this.done ? 0.3 : 0.8 + 0.25 * Math.sin(this.t * 4) * v);
    R.caps.forEach((c, i) => { c.visible = this.vents[i].plugged; });
    R.ventGlow.forEach((c, i) => { const vt = this.vents[i]; c.visible = !vt.plugged; c.scale.setScalar(vt.erupt > 0 ? 1.3 : vt.warn > 0 ? 1 + 0.3 * Math.sin(this.t * 30) : 0.8); });
    R.face.position.y = 3.6 + (this.awake && !k ? Math.sin(this.t * 9) * 0.03 * (4 - this.hp) : 0);
  }
}
export const mountThunder = {
  id: 'fern_mount_thunder', category: 'enemies', label: 'Mount Thunder', tier: 3, scaleMode: 'none', size: [20, 10, 20],
  description: 'BOSS (3 HP): a grumpy volcano with a face. It marks the ground with glowing rings and lobs lava bombs at them, and its three vents erupt in turn. Roll or carry a Round Boulder into a vent while it is quiet to plug it (an erupting vent spits it back). It hands out boulders as you need them. At 2 HP it turns its Lava channel on: wire a Lava Flow to it for rising lava',
  tags: ['fern', 'volcano', 'boss', 'lava', 'arena'], emits: ['defeated'],
  props: { arena: NP('Wakes within (m)', 22, 10, 60, 1, 'It wakes when the hero comes this close'), boulders: BP('Hands out boulders', true, 'Drops a Round Boulder near each open vent when the arena has none to spare'), lavaChannel: TP('Lava channel', 'thunder', 'Switched on at 2 HP (rising lava), off when it falls asleep'), goalStar: BP('Drops the Goal Star', true, 'Off: it drops only amber'), flag: TP('Sets flag', 'mount_thunder_asleep', 'Game flag switched on when it falls asleep (rules, RPG quest steps)') },
  buildMesh: (part, kit) => {
    const F = F_(kit); const g = kit.group();
    const tiers = [[6.5, 2.2, FERN.stoneDark], [5.2, 2.2, FERN.stone], [3.9, 2.2, FERN.stoneDark], [2.7, 2.4, FERN.stone]];
    let y = 0; tiers.forEach(([r, h, c], i) => { const next = tiers[i + 1]?.[0] ?? 2.1; const m = kit.cyl(next, r, h, c, 18); m.position.y = y; g.add(m); y += h; });
    const rim = kit.cyl(2.3, 2.1, 0.4, FERN.stoneDark, 18); rim.position.y = y; g.add(rim);
    const glow = kit.cyl(1.8, 1.8, 0.2, FERN.lava, 16, { emissive: FERN.lava, emissiveIntensity: 1 }); glow.position.y = y + 0.25; g.add(glow);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3; const st = kit.box(0.35, 4 + (i % 3), 0.12, FERN.lava, { emissive: FERN.lava, emissiveIntensity: 0.7 }); st.position.set(Math.sin(a) * 3.2, 4.2, Math.cos(a) * 3.2); st.rotation.y = a; st.rotation.x = 0.55; g.add(st); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const fr = frond(kit, 1.5, i % 2 ? FERN.jungle : FERN.leaf, 5); fr.position.set(Math.sin(a) * 6.8, 0.1, Math.cos(a) * 6.8); fr.rotation.y = a; g.add(fr); }
    // face
    const face = kit.group(); face.position.set(0, 3.6, 4.55); face.rotation.x = -0.45; g.add(face);
    const lid = [], brow = [];
    for (const sx of [-1, 1]) {
      const eye = kit.sphere(0.55, 0xfff2c8, { emissive: 0xffa040, emissiveIntensity: 0.4 }); eye.scale.z = 0.4; eye.position.set(sx * 0.95, 0, 0); face.add(eye);
      const pupil = kit.sphere(0.22, 0x2a160c); pupil.position.set(sx * 0.95, -0.05, 0.2); face.add(pupil);
      const l = kit.box(1.25, 0.65, 0.3, FERN.stoneDark); l.geometry.translate(0, -0.32, 0); l.position.set(sx * 0.95, 0.6, 0.18); face.add(l); lid.push(l);
      const b = kit.box(1.4, 0.3, 0.4, FERN.stoneDark); b.position.set(sx * 0.95, 0.78, 0.15); face.add(b); brow.push(b);
    }
    const mouth = kit.box(1.8, 0.35, 0.3, FERN.lava, { emissive: FERN.lava, emissiveIntensity: 0.8 }); mouth.position.set(0, -1.1, 0.05); face.add(mouth);
    // vents on the ground ring
    const caps = [], ventGlow = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 3; const vg = kit.group(); vg.position.set(Math.sin(a) * VENT_R, 0, Math.cos(a) * VENT_R); g.add(vg);
      const ring = kit.cyl(1.3, 1.6, 0.55, FERN.stoneDark, 14); vg.add(ring);
      for (let k = 0; k < 6; k++) { const b = (k / 6) * TAU; const r = kit.blob(0.32, FERN.stone, undefined, 1, 0.8, 1); r.position.set(Math.sin(b) * 1.45, 0.4, Math.cos(b) * 1.45); vg.add(r); }
      const lava = kit.cyl(1.05, 1.05, 0.1, FERN.lava, 14, { emissive: FERN.lava, emissiveIntensity: 1 }); lava.position.y = 0.5; vg.add(lava); ventGlow.push(lava);
      const cap = kit.blob(1.05, FERN.stone, undefined, 1, 0.55, 1); cap.position.y = 0.55; cap.visible = false; vg.add(cap); caps.push(cap);
    }
    g.userData.refs = { face, lid, brow, glow, caps, ventGlow };
    return g;
  },
  colliders: () => {
    const out = [cyl(6.2, 2.2), cyl(4.9, 4.4), cyl(3.6, 6.6), cyl(2.4, 9.2)];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 3; out.push(sensorCyl(1.3, 0.6, [Math.sin(a) * VENT_R, 0, Math.cos(a) * VENT_R])); }
    return out;
  },
  create: (part, ctx) => new MountThunder(part, ctx),
};

export const BOSS_DEFS = [queenCarnivine, mountThunder];

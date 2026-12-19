// carni mounts (defineMount), craft (defineCraft), costumes (defineCostume) and performers (defineNPC).
// Wind-up rides: the Clockwork Carousel Horse and the Wind-Up Elephant run on their keys (slow when run down; climbing on
// gives a free wind; hit the key while dismounted to wind more; overwound = 1.7x speed then SPROING launches the rider).
import * as THREE from 'three';
import { defineMount, defineCraft, defineCostume, getMount } from '../../systems/api.js';
import { defineNPC } from '../../systems/npc.js';
import { Mount } from '../../systems/mounts.js';
import { num } from '../../parts/mech_util.js';
import { K, C, FR, ball, cylC, coneC, torusC, carouselHorse, stripeCyl, stripeCone, bulb, bulbRow, windKey, windPips, awning } from './models.js';
import { Winder, toast, tellOnce } from './windup.js';

const _v = new THREE.Vector3(), _f = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...o }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };

// ============================================================ wind-up mount base
class WindMount extends Mount {
  constructor(part, ctx, rec) {
    const r2 = { ...rec, gait: { ...rec.gait }, jump: { ...rec.jump } }; super(part, ctx, r2);
    this.base = { ...rec.gait }; this.baseJ = rec.jump.vel; this.beatLen = rec.beat || 0; this.beatT = 0; this._boost = 0;
    this.w = new Winder(this, { per: num(part, 'per', rec.windPer ?? 20), start: num(part, 'start', 1), hand: false, label: 'Wind', onBurst: () => this.sproing() });
    this.beatO = this.object3D.getObjectByName('beatBulbs');
  }
  onMount(player) { super.onMount(player); if (this.w.rate <= 0 && this.w.sprung <= 0) { this.w.wind('item', true); toast(this.ctx, 'You give the key a turn as you climb on'); } tellOnce(this.ctx, 'ridewind', 'Wind-up ride! It slows when run down: hop off and hit its key to wind it (3 winds = OVERWOUND)'); }
  sproing() { const p = this.rider; fx(this.ctx, 'confetti', this.pos.clone().setY(this.pos.y + 1.5), { count: 30 }); if (p) { try { p.dismount?.(true); p.launch?.(new THREE.Vector3(0, 18, 0), { lockMs: 400 }); } catch (e) {} } }
  update(dt, ctx = this.ctx) {
    this.w.step(dt); const r = this.w.rate; const k = r === 0 ? 0.35 : r === 1 ? 1 : 1.7; const g = this.rec.gait;
    g.walk = this.base.walk * k; g.run = this.base.run * k; g.accel = this.base.accel * (r === 2 ? 1.5 : 1);
    if (r === 0 && this.rider) tellOnce(ctx, 'rundown', 'Your ride has run down! Hop off and wind its key');
    // on-the-beat leap: jump within a moment of the beat for a big boost
    if (this.beatLen > 0) {
      const was = this.beatT; this.beatT = (this.beatT + dt * Math.max(0.5, r)) % this.beatLen; const onBeat = this.beatT < was;
      if (onBeat && this.rider) { sfx(ctx, 'ui', this.pos, { pitch: 1.5, volume: 0.35 }); }
      const near = Math.min(this.beatT, this.beatLen - this.beatT) < 0.16;
      this.rec.jump.vel = this.inp?.jump?.pressed && near && this.body.grounded ? this.baseJ * 1.6 : this.baseJ;
      if (this.rec.jump.vel > this.baseJ) { this._boost = 0.4; sfx(ctx, 'spring', this.pos, { pitch: 1.5 }); fx(ctx, 'star', this.pos.clone().setY(this.pos.y + 0.5), { count: 8 }); tellOnce(ctx, 'beat', 'ON THE BEAT! Perfect leap'); }
      if (this.beatO) this.beatO.scale.setScalar(1 + Math.max(0, 1 - this.beatT * 6) * 0.6);
    }
    super.update(dt, ctx);
  }
  dispose() { this.w?.dispose(); super.dispose?.(); }
}
const windProps = (per, start = 1) => ({ per: { type: 'number', label: 'Seconds per wind', default: per, min: 5, max: 90, step: 5 }, start: { type: 'number', label: 'Starts wound (0-3)', default: start, min: 0, max: 3, step: 1 } });
const asWind = (def, extraProps) => def && ({ ...def, props: { ...(def.props || {}), ...extraProps }, create: (part, ctx) => new WindMount(part, ctx, getMount(def.id)) });

// ============================================================ Clockwork Carousel Horse
function horseRide(kit) {
  const F = K(kit); const g = kit.group(); const h = carouselHorse(kit, { color: 'cream', mane: 'crimson', saddle: 'teal', pole: false, s: 1.1 }); g.add(h);
  const pole = kit.cyl(0.045, 0.045, 1.6, F.m('brass'), 8); pole.position.set(0, 1.25, 0.32); g.add(pole); const fin = ball(kit, 0.09, F.m('gold')); fin.position.set(0, 2.9, 0.32); g.add(fin);
  const bb = kit.group(); bb.name = 'beatBulbs'; bb.position.set(0, 2.9, 0.32); g.add(bb); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const b = bulb(kit, 0.05, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16); bb.add(b); }
  const pips = windPips(kit, 0.8); pips.position.set(0, 1.9, -0.85); g.add(pips); return g;
}
export const carouselHorseMount = asWind(defineMount({ id: 'carni_carousel_horse', franchise: FR, label: 'Clockwork Carousel Horse', radius: 0.6, height: 1.9, gait: { walk: 5, run: 12, accel: 28, turn: 5.5 }, jump: { vel: 13, airJumps: 0 }, swim: 'none', seat: [0, 1.3, -0.08], riderPose: 'ride',
  beat: 0.8, windPer: 25, ability: 'charge', abilityLabel: 'gallop charge', tier: 1, tags: ['horse', 'carousel', 'windup', 'rhythm', 'signature'],
  description: 'A runaway carousel horse on its brass pole. Runs on its wind-up key; jump ON THE BEAT (watch the bulbs on its pole) for a huge leap',
  buildMesh: (kit) => horseRide(kit) }), windProps(25));

// ============================================================ Bumper Car
export const bumperCar = defineMount({ id: 'carni_bumper_car', franchise: FR, label: 'Bumper Car', radius: 0.9, height: 1.3, gait: { walk: 5, run: 10, accel: 22, turn: 4 }, jump: { vel: 7 }, swim: 'none', riderPose: 'sit', seat: [0, 0.5, -0.15],
  abilityLabel: 'BUMP!', tier: 0, tags: ['car', 'bumper', 'vehicle', 'knockback'], description: 'Sparking dodgem car: LMB lunges forward and BUMPS every foe in front flying',
  ability: (m, ctx) => { const f = _f.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)); m.body.vel.x = f.x * 17; m.body.vel.z = f.z * 17; _v.copy(m.pos).addScaledVector(f, 1.3);
    for (const e of ctx.world?.entitiesInRadius?.(_v, 1.9, (x) => x.isEnemy && !x.dead && !x.dying) || []) { try { e.onHit?.({ kind: 'blunt', damage: 2, knock: 16, from: ctx.player, dir: f.clone() }, ctx); } catch (err) {} }
    try { ctx.combat?.meleeArc?.(m.pos, m.yaw, { range: 2.2, arcDeg: 90, hit: { kind: 'blunt', damage: 2, knock: 14 }, owner: ctx.player, statics: true, staticKind: 'blunt' }); } catch (e) {}
    sfx(ctx, 'bounce', m.pos, { pitch: 0.7 }); fx(ctx, 'star', _v.clone().setY(m.pos.y + 0.6), { count: 6 }); fx(ctx, 'shock', m.pos.clone().setY(m.pos.y + 2.2), { count: 4, color: C.bulb }); return 0.8; },
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); const body = kit.group(); body.name = 'body'; g.add(body);
    const bump = torusC(kit, 0.85, 0.2, F.m('ink'), undefined, 24); bump.rotation.x = Math.PI / 2; bump.scale.set(1, 1.3, 1); bump.position.y = 0.3; body.add(bump);
    const shell = kit.roundedBox(1.5, 0.6, 2.0, 0.3, F.m('crimson')); shell.position.y = 0.2; body.add(shell); const seat = F.panel(1.0, 0.6, 0.4, 'cream', 0.1); seat.position.set(0, 0.5, -0.55); body.add(seat);
    const wheel = torusC(kit, 0.2, 0.04, F.m('ink'), undefined, 14); wheel.rotation.x = -0.9; wheel.position.set(0, 1.0, 0.35); body.add(wheel); const col = kit.cyl(0.04, 0.04, 0.5, F.m('brass'), 6); col.position.set(0, 0.6, 0.45); col.rotation.x = -0.5; body.add(col);
    const pole = kit.cyl(0.04, 0.04, 1.5, F.m('brass'), 6); pole.position.set(0, 0.6, -0.9); body.add(pole); const spark = bulb(kit, 0.1, 'bulb'); spark.position.set(0, 2.15, -0.9); body.add(spark);
    const st = kit.star(0.25, 0.04, F.m('bulb')); st.position.set(0, 0.35, 1.0); body.add(st); for (const sx of [-1, 1]) { const hl = bulb(kit, 0.08, 'bulb'); hl.position.set(sx * 0.45, 0.6, 0.98); body.add(hl); } return g; } });

// ============================================================ Wind-Up Elephant
function elephantMesh(kit) {
  const F = K(kit); const g = kit.group(); const c = 0x9aa6b8;
  const body = kit.group(); body.name = 'body'; body.position.y = 1.2; g.add(body);
  const torso = kit.blob(0.9, c, undefined, 1, 0.85, 1.25); torso.position.y = -0.7; body.add(torso);
  const blanket = kit.roundedBox(1.6, 0.12, 1.4, 0.05, F.m('crimson')); blanket.position.y = 0.75; body.add(blanket); const fringe = bulbRow(kit, 1.3, 8, 'bulb', null, 0.05); fringe.rotation.y = Math.PI / 2; fringe.position.set(0.82, 0.62, 0); body.add(fringe); const fr2 = fringe.clone(); fr2.position.x = -0.82; body.add(fr2);
  const howdah = awning(kit, 1.0, 0.4, 'crimson', 'cream', 4); howdah.position.set(0, 1.6, -0.2); body.add(howdah); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = kit.cyl(0.03, 0.03, 0.8, F.m('brass'), 5); p.position.set(sx * 0.45, 0.85, -0.2 + sz * 0.35); body.add(p); }
  const head = kit.group(); head.name = 'head'; head.position.set(0, 0.2, 1.1); body.add(head); const sk = ball(kit, 0.55, c); sk.position.y = -0.1; head.add(sk);
  for (const sx of [-1, 1]) { const ear = kit.blob(0.45, c, undefined, 0.3, 1, 0.9); ear.position.set(sx * 0.62, -0.4, -0.1); ear.rotation.y = sx * 0.4; head.add(ear); const tusk = coneC(kit, 0.06, 0.4, F.m('cream'), 6); tusk.rotation.x = 2.2; tusk.position.set(sx * 0.22, -0.45, 0.45); head.add(tusk); }
  const e = F.eyes('round'); e.scale.setScalar(0.8); e.position.set(0, 0.1, 0.45); head.add(e); const cap = kit.cyl(0.18, 0.22, 0.2, F.m('crimson'), 10); cap.position.set(0, 0.42, 0.1); head.add(cap); const tas = bulb(kit, 0.06, 'bulb'); tas.position.set(0, 0.66, 0.1); head.add(tas);
  const trunk = kit.group(); trunk.name = 'trunk'; trunk.position.set(0, -0.3, 0.5); head.add(trunk); for (let i = 0; i < 5; i++) { const s = cylC(kit, 0.16 - i * 0.02, 0.18 - i * 0.02, 0.28, c, 10); s.position.set(0, -0.12 - i * 0.22, 0.05 + i * 0.07); s.rotation.x = 0.3 + i * 0.12; trunk.add(s); }
  for (const [n, x, z] of [['legFL', 0.45, 0.6], ['legFR', -0.45, 0.6], ['legBL', 0.45, -0.6], ['legBR', -0.45, -0.6]]) { const L = kit.group(); L.name = n; L.position.set(x, 0.95, z); const lm = kit.cyl(0.22, 0.25, 0.95, c, 10); lm.position.y = -0.95; L.add(lm); const toe = kit.cyl(0.26, 0.26, 0.1, F.m('cream'), 10); toe.position.y = -0.95; L.add(toe); g.add(L); }
  const tail = kit.group(); tail.name = 'tail'; tail.position.set(0, -0.3, -1.1); body.add(tail); const tl = kit.cyl(0.03, 0.03, 0.6, c, 5); tl.rotation.x = 2.6; tail.add(tl);
  const key = windKey(kit, 1.2); key.rotation.y = Math.PI; key.position.set(0, -0.2, -1.1); body.add(key); const pips = windPips(kit, 1); pips.position.set(0, 1.6, -0.75); body.add(pips);
  return g;
}
export const windupElephant = asWind(defineMount({ id: 'carni_windup_elephant', franchise: FR, label: 'Wind-Up Elephant', radius: 1.0, height: 2.4, gait: { walk: 3.5, run: 7.5, accel: 16, turn: 3.2 }, jump: { vel: 9 }, swim: 'surface', seat: [0, 2.05, -0.2], riderPose: 'ride',
  windPer: 30, abilityLabel: 'trunk spray', stompRadius: 3, tier: 2, tags: ['elephant', 'windup', 'water', 'heavy', 'signature'],
  description: 'Big gentle clockwork elephant with a howdah. LMB: trunk spray (a fan of water that shoves foes). Runs on its wind-up key; stomps foes it lands on',
  ability: (m, ctx) => { const tr = m.object3D.getObjectByName('trunk'); if (tr) tr.getWorldPosition(_v); else _v.copy(m.pos).setY(m.pos.y + 1.2); _v.y -= 0.5;
    for (let i = -1; i <= 1; i++) { const a = m.yaw + i * 0.18; ctx.combat?.fire('carni_trunk_spray', { from: _v.clone(), dir: new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a)).normalize(), owner: ctx.player }); }
    sfx(ctx, 'splash', m.pos, { pitch: 0.8 }); sfx(ctx, 'roar', m.pos, { pitch: 1.6, volume: 0.4 }); fx(ctx, 'splash', _v.clone(), { count: 8 }); return 0.5; },
  buildMesh: (kit) => elephantMesh(kit) }), windProps(30));

// ============================================================ Loop Coaster Cart
export const coasterCart = defineMount({ id: 'carni_coaster_cart', franchise: FR, label: 'Loop Coaster Cart', radius: 0.8, height: 1.2, gait: { walk: 6, run: 16, accel: 22, turn: 2.6 }, jump: { vel: 12, airJumps: 1 }, swim: 'none', riderPose: 'sit', seat: [0, 0.55, -0.1],
  ability: 'charge', abilityLabel: 'full steam', tier: 1, tags: ['coaster', 'cart', 'vehicle', 'fast'], description: 'Runaway roller-coaster car: very fast, wide turns, a double hop, and LMB for a full-steam charge',
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); const body = kit.group(); body.name = 'body'; g.add(body); const shell = kit.roundedBox(1.3, 0.7, 1.9, 0.25, F.m('teal')); shell.position.y = 0.25; body.add(shell);
    const nose = kit.roundedBox(1.2, 0.5, 0.5, 0.2, F.m('crimson')); nose.position.set(0, 0.35, 0.95); body.add(nose); const bar = torusC(kit, 0.5, 0.05, F.m('brass'), undefined, 14, Math.PI); bar.position.set(0, 0.95, 0.25); body.add(bar);
    for (const sx of [-1, 1]) for (const z of [-0.6, 0.6]) { const w = cylC(kit, 0.2, 0.2, 0.12, F.m('iron'), 12); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.68, 0.2, z); body.add(w); }
    const br = bulbRow(kit, 1.1, 6, 'bulb', 'crimson', 0.06); br.position.set(0, 0.97, 0.9); body.add(br); const st = kit.star(0.22, 0.03, F.m('bulb')); st.rotation.y = Math.PI / 2; st.position.set(0.66, 0.5, 0); body.add(st); const st2 = st.clone(); st2.rotation.y = -Math.PI / 2; st2.position.x = -0.66; body.add(st2); return g; } });

// ============================================================ Big Top Balloon (craft)
export const bigTopBalloon = defineCraft({ id: 'carni_big_top_balloon', franchise: FR, label: 'Big Top Balloon', model: 'balloon', speed: { min: 0, cruise: 8, boost: 13 }, turn: { yaw: 1.4, pitch: 0.8 }, hull: 6, radius: 1.3, height: 3.6, vtol: true, tier: 2, tags: ['balloon', 'flying', 'hover', 'craft'],
  description: 'Striped hot-air balloon with a confetti popper in the basket (Attack): drift over the whole fair', weapons: [{ projectile: 'carni_confetti_shot', rate: 5, mounts: [[0, 0.6, 0.8]] }],
  buildMesh: (kit) => { const F = K(kit); const g = kit.group(); const v = kit.group(); v.name = 'vis'; g.add(v); const basket = F.panel(1.2, 0.7, 1.2, 'wood', 0.08); v.add(basket); const rim = kit.box(1.25, 0.1, 1.25, F.m('crimson')); rim.position.y = 0.7; v.add(rim);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = kit.cyl(0.02, 0.02, 1.3, F.m('cream'), 4); r.position.set(sx * 0.5, 0.7, sz * 0.5); v.add(r); }
    const env = kit.group(); env.position.y = 2.0; v.add(env); const stripes = stripeCyl(kit, 1.6, 0.5, 1.2, 12, 'crimson', 'cream', 3); env.add(stripes); const dome = stripeCyl(kit, 0.3, 1.6, 1.4, 12, 'crimson', 'cream', 3); dome.position.y = 1.2; env.add(dome); const top = ball(kit, 0.35, F.m('bulb')); top.position.y = 2.6; env.add(top);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const b = bulb(kit, 0.07, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 1.62, 1.2, Math.cos(a) * 1.62); env.add(b); } return g; } });

export const MOUNTS = [carouselHorseMount, bumperCar, windupElephant, coasterCart, bigTopBalloon];

// ============================================================ costumes
export const ringmasterCoat = defineCostume({ id: 'carni_ringmaster_coat', franchise: FR, label: 'Ringmaster\'s Coat', colors: { body: C.crimson, accent: C.gold, skin: 0xffd6a8 }, face: 'mustache',
  hat: (kit) => { const F = K(kit); const g = kit.group(); const brim = kit.cyl(0.46, 0.46, 0.04, F.m('ink'), 18); brim.position.y = -0.12; g.add(brim); const cr = kit.cyl(0.27, 0.3, 0.55, F.m('ink'), 18); cr.position.y = -0.1; g.add(cr); const band = kit.cyl(0.305, 0.305, 0.1, F.m('crimson'), 18); band.position.y = -0.06; g.add(band); const k = windKey(kit, 0.35, 'gold'); k.rotation.x = -Math.PI / 2; k.position.y = 0.45; g.add(k); return g; },
  back: (kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) { const t = kit.box(0.2, 0.6, 0.04, F.m('crimsonDark')); t.position.set(sx * 0.12, -1.2, -0.18); g.add(t); } const k = windKey(kit, 0.6); k.rotation.y = Math.PI; k.position.set(0, -0.75, -0.2); g.add(k); return g; } });
export const clownMotley = defineCostume({ id: 'carni_clown_motley', franchise: FR, label: 'Clockwork Clown', colors: { body: C.teal, accent: C.bulb, skin: 0xfff4ec }, face: 'blush',
  hat: (kit) => { const F = K(kit); const g = kit.group(); const h = stripeCone(kit, 0.25, 0.55, 6, 'crimson', 'bulb'); h.position.y = -0.05; h.rotation.z = 0.2; g.add(h); const pom = ball(kit, 0.08, F.m('white')); pom.position.set(-0.1, 0.5, 0); g.add(pom); for (const sx of [-1, 1]) { const hair = ball(kit, 0.16, F.m('orange')); hair.position.set(sx * 0.32, -0.3, -0.02); g.add(hair); } const nose = ball(kit, 0.07, F.m('red')); nose.position.set(0, -0.48, 0.33); g.add(nose); return g; },
  back: (kit) => { const F = K(kit); const g = kit.group(); const ruff = torusC(kit, 0.32, 0.08, F.m('cream'), undefined, 14); ruff.rotation.x = Math.PI / 2; ruff.position.y = -0.62; g.add(ruff); return g; } });
export const acrobatStar = defineCostume({ id: 'carni_acrobat_star', franchise: FR, label: 'Star Acrobat', colors: { body: C.purple, accent: C.gold, skin: 0xe8b48a }, face: 'freckles',
  hat: (kit) => { const F = K(kit); const g = kit.group(); const band = torusC(kit, 0.3, 0.04, F.m('gold'), undefined, 16); band.rotation.x = Math.PI / 2; band.position.y = -0.1; g.add(band); const st = kit.star(0.14, 0.03, F.m('bulb')); st.position.set(0, -0.05, 0.3); g.add(st); const pl = coneC(kit, 0.05, 0.4, F.m('pink'), 6); pl.position.set(0.1, 0.15, 0.2); pl.rotation.z = -0.3; g.add(pl); return g; },
  back: (kit) => { const F = K(kit); const g = kit.group(); const cape = kit.box(0.6, 0.8, 0.03, F.m('gold')); cape.position.set(0, -1.2, -0.2); cape.rotation.x = 0.15; g.add(cape); for (let i = 0; i < 3; i++) { const s = kit.star(0.07, 0.02, F.m('purple')); s.rotation.y = Math.PI; s.position.set(-0.18 + i * 0.18, -0.9, -0.23); g.add(s); } return g; } });
export const COSTUMES = [ringmasterCoat, clownMotley, acrobatStar];

// ============================================================ performers
export const barker = defineNPC({ id: 'carni_npc_barker', franchise: FR, label: 'Barnaby Brassbell', idle: 'wave', voice: { pitch: 0.9, rate: 1.15 },
  look: { shape: 'round', body: 0xc8283c, legs: 0x173a44, accent: 0xffd23a, hat: 'tophat', hatC: 0x1b1b24, extras: ['mustache', 'scarf'], scarfC: 0xffd23a, hair: 0x5e3a22, prop: 'flag', skin: 0xffd9b3 },
  bark: 'Roll up, roll up!', tags: ['barker', 'carnival', 'quest', 'guide'],
  lines: 'Roll up, roll up! Welcome to the Cogwork Carnival, where every ride runs on a KEY!|See that brass key on the back of the platform? Walk up and press {action} to wind it. Hold {action} to keep winding.|One wind, it runs. Two winds, it runs longer. THREE winds... it runs DOUBLE speed, then goes SPROING! {What is the catch?>>The Key Keeper only lets you wind so many times. Choose which ride gets your winds!}{Who overwound everyone?>>Ringmaster Overwind, in the big top. He wound the whole fair too tight. Mind his clock hand!}' });
export const keysmith = defineNPC({ id: 'carni_npc_keysmith', franchise: FR, label: 'Tilly Sprocket', idle: 'tap', height: 1.3, voice: { pitch: 1.35, rate: 1.1 },
  look: { shape: 'bean', h: 1.3, body: 0x1f5f6b, legs: 0x8a5a36, accent: 0xc9963a, hat: 'beanie', hatC: 0xc8283c, extras: ['belt'], beltC: 0xc9963a, prop: 'wrench', skin: 0xd99a6c },
  bark: 'Mind the springs!', tags: ['keysmith', 'tinker', 'mechanic', 'helper'],
  lines: 'I\'m the carnival\'s keysmith. Every key you see, I cut it!|Tip: a carousel that is spinning turns a BELT. Anything hooked to that belt winds itself for free.|Bonk a key with a mallet and it winds twice. Bonk a run-down Tin Drummer\'s key and... well, try it!|Spare Springs give you extra winds. I hide them in odd places. {Any more tips?>>Jump on the beat when you ride a carousel horse. Trust me.}{Thanks!>>Off you go. Do not overwind the elephant. Again.}' });
export const NPCS = [barker, keysmith];

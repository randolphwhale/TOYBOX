// crumb Wave 4 mechanisms: the Phase Cooking family grows (docs/design/franchises_B.md 2.3). Each has its own verb:
//   Soup Lake       SIGNATURE: a lake with a recipe (broth swims, syrup is thick and slow, milk is opaque, fizz pushes you up,
//                   batter BAKES into a solid sponge island when heated: cross it liquid, or bake it into terrain)
//   Chocolate Block SIGNATURE: solid when cool, soft (you sink and wade) when warm, melts away when hot, re-sets when it cools
//   Dough Mound     SIGNATURE: rises when warm (a lift), bakes solid for good when hot, deflates when pounded before it bakes
//   Pop-Up Timer    twist it (hit / stand) to start a 5-60 s countdown; it rings and pulses its channel: visible everywhere
//   Kitchen Scales  two pans: weight on one raises the other (a see-saw lift); pulses its channel while the far pan is up
//   Salad Spinner   stand in the bowl to spin up, jump to be flung along its exit arrow (power grows with spin time)
//   Pasta Rope      a hanging spaghetti rope to climb and swing on; heat cooks it longer and limper
//   Drainer Rack    plates standing on edge in a row: thin walls to wall-kick between, any length (plates repeat)
//   Candle          a heat source you light by hitting it (or by channel); melts, bakes and rises things nearby
import { strikeBtn } from '../../input/strike.js';
import * as THREE from 'three';
import { box, cyl, surface, sensor, oneWay } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, spawnPart, chanColor } from '../../parts/mech_util.js';
import waterDefs from '../../parts/water.js';
import { K, C, emis, cylC, ball, plateMesh } from './models.js';
import { heatAt, addHeat } from './heat.js';
import './soils.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const sig = (ctx, ch) => { try { return !!ctx.signals?.get(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { try { ctx.signals?.set(ch, on); } catch (e) {} };
const pulse = (ctx, ch, secs = 0.4) => { if (!ch) return; setSig(ctx, ch, true); setTimeout(() => setSig(ctx, ch, false), secs * 1000); };
const N = (label, d, min, max, step, tip, extra) => ({ type: 'number', label, default: d, min, max, step, tip, ...(extra || {}) });
const CH = (d = '') => ({ type: 'channel', label: 'Channel', default: d, tip: 'Channel it pulses (rules can listen for it)' });
const mech = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 1, franchise: 'crumb', w4: true, ...o, tags: ['kitchen', ...(o.tags || [])], props: o.props || {} });
const hero = (ctx) => { const p = ctx.player; return p && p.pos && !p.dead ? p : null; };
// struck by the hero (attack press next to it, or a friendly projectile)
function struck(ent, ctx, r = 1.4) {
  const c = ent.world(0, 0.5, 0);
  if ((ctx.world?.entitiesInRadius?.(c, r, (e) => e.isProjectile && e.fromPlayer && e.alive) || []).length) return true;
  const p = ctx.player; return !!(p && !p.dead && strikeBtn(ctx.input)?.pressed && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < r + 1 && Math.abs(p.pos.y - ent.pos.y) < 2);
}
class HeatReader extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heat = 0; this.bonus = 0; this._ht = 0; }
  sample(dt, ctx, y = 0.5) { if ((this._ht -= dt) <= 0) { this._ht = 0.25; this.heat = heatAt(ctx, this.world(0, y, 0)); } this.bonus *= Math.max(0, 1 - dt * 0.6); return this.heat + this.bonus; }
  onHit(hit) { const el = hit?.element || hit?.kind; if (el === 'fire') this.bonus = Math.min(3, this.bonus + 1.5); else if (el === 'ice') this.bonus = Math.max(-3, this.bonus - 1.5); }
}

// ============================================================ Soup Lake (signature)
const WATER = waterDefs.find((d) => d.id === 'water');
const RECIPES = { broth: { liquid: 'soup', tint: '#e0a450' }, syrup: { liquid: 'goo', tint: '#c9761e' }, milk: { liquid: 'ink', tint: '#f4f1ea' }, fizz: { liquid: 'fizz', tint: '#ff9ad8' }, batter: { liquid: 'goo', tint: '#f2d9a0' } };
const lakePart = (part) => { const r = RECIPES[part.props?.recipe] || RECIPES.broth; return { ...part, props: { ...(part.props || {}), liquid: r.liquid, tint: r.tint, surface: part.props?.recipe === 'syrup' || part.props?.recipe === 'batter' ? 'calm' : 'ripple' } }; };
const soupLake = mech({
  id: 'crumb_soup_lake', category: 'water', label: 'Soup Lake', scaleMode: 'xyz', size: [4, 1, 4], scaleLimits: [0.25, 400], tags: ['water', 'soup', 'lake', 'heat', 'signature', 'recipe', 'swim'],
  description: 'SIGNATURE: a lake of any size with a recipe. Broth swims like water; syrup is thick and slow; milk is opaque (you cannot see under it); fizz pushes swimmers up; batter BAKES into a solid sponge island when a hob, candle or fire heats it for a few seconds. Rules can raise or drain it by name like any water.',
  props: { recipe: { type: 'select', label: 'Recipe', options: Object.keys(RECIPES), default: 'broth', tip: 'Broth, syrup, milk, fizz or batter (bakes solid when heated)' }, bakeTime: N('Bake time (s)', 2.5, 0.5, 20, 0.5, 'Batter: seconds of heat before it sets'), ...Object.fromEntries(Object.entries(WATER?.props || {}).filter(([k]) => !['liquid', 'tint', 'surface'].includes(k))) },
  buildMesh: (part, kit) => WATER.buildMesh(lakePart(part), kit),
  colliders: (part) => WATER.colliders(lakePart(part)),
  create: (part, ctx) => {
    const e = WATER.create(lakePart(part), ctx); if (part.props?.recipe !== 'batter') return e;
    let hot = 0, ht = 0; const up = e.update.bind(e); const need = clamp(num(part, 'bakeTime', 2.5), 0.5, 20);
    e.update = (dt, c) => {
      up(dt, c); if (e._baked || e.inactive) return; if ((ht -= dt) > 0) return; ht = 0.25;
      const s = e.scale || { x: 1, y: 1, z: 1 }; let h = 0; for (const [lx, lz] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) h = Math.max(h, heatAt(ctx, _v.set(e.pos.x + lx * s.x, e.pos.y + 1 * s.y, e.pos.z + lz * s.z)));
      hot = h > 0.35 ? hot + 0.25 : Math.max(0, hot - 0.25);
      if (hot >= need) {
        e._baked = true; try { e.setActive(false, { fx: false }); } catch (err) {}
        spawnPart(ctx, 'crumb_baked_cake', _w.set(e.pos.x, e.pos.y, e.pos.z), e.yaw, { w: 4 * s.x, d: 4 * s.z, h: Math.max(0.6, 1 * s.y) });
        try { ctx.particles?.burst?.('smoke', _w.set(e.pos.x, e.pos.y + s.y, e.pos.z), { count: 20, color: 0xfff0d0 }); ctx.audio?.play?.('pop', { pos: e.pos, pitch: 0.6 }); } catch (err) {}
        toast(ctx, 'The batter baked into a sponge island!'); try { ctx.rules?.fire?.('broken', { entity: e }); } catch (err) {}
      }
    };
    return e;
  },
});
class BakedCake extends Mech { constructor(part, ctx) { super(part, ctx); this.object3D.scale.set(1, 0.05, 1); this.k = 0; } step(dt) { if (this.k < 1) { this.k = Math.min(1, this.k + dt * 1.8); this.object3D.scale.y = 0.05 + 0.95 * (1 - (1 - this.k) ** 3); } } }
const bakedSize = (part) => [clamp(num(part, 'w', 4), 0.5, 400), clamp(num(part, 'h', 1), 0.3, 40), clamp(num(part, 'd', 4), 0.5, 400)];
const bakedCake = mech({
  id: 'crumb_baked_cake', category: 'land', label: 'Baked Sponge', hidden: true, size: [4, 1, 4], tags: ['cake', 'sponge', 'platform'],
  description: 'Sponge cake baked out of a batter Soup Lake (made by the lake, not placed by hand).',
  props: { w: N('Width', 4, 0.5, 400, 0.5), d: N('Depth', 4, 0.5, 400, 0.5), h: N('Height', 1, 0.3, 40, 0.1) },
  buildMesh: (part, kit) => { const [w, h, d] = bakedSize(part); return kit.landBlock(w, h, d, 'crumb_sponge', { radius: 0.2 }); },
  colliders: (part) => { const [w, h, d] = bakedSize(part); return [box(w, h, d)]; },
  create: (part, ctx) => new BakedCake(part, ctx),
});

// ============================================================ Chocolate Block (signature)
class ChocBlock extends HeatReader {
  constructor(part, ctx) { super(part, ctx); this.state = 'solid'; this.k = 0; this.body = this.object3D.getObjectByName('choc'); this.melt = this.object3D.getObjectByName('melt'); }
  step(dt, ctx) {
    const h = this.sample(dt, ctx, 0.5), soft = num(this.part, 'softAt', 0.25), melt = num(this.part, 'meltAt', 0.8);
    const want = h >= melt ? 'melted' : h >= soft ? 'soft' : 'solid';
    if (want !== this.state) {
      if (want === 'melted' || this.state === 'melted' && want !== 'melted') this.sfx(want === 'melted' ? 'splash' : 'pop', { pitch: 0.6 });
      this.state = want; this.setColEnabled(0, want === 'solid'); this.setColEnabled(1, want === 'soft');
      try { ctx.rules?.fire?.(want === 'melted' ? 'broken' : 'stoodOn', { entity: this }); } catch (e) {}
      if (want === 'melted') this.burst('smoke', this.world(0, 0.6, 0), { count: 10, color: 0x6a3a22 });
    }
    const tk = this.state === 'solid' ? 0 : this.state === 'soft' ? 0.35 : 1; this.k += (tk - this.k) * Math.min(1, dt * 2);
    if (this.body) { this.body.scale.y = Math.max(0.05, 1 - this.k * 0.95); this.body.scale.x = this.body.scale.z = 1 + this.k * 0.15; }
    if (this.melt) this.melt.visible = this.k > 0.2;
    // soft: wading slows the hero and lets them sink a little
    const p = hero(ctx); if (this.state === 'soft' && p) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.1 && Math.abs(l.z) < 1.1 && l.y > -0.2 && l.y < 1.4 && p.vel) { p.vel.x *= Math.max(0, 1 - dt * 6); p.vel.z *= Math.max(0, 1 - dt * 6); } }
  }
}
const chocBlock = mech({
  id: 'crumb_choc_block', label: 'Chocolate Block', scaleMode: 'xyz', size: [2.4, 1.2, 2.4], tags: ['heat', 'chocolate', 'signature', 'melt', 'platform'],
  description: 'SIGNATURE: a chocolate slab. Cool it is a solid platform; warm, it goes soft (you sink in and wade slowly); hot, it melts into a puddle you walk straight through; when the heat goes it sets solid again. Use it as a heat-controlled door or bridge.',
  props: { softAt: N('Softens at heat', 0.25, 0.05, 3, 0.05, 'Heat level where it turns soft'), meltAt: N('Melts at heat', 0.8, 0.1, 4, 0.05, 'Heat level where it melts through') },
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.landBlock(2.4, 1.2, 2.4, 'crumb_choc', { radius: 0.15, scale: part.scale }); b.name = 'choc'; g.add(b); const m = kit.cyl(1.6, 1.7, 0.08, kit.mat(0x5a3420, { transparent: true, opacity: 0.9 }), 24); m.name = 'melt'; m.visible = false; m.castShadow = false; g.add(m); return g; },
  colliders: () => [box(2.4, 1.2, 2.4), box(2.4, 0.45, 2.4)],
  create: (part, ctx) => new ChocBlock(part, ctx),
});

// ============================================================ Dough Mound (signature)
class DoughMound extends HeatReader {
  constructor(part, ctx) { super(part, ctx); this.rise = 0; this.baked = false; this.dough = this.object3D.getObjectByName('dough'); this.h0 = 0.8; this.maxRise = clamp(num(part, 'maxRise', 3), 1, 6); this.hotT = 0; }
  step(dt, ctx) {
    const h = this.sample(dt, ctx, 0.4);
    if (!this.baked) {
      if (h > 0.2) this.rise = Math.min(this.maxRise, this.rise + dt * (0.3 + h * 0.6)); else this.rise = Math.max(0, this.rise - dt * 0.15);
      this.hotT = h > num(this.part, 'bakeAt', 1.0) ? this.hotT + dt : Math.max(0, this.hotT - dt);
      if (this.hotT > 3) { this.baked = true; this.sfx('pop', { pitch: 0.7 }); this.burst('smoke', this.world(0, this.height() * 0.8, 0), { count: 14, color: 0xfff0d0 }); toast(ctx, 'The dough baked solid!'); if (this.dough) this.dough.traverse((o) => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.setHex(C.crust); } }); }
      const p = hero(ctx); if (p && p.state === 'poundLand' && this.standing({ x: 0, z: 0, hx: 1.3, hz: 1.3, top: this.height() + 0.3 }) && !this._pd) { this._pd = true; this.rise = 0; this.sfx('whoosh', { pitch: 0.4 }); this.burst('poof', this.world(0, 0.5, 0), { count: 10, color: C.cream }); }
      if (p && p.state !== 'poundLand') this._pd = false;
    }
    const H = this.height(); const c = this.colliders?.[0]; if (c && c.desc && Math.abs(c.desc.h - H) > 0.005) { c.desc.h = H; try { this.ctx.world?.collision?.refresh?.(c); } catch (e) {} }
    if (this.dough) this.dough.scale.set(1, H / this.h0, 1);
  }
  height() { return this.h0 + this.rise; }
}
const doughMound = mech({
  id: 'crumb_dough_mound', label: 'Dough Mound', size: [2.6, 0.8, 2.6], tags: ['heat', 'dough', 'signature', 'rise', 'lift', 'bake'],
  description: 'SIGNATURE: a mound of bread dough. Warm, it RISES (up to 4x) and lifts whatever stands on it; hot for 3 s, it BAKES solid at that height for good. Ground-pound it before it bakes to knock it flat again.',
  props: { maxRise: N('Max rise (m)', 3, 1, 6, 0.25, 'Extra height when fully risen'), bakeAt: N('Bakes at heat', 1, 0.3, 4, 0.1, 'Heat level that bakes it (after 3 s)') },
  buildMesh: (part, kit) => { const g = kit.group(); const d = kit.cyl(1.17, 1.25, 0.8, 0xf6e3c0, 24); d.name = 'dough'; g.add(d); const sc = kit.box(0.9, 0.04, 0.12, 0xe2c69a); sc.position.y = 0.78; sc.rotation.y = 0.6; d.add(sc); return g; },
  colliders: () => [cyl(1.25, 0.8)],
  create: (part, ctx) => new DoughMound(part, ctx),
});

// ============================================================ Pop-Up Timer
class PopTimer extends Mech {
  constructor(part, ctx) { super(part, ctx); this.left = 0; this.dial = this.object3D.getObjectByName('dial'); this.cd = 0; this.was = false; }
  step(dt, ctx) {
    this.cd -= dt; const st = this.standing({ x: 0, z: 0, hx: 0.6, hz: 0.6, top: 0.9 });
    if (this.cd <= 0 && ((st && !this.was) || struck(this, ctx, 1.2))) { this.cd = 0.5; this.left = num(this.part, 'time', 10); this.sfx('switch', { pitch: 1.3 }); this.burst('sparkle', this.world(0, 1, 0), { count: 5 }); }
    this.was = st;
    if (this.left > 0) {
      const tick = Math.ceil(this.left * (this.left < 3 ? 4 : 1)); this.left -= dt; if (Math.ceil(this.left * (this.left < 3 ? 4 : 1)) !== tick && this.left > 0) this.sfx('blip', { pitch: this.left < 3 ? 1.6 : 1.1, volume: 0.3 });
      if (this.left <= 0) { this.left = 0; this.sfx('bell', { pitch: 1.3 }); this.burst('star', this.world(0, 1.2, 0), { count: 6 }); pulse(ctx, chan(this.part, 'channel', 'A'), 0.6); try { ctx.rules?.fire?.('hit', { entity: this }); } catch (e) {} }
    }
    if (this.dial) this.dial.rotation.y = (this.left / Math.max(1, num(this.part, 'time', 10))) * Math.PI * 2;
  }
}
const popTimer = mech({
  id: 'crumb_pop_timer', label: 'Pop-Up Timer', size: [1.2, 1, 1.2], tags: ['timer', 'signal', 'channel', 'clock', 'switch'],
  description: 'A big kitchen timer. Hop on it or hit it to twist it to its time; it ticks (faster near the end), rings and pulses its channel. Great for "beat the timer" doors.',
  props: { time: N('Time (s)', 10, 2, 60, 1, 'Countdown length'), channel: CH('A') },
  buildMesh: (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.cyl(0.55, 0.6, 0.55, C.porcelain, 24)); const dial = kit.group(); dial.name = 'dial'; dial.position.y = 0.55; g.add(dial); const top = kit.cyl(0.5, 0.52, 0.3, C.jam, 24); dial.add(top); const k = F.panel(0.6, 0.18, 0.16, C.porcelain, 0.05); k.position.y = 0.3; dial.add(k); const tick = kit.box(0.06, 0.05, 0.2, chanColor(chan(part, 'channel', 'A'))); tick.position.set(0, 0.55, 0.52); g.add(tick); return g; },
  colliders: () => [cyl(0.6, 0.85)],
  create: (part, ctx) => new PopTimer(part, ctx),
});

// ============================================================ Kitchen Scales (see-saw lift)
class Scales extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.beam = this.object3D.getObjectByName('beam'); this.panA = this.object3D.getObjectByName('panA'); this.panB = this.object3D.getObjectByName('panB'); this.span = clamp(num(part, 'span', 5), 2, 16); this.lift = clamp(num(part, 'lift', 3), 0.5, 10); this.on = false; }
  step(dt, ctx) {
    const s = this.span / 2; const onA = this.standing({ x: -s, z: 0, hx: 1.1, hz: 1.1, top: 1.6 + this.lift }), onB = this.standing({ x: s, z: 0, hx: 1.1, hz: 1.1, top: 1.6 + this.lift });
    const target = onA ? 1 : onB ? -1 : 0; this.k += (target - this.k) * Math.min(1, dt * 1.6);
    const yA = 1.2 - this.k * this.lift / 2, yB = 1.2 + this.k * this.lift / 2;
    const cs = this.colliders || []; if (cs[0]?.desc) { cs[0].desc.offset[1] = yA - 0.15; try { ctx.world?.collision?.refresh?.(cs[0]); } catch (e) {} } if (cs[1]?.desc) { cs[1].desc.offset[1] = yB - 0.15; try { ctx.world?.collision?.refresh?.(cs[1]); } catch (e) {} }
    if (this.panA) this.panA.position.y = yA; if (this.panB) this.panB.position.y = yB; if (this.beam) this.beam.rotation.z = Math.atan2(yB - yA, this.span);
    const on = this.k > 0.85; if (on !== this.on) { this.on = on; setSig(ctx, chan(this.part, 'channel', ''), on); if (on) this.sfx('bell', { pitch: 1.6, volume: 0.4 }); }
  }
}
const scales = mech({
  id: 'crumb_scales', label: 'Kitchen Scales', size: [7, 2.4, 2.4], tags: ['scales', 'balance', 'lift', 'see-saw', 'signal'],
  description: 'Old-fashioned balance scales as a lift: stand on one pan and it sinks while the other pan rises. Its channel is on while the far pan is fully up.',
  props: { span: N('Pan distance (m)', 5, 2, 16, 0.5, 'Distance between the pans'), lift: N('Travel (m)', 3, 0.5, 10, 0.25, 'How far the pans move'), channel: { ...CH(''), label: 'Channel (far pan up)' } },
  buildMesh: (part, kit) => {
    const s = clamp(num(part, 'span', 5), 2, 16) / 2; const g = kit.group(); g.add(kit.cyl(0.25, 0.5, 1.4, C.butterDark, 14));
    const beam = kit.box(s * 2, 0.12, 0.16, C.butter); beam.name = 'beam'; beam.position.y = 1.45; g.add(beam);
    for (const [n, x] of [['panA', -s], ['panB', s]]) { const p = kit.group(); p.name = n; p.position.set(x, 1.2, 0); const pan = kit.cyl(1.1, 0.9, 0.3, C.steel, 24); pan.position.y = -0.3; p.add(pan); const ch = cylC(kit, 0.02, 0.02, 0.6, C.steelDark, 4); ch.position.y = 0.3; p.add(ch); g.add(p); }
    return g;
  },
  colliders: (part) => { const s = clamp(num(part, 'span', 5), 2, 16) / 2; return [box(2.2, 0.3, 2.2, [-s, 1.05, 0]), box(2.2, 0.3, 2.2, [s, 1.05, 0]), cyl(0.4, 1.4)]; },
  create: (part, ctx) => new Scales(part, ctx),
});

// ============================================================ Salad Spinner (fling)
class Spinner extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spin = 0; this.a = 0; this.bowl = this.object3D.getObjectByName('bowl'); }
  step(dt, ctx) {
    const p = hero(ctx); const inside = this.standing({ x: 0, z: 0, hx: 1.5, hz: 1.5, top: 0.6 });
    if (inside) { this.spin = Math.min(1.6, this.spin + dt * 0.6); if (p && ctx.input?.jump?.pressed) { const pow = num(this.part, 'power', 14) * (0.4 + this.spin / 1.6 * 0.6); const ya = this.yaw + (num(this.part, 'exitAngle', 0) * Math.PI) / 180; p.vel.x = Math.sin(ya) * pow; p.vel.z = Math.cos(ya) * pow; p.vel.y = 7 + this.spin * 3; p.grounded = false; this.spin = 0; this.sfx('whoosh', { pitch: 0.8 }); this.burst('sparkle', p.pos.clone(), { count: 8, color: C.lime }); } }
    else this.spin = Math.max(0, this.spin - dt * 0.8);
    this.a += this.spin * 8 * dt; if (this.bowl) this.bowl.rotation.y = this.a;
    if (inside && p && p.vel) { const l = this.playerLocal(); if (l) { const r = Math.hypot(l.x, l.z); if (r > 0.1) { const w = this.spin * 3; p.vel.x += (-l.z / r) * w * dt * 4; p.vel.z += (l.x / r) * w * dt * 4; } } }
  }
}
const spinner = mech({
  id: 'crumb_salad_spinner', label: 'Salad Spinner', size: [3.4, 0.7, 3.4], tags: ['spinner', 'fling', 'launch', 'ride'],
  description: 'Hop into the bowl: it spins up the longer you stay. Press Jump to be flung out along its arrow: the faster it spins, the further you fly.',
  props: { power: N('Fling power', 14, 4, 30, 0.5, 'Horizontal speed at full spin'), exitAngle: N('Exit angle', 0, -180, 180, 5, 'Direction of the fling (degrees from its front)') },
  buildMesh: (part, kit) => { const g = kit.group(); const base = kit.cyl(1.7, 1.5, 0.3, C.mintDark, 28); g.add(base); const bowl = kit.group(); bowl.name = 'bowl'; bowl.position.y = 0.3; g.add(bowl); const b = kit.torus(1.5, 0.12, C.lime); b.geometry.translate(0,-1.62,0); b.rotation.x = Math.PI / 2; b.position.y = 0.3; bowl.add(b); for (let i = 0; i < 8; i++) { const r = kit.box(0.06, 0.32, 1.4, C.porcelain); r.geometry.translate(0, 0, 0.7); r.rotation.y = (i / 8) * Math.PI * 2; bowl.add(r); } const ar = kit.box(0.3, 0.05, 0.9, emis(kit, 0xffd23f, 0.6)); const ea = (num(part, 'exitAngle', 0) * Math.PI) / 180; ar.position.set(Math.sin(ea) * 2.1, 0.03, Math.cos(ea) * 2.1); ar.rotation.y = ea; g.add(ar); g.userData.refs = { bowl }; return g; },
  colliders: () => [cyl(1.7, 0.3)],
  create: (part, ctx) => new Spinner(part, ctx),
});

// ============================================================ Pasta Rope (climb / swing; heat lengthens it)
class PastaRope extends HeatReader {
  constructor(part, ctx) { super(part, ctx); this.L0 = clamp(num(part, 'length', 5), 1, 30); this.L = this.L0; this.strand = this.object3D.getObjectByName('strand'); }
  step(dt, ctx) {
    const h = this.sample(dt, ctx, -this.L / 2); const want = this.L0 * (h > 0.3 ? 1.5 : 1); this.L += (want - this.L) * Math.min(1, dt * 0.8);
    const c = this.colliders?.[0]; if (c?.desc && Math.abs(c.desc.h - this.L) > 0.01) { c.desc.h = this.L; c.desc.offset[1] = -this.L; try { ctx.world?.collision?.refresh?.(c); } catch (e) {} }
    if (this.strand) { this.strand.scale.y = this.L / this.L0; this.strand.rotation.z = Math.sin(this.t * 1.4) * (h > 0.3 ? 0.08 : 0.03); }
  }
}
const pastaRope = mech({
  id: 'crumb_pasta_rope', label: 'Pasta Rope', size: [0.4, 5, 0.4], tags: ['climb', 'rope', 'spaghetti', 'swing', 'heat', 'vertical'],
  description: 'A long strand of spaghetti hanging from where you place it (place it under a shelf or ledge). Grab on to climb and swing. Heat cooks it: it grows 50% longer and limper.',
  props: { length: N('Length (m)', 5, 1, 30, 0.5, 'How far it hangs down', { soft: [1, 16], hard: [1, 30] }) },
  buildMesh: (part, kit) => { const L = clamp(num(part, 'length', 5), 1, 30); const g = kit.group(); const s = kit.group(); s.name = 'strand'; g.add(s); const st = kit.cyl(0.09, 0.09, L, 0xf2d27a, 8); st.position.y = -L; s.add(st); const knot = kit.sphere(0.18, 0xe8c060); knot.position.y = -0.1; g.add(knot); for (let y = 1; y < L; y += 1.2) { const k = kit.torus(0.11, 0.03, 0xe0bc60); k.rotation.x = Math.PI / 2; k.position.y = -y; s.add(k); } return g; },
  colliders: (part) => { const L = clamp(num(part, 'length', 5), 1, 30); return [{ shape: 'cyl', offset: [0, -L, 0], radius: 0.45, h: L, climb: 'rope', flags: { solid: false, sensor: true, climb: 'rope' } }]; },
  create: (part, ctx) => new PastaRope(part, ctx),
});

// ============================================================ Drainer Rack (wall-kick plates, any length)
const rackPlates = (part) => clamp(Math.round(num(part, 'count', 4)), 2, 40);
const drainerRack = mech({
  id: 'crumb_drainer_rack', label: 'Drainer Rack', size: [3, 3, 4], tags: ['plates', 'wall kick', 'wall jump', 'vertical', 'rack'],
  description: 'Dinner plates standing on edge in a wire rack: a row of thin walls to wall-kick up between, or to weave through. Set how many plates and how far apart; the rack grows to fit.',
  props: { count: N('Plates', 4, 2, 40, 1, 'How many plates'), gap: N('Gap (m)', 1.6, 0.8, 4, 0.1, 'Space between plates'), height: N('Plate size (m)', 3, 1.5, 8, 0.25, 'Diameter of each plate') },
  buildMesh: (part, kit) => { const n = rackPlates(part), gap = clamp(num(part, 'gap', 1.6), 0.8, 4), D = clamp(num(part, 'height', 3), 1.5, 8); const g = kit.group(); const L = (n - 1) * gap; const rail = kit.box(0.08, 0.08, L + 0.6, C.steel); rail.position.set(-D * 0.35, 0.1, 0); g.add(rail); const rail2 = rail.clone(); rail2.position.x = D * 0.35; g.add(rail2);
    for (let i = 0; i < n; i++) { const pl = plateMesh(kit, D / 2, 0.12); pl.rotation.x = Math.PI / 2; pl.position.set(0, D / 2 + 0.05, -L / 2 + i * gap); g.add(pl); } return g; },
  colliders: (part) => { const n = rackPlates(part), gap = clamp(num(part, 'gap', 1.6), 0.8, 4), D = clamp(num(part, 'height', 3), 1.5, 8); const L = (n - 1) * gap; // Match the porcelain base and flared lip of plateMesh at each depth.
    const disc = (u,v) => {
      const t=(v+1)/2, radius=t<.6 ? .6+t/6 : .72+.7*(t-.6);
      return .5*Math.sqrt(Math.max(0, radius*radius-u*u));
    };
    return Array.from({ length: n }, (_, i) => surface(D,D,0.12,(u,v)=>.5+disc(u,v),[0,.05,-L/2+i*gap+.06],{},(u,v)=>.5-disc(u,v))); },
});

// ============================================================ Candle (lightable heat source)
class Candle extends Mech {
  constructor(part, ctx) { super(part, ctx); this.lit = bool(part, 'lit', false); this.flame = this.object3D.getObjectByName('flame'); this.heatR = clamp(num(part, 'radius', 3), 1, 8); addHeat(ctx, this); this.vis(); }
  heatPower() { return this.lit && this.alive !== false ? num(this.part, 'power', 1) : 0; }
  heatPos() { return this.world(0, 1.4, 0); }
  vis() { if (this.flame) this.flame.visible = this.lit; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on !== this.lit) { this.lit = on; this.vis(); } }
    if (!ch && struck(this, ctx, 1.1) && !this._cd) { this.lit = !this.lit; this.vis(); this._cd = 0.4; this.sfx(this.lit ? 'fire' : 'whoosh', { volume: 0.5 }); }
    if (this._cd) this._cd = Math.max(0, this._cd - dt);
    if (this.flame && this.lit) this.flame.scale.set(1 + Math.sin(this.t * 17) * 0.1, 1 + Math.sin(this.t * 11) * 0.15, 1);
  }
  onHit(hit) { if ((hit?.element || hit?.kind) === 'fire') { this.lit = true; this.vis(); } else if ((hit?.element || hit?.kind) === 'ice' || (hit?.element || hit?.kind) === 'water') { this.lit = false; this.vis(); } }
}
const candle = mech({
  id: 'crumb_candle', label: 'Candle', size: [0.7, 1.6, 0.7], tags: ['heat', 'fire', 'light', 'candle', 'switch'],
  description: 'A birthday-size candle (to you, a pillar). Hit it to light or snuff it, or give it a channel. Lit, it is a small heat source: it melts chocolate, rises dough, bakes batter, softens jelly guards.',
  props: { lit: { type: 'bool', label: 'Starts lit', default: false }, power: N('Heat', 1, 0.2, 3, 0.1, 'Heat power when lit'), radius: N('Heat radius (m)', 3, 1, 8, 0.5, 'How far its heat reaches'), channel: { ...CH(''), label: 'Lit by channel (optional)' } },
  buildMesh: (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.3, 0.32, 1.3, C.pink, 16)); for (let i = 0; i < 3; i++) { const s = kit.torus(0.31, 0.03, C.icing); s.rotation.x = Math.PI / 2; s.position.y = 0.3 + i * 0.4; s.rotation.z = 0.3; g.add(s); } const wick = kit.cyl(0.02, 0.02, 0.12, C.black, 4); wick.position.y = 1.3; g.add(wick); const fl = kit.blob(0.12, emis(kit, 0xffb347, 1.2), undefined, 1, 1.8, 1); fl.name = 'flame'; fl.position.y = 1.5; fl.castShadow = false; g.add(fl); return g; },
  colliders: () => [cyl(0.32, 1.3)],
  create: (part, ctx) => new Candle(part, ctx),
});

export const MECHS2 = [soupLake, bakedCake, chocBlock, doughMound, popTimer, scales, spinner, pastaRope, drainerRack, candle];

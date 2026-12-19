// W7-07 Hatchery and pal evolution parts (runtime in systems/hatchery.js via ctx.pals.hatch; HUD in ui/hud/pals.js).
//   hatch_egg_<franchise> x16   egg pickups: go to your egg pouch (max 3, saved), warm up as you walk, hatch into that franchise's critter
//   hatchery_nest               incubator: stand at it to settle pouch eggs; they hatch in props.hatchTime s (x2 with its heat lamp or a
//                               fire source such as elem_brazier nearby). props.egg preloads an egg (a franchise id)
//   hatch_pal_den               your saved roster: stand in front to see it; keys 1-6 pick who follows you (max 3), E pages; heals pals
//   hatch_treat_pepper          Fire Pepper Puff: spicy (counts double) -> fiery evolution;  hatch_treat_honey  Honey Cloud Cake: sweet
//   hatch_growth_gummy          Growth Gummy: the pal that eats it gains a whole level
// Export hatcheryShowcase: a hollow with a den, two nests, eggs, treats, a starter pal house and critters to tame and fight.
import { consumePress } from '../../play/Input.js';
import * as THREE from 'three';
import { defineProp } from '../../systems/api.js';
import { Collectible, burst, sound } from '../../gfx/partkit.js';
import { Mech } from '../../parts/mech_util.js';
import { box, cyl, sensorCyl } from '../../collision/shapes.js';
import { FRANCHISES } from '../../core/constants.js';
import { buildEgg, EGG_NAMES, frAccent, POUCH } from '../../systems/hatchery.js';

const WOOD = 0x9a6234, WOOD_D = 0x6b4122, TWIG = 0x8a5a2e, STRAW = 0xe8c35a, MOSS = 0x6fb84a, PINK = 0xff7ab8;
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const H = (ctx) => ctx?.pals?.hatch || null;
const strP = (part, k, d) => { const v = part?.props?.[k]; return typeof v === 'string' ? v : d; };
const numP = (part, k, d) => { const v = Number(part?.props?.[k]); return part?.props?.[k] == null || !Number.isFinite(v) ? d : v; };
const boolP = (part, k, d) => { const v = part?.props?.[k]; return v == null ? d : !!v; };
const _v = new THREE.Vector3();
const frIds = FRANCHISES.map((f) => f.id);
const disposeTree = (o) => o?.traverse?.((m) => { if (m.isMesh && !m.geometry?.userData?.shared) m.geometry?.dispose?.(); });

// ------------------------------------------------------------------ eggs
class EggPickup extends Collectible {
  constructor(part, ctx, fr) { super(part, ctx, { spinRate: 1.2, bobAmp: 0.08, radius: 0.8, centerY: 0.6 }); this.fr = fr; }
  collect(ctx) {
    if (!this.canCollect(ctx)) return;
    const h = H(ctx);
    if (h && !h.addEgg(this.fr, strP(this.part, 'species', ''), this.pos.clone().setY(this.pos.y + 0.7))) return; // pouch full: stays put
    super.collect(ctx);
  }
  onCollect(ctx) {
    burst(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.7), { count: 18, color: frAccent(this.fr) });
    sound(ctx, 'pickup', { pos: this.pos, pitch: 1.3 }); sound(ctx, 'oneup', { pos: this.pos, pitch: 1.6, volume: 0.5 });
    if (!H(ctx)) toast(ctx, 'An egg! (pals are off here)');
  }
}
const eggs = frIds.map((fr) => {
  const f = FRANCHISES.find((x) => x.id === fr);
  return {
    id: 'hatch_egg_' + fr, category: 'items', label: EGG_NAMES[fr] || (f.label + ' Egg'), tier: 0,
    tags: ['egg', 'pal', 'hatch', 'hatchery', 'pet', fr],
    description: `An egg from ${f.label}. Pick it up (pouch holds ${POUCH}): it warms as you walk, or settle it in a Hatchery Nest. Hatches into a ${f.label} critter pal (leave species blank for a surprise)`,
    size: [1, 1.3, 1], scaleMode: 'none', props: { species: { type: 'text', label: 'Species (part id, blank = surprise)', default: '' } },
    buildMesh: (part, kit) => {
      const g = kit.group();
      const nest = kit.torus(0.34, 0.09, TWIG); nest.rotation.x = Math.PI / 2; nest.position.y = 0.05; g.add(nest);
      for (let i = 0; i < 6; i++) { const s = kit.box(0.34, 0.03, 0.05, STRAW); const a = i * 1.05; s.position.set(Math.sin(a) * 0.3, 0.16, Math.cos(a) * 0.3); s.rotation.y = a + 1.2; g.add(s); }
      const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.2;
      const e = buildEgg(kit, fr, 1); spin.add(e);
      const rr = kit.sparkleRing(0.42, frAccent(fr)); rr.position.y = 0.32; spin.add(rr);
      g.add(spin);
      return g;
    },
    colliders: () => [sensorCyl(0.7, 1.3)],
    create: (part, ctx) => new EggPickup(part, ctx, fr),
  };
});

// ------------------------------------------------------------------ nest
const SLOT = [[-0.42, 0.25], [0.42, 0.25], [0, -0.38]];
class Nest extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.hatchTime = Math.max(3, Math.min(600, numP(part, 'hatchTime', 20)));
    this.warm = boolP(part, 'warm', true);
    this.slots = [null, null, null]; this.fireT = 0; this.fire = false; this.nearT = 0; this.emberT = 0; this.hintT = -9;
    this.glowDisc = this.object3D.getObjectByName('nestGlow'); this.bulb = this.object3D.getObjectByName('nestBulb');
    this.eggRoot = this.object3D.getObjectByName('nestEggs') || this.object3D;
    const pre = strP(part, 'egg', '');
    if (pre && frIds.includes(pre)) this.place({ id: 'pre' + part.id, fr: pre, species: strP(part, 'species', ''), k: 0, runtime: true }, 0);
    this.reg = false;
  }
  place(egg, i) {
    const kit = this.ctx.kit; if (!kit) return;
    const m = buildEgg(kit, egg.fr, 0.9); m.position.set(SLOT[i][0], 0.32, SLOT[i][1]); this.eggRoot.add(m);
    this.slots[i] = { egg, mesh: m };
  }
  get rate() { return (this.warm ? 2 : 1) * (this.fire ? 1.5 : 1) / this.hatchTime; }
  step(dt, ctx) {
    const h = H(ctx);
    if (h && !this.reg) { this.reg = true; h.addNest(this); }
    // fire nearby (brazier, campfire, torches...) speeds things up
    if ((this.fireT -= dt) <= 0) {
      this.fireT = 2;
      this.fire = !!(ctx.world?.entitiesInRadius?.(this.pos, 6, (e) => e !== this && /brazier|campfire|bonfire|torch|fireplace|hearth/.test(e.part?.type || ''))?.length);
    }
    const p = this.player;
    const near = p && !p.dead && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 2.8 && Math.abs(p.pos.y - this.pos.y) < 2.5;
    if (near && h) {
      const free = this.slots.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0);
      if (free.length && h.pouchCount() > 0) {
        const got = h.nestTake(this, free.length);
        got.forEach((e, k) => this.place(e, free[k]));
        if (got.length) {
          this.sfx('pickup', { pitch: 0.9 }); this.burst('sparkle', this.world(0, 0.8, 0), { count: 16, color: 0xffb03a });
          toast(ctx, `${got.length === 1 ? (EGG_NAMES[got[0].fr] || 'Egg') + ' settles' : got.length + ' eggs settle'} into the nest: ${Math.ceil((1 - got[0].k) / this.rate)} s to hatch${this.warm || this.fire ? ' (cosy and warm!)' : ''}`);
        }
      } else if (!this.slots.some(Boolean) && ctx.time - this.hintT > 8) { this.hintT = ctx.time; toast(ctx, 'An empty nest: bring an egg here to hatch it'); }
    }
    // incubate
    let warmest = 0;
    for (let i = 0; i < 3; i++) {
      const s = this.slots[i]; if (!s) continue;
      const e = s.egg;
      if (!e.runtime && h && !h.data.eggs.includes(e)) { this.clearSlot(i); continue; } // hatched elsewhere
      e.k = Math.min(1, e.k + dt * this.rate); warmest = Math.max(warmest, e.k);
      const k = e.k, m = s.mesh;
      m.rotation.z = Math.sin(this.t * (3 + k * 16) + i) * k * k * 0.35; m.rotation.x = Math.cos(this.t * (2 + k * 11) + i) * k * k * 0.15;
      m.position.y = 0.32 + (k > 0.85 ? Math.abs(Math.sin(this.t * 18 + i)) * 0.05 : 0);
      if (k >= 1) {
        const at = this.world(SLOT[i][0], 0.4, SLOT[i][1]);
        this.clearSlot(i);
        if (h) { h.hatch(e, at); h.mark(); }
        else { this.burst('confetti', at, { count: 20 }); toast(ctx, 'It hatched... but pals are off here'); }
      }
    }
    if (this.glowDisc) { const on = warmest > 0; this.glowDisc.visible = on; if (on) { const s = 1 + Math.sin(this.t * 3) * 0.06; this.glowDisc.scale.set(s, 1, s); } }
    if (this.bulb) this.bulb.scale.setScalar(this.warm ? 1 + Math.sin(this.t * 4) * 0.08 : 0.85);
    if (warmest > 0 && (this.emberT -= dt) <= 0) { this.emberT = 0.5 - warmest * 0.3; this.burst(this.warm || this.fire ? 'ember' : 'sparkle', this.world((Math.random() - 0.5) * 0.8, 0.7, (Math.random() - 0.5) * 0.8), { count: 1 + Math.round(warmest * 2), color: 0xffb03a }); }
  }
  clearSlot(i) { const s = this.slots[i]; if (!s) return; this.slots[i] = null; s.mesh.parent?.remove(s.mesh); disposeTree(s.mesh); }
  hudInfo() { return this.slots.filter(Boolean).map((s) => s.egg.k); }
  dispose() { try { H(this.ctx)?.removeNest(this); } catch (e) {} for (let i = 0; i < 3; i++) this.clearSlot(i); super.dispose?.(); }
}
const nest = {
  id: 'hatchery_nest', category: 'items', label: 'Hatchery Nest', tier: 0, tags: ['egg', 'nest', 'hatch', 'hatchery', 'pal', 'incubator', 'pet'],
  description: 'A cosy twig nest with a heat lamp. Stand at it to settle eggs from your pouch (3 slots); they wobble, crack and hatch into pals. The heat lamp or a fire nearby (a brazier) hatches them faster',
  size: [2.6, 2.4, 2.6], scaleMode: 'none',
  props: {
    hatchTime: { type: 'number', label: 'Hatch time (s, before warmth)', default: 20, min: 3, max: 600, step: 1 },
    warm: { type: 'bool', label: 'Heat lamp (x2 speed)', default: true },
    egg: { type: 'select', label: 'Preloaded egg', default: 'none', options: ['none', ...frIds] },
    species: { type: 'text', label: 'Preloaded species (blank = surprise)', default: '' },
  },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const base = kit.cyl(1.25, 1.35, 0.14, 0x8a6a4a, 24); g.add(base);
    const rim = kit.torus(0.95, 0.22, TWIG); rim.rotation.x = Math.PI / 2; rim.position.y = 0.0; g.add(rim);
    const rim2 = kit.torus(0.8, 0.14, WOOD); rim2.rotation.x = Math.PI / 2; rim2.position.y = 0.22; g.add(rim2);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const s = kit.box(0.7, 0.05, 0.06, i % 2 ? TWIG : WOOD_D); s.position.set(Math.sin(a) * 1.0, 0.26 + (i % 3) * 0.05, Math.cos(a) * 1.0); s.rotation.set(0, a + 1.4, (i % 2 ? 0.3 : -0.3)); g.add(s); }
    const straw = kit.blob(0.85, STRAW, undefined, 1, 0.22, 1); straw.position.y = 0.12; g.add(straw);
    for (let i = 0; i < 10; i++) { const s = kit.box(0.4, 0.03, 0.05, 0xf2d27a); const a = i * 2.3; s.position.set(Math.sin(a) * 0.55, 0.3, Math.cos(a) * 0.55); s.rotation.y = a; g.add(s); }
    const glowD = kit.cyl(0.85, 0.85, 0.02, kit.glow(0xffa040, { opacity: 0.35 }), 24); glowD.position.y = 0.31; glowD.name = 'nestGlow'; glowD.visible = false; glowD.castShadow = false; g.add(glowD);
    const eggs = kit.group(); eggs.name = 'nestEggs'; g.add(eggs);
    if (boolP(part, 'warm', true)) {
      const post = kit.cyl(0.06, 0.08, 2.1, WOOD_D, 8); post.position.set(1.15, 0.1, -0.9); g.add(post);
      const arm = kit.cyl(0.05, 0.05, 0.9, WOOD_D, 8); arm.rotation.z = Math.PI / 2; arm.position.set(1.15, 2.1, -0.9); g.add(arm);
      const shade = kit.cone(0.28, 0.3, 0xc0463a, 14); shade.rotation.x = Math.PI; shade.position.set(0.72, 2.15, -0.9); g.add(shade);
      const bulb = kit.sphere(0.13, kit.glow(0xffc04a)); bulb.position.set(0.72, 1.72, -0.9); bulb.name = 'nestBulb'; bulb.castShadow = false; g.add(bulb);
      const cone = kit.cone(0.75, 1.4, kit.glow(0xffc04a, { opacity: 0.12 }), 16); cone.position.set(0.36, 0.35, -0.45); cone.castShadow = false; g.add(cone);
    }
    const tag = kit.roundedBox(0.7, 0.32, 0.06, 0.04, 0xfff4de); tag.position.set(-1.05, 0.18, 0.75); tag.rotation.set(-0.5, -0.6, 0); g.add(tag);
    const eg = kit.blob(0.08, PINK, undefined, 0.9, 1.2, 0.5); eg.position.set(-1.03, 0.33, 0.8); eg.rotation.y = -0.6; g.add(eg);
    return g;
  },
  colliders: () => [cyl(1.3, 0.16)],
  create: (part, ctx) => new Nest(part, ctx),
};

// ------------------------------------------------------------------ den
class Den extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.inside = false; this.lamps = [0, 1, 2, 3, 4, 5].map((i) => this.object3D.getObjectByName('denLamp' + i)); this.lt = 0; this.smokeT = 0;
    this.flag = this.object3D.getObjectByName('denFlag');
  }
  step(dt, ctx) {
    const h = H(ctx), P = ctx.pals;
    if (this.flag) this.flag.rotation.y = Math.sin(this.t * 2.5) * 0.3;
    if ((this.smokeT -= dt) <= 0) { this.smokeT = 1.2; this.burst('smoke', this.world(1.1, 3.6, -0.6), { count: 1, size: 0.6 }); }
    const l = this.playerLocal(); if (!l || !h) return;
    const inside = Math.abs(l.x) < 3.2 && l.z > 0.6 && l.z < 5.5 && l.y > -1 && l.y < 3;
    if (inside) {
      h.denNear(this);
      if (!this.inside) {
        const n = P?.healAll?.() || 0;
        if (n) { toast(ctx, 'Your pals had a snooze in the den and feel great!'); this.sfx('heal'); }
        // nobody following yet: your saved party bounds out
        if (P && !P.count) {
          const act = h.activeRecs().slice(0, P.max); const recs = act.length ? act : h.data.roster.slice(0, P.max);
          for (const r of recs) P._spawn(r, this.world((Math.random() - 0.5) * 2, 0.4, 2.2), this.yaw);
          if (recs.length) { h.syncActive(); h.save(); this.burst('confetti', this.world(0, 1.2, 2), { count: 20 }); this.sfx('cheer', { volume: 0.6 }); toast(ctx, `${recs.map((r) => r.name).join(', ')} ${recs.length > 1 ? 'come' : 'comes'} running out of the den!`); }
        }
        this.sfx('door', { pitch: 1.3, volume: 0.6 });
      }
      const inp = ctx.input;
      if (inp && inp.spellSel >= 0 && inp.spellSel < 6) { const sel = inp.spellSel; inp.spellSel = -1; if (!h.denToggle(sel)) this.sfx('empty'); else this.burst('sparkle', this.world(0, 1.4, 2.2), { count: 10, color: PINK }); }
      if (inp?.action?.pressed && h.data.roster.length > 6) { consumePress(inp); h.denNextPage(); }
    }
    this.inside = inside;
    if ((this.lt -= dt) <= 0) {
      this.lt = 0.4;
      const n = h.data.roster.length, on = P?.count ?? 0;
      this.lamps.forEach((m, i) => { if (!m) return; m.material = this.ctx.kit.glow(i < on ? PINK : i < n ? 0xffd9a8 : 0x4a3a4a); });
    }
  }
}
const den = {
  id: 'hatch_pal_den', category: 'items', label: 'Pal Den', tier: 0, tags: ['pal', 'den', 'roster', 'pet', 'house', 'hatchery', 'party', 'choose'],
  description: 'Your saved pal roster lives here. Stand in front of it: your pals heal, your saved party comes out, and keys 1-6 choose who follows you (max 3; E flips the page). Pals you tame or hatch are saved',
  size: [5, 4, 4.4], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const mound = kit.blob(2.2, 0x9a7a4a, undefined, 1, 0.72, 0.9); mound.position.set(0, -0.05, -0.6); g.add(mound);
    const moss = kit.blob(2.05, MOSS, undefined, 1.04, 0.5, 0.94); moss.position.set(0, 1.25, -0.65); g.add(moss);
    for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.43; const lf = kit.blob(0.42, i % 2 ? 0x5aa83a : 0x7fc85a, undefined, 1, 0.5, 1); lf.position.set(Math.sin(a) * 1.7, 2.55 - Math.abs(a) * 0.4, -0.6 + Math.cos(a) * 0.9); g.add(lf); }
    // round door with frame
    const frame = kit.cyl(0.95, 0.95, 0.25, WOOD, 28); frame.rotation.x = Math.PI / 2; frame.position.set(0, 1.0, 1.0); g.add(frame);
    const door = kit.cyl(0.78, 0.78, 0.2, 0x5a2e4a, 28); door.rotation.x = Math.PI / 2; door.position.set(0, 1.0, 1.08); g.add(door);
    const knob = kit.sphere(0.07, 0xffd23f); knob.position.set(0.45, 0.9, 1.28); g.add(knob);
    const paw = kit.group(); paw.position.set(0, 1.05, 1.3);
    const pad = kit.blob(0.15, PINK, undefined, 1, 0.85, 0.4); pad.position.y = -0.18; paw.add(pad);
    for (let i = 0; i < 4; i++) { const t = kit.sphere(0.055, PINK); t.position.set((i - 1.5) * 0.11, 0.02 + (i === 1 || i === 2 ? 0.05 : 0), 0); paw.add(t); }
    g.add(paw);
    // windows + chimney + flag
    for (const sx of [-1, 1]) { const w = kit.cyl(0.3, 0.3, 0.12, kit.glow(0xffe0a0), 16); w.rotation.x = Math.PI / 2; w.position.set(sx * 1.45, 1.4, 0.55); w.rotation.y = sx * -0.5; g.add(w); const wf = kit.torus(0.3, 0.05, WOOD_D); wf.position.set(sx * 1.45, 1.1, 0.6); wf.rotation.y = sx * -0.5; g.add(wf); }
    const chim = kit.cyl(0.22, 0.26, 1.1, 0xb05a3a, 10); chim.position.set(1.1, 2.4, -0.6); g.add(chim);
    const pole = kit.cyl(0.04, 0.04, 1.2, 0xffffff, 6); pole.position.set(-1.0, 2.5, -0.4); g.add(pole);
    const fl = kit.group(); fl.name = 'denFlag'; fl.position.set(-1.0, 3.45, -0.4);
    const cloth = kit.box(0.04, 0.3, 0.5, PINK); cloth.position.set(0, 0, 0.26); fl.add(cloth);
    const hh = kit.heart(0.12, 0xffffff); hh.position.set(0.03, -0.08, 0.26); hh.rotation.y = Math.PI / 2; fl.add(hh); g.add(fl);
    // name board with 6 roster lamps
    const board = kit.roundedBox(2.4, 0.5, 0.1, 0.05, 0xfff4de); board.position.set(0, 2.1, 1.05); g.add(board);
    const brim = kit.roundedBox(2.55, 0.62, 0.06, 0.05, WOOD_D); brim.position.set(0, 2.04, 1.0); g.add(brim);
    for (let i = 0; i < 6; i++) { const m = kit.sphere(0.1, kit.glow(0x4a3a4a)); m.name = 'denLamp' + i; m.position.set(-0.95 + i * 0.38, 2.25, 1.12); m.castShadow = false; g.add(m); }
    // three cushions (the follower slots) + a food bowl
    for (let i = 0; i < 3; i++) { const c = kit.roundedBox(0.9, 0.22, 0.9, 0.1, [0xff9ac8, 0x9fd8ff, 0xffd27a][i]); c.position.set((i - 1) * 1.3, 0, 2.6); c.rotation.y = (i - 1) * 0.2; g.add(c); }
    const bowl = kit.cyl(0.26, 0.2, 0.14, 0x4d8dff, 16); bowl.position.set(2.1, 0, 1.6); g.add(bowl);
    const kib = kit.blob(0.18, 0xc98a4b, undefined, 1.2, 0.4, 1.2); kib.position.set(2.1, 0.12, 1.6); g.add(kib);
    const mat = kit.cyl(1.6, 1.6, 0.03, 0xd9b48a, 28); mat.position.set(0, 0, 2.7); mat.scale.set(1.4, 1, 0.8); g.add(mat);
    return g;
  },
  colliders: () => [box(3.8, 2.4, 2.6, [0, 0, -0.7]), box(2.4, 1.2, 1.6, [0, 2.4, -0.7])],
  create: (part, ctx) => new Den(part, ctx),
};

// ------------------------------------------------------------------ treats
const treat = (id, label, flavour, desc, make, extra = {}) => defineProp({
  id, label, category: 'items', tier: 0, tags: ['treat', 'pal', 'food', 'tame', 'hatchery', 'evolve', ...(extra.tags || [])],
  description: desc, shape: 'ball', radius: 0.22, mass: 0.3, bounce: 0.25, roll: false, carry: 'hand', kickable: true, throwSpeed: 12, hit: { kind: 'ball', damage: 0 }, treat: flavour,
  ...extra,
  buildMesh: (kit) => { const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.22; const m = make(kit); m.position.y = -0.22; spin.add(m); return kit.group(spin); },
});
const pepper = treat('hatch_treat_pepper', 'Fire Pepper Puff', 'hatch_spicy',
  'Spicy! Drop it by one of your pals: it gobbles it (double XP) and leans toward the Fiery evolution. Also lures wild critters', (kit) => {
    const g = kit.group();
    const b = kit.blob(0.17, 0xe8321e, undefined, 0.9, 1.4, 0.9); g.add(b);
    const tip = kit.cone(0.09, 0.16, 0xe8321e, 10); tip.rotation.x = Math.PI; tip.position.y = 0.02; g.add(tip);
    const st = kit.cyl(0.03, 0.04, 0.12, 0x3f9a3a, 8); st.position.y = 0.46; st.rotation.z = 0.4; g.add(st);
    const cap = kit.blob(0.08, 0x4fbf4a, undefined, 1.2, 0.4, 1.2); cap.position.y = 0.43; g.add(cap);
    const fl = kit.cone(0.05, 0.14, kit.glow(0xffb03a), 6); fl.position.set(0.12, 0.38, 0); fl.rotation.z = -0.5; fl.castShadow = false; g.add(fl);
    return g;
  }, { tags: ['spicy', 'fire'] });
const honey = treat('hatch_treat_honey', 'Honey Cloud Cake', 'hatch_sweet',
  'Sweet and fluffy. Drop it by one of your pals: it munches it (double XP) and leans toward the Gentle evolution. Also lures wild critters', (kit) => {
    const g = kit.group();
    const c = kit.cyl(0.2, 0.18, 0.16, 0xffe2a8, 16); g.add(c);
    const fr = kit.blob(0.2, 0xfffaf2, undefined, 1, 0.45, 1); fr.position.y = 0.14; g.add(fr);
    for (let i = 0; i < 3; i++) { const d = kit.blob(0.05, 0xffb020, undefined, 1, 1.4, 1); const a = i * 2.1; d.position.set(Math.sin(a) * 0.17, 0.06, Math.cos(a) * 0.17); g.add(d); }
    const ch = kit.sphere(0.06, 0xff5f8f); ch.position.y = 0.24; g.add(ch);
    return g;
  }, { tags: ['sweet', 'calm'] });
const gummy = treat('hatch_growth_gummy', 'Growth Gummy', 'hatch_gummy',
  'A wobbly rainbow gummy. The pal that eats it grows a whole level at once. Great for reaching an evolution', (kit) => {
    const g = kit.group();
    const cols = [0xff5f8f, 0xffd23f, 0x52d06a, 0x4d8dff];
    cols.forEach((c, i) => { const b = kit.roundedBox(0.3 - i * 0.04, 0.1, 0.3 - i * 0.04, 0.04, kit.glow(c, { opacity: 0.85 })); b.position.y = i * 0.09; b.castShadow = false; g.add(b); });
    const s = kit.star(0.08, 0.04, 'gold'); s.position.y = 0.38; g.add(s);
    return g;
  }, { palLevelUp: true, tags: ['level', 'xp', 'gummy'] });

// ------------------------------------------------------------------ showcase
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'htc' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  add('ground_slab', [0, 0, 0], { scale: [8, 1, 8] });
  add('start', [0, 1, 4], { yaw: 180 });
  add('signpost', [-1.6, 1, 1.8], { props: { text: 'Eggs? Take them to a Nest!' } }); // R2-C first-time hint
  // the den and a starter pal
  add('hatch_pal_den', [0, 1, -14], { yaw: 0 });
  add('pal_house', [-7, 1, -6], { yaw: 40, props: { adopt: 'enemy_walker' } });
  add('gear_pal_bug_net', [2, 1, 1]);
  // treats: spicy row (left) / sweet row (right) / growth gummies (centre)
  for (let i = 0; i < 4; i++) add('hatch_treat_pepper', [-3.4 - i * 0.9, 1.3, 0]);
  for (let i = 0; i < 4; i++) add('hatch_treat_honey', [3.4 + i * 0.9, 1.3, 0]);
  for (let i = 0; i < 4; i++) add('hatch_growth_gummy', [-1.2 + i * 0.8, 1.3, -3]);
  add('pal_treat_realm', [-7.5, 1.3, 0.8]); add('pal_treat_meadow', [7.5, 1.3, 0.8]);
  // hatchery corner: warm nest with an egg already in it, a cold nest by a brazier, eggs to collect
  add('hatchery_nest', [12, 1, -8], { props: { hatchTime: 24, warm: true, egg: 'meadow' } });
  add('hatchery_nest', [17, 1, -2], { props: { hatchTime: 30, warm: false } });
  add('elem_brazier', [19.5, 1, -0.5]);
  const eggFr = ['star', 'realm', 'gloom', 'frost', 'crumb', 'fern'];
  eggFr.forEach((fr, i) => add('hatch_egg_' + fr, [9 + (i % 3) * 2.2, 1, 3 + Math.floor(i / 3) * 2.4]));
  // wild critters to befriend / spar with (west meadow)
  for (const [x, z, t] of [[-20, -8, 'enemy_walker'], [-23, -14, 'enemy_walker'], [-18, -19, 'enemy_mole'], [-25, -3, 'realm_bog_slimelet'], [-21, 4, 'star_comet_pup']]) add(t, [x, 1, z], { yaw: x * 7 });
  for (const [x, z] of [[-10, -20], [6, -22], [-24, -18]]) add('pal_dig_spot', [x, 1, z], { props: { reward: 'coins', amount: 4 } });
  for (const [x, z] of [[-4, 8], [4, 9], [-12, 10], [14, 12]]) add('coin', [x, 1.5, z]);
  for (const [x, z] of [[-28, -28], [28, -28], [-28, 26], [26, 24], [-6, -27], [20, -20], [-26, 6]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[8, -14], [-12, 4], [16, 8], [-20, 18], [4, 18]]) add('flowers', [x, 1, z]);
  return {
    version: 1, name: 'Hatchery Hollow: Eggs and Evolution',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1,
      objectives: [{ type: 'deliver', tag: 'egg', count: 1, label: 'Grab an egg and bring it to a Nest to hatch a pal', optional: true }], objectiveMode: 'all' },

    parts: P,
  };
}
let _sc = null;
export const hatcheryShowcase = () => (_sc ||= buildShowcase());

export default [...eggs, nest, den, pepper, honey, gummy].filter(Boolean);

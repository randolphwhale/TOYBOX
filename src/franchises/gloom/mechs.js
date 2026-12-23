// gloom "Gloomwick Hollow" mechanisms: The Veil (veil bell, moon gate, spectral bridge, ghost wall, shadow bridge),
// flickering platform, haunted elevator, trap floor, sliding bookcase, wisp guide rail, mirror portal pair,
// jack-o-lantern checkpoint, lantern lock (light receiver), spider-silk trampoline, cauldron of curiosities.
import * as THREE from 'three';
import { Mech, num, bool, str, chan, hurtPlayer, toast, getPlayer, V3, toWorld, chanColor } from '../../parts/mech_util.js';
import { box, cyl, sensorCyl } from '../../collision/shapes.js';
import { GL, gk, emis, ghostMat, pumpkin, candle, wisp, cobweb, moon } from './models.js';
import { stunEnemy } from './enemies_base.js';
import { veilTagOf, veilInit, veilOn, toggleVeil, setVeil, veilGrade, onVeil, lightSet, litAt } from './veil.js';
import { rewindTable } from '../../play/rewindOrder.js';

const _a = new THREE.Vector3();
const chanProp = (d = 'A') => ({ type: 'select', label: 'Channel', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d });
const optChan = (label = 'Channel') => ({ type: 'select', label, options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '' });
const VEIL_PROP = (d = 'both') => ({ type: 'select', label: 'Veil world', default: d, options: ['both', 'waking', 'veil'] });
const sig = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 0, props: {}, ...o, tags: ['gloom', 'spooky', ...(o.tags || [])] });
const refs = (g, r) => { g.userData.refs = r; return g; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt / k));

// base for any veil-aware mech: initialises the Veil once and drives the colour grade
class VeilMech extends Mech {
  step(dt, ctx) { veilInit(ctx); veilGrade(ctx, dt); this.tick?.(dt, ctx); }
}

// ================================================================== veil bell
class VeilBellEnt extends VeilMech {
  constructor(part, ctx) { super(part, ctx); this.radius = num(part, 'radius', 0); this.cd = 0; this.swing = 0; this.channel = str(part, 'channel', ''); }
  ring(ctx) {
    if (this.cd > 0) return; this.cd = 1.5; this.swing = 1;
    toggleVeil(ctx, this.world(0, 2, 0), this.radius); setSig(ctx, this.channel, veilOn(ctx));
    this.sfx('bell'); this.sfx('cast', { pitch: 0.5 });
    // the bell also stuns nearby ghosts
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, 8, (e) => e.isEnemy && !e.dead) || []) { try { stunEnemy(e, 2.5); } catch (er) {} }
  }
  onHit() { this.ring(this.ctx); }
  tick(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const l = this.playerLocal(); const near = l && l.x * l.x + l.z * l.z < 1.6 * 1.6 && l.y > -0.5 && l.y < 3;
    if (near && !this.near) this.ring(ctx); this.near = near;
    this.swing = damp(this.swing, 0, 0.6, dt);
    const { bell, rim } = this.refs; if (bell) bell.rotation.z = Math.sin(this.t * 9) * this.swing * 0.6;
    const on = veilOn(ctx); if (rim && this._on !== on) { this._on = on; rim.material = on ? emis(gk(ctx.kit), GL.slime, 1) : gk(ctx.kit).m(GL.gold); }
  }
}
const veilBell = M({
  id: 'gloom_veil_bell', label: 'Veil Bell', description: 'Ring it (walk up or hit it) to flip between the Waking world and the Veil; also stuns ghosts. radius 0 = whole level', size: [2, 3.4, 2], tier: 0, tags: ['veil', 'bell', 'switch', 'signal'],
  props: { radius: { type: 'number', label: 'Radius (0 = level)', default: 0, min: 0, max: 80 }, channel: optChan('Channel = Veil state') },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const base = F.panel(1.6, 0.3, 1.6, GL.stone, 0.06); g.add(base);
    for (const sx of [-1, 1]) { const p = kit.cyl(0.1, 0.12, 3.1, F.m(GL.wood), 6); p.position.set(sx * 0.7, 0.2, 0); g.add(p); }
    const beam = kit.box(1.8, 0.2, 0.25, F.m(GL.woodDark)); beam.position.y = 3.2; g.add(beam);
    const roof = kit.cone(1.2, 0.7, F.m(GL.violet), 4); roof.rotation.y = Math.PI / 4; roof.position.y = 3.3; g.add(roof);
    const bell = kit.group(); bell.position.y = 3.1; g.add(bell);
    const b = kit.cyl(0.25, 0.55, 0.9, F.m(GL.gold), 14); b.position.y = -0.75; bell.add(b);
    const cap = kit.sphere(0.27, F.m(GL.gold)); cap.position.y = -0.32; cap.scale.y = 0.6; bell.add(cap);
    const rim = kit.torus(0.55, 0.05, F.m(GL.gold)); rim.geometry.translate(0, -(0.55 + 0.05), 0); rim.rotation.x = Math.PI / 2; rim.position.y = -1.2; bell.add(rim);
    const clap = kit.sphere(0.1, F.m(GL.iron)); clap.position.y = -1.25; bell.add(clap);
    const eyes = F.eyes('button'); eyes.scale.setScalar(0.7); eyes.position.set(0, -0.75, 0.45); bell.add(eyes);
    const moonD = moon(kit, F, 0.2); moonD.position.set(0, 3.45, 0.6); g.add(moonD);
    g.userData.fitSolids = 'replace'; return refs(g, { bell, rim });
  },
  colliders: () => [box(1.6, 0.3, 1.6), cyl(0.12, 3.1, [-0.7, 0.2, 0]), cyl(0.12, 3.1, [0.7, 0.2, 0])],
  create: (part, ctx) => new VeilBellEnt(part, ctx),
});

// ================================================================== moon gate (walk through to flip the Veil)
class MoonGateEnt extends VeilMech {
  constructor(part, ctx) { super(part, ctx); this.side = 0; this.cd = 0; }
  tick(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.3 && l.y > -0.3 && l.y < 3.2 && Math.abs(l.z) < 1.5) {
      const s = l.z >= 0 ? 1 : -1; if (this.side && s !== this.side && this.cd <= 0) { this.cd = 1; toggleVeil(ctx, this.world(0, 1.6, 0), num(this.part, 'radius', 0)); this.sfx('whoosh', { pitch: 0.7 }); }
      this.side = s;
    } else this.side = 0;
    const { disc } = this.refs; if (disc) { disc.rotation.z += dt * 0.6; const on = veilOn(ctx); if (this._on !== on) { this._on = on; disc.material = on ? ghostMat(gk(ctx.kit), 0xb79cff, 0.5) : ghostMat(gk(ctx.kit), GL.slime, 0.4); } }
  }
}
const moonGate = M({
  id: 'gloom_moon_gate', label: 'Moon Gate', description: 'Round stone gate with a shimmering film: walking through flips the Veil', size: [3.6, 4, 1], tier: 1, tags: ['veil', 'gate', 'portal'],
  props: { radius: { type: 'number', label: 'Radius (0 = level)', default: 0, min: 0, max: 80 } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    // Bury the lower rim so walking through the centre needs no jump.
    const ring = kit.torus(1.55, 0.3, F.m(GL.stone)); ring.position.y = -0.58; g.add(ring);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = kit.box(0.12, 0.08, 0.66, emis(F, GL.lilac, 0.7)); r.position.set(Math.sin(a) * 1.55, 1.27 + Math.cos(a) * 1.55, 0); r.rotation.z = -a; g.add(r); }
    const disc = kit.cyl(1.3, 1.3, 0.05, ghostMat(F, GL.slime, 0.4), 24); disc.rotation.x = Math.PI / 2; disc.position.y = 1.27; disc.castShadow = false; g.add(disc);
    for (const sx of [-1, 1]) { const foot = F.panel(0.8, 0.4, 1.0, GL.stone, 0.06); foot.position.set(sx * 1.3, 0, 0); g.add(foot); }
    const m = moon(kit, F, 0.3); m.position.set(0, 3.12, 0.2); g.add(m);
    g.userData.fitSolids = 'replace'; return refs(g, { disc });
  },
  colliders: () => [box(0.8, 3.2, 1.0, [-1.6, 0, 0]), box(0.8, 3.2, 1.0, [1.6, 0, 0]), box(3.6, 0.5, 1.0, [0, 3.3, 0])],
  create: (part, ctx) => new MoonGateEnt(part, ctx),
});

// ================================================================== spectral bridge / ghost wall / shadow bridge (veil-tagged)
class VeilPieceEnt extends VeilMech {
  constructor(part, ctx, tag) { super(part, ctx); this.veilTag = tag; } // default when the level part has no props.veil
  onVeil() { this._lit = undefined; }
  tick(dt, ctx) {
    const { glowy } = this.refs; if (glowy) glowy.position.y = Math.sin(this.t * 1.8) * 0.04;
    // lantern light reveals a hidden piece as a faint outline (and makes it solid while lit, for veil-only pieces)
    if (this.veilHidden && veilTagOf(this) === 'veil' && bool(this.part, 'lanternReveal', this.veilTag === 'veil')) {
      const lit = litAt(ctx, this.pos, 2);
      if (lit !== this._lit) { this._lit = lit; this.object3D.visible = lit; for (const c of this.colliders || []) if (c) c.enabled = lit; }
    } else this._lit = undefined;
  }
}
const spectralBridge = M({
  id: 'gloom_spectral_bridge', label: 'Spectral Bridge', description: 'Ghostly plank bridge that only exists in the Veil (lantern light shows it in the Waking world)', size: [2.4, 0.4, 6], scaleMode: 'xyz', tier: 1, tags: ['veil', 'bridge', 'platform'],
  props: { veil: VEIL_PROP('veil'), lanternReveal: { type: 'bool', label: 'Lantern reveals', default: true } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group(); const gm = ghostMat(F, 0xbfe8ff, 0.55);
    for (let i = 0; i < 6; i++) { const p = kit.roundedBox(2.2, 0.16, 0.85, 0.05, gm); p.position.set(((i * 7) % 3 - 1) * 0.05, 0.22, -2.5 + i * 1.0); p.rotation.y = ((i * 5) % 3 - 1) * 0.04; g.add(p); }
    const glowy = kit.group(); g.add(glowy);
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const w = wisp(kit, F, 0.08, GL.slime); w.position.set(sx * 1.15, 0.5, -2.3 + i * 1.55); glowy.add(w); }
    return refs(g, { glowy });
  },
  colliders: () => [box(2.2, 0.3, 6, [0, 0.1, 0])],
  create: (part, ctx) => new VeilPieceEnt(part, ctx, 'veil'),
});
const ghostWall = M({
  id: 'gloom_ghost_wall', label: 'Ghost Wall', description: 'Solid-looking haunted wall that vanishes in the Veil (set veil to "veil" to invert)', size: [4, 3.5, 0.6], scaleMode: 'xyz', tier: 0, tags: ['veil', 'wall', 'door'],
  props: { veil: VEIL_PROP('waking'), lanternReveal: { type: 'bool', label: 'Lantern reveals', default: false } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group(); g.add(F.panel(4, 3.5, 0.6, GL.stone, 0.08));
    for (let r = 0; r < 5; r++) { const b = kit.box(4.02, 0.05, 0.62, F.m(0x5d5670)); b.position.y = 0.7 * r; g.add(b); }
    const face = kit.blob(0.5, ghostMat(F, GL.ghost, 0.6), undefined, 1, 1.2, 0.3); face.position.set(0, 1.9, 0.3); g.add(face);
    const ey = F.eyes('round'); ey.scale.setScalar(0.8); ey.position.set(0, 2.05, 0.42); g.add(ey);
    const web = cobweb(kit, F, 0.6); web.position.set(1.6, 3.1, 0.31); g.add(web);
    return g;
  },
  colliders: () => [box(4, 3.5, 0.6)],
  create: (part, ctx) => new VeilPieceEnt(part, ctx, 'waking'),
});
const shadowBridge = M({
  id: 'gloom_shadow_bridge', label: 'Shadow Bridge', description: 'A faint shadow forms a solid walkway. Shine a lantern to reveal its edges.', size: [2, 0.3, 8], scaleMode: 'xyz', tier: 2, tags: ['bridge', 'invisible', 'puzzle'],
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const plank = kit.box(2, 0.25, 8, F.m(0x281a42, { transparent: true, opacity: 0.38, depthWrite: false })); plank.castShadow = true; plank.name = 'plank'; g.add(plank);
    const hint = kit.box(1.9, 0.27, 7.9, ghostMat(F, GL.lilac, 0.72)); hint.name = 'hint'; hint.visible = false; hint.castShadow = false; g.add(hint);
    for (const z of [-4, 4]) { const post = kit.cyl(0.08, 0.1, 0.6, F.m(GL.iron), 6); post.position.set(-0.9, 0, z); g.add(post); const c = candle(kit, F, 0.2, 0.05); c.position.set(-0.9, 0.6, z); g.add(c); }
    return g;
  },
  colliders: () => [box(2, 0.25, 8)],
  create: (part, ctx) => { const e = new Mech(part, ctx); const hint = e.object3D.getObjectByName('hint'); e.step = (dt, c) => { if (hint) hint.visible = litAt(c, e.pos, 4); }; return e; },
});

// ================================================================== flickering platform
class FlickerEnt extends VeilMech {
  constructor(part, ctx) { super(part, ctx); this.on_ = num(part, 'onTime', 2); this.off_ = num(part, 'offTime', 1.5); this.ofs = num(part, 'offset', 0); this.solid = true; }
  tick(dt, ctx) {
    if (this.veilHidden) return;
    const T = this.on_ + this.off_; const ph = (this.t + this.ofs) % T; const lit = litAt(ctx, this.pos, 1);
    const solid = lit || ph < this.on_; const warn = !lit && ph > this.on_ - 0.6 && ph < this.on_;
    if (solid !== this.solid) { this.solid = solid; for (const c of this.colliders || []) if (c) c.enabled = solid; this.sfx(solid ? 'pop' : 'whoosh', { pitch: 1.6, volume: 0.3 }); }
    const { slab } = this.refs; if (slab) { slab.visible = solid ? !(warn && ((this.t * 12) | 0) % 2) : false; }
    if (this.refs.ghost) this.refs.ghost.visible = !solid;
  }
}
const flicker = M({
  id: 'gloom_flicker_platform', label: 'Flickering Platform', description: 'Spooky slab that blinks in and out on a timer; stays solid in lantern light', size: [2.4, 0.4, 2.4], scaleMode: 'xyz', tags: ['platform', 'timed'],
  props: { onTime: { type: 'number', label: 'Solid (s)', default: 2, min: 0.3, max: 10, step: 0.1 }, offTime: { type: 'number', label: 'Gone (s)', default: 1.5, min: 0.3, max: 10, step: 0.1 }, offset: { type: 'number', label: 'Offset (s)', default: 0, min: 0, max: 10, step: 0.1 }, veil: VEIL_PROP() },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const slab = kit.group(); g.add(slab); slab.add(F.panel(2.4, 0.4, 2.4, GL.plum, 0.1));
    const rune = kit.torus(0.7, 0.05, emis(F, GL.slime, 0.8)); rune.geometry.translate(0, -(0.7 + 0.05), 0); rune.rotation.x = Math.PI / 2; rune.position.y = 0.41; slab.add(rune);
    const ghost = kit.box(2.3, 0.05, 2.3, ghostMat(F, GL.lilac, 0.25)); ghost.position.y = 0.2; ghost.visible = false; ghost.castShadow = false; g.add(ghost);
    return refs(g, { slab, ghost });
  },
  colliders: () => [box(2.4, 0.4, 2.4)],
  create: (part, ctx) => new FlickerEnt(part, ctx),
});

// ================================================================== haunted elevator (signal or ride)
class ElevatorEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.h = num(part, 'height', 8); this.channel = str(part, 'channel', ''); this.k = 0; this.wait = 0; this.base = this.pos.clone(); this._p = V3(); }
  step(dt, ctx) {
    const on = this.standing({ hx: 1.2, hz: 1.2, top: 0.5 }); if (on) this.wait = 1.5; else if (this.wait > 0) this.wait -= dt;
    const want = this.channel ? sig(ctx, this.channel) : this.wait > 0;
    const prev = this.k; this.k = want ? Math.min(1, this.k + dt * 3.2 / Math.max(2, this.h)) : Math.max(0, this.k - dt * 2.4 / Math.max(2, this.h));
    if (prev !== this.k) { // rickety creak: a small absolute wobble that fades in/out at the ends and never dips below the base (W7: it used to scale with height and sink ~0.06 m into the floor)
      const kk = this.k, fade = Math.min(1, kk * 10, (1 - kk) * 10), y = kk * kk * (3 - 2 * kk) * this.h + Math.sin(this.t * 17) * 0.02 * fade;
      this._p.copy(this.base); this._p.y += Math.max(0, y); this.setPose(this._p, this.yaw); }
    if (this.refs.lampM) this.refs.lampM.visible = ((this.t * (want ? 4 : 1)) | 0) % 2 === 0 || !want;
  }
}
const elevator = M({
  id: 'gloom_haunted_elevator', label: 'Haunted Elevator', description: 'Rickety cage lift that creaks upward when you step in (or while its channel is ON)', size: [2.6, 3, 2.6], tier: 1, tags: ['lift', 'platform'],
  props: { height: { type: 'number', label: 'Height', default: 8, min: 1, max: 40, step: 0.5 }, channel: optChan('Channel (empty = ride)') },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    g.add(F.panel(2.6, 0.3, 2.6, GL.woodDark, 0.05));
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) { const b = kit.cyl(0.05, 0.05, 2.6, F.m(GL.iron), 5); b.position.set(x, 0.3, z); g.add(b); }
    for (const z of [-1.2, 1.2]) { const r = kit.box(2.4, 0.06, 0.06, F.m(GL.iron)); r.position.set(0, 2.9, z); g.add(r); }
    for (const x of [-1.2, 1.2]) for (const y of [1.3, 2.9]) { const r = kit.box(0.06, 0.06, 2.4, F.m(GL.iron)); r.position.set(x, y, 0); g.add(r); }
    const top = kit.cone(1.4, 0.6, F.m(GL.violet), 4); top.rotation.y = Math.PI / 4; top.position.y = 2.95; g.add(top);
    const lampM = kit.sphere(0.12, emis(F, GL.flame, 1.2)); lampM.position.set(0, 2.75, 0); g.add(lampM);
    const web = cobweb(kit, F, 0.5); web.userData.passable = 'cobweb'; web.position.set(-1.1, 2.6, -1.15); g.add(web);
    g.userData.fitSolids = 'replace'; return refs(g, { lampM });
  },
  colliders: () => [box(2.6, 0.3, 2.6), box(2.6, 0.1, 0.1, [0, 2.9, -1.2]), box(2.6, 0.1, 0.1, [0, 2.9, 1.2])],
  create: (part, ctx) => new ElevatorEnt(part, ctx),
});

// ================================================================== trap floor (drops when stepped on)
class TrapFloorEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.st = 0; this.tm = 0; this.k = 0; }
  step(dt) {
    if (this.st === 0 && this.standing({ hx: 1.1, hz: 1.1, top: 0.4 })) { this.st = 1; this.tm = num(this.part, 'delay', 0.45); this.sfx('door', { pitch: 1.8 }); }
    if (this.st === 1 && (this.tm -= dt) <= 0) { this.st = 2; this.tm = num(this.part, 'reset', 3); this.setColEnabled(0, false); this.sfx('whoosh', { pitch: 0.6 }); }
    if (this.st === 2 && (this.tm -= dt) <= 0) { this.st = 0; this.setColEnabled(0, true); }
    this.k = damp(this.k, this.st === 2 ? 1 : 0, 0.07, dt);
    const { lidL, lidR } = this.refs; const sh = this.st === 1 ? Math.sin(this.t * 60) * 0.03 : 0;
    if (lidL) lidL.rotation.z = -this.k * 1.5 + sh; if (lidR) lidR.rotation.z = this.k * 1.5 - sh;
  }
}
const trapFloor = M({
  id: 'gloom_trap_floor', label: 'Trap Floor', description: 'Innocent floorboards that swing open a moment after you step on them', size: [2.4, 0.3, 2.4], tags: ['trap', 'platform'],
  props: { delay: { type: 'number', label: 'Delay (s)', default: 0.45, min: 0.1, max: 3, step: 0.05 }, reset: { type: 'number', label: 'Reset (s)', default: 3, min: 0.5, max: 10, step: 0.5 } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const lidL = kit.group(); lidL.position.set(-1.2, 0.3, 0); g.add(lidL); const lidR = kit.group(); lidR.position.set(1.2, 0.3, 0); g.add(lidR);
    for (const [grp, sx] of [[lidL, 1], [lidR, -1]]) for (let i = 0; i < 3; i++) { const p = F.panel(1.18, 0.2, 0.78, i % 2 ? GL.wood : GL.woodDark, 0.03); p.position.set(sx * 0.6, -0.2, -0.8 + i * 0.8); grp.add(p); }
    const x = kit.box(0.12, 0.03, 1.4, emis(F, GL.pumpkin, 0.3)); x.position.set(0, 0.31, 0); x.rotation.y = 0.8; g.add(x);
    return refs(g, { lidL, lidR });
  },
  colliders: () => [box(2.4, 0.3, 2.4)],
  create: (part, ctx) => new TrapFloorEnt(part, ctx),
});

// ================================================================== sliding bookcase (secret door, signal)
class BookcaseEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.sig = sig(ctx, this.channel); this.k = this.sig ? 1 : 0; this._k = -1; this.touch = bool(part, 'touchOpen', false); this.tT = 0; }
  onSignal(ch, on) { if (ch === this.channel) { if (this.sig !== !!on) this.sfx('door', { pitch: 0.8 }); this.sig = !!on; } }
  step(dt) {
    if (this.touch) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.6 && l.z > 0 && l.z < 1.3 && l.y < 2.5 && l.y > -0.5) { if (this.tT <= 0) { this.sfx('door', { pitch: 0.8 }); toast(this.ctx, 'A secret passage!'); } this.tT = 3; } else if (this.tT > 0) this.tT -= dt; }
    const want = this.sig || this.tT > 0; this.k = want ? Math.min(1, this.k + dt / 1.2) : Math.max(0, this.k - dt / 1.2);
    if (this.k === this._k) return; this._k = this.k;
    if (this.refs.shelf) this.refs.shelf.position.x = this.k * 2.9;
    this.setColEnabled(0, this.k < 0.6);
  }
}
const bookcase = M({
  id: 'gloom_sliding_bookcase', label: 'Sliding Bookcase', description: 'Bookshelf that slides aside while its channel is ON (or when you touch it, if touchOpen)', size: [3, 3.4, 0.8], linkGroup: 'receiver', tier: 1, tags: ['door', 'secret', 'signal'],
  props: { channel: chanProp(), touchOpen: { type: 'bool', label: 'Opens when touched', default: false } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group(); const shelf = kit.group(); g.add(shelf);
    shelf.add(F.panel(2.9, 3.3, 0.7, GL.woodDark, 0.05));
    const cols = [GL.red, GL.violet, 0x3a7a5a, GL.gold, GL.plum, 0x2a5a8a];
    for (let r = 0; r < 4; r++) { const s = kit.box(2.7, 0.06, 0.6, F.m(GL.wood)); s.position.set(0, 0.25 + r * 0.8, 0.06); shelf.add(s); for (let i = 0; i < 9; i++) { const h = 0.45 + ((i * 7 + r * 3) % 4) * 0.06; const b = kit.box(0.22, h, 0.45, F.m(cols[(i + r * 2) % cols.length])); b.position.set(-1.15 + i * 0.29, 0.28 + r * 0.8 + h / 2, 0.12); b.rotation.z = (i + r) % 5 === 0 ? 0.15 : 0; shelf.add(b); } }
    const skull = kit.blob(0.14, F.m(GL.bone), undefined, 1, 0.95, 0.9); skull.position.set(1.0, 2.75, 0.2); shelf.add(skull);
    const lampM = kit.sphere(0.08, emis(F, chanColor(chan(part)), 1)); lampM.position.set(0, 3.35, 0.3); g.add(lampM);
    return refs(g, { shelf });
  },
  colliders: () => [box(2.9, 3.3, 0.7)],
  create: (part, ctx) => new BookcaseEnt(part, ctx),
});

// ================================================================== wisp guide rail (wisp-carried platform back and forth)
class WispRailEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.len = num(part, 'length', 10); this.speed = num(part, 'speed', 2.5); this.pause = num(part, 'pause', 1); this.base = this.pos.clone(); this.dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this._p = V3(); this.u = 0; this.s = 1; this.pT = 0; }
  step(dt) {
    if (this.pT > 0) this.pT -= dt; else { this.u += (this.s * this.speed * dt) / Math.max(1, this.len); if (this.u >= 1 || this.u <= 0) { this.u = Math.min(1, Math.max(0, this.u)); this.s *= -1; this.pT = this.pause; } }
    const e = this.u * this.u * (3 - 2 * this.u); this._p.copy(this.base).addScaledVector(this.dir, e * this.len); this._p.y += Math.sin(this.t * 2) * 0.12; this.setPose(this._p, this.yaw);
    if (this.refs.wisps) this.refs.wisps.rotation.y += dt * 2;
  }
}
const wispRail = M({
  id: 'gloom_wisp_rail', label: 'Wisp Guide Platform', description: 'A ring of friendly wisps carries this platform back and forth (length forward along its facing)', size: [2.4, 0.5, 2.4], tags: ['platform', 'moving', 'wisp'],
  props: { length: { type: 'number', label: 'Length', default: 10, min: 1, max: 60 }, speed: { type: 'number', label: 'Speed', default: 2.5, min: 0.3, max: 12, step: 0.1 }, pause: { type: 'number', label: 'Pause (s)', default: 1, min: 0, max: 10, step: 0.1 } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const slab = kit.cyl(1.2, 1.0, 0.3, F.m(GL.stone), 8); g.add(slab);
    const top = kit.cyl(1.15, 1.15, 0.04, F.m(GL.plum), 8); top.position.y = 0.3; g.add(top);
    const wisps = kit.group(); wisps.position.y = -0.2; g.add(wisps);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const w = wisp(kit, F, 0.13, GL.slime); w.position.set(Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1); wisps.add(w); }
    return refs(g, { wisps });
  },
  colliders: () => [cyl(1.2, 0.34)],
  create: (part, ctx) => new WispRailEnt(part, ctx),
});

// ================================================================== mirror portal pair
const MIRRORS = rewindTable(new WeakMap());
const mirrorsOf = (ctx) => { let s = MIRRORS.get(ctx); if (!s) { s = new Set(); MIRRORS.set(ctx, s); } return s; };
class MirrorEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pair = str(part, 'pair', 'A'); this.cd = 0; mirrorsOf(ctx).add(this); }
  dispose() { mirrorsOf(this.ctx).delete(this); super.dispose?.(); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (this.refs.glass) this.refs.glass.rotation.z = Math.sin(this.t) * 0.05;
    const l = this.playerLocal(); if (!l || this.cd > 0) return;
    if (Math.abs(l.x) < 0.8 && l.z > 0 && l.z < 0.9 && l.y > -0.3 && l.y < 2) {
      const other = [...mirrorsOf(ctx)].find((m) => m !== this && m.pair === this.pair && m.alive !== false);
      if (!other) { if (!this._warn) { this._warn = true; toast(ctx, 'This mirror needs a partner with the same pair letter'); } return; }
      other.cd = 1.2; this.cd = 1.2;
      const p = getPlayer(ctx); if (!p) return;
      const out = toWorld(other, _a.set(0, 0.1, 1.4)); p.teleport?.(out, other.yaw);
      this.sfx('warp'); other.sfx('warp'); this.burst('magic', this.world(0, 1.2, 0.3), { count: 18, color: GL.lilac }); other.burst('magic', other.world(0, 1.2, 0.3), { count: 18, color: GL.lilac });
    }
  }
}
const mirror = M({
  id: 'gloom_mirror_portal', label: 'Mirror Portal', description: 'Haunted mirror: step into it to come out of its partner mirror (same pair letter)', size: [1.8, 2.8, 0.6], tier: 1, tags: ['portal', 'teleport', 'mirror'],
  props: { pair: { type: 'select', label: 'Pair', options: ['A', 'B', 'C', 'D'], default: 'A' } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const frame = kit.torus(0.75, 0.12, F.m(GL.gold)); frame.geometry.center(); frame.scale.y = 1.45; frame.position.y = 1.45; g.add(frame);
    const glass = kit.cyl(0.72, 0.72, 0.04, F.m(0x9ad6ff, { emissive: 0x6a5aa8, emissiveIntensity: 0.5, transparent: true, opacity: 0.85 }), 20); glass.rotation.x = Math.PI / 2; glass.scale.z = 1.45; glass.position.y = 1.45; g.add(glass);
    const back = kit.box(1.4, 2.4, 0.08, F.m(GL.woodDark)); back.position.set(0, 0.25, -0.1); g.add(back);
    for (const sx of [-1, 1]) { const foot = kit.cone(0.12, 0.3, F.m(GL.gold), 5); foot.rotation.x = Math.PI; foot.position.set(sx * 0.5, 0.15, 0); g.add(foot); }
    const crest = kit.blob(0.16, F.m(GL.gold), undefined, 1.5, 0.8, 0.5); crest.position.y = 2.65; g.add(crest);
    const ey = F.eyes('round'); ey.scale.setScalar(0.6); ey.position.set(0, 1.7, 0.06); g.add(ey);
    const lab = kit.box(0.2, 0.2, 0.05, emis(F, chanColor(str(part, 'pair', 'A')), 0.9)); lab.position.set(0, 0.35, 0.05); g.add(lab);
    return refs(g, { glass });
  },
  colliders: () => [box(1.4, 2.6, 0.2, [0, 0, -0.12])],
  create: (part, ctx) => new MirrorEnt(part, ctx),
});

// ================================================================== jack-o-lantern checkpoint (also a light source)
class JackCP extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.lit = false; this.lightRadius = 4.5; lightSet(ctx).add(this); }
  dispose() { lightSet(this.ctx).delete(this); super.dispose?.(); }
  step(dt, ctx) {
    if (!lightSet(ctx).has(this)) lightSet(ctx).add(this);
    if (!this.on) { const l = this.playerLocal(); if (l && l.x * l.x + l.z * l.z < 1.4 * 1.4 && l.y > -0.5 && l.y < 2.5) {
      this.on = true; this.lit = true; try { ctx.game?.setCheckpoint?.(this.pos.clone(), this.yaw); } catch (e) {}
      this.sfx('checkpoint'); this.burst('ember', this.world(0, 1, 0), { count: 20, color: GL.pumpkin }); this.burst('ring', this.world(0, 0.3, 0), { size: 2, color: GL.pumpkin }); toast(ctx, 'Jack-o-lantern lit! Checkpoint saved');
      const { face } = this.refs; if (face) face.traverse((o) => { if (o.isMesh && o.userData.face) o.material = emis(gk(ctx.kit), GL.flame, 1.3); });
    } }
    if (this.refs.flame) { this.refs.flame.visible = this.on; this.refs.flame.scale.y = 1 + Math.sin(this.t * 11) * 0.15; }
  }
}
const jackCP = M({
  id: 'gloom_jack_checkpoint', label: 'Jack-o-Lantern Checkpoint', description: 'Big carved pumpkin: touch it to light it, save your respawn point, and make a pool of lantern light', size: [1.4, 1.6, 1.4], category: 'items', tags: ['checkpoint', 'light', 'pumpkin'],
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const p = pumpkin(kit, F, 0.6, { face: false }); g.add(p);
    const face = kit.group(); g.add(face); const dm = F.m(GL.deep);
    for (const sx of [-1, 1]) { const e = kit.cone(0.12, 0.18, dm, 3); e.rotation.x = Math.PI / 2; e.position.set(sx * 0.22, 0.58, 0.62); e.userData.face = true; face.add(e); }
    const m = kit.box(0.45, 0.1, 0.06, dm); m.position.set(0, 0.32, 0.64); m.userData.face = true; face.add(m);
    const flame = kit.cone(0.12, 0.35, emis(F, GL.flame, 1.4), 6); flame.position.set(0, 1.15, 0); flame.castShadow = false; flame.visible = false; g.add(flame);
    return refs(g, { face, flame });
  },
  colliders: () => [cyl(0.6, 0.9), sensorCyl(1.2, 2)],
  create: (part, ctx) => new JackCP(part, ctx),
});

// ================================================================== lantern lock (light receiver -> signal)
class LanternLockEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.k = 0; this.on = false; this.hold = bool(part, 'latch', true); }
  step(dt, ctx) {
    const lit = litAt(ctx, this.world(0, 1.2, 0), 0.5) || (this.hold && this.on);
    this.k = lit ? Math.min(1, this.k + dt / 1.2) : Math.max(0, this.k - dt / 0.6);
    const want = this.k >= 1 || (this.on && this.k > 0);
    if (want !== this.on) { this.on = want; setSig(ctx, this.channel, want); this.sfx(want ? 'unlock' : 'switch', { pitch: want ? 1 : 0.6 }); if (want) this.burst('sparkle', this.world(0, 1.4, 0), { count: 16, color: GL.flame }); }
    const { eye, petals } = this.refs; if (eye) eye.scale.setScalar(0.3 + this.k * 0.9);
    if (petals) petals.rotation.y += dt * this.k * 3;
  }
}
const lanternLock = M({
  id: 'gloom_lantern_lock', label: 'Lantern Lock', description: 'Sleepy stone flower that opens when you hold a lit lantern (or planted candle) near it for a second: turns its channel ON', size: [1.2, 1.8, 1.2], linkGroup: 'switch', tier: 1, tags: ['switch', 'light', 'puzzle', 'signal'],
  props: { channel: chanProp(), latch: { type: 'bool', label: 'Stays on', default: true } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    const stem = kit.cyl(0.12, 0.25, 1.1, F.m(GL.stone), 8); g.add(stem);
    const petals = kit.group(); petals.position.y = 1.2; g.add(petals);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const p = kit.blob(0.22, F.m(GL.stone), undefined, 0.6, 1.4, 0.3); p.position.set(Math.sin(a) * 0.25, 0.1, Math.cos(a) * 0.25); p.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6); petals.add(p); }
    const eye = kit.sphere(0.18, emis(F, GL.flame, 1.2)); eye.position.y = 1.25; eye.castShadow = false; g.add(eye);
    const lampM = kit.sphere(0.06, emis(F, chanColor(chan(part)), 1)); lampM.position.set(0, 0.5, 0.25); g.add(lampM);
    return refs(g, { eye, petals });
  },
  colliders: () => [cyl(0.3, 1.2)],
  create: (part, ctx) => new LanternLockEnt(part, ctx),
});

// ================================================================== spider-silk trampoline
class SilkEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 20); this.k = 0; }
  onContact(player, c) { if (c && (c.kind === 'ground' || c.kind === 'stomp') && player.vel.y <= 0.5) { player.bounce?.(this.power); this.k = 1; this.sfx('bounce', { pitch: 0.8 }); this.burst('sparkle', this.world(0, 0.7, 0), { count: 6, color: 0xffffff }); } }
  step(dt) { this.k = damp(this.k, 0, 0.12, dt); if (this.refs.web) this.refs.web.position.y = 0.65 - this.k * 0.25 * Math.cos(this.t * 30); }
}
const silk = M({
  id: 'gloom_silk_trampoline', label: 'Spider-Silk Trampoline', description: 'Springy web strung between four posts: big bounces (a tiny spider cheers you on)', size: [2.6, 1, 2.6], tags: ['bounce', 'spring', 'web'],
  props: { power: { type: 'number', label: 'Bounce', default: 20, min: 10, max: 40 } },
  buildMesh: (part, kit) => {
    const F = gk(kit); const g = kit.group();
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) { const p = kit.cyl(0.08, 0.1, 0.9, F.m(GL.woodDark), 6); p.position.set(x, 0, z); g.add(p); }
    const web = kit.group(); web.position.y = 0.65; g.add(web);
    const sheet = kit.box(2.3, 0.04, 2.3, F.m(0xf2eeff, { transparent: true, opacity: 0.55 })); web.add(sheet);
    for (let i = 0; i < 4; i++) { const s = kit.box(3.2, 0.03, 0.03, F.m(0xffffff)); s.rotation.y = (i / 4) * Math.PI; s.position.y = 0.03; web.add(s); }
    for (const r of [0.4, 0.8]) { const ring = kit.torus(r, 0.015, F.m(0xffffff)); ring.geometry.translate(0, -(r + 0.015), 0); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; web.add(ring); }
    const spider = kit.sphere(0.12, F.m(GL.deep)); spider.position.set(1.2, 1.0, 1.2); g.add(spider);
    const ey = F.eyes('button'); ey.scale.setScalar(0.3); ey.position.set(1.2, 1.03, 1.31); g.add(ey);
    return refs(g, { web });
  },
  colliders: () => [box(2.3, 0.7, 2.3)],
  create: (part, ctx) => new SilkEnt(part, ctx),
});

export const MECHS = [veilBell, moonGate, spectralBridge, ghostWall, shadowBridge, flicker, elevator, trapFloor, bookcase, wispRail, mirror, jackCP, lanternLock, silk];

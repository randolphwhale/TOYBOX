// stomp Wave 4 city mechanisms (franchises_B.md 6.3), each a different verb:
//   Signal Box (lever: flips a district channel; Rush-Hour Convoys and Crossing Wardens obey it), Awning Bounce Row (shop awnings
//   that roll out as trampolines and roll back in on a timetable), Fire Escape (zig-zag stairs on a facade whose bottom ladder drops
//   when you hit it), Billboard Flipper (three-sided rotating billboard: platform / wall / spikes), Demolition Charge (plant-and-run
//   bomb that flattens toy buildings in its radius), Evacuation Meter (fills with rescued citizens, then switches its channel), and
//   the Rampage Clock (score-attack arena controller: wreck N points before the clock runs out; rule var 'rampage').
import * as THREE from 'three';
import { Mech, num, bool, str, hurtPlayer } from '../../parts/mech_util.js';
import { box, sensor } from '../../collision/shapes.js';
import { fillFit } from '../../gfx/signText.js';
import { C, ball, cylC, coneC, hazardStripes, awning, at } from './models.js';
import { cityState, gainRampage } from './rampage.js';

const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const BO = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CH = (label = 'Channel', d = 'A') => ({ type: 'text', label, default: d, tip: 'A-H or any name' });
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const sig = (ctx, ch) => !!(ch && ctx.signals?.get?.(ch));
const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
const glowM = (kit, c, i = 0.8) => kit.mat(c, { emissive: c, emissiveIntensity: i });
const T = (ctx, self) => ctx?.time ?? self.t;
const mech = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: o.tier ?? 0, franchise: 'stomp', ...o, tags: ['stomp', 'city', ...(o.tags || [])], create: (part, ctx) => new o.Cls(part, ctx) });
const _v = new THREE.Vector3();

// ============================================================ 1. Signal Box
class SignalBox extends Mech {
  constructor(part, ctx) { super(part, ctx); this.lever = this.object3D.getObjectByName('lever'); this.lamps = [this.object3D.getObjectByName('red'), this.object3D.getObjectByName('green')]; this.cd = 0; this.on = bool(part, 'startOn', false); this._init = false; }
  step(dt, ctx) {
    if (!this._init) { this._init = true; setSig(ctx, str(this.part, 'channel', 'A'), this.on); }
    this.cd -= dt; const cur = sig(ctx, str(this.part, 'channel', 'A')); if (cur !== this.on) this.on = cur;
    if (this.lever) this.lever.rotation.x += ((this.on ? 0.7 : -0.7) - this.lever.rotation.x) * Math.min(1, dt * 10);
    if (this.lamps[0]) this.lamps[0].material.emissiveIntensity = this.on ? 0.1 : 1.3; if (this.lamps[1]) this.lamps[1].material.emissiveIntensity = this.on ? 1.3 : 0.1;
    const p = this.player; const l = p ? this.playerLocal() : null; const near = !!(l && Math.hypot(l.x, l.z - 0.8) < 1.3 && Math.abs(l.y) < 1.5);
    if (near && ctx.input?.interact?.pressed && this.cd <= 0) this.flip(ctx);
  }
  flip(ctx) { this.cd = 0.4; this.on = !this.on; setSig(ctx, str(this.part, 'channel', 'A'), this.on); this.sfx('switch', { pitch: this.on ? 1.2 : 0.9 }); toast(ctx, (str(this.part, 'district', 'District') || 'District') + (this.on ? ': signals to STOP' : ': signals to GO')); }
  onHit() { if (this.cd <= 0) this.flip(this.ctx); return true; }
  onRuleAction(verb) { if (verb === 'toggle') { this.flip(this.ctx); return true; } return false; }
}
export const signalBox = mech({ id: 'stomp_signal_box', label: 'Signal Box', size: [1.2, 1.8, 1], Cls: SignalBox, tier: 1,
  description: 'A trackside signal cabinet with a big lever. Interact (or hit it) to flip its district channel: Rush-Hour Convoys on that channel halt, Crossing Wardens hold their stop signs, trams wait. Red lamp = go, green lamp = stop',
  props: { channel: CH('District channel', 'A'), district: { type: 'text', label: 'District name', default: 'Downtown' }, startOn: BO('Starts on (traffic stopped)', false) },
  tags: ['switch', 'lever', 'traffic', 'signal', 'channel'], accepts: ['toggle'], emits: ['activated'],
  buildMesh: (part, kit) => { const g = kit.group(); const cab = kit.roundedBox(1, 1.5, 0.7, 0.08, C.olive); g.add(cab); const roof = kit.roundedBox(1.15, 0.12, 0.85, 0.04, C.ink); roof.position.y = 1.5; g.add(roof);
    const st = hazardStripes(kit, 1.02, 0.18, 0.72); st.position.y = 0.05; g.add(st); const plate = kit.box(0.7, 0.4, 0.04, C.cream); plate.position.set(0, 1.05, 0.36); g.add(plate);
    const red = ball(kit, 0.08, glowM(kit, C.red, 1)); red.name = 'red'; red.position.set(-0.15, 1.05, 0.4); g.add(red); const grn = ball(kit, 0.08, glowM(kit, C.green, 0.1)); grn.name = 'green'; grn.position.set(0.15, 1.05, 0.4); g.add(grn);
    const lv = kit.group(); lv.name = 'lever'; lv.position.set(0, 0.6, 0.38); const rod = kit.cyl(0.04, 0.04, 0.6, C.steel, 8); rod.position.y = 0.3; lv.add(rod); lv.add(at(ball(kit, 0.09, C.red), 0, 0.62, 0)); g.add(lv); return g; },
  colliders: () => [box(1, 1.6, 0.7)] });

// ============================================================ 2. Awning Bounce Row
class AwningRow extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = Math.max(1, Math.min(8, num(part, 'count', 4) | 0)); this.aw = []; for (let i = 0; i < this.n; i++) this.aw.push(this.object3D.getObjectByName('aw' + i)); this.out = this.aw.map((a, i) => {
      const open = !!this.ext(i, 0);
      if (a) a.scale.z = open ? 1 : 0.05;
      this.setColEnabled(i, open);
      return open;
    }); this.cd = 0; }
  ext(i, t) { const per = Math.max(0.5, num(this.part, 'period', 3)), ph = (num(this.part, 'stagger', 0.25) * i) % 1; const q = ((t / per + ph) % 1 + 1) % 1; return q < num(this.part, 'outShare', 0.6) ? 1 : 0; }
  step(dt, ctx) {
    const t = T(ctx, this), gap = num(this.part, 'spacing', 3), p = this.player, l = p ? this.playerLocal() : null; this.cd -= dt;
    for (let i = 0; i < this.n; i++) {
      const e = this.ext(i, t), a = this.aw[i]; if (a) a.scale.z += (Math.max(0.05, e) - a.scale.z) * Math.min(1, dt * 10);
      if (e !== (this.out[i] ? 1 : 0)) { this.out[i] = !!e; this.setColEnabled(i, !!e); }
      if (e && l && this.cd <= 0 && p.vel.y < -1) { const x = (i - (this.n - 1) / 2) * gap; if (Math.abs(l.x - x) < 1.2 && l.z > 0.2 && l.z < 1.8 && l.y > 2.3 && l.y < 3.1) { this.cd = 0.25; p.bounce?.(num(this.part, 'bounce', 15)); this.sfx('spring', { pitch: 1.2 }); if (a) a.scale.y = 0.6; } }
      if (a) a.scale.y += (1 - a.scale.y) * Math.min(1, dt * 8);
    }
  }
}
export const awningRow = mech({ id: 'stomp_awning_row', label: 'Awning Bounce Row', size: [12, 3.2, 2], Cls: AwningRow, tier: 1,
  description: 'A row of shop awnings on a wall (they stick out toward +Z). On a timetable each rolls out (a bouncy trampoline, springs you high) and back in, staggered so the row ripples. Learn the wave to climb the street',
  props: { count: N('Awnings', 4, 1, 8), spacing: N('Spacing (m)', 3, 1.5, 8, 0.5), period: N('Cycle (s)', 3, 0.5, 20, 0.25), outShare: N('Out share of cycle', 0.6, 0.1, 0.95, 0.05), stagger: N('Stagger (cycle per awning)', 0.25, 0, 1, 0.05), bounce: N('Bounce height (m)', 15, 4, 40) },
  sizeFor: (p) => [Math.max(1, num(p, 'count', 4)) * num(p, 'spacing', 3), 3.2, 2], tags: ['awning', 'bounce', 'trampoline', 'timed', 'spring', 'rhythm'],
  buildMesh: (part, kit) => { const n = Math.max(1, Math.min(8, num(part, 'count', 4) | 0)), gap = num(part, 'spacing', 3); const g = kit.group();
    const wall = kit.box(n * gap + 0.4, 3.6, 0.3, C.peach); wall.position.z = -0.15; g.add(wall);
    const COLS = [[C.pink, C.cream], [C.mint, C.cream], [C.sky, C.white], [C.lemon, C.white]];
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap; const a = kit.group(); a.name = 'aw' + i; a.position.set(x, 2.7, 0); const [c1, c2] = COLS[i % 4]; const aw = awning(kit, gap * 0.85, 1.7, c1, c2); aw.position.z = 0; a.add(aw); g.add(a);
      const box2 = kit.roundedBox(gap * 0.88, 0.3, 0.35, 0.1, c1); box2.position.set(x, 2.85, 0.12); g.add(box2); const win = kit.box(gap * 0.6, 1.4, 0.05, C.glass); win.position.set(x, 1, 0.02); g.add(win); }
    return g; },
  colliders: (part) => { const n = Math.max(1, Math.min(8, num(part, 'count', 4) | 0)), gap = num(part, 'spacing', 3); const out = []; for (let i = 0; i < n; i++) out.push(box(gap * 0.85, 0.25, 1.6, [(i - (n - 1) / 2) * gap, 2.5, 0.9], { bouncy: true })); out.push(box(n * gap + 0.4, 3.6, 0.3, [0, 0, -0.15])); return out; } });

// ============================================================ 3. Fire Escape
class FireEscape extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ladder = this.object3D.getObjectByName('ladder'); this.dropped = !bool(part, 'raised', true); this.k = this.dropped ? 1 : 0; this.setColEnabled(0, this.dropped); }
  drop() { if (this.dropped) return; this.dropped = true; this.setColEnabled(0, true); this.sfx('clang', { pitch: 0.8 }); this.burst('dust', this.world(0.9, 0.2, 0.6), { count: 10 }); }
  step(dt) { this.k += ((this.dropped ? 1 : 0) - this.k) * Math.min(1, dt * 6); if (this.ladder) this.ladder.position.y = 2.4 * (1 - this.k); }
  onHit() { this.drop(); return true; }
  onRuleAction(v) { if (v === 'activate' || v === 'turnOn' || v === 'open') { this.drop(); return true; } return false; }
  onContact(player, c) { if (c?.kind === 'stomp' || c?.kind === 'ground') this.drop(); }
}
const FE = (part) => Math.max(1, Math.min(8, num(part, 'floors', 3) | 0));
export const fireEscape = mech({ id: 'stomp_fire_escape', label: 'Fire Escape', size: [3, 9, 1.6], Cls: FireEscape,
  description: 'An iron fire escape bolted to a facade (back against -Z): a landing per floor and a ladder up the side. The bottom ladder is pulled up: hit it, stomp it or switch it on and it slams down so you can climb in',
  props: { floors: N('Floors', 3, 1, 8), raised: BO('Bottom ladder starts raised', true) }, accepts: ['activate'],
  sizeFor: (p) => [3, FE(p) * 3, 1.6], tags: ['stairs', 'ladder', 'climb', 'facade', 'vertical'],
  buildMesh: (part, kit) => { const n = FE(part); const g = kit.group(); const iron = C.ink;
    const wall = kit.box(3.2, n * 3 + 0.6, 0.3, C.lilac); wall.position.z = -0.15; g.add(wall);
    for (let f = 0; f < n; f++) { const y = 3 * (f + 1) - 0.1; const land = kit.box(2.3, 0.1, 1.4, C.steelDark); land.position.set(-0.4, y, 0.7); g.add(land); const rail = kit.box(2.3, 0.06, 0.06, iron); rail.position.set(-0.4, y + 0.95, 1.38); g.add(rail);
      for (const x of [-1.5, -0.4, 0.7]) { const post = kit.box(0.06, 0.95, 0.06, iron); post.position.set(x, y, 1.38); g.add(post); }
      const win = kit.box(1.2, 1.4, 0.06, C.glass); win.position.set(-0.4, y + 0.3, 0.02); g.add(win); }
    const ladder = (y0, h) => { const L = kit.group(); for (const sx of [-0.3, 0.3]) { const r = kit.box(0.06, h, 0.06, iron); r.position.set(1.1 + sx, y0, 0.9); L.add(r); } for (let i = 0; i < Math.round(h / 0.42); i++) { const rung = kit.box(0.6, 0.05, 0.05, iron); rung.position.set(1.1, y0 + 0.25 + i * 0.42, 0.9); L.add(rung); } return L; };
    if (n > 1) g.add(ladder(3, (n - 1) * 3 + 1));
    const lad = kit.group(); lad.name = 'ladder'; lad.position.y = 2.4; lad.add(ladder(0, 3)); g.add(lad);
    return g; },
  colliders: (part) => { const n = FE(part); const L = (y, h) => ({ shape: 'box', offset: [1.1, y, 0.9], half: [0.35, 0.3], h, climb: 'ladder', flags: { solid: false, sensor: true, climb: 'ladder' } });
    const out = [L(0, 3.2), box(3.2, n * 3 + 0.6, 0.3, [0, 0, -0.15])]; if (n > 1) out.push(L(3, (n - 1) * 3 + 1));
    for (let f = 0; f < n; f++) out.push(box(2.3, 0.12, 1.4, [-0.4, 3 * (f + 1) - 0.1, 0.7])); return out; } });

// ============================================================ 4. Billboard Flipper
const FACES = ['platform', 'wall', 'spikes'];
class Flipper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rot = this.object3D.getObjectByName('prism'); this.face = -1; }
  faceAt(t) { const per = Math.max(1, num(this.part, 'period', 3)); return Math.floor(t / per + num(this.part, 'phase', 0) * 3) % 3; }
  step(dt, ctx) {
    const t = T(ctx, this), per = Math.max(1, num(this.part, 'period', 3)); const q = t / per + num(this.part, 'phase', 0) * 3; const f = Math.floor(q) % 3, u = q - Math.floor(q);
    const turn = Math.max(0, (u - 0.8) / 0.2); if (this.rot) this.rot.rotation.x = -(f + turn * turn * (3 - 2 * turn)) * (Math.PI * 2 / 3);
    if (f !== this.face) { this.face = f; const top = FACES[f]; this.setColEnabled(0, top === 'platform'); this.setColEnabled(1, top !== 'platform'); this.sfx('click', { pitch: 0.9, volume: 0.4 }); }
    if (FACES[f] === 'spikes' && turn === 0) { const l = this.playerLocal(); const W = num(this.part, 'width', 4); if (l && Math.abs(l.x) < W / 2 && Math.abs(l.z) < 1.1 && l.y > 1.6 && l.y < 2.6) hurtPlayer(ctx, this.world(0, 2, 0), { n: 1, knockback: true }); }
  }
}
export const billboardFlipper = mech({ id: 'stomp_billboard_flipper', label: 'Billboard Flipper', size: [4, 2.2, 1.8], Cls: Flipper, tier: 1,
  description: 'A three-sided rotating billboard on a frame. Every period it turns a face up: a flat ad you can stand on, a blank wall face, then a row of spikes. Read the face coming round',
  props: { width: N('Width (m)', 4, 2, 12, 0.5), period: N('Seconds per face', 3, 1, 20, 0.25), phase: N('Phase (0-1)', 0, 0, 1, 0.05) },
  sizeFor: (p) => [num(p, 'width', 4) + 0.6, 2.2, 1.8], tags: ['billboard', 'rotate', 'timed', 'spikes', 'platform', 'rhythm'],
  buildMesh: (part, kit) => { const W = num(part, 'width', 4); const g = kit.group(); for (const sx of [-1, 1]) { const post = kit.box(0.25, 2, 0.25, C.steelDark); post.position.set(sx * (W / 2 + 0.2), 0, 0); g.add(post); }
    const pr = kit.group(); pr.name = 'prism'; pr.position.y = 1.5; const R = 0.62;
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; const face = kit.group(); face.rotation.x = -a; const panel = kit.box(W, 0.12, 1.05, [C.pink, C.sky, C.lemon][i]); panel.position.y = R * 0.5; face.add(panel);
      if (i === 0) { const ad = kit.box(W * 0.7, 0.02, 0.6, C.cream); ad.position.y = R * 0.5 + 0.07; face.add(ad); const dot = ball(kit, 0.15, C.red); dot.position.set(-W * 0.25, R * 0.5 + 0.1, 0); face.add(dot); }
      if (i === 2) for (let k = 0; k < Math.round(W / 0.45); k++) { const sp = coneC(kit, 0.14, 0.4, C.steel, 6); sp.position.set(-W / 2 + 0.25 + k * 0.45, R * 0.5 + 0.25, 0); face.add(sp); }
      pr.add(face); }
    const axle = cylC(kit, 0.12, 0.12, W + 0.4, C.steel, 10); axle.rotation.z = Math.PI / 2; pr.add(axle); g.add(pr); g.userData.refs = { pr }; return g; },
  colliders: (part) => { const W = num(part, 'width', 4); return [box(W, 0.2, 1.1, [0, 1.85, 0]), box(W, 0.9, 1.1, [0, 1.05, 0]), box(0.25, 2, 0.25, [-(W / 2 + 0.2), 0, 0]), box(0.25, 2, 0.25, [W / 2 + 0.2, 0, 0])]; } });

// ============================================================ 5. Demolition Charge
class Charge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.fuse = -1; this.done = false; this.lamp = this.object3D.getObjectByName('lamp'); this.body0 = this.object3D.getObjectByName('body'); }
  light() { if (this.fuse >= 0 || this.done) return; this.fuse = num(this.part, 'fuse', 3); this.sfx('click'); toast(this.ctx, 'Demolition charge armed: RUN!'); }
  step(dt, ctx) {
    if (this.done) { if (this.back > 0) { this.back -= dt; if (this.back <= 0) { this.done = false; if (this.body0) this.body0.visible = true; this.setColEnabled(0, true); } } return; }
    if (sig(ctx, str(this.part, 'channel', ''))) this.light();
    const p = this.player; const l = p ? this.playerLocal() : null; if (l && Math.hypot(l.x, l.z) < 1 && Math.abs(l.y) < 1.5 && ctx.input?.interact?.pressed) this.light();
    if (this.fuse < 0) { if (this.lamp) this.lamp.material.emissiveIntensity = 0.2; return; }
    this.fuse -= dt; if (this.lamp) this.lamp.material.emissiveIntensity = Math.sin(this.t * (8 + 20 / Math.max(0.3, this.fuse))) > 0 ? 1.6 : 0.1;
    if (this.fuse <= 0) this.blow(ctx);
  }
  blow(ctx) {
    this.done = true; this.fuse = -1; this.back = num(this.part, 'respawn', 0); if (this.body0) this.body0.visible = false; this.setColEnabled(0, false);
    const R = num(this.part, 'radius', 6), c = this.world(0, 0.5, 0);
    this.burst('explosion', c, { count: 30, size: R * 0.4 }); this.sfx('explode', { pitch: 0.7 }); try { ctx.camera?.shake?.(0.35, 350); } catch (e) {}
    let list = []; try { list = ctx.world?.entitiesInRadius?.(c, R + 4, (e) => e && e !== this && e.alive !== false && (e.isToyBuilding || e.isEnemy || e.isBrittleFacade)) || []; } catch (e) {}
    for (const e of list) { if (e.pos.distanceTo(c) > R + 2) continue; try { if (e.isBrittleFacade) { e.down = false; e.crumble?.({ ...ctx.player, pos: e.pos, radius: 3, hasPowerup: () => true }); } else e.onHit({ kind: 'explosion', damage: 6, from: this, pos: c.clone(), dir: _v.copy(e.pos).sub(c).normalize().clone() }, ctx); } catch (er) {} }
    const p = this.player; if (p && p.pos.distanceTo(c) < R * 0.6) hurtPlayer(ctx, c.clone(), { n: 1, knockback: true });
    gainRampage(ctx, 20, c);
  }
  onHit(hit) { if (hit?.kind === 'fire' || hit?.kind === 'explosion') this.light(); return true; }
  onRuleAction(v) { if (v === 'activate' || v === 'turnOn') { this.light(); return true; } return false; }
}
export const demolitionCharge = mech({ id: 'stomp_demolition_charge', label: 'Demolition Charge', size: [0.9, 0.9, 0.9], Cls: Charge, tier: 1,
  description: 'A striped TNT-style crate with a ticking timer. Interact (or fire, or its channel) lights the fuse: after a few seconds it levels every toy building and small foe in its radius. Stand clear!',
  props: { fuse: N('Fuse (s)', 3, 0.5, 15, 0.5), radius: N('Blast radius (m)', 6, 2, 20, 0.5), channel: CH('Light on channel', ''), respawn: N('Re-arms after (s, 0 = once)', 0, 0, 60, 1) },
  tags: ['bomb', 'explosive', 'demolition', 'timer', 'destruction'], accepts: ['activate'],
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.group(); b.name = 'body'; g.add(b); const crate = kit.roundedBox(0.9, 0.7, 0.9, 0.06, C.red); b.add(crate); const st = hazardStripes(kit, 0.92, 0.14, 0.92); st.position.y = 0.45; b.add(st);
    const clock = kit.roundedBox(0.45, 0.25, 0.08, 0.03, C.ink); clock.position.set(0, 0.42, 0.46); b.add(clock); const lamp = kit.box(0.3, 0.1, 0.02, glowM(kit, C.red, 0.2)); lamp.name = 'lamp'; lamp.position.set(0, 0.42, 0.51); b.add(lamp);
    for (const sx of [-0.25, 0.25]) { const w = kit.cyl(0.02, 0.02, 0.4, sx > 0 ? C.red : C.sky, 6); w.position.set(sx, 0.75, 0); w.rotation.z = sx; b.add(w); } return g; },
  colliders: () => [box(0.9, 0.7, 0.9)] });

// ============================================================ 6. Evacuation Meter
class EvacMeter extends Mech {
  constructor(part, ctx) { super(part, ctx); this.fill = this.object3D.getObjectByName('fill'); this.done = false; this.shown = 0; }
  step(dt, ctx) {
    const need = Math.max(1, num(this.part, 'needs', 10)); const have = Math.max(0, +(ctx.rules?.vars?.get?.('rescued')) || 0); const k = Math.min(1, have / need);
    this.shown += (k - this.shown) * Math.min(1, dt * 4); if (this.fill) this.fill.scale.y = Math.max(0.01, this.shown);
    if (!this.done && k >= 1) { this.done = true; setSig(ctx, str(this.part, 'channel', 'B'), true); this.burst('confetti', this.world(0, 4, 0), { count: 30 }); this.sfx('cheer'); toast(ctx, `Everyone is safe! (${need} rescued) Channel ${str(this.part, 'channel', 'B')} on`); }
  }
}
export const evacMeter = mech({ id: 'stomp_evac_meter', label: 'Evacuation Meter', size: [1.6, 5, 1], Cls: EvacMeter, tier: 1,
  description: 'The city-side twin of the Rampage Gauge: a tall board with a little crowd that fills as you rescue Lost Citizens (rule counter "rescued"). Full = its channel switches on (open the shelter, call the tram, start the parade)',
  props: { needs: N('Citizens needed', 10, 1, 200), channel: CH('Channel when full', 'B') }, emits: ['activated'],
  tags: ['meter', 'rescue', 'counter', 'gauge', 'hero', 'evacuate'],
  buildMesh: (part, kit) => { const g = kit.group(); const post = kit.roundedBox(1.4, 4.6, 0.5, 0.15, C.corps); g.add(post); const glass = kit.box(0.9, 3.6, 0.1, kit.mat(C.white, { transparent: true, opacity: 0.4 })); glass.position.set(0, 0.6, 0.27); g.add(glass);
    const fill = kit.group(); fill.name = 'fill'; fill.position.set(0, 0.6, 0.24); const f = kit.box(0.85, 3.6, 0.06, C.mint); f.position.y = 1.8; fill.add(f); fill.scale.y = 0.01; g.add(fill);
    for (let i = 0; i < 4; i++) { const head = ball(kit, 0.12, 0xffd6a8); head.position.set(-0.3 + i * 0.2, 4.4, 0.3); g.add(head); const body = kit.capsule(0.08, 0.12, [C.pink, C.sky, C.lemon, C.mint][i]); body.position.set(-0.3 + i * 0.2, 4.15, 0.3); g.add(body); }
    const sign = kit.box(1.4, 0.3, 0.1, C.hazard); sign.position.set(0, 0.15, 0.28); g.add(sign); return g; },
  colliders: () => [box(1.4, 4.6, 0.5)] });

// ============================================================ 7. Rampage Clock (score-attack arena controller)
class RampageClock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = 'idle'; this.left = num(part, 'time', 90); this.base = 0; this.score = 0; this.cv = null; this._drawT = 0; this.face = this.object3D.getObjectByName('face'); }
  begin(ctx) { if (this.state !== 'idle') return; this.state = 'run'; this.base = cityState(ctx).score; this.left = num(this.part, 'time', 90); toast(ctx, `RAMPAGE! Wreck ${num(this.part, 'target', 500)} points in ${Math.round(this.left)} s`); this.sfx('whistle'); try { ctx.music?.intensity?.(1); } catch (e) {} }
  step(dt, ctx) {
    const start = str(this.part, 'start', 'level');
    if (this.state === 'idle') { if (start === 'level' || (start === 'channel' && sig(ctx, str(this.part, 'channel', 'A')))) this.begin(ctx); else if (start === 'touch') { const l = this.playerLocal(); if (l && Math.hypot(l.x, l.z) < 2.5 && Math.abs(l.y) < 2) this.begin(ctx); } }
    if (this.state === 'run') {
      this.left -= dt; this.score = cityState(ctx).score - this.base; try { ctx.rules?.vars?.set?.('rampage_left', Math.max(0, Math.ceil(this.left))); } catch (e) {}
      const tgt = num(this.part, 'target', 500);
      if (this.score >= tgt) { this.state = 'won'; setSig(ctx, str(this.part, 'winChannel', 'B'), true); toast(ctx, `RAMPAGE COMPLETE: ${this.score} points with ${Math.ceil(this.left)} s to spare!`); this.sfx('cheer'); this.burst('confetti', this.world(0, 6, 0), { count: 50 }); if (bool(this.part, 'winLevel', true)) { try { ctx.game?.win?.({ force: true }); } catch (e) {} } }
      else if (this.left <= 0) { this.state = 'lost'; toast(ctx, `Time! ${this.score} / ${tgt} points. The Corps rebuilt the rest.`); this.sfx('empty'); if (bool(this.part, 'loseRestarts', true)) { try { ctx.player?.hurt?.(99, { reason: 'time' }); } catch (e) {} } }
      else if (Math.ceil(this.left) <= 10 && Math.ceil(this.left) !== this._tick) { this._tick = Math.ceil(this.left); this.sfx('blip', { pitch: 1.4 }); }
    }
    if ((this._drawT -= dt) <= 0) { this._drawT = 0.2; this.draw(); }
  }
  draw() {
    if (!this.face || typeof document === 'undefined') return;
    if (!this.cv) { this.cv = document.createElement('canvas'); this.cv.width = 512; this.cv.height = 256; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.face.material = new THREE.MeshBasicMaterial({ map: this.tex }); }
    const g = this.cv.getContext('2d'); if (!g) return; const tgt = num(this.part, 'target', 500);
    g.fillStyle = '#1d1b2e'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 512, 46);
    g.fillStyle = '#1d1b2e'; fillFit(g, 'RAMPAGE CLOCK', 256, 34, 480, { px: 34, min: 16, align: 'center', weight: 800 });
    const t = this.state === 'idle' ? num(this.part, 'time', 90) : Math.max(0, Math.ceil(this.left)); g.fillStyle = t <= 10 && this.state === 'run' ? '#ff5a5a' : '#b6ff4a';
    fillFit(g, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 140, 170, 240, { px: 96, min: 30, align: 'center', weight: 800 });
    g.fillStyle = '#ffffff'; fillFit(g, `${Math.max(0, this.score)}`, 380, 150, 230, { px: 72, min: 24, align: 'center', weight: 800 }); g.fillStyle = '#d6c2ff'; fillFit(g, `of ${tgt}`, 380, 205, 230, { px: 34, min: 14, align: 'center' });
    g.fillStyle = '#3b3656'; g.fillRect(20, 226, 472, 16); g.fillStyle = this.state === 'won' ? '#5fd35a' : '#ff8a3d'; g.fillRect(20, 226, 472 * Math.min(1, Math.max(0, this.score) / tgt), 16);
    this.tex.needsUpdate = true;
  }
  onRuleAction(v) { if (v === 'activate' || v === 'turnOn' || v === 'start') { this.begin(this.ctx); return true; } return false; }
}
export const rampageClock = mech({ id: 'stomp_rampage_clock', label: 'Rampage Clock', size: [4, 6, 1], Cls: RampageClock, tier: 1,
  description: 'SCORE ATTACK: a stadium scoreboard that runs a rampage round. When it starts (level start, touch or channel) you have its time to wreck its target in Rampage points (buildings, Corps units, crushed traffic). Hit the target = channel on (and the level is won); out of time = try again. The countdown and score show on its face',
  props: { target: N('Target points', 500, 50, 20000, 50), time: N('Time (s)', 90, 10, 900, 5), start: SEL('Starts', ['level', 'touch', 'channel'], 'level'), channel: CH('Start channel', 'A'), winChannel: CH('Channel when won', 'B'), winLevel: BO('Win the level', true), loseRestarts: BO('Out of time restarts', true) },
  tags: ['score', 'timer', 'arena', 'rampage', 'mode', 'controller', 'scoreboard', 'signature'], accepts: ['activate'], emits: ['activated'],
  buildMesh: (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const leg = kit.box(0.3, 3.2, 0.3, C.steelDark); leg.position.set(sx * 1.6, 0, 0); g.add(leg); }
    const frame = kit.roundedBox(4.2, 2.4, 0.5, 0.12, C.ink); frame.position.y = 3.1; g.add(frame); const face = kit.mesh(new THREE.PlaneGeometry(3.8, 1.9), kit.mat(0x1d1b2e, { emissive: 0x2a1f4a, emissiveIntensity: 0.5 })); face.name = 'face'; face.position.set(0, 4.3, 0.26); face.castShadow = false; g.add(face);
    const st = hazardStripes(kit, 4.22, 0.25, 0.52); st.position.y = 3.0; g.add(st); for (const sx of [-1, 1]) { const horn = coneC(kit, 0.3, 0.6, C.hazard, 10); horn.rotation.z = sx * Math.PI / 2; horn.position.set(sx * 2.4, 4.9, 0); g.add(horn); } return g; },
  colliders: () => [box(0.3, 3.2, 0.3, [-1.6, 0, 0]), box(0.3, 3.2, 0.3, [1.6, 0, 0]), box(4.2, 2.4, 0.5, [0, 3.1, 0])] });

export const MECHS2 = [signalBox, awningRow, fireEscape, billboardFlipper, demolitionCharge, evacMeter, rampageClock];

// fold mechanisms (besides the Fold family in paper.js): ink river (set-piece: sail it in a paper boat), stamp press,
// scissor snipper, glue pad, paper-lantern checkpoint, push-pin bumper, ink step (Brush Sword platforms), cardboard box
// (pound it flat / unfold it), wax-seal door, confetti cannon, ink geyser, ruler conveyor.
import * as THREE from 'three';
import { box, cyl, sensor, sensorCyl, waterVolume } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, liveSet, spawnPart, capsuleHitsPlayer } from '../../parts/mech_util.js';
import { C, CHAN_HEX, washi, sheet, tri, facet, pyramid, crease, lantern, inkRim, pencil, at, named, G, M } from './models.js';
import { PaperMech, FoldPart, FOLD_PROPS, PAPER_PROPS, CH, CH0, sig, setSig, toast, hintOnce, foldState } from './paper.js';
import { coneUV } from '../../gfx/meshkit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const NUM = (label, d, min, max, step = 0.5) => ({ type: 'number', label, default: d, min, max, step });
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: extra.category || 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: ['paper', ...(extra.tags || [])],
  props: extra.props || {}, hidden: !!extra.hidden, buildMesh, colliders, create: (part, ctx) => new Cls(part, ctx),
});
const soakFoe = (ctx, e, t = 3) => { try { ctx.elements?.soak?.(e, t); } catch (err) {} };

// ============================================================ 1. Ink River (swimmable current)
class InkRiver extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rip = this.object3D.getObjectByName('rip'); this.tick = 0; }
  step(dt, ctx) {
    const sp = num(this.part, 'current', 3); if (this.rip) { this.rip.position.z = ((this.t * sp * 0.5) % 1) - 0.5; }
    const fx = Math.sin(this.yaw) * sp, fz = Math.cos(this.yaw) * sp; const hw = 2 * this.scale.x, hd = 4 * this.scale.z, H = 1.5 * this.scale.y;
    const p = this.player; if (p && !p.dead) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 2 && Math.abs(l.z) < 4 && l.y > -0.5 && l.y < 1.5 + 0.4) { try { p.addExternalVelocity?.(_v.set(fx, 0, fz)); } catch (e) {} if (!p.mounted) hintOnce(ctx, 'ink', 'A river of ink! Paper gets soggy here... sail it in a Paper Boat.'); } }
    if ((this.tick -= dt) <= 0) { this.tick = 0.5;
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, Math.hypot(hw, hd) + 1, (e) => (e.isEnemy || e.isProp || e.isMount) && !e.dead && e.body) || []) {
        const l = _w.copy(e.pos).sub(this.pos); const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); const lx = (l.x * c + l.z * s) / this.scale.x, lz = (-l.x * s + l.z * c) / this.scale.z;
        if (Math.abs(lx) > 2 || Math.abs(lz) > 4 || l.y > H + 0.3 || l.y < -0.5) continue;
        if (e.isEnemy) soakFoe(ctx, e, 4); else { e.body.vel.x += fx * 0.4; e.body.vel.z += fz * 0.4; }
      }
    }
  }
}
export const inkRiver = mech('fold_ink_river', 'Ink River', 'SET-PIECE: a flowing channel of deep blue-black ink (swim or sail it). The current carries you; paper foes get soggy. Scale it to make long rivers', [4, 1.5, 8],
  { tags: ['water', 'river', 'ink', 'current', 'liquid', 'setpiece'], scaleMode: 'xyz', props: { current: NUM('Current (m/s)', 3, 0, 10, 0.5) } },
  (part, kit) => { const g = kit.group(); const body = kit.box(4, 1.4, 8, kit.mat(C.inkBlue, { transparent: true, opacity: 0.82 })); body.castShadow = false; g.add(body);
    const top = kit.box(4, 0.04, 8, kit.mat(0x283a7a, { emissive: 0x0a1030 })); top.position.y = 1.4; top.castShadow = false; g.add(top);
    const rip = named(kit.group(), 'rip'); rip.position.y = 1.45; g.add(rip); for (let i = 0; i < 8; i++) { const r = kit.box(0.6 + (i % 3) * 0.3, 0.02, 0.06, kit.mat(0x8fb4ff, { emissive: 0x3050a0 })); r.position.set(((i * 37) % 30) / 10 - 1.5, 0, -3.5 + i); r.castShadow = false; rip.add(r); }
    for (const sx of [-1, 1]) { const bank = sheet(kit, 0.3, 1.6, 8, 'kraft'); bank.position.x = sx * 2.1; g.add(bank); } return g; },
  () => [waterVolume(4, 1.4, 8), box(0.3, 1.6, 8, [-2.1, 0, 0]), box(0.3, 1.6, 8, [2.1, 0, 0])], InkRiver);

// ============================================================ 2. Stamp Press (crusher)
class StampPress extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = num(part, 'height', 4); this.y = this.H; this.st = 'up'; this.tt = num(part, 'delay', 1); this.frame = this.object3D.getObjectByName('frame'); this.prev = false; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', '');
    if (this.st === 'up') { this.y += (this.H - this.y) * Math.min(1, dt * 3); if (ch) { const on = sig(ctx, ch); if (on && !this.prev) { this.st = 'wind'; this.tt = 0.4; } this.prev = on; } else if ((this.tt -= dt) <= 0) { this.st = 'wind'; this.tt = 0.5; } }
    else if (this.st === 'wind') { this.y = this.H + 0.3 * Math.sin(Math.min(1, 1 - this.tt / 0.5) * Math.PI / 2); if ((this.tt -= dt) <= 0) this.st = 'slam'; }
    else if (this.st === 'slam') { this.y -= dt * 22; if (this.y <= 0) { this.y = 0; this.st = 'down'; this.tt = 0.7; this.slam(ctx); } }
    else if (this.st === 'down') { if ((this.tt -= dt) <= 0) { this.st = 'up'; this.tt = num(this.part, 'period', 3); } }
    // p3_motion_cam: the part is built in its rest pose (head up at H over the frame on the floor, like the editor shows it): the
    // entity moves by y - H and the frame is held on the floor
    this.setPose(_w.set(this.home.x, this.home.y + this.y - this.H, this.home.z), this.yaw0);
    if (this.frame) this.frame.position.y = this.H - this.y;
  }
  slam(ctx) {
    const at = this.world(0, this.H, 0);
    this.sfx('pound', { pitch: 0.8 }); this.burst('dust', this.world(0, this.H + 0.1, 0), { count: 14 }); this.burst('ring', this.world(0, this.H + 0.1, 0), { size: 2.4, color: C.red });
    try { const p = this.player; if (p && p.pos.distanceTo(at) < 9) ctx.camera?.shake?.(0.25, 160); } catch (e) {}
    for (const e of ctx.world?.entitiesInRadius?.(at, 1.8, (e) => e.isEnemy && !e.dead && !e.dying) || []) { try { e.onHit?.({ kind: 'crush', damage: 5, from: this, dir: new THREE.Vector3(0, -1, 0), pos: at.clone() }, ctx); } catch (err) {} }
  }
}
export const stampPress = mech('fold_stamp_press', 'Stamp Press', 'A giant rubber stamp that rises, wobbles, then SLAMS down (timer or channel). Squashes foes; do not be underneath! Its top is a moving platform', [2.2, 5, 2.2],
  { tags: ['crusher', 'slammer', 'trap', 'hazard', 'piston'], props: { height: NUM('Lift height', 4, 1.5, 10, 0.5), period: NUM('Rest (s)', 3, 0.5, 12, 0.5), delay: NUM('First delay', 1, 0, 10, 0.5), channel: CH0 } },
  (part, kit) => { const H = num(part, 'height', 4); const g0 = kit.group(); const g = kit.group(); g.position.y = H; g0.add(g); const head = sheet(kit, 2, 0.5, 2, C.red, 0.08); g.add(head); const pad = sheet(kit, 2.1, 0.15, 2.1, C.ink, 0.04); g.add(pad);
    const h2 = sheet(kit, 1.2, 0.5, 1.2, C.wood); h2.position.y = 0.5; g.add(h2); const knob = kit.sphere(0.45, C.red); knob.position.y = 1.0; g.add(knob); const st = facet(kit, 0.35, C.gold, 1, 0.2, 1); st.position.set(0, 0.25, 1.02); st.rotation.x = Math.PI / 2; g.add(st);
    const fr = named(kit.group(), 'frame'); g0.add(fr); fr.position.y = 0; for (const sx of [-1, 1]) { const post = kit.box(0.25, H + 2, 0.25, C.ink); post.position.set(sx * 1.35, 0, 0); fr.add(post); } const bar = kit.box(2.95, 0.3, 0.3, C.ink); bar.position.y = H + 2; fr.add(bar);
    const mark = kit.cyl(1.0, 1.0, 0.02, kit.mat(C.red, { transparent: true, opacity: 0.45 }), 16); mark.castShadow = false; fr.add(mark); g0.userData.refs = { frame: fr }; /* (animated: held on the floor while the stamp moves) */ return g0; },
  (part) => [box(2.1, 0.5, 2.1, [0, num(part, 'height', 4), 0]), box(1.2, 0.5, 1.2, [0, num(part, 'height', 4) + 0.5, 0]), cyl(0.42, 0.42, [0, num(part, 'height', 4) + 1, 0])], StampPress);

// ============================================================ 3. Scissor Snipper (hazard)
class ScissorSnipper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.bl = this.object3D.getObjectByName('bladeL'); this.br = this.object3D.getObjectByName('bladeR'); this.ph = num(part, 'phase', 0); this.lastOpen = 1; }
  step(dt, ctx) {
    const per = num(this.part, 'period', 2.2); const ph = ((this.t + this.ph) % per) / per; const open = ph < 0.55 ? Math.min(1, ph / 0.2) : ph < 0.7 ? 1 - (ph - 0.55) / 0.15 : 0;
    const a = 0.08 + open * 0.55; if (this.bl) this.bl.rotation.y = a; if (this.br) this.br.rotation.y = -a;
    if (this.lastOpen > 0.3 && open <= 0.3) { this.sfx('slash', { pitch: 0.7 }); this.burst('slashArc', this.world(0, 1, 1.5), { size: 2.5, color: 0xdfe7ee }); }
    if (open < this.lastOpen && open < 0.6) { // closing: blades sweep across the path
      const L = num(this.part, 'reach', 3.2);
      for (const sgn of [-1, 1]) { const ang = this.yaw + sgn * a; _a.copy(this.world(0, 1, 0)); _b.set(_a.x + Math.sin(ang) * L, _a.y, _a.z + Math.cos(ang) * L); if (capsuleHitsPlayer(ctx, _a, _b, 0.3)) { try { this.player.hurt?.(1, { from: this.pos.clone(), knockback: 9 }); } catch (e) {} } }
      for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 1, L * 0.5), L * 0.55, (e) => e.isEnemy && !e.dead && !e.dying && !e.isBoss) || []) { try { e.onHit?.({ kind: 'slash', damage: 2, from: this, dir: new THREE.Vector3(0, 0, 1), pos: e.pos.clone() }, ctx); } catch (err) {} }
    }
    this.lastOpen = open;
  }
}
export const scissorSnipper = mech('fold_scissor_snipper', 'Scissor Snipper', 'Giant scissors that open... and SNIP across the path in rhythm. Dash through while they are open', [1.4, 2, 4],
  { tags: ['hazard', 'trap', 'blade', 'scissors', 'timing'], props: { period: NUM('Snip cycle (s)', 2.2, 0.8, 8, 0.1), phase: NUM('Phase (s)', 0, 0, 8, 0.1), reach: NUM('Blade reach', 3.2, 1.5, 6, 0.1) } },
  (part, kit) => { const g = kit.group(); const post = kit.cyl(0.3, 0.4, 1, C.ink, 8); g.add(post);
    for (const [nm, sx, c] of [['bladeL', -1, C.red], ['bladeR', 1, C.blue]]) { const b = named(kit.group(), nm); b.position.y = 1.0; g.add(b); const blade = kit.mesh(G('sciBlade', () => { const geo = new THREE.BoxGeometry(0.12, 0.08, 3.2); geo.translate(0, 0, 1.6); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setX(i, p.getX(i) * (1.6 - z / 3.2 * 1.4)); } geo.computeVertexNormals(); return geo; }), C.steel); blade.position.y = sx * 0.05; b.add(blade);
      const ring = kit.torus(0.35, 0.09, c); ring.geometry = ring.geometry; ring.rotation.x = Math.PI / 2; ring.position.set(0, sx * 0.05, -0.6); b.add(ring); }
    const pin = kit.cyl(0.12, 0.12, 0.3, C.gold, 8); pin.position.y = 0.9; g.add(pin); return g; },
  () => [cyl(0.4, 1.2)], ScissorSnipper);

// ============================================================ 4. Glue Pad
class GluePad extends Mech {
  constructor(part, ctx) { super(part, ctx); this.tick = 0; }
  step(dt, ctx) {
    const p = this.player; const l = this.playerLocal(); const hw = 1.5, hd = 1.5;
    if (p && l && !p.mounted && Math.abs(l.x) < hw && Math.abs(l.z) < hd && l.y > -0.3 && l.y < 0.5) { try { p.addExternalVelocity?.(_v.set(-p.vel.x * 0.7, 0, -p.vel.z * 0.7)); if (p.vel.y > 4 && !this._j) { p.vel.y *= 0.6; } this._j = p.vel.y > 4; } catch (e) {} hintOnce(ctx, 'glue', 'Sticky glue! You can barely move...'); if (Math.random() < dt * 4) this.burst('splash', this.world(l.x, 0.2, l.z), { count: 1, color: C.glue }); }
    if ((this.tick -= dt) <= 0) { this.tick = 0.2;
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, 2.2, (e) => (e.isEnemy || e.isProp) && !e.dead && e.body && !e.isBoss && !e.carriedBy) || []) { if (Math.abs(e.pos.y - this.pos.y) > 0.6) continue; e.body.vel.x *= 0.2; e.body.vel.z *= 0.2; if (e.isEnemy && !e._glueImmune) e.stopT = Math.max(e.stopT || 0, 0.25); }
    }
  }
}
export const gluePad = mech('fold_glue_pad', 'Glue Puddle', 'A puddle of craft glue: you wade through it in slow motion, and foes and props get stuck', [3, 0.15, 3],
  { tags: ['sticky', 'slow', 'trap', 'floor', 'hazard'], scaleMode: 'xyz', props: {} },
  (part, kit) => { const g = kit.group(); g.userData.fitSolids = 'append'; const p = kit.blob(1.5, kit.mat(C.glue, { transparent: true, opacity: 0.85 }), undefined, 1, 0.06, 1); p.userData.passable = 'liquid glue'; g.add(p); for (let i = 0; i < 5; i++) { const b = kit.sphere(0.12 + (i % 2) * 0.06, kit.mat(0xffffff, { transparent: true, opacity: 0.7 })); b.position.set(Math.cos(i * 1.7) * 0.9, 0.04, Math.sin(i * 1.7) * 0.9); b.userData.passable = 'glue bubbles'; b.castShadow = false; g.add(b); }
    const bottle = kit.cyl(0.25, 0.3, 0.7, C.paper, 10); bottle.position.set(1.3, 0, -1.1); bottle.rotation.z = 1.2; g.add(bottle); const cap = kit.cone(0.15, 0.3, C.orange, 8); cap.position.set(0.75, 0.33, -1.1); cap.rotation.z = 1.2; g.add(cap); return g; },
  () => [sensor(3, 0.4, 3)], GluePad);

// ============================================================ 5. Paper Lantern Checkpoint
class LanternCheckpoint extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.lamp = this.object3D.getObjectByName('lamp'); this.glowT = 0; }
  step(dt, ctx) {
    const p = this.player; if (!this.on && p && !p.dead && p.pos.distanceTo(this.pos) < 1.6 && Math.abs(p.pos.y - this.pos.y) < 2.5) this.activate(ctx);
    if (this.lamp) { this.lamp.rotation.z = Math.sin(this.t * 1.7) * 0.08; if (this.on) { const s = 1 + Math.sin(this.t * 3) * 0.04; this.lamp.scale.setScalar(s); } }
  }
  activate(ctx) {
    this.on = true; try { ctx.game?.setCheckpoint?.(this.pos.clone(), this.yaw); } catch (e) {}
    const kit = ctx.kit; if (this.lamp && kit) this.lamp.traverse((o) => { if (o.isMesh && o.userData.paper) o.material = kit.mat(C.yellow, { emissive: C.orange, emissiveIntensity: 0.9 }); });
    this.sfx('checkpoint'); this.burst('confetti', this.world(0, 2.3, 0), { count: 24 }); this.burst('sparkle', this.world(0, 2.3, 0), { count: 10, color: C.yellow }); toast(ctx, 'Lantern lit! (checkpoint)');
  }
}
export const lanternCheckpoint = mech('fold_lantern_checkpoint', 'Lantern Checkpoint', 'A paper lantern on a post: walk up to light it and save your respawn point', [1, 3, 1],
  { tags: ['checkpoint', 'save', 'respawn', 'lantern', 'light'], category: 'items', props: {} },
  (part, kit) => { const g = kit.group(); const post = kit.cyl(0.08, 0.1, 2.6, C.ink, 6); g.add(post); const arm = kit.box(0.7, 0.07, 0.07, C.ink); arm.position.set(0.3, 2.55, 0); g.add(arm);
    const lamp = named(kit.group(), 'lamp'); lamp.position.set(0.6, 2.55, 0); g.add(lamp); const l = lantern(kit, 0.32, 0.6, C.paper, false); l.position.y = -0.75; l.traverse((o) => { if (o.isMesh && o.material?.color?.getHex?.() === new THREE.Color(C.paper).getHex()) o.userData.paper = true; }); lamp.add(l);
    const base = kit.cyl(0.35, 0.4, 0.15, C.kraft, 8); g.add(base); return g; },
  () => [cyl(0.12, 2.6)], LanternCheckpoint);

// ============================================================ 6. Push-Pin Bumper
class PushPin extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.head = this.object3D.getObjectByName('head'); this.sq = 0; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; this.sq = Math.max(0, this.sq - dt * 4); if (this.head) this.head.scale.set(1 + this.sq * 0.3, 1 - this.sq * 0.3, 1 + this.sq * 0.3);
    const p = this.player; if (!p || p.dead || this.cd > 0) return; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 1.45 && p.pos.y - this.pos.y < 1.6 && p.pos.y - this.pos.y > -1) { const k = num(this.part, 'power', 14) / Math.max(0.01, d); try { p.launch?.(new THREE.Vector3(dx * k, 7, dz * k), { lockMs: 220 }); } catch (e) {} this.cd = 0.3; this.sq = 1; this.sfx('bounce', { pitch: 1.4 }); this.burst('ring', this.world(0, 0.8, 0), { size: 1.6, color: C.red }); }
  }
}
export const pushPin = mech('fold_push_pin', 'Push-Pin Bumper', 'A giant push-pin: bump into its plastic head and BOING, you are batted away', [1.8, 1.6, 1.8],
  { tags: ['bumper', 'bounce', 'pinball'], props: { power: NUM('Power', 14, 6, 30, 1), color: { type: 'select', label: 'Colour', options: ['red', 'blue', 'yellow', 'green'], default: 'red' } } },
  (part, kit) => { const c = { red: C.red, blue: C.blue, yellow: C.yellow, green: C.green }[str(part, 'color', 'red')] ?? C.red; const g = kit.group(); const pin = kit.cone(0.08, 0.5, C.steel, 8); pin.rotation.x = Math.PI; pin.position.y = 0.5; g.add(pin);
    const h = named(kit.group(), 'head'); h.position.y = 0.45; g.add(h); h.add(kit.cyl(0.85, 0.85, 0.3, c, 16)); const n = kit.cyl(0.45, 0.6, 0.6, c, 16); n.position.y = 0.3; h.add(n); const top = kit.cyl(0.6, 0.45, 0.25, c, 16); top.position.y = 0.9; h.add(top); return g; },
  () => [cyl(0.85, 1.6)], PushPin);

// ============================================================ 7. Ink Step (hidden; Brush Sword trail platform)
class InkStep extends Mech {
  constructor(part, ctx) { super(part, ctx); this.life = num(part, 'life', 4); this.visScale.set(0.01, 1, 0.01); }
  step(dt, ctx) { const k = this.t / this.life; const s = Math.min(1, this.t * 8) * (k > 0.8 ? Math.max(0.05, (1 - k) / 0.2) : 1); this.visScale.set(s, 1, s); if (k > 0.8 && !this._w) { this._w = true; this.sfx('splash', { pitch: 1.8, volume: 0.3 }); } if (k >= 1) { this.burst('splash', this.pos.clone(), { count: 4, color: C.ink }); this.destroy(); } }
}
export const inkStep = mech('fold_ink_step', 'Ink Step', 'Brush-stroke platform painted by the Brush Sword (fades after a few seconds)', [1.6, 0.2, 1.6],
  { tags: ['platform', 'ink', 'temporary'], hidden: true, props: { life: NUM('Life (s)', 4, 1, 20, 0.5) } },
  (part, kit) => { const g = kit.group(); const s = kit.blob(0.8, kit.mat(C.ink, { emissive: 0x101040 }), undefined, 1, 0.14, 0.75); s.position.y = 0.02; g.add(s); const d = kit.sphere(0.12, C.ink); d.position.set(0.7, 0.05, 0.3); g.add(d); return g; },
  () => [box(1.6, 0.2, 1.3)], InkStep);

// ============================================================ 8. Cardboard Box (pound flat / unfold)
class CardBox extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [0], B: [1], speed: 4, h: 1.6 }); this.flaps = this.object3D.getObjectByName('flaps'); this.bodyG = this.object3D.getObjectByName('cbody'); this.labelA = 'E  Flatten'; this.labelB = 'E  Pop open'; }
  struck(hit) { if (hit?.kind === 'pound' && this.k > 0.5) return; this.flip(); if (this.k < 0.5 && Math.random() < 0.35 && !this._paid) { this._paid = true; spawnPart(this.ctx, 'fold_paper_coin', this.world(0, 1.8, 0), 0, { pop: true }); } }
  pose(k) { if (this.bodyG) this.bodyG.scale.y = Math.max(0.12, 1 - k * 0.88); if (this.flaps) { this.flaps.position.y = 1.6 * Math.max(0.12, 1 - k * 0.88); this.flaps.children.forEach((f, i) => { f.rotation.x = (i % 2 ? 1 : -1) * (0.5 + k * 1.07); }); } }
}
export const cardBox = mech('fold_cardboard_box', 'Cardboard Box', 'A sturdy box to climb on: pound or hit it and it folds FLAT (a low step), hit again to pop it open. Burns, sogs', [1.6, 1.6, 1.6],
  { tags: ['crate', 'box', 'block', 'platform', 'fold'], props: { ...FOLD_PROPS, respawn: NUM('Regrow after burning (s, 0 = never)', 0, 0, 60, 1) } },
  (part, kit) => { const g = kit.group(); const b = named(kit.group(), 'cbody'); g.add(b); b.add(sheet(kit, 1.6, 1.6, 1.6, 'card')); const tape = kit.box(0.3, 1.62, 1.62, kit.mat(0xd8c08a, { transparent: true, opacity: 0.8 })); b.add(tape);
    const arrow = tri(kit, 0.4, 0.5, C.ink); arrow.position.set(0, 0.9, 0.81); b.add(arrow); const glyph = kit.box(0.14, 0.3, 0.02, C.ink); glyph.position.set(0, 0.6, 0.81); b.add(glyph);
    const fl = named(kit.group(), 'flaps'); fl.position.y = 1.6; g.add(fl); for (let i = 0; i < 2; i++) { const f = kit.group(); f.position.z = (i ? 1 : -1) * 0.8; const s = sheet(kit, 1.6, 0.05, 0.78, 'card'); s.position.z = (i ? -1 : 1) * 0.39; f.add(s); f.rotation.x = (i % 2 ? 1 : -1) * 0.5; fl.add(f); } return g; },
  () => [box(1.6, 1.6, 1.6), box(1.6, 0.25, 1.6)], CardBox);

// ============================================================ 9. Wax-Seal Door
class SealDoor extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { h: 3.4, hz: 0.3, target: false, fireproof: true }); this.open = 0; this.opened = false; this.L = this.object3D.getObjectByName('dL'); this.R = this.object3D.getObjectByName('dR'); this.seal = this.object3D.getObjectByName('seal'); }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.burnt) return; const ch = str(this.part, 'channel', '');
    if (!this.opened) {
      if (ch && sig(ctx, ch)) this.unseal(ctx);
      const p = this.player; if (p && !p.dead && p.pos.distanceTo(this.pos) < 2.4) { const s = foldState(ctx); if ((s.seals || 0) > 0) { s.seals--; this.unseal(ctx); } else hintOnce(ctx, 'seal', 'Sealed with red wax. Find a Seal Stamp to open it!'); }
    }
    this.open += ((this.opened ? 1 : 0) - this.open) * Math.min(1, dt * 2.5);
    if (this.L) this.L.rotation.y = -this.open * 1.5; if (this.R) this.R.rotation.y = this.open * 1.5; if (this.seal) this.seal.visible = !this.opened;
  }
  unseal(ctx) { this.opened = true; this.setColEnabled(0, false); this.sfx('unlock'); this.burst('sparkle', this.world(0, 1.6, 0.3), { count: 20, color: C.red }); toast(ctx, 'The seal breaks!'); }
  applyCols() { this.setColEnabled(0, !this.opened); }
}
export const sealDoor = mech('fold_seal_door', 'Wax-Seal Door', 'Twin paper doors closed with a red wax seal: carry a Seal Stamp (or send its channel) to open them', [3, 3.4, 0.6],
  { tags: ['door', 'gate', 'locked', 'key'], props: { channel: CH0, ...PAPER_PROPS, fireproof: { type: 'bool', label: 'Fireproof (waxed paper)', default: true } } },
  (part, kit) => { const g = kit.group(); const fr = sheet(kit, 3.4, 0.35, 0.6, C.ink); fr.position.y = 3.05; g.add(fr); for (const sx of [-1, 1]) { const post = sheet(kit, 0.3, 3.4, 0.6, C.ink); post.position.x = sx * 1.65; g.add(post); }
    for (const [nm, sx] of [['dL', -1], ['dR', 1]]) { const d = named(kit.group(), nm); d.position.x = sx * 1.5; g.add(d); const p = sheet(kit, 1.48, 3.0, 0.15, 'sakura'); p.position.x = -sx * 0.74; d.add(p); for (const y of [0.8, 1.6, 2.4]) { const r = kit.box(1.48, 0.05, 0.18, C.ink); r.position.set(-sx * 0.74, y, 0); d.add(r); } }
    const seal = named(kit.cyl(0.35, 0.35, 0.12, kit.mat(C.red, { emissive: 0x400000 }), 14), 'seal'); seal.rotation.x = Math.PI / 2; seal.position.set(0, 1.5, 0.12); g.add(seal); return g; },
  () => [box(3, 3.4, 0.4)], SealDoor);

// ============================================================ 10. Confetti Cannon (turret)
class ConfettiCannon extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = num(part, 'delay', 1); this.tube = this.object3D.getObjectByName('tube'); this.rec = 0; }
  step(dt, ctx) {
    const p = this.player; this.rec = Math.max(0, this.rec - dt * 3); if (this.tube) this.tube.position.z = -this.rec * 0.2;
    if (str(this.part, 'aim', 'track') === 'track' && p) { const tgt = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); let d = tgt - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; this.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 1.5); }
    if ((this.cd -= dt) <= 0) { this.cd = num(this.part, 'interval', 2.5); if (!p || p.pos.distanceTo(this.pos) < num(this.part, 'range', 22)) this.fire(ctx); }
  }
  fire(ctx) { const from = this.world(0, 0.9, 1.0); const dir = _v.set(Math.sin(this.yaw), 0.12, Math.cos(this.yaw)).normalize(); for (let i = -1; i <= 1; i++) { const a = this.yaw + i * 0.16; ctx.combat?.fire('fold_confetti_shot', { from, dir: new THREE.Vector3(Math.sin(a), 0.12, Math.cos(a)), owner: this }); } this.burst('confetti', from, { count: 10 }); this.sfx('pop', { pitch: 0.8 }); this.rec = 1; }
}
export const confettiCannon = mech('fold_confetti_cannon', 'Confetti Turret', 'A party-popper turret that tracks you and puffs out stinging wads of confetti', [1.2, 1.4, 1.6],
  { tags: ['turret', 'shooter', 'cannon', 'hazard'], props: { interval: NUM('Interval (s)', 2.5, 0.8, 10, 0.1), delay: NUM('First delay', 1, 0, 10, 0.5), range: NUM('Range', 22, 5, 60, 1), aim: { type: 'select', label: 'Aim', options: ['track', 'fixed'], default: 'track' } } },
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.55, 0.65, 0.4, C.ink, 8)); const t = named(kit.group(), 'tube'); t.position.y = 0.5; g.add(t); const cone = kit.mesh(G('popperCone', () => { const geo = coneUV(new THREE.CylinderGeometry(0.42, 0.18, 1.3, 10)); geo.rotateX(Math.PI / 2); geo.translate(0, 0.4, 0.3); return geo; }), M(kit, 'stripes')); t.add(cone);
    const fr = kit.mesh(G('popperRim', () => { const geo = new THREE.TorusGeometry(0.42, 0.05, 6, 16); geo.translate(0, 0.4, 0.95); return geo; }), C.gold); t.add(fr); return g; },
  () => [cyl(0.6, 1.0)], ConfettiCannon);

// ============================================================ 11. Ink Geyser
class InkGeyser extends Mech {
  constructor(part, ctx) { super(part, ctx); this.col = this.object3D.getObjectByName('col'); this.ph = num(part, 'phase', 0); }
  step(dt, ctx) {
    const per = num(this.part, 'period', 4); const ph = ((this.t + this.ph) % per) / per; const on = ph > 0.6; const warn = ph > 0.45 && !on; const H = num(this.part, 'height', 7);
    if (this.col) { const s = on ? 1 : warn ? 0.12 + Math.sin(this.t * 30) * 0.04 : 0.01; this.col.scale.set(1, Math.max(0.01, s * H), 1); this.col.visible = on || warn; }
    if (warn && Math.random() < dt * 10) this.burst('splash', this.world(0, 0.8, 0), { count: 1, color: C.inkBlue });
    if (on) { const p = this.player; if (p && !p.dead) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dy = p.pos.y - this.pos.y; if (dx * dx + dz * dz < 1.1 && dy > -0.3 && dy < H) { try { p.addExternalVelocity?.(_v.set(0, 18, 0)); } catch (e) {} } }
      if (!this._on) { this._on = true; this.sfx('splash', { pitch: 0.6 }); this.burst('splash', this.world(0, 1, 0), { count: 14, color: C.inkBlue }); try { ctx.elements?.area?.(this.world(0, 1.5, 0), 2.5, 'water', { from: this }); } catch (e) {} } }
    else this._on = false;
  }
}
export const inkGeyser = mech('fold_ink_geyser', 'Ink Geyser', 'A spilled ink pot that gurgles, then erupts a tall jet of ink: ride it up (it soaks nearby paper)', [1.6, 1.2, 1.6],
  { tags: ['geyser', 'launcher', 'water', 'ink', 'updraft'], props: { period: NUM('Cycle (s)', 4, 1.5, 12, 0.5), phase: NUM('Phase (s)', 0, 0, 12, 0.5), height: NUM('Jet height', 7, 2, 16, 0.5) } },
  (part, kit) => { const g = kit.group(); const pot = kit.cyl(0.6, 0.75, 0.9, kit.mat(0x2a3a6a, { transparent: true, opacity: 0.9 }), 10); g.add(pot); const neck = kit.cyl(0.35, 0.5, 0.25, C.inkBlue, 10); neck.position.y = 0.9; g.add(neck); const lip = kit.torus(0.38, 0.06, C.ink); lip.position.y = 1.0; lip.rotation.x = Math.PI / 2; g.add(lip);
    const lbl = kit.box(0.6, 0.35, 0.05, C.paper); lbl.position.set(0, 0.3, 0.68); lbl.rotation.x = -0.15; g.add(lbl);
    const col = named(kit.cyl(0.45, 0.6, 1, kit.mat(C.inkBlue, { transparent: true, opacity: 0.75, emissive: 0x101840 }), 10), 'col'); col.position.y = 1.1; col.castShadow = false; col.visible = false; g.add(col); return g; },
  () => [cyl(0.7, 1.1)], InkGeyser);

// ============================================================ 12. Ruler Conveyor
export const rulerConveyor = {
  id: 'fold_ruler_conveyor', category: 'contraptions', label: 'Ruler Conveyor', description: 'A giant wooden ruler belt that carries you (and foes) along its length', size: [2, 0.4, 8], scaleMode: 'xyz', tier: 0, tags: ['conveyor', 'belt', 'moving', 'ruler'],
  props: { speed: NUM('Speed', 3, -10, 10, 0.5) },
  buildMesh: (part, kit) => { const g = kit.group(); g.add(sheet(kit, 2, 0.4, 8, C.wood)); for (let i = 0; i <= 16; i++) { const m = kit.box(i % 4 ? 0.35 : 0.7, 0.02, 0.05, C.ink); m.position.set(-1 + (i % 4 ? 0.175 : 0.35), 0.4, -4 + i * 0.5); m.castShadow = false; g.add(m); } const ar = tri(kit, 0.6, 0.6, kit.mat(C.red, { emissive: C.red, emissiveIntensity: 0.4 })); ar.rotation.x = -Math.PI / 2; ar.position.set(0.4, 0.42, 2.8); if (num(part, 'speed', 3) < 0) { ar.rotation.z = Math.PI; } g.add(ar); return g; },
  colliders: (part) => [box(2, 0.4, 8, [0, 0, 0], { conveyor: [0, num(part, 'speed', 3)] })],
};

export const MECHS = [inkRiver, stampPress, scissorSnipper, gluePad, lanternCheckpoint, pushPin, inkStep, cardBox, sealDoor, confettiCannon, inkGeyser, rulerConveyor];

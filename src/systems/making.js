// W7-05 Wand of Making + Trap Kit. Build-in-play placement engine and the placeable piece / gadget part defs.
// Owned by the satchel system (systems/satchel.js -> S.making = createMaking(ctx, S)); the two tools are gear defined in
// franchises/_base/w7_satchel.js (gear_making_wand, gear_making_trap_kit) and call S.making.use(player) on attack.
//
// Wand of Making: 8 build pieces (PIECES) that spend Bricks from the Satchel. Trap Kit: 6 gadgets (GADGETS) that spend
// crafted gadget stock (satchel items 'trap_<id>'). While either tool is the active hand item:
//   * a translucent ghost of the selected piece floats in front of the player, rotated to the facing (90 deg steps) and
//     snapped to a 0.5 m grid; green = buildable, red = blocked / no support / too few bricks (reason shown on the HUD bar)
//   * aim cycles the piece, attack builds, crouch + attack dismantles your nearest own piece (full refund)
// Anchors: 'ground' pieces sit on the highest surface under the ghost (stack blocks!), 'level' pieces (plank bridge) sit
//   flush with your feet so they reach out over gaps, 'step' pieces (platform) float one step (1 m) above your feet.
// Placed pieces are ordinary runtime entities (ctx.spawn of make_<id> / make_trap_<id>): real colliders, removed on restart.
// At most MAX_PLACED pieces live at once (the oldest crumbles). The Camp Torch also sets your checkpoint.
// Gadgets: spring pad (bounces you and foes), snare (holds a foe 3.5 s, 3 uses), decoy (foes chase it instead of you,
//   15 s), spike mat (pokes foes that walk on it; you are safe), bubble wall (solid for 14 s), boom berry (arms after 1 s,
//   bursts when a foe comes close). The decoy wraps ctx.targetProvider while one is live and restores it afterwards.
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { box, ramp, stairs } from '../collision/shapes.js';
import { MASK } from '../core/constants.js';

export const MAX_PLACED = 48;
const BRICK = 0xd9663a, BRICK_D = 0xa8452a, MORTAR = 0xf2e2c4, WOOD = 0xc48a52, WOOD_D = 0x8a5a2e, MAGIC = 0x8ff2ff;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const sfx = (ctx, n, pos, o) => { try { ctx.audio?.play(n, { pos, ...(o || {}) }); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const foe = (e) => !!(e && e.isEnemy && !e.dead && !e.dying && !e.isPal && !e.friendly && e.alive !== false && !e.tamed);

// ------------------------------------------------------------------ meshes
function brickFace(kit, g, w, h, d, rows) {
  const rh = h / rows, mm = kit.mat(MORTAR);
  for (let r = 1; r < rows; r++) { const m = kit.box(w + 0.02, 0.035, d + 0.02, mm); m.position.y = r * rh - 0.017; m.castShadow = false; g.add(m); }
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0.25 : 0;
    for (let x = -w / 2 + 0.5 + off; x < w / 2 - 0.05; x += 0.5) for (const sz of [-1, 1]) { const v = kit.box(0.035, rh - 0.04, 0.02, mm); v.position.set(x, r * rh + 0.02, sz * (d / 2 + 0.005)); v.castShadow = false; g.add(v); }
  }
}
function brickBlock(kit, w, h, d, rows = 2) {
  const g = kit.group();
  g.add(kit.roundedBox(w, h, d, 0.05, BRICK));
  brickFace(kit, g, w, h, d, rows);
  return g;
}
function plankDeck(kit, w, d, n) {
  const g = kit.group();
  for (let i = 0; i < n; i++) { const p = kit.roundedBox(w, 0.16, d / n - 0.05, 0.03, i % 2 ? WOOD : 0xd29a5e); p.position.set(0, 0.06, -d / 2 + (i + 0.5) * (d / n)); g.add(p); }
  for (const sx of [-1, 1]) { const b = kit.box(0.12, 0.12, d, WOOD_D); b.position.set(sx * (w / 2 - 0.1), 0, 0); g.add(b); }
  return g;
}
function sparkleBits(kit, g, y) { const s = kit.sphere(0.06, kit.glow(MAGIC)); s.position.set(0, y, 0); s.name = 'mkSpark'; s.castShadow = false; g.add(s); return s; }

export const PIECES = [
  { id: 'block', label: 'Brick Block', cost: 1, size: [1, 1, 1], anchor: 'ground', desc: 'A 1 m brick cube. Stack them!',
    mesh: (kit) => brickBlock(kit, 1, 1, 1, 2), cols: () => [box(1, 1, 1)] },
  { id: 'ramp', label: 'Ramp', cost: 2, size: [2, 1, 2], anchor: 'ground', desc: 'Slope rising away from you',
    mesh: (kit) => { const g = kit.group(); g.add(kit.wedge(2, 1, 2, BRICK)); for (let i = 1; i < 4; i++) { const s = kit.box(2.02, 0.04, 0.06, MORTAR); s.position.set(0, i * 0.25 - 0.02, -1 + i * 0.5); s.rotation.x = -Math.atan2(1, 2); s.castShadow = false; g.add(s); } return g; },
    cols: () => [ramp(2, 1, 2)] },
  { id: 'plank', label: 'Plank Bridge', cost: 2, size: [1.6, 0.25, 4], anchor: 'level', desc: 'Reaches 4 m out over gaps, flush with your feet',
    mesh: (kit) => { const g = plankDeck(kit, 1.6, 4, 8); for (const sx of [-1, 1]) { for (const z of [-1.8, 0, 1.8]) { const p = kit.cyl(0.05, 0.05, 0.7, WOOD_D, 8); p.position.set(sx * 0.72, 0.2, z); g.add(p); } const r = kit.cyl(0.03, 0.03, 3.7, 0xe8d6a8, 6); r.rotation.x = Math.PI / 2; r.position.set(sx * 0.72, 0.82, -1.85); g.add(r); } return g; },
    cols: () => [box(1.6, 0.25, 4), ...[-.72,.72].flatMap(x=>[-1.8,0,1.8].map(z=>box(.1,.7,.1,[x,.2,z])))] },
  { id: 'stairs', label: 'Stairs', cost: 3, size: [2, 2, 2], anchor: 'ground', desc: 'Four steps up 2 m, rising away from you',
    mesh: (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const s = brickBlock(kit, 2, 0.5 * (i + 1), 0.5, i + 1); s.position.z = -0.75 + i * 0.5; g.add(s); } return g; },
    cols: () => stairs(2, 2, 2, 4) },
  { id: 'bounce', label: 'Bounce Pad', cost: 3, size: [1.6, 0.4, 1.6], anchor: 'ground', desc: 'Springy pad: big bounce',
    mesh: (kit) => { const g = kit.group(); const b = kit.cyl(0.8, 0.85, 0.18, 0x4a4f63, 20); g.add(b); const top = kit.group(); top.name = 'mkPad'; top.position.y = 0.18; const coil = kit.torus(0.45, 0.06, 0xb8c0cc); coil.rotation.x = Math.PI / 2; coil.position.y = -0.4; top.add(coil); const d = kit.cyl(0.74, 0.74, 0.14, 0xff4fa0, 20); d.position.y = 0.06; top.add(d); const r = kit.torus(0.62, 0.04, kit.glow(0xffe27a)); r.rotation.x = Math.PI / 2; r.position.y = 0.16; top.add(r); g.add(top); return g; },
    cols: () => [box(1.6, 0.4, 1.6, [0, 0, 0], { bouncy: 22 })] },
  { id: 'platform', label: 'Step Platform', cost: 2, size: [2, 0.4, 2], anchor: 'step', desc: 'Floats one step (1 m) above your feet: build your way up',
    mesh: (kit) => { const g = brickBlock(kit, 2, 0.4, 2, 1); const t = kit.box(2.04, 0.06, 2.04, kit.mat(0x7ad94f)); t.position.y = 0.36; g.add(t); const gem = kit.sphere(0.12, kit.glow(MAGIC)); gem.position.set(0, -0.22, 0); g.add(gem); return g; },
    cols: () => [box(2, 0.4, 2)] },
  { id: 'wall', label: 'Brick Wall', cost: 3, size: [3, 2, 0.5], anchor: 'ground', desc: 'Blocks foes and shots',
    mesh: (kit) => { const g = brickBlock(kit, 3, 2, 0.5, 4); for (let i = 0; i < 3; i++) { const c = kit.box(0.6, 0.25, 0.56, BRICK_D); c.position.set(-1 + i, 2, 0); g.add(c); } return g; },
    cols: () => [box(3, 2, 0.5), ...[-1, 0, 1].map((x) => box(0.6, 0.25, 0.56, [x, 2, 0]))] },
  { id: 'torch', label: 'Camp Torch', cost: 1, size: [0.5, 2, 0.5], anchor: 'ground', desc: 'Lights a cosy checkpoint where it stands',
    mesh: (kit) => { const g = kit.group(); const b = kit.cyl(0.3, 0.36, 0.2, 0x8d96a3, 10); g.add(b); const p = kit.cyl(0.07, 0.09, 1.5, WOOD_D, 8); p.position.y = 0.2; g.add(p); const cup = kit.cyl(0.22, 0.12, 0.25, BRICK_D, 10); cup.position.y = 1.65; g.add(cup); const fl = kit.group(); fl.name = 'mkFlame'; fl.position.y = 1.9; const f1 = kit.cone(0.17, 0.42, kit.glow(0xffa23a), 8); fl.add(f1); const f2 = kit.cone(0.09, 0.28, kit.glow(0xfff2a0), 8); f2.position.y = 0.02; fl.add(f2); g.add(fl); return g; },
    cols: () => [box(0.4, 1.8, 0.4)] },
];

export const GADGETS = [
  { id: 'spring', label: 'Spring Trap', size: [1.4, 0.35, 1.4], desc: 'Bounces you high and flings foes into the air', color: 0xff4fa0,
    mesh: (kit) => { const g = kit.group(); g.add(kit.cyl(0.7, 0.72, 0.12, 0x3a3f52, 16)); const top = kit.group(); top.name = 'mkPad'; top.position.y = 0.12; const c = kit.torus(0.38, 0.05, 0xd8dee8); c.rotation.x = Math.PI / 2; c.position.y = -0.36; top.add(c); const p = kit.cyl(0.62, 0.62, 0.1, 0xff4fa0, 16); p.position.y = 0.06; top.add(p); const st = kit.star ? kit.star(0.22, 0.06, kit.glow(0xffe27a)) : kit.sphere(0.1, kit.glow(0xffe27a)); st.rotation.x = -Math.PI / 2; st.position.y = 0.17; top.add(st); g.add(top); return g; },
    cols: () => [box(1.4, 0.35, 1.4, [0, 0, 0], { bouncy: 24 })] },
  { id: 'snare', label: 'Rope Snare', size: [1.4, 0.3, 1.4], desc: 'Ties up the next 3 foes that step in (3.5 s each)', color: 0xe8d6a8,
    mesh: (kit) => { const g = kit.group(); const r = kit.torus(0.55, 0.05, 0xe8d6a8); r.rotation.x = Math.PI / 2; r.name = 'mkLoop'; g.add(r); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const peg = kit.cone(0.06, 0.3, WOOD_D, 6); peg.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68); g.add(peg); } const knot = kit.sphere(0.09, 0xc8b080); knot.position.set(0.55, 0, 0); g.add(knot); return g; },
    cols: () => [] },
  { id: 'decoy', label: 'Decoy Toy', size: [0.8, 1.2, 0.8], desc: 'A wind-up toy: foes chase it instead of you for 15 s', color: 0xffd23f,
    mesh: (kit) => { const g = kit.group(); const body = kit.group(); body.name = 'mkBody'; const b = kit.blob(0.36, 0xffd23f, undefined, 1, 1.15, 1); body.add(b); const e = kit.eyes ? kit.eyes(0.1, 0.13) : null; if (e) { e.position.set(0, 0.5, 0.3); body.add(e); } const n = kit.cone(0.08, 0.16, 0xff7a3a, 8); n.rotation.x = Math.PI / 2; n.position.set(0, 0.4, 0.38); body.add(n); const key = kit.group(); key.name = 'mkKey'; key.position.set(0, 0.45, -0.38); const sh = kit.cyl(0.03, 0.03, 0.2, 0xb8c0cc, 6); sh.rotation.x = Math.PI / 2; key.add(sh); for (const sx of [-1, 1]) { const w = kit.torus(0.09, 0.025, 0xb8c0cc); w.position.set(sx * 0.1, -0.1, -0.12); w.rotation.y = Math.PI / 2; key.add(w); } body.add(key); g.add(body); const base = kit.cyl(0.3, 0.34, 0.08, 0xff4fa0, 14); g.add(base); return g; },
    cols: () => [] },
  { id: 'spikes', label: 'Spike Mat', size: [1.6, 0.3, 1.6], desc: 'Pokes foes that walk over it (you are safe: soft toy spikes)', color: 0x9aa3b5,
    mesh: (kit) => { const g = kit.group(); g.add(kit.roundedBox(1.6, 0.08, 1.6, 0.03, 0x5a4a8a)); for (let x = -0.6; x <= 0.61; x += 0.4) for (let z = -0.6; z <= 0.61; z += 0.4) { const s = kit.cone(0.1, 0.26, 0xd8dee8, 6); s.position.set(x, 0.08, z); g.add(s); } return g; },
    cols: () => [] },
  { id: 'bubble', label: 'Bubble Wall', size: [3, 2.4, 0.4], desc: 'A wobbly solid bubble barrier that pops after 14 s', color: 0x8fe6ff,
    mesh: (kit) => { const g = kit.group(); const w = kit.blob(1.5, kit.mat(0x9fe8ff, { transparent: true, opacity: 0.42, emissive: 0x2a6a8a }), undefined, 1, 0.8, 0.16); w.name = 'mkBubble'; g.add(w); for (let i = 0; i < 3; i++) { const s = kit.sphere(0.1, kit.glow(0xffffff, { opacity: 0.8 })); s.position.set(-0.8 + i * 0.7, 1.4 + (i % 2) * 0.4, 0.22); g.add(s); } return g; },
    cols: () => [box(3, 2.4, 0.4)] },
  { id: 'boom', label: 'Boom Berry', size: [0.7, 0.7, 0.7], desc: 'Arms after 1 s, then bursts when a foe gets close', color: 0xff5a3a,
    mesh: (kit) => { const g = kit.group(); const b = kit.sphere(0.3, 0xff5a3a); b.name = 'mkBerry'; g.add(b); for (let i = 0; i < 3; i++) { const l = kit.blob(0.1, 0x4fbf4a, undefined, 1.6, 0.3, 0.8); const a = i * 2.1; l.position.set(Math.cos(a) * 0.12, 0.58, Math.sin(a) * 0.12); l.rotation.y = a; g.add(l); } const f = kit.sphere(0.06, kit.glow(0xffe27a)); f.name = 'mkFuse'; f.position.y = 0.66; g.add(f); return g; },
    cols: () => [] },
];
export const pieceById = (id) => PIECES.find((p) => p.id === id) || null;
export const gadgetById = (id) => GADGETS.find((p) => p.id === id) || null;

// ------------------------------------------------------------------ entities
class MadePiece extends Entity {
  constructor(part, ctx, spec, kind) {
    super(part, ctx);
    this.spec = spec; this.kind = kind; this.t = Math.random() * 3; this.isMadePiece = true;
    this.made = !!part.spawned; this.popT = this.made ? 0 : 1; if (this.made) this.visScale.setScalar(0.05);
    this.pad = this.object3D.getObjectByName('mkPad'); this.padY = this.pad ? this.pad.position.y : 0; this.flame = this.object3D.getObjectByName('mkFlame'); this.padT = 0;
  }
  onPlayerContact(player, c) { if (this.pad && c?.kind === 'ground' && this.padT <= 0) { this.padT = 0.3; sfx(this.ctx, 'spring', this.pos.clone(), { pitch: 1.1 }); fx(this.ctx, 'ring', this.pos.clone().setY(this.pos.y + 0.4), { size: 1.2 }); } }
  popStep(dt) {
    if (this.popT >= 1) return;
    this.popT = Math.min(1, this.popT + dt / 0.38);
    const k = this.popT, e = k >= 1 ? 1 : 1 + Math.sin(k * Math.PI * 2.5) * (1 - k) * 0.35 - (1 - k) * (1 - k) * 0.9;
    this.visScale.set(Math.max(0.05, e), Math.max(0.05, 0.4 + 0.6 * e), Math.max(0.05, e));
  }
  update(dt, ctx) {
    this.t += dt; this.popStep(dt);
    if (this.padT > 0) { this.padT -= dt; if (this.pad) this.pad.position.y = this.padY - Math.sin((this.padT / 0.3) * Math.PI) * 0.12; }
    if (this.flame) { const s = 1 + Math.sin(this.t * 13) * 0.1 + Math.sin(this.t * 7.3) * 0.06; this.flame.scale.set(s, 1 + (s - 1) * 2, s); if (Math.random() < dt * 2) fx(ctx, 'ember', this.pos.clone().setY(this.pos.y + 2.1), { count: 1 }); }
    this.tick?.(dt, ctx);
  }
}
class TorchPiece extends MadePiece {
  constructor(part, ctx, spec) {
    super(part, ctx, spec, 'build');
    if (this.made) { try { const p = this.pos.clone(); p.x += Math.sin(this.yaw) * -1.2; p.z += Math.cos(this.yaw) * -1.2; ctx.game?.setCheckpoint?.(p, this.yaw + Math.PI); } catch (e) {} }
    this._lit = false;
  }
  tick() {
    const p = this.ctx.player; if (this._lit || !p || this.made) return;
    if (p.pos.distanceToSquared(this.pos) < 4) { this._lit = true; try { this.ctx.game?.setCheckpoint?.(this.pos.clone().setY(this.pos.y + 0.1), p.yaw); } catch (e) {} sfx(this.ctx, 'checkpoint', this.pos); }
  }
}
// gadgets
class Gadget extends MadePiece {
  constructor(part, ctx, spec) { super(part, ctx, spec, 'trap'); this.life = Infinity; this.scanT = 0; }
  near(r) { return this.ctx.world?.entitiesInRadius?.(_v.copy(this.pos).setY(this.pos.y + 0.4), r, foe) || []; }
  pop(kind = 'poof', snd = 'pop') {
    if (this._popped) return; this._popped = true;
    const c = this.pos.clone().setY(this.pos.y + 0.5);
    fx(this.ctx, kind, c, { count: 14 }); fx(this.ctx, 'sparkle', c, { count: 8, color: this.spec.color });
    sfx(this.ctx, snd, c);
    this.destroy();
  }
  tick(dt, ctx) {
    if (this.life !== Infinity) { this.life -= dt; if (this.life <= 2.5) this.visScale.x = this.visScale.z = 1 + Math.sin(this.t * 30) * 0.05; if (this.life <= 0) { this.pop(); return; } }
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.1; this.scan?.(ctx); }
    this.anim?.(dt, ctx);
  }
}
class SpringTrap extends Gadget {
  scan(ctx) {
    for (const e of this.near(1.1)) {
      if (!e.body?.vel || e.pos.y < this.pos.y - 0.3 || e.pos.y > this.pos.y + 1.2 || e.heavy || e.isBoss) continue;
      e.body.vel.y = 17; if (e.body.grounded !== undefined) e.body.grounded = false;
      e.pos.y += 0.1; this.padT = 0.3; sfx(ctx, 'spring', this.pos.clone(), { pitch: 0.9 });
      fx(ctx, 'ring', this.pos.clone().setY(this.pos.y + 0.4), { size: 1.4 });
    }
  }
}
class Snare extends Gadget {
  constructor(part, ctx, spec) { super(part, ctx, spec); this.uses = 3; this.loop = this.object3D.getObjectByName('mkLoop'); this.snapT = 0; }
  scan(ctx) {
    for (const e of this.near(0.95)) {
      if (e._mkSnareT > ctx.time || e.isBoss || Math.abs(e.pos.y - this.pos.y) > 1) continue;
      e._mkSnareT = ctx.time + 5;
      if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 3.5); else if (e.body?.vel) e.body.vel.set(0, 0, 0);
      if (e.body?.vel) e.body.vel.set(0, e.body.vel.y, 0);
      try { e.showAlert?.(); e.poke?.(0.5); } catch (err) {}
      this.snapT = 0.4; this.uses--;
      sfx(ctx, 'clang', this.pos, { pitch: 1.6 }); sfx(ctx, 'whoosh', this.pos, { pitch: 1.4, volume: 0.6 });
      fx(ctx, 'dust', e.pos.clone(), { count: 8 }); fx(ctx, 'star', e.pos.clone().setY(e.pos.y + 1.2), { count: 5 });
      toast(ctx, 'Snared!');
      if (this.uses <= 0) { this.life = 0.6; }
      break;
    }
  }
  anim(dt) { if (this.loop) { if (this.snapT > 0) { this.snapT -= dt; this.loop.scale.setScalar(0.55 + (1 - this.snapT / 0.4) * 0.45); } else this.loop.rotation.z = Math.sin(this.t * 2) * 0.05; } }
}
// decoy: one shared targetProvider wrapper per ctx while any decoy lives
const decoys = new WeakMap();
function decoyHub(ctx) {
  let h = decoys.get(ctx); if (h) return h;
  h = { set: new Set(), prev: null, fn: null };
  h.fn = (e) => {
    let best = null, bd = 12 * 12;
    for (const d of h.set) { if (d.alive === false || d._popped) continue; const dd = d.pos.distanceToSquared(e.pos); if (dd < bd) { bd = dd; best = d; } }
    if (best) return best;
    return h.prev ? h.prev(e) : ctx.player;
  };
  decoys.set(ctx, h); return h;
}
class Decoy extends Gadget {
  constructor(part, ctx, spec) {
    super(part, ctx, spec); this.life = 15; this.isDecoy = true; this.dead = false;
    this.body3 = this.object3D.getObjectByName('mkBody'); this.key = this.object3D.getObjectByName('mkKey'); this.squeak = 0.5;
    const h = decoyHub(ctx); h.set.add(this);
    if (ctx.targetProvider !== h.fn) { h.prev = ctx.targetProvider; ctx.targetProvider = h.fn; }
  }
  scan(ctx) {
    const n = this.near(1.4).length;
    if (n) { this.life -= 0.1 * n * 1.5; this.hitT = 0.15; if (Math.random() < 0.3) fx(ctx, 'confetti', this.pos.clone().setY(this.pos.y + 0.8), { count: 3 }); }
  }
  anim(dt, ctx) {
    if (this.body3) { this.body3.rotation.z = Math.sin(this.t * 14) * 0.18; this.body3.position.y = Math.abs(Math.sin(this.t * 7)) * 0.12; }
    if (this.key) this.key.rotation.z += dt * 8;
    if ((this.squeak -= dt) <= 0) { this.squeak = 1.1 + Math.random() * 0.6; sfx(ctx, 'bounce', this.pos, { pitch: 1.8 + Math.random() * 0.3, volume: 0.45 }); }
    if (this.hitT > 0) { this.hitT -= dt; this.visScale.y = 0.85; } else if (this.popT >= 1) this.visScale.y = 1;
  }
  dispose() {
    const h = decoys.get(this.ctx); if (!h) return;
    h.set.delete(this); this.dead = true;
    if (!h.set.size && this.ctx.targetProvider === h.fn) { this.ctx.targetProvider = h.prev || null; h.prev = null; }
  }
}
class SpikeMat extends Gadget {
  constructor(part, ctx, spec) { super(part, ctx, spec); this.cd = new WeakMap(); }
  scan(ctx) {
    for (const e of this.near(1.3)) {
      if (Math.abs(e.pos.y - this.pos.y) > 0.6) continue;
      const l = _w.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -this.yaw);
      if (Math.abs(l.x) > 0.9 || Math.abs(l.z) > 0.9) continue;
      if ((this.cd.get(e) ?? -9) > ctx.time) continue; this.cd.set(e, ctx.time + 0.7);
      try { e.onHit?.({ kind: 'pierce', damage: 1, from: ctx.player, owner: ctx.player, dir: new THREE.Vector3(0, 1, 0), pos: e.pos.clone(), knock: 4 }, ctx); } catch (err) { console.error(err); }
      sfx(ctx, 'slash', e.pos, { pitch: 1.4 }); fx(ctx, 'star', e.pos.clone().setY(e.pos.y + 0.5), { count: 4 });
    }
  }
}
class BubbleWall extends Gadget {
  constructor(part, ctx, spec) { super(part, ctx, spec); this.life = 14; this.bub = this.object3D.getObjectByName('mkBubble'); }
  anim() { if (this.bub) { const s = Math.sin(this.t * 3); this.bub.scale.set(1 + s * 0.03, 1 - s * 0.03, 1 + Math.sin(this.t * 5) * 0.2); } }
  pop() { if (!this._popped) fx(this.ctx, 'bubble', this.pos.clone().setY(this.pos.y + 1.2), { count: 24, speed: 2 }); super.pop('splash', 'pop'); }
}
class BoomBerry extends Gadget {
  constructor(part, ctx, spec) { super(part, ctx, spec); this.arm = 1; this.fuse = -1; this.berry = this.object3D.getObjectByName('mkBerry'); this.fuseM = this.object3D.getObjectByName('mkFuse'); }
  scan(ctx) {
    if (this.arm > 0 || this.fuse >= 0) return;
    if (this.near(1.9).length) { this.fuse = 0.4; sfx(ctx, 'zap', this.pos, { pitch: 1.6 }); }
  }
  anim(dt, ctx) {
    if (this.arm > 0) { this.arm -= dt; if (this.arm <= 0) { sfx(ctx, 'switch', this.pos, { pitch: 1.5 }); fx(ctx, 'sparkle', this.pos.clone().setY(this.pos.y + 0.7), { count: 6, color: 0xffe27a }); } }
    if (this.fuseM) this.fuseM.visible = this.arm <= 0 && (this.fuse >= 0 ? Math.sin(this.t * 50) > 0 : Math.sin(this.t * 6) > -0.2);
    if (this.berry) { const k = this.fuse >= 0 ? 1 + (0.4 - this.fuse) * 0.8 : 1 + Math.sin(this.t * 3) * 0.03; this.berry.scale.setScalar(k); }
    if (this.fuse >= 0) {
      this.fuse -= dt;
      if (this.fuse < 0 && !this._popped) {
        this._popped = true;
        const c = this.pos.clone().setY(this.pos.y + 0.4);
        try { ctx.combat?.explode?.(c, 3.2, { kind: 'explosion', damage: 3, owner: ctx.player, from: ctx.player }); } catch (e) { console.error(e); }
        fx(ctx, 'confetti', c, { count: 12 });
        this.destroy();
      }
    }
  }
}
const GADGET_CLASS = { spring: SpringTrap, snare: Snare, decoy: Decoy, spikes: SpikeMat, bubble: BubbleWall, boom: BoomBerry };

// ------------------------------------------------------------------ part defs
export const pieceDefs = PIECES.map((p) => ({
  id: 'make_' + p.id, category: 'land', label: 'Made ' + p.label, tier: 0, tags: ['making', 'wand', 'build', 'brick', p.id],
  description: `${p.desc}. Wand of Making piece (${p.cost} brick${p.cost > 1 ? 's' : ''}); also placeable in the editor`,
  size: p.size, scaleMode: 'none', props: {},
  buildMesh: (part, kit) => p.mesh(kit),
  colliders: () => p.cols(),
  create: (part, ctx) => (p.id === 'torch' ? new TorchPiece(part, ctx, p) : new MadePiece(part, ctx, p, 'build')),
}));
export const gadgetDefs = GADGETS.map((g) => ({
  id: 'make_trap_' + g.id, category: 'contraptions', label: g.label, tier: g.id === 'boom' || g.id === 'decoy' ? 1 : 0, tags: ['trap', 'trap kit', 'gadget', 'making', g.id],
  description: g.desc + '. Trap Kit gadget (craft at a Satchel Bench)',
  size: g.size, scaleMode: 'none', props: {},
  buildMesh: (part, kit) => g.mesh(kit),
  colliders: () => g.cols(),
  create: (part, ctx) => new GADGET_CLASS[g.id](part, ctx, g),
}));

// ------------------------------------------------------------------ placement engine
export function createMaking(ctx, S) {
  const placed = [];
  let mode = null, ghost = null, ghostKey = '', flashT = 0, toastT = -9, pulse = 0;
  const sel = { build: 0, trap: 0 };
  const ghosts = new Map();
  const okMat = new THREE.MeshBasicMaterial({ color: 0x6dff9a, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  const badMat = new THREE.MeshBasicMaterial({ color: 0xff5a6a, transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false });
  const T = { ok: false, reason: '', pos: new THREE.Vector3(), yaw: 0, spec: null, kind: null, cost: 0, haveCost: false };
  const list = () => (mode === 'trap' ? GADGETS : PIECES);
  const cur = () => { const l = list(); const i = sel[mode] % l.length; return l[i]; };
  const stockOf = (g) => S.count('trap_' + g.id);

  function ghostFor(spec, kind) {
    const key = kind + ':' + spec.id; let g = ghosts.get(key);
    if (!g) {
      g = new THREE.Group(); g.name = 'makingGhost';
      let m = null; try { m = spec.mesh(ctx.kit); } catch (e) { m = null; }
      if (m) { m.traverse((o) => { if (o.isMesh) { o.material = okMat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; o.raycast = () => {}; } }); g.add(m); }
      const [w, , d] = spec.size;
      const outline = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, d + 0.12), okMat); outline.rotation.x = -Math.PI / 2; outline.position.y = 0.03; outline.renderOrder = 3; outline.raycast = () => {}; g.add(outline);
      ghosts.set(key, g);
    }
    return g;
  }
  function showGhost(on) {
    if (!on) { if (ghost) ghost.visible = false; return; }
    const spec = T.spec, key = T.kind + ':' + spec.id;
    if (ghostKey !== key) { if (ghost) { ghost.visible = false; ghost.parent?.remove(ghost); } ghost = ghostFor(spec, T.kind); ghostKey = key; }
    if (!ghost.parent) (ctx.root || ctx.scene)?.add(ghost);
    ghost.visible = true;
    ghost.position.copy(T.pos); ghost.rotation.y = T.yaw;
    const m = T.ok ? okMat : badMat;
    ghost.traverse((o) => { if (o.isMesh && o.material !== m) o.material = m; });
  }
  function blocked(spec, x, y, z, yaw, anchor) {
    const [w, d] = [spec.size[0], spec.size[2]], long = Math.max(w, d), short = Math.min(w, d);
    const n = Math.max(1, Math.ceil(long / short)), r = short * 0.45;
    // a plank may dig into the ledge it reaches out from: only the walkway space above it has to be clear
    const y0 = anchor === 'level' ? y + spec.size[1] + 0.03 : y + 0.08, h = anchor === 'level' ? 1.2 : Math.max(0.1, spec.size[1] - 0.16);
    const ax = w >= d ? Math.cos(yaw) : Math.sin(yaw), az = w >= d ? -Math.sin(yaw) : Math.cos(yaw);
    for (let i = 0; i < n; i++) {
      const o = n === 1 ? 0 : (-long / 2 + short / 2 + (i * (long - short)) / (n - 1));
      _v.set(x + ax * o, y0, z + az * o);
      const hits = ctx.world?.overlapCylinder?.(_v, r, h, MASK.SOLID) || [];
      for (const c of hits) if (c.enabled !== false && c.flags?.solid && !c.flags.sensor && !c.flags.water && c.owner !== ctx.player) return true;
      const p = ctx.player;
      if (p && Math.hypot(p.pos.x - _v.x, p.pos.z - _v.z) < r + (p.radius ?? 0.4) - 0.05 && p.pos.y < y0 + h - 0.1 && p.pos.y + (p.height ?? 1.6) > y0 + 0.02 && anchor !== 'level') return 'player';
    }
    return false;
  }
  function compute() {
    const p = ctx.player; const spec = cur(); T.spec = spec; T.kind = mode;
    const [, h, d] = spec.size;
    const yaw = p.yaw ?? 0, q = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    const fx_ = Math.sin(yaw), fz = Math.cos(yaw);
    const depth = Math.abs(Math.cos(q - yaw)) > 0.5 ? d : spec.size[0];
    const reach = spec.anchor === 'level' ? depth / 2 + 0.15 : (p.radius ?? 0.4) + 0.3 + depth / 2;
    const x = Math.round((p.pos.x + fx_ * reach) * 2) / 2, z = Math.round((p.pos.z + fz * reach) * 2) / 2;
    let y = p.pos.y, reason = '';
    const feet = p.grounded ? p.pos.y : (T.feet ?? p.pos.y); if (p.grounded) T.feet = p.pos.y;
    const anchor = mode === 'trap' ? 'ground' : spec.anchor;
    if (anchor === 'ground') {
      const g = ctx.world?.groundAt?.(x, z, p.pos.y + 1.3, 7);
      if (!g) reason = 'Nothing to build on'; else y = g.y;
    } else if (anchor === 'level') y = feet - h;
    else y = feet + 1 - h;
    T.pos.set(x, y, z); T.yaw = q;
    if (!reason) { const b = blocked(spec, x, y, z, q, anchor); if (b) reason = b === 'player' ? 'Too close: step back' : 'Blocked'; }
    if (mode === 'build') { T.cost = spec.cost; T.haveCost = S.count('brick') >= spec.cost; if (!reason && !T.haveCost) reason = `Need ${spec.cost} brick${spec.cost > 1 ? 's' : ''} (craft at a bench)`; }
    else { T.cost = 1; T.haveCost = stockOf(spec) > 0; if (!reason && !T.haveCost) reason = `No ${spec.label}s: craft some at a bench`; }
    T.ok = !reason; T.reason = reason;
  }
  function track(e, spec, kind) {
    placed.push({ e, spec, kind });
    while (placed.length > MAX_PLACED) { const old = placed.shift(); crumble(old.e); }
  }
  function crumble(e) { if (!e || e.alive === false) return; fx(ctx, 'debris', e.pos.clone().setY(e.pos.y + 0.5), { count: 8, color: BRICK }); fx(ctx, 'poof', e.pos.clone().setY(e.pos.y + 0.5), { count: 8 }); try { ctx.despawn(e); } catch (err) {} }
  function say(t) { if ((ctx.time ?? 0) - toastT > 1.2) { toastT = ctx.time ?? 0; toast(ctx, t); } }

  const M = {
    get mode() { return mode; }, get target() { return T; }, placed,
    cycle(dir = 1) {
      if (!mode) return; const l = list();
      sel[mode] = (sel[mode] + dir + l.length) % l.length;
      // the trap kit skips gadgets you have none of (unless you have none at all)
      if (mode === 'trap' && GADGETS.some((g) => stockOf(g) > 0)) { let k = 0; while (stockOf(cur()) <= 0 && k++ < l.length) sel.trap = (sel.trap + dir + l.length) % l.length; }
      pulse = 1; sfx(ctx, 'ui', ctx.player?.pos, { pitch: 1.4, volume: 0.6 });
    },
    use(player) {
      const p = player || ctx.player; if (!p || !mode) return false;
      if (ctx.input?.crouch?.held) return M.dismantle(p);
      compute();
      if (!T.ok) { sfx(ctx, 'empty', p.pos); say(T.reason); flashT = 0.5; return false; }
      const spec = T.spec, kind = T.kind;
      if (kind === 'build') { if (!S.spend({ brick: spec.cost })) return false; }
      else if (!S.spend({ ['trap_' + spec.id]: 1 })) return false;
      let e = null;
      try { e = ctx.spawn(kind === 'build' ? 'make_' + spec.id : 'make_trap_' + spec.id, { pos: [T.pos.x, T.pos.y, T.pos.z], yawRad: T.yaw }); } catch (err) { console.error('[making]', err); }
      if (!e) { S.add(kind === 'build' ? 'brick' : 'trap_' + spec.id, kind === 'build' ? spec.cost : 1, null, true); return false; }
      e.madeBy = 'player'; track(e, spec, kind);
      const c = T.pos.clone().setY(T.pos.y + spec.size[1] * 0.5);
      fx(ctx, 'sparkle', c, { count: 14, color: MAGIC }); fx(ctx, 'dust', T.pos.clone(), { count: 8 }); fx(ctx, 'magic', c, { count: 6 });
      sfx(ctx, kind === 'build' ? 'land' : 'switch', c, { pitch: kind === 'build' ? 1.3 : 1.2 }); sfx(ctx, 'pickup', c, { pitch: 1.5, volume: 0.5 });
      try { ctx.camera?.shake?.(0.05, 80); } catch (err) {}
      try { ctx.events?.emit('madePiece', { id: spec.id, kind, entity: e }); ctx.objectives?.report?.('build', { tag: spec.id, n: 1 }); } catch (err) {}
      if (spec.id === 'torch') say('Camp Torch lit: checkpoint set!');
      return true;
    },
    dismantle(p) {
      let best = null, bd = 3.4 * 3.4;
      const fx_ = Math.sin(p.yaw ?? 0), fz = Math.cos(p.yaw ?? 0);
      for (const r of placed) {
        const e = r.e; if (!e || e.alive === false) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dd = dx * dx + dz * dz;
        if (dd > bd || dx * fx_ + dz * fz < -0.5 || Math.abs(e.pos.y - p.pos.y) > 3) continue;
        bd = dd; best = r;
      }
      if (!best) { sfx(ctx, 'empty', p.pos); say('Nothing of yours to take apart here'); return false; }
      placed.splice(placed.indexOf(best), 1);
      if (best.kind === 'build') S.add('brick', best.spec.cost, null, true); else S.add('trap_' + best.spec.id, 1, null, true);
      crumble(best.e); sfx(ctx, 'crumble', best.e.pos, { pitch: 1.3 });
      say(`Took apart: ${best.spec.label} (refunded)`);
      return true;
    },
    update() {
      const id = ctx.equipment?.active;
      mode = id === 'making_wand' ? 'build' : id === 'making_trap_kit' ? 'trap' : null;
      for (let i = placed.length - 1; i >= 0; i--) if (placed[i].e.alive === false) placed.splice(i, 1);
      const p = ctx.player;
      if (!mode || !p || p.dead || p.mounted || ctx.paused) { showGhost(false); return; }
      if (ctx.input?.aim?.pressed) M.cycle(1);
      if (ctx.input?.spellCycle) M.cycle(ctx.input.spellCycle > 0 ? 1 : -1);
      compute(); showGhost(true);
    },
    frame(dt) {
      if (flashT > 0) flashT -= dt; if (pulse > 0) pulse = Math.max(0, pulse - dt * 3);
      if (ghost?.visible) { const k = 0.32 + Math.sin((ctx.time ?? 0) * 6) * 0.08 + flashT * 0.4; okMat.opacity = k + 0.08; badMat.opacity = k; ghost.scale.setScalar(1 + pulse * 0.08); }
    },
    hud() {
      if (!mode) return null;
      const l = list();
      return {
        mode, sel: sel[mode] % l.length, ok: T.ok, reason: T.reason, flash: flashT > 0,
        items: l.map((s) => ({ id: s.id, label: s.label, cost: mode === 'build' ? s.cost : stockOf(s), ok: mode === 'build' ? S.count('brick') >= s.cost : stockOf(s) > 0 })),
        bricks: S.count('brick'), placed: placed.length,
      };
    },
    dispose() {
      for (const g of ghosts.values()) { g.parent?.remove(g); g.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); }); }
      ghosts.clear(); ghost = null; okMat.dispose(); badMat.dispose();
    },
  };
  ctx.rewind?.add({ name: 'making', roots: [placed, sel], get: () => [mode, flashT, toastT, pulse], set: (v) => { [mode, flashT, toastT, pulse] = v; } }); // checkpoint rewind (play/rewind.js)
  return M;
}

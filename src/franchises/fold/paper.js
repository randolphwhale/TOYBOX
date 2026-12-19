// fold SIGNATURE MECHANIC "Fold & Unfold" + paper physics. PaperMech = a Mech made of paper: fire burns it to ash (spreads to
// neighbouring paper, optional respawn), water makes it soggy (darker, drips, can't fold, slows), it is struck by melee /
// pound / head bonks / player projectiles (shared target scan) and, optionally, by pressing E next to it.
// FoldPart = a PaperMech that folds between two shapes (A <-> B) when struck or when its channel changes. A struck part with a
// channel FLIPS the channel, so every part on that channel folds together (puzzles!). Parts:
//   fold_fold_bridge (wall <-> bridge), fold_stair_slide (stairs <-> icy slide), fold_screen_gate (folding screen open/closed),
//   fold_boat_crane (paper boat <-> crane that flies up: a lift), fold_accordion_lift, fold_popup_tree, fold_fan_bridge (sensu),
//   fold_fortune_bumper (cootie catcher bouncer), fold_crease_switch (sends signals), fold_slit_wall (Fold Flat to pass),
//   fold_popup_book (pages turn around you), fold_pinwheel_fan (updraft: catch the wind, more lift when flat).
import * as THREE from 'three';
import { box, cyl, surface, stairs, ramp, oneWay, sensor } from '../../collision/shapes.js';
import { Mech, num, bool, str, liveSet } from '../../parts/mech_util.js';
import { registerTarget, unregisterTarget, tickHitScan } from '../../systems/breakables.js';
import { npcHub } from '../../systems/npc.js';
import { C, CHAN_HEX, washi, sheet, tri, facet, pyramid, crease, crane, boat, pinwheel, lantern, inkRim, flameTuft, at, named, G, M } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export const toast = (ctx, s) => { try { ctx.game?.toast?.(s); } catch (e) {} };
export const sig = (ctx, ch) => { try { return !!ctx.signals?.get(ch); } catch (e) { return false; } };
export const setSig = (ctx, ch, on) => { try { ctx.signals?.set(ch, on); } catch (e) {} };
export const CH0 = { type: 'channel', label: 'Channel (empty = hit only)', default: '' };
export const CH = { type: 'channel', label: 'Channel', default: 'A' };
const ease = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;
const FIRE_KINDS = new Set(['fire']), WATER_KINDS = new Set(['water', 'ice']);
// is the hero folded flat right now (Fold Flat spell / Paper Crane costume trick)?
export const isFlat = (ctx) => !!(ctx?._foldFlat && ctx._foldFlat.t > 0);
// world flags for one play session
export const foldState = (ctx) => (ctx._foldS ||= { hinted: new Set() });
export const hintOnce = (ctx, key, text) => { const s = foldState(ctx); if (s.hinted.has(key)) return; s.hinted.add(key); toast(ctx, text); };

// common props for every paper part
export const PAPER_PROPS = {
  fireproof: { type: 'bool', label: 'Fireproof (waxed paper)', default: false },
  respawn: { type: 'number', label: 'Regrow after burning (s, 0 = never)', default: 10, min: 0, max: 60, step: 1 },
};
export const FOLD_PROPS = {
  channel: CH0,
  folded: { type: 'bool', label: 'Start folded (shape B)', default: false },
  invert: { type: 'bool', label: 'Invert channel', default: false },
  autoBack: { type: 'number', label: 'Fold back after (s, 0 = stay)', default: 0, min: 0, max: 30, step: 0.5 },
  pressE: { type: 'bool', label: 'E key folds it', default: true },
  ...PAPER_PROPS,
};

// ============================================================ PaperMech
export class PaperMech extends Mech {
  constructor(part, ctx, o = {}) {
    super(part, ctx);
    this.flammable = !bool(part, 'fireproof', o.fireproof ?? false); this.material = 'wood'; this.elemH = o.elemH ?? 1;
    this.burnT = 0; this.ashT = 0; this.soggyT = 0; this.burnt = false; this.fxT = 0; this.hitCd = 0; this._origMats = null;
    const s = this.def?.size || [2, 1, 2]; this._hx = (o.hx ?? s[0] / 2); this._hz = (o.hz ?? s[2] / 2); this._h = o.h ?? s[1];
    this.burnTime = o.burnTime ?? 2.2; this.interactLabel = o.label || null;
    if (o.target !== false) { try { registerTarget(ctx, this); } catch (e) {} }
    liveSet(ctx, 'fold_paper').add(this);
  }
  // ---- shared projectile scan interface (systems/breakables.js)
  hx() { const r = Math.max(this._hx * this.scale.x, this._hz * this.scale.z); return r; }
  hz() { return this.hx(); }
  top() { return this.pos.y + this._h * this.scale.y; }
  solid() { return !this.burnt && this.alive !== false; }
  accepts() { return !this.burnt; }
  get soggy() { return this.soggyT > 0; }
  onHit(hit, ctx = this.ctx) {
    if (this.burnt || !hit) return;
    const el = hit.element ?? hit.kind;
    if (FIRE_KINDS.has(el)) { this.ignite(); return; }
    if (WATER_KINDS.has(el)) { this.soak(); return; }
    if (hit.kind === 'explosion' && this.flammable && Math.random() < 0.5) this.ignite();
    if (this.hitCd > 0) return; this.hitCd = 0.35;
    this.struck?.(hit, ctx);
  }
  onElement(el, info, ctx) { if (this.burnt) return; if (el === 'fire') this.ignite(); else if (el === 'water' || el === 'ice') this.soak(); }
  ignite() {
    if (this.burnt || this.burnT > 0) return;
    if (!this.flammable) { this.burst('smoke', this.world(0, this._h * 0.6, 0), { count: 4 }); return; }
    if (this.soggy) { this.soggyT = Math.max(0, this.soggyT - 4); this.burst('smoke', this.world(0, this._h * 0.6, 0), { count: 8, color: 0xeef6ff }); this.sfx('fire', { pitch: 1.8, volume: 0.4 }); if (this.soggyT <= 0) this.setSoggyLook(false); return; }
    this.burnT = this.burnTime; this.sfx('fire'); hintOnce(this.ctx, 'burn', 'Paper burns! Douse it with water, or watch it turn to ash...');
    this.onIgnite?.();
  }
  soak() {
    if (this.burnT > 0) { this.burnT = 0; this.burst('smoke', this.world(0, this._h * 0.6, 0), { count: 10, color: 0xdde6ee }); this.sfx('fire', { pitch: 2, volume: 0.4 }); }
    const was = this.soggy; this.soggyT = 9; if (!was) { this.setSoggyLook(true); this.burst('splash', this.world(0, this._h * 0.6, 0), { count: 10 }); hintOnce(this.ctx, 'soggy', 'Soggy paper is heavy and limp: it won\'t fold until it dries.'); }
    this.onSoak?.();
  }
  setSoggyLook(on) {
    const kit = this.ctx.kit; if (!kit) return;
    if (on && !this._origMats) {
      this._origMats = [];
      this.object3D.traverse((o) => { if (o.isMesh && o.material && o.material.color) { this._origMats.push([o, o.material]); const c = o.material.map ? new THREE.Color(0xb0a080) : o.material.color.clone(); c.multiplyScalar(0.62); c.b = Math.min(1, c.b + 0.08); o.material = kit.mat(c.getHex()); } });
      this.visScale.set(1.02, 0.94, 1.02);
    } else if (!on && this._origMats) { for (const [o, m] of this._origMats) o.material = m; this._origMats = null; this.visScale.set(1, 1, 1); }
  }
  burnOut() {
    this.burnt = true; this.burnT = 0; this.object3D.visible = false; this.setCollidersEnabled(false);
    const c = this.world(0, this._h * 0.5, 0);
    this.burst('smoke', c, { count: 16, color: 0x3a3436 }); this.burst('debris', c, { count: 10, color: C.ash }); this.sfx('break', { pitch: 1.4 });
    this.ashT = num(this.part, 'respawn', 10); this._colState = null; this.onBurnt?.();
  }
  restore() { this.burnt = false; this.object3D.visible = true; this.setCollidersEnabled(true); this.applyCols?.(true); this.burst('sparkle', this.world(0, this._h * 0.5, 0), { count: 14, color: C.paper }); this.sfx('pop', { pitch: 1.3 }); this.onRestore?.(); }
  // call first thing from step()
  paperStep(dt, ctx) {
    if (this.hitCd > 0) this.hitCd -= dt;
    try { tickHitScan(ctx, dt); } catch (e) {}
    if (this.burnt) { if (this.ashT > 0 && (this.ashT -= dt) <= 0) this.restore(); return; }
    if (this.burnT > 0) {
      this.burnT -= dt; this.fxT -= dt;
      if (this.fxT <= 0) { this.fxT = 0.12; _v.set((Math.random() - 0.5) * this._hx * 1.6, this._h * (0.3 + Math.random() * 0.7), (Math.random() - 0.5) * this._hz * 1.6); this.burst('fire', this.world(_v.x, _v.y, _v.z), { count: 3, size: 1 }); }
      // spread to neighbouring paper halfway through
      if (!this._spread && this.burnT < this.burnTime * 0.5) { this._spread = true; try { ctx.elements?.area?.(this.world(0, this._h * 0.5, 0), Math.max(this._hx, this._hz) + 1.6, 'fire', { from: this }); } catch (e) {} }
      // scorch the hero standing in the flames
      const p = this.player; if (p && !p.dead && p.pos.distanceTo(this.world(0, 0, 0)) < Math.max(this._hx, this._hz) * 0.9 + 0.5 && Math.abs(p.pos.y - this.pos.y - this._h * 0.5) < this._h * 0.7 + 1) { try { p.hurt?.(1, { from: this.pos.clone(), knockback: 6 }); } catch (e) {} }
      if (this.burnT <= 0) { this._spread = false; this.burnOut(); }
    } else if (this.soggyT > 0) {
      this.soggyT -= dt; this.fxT -= dt;
      if (this.fxT <= 0) { this.fxT = 0.35; this.burst('splash', this.world((Math.random() - 0.5) * this._hx, this._h * 0.3, (Math.random() - 0.5) * this._hz), { count: 1, color: 0x9fd0ff, size: 0.5 }); }
      if (this.soggyT <= 0) { this.setSoggyLook(false); this.burst('sparkle', this.world(0, this._h * 0.6, 0), { count: 6, color: C.paper }); }
    }
  }
  // E-press interaction through the shared npc hub (prompt bubble shows label)
  linkE(ctx, dt, label) {
    if (!bool(this.part, 'pressE', true)) return;
    try { const h = npcHub(ctx); if (h !== this._hub) { this._hub?.remove?.(this); h.add(this); this._hub = h; } h.tick(dt); this.bubble = h.near === this && !h.panel ? label : ''; } catch (e) {}
  }
  interact() { this.hitCd = 0; this.onHit({ kind: 'blunt', damage: 1, from: this.ctx.player, e: true }); }
  canInteract() { return !this.burnt; }
  dispose() { try { unregisterTarget(this.ctx, this); } catch (e) {} try { this._hub?.remove?.(this); } catch (e) {} liveSet(this.ctx, 'fold_paper').delete(this); }
}

// ============================================================ FoldPart (two shapes)
export class FoldPart extends PaperMech {
  constructor(part, ctx, o = {}) {
    super(part, ctx, o);
    this.A = o.A || []; this.B = o.B || []; this.speed = o.speed ?? 2.6; this.local = bool(part, 'folded', false);
    this.k = this.wantFolded() ? 1 : 0; this.autoT = 0; this._colState = null; this.isFold = true;
    liveSet(ctx, 'fold_folds').add(this);
    this.applyCols(true);
  }
  get ch() { return str(this.part, 'channel', ''); }
  wantFolded() { const ch = this.ch; if (ch) return sig(this.ctx, ch) !== bool(this.part, 'invert', false); return this.local; }
  // flip (struck / E / Unfold spell)
  flip(force) {
    if (this.burnt) return false;
    if (this.soggy && !force) { this.sfx('splash', { pitch: 0.6, volume: 0.5 }); this.poke?.(); hintOnce(this.ctx, 'soggyfold', 'Too soggy to fold! Wait for it to dry (or dry it with a little fire...)'); return false; }
    const ch = this.ch;
    if (ch) setSig(this.ctx, ch, !sig(this.ctx, ch)); else this.local = !this.local;
    this.autoT = num(this.part, 'autoBack', this.autoDefault ?? 0);
    this.sfx('whoosh', { pitch: 1.5 + Math.random() * 0.2, volume: 0.6 }); this.burst('sparkle', this.world(0, this._h * 0.5, 0), { count: 6, color: C.paper });
    hintOnce(this.ctx, 'fold', 'FOLD! Paper parts flip between two shapes when you hit them (or by signal).');
    return true;
  }
  struck() { this.flip(); }
  applyCols(force) {
    const on = this.k >= 0.5 ? 'B' : 'A'; const key = this.burnt ? 'X' : on;
    if (!force && key === this._colState) return; this._colState = key;
    for (const i of this.A) this.setColEnabled(i, !this.burnt && on === 'A');
    for (const i of this.B) this.setColEnabled(i, !this.burnt && on === 'B');
  }
  step(dt, ctx) {
    this.paperStep(dt, ctx);
    if (this.burnt) return;
    if (this.autoT > 0 && (this.autoT -= dt) <= 0) { if (this.ch) setSig(ctx, this.ch, !sig(ctx, this.ch)); else this.local = !this.local; }
    const tgt = this.soggy ? Math.round(this.k) : (this.wantFolded() ? 1 : 0);
    if (this.k !== tgt) { const s = this.speed * (this.soggy ? 0.3 : 1); this.k = tgt > this.k ? Math.min(tgt, this.k + s * dt) : Math.max(tgt, this.k - s * dt); }
    this.pose(ease(this.k), dt, ctx); this.applyCols();
    this.linkE(ctx, dt, this.k >= 0.5 ? (this.labelB || 'E  Unfold') : (this.labelA || 'E  Fold'));
    this.foldStep?.(dt, ctx);
  }
  pose() {}
}

// small channel-coloured crease tab so builders see which parts fold together
function tab(kit, part, x = 0, y = 0, z = 0) {
  const ch = str(part, 'channel', ''); const c = ch ? CHAN_HEX[ch] ?? 0xffffff : C.yellow;
  const g = kit.group(); const t = tri(kit, 0.36, 0.36, kit.mat(c, { emissive: c, emissiveIntensity: 0.35 })); t.rotation.z = Math.PI; t.position.y = 0.36; g.add(t); g.position.set(x, y, z); return g;
}
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 0, tags: ['paper', 'fold', ...(extra.tags || [])],
  props: extra.props || {}, buildMesh, colliders, create: (part, ctx) => new Cls(part, ctx),
});
const NUM = (label, d, min, max, step = 0.5) => ({ type: 'number', label, default: d, min, max, step });

// ============================================================ 1. Fold Bridge (wall <-> bridge)
class FoldBridge extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [0], B: [1], speed: 2.2, h: num(part, 'length', 4), hz: num(part, 'length', 4) / 2 }); this.hinge = this.object3D.getObjectByName('hinge'); this.labelA = 'E  Fold down'; this.labelB = 'E  Fold up'; }
  pose(k) { if (this.hinge) this.hinge.rotation.x = k * Math.PI / 2; }
}
export const foldBridge = mech('fold_fold_bridge', 'Fold Bridge', 'SIGNATURE: a paper wall that folds down into a bridge when hit, pressed (Action) or signalled (and back up). Put it on a ledge edge facing the gap', [3, 4, 4],
  { tags: ['bridge', 'wall', 'door', 'drawbridge', 'signal'], props: { length: NUM('Length (m)', 4, 2, 10, 0.5), width: NUM('Width (m)', 3, 1, 8, 0.5), pattern: { type: 'select', label: 'Paper', options: ['stripes', 'dots', 'waves', 'checker', 'sakura', 'kraft', 'grid'], default: 'stripes' }, ...FOLD_PROPS } },
  (part, kit) => { const L = num(part, 'length', 4), W = num(part, 'width', 3); const g = kit.group(); const h = named(kit.group(), 'hinge'); g.add(h);
    const pan = sheet(kit, W, L, 0.25, str(part, 'pattern', 'stripes')); pan.position.z = 0.125; h.add(pan);
    for (let y = 1; y < L; y += 1) { const c = crease(kit, W, true); c.position.set(0, y, 0.255); h.add(c); }
    h.add(at(inkRim(kit, W, 0.27, 0, 0.04), 0, 0, 0.125)); h.add(tab(kit, part, 0, L - 0.05, 0.27));
    const pin = kit.box(W + 0.3, 0.18, 0.18, C.gold); pin.position.set(0, -0.12, 0); g.add(pin); return g; },
  (part) => { const L = num(part, 'length', 4), W = num(part, 'width', 3); return [box(W, L, 0.25, [0, 0, 0.125]), box(W, 0.25, L, [0, -0.25, L / 2])]; }, FoldBridge);

// ============================================================ 2. Stair-Slide (stairs <-> slippery slide)
const SS = { W: 2.5, H: 2.5, D: 4, N: 5 };
class StairSlide extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [0, 1, 2, 3, 4], B: [5], speed: 2 }); this.st = this.object3D.getObjectByName('steps'); this.sl = this.object3D.getObjectByName('slide'); this.labelA = 'E  Fold to slide'; this.labelB = 'E  Fold to stairs'; }
  pose(k) { if (this.st) { this.st.scale.y = Math.max(0.02, 1 - k); this.st.visible = k < 0.98; } if (this.sl) { this.sl.scale.y = Math.max(0.02, k); this.sl.visible = k > 0.02; } }
}
export const stairSlide = mech('fold_stair_slide', 'Stair-Slide', 'SIGNATURE: folded paper staircase that flattens into a slippery slide (and back) when hit, pressed or signalled', [SS.W, SS.H, SS.D],
  { tags: ['stairs', 'slide', 'ramp', 'slope'], props: { ...FOLD_PROPS } },
  (part, kit) => { const { W, H, D, N } = SS; const g = kit.group(); const st = named(kit.group(), 'steps'); g.add(st);
    for (let i = 0; i < N; i++) { const s = sheet(kit, W, (H * (i + 1)) / N, D / N, i % 2 ? 'kraft' : C.cream); s.position.z = -D / 2 + (D / N) * (i + 0.5); st.add(s); const c = crease(kit, W, true, C.red); c.position.set(0, (H * (i + 1)) / N, -D / 2 + (D / N) * i + 0.03); st.add(c); }
    const sl = named(kit.group(), 'slide'); g.add(sl); const len = Math.hypot(D, H); const ang = Math.atan2(H, D);
    const slab = kit.mesh(G('ssSlab', () => { const geo = new THREE.BoxGeometry(W, 0.18, len); geo.translate(0, -0.09, len / 2); return geo; }), M(kit, 'waves')); slab.rotation.x = -ang; slab.position.set(0, 0, -D / 2); sl.add(slab);
    for (const sx of [-1, 1]) { const t = kit.mesh(G('ssSide', () => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -D / 2, 0, 0, D / 2, 0, H, D / 2], 3)); geo.computeVertexNormals(); return geo; }), kit.mat(C.yellow, { side: THREE.DoubleSide })); t.position.x = sx * W / 2; sl.add(t); }
    g.add(tab(kit, part, W / 2 - 0.3, H, D / 2 - 0.2)); return g; },
  () => { const { W, H, D, N } = SS; return [...stairs(W, H, D, N), ramp(W, H, D, [0, 0, 0], { ice: true })]; }, StairSlide);

// ============================================================ 3. Folding Screen Gate (byobu)
const SG = { W: 4, H: 3 };
class ScreenGate extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [0], B: [1, 2], speed: 1.8 }); this.panels = []; for (let i = 0; i < 4; i++) this.panels.push(this.object3D.getObjectByName('p' + i)); this.labelA = 'E  Open'; this.labelB = 'E  Close'; }
  pose(k) { const { W } = SG; this.panels.forEach((p, i) => { if (!p) return; const side = i < 2 ? -1 : 1; const cx = -W / 2 + (i + 0.5) * (W / 4); const ox = side * (W / 2 - 0.3) + (i % 2 ? 0.12 : -0.12) * side; p.position.x = lerp(cx, ox, k); p.rotation.y = (i % 2 ? 0.22 : -0.22) * (1 - k) + (i % 2 ? 1.35 : -1.35) * k; }); }
}
export const screenGate = mech('fold_screen_gate', 'Folding Screen Gate', 'SIGNATURE: a four-panel painted paper screen that concertinas open (and shut) when hit, pressed or signalled', [SG.W, SG.H, 0.6],
  { tags: ['gate', 'door', 'wall', 'screen'], props: { ...FOLD_PROPS } },
  (part, kit) => { const { W, H } = SG; const g = kit.group(); const pats = ['sakura', 'waves', 'sakura', 'waves'];
    for (let i = 0; i < 4; i++) { const p = named(kit.group(), 'p' + i); p.position.x = -W / 2 + (i + 0.5) * (W / 4); const fr = sheet(kit, W / 4 - 0.04, H, 0.12, C.ink, 0.02); p.add(fr); const pn = sheet(kit, W / 4 - 0.2, H - 0.3, 0.14, pats[i]); pn.position.y = 0.15; p.add(pn); g.add(p); }
    g.add(tab(kit, part, 0, H, 0)); return g; },
  () => { const { W, H } = SG; return [box(W, H, 0.14), box(0.6, H, 0.7, [-W / 2 + 0.3, 0, 0]), box(0.6, H, 0.7, [W / 2 - 0.3, 0, 0])]; }, ScreenGate);

// ============================================================ 4. Boat-Crane Lift (boat <-> crane that flies up)
class BoatCrane extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [], B: [], speed: 0.45, h: 1 }); this.bt = this.object3D.getObjectByName('boat'); this.cr = this.object3D.getObjectByName('crane'); this.rise = num(part, 'rise', 5); this.labelA = 'E  Fold into crane'; this.labelB = 'E  Fold into boat'; }
  get autoDefault() { return 6; }
  pose(k) {
    this.setPose(_w.set(this.home.x, this.home.y + this.rise * k + Math.sin(this.t * 2) * 0.05 * k, this.home.z), this.yaw0);
    if (this.bt) { this.bt.scale.setScalar(Math.max(0.01, 1 - Math.min(1, k * 3))); this.bt.visible = k < 0.33; }
    if (this.cr) { const s = Math.min(1, Math.max(0.01, k * 3)); this.cr.scale.setScalar(s); this.cr.visible = k > 0.01; for (const n of ['wingL', 'wingR']) { const w = this.cr.getObjectByName(n); if (w) w.rotation.z = (n === 'wingL' ? 1 : -1) * Math.sin(this.t * 6) * 0.5 * (k < 1 ? 1 : 0.4); } }
  }
}
export const boatCrane = mech('fold_boat_crane', 'Boat-Crane Lift', 'SIGNATURE: a paper boat platform; hit it (or E / signal) and it refolds into a crane that flies you up, then folds back into a boat', [2.4, 1, 1.6],
  { tags: ['lift', 'elevator', 'platform', 'crane', 'boat', 'moving'], tier: 1, props: { rise: NUM('Rise (m)', 5, 1, 16, 0.5), ...FOLD_PROPS, autoBack: NUM('Fold back after (s, 0 = stay)', 6, 0, 30, 0.5) } },
  (part, kit) => { const g = kit.group(); const top = sheet(kit, 2.4, 0.3, 1.6, 'kraft'); top.position.y = 0.0; g.add(top);
    const b = named(kit.group(), 'boat'); b.position.y = 0.3; const bt = boat(kit, C.paper, 0.9); bt.scale.set(0.9, 0.7, 0.9); b.add(bt); g.add(b);
    const cr = named(kit.group(), 'crane'); cr.position.y = 0.3; cr.add(crane(kit, C.red, 1.8, 'dots')); cr.visible = false; g.add(cr); g.userData.refs = { boat: b, crane: cr }; g.add(tab(kit, part, 1.1, 0.3, 0.7)); return g; },
  () => [box(2.4, 0.3, 1.6)], BoatCrane);

// ============================================================ 5. Accordion Lift
class AccordionLift extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [], B: [], speed: 1.2, h: 0.6 }); this.zig = this.object3D.getObjectByName('zig'); this.H = num(part, 'height', 4); this.labelA = 'E  Stretch'; this.labelB = 'E  Squash'; }
  pose(k) { const d = this.H * k; this.setPose(_w.set(this.home.x, this.home.y + d, this.home.z), this.yaw0); if (this.zig) { this.zig.visible = d > 0.05; this.zig.position.y = -d; this.zig.scale.y = Math.max(0.01, d); } }
}
export const accordionLift = mech('fold_accordion_lift', 'Accordion Lift', 'SIGNATURE: a squashed concertina of paper that springs up into a tall column (and squashes back) when hit, pressed or signalled', [2, 0.6, 2],
  { tags: ['lift', 'elevator', 'platform', 'spring', 'moving'], props: { height: NUM('Stretch height (m)', 4, 1, 14, 0.5), ...FOLD_PROPS } },
  (part, kit) => { const g = kit.group(); g.add(sheet(kit, 2, 0.6, 2, 'checker')); g.add(at(inkRim(kit, 2, 2, 0.6), 0, 0, 0)); g.add(tab(kit, part, 0.8, 0.6, 0.8));
    const zig = named(kit.group(), 'zig'); g.add(zig); const n = 8; for (let i = 0; i < n; i++) { const s = kit.box(1.7 - (i % 2) * 0.25, 1 / n, 1.7 - (i % 2) * 0.25, i % 2 ? C.red : C.paper); s.position.y = i / n; zig.add(s); } zig.visible = false; return g; },
  () => [box(2, 0.6, 2)], AccordionLift);

// ============================================================ 6. Pop-Up Tree
class PopupTree extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [], B: [1, 2], speed: 2.2, h: 4 }); this.tree = this.object3D.getObjectByName('tree'); this.labelA = 'E  Pop up'; this.labelB = 'E  Fold flat'; }
  pose(k) { if (this.tree) this.tree.rotation.x = -(1 - k) * (Math.PI / 2 - 0.06); }
}
export const popupTree = mech('fold_popup_tree', 'Pop-Up Tree', 'SIGNATURE: a flat paper card on the ground; hit it and a pine tree pops up whose top is a platform (hit again to fold it flat)', [3, 4.2, 3],
  { tags: ['tree', 'platform', 'popup', 'nature'], props: { ...FOLD_PROPS, folded: { type: 'bool', label: 'Start popped up', default: true } } },
  (part, kit) => { const g = kit.group(); g.add(sheet(kit, 3, 0.15, 3, 'grid')); g.add(tab(kit, part, 1.3, 0.15, 1.3));
    // editor pose matches play: upright when it starts popped up (default), lying flat otherwise
    const t = named(kit.group(), 'tree'); t.position.set(0, 0.15, -0.4); if (part?.props?.folded === false) t.rotation.x = -(Math.PI / 2 - 0.06); g.add(t); const tr = kit.cyl(0.25, 0.3, 3, C.kraftDark, 6); t.add(tr);
    [[1.6, 1.2, 1.0], [1.3, 1.1, 1.8], [1.0, 1.0, 2.6]].forEach(([r, h, y], i) => { const p = pyramid(kit, r, h, i % 2 ? 'checker' : C.green, 6); p.position.y = y; t.add(p); });
    const pad = sheet(kit, 2.6, 0.18, 2.6, C.green); pad.position.y = 3.6; t.add(pad); const star = facet(kit, 0.2, C.gold, 1, 1.2, 0.4); star.position.y = 3.78; t.add(star); return g; },
  () => [box(3, 0.15, 3), cyl(0.3, 3.6, [0, 0.15, -0.4]), oneWay(2.6, 0.18, 2.6, [0, 3.6, -0.4])], PopupTree);
// (collider 0 = flat card, always on)

// ============================================================ 7. Folding Fan Bridge (sensu)
const FB = { R: 4, N: 9 };
class FanBridge extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [0], B: [1], speed: 1.6, h: 0.3 }); this.blades = []; for (let i = 0; i < FB.N; i++) this.blades.push(this.object3D.getObjectByName('b' + i)); this.labelA = 'E  Open fan'; this.labelB = 'E  Close fan'; }
  pose(k) { this.blades.forEach((b, i) => { if (b) b.rotation.y = ((i / (FB.N - 1)) - 0.5) * 2.4 * k; }); }
}
export const fanBridge = mech('fold_fan_bridge', 'Fan Bridge', 'SIGNATURE: a giant folding fan lying flat; struck or signalled it snaps open into a wide half-moon platform', [6, 0.4, 4],
  { tags: ['bridge', 'platform', 'fan'], props: { ...FOLD_PROPS } },
  (part, kit) => { const { R, N } = FB; const g = kit.group(); const pivot = kit.cyl(0.3, 0.3, 0.35, C.ink, 10); g.add(pivot);
    for (let i = 0; i < N; i++) { const b = named(kit.group(), 'b' + i); b.position.y = 0.05 + i * 0.012; const bl = kit.mesh(G('fanBlade', () => { const geo = new THREE.BoxGeometry(1, 0.08, R); geo.translate(0, 0.04, R / 2); const p = geo.attributes.position; for (let j = 0; j < p.count; j++) { const z = p.getZ(j); p.setX(j, p.getX(j) * (0.25 + (z / R) * 0.95)); } geo.computeVertexNormals(); return geo; }), M(kit, i % 2 ? 'sakura' : C.cream)); b.add(bl); const rib = kit.box(0.05, 0.1, R, C.wood); rib.position.z = R / 2; rib.geometry.translate(0, 0, 0); b.add(rib); g.add(b); }
    g.add(tab(kit, part, 0, 0.3, 0.2)); return g; },
  () => { const { R } = FB; return [box(0.6, 0.2, R, [0, 0, R / 2]), box(R * 1.7, 0.2, R * 0.9, [0, 0, R * 0.5])]; }, FanBridge);

// ============================================================ 8. Fortune-Teller Bumper (cootie catcher)
// Cross-sections of each hinged square pyramid shrink linearly from base
// to tip. Intersect a vertical line with those sections in the hinge frame.
// Keep a fixed broad-phase envelope, so changing angle requires no rebuild.
function fortunePetals() {
  const side = 0.7 / Math.SQRT2, h = 1.2;
  const state = { sin: 0, cos: 1 };
  const top = (u, v) => {
    const { sin, cos } = state;
    const span = side * 0.6 * cos, tip = h * sin;
    let y = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = (sx * u - sz * v) / Math.SQRT2;
      const z = (sx * u + sz * v) / Math.SQRT2 - 0.35;
      let t = Math.min(1 - Math.abs(x) / (side * 0.9), (z + span) / (tip + span));
      if (tip < span) t = Math.min(t, (span - z) / (span - tip));
      if (t >= 0 && z <= span + t * (tip - span) + 1e-7)
        y = Math.max(y, (h * t - z * sin) / cos);
    }
    return y / h;
  };
  return { ...surface(2, h, 2, top, [0, 0, 0], {}, () => 0), hinge: state };
}
class FortuneBumper extends FoldPart {
  constructor(part, ctx) { super(part, ctx, { A: [], B: [], speed: 5, h: 1.2 }); this.pet = []; for (let i = 0; i < 4; i++) this.pet.push(this.object3D.getObjectByName('pt' + i)); this.pose(ease(this.k)); this.labelA = 'E  Snap'; this.labelB = 'E  Snap'; }
  wantFolded() { if (this.ch) return super.wantFolded(); const per = num(this.part, 'period', 2.4); return ((this.t + (this.local ? per / 2 : 0)) % per) < per * 0.5; }
  pose(k) {
    const angle = 0.05 + k * 0.45;
    const hinge = this.colliderDescs[1]?.hinge;
    if (hinge) { hinge.sin = Math.sin(angle); hinge.cos = Math.cos(angle); }
    for (const p of this.pet) if (p) { p.rotation.order = 'YXZ'; p.rotation.x = angle; }
  }
  onContact(player, c) { if (this.burnt || this.soggy) return; if ((c?.kind === 'ground' || c?.kind === 'stomp') && this.k > 0.6) { try { player.bounce?.(num(this.part, 'power', 17)); } catch (e) {} this.sfx('bounce', { pitch: 1.2 }); this.burst('confetti', this.world(0, 1.3, 0), { count: 10 }); } }
}
export const fortuneBumper = mech('fold_fortune_bumper', 'Fortune-Teller Bumper', 'SIGNATURE: a giant paper fortune-teller that opens and closes; land on it while OPEN to be flung high (hit to change its rhythm)', [2, 1.4, 2],
  { tags: ['bouncer', 'spring', 'trampoline', 'jump'], props: { period: NUM('Open/close cycle (s)', 2.4, 0.8, 8, 0.2), power: NUM('Bounce power', 17, 8, 30, 1), ...FOLD_PROPS } },
  (part, kit) => { const g = kit.group(); const cols = [C.red, C.blue, C.yellow, C.green];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const p = named(kit.group(), 'pt' + i); p.position.set(Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35); p.rotation.y = a; const pyr = pyramid(kit, 0.7, 1.2, cols[i], 4); pyr.rotation.y = Math.PI / 4; const pg = kit.group(pyr); pg.scale.set(0.9, 1, 0.6); p.add(pg); g.add(p); }
    const base = kit.cyl(0.95, 1.0, 0.2, C.paper, 8); g.add(base); return g; },
  () => [cyl(0.98, 0.2), fortunePetals()], FortuneBumper);

// ============================================================ 9. Crease Switch (sends signals)
class CreaseSwitch extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { h: 1 }); this.flap = this.object3D.getObjectByName('flap'); this.on = false; this.ang = 0; this.tt = 0; }
  get mode() { return str(this.part, 'mode', 'toggle', ['toggle', 'plate', 'timer']); }
  struck() { const ch = str(this.part, 'channel', 'A'); if (this.mode === 'toggle') { this.on = !this.on; setSig(this.ctx, ch, this.on); } else if (this.mode === 'timer') { this.on = true; this.tt = num(this.part, 'time', 5); setSig(this.ctx, ch, true); } this.sfx('switch', { pitch: this.on ? 1.3 : 0.9 }); this.burst('sparkle', this.world(0, 0.8, 0), { count: 6, color: CHAN_HEX[ch] ?? 0xffffff }); }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.burnt) return; const ch = str(this.part, 'channel', 'A');
    if (this.mode === 'plate') { const st = this.standing({ x: 0, z: 0, hx: 0.8, hz: 0.8, top: 0.25 }); if (st !== this.on) { this.on = st; setSig(ctx, ch, st); this.sfx('switch', { pitch: st ? 1.2 : 0.8 }); } }
    else if (this.mode === 'timer' && this.on && (this.tt -= dt) <= 0) { this.on = false; setSig(ctx, ch, false); this.sfx('switch', { pitch: 0.7 }); }
    else if (this.mode === 'toggle') this.on = sig(ctx, ch);
    this.ang += ((this.on ? 1.35 : 0) - this.ang) * Math.min(1, dt * 12); if (this.flap) this.flap.rotation.x = this.ang;
    if (this.mode !== 'plate') this.linkE(ctx, dt, this.on ? 'E  Unfold tab' : 'E  Fold tab');
  }
}
export const creaseSwitch = mech('fold_crease_switch', 'Crease Switch', 'A paper tab you fold down (hit, E or step on in plate mode) to send a signal to Fold parts on its channel', [1.6, 1, 1.6],
  { tags: ['switch', 'button', 'lever', 'signal', 'plate'], props: { channel: CH, mode: { type: 'select', label: 'Mode', options: ['toggle', 'plate', 'timer'], default: 'toggle' }, time: NUM('Timer (s)', 5, 1, 30, 0.5), pressE: { type: 'bool', label: 'E key folds it', default: true }, ...PAPER_PROPS } },
  (part, kit) => { const ch = str(part, 'channel', 'A'); const c = CHAN_HEX[ch] ?? 0xffffff; const g = kit.group(); g.add(sheet(kit, 1.6, 0.2, 1.6, 'kraft')); g.add(at(inkRim(kit, 1.6, 1.6, 0.2), 0, 0, 0));
    const f = named(kit.group(), 'flap'); f.position.set(0, 0.2, -0.1); g.add(f); const t = tri(kit, 1.0, 0.9, kit.mat(c, { emissive: c, emissiveIntensity: 0.3 })); f.add(t); const b = tri(kit, 1.0, 0.9, C.paper); b.position.z = -0.01; f.add(b); g.userData.refs = { flap: f }; return g; },
  () => [box(1.6, 0.2, 1.6)], CreaseSwitch);

// ============================================================ 10. Paper Slit Wall
class SlitWall extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { h: 3, hz: 0.25 }); this.slit = this.object3D.getObjectByName('slit'); this.open = false; }
  struck() { this.sfx('clang', { pitch: 1.6, volume: 0.4 }); hintOnce(this.ctx, 'slit', 'Too narrow to squeeze through... cast FOLD FLAT to slip through the slit!'); }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.burnt) return; const p = this.player; const l = this.playerLocal();
    const near = p && l && Math.abs(l.x) < 1.2 && Math.abs(l.z) < 1.6 && l.y > -0.5 && l.y < 2.5;
    if (near && !isFlat(ctx)) hintOnce(ctx, 'slit', 'Too narrow to squeeze through... cast FOLD FLAT to slip through the slit!');
    const want = !!(near && isFlat(ctx)); if (want !== this.open) { this.open = want; this.setColEnabled(0, !want); if (want) this.sfx('whoosh', { pitch: 1.8, volume: 0.5 }); }
    if (this.slit) this.slit.scale.x = 1 + (this.open ? 1.5 : 0) + Math.sin(this.t * 4) * 0.1;
  }
  applyCols() { this.setColEnabled(0, !this.open); }
}
export const slitWall = mech('fold_slit_wall', 'Slit Wall', 'Ink-painted paper wall with a hair-thin slit: only a hero folded flat (Fold Flat spell) can slip through. Burns!', [4, 3, 0.5],
  { tags: ['wall', 'door', 'secret', 'flat'], props: { ...PAPER_PROPS } },
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const w = sheet(kit, 1.96, 3, 0.4, sx < 0 ? 'ruled' : 'grid'); w.position.x = sx * 1.02; g.add(w); }
    const sl = named(kit.box(0.06, 2.4, 0.42, kit.mat(C.yellow, { emissive: C.yellow, emissiveIntensity: 0.9 })), 'slit'); sl.position.y = 0.3; sl.castShadow = false; g.add(sl);
    const top = sheet(kit, 4.1, 0.25, 0.5, C.ink); top.position.y = 3; g.add(top); for (const y of [0.6, 1.4, 2.2]) { const a = kit.box(0.5, 0.06, 0.02, C.ink); a.position.set(-1.6, y, 0.21); a.rotation.z = 0.4; g.add(a); } return g; },
  () => [box(4, 3.25, 0.4)], SlitWall);

// ============================================================ 11. Pop-Up Book (pages turn around you)
const PB = { PW: 4, PD: 5 };
class PopupBook extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { h: 0.6, hx: PB.PW, hz: PB.PD / 2, target: true }); const o = this.object3D; this.page = o.getObjectByName('page'); this.popL = o.getObjectByName('popL'); this.popR = o.getObjectByName('popR'); this.side = 1; this.ang = 0; this.pk = 1; this.turnT = num(part, 'period', 6); this.turning = false; this._p = null; }
  struck() { if (!this.turning) this.turnT = 0; }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.burnt) return;
    const ch = str(this.part, 'channel', '');
    if (ch) { const want = sig(ctx, ch) ? -1 : 1; if (want !== this.side && !this.turning) { this.turning = true; this.from = this.side; this.side = want; } }
    else if (!this.turning && (this.turnT -= dt) <= 0) { this.turning = true; this.from = this.side; this.side = -this.side; this.turnT = num(this.part, 'period', 6); }
    const tgtA = this.side > 0 ? 0 : Math.PI; const pTgt = this.turning ? 0 : 1;
    this.pk += (pTgt - this.pk) * Math.min(1, dt * 6); if (this.turning && this.pk < 0.08) this.pk = 0;
    if (this.turning && this.pk === 0) { const d = tgtA - this.ang; const s = Math.sign(d) * Math.min(Math.abs(d), dt * 2.2); this.ang += s; if (Math.abs(tgtA - this.ang) < 1e-3) { this.ang = tgtA; this.turning = false; this.sfx('whoosh', { pitch: 0.7 }); this.burst('sparkle', this.world(this.side * PB.PW / 2, 1, 0), { count: 8, color: C.paper }); } else if (!this._ws) { this._ws = true; this.sfx('whoosh', { pitch: 0.5 }); } }
    else this._ws = false;
    if (this.page) this.page.rotation.z = this.ang;
    const pR = this.side < 0 && !this.turning ? this.pk : 0, pL = this.side > 0 && !this.turning ? this.pk : 0;
    if (this.popR) { this.popR.scale.y = Math.max(0.02, pR); this.popR.visible = pR > 0.03; }
    if (this.popL) { this.popL.scale.y = Math.max(0.02, pL); this.popL.visible = pL > 0.03; }
    const st = this.turning ? 'T' : this.side > 0 ? 'R' : 'L';
    if (st !== this._p) { this._p = st; this.applyCols(); }
    this.linkE(ctx, dt, 'E  Turn page');
  }
  applyCols() { const st = this.turning ? 'T' : this.side > 0 ? 'R' : 'L'; this.setColEnabled(1, st === 'R'); this.setColEnabled(2, st === 'L'); this.setColEnabled(3, st === 'L'); this.setColEnabled(4, st === 'R'); }
}
export const popupBook = mech('fold_popup_book', 'Pop-Up Book', 'SET-PIECE: a giant open book. Its page turns from side to side (timer, hit/E or channel) and the uncovered side pops up a paper castle tower to climb', [PB.PW * 2, 3, PB.PD],
  { tags: ['book', 'popup', 'platform', 'moving', 'setpiece'], tier: 2, props: { period: NUM('Turn every (s)', 6, 2, 30, 0.5), channel: CH0, pressE: { type: 'bool', label: 'E key turns it', default: true }, ...PAPER_PROPS } },
  (part, kit) => { const { PW, PD } = PB; const g = kit.group(); const cover = sheet(kit, PW * 2 + 0.3, 0.3, PD + 0.3, C.red); g.add(cover);
    for (const sx of [-1, 1]) { const pg = sheet(kit, PW - 0.05, 0.15, PD, 'ruled'); pg.position.set(sx * PW / 2, 0.3, 0); g.add(pg); }
    const spine = kit.mesh(G('pbSpine', () => { const geo = new THREE.CylinderGeometry(0.18, 0.18, PD + 0.3, 8); geo.rotateX(Math.PI / 2); return geo; }), C.gold); spine.position.set(0, 0.3, 0); g.add(spine);
    const page = named(kit.group(), 'page'); page.position.y = 0.47; g.add(page); const leaf = sheet(kit, PW - 0.1, 0.12, PD - 0.1, 'grid'); leaf.position.x = PW / 2; page.add(leaf); const ill = facet(kit, 0.5, C.blue, 1.4, 0.15, 1); ill.position.set(PW / 2, 0.12, 0); page.add(ill);
    for (const [nm, sx, c] of [['popL', -1, 'checker'], ['popR', 1, 'scales']]) { const p = named(kit.group(), nm); p.position.set(sx * PW / 2, 0.45, 0); g.add(p); const tw = sheet(kit, 1.6, 2.2, 1.6, c); p.add(tw); const roof = pyramid(kit, 1.3, 0.9, C.ink, 4); roof.rotation.y = Math.PI / 4; roof.position.y = 2.2; p.add(roof); const flag = tri(kit, 0.5, 0.35, C.yellow); flag.rotation.z = -Math.PI / 2; flag.position.set(0, 3.4, 0); p.add(flag); const pole = kit.cyl(0.03, 0.03, 0.6, C.ink, 4); pole.position.y = 3.05; p.add(pole); }
    return g; },
  () => { const { PW, PD } = PB; return [box(PW * 2 + 0.3, 0.45, PD + 0.3), box(PW - 0.1, 0.15, PD - 0.1, [PW / 2, 0.45, 0]), box(PW - 0.1, 0.15, PD - 0.1, [-PW / 2, 0.45, 0]), box(1.6, 2.2, 1.6, [-PW / 2, 0.45, 0]), box(1.6, 2.2, 1.6, [PW / 2, 0.45, 0])]; }, PopupBook);

// ============================================================ 12. Pinwheel Fan (updraft)
class PinwheelFan extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { h: 2.4, hx: 0.5, hz: 0.5 }); this.rotor = this.object3D.getObjectByName('rotor'); this.local = true; this.spin = 0; this.colT = 0; }
  get running() { const ch = str(this.part, 'channel', ''); return !this.soggy && (ch ? sig(this.ctx, ch) !== bool(this.part, 'invert', false) : this.local); }
  struck() { if (str(this.part, 'channel', '')) { const ch = str(this.part, 'channel', ''); setSig(this.ctx, ch, !sig(this.ctx, ch)); } else this.local = !this.local; this.sfx('switch'); }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.burnt) return; const on = this.running;
    this.spin += ((on ? 14 : 0) - this.spin) * Math.min(1, dt * 2); if (this.rotor) this.rotor.rotation.z += this.spin * dt;
    if (on) {
      const H = num(this.part, 'height', 9), R = num(this.part, 'radius', 1.6), up = num(this.part, 'power', 11);
      const p = this.player; if (p && !p.dead && !p.mounted) { const dy = p.pos.y - this.pos.y; const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; if (dy > -0.5 && dy < H && dx * dx + dz * dz < R * R) { const flat = isFlat(ctx); try { p.addExternalVelocity?.(_v.set(0, (flat ? up * 1.6 : up) * (1 - dy / H * 0.5), 0)); } catch (e) {} if (flat) hintOnce(ctx, 'wind', 'Folded flat you catch the wind like a kite!'); } }
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, R + 0.5, (e) => e.isProp && e.body && !e.carriedBy) || []) { if (e.pos.y - this.pos.y < H) e.body.vel.y = Math.max(e.body.vel.y, 5); }
      if ((this.colT -= dt) <= 0) { this.colT = 0.18; this.burst('sparkle', this.world((Math.random() - 0.5) * R, Math.random() * H * 0.8 + 0.5, (Math.random() - 0.5) * R), { count: 1, color: 0xffffff, size: 0.6, speed: 2 }); }
    }
    this.linkE(ctx, dt, on ? 'E  Stop' : 'E  Spin');
  }
}
export const pinwheelFan = mech('fold_pinwheel_fan', 'Pinwheel Fan', 'A tall pinwheel blowing an updraft column: float up it (fold flat for big lift). Hit/E/channel toggles it; soggy pinwheels stop', [1.2, 2.6, 1.2],
  { tags: ['fan', 'wind', 'updraft', 'lift', 'glide'], props: { height: NUM('Updraft height', 9, 2, 25, 0.5), radius: NUM('Updraft radius', 1.6, 0.8, 4, 0.1), power: NUM('Lift', 11, 4, 24, 0.5), channel: CH0, invert: { type: 'bool', label: 'Invert channel', default: false }, pressE: { type: 'bool', label: 'E key toggles', default: true }, ...PAPER_PROPS } },
  (part, kit) => { const g = kit.group(); const base = kit.cyl(0.5, 0.6, 0.3, C.ink, 8); g.add(base); const stick = kit.cyl(0.06, 0.06, 2.0, C.wood, 6); g.add(stick); const pw = pinwheel(kit, 1.1); pw.rotation.x = -Math.PI / 2; pw.position.y = 2.15; g.add(pw); const ring = kit.sparkleRing(1.5, 0xffffff); ring.position.y = 0.35; g.add(ring); return g; },
  () => [cyl(0.5, 0.3)], PinwheelFan);

export const FOLDS = [foldBridge, stairSlide, screenGate, boatCrane, accordionLift, popupTree, fanBridge, fortuneBumper, creaseSwitch, slitWall, popupBook, pinwheelFan];

// fold Wave 4: mechanisms. Signature family "Crease, Flat and Ink" (6) + 4 more, each a different verb:
//   S fold_crease_panel   CREASE THE LAND: a slab of terrain hinged on a crease; folds 90 (wall) or 180 (onto the other side:
//                         bridges a gap there and opens a hole here). Hit / E / channel, like every FoldPart.
//   S fold_popup_spread   POP-UP SPREAD: a giant book with three spreads; each page turn pops up a different scene
//                         (staircase, arch bridge, castle keep): three layouts in one spot, cycled by hit / E / channel.
//   S fold_flat_lane      FLAT LANE: a mural wall; press E in front of it and the hero folds flat onto the paper: side-on 2D
//                         camera, movement along the wall only, ink-drawn ledges to climb. Walk off either end to pop out.
//   S fold_ink_easel      INK BRUSH: press E at the easel and a brush paints an ink bridge (line, arc or stair) to its far
//                         anchor; it dries away after its life. Limited charges (Ink Refill tops them up).
//   S fold_wetdry_sheet   WET / DRY: a paper trampoline when dry; soak it (water, mister, rain) and it sags into a walkable ramp;
//                         fire or a lantern dries it straight back.
//   S fold_fuse_wall      BURN-AWAY: a paper wall with a fuse cord on the floor; light it (fire, Matchbook, channel) and the
//                         spark runs the fuse, then the wall burns away to ash (regrows after its time).
//     fold_tape_line      hang-under tape line (monkey bars) with a walkable top
//     fold_spiral_binding a giant notebook coil: pole-climb up between floors
//     fold_dot_panel      cut-along-the-dots: run over every dot and the panel drops out (a pit, a secret, a signal)
//     fold_envelope_post  envelope launcher: E posts you along an arc to the named letterbox (fast travel)
import * as THREE from 'three';
import { box, cyl, surface, oneWay, sensor } from '../../collision/shapes.js';
import { Mech, num, bool, str, liveSet, spawnPart } from '../../parts/mech_util.js';
import { npcHub } from '../../systems/npc.js';
import { PaperMech, FoldPart, FOLD_PROPS, PAPER_PROPS, CH0, sig, setSig, hintOnce, toast } from './paper.js';
import { foldFlat } from './status.js';
import { C, CHAN_HEX, sheet, tri, crease, pencil, brush, lantern, inkRim, named, at, M, WASHI_NAMES } from './models.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const ease = (k) => k * k * (3 - 2 * k);
const NUM = (label, d, min, max, step = 0.5, tip) => ({ type: 'number', label, default: d, min, max, step, ...(tip ? { tip } : {}) });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, ...(tip ? { tip } : {}) });
const PAT = (d) => SEL('Paper', WASHI_NAMES, d, 'Washi pattern of the paper');
const mech = (id, label, description, size, extra, buildMesh, colliders, Cls) => ({
  id, category: 'contraptions', label, description, size, scaleMode: extra.scaleMode || 'none', tier: extra.tier ?? 1, tags: ['paper', 'fold', ...(extra.tags || [])],
  props: extra.props || {}, signature: !!extra.signature, emits: extra.emits, accepts: extra.accepts, buildMesh, colliders, create: (part, ctx) => new Cls(part, ctx),
  ...(extra.colliderSets ? { colliderSets: extra.colliderSets } : {}),
});
function tabMesh(kit, part, x = 0, y = 0, z = 0) { const ch = str(part, 'channel', ''); const c = ch ? CHAN_HEX[ch] ?? 0xffffff : C.yellow; const t = tri(kit, 0.4, 0.4, kit.mat(c, { emissive: c, emissiveIntensity: 0.35 })); t.rotation.z = Math.PI; t.position.set(x, y + 0.4, z); return t; }
// E-press prompt through the shared npc hub (ticks it too: idempotent per frame)
function hubLink(ent, ctx, dt, label) { try { const h = npcHub(ctx); if (h !== ent._hub) { ent._hub?.remove?.(ent); h.add(ent); ent._hub = h; } h.tick(dt); ent.bubble = label && h.near === ent && !h.panel ? label : ''; } catch (e) {} }
const player = (ctx) => { const p = ctx?.player; return p && p.pos && !p.dead ? p : null; };

// ============================================================ 1. Crease Panel (fold the land)
class CreasePanel extends FoldPart {
  constructor(part, ctx) { const D = num(part, 'depth', 4); super(part, ctx, { A: [0], B: [1], speed: 1.6, h: 0.4, hz: D }); this.hinge = this.object3D.getObjectByName('hinge'); this.ang = str(part, 'fold', 'over') === 'wall' ? Math.PI / 2 : Math.PI; this.labelA = 'E  Fold the land'; this.labelB = 'E  Unfold'; }
  pose(k) { if (this.hinge) this.hinge.rotation.x = -k * this.ang; }
}
export const creasePanel = mech('fold_crease_panel', 'Crease Panel', 'SIGNATURE: a slab of paper land hinged on a red crease. Fold it 180 degrees onto the other side (it bridges the gap there and opens a hole here) or 90 degrees into a wall. Hit it, press Action or send its channel; it carries no riders, so step off first', [4, 0.4, 4],
  { signature: true, tags: ['crease', 'fold', 'terrain', 'bridge', 'hinge', 'puzzle', 'signal'], props: { width: NUM('Width (m)', 4, 1, 16, 0.5), depth: NUM('Depth (m)', 4, 1, 16, 0.5, 'Size of the flap from the crease'), fold: SEL('Folds to', ['over', 'wall'], 'over', 'Over: 180 degrees onto the other side of the crease. Wall: stands up at 90 degrees'), pattern: PAT('grid'), ...FOLD_PROPS } },
  (part, kit) => { const W = num(part, 'width', 4), D = num(part, 'depth', 4); const g = kit.group(); const h = named(kit.group(), 'hinge'); g.add(h);
    const s = kit.tiledBox(W, 0.4, D, M(kit, str(part, 'pattern', 'grid')), { tile: 2 }); s.position.set(0, -0.2, D / 2); h.add(s); h.add(at(inkRim(kit, W, D, 0.2, 0.05), 0, 0, D / 2));
    const cr = kit.box(W + 0.1, 0.06, 0.12, C.red); cr.position.y = 0.18; g.add(cr); h.add(tabMesh(kit, part, 0, 0.2, D - 0.4)); return g; },
  (part) => { const W = num(part, 'width', 4), D = num(part, 'depth', 4); return str(part, 'fold', 'over') === 'wall' ? [box(W, 0.4, D, [0, -0.2, D / 2]), box(W, D, 0.4, [0, 0.2, -0.2])] : [box(W, 0.4, D, [0, -0.2, D / 2]), box(W, 0.4, D, [0, -0.2, -D / 2])]; }, CreasePanel);

// ============================================================ 2. Pop-Up Spread (three layouts in one book)
const SCENES = ['stairs', 'arch', 'keep'];
class PopupSpread extends PaperMech {
  constructor(part, ctx) {
    super(part, ctx, { hx: 4, hz: 3, h: 3.5 }); this.ch = str(part, 'channel', ''); this.idx = 0; this.k = [1, 0, 0]; this.lastSig = this.ch ? sig(ctx, this.ch) : false;
    this.G = SCENES.map((s) => this.object3D.getObjectByName(s)); this.page = this.object3D.getObjectByName('page'); this.turnT = 0; this.cols = { stairs: [0, 1, 2, 3], arch: [4, 5, 6], keep: [7, 8, 9, 10] }; this.apply();
  }
  apply() { SCENES.forEach((s, i) => { for (const c of this.cols[s]) this.setColEnabled(c, !this.burnt && this.idx === i && this.k[i] > 0.9); }); }
  turn() { if (this.burnt) return; if (this.soggy) { hintOnce(this.ctx, 'soggyfold', 'Too soggy to fold! Wait for it to dry.'); return; } this.idx = (this.idx + 1) % 3; this.turnT = 1; this.sfx('whoosh', { pitch: 1.3 }); this.burst('sparkle', this.world(0, 1.5, 0), { count: 10, color: C.paper }); hintOnce(this.ctx, 'spread', 'PAGE TURN! Each spread pops up a different scene.'); try { this.ctx.events?.emit?.('foldSpread', { entity: this, scene: SCENES[this.idx] }); } catch (e) {} }
  struck() { this.turn(); }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.burnt) return;
    if (this.ch) { const s = sig(ctx, this.ch); if (s !== this.lastSig) { this.lastSig = s; this.turn(); } }
    this.turnT = Math.max(0, this.turnT - dt * 1.6);
    for (let i = 0; i < 3; i++) { const tgt = i === this.idx && this.turnT < 0.5 ? 1 : 0; this.k[i] += (tgt - this.k[i]) * Math.min(1, dt * 5); const g = this.G[i]; if (g) { g.visible = this.k[i] > 0.02; g.scale.set(1, Math.max(0.02, ease(this.k[i])), 1); g.rotation.x = (1 - this.k[i]) * -0.6; } }
    if (this.page) this.page.rotation.z = Math.sin(this.turnT * Math.PI) * Math.PI * 0.95;
    this.apply(); this.linkE(ctx, dt, 'E  Turn the page');
  }
}
export const popupSpread = mech('fold_popup_spread', 'Pop-Up Spread', 'SIGNATURE: a giant book with THREE spreads. Each page turn (hit, E, or any change of its channel) folds the current scene flat and pops up the next: a staircase, an arch bridge, a castle keep. Three level layouts in one place', [8, 3.6, 6],
  { signature: true, tags: ['pop-up', 'book', 'stairs', 'bridge', 'castle', 'layout', 'puzzle'], emits: ['foldSpread'], props: { channel: CH0, ...PAPER_PROPS } },
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const pg = sheet(kit, 4, 0.25, 6, C.cream); pg.position.x = sx * 2; g.add(pg); } const cov = kit.box(8.3, 0.12, 6.3, C.red); g.add(cov);
    const page = named(kit.group(), 'page'); page.position.y = 0.26; g.add(page); const pp = sheet(kit, 3.9, 0.04, 5.8, 'kraft'); pp.position.x = 1.95; page.add(pp);
    const st = named(kit.group(), 'stairs'); g.add(st); for (let i = 0; i < 4; i++) { const s = sheet(kit, 1.6, 0.9 * (i + 1), 1.2, i % 2 ? C.cream : 'stripes'); s.position.set(-2.4 + i * 1.6, 0.25, 0); st.add(s); }
    const ar = named(kit.group(), 'arch'); ar.visible = false; g.add(ar); for (const sx of [-1, 1]) { const p = sheet(kit, 1, 2.4, 1.6, 'waves'); p.position.set(sx * 3, 0.25, 0); ar.add(p); } const deck = sheet(kit, 7, 0.3, 1.6, C.paper); deck.position.set(0, 2.65, 0); ar.add(deck);
    const kp = named(kit.group(), 'keep'); kp.visible = false; g.add(kp); for (const [x, z] of [[-2.6, -1.8], [2.6, -1.8], [-2.6, 1.8], [2.6, 1.8]]) { const t = sheet(kit, 1.2, 2.6, 1.2, 'checker'); t.position.set(x, 0.25, z); kp.add(t); const roof = kit.cone(0.9, 0.9, C.red, 4); roof.position.set(x, 2.85, z); roof.rotation.y = Math.PI / 4; kp.add(roof); } const keep = sheet(kit, 2.8, 3.2, 2.6, C.paper); keep.position.y = 0.25; kp.add(keep);
    return g; },
  () => [box(1.6, 1.15, 1.2, [-2.4, 0, 0]), box(1.6, 2.05, 1.2, [-0.8, 0, 0]), box(1.6, 2.95, 1.2, [0.8, 0, 0]), box(1.6, 3.85, 1.2, [2.4, 0, 0]),
    box(1, 2.65, 1.6, [-3, 0, 0]), box(1, 2.65, 1.6, [3, 0, 0]), box(7, 0.3, 1.6, [0, 2.65, 0]),
    box(2.8, 3.45, 2.6, [0, 0, 0]), box(1.2, 2.85, 1.2, [-2.6, 0, -1.8]), box(1.2, 2.85, 1.2, [2.6, 0, 1.8]), box(1.2, 2.85, 1.2, [-2.6, 0, 1.8])], PopupSpread);

// ============================================================ 3. Flat Lane (become a 2D cut-out on a mural)
const LEDGES = (part) => String(str(part, 'ledges', '-3:1.2, -1:2.2, 1:3.2, 3:2.2')).split(',').map((s) => s.split(':').map(Number)).filter((a) => a.length === 2 && a.every(Number.isFinite)).slice(0, 12);
class FlatLane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.W = num(part, 'width', 10); this.H = num(part, 'height', 4.5); this.auto = bool(part, 'auto', false); this.on = false; this.hint = 0; this.origin = new THREE.Vector3(); this.src = { pos: this.origin, name: 'flat_lane' }; }
  inside(p) { const l = this.playerLocal(); return !!l && Math.abs(l.x) < this.W / 2 + 0.2 && l.z > -0.2 && l.z < 1.6 && l.y > -0.5 && l.y < this.H + 1; }
  enter() {
    if (this.on) return; const cam = this.ctx.camera; this.on = true; this.origin.copy(this.world(0, 0, 0.7)); const yawDeg = (this.yaw || 0) * 180 / Math.PI;
    try { this.hint = cam?.hint?.({ mode: 'side2d', yaw: yawDeg + 90, priority: 6, blend: 0.4, lane: 'line', allowManual: 'none', source: this.src, name: 'flat_lane' }) || 0; } catch (e) {}
    this.sfx('whoosh', { pitch: 1.8 }); this.burst('sparkle', this.player?.pos?.clone() || this.pos.clone(), { count: 10, color: C.paper }); hintOnce(this.ctx, 'flatlane', 'FLAT! You are a paper cut-out on the mural: left and right only. Walk off either end to pop back out.');
    try { this.ctx.events?.emit?.('foldFlatLane', { entity: this, on: true }); } catch (e) {}
  }
  leave() { if (!this.on) return; this.on = false; try { if (this.hint) this.ctx.camera?.clearHint?.(this.hint); } catch (e) {} this.hint = 0; this.sfx('pop', { pitch: 1.2 }); try { this.ctx.events?.emit?.('foldFlatLane', { entity: this, on: false }); } catch (e) {} }
  step(dt, ctx) {
    const p = player(ctx); const inn = p && this.inside(p);
    if (this.on) { if (!inn) this.leave(); else { foldFlat(ctx, 0.25); const pr = p.pos; const l = this.playerLocal(); if (l && Math.abs(l.z - 0.7) > 0.05) { const w = this.world(l.x, l.y, 0.7); pr.x += (w.x - pr.x) * Math.min(1, dt * 12); pr.z += (w.z - pr.z) * Math.min(1, dt * 12); } } }
    else if (inn && this.auto) this.enter();
    if (!this.auto) hubLink(this, ctx, dt, !this.on && inn ? 'E  Fold flat onto the mural' : '');
  }
  get talkRange() { return this.W / 2 + 1; }
  interact() { if (this.on) this.leave(); else this.enter(); }
  canInteract() { return !!this.player && this.inside(this.player); }
  get bubbleY() { return 2.2; }
  dispose() { this.leave(); try { this._hub?.remove?.(this); } catch (e) {} }
}
export const flatLane = mech('fold_flat_lane', 'Flat Lane Mural', 'SIGNATURE: a painted mural wall. Stand in front and press Action (or set Auto): the hero folds FLAT onto the paper as a 2D cut-out: side-on camera, left / right only, and the ink-drawn ledges become your platforms. Walk off either end to pop out. Hide secrets along the wall', [10, 4.5, 1.6],
  { signature: true, tags: ['2d', 'side view', 'mural', 'flat', 'wall', 'secret', 'lane'], emits: ['foldFlatLane'], props: { width: NUM('Width (m)', 10, 4, 40, 1), height: NUM('Height (m)', 4.5, 2, 12, 0.5), ledges: { type: 'text', label: 'Ledges (x:y, ...)', default: '-3:1.2, -1:2.2, 1:3.2, 3:2.2', tip: 'Drawn ledges along the wall: across (m from the centre) : height (m), comma separated' }, auto: { type: 'bool', label: 'Auto (no Action)', default: false, tip: 'On: walking into the lane flattens you without pressing Action' }, pattern: PAT('waves') } },
  (part, kit) => { const W = num(part, 'width', 10), H = num(part, 'height', 4.5); const g = kit.group(); const wall = kit.tiledBox(W, H, 0.3, M(kit, str(part, 'pattern', 'waves')), { tile: 2 }); wall.position.z = -0.15; g.add(wall);
    const fr = inkRim(kit, W, 0.32, H, 0.08); fr.position.z = -0.15; g.add(fr); const base = kit.box(W, 0.06, 1.4, C.kraftDark); base.position.z = 0.7; base.castShadow = false; g.add(base);
    for (const [x, y] of LEDGES(part)) { const l = kit.box(1.6, 0.14, 0.9, C.ink); l.position.set(x, y - 0.14, 0.45); g.add(l); const dash = kit.box(1.6, 0.02, 0.02, C.gold); dash.position.set(x, y + 0.01, 0.9); g.add(dash); }
    for (const sx of [-1, 1]) { const ar = tri(kit, 0.5, 0.6, C.red); ar.rotation.z = sx * Math.PI / 2; ar.position.set(sx * (W / 2 - 0.4), 0.6, 0.05); g.add(ar); } return g; },
  (part) => { const W = num(part, 'width', 10), H = num(part, 'height', 4.5); return [box(W, H, 0.3, [0, 0, -0.15]), ...LEDGES(part).map(([x, y]) => oneWay(1.6, 0.14, 0.9, [x, y - 0.14, 0.45]))]; }, FlatLane);

// ============================================================ 4. Ink Brush Easel (paint a bridge)
const INK_SHAPES = ['line', 'arc', 'stair'];
function inkPath(part) { const L = num(part, 'length', 8), rise = num(part, 'rise', 0), shape = str(part, 'shape', 'line', INK_SHAPES), n = Math.max(3, Math.ceil(L / 1.3)); const out = []; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; let y = rise * u; if (shape === 'arc') y += Math.sin(u * Math.PI) * Math.min(3, L * 0.2); if (shape === 'stair') y = rise * Math.ceil(u * 4) / 4 + (rise ? 0 : Math.ceil(u * 4) * 0.6 - 0.6); out.push([0, y + 0.4, 1 + u * L]); } return out; }
class InkEasel extends Mech {
  constructor(part, ctx) { super(part, ctx); this.pts = inkPath(part); this.life = num(part, 'life', 6); this.charges = num(part, 'charges', 3); this.used = 0; this.paint = -1; this.age = 0; this.strokes = this.object3D.getObjectByName('strokes')?.children || []; for (let i = 0; i < this.pts.length; i++) this.setColEnabled(i, false); this.strokes.forEach((s) => { s.visible = false; }); }
  get left() { return this.charges <= 0 ? Infinity : this.charges - this.used + (this.ctx._foldInk || 0); }
  interact() {
    if (this.paint >= 0) return; if (this.left <= 0) { this.sfx('blip', { pitch: 0.6 }); toast(this.ctx, 'Out of ink! Find an Ink Refill.'); return; }
    if (this.charges > 0) { if (this.used < this.charges) this.used++; else this.ctx._foldInk = Math.max(0, (this.ctx._foldInk || 0) - 1); }
    this.paint = 0; this.age = 0; this.sfx('whoosh', { pitch: 1.1 }); hintOnce(this.ctx, 'inkbrush', 'The brush paints an ink bridge: cross before it dries away!');
  }
  canInteract() { return this.paint < 0; }
  step(dt, ctx) {
    hubLink(this, ctx, dt, this.left === Infinity ? 'E  Paint a bridge' : `E  Paint a bridge (${this.left} ink)`);
    const n = this.pts.length; if (this.paint < 0) return;
    this.age += dt; const shown = Math.min(n, Math.floor(this.age * 9)); const fade = this.age > this.life ? (this.age - this.life) / 0.8 : 0;
    for (let i = 0; i < n; i++) { const on = i < shown && fade < 1; this.setColEnabled(i, on); const s = this.strokes[i]; if (s) { s.visible = on; s.scale.setScalar(on ? Math.max(0.05, 1 - fade) : 0.05); } }
    if (this.age > this.life - 1 && !this._warn) { this._warn = true; this.sfx('splash', { pitch: 1.8, volume: 0.3 }); }
    if (fade >= 1) { this.paint = -1; this._warn = false; }
  }
  get bubbleY() { return 2.4; }
  dispose() { try { this._hub?.remove?.(this); } catch (e) {} }
}
export const inkEasel = mech('fold_ink_easel', 'Ink Brush Easel', 'SIGNATURE: press Action at the easel and a giant brush PAINTS a solid ink bridge out to its far anchor (line, arc or stair); it dries away after its life. Charges are limited (0 = endless); Ink Refills add more', [1.6, 2.4, 10],
  { signature: true, tags: ['ink', 'brush', 'draw', 'bridge', 'temporary', 'puzzle'], props: { shape: SEL('Stroke', INK_SHAPES, 'line', 'Line: straight. Arc: a hump. Stair: four steps'), length: NUM('Length (m)', 8, 2, 30, 0.5), rise: NUM('Rise (m)', 0, -6, 10, 0.5, 'Height of the far anchor'), life: NUM('Dries after (s)', 6, 1, 60, 0.5), charges: NUM('Charges', 3, 0, 20, 1, '0 = endless') } },
  (part, kit) => { const g = kit.group(); for (const [x, z, r] of [[-0.5, 0.3, -0.2], [0.5, 0.3, 0.2], [0, -0.4, 0]]) { const l = kit.cyl(0.04, 0.05, 2, C.wood, 6); l.position.set(x, 0, z); l.rotation.set(z * 0.3, 0, r); g.add(l); } const cv = sheet(kit, 1.2, 1, 0.05, C.paper); cv.position.set(0, 1.1, 0.2); cv.rotation.x = -0.2; g.add(cv); const b = brush(kit, 0.9, C.red); b.position.set(0.5, 1.2, 0.4); b.rotation.z = -0.6; g.add(b);
    const strokes = named(kit.group(), 'strokes'); g.add(strokes); for (const [x, y, z] of inkPath(part)) { const s = kit.blob(0.75, kit.mat(C.ink, { emissive: 0x101040 }), undefined, 1, 0.16, 0.95); s.position.set(x, y - 0.12, z); strokes.add(s); }
    const end = inkPath(part).at(-1); const anc = kit.cyl(0.25, 0.25, 0.1, C.ink, 12); anc.position.set(0, (end?.[1] ?? 0.4) - 0.4, (end?.[2] ?? 8) + 0.8); g.add(anc); return g; },
  (part) => inkPath(part).map(([x, y, z]) => box(1.5, 0.2, 1.35, [x, y - 0.2, z])), InkEasel);

// ============================================================ 5. Wet / Dry Sheet (trampoline <-> ramp)
class WetDrySheet extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { hx: 2, hz: 2, h: 1.5 }); this.wetTime = num(part, 'wetTime', 14); this.k = 0; this.sh = this.object3D.getObjectByName('sheet'); this.state = null; this.applyState(); }
  soak() { super.soak(); this.soggyT = Math.max(this.soggyT, this.wetTime); hintOnce(this.ctx, 'wetdry', 'Soaked paper sags into a ramp. Dry it with fire to make it springy again.'); }
  ignite() { if (this.soggyT > 0) { this.soggyT = 0; this.burnT = 0; this.setSoggyLook(false); this.burst('smoke', this.world(0, 1.5, 0), { count: 10, color: 0xffffff }); this.sfx('fire', { pitch: 2, volume: 0.4 }); return; } super.ignite(); }
  applyState() { const wet = this.soggyT > 0; if (wet === this.state) return; this.state = wet; this.setColEnabled(0, !wet && !this.burnt); this.setColEnabled(1, wet && !this.burnt); }
  step(dt, ctx) { this.paperStep(dt, ctx); this.applyState(); this.k += ((this.soggyT > 0 ? 1 : 0) - this.k) * Math.min(1, dt * 3); if (this.sh) { this.sh.rotation.x = -this.k * Math.atan2(1.5, 4); this.sh.scale.z = Math.hypot(1, this.k * 1.5 / 4); this.sh.position.y = 1.5 - this.k * 0.75; } }
}
export const wetDrySheet = mech('fold_wetdry_sheet', 'Wet / Dry Sheet', 'SIGNATURE: a paper sheet stretched on four posts. DRY it is a springy trampoline; SOAK it (water, the Misting Bottle, rain) and it sags into a walkable ramp; fire or a lantern dries it straight back. A puzzle you solve with the elements', [4, 1.6, 4],
  { signature: true, colliderSets: [[0, 2, 3, 4, 5], [1, 2, 3, 4, 5]], /* dry sheet OR wet ramp, never both (applyState): dev/qa/f4_walls tests each set */ tags: ['trampoline', 'ramp', 'water', 'fire', 'element', 'puzzle', 'bounce'], props: { wetTime: NUM('Stays wet (s)', 14, 2, 120, 1), bounce: NUM('Bounce', 18, 8, 30, 1, 'Spring speed when dry'), ...PAPER_PROPS } },
  (part, kit) => { const g = kit.group(); for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) { const p = pencil(kit, 1.2, 0.12, C.yellow); p.position.set(x, 0.15, z); g.add(p); } const sh = named(kit.group(), 'sheet'); sh.position.y = 1.5; g.add(sh); const s = sheet(kit, 4, 0.06, 4, 'dots'); s.position.y = -0.03; sh.add(s); const r = inkRim(kit, 4, 4, 0.03, 0.05); sh.add(r); return g; },
  (part) => [box(4, 0.15, 4, [0, 1.4, 0], { bouncy: num(part, 'bounce', 18) }), surface(4, 1.5, 4, (u, v) => (v + 1) / 2), ...[-1.9, 1.9].flatMap(x => [-1.9, 1.9].map(z => cyl(0.12, 1.2, [x, 0.15, z])))], WetDrySheet);

// ============================================================ 6. Fuse Wall (burn-away on a delay)
class FuseWall extends PaperMech {
  constructor(part, ctx) { super(part, ctx, { hx: num(part, 'width', 4) / 2, hz: 0.3, h: num(part, 'height', 3), burnTime: 1.6 }); this.L = num(part, 'fuse', 6); this.speed = num(part, 'speed', 2); this.lit = -1; this.ch = str(part, 'channel', ''); this.spark = this.object3D.getObjectByName('spark'); this.cord = this.object3D.getObjectByName('cord'); }
  ignite() { if (this.burnt || this.burnT > 0) return; if (this.lit < 0 && !this._direct) { this.light(); return; } this._direct = false; super.ignite(); }
  light() { if (this.lit >= 0 || this.burnt) return; this.lit = 0; this.sfx('fire', { pitch: 1.6, volume: 0.5 }); hintOnce(this.ctx, 'fuse', 'The fuse is lit! Stand clear of the wall...'); }
  interact() { const p = this.player; if ((this.ctx._foldMatches || 0) > 0) { this.ctx._foldMatches--; this.light(); } else { toast(this.ctx, 'It needs a flame: a Matchbook, a fire weapon or a lantern.'); this.sfx('blip', { pitch: 0.7 }); } void p; }
  canInteract() { return this.lit < 0 && !this.burnt; }
  step(dt, ctx) {
    this.paperStep(dt, ctx); if (this.ch && sig(ctx, this.ch) && this.lit < 0 && !this.burnt) this.light();
    if (this.lit >= 0 && !this.burnt) { this.lit += dt * this.speed; const z = Math.max(0, this.L - this.lit) + 0.2; if (this.spark) { this.spark.visible = true; this.spark.position.z = z; } if (Math.sin(this.t * 40) > 0.5) this.burst('fire', this.world(0, 0.15, z), { count: 1, size: 0.5 }); if (this.cord) this.cord.scale.z = Math.max(0.01, (this.L - this.lit) / this.L); if (this.lit >= this.L) { this._direct = true; this.lit = -1; this.ignite(); } }
    else if (this.spark) this.spark.visible = false;
    if (!this.burnt && this.lit < 0 && this.cord) this.cord.scale.z = 1;
    hubLink(this, ctx, dt, this.lit < 0 && !this.burnt ? 'E  Light the fuse' : '');
  }
}
export const fuseWall = mech('fold_fuse_wall', 'Fuse Wall', 'SIGNATURE: a paper wall with a fuse cord running out across the floor. Light the fuse (any fire, a Matchbook with E, or its channel): the spark runs the cord, then the wall BURNS AWAY to reveal what is behind. It regrows after its time', [4, 3, 7],
  { signature: true, tags: ['fire', 'fuse', 'burn', 'secret', 'wall', 'timer', 'puzzle'], props: { width: NUM('Width (m)', 4, 1, 16, 0.5), height: NUM('Height (m)', 3, 1, 10, 0.5), fuse: NUM('Fuse length (m)', 6, 1, 40, 0.5), speed: NUM('Spark speed (m/s)', 2, 0.3, 10, 0.1), channel: CH0, respawn: NUM('Regrow after (s, 0 = never)', 0, 0, 120, 1) } },
  (part, kit) => { const W = num(part, 'width', 4), H = num(part, 'height', 3), L = num(part, 'fuse', 6); const g = kit.group(); const w = kit.tiledBox(W, H, 0.3, M(kit, 'kraft'), { tile: 1 }); g.add(w); g.add(at(inkRim(kit, W, 0.32, H, 0.06), 0, 0, 0));
    const cord = named(kit.group(), 'cord'); cord.position.z = 0.2; g.add(cord); const c = kit.box(0.08, 0.08, L, 0x8a5a2e); c.position.z = L / 2; c.castShadow = false; cord.add(c); const tip = kit.sphere(0.12, C.red); tip.position.set(0, 0, L + 0.2); g.add(tip);
    const sp = named(kit.sphere(0.16, kit.mat(C.yellow, { emissive: C.orange, emissiveIntensity: 1 })), 'spark'); sp.visible = false; sp.castShadow = false; g.add(sp); return g; },
  (part) => [box(num(part, 'width', 4), num(part, 'height', 3), 0.3)], FuseWall);

// ============================================================ 7. Tape Line (hang under, walk on top)
export const tapeLine = mech('fold_tape_line', 'Tape Line', 'A strip of washi tape stretched between two pencil posts: walk the narrow top like a tightrope, or jump up and hang underneath to swing across hand over hand', [0.6, 3.6, 8],
  { tags: ['tape', 'tightrope', 'bars', 'hang', 'climb', 'traverse'], props: { length: NUM('Length (m)', 8, 2, 30, 0.5), height: NUM('Height (m)', 3.2, 1.5, 10, 0.1), pattern: PAT('sakura') } },
  (part, kit) => { const L = num(part, 'length', 8), H = num(part, 'height', 3.2); const g = kit.group(); for (const z of [-L / 2, L / 2]) { const p = pencil(kit, H, 0.14, C.blue); p.position.set(0, 0.3, z); g.add(p); } const t = kit.tiledBox(0.35, 0.05, L, M(kit, str(part, 'pattern', 'sakura')), { tile: 1 }); t.position.y = H; g.add(t); return g; },
  (part) => { const L = num(part, 'length', 8), H = num(part, 'height', 3.2); return [box(0.35, 0.06, L, [0, H, 0]), { ...sensor(0.6, 0.5, L - 0.4, [0, H - 0.5, 0]), climb: 'bars', flags: { solid: false, sensor: true, climb: 'bars' } }]; },
  class extends Mech {});

// ============================================================ 8. Spiral Binding (pole climb between floors)
export const spiralBinding = mech('fold_spiral_binding', 'Spiral Binding', 'A giant notebook coil standing on end: grab it and climb up or down like a pole between notebook floors', [1.4, 6, 1.4],
  { tags: ['coil', 'pole', 'climb', 'notebook', 'vertical'], props: { height: NUM('Height (m)', 6, 2, 30, 0.5) } },
  (part, kit) => { const H = num(part, 'height', 6); const g = kit.group(); const core = kit.cyl(0.08, 0.08, H, C.steelDark, 6); g.add(core); const n = Math.round(H / 0.35); const geo = new THREE.TorusGeometry(0.45, 0.05, 6, 20); for (let i = 0; i < n; i++) { const r = kit.mesh(geo, C.steel); r.rotation.x = Math.PI / 2 + 0.25; r.position.y = 0.2 + i * 0.35; g.add(r); } return g; },
  (part) => { const H = num(part, 'height', 6); return [{ shape: 'cyl', offset: [0, 0, 0], radius: 0.5, h: H, climb: 'pole', flags: { solid: false, sensor: true, climb: 'pole' } }]; },
  class extends Mech {});

// ============================================================ 9. Cut-Along-the-Dots Panel
class DotPanel extends Mech {
  constructor(part, ctx) { super(part, ctx); this.W = num(part, 'width', 4); this.D = num(part, 'depth', 4); this.n = Math.round(num(part, 'dots', 8)); this.hit = new Array(this.n).fill(false); this.dropped = false; this.dropT = 0; this.ch = str(part, 'channel', ''); this.dotsG = this.object3D.getObjectByName('dots')?.children || []; this.slab = this.object3D.getObjectByName('slab'); this.reset = num(part, 'reset', 0); }
  dotPos(i) { const per = 2 * (this.W + this.D), s = (i / this.n) * per; let x, z; if (s < this.W) { x = -this.W / 2 + s; z = -this.D / 2; } else if (s < this.W + this.D) { x = this.W / 2; z = -this.D / 2 + (s - this.W); } else if (s < 2 * this.W + this.D) { x = this.W / 2 - (s - this.W - this.D); z = this.D / 2; } else { x = -this.W / 2; z = this.D / 2 - (s - 2 * this.W - this.D); } return [x * 0.9, z * 0.9]; }
  step(dt, ctx) {
    if (this.dropped) { this.dropT += dt; if (this.slab) { this.slab.position.y = -this.dropT * this.dropT * 6; this.slab.visible = this.dropT < 1.5; } if (this.reset > 0 && this.dropT > this.reset) { this.dropped = false; this.dropT = 0; this.hit.fill(false); this.setColEnabled(0, true); if (this.slab) { this.slab.position.y = 0; this.slab.visible = true; } this.dotsG.forEach((d) => { d.visible = true; }); } return; }
    const l = this.playerLocal(); if (!l || l.y < -0.2 || l.y > 1.2) return;
    for (let i = 0; i < this.n; i++) { if (this.hit[i]) continue; const [x, z] = this.dotPos(i); if (Math.hypot(l.x - x, l.z - z) < 0.6) { this.hit[i] = true; if (this.dotsG[i]) this.dotsG[i].visible = false; this.sfx('blip', { pitch: 1 + this.hit.filter(Boolean).length * 0.08, volume: 0.4 }); } }
    if (this.hit.every(Boolean)) { this.dropped = true; this.dropT = 0; this.setColEnabled(0, false); this.sfx('break', { pitch: 1.3 }); this.burst('confetti', this.world(0, 0.3, 0), { count: 20 }); if (this.ch) setSig(ctx, this.ch, true); try { ctx.events?.emit?.('foldDotsCut', { entity: this }); } catch (e) {} }
  }
}
export const dotPanel = mech('fold_dot_panel', 'Cut-Along-the-Dots Panel', 'A floor panel ringed with dotted cut marks. Run over EVERY dot and the panel is cut out: it drops away (a shortcut down, a hidden room) and sends its channel', [4, 0.3, 4],
  { tags: ['dots', 'cut', 'floor', 'secret', 'route', 'puzzle', 'signal'], emits: ['foldDotsCut'], props: { width: NUM('Width (m)', 4, 1.5, 16, 0.5), depth: NUM('Depth (m)', 4, 1.5, 16, 0.5), dots: NUM('Dots', 8, 3, 24, 1), channel: CH0, reset: NUM('Reset after (s, 0 = never)', 0, 0, 120, 1) } },
  (part, kit) => { const W = num(part, 'width', 4), D = num(part, 'depth', 4), n = Math.round(num(part, 'dots', 8)); const g = kit.group(); const slab = named(kit.group(), 'slab'); g.add(slab); slab.add(kit.tiledBox(W, 0.3, D, M(kit, C.cream), { tile: 1 }));
    const dots = named(kit.group(), 'dots'); g.add(dots);
    for (let i = 0; i < n; i++) { const per = 2 * (W + D), s = (i / n) * per; let x, z; if (s < W) { x = -W / 2 + s; z = -D / 2; } else if (s < W + D) { x = W / 2; z = -D / 2 + (s - W); } else if (s < 2 * W + D) { x = W / 2 - (s - W - D); z = D / 2; } else { x = -W / 2; z = D / 2 - (s - 2 * W - D); } const d = kit.cyl(0.18, 0.18, 0.04, C.ink, 10); d.position.set(x * 0.9, 0.3, z * 0.9); dots.add(d); }
    for (const [w, d, x, z] of [[W, 0.04, 0, -D / 2 * 0.9], [W, 0.04, 0, D / 2 * 0.9], [0.04, D, W / 2 * 0.9, 0], [0.04, D, -W / 2 * 0.9, 0]]) { const l = kit.box(w * 0.9, 0.01, d * 0.9, kit.mat(C.ink, { transparent: true, opacity: 0.35 })); l.position.set(x, 0.3, z); l.castShadow = false; slab.add(l); } return g; },
  (part) => [box(num(part, 'width', 4), 0.3, num(part, 'depth', 4))], DotPanel);

// ============================================================ 10. Envelope Post (fast travel to a letterbox)
class EnvelopePost extends Mech {
  constructor(part, ctx) { super(part, ctx); this.to = str(part, 'to', ''); this.apex = num(part, 'apex', 8); this.flap = this.object3D.getObjectByName('flap'); this.openK = 0; }
  target() { for (const e of this.ctx.world?.entities || []) { if (e === this || e.part?.type !== 'fold_envelope_post') continue; if (this.to ? (e.part.props?.name === this.to) : false) return e; } return null; }
  interact() {
    const t = this.target(), p = this.player; if (!p) return; if (!t) { toast(this.ctx, this.to ? `No letterbox named "${this.to}".` : 'This letterbox has no address (set "Posts to").'); return; }
    const a = p.pos, b = _w.copy(t.pos).add(_v.set(Math.sin(t.yaw) * 1.6, 0.5, Math.cos(t.yaw) * 1.6)); const g = 34; const hTop = Math.max(a.y, b.y) + this.apex;
    const vy = Math.sqrt(2 * g * (hTop - a.y)), tUp = vy / g, tDn = Math.sqrt(2 * Math.max(0.1, hTop - b.y) / g), T = tUp + tDn;
    try { p.launch?.({ x: (b.x - a.x) / T, y: vy, z: (b.z - a.z) / T }, { lockMs: T * 1000 }); } catch (e) {}
    this.openK = 1; this.sfx('whoosh', { pitch: 0.9 }); this.burst('confetti', this.world(0, 1, 0), { count: 12 }); hintOnce(this.ctx, 'post', 'Posted! The letterbox network flings you to the address on the envelope.');
  }
  canInteract() { return !!this.target(); }
  get bubbleY() { return 2; }
  step(dt, ctx) { this.openK = Math.max(0, this.openK - dt); if (this.flap) this.flap.rotation.x = -this.openK * 1.6; hubLink(this, ctx, dt, this.to ? `E  Post me to ${this.to}` : ''); }
  dispose() { try { this._hub?.remove?.(this); } catch (e) {} }
}
export const envelopePost = mech('fold_envelope_post', 'Envelope Letterbox', 'A red letterbox. Give it a Name and a "Posts to" address: press Action and you are sealed in an envelope and posted in a high arc to that letterbox. Build a fast-travel network', [1.2, 1.8, 1.2],
  { tags: ['travel', 'launcher', 'fast travel', 'mail', 'warp'], props: { name: { type: 'text', label: 'Name', default: '', tip: 'This letterbox\'s address' }, to: { type: 'text', label: 'Posts to', default: '', tip: 'Name of the letterbox you are posted to' }, apex: NUM('Arc height (m)', 8, 2, 40, 0.5) } },
  (part, kit) => { const g = kit.group(); const post = kit.cyl(0.12, 0.14, 0.9, C.ink, 8); g.add(post); const b = kit.roundedBox(0.9, 0.8, 0.7, 0.2, kit.mat(C.red)); b.position.y = 0.9; g.add(b); const slot = kit.box(0.5, 0.06, 0.02, C.ink); slot.position.set(0, 1.4, 0.36); g.add(slot); const flap = named(kit.group(), 'flap'); flap.position.set(0, 1.46, 0.36); const f = kit.box(0.56, 0.12, 0.03, C.gold); f.position.y = -0.06; flap.add(f); g.add(flap); const env = sheet(kit, 0.5, 0.32, 0.03, C.cream); env.position.set(0, 1.55, 0.2); env.rotation.x = -0.3; g.add(env); return g; },
  () => [box(0.9, 1.7, 0.7)], EnvelopePost);

export const MECHS2 = [creasePanel, popupSpread, flatLane, inkEasel, wetDrySheet, fuseWall, tapeLine, spiralBinding, dotPanel, envelopePost];

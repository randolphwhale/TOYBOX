// fern Wave 4 mechanisms (franchises_A.md 7.4): the vine set (climb vine, vine net, liana bars, grow vine), the Pecking-Order
// puzzle pieces (quake plate, spike ferns that fold to a roar), canopy lifts (spore lift, flower lift), hazards that move
// (rising lava flow, waterfall curtain) and temple puzzles (bone xylophone, fossil bridge). Every piece has one verb.
import * as THREE from 'three';
import { Mech, num, bool, str, sfx, burst, toast, getPlayer, toWorld, toLocal, V3 } from '../../parts/mech_util.js';
import { box, cyl, sensor, hazardVolume } from '../../collision/shapes.js';
import { FERN, F_, frond } from './models.js';

const TAU = Math.PI * 2;
const _a = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const P = (part, k, d, a, b) => clamp(num(part, k, d), a, b);
const CH = (label = 'Channel', d = '') => ({ type: 'text', label, default: d, tip: 'Signal channel name (A-H or any word). Empty = none' });
const NP = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const BP = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const SP = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const sig = (ctx, ch) => { if (!ch) return false; try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const pulse = (ctx, ch) => { if (!ch) return; try { if (ctx.signals?.pulse) ctx.signals.pulse(ch); else { ctx.signals?.set?.(ch, true); } } catch (e) {} };
const M = (id, label, description, o) => ({ id, category: o.category ?? 'contraptions', label, description, size: o.size, scaleMode: o.scaleMode ?? 'none', tier: o.tier ?? 0, hidden: o.hidden,
  tags: ['fern', 'jungle', ...(o.tags || [])], props: o.props ?? {}, buildMesh: o.buildMesh, colliders: o.colliders, create: o.create, editorGizmo: o.editorGizmo, emits: o.emits, accepts: o.accepts, camThin: o.camThin });
// climb sensors (src/parts/climb.js conventions: ladder / net = box centred on the plane, pole / rope = cylinder, bars = box under the grip)
const climbS = (kind, desc) => ({ ...desc, climb: kind, flags: { solid: false, sensor: true, climb: kind, camIgnore: true, ...(desc.flags || {}) } });
const sBox = (kind, w, h, d, offset, extra = {}) => climbS(kind, { shape: 'box', offset, half: [w / 2, d / 2], h, ...extra });
const sCyl = (kind, r, h, offset, extra = {}) => climbS(kind, { shape: 'cyl', offset, radius: r, h, ...extra, flags: { climbDir: undefined, ...(extra.flags || {}) } });

// ------------------------------------------------------------------ shared vine look (merged leaves along a cord; count follows length)
function vineCord(kit, len, { r = 0.07, leafEvery = 0.55, color = FERN.jungle, axis = 'y' } = {}) {
  const g = kit.group(); const c = kit.cyl(r, r, len, color, 6); g.add(c);
  const n = Math.max(1, Math.floor(len / leafEvery));
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * (len / n); const a = i * 2.3; const l = kit.blob(0.13, i % 2 ? FERN.leaf : FERN.moss, undefined, 1, 0.25, 1.8); l.position.set(Math.sin(a) * 0.14, y, Math.cos(a) * 0.14); l.rotation.y = a; l.castShadow = false; g.add(l); }
  if (axis === 'x') g.rotation.z = -Math.PI / 2; else if (axis === 'z') g.rotation.x = Math.PI / 2;
  return g;
}

// ================================================================== Climb Vine (rope; optional sway)
class ClimbVine extends Mech {
  step(dt) { const sw = P(this.part, 'sway', 0, 0, 30) * Math.PI / 180; if (!sw) return; const per = P(this.part, 'period', 4, 1, 20); const a = Math.sin((this.ctx.time ?? this.t) * TAU / per) * sw; const v = this.refs.cord; if (v) v.rotation.x = a; }
}
export const climbVine = M('fern_climb_vine', 'Climb Vine', 'A thick hanging vine from the canopy: grab it and climb up or slide down; jump off in any direction. Its length is a prop, so it never stretches', {
  size: [0.6, 6, 0.6], tags: ['vine', 'climb', 'rope', 'canopy'], props: { length: NP('Length (m)', 6, 1, 64, 0.5, 'Height of the vine (origin at its bottom)'), sway: NP('Sway (deg)', 0, 0, 30, 1, 'How far it swings back and forth (look only; you hold on tight)'), period: NP('Sway period (s)', 4, 1, 20, 0.5, 'Seconds per swing') },
  buildMesh: (part, kit) => { const L = P(part, 'length', 6, 1, 64); const g = kit.group(); const piv = kit.group(); piv.position.y = L; const c = vineCord(kit, L); c.position.y = -L; piv.add(c); g.add(piv); const knot = kit.blob(0.22, FERN.moss, undefined, 1.4, 0.7, 1.4); knot.position.y = L - 0.1; g.add(knot); g.userData.refs = { cord: piv }; return g; },
  colliders: (part) => [sCyl('rope', 0.3, P(part, 'length', 6, 1, 64), [0, 0, 0])], create: (part, ctx) => new ClimbVine(part, ctx) });

// ================================================================== Vine Net (net wall)
export const vineNet = M('fern_vine_net', 'Vine Net', 'A curtain of woven vines over a cliff or trunk: climb it in any direction, shimmy round, jump off. Tiles to any width and height', {
  size: [3, 4, 0.3], tags: ['vine', 'net', 'climb', 'wall'], camThin: true, props: { width: NP('Width (m)', 3, 1, 64, 0.5, 'Net width'), height: NP('Height (m)', 4, 1, 64, 0.5, 'Net height') },
  buildMesh: (part, kit) => { const W = P(part, 'width', 3, 1, 64), H = P(part, 'height', 4, 1, 64); const g = kit.group(); const nx = Math.max(2, Math.round(W / 0.6)), ny = Math.max(2, Math.round(H / 0.6));
    for (let i = 0; i <= nx; i++) { const v = kit.cyl(0.04, 0.04, H, i % 2 ? FERN.jungle : FERN.dark, 5); v.position.x = -W / 2 + (i * W) / nx; g.add(v); }
    for (let j = 1; j <= ny; j++) { const h = kit.cyl(0.035, 0.035, W, FERN.moss, 5); h.rotation.z = Math.PI / 2; h.position.set(W / 2, (j * H) / ny - 0.035, 0); g.add(h); }
    const leaves = Math.min(60, Math.round(W * H * 0.8)); for (let k = 0; k < leaves; k++) { const l = kit.blob(0.12, k % 3 ? FERN.leaf : FERN.moss, undefined, 1, 0.25, 1.6); l.position.set(-W / 2 + ((k * 0.618) % 1) * W, ((k * 0.377) % 1) * H, 0.05); l.rotation.set(Math.PI / 2, 0, k); l.castShadow = false; g.add(l); }
    return g; },
  colliders: (part) => [sBox('net', P(part, 'width', 3, 1, 64), P(part, 'height', 4, 1, 64), 0.4, [0, 0, 0])] });

// ================================================================== Liana Bars (hang hand over hand)
export const lianaBars = M('fern_liana_bars', 'Liana Bars', 'Knotted lianas strung between two trees: jump up, grab, and swing hand over hand along them. Drop with Crouch', {
  size: [1.2, 3.4, 8], tags: ['vine', 'bars', 'monkey bars', 'hang', 'liana'], props: { length: NP('Length (m)', 8, 1, 64, 0.5, 'Span along the part\'s facing'), height: NP('Grip height (m)', 3.2, 2, 16, 0.1, 'Height of the lianas') },
  buildMesh: (part, kit) => { const L = P(part, 'length', 8, 1, 64), H = P(part, 'height', 3.2, 2, 16); const g = kit.group();
    for (const z of [-L / 2, L / 2]) { const t = kit.cyl(0.32, 0.4, H + 0.8, FERN.mud, 8); t.position.z = z; g.add(t); const cr = frond(kit, 1.2, FERN.jungle, 6); cr.position.set(0, H + 0.6, z); g.add(cr); }
    for (const sx of [-0.25, 0.25]) { const c = vineCord(kit, L, { r: 0.05, leafEvery: 0.9, axis: 'z' }); c.position.set(sx, H, -L / 2); g.add(c); }
    const n = Math.max(2, Math.round(L / 0.7)); for (let i = 1; i < n; i++) { const k = kit.blob(0.08, FERN.moss, undefined, 4, 1, 1); k.position.set(0, H - 0.08, -L / 2 + (i * L) / n); g.add(k); }
    return g; },
  colliders: (part) => { const L = P(part, 'length', 8, 1, 64), H = P(part, 'height', 3.2, 2, 16); return [sBox('bars', 1.1, 2.55, L, [0, H - 2.3, 0], { grip: 0.25 }), cyl(0.36, H + 0.8, [0, 0, -L / 2]), cyl(0.36, H + 0.8, [0, 0, L / 2])]; } });

// ================================================================== Grow Vine (extends while its channel is on / while watered)
class GrowVine extends Mech {
  constructor(part, ctx) { super(part, ctx); this.L = P(part, 'length', 8, 2, 64); this.n = Math.ceil(this.L); this.k = bool(part, 'startGrown', false) ? 1 : 0; this.ch = str(part, 'channel', ''); this.rate = P(part, 'speed', 2, 0.2, 20); this._on = null; }
  step(dt) {
    if (!this.watered && (this._wT = (this._wT || 0) - dt) <= 0) { this._wT = 0.25; for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 1.8, (e) => e.isProp && e.rec?.id === 'fern_dew_gourd' && !e.carriedBy) || []) { this.watered = true; burst(this.ctx, 'splash', this.pos.clone().setY(this.pos.y + 0.5), { count: 12 }); try { this.ctx.despawn?.(e); } catch (err) {} break; } }
    const want = this.watered || (this.ch ? sig(this.ctx, this.ch) : !bool(this.part, 'needsWater', false)); const on = bool(this.part, 'startGrown', false) ? !this.ch || want : want;
    const tgt = on ? 1 : 0; const d = tgt - this.k; if (Math.abs(d) > 1e-4) { this.k = clamp(this.k + Math.sign(d) * this.rate * dt / this.L, 0, 1); if ((this._fxT = (this._fxT || 0) - dt) <= 0) { this._fxT = 0.2; burst(this.ctx, 'leaf', this.world(0, this.k * this.L, 0), { count: 3, speed: 2 }); } }
    const c = this.refs.cord; if (c) c.scale.y = Math.max(0.02, this.k); const tip = this.refs.tip; if (tip) tip.position.y = this.k * this.L;
    const segs = Math.floor(this.k * this.n + 1e-3); if (segs !== this._segs) { this._segs = segs; for (let i = 0; i < this.n; i++) this.setColEnabled(i, i < segs); if (on !== this._on && this._on !== null) sfx(this.ctx, on ? 'magic' : 'whoosh', this.pos.clone(), { pitch: on ? 1.2 : 0.7 }); this._on = on; }
  }
}
export const growVine = M('fern_grow_vine', 'Grow Vine', 'A sprout in a clay pot that shoots up into a climbable vine once watered with a Dew Gourd (for good), or while its channel is on (shrinking back when it goes off). Only the grown part can be climbed', {
  size: [0.6, 8, 0.6], tags: ['vine', 'grow', 'climb', 'channel', 'puzzle', 'signature'], props: { length: NP('Full length (m)', 8, 2, 64, 1, 'Height when fully grown'), channel: CH('Grows while channel'), speed: NP('Grow speed (m/s)', 2, 0.2, 20, 0.1, 'How fast it grows and shrinks'), startGrown: BP('Starts grown', false, 'On: grown from the start (with a channel: shrinks while the channel is off)'), needsWater: BP('Needs a Dew Gourd', true, 'Without a channel: stays a sprout until a Dew Gourd is set down by its pot (then grows for good)') }, accepts: ['open', 'close'],
  buildMesh: (part, kit) => { const L = P(part, 'length', 8, 2, 64); const g = kit.group(); const pot = kit.cyl(0.45, 0.35, 0.5, FERN.clay, 10); g.add(pot); const soil = kit.cyl(0.4, 0.4, 0.06, FERN.mud, 10); soil.position.y = 0.46; g.add(soil); const cord = vineCord(kit, L, { leafEvery: 0.45 }); cord.position.y=.025; cord.scale.y = bool(part, 'startGrown', false) ? 1 : 0.06; g.add(cord); const tip = kit.blob(0.2, FERN.lime, undefined, 1, 1.4, 1); tip.position.y = bool(part, 'startGrown', false) ? L : 0.5; g.add(tip); g.userData.refs = { cord, tip }; return g; },
  colliders: (part) => { const L = P(part, 'length', 8, 2, 64), n = Math.ceil(L), out = []; for (let i = 0; i < n; i++) out.push(sCyl('rope', 0.3, Math.min(1, L - i), [0, i, 0])); out.push(cyl(0.45, 0.5)); return out; },
  create: (part, ctx) => new GrowVine(part, ctx) });

// ================================================================== Quake Plate (heavy footfalls only)
class QuakePlate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.minRank = P(part, 'minRank', 4, 1, 5); this.ch = str(part, 'channel', 'A'); this.hold = P(part, 'hold', 0, 0, 60); this.down = 0; this.offT = 0; }
  heavyOnTop() {
    const p = this.player, l = p ? this.playerLocal() : null;
    if (p && l && Math.abs(l.x) < 1.3 && Math.abs(l.z) < 1.3 && Math.abs(l.y - 0.25) < 0.6) {
      if (p.state === 'poundLand' || p.state === 'pound' && p.grounded) return 'pound';
      const m = p.mounted; if (m && (m.fernRank ?? m.rec?.rank ?? 0) >= this.minRank) return 'mount';
    }
    for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 1.8, (e) => e !== this && e.isActor && !e.dead && !e.isPlayer) || []) {
      const r = e.fernRank ?? (e.isMount ? e.rec?.rank : null) ?? (e.isClockwork && e.body?.height > 1.2 ? 5 : null);
      if (r != null && r >= this.minRank && Math.abs(e.pos.y - (this.pos.y + 0.25)) < 0.8) return 'beast';
    }
    return null;
  }
  step(dt) {
    const who = this.heavyOnTop();
    if (who && !this._who) { this.down = 1; this.offT = this.hold; setSig(this.ctx, this.ch, true); sfx(this.ctx, 'pound', this.pos.clone(), { pitch: 0.6 }); burst(this.ctx, 'dust', this.pos.clone(), { count: 14, speed: 4 }); try { this.ctx.camera?.shake?.(0.18, 200); } catch (e) {} try { this.ctx.events?.emit?.('fernQuake', { entity: this, who }); } catch (e) {} }
    else if (!who && this.down && this.hold > 0) { this.offT -= dt; if (this.offT <= 0) { this.down = 0; setSig(this.ctx, this.ch, false); sfx(this.ctx, 'switch', this.pos.clone(), { pitch: 0.7 }); } }
    this._who = who;
    const t = this.refs.top; if (t) t.position.y = 0.25 - this.down * 0.16; const g = this.refs.glyph; if (g) g.material.emissiveIntensity = this.down ? 1 : 0.15 + 0.1 * Math.sin(this.t * 3);
  }
}
export const quakePlate = M('fern_quake_plate', 'Quake Plate', 'A cracked stone plate that ignores light feet: only a ground pound, a heavy mount or beast (Pecking rank at least its Rank), a plummeting sloth or a herd calf sets it off. Turns its channel on (for good, or for a time)', {
  size: [2.8, 0.5, 2.8], tags: ['switch', 'pressure plate', 'pound', 'pecking order', 'puzzle', 'signature'], emits: ['channelOn'],
  props: { channel: CH('Channel', 'A'), minRank: NP('Rank', 4, 1, 5, 1, 'Pecking rank a beast or mount needs to press it (the hero needs a ground pound)'), hold: NP('Stays on (s)', 0, 0, 60, 0.5, '0 = stays on for good; otherwise turns off this long after the weight leaves') },
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); const base = F.panel(2.8, 0.2, 2.8, 'stone', 0.05); g.add(base); const top = kit.group(); top.position.y = 0.25; const slab = F.panel(2.4, 0.22, 2.4, 0xb8aa8e, 0.05); slab.position.y = -0.2; top.add(slab);
    const gl = kit.mesh(new THREE.RingGeometry(0.5, 0.75, 6).rotateX(-Math.PI / 2), FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.2 }); gl.position.y = 0.035; top.add(gl);
    for (let i = 0; i < 4; i++) { const c = kit.box(0.06, 0.03, 0.9, FERN.stoneDark); c.position.set(Math.cos(i * 1.6) * 0.6, 0.02, Math.sin(i * 1.6) * 0.6); c.rotation.y = i * 1.6; top.add(c); } g.add(top); g.userData.refs = { top, glyph: gl }; return g; },
  colliders: () => [box(2.8, 0.45, 2.8)], create: (part, ctx) => new QuakePlate(part, ctx) });

// ================================================================== Spike Ferns (fold flat to a roar)
class SpikeFerns extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = P(part, 'rank', 2, 1, 5); this.flatFor = P(part, 'flat', 6, 1, 60); this.flatT = 0; this.k = 0; this.ch = str(part, 'channel', '');
    this._off = ctx.events?.on?.('fernRoar', (e) => { if (!e?.pos || e.rank < this.need) return; const R = Math.max(10, 6 + e.rank * 2); if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < R + this.W / 2) this.flatten(); }); this.W = P(part, 'width', 4, 1, 32); this.D = P(part, 'depth', 4, 1, 32); }
  flatten() { if (this.flatT <= 0) { sfx(this.ctx, 'whoosh', this.pos.clone(), { pitch: 0.6 }); burst(this.ctx, 'leaf', this.pos.clone().setY(this.pos.y + 0.5), { count: 10, speed: 4 }); } this.flatT = this.flatFor; }
  step(dt) {
    if (this.ch && sig(this.ctx, this.ch)) this.flatT = Math.max(this.flatT, 0.1);
    const p = this.player; const thorn = !!p?.suit && (p.suit.id === 'fern_frond_glider' && p.state === 'curl');
    this.flatT -= dt; const flat = this.flatT > 0; this.k += ((flat ? 1 : 0) - this.k) * Math.min(1, dt * 8);
    const f = this.refs.fronds; if (f) f.scale.y = 1 - this.k * 0.85;
    this.setColEnabled(0, !flat);
    if (!flat && p && !thorn) { const l = this.playerLocal(); if (l && Math.abs(l.x) < this.W / 2 - 0.15 && Math.abs(l.z) < this.D / 2 - 0.15 && l.y < 0.85 && l.y > -0.3) { try { p.hurt?.(1, { from: this.pos.clone(), knockback: 7 }); } catch (e) {} } }
  }
  dispose() { try { this._off?.(); } catch (e) {} super.dispose?.(); }
}
export const spikeFerns = M('fern_spike_ferns', 'Spike Fern Patch', 'A thicket of needle-tipped ferns: painful to touch. A roar of the set rank or higher (Roar Horn, roar stone, a big mount) makes them fold flat for a few seconds. Leaf-ball rollers pass anyway', {
  size: [4, 1.2, 4], scaleMode: 'none', tags: ['plant', 'spikes', 'hazard', 'roar', 'pecking order', 'signature'],
  props: { width: NP('Width (m)', 4, 1, 32, 0.5, 'Patch width'), depth: NP('Depth (m)', 4, 1, 32, 0.5, 'Patch depth'), rank: NP('Roar rank', 2, 1, 5, 1, 'Weakest roar that folds them'), flat: NP('Flat for (s)', 6, 1, 60, 0.5, 'Seconds they stay down'), channel: CH('Also folds while channel') },
  buildMesh: (part, kit) => { const W = P(part, 'width', 4, 1, 32), D = P(part, 'depth', 4, 1, 32); const g = kit.group(); const bed = kit.box(W, 0.08, D, FERN.mud); g.add(bed); const fr = kit.group();
    // p3_motion_cam: fronds on a jittered ~0.7 m grid over the whole patch (instanced, any size): the thicket you see covers every
    // spot that pricks (it used to be at most 80 quasi-random fronds, which left bare gaps that still hurt and big patches sparse)
    const nx = Math.max(1, Math.round((W - 0.3) / 0.7)), nz = Math.max(1, Math.round((D - 0.3) / 0.7)), cw = (W - 0.3) / nx, cd = (D - 0.3) / nz;
    const protos = [kit.cone(0.1, 1, FERN.jungle, 5), kit.cone(0.1, 1, FERN.dark, 5)], tipP = kit.cone(0.03, 0.14, FERN.bone, 4);
    const ims = protos.map((pm, k) => new THREE.InstancedMesh(pm.geometry, pm.material, Math.ceil((nx * nz) / 3) * (k ? 1 : 2))), tips = new THREE.InstancedMesh(tipP.geometry, tipP.material, nx * nz);
    const cnt = [0, 0], o = new THREE.Object3D(), t = new THREE.Object3D(); let i = 0;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++, i++) {
      const x = -W / 2 + 0.15 + (a + 0.5) * cw + (((i * 0.618) % 1) - 0.5) * cw * 0.45, z = -D / 2 + 0.15 + (b + 0.5) * cd + (((i * 0.381 + 0.17) % 1) - 0.5) * cd * 0.45, h = 0.7 + ((i * 0.29) % 1) * 0.4;
      o.position.set(x, 0.05, z); o.rotation.set(((i * 0.7) % 1 - 0.5) * 0.5, 0, ((i * 0.3) % 1 - 0.5) * 0.5); o.scale.set(1, h, 1); o.updateMatrix();
      const k = i % 3 ? 0 : 1; ims[k].setMatrixAt(cnt[k]++, o.matrix);
      t.position.set(0, h, 0).applyEuler(o.rotation).add(o.position); t.rotation.copy(o.rotation); t.updateMatrix(); tips.setMatrixAt(i, t.matrix);
    }
    for (const [k, im] of ims.entries()) { im.count = cnt[k]; im.castShadow = protos[k].castShadow; im.receiveShadow = protos[k].receiveShadow; im.computeBoundingSphere(); fr.add(im); }
    tips.castShadow = tipP.castShadow; tips.computeBoundingSphere(); fr.add(tips);
    g.add(fr); g.userData.refs = { fronds: fr }; return g; },
  colliders: (part) => [hazardVolume(P(part, 'width', 4, 1, 32), 1, P(part, 'depth', 4, 1, 32), 'spike')], create: (part, ctx) => new SpikeFerns(part, ctx) });

// ================================================================== Spore Lift (updraft column for gliders and falling heroes)
class SporeLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = P(part, 'height', 10, 2, 64); this.R = P(part, 'radius', 1.6, 0.5, 8); this.lift = P(part, 'lift', 9, 2, 30); this.ch = str(part, 'channel', ''); this.cyc = P(part, 'cycle', 0, 0, 30); }
  on() { if (this.ch && !sig(this.ctx, this.ch)) return false; if (!this.cyc) return true; return ((this.ctx.time ?? this.t) % this.cyc) < this.cyc * 0.6; }
  step(dt) {
    const on = this.on(); const pf = this.refs.puffs; if (pf) { pf.visible = on; pf.rotation.y += dt * 0.8; for (const [i, c] of pf.children.entries()) { c.position.y = ((this.t * 2.2 + i * 1.3) % this.H); } }
    if (!on) return; const p = this.player; if (!p || p.grounded) return;
    const l = this.playerLocal(); if (!l || Math.hypot(l.x, l.z) > this.R || l.y < -0.5 || l.y > this.H) return;
    const k = l.y > this.H - 1.5 ? (this.H - l.y) / 1.5 : 1; try { p.addExternalVelocity?.({ x: 0, y: this.lift * clamp(k, 0.15, 1), z: 0 }); } catch (e) {}
  }
}
export const sporeLift = M('fern_spore_lift', 'Spore Lift', 'A warm column of drifting spores over a vent: jump or glide into it and it carries you up (gliders soar). Can run on a cycle or a channel', {
  size: [3, 10, 3], tags: ['updraft', 'thermal', 'lift', 'glide', 'vent', 'spores'], camThin: true,
  props: { height: NP('Height (m)', 10, 2, 64, 0.5, 'Top of the column'), radius: NP('Radius (m)', 1.6, 0.5, 8, 0.1, 'Column radius'), lift: NP('Lift (m/s)', 9, 2, 30, 0.5, 'Upward speed it pushes you to'), cycle: NP('Cycle (s)', 0, 0, 30, 0.5, '0 = always on; otherwise on for 60% of each cycle'), channel: CH('Only while channel') },
  buildMesh: (part, kit) => { const H = P(part, 'height', 10, 2, 64), R = P(part, 'radius', 1.6, 0.5, 8); const g = kit.group(); const vent = kit.cyl(R * 0.7, R * 0.9, 0.35, FERN.stoneDark, 12); g.add(vent); const hole = kit.cyl(R * 0.5, R * 0.5, 0.04, 0xf2d24a, 12, { emissive: 0xc8a020 }); hole.position.y = 0.34; g.add(hole);
    const pf = kit.group(); const n = Math.min(24, Math.round(H * 1.2)); for (let i = 0; i < n; i++) { const a = i * 2.4; const s = kit.sphere(0.08, 0xfff0a0, { emissive: 0xb09a30, transparent: true, opacity: 0.8 }); s.castShadow = false; s.position.set(Math.sin(a) * R * 0.6 * ((i % 3) / 3 + 0.3), (i / n) * H, Math.cos(a) * R * 0.6 * ((i % 3) / 3 + 0.3)); pf.add(s); } g.add(pf); g.userData.refs = { puffs: pf }; return g; },
  colliders: (part) => [cyl(P(part, 'radius', 1.6, 0.5, 8) * 0.8, 0.35)], create: (part, ctx) => new SporeLift(part, ctx) });

// ================================================================== Flower Lift (closes round you, rises up its stalk)
class FlowerLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.H = P(part, 'height', 8, 1, 64); this.speed = P(part, 'speed', 2.5, 0.5, 12); this.wait = P(part, 'wait', 1.5, 0, 20); this.st = 'bottom'; this.y = 0; this.stT = 0; this.petal = 1; }
  step(dt) {
    const onPad = this.standing({ hx: 1.1, hz: 1.1, top: 0.45 });
    this.stT += dt;
    switch (this.st) {
      case 'bottom': this.petal = Math.min(1, this.petal + dt * 2); if (onPad && this.stT > 0.4) { this.st = 'close'; this.stT = 0; sfx(this.ctx, 'whoosh', this.pos.clone(), { pitch: 1.3 }); } break;
      case 'close': this.petal = Math.max(0, 1 - this.stT * 2.5); if (this.stT > 0.5) { this.st = 'up'; this.stT = 0; } break;
      case 'up': this.y = Math.min(this.H, this.y + this.speed * dt); if (this.y >= this.H) { this.st = 'top'; this.stT = 0; sfx(this.ctx, 'pop', this.pos.clone(), { pitch: 1.4 }); burst(this.ctx, 'leaf', this.world(0, this.H + 1, 0), { count: 12, speed: 4 }); } break;
      case 'top': this.petal = Math.min(1, this.petal + dt * 2.5); if (this.stT > this.wait && !onPad) { this.st = 'down'; this.stT = 0; } break;
      case 'down': this.petal = Math.max(0.6, this.petal - dt); this.y = Math.max(0, this.y - this.speed * 0.8 * dt); if (this.y <= 0) { this.st = 'bottom'; this.stT = 0; } break;
    }
    for (const pt of this.refs.petals || []) pt.rotation.x = -0.2 - this.petal * 1.0;
  }
}
// the whole entity rises (its pad collider follows the pose and carries the rider); root and stalk are counter-offset so they stay put
class FlowerLiftEntity extends FlowerLift {
  constructor(part, ctx) { super(part, ctx); this.base0 = this.pos.clone(); }
  step(dt) {
    super.step(dt);
    this.setPose(_a.set(this.base0.x, this.base0.y + this.y, this.base0.z), this.yaw);
    const r = this.refs; if (r.root0) r.root0.position.y = -this.y; if (r.stalk) { r.stalk.position.y = -this.y; r.stalk.scale.y = Math.max(0.02, this.y + 0.4); }
  }
}
export const flowerLift = M('fern_flower_lift', 'Canopy Flower Lift', 'A giant bud on a stalk: step on its pad and the petals fold round you while it grows up to the canopy, opens, waits, then sinks back. A natural elevator', {
  size: [2.6, 1.6, 2.6], tags: ['elevator', 'lift', 'flower', 'canopy', 'platform'], props: { height: NP('Rise (m)', 8, 1, 64, 0.5, 'How high it carries you'), speed: NP('Speed (m/s)', 2.5, 0.5, 12, 0.1, 'Rising speed'), wait: NP('Wait at top (s)', 1.5, 0, 20, 0.5, 'Seconds open at the top before sinking') },
  buildMesh: (part, kit) => { const g = kit.group(); const root0 = kit.group(); const rootB = kit.cyl(0.9, 1.2, 0.3, FERN.dark, 10); root0.add(rootB); g.add(root0);
    const stalk = kit.cyl(0.22, 0.28, 1, FERN.jungle, 8); stalk.scale.y = 0.4; g.add(stalk);
    const bloom = kit.group(); const pad = kit.cyl(1.15, 0.9, 0.45, FERN.berry, 14); bloom.add(pad); const pollen = kit.cyl(0.5, 0.5, 0.06, FERN.amber, 12, { emissive: 0x806010 }); pollen.position.y = 0.44; bloom.add(pollen); const petals = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const pv = kit.group(); pv.position.set(Math.sin(a) * 1.05, 0.4, Math.cos(a) * 1.05); pv.rotation.y = a; const pt = kit.blob(0.5, i % 2 ? FERN.berry : 0xff7a8a, undefined, 1, 0.18, 1.6); pt.position.set(0, 0, 0.55); pv.add(pt); pv.rotation.x = -1.2; bloom.add(pv); petals.push(pv); }
    g.add(bloom); g.userData.refs = { bloom, petals, stalk, root0 }; return g; },
  colliders: () => [box(2.2, 0.45, 2.2)], create: (part, ctx) => new FlowerLiftEntity(part, ctx) });

// ================================================================== Lava Flow (hazard volume; rises while its channel is on)
class LavaFlow extends Mech {
  constructor(part, ctx) { super(part, ctx); this.base0 = this.pos.clone(); this.rise = P(part, 'rise', 0, 0, 64); this.speed = P(part, 'speed', 0.6, 0.05, 10); this.ch = str(part, 'channel', ''); this.mode = str(part, 'mode', 'channel', ['channel', 'always', 'cycle']); this.cyc = P(part, 'cycle', 20, 2, 300); this.h = 0; }
  target() { if (!this.rise) return 0; if (this.mode === 'always') return this.rise; if (this.mode === 'cycle') { const u = ((this.ctx.time ?? this.t) % this.cyc) / this.cyc; return this.rise * (u < 0.5 ? u * 2 : 2 - u * 2); } return sig(this.ctx, this.ch) ? this.rise : 0; }
  step(dt) {
    const tg = this.target(); if (this.mode === 'cycle') this.h = tg; else this.h += clamp(tg - this.h, -this.speed * dt, this.speed * dt);
    if (Math.abs(this.pos.y - (this.base0.y + this.h)) > 1e-4) this.setPose(_a.set(this.base0.x, this.base0.y + this.h, this.base0.z), this.yaw);
    const s = this.refs.surf; if (s?.material?.map) s.material.map.offset.y = (this.t * 0.05) % 1;
    if ((this._b = (this._b || 0) - dt) <= 0) { this._b = 0.6; const W = P(this.part, 'width', 6, 1, 64), D = P(this.part, 'depth', 6, 1, 64); burst(this.ctx, 'fire', this.world(((this.t * 7.3) % 1 - 0.5) * W * 0.8, P(this.part, 'thick', 1, 0.2, 8), ((this.t * 3.1) % 1 - 0.5) * D * 0.8), { count: 2 }); }
  }
}
export const lavaFlow = M('fern_lava_flow', 'Lava Flow', 'A pool of molten lava (burns and bounces you out). It can rise: while its channel is on, always, or up and down on a cycle, so a volcano level can chase you upward', {
  size: [6, 1, 6], tags: ['lava', 'hazard', 'rising', 'volcano', 'liquid'], accepts: ['open', 'close'],
  props: { width: NP('Width (m)', 6, 1, 64, 0.5, 'Pool width'), depth: NP('Depth (m)', 6, 1, 64, 0.5, 'Pool depth'), thick: NP('Thickness (m)', 1, 0.2, 8, 0.1, 'Height of the lava body'), rise: NP('Rise (m)', 0, 0, 64, 0.5, 'How far it can rise (0 = never moves)'), mode: SP('Rises', ['channel', 'always', 'cycle'], 'channel', 'Channel: while its channel is on. Always: from the start. Cycle: up and down'), speed: NP('Rise speed (m/s)', 0.6, 0.05, 10, 0.05, 'Rising speed'), cycle: NP('Cycle (s)', 20, 2, 300, 1, 'Seconds per up-and-down (Cycle mode)'), channel: CH('Channel') },
  buildMesh: (part, kit) => { const W = P(part, 'width', 6, 1, 64), D = P(part, 'depth', 6, 1, 64), T = P(part, 'thick', 1, 0.2, 8); const g = kit.group();
    const body = kit.box(W, T * 0.98, D, FERN.lava, { emissive: 0xc83a10, emissiveIntensity: 0.6 }); g.add(body);
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), kit.mat(0xffb02e, { emissive: 0xff6a1a, emissiveIntensity: 0.9 })); surf.position.y = T + 0.005; surf.castShadow = false; g.add(surf);
    const n = Math.min(30, Math.round(W * D / 4)); for (let i = 0; i < n; i++) { const c = kit.blob(0.25 + ((i * 0.37) % 1) * 0.3, FERN.stoneDark, undefined, 1, 0.25, 1); c.position.set(-W / 2 + 0.4 + ((i * 0.618) % 1) * (W - 0.8), T - 0.02, -D / 2 + 0.4 + ((i * 0.41 + 0.2) % 1) * (D - 0.8)); c.castShadow = false; g.add(c); }
    g.userData.refs = { surf }; return g; },
  colliders: (part) => [hazardVolume(P(part, 'width', 6, 1, 64), P(part, 'thick', 1, 0.2, 8) + 0.3, P(part, 'depth', 6, 1, 64), 'lava')], create: (part, ctx) => new LavaFlow(part, ctx) });

// ================================================================== Waterfall Curtain (hides a cave, pushes you down)
class Waterfall extends Mech {
  step(dt) {
    const s = this.refs.sheet; if (s?.material) s.material.opacity = 0.55 + Math.sin(this.t * 7) * 0.05;
    const p = this.player; if (!p) return; const l = this.playerLocal(); const W = P(this.part, 'width', 4, 1, 32), H = P(this.part, 'height', 6, 1, 64);
    if (Math.abs(l.x) < W / 2 && Math.abs(l.z) < 0.7 && l.y > -0.5 && l.y < H) { try { p.addExternalVelocity?.({ x: 0, y: -P(this.part, 'push', 6, 0, 30), z: 0 }); } catch (e) {} if ((this._sp = (this._sp || 0) - dt) <= 0) { this._sp = 0.25; burst(this.ctx, 'splash', p.pos.clone().setY(p.pos.y + 1.2), { count: 4 }); } }
  }
}
export const waterfallCurtain = M('fern_waterfall_curtain', 'Waterfall Curtain', 'A sheet of falling water that hides whatever is behind it (a cave, a vine, a secret). Walking through soaks you and pushes you down; climbing or gliding through it is hard', {
  size: [4, 6, 1], tags: ['waterfall', 'secret', 'water', 'curtain', 'hide'], camThin: true,
  props: { width: NP('Width (m)', 4, 1, 32, 0.5, 'Curtain width'), height: NP('Height (m)', 6, 1, 64, 0.5, 'Drop height'), push: NP('Push down (m/s)', 6, 0, 30, 0.5, 'How hard the water pushes you down') },
  buildMesh: (part, kit) => { const W = P(part, 'width', 4, 1, 32), H = P(part, 'height', 6, 1, 64); const g = kit.group(); const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0), kit.mat(0xbfefff, { transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })); sheet.castShadow = false; g.add(sheet);
    const n = Math.max(3, Math.round(W * 2)); for (let i = 0; i < n; i++) { const st = kit.box(0.08, H, 0.04, 0xffffff, { transparent: true, opacity: 0.5 }); st.position.set(-W / 2 + (i + 0.5) * (W / n), 0, 0.03); st.castShadow = false; g.add(st); }
    const foam = kit.blob(W * 0.35, 0xffffff, { transparent: true, opacity: 0.7 }, 1.5, 0.15, 0.5); foam.castShadow = false; g.add(foam); const lip = kit.box(W + 0.4, 0.3, 0.6, FERN.moss); lip.position.y = H; g.add(lip); g.userData.refs = { sheet }; return g; },
  colliders: (part) => [sensor(P(part, 'width', 4, 1, 32), P(part, 'height', 6, 1, 64), 1.2, [0, 0, 0], { camIgnore: true })], create: (part, ctx) => new Waterfall(part, ctx) });

// ================================================================== Bone Xylophone (step the ribs in order)
class BoneXylophone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.n = Math.round(P(part, 'keys', 5, 2, 9)); this.order = String(str(part, 'order', '13524')).replace(/[^1-9]/g, '').split('').map((c) => +c - 1).filter((i) => i < this.n); if (!this.order.length) this.order = [...Array(this.n).keys()]; this.i = 0; this.last = -1; this.done = false; this.ch = str(part, 'channel', 'A'); this.lit = new Array(this.n).fill(0); }
  step(dt) {
    const p = this.player; const l = p?.grounded ? this.playerLocal() : null; let key = -1;
    if (l && Math.abs(l.z) < 1.1 && l.y > -0.2 && l.y < 0.7) { const k = Math.floor((l.x + this.n * 0.55) / 1.1); if (k >= 0 && k < this.n) key = k; }
    if (key !== this.last && key >= 0 && !this.done) {
      this.lit[key] = 1; sfx(this.ctx, 'bell', this.pos.clone(), { pitch: 0.7 + key * 0.12 });
      if (key === this.order[this.i]) { this.i++; if (this.i >= this.order.length) { this.done = true; setSig(this.ctx, this.ch, true); sfx(this.ctx, 'secret', this.pos.clone()); burst(this.ctx, 'confetti', this.world(0, 1, 0), { count: 24 }); } }
      else { this.i = key === this.order[0] ? 1 : 0; if (this.i === 0) sfx(this.ctx, 'ui_error', this.pos.clone(), { volume: 0.5 }); }
    }
    this.last = key;
    for (let k = 0; k < this.n; k++) { this.lit[k] = Math.max(this.done ? 0.6 : 0, this.lit[k] - dt * 1.5); const m = this.refs.keys?.[k]; if (m) { m.material.emissiveIntensity = this.lit[k]; m.position.y = 0.18 - (k === key ? 0.06 : 0); } }
  }
}
function boneKeyMat(kit) { return kit.mat(FERN.bone, { emissive: FERN.amber, emissiveIntensity: 0 }); }
export const boneXylophone = M('fern_bone_xylophone', 'Bone Xylophone', 'A row of giant rib bones that ring when you step on them. Step them in the right order (the clue is yours to place: a song, a mural, a townsfolk hint) and its channel turns on', {
  size: [6, 0.6, 2.4], tags: ['puzzle', 'music', 'bones', 'order', 'sequence'], emits: ['channelOn'],
  props: { keys: NP('Ribs', 5, 2, 9, 1, 'Number of rib keys'), order: { type: 'text', label: 'Order', default: '13524', tip: 'Key numbers from the left, in the order to step them (e.g. 13524)' }, channel: CH('Channel', 'A') },
  buildMesh: (part, kit) => { const n = Math.round(P(part, 'keys', 5, 2, 9)); const g = kit.group(); const keys = []; for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 2.2 - Math.abs(k - (n - 1) / 2) * 0.12).translate(0, 0.09, 0), boneKeyMat(kit)); m.castShadow = true; m.receiveShadow = true; m.position.set(-n * 0.55 + 0.55 + k * 1.1, 0.18, 0); g.add(m); keys.push(m); const knob = kit.sphere(0.16, FERN.bone); knob.position.set(m.position.x, 0.1, 1.15); g.add(knob); }
    const spine = kit.cyl(0.18, 0.18, n * 1.1 + 0.4, FERN.bone, 8); spine.rotation.z = Math.PI / 2; spine.position.set(n * 0.55 + 0.2, 0.15, -1.15); g.add(spine); g.userData.refs = { keys }; return g; },
  colliders: (part) => [box(Math.round(P(part, 'keys', 5, 2, 9)) * 1.1, 0.36, 2.2)], create: (part, ctx) => new BoneXylophone(part, ctx) });

// ================================================================== Fossil Bridge (bring the bones: a skeleton stands up into a bridge)
class FossilBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.need = Math.round(P(part, 'need', 3, 1, 8)); this.got = 0; this.k = 0; this.ch = str(part, 'channel', ''); this.L = P(part, 'length', 10, 4, 40); }
  step(dt) {
    if (this.got < this.need) {
      for (const e of this.ctx.world?.entitiesInRadius?.(this.pos, 2.4, (e) => e.isProp && e.rec?.id === 'fern_fossil_bone' && !e.held && !e.dead) || []) {
        this.got++; sfx(this.ctx, 'item_get', this.pos.clone(), { pitch: 0.8 + this.got * 0.1 }); burst(this.ctx, 'sparkle', e.pos.clone(), { count: 10, color: FERN.bone }); try { this.ctx.despawn?.(e); } catch (err) {}
        toast(this.ctx, this.got < this.need ? `Fossil bone ${this.got} / ${this.need}` : 'The skeleton stands up!');
        if (this.got >= this.need) { setSig(this.ctx, this.ch, true); try { this.ctx.camera?.shake?.(0.2, 400); } catch (err) {} }
      }
      if (this.ch && sig(this.ctx, this.ch) && this.got < this.need) this.got = this.need;
    }
    const want = this.got >= this.need ? 1 : 0; this.k += clamp(want - this.k, -dt * 0.5, dt * 0.5);
    const s = this.refs.skel; if (s) { s.rotation.z = (1 - this.k) * 1.45; s.position.y = -0.6 * (1 - this.k); }
    const on = this.k > 0.98; if (on !== this._on) { this._on = on; this.setColEnabled(1, on); }
    const pips = this.refs.pips || []; for (const [i, m] of pips.entries()) m.visible = i < this.got;
  }
}
export const fossilBridge = M('fern_fossil_bridge', 'Fossil Bridge', 'A fallen long-necked skeleton by a chasm, missing some bones. Carry Fossil Bones to its pedestal (or turn its channel on): it stands up and its spine becomes a bridge along its facing', {
  size: [3, 3, 10], tier: 1, tags: ['bridge', 'bones', 'fossil', 'puzzle', 'carry', 'signature'],
  props: { need: NP('Bones needed', 3, 1, 8, 1, 'Fossil Bones to bring'), length: NP('Bridge length (m)', 10, 4, 40, 0.5, 'Span along the part\'s facing'), channel: CH('Channel (stands up while on; on when built)') },
  buildMesh: (part, kit) => { const L = P(part, 'length', 10, 4, 40), n = Math.round(P(part, 'need', 3, 1, 8)); const g = kit.group(); const F = F_(kit); const ped = F.panel(1.6, 0.8, 1.6, 'stone', 0.05); ped.position.set(0, 0, -1.4); g.add(ped);
    const pips = []; for (let i = 0; i < n; i++) { const pp = kit.sphere(0.12, FERN.bone, { emissive: FERN.amber, emissiveIntensity: 0.4 }); pp.position.set(-0.5 + (i + 0.5) * (1 / n), 0.8, -1.4); pp.visible = false; g.add(pp); pips.push(pp); }
    const skel = kit.group(); skel.position.set(0, 0, 0); const sp = kit.group(); sp.position.y = 1.4;
    const v = Math.max(6, Math.round(L / 0.8)); for (let i = 0; i < v; i++) { const z = (i + 0.5) * (L / v); const vert = kit.roundedBox(1.4, 0.35, L / v * 0.85, 0.12, FERN.bone); vert.position.set(0, -0.35, z); sp.add(vert); if (i % 2 === 0) for (const sx of [-1, 1]) { const rib = kit.cyl(0.07, 0.05, 1.1, FERN.bone, 5); rib.rotation.z = sx * 2.4; rib.position.set(sx * 0.6, -0.3, z); sp.add(rib); } }
    const skull = kit.blob(0.7, FERN.bone, undefined, 1, 0.8, 1.3); skull.position.set(0, -0.2, L + 0.3); sp.add(skull); skel.add(sp); skel.rotation.z = 1.45; skel.position.y = -0.6; g.add(skel);
    g.userData.refs = { skel, pips }; return g; },
  colliders: (part) => { const L = P(part, 'length', 10, 4, 40); return [box(1.6, 0.8, 1.6, [0, 0, -1.4]), box(1.5, 0.35, L, [0, 1.05, L / 2])]; },
  create: (part, ctx) => { const e = new FossilBridge(part, ctx); try { e.setColEnabled(1, false); } catch (err) {} return e; } });

export const CANOPY_DEFS = [climbVine, vineNet, lianaBars, growVine, quakePlate, spikeFerns, sporeLift, flowerLift, lavaFlow, waterfallCurtain, boneXylophone, fossilBridge];

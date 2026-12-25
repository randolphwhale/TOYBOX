// realm "Emberhold" mechanisms & contraptions: element fonts (Imbue), anvil (Forge), portcullis, drawbridge, spike pit lid,
// rune plate (spell switch), torch brazier (lit by fire -> signal), swinging log trap, magic lift, catapult, ballista,
// arrow wall, banner checkpoint, summoning circle, secret torch lever.
import { pressHere } from '../../input/pressPrompt.js';
import { strikeBtn } from '../../input/strike.js';
import { consumePress } from '../../play/Input.js';
import * as THREE from 'three';
import { Mech, strokeStep, num, bool, str, chan, hurtPlayer, spawnPart, toast, getPlayer, V3, toWorld, capsuleHitsPlayer, chanColor } from '../../parts/mech_util.js';
import { box, cyl, sensor, sensorCyl } from '../../collision/shapes.js';
import { C, R, glowMat, ELEMENT_COLOR, realmState, imbue, installForge } from './common.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const chanProp = (d = 'A') => ({ type: 'select', label: 'Channel', options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d });
const sig = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set?.(ch, on); } catch (e) {} };
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 0, props: {}, ...o, tags: ['realm', ...(o.tags || [])] });
const refs = (g, r) => { g.userData.refs = r; return g; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt / k));

const elOf = (h) => h?.element || (h?.kind === 'fire' ? 'fire' : h?.kind === 'ice' ? 'frost' : h?.kind === 'shock' ? 'storm' : null);

// ================================================================== element fonts (Imbue)
const FONT = { fire: { label: 'Fire Font', c: C.ember, txt: 'Weapon imbued with FIRE: hits ignite!' }, frost: { label: 'Frost Font', c: C.frost, txt: 'Weapon imbued with FROST: hits freeze!' },
  storm: { label: 'Storm Font', c: C.storm, txt: 'Weapon imbued with STORM: hits chain lightning!' }, bloom: { label: 'Bloom Font', c: C.bloom, txt: 'Weapon imbued with BLOOM: hits root foes!' } };
class FontEnt extends Mech {
  constructor(part, ctx, el) { super(part, ctx); this.el = el; this.cd = 0; this.secs = num(part, 'seconds', 30); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const { liquid, orbs } = this.refs;
    if (liquid) liquid.position.y = 1.0 + Math.sin(this.t * 2.5) * 0.02;
    if (orbs) { orbs.rotation.y += dt * 1.2; orbs.position.y = 1.35 + Math.sin(this.t * 1.7) * 0.1; }
    const l = this.playerLocal();
    if (l && this.cd <= 0 && l.x * l.x + l.z * l.z < 1.4 * 1.4 && l.y > -0.3 && l.y < 2.2) {
      this.cd = 2.5; imbue(ctx, this.el, this.secs);
      this.sfx('cast', { pitch: 1.2 }); this.burst('magic', this.world(0, 1.4, 0), { count: 24, color: FONT[this.el].c }); this.burst('ring', this.world(0, 1, 0), { size: 2, color: FONT[this.el].c });
      toast(ctx, ctx.equipment?.active ? FONT[this.el].txt : FONT[this.el].txt.replace('Weapon', 'Your next weapon'));
    }
  }
}
function fontMesh(kit, el) {
  const F = R(kit); const c = FONT[el].c; const g = kit.group();
  const base = kit.cyl(0.75, 0.9, 0.3, F.m(C.stoneDark), 8); base.position.y = 0; g.add(base);
  const stem = kit.cyl(0.32, 0.42, 0.5, F.m(C.stone), 8); stem.position.y = 0.3; g.add(stem);
  const bowl = kit.cyl(0.95, 0.55, 0.3, F.m(C.stone), 12); bowl.position.y = 0.75; g.add(bowl);
  const rim = kit.torus(0.92, 0.08, F.m(C.stoneDark)); rim.geometry.center(); rim.rotation.x = Math.PI / 2; rim.position.y = 1.05; g.add(rim);
  const liquid = kit.cyl(0.86, 0.86, 0.1, glowMat(F, c, 0.9), 16); liquid.position.y = 1.0; g.add(liquid);
  const orbs = kit.group(); orbs.position.y = 1.35; g.add(orbs);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const o = kit.sphere(0.09, glowMat(F, c, 1)); o.position.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); o.castShadow = false; orbs.add(o); }
  // element glyph on the front of the bowl
  const gl = el === 'fire' ? kit.cone(0.14, 0.32, glowMat(F, c, 1), 5) : el === 'frost' ? kit.star(0.18, 0.08, c, { emissive: c, emissiveIntensity: 0.9 }) : el === 'storm' ? kit.box(0.08, 0.32, 0.04, glowMat(F, c, 1)) : kit.blob(0.13, glowMat(F, c, 1), undefined, 1, 1.4, 0.4);
  gl.position.set(0, 0.75, 0.82); if (el === 'storm') gl.rotation.z = 0.5; g.add(gl);
  return refs(g, { liquid, orbs });
}
const fonts = Object.keys(FONT).map((el) => M({
  id: 'realm_font_' + el, label: FONT[el].label, description: `Element font: step in to imbue your weapon with ${el} for 30 s (Imbue & Forge)`, size: [1.9, 1.5, 1.9], tier: el === 'fire' ? 0 : 1, tags: ['imbue', 'font', 'element', el],
  props: { seconds: { type: 'number', label: 'Imbue seconds', default: 30, min: 5, max: 120, step: 5 } },
  buildMesh: (part, kit) => fontMesh(kit, el),
  colliders: () => [cyl(0.9, 0.3), cyl(0.42, 0.8), cyl(0.95, 0.35, [0, 0.75, 0])], // bowl: top 1.1 m, level with the liquid under the rim
  create: (part, ctx) => new FontEnt(part, ctx, el),
}));

// ================================================================== anvil (Forge)
class AnvilEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.msg = 0; installForge(ctx); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; if (this.msg > 0) this.msg -= dt;
    const { hammer, coals } = this.refs;
    if (hammer) hammer.rotation.z = this.cd > 1 ? Math.sin((this.cd - 1) * 25) * 0.6 : damp(hammer.rotation.z, 0, 0.2, dt);
    if (coals) coals.scale.y = 1 + Math.sin(this.t * 6) * 0.08;
    const l = this.playerLocal(); if (!l || l.x * l.x + l.z * l.z > 2.2 * 2.2 || Math.abs(l.y) > 2) return;
    if (this.cd > 0) return;
    const st = realmState(ctx); const act = ctx.equipment?.active;
    if (!act) { if (this.msg <= 0) { this.msg = 4; toast(ctx, 'The Anvil: equip a weapon and bring a Forge Gem to upgrade it'); } return; }
    if (st.gems <= 0) { if (this.msg <= 0) { this.msg = 4; toast(ctx, 'The Anvil needs a Forge Gem'); } return; }
    const lv = (st.forge[act] || 0); if (lv >= 3) { if (this.msg <= 0) { this.msg = 4; toast(ctx, 'This weapon is fully forged (+3)!'); } return; }
    st.gems--; st.forge[act] = lv + 1; this.cd = 1.8;
    this.sfx('clang'); this.sfx('clang', { pitch: 1.3 }); this.burst('ember', this.world(0, 1.2, 0), { count: 26, color: C.ember }); this.burst('sparkle', this.world(0, 1.4, 0), { count: 14, color: C.gold });
    try { ctx.camera?.shake?.(0.12, 200); } catch (e) {}
    toast(ctx, `Forged! Weapon power +${lv + 1}`);
  }
}
const anvil = M({
  id: 'realm_anvil', label: 'Forge Anvil', description: 'Stand here with a Forge Gem to permanently upgrade your active weapon (+1 damage, up to +3)', size: [2.2, 1.6, 1.6], tier: 1, tags: ['forge', 'imbue', 'anvil'],
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const stump = kit.cyl(0.55, 0.65, 0.6, F.m(C.woodDark), 10); g.add(stump);
    const ring = kit.torus(0.6, 0.04, F.m(C.steelDark)); ring.geometry.center(); ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; g.add(ring);
    const foot = F.panel(0.7, 0.2, 0.5, 0x3d3d48, 0.04); foot.position.y = 0.6; g.add(foot);
    const waist = F.panel(0.4, 0.25, 0.35, 0x3d3d48, 0.04); waist.position.y = 0.8; g.add(waist);
    const face = F.panel(1.1, 0.28, 0.5, 0x4d4d5a, 0.06); face.position.y = 1.02; g.add(face);
    const horn = kit.cone(0.2, 0.55, F.m(0x4d4d5a), 8); horn.rotation.z = -Math.PI / 2; horn.position.set(0.8, 1.16, 0); g.add(horn);
    const hammer = kit.group(); hammer.position.set(-0.3, 1.32, 0.05); g.add(hammer);
    const hh = kit.cyl(0.03, 0.03, 0.6, F.m(C.wood), 6); hh.rotation.z = Math.PI / 2; hh.position.x = 0.25; hammer.add(hh);
    const hd = F.panel(0.16, 0.24, 0.16, C.steel, 0.03); hd.position.set(0.55, -0.02, 0); hammer.add(hd);
    // brazier of coals beside it
    const pot = kit.cyl(0.3, 0.22, 0.35, F.m(0x333038), 10); pot.position.set(-0.85, 0, 0.3); g.add(pot);
    const coals = kit.blob(0.24, glowMat(F, C.ember, 1), undefined, 1, 0.5, 1); coals.position.set(-0.85, 0.36, 0.3); g.add(coals);
    const gem = kit.cone(0.09, 0.2, glowMat(F, C.crystal, 0.8), 6); gem.position.set(0.1, 1.17, 0.15); g.add(gem);
    return refs(g, { hammer, coals });
  },
  colliders: () => [cyl(0.6, 0.6), box(1.1, 0.6, 0.5, [0, 0.6, 0])],
  create: (part, ctx) => new AnvilEnt(part, ctx),
});

// ================================================================== portcullis (signal)
class PortcullisEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.inv = bool(part, 'inverted', false); this.sig = sig(ctx, this.channel); this.k = this.want() ? 1 : 0; this._k = -1; this.step(0); }
  want() { return this.sig !== this.inv; }
  onSignal(ch, on) { if (ch === this.channel) { const w = this.want(); this.sig = !!on; if (w !== this.want()) { this.sfx('door', { pitch: 0.7 }); try { this.ctx.camera?.shake?.(0.06, 200); } catch (e) {} } } }
  step(dt) {
    const tgt = this.want() ? 1 : 0; this.k = strokeStep(this.k,tgt,dt,1.4,.35);
    if (this.k === this._k) return; this._k = this.k;
    if (this.refs.grate) this.refs.grate.position.y = this.k * 3.0;
    this.setColEnabled(2, this.k < 0.6);
    if (tgt === 0 && this.k < 0.2) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.6 && Math.abs(l.z) < 0.5 && l.y < 3) this.player.pos.copy(toWorld(this, V3(l.x, l.y, l.z >= 0 ? 0.9 : -0.9))); }
  }
}
const portcullis = M({
  id: 'realm_portcullis', label: 'Portcullis', description: 'Iron gate in a stone arch: rises while its channel is ON (or OFF if inverted)', size: [4.4, 4.4, 1], linkGroup: 'receiver', tags: ['door', 'castle', 'signal'],
  props: { channel: chanProp(), inverted: { type: 'bool', label: 'Inverted', default: false } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const p = F.panel(0.7, 4.0, 1.0, 'stone', 0.06); p.position.x = sx * 1.85; g.add(p); }
    const lin = F.panel(4.4, 0.6, 1.0, 'stone', 0.06); lin.position.y = 3.8; g.add(lin);
    const key = F.panel(0.6, 0.7, 1.05, C.stoneDark, 0.05); key.position.y = 3.75; g.add(key);
    const lampM = kit.sphere(0.12, glowMat(F, chanColor(chan(part)), 1)); lampM.position.set(0, 4.05, 0.55); g.add(lampM);
    const grate = kit.group(); g.add(grate); const im = F.m(0x3d3d48);
    for (let i = -3; i <= 3; i++) { const b = kit.box(0.12, 3.6, 0.12, im); b.position.set(i * 0.43, 1.8, 0); grate.add(b); const sp = kit.cone(0.08, 0.25, im, 4); sp.rotation.x = Math.PI; sp.position.set(i * 0.43, -0.1, 0); grate.add(sp); }
    for (const y of [0.6, 1.8, 3.0]) { const b = kit.box(3.0, 0.12, 0.16, im); b.position.y = y; grate.add(b); }
    return refs(g, { grate });
  },
  colliders: () => [box(0.7, 4.0, 1.0, [-1.85, 0, 0]), box(0.7, 4.0, 1.0, [1.85, 0, 0]), box(3.0, 3.7, 0.3), box(4.4, 0.6, 1.0, [0, 3.8, 0])],
  create: (part, ctx) => new PortcullisEnt(part, ctx),
});

// ================================================================== drawbridge (signal)
class DrawbridgeEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.inv = bool(part, 'startDown', false); this.sig = sig(ctx, this.channel); this.k = this.want() ? 1 : 0; this._k = -1; this.step(0); }
  want() { return this.sig !== this.inv; } // 1 = lowered (walkable)
  onSignal(ch, on) { if (ch === this.channel) { const w = this.want(); this.sig = !!on; if (w !== this.want()) this.sfx('door', { pitch: 0.55 }); } }
  step(dt) {
    const tgt = this.want() ? 1 : 0; const prev = this.k; this.k = strokeStep(prev,tgt,dt,1.6);
    if (this.k === this._k) return; this._k = this.k;
    if (this.refs.deck) this.refs.deck.rotation.x = -(1 - this.k) * Math.PI * 0.5;
    if (this.refs.chains) { const th = -(1 - this.k) * Math.PI * 0.5; const dy = 0.25 - 4 * Math.sin(th) - 4.1, dz = 0.3 + 4 * Math.cos(th) + 0.05; for (const c of this.refs.chains) { c.rotation.x = Math.atan2(-dz, -dy); c.scale.y = Math.hypot(dy, dz) / 4.2; } } // chains stay hooked to mid-deck
    this.setColEnabled(0, this.k > 0.95); this.setColEnabled(1, this.k < 0.5);
    if (prev < 1 && this.k === 1) { this.burst('smoke', this.world(0, 0.2, 7), { count: 10 }); try { this.ctx.camera?.shake?.(0.15, 250); } catch (e) {} this.sfx('land', { pitch: 0.6 }); }
  }
}
const drawbridge = M({
  id: 'realm_drawbridge', label: 'Drawbridge', description: 'Wooden bridge that lowers (8 m forward) while its channel is ON; startDown flips it', size: [4, 4.5, 8.5], linkGroup: 'receiver', tags: ['bridge', 'castle', 'signal'],
  props: { channel: chanProp(), startDown: { type: 'bool', label: 'Lowered when OFF', default: false } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const frame = F.panel(4.2, 0.25, 0.6, 'stone', 0.05); frame.position.set(0, 0, 0); g.add(frame);
    for (const sx of [-1, 1]) { const post = F.panel(0.5, 4.2, 0.6, 'stone', 0.05); post.position.set(sx * 2.1, 0, -0.1); g.add(post); }
    const deck = kit.group(); deck.position.set(0, 0.25, 0.3); g.add(deck); // QA: deck top 0.25 = walkable step from the ground
    for (let i = 0; i < 8; i++) { const pl = F.panel(3.6, 0.22, 0.98, i % 2 ? C.wood : 0x9a6a3a, 0.03); pl.position.set(0, -0.11, 0.5 + i * 1.0); deck.add(pl); }
    for (const sx of [-1, 1]) { const rail = kit.box(0.14, 0.14, 8, F.m(0x3d3d48)); rail.position.set(sx * 1.6, 0.06, 4); deck.add(rail); }
    const chains = [];
    for (const sx of [-1, 1]) { const pv = kit.group(); pv.position.set(sx * 1.85, 4.1, -0.05); const link = kit.cyl(0.04, 0.04, 4.2, F.m(0x6d7382), 4); link.position.y = -4.2; pv.add(link); pv.rotation.x = Math.atan2(-4.35, 3.85); pv.scale.y = Math.hypot(4.35, 3.85) / 4.2; g.add(pv); chains.push(pv); }
    return refs(g, { deck, chains });
  },
  colliders: () => [box(3.6, 0.3, 8, [0, -0.05, 4.3]), box(3.6, 8, 0.22, [0, 0.25, 0.3]), box(4.2, 0.25, 0.6), ...[-2.1, 2.1].map(x => box(0.5, 4.2, 0.6, [x, 0, -0.1]))],
  create: (part, ctx) => new DrawbridgeEnt(part, ctx),
});

// ================================================================== spike pit lid (timed / signal)
class SpikeLidEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.period = num(part, 'period', 3); this.channel = str(part, 'channel', ''); this.open = 0; this.phase = num(part, 'offset', 0); }
  step(dt) {
    const want = this.channel ? sig(this.ctx, this.channel) : ((this.t + this.phase) % (this.period * 2)) > this.period;
    const prev = this.open; this.open = damp(this.open, want ? 1 : 0, 0.08, dt);
    if (prev < 0.5 && this.open >= 0.5) this.sfx('door', { pitch: 1.6 });
    const { lidL, lidR, spikes } = this.refs;
    if (lidL) lidL.rotation.z = this.open * 1.6; if (lidR) lidR.rotation.z = -this.open * 1.6;
    if (spikes) spikes.position.y = -0.3 + this.open * 0.5;
    this.setColEnabled(1, this.open < 0.4); this.setColEnabled(2, this.open < 0.4);
    if (this.open > 0.6) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.0 && Math.abs(l.z) < 1.0 && l.y < 1.0 && l.y > -0.2) { if (hurtPlayer(this.ctx, this.pos)) this.player.bounce?.(13); } }
  }
}
const spikeLid = M({
  id: 'realm_spike_pit', label: 'Spike Pit Lid', description: 'Raised stone pit (1.2 m) whose trapdoor lid flips open on a timer (or channel) over spikes', size: [2.4, 1.2, 2.4], tags: ['trap', 'hazard', 'dungeon'],
  props: { period: { type: 'number', label: 'Period (s)', default: 3, min: 0.5, max: 20, step: 0.5 }, offset: { type: 'number', label: 'Offset (s)', default: 0, min: 0, max: 20, step: 0.5 }, channel: { type: 'select', label: 'Channel (empty = timer)', options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '' } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    for (const [x, z, w, d] of [[0, 1.1, 2.4, 0.2], [0, -1.1, 2.4, 0.2], [1.1, 0, 0.2, 2.0], [-1.1, 0, 0.2, 2.0]]) { const f = F.panel(w, 1.2, d, 'stone', 0.03); f.position.set(x, 0, z); g.add(f); }
    const pit = kit.box(2.0, 0.05, 2.0, F.m(0x1d1a24)); pit.position.y = 0.02; g.add(pit);
    const spikes = kit.group(); g.add(spikes);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const s = kit.cone(0.13, 0.5, F.m(C.steel), 5); s.position.set(-0.7 + i * 0.47, 0.25, -0.7 + j * 0.47); spikes.add(s); }
    const lidL = kit.group(); lidL.position.set(-1.0, 1.2, 0); g.add(lidL); const lidR = kit.group(); lidR.position.set(1.0, 1.2, 0); g.add(lidR);
    for (const [grp, sx] of [[lidL, 1], [lidR, -1]]) { const p = F.panel(1.0, 0.16, 2.0, C.wood, 0.03); p.position.set(sx * 0.5, -0.16, 0); grp.add(p); const b = kit.box(0.9, 0.04, 0.12, F.m(0x3d3d48)); b.position.set(sx * 0.5, 0.01, 0.6); grp.add(b); const b2 = b.clone(); b2.position.z = -0.6; grp.add(b2); }
    return refs(g, { lidL, lidR, spikes });
  },
  colliders: () => [box(2.4, 1.2, 0.2, [0, 0, 1.1]), box(1.0, 0.16, 2.0, [-0.5, 1.04, 0]), box(1.0, 0.16, 2.0, [0.5, 1.04, 0]), box(2.4, 1.2, 0.2, [0, 0, -1.1]), box(0.2, 1.2, 2.0, [1.1, 0, 0]), box(0.2, 1.2, 2.0, [-1.1, 0, 0])],
  create: (part, ctx) => new SpikeLidEnt(part, ctx),
});

// ================================================================== rune plate (spell switch) + brazier (fire switch)
class RuneSwitch extends Mech {
  constructor(part, ctx, mode) { super(part, ctx); this.mode = mode; this.channel = chan(part); this.on = sig(ctx, this.channel); this.k = this.on ? 1 : 0; this._lit = null; this.lastEl = null; }
  onSignal(ch, on) { if (ch === this.channel) this.on = !!on; }
  accept(h) { const el = elOf(h); return this.mode === 'brazier' ? (el === 'fire' ? 'on' : el === 'frost' ? 'off' : null) : (h.kind === 'magic' || el ? 'toggle' : null); }
  onHit(hit) { this.react(hit); }
  // projectiles reach us through projectileKit's static-hit hook: an accepted spell / element shot is consumed here
  onProjectileHit(pr, info) { const h = info?.hit || pr?.rec?.hit; if (!h || !this.accept(h)) return false; this.react(h); return true; }
  react(h) {
    const a = this.accept(h || {}); if (!a || (this.cool ?? 0) > this.t) return; this.cool = this.t + 0.6;
    const want = a === 'toggle' ? !this.on : a === 'on';
    if (want === this.on) return;
    setSig(this.ctx, this.channel, want); this.on = want; this.lastEl = elOf(h);
    this.sfx(want ? (this.mode === 'brazier' ? 'fire' : 'cast') : 'switch', { pitch: want ? 1 : 0.7 });
    this.burst(this.mode === 'brazier' ? (want ? 'ember' : 'smoke') : 'magic', this.world(0, this.mode === 'brazier' ? 1.6 : 0.4, 0), { count: 18, color: this.mode === 'brazier' ? C.ember : C.crystal });
  }
  step(dt) {
    this.k = damp(this.k, this.on ? 1 : 0, 0.15, dt);
    const { flame, glyph, ring } = this.refs;
    if (flame) { flame.visible = this.k > 0.05; flame.scale.set(this.k, this.k * (1 + Math.sin(this.t * 13) * 0.12), this.k); }
    if (glyph) glyph.rotation.y += dt * (0.3 + this.k * 2);
    const gem = this.refs.gem; if (gem) { gem.rotation.y += dt * (0.8 + this.k * 3); gem.position.y = 1.35 + Math.sin(this.t * 2) * 0.08 + this.k * 0.15; }
    const lit = this.on; if (lit !== this._lit && ring) { this._lit = lit; ring.material = lit ? glowMat(R(this.ctx.kit), this.mode === 'brazier' ? C.ember : C.crystal, 1) : R(this.ctx.kit).m(C.stoneDark); }
  }
}
const runePlate = M({
  id: 'realm_rune_plate', label: 'Rune Plate', description: 'Rune plate with a hovering crystal: toggles its channel when struck by any spell or elemental hit', size: [2, 1.9, 2], linkGroup: 'switch', tags: ['switch', 'magic', 'signal', 'puzzle'],
  props: { channel: chanProp() },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    g.add(F.panel(2, 0.25, 2, 'stone', 0.06));
    const ring = kit.torus(0.7, 0.07, F.m(C.stoneDark)); ring.geometry.center(); ring.rotation.x = Math.PI / 2; ring.position.y = 0.27; g.add(ring);
    const glyph = kit.group(); glyph.position.y = 0.28; g.add(glyph);
    for (let i = 0; i < 3; i++) { const b = kit.box(1.0, 0.03, 0.08, glowMat(F, C.crystal, 0.6)); b.rotation.y = (i / 3) * Math.PI; glyph.add(b); }
    const c = kit.cyl(0.12, 0.12, 0.05, glowMat(F, chanColor(chan(part)), 0.9), 10); c.position.y = 0.29; g.add(c);
    // hovering rune crystal: the spell target (shots fly at chest height, so they strike this, not the flat plate)
    const gem = kit.group(); gem.position.y = 1.35; g.add(gem);
    const up = kit.cone(0.3, 0.55, glowMat(F, C.crystal, 0.8), 5); up.castShadow = false; gem.add(up);
    const dn = kit.cone(0.3, 0.45, glowMat(F, C.crystal, 0.8), 5); dn.rotation.x = Math.PI; dn.castShadow = false; gem.add(dn);
    return refs(g, { ring, glyph, gem });
  },
  colliders: () => [box(2, 0.25, 2), cyl(0.32, 1.0, [0, 0.9, 0])],
  create: (part, ctx) => new RuneSwitch(part, ctx, 'rune'),
});
const brazier = M({
  id: 'realm_brazier', label: 'Torch Brazier', description: 'Iron brazier: light it with fire (fireball, fire arrow, fire-imbued blade) to turn its channel ON; frost puts it out', size: [1.2, 1.9, 1.2], linkGroup: 'switch', tags: ['switch', 'fire', 'signal', 'puzzle', 'light'],
  props: { channel: chanProp() },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group(); const im = F.m(0x3d3d48);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const leg = kit.cyl(0.05, 0.06, 1.3, im, 5); leg.position.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3); leg.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); g.add(leg); }
    const bowl = kit.cyl(0.55, 0.3, 0.35, im, 10); bowl.position.y = 1.15; g.add(bowl);
    const ring = kit.torus(0.55, 0.05, F.m(C.stoneDark)); ring.geometry.center(); ring.rotation.x = Math.PI / 2; ring.position.y = 1.5; g.add(ring);
    const coal = kit.blob(0.35, F.m(0x2a2224), undefined, 1, 0.4, 1); coal.position.y = 1.45; g.add(coal);
    const flame = kit.group(); flame.position.y = 1.5; g.add(flame);
    const f1 = kit.cone(0.38, 0.9, glowMat(F, C.ember, 1), 7); f1.castShadow = false; flame.add(f1);
    const f2 = kit.cone(0.22, 0.6, glowMat(F, C.flame, 1.2), 6); f2.position.y = 0.05; f2.castShadow = false; flame.add(f2);
    const lampM = kit.sphere(0.07, glowMat(F, chanColor(chan(part)), 1)); lampM.position.set(0, 1.2, 0.55); g.add(lampM);
    return refs(g, { flame, ring });
  },
  colliders: () => [cyl(0.55, 1.55)],
  create: (part, ctx) => new RuneSwitch(part, ctx, 'brazier'),
});

// ================================================================== swinging log trap
class SwingLogEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.amp = (num(part, 'angle', 70) * Math.PI) / 180; this.speed = num(part, 'speed', 1.6); this.phase = num(part, 'offset', 0); this.a = V3(); this.b = V3(); }
  step(dt, ctx) {
    const ang = Math.sin((this.t + this.phase) * this.speed) * this.amp;
    if (this.refs.arm) this.refs.arm.rotation.z = ang;
    // log centre (local) hanging 3.6 m below the pivot at y=5.2, axis along local z
    const lx = Math.sin(ang) * 3.6, ly = 5.2 - Math.cos(ang) * 3.6;
    toWorld(this, _a.set(lx, ly, -1.1), this.a); toWorld(this, _b.set(lx, ly, 1.1), this.b);
    if (capsuleHitsPlayer(ctx, this.a, this.b, 0.45)) { const p = getPlayer(ctx); if (p && hurtPlayer(ctx, this.world(0, 5.2, 0))) { const s = Math.cos((this.t + this.phase) * this.speed) >= 0 ? 1 : -1; const d = toWorld(this, _a.set(s * 12, 6, 0)).sub(this.pos); p.launch?.(d, { lockMs: 300 }); } }
  }
}
const swingLog = M({
  id: 'realm_swing_log', label: 'Swinging Log Trap', description: 'Heavy spiked log swinging from a gallows beam: knocks you flying', size: [2.6, 5.6, 3], tags: ['trap', 'hazard'],
  props: { angle: { type: 'number', label: 'Swing angle', default: 70, min: 10, max: 85 }, speed: { type: 'number', label: 'Speed', default: 1.6, min: 0.3, max: 5, step: 0.1 }, offset: { type: 'number', label: 'Offset (s)', default: 0, min: 0, max: 10, step: 0.25 } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    for (const sz of [-1.3, 1.3]) { const p = kit.cyl(0.14, 0.17, 5.4, F.m(C.woodDark), 6); p.position.set(0, 0, sz); g.add(p); }
    const beam = kit.cyl(0.13, 0.13, 2.9, F.m(C.wood), 6); beam.rotation.x = Math.PI / 2; beam.position.y = 5.25; g.add(beam);
    const arm = kit.group(); arm.position.y = 5.2; g.add(arm);
    for (const sz of [-0.7, 0.7]) { const r = kit.cyl(0.03, 0.03, 3.4, F.m(C.straw), 4); r.position.set(0, -1.7, sz); arm.add(r); }
    const log = kit.cyl(0.42, 0.42, 2.2, F.m(0x7a5030), 10); log.rotation.x = Math.PI / 2; log.position.y = -3.6; arm.add(log);
    for (const sz of [-1.1, 1.1]) { const end = kit.cyl(0.36, 0.36, 0.03, F.m(C.straw), 10); end.rotation.x = Math.PI / 2; end.position.set(0, -3.6, sz); arm.add(end); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = kit.cone(0.08, 0.32, F.m(C.steel), 4); s.position.set(Math.cos(a) * 0.5, -3.6 + Math.sin(a) * 0.5, (i % 2 ? 0.5 : -0.5)); s.rotation.z = a - Math.PI / 2; arm.add(s); }
    return refs(g, { arm });
  },
  colliders: () => [cyl(0.17, 5.4, [0, 0, -1.3]), cyl(0.17, 5.4, [0, 0, 1.3])],
  create: (part, ctx) => new SwingLogEnt(part, ctx),
});

// ================================================================== magic lift (rides up when stood on, or by signal)
class MagicLiftEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.h = num(part, 'height', 6); this.channel = str(part, 'channel', ''); this.k = 0; this.wait = 0; this.base = this.pos.clone(); this._p = V3(); }
  step(dt, ctx) {
    const on = this.standing({ hx: 1.3, hz: 1.3, top: 0.4 });
    if (on) this.wait = 1.2; else if (this.wait > 0) this.wait -= dt;
    const want = this.channel ? sig(ctx, this.channel) : this.wait > 0;
    const prev = this.k; this.k = want ? Math.min(1, this.k + dt * 2.2 / Math.max(1, this.h) * 2) : Math.max(0, this.k - dt * 1.6 / Math.max(1, this.h) * 2);
    if (prev !== this.k) { const e = this.k * this.k * (3 - 2 * this.k); this._p.copy(this.base); this._p.y += e * this.h; this.setPose(this._p, this.yaw); }
    if (this.refs.runes) this.refs.runes.rotation.y += dt * (0.5 + (want ? 2 : 0));
    if (want && ((this.t * 6) | 0) !== (((this.t - dt) * 6) | 0)) this.burst('magic', this.world(0, -0.1, 0), { count: 3, color: C.purpleLight });
  }
}
const magicLift = M({
  id: 'realm_magic_lift', label: 'Magic Lift', description: 'Floating rune disc: rises when you stand on it (or while its channel is ON)', size: [2.8, 0.5, 2.8], tags: ['lift', 'platform', 'magic'],
  props: { height: { type: 'number', label: 'Rise height', default: 6, min: 1, max: 30, step: 0.5 }, channel: { type: 'select', label: 'Channel (empty = ride)', options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '' } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const disc = kit.cyl(1.4, 1.2, 0.35, F.m(C.stone), 16); g.add(disc);
    const top = kit.cyl(1.25, 1.25, 0.04, F.m(C.purple), 16); top.position.y = 0.35; g.add(top);
    const runes = kit.group(); runes.position.y = 0.38; g.add(runes);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const r = kit.box(0.2, 0.03, 0.08, glowMat(F, C.purpleLight, 0.9)); r.position.set(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95); r.rotation.y = a; runes.add(r); }
    const under = kit.cone(0.8, 0.6, glowMat(F, C.purpleLight, 0.5), 12); under.rotation.x = Math.PI; under.position.y = -0.3; under.castShadow = false; g.add(under);
    return refs(g, { runes });
  },
  colliders: () => [cyl(1.4, 0.38)],
  create: (part, ctx) => new MagicLiftEnt(part, ctx),
});

// ================================================================== catapult (launches the player)
class CatapultEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 22); this.pitch = (num(part, 'pitch', 50) * Math.PI) / 180; this.st = 0; this.k = 0; this.armT = 0; }
  step(dt, ctx) {
    const { arm } = this.refs; const l = this.playerLocal();
    const inCup = l && Math.abs(l.x) < 0.8 && l.z < -0.9 && l.z > -2.6 && l.y > -0.3 && l.y < 2.2;
    if (this.st === 0 && inCup) { this.st = 1; this.armT = 0.7; this.sfx('switch', { pitch: 0.6 }); }
    if (this.st === 1) { this.armT -= dt; if (!inCup) this.st = 0; else if (this.armT <= 0) {
      const p = getPlayer(ctx); if (p) { const h = Math.cos(this.pitch) * this.power; const d = toWorld(this, _a.set(0, 0, h)).sub(this.pos); d.y = Math.sin(this.pitch) * this.power; p.pos.copy(this.world(0, 2.4, -0.6)); p.launch?.(d, { lockMs: 450 }); }
      this.st = 2; this.k = 0; this.sfx('thrust'); this.sfx('whoosh'); this.burst('leaf', this.world(0, 2, -1), { count: 10 }); try { ctx.camera?.shake?.(0.15, 200); } catch (e) {}
    } }
    if (this.st === 2) { this.k = Math.min(1, this.k + dt * 8); if (this.k >= 1) { this.st = 3; this.armT = 1.2; } }
    if (this.st === 3) { this.armT -= dt; this.k = Math.max(0, this.armT / 1.2); if (this.armT <= 0) this.st = 0; }
    if (arm) arm.rotation.x = -0.35 + this.k * 1.6 - (this.st === 1 ? 0.1 * Math.sin(this.t * 40) * 0.2 : 0);
  }
}
const catapult = M({
  id: 'realm_catapult', label: 'Catapult', description: 'Climb into the bucket and get flung forward! (power / pitch props)', size: [2.4, 2.6, 4], tier: 1, tags: ['launcher', 'siege'],
  props: { power: { type: 'number', label: 'Power', default: 22, min: 8, max: 45 }, pitch: { type: 'number', label: 'Pitch (deg)', default: 50, min: 15, max: 80 } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    for (const sx of [-1, 1]) { const rail = F.panel(0.25, 0.3, 3.6, C.wood, 0.04); rail.position.set(sx * 0.9, 0.4, 0); g.add(rail); for (const z of [-1.3, 1.3]) { const w = kit.torus(0.38, 0.08, F.m(C.woodDark)); w.rotation.y = Math.PI / 2; w.position.set(sx * 1.1, 0, z); g.add(w); } }
    for (const sx of [-1, 1]) { const up = kit.box(0.2, 1.6, 0.2, F.m(C.woodDark)); up.position.set(sx * 0.8, 0.7, 0.6); g.add(up); }
    const bar = kit.cyl(0.1, 0.1, 1.8, F.m(C.wood), 6); bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.1, 0.6); g.add(bar);
    const arm = kit.group(); arm.position.set(0, 0.75, 0.6); g.add(arm);
    const beam = kit.box(0.24, 0.2, 2.8, F.m(C.wood)); beam.position.z = -1.3; arm.add(beam);
    const cup = kit.cyl(0.65, 0.45, 0.45, F.m(C.woodDark), 10); cup.position.set(0, 0.2, -2.6); arm.add(cup);
    const rope = kit.torus(0.2, 0.06, F.m(C.straw)); rope.geometry.center(); rope.position.set(0, 0, 0); arm.add(rope);
    return refs(g, { arm });
  },
  colliders: () => [box(0.25, 0.55, 3.6, [-0.9, 0.25, 0]), box(0.25, 0.55, 3.6, [0.9, 0.25, 0])],
  create: (part, ctx) => new CatapultEnt(part, ctx),
});

// ================================================================== ballista (stand behind it, attack to fire) + arrow wall
class BallistaEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.channel = str(part, 'channel', ''); this.recoil = 0; this.auto = num(part, 'autoRate', 0); this.autoT = 0; }
  fire() {
    this.cd = 1.1; this.recoil = 1; const dir = toWorld(this, _a.set(0, 0.04, 1)).sub(this.pos).normalize();
    try { this.ctx.combat?.fire?.('realm_ballista_bolt', { from: this.world(0, 1.35, 1.6), dir: dir.clone(), owner: this.ctx.player }); } catch (e) {}
    this.sfx('bow', { pitch: 0.6 }); this.burst('smoke', this.world(0, 1.35, 1.5), { count: 4 });
  }
  onSignal(ch, on) { if (this.channel && ch === this.channel && on && this.cd <= 0) this.fire(); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; this.recoil = damp(this.recoil, 0, 0.15, dt);
    if (this.refs.bow) this.refs.bow.position.z = 1.0 - this.recoil * 0.25;
    if (this.auto > 0 && (this.autoT -= dt) <= 0) { this.autoT = this.auto; this.fire(); }
    const l = this.playerLocal();
    if (l && l.z < -0.4 && l.z > -2.2 && Math.abs(l.x) < 1.2 && Math.abs(l.y) < 1.2) {
      if (this.cd <= 0) pressHere(ctx, this, 'Fire');
      const inp = ctx.input || {}; if ((strikeBtn(inp)?.pressed || inp.action?.pressed) && this.cd <= 0) { consumePress(inp); consumePress(inp, 'attack'); consumePress(inp, 'spin'); this.fire(); }
    }
  }
}
const ballista = M({
  id: 'realm_ballista', label: 'Ballista', description: 'Giant crossbow: stand behind it and press attack to fire a piercing bolt (or fire on channel / autoRate)', size: [2.4, 1.8, 3.2], tier: 1, tags: ['siege', 'turret', 'weapon'],
  props: { channel: { type: 'select', label: 'Fire on channel', options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '' }, autoRate: { type: 'number', label: 'Auto-fire every (s, 0 = off)', default: 0, min: 0, max: 20, step: 0.5 } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const base = kit.cyl(0.6, 0.75, 0.5, F.m(C.stoneDark), 8); g.add(base);
    const post = kit.cyl(0.18, 0.22, 0.7, F.m(C.woodDark), 8); post.position.y = 0.5; g.add(post);
    const stock = F.panel(0.4, 0.25, 2.6, C.wood, 0.04); stock.position.set(0, 1.15, 0.2); g.add(stock);
    const bow = kit.group(); bow.position.set(0, 1.3, 1.0); g.add(bow);
    for (const sx of [-1, 1]) { const limb = kit.box(1.2, 0.14, 0.14, F.m(C.woodDark)); limb.position.set(sx * 0.6, 0, -sx * 0); limb.rotation.y = sx * 0.35; bow.add(limb); }
    const str_ = kit.box(2.1, 0.03, 0.03, F.m(C.cream)); str_.position.z = -0.4; bow.add(str_);
    const bolt = kit.cyl(0.05, 0.05, 1.8, F.m(C.wood), 5); bolt.rotation.x = Math.PI / 2; bolt.position.set(0, 1.38, 0.6); g.add(bolt);
    const tip = kit.cone(0.1, 0.25, F.m(C.steel), 4); tip.rotation.x = Math.PI / 2; tip.position.set(0, 1.38, 1.6); g.add(tip);
    const crank = kit.torus(0.18, 0.04, F.m(C.steelDark)); crank.rotation.y = Math.PI / 2; crank.position.set(0.28, 1.1, -0.9); g.add(crank);
    return refs(g, { bow });
  },
  colliders: () => [cyl(0.75, 0.5), box(0.4, 0.5, 2.6, [0, 1.0, 0.2])],
  create: (part, ctx) => new BallistaEnt(part, ctx),
});
class ArrowWallEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.rate = num(part, 'rate', 2); this.channel = str(part, 'channel', ''); this.tm = num(part, 'offset', 0); this.range = num(part, 'range', 14); }
  shoot() { for (const x of [-0.6, 0.6]) { const dir = toWorld(this, _a.set(0, 0, 1)).sub(this.pos).normalize(); try { this.ctx.combat?.fire?.('realm_foe_arrow', { from: this.world(x, 1.2, 0.5), dir: dir.clone(), owner: this }); } catch (e) {} } this.sfx('bow', { pitch: 1.2 }); }
  step(dt, ctx) {
    const l = this.playerLocal(); const near = l && l.z > 0 && l.z < this.range && Math.abs(l.x) < 4;
    const go = this.channel ? sig(ctx, this.channel) : near;
    if (!go) { this.tm = Math.min(this.tm, 0.4); return; }
    if ((this.tm -= dt) <= 0) { this.tm = this.rate; this.shoot(); }
  }
}
const arrowWall = M({
  id: 'realm_arrow_wall', label: 'Arrow Wall', description: 'Carved wall that looses arrows down a corridor when you walk in front (or while its channel is ON)', size: [2.4, 2.6, 1], tags: ['trap', 'hazard', 'dungeon', 'shooter'],
  props: { rate: { type: 'number', label: 'Rate (s)', default: 2, min: 0.4, max: 10, step: 0.1 }, range: { type: 'number', label: 'Range', default: 14, min: 4, max: 40 }, offset: { type: 'number', label: 'Offset (s)', default: 0, min: 0, max: 5, step: 0.1 }, channel: { type: 'select', label: 'Channel (empty = proximity)', options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '' } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group(); g.add(F.panel(2.4, 2.6, 1, 'stone', 0.06));
    const face = kit.blob(0.55, F.m(C.stoneDark), undefined, 1, 1, 0.3); face.position.set(0, 1.6, 0.5); g.add(face);
    for (const sx of [-1, 1]) { const e = kit.sphere(0.09, glowMat(F, C.red, 1)); e.position.set(sx * 0.2, 1.75, 0.62); g.add(e); const h = kit.cyl(0.1, 0.1, 0.06, F.m(0x1d1a24), 8); h.rotation.x = Math.PI / 2; h.position.set(sx * 0.6, 1.2, 0.5); g.add(h); }
    return g;
  },
  colliders: () => [box(2.4, 2.6, 1)],
  create: (part, ctx) => new ArrowWallEnt(part, ctx),
});

// ================================================================== banner checkpoint, secret torch lever, summoning circle
class BannerCP extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.k = 0; }
  step(dt, ctx) {
    if (!this.on) { const l = this.playerLocal(); if (l && l.x * l.x + l.z * l.z < 1.5 * 1.5 && l.y > -0.5 && l.y < 3) {
      this.on = true; try { ctx.game?.setCheckpoint?.(this.pos.clone(), this.yaw); } catch (e) {}
      this.sfx('checkpoint'); this.sfx('cheer'); this.burst('confetti', this.world(0, 3, 0), { count: 24 }); toast(ctx, 'Banner raised! Checkpoint saved');
    } }
    if (this.on && this.k < 1) this.k = Math.min(1, this.k + dt * 1.5);
    const { flag, cloth } = this.refs; if (flag) flag.position.y = 0.8 + this.k * 2.2;
    if (cloth) cloth.rotation.y = Math.sin(this.t * 4) * (this.on ? 0.25 : 0.06);
    if (this.on && cloth && !this._recol) { this._recol = true; cloth.traverse((o) => { if (o.isMesh && o.userData.dye) o.material = R(ctx.kit).m(C.purple); }); }
  }
}
const bannerCP = M({
  id: 'realm_banner_checkpoint', label: 'Banner Checkpoint', description: 'Banner pole: touch it to raise the Emberhold colours and save your respawn point', size: [1.2, 3.8, 1.2], category: 'items', tags: ['checkpoint', 'banner'],
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const base = kit.cyl(0.5, 0.6, 0.25, F.m(C.stoneDark), 8); g.add(base);
    const pole = kit.cyl(0.06, 0.07, 3.6, F.m(C.wood), 6); pole.position.y = 0.2; g.add(pole);
    const knob = kit.sphere(0.12, F.m(C.gold)); knob.position.y = 3.85; g.add(knob);
    const flag = kit.group(); g.add(flag); const cloth = kit.group(); flag.add(cloth);
    const c = kit.box(0.04, 0.8, 0.9, F.m(0x9a9080)); c.position.set(0, 0, 0.5); c.userData.dye = true; cloth.add(c);
    const em = kit.sphere(0.14, glowMat(F, C.ember, 0.8)); em.scale.x = 0.3; em.position.set(0.03, 0, 0.5); cloth.add(em);
    return refs(g, { flag, cloth });
  },
  colliders: () => [cyl(0.55, 0.25), sensorCyl(1.2, 3)],
  create: (part, ctx) => new BannerCP(part, ctx),
});
class TorchLeverEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.on = sig(ctx, this.channel); this.near = false; this.k = this.on ? 1 : 0; }
  onSignal(ch, on) { if (ch === this.channel) this.on = !!on; }
  onHit() { this.pull(); }
  pull() { if ((this.cool ?? 0) > this.t) return; this.cool = this.t + 0.8; setSig(this.ctx, this.channel, !this.on); this.on = !this.on; this.sfx('switch', { pitch: 0.8 }); this.sfx('door', { pitch: 1.4 }); }
  step(dt, ctx) {
    const l = this.playerLocal(); const near = l && Math.abs(l.x) < 0.9 && l.z > 0 && l.z < 1.4 && l.y > -1 && l.y < 2.5;
    if (near && !this.near) this.pull(); this.near = near;
    this.k = damp(this.k, this.on ? 1 : 0, 0.1, dt); if (this.refs.torch) this.refs.torch.rotation.x = this.k * 0.8;
    if (this.refs.fl) this.refs.fl.scale.y = 1 + Math.sin(this.t * 12) * 0.15;
  }
}
const torchLever = M({
  id: 'realm_secret_torch', label: 'Secret Torch Lever', description: 'Wall sconce: tug the torch (walk into it or hit it) to toggle a hidden passage channel', size: [1, 2.4, 0.8], linkGroup: 'switch', tags: ['switch', 'secret', 'signal', 'light'],
  props: { channel: chanProp() },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group(); const plate = F.panel(0.8, 0.9, 0.12, C.stoneDark, 0.04); plate.position.y = 1.2; g.add(plate);
    const torch = kit.group(); torch.position.set(0, 1.5, 0.12); g.add(torch);
    const h = kit.cyl(0.05, 0.07, 0.7, F.m(C.wood), 6); h.position.y = 0; h.rotation.x = -0.3; torch.add(h);
    const cup = kit.cyl(0.13, 0.08, 0.15, F.m(0x3d3d48), 8); cup.position.set(0, 0.68, 0.2); torch.add(cup);
    const fl = kit.cone(0.12, 0.35, glowMat(F, C.ember, 1.2), 6); fl.position.set(0, 0.78, 0.2); fl.castShadow = false; torch.add(fl);
    const lampM = kit.sphere(0.06, glowMat(F, chanColor(chan(part)), 1)); lampM.position.set(0, 0.85, 0.08); g.add(lampM);
    return refs(g, { torch, fl });
  },
  colliders: () => [box(0.8, 0.9, 0.12, [0, 0.75, 0])],
  create: (part, ctx) => new TorchLeverEnt(part, ctx),
});
const SUMMON_ENEMIES = ['realm_gobbin', 'realm_bone_rattler', 'realm_hex_imp', 'realm_bog_slime', 'realm_squire_tin', 'realm_bat_swarm', 'realm_archer_reed'];
class SummonCircleEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.type = str(part, 'enemy', 'realm_gobbin', SUMMON_ENEMIES); this.max = num(part, 'count', 3); this.interval = num(part, 'interval', 4); this.total = num(part, 'total', 6); this.spawned = 0; this.live = []; this.tm = 1.5; this.ritual = 0; this.done = false; }
  step(dt, ctx) {
    const { ring, runes } = this.refs; if (runes) runes.rotation.y += dt * (this.ritual > 0 ? 3 : 0.4);
    if (this.done) { if (ring && !this._off) { this._off = true; ring.material = R(ctx.kit).m(C.stoneDark); } return; }
    const p = getPlayer(ctx); if (!p) return;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (d > 18) return;
    this.live = this.live.filter((e) => e && e.alive !== false && !e.dead);
    if (this.spawned >= this.total && this.live.length === 0) { this.done = true; this.sfx('unlock'); this.burst('sparkle', this.world(0, 1, 0), { count: 30, color: C.gold }); toast(ctx, 'The summoning circle falls silent'); const ch = str(this.part, 'channel', ''); if (ch) setSig(ctx, ch, true); return; }
    if (this.live.length < this.max && this.spawned < this.total) {
      if (this.ritual > 0) { this.ritual -= dt; if (this.ritual <= 0) { const a = Math.random() * Math.PI * 2; const e = spawnPart(ctx, this.type, this.world(Math.sin(a) * 0.8, 0.1, Math.cos(a) * 0.8), Math.random() * 6.28); if (e) this.live.push(e); this.spawned++; this.burst('magic', this.world(0, 0.5, 0), { count: 24, color: C.purpleLight }); this.burst('ring', this.world(0, 0.2, 0), { size: 2.2, color: C.purple }); this.sfx('cast', { pitch: 0.6 }); } }
      else if ((this.tm -= dt) <= 0) { this.tm = this.interval; this.ritual = 1.2; }
    }
  }
}
const summonCircle = M({
  id: 'realm_summoning_circle', label: 'Summoning Circle', description: 'Ritual circle that keeps summoning foes when you come near, until its total is spent (then fires its channel)', size: [3.4, 0.3, 3.4], tier: 2, tags: ['spawner', 'magic', 'arena'],
  props: { enemy: { type: 'select', label: 'Summons', options: SUMMON_ENEMIES, default: 'realm_gobbin' }, count: { type: 'number', label: 'Max alive', default: 3, min: 1, max: 8 }, total: { type: 'number', label: 'Total', default: 6, min: 1, max: 40 }, interval: { type: 'number', label: 'Interval (s)', default: 4, min: 0.5, max: 30, step: 0.5 }, channel: { type: 'select', label: 'Channel when cleared', options: ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: '' } },
  buildMesh: (part, kit) => {
    const F = R(kit); const g = kit.group();
    const disc = kit.cyl(1.7, 1.7, 0.1, F.m(0x2b2440), 24); g.add(disc);
    const ring = kit.torus(1.5, 0.06, glowMat(F, C.purpleLight, 1)); ring.geometry.center(); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring);
    const runes = kit.group(); runes.position.y = 0.12; g.add(runes);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const b = kit.box(2.6, 0.02, 0.06, glowMat(F, C.purpleLight, 0.7)); b.rotation.y = a + Math.PI / 2 + Math.PI / 5; b.position.set(Math.sin(a) * 0.0, 0, 0); runes.add(b); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const c = kit.cyl(0.08, 0.1, 0.35, F.m(C.cream), 6); c.position.set(Math.sin(a) * 1.75, 0.17, Math.cos(a) * 1.75); g.add(c); const f = kit.sphere(0.07, glowMat(F, C.flame, 1.2)); f.position.set(Math.sin(a) * 1.75, 0.42, Math.cos(a) * 1.75); f.castShadow = false; g.add(f); }
    return refs(g, { ring, runes });
  },
  colliders: () => [box(3.4, 0.1, 3.4)],
  create: (part, ctx) => new SummonCircleEnt(part, ctx),
});

export const MECHS = [...fonts, anvil, portcullis, drawbridge, spikeLid, runePlate, brazier, swingLog, magicLift, catapult, ballista, arrowWall, bannerCP, torchLever, summonCircle];

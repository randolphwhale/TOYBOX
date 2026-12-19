// frost Wave 4 EXPLORATION (Metroidvania) pieces, on the quest kit (src/parts/kit_quest.js factories; runtime via ctx.kits.quest).
//   Gate style  'frost' (Glacier ice: pale blue arch, aurora glow, shatters into shards)
//   Abilities   crampons (Crampon Charm: climb Rime Walls), belly_slide (Penguin Suit: wears the frost penguin suit; Ice Chutes)
//   Key items   northstar_compass (Aurora Seals), sleighbell_key (Sleighbell doors)
//   Quest parts mv_frost_rime_door, mv_frost_aurora_seal, mv_frost_ice_chute (mini tunnel for the penguin), mv_frost_crack_ice,
//               mv_frost_snowdrift (secret wall), shrines and pickups (crampons, penguin, compass, sleighbell key, cocoa heart)
//   Own parts   frost_rime_wall (ice wall: climbable face once you own the Crampon Charm, or carry Ice Picks / no quest kit = open),
//               frost_frozen_seal (ice plug: melts when a lit Hearth Ring / Hand Warmer / fire reaches it; channel on when open)
import * as THREE from 'three';
import { box } from '../../collision/shapes.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { C, ball, glowM, iceM, icicleRow, crystalCluster } from './models.js';
import { heatAt } from './snowcraft.js';

const FR = 'frost';
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const CH0 = { type: 'channel', label: 'Channel (empty = none)', default: '' };
const setSig = (ctx, ch, on) => { if (!ch) return; try { ctx.signals?.set(ch, on); } catch (e) {} };
const isHeat = (h) => h && (h.kind === 'fire' || h.element === 'fire' || h.element === 'sun');

// ------------------------------------------------------------ data registrations (idempotent: the kit keys them by id)
registerGateStyle(FR, { label: 'Glacier ice', frame: 0xcdeeff, trim: 0x5c8fbf, glow: 0x8ff0d8, stone: 'crystal', shape: 'arch', breakFx: 'shards', sound: 'chime' });
export const CRAMPONS = defineAbility({ id: 'crampons', label: 'Crampon Charm', color: 0x7fd6ff, icon: 'wall_kick', kind: 'passive', franchise: FR, gateWord: 'rime walls',
  verb: 'Walk into a frosted Rime Wall and climb its face in any direction',
  blurb: 'A brass charm with tiny spikes. Rime Walls (blue, frosted) become climbable for you.' });
export const PENGUIN = defineAbility({ id: 'belly_slide', label: 'Penguin Suit', color: 0x24405a, icon: 'suit', kind: 'suit', suit: 'penguin', franchise: FR, gateWord: 'ice chutes',
  verb: 'Press {action} on the ground to belly slide (keeps your speed); slide through low Ice Chutes',
  blurb: 'A waddle-proof penguin suit. Belly slides keep all your speed on snow and ice.' });
defineKeyItem({ id: 'northstar_compass', label: 'Northstar Compass', color: 0x8ff0d8, icon: 'map', franchise: FR, blurb: 'Its needle points at the aurora. Opens Aurora Seals.' });
defineKeyItem({ id: 'sleighbell_key', label: 'Sleighbell Key', color: 0xf2c14e, icon: 'key', franchise: FR, blurb: 'A key with a bell on it. Opens Sleighbell doors.' });

const T = (o) => ({ ...o, franchise: FR, tags: ['frost', 'exploration', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(T({ id: 'mv_frost_rime_door', label: 'Sleighbell Door', kind: 'door', need: 'item:sleighbell_key', size: [3, 4], tags: ['door', 'key'],
    description: 'A carved ice door with a bell lock: opens for the Sleighbell Key (change Needs for any other lock)' })),
  mvGate(T({ id: 'mv_frost_aurora_seal', label: 'Aurora Seal', kind: 'seal', need: 'item:northstar_compass', size: [4, 5], tags: ['seal', 'aurora'],
    description: 'A curtain of frozen northern light: the Northstar Compass parts it' })),
  mvGate(T({ id: 'mv_frost_ice_chute', label: 'Ice Chute', kind: 'mini_tunnel', tags: ['tunnel', 'slide', 'penguin'],
    description: 'A low ice tunnel: only a small hero (Pocket Charm) fits. Pair with a Penguin Suit shrine on the other side for a slide-in shortcut' })),
  mvGate(T({ id: 'mv_frost_crack_ice', label: 'Cracked Lake Ice', kind: 'crack_floor', tags: ['ice', 'pound'],
    description: 'Lake ice with a spider-web crack: an Anvil Drop breaks through to the cave below' })),
  mvBreakable(T({ id: 'mv_frost_snowdrift', label: 'Snowdrift Wall', by: 'any', size: [3, 3, 1.2], look: 'snow', tags: ['secret', 'snow'],
    description: 'A wind-packed drift blocking a passage: any attack or dash knocks it down. Hides shortcuts and secret rooms' })),
  mvPickup(T({ id: 'mv_frost_crampon_shrine', label: 'Crampon Charm Shrine', grant: 'ability:crampons', tags: ['climb'], description: 'Grants the Crampon Charm: Rime Walls become climbable' })),
  mvPickup(T({ id: 'mv_frost_penguin_shrine', label: 'Penguin Suit Shrine', grant: 'ability:belly_slide', tags: ['suit', 'slide'], description: 'Grants the Penguin Suit (belly slide)' })),
  mvPickup(T({ id: 'mv_frost_compass', look: 'compass', label: 'Northstar Compass', grant: 'item:northstar_compass', tags: ['key item'], description: 'Key item: opens Aurora Seals' })),
  mvPickup(T({ id: 'mv_frost_sleighbell_key', label: 'Sleighbell Key', grant: 'item:sleighbell_key', tags: ['key item'], description: 'Key item: opens Sleighbell Doors' })),
  mvPickup(T({ id: 'mv_frost_cocoa_vessel', look: 'mug', label: 'Cocoa Heart Mug', grant: 'heart', tags: ['heart'], description: '+1 max heart: a bottomless mug of festival cocoa' })),
];

// ------------------------------------------------------------ Rime Wall
// colliders: [0] solid ice slab (flags.ice), [1] climb sensor (net) toggled by the Crampon Charm
const wallWH = (part) => [Math.max(1, Math.min(32, num(part, 'width', 4))), Math.max(1, Math.min(48, num(part, 'height', 6)))];
class RimeWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.marks = this.object3D.getObjectByName('marks'); this.can = null; this.apply(this.allowed()); }
  allowed() {
    const p = this.player, Q = this.ctx.kits?.quest;
    if (p && (p.weapon?.id === 'frost_ice_picks' || p.combat?.weapon?.id === 'frost_ice_picks')) return true;
    if (!bool(this.part, 'needCharm', true)) return true;
    if (!Q) return !this.ctx.level?.ext?.quest; // without the quest kit the wall is a plain climbing wall
    try { return !!Q.has('crampons'); } catch (e) { return false; }
  }
  apply(on) { if (on === this.can) return; this.can = on; this.setColEnabled(1, on); if (this.marks) this.marks.visible = on; }
  step(dt) {
    if ((this._c = (this._c || 0) - dt) > 0) return; this._c = 0.25; const was = this.can; this.apply(this.allowed());
    if (this.can && was === false) { this.sfx('chime', { pitch: 1.4, volume: 0.4 }); this.burst('ice', this.world(0, 1.5, 0.3), { count: 8 }); }
  }
}
function rimeWallMesh(part, kit) {
  const [W, H] = wallWH(part); const g = kit.group();
  const slab = kit.tiledBox(W, H, 0.6, kit.soilInfo('ice')?.side || iceM(kit, 0xbfe6ff, 0.95), {}); slab.position.z = -0.3; g.add(slab);
  const rime = kit.roundedBox(W + 0.12, 0.3, 0.75, 0.1, C.snow); rime.position.set(0, H - 0.15, -0.3); g.add(rime);
  const ic = icicleRow(kit, W * 0.9, H - 0.2, 0.08, Math.max(3, Math.round(W * 1.5))); g.add(ic);
  // frost ridges (always) and glowing crampon marks (only when climbable)
  const ridgeM = iceM(kit, 0xe8f7ff, 0.9); const marks = kit.group(); marks.name = 'marks'; const mk = glowM(kit, 0x7fd6ff, 0.9);
  const cols = Math.max(2, Math.round(W / 1.1)), rows = Math.max(2, Math.round(H / 1.1));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -W / 2 + (c + 0.5 + ((r % 2) ? 0.25 : -0.25)) * (W / cols), y = (r + 0.5) * (H / rows);
    if ((r * 7 + c * 3) % 4 === 0) { const s = kit.box(0.4, 0.08, 0.08, ridgeM); s.position.set(x, y, 0.03); s.rotation.z = ((r + c) % 3 - 1) * 0.5; g.add(s); }
    const d = kit.box(0.16, 0.16, 0.06, mk); d.position.set(x, y, 0.03); d.rotation.z = Math.PI / 4; marks.add(d);
  }
  g.add(marks); return g;
}
export const rimeWall = {
  id: 'frost_rime_wall', category: 'contraptions', franchise: FR, label: 'Rime Wall', tier: 1, size: [4, 6, 0.6], scaleMode: 'none',
  tags: ['frost', 'exploration', 'climb', 'vertical', 'ice', 'gate', 'signature'],
  description: 'SIGNATURE: a frosted ice wall. With the Crampon Charm (quest ability) or Ice Picks in hand it becomes a climbing wall (blue marks light up); otherwise it is sheer, slippery ice. In a level without the quest kit it is always climbable',
  props: { width: N('Width (m)', 4, 1, 32, 0.5), height: N('Height (m)', 6, 1, 48, 0.5), needCharm: B('Needs the Crampon Charm', true, 'Off: anyone can climb it') },
  buildMesh: rimeWallMesh,
  colliders: (part) => { const [W, H] = wallWH(part); return [box(W, H, 0.6, [0, 0, -0.3], { ice: true }), { shape: 'box', offset: [0, 0, 0.2], half: [W / 2, 0.4], h: H, climb: 'net', standoff: 0.22, flags: { solid: false, sensor: true, climb: 'net' } }]; },
  create: (part, ctx) => new RimeWall(part, ctx),
};

// ------------------------------------------------------------ Frozen Seal
const sealWH = (part) => [Math.max(1, Math.min(16, num(part, 'width', 3))), Math.max(1, Math.min(16, num(part, 'height', 3.5)))];
class FrozenSeal extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ice = this.object3D.getObjectByName('ice'); this.melt = 0; this.open = false; this.need = Math.max(0.2, num(part, 'meltTime', 2.5)); }
  step(dt, ctx) {
    if (this.open) return;
    const [W] = sealWH(this.part), p = this.player;
    const hot = heatAt(ctx, this.pos, W * 0.5) || (p && p._frostWarmer > 0 && p.pos.distanceTo(this.pos) < W * 0.5 + 1.6);
    if (hot) { this.melt += dt; if ((this._d = (this._d || 0) - dt) <= 0) { this._d = 0.15; this.burst('steam', this.world((((this.t * 5.3) % 1) - 0.5) * W, 0.5 + ((this.t * 2.7) % 1) * 2, 0.4), { count: 2 }); } }
    else this.melt = Math.max(0, this.melt - dt * 0.3);
    if (this.ice) { const k = 1 - 0.35 * Math.min(1, this.melt / this.need); this.ice.scale.set(1, k, k); }
    if (this.melt >= this.need) this.thaw();
  }
  thaw() {
    this.open = true; this.setColEnabled(0, false); if (this.ice) this.ice.visible = false;
    this.sfx('splash', { pitch: 1.2 }); this.burst('steam', this.world(0, 1.2, 0), { count: 24 }); this.burst('ice', this.world(0, 1, 0), { count: 12 });
    setSig(this.ctx, str(this.part, 'channel', ''), true);
    try { this.ctx.rules?.fire?.('activated', { group: this.part.props?.$group || '', entity: this }); } catch (e) {}
  }
  onHit(hit) { if (!this.open && isHeat(hit)) { this.melt += 0.9; return true; } return false; }
  onRuleAction(verb) { if (verb === 'turnOn' || verb === 'activate' || verb === 'open') { this.thaw(); return true; } return false; }
}
function sealMesh(part, kit) {
  const [W, H] = sealWH(part); const g = kit.group();
  const fr = kit.soilInfo('stone')?.side || C.rock;
  for (const sx of [-1, 1]) { const post = kit.tiledBox(0.5, H + 0.4, 0.9, fr, {}); post.position.set(sx * (W / 2 + 0.25), 0, 0); g.add(post); }
  const lint = kit.tiledBox(W + 1, 0.5, 0.9, fr, {}); lint.position.y = H + 0.4; g.add(lint);
  const cap = kit.roundedBox(W + 1.1, 0.22, 1, 0.08, C.snow); cap.position.y = H + 0.9; g.add(cap);
  const ice = kit.group(); ice.name = 'ice';
  const blk = kit.roundedBox(W, H, 0.7, 0.12, iceM(kit, 0x9fd8ff, 0.8)); blk.position.y = 0; ice.add(blk);
  const core = kit.box(W * 0.3, H * 0.3, 0.75, glowM(kit, 0x9ff0ff, 0.5)); core.position.y = H * 0.45; core.rotation.z = Math.PI / 4; ice.add(core);
  const cl = crystalCluster(kit, 0.5); cl.position.set(-W * 0.3, 0, 0.4); ice.add(cl);
  ice.add(icicleRow(kit, W, H, 0.4, Math.max(3, Math.round(W * 1.4))));
  g.add(ice);
  const ember = ball(kit, 0.12, glowM(kit, C.ember, 0.9)); ember.position.set(0, H + 0.4, 0.5); ember.castShadow = false; g.add(ember); // hint: heat opens it
  return g;
}
export const frozenSeal = {
  id: 'frost_frozen_seal', category: 'contraptions', franchise: FR, label: 'Frozen Seal', tier: 1, size: [3, 4.2, 0.9], scaleMode: 'none',
  tags: ['frost', 'exploration', 'door', 'gate', 'heat', 'signature'],
  description: 'SIGNATURE: a doorway plugged with glacier ice. Heat opens it: light a Hearth Ring close enough, bring a Hand Warmer or hit it with fire. Thawed seals stay open and switch their channel on (backtracking gate)',
  props: { width: N('Width (m)', 3, 1, 16, 0.5), height: N('Height (m)', 3.5, 1, 16, 0.5), meltTime: N('Melt time (s)', 2.5, 0.2, 20, 0.1), channel: CH0 },
  emits: ['activated'], accepts: ['open'],
  buildMesh: sealMesh,
  colliders: (part) => { const [W, H] = sealWH(part); return [box(W, H, 0.7, [0, 0, 0], { ice: true }), box(0.5, H + 0.4, 0.9, [-(W / 2 + 0.25), 0, 0]), box(0.5, H + 0.4, 0.9, [W / 2 + 0.25, 0, 0]), box(W + 1, 0.5, 0.9, [0, H + 0.4, 0])]; },
  create: (part, ctx) => new FrozenSeal(part, ctx),
};

export const EXPLORE = [...QUEST_PARTS, rimeWall, frozenSeal];

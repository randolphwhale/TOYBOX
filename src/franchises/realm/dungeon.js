// realm Wave 4B DUNGEON layer (PLAN4 section 3: dungeon keys and doors). Three halves:
//  A. Exploration (quest kit, src/parts/kit_quest.js factories, runtime ctx.kits.quest): the 'realm' gate style (keep stone, gold
//     trim, portcullis shape, rubble), key items (Boss Key, Royal Writ), abilities for the two Emberhold suits (Knight Suit, Mage
//     Robe), and mv_realm_* gates / pickups / breakables. Crown Shards are quest shards of area 'keep'.
//  B. Own dungeon mechanisms (signature): Dungeon Key Door (spends a small key: the HUD key count), Room Seal (a room volume: on
//     entry it shuts its channel's portcullises, when every foe inside is down it reopens them and drops its reward), Element Seal
//     (opens to a hit of its element: imbue at a Font), Crystal Switch + Crystal Pillars (a level-wide two-colour state), Torch
//     Sconces (light a group in order within the window), Reward Chest.
//  C. Puzzle-kit skins (puzzleBase: the puzzle kit plays them by its piece's rules inside a pz_room): Knight Statue (push block),
//     Iron Strongbox (heavy block), Rune Plate (pressure plate), Mirror Shield Pedestal (rotating mirror).
import * as THREE from 'three';
import { box, cyl, sensor } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, chanColor, toast, burst, sfx, spawnPart, getPlayer } from '../../parts/mech_util.js';
import { defineAbility, defineKeyItem, registerGateStyle, mvGate, mvPickup, mvBreakable } from '../../parts/kit_quest.js';
import { C, R, glowMat, realmState } from './common.js';

const FR = 'realm';
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const named = (o, n) => { o.name = n; return o; };
const N = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const CH = (d = 'A', label = 'Channel') => ({ type: 'select', label, options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], default: d });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const sigGet = (ctx, ch) => { try { return !!ctx.signals?.get?.(ch); } catch (e) { return false; } };
const sigSet = (ctx, ch, on) => { try { ctx.signals?.set?.(ch, !!on); } catch (e) {} };
const elOf = (h) => { const e = h?.element || (h?.kind === 'fire' ? 'fire' : h?.kind === 'ice' ? 'frost' : h?.kind === 'shock' ? 'storm' : null); return e === 'ice' ? 'frost' : e === 'shock' ? 'storm' : e; };
const EL = { fire: [C.ember, 'Fire'], frost: [C.frost, 'Frost'], storm: [C.storm, 'Storm'], bloom: [C.bloom, 'Bloom'] };
const M = (o) => ({ category: 'contraptions', scaleMode: 'none', tier: 1, franchise: FR, props: {}, ...o, tags: ['realm', 'dungeon', 'signature', ...(o.tags || [])] });
const refs = (g, r) => { g.userData.refs = r; return g; };

// ================================================================================================================ A. exploration
registerGateStyle(FR, { label: 'Emberhold keep', frame: 0xbfb49a, trim: 0xf2c14e, glow: 0xff7a2a, stone: 'stone', shape: 'portcullis', breakFx: 'rubble', sound: 'clank' });
export const KNIGHT_AB = defineAbility({ id: 'knight_suit', label: 'Knight Suit', color: 0xc9ced8, icon: 'suit', kind: 'suit', suit: 'realm_knight', franchise: FR, gateWord: 'armoury gates and fort walls',
  verb: 'Crouch to raise your shield (frontal hits clang off); Action is a Shield Charge that batters Fort Walls and hollow walls', blurb: 'Plate armour from the Emberhold armoury: heavy, safe, unstoppable.' });
export const MAGE_AB = defineAbility({ id: 'mage_robe', label: 'Mage Robe', color: 0x6b3fa0, icon: 'suit', kind: 'suit', suit: 'realm_mage', franchise: FR, gateWord: 'iron grates',
  verb: 'Your second jump is a short blink that passes through iron bars and grates; spells cost less mana', blurb: 'Wizard Quillon\'s old robe, still humming with spare spells.' });
defineKeyItem({ id: 'realm_boss_key', label: 'Boss Key', color: 0xff7a2a, icon: 'key', franchise: FR, blurb: 'A huge key with a dragon bow. Opens the boss door of a dungeon.' });
defineKeyItem({ id: 'realm_royal_writ', label: 'Royal Writ', color: 0xf2c14e, icon: 'map', franchise: FR, blurb: 'A sealed letter from Queen Isolde: guards open their gates for it.' });

const Q = (o) => ({ ...o, franchise: FR, style: o.style || FR, tags: ['realm', 'exploration', 'dungeon', ...(o.tags || [])] });
export const QUEST_PARTS = [
  mvGate(Q({ id: 'mv_realm_boss_door', label: 'Boss Door', kind: 'door', need: 'item:realm_boss_key', size: [3.4, 4.4], tags: ['door', 'boss', 'key'],
    description: 'A great iron-bound door with a dragon lock: opens for the Boss Key (never used up). Put the dungeon boss behind it' })),
  mvGate(Q({ id: 'mv_realm_writ_gate', label: 'Guard Gate', kind: 'portcullis', need: 'item:realm_royal_writ', size: [4, 4.5], tags: ['gate', 'writ', 'guard', 'stealth'],
    description: 'A guarded portcullis: it rises for a hero carrying the Royal Writ, no fight needed' })),
  mvGate(Q({ id: 'mv_realm_iron_grate', label: 'Iron Grate', kind: 'barrier', need: 'ability:mage_robe', size: [3, 3.2], tags: ['grate', 'bars', 'blink', 'mage'],
    description: 'Close-set iron bars: only a hero in the Mage Robe blinks through them' })),
  mvGate(Q({ id: 'mv_realm_cracked_flagstones', label: 'Cracked Flagstones', kind: 'crack_floor', tags: ['floor', 'pound', 'cellar', 'knight'],
    description: 'Old flagstones over a cellar, spider-webbed with cracks: a ground pound (Anvil Drop) breaks through' })),
  mvGate(Q({ id: 'mv_realm_armoury_gate', label: 'Armoury Gate', kind: 'door', need: 'ability:knight_suit', size: [3.2, 4], tags: ['gate', 'armour', 'knight'],
    description: 'A steel door stamped with a shield: it only answers to a hero in the Knight Suit. Put an arrow gallery or the siege yard behind it' })),
  mvGate(Q({ id: 'mv_realm_crown_seal', label: 'Crown Seal', kind: 'seal', need: 'shards:keep:5', size: [4, 5], tags: ['seal', 'shards', 'crown'],
    description: 'A golden seal over the throne-room way: it lifts once you hold five Crown Shards (shards of area "keep")' })),
  mvBreakable(Q({ id: 'mv_realm_hollow_wall', label: 'Hollow Wall', by: 'any', size: [3, 3, 1], look: 'castle', tags: ['secret', 'bombable', 'wall'],
    description: 'A castle wall that sounds hollow when struck: any hit, a Fuse Sprite blast or a trebuchet stone breaks it open. Hides cellars and shortcuts' })),
  mvPickup(Q({ id: 'mv_realm_knight_shrine', base: 'stand', label: 'Knight Suit Stand', grant: 'ability:knight_suit', tags: ['suit', 'armour'], description: 'An armour stand: grants the Knight Suit (shield block, Shield Charge)' })),
  mvPickup(Q({ id: 'mv_realm_mage_shrine', base: 'lectern', label: 'Mage Robe Lectern', grant: 'ability:mage_robe', tags: ['suit', 'robe', 'magic'], description: 'A lectern with a folded robe: grants the Mage Robe (blink through grates)' })),
  mvPickup(Q({ id: 'mv_realm_boss_key_chest', look: 'chest', label: 'Boss Key Chest', grant: 'item:realm_boss_key', tags: ['key', 'boss', 'chest'], description: 'A big gilded chest holding the dungeon\'s Boss Key' })),
  mvPickup(Q({ id: 'mv_realm_royal_writ', look: 'scroll', label: 'Royal Writ', grant: 'item:realm_royal_writ', tags: ['writ', 'letter'], description: 'Queen Isolde\'s sealed writ: guard gates open for its bearer' })),
  mvPickup(Q({ id: 'mv_realm_crown_shard', label: 'Crown Shard', grant: 'shard:keep', look: 'orb', color: 0xf2c14e, tags: ['shard', 'crown', 'collectible'], description: 'A shard of the Ember Crown (area "keep"): five lift a Crown Seal' })),
];

// ================================================================================================================ B. dungeon mechanisms
// ---- Dungeon Key Door: spends one small key (the HUD key count; Castle Key / any key pickup) and stays open. Opening fires its
//      channel (optional), so a door can also start a room.
class KeyDoorEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = 0; this.unlocked = false; this.msgT = 0; this.out = str(part, 'channel', ''); }
  step(dt) {
    if (!this.unlocked) { const l = this.playerLocal(); this.msgT -= dt;
      if (l && Math.abs(l.x) < 1.7 && Math.abs(l.z) < 1.5 && l.y > -0.5 && l.y < 2.5) {
        let ok = false; try { ok = !!this.ctx.game?.useKey?.(); } catch (e) {}
        if (ok) { this.unlocked = true; this.sfx('unlock'); this.sfx('door', { pitch: 0.7 }); this.burst('sparkle', this.world(0, 1.6, 0.5), { count: 16, color: C.gold }); if (this.out) sigSet(this.ctx, this.out, true); try { this.ctx.events?.emit?.('realmDoor', { entity: this }); } catch (e) {} }
        else if (this.msgT <= 0) { this.msgT = 3; toast(this.ctx, 'Locked. A small key opens it.'); this.sfx('ui_error'); }
      } }
    const tgt = this.unlocked ? 1 : 0; if (this.open === tgt) return; this.open = Math.min(1, this.open + dt / 0.9);
    const { leafL, leafR, lock } = this.refs; const a = this.open * 1.75; if (leafL) leafL.rotation.y = a; if (leafR) leafR.rotation.y = -a;
    if (lock) { lock.position.y = 1.5 - this.open * 3; lock.visible = this.open < 0.5; }
    this.setColEnabled(2, this.open < 0.4);
  }
}
const keyDoor = M({ id: 'realm_key_door', label: 'Dungeon Key Door', size: [3.6, 4, 1], tags: ['door', 'key', 'lock', 'small key'],
  description: 'Two oak leaves in a keep-stone arch with an iron padlock: walk up holding a small key and it spends one and swings open for good. Its channel (optional) turns on when it opens',
  props: { channel: { type: 'channel', label: 'Turns on (optional)', default: '' } },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group();
    for (const sx of [-1, 1]) g.add(at(F.panel(0.6, 3.6, 1, 'stone', 0.06), sx * 1.5, 0, 0)); g.add(at(F.panel(3.6, 0.5, 1, 'stone', 0.06), 0, 3.5, 0)); g.add(at(F.panel(0.8, 0.6, 1.05, C.stoneDark, 0.05), 0, 3.45, 0));
    const leaf = (sx) => { const pv = kit.group(); pv.position.set(sx * 1.2, 0, 0); const d = kit.group(); pv.add(d); d.add(at(F.panel(1.2, 3.4, 0.18, C.wood, 0.03), -sx * 0.6, 0, 0)); for (const y of [0.6, 1.8, 2.9]) d.add(at(kit.box(1.18, 0.12, 0.24, F.m(0x3d3d48)), -sx * 0.6, y, 0)); g.add(pv); return pv; };
    const leafL = leaf(-1), leafR = leaf(1);
    const lock = kit.group(); lock.position.set(0, 1.5, 0.18); lock.add(at(kit.roundedBox(0.4, 0.42, 0.16, 0.05, F.m(C.gold)), 0, 0, 0)); lock.add(at(kit.torus(0.13, 0.04, F.m(C.steelDark)), 0, 0.28, 0)); lock.add(at(kit.box(0.06, 0.14, 0.04, F.m(0x1b1530)), 0, -0.04, 0.08)); g.add(lock);
    return refs(g, { leafL, leafR, lock }); },
  colliders: () => [box(0.6, 3.6, 1, [-1.5, 0, 0]), box(0.6, 3.6, 1, [1.5, 0, 0]), box(2.4, 3.4, 0.4), box(3.6, 0.5, 1, [0, 3.5, 0])],
  create: (part, ctx) => new KeyDoorEnt(part, ctx) });

// ---- Room Seal: scale it over a room. Foes inside it at the start are the room's garrison. Hero walks in -> its channel turns OFF
//      (portcullises / doors on that channel slam shut); every garrison foe down -> channel ON again + its reward appears.
class RoomSealEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.reward = str(part, 'reward', 'chest'); this.state = 'idle'; this.garrison = null; this.half = [Math.max(1, Math.abs(this.scale.x) * 4), Math.max(1, Math.abs(this.scale.y) * 2), Math.max(1, Math.abs(this.scale.z) * 4)]; }
  inside(p) { const l = this.playerLocalAt(p); return Math.abs(l.x) < this.half[0] && Math.abs(l.z) < this.half[2] && l.y > -1 && l.y < this.half[1] * 2; }
  playerLocalAt(p) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw); return { x: dx * c + dz * s, y: p.y - this.pos.y, z: -dx * s + dz * c }; }
  step(dt) {
    if (!this.garrison) { this.garrison = (this.ctx.world?.entities || []).filter((e) => e && e.isEnemy && !e.dead && e.pos && this.inside(e.pos)); sigSet(this.ctx, this.ch, true); if (!this.garrison.length) this.state = 'clear'; }
    const p = this.player; if (!p) return;
    if (this.state === 'idle' && this.inside(p.pos)) { this.state = 'sealed'; sigSet(this.ctx, this.ch, false); this.sfx('door', { pitch: 0.5 }); this.sfx('rumble'); try { this.ctx.camera?.shake?.(0.12, 260); } catch (e) {} toast(this.ctx, 'The doors slam shut! Defeat every foe in the room.'); }
    if (this.state === 'sealed' && this.garrison.every((e) => e.dead || e.alive === false || e._removed)) {
      this.state = 'clear'; sigSet(this.ctx, this.ch, true); this.sfx('quest_done'); toast(this.ctx, 'Room cleared!');
      const t = { chest: 'realm_reward_chest', key: 'realm_castle_key', heart: 'realm_heart_potion', coin: 'realm_crown_purse' }[this.reward];
      if (t) { const w = this.world(0, 0, 0); try { const e = spawnPart(this.ctx, t, [w.x, w.y + (t === 'realm_reward_chest' ? 0 : 0.6), w.z], this.yaw); if (e) burst(this.ctx, 'sparkle', w.clone().setY(w.y + 1), { count: 24, color: C.gold }); } catch (e) {} }
      try { this.ctx.events?.emit?.('roomCleared', { name: str(this.part, 'name', 'Room'), entity: this }); } catch (e) {}
    }
  }
}
const roomSeal = M({ id: 'realm_room_seal', label: 'Room Seal', size: [8, 4, 8], scaleMode: 'xyz', tags: ['room', 'clear', 'arena', 'shutter', 'logic'], linkGroup: 'switch',
  description: 'Scale it over a dungeon room. Foes inside at the start are the room\'s garrison. When the hero walks in, its channel turns OFF (portcullises and doors on it slam shut); when the garrison is beaten it turns ON again and the reward appears at its centre',
  props: { channel: CH('A'), reward: SEL('Reward', ['chest', 'key', 'heart', 'coin', 'none'], 'chest', 'Appears at the centre when the room is cleared'), name: { type: 'text', label: 'Room name', default: 'Guard Room' } },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); const c = chanColor(chan(part));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = at(kit.cyl(0.18, 0.22, 0.5, F.m(C.stoneDark), 8), x * 3.7, 0, z * 3.7); g.add(p); g.add(at(kit.sphere(0.13, glowMat(F, c, 0.9)), x * 3.7, 0.6, z * 3.7)); }
    const fr = kit.mat(c, { transparent: true, opacity: 0.18, depthWrite: false }); for (const [w, d, x, z] of [[8, 0.08, 0, -4], [8, 0.08, 0, 4], [0.08, 8, -4, 0], [0.08, 8, 4, 0]]) { const b = kit.box(w, 0.04, d, fr); b.position.set(x, 0.02, z); b.castShadow = false; g.add(b); }
    return g; },
  colliders: () => [-3.7, 3.7].flatMap(x => [-3.7, 3.7].map(z => cyl(0.2, 0.5, [x, 0, z]))), create: (part, ctx) => new RoomSealEnt(part, ctx) });

// ---- Reward Chest: opens when touched, spills its loot (coins, a key, a heart, a crown shard pick-up)
class ChestEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.opened = false; this.k = 0; this.loot = str(part, 'loot', 'coins'); }
  step(dt) {
    if (!this.opened) { const l = this.playerLocal(); if (l && l.x * l.x + l.z * l.z < 2.2 && l.y > -0.5 && l.y < 2) this.openUp(); return; }
    if (this.k < 1) { this.k = Math.min(1, this.k + dt / 0.5); if (this.refs.lid) this.refs.lid.rotation.x = -this.k * 1.9; }
  }
  openUp() {
    this.opened = true; this.sfx('unlock'); this.sfx('pickup', { pitch: 1.2 }); this.burst('sparkle', this.world(0, 1, 0), { count: 20, color: C.gold });
    const w = this.world(0, 1, 0); const give = (t, n = 1, spread = 1.4) => { for (let i = 0; i < n; i++) { const a = (i / Math.max(1, n)) * Math.PI * 2; try { this.ctx.spawn?.(t, { pos: [w.x, w.y, w.z], vel: [Math.sin(a) * spread, 6, Math.cos(a) * spread] }); } catch (e) {} } };
    if (this.loot === 'coins') give('realm_crown_coin', 6); else if (this.loot === 'key') give('realm_castle_key', 1, 0.5); else if (this.loot === 'heart') give('realm_heart_potion', 1, 0.5); else if (this.loot === 'gem') give('realm_forge_gem', 2);
    else if (this.loot === 'rpg') { const k = this.ctx.kits?.rpg; let ok = false; try { if (k?.roll && k?.spawnDrops) { k.spawnDrops(w, k.roll('realm_hoard')); ok = true; } } catch (e) {} if (!k && this.ctx.loot) { this.ctx.loot.drop(w, this.ctx.loot.roll('realm_hoard')); ok = true; } if (!ok) give('realm_crown_coin', 3); }
    try { this.ctx.events?.emit?.('chestOpened', { entity: this, table: this.loot }); } catch (e) {}
  }
}
const rewardChest = M({ id: 'realm_reward_chest', label: 'Dungeon Chest', size: [1.4, 1.2, 1], tags: ['chest', 'reward', 'treasure', 'loot'], category: 'items',
  description: 'An iron-banded dungeon chest: touch it to open it and spill its loot (crown coins, a small key, a heart potion or forge gems). Room Seals drop one when their room is cleared',
  props: { loot: SEL('Loot', ['coins', 'key', 'heart', 'gem', 'rpg'], 'coins', 'rpg = rolls the realm_hoard loot table') },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(F.panel(1.3, 0.7, 0.9, C.wood, 0.05), 0, 0, 0)); for (const x of [-0.45, 0.45]) g.add(at(kit.box(0.1, 0.72, 0.94, F.m(0x3d3d48)), x, 0, 0));
    const lid = kit.group(); lid.position.set(0, 0.7, -0.45); const top = kit.cyl(0.45, 0.45, 1.3, F.m(C.woodDark), 12, 1, false, 0, Math.PI); top.rotation.set(0, 0, Math.PI / 2); top.position.set(0, 0, 0.45); lid.add(top); lid.add(at(kit.box(0.24, 0.2, 0.1, F.m(C.gold)), 0, 0.02, 0.92)); g.add(lid);
    return refs(g, { lid }); },
  colliders: () => [box(1.3, 0.9, 0.9)], create: (part, ctx) => new ChestEnt(part, ctx) });

// ---- Element Seal: a rune-carved slab that dissolves when struck by its element (imbued weapon, element spell or arrow). Opens a
//      way and fires its channel. Other hits flash the needed element.
class ElementSealEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.el = str(part, 'element', 'fire', Object.keys(EL)); this.k = 0; this.opened = false; this.ch = str(part, 'channel', ''); this.hintT = 0; }
  onHit(hit) {
    if (this.opened) return false;
    if (elOf(hit) === this.el) { this.opened = true; this.sfx('magic'); this.sfx('crumble'); this.burst('magic', this.world(0, 1.8, 0), { count: 30, color: EL[this.el][0] }); if (this.ch) sigSet(this.ctx, this.ch, true); try { this.ctx.events?.emit?.('realmSeal', { entity: this, element: this.el }); } catch (e) {} return true; }
    this.sfx('clang'); this.burst('sparkle', this.world(0, 1.6, 0.4), { count: 8, color: EL[this.el][0] });
    if ((this.ctx.time ?? 0) > this.hintT) { this.hintT = (this.ctx.time ?? 0) + 5; toast(this.ctx, 'The seal wants ' + EL[this.el][1].toUpperCase() + ': imbue your weapon at a Font, or cast it'); }
    return false;
  }
  step(dt) { if (!this.opened || this.k >= 1) { if (this.refs.rune) this.refs.rune.rotation.z = this.t * 0.6; return; } this.k = Math.min(1, this.k + dt / 0.8); const s = 1 - this.k; if (this.refs.slab) { this.refs.slab.scale.set(1, Math.max(0.001, s), 1); this.refs.slab.visible = s > 0.01; } this.setColEnabled(0, this.k < 0.5); }
}
const elementSeal = M({ id: 'realm_element_seal', label: 'Element Seal', size: [3.2, 3.8, 0.8], tags: ['seal', 'element', 'imbue', 'gate', 'rune'],
  description: 'A slab carved with one element\'s rune (Fire, Frost, Storm or Bloom): it dissolves only when struck by that element (a weapon imbued at an Element Font, a spell or an element arrow) and fires its channel. Other hits clang off',
  props: { element: SEL('Element', ['fire', 'frost', 'storm', 'bloom'], 'fire'), channel: { type: 'channel', label: 'Turns on (optional)', default: '' } },
  buildMesh: (part, kit) => { const F = R(kit); const el = EL[str(part, 'element', 'fire', Object.keys(EL))] || EL.fire; const g = kit.group();
    for (const sx of [-1, 1]) g.add(at(F.panel(0.45, 3.8, 0.8, 'stone', 0.05), sx * 1.38, 0, 0));
    const slab = kit.group(); g.add(slab); slab.add(at(F.panel(2.3, 3.4, 0.4, C.stoneDark, 0.05), 0, 0, 0));
    const rune = kit.group(); rune.position.set(0, 1.8, 0.22); rune.add(at(kit.torus(0.6, 0.06, glowMat(F, el[0], 1)), 0, 0, 0)); for (let i = 0; i < 4; i++) rune.add(at(kit.box(0.08, 0.7, 0.04, glowMat(F, el[0], 1)), 0, 0, 0, 0, 0, i * Math.PI / 4)); slab.add(rune);
    return refs(g, { slab, rune }); },
  colliders: () => [box(2.3, 3.4, 0.4), box(0.45, 3.8, 0.8, [-1.38, 0, 0]), box(0.45, 3.8, 0.8, [1.38, 0, 0])],
  create: (part, ctx) => new ElementSealEnt(part, ctx) });

// ---- Crystal Switch + Crystal Pillars: hit the switch to flip its channel; ORANGE pillars stand while the channel is OFF and sink
//      while it is ON, BLUE pillars the other way round: a whole dungeon of two-state blocks from one switch.
class CrystalSwitchEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spinnable = bool(part, 'spinHit', true); this.ch = chan(part); this.cd = 0; }
  onHit() { if (this.cd > 0) return false; this.cd = 0.5; const on = !sigGet(this.ctx, this.ch); sigSet(this.ctx, this.ch, on); this.sfx('bell', { pitch: on ? 1.3 : 1 }); this.burst('sparkle', this.world(0, 1.2, 0), { count: 14, color: on ? 0x4d8dff : 0xff9a2e }); return true; }
  step(dt) { if (this.cd > 0) this.cd -= dt; const on = sigGet(this.ctx, this.ch); if (this.refs.gem) { this.refs.gem.rotation.y += dt * 1.5; if (this._on !== on) { this._on = on; this.refs.gem.material = this.ctx.kit.mat(on ? 0x4d8dff : 0xff9a2e, { emissive: on ? 0x4d8dff : 0xff9a2e, emissiveIntensity: 0.8 }); } } }
}
const crystalSwitch = M({ id: 'realm_crystal_switch', label: 'Crystal Switch', size: [1.2, 1.8, 1.2], tags: ['switch', 'crystal', 'toggle', 'two state'], linkGroup: 'switch',
  description: 'A crystal orb on a stand: strike it (sword, arrow, spell) to flip its channel. Crystal Pillars on that channel swap: orange stand while it is off, blue while it is on',
  props: { spinHit:{type:'bool',label:'Spin activates',default:true}, channel: CH('C') },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(kit.cyl(0.4, 0.55, 0.9, F.m(C.stoneDark), 8), 0, 0, 0)); g.add(at(kit.cyl(0.5, 0.5, 0.12, F.m(C.gold), 8), 0, 0.9, 0));
    const gem = kit.sphere(0.42, kit.mat(0xff9a2e, { emissive: 0xff9a2e, emissiveIntensity: 0.8 })); gem.position.y = 1.35; g.add(gem); return refs(g, { gem }); },
  colliders: () => [cyl(0.55, 0.95), cyl(0.45, 0.85, [0, 0.95, 0])], create: (part, ctx) => new CrystalSwitchEnt(part, ctx) });
class CrystalPillarEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chan(part); this.blue = str(part, 'colour', 'orange') === 'blue'; this.k = this.want() ? 1 : 0; this.apply(); }
  want() { return sigGet(this.ctx, this.ch) === this.blue; }
  apply() { const s = 0.12 + 0.88 * this.k; if (this.refs.body) { this.refs.body.scale.y = s; } this.setColEnabled(0, this.k > 0.5); this.setColEnabled(1, this.k <= 0.5); }
  step(dt) { const t = this.want() ? 1 : 0; if (t === this.k) return; this.k = t > this.k ? Math.min(1, this.k + dt / 0.25) : Math.max(0, this.k - dt / 0.25); this.apply();
    if (t === 1 && this.k > 0.5) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.1 && Math.abs(l.z) < 1.1 && l.y < 1.9 && l.y > -0.2) { const p = this.player; p.pos.y = this.pos.y + 2.05; p.vel.y = Math.max(p.vel.y, 2); } } }
}
const pillarColour = (part) => (str(part, 'colour', 'orange') === 'blue' ? 0x4d8dff : 0xff9a2e);
const crystalPillar = M({ id: 'realm_crystal_pillar', label: 'Crystal Pillar', size: [2, 2, 2], tags: ['block', 'crystal', 'two state', 'toggle'], linkGroup: 'receiver',
  description: 'A 2 m crystal block: Orange stands while its channel is OFF and sinks flat when it turns on; Blue does the opposite. Hit a Crystal Switch to swap them all',
  props: { channel: CH('C'), colour: SEL('Colour', ['orange', 'blue'], 'orange') },
  buildMesh: (part, kit) => { const F = R(kit); const c = pillarColour(part); const g = kit.group(); g.add(at(F.panel(2, 0.12, 2, C.stoneDark, 0.03), 0, 0, 0));
    const body = kit.group(); g.add(body); body.add(at(kit.roundedBox(1.9, 2, 1.9, 0.12, kit.mat(c, { transparent: true, opacity: 0.88, emissive: c, emissiveIntensity: 0.25 })), 0, 1, 0)); body.add(at(kit.box(1.2, 2.02, 0.05, kit.mat(0xffffff, { transparent: true, opacity: 0.35 })), 0, 1, 0.96));
    return refs(g, { body }); },
  colliders: () => [box(2, 2, 2), box(2, 0.25, 2)], create: (part, ctx) => new CrystalPillarEnt(part, ctx) });

// ---- Torch Sconce: wall torches of one Group numbered 1..N. Light them IN ORDER (any fire: a fire hit, a fire arrow or spell, or the
//      Fuse Sprite) within the Window; a wrong one or the time running out douses the group. All lit -> the group's channel turns on.
class SconceEnt extends Mech {
  constructor(part, ctx) { super(part, ctx); this.group = str(part, 'group', 'Tower'); this.order = Math.max(1, Math.round(num(part, 'order', 1))); this.win = num(part, 'window', 12); this.ch = chan(part); this.lit = false; }
  G() { const st = realmState(this.ctx); st.sconce ||= {}; return (st.sconce[this.group] ||= { next: 1, t: 0, n: 0, done: false, list: [] }); }
  init() { const g = this.G(); if (!g.list.includes(this)) g.list.push(this); g.n = Math.max(g.n, this.order); }
  onHit(hit) {
    if (elOf(hit) !== 'fire' && hit?.kind !== 'explosion') { this.sfx('clang', { volume: 0.4 }); return false; }
    const g = this.G(); if (g.done || this.lit) return false;
    if (this.order !== g.next) { this.sfx('ui_error'); for (const s of g.list) s.douse(); g.next = 1; toast(this.ctx, 'Wrong order! The torches gutter out.'); return true; }
    this.light(); g.next++; g.t = this.win;
    if (g.next > g.n) { g.done = true; sigSet(this.ctx, this.ch, true); this.sfx('quest_done'); toast(this.ctx, 'Every torch is lit!'); }
    return true;
  }
  light() { this.lit = true; this.sfx('fire'); this.burst('ember', this.world(0, 1.9, 0.3), { count: 10, color: C.ember }); if (this.refs.flame) this.refs.flame.visible = true; }
  douse() { this.lit = false; if (this.refs.flame) this.refs.flame.visible = false; this.burst('smoke', this.world(0, 1.9, 0.3), { count: 5 }); }
  step(dt) {
    if (!this._i) { this._i = 1; this.init(); }
    const g = this.G(); if (this.order === 1 && !g.done && g.next > 1) { g.t -= dt; if (g.t <= 0) { for (const s of g.list) s.douse(); g.next = 1; this.sfx('whoosh', { pitch: 0.6 }); } }
    if (this.refs.flame?.visible) this.refs.flame.scale.y = 1 + Math.sin(this.t * 13 + this.order) * 0.15;
  }
}
const sconce = M({ id: 'realm_torch_sconce', label: 'Torch Sconce', size: [0.8, 2.4, 0.8], tags: ['torch', 'sequence', 'fire', 'order', 'puzzle'], linkGroup: 'switch',
  description: 'A wall torch with a number. Light every sconce of its Group in number order (any fire: a fire weapon, arrow or spell, or a blast) within the Window; a wrong one douses them all. When the last is lit the group\'s channel turns on',
  props: { group: { type: 'text', label: 'Group', default: 'Tower' }, order: N('Number', 1, 1, 12, 1, 'Its place in the order'), window: N('Window (s)', 12, 2, 120, 1, 'Time from the first torch to the last'), channel: CH('D') },
  buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(kit.cyl(0.07, 0.07, 1.6, F.m(0x3d3d48), 6), 0, 0.8, 0)); g.add(at(kit.cyl(0.24, 0.12, 0.3, F.m(0x3d3d48), 8), 0, 1.7, 0));
    const flame = kit.group(); flame.position.set(0, 1.85, 0); flame.add(at(kit.cone(0.18, 0.5, glowMat(F, C.ember, 1.2), 7), 0, 0.2, 0)); flame.add(at(kit.cone(0.1, 0.3, glowMat(F, C.flame, 1.4), 6), 0, 0.15, 0)); flame.visible = false; g.add(flame);
    const n = Math.max(1, Math.round(num(part, 'order', 1))); for (let i = 0; i < Math.min(6, n); i++) g.add(at(kit.sphere(0.05, glowMat(F, C.gold, 0.7)), -0.1 * (Math.min(6, n) - 1) / 2 + i * 0.1, 1.2, 0.1));
    return refs(g, { flame }); },
  colliders: () => [cyl(0.25, 2.1)], create: (part, ctx) => new SconceEnt(part, ctx) });

// ================================================================================================================ C. puzzle skins
const pzCreate = (part, ctx) => { const k = ctx?.kits?.puzzle; return k?.create ? k.create(part, ctx) : undefined; };
const PZ = (o) => ({ category: 'logic', scaleMode: 'none', tier: 1, franchise: FR, kit: 'puzzle', puzzle: true, accepts: [], emits: [], create: pzCreate, props: {}, ...o, tags: ['realm', 'puzzle', 'grid', 'dungeon', ...(o.tags || [])] });
export const PUZZLE_SKINS = [
  PZ({ id: 'realm_pz_statue', label: 'Knight Statue (push)', puzzleBase: 'pz_block', size: [1.9, 2.4, 1.9], tags: ['push', 'block', 'statue'],
    description: 'A stone knight on a plinth: pushes and pulls one cell at a time like a Push Block, inside a Puzzle Room. Stand it on the plates',
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(F.panel(1.9, 0.5, 1.9, 'stone', 0.06), 0, 0, 0)); g.add(at(kit.roundedBox(0.8, 1.0, 0.55, 0.12, F.m(C.stone)), 0, 1.0, 0)); g.add(at(kit.cyl(0.26, 0.28, 0.45, F.m(C.stone), 10), 0, 1.72, 0)); g.add(at(kit.box(0.34, 0.05, 0.1, F.m(C.stoneDark)), 0, 1.75, 0.25)); g.add(at(kit.box(0.08, 1.4, 0.08, F.m(C.stone)), 0.5, 1.1, 0.25)); g.add(at(kit.roundedBox(0.5, 0.65, 0.08, 0.04, F.m(C.stoneDark)), -0.45, 1.0, 0.3)); return g; } }),
  PZ({ id: 'realm_pz_strongbox', label: 'Iron Strongbox (heavy)', puzzleBase: 'pz_heavy_block', size: [1.9, 1.6, 1.9], tags: ['heavy', 'block', 'chest'],
    description: 'A riveted iron strongbox: too heavy to push alone (a Heavy Block in a Puzzle Room: pull it, or push it with the Knight Suit)',
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(kit.roundedBox(1.85, 1.5, 1.85, 0.1, F.m(0x5a5f6a)), 0, 0.75, 0)); for (const y of [0.25, 1.25]) g.add(at(kit.box(1.9, 0.12, 1.9, F.m(0x3d3d48)), 0, y, 0)); g.add(at(kit.box(0.4, 0.4, 0.06, F.m(C.gold)), 0, 0.8, 0.94)); return g; } }),
  PZ({ id: 'realm_pz_rune_plate', label: 'Rune Plate (pressure)', puzzleBase: 'pz_plate', size: [1.9, 0.2, 1.9], tags: ['plate', 'pressure', 'rune'],
    description: 'A rune-carved floor plate: weigh it down with a statue (or yourself) and it powers its channel, like a Pressure Plate in a Puzzle Room',
    props: { channel: CH('A') },
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(F.panel(1.85, 0.14, 1.85, C.stoneDark, 0.03), 0, 0, 0)); g.add(at(kit.torus(0.55, 0.05, glowMat(F, C.purpleLight, 0.8)), 0, 0.16, 0, Math.PI / 2)); g.add(at(kit.box(0.08, 0.02, 0.9, glowMat(F, C.purpleLight, 0.8)), 0, 0.16, 0)); return g; } }),
  PZ({ id: 'realm_pz_mirror_shield', label: 'Mirror Shield Pedestal', puzzleBase: 'pz_mirror', size: [1.9, 2.2, 1.9], tags: ['mirror', 'beam', 'light', 'shield'],
    description: 'A polished knight\'s shield on a turning pedestal: turns a light beam 90 degrees like a Mirror in a Puzzle Room. Rotate it to steer the beam to the receiver',
    props: { angle: SEL('Angle', [45, 135], 45) },
    buildMesh: (part, kit) => { const F = R(kit); const g = kit.group(); g.add(at(kit.cyl(0.6, 0.75, 0.5, F.m(C.stoneDark), 8), 0, 0, 0)); g.add(at(kit.cyl(0.06, 0.06, 0.9, F.m(C.gold), 6), 0, 0.9, 0));
      const sh = kit.group(); sh.position.y = 1.45; sh.rotation.y = ((+part?.props?.angle || 45) * Math.PI) / 180; sh.add(at(kit.roundedBox(1.1, 1.2, 0.08, 0.1, F.m(0xdfe9ff, { metalness: 0.9, roughness: 0.05, emissive: 0x404a60 })), 0, 0, 0)); sh.add(at(kit.box(1.14, 0.08, 0.1, F.m(C.gold)), 0, 0.3, 0)); g.add(sh); return g; } }),
];

export const DUNGEON = [keyDoor, roomSeal, rewardChest, elementSeal, crystalSwitch, crystalPillar, sconce];
void THREE; void bool; void sfx; void getPlayer; void sensor; void named;

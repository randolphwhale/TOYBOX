// W3-08 RPG layer palette parts (kit 'rpg'; every type starts with rpg_, so a level using one loads the kit chunk). Always loaded
// (pre-wired in src/franchises/meadow/index.js); the engine, data and UI live in src/kits/rpg/** and src/ui/rpg/** and are reached
// only through ctx.kits.rpg at play time and getKit('rpg') in the editor. Nothing here imports src/kits/<name>/ statically.
//   rpg_quest_giver        Quest Giver: a villager who offers quests from RPG ▸ Quests (one or a chain), shows ! / ? markers,
//                          and plays its accept / busy / thanks lines (Story conversations still work afterwards)
//   rpg_loot_chest         Loot Chest: opens with a lid pop and bursts a loot table (built-in or your own); look, level, key lock, once
//   rpg_stat_shrine        Stat Shrine: a floating crystal: +1 stat point, +1 skill point, a stat blessing, or a free respec
//   rpg_companion_recruit  Companion: one of 12 companions (6 roles); talk to recruit (optional price / level); follows and fights
//   rpg_level_gate         Level Gate: bars that rise once the hero reaches a level, a stat, finishes a quest or carries an item
//   rpg_level_zone         Level Zone: a volume setting the level (range) of foes inside it; elite zones too
//   rpg_signpost           Waypost: found once, it becomes a fast-travel point on the journal map
//   rpg_map_marker         Map Marker: a named spot for Go to / Use at / Escort quest steps, with an optional map pin
//   rpg_rest_spot          Campsite: full heal, companions wake, and it becomes your checkpoint
//   rpg_companion, rpg_drop (hidden)  a companion brought from another level; a loot drop that flies to the hero
// Editor: the floating 'rpg' panel (Quests / Loot tables / Settings, lazy) and an "RPG" prop section for enemies ($lvl / $rank /
// $loot) once the level uses the RPG kit. Export rpgShowcase: "Thistlewick", a village with quests, a shop, shrine and companions
// and the Hollow Keep dungeon below it (levelled foes, an elite, a boss, chests and a level gate).
import { itemInfo } from '../systems/items/items.js';
import { fillFit } from '../gfx/signText.js';
import * as THREE from 'three';
import { clothesMesh } from '../gfx/remadeWardrobe.js';
import { Mech, num, str, bool } from './mech_util.js';
import { box, cyl } from '../collision/shapes.js';
import { NPC, townsfolk, npcHub } from '../systems/npc.js';
import { Entity } from '../play/Entity.js';
import { getKit, ensureKits, kitUsed } from '../kits/load.js';
import { ladLevel } from '../systems/toughness.js';
import '../packs/heads/rpg.js';

const R = (ctx) => ctx?.kits?.rpg || null;
const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const BO = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '_');
const STATS6 = ['might', 'aim', 'spark', 'grit', 'zip', 'luck'];
const STAT_COL = { might: 0xff6a4d, aim: 0xffb02e, spark: 0x9b6bff, grit: 0x4caf6a, zip: 0x2ec4e6, luck: 0xff7ab8, any: 0xfff2b0 };
export const RARITY_COL = { plain: 0xe8e8ee, fine: 0x5fd35f, rare: 0x4d9dff, heroic: 0xb46bff, mythic: 0xffc61a };
const RARITY_RANK = { plain: 0, fine: 1, rare: 2, heroic: 3, mythic: 4 };
const LOOT_TIP = 'A loot table: treasure_s / treasure_m / treasure_l, potions, pantry, toolbox, boss, <franchise>_common / _elite, or one of yours (RPG ▸ Loot tables)';

// ------------------------------------------------------------------ the 12 companions (6 roles x 2; data for the kit: src/kits/rpg/data/companions.js)
const A = (id, role, label, blurb, look, voice, barks) => ({ id, role, label, blurb, look, voice, barks });
export const RPG_ARCHETYPES = [
  A('retired_knight', 'bruiser', 'Sir Bramble', 'A retired knight who still polishes his kettle-helm every morning.',
    { fr: 'realm', shape: 'stout', body: 'metal', legs: 'dark', sleeves: 'metal', accent: 'ember', hat: 'helmet', hatC: 'metal', hatC2: 'ember', extras: ['beard', 'cape'], beardC: 0xe8e8e8, capeC: 'ember', prop: 'flag' },
    { pitch: 0.75 }, ['Hah! Still got it!', 'Stand behind me!', 'My knees! Worth it.']),
  A('rugby_yeti', 'bruiser', 'Tumble', 'A huge, gentle snow-beast who tackles with love.',
    { fr: 'frost', shape: 'round', body: 0xf4f8ff, legs: 0xdde6f2, sleeves: 0xf4f8ff, accent: 0x7fb8e0, hat: 'none', extras: ['scarf'], scarfC: 0xff5a5a, hands: 0xf4f8ff },
    { pitch: 0.6, rate: 0.9 }, ['TACKLE!', 'Hug incoming!', 'Snow problem!']),
  A('slingshot_twin', 'ranger', 'Pebble', 'Never misses a tin can. Rarely misses a critter.',
    { fr: 'meadow', shape: 'bean', h: 1.15, body: 0xff9a2e, legs: 0x4f6a8a, accent: 0xffd23f, hat: 'cap', hatC: 0x4f6a8a, prop: 'ball', skin: 0xf2c19a },
    { pitch: 1.5, rate: 1.2 }, ['Bullseye!', 'Got one!', 'Hold still...']),
  A('drone_wrangler', 'ranger', 'Vex', 'Flies a buzzing drone that does the shooting for her.',
    { fr: 'volt', shape: 'bean', body: 'asphalt', legs: 'dark', sleeves: 'asphalt', accent: 'magenta', hat: 'hood', hatC: 'magenta', eyes: 'glow', extras: ['glow_core'], skin: 0xd99a6c },
    { pitch: 1.2, rate: 1.3 }, ['Drone online.', 'Target painted.', 'Zap!']),
  A('herbalist', 'mender', 'Fennel', 'Carries a satchel of leaves for every kind of ouch.',
    { fr: 'fern', shape: 'bean', body: 'jungle', legs: 0x8a5a36, accent: 'clay', hat: 'headband', hatC: 'clay', extras: ['pack', 'scarf'], scarfC: 'jungle', prop: 'basket', skin: 0xa86b45 },
    { pitch: 1.1 }, ['Hold still, this stings.', 'Leaf on it!', 'All better.']),
  A('lighthouse_nurse', 'mender', 'Nurse Brine', 'Ran the lighthouse infirmary for thirty storms.',
    { fr: 'tide', shape: 'tall', body: 0xf4f0e6, legs: 0x1fa6a8, sleeves: 0xf4f0e6, accent: 'coral', hat: 'bandana', hatC: 'coral', extras: ['apron'], apron: 0xffffff, skin: 0xffd9b3 },
    { pitch: 0.95 }, ['Deep breaths, sailor.', 'Patched up!', 'No running on deck!']),
  A('clockmakers_apprentice', 'tinker', 'Cogwin', 'Fixes clocks, breaks everything else, on purpose.',
    { fr: 'gulch', shape: 'round', body: 'brass', legs: 'dark', accent: 'rust', hat: 'tophat', hatC: 0x2a2228, hatC2: 'brass', extras: ['goggles', 'pack'], prop: 'wrench', skin: 0xffd9b3 },
    { pitch: 1.2, rate: 1.2 }, ['Fire in the hole!', 'Tick, tick... boom.', 'Calibrated!']),
  A('paper_engineer', 'tinker', 'Folda', 'Folds paper bombs that pop like confetti, mostly.',
    { fr: 'fold', shape: 'bean', body: 0x2b6cff, legs: 0xc8a26b, accent: 0xff4d4d, hat: 'cap', hatC: 0xfaf6ec, prop: 'clipboard', skin: 0xf2c19a },
    { pitch: 1.25 }, ['Crease and release!', 'Pop!', 'Folded it!']),
  A('map_thief', 'scout', 'Magpie', 'Has a map of everywhere. Some of them are yours.',
    { fr: 'gloom', shape: 'bean', body: 'violet', legs: 'dark', accent: 'pumpkin', hat: 'hood', hatC: 'dark', extras: ['scarf'], scarfC: 'pumpkin', skin: 0xf2c19a },
    { pitch: 1.3, rate: 1.25 }, ['Shiny over there!', 'I know a shortcut.', 'Finders keepers!']),
  A('cloud_cadet', 'scout', 'Cirrus', 'A sky cadet who spots trouble from a mile up.',
    { fr: 'cloud', shape: 'bean', body: 0x5aa8e8, legs: 0xf4f0e6, accent: 0xd8342c, hat: 'cap', hatC: 0x8a5a2e, extras: ['scarf'], scarfC: 0xd8342c, skin: 0xffd9b3 },
    { pitch: 1.2 }, ['Eyes in the sky!', 'Clear ahead!', 'Spotted something!']),
  A('banjo_ghost', 'bard', 'Plinky', 'A friendly ghost who only knows cheerful songs.',
    { fr: 'gloom', shape: 'ghost', body: 0xf2eeff, eyes: 'button', hat: 'none', hands: 0xf2eeff, sleeves: 0xf2eeff, extras: ['scarf'], scarfC: 'pumpkin' },
    { pitch: 1.35, rate: 0.9 }, ['Plink plonk!', 'A song for courage!', 'Boo-tiful!']),
  A('carnival_caller', 'bard', 'Barker Bo', 'Can make any fight sound like the greatest show on earth.',
    { fr: 'carni', shape: 'stout', body: 0xc8283c, legs: 0xffd23a, sleeves: 0xc8283c, accent: 0xffd23a, hat: 'tophat', hatC: 0xc8283c, hatC2: 0xffd23a, extras: ['mustache', 'vest'], skin: 0xffd9b3, prop: 'whistle' },
    { pitch: 0.9, rate: 1.1 }, ['Step right up!', 'What a show!', 'Applause, applause!']),
];

const ARCH_BY_ID = Object.fromEntries(RPG_ARCHETYPES.map((a) => [a.id, a]));
const ROLE_LABEL = { bruiser: 'Bruiser', ranger: 'Ranger', mender: 'Mender', tinker: 'Tinker', scout: 'Scout', bard: 'Bard' };

// ------------------------------------------------------------------ quest giver looks (townsfolk rig)
const GIVER_LOOKS = {
  elder: { shape: 'bean', body: 0x7a5ab8, legs: 0x4a3a5a, accent: 0xffd23f, hat: 'wizard', hatC: 0x7a5ab8, extras: ['beard', 'cape'], beardC: 0xf2f2f2, capeC: 0x4a3a7a, prop: 'staff', skin: 0xffd9b3 },
  baker: { shape: 'round', body: 0xf4efe6, legs: 0x8a6a4a, accent: 0xff8a5a, hat: 'chef', extras: ['apron'], apron: 0xffffff, prop: 'tray', skin: 0xf2c19a },
  guard: { shape: 'tall', body: 'metal', legs: 'dark', sleeves: 'metal', accent: 0xc8342c, hat: 'helmet', hatC: 'metal', extras: ['cape', 'belt'], capeC: 0xc8342c, prop: 'spear', skin: 0xd99a6c },
  farmer: { shape: 'bean', body: 0x5a8ad8, legs: 0x8a6a4a, accent: 0xffd23f, hat: 'straw', extras: ['belt'], prop: 'basket', skin: 0xf2c19a },
  smith: { shape: 'stout', body: 0x6a4a3a, legs: 'dark', accent: 0xff8a2e, hat: 'bandana', hatC: 0x3a3a46, extras: ['apron', 'mustache'], apron: 0x3a2a22, prop: 'wrench', skin: 0xc8875a },
  scholar: { shape: 'tall', body: 0x2f6a6a, legs: 0x2a2a3a, accent: 0xe8c86a, hat: 'none', extras: ['scarf', 'goggles'], scarfC: 0xe8c86a, prop: 'scroll', skin: 0xffd9b3 },
  merchant: { shape: 'round', body: 0xc89a3a, legs: 0x5a3a2a, accent: 0x8a2a5a, hat: 'tophat', hatC: 0x5a2a4a, hatC2: 0xffd23f, extras: ['vest', 'mustache'], prop: 'clipboard', skin: 0xffd9b3 },
  captain: { shape: 'bean', body: 0x2a4a8a, legs: 0xf4f0e6, accent: 0xffd23f, hat: 'tricorn', hatC: 0x1a2a4a, extras: ['belt', 'beard'], beardC: 0x8a5a2e, prop: 'flag', skin: 0xf2c19a },
  child: { shape: 'bean', h: 1.0, body: 0xff7ab8, legs: 0x4f6a8a, accent: 0x5fd35f, hat: 'cap', hatC: 0x5fd35f, prop: 'ball', skin: 0xffd9b3 },
  witch: { shape: 'tall', body: 0x3a2a4a, legs: 0x2a1a2a, accent: 0x7fdc6a, hat: 'witch', hatC: 0x2a1a3a, extras: ['cape'], capeC: 0x5a2a6a, prop: 'lantern', skin: 0xd8f0c8 },
};
const GIVER_IDS = Object.keys(GIVER_LOOKS);
const FRS = ['meadow', 'star', 'realm', 'tide', 'gulch', 'gloom', 'fern', 'volt', 'champ', 'crumb', 'frost', 'fold', 'dune', 'stomp', 'carni', 'cloud'];
function giverMesh(part, kit) {
  const look = GIVER_LOOKS[str(part, 'look', 'elder', GIVER_IDS)] || GIVER_LOOKS.elder;
  return townsfolk(kit, { fr: str(part, 'style', 'meadow', FRS), ...look });
}
function compMesh(part, kit) {
  const a = ARCH_BY_ID[str(part, 'archetype', 'retired_knight')] || RPG_ARCHETYPES[0];
  const fr = str(part, 'look', '', FRS) || a.look.fr;
  const m = townsfolk(kit, { ...a.look, fr });
  // a little role badge floating at the hip: tells you this one can join
  return m;
}

// ------------------------------------------------------------------ townsfolk-based parts
const giverRec = (part) => ({ id: 'rpg_quest_giver', label: 'Quest Giver', franchise: str(part, 'style', 'meadow', FRS), idle: 'wave', height: 1.5, voice: { pitch: 1 },
  lines: 'Ah, there you are!', bark: '' });
class QuestGiver extends NPC {
  constructor(part, ctx) {
    super(part, ctx, giverRec(part));
    this.isQuestGiver = true;
    this.questList = String(part.props?.quest ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    this._qids = null;
  }
  // the quest ids this giver offers: the ones named in its props, else every quest whose giver is this villager's name / tag
  questIds() {
    const r = R(this.ctx); if (!r) return [];
    if (this._qids) return this._qids;
    const out = [];
    for (const want of this.questList) { const w = norm(want); for (const [id, d] of r.quests) if (id === want || norm(id) === w || norm(d.name) === w) { out.push(id); break; } }
    if (!this.questList.length) for (const [id, d] of r.quests) if (d.giver && (norm(d.giver) === norm(this.displayName) || this.tags.some((t) => norm(t) === norm(d.giver)))) out.push(id);
    for (const id of out) { const d = r.quests.get(id); if (d && !d.giver) d.giver = this.displayName; }
    return (this._qids = out);
  }
  // the one that matters now: the first not finished (and not blocked), else the last
  get rpgQuestId() {
    const r = R(this.ctx); const ids = this.questIds(); if (!r || !ids.length) return null;
    for (const id of ids) { const st = r.questState(id); if (st === 'active') return id; }
    for (const id of ids) { const st = r.questState(id); if (st === 'none') return id; }
    return ids[ids.length - 1];
  }
  set rpgQuestId(v) { /* computed */ }
  interact() {
    const r = R(this.ctx), id = this.rpgQuestId;
    if (!r || !id) return super.interact();
    if (r.questState(id) === 'done' && this.dialogueName) return super.interact();
    const tree = r.giverTalk(this, id);
    if (!tree) return super.interact(); // a Talk / Bring step to this villager: the finished talk completes it
    this._talkTree(tree);
  }
}

const compRec = (a) => ({ id: 'rpg_companion_recruit', label: a.label, franchise: a.look.fr, idle: a.role === 'bard' ? 'sway' : 'bob', height: (a.look.h || 1) * 1.5, voice: a.voice || {}, lines: a.blurb, bark: '',
  ouch: ['Hey! Friendly!', 'Watch it!'] });
class Companion extends NPC {
  constructor(part, ctx) {
    const a = ARCH_BY_ID[str(part, 'archetype', 'retired_knight')] || RPG_ARCHETYPES[0];
    super(part, ctx, compRec(a));
    this.arch = a; this.archId = a.id; this.isRecruit = true;
    if (!str(part, 'name', '')) this.displayName = a.label;
    this.rpgKey = str(part, 'key', '') || part.$pid || (part.spawned ? a.id : part.id) || a.id;
    this.joinCost = Math.max(0, Math.round(num(part, 'cost', 0))); this.joinLevel = Math.max(0, Math.round(num(part, 'minLevel', 0)));
    this.tags.push('companion', a.role, a.id);
    this.joined = false; this.wanderR = Math.min(this.wanderR, 2);
  }
  interact() {
    const r = R(this.ctx); if (!r) return super.interact();
    const a = this.arch, role = ROLE_LABEL[a.role];
    if (this.joined) {
      this._talkTree({ nodes: [{ id: 'a', say: a.barks[(Math.random() * a.barks.length) | 0], choices: [{ label: 'Onward!', goto: '$end' }, { label: 'Wait here for now', do: [{ do: 'rpgLeave' }], goto: 'b' }] }, { id: 'b', say: 'Right. I\'ll be here if you need me.', emote: 'sad' }] });
      return;
    }
    const cost = this.joinCost, lvl = this.joinLevel;
    const yes = cost ? `Join me! (${cost} coins)` : 'Join me!';
    this._talkTree({ nodes: [
      { id: 'a', say: `${a.blurb}`, emote: 'happy' },
      { id: 'b', say: `{gold}${role}{/}: ${roleText(a.role)}${lvl > 1 ? ` I only travel with heroes of level ${lvl} or more.` : ''}`, choices: [{ label: yes, do: [{ do: 'rpgJoin' }], goto: '$end' }, { label: 'Maybe later', goto: 'n' }] },
      { id: 'n', say: 'No rush. I\'ll be around.', goto: '$end' }] });
  }
  onHit(hit, ctx) { if (this.joined) return false; return super.onHit(hit, ctx); }
  think(dt, ctx) {
    const r = R(ctx);
    if (!(this.joined && r)) return super.think(dt, ctx);
    this.t += dt; this.stateT += dt; this.hub.tick(dt);
    if (this.bubbleT > 0) { this.bubbleT -= dt; if (this.bubbleT <= 0) this.bubble = null; }
    if (this.emoteT > 0) { this.emoteT -= dt; if (this.emoteT <= 0) this.emoteKind = null; }
    if (this.talking) { const p = ctx.player; if (p) this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z); this.body.vel.x = 0; this.body.vel.z = 0; }
    else { try { r.companionThink(this, dt); } catch (e) { if (!this._cerr) { this._cerr = true; console.error('[rpg companion]', e); } } }
    if (this.hopT > 0 && this.body.grounded) this.body.vel.y = 6;
    this._markerStep(dt); this._animate(dt, 99);
  }
}
function roleText(role) {
  return { bruiser: 'charges into melee and draws foes off you.', ranger: 'shoots foes up to 12 m away.', mender: 'heals you when you are hurt.', tinker: 'lobs bombs that hit groups.', scout: 'uncovers the map and sniffs out loot.', bard: 'plays a tune: +10% damage while near.' }[role] || '';
}

// ------------------------------------------------------------------ meshes
const GEO = new Map();
const G = (k, make) => { let g = GEO.get(k); if (!g) { g = make(); g.userData.shared = true; GEO.set(k, g); } return g; };
const LOOKS = {
  wooden: { body: 0xb07a45, lid: 0xc08a50, band: 0x6a5a4a, trim: 0xe8c86a, gem: 0x7fdc6a },
  iron: { body: 0x7a8494, lid: 0x8e98a8, band: 0x3a404c, trim: 0xc8d0dc, gem: 0x4d9dff },
  royal: { body: 0x8a2a3a, lid: 0xa8344a, band: 0xffc61a, trim: 0xffe27a, gem: 0xb46bff },
  crystal: { body: 0x5a6aa8, lid: 0x7fa0e8, band: 0xd8f0ff, trim: 0xffffff, gem: 0x8fe3ff },
};
function chestMesh(part, kit) {
  const L = LOOKS[str(part, 'look', 'wooden', Object.keys(LOOKS))] || LOOKS.wooden;
  const root = new THREE.Group(); const refs = {};
  const W = 1.2, D = 0.8, H = 0.55;
  const planks = kit.texMat('planks', L.body);
  root.add(kit.tiledBox ? kit.roundedBox(W, H, D, 0.06, planks) : kit.box(W, H, D, L.body));
  for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) { const b = kit.box(0.1, H + 0.02, D + 0.04, L.band); b.position.x = x; root.add(b); }
  const foot = kit.box(W + 0.06, 0.08, D + 0.06, L.band); root.add(foot);
  // lid hinged at the back edge
  const lid = new THREE.Group(); lid.position.set(0, H, -D / 2); root.add(lid); refs.lid = lid;
  const lg = G('lid', () => { const g = new THREE.CylinderGeometry(0.4, 0.4, 1.2, 16, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2); g.scale(1, 0.75, 1); g.translate(0, 0, 0.4); return g; });
  const lm = kit.mesh(lg, kit.texMat('planks', L.lid)); lid.add(lm);
  for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) { const b = kit.mesh(G('lidband', () => { const g = new THREE.CylinderGeometry(0.415, 0.415, 0.1, 16, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2); g.scale(1, 0.75, 1); g.translate(0, 0, 0.4); return g; }), L.band); b.position.x = x; lid.add(b); }
  // lock plate + gem
  const plate = kit.roundedBox(0.24, 0.26, 0.06, 0.03, L.trim); plate.position.set(0, H - 0.2, D / 2 + 0.01); root.add(plate);
  const gem = new THREE.Mesh(G('gem', () => new THREE.OctahedronGeometry(0.07, 0)), kit.glow ? kit.glow(L.gem) : kit.mat(L.gem)); gem.position.set(0, H - 0.07, D / 2 + 0.06); root.add(gem); refs.gem = gem;
  if (bool(part, 'locked', false)) { const pad = kit.roundedBox(0.16, 0.16, 0.08, 0.03, 0xffc61a); pad.position.set(0, H - 0.34, D / 2 + 0.06); root.add(pad); const sh = kit.torus(0.05, 0.018, 0xc8c8d0); sh.position.set(0, H - 0.2, D / 2 + 0.06); root.add(sh); refs.pad = pad; refs.shackle = sh; }
  // inner glow revealed when the lid opens
  const glow = new THREE.Mesh(G('inner', () => new THREE.BoxGeometry(W - 0.16, 0.04, D - 0.16)), kit.glow ? kit.glow(0xfff2b0) : kit.mat(0xfff2b0)); glow.position.y = H - 0.02; glow.visible = false; root.add(glow); refs.inner = glow;
  root.userData.refs = refs;
  return root;
}
function shrineMesh(part, kit) {
  const st = str(part, 'stat', 'any', [...STATS6, 'any']); const c = STAT_COL[st] ?? STAT_COL.any;
  const root = new THREE.Group(); const refs = {};
  const stone = kit.texMat('stone', 0xc4cbd6);
  root.add(kit.cyl(0.9, 1.05, 0.3, stone, 8));
  const col = kit.cyl(0.42, 0.55, 0.9, stone, 8); col.position.y = 0.3; root.add(col);
  const top = kit.cyl(0.62, 0.5, 0.18, stone, 8); top.position.y = 1.2; root.add(top);
  const ring = kit.torus(0.5, 0.05, c); ring.rotation.x = Math.PI / 2; ring.position.y = 1.36; root.add(ring); refs.ring = ring;
  const cr = new THREE.Group(); cr.position.y = 1.95; root.add(cr); refs.crystal = cr;
  const cm = new THREE.Mesh(G('crys', () => { const g = new THREE.OctahedronGeometry(0.34, 0); g.scale(0.8, 1.45, 0.8); return g; }), kit.glow ? kit.glow(c) : kit.mat(c)); cr.add(cm);
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(G('shard', () => { const g = new THREE.OctahedronGeometry(0.1, 0); g.scale(0.7, 1.4, 0.7); return g; }), kit.mat(c)); const a = (i / 3) * Math.PI * 2; s.position.set(Math.cos(a) * 0.62, -0.2, Math.sin(a) * 0.62); cr.add(s); }
  // rune marks on the plinth face
  for (let i = 0; i < 4; i++) { const r = kit.box(0.12, 0.3, 0.04, c); const a = (i / 4) * Math.PI * 2 + Math.PI / 4; r.position.set(Math.sin(a) * 0.47, 0.55, Math.cos(a) * 0.47); r.rotation.y = a; root.add(r); }
  root.userData.refs = refs;
  return root;
}
function plaqueTexture(text, color) {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); if (!g) return null;
    g.fillStyle = '#2a2230'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#' + color.toString(16).padStart(6, '0'); g.lineWidth = 10; g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#fff2c0'; g.textAlign = 'center'; g.textBaseline = 'middle'; fillFit(g, text, 128, 68, 224, { size: 64, min: 24, weight: 700 }); // fx_signs
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  } catch (e) { return null; }
}
const GATE_COL = { level: 0xffc61a, stat: 0x9b6bff, quest: 0x5fd35f, item: 0x4d9dff, goal: 0xff8a3d };
function gateText(part) {
  const need = str(part, 'need', 'level', Object.keys(GATE_COL)); const v = Math.round(num(part, 'value', 5));
  if (need === 'level') return 'LV ' + v; if (need === 'stat') return (str(part, 'stat', 'might', STATS6).slice(0, 3).toUpperCase()) + ' ' + v; if (need === 'quest') return 'QUEST'; if (need === 'goal') return 'GOAL'; return 'KEY';
}
function gateMesh(part, kit) {
  const need = str(part, 'need', 'level', Object.keys(GATE_COL)); const c = GATE_COL[need];
  const root = new THREE.Group(); const refs = {};
  const stone = kit.texMat('stone', 0xb8bec8);
  for (const x of [-1.95, 1.95]) { const p = kit.roundedBox(0.9, 4.2, 0.9, 0.08, stone); p.position.x = x; root.add(p); const cap = kit.cyl(0.62, 0.62, 0.3, stone, 8); cap.position.set(x, 4.2, 0); root.add(cap); const orb = new THREE.Mesh(G('gorb', () => new THREE.SphereGeometry(0.22, 14, 10)), kit.glow ? kit.glow(c) : kit.mat(c)); orb.position.set(x, 4.72, 0); root.add(orb); }
  const lintel = kit.roundedBox(4.8, 0.7, 1.0, 0.08, stone); lintel.position.y = 3.5; root.add(lintel);
  const tex = plaqueTexture(gateText(part), c);
  const plaque = new THREE.Mesh(G('plq', () => new THREE.PlaneGeometry(1.3, 0.62)), tex ? new THREE.MeshBasicMaterial({ map: tex }) : kit.mat(0x2a2230)); plaque.position.set(0, 3.85, 0.51); root.add(plaque); refs.plaque = plaque;
  const plaqueB = plaque.clone(); plaqueB.rotation.y = Math.PI; plaqueB.position.z = -0.51; root.add(plaqueB);
  const frame = kit.box(1.44, 0.76, 0.06, c); frame.position.set(0, 3.47, 0); root.add(frame);
  // the bars (portcullis): rise into the lintel when the gate opens
  const bars = new THREE.Group(); root.add(bars); refs.bars = bars;
  const barM = kit.mat(0x4a4f5a, { metalness: 0.3 });
  for (let i = 0; i < 7; i++) { const b = kit.cyl(0.07, 0.07, 3.5, barM, 8); b.position.x = -1.35 + i * 0.45; bars.add(b); const tip = kit.cone(0.11, 0.22, barM, 8); tip.rotation.x = Math.PI; tip.position.set(-1.35 + i * 0.45, 0.22, 0); bars.add(tip); }
  for (const y of [0.9, 2.3]) { const h = kit.box(3.0, 0.1, 0.1, barM); h.position.y = y; bars.add(h); }
  root.userData.refs = refs;
  return root;
}
function zoneMesh(part, kit) {
  const elite = bool(part, 'elite', false); const c = elite ? 0xff5a5a : 0xffb02e;
  const g = new THREE.Group();
  const m = new THREE.Mesh(G('zbox', () => { const b = new THREE.BoxGeometry(8, 4, 8); b.translate(0, 2, 0); return b; }), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.12, depthWrite: false }));
  g.add(m);
  const e = new THREE.LineSegments(G('zedge', () => new THREE.EdgesGeometry(m.geometry)), new THREE.LineBasicMaterial({ color: c })); g.add(e);
  const tex = plaqueTexture('LV ' + Math.round(num(part, 'min', 3)) + '-' + Math.round(num(part, 'max', 5)), c);
  if (tex) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false })); s.scale.set(2, 1, 1); s.position.y = 4.6; g.add(s); }
  else { const post = kit.cyl(0.08, 0.08, 4.4, c, 8); g.add(post); }
  return g;
}
function signMesh(part, kit) {
  const root = new THREE.Group(); const refs = {};
  const wood = kit.texMat('planks', 0xa8743f);
  root.add(kit.cyl(0.38, 0.45, 0.25, kit.texMat('stone', 0xb0b8c4), 8));
  const post = kit.cyl(0.1, 0.12, 2.6, wood, 8); root.add(post);
  for (const [y, a, w] of [[2.0, 0.25, 1.3], [1.55, -0.35, 1.1]]) { const b = kit.roundedBox(w, 0.32, 0.08, 0.04, wood); const g = new THREE.Group(); g.position.y = y; g.rotation.y = a; b.position.x = w / 2 - 0.1; g.add(b); const tip = kit.cone(0.16, 0.2, 0xa8743f, 3); tip.rotation.z = -Math.PI / 2; tip.position.set(w - 0.06, 0.16, 0); g.add(tip); root.add(g); }
  const arm = kit.box(0.5, 0.06, 0.06, 0x3a3a46); arm.position.set(-0.25, 2.45, 0); root.add(arm);
  const lamp = new THREE.Group(); lamp.position.set(-0.45, 2.1, 0); root.add(lamp);
  lamp.add(kit.roundedBox(0.24, 0.3, 0.24, 0.04, 0x3a3a46));
  const glass = new THREE.Mesh(G('lglass', () => { const g = new THREE.BoxGeometry(0.17, 0.2, 0.17); g.translate(0, 0.15, 0); return g; }), kit.mat(0x5a6a7a)); lamp.add(glass); refs.glass = glass;
  root.userData.refs = refs; root.userData.glassOn = kit.glow ? kit.glow(0x8fd8ff) : kit.mat(0x8fd8ff); root.userData.glassOff = glass.material;
  return root;
}
function markerMesh(part, kit) {
  const root = new THREE.Group();
  const c = new THREE.Color(str(part, 'color', '#ffb02e')).getHex();
  root.add(kit.cyl(0.05, 0.05, 1.6, 0x8a6a46, 8));
  const flag = kit.box(0.6, 0.36, 0.03, c); flag.position.set(0.3, 1.18, 0); root.add(flag);
  const ring = kit.torus(0.45, 0.04, c); ring.rotation.x = Math.PI / 2; ring.position.y = -0.4; root.add(ring);
  return root;
}
function restMesh(part, kit) {
  const root = new THREE.Group(); const refs = {};
  const roll = kit.roundedBox(0.9, 0.16, 1.9, 0.07, 0x4d8dff); roll.position.set(-0.9, 0, 0); root.add(roll);
  const pillow = kit.roundedBox(0.7, 0.14, 0.35, 0.06, 0xf4f0e6); pillow.position.set(-0.9, 0.16, -0.7); root.add(pillow);
  for (let i = 0; i < 6; i++) { const s = kit.sphere(0.16, kit.texMat('stone', 0x9aa3ad)); const a = (i / 6) * Math.PI * 2; s.position.set(0.7 + Math.cos(a) * 0.45, -0.06, Math.sin(a) * 0.45); root.add(s); }
  for (let i = 0; i < 3; i++) { const l = kit.cyl(0.07, 0.07, 0.8, 0x8a5a2e, 8); l.rotation.z = Math.PI / 2; l.rotation.y = (i / 3) * Math.PI; l.position.set(0.7, 0.1, 0); root.add(l); }
  const fire = new THREE.Group(); fire.position.set(0.7, 0.15, 0); root.add(fire); refs.fire = fire;
  for (const [s, c, y] of [[0.26, 0xff8a2e, 0], [0.17, 0xffd23f, 0.1]]) { const f = new THREE.Mesh(G('flame' + s, () => { const g = new THREE.ConeGeometry(s, s * 2.4, 8); g.translate(0, s * 1.2, 0); return g; }), kit.glow ? kit.glow(c) : kit.mat(c)); f.position.y = y; fire.add(f); }
  root.userData.refs = refs;
  return root;
}
// a loot drop: a pouch, a coin stack, an orb or a gear token in its rarity colour (+ a beam for rare and better)
function dropMesh(part, kit) {
  const d = part?.props?.drop || {}; const g = new THREE.Group(); const spin = new THREE.Group(); g.add(spin); g.userData.refs = { spin };
  const rar = d.kind === 'gear' ? d.gear?.rarity || 'plain' : 'plain'; const c = RARITY_COL[rar] ?? 0xffffff;
  if (d.kind === 'sparks') { for (let i = 0; i < 3; i++) { const coin = kit.cyl(0.16, 0.16, 0.05, 0xffd23f, 14); coin.position.y = i * 0.06; spin.add(coin); } }
  else if (d.kind === 'xp') { spin.add(new THREE.Mesh(G('xporb', () => new THREE.IcosahedronGeometry(0.18, 1)), kit.glow ? kit.glow(0x7fd8ff) : kit.mat(0x7fd8ff))); }
  else if (d.kind === 'clothes') { const m = clothesMesh({ props: { gives: d.key, colours: d.colours, dress: d.dress } }); m.scale.setScalar(0.6); m.position.y = -0.25; spin.add(m); }
  else if (d.kind === 'gear' || d.kind === 'weapon') {
    const blade = kit.box(0.08, 0.5, 0.03, 0xe8ecf6); blade.position.y = 0.12; spin.add(blade);
    const guard = kit.box(0.26, 0.05, 0.06, c); guard.position.y = 0.1; spin.add(guard);
    const hilt = kit.cyl(0.03, 0.03, 0.14, 0x6a4a3a, 6); hilt.position.y = -0.04; spin.add(hilt);
    const ring = kit.torus(0.3, 0.025, c); ring.rotation.x = Math.PI / 2; ring.position.y = -0.1; spin.add(ring);
  } else { const bag = kit.sphere(0.17, 0xc8925a); bag.scale.set(1, 0.9, 1); bag.position.y = -0.12; spin.add(bag); const tie = kit.cyl(0.05, 0.09, 0.1, 0xe8c86a, 8); tie.position.y = 0.17; spin.add(tie); }
  if ((RARITY_RANK[rar] || 0) >= 2) {
    const beam = new THREE.Mesh(G('beam', () => { const b = new THREE.CylinderGeometry(0.08, 0.16, 6, 10, 1, true); b.translate(0, 3, 0); return b; }), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = -0.2; g.add(beam); g.userData.refs.beam = beam;
  }
  return g;
}

// ------------------------------------------------------------------ mech parts
// a talk-style interactable through the NPC hub (prompt bubble, Action key)
function makeInteractable(e, range, bubbleY) { e.talkRange = range; e.bubbleY = bubbleY; e.bubble = null; e.bubbleT = 0; e.hub = npcHub(e.ctx); e.hub.add(e); }
function tickBubble(e, dt) { if (e.bubbleT > 0) { e.bubbleT -= dt; if (e.bubbleT <= 0) e.bubble = null; } }
const say = (e, text, t = 2.5) => { e.bubble = text; e.bubbleT = t; };

class LootChest extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.isChest = true; this.opened = false; this.openT = 0; this.dropped = false; this.label = str(part, 'name', 'Chest'); this._reg = false; this.fxT = 0;
    makeInteractable(this, 2.2, 1.5); this.prompt = 'Open';
  }
  get key() { return 'chest:' + (this.part.$pid || this.part.id || `${Math.round(this.pos.x)},${Math.round(this.pos.z)}`); }
  canInteract() { return !this.opened && !this.inactive; }
  // once in this save
  get spent() { const r = R(this.ctx); return r ? r.shrineUsed(this.key) : !!this.ctx.bag && !this.ctx.bag.once(this.key, true); }
  spend() { const r = R(this.ctx); if (r) r.useShrine(this.key); else this.ctx.bag?.once(this.key); }
  step(dt, ctx) {
    this.hub.tick(dt); tickBubble(this, dt);
    const r = R(ctx);
    if (!this._reg) { this._reg = true; this.off = r?.registerChest(this); if (bool(this.part, 'once', true) && this.spent) this.setOpened(); }
    const lid = this.refs.lid;
    if (this.openT > 0 && lid) {
      this.openT += dt; const k = Math.min(1, this.openT / 0.45); const e = 1 - Math.pow(1 - k, 3);
      lid.rotation.x = -1.95 * e + Math.sin(Math.min(1, this.openT / 0.9) * Math.PI * 3) * 0.12 * (1 - Math.min(1, this.openT / 0.9));
      if (!this.dropped && this.openT > 0.3) { this.dropped = true; this.spill(); }
      this.visScale.setScalar(1 + Math.max(0, 0.12 - this.openT * 0.3));
    }
    if (!this.opened && this.refs.gem) { this.refs.gem.rotation.y += dt * 2; if ((this.fxT -= dt) <= 0) { this.fxT = 1.2; this.burst('sparkle', this.world(0, 0.9, 0), { count: 2, color: 0xfff2b0 }); } }
  }
  setOpened() { this.opened = true; this.dropped = true; this.openT = 0; if (this.refs.lid) this.refs.lid.rotation.x = -1.95; if (this.refs.inner) this.refs.inner.visible = false; for (const k of ['pad', 'shackle']) if (this.refs[k]) this.refs[k].visible = false; }
  interact() {
    if (this.opened) return;
    if (bool(this.part, 'locked', false)) {
      if (!this.ctx.game?.useKey?.()) { say(this, 'Locked. It needs a key.'); this.sfx('empty'); this.visScale.set(1.06, 0.94, 1.06); return; }
      for (const k of ['pad', 'shackle']) if (this.refs[k]) this.refs[k].visible = false; this.sfx('unlock');
    }
    this.opened = true; this.openT = 0.001; if (this.refs.inner) this.refs.inner.visible = true;
    if (bool(this.part, 'once', true)) this.spend();
    this.sfx('chest', { pitch: 1 }); this.sfx('pop', { pitch: 0.8 });
    this.burst('sparkle', this.world(0, 0.8, 0), { count: 24, color: 0xfff2b0 });
    try { this.ctx.rules?.fire?.('chestOpened', { group: this.label, entity: this }); } catch (e) {}
  }
  lootOpts() { const lvl = Math.round(num(this.part, 'level', 0)); return { level: lvl > 0 ? lvl : R(this.ctx)?.level, extraRoll: str(this.part, 'look', 'wooden') === 'royal' }; }
  spill() {
    if (this.part.props?.$inside) { this.ctx.inside?.fire(this, 'opened', this.world(0, 0.7, 0)); if (this.ctx.inside?.of(this)?.none) say(this, 'Empty... just dust.', 2); return; }
    const r = R(this.ctx) || { spawnDrops: (at, l) => this.ctx.loot?.drop(at, l), roll: (t) => this.ctx.loot?.roll(t) || [] };
    if (str(this.part, 'contents', 'table') === 'clothes_item') { const { gives = 'hat:cap', colours = null, dress = null } = this.part.props || {}; r.spawnDrops(this.world(0, 0.7, 0.3), [{ kind: 'clothes', key: gives, colours, dress }]); return; }
    const table = str(this.part, 'table', 'treasure_s') || 'treasure_s';
    const drops = r.roll(table, this.lootOpts());
    r.spawnDrops(this.world(0, 0.7, 0.3), drops);
    if (!drops.length) say(this, 'Empty... just dust.', 2);
  }
  dispose() { try { this.off?.(); this.hub.remove(this); } catch (e) {} super.dispose?.(); }
}

class StatShrine extends Mech {
  constructor(part, ctx) { super(part, ctx); this.mode = str(part, 'mode', 'point', ['point', 'skill', 'blessing', 'respec']); this.cool = 0; makeInteractable(this, 2.4, 2.8); this.prompt = 'Touch'; }
  get key() { return 'shrine:' + (this.part.$pid || this.part.id || `${Math.round(this.pos.x)},${Math.round(this.pos.z)}`); }
  // without the RPG kit: Lad's own stats and skills (play/growth.js)
  get g() { const g = this.ctx.growth; return g && (this.mode === 'skill' ? g.skills : this.mode === 'respec' ? g.skills || g.stats : g.stats) ? g : null; }
  spent() { const r = R(this.ctx), once = this.mode === 'point' || this.mode === 'skill'; return once && (r ? r.shrineUsed(this.key) : !!this.g && !this.g.once(this.key, true)); }
  canInteract() { return !!(R(this.ctx) || this.g) && !this.spent() && this.cool <= 0; }
  step(dt) {
    this.hub.tick(dt); tickBubble(this, dt); if (this.cool > 0) this.cool -= dt;
    const cr = this.refs.crystal, sp = this.spent();
    if (cr) { cr.rotation.y += dt * (sp ? 0.3 : 1.2); cr.position.y = 1.95 + Math.sin(this.t * 2) * (sp ? 0.02 : 0.1); cr.scale.setScalar(sp ? 0.7 : 1); }
    if (this.refs.ring) this.refs.ring.rotation.z += dt * 0.8;
    if (!sp && Math.floor(this.t * 1.5) !== Math.floor((this.t - dt) * 1.5)) this.burst('sparkle', this.world(0, 2.0, 0), { count: 2, color: STAT_COL[str(this.part, 'stat', 'any')] ?? 0xffffff });
  }
  interact() {
    const r = R(this.ctx); if (!r) return this.give(); const st = str(this.part, 'stat', 'any', [...STATS6, 'any']); const n = Math.max(1, Math.round(num(this.part, 'amount', 1)));
    const at = this.world(0, 2, 0);
    switch (this.mode) {
      case 'point': r.givePoints(n, 'stat'); r.useShrine(this.key); r.banner(`+${n} stat point${n > 1 ? 's' : ''}`, 'Spend it in the journal', 'level'); r.openBook?.('char'); break;
      case 'skill': r.givePoints(n, 'skill'); r.useShrine(this.key); r.banner(`+${n} skill point${n > 1 ? 's' : ''}`, 'Learn a skill in the journal', 'level'); r.openBook?.('skills'); break;
      case 'blessing': { const s = st === 'any' ? STATS6[(Math.random() * 6) | 0] : st; const amt = 3 * n; r.addBuff({ id: 'shrine_' + s, t: 180, stats: { [s]: amt }, label: `Blessing: ${r.statLabel(s)} +${amt}` }); r.feed(`Blessing: ${r.statLabel(s)} +${amt} for 3 minutes`, '#' + (STAT_COL[s] || 0xffffff).toString(16).padStart(6, '0')); this.cool = 30; break; }
      case 'respec': { const a = r.resetStats(); const b = r.respec(); r.feed(`Refunded ${a} stat and ${b} skill points`, '#fff2b0'); r.openBook?.('char'); this.cool = 2; break; }
      default: break;
    }
    this.burst('sparkle', at, { count: 30, color: STAT_COL[st] ?? 0xffffff }); this.burst('ring', this.world(0, 0.3, 0), { size: 2.2, color: STAT_COL[st] ?? 0xffffff }); this.sfx('unlock', { pitch: 1.2 });
  }
  give() {
    const g = this.g, C = this.ctx, n = Math.max(1, Math.round(num(this.part, 'amount', 1))), say = (t) => C.game?.toast?.(t); if (!g) return; let col = 0xffffff;
    if (this.mode === 'point' || this.mode === 'skill') { if (!g.once(this.key)) return; g.givePoints(n, this.mode === 'skill' ? 'skill' : 'stat'); say(`+${n} ${this.mode === 'skill' ? 'skill' : 'stat'} point${n > 1 ? 's' : ''}`); C.journal?.open?.(this.mode === 'skill' ? 'skills' : 'stats'); }
    else if (this.mode === 'blessing') { const want = str(this.part, 'stat', 'any'), s = g.statOf(want) || g.stats[Math.floor(C.rng() * g.stats.length)]; if (!s) return; col = parseInt(s.color.slice(1), 16); C.effects.set('shrine:' + s.id, [{ id: 'stat:' + s.id, value: 3 * n }], { secs: 180 }); say(`+${3 * n} ${s.label} for 3 minutes`); this.cool = 30; }
    else { const back = g.respec(); say(back ? `${back} point${back > 1 ? 's' : ''} back in your hand` : 'No points to take back'); this.cool = 2; if (back) C.journal?.open?.(g.stats ? 'stats' : 'skills'); }
    this.burst('sparkle', this.world(0, 2, 0), { count: 30, color: col }); this.burst('ring', this.world(0, 0.3, 0), { size: 2.2, color: col }); this.sfx('unlock', { pitch: 1.2 });
  }
  dispose() { try { this.hub.remove(this); } catch (e) {} super.dispose?.(); }
}

class LevelGate extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = false; this.lift = 0; this.hintT = 0; this.need = str(part, 'need', 'level', Object.keys(GATE_COL)); this.value = Math.round(num(part, 'value', 5)); }
  met(r) {
    switch (this.need) {
      case 'level': return ladLevel(this.ctx) >= this.value;
      case 'stat': { const g = this.ctx.growth, s = str(this.part, 'stat', 'might'); return (r ? r.stat(s) : g?.value?.(s) || 0) >= this.value; }
      case 'quest': { const q = str(this.part, 'quest', ''); if (!r) return this.ctx.quests?.state(q) === 'done'; const w = norm(q); for (const [id, d] of r.quests) if (id === q || norm(d.name) === w || norm(id) === w) return r.questState(id) === 'done'; return false; }
      case 'goal': return !!this.ctx.objectives?.reached?.(str(this.part, 'goal', ''));
      case 'item': return (r || this.ctx.bag)?.count(str(this.part, 'item', 'old_key')) > 0;
      default: return false;
    }
  }
  why(r) {
    if (this.need === 'level') return `Level ${this.value} needed (you are ${ladLevel(this.ctx)})`;
    if (this.need === 'stat') { const s = str(this.part, 'stat', 'might'), g = this.ctx.growth; if (!r) return `${g?.statOf?.(s)?.label || s} ${this.value} needed (you have ${g?.value?.(s) || 0})`; return `${r.statLabel(s)} ${this.value} needed (you have ${r.stat(s)})`; }
    if (this.need === 'quest') { const q = str(this.part, 'quest', ''); return `Finish "${this.ctx.quests?.nameOf(q) || q}" first`; }
    if (this.need === 'goal') { const g = this.ctx.objectives?.soFar?.(str(this.part, 'goal', '')); return g ? `${g.text}${g.count > 1 ? ` (${g.n} of ${g.count})` : ''}` : 'Its goal is not chosen yet'; }
    return `You need ${(r?.itemLabel ? r.itemLabel(str(this.part, 'item', 'old_key')) : itemInfo(str(this.part, 'item', 'old_key'))?.label) || 'the right key'}`;
  }
  step(dt, ctx) {
    const r = R(ctx), say = (t, c) => (r ? r.feed(t, c) : ctx.game?.toast?.(t));
    if (this.hintT > 0) this.hintT -= dt;
    if (!this.open && this.met(r)) {
      const p = this.player; const near = p && p.pos.distanceTo(this.pos) < 10;
      this.open = true; this.setColEnabled(3, false);
      if (near) { this.sfx('unlock'); this.burst('sparkle', this.world(0, 3.6, 0), { count: 30, color: GATE_COL[this.need] }); say(str(this.part, 'openText', 'The gate rumbles open!'), '#fff2b0'); }
    }
    if (!this.open) { const p = this.player; if (p && this.hintT <= 0 && p.pos.distanceTo(this.pos) < 4.5) { this.hintT = 6; say(this.why(r), '#ffb86b'); r?.popNum?.({ pos: this.world(0, 3, 0), body: { height: 0.4 } }, this.why(r), 'guard'); } }
    const target = this.open ? 1 : 0; this.lift += (target - this.lift) * Math.min(1, dt * 2.2);
    if (this.refs.bars) this.refs.bars.position.y = this.lift * 3.1;
  }
}

class LevelZone extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group() });
    this.isRpgZone = true; this._reg = false;
    const a = Math.round(num(part, 'min', 3)), b = Math.round(num(part, 'max', 5)); this.lo = Math.max(1, Math.min(a, b)); this.hi = Math.max(1, Math.max(a, b)); this.elite = bool(part, 'elite', false);
  }
  contains(p) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
    const lx = dx * c + dz * s, lz = -dx * s + dz * c, hx = 4 * (this.scale.x || 1), hz = 4 * (this.scale.z || 1), h = 4 * (this.scale.y || 1);
    return Math.abs(lx) <= hx && Math.abs(lz) <= hz && p.y >= this.pos.y - 1.5 && p.y <= this.pos.y + h + 1.5;
  }
  lvlAt(rng) { return this.lo + Math.floor((rng ? rng() : Math.random()) * (this.hi - this.lo + 1)); }
  update() { const r = R(this.ctx); if (!this._reg && r) { this._reg = true; this.off = r.registerZone(this); } }
  dispose() { try { this.off?.(); } catch (e) {} }
}

class Waypost extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isWaypost = true; this.label = str(part, 'name', 'Waypost'); this._reg = false; this.lit = false; makeInteractable(this, 2.3, 2.9); this.prompt = 'Travel'; }
  get key() { return this.part.$pid || this.part.id || `${Math.round(this.pos.x)},${Math.round(this.pos.z)}`; }
  canInteract() { return !!(R(this.ctx) || this.ctx.map?.on); }
  step(dt, ctx) {
    this.hub.tick(dt); tickBubble(this, dt);
    const r = R(ctx), M = ctx.map; if (!r && !M) return;
    if (r && !this._reg) { this._reg = true; this.off = r.registerSignpost(this); }
    const on = r ? r.signpostOn(this) : M.lit(this);
    if (on !== this.lit) { this.lit = on; const g = this.refs.glass; if (g) g.material = on ? this.object3D.userData.glassOn : this.object3D.userData.glassOff; }
    // walking past one is enough to find it
    if (!on) { const p = this.player; if (p && p.pos.distanceTo(this.pos) < 3.2) this.activate(); }
  }
  activate() { const r = R(this.ctx); if (r ? r.activateSignpost(this) : this.ctx.map?.light(this)) { this.burst('sparkle', this.world(-0.45, 2.3, 0), { count: 20, color: 0x8fd8ff }); this.sfx('chime'); say(this, `${this.label} found!`, 2.5); } }
  interact() { const r = R(this.ctx); this.activate(); if (r) r.openBook?.('map'); else this.ctx.journal?.open('map'); }
  dispose() { try { this.off?.(); this.hub.remove(this); } catch (e) {} super.dispose?.(); }
}

class MapMarker extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.isMapMarker = true; this.label = str(part, 'label', '') || str(part, 'name', 'Marker'); this.icon = str(part, 'icon', 'pin'); this.showPin = bool(part, 'pin', true); this._reg = false;
    if (!bool(part, 'visible', true) && this.object3D) this.object3D.visible = false;
    makeInteractable(this, Math.max(1.5, num(part, 'radius', 2)), 1.8);
  }
  get prompt() { return R(this.ctx)?.useAtPrompt(this) || this.ctx.quests?.verb(this) || 'Use'; }
  canInteract() { return !!(R(this.ctx)?.useAtPrompt(this) || this.ctx.quests?.verb(this)); }
  step(dt, ctx) { this.hub.tick(dt); tickBubble(this, dt); const r = R(ctx); if (!this._reg && r) { this._reg = true; this.off = r.registerMarker(str(this.part, 'name', 'marker'), this); } }
  interact() { const r = R(this.ctx); if (r?.useAtSpot(this) || this.ctx.quests?.use(this)) { this.sfx('unlock'); say(this, 'Done!', 1.5); } }
  dispose() { try { this.off?.(); this.hub.remove(this); } catch (e) {} super.dispose?.(); }
}

class RestSpot extends Mech {
  constructor(part, ctx) { super(part, ctx); makeInteractable(this, 2.6, 1.4); this.prompt = 'Rest'; this.cool = 0; }
  canInteract() { return this.cool <= 0; }
  step(dt) {
    this.hub.tick(dt); tickBubble(this, dt); if (this.cool > 0) this.cool -= dt;
    const f = this.refs.fire; if (f) { const k = 1 + Math.sin(this.t * 13) * 0.08 + Math.sin(this.t * 7.3) * 0.06; f.scale.set(1, k, 1); f.rotation.y += dt * 2; }
    if (Math.floor(this.t * 3) !== Math.floor((this.t - dt) * 3)) this.burst('fire', this.world(0.7, 0.5, 0), { count: 1, size: 0.4 });
  }
  interact() {
    const r = R(this.ctx), g = this.ctx.game; this.cool = 3;
    if (r) { r.heal(r.maxHp, true); for (const c of r.companions) c.dead = false; } else { g?.heal?.(g.maxHearts); this.ctx.pals?.healAll?.(); }
    try { this.ctx.game?.setCheckpoint?.(this.world(0, 0.2, 1.6), this.yaw); } catch (e) {}
    const said = `${str(this.part, 'name', 'Campsite')}: rested. You will start here if you fall.`; if (r) r.feed(said, '#7dff9a'); else g?.toast?.(said);
    this.burst('sparkle', this.world(-0.9, 0.8, 0), { count: 24, color: 0x7dff9a }); this.sfx('heal');
  }
  dispose() { try { this.hub.remove(this); } catch (e) {} super.dispose?.(); }
}

class Drop extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { colliders: [] });
    this.drop = part.props?.drop || null; this.isRpgDrop = true; this.vel = new THREE.Vector3(); this.t = 0; this.landed = false; this.magnet = false; this.got = false;
    this.spin = this.object3D.userData.refs?.spin || null; this.beam = this.object3D.userData.refs?.beam || null;
  }
  update(dt, ctx) {
    this.t += dt; const p = ctx.player;
    if (!this.landed) {
      this.vel.y -= 22 * dt; this.pos.addScaledVector(this.vel, dt);
      const g = ctx.world?.groundAt?.(this.pos.x, this.pos.z, this.pos.y + 0.6, 3);
      if (this.vel.y < 0 && g && this.pos.y <= g.y + 0.3) { this.pos.y = g.y + 0.3; this.landed = true; this.vel.set(0, 0, 0); }
      if (this.t > 2.5 || this.pos.y < (ctx.world?.killY ?? -50) + 2) { this.landed = true; this.magnet = true; }
    }
    if (this.spin) { this.spin.rotation.y += dt * 3; this.spin.position.y = this.landed ? 0.1 + Math.sin(this.t * 3) * 0.08 : 0; }
    if (this.beam) this.beam.material.opacity = 0.25 + Math.sin(this.t * 4) * 0.1;
    if (!p || p.dead || this.got) return;
    const tx = p.pos.x, ty = p.pos.y + 0.8, tz = p.pos.z; const d = Math.hypot(tx - this.pos.x, ty - this.pos.y, tz - this.pos.z);
    if (this.t > 0.6 && (d < 3 || this.magnet || (this.landed && this.t > 1.2 && d < 12))) {
      const sp = Math.min(22, 6 + this.t * 6); const k = Math.min(1, (sp * dt) / Math.max(0.001, d));
      this.pos.x += (tx - this.pos.x) * k; this.pos.y += (ty - this.pos.y) * k; this.pos.z += (tz - this.pos.z) * k; this.landed = true;
      if (d < 0.9) this.collect(ctx);
    }
    if (this.t > 90) ctx.despawn?.(this);
  }
  collect(ctx) { if (this.got) return; this.got = true; try { const r = R(ctx); if (r) r.pickup(this.drop); else ctx.loot?.take(this.drop); } catch (e) { console.error('[rpg drop]', e); } try { ctx.particles?.burst('sparkle', this.pos.clone(), { count: 8, color: 0xfff2b0 }); } catch (e) {} ctx.despawn?.(this); }
}

// ------------------------------------------------------------------ defs
const common = { tier: 0, kits: ['rpg'], kit: 'rpg' };
const STYLE_OPTS = FRS;
const defs = [
  {
    ...common, id: 'rpg_quest_giver', category: 'items', inside: { when: ['talked', 'hit'] }, label: 'Quest Giver', size: [1, 1.6, 1], scaleMode: 'uniform', npc: true,
    tags: ['rpg', 'quest', 'giver', 'npc', 'townsfolk', 'people', 'kit:rpg'],
    description: 'A villager with a quest: shows a gold ! until you accept, a grey ? while it runs and a green ? when you can hand it in. Make the quest in the level\'s settings, under Goals, with this villager as its giver',
    props: {
      name: T('Name', 'Elder Bramwell', 'Shown in dialogue, the quest log and the map. Quests whose Giver is this name are offered here automatically'),
      quest: { ...T('Quests (names)', '', 'Only these quests, with commas between them. Empty: every quest whose giver is this villager'), showIf: (p) => !!p.props?.quest },
      look: S('Look', GIVER_IDS, 'elder', 'Outfit: ' + GIVER_IDS.join(', ')),
      style: S('Palette', STYLE_OPTS, 'meadow', 'Franchise colours for the outfit'),
      lines: T('Chatter (after quests)', 'Lovely day for an adventure!', 'What the villager says once its quests are done (or with none). Lines split by |'),
      dialogue: T('Conversation (Story)', '', 'A Story conversation that replaces the chatter once the quests are done'),
      bark: T('Greeting bubble', '', 'Said when you walk close'),
      wander: N('Wander radius', 1.5, 0, 20, 0.5, 'How far it strolls from its spot'),
      tag: T('Quest tag', '', 'Another name quests can use for this villager'),
    },
    buildMesh: (part, kit) => giverMesh(part, kit),
    create: (part, ctx) => new QuestGiver(part, ctx),
  },
  {
    ...common, id: 'rpg_loot_chest', category: 'items', inside: { when: ['opened'], old: ({ contents, table = 'treasure_s', gives = 'hat:cap', colours, dress }) => (contents === 'clothes_item' ? [{ piece: 'clothes_item', props: { gives, ...(colours && { colours }), ...(dress && { dress }) } }] : { table }) }, label: 'Loot Chest', size: [1.3, 1.0, 0.9], scaleMode: 'none',
    tags: ['rpg', 'loot', 'chest', 'treasure', 'drop', 'kit:rpg'],
    description: 'A chest that bursts open with a loot table: things for the bag, weapons, clothes, coins, any piece. Lock it to need a key. Once: it stays open in this save',
    props: {
      contents: { type: 'select', label: 'Contents', options: [{ value: 'table', label: 'Loot table' }, { value: 'clothes_item', label: 'Clothes' }], default: 'table', showIf: (p) => !p.props?.$inside, tip: 'A loot table, or clothes you pick: Lad puts them on, and they go into his wardrobe' },
      gives: { type: 'text', label: 'Clothes', default: 'hat:cap', hidden: true, tip: 'What is inside' }, colours: { type: 'object', label: 'Colours', hidden: true, tip: 'Its colours' }, dress: { type: 'object', label: 'What the outfit looks like', hidden: true, tip: 'Kept with the piece' },
      table: { ...T('Loot table', 'treasure_s', LOOT_TIP), showIf: (p) => !p.props?.$inside && p.props?.contents !== 'clothes_item' },
      look: S('Look', Object.keys(LOOKS), 'wooden', 'Wooden, iron, royal (rolls the table twice for gear) or crystal'),
      level: { ...N('Loot level', 0, 0, 50, 1, 'Level of the gear inside, in an old RPG level (0 = the hero\'s level)'), hidden: true },
      locked: BO('Locked', false, 'Needs one key to open'),
      once: BO('Once per save', true, 'Off: it is full again whenever the level restarts'),
      name: T('Name', 'Chest', 'Shown on the map once seen'),
    },
    emits: ['chestOpened'], accepts: ['appear', 'vanish', 'toggle'],
    buildMesh: (part, kit) => chestMesh(part, kit),
    colliders: () => [box(1.2, 0.95, 0.8)],
    create: (part, ctx) => new LootChest(part, ctx),
  },
  {
    ...common, id: 'rpg_stat_shrine', category: 'items', label: 'Stat Shrine', size: [2.1, 2.6, 2.1], scaleMode: 'none',
    tags: ['rpg', 'stat', 'shrine', 'crystal', 'level', 'skill', 'respec', 'kit:rpg'],
    description: 'A floating crystal on a plinth. Point: +1 stat point (once). Skill: +1 skill point (once). Blessing: a stat boost for 3 minutes. Respec: refund every stat and skill point',
    props: {
      mode: S('Gives', ['point', 'skill', 'blessing', 'respec'], 'point', 'point = a stat point, skill = a skill point (both once per save), blessing = +3 x amount to the stat for 3 min, respec = refund all points'),
      stat: { ...S('Stat (colour, blessing)', [...STATS6, 'any'], 'any', 'Crystal colour, and the stat a blessing raises (any = random)'), stats: true },
      amount: N('Amount', 1, 1, 5, 1, 'Points given (point / skill) or blessing strength'),
    },
    buildMesh: (part, kit) => shrineMesh(part, kit),
    colliders: () => [cyl(1.0, 1.3)],
    create: (part, ctx) => new StatShrine(part, ctx),
  },
  {
    ...common, id: 'rpg_companion_recruit', category: 'items', inside: { when: ['talked', 'hit'] }, label: 'Companion', size: [1, 1.6, 1], scaleMode: 'uniform', npc: true,
    tags: ['rpg', 'companion', 'party', 'ally', 'follower', 'recruit', 'npc', 'people', 'kit:rpg'],
    description: 'Someone who can join your party (2 at once): they follow, fight by role and use a skill. Bruiser, Ranger, Mender, Tinker, Scout or Bard. They travel with you to other levels of the game',
    props: {
      archetype: S('Companion', RPG_ARCHETYPES.map((a) => a.id), 'retired_knight', RPG_ARCHETYPES.map((a) => `${a.id}: ${a.label} (${ROLE_LABEL[a.role]})`).join(' | ')),
      name: T('Name', '', 'Empty = the companion\'s own name'),
      look: S('Palette', ['', ...STYLE_OPTS], '', 'Empty = their own colours'),
      cost: N('Price (coins)', 0, 0, 999, 5, 'Coins to hire them (0 = joins for free)'),
      minLevel: N('Needs level', 0, 0, 50, 1, 'Joins only heroes of this level or more'),
      wander: N('Wander radius', 1.5, 0, 10, 0.5, 'How far they stroll before joining'),
    },
    buildMesh: (part, kit) => compMesh(part, kit),
    create: (part, ctx) => new Companion(part, ctx),
  },
  {
    ...common, id: 'rpg_companion', category: 'items', label: 'Companion (travelling)', hidden: true, size: [1, 1.6, 1], scaleMode: 'none', npc: true,
    tags: ['rpg', 'companion', 'kit:rpg'], description: 'A party member carried over from another level (spawned by the RPG layer)',
    props: { archetype: S('Companion', RPG_ARCHETYPES.map((a) => a.id), 'retired_knight'), name: T('Name', ''), look: S('Palette', ['', ...STYLE_OPTS], ''), key: T('Key', ''), joined: BO('Joined', true) },
    buildMesh: (part, kit) => compMesh(part, kit),
    create: (part, ctx) => new Companion(part, ctx),
  },
  {
    ...common, id: 'rpg_level_gate', category: 'items', label: 'Level Gate', size: [4.8, 4.9, 1], scaleMode: 'none',
    tags: ['rpg', 'gate', 'door', 'level', 'lock', 'requirement', 'kit:rpg'],
    description: 'A portcullis with a plaque: the bars rise once the hero reaches a level, has enough of a stat, finished a quest, reached a goal or has something in the bag. Walk up to see what it needs',
    props: {
      need: S('Opens when', Object.keys(GATE_COL), 'level', 'level = hero level, stat = a stat at least, quest = a quest is done, item = an item in the bag, goal = one of the goals made for several places (Level settings, Goals)'),
      value: { ...N('Level / stat value', 5, 1, 50, 1, 'The level or stat value needed'), showIf: (p) => ['level', 'stat'].includes(p.props?.need ?? 'level') },
      stat: { ...S('Stat', STATS6, 'might', 'Which one'), stats: true, showIf: (p) => p.props?.need === 'stat' },
      quest: { type: 'select', options: [], label: 'Quest', default: '', from: 'quests', tip: 'The quest that must be finished', showIf: (p) => p.props?.need === 'quest' },
      goal: { type: 'select', options: [], label: 'Goal', default: '', from: 'goals', tip: 'The goal that must be reached. Reaching it earlier in the game counts too', showIf: (p) => p.props?.need === 'goal' },
      item: { ...T('Item', 'old_key', 'What must be in the bag: old_key, crypt_key, moon_key'), showIf: (p) => p.props?.need === 'item' },
      openText: T('Message when it opens', 'The gate rumbles open!', 'Shown in the feed'),
    },
    buildMesh: (part, kit) => gateMesh(part, kit),
    colliders: () => [box(0.9, 4.2, 0.9, [-1.95, 0, 0]), box(0.9, 4.2, 0.9, [1.95, 0, 0]), box(4.8, 0.7, 1.0, [0, 3.5, 0]), box(3.0, 3.5, 0.3, [0, 0, 0])],
    create: (part, ctx) => new LevelGate(part, ctx),
  },
  {
    ...common, id: 'rpg_level_zone', category: 'logic', label: 'Level Zone', size: [8, 4, 8], scaleMode: 'xyz', scaleLimits: [0.25, 20],
    tags: ['rpg', 'zone', 'level', 'area', 'volume', 'difficulty'],
    description: 'Enemies on Auto that start inside this box get a level between Min and Max. Invisible in play',
    props: {
      min: N('Min level', 3, 1, 50, 1, 'Lowest foe level here'), max: N('Max level', 5, 1, 50, 1, 'Highest foe level here'),
      elite: { ...BO('Tougher', false, 'Every enemy inside has 2.2 times the health its level gives'), showIf: (p) => !!p.props?.elite }, // from before Rank went
    },
    buildMesh: (part, kit) => zoneMesh(part, kit),
    create: (part, ctx) => new LevelZone(part, ctx),
  },
  {
    ...common, id: 'rpg_signpost', category: 'items', label: 'Waypost', size: [1.5, 2.7, 1], scaleMode: 'none',
    tags: ['rpg', 'signpost', 'waypoint', 'fast travel', 'teleport', 'map', 'kit:rpg'],
    description: 'Walk past it once and its lantern lights: it becomes a fast-travel point on the journal map. Interact to open the map',
    props: { name: T('Name', 'Village Square', 'Shown on the map') },
    buildMesh: (part, kit) => signMesh(part, kit),
    colliders: () => [cyl(0.16, 2.6)],
    create: (part, ctx) => new Waypost(part, ctx),
  },
  {
    ...common, id: 'rpg_map_marker', category: 'logic', label: 'Map Marker', size: [1, 1.6, 1], scaleMode: 'none',
    tags: ['rpg', 'marker', 'place', 'quest', 'pin', 'map', 'spot', 'kit:rpg'],
    description: 'A place with a name, for goals: go there, lead someone there, or use something there. It can have a pin on the map',
    props: {
      name: T('Name', 'old_well', 'Goals and quests use this name'), label: T('Map label', 'Old Well', 'Text on the map pin'),
      pin: BO('Pin on the map', true, 'Show it on the journal map'), visible: BO('Flag visible in play', true, 'Show the little flag'),
      color: T('Colour', '#ffb02e', 'Flag colour'), radius: N('Use reach (m)', 2, 1, 6, 0.5, 'How close to stand for Use at'),
    },
    buildMesh: (part, kit) => markerMesh(part, kit),
    create: (part, ctx) => new MapMarker(part, ctx),
  },
  {
    ...common, id: 'rpg_rest_spot', category: 'items', label: 'Campsite', size: [2.4, 0.8, 2], scaleMode: 'none',
    tags: ['rpg', 'rest', 'camp', 'heal', 'checkpoint', 'bed', 'kit:rpg'],
    description: 'A bedroll by a campfire: rest to heal fully and make it your checkpoint. Companions who were knocked out wake up',
    props: { name: T('Name', 'Campsite', 'Shown when you rest') },
    buildMesh: (part, kit) => restMesh(part, kit),
    colliders: () => [cyl(0.55, 0.3, [0.7, 0, 0])],
    create: (part, ctx) => new RestSpot(part, ctx),
  },
  {
    ...common, id: 'rpg_drop', category: 'items', label: 'Loot Drop', hidden: true, size: [0.5, 0.5, 0.5], scaleMode: 'none',
    tags: ['rpg', 'loot', 'kit:rpg'], description: 'A dropped item flying to the hero (spawned by the RPG layer)', props: {},
    buildMesh: (part, kit) => dropMesh(part, kit),
    create: (part, ctx) => new Drop(part, ctx),
  },
];


// ------------------------------------------------------------------ showcase: Thistlewick village + the Hollow Keep
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { const p = { id: 'rpg' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }; if (o.pid) p.$pid = o.pid; P.push(p); return p; };
  // ---- the village (south), a road north, the keep (north)
  add('ground_slab', [0, 0, 0], { scale: [6, 1, 5] });            // 48 x 40 village green
  add('ground_slab', [0, 0, -32], { scale: [1.5, 1, 3] });        // road
  add('ground_slab', [0, 0, -62], { scale: [5, 1, 4.5] });        // keep courtyard
  add('ground_slab', [0, 0, -92], { scale: [4, 1, 3] });          // inner hall
  add('start', [0, 1, 16], { yaw: 180 });
  add('rpg_signpost', [3, 1, 13], { pid: 'wp_square', yaw: 180, props: { name: 'Thistlewick Square' } });
  add('signpost', [-3, 1, 13], { props: { text: 'Thistlewick. Talk to folk with a gold ! over their heads. Press the journal key to see your stats, bag, quests and map.' } });
  // givers
  add('rpg_quest_giver', [-8, 1, 6], { yaw: 90, pid: 'g_elder', props: { name: 'Elder Bramwell', look: 'elder', quest: 'clear_road, hollow_keep', lines: 'The keep is quiet again. Thank you, hero.' } });
  add('rpg_quest_giver', [9, 1, 4], { yaw: -90, pid: 'g_baker', props: { name: 'Baker Hollis', look: 'baker', style: 'crumb', quest: 'sticky_errand', lines: 'Fresh bread, warm hearts!' } });
  add('rpg_quest_giver', [8, 1, -10], { yaw: -90, pid: 'g_smith', props: { name: 'Smith Ingrid', look: 'smith', style: 'gulch', quest: 'smiths_hammer', lines: 'Mind the sparks!' } });
  add('rpg_quest_giver', [-12, 1, -12], { yaw: 60, pid: 'g_kid', props: { name: 'Pip Junior', look: 'child', quest: 'lost_kitten', lines: 'Whiskers is the best cat ever!' } });
  // shop + shrine + campsite + companions
  add('vendor_stall', [14, 1, 12], { yaw: -90, props: { title: 'Thistle Provisions', stock: 'rpg:heart_tonic:8, rpg:veggie_skewer:12, rpg:fuse_bomb:10, rpg:grand_tonic:30' } });
  add('rpg_stat_shrine', [-14, 1, 12], { yaw: 45, pid: 'sh_green', props: { mode: 'point', stat: 'grit' } });
  add('rpg_rest_spot', [-16, 1, 0], { yaw: 90, props: { name: 'Village Campsite' } });
  add('rpg_companion_recruit', [-4, 1, -2], { yaw: 160, pid: 'c_bramble', props: { archetype: 'retired_knight' } });
  add('rpg_companion_recruit', [4, 1, -4], { yaw: 200, pid: 'c_fennel', props: { archetype: 'herbalist', cost: 15 } });
  add('rpg_companion_recruit', [16, 1, -14], { yaw: -120, pid: 'c_pebble', props: { archetype: 'slingshot_twin', minLevel: 3 } });
  // quest places + things to collect
  add('rpg_map_marker', [-18, 1, -16], { props: { name: 'old_oak', label: 'Old Oak', color: '#5fd35f' } });
  add('npc_meadow_baker', [-19, 1, -17.5], { yaw: 45, pid: 'kitten', props: { name: 'Whiskers', tag: 'whiskers', lines: 'Mew?', wander: 0, flee: false } });
  for (const [x, z] of [[18, 6], [19, -2], [-17, 5]]) add('rpg_loot_chest', [x, 1, z], { yaw: x > 0 ? -90 : 90, pid: `pantry_${x}_${z}`, props: { table: 'honey', look: 'wooden', name: 'Honey crate' } });
  add('rpg_map_marker', [12, 1, -16], { props: { name: 'anvil', label: 'Forge Anvil', color: '#ff8a2e' } });
  add('rpg_loot_chest', [-6, 1, 10], { yaw: 180, pid: 'ch_square', props: { table: 'treasure_s', look: 'wooden', name: 'Square chest' } });
  // dressing: houses (castle wall blocks with roofs), trees, fences, lamps
  for (const [x, z, y] of [[-11, 8, 90], [-11, -4, 90], [12, 0, -90], [12, -8, -90]]) { add('castle_wall', [x + (x < 0 ? -2 : 2), 1, z], { yaw: y, scale: [1, 1, 1] }); add('tower_roof', [x + (x < 0 ? -2.5 : 2.5), 4.6, z], { scale: [1.2, 0.8, 1.2] }); }
  for (const [x, z] of [[-20, 16], [20, 16], [-21, -6], [21, -10], [-20, -19], [20, -19], [6, 16], [-14, -18]]) add('tree', [x, 1, z]);
  for (const [x, z] of [[-6, 4], [6, 8], [0, -12], [-10, 15], [10, 15]]) add('flowers', [x, 1, z]);
  for (const [x, z] of [[-4, 14], [4, 14], [-4, -16], [4, -16]]) add('lamp_post', [x, 1, z]);
  add('campfire', [0, 1, 2]);
  // ---- the road: a few low-level critters
  add('rpg_level_zone', [0, 1, -32], { scale: [1.4, 1, 1.6], props: { min: 1, max: 3 } });
  add('enemy_walker', [-3, 1, -28], { props: { $group: 'road' } }); add('enemy_walker', [3, 1, -33], { props: { $group: 'road' } }); add('enemy_charger', [0, 1, -38], { props: { $group: 'road' } });
  add('rpg_rest_spot', [8, 1, -26], { yaw: -90, props: { name: 'Roadside Camp' } }); add('ground_slab', [8, 0, -26], { scale: [0.6, 1, 0.6] });
  add('rpg_signpost', [-3.5, 1, -42], { pid: 'wp_road', props: { name: 'Keep Road' } });
  // ---- the Hollow Keep: courtyard (level 3-5), gate (level 4), inner hall with an elite and the boss
  for (const x of [-18, -14, -10, -6, 6, 10, 14, 18]) add('castle_wall', [x, 1, -44]);
  for (const z of [-50, -58, -66, -74]) { add('castle_wall', [-20, 1, z], { yaw: 90 }); add('castle_wall', [20, 1, z], { yaw: 90 }); }
  add('arch_gate', [0, 1, -44]);
  add('tower', [-20, 1, -44]); add('tower', [20, 1, -44]);
  add('rpg_level_zone', [0, 1, -62], { scale: [4.5, 1.2, 3.6], props: { min: 3, max: 5 } });
  add('enemy_knight', [-8, 1, -56], { props: { $group: 'keep' } }); add('enemy_walker', [8, 1, -58], { props: { $group: 'keep' } }); add('enemy_flyer', [0, 3, -66], { props: { $group: 'keep' } });
  add('enemy_charger', [-10, 1, -70], { props: { $group: 'keep' } }); add('enemy_golem', [10, 1, -70], { props: { $group: 'keep', $rank: 'elite', $loot: 'treasure_m' } });
  add('rpg_loot_chest', [-16, 1, -54], { yaw: 90, pid: 'ch_court', props: { table: 'potions', look: 'iron', name: 'Courtyard chest' } });
  add('rpg_loot_chest', [16, 1, -72], { yaw: -90, pid: 'ch_locked', props: { table: 'treasure_m', look: 'iron', locked: true, name: 'Locked strongbox' } });
  add('key', [-14, 1.5, -72]);
  add('rpg_stat_shrine', [16, 1, -54], { yaw: -45, pid: 'sh_skill', props: { mode: 'skill', stat: 'spark' } });
  add('rpg_map_marker', [0, 1, -80], { props: { name: 'keep_hall', label: 'Inner Hall', color: '#ff5a5a' } });
  add('rpg_level_gate', [0, 1, -78], { props: { need: 'level', value: 4, openText: 'The Inner Hall gate grinds open!' } });
  for (const x of [-18, -14, -10, -4.4, 4.4, 10, 14, 18]) add('castle_wall', [x, 1, -78]);
  add('enemy_knight', [-6, 1, -90], { props: { $group: 'hall', $lvl: 6 } }); add('enemy_knight', [6, 1, -90], { props: { $group: 'hall', $lvl: 6 } });
  add('enemy_boss', [0, 1, -100], { props: { $group: 'hall', $lvl: 7, $rank: 'boss' } });
  add('rpg_loot_chest', [0, 1, -104], { pid: 'ch_royal', props: { table: 'treasure_l', look: 'royal', name: 'Keep treasury' } });
  add('goal_star', [0, 1.5, -108]);
  for (const z of [-82, -96]) for (const x of [-15, 15]) add('pillar', [x, 1, z]);
  for (const x of [-15, 15]) add('banner', [x, 4, -104]);
  // ---- RPG data: quests, a custom loot table and settings
  const rpg = {
    enemyLevel: 'auto', spread: 1, xpRate: 1.2, lootRate: 1,
    loot: { honey: { label: 'Honey crate', rolls: 1, guaranteed: [{ give: 'honeycomb', w: 1, n: [1, 1] }], entries: [{ give: 'sparks', w: 60, n: [2, 5] }, { give: 'honey_toast', w: 40, n: [1, 1] }] } },
    quests: [
      { id: 'sticky_errand', name: 'A Sticky Errand', giver: 'Baker Hollis', summary: 'Baker Hollis needs three honeycombs for the festival cakes.', offer: 'The honey crates round the village are full of comb. Fetch me three?',
        thanks: 'The cakes are rising beautifully. Take another slice!', steps: [{ type: 'collect', item: 'honeycomb', n: 3 }, { type: 'bring', item: 'honeycomb', n: 3, who: 'Baker Hollis' }], rewards: { xp: 60, sparks: 20, items: [{ id: 'honey_toast', n: 2 }] } },
      { id: 'lost_kitten', name: 'Whiskers Wandered', giver: 'Pip Junior', summary: 'Whiskers the cat ran off toward the old oak.', offer: 'Whiskers ran off to the old oak! Can you walk her home? Please?',
        steps: [{ type: 'goto', where: 'old_oak', radius: 4 }, { type: 'escort', who: 'whiskers', where: 'Pip Junior', radius: 3 }, { type: 'talk', who: 'Pip Junior' }], rewards: { xp: 50, sparks: 15, items: [{ id: 'bond_biscuit', n: 1 }] } },
      { id: 'smiths_hammer', name: 'Ore for the Forge', giver: 'Smith Ingrid', summary: 'Defeat road critters, then temper the blade at the anvil.', offer: 'Critters chewed my bellows. Teach five of them some manners, then strike the anvil for me.',
        steps: [{ type: 'defeat', enemy: 'road', n: 3 }, { type: 'useAt', where: 'anvil', verb: 'Strike' }, { type: 'talk', who: 'Smith Ingrid' }], rewards: { xp: 90, sparks: 25, table: 'treasure_s' } },
      { id: 'clear_road', name: 'Clear the Road', giver: 'Elder Bramwell', summary: 'Critters on the keep road are scaring travellers.', offer: 'The road north is crawling with critters. Clear three and come back to me.',
        steps: [{ type: 'defeat', enemy: 'road', n: 3 }, { type: 'talk', who: 'Elder Bramwell' }], rewards: { xp: 80, sparks: 20, items: [{ id: 'heart_tonic', n: 3 }] } },
      { id: 'hollow_keep', name: 'The Hollow Keep', giver: 'Elder Bramwell', requires: 'clear_road', summary: 'Something stirs in the Hollow Keep. Reach the inner hall and defeat its master.',
        offer: 'Now the road is safe... The keep\'s master must be stopped. You will need to be level 4 to pass the inner gate.',
        steps: [{ type: 'goto', where: 'keep_hall', radius: 5 }, { type: 'defeat', enemy: 'boss', n: 1 }, { type: 'talk', who: 'Elder Bramwell' }], rewards: { xp: 300, sparks: 80, table: 'treasure_m', skill: 1 } },
    ],
  };
  return {
    version: 1, name: 'Thistlewick: an RPG Village', franchise: 'meadow',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Defeat the master of the Hollow Keep and claim the star' }], objectiveMode: 'all' },
    ext: { rpg },
    parts: P,
  };
}
let _sc = null;
export const rpgShowcase = () => (_sc ||= buildShowcase());
export const RPG_PART_IDS = defs.map((d) => d.id);
export default defs;

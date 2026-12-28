// W3-08 RPG layer: stats, levels, rarity, affixes and gear stat blocks (docs/design/cards_home_rpg.md 4.1-4.3).
// Pure data + maths (no THREE, no DOM): the engine (../engine.js), the book UI and the tests all read these.
// Platforming feel is never a stat: nothing here touches run speed, jump height, gravity or air control.
import { getWeapon, allWeapons, getCostume, allCostumes } from '../../../systems/api.js';
import { favourRare } from '../../../parts/lootRules.js';

export const STAT_IDS = ['might', 'aim', 'spark', 'grit', 'zip', 'luck'];
export const STATS = {
  might: { id: 'might', label: 'Might', short: 'MGT', color: '#ff6a4d', icon: 'fist', tip: 'Melee, stomp and thrown damage: +4% per point.' },
  aim: { id: 'aim', label: 'Aim', short: 'AIM', color: '#ffb02e', icon: 'target', tip: 'Ranged damage +4% and crit chance +0.5% per point.' },
  spark: { id: 'spark', label: 'Spark', short: 'SPK', color: '#9b6bff', icon: 'star', tip: 'Spell power +4% and mana regen +3% per point.' },
  grit: { id: 'grit', label: 'Grit', short: 'GRT', color: '#4caf6a', icon: 'shield', tip: 'Max HP +6 and defence +1 per point.' },
  zip: { id: 'zip', label: 'Zip', short: 'ZIP', color: '#2ec4e6', icon: 'bolt', tip: 'Spell cooldowns -1% and dodge chance +0.6% per point (max 30%).' },
  luck: { id: 'luck', label: 'Luck', short: 'LCK', color: '#ff7ab8', icon: 'clover', tip: 'Rarer loot, +1% coins and +2% crit damage per point.' },
};
export const BASE_STAT = 3;           // every stat starts at 3
export const LEVEL_CAP = 50;
export const POINTS_PER_LEVEL = 2;    // stat points per level
export const SKILL_POINTS_PER_LEVEL = 1;
export const HP_PER_HEART = 8;        // 1 old heart = 8 HP: legacy hazards convert cleanly

// XP to go from level L to L+1 (cards_home_rpg 4.2)
export const xpToNext = (L) => Math.round(40 + 22 * L + 3 * L * L);
export function totalXpFor(L) { let s = 0; for (let i = 1; i < L; i++) s += xpToNext(i); return s; }
export const maxHpFor = (grit, lvl, bonus = 0) => Math.round(20 + 6 * grit + 4 * lvl + bonus);
export { enemyHpMul, enemyDmgMul } from '../../../systems/enemyLevels.js';
// XP for a kill: 8 x level x rank, -20% per level the hero out-levels it (floor 10%)
export const RANKS = { normal: 1, elite: 3, boss: 10 };
export function killXp(enemyLvl, rank, heroLvl) {
  const base = 8 * Math.max(1, enemyLvl) * (RANKS[rank] || 1);
  const over = Math.max(0, heroLvl - enemyLvl);
  return Math.max(1, Math.round(base * Math.max(0.1, 1 - 0.2 * over)));
}
export const DISPLAY_SCALE = 10;      // shown damage = engine damage x 10 (engine hits are 1-3, numbers read better as 10-30)

// derived numbers from final stats (base + allocated + gear + buffs + skills)
export function derive(st, lvl, mods = {}) {
  const s = (k) => Math.max(0, +st[k] || 0);
  return {
    maxHp: maxHpFor(s('grit'), lvl, mods.hp || 0),
    defence: s('grit') + (mods.def || 0),
    melee: 1 + 0.04 * s('might') + (mods.melee || 0) + (mods.all || 0),
    ranged: 1 + 0.04 * s('aim') + (mods.ranged || 0) + (mods.all || 0),
    spell: 1 + 0.04 * s('spark') + (mods.spell || 0) + (mods.all || 0),
    move: 1 + 0.03 * s('might') + (mods.move || 0) + (mods.all || 0),
    crit: Math.min(0.6, 0.03 + 0.005 * s('aim') + (mods.crit || 0)),
    critDmg: 1.5 + 0.02 * s('luck') + (mods.critDmg || 0),
    dodge: Math.min(0.3, 0.006 * s('zip') + (mods.dodge || 0)),
    cooldown: Math.max(0.5, 1 - 0.01 * s('zip') - (mods.cd || 0)),
    manaRegen: 1 + 0.03 * s('spark') + (mods.mana || 0),
    luck: s('luck') + (mods.luck || 0),
    sparks: 1 + 0.01 * s('luck') + (mods.sparks || 0),
    xp: 1 + (mods.xp || 0),
    lifesteal: mods.lifesteal || 0, thorns: mods.thorns || 0, regen: mods.regen || 0, magnet: mods.magnet || 0,
  };
}
// hit kind -> damage family
const MELEE = new Set(['slash', 'blunt', 'pierce', 'bash', 'spin', 'thrown', 'ball']);
const MOVE = new Set(['stomp', 'pound', 'dive', 'roll', 'dash', 'head', 'shell', 'kick']);
const SPELL = new Set(['magic', 'fire', 'ice', 'shock', 'water', 'storm', 'bloom', 'frost', 'wind', 'light', 'dark', 'spell']);
export function hitFamily(hit) {
  const k = String(hit?.kind || '');
  if (hit?.spell || SPELL.has(k)) return 'spell';
  if (MOVE.has(k)) return 'move';
  if (k === 'shot' || k === 'arrow' || hit?.projectile) return 'ranged';
  if (MELEE.has(k)) return 'melee';
  return 'melee';
}

// ------------------------------------------------------------------ rarity
export const RARITIES = [
  { id: 'plain', label: 'Plain', color: '#e8e8ee', affixes: 0, budget: 1.0, weight: 60 },
  { id: 'fine', label: 'Fine', color: '#5fd35f', affixes: 1, budget: 1.15, weight: 26 },
  { id: 'rare', label: 'Rare', color: '#4d9dff', affixes: 2, budget: 1.3, weight: 10 },
  { id: 'heroic', label: 'Heroic', color: '#b46bff', affixes: 3, budget: 1.5, weight: 3.4 },
  { id: 'mythic', label: 'Mythic', color: '#ffc61a', affixes: 3, budget: 1.7, weight: 0.6 },
];
export const RARITY = Object.fromEntries(RARITIES.map((r, i) => [r.id, { ...r, rank: i }]));
// luck shifts weight toward rarer entries (+1% rare weight per point, cards_home_rpg 4.1); rare: how many times as often Rare and better come
export function rollRarity(rng, luck = 0, floor = 0, rare = 1) {
  const [w] = favourRare(RARITIES.map((r, i) => (i < floor ? 0 : r.weight * (i ? 1 + luck * 0.04 * i : Math.max(0.3, 1 - luck * 0.01)))), RARITIES.map((r) => r.weight), rare);
  let t = w.reduce((a, b) => a + b, 0) * rng(); for (let i = 0; i < w.length; i++) { t -= w[i]; if (t <= 0) return RARITIES[i].id; }
  return 'plain';
}

// ------------------------------------------------------------------ affixes (24; each changes play, applied by the engine)
// mod keys are the engine modifier keys (see derive() and engine applyMods); `fx` names a behaviour the engine implements.
export const AFFIXES = [
  { id: 'vampiric', label: 'Vampiric', text: 'Heal 3% of the damage you deal', mods: { lifesteal: 0.03 } },
  { id: 'chilling', label: 'Chilling', text: 'Hits chill foes (ice element)', fx: 'element', element: 'ice' },
  { id: 'burning', label: 'Burning', text: 'Hits set foes alight (fire element)', fx: 'element', element: 'fire' },
  { id: 'shocking', label: 'Shocking', text: 'Hits shock foes (shock element)', fx: 'element', element: 'shock' },
  { id: 'soaking', label: 'Soaking', text: 'Hits soak foes (water element)', fx: 'element', element: 'water' },
  { id: 'echoing', label: 'Echoing', text: 'Every 5th hit lands twice', fx: 'echo' },
  { id: 'weighted', label: 'Weighted', text: '+60% knockback on hits', fx: 'knock', mul: 1.6 },
  { id: 'keen', label: 'Keen', text: '+6% crit chance', mods: { crit: 0.06 } },
  { id: 'magnetic', label: 'Magnetic', text: 'Pick up coins and drops from 5 m away', mods: { magnet: 5 } },
  { id: 'thrifty', label: 'Thrifty', text: 'Consumables have a 20% chance not to be used up', fx: 'thrifty' },
  { id: 'lucky', label: 'Lucky', text: '+4 Luck', stats: { luck: 4 } },
  { id: 'thorned', label: 'Thorned', text: 'Foes that touch you take 30% of the hit back', mods: { thorns: 0.3 } },
  { id: 'guarded', label: 'Guarded', text: 'The first hit every 20 s is blocked', fx: 'guard', every: 20 },
  { id: 'mighty', label: 'Mighty', text: '+4 Might', stats: { might: 4 } },
  { id: 'steady', label: 'Steady', text: '+4 Aim', stats: { aim: 4 } },
  { id: 'arcane', label: 'Arcane', text: '+4 Spark', stats: { spark: 4 } },
  { id: 'sturdy', label: 'Sturdy', text: '+4 Grit', stats: { grit: 4 } },
  { id: 'nimble', label: 'Nimble', text: '+4 Zip', stats: { zip: 4 } },
  { id: 'greedy', label: 'Greedy', text: 'Coins +20%, max HP -10%', mods: { sparks: 0.2, hpPct: -0.1 } },
  { id: 'studious', label: 'Studious', text: 'XP +12%', mods: { xp: 0.12 } },
  { id: 'gambler', label: 'Gambler\'s', text: 'Each hit deals 50-170% damage', fx: 'gamble' },
  { id: 'brutal', label: 'Brutal', text: '+25% crit damage', mods: { critDmg: 0.25 } },
  { id: 'mending', label: 'Mending', text: 'Regenerate 1 HP every 2 s', mods: { regen: 0.5 } },
  { id: 'tamers', label: 'Tamer\'s', text: 'Companions deal +25% damage', mods: { comp: 0.25 } },
];
export const AFFIX = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));

// ------------------------------------------------------------------ equipment slots
// hand / back come from the existing loadout (systems/loadout.js); the wearable slots are RPG only.
export const SLOTS = [
  { id: 'hat', label: 'Hat' }, { id: 'outfit', label: 'Outfit' }, { id: 'boots', label: 'Boots' }, { id: 'charm1', label: 'Charm' }, { id: 'charm2', label: 'Charm' },
];
export const SLOT_OF = { hat: 'hat', outfit: 'outfit', boots: 'boots', charm: 'charm1' };
// built-in wearables (original names). Outfits also come from every defineCostume record (see wearableFor()).
// wear: how it looks on Lad, a garment of the shared wardrobe (successor/models/wardrobe): [slot on his body, garment, colours]. Until a
// piece has a model of its own it borrows the nearest one there is. Charms are too small to see.
const W = (id, slot, label, wear, stats, mods, lvl = 1) => ({ id, slot, label, wear, stats, mods: mods || {}, lvl });
export const WEARABLES = [
  // hats (10)
  W('hat_felt_cap', 'hat', 'Felt Cap', ['hat', 'cap', '#8a5a2e'], { grit: 1 }), W('hat_bucket_helm', 'hat', 'Bucket Helm', ['hat', 'helmet', ['#b9c2cf', '#8f9db5']], { grit: 3 }, { def: 1 }, 4),
  W('hat_reading_specs', 'hat', 'Reading Specs', ['face', 'roundglasses', '#4a3a2c'], { spark: 2, aim: 1 }), W('hat_pinwheel_beanie', 'hat', 'Pinwheel Beanie', ['hat', 'bobble', ['#ff5a4d', '#4d8dff', '#ffd23f', '#6cd24a']], { zip: 3 }, {}, 3),
  W('hat_lucky_bow', 'hat', 'Lucky Bow', ['neck', 'kerchief', '#ff7ab8'], { luck: 3 }), W('hat_brass_goggles', 'hat', 'Brass Goggles', ['face', 'roundglasses', '#c98a24'], { aim: 3 }, { crit: 0.02 }, 6),
  W('hat_crown_of_bottlecaps', 'hat', 'Bottlecap Crown', ['hat', 'pointy', '#ffd23f'], { luck: 4, might: 2 }, {}, 10), W('hat_storm_hood', 'hat', 'Storm Hood', ['hat', 'pointy', '#3a4d7c'], { spark: 4, zip: 2 }, {}, 12),
  W('hat_iron_pot', 'hat', 'Iron Pot', ['hat', 'helmet', ['#4b5262', '#2f3440']], { grit: 5 }, { def: 2 }, 15), W('hat_starlit_circlet', 'hat', 'Starlit Circlet', ['hat', 'plumehelmet', ['#e8eeff', '#8f7bff']], { spark: 6, luck: 2 }, {}, 20),
  // boots (8)
  W('boots_sandals', 'boots', 'Rope Sandals', ['shoes', 'boots', '#d9b26a'], { zip: 1 }), W('boots_galoshes', 'boots', 'Puddle Galoshes', ['shoes', 'boots', '#ffd23f'], { grit: 2 }, {}, 2),
  W('boots_sprinters', 'boots', 'Tin Sprinters', ['shoes', 'boots', '#b9c2cf'], { zip: 3 }, {}, 5), W('boots_stompers', 'boots', 'Stompers', ['shoes', 'boots', '#4a3a2c'], { might: 3 }, { move: 0.1 }, 6),
  W('boots_moss_slippers', 'boots', 'Moss Slippers', ['shoes', 'boots', '#6f9a3a'], { luck: 2, zip: 2 }, {}, 8), W('boots_cinder_treads', 'boots', 'Cinder Treads', ['shoes', 'boots', '#c8452e'], { grit: 3, might: 2 }, {}, 12),
  W('boots_feather_steps', 'boots', 'Feather Steps', ['shoes', 'boots', '#eaf4ff'], { zip: 5 }, { dodge: 0.03 }, 16), W('boots_quake_boots', 'boots', 'Quake Boots', ['shoes', 'boots', '#7a5a9a'], { might: 5, grit: 3 }, { move: 0.2 }, 22),
  // charms (12)
  W('charm_button', 'charm', 'Lucky Button', null, { luck: 1 }), W('charm_acorn', 'charm', 'Acorn Locket', null, { grit: 2 }),
  W('charm_marble', 'charm', 'Swirl Marble', null, { aim: 2 }), W('charm_thimble', 'charm', 'Brave Thimble', null, { might: 2 }),
  W('charm_firefly_jar', 'charm', 'Firefly Jar', null, { spark: 2 }, { mana: 0.1 }, 3), W('charm_wind_chime', 'charm', 'Wind Chime', null, { zip: 2 }, { cd: 0.04 }, 4),
  W('charm_piggy_bank', 'charm', 'Piggy Bank', null, {}, { sparks: 0.15 }, 5), W('charm_ink_feather', 'charm', 'Ink Feather', null, { spark: 3 }, { xp: 0.05 }, 7),
  W('charm_whetstone', 'charm', 'Pocket Whetstone', null, { might: 3 }, { crit: 0.02 }, 9), W('charm_sea_glass', 'charm', 'Sea Glass', null, { grit: 2, spark: 2 }, { regen: 0.25 }, 11),
  W('charm_clockwork_heart', 'charm', 'Clockwork Heart', null, { grit: 4 }, { hp: 10 }, 14), W('charm_comet_shard', 'charm', 'Comet Shard', null, { luck: 4, aim: 3 }, { critDmg: 0.15 }, 18),
];
export const WEARABLE = Object.fromEntries(WEARABLES.map((w) => [w.id, w]));

// stat block of an existing weapon (defineWeapon spec rpg:{} wins; otherwise derived from damage / fire rate / tier)
export function weaponBase(id) {
  const w = getWeapon(id); if (!w) return null;
  if (w.rpg && typeof w.rpg === 'object') return { stats: { ...w.rpg }, lvl: +w.rpg.lvl || 1, power: +w.rpg.power || 1 };
  const tier = +w.tier || 0;
  const dmg = w.kind === 'ranged' ? Math.max(1, +(w.projDamage || 1)) * (w.pellets || 1) : Math.max(1, ...(w.combo || []).map((c) => +c.damage || 1));
  const pts = 2 + tier * 2 + Math.round(dmg);
  const stats = {};
  if (w.tool === 'shield') { stats.grit = pts; }
  else if (w.kind === 'ranged') { stats.aim = Math.ceil(pts * 0.7); stats.zip = Math.floor(pts * 0.3); }
  else if (w.kind === 'tool') { stats.zip = Math.ceil(pts * 0.5); stats.luck = Math.floor(pts * 0.5); }
  else { stats.might = Math.ceil(pts * 0.7); stats.grit = Math.floor(pts * 0.3); }
  if (/wand|staff|orb|book|ocarina|keytar|lute|honker|xylophone|drum|ukulele|plunkulele/.test(id)) { const t = (stats.might || 0) + (stats.aim || 0); delete stats.might; delete stats.aim; stats.spark = t; }
  return { stats, lvl: 1 + tier * 6, power: 1 + tier * 0.15 };
}
// the top that comes nearest to an old costume, in its own colour
const TOPS = [[/knight|guard|armou?r|paladin|soldier|robot|mech/i, 'breastplate'], [/wizard|witch|mage|monk|priest|sage|druid|ghost/i, 'robe'], [/pirate|captain|ranger|detective|explorer|doctor|scientist|cowboy|vampire/i, 'longcoat'], [/chef|baker|cook|farmer|gardener/i, 'smock'], [/pilot|racer|space|astro|star|diver/i, 'highcollar']];
const costumeTop = (c) => ['top', TOPS.find(([re]) => re.test(c.id + ' ' + c.label))?.[1] || 'cardigan', '#' + (c.colors.body >>> 0).toString(16).padStart(6, '0').slice(-6)];
// a costume record -> an outfit wearable
export function costumeWearable(id) {
  const c = getCostume(id); if (!c) return null;
  let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const keys = STAT_IDS; const a = keys[h % 6], b = keys[(h >> 3) % 6];
  const stats = { [a]: 3 }; stats[b] = (stats[b] || 0) + 2; stats.grit = (stats.grit || 0) + 1;
  return { id: 'costume:' + id, slot: 'outfit', label: c.label, stats, mods: { def: 1 }, lvl: 1 + (h % 12), costume: id, wear: costumeTop(c) };
}
export function wearableFor(id) { if (!id) return null; if (id.startsWith('costume:')) return costumeWearable(id.slice(8)); return WEARABLE[id] || null; }
export const allCostumeWearables = () => allCostumes().map((c) => costumeWearable(c.id)).filter(Boolean);
export const allWeaponIds = () => allWeapons().map((w) => w.id);

// roll a gear instance: {uid, base:'gear:<weaponId>' | wearable id, rarity, affixes[], lvl, plus}
export function rollGear(rng, base, { luck = 0, rare = 1, lvl = 1, rarity = null } = {}) {
  const r = RARITY[rarity || rollRarity(rng, luck, 0, rare)] || RARITY.plain;
  const pool = AFFIXES.map((a) => a.id); const affixes = [];
  for (let i = 0; i < r.affixes && pool.length; i++) affixes.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return { uid: 'g' + Math.floor(rng() * 1e9).toString(36), base, rarity: r.id, affixes, lvl: Math.max(1, Math.round(lvl)), plus: 0 };
}
// final stat block of a gear instance (or a plain base id): {label, slot, stats, mods, affixes, rarity, lvl}
export function gearBlock(inst) {
  if (!inst) return null;
  const base = typeof inst === 'string' ? inst : inst.base;
  const r = RARITY[inst.rarity] || RARITY.plain;
  let label, slot, wear = null, stats = {}, mods = {}, lvl = 1;
  if (base.startsWith('gear:')) {
    const wid = base.slice(5); const b = weaponBase(wid); const w = getWeapon(wid); if (!b) return null;
    label = w?.label || wid; slot = w?.slot === 'back' ? 'back' : 'hand'; stats = { ...b.stats }; lvl = b.lvl;
  } else {
    const w = wearableFor(base); if (!w) return null;
    label = w.label; slot = w.slot === 'charm' ? 'charm' : w.slot; stats = { ...w.stats }; mods = { ...w.mods }; lvl = w.lvl; wear = w.wear || null;
  }
  const k = r.budget * (1 + 0.06 * (inst.plus || 0)) * (1 + Math.max(0, (inst.lvl || lvl) - lvl) * 0.03);
  for (const s of Object.keys(stats)) stats[s] = Math.max(1, Math.round(stats[s] * k));
  const affixes = (inst.affixes || []).map((a) => AFFIX[a]).filter(Boolean);
  for (const a of affixes) { for (const [s, v] of Object.entries(a.stats || {})) stats[s] = (stats[s] || 0) + v; for (const [m, v] of Object.entries(a.mods || {})) mods[m] = (mods[m] || 0) + v; }
  const name = (affixes[0] ? affixes[0].label + ' ' : '') + label + (inst.plus ? ' +' + inst.plus : '');
  return { base, label: name, plainLabel: label, slot, wear, stats, mods, affixes, rarity: r.id, color: r.color, lvl: inst.lvl || lvl };
}
// what a worn piece does, for the one list of effects (play/effects.js): its numbers. A bonus that is more than a number (affix.fx) stays with the kit
export const gearEffects = (b) => [...Object.entries(b.stats).map(([k, value]) => ({ id: 'stat:' + k, value })), ...Object.entries(b.mods).map(([k, value]) => ({ id: 'mod:' + k, value }))];
export const statLine = (stats) => STAT_IDS.filter((s) => stats?.[s]).map((s) => `${stats[s] > 0 ? '+' : ''}${stats[s]} ${STATS[s].label}`).join(', ');

// What can be in Lad's bag to use, eat, throw or bring to someone. The bag (play/bag.js), shops, loot tables and quests share this list, and no
// item needs RPG: itemDoes() says what one does in THIS level, from the parts the level uses. A tonic heals hearts or points; a meal that raises
// a stat only heals where there are no stats. One meal at a time (a new one replaces the old); brews add up.
//   use: { heal: % of the health he starts with, or 'full', stats, mods (asEffects), t: seconds, buff, mana, cure, air, cooldowns, powerup, throw, warp, reveal,
//          checkpoint, companion, luckroll, xp, randomStat }        icon: a picture of ui/itemIcons.js
import { BAG_ITEMS_EXTRA } from '../kitdata.js';
import { healthWords } from '../../core/health.js';

// stats and numbers as effects (play/effects.js)
const MOD = { def: ['harm', -3], crit: ['crit', 100], critDmg: ['crit', 20], dodge: ['dodge', 100], xp: ['xp', 100], mana: ['mana', 100], cd: ['cooldown', -100], sparks: ['coins', 100], move: ['stomps', 100], magnet: ['magnet', 1], all: ['damage', 100], melee: ['melee', 100], ranged: ['ranged', 100], spell: ['spells', 100], luck: ['rareDrops', 5], comp: ['friends', 100], lifesteal: ['spoils', 500], regen: ['regen', 1], hp: ['hearts', 0.1], hpPct: ['hearts', 10] };
export function asEffects(stats, mods) {
  const out = new Map(), add = (id, v) => { if (v) out.set(id, Math.round(((out.get(id) || 0) + v) * 10) / 10); };
  for (const [k, v] of Object.entries(stats || {})) add('stat:' + k, +v || 0);
  for (const [k, v] of Object.entries(mods || {})) if (MOD[k]) { const [id, f] = MOD[k], n = (+v || 0) * f; add(id, id === 'regen' || id === 'hearts' ? Math.sign(n) * Math.max(1, Math.round(Math.abs(n))) : n); }
  return [...out].map(([id, value]) => ({ id, value }));
}

const I = (id, group, label, desc, value, use, icon) => ({ id, group, label, desc, value, use, icon: icon || group });
const M = (id, label, desc, value, use, icon = 'meal') => I(id, 'meal', label, desc, value, { meal: true, t: 300, ...use }, icon);

export const CONSUMABLES = [
  // ---- meals (20): heal now + one meal buff for 5 minutes
  M('grilled_minnow', 'Grilled Minnow', 'Heals 15 HP.', 6, { heal: 15, t: 0 }, 'fish'),
  M('fish_pie', 'Fish Pie', 'Heals 60 HP.', 20, { heal: 60, t: 0 }, 'pie'),
  M('chowder', 'Harbour Chowder', 'Heals 40 HP. Meal: Grit +2.', 16, { heal: 40, stats: { grit: 2 } }, 'bowl'),
  M('sashimi_platter', 'Sashimi Platter', 'Heals fully. Meal: Luck +5.', 45, { heal: 'full', stats: { luck: 5 } }, 'fish'),
  M('root_stew', 'Root Stew', 'Heals 30 HP. Meal: Grit +3.', 14, { heal: 30, stats: { grit: 3 } }, 'bowl'),
  M('veggie_skewer', 'Veggie Skewer', 'Heals 25 HP. Meal: Zip +3.', 12, { heal: 25, stats: { zip: 3 } }, 'skewer'),
  M('pumpkin_soup', 'Pumpkin Soup', 'Heals 50 HP. Meal: defence +3.', 18, { heal: 50, mods: { def: 3 } }, 'bowl'),
  M('chilli_bowl', 'Chilli Bowl', 'Heals 20 HP. Meal: Might +4.', 15, { heal: 20, stats: { might: 4 } }, 'bowl'),
  M('frostberry_sorbet', 'Frostberry Sorbet', 'Heals 20 HP. Meal: Spark +4.', 15, { heal: 20, stats: { spark: 4 } }, 'sweet'),
  M('honey_toast', 'Honey Toast', 'Heals 10 HP. Meal: XP +15%.', 18, { heal: 10, mods: { xp: 0.15 } }, 'bread'),
  M('berry_tart', 'Berry Tart', 'Heals 15 HP. Meal: mana regen x2.', 16, { heal: 15, mods: { mana: 1 } }, 'pie'),
  M('corn_chowder', 'Corn Chowder', 'Heals 20 HP. Meal: regenerate 1 HP a second.', 20, { heal: 20, mods: { regen: 1 } }, 'bowl'),
  M('miners_pasty', 'Miner\'s Pasty', 'Heals 30 HP. Meal: loot luck +4.', 16, { heal: 30, mods: { luck: 4 } }, 'pie'),
  M('anglers_sandwich', 'Angler\'s Sandwich', 'Heals 25 HP. Meal: Aim +3.', 14, { heal: 25, stats: { aim: 3 } }, 'bread'),
  M('trail_mix', 'Trail Mix', 'Heals 15 HP. Meal: dodge chance +6%.', 12, { heal: 15, mods: { dodge: 0.06 } }, 'sweet'),
  M('kelp_wrap', 'Kelp Wrap', 'Heals 20 HP and refills your air. Meal: Zip +2.', 14, { heal: 20, air: true, stats: { zip: 2 } }, 'skewer'),
  M('cactus_juice', 'Cactus Juice', 'Heals 15 HP. Meal: Aim +4.', 15, { heal: 15, stats: { aim: 4 } }, 'drink'),
  M('glowcap_risotto', 'Glowcap Risotto', 'Heals 30 HP and reveals this area of the map. Meal: Spark +2.', 22, { heal: 30, reveal: 30, stats: { spark: 2 } }, 'bowl'),
  M('giants_feast', 'Giant\'s Feast', 'Heals fully. Meal: every stat +3.', 80, { heal: 'full', stats: { might: 3, aim: 3, spark: 3, grit: 3, zip: 3, luck: 3 } }, 'pie'),
  M('mystery_hotpot', 'Mystery Hotpot', 'Heals 35 HP. Meal: a random stat +6.', 10, { heal: 35, randomStat: 6 }, 'bowl'),
  // ---- tonics (10): instant
  I('heart_tonic', 'tonic', 'Heart Tonic', 'Heals 25 HP.', 8, { heal: 25 }, 'potion'),
  I('grand_tonic', 'tonic', 'Grand Tonic', 'Heals fully.', 30, { heal: 'full' }, 'potion'),
  I('mana_fizz', 'tonic', 'Mana Fizz', 'Restores 50 mana.', 10, { mana: 50 }, 'potion'),
  I('antidote_syrup', 'tonic', 'Antidote Syrup', 'Clears burning, poison and shock.', 8, { cure: ['fire', 'poison', 'shock'] }, 'potion'),
  I('thaw_tea', 'tonic', 'Thaw Tea', 'Clears freeze and chill.', 8, { cure: ['ice', 'frost'] }, 'drink'),
  I('dry_towel', 'tonic', 'Dry Towel', 'Clears soaked and slowed.', 6, { cure: ['water', 'slow'] }, 'towel'),
  I('smelling_salts', 'tonic', 'Smelling Salts', 'Fully heals your companions and wakes any that were knocked out.', 14, { companion: 'revive' }, 'salts'),
  I('second_wind', 'tonic', 'Second Wind', 'Heals 15 HP and resets every spell cooldown.', 14, { heal: 15, cooldowns: true }, 'potion'),
  I('lucky_clover_drop', 'tonic', 'Lucky Clover Drop', 'Your next loot roll is one rarity better.', 25, { luckroll: 1 }, 'clover'),
  I('nap_in_a_bottle', 'tonic', 'Nap in a Bottle', 'Regenerate 2 HP a second for 60 s.', 16, { buff: { id: 'nap', t: 60, mods: { regen: 2 } } }, 'potion'),
  // ---- brews (10): timed, stack with meals
  I('zoom_brew', 'brew', 'Zoom Brew', 'Zoom Boots for 15 s.', 12, { powerup: 'boots' }, 'brew'),
  I('wing_brew', 'brew', 'Wing Brew', 'Wings: one extra air jump until you are hit.', 14, { powerup: 'wings' }, 'brew'),
  I('stoneskin_brew', 'brew', 'Stoneskin Brew', 'Defence +10 for 60 s.', 16, { buff: { id: 'stoneskin', t: 60, mods: { def: 10 } } }, 'brew'),
  I('giant_brew', 'brew', 'Giant Brew', 'Grow big and tough until you are hit.', 22, { powerup: 'grow' }, 'brew'),
  I('fury_brew', 'brew', 'Fury Brew', 'All damage +30% for 45 s.', 18, { buff: { id: 'fury', t: 45, mods: { all: 0.3 } } }, 'brew'),
  I('ghost_brew', 'brew', 'Ghost Brew', 'Dodge chance +40% for 20 s.', 18, { buff: { id: 'ghost', t: 20, mods: { dodge: 0.4 } } }, 'brew'),
  I('magnet_brew', 'brew', 'Magnet Brew', 'Pick up coins and drops from 8 m away for 2 minutes.', 12, { buff: { id: 'magnet', t: 120, mods: { magnet: 8 } } }, 'brew'),
  I('star_brew', 'brew', 'Star Brew', 'Invincible for 10 s.', 40, { powerup: 'starshine' }, 'brew'),
  I('owl_brew', 'brew', 'Owl Brew', 'Crit chance +15% for 60 s.', 16, { buff: { id: 'owl', t: 60, mods: { crit: 0.15 } } }, 'brew'),
  I('scholar_brew', 'brew', 'Scholar\'s Brew', 'XP +50% for 3 minutes.', 24, { buff: { id: 'scholar', t: 180, mods: { xp: 0.5 } } }, 'brew'),
  // ---- throwables (8): thrown ahead of you
  I('fuse_bomb', 'throw', 'Fuse Bomb', 'Explodes for heavy damage in a 3 m burst.', 10, { throw: { r: 3, dmg: 4, kind: 'explosion', fx: 'fire' } }, 'bomb'),
  I('sticky_jam_jar', 'throw', 'Sticky Jam Jar', 'Splats foes in a 3.5 m puddle: they stick in place for 3 s.', 8, { throw: { r: 3.5, dmg: 1, kind: 'blunt', stun: 3, fx: 'splash' } }, 'jar'),
  I('pepper_puff', 'throw', 'Pepper Puff', 'Stuns foes in 3 m for 2 s and shakes loot loose.', 9, { throw: { r: 3, dmg: 1, kind: 'blunt', stun: 2, loot: true, fx: 'dust' } }, 'puff'),
  I('snowball_bundle', 'throw', 'Snowball Bundle', 'Freezes foes in a 3 m burst.', 10, { throw: { r: 3, dmg: 1, kind: 'ice', element: 'ice', fx: 'snowpuff' } }, 'snow'),
  I('bubble_flask', 'throw', 'Bubble Flask', 'Soaks foes in 3 m (water element) and knocks them up.', 9, { throw: { r: 3, dmg: 1, kind: 'water', element: 'water', knock: 9, fx: 'splash' } }, 'jar'),
  I('spark_cracker', 'throw', 'Spark Cracker', 'Shocks foes in 3.5 m (shock element).', 10, { throw: { r: 3.5, dmg: 2, kind: 'shock', element: 'shock', fx: 'sparkle' } }, 'bomb'),
  I('flash_marble', 'throw', 'Flash Marble', 'Blinds foes in 5 m: stunned for 3 s.', 8, { throw: { r: 5, dmg: 0, kind: 'blunt', stun: 3, fx: 'glow' } }, 'marble'),
  I('thunder_jar', 'throw', 'Thunder Jar', 'A huge 5 m blast. Bring it to bosses.', 30, { throw: { r: 5, dmg: 8, kind: 'explosion', fx: 'fire' } }, 'bomb'),
  // ---- scrolls and tools (6)
  I('homeward_bell', 'tool', 'Homeward Bell', 'Ring to return to your last checkpoint (or the start).', 12, { warp: 'home' }, 'bell'),
  I('dowsing_twig', 'tool', 'Dowsing Twig', 'Pins every unopened chest on your map.', 10, { reveal: 'chests' }, 'twig'),
  I('map_scrap', 'tool', 'Map Scrap', 'Reveals 60 m of the map around you.', 8, { reveal: 60 }, 'scroll'),
  I('picnic_blanket', 'tool', 'Picnic Blanket', 'Heals fully and saves your game (checkpoint here).', 25, { heal: 'full', checkpoint: true }, 'blanket'),
  I('scarecrow_charm', 'tool', 'Scarecrow Charm', 'Defence +6 and Grit +4 for 3 minutes.', 14, { buff: { id: 'scarecrow', t: 180, mods: { def: 6 }, stats: { grit: 4 } } }, 'charm'),
  I('rewind_sand', 'tool', 'Rewind Sand', 'Return to where you stood 5 s ago, with the HP you had.', 20, { warp: 'rewind' }, 'sand'),
  // ---- pal and companion (6)
  I('pal_treat', 'pal', 'Pal Treat', 'Heals your companions by 30 and gives them 20 XP.', 6, { companion: 'heal', n: 30, xp: 20 }, 'treat'),
  I('treat_basket', 'pal', 'Treat Basket', 'Heals your companions fully.', 14, { companion: 'heal', n: 999 }, 'basket'),
  I('growth_gummy', 'pal', 'Growth Gummy', 'Gives your companions 120 XP.', 20, { companion: 'xp', n: 120 }, 'treat'),
  I('bond_biscuit', 'pal', 'Bond Biscuit', 'Raises your companions\' bond by one rank.', 24, { companion: 'bond' }, 'treat'),
  I('pep_whistle', 'pal', 'Pep Whistle', 'Every companion uses its skill right now.', 10, { companion: 'skill' }, 'whistle'),
  I('cosy_blanket', 'pal', 'Cosy Blanket', 'Heals you and your companions by 40.', 16, { heal: 40, companion: 'heal', n: 40 }, 'blanket'),
];
export const CONSUMABLE = Object.fromEntries(CONSUMABLES.map((c) => [c.id, c]));
export const ITEM_GROUPS = [['meal', 'Meals'], ['tonic', 'Tonics'], ['brew', 'Brews'], ['throw', 'Throwables'], ['tool', 'Tools'], ['pal', 'Companion']];

// key / quest items (stack 1-99, no use; quests ask for them by id)
export const KEY_ITEMS = [
  ['old_key', 'Old Key', 'Opens a locked chest.'], ['lost_locket', 'Lost Locket', 'Someone in the village is missing this.'],
  ['moonpetal', 'Moonpetal', 'A pale flower that glows at dusk.'], ['iron_ore', 'Iron Ore', 'A lump of ore, heavy for its size.'],
  ['honeycomb', 'Honeycomb', 'Sticky and sweet.'], ['sealed_letter', 'Sealed Letter', 'Addressed in very curly handwriting.'],
  ['crystal_shard', 'Crystal Shard', 'Hums when you hold it near another.'], ['toy_soldier', 'Tin Soldier', 'A brave little toy missing its drum.'],
  ['star_map', 'Star Map', 'A chart of the night sky with a cross on it.'], ['golden_acorn', 'Golden Acorn', 'Squirrels would riot for this.'],
  ['ember_core', 'Ember Core', 'Warm enough to cook an egg on.'], ['bell_clapper', 'Bell Clapper', 'The missing part of the village bell.'],
].map(([id, label, desc]) => ({ id, group: 'key', label, desc, value: 0, icon: 'key' }));
export const KEY_ITEM = Object.fromEntries(KEY_ITEMS.map((k) => [k.id, k]));

// franchise bag items (defineBagItem, src/systems/kitdata.js): looked up after the built-ins, never shadow one
export const franchiseBagItems = () => BAG_ITEMS_EXTRA.filter((x) => !CONSUMABLE[x.id] && !KEY_ITEM[x.id]);
const MORE = new Map(); export const registerItems = (list) => { for (const x of list) MORE.set(x.id, x); }; // materials and traps (systems/satchel.js)
export function itemInfo(id) { return CONSUMABLE[id] || KEY_ITEM[id] || MORE.get(id) || BAG_ITEMS_EXTRA.find((x) => x.id === id) || null; }
export const STACK = { meal: 20, tonic: 20, brew: 20, throw: 20, tool: 20, pal: 20, key: 99, material: 999 };
export const GROUP_ICON = { meal: 'meal', tonic: 'potion', brew: 'brew', throw: 'bomb', tool: 'scroll', pal: 'treat', key: 'key' };

// what an item does here. W: { health (core/health.js healthOf), stats: [ids], levels, spells, map, friends, helpers }: the parts this level uses
//   -> { hearts: what it heals, in ordinary hits (Infinity: all), list: effects, secs, meal, random (a stat it picks), text, works }
const time = (s) => (s >= 90 ? `${Math.round(s / 60)} minutes` : `${s} seconds`), CURES = { fire: 'burning', poison: 'poison', shock: 'shock', ice: 'ice', frost: 'cold', water: 'wetness', slow: 'slowness' };
const FRIEND = { heal: 'heals his friends', revive: 'wakes and heals his friends' }, HELPER = { bond: 'the companions with him like him more', skill: 'the companions with him use their skills at once' };
export function itemDoes(info, W = {}, text = (list) => list.map((e) => e.id).join(', ')) {
  const u = info?.use || {}, buff = u.buff || (u.meal ? { stats: u.stats, mods: u.mods, t: u.t } : null), h = W.health || { max: 3, hit: 1, points: false }, stats = W.stats || [];
  const share = u.heal === 'full' ? Infinity : +u.heal || 0, amount = (share / 100) * h.max, hearts = !share ? 0 : share === Infinity ? Infinity : h.points ? Math.max(1, Math.round(amount)) / h.hit : Math.max(1, Math.round(amount));
  const list = buff ? asEffects(buff.stats, buff.mods).filter((e) => (e.id.startsWith('stat:') ? stats.includes(e.id.slice(5)) : e.id === 'xp' ? W.levels : e.id === 'mana' || e.id === 'cooldown' ? W.spells : e.id === 'friends' ? W.friends : true)) : [];
  const random = u.randomStat && stats.length ? +u.randomStat : 0, secs = list.length || random ? +buff?.t || 60 : 0;
  const words = [hearts === Infinity ? 'heals him completely' : hearts ? 'heals ' + healthWords(h, hearts) : '', list.length ? `${text(list)} for ${time(secs)}` : '', random ? `+${random} to one stat for ${time(secs)}` : '', u.mana && W.spells ? `+${u.mana} mana` : '', u.cooldowns && W.spells ? 'every spell is ready again' : '',
    u.air ? 'fills his air' : '', u.cure ? 'ends ' + u.cure.map((c) => CURES[c] || c).join(', ') : '', u.luckroll ? 'rare drops come more often for a minute' : '', u.xp && W.levels ? `+${u.xp} XP` : '', u.checkpoint ? 'saves here' : '', u.warp === 'home' ? 'back to the last checkpoint' : u.warp === 'rewind' ? 'back to where he stood 5 seconds ago' : '',
    u.reveal && W.map ? (u.reveal === 'chests' ? 'shows the chests on the map' : 'shows the map around him') : '', (u.companion && W.friends && FRIEND[u.companion]) || (u.companion && W.helpers && HELPER[u.companion]) || '', u.powerup || u.throw ? String(info.desc || '').replace(/\.$/, '') : ''].filter(Boolean);
  const t = words.join(', '); return { hearts, list, secs, meal: !!u.meal, random, text: t ? t[0].toUpperCase() + t.slice(1) : info?.use ? 'It does nothing here' : String(info?.desc || ''), works: !!info?.use && !!t };
}

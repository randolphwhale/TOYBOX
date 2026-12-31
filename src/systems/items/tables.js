// Loot tables that are always there, and what a table gives when it is rolled. Any piece, enemy or quest of any level can use them.
// table = { rolls, entries:[{give, w, n:[min,max], bonus?}], guaranteed?:[entry], pity?: N }      the rules of a roll: parts/lootRules.js
//   give: an item id (items.js) | 'gear:<weaponId>' | 'gear:@<franchise>' (a random weapon of that franchise) | 'gear:@any' | 'wear:<wearableId>' |
//         'wear:@hat|@boots|@charm|@outfit|@any' | 'clothes:<slot>:<garment>' or 'clothes:outfit:<id>' | 'sparks' (coins) | 'xp' | 'table:<name>' | 'nothing'
//   bonus: what this weapon or garment does beside what every one of its kind does (bonus.js)
// Level tables: level.ext.tables[name], or the older level.ext.rpg.loot[name] (maker-made, same shape). Built-in: 16 franchise common + 16
// franchise elite tables, boss, pantry, toolbox, potions, treasure_s / treasure_m / treasure_l (39). They nest up to 4 deep.
import { FRANCHISE_IDS } from '../../core/constants.js';
import { allWeapons, getWeapon } from '../api.js';
import { WEARABLES, allCostumeWearables, wearableFor } from './wearables.js';
import { bonusOf } from './bonus.js';
import { itemInfo } from './items.js';
import { rollSlots, giveOf, itemOf } from '../../parts/lootRules.js';
import { LOOT_TABLES } from '../kitdata.js'; // franchise tables (defineLootTable)

const E = (give, w, n = [1, 1], lvl) => ({ give, w, n, ...(lvl ? { lvl } : {}) });
// franchise flavour: two signature consumables each
const FLAVOUR = {
  meadow: ['honey_toast', 'veggie_skewer'], star: ['spark_cracker', 'mana_fizz'], realm: ['root_stew', 'stoneskin_brew'], tide: ['grilled_minnow', 'chowder'],
  gulch: ['miners_pasty', 'fuse_bomb'], gloom: ['glowcap_risotto', 'ghost_brew'], fern: ['trail_mix', 'sticky_jam_jar'], volt: ['spark_cracker', 'zoom_brew'],
  champ: ['second_wind', 'fury_brew'], crumb: ['berry_tart', 'fish_pie'], frost: ['frostberry_sorbet', 'snowball_bundle'], fold: ['flash_marble', 'map_scrap'],
  dune: ['cactus_juice', 'owl_brew'], stomp: ['chilli_bowl', 'giant_brew'], carni: ['pepper_puff', 'lucky_clover_drop'], cloud: ['wing_brew', 'bubble_flask'],
};
export const BUILTIN_LOOT = {};
for (const fr of FRANCHISE_IDS) {
  const [a, b] = FLAVOUR[fr] || ['heart_tonic', 'fuse_bomb'];
  BUILTIN_LOOT[fr + '_common'] = { label: `${fr[0].toUpperCase() + fr.slice(1)} common`, rolls: 1, entries: [
    E('nothing', 40), E('sparks', 30, [2, 6]), E('heart_tonic', 10), E(a, 7), E(b, 5), E('gear:@' + fr, 3), E('wear:@any', 3), E('xp', 2, [5, 15])] };
  BUILTIN_LOOT[fr + '_elite'] = { label: `${fr[0].toUpperCase() + fr.slice(1)} elite`, rolls: 2, pity: 4, entries: [
    E('sparks', 30, [6, 16]), E(a, 14, [1, 2]), E(b, 12, [1, 2]), E('grand_tonic', 6), E('gear:@' + fr, 14), E('wear:@any', 12), E('table:potions', 8), E('xp', 4, [20, 40])] };
}
Object.assign(BUILTIN_LOOT, {
  potions: { label: 'Potions', rolls: 1, entries: [E('heart_tonic', 30), E('mana_fizz', 18), E('grand_tonic', 6), E('antidote_syrup', 8), E('thaw_tea', 8), E('second_wind', 8), E('stoneskin_brew', 6), E('fury_brew', 6), E('owl_brew', 5), E('nap_in_a_bottle', 5)] },
  pantry: { label: 'Pantry', rolls: 2, entries: [E('grilled_minnow', 14), E('honey_toast', 12), E('veggie_skewer', 12), E('root_stew', 10), E('berry_tart', 10), E('pumpkin_soup', 8), E('chilli_bowl', 8), E('corn_chowder', 8), E('fish_pie', 6), E('mystery_hotpot', 8), E('giants_feast', 1)] },
  toolbox: { label: 'Toolbox', rolls: 2, entries: [E('fuse_bomb', 14, [1, 3]), E('sticky_jam_jar', 10, [1, 2]), E('snowball_bundle', 10, [1, 2]), E('flash_marble', 8), E('map_scrap', 10), E('dowsing_twig', 6), E('homeward_bell', 6), E('rewind_sand', 4), E('picnic_blanket', 3), E('scarecrow_charm', 5)] },
  treasure_s: { label: 'Treasure (small)', rolls: 2, entries: [E('sparks', 40, [8, 20]), E('table:potions', 30), E('wear:@charm', 10), E('gear:@any', 8), E('table:pantry', 12)] },
  treasure_m: { label: 'Treasure (medium)', rolls: 3, pity: 3, guaranteed: [E('sparks', 1, [15, 30])], entries: [E('table:potions', 26), E('wear:@any', 18), E('gear:@any', 18), E('table:toolbox', 14), E('lucky_clover_drop', 4), E('xp', 10, [30, 60]), E('table:pantry', 10)] },
  treasure_l: { label: 'Treasure (large)', rolls: 4, pity: 2, guaranteed: [E('sparks', 1, [40, 80]), E('gear:@any', 1)], entries: [E('wear:@any', 24), E('gear:@any', 20), E('grand_tonic', 12), E('giants_feast', 6), E('thunder_jar', 8), E('star_brew', 6), E('xp', 12, [80, 140]), E('table:toolbox', 12)] },
  boss: { label: 'Boss', rolls: 4, pity: 1, guaranteed: [E('sparks', 1, [60, 120]), E('grand_tonic', 1)], entries: [E('gear:@any', 30), E('wear:@any', 30), E('giants_feast', 8), E('star_brew', 8), E('thunder_jar', 10), E('xp', 14, [100, 200])] },
});
export const BUILTIN_LOOT_NAMES = Object.keys(BUILTIN_LOOT);

// resolve 'gear:@fr' / 'wear:@slot' pools (cached per franchise)
const poolCache = new Map();
export function weaponPool(fr) {
  const k = 'w:' + fr; if (poolCache.has(k)) return poolCache.get(k);
  let list = allWeapons().filter((w) => !w.hidden && (fr === 'any' || w.franchise === fr || (!w.franchise && fr === 'meadow'))).map((w) => w.id);
  if (!list.length) list = allWeapons().filter((w) => !w.franchise || w.franchise === 'meadow').map((w) => w.id);
  poolCache.set(k, list); return list;
}
export function wearPool(slot) {
  const k = 'r:' + slot; if (poolCache.has(k)) return poolCache.get(k);
  let list = WEARABLES.filter((w) => slot === 'any' || w.slot === slot).map((w) => w.id);
  if (slot === 'outfit' || slot === 'any') list = list.concat(allCostumeWearables().map((w) => w.id));
  poolCache.set(k, list); return list;
}
// lookup order: the level's own tables, then franchise tables (defineLootTable, src/systems/kitdata.js), then the built-ins
export function lootTable(name, ext) { return (ext?.loot && ext.loot[name]) || LOOT_TABLES[name] || BUILTIN_LOOT[name] || null; }
export function listTables(ext) { const own = Object.keys(ext?.loot || {}); return [...own, ...[...Object.keys(LOOT_TABLES), ...BUILTIN_LOOT_NAMES].filter((n, i, a) => !own.includes(n) && a.indexOf(n) === i)]; }

// roll a table -> [{ kind: 'item' | 'sparks' | 'xp' | 'weapon' | 'clothes' | 'charm' | 'piece', ... }]        play/loot.js gives them
//   weapon { id, bonus }   clothes { key, colours, name, bonus }   charm { id, name, bonus }   piece { item, entry, sure }
// opts: { holds (are these conditions true now? logic/Rules.js), rng, rare (how many times as often rare drops come), ext: { loot }, pityState, key }
export function rollRewards(name, o = {}) {
  const rng = o.rng || Math.random, out = [], t0 = typeof name === 'object' ? name : lootTable(name, o.ext); if (!t0) return out;
  const one = (e, n, sure) => {
    if (e.piece) { out.push({ kind: 'piece', item: itemOf(e, n), entry: e, sure }); return; }
    const give = giveOf(e), bonus = bonusOf(e);
    if (give === 'sparks' || give === 'xp') { out.push({ kind: give, n }); return; }
    if (/^clothes:\w+:[\w-]+$/.test(give)) { out.push({ kind: 'clothes', key: give.slice(8), colours: e.colours || null, bonus }); return; }
    const m = /^(gear|wear):(@?)(.+)$/.exec(give);
    if (m) {
      const pool = m[2] ? (m[1] === 'wear' ? wearPool(m[3]) : weaponPool(m[3])) : [m[3]]; if (!pool.length) return; const id = pool[Math.floor(rng() * pool.length)];
      if (m[1] === 'gear') { if (getWeapon(id)) out.push({ kind: 'weapon', id, bonus }); return; }
      const w = wearableFor(id); if (!w) return; const own = { name: w.label, gives: [...w.gives, ...(bonus?.gives || [])], random: bonus?.random || 0 };
      out.push(w.wear ? { kind: 'clothes', key: `${w.wear[0]}:${w.wear[1]}`, colours: w.wear[2], bonus: own } : { kind: 'charm', id, bonus: own }); return;
    }
    if (itemInfo(give)) out.push({ kind: 'item', id: give, n });
  };
  rollSlots(t0, { rng, rare: o.rare, holds: o.holds, pityState: o.pityState, find: (n) => lootTable(n, o.ext), one }, typeof name === 'string' ? name : o.key || ''); return out;
}
// "Roll 100" in the editor: { what it gives -> how many }
export function previewRewards(name, ext, n = 100, rng = Math.random) {
  const counts = {}, pity = {}, add = (k, v = 1) => { counts[k] = (counts[k] || 0) + v; };
  for (let i = 0; i < n; i++) for (const d of rollRewards(name, { rng, ext, pityState: pity, key: 'preview' })) add(...({ piece: () => ['piece:' + d.item.piece, d.item.count || 1], item: () => [d.id, d.n], sparks: () => ['sparks', d.n], xp: () => ['xp', d.n], weapon: () => ['gear:' + d.id], clothes: () => ['clothes:' + d.key], charm: () => ['wear:' + d.id] }[d.kind]()));
  return counts;
}

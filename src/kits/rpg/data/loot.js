// W3-08 RPG layer: loot tables (cards_home_rpg 4.4).
// table = { rolls, entries:[{give, w, n:[min,max], lvl:[a,b]?}], guaranteed?:[entry], pity?: N }
//   give: a consumable / key item id | 'gear:<weaponId>' | 'gear:@<franchise>' (a random weapon of that franchise) |
//         'gear:@any' | 'wear:<wearableId>' | 'wear:@hat|@boots|@charm|@outfit|@any' | 'clothes:<slot>:<garment>' or 'clothes:outfit:<id>' (for his wardrobe) | 'sparks' | 'xp' | 'table:<name>' | 'nothing'
// Level tables: level.ext.rpg.loot[name] (maker-made, same shape). Built-in: 16 franchise common + 16 franchise elite tables,
// boss, pantry, toolbox, potions, treasure_s / treasure_m / treasure_l (39). rollLoot() resolves nesting (depth 4).
import { FRANCHISE_IDS } from '../../../core/constants.js';
import { allWeapons } from '../../../systems/api.js';
import { WEARABLES, allCostumeWearables, rollGear, rollRarity } from './stats.js';
import { CONSUMABLE, KEY_ITEM } from './items.js';
import { LOOT_TABLES } from '../../../systems/kitdata.js'; // franchise tables (defineLootTable)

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
function weaponPool(fr) {
  const k = 'w:' + fr; if (poolCache.has(k)) return poolCache.get(k);
  let list = allWeapons().filter((w) => !w.hidden && (fr === 'any' || w.franchise === fr || (!w.franchise && fr === 'meadow'))).map((w) => w.id);
  if (!list.length) list = allWeapons().filter((w) => !w.franchise || w.franchise === 'meadow').map((w) => w.id);
  poolCache.set(k, list); return list;
}
function wearPool(slot) {
  const k = 'r:' + slot; if (poolCache.has(k)) return poolCache.get(k);
  let list = WEARABLES.filter((w) => slot === 'any' || w.slot === slot).map((w) => w.id);
  if (slot === 'outfit' || slot === 'any') list = list.concat(allCostumeWearables().map((w) => w.id));
  poolCache.set(k, list); return list;
}
// lookup order: the level's own tables, then franchise tables (defineLootTable, src/systems/kitdata.js), then the built-ins
export function lootTable(name, ext) { return (ext?.loot && ext.loot[name]) || LOOT_TABLES[name] || BUILTIN_LOOT[name] || null; }
export function listTables(ext) { const own = Object.keys(ext?.loot || {}); return [...own, ...[...Object.keys(LOOT_TABLES), ...BUILTIN_LOOT_NAMES].filter((n, i, a) => !own.includes(n) && a.indexOf(n) === i)]; }

// roll a table -> [{kind:'item'|'gear'|'sparks'|'xp', id?, n?, gear?}]
// opts: {rng, luck, level, ext, pityState (object kept by the caller), rarityBonus}
export function rollLoot(name, o = {}) {
  const rng = o.rng || Math.random, out = [];
  const t0 = typeof name === 'object' ? name : lootTable(name, o.ext); if (!t0) return out;
  const pityKey = typeof name === 'string' ? name : '';
  const one = (e, depth) => {
    const give = String(e.give || 'nothing'); const nn = Array.isArray(e.n) ? e.n : [e.n || 1, e.n || 1];
    const n = Math.max(1, Math.round(nn[0] + rng() * Math.max(0, (nn[1] ?? nn[0]) - nn[0])));
    if (give === 'nothing') return;
    if (give === 'sparks') { out.push({ kind: 'sparks', n: Math.round(n * (1 + (o.luck || 0) * 0.01)) }); return; }
    if (give === 'xp') { out.push({ kind: 'xp', n }); return; }
    if (/^clothes:\w+:[\w-]+$/.test(give)) { out.push({ kind: 'clothes', key: give.slice(8), colours: e.colours || null }); return; } // ordinary clothes for his wardrobe
    if (give.startsWith('table:')) { if (depth < 4) roll(lootTable(give.slice(6), o.ext), depth + 1, give.slice(6)); return; }
    const lvl = Array.isArray(e.lvl) ? e.lvl[0] + rng() * (e.lvl[1] - e.lvl[0]) : (o.level || 1);
    if (give.startsWith('gear:')) {
      const id = give.slice(5); const pool = id.startsWith('@') ? weaponPool(id.slice(1)) : [id]; if (!pool.length) return;
      const wid = pool[Math.floor(rng() * pool.length)];
      out.push({ kind: 'gear', gear: rollGear(rng, 'gear:' + wid, { luck: o.luck, lvl, rarity: bump(rng, o) }) }); return;
    }
    if (give.startsWith('wear:')) {
      const id = give.slice(5); const pool = id.startsWith('@') ? wearPool(id.slice(1)) : [id]; if (!pool.length) return;
      out.push({ kind: 'gear', gear: rollGear(rng, pool[Math.floor(rng() * pool.length)], { luck: o.luck, lvl, rarity: bump(rng, o) }) }); return;
    }
    if (CONSUMABLE[give] || KEY_ITEM[give] || o.anyItem) out.push({ kind: 'item', id: give, n });
  };
  const roll = (t, depth, key) => {
    if (!t) return;
    for (const g of t.guaranteed || []) one(g, depth);
    const entries = (t.entries || []).filter((e) => (+e.w || 0) > 0);
    const total = entries.reduce((s, e) => s + (+e.w), 0); if (!total) return;
    for (let r = 0; r < Math.max(1, Math.min(12, t.rolls | 0 || 1)); r++) {
      // luck: +1% weight per point to entries other than 'nothing' / sparks
      const ws = entries.map((e) => (+e.w) * (e.give === 'nothing' ? Math.max(0.4, 1 - (o.luck || 0) * 0.02) : /^(gear|wear):/.test(e.give) ? 1 + (o.luck || 0) * 0.01 : 1));
      let pick = rng() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (; idx < ws.length - 1; idx++) { pick -= ws[idx]; if (pick <= 0) break; }
      const e = entries[idx];
      // pity: N rolls in a row without gear -> force a gear entry
      if (t.pity && o.pityState && key) {
        const isGear = /^(gear|wear):/.test(e.give); const c = (o.pityState[key] || 0) + (isGear ? -999 : 1);
        o.pityState[key] = Math.max(0, c);
        if (!isGear && o.pityState[key] >= t.pity) { const g = entries.find((x) => /^(gear|wear):/.test(x.give)); if (g) { o.pityState[key] = 0; one(g, depth); continue; } }
      }
      one(e, depth);
    }
  };
  roll(t0, 0, pityKey);
  return out;
}
function bump(rng, o) {
  if (!(o.rarityBonus > 0)) return null;
  const order = ['plain', 'fine', 'rare', 'heroic', 'mythic']; o.rarityBonus--; o.usedBonus = (o.usedBonus || 0) + 1;
  return order[Math.min(4, order.indexOf(rollRarity(rng, o.luck || 0)) + 1)];
}
// "roll 100 times" preview for the editor: {label -> count}
export function previewTable(name, ext, n = 100, seed = 7) {
  let s = seed >>> 0; const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const counts = {}; const pity = {};
  for (let i = 0; i < n; i++) for (const d of rollLoot(name, { rng, ext, pityState: pity })) {
    const k = d.kind === 'item' ? d.id : d.kind === 'gear' ? 'gear (' + d.gear.rarity + ')' : d.kind; counts[k] = (counts[k] || 0) + (d.kind === 'sparks' || d.kind === 'xp' ? d.n : 1);
  }
  return counts;
}

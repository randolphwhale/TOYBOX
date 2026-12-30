// The loot tables are the whole game's now: systems/items/tables.js. Here is what the RPG kit still does its own way: gear with a quality and a level.
import { lootTable, weaponPool, wearPool } from '../../../systems/items/tables.js';
import { CONSUMABLE, KEY_ITEM } from '../../../systems/items/items.js';
import { rollSlots, giveOf, itemOf, isGear } from '../../../parts/lootRules.js';
import { rollGear, rollRarity } from './stats.js';
export { BUILTIN_LOOT, BUILTIN_LOOT_NAMES, lootTable, listTables } from '../../../systems/items/tables.js';

// roll a table -> [{kind:'item'|'gear'|'sparks'|'xp'|'clothes'|'piece', id?, n?, gear?}]
//   kind 'piece' is a piece of the level: { item: {piece, count, props, scale}, entry, sure } (parts/lootRules.js; systems/inside.js puts it down)
// opts: {rng, luck, rare (how many times as often rare drops and rare gear come: parts/lootRules.js), level, ext, pityState (object kept by the caller), key (the name of its pity count, when `name` is a table), rarityBonus}
export function rollLoot(name, o = {}) {
  const rng = o.rng || Math.random, out = [];
  const t0 = typeof name === 'object' ? name : lootTable(name, o.ext); if (!t0) return out;
  const one = (e, n, sure, favoured) => {
    if (e.piece) { out.push({ kind: 'piece', item: itemOf(e, n), entry: e, sure }); return; }
    const give = giveOf(e);
    if (give === 'sparks') { out.push({ kind: 'sparks', n: Math.round(n * (1 + (o.luck || 0) * 0.01)) }); return; }
    if (give === 'xp') { out.push({ kind: 'xp', n }); return; }
    if (/^clothes:\w+:[\w-]+$/.test(give)) { out.push({ kind: 'clothes', key: give.slice(8), colours: e.colours || null }); return; } // ordinary clothes for his wardrobe
    if (isGear(e)) {
      const lvl = Array.isArray(e.lvl) ? e.lvl[0] + rng() * (e.lvl[1] - e.lvl[0]) : (o.level || 1), wear = give.startsWith('wear:'), id = give.slice(5);
      const pool = !id.startsWith('@') ? [id] : wear ? wearPool(id.slice(1)) : weaponPool(id.slice(1)); if (!pool.length) return;
      const base = (wear ? '' : 'gear:') + pool[Math.floor(rng() * pool.length)];
      out.push({ kind: 'gear', gear: rollGear(rng, base, { luck: o.luck, rare: favoured ? 1 : o.rare, lvl, rarity: bump(rng, o, favoured ? 1 : o.rare) }) }); return;
    }
    if (CONSUMABLE[give] || KEY_ITEM[give] || o.anyItem) out.push({ kind: 'item', id: give, n });
  };
  rollSlots(t0, { rng, luck: o.luck, rare: o.rare, pityState: o.pityState, find: (n) => lootTable(n, o.ext), one }, typeof name === 'string' ? name : o.key || '');
  return out;
}
function bump(rng, o, rare) {
  if (!(o.rarityBonus > 0)) return null;
  const order = ['plain', 'fine', 'rare', 'heroic', 'mythic']; o.rarityBonus--; o.usedBonus = (o.usedBonus || 0) + 1;
  return order[Math.min(4, order.indexOf(rollRarity(rng, o.luck || 0, 0, rare)) + 1)];
}
// "roll 100 times" preview for the editor: {label -> count}
export function previewTable(name, ext, n = 100, seed = 7) {
  let s = seed >>> 0; const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const counts = {}; const pity = {};
  for (let i = 0; i < n; i++) for (const d of rollLoot(name, { rng, ext, pityState: pity, key: 'preview' })) {
    const k = d.kind === 'item' ? d.id : d.kind === 'piece' ? 'piece:' + d.item.piece : d.kind === 'gear' ? 'gear (' + d.gear.rarity + ')' : d.kind; counts[k] = (counts[k] || 0) + (d.kind === 'sparks' || d.kind === 'xp' ? d.n : d.kind === 'piece' ? d.item.count || 1 : 1);
  }
  return counts;
}

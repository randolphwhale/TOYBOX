// What an RPG entry of a loot table gives, for the maker: its name, its picture, and everything there is to pick from.
// Used by the "Inside" section (src/editor/insideTable.js, through the rpg kit) and the RPG window (./editor.js).
import { clothesName } from '../../play/player/ladwear.js';
import { allWeapons } from '../../systems/api.js';
import { FRANCHISE_IDS } from '../../core/constants.js';
import { BUILTIN_LOOT, BUILTIN_LOOT_NAMES } from '../../kits/rpg/data/loot.js';
import { CONSUMABLES, ITEM_GROUPS, KEY_ITEMS, itemInfo, franchiseBagItems } from '../../kits/rpg/data/items.js';
import { WEARABLES } from '../../kits/rpg/data/stats.js';
import { icon } from './icons.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1), WEAR = { any: 'Something to wear', hat: 'A hat', boots: 'Boots', charm: 'A charm', outfit: 'An outfit' };
export function giveLabel(g, tables = {}) {
  g = String(g || ''); if (g === 'sparks') return 'Coins'; if (g === 'xp') return 'XP'; if (g === 'nothing' || !g) return 'Nothing'; const id = g.slice(g.indexOf(':') + 1);
  if (g === 'gear:@any') return 'Any weapon'; if (g.startsWith('gear:@')) return `A ${cap(id.slice(1))} weapon`; if (g.startsWith('gear (')) return cap(g.slice(6, -1)) + ' gear';
  if (g.startsWith('gear:')) return allWeapons().find((w) => w.id === id)?.label || id.replace(/_/g, ' ');
  if (g.startsWith('wear:@')) return WEAR[id.slice(1)] || id; if (g.startsWith('wear:')) return WEARABLES.find((w) => w.id === id)?.label || id.replace(/_/g, ' ');
  if (g.startsWith('clothes:')) return cap(clothesName(id).replace(/^the /, ''));
  if (g.startsWith('table:')) return (tables[id]?.label || BUILTIN_LOOT[id]?.label || id) + ' table';
  return itemInfo(g)?.label || g.replace(/_/g, ' ');
}
export function giveIcon(g, size = 34) {
  g = String(g || ''); const wear = g.startsWith('wear:') && (g[5] === '@' ? g.slice(6) : WEARABLES.find((w) => w.id === g.slice(5))?.slot);
  return icon(g === 'sparks' ? 'coin' : g === 'xp' ? 'star' : /^gear[ :]/.test(g) ? 'sword' : g.startsWith('wear:') ? ({ hat: 'hat', boots: 'boots', charm: 'charm' }[wear] || 'outfit') : g.startsWith('clothes:') ? 'outfit' : g.startsWith('table:') ? 'chest' : itemInfo(g)?.icon || 'bag', size);
}
// [{ label, list: [{ give, label, text }] }]. `tables`: the level's shared tables by name
export function giveGroups(tables = {}) {
  const G = (give, text = '') => ({ give, label: giveLabel(give, tables), text }), weapons = allWeapons().filter((w) => !w.hidden), items = [...CONSUMABLES, ...franchiseBagItems()];
  return [
    { label: 'RPG', list: [G('sparks', 'Coins straight into Lad\u2019s purse'), G('xp', 'Experience, on top of what a fight gives'), G('gear:@any', 'One weapon out of all'), G('wear:@any', 'One hat, outfit, pair of boots or charm'), ...['hat', 'outfit', 'boots', 'charm'].map((s) => G('wear:@' + s))] },
    ...ITEM_GROUPS.map(([id, label]) => ({ label, list: items.filter((i) => i.group === id).map((i) => G(i.id, i.desc)) })),
    { label: 'Key items', list: [...KEY_ITEMS, ...franchiseBagItems().filter((i) => i.group === 'key')].map((i) => G(i.id, i.desc)) },
    { label: 'Weapons', list: [...FRANCHISE_IDS.filter((f) => weapons.some((w) => w.franchise === f)).map((f) => G('gear:@' + f)), ...weapons.map((w) => G('gear:' + w.id))] },
    { label: 'Hats, boots and charms', list: WEARABLES.map((w) => G('wear:' + w.id)) },
    { label: 'Another table', list: [...Object.keys(tables), ...BUILTIN_LOOT_NAMES].map((n) => G('table:' + n, 'Rolls that table')) },
  ].filter((g) => g.list.length);
}

// ctx.loot: what a loot table gives, in every level, whoever rolls it: "Inside" (systems/inside.js), a chest, a quest, a rule. The tables and what
// can be in them: systems/items/tables.js. Where the older RPG kit runs it does this itself, with its own gear.
//   roll(table or its name, key) -> [what came]        drop(pos, things): they jump out and fly to Lad        take(thing): he gets it now
//   once(e, table) -> as roll, for the piece or enemy e
import { rollRewards } from '../systems/items/tables.js';
import { tablesOf, tableKey } from '../parts/lootRules.js';
import { itemInfo } from '../systems/items/items.js';
import { getWeapon } from '../systems/api.js';
import { gearHere } from '../systems/pieceEra.js';
import { clothesName } from './player/ladwear.js';

const big = (s) => s[0].toUpperCase() + s.slice(1);
export function createLoot(ctx) {
  const pity = {}, say = (t) => ctx.game?.toast?.(t), play = (n, o) => ctx.audio?.play?.(n, o);
  const L = {
    rewindSkip: false, pity,
    roll: (table, key) => rollRewards(table, { rng: () => ctx.rng(), rare: ctx.effects?.total('rareDrops') ?? 1, holds: (list, any) => ctx.rules?.holds?.(list, any) ?? false, ext: { loot: tablesOf(ctx.level) }, pityState: pity, key: key || (table && typeof table === 'object' ? tableKey(table) : undefined) }),
    drop(pos, list) {
      let i = 0; for (const d of list) {
        if (d.kind === 'piece') { ctx.inside?.toss(d.item, pos); continue; } const a = (i++ / Math.max(1, list.length)) * Math.PI * 2 + (ctx.rng?.() ?? 0) * 0.6;
        let e = null; try { e = ctx.spawn?.('rpg_drop', { pos: [pos.x, pos.y + 0.6, pos.z], props: { drop: d }, vel: [Math.cos(a) * 2.6, 7, Math.sin(a) * 2.6] }); } catch (err) { console.error('[loot]', err); } if (!e) L.take(d);
      }
    },
    take(d) {
      if (!d) return; const B = ctx.bag;
      if (d.kind === 'piece') ctx.inside?.toss(d.item);
      else if (d.kind === 'sparks') { ctx.game?.earnCoins?.(d.n, 'loot'); play('coin', { pitch: 1.2 }); }
      else if (d.kind === 'xp') ctx.growth?.giveXp?.(d.n, 'loot');
      else if (d.kind === 'item') { if (B && !B.add(d.id, d.n)) { const i = itemInfo(d.id); ctx.game?.earnCoins?.((i?.value || 1) * d.n, 'full bag'); say(`No more ${i?.label || d.id} fit: coins instead`); } }
      else if (d.kind === 'weapon') { const id = gearHere(ctx.level, d.id), rec = getWeapon(id); if (!rec) return; ctx.equipment?.give?.(id, null, { found: true }); const b = d.bonus && B?.found('weapon:' + id, d.bonus, rec.label); say(b ? `${b.name}!` : `Got the ${rec.label}!`); play(b ? 'unlock' : 'equip'); }
      else if (d.kind === 'clothes') { const W = ctx.wardrobe, had = W?.owns(d.key); W?.give(d.key, { colours: d.colours || null, wear: true }); const n = big(clothesName(d.key, W?.rec.outfits).replace(/^the /, '')), b = d.bonus && B?.found('clothes:' + d.key, d.bonus, n); say(b ? `${b.name}!` : had ? `${n}: you have this already` : `${n}: in your wardrobe now`); play(had && !b ? 'pickup' : 'unlock'); }
      else if (d.kind === 'charm') { const b = B?.found('charm:' + d.id, d.bonus, d.bonus?.name); if (b) say(`${b.name}: in your bag, in the journal`); play('unlock'); }
      ctx.events?.emit('loot', d);
    },
  };
  return L;
}

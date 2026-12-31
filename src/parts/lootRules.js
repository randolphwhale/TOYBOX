// Loot tables: what "Inside" gives when chance decides. Pure, and without the RPG layer: a level that has none still rolls pieces.
//
//   table = { label?, rolls, entries: [entry], guaranteed?: [entry], pity?: N }     N: gear at least every N rolls
//   entry = { piece: 'heart', props?, scale?, w, n: [from, to] }                    a piece of the level
//         | { give: 'heart_tonic' | 'gear:…' | 'sparks' | 'xp' | 'table:<name>' | 'nothing', w, n, lvl?: [from, to] }    systems/items/tables.js
//   entry.if, entry.any     conditions, as in a rule (logic/Rules.js): it can come only while they hold (any: while one of them does)
//   table.cases = [{ if, any?, rolls, entries, guaranteed? }]     other contents for when conditions hold. The first that does is used, or else the table's own
//   w: its chance, against those of the other entries. The editor keeps them adding up to 100, so it reads as a percentage.
// Shared tables have a name: level.ext.tables[name], or the older level.ext.rpg.loot[name]. A table of the first kind does not turn RPG on.
import { MAX_COUNT } from './insideRules.js';

export const MAX_ROLLS = 12, MAX_ENTRIES = 30, RARE = 0.1; // a drop is rare when its chance is 10% or less
export const isGear = (e) => /^(gear|wear):/.test(e?.give || '');
export const giveOf = (e) => (e?.piece ? 'piece:' + e.piece : String(e?.give || 'nothing'));
export const itemOf = (e, n = 1) => ({ piece: e.piece, ...(n > 1 && { count: Math.min(MAX_COUNT, n) }), ...(e.props && { props: e.props }), ...(e.scale && { scale: e.scale }) });
const span = (e) => (Array.isArray(e.n) ? [+e.n[0] || 1, +(e.n[1] ?? e.n[0]) || 1] : [+e.n || 1, +e.n || 1]);
export const amounts = (e) => { const [a, b] = span(e).map((v) => Math.max(1, Math.round(v))); return [a, Math.max(a, b)]; };

// every shared table of a level, by name
export const tablesOf = (level) => ({ ...level?.ext?.rpg?.loot, ...level?.ext?.tables });
export const sharedTable = (level, name) => tablesOf(level)[name] || null;
// what the table holds now. holds(conditions, any) -> bool; without it the table's own contents
export const asked = (x) => Array.isArray(x?.if) && x.if.length > 0;
export const nowIn = (t, holds) => { const k = holds && Array.isArray(t.cases) ? t.cases.find((x) => asked(x) && holds(x.if, x.any === true)) : null; return k ? { ...k, pity: t.pity } : t; };
export const sheetsOf = (t) => [t, ...(Array.isArray(t?.cases) ? t.cases : [])].filter(Boolean); // its own contents and those of every case
export const isTable = (t) => !!t && typeof t === 'object' && !Array.isArray(t);
// the pieces a table can give, at any depth: f(item, sure, entry). `sure` is one of the "always" ones
export function eachTablePiece(table, f) {
  if (!isTable(table)) return;
  const sheets = sheetsOf(table);
  for (const t of sheets) { for (const e of t.guaranteed || []) if (e?.piece) f(itemOf(e, amounts(e)[0]), sheets.length === 1 && !asked(e), e); for (const e of t.entries || []) if (e?.piece) f(itemOf(e, amounts(e)[0]), false, e); }
}

// Rare drops more often (the effect `rareDrops` of clothes and rules, play/effects.js). ws: the weights to draw with; base: those the maker
// set, which decide what is rare; can(i): false for what never counts as a drop. Together the rare ones come `f` times as often, up to
// nine draws in ten, and the others make room. -> [weights, which are rare]. With f = 1, or nothing rare, or nothing else, ws stays as it is.
export function favourRare(ws, base, f, can = () => true) {
  const all = base.reduce((a, b) => a + b, 0), rare = base.map((w, i) => w > 0 && w / all <= RARE + 1e-9 && can(i)), sum = ws.reduce((a, b) => a + b, 0);
  const R = ws.reduce((a, w, i) => a + (rare[i] ? w : 0), 0) / sum; if (!(f > 0) || f === 1 || !(R > 0) || R > 1 - 1e-9) return [ws, rare.map(() => false)];
  const to = Math.min(f * R, Math.max(R, 0.9)); return [ws.map((w, i) => w * (rare[i] ? to / R : (1 - to) / (1 - R))), rare];
}

// One roll of a table. o: { holds(conditions, any) -> bool (all of them hold without it), rng, luck, rare, pityState, find(name) -> table, one(entry, amount, sure, favoured) }, `key` names the count of rolls without gear.
// rare: how many times as often rare drops come (1). It counts once on the way to a drop: `favoured` says it has, in this table or the one around it.
// The order of the random numbers must not change: a level plays the same loot from the same seed.
export function rollSlots(table, o, key = '') {
  const rng = o.rng || Math.random, luck = o.luck || 0, may = (e) => !asked(e) || !o.holds || o.holds(e.if, e.any === true);
  const one = (e, depth, sure, favoured) => {
    const nn = Array.isArray(e.n) ? e.n : [e.n || 1, e.n || 1], n = Math.max(1, Math.round(nn[0] + rng() * Math.max(0, (nn[1] ?? nn[0]) - nn[0])));
    const give = giveOf(e); if (give === 'nothing') return;
    if (!e.piece && give.startsWith('table:')) { const name = give.slice(6); if (depth < 4) roll(o.find(name), depth + 1, name, favoured); return; }
    o.one(e, n, sure && depth === 0, favoured);
  };
  const roll = (t, depth, k, favoured = false) => {
    if (!t) return; t = nowIn(t, o.holds);
    for (const g of t.guaranteed || []) if (may(g)) one(g, depth, true, favoured);
    const entries = (t.entries || []).filter((e) => (+e.w || 0) > 0 && may(e)); if (!entries.length) return;
    for (let r = 0; r < Math.max(1, Math.min(MAX_ROLLS, t.rolls | 0 || 1)); r++) {
      // luck: +1% weight per point to gear, less for 'nothing'
      const lucky = entries.map((e) => (+e.w) * (giveOf(e) === 'nothing' ? Math.max(0.4, 1 - luck * 0.02) : isGear(e) ? 1 + luck * 0.01 : 1));
      const [ws, rare] = favourRare(lucky, entries.map((e) => +e.w), favoured ? 1 : o.rare ?? 1, (i) => giveOf(entries[i]) !== 'nothing');
      let pick = rng() * ws.reduce((a, b) => a + b, 0), idx = 0;
      for (; idx < ws.length - 1; idx++) { pick -= ws[idx]; if (pick <= 0) break; }
      const e = entries[idx];
      // N rolls in a row without gear: the next one is gear
      if (t.pity && o.pityState && k) {
        const gear = isGear(e); o.pityState[k] = Math.max(0, (o.pityState[k] || 0) + (gear ? -999 : 1));
        if (!gear && o.pityState[k] >= t.pity) { const g = entries.find(isGear); if (g) { o.pityState[k] = 0; one(g, depth, false, favoured); continue; } }
      }
      one(e, depth, false, favoured || rare[idx]);
    }
  };
  roll(table, 0, key);
}
// A roll without RPG: its pieces only, [{ item, entry, sure }]. XP, purse coins, potions and gear wait until RPG is on.
export function rollPieces(table, level, rng, rare = 1, holds = null) {
  const out = []; rollSlots(table, { rng, rare, holds, find: (n) => sharedTable(level, n), one: (e, n, sure) => { if (e.piece) out.push({ item: itemOf(e, n), entry: e, sure }); } }); return out;
}
// The name under which a table of its own counts its rolls without gear: the same for every holder with the same table
export function tableKey(table) { let k = 5381; for (const c of JSON.stringify(table)) k = ((k * 33) ^ c.charCodeAt(0)) >>> 0; return 'in:' + k.toString(36); }

// ---- editing. Every function changes the table it is given
export const total = (t) => (t.entries || []).reduce((s, e) => s + Math.max(0, +e.w || 0), 0);
export const chanceOf = (t, i) => { const s = total(t); return s ? (Math.max(0, +t.entries[i].w || 0) / s) * 100 : 0; };
const round = (v) => Math.round(v * 100) / 100;
// Gives entry i a chance of p percent. "Nothing" makes room or takes up what is left; without it, or when that is not enough, the others shrink or grow together.
export function setChance(t, i, p) {
  const s = total(t) || 1, ws = t.entries.map((e) => (Math.max(0, +e.w || 0) / s) * 100); p = Math.min(100, Math.max(0, +p || 0));
  if (t.entries.length === 1) { if (p < 100 && giveOf(t.entries[0]) !== 'nothing') t.entries.push({ give: 'nothing', w: round(100 - p), n: [1, 1] }); t.entries[0].w = t.entries.length > 1 ? round(p) : 100; return t; } // on its own it always comes, unless there can be nothing
  const no = t.entries.findIndex((e, k) => k !== i && giveOf(e) === 'nothing'), others = ws.reduce((a, w, k) => a + (k === i || k === no ? 0 : w), 0);
  const left = 100 - p, room = no >= 0 ? Math.min(others, left) : left, count = t.entries.length - 1 - (no >= 0 ? 1 : 0);
  t.entries.forEach((e, k) => { e.w = round(k === i ? p : k === no ? left - room : others > 0 ? (ws[k] * room) / others : room / count); });
  return t;
}
export function addEntry(t, e) {
  const nothing = t.entries.findIndex((x) => giveOf(x) === 'nothing'), free = nothing >= 0 ? chanceOf(t, nothing) : 0;
  const p = giveOf(e) === 'nothing' ? 50 : free >= 2 ? Math.min(free, 10) : 100 / (t.entries.length + 1);
  t.entries.push({ ...e, w: 0 }); return setChance(t, t.entries.length - 1, p);
}
export function dropEntry(t, i) {
  const s = total(t); t.entries.splice(i, 1); const left = total(t); if (t.entries.length) t.entries.forEach((e) => { e.w = left ? round((e.w * s) / left) : round(100 / t.entries.length); }); return t;
}
// Plain slots grown into a table that gives the same: everything -> the "always" row, one of them -> equal chances
export function tableFrom(items, pick) {
  const entry = (it) => ({ piece: it.piece, n: [it.count || 1, it.count || 1], ...(it.props && { props: structuredClone(it.props) }), ...(it.scale && { scale: it.scale.slice() }) });
  const some = pick === 'one' || items.length === 1;
  return { rolls: 1, ...(!some && items.length && { guaranteed: items.map((i) => ({ ...entry(i), w: 1 })) }), entries: some ? items.map((i) => ({ ...entry(i), w: round(100 / items.length) })) : [] };
}
// and back: its pieces as plain slots
export function itemsFrom(table) {
  const out = []; eachTablePiece(table, (it) => out.push(structuredClone(it))); return { items: out, pick: !table.guaranteed?.length && out.length > 1 ? 'one' : 'all' };
}

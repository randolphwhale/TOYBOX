// XP, levels, evolution and befriending maths (docs/design/battle.md 11 and 13).
import { SPECIES } from '../data/species.js';
import { BEFRIEND_TOOLS } from '../data/items.js';
import { MOVES } from '../data/moves.js';
import { learnset, calcStats } from './pets.js';
import { hashSeed } from './rng.js';

export const LEVEL_CAP = 50;
export const xpNeed = (L, curve = 1) => Math.max(1,Math.round(Math.round(0.9 * L * L + 8 * L + 12) * curve));
export function xpYield(foe, o = {}) {
  const sp = SPECIES[foe.species]; if (!sp) return 0;
  const rate = o.rate ?? (o.trainer ? 1.5 : 1);
  return rate > 0 ? Math.max(1, Math.round((sp.yield * (foe.lvl || 1)) / 5 * rate * (o.weights ? 1.5 : 1))) : 0;
}
// mutates rec; returns what happened so the UI can show level-ups, learn prompts and the evolution cutscene
export function gainXp(rec, amount, o = {}) {
  const cap = Math.min(LEVEL_CAP, o.cap || LEVEL_CAP);
  const res = { levels: [], learned: [], evolveTo: null };
  if (rec.lvl >= cap) return res;
  const before = calcStats(rec);
  rec.xp = (rec.xp || 0) + Math.max(0, Math.round(amount));
  while (rec.lvl < cap && rec.xp >= xpNeed(rec.lvl,o.curve)) {
    rec.xp -= xpNeed(rec.lvl,o.curve); rec.lvl++; res.levels.push(rec.lvl);
    for (const e of learnset(rec.species,o.learnsets)) if (e.lv === rec.lvl && !rec.moves.some((m) => (m.id || m) === e.id)) {
      res.learned.push({ lv: e.lv, id: e.id });
      if (rec.moves.length < 4) exchangeMove(rec, e.id, rec.moves.length);
    }
  }
  // A temporary area's cap can be lower than the next door's. Preserve
  // the remainder for that visit. Level 50 is the catalogue ceiling.
  if (rec.lvl >= LEVEL_CAP) rec.xp = 0;
  if (res.levels.length && rec.hp > 0) { const after = calcStats(rec); rec.hp = Math.min(after.hp, rec.hp + (after.hp - before.hp)); }
  res.evolveTo = evolveTarget(rec,o.evolutions);
  return res;
}
export function branchTotals(rec) {
  const u = rec.upbringing || {};
  return {fiery:(+u.spicy || 0)*2+(+u.fight || 0),gentle:(+u.sweet || 0)*2+(+u.roam || 0)/50};
}
export function leaning(rec) {
  const {fiery,gentle}=branchTotals(rec);
  if (fiery === gentle) return hashSeed(rec.uid || rec.species) % 2 ? 'fiery' : 'gentle';
  return fiery > gentle ? 'fiery' : 'gentle';
}
export function evolutionPaths(rec,overrides) {
  const sp = SPECIES[rec.species]; if (!sp || !sp.evolves.length || rec.noEvolve) return [];
  const custom=overrides?.[sp.id];
  return sp.evolves.flatMap((e) => {
    const lv=custom?.[e.to];
    if (lv === false) return [];
    const need=Number.isInteger(lv)&&lv>=1&&lv<=LEVEL_CAP ? lv : e.lv;
    return [{...e, lv:need, ready:rec.lvl>=need}];
  });
}
export function evolveTarget(rec,overrides) {
  const opts=evolutionPaths(rec,overrides).filter(e=>e.ready);
  if (!opts.length) return null;
  if (opts.length === 1 || !opts[0].branch) return opts[0].to;
  const br = rec.branch || leaning(rec);
  return (opts.find((e) => e.branch === br) || opts[0]).to;
}
export function evolve(rec, to) {
  const t = SPECIES[to]; if (!t) return rec;
  const before = calcStats(rec);
  rec.species = to;
  if (t.line[0] === 'F') rec.branch = 'fiery'; else if (t.line[0] === 'G') rec.branch = 'gentle';
  if (!t.abilities.includes(rec.ability)) { const sp0 = SPECIES[t.from]; const i = sp0 ? Math.max(0, sp0.abilities.indexOf(rec.ability)) : 0; rec.ability = t.abilities[i] || t.abilities[0]; }
  const after = calcStats(rec);
  if (rec.hp > 0) rec.hp = Math.max(1,Math.min(after.hp, rec.hp + (after.hp - before.hp)));
  return rec;
}

// Losing PP and then swapping a move out and back in must not refill it.
// The party healer clears this ledger together with restoring equipped moves.
export function exchangeMove(rec,id,slot) {
  if (!Object.hasOwn(MOVES,id) || rec.moves.some(m=>(m.id||m)===id)) return false;
  if (!Number.isInteger(slot) || slot<0 || slot>=4 || slot>rec.moves.length) return false;
  const old=rec.moves[slot];
  if (old && Object.hasOwn(MOVES,old.id) && Number.isFinite(old.pp) && old.pp<MOVES[old.id].pp) {
    (rec.moveUses ||= {})[old.id]=Math.max(0,old.pp);
  }
  const max=MOVES[id].pp;
  const pp=Number.isFinite(rec.moveUses?.[id]) ? Math.min(max,Math.max(0,rec.moveUses[id])) : max;
  if (rec.moveUses) delete rec.moveUses[id];
  rec.moves[slot]={id,pp};
  return true;
}
// hearts added by one Befriend action (section 11); 3.0 hearts befriends the pet
export function befriendGain(o = {}) {
  const sp = SPECIES[o.species]; if (!sp) return 0;
  if (o.zone === 'off' || sp.quest && !o.questOk) return 0;
  const toolId = String(o.tool || 'treat'); const tool = BEFRIEND_TOOLS[toolId.startsWith('treat_') ? 'treat_fr' : toolId] || BEFRIEND_TOOLS.treat;
  if (tool.sure) return sp.static ? 0.9 : 3;
  let h = tool.hearts;
  if (tool.favouriteMul && (o.favourite || (toolId.startsWith('treat_') && sp.favouriteFood === 'pal_' + toolId))) h *= tool.favouriteMul;
  if (tool.netMul && o.netBonus) h *= tool.netMul;
  const hpf = o.maxHp ? Math.max(0, Math.min(1, o.hp / o.maxHp)) : 1;
  let g = h * (1 + 1.5 * (1 - hpf)) * (o.status ? 1.5 : 1) * sp.ease * (o.seenLine >= 10 ? 1.2 : 1);
  if (o.zone === 'easy') g *= 1.5;
  return Math.round(g * 1000) / 1000;
}

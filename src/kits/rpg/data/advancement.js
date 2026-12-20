// Optional maker rules. A cost limits future purchases, never existing stats.
// Base stats and costs stay in the project. Only bought points, their actual
// price and a player's chosen practice travel in a save.
import { BASE_STAT, STAT_IDS } from './stats.js';

export const XP_SOURCES = {
  defeat:'Defeats', quest:'Quests', find:'Loot and items', story:'Dialogue and rules'
};
export const XP_KEY = {defeat:'defeat',quest:'quest',item:'find',loot:'find',talk:'story',rule:'story'};
export const ATTRIBUTES = {
  base:{label:'Base',initial:BASE_STAT, min:0,max:25},
  cost:{label:'Cost',initial:1,min:1,max:6},
  limit:{label:'Limit',initial:null,min:0,max:1000}
};
const valid = v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(+v);
const bounded = (v,initial,min,max) => valid(v) ? Math.max(min,Math.min(max,+v)) : initial;

export function heroRules(game,area,id) {
  const stats={}, rates=Object.fromEntries(Object.keys(XP_SOURCES).map(k=>[k,1]));
  for (const s of STAT_IDS) stats[s]=Object.fromEntries(Object.entries(ATTRIBUTES).map(([k,r])=>[k,r.initial]));
  for(const src of [game,game?.heroes?.[id],area,area?.heroes?.[id]]) {
    if(!src)continue;
    for (const k of Object.keys(rates)) rates[k]=bounded(src.rates?.[k],rates[k],0,10);
    for (const s of STAT_IDS) for (const [k,r] of Object.entries(ATTRIBUTES)){
      const v=src.stats?.[s]?.[k];
      // An explicitly blank limit means unlimited, even when this hero or area
      // inherits a limit. Reset removes the key to restore inheritance.
      if (k==='limit' && v===null) stats[s][k]=null;
      else if (valid(v)) stats[s][k]=Math.round(bounded(v,stats[s][k],r.min,r.max));
    }
  }
  return {rates,stats};
}

export const PRACTICE = {
  steady:{name:'Steady', help:'Balance attacks and special skills.', hit:1,wait:1,skill:1},
  drive:{name:'Drive', help:'Regular hits +18%. Skills take 20% longer to recharge.',hit:1.18,wait:1.2,skill:1},
  tempo:{name:'Tempo', help:'Skills recharge in 20% less time. Regular hits −13%.',hit:.87,wait:.8,skill:1},
  craft:{name:'Craft', help:'Skill effect +25%. Regular hits −12%.',hit:.88,wait:1,skill:1.25},
};
export const TRAINING = {classic:'Classic',choose:'Player chooses',...Object.fromEntries(Object.entries(PRACTICE).map(([k,v])=>[k,v.name]))};
export const COMPANION_XP = [0,80,260,560,940];
export function companionRules(game,area,individual) {
  const rules={mode:'classic',share:.7,curve:1};
  for (const src of [game,area,individual]) {
    if (!src)continue;
    if (Object.hasOwn(TRAINING,src.mode)) rules.mode=src.mode;
    rules.share=bounded(src.share,rules.share,0,2);
    rules.curve=bounded(src.curve,rules.curve,.1,10);
  }
  return rules;
}

export function trainingDetails(rules,xp,choice) {
  const active=rules.mode!=='classic', select=rules.mode==='choose';
  const style=active ? (select?(Object.hasOwn(PRACTICE,choice)?choice:'steady'):rules.mode) : 'steady';
  const practice=PRACTICE[style];
  let rank=1;
  while(active && rank<COMPANION_XP.length && xp>=Math.round(COMPANION_XP[rank]*rules.curve))rank++;
  const next=active && rank<COMPANION_XP.length ? Math.round(COMPANION_XP[rank]*rules.curve) : null;
  return {active,select,style,rank,next,share:rules.share,hit:practice.hit*(1+.04*(rank-1)),
    wait:practice.wait*(1-.02*(rank-1)),skill:practice.skill};
}

import * as E from '../engine/index.js';
import { petLessons } from '../../../game/PetLessons.js';

// Battle rules belong to the current world. A pet carries only its choices,
// earned XP and remaining PP across a door. Never cache a rule on its record.
export function trainingFor(ctx) {
  const ext = ctx.level?.ext || {}, area = ext.battle || {};
  const game = ctx.gameInfo?.game?.options || ext.gamePreview || {};
  const {learnsets,evolutions} = petLessons(game,area);
  const profiles = new Map();
  const profile = species => {
    if (!profiles.has(species)) profiles.set(species, E.growthFor(game.petGrowth, area.rules, species));
    return profiles.get(species);
  };
  function level(species, value) {
    return Math.max(1,Math.min(profile(species).levelCap,Math.round(Number.isFinite(+value) && value != null && value !== '' ? +value : 5)));
  }
  function progress(rec) {
    const {curve,levelCap:cap} = profile(rec.species);
    return {curve,cap,learnsets,evolutions};
  }
  function details(rec) {
    const rules = profile(rec.species);
    const next = rec.lvl >= rules.levelCap ? null : E.xpNeed(rec.lvl,rules.curve);
    const known = new Set(rec.moves.map(m=>m.id || m));
    const rows = E.learnset(rec.species, learnsets);
    const lessons = rules.recall ? rows.filter(m=>m.lv<=rec.lvl && !known.has(m.id)) : [];
    const upcoming = rows.find(m=>m.lv>rec.lvl && m.lv<=rules.levelCap && !known.has(m.id));
    const paths = rules.evolution === 'off' ? [] : E.evolutionPaths(rec,evolutions);
    const manual = rules.evolution === 'manual' || rules.evolution === 'ask';
    return {rules,next,lessons,upcoming,paths,manual};
  }
  // A bell gives its owner the same share as a fit participant without
  // taking any XP from that participant. It does not grant participation
  // practice, and a no-items challenge still honours the area's bench rate.
  function share(rec,participants,noItems=profile().noItems) {
    return participants.has(rec.uid) || (!noItems && rec.item==='share_bell') ? 1 : profile(rec.species).benchRate;
  }
  function rewards(party, participants, foes, trainer, noItems=profile().noItems) {
    const denominator = Math.max(1,party.filter(r=>participants.has(r.uid) && (r.hp??1)>0).length);
    return party.flatMap(rec=>{
      const rules = profile(rec.species);
      if ((rec.hp??1)<=0 || rec.lvl>=rules.levelCap) return [];
      const portion=share(rec,participants,noItems);
      if(!portion)return [];
      const rate = trainer ? rules.trainerRate : rules.wildRate;
      const total=foes.reduce((n,foe)=>n+E.xpYield(foe,{rate,weights:!noItems && rec.item==='training_weights'}),0);
      return total ? [{rec,amount:Math.max(1,Math.round(total * portion / denominator))}] : [];
    });
  }
  const call=species=>E.petCall(game.petGrowth,area.rules,species);
  const heldItem=species=>E.petItem(game.petGrowth,area.rules,species);
  return {profile,level,progress,details,rewards,share,learnsets,call,heldItem};
}

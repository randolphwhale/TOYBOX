import {ITEMS} from '../data/items.js';

// Pet growth is resolved for each recipient of a reward. Species settings in
// the level beat the level defaults, then the project's species and defaults.
// Never write resolved values into a pet or into the shared species catalogue.
export const GROWTH = {
  noItems:    { label:'No battle items', base:false, battle:true, hint:'Disable the bag, befriending tools and held items in battle. Pets keep their items afterwards.' },
  inverse:    { label:'Inverse types', base:false, battle:true, hint:'Reverse type strengths and weaknesses. Immunities become weaknesses. A captain may also set inverse rules.' },
  levelCap:   { label:'Level cap', base:50, min:1, max:50, step:1, hint:'Stops new levels here. A visiting pet keeps its earned levels.' },
  curve:      { label:'XP needed', base:1, min:.1, max:10, step:.05, hint:'Scale the XP needed for the next level. Earned XP travels with the pet.' },
  wildRate:   { label:'Wild XP', base:1, min:0, max:10, step:.05, hint:'Scale XP from wild wins and befriending. Zero awards no XP.' },
  trainerRate:{ label:'Trainer XP', base:1.5, min:0, max:10, step:.05, hint:'Trainer wins award 1.5 times base XP by default.' },
  benchRate:  { label:'Bench share', base:.5, min:0, max:1, step:.05, hint:'A fit pet that sat out earns this share of a participant’s award. Share Bell grants a full share when held items are on.' },
  evolution:  { label:'Evolution', base:'auto', options:[['auto','Automatic'],['ask','Ask after battle'],['manual','In Party only'],['off','No evolution here']], hint:'Automatic follows upbringing. Ask and Party let a player choose a ready form or wait.' },
  recall:     { label:'Review moves', base:false, hint:'Let players revisit lessons in Party. Replacing a move will not refill its uses.' },
  kartRide:   { label:'Ride in karts', base:false, hint:'Give the visible walking pet a rear seat on racing and drift karts. The passenger leaves speed and steering unchanged.' },
  raising:    { label:'Raise together', base:false, hint:'Give small stat bonuses for walking, fighting, surviving hits and sharing treats. Sweet and spicy treats influence a branching pet’s natural path.' },
  training:   { label:'Choose training', base:false, hint:'Let players trade one battle stat for another in Party. A chosen style travels with the pet.' }
};

// A four-note call is optional. Audio can derive one from the species when
// no call is present. Never write a mutable editor array into a pet record.
export const validCall=notes=>Array.isArray(notes) && notes.length===4 &&
  [0,1,2,3].every(i=>Number.isInteger(notes[i]) && notes[i]>=-36 && notes[i]<=48);
export function petCall(game,level,species) {
  for(const source of [level,game]){
    const notes=source?.species?.[species]?.call;
    if(notes===false)return null;
    if(validCall(notes))return notes.slice();
  }
  return null;
}
// Only new instances consult this table. Explicitly empty in an area
// overrides a project gift. A mistyped import falls back to its parent.
export function petItem(game,level,species) {
  for(const source of [level,game]){
    const id=source?.species?.[species]?.heldItem;
    if(id===false)return null;
    if(typeof id==='string'&&Object.hasOwn(ITEMS,id))return id;
  }
  return null;
}
export function growthFor(game, level, species) {
  const out = {};
  for (const [id, rule] of Object.entries(GROWTH)) out[id] = rule.base;
  for (const row of [game, species && game?.species?.[species], level, species && level?.species?.[species]]) {
    if (!row || typeof row !== 'object') continue;
    // Older level rules are switches. A numeric control on the same row takes precedence.
    if (typeof row.benchXp === 'boolean') out.benchRate = row.benchXp ? GROWTH.benchRate.base : 0;
    if (typeof row.evolve === 'boolean') out.evolution = row.evolve ? 'auto' : 'off';
    for (const [id, rule] of Object.entries(GROWTH)) {
      if (rule.battle && row!==game && row!==level) continue;
      const value = row[id];
      if (value == null || value === '') continue;
      if (rule.options) {
        if (rule.options.some(([key]) => key === value)) out[id] = value;
      } else if (typeof rule.base === 'boolean') {
        if (typeof value === 'boolean') out[id] = value;
      } else if (typeof value !== 'boolean' && Number.isFinite(+value)) {
        const n = Math.min(rule.max, Math.max(rule.min, +value));
        out[id] = rule.step === 1 ? Math.round(n) : n;
      }
    }
  }
  return out;
}

// Styles change battle roles rather than adding a permanent layer of power.
// HP stays independent so switching styles can never heal a fainted pet.
export const STYLES = {
  balanced:{name:'All-round', steps:{}, help:'Use the natural balance of stats.'},
  power:{name:'Power', steps:{mgt:12,grd:-10}, help:'Might +12%, Guard −10%. Hit harder up close.'},
  focus:{name:'Focus', steps:{flr:12,wil:-10}, help:'Flair +12%, Will −10%. Stronger special moves.'},
  sprint:{name:'Sprint', steps:{zip:12,grd:-8,wil:-8}, help:'Zip +12%, Guard and Will −8%. Try to move first.'},
  shelter:{name:'Shelter', steps:{zip:-15,grd:10,wil:10}, help:'Guard and Will +10%, Zip −15%. Better at taking hits.'},
};
export function styledStat(n, style, key) {
  const pct = STYLES[style]?.steps?.[key];
  return pct ? Math.max(1,n + Math.sign(pct)*Math.max(1, Math.round(n*Math.abs(pct)/100))) : n;
}

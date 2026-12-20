import { HEROES } from '../../systems/heroes.js';
import { STATS,STAT_IDS,derive,xpToNext } from '../../kits/rpg/data/stats.js';
import { XP_SOURCES,ATTRIBUTES,TRAINING,PRACTICE,COMPANION_XP,heroRules,companionRules } from '../../kits/rpg/data/advancement.js';

const valueAt=(obj,path)=>path.reduce((v,k)=>v?.[k],obj);
function writeAt(obj,[key,...rest],value){
  if(!rest.length){
    if(value===undefined)delete obj[key];else obj[key]=value;
    return;
  }
  if(!obj[key] || typeof obj[key]!=='object' || Array.isArray(obj[key]))obj[key]={};
  writeAt(obj[key],rest,value);
  if(!Object.keys(obj[key]).length)delete obj[key];
}

export function advancementEditor({h,state,expandable,edit,render,defaults,draft,balance}){
  const who=state.ruleHero||'';
  const selected=who?['advancement','heroes',who]:['advancement'];
  const advancement=heroRules(defaults.advancement,draft.advancement,who);
  const companion=companionRules(defaults.advancement?.companions,draft.advancement?.companions);
  const set=(path,value)=>edit(r=>writeAt(r,path,value),'RPG growth');
  const reset=(path,label)=>{
    const modified=valueAt(draft,path)!==undefined;
    return h('button',{'aria-label':'Reset '+label,disabled:!modified,
      title:modified?'Return to the inherited value':'Already inherited',onclick:()=>set(path,undefined)},'Reset');
  };
  const number=(path,label,value,{min,max,step=1})=>{
    return h('div',{class:'rpe-row'},
      h('input',{type:'number','aria-label':label,value:value??'',placeholder:'∞',min,max,step,style:'width:62px',
        onchange:e=>{
          let n=e.target.valueAsNumber;
          if(!Number.isFinite(n))set(path,path.at(-1)==='limit' && !e.target.validity.badInput ? null : undefined);
          else set(path,Math.min(max,Math.max(min,step===1?Math.round(n):n)));
        }}),
      reset(path,label));
  };
  const summary=s=>h('p',{class:'rpe-tip'},s);
  const row=(title,...kids)=>h('div',{class:'rpe-row'},h('label',{},title),...kids);
  const list=(label,entries,selected,fn)=>h('select',{'aria-label':label,onchange:e=>fn(e.target.value)},
    ...entries.map(([k,v])=>h('option',{value:k,selected:k===selected},v)));
  const panel=expandable('player-rules','Hero attributes and XP sources');
  const choose=list('Growth for hero',[['','All heroes'],...HEROES.map(hero=>{
    const marked=draft.advancement?.heroes?.[hero.id];
    return [hero.id,(marked?'★ ':'')+hero.name];
  })],who,id=>{state.ruleHero=id;render()});
  panel.append(
    row('Edit',choose,who?h('button',{onclick:()=>set(selected,undefined),disabled:!valueAt(draft,selected)},'Reset hero'):null),
    summary('Per-hero changes take priority here. Area settings take priority over game settings. Reset individual fields to inherit again.'),
    summary('Base sets starting strength. Cost is the price of one increase. Limit counts purchases only. Leave it blank for no limit, or enter zero to stop purchases. Earlier points travel with the player and refund at their original price.')
  );
  const table=h('table',{},h('thead',{},h('tr',{},...['Attribute','Base','Cost','Limit'].map(t=>h('th',{},t)))));
  const body=h('tbody');
  for(const s of STAT_IDS){
    const stat=STATS[s];
    body.append(h('tr',{},
      h('td',{title:stat.tip},stat.label),
      ...Object.entries(ATTRIBUTES).map(([k,r])=>h('td',{},number([...selected,'stats',s,k],stat.label+' '+r.label,advancement.stats[s][k],r)))
    ));
  }
  table.append(body);
  const area=h('div',{class:'rpe-attributes'},table);
  const lv=Math.min(draft.cap??defaults.cap??50,draft.startLevel??defaults.startLevel??1);
  const derived=derive(Object.fromEntries(STAT_IDS.map(s=>[s,advancement.stats[s].base])),lv);
  panel.append(area,summary('Level '+lv+' before gear and skills · '+derived.maxHp+' HP · '+derived.defence+' defence · ×'+derived.melee.toFixed(2)+' melee · ×'+derived.ranged.toFixed(2)+' ranged · ×'+derived.spell.toFixed(2)+' spells'),
    summary('XP multipliers combine with XP rate and Tune game. A zero disables that source. Preview shows a base award of 100 without skills or buffs.'));
  const rate=(draft.xpRate??defaults.xpRate??1)*(balance?.xp??1);
  for(const [k,title] of Object.entries(XP_SOURCES)){
    const value=advancement.rates[k];
    panel.append(row(title,number([...selected,'rates',k],title+' XP',value,{min:0,max:10,step:.05}),summary('100 → '+Math.round(100*rate*value)+' XP')));
  }
  const points=(count,kind)=>count+' '+kind+' point'+(count===1?'':'s');
  panel.append(summary(lv>=(draft.cap??defaults.cap??50)?'Level cap reached':
    Math.max(1,Math.round(xpToNext(lv)*(balance?.curve??1)))+' XP for the next level · '+points(balance?.points??2,'stat')+' · '+points(balance?.skills??1,'skill')));
  const pals=expandable('companion-rules','Companion training');
  const path=['advancement','companions'];
  const mode=list('Companion training',Object.entries(TRAINING),companion.mode,v=>set([...path,'mode'],v));
  pals.append(row('Training',mode,reset([...path,'mode'],'Companion training')),
    row('XP share',number([...path,'share'],'Companion XP share',companion.share,{min:0,max:2,step:.05}),summary('Earn '+Math.round(companion.share*100)+' per 100 hero XP.')),
    row('XP needed',number([...path,'curve'],'Companion XP needed',companion.curve,{min:.1,max:10,step:.05})),
    summary('Classic uses bond and hero level. Other modes add five training ranks. Each extra rank gives +4% to regular hits and −2% to skill cooldown. Player choices live in Journal → Party. A recruit may set a personal training mode or XP share.'),
    summary('Rank thresholds · '+COMPANION_XP.map(n=>Math.round(n*companion.curve)).join(' / ')+' XP'),
    ...Object.values(PRACTICE).map(t=>summary(t.name+' · '+t.help)));
  return [panel,pals];
}

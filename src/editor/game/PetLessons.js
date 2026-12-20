import {node,button,select,studio} from '../AreaStudio.js';
import {SPECIES_LIST,MOVES,MOVE_LIST,learnset,suggestMoves,growthFor,xpNeed,petItem,ITEMS} from '../../kits/battle/engine/index.js';
import {SetExt} from '../History.js';
import {petLessons} from '../../game/PetLessons.js';
import {growthDrawer,savedPreview} from './PetGrowth.js';

export function editLevelLessons(ed,project){
 const level=ed.store.getLevel();
 const before=level.ext?.battle;
 const options={learnsets:before?.learnsets,evolutions:before?.evolutions,petGrowth:before?.rules};
 editLessons({options},()=>{
  const after={...before};
  for(const key of ['learnsets','evolutions','rules']){
   const draft=options[key==='rules'?'petGrowth':key];
   if(draft)after[key]=draft;else delete after[key];
  }
  const result=Object.keys(after).length?after:undefined;
  if(JSON.stringify(before)!==JSON.stringify(result))
   ed.history.push(new SetExt('battle',before,result,'Pet growth and moves'));
 },{local:true,project});
}

export function editLessons(game,save,{local=false,project=game}={}){
 const parent=local?project?.options||{}:{};
 const scope=local?'this area':'this game';
 const growth=structuredClone(game.options.petGrowth||{});
 const evo=structuredClone(game.options.evolutions||{});
 const tables=structuredClone(game.options.learnsets||{});
 const species=[...SPECIES_LIST].sort((a,b)=>a.name.localeCompare(b.name));
 const all=[...MOVE_LIST].sort((a,b)=>a.name.localeCompare(b.name));
 const changed=id=>tables[id]||evo[id]||growth.species?.[id];
 const effective=()=>petLessons(parent,{evolutions:evo,learnsets:tables});
 // Only replace a list the maker edits. Older or imported entries on other
 // species must survive opening this editor and saving a different change.
 const edited=new Set();
 const rowsFor=id=>{
  if(!Array.isArray(tables[id]))return structuredClone(learnset(id,parent.learnsets));
  const seen=new Set();
  return structuredClone(tables[id].filter(e=>{
   if(!e||!Object.hasOwn(MOVES,e.id)||!Number.isInteger(e.lv)||e.lv<1||e.lv>50||seen.has(e.id))return false;
   seen.add(e.id);return true;
  }));
 };
 let sp=species.find(a=>changed(a.id))||species[0],level=5,chosen=all[0],filter='',editing=-1,lv=1;
 const {main,nav,note}=studio(local?'Pet growth and moves · area':'Pet moves',()=>{
  for(const a of species)if(edited.has(a.id)&&tables[a.id]&&!tables[a.id].some(e=>e.lv===1&&MOVES[e.id]))throw Error(a.name+' needs at least one move at level 1.');
  if(Object.keys(evo).length)game.options.evolutions=evo;else delete game.options.evolutions;
  if(Object.keys(tables).length)game.options.learnsets=tables;else delete game.options.learnsets;
  if(Object.keys(growth).length)game.options.petGrowth=growth;else delete game.options.petGrowth;
  save();
 });
 const search=node('input');search.type='search';search.placeholder='Find a species or type';search.setAttribute('aria-label','Find a species');
 const picker=node('select');picker.setAttribute('aria-label','Pet species');picker.style.flex='1';
 const count=node('small');nav.append(search,picker,count);
 function options(){
  const q=search.value.trim().toLowerCase();
  const list=species.filter(a=>[a.name,...a.types].join(' ').toLowerCase().includes(q));
  picker.replaceChildren(...list.map(a=>new Option((changed(a.id)?'★ ':'')+a.name+' · '+a.types.join(' / '),a.id)));
  if(list.includes(sp))picker.value=sp.id;
  count.textContent=list.length+' species';
  return list;
 }
 search.oninput=()=>{const l=options();if(l.length){sp=l.find(a=>a.id===picker.value)||l[0];editing=-1;draw()}else main.replaceChildren(node('p','No matches. Try another name or type.'))};
 picker.onchange=()=>{sp=species.find(a=>a.id===picker.value);editing=-1;draw()};
 function number(v,label,set){
  const el=node('input');el.type='number';el.value=v;el.min=1;el.max=50;el.style.width='68px';el.setAttribute('aria-label',label);
  el.onchange=()=>{el.value=Math.min(50,Math.max(1,Math.round(+el.value||1)));set(+el.value)};return el;
 }
 function draw(){
  const rows=rowsFor(sp.id);
  const commit=()=>{edited.add(sp.id);tables[sp.id]=rows.sort((a,b)=>a.lv-b.lv);editing=-1;options();draw()};
  main.replaceChildren();
  const raw=tables[sp.id];
  const summary=()=>{note.textContent=rows.some(e=>e.lv===1)?species.filter(s=>changed(s.id)).length+' custom species · Changes apply to '+scope+' only.':'Add a level 1 move before saving.'};
  const top=node('div'),preview=node('p'),saved=node('article');
  const refresh=()=>{
   const {learnsets,evolutions}=effective();
   const settings=growthFor(parent.petGrowth,growth,sp.id);
   const lv=Math.min(settings.levelCap,level);
   const moves=suggestMoves(sp.id,lv,0,learnsets);
   preview.textContent='Level '+lv+' · '+(lv===settings.levelCap?'At cap':xpNeed(lv,settings.curve)+' XP to next level')+' · '+(moves.map(id=>MOVES[id].name).join('   ·   ')||'No moves yet');
   if(!Array.isArray(learnsets[sp.id])&&rows.filter(e=>e.lv<=lv).length>4)preview.textContent+='   •   Example. Default pets can start with a different mix.';
   const held=ITEMS[petItem(parent.petGrowth,growth,sp.id)];
   if(held)preview.textContent+='   •   Holds '+held.name+(settings.noItems?' (suspended here)':'');
   if(moves.length&&!moves.some(id=>MOVES[id].damaging))preview.textContent+='   •   No damaging move';
   if(!settings.noItems&&held?.id==='chunky_vest'&&moves.some(id=>!MOVES[id].damaging))
     preview.textContent+='   •   Chunky Vest blocks Support moves';
   if(project?.id){
    const next=savedPreview(project,sp,settings,learnsets,evolutions);
    if(saved.firstChild?.open)next.open=true;
    saved.replaceChildren(next);
   }
   defaults.update();custom.update();options();summary();
  };
  const defaults=growthDrawer({title:local?'Growth in this area':'Growth across this game',parent:parent.petGrowth,draft:growth,refresh});
  const custom=growthDrawer({title:'Growth for '+sp.name,parent:parent.petGrowth,draft:growth,species:sp.id,refresh});
  top.append(node('h3',sp.name),node('small','New pet at level'),number(level,'Preview level',x=>{level=x;refresh()}),button('Restore species',()=>{
   delete evo[sp.id];delete tables[sp.id];
   if(growth.species){
    delete growth.species[sp.id];
    if(!Object.keys(growth.species).length)delete growth.species;
   }
   editing=-1;draw();
  }));
  main.append(defaults,top,preview,custom,saved);
  refresh();
  if(raw!=null&&(!Array.isArray(raw)||raw.length!==rows.length))
   main.append(node('p','Some imported moves cannot be displayed. Editing this list replaces unsupported or duplicate rows. Other species keep their original lists.'));
  if(evo[sp.id]!=null&&(typeof evo[sp.id]!=='object'||Array.isArray(evo[sp.id])))
   main.append(node('p','The imported evolution setting needs repair. Choose a new route to replace it.'));
  for(const path of sp.evolves||[]){
   const line=node('div'),target=species.find(s=>s.id===path.to);
   const val=evo[sp.id]?.[path.to];
   const inherited=parent.evolutions?.[sp.id]?.[path.to];
   const fallback=Number.isInteger(inherited)&&inherited>0&&inherited<=50?inherited:path.lv;
   const opts=[['default','Default · '+(inherited===false?'Never':'Lv '+fallback)],['off','Never'],...Array.from({length:50},(_,i)=>[String(i+1),'Level '+(i+1)])];
   const routeLabel='Evolve into '+(target?.name||path.to)+(path.branch?' · '+path.branch:'');
   const chooseRoute=select(opts,val===false?'off':String(val??'default'),v=>{
    if(!evo[sp.id]||typeof evo[sp.id]!=='object'||Array.isArray(evo[sp.id]))evo[sp.id]={};
    const route=evo[sp.id];
    if(v==='default')delete route[path.to];else route[path.to]=v==='off'?false:+v;
    if(!Object.keys(route).length)delete evo[sp.id];
    refresh();
   });
   chooseRoute.setAttribute('aria-label',routeLabel);
   line.append(node('span',routeLabel),chooseRoute);
   main.append(line);
  }
  const copy=node('details');copy.append(node('summary','Borrow another species’ move list'));
  const source=node('select');source.setAttribute('aria-label','Source species');
  for(const other of species)if(other!==sp)source.add(new Option(other.name,other.id));
  const use=button('Copy list',()=>{
   const list=rowsFor(source.value);
   rows.splice(0,rows.length,...list);commit();
  });
  copy.append(source,use,node('small','Replaces the displayed list. The original species stays unchanged. Cancel the editor to discard unsaved edits.'));
  main.append(copy);
  const box=node('div'),find=node('input'),choices=node('select'),desc=node('p');
  box.style.cssText='padding:12px;background:#dceaff;border-radius:14px';
  find.type='search';find.placeholder='Find move';find.value=filter;find.setAttribute('aria-label','Search moves');find.style.width='155px';
  choices.style.cssText='flex:1;min-width:150px';choices.setAttribute('aria-label','Choose move');
  const apply=button(editing<0?'Add move':'Replace',()=>{
   if(!chosen)return;
   if(rows.some((e,i)=>e.id===chosen.id&&i!==editing)){note.textContent='Already in the list. Edit its level below.';return}
   rows[editing<0?rows.length:editing]={lv,id:chosen.id};filter='';commit();
  },'selected');
  const describe=()=>{chosen=MOVES[choices.value];apply.disabled=!chosen;desc.textContent=chosen?[chosen.type,chosen.power?'Power '+chosen.power:'Status',chosen.pp+' PP',chosen.desc].filter(Boolean).join(' · '):'No matching moves'};
  find.oninput=()=>{
   filter=find.value;
   const results=all.filter(m=>(m.name+' '+m.type).toLowerCase().includes(filter.trim().toLowerCase()));
   choices.replaceChildren(...results.map(m=>new Option(m.name,m.id)));
   if(results.includes(chosen))choices.value=chosen.id;
   describe();
  };
  choices.onchange=describe;find.oninput();
  box.append(find,choices,number(lv,'Learn at level',n=>lv=n),apply,desc);
  if(editing>=0)box.append(button('Cancel replacement',()=>{editing=-1;draw()}));
  main.append(box,node('p','Custom species start with their latest four moves. Existing pets keep their moves and learn future ones. Explicit trainer moves take priority.'));
  rows.forEach((e,i)=>{
   const m=MOVES[e.id];if(!m)return;
   const line=node('div');line.style.cssText='padding:7px 10px;background:white;border-radius:12px';
   const label=node('span',m.name);label.style.cssText='flex:1;min-width:112px;overflow-wrap:anywhere';
   label.append(node('small',m.type+' · '+(m.power||'Status')+' · '+m.pp+' PP'));
   const up=button('↑',()=>{[rows[i-1],rows[i]]=[rows[i],rows[i-1]];commit()});
   up.disabled=rows[i-1]?.lv!==e.lv;up.title='Move earlier at this level';up.setAttribute('aria-label','Move '+m.name+' earlier');
   line.append(node('small','Lv'),number(e.lv,m.name+' level',n=>{e.lv=n;commit()}),label,up,button('Edit',()=>{editing=i;lv=e.lv;chosen=m;filter='';draw();main.querySelector('input[type=search]').focus()}),button('Remove',()=>{rows.splice(i,1);commit()},'remove'));
   main.append(line);
  });
 }
 options();draw();
}

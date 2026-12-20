// All changes stay in a local draft until Apply. The preview uses an
// isolated clock with no live signals, inventory, files or weather effects.
import {node,button,select,studio} from './AreaStudio.js';
import {currentGame,editingLevel} from './game/GameBoard.js';
import {calendarInfo,civilDay,scheduleIssues} from '../systems/calendar.js';
import {createClock,phaseOf} from '../systems/clock.js';
import {WEATHER_KINDS} from '../systems/weather.js';
import {encounterLimit,encounterSky,previewFor,scheduleRows,speciesLookup} from '../kits/battle/world/encounters.js';
import {SPECIES_LIST} from '../kits/battle/data/species.js';
import {growthFor} from '../kits/battle/engine/growth.js';

const engine={SPECIES_LIST},catalogue={engine,speciesFor:speciesLookup(engine)};
const actions=[['add','Add pets'],['multiply','Multiply weights'],['remove','Remove pets'],['replace','Replace table'],['close','Close habitat']];
const title=s=>s.charAt(0).toUpperCase()+s.slice(1);
const options=values=>values.map(s=>typeof s==='object'?[s.value,s.label]:[s,title(s)]);
const note=s=>node('small',s);
const field=(name,control,aria=name)=>{
  const label=node('label');
  control.setAttribute('aria-label',aria);
  label.append(node('span',name),control);
  return label;
};
function input(value,set,placeholder='',type='text'){
  const e=Object.assign(node('input'),{type,value,placeholder});
  e.oninput=()=>set(e.value);
  return e;
}
const style=`
  .tbAreas.tbEncounter{width:min(1040px,96vw);height:min(780px,94vh);max-height:94vh;overflow:hidden}
  .tbAreas.tbEncounter[open]{display:flex;flex-direction:column}
  .tbEncounter :focus-visible{outline:3px solid #1c56ba;outline-offset:2px}
  .tbEncounter header,.tbEncounter footer{padding:10px 16px;flex:none}
  .tbEncounter h2{font-size:20px;line-height:1.2}
  .tbEncounter nav{display:none}
  .tbEncounter>section{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(290px,1fr);align-items:stretch;overflow:hidden;min-height:0;flex:1;padding:0 8px;gap:8px}
  .tbEncounter main,.tbEncounter aside{overflow:auto;padding:12px 8px 20px;min-width:0;overscroll-behavior:contain;scroll-padding-block:10px}
  .tbEncounter aside{background:#e2edff;padding-inline:12px}
  .tbEncounter article{background:white;border-radius:15px;padding:12px;margin-bottom:10px;overflow-wrap:anywhere}
  .tbEncounter article h3,.tbEncounter aside h3{font-size:16px;margin:0 0 6px}
  .tbEncounter small,.tbEncounter p{color:#3b5274;overflow-wrap:anywhere}
  .tbEncounter input,.tbEncounter select{flex:1;padding:7px 9px;border-color:#a7bddc;min-width:0;width:100%}
  .tbEncounter label{background:transparent;grid-template-columns:94px minmax(0,1fr);gap:8px;padding:4px 0;font-size:14px}
  .tbEncounter button{font-size:14px;padding:7px 10px}
  .tbEncounter button:disabled{color:#586883;background:#e5ebf3;cursor:default}
  .tbEncounter .eg-title{justify-content:space-between;margin-bottom:4px}
  .tbEncounter .eg-title button{font-size:13px;padding:5px 8px}
  .tbEncounter .eg-title h3{margin:0}
  .tbEncounter .eg-table input{flex:1 1 120px}
  .tbEncounter .eg-filters label{display:flex;gap:7px;cursor:pointer;overflow-wrap:anywhere}
  .tbEncounter .eg-filters input{flex:none;height:18px;width:18px}
  .tbEncounter .eg-odds{display:grid;margin:10px 0;gap:7px}
  .tbEncounter .eg-odds>article{margin:0;padding:8px 11px}
  .tbEncounter .eg-odds>article>div{justify-content:space-between}
  .tbEncounter .eg-odds progress{width:100%;height:10px;accent-color:#257657}
  .tbEncounter .eg-result b{color:#17416b}
  .tbEncounter .eg-warning{padding:8px 10px;border-radius:10px;color:#74390d;background:#ffedcc;margin-top:5px}
  .tbEncounter .eg-open{background:#ecf8ed;color:#18644b;padding:6px 9px;border-radius:10px}
  .tbEncounter .eg-open[hidden]{display:none}
  .tbEncounter .eg-options{margin:8px 0}
  .tbEncounter .eg-view{display:grid;gap:6px;margin-top:14px}
  .tbEncounter .eg-title button.remove{color:#962737}
  .tbEncounter .eg-screen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  @media(max-width:780px){
    .tbEncounter nav{display:flex;padding:8px 14px 6px}
    .tbEncounter>section{grid-template-columns:minmax(0,1fr)}
    .tbEncounter.preview main,.tbEncounter:not(.preview) aside{display:none}
    .tbEncounter .eg-table input{flex-basis:100px}
    .tbEncounter header,.tbEncounter footer{padding:7px 12px}
    .tbEncounter h2{font-size:17px}
    .tbEncounter footer small{max-width:55%}
  }
`;

function asLine(row){
  if(!row.changed)return row.line;
  const priority=row.priority!==''&&row.priority!=null?' '+row.priority:'';
  const text=row.when.trim()+' > '+row.mode+priority;
  const pets=row.pets.trim();
  // Preserve an imported comment or ignored visitor list on a closed row.
  return text+(pets||row.extra?.length?' > '+pets:'')+(row.extra?.length?' > '+row.extra.join(' > '):'');
}

export function editEncounters(ed,ui,part) {
  if(!ed.selection.has(part.id)||ed.selection.size!==1||document.querySelector('.tbEncounter[open]'))return;
  const level=ed.store.getLevel(),settings=level.settings||{};
  const project=currentGame();
  const game=project?.levels?.[editingLevel()]?project.options:level.ext?.gamePreview;
  const spec=ed.def(part.type).props;
  const keys=['pets','levels','type','during','change','visitors','schedule','encounterOrder'];
  const original=Object.fromEntries(keys.map(k=>[k,part.props?.[k]??spec[k]?.default??(k==='encounterOrder'?'priority':'')]));
  const clock=createClock({settings});
  let ambient=settings.weather?.kind||'clear';
  for(const {type,props:p} of level.parts||[]){
    if(type!=='sky_controller')continue;
    if(p?.clock!==false)clock.configure({start:p?.start??8,speed:p?.speed??1});
    if(WEATHER_KINDS.includes(p?.weather))ambient=p.weather;
  }
  const dry={hours:clock.hours,phase:clock.phase,calendar:clock.calendar};
  clock.dispose();
  const cfg=settings.calendar||{};
  const startTime=[Math.floor(dry.hours),Math.floor((dry.hours%1)*60)].map(n=>String(n).padStart(2,'0')).join(':');
  const selected=new Set();
  let draft,rows,changed,explicitOrder,tryHour=false;
  const {main,nav,note:notice}=studio('Encounter Grass · When',save);
  const dialog=main.closest('dialog');dialog.classList.add('tbEncounter');
  const css=node('style',style),editor=node('main'),preview=node('aside');
  editor.setAttribute('aria-label','Wild encounter settings');
  preview.setAttribute('aria-label','Encounter preview');
  main.append(editor,preview);dialog.append(css);
  const edit=button('Edit changes',()=>page(false)),view=button('Preview odds',()=>page(true));
  nav.append(edit,view);
  function page(show){
    dialog.classList.toggle('preview',show);
    for(const [b,on] of [[edit,!show],[view,show]]){
      b.setAttribute('aria-pressed',String(on));b.classList.toggle('selected',on);
    }
  }
  page(false);
  const ideas=node('datalist');ideas.id='eg-when';
  for(const token of ['always','dawn','day','dusk','night',...WEATHER_KINDS,'spring','summer','autumn','winter','weekend',
    'weekday','first fri','18:00-06:00','12-20..01-06','signal:gate','!signal:gate','flag:bridge','rain | storm']){
    ideas.append(new Option(token,token));
  }
  const head=node('h3','Try an encounter');
  const date=input(dry.calendar?.date||'',render,'','date');
  date.disabled=!dry.calendar;
  const hour=input(startTime,()=>{tryHour=true;render()},'','time');
  const weather=select(options(WEATHER_KINDS),ambient,render);
  const filters=node('div',null,'eg-filters'),result=node('div',null,'eg-view eg-result');
  const summary=node('p');summary.setAttribute('role','status');
  const start=button('Use starting conditions',()=>{
    selected.clear();date.value=dry.calendar?.date||'';hour.value=startTime;tryHour=false;
    weather.value=ambient;filters.replaceChildren();render();
  });
  preview.append(head,note('Preview only. Choose the weather at this patch, including any zone or switch. No saved values change.'));
  if(dry.calendar)preview.append(field('Date',date,'Preview date'));
  preview.append(field('Time',hour,'Preview time'),field('Weather',weather,'Preview weather'),filters,start,result);
  function source(){
    return {...draft,schedule:changed?rows.map(asLine).join('; '):draft.schedule};
  }
  function flagToggles(inputs){
    const keys=inputs.map(({kind,key})=>kind+':'+key);
    if(keys.length===filters.childElementCount&&keys.every((s,i)=>filters.children[i].dataset.key===s))return;
    filters.replaceChildren();
    for(const key of keys){
      const box=node('input');box.type='checkbox';box.checked=selected.has(key);
      box.setAttribute('aria-label','Preview '+key);
      box.onchange=()=>{if(box.checked)selected.add(key);else selected.delete(key);render()};
      const label=node('label');label.dataset.key=key;label.append(box,node('span',key));
      filters.append(label);
    }
  }
  function render(){
    const hours=tryHour&&hour.value?hour.value.split(':').reduce((h,m)=>+h+Number(m)/60):dry.hours;
    const phase=tryHour&&hour.value?phaseOf(hours):dry.phase;
    const day=civilDay(date.value),calendar=dry.calendar&&day!=null?calendarInfo(day,cfg,cfg.source==='computer'?'auto':cfg.season):dry.calendar;
    const props=source();
    const r=previewFor(catalogue,props,{phase,hours,calendar},weather.value,{
      getFlag:k=>selected.has('flag:'+k),getSignal:k=>selected.has('signal:'+k)
    });
    flagToggles(r.inputs);
    const where=[calendar&&title(calendar.weekday),calendar&&title(calendar.season),title(phase),title(weather.value)].filter(Boolean).join(' · ');
    result.replaceChildren(node('b',where));
    const sky=encounterSky(weather.value);
    if(sky)result.append(note('Starting battle field · '+title(sky)+' for three turns.'));
    const odds=node('div',null,'eg-odds');
    for(const {species,name,percent} of r.chances){
      const group=node('article'),labels=node('div');
      const n=percent<.05?'<0.1%':Number(percent.toFixed(1))+'%';
      labels.append(node('b',name),node('strong',n));
      const bar=node('progress');bar.max=100;bar.value=percent;bar.setAttribute('aria-label',name+' encounter chance');
      const cap=growthFor(game?.petGrowth,level.ext?.battle?.rules,species).levelCap;
      const ranges=r.table.filter(e=>e.species===species).map(e=>{
        const lo=Math.min(cap,e.lvMin),hi=Math.min(cap,e.lvMax);
        return lo===hi?String(lo):lo+'–'+hi;
      });
      group.append(labels,bar,note('Level '+[...new Set(ranges)].join(' or ')));
      odds.append(group);
    }
    summary.textContent=r.closed?'Habitat closed. No encounters.':r.odds.join(' · ')||'No encounters';
    summary.className=r.odds.length?'eg-screen':'eg-warning';
    result.append(summary,odds);
    const active=new Set();
    for(const e of r.effects){
      active.add(e.index);
      const name=actions.find(([key])=>key===e.mode)?.[1];
      result.append(note((e.index?'Row '+e.index:'First change')+' · '+name+' · '+e.when));
    }
    for(const e of r.skipped)result.append(note((e.index?'Row '+e.index:'First change')+' · '+e.when+' · '+e.reason));
    for(const label of editor.querySelectorAll('[data-change]'))label.hidden=!active.has(Number(label.dataset.change));
    const warnings=[...r.warnings];
    if(r.usesCalendar&&!calendar)warnings.push('Enable Calendar in Level Settings to use dates and seasons.');
    const lines=[props.during,...rows.map(r=>r.when)];
    for(const expression of lines)warnings.push(...scheduleIssues(expression,level));
    for(const msg of new Set(warnings))result.append(node('p',msg,'eg-warning'));
    notice.textContent=(r.closed?'Closed':r.chances.length+' possible pets')+(warnings.length?' · Check preview warnings':'')+' · This patch only';
  }
  function save(){
    if(ed.selection.size!==1||!ed.selection.has(part.id))throw Error('Select this patch again to make changes.');
    for(const row of rows){
      if(!row.changed)continue;
      if(!row.when.trim()||row.mode!=='close'&&!row.pets.trim())throw Error('Add the missing condition or pets before applying.');
      if(/[;>\n]/.test(row.when+row.pets))throw Error('Use one change per row. Separate pets with commas.');
      if(row.priority&&!/^-?\d+$/.test(row.priority))throw Error('A replacement priority must be a whole number.');
    }
    const patch=Object.fromEntries(Object.entries(source()).filter(([k,v])=>original[k]!==v));
    if(!Object.keys(patch).length)return;
    ed.beginEdit();ed.liveEdit(()=>({props:patch}));ed.commitEdit('Edit wild encounters');
    ui.panelBusy=false;ui.schedulePanel(true);
    for(const key of Object.keys(patch))ed.events?.emit?.('prop',{key,ids:[part.id]});
  }
  function choosePets(value,change,aria,mode){
    const box=node('div',null,'eg-table');
    const text=input(value,change,mode==='multiply'?'Heximp 3':'Tumblet 3, Heximp 1');
    text.setAttribute('aria-label',aria);
    const add=button('Pick a pet…',async()=>{
      const {petShelf}=await import('./PetShelf.js');
      if(!dialog.open)return;
      petShelf('',name=>{
        if(!dialog.open||!text.isConnected)return;
        text.value=(text.value.trim()?text.value.trim()+', ':'')+name+(mode==='multiply'?' 2':mode==='remove'?'':' 10');
        change(text.value);text.focus();
      });
    });
    box.append(text,add);return box;
  }
  function change(row,slot,value){
    row[slot]=value;row.changed=true;changed=true;render();
  }
  function renderRows(focusIndex){
    const saved=editor.scrollTop;
    const previous=editor.contains(document.activeElement)&&document.activeElement.getAttribute('aria-label');
    editor.replaceChildren(ideas);
    const base=node('article');
    base.append(node('h3','Wild pets'),choosePets(draft.pets,v=>{draft.pets=v;render()},'Base wild pets','add'),
      note('Use a name, a relative weight and an optional level range. Example “Tumblet 3 4-6, Heximp 1”.'),
      field('Levels',input(draft.levels,v=>{draft.levels=v;render()},'3-6'),'Default encounter levels'));
    const types=options(spec.type.options);
    base.append(field('If blank',select(types,draft.type,v=>{draft.type=v;render()}),'Type for an empty list'));
    const order=select([['priority','Highest replacement first'],['listed','Top to bottom']],draft.encounterOrder,v=>{
      explicitOrder=true;draft.encounterOrder=v;renderRows();
    });
    base.append(field('Apply rows',order,'Encounter order'),note(draft.encounterOrder==='listed'?
      'Apply each matching row in order. Replace starts over. Close stops here.':
      'Use the highest matching replacement, then the other changes in order. A matching Close always wins.'));
    editor.append(base);
    const guide=node('article');
    guide.append(node('h3','Conditions'),note('Use spaces for all, | for alternatives and ! to exclude. Try dusk rain, !winter or rain | storm. A held signal:gate reads a switch. A flag:bridge reads story progress.'));
    editor.append(guide);
    function rowCard(row,index,first=false){
      const num=first?0:index+1;
      const article=node('article'),bar=node('div',null,'eg-title');
      const label=first?'First change':'Row '+num;
      const used=node('small','Active','eg-open');used.dataset.change=String(num);
      bar.append(node('h3',label),used);
      if(!first){
        const up=button('↑',()=>move(index,-1)),down=button('↓',()=>move(index,1));
        up.disabled=!index;down.disabled=index===rows.length-1;
        up.setAttribute('aria-label','Move row '+num+' up');down.setAttribute('aria-label','Move row '+num+' down');
        const del=button('Remove',()=>{rows.splice(index,1);changed=true;renderRows(Math.min(index,rows.length-1))},'remove');
        del.setAttribute('aria-label','Remove row '+num);
        bar.append(up,down,del);
      }
      article.append(bar);
      const edit=(key,value,redraw=false)=>{
        if(first){
          draft[({when:'during',mode:'change',pets:'visitors'})[key]]=value;
        }else change(row,key,value);
        if(redraw)renderRows();else if(first)render();
      };
      const condition=first?select(options(spec.during.options),row.when,v=>edit('when',v,true)):
        input(row.when,v=>edit('when',v),'dusk');
      if(!first)condition.setAttribute('list',ideas.id);
      article.append(field('When',condition,label+' condition'));
      const modes=actions.some(([k])=>k===row.mode)?actions:[...actions,[row.mode,'Unknown · '+row.mode]];
      const mode=select(modes,row.mode,v=>edit('mode',v,true));
      article.append(field('Change',mode,label+' change'));
      if(!first&&row.mode==='replace'&&draft.encounterOrder==='priority'){
        const rank=input(row.priority,v=>edit('priority',v),'0','number');rank.step=1;
        article.append(field('Priority',rank,label+' priority'));
      }
      if(row.mode!=='close')article.append(choosePets(row.pets,v=>edit('pets',v),label+' pets',row.mode));
      if(row.mode==='multiply')article.append(note('“Heximp 3” triples each matching weight.'));
      if(row.mode==='remove')article.append(note('Use species names. Remove also drops duplicate entries.'));
      if(row.mode==='close')article.append(note('No fights start while closed. Existing roamers rest until reopening.'));
      editor.append(article);
      if(!first&&index===focusIndex)focus=condition;
    }
    let focus=null;
    if(draft.during!=='off')rowCard({when:draft.during,mode:draft.change,pets:draft.visitors},-1,true);
    rows.slice(0,encounterLimit).forEach((r,i)=>rowCard(r,i));
    const controls=node('div',null,'eg-options');
    const add=button('Add change',()=>{
      if(!explicitOrder&&!rows.length&&draft.during==='off')draft.encounterOrder='listed';
      rows.push({when:'rain',mode:'add',pets:'',priority:'',changed:true});changed=true;renderRows(rows.length-1);
    },'selected');
    add.disabled=rows.length>=encounterLimit;
    controls.append(add,button('Reset draft',reset));
    if(!rows.length&&draft.during==='off')controls.append(button('Try rainy dusk',()=>{
      draft.pets='Tumblet 3, Heximp 1';draft.encounterOrder='listed';explicitOrder=true;
      rows=scheduleRows('dusk > multiply > Heximp 3; rain > add > Deckcrab 2');changed=true;
      hour.value='18:00';tryHour=true;weather.value='rain';renderRows(0);
    }));
    editor.append(controls);
    render();editor.scrollTop=saved;
    if(!focus&&previous)focus=Array.from(editor.querySelectorAll('[aria-label]')).find(e=>e.getAttribute('aria-label')===previous);
    if(!focus&&focusIndex===-1)focus=add;
    focus?.focus();
  }
  function move(i,d){
    [rows[i],rows[i+d]]=[rows[i+d],rows[i]];changed=true;renderRows(i+d);
  }
  function reset(){
    draft={...original};rows=scheduleRows(draft.schedule);
    explicitOrder=!!rows.length||draft.during!=='off';changed=false;
    renderRows();editor.scrollTop=0;
  }
  reset();
}

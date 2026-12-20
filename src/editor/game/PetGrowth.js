// Both species and defaults edit sparse values. A visible Reset removes the
// override, so a later change to the parent setting will take effect here.
import {node,button} from '../AreaStudio.js';
import {listSaves} from '../../game/GameSave.js';
import {GROWTH,growthFor,petCall,petItem,ITEMS,validCall,learnset,xpNeed,MOVES,evolutionPaths,SPECIES} from '../../kits/battle/engine/index.js';

export function growthDrawer({title,species,parent,draft,refresh}) {
  const drawer=node('details'), table=node('article');
  drawer.append(node('summary',title),table);
  table.style.cssText='display:grid;gap:6px;margin:6px 0';
  const record=make=>{
    if (!species) return draft;
    if (make) {
      if (!draft.species || typeof draft.species!=='object' || Array.isArray(draft.species)) draft.species={};
      if (!draft.species[species] || typeof draft.species[species]!=='object' || Array.isArray(draft.species[species])) draft.species[species]={};
    }
    return draft.species?.[species];
  };
  const remove=key=>{
    const row=record();
    if(!row)return;
    delete row[key];
    if(species&&!Object.keys(row).length)delete draft.species[species];
    if(draft.species&&!Object.keys(draft.species).length)delete draft.species;
  };
  const controls=[];
  for (const [key,rule] of Object.entries(GROWTH)) {
    if(species && rule.battle)continue;
    const legacy=key==='evolution'?'evolve':key==='benchRate'?'benchXp':'';
    const label=node('label'), title=node('span',rule.label), group=node('div');
    title.append(node('small',rule.hint));
    const el=node(rule.options?'select':'input');
    el.setAttribute('aria-label',(species?'Species ':'')+rule.label);
    const flag=typeof rule.base==='boolean';
    if(rule.options) for(const [id,name] of rule.options)el.add(new Option(name,id));
    else if(flag)el.type='checkbox';
    else Object.assign(el,{type:'number',min:rule.min,max:rule.max,step:rule.step});
    el.style.maxWidth=rule.options?'162px':'85px';
    const clear=button('Reset',()=>{
      remove(key);if(legacy)remove(legacy);
      refresh();el.focus({preventScroll:true});
    });
    clear.setAttribute('aria-label','Reset '+(species?'species ':'')+rule.label);
    el.onchange=()=>{
      let value=flag?el.checked:rule.options?el.value:el.valueAsNumber;
      if (!flag&&!rule.options){
        if (!Number.isFinite(value)){refresh();return}
        value=Math.max(rule.min,Math.min(rule.max,value));
        if(rule.step===1)value=Math.round(value);
      }
      const row=record(true);
      row[key]=value;if(legacy)delete row[legacy];
      refresh();
    };
    controls.push(resolved=>{
      const row=record();
      clear.disabled=!row || (!Object.hasOwn(row,key)&&!(legacy&&Object.hasOwn(row,legacy)));
      if(flag)el.checked=resolved[key];else el.value=resolved[key];
      el.title=clear.disabled?'Inherited setting':'Custom setting';
    });
    group.append(el,clear);label.append(title,group);table.append(label);
  }
  if(species){
    const gift=node('label'),text=node('span','Held item'),explain=node('small'),select=node('select');
    select.setAttribute('aria-label','Species held item');
    select.add(new Option('Inherit','inherit'));select.add(new Option('No item','none'));
    const groups=new Map();
    for(const item of Object.values(ITEMS).sort((a,b)=>a.group.localeCompare(b.group)||a.name.localeCompare(b.name))){
      if(!groups.has(item.group)){
        const group=node('optgroup');group.label=item.group;groups.set(item.group,group);select.append(group);
      }
      groups.get(item.group).append(new Option(item.name,item.id));
    }
    select.onchange=()=>{
      if(select.value==='inherit')remove('heldItem');
      else record(true).heldItem=select.value==='none'?false:select.value;
      refresh();
    };
    controls.push(settings=>{
      const id=record()?.heldItem;
      select.value=id===false?'none':typeof id==='string'&&Object.hasOwn(ITEMS,id)?id:'inherit';
      const item=ITEMS[petItem(parent,draft,species)];
      const lead=select.value==='inherit'?'Inherited · ':'';
      const effect=item?item.name+' · '+item.desc:'No item';
      explain.textContent=lead+effect+(item&&settings.noItems?' Suspended in battles here.':'')+
        ' Applies to new pets, including wild and trainer pets. Saved pets keep their equipment.';
    });
    text.append(explain);gift.append(text,select);table.append(gift);
    const row=node('article');
    const title=node('label'), mode=node('select'), notes=node('div');
    title.append(node('span','Four-note call'),mode);
    mode.setAttribute('aria-label','Species four-note call');
    mode.add(new Option('Inherit','inherit'));
    mode.add(new Option('Automatic','auto'));
    mode.add(new Option('Choose notes','custom'));
    const pitch=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][(n+36)%12]+(Math.floor(n/12)+4);
    const keys=[];
    for(let i=0;i<4;i++){
      const note=node('select');
      note.setAttribute('aria-label','Pet call note '+(i+1));
      for(const semitone of Array.from({length:85},(_,i)=>i-36))note.add(new Option(pitch(semitone),String(semitone)));
      note.onchange=()=>{
        const call=petCall(parent,draft,species);
        if(!call)return;
        call[i]=Number(note.value);record(true).call=call;refresh();
      };
      keys.push(note);notes.append(note);
    }
    mode.onchange=()=>{
      if(mode.value==='inherit')remove('call');
      else record(true).call=mode.value==='auto'?false:petCall(parent,draft,species) || [0,4,7,12];
      refresh();
    };
    const detail=node('small');
    controls.push(()=>{
      const override=record()?.call;
      mode.value=override===false?'auto':validCall(override)?'custom':'inherit';
      const call=petCall(parent,draft,species);
      keys.forEach((el,i)=>{el.value=String(call?.[i]??0);el.disabled=mode.value!=='custom'});
      notes.style.display=call?'flex':'none';
      detail.textContent=(call?call.map(pitch).join(' · '):'Automatic species call')+
        '. Applies to new pets. Existing calls travel with the pet. C4 is middle C.';
    });
    row.append(title,notes,detail);table.append(row);
  }
  drawer.update=()=>{
    const current=growthFor(parent,draft,species);
    controls.forEach(fn=>fn(current));
  };
  return drawer;
}

// Deliberate read-only action. Show the effect on party members without
// granting a move or creating a save. Area-specific parties are separate.
export function savedPreview(game,sp,settings,lessons,evolutions) {
  if(!game?.id)return null;
  const panel=node('details');
  const title=node('summary','Preview saved party members');
  panel.append(title);
  panel.ontoggle=()=>{
    if(!panel.open)return;
    panel.replaceChildren(title);
    const rows=learnset(sp.id,lessons);
    for (const [index,save] of listSaves(game.id,game.saveSlots || 0).entries()) {
      const parties=[save?.party,...Object.entries(save?.journeys||{}).filter(([k])=>k.startsWith('["pets",')).map(([,v])=>v?.party)];
      for(const [i,list] of parties.entries())for(const rec of Array.isArray(list)?list:[]){
        if(rec?.species!==sp.id)continue;
        const known=new Set((Array.isArray(rec.moves)?rec.moves:[]).map(m=>m?.id || m));
        const next=rows.find(m=>m.lv>rec.lvl && m.lv<=settings.levelCap && !known.has(m.id));
        const ready=settings.evolution==='off'?[]:evolutionPaths(rec,evolutions).filter(e=>e.ready);
        const text=[
          'File '+(index+1)+(i?' · local party '+i:''),
          (rec.nickname||sp.name)+' · level '+rec.lvl,
          ITEMS[rec.item]?.name?'Holds '+ITEMS[rec.item].name:'No held item',
          'Keeps '+(Array.isArray(rec.moves)?rec.moves:[]).map(m=>MOVES[m?.id||m]?.name||'?').join(', '),
          rec.lvl>=settings.levelCap?'At the cap here':'XP '+(rec.xp||0)+' / '+xpNeed(rec.lvl,settings.curve),
          next?'Next lesson at '+next.lv+' · '+MOVES[next.id].name:'No later lessons here',
          ...ready.map(e=>'Ready for '+SPECIES[e.to].name)
        ];
        panel.append(node('p',text.join('   ·   ')));
      }
    }
    panel.append(node('small',panel.children.length>1?'If this party visits under the displayed rules. Existing moves, HP and saved XP stay unchanged.':'No saved party member of this species on this browser.'));
  };
  return panel;
}

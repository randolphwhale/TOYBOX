// Decorate mode. MenuNav owns the modal and its close guard. The brief
// catalogue asks for only the visible thumbnails, even on a large save.
import { panelNav, hintHTML, actionKbd, menuKbd, step } from '../hud/menunav.js';
import { getBindings } from '../../input/Bindings.js';
import { makeThumbnail, peekThumbnail } from '../../gfx/thumbnails.js';
import { SET_NAME, furn } from '../../parts/kit_home.js';
import { HOME_UI_CSS } from './decorStyle.js';
export { HOME_UI_CSS };

const BLANK='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const hasDom=()=>typeof document!=='undefined'&&!!document.createElement&&!document.__qaStub;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title=x=>x?x[0].toUpperCase()+x.slice(1):'Any';
const button=(id,text,cls='',enabled=true)=>`<button type="button" class="${cls}" data-a="${id}" ${enabled?'':'disabled'}>${text}</button>`;
const grid=(cols,inner)=>`<div class="grid" style="--cols:${cols}">${inner}</div>`;
const wrap=(a,v,dir)=>a[step(a.indexOf(v),dir,a.length)];
const values=(list,key)=>[...new Set(list.map(f=>f[key]||'decor'))].sort();
const verbName={petcare:'Rest pet',daily:'Daily gift',decor:'Display only',grow:'Grow crops',store:'Storage',save:'Diary',desk:'Log',light:'Switch',music:'Music',forecast:'Forecast'};
const layerName={surface:'Tabletop',wall:'Wall',ceiling:'Ceiling',floor:'Floor',rug:'Rug'};
const dimension=(f,meta)=>f.size.map((x,i)=>+(x*(meta?.scale?.[i]||1)).toFixed(2)).join(' × ')+' m';
function itemText(row){
  const f=row?.f;
  if(!f)return esc(row?.name);
  const verb=f.verb||'decor';
  return [SET_NAME[f.set]||f.set,layerName[f.layer]||f.layer,dimension(f,row.rec?.[8]),f.use||verbName[verb]||title(verb),
    row.owned+' owned',row.price+' sparks'].map(esc).join(' · ');
}
export function ensureHomeCss(d=document){
  if(d.getElementById('hm-css'))return;
  const s=d.createElement('style');s.id='hm-css';s.textContent=HOME_UI_CSS+(globalThis.__hmExtraCss||'');d.head?.appendChild(s);
}

function bindings(){
  const B=getBindings(),used=new Set();
  for(const a of ['confirm','back','alt1','alt2','tabPrev','tabNext','pagePrev','pageNext','menuUp','menuDown','menuLeft','menuRight']){
    for(const c of B.codesFor(a,'menu')||[])used.add(c);
  }
  const allowed=a=>(B.codesFor(a,'foot')||[]).filter(c=>!used.has(c));
  const fineAct=allowed('tiptoe').length?'tiptoe':'crouch';
  return {fineAct,fineKeys:allowed(fineAct),browseKeys:allowed('decorate')};
}

export function createDecorUi(D,H){
  const ctx=H.ctx;
  const nav=panelNav({input:()=>ctx.input,id:'homeDecor',pointer:true,pause:false});
  const {fineAct,fineKeys,browseKeys}=bindings();
  const held=c=>nav.keys.isDown(c);
  const edge=a=>nav.pressed(a,'menu');
  const api={root:null,render(){},dispose(){nav.dispose();}};
  let browseWas=true;
  function read(dt){
    // Sample the extra action edges before update() drains quick taps.
    const dep=browseKeys.some(held),browse=dep&&!browseWas;browseWas=dep;
    const extra={browse,undo:edge('alt1'),store:edge('alt2'),pagePrev:edge('pagePrev'),pageNext:edge('pageNext'),fine:fineKeys.some(held)};
    const k=nav.update(dt);
    return nav.covered?{handled:true}:{...k,...extra};
  }
  api.keys=read;
  if(!hasDom()){nav.open({pointer:true,pause:false});return api;}
  const d=document;
  ensureHomeCss(d);
  const root=d.createElement('div');root.className='hm-dec';root.dataset.home='decorate';
  root.setAttribute('role','dialog');root.setAttribute('aria-label','Decorate');
  (d.getElementById('ui')||d.body).appendChild(root);
  api.root=root;nav.open({pointer:true,pause:false,el:root});
  const canvas=ctx.worldRef?.deps?.dom||d.querySelector('canvas');

  // A fixed-size grid avoids focus jumping when images arrive.
  let drawer='',index=0,filterIndex=0,lamp=false;
  const catalogue=D.catalogue();
  const fields=[
    ['set','Collection',values(catalogue,'set'),v=>SET_NAME[v]||title(v)],
    ['season','Season',['spring','summer','autumn','winter','everyday']],
    ['layer','Surface',['floor','surface','wall','ceiling','rug'],v=>layerName[v]],
    ['verb','Action',[...new Set([...values(catalogue,'verb'),...catalogue.map(f=>f.also).filter(Boolean)])].sort(),v=>verbName[v]||title(v)],
    ['footprint','Longest edge',['small','medium','large'],v=>({small:'Up to 65 cm',medium:'65 cm – 1.5 m',large:'Over 1.5 m'}[v])],
    ['height','Height',['fits','low','middle','tall'],v=>({fits:'Fits the room',low:'Up to 65 cm',middle:'65 cm – 1.4 m',tall:'Over 1.4 m'}[v])],
    ['price','Sparks',[250,500,750,1000,1500,2000,2500,3000],v=>'Up to '+v],
    ['quantity','In this room or stored',['missing',1,2,3,5,10],v=>v==='missing'?'None yet':v+' or more'],
  ];
  const activeFilters=()=>Object.values(D.filters).filter(Boolean).length;
  const kitTabs=()=>D.freeMode()?[['storage','Catalogue'],['room','Storage']]:[['storage','Storage'],['catalogue','Catalogue']];
  const tabs=()=>kitTabs().concat([['finishes','Finishes'],['arrange','Layouts'],['tools','Tools']]);
  const isGrid=()=>drawer==='finishes'||kitTabs().some(([id])=>id===drawer);
  const cols=()=>innerWidth<=540?3:innerWidth<=825?4:5;
  const rows=()=>innerHeight<=480?1:2;
  const section=()=>cols()*rows();
  const options=()=>[
    ['view','Turn camera','Quarter turn',()=>{D.turnView();closeDrawer();}],
    ['link','Link floor pieces',D.marked.size+' linked',()=>{D.mark();closeDrawer();},!D.hand],
    ['group','Lift with contents',D.groupMove?'Together':'Separately',()=>{D.groupMove=!D.groupMove;}],
    ['colour','Change finish',D.colourName(D.hand)||'Next colour',()=>{D.recolour();closeDrawer();},!!D.hand?.f],
    ['slot','Shelf position',typeof D.slot==='number'?'Slot '+(D.slot+1):title(D.slot),dir=>{D.slot=wrap(['auto',0,1,2,'free'],D.slot,dir);}],
    ['wall','Paper this face',title(D.finishSide),dir=>{D.finishSide=wrap(['all','back','right','front','left'],D.finishSide,dir);},D.zone.kind==='room'],
    ['clearW','Restore wall finish',title(D.finishSide),()=>D.clearFinish('wall'),D.zone.kind==='room'],
    ['clearF','Restore floor','Original',()=>D.clearFinish('floor')],
    ['undo','Undo',D.undo.length+' steps',D.doUndo,!!D.undo.length],
    ['redo','Redo',D.redo.length+' steps',D.doRedo,!!D.redo.length],
  ];
  const layoutHelp={bakery:'Service counter & kitchen',workshop:'Storage & desk',lounge:'Seats & music',starter:'Outdoor campsite',cosy:'Village garden'};
  const layoutRows=()=>D.layouts.map(id=>[id,title(id),layoutHelp[id]||'Try in room',()=>{if(D.previewLayout(id))closeDrawer();}]);
  const commands=()=>drawer==='tools'?options():layoutRows();
  function run(i,dir=1){
    const row=commands()[i];
    if(!row||row[4]===false)return;
    row[3](dir);api.render();
  }
  function closeDrawer(){
    drawer='';api.render();
  }
  function tab(id){
    if(D.order)return;
    drawer=id;index=0;
    if(isGrid()){
      if(D.tab!==drawer)D.setTab(drawer);
      else index=D.sel;
    }
    api.render();
  }
  function choose(i){
    if(!isGrid())return;
    D.pick(i);
    if(D.hand)closeDrawer();
  }
  function page(dir){
    const n=D.stripList().length;
    if(!n)return;
    index=step(Math.floor(index/section()),dir,Math.ceil(n/section()))*section();api.render();
  }
  function filter(i,dir){
    filterIndex=i;
    const [key,,values]=fields[i];
    D.setFilters({...D.filters,[key]:wrap(['',...values],D.filters[key]||'',dir)});
  }
  const backFilters=()=>{drawer=D.tab;index=0;api.render();};
  const roomOk=()=>D.hover||D.hand;
  const pickHere=()=>D.hand?D.place():D.hover?D.lift():tab(D.tab);
  const toggleFilters=()=>{drawer==='filters'?backFilters():tab('filters');};
  const act={
    browse:()=>tab(D.tab),close:closeDrawer,tools:()=>tab('tools'),filters:toggleFilters,
    clear:()=>{filterIndex=0;index=0;D.setFilters({});},light:()=>{lamp=!lamp;},
    prev:()=>page(-1),next:()=>page(1),cancel:D.cancelOrder,accept:D.acceptOrder,
    undo:D.doUndo,redo:D.doRedo,turn:()=>D.rotate(1),left:()=>D.rotate(-1),
    view:()=>D.turnView(1),empty:D.clearHand,lift:pickHere,store:D.store,done:D.close,
  };
  api.keys=dt=>{
    const k=read(dt);
    if(k.handled||D.order)return k;
    const handled={handled:true};
    if(d.activeElement?.matches('input[data-search]')){
      if(k.back)d.activeElement.blur();
      return handled;
    }
    if(!drawer){
      if((k.browse&&!k.any)||(k.confirm&&!roomOk())||(!browseKeys.length&&(k.pagePrev||k.pageNext))){
        tab(D.tab);return handled;
      }
      if(k.back&&D.hand){
        if(D.hand.src==='world')D.doUndo();else D.clearHand();
        return handled;
      }
      if(k.store&&D.hand&&D.hand.src!=='world'){D.clearHand();return handled;}
      return k;
    }
    if(k.back||k.browse){drawer==='filters'?backFilters():closeDrawer();return handled;}
    if(drawer==='filters'){
      if(k.confirm||k.undo)backFilters();
      else if(k.store)act.clear();
      else if(k.dy){filterIndex=step(filterIndex,k.dy,fields.length,k.ry);api.render();}
      else if(k.dx)filter(filterIndex,k.dx);
      return handled;
    }
    if(k.tabPrev||k.tabNext){tab(wrap(tabs().map(t=>t[0]),drawer,k.tabNext?1:-1));return handled;}
    if(isGrid()){
      if(k.undo&&drawer!=='finishes')tab('filters');
      else if(k.store&&drawer!=='finishes'){act.light();api.render();}
      else if(k.pagePrev||k.pageNext)page(k.pageNext?1:-1);
      else if(k.confirm)choose(index);
      else if(k.dx||k.dy){
        const n=D.stripList().length;
        index=step(index,k.dx||k.dy*cols(),n,k.rx||k.ry);api.render();
      }
    }else if(k.confirm)run(index);
    else if(k.dx||k.dy){
      index=step(index,k.dx||k.dy*2,commands().length,k.rx||k.ry);api.render();
    }
    return handled;
  };

  const want=[];
  function image(f){
    const def=ctx.registry?.getDef?.(f.part);
    if(!def)return BLANK;
    const key=def.id+(lamp?'__lamplight':'');
    const ready=peekThumbnail(key);
    if(ready!==undefined)return ready||BLANK;
    want.push(lamp?{...def,id:key,thumbLamp:true,isTemplate:true,thumbnail:(kit,part)=>def.buildMesh({...part,type:def.id},kit)}:def);
    return BLANK;
  }
  const timer=setInterval(()=>{
    if(!want.length||!root.isConnected)return;
    const def=want.shift();
    const img=root.querySelector('img[data-t="'+CSS.escape(def.id)+'"]');
    if(!img)return;
    const url=makeThumbnail(def,null);if(url)img.src=url;
  },65);
  function heading(){
    const z=D.zone,plan=D.order?.kind==='layout'?D.order.records:null;
    const comfort=!plan&&D.comfort?.(z);
    return `<div class="hd"><b>${esc(z.key)}</b><span>${plan?'Preview · '+plan.length:z.data().items.length} / ${D.maxItems()} pieces</span>
      ${comfort?`<span title="${esc(comfort.hint)}">Comfort ${comfort.score} / ${comfort.max}</span>`:''}
      <span class="coin">✦ ${Math.round(H.sparks||0)}</span>
      ${drawer?`<span class="right msg" aria-live="polite">${esc(D.msg||'')}</span>`:''}</div>`;
  }
  function toolsBar(){
    const h=D.hand,f=h?.f||(!h&&D.hover&&furn(D.hover[0])),wall=h?.f?.layer==='wall';
    const detail=h?.fin?('Apply to '+(h.fin.kind==='wall'?D.finishSide+' walls':'the floor')):h?.f?
      (wall?'Centre at '+ +D.wallHeight.toFixed(2)+' m':D.yaw+'°')+' · '+D.colourName(h)+' · '+(h.records?.length>1?h.records.length+' linked':layerName[h.f.layer]||h.f.layer)
      :f?layerName[f.layer]||f.layer:D.marked.size?D.marked.size+' linked':'Choose a piece or point to the floor';
    const verb=D.finishLocked(h)?'Locked':h?(h.fin?'Apply':h.src==='buy'?'Try for ✦ '+D.price(h.f):'Place'):D.hover?'Lift':'Choose';
    const mode=h?.src==='world'?'Move':h?'In hand':D.hover?'Here':'Room';
    const hint=h?.src==='world'?'Cancel move':h?'Put down':'Done';
    return `<div class="sub"><strong>${mode} · ${esc(h?.fin?.name||f?.label||'Ready')}</strong><span>${esc(detail)}</span>
        <span class="right msg" aria-live="polite">${esc(D.msg||D.why||'')}</span></div>
      <div class="ft">
        ${button('browse',(browseKeys.length?actionKbd('decorate')+' ':'')+'Browse','main')}
        ${button('lift',menuKbd('confirm')+' '+verb,'warm',!D.finishLocked(h))}
        ${button('left',menuKbd('tabPrev')+(wall?' Lower':' ↶'),' ',!!h?.f)}
        ${button('turn',menuKbd('tabNext')+(wall?' Raise':' ↷'),' ',!!h?.f)}
        ${button(h&&h.src!=='world'?'empty':'store',menuKbd('alt2')+' '+(h&&h.src!=='world'?'Clear':'Store'),'',!!roomOk())}
        ${button('undo',menuKbd('alt1')+' Undo','',!!D.undo.length)}
        ${button('tools','Tools')}
        ${button('done','Done','right main')}
      </div>
      <div class="keys">${hintHTML([[['up','left','down','right'],'move'],['back',hint],[['pagePrev','pageNext'],'cycle pieces']])}
        ${fineKeys.length?`<span>Hold ${actionKbd(fineAct)} for fine control</span>`:''}
        <span class="right">${esc(D.slot==='auto'?'Automatic shelf slots':D.slot==='free'?'Free shelf placement':'Shelf slot '+(D.slot+1))}</span>
      </div>`;
  }
  function items(){
    const list=D.stripList(),fin=drawer==='finishes',n=list.length;
    index=Math.max(0,Math.min(index,n-1));
    const row=list[index],size=section(),p=Math.floor(index/size);
    const more=n>size;
    const body=list.slice(p*size,p*size+size).map((r,i)=>{
      const selected=i+p*size===index;
      const icon=r.fi?`<span class="sw" style="background:url(${H.data?.finishSwatch?.(r.fi.id)||''}) center/cover"></span>`:
        `<img data-t="${esc(r.f.part)+(lamp?'__lamplight':'')}" alt="" src="${image(r.f)}">`;
      const badge=r.source==='buy'?`<span class="n cost">✦ ${r.price}</span>`:
        Number.isFinite(r.n)?`<span class="n">×${r.n}</span>`:'';
      return `<button class="it ${selected?'sel':''} ${lamp&&!fin?'lamp':''}" data-i="${p*size+i}" aria-pressed="${selected}" title="${itemText(r)}">${icon}${badge}<span class="nm">${esc(r.name)}</span></button>`;
    }).join('');
    const reset=activeFilters();
    return `<div class="sub">
      <strong>${n} ${n===1?'match':'matches'}</strong>
      ${fin?'':button('filters',menuKbd('alt1')+' Filter'+(reset?' ('+reset+')':''),'warm')+button('light',menuKbd('alt2')+' '+(lamp?'Lamplight':'Daylight'))+(reset?button('clear','Clear all'):'')}
      <span class="right"></span>
      ${more?button('prev',menuKbd('pagePrev')+' ‹')+`<span>${p+1} / ${Math.ceil(n/size)}</span>`+button('next','› '+menuKbd('pageNext')):''}
    </div>
    ${n?grid(cols(),body):`<div class="empty">${fin?'Find papers and flooring at a finishes shop.':reset?'Try clearing a filter.':'Lift a room piece and store it here, or visit the furniture shop.'}</div>`}
    ${row?`<div class="info"><strong>${esc(row.name)}</strong> · ${fin?(row.fi.kind==='wall'?'Wallpaper · '+title(D.finishSide)+' walls':'Flooring'):itemText(row)}
      ${row.f?`<br>${esc(row.f.desc)}`:''}</div>`:''}`;
  }
  function filters(){
    const html=fields.map(([id,label,choices,format],i)=>{
      const value=D.filters[id];
      const name=value?(format?format(value):title(value)):'Any';
      return `<div class="field ${filterIndex===i?'sel':''}" data-field="${id}">
        <button data-filter="${i}" data-direction="-1" aria-label="Previous ${label}">‹</button>
        <span>${label}<strong>${esc(name)}</strong></span>
        <button data-filter="${i}" data-direction="1" aria-label="Next ${label}">›</button></div>`;
    }).join('');
    return `<div class="sub"><input type="search" data-search aria-label="Find furniture" value="${esc(D.filters.search)}" placeholder="Search by name, set or use" maxlength="64">
       ${button('clear',menuKbd('alt2')+' Clear')}${button('filters',menuKbd('confirm')+' Show '+D.stripList().length+' matches','main right')}</div>
       ${grid(2,html)}
       <div class="keys">${hintHTML([[['up','down'],'field'],[['left','right'],'change'],['back','see results']])}</div>`;
  }
  function commandsPanel(){
    const rows=commands();
    return `<div class="sub">${drawer==='tools'?'Set up your next move.':'Preview an arrangement before replacing any pieces.'}</div>`
      +grid(2,rows.map(([id,label,note,,enabled],i)=>`<button class="command ${i===index?'on':''}" data-command="${id}" data-row="${i}" ${enabled===false?'disabled':''}>${esc(label)}<span>${esc(note)}</span></button>`).join(''));
  }
  function panel(){
    if(drawer==='filters')return filters();
    return `<div class="tabs">${tabs().map(([id,name])=>`<button data-tab="${id}" class="${drawer===id?'on':''}">${name}</button>`).join('')}
      ${button('close',menuKbd('back')+' Room','right')}</div>
      ${isGrid()?items():commandsPanel()}
      <div class="keys">${hintHTML([[['up','down','left','right'],'move'],[['tabPrev','tabNext'],'tab'],['confirm',isGrid()?'pick':'choose'],['back','room']])}
      ${D.hand?.src==='world'?'<span>Choosing a new piece stores the one in hand.</span>':''}</div>`;
  }
  function order(){
    const o=D.order;
    return `<div class="text"><strong>${esc(o.title)}</strong> · ${esc(o.note)} <span class="msg" aria-live="polite">${esc(D.msg||'')}</span></div>
       <div class="ft">${button('cancel',menuKbd('back')+' Cancel')}
       ${button('view','Turn camera')}${button('accept',menuKbd('confirm')+' '+esc(o.action),'main right')}</div>`;
  }
  api.render=()=>{
    if(!root.isConnected||!D.zone)return;
    want.length=0;
    if(D.order)drawer='';
    const before=d.activeElement?.matches('input[data-search]')?d.activeElement.selectionStart:null;
    root.dataset.drawer=drawer;
    root.innerHTML=heading()+(D.order?order():drawer?panel():toolsBar());
    if(before!==null){const input=root.querySelector('[data-search]');input?.focus();input?.setSelectionRange(before,before);}
    const selected=root.querySelector('.sel,.command.on');
    if(selected&&root.scrollHeight>root.clientHeight)selected.scrollIntoView({block:'nearest'});
  };
  root.addEventListener('click',e=>{
    const t=e.target.closest('button');if(!t||t.disabled)return;
    if(t.dataset.tab)tab(t.dataset.tab);
    else if(t.dataset.i!=null)choose(+t.dataset.i);
    else if(t.dataset.filter!=null)filter(+t.dataset.filter,+t.dataset.direction);
    else if(t.dataset.row!=null){index=+t.dataset.row;run(index);}
    else if(t.dataset.a){act[t.dataset.a]?.();api.render();}
  });
  root.addEventListener('input',e=>{
    if(!e.target.matches('[data-search]'))return;
    D.setFilters({...D.filters,search:e.target.value});
  });
  root.addEventListener('keydown',e=>{
    if(e.target.matches('[data-search]')&&(e.key==='Enter'||e.key==='Escape')){
      e.preventDefault();e.target.blur();if(e.key==='Enter')backFilters();
    }
  });

  // Only the play canvas receives surface rays. Avoid changing selection
  // while opening the drawer or when the pointer crosses the workbench.
  const over=e=>!drawer&&!D.order&&!nav.covered&&e.target===canvas;
  function point(e){
    const r=canvas.getBoundingClientRect();
    D.pointer.x=2*(e.clientX-r.left)/r.width-1;D.pointer.y=1-2*(e.clientY-r.top)/r.height;D.pointer.has=true;
  }
  function move(e){
    // Chromium sends a synthetic move when a captured pointer unlocks.
    // Keep the keyboard cursor at the player until the mouse actually moves.
    if(!over(e)||d.pointerLockElement)return;
    if(!D.pointer.has&&!e.movementX&&!e.movementY)return;
    point(e);
  }
  function down(e){
    if(!over(e)||![0,2].includes(e.button))return;
    point(e);e.preventDefault();e.stopPropagation();D.click(e.button);
  }
  function wheel(e){
    if(!over(e))return;
    e.preventDefault();e.stopPropagation();D.rotate(e.deltaY>0?1:-1);
  }
  function context(e){if(e.target===canvas)e.preventDefault();}
  function leave(){D.pointer.has=false;}
  const events={pointermove:move,pointerdown:down,wheel,contextmenu:context,resize:()=>api.render()};
  for(const [type,fn] of Object.entries(events))globalThis.addEventListener(type,fn,{capture:true,passive:false});
  canvas?.addEventListener('pointerleave',leave);
  api.dispose=()=>{
    clearInterval(timer);want.length=0;nav.dispose();
    for(const [type,fn] of Object.entries(events))globalThis.removeEventListener(type,fn,true);
    canvas?.removeEventListener('pointerleave',leave);root.remove();
  };
  api.render();
  return api;
}

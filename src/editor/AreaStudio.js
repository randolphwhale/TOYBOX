import {pairPads,roomLinks,atlas,room,currentRoom,switchRoom,newRoom,memories,localMemories} from '../game/Areas.js';
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
function button(label,run,cls){const b=node('button',label,cls);b.type='button';b.onclick=run;return b}
function select(opts,value,set){
 const s=node('select');for(const [v,label]of opts)s.add(new Option(label,v));s.value=value;
 s.onchange=()=>set(s.value);return s;
}
function field(title,note,control){
 const l=node('label'),copy=node('span',title);
 if(note)copy.append(node('small',note));l.append(copy,control);return l;
}
export {node,button,select,field,studio};
function studio(title,save){
 const d=node('dialog',null,'tbAreas');
 d.setAttribute('aria-label',title);
 d.innerHTML=`<style>
 .tbAreas{width:min(710px,95vw);max-height:92vh;box-sizing:border-box;padding:0;border:0;background:#f1f6ff;color:#233459;border-radius:22px;font:700 15px/1.35 var(--font,sans-serif);box-shadow:0 14px 60px #12244566}
 .tbAreas::backdrop{background:#15234499}
 .tbAreas *{box-sizing:border-box}.tbAreas h2,.tbAreas h3,.tbAreas p{margin:0}
 .tbAreas header,.tbAreas footer,.tbAreas nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:14px 18px}
 .tbAreas header,.tbAreas footer{justify-content:space-between;background:#fff;position:sticky;z-index:1}
 .tbAreas header{top:0}.tbAreas footer{bottom:0}
 .tbAreas nav{padding-bottom:0}.tbAreas section{display:grid;gap:9px;padding:16px 18px}
 .tbAreas small,.tbAreas p{display:block;font-size:13px;font-weight:600;color:#576c8e}
 .tbAreas button,.tbAreas input,.tbAreas select{font:inherit;color:inherit;max-width:100%;min-width:0;border:1px solid #c6d7ee;background:white;border-radius:10px;padding:8px 10px}
 .tbAreas input[type=color]{padding:2px;width:100%;height:40px}
 .tbAreas button{cursor:pointer;white-space:normal;overflow-wrap:anywhere}
 .tbAreas button:hover{border-color:#4579ed}.tbAreas .selected{background:#315fca;color:white;border-color:#315fca}
 .tbAreas .remove{color:#ae3640}.tbAreas label{padding:10px 12px;display:grid;align-items:center;grid-template-columns:minmax(0,1fr) minmax(145px,36%);background:white;gap:10px;border-radius:13px}
 .tbAreas label span{overflow-wrap:anywhere}.tbAreas div{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
 .tbAreas h3{margin-top:6px}.tbAreas footer small{max-width:55%}
 @media(max-width:480px){.tbAreas label{grid-template-columns:1fr}.tbAreas footer small{max-width:100%}}
 </style><header></header><nav></nav><section></section><footer></footer>`;
 const head=d.querySelector('header'),main=d.querySelector('section'),foot=d.querySelector('footer'),nav=d.querySelector('nav');
 const note=node('small','Changes apply together when you save.');
 head.append(node('h2',title),button('Cancel',()=>d.close()));
 foot.append(note,button('Apply changes',async e=>{
   const b=e.currentTarget;b.disabled=true;
   try{await save();d.close()}catch(err){note.textContent=err.message;b.disabled=false}
 },'selected'));
 d.onkeydown=e=>e.stopPropagation();d.onclose=()=>d.remove();
 document.body.append(d);d.showModal();return {main,nav,note};
}
function memory(main,settings,scope,hasAreas){
 const local=scope==='area';
 const inherit=local?'Use level settings':scope==='level'?'Use game settings':'Original behaviour';
 const rows=[...memories,...localMemories];
 const draw=()=>{
  main.replaceChildren(node('p',scope==='game'?'Set defaults for every level in this game. Without a save slot these last for one session.':local?'These choices apply only when leaving and returning to this area.':'Overrides for this level. A game-wide choice must also be shared by the other levels you want to connect.'));
  if(hasAreas&&!local)main.append(node('p','With no override, areas share the player’s progress within this level. Switches, events, pickups and defeated enemies are remembered separately in each area.'));
  const presets=node('div');
  for(const [label,mode]of [['Use defaults',''],['Adventure','game'],['Separate levels','level'],['Fresh starts','reset']]){
   presets.append(button(label,()=>{for(const [k]of rows){
     if(!mode)delete settings[k];
     else if(k==='elapsed'&&mode==='game')settings[k]='level';
     else settings[k]=localMemories.some(([name])=>name===k)&&mode!=='reset'?'area':mode;
   }draw()}))
  }
  main.append(presets);
  for(const [k,title,note]of rows){
    const location=localMemories.some(([n])=>n===k);
    if(k==='health'||k==='signals')main.append(node('h3',location?'Changes to the world':'Player and story'));
    const opts=[['',inherit],...(!location?[['game','Share across game'],['level','Keep per level']]:[]),['area','Keep per area'],['reset','Reset on entry']];
    const s=select(opts,settings[k]||'',v=>{if(v)settings[k]=v;else delete settings[k]});
    s.dataset.memory=k;main.append(field(title,note,s));
  }
  main.append(node('p','Game completion, stars and explicitly persistent collectible IDs keep their campaign rules. Movement animations restart on arrival. Use named flags for story decisions.'));
 };draw();
}
export function editGameMemory(g,onSave){
 const config=structuredClone(g.options.memory||{});
 const {main}=studio('Travel & progress',()=>{if(Object.keys(config).length)g.options.memory=config;else delete g.options.memory;onSave()});
 memory(main,config,'game',false);
}
export function editAreas(ed){
 const l=ed.store.toJSON(),was=!!l.ext?.atlas,a=atlas(l);
 const {main,nav,note}=studio('Areas & travel',async()=>{
  if(!was&&a.rooms.length===1&&!room(l).inside&&!Object.keys(a.memory||{}).length&&!Object.keys(room(l).memory||{}).length&&room(l).label==='Main area')return;
  await ed.registry.ensureFor(l);ed.replaceLevel(l,'Areas & travel');ed.ui.showLevelSettings();
 });
 let tab=0;
 const draw=()=>{
  const r=room(l);
  nav.replaceChildren(...['Areas','Level memory','Area overrides'].map((label,i)=>button(label,()=>{tab=i;draw()},tab===i?'selected':'')));
  if(tab)return memory(main,tab===1?(a.memory||={}):(r.memory||={} ),tab===1?'level':'area',true);
  main.replaceChildren(node('p','Choose an area to edit, then apply. Play tests the open area. A game starts at the area marked Start. Each area has its own terrain, music, sky and rules.'));
  const list=node('div');
  for(const x of a.rooms)list.append(button((x.id===a.entry?'★ ':'')+x.label,()=>{if(!switchRoom(l,x.id,true)){note.textContent='Area unavailable';return}draw()},x===r?'selected':''));
  main.append(list);
  const line=node('div');
  for(const [label,inside]of [['+ Interior',true],['+ Outdoor area',false]])line.append(button(label,()=>{const id=newRoom(l,(inside?'Interior ':'Area ')+a.rooms.length,inside);switchRoom(l,id);draw()}));
  main.append(line);
  const name=node('input');name.maxLength=42;name.value=r.label;name.oninput=()=>{r.label=name.value.trim()||'Untitled';list.children[a.rooms.indexOf(r)].textContent=(r.id===a.entry?'★ ':'')+r.label};
  main.append(field('Area name','Renaming preserves links.',name),
   field('Game start','★ First area on level entry',select(a.rooms.map(x=>[x.id,x.label]),a.entry,v=>{a.entry=v;draw()})),
   field('Surroundings','Interior hides the sky and outdoor scenery.',select([['out','Outdoor sky'],['in','Interior']],r.inside?'in':'out',v=>{r.inside=v==='in';draw()})));
  if(r.inside){const colour=node('input');colour.type='color';colour.value=r.colour||'#181b32';colour.oninput=()=>r.colour=colour.value;main.append(field('Backdrop','Visible beyond the room.',colour))}
  main.append(node('h3','Connect areas'),node('p','Place a Travel Zone, Crossing Gate, Departure Pad, Signal Portal or door from Logic. Pick an area under Leads to. Add a named Entrance at the destination to arrive at a precise spot. Place a second gateway for the journey back.'));
  if(a.rooms.length>1){
   const other=a.rooms.filter(x=>x!==r).map(x=>[x.id,x.label]);
   const target=select(other,other[0][0],()=>{});
   main.append(field('Quick round trip','Add a visible Departure Pad and an Entrance near each Start. Check the ground and move the pieces as needed.',target));
   main.append(button('Add linked pads',()=>{
    const ok=pairPads(l,target.value);
    if(ok)draw();
    note.textContent=ok?'Added both pads and arrivals. Apply to keep them.':'Both areas need a Start.';
   }));
  }
  const map=roomLinks(l);
  for(const link of map.links)main.append(node('p',link.label));
  for(const warning of map.issues){const msg=node('p','⚠ '+warning);msg.style.color='#934408';main.append(msg)}
  if(r.id!=='main')main.append(button('Remove this area…',()=>{
   const linked=a.rooms.filter(x=>x!==r&&x.level?.parts?.some(p=>(p.type==='hub_portal'?p.props?.showcase:p.props?.target)?.split?.('#')[0]==='area:'+r.id));
   if(linked.length){note.textContent='Change incoming links in '+linked.map(x=>x.label).join(', ');return}
   if(!confirm('Remove '+r.label+' and its pieces?'))return;
   switchRoom(l,'main',true);a.rooms=a.rooms.filter(x=>x!==r);if(a.entry===r.id)a.entry='main';draw();
  },'remove'));
 };draw();
}

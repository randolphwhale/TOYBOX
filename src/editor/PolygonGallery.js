
import {node,button} from './AreaStudio.js';
import {designThumb} from './PolygonThumbnail.js';
import {examples} from './PolygonExamples.js';
import {readArtwork} from '../parts/polygonDecor.js';
import {exportDrawing,importDrawing,sameDesign} from './PolygonLibrary.js';

const row=(...elements)=>{const r=node('div',null,'ps-row');r.append(...elements);return r};
export function designGallery({panel,get,saved,groups,load,edit,notify}){
 const file=node('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
 file.onchange=async()=>{
  const f=file.files?.[0];file.value='';if(!f)return;
  try{
   const art=await importDrawing(f);
   if(panel.isConnected)load(art);
  }catch(err){notify(err.message)}
 };

 function download(){
  try{
   const art=get().art,data=exportDrawing(art);
   const a=node('a');a.download=art.name.trim().replace(/[\\/:*?"<>|]/g,'-')+'.toybox.json';
   a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }catch(err){notify(err.message)}
 }
 const list=node('div',null,'ps-list'),find=node('input'),paging=node('div',null,'ps-row');
 find.type='search';find.placeholder='Find by name';find.setAttribute('aria-label','Find a design');
 let source=saved.items.length?'Saved':'Examples',page=0;
 const categories=['Examples','In level','Saved'];
 const tabs=categories.map(title=>button(title,()=>{source=title;page=0;find.value='';show()}));
 find.oninput=()=>{page=0;show()};
 panel.append(row(button('Import design',()=>file.click()),button('Export design',download)),file,
  row(...tabs),find,list,paging,node('small','Copy starts a separate design. Link shares changes across this level on Apply. The saved shelf stays in this browser.'));
 if(saved.warning)panel.append(node('small',saved.warning,'ps-warning'));

 function show(){
  tabs.forEach((tab,i)=>{tab.classList.toggle('selected',source===categories[i]);tab.setAttribute('aria-pressed',String(source===categories[i]))});
  const query=find.value.toLowerCase().trim();
  const all=source==='Examples'?examples:source==='In level'?Array.from(groups.values(),g=>g.art):saved.items;
  const matches=query?all.filter(a=>typeof a.name==='string'&&a.name.toLowerCase().includes(query)):all;
  const pages=Math.ceil(matches.length/8);
  list.replaceChildren();paging.replaceChildren();paging.hidden=pages<2;
  if(!matches.length)list.append(node('small',query?'No matching designs.':'No designs here yet.'));
  for(const raw of matches.slice(page*8,page*8+8)){
   const {art,issue}=readArtwork(raw),{id,name}=art,group=groups.get(id);
   const card=node('div',null,'ps-card'),text=node('div'),actions=row();
   const removed=get().remove.has(id);
   const copy=button(source==='Examples'?'Load':'Copy',()=>load(art));
   copy.setAttribute('aria-label',(source==='Examples'?'Load ':'Copy ')+name);
   actions.append(copy);
   if(id&&!issue&&(!group||sameDesign(group.art,art))){
    const link=button('Link',()=>load(art,true));
    link.setAttribute('aria-label','Link '+name);actions.append(link);
   }
   if(source==='Saved'&&id){
    const canRemove=id!==get().art.id||get().scope==='copy';
    const trash=button(removed?'Keep':'×',()=>edit(d=>{
     if(removed)d.remove.delete(id);else d.remove.add(id);
    }),removed?'':'ps-remove remove');
    trash.disabled=!canRemove;
    trash.title=canRemove?'Remove from shelf on Apply. Level copies stay in place.':'The current design will be saved to this shelf.';
    trash.setAttribute('aria-label',(removed?'Keep ':'Remove ')+name+' on shelf');
    actions.append(trash);
   }
   const note=removed?'Removed on Apply':issue?'Needs repair':source==='In level'?group.count+' placed · '+group.areas.size+' '+(group.areas.size===1?'area':'areas'):
    source==='Saved'&&group&&!sameDesign(group.art,art)?'Level copy differs':art.layers.length+' '+(art.layers.length===1?'layer':'layers');
   text.append(node('strong',name),node('small',note),actions);
   card.append(designThumb(art,null,60),text);list.append(card);
  }
  if(pages>1){
   const prev=button('Previous',()=>{page--;show()}),next=button('Next',()=>{page++;show()});
   prev.disabled=!page;next.disabled=page===pages-1;
   paging.append(prev,node('small',page+1+' of '+pages),next);
  }
 }
 return show;
}


import {cleanArt,designId,readArtwork,LIMITS} from '../parts/polygonDecor.js';
import {currentRoom,rooms} from '../game/Areas.js';
import {Batch,PatchParts} from './History.js';

export const SHELF='toybox.polygon.v1';
const FORMAT='toybox-decor-1';
function checked(raw){
 if(!raw)throw Error('This file has no drawing.');
 const {art,issue}=readArtwork(raw);
 if(issue)throw Error(issue);
 return art;
}
export async function importDrawing(file){
 if(file.size>LIMITS.file)throw Error('Choose a drawing up to 512 KB.');
 let data;
 try{data=JSON.parse(await file.text())}catch{throw Error('Choose a readable Toybox design file.')}
 if(data?.format!==FORMAT)throw Error('Choose a Toybox design file.');
 return {...checked(data.art),id:''};
}
export function exportDrawing(raw){
 const art=checked(raw);
 return JSON.stringify({format:FORMAT,art});
}
function savedEntries(){
 const list=JSON.parse(localStorage.getItem(SHELF)??'[]');
 if(!Array.isArray(list))throw Error('Unreadable design shelf.');
 return list;
}
export function readShelf(){
 try{
  const entries=savedEntries(),items=[];
  for(const raw of entries){
   const {art,issue}=readArtwork(raw);
   if(!issue)items.push(art);
  }
  const count=entries.length-items.length;
  return {items,warning:count?'Skipped '+count+' damaged shelf '+(count===1?'entry.':'entries.'):''};
 }catch{return {items:[],warning:'Browser shelf unavailable. Level saves and design files still work.'}}
}
// Re-read on Apply so another tab's unrelated designs survive. Corrupt entries
// remain untouched, and an unreadable shelf is never overwritten.
export function saveShelf(art,remove){
 const entries=savedEntries().filter(raw=>{
  const id=designId(raw);
  if(!id||id!==art.id&&!remove.has(id))return true;
  return !!readArtwork(raw).issue;
 });
 localStorage.setItem(SHELF,JSON.stringify([art,...entries]));
}

function* areaLists(level){
 yield [currentRoom(level),level.parts];
 for(const room of rooms(level)){
  if(room?.id!==currentRoom(level)&&Array.isArray(room?.level?.parts))yield [room.id,room.level.parts];
 }
}
const isDrawing=p=>p?.type==='polygon_decor';
export function levelDrawings(level){
 const all=new Map();
 for(const [room,parts] of areaLists(level))for(const part of parts){
  if(!isDrawing(part))continue;
  const id=designId(part.props?.$art);
  if(!id)continue;
  if(!all.has(id))all.set(id,{id,art:part.props.$art,count:0,areas:new Set()});
  const group=all.get(id);group.count++;group.areas.add(room);
 }
 return all;
}
// A design can be adopted by a blank placement as well as edited in place.
// Scope is explicit. An independent load cannot re-use a file or shelf ID.
export function saveChoices(art,part,groups){
 const id=designId(art),group=groups.get(id);
 const n=1+(group?.count||0)-(group&&id===designId(part.props?.$art)?1:0);
 if(n>1)return [['copy','Independent copy'],['linked','Update all '+n+' in this level']];
 return id?[['single','Update design'],['copy','Save as a copy']]:[['copy','Save new design']];
}

// Only the changed artwork lives in history for inactive rooms. A full copy
// of the atlas per undo step would retain every other room and all its assets.
class StoredDesigns{
 constructor(entries,art){this.entries=structuredClone(entries);this.art=structuredClone(art)}
 do(store){this.apply(store,false)}
 undo(store){this.apply(store,true)}
 apply(store,undo){
  const a=store.level.ext.atlas;
  const changed=a.rooms.map(r=>{
   const edits=this.entries.get(r.id);
   if(!edits)return r;
   const parts=r.level.parts.slice();
   for(const [index,old] of edits){
    const p=parts[index];
    parts[index]={...p,props:{...p.props,$art:undo?old:structuredClone(this.art)}};
   }
   return {...r,level:{...r.level,parts}};
  });
  store.setExt({atlas:{...a,rooms:changed}});
 }
}
export function designEdit(level,part,draft,scope){
 const art=checked(draft),label='Design '+art.name;
 const linked=scope==='linked';
 if(!saveChoices(art,part,levelDrawings(level)).some(([mode])=>scope===mode))
  throw Error('The linked set changed. Reopen this design.');
 if(scope==='copy'||!art.id)art.id=crypto.randomUUID();
 const before=[],after=[],others=new Map();
 for(const [area,parts] of areaLists(level)){
  for(let i=0;i<parts.length;i++){
   const p=parts[i];
   if(!isDrawing(p))continue;
   const active=area===currentRoom(level);
   const selected=active&&p.id===part.id;
   if(!selected&&(!linked||designId(p.props?.$art)!==art.id))continue;
   if(active){
    before.push({id:p.id,patch:{props:p.props||{}}});
    after.push({id:p.id,patch:{props:{...p.props,$art:art}}});
   }else{
    if(!others.has(area))others.set(area,[]);
    others.get(area).push([i,p.props.$art]);
   }
  }
 }
 if(!before.some(item=>item.id===part.id))throw Error('Reopen this design from its placement.');
 const cmd=new PatchParts(before,after,label);
 return {art,command:others.size?new Batch([cmd,new StoredDesigns(others,art)],label):cmd};
}

// Keep artwork and recolouring when sampling a placed design. Hidden state,
// channel bindings, groups and behaviour belong to the source placement.
export function drawingBrush(part,independent=false){
 const props={};
 if(part.props?.$art!==undefined){
  props.$art=structuredClone(part.props.$art);
  if(independent&&props.$art&&typeof props.$art==='object')props.$art.id='';
 }
 const colors=part.props?.$look?.colors;
 if(colors)props.$look={colors:structuredClone(colors)};
 return {props,rot:part.rot??0,yaw:part.yaw??0,scale:part.scale,drawingSource:independent?null:part.id};
}
// Placement brushes may outlive an edit of their source. Reuse an updated
// drawing only when it still belongs to the sampled design.
export function currentDrawingProps(props,source){
 const live=source?.props?.$art;
 return live?.id&&live.id===props.$art?.id?{...props,$art:live}:{...props};
}
export function sameDesign(a,b){
 return designId(a)===designId(b)&&JSON.stringify(cleanArt(a))===JSON.stringify(cleanArt(b));
}

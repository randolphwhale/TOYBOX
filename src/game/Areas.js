// Only the open area occupies level.parts. Other areas are flat snapshots.
// Switching swaps the document in one undoable operation, without nesting atlases.
import {FURNITURE_VERSION} from '../systems/furniture.js';
export const currentRoom=l=>l?.ext?.atlas?.current||'main';
export const rooms=l=>Array.isArray(l?.ext?.atlas?.rooms)?l.ext.atlas.rooms:[];
export const room=(l,id=currentRoom(l))=>rooms(l).find(r=>r.id===id);
// who the player is here: 'lad' or 'lass'. An area that does not say follows the level's main area, so nobody changes on the way through a door
export function whoPlays(l){
 const says=parts=>parts?.find(p=>p?.type==='start')?.props?.who,main=room(l,'main')||rooms(l)[0];
 return says(l?.parts)||says(main?.level?.parts)||'lad';
}
export function atlas(l){
 l.ext ||= {};
 return l.ext.atlas ||= {current:'main',entry:'main',rooms:[{id:'main',label:'Main area'}]};
}
export function switchRoom(l,id,editing=false){
 const a=l.ext?.atlas,old=room(l),to=room(l,id);
 if(id===currentRoom(l))return l;
 if(!old||!to?.level||(!editing&&!to.level.parts?.length))return null;
 const ext={...l.ext};delete ext.atlas;
 old.level={parts:l.parts,settings:l.settings,ext};
 const next=to.level;delete to.level;
 a.current=id;
 l.parts=next.parts;l.settings=next.settings||{};l.ext={...next.ext,atlas:a};
 return l;
}
export function newRoom(l,label,inside=true){
 const a=atlas(l),id='room_'+crypto.randomUUID().slice(0,12);
 const piece=(type,n,y,s)=>({type,id:'p'+n,pos:[0,y,0],scale:s||[1,1,1],yaw:0,rot:0,props:{}});
 const parts=[piece('start',1,1.1),piece('block',2,0,[12,1,12])];
 a.rooms.push({id,label,inside,colour:'#181b32',level:{settings:{inherit:'level',furniture:FURNITURE_VERSION},ext:{player:{inherit:'level'}},parts}}); // every setting starts as the level's (forPlay.js)
 return id;
}
export function areaParts(l){
 const a=rooms(l);
 if(!a.length)return l.parts;
 return a.flatMap(r=>r.id===currentRoom(l)?l.parts:r.level?.parts||[]);
}
export const memories=[
 ['health','Health','Current and maximum hearts'],
 ['purse','Pocket items','Coins and keys'],
 ['elapsed','Level timer','Elapsed play time across visits'],
 ['gear','Equipment','Weapons, ammunition and selected slot'],
 ['deck','Magic','Deck, spell levels and mana'],
 ['pals','Companions','Travelling pals'],
 ['rpg','Levels and quests','XP, levels, stats, equipment and quest progress'],
 ['pets','Pets and battles','Party, storage and trainer records'],
 ['home','Home','Rooms, furniture, décor and bag'],
 ['flags','Story flags','Named flags and saved variables']
];
export const localMemories=[
 ['signals','Switches','On/off channels and counters'],
 ['rules','Events','One-shot rules and local variables'],
 ['loot','Pickups','Keep collected items gone'],
 ['foes','Enemies','Keep defeated enemies gone']
];
// These belong to the story, not to one level: adding an area must not cut a level off from them.
const wholeGame=new Set(['rpg','pets','home','flags']);
export function memoryPolicy(l,game){
 const policy={...(game||{}),...l.ext?.atlas?.memory};
 const a=room(l);
 if(a)for(const [k]of [...memories,...localMemories]){
  if(!policy[k])policy[k]=localMemories.some(([n])=>n===k)?'area':wholeGame.has(k)?'game':'level';
 }
 return {...policy,...a?.memory};
}
// Prime lazy chunks *before* entering play, even in rooms with no pedestal or RPG part.
export function bringSystems(l,save){
 if(!save||(!l.ext?.atlas&&!save._journey))return;
 const policy=memoryPolicy(l,save._journey?.policy),level=save._journey?.level||'test';
 function record(name){
   const mode=policy[name];
   if(!mode||mode==='game')return save.data;
   if(mode==='reset')return null;
   return save.data.journeys?.[JSON.stringify([name,level,...(mode==='area'?[currentRoom(l)]:[])])];
 }
 if(record('pets')?.party?.some(p=>p?.species)){
   l.ext||={};l.ext.battle={...l.ext.battle,travellingParty:true};
 }
 if(record('rpg')?.rpg?.lvl){
   l.ext||={};l.ext.rpg={...l.ext.rpg,travellingHero:true};
 }
}
export function roomLinks(l){
 const list=rooms(l),body=r=>r.id===currentRoom(l)?l:r.level,issues=[],links=[];
 if(!list.length)return {links,issues};
 const start=l.ext.atlas.entry;
 if(!room(l,start))issues.push('Choose an existing start area.');
 for(const r of list){
   const parts=body(r)?.parts||[];
   if(!parts.some(p=>p.type==='start'))issues.push(r.label+' needs Lad.');
   for(const p of parts){
     const t=p.type==='hub_portal'?p.props?.showcase:p.props?.target;
     if(p.type.startsWith('gateway_')&&!t)issues.push(r.label+' has an unlinked gateway.');
     if(typeof t!=='string'||!t.startsWith('area:'))continue;
     const [id,...suffix]=t.slice(5).split('#'),dest=room(l,id),name=(suffix.join('#')||p.props.entrance||'').trim();
     if(!dest){issues.push(r.label+' links to a missing area.');continue}
     const entrances=body(dest)?.parts?.filter(q=>name[0]==='@'?q.id===name.slice(1):q.type==='entry_point'&&q.props?.name?.trim()===name)||[];
     if(name[0]==='@'&&!entrances.length)issues.push(r.label+' leads to a door that is gone from '+dest.label+'.');
     else if(name&&entrances.length!==1)issues.push(dest.label+' needs exactly one Entrance named “'+name+'”.');
     else links.push({from:r.id,to:id,label:r.label+' → '+dest.label+(name&&name[0]!=='@'?' / '+name:'')});
   }
 }
 const reach=new Set([start]);for(let i=0;i<list.length;i++)for(const v of links)if(reach.has(v.from))reach.add(v.to);
 for(const r of list)if(!reach.has(r.id))issues.push('No gateway path from the start to '+r.label+'.');
 return {issues,links};
}

// Create both halves together. Named exits travel with the markers if moved.
export function pairPads(l,destination){
 const from=room(l),to=room(l,destination);
 if(!from||!to||from===to)return false;
 const ends=[l,to.level].map(level=>{
   const parts=level?.parts||[],start=parts.find(p=>p.type==='start');
   if(!start)return null;
   const unique=crypto.randomUUID(),name='Landing '+unique.slice(0,8);
   const [x,y,z]=start.pos;
   const side=parts.filter(p=>p.type==='gateway_stand').length;
   const dx=3.5*(side%2?-1:1),dz=3*Math.floor(side/2);
   const piece=(type,offset,props)=>({type,id:type+'_'+unique,pos:[x+offset,y,z+dz],scale:[1,1,1],props,yaw:0,rot:0});
   return {parts,name,arrival:piece('entry_point',dx*.32,{name}),pad:piece('gateway_stand',dx,{visible:true,delay:.75})};
 });
 if(ends.some(e=>!e))return false;
 ends.forEach((e,i)=>{
   e.pad.props.target='area:'+(i?from:to).id+'#'+ends[1-i].name;
   e.parts.push(e.arrival,e.pad);
 });
 return true;
}

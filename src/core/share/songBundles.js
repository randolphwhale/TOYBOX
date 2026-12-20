// A level always travels with its own full scores. In a project export, two
// identical, linked copies across levels or rooms need one body on the wire.
// The in-memory GameProject and raw localStorage format never contain aliases.
import {prepareProjectSong} from '../../audio/musicEngine.js';
import {ShareError} from './codec.js';
import {LIMITS} from './sanitize.js';

const isRecord=x=>x&&typeof x==='object'&&!Array.isArray(x);
const isScore=s=>s?.version===2&&Array.isArray(s.tracks);
const location=(id,room,key)=>JSON.stringify([id,room,key]);

export function musicWarnings(level,where=''){
  const warnings=[];
  const inspect=(ext,area)=>{
    if(!isRecord(ext?.songs))return;
    for(const [id,score] of Object.entries(ext.songs)){
      const label=where+area+'Song '+id.slice(0,50);
      try{
        const messages=prepareProjectSong(id,score).warnings;
        for(const message of messages)warnings.push(label+' · '+message);
      }catch(error){
        warnings.push(label+' kept but unavailable. '+error.message);
      }
    }
  };
  inspect(level?.ext,'');
  const rooms=level?.ext?.atlas?.rooms;
  if(Array.isArray(rooms))rooms.forEach((room,i)=>inspect(room?.level?.ext,'Room '+(i+1)+' · '));
  return warnings;
}

export function bundleMusic(env,canonical){
  if(env.kind!=='game'||!isRecord(env.data?.levels))return env;
  const seen=new Map(),levels={...env.data.levels};
  let bundled=false;
  const replace=(ext,id,room)=>{
    if(!isRecord(ext?.songs))return ext;
    let copy;
    for(const [key,score] of Object.entries(ext.songs)){
      if(!isScore(score))continue;
      const signature=canonical(score);
      const source=seen.get(signature);
      if(!source){seen.set(signature,[id,room,key]);continue}
      copy??={...ext.songs};
      copy[key]={$scoreFrom:source};
      bundled=true;
    }
    return copy?{...ext,songs:copy}:ext;
  };
  for(const [id,level] of Object.entries(levels)){
    if(!level?.min?.x)continue;
    const old=level.min.x;
    let ext=replace(old,id,-1);
    if(Array.isArray(old.atlas?.rooms)){
      const rooms=old.atlas.rooms.slice();
      for(const [i,room] of rooms.entries()){
        if(!room?.level?.ext)continue;
        const next=replace(room.level.ext,id,i);
        if(next!==room.level.ext){
          rooms[i]={...room,level:{...room.level,ext:next}};
          ext={...ext,atlas:{...old.atlas,rooms}};
        }
      }
    }
    if(ext!==old)levels[id]={...level,min:{...level.min,x:ext}};
  }
  return bundled?{...env,musicBundle:1,data:{...env.data,levels}}:env;
}

function countNodes(value){
  let n=1;
  if(value&&typeof value==='object')for(const key of Object.keys(value))n+=countNodes(value[key]);
  return n;
}
export function expandMusic(game,{maxBytes,usedNodes}){
  const sources=new Map(),refs=[];
  const add=(ext,id,room)=>{
    if(!isRecord(ext?.songs))return;
    for(const [key,score] of Object.entries(ext.songs)){
      if(isScore(score))sources.set(location(id,room,key),{score});
      else if(isRecord(score)&&Object.hasOwn(score,'$scoreFrom')){
        const path=score.$scoreFrom;
        if(!Array.isArray(path)||path.length!==3||typeof path[0]!=='string'||
          !Number.isInteger(path[1])||typeof path[2]!=='string'||Object.keys(score).length!==1)
          throw new ShareError('corrupt','A shared song reference is incomplete.');
        refs.push({songs:ext.songs,key,source:location(...path)});
      }
    }
  };
  for(const [id,level] of Object.entries(game.levels||{})){
    const ext=level?.min?.x;
    add(ext,id,-1);
    if(Array.isArray(ext?.atlas?.rooms)){
      for(const [i,room] of ext.atlas.rooms.entries())add(room?.level?.ext,id,i);
    }
  }
  // Check the complete expansion before cloning. An alias can point only to
  // a real score in a known song collection, never to a second alias.
  let bytes=0,nodes=usedNodes;
  for(const ref of refs){
    const source=sources.get(ref.source);
    if(!source)throw new ShareError('corrupt','A shared song has no source in this game.');
    source.bytes??=new TextEncoder().encode(JSON.stringify(source.score)).byteLength;
    source.nodes??=countNodes(source.score);
    bytes+=source.bytes;nodes+=source.nodes;
    if(bytes>maxBytes||nodes>LIMITS.nodes)throw new ShareError('tooBig','The expanded game soundtrack exceeds the import limit.');
  }
  for(const {songs,key,source} of refs)songs[key]=structuredClone(sources.get(source).score);
}

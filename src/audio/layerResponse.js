// level.ext.music may already carry a track, a tempo or third-party data.
// Only write the explicitly changed field, and only within our versioned block.
// The mix reads play state. It never changes timers, difficulty, health or points.
export const speedBands={
  walk:[1.5,8],
  run:[7.5,21.5],
  kart:[12,42]
};
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const finiteInt=(n,min,max,d)=>Number.isInteger(n)&&n>=min&&n<=max?n:d;
const responses={
  speed:x=>typeof x==='string'&&Object.hasOwn(speedBands,x)?x:'run',
  health:x=>['third','last','half','off'].includes(x)?x:'third',
  combo:x=>finiteInt(x,1,100,8),
  dialogue:x=>finiteInt(x,0,100,65),
  prerender:x=>x===true
};
export function layerResponse(music){
  const room=music?.room;
  const editable=(music===undefined||record(music))&&
    (room===undefined||record(room)&&room.version===1);
  const parsed={editable};
  for(const [key,read] of Object.entries(responses)){
    parsed[key]=read(editable?room?.[key]:undefined);
  }
  return parsed;
}
export function changeResponse(music,key,value){
  if(!Object.hasOwn(responses,key)||!layerResponse(music).editable)return music;
  return {...music,room:{...music?.room,version:1,[key]:responses[key](value)}};
}
export function lowHealth({health},game){
  if(health==='off'||!(game?.hearts>0))return 0;
  const cutoff=health==='last'?1:Math.max(1,game.maxHearts/(health==='half'?2:3));
  return game.hearts<=cutoff?1:0;
}

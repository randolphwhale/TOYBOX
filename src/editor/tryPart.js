import { FURNITURE_VERSION } from '../systems/furniture.js';
// A throwaway world. No editor store writes, imports or history entries.
export function trialFor(d,selection=null) {
  const id=d.id,parts=[],copy=selection?.type===id?selection:null;
  const scale=copy?.scale?.slice()||[1,1,1];
  const extent=Math.max(1,Math.abs(d.size?.[2]*scale[2])||1);
  const size=Math.min(120,Math.max(4,Math.ceil(extent/6)));
  const add=(type,x,z,props={},s=[1,1,1],y=1)=>parts.push({type,id:'trial'+parts.length,pos:[x,y,z],scale:s,props,rot:0,yaw:0});
  const props=structuredClone(copy?.props||{});
  for(const [k,v] of Object.entries(d.props||{}))if(!(k in props)&&v?.default!==undefined)props[k]=structuredClone(v.default);
  const ch=props.channel||'A';
  let help='';
  const ground=id==='ground_slab'||id==='terrain_block', floor=!ground, grid=id.startsWith('pz_');
  if(floor)add('terrain_block',0,0,{},[size,1,size],0);
  if(id!=='start')add('start',0,grid?-4:ground?0:-Math.min(size*3,extent/2+4));
  if(grid && id!=='pz_room'){add('pz_room',0,0);help='Includes a Puzzle Room for the grid.';}
  if(id==='teleporter'||id==='warp_tube'){add(id,7,5,{channel:ch});help='Includes a matching destination.';}
  if(id==='switch'){add('door',0,5,{channel:ch});help='Includes a Signal Door on the same channel.';}
  if(id==='door'||(d.linkGroup==='receiver'&&'channel' in props)){add('switch',-3,-2,{channel:ch});help='Includes a switch to the left.';}
  if(id==='bt_zone'||id==='bt_trainer'){add('bt_starter',-5,-6);help='Choose a starter on the left with {action}.';}
  if(id.startsWith('kt_')){add('kart_racer',0,-2);help='Includes a Racing Kart near the entrance.';}
  add(id,0,0,props,scale,ground?1-scale[1]:1);
  return {level:{version:1,name:'Try '+d.label,settings:{furniture:FURNITURE_VERSION},parts},help};
}

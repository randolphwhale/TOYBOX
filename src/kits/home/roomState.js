// Existing seven-field records and Build 39's eighth song field still read
// unchanged. New private rooms get local inventories. Existing name-keyed
// plans continue to use the common storage bag until explicitly separated.
import { isHouse } from '../../parts/homePlan.js';

export function attachRoomData(ctx,home,z,displayName){
  const part=z.ent.part,p=part.props||{},house=isHouse(part.type);
  const scope=ctx.gameInfo?.levelId||ctx.level?.name||'';
  const old='@house/'+scope+'/';
  const fresh=typeof p.$homeId==='string'&&p.$homeId;
  const shared=p.independent===false&&z.kind==='room';
  const legacy=(!fresh&&!house&&p.independent!==true);
  let key=z.key;
  if(shared){
    // Legacy off used the unique display name in the same area. Keep the
    // second copy if it already has a saved layout at its suffixed name.
    const custom=typeof p.shareName==='string'&&p.shareName.trim();
    key=custom||(!fresh&&Object.hasOwn(home.plots,z.key)?z.key:displayName);
  }else if(!legacy){
    key=old+(fresh?'id/'+fresh:part.id);
    if(!Object.hasOwn(home.plots,key)){
      if(fresh&&p.$homeLegacy&&Object.hasOwn(home.plots,old+p.$homeLegacy)){
        home.plots[key]=structuredClone(home.plots[old+p.$homeLegacy]);
      }else if(!fresh&&!house&&Object.hasOwn(home.plots,z.key)){
        home.plots[key]=structuredClone(home.plots[z.key]);
      }
    }
  }
  if(['__proto__','constructor','prototype'].includes(key))key='@label/'+key;
  z.storageKey=key;
  z.independent=!shared&&!legacy;
  z.privateStorage=z.independent&&z.kind==='room'&&!!fresh;
  z.data=()=>{
    const current=Object.hasOwn(home.plots,key)?home.plots[key]:null;
    if(current&&Array.isArray(current.items))return current;
    return home.plots[key]={items:[],wall:null,floor:null};
  };
}

export function decorBusy(ctx){
  const p=ctx.player;
  return !p||p.dead||p.mounted||!!p._holds?.size||ctx.paused||ctx.worldRef?.borrow?.host||ctx._npcHub?.panel;
}

// The inventory counts remain ordinary f: bag entries. Compact records beside
// them preserve authored settings and per-instance daily receipts. New private
// rooms use a separate shelf for objects lifted from that room.
import { furn } from '../../parts/kit_home.js';
import { makeRecord } from './layout.js';

export function prepareRecord(home,r){
  const meta=r[8]&&typeof r[8]==='object'?r[8]:{};
  if(!meta.uid){
    home.nextPiece=(Math.max(0,Math.trunc(+home.nextPiece)||0)+1);
    meta.uid='piece'+home.nextPiece;
  }
  if(r.length===7)r.push('');
  r[8]=meta;
  return meta;
}
export function recordFromEntity(home,f,e,z){
  const l=z.toLocal(e.pos),p=e.part.props||{},details={};
  for(const k of ['solidity','paletteWash','lit','lightMode','lightRange','lightChannel','lightOutput','rideTime','rideDone',
    'springMode','springPower','springOutput','homeOpen','homeOutput','pollinationRadius','recipe','speaker','speakerRange','keyboard','autoplay','$look',
    'cabinet','board','practicePercent','tapOffset','medals','target','targetSignal','tournament']){
    if(p[k]!=null)details[k]=structuredClone(p[k]);
  }
  const meta={};
  if(Object.keys(details).length)meta.props=details;
  if(e.scale.x!==1||e.scale.y!==1||e.scale.z!==1)meta.scale=e.scale.toArray();
  const r=makeRecord(f,l.x,e.pos.y-z.ent.pos.y,l.z,((e.yaw||0)-z.yaw)*180/Math.PI,
    {meta,variant:Math.max(0,Math.min(f.builder==='collection'?3:2,p.variant|0)),song:typeof p.song==='string'?p.song:''});
  prepareRecord(home,r);
  return r;
}
export const recordHand=r=>({f:furn(r[0]),id:'f:'+r[0],variant:r[6]|0,original:r[6]|0,song:r[7]||'',meta:r[8]});
const privateShelf=z=>z.privateStorage||z.ent.part.props?.furniture==='free';
export function makeStorage(H,D){
  const home=H.home;
  function global(){return home.keeps||=[];}
  function local(z){return z.data().storage||=[];}
  function store(z,r){
    prepareRecord(home,r);
    if(privateShelf(z)||D.freeMode())local(z).push(r);
    else{global().push(r);H.bag.add('f:'+r[0],1);}
  }
  function stock(z=D.zone){
    const list=[],kept=new Map();
    const add=(rec,source)=>{
      const f=furn(rec[0]);
      if(!f)return;
      list.push({id:'f:'+f.id,f,n:1,name:f.label,rec,source});
    };
    for(const r of z?.data()?.storage||[])add(r,'room');
    for(const r of home.keeps||[]){
      const id='f:'+r[0];
      if((kept.get(id)||0)>=H.bag.count(id))continue;
      kept.set(id,(kept.get(id)||0)+1);add(r,'bag');
    }
    for(const {id,n} of H.bag.list(k=>k.startsWith('f:'))){
      const f=furn(id.slice(2)),available=n-(kept.get(id)||0);
      if(f&&available>0)list.push({id,f,n:available,name:f.label,source:'bag'});
    }
    return list.sort((a,b)=>a.name.localeCompare(b.name));
  }
  function has(z,row){
    if(row.source==='free')return true;
    if(row.source==='room')return local(z).includes(row.rec);
    if(row.rec&&!global().includes(row.rec))return false;
    return H.bag.count(row.id)>0;
  }
  function use(z,row){
    if(!has(z,row))return false;
    if(row.rec){
      const a=row.source==='room'?local(z):global();
      a.splice(a.indexOf(row.rec),1);
    }
    return row.source!=='bag'||H.bag.take(row.id,1);
  }
  return {store,stock,has,use};
}

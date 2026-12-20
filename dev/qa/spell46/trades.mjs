// A successful swap moves both actors before the teleport listener is
// notified. A rejected one cannot move either or discard a prop's rest.
import {V,part,room,run,suite,tick,round,arr} from '../flight45/common.mjs';
import {getSpell} from '../../../src/systems/api.js';
import {bodyPoint} from '../../../src/play/actorFrame.js';
const cases=[],Y=new V(0,1,0);
const cards=['cb_trade','gloom_swap_places'];
const up=e=>e.gravityFrame?Y.clone().applyQuaternion(e.gravityFrame.q):Y;
function cast(w,p,id,t,local=true){
 const go=()=>getSpell(id).cast(p,w.ctx,{entity:t,dir:bodyPoint(w.ctx,t,0,new V()).sub(p.pos).normalize()},1);
 return local&&w.gravity?w.gravity.run(p,go,true):go();
}
const settings=id=>({killY:-100,startSpells:[id]});
for(const id of cards){
 for(const face of ['down','up','right'])for(const test of ['native','prop','hero blocked','foe blocked','heavy']){
  cases.push([id+' '+face+' '+test,()=>{
   const {parts,slab,at}=room(face),prop=['prop','hero blocked','heavy'].includes(test);
   parts[0].pos=at().toArray();parts[1].props.enemies=true;
   parts.push(part('other',prop?'base_crate':'tinker_dummy',at(0,0,5).toArray(),{localGravity:true}));
   if(test==='hero blocked')parts.push(slab('roof',0,1.1,5,3,.3,3));
   if(test==='foe blocked')parts.push(slab('roof',0,1.64,0,3,.3,3));
   return run(parts,(w,p,c)=>{
    tick(w,135);
    const t=w.byId.get('other'),a=p.pos.clone(),b=t.pos.clone();
    const native=test==='native',allowed=native||test==='prop';
    if(test==='heavy')t.heavy=true;
    const asleep=t.asleep;
    let count=0,eventGap=null;
    w.events.on('playerTeleported',()=>{
     count++;
     const v=bodyPoint(c,t,0,new V());
     if(w.gravity?.inFrame)v.applyQuaternion(w.gravity.inFrame.q);
     eventGap=v.distanceTo(a);
    });
    let used;
    if(native){
     w.input.simulateKey('KeyF',true);tick(w,6);w.input.simulateKey('KeyF',false);tick(w);
     used=c.spells.lastCast?.id===id;
    }else used=cast(w,p,id,t);
    const pGap=p.pos.distanceTo(allowed?b:a),tGap=t.pos.distanceTo(allowed?a:b);
    const sleepOK=test==='prop'?asleep&&!t.asleep:!prop||asleep===t.asleep;
    return {used,count,pGap:round(pGap),tGap:round(tGap),eventGap:round(eventGap),sleepOK,
     ok:!!used===allowed&&count===+allowed&&(!count||eventGap<1e-4)&&Math.max(pGap,tGap)<.035&&sleepOK};
   },{settings:settings(id)});
  }]);
 }
 for(const reverse of [false,true])for(const prop of [false,true])for(const direct of [false,true]){
  cases.push([id+' '+(reverse?'wall to ground':'ground to wall')+(prop?' prop':' foe')+(direct?' direct':' active'),()=>{
   const a=[0,0,0],b=[0,0,6];
   const parts=[
    part('field','gravity_field',[0,-4,6],{direction:'right',enemies:true},[1,1,.5]),
    part('ground','block',[0,-1,0],{},[3,1,2.5]),part('wall','block',[.5,-4,6],{},[.5,8,2]),
    part('p','start',reverse?b:a),part('other',prop?'base_crate':'tinker_dummy',reverse?a:b,{localGravity:true})];
   return run(parts,(w,p,c)=>{
    tick(w,82);
    const t=w.byId.get('other'),pa=p.pos.clone(),ta=t.pos.clone(),pu=up(p),tu=up(t);
    const used=cast(w,p,id,t,!direct);
    const gap=Math.max(p.pos.distanceTo(ta),t.pos.distanceTo(pa)),error=Math.max(up(p).distanceTo(tu),up(t).distanceTo(pu));
    const stale=!!(w.gravity.arrival||w.gravity.arrivals?.size);
    tick(w,3);
    // The Gloom card's stun lifts ordinary targets. Measure that impulse
    // on the receiving surface and exclude it from the tangent error.
    const delta=t.pos.clone().sub(pa),lift=delta.dot(pu);
    const drift=Math.max(p.pos.distanceTo(ta),delta.addScaledVector(pu,-lift).length());
    const pop=id==='gloom_swap_places'?lift>.07&&lift<.15:Math.abs(lift)<.05;
    return {used,gap:round(gap),drift:round(drift),lift:round(lift),error:round(error),stale,up:[arr(up(p)),arr(up(t))],
     ok:pu.dot(tu)<.01&&!!used&&gap<.025&&error<.001&&!stale&&pop&&drift<.05};
   });
  }]);
 }
}
const selected=process.argv[2]?cases.filter(([s])=>s.includes(process.argv[2])):cases;
if(!selected.length)throw Error('No trade cases matched');
await suite(selected);
